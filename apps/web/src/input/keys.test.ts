import { expect, it } from 'vitest';
import { ACTION_NAMES, BINDINGS, keyLabel, Keys, type Action } from './keys.ts';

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

it('leaves the other keys to the page beside a panel', () => {
  const page = new EventTarget();
  const keys = new Keys(page as Window);
  /** Whether the page still gets the key. */
  const press = (code: string): boolean =>
    page.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code }));
  expect(press('Enter')).toBe(true);
  keys.enabled = true;
  expect(press('Enter')).toBe(false);
  keys.only = ['restart'];
  expect([press('Tab'), press('Enter'), press('Space'), press('KeyR')]).toEqual([
    true,
    true,
    true,
    false,
  ]);
  expect(keys.takePressed()).toEqual(['finish', 'restart']);
});
