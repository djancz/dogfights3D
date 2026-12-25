import { DEFAULT_MATCH } from '@df3d/match';
import { ERAS } from '@df3d/aircraft';
import { expect, it } from 'vitest';
import { flyMatches } from './match.ts';

it.concurrent.each([1918, 1940, 1942, 1944, 1989, 2020] as const)(
  'bots of both teams have a chance in %i',
  async (year) => {
    // Slow aircraft with two guns need longer.
    const minutes = year === 1918 ? 10 : 5;
    const altitude = ERAS[year].altitudes[1];
    const setup = { ...DEFAULT_MATCH, year, minutes, altitude } as const;
    const all = await flyMatches({ setup, seeds: [1, 2, 3] });
    const losses = [1, 2].map((t) => all.reduce((n, o) => n + (o.losses[t] ?? 0), 0));
    const sum = losses[0]! + losses[1]!;
    expect(sum).toBeGreaterThanOrEqual(4);
    expect(Math.max(...losses)).toBeLessThanOrEqual(sum * 0.8);
  },
);
