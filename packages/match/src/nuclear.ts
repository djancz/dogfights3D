import { AIRCRAFT, BOMBS, flewIn, PLAYER_IDS, type AircraftId } from '@df3d/aircraft';
import { distance, normalize, sub, vec, type Vec3 } from '@df3d/shared';
import {
  burstOf,
  coolDistance,
  brightest,
  safeDistance,
  type Special,
  type World,
} from '@df3d/sim';
import type { MapId } from '@df3d/world';
import { onMap } from './places.ts';
import type { MatchSetup } from './setup.ts';

/** What the founder of a battle allows: nothing, bombs for the battlefield, or everything there was. */
export const NUCLEAR_RULES = ['none', 'tactical', 'all'] as const;
export type NuclearRule = (typeof NUCLEAR_RULES)[number];

/** Strongest bomb (kilotons) of each rule. */
const STRONGEST: Readonly<Record<NuclearRule, number>> = {
  none: 0,
  tactical: 50,
  all: Infinity,
};
/** Megatons need a map with room to get away; the full power of the largest bomb only its own range. */
const ROOM: Partial<Record<MapId, number>> = { harz: 50_000, novaya: Infinity };
const ELSEWHERE = 999;

/** Nuclear bombs a team has for the whole battle, and somebody who fights for himself. */
export const NUKES = { team: 2, free: 1 } as const;

type Rules = Pick<MatchSetup, 'mode' | 'nuclear'>;

/** Every bomb and power this aircraft may take off with here, the weakest first. */
export function weaponsFor(s: Rules, map: MapId, type: AircraftId): Special[] {
  if (s.mode !== 'team' && s.mode !== 'free') return [];
  const most = Math.min(STRONGEST[s.nuclear], ROOM[map] ?? ELSEWHERE);
  return (AIRCRAFT[type].nuclear ?? [])
    .flatMap(({ weapon }) => BOMBS[weapon].nuclear!.yields.map((kt) => ({ weapon, kt })))
    .filter(({ kt }) => kt <= most)
    .sort((a, b) => a.kt - b.kt);
}

/** The rules that make a difference in a battle of this year; only `none` where nobody had such bombs. */
export function rulesFor(s: Pick<MatchSetup, 'mode' | 'year'>, map: MapId): NuclearRule[] {
  const kinds = (nuclear: NuclearRule): number =>
    PLAYER_IDS.filter((id) => flewIn(AIRCRAFT[id], s.year)).flatMap((id) =>
      weaponsFor({ mode: s.mode, nuclear }, map, id),
    ).length;
  return NUCLEAR_RULES.filter(
    (r, i) => i === 0 || kinds(r) > kinds(NUCLEAR_RULES[i - 1] ?? 'none'),
  );
}

/** Somebody who starts keeps this much more away from an explosion than he needs. */
const MARGIN = 1.15;

/** Explosions that somebody at this place would still feel, and how far one has to be from them (m). */
function dangers(world: World, at: Vec3, heavy: boolean): { from: Vec3; safe: number }[] {
  const falling = world.bombs
    .filter((b) => b.kt > 0)
    .map((b) => ({
      from: burstOf(b, world.ground).at,
      safe: MARGIN * safeDistance(b.kt, at.y, heavy),
    }));
  const gone = world.bursts.list.map((b) => {
    // Behind the wave only the fire is left, and in the end nothing.
    const passed = b.radius > distance(at, b.at);
    const glows = b.age < 12 * brightest(b.kt);
    const safe = !passed ? safeDistance(b.kt, at.y, heavy) : glows ? coolDistance(b.kt, heavy) : 0;
    return { from: b.at, safe: MARGIN * safe };
  });
  return [...falling, ...gone].filter((d) => distance(at, d.from) < d.safe);
}

/**
 * The place nearest to `at` where nobody is caught by an explosion right after the start; null = there is
 * none on this map before the wave has passed.
 */
export function outOfBlast(world: World, at: Vec3, heavy: boolean): Vec3 | null {
  let place = at;
  for (let i = 0; i < 4; i++) {
    const [worst] = dangers(world, place, heavy).sort((a, b) => b.safe - a.safe);
    if (!worst) return place;
    const way = sub(vec(), place, worst.from);
    way.y = 0;
    // Right above the middle every way out is as good as the other: towards the middle of the map.
    if (Math.hypot(way.x, way.z) < 1) way.x = worst.from.x > 0 ? -1 : 1;
    normalize(way, way);
    const { from, safe } = worst;
    place = onMap(world.ground, vec(from.x + way.x * safe, at.y, from.z + way.z * safe));
  }
  return dangers(world, place, heavy).length === 0 ? place : null;
}
