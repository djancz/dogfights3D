import type { BombId, TargetId } from '@df3d/aircraft';
import { smoothstep, type Vec3 } from '@df3d/shared';
import { pressure, speedOfSound } from '@df3d/world';

/**
 * What a nuclear explosion does, after S. Glasstone and P. J. Dolan, "The Effects of Nuclear Weapons",
 * 1977: every distance grows with the cube root of the power. Radiation and fallout are left out.
 */
export interface Burst {
  id: number;
  kind: BombId;
  by: number;
  /** Where it went off, and its power in kilotons. */
  at: Vec3;
  kt: number;
  age: number;
  /** How far (m) the shock wave has come. */
  radius: number;
  /** Aircraft it has passed already, and the heat (cal/cm²) each has taken. */
  struck: number[];
  heat: Record<number, number>;
}

const SEA_LEVEL = pressure(0);
/** One pound per square inch, the unit of all tables of blast damage, as a share of the pressure of air. */
export const PSI = 0.068;

/**
 * Overpressure of a kiloton at this distance (m) in free air, as a share of the pressure around: the fit
 * of G. F. Kinney and K. J. Graham, which stays within a sixth of the curves of the handbook.
 */
const kiloton = (z: number): number =>
  (3.2e6 / z ** 3) * Math.sqrt(1 + (z / 87) ** 2) * (1 + z / 800);

/** The same distance from a kiloton at sea level; thin air carries the wave farther (R. G. Sachs). */
const scaled = (kt: number, distance: number, height: number): number =>
  (Math.max(distance, 1) / Math.cbrt(kt)) * Math.cbrt(pressure(height) / SEA_LEVEL);

/** Overpressure in the air at some height, as a share of the pressure there. */
export const overpressure = (kt: number, distance: number, height: number): number =>
  kiloton(Math.max(scaled(kt, distance, height), 5));

/**
 * On the ground the wave meets its own echo. High bursts fuse with it into one front that is two and a half
 * times as strong; one on the ground is as strong as twice its power.
 */
export function groundPressure(kt: number, distance: number, burstHeight: number): number {
  const high = smoothstep(0, 110, burstHeight / Math.cbrt(kt));
  return overpressure(kt, distance, 0) * (1.5 + 1.1 * high);
}

/** Speed (m/s) of the front where it has this overpressure. */
const front = (share: number, height: number): number =>
  speedOfSound(height) * Math.sqrt(1 + (6 / 7) * share);

/** Wind (m/s) right behind the front. */
export const windBehind = (share: number, height: number): number =>
  ((5 * share) / 7 / Math.sqrt(1 + (6 / 7) * share)) * speedOfSound(height);

/** The wave is followed from here on; what is closer is inside of the fireball. */
export const birth = (kt: number): number => 22 * Math.cbrt(kt);

/** Lets the wave run on. */
export function spread(b: Burst, dt: number): void {
  b.age += dt;
  b.radius += front(overpressure(b.kt, b.radius, b.at.y), b.at.y) * dt;
}

/** Seconds until the wave has come this far. */
export function arrival(kt: number, distance: number, burstHeight: number): number {
  let r = birth(kt);
  let t = 0;
  // Close by it races, far away it walks: steps as long as a twentieth of the way so far.
  while (r < distance) {
    const step = Math.min(r * 0.05, distance - r);
    t += step / front(overpressure(kt, r + step / 2, burstHeight), burstHeight);
    r += step;
  }
  return t;
}

/** A wave weaker than this (share of the pressure around) shakes nobody any more. */
export const FAINT = 0.004;
export const faded = (b: Burst): boolean => overpressure(b.kt, b.radius, 0) < FAINT;

/** Radius (m) of the fireball when it breaks away from the wave, and the largest, twice as wide. */
export const fireball = (kt: number): number => 33.5 * kt ** 0.4;

/** Time (s) at which it glows most, and how much of its heat has gone out by then and later. */
export const brightest = (kt: number): number => 0.0417 * kt ** 0.44;
export const givenOff = (kt: number, age: number): number => {
  const t = (0.35 * Math.max(age, 0)) / brightest(kt);
  return t / (1 + t);
};

/** Heat (cal/cm²) that reaches somebody at this distance (m) in clear air, all of it together. */
export function heatAt(kt: number, distance: number): number {
  const km = Math.max(distance, 50) / 1000;
  const THERMAL = 0.35;
  return (7.96 * THERMAL * kt * Math.exp(-0.018 * km)) / km ** 2;
}

/** Height (m) of the top of the cloud over the sea, and its radius, ten minutes after the burst. */
export function cloudOf(kt: number, burstHeight: number): { top: number; radius: number } {
  const table = [
    [0.1, 1400, 350],
    [1, 2900, 750],
    [10, 5800, 1550],
    [20, 10_000, 2300],
    [100, 12_800, 4300],
    [1000, 20_500, 10_500],
    [10_000, 33_000, 25_000],
    [50_000, 64_000, 45_000],
    [100_000, 71_000, 56_000],
  ] as const;
  const x = Math.log(Math.min(Math.max(kt, 0.1), 100_000));
  let i = 0;
  while (i < table.length - 2 && x > Math.log(table[i + 1]![0])) i++;
  const [a, b] = [table[i]!, table[i + 1]!];
  const k = (x - Math.log(a[0])) / (Math.log(b[0]) - Math.log(a[0]));
  const between = (n: 1 | 2): number =>
    Math.exp(Math.log(a[n]) + (Math.log(b[n]) - Math.log(a[n])) * k);
  // Small ones rise from where they went off; large ones do not care.
  return { top: between(1) + (kt < 15 ? burstHeight : 0), radius: between(2) };
}

/** Within this distance (m) of the middle everything that can burn is scorched. */
export function scorched(kt: number, burstHeight: number): number {
  let [low, high] = [0, 200_000];
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (heatAt(kt, Math.hypot(middle, burstHeight)) > 22) low = middle;
    else high = middle;
  }
  return low;
}

/** Share of the pressure around from which an aircraft in the air is shaken, and which tears it apart. */
export const SHAKEN = 0.035;
export const TORN = { fighter: 0.3, heavy: 0.19 } as const;
/** Heat (cal/cm²) that its skin takes without harm, and that burns it; white paint throws most of it back. */
export const HOT = { bears: 22, burns: 60 } as const;
export const SOAKS = { fighter: 0.5, heavy: 0.18 } as const;

/** Distance (m) from which on an aircraft at this height gets away with a shaking. */
export function safeDistance(kt: number, height: number, heavy: boolean): number {
  const limit = SHAKEN + 0.35 * ((heavy ? TORN.heavy : TORN.fighter) - SHAKEN);
  const soaks = heavy ? SOAKS.heavy : SOAKS.fighter;
  let [low, high] = [50, 400_000];
  for (let i = 0; i < 26; i++) {
    const middle = (low + high) / 2;
    const safe = overpressure(kt, middle, height) < limit && heatAt(kt, middle) * soaks < HOT.bears;
    if (safe) high = middle;
    else low = middle;
  }
  return high;
}

/** Distance (m) from which on the flash alone does an aircraft no harm. */
export function coolDistance(kt: number, heavy: boolean): number {
  const soaks = heavy ? SOAKS.heavy : SOAKS.fighter;
  let [low, high] = [50, 400_000];
  for (let i = 0; i < 26; i++) {
    const middle = (low + high) / 2;
    if (heatAt(kt, middle) * soaks < HOT.bears) high = middle;
    else low = middle;
  }
  return high;
}

/** Overpressure (psi) on the ground that ends what stands or floats there. */
const STANDS: Partial<Record<TargetId, number>> = {
  tent: 1.2,
  tentHangar: 1.5,
  balloon: 0.5,
  kiteBalloon: 0.5,
  flyingBomb: 1.5,
  parkedPlane: 3,
  parkedJet: 4,
  supplies: 3,
  hangar: 4,
  mast: 4.5,
  radarHut: 5,
  truck: 6,
  wagon: 7,
  fuelStore: 6,
  steamer: 8,
  locomotive: 9,
  ramp: 25,
  battleship: 24,
  enterprise: 14,
  shokaku: 14,
};
export const withstands = (kind: TargetId): number => (STANDS[kind] ?? 10) * PSI;

/** Things of cloth, paper and petrol that the flash sets on fire (cal/cm²). */
const LIT: Partial<Record<TargetId, number>> = {
  tent: 14,
  tentHangar: 14,
  balloon: 8,
  kiteBalloon: 8,
  supplies: 20,
  fuelStore: 40,
  parkedPlane: 45,
};
export const catchesFire = (kind: TargetId): number => LIT[kind] ?? Infinity;
