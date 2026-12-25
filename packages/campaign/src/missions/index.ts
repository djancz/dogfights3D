import type { Mission } from '../mission/types.ts';
import { SPRING_18_GERMAN } from './spring18-german.ts';
import { SPRING_18_RAF } from './spring18-raf.ts';
import { SUMMER_40 } from './summer40.ts';
import { SUMMER_44 } from './summer44.ts';

/** The missions of the career in the Royal Air Force, in the order in which they are flown. */
export const CAREER_MISSIONS: readonly Mission[] = [...SUMMER_40, ...SUMMER_44];

/** All missions. New ones come at the end, so that the numbers of the others stay. */
export const MISSIONS: readonly Mission[] = [
  ...CAREER_MISSIONS,
  ...SPRING_18_RAF,
  ...SPRING_18_GERMAN,
];

export const missionById = (id: string): Mission | undefined => MISSIONS.find((m) => m.id === id);
