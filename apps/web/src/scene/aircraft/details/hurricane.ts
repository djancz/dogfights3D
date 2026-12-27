import * as THREE from 'three';
import type { Shape } from '../plans.ts';
import { bar, duct, FRAME, HOLE, hoop, IRON, rail, STEEL, type Bench } from './parts.ts';

export function buildHurricane(b: Bench, { canopy, wing }: Shape): void {
  // A hood of many panes that slides back over the spine.
  b.add(
    FRAME,
    ...[-0.26, -0.2, 0.06, 0.3, 0.54, 0.76, 0.96].map((z, i) =>
      hoop(canopy, z, i < 2 ? 0.035 : 0.022),
    ),
  );
  for (const a of [0.62, Math.PI - 0.62])
    b.add(FRAME, ...rail(canopy, a, -0.5, -0.24), ...rail(canopy, a, -0.24, 0.96));
  for (const a of [0.04, Math.PI - 0.04]) b.add(FRAME, ...rail(canopy, a, -0.24, 1));
  for (const s of [1, -1])
    for (let i = 0; i < 3; i++) {
      const z = -2.12 + i * 0.36;
      b.add(
        IRON,
        new THREE.CapsuleGeometry(0.045, 0.17, 5, 10)
          .rotateX(Math.PI / 2 - 0.05)
          .scale(0.75, 1.35, 1)
          .rotateY(-s * 0.3)
          .translate(s * 0.45, 0.13, z),
      );
      b.add(
        0x0c0b0b,
        new THREE.SphereGeometry(0.036, 10, 8)
          .scale(0.6, 1.3, 0.35)
          .translate(s * 0.42, 0.13, z + 0.125),
      );
    }
  // The radiator hangs between the wheels.
  b.skinned.push(duct(0, -0.83, -0.12, 1.2, 0.66, 0.42));
  b.add(HOLE, new THREE.BoxGeometry(0.55, 0.28, 0.02).translate(0, -0.84, -0.125));
  b.add(HOLE, new THREE.BoxGeometry(0.24, 0.09, 0.02).translate(0, -0.72, -0.86));
  // Intake of the carburettor ahead of it, mast, mirror and pitot head.
  b.add(
    FRAME,
    bar({ x: 0, y: 0.86, z: 1.3 }, { x: 0, y: 1.62, z: 1.38 }, 0.032, 0.014).scale(0.6, 1, 1),
  );
  b.add(
    STEEL,
    new THREE.SphereGeometry(0.05, 12, 8).scale(1.3, 0.8, 0.5).translate(0, 1.18, -0.2),
    bar({ x: -4.7, y: wing.y(0.77), z: 0.12 }, { x: -4.7, y: wing.y(0.77) - 0.22, z: 0.08 }, 0.014),
    bar(
      { x: -4.7, y: wing.y(0.77) - 0.22, z: 0.1 },
      { x: -4.7, y: wing.y(0.77) - 0.21, z: -0.28 },
      0.012,
    ),
  );
  // Landing lamps in the leading edges.
  for (const s of [1, -1]) {
    const t = 0.56;
    b.add(
      0xb9c0bc,
      new THREE.SphereGeometry(0.075, 12, 8)
        .scale(1.5, 0.8, 0.45)
        .translate(s * t * wing.halfSpan, wing.y(t), wing.lead(t) + 0.02),
    );
  }
}
