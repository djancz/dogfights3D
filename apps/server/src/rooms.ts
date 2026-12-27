import { randomBytes, randomInt } from 'node:crypto';
import {
  CODE_LENGTH,
  CODE_LETTERS,
  readClientMessage,
  readName,
  VERSION,
  type ClientMessage,
  type Refusal,
  type RoomList,
} from '@df3d/net';
import { TICK_RATE } from '@df3d/sim';
import { mapOfMatch, type MatchSetup } from '@df3d/match';
import { MAPS } from '@df3d/world';
import type { Lands } from './land.ts';
import { rude } from './names.ts';
import { Person, Room, type Wire } from './room.ts';

export interface Limits {
  /** Most rooms at the same time. */
  rooms: number;
  /** Most rooms opened from one address, and most connections it may have. */
  roomsEach: number;
  playersEach: number;
  /** Rooms may stand in a list for everybody. */
  lists: boolean;
}

/** A lost player finds his place again for so many steps. */
const KEPT = 60 * TICK_RATE;
/** A connection without a room is of no use to anybody after this time. */
const USELESS = 20 * TICK_RATE;
/** A room in which nobody does anything between two battles is closed. */
const FORGOTTEN = 20 * 60 * TICK_RATE;

/** Rooms are named after places of the map they were opened for. */
function placesOf(setup: MatchSetup): string[] {
  const map = MAPS[mapOfMatch(setup)];
  return [...map.fields, ...map.places].map((p) => p.name);
}

const pick = <T>(list: ArrayLike<T>): T => list[randomInt(list.length)]!;

/** All rooms of a server and everybody who is connected. Its clock are the steps. */
export class Rooms {
  private readonly lands: Lands;
  private readonly limits: Limits;
  private readonly rooms = new Map<string, Room>();
  /** Who speaks through a connection. */
  private readonly people = new Map<number, Person>();
  /** Players without a connection, whose places are kept. */
  private readonly lost = new Set<Person>();
  /** Since when nothing has happened in a room. */
  private readonly still = new Map<Room, number>();
  private now = 0;

  constructor(lands: Lands, limits: Limits) {
    this.lands = lands;
    this.limits = limits;
  }

  get counts(): { rooms: number; players: number; battles: number } {
    const all = [...this.rooms.values()];
    return {
      rooms: all.length,
      players: all.reduce((n, r) => n + r.size, 0),
      battles: all.filter((r) => r.fighting).length,
    };
  }

  /** Rooms everybody may enter, those before a battle first. */
  get list(): RoomList {
    if (!this.limits.lists) return { rooms: null };
    const rooms = [...this.rooms.values()].filter((r) => r.open).map((r) => r.entry());
    return {
      rooms: rooms.sort((a, b) => Number(a.stage === 'battle') - Number(b.stage === 'battle')),
    };
  }

  /** Takes a new connection; false = there are too many from its address. */
  connect(id: number, wire: Wire): boolean {
    const same = [...this.people.values()].filter((p) => p.address === wire.address);
    if (same.length >= this.limits.playersEach) {
      wire.tell({ t: 'refused', why: 'crowd' });
      return false;
    }
    const key = randomBytes(16).toString('base64url');
    this.people.set(id, new Person(id, key, wire, this.now));
    return true;
  }

  /** A connection is gone. Whoever has a place in a room may come back to it. */
  disconnect(id: number): void {
    const person = this.people.get(id);
    this.people.delete(id);
    if (!person?.room) return;
    person.wire = null;
    person.since = this.now;
    this.lost.add(person);
    person.room.lose(person);
  }

  /** Takes a message; false = it makes no sense, and the connection should be closed. */
  receive(id: number, data: string | Uint8Array): boolean {
    const person = this.people.get(id);
    if (!person) return false;
    if (typeof data !== 'string') {
      try {
        person.room?.fly(person, data);
        return true;
      } catch (e) {
        if (e instanceof RangeError) return false;
        throw e;
      }
    }
    const m = readClientMessage(data);
    if (!m) return false;
    if (m.t === 'ping') person.tell({ t: 'pong', n: m.n });
    else if (m.t === 'hello') this.greet(id, person, m);
    else if (person.name === '') person.tell({ t: 'refused', why: 'name' });
    else if (m.t === 'create') this.open(person, m);
    else if (m.t === 'join') {
      const room = this.rooms.get(m.code);
      if (!room) person.tell({ t: 'refused', why: 'unknown' });
      else if (room !== person.room) {
        this.quit(person);
        const why = this.crowded(person) ? 'crowd' : room.enter(person);
        if (why) person.tell({ t: 'refused', why });
      }
    } else if (m.t === 'quit') {
      this.quit(person);
      person.tell({ t: 'left' });
    } else if (m.t === 'setup') person.room?.receive(person, { ...m, open: this.listed(m.open) });
    else person.room?.receive(person, m);
    return true;
  }

  /** One step of all battles. A battle that fails ends, the others go on. */
  step(): void {
    if (++this.now % TICK_RATE === 0) this.tidy();
    for (const room of this.rooms.values()) {
      if (!room.fighting) continue;
      try {
        room.step();
      } catch (e) {
        console.error('a battle has failed', e);
        room.abort();
      }
    }
  }

  private listed(open: boolean): boolean {
    return open && this.limits.lists;
  }

  /** Somebody says who he is, or shows the key of the place he had. */
  private greet(id: number, person: Person, m: Extract<ClientMessage, { t: 'hello' }>): void {
    const refuse = (why: Refusal): void => person.tell({ t: 'refused', why });
    if (m.version !== VERSION) return refuse('outdated');
    const name = readName(m.name);
    if (!name) return refuse('name');
    if (rude(name)) return refuse('rude');
    const { lists } = this.limits;
    const old = m.back === '' ? null : this.holder(m.back);
    if (!old || old === person) {
      person.name = name;
      return person.tell({
        t: 'welcome',
        id: person.id,
        version: VERSION,
        key: person.key,
        back: false,
        lists,
      });
    }
    // Nobody has two places at once.
    this.quit(person);
    // The server may not have noticed yet that the old connection is dead.
    for (const [other, p] of this.people) if (p === old) this.people.delete(other);
    old.wire?.close('moved');
    old.wire = person.wire;
    old.address = person.address;
    this.lost.delete(old);
    this.people.set(id, old);
    old.tell({ t: 'welcome', id: old.id, version: VERSION, key: old.key, back: true, lists });
    old.room!.regain(old);
  }

  /** Who has a place that this key opens. */
  private holder(key: string): Person | null {
    for (const room of this.rooms.values())
      for (const p of room.persons) if (p.key === key) return p;
    return null;
  }

  private open(person: Person, m: Extract<ClientMessage, { t: 'create' }>): void {
    const { address } = person;
    this.quit(person);
    const same = [...this.rooms.values()].filter((r) => r.by === address).length;
    const why: Refusal | null =
      same >= this.limits.roomsEach || this.crowded(person)
        ? 'crowd'
        : this.rooms.size >= this.limits.rooms
          ? 'busy'
          : null;
    if (why) return person.tell({ t: 'refused', why });
    const room = new Room({
      code: this.freeCode(),
      name: this.freeName(m.setup),
      open: this.listed(m.open),
      setup: m.setup,
      lands: this.lands,
      by: address,
    });
    this.rooms.set(room.code, room);
    room.enter(person);
  }

  /** His address has all the places it may have, those that are kept for lost players included. */
  private crowded({ address }: Person): boolean {
    const all = [...this.rooms.values()].flatMap((r) => [...r.persons]);
    return all.filter((p) => p.address === address).length >= this.limits.playersEach;
  }

  private quit(person: Person): void {
    const { room } = person;
    if (!room) return;
    room.leave(person);
    person.since = this.now;
    if (room.size === 0) this.close(room);
  }

  private close(room: Room): void {
    this.rooms.delete(room.code);
    this.still.delete(room);
  }

  /** Ends what nobody needs any more: kept places, useless connections, forgotten rooms. */
  private tidy(): void {
    for (const p of this.lost) {
      if (p.room && this.now - p.since < KEPT) continue;
      this.lost.delete(p);
      this.quit(p);
    }
    for (const p of this.people.values()) {
      if (p.room) p.since = this.now;
      else if (this.now - p.since > USELESS) p.wire?.close('useless');
    }
    for (const room of this.rooms.values()) {
      const since = room.stirred || room.fighting ? this.now : (this.still.get(room) ?? this.now);
      room.stirred = false;
      this.still.set(room, since);
      if (this.now - since < FORGOTTEN) continue;
      for (const p of room.persons) room.dismiss(p, 'idle');
      this.close(room);
    }
  }

  private freeCode(): string {
    for (;;) {
      const code = Array.from({ length: CODE_LENGTH }, () => pick(CODE_LETTERS)).join('');
      if (!this.rooms.has(code)) return code;
    }
  }

  private freeName(setup: MatchSetup): string {
    const places = placesOf(setup);
    const taken = new Set([...this.rooms.values()].map((r) => r.name));
    // The open sea has few names; with many rooms the numbers have to go on.
    const numbers = 100 + this.rooms.size;
    for (;;) {
      const name = `${pick(places)} ${randomInt(1, numbers)}`;
      if (!taken.has(name)) return name;
    }
  }
}
