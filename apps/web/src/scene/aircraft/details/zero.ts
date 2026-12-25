import { AIRCRAFT } from '@df3d/aircraft';
import * as THREE from 'three';
import type { Shape } from '../plans.ts';
import { bar, duct, HOLE, hoop, rail, STEEL, type Bench } from './parts.ts';
import { cowlRing, exhaust, radialEngine } from './radial.ts';

const FRAME = 0x9b9d8b;
const COWL = 0x1d2125;

export function buildZero(b: Bench, { canopy, cowl, fuselage, wing }: Shape): void {
  // Many small panes in thin frames, from the windscreen to far behind the pilot.
  b.add(FRAME, hoop(canopy, -0.16, 0.035), hoop(canopy, -0.64, 0.03), hoop(canopy, 0.72, 0.035));
  for (const z of [0.14, 0.43, 1.02, 1.34, 1.68]) b.add(FRAME, hoop(canopy, z, 0.018));
  for (const a of [0.68, Math.PI - 0.68]) b.add(FRAME, ...rail(canopy, a, -0.63, -0.16));
  for (const a of [0.3, 1.02, Math.PI - 1.02, Math.PI - 0.3])
    b.add(FRAME, ...rail(canopy, a, -0.16, 1.9));
  for (const a of [-0.25, Math.PI + 0.25]) b.add(FRAME, ...rail(canopy, a, -0.63, 2.1));

  b.skinned.push(cowlRing(cowl!), duct(0, -0.6, -2.28, -1.1, 0.34, 0.17));
  radialEngine(b, cowl!, fuselage[0]!.z);
  b.add(HOLE, new THREE.BoxGeometry(0.25, 0.075, 0.02).translate(0, -0.61, -2.285));

  for (const s of [1, -1]) {
    exhaust(b, s * 0.56, -0.33, -1.02, 0.055);
    for (const g of AIRCRAFT.a6m2.guns) {
      if (Math.sign(g.x) !== s) continue;
      if (g.group === 'primary') {
        // Machine guns on the hull fire through two troughs in the cowling.
        b.add(HOLE, bar({ x: g.x, y: 0.553, z: -2.02 }, { x: g.x, y: 0.557, z: -1.2 }, 0.036));
        b.add(STEEL, bar({ x: g.x, y: 0.572, z: -1.72 }, { x: g.x, y: 0.572, z: -1.2 }, 0.018));
        continue;
      }
      const t = Math.abs(g.x) / wing.halfSpan;
      const y = wing.y(t) + 0.005;
      const z = wing.lead(t);
      b.add(STEEL, bar({ x: g.x, y, z: z + 0.12 }, { x: g.x, y, z: z - 0.12 }, 0.034, 0.03));
      b.add(HOLE, bar({ x: g.x, y, z: z - 0.115 }, { x: g.x, y, z: z - 0.125 }, 0.016));
    }
    b.add(
      FRAME,
      new THREE.BoxGeometry(0.05, 0.1, 0.46).translate(s * 2.75, -0.3, -0.04),
      new THREE.BoxGeometry(0.13, 0.022, 0.04).translate(s * 2.75, -0.345, -0.18),
      new THREE.BoxGeometry(0.13, 0.022, 0.04).translate(s * 2.75, -0.345, 0.12),
    );
  }
  // Mast behind the hood, pitot head on the left wing, light on the tail cone.
  b.add(
    COWL,
    bar({ x: 0, y: 0.6, z: 2.24 }, { x: 0, y: 1.36, z: 2.3 }, 0.03, 0.014).scale(0.55, 1, 1),
  );
  b.add(
    STEEL,
    bar({ x: -4.7, y: 0.03, z: -0.55 }, { x: -4.7, y: 0.03, z: -1.05 }, 0.014, 0.01),
    new THREE.SphereGeometry(0.035, 10, 8).translate(0, 0.13, 6.05),
  );
}
