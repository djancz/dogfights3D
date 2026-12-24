import { AIRCRAFT } from '@df3d/aircraft';
import * as THREE from 'three';
import { loftBody } from '../body.ts';
import type { Shape } from '../plans.ts';
import { bar, duct, HOLE, hoop, IRON, rail, STEEL, type Bench } from './parts.ts';

const FRAME = 0x4a5254;

/** The scoop under the belly: radiators inside, fed from below the boundary layer. */
const scoop = (): THREE.BufferGeometry =>
  loftBody(
    [
      { z: 0.92, top: -0.7, bottom: -1.03, half: 0.27, roundTop: 4, roundBottom: 3 },
      { z: 1.05, top: -0.62, bottom: -1.09, half: 0.31, roundTop: 4, roundBottom: 3 },
      { z: 1.45, top: -0.45, bottom: -1.13, half: 0.35, roundBottom: 2.8 },
      { z: 2.1, top: -0.35, bottom: -1.08, half: 0.345, roundBottom: 2.6 },
      { z: 2.8, top: -0.28, bottom: -0.93, half: 0.29, roundBottom: 2.4 },
      { z: 3.35, top: -0.22, bottom: -0.77, half: 0.225 },
      { z: 3.9, top: -0.16, bottom: -0.54, half: 0.14 },
      { z: 4.35, top: -0.12, bottom: -0.32, half: 0.07 },
    ],
    30,
    28,
  );

export function buildMustang(b: Bench, { canopy, wing }: Shape): void {
  // A flat windscreen in a strong frame; the blown hood behind it has none at all.
  b.add(
    FRAME,
    hoop(canopy, -0.2, 0.03),
    hoop(canopy, -0.08, 0.045),
    hoop(canopy, 1.42, 0.03),
    hoop(canopy, -0.5, 0.03),
  );
  for (const a of [0.78, Math.PI - 0.78]) b.add(FRAME, ...rail(canopy, a, -0.5, -0.08));
  for (const a of [-0.25, Math.PI + 0.25]) b.add(FRAME, ...rail(canopy, a, -0.5, 1.5));

  for (const s of [1, -1]) {
    // Six flattened stubs on each side, in a slim fairing.
    for (let i = 0; i < 6; i++) {
      const z = -2.24 + i * 0.19;
      const x = s * (0.405 + 0.006 * i);
      const stub = new THREE.BoxGeometry(0.045, 0.082, 0.125);
      b.add(IRON, stub.rotateY(s * 0.45).translate(x, 0.17, z));
      b.add(
        0x0c0b0b,
        new THREE.BoxGeometry(0.03, 0.066, 0.01)
          .rotateY(s * 0.45)
          .translate(x + s * 0.028, 0.17, z + 0.059),
      );
    }
    b.add(
      FRAME,
      new THREE.BoxGeometry(0.03, 0.115, 1.2).rotateY(s * 0.03).translate(s * 0.392, 0.17, -1.78),
    );
    // Two heavy machine guns in each wing, their barrels just ahead of the leading edge.
    for (const g of AIRCRAFT.mustang3.guns) {
      if (Math.sign(g.x) !== s) continue;
      const t = Math.abs(g.x) / wing.halfSpan;
      const y = wing.y(t) - 0.005;
      const z = wing.lead(t);
      b.add(STEEL, bar({ x: g.x, y, z: z + 0.12 }, { x: g.x, y, z: z - 0.09 }, 0.03, 0.026));
      b.add(HOLE, bar({ x: g.x, y, z: z - 0.085 }, { x: g.x, y, z: z - 0.095 }, 0.015));
    }
    // Racks for bombs.
    b.add(
      FRAME,
      new THREE.BoxGeometry(0.075, 0.16, 0.62).translate(s * 2.02, -0.51, 0.02),
      new THREE.BoxGeometry(0.16, 0.03, 0.05).translate(s * 2.02, -0.585, -0.18),
      new THREE.BoxGeometry(0.16, 0.03, 0.05).translate(s * 2.02, -0.585, 0.2),
    );
  }

  b.skinned.push(scoop(), duct(0, -0.45, -2.87, -1.75, 0.36, 0.2));
  b.add(
    HOLE,
    new THREE.BoxGeometry(0.42, 0.25, 0.02).translate(0, -0.87, 0.915),
    new THREE.BoxGeometry(0.25, 0.085, 0.02).translate(0, -0.47, -2.875),
    new THREE.BoxGeometry(0.3, 0.025, 0.34).rotateX(-0.36).translate(0, -0.78, 3.36),
  );
  // Whip of the radio, mirror, pitot head under the right wing, light on the spine.
  b.add(FRAME, bar({ x: 0, y: 0.78, z: 2.2 }, { x: 0, y: 1.42, z: 2.38 }, 0.017, 0.007));
  b.add(
    STEEL,
    new THREE.SphereGeometry(0.045, 14, 10).scale(1.4, 0.7, 0.35).translate(0, 1.055, -0.1),
    bar({ x: 4.55, y: -0.12, z: 0.2 }, { x: 4.55, y: -0.32, z: 0.14 }, 0.014),
    bar({ x: 4.55, y: -0.32, z: 0.16 }, { x: 4.55, y: -0.32, z: -0.2 }, 0.012),
  );
  b.add(FRAME, bar({ x: 0, y: 0.985, z: -0.09 }, { x: 0, y: 1.05, z: -0.105 }, 0.008));
  b.add(0xc8c4b4, new THREE.SphereGeometry(0.03, 8, 6).translate(0, 0.66, 3));
}
