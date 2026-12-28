import { expect, it } from 'vitest';
import { mushroomAt } from './mushroom.ts';

const MILE = 1609.34;

it('rises as the table of the handbook has it for a megaton', () => {
  // Height (miles) and time (minutes), table 2.12.
  for (const [miles, minutes] of [
    [2, 0.3],
    [4, 0.7],
    [6, 1.1],
    [10, 2.5],
    [12, 3.8],
  ] as const) {
    const { top } = mushroomAt(1000, 1200, 0, minutes * 60);
    expect(top / MILE).toBeGreaterThan(miles * 0.8);
    expect(top / MILE).toBeLessThan(miles * 1.35);
  }
});

it.each([0.3, 10, 170, 9000, 100_000])('keeps its parts in order for %d kilotons', (kt) => {
  let before = 0;
  for (let age = 0; age < 900; age += age < 10 ? 0.25 : 5) {
    const m = mushroomAt(kt, 400, 120, age);
    expect(m.top).toBeGreaterThanOrEqual(before);
    before = m.top;
    expect(m.base).toBeLessThan(m.top);
    expect(m.base).toBeGreaterThan(120);
    expect(m.stem).toBeLessThanOrEqual(m.cap * 0.51);
    expect(m.ball.glow).toBeLessThanOrEqual(1);
    for (const v of [m.there, m.cold]) expect(v >= 0 && v <= 1).toBe(true);
  }
  // In the end the fire is out and the cloud stands there.
  const last = mushroomAt(kt, 400, 120, 900);
  expect(last.ball.glow).toBeLessThan(0.005);
  expect([last.there, last.cold]).toEqual([1, 1]);
});

it('is seven times as high as Mount Everest for the largest bomb', () => {
  const { top, cap } = mushroomAt(50_000, 4000, 0, 700);
  expect(top).toBeGreaterThan(7 * 8849);
  expect(cap).toBeGreaterThan(40_000);
});
