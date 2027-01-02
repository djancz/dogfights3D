import { AIRCRAFT, eraOf } from '@df3d/aircraft';
import {
  addScaled,
  clamp,
  dot,
  length,
  normalize,
  rotate,
  sub,
  vec,
  type Vec3,
} from '@df3d/shared';
import { impactPoint, loadOf } from '../bombs.ts';
import { barrel, leadDirection } from '../gunnery.ts';
import { heartOf, type Thing } from '../things.ts';
import type { Plane } from '../types.ts';
import { findThreat, type Surroundings } from './fighter.ts';
import type { Attack, BotMind } from './mind.ts';
import { avoidOthers, clearGround, respectLimits, stayInside } from './safety.ts';
import { torpedoRun } from './torpedo.ts';

const NOSE = vec(0, 0, -1);

/**
 * How a bomb is brought to its target: height over the target from which the dive begins, how far
 * away the target is then as a share of that height, and between which heights the bomb goes.
 */
interface Dive {
  from: number;
  least: number;
  near: number;
  far: number;
  sure: number;
  letGo: number;
  /** How much of the miss the aim is moved by, and how fast it creeps on after that. */
  gain: number;
  walk: number;
  /** Share of the error of the bomb aimer that counts. */
  error: number;
}
/** About forty degrees steep: more would be too fast for an aircraft without air brakes. */
const SLANTING: Dive = {
  from: 2300,
  least: 1300,
  near: 0.5,
  far: 1.12,
  sure: 1500,
  letGo: 620,
  gain: 0.9,
  walk: 0.05,
  error: 0.35,
};
/** Up to seventy degrees with the air brakes open; the path answers too slowly to creep. */
const STEEP: Dive = {
  from: 3300,
  least: 2000,
  near: 0.2,
  far: 0.6,
  sure: 950,
  letGo: 640,
  gain: 1.6,
  walk: 0,
  error: 0.6,
};
/** Height and distance of a run with the guns. */
const RUN_FROM = 520;
const RUN_LENGTH = 2700;

/** Fighters attack a thing on the ground. Returns false when there is nothing (more) to do. */
export function flyAttack(p: Plane, mind: BotMind, s: Surroundings): boolean {
  const a = mind.attack;
  if (!a || a.how === 'level') return false;
  const guns = AIRCRAFT[p.type].guns.length > 0 && p.rounds.some((r) => r > 0);
  const target = pick(p, a, s);
  // The next one may still be on its way.
  if (!target && a.how === 'chase' && guns) return false;
  // Whoever has let his torpedo go still has to get away from the ship.
  const leaving = a.how === 'torpedo' && a.stage === 'away' && a.runs >= 0;
  if (!target || (p.bombs === 0 && !leaving && (a.runs <= 0 || !guns))) return finish(mind, a);

  // Attacked from behind, the bomb goes and the fight comes first.
  const { role } = AIRCRAFT[p.type];
  const threat = role === 'diveBomber' || role === 'torpedoBomber' ? null : findThreat(p, mind, s);
  if (threat && a.stage !== 'dive' && s.rng.next() < 0.05) {
    p.command.dropBomb = p.bombs > 0;
    if (p.bombs === 0) return finish(mind, { ...a, thenHome: false });
  } else p.command.dropBomb = false;

  const c = p.command;
  c.mode = 'assisted';
  c.pitch = c.roll = c.yaw = 0;
  c.gear = c.flaps = c.brakes = c.boost = false;
  c.firePrimary = c.fireSecondary = false;
  c.effort = 0.8;
  c.throttle = p.bombs > 0 ? 0.86 : 0.92;
  const aim =
    a.how === 'chase'
      ? respectLimits(p, chase(p, mind, a, target, s))
      : a.how === 'torpedo'
        ? torpedoRun(p, a, target, s)
        : a.how === 'dive' && p.bombs > 0
          ? bombRun(p, a, target, s)
          : gunRun(p, mind, a, target, s);
  // Low over the water a torpedo plane looks after its height itself.
  if (a.stage === 'dive' || (a.how === 'torpedo' && p.flight.velocity.y > -12)) {
    c.aim = a.stage === 'dive' ? aim : avoidOthers(p, s, stayInside(p, s, aim));
    return true;
  }
  c.aim = clearGround(p, s, avoidOthers(p, s, stayInside(p, s, aim)), mind.skill);
  return true;
}

function finish(mind: BotMind, a: Attack): boolean {
  mind.attack = null;
  if (a.thenHome) mind.mode = 'home';
  return false;
}

/** Keeps to one target of the group until it is gone, then takes the nearest. */
function pick(p: Plane, a: Attack, s: Surroundings): Thing | null {
  const alive = s.things.filter((t) => t.group === a.group && t.status === 'whole');
  const same = alive.find((t) => t.id === a.goal);
  if (same) return same;
  if (a.goal > 0 && a.stage === 'dive' && (a.how === 'strafe' || p.bombs === 0)) {
    // One target in every run; the next one needs another.
    a.stage = 'away';
    a.since = s.now;
    a.runs--;
  }
  let best: Thing | null = null;
  let least = Infinity;
  for (const t of alive) {
    const away = Math.hypot(t.position.x - p.flight.position.x, t.position.z - p.flight.position.z);
    // Several attackers spread over the group.
    const taken = s.planes.filter((o) => o !== p && o.mind?.attack?.goal === t.id).length;
    const cost = away + taken * (a.how === 'chase' ? 4000 : 700);
    if (cost < least) {
      least = cost;
      best = t;
    }
  }
  a.goal = best?.id ?? 0;
  return best;
}

const level = (v: Vec3): Vec3 => normalize(vec(), vec(v.x, 0, v.z));

function bombRun(p: Plane, a: Attack, t: Thing, s: Surroundings): Vec3 {
  const { position, velocity } = p.flight;
  const { reach } = eraOf(p.type);
  const c = p.command;
  const d = AIRCRAFT[p.type].airBrakes ? STEEP : SLANTING;
  const at = heartOf(t);
  const height = position.y - at.y;
  const flat = Math.hypot(at.x - position.x, at.z - position.z);
  if (a.stage === 'away') {
    if (s.now - a.since > 9) a.stage = 'approach';
    return normalize(vec(), addScaled(vec(), level(velocity), vec(0, 1, 0), 0.35));
  }
  if (a.stage === 'approach') {
    // A target below the nose, not under it.
    if (height > d.least * reach && flat < height * d.far && flat > height * d.near) {
      a.stage = 'dive';
      a.since = s.now;
      a.last = Infinity;
      a.walked = { x: 0, z: 0 };
    } else {
      const rise = clamp(d.from * reach - height, -500, 900);
      const away = flat < height * d.near;
      const to = away ? level(velocity) : level(sub(vec(), at, position));
      return normalize(vec(), vec(to.x, clamp(rise / 2500, -0.12, 0.16), to.z));
    }
  }
  // In the dive the predicted impact is walked onto the target.
  const impact = impactPoint(p, s.ground, 1 / 10);
  const time = impact?.time ?? 8;
  const goal = addScaled(vec(), at, t.velocity, time);
  goal.x += a.bias.x * d.error;
  goal.z += a.bias.y * d.error;
  c.throttle = d === STEEP ? 0.1 : 0.25;
  c.brakes = d === STEEP;
  c.effort = 0.7;
  const off = impact ? Math.hypot(impact.at.x - goal.x, impact.at.z - goal.z) : Infinity;
  // It goes when the impact is on the target, or as close as it will get.
  const best = off < 5 || (off < 45 && off > a.last + 0.3);
  a.last = off;
  if ((best && height < d.sure * reach) || height < d.letGo * reach) {
    if (off < 130) c.dropBomb = true;
    c.brakes = false;
    a.stage = 'away';
    a.since = s.now;
  }
  const aim = sub(vec(), goal, position);
  if (impact) {
    // Too short: look farther; the drop of the bomb is what the aim is raised by.
    const short = { x: goal.x - impact.at.x, z: goal.z - impact.at.z };
    if (off < 110) {
      a.walked.x = clamp(a.walked.x + short.x * d.walk, -80, 80);
      a.walked.z = clamp(a.walked.z + short.z * d.walk, -80, 80);
    }
    aim.x += short.x * d.gain + a.walked.x;
    aim.z += short.z * d.gain + a.walked.z;
  }
  return normalize(aim, aim);
}

function gunRun(p: Plane, mind: BotMind, a: Attack, t: Thing, s: Surroundings): Vec3 {
  const { position, velocity, attitude } = p.flight;
  const { reach } = eraOf(p.type);
  const far = RUN_LENGTH * reach;
  const high = RUN_FROM * reach;
  const c = p.command;
  const at = heartOf(t);
  const to = sub(vec(), at, position);
  const away = length(to);
  const flat = Math.hypot(to.x, to.z);
  const height = position.y - at.y;
  if (a.stage === 'away') {
    if (flat > far || s.now - a.since > 26) a.stage = 'approach';
    const out = level(velocity);
    return normalize(vec(), vec(out.x, clamp((high - height) / 1500, -0.05, 0.25), out.z));
  }
  if (a.stage === 'approach') {
    const near = 900 * reach;
    if (flat < far * 0.9 && flat > near && height > 150 * reach && height < flat * 0.7) {
      a.stage = 'dive';
      a.since = s.now;
    } else {
      const dir = level(to);
      const steep = clamp((high - height) / Math.max(flat * 0.6, near), -0.35, 0.2);
      if (flat < near) a.stage = 'away';
      return normalize(vec(), vec(dir.x, steep, dir.z));
    }
  }
  const gun = AIRCRAFT[p.type].guns[0]!;
  const aim = vec();
  const time = leadDirection(aim, gun.weapon, position, velocity, at, t.velocity, null);
  if (time === null) normalize(aim, to);
  else {
    aim.y -= barrel(vec(), gun).y;
    aim.x += mind.aimError.x * 0.5;
    aim.y += mind.aimError.y * 0.5;
    normalize(aim, aim);
  }
  const nose = rotate(vec(), attitude, NOSE);
  const off = Math.acos(clamp(dot(nose, aim), -1, 1));
  c.throttle = 0.8;
  c.effort = 0.9;
  c.firePrimary = away < 620 * reach && off < 0.02 + 5 / Math.max(away, 1);
  c.fireSecondary = c.firePrimary && away < 480 * reach;
  const floor = position.y - s.ground.height(position.x, position.z);
  const sink = Math.max(0, -velocity.y);
  if (away < 190 * reach + sink * 2.2 || floor < 28 + sink * 1.9) {
    a.stage = 'away';
    a.since = s.now;
    a.runs--;
    c.firePrimary = c.fireSecondary = false;
  }
  return aim;
}

/** Nobody shoots at a flying bomb from closer than this (m): it goes up with a ton of explosive. */
const STAND_OFF = 190;

/** Follows something that flies straight on, and shoots at it from behind. */
function chase(p: Plane, mind: BotMind, a: Attack, t: Thing, s: Surroundings): Vec3 {
  const { position, velocity, attitude } = p.flight;
  const c = p.command;
  const to = sub(vec(), t.position, position);
  const away = length(to);
  const line = normalize(vec(), to);
  const closing = dot(velocity, line) - dot(t.velocity, line);
  c.throttle = 1;
  c.boost = p.flight.heat < 0.95;
  c.effort = 0.9;
  if (a.stage === 'dive') a.stage = 'approach';
  if (a.stage === 'away') {
    if (s.now - a.since > 4) a.stage = 'approach';
    return normalize(vec(), addScaled(vec(), level(velocity), vec(0, 1, 0), 0.22));
  }
  const course = level(t.velocity);
  const ahead = -dot(to, course);
  if (ahead > -STAND_OFF * 1.7) {
    // In front of it: turn in time onto the same course, and let it catch up.
    const aside = addScaled(vec(), to, course, ahead);
    aside.y = 0;
    const off = length(aside);
    const goal = vec();
    if (ahead > 1900 + 6 * Math.max(0, length(velocity) - 150)) {
      // Not on its path but beside it, so that there is room for the turn.
      addScaled(goal, to, aside, off > 1 ? -1300 / off : 0);
    } else {
      addScaled(goal, aside, course, 1400);
      const wanted = length(t.velocity) - clamp(ahead / 25 + 15, 4, 45);
      c.throttle = clamp(0.75 + (wanted - length(velocity)) * 0.06, 0, 1);
      c.boost = wanted > length(velocity) + 5;
    }
    goal.y = clamp(to.y + 140, -900, 500);
    return normalize(goal, goal);
  }
  if (away < STAND_OFF + Math.max(0, closing) * 0.9) {
    a.stage = 'away';
    a.since = s.now;
  }
  if (away > 900) {
    // Cut the corner, and keep some height to turn into speed.
    const speed = Math.max(length(velocity), 60);
    let time = away / speed;
    const goal = vec();
    for (let i = 0; i < 4; i++) {
      addScaled(goal, to, t.velocity, time);
      time = Math.min(length(goal) / speed, 45);
    }
    goal.y += clamp((away - 900) * 0.12, 0, 400);
    return normalize(goal, goal);
  }
  const gun = AIRCRAFT[p.type].guns[0]!;
  const aim = vec();
  if (leadDirection(aim, gun.weapon, position, velocity, t.position, t.velocity, null) === null)
    return line;
  aim.y -= barrel(vec(), gun).y;
  aim.x += mind.aimError.x * 0.5;
  aim.y += mind.aimError.y * 0.5;
  normalize(aim, aim);
  const off = Math.acos(clamp(dot(rotate(vec(), attitude, NOSE), aim), -1, 1));
  c.firePrimary = c.fireSecondary = away < 460 && off < 0.012 + 3 / Math.max(away, 1);
  if (away < 420 && closing > 25) c.throttle = 0.5;
  return aim;
}

/**
 * Bomb aimer of a level bomber: the leader drops when the bombs would fall on the target,
 * everybody else when he sees the leader's bombs go.
 */
export function aimBombs(p: Plane, mind: BotMind, s: Surroundings): void {
  const a = mind.attack;
  const c = p.command;
  c.dropBomb = false;
  if (!a || p.bombs === 0) return;
  // One nuclear bomb is enough, also for all who fly behind.
  if (p.special && s.planes.some((o) => o.side === p.side && o.special && o.bombs < o.load)) {
    mind.attack = null;
    return;
  }
  if (a.stage === 'dive') {
    c.dropBomb = true;
    return;
  }
  const leader = s.planes.find((o) => o.id === mind.leader && o.status === 'flying');
  if (leader?.mind?.attack) {
    if (leader.mind.attack.stage === 'dive' || leader.bombs === 0) a.stage = 'dive';
    return;
  }
  const impact = impactPoint(p, s.ground, 1 / 5);
  if (!impact) return;
  const heading = level(p.flight.velocity);
  for (const t of s.things) {
    if (t.group !== a.group || t.status !== 'whole') continue;
    const goal = addScaled(vec(), heartOf(t), t.velocity, impact.time);
    const dx = goal.x - impact.at.x;
    const dz = goal.z - impact.at.z;
    const along = dx * heading.x + dz * heading.z + a.bias.x;
    const across = Math.abs(-dx * heading.z + dz * heading.x);
    // Half of the stick falls before the target, half behind it.
    const load = loadOf(p)!;
    const stick = (length(p.flight.velocity) * load.every * p.bombs) / 2;
    if (along < stick && along > -120 && across < 260) {
      a.stage = 'dive';
      a.goal = t.id;
      return;
    }
  }
}

/** Where a level bomber has to fly to pass over what it is sent to; null = follow the route. */
export function bombingCourse(p: Plane, mind: BotMind, s: Surroundings): Vec3 | null {
  const a = mind.attack;
  if (!a || p.bombs === 0 || a.stage === 'dive') return null;
  const { position } = p.flight;
  const target = pick(p, a, s);
  if (!target) return null;
  const at = target.position;
  const flat = Math.hypot(at.x - position.x, at.z - position.z);
  if (flat > 14_000) return null;
  const speed = Math.max(length(p.flight.velocity), 40);
  const goal = addScaled(vec(), at, target.velocity, flat / speed);
  goal.x += a.bias.y * 0.6;
  // Close to the drop the course stays as it is.
  if (flat < 2200) return null;
  return vec(goal.x, position.y, goal.z);
}
