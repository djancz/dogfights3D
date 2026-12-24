import { DOVER, toWorld, type Land } from '@df3d/world';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HAZE_GLSL, type Air } from '../air/air.ts';
import { loftBody } from '../aircraft/body.ts';
import type { CloudLayer } from '../clouds/layer.ts';
import { standing } from './standing.ts';

type Part = THREE.BufferGeometry;

function paint(g: Part, hex: number): Part {
  const flat = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(hex);
  const n = flat.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(a, 3));
  flat.deleteAttribute('uv');
  if (g.index) flat.computeVertexNormals();
  return flat;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number): Part =>
  paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);

function beam(a: THREE.Vector3, b: THREE.Vector3, r: number, c: number): Part {
  const d = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 4, 1, true);
  g.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
  );
  return paint(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), c);
}

/** Lattice mast of the coastal radar, 110 m high, with its three platforms. */
function mast(height: number, foot: number): Part[] {
  const parts: Part[] = [];
  const steel = 0x5b6166;
  const at = (k: number, h: number): THREE.Vector3 => {
    const w = (foot / 2) * (1 - (0.86 * h) / height);
    return new THREE.Vector3(k & 1 ? w : -w, h, k & 2 ? w : -w);
  };
  const floors = 9;
  for (const [a, b] of [
    [0, 1],
    [1, 3],
    [3, 2],
    [2, 0],
  ] as const) {
    parts.push(beam(at(a, 0), at(a, height), 0.36, steel));
    for (let i = 0; i < floors; i++) {
      const y0 = height * (1 - (1 - i / floors) ** 1.25);
      const y1 = height * (1 - (1 - (i + 1) / floors) ** 1.25);
      parts.push(beam(at(a, y0), at(b, y1), 0.17, steel), beam(at(b, y0), at(a, y1), 0.17, steel));
    }
  }
  for (const h of [0.45, 0.72, 0.985])
    parts.push(box(foot * 1.15, 0.5, 3, 0, height * h, 0, 0x4d5257));
  return parts;
}

function hangar(x: number, z: number): Part[] {
  const roof = new THREE.CylinderGeometry(17, 17, 52, 14, 1, false, 0, Math.PI)
    .rotateZ(Math.PI / 2)
    .rotateX(-Math.PI / 2)
    .scale(1, 0.52, 1);
  return [
    paint(roof.translate(x, 6, z), 0x4a5038),
    box(52, 7, 33, x, 3, z, 0x6a6650),
    box(0.6, 8, 24, x + 26.2, 4, z, 0x2d2f2a),
  ];
}

function steamer(): Part[] {
  const grey = 0x3d4348;
  return [
    paint(
      loftBody(
        [
          { z: -46, top: 9.4, bottom: -1, half: 0.5, roundTop: 8, roundBottom: 3 },
          { z: -36, top: 8.2, bottom: -2, half: 5.2, roundTop: 8, roundBottom: 4 },
          { z: -14, top: 6.6, bottom: -2, half: 6.9, roundTop: 8, roundBottom: 5 },
          { z: 22, top: 6.6, bottom: -2, half: 6.9, roundTop: 8, roundBottom: 5 },
          { z: 38, top: 7.6, bottom: -2, half: 5.4, roundTop: 8, roundBottom: 4 },
          { z: 45, top: 8.2, bottom: 1, half: 2.4, roundTop: 8, roundBottom: 3 },
        ],
        26,
        20,
      ),
      grey,
    ),
    box(10.5, 6, 15, 0, 9.4, 3, 0x8d8776),
    box(8.5, 3.2, 6, 0, 13.8, -2, 0x9a9482),
    paint(new THREE.CylinderGeometry(1.7, 1.9, 9, 14).translate(0, 16.5, 6), 0x23211f),
    box(8, 1.1, 9, 0, 7.2, -20, 0x5a4b38),
    box(8, 1.1, 9, 0, 7.2, 24, 0x5a4b38),
    beam(new THREE.Vector3(0, 6, -12), new THREE.Vector3(0, 26, -12), 0.3, 0x5a4b38),
    beam(new THREE.Vector3(0, 6, 32), new THREE.Vector3(0, 24, 32), 0.3, 0x5a4b38),
    beam(new THREE.Vector3(0, 12, -12), new THREE.Vector3(0, 19, -26), 0.18, 0x5a4b38),
  ];
}

function destroyer(): Part[] {
  const grey = 0x6d777d;
  return [
    paint(
      loftBody(
        [
          { z: -50, top: 7.4, bottom: 0, half: 0.3, roundTop: 8, roundBottom: 3 },
          { z: -30, top: 6, bottom: -2, half: 3.6, roundTop: 8, roundBottom: 3 },
          { z: 0, top: 4.2, bottom: -2, half: 5, roundTop: 8, roundBottom: 4 },
          { z: 34, top: 3.6, bottom: -2, half: 4.2, roundTop: 8, roundBottom: 4 },
          { z: 49, top: 3.6, bottom: 0, half: 2.6, roundTop: 8, roundBottom: 4 },
        ],
        26,
        18,
      ),
      grey,
    ),
    box(6.4, 5, 9, 0, 7.6, -20, grey),
    box(5, 2.6, 5, 0, 11.2, -20, grey),
    paint(new THREE.CylinderGeometry(1.5, 1.7, 7.5, 12).translate(0, 8.4, -7), 0x4c5358),
    paint(new THREE.CylinderGeometry(1.5, 1.7, 7, 12).translate(0, 8, 4), 0x4c5358),
    ...[-34, -28, 26, 36].flatMap((z) => [
      box(3, 2, 3.4, 0, z < 0 ? 7.4 : 4.9, z, 0x5d676d),
      beam(
        new THREE.Vector3(0, z < 0 ? 7.8 : 5.3, z),
        new THREE.Vector3(0, z < 0 ? 8.9 : 6.4, z + Math.sign(z) * 5.5),
        0.16,
        0x5d676d,
      ),
    ]),
    beam(new THREE.Vector3(0, 9, -15), new THREE.Vector3(0, 27, -14), 0.24, grey),
  ];
}

const CONVOY_SPEED = 4.6;

/** Things people built, which tell a pilot over Kent where he is. */
export class Landmarks {
  readonly group = new THREE.Group();
  private readonly ships: { mesh: THREE.Mesh; x: number; z: number }[] = [];
  private readonly material: THREE.MeshStandardMaterial;
  private readonly foam: THREE.ShaderMaterial;
  private readonly heading = 0.95;

  constructor(land: Land, air: Air, clouds: CloudLayer) {
    this.material = standing(air, clouds);
    const fixed: Part[] = [];
    const put = (parts: Part[], x: number, z: number): void => {
      const y = land.height(x, z);
      for (const p of parts) fixed.push(p.translate(x, y - 1, z));
    };
    for (const p of DOVER.places) {
      const { x, z } = toWorld(DOVER, p.latitude, p.longitude);
      if (p.kind === 'radar') {
        for (let i = 0; i < 4; i++) put(mast(110, 13), x + i * 62, z - i * 20);
        for (let i = 0; i < 4; i++)
          put(mast(73, 9), x - 170 + (i % 2) * 60, z - 130 - (i >> 1) * 60);
      }
      if (p.kind === 'airfield')
        for (let i = 0; i < 4; i++) put(hangar(0, 0), x + 260, z - 150 + i * 62);
    }
    this.group.add(new THREE.Mesh(mergeGeometries(fixed), this.material));

    this.foam = new THREE.ShaderMaterial({
      uniforms: { ...air.uniforms, uTime: { value: 0 } } as unknown as Record<
        string,
        THREE.IUniform
      >,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec2 vUv;
        varying float vAway;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float away = length(mv.xyz);
          mv.xyz -= (viewMatrix * vec4(0.0, away * away / 12.74e6, 0.0, 0.0)).xyz;
          vAway = away;
          gl_Position = projectionMatrix * mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunLight;
        uniform vec3 uSkyAmbient;
        varying vec2 vUv;
        varying float vAway;
        ${HAZE_GLSL}
        float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float n(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          #include <logdepthbuf_fragment>
          float back = vUv.y;
          float side = abs(vUv.x - 0.5) * 2.0;
          float spread = 0.16 + 0.8 * back;
          float arms = smoothstep(0.14, 0.0, abs(side - spread)) * (1.0 - back);
          float trail = smoothstep(0.17 + 0.1 * back, 0.0, side) * pow(1.0 - back, 0.7);
          float rough = n(vec2(vUv.x * 26.0, vUv.y * 90.0 - uTime * 0.6)) * 0.6 + n(vec2(vUv.x * 70.0, vUv.y * 240.0 - uTime)) * 0.4;
          float a = clamp((arms * 0.75 + trail) * (0.25 + 1.1 * rough), 0.0, 0.92);
          vec3 c = vec3(0.8) * (uSunLight * max(uSunDir.y, 0.0) * 0.3183 + uSkyAmbient);
          vec4 air = hazeAt(gl_FragCoord.xy * uPixel, vAway);
          gl_FragColor = vec4(c * air.a + air.rgb, a);
        }`,
    });
    const merchant = mergeGeometries(steamer());
    const escort = mergeGeometries(destroyer());
    for (let i = 0; i < 10; i++) {
      const war = i === 0 || i === 9;
      const mesh = new THREE.Mesh(war ? escort : merchant, this.material);
      const wake = new THREE.Mesh(
        new THREE.PlaneGeometry(war ? 95 : 70, war ? 620 : 420).rotateX(-Math.PI / 2),
        this.foam,
      );
      // uv.y runs from the stern backwards.
      wake.rotation.y = Math.PI;
      wake.position.set(0, 0.5, war ? 280 : 185);
      mesh.add(wake);
      mesh.rotation.y = -this.heading;
      this.group.add(mesh);
      // Two columns off Dover, a destroyer ahead and one behind.
      this.ships.push({
        mesh,
        x: war ? 0 : i % 2 ? -260 : 260,
        z: i === 0 ? -900 : i === 9 ? 2400 : Math.floor((i - 1) / 2) * 560,
      });
    }
  }

  update(time: number): void {
    this.foam.uniforms['uTime']!.value = time;
    const sin = Math.sin(this.heading);
    const cos = Math.cos(this.heading);
    this.ships.forEach((s, i) => {
      const z = s.z - time * CONVOY_SPEED;
      s.mesh.position.set(
        -3600 + s.x * cos - z * sin,
        0.35 * Math.sin(time * 0.5 + i * 1.7) - 0.6,
        -4200 + s.x * sin + z * cos,
      );
      s.mesh.rotation.z = 0.02 * Math.sin(time * 0.42 + i);
      s.mesh.rotation.x = 0.012 * Math.sin(time * 0.55 + i * 2);
    });
  }

  dispose(): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.material.dispose();
    this.foam.dispose();
  }
}
