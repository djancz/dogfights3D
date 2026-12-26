import { AIRCRAFT, eraOf } from '@df3d/aircraft';
import { copy, distance, dot, rotate, scale, sub, vec, type Rng, type Vec3 } from '@df3d/shared';
import type { Ground } from '@df3d/world';
import { onRadar } from '../sensors.ts';
import type { Plane } from '../types.ts';
import type { Contact, Lookout } from './mind.ts';

/** What hides an aircraft apart from distance: sun and clouds. */
export interface Sight {
  /** Direction to the sun. */
  sun: Vec3;
  /** Share of light that gets from one point to the other, 0…1. */
  clear(a: Vec3, b: Vec3): number;
  /** The land, which stands in the way of radar. */
  ground?: Ground;
}

const RANGE = { fighter: 5200, diveBomber: 6000, torpedoBomber: 6000, bomber: 9000 };
/** Closer than this (m) a target takes up all the attention. */
const FIXED = 700;
const toOther = vec();
const nose = vec();
const up = vec();

/** Chance that a pilot notices another aircraft in one look around. */
export function noticing(p: Plane, q: Plane, skill: number, sight: Sight): number {
  sub(toOther, q.flight.position, p.flight.position);
  const away = Math.sqrt(dot(toOther, toOther));
  const range = RANGE[AIRCRAFT[q.type].role] * eraOf(q.type).sight * (0.65 + 0.35 * skill);
  if (away > range) return 0;
  if (away < 1) return 1;
  scale(toOther, toOther, 1 / away);
  rotate(nose, p.flight.attitude, vec(0, 0, -1));
  rotate(up, p.flight.attitude, vec(0, 1, 0));
  const ahead = dot(nose, toOther);
  const above = dot(up, toOther);
  let chance = 0.35 + 0.6 * (1 - away / range) ** 0.7;
  // The own fuselage and wings hide what is below, the head turns only so far back.
  if (above < -0.6) chance *= 0.12;
  else if (above < -0.3) chance *= 0.5;
  // In a tight turn the pursuer stands above the tail, in straight flight right behind it.
  if (AIRCRAFT[p.type].watchesAstern) chance *= ahead < 0 ? 0.9 : 1;
  else if (ahead < -0.55 && above < 0.22) chance *= 0.02 + 0.22 * skill;
  else if (ahead < -0.2) chance *= 0.4 + 0.45 * skill;
  if (dot(sight.sun, toOther) > 0.985) chance *= 0.08;
  return chance * sight.clear(p.flight.position, q.flight.position);
}

/** Takes over what the eye sees now, and how the motion changed since the last look. */
function refresh(c: Contact, q: Plane, now: number): void {
  const gap = now - c.seen;
  if (gap > 0.01 && gap < 1) {
    const k = Math.min(1, gap * 5);
    const v = q.flight.velocity;
    c.acceleration.x += ((v.x - c.velocity.x) / gap - c.acceleration.x) * k;
    c.acceleration.y += ((v.y - c.velocity.y) / gap - c.acceleration.y) * k;
    c.acceleration.z += ((v.z - c.velocity.z) / gap - c.acceleration.z) * k;
  } else if (gap >= 1) copy(c.acceleration, vec());
  copy(c.at, q.flight.position);
  copy(c.velocity, q.flight.velocity);
  c.seen = now;
}

/** One look around: refreshes what the bot knows, forgets what it lost long ago. */
export function lookAround(
  p: Plane,
  mind: Lookout,
  planes: readonly Plane[],
  sight: Sight,
  rng: Rng,
  now: number,
): void {
  // Whoever closes in on a target sees little else, the beginner nothing at all.
  const chased = mind.mode === 'attack' && mind.contacts.find((c) => c.id === mind.target);
  const near =
    chased && distance(p.flight.position, believed(chased, now)) < FIXED * eraOf(p.type).reach;
  const others = near ? 0.12 + 0.4 * mind.skill : 1;
  for (const q of planes) {
    if (q.team === p.team) continue;
    const i = mind.contacts.findIndex((c) => c.id === q.id);
    if (q.status !== 'flying') {
      if (i >= 0) mind.contacts.splice(i, 1);
      continue;
    }
    const known = mind.contacts[i];
    const echo = onRadar(p, q, sight);
    // Keeping an eye on something is easier than finding it.
    const chance =
      noticing(p, q, mind.skill, sight) *
      (known ? 2.2 : 0.3 + 0.4 * mind.skill) *
      (q.id === mind.target ? 1 : others);
    const felt =
      p.damage.lastHitBy === q.id &&
      distance(p.flight.position, q.flight.position) < 700 * eraOf(p.type).reach;
    if (!felt && !echo && rng.next() > chance) continue;
    if (known) refresh(known, q, now);
    else
      mind.contacts.push({
        id: q.id,
        at: { ...q.flight.position },
        velocity: { ...q.flight.velocity },
        acceleration: vec(),
        seen: now,
      });
  }
  const memory = 1.5 + 5.5 * mind.skill;
  mind.contacts = mind.contacts.filter((c) => now - c.seen < memory);
}

/** The eye rests on the target and on whoever is behind; both are followed all the time. */
export function followWithEyes(
  p: Plane,
  mind: Lookout,
  planes: readonly Plane[],
  sight: Sight,
  now: number,
): void {
  for (const c of mind.contacts) {
    if (c.id !== mind.target && c.id !== mind.threat) continue;
    const q = planes.find((o) => o.id === c.id);
    if (q?.status === 'flying' && now - c.seen < 0.6 && noticing(p, q, mind.skill, sight) > 0.2)
      refresh(c, q, now);
  }
}

/** How long a guess about a turning aircraft is worth anything (s). */
const GUESS = 0.7;

/** Where a contact is believed to be now. */
export function believed(c: Contact, now: number): Vec3 {
  const t = now - c.seen;
  const k = 0.5 * Math.min(t, GUESS) ** 2;
  return {
    x: c.at.x + c.velocity.x * t + c.acceleration.x * k,
    y: c.at.y + c.velocity.y * t + c.acceleration.y * k,
    z: c.at.z + c.velocity.z * t + c.acceleration.z * k,
  };
}
