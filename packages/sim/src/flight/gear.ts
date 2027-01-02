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
  sub,
  unrotate,
  vec,
  type Vec3,
} from '@df3d/shared';
import { covers, deckMotion, GRAVITY, onField, type Field, type Ground } from '@df3d/world';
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
  /** Its farthest swing at a walking pace, as a share of that of a tail wheel. */
  steers: number;
  /** Angle of the nose (rad) at which the tail would scrape the ground. */
  scrape: number;
  /** Where the hook hangs from; null without one. */
  hook: Vec3 | null;
  mass: number;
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
    steers: gear.steers === undefined ? NOSE_STEERING : gear.steers / STEERING,
    scrape: Math.min(
      ...hull
        .filter((p) => p.z > main.z + 1)
        .map((p) => Math.atan2(p.y - main.y - gear.stroke, p.z - main.z)),
    ),
    hook: gear.hook ? vec(0, tail.y, tail.z) : null,
    mass: spec.mass.loaded,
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
/** Tyres roll more easily on planks. */
const PLANKS = 0.022;
/** Deeper (m) than this in a deck: the aircraft has struck the end or the side of the ship. */
const STRUCK = 0.9;
const RUIN = 100;
/** Full swing of the steered tail wheel (rad). */
const STEERING = 0.4;
/** A nose wheel turns less: it steers at high speeds. */
const NOSE_STEERING = 0.35;
/** Speeds (m/s) between which wheels that swing far out turn back to that. */
const WALKS = 8;
const RUNS = 20;

const normal = vec();
const at = vec();
const motion = vec();
const push = vec();
const ahead = vec();
const side = vec();
const arm = vec();
const nose = vec();
const right = vec();
/** The deck below, whose planks move; null on land. */
let planks: Field | null = null;
const under = vec();

/** Adds the forces of the ground (body axes) to those of the air. */
export function touchGround(
  s: FlightState,
  ground: Ground,
  u: Undercarriage,
  sum: Sum,
  dt: number,
): void {
  const { position: o, touch: t } = s;
  t.clearance = o.y - ground.height(o.x, o.z);
  t.sink = t.blow = 0;
  t.belly = false;
  // Wheels and wings reach the deck before the middle of the aircraft does.
  const deck = ground.deckAt?.(o.x, o.z, u.reach) ?? null;
  t.deck = deck !== null && covers(deck, o.x, o.z);
  if (u.hook) lowerHook(s, u, deck);
  if (Math.min(t.clearance, deck ? o.y - deck.y : Infinity) > u.reach) {
    t.wheels[0] = t.wheels[1] = t.wheels[2] = 0;
    return;
  }
  if (deck) {
    set(normal, 0, 1, 0);
  } else {
    const d = 5;
    set(
      normal,
      (ground.height(o.x - d, o.z) - ground.height(o.x + d, o.z)) / (2 * d),
      1,
      (ground.height(o.x, o.z - d) - ground.height(o.x, o.z + d)) / (2 * d),
    );
    normalize(normal, normal);
  }
  planks = deck;
  // The way the aircraft points along the ground.
  rotate(nose, s.attitude, set(nose, 0, 0, -1));
  addScaled(nose, nose, normal, -dot(nose, normal));
  normalize(nose, nose);
  cross(right, nose, normal);
  t.lead = deck ? leadAlong(deck, o) : 0;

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
    if (deck && depth > STRUCK) return strike(s);
    const sinking = -dot(motion, normal);
    if (before === 0) t.sink = Math.max(t.sink, sinking);
    const stop = Math.max(0, depth - w.stroke) * w.spring * 7;
    const load = Math.max(0, depth * w.spring + stop + sinking * w.damping);
    // Turning the nose right means that the tail runs out to the left, or the nose to the right.
    const swing = i === 2 ? s.controls.yaw * STEERING * (u.nose ? -noseSwing(u, s) : 1) : 0;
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
    const free = deck ? PLANKS : i === 2 ? u.tailDrag : ROLLING;
    const grip = free + u.brakes * clamp(s.brakes * uneven, 0, 1);
    rub(sum, s, w.at, load, [
      // On a deck with the wind of the ship over it brakes have to hold firmly.
      [ahead, grip * clamp(along / (deck ? 0.06 : 0.4), -1, 1)],
      [side, SIDEWAYS * clamp(across / Math.max(0.4, 0.12 * Math.abs(along)), -1, 1)],
    ]);
  }

  for (const p of u.hull) {
    const depth = reachDown(s, ground, p);
    if (depth <= 0) continue;
    if (deck && depth > STRUCK) return strike(s);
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
  if (deck) holdBack(s, u, deck, sum, dt);
}

/** Farthest swing of a wheel under the nose: a giant turns on a strip only at a walking pace. */
function noseSwing(u: Undercarriage, { velocity: v }: FlightState): number {
  if (u.steers <= NOSE_STEERING) return NOSE_STEERING;
  const quick = clamp((Math.hypot(v.x, v.z) - WALKS) / (RUNS - WALKS), 0, 1);
  return u.steers + (NOSE_STEERING - u.steers) * quick;
}

/** From the way of `nose` to the one that leads onto the middle of a deck and along it. */
function leadAlong(deck: Field, o: Vec3): number {
  const { across } = onField(deck, o.x, o.z);
  const off = deck.heading - clamp(across * 0.03, -0.2, 0.2) - Math.atan2(nose.x, -nose.z);
  return Math.atan2(Math.sin(off), Math.cos(off));
}

/** Nothing is left of an aircraft that flies against a ship. */
function strike({ touch: t }: FlightState): void {
  t.belly = true;
  t.blow = RUIN;
}

/** The hook comes down with the wheels once the aircraft flies, and goes up when it has stopped. */
function lowerHook(s: FlightState, u: Undercarriage, deck: Field | null): void {
  if (s.gear < LOCKED) {
    s.hook = false;
    s.held = 0;
  } else if (!s.hook) {
    const high = deck ? s.position.y - deck.y : s.touch.clearance;
    s.hook = high > u.standing + HOOK_DOWN;
  }
  if (!deck) s.held = 0;
}

/** Height (m) over the wheels at which the hook comes down, and how far it hangs below the tail. */
const HOOK_DOWN = 1.5;
const HANGS = 1.25;
/** Metres in which a wire stops an aircraft, whatever its speed. */
const PAID_OUT = 32;
/** Slower than this (m/s) over the deck no wire holds, and below the other one it lets go. */
const CATCHES = 5;
const LETS_GO = 0.5;

/** The wires across a deck: one that the hook meets stops the aircraft in a few lengths. */
function holdBack(s: FlightState, u: Undercarriage, deck: Field, sum: Sum, dt: number): void {
  if (!s.hook || !u.hook) return;
  rotate(at, s.attitude, u.hook);
  add(at, at, s.position);
  deckMotion(under, deck, at.x, at.z);
  sub(motion, s.velocity, under);
  const { along, across } = onField(deck, at.x, at.z);
  const speed = motion.x * Math.sin(deck.heading) - motion.z * Math.cos(deck.heading);
  if (s.held === 0) {
    if (speed < CATCHES || at.y - deck.y > HANGS || Math.abs(across) > deck.width / 2) return;
    const before = along - speed * dt;
    if (!deck.deck!.wires.some((w) => before < w && along >= w)) return;
    s.held = speed ** 2 / (2 * PAID_OUT);
  }
  if (speed < LETS_GO) {
    s.held = 0;
    s.hook = false;
    return;
  }
  // It pulls at the tail against the way over the deck, and so keeps the nose straight.
  const flat = Math.max(Math.hypot(motion.x, motion.z), 1e-3);
  const pull = ((u.mass + s.burden.mass) * s.held) / flat;
  unrotate(push, s.attitude, set(push, -motion.x * pull, 0, -motion.z * pull));
  add(sum.force, sum.force, push);
  add(sum.moment, sum.moment, cross(arm, set(at, 0, 0, u.hook.z), push));
}

/** Force and moment in body axes that a step adds up. */
export interface Sum {
  force: Vec3;
  moment: Vec3;
}

/** How deep a place of the aircraft is in the ground; sets `motion` to its speed over it. */
function reachDown(s: FlightState, ground: Ground, place: Vec3): number {
  rotate(at, s.attitude, place);
  add(at, at, s.position);
  const depth = (ground.height(at.x, at.z) - at.y) * normal.y;
  if (depth <= 0) return depth;
  add(motion, s.velocity, rotate(motion, s.attitude, cross(motion, s.rate, place)));
  if (planks) {
    deckMotion(under, planks, at.x, at.z);
    sub(motion, motion, under);
  }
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
