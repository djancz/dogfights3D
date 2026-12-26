import { TARGETS, type FlightDeck } from '@df3d/aircraft';
import * as THREE from 'three';
import { loftBody, type Station } from '../aircraft/body.ts';
import { beam, box, paint, type Part } from '../land/parts.ts';

/** The carriers of 1942 and the American ships that guarded them. */
const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

const hull = (
  stations: readonly Omit<Station, 'roundTop' | 'roundBottom'>[],
  colour: number,
): Part =>
  paint(
    loftBody(
      stations.map((s) => ({ ...s, roundTop: 9, roundBottom: 4 })),
      36,
      20,
    ),
    colour,
  );

interface DeckPaint {
  /** Two shades of the planks, the lines on them, and the steel around. */
  planks: readonly [number, number];
  lines: number;
  edge: number;
  /** Planks lie across the ship, as on American ones, or along it. */
  across: boolean;
}

/** Flat paint on the deck, a hand above it so that both can be told apart from afar. */
const mark = (
  d: FlightDeck,
  wide: number,
  long: number,
  x: number,
  along: number,
  c: number,
): Part => box(wide, 0.06, long, x, d.y + 0.05, d.z - along, c);

/** The flight deck with planks, lines, lifts and wires, exactly where aircraft roll. */
function deck(d: FlightDeck, p: DeckPaint): Part[] {
  const { y, z, length, width } = d;
  const parts: Part[] = [box(width, 1, length, 0, y - 0.56, z, p.edge)];
  // The planks: strips that take turns in shade, so that the speed over the deck can be seen.
  if (p.across) {
    const n = Math.round(length / 7.4);
    for (let i = 0; i < n; i++) {
      const long = length / n;
      const at = z - length / 2 + (i + 0.5) * long;
      parts.push(
        box(width - 0.8, 0.12, long, 0, y - 0.06, at, p.planks[(i * 7) % 3 === 0 ? 1 : 0]!),
      );
    }
  } else {
    const n = 9;
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 8; k++) {
        const wide = (width - 0.8) / n;
        const long = length / 8;
        const x = (i - (n - 1) / 2) * wide;
        const shade = p.planks[(i * 5 + k * 3) % 4 === 0 ? 1 : 0]!;
        parts.push(box(wide, 0.12, long, x, y - 0.06, z - length / 2 + (k + 0.5) * long, shade));
      }
  }
  for (const w of d.wires) {
    const along = w - length / 2;
    parts.push(
      beam(
        v(-width / 2 + 1, y + 0.1, z - along),
        v(width / 2 - 1, y + 0.1, z - along),
        0.05,
        0x17191a,
      ),
    );
  }
  return parts;
}

/** A gun behind its shield, on a platform beside the deck. */
function sponson(
  x: number,
  y: number,
  z: number,
  long: number,
  barrels: number,
  c: number,
): Part[] {
  const s = Math.sign(x);
  const parts = [
    box(4.4, 0.5, long, x, y - 1.2, z, c),
    box(0.25, 1.3, long, x + s * 2.1, y - 0.5, z, c),
  ];
  for (let i = 0; i < barrels; i++) {
    const at = z + ((i + 0.5) / barrels - 0.5) * (long - 2);
    parts.push(box(1.2, 1, 1.4, x, y - 0.4, at, 0x3a4044));
    parts.push(beam(v(x, y, at), v(x + s * 2.7, y + 2, at), 0.12, 0x2b3033));
  }
  return parts;
}

/** Yorktown class in dark blue-grey, the deck stained blue, a tall island around the funnel. */
export function enterprise(): Part[] {
  const d = TARGETS.enterprise.deck!;
  const grey = 0x4a5761;
  const dark = 0x38434b;
  const { island: i } = d;
  const mid = d.z - i.along;
  const parts: Part[] = [
    hull(
      [
        { z: -121, top: 12.4, bottom: 0.5, half: 0.6 },
        { z: -104, top: 10.6, bottom: -2, half: 5.4 },
        { z: -72, top: 9.6, bottom: -2, half: 10.4 },
        { z: -20, top: 9.4, bottom: -2, half: 12.7 },
        { z: 48, top: 9.4, bottom: -2, half: 12.5 },
        { z: 92, top: 9.4, bottom: -2, half: 9.4 },
        { z: 114, top: 9.6, bottom: 0.4, half: 6.4 },
        { z: 121, top: 9.4, bottom: 3.4, half: 3.6 },
        { z: 123.4, top: 8.6, bottom: 5.4, half: 1.2 },
      ],
      grey,
    ),
    // The hangar: open sides with roller doors between the frames.
    box(22, 7.4, 196, 0, 13, 2, dark),
    ...deck(d, { planks: [0x3d4850, 0x465159], lines: 0x9aa09c, edge: 0x39444c, across: true }),
  ];
  for (let k = 0; k < 15; k++)
    for (const s of [-1, 1]) parts.push(box(1.5, 7.6, 2.4, s * 11.6, 13, -88 + k * 12.6, grey));
  // Round-down at both ends, and the broken line down the middle.
  for (const end of [-1, 1])
    parts.push(box(d.width - 1.4, 0.7, 5, 0, d.y - 0.85, d.z + end * (d.length / 2 + 0.6), dark));
  for (let k = 1; k < 14; k++) parts.push(mark(d, 0.35, 8.5, 0, -108 + k * 15.4, 0x98a09f));
  for (const s of [-1, 1]) parts.push(mark(d, 0.3, 236, s * 11.2, 0, 0x79828a));
  // Three lifts.
  for (const along of [78, 8, -66]) parts.push(...outline(d, 14.6, 13.4, along, 0x232a2f));
  // The number of the ship at both ends, to be read by whoever comes in to land.
  parts.push(...six(d, 105, -1), ...six(d, -108, 1));

  // The island: bridge, funnel and the tripod with its radar.
  const x = i.across;
  parts.push(
    box(i.wide * 2, 5.4, i.long * 2, x, d.y + 2.7, mid, grey),
    box(5.4, 3, 13, x, d.y + 6.8, mid - 13, grey),
    box(6.6, 2.6, 9, x - 0.4, d.y + 9.6, mid - 14, grey),
    box(6.8, 0.9, 9.2, x - 0.4, d.y + 9.9, mid - 14.1, 0x1b2125),
    box(5.4, 11.4, 23, x, d.y + 10.4, mid + 5, dark),
    box(5.6, 1, 23.4, x, d.y + 16.4, mid + 5, 0x262d31),
  );
  for (const k of [-1, 0, 1])
    parts.push(
      paint(
        new THREE.CylinderGeometry(1.9, 2, 1.6, 14).translate(x, d.y + 17, mid + 5 + k * 6.6),
        0x15181a,
      ),
    );
  const top = v(x, d.y + 25, mid - 11.5);
  parts.push(
    beam(v(x, d.y + 10, mid - 13), top, 0.4, grey),
    beam(v(x - 2.4, d.y + 8, mid - 7.5), top, 0.26, grey),
    beam(v(x + 2.4, d.y + 8, mid - 7.5), top, 0.26, grey),
    box(4.6, 1.5, 4.6, x, d.y + 20, mid - 12, grey),
    beam(top, v(x, d.y + 31, mid - 11.5), 0.18, grey),
    // The mattress of the air search radar.
    box(4.6, 4, 0.2, x, d.y + 28, mid - 11.8, 0x4d5a62),
  );
  parts.push(crane(x - 0.4, d.y, mid + 33, 0x59666f));
  for (const [sx, z, long, n] of [
    [15, -88, 13, 2],
    [-15, -88, 13, 2],
    [15, 88, 13, 2],
    [-15, 88, 13, 2],
    [-14.8, -44, 22, 5],
    [-14.8, 0, 22, 5],
    [-14.8, 42, 22, 5],
    [14.8, 50, 20, 4],
    [14.8, -52, 14, 3],
  ] as const)
    parts.push(...sponson(sx, d.y - 1.4, z, long, n, grey));
  return parts;
}

/** Shokaku class: a planked deck with white lines, a small bridge, two funnels bent down over the sea. */
export function shokaku(): Part[] {
  const d = TARGETS.shokaku.deck!;
  const grey = 0x575d60;
  const dark = 0x41474a;
  const white = 0xd6d2c4;
  const { island: i } = d;
  const mid = d.z - i.along;
  const parts: Part[] = [
    hull(
      [
        { z: -128, top: 12.6, bottom: 1.5, half: 0.6 },
        { z: -110, top: 10.6, bottom: -1.6, half: 4.8 },
        { z: -76, top: 9, bottom: -2, half: 9.8 },
        { z: -20, top: 8.4, bottom: -2, half: 13 },
        { z: 46, top: 8.4, bottom: -2, half: 12.8 },
        { z: 96, top: 8, bottom: -2, half: 8.8 },
        { z: 126, top: 7.6, bottom: 1.5, half: 3.4 },
      ],
      grey,
    ),
    box(23, 6.6, 190, 0, 11.4, 6, dark),
    ...deck(d, { planks: [0x857253, 0x7c6a4c], lines: white, edge: 0x4c5254, across: false }),
  ];
  // Pillars under both ends of the deck.
  for (const [z, high] of [
    [-104, 11],
    [-92, 10],
    [112, 8.2],
    [122, 8.2],
  ] as const)
    for (const s of [-1, 1])
      parts.push(beam(v(s * 6.4, high - 1.5, z), v(s * 8.4, d.y - 0.8, z), 0.5, grey));
  for (let k = 0; k < 17; k++)
    for (const s of [-1, 1]) parts.push(box(1.2, 6.8, 1.4, s * 11.9, 11.4, -86 + k * 11.4, grey));
  // Broken lines along the deck, red and white bars where it begins.
  for (const x of [-8.6, 0, 8.6])
    for (let k = 0; k < 14; k++) parts.push(mark(d, 0.4, 9.5, x, -92 + k * 15.2, white));
  for (let k = 0; k < 8; k++)
    parts.push(
      mark(d, d.width / 8 - 0.05, 7, (k - 3.5) * (d.width / 8), -116.5, k % 2 ? white : 0x9d2b22),
    );
  // Vapour from a pipe at the bow showed the wind on white lines that spread from it.
  for (const a of [-0.36, -0.18, 0, 0.18, 0.36])
    parts.push(
      paint(
        new THREE.BoxGeometry(0.3, 0.06, 22)
          .translate(0, 0, 11)
          .rotateY(a)
          .translate(0, d.y + 0.05, d.z - 117),
        white,
      ),
    );
  for (const along of [70, -4, -72]) parts.push(...outline(d, 13, 13, along, 0x3a3227));

  const x = i.across;
  parts.push(
    box(i.wide * 2, 4.6, i.long * 2, x, d.y + 2.3, mid, grey),
    box(5.4, 3, 12, x, d.y + 6.1, mid - 1.5, grey),
    box(5.6, 0.8, 9, x, d.y + 7.1, mid - 2.6, 0x202629),
    box(4.4, 2.4, 7, x, d.y + 8.8, mid - 1, grey),
    box(3, 1.4, 3, x, d.y + 10.7, mid - 1.6, dark),
    beam(v(x + 0.6, d.y + 8, mid + 5.4), v(x + 0.6, d.y + 23, mid + 6.6), 0.24, grey),
    beam(v(x - 1.9, d.y + 17, mid + 6), v(x + 3.1, d.y + 17, mid + 6), 0.12, grey),
  );
  // The funnels leave the side of the ship below the deck and point down and aft.
  for (const z of [-12, 4]) {
    const pipe = new THREE.CylinderGeometry(1.9, 2.4, 9.5, 14)
      .rotateZ(-1.95)
      .rotateY(-0.25)
      .translate(17.6, d.y - 3.4, z);
    parts.push(paint(pipe, dark));
  }
  // Masts for the wireless, folded down beside the deck while aircraft fly.
  for (const [s, z] of [
    [1, 34],
    [1, 62],
    [-1, 20],
    [-1, 66],
  ] as const)
    parts.push(beam(v(s * 15, d.y - 1.6, z), v(s * 33, d.y - 0.6, z + 3), 0.32, dark));
  for (const [sx, z, long, n] of [
    [16, -70, 14, 2],
    [-16, -70, 14, 2],
    [16, 76, 14, 2],
    [-16, 76, 14, 2],
    [-15.6, -40, 18, 4],
    [-15.6, 6, 14, 3],
    [-15.6, 48, 18, 4],
    [15.6, 43, 30, 6],
    [15.6, -20, 9, 2],
  ] as const)
    parts.push(...sponson(sx, d.y - 1.8, z, long, n, grey));
  return parts;
}

/** The edge of a lift. */
function outline(d: FlightDeck, wide: number, long: number, along: number, c: number): Part[] {
  return [
    mark(d, wide, 0.22, 0, along - long / 2, c),
    mark(d, wide, 0.22, 0, along + long / 2, c),
    mark(d, 0.22, long, -wide / 2, along, c),
    mark(d, 0.22, long, wide / 2, along, c),
  ];
}

/** A large six made of strokes; `up` = its top looks towards the bow. */
function six(d: FlightDeck, along: number, up: 1 | -1): Part[] {
  const c = 0x98a09f;
  const h = 11;
  const w = 6;
  return [
    mark(d, 1.1, h, (-up * w) / 2, along, c),
    mark(d, w, 1.1, 0, along + (up * h) / 2, c),
    mark(d, w, 1.1, 0, along, c),
    mark(d, w, 1.1, 0, along - (up * h) / 2, c),
    mark(d, 1.1, h / 2, (up * w) / 2, along - (up * h) / 4, c),
  ];
}

const crane = (x: number, y: number, z: number, c: number): Part =>
  beam(v(x, y, z), v(x, y + 7.5, z + 9), 0.35, c);

const NAVY = 0x55626b;
const NAVY_DARK = 0x3f4a52;

/** A twin or a single mount with barrels a little raised. */
function mount(y: number, z: number, to: 1 | -1, barrels: 1 | 2, size = 1): Part[] {
  const wide = (barrels === 2 ? 4.4 : 3.2) * size;
  return [
    box(wide, 2.5, 4.4, 0, y + 1.2, z, NAVY),
    ...(barrels === 2 ? [-0.8, 0.8] : [0]).map((x) =>
      beam(v(x, y + 1.5, z + to * 2), v(x, y + 2.6, z + to * 7), 0.15, NAVY_DARK),
    ),
  ];
}

const funnel = (r: number, high: number, y: number, z: number): Part =>
  paint(new THREE.CylinderGeometry(r * 0.94, r, high, 18).translate(0, y + high / 2, z), NAVY_DARK);

/** Atlanta class: six twin mounts in line, one above the other, and two more beside the after ones. */
export function lightCruiser(): Part[] {
  const parts: Part[] = [
    hull(
      [
        { z: -82, top: 10.6, bottom: 0.4, half: 0.4 },
        { z: -66, top: 9, bottom: -2, half: 3.6 },
        { z: -34, top: 7.6, bottom: -2, half: 7.4 },
        { z: 10, top: 6.8, bottom: -2, half: 8 },
        { z: 50, top: 6, bottom: -2, half: 6.8 },
        { z: 81, top: 6, bottom: 0.8, half: 3 },
      ],
      NAVY,
    ),
    box(9.4, 3.2, 60, 0, 8.4, 0, NAVY),
    ...mount(8, -55, -1, 2),
    ...mount(10.6, -46, -1, 2),
    ...mount(13.2, -37, -1, 2),
    ...mount(11, 37, 1, 2),
    ...mount(8.8, 46, 1, 2),
    ...mount(6.2, 55, 1, 2),
    // Bridge, two funnels, and the directors for the guns.
    box(8.4, 5.4, 9, 0, 13, -25, NAVY),
    box(7, 3, 7, 0, 17, -25, NAVY),
    box(7.2, 0.8, 7.2, 0, 17.8, -25.2, 0x1d2428),
    box(4, 2.2, 3.6, 0, 20.4, -24, NAVY),
    box(5.4, 5, 8, 0, 12.5, 24, NAVY),
    box(4, 2.2, 3.6, 0, 16.2, 24, NAVY),
    funnel(2.6, 12, 9.6, -10),
    funnel(2.5, 11, 9.6, 8),
    beam(v(0, 12, -18), v(0, 34, -17), 0.3, NAVY),
    beam(v(-4, 27, -17.4), v(4, 27, -17.4), 0.14, NAVY),
    box(3.2, 3, 0.3, 0, 33, -17, 0x66737b),
    beam(v(0, 12, 15), v(0, 27, 16), 0.24, NAVY),
  ];
  for (const s of [-1, 1]) {
    for (const z of [-14, 2, 14]) {
      parts.push(box(2.6, 1.2, 3, s * 5.4, 11, z, NAVY_DARK));
      parts.push(beam(v(s * 5.6, 11.6, z), v(s * 7.8, 13.2, z), 0.12, 0x2b3236));
    }
    parts.push(box(1.7, 1.5, 7.6, s * 5.6, 7.8, 28, NAVY_DARK));
  }
  return parts;
}

/** Sims and Benson classes: a raised forecastle, single mounts with and without a roof. */
export function usDestroyer(): Part[] {
  const parts: Part[] = [
    hull(
      [
        { z: -53, top: 8.8, bottom: 0.3, half: 0.3 },
        { z: -42, top: 7.6, bottom: -1.8, half: 2.6 },
        { z: -16, top: 6.8, bottom: -2, half: 5.1 },
        { z: -13, top: 4.4, bottom: -2, half: 5.3 },
        { z: 18, top: 4, bottom: -2, half: 5.3 },
        { z: 42, top: 3.7, bottom: -1.6, half: 4.2 },
        { z: 52, top: 3.7, bottom: 0.4, half: 2.4 },
      ],
      NAVY,
    ),
    ...mount(6.8, -37, -1, 1),
    ...mount(9, -30, -1, 1),
    ...mount(6.4, 27, 1, 1),
    ...mount(3.8, 39, 1, 1),
    box(6, 3.4, 11, 0, 8.4, -21, NAVY),
    box(5.4, 2.8, 7, 0, 11.4, -21, NAVY),
    box(5.6, 0.7, 7.2, 0, 11.9, -21.2, 0x1d2428),
    box(3.2, 2, 3, 0, 14, -19.5, NAVY),
    funnel(1.7, 8, 4, -8),
    funnel(1.6, 7.4, 4, 4),
    box(4.4, 2.6, 16, 0, 5.2, 21, NAVY),
    box(3, 1.6, 8.4, 0, 5.6, -1.6, NAVY_DARK),
    box(3, 1.6, 8.4, 0, 5.6, 11, NAVY_DARK),
    beam(v(0, 10, -15), v(0, 28, -14), 0.24, NAVY),
    beam(v(-3, 21, -14.4), v(3, 21, -14.4), 0.12, NAVY),
  ];
  return parts;
}
