import type { AircraftId } from '@df3d/aircraft';
import * as THREE from 'three';
import { loftBody, sectionPoint, stationAt, type Station } from './body.ts';
import type { Shape } from './shapes.ts';

/** A small part in one plain colour. */
export interface Trim {
  geometry: THREE.BufferGeometry;
  colour: number;
}

const FRAME = 0x3a4132;
const IRON = 0x3b2c22;
const RUBBER = 0x191918;
const STEEL = 0x8a8d8c;
const LEATHER = 0x4a3222;
const SKIN = 0xb98a6c;
const JACKET = 0x2c3444;
const VEST = 0xb8932f;

/** Round bar between two points. */
function bar(
  a: THREE.Vector3Like,
  b: THREE.Vector3Like,
  r0: number,
  r1 = r0,
): THREE.BufferGeometry {
  const from = new THREE.Vector3().copy(a);
  const to = new THREE.Vector3().copy(b);
  const d = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(r1, r0, d.length(), 10);
  g.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()),
  );
  return g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
}

/** Frame of the canopy: a band around its section at one station. */
function hoop(
  canopy: readonly Station[],
  z: number,
  width: number,
  lift = 0.008,
): THREE.BufferGeometry {
  const p: number[] = [];
  const index: number[] = [];
  const n = 28;
  for (const end of [-width / 2, width / 2]) {
    const s = stationAt(canopy, z + end);
    s.half += lift;
    s.top += lift;
    for (let i = 0; i <= n; i++) {
      const [x, y] = sectionPoint(s, -0.25 + ((Math.PI + 0.5) * i) / n);
      p.push(x, y, z + end);
    }
  }
  for (let i = 0; i < n; i++) index.push(i, i + 1, i + n + 1, i + 1, i + n + 2, i + n + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex([...index, ...index.map((_, i) => index[i - (i % 3) + [0, 2, 1][i % 3]!]!)]);
  return g;
}

/** Rail along the canopy at an angle around its section. */
function rail(
  canopy: readonly Station[],
  angle: number,
  z0: number,
  z1: number,
): THREE.BufferGeometry[] {
  const at = (z: number): THREE.Vector3 => {
    const [x, y] = sectionPoint(stationAt(canopy, z), angle);
    return new THREE.Vector3(x * 1.01, y * 1.004, z);
  };
  const n = 7;
  return Array.from({ length: n }, (_, i) =>
    bar(at(z0 + ((z1 - z0) * i) / n), at(z0 + ((z1 - z0) * (i + 1)) / n), 0.013),
  );
}

/** The man inside: helmet, goggles, shoulders with the life vest, and the back of the seat. */
function pilot(eye: Shape['eye']): Trim[] {
  const at = (g: THREE.BufferGeometry, x: number, y: number, z: number): THREE.BufferGeometry =>
    g.translate(eye.x + x, eye.y + y, eye.z + z);
  return [
    {
      geometry: at(new THREE.SphereGeometry(0.118, 18, 14).scale(0.92, 1.08, 1.05), 0, 0.03, 0.02),
      colour: LEATHER,
    },
    {
      geometry: at(new THREE.SphereGeometry(0.075, 12, 10).scale(1, 1.1, 0.8), 0, -0.02, -0.065),
      colour: SKIN,
    },
    {
      geometry: at(new THREE.TorusGeometry(0.033, 0.013, 8, 14), 0.036, 0.03, -0.105),
      colour: RUBBER,
    },
    {
      geometry: at(new THREE.TorusGeometry(0.033, 0.013, 8, 14), -0.036, 0.03, -0.105),
      colour: RUBBER,
    },
    {
      geometry: at(
        new THREE.CapsuleGeometry(0.13, 0.2, 6, 12).rotateZ(Math.PI / 2),
        0,
        -0.21,
        0.03,
      ),
      colour: JACKET,
    },
    {
      geometry: at(new THREE.CapsuleGeometry(0.075, 0.14, 6, 10).rotateX(0.2), 0.075, -0.2, -0.09),
      colour: VEST,
    },
    {
      geometry: at(new THREE.CapsuleGeometry(0.075, 0.14, 6, 10).rotateX(0.2), -0.075, -0.2, -0.09),
      colour: VEST,
    },
    { geometry: at(new THREE.BoxGeometry(0.4, 0.42, 0.05), 0, -0.18, 0.2), colour: FRAME },
  ];
}

/** Rounded channel with an opening in front, for radiators and intakes. */
function duct(
  x: number,
  y: number,
  z0: number,
  z1: number,
  wide: number,
  high: number,
): THREE.BufferGeometry {
  const s = (z: number, k: number): Station => ({
    z,
    top: high * 0.5,
    bottom: high * 0.5 - high * k,
    half: (wide / 2) * (0.92 + 0.08 * k),
    roundTop: 6,
    roundBottom: 4.5,
  });
  const l = z1 - z0;
  return loftBody(
    [s(z0, 0.9), s(z0 + l * 0.15, 1), s(z0 + l * 0.6, 1), s(z0 + l * 0.9, 0.62), s(z1, 0.5)],
    18,
    28,
  ).translate(x, y, 0);
}

/** Parts that wear the livery and parts in plain colours, for the types built in detail. */
export function details(
  id: AircraftId,
  shape: Shape,
): { skinned: THREE.BufferGeometry[]; plain: Trim[]; crew: Trim[] } {
  const crew = pilot(shape.eye);
  if (id !== 'spitfire1a') return { skinned: [], plain: [], crew };
  const plain: Trim[] = [];
  const add = (geometry: THREE.BufferGeometry, colour: number): void =>
    void plain.push({ geometry, colour });
  const { canopy } = shape;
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
  add(
    new THREE.TorusGeometry(0.085, 0.045, 10, 18).rotateY(Math.PI / 2).translate(0, -0.3, 4.88),
    RUBBER,
  );
  add(new THREE.SphereGeometry(0.03, 8, 6).translate(0, 0.62, 1.5), 0xc8c4b4);
  // Openings of the radiator and the oil cooler, with the honeycomb deep inside.
  add(new THREE.BoxGeometry(0.52, 0.15, 0.02).translate(1.75, -0.5, -0.13), 0x101010);
  add(
    new THREE.CylinderGeometry(0.1, 0.1, 0.02, 18)
      .rotateX(Math.PI / 2)
      .translate(-1.62, -0.47, 0.03),
    0x101010,
  );
  add(
    new THREE.CylinderGeometry(0.075, 0.075, 0.02, 14)
      .rotateX(Math.PI / 2)
      .translate(0, -0.7, -1.4),
    0x101010,
  );
  const cooler = (x: number, y: number, z0: number, z1: number, r: number): THREE.BufferGeometry =>
    loftBody(
      [
        { z: z0, top: r, bottom: -r * 0.9, half: r * 0.95 },
        { z: z0 + (z1 - z0) * 0.3, top: r, bottom: -r, half: r },
        { z: z0 + (z1 - z0) * 0.7, top: r, bottom: -r * 0.8, half: r * 0.95 },
        { z: z1, top: r, bottom: r * 0.4, half: r * 0.5 },
      ],
      16,
      22,
    ).translate(x, y, 0);
  return {
    skinned: [
      duct(1.75, -0.47, -0.125, 0.92, 0.62, 0.25),
      cooler(-1.62, -0.45, 0.04, 0.85, 0.125),
      cooler(0, -0.68, -1.39, -0.75, 0.1),
    ],
    plain,
    crew,
  };
}
