import { AIRCRAFT } from '@df3d/aircraft';
import * as THREE from 'three';
import { loftBody, type Station } from '../body.ts';
import { loftHollow, type Hollow } from '../hollow.ts';
import type { Shape } from '../plans.ts';
import { plate } from './jet-parts.ts';
import { bar, HOLE, hoop, IRON, rail, STEEL, type Bench } from './parts.ts';

const SIDES = [1, -1] as const;
const FRAME = 0x6f7675;
const METAL = 0xaeb2b1;

/** Barrels that look backwards out of a turret at the end of the hull. */
function sting(b: Bench, y: number, z: number, places: readonly (readonly [number, number])[]) {
  for (const [dx, dy] of places) {
    b.add(
      0x34383a,
      bar({ x: dx, y: y + dy, z: z - 0.2 }, { x: dx, y: y + dy, z: z + 0.95 }, 0.035),
    );
  }
}

/** One of the eight engines of the B-52, its nozzle at z = 0. */
const POD: Hollow = {
  x: 0,
  y: 0,
  stations: [
    { z: -5.6, top: 0.5, bottom: -0.52, half: 0.48 },
    { z: -5.1, top: 0.62, bottom: -0.66, half: 0.6 },
    { z: -3.8, top: 0.68, bottom: -0.74, half: 0.68 },
    { z: -2, top: 0.62, bottom: -0.66, half: 0.63 },
    { z: -0.6, top: 0.46, bottom: -0.48, half: 0.48 },
    { z: 0, top: 0.4, bottom: -0.4, half: 0.4 },
  ],
  slant: { down: 0.05, inward: 0, fade: 0.8 },
  duct: { depth: 1.4, up: 0, inward: 0, narrow: 0.12 },
};

export function buildStratofortress(b: Bench, shape: Shape): void {
  const { canopy, wing } = shape;
  b.add(FRAME, hoop(canopy, -20.15, 0.12), hoop(canopy, -19.35, 0.12), hoop(canopy, -18.6, 0.14));
  for (const a of [0.55, 1.15, Math.PI - 1.15, Math.PI - 0.55])
    b.add(FRAME, ...rail(canopy, a, -20.95, -18.4));
  // Only the panes ahead and beside the crew are glass.
  const { mounts } = AIRCRAFT.b52g.engine;
  const { outside, duct } = loftHollow(POD);
  for (const m of mounts) {
    const holder = b.wingTrim[m.x > 0 ? 'rightWing' : 'leftWing'];
    const put = (g: THREE.BufferGeometry, colour: number): void => {
      holder.push({ geometry: g.translate(m.x, m.y, m.z), colour });
    };
    put(outside.clone(), METAL);
    for (const d of duct) put(d.geometry.clone(), d.colour);
    put(
      new THREE.ConeGeometry(0.2, 0.7, 16).rotateX(-Math.PI / 2).translate(0, 0, -4.75),
      0x5b605f,
    );
    put(new THREE.CylinderGeometry(0.4, 0.41, 0.3, 24, 1, true).rotateX(Math.PI / 2), IRON);
    put(new THREE.CircleGeometry(0.39, 24).translate(0, 0, 0.02), HOLE);
  }
  // A pylon carries two engines at a time.
  for (const s of SIDES)
    for (const [x, y, z] of [
      [10.6, -0.75, 1.2],
      [18.85, -0.3, 6.4],
    ] as const) {
      const t = x / wing.halfSpan;
      const under = wing.y(t) - 0.05;
      b.wingTrim[s > 0 ? 'rightWing' : 'leftWing'].push({
        geometry: plate(
          [
            [s * x, y + 0.35, z - 5],
            [s * x, y + 0.35, z - 0.6],
            [s * x, under, wing.lead(t) + 3.2],
            [s * x, under, wing.lead(t) + 0.3],
          ],
          0.34,
        ),
        colour: METAL,
      });
    }
  // Tanks near the tips.
  const tank: Station[] = [
    { z: -2.6, top: 0.02, bottom: -0.02, half: 0.02 },
    { z: -1.8, top: 0.34, bottom: -0.34, half: 0.34 },
    { z: 0.2, top: 0.45, bottom: -0.45, half: 0.45 },
    { z: 2.2, top: 0.3, bottom: -0.3, half: 0.3 },
    { z: 3.4, top: 0.03, bottom: -0.03, half: 0.03 },
  ];
  for (const s of SIDES) {
    const t = 0.87;
    b.wingTrim[s > 0 ? 'rightWing' : 'leftWing'].push({
      geometry: loftBody(tank, 18, 16).translate(
        s * t * wing.halfSpan,
        wing.y(t) - 0.62,
        wing.lead(t) + 1.2,
      ),
      colour: METAL,
    });
  }
  sting(b, 0.68, 25.5, [
    [0.13, 0.13],
    [-0.13, 0.13],
    [0.13, -0.13],
    [-0.13, -0.13],
  ]);
  b.add(0x4b5052, new THREE.SphereGeometry(0.34, 18, 12).translate(0, 1.35, 25.35));
  b.add(0x3d4243, new THREE.BoxGeometry(0.9, 0.34, 0.5).translate(0, -1.2, -21.3));
}

const INNER: readonly Station[] = [
  { z: -8.45, top: 0.62, bottom: -0.66, half: 0.62 },
  { z: -7.6, top: 0.78, bottom: -0.86, half: 0.76 },
  { z: -5.5, top: 0.86, bottom: -1.02, half: 0.86 },
  { z: -2, top: 0.84, bottom: -1.16, half: 0.92 },
  { z: 2, top: 0.72, bottom: -1.14, half: 0.92 },
  { z: 6, top: 0.52, bottom: -0.8, half: 0.72 },
  { z: 9.2, top: 0.16, bottom: -0.2, half: 0.16 },
];
const OUTER: readonly Station[] = [
  { z: -3.75, top: 0.62, bottom: -0.66, half: 0.62 },
  { z: -2.9, top: 0.76, bottom: -0.82, half: 0.74 },
  { z: -0.8, top: 0.78, bottom: -0.88, half: 0.76 },
  { z: 1.8, top: 0.6, bottom: -0.72, half: 0.6 },
  { z: 4.2, top: 0.3, bottom: -0.4, half: 0.34 },
  { z: 5.4, top: 0.08, bottom: -0.16, half: 0.1 },
];

export function buildBear(b: Bench, shape: Shape): void {
  const { canopy, wing } = shape;
  b.add(FRAME, hoop(canopy, -20.95, 0.1), hoop(canopy, -20.1, 0.1), hoop(canopy, -19.2, 0.12));
  for (const a of [0.5, 1.15, Math.PI - 1.15, Math.PI - 0.5])
    b.add(FRAME, ...rail(canopy, a, -21.9, -18.9));
  // Panes of the bomb aimer in the nose.
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (1.08 + (i / 6) * 0.84);
    b.add(
      0x22303a,
      new THREE.BoxGeometry(0.34, 0.03, 0.7)
        .rotateZ(a + Math.PI / 2)
        .translate(1.02 * Math.cos(a), -0.2 + 1.0 * Math.sin(a), -22.75),
    );
  }
  for (const s of SIDES) {
    b.skinned.push(loftBody(INNER, 34, 22).translate(s * 6.35, -0.55, 0));
    b.wingTrim[s > 0 ? 'rightWing' : 'leftWing'].push({
      geometry: loftBody(OUTER, 28, 20).translate(s * 12.9, -0.75, 0),
      colour: METAL,
    });
    // Two pipes on each nacelle blow their gas over the wing.
    for (const [x, y, z, hull] of [
      [6.35, -0.55, -3.2, true],
      [12.9, -0.75, 0.6, false],
    ] as const)
      for (const k of SIDES) {
        const geometry = bar(
          { x: s * x + k * 0.72, y: y + 0.28, z: z - 0.5 },
          { x: s * x + k * 0.9, y: y + 0.34, z: z + 0.35 },
          0.2,
          0.19,
        );
        if (hull) b.add(IRON, geometry);
        else b.wingTrim[s > 0 ? 'rightWing' : 'leftWing'].push({ geometry, colour: IRON });
      }
    // Three fences on each wing.
    for (const t of [0.4, 0.62, 0.82]) {
      const chord = wing.chord(t);
      b.wingTrim[s > 0 ? 'rightWing' : 'leftWing'].push({
        geometry: new THREE.BoxGeometry(0.04, 0.3, chord * 0.8).translate(
          s * t * wing.halfSpan,
          wing.y(t) + 0.3,
          wing.lead(t) + chord * 0.5,
        ),
        colour: 0xa3a8a6,
      });
    }
  }
  // Turrets on the back, under the hull and in the tail.
  b.add(0x7d8382, new THREE.SphereGeometry(0.62, 22, 12).scale(1, 0.62, 1).translate(0, 1.5, 4.5));
  b.add(0x7d8382, new THREE.SphereGeometry(0.62, 22, 12).scale(1, 0.62, 1).translate(0, -1.2, 11));
  for (const k of SIDES) {
    b.add(0x34383a, bar({ x: k * 0.16, y: 1.72, z: 4.8 }, { x: k * 0.16, y: 1.8, z: 6.1 }, 0.035));
    b.add(
      0x34383a,
      bar({ x: k * 0.16, y: -1.42, z: 11.3 }, { x: k * 0.16, y: -1.5, z: 12.5 }, 0.035),
    );
  }
  sting(b, 0.6, 22, [
    [0.15, 0],
    [-0.15, 0],
  ]);
  b.add(0x22303a, new THREE.SphereGeometry(0.42, 18, 12).scale(1, 0.8, 1).translate(0, 1.05, 21.4));
  // Dome of the radar under the nose, and the probe for the air pressure.
  b.add(
    0x55605a,
    new THREE.SphereGeometry(1, 24, 14).scale(0.8, 0.5, 1.6).translate(0, -1.4, -17.5),
  );
  b.add(STEEL, bar({ x: 0.5, y: 0.2, z: -23.2 }, { x: 0.5, y: 0.2, z: -24.6 }, 0.025, 0.012));
}
