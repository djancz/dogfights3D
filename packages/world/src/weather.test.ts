import { describe, expect, it } from 'vitest';
import { AUGUST_15, DAY_TIMES, sunDirection } from './sun.ts';
import { CLOUD_EXTENT, CloudField, WEATHERS } from './weather.ts';

const vec = (x: number, y: number, z: number) => ({ x, y, z });

describe('clouds', () => {
  it.each(Object.values(WEATHERS))('$id covers the promised share of the sky', (w) => {
    const f = new CloudField(w, 3);
    const share = f.map.reduce((n, v) => n + (v > 0 ? 1 : 0), 0) / f.map.length;
    expect(share).toBeCloseTo(w.cover, 1);
  });

  it('are the same for the same seed and repeat without a seam', () => {
    const a = new CloudField(WEATHERS.scattered, 5);
    expect(new CloudField(WEATHERS.scattered, 5).map).toEqual(a.map);
    expect(new CloudField(WEATHERS.scattered, 6).map).not.toEqual(a.map);
    expect(a.tallness(100, 200)).toBeCloseTo(a.tallness(100 + CLOUD_EXTENT, 200), 6);
    const edge = CLOUD_EXTENT / 2;
    expect(Math.abs(a.tallness(edge - 1, 0) - a.tallness(edge + 1, 0))).toBeLessThan(0.05);
  });

  it('hide what is behind them and nothing else', () => {
    const f = new CloudField(WEATHERS.broken, 2);
    const places = Array.from({ length: 500 }, (_, i) => i * 160);
    const x = places.reduce((a, b) => (f.tallness(b, 0) > f.tallness(a, 0) ? b : a));
    expect(f.tallness(x, 0)).toBeGreaterThan(0.5);
    const { base } = WEATHERS.broken;
    expect(f.clear(vec(x, base - 400, 0), vec(x, 5000, 0))).toBeLessThan(0.01);
    expect(f.clear(vec(x, 100, 0), vec(x + 4000, 100, 0))).toBe(1);
    expect(f.clear(vec(x, 4000, 0), vec(x + 4000, 4200, 0))).toBe(1);
  });
});

describe('sun', () => {
  it('stands high in the south at noon and rises in the east', () => {
    const noon = sunDirection(AUGUST_15, 12, 51);
    expect(Math.asin(noon.y) * (180 / Math.PI)).toBeCloseTo(53, 0);
    expect(noon.z).toBeGreaterThan(0.5);
    const dawn = sunDirection(AUGUST_15, DAY_TIMES.dawn, 51);
    expect(dawn.x).toBeGreaterThan(0.8);
    expect(dawn.y).toBeGreaterThan(0);
    expect(dawn.y).toBeLessThan(0.15);
    const evening = sunDirection(AUGUST_15, DAY_TIMES.evening, 51);
    expect(evening.x).toBeLessThan(-0.8);
  });
});
