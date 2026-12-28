import { AIRCRAFT, FIGHTER_IDS, flewIn, PLAYER_IDS } from '@df3d/aircraft';
import { distance } from '@df3d/shared';
import { LEVEL_GROUND } from '@df3d/world';
import { expect, it } from 'vitest';
import { battleEntries, bombersAgainst, DEFAULT_BATTLE, yearOf } from './quick-battle.ts';

const ground = LEVEL_GROUND;

it('puts exactly one player in front and everybody apart from each other', () => {
  const e = battleEntries({ ...DEFAULT_BATTLE, friends: 3, fighters: 4, bombers: 5 }, ground, 1);
  expect(e.length).toBe(13);
  expect(e.filter((x) => x.pilot === 'player').length).toBe(1);
  expect(e[0]!.pilot).toBe('player');
  for (const a of e)
    for (const b of e) if (a !== b) expect(distance(a.position, b.position)).toBeGreaterThan(30);
});

it('fights against the other side whatever the player flies', () => {
  const e = battleEntries({ ...DEFAULT_BATTLE, aircraft: 'bf109e4' }, ground, 1);
  expect(e[0]!.side).toBe('axis');
  const others = e.filter((x) => x.side === 'allies').map((x) => x.type);
  expect(others.length).toBeGreaterThan(0);
  for (const type of others) expect(['spitfire1a', 'hurricane1']).toContain(type);
});

it('meets only aircraft of its own year', () => {
  for (const aircraft of PLAYER_IDS) {
    const e = battleEntries({ ...DEFAULT_BATTLE, aircraft, friends: 2, fighters: 3 }, ground, 1);
    expect(e.length).toBe(6);
    for (const x of e) expect(flewIn(AIRCRAFT[x.type], AIRCRAFT[aircraft].year)).toBe(true);
  }
});

it('takes a chosen year only when the aircraft flew then', () => {
  expect(yearOf({ aircraft: 'f16a' })).toBe(1989);
  expect(yearOf({ aircraft: 'f16a', year: 2020 })).toBe(2020);
  expect(yearOf({ aircraft: 'spitfire1a', year: 1989 })).toBe(1940);
});

it('gives height to the side that has the advantage', () => {
  const y = (start: 'advantage' | 'bounced'): number => {
    const e = battleEntries({ ...DEFAULT_BATTLE, start }, ground, 1);
    return e[0]!.position.y - e.find((x) => x.side === 'axis')!.position.y;
  };
  expect(y('advantage')).toBeGreaterThan(300);
  expect(y('bounced')).toBeLessThan(-300);
});

it('gives a dive bomber an escort of fighters, and its bomb', () => {
  const b = { ...DEFAULT_BATTLE, aircraft: 'sbd3', friends: 3, fighters: 2, bombs: true } as const;
  const e = battleEntries(b, ground, 1);
  expect(e.map((x) => x.type).slice(0, 4)).toEqual(['sbd3', 'f4f4', 'f4f4', 'f4f4']);
  for (const x of e.slice(4)) expect(['a6m2', 'ki43']).toContain(x.type);
  expect(e[0]).toMatchObject({ pilot: 'player', bombs: true });
  expect(e.slice(1).every((x) => !x.bombs)).toBe(true);
});

it('sends the bombers of the year against the target of their side', () => {
  expect(FIGHTER_IDS.map((id) => bombersAgainst(id))).toEqual(
    FIGHTER_IDS.map((id) => {
      if (id === 'f4f4' || id === 'f4u1') return 'g4m1';
      return id === 'spitfire1a' || id === 'hurricane1' ? 'he111h3' : null;
    }),
  );
  const goal = (aircraft: 'spitfire1a' | 'f4f4', map: 'dover' | 'guadalcanal') =>
    battleEntries({ ...DEFAULT_BATTLE, aircraft, bombers: 1 }, { ...ground, map }, 1).at(-1)!
      .orders;
  expect(goal('spitfire1a', 'dover')).toEqual({ group: 'convoy', how: 'level' });
  expect(goal('f4f4', 'guadalcanal')).toEqual({ group: 'field Henderson Field', how: 'level' });
});
