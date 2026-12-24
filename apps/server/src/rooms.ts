import {
  CODE_LENGTH,
  CODE_LETTERS,
  readClientMessage,
  readName,
  VERSION,
  type Refusal,
} from '@df3d/net';
import type { Ground } from '@df3d/world';
import { Room, type Person } from './room.ts';

/** All rooms of a server and everybody who is connected. */
export class Rooms {
  private readonly ground: Ground;
  private readonly most: number;
  private readonly rooms = new Map<string, Room>();
  private readonly people = new Map<number, Person>();

  constructor(ground: Ground, most: number) {
    this.ground = ground;
    this.most = most;
  }

  get counts(): { rooms: number; players: number; battles: number } {
    const all = [...this.rooms.values()];
    return {
      rooms: all.length,
      players: all.reduce((n, r) => n + r.size, 0),
      battles: all.filter((r) => r.fighting).length,
    };
  }

  connect(person: Person): void {
    this.people.set(person.id, person);
  }

  disconnect(id: number): void {
    const person = this.people.get(id);
    if (person) this.quit(person);
    this.people.delete(id);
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
    const refuse = (why: Refusal): void => person.tell({ t: 'refused', why });
    if (m.t === 'ping') person.tell({ t: 'pong', n: m.n });
    else if (m.t === 'hello') {
      if (m.version !== VERSION) refuse('outdated');
      else {
        const name = readName(m.name);
        if (!name) refuse('name');
        else {
          person.name = name;
          person.tell({ t: 'welcome', id, version: VERSION });
        }
      }
    } else if (person.name === '') refuse('name');
    else if (m.t === 'create') {
      if (this.rooms.size >= this.most) return (refuse('busy'), true);
      this.quit(person);
      const room = new Room(this.freeCode(), m.open, m.setup, this.ground);
      this.rooms.set(room.code, room);
      room.enter(person);
    } else if (m.t === 'join') {
      const room = this.rooms.get(m.code);
      if (!room) refuse('unknown');
      else if (room !== person.room) {
        this.quit(person);
        const why = room.enter(person);
        if (why) refuse(why);
      }
    } else if (m.t === 'quit') {
      this.quit(person);
      person.tell({ t: 'left' });
    } else person.room?.receive(person, m);
    return true;
  }

  /** One step of all battles. A battle that fails ends, the others go on. */
  step(): void {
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

  private quit(person: Person): void {
    const { room } = person;
    if (!room) return;
    room.leave(person);
    if (room.size === 0) this.rooms.delete(room.code);
  }

  private freeCode(): string {
    for (;;) {
      const code = Array.from(
        { length: CODE_LENGTH },
        () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)],
      ).join('');
      if (!this.rooms.has(code)) return code;
    }
  }
}
