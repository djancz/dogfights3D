import { AIRCRAFT, eraOf, type AircraftId } from '@df3d/aircraft';
import {
  atSea,
  FLEET,
  landOfMission,
  missionById,
  MissionRun,
  theatre,
  THEATRES,
  type Level,
  type Theatre,
  type Wingman,
} from '@df3d/campaign';
import { mapOfMatch, type MatchSetup } from '@df3d/match';
import { vec } from '@df3d/shared';
import type { Placement, WorldSetup, Special } from '@df3d/sim';
import type { Conditions, Land, MapId } from '@df3d/world';
import type { Scenery } from '../scene/stage.ts';
import { sightIn } from './battlefield.ts';
import { battleEntries, mapOfBattle, type QuickBattle } from './quick-battle.ts';
import { carrierEntries, deckName } from './quick-carriers.ts';

/** What the player chose to fly. */
export type Flight =
  | {
      kind: 'free';
      aircraft: AircraftId;
      map: MapId;
      parked: boolean;
      bombs: boolean;
      special?: Special | null;
    }
  | { kind: 'battle'; battle: QuickBattle }
  | {
      kind: 'mission';
      id: string;
      level: Level;
      start: 'air' | 'field';
      /** Pilots of the squadron who fly along in a career; null = a mission on its own. */
      wing: readonly Wingman[] | null;
    }
  /** A battle on a server, which puts everybody in place. */
  | { kind: 'online'; setup: MatchSetup };

const FINE: Conditions = { weather: 'scattered', time: 'morning' };

export function conditionsOf(f: Flight): Conditions {
  if (f.kind === 'battle') return f.battle;
  if (f.kind === 'online') return f.setup;
  const m = f.kind === 'mission' ? missionById(f.id) : undefined;
  return m ? { weather: m.weather, time: m.time } : FINE;
}

/** The map a flight takes place on. */
export function mapFor(f: Flight): MapId {
  if (f.kind === 'free') return f.map;
  if (f.kind === 'online') return mapOfMatch(f.setup);
  if (f.kind === 'battle') return mapOfBattle(f.battle);
  return landOfMission(missionById(f.id)!);
}

/** The first airfield of the side an aircraft belongs to, or its ship. */
function homeOf(land: Land, id: AircraftId): string | undefined {
  const { side, gear } = AIRCRAFT[id];
  if (atSea(land.map)) return gear.hook ? deckName(side) : undefined;
  return land.fields.find((f) => f.side === side)?.name;
}

/** A free flight over the sea begins astern of the own ship, ready to try a landing. */
function tourOf(map: MapId, id: AircraftId): Theatre['tour'] {
  if (!atSea(map)) return THEATRES[map].tour;
  const { x, z, heading } = FLEET[AIRCRAFT[id].side];
  const back = 5000;
  return { x: x - Math.sin(heading) * back, y: 500, z: z + Math.cos(heading) * back, heading };
}

/** How far (m) south of its target the battle of a dive bomber, and of a heavy one, has its middle. */
const BEFORE = { diveBomber: 4600, bomber: 27_000 };

/** A bomber begins its battle on the way to what it is meant to hit. */
function placeOf(
  id: AircraftId,
  things: readonly Placement[],
  prey: Theatre['prey'],
): { x: number; z: number } | null {
  const { role, side } = AIRCRAFT[id];
  if (role !== 'diveBomber' && role !== 'bomber') return null;
  const goal = things.find((t) => t.group === prey[side]);
  return goal ? { x: goal.position.x, z: goal.position.z + BEFORE[role] } : null;
}

/** Puts everybody in place; a mission also brings the run that watches over it. */
export function prepare(
  f: Exclude<Flight, { kind: 'online' }>,
  ground: Land,
  sky: Scenery,
  seed: number,
): { setup: WorldSetup; run: MissionRun | null } {
  const base = { seed, ground, sight: sightIn(sky) };
  if (f.kind === 'mission') {
    const { level, start, wing } = f;
    const run = new MissionRun(missionById(f.id)!, { level, start, seed, wing: wing ?? [] });
    return { setup: { ...base, ...run.setup(ground) }, run };
  }
  const guns = f.kind === 'free' || f.battle.guns;
  const { centre, prey } = THEATRES[ground.map];
  const tour = f.kind === 'free' ? tourOf(ground.map, f.aircraft) : THEATRES[ground.map].tour;
  const things = theatre(ground, { convoy: true, guns });
  const field = f.kind === 'free' && f.parked ? homeOf(ground, f.aircraft) : undefined;
  return {
    run: null,
    setup: {
      ...base,
      things,
      entries:
        f.kind === 'battle'
          ? atSea(ground.map)
            ? carrierEntries(f.battle, seed)
            : battleEntries(
                f.battle,
                ground,
                seed,
                placeOf(f.battle.aircraft, things, prey) ?? centre,
              )
          : [
              {
                side: AIRCRAFT[f.aircraft].side,
                type: f.aircraft,
                pilot: 'player',
                position: vec(tour.x, tour.y, tour.z),
                heading: tour.heading,
                speed: 118 * eraOf(f.aircraft).pace,
                bombs: f.bombs,
                special: f.special ?? null,
                ...(field ? { parked: { field, slot: 0 } } : {}),
              },
            ],
    },
  };
}
