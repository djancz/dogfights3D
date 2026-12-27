import { AIRCRAFT, MISSILES } from '@df3d/aircraft';
import {
  addScaled,
  cross,
  distance,
  dot,
  length,
  normalize,
  sub,
  unrotate,
  vec,
  type Vec3,
} from '@df3d/shared';
import { pushOf, type Missile } from '../missiles.ts';
import { hears, heatRange, launchRange } from '../sensors.ts';
import type { Plane } from '../types.ts';
import type { Surroundings } from './fighter.ts';
import type { BotMind, Contact } from './mind.ts';
import { believed, type Sight } from './perception.ts';
import { clearGround, respectLimits, stayInside } from './safety.ts';

const UP = vec(0, 1, 0);

/** A heat seeker makes no noise in the receiver: somebody has to see its smoke, this close (m). */
const SMOKE = 5200;
const NEAREST = { heat: 700, radar: 2200 } as const;

/** Whether he finds the smoke of a missile: where the own aircraft hides nothing, while the motor burns. */
function spots(p: Plane, mind: BotMind, m: Missile, away: number, sight: Sight): boolean {
  // Beginners look elsewhere more often.
  if (away > SMOKE * (0.45 + 0.55 * mind.skill)) return false;
  if ((m.id * 7919) % 100 >= 45 + 50 * mind.skill) return false;
  if (sight.clear(m.at, p.flight.position) < 0.3) return false;
  // Once found he keeps an eye on it.
  if (mind.smoke === m.id) return true;
  if (pushOf(m) === 0) return false;
  const line = unrotate(vec(), p.flight.attitude, sub(vec(), m.at, p.flight.position));
  const ahead = -line.z / Math.max(away, 1);
  const above = line.y / Math.max(away, 1);
  if (above < -0.6 || (ahead < -0.55 && above < 0.22)) return false;
  mind.smoke = m.id;
  return true;
}

/** The missile a pilot has to worry about most, as far as he knows of any. */
export function incoming(p: Plane, mind: BotMind, s: Surroundings): Missile | null {
  let worst: Missile | null = null;
  let least = Infinity;
  for (const m of s.missiles) {
    if (m.target !== p.id || m.fooled > 0) continue;
    const away = distance(m.at, p.flight.position);
    const time = away / Math.max(length(sub(vec(), m.velocity, p.flight.velocity)), 100);
    if (time >= least || !(hears(p, m) || spots(p, mind, m, away, s.sight))) continue;
    least = time;
    worst = m;
  }
  return worst;
}

/**
 * Gets out of the way of a missile: across its path while it is far, so that it has to turn and its
 * radar loses the echo, and with all the wings can bear when it is close. Returns the aim.
 */
export function dodge(p: Plane, mind: BotMind, m: Missile, s: Surroundings): Vec3 {
  const f = p.flight;
  const c = p.command;
  const line = sub(vec(), m.at, f.position);
  const away = Math.max(length(line), 1);
  normalize(line, line);
  const time = away / Math.max(length(sub(vec(), m.velocity, f.velocity)), 100);
  const heat = MISSILES[m.kind].guidance === 'heat';
  c.throttle = heat && time < 5 ? 0.6 : 1;
  c.boost = !heat || time > 6;
  c.effort = 1;
  c.decoy = time < 9 && s.rng.next() < 0.35 + 0.6 * mind.skill;
  const across = normalize(vec(), cross(vec(), line, UP));
  if (dot(across, f.velocity) < 0) addScaled(across, across, across, -2);
  const height = f.position.y - s.ground.height(f.position.x, f.position.z);
  const aim = { ...across };
  if (time < 3.2) {
    // The last moment: hard towards it, and over it.
    addScaled(aim, aim, line, 0.9);
    addScaled(aim, aim, UP, height > 900 && mind.side > 0 ? -0.5 : 0.7);
  } else addScaled(aim, aim, UP, height > 1500 ? -0.28 : 0.06);
  return normalize(aim, aim);
}

/** Leaves everything else alone while a missile is after him; false when there is none he knows of. */
export function escapes(p: Plane, mind: BotMind, s: Surroundings): boolean {
  const c = p.command;
  c.launch = c.cycle = c.decoy = false;
  const missile = p.sensors ? incoming(p, mind, s) : null;
  if (!missile) return false;
  c.firePrimary = c.fireSecondary = c.gear = c.flaps = c.brakes = false;
  const aim = dodge(p, mind, missile, s);
  if (p.flight.blackout > 0.42 + 0.3 * mind.skill) c.effort = Math.min(c.effort, 0.6);
  c.aim = clearGround(p, s, respectLimits(p, stayInside(p, s, aim)), mind.skill);
  return true;
}

/** Chooses a missile for the target and launches it when that makes sense. */
export function useMissiles(p: Plane, mind: BotMind, target: Contact, s: Surroundings): void {
  const own = p.sensors!;
  const c = p.command;
  const loads = AIRCRAFT[p.type].missiles!;
  const q = s.planes.find((o) => o.id === target.id);
  if (!q) return;
  const at = believed(target, s.now);
  const line = sub(vec(), at, p.flight.position);
  const away = Math.max(length(line), 1);
  normalize(line, line);
  const heat = loads.findIndex(
    (l, i) => MISSILES[l.missile].guidance === 'heat' && own.left[i]! > 0,
  );
  const radar = loads.findIndex(
    (l, i) => MISSILES[l.missile].guidance !== 'heat' && own.left[i]! > 0,
  );
  // Also when he has turned to somebody else meanwhile.
  const riding = s.missiles.some(
    (m) => m.by === p.id && MISSILES[m.kind].guidance === 'semi' && m.target === own.target,
  );
  // As long as a missile rides on the echo of the own radar, the radar has to stay on.
  if (!riding) {
    const reaches = heat >= 0 ? heatRange(MISSILES[loads[heat]!.missile], q, line) : 0;
    const want = heat >= 0 && (radar < 0 || away < Math.min(reaches * 0.85, 6500)) ? heat : radar;
    if (want >= 0 && want !== own.chosen) {
      c.cycle = !own.held.cycle;
      return;
    }
  }
  if (own.lock < 1 || own.target !== target.id || own.pause > 0) return;
  const spec = MISSILES[loads[own.chosen]!.missile];
  const flying = s.missiles.filter((m) => m.by === p.id && m.target === target.id);
  // One after the other: the next goes when the first has had its time.
  if (flying.some((m) => m.age < 9 + 6 * mind.skill)) return;
  const near = NEAREST[spec.guidance === 'heat' ? 'heat' : 'radar'];
  const closing = dot(p.flight.velocity, line) - dot(target.velocity, line);
  const far = launchRange(spec, closing, p.flight.position.y);
  if (away < near || away > far * (0.7 + 0.4 * mind.skill)) return;
  if (s.rng.next() < 0.12 + 0.4 * mind.skill) c.launch = !own.held.launch;
}
