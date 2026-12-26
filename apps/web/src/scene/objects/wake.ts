import * as THREE from 'three';
import { HAZE_GLSL, type Air } from '../air/air.ts';

/** White water behind a ship: a flat sheet, `uv.y` runs from the stern backwards. */
export function wakeMaterial(air: Air): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...air.uniforms, uTime: { value: 0 } } as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec2 vUv;
        varying float vAway;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          float away = length(mv.xyz);
          mv.xyz -= (viewMatrix * vec4(0.0, away * away / 12.74e6, 0.0, 0.0)).xyz;
          vAway = away;
          gl_Position = projectionMatrix * mv;
          #include <logdepthbuf_vertex>
        }`,
    fragmentShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunLight;
        uniform vec3 uSkyAmbient;
        varying vec2 vUv;
        varying float vAway;
        ${HAZE_GLSL}
        float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float n(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          #include <logdepthbuf_fragment>
          float back = vUv.y;
          float side = abs(vUv.x - 0.5) * 2.0;
          float spread = 0.16 + 0.8 * back;
          float arms = smoothstep(0.14, 0.0, abs(side - spread)) * (1.0 - back);
          float trail = smoothstep(0.17 + 0.1 * back, 0.0, side) * pow(1.0 - back, 0.7);
          float rough = n(vec2(vUv.x * 26.0, vUv.y * 90.0 - uTime * 0.6)) * 0.6 + n(vec2(vUv.x * 70.0, vUv.y * 240.0 - uTime)) * 0.4;
          float a = clamp((arms * 0.75 + trail) * (0.25 + 1.1 * rough), 0.0, 0.92);
          // It rises out of the water beside the hull, without an edge.
          a *= smoothstep(0.0, 0.03, back);
          vec3 c = vec3(0.8) * (uSunLight * max(uSunDir.y, 0.0) * 0.3183 + uSkyAmbient);
          vec4 air = hazeAt(gl_FragCoord.xy * uPixel, vAway);
          gl_FragColor = vec4(c * air.a + air.rgb, a);
        }`,
  });
}
