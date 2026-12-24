/**
 * Aircraft as data. SI units; angles in degrees here, converted once when the
 * flight model is built. Body axes as in `@df3d/shared`: x right, y up, z back,
 * origin in the centre of gravity.
 */
export type AircraftId = 'spitfire1a' | 'bf109e4';
export type Side = 'allies' | 'axis';
export type Nation = 'GB' | 'DE';

/** How far a group of numbers can be trusted. */
export type Provenance = 'verified' | 'derived' | 'estimated';

export interface Source {
  provenance: Provenance;
  /** Document or method behind the numbers. */
  note: string;
}

export interface WingSpec {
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
  /** Span efficiency for induced drag. */
  efficiency: number;
  /** Ailerons between these fractions of the half span. */
  aileron: { from: number; to: number };
  /** Flaps from the root to this fraction of the half span. */
  flap: { to: number; clGain: number; cdGain: number };
  /** Height of the wing root against the centre of gravity. */
  rootY: number;
}

export interface TailSpec {
  area: number;
  span: number;
  /** Distance of its aerodynamic centre behind and above the centre of gravity. */
  back: number;
  up: number;
  clMax: number;
}

export interface EngineRating {
  /** Shaft power (kW) over the pressure altitude (m) without ram effect. */
  power: readonly (readonly [number, number])[];
  rpm: number;
  /** How much the coolant heats: 1 is what the radiator carries away at climbing speed. */
  heat: number;
}

export interface EngineSpec {
  name: string;
  cylinders: number;
  layout: 'vee' | 'inverted-vee' | 'radial';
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
    /** 1 = clockwise seen from the cockpit. */
    direction: 1 | -1;
    inertia: number;
  };
}

export interface ControlSpec {
  /** pb/2V with full ailerons. */
  rollHelix: number;
  /** Indicated speed (m/s) at which the wing twists so much that ailerons stop working. */
  aileronReversal: number;
  elevatorDeg: number;
  rudderDeg: number;
  /** Indicated speed (m/s) up to which the pilot can still reach full deflection. */
  fullAileronTo: number;
  fullElevatorTo: number;
  fullRudderTo: number;
}

export interface GunSpec {
  weapon: WeaponId;
  /** Muzzle position in body axes. */
  x: number;
  y: number;
  z: number;
  rounds: number;
  /** Fires with the machine guns, the cannon, or only by a gunner. */
  group: 'primary' | 'secondary';
}

export type WeaponId = 'browning303' | 'mg17' | 'mgffm' | 'mg15';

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
  kind: 'speed' | 'climb' | 'turnTime' | 'turnRadius' | 'stall';
  altitude: number;
  /** m/s; seconds or metres for the quickest and the tightest level turn. */
  value: number;
  rating?: 'climb' | 'combat' | 'emergency';
  /** Allowed relative error. */
  within: number;
  source: string;
}

export interface AircraftSpec {
  id: AircraftId;
  name: string;
  shortName: string;
  nation: Nation;
  side: Side;
  role: 'fighter' | 'bomber';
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
  drag: { cd0: number; gear: number; machCritical: number };
  engine: EngineSpec;
  controls: ControlSpec;
  limits: {
    /** Indicated airspeed that must not be exceeded. */
    neverExceed: number;
    loadPositive: number;
    loadNegative: number;
  };
  guns: readonly GunSpec[];
  references: readonly Reference[];
  sources: Record<
    'dimensions' | 'mass' | 'inertia' | 'aerodynamics' | 'engine' | 'controls' | 'guns',
    Source
  >;
}
