import { TARGETS } from '@df3d/aircraft';
import { missionById } from '@df3d/campaign';
import { Match, DEFAULT_MATCH, readSetup, type MatchSetup } from '@df3d/match';
import { BattleHost, Mirror, viewOf, writeCommands } from '@df3d/net';
import { distance, vec } from '@df3d/shared';
import { idleCommand, TICK } from '@df3d/sim';
import { describe, expect, it } from 'vitest';
import { onField } from '@df3d/world';
import { loadLand } from './land.ts';
import { compareLines, EIGHT, type NetReport } from './net.ts';

const land = await loadLand('dover');
const SLOW = { round: 0.15, jitter: 0.02, stops: 6, stop: 0.25 };
const [[near, far], [jets]] = await Promise.all([
  compareLines([{}, SLOW], 42),
  compareLines([SLOW], 25, 8, 4, { ...EIGHT, year: 1989, altitude: 4000 }),
]);

describe('eight players on a slow and uneven line', () => {
  it('see each other where they are when their shots count', () => {
    expect(far!.others.most).toBeLessThan(0.3);
    expect(far!.drawn.most).toBeLessThan(0.4);
  });
  it('fly their own aircraft without corrections', () => {
    expect(far!.own.most).toBeLessThan(0.02);
  });
  it('do so in jets as well, which are twice as fast', () => {
    expect(jets!.others.most).toBeLessThan(1);
    expect(jets!.own.most).toBeLessThan(0.02);
    expect(jets!.down).toBeLessThan(40_000);
  });
  it('need little of the line', () => {
    expect(far!.down).toBeLessThan(40_000);
    expect(far!.up).toBeLessThan(4000);
  });
  it('hit as well as on a perfect one', () => {
    const share = (r: NetReport): number => r.hits / Math.max(1, r.shots);
    expect(near!.hits).toBeGreaterThan(50);
    expect(share(far!)).toBeGreaterThan(share(near!) * 0.7);
  });
});

describe('a carrier in the copy of a player', async () => {
  const sea = await loadLand('stewart');

  it('is where the server has it, with the aircraft on its deck', () => {
    const setup = readSetup({ ...DEFAULT_MATCH, mode: 'carriers', planes: 4 });
    const match = new Match(setup, sea, 3);
    const seat = match.join('Ada', { team: 1, start: 'field' })!;
    const host = new BattleHost(match);
    host.connect(1, seat);
    match.begin();
    const mirror = new Mirror(sea);
    // A tenth of a second each way, and twenty seconds on the brakes before the take-off.
    const down: { due: number; bytes: Uint8Array }[] = [];
    const up: typeof down = [];
    let worst = 0;
    let off = 0;
    for (let i = 0; i < 50 * 120; i++) {
      while (up.length > 0 && up[0]!.due <= i) host.receive(1, up.shift()!.bytes);
      host.step();
      if (match.world.tick % 6 === 0) down.push({ due: i + 12, bytes: host.snapshots().get(1)! });
      while (down.length > 0 && down[0]!.due <= i) mirror.receive(down.shift()!.bytes);
      if (mirror.tick < 0) continue;
      const go = i > 20 * 120;
      const heading = match.world.things[0]!.heading;
      mirror.step({
        ...idleCommand(),
        throttle: go ? 1 : 0,
        gear: mirror.plane(mirror.own)?.grounded ?? true,
        aim: vec(Math.sin(heading), go ? 0.15 : 0, -Math.cos(heading)),
      });
      const out = mirror.takeCommands();
      if (out) up.push({ due: i + 12, bytes: out });
      if (i < 3 * 120) continue;
      if (mirror.flying) worst = Math.max(worst, mirror.correction);
      for (const kind of ['enterprise', 'shokaku']) {
        const a = match.world.things.find((t) => t.kind === kind)!;
        const b = mirror.things.find((t) => t.kind === kind)!;
        const ahead = (mirror.tick - match.world.tick) * TICK;
        const x = b.position.x - b.velocity.x * ahead - a.position.x;
        const z = b.position.z - b.velocity.z * ahead - a.position.z;
        off = Math.max(off, Math.hypot(x, z));
      }
      if (i !== 18 * 120) continue;
      // Standing on the deck in both worlds, on the same planks.
      const [here, there] = [match.world, mirror].map((w) => {
        const p = w.plane(seat.plane)!.flight.position;
        const f = w.ground.fields.find((o) => o.name === 'Enterprise')!;
        return onField(f, p.x, p.z);
      });
      expect(Math.abs(here!.along - there!.along)).toBeLessThan(0.3);
      expect(Math.abs(here!.across - there!.across)).toBeLessThan(0.1);
      expect(mirror.plane(mirror.own)!.grounded).toBe(true);
    }
    expect(off).toBeLessThan(0.05);
    // The fires of a ship that was hit burn for everybody.
    const ship = match.world.things.find((t) => t.kind === 'shokaku')!;
    ship.damage = TARGETS.shokaku.toughness * 0.55;
    host.step();
    while (match.world.tick % 6 !== 0) host.step();
    mirror.receive(host.snapshots().get(1)!);
    expect(mirror.things.find((t) => t.id === ship.id)!.damage).toBeCloseTo(ship.damage, 0);
    expect(worst).toBeLessThan(0.05);
    expect(match.planeOf(seat)!).toMatchObject({ status: 'flying', grounded: false, lost: false });
    expect(match.planeOf(seat)!.flight.position.y).toBeGreaterThan(40);
  });

  it('is there as well after either side has slept', () => {
    const match = new Match(readSetup({ ...DEFAULT_MATCH, mode: 'carriers', planes: 4 }), sea, 3);
    const host = new BattleHost(match);
    host.connect(1, match.join('Ada', { team: 1 })!);
    match.begin();
    const mirror = new Mirror(sea);
    const run = (seconds: number, here = true, there = true): void => {
      for (let i = 0; i < seconds * 120; i++) {
        if (there) host.step();
        if (there && match.world.tick % 6 === 0) mirror.receive(host.snapshots().get(1)!);
        if (here && mirror.tick >= 0) mirror.step(idleCommand());
      }
    };
    const off = (): number => {
      const ahead = (mirror.tick - match.world.tick) * TICK;
      return Math.max(
        ...['enterprise', 'shokaku'].map((kind) => {
          const a = match.world.things.find((t) => t.kind === kind)!;
          const b = mirror.things.find((t) => t.kind === kind)!;
          expect(b.speed).toBeGreaterThan(10);
          const x = b.position.x - b.velocity.x * ahead - a.position.x;
          return Math.hypot(x, b.position.z - b.velocity.z * ahead - a.position.z);
        }),
      );
    };
    run(3);
    expect(off()).toBeLessThan(0.05);
    // A page in the background draws nothing for a while.
    run(20, false);
    run(1);
    expect(off()).toBeLessThan(0.05);
    // The server stands still, and the copy runs on ahead of it.
    run(1.5, true, false);
    run(1);
    expect(off()).toBeLessThan(0.05);
  });
});

it('a short press is not lost when commands come late and together', () => {
  const match = new Match(readSetup({ ...DEFAULT_MATCH, planes: 2, year: 1989 }), land, 3);
  const seat = match.join('Ada', { team: 1 })!;
  const host = new BattleHost(match);
  host.connect(1, seat);
  match.begin();
  for (let i = 0; i < 60; i++) host.step();
  const { tick } = match.world;
  const own = match.planeOf(seat)!;
  const before = own.sensors!.chosen;
  // The button was down for a tenth of a second in the middle of them.
  const list = Array.from({ length: 16 }, (_, i) => ({
    tick: tick + 2 * i,
    command: { ...idleCommand(), cycle: i > 3 && i < 10 },
  }));
  for (let i = 0; i < 40; i++) host.step();
  host.receive(1, writeCommands(list));
  for (let i = 0; i < 6; i++) host.step();
  expect(own.sensors!.chosen).not.toBe(before);
});

describe('the host of a battle', () => {
  const begin = (setup: Partial<MatchSetup> = { planes: 2 }) => {
    const match = new Match(readSetup({ ...DEFAULT_MATCH, ...setup }), land, 3);
    const seat = match.join('Ada', { team: 1 })!;
    const host = new BattleHost(match);
    host.connect(1, seat);
    match.begin();
    const mirror = new Mirror(land);
    /** Both sides without any delay. */
    const run = (seconds: number, talk = true): void => {
      for (let i = 0; i < seconds * 120; i++) {
        host.step();
        if (match.world.tick % 6 === 0) mirror.receive(host.snapshots().get(1)!);
        if (mirror.tick < 0) continue;
        mirror.step({ ...idleCommand(), aim: vec(0.6, 0.1, -0.8) });
        const out = mirror.takeCommands();
        if (out && talk) host.receive(1, out);
      }
    };
    return { match, seat, host, mirror, run };
  };

  it('has everything that stands and sails in the copy, too', () => {
    const { match, mirror, run } = begin();
    run(5);
    expect(mirror.things.length).toBe(match.world.things.length);
    for (const t of match.world.things) {
      const o = mirror.things.find((k) => k.id === t.id)!;
      expect(o.kind).toBe(t.kind);
      expect(distance(o.position, t.position)).toBeLessThan(2);
    }
    expect(mirror.planes.length).toBe(4);
    expect(mirror.plane(mirror.own)!.name).toBe('Ada');
  });

  it('lets a bot fly for a player who has fallen silent, until he is back', () => {
    const { match, seat, mirror, run } = begin();
    run(1);
    expect(match.planeOf(seat)!.pilot).toBe('player');
    expect(mirror.taken).toBe(1);
    run(4, false);
    expect(seat.away).toBe(true);
    expect(match.planeOf(seat)!.pilot).toBe('bot');
    const { throttle } = match.planeOf(seat)!.flight;
    run(0.5);
    expect(seat.away).toBe(false);
    expect(match.planeOf(seat)!.pilot).toBe('player');
    // The page learns of it even if it has looked neither before nor meanwhile.
    expect(mirror.taken).toBe(2);
    expect(Math.abs(mirror.handed - throttle)).toBeLessThan(0.3);
  });

  it('is found again by a page that has slept, whatever has piled up meanwhile', () => {
    const { match, seat, host, mirror, run } = begin();
    run(2);
    const mail: Uint8Array[] = [];
    for (let i = 0; i < 25 * 120; i++) {
      host.step();
      if (match.world.tick % 6 === 0) mail.push(host.snapshots().get(1)!);
    }
    expect(seat.away).toBe(true);
    for (const b of mail) {
      mirror.receive(b);
      expect(mirror.tick - mirror.latest).toBeGreaterThanOrEqual(0);
      expect(mirror.tick - mirror.latest).toBeLessThanOrEqual(90);
    }
    run(1.5);
    expect(seat.away).toBe(false);
    expect(mirror.flying).toBe(true);
    expect(mirror.tick - mirror.latest).toBeLessThan(30);
    expect(mirror.correction).toBeLessThan(0.05);
  });

  it('is followed in step by a player who keeps silent', () => {
    const { mirror, run } = begin();
    run(2);
    run(12, false);
    expect(mirror.tick - mirror.latest).toBeLessThan(40);
    run(1);
    expect(mirror.flying).toBe(true);
    expect(mirror.correction).toBeLessThan(0.05);
  });

  it('brings what a mission adds later, and tells who flies with the players', () => {
    const { match, seat, mirror, run } = begin({
      mode: 'mission',
      mission: 'ramp',
      start: 'field',
    });
    run(1);
    const before = mirror.things.length;
    expect(viewOf(match).story).toMatchObject({ stage: 'opening', way: { name: 'Meeting point' } });
    const mate = match.world.planes[1]!;
    expect(mirror.plane(mate.id)).toMatchObject({ group: 'wing', pilot: 'bot' });
    // The leader is suddenly at the meeting point, and somebody takes over the second aircraft.
    Object.assign(match.planeOf(seat)!.flight.position, missionById('ramp')!.own.at);
    match.join('Bo');
    run(1);
    expect(mirror.things.length).toBe(match.world.things.length);
    expect(mirror.things.length).toBeGreaterThan(before + 5);
    expect(mirror.things.some((t) => t.group === 'ramp')).toBe(true);
    expect(mirror.plane(mate.id)).toMatchObject({ group: 'player', pilot: 'player', name: 'Bo' });
    const { story } = JSON.parse(JSON.stringify(viewOf(match))) as ReturnType<typeof viewOf>;
    expect(story).toMatchObject({ stage: 'action', outcome: null });
    expect(story!.goals[0]).toMatchObject({ text: 'Destroy the ramp', state: 'open' });
  });

  it('ignores commands from the far future and follows a clock that was set back', () => {
    const { match, seat, host, run } = begin();
    run(1);
    const { tick } = match.world;
    const throttle = (t: number, v: number): Uint8Array =>
      writeCommands([{ tick: t, command: { ...idleCommand(), throttle: v } }]);
    host.receive(1, throttle(4e9, 0.1));
    host.receive(1, throttle(tick + 90, 0.2));
    host.receive(1, throttle(tick + 2, 0.3));
    for (let i = 0; i < 100; i++) host.step();
    expect(match.planeOf(seat)!.command.throttle).toBeCloseTo(0.3, 3);
    expect(() => host.receive(1, new Uint8Array([9, 9, 9]))).toThrow(RangeError);
  });
});
