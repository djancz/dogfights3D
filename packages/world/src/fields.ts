import { clamp, degToRad, smoothstep } from '@df3d/shared';
import { onField, type Field, type Owner, type Surface } from './ground.ts';
import { COVER, toWorld, type MapSpec } from './map-spec.ts';

export interface FieldSpec {
  name: string;
  side: Owner;
  latitude: number;
  longitude: number;
  headingDeg: number;
  length: number;
  width: number;
  surface?: Surface;
}

/** Ground crews levelled this far around a strip; from here to there it fades into the land. */
const LEVEL = 65;
const FADE = 320;

/** Visits every sample of the map within `margin` of a strip. */
function around(
  m: MapSpec,
  f: Field,
  margin: number,
  visit: (k: number, along: number, across: number) => void,
): void {
  const reach = Math.hypot(f.length, f.width) / 2 + margin;
  const u = (x: number): number => (x + ((m.columns - 1) * m.spacing) / 2) / m.spacing;
  const v = (z: number): number => (z + ((m.rows - 1) * m.spacing) / 2) / m.spacing;
  const range = (at: number, n: number): [number, number] => [
    clamp(Math.floor(at - reach / m.spacing), 0, n - 1),
    clamp(Math.ceil(at + reach / m.spacing), 0, n - 1),
  ];
  const [i0, i1] = range(u(f.x), m.columns);
  const [j0, j1] = range(v(f.z), m.rows);
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const p = onField(
        f,
        (i - (m.columns - 1) / 2) * m.spacing,
        (j - (m.rows - 1) / 2) * m.spacing,
      );
      if (Math.abs(p.along) < f.length / 2 + margin && Math.abs(p.across) < f.width / 2 + margin)
        visit(j * m.columns + i, p.along, p.across);
    }
}

/**
 * Lays the airfields into the land: each strip becomes the plane that fits the ground best, and
 * the ground around it leads up to it. Changes `heights` and `cover`, so that the simulation and
 * the picture agree.
 */
export function layFields(
  m: MapSpec,
  specs: readonly FieldSpec[],
  heights: Float32Array,
  cover: Uint8Array,
): Field[] {
  return specs.map((s) => {
    const at = toWorld(m, s.latitude, s.longitude);
    const f: Field = {
      name: s.name,
      side: s.side,
      surface: s.surface ?? 'grass',
      ...at,
      y: 0,
      heading: degToRad(s.headingDeg),
      length: s.length,
      width: s.width,
      along: 0,
      across: 0,
    };
    // Least squares; the samples lie evenly around the middle, so the three sums separate.
    let n = 0;
    const sum = { h: 0, a: 0, b: 0, ah: 0, bh: 0, aa: 0, bb: 0 };
    around(m, f, LEVEL, (k, a, b) => {
      const h = heights[k]!;
      n++;
      sum.h += h;
      sum.a += a;
      sum.b += b;
      sum.ah += a * h;
      sum.bh += b * h;
      sum.aa += a * a;
      sum.bb += b * b;
    });
    const mean = sum.h / n;
    f.along = (sum.ah - sum.a * mean) / (sum.aa - sum.a ** 2 / n);
    f.across = (sum.bh - sum.b * mean) / (sum.bb - sum.b ** 2 / n);
    f.y = mean - (f.along * sum.a + f.across * sum.b) / n;
    around(m, f, FADE, (k, a, b) => {
      const out = Math.max(Math.abs(a) - f.length / 2, Math.abs(b) - f.width / 2, 0);
      const level = f.y + a * f.along + b * f.across;
      const t = smoothstep(LEVEL, FADE, out);
      heights[k] = level + (heights[k]! - level) * t;
      if (out < LEVEL * 1.7) cover[k] = COVER.grass;
    });
    return f;
  });
}
