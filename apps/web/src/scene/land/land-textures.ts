import { COVER, type Land } from '@df3d/world';
import * as THREE from 'three';

/** What the ground shader reads: heights, slopes with distance to the sea, and land cover. */
export interface LandTextures {
  heights: THREE.DataTexture;
  /** xz of the normal, share of water close by, share of water in a wide neighbourhood. */
  shape: THREE.DataTexture;
  /** Crops, trees, town (in the tropics mangroves), bare (on a map with a front torn ground). */
  cover: THREE.DataTexture;
}

/** Mean over a square neighbourhood, in two passes. */
function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const pass = (a: Float32Array, along: number, across: number, n: number, m: number) => {
    const out = new Float32Array(a.length);
    for (let j = 0; j < m; j++) {
      let sum = 0;
      const at = (i: number): number => a[j * across + Math.min(n - 1, Math.max(0, i)) * along]!;
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < n; i++) {
        out[j * across + i * along] = sum / (2 * r + 1);
        sum += at(i + r + 1) - at(i - r);
      }
    }
    return out;
  };
  return pass(pass(src, 1, w, w, h), w, 1, h, w);
}

export function landTextures(land: Land): LandTextures {
  const { columns: w, rows: h, spacing } = land.spec;
  const n = w * h;
  const front = land.spec.front !== undefined;
  const tropical = land.spec.climate === 'tropical';
  const heights = new THREE.DataTexture(land.heights, w, h, THREE.RedFormat, THREE.FloatType);
  heights.needsUpdate = true;

  const water = new Float32Array(n);
  for (let k = 0; k < n; k++) water[k] = land.cover[k] === COVER.water ? 1 : 0;
  const near = blur(water, w, h, 1);
  const wide = blur(blur(water, w, h, 6), w, h, 5);
  const shape = new Uint8Array(n * 4);
  const cover = new Uint8Array(n * 4);
  const z = land.heights;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      const dx = (z[k + (i < w - 1 ? 1 : 0)]! - z[k - (i > 0 ? 1 : 0)]!) / (2 * spacing);
      const dz = (z[k + (j < h - 1 ? w : 0)]! - z[k - (j > 0 ? w : 0)]!) / (2 * spacing);
      const l = 1 / Math.hypot(dx, 1, dz);
      shape[k * 4] = Math.round((-dx * l * 0.5 + 0.5) * 255);
      shape[k * 4 + 1] = Math.round((-dz * l * 0.5 + 0.5) * 255);
      shape[k * 4 + 2] = Math.round(near[k]! * 255);
      shape[k * 4 + 3] = Math.round(wide[k]! * 255);
      const c = land.cover[k]!;
      cover[k * 4] = c === COVER.crops ? 255 : 0;
      cover[k * 4 + 1] = c === COVER.trees ? 255 : 0;
      cover[k * 4 + 2] = c === (tropical ? COVER.marsh : COVER.town) ? 255 : 0;
      cover[k * 4 + 3] = front
        ? c === COVER.waste
          ? 255
          : 0
        : c === COVER.bare
          ? 255
          : c === COVER.marsh && !tropical
            ? 90
            : 0;
    }
  const smooth = (data: Uint8Array): THREE.DataTexture => {
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  return { heights, shape: smooth(shape), cover: smooth(cover) };
}

/** Slopes of a choppy sea that repeats without a seam: many sines whose waves fit the tile. */
export function waveTexture(size = 256): THREE.DataTexture {
  const waves = Array.from({ length: 42 }, (_, i) => {
    const angle = i * 2.399 * 0.45 + 0.6;
    const n = 1 + Math.floor(i * 0.55);
    const kx = Math.round(Math.cos(angle) * n) || 1;
    const ky = Math.round(Math.sin(angle) * n);
    return { kx, ky, phase: i * 1.7, slope: 0.34 / Math.sqrt(i + 2) };
  });
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      let sx = 0;
      let sy = 0;
      for (const v of waves) {
        const c = Math.cos(((v.kx * i + v.ky * j) / size) * Math.PI * 2 + v.phase);
        const l = Math.hypot(v.kx, v.ky);
        // Sharper crests than a plain sine.
        const s = Math.sign(c) * Math.abs(c) ** 0.8 * v.slope;
        sx += (v.kx / l) * s;
        sy += (v.ky / l) * s;
      }
      const k = (j * size + i) * 4;
      data[k] = Math.max(0, Math.min(255, 128 + sx * 90));
      data[k + 1] = Math.max(0, Math.min(255, 128 + sy * 90));
      data[k + 3] = 255;
    }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
