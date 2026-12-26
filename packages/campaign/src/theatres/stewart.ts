import type { Side, TargetId } from '@df3d/aircraft';
import type { Placement } from '@df3d/sim';
import { sailing, type Course, type Theatre } from './common.ts';

/** Both fleets steam into the trade wind from the south-east, or nothing would leave their decks. */
const COURSE = { heading: 2.1, speed: 15.4 };
/** Where the middle between them is when a battle begins. */
const MIDDLE = { x: -7800, z: -1600 };
/** Way from the American carrier to the Japanese one, seen from above, and half of the metres between. */
const WAY = { x: -0.34, z: -0.94 };
const HALF = 8200;

/** Where the carrier of a side begins, and where it steams. */
export const FLEET: Readonly<Record<Side, Course>> = {
  allies: { x: MIDDLE.x - WAY.x * HALF, z: MIDDLE.z - WAY.z * HALF, ...COURSE },
  axis: { x: MIDDLE.x + WAY.x * HALF, z: MIDDLE.z + WAY.z * HALF, ...COURSE },
};

/** The carrier of each side. */
export const CARRIER: Readonly<Record<Side, TargetId>> = {
  allies: 'enterprise',
  axis: 'shokaku',
};

/** How well all these guns shoot: more would leave nothing of a torpedo plane. */
const CREWS = 0.25;

/** Ships around the carrier: metres to its right and behind it. */
const SCREEN: Readonly<Record<Side, readonly (readonly [TargetId, number, number])[]>> = {
  allies: [
    ['lightCruiser', 1500, 700],
    ['usDestroyer', -1500, -1100],
    ['usDestroyer', 1100, -1900],
    ['usDestroyer', -1500, 1500],
  ],
  axis: [
    ['battleship', -1600, 900],
    ['fleetDestroyer', 1500, -1100],
    ['fleetDestroyer', -1100, -1900],
    ['fleetDestroyer', 1500, 1500],
  ],
};

/** Groups of things: the carrier, which is what the others come for, and the ships that guard it. */
export const carrierGroup = (side: Side): string => `carrier ${side}`;

/** A carrier with the ships that guard it. */
export function fleet(side: Side, guns = true): Placement[] {
  const course = FLEET[side];
  const ships: Placement[] = [
    { ...sailing(course, side, carrierGroup(side), CARRIER[side], 0, 0), skill: CREWS },
    ...SCREEN[side].map(([kind, across, back]) => ({
      ...sailing(course, side, 'escort', kind, across, back),
      skill: CREWS,
    })),
  ];
  return guns ? ships : ships.map((s) => ({ ...s, silent: true }));
}

export const CARRIERS: Theatre = {
  centre: MIDDLE,
  // Astern of the American carrier, flying towards it.
  tour: { x: FLEET.allies.x - 5200, y: 900, z: FLEET.allies.z + 2600, heading: 1.25 },
  prey: { axis: carrierGroup('allies'), allies: carrierGroup('axis') },
  things: (_, { guns }) => [...fleet('allies', guns), ...fleet('axis', guns)],
};
