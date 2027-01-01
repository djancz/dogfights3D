import * as THREE from 'three';
import type { Shape } from '../plans.ts';
import { aerial, belowFins, probe, ramps, SIDES } from './jet-fittings.ts';
import { patch } from './jet-parts.ts';
import { bar, Bench, HOLE, hoop, rail, STEEL } from './parts.ts';

/** Muzzle of a gun that looks out of the skin. */
function muzzle(b: Bench, x: number, y: number, z: number, long: number): void {
  b.add(0x4a4f50, bar({ x, y, z: z + long }, { x, y, z }, 0.075, 0.06));
  b.add(HOLE, bar({ x, y, z: z + 0.01 }, { x, y, z: z - 0.02 }, 0.04));
}

/** A lamp, or a small sensor behind glass. */
const ball = (x: number, y: number, z: number, r: number): THREE.BufferGeometry =>
  new THREE.SphereGeometry(r, 16, 12).translate(x, y, z);

export function eagle(b: Bench, shape: Shape): void {
  const { canopy, fuselage, jet, fin, finBase } = shape;
  const FRAME = 0x6b757b;
  b.add(FRAME, hoop(canopy, -6.78, 0.09), hoop(canopy, -4.62, 0.09), hoop(canopy, -7.62, 0.05));
  for (const a of [0.03, Math.PI - 0.03]) b.add(FRAME, ...rail(canopy, a, -7.6, -4.0));
  ramps(b, jet!.intakes[0]!, 0.38, 0.3, 1.7, 0x8f999f);
  // The gun looks out of the root of the right wing.
  b.add(
    HOLE,
    new THREE.SphereGeometry(1, 16, 10).scale(0.08, 0.07, 0.22).translate(1.5, 0.44, -3.3),
  );
  // Pods at the tips of the fins, the left one thicker.
  for (const s of SIDES) {
    const x = s * jet!.fins.x;
    const y = finBase + fin.halfSpan;
    const r = s < 0 ? 0.085 : 0.05;
    b.add(0x8d979d, bar({ x, y, z: 4.7 }, { x, y, z: 6 }, r));
    b.add(STEEL, bar({ x, y, z: 6 }, { x, y, z: 6.35 }, r * 0.6, 0.015));
    b.add(0x8d979d, ball(x, y, 4.7, r));
    // Rods that the tailplanes turn on end in stings beside the engines.
    b.add(
      0x4b5052,
      bar({ x: s * 1.62, y: 0.09, z: 7.3 }, { x: s * 1.62, y: 0.09, z: 7.6 }, 0.05, 0.02),
    );
  }
  // Seam of the long air brake on the back, the port for refuelling on the left.
  b.add(0x767f84, patch(jet!.bodies[0]!.stations, [-1.6, -1], [2.1, 2.35], 0.004));
  b.add(FRAME, aerial(0, -0.75, -7.9, -0.2), aerial(0, 1.0, -2.6, 0.2));
  b.add(0x303436, patch(fuselage, [-8.55, -8.4], [Math.PI / 2 - 0.25, Math.PI / 2 + 0.25], 0.004));
}

export function fishbed(b: Bench, shape: Shape): void {
  const { canopy, fin, finBase } = shape;
  const FRAME = 0x7f8a86;
  const GREEN = 0x3d5145;
  // The cone carries the radar and slides out with rising speed.
  const cone = new THREE.LatheGeometry(
    [
      [0.001, 0],
      [0.1, 0.24],
      [0.2, 0.52],
      [0.285, 0.85],
      [0.31, 1.15],
      [0.3, 1.6],
    ].map(([r, z]) => new THREE.Vector2(r, z)),
    28,
  );
  b.add(GREEN, cone.rotateX(Math.PI / 2).translate(0, 0, -8.32));
  b.add(FRAME, hoop(canopy, -4.98, 0.08), hoop(canopy, -5.42, 0.05), hoop(canopy, -3.5, 0.07));
  for (const a of [0.03, Math.PI - 0.03]) b.add(FRAME, ...rail(canopy, a, -5.4, -3.4));
  // Long tube for the air pressure above the nose, a little to the right.
  const at = { x: 0.13, y: 0.5 };
  b.add(0x9a9e9e, bar({ ...at, z: -7.35 }, { ...at, z: -8.7 }, 0.03, 0.022));
  b.add(STEEL, bar({ ...at, z: -8.7 }, { ...at, z: -9.3 }, 0.014, 0.008));
  // Doors that let in more air on the ground, and those of the bypass.
  const nose = shape.jet!.intakes[0]!.stations;
  for (const s of SIDES) {
    const turn = s > 0 ? ([-0.28, 0.16] as const) : ([Math.PI - 0.16, Math.PI + 0.28] as const);
    b.add(0x6f7875, patch(nose, [-6.55, -6.2], turn, 0.006));
    b.add(0x6f7875, patch(shape.fuselage, [-3.3, -2.95], turn, 0.006));
  }
  // Two barrels in the fairing under the belly.
  for (const s of SIDES) {
    b.add(
      0x3c4142,
      bar({ x: s * 0.045, y: -0.72, z: -1.9 }, { x: s * 0.045, y: -0.72, z: -2.75 }, 0.024),
    );
    b.add(
      HOLE,
      bar({ x: s * 0.045, y: -0.72, z: -2.74 }, { x: s * 0.045, y: -0.72, z: -2.77 }, 0.016),
    );
  }
  belowFins(
    b,
    [
      [0, 1.5, 3.9],
      [1, 2.4, 3.85],
    ],
    0.42,
    { x: 0, y: -0.52 },
    0,
  );
  // Case of the brake parachute at the foot of the fin.
  b.add(0x8c9693, bar({ x: 0, y: 0.62, z: 3.7 }, { x: 0, y: 0.62, z: 4.75 }, 0.15, 0.13));
  b.add(0x2c3031, bar({ x: 0, y: 0.62, z: 4.74 }, { x: 0, y: 0.62, z: 4.78 }, 0.12));
  const tip = finBase + fin.halfSpan;
  b.add(GREEN, bar({ x: 0, y: tip - 0.05, z: 4.35 }, { x: 0, y: tip - 0.05, z: 5.95 }, 0.035));
  b.add(FRAME, aerial(0, -0.6, -4.9, -0.18));
}

export function gripen(b: Bench, shape: Shape): void {
  const { canopy, fuselage, fin, finBase } = shape;
  const FRAME = 0x7d868b;
  b.add(FRAME, hoop(canopy, -5.3, 0.07), hoop(canopy, -5.98, 0.05));
  for (const a of [0.03, Math.PI - 0.03]) b.add(FRAME, ...rail(canopy, a, -5.95, -3.2));
  probe(b, -0.155, -7.9, -8.75);
  muzzle(b, -0.5, -0.6, -3.1, 0.7);
  // Plates that keep the slow air of the hull out of the intakes.
  for (const s of SIDES) {
    b.add(0x9aa3a8, new THREE.BoxGeometry(0.018, 0.74, 0.7).translate(s * 0.56, -0.07, -3.3));
    // Air data probes beside the nose, and a small strake behind each foreplane.
    b.add(STEEL, bar({ x: s * 0.34, y: -0.05, z: -6.85 }, { x: s * 0.42, y: -0.05, z: -7 }, 0.012));
  }
  b.add(FRAME, aerial(0, 0.84, -1.6, 0.26), aerial(0, -0.62, -5, -0.16));
  // Pod of the warning receiver at the tip of the fin, the cooling scoop at its foot.
  const tip = finBase + fin.halfSpan;
  b.add(
    0x8f999e,
    bar({ x: 0, y: tip - 0.12, z: 3.9 }, { x: 0, y: tip - 0.12, z: 5.7 }, 0.06, 0.05),
  );
  b.add(0x303436, new THREE.BoxGeometry(0.16, 0.12, 0.1).translate(0, 0.98, 1.95));
  b.add(0x303436, patch(fuselage, [-6.25, -6.12], [Math.PI / 2 - 0.3, Math.PI / 2 + 0.3], 0.004));
}

export function felon(b: Bench, shape: Shape): void {
  const { canopy } = shape;
  const FRAME = 0x6f7a80;
  b.add(FRAME, hoop(canopy, -7.45, 0.08), hoop(canopy, -5.5, 0.08), hoop(canopy, -8.22, 0.05));
  for (const a of [0.03, Math.PI - 0.03]) b.add(FRAME, ...rail(canopy, a, -8.2, -5.0));
  probe(b, -0.155, -11.2, -11.9);
  // Ball of the infrared sensor ahead of the windscreen, on the right.
  b.add(0x59666d, new THREE.CylinderGeometry(0.1, 0.12, 0.1, 18).translate(0.16, 0.56, -8.7));
  b.add(0x141c22, ball(0.16, 0.62, -8.7, 0.1));
  muzzle(b, 0.82, 0.33, -5.2, 0.6);
  // Bays in the belly: only their joints are seen.
  for (const z of [-2.4, 1.6])
    for (const s of SIDES)
      b.add(0x7e8a91, new THREE.BoxGeometry(0.03, 0.02, 3.4).translate(s * 0.62, -0.38, z + 0.4));
  b.add(0x33383a, ball(0, 0, 8.38, 0.05));
  b.add(FRAME, aerial(0, -0.5, -7.6, -0.14));
}
