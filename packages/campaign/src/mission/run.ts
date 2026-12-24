import { AIRCRAFT, type Side } from '@df3d/aircraft';
import { clamp, createRng, vec, type Rng } from '@df3d/shared';
import {
  besideLeader,
  homeField,
  type Entry,
  type Placement,
  type Plane,
  type Thing,
  type World,
} from '@df3d/sim';
import { indicatedToTrue, type Ground } from '@df3d/world';
import { WING_CALLS } from '../missions/places.ts';
import { theatre } from '../theatre.ts';
import {
  scaled,
  type FlightPlan,
  type Goal,
  type Level,
  type Mission,
  type Test,
} from './types.ts';

/** How much better or worse than planned enemies are at each level. */
const ENEMY_SKILL = [-0.27, 0, 0.18] as const;
const GUNNERS = [0.25, 0.5, 0.75] as const;
/** The run looks at the battle every so many steps. */
const EVERY = 12;
/** After a take-off the action begins this close (m) to the meeting point, or after this time (s). */
const MEETING = 5500;
const LONGEST_CLIMB = 260;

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
}

export interface GoalState {
  goal: Goal;
  state: 'open' | 'done' | 'lost';
  /** Losses so far and the number that decides, when the goal counts them. */
  now: number;
  of: number;
}

export interface RadioLine {
  from: string;
  /** The pilot behind the call, when he has a name of his own. */
  name?: string;
  text: string;
  at: number;
}

/** Why a mission was lost: the player went down, a goal failed, or time ran out. */
export type Failure = 'down' | 'goal' | 'late';

/**
 * A mission being flown: puts everybody in place, lets others enter in time, and judges the
 * goals. All it knows comes from the battle, so a mission repeats exactly like the battle itself.
 */
export class MissionRun {
  readonly mission: Mission;
  readonly options: MissionOptions;
  readonly goals: GoalState[];
  readonly radio: RadioLine[] = [];
  /** `opening`: on the way to the meeting point; `return`: everything needed is done. */
  stage: 'opening' | 'action' | 'return' = 'opening';
  outcome: 'won' | 'lost' | null = null;
  failure: Failure | null = null;
  landed = false;
  /** Time at which the action began, and at which it was decided. */
  private began = 0;
  decided = Infinity;
  private readonly rng: Rng;
  private readonly fired = new Set<number>();
  /** Since when an inner test of `for` has been true. */
  private readonly since = new Map<Test, number>();
  /** Index of the first aircraft of every group that has entered. */
  private readonly first = new Map<string, number>();
  private readonly parked = new Map<string, number>();
  private airborne = Infinity;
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
    return this.options.start === 'field' || this.mission.own.scramble === true;
  }

  private get side(): Side {
    return AIRCRAFT[this.mission.own.type].side;
  }

  /** Everything that is there when the battle starts. */
  setup(ground: Ground): { entries: Entry[]; things: Placement[] } {
    const { mission } = this;
    const entries = this.own();
    if (!this.waitsForPlayer())
      for (const f of mission.flights)
        if (!f.waits) entries.push(...this.entriesOf(f, entries.length));
    const things = theatre(ground, { guns: true, convoy: mission.convoy ?? false });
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

  /** Enemy gunners are as good as the level says. */
  private manned(things: readonly Placement[]): Placement[] {
    const skill = GUNNERS[this.options.level];
    return things.map((t) => (t.side === this.side ? t : { ...t, skill }));
  }

  /** The enemy does not come before the player has had time to climb. */
  private waitsForPlayer(): boolean {
    return this.options.start === 'field' && !this.mission.own.scramble;
  }

  private own(): Entry[] {
    const { own } = this.mission;
    const { level, bot, wing = [] } = this.options;
    const count = 1 + scaled(own.wingmen, level);
    const speed = indicatedToTrue(105, own.at.y);
    this.first.set('player', 0).set('wing', 1);
    if (this.onField) this.parked.set(own.field, count);
    return Array.from({ length: count }, (_, i) => {
      const mate = wing[i - 1];
      const plan = i === 0 ? own.duty : own.wing;
      return {
        side: this.side,
        type: own.type,
        pilot: i === 0 && bot === undefined ? 'player' : 'bot',
        group: i === 0 ? 'player' : 'wing',
        ...(mate ? { name: mate.name } : {}),
        skill: i === 0 ? (bot ?? 0.5) : (mate?.skill ?? 0.45),
        position: besideLeader(own.at, own.heading, i, false),
        heading: own.heading,
        speed,
        route: [vec(own.at.x, own.at.y, own.at.z)],
        ...(i > 0 ? { leader: 0 } : {}),
        // What they are sent against may not be there yet.
        ...(plan?.orders && !this.waitsForPlayer() ? { orders: plan.orders } : {}),
        ...(plan?.prefer ? { prefer: plan.prefer } : {}),
        ...(plan?.only ? { only: plan.only } : {}),
        ...((i === 0 ? own.bombs : own.wing?.bombs) ? { bombs: true } : {}),
        ...(this.onField ? { parked: { field: own.field, slot: i } } : {}),
      } satisfies Entry;
    });
  }

  private entriesOf(f: FlightPlan, index: number): Entry[] {
    const { level } = this.options;
    const enemy = f.side !== this.side;
    const bomber = AIRCRAFT[f.type].role === 'bomber';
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
        speed: f.speed ?? indicatedToTrue(bomber ? 82 : 100, f.at.y),
        route: f.route.map((p) => vec(p.x, p.y, p.z)),
        ...(f.leaves ? { leaves: true } : {}),
        ...(leader === undefined ? {} : { leader }),
        ...(f.orders ? { orders: f.orders } : {}),
        ...(f.prefer ? { prefer: f.prefer } : {}),
        ...(f.bombs ? { bombs: true } : {}),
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
    const player = world.planes[0]!;
    if (this.stage === 'opening') this.open(world, player);
    if (this.stage === 'opening') {
      if (player.lost && !this.outcome) this.fail('down', world);
      return;
    }
    this.pull(world);
    this.judge(world, player);
    if (this.stage === 'return' && !this.landed && this.test({ kind: 'landed' }, world))
      this.landed = true;
    const shown = this.shown();
    for (const p of world.planes)
      if (p.mind && (p.group === 'player' || p.group === 'wing')) p.mind.focus = shown;
    if (player.mind && this.recalled === Infinity) this.guide(world, player, shown);
    // Those who still have something to do may finish it.
    if (world.time > this.recalled + (shown.size > 0 ? 150 : 12)) this.sendHome(world);
  }

  private open(world: World, player: Plane): void {
    if (!player.grounded && this.airborne === Infinity) this.airborne = world.time;
    const { own, flights } = this.mission;
    const { x, z } = player.flight.position;
    const there =
      !this.waitsForPlayer() ||
      Math.hypot(x - own.at.x, z - own.at.z) < MEETING ||
      world.time - this.airborne > LONGEST_CLIMB;
    if (!there) return;
    this.stage = 'action';
    this.began = world.time;
    if (!this.waitsForPlayer()) return;
    for (const f of flights) if (!f.waits) this.enter(world, f);
    for (const t of this.manned(this.special(world.ground))) world.place(t);
    for (const p of world.planes) {
      const plan = p.group === 'player' ? own.duty : p.group === 'wing' ? own.wing : undefined;
      if (plan?.orders) world.order(p, plan.orders);
    }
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
  private say(line: { from: string; text: string }, world: World): void {
    const call = WING_CALLS.indexOf(line.from);
    if (call < 0) {
      this.radio.push({ ...line, at: world.time });
      return;
    }
    const wing = this.planes('wing', world);
    const flying = (i: number): boolean => wing[i]?.status === 'flying';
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

  private judge(world: World, player: Plane): void {
    for (const g of this.goals) {
      if (g.goal.tally) g.now = this.gone(g.goal.tally.group, world);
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
    else if (player.lost) this.fail('down', world);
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

  /** A bot in the seat of the player is told where the enemy is, as the display tells a player. */
  private guide(world: World, player: Plane, shown: ReadonlySet<string>): void {
    const mind = player.mind!;
    if (mind.mode !== 'cruise' || mind.attack) return;
    const { x, z } = player.flight.position;
    let least = Infinity;
    for (const q of world.planes) {
      if (!shown.has(q.group) || q.status !== 'flying') continue;
      const { position: at, velocity: v } = q.flight;
      const away = Math.hypot(at.x - x, at.z - z);
      if (away > least) continue;
      least = away;
      // Meets them on their way, a little higher.
      const time = away / 280;
      mind.route = [vec(at.x + v.x * time, at.y + 300, at.z + v.z * time)];
      mind.leg = 0;
    }
  }

  /** Groups the player should look at now. */
  shown(): ReadonlySet<string> {
    return new Set(this.goals.flatMap((g) => (g.state === 'open' ? (g.goal.shows ?? []) : [])));
  }

  /** Everything is done but the way back. */
  get homeward(): boolean {
    return this.stage === 'return' || this.recalled < Infinity;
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

  private planes(group: string, world: World): Plane[] {
    return world.planes.filter((p) => p.group === group);
  }

  private things(group: string, world: World): Thing[] {
    return world.things.filter((t) => t.group === group);
  }

  /** How many of a group are shot down or destroyed. */
  gone(group: string, world: World): number {
    return (
      this.planes(group, world).filter((p) => p.lost).length +
      this.things(group, world).filter((t) => t.status === 'destroyed' || t.status === 'falling')
        .length
    );
  }

  private test(t: Test, world: World): boolean {
    const { level } = this.options;
    switch (t.kind) {
      case 'after':
        return world.time - this.began >= t.seconds;
      case 'destroyed':
        return this.gone(t.group, world) >= scaled(t.count, level);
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
      case 'landed': {
        const p = world.planes[0]!;
        return p.status === 'flying' && p.still > 1.5 && homeField(p, world.ground) !== null;
      }
      case 'done':
        return this.goals.some((g) => g.goal.id === t.goal && g.state === 'done');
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
