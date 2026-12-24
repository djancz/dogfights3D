import * as THREE from 'three';
import type { Shape } from '../shapes.ts';
import {
  bar,
  cooler,
  duct,
  HOLE,
  hoop,
  IRON,
  rail,
  RUBBER,
  STEEL,
  wheel,
  type Bench,
} from './parts.ts';

const FRAME = 0x474d49;

export function buildMesserschmitt(b: Bench, { canopy }: Shape): void {
  // Heavy square frames: windscreen, hinged hood and the fixed part behind it.
  b.add(
    FRAME,
    hoop(canopy, -0.27, 0.05),
    hoop(canopy, -0.2, 0.03),
    hoop(canopy, 0.2, 0.026),
    hoop(canopy, 0.58, 0.035),
    hoop(canopy, 0.65, 0.035),
    hoop(canopy, 1.12, 0.03),
  );
  for (const a of [0.72, Math.PI - 0.72])
    b.add(FRAME, ...rail(canopy, a, -0.54, -0.27), ...rail(canopy, a, -0.27, 1.12));
  for (const a of [0.02, Math.PI - 0.02]) b.add(FRAME, ...rail(canopy, a, -0.27, 1.2));
  // Six short exhausts on each side, low on the inverted engine.
  for (const s of [1, -1])
    for (let i = 0; i < 6; i++) {
      const z = -2.02 + i * 0.185;
      const x = s * (0.395 + 0.012 * i);
      b.add(
        IRON,
        new THREE.CapsuleGeometry(0.036, 0.075, 4, 8)
          .rotateX(Math.PI / 2 - 0.25)
          .rotateY(-s * 0.45)
          .translate(x, -0.2, z),
      );
      b.add(
        0x0c0b0b,
        new THREE.SphereGeometry(0.027, 8, 6)
          .scale(0.8, 1, 0.5)
          .translate(x + s * 0.022, -0.215, z + 0.062),
      );
    }
  // Machine guns in their troughs over the engine, cannon in the wings.
  for (const s of [1, -1]) {
    b.add(HOLE, bar({ x: s * 0.13, y: 0.44, z: -1.5 }, { x: s * 0.13, y: 0.4, z: -2.12 }, 0.022));
    b.add(
      STEEL,
      bar({ x: s * 2.35, y: -0.27, z: -0.6 }, { x: s * 2.35, y: -0.28, z: -1.12 }, 0.021),
    );
    b.add(
      HOLE,
      bar({ x: s * 2.35, y: -0.28, z: -1.115 }, { x: s * 2.35, y: -0.28, z: -1.13 }, 0.014),
    );
    // Struts under the tailplane, balance weights of the ailerons.
    b.add(FRAME, bar({ x: s * 0.07, y: -0.02, z: 4.72 }, { x: s * 0.82, y: 0.49, z: 4.62 }, 0.022));
    b.add(STEEL, bar({ x: s * 3.72, y: -0.16, z: 0.62 }, { x: s * 3.72, y: -0.3, z: 0.48 }, 0.012));
    b.add(
      STEEL,
      new THREE.SphereGeometry(0.03, 8, 6).scale(1, 1, 1.8).translate(s * 3.72, -0.31, 0.45),
    );
    b.add(HOLE, new THREE.BoxGeometry(0.62, 0.11, 0.02).translate(s * 1.45, -0.49, 0.02));
    b.skinned.push(duct(s * 1.45, -0.46, 0.025, 0.86, 0.7, 0.19));
  }
  // Intake of the supercharger on the left, oil cooler under the nose.
  b.skinned.push(cooler(-0.45, 0.13, -1.25, -0.72, 0.095), duct(0, -0.53, -1.72, -0.8, 0.42, 0.19));
  b.add(
    HOLE,
    new THREE.CylinderGeometry(0.075, 0.075, 0.02, 16)
      .rotateX(Math.PI / 2)
      .translate(-0.45, 0.13, -1.255),
    new THREE.BoxGeometry(0.33, 0.07, 0.02).translate(0, -0.575, -1.725),
  );
  b.add(FRAME, bar({ x: 0, y: 0.52, z: 1.72 }, { x: 0, y: 1.16, z: 1.8 }, 0.026, 0.012));
  b.add(STEEL, bar({ x: -4.2, y: -0.06, z: -0.35 }, { x: -4.2, y: -0.06, z: -0.72 }, 0.012));
  b.add(STEEL, bar({ x: 0, y: 0, z: 4.2 }, { x: 0, y: -0.33, z: 4.36 }, 0.026));
  b.add(RUBBER, wheel(0, -0.37, 4.4, 0.13));
}
