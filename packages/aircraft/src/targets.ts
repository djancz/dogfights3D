import type { Source, WeaponId } from './types.ts';
import { knots } from './units.ts';

/** Bombs, anti-aircraft guns, and what stands, rolls and floats to be hit by them, as data. */
export type BombId =
  'gp500' | 'sc250' | 'sc50' | 'gp100' | 'no6' | 'cooper' | 'gp1000' | 'no25' | 'mk13' | 'type91';

/**
 * An explosion. Damage is counted in rifle bullets like that of all weapons; it falls with the
 * square of the way to `radius` (m).
 */
export interface BlastSpec {
  damage: number;
  radius: number;
}

export interface BombSpec {
  id: BombId;
  name: string;
  mass: number;
  length: number;
  diameter: number;
  /** Drag: dv/dt = −k·ρ·v². */
  drag: number;
  blast: BlastSpec;
  /** A torpedo: it runs through the water towards where it was pointing. */
  torpedo?: {
    /** Speed (m/s) in the water and how far (m) it runs, and from which distance on it goes off. */
    speed: number;
    range: number;
    arms: number;
    /** Dropped higher (m) or faster (m/s, over the ground) than this it breaks up or goes astray. */
    height: number;
    fastest: number;
  };
  source: Source;
}

const GAME = 'published weights and sizes; drag and effect are game values';

export const BOMBS: Record<BombId, BombSpec> = {
  cooper: {
    id: 'cooper',
    name: '20 lb Cooper',
    mass: 11,
    length: 0.62,
    diameter: 0.13,
    drag: 0.00016,
    blast: { damage: 120, radius: 15 },
    source: { provenance: 'estimated', note: GAME },
  },
  gp500: {
    id: 'gp500',
    name: '500 lb GP',
    mass: 227,
    length: 1.5,
    diameter: 0.33,
    drag: 0.00006,
    blast: { damage: 1400, radius: 44 },
    source: { provenance: 'derived', note: GAME },
  },
  sc250: {
    id: 'sc250',
    name: 'SC 250',
    mass: 250,
    length: 1.64,
    diameter: 0.37,
    drag: 0.00007,
    blast: { damage: 1500, radius: 45 },
    source: { provenance: 'derived', note: GAME },
  },
  sc50: {
    id: 'sc50',
    name: 'SC 50',
    mass: 50,
    length: 1.1,
    diameter: 0.2,
    drag: 0.0001,
    blast: { damage: 330, radius: 26 },
    source: { provenance: 'derived', note: GAME },
  },
  gp100: {
    id: 'gp100',
    name: '100 lb GP',
    mass: 52,
    length: 0.98,
    diameter: 0.21,
    drag: 0.0001,
    blast: { damage: 340, radius: 26 },
    source: { provenance: 'derived', note: GAME },
  },
  no6: {
    id: 'no6',
    name: '60 kg',
    mass: 60,
    length: 1.1,
    diameter: 0.24,
    drag: 0.0001,
    blast: { damage: 360, radius: 27 },
    source: { provenance: 'derived', note: GAME },
  },
  gp1000: {
    id: 'gp1000',
    name: '1000 lb GP',
    mass: 454,
    length: 1.75,
    diameter: 0.47,
    drag: 0.00005,
    blast: { damage: 3000, radius: 60 },
    source: { provenance: 'derived', note: GAME },
  },
  no25: {
    id: 'no25',
    name: 'Type 99 No. 25',
    mass: 250,
    length: 1.81,
    diameter: 0.29,
    drag: 0.00006,
    blast: { damage: 1500, radius: 40 },
    source: {
      provenance: 'derived',
      note: 'US Naval Technical Mission to Japan O-23, Model 1 Ordinary, rounded. Drag and blast are game values.',
    },
  },
  mk13: {
    id: 'mk13',
    name: 'Mk 13 torpedo',
    mass: 884,
    length: 4.09,
    diameter: 0.57,
    drag: 0.00003,
    blast: { damage: 5200, radius: 22 },
    torpedo: { speed: knots(33.5), range: 5700, arms: 250, height: 25, fastest: knots(130) },
    source: {
      provenance: 'derived',
      note:
        'Early size and mass from NavWeaps and the TBF handbook. USAF museum gives 33.5 knots and ' +
        '6300 yd for the Mk XIII; NavWeaps gives different runs by mod. The early 50 ft / 110 kt drop ' +
        'limits are relaxed for play. Arming distance, air drag and blast are game values.',
    },
  },
  type91: {
    id: 'type91',
    name: 'Type 91 Mod 2 torpedo',
    mass: 838,
    length: 5.47,
    diameter: 0.45,
    drag: 0.000025,
    blast: { damage: 5200, radius: 22 },
    torpedo: { speed: knots(42), range: 2000, arms: 200, height: 100, fastest: knots(180) },
    source: {
      provenance: 'derived',
      note:
        'Australian Naval Institute, Type 91 Rev. 2 table. US Navy OP 1507 gives 3300 yd instead. ' +
        'The drop limits are rounded game values for the improved Type 91; arming distance, air drag and blast are estimates.',
    },
  },
};

export type FlakId = 'heavy' | 'medium' | 'light' | 'archie' | 'machineGun';

/** A gun with a crew on the ground or on a ship. */
export interface FlakSpec {
  name: string;
  /** Slant range (m), and the height over the gun below which it cannot follow. */
  range: number;
  lowest: number;
  /** Shells with a time fuse burst near the target; the others are bullets like any others. */
  burst: BlastSpec | null;
  weapon: WeaponId | null;
  /** Mean speed (m/s) on the way, for the time fuse. */
  speed: number;
  /** Seconds between two rounds, or between two bursts of fire and how long one lasts. */
  every: number;
  salvo: number;
  /** One standard deviation of the error: metres, plus this share of the distance. */
  error: { base: number; share: number };
  source: Source;
}

const CREW = 'published ranges and rates of fire, rounded; accuracy is a game value';

export const FLAK: Record<FlakId, FlakSpec> = {
  heavy: {
    name: '3.7 inch / 8.8 cm',
    range: 7000,
    lowest: 550,
    burst: { damage: 170, radius: 18 },
    weapon: null,
    speed: 620,
    every: 4.4,
    salvo: 0,
    error: { base: 14, share: 0.017 },
    source: { provenance: 'derived', note: CREW },
  },
  medium: {
    name: '40 mm Bofors / 3.7 cm',
    range: 2300,
    lowest: 0,
    burst: null,
    weapon: 'bofors',
    speed: 700,
    every: 3.4,
    salvo: 1.6,
    error: { base: 1, share: 0.013 },
    source: { provenance: 'derived', note: CREW },
  },
  light: {
    name: '20 mm / Lewis gun',
    range: 1300,
    lowest: 0,
    burst: null,
    weapon: 'flak38',
    speed: 640,
    every: 2.8,
    salvo: 1.1,
    error: { base: 1, share: 0.017 },
    source: { provenance: 'derived', note: CREW },
  },
  // Fuses burned unevenly high up and nobody measured the height well: a nuisance more than a danger.
  archie: {
    name: '13 pounder / 7.7 cm',
    range: 5200,
    lowest: 350,
    burst: { damage: 90, radius: 13 },
    weapon: null,
    speed: 430,
    every: 4.8,
    salvo: 0,
    error: { base: 22, share: 0.024 },
    source: { provenance: 'estimated', note: CREW },
  },
  machineGun: {
    name: 'Vickers / MG 08',
    range: 900,
    lowest: 0,
    burst: null,
    weapon: 'lewis',
    speed: 600,
    every: 3.2,
    salvo: 1.4,
    error: { base: 1, share: 0.02 },
    source: { provenance: 'estimated', note: CREW },
  },
};

export type TargetId =
  | 'steamer'
  | 'destroyer'
  | 'mast'
  | 'radarHut'
  | 'balloon'
  | 'locomotive'
  | 'wagon'
  | 'truck'
  | 'hangar'
  | 'fuelStore'
  | 'parkedPlane'
  | 'parkedJet'
  | 'ramp'
  | 'flyingBomb'
  | 'heavyGun'
  | 'mediumGun'
  | 'lightGun'
  | 'kiteBalloon'
  | 'tentHangar'
  | 'archie'
  | 'gunPost'
  | 'transport'
  | 'fleetDestroyer'
  | 'battleship'
  | 'tent'
  | 'supplies';

/** Box in local axes (x right, y up, z back): middle and half sizes. */
export interface TargetBox {
  at: readonly [number, number, number];
  half: readonly [number, number, number];
}

export interface TargetSpec {
  id: TargetId;
  name: string;
  /** Where it belongs; `air` keeps the height it was given. */
  on: 'land' | 'sea' | 'air';
  boxes: readonly TargetBox[];
  /** Damage it takes, in rifle bullets, and the share of each kind that counts. */
  toughness: number;
  takes: { bullet: number; shell: number; blast: number };
  /** What happens around it when it goes up. */
  blast?: BlastSpec;
  /** Burns for a while after it has been destroyed. */
  burns: boolean;
  /** Held by a cable that cuts wings. */
  tethered?: boolean;
  guns: readonly { flak: FlakId; at: readonly [number, number, number] }[];
}

const box = (
  at: readonly [number, number, number],
  half: readonly [number, number, number],
): TargetBox => ({ at, half });

const gunSite = (
  id: 'heavyGun' | 'mediumGun' | 'lightGun' | 'archie' | 'gunPost',
  name: string,
  flak: FlakId,
  size: number,
  toughness: number,
  bullet: number,
): TargetSpec => ({
  id,
  name,
  on: 'land',
  boxes: [box([0, 0.9, 0], [size, 0.9, size])],
  toughness,
  takes: { bullet, shell: 1, blast: 1 },
  burns: false,
  guns: [{ flak, at: [0, 1.6, 0] }],
});

/** Sizes follow the real things; how much they take is a game value. */
export const TARGETS: Record<TargetId, TargetSpec> = {
  steamer: {
    id: 'steamer',
    name: 'Steamer',
    on: 'sea',
    boxes: [box([0, 3, 0], [6.6, 3.6, 44]), box([0, 11, 2], [5, 5, 8])],
    toughness: 1350,
    takes: { bullet: 0.02, shell: 0.12, blast: 1 },
    burns: true,
    guns: [{ flak: 'light', at: [0, 9, 34] }],
  },
  destroyer: {
    id: 'destroyer',
    name: 'Destroyer',
    on: 'sea',
    boxes: [box([0, 2, 0], [4.7, 3, 48]), box([0, 9, -20], [3, 4, 5])],
    toughness: 2100,
    takes: { bullet: 0.01, shell: 0.08, blast: 1 },
    burns: true,
    guns: [
      { flak: 'heavy', at: [0, 9, -34] },
      { flak: 'heavy', at: [0, 6.5, 36] },
      { flak: 'medium', at: [0, 8, 10] },
      { flak: 'light', at: [3, 10, -14] },
      { flak: 'light', at: [-3, 10, -14] },
    ],
  },
  mast: {
    id: 'mast',
    name: 'Radar mast',
    on: 'land',
    boxes: [box([0, 25, 0], [5, 25, 5]), box([0, 75, 0], [2.6, 35, 2.6])],
    toughness: 900,
    // Bullets and blast pass between the struts.
    takes: { bullet: 0.005, shell: 0.03, blast: 0.4 },
    burns: false,
    guns: [],
  },
  radarHut: {
    id: 'radarHut',
    name: 'Radar station',
    on: 'land',
    boxes: [box([0, 2.2, 0], [7, 2.4, 4])],
    toughness: 420,
    takes: { bullet: 0.06, shell: 0.4, blast: 1 },
    burns: true,
    guns: [],
  },
  balloon: {
    id: 'balloon',
    name: 'Barrage balloon',
    on: 'air',
    boxes: [box([0, 0, 0], [3.4, 3.6, 9.2])],
    toughness: 22,
    takes: { bullet: 1, shell: 1, blast: 1 },
    burns: true,
    tethered: true,
    guns: [],
  },
  locomotive: {
    id: 'locomotive',
    name: 'Locomotive',
    on: 'land',
    boxes: [box([0, 2.1, 0], [1.5, 2, 9])],
    toughness: 58,
    takes: { bullet: 0.4, shell: 1, blast: 1 },
    burns: false,
    guns: [],
  },
  wagon: {
    id: 'wagon',
    name: 'Wagon',
    on: 'land',
    boxes: [box([0, 1.9, 0], [1.45, 1.8, 4.6])],
    toughness: 50,
    takes: { bullet: 0.55, shell: 1, blast: 1 },
    blast: { damage: 90, radius: 14 },
    burns: true,
    guns: [],
  },
  truck: {
    id: 'truck',
    name: 'Lorry',
    on: 'land',
    boxes: [box([0, 1.3, 0], [1.1, 1.3, 3.1])],
    toughness: 13,
    takes: { bullet: 0.8, shell: 1, blast: 1 },
    burns: true,
    guns: [],
  },
  hangar: {
    id: 'hangar',
    name: 'Hangar',
    on: 'land',
    boxes: [box([0, 6, 0], [26, 6.5, 16.5])],
    toughness: 1000,
    takes: { bullet: 0.01, shell: 0.06, blast: 1 },
    burns: true,
    guns: [],
  },
  fuelStore: {
    id: 'fuelStore',
    name: 'Fuel store',
    on: 'land',
    boxes: [box([0, 2, 0], [5.2, 2.2, 8.2])],
    toughness: 85,
    takes: { bullet: 0.4, shell: 1, blast: 1 },
    blast: { damage: 420, radius: 34 },
    burns: true,
    guns: [],
  },
  parkedPlane: {
    id: 'parkedPlane',
    name: 'Parked aircraft',
    on: 'land',
    boxes: [box([0, 1.5, 0.9], [0.6, 0.9, 4]), box([0, 1.4, -0.3], [4.8, 0.25, 1.1])],
    toughness: 24,
    takes: { bullet: 1, shell: 1, blast: 1 },
    burns: true,
    guns: [],
  },
  // Between the F-16 with 15 m and the Su-27 with 22 m of length.
  parkedJet: {
    id: 'parkedJet',
    name: 'Parked aircraft',
    on: 'land',
    boxes: [box([0, 2, 0], [1.4, 1.1, 8.4]), box([0, 2, 1.6], [5.2, 0.3, 2.6])],
    toughness: 36,
    takes: { bullet: 1, shell: 1, blast: 1 },
    burns: true,
    guns: [],
  },
  ramp: {
    id: 'ramp',
    name: 'Launching ramp',
    on: 'land',
    boxes: [box([0, 2.6, -4], [2, 2.6, 23])],
    toughness: 1150,
    takes: { bullet: 0, shell: 0.03, blast: 1 },
    blast: { damage: 900, radius: 60 },
    burns: true,
    guns: [],
  },
  flyingBomb: {
    id: 'flyingBomb',
    name: 'Flying bomb',
    on: 'air',
    boxes: [box([0, 0, 0], [0.42, 0.42, 3.4]), box([0, 0, 0.2], [2.65, 0.12, 0.55])],
    toughness: 24,
    takes: { bullet: 1, shell: 1, blast: 1 },
    // 850 kg of explosive: whoever hits it from close by flies through the flames.
    blast: { damage: 5200, radius: 120 },
    burns: false,
    guns: [],
  },
  heavyGun: gunSite('heavyGun', 'Heavy anti-aircraft gun', 'heavy', 3.2, 60, 0.5),
  mediumGun: gunSite('mediumGun', 'Anti-aircraft gun', 'medium', 2.2, 34, 0.7),
  lightGun: gunSite('lightGun', 'Light anti-aircraft gun', 'light', 1.8, 24, 0.8),
  archie: gunSite('archie', 'Anti-aircraft gun', 'archie', 2.2, 40, 0.6),
  gunPost: gunSite('gunPost', 'Machine gun post', 'machineGun', 1.6, 26, 0.5),
  // Filled with hydrogen: tracers and incendiary bullets set it on fire, though seldom at once.
  kiteBalloon: {
    id: 'kiteBalloon',
    name: 'Observation balloon',
    on: 'air',
    boxes: [box([0, 0, 0], [4, 4.2, 12.5])],
    toughness: 42,
    takes: { bullet: 1, shell: 1, blast: 1 },
    burns: true,
    tethered: true,
    guns: [],
  },
  tentHangar: {
    id: 'tentHangar',
    name: 'Tent hangar',
    on: 'land',
    boxes: [box([0, 3.2, 0], [10, 3.4, 12])],
    toughness: 260,
    takes: { bullet: 0.1, shell: 0.5, blast: 1 },
    burns: true,
    guns: [],
  },
  // A fast cargo liner of about 7000 tons, called up to carry troops: 133 to 155 m long.
  transport: {
    id: 'transport',
    name: 'Transport',
    on: 'sea',
    boxes: [box([0, 4, 0], [9.2, 5, 68]), box([0, 14, 4], [7.5, 5, 13])],
    toughness: 2500,
    takes: { bullet: 0.01, shell: 0.08, blast: 1 },
    burns: true,
    guns: [
      { flak: 'medium', at: [0, 13, -60] },
      { flak: 'light', at: [6, 20, 10] },
      { flak: 'light', at: [-6, 20, 10] },
    ],
  },
  // Kagero class: 118.5 m long, 10.8 m wide, three twin turrets.
  fleetDestroyer: {
    id: 'fleetDestroyer',
    name: 'Destroyer',
    on: 'sea',
    boxes: [box([0, 2.4, 0], [5.2, 3.4, 58]), box([0, 10, -24], [3.6, 5, 6])],
    toughness: 2600,
    takes: { bullet: 0.01, shell: 0.08, blast: 1 },
    burns: true,
    guns: [
      { flak: 'heavy', at: [0, 9.5, -42] },
      { flak: 'heavy', at: [0, 9, 32] },
      { flak: 'heavy', at: [0, 6.5, 44] },
      { flak: 'medium', at: [0, 9, 8] },
      { flak: 'light', at: [3, 11, -18] },
      { flak: 'light', at: [-3, 11, -18] },
    ],
  },
  // Kongo class: 222 m long, 31 m wide; an armoured deck that small bombs do not break.
  battleship: {
    id: 'battleship',
    name: 'Battleship',
    on: 'sea',
    boxes: [
      box([0, 4, 0], [14.5, 6, 109]),
      box([0, 22, -24], [8, 16, 9]),
      box([0, 12, 14], [8, 6, 22]),
    ],
    toughness: 14_000,
    takes: { bullet: 0.001, shell: 0.01, blast: 1 },
    burns: true,
    guns: [
      { flak: 'heavy', at: [13, 13, -14] },
      { flak: 'heavy', at: [-13, 13, -14] },
      { flak: 'heavy', at: [13, 13, 26] },
      { flak: 'heavy', at: [-13, 13, 26] },
      { flak: 'medium', at: [10, 17, 4] },
      { flak: 'medium', at: [-10, 17, 4] },
      { flak: 'medium', at: [0, 20, 40] },
      { flak: 'light', at: [8, 26, -20] },
      { flak: 'light', at: [-8, 26, -20] },
      { flak: 'light', at: [0, 12, 70] },
    ],
  },
  tent: {
    id: 'tent',
    name: 'Tent',
    on: 'land',
    boxes: [box([0, 1.4, 0], [2.6, 1.5, 4.2])],
    toughness: 16,
    takes: { bullet: 0.4, shell: 1, blast: 1 },
    burns: true,
    guns: [],
  },
  // Crates and sacks under tarpaulins between the palms.
  supplies: {
    id: 'supplies',
    name: 'Supplies',
    on: 'land',
    boxes: [box([0, 1.3, 0], [4.4, 1.5, 6.4])],
    toughness: 60,
    takes: { bullet: 0.3, shell: 0.9, blast: 1 },
    burns: true,
    guns: [],
  },
};
