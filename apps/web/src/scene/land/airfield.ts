import { PENS } from '@df3d/campaign';
import { fromField, type Field, type Land } from '@df3d/world';
import * as THREE from 'three';
import { beam, box, paint, type Part } from './parts.ts';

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

/** Huts, tents, pens and the wind sock around one strip. */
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
  if (land.spec.climate === 'tropical') {
    // Tents under the palms, and nothing that would keep the rain off an aircraft.
    for (let i = 0; i < 14; i++)
      put(tent(), -240 + i * 24 + (i % 3) * 7, edge + 58 + (i % 4) * 13, 0.3 + i);
    put(windsock(), 0, edge + 20);
    return out;
  }
  if (land.spec.front) {
    for (const along of [-77, -63, 63, 77]) put(tent(), along, edge + 53, 0.35);
    put(windsock(), 0, edge + 25);
    return out;
  }
  if (f.side === 'allies') {
    for (const along of [-60, -30, 60]) put(hut(), along, edge + 34);
  } else {
    for (let i = 0; i < 9; i++) put(tent(), -150 + i * 13 + (i % 3) * 3, edge + 30 + (i % 2) * 11);
    for (const along of [30, 60]) put(hut(), along, edge + 32);
  }
  for (const along of PENS) put(pen(), along, -edge - 26, Math.PI / 2);
  put(windsock(), 0, edge + 20);
  return out;
}
