import { expect, it } from 'vitest';
import { SCENARIOS } from './scenarios.ts';
import { DEFAULT_MATCH, fromFields, placesOf, readSetup, TOGETHER, typesFor } from './setup.ts';

it('takes a setup from outside item by item', () => {
  expect(readSetup(null)).toEqual(DEFAULT_MATCH);
  expect(readSetup({ ...DEFAULT_MATCH, mode: 'free', planes: 12, bots: null })).toEqual({
    ...DEFAULT_MATCH,
    mode: 'free',
    planes: 12,
    bots: null,
  });
  // A number of the other mode, a wrong type, and things nobody asked for.
  const odd = readSetup({
    mode: 'team',
    planes: 12,
    stock: '8',
    minutes: 1e9,
    weather: 'toString',
    x: 1,
  });
  expect(odd).toEqual(DEFAULT_MATCH);
});

it('lets the members of a team fly only its aircraft', () => {
  expect(typesFor(DEFAULT_MATCH, 1)).toEqual(['spitfire1a', 'hurricane1']);
  expect(typesFor(DEFAULT_MATCH, 2)).toEqual(['bf109e4', 'ju87b2']);
  expect(typesFor({ ...DEFAULT_MATCH, year: 1944 }, 2)).toEqual(['bf109g6', 'fw190a8', 'me262']);
  expect(typesFor({ ...DEFAULT_MATCH, mode: 'free' }, 12).sort()).toEqual([
    'bf109e4',
    'hurricane1',
    'ju87b2',
    'spitfire1a',
  ]);
});

it('offers a start from an airfield only to a side that has one', () => {
  const island = { ...DEFAULT_MATCH, year: 1942 } as const;
  expect(readSetup(island)).toEqual(island);
  // Torpedo planes need ships to attack.
  expect(typesFor(island, 1)).toEqual(['f4f4', 'sbd3', 'f4u1']);
  expect(typesFor(island, 2)).toEqual(['a6m2', 'd3a1', 'ki43']);
  const sea = readSetup({ ...DEFAULT_MATCH, mode: 'carriers' });
  expect(typesFor(sea, 1)).toEqual(['f4f4', 'sbd3', 'tbf1']);
  expect(typesFor(sea, 2)).toEqual(['a6m2', 'd3a1', 'b5n2']);
  expect(fromFields(sea, 'b5n2')).toBe(true);
  expect(fromFields(island, 'f4f4')).toBe(true);
  expect(fromFields(island, 'a6m2')).toBe(false);
  expect(fromFields(DEFAULT_MATCH, 'bf109e4')).toBe(true);
  // A jet needs more than grass.
  expect(fromFields({ ...DEFAULT_MATCH, year: 1944 }, 'fw190a8')).toBe(true);
  expect(fromFields({ ...DEFAULT_MATCH, year: 1944 }, 'me262')).toBe(false);
  expect(fromFields({ ...DEFAULT_MATCH, year: 1989 }, 'f16a')).toBe(true);
  // Over the Yalu only the MiGs are at home.
  expect(fromFields({ ...DEFAULT_MATCH, year: 1952 }, 'mig15bis')).toBe(true);
  expect(fromFields({ ...DEFAULT_MATCH, year: 1952 }, 'f86f')).toBe(false);
  expect(fromFields({ ...island, mode: 'assault' }, 'f4f4')).toBe(false);
});

it('lets a mission or a scenario decide what belongs to it', () => {
  const mission = readSetup({
    ...DEFAULT_MATCH,
    mode: 'mission',
    mission: 'flying-bombs',
    planes: 8,
    bots: null,
    weather: 'overcast',
    level: 2,
  });
  expect(mission).toMatchObject({ year: 1944, planes: 2, bots: 1, weather: 'scattered', level: 2 });
  expect(placesOf(mission)).toBe(2);
  expect(typesFor(mission, 2)).toEqual(['mustang3']);
  // A scramble cannot begin in the air.
  expect(readSetup({ mode: 'mission', mission: 'scramble', start: 'air' }).start).toBe('field');
  expect(readSetup({ mode: 'mission', mission: '__proto__', level: 7 })).toMatchObject({
    mission: DEFAULT_MATCH.mission,
    level: 1,
  });

  const assault = readSetup({
    mode: 'assault',
    scenario: 'ramp',
    planes: 6,
    year: 1940,
    minutes: 5,
  });
  expect(assault).toMatchObject({ year: 1944, planes: 6, minutes: SCENARIOS.ramp.minutes });
  expect(placesOf(assault)).toBe(12);
  expect(readSetup({ mode: 'assault', planes: 8 }).planes).toBe(4);
});

it('offers only missions with a wing for several to fly together', () => {
  for (const id of ['largest', 'as-designed']) {
    expect(TOGETHER.some((m) => m.id === id)).toBe(false);
    expect(readSetup({ mode: 'mission', mission: id }).mission).toBe(DEFAULT_MATCH.mission);
  }
  // Its aircraft was nine years old by then.
  expect(readSetup({ mode: 'mission', mission: 'nobody-through' })).toMatchObject({
    year: 1961,
    planes: 3,
    nuclear: 'none',
  });
});
