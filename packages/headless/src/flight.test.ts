import { AIRCRAFT, AIRCRAFT_IDS, eraOf, FIGHTER_IDS } from '@df3d/aircraft';
import { createRng, dot, fromHeading, length, quat, rotate, vec } from '@df3d/shared';
import {
  buildAirframe,
  createFlight,
  idleCommand,
  stepControls,
  stepFlight,
  type FlightState,
} from '@df3d/sim';
import { LEVEL_GROUND } from '@df3d/world';
import { describe, expect, it } from 'vitest';
import { airborne, fly, type TestAircraft } from './flight-tests.ts';

const DEG = Math.PI / 180;
const direction = (heading: number, pitch: number) =>
  rotate(vec(), fromHeading(quat(), heading * DEG, pitch * DEG), vec(0, 0, -1));

function offTarget(t: TestAircraft, aim: { x: number; y: number; z: number }): number {
  const nose = rotate(vec(), t.state.attitude, vec(0, 0, -1));
  return Math.acos(Math.min(1, dot(nose, aim))) / DEG;
}

describe.each(FIGHTER_IDS)('instructor in the %s', (id) => {
  // Speeds of the Second World War; older aircraft fly in proportion, and the first jets faster.
  const { engine } = AIRCRAFT[id];
  const early = engine.kind === 'jet' && engine.wet === undefined;
  const pace = eraOf(id).pace * (early ? 1.45 : 1);
  it.each([
    [80, 20, 0],
    [120, 90, 0],
    [120, 0, 30],
    [120, 0, -40],
    [120, 175, 5],
    [180, 20, 0],
    [180, 60, -20],
  ])('at %i m/s brings the nose %i° round and %i° up', (speed, heading, pitch) => {
    const t = airborne(id, 3500, speed * pace);
    // Nor has their power enough for a long climb as steep.
    const aim = direction(heading, pitch > 5 ? pitch * (early ? 0.6 : pace) : pitch);
    let worst = 0;
    let stall = 0;
    // Nothing turns round quickly at the speed of a jet, and without its afterburner it would lose that.
    const jet = AIRCRAFT[id].engine.kind === 'jet';
    const patience = jet ? 10 : 0;
    t.cmd.boost = jet;
    fly(t, 21 + patience, (time) => {
      t.cmd.aim = aim;
      stall = Math.max(stall, t.state.stall);
      if (time > 17 + patience) worst = Math.max(worst, offTarget(t, aim));
    });
    expect(stall).toBeLessThan(0.45);
    expect(worst).toBeLessThan(3);
  });

  it('holds a loop without stalling and keeps the load within limits', () => {
    const t = airborne(id, 2500, 150 * pace);
    let top = 0;
    let inverted = false;
    fly(t, 22, () => {
      const nose = rotate(vec(), t.state.attitude, vec(0, 0, -1));
      const up = rotate(vec(), t.state.attitude, vec(0, 1, 0));
      inverted ||= up.y < -0.9;
      t.cmd.aim = null;
      t.cmd.pitch = inverted && nose.y > -0.05 && up.y > 0 ? 0 : 0.8;
      top = Math.max(top, t.state.load);
    });
    expect(inverted).toBe(true);
    expect(top).toBeLessThan((AIRCRAFT[id].limits.flown ?? 6.8) + 0.8);
  });
});

it.each([1, 2, 6])('follows a circling aim that comes every %i steps', (every) => {
  const t = airborne('spitfire1a', 3500, 130);
  let step = 0;
  let worst = 0;
  fly(t, 12, (time) => {
    const aim = direction((0.24 / DEG / 120) * step, 3);
    if (step++ % every === 0) t.cmd.aim = aim;
    if (time > 7) worst = Math.max(worst, offTarget(t, aim));
  });
  expect(worst).toBeLessThan(1.4);
});

describe('flight model', () => {
  it('yaws towards the dead engine of a bomber', () => {
    const t = airborne('he111h3', 3000, 95);
    t.state.health.engines[1] = 0;
    t.cmd.mode = 'direct';
    fly(t, 1.5, () => undefined);
    // The right engine is dead: the left one turns the nose to the right.
    expect(-t.state.rate.y).toBeGreaterThan(0.005);
  });

  it('stalls and drops when a direct pilot pulls too hard', () => {
    const t = airborne('bf109e4', 3000, 62);
    t.cmd.mode = 'direct';
    let stalled = 0;
    fly(t, 6, () => {
      t.cmd.pitch = 1;
      stalled = Math.max(stalled, t.state.stall);
    });
    expect(stalled).toBeGreaterThan(0.8);
    expect(t.state.velocity.y).toBeLessThan(-10);
  });

  it('falls out of the sky without a wing', () => {
    const t = airborne('spitfire1a', 3000, 120);
    t.state.health.leftWing = 0;
    const ahead = vec(0, 0, -1);
    fly(t, 12, () => {
      t.cmd.aim = ahead;
    });
    expect(offTarget(t, ahead)).toBeGreaterThan(30);
    expect(t.state.position.y).toBeLessThan(2700);
  });

  it('repeats exactly and survives wild flying with finite numbers', () => {
    const run = (seed: number): FlightState[] =>
      AIRCRAFT_IDS.map((id) => {
        const rng = createRng(seed);
        const frame = buildAirframe(AIRCRAFT[id]);
        const s = createFlight(
          id,
          vec(0, seed % 2 ? 6000 : 60, 0),
          vec(rng.range(-60, 60), rng.range(-60, 60), -rng.range(20, 220)),
          fromHeading(quat(), rng.range(-3, 3), rng.range(-1.4, 1.4), rng.range(-3, 3)),
          200,
        );
        const cmd = idleCommand();
        for (let i = 0; i < 2400; i++) {
          if (i % 40 === 0) {
            cmd.mode = rng.next() < 0.5 ? 'direct' : 'assisted';
            cmd.aim = rng.next() < 0.5 ? direction(rng.range(0, 360), rng.range(-90, 90)) : null;
            cmd.pitch = rng.range(-1, 1);
            cmd.roll = rng.range(-1, 1);
            cmd.yaw = rng.range(-1, 1);
            cmd.throttle = rng.next();
            cmd.boost = rng.next() < 0.3;
            cmd.flaps = rng.next() < 0.3;
            cmd.gear = rng.next() < 0.2;
            cmd.brakes = rng.next() < 0.2;
          }
          stepControls(s, frame, cmd, 1 / 120);
          stepFlight(s, frame, 1 / 120, LEVEL_GROUND);
        }
        return s;
      });
    for (let seed = 1; seed <= 25; seed++) {
      const a = run(seed);
      if (seed < 4) expect(run(seed)).toEqual(a);
      for (const s of a) {
        expect(Number.isFinite(s.position.y + s.rate.x + s.attitude.w + s.heat)).toBe(true);
        expect(length(s.velocity)).toBeLessThan(420);
        // Nothing sinks into the ground, however it was flown into it.
        expect(s.position.y).toBeGreaterThan(-6);
      }
    }
  });
});
