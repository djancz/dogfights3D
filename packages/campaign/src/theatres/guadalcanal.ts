import type { TargetId } from '@df3d/aircraft';
import { vec } from '@df3d/shared';
import type { Placement } from '@df3d/sim';
import { fromField, GUADALCANAL, type Field, type Ground } from '@df3d/world';
import { battery, fieldGuns, PENS, placeOn, sailing, type Course, type Theatre } from './common.ts';

const place = (name: string): { x: number; z: number } => placeOn(GUADALCANAL, name);
export const HENDERSON = place('Henderson Field');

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

/** Troops and their stores on the way to the beach at Tassafaronga. */
export const TRANSPORTS: Course = { x: -6200, z: -3400, heading: -2.13, speed: 5.6 };

/** Two columns of transports, and destroyers on three sides of them. */
export function transports(ships = 6): Placement[] {
  const rows = Math.ceil(ships / 2);
  const last = rows * 720;
  return [
    ...Array.from({ length: ships }, (_, i) =>
      sailing(TRANSPORTS, 'axis', 'convoy', 'transport', i % 2 ? 330 : -330, (i >> 1) * 720),
    ),
    ...(
      [
        [0, -950],
        [-1150, last * 0.35],
        [1150, last * 0.35],
      ] as const
    ).map(([across, back]) =>
      sailing(TRANSPORTS, 'axis', 'escort', 'fleetDestroyer', across, back),
    ),
  ];
}

/** Metres along Henderson Field and to its right: tents of the crews, and crates under palms. */
const CAMP: readonly (readonly [TargetId, number, number, number])[] = [
  ['tent', -470, 262, 0.2],
  ['tent', -418, 270, 0.35],
  ['tent', -480, 312, 0.1],
  ['tent', -425, 322, 0.25],
  ['tent', -120, 172, 1.4],
  ['tent', -66, 178, 1.6],
  ['supplies', -300, 178, 0.1],
  ['supplies', 170, 170, 1.5],
  ['supplies', 330, 182, 0.4],
  ['supplies', -520, -172, 0.9],
];

/** Something at Henderson Field: metres along the strip and to its right, turned from it. */
export function atHenderson(
  ground: Ground,
  kind: TargetId,
  group: string,
  along: number,
  across: number,
  turn: number,
): Placement {
  const f = ground.fields[0]!;
  const p = fromField(f, along, across);
  return { kind, side: f.side, group, position: vec(p.x, 0, p.z), heading: f.heading + turn };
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
  // The Japanese came for the airfield, the Americans for whoever brought men and food.
  prey: { axis: 'field Henderson Field', allies: 'convoy' },
  // Boats from Lunga and Tulagi, and islanders who hid airmen; the west was held by the Japanese.
  havens: {
    allies: [
      { ...HENDERSON, within: 17_000 },
      { ...place('Tulagi'), within: 13_000 },
      { ...place('Savo'), within: 6000 },
    ],
    axis: [
      { ...place('Tassafaronga'), within: 8500 },
      { ...place('Cape Esperance'), within: 13_000 },
    ],
  },
  things: (ground, o) => [
    ...(o.convoy ? transports() : []),
    ...ground.fields.flatMap(dispersal),
    ...CAMP.map(([kind, along, across, turn]) =>
      atHenderson(ground, kind, 'field Henderson Field', along, across, turn),
    ),
    ...(o.guns ? defences(ground) : []),
  ],
};
