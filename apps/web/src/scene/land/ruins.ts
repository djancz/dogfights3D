import { hash2 } from '@df3d/shared';
import { COVER, toWorld, type Land } from '@df3d/world';
import * as THREE from 'three';
import { box, paint, type Part } from './parts.ts';

/** A piece of wall with an irregular break along the top. */
function wall(wide: number, high: number, masonry: number): Part {
  const shape = new THREE.Shape();
  shape.moveTo(-wide / 2, -0.5);
  shape.lineTo(wide / 2, -0.5);
  shape.lineTo(wide / 2, high * 0.62);
  shape.lineTo(wide * 0.21, high * 0.79);
  shape.lineTo(wide * 0.06, high * 0.74);
  shape.lineTo(-wide * 0.18, high);
  shape.lineTo(-wide / 2, high * 0.86);
  return paint(new THREE.ExtrudeGeometry(shape, { depth: 0.45, bevelEnabled: false }), masonry);
}

/** A few walls in the shell-torn outskirts of places marked on the map. */
export function ruins(land: Land): Part[] {
  const parts: Part[] = [];
  for (const [k, place] of land.spec.places.entries()) {
    const { x, z } = toWorld(land.spec, place.latitude, place.longitude);
    let at = { x, z };
    let nearest = Infinity;
    const step = land.spec.spacing / 2;
    const reach = 450;
    for (let dz = -reach; dz <= reach; dz += step)
      for (let dx = -reach; dx <= reach; dx += step) {
        const d = Math.hypot(dx, dz);
        if (d >= Math.min(reach, nearest) || land.coverAt(x + dx, z + dz) !== COVER.waste) continue;
        nearest = d;
        at = { x: x + dx, z: z + dz };
      }
    if (!Number.isFinite(nearest)) continue;
    let built = 0;
    for (let i = 0; i < 85 && built < 7; i++) {
      const px = at.x + 82 * (hash2(1918 + k, i, 1) - 0.5);
      const pz = at.z + 82 * (hash2(1918 + k, i, 2) - 0.5);
      if (land.coverAt(px, pz) !== COVER.waste) continue;
      const r = hash2(1918 + k, i, 3);
      const c = i % 3 === 0 ? 0x816856 : 0x9b8c76;
      const turn = 0.6 + k * 0.9 + (i % 3) * Math.PI * 0.5;
      const y = land.height(px, pz);
      const pile = [
        wall(6 + r * 2, 1.8 + r * 2.4, c),
        wall(4, 1.3 + r, c)
          .rotateY(-Math.PI / 2)
          .translate(-2.8, 0, 2),
        box(3.2, 0.42, 2.8, 0.1, 0.03, 1.5, 0x786558).rotateY(0.35),
        box(1.7, 0.34, 1.2, -1.7, 0.05, 2.7, 0x8b7f6d),
      ];
      for (const g of pile) parts.push(g.rotateY(turn).translate(px, y, pz));
      built++;
    }
  }
  return parts;
}
