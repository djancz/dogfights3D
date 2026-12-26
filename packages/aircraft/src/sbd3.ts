import type { AircraftSpec } from './types.ts';
import { feet, feetPerMinute, hp, knots, mph, pounds, squareFeet } from './units.ts';

const NAVY = 'US Navy museum: SBD-3 with 1000 hp, 6345 lb empty, 10,400 lb gross, 250 mph';
const DIVE =
  'US Naval Institute and Pearl Harbor Aviation Museum: the perforated flaps hold a dive of ' +
  '70 degrees at 240 knots';

/** Without its bomb. */
const SCOUT = pounds(10_400 - 1000);

export const sbd3: AircraftSpec = {
  id: 'sbd3',
  name: 'Douglas SBD-3 Dauntless',
  shortName: 'Dauntless',
  nation: 'US',
  side: 'allies',
  role: 'diveBomber',
  year: 1942,
  length: feet(32.67),
  height: feet(13.58),
  mass: {
    loaded: SCOUT,
    fuel: 700,
    inertia: { pitch: 14_800, yaw: 22_500, roll: 10_600 },
  },
  wing: {
    span: feet(41.53),
    area: squareFeet(325),
    plan: { kind: 'taper', tipOverRoot: 0.44 },
    dihedralDeg: 5.2,
    incidenceDeg: 2.5,
    washoutDeg: 0,
    zeroLiftDeg: -1.6,
    clMaxRoot: 1.5,
    clMaxTip: 1.45,
    efficiency: 0.79,
    aileron: { from: 0.6, to: 0.94 },
    flap: { to: 0.57, clGain: 0.75, cdGain: 0.1 },
    rootY: -0.55,
    quarterZ: -0.14,
    thickness: { root: 0.15, tip: 0.09 },
  },
  tailplane: { area: squareFeet(59), span: feet(16.2), back: 5.75, up: 0.42, clMax: 1.05 },
  fin: { area: squareFeet(30), span: 1.75, back: 5.95, up: 1.05, clMax: 1.05 },
  fuselage: { sideArea: 10.4, sideCentreBack: -0.25 },
  staticMargin: 0.08,
  drag: { cd0: 0.0238, gear: 0.024, machCritical: 0.7 },
  airBrakes: { cd: 0.125, opens: 2.5 },
  gear: {
    hook: true,
    main: { x: 1.62, y: -1.98, z: -0.82, radius: 0.4 },
    tail: { y: -0.45, z: 6.05, radius: 0.15 },
    tailRetracts: false,
    stroke: 0.32,
    sink: 5,
  },
  engine: {
    name: 'Wright R-1820-52',
    cylinders: 9,
    layout: 'radial',
    mounts: [{ x: 0, y: 0, z: -2.35 }],
    // Two gears of the supercharger: 950 hp near the ground, 800 hp at 16,000 ft.
    climb: {
      power: [
        [0, hp(840)],
        [1500, hp(860)],
        [2900, hp(750)],
        [4880, hp(735)],
        [7000, hp(555)],
        [9000, hp(415)],
      ],
      rpm: 2100,
      heat: 0.87,
    },
    combat: {
      power: [
        [0, hp(930)],
        [1520, hp(950)],
        [2900, hp(815)],
        [4880, hp(800)],
        [7000, hp(605)],
        [9000, hp(455)],
      ],
      rpm: 2300,
      heat: 1,
    },
    emergency: {
      power: [
        [0, hp(1000)],
        [900, hp(1000)],
        [1520, hp(960)],
        [2900, hp(815)],
        [4880, hp(800)],
        [7000, hp(605)],
        [9000, hp(455)],
      ],
      rpm: 2350,
      heat: 1.2,
    },
    carburettor: 'float',
    propeller: {
      diameter: feet(10.83),
      blades: 3,
      gear: 0.6875,
      efficiency: 0.8,
      direction: 1,
      inertia: 17,
    },
  },
  controls: {
    rollHelix: 0.062,
    aileronReversal: mph(600),
    elevatorDeg: 26,
    rudderDeg: 26,
    fullAileronTo: mph(210),
    fullElevatorTo: mph(310),
    fullRudderTo: mph(210),
  },
  limits: { neverExceed: mph(425), loadPositive: 9, loadNegative: -4 },
  guns: [-1, 1].map((side) => ({
    weapon: 'browning50' as const,
    x: side * 0.2,
    y: 0.6,
    z: -1.7,
    rounds: 360,
    group: 'primary' as const,
  })),
  // Two machine guns on one ring behind the gunner's seat.
  turrets: [
    {
      weapon: 'browning30',
      x: 0,
      y: 1.02,
      z: 2.1,
      facing: [0, 0.38, 0.93],
      halfAngleDeg: 64,
      rounds: 2000,
      barrels: 2,
    },
  ],
  watchesAstern: true,
  // A fork swings the bomb clear of the propeller.
  bombs: {
    bomb: 'gp1000',
    places: [[0, -0.98, -0.25]],
    cd: 0.004,
    counted: false,
    every: 0.25,
  },
  hull: [
    { module: 'engine', a: [0, 0, -2.4], b: [0, 0, -1.7], r: 0.6 },
    { module: 'tank', a: [-0.95, -0.62, -0.35], b: [-0.95, -0.62, 0.55], r: 0.2, index: 0 },
    { module: 'tank', a: [0.95, -0.62, -0.35], b: [0.95, -0.62, 0.55], r: 0.2, index: 1 },
    { module: 'pilot', a: [0, 0.8, 0.1], b: [0, 0.1, 0], r: 0.2 },
    { module: 'body', a: [0, 0, -1.6], b: [0, 0, 1.4], r: 0.62 },
    { module: 'body', a: [0, 0, 1.4], b: [0, 0.15, 3.8], r: 0.5 },
    { module: 'body', a: [0, 0.15, 3.8], b: [0, 0.3, 6.5], r: 0.27 },
  ],
  toughness: {
    engine: 17,
    tank: 17,
    radiator: 3,
    pilot: 2.5,
    body: 66,
    wing: 44,
    tail: 40,
    armour: 0.8,
  },
  references: [
    {
      kind: 'speed',
      altitude: feet(16_000),
      value: mph(250),
      within: 0.05,
      source: `${NAVY}; the height is that of the engine's second supercharger gear`,
    },
    {
      kind: 'climb',
      altitude: 300,
      value: feetPerMinute(1190),
      rating: 'climb',
      within: 0.1,
      source: 'published initial climb of the SBD-4, which has the same engine',
    },
    { kind: 'dive', altitude: 2000, value: knots(240), within: 0.05, source: DIVE },
  ],
  sources: {
    dimensions: {
      provenance: 'derived',
      note: 'published figures of the SBD-5, which shares its wing; length of the SBD-3',
    },
    mass: { provenance: 'derived', note: `${NAVY}; loaded = gross without the 1000 lb bomb` },
    inertia: { provenance: 'estimated', note: 'radii of gyration usual for aircraft of the class' },
    aerodynamics: {
      provenance: 'derived',
      note: `drag fitted to the level speed; air brakes fitted to the dive (${DIVE})`,
    },
    gear: {
      provenance: 'estimated',
      note: 'read from drawings; strong enough for the deck of a carrier',
    },
    engine: {
      provenance: 'estimated',
      note: '1000 hp for take-off published; the ratings at height are those usual for the engine',
    },
    controls: { provenance: 'estimated', note: 'no measured rate of roll was found' },
    guns: {
      provenance: 'derived',
      note: 'two .50 in the cowling, one or two .30 behind; number of rounds estimated',
    },
  },
};
