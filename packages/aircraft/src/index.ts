import { a6m2 } from './a6m2.ts';
import { bf109e4 } from './bf109e4.ts';
import { bf109g6 } from './bf109g6.ts';
import { f4f4 } from './f4f4.ts';
import { he111h3 } from './he111h3.ts';
import { mustang3 } from './mustang3.ts';
import { spitfire1a } from './spitfire1a.ts';
import type { AircraftId, AircraftSpec, Side, Year } from './types.ts';

export * from './targets.ts';
export * from './types.ts';
export * from './units.ts';
export * from './weapons.ts';

export const AIRCRAFT: Record<AircraftId, AircraftSpec> = {
  spitfire1a,
  bf109e4,
  he111h3,
  mustang3,
  bf109g6,
  f4f4,
  a6m2,
};
export const AIRCRAFT_IDS = Object.keys(AIRCRAFT) as AircraftId[];
/** Aircraft a player can fly. */
export const FIGHTER_IDS = AIRCRAFT_IDS.filter((id) => AIRCRAFT[id].role === 'fighter');
/** The fighter one side flew in a year. */
export const fighterOf = (side: Side, year: Year): AircraftId =>
  FIGHTER_IDS.find((id) => AIRCRAFT[id].side === side && AIRCRAFT[id].year === year)!;
