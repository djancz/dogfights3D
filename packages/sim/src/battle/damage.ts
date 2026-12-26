import { AIRCRAFT, hasCoolant, WEAPONS, type WeaponId } from '@df3d/aircraft';
import { clamp, moveTowards, rotate, vec, type Rng, type Vec3 } from '@df3d/shared';
import type { Hit } from './hits.ts';
import type { BattleEvent, Plane } from './types.ts';

/** Damage collected by the parts of an aircraft, in rifle bullets. */
export interface Damage {
  engines: number[];
  radiators: number[];
  tank: number;
  pilot: number;
  body: number;
  leftWing: number;
  rightWing: number;
  tailplane: number;
  fin: number;
  /** Coolant, or the oil of an air-cooled engine, and fuel running out per second. */
  coolantLeak: number;
  fuelLeak: number;
  /** 0 = no fire; grows while it burns. */
  fire: number;
  /** Who did how much, to credit a victory. */
  by: Record<number, number>;
  lastHitBy: number;
}

export const noDamage = (engines: number): Damage => ({
  engines: Array.from({ length: engines }, () => 0),
  radiators: [0, 0],
  tank: 0,
  pilot: 0,
  body: 0,
  leftWing: 0,
  rightWing: 0,
  tailplane: 0,
  fin: 0,
  coolantLeak: 0,
  fuelLeak: 0,
  fire: 0,
  by: {},
  lastHitBy: 0,
});

type Report = (e: BattleEvent) => void;

/**
 * How fast an engine runs dry after a hit. A radial has no pipes full of coolant, only its oil can run
 * out, and slowly; the simple engines of 1918 that the air cools lose nothing.
 */
function leaks({ type }: Plane, coolant: number, oil: number): number {
  const spec = AIRCRAFT[type];
  return hasCoolant(spec) ? coolant : spec.engine.layout === 'radial' ? oil : 0;
}

/** One bullet strikes: `energy` is the share of its muzzle energy left, `behind` 0…1. */
export function applyHit(
  p: Plane,
  hit: Hit,
  weapon: WeaponId,
  owner: number,
  energy: number,
  behind: number,
  rng: Rng,
  report: Report,
): void {
  const w = WEAPONS[weapon];
  const spec = AIRCRAFT[p.type];
  const tough = spec.toughness;
  const fire = tough.fire ?? 1;
  const d = p.damage;
  const power = w.damage * (w.explosive ? 0.6 + 0.4 * energy : energy) * rng.range(0.7, 1.3);
  d.by[owner] = (d.by[owner] ?? 0) + power;
  d.lastHitBy = owner;
  const luck = rng.next();
  // A bullet leaves little more than a hole in a thin surface; a shell tears it open.
  const skin = w.explosive ? 1 : 0.6;
  switch (hit.module) {
    case 'pilot': {
      const stopped = !w.explosive && behind > 0.75 && luck < tough.armour;
      if (!stopped) d.pilot += power;
      break;
    }
    case 'engine': {
      d.engines[hit.index] = (d.engines[hit.index] ?? 0) + power;
      if (luck < 0.1) d.coolantLeak += leaks(p, 0.012, 0.004);
      if (1 - luck < (w.explosive ? 0.12 : 0.025) * fire) ignite(d, report, p);
      break;
    }
    case 'radiator':
      d.radiators[hit.index] = (d.radiators[hit.index] ?? 0) + power;
      d.coolantLeak += 0.008 * Math.min(power, 3);
      break;
    case 'tank':
      d.tank += power;
      d.fuelLeak += 0.05 * power;
      if (rng.next() < (w.explosive ? 0.18 : 0.06) * fire * (1 + d.tank / tough.tank))
        ignite(d, report, p);
      break;
    case 'body':
      d.body += power;
      // Pipes and lines run through the whole fuselage.
      if (luck > 1 - 0.012 * power) d.coolantLeak += leaks(p, 0.01, 0);
      else if (luck > 1 - 0.02 * power) d.fuelLeak += 0.08;
      if (luck < 0.006 * power) p.flight.health.elevator *= 0.35;
      else if (luck < 0.012 * power) p.flight.health.rudder *= 0.35;
      break;
    case 'leftWing':
    case 'rightWing':
      d[hit.module] += power;
      if (luck < 0.012 * power) p.flight.health.ailerons *= 0.6;
      if (luck > 0.99) d.fuelLeak += 0.02;
      break;
    case 'tailplane':
      d.tailplane += power * skin;
      if (luck < 0.03 * power) p.flight.health.elevator *= 0.6;
      break;
    case 'fin':
      d.fin += power * skin;
      if (luck < 0.03 * power) p.flight.health.rudder *= 0.6;
      break;
  }
  // The splash of a shell reaches the structure around it.
  if (w.explosive && hit.module !== 'leftWing' && hit.module !== 'rightWing') d.body += power * 0.4;
  settle(p, report);
}

/** An explosion close by throws splinters into everything. */
export function applyBlast(
  p: Plane,
  amount: number,
  owner: number,
  rng: Rng,
  report: Report,
): void {
  const d = p.damage;
  const { toughness: tough } = AIRCRAFT[p.type];
  d.by[owner] = (d.by[owner] ?? 0) + amount;
  d.body += amount * 0.5;
  d[rng.next() < 0.5 ? 'leftWing' : 'rightWing'] += amount * 0.4;
  d[rng.next() < 0.5 ? 'tailplane' : 'fin'] += amount * 0.15;
  const engine = Math.floor(rng.next() * d.engines.length);
  d.engines[engine] = d.engines[engine]! + amount * 0.12;
  if (rng.next() < amount * 0.03) d.coolantLeak += leaks(p, 0.01, 0.002);
  if (rng.next() < amount * 0.02) d.fuelLeak += 0.1;
  if (rng.next() < amount * 0.006) d.pilot += 1;
  if (rng.next() < amount * 0.004 * (tough.fire ?? 1)) ignite(d, report, p);
  settle(p, report);
}

/** A cable tears into a wing, or into the propeller. */
export function cutBy(p: Plane, x: number, report: Report): void {
  const tough = AIRCRAFT[p.type].toughness;
  if (Math.abs(x) < 0.7) p.damage.engines[0] = tough.engine;
  else p.damage[x > 0 ? 'rightWing' : 'leftWing'] += tough.wing;
  settle(p, report);
}

function ignite(d: Damage, report: Report, p: Plane): void {
  if (d.fire > 0) return;
  d.fire = 0.05;
  report({ kind: 'fire', plane: p.id });
}

/** Turns collected damage into what the flight model feels, and breaks what gave way. */
function settle(p: Plane, report: Report): void {
  const d = p.damage;
  const h = p.flight.health;
  const tough = AIRCRAFT[p.type].toughness;
  h.engines.forEach((now, i) => {
    const share = d.engines[i]! / tough.engine;
    h.engines[i] = Math.min(now, share >= 1 ? 0 : 1 - 0.55 * share);
  });
  p.flight.pilot = d.pilot >= tough.pilot ? 0 : 1 - (0.6 * d.pilot) / tough.pilot;
  const structure = (
    part: 'leftWing' | 'rightWing' | 'tailplane' | 'fin' | 'fuselage',
    taken: number,
    limit: number,
  ): void => {
    if (h[part] <= 0) return;
    if (taken >= limit) {
      h[part] = 0;
      report({ kind: 'break', plane: p.id, part, at: { ...p.flight.position } });
    } else h[part] = Math.min(h[part], 1 - (0.3 * taken) / limit);
  };
  structure('leftWing', d.leftWing, tough.wing);
  structure('rightWing', d.rightWing, tough.wing);
  structure('tailplane', d.tailplane, tough.tail);
  structure('fin', d.fin, tough.tail);
  structure('fuselage', d.body, tough.body);
}

/** A collision leaves nothing that flies. */
export function wreck(p: Plane, report: Report): void {
  p.damage.body = Math.max(p.damage.body, AIRCRAFT[p.type].toughness.body);
  settle(p, report);
}

/** Leaks, fire and overstress go on by themselves. */
export function stepDamage(p: Plane, rng: Rng, report: Report, dt: number): void {
  const d = p.damage;
  const s = p.flight;
  const spec = AIRCRAFT[p.type];
  if (d.coolantLeak > 0) s.coolant = moveTowards(s.coolant, 0, d.coolantLeak * dt);
  if (d.fuelLeak > 0) s.fuel = Math.max(0, s.fuel - d.fuelLeak * dt * 3);
  if (d.fire > 0) {
    d.fire = Math.min(1, d.fire + dt * 0.045);
    d.body += dt * d.fire * spec.toughness.body * 0.05;
    d.engines[0] = d.engines[0]! + dt * d.fire * 0.5;
    d.pilot += dt * Math.max(0, d.fire - 0.5) * 0.35;
    // A steep dive may blow the flames out.
    if (s.velocity.y < -70 && rng.next() < 0.12 * dt) d.fire = 0;
    settle(p, report);
  }
  // Pulling or diving beyond the limits tears the structure, sooner when it is shot up.
  const wings = Math.max(0.1, Math.min(s.health.leftWing, s.health.rightWing));
  const over = Math.max(
    s.load / (spec.limits.loadPositive * (0.35 + 0.65 * wings)) - 1.05,
    s.load / (spec.limits.loadNegative * wings) - 1.1,
  );
  if (over > 0) {
    const side = rng.next() < 0.5 ? 'leftWing' : 'rightWing';
    d[side] += over * spec.toughness.wing * 6 * dt;
    settle(p, report);
  }
  const speed = Math.sqrt(s.velocity.x ** 2 + s.velocity.y ** 2 + s.velocity.z ** 2);
  const indicated = speed * Math.sqrt(Math.exp(-s.position.y / 9500));
  const fast = indicated / spec.limits.neverExceed - 1.04;
  if (fast > 0) {
    d.tailplane += fast * spec.toughness.tail * 2.5 * dt;
    d.leftWing += fast * spec.toughness.wing * dt;
    d.rightWing += fast * spec.toughness.wing * dt;
    settle(p, report);
  }
}

/** The aircraft can no longer be flown. */
export function isLost(p: Plane): boolean {
  const h = p.flight.health;
  return (
    p.flight.pilot <= 0 ||
    h.leftWing <= 0 ||
    h.rightWing <= 0 ||
    h.tailplane <= 0 ||
    h.fin <= 0 ||
    h.fuselage <= 0
  );
}

/** Who gets the victory: the one who did most of the damage; 0 = nobody. */
export function creditFor(d: Pick<Damage, 'by'>): number {
  let best = 0;
  let most = 0;
  for (const [id, amount] of Object.entries(d.by))
    if (amount > most) {
      most = amount;
      best = Number(id);
    }
  return best;
}

/** Overall state for display, 1 = as new. */
export function condition(p: Plane): number {
  const t = AIRCRAFT[p.type].toughness;
  const d = p.damage;
  const worst = Math.max(
    Math.max(...d.engines) / t.engine,
    d.pilot / t.pilot,
    d.body / t.body,
    d.leftWing / t.wing,
    d.rightWing / t.wing,
    d.tailplane / t.tail,
    d.fin / t.tail,
    d.fire,
  );
  return clamp(1 - worst, 0, 1);
}

/** Body point → world. */
export const placeOn = (p: Plane, at: Vec3): Vec3 => {
  const v = rotate(vec(), p.flight.attitude, at);
  const o = p.flight.position;
  return { x: o.x + v.x, y: o.y + v.y, z: o.z + v.z };
};
