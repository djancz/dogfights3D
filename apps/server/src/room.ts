import { TEAM, TICK_RATE } from '@df3d/sim';
import { Match, typesFor, type MatchSetup, type Seat } from '@df3d/match';
import {
  BattleHost,
  MOST_PLAYERS,
  SNAPSHOT_EVERY,
  viewOf,
  type ClientMessage,
  type Member,
  type Refusal,
  type RoomView,
  type ServerMessage,
} from '@df3d/net';
import { DOVER, skyOver, type Ground } from '@df3d/world';

/** Somebody at the other end of a connection. */
export interface Person {
  readonly id: number;
  name: string;
  room: Room | null;
  tell(m: ServerMessage): void;
  send(bytes: Uint8Array): void;
}

/** The table goes out when it has changed, looked at ten times a second, and now and then anyway. */
const LOOK_EVERY = TICK_RATE / 10;
const TELL_EVERY = TICK_RATE * 2;
/** Everybody sees the end of a battle for so long (s). */
const EPILOGUE = 9;

const seatsOf = (s: MatchSetup): number => (s.mode === 'free' ? s.planes : s.planes * 2);

/** Players who fight one battle after the other. The first one decides what is played. */
export class Room {
  readonly code: string;
  open: boolean;
  private setup: MatchSetup;
  private readonly ground: Ground;
  private readonly people = new Map<
    number,
    { person: Person; member: Member; seat: Seat | null }
  >();
  private founder = 0;
  private host: BattleHost | null = null;
  private told = '';
  private toldAt = 0;

  constructor(code: string, open: boolean, setup: MatchSetup, ground: Ground) {
    this.code = code;
    this.open = open;
    this.setup = setup;
    this.ground = ground;
  }

  get size(): number {
    return this.people.size;
  }

  get fighting(): boolean {
    return this.host !== null;
  }

  view(): RoomView {
    return {
      code: this.code,
      open: this.open,
      founder: this.founder,
      setup: this.setup,
      stage: this.host ? 'battle' : 'lobby',
      members: [...this.people.values()].map(({ member }) => member),
    };
  }

  /** Lets somebody in; returns why not, if not. */
  enter(person: Person): Refusal | null {
    if (this.size >= Math.min(MOST_PLAYERS, seatsOf(this.setup))) return 'full';
    const member: Member = {
      id: person.id,
      name: this.freeName(person.name),
      team: null,
      type: typesFor(this.setup, TEAM.allies)[0]!,
      start: 'air',
      bombs: false,
    };
    this.people.set(person.id, { person, member, seat: null });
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

  /** Nobody keeps an aircraft of another year or side. */
  private fit(m: Member): void {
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
    const leads = person.id === this.founder;
    const match = this.host?.match;
    switch (m.t) {
      case 'setup':
        if (!leads || match) return;
        if (seatsOf(m.setup) < this.size) return person.tell({ t: 'refused', why: 'small' });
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
      case 'ask':
        if (match && p.seat) match.ask(p.seat);
        return;
      case 'home':
        if (match && p.seat) match.goHome(p.seat);
        return;
      case 'call':
        if (p.seat) this.call(p.seat, m.call);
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
    const { clouds, sun } = skyOver(DOVER, this.setup);
    const seed = Math.floor(Math.random() * 1e9);
    const match = new Match(this.setup, this.ground, seed, {
      sun,
      clear: (a, b) => clouds.clear(a, b),
    });
    this.host = new BattleHost(match);
    // Who has chosen a team comes first, the others fill up.
    const order = [...this.people.values()].sort(
      (a, b) => Number(a.member.team === null) - Number(b.member.team === null),
    );
    for (const { person } of order) this.seat(person.id);
    match.begin();
    this.told = '';
    for (const id of this.people.keys()) this.welcome(id);
    this.tellRoom();
  }

  /** Gives a member a place in the present battle, in his team if there is room. */
  private seat(id: number): void {
    const p = this.people.get(id)!;
    const { team, ...choice } = p.member;
    const match = this.host!.match;
    const wish = { type: choice.type, start: choice.start, bombs: choice.bombs };
    p.seat =
      (team !== null && this.setup.mode === 'team'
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
    for (const p of this.people.values()) p.seat = null;
    this.tellRoom();
  }

  private finish(): void {
    if (this.host) this.tellMatch(this.host.match, true);
    this.abort();
  }

  private tellMatch(match: Match, last = false): void {
    const view = viewOf(match);
    const state = JSON.stringify([view.stock, view.seats, view.end]);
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
    this.tellAll({ t: 'room', room: this.view() });
  }

  private tellAll(m: ServerMessage): void {
    for (const { person } of this.people.values()) person.tell(m);
  }
}
