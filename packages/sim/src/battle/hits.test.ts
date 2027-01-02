import { AIRCRAFT, AIRCRAFT_IDS, type AircraftId } from '@df3d/aircraft';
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
    // Outside of all engines.
    const x = half * 0.77;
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

describe('wings above the hull', () => {
  const module = (id: AircraftId, x: number, z: number) => {
    const spec = AIRCRAFT[id];
    const top = spec.wing.decks!.at(-1)!;
    const y = top.rootY + Math.abs(x) * Math.tan((top.dihedralDeg * Math.PI) / 180);
    const at = top.quarterZ + z;
    return strike(spec, intact(1), vec(x, y + 0.4, at), vec(x, y - 0.12, at), 0)?.module ?? null;
  };

  it.each(['camel', 'se5a', 'dr1', 'albatros5a', 're8', 'dfw5'] as const)(
    'the %s can be hit in the middle of the upper one',
    (id) => {
      // The radiator of the Albatros lies in there.
      expect(module(id, 0.1, 0.1)).toMatch(/rightWing|radiator/);
      expect(module(id, -0.1, 0.1)).toMatch(/leftWing|radiator/);
      expect(module(id, 1.1, 0.1)).toBe('rightWing');
    },
  );

  it('are cut away over the pilot', () => {
    const { wing } = AIRCRAFT.dr1;
    const chord = wing.decks!.at(-1)!.area / wing.decks!.at(-1)!.span;
    expect(module('dr1', 0.1, 0.6 * chord)).toBeNull();
    expect(module('dr1', 0.5, 0.6 * chord)).toBe('rightWing');
  });
});
