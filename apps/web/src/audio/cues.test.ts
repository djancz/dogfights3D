import { createFlight, newPlane } from '@df3d/sim';
import { quat, vec } from '@df3d/shared';
import type { AircraftId } from '@df3d/aircraft';
import { expect, it } from 'vitest';
import { cuesFor } from './cues.ts';

const plane = (type: AircraftId) =>
  newPlane(
    1,
    { side: 'allies', type, pilot: 'player' },
    createFlight(type, vec(0, 3000, 0), vec(0, 0, -200), quat(), 1000),
  );

it('lets a heat seeker growl while it makes sure, and warns of radars', () => {
  const p = plane('f16a');
  expect(cuesFor(p)).toEqual({ growl: 0, warning: 'none' });
  Object.assign(p.sensors!, { target: 2, lock: 0.5, painted: true });
  expect(cuesFor(p)).toEqual({ growl: 0.5, warning: 'painted' });
  p.sensors!.chased = true;
  // A radar missile has no voice.
  p.sensors!.chosen = 1;
  expect(cuesFor(p)).toEqual({ growl: 0, warning: 'chased' });
});

it('is silent in an aircraft without instruments of that kind', () => {
  expect(cuesFor(plane('spitfire1a'))).toEqual({ growl: 0, warning: 'none' });
});
