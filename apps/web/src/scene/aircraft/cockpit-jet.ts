import type { AircraftId } from '@df3d/aircraft';
import type { FlightState } from '@df3d/sim';
import * as THREE from 'three';
import type { Air } from '../air/air.ts';
import { inAir, type Veil } from '../air/in-air.ts';
import { FITTINGS } from './cockpit.ts';
import { boardOf, PANEL, type Board } from './panel-jet.ts';
import type { Shape } from './plans.ts';

/** How the seats differ, all measured from the eye of the pilot. */
interface Seat {
  /** The stick stands on the right console and hardly moves. */
  sideStick: boolean;
  /** Width of the panel, and heights of its lower and upper edge. */
  wide: number;
  low: number;
  high: number;
  /** Glass of the head-up display: width, height. */
  glass?: readonly [number, number];
}

const SEATS: Partial<Record<AircraftId, Seat>> = {
  f16a: { sideStick: true, wide: 0.62, low: -0.545, high: -0.205, glass: [0.23, 0.25] },
  mig29: { sideStick: false, wide: 0.66, low: -0.56, high: -0.2, glass: [0.2, 0.22] },
  su27: { sideStick: false, wide: 0.68, low: -0.575, high: -0.205, glass: [0.21, 0.23] },
  f35a: { sideStick: true, wide: 0.68, low: -0.57, high: -0.2 },
  f15c: { sideStick: false, wide: 0.7, low: -0.565, high: -0.2, glass: [0.22, 0.24] },
  mig21bis: { sideStick: false, wide: 0.58, low: -0.55, high: -0.19, glass: [0.12, 0.13] },
  jas39c: { sideStick: false, wide: 0.66, low: -0.56, high: -0.2, glass: [0.24, 0.24] },
  su57: { sideStick: false, wide: 0.72, low: -0.575, high: -0.205, glass: [0.24, 0.24] },
};

/** Distance from the eye to the panel. */
const AWAY = 0.6;

/** Interior of a jet; exists only for the aircraft the player sits in. */
export class JetCockpit {
  readonly group = new THREE.Group();
  private readonly board: Board;
  private readonly base = document.createElement('canvas');
  private readonly live: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private readonly stick = new THREE.Group();
  private readonly throttle = new THREE.Group();
  private readonly seat: Seat;
  private left: readonly number[];
  private due = 0;

  constructor(
    s: FlightState,
    shape: Shape,
    air: Air,
    veil: Veil,
    /** Missiles that are still on board, by kind. */
    left: readonly number[],
  ) {
    this.left = left;
    const seat = (this.seat = SEATS[s.type]!);
    this.board = boardOf(s.type);
    this.base.width = PANEL.width;
    this.base.height = PANEL.height;
    this.board.base(this.base.getContext('2d')!);
    const canvas = document.createElement('canvas');
    canvas.width = PANEL.width;
    canvas.height = PANEL.height;
    this.live = canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    const plain = (color: number, roughness = 0.85, side: THREE.Side = THREE.FrontSide) =>
      inAir(
        new THREE.MeshStandardMaterial({ color, roughness, side }),
        air,
        veil,
        `inside ${side}`,
      );
    const add = (
      g: THREE.BufferGeometry,
      m: THREE.Material,
      to: THREE.Object3D = this.group,
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(g, m);
      mesh.receiveShadow = true;
      to.add(mesh);
      return mesh;
    };
    const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
      new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const { wall: colour } = FITTINGS[s.type];
    const dark = plain(0x1a1c1c, 0.95);
    const black = plain(0x101111, 0.6);
    const metal = plain(0x8a8e8c, 0.45);
    const grey = plain(0x2b2f30, 0.8);
    const wall = plain(colour, 0.85);

    // Tub, seen from the inside; its walls carry a ledge under the hood.
    add(box(0.7, 0.95, 1.3, 0, -0.73, 0), plain(colour, 0.85, THREE.BackSide));
    for (const x of [-1, 1]) {
      add(box(0.05, 0.03, 1.24, x * 0.345, -0.262, 0.04), dark);
      // Consoles with rows of knobs and switches.
      add(box(0.17, 0.3, 0.85, x * 0.265, -0.63, 0.02), wall);
      add(box(0.15, 0.012, 0.8, x * 0.262, -0.476, 0.03), grey);
      for (let i = 0; i < 18; i++) {
        const z = -0.12 + Math.floor(i / 3) * 0.085;
        const at = x * 0.262 + ((i % 3) - 1) * 0.045;
        if (Math.abs(z + 0.12) < 0.05 && (seat.sideStick || x < 0)) continue;
        const knob =
          i % 4 === 0
            ? new THREE.CylinderGeometry(0.011, 0.013, 0.018, 12).translate(at, -0.462, z)
            : box(0.007, 0.022, 0.007, at, -0.46, z);
        add(knob, i % 4 === 0 ? black : metal);
      }
    }

    // Panel, its padded hood, and the pedestal between the knees.
    const high = seat.high - seat.low;
    const middle = (seat.high + seat.low) / 2;
    const board = add(
      new THREE.PlaneGeometry(seat.wide, high),
      inAir(
        // A screen shines by itself; painted dials need the light of the day.
        new THREE.MeshStandardMaterial({
          map: this.texture,
          roughness: 0.7,
          emissive: 0xffffff,
          emissiveMap: this.texture,
          emissiveIntensity: seat.glass ? 0.1 : 0.5,
        }),
        air,
        veil,
        'panel',
      ),
    );
    board.position.set(0, middle, -AWAY);
    board.rotation.x = -0.12;
    add(box(0.7, 0.4, 0.03, 0, middle - 0.02, -AWAY - 0.045), dark);
    const hood = new THREE.CylinderGeometry(0.35, 0.35, 0.24, 32, 1, false, -Math.PI / 2, Math.PI)
      .rotateX(-Math.PI / 2)
      .scale(1, 0.12, 1)
      .translate(0, seat.high + 0.008, -AWAY - 0.09);
    add(hood, dark);
    add(box(0.17, 0.3, 0.2, 0, seat.low - 0.12, -AWAY + 0.07), wall);
    add(
      new THREE.TorusGeometry(0.035, 0.009, 8, 20).translate(0, -0.72, -0.16),
      plain(0xc7a128, 0.6),
    );

    if (seat.glass) this.headUp(seat.glass, seat.high + 0.042, black, add, box);
    this.controls(seat, black, metal, add);
    this.group.position.set(shape.eye.x, shape.eye.y, shape.eye.z);
    this.draw(s);
  }

  /** Projector on the hood, and the glass on two thin posts. The symbols on it come from elsewhere. */
  private headUp(
    [wide, high]: readonly [number, number],
    foot: number,
    black: THREE.Material,
    add: (g: THREE.BufferGeometry, m: THREE.Material) => THREE.Mesh,
    box: (w: number, h: number, d: number, x: number, y: number, z: number) => THREE.BufferGeometry,
  ): void {
    const z = -AWAY - 0.06;
    add(box(wide * 0.92, 0.045, 0.2, 0, foot + 0.002, z), black);
    add(
      new THREE.CylinderGeometry(wide * 0.3, wide * 0.3, 0.012, 28).translate(0, foot + 0.03, z),
      black,
    );
    for (const x of [-1, 1])
      add(
        new THREE.BoxGeometry(0.005, high, 0.022)
          .rotateX(-0.32)
          .translate(x * (wide / 2 + 0.003), foot + high / 2 + 0.02, z - 0.02),
        black,
      );
    const glass = add(
      new THREE.PlaneGeometry(wide, high),
      new THREE.MeshBasicMaterial({
        color: 0xa9d2bd,
        transparent: true,
        opacity: 0.06,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    glass.rotation.x = -0.32;
    glass.position.set(0, foot + high / 2 + 0.02, z - 0.02);
  }

  private controls(
    seat: Seat,
    black: THREE.Material,
    metal: THREE.Material,
    add: (g: THREE.BufferGeometry, m: THREE.Material, to?: THREE.Object3D) => THREE.Mesh,
  ): void {
    const grip = (to: THREE.Object3D, y: number): void => {
      add(
        new THREE.CapsuleGeometry(0.019, 0.085, 6, 14).rotateX(-0.18).translate(0, y, 0),
        black,
        to,
      );
      add(
        new THREE.SphereGeometry(0.026, 14, 10).scale(1, 0.75, 1.1).translate(0, y + 0.055, 0.006),
        black,
        to,
      );
      add(
        new THREE.CylinderGeometry(0.006, 0.006, 0.012, 10).translate(0.008, y + 0.078, 0.01),
        metal,
        to,
      );
      add(new THREE.BoxGeometry(0.008, 0.024, 0.012).translate(0, y + 0.02, -0.03), metal, to);
    };
    if (seat.sideStick) {
      this.stick.position.set(0.262, -0.47, -0.22);
      add(
        new THREE.CylinderGeometry(0.026, 0.036, 0.03, 18).translate(0, 0.012, 0),
        black,
        this.stick,
      );
      grip(this.stick, 0.085);
    } else {
      this.stick.position.set(0, -1.02, -0.27);
      add(new THREE.CylinderGeometry(0.015, 0.02, 0.4, 12).translate(0, 0.2, 0), metal, this.stick);
      add(
        new THREE.CylinderGeometry(0.028, 0.045, 0.07, 16).translate(0, 0.03, 0),
        black,
        this.stick,
      );
      grip(this.stick, 0.45);
    }
    this.throttle.position.set(-0.262, -0.49, -0.12);
    add(new THREE.BoxGeometry(0.05, 0.02, 0.22).translate(-0.262, -0.468, -0.12), black);
    add(new THREE.BoxGeometry(0.014, 0.11, 0.022).translate(0, 0.055, 0), metal, this.throttle);
    add(
      new THREE.CapsuleGeometry(0.021, 0.06, 6, 14).rotateZ(Math.PI / 2).translate(0.012, 0.12, 0),
      black,
      this.throttle,
    );
    this.group.add(this.stick, this.throttle);
  }

  /** Missiles that are still on board, by kind. */
  arm(left: readonly number[]): void {
    if (left.some((n, i) => n !== this.left[i])) this.due = 0;
    this.left = [...left];
  }

  update(s: FlightState, dt: number): void {
    // A side stick feels the hand and gives way by a few degrees only.
    const way = this.seat.sideStick ? 0.35 : 1;
    this.stick.rotation.set(s.controls.pitch * 0.22 * way, 0, -s.controls.roll * 0.3 * way);
    this.throttle.rotation.x = 0.45 - s.throttle * 0.75 - s.inflow * 0.25;
    this.due -= dt;
    if (this.due > 0) return;
    this.due = 0.08;
    this.draw(s);
    this.texture.needsUpdate = true;
  }

  private draw(s: FlightState): void {
    this.live.drawImage(this.base, 0, 0);
    this.board.live(this.live, s, this.left);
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
