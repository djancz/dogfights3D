import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import { theatre } from '@df3d/campaign';
import { fromHeading, quat, rotate, sub, unrotate, vec } from '@df3d/shared';
import { homeField, impactPoint, type WorldSetup } from '@df3d/sim';
import type { Land } from '@df3d/world';
import { Sound, type Ear } from '../audio/sound.ts';
import { Hud } from '../hud/hud.ts';
import { chooseTarget, groundMarks, marks, type Mark } from '../hud/targets.ts';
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
import { BENCH_SCENES, cardName, rate, type BenchReport } from './bench.ts';
import { battleEntries, DEFAULT_BATTLE, type QuickBattle } from './quick-battle.ts';
import { Resolution } from './resolution.ts';
import { LocalSession, type PlaneView, type Session } from './session.ts';
import type { Settings } from './settings.ts';

export type Phase = 'loading' | 'failed' | 'menu' | 'flying' | 'paused' | 'over' | 'bench';

/** How a flight ended, for the panel after it. */
export interface Outcome {
  kind: 'won' | 'lost' | 'crashed';
  victories: number;
  destroyed: number;
  friendsLost: number;
  shots: number;
  hits: number;
  seconds: number;
}

type Flight =
  | { kind: 'free'; aircraft: AircraftId; parked: boolean; bombs: boolean }
  | { kind: 'battle'; battle: QuickBattle };

/** Over the harbour of Dover, where most quick battles are fought. */
const DOVER_ROADS = { x: -7500, z: -7500 };
const FINE: Conditions = { weather: 'scattered', time: 'morning' };

/** The first airfield of the side an aircraft belongs to. */
const homeOf = (land: Land, id: AircraftId): string =>
  land.fields.find((f) => f.side === AIRCRAFT[id].side)!.name;

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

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
  private readonly sound = new Sound();
  private readonly pose: CameraPose = { position: vec(), attitude: quat(), fov: 58 };
  private readonly host: HTMLElement;
  /** Photographs the own aircraft from this distance (m) without any display. */
  studio: number | null = null;
  private instruments = true;
  private held = false;
  /** Results of the measurement, and what is being measured now. */
  report: BenchReport | null = null;
  progress = '';
  private readonly resolution = new Resolution();
  private times: number[] | null = null;
  private last = 0;
  private flight: Flight = {
    kind: 'free',
    aircraft: 'spitfire1a',
    parked: false,
    bombs: false,
  };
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
    if (new URLSearchParams(location.search).has('bench')) void this.bench();
  }

  /** Takes over changed settings; a new level of quality rebuilds the picture. */
  configure(s: Settings): void {
    const redraw = s.quality !== this.settings.quality;
    this.settings = s;
    if (!redraw) return;
    this.resolution.reset();
    this.stage.setScale(1);
    this.stage.setQuality(QUALITIES[s.quality]);
  }

  freeFlight(aircraft: AircraftId, parked = false, bombs = false): void {
    this.flight = { kind: 'free', aircraft, parked, bombs };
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
      things: theatre(ground, { convoy: true, guns: f.kind === 'free' || f.battle.guns }),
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
                bombs: f.bombs,
                ...(f.parked ? { parked: { field: homeOf(ground, f.aircraft), slot: 0 } } : {}),
              },
            ],
    };
    this.session = new LocalSession(setup);
    this.stage.setScenery(sky);
    const { grounded, flight } = this.player()!.plane;
    this.input.reset(grounded);
    this.log.clear();
    this.target = 0;
    this.ending = 0;
    this.outcome = null;
    // On the ground the nose points at the sky, but the pilot looks along the strip.
    const nose = rotate(vec(), flight.attitude, vec(0, 0, -1));
    this.aim.reset(grounded ? fromHeading(quat(), Math.atan2(nose.x, -nose.z)) : flight.attitude);
    this.setPhase('flying');
  }

  /** Flies the same three scenes at every level of quality and counts frames. */
  async bench(settle = 1500, measure = 3500): Promise<void> {
    const chosen = this.settings.quality;
    const rows: BenchReport['rows'] = [];
    this.report = null;
    this.stage.setScale(1);
    for (const quality of ['low', 'medium', 'high', 'ultra'] as const) {
      this.stage.setQuality(QUALITIES[quality]);
      const all: number[] = [];
      for (const s of BENCH_SCENES) {
        this.progress = `${quality} · ${s.name}`;
        this.flight = {
          kind: 'battle',
          battle: { ...DEFAULT_BATTLE, friends: 3, fighters: 4, weather: s.weather, time: s.time },
        };
        this.start();
        const f = this.player()!.plane.flight;
        const [x, y, z] = s.position;
        Object.assign(f.position, { x, y, z });
        fromHeading(f.attitude, s.heading);
        rotate(f.velocity, f.attitude, vec(0, 0, -115));
        this.aim.reset(f.attitude);
        this.setPhase('bench');
        // Shaders are built and textures sent in the first moments.
        await wait(settle);
        this.times = [];
        await wait(measure);
        all.push(...this.times);
        this.times = null;
      }
      rows.push({ quality, ...rate(all) });
    }
    const { width, height } = this.stage.renderer.domElement;
    this.report = {
      rows,
      card: cardName(this.stage.renderer.getContext()),
      pixels: `${width} × ${height}`,
    };
    this.stage.setQuality(QUALITIES[chosen]);
    this.onPhase('bench');
  }

  /** Takes the mouse; must be called from a click. */
  grab(): void {
    this.sound.start();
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
    this.times?.push(dt);
    if (this.phase !== 'bench' && this.resolution.frame(dt))
      this.stage.setScale(this.resolution.scale);
    this.advance(dt);
    this.paint(dt);
  }

  private advance(dt: number): void {
    const { session, input } = this;
    const own = this.player();
    if (!session || !own) return;
    for (const b of input.update(dt, this.aim, this.settings)) this.button(b);
    if (this.phase === 'paused') {
      this.sound.rest();
      return;
    }
    if (this.phase === 'menu') {
      // A wide circle at a steady height behind the menu.
      const turn = -0.75 + session.time * 0.055;
      const climb = Math.max(-0.12, Math.min(0.12, (900 - own.position.y) * 0.0006));
      input.command.aim = rotate(vec(), fromHeading(quat(), turn, climb), vec(0, 0, -1));
      input.command.throttle = 0.8;
      input.command.firePrimary = input.command.fireSecondary = false;
    }
    session.advance(dt, input.command);
    const events = session.drainEvents();
    this.stage.handle(events, session);
    this.stage.advance(session, dt);
    this.log.handle(events, session);
    this.sound.volume = this.settings.volume;
    if (this.phase === 'menu' || this.phase === 'bench') this.sound.rest();
    else {
      const ear = this.ear();
      this.sound.handle(events, session, ear);
      this.sound.update(session, ear);
    }
    this.log.update(dt);
    if (this.phase === 'flying') this.judge(dt, own);
    if (input.scheme === 'mouse' && this.phase !== 'menu') this.aim.level(dt);
    else this.aim.follow(own.attitude, dt, 3.6);
  }

  /** The player hears from where he sees. */
  private ear(): Ear {
    return {
      position: this.pose.position,
      attitude: this.pose.attitude,
      inside: this.view === 'cockpit' && this.phase === 'flying',
    };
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
      destroyed: p.destroyed,
      friendsLost: planes.filter((o) => o !== p && o.side === p.side && o.lost).length,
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
    if (this.phase === 'menu' || this.phase === 'bench' || this.studio !== null) {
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
      ground: groundMarks(session, own.plane, own.position),
      impact: own.plane.bombs > 0 ? (impactPoint(own.plane, session.ground)?.at ?? null) : null,
      home: own.plane.grounded && homeField(own.plane, session.ground) !== null,
      edge:
        Math.abs(own.position.x) > session.ground.halfWidth * 0.94 ||
        Math.abs(own.position.z) > session.ground.halfDepth * 0.94,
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
    if (b === 'gear') this.input.command.gear = !this.input.command.gear;
    if (b === 'flaps') this.input.command.flaps = !this.input.command.flaps;
    if (b === 'hud') this.instruments = !this.instruments;
    if (b === 'mute') this.sound.muted = !this.sound.muted;
    if (b === 'restart') {
      this.again();
      this.grab();
    }
  }
}
