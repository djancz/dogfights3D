import type { Side } from '@df3d/aircraft';
import * as THREE from 'three';
import { loftBody } from '../aircraft/body.ts';
import { beam, box, paint, type Part } from '../land/parts.ts';

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** A 25 m observation balloon with three inflated stabilisers and a wicker basket. */
export function kiteBalloon(side: Side): Part[] {
  const cloth = side === 'axis' ? 0x929797 : 0x9a8b59;
  const tail = side === 'axis' ? 0x82898a : 0x838053;
  const wicker = 0x8b6642;
  const rope = 0x514c39;
  const parts = [
    paint(
      loftBody(
        [
          { z: -12.5, top: 0.06, bottom: -0.06, half: 0.07 },
          { z: -11.8, top: 1.65, bottom: -1.6, half: 1.65 },
          { z: -9.4, top: 3.2, bottom: -3.1, half: 3.2 },
          { z: -5.3, top: 3.85, bottom: -3.55, half: 3.82 },
          { z: 0.5, top: 3.78, bottom: -3.47, half: 3.75 },
          { z: 5.6, top: 3.24, bottom: -2.95, half: 3.13 },
          { z: 9.8, top: 2, bottom: -1.75, half: 1.85 },
          { z: 12.5, top: 0.08, bottom: -0.08, half: 0.09 },
        ],
        28,
        24,
      ),
      cloth,
    ),
    box(1.75, 0.26, 1.35, 0, -8.67, -2, wicker),
  ];
  for (const turn of [0, (Math.PI * 2) / 3, (-Math.PI * 2) / 3])
    parts.push(
      paint(
        new THREE.SphereGeometry(1, 16, 10)
          .scale(1.25, 1.8, 4.1)
          .rotateX(-0.31)
          .translate(0, 3.1, 7.5)
          .rotateZ(turn),
        tail,
      ),
    );
  for (const x of [-1, 1]) {
    parts.push(box(0.11, 0.79, 1.35, 0.83 * x, -8.16, -2, wicker));
    parts.push(box(1.65, 0.79, 0.11, 0, -8.16, -2 + 0.63 * x, 0x947451));
    for (const z of [-1, 1]) {
      parts.push(
        beam(v(x * 2.8, -2.2, -2 + z * 4.7), v(x * 0.82, -7.76, -2 + z * 0.61), 0.037, rope),
      );
      parts.push(beam(v(x * 1.54, -3.03, -2 + z * 4.0), v(0, -6.75, -4.25), 0.04, rope));
    }
  }
  // The tether extends below the ground, like the cable of the barrage balloon.
  parts.push(beam(v(0, -6.75, -4.25), v(0, -1700, -4.25), 0.09, rope));
  return parts;
}
