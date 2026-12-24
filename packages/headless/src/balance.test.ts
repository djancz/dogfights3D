import { expect, it } from 'vitest';
import { tally } from './duel.ts';

it.each([
  ['spitfire1a', 'bf109e4'],
  ['mustang3', 'bf109g6'],
] as const)('neither %s nor %s dominates between equal pilots', async (a, b) => {
  const r = await tally(
    { type: a, count: 2, skill: 0.6 },
    { type: b, count: 2, skill: 0.6 },
    6,
    1,
    200,
  );
  expect(Math.abs(r.a - r.b)).toBeLessThanOrEqual(4);
  // Pilots may misjudge a pull-out, but not as a habit.
  expect(r.causes['lost alone'] ?? 0).toBeLessThanOrEqual(4);
});
