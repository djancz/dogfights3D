import { AIRCRAFT, eraOf, type AircraftId } from '@df3d/aircraft';
import { CARRIER } from '@df3d/campaign';
import { DEFAULT_MATCH, Match, readSetup } from '@df3d/match';
import { BattleHost, Mirror } from '@df3d/net';
import { createRng, vec } from '@df3d/shared';
import { Copilot, idleCommand, TICK, World, type Plane } from '@df3d/sim';
import type { MapId } from '@df3d/world';
import { describe, expect, it } from 'vitest';
import { loadLand } from './land.ts';

/** An aircraft of a player somewhere around its own strips, or around its ship. */
async function flight(type: AircraftId, map: MapId, seed: number) {
  const land = await loadLand(map);
  const { side } = AIRCRAFT[type];
  const { pace, reach } = eraOf(type);
  const rng = createRng(seed);
  const own = land.fields.filter((f) => f.side === side);
  const near = own[seed % Math.max(own.length, 1)] ?? { x: 0, z: 0 };
  const x = near.x + rng.range(-7000, 7000) * reach;
  const z = near.z + rng.range(-7000, 7000) * reach;
  const high = rng.range(500, 2000) * Math.sqrt(reach);
  const ship = { kind: CARRIER[side], side, position: vec(), heading: 2.1, speed: 12.8 };
  const world = new World({
    ...{ seed, ground: land, things: own.length > 0 ? [] : [ship] },
    entries: [
      {
        ...{ side, type, pilot: 'player', heading: rng.range(-3, 3), speed: 105 * pace },
        position: vec(x, Math.max(0, land.height(x, z)) + high, z),
      },
    ],
  });
  const plane = world.planes[0]!;
  const command = idleCommand();
  const copilot = new Copilot();
  const scene = () => ({ ...world, now: world.time, ground: world.ground });
  /** Lets him work until he has finished; seconds that took. */
  const work = (most: number): number => {
    const from = world.time;
    copilot.take(plane, world.ground, world.time);
    for (let i = 0; copilot.busy && world.time < from + most; i++) {
      if (i % 2 === 0) copilot.step(plane, command, scene());
      world.command(plane.id, command);
      world.step();
      world.drainEvents();
      if (plane.status !== 'flying') break;
    }
    return world.time - from;
  };
  return { world, plane, command, copilot, work };
}

const whole = ({ damage, flight: f }: Plane): boolean =>
  damage.body < 1 && f.health.legs.every((l) => l > 0.95);

describe.concurrent('the copilot', () => {
  it.each([
    ['spitfire1a', 'dover'],
    ['bf109e4', 'dover'],
    ['me262', 'dover'],
    ['camel', 'somme'],
    ['f16a', 'harz'],
    ['mig21bis', 'harz'],
    ['mig15bis', 'yalu'],
    ['b52g', 'harz'],
    ['tu95m', 'novaya'],
    ['tu95m', 'harz'],
    ['f4f4', 'guadalcanal'],
    ['f4f4', 'stewart'],
    ['a6m2', 'stewart'],
    ['tbf1', 'stewart'],
    ['d3a1', 'stewart'],
  ] as const)('lands the %s on %s for its player and takes off again', async (type, map) => {
    for (const seed of [1, 2]) {
      const { plane, copilot, work } = await flight(type, map, seed);
      work(700);
      expect([seed, plane.status, plane.grounded, whole(plane)]).toEqual([
        seed,
        'flying',
        true,
        true,
      ]);
      expect(copilot.busy).toBeNull();
      // On a grass strip he may have to turn around first.
      work(120);
      expect([seed, plane.status, plane.grounded]).toEqual([seed, 'flying', false]);
      expect(copilot.busy).toBeNull();
    }
  });

  it('lands on a ship that sails on a server, from a copy that runs ahead of it', async () => {
    const sea = await loadLand('stewart');
    const setup = readSetup({ ...DEFAULT_MATCH, mode: 'carriers', planes: 4, minutes: 30 });
    const match = new Match(setup, sea, 5);
    const seat = match.join('Ada', { team: 1 })!;
    const host = new BattleHost(match);
    host.connect(1, seat);
    match.begin();
    // The others are not what this is about.
    const own = match.planeOf(seat)!;
    for (const p of match.world.planes) if (p !== own) p.status = 'gone';
    const mirror = new Mirror(sea);
    const copilot = new Copilot();
    const command = idleCommand();
    const down: { due: number; bytes: Uint8Array }[] = [];
    const up: typeof down = [];
    // A tenth of a second each way.
    for (let i = 0; i < 600 * 120 && !(own.grounded && own.still > 1); i++) {
      while (up.length > 0 && up[0]!.due <= i) host.receive(1, up.shift()!.bytes);
      host.step();
      if (match.world.tick % 6 === 0) down.push({ due: i + 12, bytes: host.snapshots().get(1)! });
      while (down.length > 0 && down[0]!.due <= i) mirror.receive(down.shift()!.bytes);
      const p = mirror.plane(mirror.own);
      if (mirror.tick < 0 || !p) continue;
      const { planes, things, ground } = mirror;
      const now = mirror.tick * TICK;
      if (!copilot.busy && !p.grounded) expect(copilot.take(p, ground, now)).toBe(true);
      if (i % 2 === 0) copilot.step(p, command, { planes, things, ground, now });
      mirror.step(command);
      const bytes = mirror.takeCommands();
      if (bytes) up.push({ due: i + 12, bytes });
    }
    expect([own.status, own.grounded, whole(own)]).toEqual(['flying', true, true]);
    expect(match.world.ground.deckAt!(own.flight.position.x, own.flight.position.z)).not.toBeNull();
  });

  it('gives back the controls at any moment and leaves the aircraft alone', async () => {
    const { world, plane, command, copilot } = await flight('spitfire1a', 'dover', 1);
    expect(copilot.take(plane, world.ground, 0)).toBe(true);
    const mine = plane.command;
    const before = structuredClone(plane.command);
    copilot.step(plane, command, { ...world, now: 0, ground: world.ground });
    expect(plane.command).toBe(mine);
    expect(plane.command).toEqual(before);
    expect(plane.mind).toBeNull();
    expect(command.aim).not.toBeNull();
    copilot.release();
    expect(copilot.step(plane, command, { ...world, now: 0, ground: world.ground })).toBe(false);
  });

  it('offers nothing without a strip of the own side or without an engine', async () => {
    const { world, plane, copilot } = await flight('spitfire1a', 'dover', 1);
    const bare = { ...world.ground, fields: [] };
    expect(copilot.offers(plane, bare, 0)).toBeNull();
    plane.flight.health.engines = [0];
    expect(copilot.offers(plane, world.ground, 0)).toBeNull();
  });
});
