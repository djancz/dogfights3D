import { TARGETS } from '@df3d/aircraft';
import { theatre, THEATRES } from '@df3d/campaign';
import { DEFAULT_MATCH, Match } from '@df3d/match';
import { TICK_RATE, World } from '@df3d/sim';
import { onField } from '@df3d/world';
import { expect, it } from 'vitest';
import { loadLand } from './land.ts';

/** A battlefield on which only one side has airfields. */
const land = await loadLand('guadalcanal');

it('puts guns and stores on dry land, clear of the strips, and ships on the sea', () => {
  const all = theatre(land, { guns: true, convoy: true });
  expect(all.filter((p) => p.kind === 'heavyGun').length).toBeGreaterThan(4);
  expect(all.filter((p) => p.kind === 'transport').length).toBe(6);
  for (const { kind, position: p } of all) {
    if (TARGETS[kind].on === 'sea') {
      expect(land.isWater(p.x, p.z), kind).toBe(true);
      continue;
    }
    expect(land.isWater(p.x, p.z), kind).toBe(false);
    for (const f of land.fields) {
      const { along, across } = onField(f, p.x, p.z);
      // A gun may stand at the very corner, but on no lane.
      const beside = Math.abs(along) > f.length / 2 || Math.abs(across) > 100;
      expect(beside, `${kind} on ${f.name}`).toBe(true);
    }
  }
});

it.each(['henderson', 'transports'] as const)(
  'nothing stands in something else: %s',
  (scenario) => {
    const m = new Match({ ...DEFAULT_MATCH, mode: 'assault', scenario }, land, 1);
    const all = m.world.things;
    for (const a of all)
      for (const b of all) {
        if (a.id >= b.id) continue;
        const away = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
        expect(away, `${a.kind} and ${b.kind}`).toBeGreaterThan(12);
      }
  },
);

it('lets the battle begin over the water, with the axis coming from the north-west', () => {
  const match = new Match(DEFAULT_MATCH, land, 1);
  const a = match.arena;
  expect(a.home.allies?.name).toBe('Henderson Field');
  expect(a.home.axis).toBeNull();
  expect(a).toMatchObject(THEATRES.guadalcanal.centre);
  expect(a.way.x).toBeLessThan(-0.5);
  expect(a.way.z).toBeLessThan(-0.5);
  match.begin();
  for (const { flight, side } of match.world.planes) {
    const { x, z } = flight.position;
    const ahead = (x - a.x) * a.way.x + (z - a.z) * a.way.z;
    expect(side === 'axis' ? ahead : -ahead).toBeGreaterThan(2500);
  }
});

it('sees a damaged bot without an airfield leave over the edge of the map, without a loss', () => {
  const world = new World({
    seed: 1,
    ground: land,
    entries: [
      {
        side: 'axis',
        type: 'bf109e4',
        pilot: 'bot',
        position: { x: -24_000, y: 2500, z: -14_000 },
        heading: 0,
        speed: 130,
        skill: 0.5,
      },
    ],
  });
  const p = world.planes[0]!;
  p.mind!.mode = 'home';
  while (world.time < 240 && p.status === 'flying') world.step();
  expect(p.status).toBe('gone');
  expect(p.lost).toBe(false);
  expect(world.tick).toBeGreaterThan(20 * TICK_RATE);
  const { x, z } = p.flight.position;
  expect(Math.max(-x / land.halfWidth, -z / land.halfDepth)).toBeGreaterThan(0.9);
});
