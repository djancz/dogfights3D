import * as THREE from 'three';
import { loftBody, type Station } from '../aircraft/body.ts';
import { beam, box, paint, type Part } from '../land/parts.ts';

/** Ships of the Japanese Navy and what sailed under its guard. */
const GREY = 0x5c6368;
const DARK = 0x42484c;
const STEEL = 0x50575b;
const DECK = 0x6a5c45;

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const hull = (
  stations: readonly Omit<Station, 'roundTop' | 'roundBottom'>[],
): THREE.BufferGeometry =>
  loftBody(
    stations.map((s) => ({ ...s, roundTop: 9, roundBottom: 4 })),
    32,
    20,
  );
const funnel = (r: number, high: number, y: number, z: number, lean = 0): Part =>
  paint(
    new THREE.CylinderGeometry(r, r * 1.12, high, 16).rotateX(lean).translate(0, y + high / 2, z),
    DARK,
  );

/** A gun house with its barrels, turned to look ahead (−1) or astern (1). */
function turret(
  y: number,
  z: number,
  to: 1 | -1,
  size: readonly [number, number, number],
  barrel: number,
  r: number,
): Part[] {
  const [wide, high, long] = size;
  return [
    paint(new THREE.CylinderGeometry(wide * 0.46, wide * 0.5, high, 18).translate(0, y, z), STEEL),
    box(wide, high, long, 0, y + high * 0.85, z + to * long * 0.04, STEEL),
    ...[-0.24, 0.24].map((x) =>
      beam(
        v(x * wide, y + high * 0.95, z + to * long * 0.45),
        v(x * wide, y + high * 0.95 + barrel * 0.12, z + to * (long * 0.45 + barrel)),
        r,
        DARK,
      ),
    ),
  ];
}

/** A cargo liner of 7000 tons with landing craft and crates on its deck. */
export function transport(): Part[] {
  const parts: Part[] = [
    paint(
      hull([
        { z: -70, top: 12.6, bottom: 0, half: 0.4 },
        { z: -58, top: 11.2, bottom: -2, half: 5.4 },
        { z: -36, top: 8.8, bottom: -2, half: 8.8 },
        { z: 30, top: 8.4, bottom: -2, half: 9.1 },
        { z: 56, top: 9.6, bottom: -2, half: 7 },
        { z: 69, top: 10.6, bottom: 1.4, half: 2.6 },
      ]),
      GREY,
    ),
    // Superstructure in the middle, with bridge and boats.
    box(15.4, 5, 25, 0, 11, 4, 0x777b78),
    box(13.6, 3, 19, 0, 15, 3.4, 0x7e827f),
    box(14.6, 2.7, 6, 0, 17.8, -3.6, 0x7e827f),
    box(14.8, 0.9, 6.2, 0, 18, -3.8, 0x23282b),
    funnel(2.3, 9.5, 16.4, 9),
  ];
  for (const x of [-7.4, 7.4])
    for (const z of [2, 9, 15])
      parts.push(
        paint(
          new THREE.CapsuleGeometry(0.8, 4.6, 4, 8).rotateX(Math.PI / 2).translate(x, 14.6, z),
          0x9a9684,
        ),
      );
  // Holds between masts with their derricks; landing craft lie on the hatches.
  for (const [z, turn] of [
    [-45, 1],
    [-25, -1],
    [32, 1],
    [50, -1],
  ] as const) {
    parts.push(
      box(8.6, 1.2, 10.5, 0, 9.4, z, DECK),
      box(3.2, 1.5, 12.5, turn * 3.4, 10.6, z, 0x6d7370),
    );
  }
  for (const z of [-35, 41]) {
    parts.push(
      beam(v(-3.6, 8, z), v(-3.6, 26, z), 0.36, DECK),
      beam(v(3.6, 8, z), v(3.6, 26, z), 0.36, DECK),
    );
    parts.push(beam(v(-3.6, 23, z), v(3.6, 23, z), 0.26, DECK));
    for (const s of [-1, 1])
      for (const x of [-3.6, 3.6])
        parts.push(beam(v(x, 11, z), v(x * 1.2, 19, z + s * 12), 0.2, DECK));
  }
  parts.push(...turret(12.4, -61, -1, [2.4, 1.2, 2.6], 4, 0.14));
  return parts;
}

/** Kagero class: raked bow, two leaning funnels, three twin turrets. */
export function fleetDestroyer(): Part[] {
  return [
    paint(
      hull([
        { z: -60, top: 9.4, bottom: 0.4, half: 0.3 },
        { z: -48, top: 7.8, bottom: -1.6, half: 2.6 },
        { z: -26, top: 6.7, bottom: -2, half: 4.9 },
        { z: -23, top: 4.6, bottom: -2, half: 5 },
        { z: 20, top: 4.1, bottom: -2, half: 5.2 },
        { z: 48, top: 3.8, bottom: -1.6, half: 4 },
        { z: 58.5, top: 3.8, bottom: 0.4, half: 1.9 },
      ]),
      GREY,
    ),
    box(6, 4, 10, 0, 8.4, -27.5, STEEL),
    box(4.8, 2.6, 6.6, 0, 11.6, -28, STEEL),
    box(5, 0.8, 5, 0, 12.4, -29.2, 0x23282b),
    box(3, 1.8, 3.4, 0, 13.8, -27.6, STEEL),
    funnel(1.75, 7.6, 4, -13, 0.12),
    funnel(1.5, 6.8, 4, 1.5, 0.12),
    // Torpedo tubes behind each funnel, the after deckhouse with its guns above each other.
    box(3, 1.7, 8.6, 0, 6.1, -5.8, DARK),
    box(3, 1.7, 8.6, 0, 6.1, 10.4, DARK),
    box(4.6, 2.8, 17, 0, 5.4, 26, STEEL),
    ...turret(8.6, -42, -1, [4.2, 2, 5], 5.2, 0.17),
    ...turret(7.7, 32, 1, [4.2, 2, 5], 5.2, 0.17),
    ...turret(5, 43.5, 1, [4.2, 2, 5], 5.2, 0.17),
    beam(v(0, 12, -24), v(0, 29, -22), 0.26, STEEL),
    beam(v(-3.4, 21, -22.8), v(3.4, 21, -22.8), 0.12, STEEL),
    beam(v(0, 7, 18), v(0, 19, 19), 0.2, STEEL),
  ];
}

/** Kongo class after its rebuilding: four twin turrets and a bridge like a pagoda. */
export function battleship(): Part[] {
  const parts: Part[] = [
    paint(
      hull([
        { z: -112, top: 13.6, bottom: 0, half: 0.5 },
        { z: -92, top: 11.6, bottom: -2, half: 7 },
        { z: -58, top: 10, bottom: -2, half: 13.4 },
        { z: -10, top: 9.2, bottom: -2, half: 15.4 },
        { z: 42, top: 8.8, bottom: -2, half: 14.8 },
        { z: 46, top: 6.6, bottom: -2, half: 14.6 },
        { z: 84, top: 6, bottom: -2, half: 9.4 },
        { z: 110, top: 5.8, bottom: 0.6, half: 3.2 },
      ]),
      GREY,
    ),
    ...turret(11.4, -70, -1, [11, 3.4, 13], 15, 0.55),
    ...turret(14.6, -52, -1, [11, 3.4, 13], 15, 0.55),
    ...turret(11, 34, 1, [11, 3.4, 13], 15, 0.55),
    ...turret(8.2, 66, 1, [11, 3.4, 13], 15, 0.55),
    box(17, 4, 66, 0, 11.4, -5, STEEL),
    funnel(3.6, 15, 12.6, -8),
    funnel(3.2, 14, 12.6, 9),
    // After control tower.
    box(8, 9, 9, 0, 17.5, 21, STEEL),
    box(5.4, 7, 6, 0, 25, 21, STEEL),
    beam(v(0, 27, 20), v(0, 46, 21), 0.42, STEEL),
  ];
  // The bridge: one platform upon the other, each a little different.
  const decks = [
    [13, 12],
    [11, 11],
    [12, 9.5],
    [9.5, 10],
    [10.5, 8],
    [8, 8.6],
    [9, 7],
    [6.4, 6.6],
    [7.6, 5.4],
  ] as const;
  decks.forEach(([wide, long], i) => {
    parts.push(box(wide, 2.4, long, 0, 14.6 + i * 2.75, -27 + (i % 2), STEEL));
    parts.push(box(wide + 1, 0.4, long + 1, 0, 15.9 + i * 2.75, -27 + (i % 2), DARK));
  });
  parts.push(beam(v(-5.4, 40.6, -27), v(5.4, 40.6, -27), 0.7, DARK));
  // Guns against aircraft and small ships along both sides.
  for (const s of [-1, 1]) {
    for (const z of [-16, 1, 18]) {
      parts.push(box(3.6, 2.4, 4, s * 11.6, 13.6, z, STEEL));
      parts.push(beam(v(s * 12.6, 14.4, z), v(s * 16.2, 17.4, z), 0.16, DARK));
    }
    for (let i = 0; i < 6; i++)
      parts.push(beam(v(s * 13.8, 6.4, -34 + i * 13), v(s * 18.6, 7, -38 + i * 13), 0.22, DARK));
  }
  return parts;
}
