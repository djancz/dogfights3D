import { fromField, type Field, type Land } from '@df3d/world';
import * as THREE from 'three';
import { beam, box, paint, type Part } from './parts.ts';

/** Hangar with a round roof; its doors look along +x. */
function hangar(): Part[] {
  const roof = new THREE.CylinderGeometry(17, 17, 52, 14, 1, false, 0, Math.PI)
    .rotateZ(Math.PI / 2)
    .rotateX(-Math.PI / 2)
    .scale(1, 0.52, 1);
  return [
    paint(roof.translate(0, 6, 0), 0x4a5038),
    box(52, 7, 33, 0, 3, 0, 0x6a6650),
    box(0.6, 8, 24, 26.2, 4, 0, 0x2d2f2a),
  ];
}

function hut(): Part[] {
  const roof = new THREE.CylinderGeometry(0, 1, 1, 4, 1).rotateY(Math.PI / 4);
  return [
    box(12, 2.8, 5.5, 0, 1.2, 0, 0x5b5a48),
    paint(roof.scale(9, 1.7, 4.4).translate(0, 3.4, 0), 0x3f4436),
  ];
}

function tent(): Part[] {
  const g = new THREE.CylinderGeometry(2.6, 2.6, 6, 3, 1).rotateX(Math.PI / 2).rotateZ(Math.PI);
  return [paint(g.translate(0, 1.1, 0), 0x6d6a4c)];
}

function tanker(): Part[] {
  const tank = new THREE.CylinderGeometry(0.95, 0.95, 3.6, 12).rotateX(Math.PI / 2);
  return [
    box(2, 0.5, 6.2, 0, 0.9, 0, 0x2c2e28),
    box(1.9, 1.5, 1.5, 0, 1.8, -2.3, 0x4d523e),
    paint(tank.translate(0, 2, 0.9), 0x4d523e),
    ...[-2.1, 1.8].flatMap((z) =>
      [-0.95, 0.95].map((x) =>
        paint(
          new THREE.CylinderGeometry(0.45, 0.45, 0.3, 10)
            .rotateZ(Math.PI / 2)
            .translate(x, 0.45, z),
          0x191918,
        ),
      ),
    ),
  ];
}

function windsock(): Part[] {
  const sock = new THREE.CylinderGeometry(0.42, 0.75, 3.4, 10, 1, true).rotateZ(0.42);
  const parts = [beam(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 9, 0), 0.09, 0xd8d5c8)];
  parts.push(paint(sock.translate(0.75, 7.5, 0), 0xd9d2bf));
  return parts;
}

/** Banks of earth that keep splinters off an aircraft standing between them. */
function pen(): Part[] {
  const earth = 0x59633a;
  const bank = (w: number, x: number, z: number, turn: number): Part =>
    paint(
      new THREE.CylinderGeometry(0.6, 2.6, 2.5, 4, 1)
        .rotateY(Math.PI / 4)
        .scale(w / 3.7, 1, 1)
        .rotateY(turn)
        .translate(x, 1, z),
      earth,
    );
  return [bank(18, 0, 9, 0), bank(15, -9, 1, Math.PI / 2), bank(15, 9, 1, Math.PI / 2)];
}

/** Buildings and vehicles around one strip. */
export function airfieldParts(land: Land, f: Field): Part[] {
  const out: Part[] = [];
  const put = (parts: Part[], along: number, across: number, turn = 0): void => {
    const p = fromField(f, along, across);
    for (const g of parts) {
      g.rotateY(turn - f.heading);
      out.push(g.translate(p.x, land.height(p.x, p.z), p.z));
    }
  };
  const edge = f.width / 2;
  if (f.side === 'allies') {
    // The doors look at the strip.
    for (const along of [-190, -120, 130, 200]) put(hangar(), along, edge + 46, Math.PI);
    for (const along of [-60, -30, 60]) put(hut(), along, edge + 34);
  } else {
    for (let i = 0; i < 9; i++) put(tent(), -150 + i * 13 + (i % 3) * 3, edge + 30 + (i % 2) * 11);
    for (const along of [30, 60]) put(hut(), along, edge + 32);
  }
  for (const along of [-250, -205, -160]) put(pen(), along, -edge - 26, Math.PI / 2);
  for (const along of [150, 195, 240]) put(pen(), along, -edge - 26, Math.PI / 2);
  put(tanker(), 5, edge + 12, 0.4);
  put(tanker(), -90, -edge - 14, 1.2);
  put(windsock(), 0, edge + 20);
  return out;
}
