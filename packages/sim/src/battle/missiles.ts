import { AIRCRAFT, MISSILES, type MissileId } from '@df3d/aircraft';
import {
  addScaled,
  clamp,
  cross,
  degToRad,
  dot,
  length,
  normalize,
  rotate,
  scale,
  sub,
  vec,
  type Rng,
  type Vec3,
} from '@df3d/shared';
import { density, GRAVITY, SEA_LEVEL_DENSITY } from '@df3d/world';
import { chosenMissile, heatRange, paints } from './sensors.ts';
import type { Sight } from './bot/perception.ts';
import type { BattleEvent, Plane } from './types.ts';

/** A guided missile on its way. */
export interface Missile {
  id: number;
  kind: MissileId;
  /** Who launched it, for which team, and whom it follows; 0 = nobody any more. */
  by: number;
  team: number;
  target: number;
  at: Vec3;
  velocity: Vec3;
  age: number;
  /** The decoy it has fallen for; 0 = none. */
  fooled: number;
  /** Where its target was, and how it moved, when the last news of it came; null = it knows. */
  memory: { at: Vec3; velocity: Vec3; age: number } | null;
}

/** A burning flare, or a cloud of tinfoil. */
export interface Decoy {
  id: number;
  kind: 'flare' | 'chaff';
  by: number;
  at: Vec3;
  velocity: Vec3;
  age: number;
}

/** A decoy interests a seeker for so many seconds. */
export const DECOY_LIFE = { flare: 3.6, chaff: 5 } as const;
/** Seconds between two decoys, and between two launches. */
const DECOY_EVERY = 0.32;
const LAUNCH_EVERY = 0.7;
/** Seconds after the launch until the motor burns, and until it starts to steer. */
const DROPS = 0.25;
const STEERS = 0.45;
/** Constant of proportional navigation. */
const NAVIGATION = 4.2;
/** Speed (m/s, at sea level) at which the fins reach their largest load. */
const FULL_FINS = 480;
/** A missile slower than this is spent. */
const SPENT = 170;

const NOSE = vec(0, 0, -1);

/** Launches the chosen missile, if its seeker is sure of a target. */
export function launch(p: Plane, id: number, report: (e: BattleEvent) => void): Missile | null {
  const s = p.sensors!;
  const m = chosenMissile(p);
  if (!m || s.lock < 1 || s.pause > 0 || p.grounded) return null;
  const load = AIRCRAFT[p.type].missiles![s.chosen]!;
  const place = load.places[load.places.length - s.left[s.chosen]!]!;
  s.left[s.chosen]!--;
  s.pause = LAUNCH_EVERY;
  const f = p.flight;
  const at = addScaled(vec(), f.position, rotate(vec(), f.attitude, vec(...place)), 1);
  const velocity = addScaled(vec(), f.velocity, rotate(vec(), f.attitude, vec(0, -6, 0)), 1);
  p.shots++;
  report({ kind: 'launch', plane: p.id, missile: m.id, target: s.target, at: { ...at } });
  return {
    id,
    kind: m.id,
    by: p.id,
    team: p.team,
    target: s.target,
    at,
    velocity,
    age: 0,
    fooled: 0,
    memory: null,
  };
}

/** Throws out a flare and a bundle of chaff. */
export function throwDecoys(p: Plane, id: number, rng: Rng): Decoy[] {
  const s = p.sensors!;
  if (s.decoyPause > 0 || s.flares + s.chaff <= 0) return [];
  s.decoyPause = DECOY_EVERY;
  const f = p.flight;
  const out: Decoy[] = [];
  const add = (kind: Decoy['kind'], n: number): void => {
    const push = rotate(vec(), f.attitude, vec(rng.range(-9, 9), -24, 14));
    out.push({
      id: id + n,
      kind,
      by: p.id,
      at: { ...f.position },
      velocity: addScaled(vec(), f.velocity, push, 1),
      age: 0,
    });
  };
  if (s.flares > 0) {
    s.flares--;
    add('flare', 0);
  }
  if (s.chaff > 0) {
    s.chaff--;
    add('chaff', 1);
  }
  return out;
}

export function stepDecoy(d: Decoy, dt: number): void {
  d.age += dt;
  // Light things stop at once in the air.
  const brake = Math.exp(-(d.kind === 'chaff' ? 5 : 1.3) * dt);
  scale(d.velocity, d.velocity, brake);
  if (d.kind === 'flare') d.velocity.y -= GRAVITY * 0.6 * dt;
  addScaled(d.at, d.at, d.velocity, dt);
}

export interface Hunt {
  planes: readonly Plane[];
  decoys: readonly Decoy[];
  sight: Sight;
  rng: Rng;
}

/** Looks through its seeker; loses its target, or falls for a decoy. Called ten times a second. */
export function look(m: Missile, h: Hunt): void {
  if (m.age < STEERS || (m.target === 0 && m.fooled === 0)) return;
  const spec = MISSILES[m.kind];
  if (m.fooled > 0) {
    if (!h.decoys.some((d) => d.id === m.fooled)) m.fooled = 0;
    return;
  }
  const q = h.planes.find((o) => o.id === m.target);
  if (!q || q.status === 'gone' || q.status === 'down') {
    m.target = 0;
    return;
  }
  const line = sub(vec(), q.flight.position, m.at);
  const away = Math.max(length(line), 1);
  scale(line, line, 1 / away);
  if (spec.guidance === 'active' && away > spec.sees) {
    // Too far for its own radar: it goes where the launching aircraft says, or said last.
    const from = h.planes.find((o) => o.id === m.by);
    if (!from || !paints(from, m.target)) {
      const { position, velocity } = q.flight;
      m.memory ??= { at: { ...position }, velocity: { ...velocity }, age: m.age };
      return;
    }
  }
  m.memory = null;
  const ahead = normalize(vec(), m.velocity);
  if (Math.acos(clamp(dot(ahead, line), -1, 1)) > degToRad(spec.gimbal)) {
    m.target = 0;
    return;
  }
  if (spec.guidance === 'heat') {
    if (away > heatRange(spec, q, line) * 1.25 || h.sight.clear(m.at, q.flight.position) < 0.2) {
      m.target = 0;
      return;
    }
  } else if (spec.guidance === 'semi') {
    // It rides on the echo of a radar that has to go on looking.
    const from = h.planes.find((o) => o.id === m.by);
    if (!from || !paints(from, m.target)) {
      m.target = 0;
      return;
    }
  }
  const fitting = spec.guidance === 'heat' ? 'flare' : 'chaff';
  for (const d of h.decoys) {
    // Every decoy has one chance, just after it has left the aircraft.
    if (d.kind !== fitting || d.by !== q.id || d.age < 0.1 || d.age >= 0.2) continue;
    const other = sub(vec(), d.at, m.at);
    const gap = Math.acos(clamp(dot(normalize(other, other), line), -1, 1));
    // Close to each other they look alike; a hot engine outshines the flare, and only somebody who
    // flies across the beam disappears behind his chaff.
    if (gap > 0.12) continue;
    const across = 1 - Math.abs(dot(normalize(vec(), q.flight.velocity), line));
    const odds =
      fitting === 'flare'
        ? 0.3 * (1.15 - 0.6 * q.flight.inflow - 0.25 * q.flight.throttle)
        : 0.04 + 0.26 * across ** 2;
    if (h.rng.next() < odds * (1 - spec.wise)) {
      m.fooled = d.id;
      return;
    }
  }
}

/** Where a missile without news expects its target. */
export function believedGoal({ memory, age }: Missile): { position: Vec3; velocity: Vec3 } | null {
  if (!memory) return null;
  const { at, velocity } = memory;
  return { position: addScaled(vec(), at, velocity, age - memory.age), velocity };
}

/** What its motor gives now (m/s²); 0 before it burns and after it has burnt out. */
export function pushOf(m: Pick<Missile, 'kind' | 'age'>): number {
  let from = DROPS;
  for (const [acceleration, seconds] of MISSILES[m.kind].motor) {
    if (m.age >= from && m.age < from + seconds) return acceleration;
    from += seconds;
  }
  return 0;
}

/** Flies one step. `goal` is what it follows now, or null when it only flies on. */
export function stepMissile(
  m: Missile,
  goal: { position: Vec3; velocity: Vec3 } | null,
  dt: number,
): void {
  const spec = MISSILES[m.kind];
  m.age += dt;
  const speed = Math.max(length(m.velocity), 1);
  const ahead = scale(vec(), m.velocity, 1 / speed);
  const rho = density(m.at.y);
  const along = pushOf(m) - spec.drag * rho * speed * speed;
  const steer = vec();
  if (goal && m.age > STEERS && m.age < spec.battery) {
    const r = sub(vec(), goal.position, m.at);
    const v = sub(vec(), goal.velocity, m.velocity);
    const r2 = Math.max(dot(r, r), 1);
    // Rotation of the line of sight; turning in proportion to it leads to a collision course.
    const turn = scale(vec(), cross(vec(), r, v), 1 / r2);
    const closing = Math.max(-dot(r, v) / Math.sqrt(r2), 150);
    cross(steer, turn, ahead);
    scale(steer, steer, NAVIGATION * closing);
    // Hold the nose up against the own weight.
    steer.y += GRAVITY;
    addScaled(steer, steer, ahead, -dot(steer, ahead));
    const fins = clamp((rho / SEA_LEVEL_DENSITY) * (speed / FULL_FINS) ** 2, 0, 1);
    const most = spec.load * GRAVITY * fins;
    const wanted = length(steer);
    if (wanted > most) scale(steer, steer, most / wanted);
    // Turning costs speed.
    const share = Math.min(wanted, most) / (spec.load * GRAVITY);
    addScaled(steer, steer, ahead, -26 * share * share);
  }
  addScaled(m.velocity, m.velocity, ahead, along * dt);
  addScaled(m.velocity, m.velocity, steer, dt);
  m.velocity.y -= GRAVITY * dt;
  addScaled(m.at, m.at, m.velocity, dt);
}

/** Whether it has nothing left to fly with. */
export const spent = (m: Missile): boolean =>
  m.age > MISSILES[m.kind].battery || (m.age > 3 && dot(m.velocity, m.velocity) < SPENT * SPENT);

/** It has passed the aircraft, or is about to touch it. */
export function passes(m: Missile, q: Plane, gap: number): boolean {
  const r = sub(vec(), q.flight.position, m.at);
  return gap < 1.5 || dot(r, sub(vec(), q.flight.velocity, m.velocity)) > 0;
}

/** Smallest distance to an aircraft during the last step, both moving. */
export function closest(m: Missile, q: Plane, dt: number): number {
  const r = sub(vec(), q.flight.position, m.at);
  const v = sub(vec(), q.flight.velocity, m.velocity);
  // Going back in time from where both are now.
  const t = clamp(dot(r, v) / Math.max(dot(v, v), 1), 0, dt);
  return length(addScaled(r, r, v, -t));
}

/** The nose of a missile points where it flies. */
export const headingOf = (m: Missile): Vec3 =>
  length(m.velocity) > 1 ? normalize(vec(), m.velocity) : { ...NOSE };
