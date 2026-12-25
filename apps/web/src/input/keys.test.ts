import { expect, it } from 'vitest';
import { ACTION_NAMES, BINDINGS, keyLabel, type Action } from './keys.ts';

const actions = Object.keys(BINDINGS) as Action[];

it('gives every key one action', () => {
  const codes = actions.flatMap((a) => [...BINDINGS[a]]);
  expect(new Set(codes).size).toBe(codes.length);
  expect(actions.every((a) => ACTION_NAMES[a])).toBe(true);
});

it('does not care whether a keyboard has Y where another one has Z', () => {
  const swapped: Record<string, string> = { KeyY: 'KeyZ', KeyZ: 'KeyY' };
  for (const a of actions) {
    const keys: readonly string[] = BINDINGS[a];
    expect(keys.map((k) => swapped[k] ?? k).sort()).toEqual([...keys].sort());
  }
  expect(BINDINGS.decoy.map(keyLabel)).toEqual(['Z', 'Y']);
});
