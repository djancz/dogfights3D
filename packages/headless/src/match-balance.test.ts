import { DEFAULT_MATCH } from '@df3d/match';
import { expect, it } from 'vitest';
import { flyMatches } from './match.ts';

it.concurrent.each([1940, 1942, 1944] as const)(
  'bots of both teams have a chance in %i',
  async (year) => {
    const setup = { ...DEFAULT_MATCH, year, minutes: 5 } as const;
    const all = await flyMatches({ setup, seeds: [1, 2, 3] });
    const losses = [1, 2].map((t) => all.reduce((n, o) => n + (o.losses[t] ?? 0), 0));
    const sum = losses[0]! + losses[1]!;
    expect(sum).toBeGreaterThanOrEqual(4);
    expect(Math.max(...losses)).toBeLessThanOrEqual(sum * 0.8);
  },
);
