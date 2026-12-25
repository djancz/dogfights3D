import { MAPS, toWorld } from '@df3d/world';
import { describe, expect, it } from 'vitest';
import { linesOf } from './lines.ts';

describe('the border between the two German states', () => {
  const spec = MAPS.harz;
  const lines = linesOf(spec)!;
  const east = (name: string): number => {
    const p = [...spec.places, ...spec.fields].find((q) => q.name === name)!;
    const { x, z } = toWorld(spec, p.latitude, p.longitude);
    return lines.east(x, z);
  };

  it('has every town and airfield on its right side', () => {
    for (const name of ['Braunschweig', 'Göttingen', 'Goslar', 'Helmstedt'])
      expect(east(name), name).toBeLessThan(-200);
    for (const name of ['Magdeburg', 'Halberstadt', 'Brocken'])
      expect(east(name), name).toBeGreaterThan(200);
    for (const f of spec.fields)
      expect(Math.sign(east(f.name)), f.name).toBe(f.side === 'axis' ? 1 : -1);
  });

  it('crosses the map from north to south without a gap', () => {
    const half = ((spec.rows - 1) * spec.spacing) / 2;
    const wide = ((spec.columns - 1) * spec.spacing) / 2;
    for (let z = -half; z <= half; z += 500) {
      expect(lines.east(-wide, z)).toBeLessThan(-900);
      expect(lines.east(wide, z)).toBeGreaterThan(900);
    }
  });

  it('is measured well enough for a fence that stands apart from the picture on the ground', () => {
    for (const [i, b] of lines.border.slice(1).entries()) {
      const a = lines.border[i]!;
      const x = (a.x + b.x) / 2;
      const z = (a.z + b.z) / 2;
      if (Math.hypot(b.x - a.x, b.z - a.z) < 700 || Math.abs(z) > 60_000) continue;
      expect(Math.abs(lines.east(x, z))).toBeLessThan(1);
    }
  });

  it('is there on no other map', () => {
    for (const id of ['dover', 'guadalcanal', 'somme'] as const)
      expect(linesOf(MAPS[id])).toBeNull();
  });
});
