import { TEAM, TICK_RATE } from '@df3d/sim';
import {
  hasSides,
  mapOfMatch,
  Match,
  placesOf,
  typesFor,
  type MatchSetup,
  type Seat,
} from '@df3d/match';
import {
  BattleHost,
  MOST_PLAYERS,
  SNAPSHOT_EVERY,
  viewOf,
  type ClientMessage,
  type Member,
  type Refusal,
  type RoomEntry,
  type RoomView,
  type ServerMessage,
} from '@df3d/net';
import { MAPS, skyOver } from '@df3d/world';
import type { Lands } from './land.ts';

/** One connection. */
export interface Wire {
  /** Where it comes from; kept only as long as it matters for the limits. */
  readonly address: string;
  tell(m: ServerMessage): void;
  send(bytes: Uint8Array): void;
  /** `moved` = somebody goes on with another connection. */
  close(why: 'moved' | 'useless'): void;
}

/** Somebody who plays; stays the same when one connection is lost and another one made. */
export class Person {
  readonly id: number;
  /** Known only to this player: it opens the way back to his place. */
  readonly key: string;
  name = '';
  room: Room | null = null;
  /** null = the connection is lost. */
  wire: Wire | null;
  address: string;
  /** Step at which the connection was lost, or since when there is no room. */
  since: number;

  constructor(id: number, key: string, wire: Wire, now: number) {
    this.id = id;
    this.key = key;
    this.wire = wire;
    this.address = wire.address;
    this.since = now;
  }

  tell(m: ServerMessage): void {
    this.wire?.tell(m);
  }

  send(bytes: Uint8Array): void {
    this.wire?.send(bytes);
  }
}

interface Guest {
  person: Person;
  member: Member;
  seat: Seat | null;
  /** Step of the last call on the radio. */
  called: number;
}

/** The table goes out when it has changed, looked at ten times a second, and now and then anyway. */
const LOOK_EVERY = TICK_RATE / 10;
const TELL_EVERY = TICK_RATE * 2;
/** Everybody sees the end of a battle for so long (s). */
const EPILOGUE = 9;
/** Steps between two calls of a player on the radio. */
const CALL_EVERY = TICK_RATE;

export interface RoomOptions {
  code: string;
  name: string;
  open: boolean;
  setup: MatchSetup;
  lands: Lands;
  /** Address of whoever has opened it. */
  by: string;
}

/** Players who fight one battle after the other. The first one decides what is played. */
export class Room {
  readonly code: string;
  readonly name: string;
  readonly by: string;
  open: boolean;
  /** Somebody has done something, or a battle has ended, since this was last set to false. */
  stirred = true;
  private setup: MatchSetup;
  private readonly lands: Lands;
  private readonly people = new Map<number, Guest>();
  /** Addresses of players who were sent away. */
  private readonly unwanted = new Set<string>();
  private founder = 0;
  private host: BattleHost | null = null;
  private told = '';
  private toldAt = 0;

  constructor(o: RoomOptions) {
    this.code = o.code;
    this.name = o.name;
    this.by = o.by;
    this.open = o.open;
    this.setup = o.setup;
    this.lands = o.lands;
  }

  get size(): number {
    return this.people.size;
  }

  get fighting(): boolean {
    return this.host !== null;
  }

  get persons(): Person[] {
    return [...this.people.values()].map(({ person }) => person);
  }

  private get places(): number {
    return Math.min(MOST_PLAYERS, placesOf(this.setup));
  }

  /** What the public list says about it. */
  entry(): RoomEntry {
    const { code, name, setup, stage } = this.view();
    return { code, name, setup, stage, players: this.size, places: this.places };
  }

  view(): RoomView {
    return {
      code: this.code,
      name: this.name,
      open: this.open,
      founder: this.founder,
      setup: this.setup,
      stage: this.host ? 'battle' : 'lobby',
      members: [...this.people.values()].map(({ member }) => member),
    };
  }

  /** Lets somebody in; returns why not, if not. */
  enter(person: Person): Refusal | null {
    if (this.unwanted.has(person.address)) return 'removed';
    if (this.size >= this.places) return 'full';
    const member: Member = {
      id: person.id,
      name: this.freeName(person.name),
      team: null,
      type: typesFor(this.setup, TEAM.allies)[0]!,
      start: 'air',
      bombs: false,
      special: null,
      away: false,
    };
    this.people.set(person.id, { person, member, seat: null, called: -CALL_EVERY });
    this.stirred = true;
    if (this.size === 1) this.founder = person.id;
    person.room = this;
    if (this.host) this.board(person.id);
    this.tellRoom();
    return null;
  }

  leave(person: Person): void {
    const p = this.people.get(person.id);
    if (!p) return;
    if (p.seat) this.host?.match.leave(p.seat);
    this.host?.disconnect(person.id);
    this.people.delete(person.id);
    person.room = null;
    if (this.founder === person.id) this.founder = this.people.keys().next().value ?? 0;
    this.tellRoom();
  }

  /** The connection of somebody is lost: his place is kept, and a bot flies for him. */
  lose(person: Person): void {
    this.people.get(person.id)!.member.away = true;
    this.host?.disconnect(person.id);
    this.tellRoom();
  }

  /** Somebody is back at his place. */
  regain(person: Person): void {
    this.people.get(person.id)!.member.away = false;
    if (this.host) {
      this.welcome(person.id);
      this.told = '';
    }
    this.tellRoom();
  }

  /** The founder sends somebody away, who cannot come back to this room. */
  private remove(id: number): void {
    const person = this.people.get(id)?.person;
    if (!person || id === this.founder) return;
    this.dismiss(person, 'removed');
    // Whoever plays behind the same router as somebody else in the room is not shut out with him.
    if (!this.persons.some((p) => p.address === person.address)) this.unwanted.add(person.address);
  }

  dismiss(person: Person, why: Refusal): void {
    this.leave(person);
    person.tell({ t: 'refused', why });
    person.tell({ t: 'left' });
  }

  /** Nobody keeps an aircraft of another year or side. */
  private fit(m: Member): void {
    if (!hasSides(this.setup)) m.team = null;
    const types = typesFor(this.setup, m.team ?? TEAM.allies);
    const others = m.team === null ? typesFor(this.setup, TEAM.axis) : [];
    if (![...types, ...others].includes(m.type)) m.type = types[0]!;
  }

  /** Two players of the same name could not be told apart in the table. */
  private freeName(name: string): string {
    const taken = new Set([...this.people.values()].map(({ member }) => member.name));
    let free = name;
    for (let n = 2; taken.has(free); n++) free = `${name} ${n}`;
    return free;
  }

  receive(person: Person, m: ClientMessage): void {
    const p = this.people.get(person.id);
    if (!p) return;
    this.stirred = true;
    const leads = person.id === this.founder;
    const match = this.host?.match;
    switch (m.t) {
      case 'setup':
        if (!leads || match) return;
        if (placesOf(m.setup) < this.size) return person.tell({ t: 'refused', why: 'small' });
        this.setup = m.setup;
        this.open = m.open;
        for (const { member } of this.people.values()) this.fit(member);
        this.tellRoom();
        return;
      case 'wish':
        Object.assign(p.member, m.wish);
        this.fit(p.member);
        if (match && p.seat) match.choose(p.seat, m.wish);
        this.tellRoom();
        return;
      case 'begin':
        if (leads && !match) this.begin();
        return;
      case 'stop':
        if (leads && match) this.finish();
        return;
      case 'remove':
        if (leads) this.remove(m.id);
        return;
      case 'ask':
        if (match && p.seat) match.ask(p.seat);
        return;
      case 'home':
        if (match && p.seat) match.goHome(p.seat);
        return;
      case 'call':
        if (!match || !p.seat || match.world.tick - p.called < CALL_EVERY) return;
        p.called = match.world.tick;
        this.call(p.seat, m.call);
        return;
    }
  }

  /** Commands of a pilot; throws a RangeError when the message makes no sense. */
  fly(person: Person, bytes: Uint8Array): void {
    this.host?.receive(person.id, bytes);
  }

  step(): void {
    const { host } = this;
    if (!host) return;
    host.step();
    const { match } = host;
    const { tick } = match.world;
    if (tick % SNAPSHOT_EVERY === 0)
      for (const [id, bytes] of host.snapshots()) this.people.get(id)?.person.send(bytes);
    if (tick % LOOK_EVERY === 0) this.tellMatch(match);
    if (match.time > match.decided + EPILOGUE) this.finish();
  }

  private begin(): void {
    const map = mapOfMatch(this.setup);
    const { clouds, sun } = skyOver(MAPS[map], this.setup);
    const seed = Math.floor(Math.random() * 1e9);
    const match = new Match(this.setup, this.lands[map], seed, {
      sun,
      clear: (a, b) => clouds.clear(a, b),
    });
    this.host = new BattleHost(match);
    // Who has chosen a team comes first, the others fill up.
    const order = [...this.people.values()].sort(
      (a, b) => Number(a.member.team === null) - Number(b.member.team === null),
    );
    for (const p of order) {
      this.seat(p.person.id);
      p.called = -CALL_EVERY;
      if (p.seat && p.member.away) match.setAway(p.seat, true);
    }
    match.begin();
    this.told = '';
    for (const { person } of order) if (person.wire) this.welcome(person.id);
    this.tellRoom();
  }

  /** Gives a member a place in the present battle, in his team if there is room. */
  private seat(id: number): void {
    const p = this.people.get(id)!;
    const { team, ...choice } = p.member;
    const match = this.host!.match;
    const { type, start, bombs, special } = choice;
    const wish = { type, start, bombs, special };
    p.seat =
      (team !== null && hasSides(this.setup)
        ? match.join(p.member.name, { ...wish, team })
        : null) ?? match.join(p.member.name, wish);
  }

  /** Somebody enters a battle that goes on. */
  private board(id: number): void {
    this.seat(id);
    this.welcome(id);
    this.told = '';
  }

  private welcome(id: number): void {
    const { person, seat } = this.people.get(id)!;
    this.host!.connect(id, seat);
    person.tell({ t: 'battle', setup: this.setup, seat: seat?.id ?? 0 });
  }

  /** Ends a battle that cannot go on. */
  abort(): void {
    this.host = null;
    this.stirred = true;
    for (const p of this.people.values()) p.seat = null;
    this.tellRoom();
  }

  private finish(): void {
    if (this.host) this.tellMatch(this.host.match, true);
    this.abort();
  }

  private tellMatch(match: Match, last = false): void {
    const view = viewOf(match);
    const state = JSON.stringify([view.stock, view.seats, view.story, view.end]);
    if (!last && state === this.told && match.world.tick - this.toldAt < TELL_EVERY) return;
    this.told = state;
    this.toldAt = match.world.tick;
    this.tellAll({ t: 'match', match: view });
  }

  /** Friends hear a call; when everybody fights for himself, all do. */
  private call(from: Seat, call: Extract<ClientMessage, { t: 'call' }>['call']): void {
    for (const { person, seat } of this.people.values())
      if (seat && (this.setup.mode === 'free' || seat.team === from.team))
        person.tell({ t: 'call', seat: from.id, call });
  }

  private tellRoom(): void {
    const room = this.view();
    // What somebody takes along is his secret until it hangs below his aircraft.
    for (const { person } of this.people.values()) {
      const members = room.members.map((m) => (m.id === person.id ? m : { ...m, special: null }));
      person.tell({ t: 'room', room: { ...room, members } });
    }
  }

  private tellAll(m: ServerMessage): void {
    for (const { person } of this.people.values()) person.tell(m);
  }
}
