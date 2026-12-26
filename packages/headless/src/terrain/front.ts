import { fractal2 } from '@df3d/shared';
import { COVER, toWorld, type MapSpec, type Spot } from '@df3d/world';

type Point = readonly [number, number];

/** Distance (m) from a point to a line of points. */
export function distanceTo(line: readonly Point[], x: number, z: number): number {
  let least = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1]!;
    const [bx, bz] = line[i]!;
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    least = Math.min(least, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return least;
}

/** Whether a point lies inside of an outline. */
export function inside(outline: readonly Point[], x: number, z: number): boolean {
  let odd = false;
  outline.forEach(([ax, az], i) => {
    const [bx, bz] = outline[(i + 1) % outline.length]!;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  });
  return odd;
}

/** The Canal du Nord was an unfinished ditch in 1918: its water between these places is of today. */
const DUG_LATER: readonly Spot[] = [
  [49.955, 2.945],
  [49.985, 2.985],
  [50.02, 3.02],
  [50.06, 3.04],
  [50.12, 3.05],
  [50.24, 3.06],
];
/** Metres to each side of the canal. */
const CANAL = 260;

/** Shells hardly reached farther than this (m) past the edge of the old battlefield. */
const EDGE = 700;

/**
 * Takes the land between two armies back to the war. Along the front and on the battlefield of
 * earlier years the ground is torn up, with patches of grass in between; the woods there are dead and
 * the villages gone. The patches come from noise, not from a map of the time.
 */
export function layWaste(spec: MapSpec, heights: Float32Array, classes: Uint8Array): void {
  const { columns, rows, spacing } = spec;
  const place = ([latitude, longitude]: Spot): Point => {
    const { x, z } = toWorld(spec, latitude, longitude);
    return [x, z];
  };
  const line = spec.front!.line.map(place);
  const { torn } = spec.front!;
  const old = (spec.wasteland ?? []).map(place);
  const ring = [...old, ...old.slice(0, 1)];
  const canal = DUG_LATER.map(place);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const k = j * columns + i;
      const x = (i - (columns - 1) / 2) * spacing;
      const z = (j - (rows - 1) / 2) * spacing;
      const c = classes[k]!;
      if (c === COVER.water) {
        if (distanceTo(canal, x, z) < CANAL) {
          classes[k] = COVER.grass;
          heights[k] = Math.max(heights[k]!, 0.75);
        }
        continue;
      }
      if (c === COVER.marsh) continue;
      const patch = fractal2(1918, i / 9, j / 9, 3);
      const away = distanceTo(line, x, z);
      const front = 1 - away / (torn * (1 + 0.5 * patch));
      // Seldom as thick as along the front, thinner towards its edge.
      const within = old.length > 0 && inside(old, x, z);
      const deep = within ? Math.min(1, distanceTo(ring, x, z) / EDGE) : 0;
      if (front > 0 && front + 0.8 * patch > 0.1) classes[k] = COVER.waste;
      else if (deep > 0 && (c === COVER.trees || c === COVER.town || patch < 0.25 * deep))
        classes[k] = COVER.waste;
      // Behind the lines hardly anybody ploughed.
      else if (within || (away < 5 * torn && c === COVER.crops && patch < 0.1))
        classes[k] = COVER.grass;
    }
}
