import { WING_BREAK } from '@df3d/sim';
import * as THREE from 'three';
import { loftHollow, type Hollow } from '../hollow.ts';
import type { Shape } from '../plans.ts';
import { fagotMouth, sabreMouth } from '../shapes-korea.ts';
import { bar, HOLE, hoop, IRON, rail, STEEL, type Bench } from './parts.ts';

const SIDES = [1, -1] as const;
const FRAME = 0x8b908f;

function mouth(b: Bench, h: Hollow): void {
  const { outside, duct } = loftHollow(h);
  b.skinned.push(outside);
  for (const d of duct) b.add(d.colour, d.geometry);
}

/** The end of the pipe, burnt brown, and the dark inside of it. */
function pipe(b: Bench, y: number, z: number, wide: number): void {
  const ring = (r0: number, r1: number, long: number, at: number): THREE.BufferGeometry =>
    new THREE.CylinderGeometry(r1, r0, long, 32, 1, true).rotateX(Math.PI / 2).translate(0, y, at);
  b.add(IRON, ring(wide, wide * 0.96, 0.16, z));
  b.add(0x4c453f, ring(wide * 0.93, wide * 0.93, 0.5, z - 0.14));
  b.add(HOLE, new THREE.CircleGeometry(wide * 0.94, 28).translate(0, y, z - 0.02));
}

export function buildSabre(b: Bench, { canopy, fin, finBase }: Shape): void {
  mouth(b, sabreMouth);
  // Plastic over the aerial of the sight, above the mouth.
  b.add(
    0x4a4d4a,
    new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2)
      .scale(0.24, 0.12, 0.34)
      .translate(0, 0.14, -5.1),
  );
  b.add(FRAME, hoop(canopy, -2.72, 0.06), hoop(canopy, -3.3, 0.04));
  for (const a of [0.9, Math.PI - 0.9]) b.add(FRAME, ...rail(canopy, a, -3.35, -2.74));
  for (const a of [-0.05, Math.PI + 0.05]) b.add(FRAME, ...rail(canopy, a, -3.35, -0.15));
  // Three guns on each side of the nose, one above the other.
  for (const s of SIDES)
    for (const [x, y] of [
      [0.6, 0.13],
      [0.635, -0.08],
      [0.625, -0.29],
    ] as const)
      b.add(
        HOLE,
        new THREE.SphereGeometry(1, 12, 8).scale(0.035, 0.05, 0.19).translate(s * x, y, -3.86),
      );
  pipe(b, 0.02, 5.28, 0.38);
  // Pitot tube on the right wing, lamp on the fin.
  b.add(STEEL, bar({ x: 5.35, y: -0.13, z: 1.9 }, { x: 5.35, y: -0.13, z: 0.6 }, 0.018, 0.01));
  b.add(
    0xb8462c,
    new THREE.SphereGeometry(0.035, 10, 8).translate(0, finBase + fin.halfSpan * 0.97, 5.9),
  );
  b.add(
    0x3a3d3c,
    new THREE.BoxGeometry(0.02, 0.2, 0.2).translate(0, -0.9, -1.4),
    new THREE.BoxGeometry(0.02, 0.24, 0.16).translate(0, 0.9, 0.7),
  );
}

export function buildFagot(b: Bench, shape: Shape): void {
  const { canopy, wing, fin, finBase } = shape;
  mouth(b, fagotMouth);
  // The wall that parts the air around the cockpit, with the lamp for landing in its edge.
  b.add(0x8f9593, new THREE.BoxGeometry(0.05, 0.84, 1).translate(0, 0, -3.62));
  b.add(0xe8ead8, new THREE.SphereGeometry(0.075, 12, 10).translate(0, 0.02, -4.12));
  b.add(FRAME, hoop(canopy, -2.02, 0.06), hoop(canopy, -2.55, 0.04), hoop(canopy, -1.05, 0.045));
  for (const a of [0.85, Math.PI - 0.85]) b.add(FRAME, ...rail(canopy, a, -2.58, -2.04));
  for (const a of [-0.05, Math.PI + 0.05]) b.add(FRAME, ...rail(canopy, a, -2.58, -0.2));
  // The heavy gun on the right, the two others on the left, in fairings under the chin.
  for (const [x, y, z, r] of [
    [0.36, -0.58, -3.55, 0.05],
    [-0.3, -0.61, -3.4, 0.033],
    [-0.5, -0.48, -3.4, 0.033],
  ] as const) {
    b.add(0x8a8f8d, bar({ x, y, z: z + 1.9 }, { x, y, z: z + 0.45 }, 0.09, 0.075));
    b.add(0x34383a, bar({ x, y, z: z + 0.5 }, { x, y, z }, r));
    b.add(HOLE, bar({ x, y, z: z + 0.01 }, { x, y, z: z - 0.01 }, r * 0.7));
  }
  // Two fences on each wing keep the slow air from running out to the tips.
  for (const s of SIDES)
    for (const t of [0.42, 0.68]) {
      const chord = wing.chord(t);
      (t < WING_BREAK ? b.plain : b.wingTrim[s > 0 ? 'rightWing' : 'leftWing']).push({
        geometry: new THREE.BoxGeometry(0.018, 0.13, chord * 0.86).translate(
          s * t * wing.halfSpan,
          wing.y(t) + 0.1,
          wing.lead(t) + chord * 0.45,
        ),
        colour: 0x9ba19f,
      });
    }
  pipe(b, 0.02, 3.88, 0.38);
  // Bullet between fin and tailplane, pitot tube on the right wing.
  b.add(0x9aa09e, bar({ x: 0, y: 1.26, z: 4.7 }, { x: 0, y: 1.26, z: 5.25 }, 0.07, 0.02));
  b.add(STEEL, bar({ x: 4.6, y: -0.12, z: 1.4 }, { x: 4.6, y: -0.12, z: 0.1 }, 0.018, 0.01));
  b.add(
    0xb8462c,
    new THREE.SphereGeometry(0.03, 10, 8).translate(0, finBase + fin.halfSpan * 0.98, 5.4),
  );
}
