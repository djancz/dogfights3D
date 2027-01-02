import { AIRCRAFT, type AircraftId, type AircraftSpec, type Nation } from '@df3d/aircraft';
import { rotate, vec } from '@df3d/shared';
import type { FlightState } from '@df3d/sim';
import { trueToIndicated } from '@df3d/world';
import * as THREE from 'three';
import { airCooled, engineCelsius } from '../../readings.ts';
import type { Air } from '../air/air.ts';
import { inAir, type Veil } from '../air/in-air.ts';
import { loftBody } from './body.ts';
import { board, instruments, varnish } from './panel-1918.ts';
import type { Shape } from './plans.ts';

const WIDTH = 1024;
const HEIGHT = 560;
export const INK = '#d8d2bd';

/** What differs from one cockpit to the next, apart from the units of the nation. */
export const FITTINGS: Record<
  AircraftId,
  { wall: number; grip: 'ring' | 'pistol'; boost: string; speeds: readonly number[] }
> = {
  spitfire1a: { wall: 0x56634a, grip: 'ring', boost: '+12', speeds: [80, 160, 240, 320, 400] },
  mustang3: { wall: 0x47513a, grip: 'pistol', boost: '+25', speeds: [100, 200, 300, 400, 500] },
  bf109e4: {
    wall: 0x4a5054,
    grip: 'pistol',
    boost: '1.4',
    speeds: [100, 200, 300, 400, 500, 600, 700],
  },
  bf109g6: {
    wall: 0x44494c,
    grip: 'pistol',
    boost: '1.4',
    speeds: [100, 200, 300, 400, 500, 600, 700],
  },
  he111h3: { wall: 0x4a5054, grip: 'pistol', boost: '1.4', speeds: [100, 200, 300, 400, 500, 600] },
  camel: { wall: 0x82704b, grip: 'ring', boost: '', speeds: [30, 60, 90, 120, 150] },
  se5a: { wall: 0x82704b, grip: 'ring', boost: '', speeds: [30, 60, 90, 120, 150] },
  dr1: { wall: 0x887953, grip: 'pistol', boost: '', speeds: [40, 80, 120, 160, 200] },
  // Nobody but bots flies the two-seaters.
  re8: { wall: 0x82704b, grip: 'ring', boost: '', speeds: [30, 60, 90, 120] },
  dfw5: { wall: 0x887953, grip: 'pistol', boost: '', speeds: [40, 80, 120, 160, 200] },
  albatros5a: { wall: 0x97683f, grip: 'pistol', boost: '', speeds: [50, 100, 150, 200, 250] },
  // Jets have a panel of their own; of these only the colour and the speeds count there.
  f16a: { wall: 0x4b5052, grip: 'pistol', boost: '', speeds: [100, 200, 300, 400, 500, 600, 700] },
  f35a: { wall: 0x3c4042, grip: 'pistol', boost: '', speeds: [100, 200, 300, 400, 500, 600, 700] },
  mig29: { wall: 0x4f8a86, grip: 'pistol', boost: '', speeds: [200, 400, 600, 800, 1000, 1200] },
  su27: { wall: 0x4f8f90, grip: 'pistol', boost: '', speeds: [200, 400, 600, 800, 1000, 1200] },
  b52g: { wall: 0x4a4e4f, grip: 'pistol', boost: '', speeds: [100, 200, 300, 400, 500, 600] },
  tu95m: { wall: 0x7f8c8b, grip: 'pistol', boost: '', speeds: [200, 400, 600, 800, 1000] },
  f86f: { wall: 0x3f4344, grip: 'pistol', boost: '', speeds: [100, 200, 300, 400, 500, 600, 700] },
  mig15bis: { wall: 0x7f8c8b, grip: 'pistol', boost: '', speeds: [200, 400, 600, 800, 1000, 1200] },
  f15c: { wall: 0x4b5052, grip: 'pistol', boost: '', speeds: [100, 200, 300, 400, 500, 600, 700] },
  mig21bis: { wall: 0x4f8f8a, grip: 'pistol', boost: '', speeds: [200, 400, 600, 800, 1000, 1200] },
  jas39c: {
    wall: 0x43494c,
    grip: 'pistol',
    boost: '',
    speeds: [100, 200, 300, 400, 500, 600, 700],
  },
  su57: { wall: 0x3f474b, grip: 'pistol', boost: '', speeds: [200, 400, 600, 800, 1000, 1200] },
  f4f4: { wall: 0x5d6a4c, grip: 'pistol', boost: '50', speeds: [50, 100, 150, 200, 250, 300, 350] },
  sbd3: { wall: 0x5d6a4c, grip: 'pistol', boost: '50', speeds: [50, 100, 150, 200, 250, 300, 350] },
  g4m1: { wall: 0x5f7560, grip: 'ring', boost: '+25', speeds: [50, 100, 150, 200, 250, 300] },
  d3a1: { wall: 0x646e50, grip: 'pistol', boost: '+25', speeds: [50, 100, 150, 200, 250, 300] },
  b5n2: { wall: 0x5d6b57, grip: 'pistol', boost: '+25', speeds: [50, 100, 150, 200, 250, 300] },
  tbf1: { wall: 0x5d6a4c, grip: 'pistol', boost: '50', speeds: [50, 100, 150, 200, 250, 300, 350] },
  spad13: { wall: 0x8a7650, grip: 'pistol', boost: '', speeds: [50, 100, 150, 200, 250] },
  fokker7: { wall: 0x7f7452, grip: 'pistol', boost: '', speeds: [40, 80, 120, 160, 200, 240] },
  hurricane1: { wall: 0x56634a, grip: 'ring', boost: '+12', speeds: [80, 160, 240, 320, 400] },
  ju87b2: { wall: 0x4a5054, grip: 'pistol', boost: '1.4', speeds: [100, 200, 300, 400, 500, 600] },
  f4u1: {
    wall: 0x5d6a4c,
    grip: 'pistol',
    boost: '54',
    speeds: [50, 100, 150, 200, 250, 300, 350, 400],
  },
  ki43: { wall: 0x6a7350, grip: 'ring', boost: '+30', speeds: [100, 200, 300, 400, 500, 600] },
  fw190a8: {
    wall: 0x44494c,
    grip: 'pistol',
    boost: '1.4',
    speeds: [100, 200, 300, 400, 500, 600, 700, 800],
  },
  me262: {
    wall: 0x44494c,
    grip: 'pistol',
    boost: '',
    speeds: [100, 200, 300, 400, 500, 600, 700, 800, 900],
  },
  a6m2: { wall: 0x5f7560, grip: 'pistol', boost: '+25', speeds: [50, 100, 150, 200, 250, 300] },
};

/** Units and titles on the instruments of a nation, and the look of its panel. */
interface Panel {
  speed: { title: string; per: number };
  height: { title: string; per: number };
  climb: string;
  turn: string;
  pressure: string;
  fuel: string;
  back: string;
  /** The flying instruments sit on a plate of their own. */
  plate: string | null;
}

const KNOTS = 1.94384;
const FEET = 3.28084;
/** Jets have a panel of their own, and those of 1918 another one. */
const PANELS: Record<Exclude<Nation, 'NL' | 'SU' | 'FR' | 'CZ'>, Panel> = {
  GB: {
    speed: { title: 'M.P.H.', per: 2.23694 },
    height: { title: 'FEET', per: FEET },
    climb: 'CLIMB',
    turn: 'TURN',
    pressure: 'BOOST',
    fuel: 'GALLS',
    back: '#26271f',
    plate: '#191a18',
  },
  DE: {
    speed: { title: 'km/h', per: 3.6 },
    height: { title: 'm', per: 1 },
    climb: 'm/s',
    turn: '',
    pressure: 'ata',
    fuel: 'l',
    back: '#2f3436',
    plate: null,
  },
  US: {
    speed: { title: 'KNOTS', per: KNOTS },
    height: { title: 'FEET', per: FEET },
    climb: 'CLIMB',
    turn: 'TURN',
    pressure: 'IN. HG',
    fuel: 'U.S. GAL',
    back: '#1f2120',
    plate: '#171818',
  },
  // The Navy of Japan counted speed in knots and height in metres.
  JP: {
    speed: { title: 'kt', per: KNOTS },
    height: { title: 'm', per: 1 },
    climb: 'm/s',
    turn: '',
    pressure: 'cm Hg',
    fuel: 'l',
    back: '#23262a',
    plate: null,
  },
};

const panelOf = (n: Nation): Panel =>
  n === 'NL' || n === 'SU' || n === 'FR' || n === 'CZ' ? PANELS.DE : PANELS[n];

export interface Dial {
  x: number;
  y: number;
  r: number;
  title: string;
  /** Angle of the needle from the top, clockwise, in turns. */
  needle(s: FlightState): number;
  /** Numbers around the scale: [turn, text]. */
  marks: readonly (readonly [number, string])[];
  second?: (s: FlightState) => number;
}

export const speedOf = (s: FlightState): number =>
  trueToIndicated(Math.hypot(s.velocity.x, s.velocity.y, s.velocity.z), s.position.y);

function ring(from: number, to: number, values: readonly number[], max: number) {
  return values.map((v) => [from + ((to - from) * v) / max, String(v)] as const);
}

/** The panel in front of the pilot: six flying instruments and those of the engine. */
function dials(s0: FlightState): Dial[] {
  const spec = AIRCRAFT[s0.type];
  const { speed, height, climb, turn } = panelOf(spec.nation);
  const { speeds } = FITTINGS[s0.type];
  const most = speeds.at(-1)! + speeds[0]!;
  const heading = (s: FlightState): number => {
    const n = rotate(vec(), s.attitude, vec(0, 0, -1));
    return Math.atan2(n.x, -n.z) / (2 * Math.PI);
  };
  return [
    {
      x: 330,
      y: 150,
      r: 84,
      title: speed.title,
      needle: (s) => 0.04 + 0.9 * Math.min(1, (speedOf(s) * speed.per) / most),
      marks: ring(0.04, 0.94, speeds, most),
    },
    {
      x: 330,
      y: 340,
      r: 84,
      title: height.title,
      needle: (s) => ((s.position.y * height.per) / 1000) % 1,
      second: (s) => ((s.position.y * height.per) / 10000) % 1,
      marks: Array.from({ length: 10 }, (_, i) => [i / 10, String(i)] as const),
    },
    {
      x: 512,
      y: 340,
      r: 84,
      title: '',
      needle: () => 0,
      marks: [],
      second: (s) => -heading(s),
    },
    {
      x: 694,
      y: 150,
      r: 84,
      title: climb,
      needle: (s) => 0.75 + Math.max(-0.42, Math.min(0.42, s.velocity.y / 48)),
      marks: [
        [0.75, '0'],
        [0.854, '1'],
        [0.958, '2'],
        [0.062, '3'],
        [0.646, '1'],
        [0.542, '2'],
        [0.438, '3'],
      ],
    },
    {
      x: 694,
      y: 340,
      r: 84,
      title: turn,
      needle: (s) => 0.5 + Math.max(-0.12, Math.min(0.12, -s.rate.y * 0.35)),
      second: (s) => Math.max(-0.1, Math.min(0.1, s.sideslip * 0.8)),
      marks: [[0.5, '|']],
    },
    ...engineDials(spec),
  ];
}

/** The small ones at both ends of the panel: engine and fuel. */
function engineDials(spec: AircraftSpec): Dial[] {
  const { engine } = spec;
  const { pressure, fuel } = panelOf(spec.nation);
  const tank: Dial = {
    x: 158,
    y: 402,
    r: 62,
    title: fuel,
    needle: (s) => 0.62 + (0.76 * s.fuel) / spec.mass.fuel,
    marks: [
      [0.62, '0'],
      [1, '½'],
      [1.38, '1'],
    ],
  };
  if (engine.kind === 'jet')
    return [
      tank,
      // Thousands of turns, for the left and the right engine; their exhaust must not get hotter than 700 °C.
      ...[110, 256].map((y, i): Dial => ({
        x: 866,
        y,
        r: 62,
        title: 'U/min',
        needle: (s) =>
          0.6 + 0.8 * Math.min(1.05, (s.health.engines[i] ?? 1) > 0 ? s.rpm / 5000 : 0),
        marks: ring(0.6, 1.4, [0, 2, 4, 6, 8], 8.7),
      })),
      {
        x: 866,
        y: 402,
        r: 62,
        title: '°C',
        needle: (s) => 0.62 + 0.76 * Math.min(1, s.heat * 0.92),
        marks: [
          [0.62, '0'],
          [1, '400'],
          [1.38, '800'],
        ],
      },
    ];
  const { boost } = FITTINGS[spec.id];
  // The gauge of the engine begins at 40 °C for its coolant, at 0 °C for its cylinders.
  const [coldest, hottest] = airCooled(spec) ? [0, 300] : [40, 140];
  return [
    {
      x: 866,
      y: 110,
      r: 62,
      title: 'R.P.M.',
      needle: (s) => 0.6 + 0.8 * Math.min(1, s.rpm / 4000),
      marks: ring(0.6, 1.4, [10, 20, 30, 40], 40),
    },
    {
      x: 866,
      y: 256,
      r: 62,
      title: pressure,
      needle: (s) => 0.62 + 0.76 * Math.min(1.1, s.power / (engine.combat.power[1]![1] * 1000)),
      marks: [
        [0.62, '0'],
        [0.81, ''],
        [1, ''],
        [1.19, ''],
        [1.38, boost],
      ],
    },
    {
      x: 866,
      y: 402,
      r: 62,
      title: airCooled(spec) ? 'CYL °C' : 'RAD °C',
      needle: (s) =>
        0.62 +
        0.76 *
          Math.max(0, Math.min(1, (engineCelsius(spec, s.heat) - coldest) / (hottest - coldest))),
      marks: [0, 0.5, 1].map(
        (k) => [0.62 + 0.76 * k, String(coldest + k * (hottest - coldest))] as const,
      ),
    },
    tank,
    {
      x: 158,
      y: 256,
      r: 62,
      title: 'OIL °C',
      needle: (s) => 0.62 + 0.76 * Math.max(0, Math.min(1, s.heat * 0.72)),
      marks: [
        [0.62, '0'],
        [1, '50'],
        [1.38, '100'],
      ],
    },
  ];
}

/** Interior of the cockpit; exists only for the aircraft the player sits in. */
export class Cockpit {
  readonly group = new THREE.Group();
  private readonly base: HTMLCanvasElement;
  private readonly live: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private readonly stick = new THREE.Group();
  private readonly throttle = new THREE.Group();
  private readonly list: Dial[];
  private readonly open: boolean;
  private due = 0;

  constructor(s: FlightState, shape: Shape, air: Air, veil: Veil) {
    const fittings = FITTINGS[s.type];
    this.open = !!shape.openCockpit;
    this.list = this.open ? instruments(s, fittings.speeds) : dials(s);
    this.base = drawBase(this.list, panelOf(AIRCRAFT[s.type].nation), this.open);
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    this.live = canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    const plain = (color: number, roughness = 0.8, side: THREE.Side = THREE.FrontSide) =>
      inAir(
        new THREE.MeshStandardMaterial({ color, roughness, side }),
        air,
        veil,
        `inside ${side}`,
      );
    const { eye } = shape;
    const add = (
      g: THREE.BufferGeometry,
      m: THREE.Material,
      x: number,
      y: number,
      z: number,
      to: THREE.Object3D = this.group,
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      to.add(mesh);
      return mesh;
    };
    const dark = plain(0x1b1c1a, 0.9);
    const black = plain(0x131312, 0.55);
    const wall = plain(fittings.wall, 0.85, THREE.BackSide);
    const metal = plain(0x7c7f7c, 0.45);
    const painted = inAir(
      new THREE.MeshStandardMaterial({ map: this.texture, roughness: 0.75 }),
      air,
      veil,
      'panel',
    );

    if (shape.openCockpit) {
      const { front } = shape.openCockpit;
      const z = front + 0.37;
      add(board(shape), painted, 0, 0, 0);
      add(loftBody(shape.fuselage, 64, 40, shape.openCockpit), wall, 0, 0, 0);
      this.stick.position.set(0, -0.34, z);
      add(new THREE.CylinderGeometry(0.013, 0.018, 0.45, 10), metal, 0, 0.225, 0, this.stick);
      if (fittings.grip === 'ring')
        add(
          new THREE.TorusGeometry(0.059, 0.011, 10, 24).scale(1.16, 0.86, 1),
          dark,
          0,
          0.472,
          0,
          this.stick,
        );
      else
        add(
          new THREE.CapsuleGeometry(0.018, 0.105, 6, 12).rotateZ(Math.PI / 2),
          dark,
          0,
          0.452,
          0,
          this.stick,
        );
      add(new THREE.BoxGeometry(0.052, 0.06, 0.17), black, -0.276, 0.13, z);
      this.throttle.position.set(-0.26, 0.13, z);
      add(new THREE.CylinderGeometry(0.007, 0.007, 0.1, 8), metal, 0, 0.053, 0, this.throttle);
      add(new THREE.SphereGeometry(0.021, 12, 8), dark, 0, 0.106, 0, this.throttle);
      this.group.add(this.stick, this.throttle);
      this.draw(s);
      return;
    }

    // The tub: walls and floor seen from the inside, the seat behind the pilot.
    add(new THREE.BoxGeometry(0.72, 0.95, 1.25), wall, 0, 0.1, 0.18);
    for (const x of [-0.352, 0.352])
      for (const z of [-0.25, 0.1, 0.45])
        add(new THREE.BoxGeometry(0.02, 0.9, 0.03), plain(fittings.wall, 0.8), x, 0.1, z);

    // Panel and the padded edge above it.
    const panel = add(
      new THREE.PlaneGeometry(0.69, 0.69 * (HEIGHT / WIDTH)),
      painted,
      0,
      0.345,
      -0.4,
    );
    panel.rotation.x = -0.08;
    const edge = new THREE.TorusGeometry(0.37, 0.026, 8, 30, Math.PI);
    add(edge.scale(1, 0.4, 1.6), dark, 0, 0.41, -0.385);
    add(new THREE.BoxGeometry(0.72, 0.02, 0.14), dark, 0, 0.532, -0.45);

    // Reflector sight on its bracket; a bomber has no use for it.
    if (AIRCRAFT[s.type].guns.length > 0) {
      add(new THREE.BoxGeometry(0.07, 0.06, 0.1), black, 0, 0.568, -0.36);
      add(new THREE.CylinderGeometry(0.03, 0.034, 0.03, 18), black, 0, 0.61, -0.36);
      const glass = add(
        new THREE.PlaneGeometry(0.085, 0.085),
        new THREE.MeshBasicMaterial({
          color: 0xb8d0c8,
          transparent: true,
          opacity: 0.09,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
        0,
        0.668,
        -0.36,
      );
      glass.rotation.x = 0.72;
      for (const x of [-0.045, 0.045])
        add(new THREE.BoxGeometry(0.004, 0.1, 0.05), black, x, 0.65, -0.36);
    }

    // Stick with a ring grip, as in the Spitfire, or a pistol grip.
    this.stick.position.set(0, -0.34, -0.12);
    add(new THREE.CylinderGeometry(0.014, 0.018, 0.5, 10), metal, 0, 0.25, 0, this.stick);
    if (fittings.grip === 'ring')
      add(new THREE.TorusGeometry(0.055, 0.015, 10, 24), black, 0, 0.545, 0, this.stick);
    else add(new THREE.CapsuleGeometry(0.02, 0.09, 6, 12), black, 0, 0.53, 0, this.stick);
    this.group.add(this.stick);

    // Throttle on the left wall.
    add(new THREE.BoxGeometry(0.035, 0.09, 0.2), black, -0.335, 0.28, -0.1);
    this.throttle.position.set(-0.312, 0.26, -0.1);
    add(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 8), metal, 0, 0.06, 0, this.throttle);
    add(new THREE.SphereGeometry(0.02, 14, 10), black, 0, 0.125, 0, this.throttle);
    this.group.add(this.throttle);
    this.group.position.set(eye.x, eye.y - 0.7, eye.z - 0.18);
  }

  update(s: FlightState, dt: number): void {
    this.stick.rotation.set(s.controls.pitch * 0.22, 0, -s.controls.roll * 0.3);
    this.throttle.rotation.x = 0.6 - s.throttle * 1.2;
    this.due -= dt;
    if (this.due > 0) return;
    this.due = 0.08;
    this.draw(s);
    this.texture.needsUpdate = true;
  }

  private draw(s: FlightState): void {
    const g = this.live;
    g.drawImage(this.base, 0, 0);
    if (!this.open) this.horizon(s);
    for (const d of this.list) {
      if (d.title === '' && d.marks.length === 0) this.compass(d, d.second!(s));
      else {
        if (d.second) needle(g, d, d.second(s), 0.52, 7);
        needle(g, d, d.needle(s), 0.84, 4.5);
        g.fillStyle = '#26262a';
        g.beginPath();
        g.arc(d.x, d.y, 8, 0, 7);
        g.fill();
      }
      glare(g, d.x, d.y, d.r);
    }
    if (!this.open) glare(g, 512, 150, 84);
  }

  private horizon(s: FlightState): void {
    const g = this.live;
    const up = rotate(vec(), s.attitude, vec(0, 1, 0));
    const right = rotate(vec(), s.attitude, vec(1, 0, 0));
    const nose = rotate(vec(), s.attitude, vec(0, 0, -1));
    const bank = Math.atan2(-right.y, up.y);
    g.save();
    g.beginPath();
    g.arc(512, 150, 76, 0, 7);
    g.clip();
    g.fillStyle = '#1b1c1e';
    g.fillRect(430, 60, 170, 180);
    g.translate(512, 150);
    g.rotate(-bank);
    const y = Math.max(-52, Math.min(52, Math.asin(Math.max(-1, Math.min(1, nose.y))) * 75));
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-90, y);
    g.lineTo(90, y);
    g.stroke();
    g.restore();
    g.strokeStyle = '#e8c27a';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(480, 150);
    g.lineTo(502, 150);
    g.lineTo(512, 158);
    g.lineTo(522, 150);
    g.lineTo(544, 150);
    g.stroke();
  }

  private compass(d: Dial, turn: number): void {
    const g = this.live;
    g.save();
    g.translate(d.x, d.y);
    g.rotate(turn * Math.PI * 2);
    g.fillStyle = INK;
    g.strokeStyle = INK;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < 36; i++) {
      g.lineWidth = i % 3 ? 1.5 : 3;
      g.beginPath();
      g.moveTo(0, -d.r + 10);
      g.lineTo(0, -d.r + (i % 3 ? 17 : 22));
      g.stroke();
      if (i % 9 === 0) {
        g.font = '700 21px Arial, sans-serif';
        g.fillText('NESW'[i / 9]!, 0, -d.r + 36);
      } else if (i % 3 === 0) {
        g.font = '600 14px Arial, sans-serif';
        g.fillText(String(i), 0, -d.r + 34);
      }
      g.rotate(Math.PI / 18);
    }
    g.restore();
    g.fillStyle = '#e8c27a';
    g.beginPath();
    g.moveTo(d.x, d.y - d.r + 8);
    g.lineTo(d.x - 6, d.y - d.r - 3);
    g.lineTo(d.x + 6, d.y - d.r - 3);
    g.fill();
  }

  dispose(): void {
    this.texture.dispose();
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    });
  }
}

export function needle(
  g: CanvasRenderingContext2D,
  d: Dial,
  turn: number,
  reach: number,
  wide: number,
): void {
  g.save();
  g.translate(d.x, d.y);
  g.rotate(turn * Math.PI * 2);
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(-wide, d.r * 0.18);
  g.lineTo(wide, d.r * 0.18);
  g.lineTo(1.2, -d.r * reach);
  g.lineTo(-1.2, -d.r * reach);
  g.fill();
  g.restore();
}

/** A window reflected in the glass of an instrument. */
export function glare(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const s = g.createLinearGradient(x - r, y - r, x + r * 0.2, y + r * 0.4);
  s.addColorStop(0, 'rgba(210,225,235,0.13)');
  s.addColorStop(0.5, 'rgba(210,225,235,0.03)');
  s.addColorStop(0.52, 'rgba(210,225,235,0)');
  g.fillStyle = s;
  g.beginPath();
  g.arc(x, y, r - 4, 0, 7);
  g.fill();
}

/** Everything on the panel that never moves. */
function drawBase(list: readonly Dial[], { back, plate }: Panel, open: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = WIDTH;
  c.height = HEIGHT;
  const g = c.getContext('2d')!;
  if (open) varnish(g, WIDTH, HEIGHT);
  else {
    g.fillStyle = back;
    g.fillRect(0, 0, WIDTH, HEIGHT);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '200,200,180'},${Math.random() * 0.05})`;
      g.fillRect(Math.random() * WIDTH, Math.random() * HEIGHT, 2 + Math.random() * 5, 1.5);
    }
  }
  if (plate && !open) {
    g.fillStyle = plate;
    g.fillRect(232, 52, 560, 390);
    g.strokeStyle = '#0c0c0b';
    g.lineWidth = 3;
    g.strokeRect(232, 52, 560, 390);
  }
  const face = (x: number, y: number, r: number): void => {
    g.fillStyle = '#3b3c3a';
    g.beginPath();
    g.arc(x, y, r + 5, 0, 7);
    g.fill();
    g.fillStyle = '#0e0e0f';
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      g.fillStyle = '#55564f';
      g.beginPath();
      g.arc(x + Math.cos(a) * (r + 11), y + Math.sin(a) * (r + 11), 4, 0, 7);
      g.fill();
    }
  };
  if (!open) face(512, 150, 84);
  for (const d of list) {
    face(d.x, d.y, d.r);
    g.fillStyle = INK;
    g.strokeStyle = INK;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `600 ${d.r > 70 ? 13 : 11}px Arial, sans-serif`;
    g.fillText(d.title, d.x, d.y + d.r * 0.42);
    for (const [turn, text] of d.marks) {
      const a = turn * Math.PI * 2 - Math.PI / 2;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(d.x + Math.cos(a) * (d.r - 5), d.y + Math.sin(a) * (d.r - 5));
      g.lineTo(d.x + Math.cos(a) * (d.r - 16), d.y + Math.sin(a) * (d.r - 16));
      g.stroke();
      g.font = `600 ${d.r > 70 ? 18 : 14}px Arial, sans-serif`;
      g.fillText(text, d.x + Math.cos(a) * (d.r - 29), d.y + Math.sin(a) * (d.r - 29));
    }
  }
  return c;
}
