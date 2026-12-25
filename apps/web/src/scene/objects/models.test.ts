import { fightersOf, TARGETS, type TargetId } from '@df3d/aircraft';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { modelOf } from './models.ts';

const KINDS: readonly TargetId[] = [
  'hangar',
  'fuelStore',
  'truck',
  'heavyGun',
  'mediumGun',
  'lightGun',
];

describe('what stands on the ground in the age of jets', () => {
  for (const year of [1989, 2020] as const)
    for (const side of ['allies', 'axis'] as const) {
      const boundsOf = (kind: TargetId, n = 0): THREE.Box3 => {
        const g = mergeGeometries(modelOf(kind, side, year, n));
        g.computeBoundingBox();
        return g.boundingBox!;
      };

      it(`fits what bullets hit: ${side} ${year}`, () => {
        for (const kind of KINDS) {
          const { min, max } = boundsOf(kind);
          const [box] = TARGETS[kind].boxes;
          const [x, , z] = box!.half;
          expect(Number.isFinite(min.x + max.y), kind).toBe(true);
          for (const [size, half] of [
            [(max.x - min.x) / 2, x],
            [(max.z - min.z) / 2, z],
          ] as const) {
            // Barrels reach over the bank around a gun.
            expect(size, kind).toBeLessThan(half * (kind.endsWith('Gun') ? 1.45 : 1.08));
            expect(size, kind).toBeGreaterThan(half * 0.85);
          }
          expect(min.y, kind).toBeGreaterThan(-1.2);
          expect(min.y, kind).toBeLessThan(0.05);
        }
      });

      it(`parks every fighter on its wheels: ${side} ${year}`, () => {
        fightersOf(side, year).forEach((id, n) => {
          const { min, max } = boundsOf('parkedJet', n);
          const [hull] = TARGETS.parkedJet.boxes;
          expect((max.z - min.z) / 2 / hull!.half[2], id).toBeGreaterThan(0.85);
          expect((max.z - min.z) / 2 / hull!.half[2], id).toBeLessThan(1.35);
          expect(Math.abs(min.y), id).toBeLessThan(0.05);
          expect(max.x, id).toBeCloseTo(-min.x, 1);
          expect(max.z - min.z, id).toBeGreaterThan(12);
        });
      });
    }
});
