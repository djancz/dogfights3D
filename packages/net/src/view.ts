import type { Story } from '@df3d/campaign';
import type { Match, MatchEnd, Seat } from '@df3d/match';

/** What everybody may know about a battle: the table, the stock and the time. */
export interface MatchView {
  /** Seconds since the beginning, and until the end. */
  time: number;
  left: number;
  stock: [team: number, left: number][];
  /** Nuclear bombs left to each team. */
  nukes: [team: number, left: number][];
  seats: SeatView[];
  /** Goals, radio and the way, in a battle that has them. */
  story: Story | null;
  end: MatchEnd | null;
}

export interface SeatView extends Omit<Seat, 'shots' | 'hits' | 'usual' | 'wanted' | 'special'> {
  /** The flight may end here without a loss. */
  mayLeave: boolean;
}

const tenth = (n: number): number => Math.round(n * 10) / 10;

/** A line on the radio is timed to the tenth, a place to the hundred metres. */
function storyOf(m: Match): Story | null {
  const { story } = m;
  if (!story) return null;
  const { way } = story;
  const near = (n: number): number => Math.round(n / 100) * 100;
  return {
    ...story,
    radio: story.radio.map((l) => ({ ...l, at: tenth(l.at) })),
    way: way && { ...way, x: near(way.x), y: near(way.y), z: near(way.z) },
  };
}

export function viewOf(m: Match): MatchView {
  return {
    time: tenth(m.time),
    left: tenth(m.left),
    stock: [...m.stock],
    nukes: [...m.nukes],
    seats: m.seats.map(
      ({ shots: _, hits: __, usual: ___, wanted: ____, special: _____, ...s }) => ({
        ...s,
        back: tenth(s.back),
        mayLeave: m.mayLeave(m.seat(s.id)!),
      }),
    ),
    story: storyOf(m),
    end: m.end,
  };
}
