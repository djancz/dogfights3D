import { msg } from '@df3d/shared';
import { DOVER } from '@df3d/world';
import type { FlightPlan, Spot } from '../mission/types.ts';
import { placeOn } from '../theatres/common.ts';
import type { OwnVictory } from './own-victory.ts';

/** Places of the map, in metres from its middle: x to the east, z to the south. */
const town = (name: string): { x: number; z: number } => placeOn(DOVER, name);

export const DOVER_TOWN = town('Dover');
export const FOLKESTONE = town('Folkestone');
export const SWINGATE = town('Swingate');
export const CALAIS = town('Calais');
export const HAWKINGE = town('Hawkinge');
export const MARCK = town('Marck');
/** The nearest point of France. */
export const GRIS_NEZ = { x: 9_300, z: 17_800 };

/** So many metres east and south of a place, at a height over the sea. */
export const from = (
  p: { x: number; z: number },
  east: number,
  south: number,
  y: number,
): Spot => ({
  x: p.x + east,
  y,
  z: p.z + south,
});

export const CONTROL = msg('Control');
export const BLUE_TWO = msg('Blue Two');
export const BLUE_THREE = msg('Blue Three');
/** The wing of the player, in order. */
export const WING_CALLS: readonly string[] = [BLUE_TWO, BLUE_THREE, msg('Blue Four')];
export const RED_LEADER = msg('Red Leader');

/** Names on the maps of both summers. */
export const TOWNS = [
  { ...DOVER_TOWN, name: 'Dover' },
  { ...FOLKESTONE, name: 'Folkestone' },
  { ...CALAIS, name: 'Calais' },
  { ...HAWKINGE, name: 'Hawkinge' },
] as const;

/** Of the raid on the masts somebody has to be left for the player. */
export const RAIDER: OwnVictory = {
  text: msg('Shoot down at least one yourself'),
  late: 'straggler',
  from: CONTROL,
  call: msg('One more over the Strait, all alone. Blue Leader, he is yours.'),
};

export const STRAGGLER: FlightPlan = {
  group: RAIDER.late,
  side: 'axis',
  type: 'bf109e4',
  count: 1,
  skill: 0.3,
  at: from(SWINGATE, 9000, 9500, 2600),
  route: [from(SWINGATE, 0, 0, 2400)],
  waits: true,
};
