import type { QualityId } from '../scene/graphics.ts';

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
}

export interface BenchReport {
  rows: BenchRow[];
  card: string;
  pixels: string;
}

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
