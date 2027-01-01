import type { AircraftId } from '@df3d/aircraft';
import * as THREE from 'three';
import { loftBody } from '../body.ts';
import type { Shape } from '../plans.ts';
import { bar, HOLE, STEEL, type Bench } from './parts.ts';
import { spar } from './rigging.ts';

const GUN = 0x373a38;
const SHADE = 0x232524;

/** The receiver and barrel jacket visible above the decking. */
function receiver(
  b: Bench,
  x: number,
  y: number,
  muzzle: number,
  breech: number,
  spandau: boolean,
): void {
  const jacket = muzzle + 0.11;
  const back = breech - 0.26;
  b.add(GUN, new THREE.BoxGeometry(0.079, 0.087, 0.3).translate(x, y - 0.014, breech - 0.124));
  b.add(GUN, bar({ x, y, z: jacket }, { x, y, z: back }, spandau ? 0.048 : 0.042));
  b.add(GUN, bar({ x, y, z: muzzle }, { x, y, z: jacket }, 0.021));
  b.add(
    STEEL,
    new THREE.TorusGeometry(0.017, 0.004, 8, 16).translate(x, y, muzzle),
    new THREE.TorusGeometry(0.042, 0.005, 8, 16).translate(x, y, jacket),
    new THREE.BoxGeometry(0.1, 0.018, 0.092).translate(x, y + 0.035, back + 0.1),
  );
  b.add(HOLE, bar({ x, y, z: muzzle - 0.002 }, { x, y, z: muzzle }, 0.014));
  if (spandau)
    for (let row = 0; row < 7; row++) {
      const turn = (row * Math.PI) / 6;
      for (let z = jacket + 0.035; z < back - 0.018; z += 0.054)
        b.add(
          SHADE,
          new THREE.SphereGeometry(0.012, 8, 5)
            .scale(0.19, 0.64, 1.17)
            .translate(0.048, 0, 0)
            .rotateZ(turn)
            .translate(x, y, z + (row % 2) * 0.018),
        );
    }
}

export function armament(id: AircraftId, b: Bench, shape: Shape): void {
  if (id === 're8') receiver(b, -0.42, 0.3, -1.35, -0.2, false);
  if (id === 'dfw5') receiver(b, 0.3, 0.52, -1.5, -0.2, true);
  if (id === 'se5a') {
    receiver(b, -0.23, 0.46, -1.58, -0.01, false);
    const wing = shape.wing;
    const x = 0;
    const y = spar(wing, x, 0.36, true).y + 0.185;
    b.add(GUN, bar({ x, y, z: -1.27 }, { x, y, z: -0.22 }, 0.03));
    b.add(GUN, new THREE.BoxGeometry(0.085, 0.09, 0.36).translate(x, y - 0.025, -0.18));
    b.add(HOLE, bar({ x, y, z: -1.272 }, { x, y, z: -1.27 }, 0.02));
    b.add(GUN, new THREE.CylinderGeometry(0.115, 0.115, 0.048, 28).translate(x, y + 0.069, -0.31));
    b.add(
      STEEL,
      new THREE.CylinderGeometry(0.022, 0.028, 0.013, 12).translate(x, y + 0.098, -0.31),
    );
    // The Foster rail curves aft to bring the butt down within reach.
    const under = spar(wing, x, 0.83, false);
    const rail = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, y - 0.078, -0.68),
      new THREE.Vector3(x, y - 0.086, -0.2),
      new THREE.Vector3(x, y - 0.149, 0.22),
      new THREE.Vector3(x, under.y - 0.01, 0.39),
      new THREE.Vector3(x, under.y - 0.105, 0.49),
    ]);
    b.add(GUN, new THREE.TubeGeometry(rail, 22, 0.014, 12, false).scale(1.38, 1, 1));
    b.add(
      GUN,
      bar({ x, y: y - 0.078, z: -0.55 }, { x, y: spar(wing, x, 0.28, true).y, z: -0.34 }, 0.018),
    );
    return;
  }
  for (const s of [-1, 1]) {
    if (id === 'camel') {
      receiver(b, s * 0.13, 0.55, -1.39, -0.34, false);
      b.skinned.push(
        loftBody(
          [
            { z: -1.08, top: 0.478, bottom: 0.396, half: 0.062 },
            { z: -0.86, top: 0.552, bottom: 0.442, half: 0.087 },
            { z: -0.54, top: 0.576, bottom: 0.47, half: 0.105 },
            { z: -0.37, top: 0.543, bottom: 0.463, half: 0.064 },
          ],
          20,
          16,
        ).translate(s * 0.13, 0, 0),
      );
    }
    if (id === 'dr1') receiver(b, s * 0.14, 0.535, -1.27, -0.06, true);
    if (id === 'fokker7') receiver(b, s * 0.17, 0.57, -1.3, 0.06, true);
    if (id === 'spad13') receiver(b, s * 0.17, 0.56, -1.3, 0, false);
    if (id === 'albatros5a') receiver(b, s * 0.192, 0.56, -1.49, 0.05, true);
  }
}
