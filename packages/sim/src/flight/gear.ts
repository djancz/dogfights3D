import type { AircraftSpec } from '@df3d/aircraft';
import {
  add,
  addScaled,
  clamp,
  cross,
  degToRad,
  dot,
  normalize,
  rotate,
  scale,
  set,
  unrotate,
  vec,
  type Vec3,
} from '@df3d/shared';
import { GRAVITY, type Ground } from '@df3d/world';
import { decksOf, swept } from './airframe.ts';
import type { FlightState } from './state.ts';

/**
 * What happens when an aircraft touches the ground: wheels on sprung legs, and the hull when the
 * wheels are not there. Both push and rub at their own places, so bounces, ground loops, a nose
 * over and a belly landing follow from where the forces act.
 */
export interface Undercarriage {
  wheels: readonly Wheel[];
  /** Lowest places of hull and wing tips. */
  hull: readonly Vec3[];
  /** Lowest points of the propeller discs. */
  propellers: readonly Vec3[];
  /** Spring and damping of one hull point. */
  hullSpring: number;
  hullDamping: number;
  /** Height of the centre of gravity standing on level wheels, and the angle of the nose there. */
  standing: number;
  standingPitch: number;
  /** Nothing touches above this height. */
  reach: number;
  /** Sinking speed at which a leg gives way. */
  strength: number;
  /** Legs that never fold. */
  fixed: boolean;
  /** Share of the load with which the tail holds back, and the wheels when braked. */
  tailDrag: number;
  brakes: number;
  /** The third wheel is under the nose. */
  nose: boolean;
  /** Angle of the nose (rad) at which the tail would scrape the ground. */
  scrape: number;
}

interface Wheel {
  at: Vec3;
  stroke: number;
  spring: number;
  damping: number;
}

/** A leg breaks at this many times the harmless sinking speed, or when dragged sideways fast. */
const LEG_RESERVE = 1.7;
const LEG_SIDEWAYS = 13;

/** Share of the travel used when the aircraft stands still. */
const SAG = 0.4;

export function buildGear(spec: AircraftSpec): Undercarriage {
  const { gear } = spec;
  const weight = spec.mass.loaded * GRAVITY;
  const { main, tail } = gear;
  // The third wheel may stand under the nose as well: then both differences change their sign.
  const tailShare = -main.z / (tail.z - main.z);
  const wheel = (at: Vec3, load: number, stroke: number): Wheel => {
    const spring = load / (SAG * stroke);
    return { at, stroke, spring, damping: 1.1 * Math.sqrt((spring * load) / GRAVITY) };
  };
  const each = (weight * (1 - tailShare)) / 2;
  const hull = spec.hull
    .filter((p) => p.module === 'body')
    .flatMap((p) => [p.a, p.b].map(([x, y, z]) => vec(x, y - p.r, z)));
  for (const m of spec.engine.mounts) hull.push(vec(m.x, m.y - 0.45, m.z));
  // Level it is the lowest wing that touches, but with much bank an upper one.
  let widest = 0;
  for (const w of decksOf(spec)) {
    const half = w.span / 2;
    const tip = w.rootY + half * Math.tan(degToRad(w.dihedralDeg));
    const back = w.quarterZ + swept(spec, half);
    hull.push(vec(half, tip, back), vec(-half, tip, back));
    widest = Math.max(widest, half);
  }
  const pitch = gear.nose
    ? Math.atan2(main.y - tail.y, main.z - tail.z)
    : Math.atan2(tail.y - main.y, tail.z - main.z);
  const { engine } = spec;
  return {
    wheels: [
      wheel(vec(-main.x, main.y, main.z), each, gear.stroke),
      wheel(vec(main.x, main.y, main.z), each, gear.stroke),
      wheel(vec(0, tail.y, tail.z), weight * tailShare, gear.stroke * 0.6),
    ],
    hull,
    propellers:
      engine.kind === 'jet'
        ? []
        : engine.mounts.map((m) => vec(m.x, m.y - engine.propeller.diameter / 2, m.z - 0.2)),
    hullSpring: weight * 5,
    hullDamping: spec.mass.loaded * 1.6,
    standing: -main.y * Math.cos(pitch) - main.z * Math.sin(pitch) - SAG * gear.stroke,
    standingPitch: pitch,
    reach: Math.max(widest, spec.length / 2) + 2,
    strength: gear.sink * LEG_RESERVE,
    fixed: gear.fixed ?? false,
    tailDrag: gear.skid ? SKID : ROLLING,
    brakes: gear.skid ? 0 : gear.nose ? DISCS : BRAKED,
    nose: gear.nose ?? false,
    scrape: Math.min(
      ...hull
        .filter((p) => p.z > main.z + 1)
        .map((p) => Math.atan2(p.y - main.y - gear.stroke, p.z - main.z)),
    ),
  };
}

/** Wheels bear once the legs are locked. */
export const LOCKED = 0.95;
/** Grip of tyres on grass: rolling, braked, and sideways. */
const ROLLING = 0.045;
const BRAKED = 0.3;
/** Disc brakes that never lock; with three wheels nothing tips over. */
const DISCS = 0.45;
/** A skid ploughs through the grass. */
const SKID = 0.45;
const SIDEWAYS = 0.7;
const SCRAPING = 0.5;
/** Full swing of the steered tail wheel (rad). */
const STEERING = 0.4;
/** A nose wheel turns less: it steers at high speeds. */
const NOSE_STEERING = 0.35;

const normal = vec();
const at = vec();
const motion = vec();
const push = vec();
const ahead = vec();
const side = vec();
const arm = vec();
const nose = vec();
const right = vec();

/** Adds the forces of the ground (body axes) to those of the air. */
export function touchGround(s: FlightState, ground: Ground, u: Undercarriage, sum: Sum): void {
  const { position: o, touch: t } = s;
  t.clearance = o.y - ground.height(o.x, o.z);
  t.sink = t.blow = 0;
  t.belly = false;
  if (t.clearance > u.reach) {
    t.wheels[0] = t.wheels[1] = t.wheels[2] = 0;
    return;
  }
  const d = 5;
  set(
    normal,
    (ground.height(o.x - d, o.z) - ground.height(o.x + d, o.z)) / (2 * d),
    1,
    (ground.height(o.x, o.z - d) - ground.height(o.x, o.z + d)) / (2 * d),
  );
  normalize(normal, normal);
  // The way the aircraft points along the ground.
  rotate(nose, s.attitude, set(nose, 0, 0, -1));
  addScaled(nose, nose, normal, -dot(nose, normal));
  normalize(nose, nose);
  cross(right, nose, normal);

  const down = u.fixed || s.gear >= LOCKED;
  for (let i = 0; i < 3; i++) {
    const w = u.wheels[i]!;
    const sound = i < 2 ? s.health.legs[i]! > 0 : true;
    const before = t.wheels[i]!;
    // A tail wheel stays out; one under the nose folds with the others.
    const out = down || (i === 2 && !u.nose);
    const depth = sound && out ? reachDown(s, ground, w.at) : 0;
    t.wheels[i] = Math.max(0, depth);
    if (depth <= 0) continue;
    const sinking = -dot(motion, normal);
    if (before === 0) t.sink = Math.max(t.sink, sinking);
    const stop = Math.max(0, depth - w.stroke) * w.spring * 7;
    const load = Math.max(0, depth * w.spring + stop + sinking * w.damping);
    // Turning the nose right means that the tail runs out to the left, or the nose to the right.
    const swing = i === 2 ? s.controls.yaw * STEERING * (u.nose ? -NOSE_STEERING : 1) : 0;
    addScaled(ahead, scale(ahead, nose, Math.cos(swing)), right, -Math.sin(swing));
    cross(side, ahead, normal);
    const along = dot(motion, ahead);
    const across = dot(motion, side);
    if (i < 2 && (sinking > u.strength || Math.abs(across) > LEG_SIDEWAYS)) {
      s.health.legs[i] = 0;
      t.wheels[i] = 0;
      continue;
    }
    const uneven = i === 0 ? 1 - s.controls.yaw : i === 1 ? 1 + s.controls.yaw : 0;
    const grip = (i === 2 ? u.tailDrag : ROLLING) + u.brakes * clamp(s.brakes * uneven, 0, 1);
    rub(sum, s, w.at, load, [
      [ahead, grip * clamp(along / 0.4, -1, 1)],
      [side, SIDEWAYS * clamp(across / Math.max(0.4, 0.12 * Math.abs(along)), -1, 1)],
    ]);
  }

  for (const p of u.hull) {
    const depth = reachDown(s, ground, p);
    if (depth <= 0) continue;
    const sinking = -dot(motion, normal);
    t.belly = true;
    t.blow = Math.max(t.blow, sinking);
    const load = Math.max(0, depth * u.hullSpring + sinking * u.hullDamping);
    addScaled(motion, motion, normal, sinking);
    const slide = Math.sqrt(dot(motion, motion));
    if (slide > 1e-6) scale(motion, motion, 1 / slide);
    rub(sum, s, p, load, [[motion, SCRAPING * clamp(slide / 0.5, 0, 1)]]);
  }
  u.propellers.forEach((p, i) => {
    if (s.health.engines[i]! > 0 && reachDown(s, ground, p) > 0.04) s.health.engines[i] = 0;
  });
}

/** Force and moment in body axes that a step adds up. */
export interface Sum {
  force: Vec3;
  moment: Vec3;
}

/** How deep a place of the aircraft is in the ground; sets `motion` to its speed in the world. */
function reachDown(s: FlightState, ground: Ground, place: Vec3): number {
  rotate(at, s.attitude, place);
  add(at, at, s.position);
  const depth = (ground.height(at.x, at.z) - at.y) * normal.y;
  if (depth <= 0) return depth;
  add(motion, s.velocity, rotate(motion, s.attitude, cross(motion, s.rate, place)));
  return depth;
}

/** The ground pushes at a place along its normal and holds it back along the given directions. */
function rub(
  sum: Sum,
  s: FlightState,
  place: Vec3,
  load: number,
  brakes: readonly (readonly [Vec3, number])[],
): void {
  scale(push, normal, load);
  for (const [direction, grip] of brakes) addScaled(push, push, direction, -grip * load);
  unrotate(push, s.attitude, push);
  add(sum.force, sum.force, push);
  add(sum.moment, sum.moment, cross(arm, place, push));
}
