import type { TargetId } from '@df3d/aircraft';
import { msg } from '../i18n.ts';

/** What the player reads about things on the ground and at sea; translated where it is shown. */
export const THING_NAMES: Record<TargetId, string> = {
  steamer: msg('Steamer'),
  destroyer: msg('Destroyer'),
  mast: msg('Radar mast'),
  radarHut: msg('Radar station'),
  balloon: msg('Barrage balloon'),
  locomotive: msg('Locomotive'),
  wagon: msg('Wagon'),
  truck: msg('Lorry'),
  hangar: msg('Hangar'),
  fuelStore: msg('Fuel store'),
  parkedPlane: msg('Parked aircraft'),
  parkedJet: msg('Parked aircraft'),
  ramp: msg('Launching ramp'),
  flyingBomb: msg('Flying bomb'),
  heavyGun: msg('Heavy anti-aircraft gun'),
  mediumGun: msg('Anti-aircraft gun'),
  lightGun: msg('Light anti-aircraft gun'),
  kiteBalloon: msg('Observation balloon'),
  tentHangar: msg('Tent hangar'),
  archie: msg('Anti-aircraft gun'),
  gunPost: msg('Machine gun post'),
  transport: msg('Transport'),
  fleetDestroyer: msg('Destroyer'),
  battleship: msg('Battleship'),
  tent: msg('Tent'),
  supplies: msg('Supplies'),
};
