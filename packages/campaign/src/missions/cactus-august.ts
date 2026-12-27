import { msg } from '@df3d/shared';
import type { Mission } from '../mission/types.ts';
import { lineUp } from '../theatres/common.ts';
import { HENDERSON } from '../theatres/guadalcanal.ts';
import { CACTUS, MAP, MARKS, more, NORTH_WEST, out, own } from './cactus-places.ts';
import { BLUE_THREE, BLUE_TWO } from './places.ts';

/** The first four missions of the marines on Guadalcanal, August and September 1942. */
export const CACTUS_AUGUST: readonly Mission[] = [
  {
    id: 'first-patrol',
    title: msg('The First Patrol'),
    date: '1942-08-21',
    time: 'noon',
    weather: 'scattered',
    briefing: [
      msg(
        'We landed here yesterday, nineteen Wildcats on a strip that the Japanese began and our engineers finished. Today we fly over the Sound for the first time and look who else does.',
      ),
      msg(
        'Nobody of us has met a Zero yet. It climbs better and turns inside you, slowly as well as fast. Do not circle with it: dive, shoot, and use your speed to get away.',
      ),
    ],
    history: msg(
      'On 21 August 1942, a day after their arrival, four Wildcats led by John L. Smith met six Zeros near Savo. He was credited with the first victory of his squadron, and two of the four Wildcats came back so badly damaged that they never flew again.',
    ),
    own: {
      type: 'f4f4',
      wingmen: 3,
      at: out(15_500, 900, 4300),
      heading: NORTH_WEST,
      field: 'Henderson Field',
      high: 0.65,
    },
    flights: [
      {
        group: 'zeros',
        side: 'axis',
        type: 'a6m2',
        count: [2, 4, 5],
        skill: 0.44,
        at: out(25_500, 2600, 4450),
        route: [out(12_000, 0, 4400), out(20_000, -3000, 4500)],
      },
      {
        group: 'more zeros',
        side: 'axis',
        type: 'a6m2',
        count: 2,
        skill: 0.36,
        at: out(31_000, 1500, 4300),
        route: [out(16_000, 500, 3800)],
        waits: true,
      },
    ],
    goals: [
      own(['zeros']),
      {
        id: 'together',
        text: msg('Lose none of your flight in the fight'),
        needed: false,
        done: { kind: 'done', goal: 'own' },
        lost: { kind: 'destroyed', group: 'wing', count: 1 },
      },
    ],
    triggers: [
      more(['zeros']),
      {
        when: { kind: 'after', seconds: 3 },
        radio: {
          from: BLUE_TWO,
          text: msg('Specks ahead of us, over Savo. They are a little higher than we are.'),
        },
      },
      {
        when: { kind: 'near', group: 'zeros', at: out(17_000, 900, 0), within: 3800 },
        radio: { from: BLUE_THREE, text: msg('Red discs on the wings. Those are Zeros!') },
      },
      {
        when: { kind: 'destroyed', group: 'zeros', count: 1 },
        radio: { from: BLUE_TWO, text: msg('It burns! So they can be shot down after all.') },
      },
      {
        when: { kind: 'done', goal: 'own' },
        radio: {
          from: CACTUS,
          text: msg('We saw the splash from the beach. Come home, the whole hill is cheering.'),
        },
      },
    ],
    limit: 720,
    map: MAP,
    marks: MARKS,
  },
  {
    id: 'ryujo',
    title: msg('Fighters from the Ryujo'),
    date: '1942-08-24',
    time: 'noon',
    weather: 'scattered',
    briefing: [
      msg(
        'A Japanese carrier is somewhere north of us, and its aircraft are expected here in the early afternoon. The others climb to meet the bombers. You keep low, over the strip.',
      ),
      msg(
        'Zeros will come down to shoot up what stands on the ground. Every Wildcat they burn there is one less for tomorrow, and there will be no new ones this week.',
      ),
    ],
    history: msg(
      'On 24 August 1942 six bombers and fifteen Zeros from the light carrier Ryujo attacked Henderson Field. Three bombers and three Zeros were lost, and so were three American fighters. The airfield was hardly damaged; the Ryujo herself was sunk the same day by aircraft from the Saratoga.',
    ),
    own: {
      type: 'f4f4',
      wingmen: [3, 2, 2],
      at: out(-500, 500, 1500),
      heading: NORTH_WEST,
      field: 'Henderson Field',
      scramble: true,
      wing: { prefer: 'fighter' },
    },
    flights: [
      {
        group: 'raiders',
        side: 'axis',
        type: 'a6m2',
        count: [2, 3, 3],
        skill: 0.38,
        at: out(27_500, 2500, 2300),
        route: [out(0, 0, 1500)],
        orders: { group: 'line', how: 'strafe', runs: 4, thenHome: true },
      },
      {
        group: 'cover',
        side: 'axis',
        type: 'a6m2',
        count: [0, 1, 1],
        skill: 0.4,
        at: out(28_500, 1500, 3300),
        route: [out(1500, 500, 2700), out(5000, -500, 2900)],
      },
      {
        group: 'more zeros',
        side: 'axis',
        type: 'a6m2',
        count: 2,
        skill: 0.36,
        at: out(17_000, 1500, 1900),
        route: [out(0, 0, 1300)],
        orders: { group: 'line', how: 'strafe', runs: 4, thenHome: true },
        waits: true,
      },
    ],
    things: (ground) => lineUp(ground.fields[0]!, 8),
    goals: [
      {
        id: 'line',
        text: msg('Protect the aircraft beside the strip'),
        needed: true,
        lost: { kind: 'destroyed', group: 'line', count: [7, 6, 6] },
        done: { kind: 'for', seconds: 5, test: { kind: 'out', group: 'raiders' } },
        tally: { group: 'line', of: [7, 6, 6] },
        shows: ['raiders'],
      },
      own(['cover']),
      {
        id: 'three',
        text: msg('Lose no more than three aircraft on the ground'),
        needed: false,
        done: { kind: 'done', goal: 'line' },
        lost: { kind: 'destroyed', group: 'line', count: 4 },
      },
    ],
    triggers: [
      more(['raiders']),
      {
        when: { kind: 'after', seconds: 1 },
        radio: { from: CACTUS, text: msg('Many aircraft from the north! Everybody up!') },
      },
      {
        when: { kind: 'near', group: 'raiders', at: HENDERSON, within: 11_000 },
        radio: {
          from: CACTUS,
          text: msg('Some of them dive for the strip. Stop them, Blue Leader!'),
        },
      },
      {
        when: { kind: 'destroyed', group: 'line', count: 1 },
        radio: { from: CACTUS, text: msg('One of ours is burning on the ground!') },
      },
      {
        when: { kind: 'done', goal: 'line' },
        radio: {
          from: CACTUS,
          text: msg('They are leaving. The strip is clear, come in when you like.'),
        },
      },
    ],
    limit: 720,
    map: { x: -5000, z: 1500, width: 50_000 },
    marks: MARKS,
  },
  {
    id: 'noon-bombers',
    title: msg('Punctual as Noon'),
    date: '1942-09-05',
    time: 'noon',
    weather: 'scattered',
    briefing: [
      msg(
        'They come from Rabaul nearly every day, always about noon, high up and in a neat V. A man with a radio in the hills of an island on their way has counted them for us, so this time you are above them.',
      ),
      msg(
        'The Betty carries far, because nothing protects its petrol. Hit the wing roots and it burns. Come from the side or from ahead: a cannon looks out of its tail.',
      ),
    ],
    history: msg(
      'On 5 September 1942 twenty-six bombers and eight Zeros came at noon. Coastwatchers hidden on the islands along the way, and from September on a radar station at the airfield, gave the Wildcats the time they needed to climb.',
    ),
    own: {
      type: 'f4f4',
      wingmen: [3, 2, 2],
      at: out(7500, 1800, 5700),
      heading: NORTH_WEST,
      field: 'Henderson Field',
      high: 0.65,
      wing: { prefer: 'fighter' },
      duty: { prefer: 'bomber' },
    },
    flights: [
      {
        group: 'bombers',
        side: 'axis',
        type: 'g4m1',
        count: [5, 7, 9],
        skill: 0.45,
        at: out(23_000, 0, 5000),
        route: [out(0, 0, 5000), out(-5000, -5000, 4900), out(20_000, -13_000, 4700)],
        bombs: true,
        orders: { group: 'field Henderson Field', how: 'level' },
        leaves: true,
      },
      {
        group: 'escort',
        side: 'axis',
        type: 'a6m2',
        count: [1, 2, 4],
        skill: 0.45,
        at: out(23_400, 500, 5500),
        route: [out(0, 0, 5400)],
        escorts: 'bombers',
      },
    ],
    goals: [
      {
        id: 'bombers',
        text: msg('Shoot down bombers'),
        needed: true,
        done: { kind: 'destroyed', group: 'bombers', count: [2, 3, 3] },
        lost: { kind: 'out', group: 'bombers' },
        tally: { group: 'bombers', of: [2, 3, 3] },
        shows: ['bombers'],
      },
      {
        id: 'field',
        text: msg('Lose no more than four aircraft and stores on the airfield'),
        needed: false,
        done: { kind: 'for', seconds: 40, test: { kind: 'spent', group: 'bombers' } },
        lost: { kind: 'destroyed', group: 'field Henderson Field', count: 5 },
        tally: { group: 'field Henderson Field', of: 5 },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 2 },
        radio: {
          from: CACTUS,
          text: msg('Bombers from the north-west, sixteen thousand feet. You are above them.'),
        },
      },
      {
        when: { kind: 'after', seconds: 30 },
        radio: { from: BLUE_TWO, text: msg('We take the Zeros. The bombers are yours.') },
      },
      {
        when: { kind: 'destroyed', group: 'bombers', count: 1 },
        radio: { from: BLUE_THREE, text: msg('It went up like a torch!') },
      },
      {
        when: { kind: 'done', goal: 'bombers' },
        radio: {
          from: CACTUS,
          text: msg('That will do. The rest will have a long way home to think about it.'),
        },
      },
    ],
    limit: 660,
    map: MAP,
    marks: MARKS,
  },
  {
    id: 'whose-field',
    title: msg('Whose Airfield Is It?'),
    date: '1942-09-13',
    time: 'morning',
    weather: 'broken',
    briefing: [
      msg(
        'There was fighting on the ridge south of the strip all night, and the marines still hold it. The Japanese do not know that. This morning they will want to see whose airfield it is.',
      ),
      msg(
        'Two of them will come down through the clouds and look, the others keep watch above. Your wing takes on those, the two low ones are yours. What they have seen must not get back to Rabaul: they expect their own men here.',
      ),
    ],
    history: msg(
      'On the morning of 13 September 1942 two reconnaissance aircraft with nine Zeros came to find out whether Henderson Field had been taken. Four of the Zeros were lost. The marines held the ridge for another night, and with it the airfield.',
    ),
    own: {
      type: 'f4f4',
      wingmen: [2, 1, 2],
      at: out(5200, 2600, 2700),
      heading: 4.9,
      field: 'Fighter One',
      wing: { prefer: 'fighter', against: 'watch' },
    },
    flights: [
      {
        group: 'scouts',
        side: 'axis',
        type: 'a6m2',
        count: 2,
        skill: 0.3,
        at: out(15_500, -1500, 1700),
        route: [out(300, 0, 900), out(-3500, -2500, 1000), out(20_000, -9000, 1900)],
        leaves: true,
      },
      {
        group: 'watch',
        side: 'axis',
        type: 'a6m2',
        count: [1, 1, 2],
        skill: 0.4,
        at: out(17_000, 500, 3300),
        route: [out(3500, 0, 2900), out(8000, -2500, 3000)],
      },
    ],
    goals: [
      {
        id: 'scouts',
        text: msg('Shoot down the scouts before they get home'),
        needed: true,
        done: { kind: 'destroyed', group: 'scouts', count: [1, 2, 2] },
        lost: { kind: 'through', group: 'scouts', count: [2, 1, 1] },
        tally: { group: 'scouts', of: [1, 2, 2] },
        shows: ['scouts'],
      },
      {
        id: 'watch',
        text: msg('Shoot down one of those who keep watch'),
        needed: false,
        done: { kind: 'destroyed', group: 'watch', count: 1 },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 3 },
        radio: {
          from: CACTUS,
          text: msg('A few aircraft from the north-west, some of them low. Keep them off.'),
        },
      },
      {
        when: { kind: 'near', group: 'scouts', at: HENDERSON, within: 3000 },
        radio: {
          from: CACTUS,
          text: msg('Two are over the strip and count our tents. Get them before they are gone!'),
        },
      },
      {
        when: { kind: 'done', goal: 'scouts' },
        radio: {
          from: CACTUS,
          text: msg('They will wait in vain in Rabaul. The ridge says thank you.'),
        },
      },
    ],
    limit: 600,
    map: { x: -5000, z: 1500, width: 50_000 },
    marks: MARKS,
  },
];
