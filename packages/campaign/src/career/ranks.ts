/** Ranks keep the names they had in their own language. */
export interface Rank {
  name: string;
  /** Points needed. */
  from: number;
}

/** The Royal Air Force of the Second World War. */
export const RANKS: readonly Rank[] = [
  { name: 'Pilot Officer', from: 0 },
  { name: 'Flying Officer', from: 2500 },
  { name: 'Flight Lieutenant', from: 6000 },
  { name: 'Squadron Leader', from: 11_000 },
];

/** Until the summer of 1919 the Royal Air Force used the ranks of the army. */
export const RAF_RANKS_18: readonly Rank[] = [
  { name: 'Second Lieutenant', from: 0 },
  { name: 'Lieutenant', from: 1800 },
  { name: 'Captain', from: 4200 },
  { name: 'Major', from: 7500 },
];

export const GERMAN_RANKS_18: readonly Rank[] = [
  { name: 'Leutnant', from: 0 },
  { name: 'Oberleutnant', from: 2600 },
  { name: 'Hauptmann', from: 6000 },
];

/** The Marine Corps of the United States. */
export const MARINE_RANKS: readonly Rank[] = [
  { name: 'Second Lieutenant', from: 0 },
  { name: 'First Lieutenant', from: 2400 },
  { name: 'Captain', from: 5400 },
  { name: 'Major', from: 9500 },
];

/** Officers of the Imperial Japanese Navy: ensign, sub-lieutenant and lieutenant. */
export const JAPANESE_RANKS: readonly Rank[] = [
  { name: 'Shoi', from: 0 },
  { name: 'Chui', from: 2400 },
  { name: 'Daii', from: 5400 },
];

export const rankOf = (points: number, ranks = RANKS): Rank =>
  ranks.findLast((r) => points >= r.from)!;

export const rankAfter = (points: number, ranks = RANKS): Rank | undefined =>
  ranks.find((r) => points < r.from);
