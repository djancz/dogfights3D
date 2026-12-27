import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { quat, vec } from '@df3d/shared';
import { buildAirframe, createFlight, stepControls } from '@df3d/sim';
import { expect, it } from 'vitest';
import type { Keys } from './keys.ts';
import type { Mouse } from './mouse.ts';
import type { Pad } from './pad.ts';
import { PilotInput } from './pilot.ts';
import { Touch } from './touch.ts';

/** How far the dive brakes open in the air after a start from the deck, with the lever untouched. */
const opened = (type: AircraftId): number => {
  const none = { clear: () => undefined, take: () => undefined };
  const input = new PilotInput(
    ...[none as unknown as Keys, none as unknown as Mouse, {} as Pad, new Touch()],
  );
  const spec = AIRCRAFT[type];
  input.reset(true, spec.gear.fixed);
  const flight = createFlight(type, vec(0, 2000, 0), vec(0, 0, -90), quat(), 300);
  flight.gear = 1;
  flight.touch.clearance = 2000;
  const frame = buildAirframe(spec);
  for (let i = 0; i < 20 * 120; i++)
    stepControls(flight, frame, { ...input.command, brakes: i > 8 * 120 }, 1 / 120);
  return flight.airBrakes;
};

it('starts without a lever that would keep the dive brakes shut where the wheels are fixed', () => {
  expect(AIRCRAFT.d3a1.gear.fixed).toBe(true);
  expect(opened('d3a1')).toBe(1);
  // Whoever can pull the wheels up has to do it first.
  expect(opened('sbd3')).toBe(0);
});
