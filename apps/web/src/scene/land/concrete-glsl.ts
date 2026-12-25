/**
 * Lines and slabs that stay calm from any height: everything thin counts with the share of the
 * pixel it covers.
 */
export const COVERAGE_GLSL = /* glsl */ `
/* Steps on the ground from this pixel to its two neighbours; main() writes them. */
vec2 footX;
vec2 footY;
/* Share of a pixel as wide as w that a band covers. */
float band(float at, float half_, float w) {
  return clamp((at + half_) / w + 0.5, 0.0, 1.0) - clamp((at - half_) / w + 0.5, 0.0, 1.0);
}
/* The same for bands that repeat: the first metres (on) of every period. */
float bands(float at, float period, float on, float w) {
  float a = at - 0.5 * w;
  float b = at + 0.5 * w;
  return clamp(((floor(b / period) - floor(a / period)) * on
    + min(mod(b, period), on) - min(mod(a, period), on)) / w, 0.0, 1.0);
}
`;

/** Side of a slab (m). */
const SLAB = 7.5;

/**
 * A runway of concrete in the middle of the strip, the taxiway along the pens, and the aprons.
 * `q` is metres to the right of the middle and along the strip.
 */
export const CONCRETE_GLSL = /* glsl */ `
float joined(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float slab(vec2 q, vec2 middle, vec2 half_) {
  vec2 d = abs(q - middle) - half_;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
vec3 slabs(vec2 q, vec2 w, vec3 tone) {
  float seen = 1.0 - smoothstep(${(SLAB * 0.3).toFixed(2)}, ${(SLAB * 0.9).toFixed(2)}, max(w.x, w.y));
  tone *= 1.0 + 0.17 * (hash1(floor(q / ${SLAB.toFixed(1)}) + 41.0) - 0.5) * seen;
  tone *= 0.9 + 0.2 * vnoise(q / vec2(11.0, 43.0));
  float joint = max(bands(q.x + 0.05, ${SLAB.toFixed(1)}, 0.1, w.x), bands(q.y + 0.05, ${SLAB.toFixed(1)}, 0.1, w.y));
  return tone * (1.0 - 0.42 * joint);
}
/* White paint: bars at the ends, the middle, both sides, and marks where wheels should touch. */
float markings(vec2 q, float ahead, vec2 w) {
  float x = abs(q.x);
  float sides = band(x - 21.5, 0.45, w.x) * step(0.0, ahead);
  float middle = band(q.x, 0.45, w.x) * bands(q.y + 15.0, 50.0, 30.0, w.y) * step(62.0, ahead);
  float bars = bands(x - 1.5, 3.4, 1.8, w.x) * band(x - 10.6, 9.2, w.x) * band(ahead - 21.0, 15.0, w.y);
  float aim = band(x - 10.0, 3.0, w.x) * band(ahead - 322.0, 22.5, w.y);
  float three = bands(x - 7.0, 3.2, 1.8, w.x) * band(x - 11.1, 4.2, w.x) * band(ahead - 161.0, 11.0, w.y);
  float two = bands(x - 7.0, 3.2, 1.8, w.x) * band(x - 9.5, 2.6, w.x) * band(ahead - 461.0, 11.0, w.y);
  float one = band(x - 7.9, 0.9, w.x) * band(ahead - 611.0, 11.0, w.y);
  return max(max(sides, middle), max(max(bars, aim), max(max(three, two), one)));
}
vec3 concrete(vec3 turf, vec2 q, vec2 size, vec2 w) {
  float y = abs(q.y);
  float ahead = size.y - y;
  float soft = max(w.x, w.y);
  /* taxiway along the pens, joined to the runway at its ends and twice on the way */
  float way = slab(q, vec2(-68.0, 0.0), vec2(9.0, size.y - 1.0));
  way = joined(way, slab(vec2(q.x, y), vec2(-42.0, size.y - 13.0), vec2(28.0, 12.0)), 30.0);
  way = joined(way, slab(vec2(q.x, y), vec2(-42.0, 520.0), vec2(28.0, 9.0)), 30.0);
  /* aprons: the pens on the left, the shelters on the right */
  float apron = min(slab(q, vec2(-101.0, -205.0), vec2(27.0, 72.0)), slab(q, vec2(-101.0, 195.0), vec2(27.0, 72.0)));
  apron = min(apron, slab(vec2(q.x, y), vec2(86.0, 380.0), vec2(15.0, 60.0)));
  way = joined(way, apron, 12.0);
  way = joined(way, slab(vec2(q.x, y), vec2(46.0, 380.0), vec2(30.0, 9.0)), 24.0);
  float paved = clamp(0.5 - way / soft, 0.0, 1.0);
  /* trodden, sandy grass along every edge */
  float runway = max(abs(q.x) - 22.5, y - size.y);
  float edge = min(runway, way) + 5.0 * (vnoise(q / 7.0) - 0.5);
  turf = mix(turf, vec3(0.235, 0.215, 0.125), 0.6 * (1.0 - smoothstep(0.0, 9.0, edge)));
  vec3 c = turf;
  if (paved > 0.0) {
    vec3 lane = slabs(q, w, vec3(0.29, 0.283, 0.26));
    float yellow = band(q.x + 68.0, 0.2, w.x) * step(y, size.y - 13.0);
    yellow = max(yellow, band(y - size.y + 13.0, 0.2, w.y) * step(-68.0, q.x));
    lane = mix(lane, vec3(0.42, 0.31, 0.06), yellow * step(q.x, 0.0));
    c = mix(c, lane, paved);
  }
  /* shoulders and the ends beyond the bars are laid with bitumen */
  float dark = band(q.x, 26.0, w.x) * band(q.y, size.y + 60.0, w.y);
  c = mix(c, vec3(0.105, 0.105, 0.102) * (0.85 + 0.3 * vnoise(q / vec2(3.0, 25.0))), dark * (1.0 - paved * step(22.5, abs(q.x))));
  float on = band(q.x, 22.5, w.x) * band(q.y, size.y, w.y);
  if (on > 0.0) {
    vec3 top = slabs(q, w, vec3(0.335, 0.325, 0.295));
    /* lanes repaired with fresh slabs */
    top *= 1.0 + 0.1 * step(0.8, hash1(floor(vec2(q.x / 15.0, q.y / 120.0)) + 7.0)) * (1.0 - smoothstep(15.0, 60.0, soft));
    top = mix(top, vec3(0.66, 0.66, 0.63), markings(q, ahead, w) * (0.78 + 0.22 * vnoise(q / 1.7)));
    /* rubber of tyres, in streaks along the way */
    float touch = smoothstep(130.0, 300.0, ahead) * (1.0 - smoothstep(480.0, 980.0, ahead));
    float streaks = mix(vnoise(vec2(q.x * 1.6, q.y / 85.0)), 0.5, smoothstep(0.2, 0.7, w.x));
    float lanes = exp(-pow((abs(q.x) - 3.4) / 4.6, 2.0));
    float rubber = lanes * (touch * (0.35 + 0.8 * streaks) + 0.16);
    top = mix(top, vec3(0.05, 0.05, 0.052), min(0.82, rubber));
    c = mix(c, top, on);
  }
  return c;
}
/* Airfields of the jet age: dry grass around the concrete. */
vec3 airfield(vec2 p, vec3 c, float px, inout float smooth_) {
  for (int i = 0; i < STRIPS; i++) {
    vec4 s = uStrips[i];
    vec2 d = p - s.xy;
    vec2 size = uStripSize[i].xy;
    if (dot(d, d) > dot(size, size) + 4.0e5) continue;
    vec2 right = vec2(s.w, s.z);
    vec2 on = vec2(s.z, -s.w);
    vec2 q = vec2(dot(d, right), dot(d, on));
    vec2 out_ = abs(q) - size;
    float ragged = 30.0 * (vnoise(p / 43.0) - 0.5);
    float green = 1.0 - smoothstep(62.0, 88.0, max(out_.x, out_.y) + ragged);
    if (green <= 0.0) continue;
    vec3 turf = mix(vec3(0.1, 0.136, 0.05), vec3(0.158, 0.168, 0.078), 0.65 * vnoise(p / 71.0) + 0.35 * vnoise(p / 19.0));
    turf *= 0.88 + 0.24 * mix(vnoise(p / 2.6), 0.5, smoothstep(1.0, 4.0, px));
    turf *= 0.86 + 0.28 * mix(vnoise(p / 0.7), 0.5, smoothstep(0.2, 0.9, px));
    turf = mix(turf, vec3(0.225, 0.2, 0.105), 0.55 * smoothstep(0.5, 0.85, vnoise(p / 26.0 + 7.0)));
    turf *= 1.0 + 0.09 * (bands(q.x, 18.0, 9.0, max(px, 0.4)) - 0.5);
    if (uStripSize[i].z > 1.5) {
      vec2 w = vec2(abs(dot(footX, right)) + abs(dot(footY, right)), abs(dot(footX, on)) + abs(dot(footY, on)));
      turf = concrete(turf, q, size, max(w, vec2(0.05)));
    }
    c = mix(c, turf, green);
    smooth_ = max(smooth_, green);
  }
  return c;
}
`;
