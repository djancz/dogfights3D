import * as THREE from 'three';
import { loftBody } from '../body.ts';
import type { Shape } from '../plans.ts';
import { bar, cooler, duct, HOLE, hoop, IRON, rail, STEEL, type Bench } from './parts.ts';

const FRAME = 0x474d49;

/** Blister over the breech of a heavy machine gun, the mark of this version. */
const blister = (side: number): THREE.BufferGeometry =>
  loftBody(
    [
      { z: -1.32, top: 0.02, bottom: -0.02, half: 0.03 },
      { z: -1.18, top: 0.085, bottom: -0.085, half: 0.09 },
      { z: -1, top: 0.125, bottom: -0.125, half: 0.115 },
      { z: -0.84, top: 0.11, bottom: -0.11, half: 0.1 },
      { z: -0.62, top: 0.03, bottom: -0.03, half: 0.035 },
    ],
    16,
    16,
  ).translate(side * 0.335, 0.335, 0);

export function buildGustav(b: Bench, { canopy }: Shape): void {
  // Late hood of clear panels: only the windscreen has heavy frames.
  b.add(
    FRAME,
    hoop(canopy, -0.27, 0.05),
    hoop(canopy, -0.2, 0.03),
    hoop(canopy, 0.62, 0.022),
    hoop(canopy, 1.2, 0.03),
  );
  for (const a of [0.72, Math.PI - 0.72]) b.add(FRAME, ...rail(canopy, a, -0.54, -0.27));
  for (const a of [0.02, Math.PI - 0.02]) b.add(FRAME, ...rail(canopy, a, -0.27, 1.3));

  for (const s of [1, -1]) {
    // Six short exhausts low on the inverted engine, under a strip of sheet metal.
    for (let i = 0; i < 6; i++) {
      const z = -2.06 + i * 0.185;
      const x = s * (0.42 + 0.01 * i);
      b.add(
        IRON,
        new THREE.CapsuleGeometry(0.037, 0.08, 4, 8)
          .rotateX(Math.PI / 2 - 0.25)
          .rotateY(-s * 0.45)
          .translate(x, -0.2, z),
      );
      b.add(
        0x0c0b0b,
        new THREE.SphereGeometry(0.028, 8, 6)
          .scale(0.8, 1, 0.5)
          .translate(x + s * 0.022, -0.215, z + 0.065),
      );
    }
    b.add(
      FRAME,
      new THREE.BoxGeometry(0.05, 0.012, 1.16).rotateY(-s * 0.05).translate(s * 0.46, -0.135, -1.6),
    );
    // Heavy machine guns in their troughs over the engine.
    b.add(HOLE, bar({ x: s * 0.13, y: 0.5, z: -1.35 }, { x: s * 0.13, y: 0.425, z: -2.1 }, 0.03));
    b.add(
      STEEL,
      bar({ x: s * 0.13, y: 0.47, z: -1.5 }, { x: s * 0.13, y: 0.445, z: -1.86 }, 0.021),
    );
    // Balance weights of the ailerons, wide shallow radiators under the wings.
    b.add(STEEL, bar({ x: s * 3.72, y: -0.16, z: 0.62 }, { x: s * 3.72, y: -0.3, z: 0.48 }, 0.012));
    b.add(
      STEEL,
      new THREE.SphereGeometry(0.03, 8, 6).scale(1, 1, 1.8).translate(s * 3.72, -0.31, 0.45),
    );
    b.add(HOLE, new THREE.BoxGeometry(0.84, 0.095, 0.02).translate(s * 1.38, -0.51, 0.27));
    b.skinned.push(duct(s * 1.38, -0.43, 0.275, 1.02, 0.94, 0.25), blister(s));
    // Small bulges over the bigger wheels.
    b.skinned.push(
      new THREE.SphereGeometry(1, 16, 10).scale(0.26, 0.045, 0.3).translate(s * 0.98, -0.23, -0.25),
    );
  }
  // Cannon through the hub, round intake of the supercharger on the left, oil cooler below.
  b.add(HOLE, new THREE.SphereGeometry(0.034, 12, 8).translate(0, 0, -2.965));
  b.skinned.push(cooler(-0.5, 0.12, -1.24, -0.6, 0.125), duct(0, -0.57, -1.86, -0.86, 0.5, 0.26));
  b.add(
    HOLE,
    new THREE.CylinderGeometry(0.1, 0.1, 0.02, 18)
      .rotateX(Math.PI / 2)
      .translate(-0.5, 0.12, -1.245),
    new THREE.BoxGeometry(0.4, 0.11, 0.02).translate(0, -0.62, -1.865),
  );
  // Direction finder loop and a short mast behind the hood; pitot head in the left wing.
  b.add(
    FRAME,
    new THREE.TorusGeometry(0.085, 0.009, 8, 22).translate(0, 0.66, 1.95),
    bar({ x: 0, y: 0.5, z: 1.95 }, { x: 0, y: 0.58, z: 1.95 }, 0.016),
    bar({ x: 0, y: 0.52, z: 1.52 }, { x: 0, y: 0.98, z: 1.58 }, 0.024, 0.012),
  );
  b.add(STEEL, bar({ x: -4.2, y: -0.06, z: -0.3 }, { x: -4.2, y: -0.06, z: -0.68 }, 0.012));
}
