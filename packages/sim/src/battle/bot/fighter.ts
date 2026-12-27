import { AIRCRAFT, eraOf, type Role } from '@df3d/aircraft';
import {
  add,
  addScaled,
  clamp,
  cross,
  distance,
  dot,
  length,
  normalize,
  rotate,
  sub,
  vec,
  type Rng,
  type Vec3,
} from '@df3d/shared';
import type { Ground } from '@df3d/world';
import { barrel, leadDirection } from '../gunnery.ts';
import { condition } from '../damage.ts';
import type { Missile } from '../missiles.ts';
import { headingVector, type Thing } from '../things.ts';
import type { Plane } from '../types.ts';
import { escapes, useMissiles } from './jet.ts';
import { leaderOf } from './lead.ts';
import { isKind, type BotMind, type BotMode, type Contact } from './mind.ts';
import { believed, type Sight } from './perception.ts';
import {
  avoidCables,
  avoidOthers,
  clearGround,
  keepFlying,
  respectLimits,
  stayInside,
} from './safety.ts';

export interface Surroundings {
  now: number;
  planes: readonly Plane[];
  ground: Ground;
  rng: Rng;
  things: readonly Thing[];
  missiles: readonly Missile[];
  sight: Sight;
}

const NOSE = vec(0, 0, -1);
const UP = vec(0, 1, 0);

const between = (a: Vec3, b: Vec3): number => Math.acos(clamp(dot(a, b), -1, 1));

function enter(mind: BotMind, mode: BotMode, now: number): void {
  if (mind.mode === mode) return;
  mind.mode = mode;
  mind.since = now;
}

/** Speed (m/s, true) below which hard turning only costs more speed. */
function corner(p: Plane): number {
  const { mass, wing } = AIRCRAFT[p.type];
  const stall = Math.sqrt((2 * mass.loaded * 9.81) / (1.225 * wing.area * wing.clMaxRoot));
  // Jets carry less wing for their weight than the largest lift suggests: they need more speed.
  const jet = AIRCRAFT[p.type].engine.kind === 'jet';
  return stall * (jet ? 2.5 : 1.75) * Math.exp(p.flight.position.y / 19_000);
}

/** The enemy about to shoot at this plane, as far as its pilot knows. */
export function findThreat(p: Plane, mind: BotMind, s: Surroundings): Contact | null {
  let worst: Contact | null = null;
  let most = 0;
  const near = 950 * eraOf(p.type).reach;
  const nose = rotate(vec(), p.flight.attitude, NOSE);
  for (const c of mind.contacts) {
    const q = s.planes.find((o) => o.id === c.id);
    if (!q || AIRCRAFT[q.type].role === 'bomber') continue;
    const to = sub(vec(), p.flight.position, believed(c, s.now));
    const away = length(to);
    if (away > near) continue;
    normalize(to, to);
    const pointing = between(normalize(vec(), c.velocity), to);
    const behind = dot(nose, to);
    const danger = (1 - away / near) * (pointing < 0.45 ? 1 : 0) * clamp(behind + 0.4, 0, 1);
    if (danger > most) {
      most = danger;
      worst = c;
    }
  }
  return most > 0.08 ? worst : null;
}

function chooseTarget(p: Plane, mind: BotMind, s: Surroundings): Contact | null {
  // Without a gun that looks ahead there is nothing to attack with.
  if (AIRCRAFT[p.type].guns.length === 0) return null;
  const nose = rotate(vec(), p.flight.attitude, NOSE);
  const leader = s.planes.find((o) => o.id === mind.leader && o.status === 'flying');
  const { reach } = eraOf(p.type);
  let best: Contact | null = null;
  let least = Infinity;
  for (const c of mind.contacts) {
    const to = sub(vec(), believed(c, s.now), p.flight.position);
    const away = length(to);
    let cost = away * (1.4 - 0.5 * dot(nose, normalize(to, to)));
    if (c.id === mind.target) cost *= 0.6;
    const q = s.planes.find((o) => o.id === c.id)!;
    const { role } = AIRCRAFT[q.type];
    if (mind.only && !isKind(role, mind.only)) continue;
    if (isKind(role, mind.prefer)) cost *= 0.45;
    if (mind.focus.has(q.group)) cost *= 0.45;
    // Whoever runs for home is let go.
    if (q.mind?.mode === 'home' && away > 500 * reach) cost *= 3;
    // Friends already on it make a target less attractive, the leader's quarry more so.
    for (const f of s.planes)
      if (f !== p && f.team === p.team && f.mind?.target === c.id) cost *= f === leader ? 1.1 : 1.5;
    if (cost < least) {
      least = cost;
      best = c;
    }
  }
  return best;
}

/** The hand is never still; a good pilot corrects it better. */
export function tremble({ aimError: e, skill }: BotMind, rng: Rng, dt: number): void {
  const shake = 0.026 * (1 - skill) ** 2 + 0.003;
  e.x += (-e.x * 0.8 + (rng.next() - 0.5) * 6 * shake) * dt * 6;
  e.y += (-e.y * 0.8 + (rng.next() - 0.5) * 6 * shake) * dt * 6;
}

/** Decides and writes the command of a fighter; called about twenty times a second. */
export function flyFighter(p: Plane, mind: BotMind, s: Surroundings): void {
  const { now, rng } = s;
  const f = p.flight;
  const c = p.command;
  const speed = length(f.velocity);
  const nose = rotate(vec(), f.attitude, NOSE);
  const slow = corner(p);
  const skill = mind.skill;
  const { reach } = eraOf(p.type);

  const threat = findThreat(p, mind, s);
  const target = chooseTarget(p, mind, s);
  mind.threat = threat?.id ?? 0;
  mind.target = target?.id ?? 0;
  const elapsed = now - mind.since;

  // A jet drinks its tanks empty in a few minutes with the afterburner lit.
  const thirsty = p.sensors !== null && f.fuel < 0.2 * AIRCRAFT[p.type].mass.fuel;
  const worn =
    thirsty ||
    condition(p) < 0.32 ||
    f.health.engines.every((h) => h < 0.72) ||
    f.coolant < 0.5 ||
    f.pilot < 0.55 ||
    (p.rounds.every((r) => r <= 0) && !p.sensors?.left.some((n) => n > 0));
  if (threat && (mind.mode !== 'evade' || elapsed < 9) && rng.next() < 0.25 + 0.75 * skill)
    enter(mind, 'evade', now);
  else if (worn && (mind.mode !== 'evade' || !threat)) enter(mind, 'home', now);
  else if (mind.mode === 'evade' && (!threat || elapsed > 9))
    enter(mind, target ? 'attack' : 'cruise', now);
  else if (mind.mode === 'extend' && rested(p, target, s, elapsed))
    enter(mind, target ? 'attack' : 'cruise', now);
  else if (mind.mode === 'attack' && !target) enter(mind, 'cruise', now);
  else if (mind.mode === 'cruise' && target) {
    enter(mind, 'attack', now);
    mind.chance = now;
  } else if (
    // A turning fight that leads nowhere is left with a dive, before the speed is gone.
    mind.mode === 'attack' &&
    now - mind.chance > 14 + 10 * (1 - skill) &&
    speed < slow * 1.15 &&
    f.position.y > 900 * reach
  ) {
    enter(mind, 'extend', now);
    mind.chance = now;
  }

  c.mode = 'assisted';
  c.pitch = c.roll = c.yaw = 0;
  c.throttle = 1;
  // A piston engine must not get too hot; a jet has nothing to boil.
  const cool = p.sensors !== null || f.heat < 0.6 + 0.36 * skill;
  c.boost = mind.mode !== 'cruise' && cool && !(thirsty && mind.mode === 'home');
  // Beginners pull unevenly and let go when it gets hard.
  const steady = 1 - (1 - skill) * 0.42 * (0.5 + 0.5 * Math.sin(now * 0.8 + p.id * 2.1));
  c.effort = (0.74 + 0.25 * skill) * steady;
  let fire = false;
  let aim: Vec3;
  if (escapes(p, mind, s)) return;
  if (p.sensors && target && mind.mode !== 'home') useMissiles(p, mind, target, s);

  if (mind.mode === 'evade' && threat) aim = evade(p, mind, threat, s, slow);
  else if (mind.mode === 'attack' && target) {
    const a = attack(p, mind, target, s, slow);
    aim = a.aim;
    fire = a.fire;
  } else if (mind.mode === 'extend') aim = extend(p, target, s, slow);
  else if (mind.mode === 'home') {
    const heading = s.ground.homeward?.[p.side];
    const home =
      heading === undefined
        ? vec(p.side === 'allies' ? -0.4 : 0.4, 0, p.side === 'allies' ? -1 : 1)
        : headingVector(heading);
    aim = normalize(
      vec(),
      addScaled(vec(), normalize(home, home), UP, f.position.y > 700 ? -0.12 : 0),
    );
  } else aim = cruise(p, mind, s);

  // Pulling on into a blackout helps nobody.
  if (f.blackout > 0.42 + 0.3 * skill) c.effort = Math.min(c.effort, 0.6);
  if (speed < slow * 0.62) {
    // Out of speed: let the nose fall.
    const level = horizontal(nose);
    aim = normalize(vec(), addScaled(vec(), level, UP, -0.35));
    c.effort = 0.7;
  }
  aim = respectLimits(p, stayInside(p, s, aim));
  aim = avoidCables(p, s, avoidOthers(p, s, aim));
  const safe = clearGround(p, s, aim, skill);
  if (safe !== aim || (fire && friendAhead(p, s, nose))) fire = false;
  c.aim = safe;

  if (fire && now >= mind.fireAfter) {
    mind.fireUntil = now + rng.range(0.5, 1) * (1.6 - 0.6 * skill);
    mind.fireAfter = mind.fireUntil + rng.range(0.25, 0.8);
  }
  const press = now < mind.fireUntil && (fire || rng.next() < 0.5);
  c.firePrimary = press;
  const away = target ? length(sub(vec(), believed(target, now), f.position)) : Infinity;
  c.fireSecondary = press && away < 330;
}

/** Somebody of the own team is in the line of fire. */
function friendAhead(p: Plane, s: Surroundings, nose: Vec3): boolean {
  return s.planes.some((o) => {
    if (o === p || o.team !== p.team || o.status !== 'flying') return false;
    const to = sub(vec(), o.flight.position, p.flight.position);
    const away = length(to);
    return away < 700 && between(nose, normalize(to, to)) < 0.035 + 9 / Math.max(away, 1);
  });
}

const horizontal = (v: Vec3): Vec3 => normalize(vec(), vec(v.x, 0, v.z));

function attack(
  p: Plane,
  mind: BotMind,
  target: Contact,
  s: Surroundings,
  slow: number,
): { aim: Vec3; fire: boolean } {
  const f = p.flight;
  const c = p.command;
  const at = believed(target, s.now);
  const to = sub(vec(), at, f.position);
  const away = length(to);
  const speed = length(f.velocity);
  const nose = rotate(vec(), f.attitude, NOSE);
  const line = normalize(vec(), to);
  const closing = dot(f.velocity, line) - dot(target.velocity, line);
  const gun = AIRCRAFT[p.type].guns[0]!;
  const { pace, reach } = eraOf(p.type);
  const aim = vec();

  if (away > 1100 * reach) {
    // On the way there is nothing to be tired of yet.
    mind.chance = s.now;
    // Meet it ahead, and use a long way in to climb above it.
    const time = clamp(away / Math.max(speed, 60 * pace), 0, 7) * 0.55;
    addScaled(aim, to, target.velocity, time);
    if (away > 2200 * reach) aim.y += clamp(350 + at.y - f.position.y, -100, 700) * 0.55;
    normalize(aim, aim);
    // Uphill only as steeply as the engine can pull without losing the speed for the fight.
    const steepest = clamp(0.16 + (speed / slow - 1.1) * 1.2, 0.05, 1);
    if (aim.y > steepest) {
      const flat = Math.max(Math.hypot(aim.x, aim.z), 1e-3);
      const k = Math.sqrt(1 - steepest * steepest) / flat;
      return { aim: vec(aim.x * k, steepest, aim.z * k), fire: false };
    }
    return { aim, fire: false };
  }

  const time = leadDirection(
    aim,
    gun.weapon,
    f.position,
    f.velocity,
    at,
    target.velocity,
    mind.skill > 0.35 ? target.acceleration : null,
  );
  if (time === null) return { aim: line, fire: false };
  // The barrels point a little above the nose.
  aim.y -= barrel(vec(), gun).y;
  // Errors of the hand and of the estimate.
  const right = normalize(vec(), cross(vec(), aim, UP));
  const above = cross(vec(), right, aim);
  addScaled(aim, aim, right, mind.aimError.x);
  addScaled(aim, aim, above, mind.aimError.y);
  normalize(aim, aim);

  const off = between(nose, aim);
  const size = AIRCRAFT[p.type].wing.span / 2 / Math.max(away, 1);
  // Guns reach no farther because everything else does.
  const open = (260 + 330 * (1 - mind.skill) ** 0.7) * Math.min(reach, 1.5);
  const good = off < size * 0.95 + 0.008 + 0.014 * (1 - mind.skill);
  if (off < 0.5 && away < 600 * reach) mind.chance = s.now;

  // Nose to nose both sides lose: a cool head turns aside early and gains the angle.
  // Everybody passes on the right, as on a road.
  const facing = dot(normalize(vec(), target.velocity), line) < -0.9;
  if (facing && away < 1000 * reach && mind.skill > 0.3) {
    const pass = addScaled(vec(), line, right, 0.3);
    return { aim: normalize(pass, addScaled(pass, pass, UP, 0.12)), fire: false };
  }

  if (away < 130 * reach + clamp(closing, 0, 120) * 0.75 && off < 0.6) {
    // Too close: slide past instead of ramming.
    const escape = add(vec(), rotate(vec(), f.attitude, vec(mind.side * 0.5, 1, 0)), nose);
    return { aim: normalize(escape, escape), fire: good && away < open };
  }
  if (off > 0.7 && speed > slow * 1.3 && mind.skill > 0.35) {
    // Too fast for the corner: go up and come down behind it.
    addScaled(aim, aim, UP, 0.4);
    normalize(aim, aim);
  } else if (speed < slow * 0.85 && off > 0.35) {
    c.effort = 0.78;
    addScaled(aim, aim, UP, -0.18);
    normalize(aim, aim);
  }
  if (AIRCRAFT[s.planes.find((o) => o.id === target.id)!.type].role !== 'fighter') {
    // A bomber takes time: come up behind it no faster than the distance allows.
    const wanted = clamp((away - 170 * reach) / 7, 0, 70);
    if (away < 800 * reach && off < 0.4) c.throttle = clamp(0.6 + (wanted - closing) * 0.06, 0, 1);
  } else if (away < 380 * reach && closing > 35 * pace && off < 0.4)
    c.throttle = mind.skill > 0.3 ? 0.35 : 1;
  if (c.throttle < 1) c.boost = false;
  return { aim, fire: good && away < open };
}

/** Runs from a fight until there is room for another attack: away first, then up. */
function extend(p: Plane, target: Contact | null, s: Surroundings, slow: number): Vec3 {
  const f = p.flight;
  const way = horizontal(f.velocity);
  const gap = target ? sub(vec(), f.position, believed(target, s.now)) : vec();
  const away = length(gap);
  if (target) addScaled(way, way, horizontal(gap), 0.8);
  normalize(way, way);
  const speed = length(f.velocity);
  const rise = speed < slow * 1.25 ? -0.38 : away < 1300 * eraOf(p.type).reach ? -0.06 : 0.24;
  return normalize(vec(), addScaled(vec(), way, UP, rise));
}

/** There is room and height enough to come back. */
function rested(p: Plane, target: Contact | null, s: Surroundings, elapsed: number): boolean {
  if (!target || elapsed > 26) return true;
  if (elapsed < 7) return false;
  const at = believed(target, s.now);
  const away = length(sub(vec(), at, p.flight.position));
  const { reach } = eraOf(p.type);
  return away > 2600 * reach || (away > 1700 * reach && p.flight.position.y > at.y + 250 * reach);
}

/** A hard turn towards the attacker, so that he has to turn harder still. */
function evade(p: Plane, mind: BotMind, threat: Contact, s: Surroundings, slow: number): Vec3 {
  const f = p.flight;
  const { skill } = mind;
  const to = sub(vec(), believed(threat, s.now), f.position);
  const away = length(to);
  normalize(to, to);
  const elapsed = s.now - mind.since;
  p.command.effort = Math.min(1, p.command.effort * 1.12);
  const level = horizontal(f.velocity);
  const height = f.position.y - s.ground.height(f.position.x, f.position.z);
  const { pace, reach } = eraOf(p.type);
  const other = s.planes.find((o) => o.id === threat.id);
  const feed = (o: Plane): string => {
    const { engine } = AIRCRAFT[o.type];
    return engine.kind === 'jet' ? 'injection' : engine.carburettor;
  };
  // Whoever has to follow a push with a float carburettor loses his engine for a while.
  if (other && feed(other) === 'float' && feed(p) !== 'float')
    if (height > 1500 * reach && skill > 0.3 && mind.side > 0 && elapsed < 2.2)
      return normalize(vec(), addScaled(vec(), level, UP, -0.95));
  const side = normalize(vec(), cross(vec(), level, UP));
  let towards = dot(side, to) >= 0 ? 1 : -1;
  // An attacker who comes too fast flies past, and is in front after turning the other way.
  const closing = dot(threat.velocity, to) - dot(f.velocity, to);
  if (skill > 0.5 && away < 260 * reach && closing < -30 * pace) towards = -towards;
  const turn = addScaled(vec(), level, side, 1.6 * towards);
  addScaled(turn, turn, UP, height > 700 * reach ? -0.12 : 0.05);
  if (length(f.velocity) < slow * 0.9 && height > 400 * reach) addScaled(turn, turn, UP, -0.4);
  return normalize(turn, turn);
}

/** How far (m) the last of those who follow is from his place. */
function lag(p: Plane, s: Surroundings): number {
  let most = 0;
  for (const o of s.planes) {
    if (o.mind?.leader !== p.id || o.status !== 'flying' || o.mind.mode !== 'cruise') continue;
    const gap = distance(o.flight.position, p.flight.position);
    if (gap < 4000) most = Math.max(most, gap - length(o.mind.slot));
  }
  return most;
}

/** Steepest climb on the way: with a heavy bomb the speed falls and the engine boils in anything more. */
const STEEPEST: Readonly<Record<Role, number>> = {
  fighter: 0.18,
  diveBomber: 0.085,
  torpedoBomber: 0.085,
  bomber: 0.18,
};

function cruise(p: Plane, mind: BotMind, s: Surroundings): Vec3 {
  const f = p.flight;
  const c = p.command;
  const leader = leaderOf(mind, s.planes);
  // Nobody boils his engine on the way to a fight, however long the climb is.
  const most = p.sensors === null && f.heat > 0.95 ? 0.8 : 1;
  if (leader) {
    const l = leader.flight;
    const heading = horizontal(l.velocity);
    const right = normalize(vec(), cross(vec(), heading, UP));
    const slot = addScaled(vec(), l.position, right, mind.slot.x);
    addScaled(slot, slot, heading, -mind.slot.z);
    slot.y += mind.slot.y;
    const gap = sub(vec(), slot, f.position);
    const along = dot(gap, heading);
    const wanted = 0.72 + along * 0.006 + (length(l.velocity) - length(f.velocity)) * 0.05;
    c.throttle = keepFlying(p, clamp(wanted, 0.2, most), most);
    c.boost = false;
    return normalize(vec(), addScaled(vec(), gap, l.velocity, 4 + Math.max(0, -along) * 0.05));
  }
  c.effort = 0.6;
  const goal = mind.route[mind.leg % Math.max(mind.route.length, 1)];
  // A climb takes all the power, unless somebody has to catch up first.
  const climbs = goal !== undefined && goal.y > f.position.y + 120;
  c.throttle = climbs ? clamp(1 - 0.01 * lag(p, s), 0.8, most) : 0.8;
  if (!goal) return horizontal(f.velocity);
  const to = sub(vec(), goal, f.position);
  if (Math.hypot(to.x, to.z) < 900 * eraOf(p.type).reach) mind.leg++;
  // The height of the goal is reached early, not only on arrival.
  const flat = Math.max(Math.hypot(to.x, to.z), 1);
  to.y = flat * clamp(to.y / Math.min(flat, 6000), -0.25, STEEPEST[AIRCRAFT[p.type].role]);
  return normalize(to, to);
}
