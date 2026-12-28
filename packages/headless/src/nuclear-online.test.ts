import {
  Match,
  DEFAULT_MATCH,
  readSetup,
  typesFor,
  weaponsFor,
  type MatchSetup,
} from '@df3d/match';
import { BattleHost, Mirror, readClientMessage, viewOf } from '@df3d/net';
import { distance, vec } from '@df3d/shared';
import { idleCommand, safeDistance, TICK, type BattleEvent, type Special } from '@df3d/sim';
import { describe, expect, it } from 'vitest';
import { loadLand } from './land.ts';

const novaya = await loadLand('novaya');
const harz = await loadLand('harz');
const TSAR: Special = { weapon: 'an602', kt: 100_000 };
const B61: Special = { weapon: 'b61', kt: 10 };
const setup = (o: Partial<MatchSetup>): MatchSetup =>
  readSetup({ ...DEFAULT_MATCH, planes: 2, bots: null, ...o });
const modern = setup({ year: 1989, altitude: 4000, nuclear: 'tactical' });

const nobody = { ...idleCommand(), throttle: 0.8 };
/** Drops the bomb of a seat and lets the battle run on. */
function drop(m: Match, plane: number): void {
  m.world.command(plane, { ...nobody, dropBomb: true });
  for (let i = 0; i < 20; i++) m.step();
  m.world.command(plane, { ...nobody });
}
/** Lets a bomb that falls go off within a second or two. */
function hurry(m: Match): void {
  const b = m.world.bombs.find((o) => o.kt > 0)!;
  const ground = m.world.ground.height(b.at.x, b.at.z);
  Object.assign(b.at, { y: Math.min(b.at.y, ground + (b.kind === 'an602' ? 4030 : 380)) });
  b.velocity = vec(0, -20, 0);
}

describe('the rules of the founder', () => {
  it('allow nothing unless he says so', () => {
    expect(DEFAULT_MATCH.nuclear).toBe('none');
    expect(setup({ year: 1989, nuclear: 'nonsense' as never }).nuclear).toBe('none');
    // Nobody had any in 1944, and in other kinds of battle there are none.
    expect(setup({ year: 1944, nuclear: 'all' }).nuclear).toBe('none');
    expect(setup({ mode: 'assault', year: 1989, nuclear: 'all' }).nuclear).toBe('none');
  });

  it('keep megatons to the maps that have room for them', () => {
    const all = { mode: 'team', nuclear: 'all' } as const;
    const most = (map: Parameters<typeof weaponsFor>[1]): number =>
      Math.max(...weaponsFor(all, map, 'tu95m').map((w) => w.kt), 0);
    expect([most('novaya'), most('harz'), most('dover')]).toEqual([100_000, 50_000, 0]);
    expect(weaponsFor({ mode: 'team', nuclear: 'tactical' }, 'harz', 'f16a').at(-1)!.kt).toBe(10);
    expect(weaponsFor(all, 'harz', 'f16a').at(-1)!.kt).toBe(170);
  });

  it('let heavy bombers in only for the bombs that need them', () => {
    const of = (nuclear: MatchSetup['nuclear']) => typesFor(setup({ year: 1961, nuclear }), 2);
    expect(of('all')).toContain('tu95m');
    expect(of('tactical')).not.toContain('tu95m');
    expect(of('none')).not.toContain('tu95m');
  });
});

describe('a changed client', () => {
  it('gets no bomb that the rules, the aircraft or the bomb do not know', () => {
    const say = (special: unknown) =>
      readClientMessage(JSON.stringify({ t: 'wish', wish: { special } }));
    expect(say(B61)).toEqual({ t: 'wish', wish: { special: B61 } });
    for (const odd of [{ weapon: 'b61', kt: 99_999 }, { weapon: 'toString', kt: 10 }, 7, 'b61'])
      expect(say(odd)).toEqual({ t: 'wish', wish: { special: null } });
    const taken = (s: MatchSetup, wish: object): Special | null => {
      const m = new Match(s, harz, 1);
      const seat = m.join('Ada', { team: 1, type: 'f16a', ...wish })!;
      // Not even one that writes into the seat itself.
      Object.assign(seat, wish);
      m.begin();
      return m.planeOf(seat)!.special;
    };
    expect(taken(modern, { special: B61 })).toEqual(B61);
    expect(taken(modern, { special: { weapon: 'b61', kt: 170 } })).toBeNull();
    expect(taken(modern, { special: TSAR })).toBeNull();
    expect(taken({ ...modern, nuclear: 'none' }, { special: B61 })).toBeNull();
  });
});

describe('the bombs of a team', () => {
  it('are counted: taken along, brought back, used up', () => {
    const m = new Match(modern, harz, 1);
    const wish = { team: 1, type: 'f16a', special: B61 } as const;
    const a = m.join('Ada', wish)!;
    const b = m.join('Bo', wish)!;
    m.begin();
    expect(m.nukes.get(1)).toBe(0);
    expect(viewOf(m).nukes).toEqual([
      [1, 0],
      [2, 2],
    ]);
    // Nobody is told who carries one.
    expect(JSON.stringify(viewOf(m))).not.toContain('b61');
    // One flies home with his bomb, the other one drops his.
    m.world.retire(m.planeOf(a)!);
    drop(m, b.plane);
    for (let i = 0; i < 30; i++) m.step();
    expect(m.nukes.get(1)).toBe(1);
    a.back = 0;
    m.ask(a);
    for (let i = 0; i < 30; i++) m.step();
    expect(m.planeOf(a)!.special).toEqual(B61);
    expect(m.nukes.get(1)).toBe(0);
    m.world.retire(m.planeOf(b)!);
    for (let i = 0; i < 30; i++) m.step();
    b.back = 0;
    m.ask(b);
    for (let i = 0; i < 30; i++) m.step();
    expect(m.planeOf(b)).toMatchObject({ status: 'flying', special: null, bombs: 0 });
  });

  it('are one for each flight, also below a bomber with room for four', () => {
    const m = new Match(setup({ year: 1961, nuclear: 'all' }), novaya, 1);
    const seat = m.join('Ada', { team: 1, type: 'b52g', special: { weapon: 'b28', kt: 1100 } })!;
    m.begin();
    expect(m.planeOf(seat)).toMatchObject({ type: 'b52g', bombs: 1, load: 1 });
    expect(m.nukes.get(1)).toBe(1);
  });

  it('are never dropped by a bot', () => {
    const m = new Match({ ...modern, bots: 2 }, harz, 4);
    m.begin();
    for (let i = 0; i < 40 * 120; i++) m.step();
    expect(m.world.planes.every((p) => p.special === null)).toBe(true);
    expect(m.world.bursts.list).toHaveLength(0);
  });
});

describe('an explosion in a battle', () => {
  const strategic = setup({ year: 1961, altitude: 11_000, nuclear: 'all' });

  it('counts enemies for whoever dropped it, and his own people against him', () => {
    const m = new Match(modern, harz, 1);
    const ada = m.join('Ada', { team: 1, type: 'f16a', special: B61 })!;
    const bo = m.join('Bo', { team: 1, type: 'f16a' })!;
    const eve = m.join('Eve', { team: 2 })!;
    m.begin();
    drop(m, ada.plane);
    hurry(m);
    for (let i = 0; i < 5 * 120 && m.world.bursts.list.length === 0; i++) m.step();
    const { at } = m.world.bursts.list[0]!;
    // Ada is far away by now, the two others are right beside it.
    m.planeOf(ada)!.flight.position = vec(at.x + 30_000, 6000, at.z);
    for (const [i, s] of [bo, eve].entries())
      m.planeOf(s)!.flight.position = vec(at.x + 80 * i, at.y + 60, at.z + 260);
    for (let i = 0; i < 12 * 120; i++) m.step();
    expect([m.planeOf(ada)?.lost, bo.losses, eve.losses]).toEqual([false, 1, 1]);
    // One victory and one of the own team.
    expect(ada.victories).toBe(0);
  });

  it('sends all bots away in time, as long as there is any', () => {
    const m = new Match({ ...modern, planes: 6, bots: 2, stock: 16 }, harz, 2);
    const ada = m.join('Ada', { team: 1, type: 'f16a', special: B61 })!;
    m.begin();
    for (let i = 0; i < 14 * 120; i++) m.step();
    m.planeOf(ada)!.flight.position = vec(m.arena.x, 6000, m.arena.z);
    drop(m, ada.plane);
    const { bursts } = m.world;
    for (let i = 0; i < 150 * 120 && bursts.list.length === 0; i++) m.step();
    const { at, kt } = bursts.list[0]!;
    const near = m.world.planes.filter(
      (p) =>
        p.status === 'flying' &&
        p.mind &&
        distance(p.flight.position, at) < 0.8 * safeDistance(kt, 4000, false),
    );
    expect(near).toHaveLength(0);
    m.drainEvents();
    for (let i = 0; i < 20 * 120; i++) m.step();
    const killed = m.drainEvents().filter((e) => e.kind === 'lost' && e.by === ada.plane);
    expect(killed).toHaveLength(0);
  }, 60_000);

  it('lets nobody start where the wave would catch him, nor leave from under it', () => {
    const m = new Match(strategic, novaya, 1);
    const ada = m.join('Ada', { team: 2, type: 'tu95m', special: TSAR })!;
    const eve = m.join('Eve', { team: 1 })!;
    m.begin();
    expect(m.planeOf(ada)!.special).toEqual(TSAR);
    drop(m, ada.plane);
    expect(m.mayLeave(ada)).toBe(false);
    hurry(m);
    for (let i = 0; i < 6 * 120; i++) m.step();
    const burst = m.world.bursts.list[0]!;
    expect(burst.kt).toBe(100_000);
    // Eve was caught, or is taken out by hand; either way she asks for the next aircraft.
    if (eve.flying) m.world.retire(m.planeOf(eve)!);
    for (let i = 0; i < 30; i++) m.step();
    eve.back = 0;
    m.ask(eve);
    for (let i = 0; i < 30; i++) m.step();
    expect(eve.flying).toBe(true);
    expect(distance(m.planeOf(eve)!.flight.position, burst.at)).toBeGreaterThan(50_000);
    const { plane } = eve;
    for (let i = 0; i < 100 * 120; i++) m.step();
    expect(m.world.plane(plane)).toMatchObject({ lost: false });
  }, 60_000);
});

describe('the copy of a player', () => {
  /** Two clients with a tenth of a second each way; the second one joins after `late` seconds. */
  function follow(late: number, seconds: number) {
    const m = new Match(modern, harz, 1);
    const ada = m.join('Ada', { team: 1, type: 'f16a', special: B61 })!;
    const eve = m.join('Eve', { team: 2 })!;
    const host = new BattleHost(m);
    host.connect(1, ada);
    m.begin();
    const mirrors = [new Mirror(harz), new Mirror(harz)];
    const down: { due: number; to: number; bytes: Uint8Array }[] = [];
    const heard: BattleEvent[][] = [[], []];
    let apart = 0;
    let special: Special | null = null;
    for (let i = 0; i < seconds * 120; i++) {
      if (i === late * 120) host.connect(2, eve);
      if (i === 240) drop(m, ada.plane);
      if (i === 600) hurry(m);
      host.step();
      if (m.world.tick % 6 === 0)
        for (const [id, bytes] of host.snapshots()) down.push({ due: i + 12, to: id - 1, bytes });
      while (down.length > 0 && down[0]!.due <= i) {
        const d = down.shift()!;
        mirrors[d.to]!.receive(d.bytes);
      }
      mirrors.forEach((r, k) => {
        if (r.tick < 0) return;
        r.step(nobody);
        r.takeCommands();
        heard[k]!.push(...r.drainEvents());
      });
      if (i === 200) special = mirrors[0]!.plane(mirrors[0]!.own)!.special;
      const [there, here] = [m.world.bursts.list[0], mirrors[1]!.bursts[0]];
      if (!there || !here) continue;
      const ahead = (mirrors[1]!.tick - m.world.tick) * TICK;
      apart = Math.max(apart, Math.abs(here.age - there.age - ahead));
      expect(Math.abs(here.radius - there.radius)).toBeLessThan(900 * (ahead + 0.1));
    }
    return { m, mirrors, heard, apart, special };
  }

  it('shows the falling bomb and the wave where the server has them', () => {
    const { mirrors, heard, apart, special } = follow(0, 25);
    expect(special).toEqual(B61);
    for (const [k, r] of mirrors.entries()) {
      expect(r.bursts).toHaveLength(1);
      expect(r.bombs).toHaveLength(0);
      expect(heard[k]!.filter((e) => e.kind === 'burst')).toHaveLength(1);
      expect(heard[k]!.find((e) => e.kind === 'bomb')).toMatchObject({ kt: 10 });
    }
    expect(apart).toBeLessThan(0.06);
  });

  it('is right as well for somebody who comes in the middle of it', () => {
    const { m, mirrors, apart } = follow(15, 25);
    const [here] = mirrors[1]!.bursts;
    expect(here).toMatchObject({ kt: 10, by: m.world.bursts.list[0]!.by });
    expect(here!.age).toBeGreaterThan(10);
    expect(apart).toBeLessThan(0.06);
  });
});
