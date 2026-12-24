import type { AircraftId } from '@df3d/aircraft';
import { AIRCRAFT } from '@df3d/aircraft';
import { quat, rotate, vec } from '@df3d/shared';
import { createTrainingGround } from '@df3d/world';
import { Hud } from '../hud/hud.ts';
import { Keys } from '../input/keys.ts';
import { Mouse } from '../input/mouse.ts';
import { Pad } from '../input/pad.ts';
import { PilotInput } from '../input/pilot.ts';
import { placeCamera, type CameraPose, type View } from '../scene/camera.ts';
import { Stage } from '../scene/stage.ts';
import { AimFrame } from './aim-frame.ts';
import { LocalSession, type PlaneView, type Session } from './session.ts';
import type { Settings } from './settings.ts';

export type Phase = 'menu' | 'flying' | 'paused' | 'lost';

/** The running game: one battle, its input and its picture. React only starts and stops it. */
export class Game {
  settings: Settings;
  phase: Phase = 'menu';
  session: Session | null = null;
  view: View = 'outside';
  onPhase: (phase: Phase) => void = () => undefined;
  private readonly stage: Stage;
  private readonly hud: Hud;
  private readonly keys = new Keys(window);
  private readonly mouse: Mouse;
  private readonly input: PilotInput;
  private readonly aim = new AimFrame();
  private readonly pose: CameraPose = { position: vec(), attitude: quat(), fov: 58 };
  private readonly host: HTMLElement;
  private instruments = true;
  private held = false;
  private last = 0;
  private type: AircraftId = 'spitfire1a';

  constructor(
    host: HTMLElement,
    picture: HTMLCanvasElement,
    overlay: HTMLCanvasElement,
    s: Settings,
  ) {
    this.host = host;
    this.settings = s;
    this.stage = new Stage(picture);
    this.hud = new Hud(overlay);
    this.mouse = new Mouse(host, () => {
      if (this.phase === 'flying') this.setPhase('paused');
    });
    this.input = new PilotInput(this.keys, this.mouse, new Pad());
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.freeFlight(this.type);
    this.setPhase('menu');
    requestAnimationFrame((now) => this.frame(now));
  }

  freeFlight(type: AircraftId): void {
    this.type = type;
    const ground = createTrainingGround(11);
    this.session = new LocalSession({
      seed: 1,
      ground,
      entries: [
        {
          side: AIRCRAFT[type].side,
          type,
          pilot: 'player',
          position: vec(0, 1400, 0),
          heading: 0.4,
          speed: 118,
        },
      ],
    });
    this.stage.setGround(ground);
    this.input.reset();
    this.aim.reset(this.player()!.plane.flight.attitude);
    this.setPhase('flying');
  }

  /** Takes the mouse; must be called from a click. */
  grab(): void {
    this.mouse.lock();
  }

  resume(): void {
    if (this.phase === 'paused') this.setPhase('flying');
    this.grab();
  }

  leave(): void {
    this.setPhase('menu');
  }

  player(): PlaneView | undefined {
    return this.session?.views().find((v) => v.plane.id === this.session!.playerId);
  }

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.keys.enabled = phase === 'flying' || phase === 'lost';
    if (phase !== 'flying') this.mouse.unlock();
    this.onPhase(phase);
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.host;
    const ratio = Math.min(window.devicePixelRatio, 1.5);
    this.stage.resize(w, h, ratio);
    this.hud.resize(w, h, window.devicePixelRatio);
  }

  /** Stops the clock, so that a test can move the game with `run` and look with `paint`. */
  hold(): void {
    this.held = true;
  }

  /** Lets game time pass without drawing. */
  run(seconds: number): void {
    for (let left = seconds; left > 1e-6; left -= 1 / 60) this.advance(Math.min(left, 1 / 60));
  }

  private frame(now: number): void {
    if (this.held) return;
    requestAnimationFrame((next) => this.frame(next));
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    if (dt <= 0) return;
    this.advance(dt);
    this.paint(dt);
  }

  private advance(dt: number): void {
    const { session, input } = this;
    const own = this.player();
    if (!session || !own) return;
    for (const b of input.update(dt, this.aim, this.settings)) this.button(b);
    if (this.phase === 'flying' || this.phase === 'lost') session.advance(dt, input.command);
    if (this.phase === 'menu') {
      input.command.aim = null;
      input.command.roll = 0.12;
      session.advance(dt, input.command);
    }
    for (const e of session.drainEvents())
      if (e.kind === 'crash' && e.plane === session.playerId && this.phase === 'flying')
        this.setPhase('lost');
    if (input.scheme === 'mouse' && this.phase !== 'menu') this.aim.level(dt);
    else this.aim.follow(own.attitude, dt, 3.6);
  }

  paint(dt = 1 / 60): void {
    const { session, input } = this;
    const own = this.player();
    if (!session || !own) return;
    const s = own.plane.flight;
    const view = this.phase === 'flying' ? this.view : 'outside';
    placeCamera(
      this.pose,
      {
        view,
        type: own.plane.type,
        position: own.position,
        attitude: own.attitude,
        aim: this.aim.attitude,
        look: this.phase === 'menu' ? { x: 2.5, y: -0.1 } : input.look,
        zoom: input.zoom,
        buffet: s.stall,
        time: session.time,
      },
      session.ground,
      dt,
    );
    this.stage.render(session.views(), this.pose, view, session.playerId, dt);
    if (this.phase === 'menu') this.hud.clear();
    else
      this.hud.draw({
        flight: s,
        position: own.position,
        attitude: own.attitude,
        aim: input.command.aim ? rotate(vec(), this.aim.attitude, vec(0, 0, -1)) : null,
        camera: this.stage.camera,
        instruments: this.instruments,
        clearance: own.position.y - session.ground.height(own.position.x, own.position.z),
      });
  }

  private button(b: string): void {
    if (b === 'pause' && this.phase === 'flying') this.setPhase('paused');
    if (b === 'view') this.view = this.view === 'outside' ? 'cockpit' : 'outside';
    if (b === 'flaps') this.input.command.flaps = !this.input.command.flaps;
    if (b === 'hud') this.instruments = !this.instruments;
    if (b === 'restart') {
      this.freeFlight(this.type);
      this.grab();
    }
  }
}
