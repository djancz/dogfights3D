import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import * as THREE from 'three';
import type { Shape } from '../plans.ts';
import { bar, duct, HOLE, hoop, rail, STEEL, type Bench } from './parts.ts';
import { cowlRing, exhaust, radialEngine } from './radial.ts';

const BLUE = 0x55636c;
const GREEN = 0x3c4a35;
const GREY = 0x5b605f;

/** Barrels in the leading edges of the wings. */
function wingGuns(b: Bench, id: AircraftId, { wing }: Shape, thick: number, out: number): void {
  for (const g of AIRCRAFT[id].guns) {
    if (Math.abs(g.x) < 0.6) continue;
    const t = Math.abs(g.x) / wing.halfSpan;
    const at = { x: g.x, y: wing.y(t), z: wing.lead(t) + 0.12 };
    b.add(HOLE, bar(at, { ...at, z: at.z - 0.135 }, thick * 1.7));
    if (out > 0) b.add(STEEL, bar(at, { ...at, z: at.z - 0.12 - out }, thick, thick * 0.85));
  }
}

const mast = (y: number, z: number, high: number, lean: number): THREE.BufferGeometry =>
  bar({ x: 0, y, z }, { x: 0, y: y + high, z: z + lean }, 0.032, 0.014).scale(0.55, 1, 1);

const pitot = ({ wing }: Shape, t: number): THREE.BufferGeometry => {
  const at = { x: -t * wing.halfSpan, y: wing.y(t), z: wing.lead(t) };
  return bar(at, { ...at, z: at.z - 0.48 }, 0.014, 0.009);
};

export function buildCorsair(b: Bench, shape: Shape): void {
  const { canopy, cowl, fuselage, wing } = shape;
  for (const z of [0.5, 0.78, 1.0, 1.24, 1.48, 1.72]) b.add(BLUE, hoop(canopy, z, 0.026));
  for (const a of [0.3, 0.95, Math.PI - 0.95, Math.PI - 0.3])
    b.add(BLUE, ...rail(canopy, a, 0.5, 1.85));
  b.skinned.push(cowlRing(cowl!));
  radialEngine(b, cowl!, fuselage[0]!.z);
  for (const s of [1, -1]) {
    for (const [x, y] of [
      [0.3, -0.7],
      [0.42, -0.64],
      [0.53, -0.56],
    ] as const)
      exhaust(b, s * x, y, -1.5, 0.05);
    // Air for the oil coolers and the blower comes through the roots of the wings.
    const t = 1.05 / wing.halfSpan;
    b.add(
      HOLE,
      new THREE.BoxGeometry(0.72, 0.13, 0.05)
        .rotateZ(-s * 0.41)
        .translate(s * 1.05, wing.y(t) - 0.01, wing.lead(t) + 0.015),
    );
  }
  wingGuns(b, 'f4u1', shape, 0.02, 0);
  // It stands beside the middle, out of the sight.
  b.add(BLUE, mast(0.62, -0.55, 0.75, -0.12).translate(0.26, -0.04, 0));
  b.add(STEEL, pitot(shape, 0.88));
}

export function buildHayabusa(b: Bench, shape: Shape): void {
  const { canopy, cowl, fuselage } = shape;
  b.add(GREEN, hoop(canopy, -0.2, 0.035), hoop(canopy, 0.16, 0.022), hoop(canopy, 0.62, 0.035));
  for (const a of [0.68, Math.PI - 0.68]) b.add(GREEN, ...rail(canopy, a, -0.5, -0.2));
  for (const a of [-0.2, Math.PI + 0.2]) b.add(GREEN, ...rail(canopy, a, -0.5, 1.2));
  b.skinned.push(cowlRing(cowl!), duct(0, 0.55, -2.3, -1.2, 0.3, 0.16));
  b.add(HOLE, new THREE.BoxGeometry(0.22, 0.075, 0.02).translate(0, 0.565, -2.305));
  // The oil cooler sits in the mouth of the cowling.
  b.add(0x6f6a55, new THREE.TorusGeometry(0.33, 0.045, 10, 32).translate(0, 0, cowl!.front + 0.05));
  radialEngine(b, cowl!, fuselage[0]!.z);
  for (const s of [1, -1]) {
    exhaust(b, s * 0.52, -0.3, -1.12, 0.055);
    b.add(HOLE, bar({ x: s * 0.2, y: 0.54, z: -2.05 }, { x: s * 0.2, y: 0.54, z: -1.3 }, 0.034));
    // Racks for tanks under the wings.
    b.add(GREY, new THREE.BoxGeometry(0.05, 0.12, 0.5).translate(s * 1.95, -0.33, 0));
  }
  b.add(GREEN, mast(0.62, 1.55, 0.72, 0.06));
  b.add(STEEL, pitot(shape, 0.8));
}

export function buildWuerger(b: Bench, shape: Shape): void {
  const { canopy, cowl, fuselage } = shape;
  b.add(GREY, hoop(canopy, -0.24, 0.05), hoop(canopy, -0.18, 0.025), hoop(canopy, 1.06, 0.03));
  for (const a of [0.72, Math.PI - 0.72]) b.add(GREY, ...rail(canopy, a, -0.56, -0.24));
  for (const a of [-0.1, Math.PI + 0.1]) b.add(GREY, ...rail(canopy, a, -0.24, 2));
  // Armour behind the head.
  b.add(GREY, new THREE.BoxGeometry(0.3, 0.3, 0.03).rotateX(-0.2).translate(0, 0.86, 0.74));
  b.skinned.push(cowlRing(cowl!));
  // A fan of twelve blades pushes the air past the cylinders.
  radialEngine(b, cowl!, fuselage[0]!.z);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    b.add(
      0x2a2d2e,
      new THREE.BoxGeometry(0.13, 0.4, 0.02)
        .rotateY(0.6)
        .translate(0, 0.25, 0)
        .rotateZ(a)
        .translate(0, 0, cowl!.front + 0.1),
    );
  }
  for (const s of [1, -1]) {
    for (let i = 0; i < 4; i++) exhaust(b, s * (0.6 - 0.02 * i), 0.1 - i * 0.13, -1.32, 0.036);
    b.add(HOLE, bar({ x: s * 0.17, y: 0.6, z: -2.1 }, { x: s * 0.17, y: 0.61, z: -1.2 }, 0.03));
  }
  wingGuns(b, 'fw190a8', shape, 0.024, 0.32);
  b.add(STEEL, pitot(shape, 0.86));
  b.add(GREY, mast(0.62, 2.2, 0.02, 0));
}
