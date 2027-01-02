import type { Year } from '@df3d/aircraft';
import type { Story } from '@df3d/campaign';
import type { MatchSetup } from '@df3d/match';
import { Mirror, type MatchView, type SeatView } from '@df3d/net';
import {
  TICK,
  type BattleEvent,
  type Bomb,
  type Burst,
  type Missile,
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
  readonly setup: MatchSetup;
  readonly seatId: number;
  private readonly line: Line;
  private readonly mirror: Mirror;
  private pending = 0;
  /** Nobody sits at the controls: nothing is sent, and after a while a bot takes over. */
  silent = false;

  constructor(ground: Ground, setup: MatchSetup, seat: number, line: Line) {
    this.mirror = new Mirror(ground);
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

  /** The founder of a room cannot allow nuclear bombs yet. */
  get bursts(): readonly Burst[] {
    return [];
  }

  get bombs(): readonly Bomb[] {
    return this.mirror.bombs;
  }

  get missiles(): readonly Missile[] {
    return this.mirror.missiles;
  }

  get table(): MatchView | null {
    return this.line.match;
  }

  get seat(): SeatView | null {
    return this.table?.seats.find((s) => s.id === this.seatId) ?? null;
  }

  get story(): Story | null {
    return this.table?.story ?? null;
  }

  get flying(): boolean {
    return this.mirror.flying;
  }

  get taken(): number {
    return this.mirror.taken;
  }

  get handed(): number {
    return this.mirror.handed;
  }

  get delay(): number {
    return this.line.delay;
  }

  get lost(): boolean {
    return this.line.returning || this.mirror.cut;
  }

  get mayGoHome(): boolean {
    return this.flying && (this.seat?.mayLeave ?? false);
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
