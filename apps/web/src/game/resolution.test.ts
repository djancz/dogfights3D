import { expect, it } from 'vitest';
import { Resolution } from './resolution.ts';

const run = (r: Resolution, fps: number, seconds: number): void => {
  for (let i = 0; i < fps * seconds; i++) r.frame(1 / fps);
};

it('draws less when frames are slow, never below half, and recovers slowly', () => {
  const r = new Resolution();
  run(r, 60, 5);
  expect(r.scale).toBe(1);
  run(r, 25, 3);
  expect(r.scale).toBeLessThan(0.75);
  run(r, 20, 30);
  expect(r.scale).toBe(0.5);
  run(r, 60, 5);
  expect(r.scale).toBe(0.5);
  run(r, 60, 120);
  expect(r.scale).toBe(1);
});

it('ignores a pause', () => {
  const r = new Resolution();
  for (let i = 0; i < 20; i++) r.frame(2);
  expect(r.scale).toBe(1);
});
