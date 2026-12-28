import { AIRCRAFT } from '@df3d/aircraft';
import { vec } from '@df3d/shared';
import { impactPoint, World } from '@df3d/sim';
import { LEVEL_GROUND } from '@df3d/world';
import { expect, it } from 'vitest';
import { bombRun } from './bomb-run.ts';
import type { GroundMark } from './targets.ts';

const target = (x: number, z: number): GroundMark =>
  ({ at: vec(x, 0, z), distance: 0, wanted: false }) as unknown as GroundMark;

const flying = (type: 'b52g' | 'mustang3') =>
  new World({
    seed: 1,
    ground: LEVEL_GROUND,
    entries: [
      {
        side: AIRCRAFT[type].side,
        type,
        pilot: 'player',
        position: vec(0, 7000, 0),
        heading: 0,
        speed: 200,
        bombs: true,
      },
    ],
  }).planes[0]!;

it('counts the seconds to the release and tells the side on which the bombs would miss', () => {
  const p = flying('b52g');
  const impact = impactPoint(p, LEVEL_GROUND)!.at;
  // They fall about as far ahead as the bomber flies in the time of their fall.
  expect(-impact.z).toBeGreaterThan(5500);
  expect(-impact.z).toBeLessThan(8000);
  const run = bombRun(p, impact, [target(150, impact.z - 4000), target(9000, impact.z - 200)])!;
  expect(run.seconds).toBeCloseTo(20, 0);
  // The target lies to the right, so the bombs would fall to the left of it.
  expect(run.aside).toBeCloseTo(-150, 0);
});

it('gives up a target that has been passed, and leaves fighters alone', () => {
  const p = flying('b52g');
  const impact = impactPoint(p, LEVEL_GROUND)!.at;
  expect(bombRun(p, impact, [target(0, impact.z + 2000)])).toBeNull();
  const fighter = flying('mustang3');
  expect(bombRun(fighter, vec(0, 0, -5000), [target(0, -6000)])).toBeNull();
});
