import type { World } from '@df3d/sim';
import type { Failure, MissionRun } from './run.ts';
import type { Level } from './types.ts';

/** What a line of the final account is for. */
export type Merit =
  'mission' | 'extra' | 'victories' | 'targets' | 'landing' | 'friends' | 'aircraft';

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
  /** Names of those who flew with the player and were lost. */
  lost: string[];
  /** The player landed at home, and came through at all. */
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
  friends: -120,
  aircraft: -200,
};
/** More for those who chose the harder way. */
const FACTOR = [0.7, 1, 1.35] as const;

/** Adds up what a flight was worth. A lost mission earns only what was shot down. */
export function resultOf(run: MissionRun, world: World): MissionResult {
  const player = world.planes[0]!;
  const won = run.outcome === 'won';
  const lost = world.planes.filter((p) => p.group === 'wing' && p.lost).map((p) => p.name);
  const landed = won && run.landed && !player.lost;
  const counts: Record<Merit, number> = {
    mission: won ? 1 : 0,
    extra: won ? run.goals.filter((g) => !g.goal.needed && g.state === 'done').length : 0,
    victories: player.victories,
    targets: player.destroyed,
    landing: landed ? 1 : 0,
    friends: lost.length,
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
    lost,
    landed,
    alive: !player.lost,
    account,
    points: Math.max(
      0,
      account.reduce((n, a) => n + a.points, 0),
    ),
  };
}
