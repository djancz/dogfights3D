import { TARGETS, type Side, type TargetId } from '@df3d/aircraft';
import { normalize, set, vec, type Vec3 } from '@df3d/shared';
import { GRAVITY, type Ground } from '@df3d/world';
import { TEAM } from './types.ts';

/** A way over land, sea or through the air, given by its corners. */
export type Track = readonly Vec3[];

/** Where something is put when a battle starts. */
export interface Placement {
  kind: TargetId;
  side: Side;
  /** Things with the same group are one objective: a convoy, a train, a radar station. */
  group?: string;
  /** Height counts only for things in the air: over the ground for a balloon, over the sea else. */
  position: Vec3;
  heading: number;
  /** m/s along the heading, or along the track. */
  speed?: number;
  track?: Track;
  /** Metres of the track already covered. */
  start?: number;
  /** 0…1: how well its gunners shoot. */
  skill?: number;
  /** Nobody mans its guns. */
  silent?: true;
}

/** What the crew of one gun is doing. */
export interface GunCrew {
  /** Seconds until they look for a target again, and left of the present salvo. */
  wait: number;
  salvo: number;
  next: number;
  target: number;
  /** Error of the present salvo, as a share of the distance. */
  error: Vec3;
}

/** Something on the ground, on the sea or in the air that is not flown by anybody. */
export interface Thing {
  id: number;
  kind: TargetId;
  side: Side;
  team: number;
  group: string;
  position: Vec3;
  heading: number;
  velocity: Vec3;
  /** `falling` = lost but still in the air; `away` = reached the end of its way. */
  status: 'whole' | 'falling' | 'destroyed' | 'away';
  damage: number;
  /** Who did how much. */
  by: Record<number, number>;
  /** Time at which it was destroyed. */
  since: number;
  track: Track | null;
  speed: number;
  covered: number;
  skill: number;
  crews: GunCrew[];
}

/** Numbers of things start here, so that they never meet those of aircraft. */
export const FIRST_THING = 1001;

export const isThing = (id: number): boolean => id >= FIRST_THING;

export function trackLength(t: Track): number {
  let l = 0;
  for (let i = 1; i < t.length; i++) l += Math.hypot(t[i]!.x - t[i - 1]!.x, t[i]!.z - t[i - 1]!.z);
  return l;
}

/** Point of a track after some metres, and the heading there. */
export function alongTrack(t: Track, metres: number): { at: Vec3; heading: number } {
  let left = Math.max(0, metres);
  for (let i = 1; ; i++) {
    const a = t[i - 1]!;
    const b = t[i]!;
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    if (left > l && i < t.length - 1) {
      left -= l;
      continue;
    }
    const k = Math.min(1, left / Math.max(l, 1e-6));
    return {
      at: vec(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k),
      heading: Math.atan2(b.x - a.x, -(b.z - a.z)),
    };
  }
}

export function placeThing(id: number, p: Placement, ground: Ground): Thing {
  const spec = TARGETS[p.kind];
  const speed = p.speed ?? 0;
  const t: Thing = {
    id,
    kind: p.kind,
    side: p.side,
    team: TEAM[p.side],
    group: p.group ?? p.kind,
    position: { ...p.position },
    heading: p.heading,
    velocity: vec(Math.sin(p.heading) * speed, 0, -Math.cos(p.heading) * speed),
    status: 'whole',
    damage: 0,
    by: {},
    since: 0,
    track: p.track ?? null,
    speed,
    covered: p.start ?? 0,
    skill: p.skill ?? 0.5,
    // Crews start out of step with each other.
    crews: (p.silent ? [] : spec.guns).map((_, i) => ({
      wait: ((id * 7 + i * 3) % 11) * 0.3,
      salvo: 0,
      next: 0,
      target: 0,
      error: vec(),
    })),
  };
  const here = ground.height(t.position.x, t.position.z);
  if (spec.on === 'land') t.position.y = here;
  else if (spec.on === 'sea') t.position.y = 0;
  else if (spec.tethered) t.position.y += here;
  if (t.track) follow(t, ground, 0);
  return t;
}

/** Moves a thing along its track; false when the track has ended. */
function follow(t: Thing, ground: Ground, dt: number): boolean {
  t.covered += t.speed * dt;
  const { at, heading } = alongTrack(t.track!, t.covered);
  const on = TARGETS[t.kind].on;
  set(t.position, at.x, on === 'land' ? ground.height(at.x, at.z) : on === 'sea' ? 0 : at.y, at.z);
  t.heading = heading;
  set(t.velocity, Math.sin(heading) * t.speed, 0, -Math.cos(heading) * t.speed);
  return t.covered < trackLength(t.track!);
}

/** Lets a thing move on. Returns true when something falling has reached the ground. */
export function moveThing(t: Thing, ground: Ground, dt: number): boolean {
  const { position: p, velocity: v } = t;
  if (t.status === 'falling') {
    v.y -= GRAVITY * 0.8 * dt;
    p.x += v.x * dt;
    p.y += v.y * dt;
    p.z += v.z * dt;
    return p.y <= ground.height(p.x, p.z);
  }
  if (t.status !== 'whole' || t.speed === 0) return false;
  if (t.track) {
    if (!follow(t, ground, dt)) {
      if (TARGETS[t.kind].on === 'air') t.status = 'away';
      t.speed = 0;
      set(v, 0, 0, 0);
    }
    return false;
  }
  if (TARGETS[t.kind].deck) comeAbout(t, ground, dt);
  p.x += v.x * dt;
  p.z += v.z * dt;
  if (Math.abs(p.x) > ground.halfWidth || Math.abs(p.z) > ground.halfDepth) t.status = 'away';
  return false;
}

/** Share of the map after which a carrier turns back, and how fast (rad/s). */
const TURNS = 0.88;
const RUDDER = 0.011;

/** How fast (rad/s) a carrier turns now. */
export function turnOf(t: Thing, ground: Ground): number {
  const { position: p, velocity: v } = t;
  const out = (at: number, way: number, half: number): boolean =>
    Math.abs(at) > half * TURNS && at * way > 0;
  if (t.status !== 'whole') return 0;
  return out(p.x, v.x, ground.halfWidth) || out(p.z, v.z, ground.halfDepth) ? RUDDER : 0;
}

/** A carrier does not leave the battle: it comes about in a wide circle before the edge. */
function comeAbout(t: Thing, ground: Ground, dt: number): void {
  const { velocity: v } = t;
  const turn = turnOf(t, ground);
  if (turn === 0) return;
  t.heading += turn * dt;
  set(v, Math.sin(t.heading) * t.speed, 0, -Math.cos(t.heading) * t.speed);
}

/** World point → axes of the thing: x right, y up, z back. */
export function inThing(out: Vec3, t: Thing, x: number, y: number, z: number): Vec3 {
  const sin = Math.sin(t.heading);
  const cos = Math.cos(t.heading);
  const dx = x - t.position.x;
  const dz = z - t.position.z;
  return set(out, dx * cos + dz * sin, y - t.position.y, -dx * sin + dz * cos);
}

/** Axes of the thing → world point. */
export function ofThing(out: Vec3, t: Thing, at: readonly [number, number, number]): Vec3 {
  const sin = Math.sin(t.heading);
  const cos = Math.cos(t.heading);
  const [x, y, z] = at;
  return set(
    out,
    t.position.x + x * cos - z * sin,
    t.position.y + y,
    t.position.z + x * sin + z * cos,
  );
}

const sizes = new Map<TargetId, number>();

/** Radius of a ball around all boxes of a kind. */
export function thingReach(kind: TargetId): number {
  let r = sizes.get(kind);
  if (r === undefined) {
    r = Math.max(
      ...TARGETS[kind].boxes.map(({ at, half }) =>
        Math.hypot(...at.map((v, i) => Math.abs(v) + half[i]!)),
      ),
    );
    sizes.set(kind, r);
  }
  return r;
}

/** Share of the way from a to b (axes of the thing) at which its boxes are entered, or −1. */
export function enterThing(kind: TargetId, a: Vec3, b: Vec3): number {
  let best = 2;
  for (const { at, half } of TARGETS[kind].boxes) {
    let from = 0;
    let to = 1;
    for (const [i, k] of (['x', 'y', 'z'] as const).entries()) {
      const start = a[k] - at[i]!;
      const step = b[k] - a[k];
      const h = half[i]!;
      if (Math.abs(step) < 1e-9) {
        if (Math.abs(start) > h) to = -1;
        continue;
      }
      const t0 = (-h - start) / step;
      const t1 = (h - start) / step;
      from = Math.max(from, Math.min(t0, t1));
      to = Math.min(to, Math.max(t0, t1));
    }
    if (from <= to) best = Math.min(best, from);
  }
  return best <= 1 ? best : -1;
}

/** Distance from a point (axes of the thing) to the nearest of its boxes; 0 inside. */
export function gapToThing(kind: TargetId, p: Vec3): number {
  let least = Infinity;
  for (const { at, half } of TARGETS[kind].boxes) {
    const out = [p.x - at[0], p.y - at[1], p.z - at[2]].map((v, i) =>
      Math.max(0, Math.abs(v) - half[i]!),
    );
    least = Math.min(least, Math.hypot(...out));
  }
  return least;
}

/** Middle of a thing, where one aims. */
export function heartOf(t: Thing): Vec3 {
  return ofThing(vec(), t, TARGETS[t.kind].boxes[0]!.at);
}

export const headingVector = (heading: number): Vec3 =>
  normalize(vec(), vec(Math.sin(heading), 0, -Math.cos(heading)));
