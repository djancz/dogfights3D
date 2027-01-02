import { AIRCRAFT_IDS, TARGETS } from '@df3d/aircraft';
import { DEFAULT_MATCH } from '@df3d/match';
import { createRng, fromHeading, quat, vec } from '@df3d/shared';
import { createFlight, idleCommand, newPlane, placeThing, type BattleEvent } from '@df3d/sim';
import { LEVEL_GROUND } from '@df3d/world';
import { describe, expect, it } from 'vitest';
import { Reader, Writer } from './bytes.ts';
import { readCommands, writeCommands } from './command.ts';
import { readClientMessage, readCode, readName } from './messages.ts';
import {
  dress,
  packBomb,
  packEvent,
  packIntro,
  packSeen,
  packSelf,
  packThing,
  readSnapshot,
  writeSnapshot,
} from './snapshot.ts';

const NOTHING = {
  self: null,
  intros: [],
  planes: [],
  things: [],
  bombs: [],
  missiles: [],
  bursts: [],
  events: [],
};
const plane = (type = AIRCRAFT_IDS[0]!, id = 7) => {
  const flight = createFlight(
    type,
    vec(-12_345.678, 2500.25, 31_000.5),
    vec(80.12, -3.4, -101.7),
    fromHeading(quat(), 1.2, 0.3, -0.8),
    300,
  );
  flight.rate = vec(0.31, -0.2, 1.4);
  flight.load = 5.4;
  return newPlane(id, { side: 'axis', team: 2, type, pilot: 'player', name: 'Žofie' }, flight);
};

describe('bytes', () => {
  it('grow when needed, and clip what does not fit', () => {
    const w = new Writer(3);
    for (let i = 0; i < 50; i++) w.f32(i);
    w.u8(300);
    w.i16(-1e9);
    w.u16(NaN);
    const r = new Reader(w.done());
    expect(Array.from({ length: 50 }, () => r.f32())).toEqual(
      Array.from({ length: 50 }, (_, i) => i),
    );
    expect([r.u8(), r.i16(), r.u16(), r.left]).toEqual([255, -32768, 0, 0]);
    expect(() => r.u8()).toThrow(RangeError);
  });
});

describe('commands', () => {
  it('arrive as they were sent', () => {
    const command = {
      ...idleCommand(),
      aim: vec(0.6, 0, -0.8),
      pitch: -1,
      roll: 0.5,
      throttle: 0.25,
      firePrimary: true,
      dropBomb: true,
    };
    const [a, b] = readCommands(
      writeCommands([
        { tick: 1000, command },
        { tick: 1002, command: { ...command, aim: null, mode: 'direct' } },
      ]),
    );
    expect(a!.tick).toBe(1000);
    expect(a!.command).toMatchObject({ pitch: -1, firePrimary: true, dropBomb: true, gear: false });
    expect(a!.command.roll).toBeCloseTo(0.5, 3);
    expect(a!.command.aim!.x).toBeCloseTo(0.6, 5);
    expect(b!.command).toMatchObject({ aim: null, mode: 'direct' });
  });

  it('cannot leave their range, whatever is sent', () => {
    const wild = writeCommands([
      {
        tick: 5,
        command: { ...idleCommand(), pitch: 99, yaw: NaN, throttle: -4, aim: vec(NaN, 1, 0) },
      },
    ]);
    const c = readCommands(wild)[0]!.command;
    expect(c.pitch).toBe(1);
    expect(c.yaw).toBeGreaterThanOrEqual(-1);
    expect(c.throttle).toBe(0);
    expect(c.aim).toBeNull();
    expect(() => readCommands(wild.subarray(0, 9))).toThrow(RangeError);
    expect(() => readCommands(new Uint8Array([1, 200]))).toThrow(RangeError);
  });
});

describe('snapshots', () => {
  it.each(AIRCRAFT_IDS)('carry a %s in full to its pilot', (type) => {
    const p = plane(type);
    p.damage.fire = 0.25;
    p.flight.health.engines[0] = 0.5;
    p.rounds = p.rounds.map((_, i) => i * 10);
    p.flight.touch.clearance = Infinity;
    const s = readSnapshot(
      writeSnapshot({ tick: 99, slack: -4, own: 7 }, { ...NOTHING, self: packSelf(p) }),
    );
    expect(s).toMatchObject({ tick: 99, slack: -4, own: 7 });
    const { self } = s;
    expect(self).toMatchObject({ id: 7, type, rounds: p.rounds });
    expect(self!.damage.fire).toBe(0.25);
    expect(self!.flight.health.engines[0]).toBe(0.5);
    expect(self!.flight.touch.clearance).toBe(Infinity);
    expect(self!.flight.fuel).toBe(300);
    expect(self!.flight.position.x).toBeCloseTo(p.flight.position.x, 2);
    expect(Object.keys(self!.flight)).toEqual(Object.keys(p.flight));
  });

  it('carry what others can see, close to a centimetre', () => {
    const p = plane();
    p.command.firePrimary = true;
    p.flight.health.leftWing = 0;
    p.flight.airBrakes = 1;
    const s = readSnapshot(
      writeSnapshot(
        { tick: 1, slack: null, own: 0 },
        { ...NOTHING, planes: [packSeen(p)], intros: [packIntro(p)] },
      ),
    );
    expect(s.slack).toBeNull();
    expect(s.intros[0]).toMatchObject({
      id: 7,
      name: 'Žofie',
      team: 2,
      side: 'axis',
      player: true,
    });
    const seen = s.planes[0]!;
    expect(seen.position.x).toBeCloseTo(p.flight.position.x, 1);
    expect(seen.position.z).toBeCloseTo(p.flight.position.z, 1);
    expect(seen.velocity.z).toBeCloseTo(p.flight.velocity.z, 1);
    expect(seen.attitude.w).toBeCloseTo(p.flight.attitude.w, 3);
    expect(seen.airBrakes).toBe(1);
    expect(seen.load).toBeCloseTo(5.4, 2);
    expect(seen).toMatchObject({ firePrimary: true, status: 'flying' });
    expect(seen.whole).toEqual([false, true, true, true, true, true, true]);
    // Without rounds left the guns are silent.
    p.rounds = p.rounds.map(() => 0);
    const spent = writeSnapshot(
      { tick: 1, slack: 0, own: 0 },
      { ...NOTHING, planes: [packSeen(p)] },
    );
    expect(readSnapshot(spent).planes[0]!.firePrimary).toBe(false);
  });

  it('reach to the edge of the widest map', () => {
    const p = plane('su27');
    p.flight.position.x = 85_900;
    const s = readSnapshot(
      writeSnapshot({ tick: 1, slack: null, own: 0 }, { ...NOTHING, planes: [packSeen(p)] }),
    );
    expect(s.planes[0]!.position.x).toBeCloseTo(85_900, 1);
  });

  it.each([
    ['camel', 0, true],
    ['camel', 1, true],
    ['spitfire1a', 1, true],
    ['spitfire1a', 0, false],
  ] as const)('show a %s with the lever at %i on its wheels: %s', (type, gear, wheels) => {
    const p = plane(type);
    p.grounded = true;
    p.flight.gear = gear;
    const s = readSnapshot(
      writeSnapshot({ tick: 1, slack: null, own: 0 }, { ...NOTHING, planes: [packSeen(p)] }),
    );
    const shown = plane(type);
    dress(shown, s.planes[0]!);
    expect(shown.flight.touch.belly).toBe(!wheels);
    expect(shown.flight.touch.wheels.some((w) => w > 0)).toBe(wheels);
  });

  it('leave no warning behind when the server no longer speaks to the pilot', () => {
    const p = plane('f16a');
    const s = readSnapshot(
      writeSnapshot({ tick: 1, slack: null, own: 0 }, { ...NOTHING, planes: [packSeen(p)] }),
    );
    Object.assign(p.sensors!, { target: 3, lock: 1, painted: true, chased: true });
    dress(p, s.planes[0]!);
    expect(p.sensors).toMatchObject({ target: 0, lock: 0, painted: false, chased: false });
  });

  it('carry things with their tracks, bombs, and every kind of event', () => {
    const at = vec(1, 2, 3);
    const things = Object.keys(TARGETS).map((kind, i) =>
      placeThing(
        1001 + i,
        {
          kind: kind as keyof typeof TARGETS,
          side: 'axis',
          position: vec(100 * i, 50, 0),
          heading: 0.5,
          ...(i === 0 ? { track: [vec(0, 0, 0), vec(500, 0, 0)], speed: 5, start: 20 } : {}),
        },
        LEVEL_GROUND,
      ),
    );
    const events: BattleEvent[] = [
      { kind: 'shot', plane: 1001, weapon: 'browning303', at, velocity: vec(300, 20, -5) },
      { kind: 'hit', plane: 1, by: 2, weapon: 'browning303', module: 'engine', at },
      { kind: 'fire', plane: 1 },
      { kind: 'break', plane: 1, part: 'fin', at },
      { kind: 'lost', plane: 1, by: 2, at },
      { kind: 'bailout', plane: 1, at, velocity: at },
      { kind: 'strike', thing: 1001, by: 2, weapon: 'browning303', at },
      { kind: 'gunfire', thing: 1001, at },
      { kind: 'bomb', plane: 1, at, kt: 170 },
      { kind: 'blast', cause: 'flak', at, radius: 12, surface: 'water' },
      { kind: 'destroyed', thing: 1001, by: 1, at },
      { kind: 'away', thing: 1001 },
      { kind: 'left', plane: 3 },
      { kind: 'touchdown', plane: 1, at, sink: 1.5, belly: true },
      { kind: 'serviced', plane: 1, field: 'Hawkinge' },
      { kind: 'splash', at, water: true, weapon: 'browning303' },
      { kind: 'crash', plane: 1, at, water: false },
    ];
    const bomb = {
      id: 3,
      kind: 'gp500',
      by: 1,
      side: 'allies',
      at,
      velocity: vec(90, -40, 0),
      age: 1.5,
      delay: 3,
      landed: true,
    } as const;
    const s = readSnapshot(
      writeSnapshot(
        { tick: 1, slack: 0, own: 0 },
        {
          ...NOTHING,
          things: things.map(packThing),
          bombs: [packBomb(bomb as never)],
          missiles: [],
          events: events.map(packEvent),
        },
      ),
    );
    expect(s.things.map((t) => t.kind)).toEqual(Object.keys(TARGETS));
    expect(s.things[0]).toMatchObject({ covered: 20, speed: 5, status: 'whole' });
    expect(s.things[0]!.track).toEqual([vec(0, 0, 0), vec(500, 0, 0)]);
    expect(s.things[1]!.track).toBeNull();
    expect(s.bombs[0]).toMatchObject({ id: 3, landed: true, delay: 3, at });
    expect(s.events.map((e) => e.kind)).toEqual(events.map((e) => e.kind));
    s.events.forEach((e, i) => {
      const flat = (o: object): string =>
        JSON.stringify(o, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 10) : v));
      expect(flat(e)).toBe(flat(events[i]!));
    });
  });

  it('that are damaged end in an error, never in a hang', () => {
    const rng = createRng(5);
    const good = writeSnapshot(
      { tick: 1, slack: 0, own: 7 },
      { ...NOTHING, self: packSelf(plane()), planes: [packSeen(plane())] },
    );
    for (let i = 0; i < 400; i++) {
      const b = good.slice(0, 1 + Math.floor(rng.next() * good.length));
      for (let k = 0; k < 6; k++) b[1 + Math.floor(rng.next() * (b.length - 1))] = rng.nextU32();
      try {
        readSnapshot(b);
      } catch (e) {
        expect(e).toBeInstanceOf(RangeError);
      }
    }
  });
});

describe('messages', () => {
  it('are taken only when they make sense', () => {
    for (const text of ['', 'null', '[]', '{', '{"t":"fly"}', '{"t":"call","call":"x"}', '"hello"'])
      expect(readClientMessage(text)).toBeNull();
    expect(readClientMessage(`{"t":"quit","x":"${'a'.repeat(3000)}"}`)).toBeNull();
    expect(readClientMessage('{"t":"create","setup":{"planes":999},"open":"yes"}')).toEqual({
      t: 'create',
      open: false,
      setup: DEFAULT_MATCH,
    });
    expect(
      readClientMessage('{"t":"wish","wish":{"team":3,"type":"he111h3","start":"field","id":1}}'),
    ).toEqual({ t: 'wish', wish: { start: 'field' } });
  });

  it('names and codes are cleaned', () => {
    expect(readName('  Jiří   Š. ')).toBe('Jiří Š.');
    for (const bad of ['', 'a', 'x'.repeat(17), '<b>x</b>', '\u202eabc', 'a\nb\u0000', 5, null])
      expect(readName(bad)).toBeNull();
    expect(readCode(' abcde ')).toBe('ABCDE');
    expect(readCode('ABCDI')).toBeNull();
    expect(readCode('ABCD')).toBeNull();
  });
});
