import { AIRCRAFT, eraOf, type AircraftId } from '@df3d/aircraft';
import { clamp, fromHeading, length, normalize, quat, rotate, sub, vec } from '@df3d/shared';
import {
  buildAirframe,
  createFlight,
  idling,
  idleCommand,
  stepControls,
  stepFlight,
  type Airframe,
  type FlightState,
  type PilotCommand,
} from '@df3d/sim';
import { fromField, onField, type Field, type Ground } from '@df3d/world';

const DT = 1 / 120;

/** A strip on endless level land. */
export const TEST_FIELD: Field = {
  name: 'Test',
  side: 'allies',
  surface: 'grass',
  x: 0,
  y: 0,
  z: 0,
  heading: 0,
  length: 1000,
  width: 240,
  along: 0,
  across: 0,
};

const forward = (f: Field, rise: number): { x: number; y: number; z: number } =>
  rotate(vec(), fromHeading(quat(), f.heading, rise), vec(0, 0, -1));

/** An aircraft standing on its wheels at one end of a strip. */
export function parked(
  id: AircraftId,
  f: Field,
  along = -f.length / 2 + 30,
): { frame: Airframe; s: FlightState; cmd: PilotCommand } {
  const spec = AIRCRAFT[id];
  const frame = buildAirframe(spec);
  const place = fromField(f, along, 0);
  const { standing, standingPitch } = frame.gear;
  const at = vec(place.x, place.y + standing, place.z);
  const attitude = fromHeading(quat(), f.heading, standingPitch + Math.atan(f.along));
  const s = createFlight(id, at, vec(), attitude, spec.mass.fuel);
  s.gear = 1;
  s.throttle = 0;
  s.rpm = idling(spec);
  return { frame, s, cmd: { ...idleCommand(), gear: true, throttle: 0 } };
}

export interface TakeOff {
  /** Metres rolled and seconds until the wheels left the ground for good. */
  run: number;
  time: number;
  /** Farthest from the middle while rolling; the height after 40 s, or 15 s in the air. */
  aside: number;
  height: number;
  speed: number;
  whole: boolean;
}

/** Full throttle and a look at the horizon; the instructor does the rest. */
export function takeOff(id: AircraftId, ground: Ground, f = TEST_FIELD): TakeOff {
  const { frame, s, cmd } = parked(id, f);
  const start = { ...s.position };
  const r: TakeOff = { run: 0, time: 0, aside: 0, height: 0, speed: 0, whole: true };
  cmd.throttle = 1;
  // Early jets need almost as long before they fly.
  for (let i = 0; i < clamp(r.time + 15, 40, 90) / DT; i++) {
    const high = s.touch.clearance - frame.gear.standing;
    // A look at the horizon first, a gentle climb once the aircraft flies.
    cmd.aim = forward(f, i > 0 && high > 12 ? 0.12 : 0);
    if (i > 0 && high > 12 && high < 1000) cmd.gear = false;
    stepControls(s, frame, cmd, DT);
    stepFlight(s, frame, DT, ground);
    const { wheels, belly } = s.touch;
    if (belly) r.whole = false;
    if (wheels[0] + wheels[1] > 0) {
      r.run = Math.hypot(s.position.x - start.x, s.position.z - start.z);
      r.time = i * DT;
      r.speed = length(s.velocity);
      r.aside = Math.max(r.aside, Math.abs(onField(f, s.position.x, s.position.z).across));
    }
  }
  r.height = s.position.y - start.y;
  r.whole &&= s.health.engines.every((h) => h > 0.9) && s.health.legs.every((h) => h > 0);
  return r;
}

export interface Landing {
  /** Sinking speed and airspeed at the first touch. */
  sink: number;
  speed: number;
  /** Where it touched and stopped, along the strip and beside its middle. */
  touched: number;
  stopped: number;
  aside: number;
  bounces: number;
  whole: boolean;
}

/** Approach with a steady glide towards the near end of the strip, throttle closed over it. */
export function landing(id: AircraftId, ground: Ground, f = TEST_FIELD, offset = 25): Landing {
  const spec = AIRCRAFT[id];
  const { frame, s, cmd } = parked(id, f);
  // Slower aircraft with more drag come down more steeply.
  const glide = 0.075 / Math.sqrt(eraOf(id).pace);
  const away = 1500;
  const aimAt = -f.length / 2 + 60;
  const start = fromField(f, aimAt - away, offset);
  s.position = vec(start.x, fromField(f, aimAt, 0).y + away * glide, start.z);
  const stall = Math.sqrt((2 * spec.mass.loaded * 9.81) / (1.225 * spec.wing.area * 1.45));
  const approach = stall * (spec.engine.kind === 'jet' ? 1.3 : 1.22);
  fromHeading(s.attitude, f.heading, 0);
  s.velocity = rotate(vec(), s.attitude, vec(0, -glide * approach, -approach));
  s.flaps = 1;
  s.rpm = spec.engine.kind === 'jet' ? 4000 : 1500;
  Object.assign(cmd, { flaps: true, gear: true, throttle: 0.3 });
  const r: Landing = {
    sink: NaN,
    speed: 0,
    touched: 0,
    stopped: 0,
    aside: 0,
    bounces: 0,
    whole: true,
  };
  let down = false;
  for (let i = 0; i < 90 / DT; i++) {
    const p = onField(f, s.position.x, s.position.z);
    const over = s.position.y - ground.height(s.position.x, s.position.z) < frame.gear.standing + 9;
    const speed = length(s.velocity);
    if (over || down) cmd.throttle = 0;
    else cmd.throttle = clamp(0.4 + (approach - speed) * 0.12, 0, 0.6);
    // Look at a place on the glide path some way ahead; over the strip, along it.
    const far = over ? 400 : 160;
    const ahead = fromField(f, p.along + far, p.across * 0.4);
    const height = fromField(f, aimAt, 0).y + Math.max(0, aimAt - p.along - far) * glide;
    const to = vec(ahead.x, over ? s.position.y - far * 0.04 : height + 2, ahead.z);
    cmd.aim = normalize(vec(), sub(vec(), to, s.position));
    cmd.brakes = down && speed < stall * (spec.gear.nose ? 1.4 : 0.75);
    stepControls(s, frame, cmd, DT);
    stepFlight(s, frame, DT, ground);
    const { wheels, sink, belly } = s.touch;
    if (belly) r.whole = false;
    const on = wheels[0] + wheels[1] > 0;
    if (sink > 0 && on && s.position.y - ground.height(s.position.x, s.position.z) > 0) {
      if (!down) {
        r.sink = sink;
        r.speed = speed;
        r.touched = p.along;
      } else if (sink > 0.6) r.bounces++;
      down = true;
    }
    if (down) r.aside = Math.max(r.aside, Math.abs(p.across));
    if (down && length(s.velocity) < 0.3) break;
  }
  r.stopped = onField(f, s.position.x, s.position.z).along;
  r.whole &&= s.health.engines.every((h) => h > 0.9) && s.health.legs.every((h) => h > 0);
  return r;
}
