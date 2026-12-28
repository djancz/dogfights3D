import type { Side } from '@df3d/aircraft';
import type { Placement } from '@df3d/sim';
import { YALU, type Ground } from '@df3d/world';
import { airfield, battery, fieldGuns, placeOn, type Theatre } from './common.ts';

const place = (name: string): { x: number; z: number } => placeOn(YALU, name);

/** Heavy guns stood around the bridges and the dam, on both banks of the river. */
function defences(ground: Ground): Placement[] {
  const around = (name: string, east: number, south: number): Placement[] => {
    const { x, z } = place(name);
    const side: Side = 'axis';
    return battery(side, x + east, z + south, ['heavyGun', 'heavyGun', 'heavyGun', 'lightGun']);
  };
  return [
    ...around('Antung', -1800, 900),
    ...around('Sinuiju', 1900, 1500),
    ...around('Supung', -900, 1400),
    ...ground.fields.flatMap(fieldGuns),
  ];
}

export const ALLEY: Theatre = {
  // South of the river, where the Sabres waited for the MiGs.
  centre: { x: -9000, z: 9000 },
  // Over the coast, flying up the mouth of the river towards the bridges.
  tour: { x: -46_000, y: 2600, z: 12_000, heading: 0.35 },
  // Nobody bombs anything here; the airfields beyond the river were forbidden ground.
  prey: { allies: 'field Dadonggou', axis: 'field Dadonggou' },
  // Boats and helicopters looked for pilots who came down in the Yellow Sea.
  havens: {
    allies: [{ x: -12_000, z: 58_000, within: 42_000 }],
    axis: [
      { ...place('Langtou'), within: 60_000 },
      { ...place('Sinanju'), within: 45_000 },
    ],
  },
  things: (ground, o) => [
    ...ground.fields.flatMap((f) => airfield(f, { hangars: [-380, 360] })),
    ...(o.guns ? defences(ground) : []),
  ],
};
