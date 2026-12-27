import { msg } from '@df3d/shared';
import type { Mission } from '../mission/types.ts';
import { behind } from '../theatres/somme.ts';
import { allDone, lateOnes, ownVictory } from './own-victory.ts';
import { column, EAST, LONER, loner, MAP, MARKS, over, SIGNALS, spot } from './somme-places.ts';

/** Six missions of the spring of 1918 in the Royal Air Force. */
export const SPRING_18_RAF: readonly Mission[] = [
  {
    id: 'offensive-patrol',
    title: msg('Offensive Patrol'),
    date: '1918-04-07',
    time: 'morning',
    weather: 'scattered',
    briefing: [
      msg(
        'The Royal Air Force is six days old, and our orders are the old ones: fly over the lines, find them and fight them over their own ground.',
      ),
      msg(
        'Albatros scouts patrol between the river and Albert. The Camel turns inside them, best of all to the right, but it will not run away from anybody. Mind the wind: it always blows us towards Germany.',
      ),
    ],
    history: msg(
      'On 1 April 1918 the Royal Flying Corps and the Royal Naval Air Service became the Royal Air Force. Its fighters spent the month over the Somme, where the German offensive had come to a halt east of Amiens.',
    ),
    own: {
      type: 'camel',
      wingmen: [2, 1, 1],
      at: over('allies', 0, 1500, 2300),
      heading: EAST,
      field: 'Bertangles',
    },
    flights: [
      {
        group: 'scouts',
        side: 'axis',
        type: 'albatros5a',
        count: [2, 3, 4],
        skill: 0.42,
        at: over('axis', -1500, 6200, 2200),
        route: [over('axis', 500, 700, 2200), over('axis', -3500, 1500, 2300)],
      },
      loner('axis', 'albatros5a', 0),
    ],
    goals: [
      {
        id: 'scouts',
        text: msg('Shoot down Albatros scouts'),
        needed: true,
        done: { kind: 'destroyed', group: 'scouts', count: [1, 1, 2] },
        tally: { group: 'scouts', of: [1, 1, 2] },
        shows: ['scouts'],
      },
      ownVictory(LONER, ['scouts']),
      {
        id: 'together',
        text: msg('Lose none of your flight in the fight'),
        needed: false,
        done: { kind: 'done', goal: 'scouts' },
        lost: { kind: 'destroyed', group: 'wing', count: 1 },
      },
    ],
    triggers: [
      lateOnes(LONER, ['scouts']),
      {
        when: { kind: 'after', seconds: 3 },
        radio: { from: SIGNALS, text: msg('Black puffs in the east: their guns have seen us.') },
      },
      {
        when: { kind: 'near', group: 'scouts', at: behind('axis', -500, 1500), within: 1900 },
        radio: {
          from: SIGNALS,
          text: msg('Your wingman rocks his wings and points: V-struts, coming this way.'),
          wing: true,
        },
      },
      {
        when: allDone('scouts', 'own'),
        radio: {
          from: SIGNALS,
          text: msg('That is enough for today. Home as soon as they let you, against the wind.'),
        },
      },
    ],
    limit: 600,
    map: MAP,
    marks: MARKS,
  },
  {
    id: 'eyes',
    title: msg('The Eyes of the Guns'),
    date: '1918-04-12',
    time: 'noon',
    weather: 'scattered',
    briefing: [
      msg(
        'An R.E.8 circles over Le Hamel and tells our batteries by wireless where their shells fall. It is slow, it has to stay where it is, and everybody can see it.',
      ),
      msg(
        'Stay above it until its work is done. Do not let yourself be led away: one of them will try exactly that.',
      ),
    ],
    history: msg(
      'The R.E.8 was the most common British two-seater over the Western Front. Artillery spotting was the most important work done in the air, and the fighters of both sides were there to allow it or to stop it.',
    ),
    own: {
      type: 'camel',
      wingmen: 1,
      at: over('allies', 4200, 900, 2100),
      heading: EAST,
      field: 'Bertangles',
      // A beginner: what happens to the two-seater is up to the player.
      wing: { skill: 0.12 },
    },
    flights: [
      {
        group: 'spotter',
        side: 'allies',
        type: 're8',
        count: 1,
        skill: 0.1,
        at: over('allies', 5200, 1200, 1250),
        route: [
          over('allies', 6800, 700, 1250),
          over('allies', 6000, 2100, 1250),
          over('allies', 3600, 1900, 1250),
          over('allies', 3800, 600, 1250),
        ],
      },
      {
        group: 'hunters',
        side: 'axis',
        type: 'albatros5a',
        count: 2,
        skill: 0.3,
        at: over('axis', 3500, 5200, 1900),
        route: [over('allies', 5000, 900, 1400)],
        prefer: 'bomber',
      },
      {
        group: 'triplanes',
        side: 'axis',
        type: 'dr1',
        count: [1, 1, 2],
        skill: 0.35,
        at: over('axis', 6500, 6200, 2300),
        route: [over('allies', 5000, 900, 1400)],
        prefer: 'bomber',
        waits: true,
      },
      loner('axis', 'albatros5a', 5000),
    ],
    goals: [
      {
        id: 'spotter',
        text: msg('Protect the R.E.8 until its work is done'),
        needed: true,
        lost: { kind: 'destroyed', group: 'spotter', count: 1 },
        done: { kind: 'after', seconds: 300 },
        shows: ['hunters', 'triplanes'],
      },
      ownVictory(LONER, ['hunters', 'triplanes']),
      {
        id: 'three',
        text: msg('Let none of them get away'),
        needed: false,
        done: {
          kind: 'all',
          of: [
            { kind: 'destroyed', group: 'hunters', count: 2 },
            { kind: 'destroyed', group: 'triplanes', count: [1, 1, 2] },
          ],
        },
      },
    ],
    triggers: [
      lateOnes(LONER, ['hunters', 'triplanes']),
      {
        when: { kind: 'after', seconds: 6 },
        radio: { from: SIGNALS, text: msg('The observer waves: he has begun to signal.') },
      },
      {
        when: { kind: 'after', seconds: 110 },
        enter: ['triplanes'],
        radio: {
          from: SIGNALS,
          text: msg('White puffs in the east: our guns point at more of them.'),
        },
      },
      {
        when: { kind: 'after', seconds: 210 },
        radio: {
          from: SIGNALS,
          text: msg('The shells walk into the target. A minute and a half more.'),
        },
      },
      {
        when: { kind: 'done', goal: 'spotter' },
        radio: {
          from: SIGNALS,
          text: msg('A green flare from the R.E.8: finished, and thank you.'),
        },
      },
    ],
    limit: 480,
    map: MAP,
    marks: MARKS,
  },
  {
    id: 'sausages',
    title: msg('Sausages'),
    date: '1918-04-16',
    time: 'morning',
    weather: 'broken',
    briefing: [
      msg(
        'Under each of those balloons hangs a basket with a man, a telephone and a very good telescope. As long as they are up, nothing moves on our roads without being shelled.',
      ),
      msg(
        'Two of them have to burn. Dive from above, fire from close by, and get out low. Machine guns stand all round, and they know the height exactly. Beware of the cable.',
      ),
    ],
    history: msg(
      'Observation balloons were filled with hydrogen and guarded by rings of guns. Their observers had parachutes and used them often, while British pilots were never given any during the war.',
    ),
    own: {
      type: 'se5a',
      wingmen: 2,
      at: over('allies', 1000, 1500, 1900),
      heading: EAST,
      field: 'Bertangles',
      wing: { orders: { group: 'balloon axis 3', how: 'strafe', runs: 5 } },
      duty: { orders: { group: 'balloon axis 2', how: 'strafe', runs: 7 } },
    },
    flights: [
      {
        group: 'guard',
        side: 'axis',
        type: 'albatros5a',
        count: [1, 2, 3],
        skill: 0.42,
        at: over('axis', -6500, 9500, 2200),
        route: [over('axis', -2600, 4600, 1700), over('axis', 4300, 5000, 1700)],
        waits: true,
      },
    ],
    goals: [
      {
        id: 'north',
        text: msg('Burn the balloon north of Morlancourt'),
        needed: true,
        done: { kind: 'destroyed', group: 'balloon axis 2', count: 1 },
        shows: ['balloon axis 2'],
      },
      {
        id: 'south',
        text: msg('Burn the balloon by the river'),
        needed: true,
        done: { kind: 'destroyed', group: 'balloon axis 3', count: 1 },
        shows: ['balloon axis 3'],
      },
      {
        id: 'third',
        text: msg('Burn a third one'),
        needed: false,
        done: {
          kind: 'any',
          of: [
            { kind: 'destroyed', group: 'balloon axis 1', count: 1 },
            { kind: 'destroyed', group: 'balloon axis 4', count: 1 },
          ],
        },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 110 },
        enter: ['guard'],
        radio: {
          from: SIGNALS,
          text: msg('Specks in the north-east. They have been called to help.'),
        },
      },
      {
        when: {
          kind: 'any',
          of: [
            { kind: 'done', goal: 'north' },
            { kind: 'done', goal: 'south' },
          ],
        },
        radio: { from: SIGNALS, text: msg('It burns! The man in the basket has jumped.') },
      },
    ],
    limit: 720,
    map: MAP,
    marks: MARKS,
  },
  {
    id: 'visitor',
    title: msg('A Visitor High Up'),
    date: '1918-04-18',
    time: 'noon',
    weather: 'clear',
    briefing: [
      msg(
        'Every day at noon a two-seater comes over at four thousand metres, photographs Amiens and its railways, and is gone before anybody has climbed to it.',
      ),
      msg(
        'Today you are up there first. Its observer covers the sky behind and above. Come from below, where his gun cannot follow, and do not let the plates get home.',
      ),
    ],
    history: msg(
      'Amiens, with its railway junction, was what the German offensive wanted most. Two-seaters like the D.F.W. photographed it day after day from as high as they could fly.',
    ),
    own: {
      type: 'se5a',
      wingmen: 1,
      at: over('allies', 6000, 7000, 3900),
      heading: 1.2,
      field: 'Bertangles',
      high: 0.97,
      wing: { only: 'fighter' },
      duty: { prefer: 'bomber' },
    },
    flights: [
      {
        group: 'visitor',
        side: 'axis',
        type: 'dfw5',
        count: 1,
        skill: 0.55,
        at: over('axis', 4000, 5200, 4050),
        route: [
          over('allies', 6500, 9500, 4050),
          over('allies', 9500, 9000, 4050),
          over('axis', 9000, 6000, 4000),
          over('axis', 8000, 11_000, 3800),
        ],
        leaves: true,
      },
      {
        group: 'escort',
        side: 'axis',
        type: 'albatros5a',
        count: [0, 1, 2],
        skill: 0.42,
        at: over('axis', 4200, 5900, 4250),
        route: [],
        escorts: 'visitor',
      },
    ],
    goals: [
      {
        id: 'visitor',
        text: msg('Shoot down the two-seater'),
        needed: true,
        done: { kind: 'destroyed', group: 'visitor', count: 1 },
        lost: { kind: 'through', group: 'visitor', count: 1 },
        shows: ['visitor'],
      },
      {
        id: 'ours',
        text: msg('Do it before it is back over the lines'),
        needed: false,
        done: { kind: 'done', goal: 'visitor' },
        lost: {
          kind: 'all',
          of: [
            { kind: 'after', seconds: 240 },
            { kind: 'near', group: 'visitor', at: behind('axis', 9000, 4200), within: 3000 },
          ],
        },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 4 },
        radio: {
          from: SIGNALS,
          text: msg('White puffs in the east, at our height. That must be him.'),
        },
      },
      {
        when: { kind: 'done', goal: 'visitor' },
        radio: { from: SIGNALS, text: msg('Down he goes, and his photographs with him.') },
      },
    ],
    limit: 660,
    map: { ...behind('allies', 3500, 3000), width: 44_000 },
    marks: [...MARKS, spot('Amiens')],
  },
  {
    id: 'morlancourt',
    title: msg('Over Morlancourt Ridge'),
    date: '1918-04-21',
    time: 'morning',
    weather: 'scattered',
    briefing: [
      msg(
        'Triplanes in all colours have moved to Cappy, just behind the front. This morning the haze is lifting, and they will come up as we do.',
      ),
      msg(
        'They climb better than you and turn as well. Stay together, use your speed, and look behind you before you follow anybody down.',
      ),
    ],
    history: msg(
      'On 21 April 1918 Manfred von Richthofen was killed low over Morlancourt Ridge while he followed a Camel of 209 Squadron. The Royal Air Force credited Captain Roy Brown. Most historians today think that a machine gun on the ground hit him.',
    ),
    own: {
      type: 'camel',
      wingmen: [2, 2, 1],
      at: over('allies', 800, 1300, 2700),
      heading: EAST,
      field: 'Bertangles',
    },
    flights: [
      {
        group: 'circus',
        side: 'axis',
        type: 'dr1',
        count: [2, 3, 4],
        skill: 0.3,
        at: over('axis', 2500, 5000, 2700),
        route: [over('axis', 500, 500, 2600), over('axis', -2000, 1000, 2600)],
        ace: { name: 'Leutnant Viktor Rauch', skill: 0.6 },
      },
      {
        group: 'late',
        side: 'axis',
        type: 'albatros5a',
        count: [1, 1, 2],
        skill: 0.3,
        at: over('axis', -4500, 7000, 2900),
        route: [over('axis', 0, 500, 2500)],
        waits: true,
      },
      loner('axis', 'albatros5a', -1500),
    ],
    goals: [
      {
        id: 'circus',
        text: msg('Shoot down triplanes'),
        needed: true,
        done: { kind: 'destroyed', group: 'circus', count: [1, 1, 2] },
        tally: { group: 'circus', of: [1, 1, 2] },
        shows: ['circus', 'ace', 'late'],
      },
      ownVictory(LONER, ['circus', 'ace', 'late']),
      {
        id: 'ace',
        text: msg('Shoot down their leader'),
        needed: false,
        done: { kind: 'destroyed', group: 'ace', count: 1 },
      },
    ],
    triggers: [
      lateOnes(LONER, ['circus', 'late']),
      {
        when: { kind: 'after', seconds: 3 },
        radio: { from: SIGNALS, text: msg('Triplanes climbing out of the haze over the river.') },
      },
      {
        when: { kind: 'after', seconds: 100 },
        enter: ['late'],
        radio: {
          from: SIGNALS,
          text: msg('More of them from the north, with V-struts this time.'),
        },
      },
      {
        when: { kind: 'done', goal: 'ace' },
        radio: { from: SIGNALS, text: msg('Their leader is going down. The others look for him.') },
      },
    ],
    limit: 720,
    map: MAP,
    marks: MARKS,
  },
  {
    id: 'low-work',
    title: msg('Low Work'),
    date: '1918-04-24',
    time: 'evening',
    weather: 'broken',
    briefing: [
      msg(
        'They took Villers-Bretonneux this morning, with tanks. Tonight our infantry will go and get it back. Everything that brings them shells and men has to be stopped now.',
      ),
      msg(
        'A column of lorries stands on the road behind the village. You carry four small bombs and full belts. Go in low, and do not fly the same way twice.',
      ),
    ],
    history: msg(
      'At Villers-Bretonneux on 24 April 1918 tanks fought tanks for the first time. Australian and British troops took the village back during the night. Attacks on troops from low down were what fighter pilots feared most that spring.',
    ),
    own: {
      type: 'camel',
      wingmen: 2,
      at: over('allies', 8200, 2600, 900),
      heading: EAST,
      field: 'Bertangles',
      bombs: true,
      wing: { orders: { group: 'column', how: 'strafe', runs: 2 } },
      duty: { orders: { group: 'column', how: 'dive', runs: 7 } },
    },
    flights: [
      {
        group: 'patrol',
        side: 'axis',
        type: 'dr1',
        count: [1, 1, 2],
        skill: 0.4,
        at: over('axis', 4000, 8200, 1900),
        route: [over('axis', 9000, 2600, 1300), over('axis', 7000, 3500, 1300)],
        waits: true,
      },
    ],
    things: () => column('axis', 9200, 2700, 9),
    goals: [
      {
        id: 'column',
        text: msg('Destroy lorries of the column'),
        needed: true,
        done: { kind: 'destroyed', group: 'column', count: [3, 4, 5] },
        tally: { group: 'column', of: [3, 4, 5] },
        shows: ['column'],
      },
      {
        id: 'whole',
        text: msg('Leave nothing of it'),
        needed: false,
        done: { kind: 'destroyed', group: 'column', count: 9 },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 3 },
        radio: {
          from: SIGNALS,
          text: msg('Smoke over the village. The road lies right behind it.'),
        },
      },
      {
        when: { kind: 'after', seconds: 170 },
        enter: ['patrol'],
        radio: {
          from: SIGNALS,
          text: msg('Your wingman points up: triplanes above us.'),
          wing: true,
        },
      },
      {
        when: { kind: 'done', goal: 'column' },
        radio: {
          from: SIGNALS,
          text: msg('The road is blocked. The infantry waves with its helmets.'),
        },
      },
    ],
    limit: 600,
    map: { ...behind('axis', 7000, 0), width: 40_000 },
    marks: MARKS,
  },
];
