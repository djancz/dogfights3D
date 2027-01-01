import * as THREE from 'three';
import { loftHollow, mirrored } from '../hollow.ts';
import type { Shape } from '../plans.ts';
import { jumo } from '../shapes-early-jets.ts';
import { bar, HOLE, hoop, IRON, rail, STEEL, type Bench } from './parts.ts';

const GREY = 0x5b605f;
const SIDES = [1, -1] as const;

/** Bullet in the mouth of an engine, and the cone that slides in its nozzle. */
function bodies(b: Bench, x: number): void {
  const { y, stations } = jumo;
  const front = stations[0]!.z;
  const back = stations.at(-1)!.z;
  const lathe = (points: readonly (readonly [number, number])[], z: number): THREE.BufferGeometry =>
    new THREE.LatheGeometry(
      points.map(([r, at]) => new THREE.Vector2(r, at)),
      24,
    )
      .rotateX(-Math.PI / 2)
      .translate(x, y, z);
  // The starter motor under its cap.
  b.add(
    0x7a8082,
    lathe(
      [
        [0.13, -0.5],
        [0.13, -0.05],
        [0.09, 0.08],
        [0, 0.13],
      ],
      front + 0.12,
    ),
  );
  b.add(
    IRON,
    new THREE.CylinderGeometry(0.285, 0.31, 0.16, 28, 1, true)
      .rotateX(Math.PI / 2)
      .translate(x, y, back - 0.05),
    lathe(
      [
        [0, -0.36],
        [0.1, -0.16],
        [0.17, 0.05],
        [0.17, 0.3],
      ],
      back - 0.05,
    ),
  );
  b.add(HOLE, new THREE.CircleGeometry(0.275, 26).translate(x, y, back + 0.004));
}

export function buildSchwalbe(b: Bench, { canopy }: Shape): void {
  b.add(GREY, hoop(canopy, -1.02, 0.05), hoop(canopy, -0.96, 0.025), hoop(canopy, 0.2, 0.04));
  for (const a of [0.75, Math.PI - 0.75]) b.add(GREY, ...rail(canopy, a, -1.4, -1));
  for (const a of [-0.1, Math.PI + 0.1]) b.add(GREY, ...rail(canopy, a, -1.4, 0.95));
  const { outside, duct } = loftHollow(jumo);
  for (const side of SIDES) {
    const on = (g: THREE.BufferGeometry): THREE.BufferGeometry => (side > 0 ? g : mirrored(g));
    b.skinned.push(on(outside.clone()));
    for (const d of duct) b.add(d.colour, on(d.geometry));
    bodies(b, side * jumo.x);
    // Ports of the four cannon in the nose, one above the other.
    for (const [x, y, z] of [
      [0.17, 0.27, -4.3],
      [0.3, 0.1, -4.12],
    ] as const)
      b.add(
        HOLE,
        new THREE.SphereGeometry(1, 14, 10)
          .scale(0.045, 0.05, 0.2)
          .translate(side * x * 1.06, y, z),
      );
  }
  b.add(STEEL, bar({ x: -5.9, y: 0.12, z: 0.2 }, { x: -5.9, y: 0.12, z: -0.32 }, 0.014, 0.009));
  b.add(GREY, new THREE.TorusGeometry(0.13, 0.008, 6, 20).translate(0, 0.72, 2.2));
}
