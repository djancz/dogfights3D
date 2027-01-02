import { AIRCRAFT, eraOf, type AircraftId } from '@df3d/aircraft';
import type { Story } from '@df3d/campaign';
import { clamp, createRng, type Rng, type Vec3 } from '@df3d/shared';
import {
  burdenOf,
  condition,
  harmless,
  isHeavy,
  SKILLS,
  warningFor,
  World,
  type BattleEvent,
  type Entry,
  type Placement,
  type Plane,
  type Special,
  type WorldSetup,
} from '@df3d/sim';
import { indicatedToTrue, type Field, type Ground } from '@df3d/world';
import { Assault } from './modes/assault.ts';
import { Carriers } from './modes/carriers.ts';
import { free } from './modes/free.ts';
import { team } from './modes/team.ts';
import { Together } from './modes/together.ts';
import { NUKES, outOfBlast, weaponsFor } from './nuclear.ts';
import { arenaOf, freeSlot, outOfBattle, type Arena, type Place } from './places.ts';
import { fromFields, mapOfMatch, typesFor, type MatchSetup, type ModeId } from './setup.ts';

/** What a pilot takes when he starts the next time. */
export interface Choice {
  type: AircraftId;
  start: 'air' | 'field';
  bombs: boolean;
  /** A nuclear bomb in place of the others, if the rules allow it and the team has one left. */
  special: Special | null;
}

/** One place in a battle: whoever has it flies one aircraft after the other. */
export interface Seat extends Choice {
  id: number;
  team: number;
  /** What a bot flies from here, whatever the player before it has chosen. */
  usual: AircraftId;
  /** What the player has chosen; it waits for him while a bot flies in his place. */
  wanted: AircraftId | null;
  /** Name of the player; null = a bot, or nobody. */
  player: string | null;
  /** The player is not there just now, and a bot flies for him. */
  away: boolean;
  /** The present aircraft, or the last one; 0 = none. */
  plane: number;
  flying: boolean;
  /** Time from which the next aircraft may start, and whether the player has asked for it. */
  back: number;
  ready: boolean;
  victories: number;
  destroyed: number;
  losses: number;
  shots: number;
  hits: number;
}

/** How a battle ended: the winning team, 0 = nobody. */
export interface MatchEnd {
  team: number;
  why: 'stock' | 'target' | 'time' | 'goals';
}

/** What differs from one kind of battle to the other. */
export interface Mode {
  seats(setup: MatchSetup): { team: number; type: AircraftId }[];
  things(ground: Ground, setup: MatchSetup): Placement[];
  /** Where it takes place; left out: half way between the airfields of both sides. */
  arena?(ground: Ground): Arena;
  /** Aircraft of a team at the beginning, null = they are not counted; left out: as set up. */
  stock?(team: number): number | null;
  /** How much better the bots of a team are than the level says. */
  handicap?(setup: MatchSetup, team: number): number;
  /** Seconds between a loss and the next start. */
  pause: number;
  /** Where a seat enters in the air; `first` = everybody at the beginning of the battle. */
  place(m: Match, seat: Seat, first: boolean): Place;
  /** What else is special about the next aircraft of a seat. */
  entry?(m: Match, seat: Seat, first: boolean): Partial<Entry>;
  /** Points a bot flies to when it sees nobody. */
  route(m: Match, seat: Seat): Vec3[];
  /** Whom a seat follows at the beginning. */
  leader?(m: Match, seat: Seat): Seat | null;
  mayStart(m: Match, seat: Seat): boolean;
  lost?(m: Match, seat: Seat): void;
  /** Everybody with a seat is in place at the beginning. */
  begin?(m: Match): void;
  /** Somebody else has taken the controls of the aircraft of a seat. */
  manned?(m: Match, seat: Seat, p: Plane): void;
  /** Looks at the battle every `EVERY` steps. */
  watch?(m: Match): void;
  /** Aircraft stay in the list after their end, and bots fly all the way home. */
  keeps?: boolean;
  /** Bots fly all the way home and land there. */
  lands?: boolean;
  /** Seconds until the end; left out: the time of the setup. */
  left?(m: Match): number;
  /** Whether a flight may end here without a loss; left out: far from everybody. */
  mayLeave?(m: Match, seat: Seat): boolean;
  /** Goals, radio and the way, if there is more to do than to win. */
  story?(m: Match): Story;
  decide(m: Match): MatchEnd | null;
}

const MODE: Record<ModeId, (setup: MatchSetup, seed: number) => Mode> = {
  team: () => team,
  free: () => free,
  mission: (setup, seed) => new Together(setup, seed),
  assault: (setup) => new Assault(setup),
  carriers: (setup) => new Carriers(setup),
};

/** The battle is looked at every so many steps. */
const EVERY = 12;
/** Pause (s) after an aircraft that came home. */
const TURNAROUND = 10;
/** What is left of an aircraft stays so long (s). */
const REMAINS = 12;
const WRECKS = 90;

/**
 * A battle several players take part in. Like everything in the simulation it depends only on
 * its setup, its seed, and on what is asked of it between the steps.
 */
export class Match {
  readonly setup: MatchSetup;
  readonly world: World;
  readonly arena: Arena;
  readonly seats: Seat[];
  /** Aircraft every team has left, those in the air among them. */
  readonly stock = new Map<number, number>();
  /** Nuclear bombs every team has left. */
  readonly nukes = new Map<number, number>();
  end: MatchEnd | null = null;
  /** Time at which it was decided. */
  decided = Infinity;
  private readonly mode: Mode;
  private readonly rng: Rng;
  private events: BattleEvent[] = [];
  /** Who flew an aircraft last, by its number. */
  private readonly owner = new Map<number, Seat>();
  private readonly ended = new Map<number, number>();
  /** Aircraft that carry a nuclear bomb of their team and have not dropped it. */
  private readonly unused = new Set<number>();

  constructor(setup: MatchSetup, ground: Ground, seed: number, sight?: WorldSetup['sight']) {
    this.setup = setup;
    this.mode = MODE[setup.mode](setup, seed);
    this.rng = createRng(seed * 13 + 5);
    this.arena = this.mode.arena?.(ground) ?? arenaOf(ground);
    this.world = new World({
      seed,
      ground,
      entries: [],
      things: this.mode.things(ground, setup),
      ...(sight ? { sight } : {}),
    });
    this.seats = this.mode.seats(setup).map(({ team: t, type }, i) => ({
      id: i + 1,
      team: t,
      type,
      usual: type,
      wanted: null,
      start: 'air',
      bombs: false,
      special: null,
      player: null,
      away: false,
      plane: 0,
      flying: false,
      back: 0,
      ready: false,
      ...noScore(),
    }));
    for (const { team: t } of this.seats) {
      const stock = this.mode.stock ? this.mode.stock(t) : setup.stock;
      if (stock !== null) this.stock.set(t, stock);
      if (setup.nuclear !== 'none')
        this.nukes.set(t, NUKES[setup.mode === 'free' ? 'free' : 'team']);
    }
  }

  get time(): number {
    return this.world.time;
  }

  /** Seconds until the end. */
  get left(): number {
    return this.mode.left?.(this) ?? Math.max(0, this.setup.minutes * 60 - this.time);
  }

  /** Goals, radio and the way; null when there is nothing to do but to win. */
  get story(): Story | null {
    return this.mode.story?.(this) ?? null;
  }

  seat(id: number): Seat | undefined {
    return this.seats[id - 1];
  }

  planeOf(s: Seat): Plane | undefined {
    return s.plane === 0 ? undefined : this.world.plane(s.plane);
  }

  /** Players of a team, or of all. */
  players(of?: number): number {
    return this.seats.filter((s) => s.player !== null && (of === undefined || s.team === of))
      .length;
  }

  /**
   * Gives a player a place, and the controls of the bot that has flown there. Without a wish he
   * joins the team with fewer players. Returns null when there is no place.
   */
  join(player: string, wish: Partial<Choice> & { team?: number } = {}): Seat | null {
    const open = this.seats.filter(
      (s) => s.player === null && (wish.team === undefined || s.team === wish.team),
    );
    const cost = (s: Seat): number => {
      const p = this.planeOf(s);
      const fit = s.flying && p && p.mind?.mode !== 'home' && !p.grounded;
      return this.players(s.team) * 100 + (fit ? 1 - condition(p) : 2);
    };
    const s = open.reduce<Seat | null>((a, b) => (a && cost(a) <= cost(b) ? a : b), null);
    if (!s) return null;
    Object.assign(s, noScore(), { player, away: false, ready: false, wanted: null });
    this.choose(s, wish);
    this.man(s);
    return s;
  }

  /** The player goes; a bot takes over, unless the battle is without any. */
  leave(s: Seat): void {
    if (s.player === null) return;
    Object.assign(s, noScore(), { player: null, away: false, ready: false });
    const p = this.planeOf(s);
    if (this.setup.bots === null && s.flying && p) this.world.retire(p);
    else this.man(s);
  }

  /** A bot flies for a player who is not there, until he comes back. */
  setAway(s: Seat, away: boolean): void {
    if (s.player === null || s.away === away) return;
    s.away = away;
    this.man(s);
  }

  /** What the player takes the next time; types that are not his are left alone. */
  choose(s: Seat, c: Partial<Choice>): void {
    if (c.type && typesFor(this.setup, s.team).includes(c.type)) s.type = s.wanted = c.type;
    if (c.start && fromFields(this.setup, s.type)) s.start = c.start;
    if (c.bombs !== undefined) s.bombs = c.bombs;
    if (c.special !== undefined) s.special = c.special;
    s.special = this.allowed(s);
  }

  /** The nuclear bomb a player has asked for; null when the rules do not know it. */
  private allowed({ special, type }: Seat): Special | null {
    if (!special) return null;
    const map = this.world.ground.map ?? mapOfMatch(this.setup);
    return (
      weaponsFor(this.setup, map, type).find(
        (w) => w.weapon === special.weapon && w.kt === special.kt,
      ) ?? null
    );
  }

  /** The player wants to start again as soon as he may. */
  ask(s: Seat): void {
    if (!s.flying) s.ready = true;
  }

  /** Whether a player may end his flight here without a loss: nobody is near who could stop him. */
  mayLeave(s: Seat): boolean {
    const p = this.planeOf(s);
    if (!s.flying || p?.status !== 'flying' || this.hunted(p) || this.caught(p)) return false;
    return this.mode.mayLeave?.(this, s) ?? outOfBattle(p, this.world.planes, this.arena);
  }

  /** A missile is after it: nobody leaves the battle from under it. */
  private hunted(p: Plane): boolean {
    return this.world.missiles.some((m) => m.target === p.id && m.fooled === 0);
  }

  /** A nuclear bomb falls, or its wave comes, and flying on would not be enough to live through it. */
  private caught(p: Plane): boolean {
    const { bombs, bursts, ground } = this.world;
    if (bombs.some((b) => b.kt > 0 && b.by === p.id)) return true;
    const w = warningFor(p, bombs, bursts.list, ground);
    return w !== null && !harmless(w);
  }

  /** Flies home, out of the battle; the aircraft is saved. */
  goHome(s: Seat): void {
    if (this.mayLeave(s)) this.world.retire(this.planeOf(s)!);
  }

  /** Puts everybody in the air who has a place. */
  begin(): void {
    for (const s of this.seats) if (this.taken(s)) this.start(s, true);
    this.mode.begin?.(this);
  }

  step(): void {
    this.world.step();
    for (const e of this.world.drainEvents()) {
      this.events.push(e);
      if (e.kind === 'lost') this.credit(e.by, e.plane);
      if (e.kind === 'serviced') this.reload(this.world.plane(e.plane));
      if (e.kind === 'destroyed') {
        const by = this.owner.get(e.by);
        if (by && by.team !== this.world.thing(e.thing)?.team) by.destroyed++;
      }
    }
    if (this.world.tick % EVERY === 0) this.manage();
  }

  drainEvents(): BattleEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  private credit(by: number, plane: number): void {
    const winner = this.owner.get(by);
    if (!winner) return;
    if (winner.team !== this.world.plane(plane)?.team) winner.victories++;
    // Nobody is forgiven who takes his own people with him. That he is lost himself counts anyway.
    else if (by !== plane && this.world.bursts.list.some((b) => b.by === by)) winner.victories--;
  }

  /** On the airfield there is a new nuclear bomb only as long as the team has any. */
  private reload(p: Plane | undefined): void {
    if (!p?.special) return;
    const left = this.nukes.get(p.team) ?? 0;
    if (this.unused.has(p.id)) return;
    if (left > 0) {
      this.nukes.set(p.team, left - 1);
      this.unused.add(p.id);
    } else {
      p.bombs = 0;
      p.flight.burden = burdenOf(p);
    }
  }

  /** Follows the nuclear bombs that still hang where they were. */
  private count(): void {
    for (const id of this.unused) {
      const p = this.world.plane(id);
      if (p && p.bombs === p.load && p.status === 'flying') continue;
      this.unused.delete(id);
      // Brought home, it is there for somebody else.
      if (p && !p.lost && p.bombs === p.load)
        this.nukes.set(p.team, (this.nukes.get(p.team) ?? 0) + 1);
    }
  }

  /** Whether anybody flies from this place: a player, or a bot for him. */
  private taken(s: Seat): boolean {
    return s.player !== null || this.setup.bots !== null;
  }

  private byHand(s: Seat): boolean {
    return s.player !== null && !s.away;
  }

  /** Gives the controls of the present aircraft to whoever has the place. */
  private man(s: Seat): void {
    const p = this.planeOf(s);
    if (!p) return;
    p.name = s.player ?? AIRCRAFT[p.type].shortName;
    if (!s.flying) return;
    this.world.handOver(p, this.byHand(s) ? 'player' : 'bot', this.skill(s), this.route(s));
    this.mode.manned?.(this, s, p);
  }

  private skill(s: Seat): number {
    const usual = SKILLS[this.setup.bots ?? 1] + (this.mode.handicap?.(this.setup, s.team) ?? 0);
    return clamp(usual + this.rng.range(-0.08, 0.08), 0.05, 1);
  }

  private route(s: Seat): Vec3[] {
    return this.mode.route(this, s);
  }

  private manage(): void {
    this.mode.watch?.(this);
    this.count();
    for (const s of this.seats) {
      if (s.flying) this.follow(s);
      else if (!this.end && this.taken(s) && this.time >= s.back) {
        if (this.byHand(s) && !s.ready) continue;
        if (this.mode.mayStart(this, s)) this.start(s, false);
        else if (this.byHand(s)) this.takeOver(s);
      }
    }
    if (!this.mode.keeps) this.tidy();
    if (this.end) return;
    this.end = this.mode.decide(this);
    if (this.end) this.decided = this.time;
  }

  /** Notices the end of a flight, and sends bots out of the battle that are of no use any more. */
  private follow(s: Seat): void {
    const p = this.planeOf(s);
    if (p?.status === 'flying') {
      const home = p.mind?.mode === 'home' && !this.mode.keeps && !this.mode.lands;
      if (home && !this.hunted(p) && outOfBattle(p, this.world.planes, this.arena))
        this.world.retire(p);
      else return;
    }
    s.flying = false;
    s.ready = false;
    s.shots += p?.shots ?? 0;
    s.hits += p?.hits ?? 0;
    s.back = this.time + (p?.lost ? this.mode.pause : TURNAROUND);
    if (!p?.lost) return;
    s.losses++;
    this.mode.lost?.(this, s);
  }

  private start(s: Seat, first: boolean): void {
    s.type = this.byHand(s) ? (s.wanted ?? s.type) : s.usual;
    const spec = AIRCRAFT[s.type];
    const place = this.mode.place(this, s, first);
    const clear = outOfBlast(this.world, place.position, isHeavy(spec));
    // The wave has to pass first.
    if (!clear) return;
    if (clear !== place.position) {
      // Pushed aside by an explosion, nobody begins with his nose towards it.
      const { x, z } = place.position;
      place.heading = Math.atan2(clear.x - x, -(clear.z - z));
      place.position = clear;
    }
    const left = this.nukes.get(s.team) ?? 0;
    const special = this.byHand(s) && left > 0 ? this.allowed(s) : null;
    const leader = first ? this.mode.leader?.(this, s) : null;
    const index = leader ? this.world.planes.findIndex((p) => p.id === leader.plane) : -1;
    const field = this.arena.home[spec.side] ?? this.deckOf(s);
    // Bots start in the air: nobody waits for them to climb.
    const slot =
      field && s.start === 'field' && this.byHand(s) ? freeSlot(field, this.world) : null;
    const entry: Entry = {
      side: spec.side,
      type: s.type,
      position: place.position,
      heading: place.heading,
      speed: indicatedToTrue(
        (spec.role === 'fighter' ? 105 : 85) * eraOf(s.type).pace,
        place.position.y,
      ),
      skill: this.skill(s),
      route: this.route(s),
      ...(s.bombs ? { bombs: true } : {}),
      ...(special ? { special } : {}),
      ...(index < 0 ? {} : { leader: index }),
      ...(field && slot !== null ? { parked: { field: field.name, slot } } : {}),
      ...this.mode.entry?.(this, s, first),
      team: s.team,
      pilot: this.byHand(s) ? 'player' : 'bot',
      ...(s.player === null ? {} : { name: s.player }),
    };
    const p = this.world.enter(entry);
    s.plane = p.id;
    s.flying = true;
    s.ready = false;
    this.owner.set(p.id, s);
    if (!special) return;
    // Every single one counts, also below an aircraft that has room for four.
    p.load = p.bombs = 1;
    p.flight.burden = burdenOf(p);
    this.nukes.set(s.team, left - 1);
    this.unused.add(p.id);
  }

  /** The ship of a side, for whoever can come back to it. */
  private deckOf(s: Seat): Field | null {
    const { gear, side } = AIRCRAFT[s.type];
    const { fields } = this.world.ground;
    return (gear.hook && fields.find((f) => f.deck && f.side === side && f.length > 0)) || null;
  }

  /** When no aircraft is left in stock, a player gets one that a bot of his team flies. */
  private takeOver(s: Seat): void {
    let best: Seat | null = null;
    let most = 0.35;
    for (const o of this.seats) {
      const p = this.planeOf(o);
      if (o.team !== s.team || !o.flying || !p?.mind || o.player !== null || p.grounded) continue;
      if (condition(p) <= most) continue;
      most = condition(p);
      best = o;
    }
    if (!best) return;
    s.plane = best.plane;
    s.flying = true;
    s.ready = false;
    best.plane = 0;
    best.flying = false;
    best.back = this.time + this.mode.pause;
    this.owner.set(s.plane, s);
    this.man(s);
  }

  /** Clears away what has been lying around for long enough. */
  private tidy(): void {
    for (const p of [...this.world.planes]) {
      if (p.status !== 'gone' && p.status !== 'down') continue;
      const since = this.ended.get(p.id) ?? this.time;
      this.ended.set(p.id, since);
      if (this.time - since < (p.status === 'gone' ? REMAINS : WRECKS)) continue;
      // It may still win from the grave.
      if (this.world.missiles.some((m) => m.by === p.id)) continue;
      if (this.world.bombs.some((b) => b.by === p.id && b.run >= 0)) continue;
      this.world.clearAway(p);
      this.ended.delete(p.id);
      // Its bomb may still win, or its wave.
      if (!p.special) this.owner.delete(p.id);
      for (const s of this.seats) if (s.plane === p.id) s.plane = 0;
    }
  }
}

const noScore = (): Pick<Seat, 'victories' | 'destroyed' | 'losses' | 'shots' | 'hits'> => ({
  victories: 0,
  destroyed: 0,
  losses: 0,
  shots: 0,
  hits: 0,
});
