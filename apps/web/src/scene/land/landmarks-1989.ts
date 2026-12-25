import { toWorld, type Land } from '@df3d/world';
import * as THREE from 'three';
import { beam, box, paint, type Part } from './parts.ts';

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const RED = 0xa63a2c;
const WHITE = 0xd6d4cb;

const drum = (r0: number, r1: number, y0: number, y1: number, c: number, sides = 14): Part =>
  paint(new THREE.CylinderGeometry(r1, r0, y1 - y0, sides).translate(0, (y0 + y1) / 2, 0), c);

const dome = (r: number, x: number, y: number, z: number, c = 0xdcdbd4): Part =>
  paint(new THREE.SphereGeometry(r, 16, 10).translate(x, y, z), c);

/** Puts parts on the land, each group level at the height of its own place. */
type Put = (parts: Part[], east: number, south: number, turn?: number) => void;

/** The transmitter of the Brocken: a tube on three legs with cabins and a striped top. */
function transmitter(): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.5;
    parts.push(beam(v(Math.cos(a) * 14, -2, Math.sin(a) * 14), v(0, 47, 0), 1.3, WHITE));
  }
  parts.push(
    drum(2.1, 2.1, -1, 70, WHITE),
    drum(5.6, 5.6, 36, 41, 0x9da3a6),
    drum(4.6, 4.6, 52, 55.5, 0x9da3a6),
    drum(3.8, 3.8, 66, 70, RED),
  );
  for (let i = 0; i < 6; i++)
    parts.push(
      drum(1.5 - i * 0.12, 1.4 - i * 0.12, 70 + i * 8.8, 78.8 + i * 8.8, i % 2 ? WHITE : RED),
    );
  return parts;
}

/** What stood behind the wall on the top in 1989: transmitters, listening posts, barracks. */
function brocken(put: Put): void {
  put(transmitter(), -48, 66);
  // The old television tower, its upper floors behind a cover for aerials.
  put(
    [
      box(14, 38, 14, 0, 16, 0, 0x8d8a80),
      box(15, 1, 15, 0, 35, 0, 0x5d5b55),
      drum(6.4, 6.4, 35, 42, 0xc9c8c0),
      dome(6.4, 0, 42, 0),
    ],
    12,
    -26,
    0.3,
  );
  // The listening post with its white dome.
  put(
    [
      box(38, 11, 24, 0, 3, 0, 0x9b978a),
      box(39, 0.8, 25, 0, 8.8, 0, 0x57554f),
      dome(9, -6, 12, 0),
      drum(7.6, 7.6, 7, 11, 0xb9b7ae),
    ],
    78,
    26,
    -0.2,
  );
  for (const [x, z, r] of [
    [-104, -36, 5.4],
    [-86, -66, 4.2],
    [118, -46, 4.6],
  ] as const)
    put([drum(r * 0.72, r * 0.72, -3, r * 0.8, 0x8f8d84), dome(r, 0, r * 1.25, 0)], x, z);
  for (const [x, z, long, turn] of [
    [-18, 118, 44, 0.1],
    [44, 104, 36, 0.1],
    [-128, 18, 32, 1.5],
    [38, -88, 40, 0.25],
  ] as const) {
    const roof = new THREE.CylinderGeometry(0, 1, 1, 4, 1).rotateY(Math.PI / 4);
    put(
      [
        box(long, 8, 11, 0, 1.6, 0, 0x8b8372),
        paint(roof.scale(long * 0.74, 3.4, 8.4).translate(0, 7.2, 0), 0x4c443e),
      ],
      x,
      z,
      turn,
    );
  }
  // A wall of concrete slabs all around.
  const corners = 22;
  const corner = (i: number): THREE.Vector3 => {
    const a = (i / corners) * Math.PI * 2;
    return v(Math.cos(a) * 188, 0, Math.sin(a) * (152 + 16 * Math.cos(a * 3)));
  };
  for (let i = 0; i < corners; i++) {
    const a = corner(i);
    const b = corner(i + 1);
    const turn = -Math.atan2(b.z - a.z, b.x - a.x);
    put(
      [box(a.distanceTo(b) + 0.4, 9, 0.4, 0, -0.9, 0, 0xa5a39a)],
      (a.x + b.x) / 2,
      (a.z + b.z) / 2,
      turn,
    );
  }
}

/** A tall mast held by ropes, striped for aircraft. */
function ropedMast(height: number): Part[] {
  const parts: Part[] = [];
  const bands = 9;
  for (let i = 0; i < bands; i++)
    parts.push(
      drum(1.05, 1.05, (i * height) / bands, ((i + 1) * height) / bands, i % 2 ? WHITE : RED, 6),
    );
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    for (const h of [0.45, 0.88])
      parts.push(
        beam(
          v(0, height * h, 0),
          v(Math.cos(a) * height * 0.42, -4, Math.sin(a) * height * 0.42),
          0.07,
          0x6a6e70,
        ),
      );
  }
  return parts;
}

/** The waist of a cooling tower, open at the top. */
function coolingTower(height: number): Part[] {
  const r = height * 0.4;
  const profile = [
    [1, 0.06],
    [0.9, 0.2],
    [0.77, 0.42],
    [0.67, 0.66],
    [0.655, 0.8],
    [0.7, 1],
    [0.68, 1],
    [0.63, 0.8],
    [0.64, 0.66],
    [0.6, 0.5],
  ].map(([x, y]) => new THREE.Vector2(x! * r, y! * height));
  const shell = new THREE.LatheGeometry(profile, 30);
  const parts = [paint(shell, 0xa9a79e), drum(r * 0.98, r * 0.98, -4, 2, 0x5b6468, 24)];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    parts.push(
      beam(
        v(Math.cos(a) * r * 1.03, -2, Math.sin(a) * r * 1.03),
        v(Math.cos(a + 0.16) * r, height * 0.065, Math.sin(a + 0.16) * r),
        0.5,
        0x8b8980,
      ),
    );
  }
  return parts;
}

/** A power station that burns lignite, with the highest chimney far and wide. */
function powerStation(put: Put, chimney: number, towers: number): void {
  const stack = Array.from({ length: 6 }, (_, i) =>
    drum(
      11 - i * 0.95,
      10.05 - i * 0.95,
      (i * chimney) / 6 - (i === 0 ? 4 : 0),
      ((i + 1) * chimney) / 6,
      i === 5 ? RED : 0xa3a198,
      18,
    ),
  );
  put(stack, 0, 0);
  put(
    [
      box(58, 82, 52, 0, 38, 0, 0x8b9196),
      box(59, 2, 53, 0, 78, 0, 0x5d6266),
      box(96, 34, 40, -70, 14, 0, 0x9a9b98),
      box(44, 46, 34, 46, 20, 2, 0x7d8387),
      beam(v(-120, 6, 60), v(-26, 62, 10), 3, 0x70685c),
    ],
    -96,
    20,
  );
  for (let i = 0; i < towers; i++) put(coolingTower(108), 40 + i * 118, 150);
}

/** Buildings that told a pilot over the Harz where he was; sizes are rounded or guessed. */
export function landmarks1989(land: Land): Part[] {
  const out: Part[] = [];
  const at = (latitude: number, longitude: number): Put => {
    const middle = toWorld(land.spec, latitude, longitude);
    return (parts, east, south, turn = 0) => {
      const x = middle.x + east;
      const z = middle.z + south;
      for (const g of parts) out.push(g.rotateY(turn).translate(x, land.height(x, z), z));
    };
  };
  if (land.spec.id !== 'harz') return out;
  const top = land.spec.places.find((p) => p.name === 'Brocken');
  if (top) brocken(at(top.latitude, top.longitude));
  // Torfhaus, across the border.
  at(51.8015, 10.532)(ropedMast(240), 0, 0);
  // Buschhaus in the west, Harbke in the east.
  powerStation(at(52.1716, 10.9772), 300, 1);
  powerStation(at(52.187, 11.132), 150, 2);
  return out;
}
