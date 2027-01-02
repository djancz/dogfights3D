import type { Land } from '@df3d/world';
import * as THREE from 'three';
import { HAZE_GLSL, type Air } from '../air/air.ts';
import { SCAR_GLSL, type ScarUniforms } from '../effects/blasts.ts';
import type { CloudLayer } from '../clouds/layer.ts';
import type { PlaneView } from '../../game/session.ts';
import { craterTexture } from './craters.ts';
import { frontTexture } from './front-texture.ts';
import { groundGlsl, STRIPS } from './ground-glsl.ts';
import { landTextures, waveTexture } from './land-textures.ts';
import { linesOf, linesTexture } from './lines.ts';
import { Shades, SHADES_GLSL } from './shades.ts';

/** Quads along the side of a patch. */
const GRID = 32;
const FINEST = 5;
const LEVELS = 8;
/** A patch is split while the camera is closer than this many of its sides. */
const DETAIL = 1.9;
const MOST = 700;

/**
 * Land and sea in one draw call. A quadtree picks square patches, small near the camera and
 * large far away; every patch is the same grid, lifted by the height texture. Vertices slide
 * onto the coarser grid before a patch changes its size, so nothing pops and nothing gapes.
 */
export class Terrain {
  readonly mesh: THREE.Mesh;
  readonly uniforms: Record<string, THREE.IUniform>;
  private readonly patches: THREE.InstancedBufferAttribute;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly frustum = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private readonly box = new THREE.Box3();
  private readonly half: number;
  private readonly root: number;
  private readonly levels: number;
  private readonly highest: number;
  private readonly shades = new Shades();
  private count = 0;

  constructor(land: Land, air: Air, clouds: CloudLayer, scars: ScarUniforms) {
    const { spec } = land;
    this.half = Math.max(land.halfWidth, land.halfDepth);
    // A map that is larger than the others needs more levels above.
    this.levels = LEVELS + 2 + (this.half > 100_000 ? 2 : 0);
    this.highest = land.heights.reduce((m, h) => Math.max(m, h), 0) + 5;
    this.root = FINEST * GRID * 2 ** this.levels;
    const t = landTextures(land);
    const lines = linesOf(spec);
    this.uniforms = {
      ...air.uniforms,
      ...clouds.uniforms,
      ...this.shades.uniforms,
      ...scars,
      ...strips(land),
      ...(spec.front && {
        ...frontTexture(spec, spec.front),
        uCraters: { value: craterTexture() },
      }),
      ...(lines && linesTexture(lines)),
      uHeights: { value: t.heights },
      uShape: { value: t.shape },
      uCover: { value: t.cover },
      uWaves: { value: waveTexture() },
      uSize: { value: new THREE.Vector2(spec.columns, spec.rows) },
      uSpacing: { value: spec.spacing },
      uTime: { value: 0 },
      uEye: { value: new THREE.Vector3() },
    };

    const g = this.geometry;
    const p: number[] = [];
    const index: number[] = [];
    for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) p.push(i, 0, j);
    for (let j = 0; j < GRID; j++)
      for (let i = 0; i < GRID; i++) {
        const a = j * (GRID + 1) + i;
        const b = a + GRID + 1;
        // Alternating diagonals: slopes look the same in every direction.
        if ((i + j) & 1) index.push(a, b, a + 1, a + 1, b, b + 1);
        else index.push(a, b, b + 1, a, b + 1, a + 1);
      }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(index);
    this.patches = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
    this.patches.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPatch', this.patches);

    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        defines: spec.modern ? { MODERN: '' } : {},
        vertexShader: VERTEX,
        fragmentShader: /* glsl */ `
          #include <common>
          #include <logdepthbuf_pars_fragment>
          ${HAZE_GLSL}
          ${clouds.glsl}
          ${groundGlsl(spec)}
          ${SCAR_GLSL}
          ${SHADES_GLSL}
          ${FRAGMENT}`,
      }),
    );
    this.mesh.frustumCulled = false;
  }

  update(camera: THREE.PerspectiveCamera, time: number, planes: readonly PlaneView[]): void {
    this.shades.update(planes, camera.position);
    this.uniforms['uTime']!.value = time;
    this.uniforms['uEye']!.value.copy(camera.position);
    this.frustum.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      camera.coordinateSystem,
      camera.reversedDepth,
    );
    this.count = 0;
    const r = this.root / 2;
    this.split(-r, -r, this.root, this.levels, camera.position);
    this.geometry.instanceCount = this.count;
    this.patches.clearUpdateRanges();
    this.patches.addUpdateRange(0, this.count * 4);
    this.patches.needsUpdate = true;
  }

  dispose(): void {
    for (const name of ['uHeights', 'uShape', 'uCover', 'uWaves', 'uFront', 'uCraters', 'uLines'])
      (this.uniforms[name]?.value as THREE.Texture | undefined)?.dispose();
    this.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }

  private split(x: number, z: number, side: number, level: number, eye: THREE.Vector3): void {
    const far = Math.max(
      Math.abs(eye.x - (x + side / 2)) - side / 2,
      Math.abs(eye.z - (z + side / 2)) - side / 2,
      0,
    );
    const inside = Math.abs(x + side / 2) - side / 2 < this.half * 3;
    if (!inside || far > 230_000) return;
    // Curvature lowers distant land; leave room for it.
    this.box.min.set(x, (far + side) ** 2 / -12.7e6 - 5, z);
    this.box.max.set(x + side, this.highest, z + side);
    if (!this.frustum.intersectsBox(this.box)) return;
    const distance = Math.hypot(far, Math.max(eye.y - this.highest, 0));
    if (level > 0 && distance < side * DETAIL) {
      const s = side / 2;
      for (const [i, j] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ] as const)
        this.split(x + i * s, z + j * s, s, level - 1, eye);
      return;
    }
    if (this.count < MOST) this.patches.setXYZW(this.count++, x, z, side / GRID, side);
  }
}

/** Middle, direction and half size of the airfields for the shader. */
function strips(land: Land): Record<string, THREE.IUniform> {
  const { fields } = land;
  if (fields.length > STRIPS) throw new Error(`more than ${STRIPS} airfields`);
  return {
    uStrips: {
      value: Array.from({ length: STRIPS }, (_, i) => {
        const f = fields[i];
        return f
          ? new THREE.Vector4(f.x, f.z, Math.sin(f.heading), Math.cos(f.heading))
          : new THREE.Vector4(1e7, 1e7, 0, 1);
      }),
    },
    uStripSize: {
      value: Array.from({ length: STRIPS }, (_, i) => {
        const f = fields[i];
        return new THREE.Vector3(
          (f?.width ?? 1) / 2,
          (f?.length ?? 1) / 2,
          f?.surface === 'gravel' ? 1 : f?.surface === 'concrete' ? 2 : 0,
        );
      }),
    },
  };
}

const VERTEX = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform sampler2D uHeights;
uniform vec2 uSize;
uniform float uSpacing;
uniform vec3 uEye;
attribute vec4 aPatch;
varying vec3 vWorld;
varying float vHeight;
varying float vDistance;
/* Beyond its edges the map goes on mirrored. */
float texelHeight(vec2 i) {
  vec2 n = uSize - 1.0;
  vec2 t = mod(i, 2.0 * n);
  t = n - abs(t - n);
  return texelFetch(uHeights, ivec2(t + 0.5), 0).r;
}
#ifdef MODERN
uniform vec4 uStrips[${STRIPS}];
uniform vec3 uStripSize[${STRIPS}];
/* 0 on an airfield, where the ground has to be as level as the wheels find it. */
float rough(vec2 p) {
  float r = 1.0;
  for (int i = 0; i < ${STRIPS}; i++) {
    vec2 d = p - uStrips[i].xy;
    vec2 q = vec2(d.x * uStrips[i].w + d.y * uStrips[i].z, d.x * uStrips[i].z - d.y * uStrips[i].w);
    vec2 out_ = abs(q) - uStripSize[i].xy;
    r = min(r, smoothstep(65.0, 200.0, max(out_.x, out_.y)));
  }
  return r;
}
#endif
float heightAt(vec2 p) {
  vec2 u = p / uSpacing + (uSize - 1.0) * 0.5;
  vec2 i = floor(u);
  vec2 f = u - i;
  /* Rounded between the samples, so cliffs and valleys do not show their triangles. */
  vec2 s = f * f * (3.0 - 2.0 * f);
#ifdef MODERN
  f = mix(f, s, 0.65 * rough(p));
#else
  f = mix(f, s, 0.65);
#endif
  return mix(mix(texelHeight(i), texelHeight(i + vec2(1, 0)), f.x), mix(texelHeight(i + vec2(0, 1)), texelHeight(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 grid = position.xz;
  vec2 p = aPatch.xy + grid * aPatch.z;
  float away = distance(vec3(p.x, 0.0, p.y), vec3(uEye.x, max(uEye.y - 200.0, 0.0), uEye.z));
  float reach = aPatch.w * ${DETAIL.toFixed(2)} * 2.0;
  float slide = smoothstep(0.62, 0.95, away / reach);
  p -= mod(grid, 2.0) * aPatch.z * slide;
  float h = heightAt(p);
  vWorld = vec3(p.x, h, p.y);
  vHeight = h;
  vec3 q = vWorld;
  float flat_ = distance(p, uEye.xz);
  q.y -= flat_ * flat_ / 12.74e6;
  vec4 mv = viewMatrix * vec4(q, 1.0);
  vDistance = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uShape;
uniform sampler2D uCover;
uniform sampler2D uWaves;
uniform vec2 uSize;
uniform float uSpacing;
uniform vec3 uEye;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunLight;
uniform vec3 uSkyAmbient;
varying vec3 vWorld;
varying float vHeight;
varying float vDistance;

/* Three scales, each turned and bent by a slow noise, so that no pattern repeats in sight. */
vec2 waves(vec2 p) {
  vec2 w = 9.0 * vec2(vnoise(p / 83.0), vnoise(p / 83.0 + 31.0));
  mat2 r1 = mat2(0.866, 0.5, -0.5, 0.866);
  mat2 r2 = mat2(0.292, -0.956, 0.956, 0.292);
  vec2 a = texture2D(uWaves, (r1 * p + w) / 53.0 + uTime * vec2(0.013, 0.008)).xy;
  vec2 b = texture2D(uWaves, (r2 * p + w * 5.0) / 211.0 - uTime * vec2(0.005, 0.007)).xy;
  vec2 c = texture2D(uWaves, (p + w * 21.0) / 1610.0 + uTime * vec2(0.001, -0.001)).xy;
  return ((a - 0.502) * r1 * 0.5 + (b - 0.502) * r2 * 0.36 + (c - 0.502) * 0.14)
    * (0.75 + 0.5 * vnoise(p / 700.0 + uTime * 0.01));
}

vec3 sea(vec3 v, float shallow, float river, float shade) {
  /* Waves too small to be seen one by one make the surface rough instead. */
  float far_ = smoothstep(300.0, 9000.0, vDistance);
  vec2 s = waves(vWorld.xz) * mix(0.42, 0.1, far_);
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
  float rough = mix(0.13, 0.3, far_);
  float nv = max(dot(n, v), 0.02);
  float fresnel = 0.02 + 0.98 * pow(1.0 - nv, 5.0) * (1.0 - 0.55 * rough);
  vec3 r = reflect(-v, n);
  r.y = abs(r.y) + rough * 0.25;
  vec3 mirrored = skyLight(normalize(r));
  vec3 deep = mix(mix(SEA_DEEP, SEA_SHALLOW, shallow), RIVER, river);
  vec3 body = deep * (uSunLight * max(uSunDir.y, 0.0) * shade * 0.6 + uSkyAmbient * 2.2);
  /* sun glitter */
  vec3 h = normalize(v + uSunDir);
  float nh = max(dot(n, h), 0.0);
  float a2 = rough * rough * rough * rough;
  float d = a2 / (3.1416 * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));
  float f = 0.02 + 0.98 * pow(1.0 - max(dot(v, h), 0.0), 5.0);
  vec3 glint = uSunLight * shade * min(d * f * 0.25 / max(nv, 0.12), 60.0) * max(uSunDir.y, 0.0);
  return mix(body, mirrored, fresnel) + glint;
}

#ifdef MODERN
vec4 coverOf(vec2 p) { return textureLod(uCover, (p / uSpacing + uSize * 0.5) / uSize, 1.0); }
#endif

void main() {
  #include <logdepthbuf_fragment>
#ifdef MODERN
  footX = dFdx(vWorld.xz);
  footY = dFdy(vWorld.xz);
#endif
  vec2 uv = (vWorld.xz / uSpacing + uSize * 0.5) / uSize;
  vec4 shape = texture2D(uShape, uv);
  vec3 v = normalize(uEye - vWorld);
  float shade = cloudShade(vWorld) * craftShade(vWorld, uSunDir);
  float px = max(length(dFdx(vWorld.xz)), length(dFdy(vWorld.xz)));
  vec3 n = vec3(shape.x * 2.0 - 1.004, 0.0, shape.y * 2.0 - 1.004);
  n.y = sqrt(max(0.02, 1.0 - dot(n.xz, n.xz)));

  float ragged = px < 60.0 ? (vnoise(vWorld.xz / 19.0) - 0.5) * 0.1 : 0.0;
  float wet = smoothstep(0.49, 0.53, shape.z + ragged);
#if !defined(MODERN) && !defined(PADDIES) && !defined(ARCTIC)
  wet *= 1.0 - smoothstep(0.7, 1.6, vHeight);
#endif
  vec3 c = vec3(0.0);
  if (wet < 0.999) {
    Ground g = groundAt(vWorld.xz, n, vHeight, texture2D(uCover, uv), shape.w, px);
    g.albedo = scarred(vWorld.xz, g.albedo, px);
    vec3 m = normalize(vec3(n.x + g.bump.x, n.y, n.z + g.bump.y));
    float sun = max(dot(m, uSunDir), 0.0);
    c = g.albedo * (uSunLight * sun * shade * 0.3183 + uSkyAmbient * (0.55 + 0.45 * m.y));
    c += g.albedo * uFlash.w * vec3(3.8, 3.6, 3.3) * (0.15 + 0.85 * max(dot(m, uFlash.xyz), 0.0));
#ifdef FRONT
    if (g.pool > 0.01) {
      vec3 half_ = normalize(v + uSunDir);
      float glint = pow(max(dot(n, half_), 0.0), 110.0);
      float sky = 0.2 + 0.8 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
      c += g.pool * (uSkyAmbient * sky * 0.16 + uSunLight * shade * glint * 0.055);
    }
#endif
  }
  if (wet > 0.001) {
    float shallow = 1.0 - smoothstep(0.55, 0.98, shape.w);
    float river = RIVERS * (1.0 - smoothstep(0.1, 0.34, shape.w));
    vec3 s = sea(v, shallow * 0.75, river, shade);
    /* surf */
    float line = shape.z + ragged * 0.6 + 0.025 * sin(uTime * 0.6 + vWorld.x * 0.02);
    float foam = smoothstep(0.62, 0.55, line) * (0.45 + 0.55 * vnoise(vWorld.xz / 5.0 + uTime * 0.2));
#if defined(PADDIES) || defined(ARCTIC)
    /* Tides without surf, and lakes high above the sea. */
    foam *= 0.25 * (1.0 - smoothstep(0.7, 1.6, vHeight));
#endif
    s = mix(s, vec3(0.75) * (uSunLight * max(uSunDir.y, 0.0) * shade * 0.3183 + uSkyAmbient), foam * 0.8 * (1.0 - river) * (1.0 - smoothstep(30.0, 110.0, px)));
    c = mix(c, s, wet);
  }
  vec4 air = hazeAt(gl_FragCoord.xy * uPixel, vDistance);
  gl_FragColor = vec4(c * air.a + air.rgb, 1.0);
}`;
