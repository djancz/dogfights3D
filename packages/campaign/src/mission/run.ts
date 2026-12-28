import { AIRCRAFT, eraOf, TARGETS, type Role, type Side } from '@df3d/aircraft';
import { clamp, createRng, msg, vec, type Rng } from '@df3d/shared';
import {
  besideLeader,
  faded,
  homeField,
  type Entry,
  type Placement,
  type Plane,
  type Thing,
  type World,
} from '@df3d/sim';
import { indicatedToTrue, type Ground } from '@df3d/world';
import { WING_CALLS } from '../missions/places.ts';
import { theatre } from '../theatres/index.ts';
import { outThere, wayOut } from './exit.ts';
import { guide } from './guide.ts';
import type { Failure, RadioLine, Stage, Story } from './story.ts';
import {
  scaled,
  type FlightPlan,
  type Goal,
  type Level,
  type Mission,
  type OwnFlight,
  type Spot,
  type Test,
  type Trigger,
} from './types.ts';

/** How much better or worse than planned enemies are at each level. */
const ENEMY_SKILL = [-0.27, 0, 0.18] as const;
const GUNNERS = [0.25, 0.5, 0.75] as const;
/** Indicated speed (m/s) at which each kind enters, for the pace of 1940. */
const ENTERS: Readonly<Record<Role, number>> = {
  fighter: 100,
  diveBomber: 82,
  torpedoBomber: 82,
  bomber: 82,
};
/** The run looks at the battle every so many steps. */
const EVERY = 12;
/** After a take-off the action begins this close (m) to the meeting point, or after this time (s). */
const MEETING = 5500;
const LONGEST_CLIMB = 260;
/** Whoever still stands on the strip after so many seconds does not want to fly. */
const LONGEST_STAND = 900;
/** The same where they have to be high up first. */
const LONGEST_HIGH_CLIMB = 600;
/** Radius (m) of the circle they climb in. */
const HOLDING = 3200;

export interface Wingman {
  name: string;
  skill: number;
}

export interface MissionOptions {
  level: Level;
  start: 'air' | 'field';
  seed: number;
  /** A bot of this skill flies instead of the player: for tests and for the balance. */
  bot?: number;
  wing?: readonly Wingman[];
  /**
   * Several players fly together: whatever they fly belongs to the group `player`, the rest of
   * the flight to `wing`. The mission goes on as long as anybody of the flight does.
   */
  crew?: boolean;
}

export interface GoalState {
  goal: Goal;
  state: 'open' | 'done' | 'lost';
  /** Losses so far and the number that decides, when the goal counts them. */
  now: number;
  of: number;
}

/**
 * A mission being flown: puts everybody in place, lets others enter in time, and judges the
 * goals. All it knows comes from the battle, so a mission repeats exactly like the battle itself.
 */
export class MissionRun {
  readonly mission: Mission;
  readonly options: MissionOptions;
  readonly goals: GoalState[];
  readonly radio: RadioLine[] = [];
  stage: Stage = 'opening';
  outcome: 'won' | 'lost' | null = null;
  failure: Failure | null = null;
  /** The player is home: he stands on his strip, or has left the map if he has none here. */
  landed = false;
  /** Where those without a strip leave the map. */
  private exit: Spot | null = null;
  /** Time at which the action began, and at which it was decided. */
  private began = 0;
  decided = Infinity;
  private readonly rng: Rng;
  private readonly fired = new Set<number>();
  /** Who has been in the air. */
  private readonly flown = new Set<number>();
  /** Since when an inner test of `for` has been true. */
  private readonly since = new Map<Test, number>();
  /** Index of the first aircraft of every group that has entered. */
  private readonly first = new Map<string, number>();
  private readonly parked = new Map<string, number>();
  private airborne = Infinity;
  /** Victories and hits of the players of a crew, and those already looked at by aircraft. */
  private readonly byHand = { victories: 0, hits: 0 };
  private readonly credited = new Map<number, { victories: number; hits: number }>();
  /** Time from which the own side goes home. */
  private recalled = Infinity;

  constructor(mission: Mission, options: MissionOptions) {
    this.mission = mission;
    this.options = options;
    this.rng = createRng(options.seed * 7 + 3);
    this.goals = mission.goals.map((goal) => ({
      goal,
      state: 'open',
      now: 0,
      of: goal.tally ? scaled(goal.tally.of, options.level) : 0,
    }));
  }

  private get onField(): boolean {
    const { field, scramble } = this.mission.own;
    return field !== undefined && (this.options.start === 'field' || scramble === true);
  }

  /** Aircraft of the own flight, that of the player among them. */
  get size(): number {
    return 1 + scaled(this.mission.own.wingmen, this.options.level);
  }

  get side(): Side {
    return AIRCRAFT[this.mission.own.type].side;
  }

  /** Everything that is there when the battle starts. */
  setup(ground: Ground): { entries: Entry[]; things: Placement[] } {
    const { mission } = this;
    const entries = this.own();
    if (!this.waitsForPlayer())
      for (const f of mission.flights)
        if (!f.waits) entries.push(...this.entriesOf(f, entries.length));
    const things = mission.bare
      ? []
      : theatre(ground, { guns: true, convoy: mission.convoy ?? false });
    return {
      entries,
      things: this.waitsForPlayer()
        ? this.manned(things)
        : this.manned([...things, ...this.special(ground)]),
    };
  }

  /** What stands and moves only in this mission. */
  private special(ground: Ground): Placement[] {
    return this.mission.things?.(ground, this.options.level) ?? [];
  }

  /** Enemy gunners are as good as the level says; those with a skill of their own differ as much. */
  private manned(things: readonly Placement[]): Placement[] {
    const skill = GUNNERS[this.options.level];
    const { manned } = this.mission;
    return things.map((t) => {
      if (t.side === this.side) return t;
      const idle = manned && TARGETS[t.kind].on === 'land' && !manned.includes(t.kind);
      return {
        ...t,
        skill: t.skill === undefined ? skill : t.skill * 2 * skill,
        ...(idle ? { silent: true } : {}),
      };
    });
  }

  /** The enemy does not come before the player has had time to climb. */
  private waitsForPlayer(): boolean {
    return this.onField && !this.mission.own.scramble;
  }

  private own(): Entry[] {
    const { own } = this.mission;
    const { bot, wing = [] } = this.options;
    const count = this.size;
    const { role } = AIRCRAFT[own.type];
    const usual = role === 'fighter' ? 105 : ENTERS[role];
    const speed = indicatedToTrue(usual * eraOf(own.type).pace, own.at.y);
    // Nobody can climb on the spot: round and round until everybody is high enough.
    const route =
      own.high && this.onField
        ? [1, 2, 3, 4].map((k) => {
            const a = own.heading + (k * Math.PI) / 2;
            return vec(
              own.at.x + Math.sin(a) * HOLDING,
              own.at.y,
              own.at.z - Math.cos(a) * HOLDING,
            );
          })
        : (own.route ?? [own.at]).map((p) => vec(p.x, p.y, p.z));
    this.first.set('player', 0).set('wing', 1);
    const field = this.onField ? own.field : undefined;
    if (field !== undefined) this.parked.set(field, count);
    return Array.from({ length: count }, (_, i) => {
      const mate = wing[i - 1];
      const plan = i === 0 ? own.duty : own.wing;
      return {
        side: this.side,
        type: own.type,
        pilot: i === 0 && bot === undefined ? 'player' : 'bot',
        group: i === 0 ? 'player' : 'wing',
        ...(mate ? { name: mate.name } : {}),
        skill: i === 0 ? (bot ?? 0.5) : (mate?.skill ?? own.wing?.skill ?? 0.45),
        position: besideLeader(own.at, own.heading, i, false),
        heading: own.heading,
        speed,
        route,
        ...(i > 0 ? { leader: 0 } : {}),
        // What they are sent against may not be there yet.
        ...(plan?.orders && !this.waitsForPlayer() ? { orders: plan.orders } : {}),
        ...(plan?.prefer ? { prefer: plan.prefer } : {}),
        ...(plan?.only ? { only: plan.only } : {}),
        ...((i === 0 ? own.bombs : own.wing?.bombs) ? { bombs: true } : {}),
        ...(i === 0 && own.special ? { special: own.special } : {}),
        ...(field === undefined ? {} : { parked: { field, slot: i } }),
      } satisfies Entry;
    });
  }

  private entriesOf(f: FlightPlan, index: number): Entry[] {
    const { level } = this.options;
    const enemy = f.side !== this.side;
    const { role } = AIRCRAFT[f.type];
    const bomber = role === 'bomber';
    const to = f.route[0] ?? { ...f.at, x: 0, z: 0 };
    const heading = Math.atan2(to.x - f.at.x, -(to.z - f.at.z));
    const charge = f.escorts === undefined ? undefined : this.first.get(f.escorts);
    this.first.set(f.group, index);
    const slot = f.field === undefined ? 0 : (this.parked.get(f.field) ?? 0);
    const count = scaled(f.count, level);
    if (f.field !== undefined) this.parked.set(f.field, slot + count);
    return Array.from({ length: count }, (_, i) => {
      const usual = f.skill + (enemy ? ENEMY_SKILL[level] : 0) + this.rng.range(-0.07, 0.07);
      const ace = i === 0 ? f.ace : undefined;
      const leader = charge ?? (i > 0 ? index : undefined);
      return {
        side: f.side,
        type: f.type,
        pilot: 'bot',
        group: ace ? 'ace' : f.group,
        ...(ace ? { name: ace.name } : {}),
        skill: clamp(ace ? ace.skill + ENEMY_SKILL[level] * 0.6 : usual, 0.06, 1),
        position: besideLeader(vec(f.at.x, f.at.y, f.at.z), heading, i, bomber),
        heading,
        speed: f.speed ?? indicatedToTrue(ENTERS[role] * eraOf(f.type).pace, f.at.y),
        route: f.route.map((p) => vec(p.x, p.y, p.z)),
        ...(f.leaves ? { leaves: true } : {}),
        ...(f.afar ? { afar: true } : {}),
        ...(leader === undefined ? {} : { leader }),
        ...(f.orders ? { orders: f.orders } : {}),
        ...(f.prefer ? { prefer: f.prefer } : {}),
        ...(f.bombs ? { bombs: true } : {}),
        ...(f.special ? { special: f.special } : {}),
        ...(f.unarmed ? { unarmed: true } : {}),
        ...(f.only ? { only: f.only } : {}),
        ...(f.field === undefined ? {} : { parked: { field: f.field, slot: slot + i } }),
      } satisfies Entry;
    });
  }

  private enter(world: World, f: FlightPlan): void {
    for (const e of this.entriesOf(f, world.planes.length)) world.enter(e);
  }

  /** To be called after every step of the battle. */
  watch(world: World): void {
    if (world.tick % EVERY !== 0) return;
    for (const p of world.planes) if (!p.grounded) this.flown.add(p.id);
    if (this.options.crew) this.credit(world);
    if (this.stage === 'opening') this.open(world);
    if (this.stage === 'opening') {
      if (this.outcome) return;
      if (this.beaten(world)) this.fail('down', world);
      else if (this.airborne === Infinity && world.time > LONGEST_STAND) this.fail('late', world);
      return;
    }
    this.pull(world);
    this.judge(world);
    if (this.stage === 'return' && !this.landed && this.test({ kind: 'landed' }, world))
      this.landed = true;
    if (this.mission.own.field === undefined) this.leave(world);
    const shown = this.shown();
    const { against } = this.mission.own.wing ?? {};
    const theirs = against === undefined ? shown : new Set([against]);
    for (const p of world.planes)
      if (p.mind && (p.group === 'player' || p.group === 'wing'))
        p.mind.focus = p.group === 'wing' ? theirs : shown;
    if (this.recalled === Infinity)
      for (const p of this.planes('player', world)) guide(world, p, shown);
    // Those who still have something to do may finish it.
    if (world.time > this.recalled + (shown.size > 0 ? 150 : 12)) this.sendHome(world);
  }

  /** Without a strip here the way home ends at the edge of the map. */
  private leave(world: World): void {
    if (this.recalled === Infinity) return;
    const flying = this.leading(world).filter((p) => p.status === 'flying');
    const { ground } = world;
    if (flying[0]) this.exit ??= wayOut(ground, this.side, flying[0].flight.position);
    if (this.stage !== 'return') return;
    for (const p of flying) {
      if (p.pilot !== 'player' || !outThere(ground, this.side, p.flight.position)) continue;
      this.landed = true;
      // The others of a crew may still be on their way.
      if (this.options.crew) world.retire(p);
    }
  }

  /** Players and bots take turns in the aircraft of a crew: what is hit belongs to whoever flies. */
  private credit(world: World): void {
    for (const p of world.planes.slice(0, this.size)) {
      const seen = this.credited.get(p.id);
      if (p.pilot === 'player') {
        this.byHand.victories += p.victories - (seen?.victories ?? 0);
        this.byHand.hits += p.hits - (seen?.hits ?? 0);
      }
      this.credited.set(p.id, { victories: p.victories, hits: p.hits });
    }
  }

  /** Those who can begin the mission and lose it: the player, or everybody of a crew who flies. */
  private leading(world: World): Plane[] {
    if (!this.options.crew) return [world.planes[0]!];
    return world.planes.filter(
      (p) => (p.group === 'player' || p.group === 'wing') && p.status === 'flying',
    );
  }

  private beaten(world: World): boolean {
    return this.leading(world).every((p) => p.lost);
  }

  private open(world: World): void {
    const { own, flights } = this.mission;
    const leading = this.leading(world);
    if (this.airborne === Infinity && leading.some((p) => !p.grounded)) this.airborne = world.time;
    const near = ({ flight: { position: q } }: Plane): boolean =>
      Math.hypot(q.x - own.at.x, q.z - own.at.z) < MEETING * eraOf(own.type).reach &&
      q.y > own.at.y * (own.high ?? 0);
    const longest = own.high ? LONGEST_HIGH_CLIMB : LONGEST_CLIMB;
    const there =
      !this.waitsForPlayer() ||
      leading.some(near) ||
      world.time - this.airborne > longest / eraOf(own.type).pace;
    if (!there) return;
    this.stage = 'action';
    this.began = world.time;
    if (!this.waitsForPlayer()) return;
    for (const f of flights) if (!f.waits) this.enter(world, f);
    for (const t of this.manned(this.special(world.ground))) world.place(t);
    for (const p of world.planes) {
      const orders = this.planOf(p)?.orders;
      if (orders) world.order(p, orders);
    }
  }

  /** What a bot in this place of the own flight has to do. */
  private planOf(p: Plane): OwnFlight['wing'] {
    const { own } = this.mission;
    return p.group === 'player' ? own.duty : p.group === 'wing' ? own.wing : undefined;
  }

  /** Tells a bot that has just taken over an aircraft of the own flight what it is there for. */
  brief(world: World, p: Plane): void {
    const plan = this.planOf(p);
    if (!p.mind || !plan) return;
    p.mind.prefer = plan.prefer ?? null;
    p.mind.only = plan.only ?? null;
    if (plan.orders && this.stage === 'action') world.order(p, plan.orders);
  }

  /** Lets the triggers go whose time has come. */
  private pull(world: World): void {
    this.mission.triggers.forEach((t, i) => {
      if (this.fired.has(i) || !this.test(t.when, world)) return;
      this.fired.add(i);
      if (t.radio) this.say(t.radio, world);
      for (const g of t.enter ?? [])
        for (const f of this.mission.flights) if (f.group === g) this.enter(world, f);
      if (t.orders)
        for (const p of world.planes)
          if (p.group === t.orders.group && p.status === 'flying') world.order(p, t.orders.orders);
      if (t.halt) world.halt(t.halt);
      if (t.recall) this.recalled = world.time;
    });
  }

  /** Somebody else of the wing speaks for a pilot who is down; nobody does when all are. */
  private say({ wing: ours, ...line }: NonNullable<Trigger['radio']>, world: World): void {
    if (ours && !world.planes.some((p) => p.group === 'wing' && p.status === 'flying')) return;
    const call = WING_CALLS.indexOf(line.from);
    if (call < 0) {
      this.radio.push({ ...line, at: world.time });
      return;
    }
    // Behind the leader, in the order of their calls; players speak for themselves.
    const wing = world.planes.slice(1, this.size);
    const flying = (i: number): boolean => wing[i]?.status === 'flying' && wing[i].group === 'wing';
    const i = flying(call) ? call : wing.findIndex((_, k) => flying(k));
    if (i < 0) return;
    const { name, type } = wing[i]!;
    this.radio.push({
      from: WING_CALLS[i]!,
      text: line.text,
      at: world.time,
      ...(name === AIRCRAFT[type].shortName ? {} : { name }),
    });
  }

  private judge(world: World): void {
    for (const g of this.goals) {
      const { tally } = g.goal;
      if (tally)
        g.now = tally.share ? this.harm(tally.group, world) : this.gone(tally.group, world);
      if (g.state !== 'open') continue;
      // What is lost and done at the same moment is lost.
      if (g.goal.lost && this.test(g.goal.lost, world)) g.state = 'lost';
      else if (this.test(g.goal.done, world)) g.state = 'done';
    }
    if (this.outcome) return;
    const needed = this.goals.filter((g) => g.goal.needed);
    if (needed.every((g) => g.state === 'done')) {
      this.stage = 'return';
      this.decide('won', world);
    } else if (needed.some((g) => g.state === 'lost')) this.fail('goal', world);
    else if (this.beaten(world)) this.fail('down', world);
    else if (world.time - this.began > this.mission.limit) this.fail('late', world);
  }

  private fail(why: Failure, world: World): void {
    this.failure = why;
    this.decide('lost', world);
  }

  private decide(outcome: 'won' | 'lost', world: World): void {
    this.outcome = outcome;
    this.decided = world.time;
    this.recalled = Math.min(this.recalled, world.time);
  }

  /** Groups that matter now. */
  private shown(): ReadonlySet<string> {
    return new Set(this.goals.flatMap((g) => (g.state === 'open' ? (g.goal.shows ?? []) : [])));
  }

  /** Seconds until it is too late for the goals. */
  left(now: number): number {
    return Math.max(0, this.mission.limit - (this.stage === 'opening' ? 0 : now - this.began));
  }

  /** What the display shows. */
  story(ground: Ground): Story {
    const { own } = this.mission;
    const field = ground.fields.find((f) => f.name === own.field);
    // Everything is done but the way back.
    const homeward = this.stage === 'return' || this.recalled < Infinity;
    return {
      goals: this.goals.map(({ goal: g, state, now, of }) => ({
        text: g.text,
        needed: g.needed,
        state,
        now,
        of,
        ...(g.tally?.share ? { share: true as const } : {}),
        guards: g.lost?.kind === 'destroyed' && g.lost.group === g.tally?.group,
        shows: g.shows ?? [],
      })),
      radio: this.radio,
      way:
        this.stage === 'opening'
          ? { name: msg('Meeting point'), ...own.at }
          : homeward && field
            ? { name: field.name, x: field.x, y: field.y + 40, z: field.z }
            : homeward && this.exit
              ? { name: msg('Way home'), ...this.exit }
              : null,
      stage: this.stage,
      field: own.field ?? '',
      outcome: this.outcome,
      failure: this.failure,
      landed: this.landed,
    };
  }

  /** The others turn home when nobody is left to fight. */
  private sendHome(world: World): void {
    for (const p of world.planes) {
      const m = p.mind;
      if (!m || p.side !== this.side || p.status !== 'flying' || p.grounded) continue;
      m.attack = null;
      if (m.mode === 'cruise') m.mode = 'home';
    }
  }

  /** A leader with a name has a group of his own, but he belongs to his flight as well. */
  private planes(group: string, world: World): Plane[] {
    const led = this.mission.flights.some((f) => f.group === group && f.ace);
    const ace = led ? this.first.get(group) : undefined;
    return world.planes.filter((p, i) => p.group === group || i === ace);
  }

  private things(group: string, world: World): Thing[] {
    return world.things.filter((t) => t.group === group);
  }

  /** How many of a group are shot down or destroyed; a balloon torn off its cable is lost as well. */
  gone(group: string, world: World): number {
    return (
      this.planes(group, world).filter((p) => p.lost).length +
      this.things(group, world).filter(
        ({ status, kind }) =>
          status === 'destroyed' ||
          status === 'falling' ||
          (status === 'away' && TARGETS[kind].tethered),
      ).length
    );
  }

  /** Damage of the worst hit ship of a group, in hundredths of what sinks it. */
  private harm(group: string, world: World): number {
    const shares = this.things(group, world).map((t) =>
      t.status === 'whole' ? Math.min(0.99, t.damage / TARGETS[t.kind].toughness) : 1,
    );
    return Math.floor(Math.max(0, ...shares) * 100);
  }

  private test(t: Test, world: World): boolean {
    const { level } = this.options;
    switch (t.kind) {
      case 'after':
        return world.time - this.began >= t.seconds;
      case 'destroyed':
        return this.gone(t.group, world) >= scaled(t.count, level);
      case 'harmed':
        return this.harm(t.group, world) >= scaled(t.share, level);
      case 'victories':
      case 'hits': {
        const own = this.planes('player', world);
        const sum = this.options.crew
          ? this.byHand[t.kind]
          : own.reduce((n, p) => n + p[t.kind], 0);
        return sum >= scaled(t.count, level);
      }
      case 'through': {
        const planes = this.planes(t.group, world).filter((p) => p.status === 'gone' && !p.lost);
        const things = this.things(t.group, world).filter((o) => o.status === 'away');
        return planes.length + things.length >= scaled(t.count, level);
      }
      case 'out':
      case 'spent': {
        const planes = this.planes(t.group, world);
        return (
          planes.length > 0 &&
          planes.every(
            (p) =>
              p.status !== 'flying' ||
              p.mind?.mode === 'home' ||
              (t.kind === 'spent' && p.load > 0 && p.bombs === 0),
          )
        );
      }
      case 'near': {
        const close = (p: { x: number; z: number }): boolean =>
          Math.hypot(p.x - t.at.x, p.z - t.at.z) < t.within;
        return (
          this.planes(t.group, world).some(
            (p) => p.status === 'flying' && close(p.flight.position),
          ) || this.things(t.group, world).some((o) => o.status === 'whole' && close(o.position))
        );
      }
      case 'landed':
        return this.planes('player', world).some(
          (p) =>
            p.status === 'flying' &&
            p.still > 1.5 &&
            this.flown.has(p.id) &&
            homeField(p, world.ground) !== null,
        );
      case 'done':
        return this.goals.some((g) => g.goal.id === t.goal && g.state === 'done');
      case 'falling':
        return world.bombs.some((b) => b.kt > 0);
      case 'burst': {
        const { over } = t;
        return world.bursts.list.some(
          ({ at }) =>
            !over || Math.hypot(at.x - over.at.x, at.z - over.at.z) < scaled(over.within, level),
        );
      }
      case 'passed': {
        const { list } = world.bursts;
        const flying = this.planes(t.group, world).filter((p) => p.status === 'flying');
        // Whoever fell from the sky has not come through.
        return (
          list.length > 0 &&
          flying.length > 0 &&
          list.every((b) => faded(b) || flying.every((p) => b.struck.includes(p.id)))
        );
      }
      case 'for': {
        if (!this.test(t.test, world)) {
          this.since.delete(t);
          return false;
        }
        const from = this.since.get(t) ?? world.time;
        this.since.set(t, from);
        return world.time - from >= t.seconds;
      }
      case 'not':
        return !this.test(t.test, world);
      case 'all':
        return t.of.every((o) => this.test(o, world));
      case 'any':
        return t.of.some((o) => this.test(o, world));
    }
  }
}
