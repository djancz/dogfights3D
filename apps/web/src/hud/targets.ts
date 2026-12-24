import { AIRCRAFT } from '@df3d/aircraft';
import { distance, rotate, sub, vec, type Vec3 } from '@df3d/shared';
import { leadPoint, type Plane } from '@df3d/sim';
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
  for (const v of session.views()) {
    const p = v.plane;
    if (p === own || p.status !== 'flying') continue;
    const away = distance(from, v.position);
    const friend = p.side === own.side;
    if (away > (friend ? 2500 : AIRCRAFT[p.type].role === 'bomber' ? 12_000 : 7000)) continue;
    out.push({ plane: p, at: v.position, distance: away, friend });
  }
  return out.sort((a, b) => b.distance - a.distance);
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
  return target.distance < 750 ? leadPoint(own, target.plane) : null;
}
