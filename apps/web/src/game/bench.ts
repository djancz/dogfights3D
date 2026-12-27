import type { DepthMode } from '../scene/frame.ts';
import { QUALITY_IDS, type QualityId } from '../scene/graphics.ts';

/** Places and conditions that cost the most: town and woods, clouds, sea at evening. */
export const BENCH_SCENES = [
  {
    name: 'town',
    position: [-9400, 260, -8600],
    heading: -0.45,
    weather: 'scattered',
    time: 'noon',
  },
  {
    name: 'clouds',
    position: [-6000, 1900, -4000],
    heading: -0.9,
    weather: 'broken',
    time: 'morning',
  },
  {
    name: 'sea',
    position: [-1500, 400, -2200],
    heading: -0.9,
    weather: 'scattered',
    time: 'evening',
  },
] as const;

export interface BenchRow {
  quality: QualityId;
  /** Mean frames per second, and those of the slowest hundredth. */
  mean: number;
  low: number;
  /** The mean of each scene alone. */
  scenes: number[];
  /** Milliseconds the processor works for one frame; the rest is the graphics card. */
  work: number;
  /** Size of the picture. */
  pixels: string;
}

export interface BenchReport {
  rows: BenchRow[];
  card: string;
  depth: DepthMode;
  /** The level at which the browser gave up the last time. */
  gaveUp: QualityId | null;
}

/** The levels that are measured, the cheapest first. No phone has the memory for the best one. */
export const benchLevels = (phone: boolean): readonly QualityId[] =>
  QUALITY_IDS.filter((q) => q !== (phone ? 'ultra' : 'phone'));

/** After this a phone would only get hot: every other level costs more. */
export const enough = (row: BenchRow): boolean => row.quality !== 'phone' && row.mean < 24;

const KEY = 'df3d-bench';

/**
 * Notes what has been measured before the next level begins. A browser that runs out of memory loads
 * the page again without a word, and would do so for ever.
 */
export function noteBench(rows: readonly BenchRow[], next: QualityId | null): void {
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify({ rows, next }));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
}

/** A measurement that never came to its end, once; the next one starts from the beginning. */
export function brokenBench(): { rows: BenchRow[]; gaveUp: QualityId } | null {
  try {
    const { rows, next } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as {
      rows?: unknown;
      next?: unknown;
    };
    localStorage.removeItem(KEY);
    const gaveUp = QUALITY_IDS.find((q) => q === next);
    return gaveUp && Array.isArray(rows) ? { rows: rows.filter(isRow), gaveUp } : null;
  } catch {
    return null;
  }
}

function isRow(r: unknown): r is BenchRow {
  const o = (r ?? {}) as Partial<Record<keyof BenchRow, unknown>>;
  return (
    QUALITY_IDS.some((q) => q === o.quality) &&
    [o.mean, o.low, o.work].every((n) => typeof n === 'number') &&
    typeof o.pixels === 'string' &&
    Array.isArray(o.scenes) &&
    o.scenes.every((n) => typeof n === 'number')
  );
}

export const mean = (a: readonly number[]): number =>
  a.length === 0 ? 0 : a.reduce((x, y) => x + y, 0) / a.length;

/** Frames per second from single frame times (s). */
export function rate(times: readonly number[]): { mean: number; low: number } {
  if (times.length === 0) return { mean: 0, low: 0 };
  const sorted = [...times].sort((a, b) => b - a);
  const worst = sorted.slice(0, Math.max(1, Math.round(sorted.length / 100)));
  const sum = (a: readonly number[]): number => a.reduce((x, y) => x + y, 0);
  return { mean: times.length / sum(times), low: worst.length / sum(worst) };
}

/** Name of the graphics card, where the browser tells it. */
export function cardName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}
