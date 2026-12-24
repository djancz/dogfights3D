import { expect, it } from 'vitest';
import { density, pressure, pressureAltitude, speedOfSound } from './atmosphere.ts';

it('matches the standard atmosphere tables', () => {
  expect(density(0)).toBeCloseTo(1.225, 3);
  expect(density(5000)).toBeCloseTo(0.7361, 3);
  expect(density(11000)).toBeCloseTo(0.3639, 3);
  expect(speedOfSound(0)).toBeCloseTo(340.3, 0);
});

it('inverts pressure to altitude on both sides of the tropopause', () => {
  for (const h of [0, 3000, 9000, 13000]) expect(pressureAltitude(pressure(h))).toBeCloseTo(h, 3);
});
