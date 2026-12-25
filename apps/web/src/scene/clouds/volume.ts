import { CLOUD_EXTENT, CLOUD_EXTINCTION } from '@df3d/world';
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { HAZE_GLSL, type Air } from '../air/air.ts';
import { cloudNoise } from './noise.ts';
import type { CloudLayer } from './layer.ts';

/** How much work goes into the clouds. The shapes are the same at every level. */
export interface CloudQuality {
  /** Size of the cloud picture against the screen. */
  scale: number;
  steps: number;
  lightSteps: number;
  detail: boolean;
}

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Marches through the cloud layer up to what stands in front of it. */
export class CloudVolume {
  private readonly target: THREE.WebGLRenderTarget;
  private readonly smooth: THREE.WebGLRenderTarget;
  private readonly quad = new FullScreenQuad();
  private readonly march: THREE.ShaderMaterial;
  private readonly even: THREE.ShaderMaterial;
  private readonly blend: THREE.ShaderMaterial;
  private scale: number;

  constructor(layer: CloudLayer, air: Air, q: CloudQuality, depthGlsl: string) {
    this.scale = q.scale;
    // The noise is made for heaps of a kilometre or two; in taller ones it would lie in layers.
    const { base, top } = layer.field.weather;
    const stretch = Math.min(1, 2000 / (top - base));
    this.target = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
    });
    this.smooth = this.target.clone();
    this.march = new THREE.ShaderMaterial({
      glslVersion: null,
      uniforms: {
        ...air.uniforms,
        ...layer.uniforms,
        uNoise: { value: cloudNoise() },
        uDepth: { value: null },
        uEye: { value: new THREE.Vector3() },
        uCorner: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
        uForward: { value: new THREE.Vector3() },
        uClip: { value: new THREE.Vector2() },
      },
      vertexShader: VERTEX,
      depthTest: false,
      depthWrite: false,
      fragmentShader: /* glsl */ `
        precision highp sampler3D;
        varying vec2 vUv;
        uniform sampler3D uNoise;
        uniform sampler2D uDepth;
        uniform sampler2D uCloudMap;
        uniform vec2 uCloudHeights;
        uniform vec3 uEye;
        uniform vec3 uCorner[4];
        uniform vec3 uForward;
        uniform vec2 uClip;
        uniform vec3 uSunDir;
        uniform vec3 uSunLight;
        uniform vec3 uSkyAmbient;
        ${HAZE_GLSL}
        ${depthGlsl}
        const float ROUND = 12.74e6;
        const float STRETCH = ${stretch.toFixed(3)};
        const float LEAN = ${(1 - stretch).toFixed(3)};
        const float TILT = ${stretch < 1 ? '1.0' : '0.0'};

        /* Distances where the ray meets the shell at a height, over the curved Earth. */
        vec2 shell(float mu, float gap) {
          float a = (1.0 - mu * mu) / ROUND + 1e-12;
          float d = mu * mu - 4.0 * a * gap;
          if (d < 0.0) return vec2(-1.0);
          float s = sqrt(d);
          return vec2(-mu - s, -mu + s) / (2.0 * a);
        }
        float coarse(vec3 p, float level, out float h, out float tall) {
          h = (p.y - uCloudHeights.x) / (uCloudHeights.y - uCloudHeights.x);
          tall = textureLod(uCloudMap, p.xz / ${CLOUD_EXTENT.toFixed(1)} + 0.5, level).r;
          if (h <= 0.0 || h >= 1.0) return 0.0;
          return smoothstep(0.0, 0.22, tall - h * 0.94) * smoothstep(0.0, 0.07, h);
        }
        float density(vec3 p, float away, float level) {
          float h;
          float tall;
          float d = coarse(p, level, h, tall);
          if (d <= 0.0) return 0.0;
          /* Heaps on heaps: noise eats into the outside and leaves the core alone. */
          /* Layers of the noise must not lie level, or they show as stripes in a tall cloud. */
          float across = (p.x * 0.52 + p.z * 0.37) * TILT;
          p = vec3(p.x + p.y * LEAN, p.y * STRETCH + across, p.z + p.y * LEAN * 0.6);
          float n = 1.0 - texture(uNoise, p / 1270.0).r;
          float m = 1.0 - texture(uNoise, p / 420.0 + 0.37).r;
          n = mix(n, m, 0.38);
          ${q.detail ? 'if (away < 16000.0) n = mix(n, 1.0 - texture(uNoise, p / 131.0 + 0.71).r, 0.22 * (1.0 - away / 16000.0));' : ''}
          float bite = clamp(1.12 - n * 1.55, 0.0, 1.0) * mix(1.0, 0.72, h);
          return clamp((d - bite) / 0.32, 0.0, 1.0);
        }
        float towardsSun(vec3 p) {
          float sum = 0.0;
          float step_ = 45.0;
          vec3 q = p;
          for (int i = 0; i < ${q.lightSteps}; i++) {
            q += uSunDir * step_;
            float h;
            float tall;
            sum += coarse(q, 0.0, h, tall) * step_;
            step_ *= 1.9;
          }
          return sum * ${CLOUD_EXTINCTION};
        }
        float bayer(vec2 a) {
          a = floor(a);
          return fract(a.x * 0.5 + a.y * a.y * 0.75);
        }
        float hg(float c, float g) {
          return 0.0796 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
        }
        void main() {
          gl_FragColor = vec4(0.0);
          vec3 ray = mix(mix(uCorner[0], uCorner[1], vUv.x), mix(uCorner[2], uCorner[3], vUv.x), vUv.y);
          vec3 d = normalize(ray);
          float along = max(dot(d, uForward), 0.01);
          float limit = min(viewDistance(texture2D(uDepth, vUv).r) / along, 95000.0);

          vec2 low = shell(d.y, uEye.y - uCloudHeights.x);
          vec2 high = shell(d.y, uEye.y - uCloudHeights.y);
          float from;
          float to;
          if (uEye.y < uCloudHeights.x) {
            from = low.y;
            to = high.y;
          } else if (uEye.y > uCloudHeights.y) {
            if (high.x <= 0.0) return;
            from = high.x;
            to = low.x > 0.0 ? low.x : high.y;
          } else {
            from = 0.0;
            to = low.x > 0.0 ? low.x : high.y;
          }
          to = min(to, limit);
          if (from < 0.0 || to <= from) return;

          /* Every pixel of a 4 × 4 square starts elsewhere; the blending filter averages them. */
          float start = bayer(gl_FragCoord.xy * 0.5) * 0.25 + bayer(gl_FragCoord.xy) + 0.03125;
          float span = min(to - from, 42000.0);
          float base = max(span / ${q.steps.toFixed(1)}, 28.0);
          /* Steps of a few fixed lengths, counted from the eye: were they a little different in every
             line of the picture, a distant tower would be cut into slices. */
          if (TILT > 0.0) {
            base = exp2(ceil(log2(base) * 2.0) * 0.5);
            from = floor(from / base) * base;
          }
          float t = from + base * start;
          float c = dot(d, uSunDir);
          float phase1 = mix(hg(c, 0.72), hg(c, -0.22), 0.28);
          float phase2 = mix(hg(c, 0.36), hg(c, -0.11), 0.28);
          vec3 light = vec3(0.0);
          float through = 1.0;
          float mean = 0.0;
          float weight = 0.0;
          for (int i = 0; i < ${Math.round(q.steps * 1.6)}; i++) {
            if (t > to || through < 0.02) break;
            float step_ = max(base, t * 0.006);
            vec3 p = uEye + d * t;
            p.y += t * t * (1.0 - d.y * d.y) / ROUND;
            float s = density(p, t, clamp(log2(t / 9000.0), 0.0, 3.0));
            if (s > 0.004) {
              float tau = towardsSun(p);
              float h = (p.y - uCloudHeights.x) / (uCloudHeights.y - uCloudHeights.x);
              /* Light that was scattered several times goes deeper and forgets its direction. */
              float sun = exp(-tau) * phase1 + 0.55 * exp(-tau * 0.28) * phase2 + 0.32 * exp(-tau * 0.07) * 0.0796;
              float powder = 1.0 - 0.55 * exp(-s * 3.0);
              vec3 l = uSunLight * sun * powder * 3.3 + uSkyAmbient * (0.42 + 0.5 * h) * 0.95;
              float keep = exp(-s * ${CLOUD_EXTINCTION} * step_);
              float part = through * (1.0 - keep);
              light += l * part;
              mean += t * part;
              weight += part;
              through *= keep;
              t += step_;
            } else t += step_ * 1.6;
          }
          if (weight < 0.002) return;
          float alpha = 1.0 - through;
          vec4 air = hazeAt(vUv, mean / weight);
          gl_FragColor = vec4(light * air.a + air.rgb * alpha, alpha);
        }`,
    });
    this.even = new THREE.ShaderMaterial({
      uniforms: { uClouds: { value: this.target.texture }, uTexel: { value: new THREE.Vector2() } },
      vertexShader: VERTEX,
      depthTest: false,
      depthWrite: false,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D uClouds;
        uniform vec2 uTexel;
        void main() {
          /* Four reads between the pixels: the exact mean of the 4 × 4 square of starts. */
          gl_FragColor = 0.25 * (texture2D(uClouds, vUv + uTexel * vec2(-0.5, -0.5)) + texture2D(uClouds, vUv + uTexel * vec2(1.5, -0.5))
            + texture2D(uClouds, vUv + uTexel * vec2(-0.5, 1.5)) + texture2D(uClouds, vUv + uTexel * vec2(1.5, 1.5)));
        }`,
    });
    this.blend = new THREE.ShaderMaterial({
      uniforms: { uClouds: { value: this.smooth.texture }, uTexel: this.even.uniforms['uTexel']! },
      vertexShader: VERTEX,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D uClouds;
        uniform vec2 uTexel;
        void main() {
          /* The mean above lies half a pixel aside. Cubic weights hide the coarse pixels. */
          vec2 p = (vUv - uTexel * 0.5) / uTexel - 0.5;
          vec2 f = fract(p);
          p -= f;
          vec2 f2 = f * f;
          vec2 f3 = f2 * f;
          vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
          vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
          vec2 w3 = f3 / 6.0;
          vec2 w2 = 1.0 - w0 - w1 - w3;
          vec2 g0 = w0 + w1;
          vec2 g1 = w2 + w3;
          vec2 h0 = (p - 0.5 + w1 / g0) * uTexel;
          vec2 h1 = (p + 1.5 + w3 / g1) * uTexel;
          gl_FragColor = g0.y * (g0.x * texture2D(uClouds, h0) + g1.x * texture2D(uClouds, vec2(h1.x, h0.y)))
            + g1.y * (g0.x * texture2D(uClouds, vec2(h0.x, h1.y)) + g1.x * texture2D(uClouds, h1));
        }`,
    });
  }

  resize(width: number, height: number): void {
    const w = Math.max(4, Math.round(width * this.scale));
    const h = Math.max(4, Math.round(height * this.scale));
    this.target.setSize(w, h);
    this.smooth.setSize(w, h);
    this.even.uniforms['uTexel']!.value.set(1 / w, 1 / h);
  }

  /** Draws the clouds over `scene`, whose depth has been written to `depth`. */
  render(
    renderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
    scene: THREE.WebGLRenderTarget,
    depth: THREE.Texture,
  ): void {
    const u = this.march.uniforms;
    u['uDepth']!.value = depth;
    u['uEye']!.value.copy(camera.position);
    u['uClip']!.value.set(camera.near, camera.far);
    camera.getWorldDirection(u['uForward']!.value);
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    (u['uCorner']!.value as THREE.Vector3[]).forEach((c, i) => {
      c.set((i & 1 ? 1 : -1) * tan * camera.aspect, (i & 2 ? 1 : -1) * tan, -1);
      c.applyQuaternion(camera.quaternion);
    });
    renderer.setRenderTarget(this.target);
    this.quad.material = this.march;
    this.quad.render(renderer);
    renderer.setRenderTarget(this.smooth);
    this.quad.material = this.even;
    this.quad.render(renderer);
    renderer.setRenderTarget(scene);
    this.quad.material = this.blend;
    this.quad.render(renderer);
  }

  dispose(): void {
    this.target.dispose();
    this.smooth.dispose();
    this.even.dispose();
    (this.march.uniforms['uNoise']!.value as THREE.Texture).dispose();
    this.march.dispose();
    this.blend.dispose();
  }
}
