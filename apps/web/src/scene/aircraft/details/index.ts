import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import type { Shape } from '../plans.ts';
import { buildBetty } from './betty.ts';
import { buildMesserschmitt } from './bf109.ts';
import { buildGustav } from './bf109g.ts';
import { buildDauntless } from './dauntless.ts';
import { tailWheel } from './gear.ts';
import { buildHeinkel } from './he111.ts';
import { buildMustang } from './mustang.ts';
import { Bench, FRAME, pilot, type Trim } from './parts.ts';
import { buildSpitfire } from './spitfire.ts';
import { buildWildcat } from './wildcat.ts';
import { buildZero } from './zero.ts';

const BUILDERS: Record<AircraftId, (b: Bench, shape: Shape) => void> = {
  spitfire1a: buildSpitfire,
  bf109e4: buildMesserschmitt,
  he111h3: buildHeinkel,
  mustang3: buildMustang,
  bf109g6: buildGustav,
  f4f4: buildWildcat,
  a6m2: buildZero,
  sbd3: buildDauntless,
  g4m1: buildBetty,
};

/** Parts that wear the livery, parts in plain colours, and the man at the stick. */
export function details(id: AircraftId, shape: Shape): Bench & { crew: Trim[] } {
  const b = new Bench();
  BUILDERS[id](b, shape);
  if (!AIRCRAFT[id].gear.tailRetracts) b.plain.push(...tailWheel(id));
  return Object.assign(b, { crew: pilot(shape.eye, FRAME) });
}
