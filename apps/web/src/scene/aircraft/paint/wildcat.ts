import { AIRCRAFT } from '@df3d/aircraft';
import { createRng } from '@df3d/shared';
import { stationAt } from '../body.ts';
import { SHAPES } from '../shapes.ts';
import { guide, outline, star, type Point } from './marks.ts';
import { camouflage, type Drawing, type Extent, type Painter } from './sheet.ts';

export const WILDCAT_EXTENT: Extent = {
  width: 12,
  length: 9.2,
  front: -2.7,
  top: 2.05,
  height: 3.1,
};

/** Dull blue grey over light grey, bleached by the sun of the islands. */
export const BLUE_GREY = '#5b6972';
export const FADED = '#606e76';
export const BELLY = '#979d9d';
export const DISC = '#1f2c4a';
export const WHITE = '#d6d5ca';
export const BLACK = '#1b1c1c';

const shape = SHAPES.f4f4;
const wing = shape.wing;
const guns = AIRCRAFT.f4f4.guns;
const w = guide(wing);
const h = guide(shape.tailplane);
const rng = createRng(4058);
const random = (): number => rng.next();

const blotch = (a: number, b: number): boolean =>
  Math.sin(a * 2.1 + 1.6 * Math.sin(b * 1.7)) +
    Math.sin(b * 2.6 + a * 0.8) +
    0.7 * Math.sin(a * 5.3 - b * 3.9) >
  0.6;

/** Seen from above and below the wing folds back at this share of the half span. */
const FOLD = 0.375;

function wings(d: Drawing, below: boolean): void {
  for (const s of [1, -1]) {
    d.seam(w.along(s, 0.11, 0.985, 0.32));
    d.seam(w.along(s, 0.11, 0.97, 0.68), 0.6);
    for (const c of [0.1, 0.3, 0.34, 0.5, 0.66]) d.rivets(w.along(s, 0.11, 0.985, c), 0.06);
    for (let i = 0; i < 18; i++) {
      const t = 0.12 + i * 0.049;
      d.rivets(w.across(s, t, 0.03, 0.76), 0.055);
      if (i % 3 === 0) d.seam(w.across(s, t, 0.02, 0.76), 0.55);
    }
    d.seam(w.across(s, FOLD), 1.6);
    d.seam(w.across(s, FOLD + 0.008), 0.8);
    d.seam(w.across(s, 0.95));
    const at = guns.filter((g) => Math.sign(g.x) === s).map((g) => Math.abs(g.x) / wing.halfSpan);
    outline(d, w.hatch(s, at[0]! - 0.025, at[1]! + 0.025, 0.14, 0.5));
    outline(d, w.hatch(s, at[2]! - 0.03, at[2]! + 0.03, 0.14, 0.5));
    if (below) {
      for (const t of at) {
        d.fill(w.hatch(s, t - 0.006, t + 0.006, 0.36, 0.46), '#26272a');
        d.streak(w.on(s, t, 0.44), w.on(s, t, 1.05), 0.05, '25,24,22', 0.5);
      }
    } else {
      // Soot of the guns, and the way the pilot and the ground crew climb up.
      for (const t of at) d.streak(w.on(s, t, 0.02), w.on(s, t, 0.4), 0.06, '25,24,22', 0.45);
      if (s < 0) d.fill(w.hatch(s, 0.12, 0.17, 0.3, 0.95), 'rgba(28,29,28,0.7)');
    }
    for (let i = 1; i < 7; i++) d.rivets(h.across(s, i * 0.14, 0.05, 0.6), 0.06);
    d.seam(h.along(s, 0.05, 0.95, 0.3), 0.5);
  }
}

const cross = (d: Drawing, z: number, half: number, strength = 1): void =>
  d.seam(
    [
      [-half, z],
      [half, z],
    ],
    strength,
  );

/** Flaps behind the cylinders let the cooling air out all around the cowling. */
const GILLS = { from: -1.72, to: -1.5 };

function above(d: Drawing): void {
  camouflage(d, [-6, -2.7], [6, 6.5], (x, z) => (blotch(x, z) ? FADED : BLUE_GREY));
  wings(d, false);
  // After the summer of 1942 the star stands on both wings, with no red in it.
  for (const s of [1, -1]) star(d, w.on(s, 0.745, 0.47), 0.6, [0, -1], DISC);
  for (const z of [GILLS.from, GILLS.to, -1.1, -0.5]) cross(d, z, 0.7);
  for (let i = -4; i <= 4; i++)
    d.seam(
      [
        [i * 0.14, GILLS.from],
        [i * 0.14, GILLS.to],
      ],
      0.8,
    );
  for (let i = 0; i < 9; i++) {
    const z = 1.75 + i * 0.4;
    d.rivets([
      [-0.5, z],
      [0.5, z],
    ]);
    if (i % 3 === 1) cross(d, z, 0.5, 0.6);
  }
  d.seam([
    [0, 1.6],
    [0, 4.2],
  ]);
  d.fill(
    [
      [-0.33, -0.1],
      [0.33, -0.1],
      [0.3, 1.3],
      [-0.3, 1.3],
    ],
    '#25281f',
  );
  for (const s of [1, -1]) {
    d.chips([s * 0.95, 0.4], [0.35, 0.9], 150, random);
    d.chips([s * 3, wing.lead(0.5) + 0.03], [2.6, 0.05], 130, random);
  }
  d.chips([0, -2], [0.55, 0.3], 30, random);
}

function below(d: Drawing): void {
  d.fill(
    [
      [-6, -2.7],
      [6, -2.7],
      [6, 6.5],
      [-6, 6.5],
    ],
    BELLY,
  );
  wings(d, true);
  for (const s of [1, -1]) star(d, w.on(s, 0.745, 0.47), 0.6, [0, -1], DISC);
  for (const z of [GILLS.from, GILLS.to, -1.1, 0.95, 2.2]) cross(d, z, 0.6);
  // Windows in the floor, one on each side of the tank.
  for (const s of [1, -1]) {
    const pane: Point[] = [
      [s * 0.2, 0.18],
      [s * 0.44, 0.18],
      [s * 0.44, 0.6],
      [s * 0.2, 0.6],
    ];
    d.fill(pane, '#1d2325');
    outline(d, pane, 1.2);
    d.streak([s * 0.36, -1.1], [s * 0.38, 1.6], 0.16, '26,22,18', 0.9);
  }
  d.streak([0, -1.5], [0.05, 2.4], 0.3, '32,26,18', 0.8);
  // Opening of the tail cone for the hook.
  d.fill(
    [
      [-0.05, 5.1],
      [0.05, 5.1],
      [0.04, 5.5],
      [-0.04, 5.5],
    ],
    '#1d1f20',
  );
}

function side(d: Drawing, right: boolean): void {
  const s = right ? 1 : -1;
  const hull = (z: number) => stationAt(shape.fuselage, Math.min(5.45, Math.max(-1.9, z)));
  const border = (z: number): number => {
    const b = hull(z);
    return b.bottom + (z > 3.4 ? 0.3 : 0.27) * (b.top - b.bottom) + 0.03 * Math.sin(z * 5);
  };
  camouflage(d, [-2.7, -1.05], [6.5, 2.05], (z, y) =>
    y < border(z) ? BELLY : blotch(z + s, y * 1.6) ? FADED : BLUE_GREY,
  );
  for (const z of [GILLS.from, GILLS.to, -1.1, -0.35, 1.5, 2.3, 3.2, 4.1, 4.9])
    d.seam([
      [z, 1.2],
      [z, -1],
    ]);
  for (let i = 0; i < 11; i++)
    d.rivets([
      [1.3 + i * 0.36, 1.05 - i * 0.03],
      [1.3 + i * 0.36, -0.75 + i * 0.06],
    ]);
  for (const y of [0.55, 0.2, -0.15, -0.45])
    d.rivets(
      [
        [-1.05, y],
        [5.1, y * 0.35 + 0.28],
      ],
      0.07,
    );
  for (const y of [0.42, 0.1, -0.25])
    d.seam(
      [
        [GILLS.from, y],
        [GILLS.to, y],
      ],
      0.8,
    );
  // The well in which the wheel lies, open to the air.
  d.disc([-0.72, -0.26], 0.4, '#25292a');
  d.fill(
    [
      [-0.9, -0.5],
      [-0.54, -0.5],
      [-0.5, -0.82],
      [-0.94, -0.82],
    ],
    '#25292a',
  );
  star(d, [2.42, 0.2], 0.42, [0, 1], DISC);
  d.text('17', [1.62, 0.22], 0.42, WHITE);
  d.text('MF', [3.18, 0.24], 0.26, WHITE);
  d.text('U.S.MARINES', [4.28, 0.42], 0.11, BLACK, 0.9);
  d.text('F4F-4', [5.62, 1.02], 0.08, BLACK, 0.9);
  for (let i = 0; i < 6; i++)
    d.rivets([
      [4.75, 0.6 + i * 0.2],
      [5.95, 0.6 + i * 0.2],
    ]);
  // Stains of the exhausts and the oil, and paint worn off where boots and hands go.
  d.streak([-1.15, -0.62], [1.7, -0.55], 0.17, '22,19,16', 1);
  d.streak([-1.5, -0.1], [-0.1, -0.12], 0.3, '38,31,22', 0.4);
  d.chips([-1.9, 0.2], [0.35, 0.4], 30, random);
  d.chips([0.6, 0.72], [0.8, 0.1], 80, random);
}

export const paintWildcat: Painter = (view, d) => {
  if (view === 'above') above(d);
  else if (view === 'below') below(d);
  else side(d, view === 'right');
};
