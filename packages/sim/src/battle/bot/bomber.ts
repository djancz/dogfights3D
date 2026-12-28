import { AIRCRAFT, eraOf, WEAPONS } from '@df3d/aircraft';
import {
  addScaled,
  clamp,
  cross,
  degToRad,
  dot,
  length,
  normalize,
  rotate,
  sub,
  unrotate,
  vec,
  type Vec3,
} from '@df3d/shared';
import { fire, gauss, leadDirection } from '../gunnery.ts';
import { strike } from '../hits.ts';
import type { Projectiles } from '../projectiles.ts';
import type { BattleEvent, Plane } from '../types.ts';
import type { Surroundings } from './fighter.ts';
import { aimBombs, bombingCourse } from './attack.ts';
import { leaderOf } from './lead.ts';
import type { BotMind, Lookout } from './mind.ts';
import { believed } from './perception.ts';
import { clearGround, isHeavy, keepFlying } from './safety.ts';

/** Bombers keep their route and formation and leave the fighting to the gunners. */
export function flyBomber(p: Plane, mind: BotMind, s: Surroundings): void {
  const f = p.flight;
  const c = p.command;
  c.mode = 'assisted';
  c.effort = 0.7;
  c.throttle = 0.8;
  c.boost = false;
  const level = normalize(vec(), vec(f.velocity.x, 0, f.velocity.z));
  let aim: Vec3 = level;
  const leader = leaderOf(mind, s.planes);
  if (leader) {
    const l = leader.flight;
    const heading = normalize(vec(), vec(l.velocity.x, 0, l.velocity.z));
    const right = normalize(vec(), cross(vec(), heading, vec(0, 1, 0)));
    const slot = addScaled(vec(), l.position, right, mind.slot.x);
    addScaled(slot, slot, heading, -mind.slot.z);
    slot.y += mind.slot.y;
    const gap = sub(vec(), slot, f.position);
    const wanted =
      0.8 + dot(gap, heading) * 0.004 + (length(l.velocity) - length(f.velocity)) * 0.06;
    c.throttle = keepFlying(p, clamp(wanted, 0.3, 1));
    aim = normalize(vec(), addScaled(vec(), gap, l.velocity, 9));
  } else {
    const course = bombingCourse(p, mind, s);
    const goal = course ?? mind.route[mind.leg % Math.max(mind.route.length, 1)];
    if (goal) {
      const to = sub(vec(), goal, f.position);
      const flat = Math.hypot(to.x, to.z);
      if (flat < 1200 * eraOf(p.type).reach && !course) mind.leg++;
      to.y = clamp(to.y, -0.08 * flat, 0.05 * flat);
      aim = normalize(to, to);
      if (isHeavy(AIRCRAFT[p.type])) aim = roundabout(aim, level);
    }
  }
  c.aim = clearGround(p, s, aim, mind.skill);
  aimBombs(p, mind, s);
}

/** A giant does not turn on the spot: it is led around, never told to go where its tail points. */
const WIDEST = degToRad(50);
function roundabout(aim: Vec3, level: Vec3): Vec3 {
  const flat = Math.hypot(aim.x, aim.z);
  const side = level.x * aim.z - level.z * aim.x;
  const off = Math.atan2(side, level.x * aim.x + level.z * aim.z);
  if (Math.abs(off) < WIDEST) return aim;
  const a = Math.sign(off) * WIDEST;
  const [cos, sin] = [Math.cos(a) * flat, Math.sin(a) * flat];
  return vec(level.x * cos - level.z * sin, aim.y, level.x * sin + level.z * cos);
}

const facing = vec();
const mount = vec();

/** Every gunner picks the nearest attacker in his field of fire and fires in bursts. */
export function stepTurrets(
  p: Plane,
  mind: Lookout,
  s: Surroundings,
  shots: Projectiles,
  report: (e: BattleEvent) => void,
  dt: number,
): void {
  const spec = AIRCRAFT[p.type];
  const first = spec.guns.length;
  spec.turrets.forEach((t, i) => {
    const slot = first + i;
    p.cooldown[slot] = Math.max(-dt, p.cooldown[slot]! - dt);
    if (p.cooldown[slot]! > 0 || p.rounds[slot]! <= 0) return;
    // Bursts of about a second with pauses, each gunner in his own rhythm.
    const beat = (s.now * 0.42 + i * 0.37 + p.id * 0.61) % 1;
    if (beat > 0.38) return;
    addScaled(mount, p.flight.position, rotate(mount, p.flight.attitude, vec(t.x, t.y, t.z)), 1);
    normalize(facing, vec(t.facing[0], t.facing[1], t.facing[2]));
    const limit = Math.cos(degToRad(t.halfAngleDeg));
    let nearest = (520 + 160 * mind.skill) * eraOf(p.type).reach;
    let along: Vec3 | null = null;
    for (const c of mind.contacts) {
      const at = believed(c, s.now);
      const away = length(sub(vec(), at, mount));
      if (away >= nearest) continue;
      const d = vec();
      if (leadDirection(d, t.weapon, mount, p.flight.velocity, at, c.velocity, null) === null)
        continue;
      const body = unrotate(vec(), p.flight.attitude, d);
      if (dot(body, facing) < limit) continue;
      const from = vec(t.x, t.y, t.z);
      const to = addScaled(vec(), from, body, spec.length);
      if (t.open && strike(spec, p.flight.health, from, to)) continue;
      nearest = away;
      along = body;
    }
    if (!along) return;
    const error = 0.05 - 0.026 * mind.skill;
    along.x += gauss(s.rng) * error;
    along.y += gauss(s.rng) * error;
    along.z += gauss(s.rng) * error;
    p.cooldown[slot] = p.cooldown[slot]! + 60 / WEAPONS[t.weapon].roundsPerMinute;
    const barrels = t.barrels ?? 1;
    for (let b = 0; b < barrels; b++) {
      const left = (p.rounds[slot] = Math.max(0, p.rounds[slot]! - 1));
      const tracer = left % WEAPONS[t.weapon].tracerEvery === 0;
      const muzzle = vec(t.x + (b - (barrels - 1) / 2) * 0.14, t.y, t.z);
      fire(shots, p, t.weapon, muzzle, along, tracer, s.rng, report, true);
    }
  });
}
