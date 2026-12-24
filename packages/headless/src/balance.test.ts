import { expect, it } from 'vitest';
import { tally, type Team } from './duel.ts';

const pair = (type: Team['type'], over: Partial<Team> = {}): Team => ({
  type,
  count: 2,
  skill: 0.6,
  ...over,
});

it('a fight of equal pilots in equal aircraft is open, but it gets decided', async () => {
  const r = await tally(pair('spitfire1a'), pair('spitfire1a'), 8, 1, 240);
  expect(Math.abs(r.a - r.b)).toBeLessThanOrEqual(5);
  expect(r.draw).toBeLessThanOrEqual(3);
  expect(r.causes.lost ?? 0).toBeGreaterThanOrEqual(10);
  // Pilots may misjudge a pull-out, but not as a habit.
  expect(r.causes['lost alone'] ?? 0).toBeLessThanOrEqual(3);
});

/** The British types turn tighter, so between equal pilots at the same height they win. */
it.each([
  ['spitfire1a', 0.4, 'bf109e4', 0.8],
  ['mustang3', 0.6, 'bf109g6', 0.85],
] as const)('a better pilot makes up for it: %s at %f, %s at %f', async (a, own, b, other) => {
  const r = await tally(pair(a, { skill: own }), pair(b, { skill: other }), 8, 1, 240);
  expect(r.b).toBeGreaterThanOrEqual(r.a - 2);
});
