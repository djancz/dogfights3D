import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { degToRad, lerp } from '@df3d/shared';
import { chordAt } from '@df3d/sim';
import type { Station } from './body.ts';
import type { Plan } from './surface.ts';

/** The look of an aircraft: outlines read from three-view drawings, in metres. */
export interface Shape {
  fuselage: readonly Station[];
  canopy: readonly Station[];
  /** Engines outside of the fuselage: body of one nacelle around x = 0, and where they sit. */
  nacelle?: { stations: readonly Station[]; at: readonly number[] };
  /** Spinners sit on the engine mounts; z in body axes. */
  spinner: { tip: number; base: number; radius: number };
  wing: Plan;
  tailplane: Plan;
  /** The fin stands on edge: its span runs up from `finBase`. */
  fin: Plan;
  finBase: number;
  /** Chord fraction where the control surfaces are hinged. */
  hinge: { aileron: number; elevator: number; rudder: number; flap: number };
  aileron: { from: number; to: number };
  flapTo: number;
  /** Eye of the pilot. */
  eye: { x: number; y: number; z: number };
  extras: readonly {
    kind: 'box' | 'pod';
    at: [number, number, number];
    size: [number, number, number];
    mirror: boolean;
    colour: 'under' | 'dark' | 'upper';
  }[];
  colours: { upper: number; second: number; under: number; spinner: number; dark: number };
}

function wingPlan(id: AircraftId): Plan {
  const spec = AIRCRAFT[id];
  const w = spec.wing;
  const quarter = w.quarterZ;
  const slope = Math.tan(degToRad(w.dihedralDeg));
  const round = w.plan.kind === 'taper';
  // Square tips get a short rounded end.
  const tip = (t: number): number =>
    round && t > 0.95 ? Math.sqrt(Math.max(0.04, 1 - ((t - 0.95) / 0.05) ** 2 * 0.96)) : 1;
  return {
    halfSpan: w.span / 2,
    chord: (t) => Math.max(chordAt(spec, Math.min(t, 0.9985)) * tip(t), 0.12),
    lead: (t) =>
      quarter -
      0.25 * chordAt(spec, Math.min(t, 0.9985)) -
      0.5 * (tip(t) - 1) * chordAt(spec, Math.min(t, 1)),
    y: (t) => w.rootY + ((t * w.span) / 2) * slope,
    thickness: (t) => lerp(w.thickness.root, w.thickness.tip, t),
    camber: 0.02,
    twist: (t) => degToRad(w.incidenceDeg - w.washoutDeg * t),
  };
}

/** Rounded plan form used for tail surfaces. */
function tailPlan(o: {
  halfSpan: number;
  root: number;
  tip: number;
  lead: number;
  sweep: number;
  y: number;
  thickness: number;
  roundness: number;
}): Plan {
  const shrink = (t: number): number =>
    Math.sqrt(Math.max(0.03, 1 - Math.max(0, (t - o.roundness) / (1 - o.roundness)) ** 2));
  const chord = (t: number): number => lerp(o.root, o.tip, t) * shrink(t);
  return {
    halfSpan: o.halfSpan,
    chord,
    lead: (t) => o.lead + o.sweep * t + (lerp(o.root, o.tip, t) - chord(t)) * 0.45,
    y: () => o.y,
    thickness: () => o.thickness,
    camber: 0,
    twist: () => 0,
  };
}

/** Plan form read from a drawing: leading and trailing edge at a few heights. */
function drawnPlan(o: {
  span: number;
  /** [share of the span, z of the leading edge, z of the trailing edge] */
  edges: readonly (readonly [number, number, number])[];
  thickness: number;
}): Plan {
  const at = (t: number, k: 1 | 2): number => {
    const e = o.edges;
    let i = 0;
    while (i < e.length - 2 && t > e[i + 1]![0]) i++;
    const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map(
      (n) => e[Math.min(e.length - 1, Math.max(0, n))]!,
    );
    const u = (t - b![0]) / (c![0] - b![0]);
    const slope = (p: readonly number[], q: readonly number[]): number =>
      q[0] === p[0] ? 0 : ((q[k]! - p[k]!) / (q[0]! - p[0]!)) * (c![0] - b![0]);
    const m0 = slope(a!, c!);
    const m1 = slope(b!, d!);
    const u2 = u * u;
    const u3 = u2 * u;
    return (
      (2 * u3 - 3 * u2 + 1) * b![k] +
      (u3 - 2 * u2 + u) * m0 +
      (3 * u2 - 2 * u3) * c![k] +
      (u3 - u2) * m1
    );
  };
  return {
    halfSpan: o.span,
    chord: (t) => Math.max(at(t, 2) - at(t, 1), 0.05),
    lead: (t) => at(t, 1),
    y: () => 0,
    thickness: () => o.thickness,
    camber: 0,
    twist: () => 0,
  };
}

const spitfire: Shape = {
  fuselage: [
    { z: -2.52, top: 0.335, bottom: -0.335, half: 0.335 },
    { z: -2.25, top: 0.4, bottom: -0.44, half: 0.365, roundTop: 2.1 },
    { z: -1.8, top: 0.445, bottom: -0.55, half: 0.385, roundTop: 2.2 },
    { z: -1.1, top: 0.49, bottom: -0.63, half: 0.41, roundTop: 2.1 },
    { z: -0.5, top: 0.54, bottom: -0.67, half: 0.45 },
    { z: 0.1, top: 0.55, bottom: -0.69, half: 0.475 },
    { z: 0.7, top: 0.62, bottom: -0.68, half: 0.465 },
    { z: 1.3, top: 0.57, bottom: -0.61, half: 0.42 },
    { z: 2.1, top: 0.47, bottom: -0.48, half: 0.345 },
    { z: 3.1, top: 0.38, bottom: -0.32, half: 0.25 },
    { z: 4.1, top: 0.33, bottom: -0.17, half: 0.155 },
    { z: 4.9, top: 0.3, bottom: -0.07, half: 0.08 },
    { z: 5.35, top: 0.28, bottom: 0, half: 0.035 },
  ],
  canopy: [
    { z: -0.62, top: 0.56, bottom: 0.4, half: 0.2, waist: 0.45 },
    { z: -0.32, top: 0.83, bottom: 0.4, half: 0.29, waist: 0.5 },
    { z: 0, top: 0.93, bottom: 0.4, half: 0.315, waist: 0.55 },
    { z: 0.4, top: 0.92, bottom: 0.4, half: 0.31, waist: 0.55 },
    { z: 0.8, top: 0.79, bottom: 0.4, half: 0.25, waist: 0.5 },
    { z: 1.25, top: 0.6, bottom: 0.4, half: 0.12, waist: 0.45 },
  ],
  spinner: { tip: -3.06, base: -2.5, radius: 0.335 },
  wing: wingPlan('spitfire1a'),
  tailplane: tailPlan({
    halfSpan: 1.6,
    root: 1.28,
    tip: 0.95,
    lead: 4.12,
    sweep: 0.28,
    y: 0.27,
    thickness: 0.1,
    roundness: 0.35,
  }),
  fin: drawnPlan({
    span: 1.62,
    thickness: 0.085,
    edges: [
      [0, 5.2, 5.7],
      [0.12, 4.8, 5.9],
      [0.32, 4.4, 6.02],
      [0.5, 4.62, 6.05],
      [0.7, 4.86, 5.99],
      [0.86, 5.07, 5.85],
      [0.95, 5.24, 5.71],
      [1, 5.4, 5.58],
    ],
  }),
  finBase: -0.12,
  hinge: { aileron: 0.78, elevator: 0.6, rudder: 0.52, flap: 0.8 },
  aileron: { from: 0.6, to: 0.93 },
  flapTo: 0.52,
  eye: { x: 0, y: 0.7, z: 0.18 },
  extras: [
    {
      kind: 'box',
      at: [1.75, -0.47, 0.35],
      size: [0.62, 0.24, 0.95],
      mirror: false,
      colour: 'under',
    },
    {
      kind: 'pod',
      at: [-1.62, -0.44, 0.35],
      size: [0.13, 0.13, 0.62],
      mirror: false,
      colour: 'under',
    },
    { kind: 'pod', at: [0, -0.68, -1.05], size: [0.13, 0.1, 0.32], mirror: false, colour: 'under' },
    { kind: 'box', at: [0.4, 0.16, -1.72], size: [0.1, 0.09, 0.95], mirror: true, colour: 'dark' },
  ],
  colours: {
    upper: 0x4d5338,
    second: 0x5b4a35,
    under: 0xa9b7a4,
    spinner: 0x1a1a1a,
    dark: 0x2a2622,
  },
};

const messerschmitt: Shape = {
  fuselage: [
    { z: -2.32, top: 0.32, bottom: -0.35, half: 0.33 },
    { z: -2.05, top: 0.41, bottom: -0.46, half: 0.375, roundTop: 2.5 },
    { z: -1.6, top: 0.47, bottom: -0.56, half: 0.4, roundTop: 2.7 },
    { z: -1, top: 0.5, bottom: -0.62, half: 0.42, roundTop: 2.6, roundBottom: 2.4 },
    { z: -0.4, top: 0.52, bottom: -0.65, half: 0.43, roundBottom: 2.6 },
    { z: 0.2, top: 0.55, bottom: -0.65, half: 0.43, roundBottom: 2.6 },
    { z: 0.9, top: 0.6, bottom: -0.58, half: 0.41, roundBottom: 2.3 },
    { z: 1.6, top: 0.53, bottom: -0.47, half: 0.355 },
    { z: 2.6, top: 0.44, bottom: -0.32, half: 0.265 },
    { z: 3.6, top: 0.38, bottom: -0.18, half: 0.18 },
    { z: 4.5, top: 0.34, bottom: -0.09, half: 0.1 },
    { z: 5.15, top: 0.32, bottom: -0.02, half: 0.04 },
  ],
  canopy: [
    { z: -0.56, top: 0.55, bottom: 0.4, half: 0.27, waist: 0.45, roundTop: 4 },
    { z: -0.26, top: 0.88, bottom: 0.4, half: 0.29, waist: 0.5, roundTop: 5 },
    { z: 0.1, top: 0.94, bottom: 0.4, half: 0.3, waist: 0.52, roundTop: 5 },
    { z: 0.62, top: 0.93, bottom: 0.4, half: 0.29, waist: 0.52, roundTop: 5 },
    { z: 1.15, top: 0.72, bottom: 0.4, half: 0.21, waist: 0.5, roundTop: 4 },
    { z: 1.4, top: 0.58, bottom: 0.4, half: 0.14, waist: 0.45, roundTop: 3 },
  ],
  spinner: { tip: -2.8, base: -2.3, radius: 0.33 },
  wing: wingPlan('bf109e4'),
  tailplane: tailPlan({
    halfSpan: 1.5,
    root: 1.12,
    tip: 0.76,
    lead: 4.02,
    sweep: 0.2,
    y: 0.52,
    thickness: 0.1,
    roundness: 0.75,
  }),
  fin: tailPlan({
    halfSpan: 1.3,
    root: 1.5,
    tip: 0.8,
    lead: 4.3,
    sweep: 0.6,
    y: 0,
    thickness: 0.1,
    roundness: 0.6,
  }),
  finBase: 0.08,
  hinge: { aileron: 0.76, elevator: 0.62, rudder: 0.55, flap: 0.76 },
  aileron: { from: 0.55, to: 0.94 },
  flapTo: 0.52,
  eye: { x: 0, y: 0.7, z: 0.24 },
  extras: [
    {
      kind: 'box',
      at: [1.45, -0.5, 0.38],
      size: [0.72, 0.17, 0.72],
      mirror: true,
      colour: 'under',
    },
    { kind: 'pod', at: [0, -0.66, -1.35], size: [0.21, 0.13, 0.5], mirror: false, colour: 'under' },
    {
      kind: 'pod',
      at: [-0.47, 0.1, -1.05],
      size: [0.1, 0.11, 0.24],
      mirror: false,
      colour: 'upper',
    },
    { kind: 'box', at: [0.4, -0.2, -1.62], size: [0.08, 0.07, 0.95], mirror: true, colour: 'dark' },
    { kind: 'pod', at: [2.35, -0.3, -0.95], size: [0.03, 0.03, 0.4], mirror: true, colour: 'dark' },
  ],
  colours: {
    upper: 0x545a4e,
    second: 0x3f473e,
    under: 0x9db2bd,
    spinner: 0x2b3a2c,
    dark: 0x23211e,
  },
};

const heinkel: Shape = {
  fuselage: [
    { z: -4.55, top: 0.9, bottom: -0.86, half: 0.8 },
    { z: -3.4, top: 1.05, bottom: -0.95, half: 0.84 },
    { z: -1.8, top: 1.08, bottom: -0.98, half: 0.86 },
    { z: 0.5, top: 1.05, bottom: -0.98, half: 0.85 },
    { z: 2.4, top: 0.98, bottom: -0.86, half: 0.76 },
    { z: 4.6, top: 0.9, bottom: -0.52, half: 0.58 },
    { z: 6.8, top: 0.8, bottom: -0.16, half: 0.38 },
    { z: 8.8, top: 0.72, bottom: 0.14, half: 0.17 },
    { z: 9.6, top: 0.66, bottom: 0.26, half: 0.06 },
  ],
  canopy: [
    { z: -6.7, top: 0.18, bottom: -0.2, half: 0.14 },
    { z: -6.45, top: 0.42, bottom: -0.44, half: 0.38 },
    { z: -5.8, top: 0.69, bottom: -0.68, half: 0.63 },
    { z: -5.1, top: 0.83, bottom: -0.8, half: 0.75 },
    { z: -4.5, top: 0.91, bottom: -0.87, half: 0.81 },
  ],
  nacelle: {
    stations: [
      { z: -3.1, top: 0.4, bottom: -0.42, half: 0.38 },
      { z: -2.7, top: 0.5, bottom: -0.62, half: 0.45 },
      { z: -1.9, top: 0.54, bottom: -0.78, half: 0.5 },
      { z: -0.9, top: 0.5, bottom: -0.66, half: 0.5 },
      { z: 0.4, top: 0.36, bottom: -0.46, half: 0.42 },
      { z: 1.9, top: 0.16, bottom: -0.2, half: 0.2 },
      { z: 2.5, top: 0.08, bottom: -0.08, half: 0.05 },
    ],
    at: [-2.6, 2.6],
  },
  spinner: { tip: -3.68, base: -3.08, radius: 0.38 },
  wing: wingPlan('he111h3'),
  tailplane: tailPlan({
    halfSpan: 3.9,
    root: 2.6,
    tip: 1.7,
    lead: 7.2,
    sweep: 0.5,
    y: 0.6,
    thickness: 0.1,
    roundness: 0.35,
  }),
  fin: tailPlan({
    halfSpan: 2.55,
    root: 2.9,
    tip: 1.7,
    lead: 7,
    sweep: 0.9,
    y: 0,
    thickness: 0.1,
    roundness: 0.45,
  }),
  finBase: 0.45,
  hinge: { aileron: 0.78, elevator: 0.6, rudder: 0.55, flap: 0.78 },
  aileron: { from: 0.55, to: 0.94 },
  flapTo: 0.5,
  eye: { x: -0.35, y: 0.6, z: -4.5 },
  extras: [
    { kind: 'pod', at: [0, 1.08, 1.15], size: [0.36, 0.26, 0.85], mirror: false, colour: 'dark' },
    { kind: 'pod', at: [0, -1, 1.3], size: [0.42, 0.36, 1.75], mirror: false, colour: 'under' },
    { kind: 'box', at: [2.6, -1.12, -2], size: [0.62, 0.3, 0.7], mirror: true, colour: 'under' },
    { kind: 'box', at: [0, 1.22, 1.95], size: [0.04, 0.04, 0.8], mirror: false, colour: 'dark' },
    { kind: 'box', at: [0, -1.14, 2.9], size: [0.04, 0.04, 0.7], mirror: false, colour: 'dark' },
  ],
  colours: {
    upper: 0x434b38,
    second: 0x373d30,
    under: 0x8fa9b7,
    spinner: 0x23301f,
    dark: 0x1c1c1a,
  },
};

export const SHAPES: Record<AircraftId, Shape> = {
  spitfire1a: spitfire,
  bf109e4: messerschmitt,
  he111h3: heinkel,
};
