import { DEFAULT_MATCH } from '@df3d/match';
import { ERAS } from '@df3d/aircraft';
import { expect, it } from 'vitest';
import { flyMatches } from './match.ts';

/**
 * Battles for one year. Chance decides between a handful of losses, so there have to be enough of them:
 * aircraft of the Second World War are lost seldom, those of 1918 and jets in nearly every fight.
 */
const BATTLES = {
  1918: 3,
  1940: 12,
  1942: 12,
  1944: 12,
  1952: 8,
  1961: 8,
  1989: 3,
  2020: 3,
} as const;

it.concurrent.each([1918, 1940, 1942, 1944, 1952, 1961, 1989, 2020] as const)(
  'bots of both teams have a chance in %i',
  async (year) => {
    const altitude = ERAS[year].altitudes[1];
    const setup = { ...DEFAULT_MATCH, year, minutes: 10, altitude } as const;
    const seeds = Array.from({ length: BATTLES[year] }, (_, i) => i + 1);
    const all = await flyMatches({ setup, seeds });
    const losses = [1, 2].map((t) => all.reduce((n, o) => n + (o.losses[t] ?? 0), 0));
    const sum = losses[0]! + losses[1]!;
    expect(sum).toBeGreaterThanOrEqual(15);
    expect(Math.max(...losses)).toBeLessThanOrEqual(sum * 0.8);
  },
  // All years fly at once and wait for one another, beside the other tests.
  400_000,
);
