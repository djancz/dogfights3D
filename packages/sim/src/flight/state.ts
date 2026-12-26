import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { quat, vec, type Quat, type Vec3 } from '@df3d/shared';

/** What a pilot does in one step: a player, a bot and a remote player send the same thing. */
export interface PilotCommand {
  /** `assisted`: the instructor moves the controls; `direct`: the sticks are the controls. */
  mode: 'assisted' | 'direct';
  /** World direction the nose should point to; null = fly by the sticks alone. */
  aim: Vec3 | null;
  /** −1…1: pull, roll right, right rudder. With the instructor they override the aim. */
  pitch: number;
  roll: number;
  yaw: number;
  /** Share of the usable angle of attack the instructor may spend, 0…1. */
  effort: number;
  throttle: number;
  boost: boolean;
  flaps: boolean;
  gear: boolean;
  /** On the ground the brakes of the wheels, in the air the flaps that slow a dive. */
  brakes: boolean;
  firePrimary: boolean;
  fireSecondary: boolean;
  /** Leave the aircraft with the parachute. */
  bailOut: boolean;
  /** Lets a bomb go; held, one after the other. */
  dropBomb: boolean;
  /** Launches the chosen missile when its seeker has a target; one for each press. */
  launch: boolean;
  /** Changes to the next kind of missile; once for each press. */
  cycle: boolean;
  /** Throws out flares and chaff; held, one after the other. */
  decoy: boolean;
}

export const idleCommand = (): PilotCommand => ({
  mode: 'assisted',
  aim: null,
  pitch: 0,
  roll: 0,
  yaw: 0,
  effort: 1,
  throttle: 1,
  boost: false,
  flaps: false,
  gear: false,
  brakes: false,
  firePrimary: false,
  fireSecondary: false,
  bailOut: false,
  dropBomb: false,
  launch: false,
  cycle: false,
  decoy: false,
});

/** 1 = intact, 0 = gone. A wing at 0 has lost everything outside of `WING_BREAK`. */
export interface Health {
  leftWing: number;
  rightWing: number;
  tailplane: number;
  fin: number;
  fuselage: number;
  engines: number[];
  ailerons: number;
  elevator: number;
  rudder: number;
  /** Left and right main leg: 1 = sound, 0 = broken off. */
  legs: [number, number];
}

export const intact = (engines: number): Health => ({
  leftWing: 1,
  rightWing: 1,
  tailplane: 1,
  fin: 1,
  fuselage: 1,
  engines: Array.from({ length: engines }, () => 1),
  ailerons: 1,
  elevator: 1,
  rudder: 1,
  legs: [1, 1],
});

/** Contact with the ground, worked out anew in every step near it. */
export interface Touch {
  /** Height of the centre of gravity over the ground (m). */
  clearance: number;
  /** How far the left, right and tail wheel are pressed in (m); 0 = free. */
  wheels: [number, number, number];
  /** Speed (m/s) at which a wheel met the ground in this step, and the hull. */
  sink: number;
  blow: number;
  /** The hull lies on the ground. */
  belly: boolean;
  /** What is below is the deck of a ship. */
  deck: boolean;
  /** Angle (rad) the nose has to turn to the right to run down the middle of that deck. */
  lead: number;
}

/** Everything the next step of flight depends on; plain data, safe to copy and send. */
export interface FlightState {
  type: AircraftId;
  position: Vec3;
  velocity: Vec3;
  attitude: Quat;
  /** Body rates and their last change (rad/s, rad/s²). */
  rate: Vec3;
  rateChange: Vec3;
  /** Actual deflections −1…1. */
  controls: { pitch: number; roll: number; yaw: number };
  flaps: number;
  gear: number;
  brakes: number;
  /** Air brakes: 0 = closed, 1 = open. */
  airBrakes: number;
  /** The hook is down, and how hard (m/s²) a wire on a deck holds it; 0 = none has caught it. */
  hook: boolean;
  held: number;
  touch: Touch;
  throttle: number;
  boost: boolean;
  /** Slipstream speed added at the propeller disc; of a jet, how far the afterburner is lit (0…1). */
  inflow: number;
  rpm: number;
  power: number;
  thrust: number;
  /** Coolant left, and its heat: 1 is the limit. */
  coolant: number;
  heat: number;
  fuel: number;
  /** Weight (kg) and drag of what hangs under the aircraft. */
  burden: { mass: number; cd: number };
  /** Seconds the float carburettor has been without petrol. */
  starved: number;
  /** Load factor along the body up axis. */
  load: number;
  /** Wing angle from zero lift, sideslip (rad). */
  angle: number;
  sideslip: number;
  /** 0 = clean air, 1 = stalled. */
  stall: number;
  /** 0 = clear sight, 1 = unconscious; negative = red-out. */
  blackout: number;
  /** Strength of the grip on the stick: 1 = well, 0 = dead or gone. */
  pilot: number;
  /** Last aim of the pilot and how fast it moves (world axes, rad/s). */
  aim: Vec3;
  aimRate: Vec3;
  /** Seconds since the aim last moved, and how long it took from one move to the next. */
  aimAge: number;
  aimEvery: number;
  /** The instructor is pushing the nose down instead of rolling over. */
  pushing: boolean;
  health: Health;
}

export function createFlight(
  type: AircraftId,
  position: Vec3,
  velocity: Vec3,
  attitude: Quat,
  fuel: number,
): FlightState {
  const { engine } = AIRCRAFT[type];
  return {
    type,
    position: { ...position },
    velocity: { ...velocity },
    attitude: { ...attitude },
    rate: vec(),
    rateChange: vec(),
    controls: { pitch: 0, roll: 0, yaw: 0 },
    flaps: 0,
    gear: 0,
    brakes: 0,
    airBrakes: 0,
    hook: false,
    held: 0,
    touch: {
      clearance: Infinity,
      wheels: [0, 0, 0],
      sink: 0,
      blow: 0,
      belly: false,
      deck: false,
      lead: 0,
    },
    throttle: 1,
    boost: false,
    inflow: engine.kind === 'jet' ? 0 : 5,
    // A propeller of fixed pitch never lets the engine run that fast.
    rpm: engine.kind === 'jet' ? 5000 : engine.propeller.fixedFor ? engine.emergency.rpm : 2400,
    power: 0,
    thrust: 0,
    coolant: 1,
    heat: 0.75,
    fuel,
    burden: { mass: 0, cd: 0 },
    starved: 0,
    load: 1,
    angle: 0,
    sideslip: 0,
    stall: 0,
    blackout: 0,
    pilot: 1,
    aim: vec(),
    aimRate: vec(),
    aimAge: 0,
    aimEvery: 0,
    pushing: false,
    health: intact(engine.mounts.length),
  };
}

export const level = (): Quat => quat();
