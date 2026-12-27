import { AIRCRAFT } from '@df3d/aircraft';
import { fromHeading, rotate, vec } from '@df3d/shared';
import { World, type Plane } from '@df3d/sim';
import { indicatedToTrue, LEVEL_GROUND } from '@df3d/world';
import { expect, it } from 'vitest';

it('a beginner in a Zero ends a dive after a Wildcat before the air breaks his tail', () => {
  const dive = (p: Plane, side: number): void => {
    const speed = indicatedToTrue(AIRCRAFT.a6m2.limits.neverExceed * 0.72, 5000);
    fromHeading(p.flight.attitude, 0, -0.6);
    rotate(p.flight.velocity, p.flight.attitude, vec(0, 0, -speed));
    p.flight.position.x = side;
  };
  for (let seed = 1; seed <= 12; seed++) {
    const at = { heading: 0, speed: 150, pilot: 'bot' } as const;
    const world = new World({
      seed,
      ground: LEVEL_GROUND,
      entries: [
        { ...at, side: 'axis', type: 'a6m2', skill: 0.2, position: vec(0, 5000, 0) },
        { ...at, side: 'allies', type: 'f4f4', skill: 0.4, position: vec(150, 5150, 350) },
      ],
    });
    const [zero, wildcat] = world.planes;
    dive(zero!, 0);
    dive(wildcat!, 150);
    while (world.time < 40) world.step();
    const { damage, flight } = zero!;
    if (Object.keys(damage.by).length === 0) expect(flight.health.tailplane, `${seed}`).toBe(1);
  }
});
