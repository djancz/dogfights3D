import { hash2 } from '@df3d/shared';
import { COVER, type Land } from '@df3d/world';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { linesOf } from './lines.ts';
import { anyhow, even, grove, house, paint, tree, type Plant } from './plants.ts';

/** A few spruces close together, each one two cones; nobody sees a trunk from the air. */
function spruces(): THREE.BufferGeometry {
  const greens = [0x33452f, 0x3a4d35, 0x2b3b29, 0x42563a];
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4;
    const d = 3.5 * Math.sqrt(i);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const high = 15 + 8 * hash2(11, i, 1);
    const wide = 2.5 + 1.1 * hash2(11, i, 2);
    const c = greens[i % 4]!;
    const cone = (r: number, h: number, y: number, sides: number): THREE.BufferGeometry =>
      new THREE.ConeGeometry(r, h, sides, 1, true).rotateY(i).translate(x, y + h / 2, z);
    parts.push(paint(cone(wide, high * 0.72, 0.6, 6), c));
    parts.push(paint(cone(wide * 0.62, high * 0.56, high * 0.44, 5), c));
  }
  return mergeGeometries(parts);
}

/** Mixed wood, darker than a hedge in summer, so that it goes over into the painted wood behind it. */
function mixedWood(): THREE.BufferGeometry {
  const g = grove();
  const c = g.getAttribute('color');
  for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 0.74, c.getY(i) * 0.7, c.getZ(i) * 0.8);
  return g;
}

/** A block of flats with five floors, or a longer one when it is stretched. */
function flats(): THREE.BufferGeometry {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) =>
    paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
  const parts = [
    box(48, 15.4, 11.5, 0, 7.2, 0, 0xd8ccb2),
    box(48.6, 0.7, 12.1, 0, 15.1, 0, 0x8f8d87),
  ];
  for (let i = 0; i < 5; i++)
    parts.push(box(47, 1.1, 11.8, 0, 2.6 + i * 2.85, 0, i % 2 ? 0x7d8487 : 0x888e90));
  for (const x of [-16, 0, 16]) parts.push(box(2.6, 15.6, 12.2, x, 7.6, 0, 0xe0d6bf));
  return mergeGeometries(parts);
}

/** Halls of a works, with roof lights and a yard. */
function works(): THREE.BufferGeometry {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) =>
    paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
  const parts = [
    box(62, 9, 34, 0, 4, 0, 0x8d8c86),
    box(63, 0.8, 35, 0, 8.7, 0, 0xa09f99),
    box(16, 11, 12, 38, 5, -8, 0x7c6a5b),
  ];
  for (let i = 0; i < 4; i++) parts.push(box(3, 1, 28, -22 + i * 14, 9.4, 0, 0x5c6a70));
  parts.push(paint(new THREE.CylinderGeometry(0.9, 1.4, 34, 8).translate(39, 16, 8), 0x7a5548));
  return mergeGeometries(parts);
}

/** Above this height spruce takes over, in a mixed belt as the shader paints it. */
const isSpruce = (land: Land, x: number, z: number, r: number): boolean =>
  land.height(x, z) > 235 + 155 * r;

const inEast = (land: Land, x: number, z: number): boolean =>
  (linesOf(land.spec)?.east(x, z) ?? -1) > 0;

const alongStreets = (r: number): number => (Math.floor(r * 4) * Math.PI) / 2 + 0.3;

export const MODERN_PLANTS: readonly Plant[] = [
  {
    model: tree,
    tries: 9,
    stands: (c, k) => (c === COVER.grass && k % 2 === 0) || (c === COVER.crops && k === 4),
    suits: (land, x, z) => land.height(x, z) < 1070,
    turn: anyhow,
    scale: (r) => even(0.8 + 0.6 * r),
  },
  {
    model: mixedWood,
    dense: true,
    tries: 95,
    stands: (c) => c === COVER.trees,
    suits: (land, x, z, r) => !isSpruce(land, x, z, r) && land.height(x, z) < 1050,
    turn: anyhow,
    scale: (r) => even(0.85 + 0.6 * r),
  },
  {
    model: spruces,
    dense: true,
    most: 12_000,
    tries: 150,
    stands: (c) => c === COVER.trees,
    // The highest tops are bare, and the last trees below them small and few.
    suits: (land, x, z, r) => isSpruce(land, x, z, r) && land.height(x, z) < 1015 + 75 * r,
    turn: anyhow,
    scale: (r) => even(0.8 + 0.5 * r),
  },
  {
    model: () => house(),
    tries: 52,
    stands: (c) => c === COVER.town,
    turn: alongStreets,
    scale(r, k) {
      const s = 0.95 + 0.45 * r;
      return [s * (k % 4 === 0 ? 1.8 : 1), s, s];
    },
  },
  {
    model: flats,
    tries: 7,
    stands: (c) => c === COVER.town,
    suits: (land, x, z, r) => r < (inEast(land, x, z) ? 0.6 : 0.25),
    turn: (r) => alongStreets(r * 1.6),
    scale: (r, k) => [k % 2 ? 1 : 1.6, 0.8 + 1.1 * r, 1],
  },
  {
    model: works,
    tries: 3,
    stands: (c, k) => c === COVER.town && k % 3 !== 0,
    suits: (_land, _x, _z, r) => r < 0.55,
    turn: (r) => alongStreets(r * 1.8),
    scale: (r) => even(0.7 + 0.8 * r),
  },
];
