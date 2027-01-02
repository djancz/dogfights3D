import { AIRCRAFT, FIGHTER_IDS, PLAYER_IDS } from '@df3d/aircraft';
import { createRng, vec } from '@df3d/shared';
import { idleCommand, World, type Entry } from '@df3d/sim';
import { LEVEL_GROUND } from '@df3d/world';
import { describe, expect, it } from 'vitest';
import { loadLand } from './land.ts';

const land = await loadLand('novaya');
const GIANTS = ['b52g', 'tu95m'] as const;

it('gives the heavy bombers of 1961 to players, and those of the world war to bots', () => {
  expect(PLAYER_IDS).toContain('b52g');
  expect(PLAYER_IDS).toContain('tu95m');
  expect(PLAYER_IDS).not.toContain('he111h3');
  expect(PLAYER_IDS).not.toContain('g4m1');
  expect(FIGHTER_IDS).not.toContain('b52g');
});

describe.concurrent.each(GIANTS)('the %s', (type) => {
  const flying = (entry: Partial<Entry>): World =>
    new World({
      seed: 1,
      ground: LEVEL_GROUND,
      entries: [
        {
          side: AIRCRAFT[type].side,
          type,
          pilot: 'player',
          position: vec(0, 7000, 0),
          heading: 0,
          speed: 190,
          ...entry,
        },
      ],
    });

  it('turns by ninety degrees without a hard load, and stays on its new course', () => {
    const world = flying({});
    const p = world.planes[0]!;
    world.command(p.id, { ...idleCommand(), throttle: 0.9, aim: vec(1, 0, 0) });
    let most = 0;
    let least = 2;
    while (world.time < 90) {
      world.step();
      if (world.time < 3) continue;
      most = Math.max(most, p.flight.load);
      least = Math.min(least, p.flight.load);
    }
    const { x, z } = p.flight.velocity;
    expect(Math.abs(Math.atan2(x, -z) - Math.PI / 2)).toBeLessThan(0.03);
    expect(most).toBeLessThan(2.4);
    expect(least).toBeGreaterThan(0.2);
    expect(Math.abs(p.flight.position.y - 7000)).toBeLessThan(900);
  });

  it('comes home to a runway from far away and stops on it', () => {
    const rng = createRng(3);
    const f = land.fields[0]!;
    const world = new World({
      seed: 3,
      ground: land,
      entries: [
        {
          // Rogachevo belongs to the others; here everybody may use it.
          side: 'axis',
          type,
          pilot: 'bot',
          position: vec(f.x + rng.range(-18_000, 18_000), 2600, f.z + rng.range(-18_000, 18_000)),
          heading: rng.range(-3, 3),
          speed: 170,
        },
      ],
    });
    const p = world.planes[0]!;
    p.mind!.mode = 'home';
    while (world.time < 1300 && p.status === 'flying') {
      world.step();
      if (world.tick % 120 === 0) world.drainEvents();
    }
    expect([p.status, p.lost]).toEqual(['down', false]);
  }, 60_000);
});
