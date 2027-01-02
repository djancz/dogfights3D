import { SHAPES } from '../shapes.ts';
import { guide, star, type Point } from './marks.ts';
import { finStripes, servicePaint } from './service.ts';
import type { Drawing } from './sheet.ts';

const YELLOW = '#d8a72c';
const BLACK = '#17191a';
const BLUE = '#1f3157';
const RED = '#a8302a';

/** Sheets of bare aluminium, none of them quite like the next. */
export const metal =
  (seed: number, size = 1) =>
  (a: number, b: number): string => {
    const sheet =
      Math.floor(a / (0.62 * size) + 40) * 31 + Math.floor(b / (0.85 * size) + 40) * 17 + seed;
    return ['#b7bbba', '#bdc1bf', '#b1b6b5', '#babdbb'][sheet % 4]!;
  };

const box = (d: Drawing, a0: number, a1: number, b0: number, b1: number, colour: string): void =>
  d.fill(
    [
      [a0, b0],
      [a1, b0],
      [a1, b1],
      [a0, b1],
    ],
    colour,
  );

/** The star of the United States with its bars and the red stripe in them. */
export function starAndBars(d: Drawing, at: Point, r: number, up: Point): void {
  const across: Point = [up[1], -up[0]];
  const bar = (s: number, x0: number, x1: number, y0: number, y1: number, colour: string): void => {
    const p = (x: number, y: number): Point => [
      at[0] + r * (s * x * across[0] + y * up[0]),
      at[1] + r * (s * x * across[1] + y * up[1]),
    ];
    d.fill([p(x0, y0), p(x1, y0), p(x1, y1), p(x0, y1)], colour);
  };
  for (const s of [1, -1]) {
    bar(s, 0.7, 2.12, -0.38, 0.38, BLUE);
    bar(s, 0.9, 2, -0.26, 0.26, '#d6d5ca');
    bar(s, 0.9, 2, -0.09, 0.09, RED);
  }
  star(d, at, r, up, BLUE);
}

const sabre = guide(SHAPES.f86f.wing);

/** Bare metal with the yellow bands by which the Sabres in Korea knew one another. */
export const SABRE_PAINT = servicePaint({
  id: 'f86f',
  front: -5.7,
  back: 6.3,
  top: 3,
  height: 4.6,
  upper: metal(3),
  lower: '#b2b6b4',
  side: metal(7),
  border: () => -1,
  frames: [-4.6, -3.7, -2.9, -1.2, -0.3, 0.7, 1.6, 2.5, 3.4, 4.3],
  spars: [0.16, 0.42, 0.68],
  soot: null,
  marks: (view, d) => {
    if (view === 'above' || view === 'below') {
      for (const s of [1, -1]) {
        const band = (t0: number, t1: number, colour: string): void =>
          d.fill([...sabre.across(s, t0), ...sabre.across(s, t1).reverse()], colour);
        band(0.62, 0.755, BLACK);
        band(0.63, 0.745, YELLOW);
      }
      starAndBars(d, sabre.on(view === 'above' ? -1 : 1, 0.48, 0.5), 0.42, [0, -1]);
      // Dull paint ahead of the windscreen.
      if (view === 'above') box(d, -0.42, 0.42, -5.1, -3.2, '#3c4136');
      return;
    }
    box(d, 1.42, 2.16, -1.2, 1, BLACK);
    box(d, 1.47, 2.11, -1.2, 1, YELLOW);
    finStripes(d, 'f86f', 0, 1, BLACK, 0.5, 0.74);
    finStripes(d, 'f86f', 0, 1, YELLOW, 0.52, 0.72);
    starAndBars(d, [0.42, -0.1], 0.3, [0, 1]);
    d.text('U.S. AIR FORCE', [-2.55, 0.02], 0.2, BLACK, 0.8);
    d.text('FU-831', [3.3, 0.02], 0.36, BLACK, 0.78);
    d.text('12831', [4.4, 1.32], 0.2, BLACK, 0.8);
    // Soot of the guns.
    for (const y of [0.13, -0.08, -0.29]) d.streak([-3.95, y], [-3.0, y], 0.05, '20,19,18', 0.7);
  },
});

/** Bare metal, a red mouth and a red number. */
export const FAGOT_PAINT = servicePaint({
  id: 'mig15bis',
  front: -4.4,
  back: 5.8,
  top: 2.5,
  height: 4,
  upper: metal(11),
  lower: '#adb2b0',
  side: metal(5),
  border: () => -1,
  frames: [-3.5, -2.7, -1.7, -0.6, 0.45, 1.3, 2.1, 2.9],
  spars: [0.2, 0.45, 0.7],
  soot: null,
  marks: (view, d) => {
    if (view === 'above' || view === 'below') {
      box(d, -0.6, 0.6, -4.4, -3.86, RED);
      return;
    }
    box(d, -4.4, -3.86, -0.7, 0.7, RED);
    d.text('721', [-2.95, 0.12], 0.44, RED, 0.82);
    d.streak([-3.3, -0.55], [-1.7, -0.55], 0.1, '20,19,18', 0.8);
  },
});
