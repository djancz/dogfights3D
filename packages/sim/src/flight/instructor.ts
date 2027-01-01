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
import { density, GRAVITY, speedOfSound } from '@df3d/world';
import { authority, twistLoss, type Airframe } from './airframe.ts';
import { FLAP_REACH, liftLeft } from './dynamics.ts';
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
/** How fast (1/s) the path turns towards the aim, for aircraft that bank quickly. */
const EAGER = 1.5;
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
    const phase = nearGround(s, frame, cmd, speed, rho);
    const eased =
      phase === 'climb-out'
        ? climbOut(cmd)
        : phase === 'approach'
          ? onPath(s, frame, cmd, q)
          : phase === 'flare'
            ? withRise(cmd, noseOver(s))
            : cmd;
    assist(s, frame, eased, speed, q);
    if (phase === 'roll') rollAlong(s, frame, cmd, speed, rho);
    else if (phase === 'flare') flare(s, frame, cmd, speed, q);
    const { inertia } = spec.mass;
    // The tail also feels the slipstream.
    const inflow = spec.engine.kind === 'jet' ? 0 : s.inflow;
    const tailQ = q + 0.5 * rho * 0.7 * ((speed + 1.8 * inflow) ** 2 - speed ** 2);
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
    if (phase === 'roll') {
      // With the tail wheel on the ground the pedals steer directly.
      if (s.touch.wheels[2] > 0) yaw = steer(s, cmd, speed);
      // Without a stream of air the controls rest in the middle.
      const flow = smoothstep(7, 15, speed + 0.4 * inflow * s.throttle);
      pitch *= flow;
      roll *= flow;
      yaw *= smoothstep(5, 6.5, speed);
    }
  }
  const step = dt / TRAVEL;
  const k = s.controls;
  k.pitch = moveTowards(k.pitch, clamp(pitch, -reach.pitch, reach.pitch) * grip, step);
  k.roll = moveTowards(k.roll, clamp(roll, -reach.roll, reach.roll) * grip, step);
  k.yaw = moveTowards(k.yaw, clamp(yaw, -reach.yaw, reach.yaw) * grip, step);
  s.throttle = moveTowards(s.throttle, clamp(cmd.throttle, 0, 1), dt * 1.5);
  s.boost = cmd.boost;
  // Fly-by-wire lowers the flaps together with the wheels.
  const lowered = cmd.flaps || (spec.engine.kind === 'jet' && cmd.gear);
  const slowly = speed < (spec.limits.flapsTo ?? 90);
  const { wheels } = s.touch;
  // Once down for a landing they stay there, whatever the throttle does.
  const { start = 1 } = spec.wing.flap;
  const leaving = cmd.throttle > LEAVING && (wheels[0] + wheels[1] > 0 || s.flaps <= start);
  const down = leaving && !cmd.flaps ? start : 1;
  s.flaps = moveTowards(s.flaps, lowered && slowly ? down : 0, dt / 1.5);
  // The lever is locked while the legs carry weight.
  if (wheels[0] + wheels[1] === 0 || cmd.gear)
    s.gear = moveTowards(s.gear, cmd.gear ? 1 : 0, dt / 6);
  // With the throttle closed the instructor brakes once the wings no longer carry.
  const rolling = s.touch.clearance < frame.gear.standing + 0.5;
  // Nobody tips over on three wheels with one of them in front.
  const share = frame.gear.nose ? 1.3 : 0.7;
  const slow =
    speed < (cmd.mode === 'assisted' ? share * stallSpeed(frame, rho, s.burden.mass) : 5.5);
  const parked = cmd.throttle < 0.05 && rolling && slow;
  s.brakes = moveTowards(s.brakes, cmd.brakes || parked ? 1 : 0, dt * 3);
  if (spec.airBrakes)
    s.airBrakes = moveTowards(
      s.airBrakes,
      cmd.brakes && !rolling && s.gear === 0 ? 1 : 0,
      dt / spec.airBrakes.opens,
    );
}

/** Longest jump of the aim (rad) between two commands that still counts as steady motion. */
const AIM_JUMP = 0.12;
/** Fastest motion the instructor follows ahead of time (rad/s). */
const AIM_FASTEST = 0.9;
const AIM_SMOOTHING = 0.1;
/** Without news for this long the aim stands still (s). */
const AIM_PATIENCE = 0.1;
const motion = vec();

/**
 * Learns how fast the aim moves, so that a circling target is not chased with a lag. Commands
 * come less often than steps, from a screen as well as from a bot, so the motion is measured
 * from one change of the aim to the next.
 */
function followAim(s: FlightState, target: Vec3 | null, dt: number): void {
  if (!target) {
    set(s.aim, 0, 0, 0);
    set(s.aimRate, 0, 0, 0);
    return;
  }
  s.aimAge += dt;
  cross(motion, s.aim, target);
  const jump = Math.sqrt(dot(motion, motion));
  const known = dot(s.aim, s.aim) > 0.5;
  if (known && jump < 1e-6) {
    // Nothing new; only when the next change is overdue has the aim come to rest.
    if (s.aimAge > Math.min(1.5 * s.aimEvery, AIM_PATIENCE) + dt) {
      set(motion, 0, 0, 0);
      lerpVec(s.aimRate, s.aimRate, motion, Math.min(1, dt / AIM_SMOOTHING));
    }
    return;
  }
  const age = Math.min(s.aimAge, AIM_PATIENCE);
  if (!known || jump > AIM_JUMP) scale(motion, motion, 0);
  else scale(motion, motion, Math.min(1, AIM_FASTEST / (jump / age)) / age);
  lerpVec(s.aimRate, s.aimRate, motion, Math.min(1, age / AIM_SMOOTHING));
  copy(s.aim, target);
  s.aimEvery = age;
  s.aimAge = 0;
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
  const weight = weightOf(s, frame);
  const liftPerAngle =
    (q * spec.wing.area * frame.wingSlope * (s.health.leftWing + s.health.rightWing)) / 2;
  unrotate(up, s.attitude, gravityUp);

  // Usable angles: just short of the stall, or as much as the load limit allows. Flaps lift as
  // if the wing stood at a larger angle.
  const effort = clamp(cmd.effort, 0.1, 1);
  const angle = s.angle + s.flaps * frame.flapAngle;
  const stallAngle = usable(s, frame) * 0.93 * effort;
  const pulled = spec.limits.flown ?? LOAD_LIMIT;
  const most = Math.min(pulled, 0.7 * spec.limits.loadPositive);
  const largest = Math.min(stallAngle, (most * effort ** 1.5 * weight) / liftPerAngle);
  const float = spec.engine.kind !== 'jet' && spec.engine.carburettor === 'float';
  // Nobody pushes a giant until its crew floats under the roof.
  const lightest = pulled < 3 ? 0.35 : float ? 0.12 : -1.2;
  const smallest = Math.max(-0.5 * frame.stallAngle, (lightest * weight) / liftPerAngle);
  // Rotation of the flight path; holding an angle of attack means turning with it.
  const path = ((s.load - up.y) * GRAVITY) / speed;
  const jet = spec.engine.kind === 'jet';
  const room = largest - angle;
  // Heavy and nearly without stability, a jet has to be stopped in time before the largest angle.
  const stopping = (0.35 * frame.elevatorPower * q) / spec.mass.inertia.pitch;
  const pitchMost =
    path +
    (jet && room > 0
      ? Math.min(ANGLE_RATE * room, Math.sqrt(2 * stopping * room))
      : ANGLE_RATE * room);
  const pitchLeast = path + ANGLE_RATE * (smallest - angle);

  // A fast roll at a large angle would turn that angle into sideslip.
  const calm = jet ? 1 - 0.65 * smoothstep(0.3, 1, Math.abs(angle) / frame.stallAngle) : 1;
  const rollMost =
    calm *
    frame.rollPerSpeed *
    speed *
    authority(spec.controls.fullAileronTo, q) *
    twistLoss(spec, q);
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
    const eager = spec.controls.eager ?? EAGER;
    const urge = Math.min(eager, 2 * eager * rollMost);
    const miss = Math.sqrt(missRight * missRight + missAbove * missAbove);
    // An airliner of its time that may not be loaded with two g has to turn with less bank.
    const hardest = pulled < 3 ? Math.sqrt(pulled * pulled - 1) : pulled * 1.5;
    const turn = Math.min(speed * urge * miss, hardest * GRAVITY);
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
    const wanted =
      stickPitch > 0 ? rest + stickPitch * (largest - rest) : rest - stickPitch * (smallest - rest);
    pitchRate = path + ANGLE_RATE * (wanted - angle);
  }
  if (stickRoll !== 0) rollRate = stickRoll * rollMost;
  if (stickYaw !== 0) slip = -stickYaw * 0.16;

  want.pitch = clamp(pitchRate, Math.min(pitchLeast, pitchMost), pitchMost);
  want.roll = rollRate;
  // Turn with the path and bring the sideslip to the wanted value.
  const sideways = (up.x * GRAVITY) / speed;
  want.yaw = sideways + 2.6 * (s.sideslip - slip);
  // The computer of a jet rolls it about its path, not about its hull.
  if (jet) want.yaw += clamp(rollRate, -rollMost, rollMost) * Math.tan(clamp(s.angle, -0.5, 0.5));
  return want;
}

const weightOf = (s: FlightState, frame: Airframe): number =>
  (frame.spec.mass.loaded + s.burden.mass) * GRAVITY;

/** What the wings have to carry: foreplanes take a part of the weight. */
function forWings(s: FlightState, { foreplanes }: Airframe, weight: number, q: number): number {
  if (!foreplanes) return weight;
  return weight - q * foreplanes.lift * (s.angle + foreplanes.turn * s.controls.pitch);
}

/** What the instructor does close to the ground. */
type Phase = 'flight' | 'roll' | 'climb-out' | 'approach' | 'flare';

/** Angle at which the first strip stalls, with the lift of the flaps counted as angle. */
function usable(s: FlightState, frame: Airframe): number {
  const clean = frame.stallAngle + (1 - 2 * (1 - FLAP_REACH)) * frame.flapAngle * s.flaps;
  // Pilots of propeller aircraft have to feel it coming; the computer of a jet knows.
  if (frame.spec.engine.kind !== 'jet') return clean;
  return clean * liftLeft(Math.sqrt(dot(s.velocity, s.velocity)) / speedOfSound(s.position.y));
}

/** Speed at which the wings just carry the aircraft with everything retracted. */
export function stallSpeed(frame: Airframe, rho: number, burden = 0): number {
  const { mass, wing } = frame.spec;
  return Math.sqrt((2 * (mass.loaded + burden) * GRAVITY) / (rho * wing.area * wing.clMaxRoot));
}

/** How far (rad) the nose of a jet is raised to leave the runway. */
const ROTATION = 0.2;
/** Angle (rad) that stays between the tail and the runway. */
const CLEAR = 0.045;
const raisedNose = ({ gear }: Airframe): number => Math.min(ROTATION, gear.scrape - CLEAR);

/** Throttle above which a pilot near the ground wants to climb away. */
const LEAVING = 0.62;

function nearGround(
  s: FlightState,
  frame: Airframe,
  cmd: PilotCommand,
  speed: number,
  rho: number,
): Phase {
  const { clearance, wheels } = s.touch;
  const high = clearance - frame.gear.standing;
  if (s.gear === 0 && !frame.gear.fixed) return 'flight';
  if (wheels[0] + wheels[1] > 0 && high < 0.5) return 'roll';
  // Legs that never fold say nothing about landing; the lever does.
  if (s.gear === 0) return 'flight';
  const up = cmd.aim ? cmd.aim.y : 0;
  if (cmd.throttle > LEAVING && high < 45)
    return speed < 1.7 * stallSpeed(frame, rho, s.burden.mass) && up > -0.12 && cmd.pitch === 0
      ? 'climb-out'
      : 'flight';
  if (s.gear < 0.9 || cmd.pitch > 0.02) return 'flight';
  // The faster it sinks, the higher the round-out has to begin.
  const jet = frame.gear.nose;
  const low = jet ? 24 : 13;
  // A gust or too much speed may lift it once more; it still wants to land.
  if (high < Math.max(low, -2.6 * s.velocity.y) && s.velocity.y < (jet ? 4 : 2)) return 'flare';
  return s.flaps > 0.5 && up < 0.12 ? 'approach' : 'flight';
}

const raised = vec();

/** The same command with the aim lifted to another height over the horizon (rad). */
function withRise(cmd: PilotCommand, rise: number): PilotCommand {
  if (!cmd.aim) return cmd;
  const flat = Math.max(Math.sqrt(cmd.aim.x ** 2 + cmd.aim.z ** 2), 1e-3);
  const k = Math.cos(rise) / flat;
  set(raised, cmd.aim.x * k, Math.sin(rise), cmd.aim.z * k);
  return { ...cmd, aim: raised };
}

const riseOf = (cmd: PilotCommand): number => (cmd.aim ? Math.asin(clamp(cmd.aim.y, -1, 1)) : 0);

/** Angle of the nose over the horizon. */
function noseOver(s: FlightState): number {
  unrotate(up, s.attitude, gravityUp);
  return Math.asin(clamp(-up.z, -1, 1));
}

/** Straight after take-off the nose stays up, even when the pilot looks at the horizon. */
const climbOut = (cmd: PilotCommand): PilotCommand => withRise(cmd, Math.max(riseOf(cmd), 0.17));

/**
 * With wheels and flaps down the aim is the path, not the nose: the pilot looks at the place
 * where he wants to touch down, and the instructor finds the attitude that leads there.
 */
function onPath(s: FlightState, frame: Airframe, cmd: PilotCommand, q: number): PilotCommand {
  const { spec } = frame;
  const wing = (s.health.leftWing + s.health.rightWing) / 2;
  const needed =
    forWings(s, frame, weightOf(s, frame), q) /
    (q * spec.wing.area * frame.wingSlope * Math.max(wing, 0.3));
  const most = usable(s, frame);
  const nose = Math.min(needed, most * 0.9) - s.flaps * frame.flapAngle - frame.wingRigging;
  // Too slow to hold the path: rather sink with some speed in hand than drop at the stall.
  const droop = 0.18 * smoothstep(0.7, 0.95, needed / most);
  return withRise(cmd, riseOf(cmd) + nose - droop);
}

/** Wanted rates on the wheels: wings level, tail up when fast enough, then off the ground. */
function rollAlong(
  s: FlightState,
  frame: Airframe,
  cmd: PilotCommand,
  speed: number,
  rho: number,
): void {
  const share = speed / stallSpeed(frame, rho, s.burden.mass);
  unrotate(up, s.attitude, gravityUp);
  // Angle of the nose over the horizon.
  const nose = Math.asin(clamp(-up.z, -1, 1));
  const tailDown = frame.gear.standingPitch;
  let level = tailDown;
  if (frame.gear.nose) {
    // On three level wheels until the wings are ready to carry, then the nose comes up.
    const rotate = cmd.throttle > LEAVING && share > 1.02;
    want.pitch = clamp(1.4 * ((rotate ? raisedNose(frame) : level) - nose), -0.12, 0.14);
    want.roll = 2.5 * Math.atan2(up.x, Math.max(up.y, 0.2));
    want.yaw = clamp(1.6 * astray(s, cmd) + 0.5 * cmd.yaw, -0.5, 0.5);
    return;
  }
  if (cmd.throttle > LEAVING)
    level = share < 0.5 ? tailDown : share < 1.08 ? tailDown * 0.35 : tailDown * 0.85;
  // After a fast touchdown it runs on the main wheels: lowering the tail would lift it off again.
  else if (share > 0.85) level = tailDown * 0.35;
  want.pitch = clamp(1.8 * (level - nose), -0.35, 0.3);
  // Slowing down, the stick comes back and keeps the tail on the ground.
  if (cmd.throttle <= LEAVING && share <= 0.85) want.pitch = 0.25;
  want.roll = 2.5 * Math.atan2(up.x, Math.max(up.y, 0.2));
  want.yaw = clamp(1.6 * astray(s, cmd) + 0.5 * cmd.yaw, -0.5, 0.5);
}

/** Whoever stands farther (rad) from the way of a deck than this does not want to take off. */
const ALONG = 0.9;

/** Angle from the nose to the direction the pilot wants to roll in; right is positive. */
function astray(s: FlightState, cmd: PilotCommand): number {
  // A deck is too narrow to look around during the take-off: the instructor keeps to its middle.
  const { deck, lead } = s.touch;
  if (deck && cmd.throttle > LEAVING && Math.abs(lead) < ALONG) return lead;
  if (!cmd.aim) return 0;
  unrotate(aim, s.attitude, cmd.aim);
  return Math.atan2(aim.x, -aim.z);
}

/** Rudder that holds or finds the direction of the aim while rolling. */
function steer(s: FlightState, cmd: PilotCommand, speed: number): number {
  const turning = -s.rate.y;
  if (cmd.yaw !== 0) return cmd.yaw * 0.8 - turning * 0.8;
  if (!cmd.aim) return clamp(-turning * 3 - s.sideslip * 2, -1, 1);
  const quick = clamp(speed / 14, 0.45, 1);
  return clamp((3.2 * astray(s, cmd)) / quick - 2.4 * turning * quick, -1, 1);
}

/** A giant (m/s) is set down more firmly: the air under its long wings would carry it past the strip. */
const GIANT_DOWN = 1.1;
/** Vertical speed (m/s) between which an aircraft is set down on a ship. */
const ONTO_DECK = [-3.2, -2.3] as const;

/**
 * Holds off over the runway: the closer the ground, the more gently it may come up. The aim only
 * gives the direction; banking after a point below the nose would put a wing tip into the ground.
 */
function flare(s: FlightState, frame: Airframe, cmd: PilotCommand, speed: number, q: number): void {
  const { spec } = frame;
  const weight = weightOf(s, frame);
  const high = Math.max(0, s.touch.clearance - frame.gear.standing);
  // As the pilot points, but never faster than the height left allows, and never away again. A deck
  // is too short to hold off over it: the aircraft is flown down onto the wires.
  const gently = (spec.limits.flown ?? 9) < 3 ? GIANT_DOWN : 0.5;
  const [fast, slow] = s.touch.deck ? ONTO_DECK : [-gently - 0.36 * high, -gently - 0.3 * high];
  const climb = clamp(speed * Math.sin(riseOf(cmd)), fast, slow);
  unrotate(up, s.attitude, gravityUp);
  const wing = (s.health.leftWing + s.health.rightWing) / 2;
  const liftPerAngle = q * spec.wing.area * frame.wingSlope * wing;
  const load = clamp(1 + (1.6 * (climb - s.velocity.y)) / GRAVITY, 0.75, 1.8);
  const carried = forWings(s, frame, load * weight, q);
  const angle = Math.min(carried / liftPerAngle, usable(s, frame) * 0.97);
  const path = ((s.load - up.y) * GRAVITY) / speed;
  want.pitch = clamp(path + ANGLE_RATE * (angle - s.flaps * frame.flapAngle - s.angle), -0.3, 0.5);
  // Higher than this a jet would strike the runway with its nozzles.
  if (frame.gear.nose)
    want.pitch = Math.min(want.pitch, 2 * (frame.gear.scrape - CLEAR - noseOver(s)));
}
