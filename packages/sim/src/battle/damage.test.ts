import type { AircraftId, Module } from '@df3d/aircraft';
import { createRng, vec } from '@df3d/shared';
import { LEVEL_GROUND } from '@df3d/world';
import { expect, it } from 'vitest';
import { applyHit } from './damage.ts';
import type { Plane } from './types.ts';
import { World } from './world.ts';

const plane = (type: AircraftId): Plane =>
  new World({
    seed: 1,
    ground: LEVEL_GROUND,
    entries: [
      { side: 'allies', type, pilot: 'bot', position: vec(0, 2000, 0), heading: 0, speed: 120 },
    ],
  }).planes[0]!;

/** Many aircraft take one bullet each into the same place. */
function struck(type: AircraftId, module: Module, bullets = 400): Plane[] {
  const rng = createRng(7);
  return Array.from({ length: bullets }, () => {
    const p = plane(type);
    applyHit(
      p,
      { t: 0.5, module, index: 0, at: vec() },
      'browning50',
      2,
      1,
      0,
      rng,
      () => undefined,
    );
    return p;
  });
}

const most = (planes: Plane[], what: (p: Plane) => number): number => Math.max(...planes.map(what));

it('an air-cooled engine loses oil, but nothing out of the hull behind it', () => {
  const leak = (p: Plane): number => p.damage.coolantLeak;
  expect(most(struck('spitfire1a', 'body'), leak)).toBeGreaterThan(0);
  expect(most(struck('f4f4', 'body'), leak)).toBe(0);
  const oil = most(struck('f4f4', 'engine'), leak);
  expect(oil).toBeGreaterThan(0);
  expect(oil).toBeLessThan(most(struck('spitfire1a', 'engine'), leak));
});

it('tanks without a seal burn far more often', () => {
  const burning = (type: AircraftId): number =>
    struck(type, 'tank').filter((p) => p.damage.fire > 0).length;
  expect(burning('a6m2')).toBeGreaterThan(burning('f4f4') * 2);
});
