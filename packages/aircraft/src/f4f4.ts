import type { AircraftSpec, GunSpec } from './types.ts';
import { feet, feetPerMinute, hp, mph, pounds, squareFeet } from './units.ts';

const BUAER = 'Bureau of Aeronautics, F4F-4 characteristics sheet, July 1943 (7975 lb)';
const TRIAL = 'US Navy trials of the F4F-4, 1942, as published';

const guns: GunSpec[] = [2.42, 2.68, 3.5].flatMap((x) =>
  [-1, 1].map((side) => ({
    weapon: 'browning50' as const,
    x: side * x,
    y: 0.02 + x * 0.087,
    z: -0.88,
    rounds: 240,
    group: 'primary' as const,
  })),
);

export const f4f4: AircraftSpec = {
  id: 'f4f4',
  name: 'Grumman F4F-4 Wildcat',
  shortName: 'Wildcat',
  nation: 'US',
  side: 'allies',
  role: 'fighter',
  year: 1942,
  length: feet(28.75),
  height: feet(11.83),
  mass: {
    loaded: pounds(7975),
    fuel: pounds(864),
    inertia: { pitch: 8900, yaw: 14100, roll: 6900 },
  },
  wing: {
    span: feet(38),
    area: squareFeet(260),
    plan: { kind: 'taper', tipOverRoot: 0.6 },
    dihedralDeg: 5,
    incidenceDeg: 0,
    washoutDeg: 0,
    zeroLiftDeg: -1.2,
    clMaxRoot: 1.5,
    clMaxTip: 1.4,
    efficiency: 0.8,
    aileron: { from: 0.6, to: 0.96 },
    flap: { to: 0.57, clGain: 0.8, cdGain: 0.11 },
    rootY: 0.08,
    quarterZ: -0.12,
    thickness: { root: 0.15, tip: 0.09 },
  },
  tailplane: { area: squareFeet(47.5), span: feet(13.67), back: 4.95, up: 0.55, clMax: 1.05 },
  fin: { area: squareFeet(22.3), span: 1.62, back: 5.05, up: 0.95, clMax: 1.05 },
  fuselage: { sideArea: 8.4, sideCentreBack: -0.35 },
  staticMargin: 0.07,
  drag: { cd0: 0.0245, gear: 0.022, machCritical: 0.72 },
  gear: {
    hook: true,
    main: { x: 0.98, y: -1.62, z: -0.72, radius: 0.33 },
    tail: { y: -0.35, z: 5, radius: 0.13 },
    tailRetracts: false,
    stroke: 0.3,
    sink: 4.6,
  },
  engine: {
    name: 'Pratt & Whitney R-1830-86',
    cylinders: 14,
    layout: 'radial',
    mounts: [{ x: 0, y: 0, z: -2.2 }],
    // Three steps: without the auxiliary blower, and with its low and its high gear.
    climb: {
      power: [
        [0, hp(960)],
        [1070, hp(985)],
        [3400, hp(935)],
        [5800, hp(885)],
        [7500, hp(700)],
        [9500, hp(520)],
        [12000, hp(330)],
      ],
      rpm: 2550,
      heat: 0.88,
    },
    combat: {
      power: [
        [0, hp(1130)],
        [1000, hp(1160)],
        [3500, hp(1090)],
        [5900, hp(1035)],
        [7500, hp(840)],
        [9500, hp(625)],
        [12000, hp(405)],
      ],
      rpm: 2700,
      heat: 1,
    },
    // The engine was cleared for no more than its take-off power.
    emergency: {
      power: [
        [0, hp(1200)],
        [550, hp(1215)],
        [1500, hp(1150)],
        [3500, hp(1090)],
        [5900, hp(1035)],
        [7500, hp(840)],
        [9500, hp(625)],
        [12000, hp(405)],
      ],
      rpm: 2700,
      heat: 1.22,
    },
    carburettor: 'injection',
    propeller: {
      diameter: feet(9.75),
      blades: 3,
      gear: 0.667,
      efficiency: 0.82,
      direction: 1,
      inertia: 15,
    },
  },
  controls: {
    rollHelix: 0.073,
    aileronReversal: mph(640),
    elevatorDeg: 24,
    rudderDeg: 27,
    fullAileronTo: mph(225),
    fullElevatorTo: mph(300),
    fullRudderTo: mph(210),
  },
  limits: { neverExceed: mph(460), loadPositive: 10.5, loadNegative: -5 },
  guns,
  turrets: [],
  bombs: {
    bomb: 'gp100',
    places: [
      [-1.62, -0.3, -0.05],
      [1.62, -0.3, -0.05],
    ],
    cd: 0.0032,
    counted: false,
    every: 0.25,
  },
  hull: [
    { module: 'engine', a: [0, 0, -2.25], b: [0, 0, -1.5], r: 0.56 },
    { module: 'tank', a: [0, -0.45, -0.35], b: [0, -0.45, 0.75], r: 0.34 },
    { module: 'pilot', a: [0, 0.95, 0.45], b: [0, 0.2, 0.35], r: 0.2 },
    { module: 'body', a: [0, 0, -1.2], b: [0, 0.1, 1.5], r: 0.66 },
    { module: 'body', a: [0, 0.1, 1.5], b: [0, 0.3, 3.4], r: 0.48 },
    { module: 'body', a: [0, 0.3, 3.4], b: [0, 0.4, 5.3], r: 0.25 },
  ],
  toughness: {
    engine: 20,
    tank: 14,
    radiator: 3,
    pilot: 2.5,
    body: 56,
    wing: 37,
    tail: 34,
    armour: 0.85,
  },
  references: [
    { kind: 'speed', altitude: 0, value: mph(274), within: 0.05, source: TRIAL },
    { kind: 'speed', altitude: feet(19400), value: mph(318), within: 0.05, source: TRIAL },
    {
      kind: 'climb',
      altitude: feet(5000),
      value: feetPerMinute(1786),
      rating: 'climb',
      within: 0.1,
      source: `${BUAER}: 5.6 minutes to 10,000 ft`,
    },
  ],
  sources: {
    dimensions: { provenance: 'verified', note: BUAER },
    mass: { provenance: 'verified', note: BUAER },
    inertia: { provenance: 'estimated', note: 'radii of gyration usual for fighters of the class' },
    aerodynamics: {
      provenance: 'derived',
      note:
        'drag fitted to the level speeds in `references`; largest lift estimated from the NACA ' +
        '230 sections of the wing, no stalling speed of the trials was found',
    },
    gear: {
      provenance: 'estimated',
      note: 'narrow track read from drawings; strong enough for the deck of a carrier',
    },
    engine: {
      provenance: 'derived',
      note:
        'take-off power of 1200 hp and the three steps of the supercharger published; heights ' +
        'fitted to the level speeds. The climb includes the drag of open cooling flaps; the ' +
        'published rates of climb differ (1950 and 2300 ft/min near the ground)',
    },
    controls: {
      provenance: 'estimated',
      note: 'ailerons better than those of the A6M at high speed, as found in the trials of 1942',
    },
    guns: {
      provenance: 'verified',
      note: `six guns with 240 rounds each; places read from drawings`,
    },
  },
};
