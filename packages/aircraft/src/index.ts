import { bf109e4 } from './bf109e4.ts';
import { spitfire1a } from './spitfire1a.ts';
import type { AircraftId, AircraftSpec } from './types.ts';

export * from './types.ts';
export * from './units.ts';
export * from './weapons.ts';

export const AIRCRAFT: Record<AircraftId, AircraftSpec> = { spitfire1a, bf109e4 };
export const AIRCRAFT_IDS = Object.keys(AIRCRAFT) as AircraftId[];
