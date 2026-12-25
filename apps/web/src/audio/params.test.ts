import { AIRCRAFT } from '@df3d/aircraft';
import { describe, expect, it } from 'vitest';
import * as P from './params.ts';

describe('sounds', () => {
  it('a Merlin at 3000 turns fires 300 times a second, on the twelfth partial', () => {
    expect(P.engineTone(3000) * 12).toBe(300);
    const p = P.partials(AIRCRAFT.spitfire1a);
    expect(p[6]!).toBeGreaterThan(3 * p[5]!);
    expect(p[12]!).toBeGreaterThan(p[13]!);
  });

  it('a double row of seven fires on the seventh partial and grumbles between', () => {
    const [radial, merlin] = [AIRCRAFT.f4f4, AIRCRAFT.spitfire1a].map((a) => P.partials(a));
    expect(radial![7]!).toBeGreaterThan(2 * radial![6]!);
    expect(radial![5]! / radial![7]!).toBeGreaterThan(merlin![5]! / merlin![6]!);
  });

  it('rises in pitch when something approaches and falls when it leaves', () => {
    expect(P.doppler(100)).toBeGreaterThan(1.3);
    expect(P.doppler(-100)).toBeLessThan(0.8);
    expect(P.doppler(0)).toBe(1);
    expect(Number.isFinite(P.doppler(5000))).toBe(true);
  });

  it('gets quieter, duller and later with distance', () => {
    expect(P.fade(0)).toBe(1);
    expect(P.fade(1000)).toBeLessThan(0.05);
    expect(P.airFilter(3000)).toBeLessThan(P.airFilter(50));
    expect(P.delayOf(680)).toBe(2);
  });

  it('hears speed and sideslip in the wind', () => {
    expect(P.windLoudness(200, 0)).toBeGreaterThan(P.windLoudness(80, 0) * 4);
    expect(P.windLoudness(120, 0.15)).toBeGreaterThan(P.windLoudness(120, 0));
  });
});
