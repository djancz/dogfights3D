import { createRng } from '@df3d/shared';
import { SHAPES } from '../shapes.ts';
import { door, dutch, finLines, hoops, lines, posts, rect, wear, wingLines } from './jet-lines.ts';
import { guide, type Point } from './marks.ts';
import { camouflage, type Drawing, type Extent, type Painter } from './sheet.ts';

/** Longer than wide: the side views need the length across the sheet as well. */
const EXTENT: Extent = { width: 16, length: 16, front: -9, top: 3.7, height: 5.4 };

/** Dark grey on the back, a middle one on nose and tail, a light one below. */
const DARK = '#59616a';
const MIDDLE = '#7a8389';
const LIGHT = '#98a2a8';
const RADOME = '#717a80';
const BLACK = '#22262a';
const ROUNDEL = { red: '#a3242c', white: '#dcdeda', blue: '#23407a', orange: '#d9772a' };

const shape = SHAPES.f16a;
const w = guide(shape.wing);
const rng = createRng(240);
const random = (): number => rng.next();

/** Rolling border between the dark back and the lighter ends. */
const isDark = (x: number, z: number): boolean => {
  const wave = 0.32 * Math.sin(x * 1.5 + 0.8) + 0.2 * Math.sin(x * 3.1 + 2);
  return z > -4.5 + wave - 0.25 * Math.abs(x) && z < 3.25 + wave * 0.8;
};

const plan = (d: Drawing, z0: number, z1: number, colour: string): void =>
  d.fill(rect(-5.2, 5.2, z0, z1), colour);

function above(d: Drawing): void {
  camouflage(d, [-5.2, -9], [5.2, 7], (x, z) => (isDark(x, z) ? DARK : MIDDLE));
  d.fill(rect(-1, 1, -9, -6.7), RADOME);
  wear(d, 260, [-4.8, -6], [4.8, 6.4], random, 0.1);
  wingLines(d, shape, 0.3, false);
  hoops(d, 0.66, [-6.7, -6.08, -2.64, -2, -0.82, 0.42, 1.3, 2.55, 3.45, 4.56, 5.05]);
  hoops(d, 1.38, [-3.4, -1.95, -0.82], 0.5);
  for (const s of [1, -1]) {
    lines(d, [
      [s * 0.3, -2.4, s * 0.3, 0.42],
      [s * 0.62, -0.82, s * 0.62, 5],
      [s * 0.62, -3.6, s * 1.12, -1.8],
      [s * 1.12, -1.8, s * 1.12, 1.2],
      [s * 0.42, 1.3, s * 0.42, 4.5],
      [s * 1.4, -1.7, s * 1.4, 1.25],
    ]);
    d.rivets(
      [
        [s * 1.3, -1.6],
        [s * 1.3, 1.1],
      ],
      0.08,
    );
    door(d, rect(s * 0.7, s * 1.05, -1.6, -1));
    door(d, rect(s * 0.72, s * 1.02, -0.5, 0.2));
    door(d, rect(s * 0.7, s * 1, 1.5, 2.3));
    door(d, rect(s * 0.12, s * 0.5, 2.7, 3.3));
    door(d, rect(s * 0.7, s * 1, 2.7, 3.3));
    // Joint of the speed brakes.
    lines(
      d,
      [
        [s * 0.66, 4.72, s * 1.06, 4.72],
        [s * 0.66, 4.72, s * 0.66, 5.6],
      ],
      1,
    );
    dutch(d, w.on(s, 0.68, 0.46), 0.36, ROUNDEL, 1, -1);
    // Black lines tell the ground crew where to walk.
    d.seam(w.along(s, 0.32, 0.56, 0.2), 1.2);
    d.seam(w.across(s, 0.56, 0.2, 0.74), 1.2);
    d.streak([s * 0.35, 4.4], [s * 0.35, 5.6], 0.3, '26,24,22', 0.5);
    d.chips([s * 1.2, -2.4], [0.3, 1], 40, random);
  }
  // Doors of the refuelling port, and soot behind the gun.
  door(d, rect(-0.2, 0.2, -0.55, 0.15), 1.1);
  d.streak([-0.8, -3.7], [-1, -1.6], 0.16, '20,19,18', 0.9);
  d.streak([-0.72, -3.5], [-0.7, -2.2], 0.1, '20,19,18', 0.6);
  // Dark deck that shows through the hood, and the matt panel ahead of it.
  d.fill(rect(-0.52, 0.52, -5.95, -2.5), '#26292a');
  d.fill(
    [
      [-0.3, -6.06],
      [0.3, -6.06],
      [0.16, -6.75],
      [-0.16, -6.75],
    ],
    '#33393d',
  );
}

function below(d: Drawing): void {
  plan(d, -9, 7, LIGHT);
  d.fill(rect(-1, 1, -9, -6.7), '#8d979c');
  wear(d, 220, [-4.8, -6], [4.8, 6.4], random, 0.1);
  wingLines(d, shape, 0.3, true);
  hoops(d, 0.8, [-6.7, -5.5, -3.9, -2.2, -1.05, 0.75, 2, 3.45, 4.56, 5.05]);
  for (const s of [1, -1]) {
    dutch(d, w.on(s, 0.72, 0.46), 0.33, ROUNDEL, -1, -1);
    lines(d, [
      [s * 0.08, -1.05, s * 0.08, 0.75],
      [s * 0.62, -1.05, s * 0.62, 0.75],
      [s * 0.2, -3.55, s * 0.2, -2.3],
      [s * 0.5, 0.8, s * 0.5, 5],
      [s * 1.12, -1.6, s * 1.12, 3.2],
    ]);
    door(d, rect(s * 0.3, s * 0.6, -2, -1.3));
    door(d, rect(s * 0.1, s * 0.42, 1, 1.8));
    door(d, rect(s * 0.1, s * 0.42, 2.3, 3.2));
    door(d, rect(s * 0.65, s * 1, 0.9, 1.6));
    d.streak([s * 0.3, 0.6], [s * 0.35, 3.6], 0.2, '34,28,20', 0.6);
    d.streak([s * 0.3, 4.2], [s * 0.3, 5.6], 0.3, '26,24,22', 0.6);
  }
  d.streak([0, -2.4], [0, -0.4], 0.22, '34,28,20', 0.6);
}

function side(d: Drawing, right: boolean): void {
  const flip = right ? -1 : 1;
  const y = (z: number): number => (z < 1 ? 0.18 : 0.1);
  camouflage(d, [-9, -1.7], [7, 3.7], (z, h) => {
    if (h > 0.72 && z > 0.4) return z < 3.1 + 0.5 * (h - 0.7) ? DARK : MIDDLE;
    if (h < -0.33 + 0.05 * Math.sin(z * 1.7)) return LIGHT;
    if (h < y(z)) return z > -4.4 ? MIDDLE : LIGHT;
    return isDark(flip * -0.55, z) ? DARK : MIDDLE;
  });
  d.fill(rect(-9, -6.7, -1, 1), RADOME);
  wear(d, 200, [-6.5, -1.2], [6, 1], random, 0.1);
  posts(d, -1, 1, [-6.7, -6.08, -5.54, -4.19, -2.64, -2, -0.82, 0.42, 1.3, 2.55, 3.45, 4.1, 5.05]);
  lines(d, [
    [-6.1, 0.32, -5.54, 0.34],
    [-5.54, 0.34, -5.54, -0.36],
    [-4.4, -0.38, -2.65, -0.4],
    [-2.65, 0.05, 5, 0.1],
    [-0.82, 0.42, 4.1, 0.42],
    [-2, -0.52, 3.4, -0.52],
    [1.3, 0.3, 5, 0.24],
  ]);
  door(d, rect(-5.35, -4.75, -0.25, 0.1));
  door(d, rect(-4.5, -4.25, 0.02, 0.3));
  door(d, rect(-3.75, -3.1, -0.82, -0.5));
  door(d, rect(-2.5, -2.15, -0.8, -0.55));
  door(d, rect(-1.7, -1.05, -0.78, -0.55));
  door(d, rect(0.9, 1.25, -0.74, -0.55));
  door(d, rect(1.5, 2.4, -0.42, -0.08));
  door(d, rect(2.7, 3.3, -0.42, -0.1));
  door(d, rect(3.6, 4, 0.12, 0.36));
  finLines(d, shape, 0.95);
  d.seam([
    [2.98, 1.27],
    [5.44, 1.18],
  ]);
  // Leading edge of the fin and the black foot of its aerials.
  dutch(d, [-3.35, -0.62], 0.27, ROUNDEL, flip);
  d.text('J-240', [4.15, 1.45], 0.24, BLACK, 0.85);
  d.text('240', [-6.38, 0.06], 0.13, 'rgba(34,38,42,0.8)', 0.85);
  // Warning at the mouth of the intake.
  const lip: Point[] = [
    [-4.02, -0.42],
    [-3.92, -0.42],
    [-3.76, -0.92],
    [-3.86, -0.92],
  ];
  d.fill(lip, 'rgba(150,40,36,0.75)');
  d.fill(rect(-0.12, 0, -0.5, -0.46), '#a3242c');
  if (!right) {
    d.streak([-3.7, 0.27], [-1.7, 0.4], 0.12, '20,19,18', 1);
    d.streak([-3.6, 0.2], [-2.4, 0.22], 0.07, '20,19,18', 0.8);
  }
  d.streak([4.6, 0.3], [5.7, 0.3], 0.35, '24,22,20', 0.6);
  d.streak([4.5, -0.3], [5.6, -0.25], 0.25, '24,22,20', 0.6);
  d.chips([-5, 0.35], [0.8, 0.05], 40, random);
  d.chips([-3.9, -0.7], [0.12, 0.25], 40, random);
}

const paint: Painter = (view, d) => {
  if (view === 'above') above(d);
  else if (view === 'below') below(d);
  else side(d, view === 'right');
};

export const F16_PAINT = { extent: EXTENT, painter: paint };
