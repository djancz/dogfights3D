import type { AircraftId } from '@df3d/aircraft';
import { quat, vec } from '@df3d/shared';
import { createFlight, newPlane, type Plane } from '@df3d/sim';
import { expect, it } from 'vitest';
import { jetWarnings } from '../hud/jet.ts';
import { quiet } from './mission-view.ts';
import type { Session } from './session.ts';

const plane = (type: AircraftId, team: number, z: number): Plane => {
  const flight = createFlight(type, vec(0, 3000, z), vec(0, 0, -150), quat(), 1000);
  flight.touch.clearance = 2900;
  return newPlane(team, { side: 'allies', team, type, pilot: 'player' }, flight);
};
const session = (...planes: Plane[]): Session =>
  ({ views: () => planes.map((p) => ({ plane: p })), things: [] }) as unknown as Session;

it.each([
  ['camel', 2900, 3500],
  ['spitfire1a', 6900, 7100],
  ['f16a', 18_000, 18_500],
] as const)('time may run faster in a %s until somebody is near', (type, near, far) => {
  const own = plane(type, 1, 0);
  expect(quiet(session(own), own)).toBe(true);
  expect(quiet(session(own, plane(type, 2, near)), own)).toBe(false);
  expect(quiet(session(own, plane(type, 2, far)), own)).toBe(true);
});

it('does not run faster while a radar follows the pilot or a missile is on its way', () => {
  for (const warning of ['painted', 'chased'] as const) {
    const own = plane('f16a', 1, 0);
    own.sensors![warning] = true;
    expect(quiet(session(own), own)).toBe(false);
    expect(jetWarnings(own)).toHaveLength(1);
    // Nobody warns a pilot who falls.
    own.status = 'falling';
    expect(jetWarnings(own)).toEqual([]);
  }
});
