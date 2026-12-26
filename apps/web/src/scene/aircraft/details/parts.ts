import * as THREE from 'three';
import { loftBody, sectionPoint, stationAt, type Station } from '../body.ts';

/** A small part in one plain colour. */
export interface Trim {
  geometry: THREE.BufferGeometry;
  colour: number;
}

export const FRAME = 0x3a4132;
export const IRON = 0x3b2c22;
export const RUBBER = 0x191918;
export const STEEL = 0x8a8d8c;
export const HOLE = 0x101010;
const LEATHER = 0x4a3222;
const SKIN = 0xb98a6c;
const JACKET = 0x2c3444;
const VEST = 0xb8932f;

/** Round bar between two points. */
export function bar(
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

/** Frame of the canopy: a band around its section at one station; `whole` closes it below. */
export function hoop(
  canopy: readonly Station[],
  z: number,
  width: number,
  whole = false,
): THREE.BufferGeometry {
  const lift = 0.008;
  const p: number[] = [];
  const index: number[] = [];
  const n = 28;
  for (const end of [-width / 2, width / 2]) {
    const s = stationAt(canopy, z + end);
    s.half += lift;
    s.top += lift;
    if (whole) s.bottom -= lift;
    for (let i = 0; i <= n; i++) {
      const turn = whole ? Math.PI * 2 * (i / n) : -0.25 + ((Math.PI + 0.5) * i) / n;
      const [x, y] = sectionPoint(s, turn);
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
export function rail(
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
export function pilot(eye: { x: number; y: number; z: number }, frame = FRAME): Trim[] {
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
    { geometry: at(new THREE.BoxGeometry(0.4, 0.42, 0.05), 0, -0.18, 0.2), colour: frame },
  ];
}

/** Rounded channel with an opening in front, for radiators and intakes. */
export function duct(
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

/** Short cowl under a wing or the nose, open in front. */
export function cooler(
  x: number,
  y: number,
  z0: number,
  z1: number,
  r: number,
): THREE.BufferGeometry {
  const l = z1 - z0;
  return loftBody(
    [
      { z: z0, top: r, bottom: -r * 0.9, half: r * 0.95 },
      { z: z0 + l * 0.3, top: r, bottom: -r, half: r },
      { z: z0 + l * 0.7, top: r, bottom: -r * 0.8, half: r * 0.95 },
      { z: z1, top: r, bottom: r * 0.4, half: r * 0.5 },
    ],
    16,
    22,
  ).translate(x, y, 0);
}

/** Wheel lying in the direction of flight. */
export const wheel = (x: number, y: number, z: number, r: number): THREE.BufferGeometry =>
  new THREE.TorusGeometry(r * 0.66, r * 0.34, 10, 18).rotateY(Math.PI / 2).translate(x, y, z);

/** Collects small parts. */
export class Bench {
  readonly skinned: THREE.BufferGeometry[] = [];
  readonly plain: Trim[] = [];
  readonly wingTrim: Record<'leftWing' | 'rightWing', Trim[]> = { leftWing: [], rightWing: [] };

  add(colour: number, ...parts: THREE.BufferGeometry[]): void {
    for (const geometry of parts) this.plain.push({ geometry, colour });
  }
}
