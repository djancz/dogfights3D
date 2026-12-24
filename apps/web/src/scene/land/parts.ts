import * as THREE from 'three';

export type Part = THREE.BufferGeometry;

/** Gives a shape one colour; every shape comes out without an index, ready to be merged. */
export function paint(g: Part, hex: number): Part {
  const flat = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(hex);
  const n = flat.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(a, 3));
  flat.deleteAttribute('uv');
  if (g.index) flat.computeVertexNormals();
  return flat;
}

export const box = (
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  c: number,
): Part => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);

export function beam(a: THREE.Vector3, b: THREE.Vector3, r: number, c: number): Part {
  const d = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 4, 1, true);
  g.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
  );
  return paint(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), c);
}
