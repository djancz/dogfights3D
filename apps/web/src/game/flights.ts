import { AIRCRAFT, eraOf, type AircraftId } from '@df3d/aircraft';
import {
  landOfMission,
  mapOf,
  missionById,
  MissionRun,
  theatre,
  THEATRES,
  type Level,
  type Theatre,
  type Wingman,
} from '@df3d/campaign';
import type { MatchSetup } from '@df3d/match';
import { vec } from '@df3d/shared';
import type { Placement, WorldSetup } from '@df3d/sim';
import type { Conditions, Land, MapId } from '@df3d/world';
import type { Scenery } from '../scene/stage.ts';
import { sightIn } from './battlefield.ts';
import { battleEntries, type QuickBattle } from './quick-battle.ts';

/** What the player chose to fly. */
export type Flight =
  | { kind: 'free'; aircraft: AircraftId; map: MapId; parked: boolean; bombs: boolean }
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
  if (f.kind === 'online') return mapOf(f.setup.year);
  if (f.kind === 'battle') return mapOf(AIRCRAFT[f.battle.aircraft].year);
  return landOfMission(missionById(f.id)!);
}

/** The first airfield of the side an aircraft belongs to. */
const homeOf = (land: Land, id: AircraftId): string | undefined =>
  land.fields.find((f) => f.side === AIRCRAFT[id].side)?.name;

/** How far (m) south of its target the battle of a dive bomber has its middle. */
const BEFORE = 4600;

/** A dive bomber begins its battle on the way to what it is meant to sink. */
function placeOf(
  id: AircraftId,
  things: readonly Placement[],
  prey: Theatre['prey'],
): { x: number; z: number } | null {
  const { role, side } = AIRCRAFT[id];
  const goal = role === 'diveBomber' && things.find((t) => t.group === prey[side]);
  return goal ? { x: goal.position.x, z: goal.position.z + BEFORE } : null;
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
  const { centre, tour, prey } = THEATRES[ground.map];
  const things = theatre(ground, { convoy: true, guns });
  const field = f.kind === 'free' && f.parked ? homeOf(ground, f.aircraft) : undefined;
  return {
    run: null,
    setup: {
      ...base,
      things,
      entries:
        f.kind === 'battle'
          ? battleEntries(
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
                ...(field ? { parked: { field, slot: 0 } } : {}),
              },
            ],
    },
  };
}
