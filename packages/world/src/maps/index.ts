import type { MapId, MapSpec } from '../map-spec.ts';
import { DOVER } from './dover.ts';
import { GUADALCANAL } from './guadalcanal.ts';
import { HARZ } from './harz.ts';
import { SOMME } from './somme.ts';

/** Every battlefield the game knows. */
export const MAPS: Readonly<Record<MapId, MapSpec>> = {
  dover: DOVER,
  guadalcanal: GUADALCANAL,
  somme: SOMME,
  harz: HARZ,
};
export const MAP_IDS = Object.keys(MAPS) as MapId[];
