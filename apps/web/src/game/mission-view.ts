import { eraOf, TARGETS } from '@df3d/aircraft';
import { concerns, type GoalView, type RadioLine, type Story } from '@df3d/campaign';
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
  goals: readonly GoalView[];
  /** The last words on the radio, while they are fresh. */
  radio: RadioLine | null;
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

/** So close (m) to the place of a battle nobody needs a sign that points there. */
const THERE = 3000;

function pointer({ way, field }: Story, team: number, from: Vec3): Pointer | null {
  if (!way || !concerns(team)(way)) return null;
  const at = vec(way.x, way.y, way.z);
  const away = distance(from, at);
  return field === '' && away < THERE ? null : { at, name: t(way.name), distance: away };
}

function noteOf(
  { outcome, landed, stage, field }: Story,
  own: Plane,
  online: boolean,
  touch: boolean,
): string | null {
  const key = touch ? t('the flag') : 'Enter';
  if (outcome === 'won' && !landed && field === '')
    return online
      ? t('Mission accomplished: follow the mark off the map, or press {key} to finish', { key })
      : t(
          'Mission accomplished: follow the mark off the map for more points, or press {key} to finish',
          { key },
        );
  if (outcome === 'won' && !landed)
    return online
      ? t('Mission accomplished: fly home to {field}, or press {key} to finish', { field, key })
      : t('Mission accomplished: land at {field} for more points, or press {key} to finish', {
          field,
          key,
        });
  if (outcome === 'lost' && own.status === 'flying') return t('The mission has failed');
  if (stage !== 'opening') return null;
  return own.grounded
    ? t('Open the throttle and take off')
    : t('Climb to the meeting point: the enemy is on his way');
}

/** `touch`: the player has buttons under the fingers instead of keys. */
export function missionView(
  session: Session,
  own: Plane,
  from: Vec3,
  touch = false,
): MissionView | null {
  const { story, online } = session;
  if (!story) return null;
  const team = online?.seat?.team ?? own.team;
  const mine = concerns(team);
  return {
    goals: story.goals.filter(mine),
    radio: onAir(story.radio.filter(mine), session.time),
    pointer: pointer(story, team, from),
    note: noteOf(story, own, online !== null, touch),
  };
}

/** Closer than this (m) an enemy of 1940 keeps time from running faster. */
const DANGER = 7000;

/** Nothing would be missed if time ran faster now. */
export function quiet(session: Session, own: Plane): boolean {
  const { flight, damage, team } = own;
  if (own.status !== 'flying' || damage.fire > 0 || flight.touch.clearance < 60) return false;
  if (own.sensors?.chased || own.sensors?.painted) return false;
  const danger = DANGER * eraOf(own.type).reach;
  const near = (o: Vec3): boolean => distance(flight.position, o) < danger;
  const enemy = session
    .views()
    .some(({ plane: p }) => p.team !== team && p.status === 'flying' && near(p.flight.position));
  // Things that shoot, and things that are on their way.
  const alive = session.things.some(
    (o) =>
      o.team !== team &&
      o.status === 'whole' &&
      (TARGETS[o.kind].guns.length > 0 || o.speed > 0) &&
      near(o.position),
  );
  return !enemy && !alive;
}
