import type { Side } from '@df3d/aircraft';
import * as THREE from 'three';
import { beam, box, paint, type Part } from '../land/parts.ts';

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Canvas over a timber frame, with its opening on +x. */
export function tentHangar(side: Side): Part[] {
  const cloth = side === 'axis' ? 0xa39a81 : 0xa9976b;
  const trim = side === 'axis' ? 0x8c8672 : 0x90825d;
  const frame = 0x615241;
  const arch = new THREE.Shape();
  arch.moveTo(-12, 3.25);
  arch.lineTo(-7.3, 5.55);
  arch.lineTo(0, 6.55);
  arch.lineTo(7.3, 5.55);
  arch.lineTo(12, 3.25);
  arch.lineTo(12, 3.02);
  arch.lineTo(-12, 3.02);
  const canopy = new THREE.ExtrudeGeometry(arch, { depth: 20, bevelEnabled: false });
  const parts = [
    paint(canopy.rotateY(Math.PI / 2).translate(-10, 0, 0), cloth),
    box(20, 3.55, 0.15, 0, 1.45, -11.91, trim),
    box(20, 3.55, 0.15, 0, 1.45, 11.91, cloth),
    box(0.17, 3.55, 24, -9.91, 1.45, 0, trim),
    box(0.15, 3.38, 17.4, 9.1, 1.35, 0, 0x423e32),
  ];
  for (const s of [-1, 1]) {
    parts.push(box(0.24, 3.5, 3.4, 9.85, 1.48, s * 10.25, trim));
    parts.push(box(0.24, 3.47, 0.15, 10, 1.55, s * 8.53, frame));
    for (const x of [-7, -2.4, 2.4, 7]) {
      parts.push(beam(v(x, 3.22, s * 12), v(x + 0.8, 0.05, s * 13.65), 0.025, frame));
      parts.push(beam(v(x, 3.27, s * 12.0), v(x, 5.58, s * 7.3), 0.035, trim));
      parts.push(beam(v(x, 5.58, s * 7.3), v(x, 6.58, 0), 0.035, trim));
    }
  }
  return parts;
}

function wheel(x: number, y: number, z: number, radius: number, wood: number): Part[] {
  const tyre = new THREE.TorusGeometry(radius * 0.9, radius * 0.1, 6, 16)
    .rotateY(Math.PI / 2)
    .translate(x, y, z);
  const hub = new THREE.CylinderGeometry(radius * 0.21, radius * 0.21, 0.26, 9)
    .rotateZ(Math.PI / 2)
    .translate(x, y, z);
  return [
    paint(tyre, 0x262724),
    paint(hub, 0x43433b),
    ...Array.from({ length: 5 }, (_, i) =>
      box(0.092, radius * 1.75, 0.073, 0, 0, 0, wood)
        .rotateX((i * Math.PI) / 5)
        .translate(x, y, z),
    ),
  ];
}

/** Solid tyres, an open driver's bench, and a plank-sided load bed. */
export function lorry1918(side: Side): Part[] {
  const body = side === 'axis' ? 0x676958 : 0x6d684a;
  const boards = 0x807354;
  return [
    box(1.76, 0.28, 5.8, 0, 0.77, -0.06, 0x383731),
    box(1.01, 0.6, 1.42, 0, 1.23, -2.19, body),
    box(0.96, 0.67, 0.13, 0, 1.22, -2.94, 0x383a34),
    box(1.86, 0.17, 1.13, 0, 0.95, -0.88, boards),
    box(1.58, 0.14, 0.5, 0, 1.25, -0.81, 0x53432f),
    box(1.7, 0.43, 0.12, 0, 1.45, -0.54, body),
    box(2.03, 0.19, 3.35, 0, 1.02, 1.23, boards),
    box(2, 0.53, 0.12, 0, 1.37, 2.89, boards),
    ...[-1, 1].flatMap((s) => [
      box(0.12, 0.52, 3.35, s * 0.98, 1.35, 1.24, boards),
      box(0.4, 0.12, 1.08, s * 0.87, 0.99, -2.08, body),
      paint(new THREE.SphereGeometry(0.14, 8, 5).translate(s * 0.66, 1.42, -2.58), 0xa08c63),
      ...wheel(s * 0.88, 0.47, -2.08, 0.47, body),
      ...wheel(s * 0.91, 0.53, 1.65, 0.53, body),
    ]),
    paint(
      new THREE.TorusGeometry(0.2, 0.027, 5, 10).rotateX(-0.78).translate(-0.52, 1.64, -1.33),
      0x3a3528,
    ),
  ];
}

/** Drums and packing cases sheltered under two low canvas pitches. */
export function fuel1918(side: Side): Part[] {
  const canvas = side === 'axis' ? 0x8a8775 : 0x9b8b62;
  const parts: Part[] = [];
  for (const z of [-3.6, 3.6]) {
    for (const s of [-1, 1]) {
      parts.push(
        box(3.2, 0.07, 6.6, 0, 0, 0, canvas)
          .rotateZ(-s * 0.28)
          .translate(s * 1.51, 2.4, z),
        box(0.1, 2.08, 0.1, s * 2.94, 1, z - 3.04, 0x66573e),
        box(0.1, 2.08, 0.1, s * 2.94, 1, z + 3.04, 0x66573e),
      );
    }
    for (let i = 0; i < 12; i++) {
      const px = ((i % 4) - 1.5) * 0.88;
      const pz = z + (Math.floor(i / 4) - 1) * 1.2;
      if (i % 5 === 0) parts.push(box(0.87, 0.55, 0.92, px, 0.27, pz, 0x8e7855));
      else {
        parts.push(
          paint(
            new THREE.CylinderGeometry(0.34, 0.34, 0.83, 10).translate(px, 0.42, pz),
            i % 2 ? 0x6c6451 : 0x795b4b,
          ),
        );
        for (const h of [0.23, 0.66])
          parts.push(
            paint(
              new THREE.CylinderGeometry(0.347, 0.347, 0.05, 10).translate(px, h, pz),
              0x4d4a3e,
            ),
          );
      }
    }
  }
  return parts;
}

/** A wheeled field piece with its carriage raised clear of the wheels. */
export function archie(side: Side): Part[] {
  const iron = side === 'axis' ? 0x5b625d : 0x5b6146;
  return [
    box(1.9, 0.2, 0.28, 0, 0.64, 0.4, iron),
    box(0.62, 1.05, 0.85, 0, 1.08, 0.39, iron),
    box(0.5, 0.43, 0.89, 0, 1.65, 0.24, iron).rotateX(-0.24),
    box(1.14, 0.78, 0.1, 0, 1.56, -0.29, iron),
    beam(v(0, 1.6, 0.63), v(0, 3.88, -1.48), 0.09, 0x3d413a),
    beam(v(0, 1.56, 0.7), v(0, 2.55, -0.25), 0.145, iron),
    beam(v(0, 0.58, 0.6), v(0, 0.13, 2.25), 0.14, iron),
    ...wheel(-0.88, 0.68, 0.41, 0.68, iron),
    ...wheel(0.88, 0.68, 0.41, 0.68, iron),
  ];
}

function gunner(x: number, z: number, turn: number, coat: number): Part[] {
  return [
    box(0.41, 0.54, 0.25, 0, 1.15, 0, coat),
    paint(new THREE.SphereGeometry(0.122, 8, 6).translate(0, 1.52, -0.027), 0x9d7e61),
    paint(
      new THREE.SphereGeometry(1, 9, 5).scale(0.169, 0.079, 0.169).translate(0, 1.62, -0.02),
      coat,
    ),
    ...[-1, 1].flatMap((s) => [
      beam(v(s * 0.11, 0.93, 0), v(s * 0.14, 0.21, s * 0.13), 0.087, coat),
      box(0.15, 0.2, 0.29, s * 0.14, 0.12, s * 0.13 - 0.066, 0x473b30),
      beam(v(s * 0.19, 1.32, 0.015), v(s * 0.23, 1.06, -0.25), 0.076, coat),
    ]),
  ].map((g) => g.rotateY(turn).translate(x, 0, z));
}

/** Two staggered courses of sandbags and a crew around a pintle-mounted gun. */
export function gunPost(side: Side): Part[] {
  const iron = 0x373c38;
  const coat = side === 'axis' ? 0x686b60 : 0x756747;
  const parts = [
    paint(new THREE.CylinderGeometry(0.095, 0.19, 1.21, 9).translate(0, 0.6, 0), iron),
    box(0.22, 0.18, 0.63, 0, 1.21, -0.08, iron).rotateX(0.17),
    beam(v(0, 1.22, 0.02), v(0, 1.48, -1.26), 0.065, iron),
    box(0.28, 0.23, 0.32, -0.23, 1.13, -0.14, 0x736144),
    ...gunner(0.33, 0.67, -0.31, coat),
    ...gunner(-0.77, 0.21, -1.3, coat),
  ];
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 16; i++) {
      if (i === 0 || i === 15) continue;
      const a = ((i + (row % 2) * 0.5) * Math.PI) / 8;
      const r = 1.66 - row * 0.12;
      parts.push(
        paint(
          new THREE.CapsuleGeometry(0.165, 0.37, 2, 6)
            .rotateZ(Math.PI / 2)
            .scale(1, 0.71, 1.28)
            .rotateY(-a)
            .translate(Math.sin(a) * r, 0.14 + row * 0.21, Math.cos(a) * r),
          [0x9d8e69, 0x90825e, 0xa09473][(i + 2 * row) % 3]!,
        ),
      );
    }
  return parts;
}
