import { statSync } from 'node:fs';
import { MAP_IDS } from '@df3d/world';
import { expect, it } from 'vitest';
import { megabytes, SIZES } from './kept-maps.ts';

it('tells the size of the maps as it is', () => {
  for (const id of MAP_IDS) {
    const file = new URL(`../../../../packages/world/maps/${id}.bin`, import.meta.url);
    expect(Math.abs(statSync(file).size / 1e6 - SIZES[id]), id).toBeLessThan(0.1);
  }
  expect(megabytes(['guadalcanal', 'somme'])).toBe(3);
  expect(megabytes([])).toBe(0);
});
