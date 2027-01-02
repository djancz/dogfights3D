import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import type { Shape } from '../plans.ts';
import { buildBetty } from './betty.ts';
import { buildAvenger, buildKate, buildVal } from './carrier.ts';
import { buildMesserschmitt } from './bf109.ts';
import { buildGustav } from './bf109g.ts';
import { flyer, openCockpit, sight } from './cockpit-1918.ts';
import { hispano, mercedes, rotary, upright, viper } from './engines-1918.ts';
import { buildDauntless } from './dauntless.ts';
import { tailWheel } from './gear.ts';
import { buildBear, buildStratofortress } from './giants.ts';
import { armament } from './guns-1918.ts';
import { buildHeinkel } from './he111.ts';
import { buildHurricane } from './hurricane.ts';
import { jetDetails } from './jets.ts';
import { buildFagot, buildSabre } from './korea.ts';
import { buildMustang } from './mustang.ts';
import { Bench, FRAME, pilot, type Trim } from './parts.ts';
import { buildCorsair, buildHayabusa, buildWuerger } from './radials.ts';
import { rigging } from './rigging.ts';
import { buildSchwalbe } from './schwalbe.ts';
import { buildSpitfire } from './spitfire.ts';
import { buildStuka } from './stuka.ts';
import { benz, observer, raf } from './two-seat.ts';
import { buildWildcat } from './wildcat.ts';
import { buildZero } from './zero.ts';

const BUILDERS: Partial<Record<AircraftId, (b: Bench, shape: Shape) => void>> = {
  spitfire1a: buildSpitfire,
  bf109e4: buildMesserschmitt,
  he111h3: buildHeinkel,
  mustang3: buildMustang,
  bf109g6: buildGustav,
  f4f4: buildWildcat,
  a6m2: buildZero,
  sbd3: buildDauntless,
  g4m1: buildBetty,
  d3a1: buildVal,
  b5n2: buildKate,
  tbf1: buildAvenger,
  hurricane1: buildHurricane,
  ju87b2: buildStuka,
  f4u1: buildCorsair,
  ki43: buildHayabusa,
  fw190a8: buildWuerger,
  me262: buildSchwalbe,
  f86f: buildSabre,
  mig15bis: buildFagot,
  b52g: buildStratofortress,
  tu95m: buildBear,
};

/** Engines that show outside of the hull, except the rotaries under their cowlings. */
const ENGINES: Partial<Record<AircraftId, (b: Bench, shape: Shape) => void>> = {
  se5a: viper,
  albatros5a: mercedes,
  spad13: hispano,
  fokker7: upright,
  re8: raf,
  dfw5: benz,
};

/** Parts that wear the livery, parts in plain colours, and the man at the stick. */
export function details(
  id: AircraftId,
  shape: Shape,
): Bench & { crew: Trim[]; screen?: ReturnType<typeof openCockpit>; rotor?: Trim[] } {
  const { engine, gear } = AIRCRAFT[id];
  if (shape.jet) return jetDetails(id, shape);
  const b = new Bench();
  if (shape.openCockpit) {
    rigging(id, shape, b);
    armament(id, b, shape);
    sight(id, b, shape);
    const screen = openCockpit(b, shape);
    const rotor =
      engine.kind !== 'jet' && engine.layout === 'rotary' ? rotary(id, shape, b) : undefined;
    ENGINES[id]?.(b, shape);
    const crew = [...flyer(shape), ...(shape.observer ? observer(b, shape) : [])];
    return Object.assign(b, { crew, screen, rotor });
  }
  BUILDERS[id]!(b, shape);
  if (!gear.tailRetracts) b.plain.push(...tailWheel(id));
  return Object.assign(b, { crew: pilot(shape.eye, FRAME) });
}
