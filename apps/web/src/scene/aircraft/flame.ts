import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { JET_FULL, type FlightState } from '@df3d/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HAZE_GLSL, type Air } from '../air/air.ts';
import type { Veil } from '../air/in-air.ts';
import type { Shape } from './plans.ts';

/** Length of the flame in widths of the nozzle, and how many bright knots stand in it. */
const LONG = 7.2;
const KNOTS = 6;

const VERTEX = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aCore;
varying float vAlong;
varying float vCore;
varying float vAway;
varying vec3 vNormal_;
varying vec3 vView;
void main() {
  vAlong = position.z;
  vCore = aCore;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal_ = normalMatrix * normal;
  vView = -mv.xyz;
  vAway = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;

const FRAGMENT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uPower;
uniform float uBeat;
uniform float uClearView;
varying float vAlong;
varying float vCore;
varying float vAway;
varying vec3 vNormal_;
varying vec3 vView;
${HAZE_GLSL}
void main() {
  #include <logdepthbuf_fragment>
  /* thick in the middle, thin at the rim: the shell stands for the gas inside of it */
  float face = abs(dot(normalize(vNormal_), normalize(vView)));
  float body = pow(face, mix(1.7, 1.2, vCore));
  float fade = (1.0 - smoothstep(0.12, 1.0, vAlong)) * smoothstep(0.0, 0.015, vAlong + 0.004);
  float phase = fract(vAlong * ${KNOTS.toFixed(1)} + uBeat * 0.04);
  float knot = exp(-pow((phase - 0.5) * 5.0, 2.0)) * (1.0 - smoothstep(0.3, 0.85, vAlong));
  vec3 haze = mix(vec3(1.5, 0.62, 0.3), vec3(0.85, 0.3, 0.42), smoothstep(0.1, 0.8, vAlong));
  vec3 core = mix(vec3(3.2, 1.7, 0.85), vec3(1.1, 0.5, 0.75), smoothstep(0.0, 0.7, vAlong));
  vec3 c = mix(haze * 1.5, core * (0.75 + 4.0 * knot), vCore);
  vec4 air = hazeAt(gl_FragCoord.xy * uPixel, vAway);
  gl_FragColor = vec4(c * air.a, body * fade * uPower * uClearView * (0.94 + 0.06 * uBeat));
}`;

/** Shells of a flame around the z axis from 0 to 1, the nozzle one wide: a wide soft one, a slim one. */
function shells(): THREE.BufferGeometry {
  const parts = [0, 1].map((core) => {
    const n = 40;
    const points = Array.from({ length: n + 1 }, (_, i) => {
      const u = i / n;
      // The jet narrows and widens again between its knots.
      const wave = 1 + 0.09 * Math.cos(u * KNOTS * Math.PI * 2) * (1 - u);
      const r = core
        ? 0.62 * (1 - u) ** 0.75 * wave
        : 0.95 * (1 - u ** 1.6) ** 0.8 * (1 + 0.12 * Math.sin(u * Math.PI)) - 0.12 * (1 - u) ** 12;
      return new THREE.Vector2(Math.max(r, 0.001), u);
    });
    const g = new THREE.LatheGeometry(points.reverse(), 26).rotateX(Math.PI / 2);
    g.setAttribute(
      'aCore',
      new THREE.Float32BufferAttribute(
        new Float32Array(g.getAttribute('position').count).fill(core),
        1,
      ),
    );
    return g;
  });
  return mergeGeometries(parts);
}

/** Fire behind the engines: a flame when the afterburner is lit, a faint glow at full dry thrust. */
export class Burners {
  private readonly nozzles: { flame: THREE.Mesh; glow: THREE.Mesh }[] = [];
  private readonly heat: THREE.ShaderMaterial;
  private readonly embers: THREE.MeshBasicMaterial;
  private readonly width: number;
  private time = 0;

  constructor(id: AircraftId, shape: Shape, air: Air, veil: Veil, holder: THREE.Group) {
    const { nozzle } = shape.jet!;
    this.width = nozzle.narrow;
    this.heat = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { ...air.uniforms, ...veil, uPower: { value: 0 }, uBeat: { value: 0 } },
    });
    this.embers = new THREE.MeshBasicMaterial({
      map: glowMap(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const flame = shells();
    const disc = new THREE.CircleGeometry(nozzle.narrow * 0.9, 24);
    for (const m of AIRCRAFT[id].engine.mounts) {
      const n = {
        flame: new THREE.Mesh(flame, this.heat),
        glow: new THREE.Mesh(disc, this.embers),
      };
      n.flame.position.set(m.x, m.y, nozzle.from + (nozzle.to - nozzle.from) * 0.4);
      n.flame.renderOrder = 3;
      n.glow.position.set(m.x, m.y, nozzle.from + 0.12);
      holder.add(n.flame, n.glow);
      this.nozzles.push(n);
    }
  }

  update(s: FlightState, dt: number): void {
    this.time += dt;
    const lit = s.inflow;
    const dry = THREE.MathUtils.clamp((s.rpm / JET_FULL - 0.86) / 0.14, 0, 1);
    const beat = Math.sin(this.time * 71) * 0.5 + Math.sin(this.time * 113 + 1) * 0.5;
    this.heat.uniforms['uPower']!.value = Math.min(1, lit * 1.2);
    this.heat.uniforms['uBeat']!.value = beat;
    this.embers.color.setRGB(1.6, 0.5, 0.14).multiplyScalar(0.05 * dry + 4 * lit);
    const long = this.width * LONG * (0.35 + 0.65 * lit) * (1 + 0.03 * beat);
    this.nozzles.forEach((n, i) => {
      const runs = (s.health.engines[i] ?? 0) > 0;
      n.flame.visible = runs && lit > 0.02;
      n.glow.visible = runs && (dry > 0 || lit > 0);
      n.flame.scale.set(this.width, this.width, long);
    });
  }

  dispose(): void {
    this.embers.map?.dispose();
  }
}

/** Soft disc, bright in the middle, with a darker ring where the flame holders are. */
function glowMap(): THREE.DataTexture {
  const n = 48;
  const data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const r = Math.hypot((i % n) - n / 2 + 0.5, Math.floor(i / n) - n / 2 + 0.5) / (n / 2);
    const ring = 1 - 0.35 * Math.exp(-(((r - 0.5) * 12) ** 2));
    const v = Math.max(0, 1 - r * r) * ring * 255;
    data.set([v, v, v, 255], i * 4);
  }
  const t = new THREE.DataTexture(data, n, n);
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
