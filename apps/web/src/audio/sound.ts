import { AIRCRAFT, WEAPONS } from '@df3d/aircraft';
import { concerns } from '@df3d/campaign';
import { distance, dot, rotate, sub, vec, type Vec3 } from '@df3d/shared';
import { JET_FULL, type BattleEvent, type FlightState } from '@df3d/sim';
import { trueToIndicated } from '@df3d/world';
import type { PlaneView, Session } from '../game/session.ts';
import { cuesFor, Headphones } from './cues.ts';
import * as P from './params.ts';

/** How many engines are heard at once: the own one and the nearest others. */
const VOICES = 5;
/** Short sounds at the same time, and the delay (s) up to which one counts as near. */
const MOST_VOICES = 100;
const NEARBY = 1;

export interface Ear {
  position: Vec3;
  attitude: { x: number; y: number; z: number; w: number };
  inside: boolean;
}

/** One running engine with its propeller. */
class Engine {
  private readonly tone: OscillatorNode;
  private readonly second: OscillatorNode;
  private readonly blades: OscillatorNode;
  private readonly rush: AudioBufferSourceNode;
  private readonly rushGain: GainNode;
  /** What the oscillators give, and the pitch of the noise. */
  private readonly tones: GainNode;
  private readonly band: BiquadFilterNode;
  private readonly body: BiquadFilterNode;
  private readonly out: GainNode;
  private readonly pan: StereoPannerNode;
  private type = '';

  constructor(c: AudioContext, noise: AudioBuffer, to: AudioNode) {
    this.tone = c.createOscillator();
    this.second = c.createOscillator();
    this.blades = c.createOscillator();
    this.blades.type = 'sawtooth';
    this.rush = c.createBufferSource();
    this.rush.buffer = noise;
    this.rush.loop = true;
    this.rushGain = c.createGain();
    const band = (this.band = c.createBiquadFilter());
    band.type = 'bandpass';
    band.frequency.value = 620;
    band.Q.value = 0.6;
    // The blades beat the noise, which is what makes a propeller sound like one.
    const beat = c.createGain();
    beat.gain.value = 0.5;
    const depth = c.createGain();
    depth.gain.value = 0.5;
    this.blades.connect(depth).connect(beat.gain);
    this.body = c.createBiquadFilter();
    this.body.type = 'lowpass';
    this.out = c.createGain();
    this.out.gain.value = 0;
    this.pan = c.createStereoPanner();
    const low = c.createGain();
    low.gain.value = 0.16;
    this.blades.connect(low).connect(this.body);
    this.tones = c.createGain();
    this.tones.connect(this.body);
    this.tone.connect(this.tones);
    const beside = c.createGain();
    beside.gain.value = 0.5;
    this.second.connect(beside).connect(this.tones);
    this.rush.connect(band).connect(beat).connect(this.rushGain).connect(this.body);
    this.body.connect(this.out).connect(this.pan).connect(to);
    for (const o of [this.tone, this.second, this.blades]) o.start();
    this.rush.start();
  }

  play(
    c: AudioContext,
    s: FlightState,
    far: number,
    pitch: number,
    side: number,
    inside: boolean,
  ): void {
    const spec = AIRCRAFT[s.type];
    if (this.type !== s.type) {
      this.type = s.type;
      const p = P.partials(spec);
      const wave = c.createPeriodicWave(new Float32Array(p.length), p);
      this.tone.setPeriodicWave(wave);
      this.second.setPeriodicWave(wave);
    }
    if (spec.engine.kind === 'jet') return this.roar(c, s, far, pitch, side, inside);
    this.tones.gain.setTargetAtTime(1, c.currentTime, 0.05);
    this.band.frequency.setTargetAtTime(620, c.currentTime, 0.05);
    const t = c.currentTime;
    const soon = 0.05;
    const f = P.engineTone(s.rpm) * pitch;
    this.tone.frequency.setTargetAtTime(f, t, soon);
    // A second bank slightly beside the first one: it beats and breathes.
    this.second.frequency.setTargetAtTime(
      f * (spec.engine.mounts.length > 1 ? 1.021 : 1.004),
      t,
      soon,
    );
    this.blades.frequency.setTargetAtTime(P.bladeTone(s.rpm, spec) * pitch, t, soon);
    const most = Math.max(...spec.engine.combat.power.map((x) => x[1])) * 1000;
    const load = Math.min(1.2, s.power / most);
    const running = s.health.engines.some((h) => h > 0) && s.rpm > 300 ? 1 : 0;
    const loud = (0.32 + 0.68 * load) * running * P.fade(far) * (inside ? 0.62 : 0.8);
    this.out.gain.setTargetAtTime(loud, t, 0.06);
    this.rushGain.gain.setTargetAtTime(inside ? 0.35 : 0.9, t, 0.1);
    this.body.frequency.setTargetAtTime(
      Math.min(P.airFilter(far), (inside ? 950 : 2600) + 2600 * load * (inside ? 0.35 : 1)),
      t,
      0.08,
    );
    this.pan.pan.setTargetAtTime(side, t, 0.05);
  }

  /** A jet: the whine of the compressor in front of a roar that the afterburner makes deep and torn. */
  private roar(
    c: AudioContext,
    s: FlightState,
    far: number,
    pitch: number,
    side: number,
    inside: boolean,
  ): void {
    const t = c.currentTime;
    const share = s.rpm / JET_FULL;
    const lit = s.inflow;
    const f = P.whine(share) * pitch;
    this.tone.frequency.setTargetAtTime(f, t, 0.05);
    this.second.frequency.setTargetAtTime(f * 1.013, t, 0.05);
    // The whine goes ahead of the aircraft and dies away soon.
    this.tones.gain.setTargetAtTime((inside ? 0.05 : 0.09) / (1 + far / 160), t, 0.1);
    this.blades.frequency.setTargetAtTime((23 + 14 * lit) * pitch, t, 0.05);
    this.band.frequency.setTargetAtTime((330 + 520 * share - 240 * lit) * pitch, t, 0.1);
    const running = s.health.engines.some((h) => h > 0) && share > 0.2 ? 1 : 0;
    const loud = running * (0.25 + 0.55 * share ** 3 + 0.7 * lit);
    this.rushGain.gain.setTargetAtTime(inside ? 0.8 : 2.4, t, 0.1);
    // It carries much farther than a propeller.
    this.out.gain.setTargetAtTime(loud * P.fade(far * 0.45) * (inside ? 0.55 : 0.85), t, 0.06);
    this.body.frequency.setTargetAtTime(Math.min(P.airFilter(far), inside ? 900 : 5200), t, 0.08);
    this.pan.pan.setTargetAtTime(side, t, 0.05);
  }

  silence(c: AudioContext): void {
    this.out.gain.setTargetAtTime(0, c.currentTime, 0.1);
  }
}

/** Everything that is heard. All sounds are made here; there are no recordings. */
export class Sound {
  volume = 0.7;
  muted = false;
  private c: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private engines: Engine[] = [];
  private wind!: { gain: GainNode; band: BiquadFilterNode };
  private shake!: GainNode;
  private headphones!: Headphones;
  private lastShot = new Map<string, number>();
  private voices = 0;
  private heard = 0;

  /** Browsers allow sound only after a click. */
  start(): void {
    if (this.c) {
      void this.c.resume();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    // An iPhone takes the sound of pages for that of a ringing phone, and its switch mutes it.
    const { audioSession } = navigator as { audioSession?: { type: string } };
    if (audioSession) audioSession.type = 'playback';
    const c = (this.c = new AudioContext());
    const press = c.createDynamicsCompressor();
    press.threshold.value = -16;
    press.ratio.value = 5;
    this.master = c.createGain();
    this.master.gain.value = 0;
    this.master.connect(press).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.engines = Array.from({ length: VOICES }, () => new Engine(c, this.noise, this.master));
    const loop = (type: BiquadFilterType, f: number, q: number) => {
      const s = c.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      const band = c.createBiquadFilter();
      band.type = type;
      band.frequency.value = f;
      band.Q.value = q;
      const gain = c.createGain();
      gain.gain.value = 0;
      s.connect(band).connect(gain).connect(this.master);
      s.start();
      return { gain, band };
    };
    this.wind = loop('bandpass', 500, 0.5);
    this.shake = loop('lowpass', 70, 0.8).gain;
    this.headphones = new Headphones(c, this.master);
  }

  /** Nothing is heard until the next `start`: the page has gone to the background. */
  sleep(): void {
    void this.c?.suspend();
  }

  /** Quiet while the game rests. */
  rest(): void {
    if (this.c) this.master.gain.setTargetAtTime(0, this.c.currentTime, 0.15);
  }

  update(session: Session, ear: Ear): void {
    const { c } = this;
    if (!c) return;
    const t = c.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.55, t, 0.1);
    const views = session.views();
    const own = views.find((v) => v.plane.id === session.playerId);
    const heard = views
      .filter((v) => v.plane.status !== 'gone')
      .map((v) => ({ v, far: distance(v.position, ear.position) }))
      .sort((a, b) => a.far - b.far)
      .slice(0, VOICES);
    this.engines.forEach((e, i) => {
      const h = heard[i];
      if (!h || h.far > (h.v.plane.sensors ? 5000 : 2500)) return e.silence(c);
      const mine = h.v === own;
      const closing = mine ? 0 : this.closing(h.v, own, ear);
      e.play(
        c,
        h.v.plane.flight,
        mine ? 0 : h.far,
        P.doppler(closing),
        this.side(h.v.position, ear) * (mine ? 0.15 : 0.8),
        ear.inside && mine,
      );
    });
    if (!own) {
      this.wind.gain.gain.setTargetAtTime(0, t, 0.2);
      this.shake.gain.setTargetAtTime(0, t, 0.2);
      this.headphones.silence(c);
      return;
    }
    // Without a connection the clock stands still, and a beep would never end.
    if (session.online?.lost) this.headphones.silence(c);
    else this.headphones.play(c, cuesFor(own.plane), session.time);
    const s = own.plane.flight;
    const alive = own.plane.status !== 'gone' ? 1 : 0;
    const speed = Math.hypot(s.velocity.x, s.velocity.y, s.velocity.z);
    const air = trueToIndicated(speed, s.position.y);
    this.wind.gain.gain.setTargetAtTime(
      alive * P.windLoudness(air, s.sideslip) * (ear.inside ? 0.5 : 0.34),
      t,
      0.1,
    );
    this.wind.band.frequency.setTargetAtTime(260 + air * 4.2, t, 0.1);
    const rolling = s.touch.belly || s.touch.wheels[0] + s.touch.wheels[1] > 0 ? 1 : 0;
    const rumble = rolling * Math.min(1, speed / 38) * (s.touch.belly ? 1.6 : 0.7);
    const buffet = rolling ? 0 : Math.min(1, s.stall * 1.6) * 1.4;
    this.shake.gain.setTargetAtTime(alive * Math.max(buffet, rumble), t, 0.05);
  }

  /** The set crackles when somebody presses the button to speak. */
  crackle(ear: Ear): void {
    if (this.c) this.burst(ear.position, ear, 0.35, 0.16, 2100, 0, true);
  }

  handle(events: readonly BattleEvent[], session: Session, ear: Ear): void {
    const { c } = this;
    if (!c) return;
    const heard = concerns(session.online?.seat?.team);
    const said = session.story?.radio.filter(heard).length ?? 0;
    if (said > this.heard) this.crackle(ear);
    this.heard = said;
    for (const e of events) {
      if (e.kind === 'shot') this.shot(e.weapon, e.at, e.plane === session.playerId, ear);
      else if (e.kind === 'hit') {
        const mine = e.plane === session.playerId;
        const big = WEAPONS[e.weapon].explosive;
        const far = distance(e.at, ear.position);
        if (mine) this.burst(e.at, ear, 0.8, big ? 0.35 : 0.09, big ? 500 : 2400, 0);
        else if (far < 900)
          this.burst(
            e.at,
            ear,
            big ? 0.5 : 0.16,
            big ? 0.3 : 0.05,
            big ? 420 : 3200,
            P.delayOf(far),
          );
      } else if (e.kind === 'launch') {
        const mine = e.plane === session.playerId;
        const delay = mine ? 0.2 : P.delayOf(distance(e.at, ear.position));
        this.burst(e.at, ear, mine ? 0.9 : 1.3, 1.5, 900, delay, mine);
      } else if (e.kind === 'decoy' && e.decoy === 'flare') {
        if (e.plane === session.playerId) this.burst(e.at, ear, 0.3, 0.12, 700, 0, true);
      } else if (e.kind === 'blast') {
        const far = distance(e.at, ear.position);
        // Bursts in the air are short and sharp.
        const flak = e.cause === 'flak' || e.cause === 'missile';
        if (far > (e.cause === 'flak' ? 2600 : 9000)) continue;
        // Big charges carry far; the ear gets them late and dull.
        const loud = flak ? 1.6 : 2 + e.radius / 14;
        this.burst(e.at, ear, loud, flak ? 0.5 : 2.4, flak ? 330 : 150, P.delayOf(far));
        this.thump(e.at, ear, loud * 0.6, flak ? 70 : 42, flak ? 0.25 : 0.9, P.delayOf(far));
      } else if (e.kind === 'shock') {
        // It is heard when it is felt: a blow, and a rumble that goes on for many seconds.
        if (e.plane !== session.playerId) continue;
        const loud = 1.2 + Math.min(4, e.share * 26);
        this.burst(ear.position, ear, loud * 1.5, 7, 120, 0, true);
        this.burst(ear.position, ear, loud * 0.6, 14, 60, 0.4, true);
        this.thump(ear.position, ear, loud, 34, 2.6, 0);
      } else if (e.kind === 'plunge') {
        const far = distance(e.at, ear.position);
        if (far < 2500) this.burst(e.at, ear, 1.1, 0.7, 900, P.delayOf(far));
      } else if (e.kind === 'gunfire') {
        const far = distance(e.at, ear.position);
        if (far < 2500) this.thump(e.at, ear, 1.1, 64, 0.3, P.delayOf(far));
      } else if (e.kind === 'touchdown') {
        const mine = e.plane === session.playerId;
        const loud = Math.min(1.4, 0.25 + e.sink * 0.22) * (e.belly ? 1.6 : 1);
        const delay = mine ? 0 : P.delayOf(distance(e.at, ear.position));
        this.burst(e.at, ear, loud, e.belly ? 1.1 : 0.22, e.belly ? 420 : 260, delay, mine);
        this.thump(e.at, ear, loud, 58, 0.24, delay);
      } else if (e.kind === 'crash' || e.kind === 'break') {
        const far = distance(e.at, ear.position);
        this.burst(
          e.at,
          ear,
          e.kind === 'crash' ? 3 : 1.4,
          e.kind === 'crash' ? 2.6 : 0.9,
          190,
          P.delayOf(far),
        );
      }
    }
  }

  /** Eight guns fire faster than single sounds can be told apart: near shots are joined. */
  private shot(weapon: keyof typeof WEAPONS, at: Vec3, mine: boolean, ear: Ear): void {
    const c = this.c!;
    const key = `${weapon}${mine ? '!' : Math.round(at.x / 40)}`;
    const last = this.lastShot.get(key) ?? 0;
    const cannon = WEAPONS[weapon].explosive;
    const heavy = !cannon && WEAPONS[weapon].calibre > 10;
    if (c.currentTime - last < (cannon ? 0.05 : 0.017)) return;
    this.lastShot.set(key, c.currentTime);
    if (this.lastShot.size > 200) this.lastShot.clear();
    const far = distance(at, ear.position);
    if (far > 1800) return;
    const loud = (cannon ? 1 : heavy ? 0.75 : 0.55) * (mine ? (ear.inside ? 0.7 : 0.9) : 1.2);
    this.burst(
      at,
      ear,
      loud,
      cannon ? 0.13 : heavy ? 0.075 : 0.055,
      cannon
        ? 320
        : heavy
          ? 760
          : ['browning303', 'vickers', 'lewis'].includes(weapon)
            ? 1500
            : 1150,
      mine ? 0 : P.delayOf(far),
      mine,
    );
    if (cannon || mine)
      this.thump(
        at,
        ear,
        loud * 0.8,
        cannon ? 82 : heavy ? 104 : 130,
        cannon ? 0.12 : heavy ? 0.08 : 0.05,
        mine ? 0 : P.delayOf(far),
      );
  }

  /**
   * No room for another sound. What is far away and still on its way counts for seconds, so it
   * leaves some room for the own guns and for whatever goes off nearby.
   */
  private full(delay: number): boolean {
    return this.voices > (delay < NEARBY ? MOST_VOICES : MOST_VOICES * 0.6);
  }

  /** Noise that dies away: shots, hits, explosions. */
  private burst(
    at: Vec3,
    ear: Ear,
    loud: number,
    seconds: number,
    tone: number,
    delay: number,
    close = false,
  ): void {
    const c = this.c!;
    if (this.full(delay)) return;
    const far = close ? 0 : distance(at, ear.position);
    const g = loud * P.fade(far);
    if (g < 0.004) return;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(Math.min(tone * 3.2, P.airFilter(far)), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(60, tone * 0.5), t + seconds);
    const v = c.createGain();
    v.gain.setValueAtTime(0, t);
    v.gain.linearRampToValueAtTime(g, t + 0.002);
    v.gain.exponentialRampToValueAtTime(0.0008, t + seconds);
    const pan = c.createStereoPanner();
    pan.pan.value = this.side(at, ear) * 0.7;
    s.connect(f).connect(v).connect(pan).connect(this.master);
    s.start(t, Math.random() * 1.5, seconds + 0.05);
    this.voices++;
    s.onended = () => {
      this.voices--;
      pan.disconnect();
    };
  }

  private thump(
    at: Vec3,
    ear: Ear,
    loud: number,
    tone: number,
    seconds: number,
    delay: number,
  ): void {
    const c = this.c!;
    if (this.full(delay)) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(tone, t);
    o.frequency.exponentialRampToValueAtTime(tone * 0.45, t + seconds);
    const v = c.createGain();
    v.gain.setValueAtTime(loud * P.fade(distance(at, ear.position) * 0.3), t);
    v.gain.exponentialRampToValueAtTime(0.0008, t + seconds);
    o.connect(v).connect(this.master);
    o.start(t);
    o.stop(t + seconds + 0.02);
    this.voices++;
    o.onended = () => {
      this.voices--;
      v.disconnect();
    };
  }

  /** −1 = left, 1 = right of the listener. */
  private side(at: Vec3, ear: Ear): number {
    const to = sub(vec(), at, ear.position);
    const l = Math.sqrt(dot(to, to));
    return l < 1 ? 0 : dot(to, rotate(vec(), ear.attitude, vec(1, 0, 0))) / l;
  }

  /** Speed at which a source and the listener, who flies along, get closer. */
  private closing(v: PlaneView, own: PlaneView | undefined, ear: Ear): number {
    const to = sub(vec(), ear.position, v.position);
    const l = Math.max(Math.sqrt(dot(to, to)), 1);
    const w = sub(vec(), v.plane.flight.velocity, own?.plane.flight.velocity ?? vec());
    return dot(w, to) / l;
  }
}
