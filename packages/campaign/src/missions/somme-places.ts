import type { AircraftId, Side } from '@df3d/aircraft';
import { msg, vec } from '@df3d/shared';
import type { Placement } from '@df3d/sim';
import { SOMME } from '@df3d/world';
import type { FlightPlan, Spot } from '../mission/types.ts';
import { placeOn } from '../theatres/common.ts';
import { behind } from '../theatres/somme.ts';
import type { OwnVictory } from './own-victory.ts';

/**
 * Nobody had a radio in 1918: what is heard in these missions are flares, bursts of anti-aircraft
 * fire, and what the others point at.
 */
export const SIGNALS = msg('Signals');

/** So many metres south of Morlancourt, behind the trenches of a side, and over the sea. */
export const over = (side: Side, south: number, back: number, y: number): Spot => ({
  ...behind(side, south, back),
  y,
});

export const EAST = 1.45;
export const WEST = -1.65;

/** Nobody but the player wins a mission for him: one more comes when the others were faster. */
export const LONER: OwnVictory = {
  text: msg('Shoot down at least one yourself'),
  late: 'loner',
  from: SIGNALS,
  call: msg('One more, all alone. The others leave him to you.'),
};

/** The one who comes then, so many metres south of Morlancourt. */
export const loner = (side: Side, type: AircraftId, south: number): FlightPlan => ({
  group: LONER.late,
  side,
  type,
  count: 1,
  skill: 0.3,
  at: over(side, south, 5000, 2300),
  route: [over(side === 'allies' ? 'axis' : 'allies', south, 900, 2100)],
  waits: true,
});

export const spot = (name: string) => ({ ...placeOn(SOMME, name), name });
export const MARKS = ['Albert', 'Morlancourt', 'Villers-Bretonneux', 'Bertangles', 'Cappy'].map(
  spot,
);
/** What the map of the briefing shows unless a mission lies elsewhere. */
export const MAP = { ...behind('axis', 0, 1500), width: 44_000 };

/** Lorries on a road behind the front, one after the other. */
export function column(side: Side, south: number, back: number, count: number): Placement[] {
  const { x, z } = behind(side, south, back);
  return Array.from({ length: count }, (_, i) => ({
    kind: 'truck',
    side,
    group: 'column',
    position: vec(x + i * 22, 0, z + i * 6),
    heading: WEST,
  }));
}
