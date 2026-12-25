import { AIRCRAFT } from '@df3d/aircraft';
import * as THREE from 'three';
import { loftBody } from '../body.ts';
import type { Shape } from '../plans.ts';
import { bar, Bench, hoop, IRON, pilot, rail, STEEL } from './parts.ts';
import { cowlRing, exhaust, radialEngine } from './radial.ts';

const FRAME = 0x4a4f42;
const GLASS = 0x46535a;
const GUN = 0x1d1e1f;
const COWL = { front: -4.02, back: -2.9, lip: 0.5, radius: 0.72 };

export function buildBetty(b: Bench, { canopy, eye, nacelle }: Shape): void {
  // Glass nose with the bomb aimer behind its flat pane.
  for (const z of [-7.72, -7.4, -7.05, -6.7])
    b.add(FRAME, hoop(canopy, z, z === -6.7 ? 0.05 : 0.03, true));
  for (let i = 0; i < 10; i++) b.add(FRAME, ...rail(canopy, (i / 10) * Math.PI * 2, -7.95, -6.55));
  b.plain.push(...pilot({ x: 0, y: 0.12, z: -7.05 }, FRAME));

  // The cockpit stands up from the round of the hull, all windows.
  const cabin = [
    { z: -6.35, top: 0.98, bottom: 0.7, half: 0.55 },
    { z: -5.85, top: 1.42, bottom: 0.7, half: 0.74, roundTop: 2.6 },
    { z: -5.2, top: 1.66, bottom: 0.7, half: 0.8, roundTop: 2.8 },
    { z: -4.2, top: 1.64, bottom: 0.7, half: 0.78, roundTop: 2.8 },
    { z: -3.3, top: 1.46, bottom: 0.7, half: 0.66, roundTop: 2.4 },
    { z: -2.5, top: 1.26, bottom: 0.7, half: 0.5 },
  ];
  b.skinned.push(loftBody(cabin, 24, 24));
  for (const z of [-5.95, -5.45, -4.85, -4.25, -3.65]) b.add(FRAME, hoop(cabin, z, 0.035));
  for (const a of [0.35, 0.95, Math.PI / 2, Math.PI - 0.95, Math.PI - 0.35])
    b.add(FRAME, ...rail(cabin, a, -6.1, -3.5));

  // Both engines are built around the middle and then moved to their places.
  for (const x of nacelle!.at) {
    const y = AIRCRAFT.g4m1.engine.mounts[0]!.y;
    const engine = new Bench();
    engine.skinned.push(cowlRing(COWL));
    radialEngine(engine, COWL, nacelle!.stations[0]!.z);
    for (const s of [1, -1]) exhaust(engine, s * 0.62, -0.38, -2.35, 0.08);
    for (const g of engine.skinned) b.skinned.push(g.translate(x, y, 0));
    for (const p of engine.plain) b.plain.push({ ...p, geometry: p.geometry.translate(x, y, 0) });
  }

  // Blisters for the gunners on the back and at the sides, and the glass around the cannon.
  const dome = (x: number, y: number, z: number, r: readonly [number, number, number]): void => {
    b.add(GLASS, new THREE.SphereGeometry(1, 20, 14).scale(...r).translate(x, y, z));
    for (const turn of [0, Math.PI / 2])
      b.add(
        FRAME,
        new THREE.TorusGeometry(1, 0.018, 6, 28)
          .rotateY(turn)
          .scale(r[0] * 1.01, r[1] * 1.01, r[2] * 1.01)
          .translate(x, y, z),
      );
  };
  dome(0, 1.22, 1.5, [0.46, 0.46, 0.8]);
  for (const s of [1, -1]) dome(s * 0.98, 0.32, 4.1, [0.36, 0.36, 0.62]);
  dome(0, 0.36, 11.55, [0.33, 0.33, 0.5]);

  for (const t of AIRCRAFT.g4m1.turrets) {
    const from = new THREE.Vector3(t.x, t.y, t.z);
    const along = new THREE.Vector3(...t.facing).normalize();
    const heavy = t.weapon === 'type99';
    b.add(
      GUN,
      bar(
        from.clone().addScaledVector(along, -0.2),
        from.clone().addScaledVector(along, heavy ? 1.05 : 0.8),
        heavy ? 0.034 : 0.02,
      ),
    );
  }
  // Second pilot, mast, pitot head, doors of the wheel wells.
  b.plain.push(...pilot({ x: -eye.x, y: eye.y, z: eye.z }, FRAME));
  b.add(FRAME, bar({ x: 0, y: 1.5, z: -3.1 }, { x: 0, y: 2.3, z: -2.95 }, 0.04, 0.018));
  b.add(STEEL, bar({ x: -9.2, y: 0.68, z: -0.9 }, { x: -9.2, y: 0.68, z: -1.9 }, 0.02));
  b.add(IRON, bar({ x: 0, y: -1.3, z: 2.2 }, { x: 0, y: -1.72, z: 2.35 }, 0.03, 0.014));
}
