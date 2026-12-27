import { msg } from '@df3d/shared';
import { CACTUS_MISSIONS, CAREER_MISSIONS } from '../missions/index.ts';
import { RABAUL_MISSIONS } from '../missions/rabaul.ts';
import { SPRING_18_GERMAN } from '../missions/spring18-german.ts';
import { SPRING_18_RAF } from '../missions/spring18-raf.ts';
import type { Sortie } from './career.ts';

type Log = readonly Sortie[];

export interface Award {
  id:
    | 'despatches'
    | 'dfc'
    | 'dfc-bar'
    | 'dso'
    | 'star-1939'
    | 'star-france'
    | 'mc'
    | 'mc-bar'
    | 'dso-18'
    | 'war-medal'
    | 'iron-cross-2'
    | 'iron-cross-1'
    | 'hohenzollern'
    | 'merite'
    | 'navy-cross'
    | 'dfc-us'
    | 'dfc-us-star'
    | 'air-medal'
    | 'pacific'
    | 'golden-kite'
    | 'sword'
    | 'kanjo';
  name: string;
  /** What it is given for. */
  reason: string;
  earned(log: Log): boolean;
}

const victories = (log: Log): number => log.reduce((n, s) => n + s.victories, 0);
/** The campaign stars came after the war, so here they come at the end. */
const over = (log: Log): boolean => log.length === CAREER_MISSIONS.length;
const unhurt = (log: Log): number => log.filter((s) => s.gone.length === 0).length;
const complete = (log: Log): number => log.filter((s) => s.full).length;

/** In the order in which their ribbons are worn. */
export const CHANNEL_AWARDS: readonly Award[] = [
  {
    id: 'dso',
    name: msg('Distinguished Service Order'),
    reason: msg('for eight missions from which the whole wing came back'),
    earned: (log) => unhurt(log) >= 8,
  },
  {
    id: 'dfc',
    name: msg('Distinguished Flying Cross'),
    reason: msg('for five victories'),
    earned: (log) => victories(log) >= 5,
  },
  {
    id: 'dfc-bar',
    name: msg('Bar to the Distinguished Flying Cross'),
    reason: msg('for ten victories'),
    earned: (log) => victories(log) >= 10,
  },
  {
    id: 'star-1939',
    name: msg('1939–1945 Star with the clasp Battle of Britain'),
    reason: msg('for the summer of 1940'),
    earned: over,
  },
  {
    id: 'star-france',
    name: msg('France and Germany Star'),
    reason: msg('for the summer of 1944'),
    earned: over,
  },
  {
    id: 'despatches',
    name: msg('Mention in despatches'),
    reason: msg('for two missions with every goal reached'),
    earned: (log) => complete(log) >= 2,
  },
];

/** The Distinguished Flying Cross came only in June 1918; before, pilots were given that of the army. */
export const RAF_AWARDS_18: readonly Award[] = [
  {
    id: 'dso-18',
    name: msg('Distinguished Service Order'),
    reason: msg('for five missions from which the whole flight came back'),
    earned: (log) => unhurt(log) >= 5,
  },
  {
    id: 'mc',
    name: msg('Military Cross'),
    reason: msg('for three victories'),
    earned: (log) => victories(log) >= 3,
  },
  {
    id: 'mc-bar',
    name: msg('Bar to the Military Cross'),
    reason: msg('for six victories'),
    earned: (log) => victories(log) >= 6,
  },
  {
    id: 'war-medal',
    name: msg('British War Medal'),
    reason: msg('for the spring of 1918'),
    earned: (log) => log.length === SPRING_18_RAF.length,
  },
  {
    id: 'despatches',
    name: msg('Mention in despatches'),
    reason: msg('for two missions with every goal reached'),
    earned: (log) => complete(log) >= 2,
  },
];

export const GERMAN_AWARDS_18: readonly Award[] = [
  {
    id: 'merite',
    name: msg('Pour le Mérite'),
    reason: msg('for eight victories and all six missions'),
    earned: (log) => victories(log) >= 8 && log.length === SPRING_18_GERMAN.length,
  },
  {
    id: 'hohenzollern',
    name: msg('Knight’s Cross of the House Order of Hohenzollern'),
    reason: msg('for five victories'),
    earned: (log) => victories(log) >= 5,
  },
  {
    id: 'iron-cross-1',
    name: msg('Iron Cross, first class'),
    reason: msg('for two missions with every goal reached'),
    earned: (log) => complete(log) >= 2,
  },
  {
    id: 'iron-cross-2',
    name: msg('Iron Cross, second class'),
    reason: msg('for the first mission'),
    earned: (log) => log.length >= 1,
  },
];

/** The campaign medal was created on 6 November 1942, while the battle for the island went on. */
export const MARINE_AWARDS: readonly Award[] = [
  {
    id: 'navy-cross',
    name: msg('Navy Cross'),
    reason: msg('for ten victories'),
    earned: (log) => victories(log) >= 10,
  },
  {
    id: 'dfc-us',
    name: msg('Distinguished Flying Cross'),
    reason: msg('for five victories'),
    earned: (log) => victories(log) >= 5,
  },
  {
    id: 'dfc-us-star',
    name: msg('Gold star to the Distinguished Flying Cross'),
    reason: msg('for three missions with every goal reached'),
    // A star is worn on the ribbon of the cross, so the cross comes first.
    earned: (log) => complete(log) >= 3 && victories(log) >= 5,
  },
  {
    id: 'air-medal',
    name: msg('Air Medal'),
    reason: msg('for five missions'),
    earned: (log) => log.length >= 5,
  },
  {
    id: 'pacific',
    name: msg('Asiatic-Pacific Campaign Medal'),
    reason: msg('for the autumn on Guadalcanal'),
    earned: (log) => log.length === CACTUS_MISSIONS.length,
  },
];

/**
 * The Japanese navy decorated hardly anybody who was still alive. A letter of commendation was the
 * usual thing; the swords for single pilots are known from 1943.
 */
export const JAPANESE_AWARDS: readonly Award[] = [
  {
    id: 'golden-kite',
    name: msg('Order of the Golden Kite, fifth class'),
    reason: msg('for five victories and all five missions'),
    earned: (log) => victories(log) >= 5 && log.length === RABAUL_MISSIONS.length,
  },
  {
    id: 'sword',
    name: msg('Sword from the commander of the air fleet'),
    reason: msg('for eight victories'),
    earned: (log) => victories(log) >= 8,
  },
  {
    id: 'kanjo',
    name: msg('Letter of commendation'),
    reason: msg('for two missions with every goal reached'),
    earned: (log) => complete(log) >= 2,
  },
];

export const awardsOf = (log: Log, awards = CHANNEL_AWARDS): Award[] =>
  awards.filter((a) => a.earned(log));
