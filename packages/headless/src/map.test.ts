import { deflateRawSync } from 'node:zlib';
import {
  COVER,
  DOVER,
  fromField,
  GUADALCANAL,
  mapHeader,
  packMap,
  readMap,
  SOMME,
  toPlace,
  toWorld,
} from '@df3d/world';
import { expect, it } from 'vitest';
import { loadLand } from './land.ts';

const land = await loadLand('dover');
const island = await loadLand('guadalcanal');
const somme = await loadLand('somme');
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

it('has the mountains, the sound and the islands of Guadalcanal', () => {
  const spot = (name: string): { x: number; z: number } => {
    const { latitude, longitude } = GUADALCANAL.places.find((q) => q.name === name)!;
    return toWorld(GUADALCANAL, latitude, longitude);
  };
  const highest = (x: number, z: number, reach: number): number => {
    let most = 0;
    for (let dx = -reach; dx <= reach; dx += 100)
      for (let dz = -reach; dz <= reach; dz += 100)
        most = Math.max(most, island.height(x + dx, z + dz));
    return most;
  };
  const savo = spot('Savo');
  expect(highest(savo.x, savo.z, 3000)).toBeGreaterThan(400);
  expect(island.isWater(spot('Tulagi').x - 6000, spot('Tulagi').z + 6000)).toBe(true);
  // A plain by the sea, and behind it the land rises to more than a kilometre.
  const field = island.fields[0]!;
  expect(field.y).toBeLessThan(20);
  expect(highest(field.x, field.z, 1500)).toBeLessThan(60);
  expect(island.heights.reduce((m, h) => Math.max(m, h), 0)).toBeGreaterThan(1300);
});

it('has the front of 1918 between the airfields of both sides', () => {
  const line = SOMME.front!.line.map(([latitude, longitude]) =>
    toWorld(SOMME, latitude, longitude),
  );
  const torn = line.filter(({ x, z }) => somme.coverAt(x, z) === COVER.waste);
  expect(torn.length).toBeGreaterThan(line.length * 0.7);
  for (const f of somme.fields) {
    const near = line.reduce((a, b) => (Math.abs(b.z - f.z) < Math.abs(a.z - f.z) ? b : a));
    expect(Math.sign(f.x - near.x), f.name).toBe(f.side === 'axis' ? 1 : -1);
    expect(Math.abs(f.x - near.x), f.name).toBeGreaterThan(8000);
  }
  // Nobody lands among the craters.
  const { x, z } = torn[0]!;
  expect(somme.isBlocked(x, z)).toBe(true);
});

it('knows nothing of the towns that were built on Guadalcanal later', () => {
  const share = (c: number): number =>
    island.cover.reduce((n, v) => n + (v === c ? 1 : 0), 0) / island.cover.length;
  expect(share(COVER.town)).toBe(0);
  expect(share(COVER.trees)).toBeGreaterThan(0.3);
  expect(share(COVER.crops)).toBeGreaterThan(0.005);
});

it('lets nobody roll through the palms of a plantation, but through a field of wheat', () => {
  for (const [map, blocked] of [
    [land, false],
    [island, true],
  ] as const) {
    const k = map.cover.indexOf(COVER.crops);
    const { columns, spacing } = map.spec;
    const x = (k % columns) * spacing - map.halfWidth;
    const z = Math.floor(k / columns) * spacing - map.halfDepth;
    expect(map.isBlocked(x, z)).toBe(blocked);
  }
});

it.each([
  [land, 4],
  [island, 2],
] as const)('has level strips inside its borders', (land, count) => {
  expect(land.fields).toHaveLength(count);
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
