import { DEFAULT_MATCH, type MatchSetup } from '@df3d/match';
import { VERSION, type RoomView, type ServerMessage } from '@df3d/net';
import { expect, it } from 'vitest';
import type { Person } from './room.ts';
import { Rooms } from './rooms.ts';
import { loadLand } from './land.ts';

const land = await loadLand();

function player(rooms: Rooms, id: number, name = `Pilot ${id}`) {
  const mail: ServerMessage[] = [];
  let snapshots = 0;
  const person: Person = {
    id,
    name: '',
    room: null,
    tell: (m) => void mail.push(m),
    send: () => void snapshots++,
  };
  rooms.connect(person);
  const say = (m: object): boolean => rooms.receive(id, JSON.stringify(m));
  say({ t: 'hello', version: VERSION, name });
  return {
    say,
    mail,
    person,
    snapshots: () => snapshots,
    last: <T extends ServerMessage['t']>(t: T) =>
      mail.findLast((m) => m.t === t) as Extract<ServerMessage, { t: T }> | undefined,
    room: (): RoomView => (mail.findLast((m) => m.t === 'room') as { room: RoomView }).room,
  };
}

const run = (rooms: Rooms, seconds: number): void => {
  for (let i = 0; i < seconds * 120; i++) rooms.step();
};
const SMALL: MatchSetup = { ...DEFAULT_MATCH, planes: 2, guns: false };

it('players meet in a room, fight, and are back in the room', () => {
  const rooms = new Rooms(land, 3);
  const ada = player(rooms, 1, 'Ada');
  const bo = player(rooms, 2, 'Ada');
  expect(ada.last('welcome')).toMatchObject({ id: 1 });
  ada.say({ t: 'create', open: false, setup: SMALL });
  const { code } = ada.room();
  bo.say({ t: 'join', code: code.toLowerCase() });
  expect(ada.room().members.map((m) => m.name)).toEqual(['Ada', 'Ada 2']);
  bo.say({ t: 'wish', wish: { team: 2 } });
  expect(ada.room().members[1]).toMatchObject({ team: 2, type: 'bf109e4' });

  // Only the founder decides.
  bo.say({ t: 'begin' });
  expect(rooms.counts.battles).toBe(0);
  ada.say({ t: 'begin' });
  expect(rooms.counts).toEqual({ rooms: 1, players: 2, battles: 1 });
  expect(bo.last('battle')!.seat).toBeGreaterThan(2);
  run(rooms, 1);
  expect(ada.snapshots()).toBe(20);
  const table = ada.last('match')!.match;
  expect(table.seats.filter((s) => s.player).map((s) => [s.player, s.team])).toEqual([
    ['Ada', 1],
    ['Ada 2', 2],
  ]);

  // A call reaches friends only.
  bo.say({ t: 'call', call: 'help' });
  expect(bo.last('call')).toMatchObject({ call: 'help' });
  expect(ada.last('call')).toBeUndefined();

  ada.say({ t: 'stop' });
  expect(bo.room().stage).toBe('lobby');
  expect(rooms.counts.battles).toBe(0);
});

it('somebody may join a battle that goes on, and the founder may leave it', () => {
  const rooms = new Rooms(land, 3);
  const ada = player(rooms, 1);
  ada.say({ t: 'create', open: false, setup: SMALL });
  ada.say({ t: 'begin' });
  run(rooms, 1);
  const bo = player(rooms, 2);
  bo.say({ t: 'join', code: ada.room().code });
  expect(bo.last('battle')!.seat).toBeGreaterThan(0);
  run(rooms, 0.5);
  expect(bo.snapshots()).toBe(10);
  rooms.disconnect(1);
  expect(bo.room()).toMatchObject({ founder: 2, stage: 'battle' });
  run(rooms, 1);
  bo.say({ t: 'quit' });
  expect(rooms.counts).toEqual({ rooms: 0, players: 0, battles: 0 });
});

it('players fly a mission together, as many as it has places', () => {
  const rooms = new Rooms(land, 3);
  const [ada, bo, cy] = [player(rooms, 1, 'Ada'), player(rooms, 2, 'Bo'), player(rooms, 3, 'Cy')];
  const patrol = { ...DEFAULT_MATCH, mode: 'mission', mission: 'patrol' };
  ada.say({ t: 'create', open: false, setup: { ...DEFAULT_MATCH, planes: 2 } });
  const { code } = ada.room();
  bo.say({ t: 'join', code });
  bo.say({ t: 'wish', wish: { team: 2 } });
  ada.say({ t: 'setup', setup: patrol });
  // Both fly for the same side now, whatever one of them has chosen before.
  expect(ada.room()).toMatchObject({
    setup: { mode: 'mission', planes: 2, weather: 'scattered' },
    members: [{ team: null }, { team: null, type: 'spitfire1a' }],
  });
  cy.say({ t: 'join', code });
  expect(cy.last('refused')?.why).toBe('full');
  ada.say({ t: 'begin' });
  run(rooms, 3);
  const { match } = bo.last('match')!;
  expect(match.seats.map((s) => [s.player, s.team])).toEqual([
    ['Ada', 1],
    ['Bo', 1],
  ]);
  expect(match.stock).toEqual([]);
  expect(match.story).toMatchObject({ stage: 'action', field: 'Hawkinge', outcome: null });
  expect(match.story!.goals.map((g) => g.needed)).toEqual([true, false]);
  expect(match.story!.radio.length).toBe(1);
});

it('says why something cannot be done', () => {
  const rooms = new Rooms(land, 1);
  const why = (p: ReturnType<typeof player>): string | undefined => p.last('refused')?.why;
  const old = player(rooms, 1);
  old.say({ t: 'hello', version: VERSION - 1, name: 'Old' });
  expect(why(old)).toBe('outdated');
  const nobody = player(rooms, 2, '<i>');
  expect(why(nobody)).toBe('name');
  nobody.say({ t: 'create', setup: SMALL });
  expect(rooms.counts.rooms).toBe(0);

  const ada = player(rooms, 3);
  ada.say({ t: 'create', open: false, setup: { ...SMALL, mode: 'free', planes: 2 } });
  const [bo, cy] = [player(rooms, 4), player(rooms, 5)];
  bo.say({ t: 'join', code: 'ZZZZZ' });
  expect(why(bo)).toBe('unknown');
  bo.say({ t: 'create', setup: SMALL });
  expect(why(bo)).toBe('busy');
  bo.say({ t: 'join', code: ada.room().code });
  cy.say({ t: 'join', code: ada.room().code });
  expect(why(cy)).toBe('full');
  ada.say({ t: 'setup', setup: { ...SMALL, planes: 1 } });
  expect(why(ada)).toBeUndefined();
  cy.say({ t: 'quit' });
  expect(ada.room().members.length).toBe(2);
});

it('nonsense is noticed', () => {
  const rooms = new Rooms(land, 1);
  const ada = player(rooms, 1);
  expect(rooms.receive(1, 'x')).toBe(false);
  expect(rooms.receive(1, new Uint8Array([1, 2, 3]))).toBe(true);
  ada.say({ t: 'create', setup: SMALL });
  ada.say({ t: 'begin' });
  expect(rooms.receive(1, new Uint8Array([1, 2, 3]))).toBe(false);
  expect(rooms.receive(1, new Uint8Array())).toBe(false);
  expect(rooms.receive(99, '{"t":"quit"}')).toBe(false);
});
