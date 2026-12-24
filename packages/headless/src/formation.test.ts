import { vec } from '@df3d/shared';
import { World } from '@df3d/sim';
import { LEVEL_GROUND } from '@df3d/world';
import { expect, it } from 'vitest';

it('a formation whose leader is lost goes on, and leaves the battlefield together', () => {
  const world = new World({
    seed: 4,
    ground: { ...LEVEL_GROUND, halfWidth: 40_000, halfDepth: 40_000 },
    entries: [0, 1, 2, 3].map((i) => ({
      side: 'axis',
      type: 'he111h3',
      pilot: 'bot',
      position: vec(i * 50, 2500, i * 40),
      heading: 0,
      speed: 88,
      leaves: true,
      route: [vec(0, 2500, -3000), vec(4000, 2500, -7000)],
      ...(i > 0 ? { leader: 0 } : {}),
    })),
  });
  const left: number[] = [];
  while (world.time < 160 && left.length < 3) {
    if (world.tick === 1200) world.planes[0]!.flight.health.leftWing = 0;
    world.step();
    for (const e of world.drainEvents()) if (e.kind === 'left') left.push(world.time);
  }
  expect(world.planes.map((p) => p.lost)).toEqual([true, false, false, false]);
  expect(left).toHaveLength(3);
  expect(left[2]! - left[0]!).toBeLessThan(0.1);
});
