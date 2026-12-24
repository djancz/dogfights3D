import { msg } from '@df3d/shared';
import { trackLength, type Placement, type Track } from '@df3d/sim';
import { fromField } from '@df3d/world';
import { scaled, type Mission } from '../mission/types.ts';
import {
  BLUE_THREE,
  BLUE_TWO,
  CALAIS,
  CONTROL,
  DOVER_TOWN,
  FOLKESTONE,
  from,
  GRIS_NEZ,
  HAWKINGE,
  MARCK,
  TOWNS,
} from './places.ts';

/** Flying bombs come one after the other, each on a slightly different way to London. */
const BOMB_SPEED = 155;
const bombWay = (i: number): Track => {
  const aside = [0, 2600, -1500, 1300, -2700, 500][i % 6]!;
  // From behind Cap Gris-Nez to the hills above Folkestone, where the guns take over.
  return [
    { x: 19_500 + aside * 0.7, y: 750, z: 22_500 - aside },
    { x: -17_500 + aside * 0.7, y: 700, z: -7000 - aside },
  ];
};
/** Seconds between two of them. */
const BOMB_EVERY = 42;

/** A field at the edge of the woods between Calais and Saint-Omer. */
const RAMP = { x: 30_100, z: 24_600 };

/** The line from Saint-Omer through the plain to Calais. */
const RAILWAY: Track = [
  { x: 40_200, y: 0, z: 17_800 },
  { x: 39_000, y: 0, z: 15_200 },
  { x: 37_000, y: 0, z: 14_000 },
  { x: 35_400, y: 0, z: 12_600 },
  { x: 32_400, y: 0, z: 11_000 },
  { x: 30_600, y: 0, z: 11_050 },
  { x: 29_400, y: 0, z: 10_300 },
  { x: 29_000, y: 0, z: 9600 },
];
const TRAIN_SPEED = 15;

function train(wagons: number): Placement[] {
  const front = 5200;
  const car = (kind: Placement['kind'], group: string, back: number): Placement => ({
    kind,
    side: 'axis',
    group,
    position: { ...RAILWAY[0]! },
    heading: 0,
    speed: TRAIN_SPEED,
    track: RAILWAY,
    start: front - back,
  });
  return [
    car('locomotive', 'locomotive', 0),
    ...Array.from({ length: wagons }, (_, i) => car('wagon', 'wagons', 14.6 + i * 10.2)),
    // Guns stand on flat wagons at both ends.
    car('lightGun', 'train guns', 14.6 + wagons * 10.2),
    car('lightGun', 'train guns', 14.6 + (wagons + 1) * 10.2),
  ];
}

/** Four missions of the summer of 1944 in the Mustang. */
export const SUMMER_44: readonly Mission[] = [
  {
    id: 'flying-bombs',
    title: msg('Flying Bombs'),
    date: '1944-07-18',
    time: 'evening',
    weather: 'scattered',
    briefing: [
      msg(
        'Pilotless bombs are crossing the Strait on their way to London, low and almost as fast as you. You have about three minutes for each before it is over the coast.',
      ),
      msg(
        'Wait above their path, turn onto their course early and dive to catch up. Shoot from more than two hundred metres: a ton of explosive goes up in front of you.',
      ),
    ],
    history: msg(
      'Thousands of V-1 flying bombs were launched at London from June 1944 on. Nearly four thousand were shot down, about half of them by fighters and half by the guns.',
    ),
    own: {
      type: 'mustang3',
      wingmen: 1,
      at: { x: 1500, y: 2300, z: 3500 },
      heading: 2.3,
      field: 'Hawkinge',
      duty: { orders: { group: 'bombs', how: 'chase' } },
    },
    flights: [],
    things: () =>
      Array.from({ length: 6 }, (_, i) => {
        const track = bombWay(i);
        return {
          kind: 'flyingBomb',
          side: 'axis',
          group: 'bombs',
          position: { ...track[0]! },
          heading: 0,
          speed: BOMB_SPEED,
          // Those still to come start farther back on the same line.
          track: [behind(track, i * BOMB_EVERY * BOMB_SPEED), track[1]!],
        } satisfies Placement;
      }),
    goals: [
      {
        id: 'bombs',
        text: msg('Shoot down flying bombs before they reach the coast'),
        needed: true,
        done: { kind: 'destroyed', group: 'bombs', count: [3, 4, 4] },
        lost: { kind: 'through', group: 'bombs', count: [4, 3, 3] },
        tally: { group: 'bombs', of: [3, 4, 4] },
        shows: ['bombs'],
      },
      {
        id: 'all',
        text: msg('Let no more than one through'),
        needed: false,
        done: { kind: 'destroyed', group: 'bombs', count: 5 },
        lost: { kind: 'through', group: 'bombs', count: 2 },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 2 },
        radio: {
          from: CONTROL,
          text: msg(
            'First diver off Gris-Nez, course three one zero, two thousand feet. More behind it.',
          ),
        },
      },
      {
        when: { kind: 'destroyed', group: 'bombs', count: 1 },
        radio: {
          from: BLUE_TWO,
          text: msg('What a bang! That one will not wake anybody in London.'),
        },
      },
      {
        // The wingman leaves the first one to the leader.
        when: {
          kind: 'any',
          of: [
            {
              kind: 'for',
              seconds: 7,
              test: { kind: 'destroyed', group: 'bombs', count: 1 },
            },
            { kind: 'through', group: 'bombs', count: 1 },
          ],
        },
        orders: { group: 'wing', orders: { group: 'bombs', how: 'chase' } },
        radio: { from: BLUE_TWO, text: msg('I take the next one, Leader.') },
      },
      {
        when: { kind: 'through', group: 'bombs', count: 1 },
        radio: { from: CONTROL, text: msg('One is over the coast. The guns have it now.') },
      },
      {
        when: { kind: 'done', goal: 'bombs' },
        radio: {
          from: CONTROL,
          text: msg('That is enough to let the guns do the rest. Good work.'),
        },
      },
    ],
    limit: 600,
    map: { x: 0, z: 4500, width: 50_000 },
    marks: [...TOWNS, { ...GRIS_NEZ, name: 'Cap Gris-Nez' }],
  },
  {
    id: 'ramp',
    title: msg('The Launching Ramp'),
    date: '1944-08-05',
    time: 'morning',
    weather: 'scattered',
    briefing: [
      msg(
        'The bombs come from a ramp at the edge of the woods south-east of Calais. It is made of concrete and steel; only a bomb right beside it will do.',
      ),
      msg(
        'You carry two bombs. The others keep the gunners busy while you dive. If you miss, they will try with theirs, and after that nobody has any.',
      ),
    ],
    history: msg(
      'The launching sites were small, well hidden and strongly defended. Heavy bombers dropped thousands of tons on them, fighter-bombers looked for the ones that were left.',
    ),
    own: {
      type: 'mustang3',
      wingmen: 3,
      at: from(RAMP, -13_000, -14_500, 3000),
      heading: 2.4,
      field: 'Hawkinge',
      bombs: true,
      wing: { orders: { group: 'ramp guns', how: 'strafe', runs: 4 }, bombs: true },
      duty: { orders: { group: 'ramp', how: 'dive', runs: 0 } },
    },
    flights: [
      {
        group: 'fighters',
        side: 'axis',
        type: 'bf109g6',
        count: [1, 2, 4],
        skill: 0.5,
        at: from(RAMP, 9000, -9000, 3300),
        route: [from(RAMP, 0, 0, 2500), from(RAMP, -9000, -9000, 2500)],
        waits: true,
      },
    ],
    things: (_, level) => {
      const at = (
        kind: Placement['kind'],
        group: string,
        east: number,
        south: number,
        heading = 0,
      ): Placement => ({
        kind,
        side: 'axis',
        group,
        position: { x: RAMP.x + east, y: 0, z: RAMP.z + south },
        heading,
      });
      const guns: [Placement['kind'], number, number][] = [
        ['mediumGun', -190, 60],
        ['lightGun', 130, -120],
        ['mediumGun', 210, 110],
        ['lightGun', -110, -170],
        ['lightGun', 40, 230],
        ['mediumGun', -40, -290],
        ['heavyGun', 420, 260],
        ['heavyGun', 470, 300],
      ];
      return [
        at('ramp', 'ramp', 0, 0, -0.87),
        at('fuelStore', 'ramp store', 95, 60, 0.7),
        at('truck', 'ramp store', 60, 20, 1.1),
        at('truck', 'ramp store', -45, 50, 0.3),
        ...guns
          .slice(0, scaled([3, 5, 8], level))
          .map(([kind, x, z]) => at(kind, 'ramp guns', x, z, x)),
      ];
    },
    goals: [
      {
        id: 'ramp',
        text: msg('Destroy the ramp'),
        needed: true,
        done: { kind: 'destroyed', group: 'ramp', count: 1 },
        lost: {
          kind: 'for',
          seconds: 16,
          test: {
            kind: 'all',
            of: [
              { kind: 'spent', group: 'player' },
              { kind: 'spent', group: 'wing' },
            ],
          },
        },
        shows: ['ramp'],
      },
      {
        id: 'guns',
        text: msg('Silence three guns'),
        needed: false,
        done: { kind: 'destroyed', group: 'ramp guns', count: 3 },
        tally: { group: 'ramp guns', of: 3 },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 3 },
        radio: { from: BLUE_TWO, text: msg('We go for the guns, Leader. The ramp is yours.') },
      },
      {
        when: { kind: 'near', group: 'player', at: RAMP, within: 5000 },
        radio: {
          from: BLUE_THREE,
          text: msg('I see it: the rails on the field beside the woods.'),
        },
      },
      {
        when: {
          kind: 'for',
          seconds: 14,
          test: {
            kind: 'all',
            of: [
              { kind: 'spent', group: 'player' },
              { kind: 'not', test: { kind: 'done', goal: 'ramp' } },
            ],
          },
        },
        orders: { group: 'wing', orders: { group: 'ramp', how: 'dive', runs: 0 } },
        radio: { from: BLUE_THREE, text: msg('Close, but it still stands. We are going in!') },
      },
      {
        when: { kind: 'done', goal: 'ramp' },
        enter: ['fighters'],
        radio: {
          from: BLUE_TWO,
          text: msg('Direct hit! But look out, fighters from the north-east!'),
        },
      },
    ],
    limit: 600,
    map: { x: 15_000, z: 8000, width: 58_000 },
    marks: [
      { ...RAMP, name: msg('Launching ramp') },
      { ...CALAIS, name: 'Calais' },
      { ...DOVER_TOWN, name: 'Dover' },
      { ...HAWKINGE, name: 'Hawkinge' },
    ],
  },
  {
    id: 'train',
    title: msg('The Train to Calais'),
    date: '1944-08-19',
    time: 'dawn',
    weather: 'broken',
    briefing: [
      msg(
        'A train with ammunition for the garrison of Calais left Saint-Omer before dawn. It must not arrive.',
      ),
      msg(
        'Stop the locomotive first, then the wagons cannot run away from you. Come in from the side and pull up in time: the last two wagons carry guns.',
      ),
    ],
    history: msg(
      'In the summer of 1944 fighters attacked every train that moved in northern France by day. By August the railways there ran almost only at night.',
    ),
    own: {
      type: 'mustang3',
      wingmen: 3,
      at: { x: 24_000, y: 1500, z: 1500 },
      heading: 2.3,
      field: 'Hawkinge',
      wing: { orders: { group: 'train guns', how: 'strafe', runs: 3 } },
      duty: { orders: { group: 'locomotive', how: 'strafe', runs: 9 } },
    },
    flights: [
      {
        group: 'fighters',
        side: 'axis',
        type: 'bf109g6',
        count: [1, 2, 3],
        skill: 0.5,
        at: { x: 40_000, y: 2600, z: 23_000 },
        route: [
          { x: 35_000, y: 1800, z: 13_000 },
          { x: 30_000, y: 1800, z: 14_000 },
        ],
        waits: true,
      },
    ],
    things: (_, level) => train(scaled([7, 8, 9], level)),
    goals: [
      {
        id: 'locomotive',
        text: msg('Stop the train before it reaches Calais'),
        needed: true,
        done: { kind: 'destroyed', group: 'locomotive', count: 1 },
        lost: { kind: 'near', group: 'locomotive', at: RAILWAY.at(-1)!, within: 400 },
        shows: ['locomotive'],
      },
      {
        id: 'wagons',
        text: msg('Destroy the wagons'),
        needed: false,
        done: { kind: 'destroyed', group: 'wagons', count: [4, 5, 6] },
        tally: { group: 'wagons', of: [4, 5, 6] },
        shows: ['wagons'],
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 3 },
        radio: { from: BLUE_TWO, text: msg('There is steam over the plain, south of Marck.') },
      },
      {
        when: { kind: 'destroyed', group: 'locomotive', count: 1 },
        halt: 'wagons',
        orders: { group: 'wing', orders: { group: 'wagons', how: 'strafe', runs: 3 } },
        radio: { from: BLUE_TWO, text: msg('The boiler is gone, it stops! Now the wagons.') },
      },
      {
        when: { kind: 'destroyed', group: 'locomotive', count: 1 },
        halt: 'train guns',
      },
      {
        when: { kind: 'after', seconds: 130 },
        enter: ['fighters'],
        radio: {
          from: BLUE_THREE,
          text: msg('Messerschmitts from the south! Somebody called them.'),
        },
      },
    ],
    limit: 700,
    map: { x: 17_000, z: 5500, width: 54_000 },
    marks: [
      { ...CALAIS, name: 'Calais' },
      { ...MARCK, name: 'Marck' },
      { ...DOVER_TOWN, name: 'Dover' },
      { ...HAWKINGE, name: 'Hawkinge' },
    ],
  },
  {
    id: 'marck',
    title: msg('The Airfield at Marck'),
    date: '1944-08-31',
    time: 'morning',
    weather: 'scattered',
    briefing: [
      msg(
        'The last fighters on this side of the Strait stand at Marck, ready to leave for the east. Do not let them go.',
      ),
      msg(
        'Destroy the aircraft on the ground, then deal with their commander, who will not stay there for long. After that comes the hardest part: bring your squadron home over the sea.',
      ),
    ],
    history: msg(
      'In September 1944 the front moved along the coast towards the Strait. The garrison of Calais held out until the end of the month, long after its aircraft had gone.',
    ),
    own: {
      type: 'mustang3',
      wingmen: 3,
      at: { x: 21_000, y: 2200, z: -2500 },
      heading: 2.2,
      field: 'Hawkinge',
      bombs: true,
      wing: { orders: { group: 'guns Marck', how: 'strafe', runs: 2 } },
      duty: { orders: { group: 'line', how: 'dive', runs: 3 } },
    },
    flights: [
      {
        group: 'patrol',
        side: 'axis',
        type: 'bf109g6',
        count: [0, 0, 1],
        skill: 0.5,
        at: from(MARCK, 5000, 7000, 2400),
        route: [from(MARCK, -3000, 2000, 2200), from(MARCK, 6000, 5000, 2400)],
      },
      {
        group: 'commander',
        side: 'axis',
        type: 'bf109g6',
        count: [1, 1, 1],
        skill: 0.5,
        at: from(MARCK, 0, 0, 0),
        route: [from(MARCK, 4000, 4000, 1800), from(MARCK, -3000, -1000, 1800)],
        field: 'Marck',
        ace: { name: 'Oberst Konrad Tauber', skill: 0.62 },
        waits: true,
      },
    ],
    things: (ground) => {
      const f = ground.fields.find((o) => o.name === 'Marck')!;
      const at = (
        kind: Placement['kind'],
        group: string,
        along: number,
        across: number,
      ): Placement => {
        const p = fromField(f, along, across);
        return {
          kind,
          side: 'axis',
          group,
          position: { x: p.x, y: 0, z: p.z },
          heading: f.heading + Math.PI / 2,
        };
      };
      const edge = f.width / 2;
      return [
        // Lined up beside the strip, ready to go.
        ...[0, 1, 2, 3, 4, 5].map((i) => at('parkedPlane', 'line', 40 + i * 26, edge + 12)),
      ];
    },
    goals: [
      {
        id: 'line',
        text: msg('Destroy the aircraft on the ground'),
        needed: true,
        done: { kind: 'destroyed', group: 'line', count: [3, 4, 5] },
        tally: { group: 'line', of: [3, 4, 5] },
        shows: ['line'],
      },
      {
        id: 'commander',
        text: msg('Shoot down Oberst Tauber'),
        needed: true,
        done: { kind: 'destroyed', group: 'ace', count: 1 },
        shows: ['ace'],
      },
      {
        id: 'home',
        text: msg('Return over the coast of England'),
        needed: true,
        done: {
          kind: 'all',
          of: [
            { kind: 'done', goal: 'line' },
            { kind: 'done', goal: 'commander' },
            { kind: 'near', group: 'player', at: FOLKESTONE, within: 13_000 },
          ],
        },
      },
    ],
    triggers: [
      {
        when: { kind: 'after', seconds: 3 },
        radio: {
          from: BLUE_TWO,
          text: msg('We take the guns first. Then the line is all yours, Leader.'),
        },
      },
      {
        when: {
          kind: 'any',
          of: [
            { kind: 'destroyed', group: 'line', count: 2 },
            { kind: 'after', seconds: 150 },
          ],
        },
        enter: ['commander'],
        radio: {
          from: BLUE_THREE,
          text: msg('Somebody is taking off between the fires. That must be Tauber!'),
        },
      },
      {
        when: { kind: 'destroyed', group: 'ace', count: 1 },
        radio: { from: BLUE_TWO, text: msg('Tauber is down. Let us get out of here!') },
      },
      {
        when: {
          kind: 'all',
          of: [
            { kind: 'done', goal: 'line' },
            { kind: 'done', goal: 'commander' },
          ],
        },
        recall: true,
        radio: {
          from: CONTROL,
          text: msg('Come home over Folkestone, Blue Flight. Course three zero zero.'),
        },
      },
      {
        when: { kind: 'done', goal: 'home' },
        radio: { from: CONTROL, text: msg('We see you, Blue Flight. Welcome home.') },
      },
    ],
    limit: 1400,
    map: { x: 8000, z: -500, width: 66_000 },
    marks: [
      { ...MARCK, name: 'Marck' },
      { ...CALAIS, name: 'Calais' },
      { ...DOVER_TOWN, name: 'Dover' },
      { ...HAWKINGE, name: 'Hawkinge' },
    ],
  },
];

/** The point so many metres before the beginning of a straight way. */
function behind(t: Track, metres: number): { x: number; y: number; z: number } {
  const a = t[0]!;
  const b = t[1]!;
  const k = metres / trackLength(t);
  return { x: a.x - (b.x - a.x) * k, y: a.y, z: a.z - (b.z - a.z) * k };
}
