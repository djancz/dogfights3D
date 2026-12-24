import { msg } from '@df3d/shared';
import { DOVER, toWorld } from '@df3d/world';
import type { Spot } from '../mission/types.ts';

/** Places of the map, in metres from its middle: x to the east, z to the south. */
const town = (name: string): { x: number; z: number } => {
  const p = DOVER.places.find((q) => q.name === name) ?? DOVER.fields.find((q) => q.name === name)!;
  return toWorld(DOVER, p.latitude, p.longitude);
};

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
