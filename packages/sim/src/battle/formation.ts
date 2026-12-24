import { vec, type Vec3 } from '@df3d/shared';

/**
 * Place of the n-th aircraft of a group beside its leader, in his axes: x right, y up, z behind.
 * Fighters fly a loose finger-four, bombers close together.
 */
export function formationPlace(n: number, bomber: boolean): Vec3 {
  const rank = Math.ceil(n / 2);
  const side = rank * (n % 2 ? 1 : -1);
  const gap = bomber ? 48 : 95;
  return vec(side * gap, side * (bomber ? 6 : 18), rank * gap * 0.75);
}
