import type { Vec3 } from '@df3d/shared';
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { AIR_GLSL, glowTable, SUNLIGHT, sunTable, sunThrough } from './atmosphere.ts';

/** Slices of the haze volume, laid side by side in one texture. */
const SLICES = 32;
const TILE = 32;
/** Distance of the last slice (m). */
const FAR = 120_000;

const QUAD = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Reading the haze and the sky; part of every shader that draws something in the world. */
export const HAZE_GLSL = /* glsl */ `
uniform sampler2D uHazeVolume;
uniform sampler2D uSkyView;
uniform vec2 uPixel;
vec4 hazeSlice(vec2 uv, float k) {
  float x = clamp(uv.x * ${TILE}.0, 0.5, ${TILE - 0.5}) / ${TILE}.0;
  return texture2D(uHazeVolume, vec2((k + x) / ${SLICES}.0, uv.y));
}
/* What the air adds (rgb) and leaves (a) on the way to a point this far (m). */
vec4 hazeAt(vec2 uv, float distance) {
  float w = sqrt(clamp(distance / ${FAR.toFixed(1)}, 0.0, 1.0)) * ${SLICES}.0;
  float k = w - 1.0;
  if (k < 0.0) return mix(vec4(0.0, 0.0, 0.0, 1.0), hazeSlice(uv, 0.0), w * w);
  float i = min(floor(k), ${SLICES - 2}.0);
  return mix(hazeSlice(uv, i), hazeSlice(uv, i + 1.0), min(k - i, 1.0));
}
vec3 skyLight(vec3 d) {
  float v = asin(clamp(d.y, -1.0, 1.0)) / 1.5707963;
  return texture2D(uSkyView, vec2(atan(d.z, d.x) / 6.2831853 + 0.5, 0.5 + 0.5 * sign(v) * sqrt(abs(v)))).rgb;
}
`;

export interface AirUniforms {
  uHazeVolume: { value: THREE.Texture | null };
  uSkyView: { value: THREE.Texture | null };
  uPixel: { value: THREE.Vector2 };
  uSunDir: { value: THREE.Vector3 };
  /** Colour of direct sunlight near the ground. */
  uSunLight: { value: THREE.Color };
  /** Mean light of the upper half of the sky. */
  uSkyAmbient: { value: THREE.Color };
}

/** Owns the light of the sky: small textures that all materials read. */
export class Air {
  readonly uniforms: AirUniforms = {
    uHazeVolume: { value: null },
    uSkyView: { value: null },
    uPixel: { value: new THREE.Vector2(1, 1) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunLight: { value: new THREE.Color() },
    uSkyAmbient: { value: new THREE.Color() },
  };
  /** The dome behind everything. */
  readonly dome: THREE.Mesh;
  private readonly sky = target(256, 144);
  private readonly haze = target(SLICES * TILE, TILE);
  private readonly quad = new FullScreenQuad();
  private readonly inner = {
    uSunTable: { value: null as THREE.Texture | null },
    uGlowTable: { value: null as THREE.Texture | null },
    uSunDir: this.uniforms.uSunDir,
    uHaze: { value: 1 },
    uEyeHeight: { value: 1 },
    uCorner: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
  };
  private readonly skyPass: THREE.ShaderMaterial;
  private readonly hazePass: THREE.ShaderMaterial;
  private drawnFor = { height: NaN, version: -1 };
  private version = 0;

  constructor() {
    this.sky.texture.wrapS = THREE.RepeatWrapping;
    this.uniforms.uSkyView.value = this.sky.texture;
    this.uniforms.uHazeVolume.value = this.haze.texture;
    this.skyPass = new THREE.ShaderMaterial({
      uniforms: this.inner,
      vertexShader: QUAD,
      depthTest: false,
      depthWrite: false,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        ${AIR_GLSL}
        void main() {
          float a = (vUv.x - 0.5) * 6.2831853;
          float v = vUv.y * 2.0 - 1.0;
          float e = sign(v) * v * v * 1.5707963;
          vec3 d = vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a));
          vec2 end = airReach(uEyeHeight, d.y);
          vec4 l = airAlong(d, end.x, 36);
          /* below the horizon the sea goes on */
          l.rgb += end.y * l.a * vec3(0.01, 0.03, 0.05) * max(uSunDir.y, 0.0) * ${SUNLIGHT.toFixed(1)};
          gl_FragColor = vec4(l.rgb, 1.0);
        }`,
    });
    this.hazePass = new THREE.ShaderMaterial({
      uniforms: this.inner,
      vertexShader: QUAD,
      depthTest: false,
      depthWrite: false,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform vec3 uCorner[4];
        ${AIR_GLSL}
        void main() {
          float x = vUv.x * ${SLICES}.0;
          float k = floor(x);
          vec2 uv = vec2(fract(x), vUv.y);
          vec3 d = normalize(mix(mix(uCorner[0], uCorner[1], uv.x), mix(uCorner[2], uCorner[3], uv.x), uv.y));
          float share = (k + 1.0) / ${SLICES}.0;
          float to = share * share * ${(FAR / 1000).toFixed(1)};
          to = min(to, airReach(uEyeHeight, d.y).x + 6.0);
          gl_FragColor = airAlong(d, to, 6 + int(k * 0.4));
        }`,
    });
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 16),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms as unknown as Record<string, THREE.IUniform>,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vDir;
          uniform vec3 uSunDir;
          uniform vec3 uSunLight;
          ${HAZE_GLSL}
          void main() {
            vec3 d = normalize(vDir);
            float s = dot(d, uSunDir);
            vec3 c = skyLight(d);
            /* the disc, and the glare around it that every lens and eye adds */
            c += uSunLight * (60.0 * smoothstep(0.999955, 0.99998, s) + 0.35 * pow(max(s, 0.0), 1800.0) + 0.02 * pow(max(s, 0.0), 90.0));
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
  }

  /** New weather or time of day. */
  set(sun: Vec3, haze: number): void {
    this.inner.uSunTable.value?.dispose();
    this.inner.uGlowTable.value?.dispose();
    this.inner.uSunTable.value = sunTable(haze);
    this.inner.uGlowTable.value = glowTable(haze);
    this.inner.uHaze.value = haze;
    this.uniforms.uSunDir.value.set(sun.x, sun.y, sun.z).normalize();
    this.version++;
  }

  /** The graphics card has forgotten everything: the sky is worked out again. */
  redraw(): void {
    this.version++;
  }

  /** Direct sunlight at a height in metres. */
  sunlight(height: number, out = new THREE.Color()): THREE.Color {
    const [r, g, b] = sunThrough(
      Math.max(height, 1) / 1000,
      this.uniforms.uSunDir.value.y,
      this.inner.uHaze.value,
    );
    return out.setRGB(r * SUNLIGHT, g * SUNLIGHT, b * SUNLIGHT, THREE.LinearSRGBColorSpace);
  }

  /** Works out sky and haze for the place and direction of the camera. */
  update(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera): void {
    const height = Math.max(camera.position.y, 2) / 1000;
    this.inner.uEyeHeight.value = height;
    renderer.getDrawingBufferSize(this.uniforms.uPixel.value);
    const { x, y } = this.uniforms.uPixel.value;
    this.uniforms.uPixel.value.set(1 / x, 1 / y);
    const before = renderer.getRenderTarget();
    const moved = Math.abs(height - this.drawnFor.height) > 0.02 * height;
    if (moved || this.version !== this.drawnFor.version) {
      this.drawnFor = { height, version: this.version };
      this.sunlight(200, this.uniforms.uSunLight.value);
      this.draw(renderer, this.skyPass, this.sky);
      this.measure(renderer);
    }
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    this.inner.uCorner.value.forEach((c, i) => {
      c.set((i & 1 ? 1 : -1) * tan * camera.aspect, (i & 2 ? 1 : -1) * tan, -1);
      c.applyQuaternion(camera.quaternion);
    });
    this.draw(renderer, this.hazePass, this.haze);
    renderer.setRenderTarget(before);
  }

  private draw(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget): void {
    this.quad.material = m;
    r.setRenderTarget(t);
    this.quad.render(r);
  }

  /** Mean light of the sky, read back from a coarse grid of directions. */
  private measure(renderer: THREE.WebGLRenderer): void {
    const w = this.sky.width;
    const h = this.sky.height;
    const row = new Uint16Array(w * 4);
    const sum = [0, 0, 0];
    let weight = 0;
    for (const e of [0.15, 0.45, 0.8, 1.15]) {
      const v = 0.5 + 0.5 * Math.sqrt(e / (Math.PI / 2));
      renderer.readRenderTargetPixels(this.sky, 0, Math.floor(v * h), w, 1, row);
      const k = Math.cos(e) * Math.sin(e);
      for (let i = 0; i < w; i += 8)
        for (const c of [0, 1, 2]) sum[c]! += THREE.DataUtils.fromHalfFloat(row[i * 4 + c]!) * k;
      weight += (w / 8) * k;
    }
    const [r, g, b] = sum.map((v) => v / weight);
    this.uniforms.uSkyAmbient.value.setRGB(r!, g!, b!, THREE.LinearSRGBColorSpace);
  }
}

function target(w: number, h: number): THREE.WebGLRenderTarget {
  return new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    generateMipmaps: false,
  });
}
