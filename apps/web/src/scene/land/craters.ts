import { hash2 } from '@df3d/shared';
import * as THREE from 'three';

/** A tile of overlapping shell holes. It carries two slopes, exposed soil and standing water. */
export function craterTexture(): THREE.DataTexture {
  const side = 512;
  const metres = 256;
  const step = metres / side;
  const height = new Float32Array(side * side);
  const soil = new Float32Array(height.length);
  const pools = new Float32Array(height.length);
  const at = (i: number, j: number): number => (i & (side - 1)) + (j & (side - 1)) * side;

  for (let n = 0; n < 1800; n++) {
    const x = hash2(1918, n, 0) * side;
    const z = hash2(1918, n, 1) * side;
    const r = (1.25 + 6.3 * hash2(1918, n, 2) ** 3) / step;
    const stretch = 0.74 + 0.52 * hash2(1918, n, 3);
    const angle = hash2(1918, n, 4) * Math.PI * 2;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const chalk = hash2(1918, n, 5);
    const pool = r > 6 && hash2(1918, n, 6) > 0.73;
    const reach = r * 1.75;
    for (let j = Math.floor(z - reach); j <= z + reach; j++)
      for (let i = Math.floor(x - reach); i <= x + reach; i++) {
        const u = (i - x) / r;
        const v = (j - z) / r;
        const q = Math.hypot((u * c + v * s) / stretch, v * c - u * s);
        if (q >= 1.34) continue;
        const k = at(i, j);
        const bowl = 1 - THREE.MathUtils.smoothstep(q, pool ? 0.36 : 0.03, 0.86);
        const rim = 1 - THREE.MathUtils.smoothstep(Math.abs(q - 0.91), 0.03, 0.43);
        const blend = 1 - THREE.MathUtils.smoothstep(q, 0.79, 1.34);
        height[k] = height[k]! * (1 - blend) + (0.13 * rim - 0.28 * bowl) * r * step;
        soil[k] = soil[k]! * (1 - blend) + rim * chalk * 0.65 - bowl * 0.32;
        pools[k] = pool ? 1 - THREE.MathUtils.smoothstep(q, 0.31, 0.44) : pools[k]! * (1 - blend);
      }
  }
  const bytes = new Uint8Array(height.length * 4);
  const byte = (x: number): number => Math.round(255 * THREE.MathUtils.clamp(x, 0, 1));
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const k = at(i, j) * 4;
      bytes[k] = byte(0.5 + (height[at(i - 1, j)]! - height[at(i + 1, j)]!) / (4 * step));
      bytes[k + 1] = byte(0.5 + (height[at(i, j - 1)]! - height[at(i, j + 1)]!) / (4 * step));
      bytes[k + 2] = byte(0.5 + soil[k / 4]! * 0.55);
      bytes[k + 3] = byte(pools[k / 4]!);
    }
  const t = new THREE.DataTexture(bytes, side, side, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
