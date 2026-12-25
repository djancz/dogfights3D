import type { AircraftSpec, EngineRating, EngineSpec } from '@df3d/aircraft';
import { clamp, lerp, lookup, moveTowards } from '@df3d/shared';
import { pressure, pressureAltitude } from '@df3d/world';
import { JET_IDLE, stepJet } from './jet.ts';
import type { FlightState } from './state.ts';

/** Throttle position of the climb rating; full throttle is the combat rating. */
export const CLIMB_THROTTLE = 0.85;

/**
 * Drag of a propeller that the air turns, over its disc. Blades of fixed pitch stand flat against
 * the stream and brake much more.
 */
const WINDMILL = 0.03;
const WINDMILL_FIXED = 0.1;

/** Share of its rated rpm that an engine reaches standing still with a propeller of fixed pitch. */
const HELD_BACK = 0.86;

/** Slowest running of an engine (rpm) whose data do not say otherwise. */
export const IDLE = 900;

/** Share of the ram pressure that reaches the supercharger. */
const RAM_RECOVERY = 0.75;

const shaftPower = (r: EngineRating, altitude: number): number => lookup(r.power, altitude) * 1000;

/**
 * Engine, propeller and coolant for one step; `thrust` and `power` are those of one
 * healthy engine. The propeller is a disc that
 * accelerates air: thrust and the slipstream follow from the power it gets.
 */
export function stepPiston(
  s: FlightState,
  e: EngineSpec,
  density: number,
  forwardSpeed: number,
  dt: number,
): void {
  const count = e.mounts.length;
  const q = 0.5 * density * forwardSpeed * forwardSpeed;
  const altitude = pressureAltitude(pressure(s.position.y) + RAM_RECOVERY * q);

  const climb = shaftPower(e.climb, altitude);
  const combat = shaftPower(e.combat, altitude);
  const emergency = s.boost && s.throttle > 0.97;
  let power: number;
  let heat: number;
  let rpm: number;
  if (emergency) {
    power = shaftPower(e.emergency, altitude);
    heat = lerp(e.combat.heat, e.emergency.heat, clamp(power / combat - 1, 0, 0.25) * 4);
    rpm = e.emergency.rpm;
  } else if (s.throttle >= CLIMB_THROTTLE) {
    const t = (s.throttle - CLIMB_THROTTLE) / (1 - CLIMB_THROTTLE);
    power = lerp(climb, combat, t);
    heat = lerp(e.climb.heat, e.combat.heat, t);
    rpm = lerp(e.climb.rpm, e.combat.rpm, t);
  } else {
    const t = s.throttle / CLIMB_THROTTLE;
    power = climb * (0.02 + 0.98 * t ** 1.35);
    heat = e.climb.heat * (0.35 + 0.65 * t);
    rpm = lerp(e.idle ?? IDLE, e.climb.rpm, Math.sqrt(t));
  }

  const { fixedFor } = e.propeller;
  if (fixedFor) {
    // The torque stays about the same, so power follows the rpm.
    const share = HELD_BACK + (1 - HELD_BACK) * (Math.max(forwardSpeed, 0) / fixedFor);
    rpm *= share;
    power *= Math.min(share, 1.03);
  }

  // A float carburettor runs dry when the load turns negative.
  if (e.carburettor === 'float') {
    s.starved = s.load < 0 ? Math.min(s.starved + dt, 1.4) : Math.max(0, s.starved - dt * 1.2);
    if (s.starved > 0.35) power = 0;
  }
  if (s.fuel <= 0) power = 0;
  const running = s.health.engines.reduce((sum, h) => sum + h, 0) / count;

  s.power += (power - s.power) * Math.min(1, dt / 0.25);
  s.rpm += (rpm * (running > 0 ? 1 : 0) - s.rpm) * Math.min(1, dt / 0.5);
  s.fuel = Math.max(0, s.fuel - ((s.power / 1000) * 0.3 * dt * count * running) / 3600);

  // Propeller disc: P = 2ρA(V + w)²w, solved for the added speed w.
  const area = (Math.PI * e.propeller.diameter ** 2) / 4;
  const useful = s.power * e.propeller.efficiency;
  const v = Math.max(forwardSpeed, 0);
  // Standing still needs the largest w; no step of the search may go beyond it.
  const most = Math.cbrt(useful / (2 * density * area));
  let w = Math.min(Math.max(s.inflow, 0.1), most);
  for (let i = 0; i < 3; i++) {
    const f = 2 * density * area * (v + w) ** 2 * w - useful;
    const slope = 2 * density * area * (v + w) * (v + 3 * w);
    w = clamp(w - f / Math.max(slope, 1), 0, most);
  }
  s.inflow = w;
  const idleDrag =
    q *
    area *
    (fixedFor ? WINDMILL_FIXED : WINDMILL) *
    (1 - clamp(s.power / Math.max(climb, 1) / 0.25, 0, 1));
  s.thrust = 2 * density * area * (v + w) * w - idleDrag;

  const cooling = clamp(0.55 + 0.45 * (q / 3260), 0.55, 1.2) * (0.35 + 0.65 * s.coolant);
  const settled = (heat * (0.3 + (0.7 * s.power) / Math.max(climb, 1) / 1.02)) / cooling;
  s.heat += ((clamp(settled, 0.45, 2) - s.heat) * dt) / 140;
  if (s.heat > 1)
    s.health.engines.forEach((h, i) => {
      s.health.engines[i] = moveTowards(h, 0, (s.heat - 1) * 0.12 * dt);
    });
}

/** Torque of the shaft on the airframe (N·m); positive for a clockwise propeller. */
export function shaftTorque(s: FlightState, { idle = IDLE, propeller: p }: EngineSpec): number {
  const omega = (Math.max(s.rpm, (2 / 3) * idle) * p.gear * Math.PI) / 30;
  return (s.power / omega) * p.direction;
}

/** Engine of whatever kind for one step. */
export function stepEngine(
  s: FlightState,
  { engine: e }: AircraftSpec,
  density: number,
  forwardSpeed: number,
  mach: number,
  dt: number,
): void {
  if (e.kind === 'jet') stepJet(s, e, mach, dt);
  else stepPiston(s, e, density, forwardSpeed, dt);
}

/** What the gauge of an engine that has just been started shows. */
export const idling = ({ engine: e }: AircraftSpec): number =>
  e.kind === 'jet' ? JET_IDLE : (e.idle ?? IDLE);
