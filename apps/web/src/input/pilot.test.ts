import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { quat, vec } from '@df3d/shared';
import { buildAirframe, createFlight, stepControls } from '@df3d/sim';
import { expect, it, vi } from 'vitest';
import { AimFrame } from '../game/aim-frame.ts';
import { DEFAULT_SETTINGS } from '../game/settings.ts';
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

it('keeps its hands off after the controls were given away, however the mouse was moved before', () => {
  vi.stubGlobal('navigator', {});
  let dx = 0;
  const mouse = { locked: true, take: () => ({ dx, dy: 0, wheel: 0 }) };
  const keys = { takePressed: () => [], isHeld: () => false, axis: () => 0 };
  const input = new PilotInput(
    ...[keys as unknown as Keys, mouse as unknown as Mouse, { read: () => null } as unknown as Pad],
    new Touch(),
  );
  /** Whether anybody steers while the mouse moves so many pixels in every picture. */
  const steers = (pixels: number, pictures: number): boolean => {
    dx = pixels;
    let steered = false;
    for (let i = 0; i < pictures; i++) {
      input.update(1 / 60, new AimFrame(), DEFAULT_SETTINGS);
      steered ||= input.steered;
    }
    return steered;
  };
  expect(steers(40, 10)).toBe(true);
  input.letGo();
  expect(input.steered).toBe(false);
  // The hand comes to rest, and then lies still.
  expect(steers(40, 10)).toBe(false);
  expect(steers(0, 120)).toBe(false);
  expect(steers(40, 3)).toBe(true);
});
