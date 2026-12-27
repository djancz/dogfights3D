import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loftBody, stationAt } from '../body.ts';
import { paint, type Joints } from '../joints.ts';
import type { Shape } from '../plans.ts';
import type { Leg } from './gear.ts';
import { bar, duct, HOLE, hoop, pilot, rail, RUBBER, STEEL, wheel, type Bench } from './parts.ts';
import { cowlRing, exhaust, radialEngine } from './radial.ts';

const GREEN = 0x3f4b39;
const BLUE = 0x55636c;
const GREY = 0x9ca08e;

function fittings(
  b: Bench,
  shape: Shape,
  id: AircraftId,
  frame: number,
  hoops: readonly number[],
): void {
  const { canopy, cowl, fuselage, wing } = shape;
  const { gear, guns, turrets } = AIRCRAFT[id];
  b.skinned.push(cowlRing(cowl!));
  radialEngine(b, cowl!, fuselage[0]!.z);
  b.add(frame, ...hoops.map((z) => hoop(canopy, z, 0.027)));
  for (const a of [-0.23, 0.61, Math.PI - 0.61, Math.PI + 0.23])
    b.add(frame, ...rail(canopy, a, hoops[0]!, hoops.at(-1)!));

  for (const s of [1, -1]) exhaust(b, s * cowl!.radius * 0.8, -0.44, cowl!.back + 0.36, 0.057);
  for (const g of guns) {
    const at = { x: g.x, y: g.y, z: g.z };
    b.add(HOLE, bar(at, { ...at, z: at.z + 0.65 }, 0.036));
  }
  for (const t of turrets) {
    const at = new THREE.Vector3(t.x, t.y, t.z);
    const along = new THREE.Vector3(...t.facing).normalize();
    const length = t.weapon === 'browning50' ? 0.92 : 0.56;
    b.add(HOLE, bar(at, at.clone().addScaledVector(along, length), 0.022, 0.014));
  }

  const tip = { x: -wing.halfSpan * 0.83, y: wing.y(0.83), z: wing.lead(0.83) };
  b.add(STEEL, bar(tip, { ...tip, z: tip.z - 0.52 }, 0.015, 0.009));
  const tail = gear.tail.z - 0.28;
  const hook = { x: 0, y: stationAt(fuselage, tail).bottom - 0.07, z: tail };
  b.add(
    STEEL,
    bar(hook, { x: 0, y: stationAt(fuselage, tail - 0.94).bottom + 0.04, z: tail - 0.94 }, 0.027),
    bar(hook, { ...hook, y: hook.y - 0.07, z: hook.z + 0.1 }, 0.031),
  );
}

export function rearCrew(b: Bench, y: number, z: number, frame: number): void {
  for (const p of pilot({ x: 0, y: 0, z: 0 }, frame)) {
    p.geometry.rotateY(Math.PI).translate(0, y, z);
    b.plain.push(p);
  }
}

export function buildVal(b: Bench, shape: Shape): void {
  fittings(b, shape, 'd3a1', GREEN, [-0.89, -0.47, 0.06, 0.51, 0.96, 1.48, 1.92, 2.37]);
  rearCrew(b, 0.9, 1.75, GREEN);
  // The fork hinges under the fuselage and carries the bomb ahead of its crossbar.
  for (const s of [-1, 1])
    b.add(STEEL, bar({ x: s * 0.27, y: -0.63, z: 0.39 }, { x: s * 0.2, y: -0.94, z: -0.3 }, 0.026));
  b.add(STEEL, bar({ x: -0.2, y: -0.94, z: -0.3 }, { x: 0.2, y: -0.94, z: -0.3 }, 0.024));
}

export function buildKate(b: Bench, shape: Shape): void {
  fittings(b, shape, 'b5n2', GREEN, [-1.12, -0.68, -0.16, 0.37, 0.91, 1.46, 1.93, 2.42, 2.86]);
  b.plain.push(...pilot({ x: 0, y: 0.99, z: 0.97 }, GREEN));
  rearCrew(b, 0.92, 2.25, GREEN);
  for (const z of [-0.68, 0.81])
    b.add(GREY, new THREE.BoxGeometry(0.24, 0.15, 0.15).translate(0, -0.856, z));
}

export function buildAvenger(b: Bench, shape: Shape): void {
  fittings(b, shape, 'tbf1', BLUE, [-1.46, -1.02, -0.47, 0.12, 0.71, 1.29, 1.88]);
  const { y, z, radius } = shape.turretDome!;
  b.add(
    BLUE,
    new THREE.TorusGeometry(radius * 0.99, 0.021, 8, 36).rotateX(Math.PI / 2).translate(0, y, z),
    new THREE.TorusGeometry(radius * 0.99, 0.016, 8, 36, Math.PI).translate(0, y, z),
  );
  rearCrew(b, y + 0.27, z - 0.07, BLUE);
  b.skinned.push(duct(0, 0.79, -3.08, -2.52, 0.38, 0.16));
  b.add(HOLE, new THREE.BoxGeometry(0.28, 0.065, 0.018).translate(0, 0.805, -3.09));
  // The tunnel gun fires through the opening behind the bay.
  b.add(HOLE, new THREE.BoxGeometry(0.26, 0.075, 0.34).rotateX(0.21).translate(0, -0.964, 4.18));
}

/** The wheel protrudes below the spat and rises on the same leg. */
export function spattedLeg(id: AircraftId, shape: Shape, side: 1 | -1): Leg {
  const { main } = AIRCRAFT[id].gear;
  const { pivot: at, door, wheelWidth } = shape.leg;
  const pivot = new THREE.Vector3(side * at.x, at.y, at.z);
  const x = side * main.x - pivot.x;
  const y = main.y + main.radius - pivot.y;
  const z = main.z - pivot.z;
  const spat = loftBody(
    [
      { z: z - 0.49, top: y + 0.19, bottom: y - 0.03, half: 0.055 },
      { z: z - 0.34, top: y + 0.53, bottom: y - 0.2, half: 0.16 },
      { z: z - 0.12, top: y + 0.77, bottom: y - 0.27, half: 0.218 },
      { z: z + 0.16, top: y + 0.75, bottom: y - 0.26, half: 0.218 },
      { z: z + 0.39, top: y + 0.57, bottom: y - 0.14, half: 0.15 },
      { z: z + 0.65, top: y + 0.31, bottom: y + 0.04, half: 0.03 },
    ],
    24,
    22,
  ).translate(x, 0, 0);
  const strut = bar({ x: 0, y: 0.15, z: 0 }, { x, y: y + 0.47, z }, 0.14, 0.17);
  return {
    pivot,
    axis: new THREE.Vector3(1, 0, 0),
    fold: 0,
    parts: [
      { geometry: strut, colour: door },
      { geometry: spat, colour: door },
      {
        geometry: wheel(0, 0, 0, main.radius)
          .scale(wheelWidth / (main.radius * 0.68), 1, 1)
          .translate(x, y, z),
        colour: RUBBER,
      },
    ],
  };
}

export function hangDiveBrakes(
  shape: Shape,
  joints: Joints,
  wings: readonly THREE.Group[],
  material: THREE.Material,
): void {
  const { underwingBrake, wing } = shape;
  if (!underwingBrake) return;
  const { from, to, chord } = underwingBrake;
  for (const side of [-1, 1]) {
    const at = (t: number): THREE.Vector3 =>
      new THREE.Vector3(
        side * t * wing.halfSpan,
        wing.y(t) - wing.chord(t) * wing.thickness(t) * 0.54 - 0.045,
        wing.lead(t) + chord * wing.chord(t),
      );
    const [a, b] = side > 0 ? [at(from), at(to)] : [at(to), at(from)];
    const axis = b.clone().sub(a);
    const turn = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(1, 0, 0),
      axis.clone().normalize(),
    );
    const middle = a.clone().lerp(b, 0.5);
    const parts = [0.03, 0.15].map((z) =>
      paint(
        new THREE.BoxGeometry(axis.length(), 0.032, 0.085)
          .translate(0, 0, z)
          .applyQuaternion(turn)
          .translate(middle.x, middle.y, middle.z),
        GREY,
      ),
    );
    for (const share of [0.06, 0.5, 0.94]) {
      const pin = a.clone().lerp(b, share);
      parts.push(
        paint(
          new THREE.BoxGeometry(0.043, 0.065, 0.24).translate(pin.x, pin.y, pin.z + 0.075),
          GREY,
        ),
      );
    }
    joints.pivot(
      wings[side > 0 ? 1 : 0]!,
      mergeGeometries(parts),
      material,
      a,
      b,
      (s) => s.airBrakes * 1.25,
    );
  }
}
