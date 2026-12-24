import { AIRCRAFT } from '@df3d/aircraft';
import { addScaled, clamp, rotate, smoothstep, vec, type Vec3 } from '@df3d/shared';
import type { FlightState } from '@df3d/sim';
import { trueToIndicated } from '@df3d/world';
import * as THREE from 'three';
import { t } from '../i18n.ts';

const INK = '#f4f0e2';
const WARN = '#ffb03a';
const DANGER = '#ff5a3c';

export interface HudFrame {
  flight: FlightState;
  position: Vec3;
  attitude: { x: number; y: number; z: number; w: number };
  /** Direction the player aims at, when flying with the mouse. */
  aim: Vec3 | null;
  camera: THREE.PerspectiveCamera;
  instruments: boolean;
  /** Metres above land or water. */
  clearance: number;
}

/** The display over the picture, painted on its own canvas every frame. */
export class Hud {
  private readonly g: CanvasRenderingContext2D;
  private readonly canvas: HTMLCanvasElement;
  private readonly p = new THREE.Vector3();
  private scale = 1;
  private width = 0;
  private height = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.scale = Math.min(pixelRatio, 2);
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * this.scale);
    this.canvas.height = Math.round(height * this.scale);
  }

  clear(): void {
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  draw(f: HudFrame): void {
    const { g } = this;
    this.clear();
    g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    this.sight(f.flight);
    if (f.instruments) {
      this.crosshair(f);
      this.instruments(f);
    }
    if (f.aim) this.aimRing(f);
  }

  /** Point in the world → screen, or null behind the camera. */
  project(at: Vec3, camera: THREE.PerspectiveCamera): { x: number; y: number } | null {
    this.p.set(at.x, at.y, at.z).applyMatrix4(camera.matrixWorldInverse);
    if (this.p.z > -0.1) return null;
    this.p.applyMatrix4(camera.projectionMatrix);
    return { x: ((this.p.x + 1) / 2) * this.width, y: ((1 - this.p.y) / 2) * this.height };
  }

  private aimRing(f: HudFrame): void {
    const p = this.project(addScaled(vec(), f.position, f.aim!, 2000), f.camera);
    if (!p) return;
    const { g } = this;
    g.lineWidth = 1.6;
    g.strokeStyle = INK;
    g.globalAlpha = 0.9;
    g.beginPath();
    g.arc(p.x, p.y, 13, 0, Math.PI * 2);
    g.stroke();
    g.globalAlpha = 1;
  }

  /** Where the guns point. */
  private crosshair(f: HudFrame): void {
    const nose = rotate(vec(), f.attitude, vec(0, 0, -1));
    const p = this.project(addScaled(vec(), f.position, nose, 300), f.camera);
    if (!p) return;
    const { g } = this;
    g.strokeStyle = f.flight.stall > 0.25 ? DANGER : INK;
    g.lineWidth = 1.6;
    g.beginPath();
    for (const [x, y] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      g.moveTo(p.x + x * 5, p.y + y * 5);
      g.lineTo(p.x + x * 13, p.y + y * 13);
    }
    g.stroke();
  }

  private instruments(f: HudFrame): void {
    const { g } = this;
    const s = f.flight;
    const spec = AIRCRAFT[s.type];
    const speed = Math.hypot(s.velocity.x, s.velocity.y, s.velocity.z);
    const indicated = trueToIndicated(speed, s.position.y);
    const rows: [string, string, string][] = [
      [
        t('Speed'),
        `${Math.round(indicated * 3.6)} km/h`,
        indicated > spec.limits.neverExceed * 0.95 ? DANGER : s.stall > 0.2 ? WARN : INK,
      ],
      [
        t('Altitude'),
        `${Math.round(s.position.y)} m`,
        f.clearance < 120 && s.velocity.y < -5 ? DANGER : INK,
      ],
      [
        t('Throttle'),
        s.boost && s.throttle > 0.97 ? t('EMERGENCY') : `${Math.round(s.throttle * 100)} %`,
        s.boost ? WARN : INK,
      ],
      [
        t('Coolant'),
        `${Math.round(40 + s.heat * 75)} °C`,
        s.heat > 1 ? DANGER : s.heat > 0.93 ? WARN : INK,
      ],
      [t('Load'), `${s.load.toFixed(1)} g`, Math.abs(s.blackout) > 0.35 ? WARN : INK],
    ];
    const x = 26;
    let y = this.height - 26 - (rows.length - 1) * 24;
    g.textBaseline = 'alphabetic';
    for (const [name, value, colour] of rows) {
      g.font = '500 13px system-ui, sans-serif';
      this.text(name, x, y, 'rgba(244,240,226,0.72)');
      g.font = '600 17px system-ui, sans-serif';
      this.text(value, x + 92, y, colour);
      y += 24;
    }
    const warnings: string[] = [];
    if (s.stall > 0.3) warnings.push(t('Stall'));
    if (s.starved > 0.35) warnings.push(t('Engine starved: stop pushing'));
    if (indicated > spec.limits.neverExceed * 0.95) warnings.push(t('Too fast'));
    if (s.flaps > 0.02) warnings.push(t('Flaps'));
    g.font = '600 16px system-ui, sans-serif';
    g.textAlign = 'center';
    warnings.forEach((w, i) => this.text(w, this.width / 2, this.height * 0.72 + i * 22, WARN));
    g.textAlign = 'left';
  }

  private text(s: string, x: number, y: number, colour: string): void {
    const { g } = this;
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(12,16,20,0.55)';
    g.strokeText(s, x, y);
    g.fillStyle = colour;
    g.fillText(s, x, y);
  }

  /** Sight narrows and greys under load, reddens under negative load. */
  private sight(s: FlightState): void {
    const { g, width, height } = this;
    const k = clamp(Math.abs(s.blackout), 0, 1);
    if (k < 0.05) return;
    const r = Math.hypot(width, height) / 2;
    const open = 1 - smoothstep(0.1, 0.95, k);
    const edge = s.blackout > 0 ? '8,8,10' : '120,8,4';
    const shade = g.createRadialGradient(
      width / 2,
      height / 2,
      r * open * 0.75,
      width / 2,
      height / 2,
      r * (0.35 + open),
    );
    shade.addColorStop(0, `rgba(${edge},${(smoothstep(0.6, 1, k) * 0.97).toFixed(3)})`);
    shade.addColorStop(1, `rgba(${edge},${(smoothstep(0.03, 0.5, k) * 0.97).toFixed(3)})`);
    g.fillStyle = shade;
    g.fillRect(0, 0, width, height);
  }
}
