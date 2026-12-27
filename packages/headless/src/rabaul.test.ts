import { TARGETS } from '@df3d/aircraft';
import {
  beginCareer,
  CAMPAIGNS,
  carrierGroup,
  MISSIONS,
  MissionRun,
  RABAUL_MISSIONS,
  resultOf,
  type MissionOptions,
} from '@df3d/campaign';
import { DEFAULT_MATCH, mapOfMatch, readSetup } from '@df3d/match';
import { vec } from '@df3d/shared';
import { World, type Plane } from '@df3d/sim';
import { describe, expect, it } from 'vitest';
import { loadLand } from './land.ts';
import { flyMission } from './mission.ts';

/** What is special about the missions of the Japanese side: most of them have no way back on the map. */
const land = await loadLand('guadalcanal');
const sea = await loadLand('stewart');
const number = (id: string): number => MISSIONS.findIndex((m) => m.id === id) + 1;

function start(id: string, more: Partial<MissionOptions> = {}): { run: MissionRun; world: World } {
  const ground = id === 'from-the-deck' ? sea : land;
  const run = new MissionRun(MISSIONS[number(id) - 1]!, {
    level: 1,
    start: 'air',
    seed: 1,
    ...more,
  });
  return { run, world: new World({ seed: 1, ground, ...run.setup(ground) }) };
}

function pass(run: MissionRun, world: World, steps = 12): void {
  for (let i = 0; i < steps; i++) {
    world.step();
    run.watch(world);
  }
}

const group = (world: World, name: string): Plane[] => world.planes.filter((p) => p.group === name);
const put = (p: Plane, x: number, z: number): void =>
  void Object.assign(p.flight.position, vec(x, 3000, z));

/** Every bomb is gone and the player has a victory: the mission over Tulagi is won. */
function win(run: MissionRun, world: World): void {
  pass(run, world);
  for (const p of group(world, 'bombers')) p.bombs = 0;
  world.planes[0]!.victories = 1;
  pass(run, world, 400);
  expect(run.outcome).toBe('won');
}

describe('a way home that leads off the map', () => {
  it('ends at the edge towards Rabaul, and nowhere else', () => {
    const { run, world } = start('thousand-kilometres');
    win(run, world);
    const [p] = world.planes;
    const { way, field } = run.story(world.ground);
    expect(field).toBe('');
    // The nearest edge in the north or in the west.
    expect(way!.name).toBe('Way home');
    expect(way!.x < -land.halfWidth * 0.9 || way!.z < -land.halfDepth * 0.9).toBe(true);
    put(p!, 0, land.halfDepth * 0.96);
    pass(run, world);
    expect(run.landed).toBe(false);
    put(p!, way!.x, way!.z);
    pass(run, world);
    expect(run.landed).toBe(true);
    expect(p!.status).toBe('flying');
    const merits = resultOf(run, world).account.map((a) => a.merit);
    expect(merits).toContain('return');
    expect(merits).not.toContain('landing');
  });

  it('is open only when the mission is won', () => {
    const { run, world } = start('thousand-kilometres');
    pass(run, world);
    put(world.planes[0]!, 0, -land.halfDepth * 0.96);
    pass(run, world);
    expect(run.landed).toBe(false);
    expect(run.outcome).toBeNull();
  });

  it('takes a player of a crew out of the battle, and leaves the others in it', () => {
    const { run, world } = start('thousand-kilometres', { crew: true });
    const [a, b] = world.planes;
    world.handOver(b!, 'player', 0.5, []);
    b!.group = 'player';
    pass(run, world);
    for (const p of group(world, 'bombers')) p.bombs = 0;
    a!.victories = 1;
    pass(run, world, 400);
    expect(run.outcome).toBe('won');
    put(a!, 0, -land.halfDepth * 0.96);
    pass(run, world);
    expect([a!.status, a!.lost, b!.status]).toEqual(['gone', false, 'flying']);
  });

  it('begins in the air, whatever the player likes better', () => {
    const { run, world } = start('six-zeros', { start: 'field' });
    expect(world.planes.some((p) => p.grounded)).toBe(false);
    expect(group(world, 'dauntless').length).toBeGreaterThan(0);
    pass(run, world);
    expect(run.stage).toBe('action');
    const setup = readSetup({
      ...DEFAULT_MATCH,
      mode: 'mission',
      mission: 'six-zeros',
      start: 'field',
    });
    expect(setup.start).toBe('air');
    expect(mapOfMatch(setup)).toBe('guadalcanal');
  });
});

describe('the first day over Tulagi', () => {
  it('finds nobody on the airfield, and only ships that shoot', () => {
    const { world } = start('thousand-kilometres');
    expect(world.things.length).toBeGreaterThan(8);
    expect(world.things.every((t) => TARGETS[t.kind].on === 'sea')).toBe(true);
  });

  it('sends Wildcats back to their carriers instead of landing them on the island', () => {
    const { run, world } = start('thousand-kilometres');
    const [wildcat] = group(world, 'wildcats');
    wildcat!.mind!.mode = 'home';
    pass(run, world, 120);
    expect(wildcat!.mind!.task).toBeNull();
    put(wildcat!, land.halfWidth * 0.95, 0);
    pass(run, world);
    expect([wildcat!.status, wildcat!.lost]).toEqual(['gone', false]);
  });
});

describe('the mission from the deck', () => {
  it('begins on the Shokaku, on the map of the open sea', () => {
    const { run, world } = start('from-the-deck');
    const own = [world.planes[0]!, ...group(world, 'wing')];
    expect(
      own.every(
        (p) =>
          p.grounded &&
          world.ground.deckAt!(p.flight.position.x, p.flight.position.z)?.name === 'Shokaku',
      ),
    ).toBe(true);
    expect(run.story(world.ground).field).toBe('Shokaku');
    const setup = readSetup({ ...DEFAULT_MATCH, mode: 'mission', mission: 'from-the-deck' });
    expect([setup.start, mapOfMatch(setup)]).toEqual(['field', 'stewart']);
  });

  it('asks for damage and shows how much there is', () => {
    const { run, world } = start('from-the-deck');
    pass(run, world);
    const ship = world.things.find((t) => t.group === carrierGroup('allies'))!;
    const hit = () => run.story(world.ground).goals[0]!;
    expect(hit()).toMatchObject({ state: 'open', now: 0, share: true });
    ship.damage = TARGETS[ship.kind].toughness * 0.2;
    pass(run, world);
    expect(hit()).toMatchObject({ state: 'done', now: 20 });
  });
});

it('over the muddy airfield only the light guns are manned', () => {
  const { world } = start('whose-flag');
  const armed = world.things.filter((t) => TARGETS[t.kind].on === 'land' && t.crews.length > 0);
  expect(new Set(armed.map((t) => t.kind))).toEqual(new Set(['lightGun']));
});

it('nobody wins these missions by circling', () => {
  const idle = { number: number('beside-the-bombers'), level: 1, bot: null } as const;
  expect(flyMission(idle, 3, land).outcome).toBe('lost');
});

it('the career has five missions, enough names, and ranks of the navy', () => {
  const { missions, names, ranks } = CAMPAIGNS.rabaul;
  expect(missions).toBe(RABAUL_MISSIONS);
  expect(missions).toHaveLength(5);
  expect(new Set(names).size).toBeGreaterThanOrEqual(12 + 3 * missions.length);
  expect(beginCareer('Novák', 3, 'rabaul').squadron).toHaveLength(12);
  expect(ranks.map((r) => r.name)).toEqual(['Shoi', 'Chui', 'Daii']);
});
