import * as THREE from 'three';
import { beam, box, type Part } from './parts.ts';

/** Lattice mast of the coastal radar with its three platforms. */
export function mast(height: number, foot: number): Part[] {
  const parts: Part[] = [];
  const steel = 0x5b6166;
  const at = (k: number, h: number): THREE.Vector3 => {
    const w = (foot / 2) * (1 - (0.86 * h) / height);
    return new THREE.Vector3(k & 1 ? w : -w, h, k & 2 ? w : -w);
  };
  const floors = 9;
  for (const [a, b] of [
    [0, 1],
    [1, 3],
    [3, 2],
    [2, 0],
  ] as const) {
    parts.push(beam(at(a, 0), at(a, height), 0.36, steel));
    for (let i = 0; i < floors; i++) {
      const y0 = height * (1 - (1 - i / floors) ** 1.25);
      const y1 = height * (1 - (1 - (i + 1) / floors) ** 1.25);
      parts.push(beam(at(a, y0), at(b, y1), 0.17, steel), beam(at(b, y0), at(a, y1), 0.17, steel));
    }
  }
  for (const h of [0.45, 0.72, 0.985])
    parts.push(box(foot * 1.15, 0.5, 3, 0, height * h, 0, 0x4d5257));
  return parts;
}
