import { WEAPONS, type WeaponId } from '@df3d/aircraft';
import { density, GRAVITY } from '@df3d/world';

export const WEAPON_LIST = Object.keys(WEAPONS) as WeaponId[];
const CAPACITY = 12_000;
/** Bullets fly this long (s); by then they have lost most of their speed. */
export const LONGEST_FLIGHT = 3;

/** All bullets and shells in the air, kept in flat arrays. */
export class Projectiles {
  count = 0;
  readonly x = new Float64Array(CAPACITY);
  readonly y = new Float64Array(CAPACITY);
  readonly z = new Float64Array(CAPACITY);
  /** Position one step earlier. */
  readonly px = new Float64Array(CAPACITY);
  readonly py = new Float64Array(CAPACITY);
  readonly pz = new Float64Array(CAPACITY);
  readonly vx = new Float64Array(CAPACITY);
  readonly vy = new Float64Array(CAPACITY);
  readonly vz = new Float64Array(CAPACITY);
  readonly age = new Float32Array(CAPACITY);
  readonly weapon = new Uint8Array(CAPACITY);
  readonly owner = new Int32Array(CAPACITY);
  readonly tracer = new Uint8Array(CAPACITY);

  add(
    weapon: WeaponId,
    owner: number,
    tracer: boolean,
    at: { x: number; y: number; z: number },
    v: { x: number; y: number; z: number },
  ): void {
    if (this.count >= CAPACITY) return;
    const i = this.count++;
    this.x[i] = this.px[i] = at.x;
    this.y[i] = this.py[i] = at.y;
    this.z[i] = this.pz[i] = at.z;
    this.vx[i] = v.x;
    this.vy[i] = v.y;
    this.vz[i] = v.z;
    this.age[i] = 0;
    this.weapon[i] = WEAPON_LIST.indexOf(weapon);
    this.owner[i] = owner;
    this.tracer[i] = tracer ? 1 : 0;
  }

  /** Moves everything by one step; drag grows with the square of the speed. */
  move(dt: number): void {
    // Bullets of a battle fly close together: one density for each kilometre is plenty.
    const air = new Map<number, number>();
    for (let i = 0; i < this.count; i++) {
      const km = Math.max(0, Math.round(this.y[i]! / 1000));
      let rho = air.get(km);
      if (rho === undefined) air.set(km, (rho = density(km * 1000)));
      const vx = this.vx[i]!;
      const vy = this.vy[i]!;
      const vz = this.vz[i]!;
      const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
      const k = 1 - WEAPONS[WEAPON_LIST[this.weapon[i]!]!].dragPerMetre * rho * speed * dt;
      this.px[i] = this.x[i]!;
      this.py[i] = this.y[i]!;
      this.pz[i] = this.z[i]!;
      this.vx[i] = vx * k;
      this.vy[i] = vy * k - GRAVITY * dt;
      this.vz[i] = vz * k;
      this.x[i] = this.x[i]! + this.vx[i]! * dt;
      this.y[i] = this.y[i]! + this.vy[i]! * dt;
      this.z[i] = this.z[i]! + this.vz[i]! * dt;
      this.age[i] = this.age[i]! + dt;
    }
  }

  /** Removes one by moving the last into its place. */
  remove(i: number): void {
    const last = --this.count;
    if (i === last) return;
    for (const a of [
      this.x,
      this.y,
      this.z,
      this.px,
      this.py,
      this.pz,
      this.vx,
      this.vy,
      this.vz,
      this.age,
      this.weapon,
      this.owner,
      this.tracer,
    ])
      a[i] = a[last]!;
  }
}

/** Time a bullet needs for a distance, and how far it falls on the way. */
export function flightOf(
  weapon: WeaponId,
  distance: number,
  altitude: number,
): { time: number; drop: number } {
  const w = WEAPONS[weapon];
  const k = w.dragPerMetre * density(Math.max(altitude, 0));
  // dv/ds = −k·v gives t = (e^{ks} − 1) / (k·v₀).
  const time = (Math.exp(k * distance) - 1) / (k * w.muzzleSpeed);
  return { time, drop: 0.5 * GRAVITY * time * time * (1 - 0.3 * Math.min(1, k * distance)) };
}
