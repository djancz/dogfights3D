import * as THREE from 'three';
import { mirrored } from '../hollow.ts';
import { upright } from '../jet-frame.ts';
import { drawnPlan, type JetShape } from '../plans.ts';
import { surfacePiece } from '../surface.ts';
import { plate } from './jet-parts.ts';
import { bar, Bench, STEEL } from './parts.ts';

export const SIDES = [1, -1] as const;

/** Small fins below the hull. */
export function belowFins(
  b: Bench,
  edges: readonly (readonly [number, number, number])[],
  span: number,
  at: { x: number; y: number },
  lean: number,
): void {
  const plan = drawnPlan({ span, straight: true, thickness: 0.04, edges });
  for (const side of SIDES)
    b.skinned.push(
      upright(
        surfacePiece(plan, { side: 1, t0: 0, t1: 1, c0: 0, c1: 1, spanSteps: 4, chordSteps: 8 }),
        at,
        lean,
        side,
        true,
      ),
    );
}

/** Pitot tube at the tip of the nose. */
export function probe(b: Bench, y: number, from: number, to: number): void {
  const middle = to + (from - to) * 0.55;
  b.add(0x9a9e9e, bar({ x: 0, y, z: from }, { x: 0, y, z: middle }, 0.032, 0.02));
  b.add(STEEL, bar({ x: 0, y, z: middle }, { x: 0, y, z: to }, 0.012, 0.008));
}

/** Blade aerial standing on (or hanging from) the hull. */
export const aerial = (x: number, y: number, z: number, high: number): THREE.BufferGeometry =>
  plate(
    [
      [x, y, z],
      [x, y, z + 0.24],
      [x, y + high, z + 0.3],
      [x, y + high, z + 0.18],
    ],
    0.018,
  );

/** A ramp inside of an intake, hinged at its upper lip, with these half widths and this fall. */
export function ramps(
  b: Bench,
  h: JetShape['intakes'][number],
  wide: number,
  fall: number,
  long: number,
  colour: number,
): void {
  const lip = h.stations[0]!;
  const top = h.y + lip.top - 0.06;
  const ramp = plate(
    [
      [h.x - wide, top, lip.z + 0.1],
      [h.x + wide, top, lip.z + 0.1],
      [h.x + wide, top - fall, lip.z + long],
      [h.x - wide, top - fall, lip.z + long],
    ],
    0.025,
  );
  b.add(colour, ramp, mirrored(ramp.clone()));
}
