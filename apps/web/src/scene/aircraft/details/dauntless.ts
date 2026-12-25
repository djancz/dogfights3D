import { AIRCRAFT } from '@df3d/aircraft';
import * as THREE from 'three';
import type { Shape } from '../plans.ts';
import { bar, HOLE, hoop, IRON, pilot, rail, STEEL, type Bench } from './parts.ts';
import { cowlRing, exhaust, radialEngine } from './radial.ts';

const FRAME = 0x55636c;
const BELLY = 0x9aa0a0;
const GUN = 0x1d1e1f;

export function buildDauntless(b: Bench, { canopy, cowl, fuselage, eye, wing }: Shape): void {
  b.add(
    FRAME,
    hoop(canopy, -0.94, 0.03),
    hoop(canopy, -0.4, 0.045),
    hoop(canopy, 0.12, 0.022),
    hoop(canopy, 0.62, 0.045),
    hoop(canopy, 1.12, 0.03),
    hoop(canopy, 1.58, 0.045),
    hoop(canopy, 2.02, 0.03),
  );
  for (const a of [0.72, Math.PI - 0.72]) b.add(FRAME, ...rail(canopy, a, -0.94, -0.4));
  for (const a of [0.16, 1.05, Math.PI - 1.05, Math.PI - 0.16])
    b.add(FRAME, ...rail(canopy, a, -0.4, 2));
  for (const a of [-0.25, Math.PI + 0.25]) b.add(FRAME, ...rail(canopy, a, -0.94, 2.2));

  b.skinned.push(cowlRing(cowl!));
  const { engine } = AIRCRAFT.sbd3;
  if (engine.kind !== 'jet') radialEngine(b, cowl!, fuselage[0]!.z, engine.cylinders);
  // The intake of the carburettor stands on top of the cowling.
  b.add(FRAME, new THREE.BoxGeometry(0.3, 0.12, 0.62).translate(0, 0.74, -2.18));
  b.add(HOLE, new THREE.BoxGeometry(0.24, 0.07, 0.02).translate(0, 0.745, -2.495));

  for (const s of [1, -1]) {
    exhaust(b, s * 0.5, -0.58, -1.3, 0.075);
    // Two heavy machine guns fire through troughs above the engine.
    for (const g of AIRCRAFT.sbd3.guns) {
      if (Math.sign(g.x) !== s) continue;
      b.add(HOLE, bar({ x: g.x, y: 0.69, z: -2.42 }, { x: g.x, y: 0.7, z: -1.3 }, 0.042));
      b.add(GUN, bar({ x: g.x, y: 0.715, z: -2.02 }, { x: g.x, y: 0.715, z: -1.3 }, 0.024));
    }
    // Slots in the outer wing keep the ailerons alive close to the stall.
    for (const t of [0.72, 0.79, 0.86]) {
      const z = wing.lead(t) + 0.13 * wing.chord(t);
      b.add(
        HOLE,
        new THREE.BoxGeometry(0.34, 0.03, 0.045).translate(s * t * 6.33, wing.y(t) + 0.09, z),
      );
    }
    // Racks for the small bombs, empty.
    b.add(
      BELLY,
      new THREE.BoxGeometry(0.06, 0.12, 0.5).translate(s * 2.35, wing.y(0.37) - 0.17, 0),
      new THREE.BoxGeometry(0.12, 0.024, 0.04).translate(s * 2.35, wing.y(0.37) - 0.22, -0.15),
      new THREE.BoxGeometry(0.12, 0.024, 0.04).translate(s * 2.35, wing.y(0.37) - 0.22, 0.17),
    );
    // Fork that swings the bomb out of the way of the propeller.
    b.add(
      STEEL,
      bar({ x: s * 0.27, y: -0.84, z: 0.55 }, { x: s * 0.27, y: -0.95, z: -0.3 }, 0.022),
    );
  }

  // The gunner sits with his back to the pilot, two machine guns on a ring in front of him.
  const seat = { x: 0, y: eye.y - 0.05, z: 1.36 };
  for (const p of pilot({ x: 0, y: 0, z: 0 }, FRAME)) {
    p.geometry.rotateY(Math.PI).translate(seat.x, seat.y, seat.z);
    b.plain.push(p);
  }
  const [guns] = AIRCRAFT.sbd3.turrets;
  const along = new THREE.Vector3(...guns!.facing).normalize();
  for (const s of [1, -1]) {
    const from = new THREE.Vector3(s * 0.07, guns!.y - 0.03, guns!.z - 0.15);
    b.add(GUN, bar(from, from.clone().addScaledVector(along, 0.86), 0.021, 0.017));
    b.add(IRON, new THREE.BoxGeometry(0.05, 0.1, 0.36).translate(from.x, from.y, from.z - 0.1));
  }
  b.add(
    STEEL,
    new THREE.TorusGeometry(0.33, 0.018, 8, 28).rotateX(Math.PI / 2).translate(0, 0.8, 1.86),
  );

  // Mast beside the windscreen, out of the way of the sight; pitot head, hook.
  const tip = { x: -5.6, y: wing.y(0.885), z: wing.lead(0.885) };
  b.add(FRAME, bar({ x: -0.38, y: 0.62, z: -1.2 }, { x: -0.4, y: 1.7, z: -1.28 }, 0.028, 0.013));
  b.add(
    STEEL,
    bar({ ...tip, z: tip.z + 0.1 }, { ...tip, z: tip.z - 0.5 }, 0.014, 0.01),
    bar({ x: 0, y: -0.02, z: 5.3 }, { x: 0, y: -0.12, z: 4.4 }, 0.022),
  );
}
