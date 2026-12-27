import { inflateSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { icon } from './icon.ts';

it('draws a picture browsers can read, with an aircraft in the middle and sky in the corners', () => {
  const size = 48;
  const png = icon(size);
  expect(png.subarray(1, 4).toString('latin1')).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
  const length = png.readUInt32BE(33);
  expect(png.subarray(37, 41).toString('latin1')).toBe('IDAT');
  const rows = inflateSync(png.subarray(41, 41 + length));
  expect(rows.length).toBe(size * (size * 3 + 1));
  const at = (x: number, y: number): number[] => {
    const from = y * (size * 3 + 1) + 1 + x * 3;
    return [...rows.subarray(from, from + 3)];
  };
  expect(at(size / 2, size / 2)).toEqual([244, 240, 226]);
  const [red, , blue] = at(1, 1);
  expect(blue).toBeGreaterThan(red! + 40);
});
