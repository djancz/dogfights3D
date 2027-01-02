import type { MapSpec } from '@df3d/world';
import { ARCTIC_GLSL } from './arctic-glsl.ts';
import { CONCRETE_GLSL, COVERAGE_GLSL } from './concrete-glsl.ts';
import { FRONT_GLSL } from './front-glsl.ts';
import { linesOf } from './lines.ts';
import { MODERN_GLSL, seasonGlsl } from './modern-glsl.ts';
import { TROPIC_GLSL } from './tropic-glsl.ts';

/** Most airfields a map may have. */
export const STRIPS = 4;

const NOISE_GLSL = /* glsl */ `
float hash1(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 hash2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash1(i), hash1(i + vec2(1, 0)), f.x), mix(hash1(i + vec2(0, 1)), hash1(i + vec2(1, 1)), f.x), f.y);
}
`;

const STRIP_GLSL = /* glsl */ `
/* Strips: middle and direction of each; half width, half length, and 1 for a runway of gravel. */
uniform vec4 uStrips[${STRIPS}];
uniform vec3 uStripSize[${STRIPS}];
/* A runway of rolled gravel, its first third laid with steel mats, and the earth beside it. */
vec3 runway(vec3 turf, vec2 q, vec2 size, float px) {
  float ragged = 5.0 * (vnoise(q / 13.0) - 0.5);
  float beside = abs(q.x) + ragged;
  vec3 earth = mix(vec3(0.21, 0.165, 0.10), vec3(0.29, 0.235, 0.155), vnoise(q / 21.0));
  turf = mix(turf, earth, 0.8 * (1.0 - smoothstep(24.0, 58.0, beside + 22.0 * vnoise(q / vec2(40.0, 90.0)))));
  vec3 gravel = mix(vec3(0.33, 0.30, 0.235), vec3(0.43, 0.395, 0.32), vnoise(q / vec2(5.0, 60.0)));
  gravel *= 0.9 + 0.2 * vnoise(q / 2.3);
  /* wheels have left darker lanes */
  gravel *= 1.0 - 0.16 * (1.0 - smoothstep(2.0, 11.0, abs(abs(q.x) - 4.0)));
  float seam = 1.0 - smoothstep(0.03, 0.03 + max(px, 0.05), abs(fract(q.y / 3.05 + 0.5 * step(0.5, fract(q.x / 0.76))) - 0.5) * 3.05);
  vec3 mats = vec3(0.20, 0.185, 0.16) * (0.85 + 0.3 * vnoise(q / 4.0)) * (1.0 - 0.3 * seam * (1.0 - smoothstep(0.2, 0.8, px)));
  gravel = mix(gravel, mats, step(size.y * 0.3, q.y + 2.0 * ragged * step(1.0, px)));
#ifdef CAST
  /* here it is concrete, cast in slabs */
  vec2 joint = abs(fract(q / 7.5) - 0.5) * 7.5;
  float gap = 1.0 - smoothstep(0.08, 0.08 + max(px, 0.05), 3.75 - max(joint.x, joint.y));
  gravel = vec3(0.40, 0.385, 0.35) * (0.88 + 0.24 * vnoise(q / vec2(9.0, 47.0)));
  gravel *= 1.0 - 0.35 * gap * (1.0 - smoothstep(0.4, 1.6, px));
  gravel *= 1.0 - 0.28 * (1.0 - smoothstep(2.0, 11.0, abs(abs(q.x) - 3.0))) * smoothstep(0.35, 0.85, abs(q.y) / size.y);
  ragged *= 0.12;
  beside = abs(q.x);
#endif
  float on = (1.0 - smoothstep(22.0, 23.5, beside)) * (1.0 - smoothstep(-6.0, 0.0, abs(q.y) - size.y + ragged));
  return mix(turf, gravel, on);
}
vec3 airfield(vec2 p, vec3 c, float px, inout float smooth_) {
  for (int i = 0; i < ${STRIPS}; i++) {
    vec4 s = uStrips[i];
    vec2 d = p - s.xy;
    if (dot(d, d) > 1.0e6) continue;
    /* metres to the right of the middle, and along the strip */
    vec2 q = vec2(d.x * s.w + d.y * s.z, d.x * s.z - d.y * s.w);
    vec2 size = uStripSize[i].xy;
    vec2 out_ = abs(q) - size;
    float ragged = 14.0 * (vnoise(p / 31.0) - 0.5);
    float green = 1.0 - smoothstep(38.0, 62.0, max(out_.x, out_.y) + ragged);
    if (green <= 0.0) continue;
#ifdef FRONT
    vec3 turf = mix(vec3(0.106, 0.162, 0.051), vec3(0.157, 0.209, 0.072), vnoise(p / 57.0));
    turf *= 0.88 + 0.24 * vnoise(p / 11.0);
    green = 1.0 - smoothstep(-12.0, 65.0, max(out_.x, out_.y) + ragged * 2.5);
#else
    float mown = 1.0 - smoothstep(-0.5, 1.5, max(out_.x, out_.y));
    vec3 turf = mix(vec3(0.105, 0.155, 0.045), vec3(0.155, 0.185, 0.07), vnoise(p / 57.0));
    turf *= 0.9 + 0.2 * vnoise(p / 6.0);
    float lane = step(0.5, fract(q.x / 24.0));
    turf *= 1.0 + mown * mix(-0.055, 0.055, lane) * (1.0 - smoothstep(4.0, 14.0, px));
    /* earth shows where most aircraft touch down and turn */
    float worn = smoothstep(0.42, 0.85, vnoise(vec2(q.x / 9.0, q.y / 75.0)) * (1.0 - 0.75 * abs(q.x) / size.x))
      * smoothstep(0.1, 0.9, abs(q.y) / size.y) * mown;
    turf = mix(turf, vec3(0.24, 0.19, 0.11), 0.75 * worn);
#ifdef CHALK
    /* chalk: corners, marks along the edges, and a ring in the middle */
    vec2 a = abs(q);
    float soft = max(0.25, px);
    float edge = 1.0 - smoothstep(1.0, 1.0 + soft, abs(a.x - size.x));
    float dash = 1.0 - smoothstep(5.0, 5.0 + soft, abs(mod(q.y + 50.0, 100.0) - 50.0));
    float end = 1.0 - smoothstep(1.0, 1.0 + soft, abs(a.y - size.y));
    float corner = max(edge * step(size.y - 26.0, a.y), end * step(size.x - 26.0, a.x));
    corner *= step(a.x, size.x + 1.5) * step(a.y, size.y + 1.5);
    float ring = 1.0 - smoothstep(0.7, 0.7 + soft, abs(length(q) - 15.0));
    float chalk = max(max(edge * dash * step(a.y, size.y), corner), ring) * min(1.0, 2.6 / max(px, 0.1));
    turf = mix(turf, vec3(0.62), 0.85 * chalk);
#endif
#endif
#ifdef ARCTIC
    /* no grass: the ploughs have scraped the gravel bare */
    turf = mix(c, vec3(0.150, 0.136, 0.115) * (0.85 + 0.3 * vnoise(p / 9.0)), 0.72);
#endif
    if (uStripSize[i].z > 0.5) turf = runway(turf, q, size, px);
    c = mix(c, turf, green);
    smooth_ = max(smooth_, green);
  }
  return c;
}
struct Ground {
  vec3 albedo;
  vec2 bump;
#ifdef FRONT
  float pool;
#endif
};
`;

/** Fields with hedges, woods, towns, chalk cliffs and beaches. */
const TEMPERATE_GLSL = /* glsl */ `
#ifdef PADDIES
/* A shallow sea full of the silt of its rivers. */
const vec3 SEA_DEEP = vec3(0.013, 0.036, 0.038);
const vec3 SEA_SHALLOW = vec3(0.105, 0.125, 0.085);
const vec3 RIVER = vec3(0.034, 0.058, 0.047);
const float RIVERS = 1.0;
#else
const vec3 SEA_DEEP = vec3(0.0045, 0.022, 0.034);
const vec3 SEA_SHALLOW = vec3(0.055, 0.13, 0.125);
const vec3 RIVER = SEA_SHALLOW;
const float RIVERS = 0.0;
#endif
/* Irregular fields: distance to the nearest border (m) and a number of the field. */
vec4 fields(vec2 p, float size) {
  vec2 q = p / size;
  q += 0.22 * vec2(vnoise(q * 0.7), vnoise(q * 0.7 + 19.0));
  vec2 i = floor(q);
  vec2 f = fract(q);
  float d1 = 9.0;
  vec2 near = vec2(0.0);
  vec2 cell = vec2(0.0);
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 r = g + 0.18 + 0.64 * hash2(i + g) - f;
      /* squarish cells: fields were laid out along roads and streams */
      float d = max(abs(r.x), abs(r.y)) * 0.7 + 0.3 * length(r);
      if (d < d1) { d1 = d; near = r; cell = i + g; }
    }
  float edge = 9.0;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 r = g + 0.18 + 0.64 * hash2(i + g) - f;
      float d = max(abs(r.x), abs(r.y)) * 0.7 + 0.3 * length(r);
      if (dot(r - near, r - near) > 0.0001) edge = min(edge, d - d1);
    }
  return vec4(edge * size * 0.6, hash1(cell + 7.3), cell);
}
vec3 crop(float n) {
#ifdef PADDIES
  /* Rice in every state from green to gold, a little maize, and a few fields that lie bare. */
  if (n < 0.30) return vec3(0.150, 0.190, 0.045);
  if (n < 0.55) return vec3(0.215, 0.215, 0.060);
  if (n < 0.76) return vec3(0.105, 0.165, 0.038);
  if (n < 0.90) return vec3(0.290, 0.245, 0.085);
  if (n < 0.96) return vec3(0.085, 0.120, 0.035);
  return vec3(0.215, 0.165, 0.110);
#endif
#ifdef SPRING
  vec3 spring;
  if (n < 0.20) spring = vec3(0.109, 0.172, 0.048);
  else if (n < 0.39) spring = vec3(0.145, 0.211, 0.059);
  else if (n < 0.53) spring = vec3(0.084, 0.142, 0.042);
  else if (n < 0.75) spring = vec3(0.208, 0.154, 0.103);
  else if (n < 0.91) spring = vec3(0.165, 0.115, 0.078);
  else spring = vec3(0.169, 0.211, 0.083);
#endif
  vec3 ripe;
  if (n < 0.24) ripe = vec3(0.44, 0.31, 0.10);
  else if (n < 0.42) ripe = vec3(0.36, 0.29, 0.12);
  else if (n < 0.60) ripe = vec3(0.13, 0.20, 0.045);
  else if (n < 0.74) ripe = vec3(0.075, 0.15, 0.035);
  else if (n < 0.87) ripe = vec3(0.25, 0.18, 0.105);
  else ripe = vec3(0.30, 0.31, 0.11);
#ifdef SPRING
  return mix(ripe, spring, SPRING);
#else
  return ripe;
#endif
}
Ground groundAt(vec2 p, vec3 n, float height, vec4 cover, float coast, float px) {
  Ground g;
  g.bump = vec2(0.0);
  float slope = 1.0 - n.y;
  float broad = vnoise(p / 900.0) * 0.6 + vnoise(p / 310.0) * 0.4;
  float middle = vnoise(p / 47.0);
  float fine = px < 6.0 ? vnoise(p / 3.1) : 0.5;

  /* pasture and arable land in fields */
#ifdef PADDIES
  vec4 f = fields(p, mix(120.0, 62.0, step(0.5, cover.r)));
  float seen = 1.0 - smoothstep(12.0, 45.0, px);
#else
  vec4 f = fields(p, mix(150.0, 250.0, step(0.5, cover.r)));
  float seen = 1.0 - smoothstep(35.0, 130.0, px);
#endif
  float arable = clamp(cover.r * 1.6 - 0.3 + (f.y - 0.5) * 0.9, 0.0, 1.0);
  vec3 grass = mix(vec3(0.095, 0.155, 0.035), vec3(0.17, 0.205, 0.06), broad * 0.7 + f.y * 0.3 * seen);
  vec3 meanField = vec3(0.27, 0.235, 0.09);
#ifdef PADDIES
  meanField = vec3(0.172, 0.190, 0.056) * (0.86 + 0.28 * broad);
#endif
#ifdef SPRING
  meanField = mix(meanField, vec3(0.145, 0.167, 0.062), SPRING);
#endif
  vec3 field = mix(meanField, crop(fract(f.y * 7.0)), seen);
  vec3 c = mix(grass, field, smoothstep(0.35, 0.65, arable));
  c *= 0.86 + 0.2 * middle + 0.12 * fine;
  /* tramlines and furrows run along each field */
  float a = f.y * 9.0;
  float across = dot(p, vec2(cos(a), sin(a)));
  float rows = 0.5 + 0.5 * sin(across * 0.62);
  c *= 1.0 - 0.16 * arable * rows * (1.0 - smoothstep(1.5, 5.0, px));
  /* hedges, with trees standing in them */
  float wide = 3.2 + 4.0 * vnoise(p / 23.0);
  float hedge = (1.0 - smoothstep(wide, wide + max(1.5, px), f.x)) * (1.0 - smoothstep(9.0, 40.0, px));
  hedge *= step(0.3, vnoise(p / 140.0 + 3.0));
  vec3 leaf = vec3(0.03, 0.058, 0.014) * (0.7 + 0.6 * vnoise(p / 6.0));
#ifdef PADDIES
  /* low banks of trodden earth, with a path on the broader ones */
  hedge = (1.0 - smoothstep(1.1, 1.1 + max(0.6, px), f.x)) * (1.0 - smoothstep(3.0, 14.0, px));
  c = mix(c, vec3(0.235, 0.205, 0.120), hedge * 0.75);
  hedge = 0.0;
#else
  c = mix(c, leaf, hedge * 0.9);
#endif

  /* woods: crowns of different size and colour */
  float crowns = vnoise(p / 11.0) * 0.6 + vnoise(p / 5.0) * 0.4;
  float woodEdge = cover.g + (crowns - 0.5) * 0.5 * (1.0 - smoothstep(10.0, 60.0, px));
  float wood = smoothstep(0.42, 0.58, woodEdge);
  vec3 woods = mix(vec3(0.024, 0.045, 0.012), vec3(0.062, 0.092, 0.022), crowns * 0.7 + broad * 0.3);
#ifdef SPRING
  woods = mix(woods, mix(vec3(0.044, 0.075, 0.023), vec3(0.090, 0.126, 0.035), crowns), SPRING);
#endif
  c = mix(c, woods, wood);

  /* towns: roofs along streets, gardens between them */
  float town = smoothstep(0.3, 0.6, cover.b);
  if (town > 0.01) {
    float turn = floor(vnoise(p / 700.0) * 6.0) * 0.5;
    vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p;
    vec2 block = vec2(74.0, 46.0);
    vec2 b = abs(fract(q / block) - 0.5) * block;
    float street = 1.0 - smoothstep(2.4, 2.4 + max(0.8, px), min(block.x * 0.5 - b.x, block.y * 0.5 - b.y));
    vec2 lot = vec2(9.5, 15.0);
    vec2 id = floor(q / lot);
    vec2 in_ = abs(fract(q / lot) - 0.5);
    float roof = step(in_.x, 0.4) * step(in_.y, 0.3) * step(0.25, hash1(id));
    vec3 tile = mix(vec3(0.24, 0.095, 0.055), vec3(0.15, 0.145, 0.15), step(0.62, hash1(id + 5.0)));
#ifdef PADDIES
    /* thatch and grey tiles */
    tile = mix(vec3(0.25, 0.205, 0.125), vec3(0.115, 0.115, 0.12), step(0.55, hash1(id + 5.0)));
#endif
    tile *= 0.75 + 0.5 * hash1(id + 11.0);
    vec3 built = mix(vec3(0.09, 0.12, 0.045), tile, roof);
    built = mix(built, vec3(0.135, 0.13, 0.12), street);
    vec3 mean = vec3(0.15, 0.115, 0.085);
#ifdef PADDIES
    mean = vec3(0.135, 0.130, 0.085);
#endif
    c = mix(c, mix(built, mean, smoothstep(4.0, 16.0, px)), town);
  }

  /* shingle, sand and marsh */
  float bare = cover.a;
#ifdef FRONT
  /* here the channel holds the torn ground, which battlefield() paints */
  bare = 0.0;
#endif
  c = mix(c, vec3(0.36, 0.31, 0.22) * (0.85 + 0.3 * middle), smoothstep(0.3, 0.7, bare));
  float beach = smoothstep(0.42, 0.5, coast) * (1.0 - smoothstep(2.5, 7.0, height));
#ifdef PADDIES
  /* mud that the tide lays bare */
  c = mix(c, vec3(0.215, 0.185, 0.135) * (0.8 + 0.3 * middle), beach);
#else
  c = mix(c, vec3(0.42, 0.37, 0.27) * (0.85 + 0.25 * fine), beach);
#endif

  /* chalk where the land breaks off into the sea */
  float cliff = smoothstep(0.1, 0.24, slope + (middle - 0.5) * 0.06) * smoothstep(0.12, 0.3, coast);
  float bands = 0.88 + 0.12 * sin(height * 0.9 + middle * 5.0) - 0.14 * vnoise(vec2(p.x + p.y, height * 0.4) / 9.0);
#ifdef PADDIES
  c = mix(c, vec3(0.31, 0.28, 0.24) * bands, cliff);
#else
  c = mix(c, vec3(0.78, 0.77, 0.7) * bands, cliff);
#endif
  g.bump = (vec2(vnoise(p / 11.0 + 0.7), vnoise(p / 11.0 + 9.7)) - 0.5) * (wood * 1.1 + hedge * 0.8) * (1.0 - smoothstep(8.0, 40.0, px));
  float level = 0.0;
  g.albedo = c;
#ifdef FRONT
  g.pool = 0.0;
  battlefield(p, cover.a, px, broad, middle, fine, g);
#endif
  g.albedo = airfield(p, g.albedo, px, level);
#ifdef FRONT
  g.pool *= 1.0 - level;
#endif
  g.bump *= 1.0 - level;
  return g;
}
`;

/** Colours of land and sea: `groundAt` and the two colours of the water. */
export function groundGlsl(spec: MapSpec): string {
  if (spec.climate === 'tropical') return `${NOISE_GLSL}${STRIP_GLSL}${TROPIC_GLSL}`;
  if (spec.climate === 'arctic')
    return `
    #define ARCTIC
    #define CAST
    ${NOISE_GLSL}${STRIP_GLSL}${ARCTIC_GLSL}`;
  const day = spec.season.day;
  if (spec.modern)
    return `
    #define STRIPS ${STRIPS}
    ${linesOf(spec) ? '#define LINES' : ''}
    ${seasonGlsl(day)}
    uniform vec4 uStrips[STRIPS];
    uniform vec3 uStripSize[STRIPS];
    struct Ground { vec3 albedo; vec2 bump; };
    ${NOISE_GLSL}
    ${COVERAGE_GLSL}
    ${CONCRETE_GLSL}
    ${MODERN_GLSL}`;
  const spring = Math.max(0, Math.min(1, (day - 45) / 45, (190 - day) / 65));
  return `
    ${spec.front ? '#define FRONT' : spec.paddies ? '#define PADDIES\n#define CAST' : '#define CHALK'}
    ${spring > 0 ? `#define SPRING ${spring.toFixed(3)}` : ''}
    ${NOISE_GLSL}
    ${STRIP_GLSL}
    ${spec.front ? FRONT_GLSL : ''}
    ${TEMPERATE_GLSL}`;
}
