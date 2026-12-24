import { fromHeading, quat, rotate, vec } from '@df3d/shared';
import { describe, expect, it } from 'vitest';
import { AimFrame } from './aim-frame.ts';

describe('AimFrame', () => {
  it('turns right and up', () => {
    const f = new AimFrame();
    f.turn(0.3, 0);
    expect(f.direction().x).toBeGreaterThan(0.2);
    f.reset(quat());
    f.turn(0, 0.3);
    expect(f.direction().y).toBeGreaterThan(0.2);
  });

  it('passes the zenith without a jump and levels out afterwards', () => {
    const f = new AimFrame();
    let last = f.direction();
    for (let i = 0; i < 240; i++) {
      f.turn(0, 0.02);
      f.level(1 / 60);
      const now = f.direction();
      expect(Math.hypot(now.x - last.x, now.y - last.y, now.z - last.z)).toBeLessThan(0.05);
      last = now;
    }
    f.reset(fromHeading(quat(), 1, 0.2, 2));
    for (let i = 0; i < 600; i++) f.level(1 / 60);
    expect(rotate(vec(), f.attitude, vec(1, 0, 0)).y).toBeCloseTo(0, 2);
    expect(f.direction().y).toBeCloseTo(Math.sin(0.2), 2);
  });
});
