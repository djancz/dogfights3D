/**
 * Vectors and rotations. World axes: x east, y up, z south. Body axes: x right,
 * y up, z back, so the nose points to −z, the same as a Three.js camera.
 *
 * Functions write into their first argument and return it; arguments may alias.
 */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export const vec = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const quat = (x = 0, y = 0, z = 0, w = 1): Quat => ({ x, y, z, w });

export function set(o: Vec3, x: number, y: number, z: number): Vec3 {
  o.x = x;
  o.y = y;
  o.z = z;
  return o;
}

export const copy = (o: Vec3, a: Vec3): Vec3 => set(o, a.x, a.y, a.z);
export const clone = (a: Vec3): Vec3 => ({ x: a.x, y: a.y, z: a.z });
export const add = (o: Vec3, a: Vec3, b: Vec3): Vec3 => set(o, a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (o: Vec3, a: Vec3, b: Vec3): Vec3 => set(o, a.x - b.x, a.y - b.y, a.z - b.z);
export const scale = (o: Vec3, a: Vec3, k: number): Vec3 => set(o, a.x * k, a.y * k, a.z * k);

/** o = a + b·k */
export const addScaled = (o: Vec3, a: Vec3, b: Vec3, k: number): Vec3 =>
  set(o, a.x + b.x * k, a.y + b.y * k, a.z + b.z * k);

export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const length = (a: Vec3): number => Math.sqrt(dot(a, a));
export const distance = (a: Vec3, b: Vec3): number =>
  Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2);

export const cross = (o: Vec3, a: Vec3, b: Vec3): Vec3 =>
  set(o, a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);

/** Unit vector; a zero vector becomes the nose direction −z. */
export function normalize(o: Vec3, a: Vec3): Vec3 {
  const l = length(a);
  return l > 1e-12 ? scale(o, a, 1 / l) : set(o, 0, 0, -1);
}

export const lerpVec = (o: Vec3, a: Vec3, b: Vec3, t: number): Vec3 =>
  set(o, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);

export function copyQuat(o: Quat, a: Quat): Quat {
  o.x = a.x;
  o.y = a.y;
  o.z = a.z;
  o.w = a.w;
  return o;
}

/** Body → world. */
export function rotate(o: Vec3, q: Quat, v: Vec3): Vec3 {
  const { x, y, z, w } = q;
  const tx = 2 * (y * v.z - z * v.y);
  const ty = 2 * (z * v.x - x * v.z);
  const tz = 2 * (x * v.y - y * v.x);
  return set(
    o,
    v.x + w * tx + y * tz - z * ty,
    v.y + w * ty + z * tx - x * tz,
    v.z + w * tz + x * ty - y * tx,
  );
}

/** World → body. */
export function unrotate(o: Vec3, q: Quat, v: Vec3): Vec3 {
  const { x, y, z, w } = q;
  const tx = 2 * (z * v.y - y * v.z);
  const ty = 2 * (x * v.z - z * v.x);
  const tz = 2 * (y * v.x - x * v.y);
  return set(
    o,
    v.x + w * tx + z * ty - y * tz,
    v.y + w * ty + x * tz - z * tx,
    v.z + w * tz + y * tx - x * ty,
  );
}

export function multiply(o: Quat, a: Quat, b: Quat): Quat {
  const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y;
  const y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x;
  const z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w;
  const w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z;
  o.x = x;
  o.y = y;
  o.z = z;
  o.w = w;
  return o;
}

export function normalizeQuat(o: Quat, a: Quat): Quat {
  const l = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z + a.w * a.w) || 1;
  o.x = a.x / l;
  o.y = a.y / l;
  o.z = a.z / l;
  o.w = a.w / l;
  return o;
}

export function axisAngle(o: Quat, axis: Vec3, angle: number): Quat {
  const s = Math.sin(angle / 2);
  o.x = axis.x * s;
  o.y = axis.y * s;
  o.z = axis.z * s;
  o.w = Math.cos(angle / 2);
  return o;
}

/** Turns `q` by the body rates `w` (rad/s) over `dt`. */
export function integrateRotation(q: Quat, w: Vec3, dt: number): Quat {
  const rate = length(w);
  if (rate < 1e-9) return q;
  const s = Math.sin((rate * dt) / 2) / rate;
  const step = { x: w.x * s, y: w.y * s, z: w.z * s, w: Math.cos((rate * dt) / 2) };
  return normalizeQuat(q, multiply(q, q, step));
}

/**
 * Attitude from heading (0 = north, π/2 = east), pitch (nose up) and bank
 * (right wing down).
 */
export function fromHeading(o: Quat, heading: number, pitch = 0, bank = 0): Quat {
  const yaw = axisAngle(quat(), { x: 0, y: 1, z: 0 }, -heading);
  const up = axisAngle(quat(), { x: 1, y: 0, z: 0 }, pitch);
  const roll = axisAngle(quat(), { x: 0, y: 0, z: 1 }, -bank);
  return multiply(o, multiply(yaw, yaw, up), roll);
}

/** Shortest-path interpolation, normalised. */
export function slerp(o: Quat, a: Quat, b: Quat, t: number): Quat {
  let c = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
  const sign = c < 0 ? -1 : 1;
  c *= sign;
  let ka = 1 - t;
  let kb = t;
  if (c < 0.9995) {
    const angle = Math.acos(c);
    const s = Math.sin(angle);
    ka = Math.sin((1 - t) * angle) / s;
    kb = Math.sin(t * angle) / s;
  }
  kb *= sign;
  o.x = a.x * ka + b.x * kb;
  o.y = a.y * ka + b.y * kb;
  o.z = a.z * ka + b.z * kb;
  o.w = a.w * ka + b.w * kb;
  return normalizeQuat(o, o);
}
