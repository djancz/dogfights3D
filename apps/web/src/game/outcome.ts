import { AIRCRAFT } from '@df3d/aircraft';
import type { MissionResult } from '@df3d/campaign';
import type { Plane } from '@df3d/sim';
import type { Flight } from './flights.ts';
import type { Session } from './session.ts';

/** How a flight ended, for the panel after it. */
export interface Outcome {
  kind: 'won' | 'lost' | 'crashed';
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

/** No enemy is left in the air, and a dive bomber has brought its bomb to somebody. */
const beaten = (session: Session, own: Plane): boolean =>
  session.views().every(({ plane: o }) => o.team === own.team || o.status !== 'flying') &&
  (AIRCRAFT[own.type].role !== 'diveBomber' ||
    (own.bombs === 0 && session.bombs.every((b) => b.by !== own.id)));

/** Seconds to wait before the end of the flight is shown; null = it goes on. */
export function epilogue(flight: Flight, session: Session, own: Plane): number | null {
  if (own.status !== 'flying') return own.status === 'gone' ? CRASHED : EPILOGUE;
  const { story } = session;
  if (story)
    return story.outcome === 'lost' || (story.outcome === 'won' && story.landed) ? EPILOGUE : null;
  return flight.kind === 'battle' && beaten(session, own) ? EPILOGUE : null;
}

export function outcomeOf(flight: Flight, session: Session, own: Plane): Outcome {
  const mission = session.result();
  const won = mission ? mission.won : flight.kind === 'battle' && beaten(session, own);
  return {
    kind: won ? 'won' : flight.kind === 'free' ? 'crashed' : 'lost',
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
