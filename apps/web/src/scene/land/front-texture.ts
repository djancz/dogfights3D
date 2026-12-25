import { toWorld, type MapSpec } from '@df3d/world';
import * as THREE from 'three';

/** The lookup describes the broad line. The shader adds firebays at metre scale. */
const STEP = 96;
const REACH = 2048;

export function frontTexture(spec: MapSpec, front: NonNullable<MapSpec['front']>) {
  const points = front.line.map(([lat, lon]) => toWorld(spec, lat, lon));
  let length = 0;
  const segments = points.slice(1).map((b, i) => {
    const a = points[i]!;
    const span = Math.hypot(b.x - a.x, b.z - a.z);
    const segment = { a, x: (b.x - a.x) / span, z: (b.z - a.z) / span, span, start: length };
    length += span;
    return segment;
  });
  const left = Math.min(...points.map((p) => p.x)) - REACH;
  const top = Math.min(...points.map((p) => p.z)) - REACH;
  const w = Math.ceil((Math.max(...points.map((p) => p.x)) + REACH - left) / STEP);
  const h = Math.ceil((Math.max(...points.map((p) => p.z)) + REACH - top) / STEP);
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    const z = top + (j + 0.5) * STEP;
    for (let i = 0; i < w; i++) {
      const x = left + (i + 0.5) * STEP;
      let nearest = Infinity;
      let across = 0;
      let along = 0;
      for (const s of segments) {
        const dx = x - s.a.x;
        const dz = z - s.a.z;
        const foot = Math.max(0, Math.min(s.span, dx * s.x + dz * s.z));
        const d2 = (dx - foot * s.x) ** 2 + (dz - foot * s.z) ** 2;
        if (d2 >= nearest) continue;
        nearest = d2;
        across = Math.sign(dx * s.z - dz * s.x) * Math.sqrt(d2);
        // Keep a signed station beyond the two ends so they can be feathered.
        along = s.start + foot;
        if (s === segments[0] && foot === 0) along = dx * s.x + dz * s.z;
        if (s === segments.at(-1) && foot === s.span) along = s.start + dx * s.x + dz * s.z;
      }
      // High and low bytes can be interpolated separately, then added back together.
      const d = Math.round((0.5 + 0.5 * THREE.MathUtils.clamp(across / REACH, -1, 1)) * 65535);
      const s = Math.round(
        THREE.MathUtils.clamp((along + REACH) / (length + 2 * REACH), 0, 1) * 65535,
      );
      data.set([d >> 8, d & 255, s >> 8, s & 255], (j * w + i) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return {
    uFront: { value: texture },
    uFrontRect: { value: new THREE.Vector4(left, top, 1 / (w * STEP), 1 / (h * STEP)) },
    uFrontScale: { value: new THREE.Vector4(REACH, length, front.torn, 0) },
  };
}
