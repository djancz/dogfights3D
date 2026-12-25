import type { Side } from '@df3d/aircraft';
import { msg, vec } from '@df3d/shared';
import type { Placement } from '@df3d/sim';
import { SOMME } from '@df3d/world';
import type { Spot } from '../mission/types.ts';
import { placeOn } from '../theatres/common.ts';
import { behind } from '../theatres/somme.ts';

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
