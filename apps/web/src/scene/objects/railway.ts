import { alongTrack, trackLength, type Track } from '@df3d/sim';
import type { Ground } from '@df3d/world';
import * as THREE from 'three';

const BED = new THREE.Color(0x6d675c).convertSRGBToLinear();
const STEEL = new THREE.Color(0x9a978f).convertSRGBToLinear();
/** Metres between two cross sections. */
const STEP = 24;
/** Strips across the line: middle, half width, height over the ground, colour. */
const STRIPS = [
  [0, 2.7, 0.3, BED],
  [-0.75, 0.13, 0.52, STEEL],
  [0.75, 0.13, 0.52, STEEL],
] as const;

/** Ballast and two rails that follow the land under the way of a train. */
export function railway(track: Track, ground: Ground): THREE.BufferGeometry {
  const at: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const long = trackLength(track);
  const rows = Math.ceil(long / STEP);
  for (const [middle, half, rise, c] of STRIPS) {
    const first = at.length / 3;
    for (let i = 0; i <= rows; i++) {
      const { at: p, heading } = alongTrack(track, (i / rows) * long);
      for (const side of [-1, 1]) {
        const off = middle + side * half;
        const x = p.x + Math.cos(heading) * off;
        const z = p.z + Math.sin(heading) * off;
        at.push(x, ground.height(x, z) + rise, z);
        colour.push(c.r, c.g, c.b);
      }
      if (i === 0) continue;
      const k = first + i * 2;
      index.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
