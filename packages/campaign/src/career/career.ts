import { createRng } from '@df3d/shared';
import type { Fate, MissionResult } from '../mission/result.ts';
import type { Wingman } from '../mission/run.ts';
import { scaled, type Level, type Mission } from '../mission/types.ts';
import { awardsOf, type Award } from './awards.ts';
import { CAMPAIGNS, type Campaign, type CampaignId } from './campaigns.ts';
import { rankOf, type Rank } from './ranks.ts';

/** Pilots of the squadron besides the player. */
export const SQUADRON = 12;
/** Most pilots a mission takes along. */
export const WING = 3;
/** Skill of the best and the worst pilot at the beginning, and of those who come later. */
const BEST = 0.6;
const WORST = 0.34;
export const NOVICE = 0.3;
/** Nobody gets better than this, and what a flight and a victory bring on the way there. */
const MASTER = 0.9;
const BY_FLIGHT = 0.1;
const BY_VICTORY = 0.06;

/** A pilot of the squadron. The name tells one from another. */
export interface Mate {
  name: string;
  skill: number;
  flights: number;
  victories: number;
}

/** Fates from which nobody comes back to the squadron. */
export const LOSSES = ['captured', 'missing', 'killed'] as const satisfies readonly Fate[];
export type Loss = (typeof LOSSES)[number];

/** A line of the log book: a mission that was won. */
export interface Sortie {
  mission: string;
  level: Level;
  victories: number;
  destroyed: number;
  points: number;
  /** All goals were reached, also those that were not needed. */
  full: boolean;
  /** Pilots who did not come back. */
  gone: { name: string; fate: Loss }[];
}

/**
 * Everything that is saved. Rank, awards and totals follow from the log book, so they can never
 * contradict it.
 */
export interface Career {
  campaign: CampaignId;
  pilot: string;
  /** Decides who joins the squadron. */
  seed: number;
  level: Level;
  start: 'air' | 'field';
  squadron: readonly Mate[];
  /** Whom the player likes to take along, by name, in the order of their calls. */
  wing: readonly string[];
  log: readonly Sortie[];
}

/** What a flight has changed. */
export interface CareerNews {
  career: Career;
  promoted: Rank | null;
  awards: Award[];
  rescued: string[];
  gone: Sortie['gone'];
  joined: string[];
}

/** Fills the squadron up with pilots nobody has seen before. */
export function fillUp(
  squadron: readonly Mate[],
  gone: readonly string[],
  seed: number,
  skill: (free: number) => number = () => NOVICE,
  names: readonly string[] = CAMPAIGNS.channel.names,
): Mate[] {
  const rng = createRng(seed);
  const order = names.map((name) => ({ name, at: rng.next() })).sort((a, b) => a.at - b.at);
  const known = new Set([...squadron.map((m) => m.name), ...gone]);
  const fresh = order.filter((o) => !known.has(o.name)).slice(0, SQUADRON - squadron.length);
  return [
    ...squadron,
    ...fresh.map(({ name }, i) => ({ name, skill: skill(i), flights: 0, victories: 0 })),
  ];
}

export const campaignOf = (c: Career): Campaign => CAMPAIGNS[c.campaign];

export function beginCareer(pilot: string, seed: number, campaign: CampaignId = 'channel'): Career {
  const step = (BEST - WORST) / (SQUADRON - 1);
  return {
    campaign,
    pilot,
    seed,
    level: 1,
    start: 'air',
    squadron: fillUp([], [], seed, (i) => BEST - i * step, CAMPAIGNS[campaign].names),
    wing: [],
    log: [],
  };
}

/** The mission that comes next; undefined when all are flown. */
export const nextMission = (c: Career): Mission | undefined => campaignOf(c).missions[c.log.length];

export interface Totals {
  points: number;
  victories: number;
  destroyed: number;
  gone: Sortie['gone'];
}

export const totals = (log: Career['log']): Totals => ({
  points: log.reduce((n, s) => n + s.points, 0),
  victories: log.reduce((n, s) => n + s.victories, 0),
  destroyed: log.reduce((n, s) => n + s.destroyed, 0),
  gone: log.flatMap((s) => s.gone),
});

/** Who flies along in a mission: those the player prefers, then the most experienced. */
export function wingFor(c: Career, m: Mission): Mate[] {
  const liked = c.wing.flatMap((name) => c.squadron.filter((p) => p.name === name));
  const others = c.squadron.filter((p) => !liked.includes(p)).sort((a, b) => b.skill - a.skill);
  return [...liked, ...others].slice(0, scaled(m.own.wingmen, c.level));
}

/** Gives a place in the wing to somebody else; two who both fly change places. */
export function chooseWingman(c: Career, m: Mission, place: number, name: string): Career {
  const wing = wingFor(c, m).map((p) => p.name);
  const other = wing.indexOf(name);
  if (other >= 0) wing[other] = wing[place]!;
  wing[place] = name;
  return { ...c, wing: [...wing, ...c.wing.filter((n) => !wing.includes(n))].slice(0, WING) };
}

export const asWingmen = (mates: readonly Mate[]): Wingman[] =>
  mates.map(({ name, skill }) => ({ name, skill }));

/** Writes a flight into the log book. Only the next mission counts, and only when it was won. */
export function enterFlight(c: Career, r: MissionResult): CareerNews | null {
  if (!r.won || nextMission(c)?.id !== r.id) return null;
  const gone = r.wing.flatMap(({ name, fate: is }) => {
    const fate = LOSSES.find((l) => l === is);
    return fate ? [{ name, fate }] : [];
  });
  const sortie: Sortie = {
    mission: r.id,
    level: r.level,
    victories: r.victories,
    destroyed: r.destroyed,
    points: r.points,
    full: r.goals.every((g) => g.state === 'done'),
    gone,
  };
  const log = [...c.log, sortie];
  const stay = c.squadron
    .filter((p) => !gone.some((g) => g.name === p.name))
    .map((p) => {
      const flew = r.wing.find((w) => w.name === p.name);
      if (!flew) return p;
      const learned = 1 - (1 - BY_FLIGHT) * (1 - BY_VICTORY) ** flew.victories;
      return {
        name: p.name,
        skill: p.skill + Math.max(0, MASTER - p.skill) * learned,
        flights: p.flights + 1,
        victories: p.victories + flew.victories,
      };
    });
  const squadron = fillUp(
    stay,
    totals(log).gone.map((g) => g.name),
    c.seed,
    undefined,
    campaignOf(c).names,
  );
  const names = new Set(squadron.map((p) => p.name));
  const career = { ...c, squadron, wing: c.wing.filter((n) => names.has(n)), log };
  const { ranks, awards } = campaignOf(c);
  const rank = rankOf(totals(log).points, ranks);
  const before = awardsOf(c.log, awards);
  return {
    career,
    promoted: rank === rankOf(totals(c.log).points, ranks) ? null : rank,
    awards: awardsOf(log, awards).filter((a) => !before.includes(a)),
    rescued: r.wing.filter((w) => w.fate === 'rescued').map((w) => w.name),
    gone,
    joined: squadron.slice(stay.length).map((p) => p.name),
  };
}
