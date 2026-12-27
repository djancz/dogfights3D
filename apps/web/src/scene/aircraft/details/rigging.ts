import type { AircraftId } from '@df3d/aircraft';
import { WING_BREAK } from '@df3d/sim';
import * as THREE from 'three';
import { sectionPoint, stationAt } from '../body.ts';
import type { Shape } from '../plans.ts';
import { section, type Plan } from '../surface.ts';
import { bar, type Bench } from './parts.ts';
import { BAYS } from './two-seat.ts';

const WIRE = 0x696761;
const WOOD = 0x806046;
const STEEL = 0x535748;

/** Point along a spar, a little way inside the wing so the fitting seats in the fabric. */
export function spar(plan: Plan, x: number, c: number, above: boolean): THREE.Vector3 {
  const t = Math.abs(x) / plan.halfSpan;
  const chord = plan.chord(t);
  const twist = plan.twist(t);
  const h = section(c, plan.thickness(t), plan.camber, above) * chord;
  const back = (c - 0.25) * chord;
  return new THREE.Vector3(
    x,
    plan.y(t) + h * Math.cos(twist) - back * Math.sin(twist) + (above ? -0.015 : 0.015),
    plan.lead(t) + 0.25 * chord + back * Math.cos(twist) + h * Math.sin(twist),
  );
}

/** Streamlined ash or steel strut, with the longer axis in the direction of flight. */
export function strut(a: THREE.Vector3, b: THREE.Vector3, width = 0.028): THREE.BufferGeometry {
  const along = b.clone().sub(a);
  return new THREE.CylinderGeometry(width, width * 0.88, along.length(), 12)
    .scale(0.65, 1, 1.65)
    .applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()),
    )
    .translate(...a.clone().lerp(b, 0.5).toArray());
}

export function rigging(id: AircraftId, shape: Shape, b: Bench): void {
  const wings = shape.wings!;
  const low = wings[0]!.plan;
  const high = shape.wing;
  const fokker = id === 'dr1';
  const albatros = id === 'albatros5a';
  // Its thick wings carry themselves: steel tubes in the shape of an N, and no wires.
  const bare = id === 'fokker7';
  const bays = BAYS[id];
  const cut = high.halfSpan * WING_BREAK;
  const wood = fokker ? 0x747752 : albatros || bare ? STEEL : WOOD;
  for (const side of [-1, 1]) {
    const outer = b.wingTrim[side < 0 ? 'leftWing' : 'rightWing'];
    const shell = (z: number, angle: number): THREE.Vector3 => {
      const [x, y] = sectionPoint(stationAt(shape.fuselage, z), angle);
      return new THREE.Vector3(side * (x - 0.015), y - 0.017, z);
    };
    const wire = (a: THREE.Vector3, c: THREE.Vector3, r = 0.004): void => {
      if (bare) return;
      if (Math.abs(a.x) > Math.abs(c.x)) [a, c] = [c, a];
      if (Math.abs(a.x) > cut) outer.push({ geometry: bar(a, c, r), colour: WIRE });
      else if (Math.abs(c.x) > cut) {
        const joint = a.clone().lerp(c, (side * cut - a.x) / (c.x - a.x));
        b.add(WIRE, bar(a, joint, r));
        outer.push({ geometry: bar(joint, c, r), colour: WIRE });
      } else b.add(WIRE, bar(a, c, r));
    };
    const upperX = side * high.halfSpan * (fokker ? 0.654 : albatros ? 0.69 : 0.7);
    const lowerX = side * low.halfSpan * (fokker ? 0.815 : albatros ? 0.68 : 0.69);
    const foot = spar(low, lowerX, fokker ? 0.4 : albatros ? 0.36 : 0.25, true);
    const head = spar(high, upperX, fokker ? 0.41 : 0.22, false);
    if (fokker) {
      const mid = wings[1]!.plan;
      outer.push(
        { geometry: strut(foot, spar(mid, upperX, 0.4, false), 0.036), colour: wood },
        { geometry: strut(spar(mid, upperX, 0.4, true), head, 0.036), colour: wood },
      );
      // Ash skids under the lowest wing tips.
      const tip = side * low.halfSpan * 0.968;
      const front = spar(low, tip, 0.21, false);
      const rear = spar(low, tip, 0.51, false);
      const shoe = rear.clone().add(new THREE.Vector3(0, -0.15, 0.2));
      outer.push({ geometry: bar(front, shoe, 0.017, 0.013), colour: WOOD });
      outer.push({ geometry: bar(rear, shoe, 0.017, 0.013), colour: WOOD });
    } else if (bays) {
      // Bay after bay outwards: two struts, and wires crossing between them.
      let last = { high: side * 0.5, low: side * 0.45 };
      for (const bay of bays) {
        const [upper, lower] = [side * bay.high, side * bay.low];
        const pair = [0.2, 0.68].map((c) => ({
          foot: spar(low, lower, c, true),
          head: spar(high, upper, c, false),
          root: spar(low, last.low, c, true),
          top: spar(high, last.high, c, false),
        }));
        for (const p of pair) {
          const post = { geometry: strut(p.foot, p.head, 0.032), colour: wood };
          if (Math.abs(upper) > cut) outer.push(post);
          else b.add(post.colour, post.geometry);
          wire(p.root, p.head, 0.0045);
          wire(p.top, p.foot);
        }
        wire(pair[0]!.foot, pair[1]!.head, 0.003);
        wire(pair[1]!.foot, pair[0]!.head, 0.003);
        last = { high: upper, low: lower };
      }
      // The long tips of the upper wing hang on wires of their own.
      const reach = high.halfSpan * 0.9;
      if (reach - Math.abs(last.high) > 1.3) {
        const post = spar(high, last.high, 0.3, true).add(new THREE.Vector3(0, 0.5, 0));
        outer.push({ geometry: strut(spar(high, last.high, 0.3, true), post, 0.02), colour: wood });
        wire(post, spar(high, side * reach, 0.3, true));
        wire(post, spar(high, side * 0.5, 0.3, true));
        wire(spar(low, last.low, 0.25, true), spar(high, side * reach, 0.25, false));
      }
    } else {
      const rearHead = spar(high, upperX, 0.69, false);
      const rearFoot = albatros ? foot : spar(low, lowerX, 0.69, true);
      outer.push({ geometry: strut(foot, head), colour: wood });
      outer.push({ geometry: strut(rearFoot, rearHead), colour: wood });
      if (bare) outer.push({ geometry: strut(rearFoot, head, 0.02), colour: wood });
      if (id === 'spad13')
        // Thin posts in the middle keep the long wires from shaking.
        for (const c of [0.22, 0.69])
          b.add(
            wood,
            strut(spar(low, lowerX * 0.44, c, true), spar(high, upperX * 0.44, c, false), 0.016),
          );
      if (albatros) {
        // The small auxiliary brace characteristic of the D.Va.
        const toe = spar(low, lowerX - side * 0.09, 0.12, true);
        outer.push({ geometry: strut(toe, foot.clone().lerp(head, 0.25), 0.015), colour: wood });
      }
      for (const [upper, lower, c] of [
        [head, foot, 0.25],
        [rearHead, rearFoot, 0.69],
      ] as const) {
        const root = spar(low, side * 0.43, c, true);
        wire(root, upper, 0.0045);
        if (!albatros)
          wire(
            root.clone().add(new THREE.Vector3(0, 0, 0.041)),
            upper.clone().add(new THREE.Vector3(0, 0, 0.041)),
          );
        wire(spar(high, side * 0.46, c, false), lower);
      }
      if (!albatros) {
        wire(foot, rearHead, 0.003);
        wire(rearFoot, head, 0.003);
      }
    }

    const front = shell(fokker ? -0.9 : -1.02, 0.66);
    const rear = shell(id === 'se5a' ? -0.1 : -0.34, 0.61);
    const upperFront = spar(high, side * (fokker ? 0.55 : 0.53), 0.23, false);
    const upperRear = spar(high, side * (fokker ? 0.46 : 0.54), 0.66, false);
    b.add(wood, strut(front, upperFront, 0.027), strut(rear, upperRear, 0.025));
    if (fokker || albatros || bare) b.add(wood, strut(rear, upperFront, 0.022));
    if (!fokker) {
      wire(front, upperRear, 0.003);
      wire(rear, upperFront, 0.003);
    }
    if (id === 'se5a' || id === 'camel' || id === 're8') {
      const tail = spar(shape.tailplane, side * shape.tailplane.halfSpan * 0.57, 0.39, false);
      b.add(WIRE, bar(shell(tail.z + 0.15, -1.19), tail, 0.009));
    }
  }
}
