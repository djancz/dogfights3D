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
import type { Point } from './marks.ts';
import { camouflage, type Drawing, type Extent, type Painter } from './sheet.ts';

/** Longer than wide: the side views need the length across the sheet as well. */
const EXTENT: Extent = { width: 22.8, length: 22.8, front: -13, top: 4.1, height: 6 };

/** Fields of two blue-greys over a pale blue, like haze over the sea. */
const PALE = '#a3bccb';
const BLUE = '#7796ab';
const GREY = '#87989f';
const BELLY = '#a7bfcc';
const RADOME = '#cdd2cf';
const METAL = '#77726a';
const RED = '#a8382e';
const WHITE = '#dfe2dd';

const shape = SHAPES.su27;
const rng = createRng(27);
const random = (): number => rng.next();

function tone(x: number, z: number): string {
  const v =
    Math.sin(z * 0.62 - x * 0.42 + 1.2 * Math.sin(x * 0.45 + 1)) +
    0.6 * Math.sin(x * 0.7 + z * 0.38);
  if (v > 0.62) return BLUE;
  return v < -0.75 ? GREY : PALE;
}

function above(d: Drawing): void {
  camouflage(d, [-7.8, -13], [7.8, 10], tone, 0.03);
  d.fill(rect(-1.2, 1.2, -13, -9.65), RADOME);
  wear(d, 380, [-7, -9.5], [7, 8], random, 0.11);
  wingLines(d, shape, 0.3, false);
  hoops(d, 0.72, [-9.65, -8.9, -5, -4.2]);
  hoops(d, 2.05, [-2.1, -0.9, 0.7, 2.6, 3.1, 4.4], 0.6);
  for (const s of [1, -1]) {
    lines(d, [
      [s * 0.8, -4.6, s * 0.72, 6.8],
      [s * 1.7, -0.9, s * 1.7, 6.6],
      [s * 2.12, -2, s * 2.12, 3.2],
      [s * 0.75, -8.3, s * 0.78, -5],
    ]);
    door(d, rect(s * 0.9, s * 1.55, -2.45, -0.95), 1.1);
    door(d, rect(s * 0.95, s * 1.5, 3.2, 4.3), 1);
    door(d, rect(s * 0.95, s * 1.5, 1, 1.7));
    door(d, rect(s * 1.78, s * 2.05, 0.9, 1.5));
    door(d, rect(s * 0.9, s * 1.2, -5.4, -4.9));
    door(d, rect(s * 0.92, s * 1.4, 4.8, 5.6));
    d.fill(rect(s * 0.6, s * 1.82, 6.3, 6.95), METAL);
    d.streak([s * 1.2, 5.6], [s * 1.2, 6.9], 0.55, '34,30,27', 0.8);
    d.chips([s * 1.4, -3], [0.5, 1.6], 60, random);
  }
  // The large brake on the back.
  door(d, rect(-0.52, 0.52, -4.1, -1.3), 1.2);
  hoops(d, 0.55, [7.4, 8.6]);
  d.streak([0.9, -5.2], [1.15, -2.8], 0.16, '18,17,16', 1);
  d.fill(rect(-0.62, 0.62, -8.5, -5.35), '#2a3436');
  d.fill(rect(-0.28, 0.28, -9.6, -8.75), 'rgba(60,70,76,0.6)');
}

function below(d: Drawing): void {
  d.fill(rect(-9, 9, -14, 11), BELLY);
  d.fill(rect(-1.2, 1.2, -13, -9.65), RADOME);
  wear(d, 340, [-7, -9.5], [7, 8], random, 0.12);
  wingLines(d, shape, 0.3, true);
  hoops(d, 0.72, [-9.65, -8.4, -7.2, -5.5, -4.2]);
  for (const s of [1, -1]) {
    for (const z of [-2.2, -0.8, 0.9, 2.6, 4.3, 5.8]) lines(d, [[s * 0.55, z, s * 1.85, z]]);
    lines(d, [
      [s * 0.75, -2.2, s * 0.75, 6.2],
      [s * 1.65, -2.2, s * 1.65, 6.2],
    ]);
    door(d, rect(s * 0.85, s * 1.55, -0.6, 0.7), 1);
    door(d, rect(s * 0.85, s * 1.55, 1.1, 2.4), 1);
    door(d, rect(s * 0.9, s * 1.5, 2.8, 4.1), 1);
    d.fill(rect(s * 0.5, s * 1.9, 6.25, 6.95), METAL);
    d.streak([s * 1.2, 0.6], [s * 1.22, 5], 0.35, '34,28,20', 0.8);
    d.streak([s * 1.2, 5.2], [s * 1.2, 6.9], 0.55, '28,26,24', 0.9);
  }
}

function side(d: Drawing, right: boolean): void {
  const s = right ? 1 : -1;
  const border = (z: number): number => {
    if (z > -4) return -0.12;
    const b = stationAt(shape.fuselage, Math.max(z, -12.5));
    return b.bottom + 0.4 * (b.top - b.bottom);
  };
  camouflage(
    d,
    [-13, -1.8],
    [10, 4.1],
    (z, y) =>
      y < border(z) && z < 7 ? BELLY : tone(s * (0.7 + Math.max(0, y - 0.6) * 0.5), z - 0.35 * y),
    0.03,
  );
  d.fill(rect(-13, -9.65, -2, 2), RADOME);
  wear(d, 300, [-9.5, -1.4], [8, 1.6], random, 0.12);
  posts(d, -0.6, 1.6, [-9.65, -8.9, -7.4, -6.2, -5.1, -4.2]);
  posts(d, -1.4, 0, [-1.9, -0.8, 0.9, 2.6, 4.3, 5.8]);
  lines(d, [
    [-8.9, 0.35, -5.1, 0.5],
    [-2, -0.62, 6, -0.4],
    [-0.8, -1.02, 4.3, -0.88],
    [-4.2, 1.1, -1, 0.95],
    [7.1, 0.5, 7.1, -0.5],
  ]);
  door(d, rect(-8.6, -8.1, 0.45, 0.85));
  door(d, rect(-8.3, -7.6, -0.2, 0.15));
  door(d, rect(-6, -5.3, -0.05, 0.3));
  door(d, rect(-0.5, 0.6, -0.98, -0.66));
  door(d, rect(1.2, 2.3, -0.96, -0.64));
  door(d, rect(3, 4, -0.84, -0.54));
  finLines(d, shape, 0.85);
  d.fill(finPart(d, shape, 0.85, 1.02, -0.02, 1.02), RADOME);
  d.fill(finPart(d, shape, 0.2, 0.85, -0.02, 0.05), '#8b9da8');
  d.seam([
    [2.9, 0.62],
    [5.9, 0.62],
  ]);
  const at: Point = [-7, 0.68];
  for (const [dx, dy] of [
    [-0.02, 0],
    [0.02, 0],
    [0, 0.02],
    [0, -0.02],
  ] as const)
    d.text('17', [at[0] + dx, at[1] + dy], 0.52, WHITE, 0.8);
  d.text('17', at, 0.52, RED, 0.8);
  d.fill(rect(6.3, 6.95, -1.2, 0.45), METAL);
  d.streak([5.2, -0.2], [6.9, -0.2], 0.5, '28,26,24', 0.8);
  if (right) {
    d.fill(rect(-5.6, -4.3, 0.26, 0.58), 'rgba(98,100,98,0.8)');
    d.streak([-5.3, 0.42], [-3.2, 0.55], 0.15, '18,17,16', 1);
  }
  d.fill(
    [
      [-3.82, 0.02],
      [-3.68, 0.02],
      [-2.35, -0.98],
      [-2.5, -1.02],
    ],
    'rgba(80,90,96,0.7)',
  );
  d.chips([-7, 1], [1.4, 0.1], 60, random);
}

const paint: Painter = (view, d) => {
  if (view === 'above') above(d);
  else if (view === 'below') below(d);
  else side(d, view === 'right');
};

export const SU27_PAINT = { extent: EXTENT, painter: paint };
