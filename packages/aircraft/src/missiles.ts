import type { BlastSpec } from './targets.ts';
import type { Source } from './types.ts';

/** Guided missiles as data. */
export type MissileId = 'aim9l' | 'r73' | 'aim7m' | 'r27r' | 'aim120' | 'r60' | 'r3r' | 'r77';

/**
 * `heat` follows what is hot by itself; `semi` follows the echo of the radar of the aircraft that
 * launched it, which has to keep pointing at the target; `active` has a radar of its own for the end.
 */
export type Guidance = 'heat' | 'semi' | 'active';

export interface MissileSpec {
  id: MissileId;
  name: string;
  guidance: Guidance;
  mass: number;
  length: number;
  diameter: number;
  /** Acceleration (m/s²) of the motor and how long it burns: first stage, then the second if any. */
  motor: readonly (readonly [number, number])[];
  /** Drag: dv/dt = −k·ρ·v². */
  drag: number;
  /** Largest load (g) it turns with. */
  load: number;
  /** Seconds it can steer. */
  battery: number;
  /** Angle from the nose (degrees) at which it may be launched, and up to which its seeker follows. */
  offNose: number;
  gimbal: number;
  /** Distance (m) at which its own seeker sees a target: a hot one from behind, or a large echo. */
  sees: number;
  /** Seconds the seeker needs to be sure of a target. */
  settles: number;
  /** Share of decoys it is not fooled by. */
  wise: number;
  /** It goes off when it passes this close (m). */
  fuse: number;
  blast: BlastSpec;
  source: Source;
}

const NOTE =
  'mass, size, warhead and field of view as published; drag follows from cross-section and mass without fuel; motor, load and seeker are game values';

export const MISSILES: Readonly<Record<MissileId, MissileSpec>> = {
  aim9l: {
    id: 'aim9l',
    name: 'AIM-9L',
    guidance: 'heat',
    mass: 86,
    length: 2.89,
    diameter: 0.127,
    motor: [[215, 3.2]],
    drag: 0.00008,
    load: 30,
    battery: 28,
    offNose: 27,
    gimbal: 40,
    sees: 11_000,
    settles: 0.7,
    wise: 0.35,
    fuse: 7,
    blast: { damage: 420, radius: 11 },
    source: { provenance: 'estimated', note: NOTE },
  },
  r73: {
    id: 'r73',
    name: 'R-73',
    guidance: 'heat',
    mass: 105,
    length: 2.93,
    diameter: 0.165,
    motor: [[205, 3.6]],
    drag: 0.00009,
    load: 38,
    battery: 26,
    // The sight in the helmet points it at what the pilot looks at.
    offNose: 42,
    gimbal: 60,
    sees: 11_500,
    settles: 0.7,
    wise: 0.45,
    fuse: 6,
    blast: { damage: 400, radius: 10.5 },
    source: { provenance: 'estimated', note: NOTE },
  },
  aim7m: {
    id: 'aim7m',
    name: 'AIM-7M',
    guidance: 'semi',
    mass: 231,
    length: 3.7,
    diameter: 0.2,
    motor: [
      [150, 4.2],
      [38, 9],
    ],
    drag: 0.00006,
    load: 24,
    battery: 60,
    offNose: 28,
    gimbal: 50,
    sees: 45_000,
    settles: 1.6,
    wise: 0.6,
    fuse: 11,
    blast: { damage: 620, radius: 18 },
    source: { provenance: 'estimated', note: NOTE },
  },
  r27r: {
    id: 'r27r',
    name: 'R-27R',
    guidance: 'semi',
    mass: 253,
    length: 4.08,
    diameter: 0.23,
    motor: [[190, 7]],
    drag: 0.000073,
    load: 24,
    battery: 60,
    offNose: 30,
    gimbal: 50,
    sees: 45_000,
    settles: 1.8,
    wise: 0.55,
    fuse: 11,
    blast: { damage: 620, radius: 18 },
    source: { provenance: 'estimated', note: NOTE },
  },
  aim120: {
    id: 'aim120',
    name: 'AIM-120',
    guidance: 'active',
    mass: 161,
    length: 3.65,
    diameter: 0.178,
    motor: [
      [185, 5],
      [35, 5],
    ],
    drag: 0.00006,
    load: 32,
    battery: 80,
    offNose: 60,
    gimbal: 60,
    // Its own radar takes over for the last part of the way.
    sees: 14_000,
    settles: 1.4,
    wise: 0.72,
    fuse: 9,
    blast: { damage: 520, radius: 14 },
    source: { provenance: 'estimated', note: NOTE },
  },
  r60: {
    id: 'r60',
    name: 'R-60M',
    guidance: 'heat',
    mass: 44,
    length: 2.09,
    diameter: 0.12,
    motor: [[190, 3]],
    drag: 0.00014,
    load: 30,
    battery: 23,
    offNose: 20,
    gimbal: 35,
    sees: 8000,
    settles: 0.8,
    wise: 0.3,
    fuse: 5,
    blast: { damage: 260, radius: 7 },
    source: { provenance: 'estimated', note: NOTE },
  },
  r3r: {
    id: 'r3r',
    name: 'R-3R',
    guidance: 'semi',
    mass: 84,
    length: 3.12,
    diameter: 0.127,
    motor: [[210, 2.8]],
    drag: 0.00009,
    load: 16,
    battery: 22,
    offNose: 20,
    gimbal: 30,
    sees: 14_000,
    settles: 1.8,
    wise: 0.4,
    fuse: 8,
    blast: { damage: 420, radius: 11 },
    source: { provenance: 'estimated', note: NOTE },
  },
  r77: {
    id: 'r77',
    name: 'R-77',
    guidance: 'active',
    mass: 175,
    length: 3.6,
    diameter: 0.2,
    motor: [
      [185, 5],
      [30, 4],
    ],
    // Its fins are grids, which brake more than plates.
    drag: 0.000075,
    load: 32,
    battery: 80,
    offNose: 60,
    gimbal: 60,
    sees: 13_000,
    settles: 1.5,
    wise: 0.68,
    fuse: 9,
    blast: { damage: 560, radius: 15 },
    source: { provenance: 'estimated', note: NOTE },
  },
};
export const MISSILE_IDS = Object.keys(MISSILES) as MissileId[];

/** Missiles of one kind an aircraft carries, in the order in which they are launched. */
export interface MissileLoad {
  missile: MissileId;
  places: readonly (readonly [number, number, number])[];
}

/** The radar in the nose, and what others see of the aircraft on theirs. */
export interface SensorSpec {
  /** Distance (m) at which it finds a target of 3 m², and half of the cone it searches (degrees). */
  range: number;
  halfAngleDeg: number;
  /** Area (m²) of the own echo from ahead. */
  echo: number;
  flares: number;
  chaff: number;
  source: Source;
}
