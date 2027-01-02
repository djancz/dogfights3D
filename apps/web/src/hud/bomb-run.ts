import { AIRCRAFT } from '@df3d/aircraft';
import type { Vec3 } from '@df3d/shared';
import type { Plane } from '@df3d/sim';
import type { GroundMark } from './targets.ts';

/** What the bomb aimer tells the pilot: when to let go, and how far the bombs would fall beside. */
export interface BombRun {
  /** Seconds until the bombs have to go; a little below zero just after that. */
  seconds: number;
  /** Metres by which they would miss to the left (negative) or to the right of the target. */
  aside: number;
  goal: GroundMark;
}

/** Longer than this (s) before the release nobody looks through the bombsight. */
const EARLY = 240;
/** The aimer waits so long (s) after the right moment before he gives the target up. */
const LATE = 2.5;

/**
 * Bombs fall far ahead of a bomber that flies high, out of sight below its nose. This compares the
 * place where they would fall now with the targets along the way.
 */
export function bombRun(
  own: Plane,
  impact: Vec3 | null,
  marks: readonly GroundMark[],
): BombRun | null {
  if (AIRCRAFT[own.type].role !== 'bomber' || !impact || own.grounded) return null;
  const { x: vx, z: vz } = own.flight.velocity;
  const speed = Math.hypot(vx, vz);
  if (speed < 40) return null;
  let best: BombRun | null = null;
  let least = Infinity;
  for (const goal of marks) {
    const dx = goal.at.x - impact.x;
    const dz = goal.at.z - impact.z;
    const seconds = (dx * vx + dz * vz) / speed / speed;
    // Where they fall, seen from the target.
    const aside = (dx * vz - dz * vx) / speed;
    if (seconds < -LATE || seconds > EARLY) continue;
    // A target far off the way is meant only when there is no better one.
    const cost = Math.abs(seconds) * speed + 4 * Math.abs(aside);
    if (cost < least) {
      least = cost;
      best = { seconds, aside, goal };
    }
  }
  return best;
}
