import * as THREE from 'three';
import { loftBody } from '../aircraft/body.ts';
import { beam, box, paint, type Part } from '../land/parts.ts';

export function steamer(): Part[] {
  const grey = 0x3d4348;
  return [
    paint(
      loftBody(
        [
          { z: -46, top: 9.4, bottom: -1, half: 0.5, roundTop: 8, roundBottom: 3 },
          { z: -36, top: 8.2, bottom: -2, half: 5.2, roundTop: 8, roundBottom: 4 },
          { z: -14, top: 6.6, bottom: -2, half: 6.9, roundTop: 8, roundBottom: 5 },
          { z: 22, top: 6.6, bottom: -2, half: 6.9, roundTop: 8, roundBottom: 5 },
          { z: 38, top: 7.6, bottom: -2, half: 5.4, roundTop: 8, roundBottom: 4 },
          { z: 45, top: 8.2, bottom: 1, half: 2.4, roundTop: 8, roundBottom: 3 },
        ],
        26,
        20,
      ),
      grey,
    ),
    box(10.5, 6, 15, 0, 9.4, 3, 0x8d8776),
    box(8.5, 3.2, 6, 0, 13.8, -2, 0x9a9482),
    paint(new THREE.CylinderGeometry(1.7, 1.9, 9, 14).translate(0, 16.5, 6), 0x23211f),
    box(8, 1.1, 9, 0, 7.2, -20, 0x5a4b38),
    box(8, 1.1, 9, 0, 7.2, 24, 0x5a4b38),
    beam(new THREE.Vector3(0, 6, -12), new THREE.Vector3(0, 26, -12), 0.3, 0x5a4b38),
    beam(new THREE.Vector3(0, 6, 32), new THREE.Vector3(0, 24, 32), 0.3, 0x5a4b38),
    beam(new THREE.Vector3(0, 12, -12), new THREE.Vector3(0, 19, -26), 0.18, 0x5a4b38),
  ];
}

export function destroyer(): Part[] {
  const grey = 0x6d777d;
  return [
    paint(
      loftBody(
        [
          { z: -50, top: 7.4, bottom: 0, half: 0.3, roundTop: 8, roundBottom: 3 },
          { z: -30, top: 6, bottom: -2, half: 3.6, roundTop: 8, roundBottom: 3 },
          { z: 0, top: 4.2, bottom: -2, half: 5, roundTop: 8, roundBottom: 4 },
          { z: 34, top: 3.6, bottom: -2, half: 4.2, roundTop: 8, roundBottom: 4 },
          { z: 49, top: 3.6, bottom: 0, half: 2.6, roundTop: 8, roundBottom: 4 },
        ],
        26,
        18,
      ),
      grey,
    ),
    box(6.4, 5, 9, 0, 7.6, -20, grey),
    box(5, 2.6, 5, 0, 11.2, -20, grey),
    paint(new THREE.CylinderGeometry(1.5, 1.7, 7.5, 12).translate(0, 8.4, -7), 0x4c5358),
    paint(new THREE.CylinderGeometry(1.5, 1.7, 7, 12).translate(0, 8, 4), 0x4c5358),
    ...[-34, -28, 26, 36].flatMap((z) => [
      box(3, 2, 3.4, 0, z < 0 ? 7.4 : 4.9, z, 0x5d676d),
      beam(
        new THREE.Vector3(0, z < 0 ? 7.8 : 5.3, z),
        new THREE.Vector3(0, z < 0 ? 8.9 : 6.4, z + Math.sign(z) * 5.5),
        0.16,
        0x5d676d,
      ),
    ]),
    beam(new THREE.Vector3(0, 9, -15), new THREE.Vector3(0, 27, -14), 0.24, grey),
  ];
}
