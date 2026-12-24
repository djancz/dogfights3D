import { deflateRawSync } from 'node:zlib';
import {
  COVER,
  DOVER,
  fromField,
  mapHeader,
  packMap,
  readMap,
  toPlace,
  toWorld,
} from '@df3d/world';
import { expect, it } from 'vitest';
import { loadDover } from './dover.ts';

const land = await loadDover();
const at = (name: string): { x: number; z: number } => {
  const p = DOVER.places.find((q) => q.name === name)!;
  return toWorld(DOVER, p.latitude, p.longitude);
};

it('has the relief of the real place', () => {
  // The radar station stood about 120 m above the sea, Hawkinge at 160 m, Calais on the plain.
  const swingate = at('Swingate');
  const hawkinge = land.fields.find((f) => f.name === 'Hawkinge')!;
  const calais = at('Calais');
  expect(land.height(swingate.x, swingate.z)).toBeGreaterThan(105);
  expect(land.height(hawkinge.x, hawkinge.z)).toBeGreaterThan(145);
  expect(land.height(calais.x, calais.z)).toBeLessThan(15);
  expect(land.height(0, 0)).toBe(0);
  expect(land.isWater(0, 0)).toBe(true);
  expect(land.coverAt(calais.x, calais.z)).toBe(COVER.town);
});

it('has level grass strips inside its borders', () => {
  expect(land.fields).toHaveLength(4);
  for (const f of land.fields) {
    expect(Math.abs(f.x)).toBeLessThan(land.halfWidth * 0.93);
    expect(Math.abs(f.z)).toBeLessThan(land.halfDepth * 0.93);
    expect(Math.hypot(f.along, f.across)).toBeLessThan(0.02);
    for (let a = -1; a <= 1; a += 0.1)
      for (const b of [-1, -0.4, 0.3, 1]) {
        const p = fromField(f, (a * f.length) / 2, (b * f.width) / 2);
        expect(Math.abs(land.height(p.x, p.z) - p.y)).toBeLessThan(0.02);
        expect(land.coverAt(p.x, p.z)).toBe(COVER.grass);
      }
  }
});

it('goes on mirrored beyond its edges, without a step', () => {
  const edge = land.halfWidth;
  for (const z of [-20_000, -5000, 12_000]) {
    expect(land.height(edge + 300, z)).toBeCloseTo(land.height(edge - 300, z), 5);
    expect(Math.abs(land.height(edge + 1, z) - land.height(edge - 1, z))).toBeLessThan(1);
  }
});

it('converts places to positions and back', () => {
  const p = toPlace(DOVER, ...(Object.values(toWorld(DOVER, 51.2, 1.3)) as [number, number]));
  expect(p.latitude).toBeCloseTo(51.2, 9);
  expect(p.longitude).toBeCloseTo(1.3, 9);
});

it('reads back what was packed, and refuses other files', async () => {
  const spec = { ...DOVER, columns: 5, rows: 4, fields: [] };
  const heights = Float32Array.from({ length: 20 }, (_, i) => ((i * 37) % 11) * 12.25);
  const cover = Uint8Array.from({ length: 20 }, (_, i) => i % 7);
  const packed = packMap(spec, heights, cover);
  const [a, b] = [deflateRawSync(packed.planes), deflateRawSync(packed.cover)];
  const bytes = Buffer.concat([mapHeader(spec, a.length, b.length), a, b]);
  const back = await readMap(spec, bytes);
  expect(back.heights).toEqual(heights);
  expect(back.cover).toEqual(cover);
  await expect(readMap(DOVER, bytes)).rejects.toThrow('not a map');
});
