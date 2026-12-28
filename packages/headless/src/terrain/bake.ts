import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { fractal2 } from '@df3d/shared';
import { COVER, mapHeader, MAP_IDS, MAPS, packMap, toPlace, type MapSpec } from '@df3d/world';
import { layWaste } from './front.ts';
import { CACHE, Raster } from './raster.ts';

/**
 * Bakes heights and land cover of a battlefield into one small file:
 *
 *   node packages/headless/src/terrain/bake.ts [map …]
 *
 * Needs network access once; the result is committed and the game never asks a map service.
 */
const OUT = join(import.meta.dirname, '../../../world/maps');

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

/** Classes of ESA WorldCover → ours; ice (70) is found in the arctic only. */
const CLASS: Record<number, number> = {
  10: COVER.trees,
  20: COVER.grass,
  30: COVER.grass,
  40: COVER.crops,
  50: COVER.town,
  60: COVER.bare,
  70: COVER.crops,
  80: COVER.water,
  90: COVER.marsh,
  95: COVER.marsh,
  100: COVER.grass,
};

/** Samples both data sets once; the result is kept, so that the steps after it can be tried out. */
async function sample(spec: MapSpec): Promise<{ heights: Float32Array; classes: Uint8Array }> {
  const { columns, rows, spacing, latitude, longitude } = spec;
  const n = columns * rows;
  const file = join(CACHE, `${[spec.id, latitude, longitude, spacing, columns, rows].join('_')}`);
  if (existsSync(file)) {
    const raw = readFileSync(file);
    const bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length) as ArrayBuffer;
    return { heights: new Float32Array(bytes, 0, n), classes: new Uint8Array(bytes, n * 4) };
  }
  const heights = new Float32Array(n);
  const classes = new Uint8Array(n);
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
  writeFileSync(file, Buffer.concat([Buffer.from(heights.buffer), classes]));
  return { heights, classes };
}

async function bake(spec: MapSpec): Promise<void> {
  const { heights, classes } = await sample(spec);
  tidy(spec, heights, classes);
  // The lagoon of an atoll is no pond, and nobody has built there since.
  if (spec.climate === 'tropical' && spec.fields.length > 0) settle(spec, heights, classes);
  if (spec.front) layWaste(spec, heights, classes);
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

/** Makes sea and heights agree, and takes older towns back to the size they had in 1940. */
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
  // Cities at the Yalu have grown the most since then.
  const core = spec.paddies ? 0.8 : 0.42;
  for (let k = 0; k < classes.length; k++) {
    if (before[k] === COVER.water) {
      // Inland water keeps its level, the sea lies at zero.
      if (heights[k]! < 2.5) heights[k] = 0;
    } else {
      heights[k] = Math.max(heights[k]!, 0.75);
      if (
        !spec.modern &&
        before[k] === COVER.town &&
        around(k, 7, (n) => before[n] === COVER.town) < core
      )
        classes[k] = spec.paddies ? COVER.crops : COVER.grass;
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

/** Ridges between these heights, and this much (m) over the land around them, were bare of trees. */
const BARE = { from: 22, to: 420, over: 9 };

/**
 * The hills behind the airfield carried tall grass on their backs and jungle in the ravines, which
 * is how the battles on the ridges got their names. Most of them have grown over since.
 */
function ridges(columns: number, rows: number, heights: Float32Array): (k: number) => boolean {
  const sums = new Float64Array((columns + 1) * (rows + 1));
  const at = (i: number, j: number): number => sums[j * (columns + 1) + i]!;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++)
      sums[(j + 1) * (columns + 1) + i + 1] =
        heights[j * columns + i]! + at(i, j + 1) + at(i + 1, j) - at(i, j);
  const reach = 6;
  return (k) => {
    const h = heights[k]!;
    if (h < BARE.from || h > BARE.to) return false;
    const i = k % columns;
    const j = Math.floor(k / columns);
    const [x0, x1] = [Math.max(0, i - reach), Math.min(columns, i + reach + 1)];
    const [y0, y1] = [Math.max(0, j - reach), Math.min(rows, j + reach + 1)];
    const sum = at(x1, y1) - at(x0, y1) - at(x1, y0) + at(x0, y0);
    return h - sum / ((x1 - x0) * (y1 - y0)) > BARE.over + h * 0.045;
  };
}

/** Most ponds near the capital were dug since: water that does not reach the sea is filled in. */
function ponds(columns: number, rows: number, classes: Uint8Array): Uint8Array {
  const n = columns * rows;
  const lake = Uint8Array.from(classes, (c) => (c === COVER.water ? 1 : 0));
  // From the open sea in the middle of the map outwards.
  const next = [Math.floor(rows / 2) * columns + Math.floor(columns / 2)];
  lake[next[0]!] = 0;
  for (let k = next.pop(); k !== undefined; k = next.pop())
    for (const m of [k - 1, k + 1, k - columns, k + columns]) {
      if (m < 0 || m >= n || Math.abs((m % columns) - (k % columns)) > 1 || !lake[m]) continue;
      lake[m] = 0;
      next.push(m);
    }
  return lake;
}

/** Plantations of 1942 lay on the plain along the north coast, this close to the sea and this low. */
const PLANTED = { from: 90, to: 1500, height: 14 };

/**
 * Takes an island of today back to 1942: the capital and its suburbs had not been built, and most of
 * the woods on the plain by the sea were coconut palms in rows. Where exactly they stood is a guess
 * from the relief.
 */
function settle(spec: MapSpec, heights: Float32Array, classes: Uint8Array): void {
  const { columns, rows, spacing } = spec;
  const n = columns * rows;
  // Distance to the open sea in samples, by rings.
  const away = new Uint16Array(n).fill(65_535);
  let ring: number[] = [];
  for (let k = 0; k < n; k++)
    if (classes[k] === COVER.water && heights[k] === 0) {
      away[k] = 0;
      ring.push(k);
    }
  for (let d = 1; d * spacing < PLANTED.to; d++) {
    const next: number[] = [];
    for (const k of ring)
      for (const m of [k - 1, k + 1, k - columns, k + columns]) {
        if (m < 0 || m >= n || Math.abs((m % columns) - (k % columns)) > 1) continue;
        if (away[m]! > d) {
          away[m] = d;
          next.push(m);
        }
      }
    ring = next;
  }
  const ridge = ridges(columns, rows, heights);
  const lake = ponds(columns, rows, classes);
  for (let k = 0; k < n; k++) {
    if (lake[k]) {
      classes[k] = COVER.grass;
      heights[k] = Math.max(heights[k]!, 0.75);
    }
    const c = classes[k];
    // Tulagi and Florida, in the north, were hardly planted.
    const south = k / columns > rows * 0.45;
    const metres = away[k]! * spacing;
    const plain = metres > PLANTED.from && metres < PLANTED.to && heights[k]! < PLANTED.height;
    // Quarries came with the roads; bare ground is sand, and lies by the sea.
    if (c === COVER.crops || (c === COVER.bare && metres > 170)) classes[k] = COVER.grass;
    // Gardens and suburbs of today were palms by the sea, and farther in woods with open grass.
    const patch = fractal2(17, (k % columns) / 11, Math.floor(k / columns) / 11, 3);
    const open = c !== COVER.trees && c !== COVER.water && c !== COVER.marsh;
    if (south && plain && (c === COVER.trees || (open && patch > -0.2))) classes[k] = COVER.crops;
    else if (c === COVER.trees && south && ridge(k)) classes[k] = COVER.grass;
    else if (open && south && heights[k]! < 45 && patch > 0.02) classes[k] = COVER.trees;
    else if (c === COVER.town) classes[k] = COVER.grass;
  }
}

const wanted = process.argv.slice(2);
for (const id of wanted.length > 0 ? wanted : MAP_IDS) {
  const spec = MAP_IDS.find((m) => m === id);
  if (!spec) throw new Error(`no map ${id}`);
  await bake(MAPS[spec]);
}
