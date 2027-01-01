import { normalize, quat, rotate, vec } from '@df3d/shared';
import type { PilotCommand } from '@df3d/sim';
import type { PlaneView } from './session.ts';

/** Throttle (0…1) for flying straight on. */
const CRUISE = 0.85;

/**
 * Straight on and level while the player has a menu open in an online battle. On the ground the
 * aircraft stands still, unless it rolls to take off already: with a closed throttle it would leave
 * the deck of a carrier too slowly and fall into the sea.
 */
export function handsOff(c: PilotCommand, own: PlaneView | undefined): void {
  const nose = rotate(vec(), own?.attitude ?? quat(), vec(0, 0, -1));
  const open = own?.plane.flight.throttle ?? 0;
  c.aim = normalize(vec(), vec(nose.x, 0.02, nose.z));
  c.pitch = c.roll = c.yaw = 0;
  c.throttle = own?.plane.grounded && open < 0.5 ? 0 : Math.max(CRUISE, open);
  c.boost = c.brakes = c.firePrimary = c.fireSecondary = c.dropBomb = c.bailOut = false;
  c.launch = c.cycle = c.decoy = false;
}
