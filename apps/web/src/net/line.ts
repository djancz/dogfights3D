import type { MatchSetup } from '@df3d/match';
import {
  VERSION,
  type Call,
  type ClientMessage,
  type MatchView,
  type Refusal,
  type RoomView,
  type ServerMessage,
} from '@df3d/net';

/** Why there is no connection, or why a wish was not granted. */
export type Trouble = Refusal | 'unreachable' | 'lost';

/** Seconds between two measurements of the delay. */
const PING = 2;

/** The connection to the server: rooms, and the raw messages of a battle. */
export class Line {
  /** Number of the player; 0 = not connected. */
  id = 0;
  room: RoomView | null = null;
  /** Table of the present battle, or of the last one. */
  match: MatchView | null = null;
  trouble: Trouble | null = null;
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

  get connecting(): boolean {
    return this.socket !== null && this.id === 0;
  }

  /** Connects under a name if needed, and then says something. */
  enter(name: string, wish: ClientMessage): void {
    this.trouble = null;
    if (this.id > 0 && name === this.name) return this.say(wish);
    this.close();
    this.name = name;
    this.first = wish;
    const { protocol, host } = window.location;
    const socket = new WebSocket(`${protocol === 'https:' ? 'wss' : 'ws'}://${host}/play`);
    socket.binaryType = 'arraybuffer';
    this.socket = socket;
    socket.onopen = () => this.say({ t: 'hello', version: VERSION, name });
    socket.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => {
      if (typeof data === 'string') this.hear(JSON.parse(data) as ServerMessage);
      else this.onSnapshot(new Uint8Array(data));
    };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.trouble ??= this.id === 0 ? 'unreachable' : 'lost';
      this.forget();
      this.onChange();
    };
    this.timer = window.setInterval(
      () => this.say({ t: 'ping', n: Math.round(performance.now()) }),
      PING * 1000,
    );
    this.onChange();
  }

  say(m: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m));
  }

  send(bytes: Uint8Array): void {
    if (this.socket?.readyState === WebSocket.OPEN)
      this.socket.send(bytes as Uint8Array<ArrayBuffer>);
  }

  close(): void {
    const { socket } = this;
    this.forget();
    socket?.close();
  }

  private forget(): void {
    window.clearInterval(this.timer);
    this.socket = null;
    this.id = 0;
    this.room = null;
    this.delay = 0;
  }

  private hear(m: ServerMessage): void {
    switch (m.t) {
      case 'welcome':
        this.id = m.id;
        if (this.first) this.say(this.first);
        this.first = null;
        break;
      case 'refused':
        this.trouble = m.why;
        break;
      case 'room':
        this.room = m.room;
        break;
      case 'left':
        this.room = null;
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
        this.delay = this.delay === 0 ? now : this.delay * 0.7 + now * 0.3;
        return;
      }
    }
    this.onChange();
  }
}
