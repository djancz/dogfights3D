import type { Projectiles } from '@df3d/sim';
import { WEAPON_LIST } from '@df3d/sim';
import * as THREE from 'three';

const CAPACITY = 1500;
/** Length of the streak as time of flight (s): what an eye or a camera smears. */
const SMEAR = 0.028;

/** Burning bullets as streaks that always turn their broad side to the camera. */
export class Tracers {
  readonly mesh: THREE.Mesh;
  private readonly head: THREE.InstancedBufferAttribute;
  private readonly tail: THREE.InstancedBufferAttribute;
  private readonly colour: THREE.InstancedBufferAttribute;
  private readonly geometry = new THREE.InstancedBufferGeometry();

  constructor() {
    const g = this.geometry;
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const make = (name: string): THREE.InstancedBufferAttribute => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    this.head = make('aHead');
    this.tail = make('aTail');
    this.colour = make('aColour');
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          attribute vec3 aHead;
          attribute vec3 aTail;
          attribute vec3 aColour;
          varying vec3 vColour;
          varying vec2 vUv;
          void main() {
            vec4 a = viewMatrix * vec4(aTail, 1.0);
            vec4 b = viewMatrix * vec4(aHead, 1.0);
            vec3 along = b.xyz - a.xyz;
            vec4 mv = mix(a, b, position.x);
            vec3 side = normalize(cross(along, mv.xyz) + vec3(1e-6));
            // Never thinner than about a pixel, so distant fire stays visible.
            float width = max(0.045, -mv.z * 0.0011);
            mv.xyz += side * position.y * width;
            vColour = aColour;
            vUv = position.xy;
            gl_Position = projectionMatrix * mv;
            #include <logdepthbuf_vertex>
          }`,
        fragmentShader: /* glsl */ `
          #include <common>
          #include <logdepthbuf_pars_fragment>
          varying vec3 vColour;
          varying vec2 vUv;
          void main() {
            #include <logdepthbuf_fragment>
            float core = 1.0 - abs(vUv.y);
            float k = core * core * smoothstep(0.0, 0.75, vUv.x);
            gl_FragColor = vec4(vColour * k + vec3(k * k * 0.6), k);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  /** `ahead` = how far the picture is past the last step of the simulation (s). */
  update(shots: Projectiles, ahead: number, colours: Record<string, THREE.Color>): void {
    let n = 0;
    for (let i = 0; i < shots.count && n < CAPACITY; i++) {
      if (!shots.tracer[i]) continue;
      const x = shots.x[i]! + shots.vx[i]! * ahead;
      const y = shots.y[i]! + shots.vy[i]! * ahead;
      const z = shots.z[i]! + shots.vz[i]! * ahead;
      const back = Math.min(SMEAR, shots.age[i]!);
      this.head.setXYZ(n, x, y, z);
      this.tail.setXYZ(
        n,
        x - shots.vx[i]! * back,
        y - shots.vy[i]! * back,
        z - shots.vz[i]! * back,
      );
      const c = colours[WEAPON_LIST[shots.weapon[i]!]!]!;
      this.colour.setXYZ(n, c.r, c.g, c.b);
      n++;
    }
    this.geometry.instanceCount = n;
    for (const a of [this.head, this.tail, this.colour]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * 3);
      a.needsUpdate = true;
    }
  }
}
