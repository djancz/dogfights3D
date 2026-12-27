import { SHAPES } from '../shapes.ts';
import { cross, guide, rings, zigzag } from './marks.ts';
import { bands, finStripes, servicePaint } from './service.ts';

const EARTH = '#5f4f3c';
const GREEN = '#3f4633';
const SKY = '#a8b59d';
const RED = '#8f2f28';
const BLUE = '#1f2c4d';
const WHITE = '#d9d5c6';
const YELLOW = '#c79a2c';
const CODES = '#8f9691';

const hurricane = guide(SHAPES.hurricane1.wing);

/** Number 85 Squadron in the late summer, with the letters of a fictitious aircraft. */
export const HURRICANE_PAINT = servicePaint({
  id: 'hurricane1',
  front: -3.4,
  back: 6.4,
  top: 1.75,
  height: 2.95,
  upper: (x, z) => (bands(x, z, 0.8) ? EARTH : GREEN),
  lower: SKY,
  side: (z, y, right) => (bands(right ? 0.45 : -0.45, z + y * 0.5, 0.8) ? EARTH : GREEN),
  border: (z) => (z > 4.6 ? 0.3 : 0.26),
  frames: [-2.4, -1.05, -0.45, 1.3],
  spars: [0.22, 0.6],
  fabricFrom: 0.8,
  soot: { from: [-1.35, 0.11], to: [1.2, 0.08] },
  wells: { from: 0.075, to: 0.205, chord: 0.24, wheel: 0.34 },
  marks: (view, d) => {
    if (view === 'above' || view === 'below') {
      const above = view === 'above';
      for (const s of [1, -1]) {
        const at = hurricane.on(s, 0.73, 0.48);
        if (above)
          rings(d, at, [
            [0.62, BLUE],
            [0.25, RED],
          ]);
        else
          rings(d, at, [
            [0.56, BLUE],
            [0.37, WHITE],
            [0.185, RED],
          ]);
        // Doped fabric over the muzzles of four guns side by side.
        d.fill(hurricane.hatch(s, 0.32, 0.445, -0.01, 0.035), RED);
        d.seam(hurricane.hatch(s, 0.32, 0.445, 0.2, 0.5), 1);
      }
      if (above)
        d.fill(
          [
            [-0.3, -0.3],
            [0.3, -0.3],
            [0.28, 0.95],
            [-0.28, 0.95],
          ],
          '#23261f',
        );
      return;
    }
    const right = view === 'right';
    d.fill(
      [
        [4.12, 0.9],
        [4.57, 0.9],
        [4.57, -0.6],
        [4.12, -0.6],
      ],
      SKY,
    );
    rings(
      d,
      [2.35, 0.1],
      [
        [0.61, YELLOW],
        [0.44, BLUE],
        [0.265, WHITE],
        [0.132, RED],
      ],
    );
    d.text('VY', [right ? 1.22 : 1.26, 0.08], 0.58, CODES);
    d.text('Q', [3.42, 0.12], 0.56, CODES);
    for (const [z, colour] of [
      [5.0, RED],
      [5.18, WHITE],
      [5.36, BLUE],
    ] as const)
      d.fill(
        [
          [z, 0.6],
          [z + 0.18, 0.6],
          [z + 0.18, 1.22],
          [z, 1.22],
        ],
        colour,
      );
  },
});

const DARK = '#3d4537';
const BLACK_GREEN = '#2f362d';
const PALE = '#8fa3ab';
const splinter = (x: number, z: number): boolean =>
  zigzag(z * 0.15 + x * 0.1 + 0.16 * zigzag(x * 0.27 + z * 0.08)) +
    0.5 * zigzag(x * 0.18 - z * 0.09 + 0.2) >
  0;
const stuka = guide(SHAPES.ju87b2.wing);

export const STUKA_PAINT = servicePaint({
  id: 'ju87b2',
  front: -3.7,
  back: 7.6,
  top: 2.1,
  height: 3.6,
  upper: (x, z) => (splinter(x, z) ? BLACK_GREEN : DARK),
  lower: PALE,
  side: (z, y, right) => (splinter(right ? y : -y, z) ? BLACK_GREEN : DARK),
  border: (z) => (z < -1.3 ? 0.2 : 0.14),
  frames: [-2.8, -1.2, 0.35, 1.5, 2.6, 3.4, 4.2, 5, 5.8],
  spars: [0.12, 0.34, 0.62],
  soot: { from: [-1.5, -0.2], to: [1.3, -0.26] },
  marks: (view, d) => {
    if (view === 'above' || view === 'below') {
      const above = view === 'above';
      for (const s of [1, -1]) {
        cross(d, stuka.on(s, 0.72, 0.42), above ? 1.05 : 1.3, above ? 0.26 : 0.3, 0.07);
        // The ribbed skin of the walkway beside the hull.
        if (above) d.fill(stuka.hatch(s, 0.075, 0.12, 0.08, 0.7), '#22251f');
      }
      return;
    }
    // Yellow rudder and spinner ring of the late summer.
    finStripes(d, 'ju87b2', SHAPES.ju87b2.hinge.rudder, 1, YELLOW, 0.05, 0.98);
    cross(d, [3.35, 0.1], 0.86, 0.21, 0.06);
    d.text('T6', [view === 'right' ? 2.55 : 4.1, 0.12], 0.42, '#17191a');
    d.text('AN', [view === 'right' ? 4.15 : 2.6, 0.12], 0.42, '#17191a');
  },
});
