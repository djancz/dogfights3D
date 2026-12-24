/** International standard atmosphere up to 20 km. */
export const GRAVITY = 9.80665;
export const SEA_LEVEL_DENSITY = 1.225;
export const SEA_LEVEL_PRESSURE = 101_325;

const LAPSE = 0.0065;
const T0 = 288.15;
const R = 287.05;
const TROPOPAUSE = 11_000;
const EXPONENT = GRAVITY / (R * LAPSE);
const P11 = SEA_LEVEL_PRESSURE * (1 - (LAPSE * TROPOPAUSE) / T0) ** EXPONENT;

export const temperature = (h: number): number => T0 - LAPSE * Math.min(h, TROPOPAUSE);

export function pressure(h: number): number {
  if (h <= TROPOPAUSE) return SEA_LEVEL_PRESSURE * (1 - (LAPSE * h) / T0) ** EXPONENT;
  return P11 * Math.exp((-GRAVITY * (h - TROPOPAUSE)) / (R * temperature(h)));
}

export const density = (h: number): number => pressure(h) / (R * temperature(h));
export const speedOfSound = (h: number): number => Math.sqrt(1.4 * R * temperature(h));

/** Altitude at which the standard pressure is `p`. */
export function pressureAltitude(p: number): number {
  if (p >= P11) return (T0 / LAPSE) * (1 - (p / SEA_LEVEL_PRESSURE) ** (1 / EXPONENT));
  return TROPOPAUSE - (R * temperature(TROPOPAUSE) * Math.log(p / P11)) / GRAVITY;
}

export const trueToIndicated = (v: number, h: number): number =>
  v * Math.sqrt(density(h) / SEA_LEVEL_DENSITY);
export const indicatedToTrue = (v: number, h: number): number =>
  v / Math.sqrt(density(h) / SEA_LEVEL_DENSITY);
