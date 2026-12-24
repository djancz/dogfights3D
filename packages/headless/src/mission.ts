import { MISSIONS, MissionRun, type Failure, type Level } from '@df3d/campaign';
import { normalize, vec } from '@df3d/shared';
import { idleCommand, TICK_RATE, World } from '@df3d/sim';
import type { Land } from '@df3d/world';

/** Flies missions without a picture: with a bot in the seat of the player, or with nobody. */
export interface MissionTask {
  /** 1…10 */
  number: number;
  level: Level;
  seeds: number[];
  /** Skill of the bot in the seat; null = the player only circles and never shoots. */
  bot: number | null;
  start?: 'air' | 'field';
}

export interface MissionOutcome {
  seed: number;
  outcome: 'won' | 'lost' | null;
  failure: Failure | null;
  /** When it was decided, and when the run ended (s). */
  decided: number;
  seconds: number;
  goals: Record<string, string>;
  /** Losses counted for the goals. */
  tallies: Record<string, number>;
  landed: boolean;
  alive: boolean;
  victories: number;
  destroyed: number;
  friendsLost: number;
  enemiesLost: number;
  shots: number;
}

/** The run ends so long (s) after the decision, or on the strip at home. */
const AFTERWARDS = 25;

export function flyMission(
  task: Omit<MissionTask, 'seeds'>,
  seed: number,
  land: Land,
  goHome = false,
  look?: (world: World, run: MissionRun) => void,
): MissionOutcome {
  const run = new MissionRun(MISSIONS[task.number - 1]!, {
    level: task.level,
    start: task.start ?? 'air',
    seed,
    ...(task.bot === null ? {} : { bot: task.bot }),
  });
  const world = new World({ seed, ground: land, ...run.setup(land) });
  const player = world.planes[0]!;
  const most = run.mission.limit + (goHome ? 900 : 400);
  while (world.time < most) {
    if (task.bot === null && world.tick % 4 === 0) {
      const turn = world.time * 0.06;
      world.command(player.id, {
        ...idleCommand(),
        throttle: player.grounded ? 0 : 0.7,
        aim: normalize(vec(), vec(Math.sin(turn), 0.01, -Math.cos(turn))),
      });
    }
    world.step();
    run.watch(world);
    look?.(world, run);
    if (world.tick % TICK_RATE === 0) world.drainEvents();
    if (!run.outcome) continue;
    if (goHome && run.outcome === 'won' && player.status === 'flying') continue;
    if (world.time > run.decided + (goHome ? 5 : AFTERWARDS)) break;
  }
  return {
    seed,
    outcome: run.outcome,
    failure: run.failure,
    decided: run.decided,
    seconds: world.time,
    goals: Object.fromEntries(run.goals.map((g) => [g.goal.id, g.state])),
    tallies: Object.fromEntries(run.goals.map((g) => [g.goal.id, g.now])),
    landed: run.landed || player.status === 'down',
    alive: !player.lost,
    victories: player.victories,
    destroyed: player.destroyed,
    friendsLost: world.planes.filter((p) => p !== player && p.side === player.side && p.lost)
      .length,
    enemiesLost: world.planes.filter((p) => p.side !== player.side && p.lost).length,
    shots: player.shots,
  };
}
