import type { Match, MatchEnd, Seat } from '@df3d/match';

/** What everybody may know about a battle: the table, the stock and the time. */
export interface MatchView {
  /** Seconds since the beginning, and until the end. */
  time: number;
  left: number;
  stock: [team: number, left: number][];
  seats: SeatView[];
  end: MatchEnd | null;
}

export type SeatView = Omit<Seat, 'shots' | 'hits'>;

export function viewOf(m: Match): MatchView {
  return {
    time: Math.round(m.time * 10) / 10,
    left: Math.round(m.left * 10) / 10,
    stock: [...m.stock],
    seats: m.seats.map(({ shots: _, hits: __, ...s }) => ({
      ...s,
      back: Math.round(s.back * 10) / 10,
    })),
    end: m.end,
  };
}
