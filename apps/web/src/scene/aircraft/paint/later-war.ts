import { createRng } from '@df3d/shared';
import { stationAt } from '../body.ts';
import { SHAPES } from '../shapes.ts';
import { guide, mottle, openCross, star, zigzag } from './marks.ts';
import { finStripes, servicePaint } from './service.ts';
import { BELLY, BLUE_GREY, DISC, FADED } from './wildcat.ts';

const corsair = guide(SHAPES.f4u1.wing);
const bleached = (a: number, b: number): boolean =>
  Math.sin(a * 2.1 + 1.6 * Math.sin(b * 1.7)) + Math.sin(b * 2.6 + a * 0.8) > 0.55;

/** The marines' two colours of early 1943, with a number of its own. */
export const CORSAIR_PAINT = servicePaint({
  id: 'f4u1',
  front: -3.5,
  back: 6.6,
  top: 2.2,
  height: 3.6,
  upper: (x, z) => (bleached(x, z) ? FADED : BLUE_GREY),
  lower: BELLY,
  side: (z, y) => (bleached(z, y) ? FADED : BLUE_GREY),
  border: () => 0.3,
  frames: [-1.85, -1.05, -0.35, 0.4, 2.1, 2.9, 3.7, 4.5],
  spars: [0.2, 0.42, 0.66],
  soot: { from: [-1.4, -0.5], to: [1.1, -0.58] },
  wells: { from: 0.3, to: 0.3, chord: 0.5, wheel: 0.42 },
  marks: (view, d) => {
    if (view === 'above' || view === 'below') {
      // One star above on the left, one below on the right.
      const s = view === 'above' ? -1 : 1;
      star(d, corsair.on(s, 0.72, 0.46), 0.72, [0, -1], DISC);
      // Tape over the seams of the tank ahead of the pilot, which used to leak.
      if (view === 'above')
        for (const z of [-0.95, -0.35])
          d.fill(
            [
              [-0.5, z],
              [0.5, z],
              [0.5, z + 0.07],
              [-0.5, z + 0.07],
            ],
            '#a9aca6',
          );
      return;
    }
    star(d, [3.0, 0.12], 0.46, [0, 1], DISC);
    d.text('17', [view === 'right' ? 1.95 : 1.98, 0.14], 0.5, '#d6d5ca');
  },
});

const hayabusa = guide(SHAPES.ki43.wing);
const LEAF = '#3d4a33';
const LEAF_FADED = '#49563c';
const ASH = '#9aa096';
const SUN = '#a22c28';

/** Dark green over grey, as the army repainted them in the field. */
export const HAYABUSA_PAINT = servicePaint({
  id: 'ki43',
  front: -3.1,
  back: 6.1,
  top: 1.8,
  height: 2.9,
  upper: (x, z) => (bleached(x * 1.3, z) ? LEAF_FADED : LEAF),
  lower: ASH,
  side: (z, y) => (bleached(z, y * 2) ? LEAF_FADED : LEAF),
  border: () => 0.32,
  frames: [-1.35, -0.6, 0.7, 1.5, 2.3, 3.1, 3.9, 4.6],
  spars: [0.14, 0.36, 0.64],
  soot: { from: [-1.0, -0.32], to: [1.2, -0.38] },
  wells: { from: 0.12, to: 0.33, chord: 0.3, wheel: 0.3 },
  marks: (view, d) => {
    if (view === 'above' || view === 'below') {
      for (const s of [1, -1]) {
        // Yellow along the leading edge tells friends apart.
        if (view === 'above') d.fill(hayabusa.hatch(s, 0.18, 0.5, 0, 0.09), '#c1962f');
        d.disc(hayabusa.on(s, 0.72, 0.46), 0.52, SUN);
      }
      return;
    }
    // A white band around the hull marked the aircraft at the front.
    d.fill(
      [
        [3.35, 0.8],
        [3.62, 0.8],
        [3.62, -0.6],
        [3.35, -0.6],
      ],
      '#d5d3c8',
    );
    finStripes(d, 'ki43', 0.62, 0.72, '#d5d3c8', 0.3, 0.85);
  },
});

const DARK = '#454b48';
const GREY = '#666a6e';
const LIGHT = '#93a3a8';
const BLACK = '#17191a';
const splinter = (x: number, z: number): boolean =>
  zigzag(z * 0.15 + x * 0.11 + 0.15 * zigzag(x * 0.28 - z * 0.1) + 0.2) +
    0.5 * zigzag(x * 0.22 - z * 0.08) >
  0;

/** Spots of darker grey sprayed over the light sides. */
function spots(d: Parameters<typeof mottle>[0], id: 'fw190a8' | 'me262', from: number, to: number) {
  const { fuselage } = SHAPES[id];
  const rng = createRng(id === 'me262' ? 262 : 190);
  const random = (): number => rng.next();
  mottle(
    d,
    520,
    () => {
      const z = from + random() * (to - from);
      const b = stationAt(fuselage, z);
      return [z, b.bottom + (0.25 + 0.5 * random()) * (b.top - b.bottom)];
    },
    ['84,90,92', '70,76,74'],
    [0.04, 0.1],
    [0.08, 0.3],
    random,
  );
}

const wuerger = guide(SHAPES.fw190a8.wing);

export const WUERGER_PAINT = servicePaint({
  id: 'fw190a8',
  front: -3.4,
  back: 5.85,
  top: 1.85,
  height: 3,
  upper: (x, z) => (splinter(x, z) ? DARK : GREY),
  lower: LIGHT,
  side: (z, y, right) => (splinter(right ? y : -y, z) ? DARK : GREY),
  border: (z) => (z < -1.4 ? 0.45 : 0.72),
  frames: [-1.45, -0.55, 0.9, 1.7, 2.5, 3.3, 4.1],
  spars: [0.16, 0.38, 0.66],
  soot: { from: [-1.15, -0.05], to: [1.6, -0.1] },
  wells: { from: 0.11, to: 0.36, chord: 0.26, wheel: 0.36 },
  marks: (view, d) => {
    if (view === 'above' || view === 'below') {
      for (const s of [1, -1]) openCross(d, wuerger.on(s, 0.72, 0.46), 1, 0.25, 0.05);
      return;
    }
    spots(d, 'fw190a8', -0.8, 4.9);
    openCross(d, [2.35, 0.08], 0.78, 0.2, 0.05);
    d.text('4', [1.2, 0.1], 0.5, '#d5d3c8', 0.9);
    // Band of the defence of the Reich.
    d.fill(
      [
        [3.45, 0.8],
        [3.95, 0.8],
        [3.95, -0.6],
        [3.45, -0.6],
      ],
      '#8d2f28',
    );
  },
});

const schwalbe = guide(SHAPES.me262.wing);
const LEAF_GREEN = '#4f5b41';
const BROWN = '#5e5746';

export const SCHWALBE_PAINT = servicePaint({
  id: 'me262',
  front: -5.4,
  back: 5.7,
  top: 2.3,
  height: 4,
  upper: (x, z) => (splinter(x * 0.8, z * 0.8) ? BROWN : LEAF_GREEN),
  lower: LIGHT,
  side: (z, y, right) => (splinter(right ? y : -y, z * 0.8) ? BROWN : LEAF_GREEN),
  border: () => 0.6,
  frames: [-4.2, -2.6, -1.5, 1.2, 2.0, 2.8, 3.6],
  spars: [0.14, 0.4, 0.7],
  soot: null,
  wells: { from: 0.05, to: 0.22, chord: 0.62, wheel: 0.4 },
  marks: (view, d) => {
    if (view === 'above' || view === 'below') {
      for (const s of [1, -1]) openCross(d, schwalbe.on(s, 0.76, 0.46), 0.95, 0.24, 0.05);
      return;
    }
    spots(d, 'me262', -3.4, 4.8);
    openCross(d, [1.95, 0.0], 0.76, 0.2, 0.05);
    d.text('6', [-2.9, 0.08], 0.46, '#c49a2c', 0.9);
    d.text('6', [-2.9, 0.08], 0.38, BLACK, 0.9);
  },
});
