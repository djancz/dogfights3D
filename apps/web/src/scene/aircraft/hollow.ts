import { clamp } from '@df3d/shared';
import * as THREE from 'three';
import { sectionPoint, stationAt, type Station } from './body.ts';

/** A nacelle around its own middle, open in front. */
export interface Hollow {
  x: number;
  y: number;
  stations: readonly Station[];
  /**
   * The lip is cut at a slant: how far (m) it runs back for each metre below its highest point and
   * for each metre towards the middle of the aircraft. The slant is gone after `fade` metres.
   */
  slant: { down: number; inward: number; fade: number };
  /** Metres outwards for each metre up. */
  lean?: number;
  /** How far back the duct can be seen, and how much its end is higher and closer to the middle. */
  duct: { depth: number; up: number; inward: number; narrow: number };
}

const AROUND = 36;
const LIP = 0.03;
/** The paint of the outside goes on behind the lip for this far. */
const PAINTED = 0.12;
const SHADES = [0x55585a, 0x3a3c3e, 0x222425, 0x121314];

/** Ring of points of the section at z, `inset` metres smaller all around. */
function ring(h: Hollow, z: number, inset: number, into: number[]): void {
  const s = stationAt(h.stations, z);
  s.half = Math.max(s.half - inset, 0.01);
  s.top -= inset;
  s.bottom += inset;
  const first = h.stations[0]!;
  const deep = clamp((z - first.z) / h.duct.depth, 0, 1);
  const inside = inset > 0 ? deep : 0;
  const size = 1 - h.duct.narrow * inside;
  const middle = (s.top + s.bottom) / 2;
  const fade = 1 - clamp((z - first.z) / h.slant.fade, 0, 1);
  for (let i = 0; i < AROUND; i++) {
    let [x, y] = sectionPoint(s, (i / AROUND) * Math.PI * 2);
    const back = fade * (h.slant.down * (first.top - y) + h.slant.inward * (first.half - x));
    x = x * size + (h.lean ?? 0) * (y - middle) - h.duct.inward * inside;
    y = middle + (y - middle) * size + h.duct.up * inside;
    into.push(h.x + x, h.y + y, z + back);
  }
}

function skinOf(rings: number[], count: number, close: boolean): THREE.BufferGeometry {
  const index: number[] = [];
  for (let r = 0; r < count - 1; r++)
    for (let i = 0; i < AROUND; i++) {
      const a = r * AROUND + i;
      const b = r * AROUND + ((i + 1) % AROUND);
      index.push(a, b, a + AROUND, b, b + AROUND, a + AROUND);
    }
  if (close) {
    const last = (count - 1) * AROUND;
    const middle = [0, 1, 2].map((k) => {
      let sum = 0;
      for (let i = 0; i < AROUND; i++) sum += rings[(last + i) * 3 + k]!;
      return sum / AROUND;
    });
    rings.push(...middle);
    for (let i = 0; i < AROUND; i++)
      index.push(count * AROUND, last + i, last + ((i + 1) % AROUND));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(rings, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The other half of a pair: the same part on the left side. */
export function mirrored(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.clone();
  const at = out.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setX(i, -at.getX(i));
  const index = out.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const b = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, b);
  }
  out.computeVertexNormals();
  return out;
}

/** The outside with its lip, and the duct behind it in shades that lose themselves in the dark. */
export function loftHollow(h: Hollow): {
  outside: THREE.BufferGeometry;
  duct: { geometry: THREE.BufferGeometry; colour: number }[];
} {
  const from = h.stations[0]!.z;
  const to = h.stations.at(-1)!.z;
  const rings = 40;
  const outer: number[] = [];
  ring(h, from + PAINTED, LIP, outer);
  ring(h, from + 0.012, LIP, outer);
  ring(h, from, LIP / 2, outer);
  for (let r = 0; r <= rings; r++)
    ring(h, from + 0.012 + ((to - from - 0.012) * r) / rings, 0, outer);
  const duct = SHADES.map((colour, i) => {
    const points: number[] = [];
    const n = 5;
    for (let k = 0; k <= n; k++) {
      const share = (i + k / n) / SHADES.length;
      // From the back to the front, so that the faces look into the duct.
      points.unshift(
        ...((): number[] => {
          const one: number[] = [];
          ring(h, from + PAINTED + (h.duct.depth - PAINTED) * share, LIP, one);
          return one;
        })(),
      );
    }
    return { geometry: skinOf(points, n + 1, false), colour };
  });
  const end: number[] = [];
  ring(h, from + h.duct.depth, LIP, end);
  const wall = skinOf(end, 1, true);
  wall.setIndex([...wall.getIndex()!.array].reverse());
  wall.computeVertexNormals();
  duct.push({ geometry: wall, colour: 0x0a0b0b });
  return { outside: skinOf(outer, rings + 4, true), duct };
}
