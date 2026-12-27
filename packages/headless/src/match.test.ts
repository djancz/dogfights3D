import { vec } from '@df3d/shared';
import { DEFAULT_MATCH, Match, type MatchSetup, type Seat } from '@df3d/match';
import { idleCommand, type Plane } from '@df3d/sim';
import { fromField } from '@df3d/world';
import { expect, it } from 'vitest';
import { loadLand } from './land.ts';

const land = await loadLand('dover');
const QUIET = { ...DEFAULT_MATCH, guns: false };

const battle = (over: Partial<MatchSetup> = {}, seed = 3): Match =>
  new Match({ ...QUIET, ...over }, land, seed);

const run = (m: Match, seconds: number, each?: () => void): void => {
  for (const until = m.time + seconds; m.time < until;) {
    each?.();
    m.step();
  }
};

/** Ends the flight of a seat as if somebody had shot off a wing. */
const shootDown = (m: Match, s: Seat, by?: Seat): void => {
  const p = m.planeOf(s)!;
  if (by) p.damage.by[by.plane] = 50;
  p.damage.leftWing = 1e3;
  p.flight.health.leftWing = 0;
};

const team = (m: Match, n: number): Seat[] => m.seats.filter((s) => s.team === n);
const nearest = (m: Match, p: Plane): number =>
  Math.min(
    ...m.world.planes
      .filter((q) => q.team !== p.team && q.status === 'flying')
      .map((q) => {
        const [a, b] = [p.flight.position, q.flight.position];
        return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      }),
  );

it('repeats exactly, with players who come, go and choose', () => {
  const once = (): string => {
    const m = battle({ planes: 3 }, 11);
    const a = m.join('Ada', { team: 1 })!;
    m.begin();
    let b: Seat | null = null;
    run(m, 40, () => {
      const { tick } = m.world;
      if (tick === 600) b = m.join('Bo');
      if (tick === 1500) m.setAway(a, true);
      if (tick === 2400) m.setAway(a, false);
      if (tick === 2500) shootDown(m, a);
      if (tick === 4000) m.ask(a);
      if (tick === 4400) m.leave(b!);
      if (tick % 4 === 0)
        for (const s of [a, b])
          if (s) m.world.command(s.plane, { ...idleCommand(), aim: vec(0.6, 0.1, -0.8) });
    });
    return JSON.stringify([m.seats, m.world.planes.map((p) => p.flight), [...m.stock]]);
  };
  expect(once()).toBe(once());
});

it('a loss costs the team an aircraft, and the pilot is back after a pause', () => {
  const m = battle({ planes: 2, bots: 0 });
  m.begin();
  const [victim] = team(m, 2);
  const [winner] = team(m, 1);
  const first = victim!.plane;
  run(m, 1);
  shootDown(m, victim!, winner);
  run(m, 5);
  expect(m.stock.get(2)).toBe(QUIET.stock - 1);
  expect(victim).toMatchObject({ losses: 1, flying: false, plane: first });
  expect(winner!.victories).toBe(1);
  run(m, 5);
  expect(victim!.flying).toBe(true);
  expect(victim!.plane).not.toBe(first);
  expect(nearest(m, m.planeOf(victim!)!)).toBeGreaterThan(4000);
});

it('a team without aircraft has lost, and nobody flies more than are left', () => {
  const m = battle({ planes: 3, stock: 4, bots: 0 });
  m.begin();
  let most = 0;
  run(m, 60, () => {
    if (m.end) return;
    const left = m.stock.get(2)!;
    most = Math.max(most, team(m, 2).filter((s) => s.flying).length - left);
    const s = team(m, 2).find((o) => o.flying);
    if (s && m.world.tick % 600 === 0) shootDown(m, s);
  });
  expect(m.end).toEqual({ team: 1, why: 'stock' });
  expect(most).toBeLessThanOrEqual(0);
});

it('a player takes over the aircraft of a bot as it is, and gives it back', () => {
  const m = battle({ planes: 2 });
  m.begin();
  run(m, 6);
  const before = m.world.planes.length;
  const s = m.join('Ada', { team: 2 })!;
  const p = m.planeOf(s)!;
  expect(p).toMatchObject({ pilot: 'player', name: 'Ada', mind: null });
  expect(m.world.planes.length).toBe(before);
  // The next one goes where fewer players are.
  expect(m.join('Bo')!.team).toBe(1);
  expect(m.join('Cy', { team: 2 })).not.toBeNull();
  expect(m.join('Di', { team: 2 })).toBeNull();
  m.leave(s);
  expect(p.pilot).toBe('bot');
  run(m, 20);
  expect(p.status).toBe('flying');
  expect(m.players()).toBe(2);
});

it('the last aircraft of a team go to its players', () => {
  const m = battle({ planes: 2, stock: 4 });
  const s = m.join('Ada', { team: 1 })!;
  m.begin();
  m.stock.set(1, 2);
  run(m, 1);
  const other = team(m, 1).find((o) => o !== s)!;
  const last = other.plane;
  shootDown(m, s);
  run(m, 2);
  m.ask(s);
  run(m, 8);
  expect(s).toMatchObject({ flying: true, plane: last });
  expect(m.planeOf(s)!.pilot).toBe('player');
  expect(other.flying).toBe(false);
});

it('a player who was away gets the aircraft of his choice again', () => {
  const setup: MatchSetup = { ...DEFAULT_MATCH, year: 1942, planes: 2 };
  const match = new Match(setup, land, 3);
  const seat = match.join('Ada', { team: 1, type: 'sbd3' })!;
  match.begin();
  expect(match.planeOf(seat)!.type).toBe('sbd3');
  const next = (): string => {
    const old = seat.plane;
    match.world.retire(match.planeOf(seat)!);
    while (seat.plane === old && match.time < 120) {
      match.ask(seat);
      match.step();
    }
    return match.planeOf(seat)!.type;
  };
  match.setAway(seat, true);
  expect(next()).toBe(seat.usual);
  expect(seat.usual).not.toBe('sbd3');
  match.setAway(seat, false);
  expect(next()).toBe('sbd3');
});

it('a player waits until he asks, and may start from the airfield', () => {
  const m = battle({ planes: 1 });
  const s = m.join('Ada', { team: 1, start: 'field' })!;
  m.begin();
  const p = m.planeOf(s)!;
  expect(p.grounded).toBe(true);
  // Whoever leaves his aircraft on the strip hands it to a bot who takes off.
  m.setAway(s, true);
  run(m, 55);
  expect(p.status).toBe('flying');
  expect(p.flight.touch.clearance).toBeGreaterThan(40);
  m.setAway(s, false);
  shootDown(m, s);
  run(m, 15);
  expect(s.flying).toBe(false);
  m.ask(s);
  run(m, 0.2);
  expect(s.flying).toBe(true);
});

it('nobody is left on a meadow', () => {
  const m = battle({ planes: 1 });
  const s = m.join('Ada', { team: 1 })!;
  m.begin();
  const p = m.planeOf(s)!;
  const f = m.arena.home.allies!;
  const at = fromField(f, f.length, 900);
  Object.assign(p.flight.position, { x: at.x, y: land.height(at.x, at.z) + 2, z: at.z });
  p.grounded = true;
  m.leave(s);
  expect(p.status).toBe('gone');
  run(m, 1);
  expect(m.stock.get(1)).toBe(QUIET.stock);
});

it('far from everybody a flight can be ended without a loss', () => {
  const m = battle({ planes: 1 });
  const s = m.join('Ada', { team: 1 })!;
  m.begin();
  run(m, 1);
  expect(m.mayLeave(s)).toBe(false);
  m.goHome(s);
  expect(m.planeOf(s)!.status).toBe('flying');
  m.planeOf(s)!.flight.position.x -= 9000;
  m.goHome(s);
  run(m, 1);
  expect(s).toMatchObject({ flying: false, losses: 0 });
  expect(m.stock.get(1)).toBe(QUIET.stock);
});

it('everybody for himself: aircraft of one type are enemies too, and victories decide', () => {
  const m = battle({ mode: 'free', planes: 4, target: 3 });
  m.begin();
  const [a] = m.seats;
  const c = m.seats.find((s) => s !== a && s.type === a!.type);
  expect(c).toBeDefined();
  let seen = false;
  run(m, 60, () => {
    const mind = m.planeOf(a!)?.mind;
    seen ||= mind?.contacts.some((k) => k.id === c!.plane) ?? false;
  });
  expect(seen).toBe(true);
  for (let i = 0; i < 3 && !m.end; i++) {
    const v = m.seats.find((s) => s !== a && s.flying)!;
    shootDown(m, v, a!);
    run(m, 1);
  }
  expect(m.end).toEqual({ team: a!.team, why: 'target' });
});

it('without bots empty places stay empty', () => {
  const m = battle({ mode: 'free', planes: 2, bots: null });
  const a = m.join('Ada')!;
  m.begin();
  expect(m.world.planes.length).toBe(1);
  const b = m.join('Bo')!;
  expect(b.flying).toBe(false);
  m.ask(b);
  run(m, 0.2);
  expect(b.flying).toBe(true);
  expect(m.planeOf(a)!.team).not.toBe(m.planeOf(b)!.team);
  m.leave(b);
  run(m, 0.2);
  expect(b.flying).toBe(false);
});
