import { AIRCRAFT, AIRCRAFT_IDS, FIGHTER_IDS, type AircraftId } from '@df3d/aircraft';
import { describe, expect, it } from 'vitest';
import {
  airborne,
  bestTurn,
  checkReference,
  climbRate,
  fly,
  levelSpeed,
  rollRate,
} from './flight-tests.ts';

const DEG = Math.PI / 180;
describe.each(AIRCRAFT_IDS)('%s against historical flight tests', (id) => {
  it.each(
    AIRCRAFT[id].references.map((r) => [`${r.kind} at ${r.altitude.toFixed(0)} m`, r] as const),
  )('%s', (_, reference) => {
    const c = checkReference(id, reference);
    expect(Math.abs(c.error), `measured ${c.measured.toFixed(2)}`).toBeLessThanOrEqual(
      reference.within,
    );
  });
});

it.each(FIGHTER_IDS)('%s rolls well at 300 km/h', (id) => {
  expect(rollRate(id, 80) / DEG).toBeGreaterThan(50);
});

it.each(['spitfire1a', 'bf109e4', 'bf109g6'] as const)('%s rolls heavily at 640 km/h', (id) => {
  expect(rollRate(id, 179) / DEG).toBeLessThan(22);
});

describe('the fighters of 1944 differ as the tactical trials found', () => {
  const both = ['mustang3', 'bf109g6'] as const;

  it('the Mustang turns tighter and is faster at every height', () => {
    const [m, g] = both.map((id) => bestTurn(id, 3658));
    expect(m!.radius).toBeLessThan(g!.radius);
    for (const height of [0, 5000, 8000]) {
      const [a, b] = both.map((id) => levelSpeed(id, height));
      expect(a! - b!, `${height} m`).toBeGreaterThan(10);
    }
  });

  it('the Mustang keeps its ailerons at high speed', () => {
    const [m, g] = both.map((id) => rollRate(id, 160));
    expect(m! / g!).toBeGreaterThan(1.5);
  });

  it('the Messerschmitt climbs better at the power both could hold for long', () => {
    const [m, g] = both.map((id) => climbRate(id, 2000, 'climb'));
    expect(g!).toBeGreaterThan(m!);
  });

  it('neither engine stops in a push', () => {
    for (const id of both) expect(AIRCRAFT[id].engine.carburettor).toBe('injection');
  });
});

/** The least power (W) of the engine while the stick is pushed forward. */
function powerInPush(id: AircraftId): number {
  const t = airborne(id, 3000, 120);
  t.cmd.mode = 'direct';
  let least = Infinity;
  fly(t, 2, (time) => {
    t.cmd.pitch = time > 0.4 ? -0.14 : 0;
    if (time > 0.6) least = Math.min(least, t.state.power);
  });
  expect(t.state.load).toBeLessThan(0);
  return least;
}

describe('the two fighters of 1940 differ as their pilots described', () => {
  it('the Merlin cuts out in a push, the injected engine runs on', () => {
    expect(powerInPush('spitfire1a')).toBeLessThan(200_000);
    expect(powerInPush('bf109e4')).toBeGreaterThan(600_000);
  });
});

describe('the fighters over Guadalcanal differ as the trials of the captured Zero found', () => {
  const both = ['a6m2', 'f4f4'] as const;

  it('the Zero turns far tighter and climbs better', () => {
    const [z, w] = both.map((id) => bestTurn(id, 3000, 'radius'));
    expect(z!.radius / w!.radius).toBeLessThan(0.75);
    const [up, slow] = both.map((id) => climbRate(id, 3000, 'combat'));
    expect(up! / slow!).toBeGreaterThan(1.15);
  });

  it('both are about as fast near the sea', () => {
    const [z, w] = both.map((id) => levelSpeed(id, 0));
    expect(Math.abs(z! - w!)).toBeLessThan(4);
  });

  it('the Zero loses its ailerons at high speed, the Wildcat keeps more of them', () => {
    expect(rollRate('a6m2', 80)).toBeGreaterThanOrEqual(rollRate('f4f4', 80) * 0.95);
    expect(rollRate('a6m2', 150) / rollRate('f4f4', 150)).toBeLessThan(0.7);
  });

  it('a push stops the engine of the Zero and not that of the Wildcat', () => {
    expect(powerInPush('a6m2')).toBeLessThan(200_000);
    expect(powerInPush('f4f4')).toBeGreaterThan(600_000);
  });
});
