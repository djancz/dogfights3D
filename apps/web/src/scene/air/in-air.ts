import * as THREE from 'three';
import { HAZE_GLSL, type Air } from './air.ts';

/** What stands between one object and the camera or the sun; one set per aircraft. */
export interface Veil {
  /** Share of the object still seen through the clouds in front of it. */
  uClearView: { value: number };
  /** Share of sunlight that reaches it. */
  uSunShare: { value: number };
}

export const createVeil = (): Veil => ({ uClearView: { value: 1 }, uSunShare: { value: 1 } });

/**
 * Makes a standard material part of the world's air: haze and distance colour it, clouds
 * dim its sun and can hide it.
 */
export function inAir<T extends THREE.Material>(
  material: T,
  air: Air,
  veil: Veil,
  /** Tells apart materials whose shaders differ in other ways. */
  kind = '',
): T {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, air.uniforms, veil);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uClearView;
        uniform float uSunShare;
        uniform vec3 uSkyAmbient;
        ${HAZE_GLSL}`,
      )
      .replace(
        '#include <lights_fragment_begin>',
        THREE.ShaderChunk.lights_fragment_begin.replace(
          'getDirectionalLightInfo( directionalLight, directLight );',
          'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= uSunShare;',
        ),
      )
      .replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
        {
          vec4 air = hazeAt(gl_FragCoord.xy * uPixel, length(vViewPosition));
          gl_FragColor.rgb = gl_FragColor.rgb * air.a + air.rgb;
          gl_FragColor.rgb = mix(uSkyAmbient * 1.05, gl_FragColor.rgb, uClearView);
          #ifndef OPAQUE
            gl_FragColor.a *= uClearView;
          #endif
        }`,
      );
  };
  // Programs that differ must not be mixed up in the cache.
  material.customProgramCacheKey = () => `air ${kind}`;
  return material;
}
