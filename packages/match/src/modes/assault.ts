import { AIRCRAFT, fighterOf, typeOf, type Side } from '@df3d/aircraft';
import { guide, theatre, type GoalView, type RadioLine } from '@df3d/campaign';
import { msg, vec, type Vec3 } from '@df3d/shared';
import { besideLeader, SKILLS, TEAM, type Entry, type Plane, type Thing } from '@df3d/sim';
import { indicatedToTrue } from '@df3d/world';
import type { Match, MatchEnd, Mode, Seat } from '../match.ts';
import { arenaAt, inArena, onMap, quietest, towardsMiddle, type Place } from '../places.ts';
import { SCENARIOS, type Scenario } from '../scenarios.ts';
import type { MatchSetup } from '../setup.ts';
import { byStock, end, mates } from './team.ts';

/**
 * Metres from the target towards the own side where everybody begins, and where he comes back; and
 * the height. The defenders meet the attack before it is there.
 */
const ATTACK = { first: 13_000, back: [13_000, 15_000], height: 3000 };
const DEFEND = { first: -2500, back: [5500, 7500], height: 3000 };
const ASIDE = [0, -2500, 2500, -5000, 5000];

const CONTROL = msg('Control');

/** One side attacks something on the ground or at sea before time runs out, the other defends it. */
export class Assault implements Mode {
  readonly pause = 8;
  readonly mayStart = byStock.mayStart;
  readonly lost = byStock.lost;
  private readonly scenario: Scenario;
  private readonly planes: MatchSetup['planes'];
  /** How many targets have to go. */
  private readonly need: number;
  private readonly attackers: number;
  private readonly defenders: number;
  /** Groups of attackers with bombs. */
  private readonly danger: ReadonlySet<string> = new Set(['strike', 'raid']);
  private readonly radio: RadioLine[] = [];
  private waves = 0;
  private gone = 0;
  private warned = false;

  constructor(setup: MatchSetup) {
    this.scenario = SCENARIOS[setup.scenario];
    this.planes = setup.planes;
    this.need = this.scenario.need[setup.planes as keyof Scenario['need']];
    this.attackers = TEAM[this.scenario.attackers];
    this.defenders = TEAM[this.scenario.attackers === 'allies' ? 'axis' : 'allies'];
  }

  arena: NonNullable<Mode['arena']> = (ground) => arenaAt(ground, this.scenario.at);

  seats: Mode['seats'] = () =>
    (['allies', 'axis'] as const satisfies readonly Side[]).flatMap((side) =>
      Array.from({ length: this.planes }, (_, i) => ({
        team: TEAM[side],
        type:
          (this.isStriker(TEAM[side], i) &&
            this.scenario.strikers !== 'fighter' &&
            typeOf('diveBomber', side, this.scenario.year)) ||
          fighterOf(side, this.scenario.year),
      })),
    );

  stock = (team: number): number =>
    this.planes * this.scenario.stock[team === this.attackers ? 'attack' : 'defend'];

  things: Mode['things'] = (ground) => [
    ...theatre(ground, { guns: true, convoy: this.scenario.convoy ?? false }),
    ...(this.scenario.things?.(ground) ?? []),
  ];

  place(m: Match, seat: Seat, first: boolean): Place {
    const { ground } = m.world;
    const { first: ahead, back, height } = seat.team === this.attackers ? ATTACK : DEFEND;
    const at = (away: number, aside: number): Vec3 =>
      onMap(ground, inArena(m.arena, end(seat) * away, aside, height));
    if (first) {
      const heading = towardsMiddle(m.arena, at(ahead, 0));
      const n = mates(m, seat).indexOf(seat);
      return { position: besideLeader(at(ahead, 0), heading, n, false), heading };
    }
    const places = back.flatMap((b) => ASIDE.map((a) => at(b, a)));
    const position = quietest(places, m.world, seat.team);
    return { position, heading: towardsMiddle(m.arena, position) };
  }

  /** Around the target, a little on the side from which the attack comes. */
  route(m: Match, seat: Seat): Vec3[] {
    const { height } = seat.team === this.attackers ? ATTACK : DEFEND;
    const from = -end({ team: this.defenders }) * 1500;
    return [1800, -1800].map((aside) => inArena(m.arena, from, aside, height));
  }

  /** Whether the bot of a seat attacks the target or keeps the sky clear. */
  private strikes(m: Match, seat: Seat): boolean {
    return this.isStriker(seat.team, mates(m, seat).indexOf(seat));
  }

  /** The same for the n-th seat of a team. */
  private isStriker(team: number, n: number): boolean {
    if (team !== this.attackers || this.scenario.raid) return false;
    // Every other one keeps the sky clear, and there are never more bombs than escorts.
    return n % 2 === 1;
  }

  entry(m: Match, seat: Seat): Partial<Entry> {
    const bot = seat.player === null || seat.away;
    const bombs = AIRCRAFT[seat.type].bombs !== null && (bot ? this.strikes(m, seat) : seat.bombs);
    return {
      bombs,
      group: bombs ? 'strike' : 'cover',
      ...(bot && bombs ? { orders: this.orders } : {}),
      // Half of the defenders look after the bombers.
      ...(bot && seat.team === this.defenders && this.scenario.raid
        ? { prefer: seat.id % 2 === 0 ? ('bomber' as const) : ('fighter' as const) }
        : {}),
    };
  }

  private get orders(): NonNullable<Entry['orders']> {
    return { group: this.scenario.targets, how: 'dive', runs: 1, thenHome: true };
  }

  /** A bot that finds bombs under its wings knows what they are for. */
  manned(m: Match, _: Seat, p: Plane): void {
    if (p.mind && p.bombs > 0) m.world.order(p, this.orders);
  }

  private targets(m: Match): Thing[] {
    return m.world.things.filter((t) => t.group === this.scenario.targets);
  }

  watch(m: Match): void {
    const { raid } = this.scenario;
    if (raid && m.time >= raid.first + this.waves * raid.every && !m.end) this.wave(m);
    // The defence is told where the attackers with bombs are.
    for (const s of m.seats) {
      const p = s.team === this.defenders ? m.planeOf(s) : undefined;
      if (!p?.mind || p.status !== 'flying') continue;
      p.mind.focus = this.danger;
      guide(m.world, p, this.danger);
    }
    const gone = this.targets(m).filter((t) => t.status !== 'whole').length;
    if (gone > this.gone && gone === this.need - 1) {
      this.say(m, this.attackers, msg('One more and it is done!'));
      this.say(m, this.defenders, msg('We cannot lose another one. Keep them away!'));
    }
    this.gone = gone;
    if (this.warned || m.left > 60) return;
    this.warned = true;
    this.say(m, this.attackers, msg('One minute left. Now or never!'));
    this.say(m, this.defenders, msg('One more minute, then they have to turn back.'));
  }

  private say(m: Match, team: number, text: string): void {
    this.radio.push({ from: CONTROL, text, at: m.time, team });
  }

  /** Bombers fly over the target and home again; what falls there is up to the others. */
  private wave(m: Match): void {
    const raid = this.scenario.raid!;
    const { ground } = m.world;
    const back = end({ team: this.attackers });
    const at = (ahead: number, aside: number): Vec3 =>
      onMap(ground, inArena(m.arena, back * ahead, aside, raid.height));
    // Every wave comes from a slightly different direction.
    const aside = [0, 3500, -3500][this.waves % 3]!;
    const from = at(raid.from, aside);
    const heading = towardsMiddle(m.arena, from);
    const index = m.world.planes.length;
    const route = [at(0, 0), at(-4500, 1500 * back), at(4000, 7000), at(raid.from, 7000)];
    this.waves++;
    for (let i = 0; i < raid.count[this.planes as keyof Raid['count']]; i++)
      m.world.enter({
        side: AIRCRAFT[raid.type].side,
        team: this.attackers,
        type: raid.type,
        pilot: 'bot',
        group: 'raid',
        skill: SKILLS[m.setup.bots ?? 1],
        position: besideLeader(from, heading, i, true),
        heading,
        speed: indicatedToTrue(82, raid.height),
        route,
        leaves: true,
        bombs: true,
        orders: { group: this.scenario.targets, how: 'level' },
        ...(i > 0 ? { leader: index } : {}),
      });
    this.say(m, this.attackers, msg('The bombers are on their way. Keep the fighters off them.'));
    this.say(m, this.defenders, raid.warning);
  }

  decide(m: Match): MatchEnd | null {
    if (this.gone >= this.need) return { team: this.attackers, why: 'goals' };
    if (m.stock.get(this.attackers) === 0) return { team: this.defenders, why: 'stock' };
    if (m.stock.get(this.defenders) === 0) return { team: this.attackers, why: 'stock' };
    return m.left > 0 ? null : { team: this.defenders, why: 'time' };
  }

  story: NonNullable<Mode['story']> = (m) => {
    const { attack, defend, place, targets } = this.scenario;
    const won = m.end?.team;
    const goal = (team: number, over: Partial<GoalView>): GoalView => ({
      text: '',
      needed: true,
      state: won === undefined ? 'open' : won === team ? 'done' : 'lost',
      now: this.gone,
      of: this.need,
      guards: false,
      shows: [],
      team,
      ...over,
    });
    const left = this.targets(m).filter((t) => t.status === 'whole');
    const mean = (k: 'x' | 'y' | 'z'): number =>
      left.reduce((n, t) => n + t.position[k], 0) / left.length;
    return {
      goals: [
        goal(this.attackers, { text: attack, shows: [targets] }),
        goal(this.defenders, { text: defend, guards: true, shows: [...this.danger] }),
      ],
      radio: this.radio,
      // The attackers have a mark on every target.
      way:
        left.length > 0
          ? { name: place, team: this.defenders, ...vec(mean('x'), mean('y') + 40, mean('z')) }
          : null,
      stage: 'action',
      field: '',
      outcome: null,
      failure: null,
      landed: false,
    };
  };
}

type Raid = NonNullable<Scenario['raid']>;
