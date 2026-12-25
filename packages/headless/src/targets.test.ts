import { TARGETS } from '@df3d/aircraft';
import { airfield, balloons, convoy, defences, radarStation, theatre } from '@df3d/campaign';
import { vec } from '@df3d/shared';
import { World, type BattleEvent, type Entry, type Placement } from '@df3d/sim';
import { COVER, LEVEL_GROUND, type Ground } from '@df3d/world';
import { describe, expect, it } from 'vitest';
import { loadLand } from './land.ts';

const PLAIN: Ground = { ...LEVEL_GROUND, halfWidth: 40_000, halfDepth: 40_000 };
const SEA: Ground = { ...PLAIN, isWater: () => true };

function battle(
  entries: Entry[],
  things: Placement[],
  seconds: number,
  ground = PLAIN,
  seed = 3,
): { world: World; events: BattleEvent[] } {
  const world = new World({ seed, ground, entries, things });
  const events: BattleEvent[] = [];
  while (world.time < seconds) {
    world.step();
    events.push(...world.drainEvents());
  }
  return { world, events };
}

const raider = (i: number, over: Partial<Entry> = {}): Entry => ({
  side: 'axis',
  type: 'bf109e4',
  pilot: 'bot',
  skill: 0.7,
  position: vec(i * 150, 2600 + i * 20, 9000 + i * 120),
  heading: 0,
  speed: 120,
  bombs: true,
  ...over,
});

const thing = (kind: Placement['kind'], x: number, z: number, more = {}): Placement => ({
  kind,
  side: 'allies',
  group: 'target',
  position: vec(x, 0, z),
  heading: 0,
  ...more,
});

describe('bombs', () => {
  it('of diving fighters destroy huts, and nobody flies into the ground', () => {
    const orders = { group: 'target', how: 'dive', runs: 0 } as const;
    const huts = [0, 60, 120].map((x) => thing('radarHut', x, 0));
    let gone = 0;
    for (const seed of [1, 2, 3]) {
      const { world } = battle(
        [0, 1, 2, 3].map((i) => raider(i, { orders })),
        huts,
        85,
        PLAIN,
        seed,
      );
      gone += world.things.filter((t) => t.status === 'destroyed').length;
      expect(world.planes.every((p) => p.bombs === 0 && !p.lost)).toBe(true);
    }
    expect(gone).toBeGreaterThanOrEqual(7);
  });

  it('of a level formation fall among the ships', () => {
    const ships = [0, 1, 2, 3, 4, 5].map((i) =>
      thing('steamer', (i % 2) * 520 - 260, (i >> 1) * 560, { speed: 4.6 }),
    );
    const { world, events } = battle(
      [0, 1, 2, 3, 4, 5].map((i) =>
        raider(i, {
          type: 'he111h3',
          position: vec(
            1500 + (i % 2 ? 50 : -50) * Math.ceil(i / 2),
            3000 + i * 5,
            11_000 + i * 20,
          ),
          speed: 88,
          route: [vec(0, 3000, -20_000)],
          orders: { group: 'target', how: 'level' },
          ...(i > 0 ? { leader: 0 } : {}),
        }),
      ),
      ships,
      210,
      SEA,
    );
    const blasts = events.filter((e) => e.kind === 'blast' && e.cause === 'bomb');
    expect(blasts).toHaveLength(96);
    const near = blasts.filter(
      (e) =>
        e.kind === 'blast' &&
        world.things.some((t) => Math.hypot(t.position.x - e.at.x, t.position.z - e.at.z) < 400),
    );
    expect(near.length).toBeGreaterThan(40);
  });

  it('dropped low wait until the aircraft is away', () => {
    const { world, events } = battle(
      [raider(0, { pilot: 'player', position: vec(0, 60, 0), speed: 120 })],
      [],
      0.1,
    );
    const p = world.planes[0]!;
    Object.assign(p.command, { aim: vec(0, 0.05, -1), dropBomb: true });
    const later: BattleEvent[] = [...events];
    while (world.time < 9) {
      world.step();
      later.push(...world.drainEvents());
    }
    expect(later.map((e) => e.kind)).toEqual(expect.arrayContaining(['bomb', 'blast']));
    expect(p.lost).toBe(false);
    expect(p.damage.body).toBeLessThan(2);
    expect(p.flight.burden.mass).toBe(0);
  });
});

describe('guns', () => {
  it('of fighters destroy parked aircraft in a few runs', () => {
    const { world } = battle(
      [0, 1].map((i) =>
        raider(i, {
          position: vec(i * 200, 900, 6000 + i * 200),
          bombs: false,
          orders: { group: 'target', how: 'strafe', runs: 4 },
        }),
      ),
      [0, 1, 2, 3].map((i) => thing('parkedPlane', i * 35, (i % 2) * 40)),
      150,
    );
    expect(world.things.filter((t) => t.status === 'destroyed').length).toBeGreaterThanOrEqual(3);
    expect(world.planes.reduce((n, p) => n + p.destroyed, 0)).toBeGreaterThanOrEqual(3);
    expect(world.planes.every((p) => !p.lost)).toBe(true);
  });

  it('on the ground wear down whoever stays low over them, and rarely hit high up', () => {
    const visitors = (y: number): Entry[] =>
      [0, 1, 2, 3].map((i) =>
        raider(i, {
          bombs: false,
          position: vec(i * 120 - 180, y, 5000),
          route: [vec(i * 120 - 180, y, -30_000)],
        }),
      );
    const site = (kind: Placement['kind']): Placement[] =>
      [0, 1, 2, 3, 4, 5].map((i) => thing(kind, (i % 3) * 120 - 120, (i >> 1) * 130));
    const hurt = (w: World): number =>
      w.planes.filter((p) => p.lost || p.damage.body + p.damage.leftWing > 4).length;
    let low = 0;
    let high = 0;
    for (const seed of [1, 2, 3, 4]) {
      low += hurt(battle(visitors(350), site('lightGun'), 90, PLAIN, seed).world);
      const above = battle(visitors(4000), site('heavyGun'), 90, PLAIN, seed);
      high += hurt(above.world);
      const bursts = above.events.filter((e) => e.kind === 'blast' && e.cause === 'flak');
      expect(bursts.length).toBeGreaterThan(40);
    }
    expect(low).toBeGreaterThan(2 * high);
  });

  it('do not fire at their own side', () => {
    const { events } = battle(
      [
        raider(0, {
          side: 'allies',
          type: 'spitfire1a',
          bombs: false,
          position: vec(0, 900, 4000),
        }),
      ],
      [0, 1, 2].map((i) => thing('mediumGun', i * 60, 0)),
      50,
    );
    expect(events.some((e) => e.kind === 'shot' || e.kind === 'gunfire')).toBe(false);
  });
});

describe('a balloon', () => {
  it('goes down after a short burst', () => {
    const { world } = battle(
      [
        raider(0, {
          position: vec(0, 1000, 2500),
          bombs: false,
          orders: { group: 'target', how: 'strafe', runs: 3 },
        }),
      ],
      [{ ...thing('balloon', 0, 0), position: vec(0, 1000, 0) }],
      60,
    );
    expect(world.things[0]!.status).toBe('destroyed');
  });

  it('has a cable that takes a wing off', () => {
    const { world } = battle(
      [raider(0, { pilot: 'player', position: vec(2.5, 500, 400), speed: 110 })],
      [{ ...thing('balloon', 0, 0), position: vec(0, 1000, 0) }],
      5,
    );
    expect(world.planes[0]!.flight.health.leftWing).toBe(0);
    expect(world.planes[0]!.lost).toBe(true);
    expect(world.things[0]!.status).toBe('away');
  });
});

describe('a flying bomb', () => {
  const bomb: Placement = {
    kind: 'flyingBomb',
    side: 'axis',
    group: 'target',
    position: vec(),
    heading: 0,
    speed: 160,
    track: [vec(0, 700, 0), vec(0, 700, -9000)],
  };

  it('follows its track and is away at the end', () => {
    const { world, events } = battle([], [bomb], 60);
    expect(world.things[0]!.status).toBe('away');
    expect(events).toContainEqual({ kind: 'away', thing: 1001 });
  });

  it('is deadly to those who hit it from close by', () => {
    const hunter = (z: number): Entry => ({
      side: 'allies',
      type: 'spitfire1a',
      pilot: 'player',
      position: vec(0, 700, z),
      heading: 0,
      speed: 160,
    });
    // Some lose their way instead of going up at once, so a few chances are needed.
    const damage = (gap: number): number =>
      Math.max(
        ...[1, 2, 3, 4, 5, 6].map((seed) => {
          const world = new World({ seed, ground: PLAIN, entries: [hunter(gap)], things: [bomb] });
          world.things[0]!.damage = TARGETS.flyingBomb.toughness - 0.5;
          Object.assign(world.planes[0]!.command, { aim: vec(0, 0.02, -1), firePrimary: true });
          while (world.time < 4 && world.things[0]!.status === 'whole') world.step();
          return world.planes[0]!.damage.body;
        }),
      );
    expect(damage(45)).toBeGreaterThan(40);
    expect(damage(260)).toBeLessThan(1);
  });
});

describe('the theatre', () => {
  it('stands where it belongs', async () => {
    const land = await loadLand('dover');
    const all = theatre(land, { guns: true, convoy: true });
    const world = new World({ seed: 1, ground: land, entries: [], things: all });
    for (const t of world.things) {
      const { x, y, z } = t.position;
      const on = TARGETS[t.kind].on;
      if (on === 'sea') expect(land.isWater(x, z), `${t.kind} at ${x}, ${z}`).toBe(true);
      else if (on === 'land') {
        expect(land.coverAt(x, z), `${t.kind} ${t.group} at ${x}, ${z}`).not.toBe(COVER.water);
        expect(y).toBeCloseTo(land.height(x, z), 3);
      } else expect(y - land.height(x, z)).toBeGreaterThan(900);
    }
    expect(convoy().length).toBe(10);
    expect(balloons().length).toBe(12);
    expect(radarStation().filter((p) => p.group === 'radar').length).toBe(3);
    expect(defences(land).some((p) => p.side === 'axis')).toBe(true);
    expect(airfield(land.fields[0]!).some((p) => p.kind === 'parkedPlane')).toBe(true);
    // The convoy still sails in open water a quarter of an hour later.
    for (const { position: q, velocity: v } of world.things.filter((t) => t.group === 'convoy'))
      expect(land.isWater(q.x + v.x * 900, q.z + v.z * 900)).toBe(true);
  });

  it('hangs balloons and digs in guns on both sides of the Somme', async () => {
    const land = await loadLand('somme');
    const world = new World({
      seed: 1,
      ground: land,
      entries: [],
      things: theatre(land, { guns: true, convoy: false }),
    });
    for (const t of world.things) {
      const { x, y, z } = t.position;
      expect(land.coverAt(x, z), `${t.kind} ${t.group}`).not.toBe(COVER.water);
      if (TARGETS[t.kind].on === 'air') expect(y - land.height(x, z)).toBeGreaterThan(700);
    }
    for (const side of ['allies', 'axis'] as const) {
      const own = world.things.filter((t) => t.side === side);
      expect(own.filter((t) => t.kind === 'kiteBalloon').length).toBe(4);
      expect(own.filter((t) => t.kind === 'gunPost').length).toBeGreaterThan(20);
    }
  });

  it('repeats exactly from the same seed', async () => {
    const land = await loadLand('dover');
    const run = (): unknown => {
      const world = new World({
        seed: 9,
        ground: land,
        things: theatre(land, { guns: true, convoy: true }),
        entries: [0, 1, 2].map((i) =>
          raider(i, {
            position: vec(-3600 + i * 100, 2500, 2500),
            orders: { group: 'convoy', how: 'dive', runs: 1 },
          }),
        ),
      });
      while (world.time < 60) world.step();
      return [world.planes.map((p) => [p.flight, p.damage]), world.things];
    };
    expect(run()).toEqual(run());
  });
});
