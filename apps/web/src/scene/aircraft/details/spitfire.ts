import * as THREE from 'three';
import type { Shape } from '../shapes.ts';
import {
  bar,
  cooler,
  duct,
  FRAME,
  HOLE,
  hoop,
  IRON,
  rail,
  STEEL,
  RUBBER,
  wheel,
  type Bench,
} from './parts.ts';

export function buildSpitfire(b: Bench, { canopy }: Shape): void {
  const add = (g: THREE.BufferGeometry, colour: number): void => b.add(colour, g);
  add(hoop(canopy, -0.33, 0.035), FRAME);
  add(hoop(canopy, -0.29, 0.02), FRAME);
  add(hoop(canopy, 0.53, 0.035), FRAME);
  add(hoop(canopy, 0.72, 0.03), FRAME);
  for (const a of [0.62, Math.PI - 0.62])
    for (const g of rail(canopy, a, -0.6, -0.33)) add(g, FRAME);
  for (const a of [0.02, Math.PI - 0.02])
    for (const g of rail(canopy, a, -0.33, 0.72)) add(g, FRAME);
  // Three flattened exhausts on each side, bent back into the stream.
  for (const s of [1, -1])
    for (let i = 0; i < 3; i++) {
      const z = -2.02 + i * 0.36;
      const g = new THREE.CapsuleGeometry(0.043, 0.17, 5, 10)
        .rotateX(Math.PI / 2 - 0.05)
        .scale(0.75, 1.35, 1);
      g.rotateY(-s * 0.3).translate(s * 0.43, 0.17, z);
      add(g, IRON);
      add(
        new THREE.SphereGeometry(0.036, 10, 8)
          .scale(0.6, 1.3, 0.35)
          .translate(s * 0.4, 0.17, z + 0.125),
        0x0c0b0b,
      );
    }
  // Wireless mast, mirror, pitot head, tail wheel, light.
  add(
    bar({ x: 0, y: 0.55, z: 0.98 }, { x: 0, y: 1.32, z: 1.1 }, 0.034, 0.014).scale(0.55, 1, 1),
    FRAME,
  );
  add(new THREE.SphereGeometry(0.052, 12, 8).scale(1.3, 0.8, 0.5).translate(0, 1.0, -0.36), STEEL);
  add(bar({ x: 0, y: 0.9, z: -0.34 }, { x: 0, y: 1, z: -0.35 }, 0.008), FRAME);
  add(bar({ x: -4.35, y: -0.06, z: 0.1 }, { x: -4.35, y: -0.26, z: 0.06 }, 0.014), STEEL);
  add(bar({ x: -4.35, y: -0.26, z: 0.08 }, { x: -4.35, y: -0.25, z: -0.3 }, 0.013), STEEL);
  add(bar({ x: 0, y: 0, z: 4.72 }, { x: 0, y: -0.26, z: 4.85 }, 0.03), STEEL);
  add(wheel(0, -0.3, 4.88, 0.13), RUBBER);
  add(new THREE.SphereGeometry(0.03, 8, 6).translate(0, 0.62, 1.5), 0xc8c4b4);
  // Openings of the radiator and the oil cooler, with the honeycomb deep inside.
  add(new THREE.BoxGeometry(0.52, 0.15, 0.02).translate(1.75, -0.5, -0.13), HOLE);
  add(
    new THREE.CylinderGeometry(0.1, 0.1, 0.02, 18)
      .rotateX(Math.PI / 2)
      .translate(-1.62, -0.47, 0.03),
    HOLE,
  );
  add(
    new THREE.CylinderGeometry(0.075, 0.075, 0.02, 14)
      .rotateX(Math.PI / 2)
      .translate(0, -0.7, -1.4),
    HOLE,
  );
  b.skinned.push(
    duct(1.75, -0.47, -0.125, 0.92, 0.62, 0.25),
    cooler(-1.62, -0.45, 0.04, 0.85, 0.125),
    cooler(0, -0.68, -1.39, -0.75, 0.1),
  );
}
