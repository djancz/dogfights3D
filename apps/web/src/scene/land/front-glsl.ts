/** The ground between and behind the trenches, with the older shell holes farther back. */
export const FRONT_GLSL = /* glsl */ `
uniform sampler2D uFront;
uniform vec4 uFrontRect;
uniform vec4 uFrontScale;
uniform sampler2D uCraters;

vec2 frontAt(vec2 p) {
  vec2 uv = (p - uFrontRect.xy) * uFrontRect.zw;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0))))
    return vec2(uFrontScale.x, 0.0);
  vec4 packed = textureLod(uFront, uv, 0.0);
  vec2 ds = vec2(dot(packed.rg, vec2(256.0, 1.0)), dot(packed.ba, vec2(256.0, 1.0))) / 257.0;
  return vec2((2.0 * ds.x - 1.0) * uFrontScale.x,
    ds.y * (uFrontScale.y + 2.0 * uFrontScale.x) - uFrontScale.x);
}

/* Coverage of a narrow line across a pixel's footprint. */
float cut(float at, float half_, float soft) {
  return smoothstep(-half_ - soft, -half_ + soft, at)
       - smoothstep(half_ - soft, half_ + soft, at);
}

float bays(float along, float pitch) {
  return abs(fract(along / pitch) - 0.5) * 4.0 - 1.0;
}

void battlefield(vec2 p, float cover, float px, float broad, float middle, float fine, inout Ground g) {
  vec2 front = frontAt(p);
  float away = abs(front.x);
  float along = front.y;
  float end_ = smoothstep(-50.0, 100.0, along) *
    (1.0 - smoothstep(uFrontScale.y - 100.0, uFrontScale.y + 50.0, along));
  float fresh = end_ * (1.0 - smoothstep(uFrontScale.z * 0.72, uFrontScale.z * 1.12, away));
  float stain = smoothstep(0.46, 0.79, cover + 0.16 * (middle - 0.5));

  if (stain > 0.0) {
    float clay = 0.6 * broad + 0.4 * vnoise(p / 113.0);
    float chalk = smoothstep(0.48, 0.79, 0.42 * broad + 0.35 * middle + 0.23 * fine);
    vec3 earth = mix(vec3(0.155, 0.105, 0.077), vec3(0.225, 0.207, 0.181), clay);
    vec3 spoil = vec3(0.43, 0.39, 0.323);
    earth = mix(earth, spoil, chalk * mix(0.63, 0.87, fresh));
    float weeds = smoothstep(0.33, 0.67, broad * 0.47 + middle * 0.39 + fine * 0.14);
    weeds *= (1.0 - 0.94 * fresh) * (0.65 + 0.3 * vnoise(p / 24.0));
    vec4 scar = vec4(0.5, 0.5, 0.5, 0.0);
    float relief = 1.0 - smoothstep(3.0, 13.0, px);
    if (relief > 0.0) {
      // Bend the tile at two scales. Its distant colour comes from the stains above.
      vec2 q = p + 37.0 * vec2(vnoise(p / 128.0), vnoise(p / 157.0 + 29.0));
      q += 6.0 * vec2(vnoise(p / 36.0 + 5.0), vnoise(p / 43.0 + 21.0));
      scar = textureLod(uCraters, q / 256.0, max(0.0, log2(max(0.5, px) * 2.0)));
    }
    earth *= 0.89 + 0.22 * fine;
    earth *= 1.0 - relief * 1.12 * max(0.0, 0.5 - scar.b);
    earth = mix(earth, spoil, relief * 1.75 * max(0.0, scar.b - 0.5));
    weeds *= 1.0 - relief * abs(scar.b - 0.5) * 1.2;
    earth = mix(earth, vec3(0.125, 0.155, 0.064), weeds);
    float pool = scar.a * relief;
    earth = mix(earth, vec3(0.056, 0.071, 0.065), pool * 0.9);
    g.albedo = mix(g.albedo, earth, stain);
    g.bump = mix(g.bump, (scar.rg - 0.502) * (2.1 * relief * (1.0 - 0.85 * pool)), stain);
    g.pool = stain * pool;
  }

  if (away > uFrontScale.z + 140.0 || end_ <= 0.0 || px >= 85.0) return;
  float side = sign(front.x);
  float s = along + side * 71.0;
  float wander = 44.0 * (vnoise(vec2(s / 210.0, side)) - 0.5);
  float bend = 32.0 * (vnoise(vec2(s / 560.0, side + 5.0)) - 0.5);
  float phase = s + 28.0 * vnoise(vec2(s / 180.0, side + 9.0));
  float fire = away - (120.0 + wander + 10.0 * bays(phase, 54.0));
  float support = away - (270.0 + wander + bend + 13.0 * bays(phase + 37.0, 71.0));
  float reserve = away - (620.0 + 0.8 * wander + 2.0 * bend + 12.0 * bays(phase + 11.0, 89.0));
  float wire = abs(fire + 30.0);
  float link = abs(fract((s + 27.0 * bays(away, 112.0) + 32.0 * vnoise(vec2(s / 320.0, side))) / 335.0 + 0.5) - 0.5) * 335.0;
  link += max(max(-fire, reserve), 0.0);
  float trench = min(min(abs(fire), abs(support)), min(abs(reserve), link));
  float soft = max(0.7, px * 0.68);
  float show = end_ * (1.0 - smoothstep(23.0, 85.0, px));
  g.albedo *= 1.0 - 0.27 * cut(wire, 3.2, soft) * show;
  g.albedo = mix(g.albedo, vec3(0.48, 0.444, 0.38), cut(trench - 2.5, 2.5, soft) * show * (0.65 + 0.35 * fine));
  g.albedo = mix(g.albedo, vec3(0.049, 0.038, 0.033), cut(trench, 1.65, soft) * show * 0.94);
  g.pool *= 1.0 - cut(trench, 4.5, soft) * show;
}
`;
