import { msg } from '@df3d/shared';
import type { AircraftSpec } from './types.ts';
import { kmh } from './units.ts';

const DATA = 'published figures of the B-52G, US Air Force and Pima Air & Space Museum';

/** Racks of the long bay: nine rows of three. */
const BAY = Array.from(
  { length: 27 },
  (_, i) => [((i % 3) - 1) * 0.62, -1.2, -3.4 + Math.floor(i / 3) * 0.95] as const,
);

export const b52g: AircraftSpec = {
  id: 'b52g',
  name: 'Boeing B-52G Stratofortress',
  shortName: 'B-52G',
  nation: 'US',
  side: 'allies',
  role: 'bomber',
  piloted: true,
  year: 1961,
  remark: msg(
    'Everything takes long with it. Begin a turn early, and mind the speed on the way down.',
  ),
  length: 48.03,
  height: 12.4,
  mass: {
    loaded: 150_000,
    fuel: 55_000,
    inertia: { pitch: 9_500_000, yaw: 22_000_000, roll: 13_000_000 },
  },
  wing: {
    span: 56.39,
    area: 371.6,
    plan: { kind: 'taper', tipOverRoot: 0.4 },
    dihedralDeg: 2.5,
    incidenceDeg: 6,
    washoutDeg: 2,
    zeroLiftDeg: -1.2,
    clMaxRoot: 1.45,
    clMaxTip: 1.3,
    efficiency: 0.84,
    aileron: { from: 0.45, to: 0.72 },
    flap: { to: 0.62, clGain: 0.8, cdGain: 0.055, back: 1.5, start: 1 },
    rootY: 0.95,
    quarterZ: -8.45,
    sweepDeg: 35,
    thickness: { root: 0.14, tip: 0.08 },
  },
  tailplane: { area: 83.6, span: 15.85, back: 19.6, up: 0.4, clMax: 1.1 },
  fin: { area: 36, span: 6.6, back: 19.4, up: 4.2, clMax: 1.05 },
  fuselage: { sideArea: 130, sideCentreBack: -2.4 },
  staticMargin: 0.12,
  drag: {
    cd0: 0.0142,
    gear: 0.014,
    machCritical: 0.82,
    brakes: 0.035,
    waves: [
      [0, 0],
      [0.78, 0],
      [0.82, 0.0009],
      [0.86, 0.0042],
      [0.9, 0.013],
      [0.95, 0.032],
      [1, 0.055],
      [1.1, 0.06],
    ],
  },
  gear: {
    main: { x: 2.2, y: -3.1, z: 2.6, radius: 0.7 },
    tail: { y: -3.1, z: -10.5, radius: 0.7 },
    tailRetracts: true,
    nose: true,
    steers: 0.6,
    stroke: 0.5,
    sink: 3.2,
  },
  engine: {
    kind: 'jet',
    name: 'Pratt & Whitney J57-P-43WB',
    mounts: [9.9, 11.3, 18.2, 19.5].flatMap((x) => {
      const inner = x < 15;
      const at = { y: inner ? -0.75 : -0.3, z: inner ? 1.2 : 6.4 };
      return [
        { x: -x, ...at },
        { x, ...at },
      ];
    }),
    dry: 49.8,
    burnsDry: 0.079,
    spool: 6,
    lapse: 0.8,
  },
  controls: {
    // Spoilers on the wings only: this version has no ailerons.
    rollHelix: 0.042,
    aileronReversal: kmh(1200),
    elevatorDeg: 24,
    rudderDeg: 20,
    fullAileronTo: kmh(700),
    fullElevatorTo: kmh(640),
    fullRudderTo: kmh(480),
    eager: 0.55,
  },
  limits: {
    neverExceed: kmh(740),
    loadPositive: 3.75,
    loadNegative: -1.5,
    flown: 1.8,
    flapsTo: kmh(410),
  },
  guns: [],
  turrets: [
    {
      weapon: 'browning50m3',
      x: 0,
      y: 0.5,
      z: 25.2,
      facing: [0, 0, 1],
      halfAngleDeg: 42,
      rounds: 2400,
      barrels: 4,
    },
  ],
  bombs: { bomb: 'm117', places: BAY, cd: 0, counted: true, every: 0.14 },
  hull: [
    ...[9.9, 11.3, 18.2, 19.5].flatMap((x, i) => {
      const [y, z] = x < 15 ? [-0.75, -1.6] : [-0.3, 3.6];
      return [-1, 1].map((s, k) => ({
        module: 'engine' as const,
        a: [s * x, y, z] as const,
        b: [s * x, y, z + 2.6] as const,
        r: 0.6,
        index: i * 2 + k,
      }));
    }),
    { module: 'pilot', a: [0, 1.2, -20], b: [0, 0.4, -20.2], r: 0.5 },
    { module: 'tank', a: [0, 0.7, -11], b: [0, 0.7, -4], r: 0.9, index: 0 },
    { module: 'tank', a: [0, 0.6, 7], b: [0, 0.6, 15], r: 0.9, index: 1 },
    { module: 'body', a: [0, -0.1, -20.5], b: [0, 0, 12], r: 1.6 },
    { module: 'body', a: [0, 0.2, 12], b: [0, 0.6, 24.8], r: 1.15 },
  ],
  toughness: {
    engine: 26,
    tank: 34,
    radiator: 9,
    pilot: 4,
    body: 420,
    wing: 260,
    tail: 190,
    armour: 0.5,
  },
  nuclear: [
    {
      weapon: 'b28',
      places: [
        [-0.45, -1.2, -1.8],
        [0.45, -1.2, -1.8],
        [-0.45, -1.2, 2.2],
        [0.45, -1.2, 2.2],
      ],
      inside: true,
    },
    {
      weapon: 'b53',
      places: [
        [0, -1.2, -2],
        [0, -1.2, 2.4],
      ],
      inside: true,
    },
    {
      weapon: 'b41',
      places: [
        [0, -1.2, -2],
        [0, -1.2, 2.4],
      ],
      inside: true,
    },
  ],
  references: [
    {
      kind: 'speed',
      altitude: 10_700,
      value: 254.5,
      within: 0.05,
      source: `${DATA}: Mach 0.86, taken as its speed high up`,
    },
  ],
  sources: {
    dimensions: {
      provenance: 'derived',
      note: 'published span, length, height and wing area; everything else read from drawings',
    },
    mass: {
      provenance: 'estimated',
      note: 'up to 221 000 kg were published; here with about a third of its fuel left',
    },
    inertia: { provenance: 'estimated', note: 'radii of gyration usual for large bombers' },
    aerodynamics: {
      provenance: 'estimated',
      note: 'fitted to the largest Mach number that is published; lift, trim and drag at low speed are estimates',
    },
    gear: {
      provenance: 'estimated',
      note: 'four pairs of wheels under the hull and one at each wing tip are simplified to three legs',
    },
    engine: {
      provenance: 'derived',
      note: '11 200 lbf without the injection of water, which gave 13 750 lbf for the take-off and is left out; change with height and speed after Mattingly',
    },
    controls: { provenance: 'estimated', note: 'slow in roll, as reported; no figures were found' },
    guns: { provenance: 'verified', note: 'four Browning M3 in the tail with 600 rounds each' },
  },
};
