import * as THREE from 'three';
import type { Shape } from '../plans.ts';
import { rearCrew } from './carrier.ts';
import { bar, HOLE, hoop, IRON, rail, STEEL, type Bench } from './parts.ts';

const GREEN = 0x3b4238;

export function buildStuka(b: Bench, { canopy, wing }: Shape): void {
  b.add(
    GREEN,
    ...[-0.76, -0.4, 0.02, 0.42, 0.82, 1.24, 1.62, 1.92, 2.28].map((z) => hoop(canopy, z, 0.03)),
  );
  for (const a of [0.1, 0.72, Math.PI - 0.72, Math.PI - 0.1])
    b.add(GREEN, ...rail(canopy, a, -0.76, 0.7), ...rail(canopy, a, 0.7, 2.28));
  // Six short exhausts on each side of the inverted engine.
  for (const s of [1, -1])
    for (let i = 0; i < 6; i++) {
      const z = -2.62 + i * 0.2;
      b.add(
        IRON,
        new THREE.CapsuleGeometry(0.038, 0.085, 4, 8)
          .rotateX(Math.PI / 2 - 0.25)
          .rotateY(-s * 0.45)
          .translate(s * 0.485, -0.16, z),
      );
      b.add(
        0x0c0b0b,
        new THREE.SphereGeometry(0.028, 8, 6)
          .scale(0.8, 1, 0.5)
          .translate(s * 0.505, -0.175, z + 0.066),
      );
    }
  // Mouth of the radiator under the spinner, and the oil cooler on top of the cowling.
  b.add(
    HOLE,
    new THREE.CylinderGeometry(0.3, 0.3, 0.02, 24)
      .rotateX(Math.PI / 2)
      .scale(1, 0.62, 1)
      .translate(0, -0.6, -2.94),
    new THREE.BoxGeometry(0.3, 0.07, 0.02).translate(0, 0.53, -2.52),
  );
  rearCrew(b, 0.96, 1.42, GREEN);
  // The gun of the man behind, and those in the wings outside of the propeller.
  b.add(HOLE, bar({ x: 0, y: 1.02, z: 2.02 }, { x: 0, y: 1.16, z: 2.62 }, 0.022, 0.014));
  for (const s of [1, -1]) {
    const t = 2.35 / wing.halfSpan;
    const at = { x: s * 2.35, y: wing.y(t), z: wing.lead(t) + 0.1 };
    b.add(HOLE, bar(at, { ...at, z: at.z - 0.34 }, 0.024, 0.016));
    // Struts under the tailplane.
    b.add(GREEN, bar({ x: s * 0.12, y: 0.02, z: 6.3 }, { x: s * 1.25, y: 0.38, z: 6.18 }, 0.028));
    // Arms that swing the bomb clear of the propeller.
    b.add(STEEL, bar({ x: s * 0.3, y: -0.7, z: 0.42 }, { x: s * 0.24, y: -1, z: -0.42 }, 0.028));
  }
  b.add(STEEL, bar({ x: -0.24, y: -1, z: -0.42 }, { x: 0.24, y: -1, z: -0.42 }, 0.024));
  b.add(GREEN, bar({ x: 0, y: 1.24, z: 0.86 }, { x: 0, y: 1.92, z: 0.98 }, 0.03, 0.014));
  const tip = { x: -wing.halfSpan * 0.86, y: wing.y(0.86), z: wing.lead(0.86) };
  b.add(STEEL, bar(tip, { ...tip, z: tip.z - 0.5 }, 0.014, 0.009));
}
