import { AIRCRAFT, BOMBS, type BombId, type Side } from '@df3d/aircraft';
import { addScaled, rotate, vec, type Vec3 } from '@df3d/shared';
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
}

/** Dropped lower than this (m), a bomb waits after the impact, so that the aircraft gets away. */
const LOW = 170;
const LOW_DELAY = 3;

/** Weight and drag of the bombs an aircraft still carries. */
export function burdenOf(p: Plane): { mass: number; cd: number } {
  const load = AIRCRAFT[p.type].bombs;
  if (!load || p.bombs === 0) return { mass: 0, cd: 0 };
  return {
    mass: load.counted ? 0 : BOMBS[load.bomb].mass * p.bombs,
    cd: (load.cd * p.bombs) / load.places.length,
  };
}

/** Lets one bomb go. */
export function dropBomb(p: Plane, id: number, ground: Ground): Bomb | null {
  const load = AIRCRAFT[p.type].bombs;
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
      !BOMBS[load.bomb].torpedo && position.y - ground.height(position.x, position.z) < LOW
        ? LOW_DELAY
        : 0,
    landed: false,
    run: -1,
  };
}

/** One step of a falling bomb; writes into `at` and `velocity`. */
export function fall(kind: BombId, at: Vec3, velocity: Vec3, dt: number): void {
  const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
  const k = 1 - BOMBS[kind].drag * density(Math.max(at.y, 0)) * speed * dt;
  velocity.x *= k;
  velocity.y = velocity.y * k - GRAVITY * dt;
  velocity.z *= k;
  at.x += velocity.x * dt;
  at.y += velocity.y * dt;
  at.z += velocity.z * dt;
}

/** Where a bomb dropped now would come down, and after how many seconds. */
export function impactPoint(
  p: Plane,
  ground: Ground,
  step = 1 / 20,
): { at: Vec3; time: number } | null {
  const load = AIRCRAFT[p.type].bombs;
  if (!load) return null;
  const at = { ...p.flight.position };
  const velocity = addScaled(
    vec(),
    p.flight.velocity,
    rotate(vec(), p.flight.attitude, vec(0, -1.5, 0)),
    1,
  );
  // From eleven kilometres it takes almost a minute.
  for (let time = 0; time < 75; time += step) {
    fall(load.bomb, at, velocity, step);
    const h = ground.height(at.x, at.z);
    if (at.y > h) continue;
    // Back to the surface along the last bit of the way.
    const back = (h - at.y) / Math.max(-velocity.y, 1);
    addScaled(at, at, velocity, -back);
    return { at, time: time + step - back };
  }
  return null;
}
