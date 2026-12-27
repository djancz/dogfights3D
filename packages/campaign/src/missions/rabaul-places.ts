import { msg, vec } from '@df3d/shared';
import type { Placement } from '@df3d/sim';
import type { Goal, Trigger } from '../mission/types.ts';
import { sailing, type Course } from '../theatres/common.ts';
import { lateOnes, ownVictory } from './own-victory.ts';
import { SIGNALS } from './somme-places.ts';

/**
 * The radio in a Zero was of little use, so its pilots relied on their hands and eyes: what is
 * heard in these missions is what the others show, as in 1918.
 */
export { SIGNALS };

/** The ships off Lunga on the first day, where the marines are still going ashore. */
export const LANDING: Course = { x: 4200, z: 2300, heading: 1.75, speed: 3 };
export const landing = (escorts: number): Placement[] => [
  ...Array.from({ length: 8 }, (_, i) =>
    sailing(LANDING, 'allies', 'landing', 'transport', i % 2 ? 420 : -420, (i >> 1) * 820),
  ),
  ...Array.from({ length: escorts }, (_, i) =>
    sailing(
      LANDING,
      'allies',
      'screen',
      i === 0 ? 'lightCruiser' : 'usDestroyer',
      [-1500, 1500, -1500, 1500, 0][i % 5]!,
      [300, 900, 2300, 2700, -1300][i % 5]!,
    ),
  ),
];

const WILDCATS = {
  text: msg('Shoot down a Wildcat yourself'),
  late: 'more wildcats',
  from: SIGNALS,
  call: msg('He points ahead and holds up two fingers: two more Wildcats.'),
};
export const own = (shows: readonly string[]): Goal => ownVictory(WILDCATS, shows);
export const more = (after: readonly string[]): Trigger => lateOnes(WILDCATS, after);

/** Metres from a point along a heading and to the right of it. */
export function beside(
  { x, z, heading }: Pick<Course, 'x' | 'z' | 'heading'>,
  ahead: number,
  right: number,
  y: number,
) {
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  return vec(x + ahead * sin + right * cos, y, z - ahead * cos + right * sin);
}
