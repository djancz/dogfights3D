import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** The two wooden blades of a direct-drive airscrew, with rounded ends and changing pitch. */
export function woodenBlades(radius: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const faces: number[] = [];
  const n = 20;
  const rings = 23;
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const r = radius * (0.052 + 0.948 * t);
    const tip = Math.sqrt(Math.max(0.001, 1 - (Math.max(0, t - 0.8) / 0.2) ** 2));
    const chord = radius * (0.093 + 0.14 * Math.sin(Math.PI * t ** 0.8)) * tip;
    const pitch = 0.91 - 0.63 * t;
    for (let j = 0; j < n; j++) {
      const turn = (j * Math.PI * 2) / n;
      const c = (Math.cos(turn) * chord) / 2;
      const h = Math.sin(turn) * (0.022 - 0.014 * t) * tip;
      pos.push(
        c * Math.cos(pitch) - h * Math.sin(pitch) - 0.085 * Math.sin(Math.PI * t) * t,
        r,
        c * Math.sin(pitch) + h * Math.cos(pitch),
      );
      if (i === rings) continue;
      const a = i * n + j;
      const b = i * n + ((j + 1) % n);
      faces.push(a, a + n, b, b, a + n, b + n);
    }
  }
  for (let i = 1; i < n - 1; i++) {
    faces.push(0, i, i + 1);
    const tip = rings * n;
    faces.push(tip, tip + i + 1, tip + i);
  }
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  blade.setIndex(faces);
  blade.computeVertexNormals();
  return mergeGeometries([blade, blade.clone().rotateZ(Math.PI)]);
}

/** Tone of the laminations on the exposed faces. */
export const woodColour = (z: number): number =>
  z < -0.035 || (z > -0.014 && z < 0.008) || z > 0.038 ? 0x996039 : 0xb47c49;
