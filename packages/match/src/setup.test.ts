import { expect, it } from 'vitest';
import { DEFAULT_MATCH, readSetup, typesFor } from './setup.ts';

it('takes a setup from outside item by item', () => {
  expect(readSetup(null)).toEqual(DEFAULT_MATCH);
  expect(readSetup({ ...DEFAULT_MATCH, mode: 'free', planes: 12, bots: null })).toEqual({
    ...DEFAULT_MATCH,
    mode: 'free',
    planes: 12,
    bots: null,
  });
  // A number of the other mode, a wrong type, and things nobody asked for.
  const odd = readSetup({
    mode: 'team',
    planes: 12,
    stock: '8',
    minutes: 1e9,
    weather: 'toString',
    x: 1,
  });
  expect(odd).toEqual(DEFAULT_MATCH);
});

it('lets the members of a team fly only its aircraft', () => {
  expect(typesFor(DEFAULT_MATCH, 1)).toEqual(['spitfire1a']);
  expect(typesFor({ ...DEFAULT_MATCH, year: 1944 }, 2)).toEqual(['bf109g6']);
  expect(typesFor({ ...DEFAULT_MATCH, mode: 'free' }, 12).sort()).toEqual([
    'bf109e4',
    'spitfire1a',
  ]);
});
