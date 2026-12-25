import { describe, expect, it } from 'vitest';
import { MAP_IDS, MAPS } from './maps/index.ts';
import { DAY_TIME_IDS, sunDirection } from './sun.ts';
import { CLOUD_EXTENT, CloudField, WEATHERS } from './weather.ts';

const vec = (x: number, y: number, z: number) => ({ x, y, z });

describe('clouds', () => {
  const all = Object.entries(WEATHERS).flatMap(([climate, list]) =>
    Object.values(list).map((w) => ({ ...w, climate })),
  );
  it.each(all)('$climate $id covers the promised share of the sky', (w) => {
    const f = new CloudField(w, 3);
    const share = f.map.reduce((n, v) => n + (v > 0 ? 1 : 0), 0) / f.map.length;
    expect(share).toBeCloseTo(w.cover, 1);
  });

  it('are the same for the same seed and repeat without a seam', () => {
    const a = new CloudField(WEATHERS.temperate.scattered, 5);
    expect(new CloudField(WEATHERS.temperate.scattered, 5).map).toEqual(a.map);
    expect(new CloudField(WEATHERS.temperate.scattered, 6).map).not.toEqual(a.map);
    expect(a.tallness(100, 200)).toBeCloseTo(a.tallness(100 + CLOUD_EXTENT, 200), 6);
    const edge = CLOUD_EXTENT / 2;
    expect(Math.abs(a.tallness(edge - 1, 0) - a.tallness(edge + 1, 0))).toBeLessThan(0.05);
  });

  it('hide what is behind them and nothing else', () => {
    const f = new CloudField(WEATHERS.temperate.broken, 2);
    const places = Array.from({ length: 500 }, (_, i) => i * 160);
    const x = places.reduce((a, b) => (f.tallness(b, 0) > f.tallness(a, 0) ? b : a));
    expect(f.tallness(x, 0)).toBeGreaterThan(0.5);
    const { base } = WEATHERS.temperate.broken;
    expect(f.clear(vec(x, base - 400, 0), vec(x, 5000, 0))).toBeLessThan(0.01);
    expect(f.clear(vec(x, 100, 0), vec(x + 4000, 100, 0))).toBe(1);
    expect(f.clear(vec(x, 4000, 0), vec(x + 4000, 4200, 0))).toBe(1);
  });
});

describe('sun', () => {
  it('stands high in the south over Kent in August and rises in the east', () => {
    const { day, hours } = MAPS.dover.season;
    const noon = sunDirection(day, 12, 51);
    expect(Math.asin(noon.y) * (180 / Math.PI)).toBeCloseTo(53, 0);
    expect(noon.z).toBeGreaterThan(0.5);
    expect(sunDirection(day, hours.dawn, 51).x).toBeGreaterThan(0.8);
  });

  it('stands almost overhead at noon near the equator', () => {
    const { season, latitude } = MAPS.guadalcanal;
    expect(sunDirection(season.day, 12, latitude).y).toBeGreaterThan(0.99);
  });

  it.each(MAP_IDS)('is over the horizon at every time of day over %s', (id) => {
    const { season, latitude } = MAPS[id];
    const [dawn, morning, noon, evening] = DAY_TIME_IDS.map((t) =>
      sunDirection(season.day, season.hours[t], latitude),
    );
    for (const low of [dawn!, evening!]) {
      expect(low.y).toBeGreaterThan(0.05);
      expect(low.y).toBeLessThan(0.2);
    }
    expect(dawn!.x).toBeGreaterThan(0.8);
    expect(evening!.x).toBeLessThan(-0.8);
    expect(noon!.y).toBeGreaterThan(morning!.y);
  });
});
