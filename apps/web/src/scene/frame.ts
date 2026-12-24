import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

/** How depth is stored: reversed where the graphics card can, logarithmic elsewhere. */
export type DepthMode = 'reversed' | 'logarithmic';

/** `viewDistance(depth)`: distance along the view axis of a stored depth; needs `uClip`. */
export const depthGlsl = (mode: DepthMode): string =>
  mode === 'reversed'
    ? /* glsl */ `float viewDistance(float d) { return uClip.x * uClip.y / (d * (uClip.y - uClip.x) + uClip.x); }`
    : /* glsl */ `float viewDistance(float d) { return exp2(d * log2(uClip.y + 1.0)) - 1.0; }`;

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const GLARE_LEVELS = 5;

export interface FrameOptions {
  samples: number;
  glare: boolean;
  fxaa: boolean;
}

/** The picture in the making: a target with the full range of light, glare and film. */
export class Frame {
  main: THREE.WebGLRenderTarget;
  private readonly quad = new FullScreenQuad();
  private readonly glare: THREE.WebGLRenderTarget[];
  private readonly shown: THREE.WebGLRenderTarget;
  private readonly down: THREE.ShaderMaterial;
  private readonly up: THREE.ShaderMaterial;
  private readonly film: THREE.ShaderMaterial;
  private readonly fxaa: THREE.ShaderMaterial;
  private readonly options: FrameOptions;

  constructor(options: FrameOptions) {
    this.options = options;
    this.main = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      samples: options.samples,
      depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType),
    });
    const light = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    this.glare = Array.from(
      { length: GLARE_LEVELS },
      () => new THREE.WebGLRenderTarget(4, 4, light),
    );
    this.shown = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    const make = (
      fragmentShader: string,
      uniforms: Record<string, THREE.IUniform>,
      more: THREE.ShaderMaterialParameters = {},
    ): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: VERTEX,
        fragmentShader,
        depthTest: false,
        depthWrite: false,
        ...more,
      });
    this.down = make(
      /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D uFrom;
        uniform vec2 uTexel;
        uniform float uFirst;
        vec3 at(float x, float y) {
          vec3 c = min(texture2D(uFrom, vUv + uTexel * vec2(x, y)).rgb, vec3(60.0));
          /* single bright pixels must not flicker through the whole glare */
          return uFirst > 0.5 ? c / (1.0 + dot(c, vec3(0.05))) : c;
        }
        void main() {
          vec3 c = at(0.0, 0.0) * 0.25 + (at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0)) * 0.125
            + (at(-2.0, 0.0) + at(2.0, 0.0) + at(0.0, -2.0) + at(0.0, 2.0)) * 0.0625;
          gl_FragColor = vec4(c, 1.0);
        }`,
      {
        uFrom: { value: null },
        uTexel: { value: new THREE.Vector2() },
        uFirst: { value: 0 },
      },
    );
    this.up = make(
      /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D uFrom;
        uniform vec2 uTexel;
        void main() {
          vec3 c = texture2D(uFrom, vUv).rgb * 4.0;
          for (int i = 0; i < 4; i++) {
            vec2 d = i < 2 ? vec2(float(i) * 2.0 - 1.0, 0.0) : vec2(0.0, float(i) * 2.0 - 5.0);
            c += texture2D(uFrom, vUv + d * uTexel).rgb * 2.0;
          }
          c += texture2D(uFrom, vUv + uTexel).rgb + texture2D(uFrom, vUv - uTexel).rgb
            + texture2D(uFrom, vUv + uTexel * vec2(1.0, -1.0)).rgb + texture2D(uFrom, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
          gl_FragColor = vec4(c / 16.0, 1.0);
        }`,
      { uFrom: { value: null }, uTexel: { value: new THREE.Vector2() } },
      { blending: THREE.AdditiveBlending, transparent: true },
    );
    this.film = make(
      /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D uScene;
        uniform sampler2D uGlare;
        uniform float uGlareShare;
        uniform float uExposure;
        void main() {
          vec3 c = texture2D(uScene, vUv).rgb;
          c = mix(c, texture2D(uGlare, vUv).rgb / ${GLARE_LEVELS}.0, uGlareShare);
          vec2 q = vUv - 0.5;
          c *= uExposure * (1.0 - 0.28 * dot(q, q));
          gl_FragColor = vec4(c, 1.0);
          gl_FragColor.rgb = AgXToneMapping(gl_FragColor.rgb);
          /* the curve is made for soft highlights; put some colour and contrast back */
          vec3 g = vec3(dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
          gl_FragColor.rgb = max(mix(g, gl_FragColor.rgb, 1.22), 0.0);
          gl_FragColor.rgb = pow(gl_FragColor.rgb, vec3(1.08));
          gl_FragColor = sRGBTransferOETF(gl_FragColor);
        }`,
      {
        uScene: { value: null },
        uGlare: { value: null },
        uGlareShare: { value: 0.06 },
        uExposure: { value: 1 },
        toneMappingExposure: { value: 1 },
      },
    );
    this.film.defines = { TONE_MAPPING: '' };
    this.film.fragmentShader = `#include <tonemapping_pars_fragment>\n${this.film.fragmentShader}`;
    this.fxaa = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(FXAAShader.uniforms),
      vertexShader: FXAAShader.vertexShader,
      fragmentShader: FXAAShader.fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
  }

  get depth(): THREE.Texture {
    return this.main.depthTexture!;
  }

  resize(width: number, height: number): void {
    this.main.setSize(width, height);
    this.shown.setSize(width, height);
    this.glare.forEach((t, i) =>
      t.setSize(Math.max(2, width >> (i + 1)), Math.max(2, height >> (i + 1))),
    );
    this.fxaa.uniforms['resolution']!.value.set(1 / width, 1 / height);
  }

  /** Glare, exposure and film curve; writes to the screen. */
  develop(renderer: THREE.WebGLRenderer, exposure: number): void {
    const { quad, glare, down, up, film } = this;
    film.uniforms['uGlareShare']!.value = this.options.glare ? 0.06 : 0;
    if (this.options.glare) {
      let from: THREE.WebGLRenderTarget = this.main;
      glare.forEach((to, i) => {
        down.uniforms['uFrom']!.value = from.texture;
        down.uniforms['uTexel']!.value.set(1 / from.width, 1 / from.height);
        down.uniforms['uFirst']!.value = i === 0 ? 1 : 0;
        this.pass(renderer, down, to);
        from = to;
      });
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      for (let i = GLARE_LEVELS - 1; i > 0; i--) {
        up.uniforms['uFrom']!.value = glare[i]!.texture;
        up.uniforms['uTexel']!.value.set(1 / glare[i]!.width, 1 / glare[i]!.height);
        this.pass(renderer, up, glare[i - 1]!);
      }
      renderer.autoClear = clear;
    }
    film.uniforms['uScene']!.value = this.main.texture;
    film.uniforms['uGlare']!.value = glare[0]!.texture;
    film.uniforms['uExposure']!.value = exposure;
    this.pass(renderer, film, this.options.fxaa ? this.shown : null);
    if (this.options.fxaa) {
      this.fxaa.uniforms['tDiffuse']!.value = this.shown.texture;
      this.pass(renderer, this.fxaa, null);
    }
    quad.material = film;
  }

  private pass(
    renderer: THREE.WebGLRenderer,
    material: THREE.ShaderMaterial,
    to: THREE.WebGLRenderTarget | null,
  ): void {
    this.quad.material = material;
    renderer.setRenderTarget(to);
    this.quad.render(renderer);
  }

  dispose(): void {
    this.main.dispose();
    this.shown.dispose();
    for (const t of this.glare) t.dispose();
    for (const m of [this.down, this.up, this.film, this.fxaa]) m.dispose();
  }
}
