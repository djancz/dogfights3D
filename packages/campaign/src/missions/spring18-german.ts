import { msg } from '@df3d/shared';
import type { Mission } from '../mission/types.ts';
import { behind } from '../theatres/somme.ts';
import { allDone, lateOnes, ownVictory } from './own-victory.ts';
import { LONER, loner, MAP, MARKS, over, SIGNALS, spot, WEST } from './somme-places.ts';

/** And six on the other side of the trenches. */
export const SPRING_18_GERMAN: readonly Mission[] = [
  {
    id: 'artillery-flier',
    title: msg('The Artillery Flier'),
    date: '1918-04-06',
    time: 'morning',
    weather: 'scattered',
    briefing: [
      msg(
        'An R.E.8 flies its circles over Sailly-le-Sec and directs the English batteries. The infantry has asked for us twice since sunrise.',
      ),
      msg(
        'Take it from behind and below: its observer has a free field of fire upwards. Its escort will not be far. In the Albatros you dive faster than a Camel turns, but not for too long. The lower wing does not like it.',
      ),
    ],
    history: msg(
      'The lower wing of the Albatros had a single spar and could twist in a long dive until it broke. Braces were added and speeds forbidden, but the weakness was never quite cured.',
    ),
    own: {
      type: 'albatros5a',
      wingmen: 2,
      at: over('axis', 2600, 2600, 2100),
      heading: WEST,
      field: 'Cappy',
      wing: { prefer: 'fighter' },
      duty: { prefer: 'bomber' },
    },
    flights: [
      {
        group: 'spotter',
        side: 'allies',
        type: 're8',
        count: 1,
        skill: 0.25,
        at: over('allies', 3600, 1500, 1200),
        route: [
          over('allies', 5200, 800, 1200),
          over('allies', 4800, 2600, 1200),
          over('allies', 2200, 2300, 1200),
          over('allies', 2400, 800, 1200),
        ],
      },
      {
        group: 'escort',
        side: 'allies',
        type: 'camel',
        count: [0, 1, 1],
        skill: 0.3,
        at: over('allies', 1500, 4200, 2000),
        route: [over('allies', 3600, 1500, 1700), over('allies', 2000, 2600, 1700)],
      },
    ],
    goals: [
      {
        id: 'spotter',
        text: msg('Shoot down the R.E.8'),
        needed: true,
        done: { kind: 'destroyed', group: 'spotter', count: 1 },
        shows: ['spotter'],
      },
      {
        id: 'quick',
        text: msg('Do it within three minutes'),
        needed: false,
        done: { kind: 'done', goal: 'spotter' },
        lost: { kind: 'after', seconds: 180 },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 4 },
        radio: {
          from: SIGNALS,
          text: msg('A signal cloth in the trench points to the west: there he is.'),
        },
      },
      {
        when: { kind: 'done', goal: 'spotter' },
        radio: { from: SIGNALS, text: msg('Their batteries fall silent, one after the other.') },
      },
    ],
    limit: 540,
    map: MAP,
    marks: MARKS,
  },
  {
    id: 'dragons',
    title: msg('Guarding the Dragons'),
    date: '1918-04-13',
    time: 'noon',
    weather: 'broken',
    briefing: [
      msg(
        'The balloon crews call their charges dragons, and the English have been burning them all week. Today they will come again.',
      ),
      msg(
        'They dive steeply and leave low. Do not wait beside the balloons, wait above them, on the side the attack comes from. And stay clear of the cables.',
      ),
    ],
    history: msg(
      'A burning balloon counted as much as an aircraft for the pilot who shot it down. Few made it their speciality, because the guns around a balloon knew the height of the attacker beforehand.',
    ),
    own: {
      type: 'albatros5a',
      wingmen: 1,
      at: over('axis', 1200, 3300, 2200),
      heading: WEST,
      field: 'Cappy',
    },
    flights: [
      {
        group: 'burners',
        side: 'allies',
        type: 'se5a',
        count: [1, 2, 3],
        skill: 0.42,
        at: over('allies', -1200, 3000, 1900),
        route: [over('axis', -2600, 4600, 1500)],
        orders: { group: 'balloon axis 2', how: 'strafe', runs: 8, thenHome: true },
      },
      {
        group: 'second',
        side: 'allies',
        type: 'se5a',
        count: [1, 2, 2],
        skill: 0.42,
        at: over('allies', 4000, 4200, 2000),
        route: [over('axis', 4300, 5000, 1500)],
        orders: { group: 'balloon axis 3', how: 'strafe', runs: 8, thenHome: true },
        waits: true,
      },
    ],
    goals: [
      {
        id: 'dragons',
        text: msg('Keep at least one of the two balloons up'),
        needed: true,
        lost: {
          kind: 'all',
          of: [
            { kind: 'destroyed', group: 'balloon axis 2', count: 1 },
            { kind: 'destroyed', group: 'balloon axis 3', count: 1 },
          ],
        },
        done: { kind: 'after', seconds: 360 },
        shows: ['burners', 'second'],
      },
      {
        id: 'both',
        text: msg('Lose none of them'),
        needed: false,
        done: { kind: 'done', goal: 'dragons' },
        lost: {
          kind: 'any',
          of: [
            { kind: 'destroyed', group: 'balloon axis 2', count: 1 },
            { kind: 'destroyed', group: 'balloon axis 3', count: 1 },
          ],
        },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 4 },
        radio: {
          from: SIGNALS,
          text: msg('The winch by Morlancourt pulls its balloon down: they are coming.'),
        },
      },
      {
        when: { kind: 'after', seconds: 90 },
        enter: ['second'],
        radio: {
          from: SIGNALS,
          text: msg('Bursts over the river. There are more, farther south.'),
        },
      },
      {
        when: { kind: 'done', goal: 'dragons' },
        radio: {
          from: SIGNALS,
          text: msg('The observers have seen what they wanted. Now the dragons may come down.'),
        },
      },
    ],
    limit: 660,
    map: MAP,
    marks: MARKS,
  },
  {
    id: 'photographs',
    title: msg('Photographs of Corbie'),
    date: '1918-04-17',
    time: 'morning',
    weather: 'scattered',
    briefing: [
      msg(
        'The staff wants to know what the English are bringing up through Corbie. A D.F.W. will photograph the roads, and it has to fly straight and level to do it.',
      ),
      msg(
        'You fly the triplane above it. You are the slowest of all, so you cannot run after anybody and need not: whoever wants the two-seater has to come to you.',
      ),
    ],
    history: msg(
      'Triplanes climbed and turned better than almost anything else in the spring of 1918, but nearly every opponent was faster. Their engines also suffered because Germany had run out of castor oil to grease them.',
    ),
    own: {
      type: 'dr1',
      wingmen: 1,
      at: over('axis', 2200, 2300, 2900),
      heading: WEST,
      field: 'Cappy',
      high: 0.95,
      wing: { skill: 0.35 },
    },
    flights: [
      {
        group: 'photographer',
        side: 'axis',
        type: 'dfw5',
        count: 1,
        skill: 0.1,
        at: over('axis', 2200, 1800, 2500),
        route: [
          over('allies', 3600, 3900, 2500),
          over('allies', 5800, 3900, 2500),
          over('axis', 3600, 2000, 2400),
          over('axis', 3600, 5000, 2200),
        ],
        leaves: true,
      },
      {
        group: 'interceptors',
        side: 'allies',
        type: 'se5a',
        count: [1, 1, 2],
        skill: 0.18,
        at: over('allies', 1500, 9600, 2900),
        route: [over('allies', 4000, 4000, 2600)],
        prefer: 'bomber',
      },
      {
        group: 'second',
        side: 'allies',
        type: 'camel',
        count: [1, 1, 2],
        skill: 0.18,
        at: over('allies', 8500, 6000, 2600),
        route: [over('allies', 5500, 3500, 2500)],
        prefer: 'bomber',
        waits: true,
      },
      loner('allies', 'camel', 4000),
    ],
    goals: [
      {
        id: 'photographer',
        text: msg('Bring the two-seater home'),
        needed: true,
        lost: { kind: 'destroyed', group: 'photographer', count: 1 },
        done: { kind: 'through', group: 'photographer', count: 1 },
        shows: ['interceptors', 'second'],
      },
      ownVictory(LONER, ['interceptors', 'second']),
    ],
    triggers: [
      lateOnes(LONER, ['interceptors', 'second']),
      {
        when: { kind: 'after', seconds: 4 },
        radio: {
          from: SIGNALS,
          text: msg('The observer of the D.F.W. raises his arm: straight on from here.'),
        },
      },
      {
        when: { kind: 'after', seconds: 75 },
        enter: ['second'],
        radio: { from: SIGNALS, text: msg('He points south. Small ones, very quick: Camels.') },
      },
      {
        when: { kind: 'done', goal: 'photographer' },
        radio: {
          from: SIGNALS,
          text: msg('The plates are safe. The staff may look at Corbie as long as it likes.'),
        },
      },
    ],
    limit: 720,
    map: MAP,
    marks: [...MARKS, spot('Corbie')],
  },
  {
    id: 'cappy',
    title: msg('Alarm at Cappy'),
    date: '1918-04-20',
    time: 'dawn',
    weather: 'broken',
    briefing: [
      msg(
        'We have hardly put up our tents, and they have found us already. Camels with small bombs are on their way.',
      ),
      msg(
        'The engines are warm. Take off at once, climb for the west and stop them before they reach the field.',
      ),
    ],
    history: msg(
      'The fighter wing with the triplanes followed the front from field to field in tents and lorries, which is how it came to be called the Flying Circus. It moved to Cappy in the middle of April 1918.',
    ),
    own: {
      type: 'dr1',
      wingmen: [2, 1, 1],
      at: over('axis', 2800, 9500, 900),
      heading: WEST,
      field: 'Cappy',
      scramble: true,
    },
    flights: [
      {
        group: 'raiders',
        side: 'allies',
        type: 'camel',
        count: [2, 2, 3],
        skill: 0.12,
        at: over('allies', 2600, 8500, 1100),
        route: [over('axis', 3200, 11_000, 900)],
        bombs: true,
        orders: { group: 'field Cappy', how: 'dive', runs: 1, thenHome: true },
      },
      {
        ...loner('allies', 'camel', 2600),
        at: over('axis', 2600, 3000, 1500),
        route: [over('axis', 3200, 11_000, 1000)],
      },
    ],
    goals: [
      {
        id: 'raiders',
        text: msg('Shoot down raiders'),
        needed: true,
        done: { kind: 'destroyed', group: 'raiders', count: [1, 1, 2] },
        lost: {
          kind: 'all',
          of: [
            { kind: 'out', group: 'raiders' },
            { kind: 'not', test: { kind: 'destroyed', group: 'raiders', count: [1, 1, 2] } },
          ],
        },
        tally: { group: 'raiders', of: [1, 1, 2] },
        shows: ['raiders'],
      },
      ownVictory(LONER, ['raiders']),
      {
        id: 'field',
        text: msg('Lose no more than two things on the airfield'),
        needed: false,
        done: { kind: 'for', seconds: 5, test: { kind: 'out', group: 'raiders' } },
        lost: { kind: 'destroyed', group: 'field Cappy', count: 3 },
      },
    ],
    triggers: [
      lateOnes(LONER, ['raiders']),
      {
        when: { kind: 'after', seconds: 2 },
        radio: { from: SIGNALS, text: msg('Three red flares over the field: alarm!') },
      },
      {
        when: { kind: 'near', group: 'raiders', at: spot('Cappy'), within: 3600 },
        radio: { from: SIGNALS, text: msg('Our own guns are firing. They are nearly here.') },
      },
      {
        when: { kind: 'done', goal: 'raiders' },
        radio: {
          from: SIGNALS,
          text: msg('One of them burns behind the tents. The mechanics cheer.'),
        },
      },
    ],
    limit: 780,
    map: { ...behind('axis', 3000, 6000), width: 36_000 },
    marks: MARKS,
  },
  {
    id: 'caquot',
    title: msg('The Balloon at Corbie'),
    date: '1918-04-23',
    time: 'evening',
    weather: 'scattered',
    briefing: [
      msg(
        'Tomorrow the infantry attacks Villers-Bretonneux. Tonight the English must not see where the guns are being moved.',
      ),
      msg(
        'Two of their balloons can look into our valley. Burn them out of the evening sun. Their gunners are good, and every fighter from Bertangles will come when it burns.',
      ),
    ],
    history: msg(
      'British and French balloons were of a French type with three lobes at the tail, which stood quiet in a strong wind. The German army copied it when it found out how much better it was than its own.',
    ),
    own: {
      type: 'albatros5a',
      wingmen: 2,
      at: over('axis', 2000, 1600, 2000),
      heading: WEST,
      field: 'Cappy',
      wing: { orders: { group: 'balloon allies 2', how: 'strafe', runs: 5 } },
      duty: { orders: { group: 'balloon allies 3', how: 'strafe', runs: 7 } },
    },
    flights: [
      {
        group: 'guard',
        side: 'allies',
        type: 'se5a',
        count: [1, 1, 2],
        skill: 0.3,
        at: over('allies', 500, 10_000, 2100),
        route: [over('allies', 4300, 5000, 1600), over('allies', -2600, 4600, 1600)],
        waits: true,
      },
    ],
    goals: [
      {
        id: 'river',
        text: msg('Burn the balloon by the river'),
        needed: true,
        done: { kind: 'destroyed', group: 'balloon allies 3', count: 1 },
        shows: ['balloon allies 3'],
      },
      {
        id: 'ridge',
        text: msg('Burn the balloon behind the ridge'),
        needed: true,
        done: { kind: 'destroyed', group: 'balloon allies 2', count: 1 },
        shows: ['balloon allies 2'],
      },
      {
        id: 'quick',
        text: msg('Do both within four minutes'),
        needed: false,
        done: {
          kind: 'all',
          of: [
            { kind: 'done', goal: 'river' },
            { kind: 'done', goal: 'ridge' },
          ],
        },
        lost: { kind: 'after', seconds: 240 },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 80 },
        enter: ['guard'],
        radio: { from: SIGNALS, text: msg('Dust over Bertangles: they are taking off.') },
      },
      {
        when: { kind: 'done', goal: 'river' },
        radio: {
          from: SIGNALS,
          text: msg('A torch over the river. It must be seen as far as Amiens.'),
        },
      },
    ],
    limit: 720,
    map: MAP,
    marks: [...MARKS, spot('Corbie')],
  },
  {
    id: 'circus',
    title: msg('The Circus'),
    date: '1918-05-03',
    time: 'evening',
    weather: 'broken',
    briefing: [
      msg(
        'The offensive has stopped, and they are more every day. This evening everything that can fly on our side goes up once more, and so does theirs.',
      ),
      msg(
        'Climb first, then fight. In the triplane you may let them come: pull up over them and be behind them when they have passed.',
      ),
    ],
    history: msg(
      'By the summer of 1918 the triplanes had been replaced by the Fokker D.VII, which many thought the best fighter of the war. The armistice named it as a weapon that had to be handed over.',
    ),
    own: {
      type: 'dr1',
      wingmen: 1,
      at: over('axis', 1000, 1800, 2700),
      heading: WEST,
      field: 'Cappy',
      high: 0.85,
    },
    flights: [
      {
        group: 'camels',
        side: 'allies',
        type: 'camel',
        count: [2, 3, 4],
        skill: 0.32,
        at: over('allies', -500, 3800, 2600),
        route: [over('axis', 800, 300, 2500), over('allies', -1500, 800, 2500)],
        ace: { name: 'Captain Noel Ferriby', skill: 0.6 },
      },
      {
        group: 'scouts',
        side: 'allies',
        type: 'se5a',
        count: [1, 2, 2],
        skill: 0.34,
        at: over('allies', 3500, 7200, 3000),
        route: [over('axis', 800, 300, 2700)],
        waits: true,
      },
      loner('allies', 'camel', 0),
    ],
    goals: [
      {
        id: 'fight',
        text: msg('Shoot down Camels'),
        needed: true,
        done: { kind: 'destroyed', group: 'camels', count: [1, 1, 2] },
        tally: { group: 'camels', of: [1, 1, 2] },
        shows: ['camels', 'ace', 'scouts'],
      },
      ownVictory(LONER, ['camels', 'ace', 'scouts']),
      {
        id: 'ace',
        text: msg('Shoot down their leader'),
        needed: false,
        done: { kind: 'destroyed', group: 'ace', count: 1 },
      },
    ],
    triggers: [
      lateOnes(LONER, ['camels', 'scouts']),
      {
        when: { kind: 'after', seconds: 3 },
        radio: { from: SIGNALS, text: msg('Round noses in the west, a whole swarm of them.') },
      },
      {
        when: { kind: 'after', seconds: 90 },
        enter: ['scouts'],
        radio: { from: SIGNALS, text: msg('And above them the square ones, the S.E.s. Look up!') },
      },
      {
        when: allDone('fight', 'own'),
        radio: {
          from: SIGNALS,
          text: msg('A green flare over Cappy: enough for tonight. Come down when you can.'),
        },
      },
    ],
    limit: 720,
    map: MAP,
    marks: MARKS,
  },
];
