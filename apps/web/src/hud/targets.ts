import { AIRCRAFT, eraOf, TARGETS } from '@df3d/aircraft';
import { shownIn } from '@df3d/campaign';
import { distance, rotate, sub, vec, type Vec3 } from '@df3d/shared';
import { heartOf, leadPoint, onRadar, type Plane, type Thing } from '@df3d/sim';
import type * as THREE from 'three';
import type { Session } from '../game/session.ts';

export interface Mark {
  plane: Plane;
  at: Vec3;
  distance: number;
  friend: boolean;
}

/** Aircraft worth a mark on the display, nearest last so that they are drawn on top. */
export function marks(session: Session, own: Plane, from: Vec3): Mark[] {
  const out: Mark[] = [];
  const shown = session.story && shownIn(session.story, own.team);
  for (const v of session.views()) {
    const p = v.plane;
    if (p === own || p.status !== 'flying') continue;
    const away = distance(from, v.position);
    const friend = p.team === own.team;
    const far = eraOf(own.type).reach > 1 ? 2 : 1;
    const reach = (friend ? 2500 : AIRCRAFT[p.type].role === 'fighter' ? 7000 : 12_000) * far;
    // Control tells where those are whom the mission is about.
    if (away > reach && !shown?.has(p.group) && !onRadar(own, p, session)) continue;
    out.push({ plane: p, at: v.position, distance: away, friend });
  }
  return out.sort((a, b) => b.distance - a.distance);
}

export interface GroundMark {
  thing: Thing;
  at: Vec3;
  distance: number;
  /** The mission is about it. */
  wanted: boolean;
}

/** How far (m) ground targets are marked: with bombs on board from much farther. */
const LOOKOUT = { bomber: 60_000, bombs: 9000, guns: 2600 };

/** The nearest enemy things worth an attack. */
export function groundMarks(session: Session, own: Plane, from: Vec3, most = 9): GroundMark[] {
  const { role } = AIRCRAFT[own.type];
  const reach = own.bombs === 0 ? LOOKOUT.guns : role === 'bomber' ? LOOKOUT.bomber : LOOKOUT.bombs;
  const shown = session.story && shownIn(session.story, own.team);
  return session.things
    .filter((t) => t.team !== own.team && t.status === 'whole')
    .map((thing) => ({
      thing,
      at: thing.position,
      distance: distance(from, thing.position),
      wanted: shown?.has(thing.group) ?? false,
    }))
    .filter((m) => m.distance < reach || m.wanted)
    .sort((a, b) => Number(b.wanted) - Number(a.wanted) || a.distance - b.distance)
    .slice(0, most)
    .map((m) => ({ ...m, at: heartOf(m.thing) }));
}

/** Where to aim at something that flies without a pilot. */
export function sightOnThing(own: Plane, m: GroundMark): Vec3 | null {
  if (TARGETS[m.thing.kind].on !== 'air' || m.distance > 750) return null;
  return leadPoint(own, m.thing);
}

/** The enemy the player most likely means: close, and near the middle of the picture. */
export function chooseTarget(
  list: readonly Mark[],
  camera: THREE.PerspectiveCamera,
  current: number,
): Mark | null {
  let best: Mark | null = null;
  let least = Infinity;
  const ahead = rotate(vec(), camera.quaternion, vec(0, 0, -1));
  for (const m of list) {
    if (m.friend) continue;
    const to = sub(vec(), m.at, camera.position);
    const cos = (to.x * ahead.x + to.y * ahead.y + to.z * ahead.z) / Math.max(m.distance, 1);
    const cost = (m.distance + 400) * (1.6 - cos) * (m.plane.id === current ? 0.75 : 1);
    if (cost < least) {
      least = cost;
      best = m;
    }
  }
  return best;
}

/** Where to put the sight, shown only when the guns can reach. */
export function sightPoint(own: Plane, target: Mark): Vec3 | null {
  const reach = 750 * Math.min(1.7, Math.max(1, eraOf(own.type).reach));
  return target.distance < reach ? leadPoint(own, target.plane.flight) : null;
}
