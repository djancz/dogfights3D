import { AIRCRAFT, ERAS, flewIn, PLAYER_IDS, type AircraftId, type Year } from '@df3d/aircraft';
import {
  landOfMission,
  LEVELS,
  mapOf,
  missionById,
  MISSIONS,
  scaled,
  type Level,
  type Mission,
} from '@df3d/campaign';
import { TEAM } from '@df3d/sim';
import {
  DAY_TIME_IDS,
  MAPS,
  WEATHER_IDS,
  type DayTime,
  type MapId,
  type WeatherId,
} from '@df3d/world';
import { NUCLEAR_RULES, rulesFor, weaponsFor, type NuclearRule } from './nuclear.ts';
import { ASSAULT_PLANES, SCENARIO_IDS, SCENARIOS, type ScenarioId } from './scenarios.ts';

/**
 * `team`: the allies against the axis; `free`: everybody for himself; `mission`: one flight of
 * a mission together; `assault`: one side attacks something, the other one defends it; `carriers`:
 * each side has a carrier, and tries to sink the other one.
 */
export const MODES = ['team', 'free', 'mission', 'assault', 'carriers'] as const;
export type ModeId = (typeof MODES)[number];

/** Missions that several can fly together: those with a wing. */
export const TOGETHER = MISSIONS.filter((m) => scaled(m.own.wingmen, 0) > 0);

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
  /** Nuclear bombs that players may take along; bots never do. */
  nuclear: NuclearRule;
  /** What is attacked and defended. */
  scenario: ScenarioId;
  /** The mission flown together, how hard it is, and where it begins. */
  mission: string;
  level: Level;
  start: 'air' | 'field';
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
  nuclear: 'none',
  scenario: 'convoy',
  mission: 'convoy',
  level: 1,
  start: 'air',
};

/** Values the menu offers; nothing else is accepted from outside either. */
export const CHOICES = {
  year: [1918, 1940, 1942, 1944, 1952, 1961, 1989, 2020],
  planes: {
    team: [1, 2, 3, 4, 5, 6, 8],
    free: [2, 3, 4, 6, 8, 10, 12],
    // The mission decides.
    mission: [4],
    assault: ASSAULT_PLANES,
    // With fewer nobody would sink a carrier in time.
    carriers: [4, 6, 8],
  },
  bots: [null, 0, 1, 2, 3],
  stock: [4, 6, 8, 12, 16, 24, 32],
  target: [3, 5, 8, 12, 20],
  minutes: [5, 10, 15, 20, 30],
} as const;

/** Takes a setup from somewhere else item by item; whatever is not a choice becomes the default. */
export function readSetup(raw: unknown): MatchSetup {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const one = <T>(key: keyof MatchSetup, from: readonly T[]): T =>
    from.includes(o[key] as T) ? (o[key] as T) : (DEFAULT_MATCH[key] as T);
  const mode = one('mode', MODES);
  const year = one<Year>('year', CHOICES.year);
  // The usual height of a year stands in the middle.
  const { altitudes } = ERAS[year];
  return settled({
    mode,
    year,
    planes: one<number>('planes', CHOICES.planes[mode]),
    bots: one<BotLevel | null>('bots', CHOICES.bots),
    stock: one<number>('stock', CHOICES.stock),
    target: one<number>('target', CHOICES.target),
    minutes: one<number>('minutes', CHOICES.minutes),
    altitude: altitudes.find((m) => m === o['altitude']) ?? altitudes[1],
    weather: one('weather', WEATHER_IDS),
    time: one('time', DAY_TIME_IDS),
    guns: one('guns', [true, false]),
    nuclear: one('nuclear', NUCLEAR_RULES),
    scenario: one('scenario', SCENARIO_IDS),
    mission: one(
      'mission',
      TOGETHER.map((m) => m.id),
    ),
    level: one('level', LEVELS),
    start: one('start', ['air', 'field']),
  });
}

/** Not every aircraft was new in the year in which it flies. */
const yearOfMission = (m: Mission): Year => {
  const year = Number(m.date.slice(0, 4)) as Year;
  return flewIn(AIRCRAFT[m.own.type], year) ? year : AIRCRAFT[m.own.type].year;
};

/** A mission or a scenario brings its own year, time and weather along. */
function settled(raw: MatchSetup): MatchSetup {
  const allowed = rulesFor(raw, mapOfMatch(raw)).includes(raw.nuclear);
  const s: MatchSetup = allowed ? raw : { ...raw, nuclear: 'none' };
  if (s.mode === 'assault') {
    const { year, minutes } = SCENARIOS[s.scenario];
    return { ...s, year, minutes, guns: true };
  }
  if (s.mode === 'carriers') return { ...s, year: 1942, guns: true };
  if (s.mode !== 'mission') return s;
  const m = missionById(s.mission)!;
  return {
    ...s,
    year: yearOfMission(m),
    planes: 1 + scaled(m.own.wingmen, s.level),
    weather: m.weather,
    time: m.time,
    minutes: Math.ceil(m.limit / 60),
    guns: true,
    // The flight is always complete.
    bots: s.bots ?? 1,
    start: m.own.field === undefined ? 'air' : m.own.scramble ? 'field' : s.start,
  };
}

/** How many people can take part. */
export const placesOf = (s: MatchSetup): number =>
  s.mode === 'free' || s.mode === 'mission' ? s.planes : s.planes * 2;

/** Players choose between the two sides. */
export const hasSides = (s: MatchSetup): boolean => s.mode !== 'free' && s.mode !== 'mission';

/** The map a battle is fought on. */
export const mapOfMatch = (s: Pick<MatchSetup, 'mode' | 'year' | 'mission'>): MapId =>
  s.mode === 'carriers'
    ? 'stewart'
    : s.mode === 'mission'
      ? landOfMission(missionById(s.mission)!)
      : mapOf(s.year);

/**
 * Players may start from an airfield if they like and their side has one on the map, and from the
 * deck of a carrier with a hook to come back. A mission begins where it begins, and most targets of an
 * attack are too far from home.
 */
export const fromFields = (s: MatchSetup, type: AircraftId): boolean =>
  s.mode === 'carriers'
    ? AIRCRAFT[type].gear.hook === true
    : (s.mode === 'team' || s.mode === 'free') &&
      MAPS[mapOf(s.year)].fields.some(
        (f) =>
          f.side === AIRCRAFT[type].side &&
          (AIRCRAFT[type].engine.kind !== 'jet' || f.surface === 'concrete'),
      );

/** Aircraft a member of a team may choose. */
export const typesFor = (setup: MatchSetup, team: number): AircraftId[] =>
  setup.mode === 'mission'
    ? [missionById(setup.mission)!.own.type]
    : PLAYER_IDS.filter(
        (id) =>
          flewIn(AIRCRAFT[id], setup.year) &&
          // Only there is something afloat for the torpedoes of both sides.
          (AIRCRAFT[id].role !== 'torpedoBomber' || setup.mode === 'carriers') &&
          (AIRCRAFT[id].gear.hook === true || setup.mode !== 'carriers') &&
          // Heavy bombers have nothing to do in a battle of fighters, unless for one bomb.
          (AIRCRAFT[id].role !== 'bomber' || weaponsFor(setup, mapOfMatch(setup), id).length > 0) &&
          (setup.mode === 'free' || TEAM[AIRCRAFT[id].side] === team),
      );
