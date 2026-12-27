import { clamp, length, normalize, vec, type Vec3 } from '@df3d/shared';
import { density, fromField, onField, type Field } from '@df3d/world';
import { stallSpeed, type Airframe } from '../../flight/index.ts';
import { DECK_GLIDE as GLIDE, wireOf } from '../paddles.ts';
import type { Plane } from '../types.ts';
import type { FieldTask } from './airfield.ts';
import type { Surroundings } from './fighter.ts';
import { avoidOthers, clearGround } from './safety.ts';

/** Aircraft stand in two staggered rows at the end of the deck, the first ones farther ahead. */
const APART = 13;
const BESIDE = 5.4;
const FIRST = 72;
const SPOTS = 5;

/** Where the aircraft with this number stands on a deck, and when it may start to roll. */
export function spotOnDeck(
  f: Field,
  slot: number,
): { along: number; across: number; from: number } {
  const place = Math.min(slot, SPOTS * 2 - 1);
  return {
    along: -f.length / 2 + FIRST - place * (APART / 2),
    across: place % 2 ? BESIDE : -BESIDE,
    from: 2 + slot * 5,
  };
}

/** Metres astern where the last leg begins, and how far abeam the way there leads. */
const FINAL = 1000;
const ABEAM = 1000;
const PATTERN = 170;
/** Farther than this (m) from the ship nobody slows down yet. */
const CRUISE = 7000;
/** Closer to the ship than this (m) the approach has to be right, or it is flown once more. */
const DECISION = 260;
/** Metres below the path that still do not matter. */
const LOW = 3;
/** How far (m) below the deck, 60 m ahead, a pilot points who wants to come down now. */
const SETTLE = 3;
/** Nobody turns hard lower than this (m) above the deck. */
const TURNS_ABOVE = 120;

const mostOf = (list: readonly number[]): number => list[list.length - 1] ?? 0;

/**
 * Comes home to a ship: past it on one side, round behind it, and down a steady path that ends among
 * the wires. Everything is measured on the deck, which moves; only the aim adds its motion.
 */
export function landOnDeck(
  p: Plane,
  t: FieldTask,
  f: Field,
  s: Surroundings,
  frame: Airframe,
  skill: number,
): void {
  const { position, velocity, touch } = p.flight;
  const c = p.command;
  const { velocity: way, wires } = f.deck!;
  const { along, across } = onField(f, position.x, position.z);
  const high = position.y - f.y - frame.gear.standing;
  const speed = length(velocity);
  // Wings with holes carry less, so everything is flown a little faster.
  const { leftWing, rightWing } = p.flight.health;
  const carries = clamp((leftWing + rightWing) / 2, 0.3, 1);
  const stall = stallSpeed(frame, density(position.y), p.flight.burden.mass) / Math.sqrt(carries);
  const goal = wireOf(f);
  const left = goal - along;
  const over = Math.hypot(velocity.x - way.x, velocity.z - way.z);
  c.gear = true;
  c.brakes = false;

  if (t.stage === 'rolling' || touch.wheels[0] + touch.wheels[1] > 0) {
    t.stage = 'rolling';
    // No wire has caught the hook: full throttle, and round once more.
    if (p.flight.held === 0 && along > mostOf(wires) && over > 12) {
      t.stage = 'leaving';
      t.lane = 0;
    }
    c.throttle = t.stage === 'leaving' ? 1 : 0;
    c.flaps = true;
    c.brakes = t.stage === 'rolling';
    c.aim = towards(position, fromField(f, along + 300, 0), position.y);
    return;
  }

  if (t.stage === 'final') {
    c.flaps = true;
    // Relative to the ship the path is a line; the way of the ship comes on top of it.
    const far = clamp(left * 0.4, 60, 260);
    const base = f.y + frame.gear.standing;
    const ahead = fromField(f, along + far, across * 0.25);
    const crossed = along > -f.length / 2 + 4;
    // With the throttle closed an aircraft with much wing would float past the wires.
    const settles = crossed && high < 6 ? SETTLE : 0;
    const path = base + Math.max(0, left - far) * GLIDE - settles;
    const flat = Math.max(Math.hypot(ahead.x - position.x, ahead.z - position.z), 1);
    c.aim = normalize(
      vec(),
      vec(
        ((ahead.x - position.x) / flat) * over + way.x,
        ((path - position.y) / flat) * over,
        ((ahead.z - position.z) / flat) * over + way.z,
      ),
    );
    const approach = stall * 1.06;
    // Holes also cost speed: whoever sinks below the path needs more than an unhurt aircraft.
    const low = Math.max(0, left * GLIDE - high - LOW);
    c.throttle =
      crossed && high < 6
        ? 0
        : clamp(0.42 + (approach - speed) * 0.1 + low * 0.04, 0.05, low > 0 ? 0.85 : 0.61);
    const astray =
      Math.abs(across) > 7 + left * 0.06 || Math.abs(high - left * GLIDE) > 6 + left * 0.03;
    const late = along > mostOf(wires) && high > 1;
    if ((left < DECISION && left > 20 && astray) || late || (left < 600 && fouled(p, f, s))) {
      t.stage = 'leaving';
      t.lane = across > 0 ? 25 : -25;
      c.throttle = 1;
    }
    return;
  }

  // Around the ship: outbound past it to a place astern, then inbound onto its wake.
  const slow = speed < 1.4 * stall;
  const fast = speed > 1.75 * stall;
  c.flaps = slow && p.flight.flaps > 0.3;
  const side = across >= 0 ? 1 : -1;
  const wide = t.stage === 'outbound';
  // Only close to the wake: from abeam the way leads to the place astern first.
  if (wide && left > FINAL + 900 && left < FINAL + 3500 && Math.abs(across) < 1700)
    t.stage = 'inbound';
  if (!wide && left < FINAL * 0.6) t.stage = 'outbound';
  if (t.stage === 'outbound' && high < TURNS_ABOVE) {
    // Low behind the ship, with somebody else on the last leg: straight on and up before any turn.
    const flat = Math.max(Math.hypot(velocity.x, velocity.z), 1);
    c.gear = false;
    c.aim = normalize(vec(), vec(velocity.x / flat, slow ? 0.08 : 0.16, velocity.z / flat));
    c.throttle = 1;
    return;
  }
  const mark = wide
    ? fromField(f, goal - FINAL - 1500, side * ABEAM)
    : fromField(f, along + 420 + Math.abs(across) * 0.4, 0);
  const flat = Math.hypot(mark.x - position.x, mark.z - position.z);
  const cruise = wide && flat > CRUISE;
  // Everybody waits at a height of his own.
  const stack = wide ? (p.id % 4) * 40 : 0;
  const height = f.y + (cruise ? 600 : wide ? PATTERN : Math.min(left * GLIDE, PATTERN)) + stack;
  const drop = clamp(height - position.y, -0.16 * flat, (slow ? 0.07 : 0.15) * flat);
  const falls = velocity.y < -25;
  c.gear = !falls && (!wide || (!cruise && speed > 1.9 * stall && speed < 2.6 * stall));
  c.aim = avoidOthers(p, s, towards(position, mark, position.y + drop));
  if (falls || position.y > 260) c.aim = clearGround(p, s, c.aim, skill);
  if (position.y < 45) c.aim.y = Math.max(c.aim.y, slow ? 0.06 : 0.12);
  c.throttle = slow
    ? 1
    : cruise
      ? 0.88
      : clamp(0.5 + ((wide ? 1.7 : 1.35) * stall - speed) * 0.05, fast ? 0 : 0.12, 0.9);
  if (wide || left > FINAL + 350 || fast) return;
  const lined = Math.abs(across) < 60 + left * 0.08 && heading(f, velocity) > 0.94;
  if (lined && Math.abs(high - left * GLIDE) < 90 && !queued(p, t, f, s, along)) t.stage = 'final';
}

const towards = (from: Vec3, to: { x: number; z: number }, y: number): Vec3 =>
  normalize(vec(), vec(to.x - from.x, y - from.y, to.z - from.z));

/** Somebody stands where the wires are, and has not been there for long. */
const fouled = (p: Plane, f: Field, s: Surroundings): boolean =>
  s.planes.some((o) => {
    if (o === p || !o.grounded || o.status !== 'flying' || o.still > 15) return false;
    const { along, across } = onField(f, o.flight.position.x, o.flight.position.z);
    return (
      along < mostOf(f.deck!.wires) + 30 &&
      Math.abs(along) < f.length / 2 &&
      Math.abs(across) < f.width
    );
  });

/** Somebody else is on the last leg already. */
const queued = (p: Plane, t: FieldTask, f: Field, s: Surroundings, along: number): boolean =>
  s.planes.some((o) => {
    const other = o.mind?.task;
    if (o === p || o.status !== 'flying' || other?.stage !== 'final' || other.field !== t.field)
      return false;
    const gap = onField(f, o.flight.position.x, o.flight.position.z).along - along;
    return gap > 0;
  });

/** Cosine of the angle between a way and the deck, seen from above. */
const heading = (f: Field, v: Vec3): number =>
  (v.x * Math.sin(f.heading) - v.z * Math.cos(f.heading)) / Math.max(Math.hypot(v.x, v.z), 1e-3);
