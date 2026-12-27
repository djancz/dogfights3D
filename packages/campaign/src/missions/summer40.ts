import { msg } from '@df3d/shared';
import type { Mission } from '../mission/types.ts';
import { CONVOY } from '../theatres/dover.ts';
import { allDone, lateOnes, ownVictory } from './own-victory.ts';
import {
  BLUE_TWO,
  CONTROL,
  DOVER_TOWN,
  FOLKESTONE,
  from,
  GRIS_NEZ,
  HAWKINGE,
  RAIDER,
  RED_LEADER,
  STRAGGLER,
  SWINGATE,
  TOWNS,
} from './places.ts';

/** Six missions of the summer of 1940, all in the Spitfire. */
export const SUMMER_40: readonly Mission[] = [
  {
    id: 'patrol',
    title: msg('Morning Patrol'),
    date: '1940-07-10',
    time: 'morning',
    weather: 'scattered',
    briefing: [
      msg(
        'A lone Heinkel is flying along the coast from the north and photographs our harbours. It will turn for France as soon as it has what it came for.',
      ),
      msg(
        'Climb east from Folkestone, find it and shoot it down. Its gunners watch the sky behind them, so come in fast and do not stay there.',
      ),
    ],
    history: msg(
      'In the first days of July 1940 single aircraft scouted the ports of southern England almost every morning. Convoys and harbours were attacked soon after.',
    ),
    own: {
      type: 'spitfire1a',
      wingmen: 1,
      at: from(FOLKESTONE, 4500, 2500, 2700),
      heading: 0.95,
      field: 'Hawkinge',
      wing: { only: 'fighter' },
      duty: { prefer: 'bomber' },
    },
    flights: [
      {
        group: 'scout',
        side: 'axis',
        type: 'he111h3',
        count: 1,
        skill: 0.5,
        at: from(DOVER_TOWN, 14_500, -6500, 2600),
        route: [
          from(DOVER_TOWN, 2500, 1500, 2600),
          from(FOLKESTONE, 1500, 1800, 2600),
          from(GRIS_NEZ, -3000, -6000, 2700),
          from(GRIS_NEZ, 1500, 3000, 2700),
        ],
        leaves: true,
      },
      {
        group: 'escort',
        side: 'axis',
        type: 'bf109e4',
        count: [1, 1, 2],
        skill: 0.4,
        at: from(GRIS_NEZ, -3000, -9000, 3400),
        route: [from(FOLKESTONE, 4000, 4000, 3200), from(GRIS_NEZ, -2000, -4000, 3000)],
        waits: true,
      },
    ],
    goals: [
      {
        id: 'scout',
        text: msg('Shoot down the Heinkel'),
        needed: true,
        done: { kind: 'destroyed', group: 'scout', count: 1 },
        lost: { kind: 'through', group: 'scout', count: 1 },
        shows: ['scout'],
      },
      {
        id: 'early',
        text: msg('Do it before it reaches Folkestone'),
        needed: false,
        done: { kind: 'destroyed', group: 'scout', count: 1 },
        lost: { kind: 'near', group: 'scout', at: FOLKESTONE, within: 3200 },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 2 },
        radio: {
          from: CONTROL,
          text: msg(
            'Blue Leader, one visitor off Dover, flying south-west at eight thousand feet.',
          ),
        },
      },
      {
        when: { kind: 'near', group: 'scout', at: FOLKESTONE, within: 4200 },
        radio: { from: CONTROL, text: msg('He is over Folkestone. He will turn for home now.') },
      },
      {
        when: { kind: 'after', seconds: 210 },
        enter: ['escort'],
        radio: {
          from: CONTROL,
          text: msg('Fighters are coming out from Gris-Nez to fetch him. Hurry up.'),
        },
      },
      {
        when: { kind: 'done', goal: 'scout' },
        radio: { from: BLUE_TWO, text: msg('He is going down! Good shooting, Leader.') },
      },
    ],
    limit: 600,
    map: { x: -3000, z: -500, width: 44_000 },
    marks: [...TOWNS, { ...GRIS_NEZ, name: 'Cap Gris-Nez' }],
  },
  {
    id: 'convoy',
    title: msg('Convoy'),
    date: '1940-07-25',
    time: 'noon',
    weather: 'scattered',
    convoy: true,
    briefing: [
      msg(
        'Eight steamers with coal are passing Dover. A formation of Heinkels is forming up over Calais, and it does not come alone.',
      ),
      msg(
        'Keep the bombers away from the ships. Every bomber that turns or falls before it drops its load is worth more than one shot down later.',
      ),
    ],
    history: msg(
      'Coastal convoys carried the coal the south needed. On 25 July 1940 dive bombers fell on convoy CW8 off Dover, and fast boats came for it in the night. About eight of its 21 ships were lost.',
    ),
    own: {
      type: 'spitfire1a',
      wingmen: 3,
      at: from(DOVER_TOWN, 2000, 5500, 3300),
      heading: 2.0,
      field: 'Hawkinge',
      wing: { prefer: 'fighter' },
      duty: { prefer: 'bomber' },
    },
    flights: [
      {
        group: 'bombers',
        side: 'axis',
        type: 'he111h3',
        count: [4, 5, 5],
        skill: 0.4,
        at: { x: CONVOY.x + 17_000, y: 2900, z: CONVOY.z + 14_600 },
        route: [
          { x: CONVOY.x, y: 2900, z: CONVOY.z },
          { x: CONVOY.x - 5500, y: 2900, z: CONVOY.z + 4500 },
          { x: CONVOY.x - 1000, y: 2900, z: CONVOY.z + 13_000 },
        ],
        bombs: true,
        orders: { group: 'convoy', how: 'level' },
        leaves: true,
      },
      {
        group: 'escort',
        side: 'axis',
        type: 'bf109e4',
        count: [1, 2, 3],
        skill: 0.4,
        at: { x: CONVOY.x + 17_800, y: 3700, z: CONVOY.z + 15_200 },
        route: [],
        escorts: 'bombers',
      },
    ],
    goals: [
      {
        id: 'ships',
        text: msg('Protect the convoy'),
        needed: true,
        lost: { kind: 'destroyed', group: 'convoy', count: [4, 3, 2] },
        done: { kind: 'for', seconds: 32, test: { kind: 'spent', group: 'bombers' } },
        tally: { group: 'convoy', of: [4, 3, 2] },
        shows: ['bombers'],
      },
      {
        id: 'bombers',
        text: msg('Shoot down bombers'),
        needed: true,
        done: { kind: 'destroyed', group: 'bombers', count: [1, 2, 3] },
        lost: { kind: 'out', group: 'bombers' },
        tally: { group: 'bombers', of: [1, 2, 3] },
      },
      {
        id: 'all-ships',
        text: msg('Lose no ship at all'),
        needed: false,
        done: { kind: 'done', goal: 'ships' },
        lost: { kind: 'destroyed', group: 'convoy', count: 1 },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 2 },
        radio: {
          from: CONTROL,
          text: msg(
            'Bombers with escort are leaving the French coast. They are heading for the ships.',
          ),
        },
      },
      {
        when: { kind: 'after', seconds: 26 },
        radio: { from: BLUE_TWO, text: msg('We take the fighters. The big ones are yours.') },
      },
      {
        when: { kind: 'destroyed', group: 'bombers', count: 1 },
        radio: { from: CONTROL, text: msg('One of them is burning. Keep at it.') },
      },
      {
        when: { kind: 'destroyed', group: 'convoy', count: 1 },
        radio: { from: CONTROL, text: msg('A ship has been hit!') },
      },
      {
        when: { kind: 'done', goal: 'ships' },
        radio: { from: CONTROL, text: msg('The convoy sails on. Well done, come home.') },
      },
    ],
    limit: 720,
    map: { x: 0, z: 1500, width: 46_000 },
    marks: [...TOWNS, { x: CONVOY.x, z: CONVOY.z, name: msg('Convoy') }],
  },
  {
    id: 'balloons',
    title: msg('Balloons over Dover'),
    date: '1940-08-11',
    time: 'morning',
    weather: 'clear',
    briefing: [
      msg(
        'Twelve balloons hang over the harbour of Dover, and their cables keep low raiders away. This morning the Messerschmitts want to clear the sky for their bombers.',
      ),
      msg(
        'Fall on them while they are busy with the balloons. Mind the cables: a wing that meets one stays behind.',
      ),
    ],
    history: msg(
      'On the morning of 11 August 1940 fighters attacked the balloons of Dover to draw the defenders there, while a large raid went for Portland.',
    ),
    own: {
      type: 'spitfire1a',
      wingmen: 3,
      at: from(HAWKINGE, 1500, 1500, 2600),
      heading: 1.55,
      field: 'Hawkinge',
      wing: { prefer: 'fighter' },
    },
    flights: [
      {
        group: 'raiders',
        side: 'axis',
        type: 'bf109e4',
        count: [2, 3, 4],
        skill: 0.45,
        at: from(DOVER_TOWN, 15_000, 13_500, 1900),
        route: [from(DOVER_TOWN, 0, 0, 1500)],
        orders: { group: 'balloons', how: 'strafe', runs: 5, thenHome: true },
      },
      {
        group: 'cover',
        side: 'axis',
        type: 'bf109e4',
        count: [0, 1, 2],
        skill: 0.5,
        at: from(DOVER_TOWN, 14_000, 14_800, 3300),
        route: [from(DOVER_TOWN, 2500, 1500, 3000), from(DOVER_TOWN, 6000, 6000, 3200)],
      },
    ],
    goals: [
      {
        id: 'balloons',
        text: msg('Keep the balloons up'),
        needed: true,
        lost: { kind: 'destroyed', group: 'balloons', count: [9, 8, 7] },
        done: { kind: 'for', seconds: 5, test: { kind: 'out', group: 'raiders' } },
        tally: { group: 'balloons', of: [9, 8, 7] },
        shows: ['raiders'],
      },
      {
        id: 'raiders',
        text: msg('Shoot down two raiders'),
        needed: false,
        done: { kind: 'destroyed', group: 'raiders', count: 2 },
        lost: { kind: 'out', group: 'raiders' },
        tally: { group: 'raiders', of: 2 },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 2 },
        radio: {
          from: CONTROL,
          text: msg('Raiders low over the Strait, coming straight for Dover harbour.'),
        },
      },
      {
        when: { kind: 'destroyed', group: 'balloons', count: 1 },
        radio: {
          from: CONTROL,
          text: msg('The first balloon is on fire. Where are you, Blue Leader?'),
        },
      },
      {
        when: { kind: 'destroyed', group: 'balloons', count: 4 },
        radio: { from: CONTROL, text: msg('We are losing one balloon after another!') },
      },
      {
        when: { kind: 'done', goal: 'balloons' },
        radio: {
          from: CONTROL,
          text: msg('They are running for France. The harbour says thank you.'),
        },
      },
    ],
    limit: 600,
    map: { x: -7000, z: -6500, width: 34_000 },
    marks: [...TOWNS],
  },
  {
    id: 'radar',
    title: msg('The Masts of Swingate'),
    date: '1940-08-12',
    time: 'morning',
    weather: 'broken',
    briefing: [
      msg(
        'The masts east of Dover are the eyes of our defence. Without the station at their feet nobody will tell us where the next raid comes from.',
      ),
      msg(
        'Fighters with bombs are on their way to it. Stop them before they dive. A second wave may follow, so do not chase the first one to France.',
      ),
    ],
    history: msg(
      'On 12 August 1940 a special unit bombed four radar stations one after the other, Swingate among them. The masts stood, and all four were working again within hours.',
    ),
    own: {
      type: 'spitfire1a',
      wingmen: [3, 2, 2],
      at: from(SWINGATE, -1500, 1000, 3000),
      heading: 2.0,
      field: 'Hawkinge',
      wing: { prefer: 'fighter' },
    },
    flights: [
      {
        group: 'first wave',
        side: 'axis',
        type: 'bf109e4',
        count: [2, 2, 4],
        skill: 0.4,
        at: from(SWINGATE, 16_500, 13_500, 2600),
        route: [from(SWINGATE, 0, 0, 2500)],
        bombs: true,
        orders: { group: 'radar', how: 'dive', runs: 0, thenHome: true },
      },
      {
        group: 'cover',
        side: 'axis',
        type: 'bf109e4',
        count: [0, 1, 2],
        skill: 0.5,
        at: from(SWINGATE, 17_500, 14_500, 3700),
        route: [from(SWINGATE, 3000, 2500, 3300), from(SWINGATE, 7000, 6500, 3500)],
      },
      {
        group: 'second wave',
        side: 'axis',
        type: 'bf109e4',
        count: [1, 2, 3],
        skill: 0.4,
        at: from(SWINGATE, 21_500, 1500, 2700),
        route: [from(SWINGATE, 0, 0, 2500)],
        bombs: true,
        orders: { group: 'radar', how: 'dive', runs: 0, thenHome: true },
        waits: true,
      },
      STRAGGLER,
    ],
    goals: [
      {
        id: 'station',
        text: msg('Protect the radar station'),
        needed: true,
        lost: { kind: 'destroyed', group: 'radar', count: [3, 3, 2] },
        done: {
          kind: 'for',
          seconds: 14,
          test: {
            kind: 'all',
            of: [
              { kind: 'spent', group: 'first wave' },
              { kind: 'spent', group: 'second wave' },
            ],
          },
        },
        tally: { group: 'radar', of: [3, 3, 2] },
        shows: ['first wave', 'second wave'],
      },
      ownVictory(RAIDER, ['first wave', 'second wave', 'cover']),
      {
        id: 'unhurt',
        text: msg('Not one hut destroyed'),
        needed: false,
        lost: { kind: 'destroyed', group: 'radar', count: 1 },
        done: { kind: 'done', goal: 'station' },
      },
    ],
    triggers: [
      lateOnes(RAIDER, ['first wave', 'second wave']),
      {
        when: { kind: 'after', seconds: 2 },
        radio: {
          from: CONTROL,
          text: msg('Blue Leader, they are coming for us. Fighters with bombs, south-east of you.'),
        },
      },
      {
        when: { kind: 'after', seconds: 150 },
        enter: ['second wave'],
        radio: { from: CONTROL, text: msg('Another group, this time from the east!') },
      },
      {
        when: { kind: 'destroyed', group: 'radar', count: 1 },
        radio: { from: CONTROL, text: msg('We have been hit, but we are still on the air!') },
      },
      {
        when: allDone('station', 'own'),
        radio: {
          from: CONTROL,
          text: msg('Our screens are clear. We can see again thanks to you.'),
        },
      },
    ],
    limit: 600,
    map: { x: -3000, z: -6500, width: 34_000 },
    marks: [
      { ...SWINGATE, name: 'Swingate' },
      { ...FOLKESTONE, name: 'Folkestone' },
      { ...HAWKINGE, name: 'Hawkinge' },
    ],
  },
  {
    id: 'scramble',
    title: msg('Scramble'),
    date: '1940-08-15',
    time: 'noon',
    weather: 'scattered',
    briefing: [
      msg(
        'You are at readiness at Hawkinge. The next raid is for us: bombers for the hangars, fighters for the aircraft that stand around the field.',
      ),
      msg(
        'Get off the ground as soon as the bell rings. Climb away from the raid first, then turn back over the airfield and drive them off.',
      ),
    ],
    history: msg(
      'Hawkinge lies a few minutes from France and was attacked again and again in August 1940. Fighters took off between the craters, and the ground crews filled them in by the evening.',
    ),
    own: {
      type: 'spitfire1a',
      wingmen: 3,
      at: from(HAWKINGE, 0, 0, 2000),
      heading: 1.05,
      field: 'Hawkinge',
      scramble: true,
      wing: { only: 'fighter' },
      duty: { only: 'bomber' },
    },
    flights: [
      {
        group: 'bombers',
        side: 'axis',
        type: 'he111h3',
        count: [4, 5, 5],
        skill: 0.5,
        at: from(HAWKINGE, 21_000, 18_800, 1900),
        route: [
          from(HAWKINGE, 0, 0, 1900),
          from(HAWKINGE, -6000, 3500, 2000),
          from(HAWKINGE, 2500, 15_000, 2200),
        ],
        bombs: true,
        orders: { group: 'field Hawkinge', how: 'level' },
        leaves: true,
      },
      {
        group: 'fighters',
        side: 'axis',
        type: 'bf109e4',
        count: [2, 3, 3],
        skill: 0.45,
        at: from(HAWKINGE, 17_000, 11_500, 1500),
        route: [from(HAWKINGE, 0, 0, 1200)],
        orders: { group: 'field Hawkinge', how: 'strafe', runs: 3, thenHome: true },
      },
    ],
    goals: [
      {
        id: 'field',
        text: msg('Defend the airfield'),
        needed: true,
        lost: { kind: 'destroyed', group: 'field Hawkinge', count: [9, 8, 7] },
        done: {
          kind: 'for',
          seconds: 28,
          test: {
            kind: 'all',
            of: [
              { kind: 'spent', group: 'bombers' },
              { kind: 'out', group: 'fighters' },
            ],
          },
        },
        tally: { group: 'field Hawkinge', of: [9, 8, 7] },
        shows: ['bombers', 'fighters'],
      },
      {
        id: 'bombers',
        text: msg('Shoot down bombers'),
        needed: true,
        done: { kind: 'destroyed', group: 'bombers', count: [1, 1, 2] },
        lost: { kind: 'out', group: 'bombers' },
        tally: { group: 'bombers', of: [1, 1, 2] },
      },
      {
        id: 'hangars',
        text: msg('Lose no more than two buildings or aircraft'),
        needed: false,
        done: { kind: 'done', goal: 'field' },
        lost: { kind: 'destroyed', group: 'field Hawkinge', count: 3 },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 0.5 },
        radio: { from: CONTROL, text: msg('Scramble! Scramble! Get off the ground!') },
      },
      {
        when: { kind: 'after', seconds: 40 },
        radio: {
          from: CONTROL,
          text: msg(
            'Fighters first, low over Folkestone. The bombers are some minutes behind them.',
          ),
        },
      },
      {
        when: { kind: 'destroyed', group: 'field Hawkinge', count: 1 },
        radio: {
          from: CONTROL,
          text: msg('They are over the field! Keep off the hangars, everybody!'),
        },
      },
      {
        when: { kind: 'done', goal: 'field' },
        radio: {
          from: CONTROL,
          text: msg('All clear. The strip is open, mind the craters when you land.'),
        },
      },
    ],
    limit: 720,
    map: { x: -12_000, z: -1500, width: 34_000 },
    marks: [...TOWNS, { ...GRIS_NEZ, name: 'Cap Gris-Nez' }],
  },
  {
    id: 'raid',
    title: msg('The Big Raid'),
    date: '1940-09-15',
    time: 'noon',
    weather: 'broken',
    briefing: [
      msg(
        'The largest formation so far is on its way to London. Every squadron in the south is in the air, and you are the first in its way.',
      ),
      msg(
        'Break up the bombers over the coast. Red Flight joins you from the north. Watch the escort: Major Renner flies with it, and he has shot down more than twenty of us.',
      ),
    ],
    history: msg(
      'On 15 September 1940 two large raids on London met more fighters than ever before. The losses ended the hope of a quick victory, and the day is remembered as Battle of Britain Day.',
    ),
    own: {
      type: 'spitfire1a',
      wingmen: 3,
      at: from(DOVER_TOWN, -3500, 3500, 4300),
      heading: 2.2,
      field: 'Hawkinge',
      wing: { prefer: 'fighter' },
      duty: { prefer: 'bomber' },
    },
    flights: [
      {
        group: 'bombers',
        side: 'axis',
        type: 'he111h3',
        count: [5, 7, 8],
        skill: 0.42,
        at: from(DOVER_TOWN, 15_000, 17_000, 4000),
        route: [
          from(DOVER_TOWN, 0, 0, 4000),
          from(DOVER_TOWN, -9000, -7500, 4000),
          from(DOVER_TOWN, -20_000, -15_500, 4000),
        ],
        bombs: true,
        leaves: true,
      },
      {
        group: 'escort',
        side: 'axis',
        type: 'bf109e4',
        count: [2, 4, 4],
        skill: 0.55,
        at: from(DOVER_TOWN, 15_600, 17_900, 4700),
        route: [],
        escorts: 'bombers',
        ace: { name: 'Major Falk Renner', skill: 0.85 },
      },
      {
        group: 'red',
        side: 'allies',
        type: 'spitfire1a',
        count: [3, 3, 2],
        skill: 0.5,
        at: from(DOVER_TOWN, -7000, -9000, 4500),
        route: [from(DOVER_TOWN, 1500, 2000, 4300), from(DOVER_TOWN, -9000, -7500, 4200)],
        prefer: 'fighter',
        waits: true,
      },
    ],
    goals: [
      {
        id: 'bombers',
        text: msg('Break up the formation'),
        needed: true,
        done: { kind: 'destroyed', group: 'bombers', count: [2, 3, 4] },
        lost: { kind: 'out', group: 'bombers' },
        tally: { group: 'bombers', of: [2, 3, 4] },
        shows: ['bombers'],
      },
      {
        id: 'ace',
        text: msg('Shoot down Major Renner'),
        needed: false,
        done: { kind: 'destroyed', group: 'ace', count: 1 },
        shows: ['ace'],
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 2 },
        radio: {
          from: CONTROL,
          text: msg(
            'Many bombers with escort south-east of Dover, thirteen thousand feet. All yours.',
          ),
        },
      },
      {
        when: { kind: 'after', seconds: 75 },
        enter: ['red'],
        radio: {
          from: RED_LEADER,
          text: msg('Red Flight here. We see them. Going for the fighters.'),
        },
      },
      {
        when: { kind: 'destroyed', group: 'bombers', count: 2 },
        radio: { from: BLUE_TWO, text: msg('Their formation is opening up. Again!') },
      },
      {
        when: { kind: 'destroyed', group: 'ace', count: 1 },
        radio: { from: RED_LEADER, text: msg('Renner is down! Drinks are on us tonight.') },
      },
      {
        when: { kind: 'done', goal: 'bombers' },
        radio: {
          from: CONTROL,
          text: msg('The rest of them are turning back. Come home, all of you.'),
        },
      },
    ],
    limit: 720,
    map: { x: -6000, z: -3500, width: 46_000 },
    marks: [...TOWNS],
  },
];
