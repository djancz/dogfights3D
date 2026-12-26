import { AIRCRAFT, MISSILES } from '@df3d/aircraft';
import type { Plane } from '@df3d/sim';

/** What the headphones of a jet pilot tell. */
export interface Cues {
  /** Growl of a heat seeker: 0 = silent, 1 = it has the target. */
  growl: number;
  /** A radar follows this aircraft, or a missile that rides on one. */
  warning: 'none' | 'painted' | 'chased';
}

export function cuesFor({ sensors: s, type, status }: Plane): Cues {
  if (!s || status !== 'flying') return { growl: 0, warning: 'none' };
  const load = AIRCRAFT[type].missiles?.[s.chosen];
  const heat = load && MISSILES[load.missile].guidance === 'heat' && s.left[s.chosen]! > 0;
  return {
    growl: heat && s.target ? s.lock : 0,
    warning: s.chased ? 'chased' : s.painted ? 'painted' : 'none',
  };
}

/** Tones in the headphones, made of two oscillators that never stop. */
export class Headphones {
  private readonly growl: GainNode;
  private readonly growlTone: OscillatorNode;
  private readonly alarm: GainNode;
  private readonly alarmTone: OscillatorNode;

  constructor(c: AudioContext, to: AudioNode) {
    const voice = (type: OscillatorType, cut: number): [OscillatorNode, GainNode] => {
      const o = c.createOscillator();
      o.type = type;
      const soft = c.createBiquadFilter();
      soft.type = 'lowpass';
      soft.frequency.value = cut;
      const g = c.createGain();
      g.gain.value = 0;
      o.connect(soft).connect(g).connect(to);
      o.start();
      return [o, g];
    };
    [this.growlTone, this.growl] = voice('sawtooth', 1400);
    [this.alarmTone, this.alarm] = voice('square', 2600);
  }

  /** `time` = the clock of the battle, so that the beeps stop when it does. */
  play(c: AudioContext, { growl, warning }: Cues, time: number): void {
    const t = c.currentTime;
    // It buzzes while it searches and sings when it is sure.
    const sure = growl >= 1;
    this.growlTone.frequency.setTargetAtTime(sure ? 720 : 95 + 90 * growl, t, 0.02);
    this.growl.gain.setTargetAtTime(growl > 0 ? (sure ? 0.05 : 0.09) : 0, t, 0.03);
    const beat = warning === 'chased' ? time * 7 : time * 1.6;
    const on = warning !== 'none' && beat % 1 < (warning === 'chased' ? 0.55 : 0.12);
    this.alarmTone.frequency.setTargetAtTime(warning === 'chased' ? 1250 : 880, t, 0.004);
    this.alarm.gain.setTargetAtTime(on ? 0.05 : 0, t, 0.006);
  }

  silence(c: AudioContext): void {
    for (const g of [this.growl, this.alarm]) g.gain.setTargetAtTime(0, c.currentTime, 0.02);
  }
}
