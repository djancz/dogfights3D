import { clamp } from '@df3d/shared';
import { LEVELS } from '../mission/types.ts';
import { CAMPAIGN_IDS, CAMPAIGNS } from './campaigns.ts';
import {
  beginCareer,
  fillUp,
  SQUADRON,
  totals,
  type Career,
  type Mate,
  type Sortie,
} from './career.ts';

/** Grows when a saved career of today could not be read by its fields any more. */
const VERSION = 1;
export const LONGEST_NAME = 24;

type Raw = Record<string, unknown>;

const record = (v: unknown): Raw => (typeof v === 'object' && v !== null ? (v as Raw) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const count = (v: unknown, most = 1e6): number =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(Math.floor(v), 0, most) : 0;
const text = (v: unknown, most = 60): string =>
  typeof v === 'string' ? v.trim().slice(0, most) : '';

export const encodeCareer = (c: Career): string => JSON.stringify({ version: VERSION, ...c });

function sortie(v: unknown, mission: string): Sortie | null {
  const r = record(v);
  if (r['mission'] !== mission) return null;
  return {
    mission,
    level: LEVELS.find((l) => l === r['level']) ?? 1,
    victories: count(r['victories'], 99),
    destroyed: count(r['destroyed'], 999),
    points: count(r['points'], 99_999),
    full: r['full'] === true,
    gone: list(r['gone']).flatMap((g) => {
      const name = text(record(g)['name']);
      return name
        ? [{ name, fate: record(g)['fate'] === 'captured' ? 'captured' : 'killed' } as const]
        : [];
    }),
  };
}

function mate(v: unknown): Mate | null {
  const { name, skill, flights, victories } = record(v);
  if (!text(name) || typeof skill !== 'number' || !Number.isFinite(skill)) return null;
  return {
    name: text(name),
    skill: clamp(skill, 0, 1),
    flights: count(flights),
    victories: count(victories),
  };
}

/**
 * Reads a saved career piece by piece: what is damaged is left out or made anew, so a bad record
 * never stops the game. The log book is read up to the first line that does not fit.
 */
export function decodeCareer(json: string | null): Career | null {
  if (!json) return null;
  let raw: Raw;
  try {
    raw = record(JSON.parse(json));
  } catch {
    return null;
  }
  if (raw['version'] !== VERSION) return null;
  // Careers from before there was a choice lead over the Strait.
  const campaign = CAMPAIGN_IDS.find((id) => id === raw['campaign']) ?? 'channel';
  const { missions, names } = CAMPAIGNS[campaign];
  const fresh = beginCareer(
    text(raw['pilot'], LONGEST_NAME) || 'Pilot',
    count(raw['seed'], 2 ** 31),
    campaign,
  );
  const log: Sortie[] = [];
  for (const v of list(raw['log'])) {
    const next = missions[log.length];
    const line = next && sortie(v, next.id);
    if (!line) break;
    log.push(line);
  }
  const gone = totals(log).gone.map((g) => g.name);
  const known = new Map<string, Mate>();
  for (const v of list(raw['squadron'])) {
    const m = mate(v);
    if (m && known.size < SQUADRON && !gone.includes(m.name) && !known.has(m.name))
      known.set(m.name, m);
  }
  const wing = [...new Set(list(raw['wing']).map((v) => text(v)))];
  return {
    ...fresh,
    level: LEVELS.find((l) => l === raw['level']) ?? 1,
    start: raw['start'] === 'field' ? 'field' : 'air',
    squadron:
      known.size > 0 || log.length > 0
        ? fillUp([...known.values()], gone, fresh.seed, undefined, names)
        : fresh.squadron,
    wing: wing.filter((name) => known.has(name)),
    log,
  };
}
