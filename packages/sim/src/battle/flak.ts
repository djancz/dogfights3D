import { FLAK, TARGETS, WEAPONS, type BlastSpec, type FlakSpec } from '@df3d/aircraft';
import {
  addScaled,
  distance,
  normalize,
  sub,
  unrotate,
  vec,
  type Rng,
  type Vec3,
} from '@df3d/shared';
import type { Ground } from '@df3d/world';
import type { Sight } from './bot/perception.ts';
import { gauss, leadDirection } from './gunnery.ts';
import type { Projectiles } from './projectiles.ts';
import { ofThing, type GunCrew, type Thing } from './things.ts';
import type { BattleEvent, Plane } from './types.ts';

/** A shell on its way to the point where its fuse goes off. */
export interface Shell {
  at: Vec3;
  /** Time of the burst. */
  due: number;
  by: number;
  blast: BlastSpec;
}

export interface FlakScene {
  now: number;
  planes: readonly Plane[];
  ground: Ground;
  sight: Sight;
  shots: Projectiles;
  shells: Shell[];
  rng: Rng;
  report: (e: BattleEvent) => void;
}

/** Friends closer than this (m) to the aim point stay the hand of the crew. */
const FRIENDS = 260;
const muzzle = vec();

/** All guns of a ship or gun site. */
export function stepFlak(t: Thing, s: FlakScene, dt: number): void {
  TARGETS[t.kind].guns.forEach((g, i) => {
    const crew = t.crews[i]!;
    crew.wait -= dt;
    if (crew.wait > 0 && crew.salvo <= 0) return;
    const spec = FLAK[g.flak];
    ofThing(muzzle, t, g.at);
    if (crew.salvo > 0) {
      keepFiring(t, crew, spec, s, dt);
      return;
    }
    const target = choose(t, spec, s);
    if (!target) {
      crew.wait = s.rng.range(0.4, 1.1);
      return;
    }
    crew.wait = spec.every * s.rng.range(0.85, 1.2);
    if (spec.burst) fuse(t, spec, target, s);
    else {
      const k = 1.5 - t.skill;
      crew.target = target.id;
      crew.salvo = spec.salvo;
      crew.next = 0;
      crew.error = vec(gauss(s.rng) * k, gauss(s.rng) * k, gauss(s.rng) * k);
    }
  });
}

/** The nearest enemy in reach that can be seen. */
function choose(t: Thing, spec: FlakSpec, s: FlakScene): Plane | null {
  let best: Plane | null = null;
  let least = spec.range;
  for (const p of s.planes) {
    if (p.team === t.team || p.status !== 'flying') continue;
    const at = p.flight.position;
    if (at.y - muzzle.y < spec.lowest) continue;
    const away = distance(at, muzzle);
    if (away >= least || !visible(muzzle, at, s)) continue;
    least = away;
    best = p;
  }
  return best;
}

function visible(from: Vec3, to: Vec3, s: FlakScene): boolean {
  if (s.sight.clear(from, to) < 0.35) return false;
  for (const k of [0.12, 0.3, 0.55]) {
    const x = from.x + (to.x - from.x) * k;
    const z = from.z + (to.z - from.z) * k;
    if (from.y + (to.y - from.y) * k < s.ground.height(x, z)) return false;
  }
  return true;
}

const friendsNear = (t: Thing, at: Vec3, s: FlakScene): boolean =>
  s.planes.some(
    (p) => p.team === t.team && p.status === 'flying' && distance(p.flight.position, at) < FRIENDS,
  );

/** Works out where the target will be and sends a shell there. */
function fuse(t: Thing, spec: FlakSpec, target: Plane, s: FlakScene): void {
  const { position, velocity } = target.flight;
  const time = distance(position, muzzle) / spec.speed;
  const at = addScaled(vec(), position, velocity, time);
  if (friendsNear(t, at, s)) return;
  const off = (spec.error.base + spec.error.share * distance(at, muzzle)) * (1.5 - t.skill);
  at.x += gauss(s.rng) * off;
  at.y += gauss(s.rng) * off;
  at.z += gauss(s.rng) * off;
  s.shells.push({ at, due: s.now + time, by: t.id, blast: spec.burst! });
  s.report({ kind: 'gunfire', thing: t.id, at: { ...muzzle } });
}

function keepFiring(t: Thing, crew: GunCrew, spec: FlakSpec, s: FlakScene, dt: number): void {
  crew.salvo -= dt;
  crew.next -= dt;
  const p = s.planes.find((o) => o.id === crew.target);
  if (!p || p.status !== 'flying' || !spec.weapon) {
    crew.salvo = 0;
    return;
  }
  if (crew.next > 0) return;
  const w = WEAPONS[spec.weapon];
  crew.next += 60 / w.roundsPerMinute;
  const aim = vec();
  const { position, velocity } = p.flight;
  const time = leadDirection(aim, spec.weapon, muzzle, vec(), position, velocity, null, spec.range);
  if (time === null || friendsNear(t, position, s)) return;
  // The tracers show the gunner his error, and he takes some of it back.
  const { error } = crew;
  const k = spec.error.share;
  aim.x += error.x * k + (gauss(s.rng) * w.spreadMrad) / 1000;
  aim.y += error.y * k + (gauss(s.rng) * w.spreadMrad) / 1000;
  aim.z += error.z * k + (gauss(s.rng) * w.spreadMrad) / 1000;
  error.x *= 0.95;
  error.y *= 0.95;
  error.z *= 0.95;
  normalize(aim, aim);
  const flying = addScaled(vec(), t.velocity, aim, w.muzzleSpeed);
  s.shots.add(spec.weapon, t.id, true, muzzle, flying);
  s.report({ kind: 'shot', plane: t.id, weapon: spec.weapon, at: { ...muzzle }, velocity: flying });
}

/** Where the cable of a balloon meets the wing of an aircraft: metres from its middle, or null. */
export function cableAcross(
  p: Plane,
  balloon: Thing,
  halfSpan: number,
  step: number,
): number | null {
  const { position, attitude } = p.flight;
  if (position.y > balloon.position.y) return null;
  const dx = balloon.position.x - position.x;
  const dz = balloon.position.z - position.z;
  if (dx * dx + dz * dz > (halfSpan + 6) ** 2) return null;
  // The vertical cable in body axes, followed to the plane of the wings.
  const c = unrotate(vec(), attitude, vec(dx, 0, dz));
  const up = unrotate(vec(), attitude, vec(0, 1, 0));
  if (Math.abs(up.y) < 0.1) return null;
  const q = sub(vec(), c, vec((up.x * c.y) / up.y, c.y, (up.z * c.y) / up.y));
  return Math.abs(q.x) < halfSpan && Math.abs(q.z) < 0.8 + step ? q.x : null;
}
