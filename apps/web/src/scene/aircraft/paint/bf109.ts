import { createRng } from '@df3d/shared';
import { stationAt } from '../body.ts';
import { SHAPES } from '../shapes.ts';
import { cross, guide, outline, zigzag } from './marks.ts';
import { camouflage, type Drawing, type Extent, type Painter } from './sheet.ts';

export const MESSERSCHMITT_EXTENT: Extent = {
  width: 10.3,
  length: 9.1,
  front: -2.95,
  top: 1.6,
  height: 2.5,
};

/** RLM 71, 02 and 65, and the yellow of the late summer of 1940. */
const DARK = '#3d4537';
const GREY = '#66695a';
const LIGHT = '#94a8ae';
const YELLOW = '#c49a2c';
const BLACK = '#17191a';

const shape = SHAPES.bf109e4;
const w = guide(shape.wing);
const h = guide(shape.tailplane);
const rng = createRng(1304);
const random = (): number => rng.next();

/** Splinter pattern: straight borders with sharp corners. */
const isDark = (x: number, z: number): boolean =>
  zigzag(z * 0.17 + x * 0.115 + 0.14 * zigzag(x * 0.31 + z * 0.09)) +
    0.55 * zigzag(x * 0.21 - z * 0.1 + 0.3) >
  0;

function wings(d: Drawing, below: boolean): void {
  for (const s of [1, -1]) {
    d.seam(w.along(s, 0.1, 0.97, 0.42));
    d.rivets(w.along(s, 0.1, 0.97, 0.405));
    d.rivets(w.along(s, 0.1, 0.97, 0.435));
    d.seam(w.along(s, 0.1, 0.97, 0.12), 0.5);
    // Slat along the outer half of the leading edge.
    d.seam(w.along(s, 0.535, 0.965, 0.155), 1.5);
    d.seam(w.across(s, 0.535, 0, 0.155), 1.5);
    d.seam(w.across(s, 0.965, 0, 0.155), 1.5);
    for (let i = 0; i < 17; i++) {
      const t = 0.12 + i * 0.051;
      d.rivets(w.across(s, t, 0.02, 0.75), 0.05);
      if (i % 3 === 0) d.seam(w.across(s, t, 0.16, 0.76), 0.7);
    }
    d.seam(w.across(s, 0.115));
    d.seam(w.across(s, 0.96));
    outline(d, w.hatch(s, 0.44, 0.515, 0.2, 0.4));
    outline(d, w.hatch(s, 0.44, 0.515, 0.44, 0.62), 0.8);
    if (below) {
      // Drum of the cannon bulges out; the leg folds outwards into the wing.
      d.disc(w.on(s, 0.476, 0.3), 0.17, 'rgba(120,138,144,0.9)');
      outline(d, w.hatch(s, 0.16, 0.44, 0.2, 0.36));
      d.disc(w.on(s, 0.4, 0.3), 0.3, '#5b6668');
      d.disc(w.on(s, 0.4, 0.3), 0.275, '#262725');
      d.disc(w.on(s, 0.4, 0.3), 0.12, '#363832');
      d.streak(w.on(s, 0.476, 0.42), w.on(s, 0.476, 1.2), 0.1, '25,24,22', 0.6);
      d.streak(w.on(s, 0.29, 0.72), w.on(s, 0.29, 1.4), 0.3, '30,28,24', 0.35);
    }
    for (let i = 1; i < 7; i++) d.rivets(h.across(s, i * 0.14, 0.05, 0.6), 0.05);
    d.seam(h.along(s, 0.05, 0.95, 0.3), 0.5);
  }
}

function above(d: Drawing): void {
  camouflage(d, [-5.1, -2.95], [5.1, 6.1], (x, z) => (isDark(x, z) ? DARK : GREY));
  wings(d, false);
  // Yellow nose, so that friends know each other at a glance.
  d.fill(
    [
      [-0.6, -2.5],
      [0.6, -2.5],
      [0.6, -0.98],
      [-0.6, -0.98],
    ],
    YELLOW,
  );
  for (const s of [1, -1]) {
    cross(d, w.on(s, 0.735, 0.46), 1.02, 0.25, 0.045);
    d.streak([s * 0.13, -1.95], [s * 0.15, -0.6], 0.06, '20,18,16', 0.9);
    d.chips([s * 0.68, 0.1], [0.3, 0.8], 90, random);
    d.chips([s * 2.6, shape.wing.lead(0.52) + 0.03], [2.2, 0.05], 110, random);
  }
  for (const z of [-2.28, -0.98, -0.55])
    d.seam([
      [-0.5, z],
      [0.5, z],
    ]);
  d.seam(
    [
      [0, -2.28],
      [0, -0.98],
    ],
    0.7,
  );
  for (let i = 0; i < 9; i++) {
    const z = 1.45 + i * 0.41;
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
      [-5.15, -2.95],
      [5.15, -2.95],
      [5.15, 6.1],
      [-5.15, 6.1],
    ],
    LIGHT,
  );
  wings(d, true);
  d.fill(
    [
      [-0.6, -2.5],
      [0.6, -2.5],
      [0.6, -0.98],
      [-0.6, -0.98],
    ],
    YELLOW,
  );
  for (const s of [1, -1]) cross(d, w.on(s, 0.73, 0.48), 1.2, 0.27, 0.085);
  for (const z of [-2.28, -0.98, -0.55, 1.45, 2.27, 3.09, 3.91])
    d.seam([
      [-0.5, z],
      [0.5, z],
    ]);
  d.streak([0, -1.2], [0.04, 3.4], 0.3, '32,25,16', 0.9);
}

function side(d: Drawing, right: boolean): void {
  // Dark colours only on the spine; the light sides are dabbed over with grey.
  const border = (z: number): number => {
    const b = stationAt(shape.fuselage, Math.min(5.1, Math.max(-2.3, z)));
    return b.bottom + 0.74 * (b.top - b.bottom);
  };
  camouflage(d, [-2.95, -0.9], [6.15, 1.6], (z, y) => {
    const tail = z > 4.35 && y > 0.36;
    if (!tail && y < border(z)) return LIGHT;
    return tail ? LIGHT : isDark(right ? 0.4 : -0.4, z) ? DARK : GREY;
  });
  const g = d.colour;
  for (let i = 0; i < 620; i++) {
    const z = -0.6 + random() * 6.3;
    const b = stationAt(shape.fuselage, Math.min(5.1, z));
    const y =
      z > 4.5 ? 0.3 + random() * 1.1 : b.bottom + (0.22 + 0.55 * random()) * (b.top - b.bottom);
    const [x, v] = d.place(z, y);
    const r = (0.03 + 0.07 * random()) * d.scale;
    const s = g.createRadialGradient(x, v, 0, x, v, r);
    const tone = random() < 0.5 ? '102,105,90' : '70,78,64';
    s.addColorStop(0, `rgba(${tone},${0.34 * random() + 0.08})`);
    s.addColorStop(1, `rgba(${tone},0)`);
    g.fillStyle = s;
    g.fillRect(x - r, v - r, r * 2, r * 2);
  }
  d.fill(
    [
      [-2.5, 0.7],
      [-0.98, 0.7],
      [-0.98, -0.9],
      [-2.5, -0.9],
    ],
    YELLOW,
  );
  // Yellow rudder.
  const fin = shape.fin;
  const edge = Array.from({ length: 13 }, (_, i) => i / 12);
  d.fill(
    [
      ...edge.map((t): [number, number] => [
        fin.lead(t) + shape.hinge.rudder * fin.chord(t),
        shape.finBase + t * fin.halfSpan,
      ]),
      [6.1, 1.5],
      [6.1, -0.2],
    ],
    YELLOW,
  );
  for (const z of [-2.28, -0.98, -0.55, 0.72, 1.45, 2.27, 3.09, 3.91, 4.5])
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
    [-2.28, 0.13],
    [-0.98, 0.16],
  ]);
  d.seam([
    [-2.28, -0.32],
    [-0.98, -0.36],
  ]);
  cross(d, [2.2, 0.03], 0.84, 0.2, 0.058);
  // Number of the pilot in front of the cross, bar of the second group behind it.
  const digit = (at: number, size: number, c: string): void =>
    d.text('7', [at, 0.03], size, c, 0.9);
  digit(1.22, 0.64, BLACK);
  digit(1.22, 0.56, YELLOW);
  const bar = (z0: number, z1: number, k: number, c: string): void =>
    d.fill(
      [
        [z0 - k, 0.1 + k],
        [z1 + k, 0.1 + k],
        [z1 + k, 0.01 - k],
        [z0 - k, 0.01 - k],
      ],
      c,
    );
  bar(2.86, 3.42, 0.022, BLACK);
  bar(2.86, 3.42, 0, YELLOW);
  d.text('1304', [4.75, 0.95], 0.085, BLACK, 0.85);
  if (!right)
    d.seam([
      [1.55, 0.36],
      [1.95, 0.34],
    ]);
  d.streak([-1.55, -0.21], [1.5, -0.3], 0.15, '18,16,15', 1);
  d.streak([-1.0, -0.22], [0.3, -0.26], 0.08, '122,108,92', 0.35);
  d.chips([-1.6, 0.14], [0.65, 0.05], 45, random);
  d.chips([0.2, 0.44], [0.5, 0.05], 35, random);
}

export const paintMesserschmitt: Painter = (view, d) => {
  if (view === 'above') above(d);
  else if (view === 'below') below(d);
  else side(d, view === 'right');
};
