import { TARGETS } from '@df3d/aircraft';
import { theatre } from '@df3d/campaign';
import { idleCommand } from '@df3d/sim';
import type { Ground } from '@df3d/world';
import { expect, it } from 'vitest';
import type { Flight } from './flights.ts';
import { epilogue, outcomeOf } from './outcome.ts';
import { DEFAULT_BATTLE } from './quick-battle.ts';
import { carrierEntries } from './quick-carriers.ts';
import { LocalSession } from './session.ts';

const SEA: Ground = {
  map: 'stewart',
  height: () => 0,
  isWater: () => true,
  isBlocked: () => false,
  fields: [],
  halfWidth: 40_000,
  halfDepth: 40_000,
};
const battle = {
  ...DEFAULT_BATTLE,
  year: 1942,
  map: 'stewart',
  aircraft: 'b5n2',
  friends: 0,
  fighters: 0,
  bombers: 0,
} as const;
const flight: Flight = { kind: 'battle', battle };

const begin = () => {
  const session = new LocalSession({
    seed: 1,
    ground: SEA,
    things: theatre(SEA, { guns: false, convoy: true }),
    entries: carrierEntries(battle, 1),
  });
  return { session, own: session.world.plane(session.playerId)! };
};

it('a torpedo that has broken up wins nothing, one that has hit does', () => {
  const { session, own } = begin();
  // From three thousand metres it cannot last.
  while (session.time < 40 && (own.bombs > 0 || session.bombs.length > 0))
    session.advance(1 / 120, { ...idleCommand(), dropBomb: true });
  expect(own).toMatchObject({ bombs: 0, status: 'flying' });
  expect(session.things.every((t) => t.damage === 0)).toBe(true);
  expect(epilogue(flight, session, own)).toBeNull();
  const ship = session.things.find((t) => t.kind === 'enterprise')!;
  ship.by[own.id] = 5200;
  expect(epilogue(flight, session, own)).toBeGreaterThan(0);
  expect(outcomeOf(flight, session, own).kind).toBe('won');
});

it('the battle ends with the first carrier that goes down', () => {
  for (const [kind, end] of [
    ['enterprise', 'won'],
    ['shokaku', 'sunk'],
  ] as const) {
    const { session, own } = begin();
    expect(TARGETS[kind].deck).toBeDefined();
    session.things.find((t) => t.kind === kind)!.status = 'destroyed';
    expect(epilogue(flight, session, own)).toBeGreaterThan(0);
    expect(outcomeOf(flight, session, own).kind).toBe(end);
    // Whoever has been shot down reads that, whatever became of the ship.
    if (end !== 'sunk') continue;
    own.status = 'gone';
    expect(outcomeOf(flight, session, own).kind).toBe('lost');
  }
});
