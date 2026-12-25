import type { MapId, MapSpec } from '../map-spec.ts';
import { DOVER } from './dover.ts';
import { GUADALCANAL } from './guadalcanal.ts';

/** Every battlefield the game knows. */
export const MAPS: Readonly<Record<MapId, MapSpec>> = {
  dover: DOVER,
  guadalcanal: GUADALCANAL,
};
export const MAP_IDS = Object.keys(MAPS) as MapId[];
