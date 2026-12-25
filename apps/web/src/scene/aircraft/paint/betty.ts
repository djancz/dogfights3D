import { createRng } from '@df3d/shared';
import { stationAt } from '../body.ts';
import { SHAPES } from '../shapes.ts';
import { guide, outline } from './marks.ts';
import { camouflage, type Drawing, type Extent, type Painter } from './sheet.ts';

export const BETTY_EXTENT: Extent = {
  width: 25.6,
  length: 20.8,
  front: -8.4,
  top: 4.1,
  height: 6,
};

/** Dark green and brown in soft clouds over grey, as the land-based units wore them in 1942. */
const GREEN = '#3b4735';
const BROWN = '#5e4d39';
const LIGHT = '#8c8f86';
const RED = '#962a21';
const PANE = '#222a2c';
const WHITE = '#cfcdc2';

const shape = SHAPES.g4m1;
const w = guide(shape.wing);
const h = guide(shape.tailplane);
const rng = createRng(1441);
const random = (): number => rng.next();

const isBrown = (a: number, b: number): boolean =>
  Math.sin(a * 0.95 + 1.6 * Math.sin(b * 0.9)) +
    Math.sin(b * 1.25 - a * 0.6) +
    0.7 * Math.sin(a * 2.9 + b * 2.3) >
  0.45;

function wings(d: Drawing, below: boolean): void {
  for (const s of [1, -1]) {
    for (const c of [0.14, 0.38, 0.64]) {
      d.seam(w.along(s, 0.1, 0.97, c), 0.9);
      d.rivets(w.along(s, 0.1, 0.97, c - 0.012), 0.08);
      d.rivets(w.along(s, 0.1, 0.97, c + 0.012), 0.08);
    }
    for (let i = 0; i < 26; i++) {
      const t = 0.11 + i * 0.034;
      d.rivets(w.across(s, t, 0.02, 0.77), 0.08);
      if (i % 3 === 0) d.seam(w.across(s, t, 0, 0.78), 0.8);
    }
    // Lids of the tanks between the spars.
    for (const t of [0.15, 0.36, 0.46]) outline(d, w.hatch(s, t, t + 0.055, 0.2, 0.36));
    d.disc(w.on(s, 0.72, 0.46), 0.98, RED);
    const x = s * 3.05;
    d.streak([x - 0.55, -2.4], [x - 0.6, 2.4], 0.24, '16,15,14', 0.9);
    d.streak([x + 0.55, -2.4], [x + 0.6, 2.4], 0.24, '16,15,14', 0.9);
    if (below) {
      outline(d, [
        [x - 0.42, -1.6],
        [x + 0.42, -1.6],
        [x + 0.36, 0.8],
        [x - 0.36, 0.8],
      ]);
      d.seam([
        [x, -1.6],
        [x, 0.8],
      ]);
    }
    for (let i = 1; i < 9; i++) d.rivets(h.across(s, i * 0.11, 0.04, 0.6), 0.08);
    d.seam(h.along(s, 0.05, 0.94, 0.3), 0.7);
  }
}

const over = (d: Drawing, z: number, half: number): void => {
  d.seam([
    [-half, z],
    [half, z],
  ]);
  d.rivets(
    [
      [-half, z + 0.05],
      [half, z + 0.05],
    ],
    0.08,
  );
};

/** Dark behind the glass of the nose. */
const bulkhead = (d: Drawing): void =>
  d.fill(
    [
      [-0.95, -6.9],
      [0.95, -6.9],
      [0.95, -6.52],
      [-0.95, -6.52],
    ],
    '#23282a',
  );

function above(d: Drawing): void {
  camouflage(d, [-12.8, -8.4], [12.8, 12.4], (x, z) => (isBrown(x, z) ? BROWN : GREEN), 0.06);
  wings(d, false);
  for (let i = 0; i < 14; i++) over(d, -2.2 + i * 0.98, 1.05);
  // The windows over the heads of the pilots.
  for (const [from, to] of [
    [-5.92, -5.5],
    [-5.4, -4.9],
    [-4.8, -4.3],
    [-4.2, -3.7],
  ] as const)
    for (const s of [1, -1])
      d.fill(
        [
          [s * 0.05, from],
          [s * 0.7, from],
          [s * 0.7, to],
          [s * 0.05, to],
        ],
        PANE,
      );
  for (const s of [1, -1]) {
    d.chips([s * 1.6, -0.6], [0.6, 1.6], 120, random);
    d.chips([s * 6, shape.wing.lead(0.5) + 0.05], [5.4, 0.08], 190, random);
  }
  bulkhead(d);
}

function below(d: Drawing): void {
  d.fill(
    [
      [-12.8, -8.4],
      [12.8, -8.4],
      [12.8, 12.4],
      [-12.8, 12.4],
    ],
    LIGHT,
  );
  wings(d, true);
  for (const z of [-5.6, -4.4, -3.2, 3.6, 5, 6.6, 8.2, 9.8]) over(d, z, 1);
  // The bay is open below; early aircraft had no doors, only a fairing in their place.
  d.fill(
    [
      [-0.62, -2.5],
      [0.62, -2.5],
      [0.62, 2.7],
      [-0.62, 2.7],
    ],
    '#3a3d39',
  );
  outline(d, [
    [-0.62, -2.5],
    [0.62, -2.5],
    [0.62, 2.7],
    [-0.62, 2.7],
  ]);
  d.streak([0, 2.7], [0.1, 9], 0.5, '32,26,18', 0.7);
  bulkhead(d);
}

function side(d: Drawing, right: boolean): void {
  const border = (z: number): number => {
    const b = stationAt(shape.fuselage, Math.min(11.7, Math.max(-6.5, z)));
    return b.bottom + 0.34 * (b.top - b.bottom);
  };
  camouflage(
    d,
    [-8.4, -1.9],
    [12.4, 4.1],
    (z, y) => (y < border(z) ? LIGHT : isBrown(right ? 0.8 : -0.8, z + y * 0.4) ? BROWN : GREEN),
    0.06,
  );
  for (let i = 0; i < 17; i++) {
    const z = -5.8 + i * 0.98;
    d.seam([
      [z, 1.2],
      [z, -1.3],
    ]);
    d.rivets(
      [
        [z + 0.05, 1.15],
        [z + 0.05, -1.2],
      ],
      0.08,
    );
  }
  for (const y of [0.8, 0.25, -0.45])
    d.rivets(
      [
        [-6.4, y],
        [10.4, y * 0.6 + 0.22],
      ],
      0.095,
    );
  const pane = (z: number, y: number, wide: number, high: number): void =>
    d.fill(
      [
        [z, y],
        [z + wide, y],
        [z + wide, y + high],
        [z, y + high],
      ],
      PANE,
    );
  for (const z of [-5.9, -5.38, -4.78, -4.18]) pane(z, 1.06, 0.44, 0.4);
  pane(-3.3, 0.35, 0.4, 0.3);
  pane(-1.2, 0.4, 0.4, 0.3);
  pane(5.4, 0.35, 0.36, 0.28);
  d.disc([7, 0.2], 0.62, RED);
  d.text('361', [10.7, 2.55], 0.52, WHITE, 0.85);
  const fin = shape.fin;
  for (let i = 1; i < 8; i++) {
    const t = i * 0.12;
    const y = shape.finBase + t * fin.halfSpan;
    d.rivets(
      [
        [fin.lead(t) + 0.05, y],
        [fin.lead(t) + fin.chord(t) * 0.56, y],
      ],
      0.08,
    );
  }
  d.chips([-2, 1.05], [3, 0.12], 70, random);
}

export const paintBetty: Painter = (view, d) => {
  if (view === 'above') above(d);
  else if (view === 'below') below(d);
  else side(d, view === 'right');
};
