import { AIRCRAFT } from '@df3d/aircraft';
import * as THREE from 'three';
import { loftBody } from '../body.ts';
import type { Shape } from '../shapes.ts';
import {
  bar,
  duct,
  HOLE,
  hoop,
  IRON,
  pilot,
  rail,
  RUBBER,
  STEEL,
  wheel,
  type Bench,
} from './parts.ts';

const FRAME = 0x3d453c;
const GUN = 0x1d1e1f;

export function buildHeinkel(b: Bench, { canopy, eye }: Shape): void {
  // The glass nose: rings and stringers all around it.
  for (const z of [-6.42, -6.1, -5.72, -5.32, -4.92, -4.56])
    b.add(FRAME, hoop(canopy, z, z === -4.56 ? 0.06 : 0.032, true));
  for (let i = 0; i < 12; i++) b.add(FRAME, ...rail(canopy, (i / 12) * Math.PI * 2, -6.6, -4.52));
  // Observer beside the pilot, floor and instrument board in front of them.
  for (const p of pilot({ x: -eye.x, y: eye.y - 0.12, z: eye.z - 0.35 }, FRAME)) b.plain.push(p);
  b.add(
    0x2a2e2b,
    new THREE.BoxGeometry(1.2, 0.05, 1.5).translate(0, -0.45, -5.2),
    new THREE.BoxGeometry(0.9, 0.12, 0.08).translate(0, 0.48, -5.05),
  );

  for (const s of [1, -1]) {
    // Row of exhausts on both sides of each engine.
    for (const side of [1, -1])
      for (let i = 0; i < 6; i++)
        b.add(
          IRON,
          new THREE.CapsuleGeometry(0.045, 0.1, 4, 8)
            .rotateX(Math.PI / 2 - 0.2)
            .rotateY(-side * 0.4)
            .translate(s * 2.6 + side * (0.46 + 0.008 * i), -0.42, -2.62 + i * 0.22),
        );
    b.skinned.push(duct(s * 2.6, -1.0, -2.55, -1.15, 0.8, 0.38));
    b.add(HOLE, new THREE.BoxGeometry(0.66, 0.16, 0.02).translate(s * 2.6, -1.09, -2.555));
    b.add(
      HOLE,
      new THREE.CylinderGeometry(0.09, 0.09, 0.02, 14)
        .rotateX(Math.PI / 2)
        .translate(s * 2.6, 0.02, -3.11),
    );
  }

  // Gondola under the hull, glazed behind; windscreen of the upper gunner.
  b.skinned.push(
    loftBody(
      [
        { z: -0.6, top: -0.7, bottom: -0.98, half: 0.2 },
        { z: 0, top: -0.6, bottom: -1.36, half: 0.42, roundBottom: 2.6 },
        { z: 1.3, top: -0.6, bottom: -1.52, half: 0.46, roundBottom: 2.8 },
        { z: 2.4, top: -0.55, bottom: -1.42, half: 0.42, roundBottom: 2.6 },
        { z: 3.1, top: -0.5, bottom: -0.92, half: 0.26 },
      ],
      24,
      24,
    ),
  );
  const screen = [
    { z: 0.35, top: 1.06, bottom: 0.9, half: 0.3 },
    { z: 0.75, top: 1.42, bottom: 0.9, half: 0.4 },
    { z: 1.15, top: 1.46, bottom: 0.9, half: 0.41 },
  ];
  for (const z of [0.42, 0.75, 1.13]) b.add(FRAME, hoop(screen, z, 0.03));
  for (const a of [0.6, Math.PI / 2, Math.PI - 0.6]) b.add(FRAME, ...rail(screen, a, 0.36, 1.13));
  for (const p of pilot({ x: 0, y: 1.2, z: 1.35 }, FRAME)) b.plain.push(p);

  // Machine guns point where their fields of fire have their middle.
  for (const t of AIRCRAFT.he111h3.turrets) {
    const from = new THREE.Vector3(t.x, t.y, t.z);
    const along = new THREE.Vector3(...t.facing).normalize();
    b.add(
      GUN,
      bar(
        from.clone().addScaledVector(along, -0.3),
        from.clone().addScaledVector(along, 0.75),
        0.02,
      ),
    );
    b.add(GUN, new THREE.BoxGeometry(0.07, 0.12, 0.32).translate(t.x, t.y, t.z));
  }
  b.add(FRAME, bar({ x: 0, y: 1.05, z: -2.4 }, { x: 0, y: 1.85, z: -2.3 }, 0.04, 0.018));
  b.add(STEEL, bar({ x: -7.6, y: 0.3, z: -0.4 }, { x: -7.6, y: 0.3, z: -1.7 }, 0.02));
  b.add(STEEL, bar({ x: 0, y: 0, z: 7.5 }, { x: 0, y: -0.42, z: 7.65 }, 0.045));
  b.add(RUBBER, wheel(0, -0.5, 7.7, 0.2));
}
