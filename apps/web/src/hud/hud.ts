import { AIRCRAFT, BOMBS, hasCoolant, hasEmergency, TARGETS, WEAPONS } from '@df3d/aircraft';
import { addScaled, clamp, rotate, smoothstep, vec, type Vec3 } from '@df3d/shared';
import {
  hasTorpedo,
  LOCKED,
  meetingPoint,
  serviceDone,
  type FlightState,
  type Missile,
  type Plane,
  type Signal,
} from '@df3d/sim';
import { trueToIndicated } from '@df3d/world';
import * as THREE from 'three';
import { fx, t } from '../i18n.ts';
import { airCooled, engineCelsius } from '../readings.ts';
import type { MatchHud } from '../game/match-view.ts';
import type { MissionView, Pointer } from '../game/mission-view.ts';
import { drawJet, jetWarnings, machOf, throttleText, weaponRows } from './jet.ts';
import { drawMatch } from './match.ts';
import { drawMission, lastName, type Pen } from './mission.ts';
import { THING_NAMES } from './names.ts';
import { drawPaddles } from './paddles.ts';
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

/** Wheels, brakes, and what a pilot on the ground may want to know. */
function groundNotes(f: HudFrame): string[] {
  const { flight: s, plane } = f;
  const out: string[] = [];
  const fixed = AIRCRAFT[s.type].gear.fixed ?? false;
  if (s.health.legs.some((l) => l <= 0)) out.push(t('Undercarriage broken: land on the belly'));
  else if (!fixed && s.gear > 0 && s.gear < LOCKED) out.push(t('Wheels moving'));
  else if (s.gear >= LOCKED && !plane.grounded) {
    const m = Math.max(0, Math.round(f.clearance - 1.8));
    out.push(
      fixed
        ? t('Landing, {m} m to the ground', { m })
        : t('Wheels down, {m} m to the ground', { m }),
    );
  }
  if (!plane.grounded) {
    // Only when it matters: low, or close to a ship.
    const near = f.ground.some((m) => TARGETS[m.thing.kind].on === 'sea' && m.distance < 6000);
    const note = near ? torpedoNote(f) : null;
    if (note) out.push(note);
    if (f.deck?.wheels)
      out.push(
        fixed
          ? t(
              'To land: throttle back, hook (key for the wheels) and flaps down, and follow the signals',
            )
          : t('To land: throttle back, wheels and flaps down, and follow the signals'),
      );
    return out;
  }
  if (plane.still > 1 && f.home) {
    const done = serviceDone(plane);
    if (done > 0 && done < 1)
      out.push(t('The ground crew is at work: {p} %', { p: Math.round(done * 100) }));
    else out.push(t('Open the throttle to take off'));
  }
  return out;
}

/** What keeps a torpedo on its rack for now: null = it may go. */
function torpedoNote(f: HudFrame): string | null {
  const load = AIRCRAFT[f.plane.type].bombs;
  const spec = load && BOMBS[load.bomb].torpedo;
  if (!spec || !hasTorpedo(f.plane)) return null;
  const { velocity } = f.flight;
  if (Math.hypot(velocity.x, velocity.z) > spec.fastest)
    return t('Torpedo: slow down below {v} km/h', {
      v: Math.floor((spec.fastest * 3.6) / 10) * 10,
    });
  if (f.clearance > spec.height) return t('Torpedo: go below {m} m', { m: spec.height });
  return null;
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
    this.sight(f.flight, f.struck);
    if (f.instruments) {
      if (f.showMarks) {
        this.groundMarkers(f);
        this.markers(f);
      }
      if (f.impact && f.showLead && !f.plane.grounded)
        if (hasTorpedo(f.plane)) this.torpedoSight(f.impact, f);
        else this.bombSight(f.impact, f.camera);
      this.crosshair(f);
      this.instruments(f);
      this.messages(f);
    }
    // Whoever waits for the next aircraft still wants to know how things are going.
    if (f.mission && (f.instruments || f.match)) {
      drawMission(this.pen(), f.mission);
      if (f.mission.pointer && f.instruments) this.signpost(f.mission.pointer, f.camera);
    }
    if (f.instruments && f.deck) {
      if (f.deck.pointer) this.signpost(f.deck.pointer, f.camera);
      if (f.deck.signal) drawPaddles(this.pen(), f.deck.signal, performance.now() / 1000);
    }
    if (f.instruments && f.plane.sensors) this.jet(f);
    if (f.aim) this.aimRing(f);
    if (f.match) {
      if (!f.instruments) this.messages(f);
      drawMatch(this.pen(), f.match);
    }
  }

  private pen(): Pen {
    const { g, width, height } = this;
    return { g, width, height, text: (s, x, y, colour) => this.text(s, x, y, colour) };
  }

  private jet(f: HudFrame): void {
    const { camera } = f;
    drawJet(this.pen(), {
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
    g.textAlign = 'right';
    g.font = '500 15px system-ui, sans-serif';
    let y = 34;
    for (const m of f.messages) {
      g.globalAlpha = clamp((9 - m.age) / 2, 0, 1);
      this.text(m.text, this.width - 26, y, m.good ? FRIEND : INK);
      y += 23;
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
    if (f.inside && !f.plane.sensors) this.reflector(p, f.camera);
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

  private instruments(f: HudFrame): void {
    const { g } = this;
    const s = f.flight;
    const spec = AIRCRAFT[s.type];
    const speed = Math.hypot(s.velocity.x, s.velocity.y, s.velocity.z);
    const indicated = trueToIndicated(speed, s.position.y);
    const boost = s.boost && hasEmergency(spec);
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
        f.plane.sensors
          ? throttleText(s)
          : boost && s.throttle > 0.97
            ? t('EMERGENCY')
            : `${Math.round(s.throttle * 100)} %`,
        boost ? WARN : INK,
      ],
      [
        airCooled(spec)
          ? t('Cylinders')
          : hasCoolant(spec)
            ? t('Coolant')
            : t('Engine|temperature'),
        `${Math.round(engineCelsius(spec, s.heat))} °C`,
        s.heat > 1 ? DANGER : s.heat > 0.93 ? WARN : INK,
      ],
      [t('Load'), `${fx(s.load, 1)} g`, Math.abs(s.blackout) > 0.35 ? WARN : INK],
    ];
    if (f.plane.sensors) {
      // Nothing to cool, but fuel that the afterburner drinks, and the speed of sound to watch.
      const fuel = s.fuel / spec.mass.fuel;
      rows[3] = [
        t('Fuel'),
        `${Math.round(s.fuel / 50) * 50} kg`,
        fuel < 0.12 ? DANGER : fuel < 0.25 ? WARN : INK,
      ];
      rows.splice(1, 0, ['Mach', fx(machOf(s), 2), INK]);
    }
    // The panel in front of the pilot shows all of this itself.
    if (f.inside) rows.length = 0;
    spec.guns.forEach((gun, i) => {
      if (spec.guns.findIndex((o) => o.weapon === gun.weapon) !== i) return;
      const left = spec.guns.reduce(
        (sum, o, k) => sum + (o.weapon === gun.weapon ? f.plane.rounds[k]! : 0),
        0,
      );
      rows.push([WEAPONS[gun.weapon].name, String(left), left < 60 ? WARN : INK]);
    });
    if (spec.turrets.length > 0) {
      const left = f.plane.rounds.slice(spec.guns.length).reduce((a, b) => a + b, 0);
      rows.push([t('Gunner'), String(left), left < 100 ? WARN : INK]);
    }
    rows.push(...weaponRows(f.plane, spec));
    if (f.plane.bombs > 0)
      rows.push([hasTorpedo(f.plane) ? t('Torpedo') : t('Bombs'), String(f.plane.bombs), INK]);
    const x = 26;
    let y = this.height - 26 - (rows.length - 1) * 24;
    g.textBaseline = 'alphabetic';
    for (const [name, value, colour] of rows) {
      g.font = '500 13px system-ui, sans-serif';
      this.text(name, x, y, 'rgba(244,240,226,0.9)');
      g.font = '600 17px system-ui, sans-serif';
      this.text(value, x + 112, y, colour);
      y += 24;
    }
    const warnings: string[] = [];
    warnings.push(...jetWarnings(f.plane));
    const { damage } = f.plane;
    const jumps = spec.parachute ?? true;
    if (damage.fire > 0)
      warnings.push(jumps ? t('Fire! Dive to put it out, or jump') : t('Fire! Dive to put it out'));
    if (damage.coolantLeak > 0)
      warnings.push(airCooled(spec) ? t('Oil is leaking') : t('Coolant is leaking'));
    if (damage.fuelLeak > 0.04) warnings.push(t('Fuel is leaking'));
    if (s.health.engines.some((h) => h <= 0.05)) warnings.push(t('Engine dead'));
    if (s.pilot < 0.99) warnings.push(t('You are wounded'));
    if (s.stall > 0.3 && !f.plane.grounded) warnings.push(t('Stall'));
    if (s.starved > 0.35) warnings.push(t('Engine starved: stop pushing'));
    if (indicated > spec.limits.neverExceed * 0.95) warnings.push(t('Too fast'));
    warnings.push(...groundNotes(f));
    if (s.flaps > 0.02 && spec.wing.flap.to > 0 && !f.plane.sensors) warnings.push(t('Flaps'));
    if (s.airBrakes > 0.02) warnings.push(t('Dive brakes'));
    if (f.hurry) warnings.push(t('Time runs four times faster'));
    if (f.edge) warnings.push(t('You are leaving the battlefield: turn back'));
    g.font = '600 16px system-ui, sans-serif';
    g.textAlign = 'center';
    warnings.forEach((w, i) => this.text(w, this.width / 2, this.height * 0.72 + i * 22, WARN));
    g.textAlign = 'left';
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
