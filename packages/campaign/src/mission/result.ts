import { mayJump, type Plane, type World } from '@df3d/sim';
import type { Ground } from '@df3d/world';
import { THEATRES } from '../theatres/index.ts';
import type { MissionRun } from './run.ts';
import type { Failure } from './story.ts';
import type { Level } from './types.ts';

/** What a line of the final account is for. */
export type Merit =
  'mission' | 'extra' | 'victories' | 'targets' | 'landing' | 'return' | 'friends' | 'aircraft';

/**
 * What became of somebody who flew along. Who jumps, or comes down in one piece, is `rescued` close
 * to his own airfields and `captured` close to those of the enemy. Where only one side has any, the
 * battlefield says where pilots are picked up, and the others are `missing`.
 */
export type Fate = 'home' | 'rescued' | 'captured' | 'missing' | 'killed';

export interface MissionResult {
  id: string;
  level: Level;
  won: boolean;
  failure: Failure | null;
  goals: {
    text: string;
    needed: boolean;
    state: 'open' | 'done' | 'lost';
    now: number;
    of: number;
  }[];
  victories: number;
  destroyed: number;
  shots: number;
  hits: number;
  seconds: number;
  /** Those who flew with the player. */
  wing: { name: string; victories: number; fate: Fate }[];
  /** The player landed at home or left the map on the way there, and came through at all. */
  landed: boolean;
  alive: boolean;
  account: { merit: Merit; count: number; points: number }[];
  points: number;
}

const WORTH: Record<Merit, number> = {
  mission: 1000,
  extra: 300,
  victories: 150,
  targets: 40,
  landing: 250,
  // To fly off the map takes patience, but no skill.
  return: 100,
  friends: -120,
  aircraft: -200,
};
/** More for those who chose the harder way. */
const FACTOR = [0.7, 1, 1.35] as const;

export function fateOf(p: Plane, ground: Ground): Fate {
  if (!p.lost) return 'home';
  if (!p.jumped && (p.flight.pilot <= 0 || p.status === 'gone')) return 'killed';
  // The account may be drawn up while somebody still falls.
  if (p.status === 'falling' && !p.jumped && !mayJump(p)) return 'killed';
  const { x, z } = p.flight.position;
  const away = (f: { x: number; z: number }): number => Math.hypot(f.x - x, f.z - z);
  const { havens, holder } = ground.map ? THEATRES[ground.map] : {};
  if (holder) return holder(p.flight.position) === p.side ? 'rescued' : 'captured';
  if (havens) return havens[p.side].some((h) => away(h) < h.within) ? 'rescued' : 'missing';
  const nearest = [...ground.fields].sort((a, b) => away(a) - away(b))[0];
  return nearest?.side === p.side ? 'rescued' : 'captured';
}

/** Adds up what a flight was worth. A lost mission earns only what was shot down. */
export function resultOf(run: MissionRun, world: World): MissionResult {
  const player = world.planes[0]!;
  const won = run.outcome === 'won';
  const wing = world.planes.filter((p) => p.group === 'wing');
  const landed = won && run.landed && !player.lost;
  const counts: Record<Merit, number> = {
    mission: won ? 1 : 0,
    extra: won ? run.goals.filter((g) => !g.goal.needed && g.state === 'done').length : 0,
    victories: player.victories,
    targets: player.destroyed,
    landing: landed && run.mission.own.field !== undefined ? 1 : 0,
    return: landed && run.mission.own.field === undefined ? 1 : 0,
    friends: wing.filter((p) => p.lost).length,
    aircraft: player.lost ? 1 : 0,
  };
  const factor = FACTOR[run.options.level];
  const account = (Object.keys(WORTH) as Merit[])
    .filter((m) => counts[m] > 0)
    .map((merit) => ({
      merit,
      count: counts[merit],
      points: Math.round((counts[merit] * WORTH[merit] * factor) / 10) * 10,
    }));
  return {
    id: run.mission.id,
    level: run.options.level,
    won,
    failure: run.failure,
    goals: run.goals.map((g) => ({
      text: g.goal.text,
      needed: g.goal.needed,
      state: g.state,
      now: g.now,
      of: g.of,
    })),
    victories: player.victories,
    destroyed: player.destroyed,
    shots: player.shots,
    hits: player.hits,
    seconds: world.time,
    wing: wing.map((p) => ({
      name: p.name,
      victories: p.victories,
      fate: fateOf(p, world.ground),
    })),
    landed,
    alive: !player.lost,
    account,
    points: Math.max(
      0,
      account.reduce((n, a) => n + a.points, 0),
    ),
  };
}
