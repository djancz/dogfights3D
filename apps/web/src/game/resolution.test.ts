import { expect, it } from 'vitest';
import { Resolution } from './resolution.ts';

/** Lets seconds pass; `fps` frames a second for a share of the full resolution. */
const run = (r: Resolution, fps: (scale: number) => number, seconds: number): void => {
  for (let t = 0; t < seconds;) {
    const dt = 1 / fps(r.scale);
    r.frame(dt);
    t += dt;
  }
};
/** A graphics card that draws so many full pictures a second, on a display with sixty. */
const card = (full: number) => (scale: number) => Math.min(60, full / scale ** 2);

it('draws less when frames are slow, never below half, and recovers slowly', () => {
  const r = new Resolution();
  run(r, card(100), 5);
  expect(r.scale).toBe(1);
  run(r, card(25), 6);
  expect(r.scale).toBeLessThan(0.8);
  expect(r.scale).toBeGreaterThan(0.6);
  run(r, card(8), 60);
  expect(r.scale).toBe(0.5);
  run(r, card(300), 5);
  expect(r.scale).toBe(0.5);
  run(r, card(300), 120);
  expect(r.scale).toBe(1);
});

it('goes back to the full picture when fewer pixels do not make it faster', () => {
  const r = new Resolution();
  const saving = (): number => 30;
  let less = 0;
  for (let t = 0; t < 240; t++) {
    run(r, saving, 1);
    if (r.scale < 1) less++;
  }
  expect(r.scale).toBe(1);
  expect(less).toBeLessThan(16);
  // Later it tries again: something else may be slow by then.
  run(r, card(20), 300);
  expect(r.scale).toBeLessThan(0.8);
});

it('ignores a pause', () => {
  const r = new Resolution();
  for (let i = 0; i < 20; i++) r.frame(2);
  expect(r.scale).toBe(1);
});
