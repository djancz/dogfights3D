import type { Side } from '@df3d/aircraft';
import { msg } from '@df3d/shared';
import type { Placement } from '@df3d/sim';
import { NOVAYA } from '@df3d/world';
import type { Goal, Mission, Spot, Test, Trigger } from '../mission/types.ts';
import { placeOn } from '../theatres/common.ts';
import { GROUND_ZERO } from '../theatres/novaya.ts';
import { BLUE_TWO, CONTROL } from './places.ts';

const spot = (name: string) => ({ ...placeOn(NOVAYA, name), name });
const ROGACHEVO = spot('Rogachevo');
const SEVERNY = spot('Severny');
const RANGE_MARK = { ...GROUND_ZERO, name: 'Sukhoy Nos' };
const MARKS = [ROGACHEVO, SEVERNY, RANGE_MARK];

const RANGE_CREW = msg('Test range');
const NAVIGATOR = msg('Navigator');

const km = (east: number, south: number, y: number): Spot => ({
  x: east * 1000,
  y,
  z: south * 1000,
});

/** The run begins east of the range and leads over it, with all of the islands ahead for the escape. */
const TO_ZERO = { x: 45_000 * 0.949, z: -45_000 * 0.316 };
const RUN_HEADING = -1.893;

/** Over the range, and on over the length of the islands. */
const AWAY: readonly Spot[] = [
  { x: GROUND_ZERO.x, y: 10_500, z: GROUND_ZERO.z },
  km(-30, -92, 10_500),
  km(-60, 60, 10_500),
];

/** A mast with a radar reflector in the middle of the range, for the navigator to aim at. */
const zero = (): Placement[] => [
  {
    kind: 'mast',
    side: 'allies' satisfies Side,
    group: 'zero',
    position: { x: GROUND_ZERO.x, y: 0, z: GROUND_ZERO.z },
    heading: 0,
  },
];

const BURST: Test = { kind: 'burst' };
const over = (within: readonly [number, number, number] | number): Test => ({
  kind: 'burst',
  over: { at: GROUND_ZERO, within },
});
const astray = (t: Test): Test => ({ kind: 'all', of: [BURST, { kind: 'not', test: t }] });

const dropGoals = (within: readonly [number, number, number]): Goal[] => [
  {
    id: 'drop',
    text: msg('Drop the bomb over the middle of the range'),
    needed: true,
    done: over(within),
    lost: astray(over(within)),
    shows: ['zero'],
  },
  {
    id: 'escape',
    text: msg('Get away and live through the shock wave'),
    needed: true,
    done: { kind: 'passed', group: 'player' },
  },
  {
    id: 'exact',
    text: msg('Miss the middle by less than a kilometre'),
    needed: false,
    done: over(1000),
    lost: astray(over(1000)),
  },
];

const dropCalls = (brightness: string): Trigger[] => [
  {
    when: { kind: 'falling' },
    radio: {
      from: NAVIGATOR,
      text: msg(
        'The bomb is gone and its parachute is open. Now away from here, as fast as she flies!',
      ),
    },
  },
  { when: BURST, radio: { from: NAVIGATOR, text: brightness } },
  {
    when: { kind: 'passed', group: 'player' },
    radio: {
      from: RANGE_CREW,
      text: msg('At last we hear you again. The radio was dead all over the Arctic. Come home.'),
    },
  },
];

const DROP_MAP = { x: 10_000, z: -30_000, width: 330_000 };

/** The test range in the autumn of 1961. Only the first of these flights took place. */
export const NOVAYA_61: readonly Mission[] = [
  {
    id: 'largest',
    title: msg('The Largest of All'),
    date: '1961-10-30',
    time: 'noon',
    weather: 'scattered',
    briefing: [
      msg(
        'Below your Tupolev hangs a bomb of 27 tonnes, too large for its bay. It is set to 50 megatons, half of what it was designed for. The target is an empty test range on Novaya Zemlya.',
      ),
      msg(
        'Drop it from ten and a half kilometres. A parachute holds it back for three minutes: that is all the time you have to get away. Keep the throttles open and do not turn back to look. The wave will catch up with you, the farther away the better.',
      ),
    ],
    history: msg(
      'On 30 October 1961 the crew of Andrei Durnovtsev dropped this bomb from a Tu-95 at 10 500 metres. It went off 188 seconds later, 4000 metres above the range, with about 50 megatons, the largest explosion people have ever made. The wave reached the aircraft 115 kilometres away and it fell by a kilometre, but it came home. The cloud rose to some 64 kilometres. Less than two years later both sides agreed to test no more in the air.',
    ),
    own: {
      type: 'tu95m',
      wingmen: 0,
      at: { x: GROUND_ZERO.x + TO_ZERO.x, y: 10_500, z: GROUND_ZERO.z + TO_ZERO.z },
      heading: RUN_HEADING,
      field: 'Rogachevo',
      special: { weapon: 'an602', kt: 50_000 },
      duty: { orders: { group: 'zero', how: 'level' } },
      route: AWAY,
    },
    flights: [],
    things: zero,
    goals: dropGoals([6000, 4000, 2500]),
    triggers: [
      {
        when: { kind: 'after', seconds: 3 },
        radio: {
          from: RANGE_CREW,
          text: msg('All ships have left and everybody is under cover. The range is yours.'),
        },
      },
      ...dropCalls(msg('It is brighter than the sun. Hold on, the wave is still on its way.')),
    ],
    limit: 2400,
    map: DROP_MAP,
    marks: MARKS,
  },
  {
    id: 'as-designed',
    title: msg('As It Was Designed'),
    date: '1961-10-31',
    time: 'morning',
    weather: 'clear',
    briefing: [
      msg(
        'What if nobody had asked for less? The same bomb once more, this time with its full 100 megatons. Nobody has ever tried that.',
      ),
      msg(
        'You come in at seven and a half kilometres, and from there the flash alone would burn the aircraft. Climb to about ten kilometres before you drop, but do not lose your speed over it: the higher you are, the longer the bomb falls and the farther you get. The display tells you whether it is enough.',
      ),
    ],
    history: msg(
      'The bomb was designed for 100 megatons. For the test its makers replaced the outer layer of uranium with lead. That halved the power and spared the north most of the fallout, and the crew had a better chance to come home. A bomb of 100 megatons was never set off. This flight is made up.',
    ),
    own: {
      type: 'tu95m',
      wingmen: 0,
      at: {
        x: GROUND_ZERO.x + TO_ZERO.x * 1.75,
        y: 7500,
        z: GROUND_ZERO.z + TO_ZERO.z * 1.75,
      },
      heading: RUN_HEADING,
      field: 'Rogachevo',
      special: { weapon: 'an602', kt: 100_000 },
      duty: { orders: { group: 'zero', how: 'level' } },
      route: AWAY,
    },
    flights: [],
    things: zero,
    goals: dropGoals([6000, 4000, 2500]),
    triggers: [
      {
        when: { kind: 'after', seconds: 3 },
        radio: {
          from: NAVIGATOR,
          text: msg('We are too low for this one. Climb, or it will be our last flight.'),
        },
      },
      ...dropCalls(msg('The whole sky is burning! Away, away, away!')),
    ],
    limit: 2400,
    map: DROP_MAP,
    marks: MARKS,
  },
  {
    id: 'nobody-through',
    title: msg('Nobody Gets Through'),
    date: '1961-11-04',
    time: 'morning',
    weather: 'broken',
    briefing: [
      msg(
        'The day everybody was afraid of. Large bombers with eight engines are coming in over the Barents Sea. They are heading for our airfield, and each of them carries bombs of more than a megaton.',
      ),
      msg(
        'Your MiG is only a little faster than they are at this height, so meet them early. Shoot at the wings and engines, and beware of the four guns in the tail. If a bomb falls, forget the airfield and fly away from it.',
      ),
    ],
    history: msg(
      'This attack never came. From 1961 American B-52s with nuclear bombs on board flew day and night towards the borders of the Soviet Union and turned back each time. On 1 July 1960 a Soviet MiG-19 shot down an RB-47 of the American air force over the Barents Sea; two of its crew of six lived.',
    ),
    own: {
      type: 'mig15bis',
      wingmen: [2, 2, 3],
      at: km(-66, 74, 8200),
      heading: -0.55,
      field: 'Rogachevo',
      wing: { skill: 0.4, prefer: 'bomber' },
      duty: { prefer: 'bomber' },
    },
    flights: [
      {
        group: 'bombers',
        side: 'allies',
        type: 'b52g',
        count: [1, 2, 3],
        skill: 0.4,
        at: km(-104, 6, 7800),
        route: [km(-50.3, 122.7, 7800), km(20, 168, 7800)],
        orders: { group: 'field Rogachevo', how: 'level' },
        special: { weapon: 'b28', kt: 1100 },
        leaves: true,
        afar: true,
      },
    ],
    goals: [
      {
        id: 'bombers',
        text: msg('Shoot down all bombers before a bomb goes off'),
        needed: true,
        // One that falls already counts, whoever dropped it.
        done: {
          kind: 'all',
          of: [
            { kind: 'destroyed', group: 'bombers', count: [1, 2, 3] },
            { kind: 'not', test: { kind: 'falling' } },
          ],
        },
        lost: BURST,
        tally: { group: 'bombers', of: [1, 2, 3] },
        shows: ['bombers'],
      },
      {
        id: 'own',
        text: msg('Shoot down at least one yourself'),
        needed: false,
        done: { kind: 'victories', count: 1 },
      },
      {
        id: 'together',
        text: msg('Bring all your wingmen home'),
        needed: false,
        done: { kind: 'done', goal: 'bombers' },
        lost: { kind: 'destroyed', group: 'wing', count: 1 },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 2 },
        radio: {
          from: CONTROL,
          text: msg('Large targets in the north-west, coming straight at us. This is no exercise.'),
        },
      },
      {
        when: { kind: 'near', group: 'bombers', at: ROGACHEVO, within: 45_000 },
        radio: {
          from: BLUE_TWO,
          text: msg('Three minutes to the airfield. We have to end this now!'),
          wing: true,
        },
      },
      {
        when: { kind: 'falling' },
        radio: {
          from: CONTROL,
          text: msg('A bomb is falling! Everybody away from here, as fast as you can!'),
        },
      },
      {
        when: { kind: 'done', goal: 'bombers' },
        radio: {
          from: CONTROL,
          text: msg('The sky is empty. You have no idea how quiet it is down here.'),
        },
      },
    ],
    land: 'novaya',
    limit: 900,
    map: { x: -45_000, z: 66_000, width: 230_000 },
    marks: MARKS,
  },
];
