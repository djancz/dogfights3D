import { crc32, deflateSync } from 'node:zlib';
import { lerp } from '@df3d/shared';
import { SHAPES } from '../src/scene/aircraft/shapes.ts';
import type { Plan } from '../src/scene/aircraft/surface.ts';

type Colour = readonly [number, number, number];

const HIGH: Colour = [29, 52, 97];
const LOW: Colour = [104, 150, 196];
const PAPER: Colour = [244, 240, 226];
const SIGHT: Colour = [255, 176, 58];

/** Heading of the aircraft on the icon (rad), and how much of the width (m) the picture covers. */
const HEADING = 0.62;
const ACROSS = 17.5;
/** Ring of the gunsight as shares of the width; everything lies inside what any launcher shows. */
const RING = { radius: 0.375, half: 0.009, tick: 0.05 };
/** Samples for each pixel in both directions. */
const FINE = 4;

const { wing, tailplane, fuselage, spinner } = SHAPES.spitfire1a;

const onPlan = (p: Plan, x: number, z: number): boolean => {
  const t = Math.abs(x) / p.halfSpan;
  return t < 1 && z > p.lead(t) && z < p.lead(t) + p.chord(t);
};

/** Is this point (m, z towards the tail) covered by the aircraft as it is seen from above? */
function covered(x: number, z: number): boolean {
  if (onPlan(wing, x, z) || onPlan(tailplane, x, z)) return true;
  const next = fuselage.findIndex((s) => s.z >= z);
  if (next > 0) {
    const [a, b] = [fuselage[next - 1]!, fuselage[next]!];
    return Math.abs(x) < lerp(a.half, b.half, (z - a.z) / (b.z - a.z));
  }
  if (!spinner || z < spinner.tip || z > spinner.base) return false;
  return Math.abs(x) < spinner.radius * Math.sqrt((z - spinner.tip) / (spinner.base - spinner.tip));
}

/** Colour at a point of the icon, 0…1 to the right and down. */
function paint(u: number, v: number): Colour {
  const [x, y] = [u - 0.5, v - 0.5];
  const [sin, cos] = [Math.sin(HEADING), Math.cos(HEADING)];
  // The wing sits ahead of the middle of the hull.
  if (covered((x * cos + y * sin) * ACROSS, (y * cos - x * sin) * ACROSS + 1.1)) return PAPER;
  const far = Math.hypot(x, y);
  const beside = Math.min(Math.abs(x), Math.abs(y));
  const ring = Math.abs(far - RING.radius) < RING.half;
  const tick = beside < RING.half && far > RING.radius - RING.tick && far < RING.radius;
  if (ring || tick) return SIGHT;
  return [0, 1, 2].map((i) => lerp(HIGH[i]!, LOW[i]!, v)) as unknown as Colour;
}

function chunk(name: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(name, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/** A Spitfire in the gunsight as a PNG, `size` pixels wide and high. */
export function icon(size: number): Buffer {
  const rows = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      for (let i = 0; i < FINE * FINE; i++) {
        const u = (x + ((i % FINE) + 0.5) / FINE) / size;
        const v = (y + (Math.floor(i / FINE) + 0.5) / FINE) / size;
        paint(u, v).forEach((c, k) => (sum[k]! += c));
      }
      // Every row begins with the number of its filter: none.
      sum.forEach((c, k) => (rows[y * (size * 3 + 1) + 1 + x * 3 + k] = c / FINE ** 2));
    }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  // Eight bits for each of three colours.
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
