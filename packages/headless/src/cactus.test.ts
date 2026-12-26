import { fateOf, MISSIONS, MissionRun } from '@df3d/campaign';
import { vec } from '@df3d/shared';
import { World, type Plane } from '@df3d/sim';
import { describe, expect, it } from 'vitest';
import { loadLand } from './land.ts';
import { flyMission } from './mission.ts';

/** What is special about the missions over Guadalcanal. */
const land = await loadLand('guadalcanal');
const number = (id: string): number => MISSIONS.findIndex((m) => m.id === id) + 1;

function start(
  id: string,
  begin: 'air' | 'field' = 'air',
  crew = false,
): { run: MissionRun; world: World } {
  const run = new MissionRun(MISSIONS[number(id) - 1]!, { level: 1, start: begin, seed: 1, crew });
  return { run, world: new World({ seed: 1, ground: land, ...run.setup(land) }) };
}

function pass(run: MissionRun, world: World, steps = 12): void {
  for (let i = 0; i < steps; i++) {
    world.step();
    run.watch(world);
  }
}

const state = (run: MissionRun, id: string) => run.goals.find((g) => g.goal.id === id)!.state;
const group = (world: World, name: string): Plane[] => world.planes.filter((p) => p.group === name);
const shootDown = (planes: readonly Plane[]): void =>
  planes.forEach((p) => {
    p.status = 'falling';
    p.lost = true;
  });

describe('a pilot who jumps over Guadalcanal', () => {
  const { world } = start('first-patrol');
  const [p] = world.planes;
  const zero = group(world, 'zeros')[0]!;
  const at = (who: Plane, x: number, z: number): string => {
    Object.assign(who.flight.position, vec(x, 1500, z));
    Object.assign(who, { lost: true, jumped: true, status: 'falling' });
    return fateOf(who, land);
  };

  it('is picked up near the airfield and at Tulagi, and missing far out and in the west', () => {
    expect(at(p!, 3000, 4000)).toBe('rescued');
    expect(at(p!, 12_000, -20_000)).toBe('rescued');
    expect(at(p!, -36_000, -9000)).toBe('missing');
    expect(at(p!, 36_000, -9000)).toBe('missing');
  });

  it('finds his own men in the west when he is Japanese', () => {
    expect(at(zero, -36_000, -9000)).toBe('rescued');
    expect(at(zero, 3000, 4000)).toBe('missing');
  });
});

describe('a victory of one’s own', () => {
  it('is still possible when the others have shot down everybody', () => {
    const { run, world } = start('first-patrol');
    pass(run, world);
    shootDown(group(world, 'zeros'));
    pass(run, world);
    expect(state(run, 'own')).toBe('open');
    expect(group(world, 'more zeros')).toHaveLength(2);
    world.planes[0]!.victories = 1;
    pass(run, world);
    expect(state(run, 'own')).toBe('done');
    expect(run.outcome).toBe('won');
  });

  it.each([
    [1, 'done'],
    [0, 'lost'],
  ])('with %i hits and nobody left the goal is %s', (hits, result) => {
    const { run, world } = start('first-patrol');
    pass(run, world);
    shootDown(group(world, 'zeros'));
    pass(run, world);
    world.planes[0]!.hits = hits;
    shootDown(group(world, 'more zeros'));
    pass(run, world);
    expect(state(run, 'own')).toBe(result);
  });

  it('flown together, hits of a bot do not count, those of whoever takes over do', () => {
    const { run, world } = start('first-patrol', 'air', true);
    pass(run, world);
    shootDown(group(world, 'zeros'));
    const wing = world.planes[1]!;
    wing.hits = 3;
    pass(run, world);
    world.handOver(wing, 'player', 0.5, []);
    wing.group = 'player';
    pass(run, world);
    expect(state(run, 'own')).toBe('open');
    wing.hits = 4;
    shootDown(group(world, 'more zeros'));
    pass(run, world);
    expect(state(run, 'own')).toBe('done');
  });
});

it('the wing takes on those who keep watch and leaves the scouts to the player', () => {
  const { run, world } = start('whose-field');
  pass(run, world);
  expect([...group(world, 'wing')[0]!.mind!.focus]).toEqual(['watch']);
});

it('the action waits until a heavy aircraft has climbed', () => {
  const { run, world } = start('what-still-flies', 'field');
  const [p] = world.planes;
  const { at } = run.mission.own;
  p!.grounded = false;
  Object.assign(p!.flight.position, vec(at.x, 900, at.z));
  pass(run, world);
  expect(run.stage).toBe('opening');
  p!.flight.position.y = at.y * 0.8;
  pass(run, world);
  expect(run.stage).toBe('action');
});

it('nobody wins these missions by circling', () => {
  for (const id of ['first-patrol', 'what-still-flies'])
    expect(flyMission({ number: number(id), level: 1, bot: null }, 3, land).outcome).not.toBe(
      'won',
    );
});
