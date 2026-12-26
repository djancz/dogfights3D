import { AIRCRAFT, BOMBS, TARGETS, type BombId, type BombSpec } from '@df3d/aircraft';
import { set, vec, type Vec3 } from '@df3d/shared';
import { GRAVITY, type Ground } from '@df3d/world';
import type { Bomb } from './bombs.ts';
import { enterThing, heartOf, inThing, thingReach, type Thing } from './things.ts';
import type { Plane } from './types.ts';

/** Height (m) over the water at which a running torpedo is tested against hulls, and drawn. */
export const KEEL = 0.6;

/** What a torpedo is; undefined for a bomb. */
export const torpedoOf = (kind: BombId): BombSpec['torpedo'] => BOMBS[kind].torpedo;

/** Whether an aircraft carries one now. */
export function hasTorpedo(p: Plane): boolean {
  const load = AIRCRAFT[p.type].bombs;
  return p.bombs > 0 && load !== null && torpedoOf(load.bomb) !== undefined;
}

/** Whether a torpedo that enters the water like this runs, or breaks up. */
export function survives(kind: BombId, velocity: Vec3): boolean {
  const t = torpedoOf(kind)!;
  // The speed at which it falls tells the height it came from.
  const from = velocity.y ** 2 / (2 * GRAVITY);
  return from < t.height * 1.1 && Math.hypot(velocity.x, velocity.z) < t.fastest * 1.05;
}

/** It has entered the water and runs on where it was pointing, at its own speed. */
export function plunge(b: Bomb): void {
  const { speed } = torpedoOf(b.kind)!;
  const flat = Math.max(Math.hypot(b.velocity.x, b.velocity.z), 1e-3);
  set(b.velocity, (b.velocity.x / flat) * speed, 0, (b.velocity.z / flat) * speed);
  b.at.y = KEEL;
  b.run = 0;
}

/** One step in the water. Returns false when it has run its way, or aground. */
export function runOn(b: Bomb, ground: Ground, dt: number): boolean {
  const t = torpedoOf(b.kind)!;
  b.at.x += b.velocity.x * dt;
  b.at.z += b.velocity.z * dt;
  b.run += t.speed * dt;
  // Below a flight deck there is water, too.
  const afloat = ground.isWater(b.at.x, b.at.z) || Boolean(ground.deckAt?.(b.at.x, b.at.z));
  return b.run < t.range && afloat;
}

/** One step in the water, with everything it may run into. */
export function runIntoShips(
  m: Bomb,
  things: readonly Thing[],
  ground: Ground,
  dt: number,
): 'runs' | 'hits' | 'gone' {
  const { x, y, z } = m.at;
  const goes = runOn(m, ground, dt);
  for (const t of things) {
    if (t.status !== 'whole' || TARGETS[t.kind].on !== 'sea') continue;
    const r = thingReach(t.kind) + 2;
    if (Math.abs(x - t.position.x) > r || Math.abs(z - t.position.z) > r) continue;
    inThing(from, t, x, y, z);
    inThing(to, t, m.at.x, m.at.y, m.at.z);
    if (enterThing(t.kind, from, to) < 0) continue;
    // Whoever drops it too close to the ship has thrown it away.
    return m.run >= torpedoOf(m.kind)!.arms ? 'hits' : 'gone';
  }
  return goes ? 'runs' : 'gone';
}

const from = vec();
const to = vec();

/** Seconds a torpedo falls from a height, pushed off its rack downwards. */
const PUSH = 1.5;
const falling = (height: number): number =>
  (Math.sqrt(PUSH ** 2 + 2 * GRAVITY * Math.max(height, 0)) - PUSH) / GRAVITY;

/**
 * Where a ship and a torpedo dropped now would meet, if the aircraft pointed the right way; and after
 * how many seconds. Null when the ship is out of reach.
 */
export function meetingPoint(p: Plane, t: Thing): { at: Vec3; time: number; run: number } | null {
  const load = AIRCRAFT[p.type].bombs;
  const torpedo = load && torpedoOf(load.bomb);
  if (!torpedo) return null;
  const { position, velocity } = p.flight;
  const goal = heartOf(t);
  const flying = Math.hypot(velocity.x, velocity.z);
  const fall = falling(position.y);
  const x = goal.x - position.x;
  const z = goal.z - position.z;
  // |way to the ship + its speed · time| = speed · time + ahead: the ground it covers in the air is a start.
  const ahead = (flying - torpedo.speed) * fall;
  const a = t.velocity.x ** 2 + t.velocity.z ** 2 - torpedo.speed ** 2;
  const b = 2 * (x * t.velocity.x + z * t.velocity.z - torpedo.speed * ahead);
  const c = x * x + z * z - ahead * ahead;
  const root = b * b - 4 * a * c;
  // A ship as fast as the torpedo is not caught from behind.
  if (root < 0 || Math.abs(a) < 1e-6) return null;
  const times = [(-b - Math.sqrt(root)) / (2 * a), (-b + Math.sqrt(root)) / (2 * a)];
  const time = Math.min(...times.filter((s) => s > 0 && torpedo.speed * s + ahead >= 0));
  if (!Number.isFinite(time)) return null;
  const run = Math.max(0, torpedo.speed * (time - fall));
  const at = vec(goal.x + t.velocity.x * time, 0, goal.z + t.velocity.z * time);
  return run < torpedo.range ? { at, time, run } : null;
}
