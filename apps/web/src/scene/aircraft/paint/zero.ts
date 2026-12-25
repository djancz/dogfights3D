import { createRng } from '@df3d/shared';
import { stationAt } from '../body.ts';
import { SHAPES } from '../shapes.ts';
import { guide, outline } from './marks.ts';
import { camouflage, type Drawing, type Extent, type Painter } from './sheet.ts';

export const ZERO_EXTENT: Extent = {
  width: 12.4,
  length: 9.3,
  front: -3,
  top: 1.75,
  height: 2.7,
};

/** One glossy olive grey all over, a black cowling, and the red disc without an edge. */
const GREY = '#8e907a';
const WORN = '#979984';
const COWL = '#1d2125';
const RED = '#962a21';
const BAND = '#2d4664';
const BLACK = '#1b1c1c';

const shape = SHAPES.a6m2;
const wing = shape.wing;
const w = guide(wing);
const h = guide(shape.tailplane);
const rng = createRng(4593);
const random = (): number => rng.next();

const blotch = (a: number, b: number): boolean =>
  Math.sin(a * 1.7 + 1.1 * Math.sin(b * 1.9)) +
    Math.sin(b * 2.2 - a) +
    0.7 * Math.sin(b * 5.1 + a * 4.3) >
  0.7;

/** The tips fold up here, to fit on the lifts of the carriers. */
const TIP = 0.915;
/** The cowling ends here. */
const REAR = -1.3;

function wings(d: Drawing, below: boolean): void {
  for (const s of [1, -1]) {
    d.seam(w.along(s, 0.085, 0.975, 0.34));
    d.seam(w.along(s, 0.085, 0.95, 0.66), 0.7);
    for (const c of [0.12, 0.32, 0.36, 0.5, 0.64]) d.rivets(w.along(s, 0.085, 0.975, c), 0.05);
    for (let i = 0; i < 19; i++) {
      const t = 0.1 + i * 0.046;
      d.rivets(w.across(s, t, 0.03, 0.74), 0.05);
      if (i % 4 === 1) d.seam(w.across(s, t, 0.02, 0.74), 0.5);
    }
    d.seam(w.across(s, TIP), 1.5);
    // Hatches of the cannon with its drum, and of the tank.
    outline(d, w.hatch(s, 0.365, 0.43, 0.3, 0.62));
    outline(d, w.hatch(s, 0.12, 0.33, 0.14, 0.6), 0.8);
    if (below) {
      // Legs fold inwards, the wheels lie side by side under the pilot.
      outline(d, w.hatch(s, 0.09, 0.31, 0.13, 0.32), 1.4);
      d.disc([s * 0.58, -0.5], 0.3, '#8a8b78');
      d.fill(w.hatch(s, 0.392, 0.402, 0.36, 0.44), '#26272a');
      d.streak(w.on(s, 0.397, 0.4), w.on(s, 0.397, 1.05), 0.06, '25,24,22', 0.45);
    } else {
      // Red lines: nobody may step behind them.
      d.fill(w.hatch(s, 0.15, 0.4, 0.735, 0.742), RED);
      d.fill(w.hatch(s, 0.4, 0.404, 0.3, 0.742), RED);
      d.fill(w.hatch(s, 0.095, 0.14, 0.25, 0.8), 'rgba(40,41,38,0.55)');
      d.disc(w.on(s, 0.22, 0.42), 0.055, RED);
      d.streak(w.on(s, 0.397, 0.02), w.on(s, 0.397, 0.35), 0.06, '25,24,22', 0.4);
    }
    for (let i = 1; i < 7; i++) d.rivets(h.across(s, i * 0.14, 0.05, 0.6), 0.055);
    d.seam(h.along(s, 0.05, 0.92, 0.3), 0.5);
    d.disc(w.on(s, 0.72, 0.48), 0.54, RED);
  }
}

const over = (d: Drawing, z: number, half: number, strength = 1): void =>
  d.seam(
    [
      [-half, z],
      [half, z],
    ],
    strength,
  );

function plan(d: Drawing, below: boolean): void {
  camouflage(d, [-6.2, -3], [6.2, 6.3], (x, z) => (blotch(x, z) ? WORN : GREY));
  wings(d, below);
  const nose = below ? 0.64 : 0.62;
  d.fill(
    [
      [-nose, -3],
      [nose, -3],
      [nose, REAR],
      [-nose, REAR],
    ],
    COWL,
  );
  over(d, REAR, 0.62, 1.4);
  over(d, REAR + 0.26, 0.6);
  over(d, 2.62, 0.4);
  for (let i = 0; i < 9; i++) {
    const z = 2.2 + i * 0.36;
    d.rivets([
      [-0.38, z],
      [0.38, z],
    ]);
    if (i % 3 === 1) over(d, z, 0.38, 0.5);
  }
  band(d, -0.4, 0.4);
}

/** Coloured band around the rear of the hull, by which a unit knows its own. */
function band(d: Drawing, from: number, to: number): void {
  d.fill(
    [
      [from, 3.42],
      [to, 3.42],
      [to, 3.68],
      [from, 3.68],
    ],
    BAND,
  );
}

function above(d: Drawing): void {
  plan(d, false);
  d.fill(
    [
      [-0.32, -0.3],
      [0.32, -0.3],
      [0.3, 1.9],
      [-0.3, 1.9],
    ],
    '#3b4538',
  );
  d.chips([0, -1.9], [0.5, 0.5], 30, random);
  for (const s of [1, -1]) {
    d.chips([s * 0.75, 0.3], [0.25, 0.8], 80, random);
    d.chips([s * 3, wing.lead(0.5) + 0.03], [2.7, 0.05], 90, random);
  }
}

function below(d: Drawing): void {
  plan(d, true);
  d.streak([0, -1.3], [0.04, 2.6], 0.26, '34,27,18', 0.7);
  for (const s of [1, -1]) d.streak([s * 0.4, -1.1], [s * 0.42, 1.8], 0.1, '26,22,18', 0.7);
}

function side(d: Drawing, right: boolean): void {
  const s = right ? 1 : -1;
  const hull = (z: number) => stationAt(shape.fuselage, Math.min(6, Math.max(-1.9, z)));
  camouflage(d, [-3, -0.95], [6.3, 1.75], (z, y) => (blotch(z + s, y * 1.5) ? WORN : GREY));
  d.fill(
    [
      [-3, -0.95],
      [REAR, -0.95],
      [REAR, 0.8],
      [-3, 0.8],
    ],
    COWL,
  );
  for (const z of [REAR, REAR + 0.26, -0.45, 1.05, 2.62, 4.35, 5.2])
    d.seam([
      [z, 0.8],
      [z, -0.8],
    ]);
  for (let i = 0; i < 12; i++) {
    const z = 0.9 + i * 0.36;
    const b = hull(z);
    d.rivets(
      [
        [z, b.top],
        [z, b.bottom],
      ],
      0.05,
    );
  }
  for (const y of [0.35, 0.1, -0.2, -0.42])
    d.rivets(
      [
        [-1, y],
        [5.4, y * 0.35 + 0.14],
      ],
      0.06,
    );
  d.fill(
    [
      [3.42, -0.6],
      [3.68, -0.6],
      [3.68, 0.6],
      [3.42, 0.6],
    ],
    BAND,
  );
  d.disc([2.72, 0.08], 0.36, RED);
  d.text('U-147', [5.08, 1.02], 0.19, BLACK, 0.85);
  // Plate with the data of the aircraft, the step and the handhold.
  outline(d, [
    [4.02, 0.02],
    [4.34, 0.02],
    [4.34, 0.2],
    [4.02, 0.2],
  ]);
  for (let i = 0; i < 4; i++)
    d.fill(
      [
        [4.05, 0.05 + i * 0.035],
        [4.3, 0.05 + i * 0.035],
        [4.3, 0.062 + i * 0.035],
        [4.05, 0.062 + i * 0.035],
      ],
      'rgba(27,28,28,0.75)',
    );
  outline(d, [
    [0.92, -0.22],
    [1.06, -0.22],
    [1.06, -0.12],
    [0.92, -0.12],
  ]);
  for (let i = 0; i < 5; i++)
    d.rivets([
      [4.8, 0.5 + i * 0.2],
      [5.75, 0.5 + i * 0.2],
    ]);
  d.streak([-1.05, -0.33], [1.6, -0.3], 0.13, '24,21,18', 0.95);
  d.streak([-1.2, 0.1], [0.3, 0.08], 0.2, '44,37,27', 0.3);
  d.chips([-1.8, 0.15], [0.4, 0.35], 26, random);
  d.chips([0.2, 0.5], [0.8, 0.08], 50, random);
}

export const paintZero: Painter = (view, d) => {
  if (view === 'above') above(d);
  else if (view === 'below') below(d);
  else side(d, view === 'right');
};
