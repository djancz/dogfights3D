import { AIRCRAFT, type Year } from '@df3d/aircraft';
import type { Placement } from '@df3d/sim';
import type { Ground, MapId } from '@df3d/world';
import type { Mission } from '../mission/types.ts';
import type { Theatre, TheatreOptions } from './common.ts';
import { STRAIT } from './dover.ts';
import { LUNGA } from './guadalcanal.ts';
import { BORDER } from './harz.ts';
import { RANGE } from './novaya.ts';
import { FRONT } from './somme.ts';
import { CARRIERS } from './stewart.ts';
import { ALLEY } from './yalu.ts';

export * from './common.ts';
export * from './dover.ts';
export * from './somme.ts';
export * from './guadalcanal.ts';
export * from './stewart.ts';

export const THEATRES: Readonly<Record<MapId, Theatre>> = {
  dover: STRAIT,
  guadalcanal: LUNGA,
  somme: FRONT,
  harz: BORDER,
  stewart: CARRIERS,
  yalu: ALLEY,
  novaya: RANGE,
};

/** Where the battles of a year were fought, the usual place first. */
const MAPS_OF: Readonly<Record<Year, readonly [MapId, ...MapId[]]>> = {
  1918: ['somme'],
  1940: ['dover'],
  1942: ['guadalcanal', 'stewart'],
  1944: ['dover'],
  1952: ['yalu'],
  1961: ['novaya'],
  1989: ['harz'],
  2020: ['harz'],
};
export const mapsOf = (year: Year): readonly MapId[] => MAPS_OF[year];
export const mapOf = (year: Year): MapId => MAPS_OF[year][0];
/** Both sides fly from ships there, whose decks are the only strips. */
export const atSea = (map: MapId): boolean => map === 'stewart';
export const landOfMission = (m: Mission): MapId => m.land ?? mapOf(AIRCRAFT[m.own.type].year);

/** Everything that is always there on the map of a battle. */
export const theatre = (ground: Ground, o: TheatreOptions): Placement[] =>
  THEATRES[ground.map ?? 'dover'].things(ground, o);
