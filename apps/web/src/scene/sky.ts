import * as THREE from 'three';

export interface Daylight {
  sun: THREE.Vector3;
  zenith: THREE.Color;
  horizon: THREE.Color;
}

export const NOON: Daylight = {
  sun: new THREE.Vector3(0.45, 0.62, 0.42).normalize(),
  zenith: new THREE.Color(0x2e6bb0),
  horizon: new THREE.Color(0xb9d3e4),
};

/** Sky dome that moves with the camera. */
export function createSky(light: Daylight): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uSun: { value: light.sun },
        uZenith: { value: light.zenith },
        uHorizon: { value: light.horizon },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun;
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float s = max(dot(d, uSun), 0.0);
          vec3 c = mix(uHorizon, uZenith, pow(clamp(d.y, 0.0, 1.0), 0.55));
          c += vec3(1.0, 0.86, 0.62) * (0.22 * pow(s, 12.0) + 0.5 * pow(s, 400.0));
          c += vec3(18.0) * smoothstep(0.99994, 0.99998, s);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}
