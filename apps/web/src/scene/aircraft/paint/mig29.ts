import { createRng } from '@df3d/shared';
import { stationAt } from '../body.ts';
import { SHAPES } from '../shapes.ts';
import {
  door,
  finLines,
  finPart,
  hoops,
  lines,
  posts,
  rect,
  wear,
  wingLines,
} from './jet-lines.ts';
import { guide, type Point } from './marks.ts';
import { camouflage, type Drawing, type Extent, type Painter } from './sheet.ts';

/** Longer than wide: the side views need the length across the sheet as well. */
const EXTENT: Extent = { width: 17.4, length: 17.4, front: -9.7, top: 3.2, height: 4.9 };

/** Large fields of grey-green over a light grey, pale grey-blue below. */
const GREEN = '#667264';
const GREY = '#98a29b';
const BELLY = '#9fb0b9';
const RADOME = '#b4bab6';
const METAL = '#6f6a62';
const BLUE = '#2b4a86';
const WHITE = '#d8dbd6';

const shape = SHAPES.mig29;
const w = guide(shape.wing);
const rng = createRng(29);
const random = (): number => rng.next();

const isGreen = (x: number, z: number): boolean =>
  Math.sin(z * 0.72 + x * 0.5 + 1.1 * Math.sin(x * 0.62 + 0.4) + 0.5) +
    0.55 * Math.sin(x * 0.8 - z * 0.5 + 2.2) >
  0.12;

function above(d: Drawing): void {
  camouflage(d, [-6.1, -9.7], [6.1, 7.7], (x, z) => (isGreen(x, z) ? GREEN : GREY));
  d.fill(rect(-1, 1, -10, -7.3), RADOME);
  wear(d, 300, [-5.4, -7], [5.4, 6.8], random, 0.13);
  wingLines(d, shape, 0.31, false);
  hoops(d, 0.5, [-7.3, -6.95, -6.4, -3.25, -2.35, -1.6]);
  hoops(d, 1.62, [-1.33, -0.2, 0.9, 1.7, 3.2, 4.1], 0.6);
  for (const s of [1, -1]) {
    lines(d, [
      [s * 0.55, -3.2, s * 0.62, 5],
      [s * 1.62, -1.3, s * 1.62, 2.7],
      [s * 0.5, -4.6, s * 0.5, -3.2],
      [s * 1.36, 1.7, s * 1.36, 4.6],
    ]);
    // Frames around the upper intakes in the edges.
    door(d, rect(s * 0.5, s * 1.04, -3.2, -2.02), 1.2);
    door(d, rect(s * 0.62, s * 1.08, -1.9, -1.35));
    door(d, rect(s * 0.75, s * 1.05, 2.4, 3));
    door(d, rect(s * 0.66, s * 0.86, 0.95, 1.4));
    door(d, rect(s * 1.12, s * 1.5, -0.9, -0.3));
    door(d, rect(s * 0.68, s * 1.02, 3.4, 4));
    d.streak([s * 0.86, 3.9], [s * 0.86, 4.9], 0.45, '30,27,24', 0.9);
    d.streak([s * 0.78, -2], [s * 0.8, -0.2], 0.25, '30,29,26', 0.5);
    d.seam(w.across(s, 0.655, 0.72, 1), 1);
    d.chips([s * 1.1, -2.6], [0.4, 1.4], 50, random);
  }
  // Scorched plates around the engines.
  for (const s of [1, -1]) d.fill(rect(s * 0.4, s * 1.36, 4.45, 4.9), 'rgba(112,106,98,0.8)');
  door(d, rect(-0.2, 0.2, -0.95, -0.42));
  d.streak([-0.72, -4.4], [-0.95, -2.6], 0.16, '18,17,16', 1);
  // Dark deck under the hood, and the matt field ahead of it.
  d.fill(rect(-0.46, 0.46, -6.1, -3.72), '#26302f');
  d.fill(rect(-0.2, 0.2, -6.9, -6.15), 'rgba(52,58,54,0.7)');
}

function below(d: Drawing): void {
  d.fill(rect(-7, 7, -10, 8), BELLY);
  d.fill(rect(-1, 1, -10, -7.3), RADOME);
  wear(d, 260, [-5.4, -7], [5.4, 6.8], random, 0.12);
  wingLines(d, shape, 0.31, true);
  hoops(d, 0.5, [-7.3, -6.9, -5.9, -4.6, -3.3]);
  for (const s of [1, -1]) {
    for (const z of [-1.4, -0.2, 1.1, 2.4, 3.6, 4.35]) lines(d, [[s * 0.4, z, s * 1.4, z]]);
    lines(d, [
      [s * 0.5, -1.4, s * 0.5, 4.3],
      [s * 1.25, -1.4, s * 1.25, 4.3],
    ]);
    door(d, rect(s * 0.6, s * 1.15, -0.1, 0.9), 1);
    door(d, rect(s * 0.6, s * 1.15, 1.25, 2.25), 1);
    door(d, rect(s * 0.7, s * 1.05, 2.6, 3.4));
    d.fill(rect(s * 0.3, s * 1.42, 4.38, 4.95), METAL);
    d.streak([s * 0.86, 0], [s * 0.88, 3.8], 0.3, '32,27,20', 0.8);
    d.streak([s * 0.86, 3.6], [s * 0.86, 4.9], 0.45, '26,24,22', 0.9);
  }
  d.streak([0, -1.8], [0, 1.6], 0.2, '30,26,20', 0.6);
}

function side(d: Drawing, right: boolean): void {
  const s = right ? 1 : -1;
  const border = (z: number): number => {
    if (z > -3.5) return -0.12;
    const b = stationAt(shape.fuselage, Math.max(z, -9));
    return b.bottom + 0.36 * (b.top - b.bottom);
  };
  camouflage(d, [-9.7, -1.7], [7.7, 3.2], (z, y) =>
    y < border(z)
      ? BELLY
      : isGreen(s * (0.5 + Math.max(0, y - 0.6) * 0.5), z - y * 0.4)
        ? GREEN
        : GREY,
  );
  d.fill(rect(-10, -7.3, -1, 1), RADOME);
  wear(d, 240, [-7, -1], [6, 1.2], random, 0.13);
  posts(d, -0.45, 1.3, [-7.3, -6.95, -5.95, -4.95, -4.35, -3.3]);
  posts(d, -1, 0, [-2, -1.1, -0.2, 1.1, 2.4, 3.6, 4.35]);
  lines(d, [
    [-5.95, 0.32, -3.4, 0.56],
    [-2, -0.42, 4.3, -0.32],
    [-1.1, -0.72, 3.6, -0.56],
    [-3.3, 1, -1, 0.82],
  ]);
  door(d, rect(-6.65, -6.35, 0.22, 0.52));
  door(d, rect(-6.25, -6.02, 0.24, 0.46));
  door(d, rect(-5.7, -5.2, 0, 0.26));
  door(d, rect(-1.55, -1.2, -0.42, -0.2));
  door(d, rect(0, 0.95, -0.7, -0.45));
  door(d, rect(1.4, 2.2, -0.68, -0.44));
  d.disc([2.85, -0.45], 0.09, 'rgba(30,32,30,0.5)');
  finLines(d, shape, 0.92);
  // Plates of plastic over the aerials at the tips and along the leading edge.
  d.fill(finPart(d, shape, 0.92, 1.02, -0.02, 1.02), '#7d877f');
  d.fill(finPart(d, shape, 0.32, 0.92, -0.02, 0.05), '#7d877f');
  lines(d, [
    [4.95, 0.55, 5.05, 0.1],
    [3.2, 0.95, 5.4, 0.9],
  ]);
  for (const [x, y, h] of [[-1.35, -0.5, 0.52]] as const) {
    for (const [dx, dy] of [
      [-0.02, 0],
      [0.02, 0],
      [0, 0.02],
      [0, -0.02],
    ] as const)
      d.text('28', [x + dx, y + dy], h, WHITE, 0.8);
    d.text('28', [x, y], h, BLUE, 0.8);
  }
  d.fill(rect(4.4, 4.95, -1, 0.4), METAL);
  d.streak([3.4, -0.2], [4.9, -0.2], 0.4, '26,24,22', 0.8);
  d.streak([-3.4, -0.45], [-1.9, -0.6], 0.3, '30,27,24', 0.4);
  if (!right) {
    d.fill(rect(-4.95, -3.9, 0.12, 0.4), 'rgba(92,90,84,0.85)');
    d.streak([-4.5, 0.26], [-2.9, 0.4], 0.14, '18,17,16', 1);
    for (let i = 0; i < 4; i++) d.fill(rect(-4.8 + i * 0.1, -4.74 + i * 0.1, 0.2, 0.32), '#2a2c2a');
  }
  const lip: Point[] = [
    [-3.52, -0.04],
    [-3.4, -0.04],
    [-2.24, -0.8],
    [-2.36, -0.82],
  ];
  d.fill(lip, 'rgba(70,74,72,0.7)');
  d.chips([-5, 0.8], [1, 0.1], 50, random);
}

const paint: Painter = (view, d) => {
  if (view === 'above') above(d);
  else if (view === 'below') below(d);
  else side(d, view === 'right');
};

export const MIG29_PAINT = { extent: EXTENT, painter: paint };
