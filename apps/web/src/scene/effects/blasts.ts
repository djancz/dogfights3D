import { brightest, overpressure, scorched, type Burst } from '@df3d/sim';
import { clamp, distance, type Vec3 } from '@df3d/shared';
import * as THREE from 'three';
import { HAZE_GLSL, type Air } from '../air/air.ts';
import { mushroomAt } from './mushroom.ts';

/** What the picture has to know about an explosion, from the simulation or from the server. */
export type Seen = Pick<Burst, 'id' | 'kt' | 'at' | 'age' | 'radius'>;

/** Explosions that the ground remembers. */
export const SCARS = 4;

/** What the land shows of the explosions: burnt earth, and the dust that the wave whirls up. */
export const SCAR_GLSL = /* glsl */ `
/* Middle, radius of the shock wave, radius of the burnt land; and how strong the wave still is. */
uniform vec4 uBurst[${SCARS}];
uniform vec4 uWave;
uniform vec4 uFlash;
vec3 scarred(vec2 p, vec3 c, float px) {
  for (int i = 0; i < ${SCARS}; i++) {
    vec4 b = uBurst[i];
    if (b.w <= 0.0) continue;
    float d = distance(p, b.xy);
    if (d < b.w * 1.25) {
      float ragged = 0.16 * (vnoise(p / (b.w * 0.09)) - 0.5) + 0.10 * (vnoise(p / (b.w * 0.021)) - 0.5);
      float burnt = 1.0 - smoothstep(0.55, 1.05, d / b.w + ragged);
      vec3 ash = mix(vec3(0.030, 0.027, 0.025), vec3(0.095, 0.080, 0.066), vnoise(p / 83.0));
      c = mix(c, ash, burnt * 0.93);
    }
    float strong = uWave[i];
    if (strong > 0.0) {
      float wide = 60.0 + 0.022 * b.z + px;
      float at = (d - b.z) / wide;
      /* a sharp front with dust that settles behind it */
      float front = at > 0.0 ? 1.0 - smoothstep(0.0, 0.25, at) : exp(at * 0.55);
      c = mix(c, vec3(0.40, 0.35, 0.29), front * strong);
    }
  }
  return c;
}`;

export interface ScarUniforms {
  uBurst: { value: THREE.Vector4[] };
  uWave: { value: THREE.Vector4 };
  /** Direction towards the flash (xyz) and its light in units of the sun (w). */
  uFlash: { value: THREE.Vector4 };
}

export const scarUniforms = (): ScarUniforms => ({
  uBurst: { value: Array.from({ length: SCARS }, () => new THREE.Vector4()) },
  uWave: { value: new THREE.Vector4() },
  uFlash: { value: new THREE.Vector4(0, 1, 0, 0) },
});

const NOISE = /* glsl */ `
float hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
/* round heads with folds between them */
float heads(vec3 q) {
  float x = 2.0 * noise3(q) - 1.0;
  return min(sqrt(x * x + 0.012) * 1.6, 1.0);
}`;

/**
 * The cloud as one skin: up the stem, along the lower side of the cap, around its rim and over the top.
 * `v` runs along that line. The skin rolls like a ring of smoke: up in the middle, out, and down.
 */
const CLOUD_VERTEX = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec3 uMiddle;
/* ground, base of the cap, top; radius of the cap, of the stem */
uniform vec3 uHeights;
uniform vec2 uWide;
uniform float uAge;
uniform float uSeed;
varying vec3 vWorld;
varying vec3 vNormal2;
varying float vLump;
varying float vCap;
varying float vDistance;
varying vec3 vSkin;
varying float vEdge;
varying float vFoot;
${NOISE}
vec2 outline(float v) {
  float cap = uWide.x;
  float stem = uWide.y;
  float thick = uHeights.z - uHeights.y;
  if (v < 0.34) {
    float k = v / 0.34;
    float foot = 0.86 + 1.5 * exp(-11.0 * k) + 0.7 * smoothstep(0.55, 1.0, k);
    return vec2(stem * foot, mix(uHeights.x, uHeights.y + 0.12 * thick, k));
  }
  if (v < 0.52) {
    float k = (v - 0.34) / 0.18;
    float y = uHeights.y + thick * (0.12 - 0.20 * sin(k * 2.6));
    return vec2(mix(stem * 1.55, cap * 0.80, k), y);
  }
  float a = (v - 0.52) / 0.48;
  /* from the lower rim around the edge to the top */
  float turn = mix(-0.75, 1.5707963, a);
  float r = cap * pow(max(cos(turn), 0.0), 0.72);
  float y = uHeights.y + thick * (0.36 + (turn < 0.0 ? 0.42 : 0.64) * sin(turn));
  return vec2(max(r, 0.0), y);
}
vec3 skin(vec2 uv, out float lump) {
  float a = uv.x * 6.2831853;
  vec2 o = outline(uv.y);
  float inCap = smoothstep(0.30, 0.42, uv.y);
  float size = mix(uWide.y * 1.7, uWide.x, inCap);
  vec3 way = vec3(cos(a), 0.0, sin(a));
  vec3 p = vec3(way.x * o.x, o.y, way.z * o.x);
  /* lumps move along the skin; on the stem they are as high as they are wide */
  float many = 2.3 + 0.5 * log2(max(uWide.x / 5000.0, 1.0));
  float tall = (uHeights.y - uHeights.x) / max(uWide.y, 1.0);
  float along = uv.y < 0.34 ? (uv.y / 0.34 - 1.0) * tall * 0.9 : (uv.y - 0.34) * 3.9 * many;
  along -= uAge * mix(0.05, 0.03, inCap) / (1.0 + uAge * 0.006);
  vec3 q = vec3(way.x, 0.0, way.z) * mix(1.5, many, inCap) + vec3(0.0, along, 0.0) + uSeed;
  float n = heads(q) * 0.64 + heads(q * 2.1 + 7.0) * 0.36;
  vSkin = q;
  lump = n;
  vec3 out_ = normalize(way + vec3(0.0, inCap * smoothstep(0.55, 1.0, uv.y) * 1.6 - inCap * (1.0 - smoothstep(0.4, 0.6, uv.y)) * 0.8, 0.0));
  float top = 1.0 - 0.55 * smoothstep(0.93, 1.0, uv.y);
  return p + out_ * (n - 0.45) * size * mix(0.60, 0.27, inCap) * top;
}
void main() {
  float lump;
  float other;
  vec3 p = skin(uv, lump);
  vec3 here = vSkin;
  vec3 du = skin(uv + vec2(0.010, 0.0), other) - p;
  vec3 dv = skin(vec2(uv.x, min(uv.y + 0.010, 1.0)), other) - p;
  vSkin = here;
  vNormal2 = normalize(cross(dv, du) + vec3(0.0, 1e-4, 0.0));
  vLump = lump;
  vCap = smoothstep(0.30, 0.42, uv.y);
  vFoot = 1.0 - smoothstep(0.0, 0.11, uv.y);
  vWorld = vec3(uMiddle.x + p.x, p.y, uMiddle.z + p.z);
  vec3 q = vWorld;
  float flat_ = distance(vWorld.xz, cameraPosition.xz);
  q.y -= flat_ * flat_ / 12.74e6;
  vec4 mv = viewMatrix * vec4(q, 1.0);
  vDistance = length(mv.xyz);
  vEdge = dot(vNormal2, normalize(cameraPosition - q));
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;

const CLOUD_FRAGMENT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${HAZE_GLSL}
${NOISE}
uniform vec3 uSunDir;
uniform vec3 uSunLight;
uniform vec3 uSkyAmbient;
uniform vec3 uMiddle;
uniform vec2 uWide;
uniform float uThere;
uniform float uCold;
uniform float uDust;
varying vec3 vWorld;
varying vec3 vNormal2;
varying float vLump;
varying float vCap;
varying float vDistance;
varying vec3 vSkin;
varying float vEdge;
varying float vFoot;
float folds(vec3 q) {
  return heads(q * 4.3 + 19.0) * 0.62 + heads(q * 9.7 + 5.0) * 0.38;
}
void main() {
  #include <logdepthbuf_fragment>
  float f = folds(vSkin);
  /* it forms out of the fire in scraps */
  if (uThere < 0.999 && f * 0.6 + vLump * 0.6 > uThere * 1.3) discard;
  const float E = 0.03;
  vec3 slope = vec3(folds(vSkin + vec3(E, 0.0, 0.0)), folds(vSkin + vec3(0.0, E, 0.0)), folds(vSkin + vec3(0.0, 0.0, E))) - f;
  vec3 n = normalize(vNormal2);
  slope = slope / E * 0.115;
  n = normalize(n - (slope - dot(slope, n) * n));
  /* the folds lie in the shade of the heads around them */
  float grain = noise3(vSkin * 21.0) * 0.6 + noise3(vSkin * 47.0) * 0.4;
  float deep = smoothstep(0.08, 0.66, vLump * 0.55 + f * 0.30 + grain * 0.18);
  float sun = max(dot(n, uSunDir) * 0.62 + 0.38, 0.0);
  float white = clamp(uCold * (0.25 + 0.75 * vCap) + 0.15 * vCap - uDust * 0.35, 0.0, 1.0);
  vec3 smoke = mix(vec3(0.34, 0.27, 0.215), vec3(0.82, 0.81, 0.80), white) * (0.84 + 0.32 * grain);
  vec3 c = smoke * (uSunLight * sun * 0.3183 * (0.45 + 0.55 * deep) + uSkyAmbient * (0.44 + 0.34 * n.y + 0.22 * deep));
  /* fire that shows between the folds */
  float hot = (1.0 - uCold) * (1.0 - uCold);
  float open_ = 1.0 - smoothstep(0.12, 0.60, vLump * 0.5 + f * 0.5);
  c += vec3(5.2, 1.25, 0.20) * hot * hot * (0.10 + open_ * open_ * 2.6) * (0.06 + 0.94 * vCap);
  /* thin at the rim, where one looks along the skin */
  float solid = smoothstep(0.02, 0.42, abs(vEdge) * (0.5 + 0.6 * f + 0.4 * grain));
  /* the dust above the ground is torn */
  solid *= 1.0 - smoothstep(0.25, 0.95, vFoot * (0.72 + 0.55 * f + 0.35 * grain));
  vec4 air = hazeAt(gl_FragCoord.xy * uPixel, vDistance);
  gl_FragColor = vec4(c * air.a + air.rgb, solid);
}`;

const BALL_VERTEX = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vAt;
varying vec3 vEye;
varying float vDistance;
void main() {
  vAt = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vEye = cameraPosition - w.xyz;
  float flat_ = distance(w.xz, cameraPosition.xz);
  w.y -= flat_ * flat_ / 12.74e6;
  vec4 mv = viewMatrix * w;
  vDistance = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;

const BALL_FRAGMENT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${HAZE_GLSL}
${NOISE}
uniform float uGlow;
uniform float uAge;
varying vec3 vAt;
varying vec3 vEye;
varying float vDistance;
void main() {
  #include <logdepthbuf_fragment>
  float rim = max(dot(normalize(vEye), normalize(vAt)), 0.0);
  float boil = noise3(vAt * 3.1 + vec3(0.0, -uAge * 0.10, 0.0)) * 0.6 + noise3(vAt * 8.0 - uAge * 0.06) * 0.4;
  /* white hot, then yellow, orange, and a dull red between dark scraps */
  float heat = clamp(uGlow * (0.55 + 0.75 * boil) * (0.6 + 0.4 * rim), 0.0, 1.0);
  vec3 c = mix(vec3(0.5, 0.05, 0.01), vec3(3.4, 0.9, 0.12), smoothstep(0.03, 0.22, heat));
  c = mix(c, vec3(11.0, 6.4, 2.4), smoothstep(0.18, 0.5, heat));
  c = mix(c, vec3(42.0, 40.0, 38.0), smoothstep(0.42, 0.85, heat));
  float solid = smoothstep(0.0, 0.10, uGlow * (0.6 + 0.8 * boil)) * smoothstep(0.0, 0.32, rim);
  vec4 air = hazeAt(gl_FragCoord.xy * uPixel, vDistance);
  gl_FragColor = vec4(c * air.a + air.rgb, solid);
}`;

const SHELL_FRAGMENT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${HAZE_GLSL}
uniform float uGlow;
uniform vec3 uSunLight;
uniform vec3 uSkyAmbient;
varying vec3 vAt;
varying vec3 vEye;
varying float vDistance;
void main() {
  #include <logdepthbuf_fragment>
  float rim = 1.0 - abs(dot(normalize(vEye), normalize(vAt)));
  /* the thin layer of fog that the wave leaves shows where one looks along it */
  float mist = pow(rim, 7.0) * uGlow;
  vec4 air = hazeAt(gl_FragCoord.xy * uPixel, vDistance);
  vec3 c = uSunLight * 0.12 + uSkyAmbient * 0.7;
  gl_FragColor = vec4(c * air.a + air.rgb, mist);
}`;

/** How finely the skin of the cloud is divided: around, and along its outline. */
export type Detail = readonly [number, number];

interface Parts {
  group: THREE.Group;
  cloud: THREE.Mesh;
  ball: THREE.Mesh;
  shell: THREE.Mesh;
}

type Uniforms = Record<string, THREE.IUniform>;
const uniformsOf = (m: THREE.Mesh): Uniforms => (m.material as THREE.ShaderMaterial).uniforms;

/** Fireball, shock wave and mushroom cloud of every nuclear explosion in sight. */
export class Blasts {
  readonly group = new THREE.Group();
  readonly scars = scarUniforms();
  /** Light of all flashes where the camera is, in units of sunlight, and the way to the brightest. */
  readonly flash = { light: 0, way: new THREE.Vector3(0, 1, 0) };
  /** Light (suns) that the eye has got used to. */
  private used = 0;
  private readonly parts = new Map<number, Parts>();
  private readonly air: Air;
  private readonly sphere = new THREE.IcosahedronGeometry(1, 24);
  private skin: THREE.BufferGeometry;

  constructor(air: Air, detail: Detail) {
    this.air = air;
    this.skin = new THREE.PlaneGeometry(1, 1, detail[0], detail[1]);
  }

  setDetail(detail: Detail): void {
    this.clear();
    this.skin.dispose();
    this.skin = new THREE.PlaneGeometry(1, 1, detail[0], detail[1]);
  }

  private build(id: number): Parts {
    const make = (
      geometry: THREE.BufferGeometry,
      vertexShader: string,
      fragmentShader: string,
      own: Uniforms,
      more: Partial<THREE.ShaderMaterialParameters> = {},
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(
        geometry,
        new THREE.ShaderMaterial({
          uniforms: { ...this.air.uniforms, ...own },
          vertexShader,
          fragmentShader,
          ...more,
        }),
      );
      mesh.frustumCulled = false;
      return mesh;
    };
    const cloud = make(
      this.skin,
      CLOUD_VERTEX,
      CLOUD_FRAGMENT,
      {
        uMiddle: { value: new THREE.Vector3() },
        uHeights: { value: new THREE.Vector3() },
        uWide: { value: new THREE.Vector2(1, 1) },
        uAge: { value: 0 },
        uSeed: { value: (id * 17.3) % 91 },
        uThere: { value: 0 },
        uCold: { value: 0 },
        uDust: { value: 0 },
      },
      // The skin is wound the other way round.
      { transparent: true, side: THREE.BackSide },
    );
    const glowing = (): Uniforms => ({ uGlow: { value: 0 }, uAge: { value: 0 } });
    const ball = make(this.sphere, BALL_VERTEX, BALL_FRAGMENT, glowing(), { transparent: true });
    const shell = make(this.sphere, BALL_VERTEX, SHELL_FRAGMENT, glowing(), {
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    ball.renderOrder = 1;
    shell.renderOrder = 2;
    const group = new THREE.Group();
    group.add(cloud, ball, shell);
    this.group.add(group);
    const parts = { group, cloud, ball, shell };
    this.parts.set(id, parts);
    return parts;
  }

  update(
    bursts: readonly Seen[],
    ground: (x: number, z: number) => number,
    eye: Vec3,
    dt: number,
  ): void {
    for (const [id, p] of this.parts)
      if (!bursts.some((b) => b.id === id)) {
        this.drop(p);
        this.parts.delete(id);
      }
    this.flash.light = 0;
    const { uBurst, uWave } = this.scars;
    for (const v of uBurst.value) v.set(0, 0, 0, 0);
    uWave.value.set(0, 0, 0, 0);
    bursts.forEach((b, i) => {
      const parts = this.parts.get(b.id) ?? this.build(b.id);
      const floor = Math.max(0, ground(b.at.x, b.at.z));
      const height = Math.max(0, b.at.y - floor);
      const m = mushroomAt(b.kt, height, floor, b.age);
      const c = uniformsOf(parts.cloud);
      parts.cloud.visible = m.there > 0.01;
      (c['uMiddle']!.value as THREE.Vector3).set(b.at.x, 0, b.at.z);
      (c['uHeights']!.value as THREE.Vector3).set(floor - 30, m.base, m.top);
      (c['uWide']!.value as THREE.Vector2).set(m.cap, m.stem);
      c['uAge']!.value = b.age;
      c['uThere']!.value = m.there;
      c['uCold']!.value = m.cold;
      // Bursts close to the ground carry its earth with them.
      c['uDust']!.value = clamp(1 - height / (55 * b.kt ** 0.4), 0, 1);
      parts.ball.visible = m.ball.glow > 0.004;
      parts.ball.position.set(b.at.x, m.ball.height, b.at.z);
      parts.ball.scale.setScalar(m.ball.radius);
      uniformsOf(parts.ball)['uGlow']!.value = m.ball.glow;
      uniformsOf(parts.ball)['uAge']!.value = b.age;
      const share = overpressure(b.kt, b.radius, 0);
      const strong = clamp((share - 0.012) / 0.1, 0, 1);
      parts.shell.visible = strong > 0 && b.age > 0.15;
      parts.shell.position.set(b.at.x, b.at.y, b.at.z);
      parts.shell.scale.setScalar(b.radius);
      uniformsOf(parts.shell)['uGlow']!.value = 0.55 * Math.sqrt(strong);
      this.shine(b, m.ball.glow, eye);
      const last = i - (bursts.length - SCARS);
      const slot = bursts.length > SCARS ? last : i;
      if (slot < 0) return;
      // Snow and grass burn away at the speed of light, but not all at once.
      const burns = clamp(b.age / (3 * brightest(b.kt)), 0, 1);
      const burnt = scorched(b.kt, height) * burns;
      const reach = Math.sqrt(Math.max(b.radius ** 2 - height ** 2, 0));
      uBurst.value[slot]!.set(b.at.x, b.at.z, reach, Math.max(burnt, 1));
      uWave.value.setComponent(slot, reach > 0 ? 0.8 * strong : 0);
    });
    // An eye gets used to the glare within seconds, and to the darkness after it as well.
    const { flash } = this;
    const quick = flash.light > this.used ? 2.2 : 1;
    this.used += (flash.light - this.used) * (1 - Math.exp(-dt / quick));
    flash.light /= 1 + 0.5 * this.used;
    const { way, light } = flash;
    this.scars.uFlash.value.set(way.x, way.y, way.z, Math.min(light, 14));
  }

  /**
   * Light of one fireball at the camera in suns. The handbook gives its greatest power as
   * 3.18 W^0.56 kilotons per second (7.85); a kiloton is 4.18e12 J, and the sun gives 1000 W/m².
   */
  private shine(b: Seen, glow: number, eye: Vec3): void {
    const away = Math.max(distance(b.at, eye), 100);
    const peak = brightest(b.kt);
    // First a short flash, then the long one that carries the heat.
    const t = b.age / peak;
    const pulse = 0.5 * Math.exp(-t * 14) + (2 * t * t) / (1 + t ** 4) + 0.01 * glow;
    const light = (1058 * b.kt ** 0.56 * pulse * Math.exp(-away / 60_000)) / (away / 1000) ** 2;
    if (light <= this.flash.light) return;
    this.flash.light = light;
    this.flash.way.set(b.at.x - eye.x, b.at.y - eye.y, b.at.z - eye.z).normalize();
  }

  private drop(p: Parts): void {
    this.group.remove(p.group);
    for (const m of [p.cloud, p.ball, p.shell]) (m.material as THREE.Material).dispose();
  }

  clear(): void {
    for (const p of this.parts.values()) this.drop(p);
    this.parts.clear();
  }
}
