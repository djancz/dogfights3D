import { AIRCRAFT, FIGHTER_IDS } from '@df3d/aircraft';
import { createRng, normalize, quat, vec } from '@df3d/shared';
import { buildAirframe, createFlight, idleCommand, stepControls, stepFlight } from '@df3d/sim';
import { expect, it } from 'vitest';

/** The Me 262 had no computer between its pilot and its rudders. */
const JETS = FIGHTER_IDS.filter((id) => {
  const { engine } = AIRCRAFT[id];
  return engine.kind === 'jet' && engine.wet !== undefined;
});
const STEP = 1 / 120;

/** Longest time (s) the wings are stalled while the pilot throws the aim about. */
function thrown(id: (typeof JETS)[number], speed: number, landing: boolean, seed: number): number {
  const spec = AIRCRAFT[id];
  const frame = buildAirframe(spec);
  const rng = createRng(seed);
  const s = createFlight(id, vec(0, 3000, 0), vec(0, 0, -speed), quat(), spec.mass.fuel);
  if (landing) s.gear = 1;
  if (landing && speed < 160) s.flaps = 1;
  const cmd = { ...idleCommand(), gear: landing, throttle: 1, effort: 1 };
  let stalled = 0;
  for (let i = 0; i < 24 / STEP; i++) {
    if (i % 180 === 0)
      cmd.aim = normalize(vec(), vec(rng.range(-1, 1), rng.range(-0.5, 0.6), rng.range(-1, 1)));
    s.position.y = Math.max(s.position.y, 500);
    stepControls(s, frame, cmd, STEP);
    stepFlight(s, frame, STEP);
    if (s.stall > 0.35) stalled += STEP;
  }
  return stalled;
}

it.each(JETS)('the computer keeps the %s in hand whatever its pilot does', (id) => {
  for (const landing of [false, true])
    for (const speed of [110, 150, 250])
      for (const seed of [1, 2, 3])
        expect([landing, speed, seed, thrown(id, speed, landing, seed) < 2]).toEqual([
          ...[landing, speed, seed],
          true,
        ]);
});
