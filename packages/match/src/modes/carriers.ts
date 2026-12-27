import { AIRCRAFT, fighterOf, TARGETS, typeOf, type AircraftId, type Side } from '@df3d/aircraft';
import { carrierGroup, FLEET, guide, theatre, type GoalView, type RadioLine } from '@df3d/campaign';
import { msg, type Vec3 } from '@df3d/shared';
import { besideLeader, TEAM, type Entry, type Plane, type Thing } from '@df3d/sim';
import type { Match, MatchEnd, Mode, Seat } from '../match.ts';
import { inArena, onMap, quietest, towardsMiddle, type Arena, type Place } from '../places.ts';
import type { MatchSetup } from '../setup.ts';
import { byStock, end, mates } from './team.ts';

const SIDES: readonly Side[] = ['allies', 'axis'];
const YEAR = 1942;
/**
 * The Wildcats and the guns of the American ships stop more than the others do, so the Japanese pilots
 * are more experienced by this much; measured with `pnpm match mode=carriers`.
 */
const EXPERIENCE = 0.4;
/** Aircraft a team may use up for every one in the air. */
const STOCK = 4;

/** What the bot of a seat does: it guards the own carrier, flies ahead of the strike, or is part of it. */
type Duty = 'guard' | 'strike' | 'sweep';
const DUTIES: readonly Duty[] = ['guard', 'strike', 'sweep', 'strike'];

/**
 * What the first, second … bomber of a side is. The bomb of a Dauntless is twice as heavy as that of a
 * Val, but the torpedoes are equal, so there are never more dive bombers than torpedo planes.
 */
const BOMBERS = ['diveBomber', 'torpedoBomber', 'torpedoBomber', 'diveBomber'] as const;

/** Height (m) of each duty, and metres ahead of the own carrier where it begins. */
const HEIGHT: Readonly<Record<Duty, number>> = { guard: 3000, strike: 3200, sweep: 3600 };
/** Torpedo planes come in low. */
const LOW = 1100;
const AHEAD: Readonly<Record<Duty, number>> = { guard: 800, strike: 2600, sweep: 3200 };
const ASIDE = [0, -1800, 1800, -3600, 3600];
/** An attack this near (m) to a carrier is announced, but not more often than this (s). */
const NEAR = 6500;
const QUIET = 75;

const CONTROL = msg('Control');
const strikeOf = (team: number): string => `strike ${team}`;
const other = (side: Side): Side => (side === 'allies' ? 'axis' : 'allies');
const sideOf = (team: number): Side => (team === TEAM.allies ? 'allies' : 'axis');

/** Each side has a carrier under way, and has to sink the other one. */
export class Carriers implements Mode {
  readonly pause = 8;
  /** Bots land on their ship and come back with another aircraft. */
  readonly lands = true;
  readonly mayStart = byStock.mayStart;
  readonly lost = byStock.lost;
  readonly stock: () => number;
  private readonly planes: number;
  private readonly radio: RadioLine[] = [];
  /** Shares of damage that have been told already, and when an attack was announced last. */
  private readonly told: Record<Side, number> = { allies: 0, axis: 0 };
  private readonly warned: Record<Side, number> = { allies: -Infinity, axis: -Infinity };

  constructor(setup: MatchSetup) {
    this.planes = setup.planes;
    this.stock = () => setup.planes * STOCK;
  }

  handicap = (_: MatchSetup, team: number): number =>
    (team === TEAM.axis ? 0.5 : -0.5) * EXPERIENCE;

  arena: NonNullable<Mode['arena']> = () => {
    const { allies: a, axis: b } = FLEET;
    const away = Math.hypot(b.x - a.x, b.z - a.z);
    return {
      x: (a.x + b.x) / 2,
      z: (a.z + b.z) / 2,
      way: { x: (b.x - a.x) / away, z: (b.z - a.z) / away },
      home: { allies: null, axis: null },
    };
  };

  things: Mode['things'] = (ground) => theatre(ground, { guns: true, convoy: false });

  seats: Mode['seats'] = () =>
    SIDES.flatMap((side) =>
      Array.from({ length: this.planes }, (_, n) => ({ team: TEAM[side], type: typeFor(side, n) })),
    );

  private duty(m: Match, seat: Seat): Duty {
    return DUTIES[mates(m, seat).indexOf(seat) % DUTIES.length]!;
  }

  place(m: Match, seat: Seat, first: boolean): Place {
    const duty = this.duty(m, seat);
    const from = end(seat) * (halfWay(m.arena) - (first ? AHEAD[duty] : 0));
    const at = (aside: number): Vec3 =>
      onMap(
        m.world.ground,
        inArena(m.arena, from, aside, isTorpedo(seat.type) ? LOW : HEIGHT[duty]),
      );
    const heading = towardsMiddle(m.arena, at(0));
    if (first) {
      const n = mates(m, seat).filter((s) => s.id < seat.id && this.duty(m, s) === duty).length;
      const column = duty === 'guard' ? -1500 : duty === 'sweep' ? 900 : 0;
      return { position: besideLeader(at(column), heading, n, false), heading };
    }
    const position = quietest(ASIDE.map(at), m.world, seat.team);
    return { position, heading: towardsMiddle(m.arena, position) };
  }

  /** The guard circles over its ship, the others fly to that of the enemy. */
  route(m: Match, seat: Seat): Vec3[] {
    const duty = this.duty(m, seat);
    const half = halfWay(m.arena);
    const goal = end(seat) * (duty === 'guard' ? half - 1500 : 1500 - half);
    return [1800, -1800].map((aside) => inArena(m.arena, goal, aside, HEIGHT[duty]));
  }

  entry(m: Match, seat: Seat): Partial<Entry> {
    const bot = seat.player === null || seat.away;
    const duty = this.duty(m, seat);
    const bombs =
      AIRCRAFT[seat.type].bombs !== null &&
      (bot ? duty === 'strike' : seat.bombs || isBomber(seat));
    return {
      bombs,
      group: bombs ? strikeOf(seat.team) : 'cover',
      ...(bot && bombs ? { orders: ordersFor(seat.team, seat.type) } : {}),
      ...(bot && duty === 'guard' ? { prefer: 'bomber' as const } : {}),
    };
  }

  /** A bot that finds a bomb under its wings knows what it is for. */
  manned(m: Match, seat: Seat, p: Plane): void {
    if (p.mind && p.bombs > 0) m.world.order(p, ordersFor(seat.team, p.type));
  }

  watch(m: Match): void {
    this.follow(m);
    for (const s of m.seats) {
      const p = m.planeOf(s);
      if (!p?.mind || p.status !== 'flying' || p.mind.mode !== 'cruise' || p.mind.attack) continue;
      // The ships move on, and the ways of those who guard and attack them.
      p.mind.route = this.route(m, s);
      if (this.duty(m, s) !== 'guard') continue;
      const danger = new Set([strikeOf(s.team === TEAM.allies ? TEAM.axis : TEAM.allies)]);
      p.mind.focus = danger;
      if (this.warned[sideOf(s.team)] > m.time - QUIET) guide(m.world, p, danger);
    }
    for (const side of SIDES) this.report(m, side);
  }

  /** The battle takes place between the ships, wherever they are by now. */
  private follow(m: Match): void {
    const a = this.ship(m, 'allies').position;
    const b = this.ship(m, 'axis').position;
    m.arena.x = (a.x + b.x) / 2;
    m.arena.z = (a.z + b.z) / 2;
  }

  /** What the crews of a carrier and its aircraft hear about it. */
  private report(m: Match, side: Side): void {
    const team = TEAM[side];
    const enemy = TEAM[other(side)];
    const ship = this.ship(m, side);
    const near = m.world.planes.some(
      (p) =>
        p.team === enemy &&
        p.bombs > 0 &&
        p.status === 'flying' &&
        !p.grounded &&
        Math.hypot(p.flight.position.x - ship.position.x, p.flight.position.z - ship.position.z) <
          NEAR,
    );
    if (near && m.time - this.warned[side] > QUIET) {
      this.warned[side] = m.time;
      this.say(m, team, msg('Enemy bombers are closing in on the carrier. Stop them!'));
    }
    const share = shareOf(ship);
    const step = share >= 0.7 ? 2 : share >= 0.3 ? 1 : 0;
    if (step <= this.told[side] || share >= 1) return;
    this.told[side] = step;
    this.say(
      m,
      team,
      step === 1 ? msg('The carrier is hit and burning!') : msg('The carrier is badly hit!'),
    );
    this.say(m, enemy, step === 1 ? msg('A hit on their carrier!') : msg('One more hit will do!'));
  }

  private say(m: Match, team: number, text: string): void {
    this.radio.push({ from: CONTROL, text, at: m.time, team });
  }

  private ship(m: Match, side: Side): Thing {
    return m.world.things.find((t) => t.group === carrierGroup(side))!;
  }

  decide(m: Match): MatchEnd | null {
    const harm = SIDES.map((side) => shareOf(this.ship(m, side)));
    const [allies, axis] = harm as [number, number];
    // Both at once: nobody has won.
    if (axis >= 1 && allies >= 1) return { team: 0, why: 'goals' };
    if (axis >= 1) return { team: TEAM.allies, why: 'goals' };
    if (allies >= 1) return { team: TEAM.axis, why: 'goals' };
    if (SIDES.every((side) => m.stock.get(TEAM[side]) === 0)) return { team: 0, why: 'stock' };
    for (const side of SIDES)
      if (m.stock.get(TEAM[side]) === 0) return { team: TEAM[other(side)], why: 'stock' };
    if (m.left > 0) return null;
    // Nobody has sunk anything: the less damaged ship wins.
    const ahead = axis - allies;
    return { team: Math.abs(ahead) < 0.05 ? 0 : ahead > 0 ? TEAM.allies : TEAM.axis, why: 'time' };
  }

  story: NonNullable<Mode['story']> = (m) => {
    const won = m.end?.team;
    const goals = SIDES.flatMap((side): GoalView[] => {
      const team = TEAM[side];
      const state = won === undefined ? 'open' : won === team ? 'done' : 'lost';
      const goal = (text: string, of: Side, guards: boolean, shows: string[]): GoalView => ({
        text,
        needed: true,
        state,
        now: Math.min(100, Math.round(shareOf(this.ship(m, of)) * 100)),
        of: 100,
        share: true,
        guards,
        shows,
        team,
      });
      return [
        goal(msg('Sink the enemy carrier'), other(side), false, [carrierGroup(other(side))]),
        goal(msg('Protect the own carrier'), side, true, [strikeOf(TEAM[other(side)])]),
      ];
    });
    return {
      goals,
      radio: this.radio,
      way: null,
      stage: 'action',
      field: '',
      outcome: null,
      failure: null,
      landed: false,
    };
  };
}

/** Metres from the middle of the battle to each ship. */
const halfWay = (_: Arena): number =>
  Math.hypot(FLEET.axis.x - FLEET.allies.x, FLEET.axis.z - FLEET.allies.z) / 2;

const isTorpedo = (type: AircraftId): boolean => AIRCRAFT[type].role === 'torpedoBomber';
const isBomber = (seat: Seat): boolean => AIRCRAFT[seat.type].role !== 'fighter';

/** What the n-th place of a side flies. */
function typeFor(side: Side, n: number): AircraftId {
  const strike = DUTIES[n % DUTIES.length] === 'strike';
  const role = BOMBERS[(n >> 1) % BOMBERS.length]!;
  return (strike && typeOf(role, side, YEAR)) || fighterOf(side, YEAR);
}

const ordersFor = (team: number, type: AircraftId): NonNullable<Entry['orders']> => ({
  group: carrierGroup(other(sideOf(team))),
  how: isTorpedo(type) ? 'torpedo' : 'dive',
  runs: 0,
  thenHome: true,
});

/** How much of what it can take a ship has taken. */
const shareOf = (t: Thing): number =>
  t.status === 'whole' ? Math.min(0.999, t.damage / TARGETS[t.kind].toughness) : 1;
