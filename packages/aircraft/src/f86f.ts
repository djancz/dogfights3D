import { msg } from '@df3d/shared';
import type { AircraftSpec } from './types.ts';
import { feet, kmh, pounds } from './units.ts';

const DATA =
  'published figures of the F-86F with the J47-GE-27, Wikipedia after the sheets of the maker';
const GUN = { weapon: 'browning50m3', rounds: 300, group: 'primary' } as const;

export const f86f: AircraftSpec = {
  id: 'f86f',
  name: 'North American F-86F Sabre',
  shortName: 'F-86F',
  nation: 'US',
  side: 'allies',
  role: 'fighter',
  year: 1952,
  also: [1961],
  remark: msg(
    'It dives faster and rolls better than the MiG, which climbs away from it. Do not follow one upwards.',
  ),
  length: feet(37.54),
  height: feet(14.74),
  mass: {
    loaded: pounds(14_600),
    fuel: 1250,
    inertia: { pitch: 27_500, yaw: 35_500, roll: 10_300 },
  },
  wing: {
    span: feet(37.12),
    area: 28.06,
    plan: { kind: 'taper', tipOverRoot: 0.51 },
    dihedralDeg: 3,
    incidenceDeg: 1,
    washoutDeg: 2,
    zeroLiftDeg: -0.4,
    // The hard leading edge of the later F-86F, without slats.
    clMaxRoot: 1.22,
    clMaxTip: 1.12,
    efficiency: 0.82,
    aileron: { from: 0.5, to: 0.94 },
    flap: { to: 0.48, clGain: 0.75, cdGain: 0.09, back: 0.5, start: 0.6 },
    rootY: -0.42,
    quarterZ: -1.78,
    sweepDeg: 35,
    thickness: { root: 0.1, tip: 0.09 },
  },
  tailplane: { area: 3.25, span: 3.89, back: 4.75, up: 0.42, clMax: 1.5 },
  fin: { area: 3.1, span: 2.2, back: 4.4, up: 1.35, clMax: 1.05 },
  fuselage: { sideArea: 11.5, sideCentreBack: -0.4 },
  staticMargin: 0.08,
  drag: {
    cd0: 0.0128,
    gear: 0.028,
    machCritical: 0.86,
    waves: [
      [0, 0],
      [0.82, 0],
      [0.86, 0.0008],
      [0.9, 0.0035],
      [0.93, 0.0135],
      [0.96, 0.028],
      [1, 0.045],
      [1.1, 0.055],
    ],
  },
  airBrakes: { cd: 0.04, opens: 1.6 },
  gear: {
    main: { x: 1.27, y: -1.74, z: 0.5, radius: 0.33 },
    tail: { y: -1.74, z: -4, radius: 0.28 },
    tailRetracts: true,
    nose: true,
    stroke: 0.28,
    sink: 3.8,
  },
  engine: {
    kind: 'jet',
    name: 'General Electric J47-GE-27',
    mounts: [{ x: 0, y: 0.02, z: 5.35 }],
    dry: 26.3,
    burnsDry: 0.104,
    spool: 7,
    lapse: 0.85,
  },
  controls: {
    rollHelix: 0.085,
    aileronReversal: kmh(1900),
    elevatorDeg: 34,
    rudderDeg: 24,
    // Hydraulic, and the whole tailplane turns: they stay light when those of the MiG are stiff.
    fullAileronTo: kmh(950),
    fullElevatorTo: kmh(950),
    fullRudderTo: kmh(700),
  },
  limits: {
    neverExceed: kmh(1190),
    loadPositive: 11,
    loadNegative: -4.5,
    flown: 7,
    flapsTo: kmh(420),
  },
  suit: 1.2,
  guns: [
    { ...GUN, x: 0.62, y: 0.12, z: -3.6 },
    { ...GUN, x: -0.62, y: 0.12, z: -3.6 },
    { ...GUN, x: 0.66, y: -0.08, z: -3.6 },
    { ...GUN, x: -0.66, y: -0.08, z: -3.6 },
    { ...GUN, x: 0.65, y: -0.28, z: -3.6 },
    { ...GUN, x: -0.65, y: -0.28, z: -3.6 },
  ],
  turrets: [],
  bombs: null,
  nuclear: [{ weapon: 'mk12', places: [[-2.1, -0.95, -0.4]] }],
  hull: [
    { module: 'engine', a: [0, 0.18, 0.9], b: [0, 0.02, 4.4], r: 0.45 },
    { module: 'tank', a: [0, -0.3, -1.1], b: [0, -0.25, 0.5], r: 0.45 },
    { module: 'pilot', a: [0, 0.68, -2.2], b: [0, 0.05, -2.3], r: 0.22 },
    { module: 'body', a: [0, -0.05, -5], b: [0, 0, -2.4], r: 0.52 },
    { module: 'body', a: [0, 0, -2.4], b: [0, 0, 1.8], r: 0.74 },
    { module: 'body', a: [0, 0.02, 1.8], b: [0, 0.05, 5.1], r: 0.52 },
  ],
  toughness: {
    engine: 17,
    tank: 14,
    radiator: 4,
    pilot: 3,
    body: 70,
    wing: 42,
    tail: 36,
    armour: 0.7,
  },
  references: [
    { kind: 'speed', altitude: 0, value: kmh(1106), within: 0.04, source: DATA },
    { kind: 'speed', altitude: feet(35_000), value: kmh(964), within: 0.05, source: DATA },
    { kind: 'climb', altitude: 0, value: 45.7, rating: 'combat', within: 0.15, source: DATA },
  ],
  sources: {
    dimensions: {
      provenance: 'derived',
      note: 'published span, length and height; the wing of 302 square feet with its extended edge; tail read from drawings',
    },
    mass: {
      provenance: 'derived',
      note: '15 198 lb at take-off as published for the F-86F-40, less some of the fuel',
    },
    inertia: { provenance: 'estimated', note: 'radii of gyration usual for fighters of the class' },
    aerodynamics: {
      provenance: 'derived',
      note: 'fitted to the figures in `references`; the largest lift fits a published stalling speed of 124 mph; drag near the speed of sound is an estimate',
    },
    gear: { provenance: 'estimated', note: 'read from drawings, strength usual' },
    engine: {
      provenance: 'derived',
      note: '5910 lbf as published; change with speed and height after Mattingly; consumption and the time to full power are estimates',
    },
    controls: {
      provenance: 'estimated',
      note: 'hydraulic ailerons and tailplane as described; no measured roll was found',
    },
    guns: {
      provenance: 'verified',
      note: 'six Browning M3 with 1800 rounds; places read from drawings',
    },
  },
};
