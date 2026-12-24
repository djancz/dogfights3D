export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function degToRad(deg: number): number {
  return deg * DEG_TO_RAD;
}

export function radToDeg(rad: number): number {
  return rad * RAD_TO_DEG;
}

/** Smooth exponential approach (frame-rate independent given dt). */
export function approach(current: number, target: number, rate: number, dt: number): number {
  return target + (current - target) * Math.exp(-rate * dt);
}

/**
 * Guard against NaN/Infinity creeping into the simulation.
 * Throws with context so numerical bugs fail loudly in tests instead of
 * producing silently broken flights.
 */
export function assertFinite(value: number, what: string): number {
  if (!Number.isFinite(value)) {
    throw new Error(`Non-finite simulation value: ${what} = ${value}`);
  }
  return value;
}

/** 0 below `a`, 1 above `b`, smooth in between. */
export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Moves towards the target by at most `step`. */
export function moveTowards(current: number, target: number, step: number): number {
  const d = target - current;
  return Math.abs(d) <= step ? target : current + Math.sign(d) * step;
}

/** Wraps an angle to −π…π. */
export function wrapAngle(a: number): number {
  const t = a % (2 * Math.PI);
  return t > Math.PI ? t - 2 * Math.PI : t < -Math.PI ? t + 2 * Math.PI : t;
}

/** Piecewise linear table of [x, y] points sorted by x; constant outside its range. */
export function lookup(table: readonly (readonly [number, number])[], x: number): number {
  const first = table[0]!;
  if (x <= first[0]) return first[1];
  for (let i = 1; i < table.length; i++) {
    const b = table[i]!;
    if (x <= b[0]) {
      const a = table[i - 1]!;
      return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]));
    }
  }
  return table[table.length - 1]![1];
}
