import { createRng, distance, vec } from '@df3d/shared';
import { World, type Entry } from '@df3d/sim';
import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { describe, expect, it } from 'vitest';
import { loadLand } from './land.ts';

const land = await loadLand('harz');
const JETS = ['f16a', 'mig29', 'su27', 'f35a', 'f15c', 'mig21bis', 'jas39c', 'su57'] as const;

function until(world: World, seconds: number, done: () => boolean): void {
  while (world.time < seconds && !done()) {
    world.step();
    if (world.tick % 120 === 0) world.drainEvents();
  }
}

const fieldsOf = (type: AircraftId) => land.fields.filter((f) => f.side === AIRCRAFT[type].side);

// They share one thread, so each of them also waits for the others.
describe.concurrent.each(JETS)('bots in the %s', { timeout: 400_000 }, (type) => {
  const { side } = AIRCRAFT[type];

  it('take off in pairs, keep together and come home', () => {
    const field = fieldsOf(type)[0]!;
    const entries = Array.from({ length: 4 }, (_, slot): Entry => ({
      side,
      type,
      pilot: 'bot',
      position: vec(),
      heading: 0,
      speed: 0,
      parked: { field: field.name, slot },
      ...(slot > 0 ? { leader: 0 } : {}),
      route: [vec(20_000, 3000, -20_000)],
    }));
    const world = new World({ seed: 4, ground: land, entries });
    until(world, 100, () => false);
    expect(world.planes.map((p) => [p.status, p.grounded])).toEqual(
      entries.map(() => ['flying', false]),
    );
    const at = world.planes.map((p) => p.flight.position);
    for (const p of at) expect(distance(p, at[0]!)).toBeLessThan(700);
    for (const p of world.planes) p.mind!.mode = 'home';
    until(world, 900, () => world.planes.every((p) => p.status !== 'flying'));
    expect(world.planes.map((p) => [p.status, p.lost])).toEqual(entries.map(() => ['down', false]));
  });

  it('find a runway from any direction', () => {
    for (const seed of [1, 2, 3]) {
      const rng = createRng(seed);
      const f = fieldsOf(type)[seed % 2]!;
      const x = f.x + rng.range(-20_000, 20_000);
      const z = f.z + rng.range(-20_000, 20_000);
      const position = vec(x, land.height(x, z) + 1200, z);
      const entry: Entry = {
        ...{ side, type, pilot: 'bot', position },
        ...{ heading: rng.range(-3, 3), speed: 220 },
      };
      const world = new World({ seed, ground: land, entries: [entry] });
      const p = world.planes[0]!;
      p.mind!.mode = 'home';
      until(world, 900, () => p.status !== 'flying');
      expect([seed, p.status, p.lost]).toEqual([seed, 'down', false]);
    }
  });
});
