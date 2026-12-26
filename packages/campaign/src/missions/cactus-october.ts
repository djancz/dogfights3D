import { msg } from '@df3d/shared';
import { scaled, type Mission } from '../mission/types.ts';
import {
  BEACH,
  CACTUS,
  convoy,
  crippled,
  HIEI,
  MARKS,
  more,
  out,
  own,
  PASSAGE,
  spot,
  unloading,
} from './cactus-places.ts';
import { HENDERSON } from '../theatres/guadalcanal.ts';
import { BLUE_THREE, BLUE_TWO } from './places.ts';

/** The last four missions of the marines on Guadalcanal, October and November 1942. */
export const CACTUS_OCTOBER: readonly Mission[] = [
  {
    id: 'what-still-flies',
    title: msg('What Still Flies'),
    date: '1942-10-15',
    time: 'dawn',
    weather: 'scattered',
    briefing: [
      msg(
        'Two battleships shelled us the night before last, and cruisers came last night. Your Wildcat has burned with most of the others. A few Dauntlesses can still fly, two of them without a crew, so today you fly one of those.',
      ),
      msg(
        'Ships are unloading troops at Tassafaronga, in daylight and in sight of our beach. The petrol in your tanks was drained from wrecks. Climb over the sea, open the dive brakes above them and put your bomb on a transport. Whoever comes back gets another bomb.',
      ),
    ],
    history: msg(
      'In the night to 14 October 1942 the battleships Kongo and Haruna fired more than nine hundred heavy shells at Henderson Field and destroyed 48 of its 90 aircraft. Six transports came to Tassafaronga the next midnight. On 15 October everything that could still fly attacked them, with petrol drained from wrecks, and three of the six were lost.',
    ),
    own: {
      type: 'sbd3',
      wingmen: [3, 2, 2],
      at: { x: -8000, y: 3300, z: -1500 },
      heading: 4.9,
      field: 'Fighter One',
      high: true,
      bombs: true,
      wing: { bombs: true },
      duty: { orders: { group: 'transports', how: 'dive', runs: 0 } },
    },
    flights: [
      {
        group: 'cover',
        side: 'axis',
        type: 'a6m2',
        count: [1, 1, 2],
        skill: 0.35,
        at: out(30_000, 3000, 3200),
        route: [
          { x: BEACH.x + 1500, y: 2800, z: BEACH.z - 3000 },
          { x: BEACH.x - 4000, y: 2800, z: BEACH.z - 5000 },
        ],
        prefer: 'bomber',
        waits: true,
      },
    ],
    things: (_, level) => unloading(scaled([1, 2, 2], level)),
    goals: [
      {
        id: 'transports',
        text: msg('Sink a transport off Tassafaronga'),
        needed: true,
        done: { kind: 'destroyed', group: 'transports', count: 1 },
        shows: ['transports'],
      },
      {
        id: 'three',
        text: msg('Sink three of them'),
        needed: false,
        done: { kind: 'destroyed', group: 'transports', count: 3 },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 1 },
        radio: {
          from: CACTUS,
          text: msg('There is just enough petrol for the way there and back. Good luck.'),
        },
      },
      {
        when: { kind: 'near', group: 'player', at: BEACH, within: 7800 },
        radio: { from: BLUE_TWO, text: msg('There they lie, as if we were not here at all.') },
      },
      {
        // The others go in with the leader, not without him.
        when: { kind: 'near', group: 'player', at: BEACH, within: 3600 },
        orders: { group: 'wing', orders: { group: 'transports', how: 'dive', runs: 0 } },
        radio: {
          from: BLUE_TWO,
          text: msg('Right behind you, Leader. Brakes open, and down we go.'),
        },
      },
      {
        when: { kind: 'near', group: 'player', at: BEACH, within: 7000 },
        enter: ['cover'],
      },
      {
        when: { kind: 'near', group: 'cover', at: BEACH, within: 9000 },
        radio: {
          from: BLUE_THREE,
          text: msg('A Zero from the north! Gunners, keep your eyes open!'),
        },
      },
      {
        when: { kind: 'destroyed', group: 'transports', count: 1 },
        radio: { from: CACTUS, text: msg('We see the smoke from here. The whole beach sees it!') },
      },
      {
        when: { kind: 'done', goal: 'transports' },
        radio: {
          from: CACTUS,
          text: msg('Bring the aircraft back in one piece, we have hardly any others.'),
        },
      },
    ],
    limit: 1200,
    map: { x: -8000, z: 3500, width: 44_000 },
    marks: [
      spot('Henderson Field'),
      spot('Tassafaronga'),
      { x: BEACH.x, z: BEACH.z, name: msg('Transports') },
    ],
  },
  {
    id: 'dugout-sunday',
    title: msg('Dugout Sunday'),
    date: '1942-10-25',
    time: 'noon',
    weather: 'broken',
    briefing: [
      msg(
        'It rained all night and the grass strip was a swamp until now. Since morning Zeros have been circling over us and waiting for the first Wildcat that gets stuck. Everybody else sits in the dugouts.',
      ),
      msg(
        'The ground will just bear you. Get off, drive the Zeros away and stay close: bombers are to follow. If your ammunition runs low between the two, land and let the crews load it again.',
      ),
    ],
    history: msg(
      'On Sunday 25 October 1942 rain had turned the fighter strip to mud, and Japanese aircraft came over Guadalcanal in six waves from morning to evening. When the ground had dried a little, the Wildcats took off again. Those who spent the day in shelters gave it its name.',
    ),
    own: {
      type: 'f4f4',
      wingmen: [3, 3, 2],
      at: out(500, 500, 1500),
      heading: 1.2,
      field: 'Fighter One',
      scramble: true,
    },
    flights: [
      {
        group: 'first wave',
        side: 'axis',
        type: 'a6m2',
        count: [1, 2, 2],
        skill: 0.34,
        at: out(17_000, 1500, 2000),
        route: [out(2500, 1500, 1800), out(3500, -2000, 1900)],
      },
      {
        group: 'bombers',
        side: 'axis',
        type: 'g4m1',
        count: [3, 5, 5],
        skill: 0.45,
        at: out(26_000, -500, 2700),
        route: [out(0, 0, 2700), out(-5000, -4500, 2700), out(20_000, -13_000, 2700)],
        bombs: true,
        orders: { group: 'field Henderson Field', how: 'level' },
        leaves: true,
        waits: true,
      },
      {
        group: 'escort',
        side: 'axis',
        type: 'a6m2',
        count: [0, 1, 1],
        skill: 0.42,
        at: out(26_400, 0, 3100),
        route: [out(0, 0, 3100)],
        escorts: 'bombers',
        waits: true,
      },
    ],
    goals: [
      {
        id: 'first',
        text: msg('Drive away the Zeros over the airfield'),
        needed: true,
        done: { kind: 'for', seconds: 4, test: { kind: 'out', group: 'first wave' } },
        shows: ['first wave'],
      },
      {
        id: 'bombers',
        text: msg('Shoot down bombers'),
        needed: true,
        done: { kind: 'destroyed', group: 'bombers', count: [1, 2, 2] },
        lost: { kind: 'out', group: 'bombers' },
        tally: { group: 'bombers', of: [1, 2, 2] },
        shows: ['bombers'],
      },
      {
        id: 'nobody',
        text: msg('Lose none of your flight all day'),
        needed: false,
        done: {
          kind: 'all',
          of: [
            { kind: 'done', goal: 'first' },
            { kind: 'done', goal: 'bombers' },
          ],
        },
        lost: { kind: 'destroyed', group: 'wing', count: 1 },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 1 },
        radio: {
          from: CACTUS,
          text: msg('Go now, while they are at the far end! Keep her straight!'),
        },
      },
      {
        when: { kind: 'done', goal: 'first' },
        radio: {
          from: CACTUS,
          text: msg('Quiet for the moment. You have a few minutes to land and load.'),
        },
      },
      {
        when: {
          kind: 'any',
          of: [
            { kind: 'for', seconds: 150, test: { kind: 'done', goal: 'first' } },
            { kind: 'after', seconds: 480 },
          ],
        },
        enter: ['bombers', 'escort'],
        radio: {
          from: CACTUS,
          text: msg('Here they come: bombers from the north-west, nine thousand feet.'),
        },
      },
      {
        when: { kind: 'near', group: 'bombers', at: HENDERSON, within: 3500 },
        radio: { from: CACTUS, text: msg('Everybody into the dugouts!') },
      },
      {
        when: { kind: 'done', goal: 'bombers' },
        radio: {
          from: CACTUS,
          text: msg('What a Sunday. Come home, there is even something left to eat.'),
        },
      },
    ],
    limit: 1300,
    map: { x: -5000, z: 1500, width: 50_000 },
    marks: MARKS,
  },
  {
    id: 'hiei',
    title: msg('The Crippled Giant'),
    date: '1942-11-13',
    time: 'morning',
    weather: 'broken',
    briefing: [
      msg(
        'Last night ships fought in the Sound at pistol range. One of the two battleships that were to shell us is still there, north of Savo. She steers in circles, and her fighters come all the way from a carrier to protect her.',
      ),
      msg(
        'The Dauntlesses go for her with everything we have. Stay with them until their bombs have fallen. The Zeros are your business, the guns are nobody’s: keep away from them.',
      ),
    ],
    history: msg(
      'The battleship Hiei was crippled in the night battle of 13 November 1942. Aircraft from Henderson Field and from the carrier Enterprise attacked her all day long. In the evening her crew left her and she sank, the first Japanese battleship that the United States Navy sank in the war.',
    ),
    own: {
      type: 'f4f4',
      wingmen: [3, 2, 2],
      at: { x: -8500, y: 4300, z: -11_500 },
      heading: 5.8,
      field: 'Fighter One',
      high: true,
      wing: { prefer: 'fighter' },
      duty: { prefer: 'fighter' },
    },
    flights: [
      {
        group: 'dauntless',
        side: 'allies',
        type: 'sbd3',
        count: [5, 4, 4],
        skill: 0.55,
        at: { x: -8000, y: 3700, z: -12_300 },
        route: [{ x: HIEI.x, y: 3700, z: HIEI.z }],
        bombs: true,
        orders: { group: 'hiei', how: 'dive', runs: 0, thenHome: true },
      },
      {
        group: 'zeros',
        side: 'axis',
        type: 'a6m2',
        count: [2, 4, 4],
        skill: 0.45,
        at: { x: HIEI.x - 5500, y: 4400, z: HIEI.z - 3500 },
        route: [
          { x: HIEI.x + 1500, y: 4200, z: HIEI.z + 3000 },
          { x: HIEI.x - 3000, y: 4300, z: HIEI.z },
        ],
        prefer: 'bomber',
      },
      {
        group: 'more zeros',
        side: 'axis',
        type: 'a6m2',
        count: 2,
        skill: 0.36,
        at: { x: HIEI.x - 11_000, y: 4200, z: HIEI.z - 4000 },
        route: [{ x: HIEI.x, y: 3400, z: HIEI.z + 2500 }],
        waits: true,
      },
    ],
    things: (_, level) => crippled(scaled([2, 3, 5], level)),
    goals: [
      {
        id: 'dauntless',
        text: msg('Protect the Dauntlesses until their bombs have fallen'),
        needed: true,
        done: { kind: 'for', seconds: 3, test: { kind: 'spent', group: 'dauntless' } },
        lost: { kind: 'destroyed', group: 'dauntless', count: [4, 3, 2] },
        tally: { group: 'dauntless', of: [4, 3, 2] },
        shows: ['zeros'],
      },
      own(['zeros']),
      {
        id: 'all-home',
        text: msg('Lose none of the Dauntlesses to the Zeros and the guns'),
        needed: false,
        done: { kind: 'done', goal: 'dauntless' },
        lost: { kind: 'destroyed', group: 'dauntless', count: 1 },
      },
    ],
    triggers: [
      more(['zeros']),
      {
        when: { kind: 'after', seconds: 3 },
        radio: {
          from: BLUE_TWO,
          text: msg('There she is. I have never seen anything that big go round in circles.'),
        },
      },
      {
        when: { kind: 'after', seconds: 14 },
        radio: {
          from: BLUE_THREE,
          text: msg('Zeros above the ship, coming down on the Dauntlesses!'),
        },
      },
      {
        when: { kind: 'near', group: 'dauntless', at: HIEI, within: 1500 },
        radio: { from: BLUE_TWO, text: msg('They are diving. Look at all that flak!') },
      },
      {
        when: { kind: 'done', goal: 'dauntless' },
        radio: {
          from: CACTUS,
          text: msg('All bombs gone. The Dauntlesses load again, and then they go back to her.'),
        },
      },
    ],
    limit: 660,
    map: { x: -6500, z: -8500, width: 56_000 },
    marks: [...MARKS, { x: HIEI.x, z: HIEI.z, name: 'Hiei' }],
  },
  {
    id: 'eleven-ships',
    title: msg('Eleven Ships'),
    date: '1942-11-14',
    time: 'evening',
    weather: 'scattered',
    briefing: [
      msg(
        'Eleven transports are coming down the Slot with men and food for months. If they land, everything here starts again from the beginning. All day long we have flown against them, landed, loaded and flown again.',
      ),
      msg(
        'Two groups of Dauntlesses dive on them, one some minutes after the other. Keep the Zeros away from both, so do not go home with the first one. The ships shoot as well as they can: stay above their fire.',
      ),
    ],
    history: msg(
      'On 14 November 1942 aircraft from Henderson Field and from the Enterprise attacked the convoy of eleven transports from morning till dusk. Six or seven were sunk or turned back. The last four ran ashore at Tassafaronga during the night and were destroyed there. Destroyers saved most of the men, but hardly anything of what they needed to fight reached the island.',
    ),
    own: {
      type: 'f4f4',
      wingmen: [3, 2, 3],
      at: { x: -19_500, y: 3900, z: -9500 },
      heading: 5.3,
      field: 'Fighter One',
      high: true,
      wing: { prefer: 'fighter' },
      duty: { prefer: 'fighter' },
    },
    flights: [
      {
        group: 'dauntless',
        side: 'allies',
        type: 'sbd3',
        count: [5, 5, 4],
        skill: 0.55,
        at: { x: -18_500, y: 3500, z: -9200 },
        route: [{ x: PASSAGE.x, y: 3500, z: PASSAGE.z }],
        bombs: true,
        orders: { group: 'transports', how: 'dive', runs: 0, thenHome: true },
      },
      {
        group: 'second group',
        side: 'allies',
        type: 'sbd3',
        count: [5, 5, 4],
        skill: 0.55,
        at: { x: -9000, y: 3500, z: -3000 },
        route: [{ x: PASSAGE.x, y: 3500, z: PASSAGE.z }],
        bombs: true,
        orders: { group: 'transports', how: 'dive', runs: 0, thenHome: true },
        waits: true,
      },
      {
        group: 'zeros',
        side: 'axis',
        type: 'a6m2',
        count: [1, 2, 2],
        skill: 0.45,
        at: { x: PASSAGE.x - 5500, y: 4200, z: PASSAGE.z - 5000 },
        route: [
          { x: PASSAGE.x + 1500, y: 3800, z: PASSAGE.z + 1000 },
          { x: PASSAGE.x - 3000, y: 3900, z: PASSAGE.z - 3000 },
        ],
        prefer: 'bomber',
      },
      {
        group: 'late zeros',
        side: 'axis',
        type: 'a6m2',
        count: [1, 2, 2],
        skill: 0.45,
        at: { x: PASSAGE.x - 9500, y: 4400, z: PASSAGE.z - 9000 },
        route: [
          { x: PASSAGE.x + 1500, y: 3800, z: PASSAGE.z + 1000 },
          { x: PASSAGE.x - 3000, y: 3900, z: PASSAGE.z - 3000 },
        ],
        prefer: 'bomber',
        waits: true,
      },
      {
        group: 'more zeros',
        side: 'axis',
        type: 'a6m2',
        count: 2,
        skill: 0.36,
        at: { x: PASSAGE.x - 11_500, y: 4000, z: PASSAGE.z - 9000 },
        route: [{ x: PASSAGE.x, y: 3400, z: PASSAGE.z }],
        waits: true,
      },
    ],
    things: (_, level) => convoy(11, scaled([2, 2, 4], level)),
    goals: [
      {
        id: 'transports',
        text: msg('See to it that the Dauntlesses sink transports'),
        needed: true,
        done: { kind: 'destroyed', group: 'transports', count: [1, 2, 2] },
        lost: {
          kind: 'for',
          seconds: 16,
          test: {
            kind: 'all',
            of: [
              { kind: 'spent', group: 'dauntless' },
              { kind: 'spent', group: 'second group' },
            ],
          },
        },
        tally: { group: 'transports', of: [1, 2, 2] },
        shows: ['zeros', 'late zeros'],
      },
      own(['zeros', 'late zeros']),
      {
        id: 'three',
        text: msg('Three transports sunk'),
        needed: false,
        done: { kind: 'destroyed', group: 'transports', count: 3 },
      },
    ],
    triggers: [
      more(['zeros', 'late zeros']),
      {
        when: { kind: 'after', seconds: 3 },
        radio: {
          from: BLUE_TWO,
          text: msg('I count eleven. They keep their course as if nothing had happened today.'),
        },
      },
      {
        when: { kind: 'after', seconds: 20 },
        radio: {
          from: BLUE_THREE,
          text: msg('Zeros over the ships. Not many, but they have seen us.'),
        },
      },
      {
        when: { kind: 'after', seconds: 100 },
        enter: ['second group'],
        radio: { from: CACTUS, text: msg('The second group is on its way to you.') },
      },
      {
        when: { kind: 'after', seconds: 150 },
        enter: ['late zeros'],
        radio: { from: BLUE_TWO, text: msg('More of them, from the north-west!') },
      },
      {
        when: { kind: 'destroyed', group: 'transports', count: 1 },
        radio: { from: BLUE_THREE, text: msg('A hit amidships. She is breaking in two!') },
      },
      {
        when: { kind: 'done', goal: 'transports' },
        radio: {
          from: CACTUS,
          text: msg('Those will not land anybody. Come home before it gets dark.'),
        },
      },
    ],
    limit: 720,
    map: { x: -14_500, z: -3500, width: 56_000 },
    marks: [...MARKS, { x: PASSAGE.x, z: PASSAGE.z, name: msg('Convoy') }],
  },
];
