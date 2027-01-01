import { AIRCRAFT, eraOf, type AircraftSpec } from '@df3d/aircraft';
import { clamp, length, normalize, rotate, sub, vec, wrapAngle, type Vec3 } from '@df3d/shared';
import { density, fromField, GRAVITY, onField, type Field, type Ground } from '@df3d/world';
import { usable } from '../decks.ts';
import { groundSpeed } from '../landing.ts';
import { stallSpeed, type Airframe } from '../../flight/index.ts';
import type { Plane } from '../types.ts';
import type { Surroundings } from './fighter.ts';
import { escapes } from './jet.ts';
import type { BotMind } from './mind.ts';
import { landOnDeck, spotOnDeck } from './deck.ts';
import { avoidOthers, clearGround, isHeavy, respectLimits } from './safety.ts';

/** A bot's business with a strip: leaving it, or coming home to it. */
export interface FieldTask {
  field: number;
  /** Uses the strip against its heading. */
  reversed: boolean;
  stage: 'waiting' | 'leaving' | 'outbound' | 'inbound' | 'final' | 'rolling';
  /** Metres beside the middle of the strip, so that several can use it at once. */
  lane: number;
  /** When a waiting aircraft may go. */
  from: number;
}

const LANES = [0, -60, 60, -30, 30, -90, 90];
/** Aircraft standing side by side, and the distance between the rows. */
const ABREAST = 3;
const ROW = 48;
/** Distance between pairs on a runway. */
const PAIRS = 62;

/** Where the aircraft with this number stands before take-off, and when it may start to roll. */
export function parkingPlace(
  f: Field,
  slot: number,
): { along: number; across: number; from: number } {
  if (f.deck) return spotOnDeck(f, slot);
  // Side by side on the runway, two in each row.
  if (f.surface === 'concrete') {
    const pair = Math.floor(slot / 2);
    return {
      along: -f.length / 2 + 60 + (3 - Math.min(pair, 3)) * PAIRS,
      across: slot % 2 ? 13 : -13,
      from: 1.5 + pair * 5 + (slot % 2) * 1.6,
    };
  }
  const row = Math.floor(slot / ABREAST);
  const place = slot % ABREAST;
  return {
    along: -f.length / 2 + 40 + (2 - Math.min(row, 2)) * ROW - (place === 0 ? 0 : 14),
    across: place === 0 ? 0 : place === 1 ? 62 : -62,
    from: 1.5 + row * 7 + place * 0.8,
  };
}

/** The same strip, used from the other end. */
export const turned = (f: Field): Field => ({
  ...f,
  heading: f.heading + Math.PI,
  along: -f.along,
  across: -f.across,
});

const used = (ground: Ground, t: FieldTask): Field => {
  const f = ground.fields[t.field]!;
  return t.reversed ? turned(f) : f;
};

/** Glide path of an approach, steeper for slow aircraft with much drag, and where on the strip it ends. */
const glideOf = (p: Plane): number => 0.075 / Math.sqrt(eraOf(p.type).pace);
const touchPoint = (f: Field): number => -f.length / 2 + 80;
/** Farther than this (m) from the strip nobody slows down yet. */
const CRUISE = 9000;
/** Beginning of the final approach: metres before that point. */
const FINAL = 3600;

/** Chooses the nearest strip of the own side, and the end with the lower ground before it. */
export function headHome(p: Plane, ground: Ground): FieldTask | null {
  const at = p.flight.position;
  let best = -1;
  let least = Infinity;
  ground.fields.forEach((f, i) => {
    const away = Math.hypot(f.x - at.x, f.z - at.z);
    if (f.side === p.side && away < least && usable(f)) {
      least = away;
      best = i;
    }
  });
  const f = ground.fields[best];
  if (!f) return null;
  if (f.deck) return { field: best, reversed: false, stage: 'outbound', lane: 0, from: 0 };
  const final = FINAL * eraOf(p.type).reach;
  const glide = glideOf(p);
  const cost = (g: Field): number => {
    // How far hills reach into the glide path.
    let blocked = 0;
    for (let d = 200; d <= final; d += 200) {
      const q = fromField(g, touchPoint(g) - d, 0);
      const path = fromField(g, touchPoint(g), 0).y + d * glide;
      blocked = Math.max(blocked, ground.height(q.x, q.z) + 25 - path);
    }
    const q = fromField(g, -final, 0);
    return blocked * 400 + Math.hypot(q.x - at.x, q.z - at.z);
  };
  return {
    field: best,
    reversed: cost(turned(f)) < cost(f),
    stage: 'outbound',
    lane: f.surface === 'concrete' ? 0 : LANES[p.id % LANES.length]!,
    from: 0,
  };
}

/** Metres of the strip a take-off needs, and of a deck, into the wind of the ship's own speed. */
const RUN = 380;
const GIANT_RUN = 1500;
const DECK_RUN = 110;
/** Faster than this (m/s) over the deck a take-off is under way. */
const ROLLS = 6;

/** Takes off from where the aircraft is on a strip of its side; null when there is no room. */
export function leaveFrom(p: Plane, ground: Ground, now: number): FieldTask | null {
  const { position, attitude } = p.flight;
  const field = ground.fields.findIndex((f) => {
    const { along, across } = onField(f, position.x, position.z);
    return f.side === p.side && Math.abs(along) < f.length / 2 && Math.abs(across) < f.width / 2;
  });
  const f = ground.fields[field];
  if (!f) return null;
  const reversed = dotHeading(f, rotate(vec(), attitude, vec(0, 0, -1))) < 0;
  const { along, across } = onField(reversed ? turned(f) : f, position.x, position.z);
  if (f.deck) {
    // Whoever rolls already goes on, and whoever stands too far ahead stays there.
    const rolls = groundSpeed(p, ground) > ROLLS;
    if (!rolls && along > f.length / 2 - DECK_RUN) return null;
    return { field, reversed, stage: rolls ? 'leaving' : 'waiting', lane: across, from: now + 2 };
  }
  const run = isHeavy(AIRCRAFT[p.type]) ? GIANT_RUN : RUN * eraOf(p.type).reach;
  if (along > f.length / 2 - run) return null;
  return { field, reversed, stage: 'waiting', lane: across, from: now + 2 };
}

const towards = (from: Vec3, x: number, y: number, z: number): Vec3 =>
  normalize(vec(), sub(vec(), vec(x, y, z), from));

/** Farther aside (rad) than this nobody aims with a giant: it would pull up before it banks. */
const ASIDE = 0.8;

/** The same aim, but never so far aside that a giant climbs instead of turning. */
function turnFlat(p: Plane, aim: Vec3): Vec3 {
  const { x, z } = p.flight.velocity;
  const present = Math.atan2(x, -z);
  const aside = wrapAngle(Math.atan2(aim.x, -aim.z) - present);
  if (Math.abs(aside) <= ASIDE) return aim;
  const course = present + clamp(aside, -ASIDE, ASIDE);
  const flat = Math.hypot(aim.x, aim.z);
  return vec(Math.sin(course) * flat, aim.y, -Math.cos(course) * flat);
}

/**
 * Flies the part of a sortie that has to do with a strip. Returns false when the bot is free to
 * do something else.
 */
export function useField(p: Plane, mind: BotMind, s: Surroundings, frame: Airframe): boolean {
  const t = mind.task;
  if (!t) return false;
  const c = p.command;
  c.mode = 'assisted';
  c.pitch = c.roll = c.yaw = 0;
  c.boost = c.firePrimary = c.fireSecondary = false;
  // A giant may not be loaded with much anyway, and needs all of that to get out of the way.
  c.effort = isHeavy(AIRCRAFT[p.type]) ? 1 : 0.8;
  if (escapes(p, mind, s)) {
    if (p.flight.touch.clearance > 300) return true;
    // Too low to turn away: it lands, and trusts in its decoys.
    c.boost = false;
  }
  // The ship may have gone down in the meantime.
  if (!usable(used(s.ground, t))) {
    mind.task = null;
    return false;
  }
  if (t.stage === 'waiting' || t.stage === 'leaving') return leave(p, mind, t, s, frame);
  if (used(s.ground, t).deck) landOnDeck(p, t, used(s.ground, t), s, frame, mind.skill);
  else comeHome(p, mind, t, s, frame);
  return true;
}

/** Jets that hardly climb without their afterburner take off with it, and fly their circuits so. */
function weak({ engine: e, mass }: AircraftSpec): boolean {
  if (e.kind !== 'jet' || e.wet === undefined) return false;
  return e.dry * e.mounts.length * 1000 < 0.55 * mass.loaded * GRAVITY;
}

/** Lowest throttle on the approach for an engine that answers slowly: less where it is strong. */
function keptTurning({ engine: e, mass }: AircraftSpec): number {
  if (e.kind !== 'jet' || (e.spool ?? 0) <= 5) return 0;
  return Math.min(0.42, (0.12 * mass.loaded * GRAVITY) / (e.dry * e.mounts.length * 1000));
}

function leave(p: Plane, mind: BotMind, t: FieldTask, s: Surroundings, frame: Airframe): boolean {
  const f = used(s.ground, t);
  const { position, touch } = p.flight;
  const c = p.command;
  const place = onField(f, position.x, position.z);
  const high = touch.clearance - frame.gear.standing;
  c.gear = high < 10;
  c.flaps = false;
  c.brakes = t.stage === 'waiting';
  c.throttle = t.stage === 'waiting' ? 0 : 1;
  c.boost = t.stage === 'leaving' && weak(AIRCRAFT[p.type]);
  const ahead = fromField(f, place.along + 500, t.lane);
  const rise = AIRCRAFT[p.type].role === 'bomber' ? 38 : 75;
  c.aim = towards(position, ahead.x, position.y + (high > 10 ? rise : 0), ahead.z);
  if (t.stage === 'waiting') {
    if (s.now >= t.from) t.stage = 'leaving';
    return true;
  }
  const stall = stallSpeed(frame, density(position.y));
  // In a steep climb not every aircraft gets that fast; high up it has room to gather speed.
  if (high < 90 || (high < 250 && length(p.flight.velocity) < 1.45 * stall)) return true;
  mind.task = null;
  return false;
}

function comeHome(p: Plane, mind: BotMind, t: FieldTask, s: Surroundings, frame: Airframe): void {
  const f = used(s.ground, t);
  const { position, velocity, touch } = p.flight;
  const c = p.command;
  const place = onField(f, position.x, position.z);
  const end = touchPoint(f);
  const left = end - place.along;
  const speed = length(velocity);
  const stall = stallSpeed(frame, density(position.y));
  const base = fromField(f, end, t.lane);
  // The circuits of slower aircraft are smaller.
  const { pace, reach } = eraOf(p.type);
  const final = FINAL * reach;
  const glide = glideOf(p);
  // Without flaps the speed has to be gone before the last leg.
  const spec = AIRCRAFT[p.type];
  // A jet needs its speed for the turns, and its engine takes seconds to answer.
  // A giant is flown like one with propellers. It gathers speed on the way down, and keeps it.
  const heavy = isHeavy(spec);
  const jet = spec.engine.kind === 'jet' && !heavy;
  const easy = heavy
    ? t.stage === 'outbound'
      ? 2.2
      : 1.55
    : jet
      ? t.stage === 'outbound'
        ? 2.9
        : 2.2
      : spec.wing.flap.to > 0
        ? 1.85
        : 1.5;

  if (t.stage === 'outbound' || t.stage === 'inbound') {
    const slow = speed < (jet ? 1.85 : 1.4) * stall;
    if (jet) c.effort = 0.5;
    // A clean aircraft hardly slows down by itself: the wheels go out early to brake it.
    const fast = speed > (jet ? 2.5 : heavy ? 1.75 : 2) * stall;
    c.gear = t.stage === 'inbound' && speed > 1.75 * stall && speed < 2.6 * stall;
    c.brakes = false;
    c.boost = t.stage === 'outbound' && speed < 2.4 * stall && weak(spec);
    // After a missed approach the flaps carry until there is speed again.
    c.flaps = slow && p.flight.flaps > 0.3;
    let goal: { x: number; y: number; z: number };
    if (t.stage === 'outbound') {
      // Past the strip on one side, far enough out to turn in.
      const wide = 1900 * reach + 9 * Math.abs(t.lane);
      goal = fromField(f, end - final - 2400 * reach, (place.across >= 0 ? 1 : -1) * wide);
      if (left > final + 1700 * reach) t.stage = 'inbound';
    } else {
      // Slide onto the extended middle of the strip.
      const aside = Math.abs(place.across - t.lane);
      goal = fromField(f, place.along + 900 * reach + aside * 0.45, t.lane);
      if (left < final * 0.6) t.stage = 'outbound';
    }
    if (touch.clearance < 70) {
      // Low after a missed approach: straight on and up first.
      const v = velocity;
      const flat = Math.max(Math.hypot(v.x, v.z), 1);
      c.aim = normalize(vec(), vec(v.x / flat, slow ? 0.08 : 0.16, v.z / flat));
      c.throttle = 1;
      return;
    }
    const flat = Math.hypot(goal.x - position.x, goal.z - position.z);
    // The way back from the other coast is flown at a cruise, well above the sea.
    const cruise = t.stage === 'outbound' && flat > CRUISE * reach;
    // Everybody has a height of his own until he lines up.
    const stack = t.stage === 'outbound' ? (p.id % 5) * 45 : 0;
    const height =
      base.y + (cruise ? 600 : Math.min(left, final + 400 * reach) * glide + 40) + stack;
    const steepest = slow ? 0.07 : 0.15;
    // The nose of a B-52 points down in level flight: what counts for a giant is its path. In a
    // bank the angle of its wings leads around the turn and not up.
    const upright = rotate(vec(), p.flight.attitude, vec(0, 1, 0)).y;
    const nose = heavy ? (p.flight.angle - frame.wingRigging) * upright : 0;
    // It slows down only as long as it hardly sinks.
    const sinks = heavy ? (t.stage === 'inbound' && fast ? 0.04 : 0.085) : 0.16;
    const drop = clamp(height - position.y, -sinks * flat, steepest * flat) + nose * flat;
    const there = towards(position, goal.x, position.y + drop, goal.z);
    const aim = avoidOthers(p, s, heavy ? turnFlat(p, there) : there);
    c.aim = clearGround(p, s, aim, mind.skill);
    if (cruise && !slow) c.gear = false;
    c.throttle =
      slow || c.boost
        ? 1
        : cruise
          ? 0.88
          : clamp(
              0.55 + ((easy * stall - speed) * (heavy ? 0.1 : 0.04)) / pace,
              jet ? 0.25 : fast || heavy ? 0 : 0.15,
              0.85,
            );
    if (heavy) c.aim = respectLimits(p, c.aim);
    c.brakes = heavy && speed > Math.min((easy + 0.2) * stall, 0.8 * spec.limits.neverExceed);
    const lined = left < final + 900 * reach && Math.abs(place.across - t.lane) < 260;
    const high = position.y - (base.y + left * glide);
    const near = high > -70 * reach && high < 170 * Math.sqrt(reach);
    if (t.stage !== 'inbound' || !lined || fast || !near) return;
    if (dotHeading(f, velocity) < 0.93) return;
    const busy = s.planes.some((o) => {
      const other = o.mind?.task;
      if (o === p || other?.stage !== 'final' || other.field !== t.field) return false;
      const gap = onField(f, o.flight.position.x, o.flight.position.z).along - place.along;
      return other.lane === t.lane && gap > 0 && gap < 500;
    });
    t.stage = busy ? 'outbound' : 'final';
    return;
  }

  c.gear = true;
  const onStrip =
    Math.abs(place.along) < f.length / 2 + 60 && Math.abs(place.across) < f.width / 2 + 30;
  if (t.stage === 'rolling' || (onStrip && touch.wheels[0] + touch.wheels[1] > 0)) {
    t.stage = 'rolling';
    const ahead = fromField(f, place.along + 300, t.lane);
    c.aim = towards(position, ahead.x, position.y, ahead.z);
    c.throttle = 0;
    c.flaps = speed > 15;
    c.brakes = speed < (AIRCRAFT[p.type].gear.nose ? 1.4 : 0.8) * stall;
    return;
  }

  c.flaps = left < 2600 * reach;
  c.brakes = false;
  const over = touch.clearance < frame.gear.standing + 9;
  const far = over ? 400 * reach : clamp(left * 0.35, 160 * reach, 500 * reach);
  const ahead = fromField(f, place.along + far, t.lane + (place.across - t.lane) * 0.35);
  // Hills and woods under the glide path are passed with room to spare.
  const hill = left > 350 * reach ? highest(s.ground, position, ahead, 5) + 28 : 0;
  const path = Math.max(base.y + Math.max(0, left - far) * glide + 2, hill);
  c.aim = towards(position, ahead.x, over ? position.y - far * 0.04 : path, ahead.z);
  const approach = stall * (left > 1500 * reach ? 1.45 : jet ? 1.27 : 1.18);
  // Slender wings brake so much at a large angle that little power would not hold the speed.
  const slow = speed < approach - 3 * pace && touch.clearance > 60;
  const most = slow || left > 1200 * reach || position.y < base.y + left * glide - 12 ? 1 : 0.6;
  // An engine that takes long to answer is kept turning: from idle it would help too late.
  const least = heavy && speed > approach + 8 ? 0 : keptTurning(spec);
  c.brakes = heavy && speed > (over ? 1.1 * stall : approach + 12);
  c.throttle = over
    ? 0
    : clamp(0.4 + ((approach - speed) * 0.1) / pace, least, Math.max(most, least));
  // Too far beside or past the strip, or too fast to stop on it: once more.
  if (
    (left < 350 * reach && speed > 1.5 * stall) ||
    (left < 700 * reach && Math.abs(place.across - t.lane) > 70 && touch.clearance > 25) ||
    (left < -f.length * 0.48 && touch.clearance > frame.gear.standing + 2.5)
  )
    t.stage = 'outbound';
}

/** How far (m) an aircraft of 1918 glides from every metre of height. */
const GLIDE = 7;
/** Below this height (m) the pilot has made up his mind where to land. */
const DECIDES = 260;

/** The course, not far from the present one, that leads to the most open ground. */
function meadow(p: Plane, ground: Ground, course: number, high: number): number {
  let best = course;
  let least = Infinity;
  for (let i = -6; i <= 6; i++) {
    const way = course + i * 0.25;
    let cost = Math.abs(i) * 0.3;
    for (let k = 0.5; k <= 1.5; k += 0.1) {
      const x = p.flight.position.x + Math.sin(way) * high * GLIDE * k;
      const z = p.flight.position.z - Math.cos(way) * high * GLIDE * k;
      if (ground.isWater(x, z) || ground.isBlocked(x, z)) cost += 1;
    }
    if (cost < least) {
      least = cost;
      best = way;
    }
  }
  return best;
}

/**
 * Without an engine and without a parachute there is one way down: towards the own side as long as
 * there is height for it, then to the most open ground ahead.
 */
export function glideDown(p: Plane, mind: BotMind, s: Surroundings, frame: Airframe): void {
  const { position, velocity, touch } = p.flight;
  const c = p.command;
  const high = touch.clearance - frame.gear.standing;
  const speed = length(velocity);
  const stall = stallSpeed(frame, density(position.y));
  c.mode = 'assisted';
  c.pitch = c.roll = c.yaw = c.throttle = 0;
  c.boost = c.firePrimary = c.fireSecondary = false;
  c.effort = 0.8;
  c.gear = high < 150;
  c.flaps = false;
  c.brakes = p.grounded;
  const present = Math.atan2(velocity.x, -velocity.z);
  let course = present;
  if (mind.meadow === null && high < DECIDES) mind.meadow = meadow(p, s.ground, course, high);
  if (mind.meadow !== null) course = mind.meadow;
  else {
    const home = headHome(p, s.ground);
    const f = home && s.ground.fields[home.field];
    if (f) course = Math.atan2(f.x - position.x, position.z - f.z);
  }
  // Somebody who has to turn back does it in a flat circle and not through a dive.
  course = present + clamp(wrapAngle(course - present), -1, 1);
  // The nose pays for the speed.
  const sink = 0.12 + clamp((1.4 * stall - speed) * 0.02, -0.05, 0.25);
  c.aim = normalize(vec(), vec(Math.sin(course), p.grounded ? 0 : -sink, -Math.cos(course)));
}

/** Highest ground between two points. */
function highest(ground: Ground, a: Vec3, b: Vec3, steps: number): number {
  let most = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    most = Math.max(most, ground.height(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t));
  }
  return most;
}

/** Cosine of the angle between the flight path and the strip, seen from above. */
function dotHeading(f: Field, v: Vec3): number {
  const flat = Math.max(Math.hypot(v.x, v.z), 1e-3);
  return (v.x * Math.sin(f.heading) - v.z * Math.cos(f.heading)) / flat;
}
