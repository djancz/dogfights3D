import { msg } from '@df3d/shared';
import { scaled, type Mission } from '../mission/types.ts';
import { lineUp } from '../theatres/common.ts';
import { HENDERSON } from '../theatres/guadalcanal.ts';
import { carrierGroup, FLEET } from '../theatres/stewart.ts';
import { convoy, MAP, MARKS, out, PASSAGE, SOUTH_EAST } from './cactus-places.ts';
import { lateOnes, ownVictory } from './own-victory.ts';
import { beside, landing, LANDING, more, own, SIGNALS } from './rabaul-places.ts';

const ENTERPRISE = FLEET.allies;
const SHOKAKU = FLEET.axis;
/** From the Japanese carrier to the American one. */
const ATTACK = Math.atan2(ENTERPRISE.x - SHOKAKU.x, SHOKAKU.z - ENTERPRISE.z);
const to = (ahead: number, right: number, y: number) =>
  beside({ ...SHOKAKU, heading: ATTACK }, ahead, right, y);

/** Anybody counts who comes for the convoy. */
const INTRUDERS = {
  text: msg('Shoot down an attacker yourself'),
  late: 'more wildcats',
  from: SIGNALS,
  call: msg('He points to the south-east and holds up two fingers: two Wildcats, all alone.'),
};

/** The missions of a Japanese fighter pilot, August to November 1942. */
export const RABAUL_MISSIONS: readonly Mission[] = [
  {
    id: 'thousand-kilometres',
    title: msg('A Thousand Kilometres'),
    date: '1942-08-07',
    time: 'noon',
    weather: 'scattered',
    briefing: [
      msg(
        'You were to escort bombers to New Guinea this morning. Then Tulagi reported an enemy landing, and after that nothing more. The bombers now go to Guadalcanal, and you go with them: a thousand kilometres there and a thousand back.',
      ),
      msg(
        'The petrol allows some minutes of fighting and no more. The fighters you will meet come from carriers, heavy aircraft that dive well. Do not follow them down. Stay between them and the bombers until the bombs have fallen.',
      ),
    ],
    history: msg(
      'On 7 August 1942 twenty-seven bombers with seventeen or eighteen Zeros flew from Rabaul against the ships off Guadalcanal. No fighters had flown that far to a fight in this war. The bombs hit nothing. Nine Wildcats, two Zeros and at least four bombers were lost.',
    ),
    own: {
      type: 'a6m2',
      wingmen: [3, 3, 2],
      at: out(24_500, 2600, 5300),
      heading: SOUTH_EAST,
      duty: { prefer: 'fighter' },
      wing: { prefer: 'fighter' },
    },
    bare: true,
    flights: [
      {
        group: 'bombers',
        side: 'axis',
        type: 'g4m1',
        count: 7,
        skill: 0.45,
        at: out(23_500, 1500, 4700),
        route: [
          { x: LANDING.x, y: 4700, z: LANDING.z },
          out(-2000, 14_000, 4600),
          out(28_000, 20_000, 4500),
        ],
        bombs: true,
        orders: { group: 'landing', how: 'level' },
        leaves: true,
      },
      {
        group: 'wildcats',
        side: 'allies',
        type: 'f4f4',
        count: [2, 3, 4],
        skill: 0.42,
        at: out(9000, 6500, 5300),
        route: [out(17_000, 2500, 5100), out(9000, 1500, 5000)],
        afar: true,
      },
      {
        group: 'second flight',
        side: 'allies',
        type: 'f4f4',
        count: [1, 2, 3],
        skill: 0.42,
        at: out(-1500, 9500, 5400),
        route: [out(10_000, 2500, 5000), out(4000, 2500, 5000)],
        prefer: 'bomber',
        afar: true,
        waits: true,
      },
      {
        group: 'more wildcats',
        side: 'allies',
        type: 'f4f4',
        count: 2,
        skill: 0.34,
        at: out(1500, 6000, 3900),
        route: [out(9000, 2500, 3300)],
        afar: true,
        waits: true,
      },
    ],
    things: (_, level) => landing(scaled([3, 4, 5], level)),
    goals: [
      {
        id: 'bombers',
        text: msg('Protect the bombers until their bombs have fallen'),
        needed: true,
        done: { kind: 'for', seconds: 3, test: { kind: 'spent', group: 'bombers' } },
        lost: { kind: 'destroyed', group: 'bombers', count: [5, 4, 4] },
        tally: { group: 'bombers', of: [5, 4, 4] },
        shows: ['wildcats', 'second flight'],
      },
      own(['wildcats', 'second flight']),
      {
        id: 'together',
        text: msg('Lose none of your flight in the fight'),
        needed: false,
        done: { kind: 'done', goal: 'own' },
        lost: { kind: 'destroyed', group: 'wing', count: 1 },
      },
    ],
    triggers: [
      more(['wildcats', 'second flight']),
      {
        when: { kind: 'after', seconds: 3 },
        radio: {
          from: SIGNALS,
          text: msg('Number two points down: ships off the beach, more than anybody can count.'),
        },
      },
      {
        when: { kind: 'after', seconds: 22 },
        radio: {
          from: SIGNALS,
          text: msg('He rocks his wings. Specks ahead, at your height: short, thick fuselages.'),
        },
      },
      {
        when: { kind: 'after', seconds: 75 },
        enter: ['second flight'],
      },
      {
        when: { kind: 'near', group: 'second flight', at: out(7000, 3000, 0), within: 6500 },
        radio: { from: SIGNALS, text: msg('More of them, from the east. They want the bombers!') },
      },
      {
        when: { kind: 'done', goal: 'bombers' },
        radio: {
          from: SIGNALS,
          text: msg('The bombs are gone and the bombers turn for home. Look at your petrol.'),
        },
      },
    ],
    limit: 840,
    map: MAP,
    marks: [...MARKS, { x: LANDING.x, z: LANDING.z, name: msg('Landing') }],
  },
  {
    id: 'from-the-deck',
    title: msg('From the Deck of the Shokaku'),
    date: '1942-08-24',
    time: 'evening',
    weather: 'scattered',
    land: 'stewart',
    briefing: [
      msg(
        'One of our seaplanes has found the American carriers. The dive bombers are in the air already and circle over the ship. You take off last, climb after them and stay with them until they dive.',
      ),
      msg(
        'The Wildcats will be waiting over their ship, and so will the guns around it, so do not follow the bombers down. Afterwards come back to this deck: wheels and hook down, slowly, over the stern and into the wires.',
      ),
    ],
    history: msg(
      'On 24 August 1942 twenty-seven dive bombers from the Shokaku and the Zuikaku, with ten or fifteen Zeros, attacked the Enterprise. Three bombs hit her and more than seventy men died, but an hour later aircraft landed on her again. Eighteen dive bombers and six Zeros did not come back. A second wave did not find the Americans at all.',
    ),
    own: {
      type: 'a6m2',
      wingmen: [3, 3, 2],
      at: to(1500, 0, 3600),
      heading: ATTACK,
      field: 'Shokaku',
      scramble: true,
      high: 0.65,
      duty: { prefer: 'fighter' },
      wing: { prefer: 'fighter' },
    },
    flights: [
      {
        group: 'dive bombers',
        side: 'axis',
        type: 'd3a1',
        count: 6,
        skill: 0.6,
        at: to(-2500, -1500, 3100),
        route: [
          to(-1500, 2500, 3300),
          to(-4500, 1500, 3400),
          to(-4500, -2000, 3400),
          to(-1000, -2500, 3400),
        ],
        bombs: true,
      },
      {
        group: 'wildcats',
        side: 'allies',
        type: 'f4f4',
        count: [2, 3, 4],
        skill: 0.42,
        at: beside(ENTERPRISE, -500, 1500, 4000),
        route: [
          beside(ENTERPRISE, 1500, 1500, 4000),
          beside(ENTERPRISE, 1500, -2000, 4000),
          beside(ENTERPRISE, -2000, -1500, 4000),
        ],
        prefer: 'bomber',
        waits: true,
      },
      {
        group: 'more wildcats',
        side: 'allies',
        type: 'f4f4',
        count: 2,
        skill: 0.34,
        at: beside(ENTERPRISE, 4500, 5000, 3600),
        route: [to(10_000, 0, 3000)],
        waits: true,
      },
    ],
    goals: [
      {
        id: 'hit',
        text: msg('See to it that the dive bombers hit the Enterprise'),
        needed: true,
        done: { kind: 'harmed', group: carrierGroup('allies'), share: [10, 10, 15] },
        lost: { kind: 'for', seconds: 16, test: { kind: 'spent', group: 'dive bombers' } },
        tally: { group: carrierGroup('allies'), of: 100, share: true },
        shows: ['wildcats'],
      },
      own(['wildcats']),
      {
        id: 'most',
        text: msg('Lose no more than two dive bombers'),
        needed: false,
        done: { kind: 'for', seconds: 10, test: { kind: 'spent', group: 'dive bombers' } },
        lost: { kind: 'destroyed', group: 'dive bombers', count: 3 },
        tally: { group: 'dive bombers', of: 3 },
      },
    ],
    triggers: [
      more(['wildcats']),
      {
        when: { kind: 'after', seconds: 1 },
        radio: {
          from: SIGNALS,
          text: msg('The flag drops: the deck is yours. Full throttle, and keep to the middle.'),
        },
      },
      {
        when: { kind: 'after', seconds: 240 },
        orders: {
          group: 'dive bombers',
          orders: { group: carrierGroup('allies'), how: 'dive', runs: 0, thenHome: true },
        },
        enter: ['wildcats'],
        radio: {
          from: SIGNALS,
          text: msg(
            'The leader of the dive bombers rocks his wings and turns south. Go with them.',
          ),
        },
      },
      {
        when: { kind: 'near', group: 'dive bombers', at: ENTERPRISE, within: 9500 },
        radio: {
          from: SIGNALS,
          text: msg('A long wake ahead, and white rings of smaller ships around it. There she is.'),
        },
      },
      {
        when: { kind: 'near', group: 'wildcats', at: to(9000, 0, 0), within: 4500 },
        radio: { from: SIGNALS, text: msg('Wildcats above the bombers, already in a dive!') },
      },
      {
        when: { kind: 'done', goal: 'hit' },
        radio: {
          from: SIGNALS,
          text: msg('Smoke rises from her deck. The bombers go home low over the water.'),
        },
      },
    ],
    limit: 1020,
    map: { x: -8500, z: -1500, width: 34_000 },
    marks: [
      { x: ENTERPRISE.x, z: ENTERPRISE.z, name: 'Enterprise' },
      { x: SHOKAKU.x, z: SHOKAKU.z, name: 'Shokaku' },
    ],
  },
  {
    id: 'beside-the-bombers',
    title: msg('Beside the Bombers'),
    date: '1942-09-12',
    time: 'noon',
    weather: 'broken',
    briefing: [
      msg(
        'The Americans now fly from the airfield that our own men began to build. Whenever we come they are in the air already, and above us. Nobody here knows who tells them.',
      ),
      msg(
        'Twenty-five bombers go today, fifteen Zeros with them. You fly beside the first formation. The Wildcats will dive through it once and be gone: whoever chases them down leaves the bombers alone with the next ones.',
      ),
    ],
    history: msg(
      'On 12 September 1942 twenty-five bombers and fifteen Zeros came to Henderson Field. A coastwatcher and the radar of the airfield had announced them, and twenty Wildcats were waiting. Six bombers and a Zero were lost, two of the bombers to the guns; an American pilot died while landing his damaged fighter.',
    ),
    own: {
      type: 'a6m2',
      wingmen: [3, 3, 2],
      at: out(23_800, 900, 5600),
      heading: SOUTH_EAST,
      duty: { prefer: 'fighter' },
      wing: { prefer: 'fighter' },
    },
    flights: [
      {
        group: 'bombers',
        side: 'axis',
        type: 'g4m1',
        count: 7,
        skill: 0.45,
        at: out(23_000, 0, 5000),
        route: [out(0, 0, 5000), out(-5000, -5000, 4900), out(20_000, -13_000, 4700)],
        bombs: true,
        orders: { group: 'field Henderson Field', how: 'level' },
        leaves: true,
      },
      {
        group: 'divers',
        side: 'allies',
        type: 'f4f4',
        count: [2, 3, 3],
        skill: 0.45,
        at: out(8500, 2800, 6100),
        route: [out(16_000, 500, 5700), out(9000, 0, 5500)],
        prefer: 'bomber',
      },
      {
        group: 'second flight',
        side: 'allies',
        type: 'f4f4',
        count: [1, 2, 3],
        skill: 0.45,
        at: out(-1500, -5500, 6000),
        route: [out(8000, -500, 5600), out(2000, 0, 5400)],
        prefer: 'bomber',
        waits: true,
      },
    ],
    goals: [
      {
        id: 'bombers',
        text: msg('Protect the bombers until their bombs have fallen'),
        needed: true,
        done: { kind: 'for', seconds: 3, test: { kind: 'spent', group: 'bombers' } },
        lost: { kind: 'destroyed', group: 'bombers', count: [5, 4, 4] },
        tally: { group: 'bombers', of: [5, 4, 4] },
        shows: ['divers', 'second flight'],
      },
      {
        id: 'hit',
        text: msg('Take part in the fight yourself: hit at least five times'),
        needed: true,
        done: { kind: 'hits', count: 5 },
        lost: {
          kind: 'all',
          of: [
            { kind: 'out', group: 'divers' },
            { kind: 'out', group: 'second flight' },
          ],
        },
        shows: ['divers', 'second flight'],
      },
      {
        id: 'two',
        text: msg('Lose no more than two bombers'),
        needed: false,
        done: { kind: 'done', goal: 'bombers' },
        lost: { kind: 'destroyed', group: 'bombers', count: 3 },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 3 },
        radio: {
          from: SIGNALS,
          text: msg('The leader of the bombers raises his hand: close up. The island is ahead.'),
        },
      },
      {
        when: { kind: 'after', seconds: 24 },
        radio: { from: SIGNALS, text: msg('Glints in the sun, high up. They have been waiting.') },
      },
      {
        when: { kind: 'after', seconds: 95 },
        enter: ['second flight'],
      },
      {
        when: { kind: 'near', group: 'second flight', at: out(6000, 0, 0), within: 6000 },
        radio: { from: SIGNALS, text: msg('Number three points to the south: the next ones.') },
      },
      {
        when: { kind: 'near', group: 'bombers', at: HENDERSON, within: 4500 },
        radio: { from: SIGNALS, text: msg('Black puffs all around the bombers. They fly on.') },
      },
      {
        when: { kind: 'done', goal: 'bombers' },
        radio: {
          from: SIGNALS,
          text: msg('Dust and smoke along the runway. The bombers turn away and dive for speed.'),
        },
      },
    ],
    limit: 660,
    map: MAP,
    marks: MARKS,
  },
  {
    id: 'whose-flag',
    title: msg('Good News from the Army'),
    date: '1942-10-25',
    time: 'morning',
    weather: 'broken',
    briefing: [
      msg(
        'In the night the army reported that the airfield on Guadalcanal is ours. Nobody has heard anything from there since. Fly over it, low enough to see whose aircraft stand beside the runway.',
      ),
      msg(
        'If the news is wrong, use the time: it has rained all night, and nobody takes off from deep mud in a hurry. Set fire to what stands beside the strip, and be ready for those who get off the ground.',
      ),
    ],
    history: msg(
      'In the first hour of 25 October 1942 the Japanese army reported to Rabaul that it had taken the airfield. It had not. Eighty-two aircraft came to Henderson Field in six waves that day, and at first the Wildcats could not take off from the mud. By the evening 14 of the Japanese aircraft were lost, 27 by the American count, and two American fighters, whose pilots survived.',
    ),
    own: {
      type: 'a6m2',
      wingmen: [3, 3, 2],
      at: out(17_500, 1200, 1900),
      heading: SOUTH_EAST,
      duty: { orders: { group: 'line', how: 'strafe', runs: 2 } },
    },
    flights: [
      {
        group: 'other pair',
        side: 'axis',
        type: 'a6m2',
        count: 2,
        skill: 0.45,
        at: out(17_000, 2100, 2000),
        route: [out(1500, 1500, 900), out(5000, 1500, 1300)],
      },
      {
        group: 'wildcats',
        side: 'allies',
        type: 'f4f4',
        count: [1, 2, 3],
        skill: 0.42,
        at: { ...HENDERSON, y: 0 },
        route: [out(1500, 0, 900), out(3500, -2000, 1300)],
        field: 'Fighter One',
        waits: true,
      },
    ],
    things: (ground) => lineUp(ground.fields[0]!, 12),
    // After a night of rain and shells nobody has come back to the larger guns yet.
    manned: ['lightGun'],
    goals: [
      {
        id: 'look',
        text: msg('Fly over the airfield and see whose it is'),
        needed: true,
        done: { kind: 'near', group: 'player', at: HENDERSON, within: 1700 },
      },
      {
        id: 'line',
        text: msg('Destroy aircraft beside the strip'),
        needed: true,
        done: { kind: 'destroyed', group: 'line', count: [7, 10, 10] },
        tally: { group: 'line', of: [7, 10, 10] },
        shows: ['line'],
      },
      {
        id: 'wildcat',
        text: msg('Shoot down a Wildcat yourself'),
        needed: false,
        done: { kind: 'victories', count: 1 },
      },
    ],
    triggers: [
      {
        when: { kind: 'near', group: 'player', at: HENDERSON, within: 4000 },
        orders: { group: 'other pair', orders: { group: 'line', how: 'strafe', runs: 2 } },
      },
      {
        when: { kind: 'after', seconds: 3 },
        radio: {
          from: SIGNALS,
          text: msg('Number two points ahead: the runway, and no smoke anywhere around it.'),
          wing: true,
        },
      },
      {
        when: { kind: 'near', group: 'player', at: HENDERSON, within: 4200 },
        orders: { group: 'wing', orders: { group: 'line', how: 'strafe', runs: 2 } },
        radio: {
          from: SIGNALS,
          text: msg(
            'Tracers from the edge of the field. White stars on the wings: it is not ours.',
          ),
        },
      },
      {
        when: {
          kind: 'for',
          seconds: 9,
          test: { kind: 'near', group: 'player', at: HENDERSON, within: 4200 },
        },
        enter: ['wildcats'],
        radio: {
          from: SIGNALS,
          text: msg('Mud flies up on the grass strip next to it. They are trying to take off.'),
        },
      },
      {
        when: { kind: 'done', goal: 'line' },
        radio: {
          from: SIGNALS,
          text: msg('Black smoke all along the strip. Rabaul has to know what we have seen here.'),
        },
      },
    ],
    limit: 780,
    map: { x: -5000, z: 1500, width: 50_000 },
    marks: MARKS,
  },
  {
    id: 'six-zeros',
    title: msg('Six Zeros for Eleven Ships'),
    date: '1942-11-14',
    time: 'noon',
    weather: 'scattered',
    briefing: [
      msg(
        'Eleven transports are on their way to Guadalcanal with seven thousand men and their stores. For two nights our ships were to silence the airfield. It is not silent, and since the morning its aircraft have come back again and again.',
      ),
      msg(
        'Six Zeros at a time watch over the ships, more there are not. Now it is your turn. The Dauntlesses matter, not the fighters that come with them: whoever has dropped his bomb is of no interest any more.',
      ),
    ],
    history: msg(
      'On 14 November 1942 patrols of six Zeros took turns over the convoy. Aircraft from Henderson Field and from the Enterprise sank six of the eleven transports and damaged a seventh so badly that she sank on the way back. The other four ran ashore at Tassafaronga in the night and were destroyed there the next morning.',
    ),
    own: {
      type: 'a6m2',
      wingmen: 3,
      at: { x: PASSAGE.x + 3500, y: 4500, z: PASSAGE.z + 2200 },
      heading: 2.15,
      duty: { prefer: 'bomber' },
      wing: { prefer: 'bomber', skill: 0.55 },
    },
    flights: [
      {
        group: 'other pair',
        side: 'axis',
        type: 'a6m2',
        count: 2,
        skill: 0.45,
        at: { x: PASSAGE.x - 3500, y: 3900, z: PASSAGE.z + 1500 },
        route: [
          { x: PASSAGE.x + 2500, y: 3900, z: PASSAGE.z + 2500 },
          { x: PASSAGE.x - 2500, y: 3900, z: PASSAGE.z - 1500 },
        ],
        prefer: 'bomber',
      },
      {
        group: 'dauntless',
        side: 'allies',
        type: 'sbd3',
        count: [2, 3, 4],
        skill: 0.3,
        at: { x: PASSAGE.x + 14_500, y: 3600, z: PASSAGE.z + 9500 },
        route: [{ x: PASSAGE.x, y: 3600, z: PASSAGE.z }],
        bombs: true,
        orders: { group: 'transports', how: 'dive', runs: 0, thenHome: true },
      },
      {
        group: 'wildcats',
        side: 'allies',
        type: 'f4f4',
        count: [1, 1, 2],
        skill: 0.36,
        at: { x: PASSAGE.x + 15_000, y: 4200, z: PASSAGE.z + 9000 },
        route: [{ x: PASSAGE.x, y: 4100, z: PASSAGE.z }],
        escorts: 'dauntless',
      },
      {
        group: 'second group',
        side: 'allies',
        type: 'sbd3',
        count: [2, 3, 4],
        skill: 0.3,
        at: { x: PASSAGE.x + 17_500, y: 3600, z: PASSAGE.z + 7000 },
        route: [{ x: PASSAGE.x, y: 3600, z: PASSAGE.z }],
        bombs: true,
        orders: { group: 'transports', how: 'dive', runs: 0, thenHome: true },
        waits: true,
      },
      {
        group: 'more wildcats',
        side: 'allies',
        type: 'f4f4',
        count: 2,
        skill: 0.34,
        at: { x: PASSAGE.x + 12_500, y: 3900, z: PASSAGE.z + 8000 },
        route: [{ x: PASSAGE.x, y: 3500, z: PASSAGE.z }],
        waits: true,
      },
    ],
    things: (_, level) => convoy(11, scaled([4, 3, 3], level)),
    goals: [
      {
        id: 'transports',
        text: msg('Protect the transports from both groups of Dauntlesses'),
        needed: true,
        done: {
          kind: 'for',
          seconds: 14,
          test: {
            kind: 'all',
            of: [
              { kind: 'spent', group: 'dauntless' },
              { kind: 'spent', group: 'second group' },
            ],
          },
        },
        lost: { kind: 'destroyed', group: 'transports', count: [3, 2, 2] },
        tally: { group: 'transports', of: [3, 2, 2] },
        shows: ['dauntless', 'second group'],
      },
      ownVictory(INTRUDERS, ['dauntless', 'second group']),
      {
        id: 'none',
        text: msg('Lose no transport at all'),
        needed: false,
        done: { kind: 'done', goal: 'transports' },
        lost: { kind: 'destroyed', group: 'transports', count: 1 },
      },
    ],
    triggers: [
      lateOnes(INTRUDERS, ['dauntless', 'second group', 'wildcats']),
      {
        when: { kind: 'after', seconds: 4 },
        radio: {
          from: SIGNALS,
          text: msg('Number two counts the ships below and shows ten fingers and one more.'),
        },
      },
      {
        when: { kind: 'after', seconds: 25 },
        radio: {
          from: SIGNALS,
          text: msg('Heavy guns fire from the destroyers. Follow the puffs: there they come.'),
        },
      },
      {
        when: { kind: 'after', seconds: 135 },
        enter: ['second group'],
        radio: {
          from: SIGNALS,
          text: msg('A second formation in the south-east, as large as the first.'),
        },
      },
      {
        when: { kind: 'destroyed', group: 'transports', count: 1 },
        radio: {
          from: SIGNALS,
          text: msg('Fire from bow to stern. A destroyer goes alongside to take the men off.'),
        },
      },
      {
        when: { kind: 'done', goal: 'transports' },
        radio: {
          from: SIGNALS,
          text: msg('They have nothing left to drop. The relief comes from the north-west.'),
        },
      },
    ],
    limit: 900,
    map: { x: -14_500, z: -3500, width: 56_000 },
    marks: [...MARKS, { x: PASSAGE.x, z: PASSAGE.z, name: msg('Convoy') }],
  },
];
