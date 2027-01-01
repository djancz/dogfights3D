import {
  add,
  addScaled,
  clamp,
  cross,
  dot,
  integrateRotation,
  lookup,
  rotate,
  scale,
  set,
  smoothstep,
  unrotate,
  vec,
} from '@df3d/shared';
import { density as airDensity, GRAVITY, OPEN_AIR, speedOfSound, type Ground } from '@df3d/world';
import { downwash, twistLoss, type Airframe, type Surface } from './airframe.ts';
import { shaftTorque, stepEngine } from './engine.ts';
import { touchGround } from './gear.ts';
import type { FlightState } from './state.ts';

/** A shot-off wing breaks at this share of the half span. */
export const WING_BREAK = 0.32;

/** Share of the lift added by flaps that is still there at the stall. */
export const FLAP_REACH = 0.75;

/** Width of the stall behind the angle of the largest lift (rad). */
const STALL_BEFORE = 0.02;
const STALL_AFTER = 0.11;

const out = { cl: 0, cd: 0, stalled: 0 };

/** Lift and drag of a surface at an angle from zero lift, through the stall and beyond. */
export function coefficients(
  s: Pick<Surface, 'slope' | 'clMax' | 'induced'> & { vortex?: number },
  angle: number,
  clMaxFactor = 1,
  /** What lowered flaps add to the largest lift. */
  gain = 0,
): typeof out {
  const limit = ((angle >= 0 ? s.clMax + gain : s.clMax * 0.78) * clMaxFactor) / s.slope;
  const a = Math.abs(angle);
  const stalled = smoothstep(limit - STALL_BEFORE, limit + STALL_AFTER, a);
  const attached = s.slope * angle;
  const plate = Math.sin(2 * angle);
  out.cl = attached * (1 - stalled) + plate * stalled;
  const edge = Math.min(a / limit, 1.2);
  const sine = Math.sin(angle);
  out.cd =
    s.induced * attached * attached * (1 - stalled) +
    0.035 * edge ** 8 * (1 - stalled) +
    (s.vortex ? s.vortex * edge ** 4 * (1 - stalled) : 0) +
    1.9 * sine * sine * stalled;
  out.stalled = stalled;
  return out;
}

/** Share of the largest lift that is left when the air can no longer give way fast enough. */
export const liftLeft = (mach: number): number =>
  Math.max(0.35, 1 - 0.55 * Math.max(0, mach - 0.35));

const airBody = vec();
const local = vec();
const force = vec();
const moment = vec();
const sum = { force, moment };
const part = vec();
const arm = vec();
const spin = vec();
const world = vec();
const UP = vec(0, 1, 0);

/** Advances one aircraft by `dt`; the deflections in `controls` are already set. */
export function stepFlight(
  s: FlightState,
  frame: Airframe,
  dt: number,
  ground: Ground = OPEN_AIR,
): void {
  const { spec } = frame;
  const rho = airDensity(s.position.y);
  unrotate(airBody, s.attitude, s.velocity);
  const speed = Math.max(Math.sqrt(dot(airBody, airBody)), 0.1);
  const forward = -airBody.z;
  const q = 0.5 * rho * speed * speed;
  const mach = speed / speedOfSound(s.position.y);
  stepEngine(s, spec, rho, forward, mach, dt);

  set(force, 0, 0, 0);
  set(moment, 0, 0, 0);
  const { engine } = spec;
  const jet = engine.kind === 'jet';
  const torque = jet ? 0 : shaftTorque(s, engine);
  const inflow = jet ? 0 : s.inflow;
  // Twist left in the slipstream after the wing has straightened most of it.
  const diameter = jet ? 1 : engine.propeller.diameter;
  const disc = (Math.PI * diameter ** 2) / 4;
  const swirl = (0.35 * torque) / (rho * disc * (Math.max(forward, 15) + inflow) * 0.3 * diameter);
  const clMaxFactor = liftLeft(mach);
  const c = s.controls;
  const h = s.health;
  const roll = c.roll * h.ailerons * twistLoss(spec, q);

  let wingCl = 0;
  let wingArea = 0;
  let stalled = 0;
  for (const f of frame.surfaces) {
    let health = h[f.part];
    if (health <= 0) {
      // A broken wing keeps its stump.
      const wing = f.part === 'leftWing' || f.part === 'rightWing';
      if (!wing || Math.abs(f.at.x) > (WING_BREAK * spec.wing.span) / 2) continue;
      health = 0.7;
    }
    // Speed of the strip through the air, with the rotation of the body.
    cross(part, s.rate, f.at);
    add(local, airBody, part);
    const deflection =
      f.aileron * roll +
      f.elevator * c.pitch * h.elevator +
      f.rudder * c.yaw * h.rudder +
      f.flap * s.flaps;
    const wash = f.behindWing && wingArea > 0 ? (downwash(frame.aspect) * wingCl) / wingArea : 0;
    const surfaceArea = f.area * health;
    let strip = 0;
    for (let pass = 0; pass < 2; pass++) {
      const share = pass === 0 ? 1 - f.slipstream : f.slipstream;
      if (share <= 0) continue;
      const ahead = -local.z + (pass === 1 ? 1.8 * inflow : 0);
      let across = dot(local, f.normal);
      if (pass === 1 && f.part === 'fin') across -= swirl;
      const v2 = ahead * ahead + across * across;
      if (v2 < 0.01) continue;
      const v = Math.sqrt(v2);
      const angle = Math.atan2(-across, ahead) + f.rigging + deflection - wash;
      const k = coefficients(f, angle, clMaxFactor, FLAP_REACH * f.flap * f.slope * s.flaps);
      const load = 0.5 * rho * v2 * surfaceArea * share;
      const lift = load * k.cl;
      const drag = load * (k.cd + f.flapDrag * s.flaps);
      // Lift stands across the local flow, drag along it.
      const alongNormal = (lift * ahead - drag * across) / v;
      const alongNose = (-lift * across - drag * ahead) / v;
      set(part, f.normal.x * alongNormal, f.normal.y * alongNormal, -alongNose);
      add(force, force, part);
      cross(arm, f.at, part);
      add(moment, moment, arm);
      if (f.flapBack > 0) moment.x -= load * f.slope * f.flap * s.flaps * f.flapBack;
      strip += k.cl * share;
      if (f.part === 'leftWing' || f.part === 'rightWing') stalled += k.stalled * share * f.area;
    }
    if (f.part === 'leftWing' || f.part === 'rightWing') {
      wingCl += strip * f.area;
      wingArea += f.area;
    }
  }

  // Parasite drag of the whole aircraft.
  const { waves } = spec.drag;
  const over = Math.max(0, mach - spec.drag.machCritical);
  const cd =
    spec.drag.cd0 * (1 + 0.6 * (5 - h.leftWing - h.rightWing - h.tailplane - h.fin - h.fuselage)) +
    (waves ? lookup(waves, mach) : 6 * over * over) +
    spec.drag.gear * s.gear +
    (spec.airBrakes?.cd ?? 0) * s.airBrakes +
    (spec.drag.brakes ?? 0) * s.brakes +
    s.burden.cd;
  addScaled(force, force, airBody, (-q * spec.wing.area * cd) / speed);

  let running = 0;
  engine.mounts.forEach((m, i) => {
    const pull = s.thrust * h.engines[i]!;
    running += h.engines[i]!;
    force.z -= pull;
    moment.x -= m.y * pull;
    moment.y += m.x * pull;
  });
  moment.z += torque * running;
  // Gyroscopic reaction of the propeller: −ω × H, H along the nose.
  const angular = jet
    ? 0
    : engine.propeller.inertia *
      engine.propeller.direction *
      ((s.rpm * engine.propeller.gear * Math.PI) / 30) *
      engine.mounts.length;
  moment.x += s.rate.y * angular;
  moment.y -= s.rate.x * angular;

  const { mass } = spec;
  const weight = mass.loaded + s.burden.mass;
  s.angle = Math.atan2(-airBody.y, forward) + frame.wingRigging;
  s.sideslip = Math.asin(clamp(airBody.x / speed, -1, 1));
  s.stall = wingArea > 0 ? stalled / wingArea : 1;
  touchGround(s, ground, frame.gear, sum, dt);
  s.load = force.y / (weight * GRAVITY);

  const { pitch: ix, yaw: iy, roll: iz } = mass.inertia;
  const w = s.rate;
  set(
    spin,
    (moment.x - (iz - iy) * w.y * w.z) / ix,
    (moment.y - (ix - iz) * w.z * w.x) / iy,
    (moment.z - (iy - ix) * w.x * w.y) / iz,
  );
  s.rateChange.x = spin.x;
  s.rateChange.y = spin.y;
  s.rateChange.z = spin.z;
  addScaled(w, w, spin, dt);
  const fastest = 12;
  set(
    w,
    clamp(w.x, -fastest, fastest),
    clamp(w.y, -fastest, fastest),
    clamp(w.z, -fastest, fastest),
  );

  rotate(world, s.attitude, scale(force, force, 1 / weight));
  addScaled(world, world, UP, -GRAVITY);
  addScaled(s.velocity, s.velocity, world, dt);
  addScaled(s.position, s.position, s.velocity, dt);
  integrateRotation(s.attitude, w, dt);
  stepPilotBody(s, spec.suit ?? 0, dt);
}

/** Blood drains from the head under load and returns slowly. */
function stepPilotBody(s: FlightState, suit: number, dt: number): void {
  const target =
    s.load > 0 ? smoothstep(4.3 + suit, 8.3 + suit, s.load) : -smoothstep(1.6, 4.5, -s.load);
  const rising = Math.abs(target) > Math.abs(s.blackout);
  s.blackout += ((target - s.blackout) * dt) / (rising ? 2.6 : 1.3);
}
