import { createRng } from '@df3d/shared';
import { stationAt } from '../body.ts';
import { SHAPES } from '../shapes.ts';
import { cross, guide, outline, zigzag } from './marks.ts';
import { camouflage, type Drawing, type Extent, type Painter } from './sheet.ts';

export const HEINKEL_EXTENT: Extent = {
  width: 23.2,
  length: 17.3,
  front: -6.9,
  top: 3.3,
  height: 5,
};

/** RLM 70, 71 and 65. */
const DARK = '#2e3831';
const GREEN = '#3f4a39';
const LIGHT = '#8fa4ab';
const BLACK = '#17191a';
const YELLOW = '#c49a2c';
const PANE = '#20282b';

const shape = SHAPES.he111h3;
const w = guide(shape.wing);
const h = guide(shape.tailplane);
const rng = createRng(111);
const random = (): number => rng.next();

const isDark = (x: number, z: number): boolean =>
  zigzag(z * 0.085 + x * 0.06 + 0.13 * zigzag(x * 0.15 + z * 0.05)) +
    0.5 * zigzag(x * 0.105 - z * 0.055 + 0.15) >
  0;

function wings(d: Drawing, below: boolean): void {
  for (const s of [1, -1]) {
    for (const c of [0.16, 0.4, 0.66]) {
      d.seam(w.along(s, 0.08, 0.98, c), 0.9);
      d.rivets(w.along(s, 0.08, 0.98, c - 0.012), 0.075);
      d.rivets(w.along(s, 0.08, 0.98, c + 0.012), 0.075);
    }
    for (let i = 0; i < 27; i++) {
      const t = 0.09 + i * 0.033;
      d.rivets(w.across(s, t, 0.02, 0.77), 0.075);
      if (i % 3 === 0) d.seam(w.across(s, t, 0, 0.78), 0.8);
    }
    // Fillers of the wing tanks.
    outline(d, w.hatch(s, 0.115, 0.16, 0.22, 0.34));
    outline(d, w.hatch(s, 0.36, 0.44, 0.2, 0.36));
    d.disc(w.on(s, 0.14, 0.28), 0.07, YELLOW);
    if (below) {
      outline(d, w.hatch(s, 0.2, 0.26, 0.2, 0.86));
      d.seam(w.across(s, 0.23, 0.2, 0.86));
      d.streak(w.on(s, 0.23, 0.3), w.on(s, 0.23, 1.5), 0.5, '26,23,20', 0.6);
    }
    d.streak(w.on(s, 0.187, 0.05), w.on(s, 0.187, 1.3), 0.17, '16,15,14', 1);
    d.streak(w.on(s, 0.272, 0.05), w.on(s, 0.272, 1.3), 0.17, '16,15,14', 1);
    for (let i = 1; i < 9; i++) d.rivets(h.across(s, i * 0.11, 0.04, 0.6), 0.08);
    d.seam(h.along(s, 0.05, 0.96, 0.3), 0.7);
  }
}

/** Front bulkhead behind the glass: dark, as every inside is. */
const bulkhead = (d: Drawing): void =>
  d.fill(
    [
      [-0.9, -4.9],
      [0.9, -4.9],
      [0.9, -4.535],
      [-0.9, -4.535],
    ],
    '#23282a',
  );

function above(d: Drawing): void {
  camouflage(d, [-11.6, -6.9], [11.6, 10.4], (x, z) => (isDark(x, z) ? DARK : GREEN), 0.05);
  wings(d, false);
  for (const s of [1, -1]) {
    cross(d, w.on(s, 0.74, 0.46), 1.5, 0.36, 0.065);
    d.chips([s * 1.2, -0.6], [0.4, 1.6], 90, random);
    d.chips([s * 5, shape.wing.lead(0.45) + 0.04], [5, 0.07], 150, random);
  }
  for (let i = 0; i < 15; i++) {
    const z = -4.1 + i * 0.95;
    d.seam([
      [-0.95, z],
      [0.95, z],
    ]);
    d.rivets(
      [
        [-0.95, z + 0.04],
        [0.95, z + 0.04],
      ],
      0.075,
    );
  }
  // Opening of the upper gunner.
  d.fill(
    [
      [-0.38, 0.45],
      [0.38, 0.45],
      [0.38, 1.75],
      [-0.38, 1.75],
    ],
    '#1c2021',
  );
  bulkhead(d);
}

function below(d: Drawing): void {
  d.fill(
    [
      [-11.6, -6.9],
      [11.6, -6.9],
      [11.6, 10.4],
      [-11.6, 10.4],
    ],
    LIGHT,
  );
  wings(d, true);
  for (const s of [1, -1]) cross(d, w.on(s, 0.73, 0.46), 1.95, 0.42, 0.13);
  // Bomb doors on both sides of the walkway.
  for (const s of [1, -1])
    for (let i = 0; i < 2; i++) {
      const z = -2.7 + i * 1.05;
      outline(d, [
        [s * 0.12, z],
        [s * 0.7, z],
        [s * 0.7, z + 0.95],
        [s * 0.12, z + 0.95],
      ]);
    }
  for (let i = 0; i < 9; i++) {
    const z = -4.1 + i * 1.5;
    d.seam([
      [-0.95, z],
      [0.95, z],
    ]);
  }
  // Panes of the gondola.
  for (const s of [1, -1])
    d.fill(
      [
        [s * 0.06, 2.35],
        [s * 0.3, 2.35],
        [s * 0.2, 2.95],
        [s * 0.06, 2.95],
      ],
      PANE,
    );
  d.streak([0, 0.4], [0.1, 6.4], 0.4, '32,26,18', 0.7);
  bulkhead(d);
}

function side(d: Drawing, right: boolean): void {
  const border = (z: number): number => {
    const b = stationAt(shape.fuselage, Math.min(9.5, Math.max(-4.5, z)));
    return b.bottom + 0.4 * (b.top - b.bottom);
  };
  // The engines are lower than the hull and have a border of their own.
  camouflage(
    d,
    [-6.9, -1.7],
    [10.4, 3.3],
    (z, y) => (y < border(z) ? LIGHT : isDark(right ? 0.8 : -0.8, z) ? DARK : GREEN),
    0.05,
  );
  for (let i = 0; i < 15; i++) {
    const z = -4.1 + i * 0.95;
    d.seam([
      [z, 1.1],
      [z, -1.5],
    ]);
    d.rivets(
      [
        [z + 0.04, 1.05],
        [z + 0.04, -0.95],
      ],
      0.075,
    );
  }
  for (const y of [0.72, 0.2, -0.4])
    d.rivets(
      [
        [-4.5, y],
        [8.6, y * 0.6 + 0.2],
      ],
      0.09,
    );
  // Windows of the cabin and of the gunners at the sides and below.
  const pane = (z: number, y: number, wide: number, high: number): void => {
    d.fill(
      [
        [z - 0.03, y - 0.03],
        [z + wide + 0.03, y - 0.03],
        [z + wide + 0.03, y + high + 0.03],
        [z - 0.03, y + high + 0.03],
      ],
      '#525d50',
    );
    d.fill(
      [
        [z, y],
        [z + wide, y],
        [z + wide, y + high],
        [z, y + high],
      ],
      PANE,
    );
  };
  pane(-4.3, 0.42, 0.42, 0.3);
  pane(-3.7, 0.42, 0.42, 0.3);
  pane(1.35, 0.28, 0.72, 0.42);
  pane(0.55, 0.38, 0.4, 0.28);
  pane(0.25, -1.24, 0.42, 0.26);
  pane(0.8, -1.26, 0.5, 0.26);
  pane(1.5, -1.24, 0.5, 0.26);
  cross(d, [4.15, 0.16], 0.98, 0.24, 0.075);
  // Wing and squadron codes read from left to right on both sides.
  const front = 2.95;
  const back = 5.35;
  const size = 0.62;
  d.text('D3', [right ? back : front, 0.17], size, BLACK, 0.82);
  const pair = right ? front : back;
  d.text('F', [pair + (right ? 0.24 : -0.24), 0.17], size, YELLOW, 0.82);
  d.text('K', [pair + (right ? -0.24 : 0.24), 0.17], size, BLACK, 0.82);
  const fin = shape.fin;
  for (let i = 1; i < 8; i++) {
    const t = i * 0.12;
    const y = shape.finBase + t * fin.halfSpan;
    d.rivets(
      [
        [fin.lead(t) + 0.05, y],
        [fin.lead(t) + fin.chord(t) * 0.54, y],
      ],
      0.075,
    );
  }
  d.text('5601', [8.0, 1.9], 0.13, '#8b9490', 0.85);
  d.chips([-2, 0.9], [2.4, 0.1], 60, random);
}

export const paintHeinkel: Painter = (view, d) => {
  if (view === 'above') above(d);
  else if (view === 'below') below(d);
  else side(d, view === 'right');
};
