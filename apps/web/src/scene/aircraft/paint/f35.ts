import { createRng } from '@df3d/shared';
import type { Shape } from '../plans.ts';
import { SHAPES } from '../shapes.ts';
import { dutch, finPart, rect, stroke, wear } from './jet-lines.ts';
import { guide, type Point } from './marks.ts';
import type { Drawing, Extent, Painter } from './sheet.ts';

/** Longer than wide: the side views need the length across the sheet as well. */
const EXTENT: Extent = { width: 16.6, length: 16.6, front: -8.6, top: 2.9, height: 4.6 };

/** One dark grey with a trace of metal; edges and joints under a tape that is a little lighter. */
const GREY = '#575e62';
const EDGE = '#6b7377';
const TAPE = 'rgba(130,139,143,0.42)';
const MARK = '#343a3e';
const ROUNDEL = { red: '#474e52', white: '#838b8f', blue: '#3a4145', orange: '#697074' };

const shape: Shape = SHAPES.f35a;
const w = guide(shape.wing);
const h = guide(shape.tailplane);
const rng = createRng(35);
const random = (): number => rng.next();

/** Joint filled and rubbed smooth: a pale line with hardly any relief. */
function joint(d: Drawing, p: readonly Point[], wide = 0.035): void {
  stroke(d, p, wide, TAPE);
  d.seam(p, 0.28);
}

const closed = (p: readonly Point[]): Point[] => [...p, p[0]!];

/** The short ends of a door run in teeth, so that no edge looks back at a radar. */
function toothed(a0: number, a1: number, b0: number, b1: number, teeth: number): Point[] {
  const side = (a: number, from: number, to: number, out: number): Point[] =>
    Array.from({ length: teeth * 2 + 1 }, (_, i) => [
      a + (i % 2 ? out : 0),
      from + ((to - from) * i) / (teeth * 2),
    ]);
  const deep = (0.45 * Math.abs(b1 - b0)) / teeth;
  return closed([...side(a0, b0, b1, -deep), ...side(a1, b1, b0, deep)]);
}

const swap = (p: readonly Point[]): Point[] => p.map(([a, b]) => [b, a]);

function edges(d: Drawing): void {
  for (const s of [1, -1]) {
    d.fill([...w.along(s, 0.3, 1, -0.02), ...w.along(s, 1, 0.3, 0.045)], EDGE);
    d.fill([...w.along(s, 0.36, 1, 0.955), ...w.along(s, 1, 0.36, 1.03)], EDGE);
    d.fill([...w.across(s, 0.985, -0.02, 1.02), ...w.across(s, 1.01, 1.02, -0.02)], EDGE);
    d.fill([...h.along(s, 0.4, 1, -0.02), ...h.along(s, 1, 0.4, 0.06)], EDGE);
    d.fill([...h.along(s, 0.4, 1, 0.94), ...h.along(s, 1, 0.4, 1.03)], EDGE);
    joint(d, w.along(s, 0.35, 0.965, shape.jet!.slat));
    joint(d, w.along(s, 0.37, 0.8, shape.hinge.flap));
    for (const t of [0.37, 0.8]) joint(d, w.across(s, t, shape.hinge.flap, 1));
    joint(d, w.across(s, 0.62, shape.jet!.slat, shape.hinge.flap), 0.02);
  }
}

function above(d: Drawing): void {
  d.fill(rect(-6, 6, -9, 9), GREY);
  wear(d, 170, [-5, -7], [5, 7], random, 0.06);
  edges(d);
  for (const s of [1, -1]) {
    joint(d, swap(toothed(-1.55, 0.2, s * 1.02, s * 1.6, 2)));
    joint(d, swap(toothed(0.6, 2, s * 1.05, s * 1.62, 2)));
    joint(d, swap(toothed(2.5, 3.6, s * 0.2, s * 0.62, 2)));
    joint(d, [
      [s * 0.82, -3.4],
      [s * 0.9, -1],
      [s * 0.88, 2.4],
      [s * 0.72, 4.9],
    ]);
    joint(d, [
      [s * 1.16, -3.9],
      [s * 1.34, -3.2],
      [s * 1.62, -3.6],
    ]);
    dutch(d, w.on(s, 0.7, 0.45), 0.3, ROUNDEL, 1, -1);
    d.streak([s * 0.3, 4.3], [s * 0.3, 5.2], 0.35, '20,20,20', 0.5);
  }
  for (const z of [-6.75, -2.05, 0.4, 4.3])
    joint(
      d,
      Array.from({ length: 9 }, (_, i) => [-0.72 + i * 0.18, z + (i % 2 ? 0.09 : 0)]),
    );
  // Doors over the port for refuelling, and the dark deck under the hood.
  joint(d, swap(toothed(-1.2, 0.05, -0.24, 0.24, 1)));
  d.fill(
    [
      [-0.3, -6.1],
      [0.3, -6.1],
      [0.56, -5.2],
      [0.56, -3.9],
      [0.3, -3.45],
      [-0.3, -3.45],
      [-0.56, -3.9],
      [-0.56, -5.2],
    ],
    '#1f2324',
  );
}

function below(d: Drawing): void {
  d.fill(rect(-6, 6, -9, 9), GREY);
  wear(d, 170, [-5, -7], [5, 7], random, 0.07);
  edges(d);
  for (const s of [1, -1]) {
    // Bays for the missiles, and the doors of the wheels outside of them.
    joint(d, swap(toothed(-2.4, 2.1, s * 0.14, s * 0.95, 3)), 0.05);
    joint(d, [
      [s * 0.52, -2.2],
      [s * 0.52, 1.9],
    ]);
    joint(d, swap(toothed(-1.05, 0.8, s * 1.02, s * 1.55, 2)), 0.05);
    joint(d, swap(toothed(2.6, 4, s * 0.3, s * 0.9, 2)));
    dutch(d, w.on(s, 0.7, 0.45), 0.28, ROUNDEL, -1, -1);
    d.streak([s * 0.8, 0.4], [s * 0.85, 2.6], 0.2, '26,23,20', 0.4);
  }
  joint(d, swap(toothed(-5.55, -4.05, -0.27, 0.27, 2)), 0.05);
  joint(d, [
    [0, -5.5],
    [0, -4.1],
  ]);
  d.streak([0, 3.2], [0, 5.2], 0.5, '20,20,20', 0.5);
}

function side(d: Drawing, right: boolean): void {
  const flip = right ? -1 : 1;
  d.fill(rect(-9, 9, -2, 3), GREY);
  wear(d, 150, [-7, -1], [6, 1], random, 0.06);
  // Edge of the intake, and the sharp line that runs around the nose.
  d.fill(
    [
      [-4, 0.24],
      [-3.84, 0.24],
      [-3.02, -0.8],
      [-3.2, -0.84],
    ],
    EDGE,
  );
  joint(d, [
    [-6.75, 0.5],
    [-6.66, 0.25],
    [-6.75, 0],
    [-6.66, -0.25],
    [-6.75, -0.55],
  ]);
  joint(d, toothed(-5.4, -4.6, -0.42, 0.02, 1));
  joint(d, toothed(-4.5, -4.15, -0.5, 0.1, 1));
  joint(d, toothed(-2.4, -1.5, -0.66, -0.3, 1));
  joint(d, toothed(-1.2, 0.9, -0.62, -0.22, 2));
  joint(d, toothed(1.3, 2.4, -0.6, -0.2, 1));
  joint(d, toothed(2.8, 3.9, -0.5, -0.1, 1));
  joint(d, [
    [-2.8, 0.45],
    [1, 0.42],
    [4.8, 0.36],
  ]);
  d.fill(finPart(d, shape, 0.1, 1, -0.02, 0.055), EDGE);
  d.fill(finPart(d, shape, 0.1, 1, 0.95, 1.03), EDGE);
  d.fill(finPart(d, shape, 0.965, 1.02, 0, 1), EDGE);
  joint(d, finPart(d, shape, 0.06, 0.97, shape.hinge.rudder, shape.hinge.rudder).slice(0, 9));
  dutch(d, [-2.85, -0.18], 0.2, ROUNDEL, flip);
  d.text('F-008', [5.15, 1.45], 0.2, MARK, 0.85);
  d.text('008', [-6.1, 0.12], 0.11, MARK, 0.85);
  d.streak([4.5, 0.1], [5.4, 0.1], 0.4, '20,20,20', 0.5);
  if (!right) d.streak([-1.9, 0.52], [-0.2, 0.5], 0.08, '18,18,18', 0.6);
}

const paint: Painter = (view, d) => {
  if (view === 'above') above(d);
  else if (view === 'below') below(d);
  else side(d, view === 'right');
};

export const F35_PAINT = { extent: EXTENT, painter: paint };
