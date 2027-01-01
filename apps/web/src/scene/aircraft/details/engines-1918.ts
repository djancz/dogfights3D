import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import * as THREE from 'three';
import type { Shape } from '../plans.ts';
import { bar, HOLE, IRON, STEEL, type Bench, type Trim } from './parts.ts';
import { spar } from './rigging.ts';

const DARK = 0x383c38;
const FIN = 0x62615c;
const BRASS = 0x8c784b;

/** Rolled metal cowl, open around its crankcase and cut away below. */
export function rotary(id: AircraftId, shape: Shape, b: Bench): Trim[] {
  const { y, z } = AIRCRAFT[id].engine.mounts[0]!;
  const limit = id === 'camel' ? 2.82 : 2.48;
  const front = shape.spinner!.base + 0.055;
  const back = shape.fuselage[0]!.z + 0.045;
  const radius = id === 'camel' ? 0.49 : 0.478;
  const cowl = (profile: readonly (readonly [number, number])[]) =>
    new THREE.LatheGeometry(
      profile.map(([r, z0]) => new THREE.Vector2(r, -z0)),
      48,
      -limit,
      2 * limit,
    )
      .rotateX(-Math.PI / 2)
      .translate(0, y, 0);
  b.add(
    id === 'camel' ? 0xa2a39b : 0x95362c,
    cowl([
      [radius - 0.017, back],
      [radius, back],
      [radius + 0.006, front + 0.105],
      [radius - 0.012, front + 0.048],
      [radius - 0.052, front + 0.012],
      [radius - 0.123, front],
      [radius - 0.134, front + 0.018],
      [radius - 0.056, front + 0.044],
      [radius - 0.032, front + 0.093],
      [radius - 0.017, back],
    ]),
  );
  for (const side of [-1, 1]) {
    const angle = side * limit;
    b.add(
      DARK,
      bar(
        new THREE.Vector3(
          Math.sin(angle) * (radius - 0.065),
          y + Math.cos(angle) * (radius - 0.065),
          front + 0.023,
        ),
        new THREE.Vector3(
          Math.sin(angle) * (radius - 0.01),
          y + Math.cos(angle) * (radius - 0.01),
          back,
        ),
        0.014,
      ),
    );
  }
  const rotor: Trim[] = [
    {
      geometry: new THREE.CylinderGeometry(0.167, 0.184, 0.16, 24)
        .rotateX(-Math.PI / 2)
        .translate(0, 0, z - shape.spinner!.base - 0.014),
      colour: STEEL,
    },
  ];
  const behind = z - shape.spinner!.base + 0.008;
  const { engine } = AIRCRAFT[id];
  const cylinders = engine.kind === 'jet' ? 0 : engine.cylinders;
  for (let i = 0; i < cylinders; i++) {
    const turn = (i / cylinders) * 2 * Math.PI;
    const at = (g: THREE.BufferGeometry) => g.rotateZ(turn);
    rotor.push(
      {
        geometry: at(
          new THREE.CylinderGeometry(0.056, 0.064, 0.248, 14).translate(0, 0.273, behind),
        ),
        colour: DARK,
      },
      {
        geometry: at(
          new THREE.CylinderGeometry(0.071, 0.066, 0.058, 14).translate(0, 0.398, behind),
        ),
        colour: FIN,
      },
      {
        geometry: at(
          bar(
            { x: -0.035, y: 0.142, z: behind - 0.1 },
            { x: -0.042, y: 0.399, z: behind - 0.06 },
            0.008,
          ),
        ),
        colour: BRASS,
      },
    );
    for (let k = 0; k < 9; k++)
      rotor.push({
        geometry: at(
          new THREE.CylinderGeometry(0.07 + k * 0.0007, 0.07 + k * 0.0007, 0.006, 14).translate(
            0,
            0.236 + k * 0.017,
            behind,
          ),
        ),
        colour: FIN,
      });
  }
  return rotor;
}

export function viper(b: Bench, shape: Shape): void {
  const front = shape.fuselage[0]!.z;
  // The Viper's flat radiator face, with independently louvred halves.
  b.add(0x736d59, new THREE.BoxGeometry(0.68, 0.73, 0.065).translate(0, -0.035, front - 0.026));
  for (const side of [-1, 1]) {
    const x = side * 0.166;
    b.add(HOLE, new THREE.BoxGeometry(0.304, 0.646, 0.021).translate(x, -0.045, front - 0.068));
    for (let i = 0; i < 13; i++)
      b.add(
        FIN,
        new THREE.BoxGeometry(0.299, 0.014, 0.028)
          .rotateX(-0.25)
          .translate(x, -0.34 + i * 0.049, front - 0.081),
      );
    const a = new THREE.Vector3(side * 0.42, 0.259, -1.6);
    const c = new THREE.Vector3(side * 0.427, 0.235, 0.87);
    b.add(IRON, bar(a, c, 0.04, 0.032));
    b.add(HOLE, bar(c, c.clone().add(new THREE.Vector3(0, -0.001, 0.005)), 0.025));
    for (let k = 0; k < 4; k++) {
      const z = a.z + k * 0.222;
      b.add(
        IRON,
        bar({ x: side * 0.337, y: 0.32, z: z - 0.065 }, { x: side * 0.42, y: 0.255, z }, 0.026),
      );
    }
    for (const z of [-1.42, 0.54])
      b.add(DARK, new THREE.TorusGeometry(0.041, 0.005, 6, 14).translate(side * 0.425, 0.25, z));
  }
  b.add(
    BRASS,
    new THREE.CylinderGeometry(0.046, 0.052, 0.022, 16).translate(0.24, 0.381, front + 0.12),
  );
}

/** Round radiator with shutters, humps over the cylinder heads, and pipes along the hull. */
export function hispano(b: Bench, shape: Shape): void {
  const front = shape.fuselage[0]!.z;
  const y = 0.035;
  b.add(
    BRASS,
    new THREE.TorusGeometry(0.4, 0.038, 12, 40).scale(1, 1.05, 1).translate(0, y, front - 0.01),
  );
  b.add(
    HOLE,
    new THREE.CylinderGeometry(0.385, 0.385, 0.02, 36)
      .rotateX(Math.PI / 2)
      .scale(1, 1.05, 1)
      .translate(0, y, front - 0.012),
  );
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.066;
    const high = 2 * Math.sqrt(Math.max(0, 0.38 ** 2 - x * x));
    b.add(
      FIN,
      new THREE.BoxGeometry(0.05, high, 0.012).rotateY(0.35).translate(x, y, front - 0.03),
    );
  }
  for (const side of [-1, 1]) {
    b.add(
      0x9a9a92,
      new THREE.CapsuleGeometry(0.1, 0.72, 8, 18)
        .rotateX(Math.PI / 2)
        .scale(0.8, 0.75, 1)
        .translate(side * 0.23, 0.47, -1.18),
    );
    const a = new THREE.Vector3(side * 0.47, 0.19, -1.55);
    const c = new THREE.Vector3(side * 0.44, 0.17, 1.15);
    b.add(IRON, bar(a, c, 0.043, 0.036));
    b.add(HOLE, bar(c, c.clone().add(new THREE.Vector3(0, 0, 0.005)), 0.028));
    for (let k = 0; k < 4; k++) {
      const z = a.z + 0.04 + k * 0.2;
      b.add(IRON, bar({ x: side * 0.4, y: 0.27, z }, { x: side * 0.47, y: 0.19, z }, 0.028));
    }
  }
}

/** Car radiator in the nose, and the heads of an upright engine above the cowling. */
export function upright(b: Bench, shape: Shape): void {
  const front = shape.fuselage[0]!.z;
  b.add(BRASS, new THREE.BoxGeometry(0.66, 0.79, 0.05).translate(0, -0.015, front - 0.012));
  b.add(HOLE, new THREE.BoxGeometry(0.58, 0.69, 0.02).translate(0, -0.02, front - 0.042));
  for (let i = 0; i < 17; i++)
    b.add(
      FIN,
      new THREE.BoxGeometry(0.57, 0.012, 0.02).translate(0, -0.35 + i * 0.041, front - 0.052),
    );
  b.add(BRASS, new THREE.CylinderGeometry(0.05, 0.055, 0.03, 14).translate(0, 0.4, front + 0.03));
  const pipe = new THREE.Vector3(0.3, 0.46, -1.75);
  const mouth = new THREE.Vector3(0.45, 0.4, -0.5);
  b.add(IRON, bar(pipe, mouth, 0.048, 0.055));
  b.add(HOLE, bar(mouth, mouth.clone().add(new THREE.Vector3(0.001, 0, 0.006)), 0.043));
  for (let i = 0; i < 6; i++) {
    const z = -1.78 + i * 0.185;
    b.add(DARK, new THREE.CylinderGeometry(0.08, 0.084, 0.14, 16).translate(0, 0.5, z));
    b.add(FIN, new THREE.BoxGeometry(0.12, 0.034, 0.09).translate(0, 0.58, z));
    b.add(IRON, bar({ x: 0.05, y: 0.54, z }, { x: 0.3, y: 0.455, z: z + 0.05 }, 0.027));
  }
  b.add(STEEL, bar({ x: 0, y: 0.61, z: -1.9 }, { x: 0, y: 0.61, z: -0.8 }, 0.022));
}

export function mercedes(b: Bench, shape: Shape): void {
  const x = 0.205;
  const collector = new THREE.Vector3(x, 0.64, -1.82);
  const stack = [
    collector,
    new THREE.Vector3(0.27, 0.67, -0.78),
    new THREE.Vector3(0.43, 0.69, -0.58),
    new THREE.Vector3(0.47, 0.68, -0.4),
  ];
  for (let i = 0; i < stack.length - 1; i++) b.add(IRON, bar(stack[i]!, stack[i + 1]!, 0.043));
  b.add(HOLE, bar(stack[3]!, stack[3]!.clone().add(new THREE.Vector3(0.001, 0, 0.006)), 0.034));
  for (let i = 0; i < 6; i++) {
    const z = -1.92 + i * 0.187;
    b.add(DARK, new THREE.CylinderGeometry(0.084, 0.087, 0.165, 16).translate(0, 0.495, z));
    b.add(FIN, new THREE.BoxGeometry(0.127, 0.035, 0.094).translate(0, 0.592, z));
    b.add(
      IRON,
      bar({ x: 0.056, y: 0.568, z }, { x: x + i * 0.009, y: 0.64 + i * 0.005, z: z + 0.1 }, 0.029),
    );
    b.add(BRASS, bar({ x: -0.061, y: 0.511, z }, { x: -0.064, y: 0.615, z: z + 0.015 }, 0.009));
  }
  b.add(STEEL, bar({ x: 0, y: 0.614, z: -2.04 }, { x: 0, y: 0.614, z: -0.87 }, 0.023));

  const wing = shape.wing;
  const x0 = 0.15;
  const x1 = 0.88;
  const a = spar(wing, (x0 + x1) / 2, 0.39, true);
  const under = spar(wing, a.x, 0.43, false);
  for (const [centre, lift] of [
    [a, 0.019],
    [under, -0.019],
  ] as const) {
    b.add(
      BRASS,
      new THREE.BoxGeometry(x1 - x0, 0.02, 0.48).translate(centre.x, centre.y + lift, centre.z),
    );
    for (let i = 0; i < 13; i++)
      b.add(
        DARK,
        new THREE.BoxGeometry(x1 - x0 - 0.042, 0.012, 0.011).translate(
          centre.x,
          centre.y + lift * 1.65,
          centre.z - 0.203 + 0.033 * i,
        ),
      );
  }
  b.add(
    BRASS,
    new THREE.CylinderGeometry(0.031, 0.035, 0.03, 12).translate(x1 - 0.1, a.y + 0.045, a.z - 0.04),
  );
  b.add(IRON, bar({ x: 0.19, y: 0.63, z: -1.01 }, { x: 0.25, y: 0.78, z: -0.64 }, 0.017));
  b.add(
    IRON,
    bar({ x: 0.25, y: 0.78, z: -0.64 }, { x: 0.32, y: under.y, z: under.z - 0.13 }, 0.017),
  );
}
