import { AIRCRAFT_IDS, FIGHTER_IDS } from '@df3d/aircraft';
import { createRng, vec } from '@df3d/shared';
import { World, type BattleEvent, type Entry } from '@df3d/sim';
import { LEVEL_GROUND } from '@df3d/world';
import { describe, expect, it } from 'vitest';
import { loadDover } from './dover.ts';
import { landing, takeOff } from './field-tests.ts';

const land = await loadDover();
const own = (side: string) => land.fields.filter((f) => f.side === side);

describe.each(AIRCRAFT_IDS)('on level grass the %s', (id) => {
  it('takes off straight and climbs away', () => {
    const t = takeOff(id, LEVEL_GROUND);
    expect(t.whole).toBe(true);
    expect(t.run).toBeGreaterThan(150);
    expect(t.run).toBeLessThan(700);
    expect(t.aside).toBeLessThan(8);
    expect(t.height).toBeGreaterThan(20);
  });

  it('touches down gently and stops on the strip', () => {
    const l = landing(id, LEVEL_GROUND);
    expect(l.whole).toBe(true);
    expect(l.sink).toBeLessThan(1.8);
    expect(l.stopped).toBeLessThan(450);
    expect(l.aside).toBeLessThan(10);
  });
});

describe.each(land.fields)('from $name', (field) => {
  const end = { ...field, heading: field.heading + Math.PI, along: -field.along };
  it.each(FIGHTER_IDS)('the %s flies in both directions', (id) => {
    for (const f of [field, { ...end, across: -field.across }]) {
      expect(takeOff(id, land, f).whole).toBe(true);
      const l = landing(id, land, f);
      expect(l.whole).toBe(true);
      expect(Math.abs(l.stopped)).toBeLessThan(500);
    }
  });
});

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
    until(world, 110, () => false);
    expect(world.planes.every((p) => p.status === 'flying' && !p.grounded)).toBe(true);
    for (const p of world.planes) p.mind!.mode = 'home';
    until(world, 800, () => world.planes.every((p) => p.status !== 'flying'));
    expect(world.planes.map((p) => [p.status, p.lost])).toEqual(
      Array.from({ length: 4 }, () => ['down', false]),
    );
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

describe('meeting the ground', () => {
  const falling = (sink: number, gear: number, speed = 38, height = 4) => {
    const entry: Entry = {
      side: 'allies',
      type: 'spitfire1a',
      pilot: 'player',
      position: vec(0, height, 0),
      heading: 0,
      speed,
    };
    const world = new World({ seed: 2, ground: LEVEL_GROUND, entries: [entry] });
    const p = world.planes[0]!;
    p.flight.gear = gear;
    p.flight.throttle = 0;
    p.flight.velocity.y = -sink;
    Object.assign(p.command, { gear: gear > 0, throttle: 0, mode: 'direct' });
    return { world, p, events: until(world, 25, () => p.status !== 'flying') };
  };

  it('a hard landing breaks the legs, a harder one the aircraft', () => {
    expect(falling(1.5, 1).p.flight.health.legs).toEqual([1, 1]);
    const hard = falling(6.4, 1);
    expect(Math.min(...hard.p.flight.health.legs)).toBe(0);
    expect(falling(16, 1).p.status).toBe('gone');
  });

  it('a belly landing saves the pilot and loses the aircraft', () => {
    const { p, events } = falling(1.5, 0, 42, 1.4);
    expect(p.status).toBe('down');
    expect(p.lost).toBe(true);
    expect(p.flight.pilot).toBeGreaterThan(0);
    expect(events.map((e) => e.kind)).toEqual(expect.arrayContaining(['touchdown', 'lost']));
    expect(events.some((e) => e.kind === 'crash')).toBe(false);
  });

  it('water ends every flight', () => {
    const wet = { ...LEVEL_GROUND, isWater: () => true };
    const entry: Entry = {
      side: 'allies',
      type: 'spitfire1a',
      pilot: 'player',
      position: vec(0, 6, 0),
      heading: 0,
      speed: 40,
    };
    const world = new World({ seed: 2, ground: wet, entries: [entry] });
    Object.assign(world.planes[0]!.command, { throttle: 0 });
    until(world, 30, () => world.planes[0]!.status === 'gone');
    expect(world.planes[0]!.status).toBe('gone');
  });

  it('the ground crew at home mends and loads the aircraft', () => {
    const parked: Entry = {
      side: 'allies',
      type: 'spitfire1a',
      pilot: 'player',
      position: vec(),
      heading: 0,
      speed: 0,
      parked: { field: 'Hawkinge', slot: 0 },
    };
    const world = new World({ seed: 1, ground: land, entries: [parked] });
    const p = world.planes[0]!;
    p.rounds = p.rounds.map(() => 0);
    p.damage.leftWing = 12;
    p.flight.fuel = 20;
    const events = until(world, 20, () => false);
    expect(events).toContainEqual({ kind: 'serviced', plane: 1, field: 'Hawkinge' });
    expect(p.rounds.every((r) => r === 300)).toBe(true);
    expect(p.damage.leftWing).toBe(0);
    expect(p.flight.fuel).toBeGreaterThan(250);
    expect(p.status).toBe('flying');
  });
});
