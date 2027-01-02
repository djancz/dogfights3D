import { AIRCRAFT, AIRCRAFT_IDS, eraOf, FIGHTER_IDS, type AircraftId } from '@df3d/aircraft';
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

it.each(FIGHTER_IDS)('%s rolls well at its usual speed', (id) => {
  const { pace } = eraOf(id);
  expect(rollRate(id, 80 * pace) / DEG).toBeGreaterThan(50 * pace);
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

  const modern = FIGHTER_IDS.filter((id) => eraOf(id).pace === 1);

  it('the Focke-Wulf rolls faster than all others', () => {
    for (const speed of [100, 130]) {
      const best = rollRate('fw190a8', speed);
      for (const id of modern)
        if (id !== 'fw190a8')
          expect(best, `${id} at ${speed}`).toBeGreaterThan(rollRate(id, speed));
    }
  });

  it('nobody is as fast as the Me 262, and everybody turns tighter', () => {
    const fastest = levelSpeed('me262', 6000);
    const { radius } = bestTurn('me262', 3000);
    for (const id of modern)
      if (id !== 'me262') {
        expect(fastest - levelSpeed(id, 6000), id).toBeGreaterThan(30);
        expect(radius, id).toBeGreaterThan(bestTurn(id, 3000).radius);
      }
  });

  it('neither engine stops in a push', () => {
    for (const id of both) expect(AIRCRAFT[id].engine).toMatchObject({ carburettor: 'injection' });
  });
});

describe('the fighters of 1918 differ as their pilots described', () => {
  const types = ['camel', 'dr1', 'se5a', 'albatros5a'] as const;

  it('the rotaries turn tighter, the S.E.5a is the fastest', () => {
    const [camel, dr1, se5a, albatros] = types.map((id) => bestTurn(id, 1000));
    for (const rotary of [camel!, dr1!])
      for (const inline of [se5a!, albatros!]) {
        expect(rotary.radius).toBeLessThan(inline.radius);
        expect(rotary.time).toBeLessThan(inline.time);
      }
    const speeds = types.map((id) => levelSpeed(id, 3000));
    expect(Math.max(...speeds)).toBe(speeds[2]);
    expect(Math.min(...speeds)).toBe(speeds[1]);
  });

  it('the SPAD is faster low down, the Fokker D.VII leaves the Albatros behind in everything', () => {
    for (const id of types)
      expect(levelSpeed('spad13', 1000)).toBeGreaterThan(levelSpeed(id, 1000));
    expect(bestTurn('fokker7', 1500).radius).toBeLessThan(
      bestTurn('albatros5a', 1500).radius * 0.9,
    );
    expect(levelSpeed('fokker7', 1500)).toBeGreaterThan(levelSpeed('albatros5a', 1500));
    for (const height of [500, 2500, 3500])
      expect(climbRate('fokker7', height, 'combat')).toBeGreaterThan(
        climbRate('albatros5a', height, 'combat'),
      );
  });

  it('a wooden propeller holds the engine back in a climb', () => {
    const rpm = (speed: number): number => {
      const t = airborne('camel', 1000, speed);
      fly(t, 2, () => {
        t.cmd.aim = { x: 0, y: 0, z: -1 };
      });
      return t.state.rpm;
    };
    expect(rpm(28)).toBeLessThan(0.96 * rpm(50));
  });

  it('the turning engine of the Camel lifts or drops its nose in a turn', () => {
    // Rudder alone: the nose goes up on one side and down on the other.
    const pitching = (yaw: 1 | -1): number => {
      const t = airborne('camel', 2000, 45);
      t.cmd.mode = 'direct';
      fly(t, 0.5, () => {
        t.cmd.yaw = yaw;
      });
      return t.state.rate.x;
    };
    expect(pitching(-1) - pitching(1)).toBeGreaterThan(0.05);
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

describe('the fighters of 1940 differ as their pilots described', () => {
  it('the Hurricane is slower than both others and turns inside the Messerschmitt', () => {
    const speed = (id: AircraftId): number => levelSpeed(id, 5000);
    expect(speed('spitfire1a') - speed('hurricane1')).toBeGreaterThan(8);
    expect(speed('bf109e4') - speed('hurricane1')).toBeGreaterThan(8);
    const radius = (id: AircraftId): number => bestTurn(id, 3000).radius;
    expect(radius('hurricane1')).toBeLessThan(radius('bf109e4') * 0.9);
  });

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
