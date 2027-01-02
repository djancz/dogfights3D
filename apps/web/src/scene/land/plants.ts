import { hash2 } from '@df3d/shared';
import { COVER, type Climate, type Land } from '@df3d/world';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { beam } from './parts.ts';

/** Something that stands on the land in great numbers, and where. */
export interface Plant {
  model(): THREE.BufferGeometry;
  /** Places tried in each square. */
  tries: number;
  /** Grows so densely that fewer are enough far away. */
  dense?: boolean;
  /** Most of them that are drawn at once, when there may be more than usual. */
  most?: number;
  /** Whether it stands on this land cover, at the k-th place that is tried. */
  stands(cover: number, k: number): boolean;
  /** Whether it likes the place, which costs more to find out; `r` is random, 0…1. */
  suits?(land: Land, x: number, z: number, r: number): boolean;
  /** Heading and size from a random number 0…1. */
  turn(r: number): number;
  scale(r: number, k: number): [number, number, number];
}

export const paint = (g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry => {
  const flat = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(hex);
  const n = flat.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(a, 3));
  flat.deleteAttribute('uv');
  return flat;
};

/** Rough ball of leaves around the origin. */
function crown(
  r: number,
  x: number,
  y: number,
  z: number,
  hex: number,
  k: number,
  detail = 0,
): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const s =
      0.78 + 0.42 * hash2(k, Math.round(p.getX(i) * 9), Math.round(p.getY(i) * 9 + p.getZ(i) * 31));
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.92, p.getZ(i) * s);
  }
  g.computeVertexNormals();
  return paint(g.translate(x, y, z), hex);
}

export function tree(spring = false): THREE.BufferGeometry {
  return mergeGeometries([
    paint(new THREE.CylinderGeometry(0.28, 0.42, 4, 5).translate(0, 1.6, 0), 0x3a2f22),
    crown(3.6, 0, 6.4, 0, spring ? 0x77873e : 0x4f6a2b, 1, 1),
    crown(2.5, 2.1, 4.9, 1, spring ? 0x657a35 : 0x445c25, 2),
    crown(2.4, -1.8, 5.2, -1.1, spring ? 0x809447 : 0x587431, 3),
  ]);
}

/** A piece of wood: many crowns, no trunks, because nobody sees them from the air. */
export function grove(spring = false): THREE.BufferGeometry {
  const greens = spring
    ? [0x6a8038, 0x738840, 0x596f31, 0x82934b]
    : [0x415824, 0x4f6a2b, 0x394f1f, 0x5b7230];
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const d = 3.6 * Math.sqrt(i);
    parts.push(
      crown(
        3.4 + 1.6 * hash2(5, i, 1),
        Math.cos(a) * d,
        5 + 2.4 * hash2(5, i, 2),
        Math.sin(a) * d,
        greens[i % 4]!,
        i + 9,
      ),
    );
  }
  return mergeGeometries(parts);
}

export function house(): THREE.BufferGeometry {
  const roof = new THREE.CylinderGeometry(0, 1, 1, 4, 1).rotateY(Math.PI / 4);
  roof.scale(6.3, 3.2, 4.6).translate(0, 7, 0);
  return mergeGeometries([
    paint(new THREE.BoxGeometry(8, 5.6, 6).translate(0, 2.7, 0), 0x9a8468),
    paint(roof, 0x6b3626),
    paint(new THREE.BoxGeometry(0.9, 2.4, 0.9).translate(2.4, 7.6, 0), 0x5a3a2c),
  ]);
}

export const anyhow = (r: number): number => r * 6.28;
export const even = (s: number): [number, number, number] => [s, s, s];

const TEMPERATE: readonly Plant[] = [
  {
    model: tree,
    tries: 9,
    stands: (c, k) => c === COVER.grass || (c === COVER.crops && k % 3 === 0),
    turn: anyhow,
    scale: (r) => even(0.75 + 0.6 * r),
  },
  {
    model: grove,
    tries: 60,
    stands: (c) => c === COVER.trees,
    turn: anyhow,
    scale: (r) => even(0.75 + 0.6 * r),
  },
  {
    model: house,
    tries: 26,
    stands: (c) => c === COVER.town,
    // Houses stand along streets.
    turn: (r) => (Math.floor(r * 4) * Math.PI) / 2 + 0.3,
    scale(r, k) {
      const s = 0.85 + 0.5 * r;
      return [s * (k % 4 === 0 ? 1.9 : 1), s, s];
    },
  },
];

/** A coconut palm: a bent trunk, and fronds that arch down all around. */
function palm(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  let x = 0;
  for (let i = 0; i < 2; i++) {
    const lean = 0.06 + i * 0.09;
    const g = new THREE.CylinderGeometry(0.17 - i * 0.03, 0.2 - i * 0.03, 7.4, 3, 1, true);
    parts.push(paint(g.rotateZ(-lean).translate(x + lean * 3.6, 3.4 + i * 7.1, 0), 0x6a5c46));
    x += lean * 7.1;
  }
  const top = 14.6;
  for (let i = 0; i < 9; i++) {
    const turn = i * 2.4;
    const droop = 0.25 + 0.75 * hash2(3, i, 1);
    // Two flat pieces, the outer one hanging.
    for (const [from, to, y0, y1, w0, w1] of [
      [0.1, 2.6, 0.15, 1.05 - droop, 0.3, 0.95],
      [2.6, 4.9, 1.05 - droop, -0.5 - droop * 2, 0.95, 0.1],
    ] as const) {
      const g = new THREE.BufferGeometry();
      const v = [from, y0, -w0, from, y0, w0, to, y1, -w1, to, y1, w1];
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.setIndex([0, 1, 2, 2, 1, 3, 2, 1, 0, 3, 1, 2]);
      g.computeVertexNormals();
      // Light comes through from both sides: the normals point up.
      const n = g.getAttribute('normal');
      for (let k = 0; k < n.count; k++) n.setXYZ(k, 0, 1, 0);
      parts.push(paint(g.rotateY(turn).translate(x, top, 0), i % 3 === 0 ? 0x68763a : 0x4c6029));
    }
  }
  return mergeGeometries(parts);
}

/** A few crowns of the forest that stand above the others. */
function giants(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const greens = [0x4a6528, 0x5a742c, 0x3f5824, 0x6b7f38];
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4;
    const d = 6 * Math.sqrt(i);
    const r = 4.6 + 2.6 * hash2(7, i, 1);
    const flat = crown(r, 0, 0, 0, greens[i % 4]!, i + 21).scale(1.15, 0.62, 1.15);
    const high = 5.5 + 5 * hash2(7, i, 2);
    parts.push(flat.translate(Math.cos(a) * d, high, Math.sin(a) * d));
  }
  return mergeGeometries(parts);
}

/** Bushes in the tall grass. */
function bush(): THREE.BufferGeometry {
  return mergeGeometries([
    crown(1.9, 0, 1.2, 0, 0x4c5f27, 41),
    crown(1.4, 1.8, 0.9, 0.7, 0x5b6c2f, 42),
    crown(1.2, -1.3, 0.8, 1.1, 0x43551f, 43),
  ]);
}

const TROPICAL: readonly Plant[] = [
  {
    model: palm,
    dense: true,
    tries: 150,
    // Rows of a plantation, and a few along the beach.
    stands: (c, k) => c === COVER.crops || (c === COVER.bare && k % 6 === 0),
    turn: anyhow,
    scale: (r) => even(0.8 + 0.45 * r),
  },
  {
    model: giants,
    dense: true,
    tries: 46,
    stands: (c) => c === COVER.trees || c === COVER.marsh,
    turn: anyhow,
    scale: (r) => even(0.7 + 0.7 * r),
  },
  {
    model: bush,
    tries: 16,
    stands: (c) => c === COVER.grass,
    turn: anyhow,
    scale: (r) => even(0.7 + 0.8 * r),
  },
];

export const PLANTS: Readonly<Record<Climate, readonly Plant[]>> = {
  temperate: TEMPERATE,
  tropical: TROPICAL,
  // Nothing there grows higher than a hand.
  arctic: [],
};

/** A small stand of broken trunks. Only the tall ones keep a stub of a branch. */
function splinters(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const x = 26 * (hash2(33, i, 1) - 0.5);
    const z = 26 * (hash2(33, i, 2) - 0.5);
    const h = 2.2 + 5.5 * hash2(33, i, 3);
    const r = 0.17 + 0.24 * hash2(33, i, 4);
    const lip = new THREE.CylinderGeometry(r * 0.66, r, h + 1.5, 6, 1, true);
    const at = lip.getAttribute('position');
    for (let k = 0; k <= 6; k++) at.setY(k, at.getY(k) + r * 3.8 * hash2(33, i, (k % 6) + 8));
    lip.computeVertexNormals();
    parts.push(
      paint(lip.rotateZ(i * 0.09 - 0.18).translate(x, h / 2 - 0.5, z), i % 2 ? 0x554937 : 0x675a49),
      paint(
        new THREE.ConeGeometry(r * 0.57, r * 3.7, 5).translate(
          x + (0.18 - i * 0.09) * h * 0.51,
          h + r * 1.2,
          z,
        ),
        0x8e7c61,
      ),
    );
    if (i % 2 === 0)
      parts.push(
        beam(
          new THREE.Vector3(x, h * 0.62, z),
          new THREE.Vector3(x + 1.2, h * 0.77, z - 0.4),
          r * 0.43,
          0x605241,
        ),
      );
  }
  return mergeGeometries(parts);
}

export const SPRING_PLANTS: readonly Plant[] = [
  { ...TEMPERATE[0]!, model: () => tree(true) },
  { ...TEMPERATE[1]!, model: () => grove(true) },
  TEMPERATE[2]!,
  {
    model: splinters,
    tries: 2,
    stands: (c) => c === COVER.waste,
    turn: anyhow,
    scale: (r) => even(0.7 + 0.6 * r),
  },
];
