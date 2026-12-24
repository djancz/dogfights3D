import { expect, it } from 'vitest';
import { tally } from './duel.ts';

it('neither fighter dominates between equal pilots', async () => {
  const r = await tally(
    { type: 'spitfire1a', count: 2, skill: 0.6 },
    { type: 'bf109e4', count: 2, skill: 0.6 },
    6,
    1,
    200,
  );
  expect(Math.abs(r.a - r.b)).toBeLessThanOrEqual(4);
  // Pilots may misjudge a pull-out, but not as a habit.
  expect(r.causes['lost alone'] ?? 0).toBeLessThanOrEqual(4);
});
