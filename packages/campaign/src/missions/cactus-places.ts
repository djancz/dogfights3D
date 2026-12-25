import { msg } from '@df3d/shared';
import type { Placement } from '@df3d/sim';
import { GUADALCANAL } from '@df3d/world';
import type { Goal, Spot, Test, Trigger } from '../mission/types.ts';
import { placeOn, sailing, type Course } from '../theatres/common.ts';
import { HENDERSON } from '../theatres/guadalcanal.ts';

/** What the airfield on Guadalcanal was called on the radio. */
export const CACTUS = msg('Cactus');

/** Headings towards Rabaul and back from there. */
export const NORTH_WEST = (310 * Math.PI) / 180;
export const SOUTH_EAST = (130 * Math.PI) / 180;

/** So many metres from Henderson Field towards Rabaul and to the right of that line, over the sea. */
export function out(metres: number, right: number, y: number): Spot {
  const sin = Math.sin(NORTH_WEST);
  const cos = Math.cos(NORTH_WEST);
  return {
    x: HENDERSON.x + metres * sin + right * cos,
    y,
    z: HENDERSON.z - metres * cos + right * sin,
  };
}

export const spot = (name: string) => ({ ...placeOn(GUADALCANAL, name), name });
export const MARKS = ['Henderson Field', 'Savo', 'Tulagi', 'Tassafaronga', 'Cape Esperance'].map(
  spot,
);
/** What the map of the briefing shows unless a mission lies elsewhere. */
export const MAP = { x: -8000, z: -3000, width: 62_000 };

/** The ships off the beach of Tassafaronga that did not wait for the night to unload. */
export const BEACH: Course = { x: -16_600, z: 1900, heading: 2.2, speed: 0 };
export const unloading = (destroyers: number): Placement[] => [
  ...[0, 520, 1080].flatMap((back, i) => [
    sailing(BEACH, 'axis', 'transports', 'transport', 190, back),
    ...(i < 2 ? [sailing(BEACH, 'axis', 'transports', 'transport', -260, back + 240)] : []),
  ]),
  ...[500, -900]
    .slice(0, destroyers)
    .map((back) => sailing(BEACH, 'axis', 'screen', 'fleetDestroyer', -1500, back)),
];

/** Hiei on the morning after the night battle: her rudder is jammed, and others circle around her. */
export const HIEI: Course = { x: -15_000, z: -24_000, heading: 5.2, speed: 2.5 };
export const crippled = (destroyers: number): Placement[] => [
  sailing(HIEI, 'axis', 'hiei', 'battleship', 0, 0),
  ...Array.from({ length: destroyers }, (_, i) => {
    const a = 0.7 + (i * Math.PI * 2) / destroyers;
    return sailing(
      HIEI,
      'axis',
      'screen',
      'fleetDestroyer',
      Math.sin(a) * 1300,
      -Math.cos(a) * 1300,
    );
  }),
];

/** The convoy of November on its way through the passage between Savo and Cape Esperance. */
export const PASSAGE: Course = { x: -28_500, z: -15_500, heading: 2.15, speed: 5.6 };
export const convoy = (transports: number, destroyers: number): Placement[] => [
  ...Array.from({ length: transports }, (_, i) =>
    sailing(PASSAGE, 'axis', 'transports', 'transport', i % 2 ? 360 : -360, (i >> 1) * 760),
  ),
  ...Array.from({ length: destroyers }, (_, i) =>
    sailing(
      PASSAGE,
      'axis',
      'screen',
      'fleetDestroyer',
      [0, -1250, 1250, 0][i % 4]!,
      [-1000, 700, 900, 2900][i % 4]!,
    ),
  ),
];

const OWN: Test = { kind: 'victories', group: 'player', count: 1 };
const TRIED: Test = { kind: 'hits', group: 'player', count: 1 };
const NONE_LEFT: Test = { kind: 'out', group: 'more zeros' };

/**
 * A victory nobody else can win for the player. When the others have dealt with all Zeros before
 * him, two more come, see `more`; when those are gone as well, it is enough to have hit one.
 */
export const own = (shows: readonly string[]): Goal => ({
  id: 'own',
  text: msg('Shoot down a Zero yourself'),
  needed: true,
  done: { kind: 'any', of: [OWN, { kind: 'all', of: [NONE_LEFT, TRIED] }] },
  lost: { kind: 'all', of: [NONE_LEFT, { kind: 'not', test: TRIED }] },
  shows: [...shows, 'more zeros'],
});
export const more = (after: readonly string[]): Trigger => ({
  when: {
    kind: 'all',
    of: [...after.map((group): Test => ({ kind: 'out', group })), { kind: 'not', test: OWN }],
  },
  enter: ['more zeros'],
  radio: { from: CACTUS, text: msg('Two more Zeros from the north-west. Those are for you.') },
});
