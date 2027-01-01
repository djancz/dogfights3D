import { DEFAULT_MATCH, type MatchSetup } from '@df3d/match';
import { fromHeading, quat, vec } from '@df3d/shared';
import { idleCommand, type Plane } from '@df3d/sim';
import type { MatchView, SeatView } from '@df3d/net';
import { describe, expect, it } from 'vitest';
import { handsOff } from './hands-off.ts';
import { clockOf, matchHud, resultOfMatch, rowsOf } from './match-view.ts';
import type { Online, PlaneView, Session } from './session.ts';
import { Sorties } from './sorties.ts';
import { missionView } from './mission-view.ts';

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
  mayLeave: false,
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
  taken: 1,
  handed: 0,
  mayGoHome: false,
  delay: 41.7,
  lost: false,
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
    expect(matchHud({ ...down, lost: true }, 101, undefined, false, false).note).toMatch(/lost/);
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

describe('a battle with goals', () => {
  const story = {
    goals: [],
    radio: [],
    way: null,
    stage: 'action',
    field: 'Hawkinge',
    outcome: null,
    failure: null,
    landed: false,
  } as const;
  const crew = [seat(1, 1, { victories: 1 }), seat(2, 1, { player: 'Ada', destroyed: 3 })];

  it('counts what was destroyed on the ground, too', () => {
    const o = online(crew, { mode: 'mission' }, { stock: [], story });
    expect(rowsOf(o).map((r) => [r.name, r.victories, r.targets])).toEqual([
      ['Ada', 0, 3],
      ['Bot 1', 1, 0],
    ]);
    expect(rowsOf(online(crew)).map((r) => r.targets)).toEqual([null, null]);
    expect(matchHud(o, 100, undefined, false, false)).toMatchObject({ teams: [], rank: null });
  });

  it('a mission is accomplished or not, and offers the next aircraft until then', () => {
    const lost = [crew[0]!, seat(2, 1, { player: 'Ada', flying: false, back: 90 })];
    const hud = (table: object) =>
      matchHud(
        online(lost, { mode: 'mission' }, { stock: [], story, ...table }),
        100,
        undefined,
        false,
        false,
      );
    expect(hud({}).note).toBe('Press R to take over the next aircraft of the flight');
    expect(hud({ story: { ...story, outcome: 'won' } }).note).toBeNull();
    expect(hud({ end: { team: 1, why: 'goals' } }).result).toBe('Mission accomplished');
    expect(hud({ end: { team: 0, why: 'stock' } }).result).toBe('The mission has failed');
  });

  it('shows everybody what concerns his team', () => {
    const goal = (text: string, team?: number) => ({
      ...{ text, needed: true, state: 'open', now: 1, of: 4, guards: team === 2, shows: [] },
      ...(team === undefined ? {} : { team }),
    });
    const line = (text: string, team: number) => ({ from: 'Control', text, at: 99, team });
    const o = online(crew, { mode: 'assault' });
    const session = {
      time: 100,
      online: o,
      story: {
        ...story,
        field: '',
        goals: [goal('Attack', 1), goal('Defend', 2), goal('All')],
        radio: [line('Go!', 1), line('Stop them!', 2)],
        way: { name: 'Convoy', team: 1, x: 0, y: 0, z: 8000 },
      },
    } as unknown as Session;
    const own = { team: 1, status: 'flying' } as Plane;
    const view = missionView(session, own, vec(0, 0, 0))!;
    expect(view.goals.map((g) => g.text)).toEqual(['Attack', 'All']);
    expect(view.radio?.text).toBe('Go!');
    expect(view.pointer).toMatchObject({ name: 'Convoy', distance: 8000 });
    expect(
      missionView({ ...session, online: null }, { ...own, team: 2 }, vec())!.pointer,
    ).toBeNull();
    // Nobody needs a sign to a place he sees below him.
    expect(missionView(session, own, vec(0, 0, 7000))!.pointer).toBeNull();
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
    expect(s.advance(o({ taken: 2 }), 'flying', 0.1)).toBe('up');
    expect(s.asked).toBe(false);
  });

  it('takes over anew when a bot flew while the page hung, though nobody saw it', () => {
    const s = new Sorties();
    expect(s.advance(o({}), 'flying', 0.1)).toBe('up');
    expect(s.advance(o({ taken: 2 }), 'flying', 14)).toBe('up');
    expect(s.advance(o({ taken: 2 }), 'flying', 0.1)).toBeNull();
  });

  it('comes up in place of an open menu, too, but not when the mission is over', () => {
    const s = new Sorties();
    s.advance(o({}), 'paused', 0.1);
    expect(s.advance(lost, 'paused', 4)).toBe('down');
    const over = { ...lost, table: { ...lost.table!, story: { outcome: 'won' } } } as Online;
    expect(new Sorties().advance(over, 'flying', 4)).toBeNull();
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

describe('with a menu open', () => {
  const fly = (grounded: boolean, throttle: number): ReturnType<typeof idleCommand> => {
    const c = Object.assign(idleCommand(), { throttle: 0.3, roll: 1, firePrimary: true });
    const plane = { grounded, flight: { throttle } } as Plane;
    handsOff(c, { plane, position: vec(), attitude: fromHeading(quat(), Math.PI / 2, 0.6) });
    return c;
  };

  it('goes straight on and level, and holds its fire', () => {
    const c = fly(false, 0.2);
    expect(c).toMatchObject({ throttle: 0.85, roll: 0, firePrimary: false });
    expect(c.aim!.x).toBeCloseTo(1, 3);
    expect(c.aim!.y).toBeCloseTo(0.02, 2);
  });

  it('stands still on the ground, but does not break off a take-off', () => {
    expect(fly(true, 0).throttle).toBe(0);
    expect(fly(true, 0.3).throttle).toBe(0);
    expect(fly(true, 1).throttle).toBe(1);
    // Just over the edge of a deck it needs all it has.
    expect(fly(false, 1).throttle).toBe(1);
  });
});
