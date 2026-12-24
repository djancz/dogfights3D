import { expect, it } from 'vitest';
import { rate } from './bench.ts';

it('tells the mean from the slowest frames', () => {
  const r = rate([...Array.from({ length: 198 }, () => 0.01), 0.1, 0.1]);
  expect(r.mean).toBeCloseTo(200 / 2.18, 1);
  expect(r.low).toBeCloseTo(10, 5);
  expect(rate([])).toEqual({ mean: 0, low: 0 });
});
