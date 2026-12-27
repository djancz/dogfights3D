import type { Vec3 } from '@df3d/shared';
import * as THREE from 'three';
import { HAZE_GLSL, type Air } from '../air/air.ts';

export interface Puff {
  at: Vec3;
  velocity: Vec3;
  life: number;
  /** Radius at birth and at the end (m). */
  from: number;
  to: number;
  colour: THREE.Color;
  opacity: number;
  /** Share of the speed lost per second. */
  drag: number;
  /** Rise (+) or fall (−) in m/s². */
  lift: number;
}

const VERTEX = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uTime;
attribute vec3 aBirth;
attribute vec3 aVelocity;
attribute vec4 aLife;    // birth time, life, drag, lift
attribute vec3 aSize;    // from, to, random
attribute vec4 aColour;
varying vec2 vUv;
varying vec4 vColour;
varying float vAge;
varying float vSeed;
varying float vAway;
void main() {
  float t = uTime - aLife.x;
  float k = t / aLife.y;
  vUv = position.xy;
  vAge = k;
  vSeed = aSize.z;
  if (k < 0.0 || k > 1.0) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  // Closed form of dv/dt = -drag v + lift.
  float e = exp(-aLife.z * t);
  vec3 p = aBirth + aVelocity * (1.0 - e) / max(aLife.z, 0.001);
  p.y += aLife.w * t * t * 0.5 / (1.0 + aLife.z * t);
  float size = mix(aSize.x, aSize.y, 1.0 - pow(1.0 - k, 2.2));
  float turn = aSize.z * 6.28 + (aSize.z - 0.5) * t;
  vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  mv.xy += q * size;
  vColour = aColour;
  gl_Position = projectionMatrix * mv;
  vAway = length(mv.xyz);
  #include <logdepthbuf_vertex>
}`;

const FRAGMENT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uSunLight;
uniform vec3 uSkyAmbient;
uniform float uGlow;
varying float vAway;
${HAZE_GLSL}
varying vec2 vUv;
varying vec4 vColour;
varying float vAge;
varying float vSeed;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vUv);
  if (r > 1.0) discard;
  float n = noise(vUv * 2.6 + vSeed * 40.0) * 0.65 + noise(vUv * 6.0 - vSeed * 17.0) * 0.35;
  float body = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.75);
  float fade = smoothstep(0.0, 0.06, vAge) * pow(1.0 - vAge, 1.35);
  float a = vColour.a * body * fade;
  vec3 c = vColour.rgb;
  if (uGlow < 0.5) c *= uSunLight * 0.3183 * (0.4 + 0.5 * n + 0.3 * vUv.y) + uSkyAmbient * 0.9;
  vec4 air = hazeAt(gl_FragCoord.xy * uPixel, vAway);
  c = uGlow < 0.5 ? c * air.a + air.rgb : c * air.a;
  gl_FragColor = vec4(c, a);
}`;

/**
 * Puffs that move by themselves: the processor writes each one once at its birth and the
 * vertex shader works out the rest, so thousands cost a single draw call.
 */
export class Particles {
  readonly mesh: THREE.Mesh;
  private readonly capacity: number;
  private readonly material: THREE.ShaderMaterial;
  private readonly data: Record<
    'birth' | 'velocity' | 'life' | 'size' | 'colour',
    THREE.InstancedBufferAttribute
  >;
  private next = 0;
  private dirtyFrom = Infinity;
  private dirtyTo = -1;

  constructor(capacity: number, glow: boolean) {
    this.capacity = capacity;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = capacity;
    const make = (name: string, size: number): THREE.InstancedBufferAttribute => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    this.data = {
      birth: make('aBirth', 3),
      velocity: make('aVelocity', 3),
      life: make('aLife', 4),
      size: make('aSize', 3),
      colour: make('aColour', 4),
    };
    for (let i = 0; i < capacity; i++) this.data.life.setXYZW(i, -1e6, 1, 0, 0);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uGlow: { value: glow ? 1 : 0 },
      },
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = glow ? 3 : 2;
  }

  add(p: Puff, now: number, random: number): void {
    const i = this.next;
    this.next = (this.next + 1) % this.capacity;
    const { birth, velocity, life, size, colour } = this.data;
    birth.setXYZ(i, p.at.x, p.at.y, p.at.z);
    velocity.setXYZ(i, p.velocity.x, p.velocity.y, p.velocity.z);
    life.setXYZW(i, now, p.life, p.drag, p.lift);
    size.setXYZ(i, p.from, p.to, random);
    colour.setXYZW(i, p.colour.r, p.colour.g, p.colour.b, p.opacity);
    this.dirtyFrom = Math.min(this.dirtyFrom, i);
    this.dirtyTo = Math.max(this.dirtyTo, i);
  }

  update(now: number, air: Air): void {
    // The light of the day is shared by all; adding it again costs nothing.
    Object.assign(this.material.uniforms, air.uniforms);
    this.material.uniforms['uTime']!.value = now;
    if (this.dirtyTo < 0) return;
    for (const a of Object.values(this.data)) {
      a.clearUpdateRanges();
      a.addUpdateRange(
        this.dirtyFrom * a.itemSize,
        (this.dirtyTo - this.dirtyFrom + 1) * a.itemSize,
      );
      a.needsUpdate = true;
    }
    this.dirtyFrom = Infinity;
    this.dirtyTo = -1;
  }

  clear(): void {
    for (let i = 0; i < this.capacity; i++) this.data.life.setXYZW(i, -1e6, 1, 0, 0);
    // All of it has to go to the card, also when new puffs come before the next picture.
    this.dirtyFrom = 0;
    this.dirtyTo = this.capacity - 1;
  }
}
