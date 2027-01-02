import { AIRCRAFT, AIRCRAFT_IDS, eraOf, FIGHTER_IDS, type AircraftId } from '@df3d/aircraft';
import { fromHeading, set, vec } from '@df3d/shared';
import { idleCommand, World, type BattleEvent, type Entry } from '@df3d/sim';
import { LEVEL_GROUND } from '@df3d/world';
import { describe, expect, it } from 'vitest';
import { loadLand } from './land.ts';
import { landing, takeOff } from './field-tests.ts';

const land = await loadLand('dover');
const harz = await loadLand('harz');
const lands = [land, await loadLand('guadalcanal'), harz];
const isJet = (id: AircraftId): boolean => AIRCRAFT[id].engine.kind === 'jet';
/** The bombers of 1961 need a runway of almost three kilometres. */
const isGiant = (id: AircraftId): boolean => AIRCRAFT[id].length > 30;

describe.each(AIRCRAFT_IDS)('on level grass the %s', (id) => {
  it('takes off straight and climbs away', () => {
    const t = takeOff(id, LEVEL_GROUND);
    expect(t.whole).toBe(true);
    expect(t.run).toBeGreaterThan(150 * eraOf(id).reach - 10);
    const run = isGiant(id) ? 1700 : isJet(id) ? 1200 : 700 * eraOf(id).reach;
    expect(t.run).toBeLessThan(run);
    expect(t.aside).toBeLessThan(8);
    expect(t.height).toBeGreaterThan(20);
  });

  it('touches down gently and stops on the strip', () => {
    const l = landing(id, LEVEL_GROUND);
    expect(l.whole).toBe(true);
    expect(l.sink).toBeLessThan(isJet(id) ? 2.6 : 1.8);
    // Half of the length of what it lands on.
    expect(l.stopped).toBeLessThan(isGiant(id) ? 2200 : isJet(id) ? 1100 : 450);
    expect(l.aside).toBeLessThan(10);
  });
});

const strips = lands.flatMap((on) => on.fields.map((field) => ({ name: field.name, field, on })));
describe.each(strips)('from $name', ({ field, on }) => {
  const end = { ...field, heading: field.heading + Math.PI, along: -field.along };
  // Jets need concrete, and nobody else is stationed there.
  const flown = FIGHTER_IDS.filter((id) => isJet(id) === (field.surface === 'concrete'));
  it.each(flown)('the %s flies in both directions', (id) => {
    for (const f of [field, { ...end, across: -field.across }]) {
      expect(takeOff(id, on, f).whole).toBe(true);
      const l = landing(id, on, f);
      expect(l.whole).toBe(true);
      expect(Math.abs(l.stopped)).toBeLessThan(field.length / 2);
    }
  });
});

function until(world: World, seconds: number, done: () => boolean): BattleEvent[] {
  const events: BattleEvent[] = [];
  while (world.time < seconds && !done()) {
    world.step();
    events.push(...world.drainEvents());
  }
  return events;
}

it.each(FIGHTER_IDS)('the instructor lands the %s wherever the pilot looks', (type) => {
  const on = isJet(type) ? harz : land;
  const field = on.fields[0]!;
  const [sin, cos] = [Math.sin(field.heading), Math.cos(field.heading)];
  const usual = { 1918: 30, 1940: 48, 1942: 48, 1944: 56, 1952: 64, 1961: 64, 1989: 88, 2020: 88 }[
    AIRCRAFT[type].year
  ];
  const speed = type === 'me262' ? 64 : usual;
  for (const rise of [0.03, -0.08, -0.3]) {
    const world = new World({
      seed: 1,
      ground: on,
      entries: [
        {
          side: 'allies',
          type,
          pilot: 'player',
          position: vec(),
          heading: 0,
          speed: 0,
          parked: { field: field.name, slot: 0 },
        },
      ],
    });
    const p = world.planes[0]!;
    // Low over the end of the strip with the throttle closed.
    set(p.flight.position, field.x - 330 * sin, field.y + 16, field.z + 330 * cos);
    set(p.flight.velocity, speed * sin, -2, -speed * cos);
    p.flight.flaps = 1;
    p.flight.gear = 1;
    // Without a propeller to hold it up a jet has to come with the angle it needs.
    if (isJet(type)) fromHeading(p.flight.attitude, field.heading, 0.16);
    world.command(p.id, {
      ...idleCommand(),
      throttle: 0,
      gear: true,
      flaps: true,
      aim: vec(sin * Math.cos(rise), Math.sin(rise), -cos * Math.cos(rise)),
    });
    until(world, 40, () => p.still > 1);
    expect([rise, p.lost, p.grounded, p.flight.health.legs]).toEqual([rise, false, true, [1, 1]]);
    expect(p.still).toBeGreaterThan(1);
  }
});

describe('meeting the ground', () => {
  const falling = (sink: number, gear: number, speed = 38, height = 4) => {
    const entry: Entry = {
      side: 'allies',
      type: 'spitfire1a',
      pilot: 'player',
      position: vec(0, height, 0),
      heading: 0,
      speed,
    };
    const world = new World({ seed: 2, ground: LEVEL_GROUND, entries: [entry] });
    const p = world.planes[0]!;
    p.flight.gear = gear;
    p.flight.throttle = 0;
    p.flight.velocity.y = -sink;
    Object.assign(p.command, { gear: gear > 0, throttle: 0, mode: 'direct' });
    return { world, p, events: until(world, 25, () => p.status !== 'flying') };
  };

  it('a hard landing breaks the legs, a harder one the aircraft', () => {
    expect(falling(1.5, 1).p.flight.health.legs).toEqual([1, 1]);
    const hard = falling(6.4, 1);
    expect(Math.min(...hard.p.flight.health.legs)).toBe(0);
    expect(falling(16, 1).p.status).toBe('gone');
  });

  it('a belly landing saves the pilot and loses the aircraft', () => {
    const { p, events } = falling(1.5, 0, 42, 1.4);
    expect(p.status).toBe('down');
    expect(p.lost).toBe(true);
    expect(p.flight.pilot).toBeGreaterThan(0);
    expect(events.map((e) => e.kind)).toEqual(expect.arrayContaining(['touchdown', 'lost']));
    expect(events.some((e) => e.kind === 'crash')).toBe(false);
  });

  it('water ends every flight', () => {
    const wet = { ...LEVEL_GROUND, isWater: () => true };
    const entry: Entry = {
      side: 'allies',
      type: 'spitfire1a',
      pilot: 'player',
      position: vec(0, 6, 0),
      heading: 0,
      speed: 40,
    };
    const world = new World({ seed: 2, ground: wet, entries: [entry] });
    Object.assign(world.planes[0]!.command, { throttle: 0 });
    until(world, 30, () => world.planes[0]!.status === 'gone');
    expect(world.planes[0]!.status).toBe('gone');
  });

  it('the ground crew at home mends and loads the aircraft', () => {
    const parked: Entry = {
      side: 'allies',
      type: 'spitfire1a',
      pilot: 'player',
      position: vec(),
      heading: 0,
      speed: 0,
      parked: { field: 'Hawkinge', slot: 0 },
    };
    const world = new World({ seed: 1, ground: land, entries: [parked] });
    const p = world.planes[0]!;
    p.rounds = p.rounds.map(() => 0);
    p.damage.leftWing = 12;
    p.flight.fuel = 20;
    const events = until(world, 20, () => false);
    expect(events).toContainEqual({ kind: 'serviced', plane: 1, field: 'Hawkinge' });
    expect(p.rounds.every((r) => r === 300)).toBe(true);
    expect(p.damage.leftWing).toBe(0);
    expect(p.flight.fuel).toBeGreaterThan(250);
    expect(p.status).toBe('flying');
  });
});
