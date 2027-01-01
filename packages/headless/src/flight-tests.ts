import { AIRCRAFT, BOMBS, eraOf, type AircraftId, type Reference } from '@df3d/aircraft';
import { clamp, fromHeading, length, moveTowards, quat, rotate, vec } from '@df3d/shared';
import {
  buildAirframe,
  CLIMB_THROTTLE,
  createFlight,
  idleCommand,
  stepControls,
  stepFlight,
  type Airframe,
  type FlightState,
  type PilotCommand,
} from '@df3d/sim';
import { density, trueToIndicated } from '@df3d/world';

/** Test flights: a simple test pilot flies the same model and instructor as the game. */
const DT = 1 / 120;

export interface TestAircraft {
  frame: Airframe;
  state: FlightState;
  cmd: PilotCommand;
}

export function airborne(
  id: AircraftId,
  altitude: number,
  speed: number,
  pitch = 0,
  withStores = false,
): TestAircraft {
  const spec = AIRCRAFT[id];
  const attitude = fromHeading(quat(), 0, pitch);
  const velocity = rotate(vec(), attitude, vec(0, 0, -speed));
  const state = createFlight(id, vec(0, altitude, 0), velocity, attitude, spec.mass.fuel);
  const load = spec.bombs;
  if (withStores && load)
    state.burden = {
      mass: load.counted ? 0 : BOMBS[load.bomb].mass * load.places.length,
      cd: load.cd,
    };
  return {
    frame: buildAirframe(spec),
    state,
    cmd: idleCommand(),
  };
}

export function fly(t: TestAircraft, seconds: number, pilot: (time: number) => void): void {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    pilot(i * DT);
    // Test figures are for the full weight, a cool engine and an alert pilot.
    t.state.fuel = t.frame.spec.mass.fuel;
    t.state.heat = 0.7;
    t.state.blackout = 0;
    stepControls(t.state, t.frame, t.cmd, DT);
    stepFlight(t.state, t.frame, DT);
  }
}

/** Holds an altitude by trimming the pitch attitude slowly, as a test pilot would. */
function holder(t: TestAircraft, altitude: number): () => void {
  const s = t.state;
  let pitch = s.angle - t.frame.wingRigging;
  return () => {
    const wanted = clamp((altitude - s.position.y) * 0.08, -6, 6);
    const error = (wanted - s.velocity.y) / length(s.velocity);
    pitch = clamp(pitch + error * 0.5 * DT, -0.3, 0.3);
    const nose = pitch + error * 0.4;
    t.cmd.aim = vec(0, Math.sin(nose), -Math.cos(nose));
  };
}

export function levelSpeed(
  id: AircraftId,
  altitude: number,
  rating = 'combat',
  withStores = false,
): number {
  // Jets start close to what they are expected to reach: the last bit takes minutes.
  const known = AIRCRAFT[id].references.find((r) => r.kind === 'speed' && r.altitude === altitude);
  const jet = AIRCRAFT[id].engine.kind === 'jet';
  const t = airborne(
    id,
    altitude,
    jet && known ? 0.93 * known.value : 150 * eraOf(id).pace,
    0,
    withStores,
  );
  t.cmd.throttle = rating === 'climb' ? CLIMB_THROTTLE : 1;
  t.cmd.boost = rating === 'emergency';
  // Clean aircraft need minutes to gain the last few metres per second.
  const pilot = holder(t, altitude);
  fly(t, 90, pilot);
  for (let i = 0; i < 12; i++) {
    const before = length(t.state.velocity);
    fly(t, 20, pilot);
    if (Math.abs(length(t.state.velocity) - before) < 0.15) break;
  }
  return length(t.state.velocity);
}

/** Rate of climb at one altitude for the best of a few climbing speeds. */
export function climbRate(
  id: AircraftId,
  altitude: number,
  rating = 'climb',
  withStores = false,
): number {
  if (AIRCRAFT[id].engine.kind === 'jet') return zoomRate(id, altitude, rating);
  let best = -Infinity;
  const { pace } = eraOf(id);
  for (const indicated of [62, 68, 74, 80]) {
    const speed = indicated * pace * Math.sqrt(1.225 / density(altitude));
    const t = airborne(id, altitude - 350 * pace, speed, 0.2, withStores);
    t.cmd.throttle = rating === 'climb' ? CLIMB_THROTTLE : 1;
    t.cmd.boost = rating === 'emergency';
    let pitch = 0.2;
    let from = 0;
    fly(t, 46, (time) => {
      const v = length(t.state.velocity);
      pitch = clamp(pitch + (v - speed) * 0.02 * DT, 0, 0.6);
      const nose = pitch + (v - speed) * 0.02;
      t.cmd.aim = vec(0, Math.sin(nose), -Math.cos(nose));
      if (from === 0 && time > 26) from = t.state.position.y;
    });
    const rate = (t.state.position.y - from) / 20;
    if (rate > best) best = rate;
  }
  return best;
}

/**
 * A jet passes through many kilometres in a minute, so its rate of climb is worked out from how fast
 * it gains speed in level flight, for the best of a few speeds.
 */
export function zoomRate(id: AircraftId, altitude: number, rating = 'emergency'): number {
  let best = -Infinity;
  const { engine } = AIRCRAFT[id];
  const early = engine.kind === 'jet' && engine.wet === undefined;
  for (const speed of early ? [110, 130, 150, 170, 190] : [220, 250, 280, 300, 320]) {
    const t = airborne(id, altitude, speed);
    t.cmd.boost = rating === 'emergency';
    const pilot = holder(t, altitude);
    fly(t, 3, pilot);
    const before = length(t.state.velocity);
    fly(t, 1, pilot);
    const after = length(t.state.velocity);
    best = Math.max(best, ((after - before) * (after + before)) / 2 / 9.80665);
  }
  return best;
}

export interface Turn {
  time: number;
  radius: number;
  speed: number;
  load: number;
}

/** Steady level turn that spends the given share of the usable lift. */
export function sustainedTurn(id: AircraftId, altitude: number, effort: number): Turn {
  const t = airborne(id, altitude, 105 * eraOf(id).pace);
  t.cmd.boost = AIRCRAFT[id].engine.kind === 'jet';
  const s = t.state;
  t.cmd.effort = effort;
  t.cmd.aim = null;
  t.cmd.pitch = 1;
  let turned = 0;
  let speeds = 0;
  let loads = 0;
  let samples = 0;
  let last = 0;
  const right = vec();
  fly(t, 75, (time) => {
    rotate(right, s.attitude, vec(1, 0, 0));
    const bank = -Math.asin(clamp(right.y, -1, 1));
    const error = (altitude - s.position.y) * 0.004 - s.velocity.y * 0.03;
    const level = Math.acos(clamp(1 / Math.max(s.load, 1.05), 0, 1));
    const wanted = clamp(level - error, 0.2, 1.45);
    t.cmd.roll = clamp((wanted - bank) * 1.6, -1, 1);
    const heading = Math.atan2(s.velocity.x, -s.velocity.z);
    if (time > 45) {
      let d = heading - last;
      if (d < -Math.PI) d += 2 * Math.PI;
      if (d > Math.PI) d -= 2 * Math.PI;
      turned += d;
      speeds += length(s.velocity);
      loads += s.load;
      samples++;
    }
    last = heading;
  });
  const rate = turned / 30;
  const speed = speeds / samples;
  return { time: (2 * Math.PI) / rate, radius: speed / rate, speed, load: loads / samples };
}

export function bestTurn(id: AircraftId, altitude: number, by: 'time' | 'radius' = 'time'): Turn {
  // Jets turn best at a small angle and a high speed.
  const efforts = AIRCRAFT[id].engine.kind === 'jet' ? [0.4, 0.55, 0.7, 0.85] : [0.7, 0.8, 0.9, 1];
  const turns = efforts.map((e) => sustainedTurn(id, altitude, e));
  return turns.filter((t) => t.time > 0).reduce((a, b) => (b[by] < a[by] ? b : a));
}

/** Slowest straight flight with the engine idling: the speed is bled off until the nose drops. */
export function stallSpeed(id: AircraftId, altitude: number): number {
  const t = airborne(id, altitude, 62 * eraOf(id).pace);
  const s = t.state;
  t.cmd.throttle = 0;
  t.cmd.mode = 'direct';
  let slowest = Infinity;
  let pull = 0;
  // Light and clean aircraft take more than a minute to lose their speed.
  fly(t, 80, () => {
    const right = rotate(vec(), s.attitude, vec(1, 0, 0));
    t.cmd.roll = clamp(right.y * 2 - s.rate.z * -0.6, -1, 1);
    t.cmd.yaw = clamp(s.sideslip * 4, -1, 1);
    // Keep one g by pulling more and more while the speed falls.
    const lift = s.load - 1;
    pull = moveTowards(pull, 1, clamp(-lift * 1.2, -0.6, 0.6) * DT);
    t.cmd.pitch = clamp(pull - s.rate.x * 0.8 - lift * 0.25, -1, 1);
    if (s.load > 0.97 && s.stall < 0.5) slowest = Math.min(slowest, length(s.velocity));
  });
  return slowest;
}

const DIVE = (70 * Math.PI) / 180;

/** Indicated speed in a dive of seventy degrees with bombs, idling engine and open air brakes. */
export function diveSpeed(id: AircraftId, altitude: number): number {
  const t = airborne(id, altitude + 3400, 85);
  const load = t.frame.spec.bombs;
  if (load && !load.counted)
    t.state.burden = { mass: BOMBS[load.bomb].mass * load.places.length, cd: load.cd };
  t.cmd.throttle = 0;
  t.cmd.brakes = true;
  t.cmd.aim = vec(0, -Math.sin(DIVE), -Math.cos(DIVE));
  let reached = 0;
  fly(t, 60, () => {
    if (reached === 0 && t.state.position.y <= altitude)
      reached = trueToIndicated(length(t.state.velocity), altitude);
  });
  return reached;
}

/** Steady roll rate (rad/s) with the stick held over at an indicated airspeed. */
export function rollRate(id: AircraftId, indicated: number, altitude = 1500): number {
  const speed = indicated * Math.sqrt(1.225 / density(altitude));
  const t = airborne(id, altitude, speed);
  t.cmd.roll = 1;
  let peak = 0;
  fly(t, 1.6, () => {
    peak = Math.max(peak, -t.state.rate.z);
  });
  return peak;
}

export interface Check {
  id: AircraftId;
  reference: Reference;
  measured: number;
  error: number;
  ok: boolean;
}

export function checkReference(id: AircraftId, reference: Reference): Check {
  const { kind, altitude, rating, withStores } = reference;
  const measured =
    kind === 'speed'
      ? levelSpeed(id, altitude, rating, withStores)
      : kind === 'climb'
        ? climbRate(id, altitude, rating, withStores)
        : kind === 'turnTime'
          ? bestTurn(id, altitude).time
          : kind === 'turnRadius'
            ? bestTurn(id, altitude, 'radius').radius
            : kind === 'dive'
              ? diveSpeed(id, altitude)
              : trueToIndicated(stallSpeed(id, altitude), altitude);
  const error = measured / reference.value - 1;
  return { id, reference, measured, error, ok: Math.abs(error) <= reference.within };
}
