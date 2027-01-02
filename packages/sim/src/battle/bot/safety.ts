import { AIRCRAFT, eraOf, TARGETS, type AircraftSpec } from '@df3d/aircraft';
import {
  addScaled,
  clamp,
  dot,
  length,
  normalize,
  rotate,
  sub,
  unrotate,
  vec,
  type Vec3,
} from '@df3d/shared';
import { density, GRAVITY, trueToIndicated, type Ground } from '@df3d/world';
import { authority, twistLoss } from '../../flight/index.ts';
import type { Plane } from '../types.ts';
import type { Surroundings } from './fighter.ts';

const HEADINGS = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2;
  return normalize(vec(), vec(Math.sin(a), 0.22, -Math.cos(a)));
});

/**
 * Throttle for a place in a formation, opened before the speed runs out: as far as the engine can
 * stand it for long (`most`), and all the way when nothing else helps.
 */
export function keepFlying(p: Plane, throttle: number, most = 1): number {
  const { mass, wing } = AIRCRAFT[p.type];
  const { position, velocity, burden } = p.flight;
  const q = 0.5 * density(position.y) * dot(velocity, velocity);
  const least = ((mass.loaded + burden.mass) * GRAVITY) / (wing.area * wing.clMaxRoot);
  return q < 1.25 * least ? 1 : q < 1.8 * least ? most : throttle;
}

/** Bombers and transports that break under loads every fighter bears. */
export const isHeavy = (spec: AircraftSpec): boolean => (spec.limits.flown ?? 9) < 3;

/** Gives up a dive before the air tears the aircraft apart. */
export function respectLimits(p: Plane, aim: Vec3): Vec3 {
  const { position, velocity } = p.flight;
  const share = trueToIndicated(length(velocity), position.y) / AIRCRAFT[p.type].limits.neverExceed;
  if (share < 0.85) return aim;
  p.command.boost = false;
  p.command.throttle = Math.min(p.command.throttle, share < 0.92 ? 0.5 : 0);
  // Pulling through towards something behind only makes the dive longer: straight out of it first.
  const falls = -velocity.y / Math.max(length(velocity), 1);
  if (share > (eraOf(p.type).dive ?? Infinity) && falls > 0.35)
    return normalize(vec(), vec(velocity.x, 0.12 * Math.hypot(velocity.x, velocity.z), velocity.z));
  if (aim.y >= 0.05) return aim;
  const k = clamp((share - 0.88) / 0.09, 0, 1);
  return normalize(vec(), vec(aim.x, aim.y + (0.05 - aim.y) * k, aim.z));
}

/** Steers clear of an aircraft that would come too close within the next moments. */
export function avoidOthers(p: Plane, s: Surroundings, aim: Vec3): Vec3 {
  const f = p.flight;
  for (const o of s.planes) {
    if (o === p || o.status === 'gone') continue;
    const r = sub(vec(), o.flight.position, f.position);
    if (dot(r, r) > 600 * 600) continue;
    const v = sub(vec(), o.flight.velocity, f.velocity);
    const room = 1.3 * (AIRCRAFT[p.type].wing.span + AIRCRAFT[o.type].wing.span);
    if (length(r) < 1.2 * room) {
      // Drifting together side by side, too slowly for the look ahead.
      const apart = normalize(vec(), r);
      return normalize(vec(), addScaled(vec(), aim, apart, -0.3));
    }
    const time = -dot(r, v) / Math.max(dot(v, v), 1);
    if (time < 0 || time > 1.6) continue;
    const miss = addScaled(vec(), r, v, time);
    const gap = length(miss);
    if (gap > room + 14 * time) continue;
    const away = gap > 2 ? miss : rotate(vec(), f.attitude, vec(-1, 0, 0));
    p.command.effort = 1;
    return normalize(vec(), addScaled(vec(), aim, normalize(away, away), -0.9));
  }
  return aim;
}

/** Keeps out from under balloons, whose cables cut wings. */
export function avoidCables(p: Plane, s: Surroundings, aim: Vec3): Vec3 {
  const { position, velocity } = p.flight;
  for (const t of s.things) {
    if (!TARGETS[t.kind].tethered || t.status !== 'whole') continue;
    if (position.y > t.position.y + 60) continue;
    const x = t.position.x - position.x;
    const z = t.position.z - position.z;
    const v2 = Math.max(velocity.x ** 2 + velocity.z ** 2, 1);
    const time = (x * velocity.x + z * velocity.z) / v2;
    if (time < 0 || time > 5) continue;
    const mx = x - velocity.x * time;
    const mz = z - velocity.z * time;
    const miss = Math.hypot(mx, mz);
    if (miss > 45) continue;
    // Round it on the side where the way is shorter.
    const speed = Math.sqrt(v2);
    const side = mx * -velocity.z + mz * velocity.x > 0 ? -1 : 1;
    const around = vec((-velocity.z / speed) * side, 0.05, (velocity.x / speed) * side);
    return normalize(vec(), addScaled(vec(), aim, around, 1.1 * (1 - time / 6)));
  }
  return aim;
}

export const nearEdge = ({ halfWidth, halfDepth }: Ground, at: Vec3): boolean =>
  !(Math.abs(at.x) < halfWidth * 0.93 && Math.abs(at.z) < halfDepth * 0.93);

/** Turns back at the edge of the map. */
export function stayInside(p: Plane, s: Surroundings, aim: Vec3): Vec3 {
  const at = p.flight.position;
  if (!nearEdge(s.ground, at)) return aim;
  return normalize(vec(), vec(-at.x, 0, -at.z));
}

/**
 * Pulls out in time. For every heading it estimates the height lost by rolling the lift
 * towards it and pulling; upside down in a steep dive, pulling through can be the shorter
 * way. When even the best way out needs most of the height left, it is taken.
 */
export function clearGround(p: Plane, s: Surroundings, aim: Vec3, skill: number): Vec3 {
  const f = p.flight;
  const spec = AIRCRAFT[p.type];
  const speed = Math.max(length(f.velocity), 1);
  let highest = 0;
  for (const t of [0, 1.5, 3, 5])
    highest = Math.max(
      highest,
      s.ground.height(f.position.x + f.velocity.x * t, f.position.z + f.velocity.z * t),
    );
  const height = f.position.y - highest;
  const sink = Math.max(0, -f.velocity.y);
  if (height > 200 + sink * 14) return aim;

  const q = 0.5 * density(f.position.y) * speed * speed;
  const weight = spec.mass.loaded * 9.81;
  const most = Math.min(spec.limits.flown ?? 5.2, 5.2);
  const load = clamp((q * spec.wing.area * spec.wing.clMaxRoot * 0.85) / weight, 1.3, most);
  const radius = (speed * speed) / ((load - 0.6) * 9.81);
  const roll =
    ((2 * spec.controls.rollHelix * speed) / spec.wing.span) *
    authority(spec.controls.fullAileronTo, q) *
    twistLoss(spec, q) *
    0.8;
  let least = Infinity;
  let way = aim;
  const path = normalize(vec(), f.velocity);
  for (const h of HEADINGS) {
    const body = unrotate(vec(), f.attitude, h);
    const bank = Math.abs(Math.atan2(body.x, body.y));
    const arc = Math.acos(clamp(dot(path, h), -1, 1));
    const loss = sink * (0.35 + bank / Math.max(roll, 0.1)) + radius * (1 - Math.cos(arc));
    if (loss < least) {
      least = loss;
      way = h;
    }
  }
  // Low down nobody pulls through: a turn that lowers the nose would end in the ground.
  const need = 55 + (1.2 + 0.5 * (1 - skill)) * least * (sink > 3 ? 1 : 0.15);
  if (height > need) {
    if (height < 450 && aim.y < -0.12) {
      const flat = normalize(vec(), vec(aim.x, 0, aim.z));
      return normalize(vec(), addScaled(vec(), flat, vec(0, 1, 0), -0.12));
    }
    return aim;
  }
  p.command.effort = 1;
  p.command.boost = false;
  return way;
}
