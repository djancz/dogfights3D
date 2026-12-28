import { AIRCRAFT, TARGETS } from '@df3d/aircraft';
import { addScaled, clamp, rotate, smoothstep, vec, type Vec3 } from '@df3d/shared';
import {
  hasTorpedo,
  meetingPoint,
  type FlightState,
  type Missile,
  type Plane,
  type Signal,
  type Warning,
} from '@df3d/sim';
import * as THREE from 'three';
import { fx, t } from '../i18n.ts';
import type { MatchHud } from '../game/match-view.ts';
import type { MissionView, Pointer } from '../game/mission-view.ts';
import { bombRun } from './bomb-run.ts';
import { drawWarning, escape } from './warning.ts';
import { drawInstruments, instrumentsEnd, torpedoNote } from './instruments.ts';
import { drawJet } from './jet.ts';
import { drawMatch } from './match.ts';
import { drawMission, lastName, type Pen } from './mission.ts';
import { THING_NAMES } from './names.ts';
import { drawPaddles } from './paddles.ts';
import { letters, RADAR, type Room } from './room.ts';
import { sightOnThing, sightPoint, type GroundMark, type Mark } from './targets.ts';

const INK = '#f4f0e2';
const WARN = '#ffb03a';
const DANGER = '#ff5a3c';
const ENEMY = '#ff7a5c';
const FRIEND = '#9fd0ff';
const GOOD = '#a9e08a';
/** Closer than this (m) players and pilots of the own squadron have their names beside them. */
const NAMED = 1200;

export interface HudFrame {
  /** Where there is room beside the camera of a phone and the buttons for fingers. */
  room: Room;
  flight: FlightState;
  position: Vec3;
  attitude: { x: number; y: number; z: number; w: number };
  /** Direction the player aims at, when flying with the mouse. */
  aim: Vec3 | null;
  camera: THREE.PerspectiveCamera;
  instruments: boolean;
  /** Metres above land or water. */
  clearance: number;
  plane: Plane;
  marks: readonly Mark[];
  missiles: readonly Missile[];
  target: Mark | null;
  ground: readonly GroundMark[];
  /** Where a bomb dropped now would fall. */
  impact: Vec3 | null;
  /** A nuclear bomb falls, or its wave is on its way here. */
  warning: Warning | null;
  /** What the own nuclear bomb would do to the own aircraft if it were dropped now. */
  foreseen: Warning | null;
  /** Share of the picture that a flash takes. */
  flash: number;
  /** Standing on a strip of the own side. */
  home: boolean;
  /** Close to the edge of the map. */
  edge: boolean;
  /** Looking through the reflector sight instead of from outside. */
  inside: boolean;
  /** Aids the player switched on. */
  showMarks: boolean;
  showLead: boolean;
  /** The own carrier when it is some way off, and what its landing officer shows. */
  deck: { pointer: Pointer | null; signal: Signal | null; wheels: boolean } | null;
  /** Goals, radio and the way, when a mission is flown. */
  mission: MissionView | null;
  /** Score, time and table of a battle against others. */
  match: MatchHud | null;
  /** Time runs faster. */
  hurry: boolean;
  messages: readonly { text: string; good: boolean; age: number }[];
  /** Seconds since the last hit scored and the last hit taken. */
  scored: number;
  struck: number;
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
    if (f.flash > 0.004) {
      g.fillStyle = `rgba(255,252,244,${f.flash.toFixed(3)})`;
      g.fillRect(0, 0, this.width, this.height);
    }
    this.sight(f.flight, f.struck);
    if (f.instruments && f.warning) drawWarning(this.pen(f), f.warning);
    if (f.instruments) {
      if (f.showMarks) {
        this.groundMarkers(f);
        this.markers(f);
      }
      if (f.impact && f.showLead && !f.plane.grounded)
        if (hasTorpedo(f.plane)) this.torpedoSight(f.impact, f);
        else {
          this.bombSight(f.impact, f.camera);
          this.bombAimer(f, f.impact);
        }
      this.crosshair(f);
      // On a phone the table needs their place.
      if (!f.room.touch || !f.match?.table) drawInstruments(this.pen(f), f);
      this.messages(f);
    }
    // Whoever waits for the next aircraft still wants to know how things are going.
    if (f.mission && (f.instruments || f.match)) {
      const phone = f.room.touch && f.instruments;
      const radar = phone && f.plane.sensors ? 2 * RADAR + 10 : 0;
      drawMission(this.pen(f), f.mission, phone ? instrumentsEnd(f) : 0, radar);
      if (f.mission.pointer && f.instruments) this.signpost(f.mission.pointer, f.camera);
    }
    if (f.instruments && f.deck) {
      if (f.deck.pointer) this.signpost(f.deck.pointer, f.camera);
      if (f.deck.signal) drawPaddles(this.pen(f), f.deck.signal, performance.now() / 1000);
    }
    if (f.instruments && f.plane.sensors) this.jet(f);
    if (f.aim) this.aimRing(f);
    if (f.match) {
      if (!f.instruments) this.messages(f);
      drawMatch(this.pen(f), f.match);
    }
  }

  private pen({ room }: HudFrame): Pen {
    const { g, width, height } = this;
    return { g, width, height, room, text: (s, x, y, colour) => this.text(s, x, y, colour) };
  }

  private jet(f: HudFrame): void {
    const { camera } = f;
    drawJet(this.pen(f), {
      ...f,
      perRadian: this.height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2),
      project: (at) => this.project(at, camera),
      arrow: (at, colour) => this.arrow(at, camera, colour),
    });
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

  /** Small diamonds over enemy ships, vehicles and buildings; the nearest ones have names. */
  private groundMarkers(f: HudFrame): void {
    const { g } = this;
    g.textAlign = 'center';
    f.ground.forEach((m, i) => {
      const p = this.project(m.at, f.camera);
      if (!p || p.x < 0 || p.x > this.width || p.y < 0 || p.y > this.height) {
        if (i === 0 && m.wanted && !f.target) this.arrow(m.at, f.camera, WARN);
        return;
      }
      if (i === 0 && f.showLead) this.lead(sightOnThing(f.plane, m), f.camera);
      const y = p.y - Math.max(10, (this.height * 14) / Math.max(m.distance, 200));
      g.strokeStyle = 'rgba(255,196,96,0.9)';
      g.lineWidth = i === 0 ? 1.8 : 1.2;
      g.beginPath();
      g.moveTo(p.x, y - 6);
      g.lineTo(p.x + 5, y);
      g.lineTo(p.x, y + 6);
      g.lineTo(p.x - 5, y);
      g.closePath();
      g.stroke();
      if (i > 0) return;
      g.font = '600 13px system-ui, sans-serif';
      const away =
        m.distance >= 1000
          ? `${fx(m.distance / 1000, 1)} km`
          : `${Math.round(m.distance / 10) * 10} m`;
      this.text(`${t(THING_NAMES[m.thing.kind])}  ${away}`, p.x, y - 11, WARN);
    });
    g.textAlign = 'left';
  }

  /** Cross where the next bomb would come down. */
  private bombSight(at: Vec3, camera: THREE.PerspectiveCamera): void {
    const p = this.project(at, camera);
    if (!p) return;
    const { g } = this;
    g.strokeStyle = WARN;
    g.lineWidth = 1.8;
    g.beginPath();
    g.arc(p.x, p.y, 11, 0, Math.PI * 2);
    for (const [x, y] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      g.moveTo(p.x + x * 6, p.y + y * 6);
      g.lineTo(p.x + x * 17, p.y + y * 17);
    }
    g.stroke();
  }

  /** What the bomb aimer says, below the middle of the picture. */
  private bombAimer(f: HudFrame, impact: Vec3): void {
    const run = bombRun(f.plane, impact, f.ground);
    if (!run) return;
    const { g } = this;
    const { seconds, aside } = run;
    const now = seconds < 0.6;
    const metres = Math.round(Math.abs(aside) / 10) * 10;
    const x = this.width / 2;
    const y = this.height * 0.68;
    g.textAlign = 'center';
    g.font = `700 ${now ? 26 : 20}px system-ui, sans-serif`;
    this.text(
      now ? t('Bombs away now') : t('Bombs in {s} s', { s: Math.round(seconds) }),
      x,
      y,
      WARN,
    );
    g.font = '600 15px system-ui, sans-serif';
    this.text(
      metres < 60
        ? t('On course')
        : aside < 0
          ? t('{m} m farther to the right', { m: metres })
          : t('{m} m farther to the left', { m: metres }),
      x,
      y + 24,
      metres < 60 ? '#9fe0a8' : '#f3efe2',
    );
    // Elsewhere it stands beside the other instruments, for which a phone has no room.
    if (f.foreseen && f.room.touch) {
      const [words, colour] = escape(f.foreseen);
      this.text(`${t('Escape')}: ${words}`, x, y + 44, colour);
    }
    g.textAlign = 'left';
  }

  /**
   * The way a torpedo would take if it were dropped now, and a ring where it has to lead to for the
   * nearest ship: with the line through the ring torpedo and ship meet.
   */
  private torpedoSight(from: Vec3, f: HudFrame): void {
    const { g } = this;
    const { velocity } = f.flight;
    const flat = Math.max(Math.hypot(velocity.x, velocity.z), 1);
    // The ship ahead, not the one that happens to be closest.
    let ship: GroundMark | null = null;
    let least = Infinity;
    for (const m of f.ground) {
      if (TARGETS[m.thing.kind].on !== 'sea' || m.distance > 6000) continue;
      const ahead =
        ((m.at.x - f.position.x) * velocity.x + (m.at.z - f.position.z) * velocity.z) / flat;
      const cost = m.distance * (3 - (2 * ahead) / Math.max(m.distance, 1));
      if (cost < least) {
        least = cost;
        ship = m;
      }
    }
    const meet = ship && meetingPoint(f.plane, ship.thing);
    const colour = torpedoNote(f) === null ? GOOD : WARN;
    g.strokeStyle = colour;
    g.lineWidth = 1.8;
    g.beginPath();
    let last: { x: number; y: number } | null = null;
    // Drawn in short pieces: some of it may lie behind the camera.
    for (let m = 0; m <= 1800; m += 60) {
      const p = this.project(
        vec(from.x + (velocity.x / flat) * m, 0, from.z + (velocity.z / flat) * m),
        f.camera,
      );
      if (p && last && (m / 60) % 2 === 1) {
        g.moveTo(last.x, last.y);
        g.lineTo(p.x, p.y);
      }
      last = p;
    }
    g.stroke();
    if (meet) this.lead(meet.at, f.camera);
  }

  private markers(f: HudFrame): void {
    const { g } = this;
    g.textAlign = 'center';
    for (const m of f.marks) {
      const p = this.project(m.at, f.camera);
      const chosen = m === f.target;
      const colour = m.friend ? FRIEND : chosen ? ENEMY : 'rgba(255,130,104,0.75)';
      if (p && p.x > 0 && p.x < this.width && p.y > 0 && p.y < this.height) {
        const size = Math.max(7, Math.min(40, (this.height * 9) / Math.max(m.distance, 60)));
        g.strokeStyle = colour;
        g.lineWidth = chosen ? 1.8 : 1.2;
        g.beginPath();
        // Corners only: the aircraft itself stays free.
        for (const [x, y] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ] as const) {
          g.moveTo(p.x + x * size, p.y + y * size * 0.45);
          g.lineTo(p.x + x * size, p.y + y * size);
          g.lineTo(p.x + x * size * 0.45, p.y + y * size);
        }
        g.stroke();
        if (chosen) {
          const away =
            m.distance >= 1000
              ? `${fx(m.distance / 1000, 1)} km`
              : `${Math.round(m.distance / 10) * 10} m`;
          g.font = '600 13px system-ui, sans-serif';
          const { shortName } = AIRCRAFT[m.plane.type];
          const who = m.plane.pilot === 'player' ? `${m.plane.name}, ${shortName}` : shortName;
          // The sign of the seeker around the target needs its room.
          const held = f.plane.sensors?.target === m.plane.id ? 32 : 0;
          this.text(`${who}  ${away}`, p.x, p.y - Math.max(size + 7, held), colour);
        } else if (
          m.distance < NAMED &&
          (m.plane.pilot === 'player' || (m.friend && m.plane.group === 'wing'))
        ) {
          const { name, type } = m.plane;
          g.font = '500 12px system-ui, sans-serif';
          if (name !== AIRCRAFT[type].shortName)
            this.text(
              m.plane.group === 'wing' ? lastName(name) : name,
              p.x,
              p.y - size - 6,
              colour,
            );
        }
      } else if (chosen) this.arrow(m.at, f.camera, ENEMY);
    }
    g.textAlign = 'left';
    if (f.target && f.showLead) this.lead(sightPoint(f.plane, f.target), f.camera);
  }

  /** Small ring where the sight has to be to hit something that moves. */
  private lead(at: Vec3 | null, camera: THREE.PerspectiveCamera): void {
    const p = at && this.project(at, camera);
    if (!p) return;
    const { g } = this;
    g.strokeStyle = WARN;
    g.lineWidth = 1.8;
    g.beginPath();
    g.arc(p.x, p.y, 6, 0, Math.PI * 2);
    g.moveTo(p.x + 1.5, p.y);
    g.arc(p.x, p.y, 1.5, 0, Math.PI * 2);
    g.stroke();
  }

  /** A place to fly to: a triangle over it with its name, or an arrow towards it. */
  private signpost(to: Pointer, camera: THREE.PerspectiveCamera): void {
    const p = this.project(to.at, camera);
    if (!p || p.x < 0 || p.x > this.width || p.y < 0 || p.y > this.height) {
      this.arrow(to.at, camera, FRIEND);
      return;
    }
    const { g } = this;
    g.fillStyle = FRIEND;
    g.beginPath();
    g.moveTo(p.x, p.y);
    g.lineTo(p.x - 7, p.y - 12);
    g.lineTo(p.x + 7, p.y - 12);
    g.fill();
    g.textAlign = 'center';
    g.font = '600 13px system-ui, sans-serif';
    this.text(`${to.name}  ${fx(to.distance / 1000, 1)} km`, p.x, p.y - 18, FRIEND);
    g.textAlign = 'left';
  }

  /** Points from the middle of the picture towards something outside of it. */
  private arrow(at: Vec3, camera: THREE.PerspectiveCamera, colour: string): void {
    const { g } = this;
    this.p.set(at.x, at.y, at.z).applyMatrix4(camera.matrixWorldInverse);
    const a = Math.atan2(-this.p.y, this.p.x);
    const r = Math.min(this.width, this.height) * 0.36;
    const x = this.width / 2 + Math.cos(a) * r;
    const y = this.height / 2 + Math.sin(a) * r;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(12, 0);
    g.lineTo(-6, -8);
    g.lineTo(-2, 0);
    g.lineTo(-6, 8);
    g.fill();
    g.restore();
  }

  private messages(f: HudFrame): void {
    const { g } = this;
    const { touch, right, under } = f.room;
    g.textAlign = 'right';
    g.font = letters(f.room, 15);
    let y = touch ? under : 34;
    // On a phone the buttons under the thumb begin a few lines below.
    for (const m of touch ? f.messages.slice(0, 4) : f.messages) {
      g.globalAlpha = clamp((9 - m.age) / 2, 0, 1);
      this.text(m.text, this.width - (touch ? right : 26), y, m.good ? FRIEND : INK);
      y += touch ? 17 : 23;
    }
    g.globalAlpha = 1;
    g.textAlign = 'left';
  }

  /** Where the guns point. */
  private crosshair(f: HudFrame): void {
    const nose = rotate(vec(), f.attitude, vec(0, 0, -1));
    const p = this.project(addScaled(vec(), f.position, nose, 300), f.camera);
    if (!p) return;
    const { g } = this;
    const { guns } = AIRCRAFT[f.plane.flight.type];
    if (f.inside && !f.plane.sensors && guns.length > 0) this.reflector(p, f.camera);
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
    if (f.scored < 0.25) {
      for (const [x, y] of [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ] as const) {
        g.moveTo(p.x + x * 7, p.y + y * 7);
        g.lineTo(p.x + x * 12, p.y + y * 12);
      }
    }
    g.stroke();
  }

  /** Glowing ring of the gunsight; its radius is the lead for a crossing speed of 80 m/s. */
  private reflector(p: { x: number; y: number }, camera: THREE.PerspectiveCamera): void {
    const { g } = this;
    const r = (0.1 * this.height) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    g.strokeStyle = 'rgba(255,150,60,0.85)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(p.x, p.y, r, 0, Math.PI * 2);
    for (const s of [-1, 1]) {
      g.moveTo(p.x + s * r * 0.92, p.y);
      g.lineTo(p.x + s * r * 0.38, p.y);
    }
    g.moveTo(p.x, p.y + r * 0.92);
    g.lineTo(p.x, p.y + r * 0.38);
    g.stroke();
  }

  private text(s: string, x: number, y: number, colour: string): void {
    const { g } = this;
    g.lineJoin = 'round';
    g.lineWidth = 2.5;
    g.strokeStyle = 'rgba(12,16,20,0.6)';
    g.strokeText(s, x, y);
    g.fillStyle = colour;
    g.fillText(s, x, y);
  }

  /** Sight narrows and greys under load, reddens under negative load. */
  private sight(s: FlightState, struck: number): void {
    const { g, width, height } = this;
    if (struck < 0.35) {
      g.fillStyle = `rgba(150,20,10,${(0.22 * (1 - struck / 0.35)).toFixed(3)})`;
      g.fillRect(0, 0, width, height);
    }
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
