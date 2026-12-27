import { drawnPlan, tailPlan, wingPlan, type Shape } from './plans.ts';

export const hurricane: Shape = {
  fuselage: [
    { z: -2.72, top: 0.35, bottom: -0.37, half: 0.35 },
    { z: -2.4, top: 0.42, bottom: -0.5, half: 0.4, roundTop: 2.2 },
    { z: -1.8, top: 0.48, bottom: -0.6, half: 0.43, roundTop: 2.2 },
    { z: -1.1, top: 0.54, bottom: -0.68, half: 0.47, roundTop: 2.1 },
    { z: -0.5, top: 0.61, bottom: -0.73, half: 0.5 },
    { z: 0.1, top: 0.71, bottom: -0.75, half: 0.51, waist: 0.02 },
    { z: 0.75, top: 0.86, bottom: -0.73, half: 0.49, waist: 0.05, roundTop: 1.9 },
    { z: 1.25, top: 0.89, bottom: -0.68, half: 0.46, waist: 0.07, roundTop: 1.8 },
    { z: 2.1, top: 0.75, bottom: -0.56, half: 0.39, waist: 0.08, roundTop: 1.85 },
    { z: 3.1, top: 0.6, bottom: -0.41, half: 0.3, waist: 0.09 },
    { z: 4.1, top: 0.48, bottom: -0.26, half: 0.2, waist: 0.1 },
    { z: 5, top: 0.39, bottom: -0.13, half: 0.11 },
    { z: 5.72, top: 0.33, bottom: -0.03, half: 0.035 },
  ],
  canopy: [
    { z: -0.52, top: 0.63, bottom: 0.44, half: 0.24, waist: 0.52 },
    { z: -0.24, top: 0.95, bottom: 0.46, half: 0.32, waist: 0.58, roundTop: 2.6 },
    { z: 0.08, top: 1.12, bottom: 0.48, half: 0.34, waist: 0.62, roundTop: 2.5 },
    { z: 0.5, top: 1.13, bottom: 0.5, half: 0.335, waist: 0.64, roundTop: 2.4 },
    { z: 0.88, top: 1.03, bottom: 0.52, half: 0.29, waist: 0.66, roundTop: 2.2 },
    { z: 1.12, top: 0.9, bottom: 0.54, half: 0.2, waist: 0.66 },
  ],
  spinner: { tip: -3.32, base: -2.7, radius: 0.35, colour: 0x1a1a1a },
  wing: wingPlan('hurricane1', { rounds: 0.86 }),
  tailplane: tailPlan({
    halfSpan: 1.68,
    root: 1.38,
    tip: 0.95,
    lead: 4.36,
    sweep: 0.3,
    y: 0.36,
    thickness: 0.1,
    roundness: 0.5,
  }),
  fin: drawnPlan({
    span: 1.78,
    thickness: 0.09,
    edges: [
      [0, 5.0, 5.92],
      [0.14, 4.72, 6.08],
      [0.3, 4.44, 6.16],
      [0.5, 4.72, 6.18],
      [0.7, 4.98, 6.1],
      [0.86, 5.2, 5.94],
      [0.95, 5.38, 5.77],
      [1, 5.52, 5.64],
    ],
  }),
  finBase: -0.24,
  hinge: { aileron: 0.78, elevator: 0.6, rudder: 0.54, flap: 0.79 },
  aileron: { from: 0.6, to: 0.95 },
  flapTo: 0.48,
  eye: { x: 0, y: 0.88, z: 0.22 },
  leg: {
    pivot: { x: 1.26, y: -0.44, z: -0.52 },
    folds: 'inward',
    door: 0xa0a88f,
    wheelWidth: 0.2,
  },
};

const stukaWing = wingPlan('ju87b2', { rounds: 0.975 });
/** The wing falls to this place (m from the middle), and rises from there to its tip. */
const KNEE = 1.68;
const FALL = Math.tan((12 * Math.PI) / 180);
const RISE = Math.tan((8 * Math.PI) / 180);
/** Height of the wing at a share of its half span. */
export const gull = (t: number): number => {
  const x = t * 6.9;
  return x < KNEE ? -0.42 - x * FALL : -0.42 - KNEE * FALL + (x - KNEE) * RISE;
};

export const stuka: Shape = {
  fuselage: [
    { z: -3.02, top: 0.42, bottom: -0.44, half: 0.4 },
    { z: -2.86, top: 0.47, bottom: -0.82, half: 0.44, waist: 0, roundTop: 2.4, roundBottom: 2.6 },
    { z: -2.5, top: 0.51, bottom: -0.94, half: 0.47, waist: 0, roundTop: 2.6, roundBottom: 2.6 },
    { z: -1.95, top: 0.55, bottom: -0.9, half: 0.49, waist: 0, roundTop: 2.6, roundBottom: 2.5 },
    { z: -1.35, top: 0.6, bottom: -0.76, half: 0.51, waist: 0, roundTop: 2.4 },
    { z: -0.7, top: 0.65, bottom: -0.73, half: 0.54, waist: 0 },
    { z: 0.2, top: 0.69, bottom: -0.73, half: 0.56, waist: 0 },
    { z: 1.2, top: 0.7, bottom: -0.7, half: 0.56, waist: 0.02 },
    { z: 2.1, top: 0.67, bottom: -0.61, half: 0.52, waist: 0.04 },
    { z: 3.1, top: 0.59, bottom: -0.47, half: 0.43, waist: 0.07 },
    { z: 4.3, top: 0.5, bottom: -0.29, half: 0.32, waist: 0.11 },
    { z: 5.5, top: 0.43, bottom: -0.12, half: 0.2, waist: 0.15 },
    { z: 6.6, top: 0.38, bottom: 0.03, half: 0.09, waist: 0.2 },
    { z: 7.02, top: 0.35, bottom: 0.1, half: 0.03 },
  ],
  // Pilot and gunner sit back to back under one long roof.
  canopy: [
    { z: -1.16, top: 0.64, bottom: 0.48, half: 0.28, waist: 0.56 },
    { z: -0.78, top: 1.04, bottom: 0.5, half: 0.36, waist: 0.68, roundTop: 3 },
    { z: -0.42, top: 1.24, bottom: 0.5, half: 0.39, waist: 0.74, roundTop: 3 },
    { z: 0.35, top: 1.28, bottom: 0.5, half: 0.4, waist: 0.76, roundTop: 3 },
    { z: 1.25, top: 1.22, bottom: 0.5, half: 0.39, waist: 0.74, roundTop: 2.8 },
    { z: 1.85, top: 1.1, bottom: 0.5, half: 0.36, waist: 0.72, roundTop: 2.5 },
    { z: 2.3, top: 0.86, bottom: 0.5, half: 0.28, waist: 0.66 },
    { z: 2.48, top: 0.7, bottom: 0.5, half: 0.16, waist: 0.6 },
  ],
  spinner: { tip: -3.64, base: -2.98, radius: 0.36, colour: 0x2b3a2c },
  wing: { ...stukaWing, y: gull },
  underwingBrake: { from: 0.32, to: 0.56, chord: 0.18 },
  tailplane: tailPlan({
    halfSpan: 2.5,
    root: 1.34,
    tip: 1.02,
    lead: 5.72,
    sweep: 0.12,
    y: 0.42,
    thickness: 0.1,
    roundness: 0.94,
  }),
  fin: drawnPlan({
    span: 1.74,
    thickness: 0.09,
    straight: true,
    edges: [
      [0, 6.4, 7.2],
      [0.14, 6.0, 7.32],
      [0.28, 5.62, 7.38],
      [0.9, 6.12, 7.4],
      [0.97, 6.24, 7.34],
      [1, 6.42, 7.2],
    ],
  }),
  finBase: 0.1,
  hinge: { aileron: 0.8, elevator: 0.6, rudder: 0.5, flap: 0.8 },
  aileron: { from: 0.55, to: 0.97 },
  flapTo: 0.53,
  eye: { x: 0, y: 1.02, z: -0.12 },
  leg: {
    pivot: { x: 1.72, y: -0.78, z: -0.8 },
    folds: 'inward',
    door: 0x3d4537,
    wheelWidth: 0.24,
    spat: true,
  },
};
