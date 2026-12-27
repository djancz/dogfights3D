import { AIRCRAFT, MISSILE_IDS, MISSILES, type AircraftId } from '@df3d/aircraft';
import { createRng, distance, length, vec } from '@df3d/shared';
import { LEVEL_GROUND, type Ground } from '@df3d/world';
import { describe, expect, it } from 'vitest';
import type { PilotCommand } from '../flight/index.ts';
import { incoming } from './bot/jet.ts';
import { createMind } from './bot/mind.ts';
import type { Missile } from './missiles.ts';
import { sensorsFor } from './sensors.ts';
import type { BattleEvent, Entry, Plane } from './types.ts';
import { World } from './world.ts';

const GROUND = { ...LEVEL_GROUND, halfWidth: 80_000, halfDepth: 80_000 };

/** A hunter who flies north, and somebody ahead of him who flies the same way or towards him. */
function pair(
  hunter: AircraftId,
  prey: AircraftId,
  away: number,
  {
    towards = false,
    height = 5000,
    ground = GROUND,
  }: { towards?: boolean; height?: number; ground?: Ground } = {},
): { world: World; a: Plane; b: Plane } {
  const entry = (type: AircraftId, side: Entry['side'], z: number, heading: number): Entry => ({
    side,
    type,
    pilot: 'player',
    position: vec(0, height, z),
    heading,
    speed: 260,
  });
  const world = new World({
    seed: 5,
    ground,
    entries: [entry(hunter, 'allies', 0, 0), entry(prey, 'axis', -away, towards ? Math.PI : 0)],
  });
  const [a, b] = world.planes as [Plane, Plane];
  a.command.aim = vec(0, 0, -1);
  b.command.aim = vec(0, 0, towards ? 1 : -1);
  return { world, a, b };
}

function run(world: World, seconds: number, each?: () => void): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let i = 0; i < seconds * 120; i++) {
    each?.();
    world.step();
    events.push(...world.drainEvents());
  }
  return events;
}

const press = (p: Plane, what: Partial<PilotCommand>): void => void Object.assign(p.command, what);

describe('a heat seeker', () => {
  it('is sure of a target after a moment, goes when asked, and hits somebody who flies on', () => {
    const { world, a, b } = pair('f16a', 'mig29', 3000);
    run(world, 0.2);
    press(a, { launch: true });
    expect(run(world, 0.1).some((e) => e.kind === 'launch')).toBe(false);
    press(a, { launch: false });
    run(world, 1.2);
    expect(a.sensors!.lock).toBe(1);
    expect(a.sensors!.target).toBe(b.id);
    press(a, { launch: true });
    const events = run(world, 14);
    // One press, one missile.
    expect(events.filter((e) => e.kind === 'launch')).toHaveLength(1);
    expect(events.some((e) => e.kind === 'blast' && e.cause === 'missile')).toBe(true);
    expect(b.lost).toBe(true);
    expect(a.victories).toBe(1);
  });

  it('sees nobody beside or far ahead', () => {
    expect(run(pair('f16a', 'mig29', 14_000).world, 2)).toBeDefined();
    const far = pair('f16a', 'mig29', 14_000);
    run(far.world, 2);
    expect(far.a.sensors!.target).toBe(0);
    const beside = pair('f16a', 'mig29', 3000);
    beside.a.command.aim = vec(1, 0, 0);
    beside.b.flight.position.x = -6000;
    run(beside.world, 2);
    expect(beside.a.sensors!.lock).toBe(0);
  });

  it('may fall for a flare', () => {
    let fooled = 0;
    for (let seed = 0; seed < 8; seed++) {
      const { world, a, b } = pair('f16a', 'mig29', 3000 + seed * 90);
      run(world, 1.5);
      press(a, { launch: true });
      press(b, { decoy: true, throttle: 0.4 });
      run(world, 12);
      if (!b.lost) fooled++;
    }
    expect(fooled).toBeGreaterThan(1);
  });
});

describe('a radar missile', () => {
  it('still reaches its target when it was the last one on board', () => {
    const { world, a, b } = pair('f16a', 'mig29', 14_000, { towards: true });
    press(a, { cycle: true });
    a.sensors!.left[1] = 1;
    run(world, 3);
    press(a, { launch: true });
    run(world, 1);
    expect(a.sensors!.left[1]).toBe(0);
    expect(b.sensors!.painted).toBe(true);
    run(world, 16);
    expect(b.lost).toBe(true);
  });

  it('flies to where it was told last when nobody guides it any more', () => {
    const { world, a, b } = pair('f35a', 'su27', 26_000, { towards: true, height: 7000 });
    a.sensors!.target = b.id;
    a.sensors!.lock = 1;
    a.sensors!.chosen = 1;
    press(a, { launch: true });
    run(world, 0.1);
    const [m] = world.missiles;
    a.status = 'gone';
    run(world, 1);
    expect(m!.memory).not.toBeNull();
    expect(m!.target).toBe(b.id);
    // Close by, its own radar finds the target again.
    run(world, 25, () => {
      if (m!.memory === null) expect(distance(m!.at, b.flight.position)).toBeLessThan(14_100);
    });
    expect(m!.memory).toBeNull();
  });

  it('cannot be aimed through a mountain', () => {
    const lock = (hill: number): number => {
      const { world, a } = pair('f16a', 'mig29', 12_000, {
        towards: true,
        height: 900,
        ground: { ...GROUND, height: (_x, z) => (Math.abs(z + 6000) < 1500 ? hill : 0) },
      });
      press(a, { cycle: true });
      run(world, 3);
      return a.sensors!.target;
    };
    expect(lock(300)).not.toBe(0);
    expect(lock(1400)).toBe(0);
  });

  it('that rides on the echo is lost when the radar looks away', () => {
    const fly = (away: boolean): boolean => {
      const { world, a, b } = pair('f16a', 'mig29', 14_000, { towards: true });
      press(a, { cycle: true });
      run(world, 3);
      expect(b.sensors!.painted).toBe(true);
      press(a, { launch: true });
      run(world, 1);
      if (away) a.command.aim = vec(0, 0, 1);
      run(world, 16);
      return b.lost;
    };
    expect(fly(false)).toBe(true);
    expect(fly(true)).toBe(false);
  });

  it('with a radar of its own needs nobody at the end, and the target hears it', () => {
    const { world, a, b } = pair('f35a', 'su27', 13_000, { towards: true });
    press(a, { cycle: true });
    run(world, 3);
    press(a, { launch: true });
    run(world, 0.5);
    a.command.aim = vec(0, 0, 1);
    let heard = false;
    run(world, 14, () => {
      heard ||= b.sensors!.chased;
    });
    expect(heard).toBe(true);
    expect(b.lost).toBe(true);
  });

  it('finds a stealthy aircraft only from close by', () => {
    const seen = (prey: AircraftId, hunter: AircraftId, away: number): boolean => {
      const { world, a } = pair(hunter, prey, away, { towards: true });
      press(a, { cycle: true });
      run(world, 1);
      return a.sensors!.target !== 0;
    };
    expect(seen('f16a', 'su27', 30_000)).toBe(true);
    expect(seen('f35a', 'su27', 30_000)).toBe(false);
    expect(seen('f35a', 'su27', 9000)).toBe(true);
  });
});

it('no missile flies faster than physics allows, and all of them come to an end', () => {
  for (const kind of MISSILE_IDS) {
    const { world, a } = pair('f16a', 'mig29', 6000);
    world.missiles.push({
      id: 900,
      kind,
      by: a.id,
      team: a.team,
      target: 0,
      at: vec(3000, 5000, 0),
      velocity: vec(0, 0, -260),
      age: 0,
      fooled: 0,
      memory: null,
    });
    let top = 0;
    run(world, MISSILES[kind].battery + 1, () => {
      for (const m of world.missiles) top = Math.max(top, length(m.velocity));
    });
    expect(top).toBeGreaterThan(700);
    expect(top).toBeLessThan(1500);
    expect(world.missiles).toHaveLength(0);
  }
});

it.each(['mig29', 'sbd3', 'spitfire1a'] as const)(
  'a bot that takes over a %s does not leave its brakes and wheels out',
  (type) => {
    const { world, a } = pair(type, 'f16a', 60_000, { height: 2000 });
    press(a, { brakes: true, gear: true, flaps: true });
    run(world, 12);
    expect([a.flight.brakes, a.flight.gear]).toEqual([1, 1]);
    world.handOver(a, 'bot');
    run(world, 8);
    expect([a.flight.brakes, a.flight.gear, a.flight.flaps]).toEqual([0, 0, 0]);
  },
);

describe('the lock of a radar missile', () => {
  /** Turns the nose away from the target and keeps it there. */
  const aside = (degrees: number) => {
    const p = pair('f35a', 'mig29', 20_000);
    const { world, a, b } = p;
    run(world, 0.5);
    const radar = AIRCRAFT.f35a.missiles!.findIndex(
      (l) => MISSILES[l.missile].guidance === 'active',
    );
    while (a.sensors!.chosen !== radar) {
      press(a, { cycle: true });
      run(world, 0.1);
      press(a, { cycle: false });
      run(world, 0.1);
    }
    run(world, 3);
    expect(a.sensors).toMatchObject({ target: b.id, lock: 1 });
    const angle = (degrees * Math.PI) / 180;
    b.flight.position.x = a.flight.position.x + Math.sin(angle) * 20_000;
    b.flight.position.z = a.flight.position.z - Math.cos(angle) * 20_000;
    run(world, 0.5);
    press(a, { launch: true });
    run(world, 1);
    return { ...p, missile: world.missiles[0] };
  };
  it('is complete as long as the missile can follow', () => {
    const { missile, b } = aside(50);
    expect(missile?.target).toBe(b.id);
  });
  it('stays, but does not let a missile go that would lose its target at once', () => {
    const { missile, a, b } = aside(66);
    expect(missile).toBeUndefined();
    expect(a.sensors!.target).toBe(b.id);
    expect(a.sensors!.lock).toBeGreaterThan(0.3);
    expect(a.sensors!.lock).toBeLessThan(1);
  });
});

describe('a bot looks out for the smoke of a heat seeker', () => {
  const { world, a, b } = pair('mig29', 'f16a', 6000);
  const pilot = createMind(1, [], 0, vec(), createRng(1));
  /** A missile seen from the bot, who flies north; numbers that every pilot would notice. */
  const spotted = (x: number, y: number, z: number, age: number, clear = 1, seen = 0): boolean => {
    const { x: px, y: py, z: pz } = a.flight.position;
    const missile: Missile = {
      ...{ id: 100, kind: 'aim9l', by: b.id, team: b.team, target: a.id, age, fooled: 0 },
      ...{ at: vec(px + x, py + y, pz + z), velocity: vec(-x, -y, -z), memory: null },
    };
    const sight = { sun: vec(0, 1, 0), clear: () => clear };
    const around = { now: 0, planes: world.planes, ground: GROUND, rng: createRng(1), things: [] };
    pilot.smoke = seen;
    return incoming(a, pilot, { ...around, missiles: [missile], sight }) !== null;
  };
  it('ahead and beside, while the motor burns', () => {
    expect(spotted(0, 0, -2500, 1)).toBe(true);
    expect(spotted(2500, 0, 0, 1)).toBe(true);
    expect(spotted(0, 0, -2500, 30)).toBe(false);
    // Once he has found it he does not let it out of his sight.
    expect(spotted(0, 0, -2500, 30, 1, 100)).toBe(true);
  });
  it('but not through his own aircraft, and not through a cloud', () => {
    expect(spotted(0, 0, 2500, 1)).toBe(false);
    expect(spotted(0, -2500, 0, 1)).toBe(false);
    expect(spotted(0, 0, -2500, 1, 0.1)).toBe(false);
  });
});

it('a pilot of a jet turns home while there is fuel left for it', () => {
  const { world, a } = pair('mig29', 'f16a', 9000, { towards: true });
  world.handOver(a, 'bot', 0.8);
  a.flight.fuel = AIRCRAFT.mig29.mass.fuel * 0.15;
  run(world, 20);
  expect(a.mind!.mode).toBe('home');
  expect(a.command.boost).toBe(false);
});

it('somebody without missiles gets none at home either', () => {
  const entry: Entry = {
    ...{ side: 'axis', type: 'mig29', pilot: 'player', unarmed: true },
    ...{ position: vec(0, 3000, 0), heading: 0, speed: 200 },
  };
  const world = new World({ seed: 1, ground: GROUND, entries: [entry] });
  const p = world.planes[0]!;
  expect(p.sensors!.left).toEqual([0, 0]);
  expect(sensorsFor(AIRCRAFT.mig29, p.unarmed)!.left).toEqual([0, 0]);
});

it('a battle with missiles repeats exactly', () => {
  const fight = (): unknown => {
    const entries = ([-1, 1] as const).flatMap((k) =>
      [0, 1].map((i): Entry => ({
        side: k < 0 ? 'allies' : 'axis',
        type: k < 0 ? 'f16a' : 'su27',
        pilot: 'bot',
        skill: 0.7,
        position: vec(i * 500, 5000, -k * 9000),
        heading: k < 0 ? 0 : Math.PI,
        speed: 260,
      })),
    );
    const world = new World({ seed: 11, ground: GROUND, entries });
    const events = run(world, 60);
    expect(events.some((e) => e.kind === 'launch')).toBe(true);
    expect(events.some((e) => e.kind === 'decoy')).toBe(true);
    return [world.planes.map((p) => [p.flight, p.sensors, p.damage]), world.missiles];
  };
  expect(fight()).toEqual(fight());
});
