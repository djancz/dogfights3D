import { TARGETS } from '@df3d/aircraft';
import { distance, type Vec3 } from '@df3d/shared';
import {
  TICK_RATE,
  faded,
  isThing,
  type BattleEvent,
  type Burst,
  type PilotCommand,
  type Plane,
  type Thing,
} from '@df3d/sim';
import type { Match, Seat } from '@df3d/match';
import { readCommands, type TimedCommand } from './command.ts';
import {
  packBomb,
  packBurst,
  packEvent,
  packIntro,
  packMissile,
  packSeen,
  packSelf,
  packThing,
  writeSnapshot,
} from './snapshot.ts';

/** Steps from one snapshot to the next: twenty snapshots a second. */
export const SNAPSHOT_EVERY = TICK_RATE / 20;
/** Commands kept for later; a client that sends more is out of step. */
const LONGEST_QUEUE = TICK_RATE;
/** A bot takes over when nothing has come from a player for so many steps. */
const PATIENCE = 3 * TICK_RATE;
/** What is done once at the press of a button. */
const PRESSES = ['dropBomb', 'launch', 'cycle', 'decoy', 'bailOut'] as const;
/** Farther than this (m) nobody notices single shots of the guns on the ground. */
const EARSHOT = 6000;

/** Somebody who takes part in the battle over the network. */
interface Client {
  seat: Seat | null;
  queue: TimedCommand[];
  /** Step of the newest command, and when it came. */
  newest: number | null;
  heard: number;
  /** What the client has been told of: names by aircraft, state by thing. */
  names: Map<number, string>;
  things: Map<number, string>;
  /** Nuclear explosions he knows of, and the step in which he was told last. */
  bursts: Map<number, number>;
}

/**
 * The side of the server: runs a battle, takes commands and tells everybody what he has to know.
 * It has no clock and no sockets, so that a test can run it as well as a server.
 */
export class BattleHost {
  readonly match: Match;
  private readonly clients = new Map<number, Client>();
  private events: BattleEvent[] = [];

  constructor(match: Match) {
    this.match = match;
  }

  /** Lets somebody follow the battle, also once more after a pause; with a seat he also flies. */
  connect(id: number, seat: Seat | null): void {
    this.clients.set(id, {
      seat,
      queue: [],
      newest: null,
      heard: this.match.world.tick,
      names: new Map(),
      things: new Map(),
      bursts: new Map(),
    });
  }

  /** Nothing more comes from a client. A bot flies on if the seat is still his. */
  disconnect(id: number): void {
    const seat = this.clients.get(id)?.seat;
    if (seat) this.match.setAway(seat, true);
    this.clients.delete(id);
  }

  /** Takes a message of a client; throws a RangeError when it makes no sense. */
  receive(id: number, bytes: Uint8Array): void {
    const c = this.clients.get(id);
    if (!c) return;
    const { tick } = this.match.world;
    for (const t of readCommands(bytes)) {
      // Whoever is far ahead of the battle is out of step and has to set his clock back.
      if (c.newest !== null && t.tick <= c.newest) c.queue = c.queue.filter((q) => q.tick < t.tick);
      if (t.tick > tick + LONGEST_QUEUE || c.queue.length >= LONGEST_QUEUE) continue;
      c.newest = t.tick;
      c.queue.push(t);
    }
    c.heard = tick;
  }

  step(): void {
    const { match } = this;
    const next = match.world.tick + 1;
    for (const c of this.clients.values()) {
      if (!c.seat) continue;
      const quiet = next - c.heard > PATIENCE;
      if (quiet !== c.seat.away) match.setAway(c.seat, quiet);
      const due: PilotCommand[] = [];
      while (c.queue.length > 0 && c.queue[0]!.tick <= next) due.push(c.queue.shift()!.command);
      const command = due.at(-1);
      if (!command || !c.seat.flying) continue;
      // Of commands that come late and together the last one counts, but no short press is lost.
      for (const press of PRESSES) command[press] = due.some((d) => d[press]);
      match.world.command(c.seat.plane, command);
    }
    match.step();
    for (const e of match.drainEvents()) if (worthTelling(e)) this.events.push(e);
  }

  /** What every client has to know now. To be called every `SNAPSHOT_EVERY` steps. */
  snapshots(): Map<number, Uint8Array> {
    const { world } = this.match;
    const out = new Map<number, Uint8Array>();
    const seen = new Map(world.planes.map((p) => [p.id, packSeen(p)]));
    const bombs = world.bombs.map(packBomb);
    const missiles = world.missiles.map(packMissile);
    const events = this.events.map((e) => ({ at: placeOf(e), bytes: packEvent(e) }));
    this.events = [];
    for (const [id, c] of this.clients) {
      const own = c.seat ? this.match.planeOf(c.seat) : undefined;
      const flies = own?.pilot === 'player' && own.status === 'flying' && c.seat?.flying === true;
      const from = own?.flight.position;
      const intros = world.planes
        .filter((p) => c.names.get(p.id) !== nameplate(p))
        .map((p) => {
          c.names.set(p.id, nameplate(p));
          return packIntro(p);
        });
      out.set(
        id,
        writeSnapshot(
          {
            tick: world.tick,
            slack: c.newest === null ? null : c.newest - world.tick,
            own: own?.id ?? 0,
          },
          {
            self: flies ? packSelf(own) : null,
            intros,
            planes: [...seen].filter(([p]) => !flies || p !== own.id).map(([, bytes]) => bytes),
            things: world.things.filter((t) => news(c, t)).map(packThing),
            bombs,
            missiles,
            bursts: world.bursts.list.filter((b) => remind(c, b, world.tick)).map(packBurst),
            events: events
              .filter(({ at }) => !at || !from || distance(at, from) < EARSHOT)
              .map(({ bytes }) => bytes),
          },
        ),
      );
    }
    for (const c of this.clients.values())
      for (const p of c.names.keys()) if (!seen.has(p)) c.names.delete(p);
    return out;
  }
}

/** What a client is told of an aircraft when it appears, and again when it changes. */
const nameplate = (p: Plane): string => `${p.pilot} ${p.group} ${p.name}`;

/** A thing the client does not know yet, or that has changed in another way than by moving on. */
function news(c: Client, t: Thing): boolean {
  // A carrier shows how badly it is hit, in steps of a tenth.
  const { deck, toughness } = TARGETS[t.kind];
  const hurt = deck ? Math.floor((10 * t.damage) / toughness) : 0;
  const state = `${t.status} ${t.speed} ${hurt}`;
  if (c.things.get(t.id) === state) return false;
  c.things.set(t.id, state);
  return true;
}

/** A client lets a wave run by himself. He is told of it at once and then every second, until it fades. */
function remind(c: Client, b: Burst, tick: number): boolean {
  const last = c.bursts.get(b.id);
  if (last !== undefined && (faded(b) || tick - last < TICK_RATE)) return false;
  c.bursts.set(b.id, tick);
  return true;
}

/** Shots along the nose and where they strike the ground are worked out by the client himself. */
const worthTelling = (e: BattleEvent): boolean =>
  e.kind !== 'splash' && !(e.kind === 'shot' && e.velocity === null);

/** Place of an event that matters only to those who are near; null = matters to all. */
const placeOf = (e: BattleEvent): Vec3 | null =>
  e.kind === 'gunfire' || (e.kind === 'shot' && isThing(e.plane)) ? e.at : null;
