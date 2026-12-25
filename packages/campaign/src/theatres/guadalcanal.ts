import type { TargetId } from '@df3d/aircraft';
import { vec } from '@df3d/shared';
import type { Placement } from '@df3d/sim';
import { fromField, GUADALCANAL, type Field, type Ground } from '@df3d/world';
import { battery, fieldGuns, PENS, placeOn, type Theatre } from './common.ts';

const place = (name: string): { x: number; z: number } => placeOn(GUADALCANAL, name);

/** Aircraft in the open, drums under the palms and lorries: there was hardly anything else. */
function dispersal(f: Field): Placement[] {
  const edge = f.width / 2;
  const at = (kind: TargetId, along: number, across: number, turn: number): Placement => {
    const p = fromField(f, along, across);
    return {
      kind,
      side: f.side,
      group: `field ${f.name}`,
      position: vec(p.x, 0, p.z),
      heading: f.heading + turn,
    };
  };
  return [
    at('fuelStore', 60, edge + 60, Math.PI / 2),
    at('fuelStore', -330, edge + 85, 0.3),
    at('truck', -20, edge + 18, 0.4),
    at('truck', -260, edge + 24, 2.1),
    at('truck', 310, -edge - 16, 1.2),
    ...PENS.map((a) => at('parkedPlane', a, -edge - 26, Math.PI / 2)),
  ];
}

/** Guns of the defence battalion around the strips and on the beach. */
function defences(ground: Ground): Placement[] {
  const lunga = place('Lunga Point');
  const field = place('Henderson Field');
  const heavy = ['heavyGun', 'heavyGun', 'heavyGun', 'heavyGun'] as const;
  const [bombers, fighters] = ground.fields;
  const south = fromField(fighters!, -480, 230);
  return [
    ...battery('allies', field.x - 1000, field.z + 900, heavy),
    ...battery('allies', field.x + 100, field.z - 1000, heavy),
    ...battery('allies', lunga.x + 300, lunga.z + 700, ['mediumGun', 'mediumGun', 'lightGun']),
    ...fieldGuns(bombers!),
    // The other end of this strip lies by a lagoon.
    ...battery('allies', south.x, south.z, ['mediumGun', 'lightGun'], `guns ${fighters!.name}`),
  ];
}

export const LUNGA: Theatre = {
  // Over the water north of the airfields.
  centre: { x: 1500, z: 3500 },
  // Over Ironbottom Sound, flying towards the airfields and the mountains behind them.
  tour: { x: -3500, y: 900, z: 1500, heading: 2.5 },
  things: (ground, o) => [...ground.fields.flatMap(dispersal), ...(o.guns ? defences(ground) : [])],
};
