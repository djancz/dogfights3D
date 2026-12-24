import { createRng } from '@df3d/shared';
import { stationAt } from '../body.ts';
import { SHAPES } from '../shapes.ts';
import { cross, guide, mottle, openCross, outline, zigzag } from './marks.ts';
import { camouflage, type Drawing, type Extent, type Painter } from './sheet.ts';

export const GUSTAV_EXTENT: Extent = {
  width: 10.3,
  length: 8.8,
  front: -2.6,
  top: 1.6,
  height: 2.5,
};

/** RLM 74, 75 and 76, the greys of the later war. */
const DARK = '#454b48';
const GREY = '#666a6e';
const LIGHT = '#93a3a8';
const YELLOW = '#c49a2c';
const WHITE = '#d5d3c8';
const BLACK = '#17191a';

const shape = SHAPES.bf109g6;
const w = guide(shape.wing);
const h = guide(shape.tailplane);
const rng = createRng(16476);
const random = (): number => rng.next();

const isDark = (x: number, z: number): boolean =>
  zigzag(z * 0.16 - x * 0.12 + 0.13 * zigzag(x * 0.29 - z * 0.1) + 0.35) +
    0.5 * zigzag(x * 0.23 + z * 0.09) >
  0;

function wings(d: Drawing, below: boolean): void {
  for (const s of [1, -1]) {
    d.seam(w.along(s, 0.1, 0.95, 0.43));
    d.rivets(w.along(s, 0.1, 0.95, 0.415));
    d.rivets(w.along(s, 0.1, 0.95, 0.445));
    d.seam(w.along(s, 0.56, 0.93, 0.15), 1.5);
    d.seam(w.across(s, 0.56, 0, 0.15), 1.5);
    d.seam(w.across(s, 0.93, 0, 0.15), 1.5);
    for (let i = 0; i < 16; i++) {
      const t = 0.12 + i * 0.053;
      d.rivets(w.across(s, t, 0.02, 0.74), 0.05);
      if (i % 3 === 0) d.seam(w.across(s, t, 0.16, 0.76), 0.7);
    }
    d.seam(w.across(s, 0.115));
    d.seam(w.across(s, 0.9));
    if (below) {
      // The leg folds outwards into the wing; the wheel stays uncovered.
      outline(d, w.hatch(s, 0.16, 0.44, 0.2, 0.36));
      d.disc(w.on(s, 0.4, 0.3), 0.31, '#5a6467');
      d.disc(w.on(s, 0.4, 0.3), 0.285, '#262725');
      d.disc(w.on(s, 0.4, 0.3), 0.12, '#363832');
      d.streak(w.on(s, 0.28, 0.8), w.on(s, 0.28, 1.5), 0.36, '30,28,24', 0.35);
    }
    for (let i = 1; i < 7; i++) d.rivets(h.across(s, i * 0.14, 0.05, 0.6), 0.05);
    d.seam(h.along(s, 0.05, 0.95, 0.3), 0.5);
  }
}

function above(d: Drawing): void {
  camouflage(d, [-5.15, -2.6], [5.15, 6.2], (x, z) => (isDark(x, z) ? DARK : GREY));
  wings(d, false);
  for (const s of [1, -1]) {
    openCross(d, w.on(s, 0.72, 0.47), 0.96, 0.24, 0.05);
    d.streak([s * 0.13, -1.95], [s * 0.16, -0.5], 0.07, '20,18,16', 0.95);
    d.chips([s * 0.68, 0.1], [0.3, 0.8], 90, random);
    d.chips([s * 2.6, shape.wing.lead(0.52) + 0.03], [2.1, 0.05], 100, random);
  }
  for (const z of [-2.34, -1, -0.55])
    d.seam([
      [-0.5, z],
      [0.5, z],
    ]);
  d.seam(
    [
      [0, -2.34],
      [0, -1],
    ],
    0.7,
  );
  for (let i = 0; i < 9; i++) {
    const z = 1.47 + i * 0.42;
    d.seam(
      [
        [-0.45, z],
        [0.45, z],
      ],
      0.6,
    );
    d.rivets([
      [-0.45, z + 0.03],
      [0.45, z + 0.03],
    ]);
  }
  d.fill(
    [
      [-0.27, -0.3],
      [0.27, -0.3],
      [0.25, 1.1],
      [-0.25, 1.1],
    ],
    '#2b2f30',
  );
}

function below(d: Drawing): void {
  d.fill(
    [
      [-5.15, -2.6],
      [5.15, -2.6],
      [5.15, 6.2],
      [-5.15, 6.2],
    ],
    LIGHT,
  );
  wings(d, true);
  // Yellow lower cowling, as the wings on the Channel wore it.
  d.fill(
    [
      [-0.6, -2.34],
      [0.6, -2.34],
      [0.6, -1],
      [-0.6, -1],
    ],
    YELLOW,
  );
  for (const s of [1, -1]) cross(d, w.on(s, 0.7, 0.48), 0.9, 0.22, 0.06);
  for (const z of [-2.34, -1, -0.55, 1.47, 2.31, 3.15, 3.99])
    d.seam([
      [-0.5, z],
      [0.5, z],
    ]);
  d.streak([0, -1.1], [0.04, 3.4], 0.3, '32,25,16', 0.9);
}

function side(d: Drawing, right: boolean): void {
  const hull = (z: number) => stationAt(shape.fuselage, Math.min(5.25, Math.max(-2.36, z)));
  const border = (z: number): number => {
    const b = hull(z);
    return b.bottom + 0.77 * (b.top - b.bottom);
  };
  const isTail = (z: number, y: number): boolean => z > 4.45 && y > 0.37;
  camouflage(d, [-2.6, -0.9], [6.2, 1.6], (z, y) =>
    isTail(z, y) || y < border(z) ? LIGHT : isDark(right ? 0.4 : -0.4, z) ? DARK : GREY,
  );
  // Sides and tail are clouded with both greys, densest near the spine.
  mottle(
    d,
    980,
    () => {
      const z = -2.2 + random() * 8.2;
      if (z > 4.6 && random() < 0.75) return [z, 0.34 + random() * 1.15];
      const b = hull(z);
      return [z, b.bottom + (0.3 + 0.52 * (1 - random() ** 1.6)) * (b.top - b.bottom)];
    },
    ['69,75,72', '102,106,110', '88,90,78'],
    [0.045, 0.1],
    [0.1, 0.42],
    random,
  );
  d.fill(
    [
      [-2.34, -0.3],
      [-1, -0.33],
      [-1, -0.9],
      [-2.34, -0.9],
    ],
    YELLOW,
  );
  for (const z of [-2.34, -1, -0.55, 0.72, 1.47, 2.31, 3.15, 3.99, 4.6])
    d.seam([
      [z, 0.75],
      [z, -0.8],
    ]);
  for (let i = 0; i < 11; i++)
    d.rivets([
      [1.2 + i * 0.32, 0.6],
      [1.2 + i * 0.32, -0.55],
    ]);
  d.seam([
    [-2.34, 0.14],
    [-1, 0.17],
  ]);
  d.seam([
    [-2.34, -0.33],
    [-1, -0.37],
  ]);
  openCross(d, [2.3, 0.04], 0.78, 0.19, 0.05);
  const number = (size: number, c: string): void => d.text('11', [1.32, 0.04], size, c, 0.9);
  number(0.62, BLACK);
  number(0.54, WHITE);
  // Upright bar of the third group.
  const bar = (k: number, c: string): void =>
    d.fill(
      [
        [3.02 - k, 0.33 + k],
        [3.12 + k, 0.33 + k],
        [3.12 + k, -0.24 - k],
        [3.02 - k, -0.24 - k],
      ],
      c,
    );
  bar(0.022, BLACK);
  bar(0, WHITE);
  d.text('16476', [4.95, 0.98], 0.085, BLACK, 0.85);
  // Yellow triangle with the grade of the fuel under the hood.
  if (!right)
    d.fill(
      [
        [1.1, 0.44],
        [1.26, 0.44],
        [1.18, 0.3],
      ],
      YELLOW,
    );
  d.streak([-1.55, -0.2], [1.6, -0.3], 0.16, '18,16,15', 1);
  d.streak([-1, -0.22], [0.3, -0.26], 0.08, '122,108,92', 0.35);
  d.chips([-1.6, 0.15], [0.65, 0.05], 45, random);
  d.chips([0.2, 0.44], [0.5, 0.05], 35, random);
}

export const paintGustav: Painter = (view, d) => {
  if (view === 'above') above(d);
  else if (view === 'below') below(d);
  else side(d, view === 'right');
};
