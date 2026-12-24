import type { Year } from '@df3d/aircraft';
import { arenaOf, outOfBattle, type Arena, type MatchSetup } from '@df3d/match';
import { Mirror, type MatchView, type SeatView } from '@df3d/net';
import {
  TICK,
  type BattleEvent,
  type Bomb,
  type PilotCommand,
  type Projectiles,
  type Thing,
} from '@df3d/sim';
import type { Ground } from '@df3d/world';
import type { Online, PlaneView, Session } from '../game/session.ts';
import type { Line } from './line.ts';

/** Longest time caught up at once (s); after a longer pause the copy sets its clock anew. */
const MOST_CATCH_UP = 0.5;

/** A battle on a server, seen through a copy that runs ahead of it. */
export class RemoteSession implements Session, Online {
  readonly run = null;
  readonly setup: MatchSetup;
  readonly seatId: number;
  private readonly line: Line;
  private readonly mirror: Mirror;
  private readonly arena: Arena;
  private pending = 0;
  /** Nobody sits at the controls: nothing is sent, and after a while a bot takes over. */
  silent = false;

  constructor(ground: Ground, setup: MatchSetup, seat: number, line: Line) {
    this.mirror = new Mirror(ground);
    this.arena = arenaOf(ground);
    this.setup = setup;
    this.seatId = seat;
    this.line = line;
  }

  get online(): Online {
    return this;
  }

  get playerId(): number {
    return this.mirror.own;
  }

  get ground(): Ground {
    return this.mirror.ground;
  }

  get year(): Year {
    return this.setup.year;
  }

  get time(): number {
    return Math.max(0, this.mirror.tick) * TICK;
  }

  get ahead(): number {
    return this.pending;
  }

  get shots(): Projectiles {
    return this.mirror.shots;
  }

  get things(): readonly Thing[] {
    return this.mirror.things;
  }

  get bombs(): readonly Bomb[] {
    return this.mirror.bombs;
  }

  get table(): MatchView | null {
    return this.line.match;
  }

  get seat(): SeatView | null {
    return this.table?.seats.find((s) => s.id === this.seatId) ?? null;
  }

  get flying(): boolean {
    return this.mirror.flying;
  }

  get delay(): number {
    return this.line.delay;
  }

  get mayGoHome(): boolean {
    const p = this.mirror.plane(this.mirror.own);
    return this.flying && p !== undefined && outOfBattle(p, this.mirror.planes, this.arena);
  }

  receive(bytes: Uint8Array): void {
    this.mirror.receive(bytes);
  }

  advance(seconds: number, command: PilotCommand): void {
    const { mirror } = this;
    this.pending = Math.min(this.pending + seconds * mirror.pace, MOST_CATCH_UP);
    for (; this.pending >= TICK; this.pending -= TICK) mirror.step(command);
    const bytes = mirror.takeCommands();
    if (bytes && !this.silent) this.line.send(bytes);
    mirror.look(this.pending / TICK);
  }

  views(): readonly PlaneView[] {
    return this.mirror.tracked();
  }

  drainEvents(): BattleEvent[] {
    return this.mirror.drainEvents();
  }

  result(): null {
    return null;
  }
}
