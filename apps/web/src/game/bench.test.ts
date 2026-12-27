import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { benchLevels, brokenBench, enough, noteBench, rate, type BenchRow } from './bench.ts';

const row = (quality: BenchRow['quality'], fps: number): BenchRow => ({
  ...{ quality, mean: fps, low: fps / 2, scenes: [fps, fps, fps], work: 4 },
  pixels: '1266 × 585',
});

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterEach(() => vi.unstubAllGlobals());

it('tells the mean from the slowest frames', () => {
  const r = rate([...Array.from({ length: 198 }, () => 0.01), 0.1, 0.1]);
  expect(r.mean).toBeCloseTo(200 / 2.18, 1);
  expect(r.low).toBeCloseTo(10, 5);
  expect(rate([])).toEqual({ mean: 0, low: 0 });
});

it('spares a phone the levels it cannot draw', () => {
  expect(benchLevels(false)).toEqual(['low', 'medium', 'high', 'ultra']);
  expect(benchLevels(true)).toEqual(['phone', 'low', 'medium', 'high']);
  // The level for phones draws more pixels than the next one, which may still be faster.
  expect(enough(row('phone', 15))).toBe(false);
  expect(enough(row('low', 15))).toBe(true);
  expect(enough(row('low', 40))).toBe(false);
});

it('remembers where the browser gave up, and tells it once', () => {
  expect(brokenBench()).toBeNull();
  const rows = [row('phone', 50), row('low', 58)];
  noteBench(rows, 'medium');
  expect(brokenBench()).toEqual({ rows, gaveUp: 'medium' });
  expect(brokenBench()).toBeNull();
  noteBench(rows, 'high');
  noteBench(rows, null);
  expect(brokenBench()).toBeNull();
  localStorage.setItem('df3d-bench', '{"next":"high","rows":[{"quality":"low"},7,null]}');
  expect(brokenBench()).toEqual({ rows: [], gaveUp: 'high' });
  localStorage.setItem('df3d-bench', 'nonsense');
  expect(brokenBench()).toBeNull();
});
