/**
 * Land of our days: big fields in straight rows, forests cut into blocks, spruce on the mountains, towns
 * with estates and works, motorways, and the border that ran through all of it until 1990.
 */
export const MODERN_GLSL = /* glsl */ `
const vec3 SEA_DEEP = vec3(0.008, 0.024, 0.028);
const vec3 SEA_SHALLOW = vec3(0.03, 0.058, 0.045);
const vec3 RIVER = vec3(0.017, 0.036, 0.032);
const float RIVERS = 1.0;
/* Land cover around a place, averaged; main() knows the map. */
vec4 coverOf(vec2 p);

#ifdef LINES
uniform sampler2D uLines;
uniform vec2 uLinesScale;
/* Metres to the east of the border, and to the side of two motorways. */
vec3 linesAt(vec2 p) { return textureLod(uLines, p * uLinesScale + 0.5, 0.0).rgb; }
#endif

/* Villages with the land that belongs to them: number of the village, metres to the next one. */
vec3 parish(vec2 p, float size) {
  vec2 q = p / size + 0.13 * vec2(vnoise(p / 1370.0), vnoise(p / 1370.0 + 19.0));
  vec2 i = floor(q);
  vec2 f = fract(q);
  float d1 = 9.0;
  float d2 = 9.0;
  vec2 id = i;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 r = g + 0.14 + 0.72 * hash2(i + g) - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; id = i + g; }
      else d2 = min(d2, d);
    }
  return vec3(id, 0.5 * (sqrt(d2) - sqrt(d1)) * size);
}

struct Plot {
  /* metres to the nearest side, a number of its own, and its middle */
  float edge;
  float number;
  vec2 middle;
  /* place along its rows and across them */
  vec2 q;
};
float cutAt(float k, float salt) { return k + 0.56 * (hash1(vec2(k, salt)) - 0.5); }
/* Rectangles of different size in rows that all run one way. */
Plot plots(vec2 p, vec2 id, vec2 size) {
  float turn = hash1(id + 3.7) * 3.1416;
  vec2 along = vec2(cos(turn), sin(turn));
  vec2 aside = vec2(-along.y, along.x);
  vec2 q = vec2(dot(p, along), dot(p, aside));
  vec2 u = q / size;
  float salt = dot(id, vec2(7.0, 13.0));
  float k = floor(u.y + 0.5);
  float row = u.y < cutAt(k, salt) ? k - 1.0 : k;
  vec2 v = vec2(cutAt(row, salt), cutAt(row + 1.0, salt));
  float shifted = u.x + 5.0 * hash1(vec2(row, salt + 1.0));
  float saltRow = salt + 17.0 + row * 3.0;
  k = floor(shifted + 0.5);
  float column = shifted < cutAt(k, saltRow) ? k - 1.0 : k;
  vec2 h = vec2(cutAt(column, saltRow), cutAt(column + 1.0, saltRow));
  Plot o;
  o.q = q;
  o.number = hash1(vec2(column * 1.7 + salt, row * 2.3 + 5.0));
  vec2 near = min(vec2(shifted - h.x, u.y - v.x), vec2(h.y - shifted, v.y - u.y)) * size;
  o.edge = min(near.x, near.y);
  vec2 off = (vec2(dot(h, vec2(0.5)) - shifted, dot(v, vec2(0.5)) - u.y)) * size;
  o.middle = p + along * off.x + aside * off.y;
  return o;
}

const vec3 GRAIN = vec3(0.40, 0.29, 0.11);
const vec3 STUBBLE = vec3(0.315, 0.26, 0.145);
const vec3 RAPE = vec3(0.105, 0.185, 0.043);
const vec3 BEET = vec3(0.062, 0.125, 0.032);
const vec3 MAIZE = vec3(0.15, 0.165, 0.055);
const vec3 CLOVER = vec3(0.115, 0.17, 0.05);
/* What stands on arable land on this day; the black soil of the Börde lies in the east. */
vec3 crop(float n, float ripe, float east) {
  vec3 soil = mix(vec3(0.18, 0.133, 0.086), vec3(0.128, 0.1, 0.069), east);
  if (n < 0.52) {
    vec3 cut = ripe < TURNED ? soil : STUBBLE;
    return mix(cut, GRAIN, step(HARVESTED, fract(ripe * 7.0)));
  }
  if (n < 0.64) return mix(soil, RAPE, SOWN);
  if (n < 0.79) return BEET;
  if (n < 0.9) return MAIZE;
  return CLOVER;
}

/* Roofs, gardens and yards; every district has a face of its own. */
vec3 townAt(vec2 p, float px, float east) {
  vec3 d = parish(p, 760.0);
  float kind = hash1(d.xy + 23.0);
  float turn = hash1(d.xy + 5.0) * 1.57;
  vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p;
  float estate = step(kind, mix(0.14, 0.32, east));
  float works = step(0.86, kind);
  vec2 block = mix(mix(vec2(168.0, 78.0), vec2(230.0, 172.0), estate), vec2(310.0, 214.0), works);
  vec2 lot = mix(mix(vec2(16.8, 26.0), vec2(76.0, 43.0), estate), vec2(103.0, 71.0), works);
  vec2 fill_ = mix(mix(vec2(0.31, 0.21), vec2(0.42, 0.14), estate), vec2(0.36, 0.33), works);
  vec2 side = 0.5 * block - abs(fract(q / block) - 0.5) * block;
  float street = 1.0 - smoothstep(3.0, 3.0 + max(0.8, px), min(side.x, side.y));
  vec2 id = floor(q / lot);
  vec2 in_ = 0.5 * lot - abs(fract(q / lot) - 0.5) * lot - (0.5 - fill_) * lot;
  float n = hash1(id);
  float roof = smoothstep(-0.5 * px, 0.5 * px + 0.01, min(in_.x, in_.y)) * step(0.2, n);
  float m = hash1(id + 5.0);
  vec3 tile = mix(vec3(0.27, 0.105, 0.06), vec3(0.125, 0.105, 0.098), step(0.68, m));
  tile = mix(tile, mix(vec3(0.26, 0.255, 0.245), vec3(0.165, 0.162, 0.16), step(0.5, m)), estate);
  tile = mix(tile, mix(vec3(0.33, 0.33, 0.325), vec3(0.17, 0.15, 0.14), step(0.45, m)), works);
  tile *= 0.8 + 0.4 * hash1(id + 11.0);
  float leaf = vnoise(p / 9.0);
  vec3 garden = mix(vec3(0.052, 0.083, 0.027), vec3(0.13, 0.155, 0.06), leaf);
  garden = mix(garden, vec3(0.19, 0.182, 0.168) * (0.8 + 0.4 * leaf), works * 0.8);
  /* From afar roofs and gardens run together. */
  vec3 mean = mix(mix(vec3(0.128, 0.107, 0.066), vec3(0.14, 0.15, 0.092), estate), vec3(0.212, 0.2, 0.182), works);
  mean *= 0.82 + 0.36 * vnoise(p / 130.0);
  vec3 built = mix(garden, tile, roof);
  built = mix(built, vec3(0.15, 0.147, 0.142), street);
  /* Close by, houses that stand up take the place of the painted ones. */
  built = mix(built, garden, roof * (1.0 - street) * (1.0 - smoothstep(0.35, 1.3, px)));
  built = mix(built, mean, smoothstep(0.16, 0.6, px / lot.y));
  return mix(built, vec3(0.16, 0.156, 0.15), band(d.z, 5.0, max(px, 1.0)));
}

/* Old and young stands next to each other, with the lanes that part them. */
vec3 woodsAt(vec2 p, vec2 id, float px, float height, float crowns, float broad) {
  float spruce = smoothstep(235.0, 390.0, height + 170.0 * (broad - 0.5));
  Plot s = plots(p + 40.0 * vec2(vnoise(p / 240.0), vnoise(p / 240.0 + 9.0)), id + 71.0, vec2(430.0, 290.0));
  float seen = 1.0 - smoothstep(60.0, 190.0, px);
  /* oak and beech with the first yellow of autumn, and pines on sand */
  vec3 mixed = mix(vec3(0.028, 0.049, 0.014), vec3(0.078, 0.098, 0.025), crowns * 0.75 + broad * 0.25);
  mixed = mix(mixed, mix(vec3(0.03, 0.045, 0.02), vec3(0.054, 0.068, 0.03), crowns), step(0.68, s.number) * seen);
  vec3 dark = mix(vec3(0.0125, 0.0265, 0.0145), vec3(0.036, 0.057, 0.028), crowns);
  dark *= 0.8 + 0.42 * mix(0.5, s.number, seen);
  /* young trees, and clearings with grass and heather */
  float clearing = step(0.93, s.number) * seen;
  dark = mix(dark, vec3(0.06, 0.098, 0.037) * (0.75 + 0.5 * crowns), step(0.8, s.number) * (1.0 - clearing) * seen * 0.6);
  dark = mix(dark, vec3(0.155, 0.145, 0.075) * (0.7 + 0.6 * crowns), clearing * 0.85);
  vec3 c = mix(mixed, dark, spruce);
  /* close by the trees themselves stand there, and this is the ground in their shade */
  c *= mix(0.68, 1.0, smoothstep(0.6, 3.0, px));
  return mix(c, vec3(0.155, 0.145, 0.105), 0.7 * band(s.edge, 1.9, max(px, 0.6)));
}

#ifdef LINES
/* The strip along the border, seen from the west: fence, ploughed sand, track of slabs, second fence. */
vec3 borderAt(vec3 c, vec2 p, float d, float px, float fine) {
  float w = max(px, 0.25);
  float strip = band(d - 52.0, 56.0, w * 1.5);
  if (strip <= 0.0) return c;
  vec3 grass = mix(vec3(0.17, 0.175, 0.075), vec3(0.245, 0.225, 0.115), vnoise(p / 37.0)) * (0.88 + 0.24 * fine);
  grass = mix(grass, vec3(0.075, 0.1, 0.035), smoothstep(0.62, 0.8, vnoise(p / 13.0)) * step(d, 11.0) * 0.8);
  c = mix(c, grass, strip);
  c = mix(c, vec3(0.36, 0.3, 0.2) * (0.9 + 0.2 * fine), band(d - 24.0, 5.0, w));
  /* a ditch that stops cars, its wall in the shade */
  c = mix(c, vec3(0.2, 0.165, 0.11), band(d - 16.5, 1.6, w));
  float lanes = band(abs(d - 36.0) - 1.05, 0.5, w);
  c = mix(c, vec3(0.43, 0.42, 0.385), lanes);
  c = mix(c, vec3(0.3, 0.255, 0.17), 0.8 * band(d - 97.0, 2.6, w));
  float fence = max(band(d - 12.0, 0.22, w), band(d - 101.0, 0.16, w));
  return mix(c, vec3(0.075, 0.08, 0.08), fence);
}

/* Two carriageways with a green strip between them. */
vec3 motorway(vec3 c, float d, float px, float fine) {
  float w = max(px, 0.3);
  float a = abs(d);
  float verge = band(d, 26.0, w * 1.4);
  if (verge <= 0.0) return c;
  c = mix(c, vec3(0.115, 0.145, 0.052) * (0.85 + 0.3 * fine), verge);
  c = mix(c, vec3(0.235, 0.23, 0.215), band(a - 8.0, 5.6, w));
  return mix(c, vec3(0.5), 0.8 * (band(a - 3.4, 0.13, w) + band(a - 11.3, 0.13, w)));
}
#endif

Ground groundAt(vec2 p, vec3 n, float height, vec4 cover, float coast, float px) {
  Ground g;
  g.bump = vec2(0.0);
  float broad = vnoise(p / 900.0) * 0.6 + vnoise(p / 310.0) * 0.4;
  float middle = vnoise(p / 47.0);
  float fine = px < 6.0 ? vnoise(p / 3.1) : 0.5;
#ifdef LINES
  vec3 lines = linesAt(p);
  float east = step(0.0, lines.x);
#else
  float east = 0.0;
#endif

  /* Farms of the west own strips of a few hectares; those of the east were thrown together. */
  vec3 of = parish(p, mix(1150.0, 3300.0, east));
  vec2 size = mix(vec2(330.0, 118.0), vec2(960.0, 520.0), east);
  Plot f = plots(p, of.xy, size);
  float seen = 1.0 - smoothstep(0.3, 1.0, px / size.y);
  vec4 there = coverOf(f.middle);
  float arable = step(0.42 + 0.3 * (f.number - 0.5), mix(cover.r, there.r, 0.8 * seen));
  vec3 grass = mix(vec3(0.088, 0.142, 0.035), vec3(0.149, 0.175, 0.064), broad * 0.6 + 0.4 * mix(0.5, f.number, seen));
  float ripe = fract(f.number * 13.7);
  vec3 crops = crop(fract(f.number * 5.0), ripe, east);
  vec3 meanCrop = mix(vec3(0.19, 0.172, 0.082), vec3(0.176, 0.158, 0.078), east);
  vec3 field = mix(meanCrop, crops * (0.88 + 0.24 * fract(f.number * 31.0)), seen);
  vec3 c = mix(grass, field, arable);
  /* soil and moisture change slowly over a field, and the plough may have come only half way */
  c *= 0.84 + 0.18 * middle + 0.1 * fine + 0.12 * broad;
  /* traces of the drill and the harvester run along the rows */
  c *= 1.0 - 0.17 * arable * (bands(f.q.y, 1.5, 0.6, max(px, 0.05)) - 0.4);
  c *= 1.0 - 0.13 * arable * (bands(f.q.y, 18.0, 1.6, max(px, 0.3)) - 0.09);
  /* balks between the fields, wider ones with bushes here and there */
  float balk = band(f.edge, mix(1.1, 2.2, east), max(px, 0.4));
  c = mix(c, vec3(0.12, 0.145, 0.055), 0.75 * balk);
  float bushes = step(0.72, vnoise(p / 190.0 + 3.0)) * band(f.edge, 3.0 + 3.0 * vnoise(p / 17.0), max(px, 0.8));
  c = mix(c, vec3(0.034, 0.06, 0.018) * (0.7 + 0.6 * fine), 0.9 * bushes * (1.0 - smoothstep(14.0, 50.0, px)));
  /* lanes from village to village, some under rows of trees */
  float lane = band(of.z, 2.4, max(px, 0.4));
  c = mix(c, vec3(0.205, 0.198, 0.18), 0.85 * lane);
  float trees = band(of.z - 6.5, 2.6, max(px, 0.6)) * smoothstep(0.35, 0.6, vnoise(p / 8.0) + 0.5 * smoothstep(4.0, 14.0, px));
  trees *= step(0.42, hash1(of.xy + 57.0));
  c = mix(c, vec3(0.034, 0.055, 0.017), 0.9 * trees);

  /* woods */
  float crowns = vnoise(p / 11.0) * 0.55 + vnoise(p / 4.6) * 0.45;
  crowns = mix(crowns, 0.5, smoothstep(7.0, 22.0, px));
  float woodEdge = cover.g + (crowns - 0.5) * 0.45;
  float wood = smoothstep(0.44, 0.56, woodEdge);
  if (wood > 0.0) c = mix(c, woodsAt(p, of.xy, px, height, crowns, broad), wood);

  /* nothing grows tall on the highest tops: heather, dry grass, and boulders */
  float bald = smoothstep(1058.0, 1096.0, height + 30.0 * (crowns - 0.5));
  if (bald > 0.0) {
    vec3 heath = mix(vec3(0.105, 0.112, 0.048), vec3(0.17, 0.14, 0.085), 0.6 * crowns + 0.4 * middle);
    heath = mix(heath * (0.85 + 0.3 * fine), vec3(0.25, 0.245, 0.23), 0.8 * step(0.86, vnoise(p / 2.3)) * (1.0 - smoothstep(0.6, 1.8, px)));
    c = mix(c, heath, bald);
    wood *= 1.0 - bald;
  }

  float town = smoothstep(0.38, 0.56, cover.b + 0.12 * (middle - 0.5));
  if (town > 0.01) c = mix(c, townAt(p, px, east), town);

  /* quarries and open pits */
  c = mix(c, vec3(0.34, 0.3, 0.225) * (0.8 + 0.4 * middle), smoothstep(0.4, 0.7, cover.a));
  float open = 0.0;
#ifdef LINES
  c = motorway(c, lines.y, px, fine);
  c = motorway(c, lines.z, px, fine);
  c = borderAt(c, p, lines.x, px, fine);
  open = max(band(lines.x - 52.0, 56.0, px), max(band(lines.y, 26.0, px), band(lines.z, 26.0, px)));
#endif
  g.bump = (vec2(vnoise(p / 11.0 + 0.7), vnoise(p / 11.0 + 9.7)) - 0.5) * wood * (1.0 - open) * 0.75 * (1.0 - smoothstep(8.0, 40.0, px));
  float level = 0.0;
  g.albedo = airfield(p, c, px, level);
  g.bump *= 1.0 - level;
  return g;
}
`;

/** What the season has done to the fields, as shares of the land under grain. */
export function seasonGlsl(day: number): string {
  const share = (from: number, to: number): string =>
    Math.max(0, Math.min(1, (day - from) / (to - from))).toFixed(3);
  return `
    #define HARVESTED ${share(195, 235)}
    #define TURNED ${share(215, 300)}
    #define SOWN ${share(232, 262)}`;
}
