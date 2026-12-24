import type { AircraftId } from '@df3d/aircraft';
import type { Shape } from '../shapes.ts';
import { buildMesserschmitt } from './bf109.ts';
import { tailWheel } from './gear.ts';
import { buildHeinkel } from './he111.ts';
import { Bench, FRAME, pilot, type Trim } from './parts.ts';
import { buildSpitfire } from './spitfire.ts';

const BUILDERS: Record<AircraftId, (b: Bench, shape: Shape) => void> = {
  spitfire1a: buildSpitfire,
  bf109e4: buildMesserschmitt,
  he111h3: buildHeinkel,
};

/** Parts that wear the livery, parts in plain colours, and the man at the stick. */
export function details(id: AircraftId, shape: Shape): Bench & { crew: Trim[] } {
  const b = new Bench();
  BUILDERS[id](b, shape);
  b.plain.push(...tailWheel(id));
  return Object.assign(b, { crew: pilot(shape.eye, FRAME) });
}
