import type { Career } from './career.ts';
import { decodeCareer, encodeCareer } from './saved.ts';

const GAME = 'dogfights3D';
/** Longest file (characters) that is read at all; a full career takes about ten thousand. */
export const LONGEST_FILE = 1e6;

/** All careers of a player in one text, to take them to another browser. */
export const packCareers = (careers: Iterable<Career>): string =>
  JSON.stringify({
    game: GAME,
    careers: [...careers].map((c) => JSON.parse(encodeCareer(c)) as object),
  });

/**
 * Reads such a file, one career for each campaign. Every career is read as carefully as a saved one;
 * null = this is not a file of the game, or nothing in it can be used.
 */
export function unpackCareers(text: string): Career[] | null {
  if (text.length > LONGEST_FILE) return null;
  let raw: { game?: unknown; careers?: unknown } | null;
  try {
    raw = JSON.parse(text) as typeof raw;
  } catch {
    return null;
  }
  if (raw?.game !== GAME || !Array.isArray(raw.careers)) return null;
  const found = new Map<string, Career>();
  for (const one of raw.careers as unknown[]) {
    const career = decodeCareer(JSON.stringify(one) ?? null);
    if (career && !found.has(career.campaign)) found.set(career.campaign, career);
  }
  return found.size > 0 ? [...found.values()] : null;
}
