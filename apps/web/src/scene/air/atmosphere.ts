import { clamp } from '@df3d/shared';
import * as THREE from 'three';

/**
 * Scattering of sunlight in the air: Rayleigh for the molecules, Mie for the haze and
 * absorption by ozone, after Hillaire (2020). Lengths in kilometres. Two small tables are
 * worked out on the processor when the weather changes; the shaders do the rest.
 */
export const EARTH = 6360;
export const AIR_TOP = 80;
/** Sunlight outside of the atmosphere, in the units of the scene. */
export const SUNLIGHT = 12;

const RAYLEIGH = [5.802e-3, 13.558e-3, 33.1e-3] as const;
const OZONE = [0.65e-3, 1.881e-3, 0.085e-3] as const;
const MIE = 4.2e-3;
const MIE_LOSS = 1.11;
const H_RAYLEIGH = 8;
const H_MIE = 1.2;
/** Sun angles below the horizon still matter for the glow of dusk. */
const LOWEST = -0.25;

type Rgb = [number, number, number];

const ozoneAt = (h: number): number => Math.max(0, 1 - Math.abs(h - 25) / 15);

/** Distance from a height to the top of the air, or to the ground when it is in the way. */
function reach(h: number, mu: number): { t: number; ground: boolean } {
  const r = EARTH + h;
  const b = r * mu;
  const down = b * b - r * r + EARTH * EARTH;
  if (mu < 0 && down >= 0) return { t: -b - Math.sqrt(down), ground: true };
  const top = EARTH + AIR_TOP;
  return { t: -b + Math.sqrt(Math.max(0, b * b - r * r + top * top)), ground: false };
}

function opticalLoss(h: number, haze: number): Rgb {
  const r = Math.exp(-h / H_RAYLEIGH);
  const m = Math.exp(-h / H_MIE) * MIE * MIE_LOSS * haze;
  const o = ozoneAt(h);
  return [0, 1, 2].map((i) => RAYLEIGH[i]! * r + m + OZONE[i]! * o) as Rgb;
}

/** Share of sunlight left at a height for a sun whose zenith angle has this cosine. */
export function sunThrough(h: number, mu: number, haze: number): Rgb {
  const { t, ground } = reach(h, mu);
  if (ground) return [0, 0, 0];
  const steps = 48;
  const sum: Rgb = [0, 0, 0];
  const r = EARTH + h;
  let from = 0;
  for (let i = 0; i < steps; i++) {
    const to = t * ((i + 1) / steps) ** 2;
    const s = (from + to) / 2;
    const y = Math.sqrt(r * r + s * s + 2 * r * mu * s) - EARTH;
    const loss = opticalLoss(Math.max(y, 0), haze);
    for (const k of [0, 1, 2] as const) sum[k] += loss[k] * (to - from);
    from = to;
  }
  return sum.map((v) => Math.exp(-v)) as Rgb;
}

const table = (w: number, h: number, data: Float32Array): THREE.DataTexture => {
  const half = new Uint16Array(w * h * 4);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]!);
  const t = new THREE.DataTexture(half, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
};

const SUN_COLUMNS = 128;
const SUN_ROWS = 32;

/** Sunlight left over the cosine of its angle (columns) and the height (rows). */
export function sunTable(haze: number): THREE.DataTexture {
  const data = new Float32Array(SUN_COLUMNS * SUN_ROWS * 4);
  for (let j = 0; j < SUN_ROWS; j++)
    for (let i = 0; i < SUN_COLUMNS; i++) {
      const h = (j / (SUN_ROWS - 1)) ** 2 * AIR_TOP;
      const mu = LOWEST + (i / (SUN_COLUMNS - 1)) * (1 - LOWEST);
      data.set([...sunThrough(h, mu, haze), 1], (j * SUN_COLUMNS + i) * 4);
    }
  return table(SUN_COLUMNS, SUN_ROWS, data);
}

const GLOW_COLUMNS = 24;
const GLOW_ROWS = 12;

/** Light that has been scattered more than once, which fills the shadows of the sky. */
export function glowTable(haze: number): THREE.DataTexture {
  const data = new Float32Array(GLOW_COLUMNS * GLOW_ROWS * 4);
  const rings = 8;
  const around = 6;
  for (let j = 0; j < GLOW_ROWS; j++)
    for (let i = 0; i < GLOW_COLUMNS; i++) {
      const h = Math.max((j / (GLOW_ROWS - 1)) ** 2 * AIR_TOP * 0.6, 0.005);
      const sun = LOWEST + (i / (GLOW_COLUMNS - 1)) * (1 - LOWEST);
      const light: Rgb = [0, 0, 0];
      const again: Rgb = [0, 0, 0];
      for (let a = 0; a < rings; a++) {
        const mu = -1 + (2 * (a + 0.5)) / rings;
        const sin = Math.sqrt(1 - mu * mu);
        for (let b = 0; b < around; b++) {
          const phi = ((b + 0.5) / around) * Math.PI;
          // Cosine between this ray and the sun's azimuth plane decides the sun angle ahead.
          const { t, ground } = reach(h, mu);
          const through: Rgb = [1, 1, 1];
          const steps = 14;
          const r = EARTH + h;
          for (let k = 0; k < steps; k++) {
            const s = (t * (k + 0.5)) / steps;
            const ds = t / steps;
            const rs = Math.sqrt(r * r + s * s + 2 * r * mu * s);
            const y = clamp(rs - EARTH, 0, AIR_TOP);
            const sunHere = clamp(
              (r * sun +
                s * (mu * sun + sin * Math.sqrt(1 - Math.min(1, sun * sun)) * Math.cos(phi))) /
                rs,
              -1,
              1,
            );
            const lit = sunHere < LOWEST ? ([0, 0, 0] as Rgb) : sunThroughFast(y, sunHere, haze);
            const loss = opticalLoss(y, haze);
            const air = Math.exp(-y / H_RAYLEIGH);
            const dust = Math.exp(-y / H_MIE) * MIE * haze;
            for (const c of [0, 1, 2] as const) {
              const scatter = RAYLEIGH[c] * air + dust;
              const part = (1 - Math.exp(-loss[c] * ds)) / Math.max(loss[c], 1e-9);
              light[c] += (through[c] * scatter * lit[c] * part) / (4 * Math.PI);
              again[c] += through[c] * scatter * part;
              through[c] *= Math.exp(-loss[c] * ds);
            }
          }
          if (ground) {
            const at = Math.max(sun, 0);
            const lit = sunThroughFast(0, Math.max(sun, LOWEST), haze);
            for (const c of [0, 1, 2] as const)
              light[c] += (through[c] * lit[c] * at * 0.15) / Math.PI;
          }
        }
      }
      const n = rings * around;
      const out = [0, 1, 2].map((c) => {
        const first = light[c]! / n;
        const share = Math.min(again[c]! / n, 0.95);
        return first / (1 - share);
      });
      data.set([...out, 1], (j * GLOW_COLUMNS + i) * 4);
    }
  return table(GLOW_COLUMNS, GLOW_ROWS, data);
}

const quick = new Map<string, Rgb>();
/** Rounded and remembered, because the table above asks for the same angles again and again. */
function sunThroughFast(h: number, mu: number, haze: number): Rgb {
  const key = `${Math.round(Math.sqrt(h) * 12)},${Math.round(mu * 80)},${haze}`;
  let v = quick.get(key);
  if (!v) {
    if (quick.size > 20_000) quick.clear();
    quick.set(
      key,
      (v = sunThrough((Math.round(Math.sqrt(h) * 12) / 12) ** 2, Math.round(mu * 80) / 80, haze)),
    );
  }
  return v;
}

/** The same air in GLSL. */
export const AIR_GLSL = /* glsl */ `
const float EARTH = ${EARTH.toFixed(1)};
const float AIR_TOP = ${AIR_TOP.toFixed(1)};
const vec3 RAYLEIGH = vec3(${RAYLEIGH.join(', ')});
const vec3 OZONE = vec3(${OZONE.join(', ')});
uniform sampler2D uSunTable;
uniform sampler2D uGlowTable;
uniform vec3 uSunDir;
uniform float uHaze;
uniform float uEyeHeight; // km

vec2 airReach(float h, float mu) {
  float r = EARTH + h;
  float b = r * mu;
  float down = b * b - r * r + EARTH * EARTH;
  if (mu < 0.0 && down >= 0.0) return vec2(-b - sqrt(down), 1.0);
  float top = EARTH + AIR_TOP;
  return vec2(-b + sqrt(max(0.0, b * b - r * r + top * top)), 0.0);
}
vec3 sunAt(float h, float mu) {
  float u = (mu - ${LOWEST.toFixed(2)}) / ${(1 - LOWEST).toFixed(2)};
  vec2 uv = vec2(clamp(u, 0.0, 1.0), sqrt(clamp(h / AIR_TOP, 0.0, 1.0)));
  uv = uv * vec2(${(SUN_COLUMNS - 1) / SUN_COLUMNS}, ${(SUN_ROWS - 1) / SUN_ROWS}) + vec2(${0.5 / SUN_COLUMNS}, ${0.5 / SUN_ROWS});
  return texture2D(uSunTable, uv).rgb * step(0.0, u);
}
vec3 glowAt(float h, float mu) {
  vec2 uv = vec2(clamp((mu - ${LOWEST.toFixed(2)}) / ${(1 - LOWEST).toFixed(2)}, 0.0, 1.0), sqrt(clamp(h / (AIR_TOP * 0.6), 0.0, 1.0)));
  uv = uv * vec2(${(GLOW_COLUMNS - 1) / GLOW_COLUMNS}, ${(GLOW_ROWS - 1) / GLOW_ROWS}) + vec2(${0.5 / GLOW_COLUMNS}, ${0.5 / GLOW_ROWS});
  return texture2D(uGlowTable, uv).rgb;
}
/* Light scattered towards the eye between two distances (km); light in rgb, what is left in a. */
vec4 airAlong(vec3 dir, float to, int steps) {
  float r = EARTH + uEyeHeight;
  float mu = dir.y;
  float cosSun = dot(dir, uSunDir);
  float phaseR = 0.0596831 * (1.0 + cosSun * cosSun);
  const float g = 0.78;
  float phaseM = 0.1193662 * (1.0 - g * g) * (1.0 + cosSun * cosSun) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * cosSun, 1.5));
  vec3 light = vec3(0.0);
  vec3 through = vec3(1.0);
  float before = 0.0;
  for (int i = 0; i < 40; i++) {
    if (i >= steps) break;
    float k = float(i + 1) / float(steps);
    float next = to * k * k;
    float s = mix(before, next, 0.5);
    float ds = next - before;
    before = next;
    float rs = sqrt(r * r + s * s + 2.0 * r * mu * s);
    float h = max(rs - EARTH, 0.0);
    float sunMu = (r * uSunDir.y + s * cosSun) / rs;
    float air = exp(-h / ${H_RAYLEIGH.toFixed(1)});
    float dust = exp(-h / ${H_MIE.toFixed(1)}) * ${MIE} * uHaze;
    vec3 loss = RAYLEIGH * air + vec3(dust * ${MIE_LOSS}) + OZONE * max(0.0, 1.0 - abs(h - 25.0) / 15.0);
    vec3 keep = exp(-loss * ds);
    vec3 lit = sunAt(h, sunMu) * (RAYLEIGH * air * phaseR + dust * phaseM) + glowAt(h, sunMu) * (RAYLEIGH * air + dust);
    light += through * lit * (1.0 - keep) / max(loss, vec3(1e-7));
    through *= keep;
  }
  return vec4(light * ${SUNLIGHT.toFixed(1)}, dot(through, vec3(0.3333)));
}
`;
