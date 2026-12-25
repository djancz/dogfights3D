import { AIRCRAFT, AIRCRAFT_IDS } from '@df3d/aircraft';
import { vec } from '@df3d/shared';
import { describe, expect, it } from 'vitest';
import { intact, swept } from '../flight/index.ts';
import { reach, strike } from './hits.ts';

describe.each(AIRCRAFT_IDS)('bullets against the %s', (id) => {
  const spec = AIRCRAFT[id];
  const health = intact(spec.engine.mounts.length);
  const shoot = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) =>
    strike(spec, health, vec(ax, ay, az), vec(bx, by, bz))?.module ?? null;

  it('finds the pilot from above, the wings from below and the engine from the side', () => {
    const pilot = spec.hull.find((p) => p.module === 'pilot')!;
    const [px, , pz] = pilot.a;
    expect(shoot(px, 4, pz, px, -4, pz)).toBe('pilot');
    const half = spec.wing.span / 2;
    const x = half * 0.7;
    const z = spec.wing.quarterZ + swept(spec, x);
    expect(shoot(x, -4, z, x, 4, z)).toBe('rightWing');
    expect(shoot(-x, 4, z, -x, -4, z)).toBe('leftWing');
    const e = spec.hull.find((p) => p.module === 'engine')!;
    const out = half + 3;
    expect(shoot(-out, e.a[1] + 0.1, e.a[2] + 0.2, out, e.a[1] + 0.1, e.a[2] + 0.2)).toBe('engine');
  });

  it('misses beside, above and beyond the tips', () => {
    const r = reach(spec);
    expect(shoot(-r, 3.5, 0, r, 3.5, 0)).toBeNull();
    expect(shoot(0, -4, spec.length, 0, 4, spec.length)).toBeNull();
    const x = spec.wing.span / 2 + 0.3;
    expect(shoot(x, -3, 0, x, 3, 0)).toBeNull();
  });

  it('does not depend on how the path is cut into steps', () => {
    const p = spec.hull.find((q) => q.module === 'engine')!.a;
    const steps = 10;
    let found = 0;
    for (let i = 0; i < steps; i++) {
      const y = (k: number): number => 5 - (10 * k) / steps;
      if (strike(spec, health, vec(p[0], y(i), p[2]), vec(p[0], y(i + 1), p[2]))) found++;
    }
    expect(found).toBeGreaterThan(0);
  });
});

it('a shot from the side meets one of two fins, however long the step of the bullet is', () => {
  for (const id of AIRCRAFT_IDS.filter((a) => AIRCRAFT[a].fin.apart)) {
    const spec = AIRCRAFT[id];
    const { up, back } = spec.fin;
    for (let start = -9; start < -spec.fin.apart!; start += 0.5) {
      const hit = strike(spec, intact(2), vec(start, up, back), vec(start + 13, up, back), 0);
      expect([id, start, hit?.module]).toEqual([id, start, 'fin']);
    }
  }
});
