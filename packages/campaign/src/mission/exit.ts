import type { Side } from '@df3d/aircraft';
import type { Ground } from '@df3d/world';
import type { Spot } from './types.ts';

/** Share of the map after which somebody counts as gone; bots turn back or leave there as well. */
const EDGE = 0.93;
/** Height (m) of the mark that shows the way out. */
const HEIGHT = 1500;

/** How far each edge lies towards the home of a side: only the way back leads out of the battle. */
function towardsHome(ground: Ground, side: Side): { x: number; z: number } {
  const heading = ground.homeward?.[side];
  return heading === undefined ? { x: 0, z: 0 } : { x: Math.sin(heading), z: -Math.cos(heading) };
}

/** Somebody has left the battlefield on the side where home is. */
export function outThere(ground: Ground, side: Side, at: { x: number; z: number }): boolean {
  const home = towardsHome(ground, side);
  return (
    at.x * Math.sign(home.x) > ground.halfWidth * EDGE ||
    at.z * Math.sign(home.z) > ground.halfDepth * EDGE
  );
}

/** The nearest place where a side without an airfield leaves the map on its way home. */
export function wayOut(ground: Ground, side: Side, at: { x: number; z: number }): Spot {
  const home = towardsHome(ground, side);
  // A little farther out than needed, so that whoever flies to the mark gets there.
  const edge = (way: number, half: number): number =>
    way === 0 ? Infinity : Math.sign(way) * half * (EDGE + 0.02);
  const x = edge(home.x, ground.halfWidth);
  const z = edge(home.z, ground.halfDepth);
  return Math.abs(x - at.x) < Math.abs(z - at.z)
    ? { x, y: HEIGHT, z: at.z }
    : { x: at.x, y: HEIGHT, z };
}
