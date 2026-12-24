import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { quat, rotate, sub, unrotate, vec } from '@df3d/shared';
import type { WorldSetup } from '@df3d/sim';
import type { Land } from '@df3d/world';
import { Hud } from '../hud/hud.ts';
import { chooseTarget, marks, type Mark } from '../hud/targets.ts';
import { Keys } from '../input/keys.ts';
import { Mouse } from '../input/mouse.ts';
import { Pad } from '../input/pad.ts';
import { PilotInput, type PilotButton } from '../input/pilot.ts';
import { placeCamera, type CameraPose, type View } from '../scene/camera.ts';
import { Stage } from '../scene/stage.ts';
import { QUALITIES } from '../scene/graphics.ts';
import { AimFrame } from './aim-frame.ts';
import { loadDover, scenery, sightIn, type Conditions } from './battlefield.ts';
import { BattleLog } from './log.ts';
import { battleEntries, DEFAULT_BATTLE, type QuickBattle } from './quick-battle.ts';
import { LocalSession, type PlaneView, type Session } from './session.ts';
import type { Settings } from './settings.ts';

export type Phase = 'loading' | 'failed' | 'menu' | 'flying' | 'paused' | 'over';

/** How a flight ended, for the panel after it. */
export interface Outcome {
  kind: 'won' | 'lost' | 'crashed';
  victories: number;
  friendsLost: number;
  shots: number;
  hits: number;
  seconds: number;
}

type Flight = { kind: 'free'; aircraft: AircraftId } | { kind: 'battle'; battle: QuickBattle };

/** Over the harbour of Dover, where most quick battles are fought. */
const DOVER_ROADS = { x: -7500, z: -7500 };
const FINE: Conditions = { weather: 'scattered', time: 'morning' };

/** Time to look at the end before the panel comes up (s). */
const EPILOGUE = 5;

/** The running game: one battle, its input and its picture. React only starts and stops it. */
export class Game {
  settings: Settings;
  phase: Phase = 'loading';
  outcome: Outcome | null = null;
  session: Session | null = null;
  view: View = 'outside';
  onPhase: (phase: Phase) => void = () => undefined;
  private readonly stage: Stage;
  private readonly hud: Hud;
  private readonly keys = new Keys(window);
  private readonly mouse: Mouse;
  private readonly input: PilotInput;
  private readonly aim = new AimFrame();
  private readonly log = new BattleLog();
  private readonly pose: CameraPose = { position: vec(), attitude: quat(), fov: 58 };
  private readonly host: HTMLElement;
  /** Photographs the own aircraft from this distance (m) without any display. */
  studio: number | null = null;
  private instruments = true;
  private held = false;
  private last = 0;
  private flight: Flight = { kind: 'free', aircraft: 'spitfire1a' };
  private target = 0;
  private ending = 0;
  private flights = 0;
  private land: Land | null = null;

  constructor(
    host: HTMLElement,
    picture: HTMLCanvasElement,
    overlay: HTMLCanvasElement,
    s: Settings,
  ) {
    this.host = host;
    this.settings = s;
    this.stage = new Stage(picture, QUALITIES[s.quality]);
    this.hud = new Hud(overlay);
    this.mouse = new Mouse(host, () => {
      if (this.phase === 'flying') this.setPhase('paused');
    });
    this.input = new PilotInput(this.keys, this.mouse, new Pad());
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    void this.load();
  }

  /** Gets the map; can be tried again after a failure. */
  async load(): Promise<void> {
    this.setPhase('loading');
    try {
      this.land = await loadDover();
    } catch (e) {
      console.error(e);
      this.setPhase('failed');
      return;
    }
    this.freeFlight('spitfire1a');
    this.setPhase('menu');
    requestAnimationFrame((now) => this.frame(now));
  }

  /** Takes over changed settings; a new level of quality rebuilds the picture. */
  configure(s: Settings): void {
    const redraw = s.quality !== this.settings.quality;
    this.settings = s;
    if (redraw) this.stage.setQuality(QUALITIES[s.quality]);
  }

  freeFlight(aircraft: AircraftId): void {
    this.flight = { kind: 'free', aircraft };
    this.start();
  }

  quickBattle(battle: Partial<QuickBattle> = {}): void {
    this.flight = { kind: 'battle', battle: { ...DEFAULT_BATTLE, ...battle } };
    this.start();
  }

  /** Flies the same thing again with other chances. */
  again(): void {
    this.start();
  }

  private start(): void {
    const ground = this.land!;
    const seed = 1 + ++this.flights * 97 + (this.held ? 0 : Math.floor(Math.random() * 1e6));
    const f = this.flight;
    const sky = scenery(ground, f.kind === 'battle' ? f.battle : FINE);
    const setup: WorldSetup = {
      seed,
      ground,
      sight: sightIn(sky),
      entries:
        f.kind === 'battle'
          ? battleEntries(f.battle, ground, seed, DOVER_ROADS)
          : [
              {
                side: AIRCRAFT[f.aircraft].side,
                type: f.aircraft,
                pilot: 'player',
                // Out at sea, flying towards the cliffs.
                position: vec(-4200, 900, -5200),
                heading: -0.75,
                speed: 118,
              },
            ],
    };
    this.session = new LocalSession(setup);
    this.stage.setScenery(sky);
    this.input.reset();
    this.log.clear();
    this.target = 0;
    this.ending = 0;
    this.outcome = null;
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
    this.keys.enabled = phase === 'flying' || phase === 'over';
    if (phase !== 'flying') this.mouse.unlock();
    this.onPhase(phase);
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.host;
    this.stage.resize(w, h);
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
    if (this.phase === 'paused') return;
    if (this.phase === 'menu') {
      input.command.aim = null;
      input.command.roll = 0.12;
      input.command.firePrimary = input.command.fireSecondary = false;
    }
    session.advance(dt, input.command);
    const events = session.drainEvents();
    this.stage.handle(events, session);
    this.stage.advance(session, dt);
    this.log.handle(events, session);
    this.log.update(dt);
    if (this.phase === 'flying') this.judge(dt, own);
    if (input.scheme === 'mouse' && this.phase !== 'menu') this.aim.level(dt);
    else this.aim.follow(own.attitude, dt, 3.6);
  }

  /** Ends the flight some time after it has been decided. */
  private judge(dt: number, own: PlaneView): void {
    const { session, flight } = this;
    const planes = session!.views().map((v) => v.plane);
    const p = own.plane;
    const enemies = planes.filter((o) => o.side !== p.side);
    const won = flight.kind === 'battle' && enemies.every((o) => o.status !== 'flying');
    if (p.status === 'flying' && !won) return;
    this.ending += dt;
    if (this.ending < (p.status === 'gone' ? 2.5 : EPILOGUE)) return;
    this.outcome = {
      kind: won ? 'won' : flight.kind === 'battle' ? 'lost' : 'crashed',
      victories: p.victories,
      friendsLost: planes.filter((o) => o !== p && o.side === p.side && o.status !== 'flying')
        .length,
      shots: p.shots,
      hits: p.hits,
      seconds: session!.time,
    };
    this.setPhase('over');
  }

  paint(dt = 1 / 60): void {
    const { session, input } = this;
    const own = this.player();
    if (!session || !own) return;
    const s = own.plane.flight;
    const alive = this.phase === 'flying' && own.plane.status === 'flying';
    const view = alive ? this.view : 'outside';
    const list = marks(session, own.plane, own.position);
    const target = chooseTarget(list, this.stage.camera, this.target);
    this.target = target?.plane.id ?? 0;
    placeCamera(
      this.pose,
      {
        view,
        type: own.plane.type,
        position: own.position,
        attitude: own.attitude,
        aim: this.aim.attitude,
        look:
          this.phase === 'menu'
            ? { x: 2.5, y: -0.1 }
            : input.tracking && target
              ? this.lookAt(own, target, view)
              : input.look,
        studio: this.studio,
        zoom: input.zoom,
        buffet: s.stall,
        time: session.time,
      },
      session.ground,
      dt,
    );
    this.stage.render(session, this.pose, view, dt);
    if (this.phase === 'menu' || this.studio !== null) {
      this.hud.clear();
      return;
    }
    this.hud.draw({
      flight: s,
      plane: own.plane,
      position: own.position,
      attitude: own.attitude,
      aim: input.command.aim && alive ? rotate(vec(), this.aim.attitude, vec(0, 0, -1)) : null,
      camera: this.stage.camera,
      instruments: this.instruments && this.phase !== 'over',
      clearance: own.position.y - session.ground.height(own.position.x, own.position.z),
      marks: list,
      target,
      inside: view === 'cockpit',
      showMarks: this.settings.showMarks,
      showLead: this.settings.showLead,
      messages: this.log.messages,
      scored: this.log.scored,
      struck: this.log.struck,
    });
  }

  /** Turns the view from its frame of reference towards the target. */
  private lookAt(own: PlaneView, target: Mark, view: View): { x: number; y: number } {
    const to = sub(vec(), target.at, own.position);
    const d = unrotate(vec(), view === 'cockpit' ? own.attitude : this.aim.attitude, to);
    return {
      x: Math.atan2(d.x, -d.z),
      y: Math.atan2(d.y, Math.hypot(d.x, d.z)) - (view === 'cockpit' ? 0 : 0.12),
    };
  }

  private button(b: PilotButton): void {
    if (b === 'pause' && this.phase === 'flying') this.setPhase('paused');
    if (b === 'view') this.view = this.view === 'outside' ? 'cockpit' : 'outside';
    if (b === 'flaps') this.input.command.flaps = !this.input.command.flaps;
    if (b === 'hud') this.instruments = !this.instruments;
    if (b === 'restart') {
      this.again();
      this.grab();
    }
  }
}
