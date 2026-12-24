import {
  clamp,
  copy,
  cross,
  dot,
  lerpVec,
  moveTowards,
  scale,
  set,
  smoothstep,
  unrotate,
  vec,
  type Vec3,
} from '@df3d/shared';
import { density, GRAVITY } from '@df3d/world';
import { authority, twistLoss, type Airframe } from './airframe.ts';
import type { FlightState, PilotCommand } from './state.ts';

/**
 * The instructor turns "point the nose there" into stick and rudder. It works in
 * two layers: the outer one asks for body rates, the inner one moves the controls
 * by comparing the wanted with the last measured angular acceleration, so it needs
 * no trim tables and copes with torque, gyroscopic forces and battle damage.
 */

/** Largest load the instructor pulls; more would only cost speed and sight. */
const LOAD_LIMIT = 6.8;
/** Full travel of a control takes the pilot this long (s). */
const TRAVEL = 0.16;

/** Rates per radian of error; found by a search over steps, circles and jinking targets. */
const POINT_RATE = 2.6;
const BANK_RATE = 5;
const ANGLE_RATE = 5;
const RATE_GAIN = { pitch: 9, roll: 9, yaw: 5 };

const aim = vec();
const up = vec();
const air = vec();
const gravityUp: Vec3 = vec(0, 1, 0);

const signed = (x: number, dead: number): number =>
  Math.abs(x) < dead ? 0 : (x - Math.sign(x) * dead) / (1 - dead);

export function stepControls(s: FlightState, frame: Airframe, cmd: PilotCommand, dt: number): void {
  const { spec } = frame;
  const c = spec.controls;
  const rho = density(s.position.y);
  unrotate(air, s.attitude, s.velocity);
  const speed = Math.max(Math.sqrt(dot(air, air)), 5);
  const q = 0.5 * rho * speed * speed;
  const reach = {
    pitch: authority(c.fullElevatorTo, q),
    roll: authority(c.fullAileronTo, q),
    yaw: authority(c.fullRudderTo, q),
  };
  // An unconscious pilot lets go.
  const grip = s.pilot * (1 - clamp((Math.abs(s.blackout) - 0.75) / 0.2, 0, 1));

  let pitch = cmd.pitch;
  let roll = cmd.roll;
  let yaw = cmd.yaw;
  if (cmd.mode === 'assisted') {
    followAim(s, cmd.aim, dt);
    const want = assist(s, frame, cmd, speed, q);
    const { inertia } = spec.mass;
    // The tail also feels the slipstream.
    const tailQ = q + 0.5 * rho * 0.7 * ((speed + 1.8 * s.inflow) ** 2 - speed ** 2);
    const elevator = Math.max(frame.elevatorPower * tailQ, 1) * Math.max(s.health.elevator, 0.15);
    const aileron =
      Math.max(frame.aileronPower * q * twistLoss(spec, q), 1) * Math.max(s.health.ailerons, 0.15);
    const rudder = Math.max(frame.rudderPower * tailQ, 1) * Math.max(s.health.rudder, 0.15);
    pitch =
      s.controls.pitch +
      (((want.pitch - s.rate.x) * RATE_GAIN.pitch - s.rateChange.x) * inertia.pitch) / elevator;
    roll =
      s.controls.roll +
      (((want.roll + s.rate.z) * RATE_GAIN.roll + s.rateChange.z) * inertia.roll) / aileron;
    yaw =
      s.controls.yaw +
      (((want.yaw + s.rate.y) * RATE_GAIN.yaw + s.rateChange.y) * inertia.yaw) / rudder;
  }
  const step = dt / TRAVEL;
  const k = s.controls;
  k.pitch = moveTowards(k.pitch, clamp(pitch, -reach.pitch, reach.pitch) * grip, step);
  k.roll = moveTowards(k.roll, clamp(roll, -reach.roll, reach.roll) * grip, step);
  k.yaw = moveTowards(k.yaw, clamp(yaw, -reach.yaw, reach.yaw) * grip, step);
  s.throttle = moveTowards(s.throttle, clamp(cmd.throttle, 0, 1), dt * 1.5);
  s.boost = cmd.boost;
  s.flaps = moveTowards(s.flaps, cmd.flaps && speed < 90 ? 1 : 0, dt / 1.5);
  s.gear = moveTowards(s.gear, cmd.gear ? 1 : 0, dt / 6);
}

/** Longest jump of the aim (rad) within a step that still counts as steady motion. */
const AIM_JUMP = 0.06;
const AIM_SMOOTHING = 0.1;
const motion = vec();

/** Learns how fast the aim moves, so that a circling target is not chased with a lag. */
function followAim(s: FlightState, target: Vec3 | null, dt: number): void {
  if (!target) {
    set(s.aim, 0, 0, 0);
    set(s.aimRate, 0, 0, 0);
    return;
  }
  const known = dot(s.aim, s.aim) > 0.5;
  cross(motion, s.aim, target);
  const jump = Math.sqrt(dot(motion, motion));
  if (!known || jump > AIM_JUMP) scale(motion, motion, 0);
  else scale(motion, motion, Math.min(1, 0.9 / Math.max(jump / dt, 1e-6)) / dt);
  lerpVec(s.aimRate, s.aimRate, motion, Math.min(1, dt / AIM_SMOOTHING));
  copy(s.aim, target);
}

const want = { pitch: 0, roll: 0, yaw: 0 };

/** Wanted body rates: pitch up, roll right, nose right (rad/s). */
function assist(
  s: FlightState,
  frame: Airframe,
  cmd: PilotCommand,
  speed: number,
  q: number,
): typeof want {
  const { spec } = frame;
  const weight = spec.mass.loaded * GRAVITY;
  const liftPerAngle =
    (q * spec.wing.area * frame.wingSlope * (s.health.leftWing + s.health.rightWing)) / 2;
  unrotate(up, s.attitude, gravityUp);

  // Usable angles: just short of the stall, or as much as the load limit allows.
  const effort = clamp(cmd.effort, 0.1, 1);
  const stallAngle = frame.stallAngle * 0.93 * effort + s.flaps * 0.05;
  const largest = Math.min(stallAngle, (LOAD_LIMIT * effort ** 1.5 * weight) / liftPerAngle);
  const float = spec.engine.carburettor === 'float';
  const smallest = Math.max(
    -0.5 * frame.stallAngle,
    ((float ? 0.12 : -1.2) * weight) / liftPerAngle,
  );
  // Rotation of the flight path; holding an angle of attack means turning with it.
  const path = ((s.load - up.y) * GRAVITY) / speed;
  const pitchMost = path + ANGLE_RATE * (largest - s.angle);
  const pitchLeast = path + ANGLE_RATE * (smallest - s.angle);

  const rollMost =
    frame.rollPerSpeed * speed * authority(spec.controls.fullAileronTo, q) * twistLoss(spec, q);
  const stickPitch = signed(cmd.pitch, 0.02);
  const stickRoll = signed(cmd.roll, 0.02);
  const stickYaw = signed(cmd.yaw, 0.02);

  let pitchRate = 0;
  let rollRate = 0;
  let slip = 0;

  if (cmd.aim) {
    unrotate(aim, s.attitude, cmd.aim);
    const ahead = -aim.z;
    const off = Math.acos(clamp(ahead, -1, 1));
    const side = Math.sqrt(aim.x * aim.x + aim.y * aim.y);
    const right = side > 1e-6 ? (aim.x / side) * off : 0;
    const above = side > 1e-6 ? (aim.y / side) * off : off > 1 ? off : 0;

    // Motion of the aim itself, as seen from the cockpit.
    unrotate(motion, s.attitude, s.aimRate);
    const trust = 1 - smoothstep(0.35, 0.9, off);
    const aimRight = -motion.y * trust;
    const aimUp = motion.x * trust;

    // Roll first, then pull: with the target abeam a pull moves it around the clock, and
    // pulling faster than the wings can follow only flies a barrel around it.
    const abeam = Math.max(Math.abs(right), 1e-4);
    pitchRate = Math.min(POINT_RATE * above, (0.4 * rollMost * off * off) / abeam) + aimUp;

    // Where the turn would carry the nose while the wings come back to level: a slow
    // roller has to start levelling out long before it points at the target.
    const horizon = Math.max(Math.sqrt(up.x * up.x + up.y * up.y), 0.05);
    const sin = -up.x / horizon;
    const cos = up.y / horizon;
    const settle = Math.min(0.2 + (0.2 * Math.abs(Math.atan2(sin, cos))) / rollMost, 3);
    const steep =
      cos > 0 ? clamp(sin / Math.max(cos, 0.3), -2.5, 2.5) * smoothstep(0, 0.3, cos) : 0;
    const wanted = aimRight * cos + aimUp * sin;
    const drift = ((GRAVITY * horizon * steep) / speed - wanted) * settle;
    const missRight = right - drift * cos;
    const missAbove = above - drift * sin;

    // Bank so that lift points where the path has to go, gravity included.
    const urge = Math.min(1.5, 3 * rollMost);
    const miss = Math.sqrt(missRight * missRight + missAbove * missAbove);
    const turn = Math.min(speed * urge * miss, LOAD_LIMIT * GRAVITY * 1.5);
    let liftRight = up.x * GRAVITY + speed * aimRight;
    let liftUp = up.y * GRAVITY + speed * aimUp;
    if (miss > 1e-6) {
      liftRight += (missRight / miss) * turn;
      liftUp += (missAbove / miss) * turn;
    }
    // A dive that a push reaches soon is pushed, a longer one is rolled over and pulled.
    const pushLoad = (smallest * liftPerAngle) / weight;
    const pushRate = (Math.max(up.y - pushLoad, 0.05) * GRAVITY) / speed;
    const patience = s.pushing ? 3.6 : 2.4;
    s.pushing =
      above < 0 && off < pushRate * patience && Math.abs(right) < 0.9 * off + 0.02 && up.y > -0.2;
    if (s.pushing) {
      liftRight = up.x * GRAVITY + speed * aimRight + (missRight / Math.max(miss, 1e-6)) * turn;
      liftUp = Math.max(up.y * GRAVITY, 3);
    }
    const bank = Math.atan2(liftRight, liftUp);
    rollRate = clamp(BANK_RATE * bank, -rollMost, rollMost);
    // Fine aim with the rudder while the wings are still coming round.
    if (off < 0.12) slip = clamp(-right * 0.9, -0.07, 0.07);
  }

  if (stickPitch !== 0) {
    // The stick asks for a share of the usable angle on top of level flight.
    const rest = clamp((up.y * weight) / liftPerAngle, smallest, largest);
    const angle =
      stickPitch > 0 ? rest + stickPitch * (largest - rest) : rest - stickPitch * (smallest - rest);
    pitchRate = path + ANGLE_RATE * (angle - s.angle);
  }
  if (stickRoll !== 0) rollRate = stickRoll * rollMost;
  if (stickYaw !== 0) slip = -stickYaw * 0.16;

  want.pitch = clamp(pitchRate, Math.min(pitchLeast, pitchMost), pitchMost);
  want.roll = rollRate;
  // Turn with the path and bring the sideslip to the wanted value.
  const sideways = (up.x * GRAVITY) / speed;
  want.yaw = sideways + 2.6 * (s.sideslip - slip);
  return want;
}
