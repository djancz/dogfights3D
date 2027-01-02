import { clamp, smoothstep, type Vec3 } from '@df3d/shared';

export type WeatherId = 'clear' | 'scattered' | 'broken' | 'overcast';
export const WEATHER_IDS: readonly WeatherId[] = ['clear', 'scattered', 'broken', 'overcast'];

export type Climate = 'temperate' | 'tropical' | 'arctic';

/** The sky of a battle. Heights in metres above the sea. */
export interface Weather {
  id: WeatherId;
  /** Share of the sky the clouds take. */
  cover: number;
  base: number;
  top: number;
  /** Haze near the ground; 1 = a clear summer day. */
  haze: number;
}

export const WEATHERS: Record<Climate, Record<WeatherId, Weather>> = {
  temperate: {
    clear: { id: 'clear', cover: 0.14, base: 1500, top: 2300, haze: 0.8 },
    scattered: { id: 'scattered', cover: 0.36, base: 1200, top: 2700, haze: 1 },
    broken: { id: 'broken', cover: 0.6, base: 1000, top: 3000, haze: 1.5 },
    overcast: { id: 'overcast', cover: 0.9, base: 900, top: 2300, haze: 2.4 },
  },
  // Trade winds and warm water: low bases, tall heaps, clean air between them.
  tropical: {
    clear: { id: 'clear', cover: 0.13, base: 750, top: 2200, haze: 0.7 },
    scattered: { id: 'scattered', cover: 0.3, base: 700, top: 3100, haze: 0.85 },
    broken: { id: 'broken', cover: 0.52, base: 650, top: 3900, haze: 1.3 },
    overcast: { id: 'overcast', cover: 0.88, base: 600, top: 2900, haze: 2.1 },
  },
  // Cold, dry air: flat clouds low over the sea, and a sight that goes on for ever.
  arctic: {
    clear: { id: 'clear', cover: 0.1, base: 900, top: 1500, haze: 0.45 },
    scattered: { id: 'scattered', cover: 0.3, base: 800, top: 1700, haze: 0.6 },
    broken: { id: 'broken', cover: 0.58, base: 700, top: 1900, haze: 1 },
    overcast: { id: 'overcast', cover: 0.92, base: 600, top: 1700, haze: 1.8 },
  },
};

/** The cloud map covers a square of this side and then repeats. */
export const CLOUD_EXTENT = 81_920;
export const CLOUD_CELLS = 512;

/** Light lost per metre inside a dense cloud. */
export const CLOUD_EXTINCTION = 0.03;

/** Lattice noise that repeats after `period` cells. */
function tiled(seed: number, x: number, y: number, period: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const wrap = (v: number): number => ((v % period) + period) % period;
  const h = (i: number, j: number): number => {
    let n = (seed ^ Math.imul(wrap(i), 0x27d4eb2d) ^ Math.imul(wrap(j), 0x165667b1)) >>> 0;
    n = Math.imul(n ^ (n >>> 15), 0x85ebca6b) >>> 0;
    n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 0x100000000;
  };
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = h(xi, yi);
  const b = h(xi + 1, yi);
  const c = h(xi, yi + 1);
  const d = h(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/**
 * Where the clouds are. The same map feeds the eyes of the bots and every quality level of
 * the picture, so nobody sees through a cloud that hides somebody on another computer.
 *
 * Each cell holds how tall the cloud above it is, 0…1 between base and top.
 */
export class CloudField {
  readonly weather: Weather;
  /** Row by row from the north-west corner, 0…255. */
  readonly map = new Uint8Array(CLOUD_CELLS * CLOUD_CELLS);

  constructor(weather: Weather, seed: number) {
    this.weather = weather;
    const cells = new Float32Array(this.map.length);
    for (let j = 0; j < CLOUD_CELLS; j++)
      for (let i = 0; i < CLOUD_CELLS; i++) {
        // Lattice periods divide the map, so its edges fit together.
        const u = i / CLOUD_CELLS;
        const v = j / CLOUD_CELLS;
        const groups = tiled(seed, u * 9, v * 9, 9);
        const heaps = tiled(seed + 1, u * 34, v * 34, 34);
        const lumps = tiled(seed + 2, u * 83, v * 83, 83);
        const bits = tiled(seed + 3, u * 190, v * 190, 190);
        cells[j * CLOUD_CELLS + i] = groups * 0.34 + heaps * 0.38 + lumps * 0.19 + bits * 0.09;
      }
    // The level that leaves exactly the wanted share of the sky covered.
    const sorted = Float32Array.from(cells).sort();
    const level = sorted[Math.floor((1 - weather.cover) * (sorted.length - 1))]!;
    const highest = sorted[sorted.length - 1]!;
    cells.forEach((c, k) => {
      const above = clamp((c - level) / (highest - level), 0, 1);
      this.map[k] = Math.round(255 * Math.min(1, above ** 0.62));
    });
  }

  /** Height of the cloud over a place, 0…1. */
  tallness(x: number, z: number): number {
    const u = (x / CLOUD_EXTENT + 0.5) * CLOUD_CELLS - 0.5;
    const v = (z / CLOUD_EXTENT + 0.5) * CLOUD_CELLS - 0.5;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fx = u - i;
    const fz = v - j;
    const at = (a: number, b: number): number =>
      this.map[(b & (CLOUD_CELLS - 1)) * CLOUD_CELLS + (a & (CLOUD_CELLS - 1))]!;
    return (
      ((at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fz) +
        (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fz) /
      255
    );
  }

  /** Density 0…1 at a point, without the ragged edges the picture adds. */
  density(x: number, y: number, z: number): number {
    const { base, top } = this.weather;
    const h = (y - base) / (top - base);
    if (h <= 0 || h >= 1) return 0;
    return cloudProfile(this.tallness(x, z), h);
  }

  /** Share of light that gets from one point to the other. */
  clear(a: Vec3, b: Vec3): number {
    const { base, top } = this.weather;
    const dy = b.y - a.y;
    let t0 = 0;
    let t1 = 1;
    if (Math.abs(dy) < 1e-6) {
      if (a.y <= base || a.y >= top) return 1;
    } else {
      const p = (base - a.y) / dy;
      const q = (top - a.y) / dy;
      t0 = Math.max(0, Math.min(p, q));
      t1 = Math.min(1, Math.max(p, q));
      if (t0 >= t1) return 1;
    }
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz) * (t1 - t0);
    const steps = clamp(Math.ceil(length / 90), 2, 40);
    let sum = 0;
    for (let i = 0; i < steps; i++) {
      const t = t0 + ((i + 0.5) / steps) * (t1 - t0);
      sum += this.density(a.x + dx * t, a.y + dy * t, a.z + dz * t);
    }
    return Math.exp((-CLOUD_EXTINCTION * sum * length) / steps);
  }
}

/** Density over the height of a cloud: flat bottom, rounded top. Repeated in the shaders. */
export function cloudProfile(tallness: number, h: number): number {
  return smoothstep(0, 0.22, tallness - h * 0.94) * smoothstep(0, 0.07, h);
}
