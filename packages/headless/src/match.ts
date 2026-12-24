import {
  DEFAULT_MATCH,
  hasSides,
  Match,
  readSetup,
  type MatchEnd,
  type MatchSetup,
} from '@df3d/match';
import { DOVER, skyOver, type Land } from '@df3d/world';
import { inThreads } from './threads.ts';

/** Battles with the rules of online play, flown by bots alone. */
export interface MatchTask {
  setup: MatchSetup;
  seeds: number[];
}

export interface MatchOutcome {
  seed: number;
  end: MatchEnd;
  seconds: number;
  /** Aircraft left, victories and losses by team. */
  stock: Record<number, number>;
  victories: Record<number, number>;
  losses: Record<number, number>;
  /** Types that won and lost, for the balance of battles without teams. */
  byType: Record<string, { victories: number; losses: number }>;
  accuracy: number;
  /** Goals with what has been counted for them, if there are any. */
  goals: { text: string; state: string; now: number }[];
}

/** Places of players in a mission together; nobody holds the stick, so bots do their duty. */
const CREW = ['Ada', 'Bo'];

export function playMatch(setup: MatchSetup, seed: number, land: Land): MatchOutcome {
  const { clouds, sun } = skyOver(DOVER, setup);
  const m = new Match(setup, land, seed, { sun, clear: (a, b) => clouds.clear(a, b) });
  if (setup.mode === 'mission') for (const name of CREW) m.setAway(m.join(name)!, true);
  m.begin();
  while (!m.end) {
    m.step();
    if (m.world.tick % 120 === 0) m.drainEvents();
  }
  const sum = (key: 'victories' | 'losses'): Record<number, number> => {
    const out: Record<number, number> = {};
    for (const s of m.seats) out[s.team] = (out[s.team] ?? 0) + s[key];
    return out;
  };
  const byType: MatchOutcome['byType'] = {};
  for (const s of m.seats) {
    const t = (byType[s.type] ??= { victories: 0, losses: 0 });
    t.victories += s.victories;
    t.losses += s.losses;
  }
  const all = (key: 'shots' | 'hits'): number => m.seats.reduce((n, s) => n + s[key], 0);
  return {
    seed,
    end: m.end,
    seconds: m.time,
    stock: Object.fromEntries(m.stock),
    victories: sum('victories'),
    losses: sum('losses'),
    byType,
    accuracy: all('hits') / Math.max(1, all('shots')),
    goals: m.story?.goals.map(({ text, state, now }) => ({ text, state, now })) ?? [],
  };
}

/** Reads `mode=free planes=6 battles=12`. */
export function matchTask(args: readonly string[]): MatchTask {
  const given = Object.fromEntries(
    args.map((a) => {
      const [key = '', value = ''] = a.split('=');
      const plain = { true: true, false: false, null: null }[value];
      return [key, plain !== undefined ? plain : /^\d+$/.test(value) ? Number(value) : value];
    }),
  );
  const { battles = 8, seed = 1, ...rest } = given as Record<string, unknown>;
  const setup = readSetup({ ...DEFAULT_MATCH, ...rest });
  for (const [k, v] of Object.entries(rest))
    if (setup[k as keyof MatchSetup] !== v) throw new Error(`not a choice: ${k}=${String(v)}`);
  return {
    setup,
    seeds: Array.from({ length: Number(battles) }, (_, i) => Number(seed) + i),
  };
}

export const flyMatches = ({ setup, seeds }: MatchTask): Promise<MatchOutcome[]> =>
  inThreads('./match-worker.ts', seeds, (part): MatchTask => ({ setup, seeds: part }));

export async function playMatches({ setup, seeds }: MatchTask): Promise<string> {
  const all = await flyMatches({ setup, seeds });
  const mean = (f: (o: MatchOutcome) => number): string =>
    (all.reduce((n, o) => n + f(o), 0) / all.length).toFixed(1);
  const lines = [
    `${[setup.mode, { assault: setup.scenario, mission: setup.mission }[setup.mode as string]].join(' ')} ` +
      `${setup.year}, ${setup.planes} aircraft, bots ${setup.bots}: ` +
      `mean ${mean((o) => o.seconds)} s, ${mean((o) => o.accuracy * 100)} % of the shots hit`,
  ];
  const why = new Map<string, number>();
  for (const { end } of all) why.set(end.why, (why.get(end.why) ?? 0) + 1);
  lines.push(`  ended by ${[...why].map(([k, n]) => `${k} ${n}`).join(', ')}`);
  all[0]?.goals.forEach((g, i) => {
    const each = all.map(({ goals }) => goals[i]!);
    lines.push(
      `  ${g.text}: done ${each.filter((o) => o.state === 'done').length}, ` +
        `counted ${each.map((o) => o.now).join(' ')}`,
    );
  });
  if (setup.mode === 'mission')
    lines.push(`  accomplished ${all.filter((o) => o.end.team !== 0).length} of ${all.length}`);
  if (hasSides(setup))
    for (const t of [1, 2])
      lines.push(
        `  ${t === 1 ? 'allies' : 'axis  '} won ${all.filter((o) => o.end.team === t).length}, ` +
          `victories ${mean((o) => o.victories[t] ?? 0)}, losses ${mean((o) => o.losses[t] ?? 0)}, ` +
          `left ${mean((o) => o.stock[t] ?? 0)}`,
      );
  for (const type of Object.keys(all[0]?.byType ?? {}))
    lines.push(
      `  ${type}: victories ${mean((o) => o.byType[type]?.victories ?? 0)}, ` +
        `losses ${mean((o) => o.byType[type]?.losses ?? 0)}`,
    );
  return lines.join('\n');
}
