import { AIRCRAFT } from '@df3d/aircraft';
import * as THREE from 'three';
import type { Shape } from '../plans.ts';
import { bar, HOLE, hoop, rail, STEEL, type Bench } from './parts.ts';
import { cowlRing, exhaust, radialEngine } from './radial.ts';

const FRAME = 0x55636c;
const BELLY = 0x9aa0a0;

export function buildWildcat(b: Bench, { canopy, cowl, fuselage, wing }: Shape): void {
  // Flat windscreen, then a sliding hood with two hoops and a rail at the height of the eyes.
  b.add(
    FRAME,
    hoop(canopy, -0.27, 0.03),
    hoop(canopy, 0.08, 0.045),
    hoop(canopy, 0.55, 0.03),
    hoop(canopy, 1, 0.03),
    hoop(canopy, 1.36, 0.05),
  );
  for (const a of [0.7, Math.PI - 0.7]) b.add(FRAME, ...rail(canopy, a, -0.27, 0.08));
  for (const a of [0.12, Math.PI - 0.12]) b.add(FRAME, ...rail(canopy, a, 0.08, 1.36));
  for (const a of [-0.25, Math.PI + 0.25]) b.add(FRAME, ...rail(canopy, a, -0.27, 1.4));

  b.skinned.push(cowlRing(cowl!));
  radialEngine(b, cowl!, fuselage[0]!.z);
  // Air for the carburettor comes through a slot in the upper lip.
  b.add(HOLE, new THREE.BoxGeometry(0.3, 0.05, 0.02).translate(0, 0.565, cowl!.front - 0.004));

  for (const s of [1, -1]) {
    exhaust(b, s * 0.36, -0.66, -1.12, 0.07);
    // Three heavy machine guns in each wing, all outside of the line where it folds.
    for (const g of AIRCRAFT.f4f4.guns) {
      if (Math.sign(g.x) !== s) continue;
      const t = Math.abs(g.x) / wing.halfSpan;
      const y = wing.y(t) - 0.005;
      const z = wing.lead(t);
      b.add(HOLE, bar({ x: g.x, y, z: z + 0.1 }, { x: g.x, y, z: z - 0.012 }, 0.034));
      b.add(STEEL, bar({ x: g.x, y, z: z + 0.1 }, { x: g.x, y, z: z - 0.05 }, 0.02, 0.018));
    }
    b.add(
      BELLY,
      new THREE.BoxGeometry(0.06, 0.13, 0.5).translate(s * 1.62, 0, -0.02),
      new THREE.BoxGeometry(0.13, 0.025, 0.04).translate(s * 1.62, -0.055, -0.18),
      new THREE.BoxGeometry(0.13, 0.025, 0.04).translate(s * 1.62, -0.055, 0.14),
    );
    // Coolers of the oil and of the second blower hang under the inner wing.
    const inner = wing.lead(0.21) + 0.95;
    b.add(
      BELLY,
      new THREE.BoxGeometry(0.42, 0.13, 0.75).rotateX(0.05).translate(s * 1.2, 0, inner),
    );
    b.add(HOLE, new THREE.BoxGeometry(0.36, 0.085, 0.02).translate(s * 1.2, -0.01, inner - 0.385));
  }
  // Mast leaning forward, sight, mirror, pitot head at the left tip, hook in the tail.
  b.add(
    FRAME,
    bar({ x: 0, y: 1.05, z: 1.78 }, { x: 0, y: 1.82, z: 1.66 }, 0.034, 0.016).scale(0.55, 1, 1),
  );
  b.add(
    STEEL,
    new THREE.SphereGeometry(0.045, 14, 10).scale(1.5, 0.7, 0.4).translate(0, 1.2, 0.06),
    bar({ x: -5.3, y: 0.5, z: 0.1 }, { x: -5.3, y: 0.3, z: 0.05 }, 0.014),
    bar({ x: -5.3, y: 0.3, z: 0.07 }, { x: -5.3, y: 0.3, z: -0.32 }, 0.012),
    bar({ x: 0, y: 0.1, z: 5.3 }, { x: 0, y: 0.12, z: 5.72 }, 0.022),
  );
  b.add(0xc8c4b4, new THREE.SphereGeometry(0.028, 8, 6).translate(0, 0.95, 2.6));
}
