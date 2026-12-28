import { AIRCRAFT, type Year } from '@df3d/aircraft';
import { resultOf, type MissionResult, type MissionRun, type Story } from '@df3d/campaign';
import type { MatchSetup } from '@df3d/match';
import type { MatchView, SeatView } from '@df3d/net';
import { copy, copyQuat, lerpVec, quat, slerp, vec, type Quat, type Vec3 } from '@df3d/shared';
import {
  TICK,
  World,
  type BattleEvent,
  type Bomb,
  type Burst,
  type Missile,
  type PilotCommand,
  type Plane,
  type Projectiles,
  type Thing,
  type WorldSetup,
} from '@df3d/sim';
import type { Ground } from '@df3d/world';

/** A plane as it is drawn: between two steps of the simulation. */
export interface PlaneView {
  plane: Plane;
  position: Vec3;
  attitude: Quat;
}

/** What only a battle on a server has: places, a table, and a time that never stands still. */
export interface Online {
  readonly setup: MatchSetup;
  readonly seatId: number;
  /** The table, and the line of the player in it; null until it has arrived. */
  readonly table: MatchView | null;
  readonly seat: SeatView | null;
  /** The player holds the controls: he is in the air and no bot flies for him. */
  readonly flying: boolean;
  /** How often he was given the controls, and how far (0…1) the throttle stood open then. */
  readonly taken: number;
  readonly handed: number;
  /** The flight may end here without a loss. */
  readonly mayGoHome: boolean;
  /** There and back (ms). */
  readonly delay: number;
  /** The connection is lost, and the client is looking for the way back. */
  readonly lost: boolean;
  silent: boolean;
}

/**
 * The only way the client talks to a battle. The local one runs the simulation in the
 * page; the one in `net/remote-session.ts` flies the own aircraft ahead of a server.
 */
export interface Session {
  readonly playerId: number;
  readonly ground: Ground;
  /** Whose aircraft stand on the airfields. */
  readonly year: Year;
  readonly time: number;
  /** Bullets in the air at the last step, and how far the picture is past it (s). */
  readonly shots: Projectiles;
  readonly ahead: number;
  /** What stands on the ground, sails, or hangs in the air; and bombs on their way down. */
  readonly things: readonly Thing[];
  readonly bombs: readonly Bomb[];
  readonly bursts: readonly Burst[];
  /** Guided missiles on their way. */
  readonly missiles: readonly Missile[];
  /** Advances by real time and hands the player's command to the simulation. */
  advance(seconds: number, command: PilotCommand): void;
  views(): readonly PlaneView[];
  drainEvents(): BattleEvent[];
  /** Goals, radio and the way, when the battle has them, and what a mission has brought so far. */
  readonly story: Story | null;
  result(): MissionResult | null;
  readonly online: Online | null;
}

/** Longest time caught up at once; a longer pause is dropped, not replayed. */
const MOST_CATCH_UP = 0.1;

interface Tracked extends PlaneView {
  before: { position: Vec3; attitude: Quat };
}

export class LocalSession implements Session {
  readonly world: World;
  readonly playerId: number;
  readonly run: MissionRun | null;
  readonly online = null;
  private pending = 0;
  private readonly tracked = new Map<number, Tracked>();
  private list: Tracked[] = [];

  constructor(setup: WorldSetup, run: MissionRun | null = null) {
    this.world = new World(setup);
    this.run = run;
    this.playerId = this.world.planes.find((p) => p.pilot === 'player')?.id ?? -1;
    this.remember();
  }

  get ground(): Ground {
    return this.world.ground;
  }

  get year(): Year {
    return AIRCRAFT[this.world.planes[0]!.type].year;
  }

  get time(): number {
    return this.world.time;
  }

  get story(): Story | null {
    return this.run?.story(this.ground) ?? null;
  }

  get shots(): Projectiles {
    return this.world.shots;
  }

  get things(): readonly Thing[] {
    return this.world.things;
  }

  get bombs(): readonly Bomb[] {
    return this.world.bombs;
  }

  get bursts(): readonly Burst[] {
    return this.world.bursts.list;
  }

  get missiles(): readonly Missile[] {
    return this.world.missiles;
  }

  get ahead(): number {
    return this.pending;
  }

  advance(seconds: number, command: PilotCommand): void {
    this.world.command(this.playerId, command);
    this.pending = Math.min(this.pending + seconds, MOST_CATCH_UP);
    while (this.pending >= TICK) {
      this.pending -= TICK;
      this.remember();
      this.world.step();
      this.run?.watch(this.world);
    }
    const t = this.pending / TICK;
    for (const v of this.list) {
      lerpVec(v.position, v.before.position, v.plane.flight.position, t);
      slerp(v.attitude, v.before.attitude, v.plane.flight.attitude, t);
    }
  }

  result(): MissionResult | null {
    return this.run && resultOf(this.run, this.world);
  }

  views(): readonly PlaneView[] {
    return this.list;
  }

  drainEvents(): BattleEvent[] {
    return this.world.drainEvents();
  }

  private remember(): void {
    if (this.tracked.size !== this.world.planes.length) {
      for (const plane of this.world.planes)
        if (!this.tracked.has(plane.id))
          this.tracked.set(plane.id, {
            plane,
            position: vec(),
            attitude: quat(),
            before: { position: vec(), attitude: quat() },
          });
      this.list = [...this.tracked.values()];
    }
    for (const v of this.list) {
      copy(v.before.position, v.plane.flight.position);
      copyQuat(v.before.attitude, v.plane.flight.attitude);
    }
  }
}
