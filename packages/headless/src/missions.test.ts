import { AIRCRAFT, flewIn, TARGETS, type Year } from '@df3d/aircraft';
import {
  fateOf,
  landOfMission,
  LEVELS,
  MISSIONS,
  MissionRun,
  resultOf,
  type Test,
} from '@df3d/campaign';
import { World } from '@df3d/sim';
import { COVER } from '@df3d/world';
import { describe, expect, it } from 'vitest';
import { loadLand } from './land.ts';
import { flyMission } from './mission.ts';

const land = await loadLand('dover');
const lands = {
  dover: land,
  somme: await loadLand('somme'),
  harz: await loadLand('harz'),
  guadalcanal: await loadLand('guadalcanal'),
  stewart: await loadLand('stewart'),
  novaya: await loadLand('novaya'),
};
const number = (id: string): number => MISSIONS.findIndex((m) => m.id === id) + 1;

/** Groups and goals a test speaks of. */
function names(t: Test): { groups: string[]; goals: string[] } {
  if (t.kind === 'for' || t.kind === 'not') return names(t.test);
  if (t.kind === 'all' || t.kind === 'any') {
    const all = t.of.map(names);
    return { groups: all.flatMap((o) => o.groups), goals: all.flatMap((o) => o.goals) };
  }
  if (t.kind === 'done') return { groups: [], goals: [t.goal] };
  return { groups: 'group' in t ? [t.group] : [], goals: [] };
}

describe.each(MISSIONS.map((m) => [m.id, m] as const))('mission %s', (_, m) => {
  const on = lands[landOfMission(m) as keyof typeof lands];
  it('speaks only of groups and goals that exist', () => {
    for (const level of LEVELS) {
      const run = new MissionRun(m, { level, start: 'air', seed: 1 });
      const { things } = run.setup(on);
      const known = new Set([
        ...['player', 'wing'],
        ...m.flights.flatMap((f) => [f.group, ...(f.ace ? ['ace'] : [])]),
        ...things.map((t) => t.group),
      ]);
      const tests = [
        ...m.goals.flatMap((g) => [g.done, ...(g.lost ? [g.lost] : [])]),
        ...m.triggers.map((t) => t.when),
      ].map(names);
      const orders = [
        ...m.flights.flatMap((f) => (f.orders ? [f.orders.group] : [])),
        ...m.triggers.flatMap((t) => (t.orders ? [t.orders.group, t.orders.orders.group] : [])),
        ...[m.own.wing?.orders?.group, m.own.duty?.orders?.group].filter((g) => g !== undefined),
      ];
      const spoken = [
        ...tests.flatMap((t) => t.groups),
        ...orders,
        ...m.goals.flatMap((g) => [...(g.shows ?? []), ...(g.tally ? [g.tally.group] : [])]),
        ...m.triggers.flatMap((t) => [...(t.enter ?? []), ...(t.halt ? [t.halt] : [])]),
      ];
      expect(spoken.filter((g) => !known.has(g))).toEqual([]);
      const goals = new Set(m.goals.map((g) => g.id));
      expect(tests.flatMap((t) => t.goals).filter((g) => !goals.has(g))).toEqual([]);
    }
    expect(m.goals.some((g) => g.needed)).toBe(true);
  });

  it('starts with everybody in a good place', () => {
    const run = new MissionRun(m, { level: 2, start: 'air', seed: 3 });
    const world = new World({ seed: 3, ground: on, ...run.setup(on) });
    for (const t of world.things) {
      const { x, z } = t.position;
      if (TARGETS[t.kind].on === 'sea') expect(on.isWater(x, z)).toBe(true);
      if (TARGETS[t.kind].on === 'land') expect(on.coverAt(x, z)).not.toBe(COVER.water);
    }
    while (world.time < 6) {
      world.step();
      run.watch(world);
    }
    expect(world.planes.every((p) => p.status === 'flying')).toBe(true);
    expect(run.outcome).toBeNull();
    // The player leads aircraft of the year of the mission.
    expect(flewIn(AIRCRAFT[m.own.type], Number(m.date.slice(0, 4)) as Year)).toBe(true);
  });
});

describe('a mission', () => {
  it('repeats exactly from the same seed', () => {
    const fly = () => {
      const run = new MissionRun(MISSIONS[1]!, { level: 1, start: 'air', seed: 5, bot: 0.7 });
      const world = new World({ seed: 5, ground: land, ...run.setup(land) });
      while (world.time < 100) {
        world.step();
        run.watch(world);
      }
      return [world.planes.map((p) => [p.flight, p.damage]), run.goals, run.radio];
    };
    expect(fly()).toEqual(fly());
  });

  it('is won by a good pilot, and lost when nobody does anything', () => {
    const patrol = { number: number('patrol'), level: 1 } as const;
    expect(flyMission({ ...patrol, bot: 0.75 }, 1, land).outcome).toBe('won');
    const balloons = { number: number('balloons'), level: 1 } as const;
    expect(flyMission({ ...balloons, bot: null }, 1, land).outcome).toBe('lost');
  });

  it('lets the enemy come only after the take-off, and counts the landing', () => {
    let before = Infinity;
    let enemies = 0;
    const o = flyMission(
      { number: number('patrol'), level: 0, bot: 0.8, start: 'field' },
      2,
      land,
      true,
      (world, run) => {
        const there = world.planes.filter((p) => p.side === 'axis').length;
        if (run.stage === 'opening') enemies = Math.max(enemies, there);
        else before = Math.min(before, world.time);
      },
    );
    expect(enemies).toBe(0);
    expect(before).toBeGreaterThan(40);
    expect(o).toMatchObject({ outcome: 'won', landed: true, alive: true });
  });

  it('pays for no landing to somebody who has never left the ground', () => {
    const mission = MISSIONS[number('cappy') - 1]!;
    const run = new MissionRun(mission, { level: 0, start: 'field', seed: 1 });
    const world = new World({ seed: 1, ground: lands.somme, ...run.setup(lands.somme) });
    world.planes[0]!.command.throttle = 0;
    for (let i = 0; i < 60 * 120; i++) {
      world.step();
      run.watch(world);
    }
    // The others did everything meanwhile.
    for (const g of run.goals) g.state = 'done';
    for (let i = 0; i < 240; i++) {
      world.step();
      run.watch(world);
    }
    expect(world.planes[0]!).toMatchObject({ status: 'flying', grounded: true });
    expect(run.outcome).toBe('won');
    expect(run.landed).toBe(false);
  });

  it('is over at some time when nobody wants to take off', () => {
    const mission = MISSIONS[number('patrol') - 1]!;
    const run = new MissionRun(mission, { level: 1, start: 'field', seed: 2 });
    const world = new World({ seed: 2, ground: land, ...run.setup(land) });
    world.planes[0]!.command.throttle = 0;
    while (!run.outcome && world.time < 1000) {
      world.step();
      run.watch(world);
    }
    expect(resultOf(run, world)).toMatchObject({ won: false, failure: 'late' });
    expect(world.time).toBeGreaterThan(890);
  });

  it('counts what the player shot down himself, and lets cameras fly without missiles', () => {
    const run = new MissionRun(MISSIONS[number('last-autumn') - 1]!, {
      level: 1,
      start: 'air',
      seed: 2,
    });
    const world = new World({ seed: 2, ground: lands.harz, ...run.setup(lands.harz) });
    const own = (): string => run.goals.find((g) => g.goal.id === 'own')!.state;
    const second = (): void => {
      for (let i = 0; i < 120; i++) {
        world.step();
        run.watch(world);
      }
    };
    second();
    expect(own()).toBe('open');
    world.planes[0]!.victories = 1;
    second();
    expect(own()).toBe('done');

    const escort = new MissionRun(MISSIONS[number('big-brother') - 1]!, {
      level: 1,
      start: 'air',
      seed: 2,
    });
    const over = new World({ seed: 2, ground: lands.harz, ...escort.setup(lands.harz) });
    const left = (group: string): number[] =>
      over.planes.filter((p) => p.group === group).flatMap((p) => p.sensors!.left);
    expect(left('camera').every((n) => n === 0)).toBe(true);
    expect(left('falcons').some((n) => n > 0)).toBe(true);
  });

  it('knows the pilots of a wing, and what became of them', () => {
    const wing = ['Ann', 'Ben', 'Cid'].map((name) => ({ name: `${name} Test`, skill: 0.5 }));
    const run = new MissionRun(MISSIONS[1]!, { level: 1, start: 'air', seed: 4, wing });
    const world = new World({ seed: 4, ground: land, ...run.setup(land) });
    const [, ann, ben, cid] = world.planes;
    expect([ann, ben, cid].map((p) => p!.name)).toEqual(wing.map((w) => w.name));
    const over = (p: typeof ann, field: string): void => {
      const f = land.fields.find((o) => o.name === field)!;
      Object.assign(p!.flight.position, { x: f.x + 2500, y: f.y + 1500, z: f.z });
      p!.flight.health.leftWing = 0;
    };
    over(ann, 'Hawkinge');
    over(ben, 'Marck');
    cid!.flight.pilot = 0;
    while (world.time < 60 && [ann, ben, cid].some((p) => p!.status !== 'gone')) {
      world.step();
      run.watch(world);
    }
    expect([ann, ben, cid].map((p) => [p!.jumped, fateOf(p!, land)])).toEqual([
      [true, 'rescued'],
      [true, 'captured'],
      [false, 'killed'],
    ]);
    expect(resultOf(run, world).wing.map((w) => w.fate)).toEqual(['rescued', 'captured', 'killed']);
    // Nobody is left to speak for the wing, so only Control does.
    expect(run.radio.every((r) => r.from === 'Control')).toBe(true);
  });

  it('lets another pilot speak for one who is down', () => {
    const wing = ['Ann', 'Ben'].map((name) => ({ name: `${name} Test`, skill: 0.5 }));
    const run = new MissionRun(MISSIONS[0]!, { level: 1, start: 'air', seed: 1, wing });
    const world = new World({ seed: 1, ground: land, ...run.setup(land) });
    for (const p of world.planes) if (p.group === 'scout') p.flight.health.leftWing = 0;
    while (world.time < 1) {
      world.step();
      run.watch(world);
    }
    expect(run.radio.at(-1)).toMatchObject({ from: 'Blue Two', name: 'Ann Test' });
  });

  it('pays more for the harder way', () => {
    const points = LEVELS.map((level) => {
      const run = new MissionRun(MISSIONS[0]!, { level, start: 'air', seed: 1 });
      const world = new World({ seed: 1, ground: land, ...run.setup(land) });
      for (const p of world.planes) if (p.group === 'scout') p.lost = true;
      world.planes[0]!.victories = 1;
      while (world.time < 1) {
        world.step();
        run.watch(world);
      }
      const r = resultOf(run, world);
      expect(r.won).toBe(true);
      expect(r.account.map((a) => a.merit)).toEqual(['mission', 'extra', 'victories']);
      return r.points;
    });
    expect(points[0]!).toBeLessThan(points[1]!);
    expect(points[1]!).toBeLessThan(points[2]!);
  });
});
