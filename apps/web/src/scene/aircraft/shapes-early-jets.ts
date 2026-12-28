import type { Hollow } from './hollow.ts';
import { drawnPlan, tailPlan, wingPlan, type Shape } from './plans.ts';

/** One of the two engines under the wings, around its own middle. */
export const jumo: Hollow = {
  x: 2.15,
  y: -0.72,
  stations: [
    { z: -1.95, top: 0.3, bottom: -0.3, half: 0.3 },
    { z: -1.7, top: 0.38, bottom: -0.38, half: 0.37 },
    { z: -1.1, top: 0.45, bottom: -0.45, half: 0.43 },
    { z: -0.2, top: 0.47, bottom: -0.47, half: 0.45 },
    { z: 0.7, top: 0.43, bottom: -0.44, half: 0.42 },
    { z: 1.4, top: 0.35, bottom: -0.36, half: 0.35 },
    { z: 1.75, top: 0.29, bottom: -0.3, half: 0.29 },
  ],
  slant: { down: 0, inward: 0, fade: 0.5 },
  duct: { depth: 0.9, up: 0, inward: 0, narrow: 0.12 },
};

export const schwalbe: Shape = {
  // Broad and flat below, narrow above, like the head of a shark.
  fuselage: [
    { z: -5.18, top: 0.0, bottom: -0.08, half: 0.04 },
    { z: -4.85, top: 0.2, bottom: -0.23, half: 0.2 },
    { z: -4.1, top: 0.41, bottom: -0.41, half: 0.4, waist: -0.06 },
    { z: -3.1, top: 0.54, bottom: -0.55, half: 0.54, waist: -0.14, roundTop: 1.8 },
    {
      z: -2.1,
      top: 0.61,
      bottom: -0.65,
      half: 0.63,
      waist: -0.22,
      roundTop: 1.7,
      roundBottom: 2.6,
    },
    { z: -1.1, top: 0.65, bottom: -0.7, half: 0.68, waist: -0.27, roundTop: 1.65, roundBottom: 3 },
    { z: -0.1, top: 0.67, bottom: -0.71, half: 0.68, waist: -0.28, roundTop: 1.65, roundBottom: 3 },
    { z: 0.9, top: 0.64, bottom: -0.67, half: 0.62, waist: -0.24, roundTop: 1.7, roundBottom: 2.7 },
    { z: 1.9, top: 0.58, bottom: -0.55, half: 0.5, waist: -0.14, roundTop: 1.8 },
    { z: 2.9, top: 0.52, bottom: -0.37, half: 0.36, waist: -0.02 },
    { z: 3.9, top: 0.47, bottom: -0.16, half: 0.23, waist: 0.1 },
    { z: 4.8, top: 0.44, bottom: 0.06, half: 0.11, waist: 0.24 },
    { z: 5.3, top: 0.41, bottom: 0.2, half: 0.03 },
  ],
  canopy: [
    { z: -1.42, top: 0.64, bottom: 0.44, half: 0.24, waist: 0.54 },
    { z: -1.1, top: 0.94, bottom: 0.44, half: 0.33, waist: 0.6, roundTop: 2.6 },
    { z: -0.75, top: 1.12, bottom: 0.44, half: 0.37, waist: 0.66, roundTop: 2.2 },
    { z: -0.25, top: 1.17, bottom: 0.44, half: 0.38, waist: 0.68, roundTop: 2.1 },
    { z: 0.25, top: 1.07, bottom: 0.44, half: 0.34, waist: 0.66 },
    { z: 0.75, top: 0.85, bottom: 0.44, half: 0.23, waist: 0.6 },
    { z: 1.05, top: 0.7, bottom: 0.44, half: 0.1, waist: 0.56 },
  ],
  wing: wingPlan('me262', { rounds: 0.965 }),
  tailplane: tailPlan({
    halfSpan: 1.95,
    root: 1.35,
    tip: 0.62,
    lead: 4.05,
    sweep: 0.78,
    y: 0.98,
    thickness: 0.09,
    roundness: 0.92,
  }),
  fin: drawnPlan({
    span: 1.72,
    thickness: 0.09,
    edges: [
      [0, 3.0, 5.34],
      [0.12, 3.42, 5.44],
      [0.4, 3.92, 5.48],
      [0.75, 4.45, 5.42],
      [0.92, 4.74, 5.26],
      [1, 4.92, 5.12],
    ],
  }),
  finBase: 0.36,
  hinge: { aileron: 0.78, elevator: 0.68, rudder: 0.7, flap: 0.76 },
  aileron: { from: 0.6, to: 0.95 },
  flapTo: 0.58,
  eye: { x: 0, y: 0.9, z: -0.42 },
  leg: {
    pivot: { x: 1.42, y: -0.48, z: 0.36 },
    folds: 'inward',
    door: 0x8f9ea2,
    wheelWidth: 0.24,
  },
};
