import {
  axisAngle,
  clamp,
  copyQuat,
  multiply,
  normalizeQuat,
  quat,
  rotate,
  slerp,
  unrotate,
  vec,
  type Quat,
  type Vec3,
} from '@df3d/shared';

const X = vec(1, 0, 0);
const Y = vec(0, 1, 0);
const Z = vec(0, 0, 1);

/**
 * Where the player looks and aims. The mouse turns the frame about its own axes, so it
 * passes the zenith without a jump; the horizon levels out slowly behind it.
 */
export class AimFrame {
  readonly attitude: Quat = quat();
  private readonly turnBy = quat();
  private readonly up = vec();

  reset(q: Quat): void {
    copyQuat(this.attitude, q);
  }

  /** Turns right and up by angles in radians. */
  turn(right: number, up: number): void {
    multiply(this.attitude, this.attitude, axisAngle(this.turnBy, Y, -right));
    multiply(this.attitude, this.attitude, axisAngle(this.turnBy, X, up));
    normalizeQuat(this.attitude, this.attitude);
  }

  /** Rolls the frame towards a level horizon; near the vertical there is none. */
  level(dt: number, strength = 1.6): void {
    unrotate(this.up, this.attitude, Y);
    const flat = Math.sqrt(this.up.x ** 2 + this.up.y ** 2);
    if (flat < 0.12) return;
    const lean = Math.atan2(this.up.x, this.up.y);
    const step = lean * clamp(strength * flat * dt, 0, 1);
    multiply(this.attitude, this.attitude, axisAngle(this.turnBy, Z, -step));
    normalizeQuat(this.attitude, this.attitude);
  }

  /** Follows another attitude smoothly. */
  follow(q: Quat, dt: number, rate: number): void {
    slerp(this.attitude, this.attitude, q, 1 - Math.exp(-rate * dt));
  }

  direction(out: Vec3 = vec()): Vec3 {
    return rotate(out, this.attitude, vec(0, 0, -1));
  }
}
