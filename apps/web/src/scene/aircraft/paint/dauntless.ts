import { AIRCRAFT } from '@df3d/aircraft';
import { createRng } from '@df3d/shared';
import { stationAt } from '../body.ts';
import { SHAPES } from '../shapes.ts';
import { guide, outline, star, type Point } from './marks.ts';
import { camouflage, type Drawing, type Extent, type Painter } from './sheet.ts';
import { BELLY, BLACK, BLUE_GREY, DISC, FADED, WHITE } from './wildcat.ts';

export const DAUNTLESS_EXTENT: Extent = {
  width: 13,
  length: 10.3,
  front: -3,
  top: 2.25,
  height: 3.4,
};

const HOLE = '#23282b';

const shape = SHAPES.sbd3;
const wing = shape.wing;
const w = guide(wing);
const h = guide(shape.tailplane);
const rng = createRng(4611);
const random = (): number => rng.next();

const blotch = (a: number, b: number): boolean =>
  Math.sin(a * 1.9 + 1.4 * Math.sin(b * 1.5)) +
    Math.sin(b * 2.3 + a * 0.9) +
    0.7 * Math.sin(a * 4.9 - b * 3.7) >
  0.55;

/** Where the outer wing is bolted to its middle. */
const JOINT = 0.225;

function wings(d: Drawing, below: boolean): void {
  for (const s of [1, -1]) {
    d.seam(w.along(s, 0.1, 0.98, 0.3));
    d.seam(w.along(s, 0.1, 0.97, 0.62), 0.6);
    for (const c of [0.1, 0.28, 0.32, 0.46, 0.6, 0.7]) d.rivets(w.along(s, 0.1, 0.98, c), 0.06);
    for (let i = 0; i < 20; i++) {
      const t = 0.11 + i * 0.045;
      d.rivets(w.across(s, t, 0.03, 0.74), 0.055);
      if (i % 3 === 0) d.seam(w.across(s, t, 0.02, 0.74), 0.5);
    }
    d.seam(w.across(s, JOINT), 1.6);
    d.seam(w.across(s, 0.94));
    // Three rows of holes let the air through the open brakes and keep the tail quiet.
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 30; i++) {
        const t = 0.135 + (i + (row % 2) * 0.5) * 0.0145;
        if (t < shape.flapTo - 0.008) d.disc(w.on(s, t, 0.825 + row * 0.055), 0.034, HOLE);
      }
    outline(d, w.hatch(s, 0.12, 0.21, 0.12, 0.6), 0.8);
    if (!below) {
      d.fill(w.hatch(s, 0.1, 0.145, 0.22, 0.74), 'rgba(28,29,28,0.7)');
      d.disc(w.on(s, 0.17, 0.36), 0.05, '#8c2b22');
    } else {
      // Wells of the wheels: nothing covers them.
      d.disc([s * 0.72, -0.62], 0.4, '#25292a');
      d.fill(w.hatch(s, 0.12, 0.25, 0.1, 0.17), '#25292a');
    }
    for (let i = 1; i < 7; i++) d.rivets(h.across(s, i * 0.14, 0.05, 0.6), 0.06);
    d.seam(h.along(s, 0.05, 0.95, 0.3), 0.5);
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

const sheet = (d: Drawing, colour: string): void =>
  d.fill(
    [
      [-6.5, -3],
      [6.5, -3],
      [6.5, 7.3],
      [-6.5, 7.3],
    ],
    colour,
  );

function above(d: Drawing): void {
  camouflage(d, [-6.5, -3], [6.5, 7.3], (x, z) => (blotch(x, z) ? FADED : BLUE_GREY));
  wings(d, false);
  for (const s of [1, -1]) star(d, w.on(s, 0.735, 0.46), 0.66, [0, -1], DISC);
  for (const z of [-1.78, -1.6, -1.05, 2.6, 3.6, 4.6]) over(d, z, 0.7);
  // The floor of the cockpits under the glass.
  d.fill(
    [
      [-0.36, -0.75],
      [0.36, -0.75],
      [0.34, 2.12],
      [-0.34, 2.12],
    ],
    '#25281f',
  );
  d.seam([
    [0, 2.3],
    [0, 4.6],
  ]);
  for (const s of [1, -1]) {
    d.chips([s * 0.98, 0.3], [0.35, 1], 170, random);
    d.chips([s * 3.2, wing.lead(0.5) + 0.03], [2.8, 0.05], 130, random);
  }
  d.chips([0, -2.2], [0.6, 0.3], 30, random);
}

function below(d: Drawing): void {
  sheet(d, BELLY);
  wings(d, true);
  for (const s of [1, -1]) star(d, w.on(s, 0.735, 0.46), 0.66, [0, -1], DISC);
  for (const z of [-1.78, -1.6, -1.05, 1.4, 2.6, 3.8]) over(d, z, 0.6);
  // Window in the floor, through which the pilot looks for his target.
  const pane: Point[] = [
    [-0.2, -0.95],
    [0.2, -0.95],
    [0.2, -0.5],
    [-0.2, -0.5],
  ];
  d.fill(pane, '#1d2325');
  outline(d, pane, 1.2);
  d.streak([0, -1.6], [0.05, 3], 0.36, '32,26,18', 0.8);
  for (const s of [1, -1]) d.streak([s * 0.48, -1.2], [s * 0.5, 1.8], 0.16, '26,22,18', 0.9);
}

function side(d: Drawing, right: boolean): void {
  const s = right ? 1 : -1;
  const hull = (z: number) => stationAt(shape.fuselage, Math.min(6.5, Math.max(-2, z)));
  const border = (z: number): number => {
    const b = hull(z);
    return b.bottom + 0.27 * (b.top - b.bottom) + 0.03 * Math.sin(z * 4.3);
  };
  camouflage(d, [-3, -1.15], [7.3, 2.25], (z, y) =>
    y < border(z) ? BELLY : blotch(z + s, y * 1.6) ? FADED : BLUE_GREY,
  );
  for (const z of [-1.78, -1.6, -1.05, -0.2, 0.7, 1.6, 2.6, 3.6, 4.6, 5.5])
    d.seam([
      [z, 1],
      [z, -1],
    ]);
  for (let i = 0; i < 14; i++)
    d.rivets([
      [0.1 + i * 0.42, 0.72 - i * 0.012],
      [0.1 + i * 0.42, -0.8 + i * 0.065],
    ]);
  for (const y of [0.5, 0.15, -0.2, -0.5])
    d.rivets(
      [
        [-1, y],
        [5.9, y * 0.35 + 0.26],
      ],
      0.07,
    );
  star(d, [3.3, 0.12], 0.44, [0, 1], DISC);
  d.text('9', [2.5, 0.12], 0.44, WHITE);
  d.text('S', [4.05, 0.16], 0.36, WHITE);
  d.text('U.S.MARINES', [5.0, 0.34], 0.11, BLACK, 0.9);
  d.text('SBD-3', [6.42, 1.05], 0.08, BLACK, 0.9);
  for (let i = 0; i < 6; i++)
    d.rivets([
      [5.3, 0.75 + i * 0.2],
      [6.75, 0.75 + i * 0.2],
    ]);
  d.streak([-1.3, -0.56], [2.2, -0.5], 0.18, '22,19,16', 1);
  d.streak([-1.7, -0.1], [-0.1, -0.12], 0.3, '38,31,22', 0.4);
  d.chips([0.4, 0.68], [1.6, 0.08], 110, random);
}

/** Gun ports in the cowling leave soot on the skin behind them. */
const soot = (d: Drawing): void => {
  for (const g of AIRCRAFT.sbd3.guns) d.streak([g.x, -2.4], [g.x, -0.9], 0.07, '25,24,22', 0.5);
};

export const paintDauntless: Painter = (view, d) => {
  if (view === 'above') {
    above(d);
    soot(d);
  } else if (view === 'below') below(d);
  else side(d, view === 'right');
};
