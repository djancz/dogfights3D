import { msg } from '@df3d/shared';
import type { Mission } from '../mission/types.ts';
import {
  EASTWARD,
  FROM_EAST,
  FROM_WEST,
  HALBERSTADT,
  HILDESHEIM,
  km,
  loner,
  MAP,
  MARKS,
  WESTWARD,
} from './harz-places.ts';
import { allDone, lateOnes, ownVictory } from './own-victory.ts';
import { BLUE_TWO, CONTROL } from './places.ts';

/** Wingmen with missiles would win the missions by themselves if they were any better. */
const NOVICE = 0.12;

/**
 * This war never came. The missions show what both sides trained for in the last autumn of the divided
 * Germany; only the notes under `history` tell what really happened.
 */
export const AUTUMN_89: readonly Mission[] = [
  {
    id: 'alert',
    title: msg('Five Minutes'),
    date: '1989-09-04',
    time: 'dawn',
    weather: 'scattered',
    briefing: [
      msg(
        'You sit in the shelter with the engine cold and the missiles armed. When the bell rings, you have five minutes to be in the air.',
      ),
      msg(
        'The Falcon carries four Sidewinders for close range and two Sparrows for a distance. A Sparrow follows the echo of your radar: keep the nose near the target until it arrives.',
      ),
    ],
    history: msg(
      'Armed fighters stood ready on both sides of the border day and night. On 4 July 1989 an empty MiG-23 whose pilot had ejected over Poland flew on across West Germany until it crashed in Belgium. American fighters followed it and could only watch. The F-16s in Europe carried no Sparrows then; in this game they have two, so that both sides can fight from far away.',
    ),
    own: {
      type: 'f16a',
      wingmen: 1,
      at: km(4, -44, 3500),
      heading: EASTWARD,
      field: 'Braunschweig-Waggum',
      scramble: true,
      wing: { skill: NOVICE },
    },
    flights: [
      {
        group: 'intruders',
        side: 'axis',
        type: 'mig29',
        count: [1, 2, 3],
        skill: 0.18,
        at: km(62, -8, 4200),
        route: [km(14, -36, 3600), km(-4, -47, 3000), km(-30, -40, 3000)],
      },
      loner('axis', 'mig29'),
    ],
    goals: [
      {
        id: 'intruders',
        text: msg('Shoot down the intruders'),
        needed: true,
        done: { kind: 'destroyed', group: 'intruders', count: [1, 2, 2] },
        tally: { group: 'intruders', of: [1, 2, 2] },
        shows: ['intruders'],
      },
      ownVictory(FROM_EAST, ['intruders']),
      {
        id: 'together',
        text: msg('Bring your wingman home'),
        needed: false,
        done: { kind: 'done', goal: 'intruders' },
        lost: { kind: 'destroyed', group: 'wing', count: 1 },
      },
    ],
    triggers: [
      lateOnes(FROM_EAST, ['intruders']),
      {
        when: { kind: 'after', seconds: 2 },
        radio: {
          from: CONTROL,
          text: msg('Alert, alert! Unknown aircraft near Halberstadt, fast, coming west.'),
        },
      },
      {
        when: { kind: 'near', group: 'intruders', at: km(28, -29, 0), within: 9000 },
        radio: { from: CONTROL, text: msg('They have crossed the border. You may shoot.') },
      },
      {
        when: allDone('intruders', 'own'),
        radio: { from: CONTROL, text: msg('That will do. Come home, coffee is on us.') },
      },
    ],
    limit: 600,
    map: MAP,
    marks: MARKS,
  },
  {
    id: 'far-arms',
    title: msg('Long Arms'),
    date: '1989-09-13',
    time: 'morning',
    weather: 'clear',
    briefing: [
      msg(
        'A new and very large fighter patrols above the border: the Su-27. It carries more missiles than you, and its radar sees you first.',
      ),
      msg(
        'When the receiver warns you, turn across the path of the missile and throw out decoys. Up close it is as big as a barn, and your Falcon turns with anybody.',
      ),
    ],
    history: msg(
      'The Su-27 entered service in the middle of the eighties. In 1989 none was based in East Germany; the nearest regiments stood in Poland. Pilots in the West knew it from a few photographs until it was shown at the air show in Paris that June.',
    ),
    own: {
      type: 'f16a',
      wingmen: 2,
      at: km(-12, -40, 6000),
      heading: EASTWARD,
      field: 'Hildesheim',
      wing: { skill: NOVICE },
    },
    flights: [
      {
        group: 'flankers',
        side: 'axis',
        type: 'su27',
        count: [1, 2, 2],
        skill: 0.1,
        at: km(52, -14, 6500),
        route: [km(18, -30, 6500), km(34, -10, 6500)],
      },
      loner('axis', 'su27'),
    ],
    goals: [
      {
        id: 'flankers',
        text: msg('Shoot down Su-27s'),
        needed: true,
        done: { kind: 'destroyed', group: 'flankers', count: [1, 2, 2] },
        tally: { group: 'flankers', of: [1, 2, 2] },
        shows: ['flankers'],
      },
      ownVictory(FROM_EAST, ['flankers']),
      {
        id: 'complete',
        text: msg('Lose nobody of your flight'),
        needed: false,
        done: { kind: 'done', goal: 'flankers' },
        lost: { kind: 'destroyed', group: 'wing', count: 1 },
      },
    ],
    triggers: [
      lateOnes(FROM_EAST, ['flankers']),
      {
        when: { kind: 'after', seconds: 4 },
        radio: { from: CONTROL, text: msg('Large echoes behind the border, high.') },
      },
      {
        when: { kind: 'near', group: 'flankers', at: km(20, -29, 0), within: 12_000 },
        radio: { from: BLUE_TWO, text: msg('My receiver is singing. He has us on his radar.') },
      },
      {
        when: { kind: 'done', goal: 'flankers' },
        radio: { from: BLUE_TWO, text: msg('Look at the size of that parachute!') },
      },
    ],
    limit: 600,
    map: MAP,
    marks: MARKS,
  },
  {
    id: 'below-radar',
    title: msg('Below the Radar'),
    date: '1989-09-21',
    time: 'noon',
    weather: 'broken',
    briefing: [
      msg(
        'They will come low along the northern edge of the Harz, where the mountains hide them from our radar, and run for Hildesheim. Others may wait above to keep you busy.',
      ),
      msg(
        'Leave those above alone. From above your radar loses them among the echoes of the ground, but the Sidewinder sees a hot engine at any height.',
      ),
    ],
    history: msg(
      'Both sides trained to fly so low that the curve of the Earth hid them from radar. People in the villages of West Germany lived with the noise: until 1990 jets were allowed to fly there at 75 metres in some areas.',
    ),
    own: {
      type: 'f16a',
      wingmen: 2,
      at: km(-26, -22, 2600),
      heading: EASTWARD,
      field: 'Hildesheim',
      wing: { skill: NOVICE },
    },
    flights: [
      {
        group: 'runners',
        side: 'axis',
        type: 'mig29',
        count: [2, 3, 4],
        skill: 0.08,
        at: km(46, 2, 700),
        route: [km(26, -8, 620), km(4, -13, 650), km(-20, -22, 600), km(-60, -36, 700)],
        speed: 235,
      },
      {
        group: 'cover',
        side: 'axis',
        type: 'mig29',
        count: [0, 1, 2],
        skill: 0.12,
        at: km(52, -4, 5200),
        route: [km(10, -16, 5000), km(-14, -20, 5000)],
      },
      loner('axis', 'mig29'),
    ],
    goals: [
      {
        id: 'runners',
        text: msg('Stop them before they reach Hildesheim'),
        needed: true,
        done: { kind: 'destroyed', group: 'runners', count: [1, 2, 3] },
        lost: { kind: 'near', group: 'runners', at: HILDESHEIM, within: 5000 },
        tally: { group: 'runners', of: [1, 2, 3] },
        shows: ['runners'],
      },
      ownVictory(FROM_EAST, ['runners', 'cover']),
      {
        id: 'all',
        text: msg('Shoot down all of them'),
        needed: false,
        done: { kind: 'destroyed', group: 'runners', count: [2, 3, 4] },
      },
    ],
    triggers: [
      lateOnes(FROM_EAST, ['runners']),
      {
        when: { kind: 'after', seconds: 3 },
        radio: { from: CONTROL, text: msg('We had them for a moment near Halberstadt. Very low.') },
      },
      {
        when: { kind: 'near', group: 'runners', at: km(4, -13, 0), within: 7000 },
        radio: { from: BLUE_TWO, text: msg('Shadows on the fields. They are right below us!') },
      },
      {
        when: { kind: 'done', goal: 'runners' },
        radio: { from: CONTROL, text: msg('The sirens in Hildesheim are quiet. Well done.') },
      },
    ],
    limit: 540,
    map: MAP,
    marks: MARKS,
  },
  {
    id: 'one-look',
    title: msg('One Look Is Enough'),
    date: '1989-09-07',
    time: 'morning',
    weather: 'scattered',
    briefing: [
      msg(
        'Falcons patrol along the border as if it belonged to them. Today you fly on your side of it, and you are allowed to answer.',
      ),
      msg(
        'The seeker of the R-73 follows your helmet: it takes hold of a target far beside the nose. Come close, look at him and launch. You have no need to win the turn.',
      ),
    ],
    history: msg(
      'After the unification the air force of West Germany took over 24 MiG-29s from the East. In mock fights western pilots learned how dangerous its helmet sight and the R-73 were at close range, and that the aircraft had little fuel and a crowded cockpit.',
    ),
    own: {
      type: 'mig29',
      wingmen: 1,
      at: km(46, -8, 4200),
      heading: WESTWARD,
      field: 'Cochstedt',
      wing: { skill: NOVICE },
    },
    flights: [
      {
        group: 'falcons',
        side: 'allies',
        type: 'f16a',
        count: [1, 2, 3],
        skill: 0.2,
        at: km(-8, -36, 4300),
        route: [km(26, -24, 4200), km(36, -6, 4200)],
      },
      loner('allies', 'f16a'),
    ],
    goals: [
      {
        id: 'falcons',
        text: msg('Shoot down F-16s'),
        needed: true,
        done: { kind: 'destroyed', group: 'falcons', count: [1, 2, 2] },
        tally: { group: 'falcons', of: [1, 2, 2] },
        shows: ['falcons'],
      },
      ownVictory(FROM_WEST, ['falcons']),
      {
        id: 'quick',
        text: msg('Do it within three minutes'),
        needed: false,
        done: { kind: 'done', goal: 'falcons' },
        lost: { kind: 'after', seconds: 180 },
      },
    ],
    triggers: [
      lateOnes(FROM_WEST, ['falcons']),
      {
        when: { kind: 'after', seconds: 3 },
        radio: {
          from: CONTROL,
          text: msg('Targets west of Helmstedt, your height. Go to meet them.'),
        },
      },
      {
        when: { kind: 'done', goal: 'falcons' },
        radio: { from: CONTROL, text: msg('Target destroyed. Watch your fuel.') },
      },
    ],
    limit: 600,
    map: MAP,
    marks: MARKS,
  },
  {
    id: 'big-brother',
    title: msg('Big Brother'),
    date: '1989-09-18',
    time: 'evening',
    weather: 'clear',
    briefing: [
      msg(
        'Two MiG-29s with cameras instead of missiles will photograph the airfield at Hildesheim. They run in fast and come straight back. You go along in the Su-27, above them and with more missiles than anybody else.',
      ),
      msg(
        'The Falcons will come up from the west. Meet them early: every one who has to turn away from your missile is one who does not shoot at the MiGs.',
      ),
    ],
    history: msg(
      'The MiG-29 burnt its fuel so fast that a fight far from home was hardly possible. The Su-27 was built for the opposite: with full tanks it could stay in the air for hours and escort others deep into enemy land.',
    ),
    own: {
      type: 'su27',
      wingmen: 1,
      at: km(34, -8, 5200),
      heading: WESTWARD,
      field: 'Allstedt',
      wing: { skill: NOVICE },
    },
    flights: [
      {
        group: 'camera',
        side: 'axis',
        type: 'mig29',
        count: 2,
        skill: 0.1,
        unarmed: true,
        // They run in and out, and leave the Falcons alone.
        only: 'bomber',
        at: km(30, -9, 3200),
        route: [
          km(-20, -26, 3000),
          km(-43, -34, 2600),
          km(-20, -14, 3200),
          km(30, 0, 3600),
          km(56, 30, 3000),
        ],
        speed: 240,
      },
      {
        group: 'falcons',
        side: 'allies',
        type: 'f16a',
        count: [1, 2, 3],
        skill: 0.2,
        at: km(-62, -44, 3800),
        route: [km(-30, -30, 3600), km(-10, -20, 3600)],
        prefer: 'fighter',
      },
      {
        group: 'late',
        side: 'allies',
        type: 'f16a',
        count: 1,
        skill: 0.2,
        at: km(-30, -58, 3500),
        route: [km(-16, -24, 3300), km(20, -4, 3400)],
        waits: true,
      },
    ],
    goals: [
      {
        id: 'pictures',
        text: msg('Bring the cameras to Hildesheim'),
        needed: true,
        done: { kind: 'near', group: 'camera', at: HILDESHEIM, within: 5000 },
        lost: { kind: 'out', group: 'camera' },
        shows: ['falcons'],
      },
      {
        id: 'camera',
        text: msg('And back over the border'),
        needed: true,
        done: {
          kind: 'all',
          of: [
            { kind: 'done', goal: 'pictures' },
            { kind: 'near', group: 'camera', at: HALBERSTADT, within: 9000 },
          ],
        },
        lost: { kind: 'destroyed', group: 'camera', count: 2 },
        shows: ['falcons', 'late'],
      },
      {
        id: 'both',
        text: msg('Lose neither of the MiGs'),
        needed: false,
        done: { kind: 'done', goal: 'camera' },
        lost: { kind: 'destroyed', group: 'camera', count: 1 },
      },
      {
        id: 'falcons',
        text: msg('Shoot down two F-16s'),
        needed: true,
        done: {
          kind: 'any',
          of: [
            { kind: 'destroyed', group: 'falcons', count: 2 },
            {
              kind: 'all',
              of: [
                { kind: 'destroyed', group: 'falcons', count: 1 },
                { kind: 'destroyed', group: 'late', count: 1 },
              ],
            },
          ],
        },
        shows: ['falcons', 'late'],
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 4 },
        radio: { from: CONTROL, text: msg('The cameras are running in. Stay with them.') },
      },
      {
        when: { kind: 'done', goal: 'pictures' },
        enter: ['late'],
        radio: {
          from: CONTROL,
          text: msg('They have their pictures. More fighters from the north, cut them off!'),
        },
      },
      {
        when: { kind: 'done', goal: 'camera' },
        radio: { from: CONTROL, text: msg('The cameras are over our land.') },
      },
      {
        when: {
          kind: 'all',
          of: [
            { kind: 'done', goal: 'camera' },
            { kind: 'done', goal: 'falcons' },
          ],
        },
        radio: { from: CONTROL, text: msg('They will remember that. You may come home.') },
      },
    ],
    limit: 720,
    map: MAP,
    marks: MARKS,
  },
  {
    id: 'last-autumn',
    title: msg('The Last Autumn'),
    date: '1989-10-02',
    time: 'evening',
    weather: 'broken',
    briefing: [
      msg(
        'Everything they have is in the air between Helmstedt and the Harz, and so is everything we have.',
      ),
      msg(
        'Use the clouds: no seeker looks through them. And count your missiles. Whoever has the last one goes home.',
      ),
    ],
    history: msg(
      'On 9 November 1989 the border was opened, without a shot. A year later Germany was one country again, and by the end of August 1994 the last Russian soldiers had left it. The aircraft that had waited for each other here for so long never met in earnest.',
    ),
    own: {
      type: 'mig29',
      wingmen: 2,
      at: km(50, -6, 5000),
      heading: WESTWARD,
      field: 'Cochstedt',
      wing: { skill: NOVICE },
    },
    flights: [
      {
        group: 'falcons',
        side: 'allies',
        type: 'f16a',
        count: [2, 3, 4],
        skill: 0.18,
        at: km(-14, -34, 5000),
        route: [km(26, -22, 4800), km(40, -8, 4800)],
      },
      {
        group: 'flankers',
        side: 'axis',
        type: 'su27',
        count: [1, 1, 0],
        skill: 0.1,
        at: km(60, -14, 6200),
        route: [km(20, -26, 6000), km(34, -10, 6000)],
      },
      {
        group: 'reserve',
        side: 'allies',
        type: 'f16a',
        count: [1, 2, 3],
        skill: 0.18,
        at: km(-40, -30, 4200),
        route: [km(16, -20, 4200), km(36, -10, 4200)],
        waits: true,
      },
      {
        group: 'stragglers',
        side: 'allies',
        type: 'f16a',
        count: 2,
        skill: 0.18,
        at: km(-40, -40, 4500),
        route: [km(16, -24, 4400), km(36, -10, 4400)],
        waits: true,
      },
    ],
    goals: [
      {
        id: 'falcons',
        text: msg('Win the sky over the border'),
        needed: true,
        done: { kind: 'destroyed', group: 'falcons', count: [1, 2, 3] },
        tally: { group: 'falcons', of: [1, 2, 3] },
        shows: ['falcons'],
      },
      {
        id: 'own',
        text: msg('Shoot down at least one yourself'),
        needed: true,
        done: { kind: 'victories', count: 1 },
        // Nobody is left to shoot down.
        lost: {
          kind: 'for',
          // One that turned for home may still fall to the player.
          seconds: 25,
          test: {
            kind: 'all',
            of: [
              { kind: 'out', group: 'falcons' },
              { kind: 'out', group: 'reserve' },
              { kind: 'out', group: 'stragglers' },
            ],
          },
        },
        shows: ['falcons', 'reserve', 'stragglers'],
      },
      {
        id: 'reserve',
        text: msg('Shoot down one of the second wave'),
        needed: false,
        done: { kind: 'destroyed', group: 'reserve', count: 1 },
        shows: ['reserve'],
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 3 },
        radio: { from: CONTROL, text: msg('A large group from Hildesheim. All of them at once.') },
      },
      {
        when: { kind: 'after', seconds: 100 },
        enter: ['reserve'],
        radio: { from: CONTROL, text: msg('A second wave behind the first one.') },
      },
      {
        when: {
          kind: 'all',
          of: [
            { kind: 'out', group: 'falcons' },
            { kind: 'out', group: 'reserve' },
            { kind: 'not', test: { kind: 'victories', count: 1 } },
          ],
        },
        enter: ['stragglers'],
        radio: { from: CONTROL, text: msg('Two more from the west. These are yours.') },
      },
      {
        when: {
          kind: 'all',
          of: [
            { kind: 'done', goal: 'falcons' },
            { kind: 'done', goal: 'own' },
          ],
        },
        radio: { from: CONTROL, text: msg('That is enough for one evening. Come home.') },
      },
    ],
    limit: 720,
    map: MAP,
    marks: MARKS,
  },
];

/** A fight of our days that hurts nobody. */
export const EXERCISES: readonly Mission[] = [
  {
    id: 'unseen',
    title: msg('Unseen'),
    date: '2020-09-15',
    time: 'morning',
    weather: 'scattered',
    briefing: [
      msg(
        'An exercise. The other side flies Su-27s and MiG-29s, as many of them as it can spare, and the computer counts every hit as if it were real.',
      ),
      msg(
        'Their radars find the F-35 only from close by. Launch the AIM-120 from far away, turn aside before they see you, and stay out of a turning fight.',
      ),
    ],
    history: msg(
      'The first F-35 of the Dutch air force landed at Leeuwarden on 31 October 2019. How far others see it is a secret, and so are most of its limits: the numbers in this game are guesses that only show the idea.',
    ),
    own: {
      type: 'f35a',
      wingmen: 1,
      at: km(-12, -36, 7000),
      heading: EASTWARD,
      field: 'Hildesheim',
      wing: { skill: NOVICE },
    },
    flights: [
      {
        group: 'flankers',
        side: 'axis',
        type: 'su27',
        count: [1, 2, 3],
        skill: 0.42,
        at: km(56, -12, 6500),
        route: [km(20, -28, 6500), km(36, -10, 6500)],
      },
      {
        group: 'fulcrums',
        side: 'axis',
        type: 'mig29',
        count: [1, 1, 2],
        skill: 0.4,
        at: km(60, 0, 5000),
        route: [km(18, -20, 5000), km(34, -4, 5000)],
      },
      loner('axis', 'mig29'),
    ],
    goals: [
      {
        id: 'flankers',
        text: msg('Shoot down Su-27s'),
        needed: true,
        done: { kind: 'destroyed', group: 'flankers', count: [1, 2, 2] },
        tally: { group: 'flankers', of: [1, 2, 2] },
        shows: ['flankers'],
      },
      ownVictory(FROM_EAST, ['flankers', 'fulcrums']),
      {
        id: 'fulcrums',
        text: msg('Shoot down a MiG-29 as well'),
        needed: false,
        done: { kind: 'destroyed', group: 'fulcrums', count: 1 },
        shows: ['fulcrums'],
      },
    ],
    triggers: [
      lateOnes(FROM_EAST, ['flankers', 'fulcrums']),
      {
        when: { kind: 'after', seconds: 3 },
        radio: { from: CONTROL, text: msg('Exercise, exercise. The other side is in the air.') },
      },
      {
        when: { kind: 'done', goal: 'flankers' },
        radio: { from: CONTROL, text: msg('They still do not know where that came from.') },
      },
    ],
    limit: 600,
    map: MAP,
    marks: MARKS,
  },
];
