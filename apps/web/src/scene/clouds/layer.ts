import { CLOUD_CELLS, CLOUD_EXTENT, CLOUD_EXTINCTION, type CloudField } from '@df3d/world';
import * as THREE from 'three';

/** The cloud map of the battle on the graphics card, and its shadow on everything below. */
export class CloudLayer {
  readonly field: CloudField;
  readonly uniforms: Record<string, THREE.IUniform>;
  /** `cloudShade(world)`: share of sunlight that gets through to a place under the clouds. */
  readonly glsl = /* glsl */ `
uniform sampler2D uCloudMap;
uniform vec2 uCloudHeights;
uniform vec3 uCloudSun;
float cloudShade(vec3 p) {
  float y = mix(uCloudHeights.x, uCloudHeights.y, 0.3);
  float t = max(y - p.y, 0.0) / max(uCloudSun.y, 0.08);
  float tall = texture2D(uCloudMap, (p.xz + uCloudSun.xz * t) / ${CLOUD_EXTENT.toFixed(1)} + 0.5).r;
  return mix(1.0, 0.13, smoothstep(0.03, 0.5, tall)) ;
}`;

  constructor(field: CloudField, sun: THREE.Vector3) {
    this.field = field;
    const map = new THREE.DataTexture(field.map, CLOUD_CELLS, CLOUD_CELLS, THREE.RedFormat);
    map.unpackAlignment = 1;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.needsUpdate = true;
    this.uniforms = {
      uCloudMap: { value: map },
      uCloudHeights: { value: new THREE.Vector2(field.weather.base, field.weather.top) },
      uCloudSun: { value: sun },
    };
  }

  /** The same shadow for a single point, for the light on an aircraft. */
  shade(p: { x: number; y: number; z: number }): number {
    const s = this.uniforms['uCloudSun']!.value as THREE.Vector3;
    const { top } = this.field.weather;
    if (p.y >= top) return 1;
    const t = (top - p.y) / Math.max(s.y, 0.08);
    const through = this.field.clear(p, { x: p.x + s.x * t, y: top, z: p.z + s.z * t });
    return 0.13 + 0.87 * through;
  }

  dispose(): void {
    (this.uniforms['uCloudMap']!.value as THREE.Texture).dispose();
  }
}

export const EXTINCTION = CLOUD_EXTINCTION;
