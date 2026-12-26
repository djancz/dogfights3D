import { HARZ } from '@df3d/world';
import type { Spot } from '../mission/types.ts';
import { placeOn } from '../theatres/common.ts';

const spot = (name: string) => ({ ...placeOn(HARZ, name), name });

export const HELMSTEDT = spot('Helmstedt');
export const BROCKEN = spot('Brocken');
export const HILDESHEIM = spot('Hildesheim');
export const WAGGUM = spot('Braunschweig-Waggum');
export const COCHSTEDT = spot('Cochstedt');
export const ALLSTEDT = spot('Allstedt');
export const HALBERSTADT = spot('Halberstadt');

/** So many kilometres east and south of the middle of the map, at a height over the sea (m). */
export const km = (east: number, south: number, y: number): Spot => ({
  x: east * 1000,
  y,
  z: south * 1000,
});

export const MARKS = [HELMSTEDT, BROCKEN, HILDESHEIM, WAGGUM, COCHSTEDT, ALLSTEDT, HALBERSTADT];
/** What the map of the briefing shows unless a mission lies elsewhere. */
export const MAP = { x: 8000, z: -14_000, width: 138_000 };

export const EASTWARD = 1.9;
export const WESTWARD = -1.25;
