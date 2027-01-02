import type { TargetId } from '@df3d/aircraft';
import { vec } from '@df3d/shared';
import type { Placement } from '@df3d/sim';
import { NOVAYA, type Ground } from '@df3d/world';
import { airfield, battery, fieldGuns, placeOn, type Theatre } from './common.ts';

/** Middle of the test range on the plain behind the cape. */
export const GROUND_ZERO = placeOn(NOVAYA, 'Sukhoy Nos');

/**
 * What was put up to be blown away: buildings, vehicles and stores, along two lines from the middle.
 * They belong to the side of the others, so that whoever drops something on them gets his points.
 */
function range(): Placement[] {
  const at = (kind: TargetId, away: number, turn: number, i: number): Placement => ({
    kind,
    side: 'allies',
    group: 'range',
    position: vec(GROUND_ZERO.x + Math.sin(turn) * away, 0, GROUND_ZERO.z - Math.cos(turn) * away),
    heading: turn + i,
  });
  const kinds = ['hangar', 'fuelStore', 'truck', 'supplies', 'hangar', 'tent'] as const;
  return [150, 420, 800, 1500, 2600, 4200, 6500].flatMap((away, ring) =>
    [0.6, 2.7, 4.7].map((turn, i) => at(kinds[(ring + i * 2) % kinds.length]!, away, turn, i)),
  );
}

export const RANGE: Theatre = {
  // Over the northern island, on the way from the airfield to the range.
  centre: { x: 2000, z: -70_000 },
  // South of the range, flying towards it along the coast.
  tour: { x: GROUND_ZERO.x - 6000, y: 6000, z: GROUND_ZERO.z + 60_000, heading: 0.1 },
  prey: { allies: 'field Rogachevo', axis: 'range' },
  // Ships of the fleet on both sides of the islands looked for whoever came down.
  havens: {
    allies: [{ x: -100_000, z: -120_000, within: 60_000 }],
    axis: [
      { ...placeOn(NOVAYA, 'Rogachevo'), within: 90_000 },
      { ...placeOn(NOVAYA, 'Severny'), within: 60_000 },
    ],
  },
  things: (ground: Ground, o) => [
    ...ground.fields.flatMap((f) => airfield(f, { hangars: [-420, -340, 340, 420] })),
    ...range(),
    ...(o.guns
      ? [
          ...ground.fields.flatMap(fieldGuns),
          ...ground.fields.flatMap((f) =>
            battery('axis', f.x - 1700, f.z - 900, [
              'heavyGun',
              'heavyGun',
              'heavyGun',
              'heavyGun',
            ]),
          ),
        ]
      : []),
  ],
};
