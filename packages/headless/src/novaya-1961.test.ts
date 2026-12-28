import { MISSIONS, MissionRun } from '@df3d/campaign';
import { normalize, vec } from '@df3d/shared';
import { foresee, harmless, idleCommand, warningFor, World } from '@df3d/sim';
import { describe, expect, it } from 'vitest';
import { loadLand } from './land.ts';
import { flyMission } from './mission.ts';

const land = await loadLand('novaya');
const number = (id: string): number => MISSIONS.findIndex((m) => m.id === id) + 1;
const state = (run: MissionRun, id: string) => run.goals.find((g) => g.goal.id === id)!.state;

function start(id: string, bot?: number): { run: MissionRun; world: World } {
  const run = new MissionRun(MISSIONS[number(id) - 1]!, {
    level: 1,
    start: 'air',
    seed: 1,
    ...(bot === undefined ? {} : { bot }),
  });
  return { run, world: new World({ seed: 1, ground: land, ...run.setup(land) }) };
}

function go(run: MissionRun, world: World, until: () => boolean, most: number): void {
  while (!until() && world.time < most) {
    world.step();
    run.watch(world);
    if (world.tick % 120 === 0) world.drainEvents();
  }
}

/** Straight on over the range, with the nose this much up, and a drop above its middle. */
function flyOn(
  id: string,
  late = 0,
  climb = 0,
): { run: MissionRun; world: World; promised: boolean | null } {
  const { run, world } = start(id);
  const p = world.planes[0]!;
  const zero = world.things.find((t) => t.group === 'zero')!.position;
  const { x, z } = p.flight.position;
  const far = Math.hypot(zero.x - x, zero.z - z);
  const way = vec((zero.x - x) / far, 0, (zero.z - z) / far);
  const aim = normalize(vec(), vec(way.x, climb, way.z));
  const command = { ...idleCommand(), throttle: 1, boost: true, aim };
  world.command(p.id, command);
  let promised: boolean | null = null;
  go(
    run,
    world,
    () => {
      if (world.tick % 30 !== 0 || p.bombs === 0) return run.outcome !== null;
      const w = foresee(p, land)!;
      const { position: o } = p.flight;
      // Where it goes off, seen along the way.
      const before = (zero.x - o.x) * way.x + (zero.z - o.z) * way.z;
      const falls = Math.sqrt(Math.max(w.away ** 2 - (o.y - 4000) ** 2, 0));
      if (before + late > falls) return false;
      promised = harmless(w);
      world.command(p.id, { ...command, dropBomb: true });
      return false;
    },
    1100,
  );
  return { run, world, promised };
}

describe('the range on Novaya Zemlya', () => {
  it('sees the largest bomb go off and its crew come through', () => {
    const o = flyMission({ number: number('largest'), level: 2, bot: 0.7 }, 3, land);
    expect(o).toMatchObject({ outcome: 'won', alive: true });
    expect(o.goals).toEqual({ drop: 'done', escape: 'done', exact: 'done' });
  });

  it('gives a crew that comes in too low with the full power no chance, and says so before', () => {
    const { run, promised } = flyOn('as-designed');
    expect(promised).toBe(false);
    expect(state(run, 'drop')).toBe('done');
    expect(run).toMatchObject({ outcome: 'lost', failure: 'down' });
  });

  it('lets a crew live that climbs on the way', () => {
    const { run, promised } = flyOn('as-designed', 0, 0.06);
    expect(promised).toBe(true);
    expect(run.outcome).toBe('won');
  });

  it('is content with the same way at half the power from higher up', () => {
    const { run, promised } = flyOn('largest');
    expect(promised).toBe(true);
    expect(run.outcome).toBe('won');
  });

  it('counts no bomb that goes off somewhere else', () => {
    const { run } = flyOn('largest', -9000);
    expect(state(run, 'drop')).toBe('lost');
    expect(run).toMatchObject({ outcome: 'lost', failure: 'goal' });
  });
});

describe('the airfield under attack', () => {
  it('is lost when nobody stops the bombers, and the last seconds are counted', () => {
    const { run, world } = start('nobody-through');
    world.planes[0]!.command.throttle = 0.7;
    for (const p of world.planes) if (p.group === 'wing') Object.assign(p, { status: 'gone' });
    const falling = (): boolean => world.bombs.some((b) => b.kt > 0);
    go(run, world, falling, 700);
    // One bomb is enough for all of them.
    expect(world.bombs).toHaveLength(1);
    // Now it is too late to shoot down whoever has dropped it.
    for (const p of world.planes)
      if (p.group === 'bombers') Object.assign(p, { status: 'gone', lost: true });
    const seconds = warningFor(world.planes[0]!, world.bombs, world.bursts.list, land)!.burst;
    const from = world.time;
    go(run, world, () => run.outcome !== null, 900);
    expect(state(run, 'bombers')).toBe('lost');
    expect(world.time - from).toBeCloseTo(seconds, -0.5);
    expect(run.radio.some((r) => r.text.startsWith('A bomb is falling'))).toBe(true);
  });
});
