/**
 * Tundra under the first snow: brown moss and stones that show through near the sea, white hills with
 * dark rock where it is steep, blue ice on the glaciers, and black beaches.
 */
export const ARCTIC_GLSL = /* glsl */ `
const vec3 SEA_DEEP = vec3(0.006, 0.021, 0.029);
const vec3 SEA_SHALLOW = vec3(0.026, 0.058, 0.060);
const vec3 RIVER = vec3(0.030, 0.045, 0.047);
const float RIVERS = 1.0;
Ground groundAt(vec2 p, vec3 n, float height, vec4 cover, float coast, float px) {
  Ground g;
  float slope = 1.0 - n.y;
  float broad = vnoise(p / 2300.0) * 0.6 + vnoise(p / 710.0) * 0.4;
  float middle = vnoise(p / 97.0) * 0.6 + vnoise(p / 37.0) * 0.4;
  float fine = px < 8.0 ? vnoise(p / 4.3) : 0.5;

  /* moss, lichen and stones that the frost has sorted into nets */
  vec3 moss = mix(vec3(0.112, 0.098, 0.060), vec3(0.168, 0.138, 0.088), broad);
  moss = mix(moss, vec3(0.142, 0.134, 0.122), smoothstep(0.55, 0.8, middle) * 0.7);
  moss *= 0.82 + 0.3 * fine;
  vec3 rock = mix(vec3(0.098, 0.094, 0.092), vec3(0.165, 0.155, 0.145), vnoise(vec2(p.x + p.y, height * 3.0) / 61.0));
  vec3 ground = mix(moss, rock, clamp(cover.a * 0.9 + smoothstep(0.05, 0.16, slope), 0.0, 1.0));

  /* wind has blown the snow off the ridges into every hollow */
  float lies = 0.30 + smoothstep(20.0, 330.0, height) * 0.62 + 0.5 * (middle - 0.5) + 0.55 * (broad - 0.5);
  vec2 drift = vec2(dot(p, vec2(0.0065, 0.0040)), dot(p, vec2(-0.0011, 0.0018)));
  lies += 0.34 * (vnoise(drift * 3.0 + 2.0 * broad) - 0.5) * (1.0 - smoothstep(20.0, 90.0, px));
  float snow = smoothstep(0.34, 0.62, lies);
  snow *= 1.0 - 0.92 * smoothstep(0.075, 0.20, slope + 0.05 * (middle - 0.5));
  vec3 white = mix(vec3(0.66, 0.70, 0.76), vec3(0.83, 0.85, 0.88), 0.55 * broad + 0.45 * fine);
  vec3 c = mix(ground, white, snow);

  /* ice: bare and blue below, with cracks across the way it flows */
  float ice = smoothstep(0.35, 0.65, cover.r);
  float crack = smoothstep(0.72, 0.9, vnoise(vec2(dot(p, vec2(0.05, 0.012)), dot(p, vec2(-0.004, 0.016)))));
  vec3 glacier = mix(vec3(0.50, 0.63, 0.72), vec3(0.80, 0.85, 0.90), smoothstep(120.0, 420.0, height));
  glacier *= 1.0 - 0.35 * crack * (1.0 - smoothstep(20.0, 90.0, px));
  c = mix(c, glacier, ice * (1.0 - smoothstep(0.16, 0.3, slope)));

  /* huts and works of the garrisons */
  float town = smoothstep(0.3, 0.6, cover.b);
  if (town > 0.01) {
    vec2 lot = vec2(46.0, 26.0);
    vec2 id = floor(p / lot);
    vec2 in_ = abs(fract(p / lot) - 0.5);
    float roof = step(in_.x, 0.34) * step(in_.y, 0.24) * step(0.45, hash1(id));
    vec3 built = mix(vec3(0.34, 0.33, 0.31), mix(vec3(0.16, 0.15, 0.15), vec3(0.62, 0.65, 0.68), step(0.5, hash1(id + 3.0))), roof);
    c = mix(c, mix(built, vec3(0.33, 0.33, 0.33), smoothstep(8.0, 30.0, px)), town);
  }

  /* black shingle, and cliffs that fall into the sea */
  float beach = smoothstep(0.42, 0.5, coast) * (1.0 - smoothstep(2.0, 6.0, height));
  c = mix(c, vec3(0.082, 0.078, 0.074) * (0.8 + 0.4 * fine), beach);
  float cliff = smoothstep(0.1, 0.24, slope + (middle - 0.5) * 0.06) * smoothstep(0.12, 0.3, coast);
  c = mix(c, rock * 0.8, cliff);

  g.bump = (vec2(vnoise(p / 23.0 + 0.7), vnoise(p / 23.0 + 9.7)) - 0.5) * 0.16 * (1.0 - smoothstep(8.0, 40.0, px));
  float level = 0.0;
  g.albedo = airfield(p, c, px, level);
  g.bump *= 1.0 - level;
  return g;
}
`;
