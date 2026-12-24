import { bf109e4 } from './bf109e4.ts';
import { he111h3 } from './he111h3.ts';
import { spitfire1a } from './spitfire1a.ts';
import type { AircraftId, AircraftSpec } from './types.ts';

export * from './targets.ts';
export * from './types.ts';
export * from './units.ts';
export * from './weapons.ts';

export const AIRCRAFT: Record<AircraftId, AircraftSpec> = { spitfire1a, bf109e4, he111h3 };
export const AIRCRAFT_IDS = Object.keys(AIRCRAFT) as AircraftId[];
/** Aircraft a player can fly. */
export const FIGHTER_IDS = AIRCRAFT_IDS.filter((id) => AIRCRAFT[id].role === 'fighter');
