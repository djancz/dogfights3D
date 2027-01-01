import type { JetSpec } from '@df3d/aircraft';
import { clamp, moveTowards } from '@df3d/shared';
import { density, SEA_LEVEL_DENSITY } from '@df3d/world';
import type { FlightState } from './state.ts';

/** What `rpm` is at full power and at idle; no engine turns at this speed, the gauge shows hundredths of it. */
export const JET_FULL = 5000;
export const JET_IDLE = 3100;
/** Share of the thrust left at idle. */
const IDLE_THRUST = 0.05;
/** Seconds from idle to full power where the data say nothing, and until the afterburner burns evenly. */
const SPOOL = 3.2;
const LIGHT_UP = 0.9;

const TROPOPAUSE = 11_000;
const THIN = density(TROPOPAUSE) / SEA_LEVEL_DENSITY;

/** Thinner air means less thrust; above the tropopause, where it gets no colder, in proportion. */
function lapse(height: number, power = 0.7): number {
  const sigma = density(height) / SEA_LEVEL_DENSITY;
  return height < TROPOPAUSE ? sigma ** power : THIN ** power * (sigma / THIN);
}

/**
 * Thrust (N) of one engine at a height and Mach number, without and with the afterburner: the
 * usual approximations for low-bypass turbofans, and for turbojets where there is no afterburner
 * (Mattingly, Aircraft Engine Design).
 */
export function jetThrust(e: JetSpec, height: number, mach: number): { dry: number; wet: number } {
  const k = 1000 * lapse(height, e.lapse);
  if (e.wet === undefined) {
    const dry = e.dry * k * (0.907 + 0.262 * Math.abs(mach - 0.5) ** 1.5);
    return { dry, wet: dry };
  }
  return {
    dry: e.dry * k * (0.88 + 0.245 * Math.abs(mach - 0.6) ** 1.4),
    wet: e.wet * k * (0.952 + 0.3 * (mach - 0.4) ** 2),
  };
}

/** `power` is the thrust of one healthy engine. */
export function stepJet(s: FlightState, e: JetSpec, mach: number, dt: number): void {
  const running = s.health.engines.reduce((sum, h) => sum + h, 0) / e.mounts.length;
  const burning = s.fuel > 0 && running > 0;
  const wanted = burning ? JET_IDLE + (JET_FULL - JET_IDLE) * s.throttle : 0;
  s.rpm = moveTowards(s.rpm, wanted, ((JET_FULL - JET_IDLE) / (e.spool ?? SPOOL)) * dt);
  const share = clamp((s.rpm - JET_IDLE) / (JET_FULL - JET_IDLE), 0, 1);
  const { dry, wet } = jetThrust(e, s.position.y, mach);
  const lit = e.wet !== undefined && burning && s.boost && s.throttle > 0.97 && share > 0.95;
  // `inflow` has no meaning without a propeller: here it tells how far the afterburner is lit.
  s.inflow = moveTowards(s.inflow, lit ? 1 : 0, dt / LIGHT_UP);
  const plain = dry * (IDLE_THRUST + (1 - IDLE_THRUST) * share ** 1.6);
  s.thrust = burning ? plain + (wet - dry) * s.inflow : 0;
  s.power = s.thrust;
  const each =
    plain * e.burnsDry + (wet * (e.burnsWet ?? e.burnsDry) - dry * e.burnsDry) * s.inflow;
  if (burning) s.fuel = Math.max(0, s.fuel - (each * e.mounts.length * running * dt) / 3600);
  s.heat = 0.6 + 0.25 * share;
}
