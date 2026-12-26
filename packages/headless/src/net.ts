import {
  addScaled,
  createRng,
  distance,
  dot,
  normalize,
  rotate,
  sub,
  vec,
  type Vec3,
} from '@df3d/shared';
import { DEFAULT_MATCH, Match, type MatchSetup } from '@df3d/match';
import { BattleHost, Mirror, SNAPSHOT_EVERY } from '@df3d/net';
import { idleCommand, leadPoint, TICK, TICK_RATE, type PilotCommand, type Plane } from '@df3d/sim';
import type { Land } from '@df3d/world';
import { inThreads } from './threads.ts';

/**
 * A server and its players in one process and in a time of their own. The lines between them are
 * slow, uneven, and stop now and then, as lines do; like a real connection they keep the order.
 */
export interface Line {
  /** There and back (s), what is added by chance to each way, and stops for each minute. */
  round: number;
  jitter: number;
  stops: number;
  /** Longest stop (s). */
  stop: number;
}

export interface NetTask {
  setup: MatchSetup;
  players: number;
  seconds: number;
  seed: number;
  line: Line;
}

/** Distances in metres: half of the values, 95 % and all of them are no greater. */
export interface Spread {
  half: number;
  most: number;
  all: number;
}

export interface NetReport {
  /** Between others where a player has them, and where the server has them at that step. */
  others: Spread;
  /** The same for the own aircraft. */
  own: Spread;
  /** How far aircraft are drawn from where they are expected. */
  drawn: Spread;
  /** Bytes a second for each player, down and up. */
  down: number;
  up: number;
  shots: number;
  hits: number;
  /** Mean lead of the players (s) and the share of commands that came too late. */
  lead: number;
  late: number;
}

type Mail = { due: number; bytes: Uint8Array }[];

const spread = (all: number[]): Spread => {
  all.sort((a, b) => a - b);
  const at = (k: number): number => all[Math.min(all.length - 1, Math.floor(all.length * k))] ?? 0;
  return { half: at(0.5), most: at(0.95), all: at(1) };
};

/** Flies at the nearest enemy it sees in the copy, and shoots with a steady hand. */
function pilot(m: Mirror): PilotCommand {
  const c = idleCommand();
  const p = m.plane(m.own);
  if (!p || !m.flying) return c;
  const nose = rotate(vec(), p.flight.attitude, vec(0, 0, -1));
  let best: Plane | null = null;
  let least = Infinity;
  for (const q of m.planes) {
    if (q.team === p.team || q.status !== 'flying') continue;
    const to = sub(vec(), q.flight.position, p.flight.position);
    const cost = Math.hypot(to.x, to.y, to.z) * (1.5 - dot(nose, normalize(to, to)));
    if (cost < least) {
      least = cost;
      best = q;
    }
  }
  c.aim = { ...nose, y: 0 };
  if (best) {
    const away = distance(best.flight.position, p.flight.position);
    const to = sub(vec(), leadPoint(p, best.flight) ?? best.flight.position, p.flight.position);
    c.aim = normalize(vec(), to);
    const fire = away < 420 && dot(nose, c.aim) > Math.cos(5 / away + 0.004);
    c.firePrimary = c.fireSecondary = fire;
    if (away < 140) addScaled(c.aim, c.aim, rotate(vec(), p.flight.attitude, vec(0.4, 1, 0)), 0.6);
  }
  if (p.sensors) {
    c.boost = true;
    c.launch = p.sensors.lock >= 1 && m.tick % 240 < 12;
    c.decoy = p.sensors.chased;
  }
  const height = p.flight.position.y - m.ground.height(p.flight.position.x, p.flight.position.z);
  if (height < 500) c.aim.y = Math.max(c.aim.y, 0.25);
  normalize(c.aim, c.aim);
  return c;
}

export function flyNet(task: NetTask, land: Land): NetReport {
  const { line, seconds, seed } = task;
  const rng = createRng(seed * 5 + 1);
  const match = new Match(task.setup, land, seed);
  const host = new BattleHost(match);
  const players = Array.from({ length: task.players }, (_, i) => {
    const seat = match.join(`P${i + 1}`)!;
    host.connect(i, seat);
    return {
      id: i,
      seat,
      mirror: new Mirror(land),
      up: [] as Mail,
      down: [] as Mail,
      stopped: 0,
      pending: rng.next() * TICK,
      frame: Math.floor(rng.next() * 2),
      /** Where the copy had everybody, by step. */
      seen: new Map<number, Map<number, { at: Vec3; drawn: Vec3 }>>(),
    };
  });
  match.begin();
  let bytesDown = 0;
  let bytesUp = 0;
  let late = 0;
  let leads = 0;
  let looks = 0;
  const errors = { others: [] as number[], own: [] as number[], drawn: [] as number[] };

  const post = (box: Mail, now: number, bytes: Uint8Array, stopped: number): void => {
    const due = Math.max(now, stopped) + line.round / 2 + rng.next() * line.jitter;
    box.push({ due: Math.max(due, box.at(-1)?.due ?? 0), bytes });
  };
  const collect = (box: Mail, now: number): Uint8Array[] => {
    const out: Uint8Array[] = [];
    while (box.length > 0 && box[0]!.due <= now) out.push(box.shift()!.bytes);
    return out;
  };

  for (let n = 0; n < seconds * TICK_RATE; n++) {
    const now = n * TICK;
    for (const p of players) {
      if (rng.next() < (line.stops / 60) * TICK) p.stopped = now + rng.next() * line.stop;
      for (const b of collect(p.up, now)) host.receive(p.id, b);
    }
    host.step();
    const { world } = match;
    if (world.tick % SNAPSHOT_EVERY === 0)
      for (const [id, b] of host.snapshots()) {
        bytesDown += b.length;
        post(players[id]!.down, now, b, players[id]!.stopped);
      }
    for (const p of players) {
      const { mirror } = p;
      for (const b of collect(p.down, now)) mirror.receive(b);
      // Pictures come sixty times a second, at another moment for everybody.
      if (n % 2 === p.frame && mirror.tick >= 0) {
        const command = pilot(mirror);
        if (!mirror.flying) match.ask(p.seat);
        p.pending += 2 * TICK * mirror.pace;
        for (; p.pending >= TICK; p.pending -= TICK) {
          mirror.step(command);
          mirror.look(1);
          const at = new Map(
            mirror
              .tracked()
              .map(({ plane, position }) => [
                plane.id,
                { at: { ...plane.flight.position }, drawn: { ...position } },
              ]),
          );
          p.seen.set(mirror.tick, at);
        }
        const out = mirror.takeCommands();
        if (out) {
          bytesUp += out.length;
          post(p.up, now, out, p.stopped);
        }
        mirror.drainEvents();
      }
      const then = p.seen.get(world.tick);
      p.seen.delete(world.tick);
      if (now < 3 || !then) {
        if (now >= 3) late++;
        continue;
      }
      leads += (mirror.tick - world.tick) * TICK;
      looks++;
      if (world.tick % 5 !== 0) continue;
      for (const q of world.planes) {
        const o = then.get(q.id);
        if (!o || q.status !== 'flying') continue;
        const off = distance(o.at, q.flight.position);
        (q.id === p.seat.plane ? errors.own : errors.others).push(off);
        errors.drawn.push(distance(o.drawn, q.flight.position));
      }
    }
  }
  const all = (key: 'shots' | 'hits'): number =>
    players.reduce((sum, { seat }) => sum + seat[key] + (match.planeOf(seat)?.[key] ?? 0), 0);
  return {
    others: spread(errors.others),
    own: spread(errors.own),
    drawn: spread(errors.drawn),
    down: bytesDown / seconds / players.length,
    up: bytesUp / seconds / players.length,
    shots: all('shots'),
    hits: all('hits'),
    lead: leads / Math.max(1, looks),
    late: late / (seconds * TICK_RATE * players.length),
  };
}

/** Eight players and eight bots, the largest battle the server offers. */
export const EIGHT: MatchSetup = { ...DEFAULT_MATCH, planes: 8, stock: 32 };

/** The same battle on lines of different quality, each in a thread of its own. */
export function compareLines(
  lines: readonly Partial<Line>[],
  seconds: number,
  players = 8,
  seed = 4,
  setup: MatchSetup = EIGHT,
): Promise<NetReport[]> {
  const tasks = lines.map((line): NetTask => ({
    setup,
    players,
    seconds,
    seed,
    line: { round: 0, jitter: 0, stops: 0, stop: 0, ...line },
  }));
  return Promise.all(
    tasks.map(async (task) => {
      const [report] = await inThreads<NetTask[], NetReport>('./net-worker.ts', [seed], () => [
        task,
      ]);
      return report!;
    }),
  );
}

const LINES: readonly (readonly [string, Partial<Line>])[] = [
  ['no delay', {}],
  ['50 ms', { round: 0.05, jitter: 0.01 }],
  ['100 ms with stops', { round: 0.1, jitter: 0.02, stops: 6, stop: 0.25 }],
  ['200 ms', { round: 0.2, jitter: 0.03 }],
];

export async function showLines(seconds: number): Promise<string> {
  const all = await compareLines(
    LINES.map(([, line]) => line),
    seconds,
  );
  const f = (s: Spread): string => [s.half, s.most, s.all].map((v) => v.toFixed(2)).join(' / ');
  return LINES.map(([name], i) => {
    const r = all[i]!;
    return (
      `${name}: ${((100 * r.hits) / Math.max(1, r.shots)).toFixed(1)} % of ${r.shots} shots hit, ` +
      `lead ${(r.lead * 1000).toFixed(0)} ms, ` +
      `${(r.down / 1000).toFixed(1)} kB/s down, ${(r.up / 1000).toFixed(1)} up\n` +
      `   off by (m; half, 95 %, all): others ${f(r.others)}, own ${f(r.own)}, drawn ${f(r.drawn)}`
    );
  }).join('\n');
}
