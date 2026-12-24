import { AIRCRAFT, FIGHTER_IDS } from '@df3d/aircraft';
import { distance } from '@df3d/shared';
import { LEVEL_GROUND } from '@df3d/world';
import { expect, it } from 'vitest';
import { battleEntries, DEFAULT_BATTLE } from './quick-battle.ts';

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
  expect(e.some((x) => x.type === 'spitfire1a' && x.side === 'allies')).toBe(true);
});

it('meets only aircraft of its own year', () => {
  for (const aircraft of FIGHTER_IDS) {
    const e = battleEntries({ ...DEFAULT_BATTLE, aircraft, friends: 2, fighters: 3 }, ground, 1);
    expect(e.length).toBe(6);
    for (const x of e) expect(AIRCRAFT[x.type].year).toBe(AIRCRAFT[aircraft].year);
  }
});

it('gives height to the side that has the advantage', () => {
  const y = (start: 'advantage' | 'bounced'): number => {
    const e = battleEntries({ ...DEFAULT_BATTLE, start }, ground, 1);
    return e[0]!.position.y - e.find((x) => x.side === 'axis')!.position.y;
  };
  expect(y('advantage')).toBeGreaterThan(300);
  expect(y('bounced')).toBeLessThan(-300);
});
