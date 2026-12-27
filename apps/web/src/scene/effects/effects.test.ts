import { vec } from '@df3d/shared';
import type { Ground } from '@df3d/world';
import * as THREE from 'three';
import { expect, it } from 'vitest';
import type { Air } from '../air/air.ts';
import { Debris } from './debris.ts';
import { Particles } from './particles.ts';

it('nothing of the last flight stays on the graphics card, even if it smokes at once', () => {
  const puffs = new Particles(50, false);
  const air = { uniforms: {} } as Air;
  const puff = {
    at: vec(),
    velocity: vec(),
    life: 30,
    drag: 0,
    lift: 0,
    from: 1,
    to: 2,
    colour: new THREE.Color(),
    opacity: 1,
  };
  for (let i = 0; i < 20; i++) puffs.add(puff, 1, 0);
  puffs.update(1, air);
  puffs.clear();
  puffs.add(puff, 0, 0);
  puffs.update(0, air);
  const life = (puffs.mesh.geometry as THREE.BufferGeometry).getAttribute(
    'aLife',
  ) as THREE.InstancedBufferAttribute;
  expect(life.updateRanges).toEqual([{ start: 0, count: 200 }]);
  expect(Array.from({ length: 50 }, (_, i) => life.getX(i)).filter((t) => t >= 0)).toHaveLength(1);
});

it('gives back the shapes of parts that fell, once each', () => {
  const debris = new Debris();
  const ground = { height: () => 0 } as unknown as Ground;
  let freed = 0;
  const drop = (y: number): void => {
    const shape = new THREE.BoxGeometry();
    shape.addEventListener('dispose', () => freed++);
    const part = new THREE.Group();
    part.add(new THREE.Mesh(shape));
    part.position.y = y;
    debris.add(part, vec());
  };
  drop(5);
  drop(4000);
  for (let i = 0; i < 300; i++) debris.update(1 / 60, ground);
  expect(freed).toBe(1);
  debris.clear();
  expect(freed).toBe(2);
});
