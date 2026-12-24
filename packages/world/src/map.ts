import type { Ground } from './ground.ts';

/** A real piece of land; its heights and land cover come from a baked file. */
export interface MapSpec {
  id: string;
  name: string;
  /** Centre of the map, which is the origin of the world. */
  latitude: number;
  longitude: number;
  /** Metres between two samples. */
  spacing: number;
  columns: number;
  rows: number;
  places: readonly {
    name: string;
    kind: 'town' | 'airfield' | 'radar';
    latitude: number;
    longitude: number;
  }[];
}

/** What grows or stands on a sample. */
export const COVER = {
  water: 0,
  grass: 1,
  crops: 2,
  trees: 3,
  town: 4,
  bare: 5,
  marsh: 6,
} as const;

const METRES_PER_DEGREE = 111_250;

/** World position of a place; the Earth is flat enough over a hundred kilometres. */
export function toWorld(m: MapSpec, latitude: number, longitude: number): { x: number; z: number } {
  return {
    x: (longitude - m.longitude) * METRES_PER_DEGREE * Math.cos((m.latitude * Math.PI) / 180),
    z: (m.latitude - latitude) * METRES_PER_DEGREE,
  };
}

export function toPlace(m: MapSpec, x: number, z: number): { latitude: number; longitude: number } {
  return {
    latitude: m.latitude - z / METRES_PER_DEGREE,
    longitude: m.longitude + x / (METRES_PER_DEGREE * Math.cos((m.latitude * Math.PI) / 180)),
  };
}

/** Heights are stored in quarters of a metre. */
export const HEIGHT_STEP = 0.25;

/** Folds a coordinate back into 0…n. */
function mirrored(u: number, n: number): number {
  const t = ((u % (2 * n)) + 2 * n) % (2 * n);
  return t > n ? 2 * n - t : t;
}

export class Land implements Ground {
  readonly spec: MapSpec;
  /** Metres, row by row from the north-west corner. */
  readonly heights: Float32Array;
  readonly cover: Uint8Array;
  readonly halfWidth: number;
  readonly halfDepth: number;

  constructor(spec: MapSpec, heights: Float32Array, cover: Uint8Array) {
    this.spec = spec;
    this.heights = heights;
    this.cover = cover;
    this.halfWidth = ((spec.columns - 1) * spec.spacing) / 2;
    this.halfDepth = ((spec.rows - 1) * spec.spacing) / 2;
  }

  /** Bilinear height; beyond its edges the map goes on mirrored, as it is drawn. */
  height(x: number, z: number): number {
    const { columns, rows, spacing } = this.spec;
    const u = mirrored((x + this.halfWidth) / spacing, columns - 1);
    const v = mirrored((z + this.halfDepth) / spacing, rows - 1);
    const i = Math.min(Math.floor(u), columns - 2);
    const j = Math.min(Math.floor(v), rows - 2);
    const fx = u - i;
    const fz = v - j;
    const k = j * columns + i;
    const h = this.heights;
    return (
      (h[k]! * (1 - fx) + h[k + 1]! * fx) * (1 - fz) +
      (h[k + columns]! * (1 - fx) + h[k + columns + 1]! * fx) * fz
    );
  }

  coverAt(x: number, z: number): number {
    const { columns, rows, spacing } = this.spec;
    const i = Math.round(mirrored((x + this.halfWidth) / spacing, columns - 1));
    const j = Math.round(mirrored((z + this.halfDepth) / spacing, rows - 1));
    return this.cover[j * columns + i]!;
  }

  isWater(x: number, z: number): boolean {
    return this.coverAt(x, z) === COVER.water;
  }
}

const MAGIC = 0x314d4644; // "DFM1"

/** The part of the streams standard that browsers and Node share. */
declare class DecompressionStream {
  constructor(format: 'deflate-raw');
  readonly readable: AsyncIterable<Uint8Array>;
  readonly writable: { getWriter(): { write(d: Uint8Array): unknown; close(): unknown } };
}

async function inflate(data: Uint8Array, size: number): Promise<Uint8Array> {
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  void writer.write(data);
  void writer.close();
  const out = new Uint8Array(size);
  let at = 0;
  const reader = (
    stream.readable as unknown as {
      getReader(): { read(): Promise<{ done: boolean; value?: Uint8Array }> };
    }
  ).getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    out.set(r.value!, at);
    at += r.value!.length;
  }
  if (at !== size) throw new Error(`map file: ${at} bytes instead of ${size}`);
  return out;
}

/** Splits the prepared samples into two streams a general compressor handles well. */
export function packMap(
  spec: MapSpec,
  heights: Float32Array,
  cover: Uint8Array,
): { planes: Uint8Array; cover: Uint8Array } {
  const n = spec.columns * spec.rows;
  const planes = new Uint8Array(n * 2);
  const level = new Int32Array(n);
  for (let k = 0; k < n; k++) {
    level[k] = Math.round(heights[k]! / HEIGHT_STEP);
    // Difference to what the three neighbours promise, small numbers near zero.
    const w = k % spec.columns ? level[k - 1]! : 0;
    const u = k >= spec.columns ? level[k - spec.columns]! : 0;
    const uw = k % spec.columns && k >= spec.columns ? level[k - spec.columns - 1]! : 0;
    const d = level[k]! - (w + u - uw);
    const z = d >= 0 ? d * 2 : -d * 2 - 1;
    planes[k] = z & 255;
    planes[n + k] = z >> 8;
  }
  return { planes, cover };
}

/** Header of a map file: magic, columns, rows, and the sizes of the two streams. */
export function mapHeader(spec: MapSpec, a: number, b: number): Uint8Array {
  const h = new DataView(new ArrayBuffer(20));
  [MAGIC, spec.columns, spec.rows, a, b].forEach((v, i) => h.setUint32(i * 4, v, true));
  return new Uint8Array(h.buffer);
}

export async function readMap(spec: MapSpec, file: Uint8Array): Promise<Land> {
  const head = new DataView(file.buffer, file.byteOffset, 20);
  const [magic, columns, rows, a, b] = [0, 1, 2, 3, 4].map((i) => head.getUint32(i * 4, true));
  if (magic !== MAGIC || columns !== spec.columns || rows !== spec.rows)
    throw new Error(`not a map of ${spec.name}`);
  const n = columns * rows;
  const [planes, cover] = await Promise.all([
    inflate(file.subarray(20, 20 + a!), n * 2),
    inflate(file.subarray(20 + a!, 20 + a! + b!), n),
  ]);
  const level = new Int32Array(n);
  const heights = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const z = planes[k]! | (planes[n + k]! << 8);
    const d = z & 1 ? -((z + 1) >> 1) : z >> 1;
    const w = k % columns ? level[k - 1]! : 0;
    const u = k >= columns ? level[k - columns]! : 0;
    const uw = k % columns && k >= columns ? level[k - columns - 1]! : 0;
    level[k] = d + w + u - uw;
    heights[k] = level[k]! * HEIGHT_STEP;
  }
  return new Land(spec, heights, cover);
}
