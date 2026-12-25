import { expect, it } from 'vitest';
import { curve, Pad, type PadLike } from './pad.ts';

const pad = (axes: number[], down: number[]): PadLike => ({
  connected: true,
  axes,
  buttons: Array.from({ length: 16 }, (_, i) => ({
    pressed: down.includes(i),
    value: down.includes(i) ? 1 : 0,
  })),
});

it('has a dead zone and reaches full deflection', () => {
  expect(curve(0.1)).toBe(0);
  expect(curve(1)).toBe(1);
  expect(curve(-1)).toBe(-1);
  expect(curve(Number.NaN)).toBe(0);
});

it('reports a button once and pulls the nose up with the stick back', () => {
  const p = new Pad();
  const first = p.read([null, pad([0, 1, 0, 0], [3])]);
  expect(first?.pressed).toEqual(['view']);
  expect(first?.pitch).toBe(1);
  expect(p.read([pad([0, 0, 0, 0], [3])])?.pressed).toEqual([]);
  const wheels = p.read([pad([0, 0, 0, 0], [14, 15])]);
  expect(wheels?.pressed).toEqual(['gear', 'brakes']);
  expect(wheels?.brakes).toBe(true);
  expect(p.read([null])).toBeNull();
});
