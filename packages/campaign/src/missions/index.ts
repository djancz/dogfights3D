import { msg } from '@df3d/shared';
import type { Mission } from '../mission/types.ts';
import { AUTUMN_89, EXERCISES } from './autumn89.ts';
import { CACTUS_AUGUST } from './cactus-august.ts';
import { CACTUS_OCTOBER } from './cactus-october.ts';
import { NOVAYA_61 } from './novaya-1961.ts';
import { RABAUL_MISSIONS } from './rabaul.ts';
import { SPRING_18_GERMAN } from './spring18-german.ts';
import { SPRING_18_RAF } from './spring18-raf.ts';
import { SUMMER_40 } from './summer40.ts';
import { SUMMER_44 } from './summer44.ts';

/** The missions of the career in the Royal Air Force, in the order in which they are flown. */
export const CAREER_MISSIONS: readonly Mission[] = [...SUMMER_40, ...SUMMER_44];

/** The missions of the marines on Guadalcanal. */
export const CACTUS_MISSIONS: readonly Mission[] = [...CACTUS_AUGUST, ...CACTUS_OCTOBER];

/** The missions of the Japanese navy against the island and the ships around it. */
export { RABAUL_MISSIONS };

/** All missions. New ones come at the end, so that the numbers of the others stay. */
export const MISSIONS: readonly Mission[] = [
  ...CAREER_MISSIONS,
  ...SPRING_18_RAF,
  ...SPRING_18_GERMAN,
  ...AUTUMN_89,
  ...EXERCISES,
  ...CACTUS_MISSIONS,
  ...RABAUL_MISSIONS,
  ...NOVAYA_61,
];

/** Somebody in it carries nuclear bombs. */
export const isNuclearMission = ({ own, flights }: Mission): boolean =>
  own.special !== undefined || flights.some((f) => f.special !== undefined);

/** Missions that belong to no career, by what they have in common. */
export const SERIES: readonly { title: string; missions: readonly Mission[] }[] = [
  { title: msg('The Harz 1989, a war that never came'), missions: AUTUMN_89 },
  { title: msg('Exercises of our days'), missions: EXERCISES },
  { title: msg('Novaya Zemlya 1961, the largest bombs'), missions: NOVAYA_61 },
];

export const missionById = (id: string): Mission | undefined => MISSIONS.find((m) => m.id === id);
