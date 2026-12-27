import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { degToRad } from '@df3d/shared';
import { chordAt, decksOf } from '@df3d/sim';
import { drawnPlan, type Shape } from './plans.ts';
import type { Plan } from './surface.ts';

type Deck = NonNullable<Shape['wings']>[number];

/** Edge offsets in chords along the half span of one wing, and where it is cut away for the pilot. */
interface Outline {
  lead(t: number, top: boolean): number;
  trail(t: number, top: boolean): number;
  /** Fabric drawn in between the ribs along a trailing edge of wire: how deep, and how many bays. */
  scallop?: readonly [number, number];
  /** Share of the span and of the chord that is missing in the middle of the upper wing. */
  cutout: readonly [number, number] | null;
  /** Distance (m) from the middle at which the lower wings begin. */
  root?: number;
  camber?: number;
}

const tip = (t: number, start: number, by: number): number =>
  by * (1 - Math.sqrt(Math.max(0, 1 - (Math.max(0, t - start) / (1 - start)) ** 2)));

const RAKED: Outline = {
  lead: (t) => 0.17 * Math.max(0, (t - 0.91) / 0.09),
  trail: (t) => 0.24 * Math.max(0, (t - 0.89) / 0.11),
  cutout: [0.09, 0.15],
};
const ROUND: Outline = {
  lead: (t) => tip(t, 0.89, 0.34),
  trail: (t) => tip(t, 0.87, 0.5),
  cutout: [0.09, 0.15],
};
const OUTLINES: Partial<Record<AircraftId, Outline>> = {
  se5a: { ...RAKED, cutout: [0.09, 0.12] },
  re8: RAKED,
  camel: { ...ROUND, cutout: [0.105, 0.21] },
  dr1: {
    lead: (t, top) => tip(t, 0.91, top ? 0.37 : 0.27),
    trail: (t, top) => (top ? -0.07 * t ** 3 : tip(t, 0.88, 0.38)),
    scallop: [0.008, 17],
    cutout: null,
    camber: 0.035,
  },
  // The lower wing rounds in sooner and tapers aft.
  albatros5a: {
    lead: (t, top) => 0.065 * t + tip(t, top ? 0.9 : 0.82, 0.34),
    trail: (t, top) => (top ? 0.03 : 0.13) * t + tip(t, 0.89, 0.34),
    cutout: [0.09, 0.15],
    root: 0.19,
  },
  // Straight edges, corners cut off, and wire behind.
  spad13: {
    lead: (t) => tip(t, 0.955, 0.2),
    trail: (t) => tip(t, 0.92, 0.3),
    scallop: [0.007, 22],
    cutout: [0.1, 0.16],
  },
  fokker7: {
    lead: (t) => tip(t, 0.93, 0.3),
    trail: (t, top) => tip(t, top ? 0.93 : 0.9, 0.36),
    scallop: [0.008, 20],
    cutout: [0.085, 0.13],
    camber: 0.035,
  },
};

/** Outlines approximate the three-views. The span, stagger and dihedral come from the flight data. */
function decks(id: AircraftId): Deck[] {
  const spec = AIRCRAFT[id];
  const { wing } = spec;
  const stack = decksOf(spec);
  const o = OUTLINES[id] ?? ROUND;
  return stack.map((d, i) => {
    const top = i === stack.length - 1;
    const chord = chordAt(spec, 0, d);
    const halfSpan = d.span / 2;
    const slope = Math.tan(degToRad(d.dihedralDeg));
    const [deep, bays] = o.scallop ?? [0, 0];
    const scallop = (t: number): number => deep * Math.sin(Math.PI * bays * t) ** 2;
    const cutout = (t: number): number =>
      top && o.cutout ? o.cutout[1] * Math.max(0, 1 - (t / o.cutout[0]) ** 2) ** 1.5 : 0;
    return {
      ailerons: d.ailerons,
      root: top ? 0 : (o.root ?? 0.23) / halfSpan,
      plan: {
        halfSpan,
        lead: (t) => d.quarterZ + (o.lead(t, top) - 0.25) * chord,
        chord: (t) => (1 - o.lead(t, top) - o.trail(t, top) - cutout(t) - scallop(t)) * chord,
        y: (t) => d.rootY + t * halfSpan * slope,
        thickness: () => wing.thickness.root,
        twist: () => degToRad(wing.incidenceDeg),
        camber: o.camber ?? 0.045,
      },
    };
  });
}

export function tailplane(
  y: number,
  span: number,
  edges: Parameters<typeof drawnPlan>[0]['edges'],
): Plan {
  return { ...drawnPlan({ span, edges, thickness: 0.07 }), y: () => y };
}

export function withDecks(
  id: AircraftId,
  shape: Omit<Shape, 'wing' | 'wings' | 'aileron' | 'flapTo' | 'canopy'>,
): Shape {
  const wings = decks(id);
  return {
    ...shape,
    canopy: [],
    wing: wings.at(-1)!.plan,
    wings,
    aileron: {
      ...AIRCRAFT[id].wing.aileron,
      ...(id === 'dr1' || id === 'fokker7' ? { to: 1 } : {}),
    },
    flapTo: 0,
  };
}

export const camel = withDecks('camel', {
  fuselage: [
    { z: -1.34, top: 0.44, bottom: -0.47, half: 0.43 },
    { z: -1.1, top: 0.48, bottom: -0.52, half: 0.45, roundBottom: 3 },
    { z: -0.75, top: 0.54, bottom: -0.62, half: 0.43, waist: 0.22, roundTop: 2.4, roundBottom: 4 },
    { z: -0.33, top: 0.55, bottom: -0.65, half: 0.42, waist: 0.25, roundTop: 2.6, roundBottom: 5 },
    { z: 0.25, top: 0.46, bottom: -0.66, half: 0.4, waist: 0.24, roundBottom: 5 },
    { z: 0.75, top: 0.42, bottom: -0.58, half: 0.35, waist: 0.19, roundBottom: 5 },
    { z: 1.55, top: 0.34, bottom: -0.43, half: 0.27, waist: 0.12, roundBottom: 5 },
    { z: 2.5, top: 0.26, bottom: -0.25, half: 0.16, waist: 0.08, roundBottom: 4 },
    { z: 3.35, top: 0.22, bottom: -0.1, half: 0.065, roundBottom: 4 },
    { z: 3.67, top: 0.19, bottom: -0.03, half: 0.024 },
  ],
  openCockpit: { front: -0.3, back: 0.61, angle: 0.82 },
  spinner: { tip: -1.81, base: -1.69, radius: 0.09, colour: 0x555553, hubOnly: true },
  eye: { x: 0, y: 0.78, z: 0.27 },
  tailplane: tailplane(0.2, 1.25, [
    [0, 2.61, 3.84],
    [0.4, 2.68, 3.82],
    [0.72, 2.88, 3.75],
    [0.91, 3.08, 3.62],
    [1, 3.31, 3.45],
  ]),
  fin: drawnPlan({
    span: 0.97,
    thickness: 0.065,
    edges: [
      [0, 3.65, 3.92],
      [0.23, 3.15, 3.93],
      [0.55, 3.36, 3.9],
      [0.78, 3.52, 3.87],
      [0.95, 3.62, 3.79],
      [1, 3.69, 3.73],
    ],
  }),
  finBase: -0.04,
  hinge: { aileron: 0.76, elevator: 0.56, rudder: 0.53, flap: 0 },
  leg: { pivot: { x: 0.29, y: -0.49, z: -1.09 }, folds: 'back', door: 0x706747, wheelWidth: 0.1 },
});

export const se5a = withDecks('se5a', {
  fuselage: [
    { z: -1.98, top: 0.37, bottom: -0.42, half: 0.35, roundTop: 3, roundBottom: 4 },
    { z: -1.75, top: 0.47, bottom: -0.49, half: 0.38, waist: 0.22, roundTop: 3.5, roundBottom: 4 },
    { z: -1.05, top: 0.49, bottom: -0.58, half: 0.42, waist: 0.25, roundTop: 3, roundBottom: 5 },
    { z: -0.38, top: 0.46, bottom: -0.68, half: 0.43, waist: 0.23, roundBottom: 5 },
    { z: 0.45, top: 0.45, bottom: -0.69, half: 0.4, waist: 0.23, roundBottom: 5 },
    { z: 1.0, top: 0.42, bottom: -0.65, half: 0.35, waist: 0.19, roundBottom: 5 },
    { z: 2.1, top: 0.36, bottom: -0.44, half: 0.25, waist: 0.16, roundBottom: 5 },
    { z: 3.25, top: 0.28, bottom: -0.21, half: 0.13, roundBottom: 4 },
    { z: 4.12, top: 0.24, bottom: -0.07, half: 0.036, roundBottom: 4 },
  ],
  openCockpit: { front: 0.1, back: 1.02, angle: 0.91 },
  spinner: { tip: -2.22, base: -2.08, radius: 0.095, colour: 0x67635a, hubOnly: true },
  eye: { x: 0, y: 0.76, z: 0.72 },
  tailplane: tailplane(0.245, 1.64, [
    [0, 2.98, 4.2],
    [0.52, 3.29, 4.2],
    [0.87, 3.52, 4.15],
    [0.96, 3.57, 4.05],
    [1, 3.66, 3.95],
  ]),
  fin: drawnPlan({
    span: 1.16,
    thickness: 0.065,
    edges: [
      [0, 4.1, 4.28],
      [0.24, 3.3, 4.37],
      [0.5, 3.55, 4.36],
      [0.71, 3.75, 4.36],
      [0.91, 3.94, 4.32],
      [1, 4.1, 4.19],
    ],
  }),
  finBase: -0.08,
  hinge: { aileron: 0.75, elevator: 0.61, rudder: 0.56, flap: 0 },
  leg: { pivot: { x: 0.29, y: -0.48, z: -1.26 }, folds: 'back', door: 0x77704e, wheelWidth: 0.1 },
});

export const dr1 = withDecks('dr1', {
  fuselage: [
    { z: -1.35, top: 0.45, bottom: -0.47, half: 0.44 },
    { z: -1.1, top: 0.46, bottom: -0.48, half: 0.43, waist: 0.15, roundBottom: 4 },
    { z: -0.64, top: 0.47, bottom: -0.56, half: 0.4, waist: 0.2, roundBottom: 5 },
    { z: 0.01, top: 0.48, bottom: -0.59, half: 0.38, waist: 0.23, roundBottom: 6 },
    { z: 0.69, top: 0.43, bottom: -0.53, half: 0.34, waist: 0.2, roundBottom: 6 },
    { z: 1.47, top: 0.36, bottom: -0.43, half: 0.26, waist: 0.15, roundBottom: 5 },
    { z: 2.45, top: 0.275, bottom: -0.26, half: 0.17, waist: 0.06, roundBottom: 5 },
    { z: 3.35, top: 0.23, bottom: -0.13, half: 0.081, roundBottom: 5 },
    { z: 3.74, top: 0.21, bottom: -0.035, half: 0.029 },
  ],
  openCockpit: { front: 0.04, back: 0.85, angle: 0.92 },
  spinner: { tip: -1.77, base: -1.65, radius: 0.085, colour: 0x555553, hubOnly: true },
  eye: { x: 0, y: 0.78, z: 0.53 },
  tailplane: tailplane(0.223, 1.28, [
    [0, 2.71, 3.89],
    [0.37, 2.8, 3.88],
    [0.7, 3.06, 3.84],
    [0.91, 3.3, 3.77],
    [1, 3.57, 3.7],
  ]),
  fin: drawnPlan({
    span: 1.0,
    thickness: 0.06,
    edges: [
      [0, 3.71, 4.01],
      [0.27, 3.69, 4.03],
      [0.52, 3.56, 4.06],
      [0.7, 3.47, 4.04],
      [0.84, 3.49, 3.98],
      [0.95, 3.6, 3.85],
      [1, 3.71, 3.77],
    ],
  }),
  finBase: -0.06,
  rudderPost: 3.72,
  hinge: { aileron: 0.74, elevator: 0.57, rudder: 0, flap: 0 },
  leg: { pivot: { x: 0.3, y: -0.42, z: -1.17 }, folds: 'back', door: 0x678e95, wheelWidth: 0.1 },
});

export const albatros = withDecks('albatros5a', {
  fuselage: [
    { z: -2.18, top: 0.395, bottom: -0.195, half: 0.295, waist: 0.1 },
    { z: -1.94, top: 0.47, bottom: -0.33, half: 0.35, waist: 0.1 },
    { z: -1.48, top: 0.5, bottom: -0.48, half: 0.39, waist: 0.12 },
    { z: -0.87, top: 0.51, bottom: -0.58, half: 0.43, waist: 0.09 },
    { z: -0.2, top: 0.53, bottom: -0.66, half: 0.45, waist: 0.07, roundBottom: 2.4 },
    { z: 0.53, top: 0.55, bottom: -0.65, half: 0.44, waist: 0.07, roundBottom: 2.4 },
    { z: 1.31, top: 0.48, bottom: -0.54, half: 0.38, waist: 0.05 },
    { z: 2.37, top: 0.39, bottom: -0.38, half: 0.28, waist: 0.05 },
    { z: 3.44, top: 0.31, bottom: -0.22, half: 0.16, waist: 0.06 },
    { z: 4.12, top: 0.27, bottom: -0.12, half: 0.078 },
    { z: 4.41, top: 0.24, bottom: -0.08, half: 0.025 },
  ],
  openCockpit: { front: 0.06, back: 1.02, angle: 0.86 },
  spinner: { tip: -2.64, base: -2.17, radius: 0.295, colour: 0x555d50 },
  eye: { x: 0, y: 0.78, z: 0.76 },
  tailplane: tailplane(0.268, 1.68, [
    [0, 3.35, 4.62],
    [0.38, 3.41, 4.62],
    [0.68, 3.58, 4.55],
    [0.88, 3.82, 4.4],
    [1, 4.06, 4.19],
  ]),
  fin: drawnPlan({
    span: 1.34,
    thickness: 0.07,
    edges: [
      [0, 4.09, 4.51],
      [0.22, 4.26, 4.67],
      [0.39, 3.52, 4.68],
      [0.65, 3.85, 4.67],
      [0.82, 4.07, 4.61],
      [0.95, 4.26, 4.48],
      [1, 4.35, 4.4],
    ],
  }),
  finBase: -0.3,
  hinge: { aileron: 0.75, elevator: 0.56, rudder: 0.52, flap: 0 },
  leg: { pivot: { x: 0.25, y: -0.4, z: -1.37 }, folds: 'back', door: 0x72765d, wheelWidth: 0.11 },
});

export const spad = withDecks('spad13', {
  fuselage: [
    { z: -1.93, top: 0.47, bottom: -0.4, half: 0.41 },
    { z: -1.72, top: 0.52, bottom: -0.47, half: 0.46 },
    { z: -1.2, top: 0.53, bottom: -0.54, half: 0.46, roundBottom: 2.8 },
    { z: -0.6, top: 0.52, bottom: -0.58, half: 0.44, waist: 0.12, roundBottom: 4 },
    { z: 0.1, top: 0.51, bottom: -0.6, half: 0.42, waist: 0.18, roundBottom: 5 },
    { z: 0.85, top: 0.48, bottom: -0.55, half: 0.38, waist: 0.17, roundBottom: 5 },
    { z: 1.6, top: 0.43, bottom: -0.44, half: 0.31, waist: 0.15, roundBottom: 5 },
    { z: 2.6, top: 0.36, bottom: -0.27, half: 0.2, waist: 0.12, roundBottom: 5 },
    { z: 3.5, top: 0.3, bottom: -0.12, half: 0.1, waist: 0.1, roundBottom: 4 },
    { z: 4.02, top: 0.26, bottom: -0.04, half: 0.03 },
  ],
  openCockpit: { front: 0.2, back: 1.06, angle: 0.9 },
  spinner: { tip: -2.16, base: -2.02, radius: 0.1, colour: 0x62615a, hubOnly: true },
  eye: { x: 0, y: 0.71, z: 0.74 },
  tailplane: tailplane(0.3, 1.55, [
    [0, 2.86, 3.98],
    [0.55, 3.02, 4.0],
    [0.86, 3.14, 3.98],
    [0.96, 3.24, 3.9],
    [1, 3.38, 3.78],
  ]),
  fin: drawnPlan({
    span: 1.2,
    thickness: 0.06,
    edges: [
      [0, 3.7, 4.2],
      [0.3, 3.1, 4.3],
      [0.55, 3.38, 4.3],
      [0.78, 3.62, 4.24],
      [0.94, 3.8, 4.12],
      [1, 3.92, 4.02],
    ],
  }),
  finBase: -0.02,
  hinge: { aileron: 0.72, elevator: 0.58, rudder: 0.55, flap: 0 },
  leg: { pivot: { x: 0.3, y: -0.44, z: -1.02 }, folds: 'back', door: 0x8d7d58, wheelWidth: 0.1 },
});

export const biplane7 = withDecks('fokker7', {
  fuselage: [
    { z: -2.06, top: 0.41, bottom: -0.44, half: 0.36, roundTop: 4.5, roundBottom: 5 },
    { z: -1.85, top: 0.46, bottom: -0.5, half: 0.39, waist: 0.1, roundTop: 4, roundBottom: 6 },
    { z: -1.2, top: 0.49, bottom: -0.58, half: 0.41, waist: 0.16, roundTop: 3.2, roundBottom: 6 },
    { z: -0.4, top: 0.52, bottom: -0.62, half: 0.41, waist: 0.2, roundTop: 2.4, roundBottom: 6 },
    { z: 0.4, top: 0.52, bottom: -0.6, half: 0.4, waist: 0.2, roundBottom: 6 },
    { z: 1.05, top: 0.48, bottom: -0.54, half: 0.36, waist: 0.18, roundBottom: 6 },
    { z: 2.0, top: 0.4, bottom: -0.4, half: 0.27, waist: 0.14, roundBottom: 6 },
    { z: 3.1, top: 0.31, bottom: -0.23, half: 0.17, waist: 0.1, roundBottom: 5 },
    { z: 4.0, top: 0.25, bottom: -0.11, half: 0.08, roundBottom: 4 },
    { z: 4.45, top: 0.22, bottom: -0.05, half: 0.028 },
  ],
  openCockpit: { front: 0.24, back: 1.12, angle: 0.88 },
  spinner: { tip: -2.36, base: -2.2, radius: 0.1, colour: 0x5a5d58, hubOnly: true },
  eye: { x: 0, y: 0.73, z: 0.8 },
  tailplane: tailplane(0.24, 1.72, [
    [0, 2.95, 4.36],
    [0.3, 3.12, 4.36],
    [0.7, 3.42, 4.3],
    [0.9, 3.6, 4.18],
    [1, 3.86, 4.02],
  ]),
  fin: drawnPlan({
    span: 1.18,
    thickness: 0.06,
    edges: [
      [0, 4.2, 4.62],
      [0.26, 3.6, 4.72],
      [0.42, 3.86, 4.76],
      [0.66, 4.02, 4.74],
      [0.86, 4.1, 4.62],
      [1, 4.26, 4.44],
    ],
  }),
  finBase: -0.06,
  hinge: { aileron: 0.76, elevator: 0.6, rudder: 0.5, flap: 0 },
  leg: { pivot: { x: 0.3, y: -0.46, z: -1.16 }, folds: 'back', door: 0x5f6b55, wheelWidth: 0.11 },
});
