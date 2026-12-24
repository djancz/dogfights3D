import { describe, expect, it } from 'vitest';
import { sunThrough } from './atmosphere.ts';

describe('sunlight through the air', () => {
  it('is nearly white from above and red at the horizon', () => {
    const [r, g, b] = sunThrough(0, 1, 1);
    expect(r).toBeGreaterThan(0.85);
    expect(b).toBeGreaterThan(0.6);
    expect(g).toBeLessThan(r);
    const low = sunThrough(0, 0.03, 1);
    expect(low[0] / Math.max(low[2], 1e-6)).toBeGreaterThan(8);
  });

  it('gets brighter with height, dimmer with haze, and stops behind the Earth', () => {
    expect(sunThrough(6, 0.3, 1)[2]).toBeGreaterThan(sunThrough(0, 0.3, 1)[2]);
    expect(sunThrough(0, 0.3, 3)[1]).toBeLessThan(sunThrough(0, 0.3, 1)[1]);
    expect(sunThrough(0, -0.2, 1)).toEqual([0, 0, 0]);
  });
});
