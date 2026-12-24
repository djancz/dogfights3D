import type { Vec3 } from '@df3d/shared';
import type { Ground } from '@df3d/world';
import * as THREE from 'three';

interface Chute {
  mesh: THREE.Group;
  velocity: Vec3;
  age: number;
}

/** Pilots under parachutes. Only a picture: nothing in the battle depends on them. */
export class Chutes {
  readonly group = new THREE.Group();
  private readonly list: Chute[] = [];
  private readonly silk = new THREE.MeshStandardMaterial({
    color: 0xe9e4d6,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  private readonly cloth = new THREE.MeshStandardMaterial({ color: 0x3d3a33, roughness: 1 });
  private readonly canopy = new THREE.SphereGeometry(3.6, 20, 8, 0, Math.PI * 2, 0, 1.25);
  private readonly body = new THREE.CapsuleGeometry(0.24, 1.1, 4, 8);
  private readonly lines: THREE.BufferGeometry;

  constructor() {
    const p: number[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      p.push(0, 0.8, 0, Math.cos(a) * 3.4, 5.6, Math.sin(a) * 3.4);
    }
    this.lines = new THREE.BufferGeometry();
    this.lines.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  }

  open(at: Vec3, velocity: Vec3): void {
    const mesh = new THREE.Group();
    const canopy = new THREE.Mesh(this.canopy, this.silk);
    canopy.position.y = 4.5;
    mesh.add(
      new THREE.Mesh(this.body, this.cloth),
      canopy,
      new THREE.LineSegments(this.lines, new THREE.LineBasicMaterial({ color: 0xbab5a6 })),
    );
    mesh.position.set(at.x, at.y + 2, at.z);
    this.group.add(mesh);
    this.list.push({ mesh, velocity: { ...velocity }, age: 0 });
  }

  update(dt: number, ground: Ground): void {
    for (const c of this.list) {
      const p = c.mesh.position;
      c.age += dt;
      const floor = ground.height(p.x, p.z) + 0.9;
      if (p.y <= floor) {
        p.y = floor;
        c.mesh.children[1]!.visible = c.mesh.children[2]!.visible = false;
        continue;
      }
      // Free fall first, then the canopy brakes hard.
      const open = Math.min(1, Math.max(0, (c.age - 1.2) / 0.8));
      const k = Math.exp(-(0.35 + 2.6 * open) * dt);
      c.velocity.x *= k;
      c.velocity.z *= k;
      c.velocity.y = -6 + (c.velocity.y + 6) * k - 9.8 * (1 - open) * dt;
      p.x += c.velocity.x * dt;
      p.y += c.velocity.y * dt;
      p.z += c.velocity.z * dt;
      c.mesh.children[1]!.scale.setScalar(0.12 + 0.88 * open);
      c.mesh.rotation.z = Math.sin(c.age * 1.3) * 0.18 * open;
    }
  }

  clear(): void {
    this.group.clear();
    this.list.length = 0;
  }
}
