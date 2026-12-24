/** Ranks of the Royal Air Force keep their English names in every language. */
export interface Rank {
  name: string;
  /** Points needed. */
  from: number;
}

export const RANKS: readonly Rank[] = [
  { name: 'Pilot Officer', from: 0 },
  { name: 'Flying Officer', from: 2500 },
  { name: 'Flight Lieutenant', from: 6000 },
  { name: 'Squadron Leader', from: 11_000 },
];

export const rankOf = (points: number): Rank => RANKS.findLast((r) => points >= r.from)!;

export const rankAfter = (points: number): Rank | undefined => RANKS.find((r) => points < r.from);
