import {
  AIRCRAFT,
  BOMBS,
  type BombId,
  type BombLoad,
  type NuclearId,
  type Side,
} from '@df3d/aircraft';
import { addScaled, clamp, rotate, vec, type Vec3 } from '@df3d/shared';
import { density, GRAVITY, type Ground } from '@df3d/world';
import { placeOn } from './damage.ts';
import type { Plane } from './types.ts';

export interface Bomb {
  id: number;
  kind: BombId;
  by: number;
  side: Side;
  at: Vec3;
  velocity: Vec3;
  age: number;
  /** Seconds from the impact to the explosion, and whether it lies there already. */
  delay: number;
  landed: boolean;
  /** Metres a torpedo has run through the water; −1 as long as it falls. */
  run: number;
  /** Power (kilotons) a nuclear bomb is set to; 0 for all others. */
  kt: number;
}

/** A nuclear bomb in place of the usual ones, and the power it is set to. */
export interface Special {
  weapon: NuclearId;
  kt: number;
}

/** What an aircraft carries below its wings or in its bay: the usual load, or the special one. */
export function loadOf({ type, special }: Pick<Plane, 'type' | 'special'>): BombLoad | null {
  const spec = AIRCRAFT[type];
  if (!special) return spec.bombs;
  const own = spec.nuclear?.find((n) => n.weapon === special.weapon);
  if (!own) return null;
  // One at a time: whoever drops the next one has to be far away from the first.
  return {
    bomb: own.weapon,
    places: own.places,
    cd: own.inside ? 0 : spec.wing.area > 150 ? 0.0009 : 0.0035,
    counted: spec.wing.area > 150,
    every: 5,
  };
}

/** The special load an aircraft may take off with; null when it was never made for it. */
export function specialFor(type: Plane['type'], wish: Special | null | undefined): Special | null {
  const own = wish && AIRCRAFT[type].nuclear?.find((n) => n.weapon === wish.weapon);
  if (!own) return null;
  const { yields } = BOMBS[own.weapon].nuclear!;
  return { weapon: own.weapon, kt: yields.includes(wish.kt) ? wish.kt : yields[0]! };
}

/** Dropped lower than this (m), a bomb waits after the impact, so that the aircraft gets away. */
const LOW = 170;
const LOW_DELAY = 3;

/** Weight and drag of the bombs an aircraft still carries. */
export function burdenOf(p: Plane): { mass: number; cd: number } {
  const load = loadOf(p);
  if (!load || p.bombs === 0) return { mass: 0, cd: 0 };
  return {
    mass: load.counted ? 0 : BOMBS[load.bomb].mass * p.bombs,
    cd: (load.cd * p.bombs) / load.places.length,
  };
}

/** Lets one bomb go. */
export function dropBomb(p: Plane, id: number, ground: Ground): Bomb | null {
  const load = loadOf(p);
  if (!load || p.bombs === 0) return null;
  const [x, y, z] = load.places[load.places.length - p.bombs]!;
  p.bombs--;
  const { position, velocity, attitude } = p.flight;
  const push = rotate(vec(), attitude, vec(0, -1.5, 0));
  return {
    id,
    kind: load.bomb,
    by: p.id,
    side: p.side,
    at: placeOn(p, vec(x, y, z)),
    velocity: addScaled(vec(), velocity, push, 1),
    age: 0,
    delay:
      !BOMBS[load.bomb].torpedo &&
      !p.special &&
      position.y - ground.height(position.x, position.z) < LOW
        ? LOW_DELAY
        : 0,
    landed: false,
    run: -1,
    kt: p.special?.kt ?? 0,
  };
}

/** Seconds after the drop at which a parachute begins to open, and how long that takes. */
const PULLED = 1.5;
const OPENS = 9;
const AIR_5000 = density(5000);

/** Drag of a bomb after so many seconds: its own, and that of its parachute once it is out. */
export function dragOf(kind: BombId, age: number): number {
  const { drag, nuclear } = BOMBS[kind];
  if (!nuclear?.sinks) return drag;
  const open = GRAVITY / (AIR_5000 * nuclear.sinks ** 2);
  return drag + open * clamp((age - PULLED) / OPENS, 0, 1) ** 3;
}

/** One step of a falling bomb; writes into `at` and `velocity`. */
export function fall(kind: BombId, at: Vec3, velocity: Vec3, dt: number, age = 0): void {
  const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
  const k = 1 - Math.min(dragOf(kind, age) * density(Math.max(at.y, 0)) * speed * dt, 0.5);
  velocity.x *= k;
  velocity.y = velocity.y * k - GRAVITY * dt;
  velocity.z *= k;
  at.x += velocity.x * dt;
  at.y += velocity.y * dt;
  at.z += velocity.z * dt;
}

/** Height (m) over the ground at which it goes off; 0 for all that wait for the impact. */
export const burstHeight = (kind: BombId): number => BOMBS[kind].nuclear?.height ?? 0;

/** Where a bomb dropped now would come down or go off, and after how many seconds. */
export function impactPoint(
  p: Plane,
  ground: Ground,
  step = 1 / 20,
): { at: Vec3; time: number } | null {
  const load = loadOf(p);
  if (!load) return null;
  const at = { ...p.flight.position };
  const over = burstHeight(load.bomb);
  // Under a parachute it takes minutes; nobody sees the difference of longer steps.
  const long = BOMBS[load.bomb].nuclear?.sinks ? 400 : 75;
  if (long > 75) step = 1 / 6;
  const velocity = addScaled(
    vec(),
    p.flight.velocity,
    rotate(vec(), p.flight.attitude, vec(0, -1.5, 0)),
    1,
  );
  // From eleven kilometres it takes almost a minute.
  for (let time = 0; time < long; time += step) {
    fall(load.bomb, at, velocity, step, time);
    const h = ground.height(at.x, at.z) + over;
    if (at.y > h) continue;
    // Back to the surface along the last bit of the way.
    const back = (h - at.y) / Math.max(-velocity.y, 1);
    addScaled(at, at, velocity, -back);
    return { at, time: time + step - back };
  }
  return null;
}
