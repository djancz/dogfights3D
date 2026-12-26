import type { Side } from '@df3d/aircraft';
import type { Placement } from '@df3d/sim';
import { HARZ, type Ground } from '@df3d/world';
import { airfield, battery, fieldGuns, placeOn, type Theatre } from './common.ts';

const place = (name: string): { x: number; z: number } => placeOn(HARZ, name);

/** Guns around the towns next to the border; the airfields have their own. */
function defences(ground: Ground): Placement[] {
  const around = (side: Side, name: string, east: number, south: number): Placement[] => {
    const { x, z } = place(name);
    return battery(side, x + east, z + south, ['mediumGun', 'mediumGun', 'lightGun']);
  };
  return [
    ...around('allies', 'Helmstedt', -2400, 1700),
    ...around('allies', 'Goslar', 2600, -2400),
    ...around('axis', 'Halberstadt', -2800, 1700),
    ...around('axis', 'Magdeburg', -5200, 2600),
    ...ground.fields.flatMap(fieldGuns),
  ];
}

export const BORDER: Theatre = {
  // Over the plain between Helmstedt and Halberstadt.
  centre: { x: 25_000, z: -22_000 },
  // North of the mountains, flying towards the Brocken.
  tour: { x: 9000, y: 2600, z: -14_000, heading: -2.55 },
  prey: { allies: 'field Cochstedt', axis: 'field Hildesheim' },
  things: (ground, o) => [
    ...ground.fields.flatMap((f) =>
      airfield(f, { hangars: [-420, -340, 340, 420], parked: 'parkedJet' }),
    ),
    ...(o.guns ? defences(ground) : []),
  ],
};
