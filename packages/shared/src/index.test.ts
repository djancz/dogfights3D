import { describe, expect, it } from 'vitest';
import * as S from './index.ts';

describe('vectors', () => {
  it('heading 0 looks north, 90° east, positive pitch up', () => {
    const nose = S.vec(0, 0, -1);
    const north = S.rotate(S.vec(), S.fromHeading(S.quat(), 0), nose);
    const east = S.rotate(S.vec(), S.fromHeading(S.quat(), Math.PI / 2), nose);
    const up = S.rotate(S.vec(), S.fromHeading(S.quat(), 0, Math.PI / 4), nose);
    expect(north.z).toBeCloseTo(-1);
    expect(east.x).toBeCloseTo(1);
    expect(up.y).toBeCloseTo(Math.SQRT1_2);
  });

  it('positive bank lowers the right wing', () => {
    const wing = S.rotate(S.vec(), S.fromHeading(S.quat(), 1, 0, 0.5), S.vec(1, 0, 0));
    expect(wing.y).toBeLessThan(-0.4);
  });

  it('unrotate undoes rotate', () => {
    const q = S.fromHeading(S.quat(), 1.1, -0.4, 2.2);
    const v = S.vec(3, -2, 5);
    const back = S.unrotate(S.vec(), q, S.rotate(S.vec(), q, v));
    expect(back.x).toBeCloseTo(3);
    expect(back.y).toBeCloseTo(-2);
    expect(back.z).toBeCloseTo(5);
  });

  it('integrates body rates', () => {
    const q = S.quat();
    for (let i = 0; i < 120; i++) S.integrateRotation(q, S.vec(Math.PI / 2, 0, 0), 1 / 120);
    const nose = S.rotate(S.vec(), q, S.vec(0, 0, -1));
    expect(nose.y).toBeCloseTo(1);
  });
});

describe('noise', () => {
  it('is repeatable, bounded and depends on the seed', () => {
    let differs = false;
    for (let i = 0; i < 500; i++) {
      const v = S.fractal2(7, i * 0.37, i * -0.21);
      expect(Math.abs(v)).toBeLessThanOrEqual(1);
      expect(S.fractal2(7, i * 0.37, i * -0.21)).toBe(v);
      differs ||= S.fractal2(8, i * 0.37, i * -0.21) !== v;
    }
    expect(differs).toBe(true);
  });
});

describe('math', () => {
  it('looks values up between points and holds the ends', () => {
    const t = [
      [0, 10],
      [10, 20],
    ] as const;
    expect(S.lookup(t, -5)).toBe(10);
    expect(S.lookup(t, 5)).toBe(15);
    expect(S.lookup(t, 50)).toBe(20);
  });

  it('wraps angles', () => {
    expect(S.wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(S.wrapAngle(-3.5 * Math.PI)).toBeCloseTo(Math.PI / 2);
  });
});
