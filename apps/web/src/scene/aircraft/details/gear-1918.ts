import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import type { FlightState } from '@df3d/sim';
import * as THREE from 'three';
import { loftBody, sectionPoint, stationAt } from '../body.ts';
import type { Shape } from '../plans.ts';
import type { Leg } from './gear.ts';
import { bar, RUBBER, type Trim } from './parts.ts';
import { strut } from './rigging.ts';

/** Fixed vee legs and fabric-covered wheels, with the axle in a split spreader. */
export function fixedLeg(id: AircraftId, shape: Shape, side: 1 | -1): Leg {
  const { main } = AIRCRAFT[id].gear;
  const { pivot: front, wheelWidth: width, door } = shape.leg;
  const pivot = new THREE.Vector3(side * front.x, front.y, front.z);
  const axle = new THREE.Vector3(side * main.x, main.y + main.radius, main.z);
  const foot = axle.clone().add(new THREE.Vector3(-side * width * 0.65, 0, 0));
  const rearZ = main.z + 0.62;
  const [rx, ry] = sectionPoint(stationAt(shape.fuselage, rearZ), -0.68);
  const rear = new THREE.Vector3(side * rx * 0.92, ry + 0.025, rearZ);
  const r = main.radius;
  const cover = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, -0.044),
      new THREE.Vector2(r * 0.86, -0.029),
      new THREE.Vector2(r * 0.86, 0.027),
      new THREE.Vector2(r * 0.38, 0.042),
      new THREE.Vector2(0, 0.05),
    ],
    32,
  ).rotateZ((side * -Math.PI) / 2);
  const parts: Trim[] = [
    {
      geometry: new THREE.TorusGeometry(r * 0.88, r * 0.12, 12, 36)
        .rotateY(Math.PI / 2)
        .translate(...axle.toArray()),
      colour: RUBBER,
    },
    { geometry: cover.translate(...axle.toArray()), colour: door },
    {
      geometry: new THREE.CylinderGeometry(0.043, 0.043, width * 1.32, 16)
        .rotateZ(Math.PI / 2)
        .translate(...axle.toArray()),
      colour: 0x474538,
    },
    { geometry: strut(pivot, foot, 0.036), colour: door },
    { geometry: strut(rear, foot, 0.033), colour: door },
    {
      geometry: bar(axle, new THREE.Vector3(-0.02 * side, axle.y, axle.z), 0.027),
      colour: 0x4c4940,
    },
  ];
  const span = Math.abs(foot.x);
  const spreader =
    id === 'dr1'
      ? loftBody(
          [
            { z: -0.02, top: 0.041, bottom: -0.027, half: 0.199 },
            { z: span * 0.75, top: 0.041, bottom: -0.027, half: 0.199 },
            { z: span - 0.055, top: 0.038, bottom: -0.024, half: 0.163 },
            { z: span + 0.01, top: 0.024, bottom: -0.017, half: 0.1 },
          ],
          15,
          20,
        )
          .rotateY((side * Math.PI) / 2)
          .translate(0, axle.y + 0.009, axle.z + 0.07)
      : new THREE.SphereGeometry(1, 20, 12)
          .scale(span / 2 + 0.032, 0.023, 0.049)
          .translate(foot.x / 2, axle.y + 0.009, axle.z);
  parts.push({
    geometry: spreader,
    colour: door,
  });
  for (const part of parts) part.geometry.translate(-pivot.x, -pivot.y, -pivot.z);
  return { pivot, axis: new THREE.Vector3(1, 0, 0), fold: 0, parts };
}

export function skidLeg(id: AircraftId, shape: Shape): Leg {
  const { tail } = AIRCRAFT[id].gear;
  const z = tail.z - 0.4;
  const pivot = new THREE.Vector3(0, stationAt(shape.fuselage, z).bottom + 0.03, z);
  const bend = new THREE.Vector3(0, tail.y + 0.078, tail.z - 0.14);
  const shoe = new THREE.Vector3(0, tail.y + 0.047, tail.z);
  const parts = [
    { geometry: strut(pivot, bend, 0.043), colour: 0x705238 },
    { geometry: strut(bend, shoe, 0.031), colour: 0x705238 },
    {
      geometry: bar(shoe, shoe.clone().add(new THREE.Vector3(0, 0.018, 0.11)), 0.024, 0.016),
      colour: 0x37332a,
    },
  ];
  for (const part of parts) part.geometry.translate(-pivot.x, -pivot.y, -pivot.z);
  return { pivot, axis: new THREE.Vector3(1, 0, 0), fold: 0, parts };
}

/** When the aircraft stands nose up, the contact patch rolls aft from the simulated contact point. */
export function fixedTravel(s: FlightState, i: number, radius: number): number {
  const depth = s.touch.wheels[i]!;
  if (depth <= 0) return 0;
  const { x, y, z, w } = s.attitude;
  const up = 1 - 2 * (x * x + z * z);
  if (up < 0.5) return depth;
  const back = 2 * (y * z - w * x);
  return (depth + radius * Math.hypot(up, back)) / up - radius;
}
