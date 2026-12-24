import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { COVER, DOVER, mapHeader, packMap, toPlace, type MapSpec } from '@df3d/world';
import { Raster } from './raster.ts';

/**
 * Bakes heights and land cover of a battlefield into one small file:
 *
 *   node packages/headless/src/terrain/bake.ts [map …]
 *
 * Needs network access once; the result is committed and the game never asks a map service.
 */
const OUT = join(import.meta.dirname, '../../../world/maps');
const MAPS: Record<string, MapSpec> = { dover: DOVER };

const pad = (v: number, digits: number): string => String(Math.abs(v)).padStart(digits, '0');

const dem = memo((lat: number, lon: number) => {
  const name =
    `Copernicus_DSM_COG_10_${lat < 0 ? 'S' : 'N'}${pad(lat, 2)}_00_` +
    `${lon < 0 ? 'W' : 'E'}${pad(lon, 3)}_00_DEM`;
  return Raster.open(`https://copernicus-dem-30m.s3.amazonaws.com/${name}/${name}.tif`);
});

const cover = memo((lat: number, lon: number) => {
  const name = `${lat < 0 ? 'S' : 'N'}${pad(lat, 2)}${lon < 0 ? 'W' : 'E'}${pad(lon, 3)}`;
  return Raster.open(
    `https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_${name}_Map.tif`,
  );
});

function memo(open: (lat: number, lon: number) => Promise<Raster | null>) {
  const known = new Map<string, Promise<Raster | null>>();
  return (lat: number, lon: number): Promise<Raster | null> => {
    const key = `${lat},${lon}`;
    let r = known.get(key);
    if (!r) known.set(key, (r = open(lat, lon)));
    return r;
  };
}

/** Classes of ESA WorldCover → ours. */
const CLASS: Record<number, number> = {
  10: COVER.trees,
  20: COVER.grass,
  30: COVER.grass,
  40: COVER.crops,
  50: COVER.town,
  60: COVER.bare,
  80: COVER.water,
  90: COVER.marsh,
  95: COVER.marsh,
};

async function bake(spec: MapSpec): Promise<void> {
  const { columns, rows, spacing } = spec;
  const heights = new Float32Array(columns * rows);
  const classes = new Uint8Array(columns * rows);
  const x0 = (-(columns - 1) * spacing) / 2;
  const z0 = (-(rows - 1) * spacing) / 2;
  for (let j = 0; j < rows; j++) {
    await Promise.all(
      Array.from({ length: columns }, async (_, i) => {
        const at = (dx: number, dz: number) =>
          toPlace(spec, x0 + i * spacing + dx, z0 + j * spacing + dz);
        const k = j * columns + i;
        const p = at(0, 0);
        const tile = await dem(Math.floor(p.latitude), Math.floor(p.longitude));
        heights[k] = Math.max(0, (await tile?.smooth(p.latitude, p.longitude)) ?? 0);
        // The class most of nine looks agree on.
        const votes = new Uint8Array(8);
        for (const dx of [-14, 0, 14])
          for (const dz of [-14, 0, 14]) {
            const q = at(dx, dz);
            const c = await cover(Math.floor(q.latitude / 3) * 3, Math.floor(q.longitude / 3) * 3);
            const value = c ? await c.nearest(q.latitude, q.longitude) : 80;
            votes[CLASS[value] ?? COVER.water]!++;
          }
        classes[k] = votes.indexOf(Math.max(...votes));
      }),
    );
    if (j % 256 === 255) console.log(`${spec.id}: row ${j + 1} of ${rows}`);
  }
  tidy(spec, heights, classes);
  const packed = packMap(spec, heights, classes);
  const a = deflateRawSync(packed.planes, { level: 9 });
  const b = deflateRawSync(packed.cover, { level: 9 });
  writeFileSync(
    join(OUT, `${spec.id}.bin`),
    Buffer.concat([mapHeader(spec, a.length, b.length), a, b]),
  );
  const share = (c: number): string =>
    `${((100 * classes.reduce((s, v) => s + (v === c ? 1 : 0), 0)) / classes.length).toFixed(1)} %`;
  console.log(
    `${spec.id}: ${((a.length + b.length) / 1e6).toFixed(2)} MB, highest ${heights.reduce((m, h) => Math.max(m, h), 0).toFixed(0)} m, ` +
      Object.entries(COVER)
        .map(([name, c]) => `${name} ${share(c)}`)
        .join(', '),
  );
}

/** Makes sea and heights agree, and takes the towns back to the size they had in 1940. */
function tidy(spec: MapSpec, heights: Float32Array, classes: Uint8Array): void {
  const { columns, rows } = spec;
  const around = (k: number, r: number, test: (n: number) => boolean): number => {
    const i = k % columns;
    const j = (k / columns) | 0;
    let hits = 0;
    let all = 0;
    for (let dj = -r; dj <= r; dj++)
      for (let di = -r; di <= r; di++) {
        const x = i + di;
        const y = j + dj;
        if (x < 0 || y < 0 || x >= columns || y >= rows) continue;
        all++;
        if (test(y * columns + x)) hits++;
      }
    return hits / all;
  };
  const before = classes.slice();
  for (let k = 0; k < classes.length; k++) {
    if (before[k] === COVER.water) {
      // Inland water keeps its level, the sea lies at zero.
      if (heights[k]! < 2.5) heights[k] = 0;
    } else {
      heights[k] = Math.max(heights[k]!, 0.75);
      if (before[k] === COVER.town && around(k, 7, (n) => before[n] === COVER.town) < 0.42)
        classes[k] = COVER.grass;
    }
  }
  // Trees and roofs are part of the measured surface; soften single spikes.
  const raw = heights.slice();
  for (let j = 1; j < rows - 1; j++)
    for (let i = 1; i < columns - 1; i++) {
      const k = j * columns + i;
      if (classes[k] === COVER.water) continue;
      const near = [raw[k - 1]!, raw[k + 1]!, raw[k - columns]!, raw[k + columns]!].sort(
        (a, b) => a - b,
      );
      const middle = (near[1]! + near[2]!) / 2;
      if (Math.abs(raw[k]! - middle) < 14)
        heights[k] = Math.max(0.75, raw[k]! * 0.55 + middle * 0.45);
    }
}

const wanted = process.argv.slice(2);
for (const id of wanted.length > 0 ? wanted : Object.keys(MAPS)) {
  const spec = MAPS[id];
  if (!spec) throw new Error(`no map ${id}`);
  await bake(spec);
}
