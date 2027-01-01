import { normalize, vec } from '@df3d/shared';
import { describe, expect, it } from 'vitest';
import { AimFrame } from './aim-frame.ts';
import { AimHelp, type HelpLevel } from './aim-help.ts';
import { levelFor } from './assist.ts';
import { trial, type Trial } from './virtual-player.ts';

const STILL = { x: 0, y: 0 };
const at = (right: number, up = 0) =>
  normalize(vec(), vec(Math.sin(right), Math.sin(up), -Math.cos(right)));
const angle = (aim: AimFrame): number => Math.atan2(aim.direction().x, -aim.direction().z);

/** Angle of the aim after a target has crossed from 0.1 to 0.6 rad in two seconds. */
function crossed(level: HelpLevel, held: boolean, jumps = 0): number {
  const aim = new AimFrame();
  aim.turn(0.1, 0);
  const help = new AimHelp();
  for (let i = 0; i <= 120; i++) {
    const to = at(0.1 + (0.5 * i) / 120 + (i > 60 ? jumps : 0));
    help.update(aim, level, 2, to, held, STILL, 1 / 60);
  }
  return angle(aim);
}

describe('the help for the aim of a finger', () => {
  it('goes along with a target that flies away under it', () => {
    expect(crossed('off', true)).toBeCloseTo(0.1);
    expect(crossed('strong', false)).toBeCloseTo(0.6, 2);
    // Part of the way is left to the finger.
    expect(crossed('light', false)).toBeLessThan(0.55);
    expect(crossed('light', true)).toBeGreaterThan(crossed('light', false));
  });

  it('follows no jump, no other target and nothing far away', () => {
    expect(crossed('strong', false, 0.5)).toBeLessThan(0.4);
    const aim = new AimFrame();
    const help = new AimHelp();
    help.update(aim, 'strong', 2, at(0.05), false, STILL, 1 / 60);
    help.update(aim, 'strong', 3, at(0.1), false, STILL, 1 / 60);
    expect(angle(aim)).toBeCloseTo(0);
    for (let a = 0.5; a < 0.7; a += 0.01) help.update(aim, 'strong', 3, at(a), true, STILL, 1 / 60);
    expect(angle(aim)).toBeCloseTo(0);
  });

  it('pulls towards the target only while a finger holds the controls and does not leave', () => {
    const pulled = (held: boolean, x: number): number => {
      const aim = new AimFrame();
      const help = new AimHelp();
      for (let i = 0; i < 30; i++)
        help.update(aim, 'strong', 2, at(0.08), held, { x, y: 0 }, 1 / 60);
      return angle(aim);
    };
    expect(pulled(false, 0)).toBeCloseTo(0);
    expect(pulled(true, 0)).toBeGreaterThan(0.03);
    expect(pulled(true, 3)).toBeGreaterThan(0.03);
    expect(pulled(true, -3)).toBeCloseTo(0);
  });

  it('slows the finger down close to the point to shoot at', () => {
    const slow = (away: number): number =>
      new AimHelp().update(new AimFrame(), 'strong', 2, at(away), true, STILL, 1 / 60);
    expect(slow(0.5)).toBe(1);
    expect(slow(0)).toBeLessThan(0.5);
    expect(slow(0.06)).toBeGreaterThan(slow(0.03));
  });

  it('is no stronger than a mouse against other players', () => {
    expect(levelFor('strong', false)).toBe('strong');
    expect(levelFor('strong', true)).toBe('light');
    expect(levelFor('off', true)).toBe('off');
  });
});

describe.concurrent('a virtual thumb', () => {
  const won = (o: Pick<Trial, 'hand' | 'help'>): number =>
    Array.from({ length: 12 }, (_, i) =>
      trial({ ...o, own: 'spitfire1a', enemy: 'bf109e4', seed: i + 1, limit: 90 }),
    ).filter((r) => r.won !== null).length;
  const mouse = won({ hand: 'mouse', help: 'off' });

  it('hardly shoots down a fighter without help', () => {
    expect(mouse).toBeGreaterThan(5);
    expect(won({ hand: 'thumb', help: 'off' })).toBeLessThan(mouse / 2);
  });

  it('is the equal of a mouse with a little help, and better with more', () => {
    const light = won({ hand: 'thumb', help: 'light' });
    expect(Math.abs(light - mouse)).toBeLessThanOrEqual(3);
    expect(won({ hand: 'thumb', help: 'strong' })).toBeGreaterThan(mouse);
  });
});
