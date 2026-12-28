import { createRng, distance, vec } from '@df3d/shared';
import { World, type BattleEvent, type Entry } from '@df3d/sim';
import { expect, describe, it } from 'vitest';
import { loadLand } from './land.ts';

const land = await loadLand('dover');
const somme = await loadLand('somme');
const own = (side: string, on = land) => on.fields.filter((f) => f.side === side);

function until(world: World, seconds: number, done: () => boolean): BattleEvent[] {
  const events: BattleEvent[] = [];
  while (world.time < seconds && !done()) {
    world.step();
    events.push(...world.drainEvents());
  }
  return events;
}

describe('bots', () => {
  it.each([
    ['spitfire1a', 'allies'],
    ['bf109e4', 'axis'],
    ['he111h3', 'axis'],
    ['mustang3', 'allies'],
    ['bf109g6', 'axis'],
    ['hurricane1', 'allies'],
    ['ju87b2', 'axis'],
    ['fw190a8', 'axis'],
  ] as const)('take the %s off in a group and bring it home', (type, side) => {
    const field = own(side)[0]!.name;
    const entries = Array.from({ length: 4 }, (_, slot): Entry => ({
      side,
      type,
      pilot: 'bot',
      position: vec(),
      heading: 0,
      speed: 0,
      parked: { field, slot },
      ...(slot > 0 ? { leader: 0 } : {}),
      route: [vec(0, 1200, 0)],
    }));
    const world = new World({ seed: 4, ground: land, entries });
    until(world, 180, () => false);
    expect(world.planes.every((p) => p.status === 'flying' && !p.grounded)).toBe(true);
    // The others close up on their leader.
    const at = world.planes.map((p) => p.flight.position);
    for (const p of at) expect(distance(p, at[0]!)).toBeLessThan(260);
    for (const p of world.planes) p.mind!.mode = 'home';
    until(world, 800, () => world.planes.every((p) => p.status !== 'flying'));
    expect(world.planes.map((p) => [p.status, p.lost])).toEqual(
      Array.from({ length: 4 }, () => ['down', false]),
    );
  });

  it.each([
    ['camel', 'allies'],
    ['se5a', 'allies'],
    ['dr1', 'axis'],
    ['albatros5a', 'axis'],
    ['spad13', 'allies'],
    ['fokker7', 'axis'],
  ] as const)('land the %s without flaps and brakes', (type, side) => {
    for (const seed of [1, 2, 3]) {
      const rng = createRng(seed);
      const f = own(side, somme)[seed % 2]!;
      const x = f.x + rng.range(-4000, 4000);
      const z = f.z + rng.range(-4000, 4000);
      const world = new World({
        seed,
        ground: somme,
        entries: [
          {
            side,
            type,
            pilot: 'bot',
            position: vec(x, somme.height(x, z) + 900, z),
            heading: rng.range(-3, 3),
            speed: 45,
          },
        ],
      });
      const p = world.planes[0]!;
      p.mind!.mode = 'home';
      until(world, 700, () => p.status !== 'flying');
      expect([seed, p.status, p.lost]).toEqual([seed, 'down', false]);
    }
  });

  it('land the Me 262 on grass, although its engines answer slowly', () => {
    for (const seed of [1, 2, 3, 4]) {
      const rng = createRng(seed);
      const f = own('axis')[seed % 2]!;
      const x = f.x + rng.range(-9000, 9000);
      const z = f.z + rng.range(-9000, 9000);
      const position = vec(x, land.height(x, z) + 1200, z);
      const entry: Entry = {
        ...{ side: 'axis', type: 'me262', pilot: 'bot', position },
        ...{ heading: rng.range(-3, 3), speed: 130 },
      };
      const world = new World({ seed, ground: land, entries: [entry] });
      const p = world.planes[0]!;
      p.mind!.mode = 'home';
      until(world, 700, () => p.status !== 'flying');
      expect([seed, p.status, p.lost]).toEqual([seed, 'down', false]);
    }
  });

  it('find home from anywhere', () => {
    for (const seed of [1, 2, 3, 4]) {
      const rng = createRng(seed);
      const f = own('allies')[seed % 2]!;
      const at = (): Entry => ({
        side: 'allies',
        type: 'spitfire1a',
        pilot: 'bot',
        position: vec(
          Math.max(-36_000, f.x + rng.range(-9000, 9000)),
          rng.range(500, 3000),
          f.z + rng.range(-9000, 9000),
        ),
        heading: rng.range(-3, 3),
        speed: 110,
      });
      const world = new World({ seed, ground: land, entries: [at(), at()] });
      for (const p of world.planes) p.mind!.mode = 'home';
      until(world, 800, () => world.planes.every((p) => p.status !== 'flying'));
      expect(world.planes.every((p) => p.status === 'down' && !p.lost)).toBe(true);
    }
  });
});
