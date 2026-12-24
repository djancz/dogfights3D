import { hash2 } from '@df3d/shared';
import * as THREE from 'three';

/** Distance to the nearest of a set of points that repeats after one unit, 0…1. */
function heaps(cells: number, seed: number): (x: number, y: number, z: number) => number {
  const points = new Float32Array(cells ** 3 * 3);
  for (let i = 0; i < points.length; i++) points[i] = hash2(seed, i, 7);
  return (x, y, z) => {
    const px = x * cells;
    const py = y * cells;
    const pz = z * cells;
    const ix = Math.floor(px);
    const iy = Math.floor(py);
    const iz = Math.floor(pz);
    let least = 9;
    for (let c = -1; c <= 1; c++)
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) {
          const w = (v: number): number => (v + cells) % cells;
          const k = (w(iz + c) * cells * cells + w(iy + b) * cells + w(ix + a)) * 3;
          const dx = ix + a + points[k]! - px;
          const dy = iy + b + points[k + 1]! - py;
          const dz = iz + c + points[k + 2]! - pz;
          const d = dx * dx + dy * dy + dz * dz;
          if (d < least) least = d;
        }
    return Math.min(1, Math.sqrt(least));
  };
}

const SIZE = 48;

/** Billowing noise in a small volume that repeats in all directions. */
export function cloudNoise(): THREE.Data3DTexture {
  const a = heaps(3, 11);
  const b = heaps(7, 23);
  const c = heaps(14, 37);
  const data = new Uint8Array(SIZE ** 3);
  let k = 0;
  for (let z = 0; z < SIZE; z++)
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const p = [x / SIZE, y / SIZE, z / SIZE] as const;
        data[k++] = 255 * (0.55 * a(...p) + 0.3 * b(...p) + 0.15 * c(...p));
      }
  const t = new THREE.Data3DTexture(data, SIZE, SIZE, SIZE);
  t.format = THREE.RedFormat;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
