import { hash2 } from '@df3d/shared';
import { toWorld, type MapId, type MapSpec, type Spot } from '@df3d/world';
import * as THREE from 'three';

/**
 * Long lines over the land of a map: the border between the two German states and the motorways.
 * They are read from the places they pass between, so every one of them is an estimate.
 */
interface LineData {
  spots: readonly Spot[];
  /** The way in which every row or every column of the map crosses the line. */
  across: 'x' | 'z';
  /** How far (m) the line leaves the straight way between its places. */
  wanders: number;
}

/** From north to south: whoever goes that way has the west on his right. */
const INNER_BORDER: LineData = {
  across: 'x',
  wanders: 0.055,
  spots: [
    [52.6, 10.95],
    [52.45, 10.95],
    [52.418, 10.975],
    [52.385, 11.02],
    [52.345, 11.055],
    [52.305, 11.035],
    [52.27, 11.045],
    [52.235, 11.065],
    [52.2, 11.088],
    [52.165, 11.06],
    [52.125, 11.005],
    [52.1, 10.96],
    [52.07, 10.94],
    [52.045, 10.86],
    [52.035, 10.76],
    [52.03, 10.665],
    [52.005, 10.605],
    [51.965, 10.612],
    [51.92, 10.625],
    [51.88, 10.618],
    [51.84, 10.588],
    [51.8, 10.578],
    [51.772, 10.604],
    [51.745, 10.652],
    [51.705, 10.672],
    [51.665, 10.695],
    [51.63, 10.668],
    [51.59, 10.645],
    [51.572, 10.585],
    [51.56, 10.51],
    [51.55, 10.42],
    [51.535, 10.352],
    [51.49, 10.278],
    [51.465, 10.215],
    [51.44, 10.17],
    [51.415, 10.08],
    [51.4, 9.98],
    [51.37, 9.925],
    [51.32, 9.955],
    [51.15, 9.99],
  ],
};

const MOTORWAY_WEST_EAST: LineData = {
  across: 'z',
  wanders: 0.02,
  spots: [
    [52.42, 9.1],
    [52.42, 9.7],
    [52.385, 9.93],
    [52.355, 10.12],
    [52.333, 10.24],
    [52.314, 10.44],
    [52.302, 10.56],
    [52.292, 10.74],
    [52.274, 10.89],
    [52.243, 11.0],
    [52.213, 11.1],
    [52.192, 11.26],
    [52.177, 11.46],
    [52.204, 11.62],
    [52.238, 11.73],
    [52.243, 12.1],
  ],
};

const MOTORWAY_NORTH_SOUTH: LineData = {
  across: 'x',
  wanders: 0.03,
  spots: [
    [52.6, 9.86],
    [52.395, 9.885],
    [52.29, 9.875],
    [52.16, 10.005],
    [52.09, 10.12],
    [52.01, 10.142],
    [51.945, 10.128],
    [51.89, 10.152],
    [51.785, 10.06],
    [51.72, 9.978],
    [51.62, 9.935],
    [51.53, 9.885],
    [51.45, 9.842],
    [51.385, 9.76],
    [51.3, 9.56],
    [51.1, 9.4],
  ],
};

const LINES: Partial<Record<MapId, readonly LineData[]>> = {
  harz: [INNER_BORDER, MOTORWAY_WEST_EAST, MOTORWAY_NORTH_SOUTH],
};

/** Metres on each side of a line in which its distance is known exactly. */
const REACH = 1000;
/** Samples of the map for each texel. */
const COARSE = 2;
/** The longest straight piece of a line (m). */
const PIECE = 1500;

export interface Point {
  x: number;
  z: number;
}

export interface Lines {
  /** The border, from north to south. */
  border: readonly Point[];
  /** Metres to the east of the border, at most `REACH`. */
  east(x: number, z: number): number;
  /** Nothing grows here: the strip along the border, or a motorway. */
  isOpen(x: number, z: number): boolean;
  data: Uint16Array;
  columns: number;
  rows: number;
  step: number;
}

/** The way through the given places, with bends between them. */
function bent(spec: MapSpec, line: LineData, salt: number): Point[] {
  const at = line.spots.map(([lat, lon]) => toWorld(spec, lat, lon));
  const out: Point[] = [at[0]!];
  at.slice(1).forEach((b, i) => {
    const a = at[i]!;
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    const pieces = Math.ceil(long / PIECE);
    for (let k = 1; k < pieces; k++) {
      const t = (k + 0.5 * (hash2(salt, i, k) - 0.5)) / pieces;
      const off = line.wanders * 2 * (hash2(salt + 1, i, k) - 0.5) * Math.min(long, 4 * PIECE);
      out.push({
        x: a.x + (b.x - a.x) * t - ((b.z - a.z) / long) * off,
        z: a.z + (b.z - a.z) * t + ((b.x - a.x) / long) * off,
      });
    }
    out.push(b);
  });
  return out;
}

/** Signed distance to a line in every texel: positive to the left of its way. */
function distances(points: readonly Point[], w: number, h: number, step: number): Float32Array {
  const out = new Float32Array(w * h).fill(Infinity);
  const x0 = (-(w - 1) / 2) * step;
  const z0 = (-(h - 1) / 2) * step;
  const range = (a: number, b: number, from: number, n: number): [number, number] => [
    Math.max(0, Math.floor((Math.min(a, b) - REACH - from) / step)),
    Math.min(n - 1, Math.ceil((Math.max(a, b) + REACH - from) / step)),
  ];
  points.slice(1).forEach((b, k) => {
    const a = points[k]!;
    const span = Math.hypot(b.x - a.x, b.z - a.z);
    const ux = (b.x - a.x) / span;
    const uz = (b.z - a.z) / span;
    const [i0, i1] = range(a.x, b.x, x0, w);
    const [j0, j1] = range(a.z, b.z, z0, h);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dx = x0 + i * step - a.x;
        const dz = z0 + j * step - a.z;
        const foot = Math.max(0, Math.min(span, dx * ux + dz * uz));
        const d = Math.hypot(dx - foot * ux, dz - foot * uz);
        if (d < Math.min(REACH, Math.abs(out[j * w + i]!)))
          out[j * w + i] = dx * uz - dz * ux < 0 ? -d : d;
      }
  });
  return out;
}

/** Gives every texel far from the line the side of the last one near it. */
function fill(d: Float32Array, w: number, h: number, across: 'x' | 'z'): void {
  const [n, m, along, next] = across === 'x' ? [w, h, 1, w] : [h, w, w, 1];
  for (let j = 0; j < m; j++) {
    let last = 0;
    for (let i = 0; i < n && last === 0; i++) {
      const v = d[j * next + i * along]!;
      if (Number.isFinite(v)) last = Math.sign(v);
    }
    for (let i = 0; i < n; i++) {
      const k = j * next + i * along;
      if (Number.isFinite(d[k]!)) last = Math.sign(d[k]!);
      else d[k] = last * REACH;
    }
  }
}

const known = new Map<MapId, Lines | null>();

/** The lines over a map, worked out once. */
export function linesOf(spec: MapSpec): Lines | null {
  let lines = known.get(spec.id);
  if (lines === undefined) known.set(spec.id, (lines = survey(spec)));
  return lines;
}

function survey(spec: MapSpec): Lines | null {
  const given = LINES[spec.id];
  if (!given) return null;
  const columns = Math.ceil(spec.columns / COARSE);
  const rows = Math.ceil(spec.rows / COARSE);
  const step = spec.spacing * COARSE;
  const ways = given.map((line, i) => bent(spec, line, 1961 + i * 10));
  const fields = ways.map((way, i) => {
    const d = distances(way, columns, rows, step);
    fill(d, columns, rows, given[i]!.across);
    return d;
  });
  const data = new Uint16Array(columns * rows * 4);
  fields.forEach((f, c) => {
    for (let k = 0; k < f.length; k++) data[k * 4 + c] = THREE.DataUtils.toHalfFloat(f[k]!);
  });
  const read = (f: Float32Array, x: number, z: number): number => {
    const u = THREE.MathUtils.clamp(x / step + (columns - 1) / 2, 0, columns - 1.001);
    const v = THREE.MathUtils.clamp(z / step + (rows - 1) / 2, 0, rows - 1.001);
    const k = Math.floor(v) * columns + Math.floor(u);
    const s = u % 1;
    const t = v % 1;
    return (
      (f[k]! * (1 - s) + f[k + 1]! * s) * (1 - t) +
      (f[k + columns]! * (1 - s) + f[k + columns + 1]! * s) * t
    );
  };
  const [border, ...roads] = fields;
  return {
    border: ways[0]!,
    east: (x, z) => read(border!, x, z),
    isOpen(x, z) {
      const d = read(border!, x, z);
      return (d > -14 && d < 118) || roads.some((r) => Math.abs(read(r, x, z)) < 34);
    },
    data,
    columns,
    rows,
    step,
  };
}

/** The distances for the shader: the border in red, two motorways in green and blue. */
export function linesTexture(lines: Lines): Record<string, THREE.IUniform> {
  const { data, columns, rows, step } = lines;
  const t = new THREE.DataTexture(data, columns, rows, THREE.RGBAFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return {
    uLines: { value: t },
    /** Texels for a metre in both directions. */
    uLinesScale: { value: new THREE.Vector2(1 / (columns * step), 1 / (rows * step)) },
  };
}
