import {
  AIRCRAFT,
  AIRCRAFT_IDS,
  BOMBS,
  TARGETS,
  type AircraftId,
  type TargetId,
} from '@df3d/aircraft';
import { CARRIER, carrierGroup, fleet } from '@df3d/campaign';
import { DEFAULT_MATCH, mapOfMatch, Match, readSetup } from '@df3d/match';
import { vec } from '@df3d/shared';
import {
  buildAirframe,
  idleCommand,
  meetingPoint,
  signalFor,
  World,
  type BattleEvent,
  type Entry,
  type Placement,
  type Plane,
} from '@df3d/sim';
import { fromField, onField, type Field, type Ground } from '@df3d/world';
import { describe, expect, it } from 'vitest';
import { loadLand } from './land.ts';

const SEA: Ground = {
  height: () => 0,
  isWater: () => true,
  isBlocked: () => false,
  fields: [],
  halfWidth: 40_000,
  halfDepth: 40_000,
};
const HOOKED = AIRCRAFT_IDS.filter((id) => AIRCRAFT[id].gear.hook);
const shipOf = (id: AircraftId): TargetId => CARRIER[AIRCRAFT[id].side];

const sail = (kind: TargetId, over: Partial<Placement> = {}): Placement => ({
  kind,
  side: kind === 'shokaku' ? 'axis' : 'allies',
  position: vec(),
  heading: 2.1,
  speed: 15.4,
  ...over,
});

const enter = (type: AircraftId, over: Partial<Entry> = {}): Entry => ({
  side: AIRCRAFT[type].side,
  type,
  pilot: 'bot',
  position: vec(0, 900, 0),
  heading: 0,
  speed: 75,
  skill: 0.6,
  ...over,
});

const onDeck = (type: AircraftId, slot = 0): Partial<Entry> => ({
  parked: { field: TARGETS[shipOf(type)].name, slot },
});

function until(world: World, seconds: number, done: () => boolean): BattleEvent[] {
  const events: BattleEvent[] = [];
  while (world.time < seconds && !done()) {
    world.step();
    events.push(...world.drainEvents());
  }
  return events;
}

const deckOf = (w: World): Field => w.ground.fields.find((f) => f.deck)!;
const placeOn = (w: World, p: Plane): { along: number; across: number } =>
  onField(deckOf(w), p.flight.position.x, p.flight.position.z);

describe.each(HOOKED)('on the deck of a carrier the %s', (type) => {
  const ship = sail(shipOf(type));

  it('goes where the ship goes', () => {
    const w = new World({
      seed: 1,
      ground: SEA,
      things: [ship],
      entries: [enter(type, { ...onDeck(type), pilot: 'player' })],
    });
    const p = w.planes[0]!;
    w.command(1, { ...idleCommand(), throttle: 0, gear: true });
    until(w, 3, () => false);
    const before = placeOn(w, p);
    until(w, 30, () => false);
    const after = placeOn(w, p);
    expect(Math.hypot(p.flight.position.x, p.flight.position.z)).toBeGreaterThan(300);
    expect(Math.abs(after.along - before.along)).toBeLessThan(0.6);
    expect(Math.abs(after.across - before.across)).toBeLessThan(0.3);
    expect(p).toMatchObject({ status: 'flying', grounded: true });
    // The crew takes the deck for home.
    expect(p.still).toBeGreaterThan(20);
  });

  it('takes off with everything it can carry', () => {
    const w = new World({
      seed: 2,
      ground: SEA,
      things: [ship],
      // From the place of the last one, too.
      entries: [0, 9].map((slot) => enter(type, { ...onDeck(type, slot), bombs: true })),
    });
    const highest = [0, 0];
    until(w, 100, () => {
      w.planes.forEach((p, i) => (highest[i] = Math.max(highest[i]!, p.flight.position.y)));
      return w.planes.every((p) => p.mind!.task === null);
    });
    expect(Math.min(...highest)).toBeGreaterThan(80);
    for (const p of w.planes) {
      expect(p.lost).toBe(false);
      expect(p.flight.gear).toBeLessThan(AIRCRAFT[type].gear.fixed ? 1.1 : 0.05);
    }
  });

  it('keeps to the middle of the deck while the pilot looks around', () => {
    for (const aside of [-0.6, 0.6]) {
      const w = new World({
        seed: 2,
        ground: SEA,
        things: [ship],
        entries: [enter(type, { ...onDeck(type), pilot: 'player' })],
      });
      const p = w.planes[0]!;
      const way = 2.1 + aside;
      const aim = vec(Math.sin(way) * 0.9, 0.43, -Math.cos(way) * 0.9);
      w.command(1, { ...idleCommand(), throttle: 1, gear: true, aim });
      let widest = 0;
      until(w, 40, () => {
        const { along, across } = placeOn(w, p);
        // Once it flies it goes where the pilot looks.
        const rolls = p.flight.touch.wheels.some((o) => o > 0);
        if (along > 0 && rolls) widest = Math.max(widest, Math.abs(across));
        return along > 130;
      });
      expect(p).toMatchObject({ status: 'flying', lost: false });
      expect(widest).toBeLessThan(3);
    }
  });

  it('comes back to the wires from wherever it is', () => {
    for (const [i, from] of [vec(5000, 900, 2500), vec(-2500, 300, -4000)].entries()) {
      const w = new World({
        seed: 3 + i,
        ground: SEA,
        things: [ship],
        entries: [enter(type, { position: from, heading: 1.7 * i })],
      });
      const p = w.planes[0]!;
      p.mind!.mode = 'home';
      let held = 0;
      const events = until(w, 420, () => {
        held = Math.max(held, p.flight.held);
        return p.status !== 'flying';
      });
      const down = events.find((e) => e.kind === 'touchdown');
      expect(down && down.kind === 'touchdown' && down.sink).toBeLessThan(AIRCRAFT[type].gear.sink);
      expect(held).toBeGreaterThan(2);
      expect(p).toMatchObject({ status: 'down', lost: false });
      const { along, across } = placeOn(w, p);
      expect(along).toBeLessThan(10);
      expect(Math.abs(across)).toBeLessThan(5);
      // Taken below after a while, so that the next one can land.
      until(w, w.time + 15, () => p.status === 'gone');
      expect(p).toMatchObject({ status: 'gone', lost: false });
    }
  });

  it('brings a pilot home with holes in a wing', () => {
    for (const wing of [0.9, 0.8]) {
      const w = new World({
        seed: 4,
        ground: SEA,
        things: [sail(shipOf(type))],
        entries: [enter(type, { position: vec(-3000, 600, 2500), heading: 1, speed: 80 })],
      });
      const p = w.planes[0]!;
      p.mind!.mode = 'home';
      p.flight.health.leftWing = wing;
      until(w, 500, () => p.status !== 'flying');
      expect([wing, p.status, p.lost]).toEqual([wing, 'down', false]);
    }
  });

  it('climbs before it turns when it has to go round once more from the wake', () => {
    for (const high of [40, 80]) {
      const w = new World({
        seed: 4,
        ground: SEA,
        things: [sail(shipOf(type), { heading: 0 })],
        entries: [enter(type, { position: vec(0, high + 20, 560), heading: 0, speed: 60 })],
      });
      const p = w.planes[0]!;
      Object.assign(p.flight, { gear: 1, flaps: 1 });
      p.mind!.mode = 'home';
      p.mind!.task = { field: 0, reversed: false, stage: 'inbound', lane: 0, from: 0 };
      let lowest = Infinity;
      until(w, 40, () => {
        lowest = Math.min(lowest, p.flight.position.y);
        return p.status !== 'flying';
      });
      expect(p.status).toBe('flying');
      expect(lowest).toBeGreaterThan(25);
    }
  });

  it('spares a friend who stands there when it lands', () => {
    const w = new World({
      seed: 4,
      ground: SEA,
      things: [sail(shipOf(type))],
      entries: [
        enter(type, { position: vec(-3000, 600, 2500), heading: 1, speed: 80 }),
        enter(type, { ...onDeck(type, 1), pilot: 'player', speed: 0 }),
      ],
    });
    const [p, friend] = w.planes as [Plane, Plane];
    friend.command.throttle = 0;
    p.mind!.mode = 'home';
    until(w, 500, () => p.status !== 'flying');
    expect([p.lost, friend.lost, friend.status]).toEqual([false, false, 'flying']);
  });
});

describe('a ship with a deck', () => {
  const land = (over: (w: World, p: Plane, f: Field) => void): Plane => {
    const w = new World({
      seed: 1,
      ground: SEA,
      things: [sail('enterprise')],
      entries: [enter('f4f4', { pilot: 'player' })],
    });
    const p = w.planes[0]!;
    over(w, p, deckOf(w));
    until(w, 12, () => p.status !== 'flying');
    return p;
  };
  const fly = (
    p: Plane,
    f: Field,
    along: number,
    across: number,
    high: number,
    speed = 45,
  ): void => {
    const at = fromField(f, along, across);
    p.flight.position = vec(at.x, f.y + high, at.z);
    p.flight.velocity = vec(Math.sin(f.heading) * speed, 0, -Math.cos(f.heading) * speed);
    const h = f.heading / 2;
    p.flight.attitude = { x: 0, y: -Math.sin(h), z: 0, w: Math.cos(h) };
  };

  it('ends the flight of whoever strikes its stern or its island', () => {
    expect(land((_, p, f) => fly(p, f, -260, 0, -8)).status).toBe('gone');
    expect(
      land((_, p, f) => {
        const { along, across } = f.deck!.island;
        fly(p, f, along - 150, across, 9);
        Object.assign(p.command, {
          throttle: 1,
          aim: vec(Math.sin(f.heading), 0, -Math.cos(f.heading)),
        });
      }).status,
    ).toBe('gone');
  });

  it('is no strip any more once it goes down, and takes along what stands on it', () => {
    const w = new World({
      seed: 1,
      ground: SEA,
      things: [sail('shokaku')],
      entries: [
        enter('a6m2', { ...onDeck('a6m2'), pilot: 'player' }),
        enter('a6m2', { position: vec(6000, 900, 0) }),
      ],
    });
    const [parked, flying] = w.planes as [Plane, Plane];
    w.command(1, { ...idleCommand(), throttle: 0, gear: true });
    flying.mind!.mode = 'home';
    until(w, 3, () => false);
    expect(flying.mind!.task).not.toBeNull();
    Object.assign(w.things[0]!, { status: 'destroyed', speed: 0, since: w.time });
    until(w, 12, () => false);
    expect(parked.status).toBe('gone');
    expect(flying).toMatchObject({ status: 'flying', mind: { task: null } });
    expect(w.ground.deckAt!(w.things[0]!.position.x, w.things[0]!.position.z)).toBeNull();
  });

  it('comes about before the edge of the map', () => {
    const w = new World({
      seed: 1,
      ground: SEA,
      things: [sail('enterprise', { position: vec(34_000, 0, 0), heading: Math.PI / 2 })],
      entries: [],
    });
    until(w, 900, () => false);
    const t = w.things[0]!;
    expect(t.status).toBe('whole');
    expect(Math.abs(t.position.x)).toBeLessThan(39_000);
    expect(Math.hypot(t.velocity.x, t.velocity.z)).toBeCloseTo(15.4, 5);
  });

  it('turns with everything that stands on it', () => {
    const w = new World({
      seed: 1,
      ground: SEA,
      things: [sail('enterprise', { position: vec(36_000, 0, 0), heading: Math.PI / 2 })],
      entries: [enter('f4f4', { ...onDeck('f4f4'), pilot: 'player' })],
    });
    const p = w.planes[0]!;
    w.command(1, { ...idleCommand(), throttle: 0, gear: true });
    until(w, 2, () => false);
    const before = placeOn(w, p);
    until(w, 80, () => false);
    expect(Math.abs(deckOf(w).heading - Math.PI / 2)).toBeGreaterThan(0.7);
    const after = placeOn(w, p);
    expect(p.status).toBe('flying');
    expect(p.still).toBeGreaterThan(60);
    expect(Math.hypot(after.along - before.along, after.across - before.across)).toBeLessThan(3);
  });

  it('lets a bot go on with a take-off that a player has begun', () => {
    const w = new World({
      seed: 1,
      ground: SEA,
      things: [sail('enterprise')],
      entries: [enter('f4f4', { ...onDeck('f4f4'), pilot: 'player' })],
    });
    const p = w.planes[0]!;
    const aim = vec(Math.sin(2.1), 0, -Math.cos(2.1));
    w.command(1, { ...idleCommand(), throttle: 1, gear: true, aim });
    until(w, 30, () => placeOn(w, p).along > 60);
    expect(p.grounded).toBe(true);
    w.handOver(p, 'bot');
    expect(p.mind!.task).toMatchObject({ stage: 'leaving' });
    until(w, w.time + 25, () => false);
    expect(p).toMatchObject({ status: 'flying', lost: false, grounded: false });
    expect(p.flight.position.y).toBeGreaterThan(40);
  });

  it('is not kept from landing by a wreck', () => {
    const w = new World({
      seed: 3,
      ground: SEA,
      things: [sail('enterprise')],
      entries: [
        enter('f4f4', { position: vec(-3000, 300, -1500), heading: 2.1 }),
        enter('f4f4', { position: vec(20_000, 900, 0) }),
      ],
    });
    const [comes, wreck] = w.planes as [Plane, Plane];
    comes.mind!.mode = wreck.mind!.mode = 'home';
    until(w, 2, () => false);
    // It was on the last leg, close to the ship, when it was lost.
    wreck.mind!.task!.stage = 'final';
    wreck.status = 'gone';
    const f = deckOf(w);
    const at = fromField(f, -150, 0);
    wreck.flight.position = vec(at.x, 30, at.z);
    until(w, 400, () => {
      const here = fromField(f, -150, 0);
      Object.assign(wreck.flight.position, { x: here.x, z: here.z });
      return comes.status !== 'flying';
    });
    expect(comes).toMatchObject({ status: 'down', lost: false });
  });

  it('has an officer who tells high from low and left from right', () => {
    const w = new World({
      seed: 1,
      ground: SEA,
      things: [sail('enterprise')],
      entries: [enter('f4f4', { pilot: 'player' })],
    });
    const p = w.planes[0]!;
    const f = deckOf(w);
    const frame = buildAirframe(AIRCRAFT.f4f4);
    p.flight.gear = 1;
    const wheels = frame.gear.standing;
    const seen = (left: number, across: number, high: number, speed = 42): string | null => {
      const { wires } = f.deck!;
      fly(p, f, wires[2]! - left, across, high + wheels, speed);
      return signalFor(p, f, frame);
    };
    expect(seen(600, 0, 60)).toBe('roger');
    expect(seen(600, 0, 100)).toBe('high');
    expect(seen(600, 0, 35)).toBe('low');
    expect(seen(600, 40, 60)).toBe('left');
    expect(seen(600, -40, 60)).toBe('right');
    expect(seen(600, 0, 60, 58)).toBe('fast');
    expect(seen(600, 0, 60, 33)).toBe('slow');
    expect(seen(150, 12, 15)).toBe('off');
    expect(seen(45, 0, 5)).toBe('cut');
    expect(seen(3000, 0, 300)).toBeNull();
    p.flight.gear = 0;
    expect(seen(600, 0, 60)).toBeNull();
  });
});

describe('a torpedo', () => {
  /** A torpedo plane abeam of a ship that sails across its way. */
  const attack = (type: 'tbf1' | 'b5n2', high: number, speed: number, lead = true) => {
    const kind = type === 'tbf1' ? 'shokaku' : 'enterprise';
    const w = new World({
      seed: 1,
      ground: SEA,
      things: [sail(kind, { heading: 0, skill: 0 })],
      entries: [enter(type, { pilot: 'player', bombs: true, position: vec(-900, high, 0) })],
    });
    const p = w.planes[0]!;
    const t = w.things[0]!;
    t.crews = [];
    p.flight.velocity = vec(speed, 0, 0);
    // Shifted along the way of the ship, so that flying straight across is right, or not.
    for (let i = 0; i < 9; i++) p.flight.position.z = meetingPoint(p, t)!.at.z;
    if (!lead) p.flight.position.z += 420;
    p.flight.attitude = { x: 0, y: -Math.SQRT1_2, z: 0, w: Math.SQRT1_2 };
    w.command(1, { ...idleCommand(), dropBomb: true, aim: vec(1, 0, 0) });
    return { w, t, events: until(w, 120, () => w.time > 1 && w.bombs.length === 0) };
  };

  it.each(['tbf1', 'b5n2'] as const)('of the %s meets a ship that sails on', (type) => {
    const { t, events } = attack(type, 25, 65);
    expect(events).toContainEqual(expect.objectContaining({ kind: 'plunge', runs: true }));
    expect(t.damage).toBeGreaterThan(5000);
  });

  it('is led right even when the ship runs away from it', () => {
    // As fast as the ship nearly is, the way to it is long.
    for (const [x, z] of [
      [350, 700],
      [500, 475],
      [600, 0],
      [650, -450],
    ] as const) {
      const w = new World({
        seed: 1,
        ground: SEA,
        things: [sail('shokaku', { heading: 0 })],
        entries: [enter('tbf1', { pilot: 'player', position: vec(-x, 25, z), bombs: true })],
      });
      const [p, t] = [w.planes[0]!, w.things[0]!];
      t.crews = [];
      p.flight.velocity = vec(0, 0, -65);
      const { at } = meetingPoint(p, t)!;
      const heading = Math.atan2(at.x + x, z - at.z);
      p.flight.velocity = vec(Math.sin(heading) * 65, 0, -Math.cos(heading) * 65);
      p.flight.attitude = { x: 0, y: -Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) };
      w.command(1, { ...idleCommand(), dropBomb: true });
      w.step();
      w.retire(p);
      until(w, 400, () => w.bombs.length === 0);
      expect([x, z, t.damage > 5000]).toEqual([x, z, true]);
    }
  });

  it('is only a lump of iron on a deck and on a beach', () => {
    const beach: Ground = { ...SEA, height: (x) => (x > 0 ? 4 : 0), isWater: (x) => x <= 0 };
    for (const ground of [SEA, beach]) {
      const things = ground === SEA ? [sail('shokaku', { heading: Math.PI / 2, speed: 0 })] : [];
      const w = new World({
        seed: 1,
        ground,
        things,
        entries: [enter('tbf1', { pilot: 'player', position: vec(-45, 40, 0), bombs: true })],
      });
      for (const t of w.things) t.crews = [];
      w.planes[0]!.flight.velocity = vec(60, 0, 0);
      w.command(1, { ...idleCommand(), dropBomb: true, aim: vec(1, 0.2, 0) });
      const events = until(w, 8, () => false);
      expect(events).toContainEqual(expect.objectContaining({ kind: 'plunge', runs: false }));
      expect(events.some((e) => e.kind === 'blast')).toBe(false);
      expect(w.things.every((t) => t.damage === 0)).toBe(true);
    }
  });

  it('misses without a lead', () => {
    const { t, events } = attack('b5n2', 25, 65, false);
    expect(events).toContainEqual(expect.objectContaining({ kind: 'plunge', runs: true }));
    expect(t.damage).toBe(0);
  });

  it('breaks up when it is dropped too high or too fast', () => {
    const { height, fastest } = BOMBS.mk13.torpedo!;
    for (const [high, speed] of [
      [height * 1.6, 60],
      [25, fastest * 1.25],
    ] as const) {
      const { t, events } = attack('tbf1', high, speed);
      expect(events).toContainEqual(expect.objectContaining({ kind: 'plunge', runs: false }));
      expect(t.damage).toBe(0);
    }
  });

  it('is brought to the ship by a bot', () => {
    for (const type of ['tbf1', 'b5n2'] as const) {
      const kind = type === 'tbf1' ? 'shokaku' : 'enterprise';
      let hits = 0;
      for (const seed of [1, 2, 3, 4]) {
        const a = seed * 1.4;
        const w = new World({
          seed,
          ground: SEA,
          things: [sail(kind, { group: 'goal' })],
          entries: [
            enter(type, {
              position: vec(Math.sin(a) * 8000, 1100, Math.cos(a) * 8000),
              heading: a,
              speed: 95,
              bombs: true,
              orders: { group: 'goal', how: 'torpedo', runs: 0, thenHome: true },
            }),
          ],
        });
        w.things[0]!.crews = [];
        const p = w.planes[0]!;
        until(w, 400, () => p.bombs === 0 && w.bombs.length === 0);
        expect(p).toMatchObject({ lost: false, bombs: 0 });
        if (w.things[0]!.damage > 5000) hits++;
      }
      expect(hits).toBeGreaterThanOrEqual(3);
    }
  });
});

it('a Kate without a gun that looks ahead leaves the others alone', () => {
  const w = new World({
    seed: 1,
    ground: SEA,
    things: [sail('shokaku')],
    entries: [
      enter('b5n2', { position: vec(0, 1000, 0) }),
      enter('sbd3', { position: vec(0, 1000, -600), heading: Math.PI }),
    ],
  });
  let attacks = false;
  until(w, 60, () => {
    attacks ||= w.planes[0]!.mind!.mode === 'attack';
    return w.planes.some((p) => p.lost);
  });
  expect(attacks).toBe(false);
});

describe('the sea by the Stewart Islands', async () => {
  const sea = await loadLand('stewart');

  it('has room for both fleets: nobody runs aground', () => {
    const w = new World({
      seed: 1,
      ground: sea,
      things: [...fleet('allies'), ...fleet('axis')],
      entries: [],
    });
    const start = w.things.map((t) => ({ ...t.position }));
    // Straight on for the longest battle there is.
    for (let s = 0; s <= 31 * 60; s += 20)
      for (const [i, t] of w.things.entries()) {
        const x = start[i]!.x + t.velocity.x * s;
        const z = start[i]!.z + t.velocity.z * s;
        expect(sea.isWater(x, z)).toBe(true);
        expect(Math.max(Math.abs(x) / sea.halfWidth, Math.abs(z) / sea.halfDepth)).toBeLessThan(
          0.9,
        );
      }
  });

  /** A torpedo in the water right beside the carrier of a side. */
  const inTheWater = (m: Match, side: 'allies' | 'axis', by: number, away: number): void => {
    const t = m.world.things.find((o) => o.group === carrierGroup(side))!;
    t.damage = TARGETS[t.kind].toughness - 1;
    const [sin, cos] = [Math.sin(t.heading), Math.cos(t.heading)];
    // It runs beside the ship and closes in on it.
    m.world.bombs.push({
      id: 900 + by,
      kind: 'type91',
      by,
      side,
      at: vec(t.position.x + cos * away, 0.6, t.position.z + sin * away),
      velocity: vec(t.velocity.x - cos * 15, 0, t.velocity.z - sin * 15),
      age: 20,
      delay: 0,
      landed: false,
      run: 400,
      kt: 0,
    });
  };

  it('counts a hit for whoever has lost his aircraft meanwhile, and calls it even when both ships go', () => {
    const setup = readSetup({ ...DEFAULT_MATCH, mode: 'carriers', bots: null });
    const one = new Match(setup, sea, 1);
    const ada = one.join('Ada', { team: 1, type: 'tbf1' })!;
    one.begin();
    inTheWater(one, 'axis', ada.plane, 400);
    one.world.retire(one.planeOf(ada)!);
    while (!one.end && one.time < 40) one.step();
    expect(one.time).toBeGreaterThan(15);
    expect(one.end).toEqual({ team: 1, why: 'goals' });
    expect(ada.destroyed).toBe(1);

    const both = new Match(setup, sea, 1);
    both.begin();
    inTheWater(both, 'axis', 0, 14);
    inTheWater(both, 'allies', 1, 14);
    while (!both.end && both.time < 10) both.step();
    expect(both.end).toEqual({ team: 0, why: 'goals' });

    const spent = new Match(setup, sea, 1);
    spent.begin();
    for (const team of [1, 2]) spent.stock.set(team, 0);
    while (!spent.end && spent.time < 10) spent.step();
    expect(spent.end).toEqual({ team: 0, why: 'stock' });
  });

  it('is quiet when nobody asked for guns', () => {
    for (const guns of [true, false]) {
      const things = [...fleet('allies', guns), ...fleet('axis', guns)];
      const w = new World({ seed: 1, ground: sea, things, entries: [] });
      expect(w.things.some((t) => t.crews.length > 0)).toBe(guns);
    }
  });

  it('sees both sides fight until a carrier is lost or time runs out', () => {
    const setup = readSetup({ ...DEFAULT_MATCH, mode: 'carriers', planes: 4, minutes: 5 });
    expect(mapOfMatch(setup)).toBe('stewart');
    expect(setup).toMatchObject({ year: 1942, guns: true });
    const m = new Match(setup, sea, 1);
    const ada = m.join('Ada', { team: 1, type: 'tbf1', start: 'field' })!;
    m.begin();
    const p = m.planeOf(ada)!;
    expect(p).toMatchObject({ type: 'tbf1', grounded: true, bombs: 1 });
    expect(m.world.ground.deckAt!(p.flight.position.x, p.flight.position.z)?.name).toBe(
      'Enterprise',
    );
    // Somebody else on the same deck gets a place of his own.
    m.setAway(ada, false);
    const goals = (team: number) => m.story!.goals.filter((g) => g.team === team);
    expect(goals(1).map((g) => [g.now, g.share, g.shows[0]])).toEqual([
      [0, true, carrierGroup('axis')],
      [0, true, 'strike 2'],
    ]);
    const enemy = m.world.things.find((t) => t.group === carrierGroup('axis'))!;
    enemy.damage = TARGETS.shokaku.toughness * 0.5;
    while (m.time < 2) m.step();
    expect(goals(1)[0]!.now).toBe(50);
    expect(m.story!.radio.map((r) => r.team).sort()).toEqual([1, 2]);
    enemy.damage = TARGETS.shokaku.toughness - 1;
    m.world.bombs.push({
      id: 999,
      kind: 'gp1000',
      by: p.id,
      side: 'allies',
      at: { ...enemy.position, y: 40 },
      velocity: vec(enemy.velocity.x, -80, enemy.velocity.z),
      age: 5,
      delay: 0,
      landed: false,
      run: -1,
      kt: 0,
    });
    while (!m.end && m.time < 10) m.step();
    expect(m.end).toEqual({ team: 1, why: 'goals' });
    expect(ada.destroyed).toBe(1);
  });
});
