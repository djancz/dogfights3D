import * as THREE from 'three';
import type { Air } from '../air/air.ts';
import type { CloudLayer } from '../clouds/layer.ts';
import { createVeil, inAir } from '../air/in-air.ts';

/**
 * Material of things that stand on the land. They sink behind the horizon like the land
 * does, and grow out of the ground near the limit of sight instead of popping up.
 */
export function standing(
  air: Air,
  clouds: CloudLayer,
  /** With a limit the mesh has to be an instanced one, and each instance shrinks by itself. */
  visibleTo = Infinity,
): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  m.onBeforeCompile = (shader) => {
    const grow = Number.isFinite(visibleTo)
      ? `float grown = 1.0 - smoothstep(${(visibleTo * 0.8).toFixed(1)}, ${visibleTo.toFixed(1)}, distance((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, cameraPosition));
         transformed *= grown;`
      : '';
    Object.assign(shader.uniforms, clouds.uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vStand;\n${clouds.glsl}`)
      .replace(
        '#include <lights_physical_fragment>',
        '#include <lights_physical_fragment>\nfloat shaded = cloudShade(vStand);',
      )
      .replaceAll('uSunShare;', 'uSunShare * shaded;')
      .replace('uniform float uSunShare * shaded;', 'uniform float uSunShare;');
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStand;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${grow}`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          vStand = (modelMatrix * ${Number.isFinite(visibleTo) ? 'instanceMatrix * ' : ''}vec4(transformed, 1.0)).xyz;
          float away = length(mvPosition.xyz);
          mvPosition.xyz -= (viewMatrix * vec4(0.0, away * away / 12.74e6, 0.0, 0.0)).xyz;
          gl_Position = projectionMatrix * mvPosition;
        }`,
      );
  };
  return inAir(m, air, createVeil(), `standing ${visibleTo}`);
}
