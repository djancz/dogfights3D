/**
 * Rain forest, ridges with tall grass, plantations of coconut palms, coral sand and mangroves.
 * In the land cover, red is a plantation, green the forest, blue mangroves, and alpha bare ground.
 */
export const TROPIC_GLSL = /* glsl */ `
const vec3 SEA_DEEP = vec3(0.003, 0.021, 0.043);
const vec3 SEA_SHALLOW = vec3(0.045, 0.19, 0.175);
/* Rivers carry earth and leaves. */
const vec3 RIVER = vec3(0.045, 0.062, 0.034);
const float RIVERS = 1.0;
/* Crowns of a forest: how high a place is on its crown, and a number of that crown. */
vec2 crownAt(vec2 p, float size) {
  vec2 q = p / size;
  vec2 i = floor(q);
  vec2 f = fract(q);
  float d = 9.0;
  float n = 0.0;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 r = g + 0.15 + 0.7 * hash2(i + g) - f;
      float l = dot(r, r) * (0.75 + 0.6 * hash1(i + g + 3.1));
      if (l < d) { d = l; n = hash1(i + g + 9.7); }
    }
  return vec2(1.0 - smoothstep(0.0, 0.75, d), n);
}
Ground groundAt(vec2 p, vec3 n, float height, vec4 cover, float coast, float px) {
  Ground g;
  g.bump = vec2(0.0);
  float slope = 1.0 - n.y;
  float broad = vnoise(p / 1100.0) * 0.6 + vnoise(p / 370.0) * 0.4;
  float middle = vnoise(p / 53.0);
  float fine = px < 6.0 ? vnoise(p / 2.7) : 0.5;

  /* tall grass: straw on the backs of the ridges, greener where it is wet */
  float dry = clamp(0.25 + broad * 0.55 + smoothstep(30.0, 160.0, height) * 0.4 - slope, 0.0, 1.0);
  vec3 c = mix(vec3(0.105, 0.17, 0.04), vec3(0.29, 0.27, 0.105), dry);
  c *= 0.84 + 0.22 * middle + 0.14 * fine;
  /* bushes stand in it here and there */
  float bushes = smoothstep(0.66, 0.86, vnoise(p / 11.0) * 0.6 + vnoise(p / 71.0) * 0.4);
  c = mix(c, vec3(0.05, 0.085, 0.022), 0.5 * bushes * (1.0 - smoothstep(6.0, 26.0, px)));

  /* coconut palms in rows, as they were planted */
  float planted = smoothstep(0.35, 0.65, cover.r);
  if (planted > 0.01) {
    float turn = floor(vnoise(p / 900.0) * 5.0) * 0.6;
    vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p;
    vec2 id = floor(q / 9.0);
    vec2 r = q - (id + 0.5) * 9.0 + 1.6 * (hash2(id) - 0.5);
    float star = 0.7 + 0.3 * cos(atan(r.y, r.x) * 7.0 + 6.0 * hash1(id));
    float palm = (1.0 - smoothstep(2.4 * star, 4.3 * star, length(r))) * step(0.07, hash1(id + 4.0));
    vec3 below = mix(vec3(0.10, 0.145, 0.04), vec3(0.17, 0.16, 0.075), middle);
    vec3 fronds = mix(vec3(0.05, 0.095, 0.022), vec3(0.10, 0.145, 0.04), hash1(id + 7.0));
    vec3 rows = mix(below, fronds, palm);
    c = mix(c, mix(rows, vec3(0.078, 0.117, 0.033), smoothstep(3.0, 11.0, px)), planted);
  }

  /* rain forest: small crowns under the few that stand above all others */
  vec2 small = crownAt(p, 13.0);
  vec2 tall = crownAt(p + 71.0, 34.0);
  float near = 1.0 - smoothstep(5.0, 22.0, px);
  float edge = cover.g + (small.x - 0.5) * 0.45 * (1.0 - smoothstep(10.0, 60.0, px));
  float wood = smoothstep(0.4, 0.56, edge);
  float above = step(0.72, tall.y) * smoothstep(0.35, 0.6, tall.x);
  float lit = mix(0.5, mix(small.x, tall.x, above), near);
  float hue = mix(0.5, mix(small.y, fract(tall.y * 7.0), above), 1.0 - smoothstep(12.0, 60.0, px));
  vec3 forest = mix(vec3(0.017, 0.038, 0.010), vec3(0.052, 0.088, 0.020), hue * 0.55 + broad * 0.45);
  forest = mix(forest, vec3(0.085, 0.105, 0.03), 0.5 * step(0.9, hue) * near);
  forest *= 0.42 + 1.05 * lit;
  /* mist and moss on the heights */
  forest = mix(forest, vec3(0.045, 0.07, 0.03), 0.5 * smoothstep(700.0, 1300.0, height));
  c = mix(c, forest, wood);

  /* mangroves in the mud, and river banks */
  float mud = smoothstep(0.35, 0.65, cover.b);
  c = mix(c, mix(vec3(0.03, 0.05, 0.016), vec3(0.07, 0.085, 0.03), small.x), mud);
  c = mix(c, vec3(0.30, 0.255, 0.175) * (0.85 + 0.3 * middle), smoothstep(0.6, 0.85, cover.a));

  /* coral sand with a line of green behind it */
  float beach = smoothstep(0.4, 0.5, coast) * (1.0 - smoothstep(1.6, 4.2, height + 1.2 * (middle - 0.5)));
  c = mix(c, vec3(0.52, 0.46, 0.335) * (0.88 + 0.2 * fine), beach);

  /* bare rock and slips only where it is very steep */
  float rock = smoothstep(0.3, 0.46, slope + (middle - 0.5) * 0.12);
  c = mix(c, mix(vec3(0.13, 0.10, 0.07), vec3(0.24, 0.18, 0.115), fine), rock * 0.8);
  vec2 rough = vec2(vnoise(p / 9.0 + 0.7), vnoise(p / 9.0 + 9.7)) - 0.5;
  g.bump = rough * (wood * 1.7 + planted * 0.7) * (1.0 - smoothstep(8.0, 40.0, px));
  float level = 0.0;
  g.albedo = airfield(p, c, px, level);
  g.bump *= 1.0 - level;
  return g;
}
`;
