import { drawnPlan } from './plans.ts';
import { tailplane, withDecks } from './shapes-1918.ts';

/** Two-seaters of 1918: pilot in front, observer with his gun behind him. */
export const re8 = withDecks('re8', {
  fuselage: [
    { z: -2.42, top: 0.3, bottom: -0.42, half: 0.36, roundTop: 3, roundBottom: 4 },
    { z: -2.1, top: 0.34, bottom: -0.52, half: 0.42, waist: 0.2, roundTop: 3, roundBottom: 4 },
    { z: -1.3, top: 0.4, bottom: -0.62, half: 0.45, waist: 0.22, roundTop: 3, roundBottom: 5 },
    { z: -0.6, top: 0.48, bottom: -0.68, half: 0.46, waist: 0.24, roundTop: 2.6, roundBottom: 5 },
    { z: 0.3, top: 0.46, bottom: -0.68, half: 0.45, waist: 0.24, roundTop: 2.6, roundBottom: 5 },
    { z: 1.3, top: 0.45, bottom: -0.62, half: 0.43, waist: 0.22, roundTop: 2.6, roundBottom: 5 },
    { z: 2.1, top: 0.42, bottom: -0.48, half: 0.36, waist: 0.2, roundTop: 2.8, roundBottom: 5 },
    { z: 3.3, top: 0.4, bottom: -0.2, half: 0.25, waist: 0.2, roundTop: 3, roundBottom: 5 },
    { z: 4.6, top: 0.37, bottom: 0.1, half: 0.12, waist: 0.25, roundBottom: 4 },
    { z: 5.45, top: 0.34, bottom: 0.24, half: 0.03 },
  ],
  openCockpit: { front: -0.28, back: 0.72, angle: 0.95 },
  observer: { z: 1.62, ring: 0.42 },
  spinner: { tip: -2.72, base: -2.56, radius: 0.12, colour: 0x5a564c, hubOnly: true },
  eye: { x: 0, y: 0.84, z: 0.3 },
  tailplane: tailplane(0.36, 2.1, [
    [0, 4.28, 5.62],
    [0.4, 4.42, 5.6],
    [0.75, 4.62, 5.52],
    [0.93, 4.82, 5.38],
    [1, 5.02, 5.2],
  ]),
  fin: drawnPlan({
    span: 1.42,
    thickness: 0.06,
    edges: [
      [0, 4.9, 5.55],
      [0.2, 4.55, 5.82],
      [0.45, 4.92, 5.88],
      [0.7, 5.2, 5.87],
      [0.9, 5.38, 5.78],
      [1, 5.5, 5.64],
    ],
  }),
  finBase: 0.16,
  hinge: { aileron: 0.76, elevator: 0.54, rudder: 0.5, flap: 0 },
  leg: { pivot: { x: 0.33, y: -0.56, z: -1.35 }, folds: 'back', door: 0x706747, wheelWidth: 0.11 },
});

export const dfw5 = withDecks('dfw5', {
  fuselage: [
    { z: -2.36, top: 0.3, bottom: -0.2, half: 0.26, waist: 0.05 },
    { z: -2.05, top: 0.36, bottom: -0.44, half: 0.39, waist: 0.08, roundTop: 2.8, roundBottom: 3 },
    { z: -1.3, top: 0.42, bottom: -0.62, half: 0.47, waist: 0.12, roundTop: 3, roundBottom: 4 },
    { z: -0.5, top: 0.48, bottom: -0.68, half: 0.5, waist: 0.14, roundTop: 2.8, roundBottom: 5 },
    { z: 0.4, top: 0.48, bottom: -0.68, half: 0.5, waist: 0.14, roundTop: 2.8, roundBottom: 5 },
    { z: 1.3, top: 0.46, bottom: -0.6, half: 0.47, waist: 0.14, roundTop: 2.8, roundBottom: 5 },
    { z: 2.3, top: 0.4, bottom: -0.44, half: 0.36, waist: 0.1, roundTop: 3, roundBottom: 5 },
    { z: 3.5, top: 0.33, bottom: -0.24, half: 0.22, waist: 0.08, roundBottom: 4 },
    { z: 4.6, top: 0.28, bottom: -0.05, half: 0.1, roundBottom: 4 },
    { z: 5.05, top: 0.24, bottom: 0.06, half: 0.03 },
  ],
  openCockpit: { front: -0.38, back: 0.62, angle: 0.95 },
  observer: { z: 1.48, ring: 0.44 },
  spinner: { tip: -2.78, base: -2.4, radius: 0.25, colour: 0x4c5148 },
  eye: { x: 0, y: 0.84, z: 0.2 },
  tailplane: tailplane(0.27, 1.5, [
    [0, 3.55, 5.02],
    [0.35, 3.78, 5.04],
    [0.7, 4.1, 5],
    [0.9, 4.32, 4.88],
    [1, 4.5, 4.66],
  ]),
  fin: drawnPlan({
    span: 1.28,
    thickness: 0.06,
    edges: [
      [0, 4.45, 5],
      [0.18, 4.05, 5.2],
      [0.45, 4.42, 5.27],
      [0.7, 4.66, 5.26],
      [0.9, 4.84, 5.16],
      [1, 4.94, 5.04],
    ],
  }),
  finBase: 0.06,
  hinge: { aileron: 0.76, elevator: 0.56, rudder: 0.5, flap: 0 },
  leg: { pivot: { x: 0.36, y: -0.55, z: -1.35 }, folds: 'back', door: 0x72765d, wheelWidth: 0.12 },
});
