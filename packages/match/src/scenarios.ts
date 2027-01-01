import type { AircraftId, Side, TargetId, Year } from '@df3d/aircraft';
import {
  atHenderson,
  atRamp,
  CONVOY,
  HENDERSON,
  MARCK,
  RAMP,
  rampSite,
  SWINGATE,
  TRANSPORTS,
} from '@df3d/campaign';
import { msg } from '@df3d/shared';
import type { Placement } from '@df3d/sim';
import { fromField, type Field, type Ground } from '@df3d/world';

export const SCENARIO_IDS = [
  'convoy',
  'radar',
  'henderson',
  'transports',
  'ramp',
  'marck',
] as const;
export type ScenarioId = (typeof SCENARIO_IDS)[number];

/** Aircraft of each team in a battle for a place on the ground. */
export const ASSAULT_PLANES = [2, 4, 6] as const;
type ByPlanes = Readonly<Record<(typeof ASSAULT_PLANES)[number], number>>;

/** Bombers that come in waves, whoever flies the fighters. */
export interface Raid {
  type: AircraftId;
  /** Aircraft of one wave, seconds until the first, and from one to the next. */
  count: ByPlanes;
  first: number;
  every: number;
  /** Where they come from: metres from the target towards their own side, and their height. */
  from: number;
  height: number;
  /** What the defenders hear when a wave comes. */
  warning: string;
}

/** One side attacks something on the ground or at sea, the other one defends it. */
export interface Scenario {
  title: string;
  /** Name of the place on the display. */
  place: string;
  /** What each side has to do, for the display and for the menu. */
  attack: string;
  defend: string;
  year: Year;
  attackers: Side;
  minutes: number;
  /** Group of the targets, and how many of them have to go. */
  targets: string;
  need: ByPlanes;
  /** Aircraft in stock for every one in the air. */
  stock: { attack: number; defend: number };
  at: { x: number; z: number };
  convoy?: boolean;
  things?(ground: Ground): Placement[];
  raid?: Raid;
  /**
   * Bots attack with bombs under their fighters, although their side had a dive bomber then: with so
   * few escorts hardly one of them would get through. Players may choose it all the same.
   */
  strikers?: 'fighter';
}

/** More huts of the radar station than stand there in other battles. */
const moreHuts = (): Placement[] =>
  (
    [
      [205, -30],
      [-55, 75],
      [25, -115],
      [120, 110],
      [-150, 25],
    ] as const
  ).map(([east, south]) => ({
    kind: 'radarHut',
    side: 'allies',
    group: 'radar',
    position: { x: SWINGATE.x + east, y: 0, z: SWINGATE.z + south },
    heading: 0.3,
  }));

/** Two ramps and the stores around them, too far from each other for one bomb. */
const launchingSite = (): Placement[] => [
  ...rampSite(6).map((t) =>
    t.kind === 'ramp' || t.kind === 'fuelStore' ? { ...t, group: 'site' } : t,
  ),
  atRamp('ramp', 'site', 330, -210, -0.87),
  ...(
    [
      [450, -130],
      [235, -60],
      [-130, 130],
      [-260, -90],
      [150, 210],
      [-60, 290],
      [-330, 80],
      [90, -330],
      [330, 60],
      [-210, 250],
      [230, -390],
      [500, -320],
    ] as const
  ).map(([east, south]) => atRamp('fuelStore', 'site', east, south, 0.7)),
];

/** Aircraft spread around an airfield, as they stand when bombs are expected. */
const spreadOut = (f: Field, planes: number): Placement[] =>
  Array.from({ length: planes }, (_, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    const row = Math.floor(i / 2);
    const p = fromField(f, -420 + row * 93, side * (f.width / 2 + 100 + (row % 2) * 45));
    return {
      kind: 'parkedPlane',
      side: f.side,
      group: 'line',
      position: { x: p.x, y: 0, z: p.z },
      heading: f.heading + row,
    };
  });

/** What makes an airfield work, spread out over the clearing: aircraft, petrol, stores, tents. */
const CAMP: readonly (readonly [TargetId, number, number, number])[] = [
  ['parkedPlane', -460, -155, 0.4],
  ['parkedPlane', -345, -155, 1.1],
  ['parkedPlane', -60, -150, 0.2],
  ['parkedPlane', 0, -190, 2],
  ['parkedPlane', 60, -152, 1.3],
  ['parkedPlane', 350, -155, 0.3],
  ['parkedPlane', 410, -190, 0.8],
  ['parkedPlane', 470, -152, 1.7],
  ['parkedPlane', 240, 165, 0.1],
  ['parkedPlane', 420, 160, 2.4],
  ['fuelStore', -120, -192, 0.2],
  ['fuelStore', 530, -185, 1.2],
  ['fuelStore', -190, 180, 0.6],
  ['supplies', -400, -190, 1.1],
  ['supplies', 110, -192, 0.3],
  ['supplies', 290, -188, 1.4],
  ['supplies', 500, 182, 0.7],
  ['tent', -300, -192, 0.2],
  ['tent', -560, 165, 0.5],
  ['tent', -395, 165, 0.9],
];

/**
 * Six battles over the Strait and over Guadalcanal. How many targets have to go, the time and the stock make them
 * even for equally skilled bots; measured with `pnpm match mode=assault`.
 */
export const SCENARIOS: Readonly<Record<ScenarioId, Scenario>> = {
  convoy: {
    title: msg('Coal for London'),
    place: msg('Convoy'),
    attack: msg('Sink the steamers of the convoy'),
    defend: msg('Protect the convoy'),
    year: 1940,
    attackers: 'axis',
    minutes: 12,
    targets: 'convoy',
    need: { 2: 5, 4: 5, 6: 6 },
    stock: { attack: 3, defend: 3 },
    at: { x: CONVOY.x, z: CONVOY.z },
    convoy: true,
    raid: {
      type: 'he111h3',
      count: { 2: 2, 4: 3, 6: 5 },
      first: 5,
      every: 110,
      from: 13_000,
      height: 2900,
      warning: msg('Bombers are coming in from the south-east. Stop them!'),
    },
  },
  radar: {
    title: msg('The eyes of the defence'),
    place: 'Swingate',
    attack: msg('Destroy the huts of the radar station'),
    defend: msg('Protect the radar station'),
    year: 1940,
    attackers: 'axis',
    minutes: 12,
    targets: 'radar',
    need: { 2: 3, 4: 5, 6: 7 },
    stock: { attack: 3, defend: 3 },
    at: SWINGATE,
    things: moreHuts,
    strikers: 'fighter',
  },
  henderson: {
    title: msg('Noon over Henderson'),
    place: 'Henderson',
    attack: msg('Destroy the aircraft and stores at Henderson Field'),
    defend: msg('Protect Henderson Field'),
    year: 1942,
    attackers: 'axis',
    minutes: 12,
    targets: 'camp',
    need: { 2: 8, 4: 10, 6: 10 },
    stock: { attack: 3, defend: 3 },
    at: HENDERSON,
    things: (ground) =>
      CAMP.map(([kind, along, across, turn]) =>
        atHenderson(ground, kind, 'camp', along, across, turn),
      ),
    raid: {
      type: 'g4m1',
      count: { 2: 3, 4: 5, 6: 11 },
      first: 5,
      every: 130,
      from: 13_000,
      height: 4200,
      warning: msg('Bombers are coming in from the north-west. Stop them!'),
    },
  },
  transports: {
    title: msg('The transports'),
    place: msg('Transports'),
    attack: msg('Sink the transports'),
    defend: msg('Protect the transports'),
    year: 1942,
    attackers: 'allies',
    minutes: 12,
    targets: 'convoy',
    need: { 2: 2, 4: 3, 6: 5 },
    stock: { attack: 3, defend: 3 },
    at: { x: TRANSPORTS.x, z: TRANSPORTS.z },
    convoy: true,
  },
  ramp: {
    title: msg('The site in the woods'),
    place: msg('Launching ramp'),
    attack: msg('Destroy the ramps and stores of the launching site'),
    defend: msg('Protect the launching site'),
    year: 1944,
    attackers: 'allies',
    minutes: 12,
    targets: 'site',
    need: { 2: 5, 4: 10, 6: 14 },
    stock: { attack: 3, defend: 3 },
    at: RAMP,
    things: launchingSite,
  },
  marck: {
    title: msg('The last airfield'),
    place: 'Marck',
    attack: msg('Destroy the aircraft on the ground'),
    defend: msg('Protect the aircraft on the ground'),
    year: 1944,
    attackers: 'allies',
    minutes: 12,
    targets: 'line',
    need: { 2: 7, 4: 12, 6: 15 },
    stock: { attack: 3, defend: 3 },
    at: MARCK,
    things: (ground) =>
      spreadOut(
        ground.fields.find((f) => f.name === 'Marck')!,
        20,
      ),
  },
};
