import type { Quat, Vec3 } from '@df3d/shared';

/** Places are sent in steps of 2 cm around the middle of the map, 24 bits for each axis: 167 km. */
const CENTI = 50;
const MIDDLE = 0x80_0000;
const MOST = 0xff_ffff;

/** Writes numbers one after the other into bytes. */
export class Writer {
  private view: DataView;
  private at = 0;

  constructor(size = 256) {
    this.view = new DataView(new ArrayBuffer(size));
  }

  /** Makes room and returns where it is; `view` may be another one afterwards. */
  private room(bytes: number): number {
    const at = this.at;
    this.at += bytes;
    if (this.at > this.view.byteLength) {
      const bigger = new Uint8Array(Math.max(this.at, this.view.byteLength * 2));
      bigger.set(new Uint8Array(this.view.buffer));
      this.view = new DataView(bigger.buffer);
    }
    return at;
  }

  get length(): number {
    return this.at;
  }

  u8(v: number): void {
    const at = this.room(1);
    this.view.setUint8(at, clip(v, 0, 0xff));
  }

  u16(v: number): void {
    const at = this.room(2);
    this.view.setUint16(at, clip(v, 0, 0xffff));
  }

  i16(v: number): void {
    const at = this.room(2);
    this.view.setInt16(at, clip(v, -0x8000, 0x7fff));
  }

  u32(v: number): void {
    const at = this.room(4);
    this.view.setUint32(at, clip(v, 0, 0xffff_ffff));
  }

  f32(v: number): void {
    const at = this.room(4);
    this.view.setFloat32(at, v);
  }

  /** A share 0…1 in one byte. */
  share(v: number): void {
    this.u8(v * 255);
  }

  flags(...on: boolean[]): void {
    this.u8(on.reduce((n, b, i) => n | (b ? 1 << i : 0), 0));
  }

  text(s: string): void {
    const length = Math.min(s.length, 255);
    this.u8(length);
    for (let i = 0; i < length; i++) this.u16(s.charCodeAt(i));
  }

  bytes(b: Uint8Array): void {
    const at = this.room(b.length);
    new Uint8Array(this.view.buffer).set(b, at);
  }

  place(v: Vec3): void {
    for (const n of [v.x, v.y, v.z]) {
      const c = clip(n * CENTI + MIDDLE, 0, MOST);
      this.u8(c >> 16);
      this.u16(c & 0xffff);
    }
  }

  /** Three numbers of the same kind, `step` apart at the finest. */
  small(v: Vec3, step: number): void {
    this.i16(v.x / step);
    this.i16(v.y / step);
    this.i16(v.z / step);
  }

  turn(q: Quat): void {
    for (const n of [q.x, q.y, q.z, q.w]) this.i16(n * 0x7fff);
  }

  done(): Uint8Array {
    return new Uint8Array(this.view.buffer, 0, this.at).slice();
  }
}

/** NaN becomes the lower end, like everything else that does not fit. */
const clip = (v: number, from: number, to: number): number =>
  v > from ? (v < to ? Math.round(v) : to) : from;

/** Reads the same numbers; throws a RangeError when there are not enough. */
export class Reader {
  private readonly view: DataView;
  private at = 0;

  constructor(b: Uint8Array) {
    this.view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  }

  private take(bytes: number): number {
    const at = this.at;
    this.at += bytes;
    return at;
  }

  get left(): number {
    return this.view.byteLength - this.at;
  }

  u8(): number {
    return this.view.getUint8(this.take(1));
  }

  u16(): number {
    return this.view.getUint16(this.take(2));
  }

  i16(): number {
    return this.view.getInt16(this.take(2));
  }

  u32(): number {
    return this.view.getUint32(this.take(4));
  }

  f32(): number {
    return this.view.getFloat32(this.take(4));
  }

  share(): number {
    return this.u8() / 255;
  }

  flags(): (i: number) => boolean {
    const n = this.u8();
    return (i) => (n & (1 << i)) !== 0;
  }

  text(): string {
    return String.fromCharCode(...Array.from({ length: this.u8() }, () => this.u16()));
  }

  place(): Vec3 {
    const one = (): number => (this.u8() * 0x1_0000 + this.u16() - MIDDLE) / CENTI;
    return { x: one(), y: one(), z: one() };
  }

  small(step: number): Vec3 {
    return { x: this.i16() * step, y: this.i16() * step, z: this.i16() * step };
  }

  turn(): Quat {
    const [x, y, z, w] = [this.i16(), this.i16(), this.i16(), this.i16()];
    const l = Math.hypot(x, y, z, w) || 1;
    return { x: x / l, y: y / l, z: z / l, w: w / l };
  }
}
