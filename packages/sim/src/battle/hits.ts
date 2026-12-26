import type { AircraftSpec, HullPart, Module, TailSpec } from '@df3d/aircraft';
import { clamp, degToRad, type Vec3 } from '@df3d/shared';
import { chordAt, decksOf, swept, WING_BREAK, type Health } from '../flight/index.ts';

/** Where a bullet struck an aircraft. */
export interface Hit {
  /** Share of the step at which it struck. */
  t: number;
  module: Module | 'leftWing' | 'rightWing' | 'tailplane' | 'fin';
  index: number;
  /** Place in body axes. */
  at: Vec3;
}

/** Radius of a sphere around the whole aircraft. */
export const reach = (spec: AircraftSpec): number => Math.max(spec.wing.span, spec.length) * 0.56;

/** First point where the segment a→b enters a capsule, as a share of the segment, or −1. */
function capsule(a: Vec3, b: Vec3, p: HullPart): number {
  const [cx, cy, cz] = p.a;
  const dx = p.b[0] - cx;
  const dy = p.b[1] - cy;
  const dz = p.b[2] - cz;
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const uz = b.z - a.z;
  const wx = a.x - cx;
  const wy = a.y - cy;
  const wz = a.z - cz;
  const uu = ux * ux + uy * uy + uz * uz;
  const dd = dx * dx + dy * dy + dz * dz;
  const ud = ux * dx + uy * dy + uz * dz;
  const uw = ux * wx + uy * wy + uz * wz;
  const dw = dx * wx + dy * wy + dz * wz;
  // Closest points of the two segments; alternate twice between the clamped solutions.
  const det = uu * dd - ud * ud;
  let s = det > 1e-9 ? clamp((ud * dw - dd * uw) / det, 0, 1) : 0;
  let t = dd > 1e-9 ? clamp((ud * s + dw) / dd, 0, 1) : 0;
  s = uu > 1e-9 ? clamp((ud * t - uw) / uu, 0, 1) : 0;
  t = dd > 1e-9 ? clamp((ud * s + dw) / dd, 0, 1) : 0;
  const ex = wx + ux * s - dx * t;
  const ey = wy + uy * s - dy * t;
  const ez = wz + uz * s - dz * t;
  const gap = p.r * p.r - (ex * ex + ey * ey + ez * ez);
  if (gap < 0) return -1;
  // Step back from the closest point to the surface.
  return clamp(s - Math.sqrt(gap / Math.max(uu, 1e-9)), 0, 1);
}

/** Share of the segment spent where a linear value stays within ±half; null when never. */
function band(from: number, to: number, half: number): [number, number] | null {
  const d = to - from;
  if (Math.abs(d) < 1e-9) return Math.abs(from) <= half ? [0, 1] : null;
  const t0 = (-half - from) / d;
  const t1 = (half - from) / d;
  const lo = Math.max(0, Math.min(t0, t1));
  const hi = Math.min(1, Math.max(t0, t1));
  return lo <= hi ? [lo, hi] : null;
}

/** Thin surface: the segment has to pass through its sheet inside of the plan form. */
function sheet(
  a: Vec3,
  b: Vec3,
  height: (p: Vec3) => number,
  half: number,
  inside: (p: Vec3) => boolean,
): number {
  const range = band(height(a), height(b), half);
  if (!range) return -1;
  const at = (t: number): Vec3 => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  });
  for (let i = 0; i <= 4; i++) {
    const t = range[0] + ((range[1] - range[0]) * i) / 4;
    if (inside(at(t))) return t;
  }
  return -1;
}

/** Highest place of the hull at this distance along it. */
const topOf = (spec: AircraftSpec, z: number): number =>
  Math.max(
    0,
    ...spec.hull
      .filter((p) => p.module === 'body' && p.a[2] <= z && p.b[2] >= z)
      .map((p) => Math.max(p.a[1], p.b[1]) + p.r),
  );

const tailHalf = (s: TailSpec): number => s.area / s.span / 2;

/**
 * Finds what a bullet flying from a to b (body axes) strikes; `depth` is how many metres it
 * gets behind the skin.
 */
export function strike(
  spec: AircraftSpec,
  health: Health,
  a: Vec3,
  b: Vec3,
  depth = 1.2,
): Hit | null {
  let best = 2;
  let module: Hit['module'] = 'body';
  let index = 0;
  const consider = (t: number, m: Hit['module'], i = 0): void => {
    if (t >= 0 && t < best) {
      best = t;
      module = m;
      index = i;
    }
  };

  const decks = decksOf(spec);
  for (const w of decks) {
    // The root lies inside the hull, unless the wing stands above it.
    const root = decks.length > 1 && w.rootY > topOf(spec, w.quarterZ) ? 0 : 0.3;
    const slope = Math.tan(degToRad(w.dihedralDeg));
    const span = w.span / 2;
    const thick = (0.8 * spec.wing.thickness.root * w.area) / w.span / 2 + 0.02;
    for (const side of [1, -1] as const) {
      const name = side > 0 ? 'rightWing' : 'leftWing';
      const outer = health[name] > 0 ? span : (spec.wing.span / 2) * WING_BREAK;
      consider(
        sheet(
          a,
          b,
          (p) => p.y - w.rootY - Math.abs(p.x) * slope,
          thick,
          (p) => {
            const x = p.x * side;
            if (x < root || x > outer) return false;
            const chord = chordAt(spec, x / span, w);
            const back = p.z - w.quarterZ - swept(spec, x);
            // Over the pilot the trailing edge is cut away.
            return back > -0.25 * chord && back < (x < 0.3 ? 0.4 : 0.75) * chord;
          },
        ),
        name,
      );
    }
  }
  const h = spec.tailplane;
  if (health.tailplane > 0)
    consider(
      sheet(
        a,
        b,
        (p) => p.y - h.up,
        0.07,
        (p) => Math.abs(p.x) < h.span / 2 && Math.abs(p.z - h.back) < tailHalf(h) + 0.1,
      ),
      'tailplane',
    );
  const f = spec.fin;
  if (health.fin > 0)
    for (const x of f.apart ? [-f.apart, f.apart] : [0])
      consider(
        sheet(
          a,
          b,
          (p) => p.x - x,
          0.07,
          (p) => p.y > 0 && p.y < f.up + f.span / 2 && Math.abs(p.z - f.back) < tailHalf(f) + 0.1,
        ),
        'fin',
      );
  for (const p of spec.hull) if (p.module === 'body') consider(capsule(a, b, p), 'body');

  // Behind the skin the bullet goes on for a while and may find something that matters.
  const long = Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2 + (b.z - a.z) ** 2);
  const k = best <= 1 ? best + depth / Math.max(long, 1e-6) : 1;
  const end = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
  let inner = Infinity;
  for (const p of spec.hull) {
    if (p.module === 'body') continue;
    const t = capsule(a, end, p);
    if (t < 0 || t >= inner) continue;
    inner = t;
    module = p.module;
    index = p.index ?? 0;
  }
  if (inner <= 1) best = Math.min(best, inner * k);
  if (best > 1) return null;
  return {
    t: best,
    module,
    index,
    at: {
      x: a.x + (b.x - a.x) * best,
      y: a.y + (b.y - a.y) * best,
      z: a.z + (b.z - a.z) * best,
    },
  };
}
