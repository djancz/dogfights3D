import * as THREE from 'three';
import type { Shape } from '../plans.ts';
import { bar, HOLE, type Bench } from './parts.ts';

const CASE = 0x6a6e6e;
const FINS = 0x34363a;
const RODS = 0x17181a;

/** The ring around the engine, open in front and round at its lip. */
export function cowlRing({ front, back, lip, radius }: NonNullable<Shape['cowl']>) {
  const nose = (radius - lip) * 0.9;
  const profile: [number, number][] = [
    [lip + 0.03, back],
    [lip + 0.02, front + 0.3],
    [lip, front + 0.07],
    [lip + 0.025, front + 0.012],
    [lip + 0.055, front],
    [lip + 0.45 * nose, front + 0.025],
    [lip + 0.75 * nose, front + 0.09],
    [radius - 0.012, front + 0.22],
    [radius, front + 0.42],
    [radius, back],
    [lip + 0.03, back],
  ];
  return new THREE.LatheGeometry(
    profile.reverse().map(([r, z]) => new THREE.Vector2(r, -z)),
    44,
  ).rotateX(-Math.PI / 2);
}

/**
 * Rows of cylinders around the crankcase, seen through the opening of the cowling: two of seven,
 * or a single one of nine.
 */
export function radialEngine(
  b: Bench,
  cowl: NonNullable<Shape['cowl']>,
  hull: number,
  cylinders = 14,
): void {
  const reach = cowl.lip + 0.08;
  // Darkness behind the cylinders.
  b.add(HOLE, new THREE.CircleGeometry(reach, 30).rotateY(Math.PI).translate(0, 0, hull - 0.015));
  const each = cylinders === 9 ? 9 : 7;
  const rows = [cowl.front + 0.21, cowl.front + 0.36].slice(0, cylinders / each);
  rows.forEach((z, row) => {
    for (let i = 0; i < each; i++) {
      const a = ((i + row / 2) / each) * Math.PI * 2 + Math.PI / 2;
      const at = (r: number, dz = 0): THREE.Vector3Like => ({
        x: Math.cos(a) * r,
        y: Math.sin(a) * r,
        z: z + dz,
      });
      b.add(FINS, bar(at(0.16), at(reach - 0.02), 0.07, 0.082));
      // Cooling fins catch the light as rings.
      for (let k = 0; k < 4; k++) {
        const r = 0.24 + (k * (reach - 0.3)) / 3.4;
        b.add(CASE, bar(at(r), at(r + 0.012), 0.088));
      }
      if (row === 0)
        for (const s of [-1, 1]) {
          const off = { x: -Math.sin(a) * 0.045 * s, y: Math.cos(a) * 0.045 * s };
          const from = at(0.15, -0.07);
          const to = at(reach - 0.05, -0.085);
          b.add(
            RODS,
            bar(
              { x: from.x + off.x * 0.6, y: from.y + off.y * 0.6, z: from.z },
              { x: to.x + off.x, y: to.y + off.y, z: to.z },
              0.011,
            ),
          );
        }
    }
  });
  b.add(
    CASE,
    new THREE.CylinderGeometry(0.17, 0.2, 0.3, 20)
      .rotateX(-Math.PI / 2)
      .translate(0, 0, cowl.front + 0.24),
    new THREE.SphereGeometry(0.17, 18, 10).scale(1, 1, 0.75).translate(0, 0, cowl.front + 0.09),
  );
}

/** Mouth of an exhaust pipe that looks back. */
export function exhaust(b: Bench, x: number, y: number, z: number, r: number): void {
  b.add(0x3b2c22, bar({ x: x * 0.93, y: y * 0.93, z: z - 0.28 }, { x, y, z }, r * 0.9, r));
  b.add(0x0c0b0b, new THREE.CircleGeometry(r * 0.82, 14).translate(x, y, z + 0.006));
}
