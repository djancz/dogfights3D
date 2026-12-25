import type { MatchSetup } from '@df3d/match';
import {
  readCode,
  VERSION,
  type Call,
  type ClientMessage,
  type MatchView,
  type Refusal,
  type RoomList,
  type RoomView,
  type ServerMessage,
} from '@df3d/net';

/** Why there is no connection, or why a wish was not granted. */
export type Trouble = Refusal | 'unreachable' | 'lost';

/** Seconds between two measurements of the delay. */
const PING = 2;
/** So many measurements without an answer, and the connection is taken for dead. */
const DEAF = 3;
/** Pauses between attempts to come back (s), and how long it is tried. The server waits a minute. */
const PAUSES = [0.3, 1, 2, 3, 5];
const GIVE_UP = 75;
/** Close code for whoever has broken the rules: there is no way back. */
const BROKEN = 1008;

/** Where the place in a room is remembered, so that it survives loading the page again. */
const STORE = 'df3d-place';

/** A place in a room: enough to come back to it. */
interface Place {
  key: string;
  code: string;
  name: string;
  /** Moment (ms) it was last certain. */
  at: number;
}

/** Code of the room in the address a friend has sent. */
export const invitation = (): string =>
  readCode(new URLSearchParams(location.search).get('room')) ?? '';

/** The place to come back to after loading the page, unless a link calls to another room. */
export function storedPlace(invited: string): Place | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(STORE) ?? 'null') as Partial<Place> | null;
    if (typeof p?.key !== 'string' || typeof p.name !== 'string') return null;
    if (typeof p.at !== 'number' || !readCode(p.code)) return null;
    const wanted = invited === '' || invited === p.code;
    return wanted && Date.now() - p.at < GIVE_UP * 1000 ? (p as Place) : null;
  } catch {
    return null;
  }
}

/** The public list; null = the server keeps none. */
export async function openRooms(signal: AbortSignal): Promise<RoomList['rooms']> {
  const answer = await fetch('/rooms', { signal });
  if (!answer.ok) throw new Error(`rooms: ${answer.status}`);
  return ((await answer.json()) as RoomList).rooms;
}

/** The connection to the server: rooms, and the raw messages of a battle. */
export class Line {
  /** Number of the player; 0 = not known yet. */
  id = 0;
  room: RoomView | null = null;
  /** Table of the present battle, or of the last one. */
  match: MatchView | null = null;
  trouble: Trouble | null = null;
  /** The server keeps a public list of rooms. */
  lists = false;
  /** There and back (ms). */
  delay = 0;
  onChange: () => void = () => undefined;
  onBattle: (setup: MatchSetup, seat: number) => void = () => undefined;
  onSnapshot: (bytes: Uint8Array) => void = () => undefined;
  onCall: (seat: number, call: Call) => void = () => undefined;
  private socket: WebSocket | null = null;
  private name = '';
  private timer = 0;
  /** What is said as soon as the server knows us. */
  private first: ClientMessage | null = null;
  private place: Place | null = null;
  /** Moment (ms) the connection was lost, while the way back is looked for. */
  private lostAt: number | null = null;
  private attempts = 0;
  private retry = 0;
  /** Measurements that have not been answered. */
  private silent = 0;

  /** The server has not let the player in yet. */
  get connecting(): boolean {
    return this.room === null && (this.socket !== null || this.lostAt !== null);
  }

  /** The connection is lost, and the player should be back in a moment. */
  get returning(): boolean {
    return this.lostAt !== null;
  }

  /** Connects under a name and opens a room or joins one. */
  enter(name: string, wish: ClientMessage): void {
    this.close();
    this.trouble = null;
    this.name = name;
    this.first = wish;
    this.connect();
    this.onChange();
  }

  /** After the page was loaded again: back to the room. */
  recall(invited: string): void {
    const place = storedPlace(invited);
    if (!place) return;
    this.place = place;
    this.name = place.name;
    this.lose();
  }

  /** Leaves the room. */
  quit(): void {
    this.say({ t: 'quit' });
    this.close();
    this.onChange();
  }

  say(m: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m));
  }

  send(bytes: Uint8Array): void {
    if (this.socket?.readyState === WebSocket.OPEN)
      this.socket.send(bytes as Uint8Array<ArrayBuffer>);
  }

  /** Ends everything, the way back included. */
  close(): void {
    this.hangUp();
    window.clearTimeout(this.retry);
    this.lostAt = null;
    this.attempts = 0;
    this.id = 0;
    this.room = null;
    this.keep(null);
  }

  private connect(): void {
    const { protocol, host } = window.location;
    const socket = new WebSocket(`${protocol === 'https:' ? 'wss' : 'ws'}://${host}/play`);
    socket.binaryType = 'arraybuffer';
    this.socket = socket;
    this.silent = 0;
    socket.onopen = () =>
      this.say({
        t: 'hello',
        version: VERSION,
        name: this.name,
        back: this.place?.key ?? '',
      });
    socket.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => {
      if (this.socket !== socket) return;
      if (typeof data === 'string') this.hear(JSON.parse(data) as ServerMessage);
      else this.onSnapshot(new Uint8Array(data));
    };
    socket.onclose = ({ code }) => {
      if (this.socket === socket) this.ended(code === BROKEN);
    };
    this.timer = window.setInterval(() => this.measure(), PING * 1000);
  }

  private hangUp(): void {
    window.clearInterval(this.timer);
    const { socket } = this;
    this.socket = null;
    this.delay = 0;
    socket?.close();
  }

  private measure(): void {
    if (this.silent >= DEAF) return this.ended(false);
    this.silent++;
    this.say({ t: 'ping', n: Math.round(performance.now()) });
  }

  /** There is no connection any more. Whoever had a place in a room tries to come back to it. */
  private ended(forGood: boolean): void {
    this.hangUp();
    if (this.place?.code && !forGood) return this.lose();
    this.trouble ??= this.room ? 'lost' : 'unreachable';
    this.close();
    this.onChange();
  }

  private lose(): void {
    const now = performance.now();
    this.lostAt ??= now;
    if (now - this.lostAt > GIVE_UP * 1000) {
      this.trouble = 'lost';
      this.close();
    } else {
      const pause = PAUSES[Math.min(this.attempts++, PAUSES.length - 1)]!;
      this.retry = window.setTimeout(() => this.connect(), pause * 1000);
    }
    this.onChange();
  }

  private keep(place: Place | null): void {
    this.place = place;
    try {
      if (place) sessionStorage.setItem(STORE, JSON.stringify(place));
      else sessionStorage.removeItem(STORE);
    } catch {
      // Without a store the way back only works as long as the page stays open.
    }
  }

  private hear(m: ServerMessage): void {
    switch (m.t) {
      case 'welcome':
        this.id = m.id;
        this.lists = m.lists;
        // The place is gone, but the room may still be there.
        if (this.place?.code && !m.back) this.first = { t: 'join', code: this.place.code };
        this.keep({ key: m.key, code: this.place?.code ?? '', name: this.name, at: Date.now() });
        if (this.first) this.say(this.first);
        this.first = null;
        return;
      case 'refused':
        this.trouble = m.why;
        // Without a room nothing more comes, and two windows must not fight for one place.
        if (!this.room || this.returning || m.why === 'moved') this.close();
        break;
      case 'room':
        this.room = m.room;
        this.trouble = null;
        this.lostAt = null;
        this.attempts = 0;
        this.keep({ ...this.place!, code: m.room.code, at: Date.now() });
        break;
      case 'left':
        this.close();
        break;
      case 'battle':
        this.match = null;
        // News of the room follow at once.
        this.onBattle(m.setup, m.seat);
        return;
      case 'match':
        this.match = m.match;
        // The game reads it in every frame; the menu only needs the last one.
        if (!m.match.end) return;
        break;
      case 'call':
        this.onCall(m.seat, m.call);
        return;
      case 'pong': {
        const now = performance.now() - m.n;
        this.silent = 0;
        this.delay = this.delay === 0 ? now : this.delay * 0.7 + now * 0.3;
        if (this.place?.code) this.keep({ ...this.place, at: Date.now() });
        return;
      }
    }
    this.onChange();
  }
}
