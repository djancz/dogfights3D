import { expect, it } from 'vitest';
import { tally } from './duel.ts';

it('an experienced pilot beats a beginner in the same aircraft', async () => {
  const r = await tally(
    { type: 'bf109e4', count: 1, skill: 0.9 },
    { type: 'bf109e4', count: 1, skill: 0.15 },
    9,
  );
  expect(r.b).toBe(0);
  expect(r.a).toBeGreaterThanOrEqual(3);
});
