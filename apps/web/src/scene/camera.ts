import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import {
  addScaled,
  axisAngle,
  clamp,
  copy,
  multiply,
  quat,
  rotate,
  unrotate,
  vec,
  type Quat,
  type Vec3,
} from '@df3d/shared';
import type { Ground } from '@df3d/world';
import { SHAPES } from './aircraft/shapes.ts';

export type View = 'outside' | 'cockpit';

export interface CameraPose {
  position: Vec3;
  attitude: Quat;
  /** Vertical field of view in degrees. */
  fov: number;
}

export interface CameraInput {
  view: View;
  type: AircraftId;
  position: Vec3;
  attitude: Quat;
  /** Frame the player aims with. */
  aim: Quat;
  look: { x: number; y: number };
  /** Distance from which the aircraft is photographed, right in the middle; null = flying. */
  studio: number | null;
  zoom: boolean;
  /** 0…1: how close to the stall the wing is; shakes the view. */
  buffet: number;
  time: number;
}

const X = vec(1, 0, 0);
const Y = vec(0, 1, 0);
const FORWARD = vec(0, 0, -1);

const turned = quat();
const direction = vec();
const up = vec();
const eye = vec();

/** How much farther behind a jet, which is half as long again or twice as long as a Spitfire, or a giant. */
function farther(id: AircraftId): number {
  const { engine, length } = AIRCRAFT[id];
  if (length > 30) return length / 12;
  return engine.kind === 'jet' ? clamp(length / 10.8, 1.3, 1.9) : 1;
}

/** Where the camera stands and looks; a pure function apart from the smoothed field of view. */
export function placeCamera(out: CameraPose, c: CameraInput, ground: Ground, dt: number): void {
  const inside = c.view === 'cockpit';
  if (inside) {
    copy(eye, SHAPES[c.type].eye);
    addScaled(out.position, c.position, rotate(eye, c.attitude, eye), 1);
    // The head turns part of the way to where the player aims.
    unrotate(direction, c.attitude, rotate(direction, c.aim, FORWARD));
    const yaw = clamp(Math.atan2(direction.x, -direction.z) * 0.55, -1.1, 1.1) + c.look.x;
    const pitch = clamp(Math.asin(clamp(direction.y, -1, 1)) * 0.45, -0.4, 0.7) + c.look.y;
    multiply(out.attitude, c.attitude, axisAngle(turned, Y, -yaw));
    multiply(out.attitude, out.attitude, axisAngle(turned, X, pitch));
  } else {
    multiply(out.attitude, c.aim, axisAngle(turned, Y, -c.look.x));
    multiply(out.attitude, out.attitude, axisAngle(turned, X, c.look.y));
    rotate(direction, out.attitude, FORWARD);
    rotate(up, out.attitude, Y);
    const k = farther(c.type);
    addScaled(out.position, c.position, direction, -(c.studio ?? 15.5 * k));
    if (c.studio === null) addScaled(out.position, out.position, up, 3.4 * k);
    const floor = ground.height(out.position.x, out.position.z) + 1.6;
    if (out.position.y < floor) out.position.y = floor;
  }
  if (c.buffet > 0.02) {
    const k = Math.min(c.buffet, 0.6) * 0.012;
    axisAngle(turned, X, Math.sin(c.time * 61) * k);
    multiply(out.attitude, out.attitude, turned);
    axisAngle(turned, Y, Math.sin(c.time * 47 + 1) * k);
    multiply(out.attitude, out.attitude, turned);
  }
  const fov = c.studio !== null ? 40 : c.zoom ? 24 : inside ? 68 : 58;
  out.fov += (fov - out.fov) * (1 - Math.exp(-12 * dt));
}
