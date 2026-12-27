import { AIRCRAFT, MISSILES, type AircraftSpec } from '@df3d/aircraft';
import {
  addScaled,
  degToRad,
  distance,
  dot,
  normalize,
  rotate,
  sub,
  vec,
  type Vec3,
} from '@df3d/shared';
import { launchRange, type FlightState, type Missile, type Plane } from '@df3d/sim';
import { speedOfSound, trueToIndicated } from '@df3d/world';
import { fx, t } from '../i18n.ts';
import type { Pen } from './mission.ts';
import { CLUSTER, RADAR } from './room.ts';
import type { Mark } from './targets.ts';

const GREEN = '#7dff9a';
const WARN = '#ffb03a';
const DANGER = '#ff5a3c';
const INK = '#f4f0e2';

export interface JetHud {
  flight: FlightState;
  position: Vec3;
  attitude: { x: number; y: number; z: number; w: number };
  plane: Plane;
  marks: readonly Mark[];
  missiles: readonly Missile[];
  inside: boolean;
  showMarks: boolean;
  /** Pixels for an angle (rad) near the middle of the picture. */
  perRadian: number;
  project(at: Vec3): { x: number; y: number } | null;
  arrow(at: Vec3, colour: string): void;
}

export const machOf = (s: FlightState): number =>
  Math.hypot(s.velocity.x, s.velocity.y, s.velocity.z) / speedOfSound(s.position.y);

/** Rows for the list of weapons: every kind of missile, the chosen one marked, and the decoys. */
export function weaponRows(p: Plane, spec: AircraftSpec): [string, string, string][] {
  const s = p.sensors;
  if (!s) return [];
  const rows = (spec.missiles ?? []).map((l, i): [string, string, string] => {
    const left = s.left[i]!;
    const chosen = i === s.chosen;
    return [
      `${chosen ? '▸ ' : ''}${MISSILES[l.missile].name}`,
      String(left),
      left === 0 ? WARN : chosen ? GREEN : INK,
    ];
  });
  const decoys = Math.max(s.flares, s.chaff);
  rows.push([t('Decoys'), String(decoys), decoys < 10 ? WARN : INK]);
  return rows;
}

/** What the receiver and the seeker have to say, for the warnings in the middle. */
export function jetWarnings({ sensors: s, status }: Plane): string[] {
  if (status !== 'flying') return [];
  if (s?.chased) return [t('Missile! Turn across its path and throw decoys')];
  return s?.painted ? [t('A radar follows you')] : [];
}

function circle(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.stroke();
}

/** The field of the seeker, and the target it holds. */
function seeker(pen: Pen, f: JetHud): void {
  const { g } = pen;
  const s = f.plane.sensors!;
  const load = AIRCRAFT[f.plane.type].missiles?.[s.chosen];
  if (!load || s.left[s.chosen]! <= 0) return;
  const m = MISSILES[load.missile];
  const nose = rotate(vec(), f.attitude, vec(0, 0, -1));
  const c = f.project(addScaled(vec(), f.position, nose, 1000));
  g.lineWidth = 1.4;
  if (c && s.target === 0) {
    // It only has to be inside; a wide field would fill the picture.
    const r = Math.min(Math.tan(degToRad(m.offNose)) * f.perRadian, pen.height * 0.4);
    g.strokeStyle = 'rgba(125,255,154,0.35)';
    g.setLineDash(m.guidance === 'heat' ? [] : [10, 9]);
    circle(g, c.x, c.y, r);
    g.setLineDash([]);
  }
  const held = f.marks.find((k) => k.plane.id === s.target);
  const p = held && f.project(held.at);
  if (!held || !p) return;
  const sure = s.lock >= 1;
  const line = normalize(vec(), sub(vec(), held.at, f.position));
  const closing = dot(f.flight.velocity, line) - dot(held.plane.flight.velocity, line);
  const good = sure && held.distance < launchRange(m, closing, f.position.y);
  g.strokeStyle = good ? DANGER : GREEN;
  g.lineWidth = sure ? 2.2 : 1.5;
  const r = 24 + (1 - s.lock) * 26;
  if (sure) {
    g.beginPath();
    g.moveTo(p.x, p.y - r);
    g.lineTo(p.x + r, p.y);
    g.lineTo(p.x, p.y + r);
    g.lineTo(p.x - r, p.y);
    g.closePath();
    g.stroke();
  } else {
    // The ring closes while the seeker makes sure.
    g.beginPath();
    g.arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.04, s.lock));
    g.stroke();
  }
  g.textAlign = 'center';
  g.font = '600 13px system-ui, sans-serif';
  const word = good ? t('LAUNCH') : sure ? t('Out of range') : m.name;
  pen.text(word, p.x, p.y + r + 17, good ? DANGER : GREEN);
  g.textAlign = 'left';
}

/** Missiles somebody could see or hear of: the pilot is told where they come from. */
function threats(pen: Pen, f: JetHud): void {
  const { g } = pen;
  for (const m of f.missiles) {
    if (m.team === f.plane.team) continue;
    const away = distance(m.at, f.position);
    const mine = m.target === f.plane.id;
    const heard = mine && f.plane.sensors!.chased && MISSILES[m.kind].guidance !== 'heat';
    if (!heard && (!f.showMarks || away > 5500)) continue;
    const p = f.project(m.at);
    if (!p || p.x < 0 || p.x > pen.width || p.y < 0 || p.y > pen.height) {
      if (mine) f.arrow(m.at, DANGER);
      continue;
    }
    g.strokeStyle = DANGER;
    g.lineWidth = mine ? 2.2 : 1.3;
    g.beginPath();
    g.moveTo(p.x, p.y - 9);
    g.lineTo(p.x + 8, p.y + 6);
    g.lineTo(p.x - 8, p.y + 6);
    g.closePath();
    g.stroke();
    g.font = '600 12px system-ui, sans-serif';
    pen.text(`${fx(away / 1000, 1)} km`, p.x + 12, p.y + 4, DANGER);
  }
}

/** How far (m) the radar picture reaches. */
const RANGE = 32_000;

/** Everybody the pilot knows of, seen from above with the own nose up. */
function scope(pen: Pen, f: JetHud): void {
  const { g, width, height, room } = pen;
  // The corner belongs to the trigger when fingers fly; then it stands beside those buttons.
  const size = room.touch ? RADAR : 74;
  const x = width - size - (room.touch ? room.right + CLUSTER : 26);
  const y = height - size - (room.touch ? room.bottom : 26);
  g.fillStyle = 'rgba(8,16,12,0.5)';
  g.beginPath();
  g.arc(x, y, size, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(125,255,154,0.4)';
  g.lineWidth = 1;
  for (const k of [1, 0.5]) circle(g, x, y, size * k);
  const half = degToRad(AIRCRAFT[f.plane.type].sensors!.halfAngleDeg);
  g.beginPath();
  for (const s of [-1, 1]) {
    g.moveTo(x, y);
    g.lineTo(x + Math.sin(s * half) * size, y - Math.cos(half) * size);
  }
  g.stroke();
  const nose = rotate(vec(), f.attitude, vec(0, 0, -1));
  const heading = Math.atan2(nose.x, -nose.z);
  const place = (at: Vec3): { x: number; y: number } => {
    const [dx, dz] = [at.x - f.position.x, at.z - f.position.z];
    const a = Math.atan2(dx, -dz) - heading;
    // Close things need more room than far ones.
    const r = size * Math.min(1, Math.sqrt(Math.hypot(dx, dz) / RANGE));
    return { x: x + Math.sin(a) * r, y: y - Math.cos(a) * r };
  };
  for (const m of f.marks) {
    const p = place(m.at);
    g.fillStyle = m.friend ? '#9fd0ff' : '#ff7a5c';
    g.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
    if (m.plane.id !== f.plane.sensors!.target) continue;
    g.strokeStyle = GREEN;
    g.strokeRect(p.x - 5.5, p.y - 5.5, 11, 11);
  }
  for (const m of f.missiles) {
    if (m.team === f.plane.team || distance(m.at, f.position) > 12_000) continue;
    if (m.target !== f.plane.id || !f.plane.sensors!.chased) continue;
    const p = place(m.at);
    g.fillStyle = DANGER;
    g.beginPath();
    g.arc(p.x, p.y, 3, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = GREEN;
  g.beginPath();
  g.moveTo(x, y - 6);
  g.lineTo(x + 4, y + 5);
  g.lineTo(x - 4, y + 5);
  g.fill();
}

const LADDER = [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60] as const;

/** The green symbols on the glass in front of the pilot, or in his helmet. */
function glass(pen: Pen, f: JetHud): void {
  const { g } = pen;
  const s = f.flight;
  const nose = rotate(vec(), f.attitude, vec(0, 0, -1));
  const c = f.project(addScaled(vec(), f.position, nose, 1000));
  if (!c) return;
  const k = Math.min(pen.height * 0.3, 0.2 * f.perRadian);
  g.save();
  g.strokeStyle = g.fillStyle = GREEN;
  g.globalAlpha = 0.85;
  g.lineWidth = 1.5;
  g.font = '600 14px ui-monospace, monospace';
  g.beginPath();
  g.rect(c.x - k * 1.7, c.y - k * 1.15, k * 3.4, k * 2.3);
  g.clip();
  // Horizon and pitch ladder lie on the world, so they are drawn through real points of the sky.
  const flat = Math.max(Math.hypot(nose.x, nose.z), 1e-3);
  const ahead = { x: nose.x / flat, z: nose.z / flat };
  const point = (pitch: number, aside: number): { x: number; y: number } | null => {
    const cos = Math.cos(pitch);
    const d = vec(
      ahead.x * cos - ahead.z * aside,
      Math.sin(pitch),
      ahead.z * cos + ahead.x * aside,
    );
    return f.project(addScaled(vec(), f.position, d, 5000));
  };
  const rung = (deg: number, wide: number): void => {
    const a = point(degToRad(deg), -wide);
    const b = point(degToRad(deg), wide);
    if (!a || !b) return;
    g.setLineDash(deg < 0 ? [8, 6] : []);
    g.beginPath();
    for (const [p, q] of [
      [a, b],
      [b, a],
    ] as const) {
      g.moveTo(p.x, p.y);
      g.lineTo(p.x + (q.x - p.x) * 0.36, p.y + (q.y - p.y) * 0.36);
    }
    g.stroke();
    if (deg !== 0) g.fillText(String(Math.abs(deg)), b.x + 5, b.y + 5);
  };
  rung(0, 0.16);
  for (const deg of LADDER) rung(deg, 0.075);
  g.setLineDash([]);
  g.restore();
  g.save();
  g.strokeStyle = g.fillStyle = GREEN;
  g.lineWidth = 1.6;
  const speed = Math.hypot(s.velocity.x, s.velocity.y, s.velocity.z);
  const path = f.project(
    addScaled(vec(), f.position, normalize(vec(), s.velocity), Math.max(speed, 1000)),
  );
  if (path && speed > 30) {
    circle(g, path.x, path.y, 7);
    g.beginPath();
    for (const [x, y] of [
      [1, 0],
      [-1, 0],
      [0, -1],
    ] as const) {
      g.moveTo(path.x + x * 7, path.y + y * 7);
      g.lineTo(path.x + x * 16, path.y + y * 14);
    }
    g.stroke();
  }
  g.font = '600 17px ui-monospace, monospace';
  g.textAlign = 'right';
  const left = c.x - k * 1.15;
  pen.text(String(Math.round(trueToIndicated(speed, s.position.y) * 3.6)), left, c.y, GREEN);
  g.font = '600 14px ui-monospace, monospace';
  pen.text(`M ${fx(machOf(s), 2)}`, left, c.y + 22, GREEN);
  pen.text(`G ${fx(s.load, 1)}`, left, c.y + 41, GREEN);
  g.textAlign = 'left';
  g.font = '600 17px ui-monospace, monospace';
  const right = c.x + k * 1.15;
  pen.text(String(Math.round(s.position.y)), right, c.y, GREEN);
  g.font = '600 14px ui-monospace, monospace';
  pen.text(
    `${s.velocity.y >= 0 ? '+' : '−'}${Math.abs(Math.round(s.velocity.y))} m/s`,
    right,
    c.y + 22,
    GREEN,
  );
  const heading = (Math.round((Math.atan2(nose.x, -nose.z) * 180) / Math.PI) + 360) % 360;
  g.textAlign = 'center';
  pen.text(String(heading).padStart(3, '0'), c.x, c.y - k * 0.95, GREEN);
  g.textAlign = 'left';
  g.restore();
}

/** Everything only the pilot of a jet has on his display. */
export function drawJet(pen: Pen, f: JetHud): void {
  if (!f.plane.sensors || f.plane.status !== 'flying') return;
  if (f.inside) glass(pen, f);
  if (!f.plane.grounded) {
    // Whoever has his wheels out wants to see the runway.
    if (f.flight.gear < 0.5) seeker(pen, f);
    threats(pen, f);
  }
  scope(pen, f);
}

/** Afterburner, or what the throttle gives without it. */
export const throttleText = (s: FlightState): string =>
  s.inflow > 0.5 ? t('AFTERBURNER') : `${Math.round(s.throttle * 100)} %`;
