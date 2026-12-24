import { TARGETS } from '@df3d/aircraft';
import type { GoalState, RadioLine } from '@df3d/campaign';
import { distance, vec, type Vec3 } from '@df3d/shared';
import type { Plane } from '@df3d/sim';
import { t } from '../i18n.ts';
import type { Session } from './session.ts';

/** A place the player should fly to. */
export interface Pointer {
  at: Vec3;
  name: string;
  distance: number;
}

/** What the display shows of a mission. */
export interface MissionView {
  goals: readonly GoalState[];
  /** The last words on the radio, while they are fresh. */
  radio: { from: string; text: string } | null;
  pointer: Pointer | null;
  note: string | null;
}

/** Seconds a sentence stays on the display. */
const readingTime = (text: string): number => 3.5 + text.length * 0.065;

/** The sentence that is on the air now: nobody speaks before the one before has finished. */
export function onAir(lines: readonly RadioLine[], now: number): RadioLine | null {
  let free = 0;
  for (const line of lines) {
    const from = Math.max(line.at, free);
    free = from + readingTime(line.text);
    if (now >= from && now < free) return line;
  }
  return null;
}

function pointer(session: Session, from: Vec3): Pointer | null {
  const run = session.run!;
  const to = (at: Vec3, name: string): Pointer => ({ at, name, distance: distance(from, at) });
  if (run.stage === 'opening') {
    const { x, y, z } = run.mission.own.at;
    return to(vec(x, y, z), t('Meeting point'));
  }
  if (!run.homeward) return null;
  const f = session.ground.fields.find((o) => o.name === run.mission.own.field);
  return f ? to(vec(f.x, f.y + 40, f.z), f.name) : null;
}

export function missionView(session: Session, own: Plane, from: Vec3): MissionView | null {
  const { run } = session;
  if (!run) return null;
  let note: string | null = null;
  if (run.outcome === 'won' && !run.landed)
    note = t('Mission accomplished: land at {field} for more points, or press Enter to finish', {
      field: run.mission.own.field,
    });
  else if (run.outcome === 'lost' && own.status === 'flying') note = t('The mission has failed');
  else if (run.stage === 'opening')
    note = own.grounded
      ? t('Open the throttle and take off')
      : t('Climb to the meeting point: the enemy is on his way');
  return {
    goals: run.goals,
    radio: onAir(run.radio, session.time),
    pointer: pointer(session, from),
    note,
  };
}

/** Closer than this (m) an enemy keeps time from running faster. */
const DANGER = 7000;

/** Nothing would be missed if time ran faster now. */
export function quiet(session: Session, own: Plane): boolean {
  const { flight, damage, side } = own;
  if (own.status !== 'flying' || damage.fire > 0 || flight.touch.clearance < 60) return false;
  const near = (o: Vec3): boolean => distance(flight.position, o) < DANGER;
  const enemy = session
    .views()
    .some(({ plane: p }) => p.side !== side && p.status === 'flying' && near(p.flight.position));
  // Things that shoot, and things that are on their way.
  const alive = session.things.some(
    (o) =>
      o.side !== side &&
      o.status === 'whole' &&
      (TARGETS[o.kind].guns.length > 0 || o.speed > 0) &&
      near(o.position),
  );
  return !enemy && !alive;
}
