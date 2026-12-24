import { clamp, fractal2, smoothstep } from '@df3d/shared';
import type { Ground } from './ground.ts';

/** Generated training ground: sea with a long coast, low hills and a few islands. */
export function createTrainingGround(seed: number): Ground {
  const height = (x: number, z: number): number => {
    const coast = fractal2(seed, x / 9000, z / 9000, 4) * 5200;
    const inland = smoothstep(-600, 5200, z + coast + 1500);
    const island = Math.max(0, fractal2(seed + 77, x / 3400, z / 3400, 3) - 0.32) * 620;
    const hills = (fractal2(seed + 11, x / 2600, z / 2600, 5) * 0.5 + 0.5) ** 2 * 260;
    const detail = fractal2(seed + 5, x / 420, z / 420, 3) * 7;
    const land = inland * (14 + hills + detail) + island * (1 - inland);
    return clamp(land - 3 * (1 - inland), 0, 2000);
  };
  return {
    height,
    isWater: (x, z) => height(x, z) <= 0.01,
    halfWidth: 30_000,
    halfDepth: 30_000,
  };
}
