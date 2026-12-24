import { AIRCRAFT, FIGHTER_IDS, type AircraftId, type Year } from '@df3d/aircraft';
import { TEAM } from '@df3d/sim';
import { DAY_TIMES, WEATHERS, type DayTime, type WeatherId } from '@df3d/world';

/** `team`: the RAF against the Luftwaffe; `free`: everybody for himself. */
export const MODES = ['team', 'free'] as const;
export type ModeId = (typeof MODES)[number];

export type BotLevel = 0 | 1 | 2 | 3;

/** What the founder of a battle chooses. */
export interface MatchSetup {
  mode: ModeId;
  year: Year;
  /** Aircraft of each team; when everybody fights for himself, all of them. */
  planes: number;
  /** Bots of this level fly for whoever is missing; null = empty places stay empty. */
  bots: BotLevel | null;
  /** Aircraft a team may use up before it has lost. */
  stock: number;
  /** Victories that win when everybody fights for himself. */
  target: number;
  minutes: number;
  /** Height (m) of the battle. */
  altitude: number;
  weather: WeatherId;
  time: DayTime;
  /** Anti-aircraft guns on land and on the ships. */
  guns: boolean;
}

export const DEFAULT_MATCH: MatchSetup = {
  mode: 'team',
  year: 1940,
  planes: 4,
  bots: 1,
  stock: 8,
  target: 8,
  minutes: 15,
  altitude: 3000,
  weather: 'scattered',
  time: 'morning',
  guns: true,
};

/** Values the menu offers; nothing else is accepted from outside either. */
export const CHOICES = {
  year: [1940, 1944],
  planes: { team: [1, 2, 3, 4, 5, 6, 8], free: [2, 3, 4, 6, 8, 10, 12] },
  bots: [null, 0, 1, 2, 3],
  stock: [4, 6, 8, 12, 16, 24, 32],
  target: [3, 5, 8, 12, 20],
  minutes: [5, 10, 15, 20, 30],
  altitude: [1000, 3000, 6000],
} as const;

/** Takes a setup from somewhere else item by item; whatever is not a choice becomes the default. */
export function readSetup(raw: unknown): MatchSetup {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const one = <T>(key: keyof MatchSetup, from: readonly T[]): T =>
    from.includes(o[key] as T) ? (o[key] as T) : (DEFAULT_MATCH[key] as T);
  const mode = one('mode', MODES);
  return {
    mode,
    year: one<Year>('year', CHOICES.year),
    planes: one<number>('planes', CHOICES.planes[mode]),
    bots: one<BotLevel | null>('bots', CHOICES.bots),
    stock: one<number>('stock', CHOICES.stock),
    target: one<number>('target', CHOICES.target),
    minutes: one<number>('minutes', CHOICES.minutes),
    altitude: one<number>('altitude', CHOICES.altitude),
    weather: one('weather', Object.keys(WEATHERS) as WeatherId[]),
    time: one('time', Object.keys(DAY_TIMES) as DayTime[]),
    guns: one('guns', [true, false]),
  };
}

/** Aircraft a member of a team may choose. */
export const typesFor = (setup: MatchSetup, team: number): AircraftId[] =>
  FIGHTER_IDS.filter(
    (id) =>
      AIRCRAFT[id].year === setup.year &&
      (setup.mode === 'free' || TEAM[AIRCRAFT[id].side] === team),
  );
