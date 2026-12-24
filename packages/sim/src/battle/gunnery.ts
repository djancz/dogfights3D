import { AIRCRAFT, WEAPONS, type GunSpec, type WeaponId } from '@df3d/aircraft';
import { addScaled, dot, normalize, rotate, set, vec, type Rng, type Vec3 } from '@df3d/shared';
import { GRAVITY } from '@df3d/world';
import { flightOf, type Projectiles } from './projectiles.ts';
import type { BattleEvent, Plane } from './types.ts';

/** Distance at which the guns of a fighter meet in the line of sight. */
export const CONVERGENCE = 230;

const muzzle = vec();
const direction = vec();
const velocity = vec();

/** Barrel direction in body axes: towards the meeting point, raised for the drop. */
export function barrel(out: Vec3, gun: Pick<GunSpec, 'weapon' | 'x' | 'y' | 'z'>): Vec3 {
  const { drop } = flightOf(gun.weapon, CONVERGENCE, 1500);
  return normalize(out, set(out, -gun.x, drop - gun.y, -CONVERGENCE - gun.z));
}

/** Fires one round along a body direction, adds the spread; `turned` = from a movable gun. */
export function fire(
  shots: Projectiles,
  p: Plane,
  weapon: WeaponId,
  at: Vec3,
  along: Vec3,
  tracer: boolean,
  rng: Rng,
  report: (e: BattleEvent) => void,
  turned = false,
): void {
  const w = WEAPONS[weapon];
  const spread = (w.spreadMrad / 1000) * 1.2;
  set(
    direction,
    along.x + gauss(rng) * spread,
    along.y + gauss(rng) * spread,
    along.z + gauss(rng) * spread * 0.3,
  );
  rotate(direction, p.flight.attitude, normalize(direction, direction));
  rotate(muzzle, p.flight.attitude, at);
  addScaled(muzzle, p.flight.position, muzzle, 1);
  addScaled(velocity, p.flight.velocity, direction, w.muzzleSpeed);
  shots.add(weapon, p.id, tracer, muzzle, velocity);
  p.shots++;
  report({
    kind: 'shot',
    plane: p.id,
    weapon,
    at: { ...muzzle },
    velocity: turned ? { ...velocity } : null,
  });
}

/** Roughly normal number with a standard deviation of 1. */
export const gauss = (rng: Rng): number => (rng.next() + rng.next() + rng.next() - 1.5) * 2;

/** Fires the fixed guns that are ready while the pilot presses the button. */
export function stepGuns(
  p: Plane,
  shots: Projectiles,
  rng: Rng,
  report: (e: BattleEvent) => void,
  dt: number,
): void {
  const { guns } = AIRCRAFT[p.type];
  const c = p.command;
  guns.forEach((g, i) => {
    p.cooldown[i] = Math.max(-dt, p.cooldown[i]! - dt);
    const wanted = g.group === 'primary' ? c.firePrimary : c.fireSecondary;
    if (!wanted || p.rounds[i]! <= 0) return;
    while (p.cooldown[i]! <= 0 && p.rounds[i]! > 0) {
      const w = WEAPONS[g.weapon];
      p.cooldown[i] = p.cooldown[i]! + (60 / w.roundsPerMinute) * rng.range(0.95, 1.05);
      const left = --p.rounds[i]!;
      fire(shots, p, g.weapon, g, barrel(vec(), g), left % w.tracerEvery === 0, rng, report);
    }
  });
}

/**
 * Direction to point a gun so that the bullet meets a target moving with constant
 * acceleration; returns the time of flight, or null when the target is out of range.
 */
export function leadDirection(
  out: Vec3,
  weapon: WeaponId,
  from: Vec3,
  own: Vec3,
  at: Vec3,
  target: Vec3,
  acceleration: Vec3 | null,
  farthest = 1800,
): number | null {
  let time = 0;
  for (let i = 0; i < 4; i++) {
    const t2 = 0.5 * time * time;
    set(
      out,
      at.x - from.x + (target.x - own.x) * time + (acceleration?.x ?? 0) * t2,
      at.y - from.y + (target.y - own.y) * time + (acceleration?.y ?? 0) * t2 + GRAVITY * t2,
      at.z - from.z + (target.z - own.z) * time + (acceleration?.z ?? 0) * t2,
    );
    const distance = Math.sqrt(dot(out, out));
    if (distance > farthest) return null;
    time = flightOf(weapon, distance, from.y).time;
  }
  normalize(out, out);
  return time;
}

/** Point the player has to put the sight on to hit a target; null when out of range. */
export function leadPoint(p: Plane, q: { position: Vec3; velocity: Vec3 }): Vec3 | null {
  const gun = AIRCRAFT[p.type].guns[0];
  if (!gun) return null;
  const d = vec();
  const s = p.flight;
  const time = leadDirection(d, gun.weapon, s.position, s.velocity, q.position, q.velocity, null);
  if (time === null) return null;
  const away = Math.sqrt(
    (q.position.x - s.position.x) ** 2 +
      (q.position.y - s.position.y) ** 2 +
      (q.position.z - s.position.z) ** 2,
  );
  // The barrels are already raised for the drop at the meeting point.
  const { drop } = flightOf(gun.weapon, CONVERGENCE, s.position.y);
  const point = addScaled(vec(), s.position, d, away);
  point.y -= (drop * away) / CONVERGENCE;
  return point;
}
