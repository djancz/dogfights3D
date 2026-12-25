import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

/**
 * Reader for the two cloud-optimised GeoTIFF products the maps are made of: float32
 * heights with the floating point predictor and plain uint8 classes, both tiled and
 * deflated. Only the blocks needed are fetched, over HTTP ranges, and kept in `.cache/`.
 */
export const CACHE = join(import.meta.dirname, '../../../../.cache/terrain');

/** Bytes per value of the TIFF field types used here. */
const TYPE_BYTES: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8 };

interface Layout {
  width: number;
  height: number;
  tileW: number;
  tileH: number;
  offsets: number[];
  sizes: number[];
  float: boolean;
  lon0: number;
  lat0: number;
  stepLon: number;
  stepLat: number;
}

export class Raster {
  private readonly blocks = new Map<number, Promise<Float32Array | Uint8Array>>();
  private readonly url: string;
  private readonly l: Layout;

  private constructor(url: string, layout: Layout) {
    this.url = url;
    this.l = layout;
  }

  /** Opens the file at full resolution; null when there is none (open sea). */
  static async open(url: string): Promise<Raster | null> {
    const head = await range(url, 0, 65_535);
    if (!head) return null;
    if (head.toString('latin1', 0, 2) !== 'II' || head.readUInt16LE(2) !== 42)
      throw new Error(`${url}: not a little-endian TIFF`);
    const ifd = head.readUInt32LE(4);
    const tags = new Map<number, number[]>();
    for (let i = 0; i < head.readUInt16LE(ifd); i++) {
      const o = ifd + 2 + i * 12;
      const type = head.readUInt16LE(o + 2);
      const count = head.readUInt32LE(o + 4);
      const bytes = (TYPE_BYTES[type] ?? 1) * count;
      let from = bytes <= 4 ? o + 8 : head.readUInt32LE(o + 8);
      let buf = head;
      if (from + bytes > head.length) {
        buf = (await range(url, from, from + bytes - 1))!;
        from = 0;
      }
      const read = (k: number): number =>
        type === 3
          ? buf.readUInt16LE(from + k * 2)
          : type === 4
            ? buf.readUInt32LE(from + k * 4)
            : type === 12
              ? buf.readDoubleLE(from + k * 8)
              : buf[from + k]!;
      tags.set(
        head.readUInt16LE(o),
        Array.from({ length: count }, (_, k) => read(k)),
      );
    }
    const one = (t: number, otherwise = 0): number => tags.get(t)?.[0] ?? otherwise;
    const float = one(258) === 32;
    if (one(317, 1) !== (float ? 3 : 1) || ![8, 32_946].includes(one(259)))
      throw new Error(`${url}: unexpected encoding`);
    const tie = tags.get(33_922)!;
    const scale = tags.get(33_550)!;
    return new Raster(url, {
      width: one(256),
      height: one(257),
      tileW: one(322),
      tileH: one(323),
      offsets: tags.get(324)!,
      sizes: tags.get(325)!,
      float,
      lon0: tie[3]!,
      lat0: tie[4]!,
      stepLon: scale[0]!,
      stepLat: scale[1]!,
    });
  }

  /** Value of the pixel that holds a place. */
  async nearest(lat: number, lon: number): Promise<number> {
    return this.pixel(
      Math.floor((lon - this.l.lon0) / this.l.stepLon),
      Math.floor((this.l.lat0 - lat) / this.l.stepLat),
    );
  }

  /** Bilinear value between the centres of the pixels. */
  async smooth(lat: number, lon: number): Promise<number> {
    const x = (lon - this.l.lon0) / this.l.stepLon - 0.5;
    const y = (this.l.lat0 - lat) / this.l.stepLat - 0.5;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const [a, b, c, d] = await Promise.all([
      this.pixel(x0, y0),
      this.pixel(x0 + 1, y0),
      this.pixel(x0, y0 + 1),
      this.pixel(x0 + 1, y0 + 1),
    ]);
    const fx = x - x0;
    const fy = y - y0;
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  }

  private async pixel(i: number, j: number): Promise<number> {
    const { width, height, tileW, tileH } = this.l;
    const x = Math.min(width - 1, Math.max(0, i));
    const y = Math.min(height - 1, Math.max(0, j));
    const b = await this.block(Math.floor(x / tileW), Math.floor(y / tileH));
    return b[(y % tileH) * tileW + (x % tileW)]!;
  }

  private block(bx: number, by: number): Promise<Float32Array | Uint8Array> {
    const { width, tileW, tileH, offsets, sizes, float } = this.l;
    const i = by * Math.ceil(width / tileW) + bx;
    let p = this.blocks.get(i);
    if (!p) {
      p =
        sizes[i] === 0
          ? Promise.resolve(new Uint8Array(tileW * tileH))
          : range(this.url, offsets[i]!, offsets[i]! + sizes[i]! - 1).then((raw) => {
              const data = inflateSync(raw!);
              return float ? floats(data, tileW, tileH) : new Uint8Array(data);
            });
      this.blocks.set(i, p);
    }
    return p;
  }
}

/** Undo the floating point predictor: byte deltas per row, bytes stored by plane. */
function floats(raw: Buffer, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  const four = Buffer.alloc(4);
  const row = w * 4;
  for (let y = 0; y < h; y++) {
    const r = raw.subarray(y * row, (y + 1) * row);
    for (let i = 1; i < row; i++) r[i] = (r[i]! + r[i - 1]!) & 255;
    for (let x = 0; x < w; x++) {
      four[3] = r[x]!;
      four[2] = r[x + w]!;
      four[1] = r[x + 2 * w]!;
      four[0] = r[x + 3 * w]!;
      out[y * w + x] = four.readFloatLE(0);
    }
  }
  return out;
}

async function range(url: string, from: number, to: number): Promise<Buffer | null> {
  const name = createHash('sha1').update(`${url} ${from} ${to}`).digest('hex');
  const file = join(CACHE, name);
  if (existsSync(file)) return readFileSync(file);
  for (let tries = 0; ; tries++) {
    try {
      const r = await fetch(url, { headers: { Range: `bytes=${from}-${to}` } });
      if (r.status === 404 || r.status === 403) return null;
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      const data = Buffer.from(await r.arrayBuffer());
      mkdirSync(CACHE, { recursive: true });
      writeFileSync(file, data);
      return data;
    } catch (e) {
      if (tries >= 3) throw e;
      await new Promise((next) => setTimeout(next, 800 * (tries + 1)));
    }
  }
}
