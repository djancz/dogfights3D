import { PENS } from '@df3d/campaign';
import { fromField, type Field, type Land } from '@df3d/world';
import * as THREE from 'three';
import { beam, box, paint, type Part } from './parts.ts';

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const GLASS = 0x26343a;

/** Tower with a glazed cabin, and the building of the flight controllers below it. */
function controlTower(west: boolean): Part[] {
  const wall = west ? 0xb0ab9d : 0x9f9a88;
  const cabin = new THREE.CylinderGeometry(4.6, 3.7, 3.1, 8).translate(0, 17.8, 0);
  return [
    box(6.2, 17, 6.2, 0, 7.6, 0, wall),
    paint(new THREE.CylinderGeometry(4.9, 4.9, 0.5, 8).translate(0, 16.1, 0), 0x77756c),
    paint(cabin, GLASS),
    paint(
      new THREE.CylinderGeometry(5.1, 5.1, 0.45, 8).translate(0, 19.5, 0),
      west ? 0xa23b2c : 0x6d6b64,
    ),
    beam(v(0.8, 19.6, 0), v(0.8, 26, 0), 0.07, 0x9a9c9c),
    beam(v(-1.6, 19.6, 1), v(-1.6, 23, 1), 0.05, 0x9a9c9c),
    box(24, 7.4, 11, -14, 3, 0, wall),
    box(24.6, 0.5, 11.6, -14, 6.8, 0, 0x5e5c55),
    box(22, 1.2, 11.1, -14, 2, 0, GLASS),
    box(22, 1.2, 11.1, -14, 4.9, 0, GLASS),
  ];
}

/** Garages of the fire brigade, their doors to the runway (−z). */
function garages(west: boolean): Part[] {
  const parts = [
    box(26, 6.4, 12, 0, 2.6, 0, west ? 0x9d9789 : 0x8f8b79),
    box(26.6, 0.5, 12.8, 0, 5.9, 0, 0x55534d),
  ];
  for (let i = 0; i < 4; i++)
    parts.push(box(4.8, 4.2, 0.2, -9 + i * 6, 2.1, -6.05, west ? 0x9b3a2b : 0x5a6650));
  return parts;
}

/** Quarters or stores with a hipped roof. */
function barracks(west: boolean): Part[] {
  const roof = new THREE.CylinderGeometry(0, 1, 1, 4, 1).rotateY(Math.PI / 4);
  return [
    box(34, 7, 10.5, 0, 2.8, 0, west ? 0xb3a88f : 0xa1977c),
    box(32, 1.2, 10.7, 0, 1.9, 0, GLASS),
    box(32, 1.2, 10.7, 0, 4.7, 0, GLASS),
    paint(roof.scale(25, 3.8, 8).translate(0, 8.2, 0), west ? 0x6d3a2b : 0x5b5650),
  ];
}

/** Walls of concrete on three sides of a parked fighter; the nose looks along −z. */
function blastWalls(): Part[] {
  const wall = (long: number): Part => {
    const s = new THREE.Shape();
    s.moveTo(-1.1, -0.6);
    s.lineTo(1.1, -0.6);
    s.lineTo(0.3, 3.4);
    s.lineTo(-0.3, 3.4);
    return new THREE.ExtrudeGeometry(s, { depth: long, bevelEnabled: false }).translate(
      0,
      0,
      -long / 2,
    );
  };
  const c = 0x8f8d83;
  return [
    paint(wall(23).translate(-11, 0, 1.5), c),
    paint(wall(23).translate(11, 0, 1.5), c),
    paint(
      wall(24)
        .rotateY(Math.PI / 2)
        .translate(0, 0, 13),
      c,
    ),
  ];
}

/** Lights over an apron, and a radar that turns no more than it has to. */
function floodlight(): Part[] {
  return [beam(v(0, -0.5, 0), v(0, 17, 0), 0.18, 0x8c8f8f), box(2.6, 1, 0.4, 0, 17.2, 0, 0x4b4f50)];
}

function radar(west: boolean): Part[] {
  const dish = new THREE.CylinderGeometry(5.2, 5.2, 3, 12, 1, true, -0.62, 1.24);
  return [
    box(5, 3.4, 5, 0, 1.4, 0, west ? 0x8d8a7c : 0x6b7355),
    beam(v(0, 3, 0), v(0, 6.8, 0), 0.5, 0x6d7070),
    paint(dish.translate(0, 8, -4), 0xa85a3a),
    paint(dish.clone().scale(-0.995, 1, 0.995).translate(0, 0, -0.03), 0x7d4b38),
  ];
}

function windsock(): Part[] {
  const sock = new THREE.CylinderGeometry(0.42, 0.75, 3.4, 10, 1, true).rotateZ(0.42);
  return [
    beam(v(0, -0.5, 0), v(0, 9, 0), 0.09, 0xd8d5c8),
    paint(sock.translate(0.75, 7.5, 0), 0xb8472f),
  ];
}

/** Buildings, blast walls and lights around a runway of concrete. */
export function airbaseParts(land: Land, f: Field): Part[] {
  const out: Part[] = [];
  // Without a turn the front (−z) of a thing looks along the runway.
  const put = (parts: Part[], along: number, across: number, turn = 0): void => {
    const p = fromField(f, along, across);
    for (const g of parts)
      out.push(g.rotateY(turn - f.heading).translate(p.x, land.height(p.x, p.z), p.z));
  };
  const edge = f.width / 2;
  const toRunway = Math.PI / 2;
  const west = f.side === 'allies';
  put(controlTower(west), -128, edge + 44, toRunway);
  put(garages(west), -196, edge + 42, toRunway);
  put(radar(west), 238, edge + 44, 0.6);
  for (const [along, across] of west
    ? ([
        [96, 40],
        [140, 40],
        [118, 62],
      ] as const)
    : ([
        [92, 38],
        [136, 38],
        [92, 60],
        [136, 60],
      ] as const))
    put(barracks(west), along, edge + across, toRunway);
  for (const along of PENS) put(blastWalls(), along, -edge - 26, -toRunway);
  for (const along of [-280, -182, -130, 122, 218, 266])
    put(floodlight(), along, -edge - 49, toRunway);
  put(windsock(), 0, edge + 20);
  put(windsock(), -f.length / 2 + 260, edge - 26);
  return out;
}
