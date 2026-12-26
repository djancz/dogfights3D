import { hash2 } from '@df3d/shared';
import { COVER, fieldAt, toWorld, type Land, type MapId, type Spot } from '@df3d/world';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { linesOf, type Point } from './lines.ts';
import { beam, box, paint, type Part } from './parts.ts';

/** Many equal things that stand in a row across the land. */
export interface Row {
  model: THREE.BufferGeometry;
  /** Matrices by the square of land they stand in. */
  squares: ReadonlyMap<string, Float32Array>;
  /** Farther away (m) they are too thin to be drawn without flicker. */
  seen: number;
  most: number;
}

/** Metres of fence in one piece, between two pylons, and between two towers. */
const PANEL = 24;
const SPAN = 340;
const WATCH = 1150;
/** Metres from the border to the fence and to the towers; the ground shader draws the rest. */
const FENCE = 12;
const TOWERS = 45;

/** Lines of high tension, roughly from power stations to towns: estimates like everything here. */
const POWER: Partial<Record<MapId, readonly (readonly Spot[])[]>> = {
  harz: [
    [
      [52.168, 10.965],
      [52.13, 10.78],
      [52.155, 10.55],
      [52.13, 10.38],
      [52.19, 10.12],
      [52.23, 9.8],
    ],
    [
      [52.13, 10.38],
      [51.98, 10.3],
      [51.87, 10.12],
      [51.7, 10.02],
      [51.56, 9.99],
    ],
    [
      [52.17, 11.5],
      [52.02, 11.35],
      [51.92, 11.1],
      [51.86, 10.86],
    ],
    [
      [52.02, 11.35],
      [51.78, 11.47],
      [51.55, 11.43],
      [51.42, 11.62],
    ],
  ],
};

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** One piece of the lattice fence, from its origin along +z. */
function fence(): Part[] {
  const parts: Part[] = [];
  for (let y = 0.35; y < 3; y += 0.62)
    parts.push(box(0.05, 0.27, PANEL, 0, y, PANEL / 2, 0x7d827d));
  for (let z = 0; z < PANEL; z += 4) parts.push(box(0.16, 3.7, 0.16, 0.09, 1.4, z, 0x9a988e));
  // Light falls through the lattice: it is as bright from the side in the shade.
  for (const { attributes } of parts) {
    const n = attributes['normal']!;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  }
  return parts;
}

/** Watch tower of the border troops: a shaft of concrete rings with a cabin on top. */
function tower(): Part[] {
  const grey = 0xa3a197;
  return [
    box(2.1, 9, 2.1, 0, 3.8, 0, grey),
    box(3.3, 0.35, 3.3, 0, 8.2, 0, 0x8a8880),
    box(3.1, 0.95, 3.1, 0, 8.8, 0, grey),
    box(3, 1.05, 3, 0, 9.75, 0, 0x23292c),
    box(3.6, 0.35, 3.6, 0, 10.4, 0, 0xb9b7ac),
    ...[-1.5, 1.5].flatMap((x) => [-1.5, 1.5].map((z) => box(0.22, 1.1, 0.22, x, 9.75, z, grey))),
    box(0.9, 1.9, 0.1, 0, 0.9, 1.08, 0x4a5244),
    paint(new THREE.CylinderGeometry(0.28, 0.28, 0.4, 8).translate(0, 10.85, 0), 0x3b4040),
    beam(v(1.3, 10.4, 1.3), v(1.3, 13.6, 1.3), 0.04, 0x55595a),
  ];
}

/** Heights of the two arms of a pylon and where the wires hang; they are too thin to be drawn. */
const ARMS = [
  { y: 30, out: [6.5, 11.5] },
  { y: 40, out: [8] },
] as const;

function pylon(): Part[] {
  const steel = 0x767d80;
  const parts: Part[] = [];
  const corner = (k: number, h: number): THREE.Vector3 => {
    const w = h < 28 ? 3.6 - 2.5 * (h / 28) : 1.1 - 0.75 * ((h - 28) / 23);
    return v(k & 1 ? w : -w, h, k & 2 ? w : -w);
  };
  for (const [a, b] of [
    [0, 1],
    [1, 3],
    [3, 2],
    [2, 0],
  ] as const) {
    parts.push(beam(corner(a, -1), corner(a, 28), 0.3, steel));
    parts.push(beam(corner(a, 28), corner(a, 51), 0.22, steel));
    const floors = [0, 9, 16.5, 23, 28.5];
    floors.slice(1).forEach((h, i) => {
      parts.push(beam(corner(a, floors[i]!), corner(b, h), 0.13, steel));
      parts.push(beam(corner(b, floors[i]!), corner(a, h), 0.13, steel));
    });
  }
  for (const { y, out } of ARMS) {
    const end = Math.max(...out) + 0.4;
    for (const s of [-1, 1])
      parts.push(
        beam(v(0, y + 2.4, 0), v(s * end, y, 0), 0.2, steel),
        beam(v(0, y, -0.8), v(s * end, y, 0), 0.2, steel),
        beam(v(0, y, 0.8), v(s * end, y, 0), 0.2, steel),
        ...out.map((x) => beam(v(s * x, y, 0), v(s * x, y - 2.6, 0), 0.16, 0x5b4038)),
      );
  }
  return parts;
}

/** The same way some metres to the left of it. */
function beside(points: readonly Point[], off: number): Point[] {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)]!;
    const b = points[Math.min(points.length - 1, i + 1)]!;
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    return { x: p.x + ((b.z - a.z) / long) * off, z: p.z - ((b.x - a.x) / long) * off };
  });
}

/** Cuts a way into equal pieces between its bends and visits each with its two ends. */
function pace(
  points: readonly Point[],
  step: number,
  visit: (a: Point, b: Point, k: number) => void,
): void {
  let k = 0;
  points.slice(1).forEach((b, i) => {
    const a = points[i]!;
    const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / step));
    const at = (t: number): Point => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    for (let j = 0; j < n; j++) visit(at(j / n), at((j + 1) / n), k++);
  });
}

/** Everything that stands in rows on a map; `square` is the side of the squares of land (m). */
export function rowsOf(land: Land, square: number): Row[] {
  const lines = linesOf(land.spec);
  if (!lines) return [];
  const sorted = (long: number, each: (put: (a: Point, b: Point) => void) => void) => {
    const lists = new Map<string, number[]>();
    let most = 0;
    each((a, b) => {
      if (Math.abs(a.x) > land.halfWidth - square || Math.abs(a.z) > land.halfDepth - square)
        return;
      if (land.coverAt(a.x, a.z) === COVER.water) return;
      const y = land.height(a.x, a.z);
      const flat = Math.hypot(b.x - a.x, b.z - a.z);
      const x = new THREE.Vector3((b.z - a.z) / flat, 0, (a.x - b.x) / flat);
      // Leaning along the way only, so that everything still stands upright.
      const z = new THREE.Vector3(b.x - a.x, land.height(b.x, b.z) - y, b.z - a.z);
      const m = new THREE.Matrix4().makeBasis(x, Y, z.divideScalar(long)).setPosition(a.x, y, a.z);
      const key = `${Math.round(a.x / square)},${Math.round(a.z / square)}`;
      const list = lists.get(key) ?? [];
      lists.set(key, list);
      list.push(...m.elements);
      most++;
    });
    return {
      squares: new Map([...lists].map(([key, list]) => [key, new Float32Array(list)])),
      most: Math.max(most, 1),
    };
  };
  const power = (POWER[land.spec.id] ?? []).map((way) =>
    way.map(([lat, lon]) => toWorld(land.spec, lat, lon)),
  );
  const pylons = (put: (a: Point, b: Point) => void): void => {
    for (const way of power)
      pace(way, SPAN, (a, b) => {
        if (!fieldAt(land, a.x, a.z, 900)) put(a, b);
      });
  };
  return [
    {
      model: mergeGeometries(fence()),
      seen: 1300,
      ...sorted(PANEL, (put) => pace(beside(lines.border, FENCE), PANEL, put)),
    },
    {
      model: mergeGeometries(tower()),
      seen: Infinity,
      ...sorted(1, (put) =>
        pace(beside(lines.border, TOWERS), WATCH, (a, b, k) => {
          const t = 0.2 + 0.6 * hash2(1961, k, 7);
          const at = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
          const long = Math.hypot(b.x - a.x, b.z - a.z);
          put(at, { x: at.x + (b.x - a.x) / long, z: at.z + (b.z - a.z) / long });
        }),
      ),
    },
    { model: mergeGeometries(pylon()), seen: 2000, ...sorted(SPAN, pylons) },
  ];
}

const Y = new THREE.Vector3(0, 1, 0);
