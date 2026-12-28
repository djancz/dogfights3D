import type { Hollow } from './hollow.ts';
import { drawnPlan, wingPlan, type Shape } from './plans.ts';

/** The mouth in the nose of the Sabre, under the lip that hides the radar of its sight. */
export const sabreMouth: Hollow = {
  x: 0,
  y: 0,
  stations: [
    { z: -5.4, top: 0.16, bottom: -0.44, half: 0.33, waist: -0.14 },
    { z: -5.15, top: 0.32, bottom: -0.55, half: 0.43, waist: -0.12 },
    { z: -4.7, top: 0.45, bottom: -0.66, half: 0.54, waist: -0.1 },
    { z: -4.2, top: 0.52, bottom: -0.73, half: 0.62, waist: -0.08 },
    { z: -3.9, top: 0.52, bottom: -0.74, half: 0.63, waist: -0.08 },
  ],
  slant: { down: 0.22, inward: 0, fade: 0.7 },
  duct: { depth: 1.3, up: -0.12, inward: 0, narrow: 0.1 },
};

export const sabre: Shape = {
  // It begins inside of its own mouth.
  fuselage: [
    { z: -4.35, top: 0.3, bottom: -0.5, half: 0.42, waist: -0.08 },
    { z: -4, top: 0.52, bottom: -0.73, half: 0.625, waist: -0.08 },
    { z: -3.4, top: 0.58, bottom: -0.8, half: 0.69, waist: -0.08 },
    { z: -2.4, top: 0.64, bottom: -0.85, half: 0.74, waist: -0.08 },
    { z: -1.2, top: 0.78, bottom: -0.86, half: 0.76, waist: -0.06 },
    { z: 0, top: 0.8, bottom: -0.84, half: 0.76, waist: -0.04 },
    { z: 1.2, top: 0.76, bottom: -0.77, half: 0.72 },
    { z: 2.4, top: 0.69, bottom: -0.66, half: 0.64 },
    { z: 3.6, top: 0.59, bottom: -0.52, half: 0.53 },
    { z: 4.6, top: 0.5, bottom: -0.42, half: 0.45 },
    { z: 5.25, top: 0.42, bottom: -0.37, half: 0.4 },
  ],
  canopy: [
    { z: -3.4, top: 0.6, bottom: 0.35, half: 0.12, waist: 0.48 },
    { z: -3.05, top: 0.8, bottom: 0.35, half: 0.34, waist: 0.5 },
    { z: -2.65, top: 0.98, bottom: 0.35, half: 0.42, waist: 0.54 },
    { z: -2.2, top: 1.06, bottom: 0.35, half: 0.44, waist: 0.58 },
    { z: -1.7, top: 1.05, bottom: 0.35, half: 0.43, waist: 0.62 },
    { z: -1.1, top: 0.97, bottom: 0.35, half: 0.38, waist: 0.66 },
    { z: -0.5, top: 0.87, bottom: 0.35, half: 0.28, waist: 0.7 },
    { z: -0.1, top: 0.81, bottom: 0.35, half: 0.15, waist: 0.72 },
  ],
  wing: wingPlan('f86f', { rounds: 0.97 }),
  tailplane: drawnPlan({
    span: 1.945,
    y: 0.38,
    droop: -0.34,
    thickness: 0.09,
    edges: [
      [0, 3.72, 5.2],
      [0.2, 4.0, 5.3],
      [0.9, 5.0, 5.72],
      [1, 5.28, 5.76],
    ],
  }),
  fin: drawnPlan({
    span: 2.15,
    thickness: 0.09,
    edges: [
      [0, 2.2, 5.15],
      [0.14, 2.95, 5.24],
      [0.3, 3.45, 5.36],
      [0.92, 4.95, 5.9],
      [1, 5.25, 5.92],
    ],
  }),
  finBase: 0.5,
  hinge: { aileron: 0.76, elevator: 0.7, rudder: 0.74, flap: 0.74 },
  aileron: { from: 0.5, to: 0.94 },
  flapTo: 0.48,
  eye: { x: 0, y: 0.8, z: -2.25 },
  leg: {
    pivot: { x: 1.16, y: -0.42, z: 0.42 },
    folds: 'inward',
    door: 0xaeb2b1,
    wheelWidth: 0.2,
  },
};

export const fagotMouth: Hollow = {
  x: 0,
  y: 0,
  stations: [
    { z: -4.18, top: 0.42, bottom: -0.42, half: 0.42 },
    { z: -3.95, top: 0.5, bottom: -0.5, half: 0.5 },
    { z: -3.4, top: 0.61, bottom: -0.61, half: 0.61 },
    { z: -2.8, top: 0.68, bottom: -0.68, half: 0.68 },
    { z: -2.5, top: 0.69, bottom: -0.69, half: 0.69 },
  ],
  slant: { down: 0, inward: 0, fade: 0.5 },
  duct: { depth: 1.1, up: 0, inward: 0, narrow: 0.08 },
};

/** Short and round, with its tailplane high up on a fin that leans far back. */
export const fagot: Shape = {
  fuselage: [
    { z: -2.95, top: 0.5, bottom: -0.5, half: 0.5 },
    { z: -2.6, top: 0.69, bottom: -0.69, half: 0.69 },
    { z: -1.8, top: 0.72, bottom: -0.72, half: 0.72 },
    { z: -0.6, top: 0.74, bottom: -0.73, half: 0.73 },
    { z: 0.4, top: 0.73, bottom: -0.72, half: 0.725 },
    { z: 1.4, top: 0.68, bottom: -0.65, half: 0.67 },
    { z: 2.4, top: 0.6, bottom: -0.54, half: 0.57 },
    { z: 3.3, top: 0.52, bottom: -0.44, half: 0.47 },
    { z: 3.85, top: 0.45, bottom: -0.39, half: 0.41 },
  ],
  canopy: [
    { z: -2.62, top: 0.7, bottom: 0.4, half: 0.12, waist: 0.56 },
    { z: -2.3, top: 0.92, bottom: 0.4, half: 0.33, waist: 0.58 },
    { z: -1.95, top: 1.06, bottom: 0.4, half: 0.39, waist: 0.6 },
    { z: -1.5, top: 1.1, bottom: 0.4, half: 0.4, waist: 0.62 },
    { z: -1.05, top: 1.05, bottom: 0.4, half: 0.38, waist: 0.64 },
    { z: -0.55, top: 0.93, bottom: 0.4, half: 0.3, waist: 0.66 },
    { z: -0.15, top: 0.79, bottom: 0.4, half: 0.16, waist: 0.66 },
  ],
  wing: wingPlan('mig15bis', { rounds: 0.965 }),
  tailplane: drawnPlan({
    span: 1.58,
    y: 1.26,
    thickness: 0.09,
    edges: [
      [0, 3.55, 4.82],
      [0.15, 3.76, 4.88],
      [0.9, 4.78, 5.42],
      [1, 5.02, 5.44],
    ],
  }),
  fin: drawnPlan({
    span: 1.72,
    thickness: 0.09,
    edges: [
      [0, 0.75, 3.9],
      [0.12, 1.5, 4.05],
      [0.3, 2.15, 4.35],
      [0.93, 4.25, 5.4],
      [1, 4.6, 5.42],
    ],
  }),
  finBase: 0.44,
  hinge: { aileron: 0.76, elevator: 0.72, rudder: 0.76, flap: 0.74 },
  aileron: { from: 0.58, to: 0.95 },
  flapTo: 0.55,
  eye: { x: 0, y: 0.84, z: -1.6 },
  leg: {
    pivot: { x: 1.72, y: 0.0, z: 0.42 },
    folds: 'inward',
    door: 0xa9aeac,
    wheelWidth: 0.17,
  },
};
