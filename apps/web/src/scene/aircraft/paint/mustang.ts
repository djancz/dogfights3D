import { AIRCRAFT } from '@df3d/aircraft';
import { createRng } from '@df3d/shared';
import { stationAt } from '../body.ts';
import { SHAPES } from '../shapes.ts';
import { guide, outline, rings, type Point } from './marks.ts';
import { camouflage, type Drawing, type Extent, type Painter } from './sheet.ts';

export const MUSTANG_EXTENT: Extent = {
  width: 11.7,
  length: 9.5,
  front: -3,
  top: 1.8,
  height: 3.05,
};

/** Day fighter scheme of 1944, with the stripes of the landings left on the lower sides. */
const GREEN = '#3f4633';
const GREY = '#59626a';
const BELLY = '#8d989b';
const SKY = '#a8b59d';
const RED = '#8f2f28';
const BLUE = '#1f2c4d';
const WHITE = '#d9d5c6';
const YELLOW = '#c79a2c';
const BLACK = '#1b1c1c';

const isGreen = (x: number, z: number): boolean =>
  Math.sin(z * 0.98 - x * 0.58 + 1.2 * Math.sin(x * 0.55 - 0.6)) +
    0.6 * Math.sin(x * 0.88 + z * 0.45 + 0.9) >
  0.05;

const shape = SHAPES.mustang3;
const wing = shape.wing;
const guns = AIRCRAFT.mustang3.guns;
const w = guide(wing);
const h = guide(shape.tailplane);
const rng = createRng(953);
const random = (): number => rng.next();

const STRIPE = 0.457;

function wings(d: Drawing, below: boolean): void {
  for (const s of [1, -1]) {
    d.seam(w.along(s, 0.1, 0.985, 0.4));
    d.rivets(w.along(s, 0.1, 0.985, 0.385), 0.07);
    d.rivets(w.along(s, 0.1, 0.985, 0.415), 0.07);
    d.seam(w.along(s, 0.1, 0.97, 0.7), 0.6);
    // The wing was filled and rubbed smooth ahead of the spar, so few rows show there.
    for (let i = 0; i < 17; i++) {
      const t = 0.12 + i * 0.052;
      d.rivets(w.across(s, t, 0.42, 0.78), 0.06);
      if (i % 4 === 0) d.seam(w.across(s, t, 0.04, 0.78), 0.55);
    }
    d.seam(w.across(s, 0.12));
    d.seam(w.across(s, 0.955));
    // Bays of the guns and their belts.
    const at = guns.filter((g) => Math.sign(g.x) === s).map((g) => Math.abs(g.x) / wing.halfSpan);
    const [t0, t1] = [Math.min(...at) - 0.03, Math.max(...at) + 0.03];
    outline(d, w.hatch(s, t0, t1, 0.13, 0.42));
    outline(d, w.hatch(s, t1, t1 + 0.12, 0.13, 0.36), 0.9);
    if (below) {
      for (const t of at) {
        d.fill(w.hatch(s, t - 0.006, t + 0.006, 0.28, 0.37), '#26272a');
        d.streak(w.on(s, t, 0.36), w.on(s, t, 1.05), 0.05, '25,24,22', 0.5);
      }
      // Legs fold inwards, the wheels lie side by side under the pilot.
      outline(d, w.hatch(s, 0.08, 0.33, 0.13, 0.33));
      d.seam(w.across(s, 0.19, 0.13, 0.33), 0.7);
    } else {
      d.fill(w.hatch(s, 0.105, 0.17, 0.34, 0.86), 'rgba(28,29,28,0.75)');
      d.disc(w.on(s, 0.24, 0.55), 0.05, '#4d5456');
    }
    for (let i = 1; i < 7; i++) d.rivets(h.across(s, i * 0.14, 0.05, 0.6), 0.06);
    d.seam(h.along(s, 0.05, 0.95, 0.3), 0.5);
  }
}

/** Yellow edge of the outer wing, by which friends are known from ahead. */
function leadingEdge(d: Drawing): void {
  for (const s of [1, -1])
    d.fill([...w.along(s, 0.5, 0.965, -0.03), ...w.along(s, 0.965, 0.5, 0.045)], YELLOW);
}

function above(d: Drawing): void {
  camouflage(d, [-5.85, -3], [5.85, 6.5], (x, z) => (isGreen(x, z) ? GREEN : GREY));
  leadingEdge(d);
  wings(d, false);
  for (const s of [1, -1]) {
    rings(d, w.on(s, 0.72, 0.5), [
      [0.7, BLUE],
      [0.28, RED],
    ]);
    d.chips([s * 0.8, 0.5], [0.35, 0.9], 90, random);
    d.chips([s * 2.7, wing.lead(0.48) + 0.03], [2.4, 0.05], 100, random);
  }
  const over = (z: number, half: number, strength = 1): void =>
    d.seam(
      [
        [-half, z],
        [half, z],
      ],
      strength,
    );
  for (const z of [-2.8, -1.02, -0.55]) over(z, 0.5);
  d.seam(
    [
      [0, -2.8],
      [0, -1.02],
    ],
    0.6,
  );
  for (const x of [-0.3, 0.3])
    d.rivets([
      [x, -2.7],
      [x, -1.1],
    ]);
  for (let i = 0; i < 9; i++) {
    const z = 1.95 + i * 0.4;
    d.rivets([
      [-0.42, z],
      [0.42, z],
    ]);
    if (i % 3 === 1) over(z, 0.42, 0.6);
  }
  // Filler cap of the tank behind the pilot, and what shows through the hood.
  d.disc([0.12, 2.45], 0.055, '#2a2c2c');
  d.fill(
    [
      [-0.31, -0.28],
      [0.31, -0.28],
      [0.3, 1.25],
      [-0.3, 1.25],
    ],
    '#25281f',
  );
}

function below(d: Drawing): void {
  d.fill(
    [
      [-5.85, -3],
      [5.85, -3],
      [5.85, 6.5],
      [-5.85, 6.5],
    ],
    BELLY,
  );
  leadingEdge(d);
  for (const s of [1, -1])
    for (let i = 0; i < 5; i++) {
      const t0 = (1.36 + i * STRIPE) / wing.halfSpan;
      const t1 = t0 + STRIPE / wing.halfSpan;
      d.fill([...w.along(s, t0, t1, -0.02), ...w.along(s, t1, t0, 1.02)], i % 2 ? BLACK : WHITE);
    }
  // Bands around the rear of the hull, seen from straight below.
  for (let i = 0; i < 5; i++) band(d, 1.86 + i * STRIPE, -0.5, 0.5, i % 2 ? BLACK : WHITE);
  band(d, 4.17, -0.4, 0.4, SKY);
  wings(d, true);
  for (const s of [1, -1])
    rings(d, w.on(s, 0.77, 0.5), [
      [0.405, BLUE],
      [0.2, WHITE],
      [0.15, RED],
    ]);
  for (const z of [-2.8, -1.9, -1.02, 0.9])
    d.seam([
      [-0.45, z],
      [0.45, z],
    ]);
  d.seam([
    [0, -0.2],
    [0, 0.88],
  ]);
  d.streak([0, -1.4], [0.04, 0.9], 0.26, '30,24,16', 0.8);
  d.streak([0, 3.45], [0.03, 5.6], 0.2, '34,28,20', 0.7);
}

function band(d: Drawing, z: number, from: number, to: number, colour: string): void {
  d.fill(
    [
      [from, z],
      [to, z],
      [to, z + STRIPE + 0.004],
      [from, z + STRIPE + 0.004],
    ],
    colour,
  );
}

function side(d: Drawing, right: boolean): void {
  const s = right ? 1 : -1;
  const hull = (z: number) => stationAt(shape.fuselage, Math.min(5.85, Math.max(-2.85, z)));
  const border = (z: number): number => {
    const b = hull(z);
    return z > 4.7 ? 0.02 : b.bottom + 0.3 * (b.top - b.bottom);
  };
  camouflage(d, [-3, -1.25], [6.5, 1.8], (z, y) =>
    y < border(z) ? BELLY : isGreen(s * 0.45, z + y * 0.5 * s) ? GREEN : GREY,
  );
  const block = (z: number, wide: number, y0: number, y1: number, c: string): void =>
    d.fill(
      [
        [z, y0],
        [z + wide, y0],
        [z + wide, y1],
        [z, y1],
      ],
      c,
    );
  // By late summer the stripes of the landings were left only on the lower half.
  for (let i = 0; i < 5; i++)
    block(1.86 + i * STRIPE, STRIPE + 0.004, -1.2, -0.02 + i * 0.03, i % 2 ? BLACK : WHITE);
  block(4.17, STRIPE, -0.5, 0.8, SKY);

  for (const z of [-2.8, -1.02, -0.55, 1.42, 2.3, 3.2, 4.12, 4.9])
    d.seam([
      [z, 1],
      [z, -1.1],
    ]);
  for (let i = 0; i < 10; i++)
    d.rivets([
      [1.6 + i * 0.36, 0.75],
      [1.6 + i * 0.36, -0.6],
    ]);
  for (const y of [0.4, 0.1, -0.2])
    d.rivets(
      [
        [1.5, y],
        [5.2, y * 0.5 + 0.1],
      ],
      0.08,
    );
  const line = (y0: number, y1: number, z0 = -2.8, z1 = -1.02): void =>
    d.seam([
      [z0, y0],
      [z1, y1],
    ]);
  line(0.3, 0.33);
  line(-0.26, -0.3);
  line(-0.42, -0.42, 0.95, 3.6);
  // Perforated plate of the air filter, low on the cowling.
  outline(d, [
    [-2.36, -0.3],
    [-1.94, -0.31],
    [-1.94, -0.44],
    [-2.36, -0.42],
  ]);
  for (let i = 0; i < 9; i++)
    for (let k = 0; k < 2; k++) d.disc([-2.32 + i * 0.043, -0.345 - k * 0.045], 0.012, '#24272a');
  for (const z of [-2.65, -2.2, -1.75, -1.3])
    for (const y of [0.29, -0.24]) d.disc([z, y], 0.013, 'rgba(20,20,18,0.6)');
  // Window behind the hood.
  const window: Point[] = [
    [1.6, 0.55],
    [2.22, 0.53],
    [2.14, 0.7],
    [1.6, 0.8],
  ];
  d.fill(window, '#1c2224');
  outline(d, window, 1.3);

  rings(
    d,
    [2.62, 0.17],
    [
      [0.457, YELLOW],
      [0.405, BLUE],
      [0.2, WHITE],
      [0.15, RED],
    ],
  );
  d.text('DF', [1.42, 0.17], 0.5, SKY);
  d.text('G', [3.52, 0.17], 0.47, SKY);
  d.text('FX953', [4.4, 0.2], 0.1, BLACK, 0.85);
  block(5.12, 0.28, 0.58, 1.18, RED);
  block(5.4, 0.05, 0.58, 1.18, WHITE);
  block(5.45, 0.28, 0.58, 1.18, BLUE);
  for (let i = 0; i < 5; i++)
    d.rivets([
      [4.95, 0.5 + i * 0.2],
      [5.7, 0.5 + i * 0.2],
    ]);
  d.streak([-1.7, 0.16], [1.1, 0.12], 0.14, '18,16,15', 1);
  d.streak([-1.2, 0.15], [0.1, 0.13], 0.08, '124,108,88', 0.35);
  d.chips([-1.9, 0.3], [0.8, 0.04], 40, random);
  d.chips([0.3, 0.5], [0.6, 0.06], 40, random);
}

export const paintMustang: Painter = (view, d) => {
  if (view === 'above') above(d);
  else if (view === 'below') below(d);
  else side(d, view === 'right');
};
