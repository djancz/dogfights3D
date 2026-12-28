import type { BombSpec, NuclearId } from './bombs.ts';

/**
 * Nuclear bombs by what the aircraft of the game really carried. Sizes, weights and powers are published;
 * where sources differ, the note says so. Nothing here tells how one is made.
 */
const spec = (
  id: NuclearId,
  name: string,
  [mass, length, diameter]: readonly [number, number, number],
  drag: number,
  nuclear: NonNullable<BombSpec['nuclear']>,
  note: string,
  provenance: BombSpec['source']['provenance'] = 'derived',
): BombSpec => ({
  id,
  name,
  mass,
  length,
  diameter,
  drag,
  // What it does is worked out from its power, not from a table of splinters.
  blast: { damage: 0, radius: 0 },
  nuclear,
  source: {
    provenance,
    note: `${note}; drag, the parachute and the height of the burst are game values`,
  },
});

export const NUCLEAR: Readonly<Record<NuclearId, BombSpec>> = {
  mk12: spec(
    'mk12',
    'Mk 12',
    [540, 3.94, 0.56],
    0.00005,
    { yields: [12], height: 420 },
    'published: about 1200 lb and 12 to 14 kilotons, for fighters',
  ),
  rds37: spec(
    'rds37',
    'RDS-37',
    [8000, 8, 1.5],
    0.000014,
    { yields: [1600], height: 1550, sinks: 62 },
    'tried on 22 November 1955 with 1.6 megatons, half of what it was designed for; its size is an estimate',
    'estimated',
  ),
  an602: spec(
    'an602',
    'AN602',
    [26_500, 8, 2.1],
    0.000008,
    // It was built for 100 megatons and tried with 50.
    { yields: [50_000, 100_000], height: 4000, sinks: 31 },
    'published: about 27 tonnes with its parachute, 8 m long, burst at 4000 m, 188 s after the drop from 10 500 m',
  ),
  b28: spec(
    'b28',
    'B28',
    [1050, 4.3, 0.56],
    0.00003,
    { yields: [1100, 350, 70], height: 1500, sinks: 78 },
    'published: about 2300 lb, 70 kilotons to 1.45 megatons by version',
  ),
  b53: spec(
    'b53',
    'B53',
    [4010, 3.8, 1.27],
    0.000022,
    { yields: [9000], height: 2600, sinks: 60 },
    'published: 8850 lb and 9 megatons; it came into service a year after this battle',
  ),
  b41: spec(
    'b41',
    'B41',
    [4840, 3.76, 1.32],
    0.00002,
    { yields: [25_000], height: 3400, sinks: 42 },
    'published: 10 670 lb and up to 25 megatons, never tried at full power',
  ),
  b61: spec(
    'b61',
    'B61',
    [324, 3.6, 0.34],
    0.00004,
    { yields: [10, 0.3, 60, 170], height: 350, sinks: 75 },
    'published: 715 lb, 0.3 to 170 kilotons for the versions of fighters, to be set before the drop',
  ),
  b61m12: spec(
    'b61m12',
    'B61-12',
    [375, 3.56, 0.34],
    0.00004,
    { yields: [10, 0.3, 1.5, 50], height: 350, sinks: 75 },
    'published: about 825 lb, up to 50 kilotons; its guidance is left out, and so is that it came some years later',
  ),
  rn24: spec(
    'rn24',
    'RN-24',
    [500, 3.3, 0.45],
    0.00005,
    { yields: [10], height: 350 },
    'about 10 kilotons are named for the bomb of the MiG-21; size and weight are estimates',
    'estimated',
  ),
  rn40: spec(
    'rn40',
    'RN-40',
    [430, 3.2, 0.45],
    0.00005,
    { yields: [30], height: 550 },
    'about 30 kilotons are named for the bomb of the MiG-29; size and weight are estimates',
    'estimated',
  ),
};

export const NUCLEAR_IDS = Object.keys(NUCLEAR) as NuclearId[];
export const isNuclear = (id: string): id is NuclearId => id in NUCLEAR;
