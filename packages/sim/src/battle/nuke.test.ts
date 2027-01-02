import { AIRCRAFT, BOMBS, NUCLEAR_IDS } from '@df3d/aircraft';
import { distance, vec } from '@df3d/shared';
import { LEVEL_GROUND } from '@df3d/world';
import { describe, expect, it } from 'vitest';
import { idleCommand } from '../flight/index.ts';
import { impactPoint, loadOf } from './bombs.ts';
import {
  arrival,
  cloudOf,
  fireball,
  groundPressure,
  heatAt,
  overpressure,
  PSI,
  safeDistance,
} from './nuke.ts';
import type { BattleEvent, Entry } from './types.ts';
import { World } from './world.ts';

const FOOT = 0.3048;
const MILE = 1609.34;
const near = (value: number, table: number, share: number): void => {
  expect(value).toBeGreaterThan(table * (1 - share));
  expect(value).toBeLessThan(table * (1 + share));
};

describe('the laws of the blast agree with worked examples of the handbook of 1977', () => {
  it('in free air, and high up where the air is thin (§ 3.72)', () => {
    near(overpressure(1, 1360 * FOOT, 0) / PSI, 4.2, 0.18);
    // 2 megatons, of which 0.9 count, 40 000 feet above an aircraft at 60 000 feet: 0.30 psi.
    near((overpressure(1800, 40_000 * FOOT, 60_000 * FOOT) * 0.071) / PSI, 0.3, 0.18);
  });

  it('on the ground, where the wave meets its echo (§ 3.73)', () => {
    near(groundPressure(1, Math.hypot(2600, 1100) * FOOT, 1100 * FOOT) / PSI, 4, 0.05);
    near(groundPressure(100, Math.hypot(1860, 2320) * FOOT, 2320 * FOOT) / PSI, 50, 0.05);
  });

  it('in the time the wave takes (§§ 3.04 and 3.77)', () => {
    near(arrival(20, MILE, 300), 3, 0.15);
    near(arrival(20, 2 * MILE, 300), 7.5, 0.1);
    near(arrival(1000, MILE, 0), 1.4, 0.15);
    near(arrival(1000, 2 * MILE, 0), 4.5, 0.15);
    near(arrival(1000, Math.hypot(10 * MILE, 5000 * FOOT), 5000 * FOOT), 40, 0.06);
  });

  it('in the size of the fireball and of the cloud (§§ 2.12, 2.16 and 2.127)', () => {
    near(fireball(1000), 110 * 1000 ** 0.4 * FOOT, 0.01);
    near(cloudOf(10, 0).top, 19_000 * FOOT, 0.05);
    near(cloudOf(1000, 1500).top, 12.5 * MILE, 0.05);
    // The largest bomb ever tried sent its cloud 64 kilometres up.
    near(cloudOf(50_000, 4000).top, 64_000, 0.01);
  });

  it('in the heat (§ 7.96)', () => {
    // 3.07·f·W·τ/D² with D in miles, in air so clear that everything arrives.
    near(heatAt(1000, 2 * MILE), (3070 * 0.35) / 4, 0.1);
  });
});

it('every distance grows with the cube root of the power', () => {
  for (const kt of [0.3, 10, 1100, 100_000]) {
    const k = Math.cbrt(kt);
    expect(overpressure(kt, 900 * k, 0)).toBeCloseTo(overpressure(1, 900, 0), 6);
  }
  expect(safeDistance(100_000, 10_500, true)).toBeGreaterThan(safeDistance(50_000, 10_500, true));
});

const enter = (e: Partial<Entry> & Pick<Entry, 'type'>): Entry => ({
  side: AIRCRAFT[e.type].side,
  pilot: 'player',
  position: vec(0, 10_500, 0),
  heading: 0,
  speed: 235,
  ...e,
});

/** Drops the bomb at once and flies straight on; `far` lets everybody fly on until the wave has passed. */
function run(entry: Entry, others: readonly Entry[] = [], seconds = 420) {
  const world = new World({ seed: 5, ground: LEVEL_GROUND, entries: [entry, ...others] });
  const p = world.planes[0]!;
  const events: BattleEvent[] = [];
  const gone: number[] = [];
  world.command(p.id, { ...idleCommand(), throttle: 0.95, aim: vec(0, 0, -1), dropBomb: true });
  let fell = 0;
  let away = 0;
  while (world.time < seconds) {
    world.step();
    if (world.tick === 2) world.command(p.id, { ...p.command, dropBomb: false });
    for (const e of world.drainEvents()) {
      events.push(e);
      if (e.kind === 'burst' && !fell) {
        fell = world.time;
        away = distance(e.at, p.flight.position);
      }
      if (e.kind === 'shock') gone.push(world.time);
    }
  }
  return { world, p, events, fell, away, gone };
}

describe('the crew of the Tu-95 that dropped the largest bomb', () => {
  const special = { weapon: 'an602', kt: 50_000 } as const;

  it('had about three minutes, was some forty kilometres away, and got home', () => {
    const r = run(enter({ type: 'tu95m', special }), [], 740);
    // On 30 October 1961: 188 seconds, 39 to 54 kilometres by source, and a thousand metres lost.
    near(r.fell, 188, 0.06);
    expect(r.away).toBeGreaterThan(38_000);
    expect(r.away).toBeLessThan(54_000);
    expect(r.gone).toHaveLength(1);
    expect([r.p.status, r.p.lost]).toEqual(['flying', false]);
  }, 30_000);

  it('would not have survived below its own bomb', () => {
    const low = enter({ type: 'tu95m', special, position: vec(0, 5200, 0), speed: 190 });
    const r = run(low, [], 260);
    expect(r.fell).toBeLessThan(75);
    expect(r.p.lost).toBe(true);
  }, 30_000);
});

it('the wave strikes the near ones first and spares the far ones', () => {
  const others = [20_000, 60_000, 200_000].map((z) =>
    enter({ type: 'mig15bis', side: 'axis', position: vec(9000, 6000, -z), speed: 0, heading: 0 }),
  );
  const world = new World({
    seed: 2,
    ground: LEVEL_GROUND,
    entries: [enter({ type: 'b52g', special: { weapon: 'b41', kt: 25_000 } }), ...others],
    things: [3000, 15_000, 90_000].map((z) => ({
      kind: 'hangar' as const,
      side: 'axis' as const,
      position: vec(0, 0, -z),
      heading: 0,
    })),
  });
  const p = world.planes[0]!;
  world.command(p.id, { ...idleCommand(), throttle: 1, aim: vec(1, 0, 0), dropBomb: true });
  const lost: string[] = [];
  let burst = 0;
  while (world.time < 420) {
    // The others are nailed to their places.
    world.planes.slice(1).forEach((o, i) => {
      if (o.status !== 'flying') return;
      o.flight.position = { ...others[i]!.position };
      o.flight.velocity = vec(0, 0, -200);
    });
    world.step();
    for (const e of world.drainEvents()) {
      if (e.kind === 'burst') burst = world.time;
      if (e.kind === 'destroyed') lost.push(`${e.thing}`);
    }
  }
  expect(burst).toBeGreaterThan(100);
  expect(world.planes.map((o) => o.lost)).toEqual([false, true, false, false]);
  expect(world.things.map((t) => t.status)).toEqual(['destroyed', 'destroyed', 'whole']);
  expect(lost).toHaveLength(2);
}, 40_000);

it('gives nuclear bombs only to aircraft that carried them, and only at powers they had', () => {
  for (const id of NUCLEAR_IDS) expect(BOMBS[id].nuclear!.yields.length).toBeGreaterThan(0);
  const take = (type: Entry['type'], special: Entry['special']) =>
    new World({
      seed: 1,
      ground: LEVEL_GROUND,
      entries: [enter({ type, special: special ?? null })],
    }).planes[0]!;
  const spitfire = take('spitfire1a', { weapon: 'b61', kt: 10 });
  expect([spitfire.special, spitfire.bombs]).toEqual([null, 0]);
  // Nobody can ask for more than there was.
  const falcon = take('f16a', { weapon: 'b61', kt: 99_000 });
  expect(falcon.special).toEqual({ weapon: 'b61', kt: 10 });
  expect(loadOf(falcon)!.bomb).toBe('b61');
  expect(falcon.bombs).toBe(1);
  expect(take('f16a', { weapon: 'an602', kt: 100_000 }).special).toBeNull();
  // Those of the world wars never had one.
  for (const [id, spec] of Object.entries(AIRCRAFT))
    if (spec.year < 1952) expect([id, spec.nuclear]).toEqual([id, undefined]);
});

it('tells where a bomb under a parachute goes off', () => {
  const world = new World({
    seed: 1,
    ground: LEVEL_GROUND,
    entries: [enter({ type: 'tu95m', special: { weapon: 'an602', kt: 50_000 } })],
  });
  const p = world.planes[0]!;
  const expected = impactPoint(p, LEVEL_GROUND)!;
  world.command(p.id, { ...idleCommand(), throttle: 0.9, aim: vec(0, 0, -1), dropBomb: true });
  let at = vec();
  while (world.time < 260 && at.y === 0) {
    world.step();
    for (const e of world.drainEvents()) if (e.kind === 'burst') at = e.at;
  }
  expect(distance(at, expected.at)).toBeLessThan(260);
  expect(Math.abs(world.time - expected.time)).toBeLessThan(3);
}, 30_000);
