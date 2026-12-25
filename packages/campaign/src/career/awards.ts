import { msg } from '@df3d/shared';
import { CAREER_MISSIONS } from '../missions/index.ts';
import type { Sortie } from './career.ts';

type Log = readonly Sortie[];

export interface Award {
  id: 'despatches' | 'dfc' | 'dfc-bar' | 'dso' | 'star-1939' | 'star-france';
  name: string;
  /** What it is given for. */
  reason: string;
  earned(log: Log): boolean;
}

const victories = (log: Log): number => log.reduce((n, s) => n + s.victories, 0);
/** The campaign stars came after the war, so here they come at the end. */
const over = (log: Log): boolean => log.length === CAREER_MISSIONS.length;

/** In the order in which their ribbons are worn. */
export const AWARDS: readonly Award[] = [
  {
    id: 'dso',
    name: msg('Distinguished Service Order'),
    reason: msg('for eight missions from which the whole wing came back'),
    earned: (log) => log.filter((s) => s.gone.length === 0).length >= 8,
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
    earned: (log) => log.filter((s) => s.full).length >= 2,
  },
];

export const awardsOf = (log: Log): Award[] => AWARDS.filter((a) => a.earned(log));
