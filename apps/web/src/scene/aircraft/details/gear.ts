import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import * as THREE from 'three';
import type { Shape } from '../plans.ts';
import { bar, RUBBER, STEEL, wheel, type Trim } from './parts.ts';

/** One main leg around its hinge, hanging down; the model swings and lifts it. */
export interface Leg {
  pivot: THREE.Vector3;
  axis: THREE.Vector3;
  /** Angle (rad) from hanging down to folded away. */
  fold: number;
  /** Way from hanging down to the well, for legs that are pulled up; they stay in sight. */
  lift?: THREE.Vector3;
  parts: Trim[];
}

const WELL = 0x6f7a66;
const HUB = 0x5c6163;

function fork(x: number, y0: number, y1: number, z: number, wide: number): THREE.BufferGeometry[] {
  return [-1, 1].map((s) =>
    bar({ x: x + s * wide, y: y0, z }, { x: x + s * wide, y: y1, z }, 0.05),
  );
}

/** The leg of one side: 1 = right, −1 = left. */
export function mainLeg(id: AircraftId, shape: Shape, side: 1 | -1): Leg {
  const { main } = AIRCRAFT[id].gear;
  const { pivot, folds, door, wheelWidth } = shape.leg;
  const hinge = new THREE.Vector3(pivot.x * side, pivot.y, pivot.z);
  const axle = new THREE.Vector3(main.x * side, main.y + main.radius, main.z).sub(hinge);
  const parts: Trim[] = [];
  const add = (colour: number, ...gs: THREE.BufferGeometry[]): void => {
    for (const geometry of gs) parts.push({ geometry, colour });
  };
  const r = main.radius;
  const flat = wheelWidth / (r * 0.68);
  add(RUBBER, wheel(0, 0, 0, r).scale(flat, 1, 1).translate(axle.x, axle.y, axle.z));
  add(
    HUB,
    new THREE.CylinderGeometry(r * 0.58, r * 0.58, wheelWidth * 0.7, 20)
      .rotateZ(Math.PI / 2)
      .translate(axle.x, axle.y, axle.z),
  );
  if (folds === 'up') {
    // Three struts from the lower edge of the hull to the wheel, worked by a chain and a crank.
    const foot = { x: axle.x - side * wheelWidth * 0.7, y: axle.y, z: axle.z };
    const knee = { x: foot.x * 0.6, y: foot.y * 0.6, z: foot.z * 0.6 };
    add(WELL, bar({ x: -side * 0.1, y: 0.1, z: 0 }, knee, 0.05), bar(knee, foot, 0.044));
    add(STEEL, bar(foot, axle, 0.036));
    add(WELL, bar({ x: side * 0.12, y: 0.3, z: 0.02 }, knee, 0.03));
    add(WELL, bar({ x: -side * 0.08, y: 0.02, z: 0.3 }, foot, 0.034));
    // The wheel comes to rest flush with the skin.
    const lift = new THREE.Vector3(side * (0.57 - main.x), 1.03, 0);
    return { pivot: hinge, axis: new THREE.Vector3(1, 0, 0), fold: 0, lift, parts };
  }
  if (folds !== 'back') {
    // A single leg on the inner side of the wheel, its cover plate on the outer side.
    const foot = { x: axle.x - side * wheelWidth * 0.75, y: axle.y, z: axle.z };
    const knee = { x: foot.x * 0.45, y: axle.y * 0.52, z: axle.z * 0.52 };
    add(WELL, bar({ x: 0, y: 0, z: 0 }, knee, 0.062));
    add(STEEL, bar(knee, foot, 0.042));
    add(STEEL, bar(foot, axle, 0.03));
    const plate = new THREE.BoxGeometry(0.018, Math.abs(axle.y) * 0.93, 0.34);
    plate
      .rotateX(Math.atan2(axle.z, -axle.y))
      .translate(axle.x * 0.62 + side * (wheelWidth * 0.62), axle.y * 0.49, axle.z * 0.5);
    add(door, plate);
    const cap = new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.018, 22, 1, false, 0, Math.PI);
    cap
      .rotateZ(Math.PI / 2)
      .rotateX(-Math.PI / 2)
      .translate(axle.x + side * wheelWidth * 0.62, axle.y + 0.02, axle.z);
    add(door, cap);
  } else {
    add(WELL, ...fork(axle.x, 0, axle.y * 0.55, axle.z * 0.3, wheelWidth * 0.95));
    add(STEEL, ...fork(axle.x, axle.y * 0.5, axle.y, axle.z * 0.75, wheelWidth * 0.95));
    add(
      STEEL,
      bar(
        { x: axle.x - 0.3, y: axle.y, z: axle.z },
        { x: axle.x + 0.3, y: axle.y, z: axle.z },
        0.05,
      ),
    );
    add(WELL, bar({ x: 0, y: axle.y * 0.45, z: axle.z * 0.4 }, { x: 0, y: 0.05, z: 0.85 }, 0.045));
    for (const s of [-1, 1])
      add(
        door,
        new THREE.BoxGeometry(0.02, 0.5, 1.5).rotateZ(s * 0.16).translate(s * 0.44, -0.28, 0.35),
      );
  }
  const axis = {
    outward: new THREE.Vector3(0, 0, side),
    inward: new THREE.Vector3(0, 0, -side),
    back: new THREE.Vector3(-1, 0, 0),
  }[folds];
  return { pivot: hinge, axis, fold: folds === 'back' ? 1.5 : 1.54, parts };
}

/** A tail wheel that swings forward into the hull. */
export function tailLeg(id: AircraftId): Leg {
  const { tail } = AIRCRAFT[id].gear;
  const pivot = new THREE.Vector3(0, 0.02, tail.z - 0.2);
  const parts = tailWheel(id);
  for (const p of parts) p.geometry.translate(-pivot.x, -pivot.y, -pivot.z);
  return { pivot, axis: new THREE.Vector3(1, 0, 0), fold: 1.5, parts };
}

/** The tail wheel with its strut. */
export function tailWheel(id: AircraftId): Trim[] {
  const { tail } = AIRCRAFT[id].gear;
  const y = tail.y + tail.radius + 0.04;
  return [
    { geometry: wheel(0, y, tail.z, tail.radius), colour: RUBBER },
    ...[-1, 1].map((s) => ({
      geometry: bar(
        { x: s * tail.radius * 0.5, y, z: tail.z },
        { x: s * tail.radius * 0.35, y: y + tail.radius * 1.15, z: tail.z - 0.04 },
        0.012,
      ),
      colour: STEEL,
    })),
    {
      geometry: bar(
        { x: 0, y: y + tail.radius * 1.1, z: tail.z - 0.04 },
        { x: 0, y: 0.02, z: tail.z - 0.2 },
        0.032,
      ),
      colour: STEEL,
    },
  ];
}
