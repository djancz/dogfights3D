import { AIRCRAFT } from '@df3d/aircraft';
import { mapOf, scaled, shownIn } from '@df3d/campaign';
import {
  TOGETHER,
  ASSAULT_PLANES,
  DEFAULT_MATCH,
  mapOfMatch,
  Match,
  placesOf,
  readSetup,
  SCENARIO_IDS,
  SCENARIOS,
  type MatchSetup,
  type Seat,
} from '@df3d/match';
import { SKILLS, TEAM, type Plane } from '@df3d/sim';
import { COVER, type Land, type MapId } from '@df3d/world';
import { describe, expect, it } from 'vitest';
import { loadLand } from './land.ts';

const land = await loadLand('dover');
/** Missions of other years are only put in place here, and any land will do for that. */
const lands: Partial<Record<MapId, Land>> = {
  guadalcanal: await loadLand('guadalcanal'),
  stewart: await loadLand('stewart'),
};

const landOf = (s: MatchSetup): Land => lands[mapOfMatch(s)] ?? land;

const battle = (over: Partial<MatchSetup>, seed = 3): Match => {
  const setup = readSetup({ ...DEFAULT_MATCH, ...over });
  return new Match(setup, landOf(setup), seed);
};

const run = (m: Match, seconds: number, each?: () => void): void => {
  for (const until = m.time + seconds; m.time < until;) {
    each?.();
    m.step();
  }
};

const shootDown = (m: Match, s: Seat): void => {
  m.planeOf(s)!.flight.health.leftWing = 0;
};
const flying = (m: Match): Plane[] => m.world.planes.filter((p) => p.status === 'flying');

describe('a mission together', () => {
  it('has a place for everybody of the flight, in its own year and weather', () => {
    for (const mission of TOGETHER)
      for (const level of [0, 1, 2] as const) {
        const m = battle({ mode: 'mission', mission: mission.id, level });
        expect(m.seats.length).toBe(1 + scaled(mission.own.wingmen, level));
        expect(placesOf(m.setup)).toBe(m.seats.length);
        expect(m.seats.length).toBeGreaterThanOrEqual(2);
        expect(m.setup).toMatchObject({
          year: AIRCRAFT[mission.own.type].year,
          weather: mission.weather,
          time: mission.time,
        });
      }
  });

  it('puts players into the flight and leaves the rest to bots', () => {
    const m = battle({ mode: 'mission', mission: 'convoy' });
    const a = m.join('Ada', { start: 'field' })!;
    const b = m.join('Bo')!;
    m.begin();
    const own = m.world.planes.slice(0, 4);
    expect(own.map((p) => [p.pilot, p.group, p.name])).toEqual([
      ['player', 'player', 'Ada'],
      ['player', 'player', 'Bo'],
      ['bot', 'wing', 'Spitfire'],
      ['bot', 'wing', 'Spitfire'],
    ]);
    // They begin beside each other, whatever one of them would rather do.
    expect(own.every((p) => !p.grounded)).toBe(true);
    expect(flying(m).some((p) => p.group === 'bombers')).toBe(true);
    // The aircraft of somebody who leaves goes to a bot of the wing, which does the same as others.
    m.leave(b);
    expect(m.planeOf(b)).toMatchObject({
      pilot: 'bot',
      group: 'wing',
      mind: { prefer: 'fighter' },
    });
    m.setAway(a, true);
    expect(m.planeOf(a)).toMatchObject({
      pilot: 'bot',
      group: 'player',
      mind: { prefer: 'bomber' },
    });
  });

  it('goes on in the next aircraft until nobody is left', () => {
    const m = battle({ mode: 'mission', mission: 'convoy' });
    const a = m.join('Ada')!;
    m.begin();
    run(m, 1);
    for (let left = 3; left > 0; left--) {
      const last = a.plane;
      shootDown(m, a);
      run(m, 1);
      expect(m.story!.outcome).toBeNull();
      expect(a.flying).toBe(false);
      m.ask(a);
      run(m, 5);
      expect(a).toMatchObject({ flying: true, losses: 4 - left });
      expect(a.plane).not.toBe(last);
      expect(m.planeOf(a)).toMatchObject({ pilot: 'player', group: 'player', name: 'Ada' });
    }
    expect(m.end).toBeNull();
    shootDown(m, a);
    run(m, 1);
    expect(m.story).toMatchObject({ outcome: 'lost', failure: 'down' });
    expect(m.end).toEqual({ team: 0, why: 'stock' });
  });

  it('is won together, and ends when everybody is home', () => {
    const m = battle({ mode: 'mission', mission: 'patrol' });
    const a = m.join('Ada')!;
    const b = m.join('Bo')!;
    m.begin();
    run(m, 1);
    expect(m.mayLeave(a)).toBe(false);
    for (const p of m.world.planes) if (p.group === 'scout') p.flight.health.leftWing = 0;
    run(m, 1);
    expect(m.story).toMatchObject({ outcome: 'won', field: 'Hawkinge' });
    expect(m.story!.goals.map((g) => g.state)).toEqual(['done', 'done']);
    expect(m.end).toBeNull();
    expect(m.mayLeave(a)).toBe(true);
    m.goHome(a);
    run(m, 1);
    expect(m.end).toBeNull();
    m.goHome(b);
    run(m, 1);
    expect(m.end).toEqual({ team: TEAM.allies, why: 'goals' });
    expect(m.seats.every((s) => s.losses === 0)).toBe(true);
  });

  it('that begins on the airfield brings the enemy when the first one has climbed', () => {
    const m = battle({ mode: 'mission', mission: 'patrol', start: 'field' });
    m.setAway(m.join('Ada')!, true);
    m.begin();
    expect(m.world.planes.every((p) => p.grounded)).toBe(true);
    expect(m.story).toMatchObject({ stage: 'opening', way: { name: 'Meeting point' } });
    while (m.time < 200 && m.story!.stage === 'opening') m.step();
    run(m, 0.2);
    expect(m.story!.stage).not.toBe('opening');
    expect(m.world.planes.some((p) => p.group === 'scout')).toBe(true);
  });
});

describe.each(SCENARIO_IDS)('attack and defence: %s', (id) => {
  const s = SCENARIOS[id];
  const map = lands[mapOf(s.year)] ?? land;
  const atSea = id === 'convoy' || id === 'transports';
  const attackers = TEAM[s.attackers];
  const defenders = 3 - attackers;

  it('has more targets than have to go, on firm ground or at sea', () => {
    const m = battle({ mode: 'assault', scenario: id });
    const targets = m.world.things.filter((t) => t.group === s.targets);
    for (const n of ASSAULT_PLANES) expect(s.need[n]).toBeLessThan(targets.length);
    for (const { position: p } of targets) {
      expect(map.isWater(p.x, p.z)).toBe(atSea);
      if (!atSea) expect(map.coverAt(p.x, p.z)).not.toBe(COVER.water);
      // One bomb does not take two of them.
      const next = targets.map((t) => Math.hypot(t.position.x - p.x, t.position.z - p.z));
      expect(next.sort((a, b) => a - b)[1]).toBeGreaterThan(45);
    }
    expect(m.setup).toMatchObject({ year: s.year, minutes: s.minutes });
  });

  it('is flown by bots of both sides, and something falls before long', () => {
    // How even it is takes many battles: `pnpm match mode=assault`.
    const m = battle({ mode: 'assault', scenario: id, planes: 2 });
    m.begin();
    const goal = () => m.story!.goals[0]!;
    let met = false;
    while (m.time < 420 && goal().now === 0) {
      m.step();
      if (m.world.tick % 60 !== 0) continue;
      met ||= m.seats.some((o) => o.team === defenders && m.planeOf(o)?.mind?.mode === 'attack');
    }
    // The attackers find the target, and the defenders find them.
    expect(goal().now).toBeGreaterThan(0);
    expect(goal().now).toBeLessThan(s.need[2]);
    expect(met).toBe(true);
  });

  it('is won by the attackers when enough is destroyed', () => {
    const m = battle({ mode: 'assault', scenario: id, planes: 2 });
    m.begin();
    run(m, 0.2);
    const goals = (team: number) => m.story!.goals.filter((g) => g.team === team);
    expect(goals(attackers)).toMatchObject([{ guards: false, now: 0, of: s.need[2] }]);
    expect(goals(defenders)).toMatchObject([{ guards: true, now: 0, of: s.need[2] }]);
    expect(shownIn(m.story!, attackers)).toContain(s.targets);
    const targets = m.world.things.filter((t) => t.group === s.targets);
    for (const t of targets.slice(0, s.need[2] - 1)) t.status = 'destroyed';
    run(m, 0.2);
    expect(m.end).toBeNull();
    // Both sides are told that the next one decides.
    expect(new Set(m.story!.radio.map((r) => r.team))).toEqual(new Set([1, 2]));
    targets.at(-1)!.status = 'destroyed';
    run(m, 0.2);
    expect(m.end).toEqual({ team: attackers, why: 'goals' });
    expect(goals(attackers)[0]!.state).toBe('done');
    expect(goals(defenders)[0]!.state).toBe('lost');
  });

  it('is won by the defenders when time or aircraft run out', () => {
    const m = battle({ mode: 'assault', scenario: id, planes: 2 });
    m.begin();
    expect(m.stock.get(attackers)).toBe(2 * s.stock.attack);
    m.stock.set(attackers, 0);
    run(m, 0.2);
    expect(m.end).toEqual({ team: defenders, why: 'stock' });
    const late = battle({ mode: 'assault', scenario: id, planes: 2, bots: null });
    late.begin();
    late.world.tick = s.minutes * 60 * 120 - 12;
    run(late, 0.2);
    expect(late.end).toEqual({ team: defenders, why: 'time' });
  });
});

describe('bots in attack and defence', () => {
  it('drop their bombs, go home and come back with new ones', () => {
    const m = battle({ mode: 'assault', scenario: 'radar', planes: 2, bots: 2 });
    m.begin();
    const [escort, striker] = m.seats.filter((s) => s.team === TEAM.axis);
    const first = m.planeOf(striker!)!;
    expect(first).toMatchObject({ group: 'strike', bombs: 1 });
    expect(m.planeOf(escort!)).toMatchObject({ group: 'cover', bombs: 0 });
    // Nobody is there to stop them.
    const others = m.seats.filter((s) => s.team === TEAM.allies);
    for (const s of others) m.world.retire(m.planeOf(s)!);
    run(m, 0.2);
    for (const s of others) s.back = Infinity;
    while (m.time < 330 && striker!.plane === first.id) m.step();
    expect(first).toMatchObject({ status: 'gone', lost: false, bombs: 0 });
    expect(m.story!.goals.find((g) => g.team === TEAM.axis)!.now).toBeGreaterThan(0);
    expect(m.planeOf(striker!)).toMatchObject({ group: 'strike', bombs: 1 });
    expect(striker!.losses).toBe(0);
  });

  it('fly dive bombers where their side had them, whatever a player has flown before', () => {
    const m = battle({ mode: 'assault', scenario: 'transports', planes: 4 });
    const types = (team: number) => m.seats.filter((s) => s.team === team).map((s) => s.type);
    expect(types(TEAM.allies)).toEqual(['f4f4', 'sbd3', 'f4f4', 'sbd3']);
    expect(types(TEAM.axis)).toEqual(['a6m2', 'a6m2', 'a6m2', 'a6m2']);
    const ada = m.join('Ada', { team: TEAM.allies, type: 'sbd3', bombs: true })!;
    expect(ada.usual).toBe('f4f4');
    m.begin();
    const p = m.planeOf(ada)!;
    expect(p).toMatchObject({ type: 'sbd3', bombs: 1, group: 'strike' });
    expect(p.gunner).not.toBeNull();
    m.leave(ada);
    shootDown(m, ada);
    run(m, 12);
    expect(m.planeOf(ada)).toMatchObject({ type: 'f4f4', group: 'cover' });
  });

  it('a wave of bombers comes on time, and does not count as aircraft of the team', () => {
    const m = battle({ mode: 'assault', scenario: 'convoy', planes: 4 });
    m.begin();
    const { raid } = SCENARIOS.convoy;
    const bombers = (): Plane[] => m.world.planes.filter((p) => p.group === 'raid');
    run(m, raid!.first + 0.3);
    expect(bombers().length).toBe(raid!.count[4]);
    expect(bombers()[0]!.mind!.skill).toBe(SKILLS[1]);
    const stock = m.stock.get(TEAM.axis);
    bombers()[0]!.flight.health.leftWing = 0;
    run(m, 1);
    expect(m.stock.get(TEAM.axis)).toBe(stock);
  });

  it('a player who attacks chooses the load himself', () => {
    const m = battle({ mode: 'assault', scenario: 'radar', planes: 2 });
    const a = m.join('Ada', { team: TEAM.axis, bombs: false, start: 'field' })!;
    const b = m.join('Bo', { team: TEAM.axis, bombs: true })!;
    const c = m.join('Cy', { team: TEAM.allies, bombs: true })!;
    m.begin();
    expect([a, b, c].map((s) => [m.planeOf(s)!.bombs, m.planeOf(s)!.group])).toEqual([
      [0, 'cover'],
      [1, 'strike'],
      // A Spitfire carries none.
      [0, 'cover'],
    ]);
    expect(m.planeOf(a)!.grounded).toBe(false);
    // With nobody at the controls the bomb still finds its way.
    m.setAway(b, true);
    expect(m.planeOf(b)!.mind!.attack).toMatchObject({ group: 'radar', how: 'dive' });
  });
});
