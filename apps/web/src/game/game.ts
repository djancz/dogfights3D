import { AIRCRAFT, type AircraftId } from '@df3d/aircraft';
import type { Level, Wingman } from '@df3d/campaign';
import { distance, fromHeading, quat, rotate, sub, unrotate, vec } from '@df3d/shared';
import { CALLS } from '@df3d/net';
import { mapOfMatch, type MatchSetup } from '@df3d/match';
import { foresee, homeField, impactPoint, warningFor, type Plane, type Special } from '@df3d/sim';
import { deckView } from './deck-view.ts';
import type { Land, MapId } from '@df3d/world';
import { Sound, type Ear } from '../audio/sound.ts';
import { CALL_TEXTS } from '../hud/calls.ts';
import { Hud } from '../hud/hud.ts';
import { TouchPanel } from '../hud/touch-panel.ts';
import { chooseTarget, groundMarks, marks, type Mark } from '../hud/targets.ts';
import { t } from '../i18n.ts';
import { Keys } from '../input/keys.ts';
import { Mouse } from '../input/mouse.ts';
import { Pad } from '../input/pad.ts';
import { PilotInput, type PilotButton } from '../input/pilot.ts';
import { Touch } from '../input/touch.ts';
import { placeCamera, type CameraPose, type View } from '../scene/camera.ts';
import { Stage } from '../scene/stage.ts';
import { QUALITIES, type QualityId } from '../scene/graphics.ts';
import { AimFrame } from './aim-frame.ts';
import { Assist } from './assist.ts';
import { landOf, loadLand, scenery } from './battlefield.ts';
import { conditionsOf, mapFor, prepare, type Flight } from './flights.ts';
import { handsOff } from './hands-off.ts';
import { BattleLog } from './log.ts';
import { Awake } from './awake.ts';
import {
  BENCH_SCENES,
  benchLevels,
  brokenBench,
  cardName,
  enough,
  mean,
  noteBench,
  rate,
  type BenchReport,
  type BenchRow,
} from './bench.ts';
import { handheld, Pointing } from './device.ts';
import { invitation, Line } from '../net/line.ts';
import { RemoteSession } from '../net/remote-session.ts';
import { matchHud, nameOf } from './match-view.ts';
import { missionView, quiet } from './mission-view.ts';
import { epilogue, outcomeOf, type Outcome } from './outcome.ts';
import { DEFAULT_BATTLE, type QuickBattle } from './quick-battle.ts';
import { Resolution } from './resolution.ts';
import { LocalSession, type Online, type PlaneView, type Session } from './session.ts';
import type { Settings } from './settings.ts';
import { Sorties } from './sorties.ts';
import { touchView } from './touch-view.ts';

/** `waiting`: between two flights of an online battle. */
export type Phase =
  'loading' | 'failed' | 'menu' | 'flying' | 'paused' | 'waiting' | 'over' | 'bench';

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** How much faster time runs on the way to and from a fight. */
const FAST = 4;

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
  private readonly pointing = new Pointing(window);
  private readonly touch = new Touch();
  private readonly panel: TouchPanel;
  /** The phone has to be laid on its side before the flight goes on. */
  upright = false;
  private readonly aim = new AimFrame();
  private readonly assist = new Assist();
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
  readonly line = new Line();
  onLine: () => void = () => undefined;
  private readonly sorties = new Sorties();
  private readonly resolution = new Resolution();
  private readonly awake = new Awake();
  /** Lengths of the measured frames (s), and how long the processor worked for each (ms). */
  private times: number[] | null = null;
  private work: number[] | null = null;
  private drawn = 0;
  private last = 0;
  private flight: Flight = {
    kind: 'free',
    aircraft: 'spitfire1a',
    map: 'dover',
    parked: false,
    bombs: false,
  };
  private target = 0;
  private ending = 0;
  private flights = 0;
  /** What could not be done because a map did not arrive. */
  private retry: () => void = () => undefined;
  /** Snapshots of a battle whose map is still on its way. */
  private early: Uint8Array[] = [];
  /** Time runs faster while the player asks for it and nobody is near. */
  private hurry = false;

  constructor(
    host: HTMLElement,
    picture: HTMLCanvasElement,
    overlay: HTMLCanvasElement,
    fingers: HTMLElement,
    s: Settings,
  ) {
    this.host = host;
    this.settings = s;
    this.stage = new Stage(picture, QUALITIES[s.quality]);
    this.hud = new Hud(overlay);
    this.mouse = new Mouse(host, () => this.pause());
    this.input = new PilotInput(this.keys, this.mouse, new Pad(), this.touch);
    this.panel = new TouchPanel(fingers, this.touch, (call) => this.line.say({ t: 'call', call }));
    // Without a graphics card there is nothing to see; most of the time it comes back soon.
    picture.addEventListener('webglcontextlost', () => this.pause());
    // On a phone nothing else tells that the player has gone to another program.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      this.pause();
      this.sound.sleep();
    });
    this.line.onChange = () => {
      const { room } = this.line;
      if (this.session?.online && room?.stage !== 'battle') this.background();
      // The map comes while the players still choose; a failure shows when it is needed.
      if (room) loadLand(mapOfMatch(room.setup)).catch(() => undefined);
      this.onLine();
    };
    this.line.onBattle = (setup, seat) => this.online(setup, seat);
    this.line.onSnapshot = (bytes) => {
      // Also after a failure: the map may come at the next try, and names are told only once.
      if (this.phase === 'loading' || this.phase === 'failed') this.early.push(bytes);
      else if (this.session instanceof RemoteSession) this.session.receive(bytes);
    };
    this.line.onCall = (seat, call) => {
      const from = this.line.match?.seats.find((s) => s.id === seat);
      if (!from) return;
      this.log.add(`${nameOf(from)}: ${t(CALL_TEXTS[call])}`, true);
      this.sound.crackle(this.ear());
    };
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.within('dover', () => {
      this.background();
      requestAnimationFrame((now) => this.frame(now));
      this.line.recall(invitation());
      if (!new URLSearchParams(location.search).has('bench')) return;
      const broken = brokenBench();
      if (broken) this.show(broken.rows, broken.gaveUp);
      else void this.bench();
    });
  }

  /** Tries again to get a map that did not arrive. */
  load(): void {
    this.retry();
  }

  /** Does something on a map, at once if it is there, else as soon as it has arrived. */
  private within(id: MapId, then: (land: Land, late: boolean) => void): void {
    const land = landOf(id);
    if (land) return then(land, false);
    const { flight } = this;
    this.setPhase('loading');
    loadLand(id).then(
      (l) => {
        // The player may have gone somewhere else meanwhile.
        if (this.flight === flight && this.phase === 'loading') then(l, true);
      },
      (e: unknown) => {
        console.error(e);
        this.retry = () => this.within(id, then);
        if (this.flight === flight) this.setPhase('failed');
      },
    );
  }

  /** Nobody flies: there is only the picture behind the menu. */
  private get idle(): boolean {
    return this.phase === 'menu' || this.phase === 'loading' || this.phase === 'failed';
  }

  /** There is a flight in the background to go back to. */
  get ready(): boolean {
    return this.session !== null;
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

  freeFlight(
    aircraft: AircraftId,
    parked = false,
    bombs = false,
    map: MapId = 'dover',
    special: Special | null = null,
  ): void {
    this.flight = { kind: 'free', aircraft, map, parked, bombs, special };
    this.start();
  }

  quickBattle(battle: Partial<QuickBattle> = {}): void {
    this.flight = { kind: 'battle', battle: { ...DEFAULT_BATTLE, ...battle } };
    this.start();
  }

  /** In a career the pilots of the squadron fly along. */
  mission(
    id: string,
    level: Level,
    start: 'air' | 'field',
    wing: readonly Wingman[] | null = null,
  ): void {
    this.flight = { kind: 'mission', id, level, start, wing };
    this.start();
  }

  /** The battle on the server begins, or the player enters it. */
  private online(setup: MatchSetup, seat: number): void {
    this.flight = { kind: 'online', setup };
    this.sorties.reset();
    this.early = [];
    this.within(mapFor(this.flight), (land, late) => {
      // The battle may have ended while the map came.
      if (late && this.line.room?.stage !== 'battle') return this.background();
      const session = new RemoteSession(land, setup, seat, this.line);
      this.begin(session, land);
      for (const bytes of this.early) session.receive(bytes);
      this.early = [];
      this.setPhase('flying');
      this.grab();
      // Browsers give the mouse away only shortly after a click.
      setTimeout(() => {
        if (this.session?.online && this.phase === 'flying' && !this.holding)
          this.setPhase('paused');
      }, 400);
    });
  }

  /** The player wants to fly again, with what he has chosen. */
  ask(): void {
    this.sorties.asked = true;
    this.line.say({ t: 'ask' });
    this.setPhase('flying');
    this.grab();
  }

  /** A quiet flight behind the menu. */
  private background(): void {
    this.freeFlight('spitfire1a');
    this.setPhase('menu');
  }

  /** A mission of a career that is won stands in the log book, however the flight goes on. */
  get kept(): boolean {
    const { flight, session, outcome } = this;
    const career = flight.kind === 'mission' && flight.wing !== null;
    return career && outcome === null && session?.story?.outcome === 'won';
  }

  /** Flies the same thing again with other chances. */
  again(): void {
    this.start();
  }

  private start(): void {
    const { flight } = this;
    if (flight.kind === 'online') return;
    this.within(mapFor(flight), (ground, late) => {
      const seed = 1 + ++this.flights * 97 + (this.held ? 0 : Math.floor(Math.random() * 1e6));
      const sky = scenery(ground, conditionsOf(flight));
      const { setup, run } = prepare(flight, ground, sky, seed);
      this.begin(new LocalSession(setup, run), ground);
      this.takeControls(this.player()!.plane);
      this.setPhase('flying');
      // Whoever has let go of the mouse while the map came is not ready yet.
      if (late && !this.held && !this.holding) this.setPhase('paused');
    });
  }

  private begin(session: Session, land: Land): void {
    this.session = session;
    this.stage.setScenery(scenery(land, conditionsOf(this.flight)));
    this.log.clear();
    this.target = 0;
    this.ending = 0;
    this.outcome = null;
    this.assist.clear();
  }

  /** The player gets an aircraft into his hands, maybe while a bot `rolls` along with it. */
  private takeControls({ grounded, flight, type }: Plane, rolls = false): void {
    this.input.reset(grounded, AIRCRAFT[type].gear.fixed, rolls);
    this.assist.clear();
    // On the ground the nose points at the sky, but the pilot looks along the strip.
    const nose = rotate(vec(), flight.attitude, vec(0, 0, -1));
    this.aim.reset(grounded ? fromHeading(quat(), Math.atan2(nose.x, -nose.z)) : flight.attitude);
  }

  /** Flies the same three scenes at every level of quality and counts frames. */
  async bench(settle = 1500, measure = 3500): Promise<void> {
    const phone = handheld();
    const rows: BenchRow[] = [];
    this.report = null;
    this.stage.setScale(1);
    // Whoever closes the page is not a browser that gives up.
    window.addEventListener('pagehide', () => noteBench([], null), { once: true });
    // Upright it would measure another picture than the one that is flown in.
    while (phone && this.pointing.upright(this.host.clientWidth, this.host.clientHeight)) {
      this.progress = '';
      this.setPhase('bench');
      await wait(300);
    }
    // The first look at every scene builds shaders, which says nothing about the level.
    const [first] = benchLevels(phone);
    noteBench(rows, first!);
    await this.level(first!, settle, 0);
    for (const quality of benchLevels(phone)) {
      noteBench(rows, quality);
      const row = await this.level(quality, settle, measure);
      rows.push(row);
      if (phone && enough(row)) break;
    }
    noteBench(rows, null);
    this.stage.setQuality(QUALITIES[this.settings.quality]);
    this.show(rows, null);
  }

  private async level(quality: QualityId, settle: number, measure: number): Promise<BenchRow> {
    this.stage.setQuality(QUALITIES[quality]);
    const all: number[] = [];
    const work: number[] = [];
    const scenes: number[] = [];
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
      // Shaders are built and textures sent in the first moments, which can be long ones on a phone.
      const before = this.drawn;
      await wait(settle);
      for (let ms = 0; !this.held && this.drawn < before + 20 && ms < 8000; ms += 250)
        await wait(250);
      this.times = [];
      this.work = work;
      await wait(measure);
      all.push(...this.times);
      scenes.push(rate(this.times).mean);
      this.times = this.work = null;
    }
    const { width, height } = this.stage.renderer.domElement;
    return { quality, ...rate(all), scenes, work: mean(work), pixels: `${width} × ${height}` };
  }

  private show(rows: BenchRow[], gaveUp: QualityId | null): void {
    const { renderer, depth } = this.stage;
    this.report = { rows, card: cardName(renderer.getContext()), depth, gaveUp };
    this.setPhase('bench');
  }

  /** Takes the mouse, or shows the buttons for fingers; must be called from a click or a tap. */
  grab(): void {
    this.sound.start();
    if (!this.pointing.fingers) this.mouse.lock();
    if (this.handOver()) this.onPhase(this.phase);
  }

  /** The player has the controls: the mouse, or a display to fly on. */
  private get holding(): boolean {
    return this.pointing.fingers || this.mouse.locked;
  }

  /** Shows the buttons for fingers when they can be used; true = the phone has been turned. */
  private handOver(): boolean {
    const { clientWidth: w, clientHeight: h } = this.host;
    const flies = this.phase === 'flying';
    const upright = flies && this.pointing.upright(w, h);
    this.panel.show(flies && !upright && this.pointing.fingers);
    const turned = upright !== this.upright;
    this.upright = upright;
    return turned;
  }

  pause(): void {
    if (this.phase === 'flying') this.setPhase('paused');
  }

  resume(): void {
    if (this.phase === 'paused') this.setPhase('flying');
    this.grab();
  }

  leave(): void {
    if (this.kept) return this.finish();
    // The way out of a room leads back to the menu by itself, unless the map never came.
    if (this.flight.kind === 'online') this.line.quit();
    if (!this.session?.online) this.setPhase('menu');
  }

  player(): PlaneView | undefined {
    return this.session?.views().find((v) => v.plane.id === this.session!.playerId);
  }

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.keys.enabled = phase === 'flying' || phase === 'over';
    // Beside the panel after a flight the other keys belong to the page.
    this.keys.only = phase === 'over' ? ['restart', 'mute'] : null;
    this.awake.set(phase === 'flying' || phase === 'bench');
    if (phase !== 'flying') this.mouse.unlock();
    this.handOver();
    this.onPhase(phase);
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.host;
    this.stage.resize(w, h);
    this.hud.resize(w, h, window.devicePixelRatio);
    if (this.handOver()) this.onPhase(this.phase);
    this.panel.measure();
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
    // A battle on a server does not wait for a slow picture.
    const passed = (now - this.last) / 1000;
    const dt = Math.min(passed, this.session?.online ? 1 : 0.1);
    this.last = now;
    if (dt <= 0) return;
    this.times?.push(passed);
    const from = performance.now();
    if (this.phase !== 'bench' && this.resolution.frame(dt))
      this.stage.setScale(this.resolution.scale);
    this.advance(dt);
    this.paint(dt);
    this.work?.push(performance.now() - from);
    this.drawn++;
  }

  private advance(dt: number): void {
    const { session, input } = this;
    const own = this.player();
    if (!session) return;
    const { online } = session;
    if (!own && !online) return;
    if (own) input.aboard(own.plane);
    for (const b of input.update(dt, this.aim, this.settings)) this.button(b);
    // Another flight has begun; the old one has nothing more to tell.
    if (this.session !== session) return;
    for (const n of this.keys.takeDigits())
      if (online && CALLS[n - 1]) this.line.say({ t: 'call', call: CALLS[n - 1]! });
    if ((this.phase === 'paused' || this.upright) && !online) {
      this.sound.rest();
      return;
    }
    if (this.idle && own) {
      // A wide circle at a steady height behind the menu.
      const turn = -0.75 + session.time * 0.055;
      const climb = Math.max(-0.12, Math.min(0.12, (900 - own.position.y) * 0.0006));
      input.command.aim = rotate(vec(), fromHeading(quat(), turn, climb), vec(0, 0, -1));
      input.command.throttle = 0.8;
      input.command.firePrimary = input.command.fireSecondary = false;
    }
    const { flies } = this.assist;
    const away = this.phase !== 'flying' || this.upright;
    if (online && away && !flies) handsOff(input.command, own);
    // While a bot flies the lever goes along with its own, so that nothing jerks when it lets go.
    if (online && own && !online.flying) input.command.throttle = own.plane.flight.throttle;
    if (own && flies && input.steered && !away) this.handBack(own);
    this.hurry = !online && this.phase === 'flying' && input.fast && quiet(session, own!.plane);
    for (let i = this.hurry ? FAST : 1; i > 0; i--) {
      if (own && !this.assist.steer(session, own.plane, input.command)) this.handBack(own);
      session.advance(dt, input.command);
    }
    const events = session.drainEvents();
    this.stage.handle(events, session);
    this.stage.advance(session, this.hurry ? dt * FAST : dt);
    this.log.handle(events, session);
    this.sound.volume = this.settings.volume;
    if (this.idle || this.phase === 'bench') this.sound.rest();
    else {
      const ear = this.ear();
      this.sound.handle(events, session, ear);
      this.sound.update(session, ear);
    }
    this.log.update(dt);
    if (online) this.follow(online, dt);
    else if (this.phase === 'flying') this.judge(dt, own!);
    const seen = online ? this.sorties.watched(session, this.player()) : own;
    const steers = seen === own && this.phase !== 'menu' && this.phase !== 'waiting';
    const hands = steers && !this.assist.flies;
    if (input.scheme === 'mouse' && hands) this.aim.level(dt);
    else if (seen) this.aim.follow(seen.attitude, dt, 3.6);
    input.trigger = false;
    if (seen && hands && this.phase === 'flying' && this.pointing.fingers)
      this.assist.aim(session, seen, this.marked(seen), this.aim, input, this.settings, dt);
  }

  /** The enemy with the mark around him. */
  private marked(own: PlaneView): Mark | null {
    const v = this.session!.views().find((o) => o.plane.id === this.target);
    if (v?.plane.status !== 'flying') return null;
    const { plane, position: at } = v;
    return { plane, at, distance: distance(own.position, at), friend: false };
  }

  /** The player has the controls again, and goes on from where the nose points. */
  private handBack(own: PlaneView): void {
    if (this.assist.flies) this.assist.toggle(this.session!, own.plane);
    this.input.command.effort = 1;
    this.aim.reset(own.attitude);
    if (own.plane.status === 'flying') this.log.add(t('You have the controls'), true);
  }

  /** Lets the aircraft land or take off by itself, or takes it back. */
  private copilot(own: PlaneView): void {
    if (this.assist.flies) return this.handBack(own);
    const done = this.assist.toggle(this.session!, own.plane);
    this.input.letGo();
    const home = this.assist.flies === 'home';
    this.log.add(
      !done
        ? t('There is no strip to go to')
        : home
          ? t('It flies home and lands by itself. Steer to take over.')
          : t('It takes off by itself. Steer to take over.'),
      done,
    );
  }

  private follow(online: Online, dt: number): void {
    if (this.phase !== 'flying' && this.phase !== 'paused' && this.phase !== 'waiting') return;
    const news = this.sorties.advance(online, this.upright ? 'paused' : this.phase, dt);
    if (news === 'down') this.setPhase('waiting');
    if (news !== 'up') return;
    this.takeControls(this.player()!.plane, online.handed > 0.5);
    if (this.phase === 'waiting') this.setPhase('flying');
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
    const wait = epilogue(this.flight, this.session!, own.plane);
    if (wait === null) return;
    this.ending += dt;
    if (this.ending >= wait) this.finish();
  }

  /** Ends a mission that is won; online, also any other flight far from everybody. */
  goHome(): void {
    const { online, story } = this.session!;
    if (online) {
      if (!online.mayGoHome) return;
      this.line.say({ t: 'home' });
      if (this.phase === 'paused') this.resume();
    } else if (story?.outcome === 'won') this.finish();
  }

  /** Shows what the flight has brought. */
  private finish(): void {
    this.outcome = outcomeOf(this.flight, this.session!, this.player()!.plane);
    this.setPhase('over');
  }

  paint(dt = 1 / 60): void {
    const { session, input } = this;
    if (!session) return;
    const mine = this.player();
    const own = session.online ? this.sorties.watched(session, mine) : mine;
    if (!own) return;
    const s = own.plane.flight;
    const alive = this.phase === 'flying' && own === mine && own.plane.status === 'flying';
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
        look: this.idle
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
    this.stage.render(session, this.pose, view, dt, own.plane.id);
    if (this.panel.on)
      this.panel.update(
        own === mine ? touchView(session, own.plane, input, this.panel.shown, this.assist) : null,
      );
    if (this.idle || this.phase === 'bench' || this.studio !== null) {
      this.hud.clear();
      return;
    }
    const match =
      session.online &&
      matchHud(
        session.online,
        session.time,
        mine?.plane,
        this.sorties.asked,
        this.keys.isHeld('scores') || this.touch.latched.has('scores'),
        this.pointing.fingers,
      );
    const mission = missionView(session, own.plane, own.position, this.pointing.fingers);
    // There is room for one note only, and what the player can do comes first.
    if (mission && (match?.note || match?.result || this.assist.flies)) mission.note = null;
    this.hud.draw({
      room: this.panel.room,
      flight: s,
      plane: own.plane,
      position: own.position,
      attitude: own.attitude,
      aim: input.command.aim && alive && !this.assist.flies ? this.aim.direction() : null,
      camera: this.stage.camera,
      instruments: this.instruments && this.phase !== 'over' && own === mine,
      clearance: own.position.y - session.ground.height(own.position.x, own.position.z),
      marks: list,
      missiles: session.missiles,
      target,
      ground: groundMarks(session, own.plane, own.position),
      impact: own.plane.bombs > 0 ? (impactPoint(own.plane, session.ground)?.at ?? null) : null,
      warning: warningFor(own.plane, session.bombs, session.bursts, session.ground),
      foreseen: foresee(own.plane, session.ground),
      flash: this.stage.glareIn(this.settings.softFlash),
      home: own.plane.grounded && homeField(own.plane, session.ground) !== null,
      // Those without an airfield here are meant to leave.
      edge:
        !(session.story?.outcome === 'won' && session.story.field === '') &&
        (Math.abs(own.position.x) > session.ground.halfWidth * 0.94 ||
          Math.abs(own.position.z) > session.ground.halfDepth * 0.94),
      inside: view === 'cockpit',
      showMarks: this.settings.showMarks,
      showLead: this.settings.showLead,
      // Nobody needs advice who does not fly himself.
      deck: this.assist.flies ? null : deckView(session, own.plane, own.position),
      mission,
      match,
      hurry: this.hurry,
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

  /** Opens or closes the air brakes, where there are any. */
  private dive(): void {
    const own = this.player()?.plane;
    const spec = own && !own.grounded && AIRCRAFT[own.type];
    // The key for those of a jet is held; nobody has a finger to spare for that.
    const brakes = spec && (spec.airBrakes ?? (this.pointing.fingers && spec.drag.brakes));
    this.input.diving = !this.input.diving && !!brakes;
    // They stay shut while the lever is down, and with fixed wheels nobody thinks of it.
    if (this.input.diving && AIRCRAFT[own!.type].gear.fixed) this.input.command.gear = false;
  }

  private button(b: PilotButton): void {
    // A controller is read in every menu, but there it has nothing to say.
    if (this.phase !== 'flying' && this.phase !== 'over' && this.phase !== 'waiting') return;
    if (b === 'pause') this.pause();
    if (b === 'view') this.view = this.view === 'outside' ? 'cockpit' : 'outside';
    if (b === 'gear') this.input.command.gear = !this.input.command.gear;
    if (b === 'brakes') this.dive();
    if (b === 'flaps') {
      // The flaps of a jet move by themselves.
      if (this.player()?.plane.sensors) this.input.nextMissile();
      else this.input.command.flaps = !this.input.command.flaps;
    }
    if (b === 'hud') this.instruments = !this.instruments;
    if (b === 'mute') this.sound.muted = !this.sound.muted;
    if (b === 'finish' && this.phase === 'flying') this.goHome();
    const own = this.player();
    if (b === 'copilot' && this.phase === 'flying' && own) this.copilot(own);
    if (this.session?.online) {
      if (b === 'restart' && this.session.online.seat?.flying === false) this.ask();
      return;
    }
    // A mission of a career is over once it is won.
    if (b === 'restart' && this.kept) return this.finish();
    if (b === 'restart' && !(this.outcome?.career && this.outcome.mission?.won)) {
      this.again();
      this.grab();
    }
  }
}
