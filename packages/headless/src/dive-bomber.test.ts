import { AIRCRAFT, TARGETS } from '@df3d/aircraft';
import { vec } from '@df3d/shared';
import { World, type BattleEvent, type Entry, type Plane } from '@df3d/sim';
import { LEVEL_GROUND, type Ground } from '@df3d/world';
import { describe, expect, it } from 'vitest';
import { airborne, diveSpeed, fly } from './flight-tests.ts';
import { loadLand } from './land.ts';

const SEA: Ground = {
  ...LEVEL_GROUND,
  halfWidth: 40_000,
  halfDepth: 40_000,
  isWater: () => true,
};
const DEG = 180 / Math.PI;

const slope = ({ flight: { velocity: v } }: Plane): number =>
  Math.asin(-v.y / Math.hypot(v.x, v.y, v.z)) * DEG;

describe('air brakes', () => {
  it('hold a steep dive far below the speed that tears the aircraft apart', () => {
    const { neverExceed } = AIRCRAFT.sbd3.limits;
    expect(diveSpeed('sbd3', 1500)).toBeLessThan(0.7 * neverExceed);
  });

  it('open in the air only, with the wheels up, and only where there are any', () => {
    const open = (type: 'sbd3' | 'f4f4', gear: boolean): number => {
      const t = airborne(type, 3000, 85);
      t.cmd.brakes = true;
      t.cmd.gear = gear;
      t.state.gear = gear ? 1 : 0;
      fly(t, 4, () => {});
      return t.state.airBrakes;
    };
    expect(open('sbd3', false)).toBe(1);
    expect(open('sbd3', true)).toBe(0);
    expect(open('f4f4', false)).toBe(0);
  });
});

/** One dive bomber against one ship under way; steps until the bomb has gone off. */
function attack(seed: number): { steepest: number; world: World; low: number; miss: number } {
  const entry: Entry = {
    side: 'allies',
    type: 'sbd3',
    pilot: 'bot',
    skill: 0.7,
    position: vec(0, 3200, 6500),
    heading: 0,
    speed: 95,
    bombs: true,
    orders: { group: 'convoy', how: 'dive', runs: 0, thenHome: true },
  };
  const world = new World({
    seed,
    ground: SEA,
    entries: [entry],
    things: [
      {
        kind: 'transport',
        side: 'axis',
        group: 'convoy',
        position: vec(0, 0, -500),
        heading: 1.1,
        speed: 5.5,
        skill: 0,
      },
    ],
  });
  const [p] = world.planes;
  const [ship] = world.things;
  let steepest = 0;
  let low = Infinity;
  let miss = Infinity;
  let after = 0;
  while (world.time < 200 && after < 12) {
    world.step();
    steepest = Math.max(steepest, slope(p!));
    low = Math.min(low, p!.flight.position.y);
    for (const e of world.drainEvents())
      if (e.kind === 'blast' && e.cause === 'bomb')
        miss = Math.hypot(e.at.x - ship!.position.x, e.at.z - ship!.position.z);
    if (miss < Infinity) after += 1 / 120;
  }
  return { steepest, world, low, miss };
}

describe('dive bombers', () => {
  it('dive steeply, pull out in time and come close to a ship under way', () => {
    const all = [1, 2, 3, 4].map(attack);
    for (const { world, steepest, low } of all) {
      const p = world.planes[0]!;
      expect(steepest).toBeGreaterThan(58);
      expect(low).toBeGreaterThan(250);
      expect(p).toMatchObject({ status: 'flying', bombs: 0, mind: { mode: 'home' } });
      expect(p.flight.airBrakes).toBe(0);
    }
    const near = TARGETS.transport.boxes[0]!.half[2];
    expect(all.filter((a) => a.miss < near).length).toBeGreaterThanOrEqual(3);
  });

  it('go home to the airfield and land', async () => {
    const ground = await loadLand('guadalcanal');
    const field = ground.fields[0]!;
    const world = new World({
      seed: 2,
      ground,
      entries: [0, 1].map((i) => ({
        side: 'allies' as const,
        type: 'sbd3' as const,
        pilot: 'bot' as const,
        position: vec(field.x - 5000 + i * 300, 1500, field.z - 6000),
        heading: 2.4,
        speed: 90,
        skill: 0.6,
      })),
    });
    for (const p of world.planes) p.mind!.mode = 'home';
    while (world.time < 500 && world.planes.some((p) => p.status === 'flying')) world.step();
    expect(world.planes.map((p) => [p.status, p.lost])).toEqual([
      ['down', false],
      ['down', false],
    ]);
  });
});

describe('the gunner behind a player', () => {
  const chase = (type: 'sbd3' | 'f4f4'): { shots: BattleEvent[]; world: World } => {
    const world = new World({
      seed: 5,
      ground: SEA,
      entries: [
        {
          side: 'allies',
          type,
          pilot: 'player',
          position: vec(0, 2000, 0),
          heading: 0,
          speed: 95,
        },
        {
          side: 'axis',
          type: 'a6m2',
          pilot: 'bot',
          skill: 0.3,
          position: vec(0, 2060, 600),
          heading: 0,
          speed: 110,
        },
      ],
    });
    const [own] = world.planes;
    own!.command.aim = vec(0, 0, -1);
    const shots: BattleEvent[] = [];
    while (world.time < 14 && own!.status === 'flying') {
      world.step();
      for (const e of world.drainEvents())
        if (e.kind === 'shot' && e.plane === own!.id) shots.push(e);
    }
    return { shots, world };
  };

  it('fires at whoever comes from behind, two barrels at a time', () => {
    const { shots, world } = chase('sbd3');
    expect(shots.length).toBeGreaterThan(20);
    expect(shots.length % 2).toBe(0);
    for (const e of shots) {
      expect(e).toMatchObject({ weapon: 'browning30' });
      // Over the tail, never forward.
      expect(e.kind === 'shot' && e.velocity!.z).toBeGreaterThan(0);
    }
    const p = world.planes[0]!;
    expect(p.rounds.at(-1)).toBe(AIRCRAFT.sbd3.turrets[0]!.rounds - shots.length);
  });

  it('is there only where there is a seat for him', () => {
    const { shots, world } = chase('f4f4');
    expect(shots).toEqual([]);
    expect(world.planes[0]!.gunner).toBeNull();
  });

  it('makes way for the mind of a bot that takes over, and comes back', () => {
    const { world } = chase('sbd3');
    const p = world.planes[0]!;
    world.handOver(p, 'bot');
    expect(p.gunner).toBeNull();
    expect(p.mind).toMatchObject({ only: 'bomber' });
    world.handOver(p, 'player');
    expect(p.gunner).not.toBeNull();
  });
});
