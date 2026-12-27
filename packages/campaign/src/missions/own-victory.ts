import type { Goal, Test, Trigger } from '../mission/types.ts';

/** A victory the player has to win himself, and who comes when the others were faster. */
export interface OwnVictory {
  text: string;
  /** The group that enters for him alone. */
  late: string;
  /** Who announces it, and how. */
  from: string;
  call: string;
}

const OWN: Test = { kind: 'victories', count: 1 };
const TRIED: Test = { kind: 'hits', count: 1 };

/**
 * A victory nobody else can win for the player. When the others have dealt with everybody before
 * him, the late ones come, see `lateOnes`; when those are gone as well, it is enough to have hit one.
 */
export function ownVictory({ text, late }: OwnVictory, shows: readonly string[]): Goal {
  const noneLeft: Test = { kind: 'out', group: late };
  return {
    id: 'own',
    text,
    needed: true,
    done: { kind: 'any', of: [OWN, { kind: 'all', of: [noneLeft, TRIED] }] },
    lost: { kind: 'all', of: [noneLeft, { kind: 'not', test: TRIED }] },
    shows: [...shows, late],
  };
}

/** For what is said when nothing is left to do: all these goals are reached. */
export const allDone = (...goals: readonly string[]): Test => ({
  kind: 'all',
  of: goals.map((goal) => ({ kind: 'done', goal })),
});

export const lateOnes = ({ late, from, call }: OwnVictory, after: readonly string[]): Trigger => ({
  when: {
    kind: 'all',
    of: [...after.map((group): Test => ({ kind: 'out', group })), { kind: 'not', test: OWN }],
  },
  enter: [late],
  radio: { from, text: call },
});
