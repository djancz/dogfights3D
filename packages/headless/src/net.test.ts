import { missionById } from '@df3d/campaign';
import { Match, DEFAULT_MATCH, readSetup, type MatchSetup } from '@df3d/match';
import { BattleHost, Mirror, viewOf, writeCommands } from '@df3d/net';
import { distance, vec } from '@df3d/shared';
import { idleCommand } from '@df3d/sim';
import { describe, expect, it } from 'vitest';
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
    const { match, seat, run } = begin();
    run(1);
    expect(match.planeOf(seat)!.pilot).toBe('player');
    run(4, false);
    expect(seat.away).toBe(true);
    expect(match.planeOf(seat)!.pilot).toBe('bot');
    run(0.5);
    expect(seat.away).toBe(false);
    expect(match.planeOf(seat)!.pilot).toBe('player');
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
