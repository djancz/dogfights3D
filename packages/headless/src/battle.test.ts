import { AIRCRAFT } from '@df3d/aircraft';
import { vec } from '@df3d/shared';
import { idleCommand, World, type BattleEvent, type Entry } from '@df3d/sim';
import { LEVEL_GROUND } from '@df3d/world';
import { describe, expect, it } from 'vitest';
import { duel } from './duel.ts';

const target = (over: Partial<Entry> = {}): Entry => ({
  side: 'axis',
  type: 'bf109e4',
  pilot: 'player',
  position: vec(0, 3000, -220),
  heading: 0,
  speed: 110,
  ...over,
});
const shooter = (over: Partial<Entry> = {}): Entry => ({
  side: 'allies',
  type: 'spitfire1a',
  pilot: 'player',
  position: vec(0, 3000, 0),
  heading: 0,
  speed: 110,
  ...over,
});

function run(world: World, seconds: number): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let i = 0; i < seconds * 120; i++) {
    world.step();
    events.push(...world.drainEvents());
  }
  return events;
}

/** Two planes flying straight, one behind the other; the rear one holds the trigger. */
function pursuit(rear: Entry, front: Entry, seconds: number) {
  const world = new World({ seed: 5, ground: LEVEL_GROUND, entries: [rear, front] });
  for (const p of world.planes)
    world.command(p.id, {
      ...idleCommand(),
      aim: vec(0, 0.035, -1),
      throttle: 0.7,
      firePrimary: p.id === 1,
      fireSecondary: p.id === 1,
    });
  return { world, events: run(world, seconds) };
}

describe('guns', () => {
  it('hit what flies in front of the sight and spend ammunition', () => {
    const { world, events } = pursuit(shooter(), target(), 4);
    const hits = events.filter((e) => e.kind === 'hit');
    expect(hits.length).toBeGreaterThan(30);
    expect(hits.every((e) => e.kind === 'hit' && e.plane === 2)).toBe(true);
    const spent = 2400 - world.planes[0]!.rounds.reduce((a, b) => a + b, 0);
    expect(spent).toBeGreaterThan(500);
    expect(spent).toBeLessThan(700);
  });

  it('bring an aircraft down and credit the victory', () => {
    // Long enough for a fire to do its work.
    const { world, events } = pursuit(shooter(), target(), 26);
    const lost = events.find((e) => e.kind === 'lost');
    expect(lost).toMatchObject({ plane: 2, by: 1 });
    expect(world.planes[0]!.victories).toBe(1);
    expect(world.remaining('axis')).toBe(0);
  });

  it('do not reach a target far to the side', () => {
    const { events } = pursuit(shooter(), target({ position: vec(120, 3000, -220) }), 3);
    expect(events.some((e) => e.kind === 'hit')).toBe(false);
  });
});

describe('damage', () => {
  it('a leaking radiator stops the engine after a while', () => {
    const world = new World({ seed: 1, ground: LEVEL_GROUND, entries: [shooter()] });
    const p = world.planes[0]!;
    world.command(1, { ...idleCommand(), aim: vec(0, 0.03, -1) });
    p.damage.coolantLeak = 0.05;
    run(world, 25);
    expect(p.flight.coolant).toBe(0);
    expect(p.flight.health.engines[0]).toBeGreaterThan(0.8);
    run(world, 160);
    expect(p.flight.health.engines[0]).toBeLessThan(0.4);
  });

  it('a pilot can jump and the aircraft counts as lost', () => {
    const world = new World({ seed: 1, ground: LEVEL_GROUND, entries: [shooter()] });
    world.command(1, { ...idleCommand(), bailOut: true });
    const events = run(world, 1);
    expect(events.map((e) => e.kind)).toEqual(expect.arrayContaining(['lost', 'bailout']));
    expect(world.planes[0]!.status).toBe('falling');
  });
});

describe('a battle of bots', () => {
  it('repeats exactly from the same seed', () => {
    const a = { type: 'spitfire1a', count: 2, skill: 0.5 } as const;
    const b = { type: 'bf109e4', count: 2, skill: 0.5 } as const;
    expect(duel(a, b, 3, 70)).toEqual(duel(a, b, 3, 70));
  });

  it('gunners of a bomber formation defend themselves', () => {
    const r = duel(
      { type: 'spitfire1a', count: 2, skill: 0.5 },
      { type: 'he111h3', count: 3, skill: 0.6 },
      2,
      150,
    );
    expect(r.causes['hit leftWing']).toBeGreaterThan(5);
    expect(AIRCRAFT.he111h3.turrets.length).toBe(5);
    expect(r.shots).toBeGreaterThan(300);
  });
});
