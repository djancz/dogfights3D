import { AIRCRAFT, TARGETS } from '@df3d/aircraft';
import type { MissionResult } from '@df3d/campaign';
import { warningFor, type Plane } from '@df3d/sim';
import type { Flight } from './flights.ts';
import type { Session } from './session.ts';

/** How a flight ended, for the panel after it. */
export interface Outcome {
  /** `sunk`: the own carrier went down while the player still flew. */
  kind: 'won' | 'lost' | 'sunk' | 'crashed';
  victories: number;
  destroyed: number;
  friendsLost: number;
  shots: number;
  hits: number;
  seconds: number;
  mission: MissionResult | null;
  /** The flight belongs to a career. */
  career: boolean;
}

/** Time to look at the end before the panel comes up (s). */
const EPILOGUE = 5;
const CRASHED = 2.5;
/** So long (s) an explosion of a nuclear bomb is worth looking at. */
const SPECTACLE = 60;

/** The team whose carrier has gone down; 0 = both are afloat, or there is none. */
const sunk = (session: Session): number =>
  session.things.find((t) => t.status === 'destroyed' && TARGETS[t.kind].deck)?.team ?? 0;

/**
 * No enemy is left in the air, and whoever attacks ships has brought his bomb to somebody; or the
 * carrier of the enemy has gone down, but not the own one.
 */
function beaten(session: Session, own: Plane): boolean {
  const lost = sunk(session);
  if (lost !== 0) return lost !== own.team;
  if (session.views().some(({ plane: o }) => o.team !== own.team && o.status === 'flying'))
    return false;
  // Whoever has dropped a nuclear bomb has to outrun its wave, and may look at the cloud.
  if (session.bursts.some((b) => b.age < SPECTACLE)) return false;
  if (warningFor(own, session.bombs, session.bursts, session.ground)) return false;
  if (AIRCRAFT[own.type].role === 'fighter') return true;
  if (own.bombs > 0 || session.bombs.some((b) => b.by === own.id)) return false;
  // Between carriers a miss is no victory: the ship is there to fetch another bomb or torpedo from.
  const carriers = session.things.some((t) => TARGETS[t.kind].deck);
  return !carriers || session.things.some((t) => t.team !== own.team && (t.by[own.id] ?? 0) > 0);
}

/** Seconds to wait before the end of the flight is shown; null = it goes on. */
export function epilogue(flight: Flight, session: Session, own: Plane): number | null {
  if (own.status !== 'flying') return own.status === 'gone' ? CRASHED : EPILOGUE;
  const { story } = session;
  // Nobody wants a panel in front of the largest explosion of his life.
  if (story?.outcome === 'lost' && session.bursts.some((b) => b.age < SPECTACLE)) return null;
  if (story)
    return story.outcome === 'lost' || (story.outcome === 'won' && story.landed) ? EPILOGUE : null;
  if (flight.kind !== 'battle') return null;
  return beaten(session, own) || sunk(session) === own.team ? EPILOGUE : null;
}

export function outcomeOf(flight: Flight, session: Session, own: Plane): Outcome {
  const mission = session.result();
  const won = mission ? mission.won : flight.kind === 'battle' && beaten(session, own);
  const lost = own.status === 'flying' && sunk(session) === own.team ? 'sunk' : 'lost';
  return {
    kind: won ? 'won' : flight.kind === 'free' ? 'crashed' : lost,
    victories: own.victories,
    destroyed: own.destroyed,
    friendsLost: session
      .views()
      .filter(({ plane: o }) => o !== own && o.team === own.team && o.lost).length,
    shots: own.shots,
    hits: own.hits,
    seconds: session.time,
    mission,
    career: flight.kind === 'mission' && flight.wing !== null,
  };
}
