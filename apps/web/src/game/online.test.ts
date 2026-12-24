import { DEFAULT_MATCH, type MatchSetup } from '@df3d/match';
import type { MatchView, SeatView } from '@df3d/net';
import { describe, expect, it } from 'vitest';
import { clockOf, matchHud, resultOfMatch, rowsOf } from './match-view.ts';
import type { Online, PlaneView, Session } from './session.ts';
import { Sorties } from './sorties.ts';

const seat = (id: number, team: number, over: Partial<SeatView> = {}): SeatView => ({
  id,
  team,
  type: team === 2 ? 'bf109e4' : 'spitfire1a',
  start: 'air',
  bombs: false,
  player: null,
  away: false,
  plane: id,
  flying: true,
  back: 0,
  ready: false,
  victories: 0,
  destroyed: 0,
  losses: 0,
  ...over,
});

const online = (
  seats: SeatView[],
  setup: Partial<MatchSetup> = {},
  table: object = {},
): Online => ({
  setup: { ...DEFAULT_MATCH, ...setup },
  seatId: 2,
  table: {
    time: 100,
    left: 300,
    stock: [
      [1, 5],
      [2, 7],
    ],
    seats,
    end: null,
    ...table,
  } as MatchView,
  seat: seats.find((s) => s.id === 2) ?? null,
  flying: true,
  mayGoHome: false,
  delay: 41.7,
  silent: false,
});

describe('the table of an online battle', () => {
  const seats = [
    seat(1, 1, { victories: 1 }),
    seat(2, 1, { player: 'Ada' }),
    seat(3, 2, { victories: 4 }),
    seat(4, 2, { victories: 4, losses: 1, player: 'Bo' }),
  ];

  it('has the own team on top and the best first', () => {
    expect(rowsOf(online(seats)).map((r) => r.name)).toEqual(['Bot 1', 'Ada', 'Bot 3', 'Bo']);
    const solo = online(seats, { mode: 'free', target: 5 });
    expect(rowsOf(solo).map((r) => r.id)).toEqual([3, 4, 1, 2]);
    expect(matchHud(solo, 100, undefined, false, false)).toMatchObject({
      rank: 'Place 4 of 4, 0 of 5 victories',
      teams: [],
      table: null,
    });
    // Without bots empty places are nobody's.
    expect(rowsOf(online(seats, { bots: null })).map((r) => r.id)).toEqual([2, 4]);
  });

  it('says how long to wait, and who has won', () => {
    const down = online([seats[0]!, seat(2, 1, { player: 'Ada', flying: false, back: 104.2 })]);
    expect(matchHud(down, 101, undefined, true, false).note).toBe('Back in the air in 4 s');
    expect(matchHud(down, 109, undefined, true, false).note).toBe('Waiting for an aircraft');
    expect(matchHud(down, 101, undefined, false, false).note).toBe('Press R to fly again at once');
    expect(matchHud(online(seats), 101, undefined, false, false).note).toBeNull();
    expect(matchHud(online(seats), 101, undefined, false, false)).toMatchObject({
      teams: [
        { name: 'RAF', left: 5, friend: true },
        { name: 'Luftwaffe', left: 7, friend: false },
      ],
      clock: '4:59',
      delay: 42,
    });
    const over = online(seats, {}, { end: { team: 2, why: 'stock' } });
    expect(resultOfMatch(over)).toBe('Luftwaffe has won');
    expect(matchHud(over, 101, undefined, false, false).table).toHaveLength(4);
    expect(resultOfMatch(online(seats, {}, { end: { team: 0, why: 'time' } }))).toBe(
      'Nobody has won',
    );
    expect(clockOf(61.2)).toBe('1:02');
  });
});

describe('between two flights', () => {
  const o = (over: Partial<Online>): Online => ({ ...online([]), ...over });
  const lost = o({ flying: false, seat: seat(2, 1, { flying: false }) });

  it('the choice comes after a last look, unless the player has asked already', () => {
    const s = new Sorties();
    expect(s.advance(o({}), 'flying', 0.1)).toBe('up');
    expect(s.advance(o({}), 'flying', 0.1)).toBeNull();
    expect(s.advance(lost, 'flying', 3)).toBeNull();
    expect(s.advance(lost, 'flying', 1)).toBe('down');
    expect(s.advance(lost, 'waiting', 1)).toBeNull();
    s.asked = true;
    expect(s.advance(lost, 'flying', 1)).toBeNull();
    expect(s.advance(o({}), 'flying', 0.1)).toBe('up');
    expect(s.asked).toBe(false);
  });

  it('whoever leaves a menu open hands over to a bot, and is back at once', () => {
    const s = new Sorties();
    const own = o({});
    s.advance(own, 'paused', 3);
    expect(own.silent).toBe(false);
    s.advance(own, 'paused', 2);
    expect(own.silent).toBe(true);
    s.advance(own, 'flying', 0.02);
    expect(own.silent).toBe(false);
  });

  it('friends are watched meanwhile, players first', () => {
    const view = (id: number, team: number, pilot: string, status = 'flying'): PlaneView =>
      ({ plane: { id, team, pilot, status } }) as unknown as PlaneView;
    const all = [
      view(1, 2, 'player'),
      view(2, 1, 'player', 'falling'),
      view(3, 1, 'bot'),
      view(4, 1, 'player'),
    ];
    const session = { views: () => all, online: lost } as unknown as Session;
    const s = new Sorties();
    s.advance(lost, 'flying', 1);
    expect(s.watched(session, all[1])).toBe(all[1]);
    s.advance(lost, 'flying', 3);
    expect(s.watched(session, all[1])).toBe(all[3]);
    // Nobody jumps from one to the other while the first one flies.
    all.unshift(view(5, 1, 'player'));
    expect(s.watched(session, undefined)?.plane.id).toBe(4);
  });
});
