import { toWorld, type Land } from '@df3d/world';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Air } from '../air/air.ts';
import type { CloudLayer } from '../clouds/layer.ts';
import { airbaseParts } from './airfield-1989.ts';
import { airfieldParts } from './airfield.ts';
import { landmarks1952 } from './landmarks-1952.ts';
import { landmarks1989 } from './landmarks-1989.ts';
import { mast } from './mast.ts';
import type { Part } from './parts.ts';
import { ruins } from './ruins.ts';
import { standing } from './standing.ts';

/** Buildings that only tell a pilot where he is; what can be destroyed comes from the battle. */
export class Landmarks {
  readonly mesh: THREE.Mesh;

  constructor(land: Land, air: Air, clouds: CloudLayer) {
    const fixed: Part[] = [];
    for (const p of land.spec.places) {
      if (p.kind !== 'radar') continue;
      // The four lower masts of the receivers stand apart from the high ones.
      const { x, z } = toWorld(land.spec, p.latitude, p.longitude);
      for (let i = 0; i < 4; i++) {
        const at = { x: x - 170 + (i % 2) * 60, z: z - 130 - (i >> 1) * 60 };
        for (const g of mast(73, 9))
          fixed.push(g.translate(at.x, land.height(at.x, at.z) - 1, at.z));
      }
    }
    if (land.spec.front) fixed.push(...ruins(land));
    if (land.spec.modern) fixed.push(...landmarks1989(land));
    if (land.spec.id === 'yalu') fixed.push(...landmarks1952(land));
    for (const f of land.fields)
      fixed.push(...(land.spec.modern ? airbaseParts(land, f) : airfieldParts(land, f)));
    // On the open sea nothing stands.
    const all = fixed.length > 0 ? mergeGeometries(fixed) : new THREE.BufferGeometry();
    this.mesh = new THREE.Mesh(all, standing(air, clouds));
    this.mesh.visible = fixed.length > 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
