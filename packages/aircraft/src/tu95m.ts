import { msg } from '@df3d/shared';
import type { AircraftSpec, EngineRating } from './types.ts';
import { kmh } from './units.ts';

const DATA =
  'published figures of the Tu-95M, Wikipedia, FAS and others, which differ from one another';

/** A turbine has one curve; its ratings differ by a few percent. */
const rating = (share: number, heat: number): EngineRating => ({
  power: (
    [
      [0, 10_900],
      [3000, 10_300],
      [6000, 8900],
      [8000, 7550],
      [11_000, 5350],
      [13_000, 3900],
      [15_000, 2700],
    ] as const
  ).map(([h, kw]) => [h, Math.round(kw * share)] as const),
  rpm: 8300,
  heat,
});

const TWIN = { weapon: 'am23', barrels: 2, rounds: 800 } as const;

export const tu95m: AircraftSpec = {
  id: 'tu95m',
  name: 'Tu-95M',
  shortName: 'Tu-95',
  nation: 'SU',
  side: 'axis',
  role: 'bomber',
  piloted: true,
  year: 1961,
  remark: msg(
    'The fastest aircraft with propellers there ever was. Two of them turn against each other on every engine.',
  ),
  length: 46.17,
  height: 12.5,
  mass: {
    loaded: 120_000,
    fuel: 45_000,
    inertia: { pitch: 8_200_000, yaw: 17_500_000, roll: 9_800_000 },
  },
  wing: {
    span: 50.04,
    area: 283.7,
    plan: { kind: 'taper', tipOverRoot: 0.35 },
    dihedralDeg: -2.5,
    incidenceDeg: 1,
    washoutDeg: 1.5,
    zeroLiftDeg: -1.5,
    clMaxRoot: 1.5,
    clMaxTip: 1.3,
    efficiency: 0.86,
    aileron: { from: 0.6, to: 0.95 },
    flap: { to: 0.56, clGain: 0.9, cdGain: 0.07, back: 1.3, start: 0.7 },
    rootY: 0.1,
    quarterZ: -7.35,
    sweepDeg: 34,
    thickness: { root: 0.125, tip: 0.1 },
  },
  tailplane: { area: 54.5, span: 14.78, back: 18.8, up: 0.9, clMax: 1.1 },
  fin: { area: 38.5, span: 7.2, back: 18.2, up: 4.2, clMax: 1.05 },
  fuselage: { sideArea: 110, sideCentreBack: -2 },
  staticMargin: 0.12,
  drag: {
    cd0: 0.0178,
    gear: 0.016,
    machCritical: 0.78,
    waves: [
      [0, 0],
      [0.74, 0],
      [0.78, 0.001],
      [0.82, 0.0045],
      [0.86, 0.013],
      [0.9, 0.028],
      [1, 0.06],
      [1.1, 0.065],
    ],
  },
  gear: {
    main: { x: 6.27, y: -4.35, z: 2.1, radius: 0.75 },
    tail: { y: -4.35, z: -12.6, radius: 0.55 },
    tailRetracts: true,
    nose: true,
    steers: 0.6,
    stroke: 0.5,
    sink: 3.2,
  },
  engine: {
    name: 'Kuznetsov NK-12M',
    cylinders: 0,
    layout: 'turbine',
    cooling: 'air',
    idle: 6600,
    mounts: [
      { x: -6.35, y: -0.55, z: -8.6 },
      { x: 6.35, y: -0.55, z: -8.6 },
      { x: -12.9, y: -0.75, z: -3.9 },
      { x: 12.9, y: -0.75, z: -3.9 },
    ],
    climb: rating(0.86, 0.7),
    combat: rating(1, 0.78),
    emergency: rating(1, 0.78),
    carburettor: 'injection',
    propeller: {
      diameter: 5.6,
      blades: 8,
      gear: 0.0886,
      efficiency: 0.84,
      direction: 0,
      inertia: 900,
    },
  },
  controls: {
    rollHelix: 0.045,
    aileronReversal: kmh(1150),
    elevatorDeg: 26,
    rudderDeg: 22,
    fullAileronTo: kmh(620),
    fullElevatorTo: kmh(600),
    fullRudderTo: kmh(450),
    eager: 0.55,
  },
  limits: {
    neverExceed: kmh(690),
    loadPositive: 3.75,
    loadNegative: -1.5,
    flown: 1.8,
    flapsTo: kmh(400),
  },
  guns: [],
  turrets: [
    { ...TWIN, x: 0, y: 0.7, z: 21.8, facing: [0, 0, 1], halfAngleDeg: 55 },
    { ...TWIN, x: 0, y: 1.9, z: 4.5, facing: [0, 0.5, 0.86], halfAngleDeg: 65 },
    { ...TWIN, x: 0, y: -1.6, z: 11, facing: [0, -0.5, 0.86], halfAngleDeg: 60 },
  ],
  bombs: {
    bomb: 'fab1500',
    places: Array.from(
      { length: 8 },
      (_, i) => [i % 2 ? 0.45 : -0.45, -0.9, -4.2 + (i >> 1) * 3.1] as const,
    ),
    cd: 0,
    counted: true,
    every: 0.35,
  },
  nuclear: [
    { weapon: 'rds37', places: [[0, -0.9, 0.4]], inside: true },
    // Too large for the bay: its doors were taken off, and half of it hung below the hull.
    { weapon: 'an602', places: [[0, -1.35, 0.4]] },
  ],
  hull: [
    ...(
      [
        [-6.35, -0.55, -7.6],
        [6.35, -0.55, -7.6],
        [-12.9, -0.75, -3],
        [12.9, -0.75, -3],
      ] as const
    ).map(([x, y, z], index) => ({
      module: 'engine' as const,
      a: [x, y, z] as const,
      b: [x, y, z + 4.4] as const,
      r: 0.62,
      index,
    })),
    { module: 'pilot', a: [0, 1.1, -20.6], b: [0, 0.3, -20.8], r: 0.5 },
    { module: 'tank', a: [0, 0.6, -13], b: [0, 0.6, -7], r: 0.8, index: 0 },
    { module: 'tank', a: [0, 0.5, 8.5], b: [0, 0.5, 14], r: 0.8, index: 1 },
    { module: 'body', a: [0, 0, -21.5], b: [0, 0.05, 12], r: 1.4 },
    { module: 'body', a: [0, 0.1, 12], b: [0, 0.5, 21.4], r: 1 },
  ],
  toughness: {
    engine: 28,
    tank: 32,
    radiator: 9,
    pilot: 4,
    body: 400,
    wing: 240,
    tail: 180,
    armour: 0.5,
  },
  references: [{ kind: 'speed', altitude: 7000, value: kmh(905), within: 0.05, source: DATA }],
  sources: {
    dimensions: {
      provenance: 'derived',
      note: 'published span, length and height; wing areas between 284 and 310 square metres are named; the rest read from drawings',
    },
    mass: {
      provenance: 'estimated',
      note: 'up to 182 000 kg were published; here with about half of its fuel left',
    },
    inertia: { provenance: 'estimated', note: 'radii of gyration usual for large bombers' },
    aerodynamics: {
      provenance: 'estimated',
      note: 'fitted to its highest speed; published values lie between 830 and 925 km/h',
    },
    gear: { provenance: 'estimated', note: 'track and places read from drawings, strength usual' },
    engine: {
      provenance: 'estimated',
      note: 'about 15 000 hp at the ground are published, with the push of the exhaust counted in; the fall with height is an estimate',
    },
    controls: { provenance: 'estimated', note: 'no figures were found' },
    guns: {
      provenance: 'derived',
      note: 'three turrets with two AM-23 each; rounds are estimates',
    },
  },
};
