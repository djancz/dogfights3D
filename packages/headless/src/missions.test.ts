import { AIRCRAFT, TARGETS } from '@df3d/aircraft';
import { LEVELS, MISSIONS, MissionRun, resultOf, type Test } from '@df3d/campaign';
import { World } from '@df3d/sim';
import { COVER } from '@df3d/world';
import { describe, expect, it } from 'vitest';
import { loadDover } from './dover.ts';
import { flyMission } from './mission.ts';

const land = await loadDover();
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
  it('speaks only of groups and goals that exist', () => {
    for (const level of LEVELS) {
      const run = new MissionRun(m, { level, start: 'air', seed: 1 });
      const { things } = run.setup(land);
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
    const world = new World({ seed: 3, ground: land, ...run.setup(land) });
    for (const t of world.things) {
      const { x, z } = t.position;
      if (TARGETS[t.kind].on === 'sea') expect(land.isWater(x, z)).toBe(true);
      if (TARGETS[t.kind].on === 'land') expect(land.coverAt(x, z)).not.toBe(COVER.water);
    }
    while (world.time < 6) {
      world.step();
      run.watch(world);
    }
    expect(world.planes.every((p) => p.status === 'flying')).toBe(true);
    expect(run.outcome).toBeNull();
    // The player leads aircraft of the year of the mission.
    expect(AIRCRAFT[m.own.type].year).toBe(Number(m.date.slice(0, 4)));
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
