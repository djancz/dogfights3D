import { AIRCRAFT, ERAS, FIGHTER_IDS, flewIn } from '@df3d/aircraft';
import { theatre } from '@df3d/campaign';
import type { Mode } from '../match.ts';
import { inArena, quietest, towardsMiddle } from '../places.ts';

/** Teams of one start here, clear of the two sides. */
export const FIRST_SOLO = 10;
/** Everybody enters on a ring around the middle (m). */
const RING = 3800;
const PLACES = 12;

/** Everybody for himself, as often as he likes; so many victories win. */
export const free: Mode = {
  pause: 6,

  seats({ planes, year }) {
    const types = FIGHTER_IDS.filter((id) => flewIn(AIRCRAFT[id], year));
    return Array.from({ length: planes }, (_, i) => ({
      team: FIRST_SOLO + i,
      type: types[i % types.length]!,
    }));
  },

  things: (ground) => theatre(ground, { guns: false, convoy: true }),

  place(m, seat, first) {
    const wide = RING * ERAS[m.setup.year].reach;
    const ring = (n: number, of: number): ReturnType<typeof inArena> => {
      const a = (n / of) * 2 * Math.PI;
      const height = m.setup.altitude + (n % 3) * 90;
      return inArena(m.arena, Math.cos(a) * wide, Math.sin(a) * wide, height);
    };
    const position = first
      ? ring(seat.id - 1, m.seats.length)
      : quietest(
          Array.from({ length: PLACES }, (_, n) => ring((n * 5 + seat.id) % PLACES, PLACES)),
          m.world,
          seat.team,
          ERAS[m.setup.year].reach,
        );
    return { position, heading: towardsMiddle(m.arena, position) };
  },

  route: (m) =>
    [0, 1, 2].map((n) => {
      const a = (n / 3) * 2 * Math.PI;
      const wide = 1500 * ERAS[m.setup.year].reach;
      return inArena(m.arena, Math.cos(a) * wide, Math.sin(a) * wide, m.setup.altitude);
    }),

  mayStart: () => true,

  decide(m) {
    const [first, second] = [...m.seats].sort(
      (a, b) => b.victories - a.victories || a.losses - b.losses,
    );
    const best = first!.victories;
    if (best < m.setup.target && m.left > 0) return null;
    const even = second?.victories === best && second.losses === first!.losses;
    return {
      team: even ? 0 : first!.team,
      why: best >= m.setup.target ? 'target' : 'time',
    };
  },
};
