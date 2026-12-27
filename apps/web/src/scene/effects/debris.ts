import type { Vec3 } from '@df3d/shared';
import type { Ground } from '@df3d/world';
import * as THREE from 'three';

/** Gives back the shapes of a part; its paint belongs to the aircraft. */
function free(part: THREE.Object3D): void {
  part.traverse((o) => {
    if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose();
  });
}

/** Wings and tails that came off, tumbling to the ground. */
export class Debris {
  readonly group = new THREE.Group();
  private readonly list: {
    part: THREE.Group;
    velocity: Vec3;
    axis: THREE.Vector3;
    rate: number;
  }[] = [];

  add(part: THREE.Group, velocity: Vec3): void {
    // Turn about the middle of the piece, not about the aircraft it came from.
    const centre = new THREE.Box3().setFromObject(part).getCenter(new THREE.Vector3());
    const holder = new THREE.Group();
    holder.position.copy(centre);
    part.position.sub(centre);
    holder.add(part);
    this.group.add(holder);
    this.list.push({
      part: holder,
      velocity: { ...velocity },
      axis: new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5,
      ).normalize(),
      rate: 4 + Math.random() * 6,
    });
  }

  update(dt: number, ground: Ground): void {
    for (const d of this.list) {
      const p = d.part.position;
      if (p.y < ground.height(p.x, p.z)) {
        if (d.part.visible) free(d.part);
        d.part.visible = false;
        continue;
      }
      const speed = Math.hypot(d.velocity.x, d.velocity.y, d.velocity.z);
      const k = Math.max(0, 1 - 0.011 * speed * dt);
      d.velocity.x *= k;
      d.velocity.y = d.velocity.y * k - 9.8 * dt;
      d.velocity.z *= k;
      p.x += d.velocity.x * dt;
      p.y += d.velocity.y * dt;
      p.z += d.velocity.z * dt;
      d.part.rotateOnAxis(d.axis, d.rate * dt);
    }
  }

  clear(): void {
    for (const d of this.list) if (d.part.visible) free(d.part);
    this.group.clear();
    this.list.length = 0;
  }
}
