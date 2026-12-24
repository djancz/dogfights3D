import { expect, it } from 'vitest';
import { onAir } from './mission-view.ts';

it('lets one sentence finish before the next one is shown', () => {
  const line = (text: string, at: number) => ({ from: 'Control', text, at });
  const lines = [line('First.', 10), line('Second, a little longer.', 10), line('Third.', 60)];
  const said = (now: number): string | undefined => onAir(lines, now)?.text;
  expect([9, 10.1, 13.8, 14.2, 18.8, 19.5, 60.5, 80].map(said)).toEqual([
    undefined,
    'First.',
    'First.',
    'Second, a little longer.',
    'Second, a little longer.',
    undefined,
    'Third.',
    undefined,
  ]);
});
