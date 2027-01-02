import { ERAS, fighterOf, type Side, type Year } from '@df3d/aircraft';
import { theatre } from '@df3d/campaign';
import { besideLeader, TEAM } from '@df3d/sim';
import type { Match, Mode, Seat } from '../match.ts';
import { inArena, quietest, towardsMiddle } from '../places.ts';

const SIDES: readonly Side[] = ['allies', 'axis'];
/** Metres from the middle where both teams begin. */
const APART = 3600;
/** Aircraft that follow one leader. */
const FLIGHT = 4;
/** Where somebody comes back: metres behind the middle, and to the side. */
const BEHIND = [6000, 8000, 10_000];
const ASIDE = [0, -3500, 3500, -7000, 7000];

/**
 * Between equal bots the British types win, because they turn tighter, and the Wildcat, because
 * it takes far more than a Zero. So the pilots of the axis are more experienced by this much;
 * measured with `pnpm match`. In 1989 it is the other way round.
 */
const EXPERIENCE: Readonly<Record<Year, number>> = {
  1918: 0.35,
  1940: 0.24,
  1942: 0.06,
  1944: 0.15,
  1952: -0.03,
  1961: 0,
  1989: -0.1,
  2020: 0.08,
};

export const mates = (m: Match, s: Seat): Seat[] => m.seats.filter((o) => o.team === s.team);
/** −1 = the allies' end of the arena, 1 = the other. */
export const end = (s: Pick<Seat, 'team'>): number => (s.team === TEAM.allies ? -1 : 1);

/** Every loss takes an aircraft from the stock of the team, and nobody flies more than are left. */
export const byStock: Pick<Mode, 'mayStart' | 'lost'> = {
  mayStart: (m, seat) =>
    mates(m, seat).filter((s) => s.flying).length < (m.stock.get(seat.team) ?? 0),

  lost: (m, seat) => void m.stock.set(seat.team, Math.max(0, (m.stock.get(seat.team) ?? 0) - 1)),
};

/** The allies against the axis. */
export const team: Mode = {
  ...byStock,
  pause: 8,

  seats: ({ planes, year }) =>
    SIDES.flatMap((side) =>
      Array.from({ length: planes }, (_, n) => ({
        team: TEAM[side],
        type: fighterOf(side, year, n),
      })),
    ),

  things: (ground, { guns }) => theatre(ground, { guns, convoy: true }),

  handicap: ({ year }, t) => (t === TEAM.axis ? 0.5 : -0.5) * EXPERIENCE[year],

  place(m, seat, first) {
    const { altitude, year } = m.setup;
    const { reach } = ERAS[year];
    if (first) {
      const n = mates(m, seat).indexOf(seat);
      const flight = Math.floor(n / FLIGHT);
      const at = inArena(
        m.arena,
        end(seat) * (APART + flight * 300) * reach,
        flight * 900 * reach,
        altitude,
      );
      const heading = towardsMiddle(m.arena, inArena(m.arena, end(seat) * APART * reach, 0, 0));
      return { position: besideLeader(at, heading, n % FLIGHT, false), heading };
    }
    const places = BEHIND.flatMap((b) =>
      ASIDE.map((a) => inArena(m.arena, end(seat) * b * reach, a * reach, altitude + 200 * reach)),
    );
    const position = quietest(places, m.world, seat.team, ERAS[m.setup.year].reach);
    return { position, heading: towardsMiddle(m.arena, position) };
  },

  route: (m) => [
    inArena(m.arena, 0, 3000 * ERAS[m.setup.year].reach, m.setup.altitude),
    inArena(m.arena, 0, -3000 * ERAS[m.setup.year].reach, m.setup.altitude),
  ],

  leader(m, seat) {
    const all = mates(m, seat);
    const n = all.indexOf(seat);
    return n % FLIGHT === 0 ? null : (all[n - (n % FLIGHT)] ?? null);
  },

  decide(m) {
    const allies = m.stock.get(TEAM.allies)!;
    const axis = m.stock.get(TEAM.axis)!;
    const spent = allies === 0 || axis === 0;
    if (!spent && m.left > 0) return null;
    const ahead = allies === axis ? 0 : allies > axis ? TEAM.allies : TEAM.axis;
    return { team: ahead, why: spent ? 'stock' : 'time' };
  },
};
