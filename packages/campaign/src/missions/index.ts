import type { Mission } from '../mission/types.ts';
import { SUMMER_40 } from './summer40.ts';
import { SUMMER_44 } from './summer44.ts';

/** The ten missions in the order in which they are flown. */
export const MISSIONS: readonly Mission[] = [...SUMMER_40, ...SUMMER_44];

export const missionById = (id: string): Mission | undefined => MISSIONS.find((m) => m.id === id);
