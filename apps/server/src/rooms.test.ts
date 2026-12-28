import { DEFAULT_MATCH, type MatchSetup } from '@df3d/match';
import { VERSION, type RoomView, type ServerMessage } from '@df3d/net';
import { expect, it } from 'vitest';
import { Rooms, type Limits } from './rooms.ts';
import { loadLands } from './land.ts';

const lands = await loadLands();

const open = (limits: Partial<Limits> = {}): Rooms =>
  new Rooms(lands, { rooms: 3, roomsEach: 2, playersEach: 12, lists: true, ...limits });

/** `back` is the key of a place somebody had with another connection. */
function player(
  rooms: Rooms,
  id: number,
  name = `Pilot ${id}`,
  { address = `192.0.2.${id}`, back = '' } = {},
) {
  const mail: ServerMessage[] = [];
  let snapshots = 0;
  let closed: string | null = null;
  rooms.connect(id, {
    address,
    tell: (m) => void mail.push(m),
    send: () => void snapshots++,
    close: (why) => {
      closed = why;
    },
  });
  const say = (m: object): boolean => rooms.receive(id, JSON.stringify(m));
  say({ t: 'hello', version: VERSION, name, back });
  return {
    say,
    mail,
    closed: () => closed,
    snapshots: () => snapshots,
    why: (): string | undefined =>
      (mail.findLast((m) => m.t === 'refused') as { why: string } | undefined)?.why,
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
  const rooms = open();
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
  const rooms = open();
  const ada = player(rooms, 1);
  ada.say({ t: 'create', open: false, setup: SMALL });
  ada.say({ t: 'begin' });
  run(rooms, 1);
  const bo = player(rooms, 2);
  bo.say({ t: 'join', code: ada.room().code });
  expect(bo.last('battle')!.seat).toBeGreaterThan(0);
  run(rooms, 0.5);
  expect(bo.snapshots()).toBe(10);
  ada.say({ t: 'quit' });
  expect(bo.room()).toMatchObject({ founder: 2, stage: 'battle' });
  run(rooms, 1);
  bo.say({ t: 'quit' });
  expect(rooms.counts).toEqual({ rooms: 0, players: 0, battles: 0 });
});

it('players fly a mission together, as many as it has places', () => {
  const rooms = open();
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
  const rooms = open({ rooms: 1 });
  const old = player(rooms, 1);
  old.say({ t: 'hello', version: VERSION - 1, name: 'Old' });
  expect(old.why()).toBe('outdated');
  const nobody = player(rooms, 2, '<i>');
  expect(nobody.why()).toBe('name');
  expect(player(rooms, 6, 'K0kot').why()).toBe('rude');
  nobody.say({ t: 'create', setup: SMALL });
  expect(rooms.counts.rooms).toBe(0);

  const ada = player(rooms, 3);
  ada.say({ t: 'create', open: false, setup: { ...SMALL, mode: 'free', planes: 2 } });
  const [bo, cy] = [player(rooms, 4), player(rooms, 5)];
  bo.say({ t: 'join', code: 'ZZZZZ' });
  expect(bo.why()).toBe('unknown');
  bo.say({ t: 'create', setup: SMALL });
  expect(bo.why()).toBe('busy');
  bo.say({ t: 'join', code: ada.room().code });
  cy.say({ t: 'join', code: ada.room().code });
  expect(cy.why()).toBe('full');
  ada.say({ t: 'setup', setup: { ...SMALL, planes: 1 } });
  expect(ada.why()).toBeUndefined();
  cy.say({ t: 'quit' });
  expect(ada.room().members.length).toBe(2);
});

it('nonsense is noticed', () => {
  const rooms = open({ rooms: 1 });
  const ada = player(rooms, 1);
  expect(rooms.receive(1, 'x')).toBe(false);
  expect(rooms.receive(1, new Uint8Array([1, 2, 3]))).toBe(true);
  ada.say({ t: 'create', setup: SMALL });
  ada.say({ t: 'begin' });
  expect(rooms.receive(1, new Uint8Array([1, 2, 3]))).toBe(false);
  expect(rooms.receive(1, new Uint8Array())).toBe(false);
  expect(rooms.receive(99, '{"t":"quit"}')).toBe(false);
});

it('keeps the place of a player whose connection is lost, and a bot flies meanwhile', () => {
  const rooms = open();
  const [ada, bo] = [player(rooms, 1, 'Ada'), player(rooms, 2, 'Bo')];
  ada.say({ t: 'create', open: false, setup: SMALL });
  bo.say({ t: 'join', code: ada.room().code });
  ada.say({ t: 'begin' });
  run(rooms, 1);
  const { seat } = bo.last('battle')!;
  const place = () => ada.last('match')!.match.seats.find((s) => s.id === seat)!;
  const { plane } = place();

  rooms.disconnect(2);
  run(rooms, 20);
  expect(ada.room().members[1]).toMatchObject({ name: 'Bo', away: true });
  expect(place()).toMatchObject({ player: 'Bo', away: true });

  // The key opens the way back, whatever the address is now.
  const { key } = bo.last('welcome')!;
  const again = player(rooms, 3, 'Bo', { address: '198.51.100.1', back: key });
  expect(again.last('welcome')).toMatchObject({ id: 2, back: true, key });
  expect(again.last('battle')).toMatchObject({ seat });
  expect(again.mail.at(-1)).toMatchObject({ t: 'room', room: { stage: 'battle' } });
  run(rooms, 1);
  expect(again.snapshots()).toBe(20);
  expect(place()).toMatchObject({ player: 'Bo', away: false });
  if (place().losses === 0) expect(place().plane).toBe(plane);
  expect(ada.room().members[1]!.away).toBe(false);
  expect(rooms.counts.players).toBe(2);
});

it('a place is not kept for ever, and a key opens nothing else', () => {
  const rooms = open();
  const [ada, bo] = [player(rooms, 1, 'Ada'), player(rooms, 2, 'Bo')];
  ada.say({ t: 'create', open: false, setup: SMALL });
  bo.say({ t: 'join', code: ada.room().code });
  rooms.disconnect(1);
  run(rooms, 50);
  expect(bo.room()).toMatchObject({ founder: 1, members: [{ away: true }, { away: false }] });
  run(rooms, 12);
  expect(bo.room()).toMatchObject({ founder: 2, members: [{ name: 'Bo' }] });
  const late = player(rooms, 3, 'Ada', { back: ada.last('welcome')!.key });
  expect(late.last('welcome')).toMatchObject({ id: 3, back: false });
  expect(late.last('room')).toBeUndefined();
  // Nobody comes back to a room that is empty.
  rooms.disconnect(2);
  run(rooms, 62);
  expect(rooms.counts).toEqual({ rooms: 0, players: 0, battles: 0 });
});

it('a second window takes the place over from the first', () => {
  const rooms = open();
  const ada = player(rooms, 1, 'Ada');
  ada.say({ t: 'create', open: false, setup: SMALL });
  const next = player(rooms, 2, 'Ada', { back: ada.last('welcome')!.key });
  expect(ada.closed()).toBe('moved');
  // The end of the old connection arrives later and changes nothing.
  rooms.disconnect(1);
  expect(next.room().members).toMatchObject([{ id: 1, name: 'Ada', away: false }]);
  next.say({ t: 'begin' });
  expect(rooms.counts).toEqual({ rooms: 1, players: 1, battles: 1 });
  // Whoever has another room by now leaves it.
  const third = player(rooms, 3);
  third.say({ t: 'create', open: false, setup: SMALL });
  const { key } = ada.last('welcome')!;
  third.say({ t: 'hello', version: VERSION, name: 'Ada', back: key });
  expect(next.closed()).toBe('moved');
  expect(rooms.counts).toEqual({ rooms: 1, players: 1, battles: 1 });
});

it('the founder sends somebody away for good', () => {
  const rooms = open();
  const ada = player(rooms, 1, 'Ada');
  ada.say({ t: 'create', open: true, setup: SMALL });
  const { code } = ada.room();
  const bo = player(rooms, 2, 'Bo');
  const cy = player(rooms, 3, 'Cy', { address: '192.0.2.1' });
  bo.say({ t: 'join', code });
  cy.say({ t: 'join', code });
  bo.say({ t: 'remove', id: 3 });
  ada.say({ t: 'remove', id: 1 });
  expect(ada.room().members.length).toBe(3);
  ada.say({ t: 'begin' });
  ada.say({ t: 'remove', id: 2 });
  ada.say({ t: 'remove', id: 3 });
  expect([bo.why(), cy.why()]).toEqual(['removed', 'removed']);
  expect(bo.mail.at(-1)).toEqual({ t: 'left' });
  expect(ada.room().members.length).toBe(1);
  const again = player(rooms, 4, 'Bob', { address: '192.0.2.2' });
  again.say({ t: 'join', code });
  expect(again.why()).toBe('removed');
  // Cy plays behind the same router as the founder, whom nobody can shut out.
  const home = player(rooms, 5, 'Di', { address: '192.0.2.1' });
  home.say({ t: 'join', code });
  expect(home.room().members.length).toBe(2);
});

it('shows open rooms to everybody, unless the owner does not want that', () => {
  const rooms = open();
  const [ada, bo, cy] = [player(rooms, 1), player(rooms, 2), player(rooms, 3)];
  ada.say({ t: 'create', open: true, setup: SMALL });
  ada.say({ t: 'begin' });
  bo.say({ t: 'create', open: false, setup: SMALL });
  cy.say({ t: 'create', open: true, setup: { ...SMALL, mode: 'mission', mission: 'patrol' } });
  const { rooms: list } = rooms.list;
  expect(list).toMatchObject([
    { code: cy.room().code, setup: { mode: 'mission' }, stage: 'lobby', players: 1, places: 2 },
    { code: ada.room().code, setup: { mode: 'team' }, stage: 'battle', players: 1, places: 4 },
  ]);
  expect(list![0]!.name).toMatch(/^[A-Z][A-Za-z-]+ \d{1,3}$/);
  expect(JSON.stringify(list)).not.toContain('Pilot');
  bo.say({ t: 'setup', open: true, setup: SMALL });
  expect(rooms.list.rooms!.length).toBe(3);

  const quiet = open({ lists: false });
  const di = player(quiet, 1);
  expect(di.last('welcome')!.lists).toBe(false);
  di.say({ t: 'create', open: true, setup: SMALL });
  di.say({ t: 'setup', open: true, setup: SMALL });
  expect(di.room().open).toBe(false);
  expect(quiet.list).toEqual({ rooms: null });
});

it('one address cannot take everything', () => {
  const rooms = open({ rooms: 6, playersEach: 4 });
  const address = '192.0.2.1';
  const [a, b, c] = [1, 2, 3].map((id) => player(rooms, id, 'Ada', { address }));
  a!.say({ t: 'create', setup: SMALL });
  b!.say({ t: 'create', setup: SMALL });
  c!.say({ t: 'create', setup: SMALL });
  expect(c!.why()).toBe('crowd');
  // Whoever opens another room gives up the first.
  a!.say({ t: 'create', setup: SMALL });
  expect(a!.why()).toBeUndefined();
  player(rooms, 4, 'Ada', { address });
  expect(player(rooms, 5, 'Ada', { address }).why()).toBe('crowd');
  expect(player(rooms, 6, 'Bo').last('welcome')).toBeDefined();
});

it('places kept for lost players count for their address', () => {
  const rooms = open({ rooms: 6, playersEach: 3, roomsEach: 6 });
  const address = '192.0.2.9';
  const ada = player(rooms, 1);
  ada.say({ t: 'create', setup: { ...SMALL, planes: 8 } });
  const { code } = ada.room();
  const why = Array.from({ length: 6 }, (_, i) => {
    const p = player(rooms, 10 + i, 'Bo', { address });
    p.say({ t: 'join', code });
    rooms.disconnect(10 + i);
    return p.why();
  });
  expect(why).toEqual([undefined, undefined, undefined, 'crowd', 'crowd', 'crowd']);
  expect(ada.room().members).toHaveLength(4);
  run(rooms, 62);
  expect(ada.room().members).toHaveLength(1);
});

it('closes what nobody uses', () => {
  const rooms = open();
  const [ada, bo] = [player(rooms, 1), player(rooms, 2)];
  ada.say({ t: 'create', setup: SMALL });
  run(rooms, 25);
  expect([ada.closed(), bo.closed()]).toEqual([null, 'useless']);
  run(rooms, 15 * 60);
  ada.say({ t: 'wish', wish: { bombs: true } });
  run(rooms, 15 * 60);
  expect(rooms.counts.rooms).toBe(1);
  run(rooms, 6 * 60);
  expect(ada.why()).toBe('idle');
  expect(rooms.counts.rooms).toBe(0);
});

it('calls on the radio do not drown everything else', () => {
  const rooms = open();
  const ada = player(rooms, 1);
  ada.say({ t: 'create', setup: SMALL });
  ada.say({ t: 'begin' });
  for (let i = 0; i < 10; i++) ada.say({ t: 'call', call: 'help' });
  run(rooms, 1);
  ada.say({ t: 'call', call: 'yes' });
  expect(ada.mail.filter((m) => m.t === 'call').length).toBe(2);
});

it('tells nobody else who takes a nuclear bomb along, and gives only what was allowed', () => {
  const rooms = open();
  const ada = player(rooms, 1, 'Ada');
  const bo = player(rooms, 2, 'Bo');
  const setup: MatchSetup = { ...SMALL, year: 1989, altitude: 4000, nuclear: 'tactical' };
  ada.say({ t: 'create', open: false, setup });
  bo.say({ t: 'join', code: ada.room().code });
  const special = { weapon: 'b61', kt: 10 };
  ada.say({ t: 'wish', wish: { team: 1, type: 'f16a', special } });
  bo.say({ t: 'wish', wish: { team: 2, special } });
  const seen = (p: typeof ada) => p.room().members.map((m) => m.special);
  expect(seen(ada)).toEqual([special, null]);
  expect(seen(bo)[0]).toBeNull();
  ada.say({ t: 'begin' });
  run(rooms, 1);
  // One of two is taken, by Ada; the aircraft of Bo never carried a B61.
  expect(bo.last('match')!.match.nukes).toEqual([
    [1, 1],
    [2, 2],
  ]);
  expect(JSON.stringify(bo.last('match'))).not.toContain('b61');
});
