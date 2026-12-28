import { AIRCRAFT, AIRCRAFT_IDS } from '@df3d/aircraft';
import { createFlight, type FlightState } from '@df3d/sim';
import { quat, vec } from '@df3d/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { loftBody, stationAt } from './body.ts';
import { jetGear } from './details/gear-jet.ts';
import { details } from './details/index.ts';
import { hidden, holderOf } from './details/jet-stores.ts';
import type { Leg } from './details/gear.ts';
import { loftHollow } from './hollow.ts';
import { jetTail, jetWings } from './jet-frame.ts';
import { Joints } from './joints.ts';
import { SHAPES } from './shapes.ts';

/** Those with an afterburner; the first jets are built like aircraft with a propeller. */
const JETS = AIRCRAFT_IDS.filter((id) => {
  const { engine } = AIRCRAFT[id];
  return engine.kind === 'jet' && engine.wet !== undefined;
});

const boxOf = (o: THREE.Object3D): THREE.Box3 => {
  o.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(o, true);
};

/** The parts of a leg as the model shows them; `down` runs from 0 (folded) to 1. */
function stand(leg: Leg, down: number): THREE.Group {
  const g = new THREE.Group();
  for (const p of leg.parts) g.add(new THREE.Mesh(p.geometry));
  g.setRotationFromAxisAngle(leg.axis, (1 - down) * leg.fold);
  g.position.copy(leg.pivot);
  return g;
}

it('has a drawing for every jet', () => {
  expect(JETS.length).toBeGreaterThan(0);
  for (const id of JETS) expect(SHAPES[id].jet, id).toBeDefined();
});

describe.each(JETS)('%s', (id) => {
  const shape = SHAPES[id];
  const jet = shape.jet!;
  const spec = AIRCRAFT[id];

  it('has closed hulls, and intakes that are open in front', () => {
    for (const { stations } of jet.bodies) {
      const g = loftBody(stations, 20, 16);
      g.computeBoundingBox();
      expect(g.boundingBox!.min.z).toBeCloseTo(stations[0]!.z, 5);
    }
    for (const h of jet.intakes) {
      const { outside, duct } = loftHollow(h);
      const at = outside.getAttribute('position');
      const mouth = h.stations[0]!;
      const middle = new THREE.Vector3(h.x, (mouth.top + mouth.bottom) / 2, mouth.z - 1);
      const ray = new THREE.Raycaster(middle, new THREE.Vector3(0, 0, 1));
      // Straight into the mouth nothing is in the way until the end of the duct.
      const walls = [outside, ...duct.map((d) => d.geometry)].map((g) => new THREE.Mesh(g));
      const first = ray.intersectObjects(walls)[0];
      expect(at.count).toBeGreaterThan(100);
      expect(first!.distance).toBeGreaterThan(1.5);
    }
  });

  it('follows the data with its wings, fins, nozzles and wheels', () => {
    expect(shape.wing.lead(1) - shape.wing.lead(0)).toBeGreaterThan(1.5);
    expect(jet.nozzle.to).toBeCloseTo(spec.engine.mounts[0]!.z, 1);
    expect(Math.abs(jet.fins.x - (spec.fin.apart ?? 0))).toBeLessThan(0.25);
    expect(shape.tailplane.halfSpan * 2).toBeCloseTo(spec.tailplane.span, 1);
    const { legs } = jetGear(id, shape);
    const { main, tail } = spec.gear;
    legs.forEach((leg, i) => {
      const { min, max } = boxOf(stand(leg, 1));
      const place = i < 2 ? main : tail;
      expect(min.y).toBeCloseTo(place.y, 1);
      if (i === 0) expect(min.x).toBeCloseTo(-main.x - shape.leg.wheelWidth / 2, 1);
      if (i === 1) expect(max.x).toBeCloseTo(main.x + shape.leg.wheelWidth / 2, 1);
    });
  });

  it('folds its wheels into the hull', () => {
    const { legs } = jetGear(id, shape);
    for (const leg of legs) {
      const { min } = boxOf(stand(leg, 0));
      const z = leg.pivot.z;
      const depths = [stationAt(shape.fuselage, z).bottom];
      for (const h of jet.intakes)
        if (z > h.stations[0]!.z) depths.push(stationAt(h.stations, z).bottom);
      expect(min.y).toBeGreaterThan(Math.min(...depths) - 0.12);
    }
  });

  it('hangs every missile on something', () => {
    const b = details(id, shape);
    const seen = (spec.missiles ?? []).filter((m) => !hidden(id, m.missile));
    // The Su-57 carries all of them inside.
    expect(seen.length).toBeGreaterThan(id === 'su57' ? -1 : 0);
    for (const { places } of seen)
      for (const [x] of places) {
        const holder = holderOf(id, x);
        const parts = holder === 'hull' ? b.plain : b.wingTrim[holder];
        const near = parts.some(({ geometry }) => {
          geometry.computeBoundingBox();
          const { min, max } = geometry.boundingBox!;
          return min.x < x + 0.25 && max.x > x - 0.25 && max.z - min.z > 0.5;
        });
        expect(near).toBe(true);
      }
  });

  it('moves its control surfaces the right way', () => {
    const joints = new Joints();
    const loose = {
      leftWing: new THREE.Group(),
      rightWing: new THREE.Group(),
      tailplane: new THREE.Group(),
      fin: new THREE.Group(),
    };
    const skin = new THREE.MeshBasicMaterial();
    expect(jetWings(shape, joints, loose, skin)).toHaveLength(2);
    jetTail(shape, joints, loose, skin);
    const s = createFlight(id, vec(), vec(0, 0, -200), quat(), 1000);
    s.angle = 0;
    /** Mean height, and place across, of the rear ends of a group. */
    const rear = (g: THREE.Group, change: (f: FlightState) => void): THREE.Vector3 => {
      const f = structuredClone(s);
      change(f);
      joints.move(f);
      g.updateMatrixWorld(true);
      let sum = new THREE.Vector3();
      let n = 0;
      for (const m of g.children as THREE.Mesh[]) {
        if (m.rotation.x === 0 && m.rotation.y === 0 && m.rotation.z === 0) continue;
        const at = m.geometry.getAttribute('position');
        for (let i = 0; i < at.count; i++) {
          if (at.getZ(i) < 0.1) continue;
          sum = sum.add(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld));
          n++;
        }
      }
      return sum.divideScalar(Math.max(n, 1));
    };
    const { tailplane, rightWing, leftWing, fin } = loose;
    const up = rear(tailplane, (f) => (f.controls.pitch = 1)).y;
    const down = rear(tailplane, (f) => (f.controls.pitch = -1)).y;
    // Foreplanes stand on the other side of the centre of gravity and turn the other way.
    expect((up - down) * Math.sign(spec.tailplane.back)).toBeGreaterThan(0.2);
    const rolled = (g: THREE.Group, roll: number) => rear(g, (f) => (f.controls.roll = roll)).y;
    expect(rolled(rightWing, 1)).toBeGreaterThan(rolled(rightWing, -1));
    expect(rolled(leftWing, 1)).toBeLessThan(rolled(leftWing, -1));
    const yawed = (yaw: number) => rear(fin, (f) => (f.controls.yaw = yaw)).x;
    expect(yawed(1)).toBeGreaterThan(yawed(-1));
  });
});
