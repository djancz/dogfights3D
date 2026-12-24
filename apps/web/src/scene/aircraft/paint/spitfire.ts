import { AIRCRAFT } from '@df3d/aircraft';
import { createRng } from '@df3d/shared';
import { SHAPES } from '../shapes.ts';
import { stationAt } from '../body.ts';
import { camouflage, type Drawing, type Extent, type Painter } from './sheet.ts';

export const SPITFIRE_EXTENT: Extent = {
  width: 11.6,
  length: 9.5,
  front: -3.2,
  top: 1.75,
  height: 2.75,
};

const EARTH = '#5f4f3c';
const GREEN = '#3f4633';
const SKY = '#a8b59d';
const RED = '#8f2f28';
const BLUE = '#1f2c4d';
const WHITE = '#d9d5c6';
const YELLOW = '#c79a2c';
const CODES = '#8f9691';

/** Bands of brown and green that run across wings and fuselage alike. */
const isEarth = (x: number, z: number): boolean =>
  Math.sin(z * 1.02 + x * 0.52 + 1.15 * Math.sin(x * 0.61 + 0.4)) +
    0.62 * Math.sin(x * 0.93 - z * 0.42 + 2.2) >
  0.05;

const shape = SHAPES.spitfire1a;
const wing = shape.wing;
const guns = AIRCRAFT.spitfire1a.guns;

/** Point of the wing at a span fraction and a chord fraction. */
const onWing = (side: number, t: number, c: number): [number, number] => [
  side * t * wing.halfSpan,
  wing.lead(t) + c * wing.chord(t),
];
const along = (side: number, t0: number, t1: number, c: number, n = 24): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => onWing(side, t0 + ((t1 - t0) * i) / n, c));
const across = (side: number, t: number, c0 = 0, c1 = 1): [number, number][] =>
  Array.from({ length: 9 }, (_, i) => onWing(side, t, c0 + ((c1 - c0) * i) / 8));

function wingPanels(d: Drawing, below: boolean): void {
  for (const s of [1, -1]) {
    d.seam(along(s, 0.1, 0.985, 0.24));
    d.rivets(along(s, 0.1, 0.985, 0.225));
    d.rivets(along(s, 0.1, 0.985, 0.255));
    d.seam(along(s, 0.1, 0.96, 0.62), 0.6);
    d.rivets(along(s, 0.1, 0.96, 0.605), 0.08);
    for (let i = 0; i < 19; i++) {
      const t = 0.12 + i * 0.046;
      d.rivets(across(s, t, 0.03, 0.77), 0.05);
      if (i % 3 === 0) d.seam(across(s, t, 0.24, 0.78), 0.7);
    }
    d.seam(across(s, 0.12, 0, 1));
    d.seam(across(s, 0.945, 0, 1));
    // Hatches over guns and ammunition.
    for (const g of guns) {
      if (Math.sign(g.x) !== s) continue;
      const t = Math.abs(g.x) / wing.halfSpan;
      const w = 0.018;
      d.seam([
        onWing(s, t - w, 0.3),
        onWing(s, t + w, 0.3),
        onWing(s, t + w, 0.58),
        onWing(s, t - w, 0.58),
        onWing(s, t - w, 0.3),
      ]);
      if (below)
        d.fill(
          [
            onWing(s, t - 0.004, 0.33),
            onWing(s, t + 0.004, 0.33),
            onWing(s, t + 0.004, 0.4),
            onWing(s, t - 0.004, 0.4),
          ],
          '#2b2c28',
        );
      // Doped fabric over the muzzles, torn by the first burst.
      d.fill(
        [
          onWing(s, t - 0.009, -0.01),
          onWing(s, t + 0.009, -0.01),
          onWing(s, t + 0.009, 0.035),
          onWing(s, t - 0.009, 0.035),
        ],
        RED,
      );
      if (below) d.streak(onWing(s, t, 0.36), onWing(s, t, 1.05), 0.05, '25,24,22', 0.5);
    }
  }
}

function roundel(d: Drawing, at: [number, number], rings: readonly [number, string][]): void {
  for (const [r, c] of rings) d.disc(at, r, c);
}

function above(d: Drawing): void {
  camouflage(d, [-5.7, -3.2], [5.7, 6.2], (x, z) => (isEarth(x, z) ? EARTH : GREEN));
  wingPanels(d, false);
  for (const s of [1, -1]) {
    roundel(
      d,
      [s * 4.05, wing.lead(0.72) + 0.52 * wing.chord(0.72)],
      [
        [0.71, BLUE],
        [0.285, RED],
      ],
    );
    // Boots and hands wear the root of the wing.
    d.chips([s * 0.75, 0.15], [0.35, 0.9], 90, random);
    d.chips([s * 2.6, wing.lead(0.45) + 0.02], [2.4, 0.05], 130, random);
  }
  // Cowling, tank cover and spine.
  for (const z of [-2.45, -1.12, -0.62])
    d.seam([
      [-0.5, z],
      [0.5, z],
    ]);
  d.seam(
    [
      [0, -2.45],
      [0, -1.12],
    ],
    0.6,
  );
  d.rivets([
    [-0.3, -2.4],
    [-0.3, -1.2],
  ]);
  d.rivets([
    [0.3, -2.4],
    [0.3, -1.2],
  ]);
  for (let i = 0; i < 9; i++) {
    const z = 1.35 + i * 0.42;
    d.rivets([
      [-0.45, z],
      [0.45, z],
    ]);
    if (i % 2)
      d.seam(
        [
          [-0.45, z],
          [0.45, z],
        ],
        0.5,
      );
  }
  // What shows through the glass: seat, floor and sides.
  d.fill(
    [
      [-0.29, -0.36],
      [0.29, -0.36],
      [0.3, 0.74],
      [-0.3, 0.74],
    ],
    '#23261f',
  );
  d.streak([0.18, -0.4], [0.32, -2.3], 0.12, '30,28,24', 0.25);
}

function below(d: Drawing): void {
  d.fill(
    [
      [-5.8, -3.2],
      [5.8, -3.2],
      [5.8, 6.3],
      [-5.8, 6.3],
    ],
    SKY,
  );
  wingPanels(d, true);
  for (const s of [1, -1]) {
    roundel(
      d,
      [s * 4.1, wing.lead(0.73) + 0.5 * wing.chord(0.73)],
      [
        [0.635, BLUE],
        [0.42, WHITE],
        [0.21, RED],
      ],
    );
    // Undercarriage doors and wheel wells.
    const leg: [number, number][] = [
      [s * 1.0, -0.35],
      [s * 2.45, -0.18],
      [s * 2.45, 0.02],
      [s * 1.0, -0.12],
    ];
    d.seam([...leg, leg[0]!]);
    d.disc([s * 2.62, 0.02], 0.3, '#4b5046');
    d.disc([s * 2.62, 0.02], 0.275, '#262624');
    d.disc([s * 2.62, 0.02], 0.12, '#34352f');
  }
  d.streak([0, -2.1], [0.05, 3.6], 0.3, '34,26,16', 0.85);
  d.streak([1.75, 0.8], [1.8, 1.9], 0.25, '34,30,22', 0.35);
  for (const z of [-2.45, -1.6, -1.12])
    d.seam([
      [-0.5, z],
      [0.5, z],
    ]);
  for (let i = 0; i < 10; i++)
    d.rivets([
      [-0.4, 1.3 + i * 0.4],
      [0.4, 1.3 + i * 0.4],
    ]);
}

function side(d: Drawing, right: boolean): void {
  const s = right ? 1 : -1;
  // The border between camouflage and sky follows the lower third of the body.
  const border = (z: number): number => {
    const b = stationAt(shape.fuselage, Math.min(5.3, Math.max(-2.5, z)));
    return z > 4.3 ? 0.02 : b.bottom + 0.27 * (b.top - b.bottom);
  };
  camouflage(d, [-3.2, -1], [6.3, 1.75], (z, y) =>
    y < border(z) ? SKY : isEarth(s * 0.45, z + y * 0.55 * s) ? EARTH : GREEN,
  );
  // Sky band around the tail.
  d.fill(
    [
      [3.42, 0.6],
      [3.87, 0.6],
      [3.87, -0.5],
      [3.42, -0.5],
    ],
    SKY,
  );
  for (const z of [-2.45, -1.12, -0.62, 1.3, 2.3, 3.3, 4.25])
    d.seam([
      [z, 0.75],
      [z, -0.75],
    ]);
  for (let i = 0; i < 11; i++)
    d.rivets([
      [1.05 + i * 0.34, 0.6],
      [1.05 + i * 0.34, -0.6],
    ]);
  for (const y of [0.3, 0.05, -0.22])
    d.rivets(
      [
        [1.3, y],
        [4.8, y * 0.55 + 0.05],
      ],
      0.07,
    );
  d.seam([
    [-2.45, 0.02],
    [-1.12, 0.02],
  ]);
  d.seam([
    [-2.45, -0.3],
    [-1.12, -0.36],
  ]);
  // Fasteners of the cowling.
  for (const z of [-2.3, -1.95, -1.6, -1.25])
    for (const y of [0.05, -0.27]) d.disc([z, y], 0.013, 'rgba(20,20,18,0.6)');
  if (!right)
    d.seam([
      [-0.02, 0.5],
      [-0.02, -0.02],
      [0.56, -0.02],
      [0.56, 0.5],
    ]);
  roundel(
    d,
    [2, 0.03],
    [
      [0.62, YELLOW],
      [0.445, BLUE],
      [0.27, WHITE],
      [0.135, RED],
    ],
  );
  // Squadron letters, and those of the aircraft behind the roundel.
  d.text('DF', [right ? 0.95 : 0.98, 0.02], 0.56, CODES);
  d.text('K', [2.98, 0.06], 0.52, CODES);
  d.text('N3171', [4.18, 0.18], 0.1, '#17181a', 0.85);
  // Fin flash and rudder.
  const flash = (z: number, w: number, c: string): void =>
    d.fill(
      [
        [z, 0.52],
        [z + w, 0.52],
        [z + w, 1.14],
        [z, 1.14],
      ],
      c,
    );
  flash(4.78, 0.18, RED);
  flash(4.96, 0.18, WHITE);
  flash(5.14, 0.18, BLUE);
  for (let i = 0; i < 5; i++)
    d.rivets([
      [4.7, 0.45 + i * 0.2],
      [5.35, 0.45 + i * 0.2],
    ]);
  // Soot from the exhausts, darkest right behind them.
  d.streak([-1.5, 0.15], [1.3, 0.12], 0.17, '18,16,15', 1);
  d.streak([-1.1, 0.13], [0.2, 0.12], 0.09, '120,104,84', 0.35);
  d.chips([-1.75, 0.03], [0.65, 0.04], 40, random);
  d.chips([-0.05, 0.42], [0.5, 0.06], 40, random);
}

const rng = createRng(3171);
const random = (): number => rng.next();

export const paintSpitfire: Painter = (view, d) => {
  if (view === 'above') above(d);
  else if (view === 'below') below(d);
  else side(d, view === 'right');
};
