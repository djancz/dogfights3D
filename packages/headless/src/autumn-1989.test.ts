import { MISSIONS, MissionRun } from '@df3d/campaign';
import { World, type Plane } from '@df3d/sim';
import { describe, expect, it } from 'vitest';
import { loadLand } from './land.ts';

/** Turns in the missions of 1989 that a bot in the seat of the player hardly ever brings about. */
const land = await loadLand('harz');

function start(id: string, crew = false): { run: MissionRun; world: World } {
  const mission = MISSIONS.find((m) => m.id === id)!;
  const run = new MissionRun(mission, { level: 1, start: 'air', seed: 1, crew });
  const world = new World({ seed: 1, ground: land, ...run.setup(land) });
  go(run, world, 0.2);
  return { run, world };
}

function go(run: MissionRun, world: World, seconds: number): void {
  for (const until = world.time + seconds; world.time < until;) {
    world.step();
    run.watch(world);
  }
}

const group = (world: World, name: string): Plane[] => world.planes.filter((p) => p.group === name);
const state = (run: MissionRun, id: string) => run.goals.find((g) => g.goal.id === id)!.state;
const fall = (p: Plane): void => {
  p.status = 'gone';
  p.lost = true;
};
const said = (run: MissionRun, text: RegExp): boolean => run.radio.some((r) => text.test(r.text));

describe('the last autumn', () => {
  /** The wing has shot down everybody but the last two, who have come for the player. */
  function lastTwo(): { run: MissionRun; world: World; two: Plane[] } {
    const { run, world } = start('last-autumn');
    go(run, world, 101);
    for (const p of [...group(world, 'falcons'), ...group(world, 'reserve')]) fall(p);
    go(run, world, 0.4);
    const two = group(world, 'stragglers');
    expect(two).toHaveLength(2);
    world.planes[0]!.victories = 0;
    return { run, world, two };
  }

  it('is won by a player who shoots down the very last one', () => {
    const { run, world, two } = lastTwo();
    two.forEach(fall);
    world.planes[0]!.victories = 1;
    go(run, world, 0.2);
    expect(state(run, 'own')).toBe('done');
    expect(run.outcome).toBe('won');
  });

  it('waits for one who has turned home before it is lost', () => {
    const { run, world, two } = lastTwo();
    for (const p of two) p.mind!.mode = 'home';
    go(run, world, 5);
    expect(run.outcome).toBeNull();
    two.forEach(fall);
    go(run, world, 26);
    expect(run.outcome).toBe('lost');
  });

  it('sends nobody else once the player has a victory', () => {
    const { run, world } = start('last-autumn');
    go(run, world, 101);
    for (const p of [...group(world, 'falcons'), ...group(world, 'reserve')]) fall(p);
    world.planes[0]!.victories = 1;
    go(run, world, 0.4);
    expect(group(world, 'stragglers')).toEqual([]);
    expect(run.outcome).toBe('won');
  });

  it('flown together, it counts only what a player shoots down', () => {
    const { run, world } = start('last-autumn', true);
    const wing = world.planes[1]!;
    wing.victories = 1;
    go(run, world, 0.2);
    // The player loses his aircraft and takes over that of the bot.
    world.handOver(wing, 'player', 0.5, []);
    wing.group = 'player';
    go(run, world, 0.2);
    expect(state(run, 'own')).toBe('open');
    wing.victories = 2;
    go(run, world, 0.2);
    expect(state(run, 'own')).toBe('done');
  });
});

describe('big brother', () => {
  it('lets the cameras run in and out instead of fighting', () => {
    const { run, world } = start('big-brother');
    const cameras = group(world, 'camera');
    for (let i = 0; i < 120; i++) {
      go(run, world, 1);
      for (const p of cameras) expect(p.mind!.mode).not.toBe('attack');
    }
  });

  it('is lost when no camera is on its way to the airfield any more', () => {
    const { run, world } = start('big-brother');
    const [one, other] = group(world, 'camera') as [Plane, Plane];
    fall(one);
    other.mind!.mode = 'home';
    go(run, world, 0.2);
    expect(run.outcome).toBe('lost');
  });

  it('calls the player home only when everything is done', () => {
    const { run, world } = start('big-brother');
    for (const id of ['pictures', 'camera'])
      run.goals.find((g) => g.goal.id === id)!.state = 'done';
    go(run, world, 0.2);
    expect(said(run, /over our land/)).toBe(true);
    expect(said(run, /come home/)).toBe(false);
    expect(run.story(land).goals.find((g) => g.state === 'open' && g.needed)!.shows).toContain(
      'falcons',
    );
    group(world, 'falcons').forEach(fall);
    go(run, world, 0.4);
    expect(said(run, /come home/)).toBe(true);
  });
});
