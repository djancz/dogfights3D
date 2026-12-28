import { NUCLEAR } from './nuclear.ts';
import type { Source } from './types.ts';
import { knots } from './units.ts';

/** Bombs that split or fuse atoms; see `nuclear.ts`. */
export type NuclearId =
  'mk12' | 'rds37' | 'an602' | 'b28' | 'b53' | 'b41' | 'b61' | 'b61m12' | 'rn24' | 'rn40';

/** Bombs and torpedoes as data. */
export type BombId =
  | 'gp500'
  | 'sc500'
  | 'sc250'
  | 'sc50'
  | 'gp100'
  | 'no6'
  | 'cooper'
  | 'gp1000'
  | 'no25'
  | 'mk13'
  | 'type91'
  | 'm117'
  | 'fab1500'
  | NuclearId;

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
  /** It goes off with the power of kilotons, high over the ground. */
  nuclear?: {
    /** Powers (kilotons of TNT) it can be set to, the usual one first. */
    yields: readonly number[];
    /** Height (m) over the target at which it goes off. */
    height: number;
    /** Speed (m/s) at which it sinks under its parachute, 5000 m up; without one it falls freely. */
    sinks?: number;
  };
  source: Source;
}

const GAME = 'published weights and sizes; drag and effect are game values';

export const BOMBS: Record<BombId, BombSpec> = {
  ...NUCLEAR,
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
  m117: {
    id: 'm117',
    name: '750 lb M117',
    mass: 373,
    length: 2.16,
    diameter: 0.41,
    drag: 0.00005,
    blast: { damage: 2500, radius: 55 },
    source: { provenance: 'derived', note: GAME },
  },
  fab1500: {
    id: 'fab1500',
    name: 'FAB-1500',
    mass: 1550,
    length: 3,
    diameter: 0.63,
    drag: 0.000035,
    blast: { damage: 9500, radius: 105 },
    source: { provenance: 'derived', note: GAME },
  },
  sc500: {
    id: 'sc500',
    name: 'SC 500',
    mass: 500,
    length: 2.01,
    diameter: 0.47,
    drag: 0.00005,
    blast: { damage: 3200, radius: 62 },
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
    torpedo: { speed: knots(33.5), range: 5700, arms: 250, height: 40, fastest: knots(150) },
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
