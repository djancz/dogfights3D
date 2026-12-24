import { Worker } from 'node:worker_threads';
import { AIRCRAFT, type AircraftId, type Side } from '@df3d/aircraft';
import { createRng, distance, vec } from '@df3d/shared';
import { TICK_RATE, World, type BattleEvent, type Entry } from '@df3d/sim';
import { LEVEL_GROUND } from '@df3d/world';

/** Battles of bots without any picture, for balance and for finding faults. */
export interface Team {
  type: AircraftId;
  count: number;
  skill: number;
  /** Starts so much higher than the other team (m). */
  above?: number;
}

export interface DuelResult {
  winner: 'a' | 'b' | 'draw';
  seconds: number;
  lost: [number, number];
  shots: number;
  hits: number;
  /** Why aircraft were lost, by event. */
  causes: Record<string, number>;
  closest: number;
}

export const DUEL_GROUND = { ...LEVEL_GROUND, halfWidth: 30_000, halfDepth: 30_000 };

export function duel(a: Team, b: Team, seed: number, limit = 300): DuelResult {
  const rng = createRng(seed);
  // Which team starts on which side alternates, so nobody profits from the sun.
  const flip = seed % 2 === 0 ? 1 : -1;
  const entries: Entry[] = [];
  const altitude = rng.range(1500, 5000);
  for (const [team, side, index] of [
    [a, 'allies', 1],
    [b, 'axis', -1],
  ] as const satisfies readonly (readonly [Team, Side, number])[]) {
    const place = index * flip;
    const first = entries.length;
    for (let i = 0; i < team.count; i++)
      entries.push({
        side,
        type: team.type,
        pilot: 'bot',
        skill: team.skill,
        // Passing each other well apart: no side starts with the better position.
        position: vec(
          place * 900 + Math.ceil(i / 2) * (i % 2 ? 160 : -160),
          altitude + (team.above ?? 0) + rng.range(-60, 60),
          place * 1500 + i * 40 * place,
        ),
        heading: place > 0 ? 0 : Math.PI,
        speed: AIRCRAFT[team.type].role === 'bomber' ? 85 : 115,
        route: [
          vec(0, altitude, 0),
          vec(0, altitude, -place * 9000),
          vec(0, altitude, place * 9000),
        ],
        ...(i > 0 ? { leader: first } : {}),
      });
  }
  const world = new World({ seed: seed * 31 + 7, ground: DUEL_GROUND, entries });
  const causes: Record<string, number> = {};
  const count = (e: BattleEvent): void => {
    const key =
      e.kind === 'hit' ? `hit ${e.module}` : e.kind === 'break' ? `break ${e.part}` : e.kind;
    if (e.kind !== 'shot' && e.kind !== 'splash') causes[key] = (causes[key] ?? 0) + 1;
    if (e.kind === 'lost' && e.by === 0) causes['lost alone'] = (causes['lost alone'] ?? 0) + 1;
  };
  let closest = Infinity;
  while (world.time < limit && world.remaining('allies') > 0 && world.remaining('axis') > 0) {
    for (let i = 0; i < TICK_RATE / 4; i++) world.step();
    world.drainEvents().forEach(count);
    for (const p of world.planes)
      for (const q of world.planes)
        if (p.side < q.side && p.status === 'flying' && q.status === 'flying')
          closest = Math.min(closest, distance(p.flight.position, q.flight.position));
  }
  const left = { a: world.remaining('allies'), b: world.remaining('axis') };
  const lostA = a.count - left.a;
  const lostB = b.count - left.b;
  const shareA = lostA / a.count;
  const shareB = lostB / b.count;
  return {
    winner: shareA === shareB ? 'draw' : shareA < shareB ? 'a' : 'b',
    seconds: world.time,
    lost: [lostA, lostB],
    shots: world.planes.reduce((n, p) => n + p.shots, 0),
    hits: world.planes.reduce((n, p) => n + p.hits, 0),
    causes,
    closest,
  };
}

export interface Tally {
  a: number;
  b: number;
  draw: number;
  seconds: number;
  accuracy: number;
  causes: Record<string, number>;
}

export interface Task {
  a: Team;
  b: Team;
  seeds: number[];
  limit: number;
}

function sum(results: readonly DuelResult[]): Tally {
  const t: Tally = { a: 0, b: 0, draw: 0, seconds: 0, accuracy: 0, causes: {} };
  let shots = 0;
  let hits = 0;
  for (const r of results) {
    t[r.winner]++;
    t.seconds += r.seconds / results.length;
    shots += r.shots;
    hits += r.hits;
    for (const [k, n] of Object.entries(r.causes)) t.causes[k] = (t.causes[k] ?? 0) + n;
  }
  t.accuracy = shots > 0 ? hits / shots : 0;
  return t;
}

/** Flies many battles, shared between a few threads; the outcome does not depend on how many. */
export async function tally(
  a: Team,
  b: Team,
  battles: number,
  firstSeed = 1,
  limit = 300,
): Promise<Tally> {
  const seeds = Array.from({ length: battles }, (_, i) => firstSeed + i);
  const threads = Math.min(4, battles);
  const parts = await Promise.all(
    Array.from({ length: threads }, (_, k) => {
      const task: Task = { a, b, seeds: seeds.filter((_, i) => i % threads === k), limit };
      return new Promise<DuelResult[]>((resolve, reject) => {
        const worker = new Worker(new URL('./duel-worker.ts', import.meta.url), {
          workerData: task,
          execArgv: [],
        });
        worker.once('message', resolve);
        worker.once('error', reject);
      });
    }),
  );
  return sum(parts.flat());
}
