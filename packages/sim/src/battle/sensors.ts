import { AIRCRAFT, MISSILES, type AircraftSpec, type MissileSpec } from '@df3d/aircraft';
import {
  addScaled,
  clamp,
  degToRad,
  distance,
  dot,
  rotate,
  sub,
  vec,
  type Vec3,
} from '@df3d/shared';
import type { Ground } from '@df3d/world';
import type { Sight } from './bot/perception.ts';
import type { Missile } from './missiles.ts';
import type { Plane } from './types.ts';

/** What the pilot of a jet knows from his instruments. Plain data, sent to players as it is. */
export interface Sensors {
  /** Which kind of missile is chosen: index into the load of the aircraft. */
  chosen: number;
  /** Missiles left of each kind. */
  left: number[];
  flares: number;
  chaff: number;
  /** Whom the seeker or the radar follows, 0 = nobody, and how sure it is (0…1). */
  target: number;
  lock: number;
  /** Somebody's radar follows this aircraft; a missile is on its way that the receiver hears. */
  painted: boolean;
  chased: boolean;
  /** Seconds until the next launch and the next decoy. */
  pause: number;
  decoyPause: number;
  /** The buttons were down in the step before. */
  held: { launch: boolean; cycle: boolean };
}

export function sensorsFor(spec: AircraftSpec, unarmed = false): Sensors | null {
  if (!spec.missiles || !spec.sensors) return null;
  return {
    chosen: 0,
    left: spec.missiles.map((m) => (unarmed ? 0 : m.places.length)),
    flares: spec.sensors.flares,
    chaff: spec.sensors.chaff,
    target: 0,
    lock: 0,
    painted: false,
    chased: false,
    pause: 0,
    decoyPause: 0,
    held: { launch: false, cycle: false },
  };
}

/** The missile that would be launched now; null when the aircraft carries none of the chosen kind. */
export function chosenMissile(p: Plane): MissileSpec | null {
  const s = p.sensors;
  const load = s && AIRCRAFT[p.type].missiles?.[s.chosen];
  return load && s.left[s.chosen]! > 0 ? MISSILES[load.missile] : null;
}

const NOSE = vec(0, 0, -1);
const nose = vec();
const to = vec();
const tail = vec();

/** Both are higher (m) than any mountain between them needs to be asked about. */
const OVER_ALL = 3000;
/** Metres between two looks at the land. */
const LOOK = 500;

/** A hill or a mountain stands between two places. */
function behindLand(ground: Ground | undefined, a: Vec3, b: Vec3): boolean {
  if (!ground || Math.min(a.y, b.y) > OVER_ALL) return false;
  const n = Math.min(60, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / LOOK));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const y = a.y + (b.y - a.y) * t;
    if (y < ground.height(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return true;
  }
  return false;
}

/** Radar finds what moves against the ground; whoever flies across the beam is lost among echoes. */
const NOTCH = 45;
/** Echo (m²) for which the range of a radar is given. */
const USUAL_ECHO = 3;

/** How far (m) the radar of an aircraft sees another one. */
export function radarRange(from: Plane, q: Plane, line: Vec3, away: number): number {
  const own = AIRCRAFT[from.type].sensors;
  if (!own) return 0;
  const echo = AIRCRAFT[q.type].sensors?.echo ?? USUAL_ECHO;
  let range = own.range * (echo / USUAL_ECHO) ** 0.25;
  // Looking down it has to tell the target from the land behind it.
  if (line.y < -0.03) range *= 0.72;
  const across = Math.abs(dot(q.flight.velocity, line));
  if (line.y < 0.02 && across < NOTCH && away > 4000) range *= 0.15;
  return range;
}

/** The radar searches a wide cone ahead by itself and finds another aircraft in it. */
export function onRadar(p: Plane, q: Plane, { ground }: Pick<Sight, 'ground'>): boolean {
  const own = AIRCRAFT[p.type].sensors;
  if (!own) return false;
  sub(to, q.flight.position, p.flight.position);
  const away = Math.sqrt(dot(to, to));
  if (away < 1 || away > own.range * 2) return false;
  const line = vec(to.x / away, to.y / away, to.z / away);
  rotate(nose, p.flight.attitude, NOSE);
  if (dot(nose, line) < Math.cos(degToRad(own.halfAngleDeg))) return false;
  if (away >= radarRange(p, q, line, away)) return false;
  return !behindLand(ground, p.flight.position, q.flight.position);
}

/**
 * From how far (m) a launch makes sense: head-on a missile reaches much farther than behind somebody who
 * runs, and in thin air farther than near the ground. `closing` = speed at which both come closer.
 */
export const launchRange = (m: MissileSpec, closing: number, height: number): number =>
  m.guidance === 'heat'
    ? clamp(2600 + closing * 8, 1400, 7000)
    : Math.min(
        24_000,
        clamp(5000 + closing * 22, 3500, 18_000) * (1 + clamp(height / 9000, 0, 1.1)),
      );

/** How far (m) a heat seeker sees another aircraft: best from behind, and best with afterburner. */
export function heatRange(m: MissileSpec, q: Plane, line: Vec3): number {
  rotate(tail, q.flight.attitude, NOSE);
  const behind = dot(tail, line);
  const aspect = 0.32 + 0.68 * clamp((behind + 0.5) / 1.3, 0, 1);
  const { engine } = AIRCRAFT[q.type];
  const jet = engine.kind === 'jet';
  const glow = jet ? 0.55 + 0.45 * q.flight.throttle + 0.55 * q.flight.inflow : 0.4;
  return m.sees * aspect * glow;
}

/** Whether the chosen missile could be pointed at somebody now, and how far from the nose he is. */
function follows(
  p: Plane,
  q: Plane,
  m: MissileSpec,
  sight: Sight,
  cone: number,
): { ok: boolean; angle: number; away: number } {
  sub(to, q.flight.position, p.flight.position);
  const away = Math.max(Math.sqrt(dot(to, to)), 1);
  const line = vec(to.x / away, to.y / away, to.z / away);
  const angle = Math.acos(clamp(dot(nose, line), -1, 1));
  if (angle > cone) return { ok: false, angle, away };
  if (m.guidance === 'heat') {
    const range = heatRange(m, q, line);
    const ok =
      away < range &&
      sight.clear(p.flight.position, q.flight.position) > 0.35 &&
      !blinded(line, sight);
    return { ok, angle, away };
  }
  const seen =
    away < radarRange(p, q, line, away) &&
    !behindLand(sight.ground, p.flight.position, q.flight.position);
  return { ok: seen, angle, away };
}

/** Lock on somebody a missile would lose at once. */
const UNSURE = 0.9;
/** Seconds from the launch until the seeker looks for itself, and how much (rad) it keeps in hand. */
const FIRST_LOOK = 0.5;
const SPARE = degToRad(3);

/** Whether a missile launched now, which flies on where the aircraft flies, would still see him. */
function staysInside(p: Plane, q: Plane, m: MissileSpec): boolean {
  sub(to, q.flight.position, p.flight.position);
  addScaled(to, to, q.flight.velocity, FIRST_LOOK);
  addScaled(to, to, p.flight.velocity, -FIRST_LOOK);
  const { velocity } = p.flight;
  const across = Math.sqrt(dot(to, to) * dot(velocity, velocity));
  return across < 1 || dot(to, velocity) / across > Math.cos(degToRad(m.gimbal) - SPARE);
}

/** A heat seeker that looks into the sun sees nothing else. */
const blinded = (line: Vec3, sight: Sight): boolean => dot(line, sight.sun) > 0.997;

/** Moves the lock of the chosen missile on; called every few steps. */
export function stepSensors(p: Plane, planes: readonly Plane[], sight: Sight, dt: number): void {
  const s = p.sensors!;
  // The radar goes on following the target of the last missile, which may still need it.
  const m = chosenMissile(p) ?? lastRadar(p);
  if (!m || p.status !== 'flying' || p.grounded) {
    s.target = s.lock = 0;
    return;
  }
  rotate(nose, p.flight.attitude, NOSE);
  const cone = degToRad(m.offNose);
  const old = planes.find((q) => q.id === s.target && q.status === 'flying');
  // Once it has somebody it follows him a good deal farther from the nose.
  const kept = old && follows(p, old, m, sight, Math.max(cone * 1.35, degToRad(m.gimbal)));
  if (kept?.ok) {
    // The radar may see farther to the side than the missile can: then the lock is not complete.
    s.lock = Math.min(staysInside(p, old!, m) ? 1 : UNSURE, s.lock + dt / m.settles);
    return;
  }
  if (old && s.lock > 0) {
    s.lock = Math.max(0, s.lock - dt * 1.6);
    if (s.lock > 0) return;
  }
  s.target = s.lock = 0;
  let least = Infinity;
  for (const q of planes) {
    if (q.team === p.team || q.status !== 'flying' || q.grounded) continue;
    const f = follows(p, q, m, sight, cone);
    // The one closest to the nose, and among those the nearest.
    const cost = f.angle + f.away / 60_000;
    if (!f.ok || cost >= least) continue;
    least = cost;
    s.target = q.id;
  }
}

/** Follows a target with the radar: what a missile that rides on the echo needs. */
export const paints = (p: Plane, target: number): boolean =>
  p.status === 'flying' &&
  p.sensors !== null &&
  p.sensors.target === target &&
  p.sensors.lock > 0.3 &&
  lastRadar(p) !== null;

/** The kind of radar missile that is chosen, also when the last one has gone. */
function lastRadar(p: Plane): MissileSpec | null {
  const load = p.sensors && AIRCRAFT[p.type].missiles?.[p.sensors.chosen];
  const m = load ? MISSILES[load.missile] : null;
  return m && m.guidance !== 'heat' ? m : null;
}

/** The receiver of an aircraft hears a missile that is after it: its own radar, or the one it rides on. */
export function hears(p: Plane, m: Missile): boolean {
  const { guidance, sees } = MISSILES[m.kind];
  if (m.target !== p.id || m.fooled > 0 || guidance === 'heat') return false;
  return guidance === 'semi' || distance(m.at, p.flight.position) < sees;
}
