import { WING_BREAK, type FlightState } from '@df3d/sim';
import * as THREE from 'three';
import { dress, steps, type Joints } from './joints.ts';
import type { Shape } from './plans.ts';
import { surfacePiece, type Plan } from './surface.ts';

type Loose = Record<'leftWing' | 'rightWing' | 'tailplane' | 'fin', THREE.Group>;

const SIDES = [1, -1] as const;

/** Thin wings lift well only while their leading edge follows the air. */
const droop = (s: FlightState): number =>
  -Math.min(0.42, Math.max(0, s.angle * 1.1 - 0.05) + s.flaps * 0.26);

const roll = (s: FlightState, side: number): number =>
  -side * s.controls.roll * 0.34 * s.health.ailerons;

/** Wings with drooping leading edges; returns the inner part, which belongs to the hull. */
export function jetWings(
  shape: Shape,
  joints: Joints,
  loose: Loose,
  skin: THREE.Material,
): THREE.BufferGeometry[] {
  const { wing, hinge, aileron, flapTo } = shape;
  const { slat, flapFrom, flaperon } = shape.jet!;
  const cut = WING_BREAK;
  const trailing = flaperon
    ? [{ from: flapFrom, to: flapTo, hinge: hinge.flap, flaps: 0.35, rolls: 1 }]
    : [
        { from: flapFrom, to: flapTo, hinge: hinge.flap, flaps: 0.44, rolls: 0 },
        { ...aileron, hinge: hinge.aileron, flaps: 0, rolls: 1 },
      ];
  const inner: THREE.BufferGeometry[] = [];
  for (const side of SIDES) {
    const holder = loose[side > 0 ? 'rightWing' : 'leftWing'];
    const piece = (t0: number, t1: number, c0: number, c1: number): THREE.BufferGeometry =>
      dress(surfacePiece(wing, { side, t0, t1, c0, c1, ...steps(t1 - t0, c0) }));
    inner.push(piece(0.02, cut, 0, 1));
    const fixed: THREE.BufferGeometry[] = [];
    let from = cut;
    for (const s of trailing) {
      if (s.from - from > 1e-6) fixed.push(piece(from, s.from, slat, 1));
      fixed.push(piece(s.from, s.to, slat, s.hinge));
      joints.hang(
        holder,
        skin,
        wing,
        side,
        s.from,
        s.to,
        s.hinge,
        (f) => f.flaps * s.flaps + s.rolls * roll(f, side),
      );
      from = s.to;
    }
    fixed.push(piece(from, 0.965, slat, 1), piece(0.965, 1, 0, 1));
    joints.solid(holder, skin, fixed);
    joints.hang(holder, skin, wing, side, cut, 0.965, slat, droop, true);
  }
  return inner;
}

/** Turns a plan form drawn along the span upright, leaning outwards, or down below the hull. */
export function upright(
  g: THREE.BufferGeometry,
  at: { x: number; y: number },
  lean: number,
  side: 1 | -1,
  down = false,
): THREE.BufferGeometry {
  const turn = Math.PI / 2 - side * lean;
  return g.rotateZ(down ? -turn : turn).translate(side * at.x, at.y, 0);
}

/** A tailplane that turns as a whole, or foreplanes, and one or two fins with their rudders. */
export function jetTail(shape: Shape, joints: Joints, loose: Loose, skin: THREE.Material): void {
  const { tailplane, fin, finBase } = shape;
  const { slab, fins, rudder } = shape.jet!;
  const whole = { c0: 0, c1: 1 };
  for (const side of SIDES) {
    const post = (t: number): THREE.Vector3 =>
      new THREE.Vector3(side * t * tailplane.halfSpan, tailplane.y(t), slab.post);
    const ends = [post(slab.from), post(1)] as const;
    joints.pivot(
      loose.tailplane,
      dress(surfacePiece(tailplane, { side, t0: slab.from, t1: 1, ...whole, ...steps(0.6, 0) })),
      skin,
      ends[side > 0 ? 0 : 1],
      ends[side > 0 ? 1 : 0],
      slab.post < 0
        ? (s) => s.controls.pitch * 0.35 * s.health.elevator
        : (s) => (-s.controls.pitch * 0.4 - side * s.controls.roll * 0.1) * s.health.elevator,
    );
  }
  const place = { x: fins.x, y: finBase };
  for (const side of fins.x === 0 ? [1 as const] : SIDES) {
    const piece = (t0: number, t1: number, c0: number, c1: number): THREE.BufferGeometry =>
      dress(
        upright(
          surfacePiece(fin, { side: 1, t0, t1, c0, c1, ...steps(t1 - t0, c0) }),
          place,
          fins.lean,
          side,
        ),
      );
    const c = shape.hinge.rudder;
    joints.solid(loose.fin, skin, [
      piece(0, rudder.from, 0, 1),
      piece(rudder.from, rudder.to, 0, c),
      piece(rudder.to, 1, 0, 1),
    ]);
    const at = (t: number): THREE.Vector3 => hingeOf(fin, t, c, place, fins.lean, side);
    joints.pivot(
      loose.fin,
      piece(rudder.from + 0.0015, rudder.to - 0.0015, c, 1),
      skin,
      at(rudder.from),
      at(rudder.to),
      (s) => s.controls.yaw * 0.45 * s.health.rudder,
    );
  }
}

function hingeOf(
  fin: Plan,
  t: number,
  c: number,
  at: { x: number; y: number },
  lean: number,
  side: number,
): THREE.Vector3 {
  const up = t * fin.halfSpan;
  return new THREE.Vector3(
    side * (at.x + up * Math.sin(lean)),
    at.y + up * Math.cos(lean),
    fin.lead(t) + c * fin.chord(t),
  );
}
