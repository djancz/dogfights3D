import type { MissileLoad, SensorSpec } from './missiles.ts';
import type { BombId, NuclearId } from './bombs.ts';

/**
 * Aircraft as data. SI units; angles in degrees here, converted once when the
 * flight model is built. Body axes as in `@df3d/shared`: x right, y up, z back,
 * origin in the centre of gravity.
 */
export type AircraftId =
  | 'spitfire1a'
  | 'bf109e4'
  | 'he111h3'
  | 'mustang3'
  | 'bf109g6'
  | 'f4f4'
  | 'a6m2'
  | 'camel'
  | 'se5a'
  | 'dr1'
  | 'albatros5a'
  | 're8'
  | 'dfw5'
  | 'sbd3'
  | 'g4m1'
  | 'f16a'
  | 'mig29'
  | 'su27'
  | 'f35a'
  | 'd3a1'
  | 'b5n2'
  | 'tbf1'
  | 'spad13'
  | 'fokker7'
  | 'hurricane1'
  | 'ju87b2'
  | 'f4u1'
  | 'ki43'
  | 'fw190a8'
  | 'me262'
  | 'f15c'
  | 'mig21bis'
  | 'jas39c'
  | 'su57'
  | 'f86f'
  | 'mig15bis'
  | 'b52g'
  | 'tu95m';
export type Side = 'allies' | 'axis';
export type Nation = 'GB' | 'DE' | 'US' | 'JP' | 'NL' | 'SU' | 'FR' | 'CZ';
/**
 * The spring over the Somme, the two summers over the Channel and the autumn over Guadalcanal, the last
 * year of the divided Germany, and an exercise of our days. Between them the jets over the
 * Yalu, and the bombers over the Arctic.
 */
export type Year = 1918 | 1940 | 1942 | 1944 | 1952 | 1961 | 1989 | 2020;

/** How far a group of numbers can be trusted. */
export type Provenance = 'verified' | 'derived' | 'estimated';

export interface Source {
  provenance: Provenance;
  /** Document or method behind the numbers. */
  note: string;
}

/** One of several wings above each other. */
export interface DeckSpec {
  span: number;
  area: number;
  dihedralDeg: number;
  /** Height of its root, and station of its quarter-chord line. */
  rootY: number;
  quarterZ: number;
  ailerons: boolean;
}

export interface WingSpec {
  /** Of a biplane or triplane: the widest span and the area of all wings. */
  span: number;
  area: number;
  /** Elliptic plan form, or straight taper with this tip/root chord ratio. */
  plan: { kind: 'elliptic' } | { kind: 'taper'; tipOverRoot: number };
  dihedralDeg: number;
  incidenceDeg: number;
  /** How much less incidence the tip has than the root. */
  washoutDeg: number;
  zeroLiftDeg: number;
  /** Largest section lift coefficient at the root and at the tip, slats closed or absent. */
  clMaxRoot: number;
  clMaxTip: number;
  /** Automatic slats over the outer part of the wing, as a fraction of the span. */
  slats?: { spanFraction: number; clMaxGain: number };
  /**
   * Span efficiency for induced drag. Several wings share the lift between them, so theirs may be
   * greater than 1 (Prandtl's theory of multiplanes).
   */
  efficiency: number;
  /**
   * Slender wings lift far beyond the angle of others, on vortices that cost much drag: how much at the
   * largest lift.
   */
  vortexDrag?: number;
  /** Ailerons between these fractions of the half span. */
  aileron: { from: number; to: number };
  /**
   * Flaps from the root to this fraction of the half span. Their lift acts `back` metres behind the
   * quarter chord. It matters for a swept wing, whose flaps stand ahead of the rest of it. A jet with
   * flaps that cost much drag takes off with the share `start` of them.
   */
  flap: { to: number; clGain: number; cdGain: number; back?: number; start?: number };
  /** Height of the wing root against the centre of gravity. */
  rootY: number;
  /** Station z of the quarter-chord line, where the wing is drawn and hit; at the root when it is swept. */
  quarterZ: number;
  /** Angle by which the quarter-chord line runs back. */
  sweepDeg?: number;
  /** Thickness over chord at the root and at the tip. */
  thickness: { root: number; tip: number };
  /** The wings of a biplane or triplane, the lowest one first; absent for a monoplane. */
  decks?: readonly DeckSpec[];
}

export interface TailSpec {
  area: number;
  span: number;
  /** Distance of its aerodynamic centre behind and above the centre of gravity; foreplanes stand ahead. */
  back: number;
  up: number;
  clMax: number;
  /** Two fins stand this far (m) from the middle on each side; `area` counts both. */
  apart?: number;
}

export interface EngineRating {
  /** Shaft power (kW) over the pressure altitude (m) without ram effect. */
  power: readonly (readonly [number, number])[];
  rpm: number;
  /** How much the coolant heats: 1 is what the radiator carries away at climbing speed. */
  heat: number;
}

/**
 * A jet engine: a turbofan with an afterburner, or without one an early turbojet. Thrust is given for one
 * engine standing still at sea level.
 */
export interface JetSpec {
  kind: 'jet';
  name: string;
  /** Middle of the nozzles in body axes. */
  mounts: readonly { x: number; y: number; z: number }[];
  /** Thrust (kN) at full power without and with the afterburner. */
  dry: number;
  wet?: number;
  /** Fuel (kg) for a newton of thrust and an hour. */
  burnsDry: number;
  burnsWet?: number;
  /** Seconds from idle to full power; 3.2 when nothing is given. */
  spool?: number;
  /** The thrust falls with this power of the density of the air; 0.7 when nothing is given. */
  lapse?: number;
}

export interface EngineSpec {
  kind?: 'piston';
  name: string;
  cylinders: number;
  /** The cylinders of a rotary turn with the propeller, and count in its moment of inertia. */
  layout: 'vee' | 'inverted-vee' | 'radial' | 'inline' | 'rotary' | 'turbine';
  /** Air is usual for radial and rotary engines, a liquid for all others. */
  cooling?: 'air';
  /** Slowest running (rpm); 900 when nothing is given. */
  idle?: number;
  /** Body positions of the engines. */
  mounts: readonly { x: number; y: number; z: number }[];
  /** Longest climb rating, full throttle, and the short emergency rating. */
  climb: EngineRating;
  combat: EngineRating;
  emergency: EngineRating;
  /** A float carburettor starves under negative load; fuel injection does not. */
  carburettor: 'float' | 'injection';
  propeller: {
    diameter: number;
    blades: number;
    /** Propeller turns per engine turn. */
    gear: number;
    /** Share of the shaft power that the blades turn into useful work, apart from induced losses. */
    efficiency: number;
    /**
     * Blades that cannot be turned suit one speed (m/s) only: there the engine reaches its rated rpm.
     * Slower, in a climb, they hold it back. Absent for propellers that keep the rpm constant.
     */
    fixedFor?: number;
    /** 1 = clockwise seen from the cockpit; 0 = two that turn against each other, without any torque. */
    direction: 1 | -1 | 0;
    inertia: number;
  };
}

export interface ControlSpec {
  /** pb/2V with full ailerons. */
  rollHelix: number;
  /** Indicated speed (m/s) at which the wing twists so much that ailerons stop working. */
  aileronReversal: number;
  /** Angles of a control surface that takes a third of the chord; more for those that take more. */
  elevatorDeg: number;
  rudderDeg: number;
  /** Indicated speed (m/s) up to which the pilot can still reach full deflection. */
  fullAileronTo: number;
  fullElevatorTo: number;
  fullRudderTo: number;
  /**
   * How fast (1/s) the instructor turns the path towards the aim; 1.5 when nothing is given. An
   * aircraft that takes long to bank swings from side to side when it is asked for too much.
   */
  eager?: number;
}

/**
 * Undercarriage with a tail wheel or skid. Places are where the tyres touch the ground, in body axes,
 * with the legs hanging free.
 */
export interface GearSpec {
  /** Right main wheel; the left one mirrors it. */
  main: { x: number; y: number; z: number; radius: number };
  tail: { y: number; z: number; radius: number };
  tailRetracts: boolean;
  /** The third wheel stands under the nose, and steers there. */
  nose?: true;
  /** How far (rad) that wheel swings at a walking pace, where it does so farther than usual. */
  steers?: number;
  /**
   * The legs do not fold; their drag counts in `cd0`. The lever then only tells the instructor that
   * the pilot wants to land.
   */
  fixed?: true;
  /** A hook under the tail catches the wires on the deck of a carrier. */
  hook?: true;
  /** A skid under the tail, and no brakes on the wheels. */
  skid?: true;
  /** Travel of the main legs. */
  stroke: number;
  /** Sinking speed (m/s) at touchdown that does no harm. */
  sink: number;
}

export interface GunSpec {
  weapon: WeaponId;
  /** Muzzle position in body axes. */
  x: number;
  y: number;
  z: number;
  rounds: number;
  /** Fires with the machine guns or with the cannon. */
  group: 'primary' | 'secondary';
}

/** A gun on a flexible mount with a gunner of its own. */
export interface TurretSpec {
  weapon: WeaponId;
  x: number;
  y: number;
  z: number;
  /** Middle of the field of fire in body axes, and its half angle in degrees. */
  facing: readonly [number, number, number];
  halfAngleDeg: number;
  /** Stands on top of the hull: its gunner holds his fire when his own aircraft is in the way. */
  open?: true;
  /** For all barrels together. */
  rounds: number;
  /** Barrels side by side that fire together; 1 when left out. */
  barrels?: number;
}

/** Flaps that open against the wind to hold the speed in a steep dive. */
export interface AirBrakeSpec {
  /** What they add to the drag coefficient of the wing area when they are open. */
  cd: number;
  /** Seconds they take to open. */
  opens: number;
}

/** Bombs an aircraft may carry. */
export interface BombLoad {
  bomb: BombId;
  /** Where each one hangs, in the order they are dropped. */
  places: readonly (readonly [number, number, number])[];
  /** Drag coefficient of the full load; 0 for a bay inside the hull. */
  cd: number;
  /** The loaded weight of the aircraft already counts them. */
  counted: boolean;
  /** Seconds between two bombs. */
  every: number;
}

/** Nuclear bombs of one kind, and where they hang. */
export interface NuclearLoad {
  weapon: NuclearId;
  places: readonly (readonly [number, number, number])[];
  /** Hangs in a bay, out of sight. */
  inside?: true;
}

/** What a bullet can find inside the hull. */
export type Module = 'engine' | 'tank' | 'radiator' | 'pilot' | 'body';

/** Capsule from `a` to `b` with radius `r`, in body axes. */
export interface HullPart {
  module: Module;
  a: readonly [number, number, number];
  b: readonly [number, number, number];
  r: number;
  /** Which engine or radiator of several. */
  index?: number;
}

/** How much damage each part takes before it fails; one rifle bullet does 1. */
export interface Toughness {
  engine: number;
  tank: number;
  radiator: number;
  pilot: number;
  body: number;
  wing: number;
  tail: number;
  /** Share of rifle bullets from behind that armour keeps from the pilot. */
  armour: number;
  /** How readily it catches fire against an aircraft with sealed tanks; 1 when left out. */
  fire?: number;
}

export type WeaponId =
  | 'vickers'
  | 'lewis'
  | 'lmg08'
  | 'parabellum'
  | 'm61'
  | 'gsh301'
  | 'gau22'
  | 'gsh23'
  | 'bk27'
  | 'browning50m3'
  | 'nr23'
  | 'n37'
  | 'am23'
  | 'browning303'
  | 'browning50'
  | 'mg17'
  | 'mgffm'
  | 'mg131'
  | 'mg151'
  | 'mg15'
  | 'ho103'
  | 'mk108'
  | 'type97'
  | 'type99'
  | 'browning30'
  | 'type92'
  | 'flak38'
  | 'bofors';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  calibre: number;
  roundsPerMinute: number;
  muzzleSpeed: number;
  /** Drag: the bullet loses speed as dv/ds = −k·ρ·v. */
  dragPerMetre: number;
  /** Damage of a hit at full speed; it falls with the energy left. */
  damage: number;
  /** Splash of explosive shells. */
  explosive: boolean;
  /** One standard deviation of the spread, in milliradians. */
  spreadMrad: number;
  tracerEvery: number;
  source: Source;
}

/** A flight-test figure the model has to reach. */
export interface Reference {
  /** `dive`: indicated speed that a steep dive settles at with the air brakes open. */
  kind: 'speed' | 'climb' | 'turnTime' | 'turnRadius' | 'stall' | 'dive';
  altitude: number;
  /** m/s; seconds or metres for the quickest and the tightest level turn. */
  value: number;
  rating?: 'climb' | 'combat' | 'emergency';
  /** Includes the listed bomb or torpedo load in a speed or climb check. */
  withStores?: true;
  /** Allowed relative error. */
  within: number;
  source: string;
}

/**
 * A dive bomber attacks ships and airfields from steep dives.
 * A torpedo bomber attacks ships with a torpedo from low over the sea.
 */
export type Role = 'fighter' | 'diveBomber' | 'torpedoBomber' | 'bomber';

export interface AircraftSpec {
  id: AircraftId;
  name: string;
  shortName: string;
  nation: Nation;
  side: Side;
  role: Role;
  /** A bomber that a player can fly; all others are left to bots. */
  piloted?: true;
  /** Battles of this year are its own. */
  year: Year;
  /** Other years in which it still flew. */
  also?: readonly Year[];
  /** What a player should know who chooses it, in the words of the game. */
  remark?: string;
  length: number;
  height: number;
  mass: {
    loaded: number;
    fuel: number;
    /** Moments of inertia about the body axes. */
    inertia: { pitch: number; yaw: number; roll: number };
  };
  wing: WingSpec;
  tailplane: TailSpec;
  fin: TailSpec;
  fuselage: { sideArea: number; sideCentreBack: number };
  /** Stability: neutral point behind the centre of gravity, in mean chords. */
  staticMargin: number;
  drag: {
    cd0: number;
    gear: number;
    machCritical: number;
    /** Drag that shock waves add, over the Mach number; without it a steep rise past `machCritical`. */
    waves?: readonly (readonly [number, number])[];
    /** Air brakes, opened with the wheel brakes in flight. */
    brakes?: number;
  };
  airBrakes?: AirBrakeSpec;
  gear: GearSpec;
  engine: EngineSpec | JetSpec;
  controls: ControlSpec;
  limits: {
    /** Indicated airspeed that must not be exceeded. */
    neverExceed: number;
    loadPositive: number;
    loadNegative: number;
    /** Largest load that is flown on purpose; 6.8 when nothing is given. */
    flown?: number;
    /** Speed (m/s) up to which flaps may be out; 90 when nothing is given. */
    flapsTo?: number;
  };
  /** How much more load (g) the suit and the reclined seat let the pilot bear. */
  suit?: number;
  guns: readonly GunSpec[];
  turrets: readonly TurretSpec[];
  /** A gunner sits with his back to the pilot and tells him what comes from behind. */
  watchesAstern?: true;
  bombs: BombLoad | null;
  /** Nuclear bombs it was made to carry, in place of all other bombs. */
  nuclear?: readonly NuclearLoad[];
  /** Guided missiles, those for close range first, and what finds targets for them. */
  missiles?: readonly MissileLoad[];
  sensors?: SensorSpec;
  hull: readonly HullPart[];
  toughness: Toughness;
  /** Its pilots had to fly without one. */
  parachute?: false;
  references: readonly Reference[];
  sources: Record<
    'dimensions' | 'mass' | 'inertia' | 'aerodynamics' | 'gear' | 'engine' | 'controls' | 'guns',
    Source
  >;
}
