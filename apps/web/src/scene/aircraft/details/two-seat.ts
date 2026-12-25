import type { AircraftId } from '@df3d/aircraft';
import * as THREE from 'three';
import { stationAt } from '../body.ts';
import type { Shape } from '../plans.ts';
import { flyer } from './cockpit-1918.ts';
import { bar, HOLE, IRON, STEEL, type Bench, type Trim } from './parts.ts';
import { spar } from './rigging.ts';

const GUN = 0x373a38;
const DARK = 0x383c38;
const FIN = 0x62615c;
const BRASS = 0x8c784b;
const WALNUT = 0x64472c;

/** The ring the observer stands in, the hole in the deck, and his gun turned to the rear. */
export function observer(b: Bench, shape: Shape): Trim[] {
  const { z, ring } = shape.observer!;
  const top = stationAt(shape.fuselage, z).top;
  const flat = (g: THREE.BufferGeometry, y: number): THREE.BufferGeometry =>
    g.rotateX(Math.PI / 2).translate(0, y, z);
  b.add(HOLE, new THREE.CylinderGeometry(ring - 0.02, ring - 0.02, 0.02, 32).translate(0, top, z));
  b.add(WALNUT, flat(new THREE.TorusGeometry(ring, 0.035, 10, 40), top + 0.02));
  b.add(STEEL, flat(new THREE.TorusGeometry(ring + 0.02, 0.016, 8, 40), top + 0.065));
  // The bow that carries the gun, its muzzle up and to the rear.
  const y = top + 0.36;
  for (const s of [-1, 1])
    b.add(
      STEEL,
      bar(
        { x: s * ring * 0.8, y: top + 0.06, z: z + ring * 0.5 },
        { x: 0.16, y, z: z + 0.5 },
        0.012,
      ),
    );
  const breech = { x: 0.16, y: y - 0.02, z: z + 0.2 };
  const muzzle = { x: 0.16, y: y + 0.3, z: z + 1.18 };
  b.add(GUN, bar(breech, muzzle, 0.036, 0.03));
  b.add(
    GUN,
    new THREE.CylinderGeometry(0.105, 0.105, 0.055, 24)
      .rotateX(0.3)
      .translate(0.16, y + 0.12, z + 0.42),
  );
  b.add(WALNUT, bar(breech, { x: 0.16, y: y - 0.1, z: z - 0.02 }, 0.02));
  const eye = { x: 0, y: top + 0.42, z: z - 0.06 };
  return flyer({ ...shape, eye }).map((p) => {
    // He looks over the tail.
    p.geometry.translate(0, 0, -eye.z).rotateY(Math.PI).translate(0, 0, eye.z);
    return p;
  });
}

/** Two banks of six cylinders in the wind, the scoop over them, and chimneys above the wing. */
export function raf(b: Bench, shape: Shape): void {
  const y = 0.3;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = -2.18 + i * 0.185;
      const lean = (g: THREE.BufferGeometry): THREE.BufferGeometry =>
        g.rotateZ(-s * 0.62).translate(s * 0.17, y, z);
      b.add(DARK, lean(new THREE.CylinderGeometry(0.068, 0.074, 0.34, 14).translate(0, 0.17, 0)));
      for (let k = 0; k < 7; k++)
        b.add(
          FIN,
          lean(
            new THREE.CylinderGeometry(0.086, 0.086, 0.008, 14).translate(0, 0.1 + k * 0.033, 0),
          ),
        );
      b.add(
        IRON,
        bar({ x: s * 0.36, y: y + 0.3, z }, { x: s * 0.4, y: y + 0.36, z: z + 0.05 }, 0.03),
      );
    }
    const pipe = s * 0.41;
    const high = spar(shape.wing, pipe, 0.1, true).y + 0.3;
    b.add(IRON, bar({ x: pipe, y: y + 0.37, z: -2.25 }, { x: pipe, y: y + 0.4, z: -1.02 }, 0.05));
    b.add(IRON, bar({ x: pipe, y: y + 0.4, z: -1.02 }, { x: pipe, y: high, z: -0.86 }, 0.05));
    b.add(HOLE, bar({ x: pipe, y: high, z: -0.86 }, { x: pipe, y: high + 0.004, z: -0.86 }, 0.04));
  }
  // The scoop: an open mouth in front that slopes down to the tank.
  const p = [
    [-0.27, 0.42, -2.3],
    [0.27, 0.42, -2.3],
    [0.24, 0.98, -2.24],
    [-0.24, 0.98, -2.24],
    [-0.3, 0.42, -1.05],
    [0.3, 0.42, -1.05],
    [0.22, 0.56, -1.02],
    [-0.22, 0.56, -1.02],
  ] as const;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
  const faces = [3, 2, 6, 3, 6, 7, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2];
  // Seen from both sides: the mouth is open.
  g.setIndex([
    ...faces,
    ...faces.flatMap((_, i) => (i % 3 ? [] : [faces[i]!, faces[i + 2]!, faces[i + 1]!])),
  ]);
  g.computeVertexNormals();
  b.add(0x6d6548, g);
}

/** Six upright cylinders, the exhaust that points to one side, and the radiator before the wing. */
export function benz(b: Bench, shape: Shape): void {
  const x = 0.2;
  for (let i = 0; i < 6; i++) {
    const z = -2.02 + i * 0.19;
    b.add(DARK, new THREE.CylinderGeometry(0.086, 0.09, 0.26, 16).translate(0, 0.46, z));
    b.add(FIN, new THREE.BoxGeometry(0.13, 0.04, 0.1).translate(0, 0.6, z));
    b.add(IRON, bar({ x: 0.06, y: 0.55, z }, { x, y: 0.62, z: z + 0.04 }, 0.03));
    b.add(BRASS, bar({ x: -0.065, y: 0.5, z }, { x: -0.066, y: 0.63, z: z + 0.01 }, 0.009));
  }
  b.add(STEEL, bar({ x: 0, y: 0.625, z: -2.14 }, { x: 0, y: 0.625, z: -0.96 }, 0.024));
  b.add(IRON, bar({ x, y: 0.62, z: -2.04 }, { x: x + 0.02, y: 0.64, z: -1.02 }, 0.048));
  const out = { x: x + 0.42, y: 0.8, z: -0.88 };
  b.add(IRON, bar({ x: x + 0.01, y: 0.63, z: -1.4 }, out, 0.05));
  b.add(HOLE, bar(out, { x: out.x + 0.004, y: out.y + 0.002, z: out.z }, 0.04));
  const a = spar(shape.wing, 0, 0.02, false);
  b.add(BRASS, new THREE.BoxGeometry(0.74, 0.36, 0.13).translate(0, a.y - 0.02, a.z - 0.1));
  for (let i = 0; i < 9; i++)
    b.add(
      DARK,
      new THREE.BoxGeometry(0.68, 0.012, 0.02).translate(0, a.y - 0.18 + i * 0.04, a.z - 0.17),
    );
  for (const s of [-1, 1])
    b.add(
      IRON,
      bar({ x: s * 0.12, y: a.y - 0.2, z: a.z - 0.08 }, { x: s * 0.06, y: 0.6, z: -1.1 }, 0.018),
    );
}

/** Where the struts of a wing with several bays stand (m from the middle), above and below. */
export const BAYS: Partial<Record<AircraftId, readonly { high: number; low: number }[]>> = {
  re8: [{ high: 3.35, low: 3.3 }],
  dfw5: [
    { high: 2.35, low: 2.3 },
    { high: 4.95, low: 4.8 },
  ],
};
