import { AIRCRAFT, type Year } from '@df3d/aircraft';
import type { Placement } from '@df3d/sim';
import type { Ground, MapId } from '@df3d/world';
import type { Mission } from '../mission/types.ts';
import type { Theatre, TheatreOptions } from './common.ts';
import { STRAIT } from './dover.ts';
import { LUNGA } from './guadalcanal.ts';
import { BORDER } from './harz.ts';
import { FRONT } from './somme.ts';

export * from './common.ts';
export * from './dover.ts';
export * from './somme.ts';
export * from './guadalcanal.ts';

export const THEATRES: Readonly<Record<MapId, Theatre>> = {
  dover: STRAIT,
  guadalcanal: LUNGA,
  somme: FRONT,
  harz: BORDER,
};

/** Where the battles of a year were fought. */
const MAP_OF: Readonly<Record<Year, MapId>> = {
  1918: 'somme',
  1940: 'dover',
  1942: 'guadalcanal',
  1944: 'dover',
  1989: 'harz',
  2020: 'harz',
};
export const mapOf = (year: Year): MapId => MAP_OF[year];
export const landOfMission = (m: Mission): MapId => mapOf(AIRCRAFT[m.own.type].year);

/** Everything that is always there on the map of a battle. */
export const theatre = (ground: Ground, o: TheatreOptions): Placement[] =>
  THEATRES[ground.map ?? 'dover'].things(ground, o);
