import type { Side } from '@df3d/aircraft';
import * as THREE from 'three';
import { beam, box, paint, type Part } from '../land/parts.ts';

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const CONCRETE = 0x8b8980;
const OLIVE: Record<Side, number> = { allies: 0x4a4d3b, axis: 0x505c40 };

const wheel = (x: number, y: number, z: number, r: number, wide: number): Part =>
  paint(
    new THREE.CylinderGeometry(r, r, wide, 12).rotateZ(Math.PI / 2).translate(x, y, z),
    0x1a1a19,
  );

const drum = (r: number, h: number, x: number, y: number, z: number, c: number): Part =>
  paint(new THREE.CylinderGeometry(r, r, h, 20).translate(x, y + h / 2, z), c);

/**
 * Hardened shelter: a vault of concrete between banks of earth, steel doors on +x, and behind it the
 * wall that catches the exhaust.
 */
export function shelter(side: Side): Part[] {
  const west = side === 'allies';
  const shell = west ? 0x8d8b81 : 0x77786a;
  const arch = (half: number, high: number, base: number): THREE.Shape => {
    const s = new THREE.Shape();
    s.moveTo(-half, -0.6);
    s.lineTo(-half, base);
    for (let i = 1; i < 14; i++) {
      const a = Math.PI * (1 - i / 14);
      s.lineTo(Math.cos(a) * half, base + Math.sin(a) ** 0.86 * (high - base));
    }
    s.lineTo(half, base);
    s.lineTo(half, -0.6);
    return s;
  };
  // An extruded shape runs along z; the shelter lies along x.
  const vault = (half: number, high: number, base: number, from: number, to: number): Part =>
    new THREE.ExtrudeGeometry(arch(half, high, base), {
      depth: to - from,
      bevelEnabled: false,
    })
      .rotateY(Math.PI / 2)
      .translate(from, 0, 0);
  const parts: Part[] = [
    paint(vault(12.4, 11.6, 2.4, -19, 22.4), shell),
    paint(vault(13, 12.2, 2.4, 20.2, 23.4), west ? 0x9b998f : 0x84857a),
    // Doors, half as thick as a man is tall, run on rails to both sides.
    box(1, 8.1, 10.2, 23.7, 3.9, 5.15, west ? 0x545a4d : 0x586149),
    box(1, 8.1, 10.2, 23.7, 3.9, -5.15, west ? 0x4e5448 : 0x525b44),
    box(1.6, 0.35, 32, 24, -0.05, 0, 0x4b4a46),
    // Exhaust: a duct through the back wall, and a slab that throws the blast upwards.
    box(3.4, 6.2, 9.4, -20.4, 2.6, 0, CONCRETE),
    box(0.8, 4.2, 5.6, -22, 2.3, 0, 0x2a2a28),
    box(1.1, 6, 15, -25.2, 2.2, 0, CONCRETE).rotateZ(-0.02),
    box(2.2, 2.8, 2.2, 6, 1.2, 14.6, shell),
  ];
  for (const s of [-1, 1]) {
    const bank = new THREE.Shape();
    bank.moveTo(s * 11.6, -0.6);
    bank.lineTo(s * 16.4, -0.6);
    bank.lineTo(s * 12.9, 4.4);
    bank.lineTo(s * 11.2, 6.6);
    const earth = new THREE.ExtrudeGeometry(bank, { depth: 35, bevelEnabled: false })
      .rotateY(Math.PI / 2)
      .translate(-18, 0, 0);
    parts.push(paint(earth, west ? 0x5f6a3c : 0x5a6338));
  }
  // Ribs of the corrugated steel on which the concrete was poured.
  for (let i = 0; i < 5; i++)
    parts.push(paint(vault(12.62, 11.82, 2.4, -15 + i * 8, -14.4 + i * 8), 0x6e6d64));
  return parts;
}

/** West: a cab over the engine; east: a long bonnet and three axles. */
export function lorry1989(side: Side): Part[] {
  const coat = OLIVE[side];
  const canvas = side === 'allies' ? 0x5b5a43 : 0x66694a;
  const west = side === 'allies';
  const back = west ? 0.95 : 1.15;
  const cover = new THREE.Shape();
  for (const [i, [x, y]] of (
    [
      [-1.08, 0],
      [-1.08, 1],
      [-0.86, 1.36],
      [0, 1.46],
      [0.86, 1.36],
      [1.08, 1],
      [1.08, 0],
    ] as const
  ).entries())
    if (i === 0) cover.moveTo(x, y);
    else cover.lineTo(x, y);
  const long = west ? 4.05 : 3.55;
  const parts: Part[] = [
    box(1, 0.28, 6.1, 0, 0.82, 0, 0x23241f),
    box(2.16, 0.5, long, 0, 1.2, back, coat),
    paint(
      new THREE.ExtrudeGeometry(cover, { depth: long, bevelEnabled: false }).translate(
        0,
        1.42,
        back - long / 2,
      ),
      canvas,
    ),
  ];
  if (west)
    parts.push(
      box(2.16, 1.55, 1.75, 0, 1.72, -2.15, coat),
      box(1.94, 0.62, 0.05, 0, 2.02, -3.04, 0x20272a),
      box(2.19, 0.52, 0.8, 0, 2.02, -2.36, 0x20272a),
      box(2.1, 0.36, 0.2, 0, 0.88, -3.04, 0x2d2e28),
    );
  else
    parts.push(
      box(2.02, 1.45, 1.35, 0, 1.85, -1.45, coat),
      box(1.84, 0.5, 0.05, 0, 2.2, -2.14, 0x20272a),
      box(1.2, 0.85, 1.1, 0, 1.42, -2.5, coat),
      box(2, 0.12, 1.1, 0, 1.24, -2.5, coat),
      box(2, 0.3, 0.16, 0, 0.86, -3.05, 0x2d2e28),
    );
  for (const z of west ? [-2.05, 1.75] : [-2.35, 0.75, 2.1])
    for (const x of [-0.92, 0.92]) parts.push(wheel(x, 0.56, z, 0.56, 0.36));
  return parts;
}

/** Upright tanks behind a low wall, with their pipes and the house of the pumps. */
export function tankFarm(side: Side): Part[] {
  const west = side === 'allies';
  const steel = west ? 0xc3c5bf : 0x8f978c;
  const parts: Part[] = [box(10.6, 0.3, 16.6, 0, 0, 0, 0x6f6d65)];
  for (const s of [-1, 1])
    parts.push(
      box(0.3, 1.2, 16.6, s * 5.15, 0.5, 0, CONCRETE),
      box(10.6, 1.2, 0.3, 0, 0.5, s * 8.15, CONCRETE),
    );
  for (const z of [-5.3, -0.4])
    for (const x of [-2.5, 2.5]) {
      parts.push(drum(2.15, 3.7, x, 0.1, z, steel));
      parts.push(
        paint(
          new THREE.ConeGeometry(2.2, 0.45, 20).translate(x, 4.02, z),
          west ? 0xaeb0aa : 0x7c847a,
        ),
      );
      parts.push(box(0.5, 3.7, 0.08, x, 1.95, z - 2.17, 0x55595a));
      parts.push(beam(v(x, 0.5, z + 2), v(x, 0.5, 4.2), 0.13, west ? 0xa1452f : 0x6d6f69));
    }
  parts.push(
    beam(v(-3.6, 0.5, 4.2), v(3.6, 0.5, 4.2), 0.16, 0x9a9c98),
    box(3.2, 2.5, 2.5, -2.6, 1.3, 6.1, west ? 0xa39d8c : 0x8d8973),
    box(3.6, 0.2, 2.9, -2.6, 2.62, 6.1, 0x56554e),
    // Two lying tanks for the bowsers.
    ...[1.2, 3.3].map((x) =>
      paint(
        new THREE.CapsuleGeometry(0.75, 1.9, 4, 12).rotateX(Math.PI / 2).translate(x, 1.1, 6.1),
        steel,
      ),
    ),
  );
  return parts;
}

interface Gun {
  /** Radius of the bank of earth around it (m). */
  ring: number;
  /** Length, half distance and radius of the two barrels. */
  barrel: number;
  apart: number;
  bore: number;
  /** The dish that lays the gun, on the mount itself. */
  dish: number;
}

/** Twin barrels on a cross of steel legs, laid by radar. */
function twin(side: Side, g: Gun): Part[] {
  const iron = OLIVE[side];
  const dark = 0x2b2d29;
  const west = side === 'allies';
  const k = g.ring / 3;
  const bank = new THREE.TorusGeometry(g.ring - 0.4, 0.6, 7, 22)
    .rotateX(Math.PI / 2)
    .scale(1, 1.2, 1);
  const parts: Part[] = [
    paint(bank.translate(0, 0.02, 0), west ? 0x55583a : 0x4f5735),
    paint(
      new THREE.CylinderGeometry(g.ring - 0.5, g.ring - 0.5, 0.12, 20).translate(0, 0.02, 0),
      0x77725a,
    ),
    // Legs, turntable, and the cradle between its two cheeks.
    box(3.5 * k, 0.2, 0.32, 0, 0.32, 0, iron),
    box(0.32, 0.2, 3.5 * k, 0, 0.32, 0, iron),
    paint(new THREE.CylinderGeometry(0.72 * k, 0.86 * k, 0.4, 14).translate(0, 0.6, 0), iron),
    box(1.5 * k, 0.18, 1.7 * k, 0, 0.86, 0.1, iron),
  ];
  const axis = 1.45;
  const lift = 0.62;
  const cos = Math.cos(lift);
  const sin = Math.sin(lift);
  for (const s of [-1, 1]) {
    const x = s * g.apart;
    parts.push(
      box(0.12, 0.85, 0.8 * k, s * (g.apart + 0.24), 1.25, 0.1, iron),
      // Breech, barrel and flash hider.
      box(0.24 * k + 0.04, 0.3 * k + 0.05, 1.5 * k, 0, 0, 0.35 * k, iron)
        .rotateX(lift)
        .translate(x, axis, 0),
      beam(v(x, axis, 0), v(x, axis + sin * g.barrel, -cos * g.barrel), g.bore, dark),
      beam(
        v(x, axis + sin * (g.barrel - 0.3), -cos * (g.barrel - 0.3)),
        v(x, axis + sin * (g.barrel + 0.05), -cos * (g.barrel + 0.05)),
        g.bore * 1.8,
        dark,
      ),
      box(0.5 * k, 0.55 * k, 0.75 * k, s * (g.apart + 0.6 * k), 1.12, 0.35, iron),
      // The gunner's shield.
      box(0.62 * k, 0.75 * k, 0.05, s * (g.apart + 0.62 * k), 1.5, -0.42 * k, iron),
    );
  }
  if (g.dish > 0) {
    // Hollow in front and closed behind, so that it is seen from both sides.
    const rim = [0, 0.45, 0.8, 1, 1, 0.72, 0].map(
      (r, i) =>
        new THREE.Vector2(r * g.dish, [-0.3, -0.24, -0.1, 0.06, 0.1, -0.02, -0.16][i]! * g.dish),
    );
    const plate = new THREE.LatheGeometry(rim, 14)
      .rotateX(-Math.PI / 2 + 0.45)
      .translate(0, 2.35 + 0.25 * k, 0.6 * k);
    parts.push(
      paint(plate, west ? 0xb9bab2 : 0x7f8a72),
      box(0.16, 1.5, 0.16, 0, 1.7, 0.85 * k, iron),
      box(0.62, 0.4, 0.45, 0, 2.15 + 0.25 * k, 0.92 * k, iron),
    );
  }
  // Boxes with ammunition, and the crew, with helmets of their side.
  parts.push(box(0.9, 0.4, 0.5, -g.ring * 0.5, 0.25, g.ring * 0.52, 0x55583f));
  for (const [x, z] of [
    [g.ring * 0.46, g.ring * 0.4],
    [-g.ring * 0.2, g.ring * 0.62],
  ] as const)
    parts.push(
      paint(
        new THREE.CapsuleGeometry(0.21, 0.95, 3, 7).translate(x, 0.8, z),
        west ? 0x5d6247 : 0x6b6b50,
      ),
      paint(new THREE.SphereGeometry(0.17, 7, 6).translate(x, 1.55, z), west ? 0x4b503c : 0x59604a),
    );
  return parts;
}

export const gun1989 = {
  heavy: (side: Side): Part[] =>
    twin(side, { ring: 3, barrel: 4.1, apart: 0.34, bore: 0.075, dish: 0.72 }),
  medium: (side: Side): Part[] =>
    twin(side, {
      ring: 2.1,
      barrel: 2.9,
      apart: side === 'allies' ? 0.28 : 0.22,
      bore: 0.05,
      dish: 0.5,
    }),
  light: (side: Side): Part[] =>
    twin(side, { ring: 1.7, barrel: 1.75, apart: 0.2, bore: 0.032, dish: 0 }),
};
