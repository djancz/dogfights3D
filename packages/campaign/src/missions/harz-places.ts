import type { AircraftId, Side } from '@df3d/aircraft';
import { msg } from '@df3d/shared';
import { HARZ } from '@df3d/world';
import type { FlightPlan, Spot } from '../mission/types.ts';
import { placeOn } from '../theatres/common.ts';
import type { OwnVictory } from './own-victory.ts';
import { CONTROL } from './places.ts';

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

/** Nobody but the player wins a mission for him: one more comes when the others were faster. */
const alone = (call: string): OwnVictory => ({
  text: msg('Shoot down at least one yourself'),
  late: 'loner',
  from: CONTROL,
  call,
});
export const FROM_EAST = alone(msg('One more from the east. He is yours.'));
export const FROM_WEST = alone(msg('One more from the west. He is yours.'));

/** The one who comes then. */
export const loner = (side: Side, type: AircraftId): FlightPlan => ({
  group: 'loner',
  side,
  type,
  count: 1,
  skill: 0.12,
  at: side === 'axis' ? km(56, -12, 4200) : km(-34, -36, 4200),
  route:
    side === 'axis'
      ? [km(14, -30, 4000), km(-6, -30, 4000)]
      : [km(20, -22, 4000), km(40, -8, 4000)],
  waits: true,
});

export const EASTWARD = 1.9;
export const WESTWARD = -1.25;
