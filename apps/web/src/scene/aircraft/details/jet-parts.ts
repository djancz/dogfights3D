import * as THREE from 'three';
import { sectionPoint, stationAt, type Station } from '../body.ts';
import type { JetShape } from '../plans.ts';
import { bar, type Trim } from './parts.ts';

/** A plate that lies on a lofted body, `lift` metres above it, between two stations and two angles. */
export function patch(
  stations: readonly Station[],
  z: readonly [number, number],
  turn: readonly [number, number],
  lift = 0.006,
  x = 0,
  y = 0,
): THREE.BufferGeometry {
  const p: number[] = [];
  const index: number[] = [];
  const rows = Math.max(2, Math.ceil((z[1] - z[0]) / 0.12));
  const n = 12;
  for (let r = 0; r <= rows; r++) {
    const at = z[0] + ((z[1] - z[0]) * r) / rows;
    const s = stationAt(stations, at);
    s.half += lift;
    s.top += lift;
    s.bottom -= lift;
    for (let i = 0; i <= n; i++) {
      const [px, py] = sectionPoint(s, turn[0] + ((turn[1] - turn[0]) * i) / n);
      p.push(x + px, y + py, at);
      if (r === rows || i === n) continue;
      const a = r * (n + 1) + i;
      index.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

type Point = readonly [number, number, number];

/** A flat plate with four corners in a plane, given with some thickness: pylons, doors, blades. */
export function plate(corners: readonly [Point, Point, Point, Point], thick: number) {
  const [a, b, c] = corners.map((p) => new THREE.Vector3(...p)) as THREE.Vector3[];
  const n = b!
    .clone()
    .sub(a!)
    .cross(c!.clone().sub(a!))
    .normalize()
    .multiplyScalar(thick / 2);
  const p: number[] = [];
  for (const s of [1, -1])
    for (const [x, y, z] of corners) p.push(x + s * n.x, y + s * n.y, z + s * n.z);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const index = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6];
  for (let i = 0; i < 4; i++) {
    const k = (i + 1) % 4;
    index.push(i, i + 4, k, k, i + 4, k + 4);
  }
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const HEAT = [0x5a5854, 0x4c4843, 0x3a3632];

/** Petals around the end of an engine, and what is seen of its inside. */
export function nozzle(x: number, y: number, n: JetShape['nozzle']): Trim[] {
  const parts: Trim[] = [];
  const long = n.to - n.from;
  const radius = (u: number): number => n.wide + (n.narrow - n.wide) * u ** 1.35;
  const lathe = (points: readonly (readonly [number, number])[]): THREE.BufferGeometry =>
    new THREE.LatheGeometry(
      points.map(([r, z]) => new THREE.Vector2(r, z)),
      n.petals * 2,
    )
      .rotateX(Math.PI / 2)
      .translate(x, y, 0);
  // A dark cone shows in the gaps between the petals.
  parts.push({
    geometry: lathe(
      [0, 0.25, 0.5, 0.75, 0.985].map((u) => [radius(u) - 0.014, n.from + long * u] as const),
    ),
    colour: 0x191715,
  });
  const half = (Math.PI / n.petals) * 0.86;
  for (let i = 0; i < n.petals; i++) {
    const turn = (i / n.petals) * Math.PI * 2 + Math.PI / 2;
    const at = (u: number, a: number, r = 0): Point => [
      x + (radius(u) + r) * Math.cos(turn + a),
      y + (radius(u) + r) * Math.sin(turn + a),
      n.from + long * u,
    ];
    HEAT.forEach((colour, k) =>
      parts.push({
        geometry: plate(
          [
            at(k / 3, -half),
            at(k / 3, half),
            at((k + 1) / 3 + (k === 2 ? 0.01 : 0), half),
            at((k + 1) / 3 + (k === 2 ? 0.01 : 0), -half),
          ],
          0.016,
        ),
        colour,
      }),
    );
  }
  const inner = n.narrow - 0.02;
  parts.push(
    {
      geometry: lathe([
        [inner, n.to],
        [inner * 0.86, n.from + long * 0.45],
      ]),
      colour: 0x2c2723,
    },
    {
      geometry: lathe([
        [inner * 0.86, n.from + long * 0.45],
        [inner * 0.98, n.from + 0.02],
      ]),
      colour: 0x171513,
    },
    {
      geometry: new THREE.CircleGeometry(inner, n.petals * 2).translate(x, y, n.from + 0.08),
      colour: 0x0b0a0a,
    },
    {
      geometry: new THREE.RingGeometry(inner * 0.42, inner * 0.5, 24).translate(x, y, n.from + 0.1),
      colour: 0x24201c,
    },
  );
  return parts;
}

const HELMET = 0xb9bcb8;
const VISOR = 0x15171a;
const SUIT = 0x4b5442;
const VEST = 0x2f3630;
const SEAT = 0x1f2122;

/** The man on his ejection seat: helmet with a dark visor, oxygen mask, harness. */
export function jetPilot(eye: { x: number; y: number; z: number }, back = 0.3): Trim[] {
  const parts: Trim[] = [];
  const add = (colour: number, g: THREE.BufferGeometry, x: number, y: number, z: number): void => {
    parts.push({ geometry: g.translate(eye.x + x, eye.y + y, eye.z + z), colour });
  };
  add(HELMET, new THREE.SphereGeometry(0.138, 22, 16).scale(0.94, 1, 1.06), 0, 0.025, 0.035);
  add(
    VISOR,
    new THREE.SphereGeometry(0.139, 20, 12, 0, Math.PI, 0.9, 0.95).rotateY(Math.PI),
    0,
    0.03,
    0.026,
  );
  add(SEAT, new THREE.CapsuleGeometry(0.042, 0.03, 5, 10).rotateX(0.5), 0, -0.075, -0.1);
  add(SEAT, bar({ x: 0, y: -0.1, z: -0.12 }, { x: 0.1, y: -0.32, z: -0.13 }, 0.016), 0, 0, 0);
  add(SUIT, new THREE.CapsuleGeometry(0.14, 0.24, 6, 14).rotateZ(Math.PI / 2), 0, -0.24, 0.06);
  add(SUIT, new THREE.CapsuleGeometry(0.16, 0.24, 6, 14).scale(1.1, 1, 0.8), 0, -0.44, 0.02);
  for (const s of [1, -1]) {
    add(VEST, new THREE.BoxGeometry(0.075, 0.34, 0.03).rotateX(0.1), s * 0.085, -0.32, -0.1);
    add(
      SUIT,
      bar({ x: s * 0.24, y: -0.25, z: 0.02 }, { x: s * 0.27, y: -0.46, z: -0.16 }, 0.058, 0.048),
      0,
      0,
      0,
    );
  }
  // Seat with its head box and the rails behind it.
  const lean = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateX(back);
  add(SEAT, lean(new THREE.BoxGeometry(0.42, 0.7, 0.1)), 0, -0.36, 0.24);
  add(0x2c2e2f, lean(new THREE.BoxGeometry(0.3, 0.24, 0.16)), 0, 0.06, 0.27);
  add(0x8c2f22, lean(new THREE.BoxGeometry(0.16, 0.05, 0.03)), 0, 0.19, 0.24);
  for (const s of [1, -1])
    add(0x3b3d3d, lean(new THREE.BoxGeometry(0.03, 0.62, 0.05)), s * 0.19, -0.18, 0.3);
  return parts;
}
