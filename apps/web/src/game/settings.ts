import { readName } from '@df3d/net';
import { QUALITY_IDS, type QualityId } from '../scene/graphics.ts';
import { HELP_LEVELS, type HelpLevel } from './aim-help.ts';
import { handheld } from './device.ts';

/** Choices of the player that outlive the page. */
export interface Settings {
  mouseSensitivity: number;
  invertMouse: boolean;
  invertKeys: boolean;
  invertPad: boolean;
  /** Fingers move the aim, or hold a stick that appears under the thumb. */
  touchSteering: 'drag' | 'stick';
  touchSpeed: number;
  invertTouch: boolean;
  /** How well the aim of a finger stays with its target. */
  touchHelp: HelpLevel;
  /** The guns fire by themselves when the nose points at the target. */
  autoFire: boolean;
  /** `assisted`: point and fly; `direct`: the sticks move the control surfaces. */
  flying: 'assisted' | 'direct';
  /** Marks around aircraft, and the point to aim at. */
  showMarks: boolean;
  showLead: boolean;
  /** The flash of nuclear explosions is dimmed, for eyes that do not bear it. */
  softFlash: boolean;
  quality: QualityId;
  /** 0…1. */
  volume: number;
  /** Name in online battles; empty until the player has chosen one. */
  nick: string;
}

export const DEFAULT_SETTINGS: Settings = {
  mouseSensitivity: 1,
  invertMouse: false,
  invertKeys: false,
  invertPad: false,
  touchSteering: 'drag',
  touchSpeed: 1,
  invertTouch: false,
  touchHelp: 'strong',
  autoFire: false,
  flying: 'assisted',
  showMarks: true,
  showLead: true,
  softFlash: false,
  quality: 'medium',
  volume: 0.7,
  nick: '',
};

const KEY = 'df3d-settings';
const SWITCHES = [
  ...(['invertMouse', 'invertKeys', 'invertPad', 'invertTouch'] as const),
  ...(['autoFire', 'showMarks', 'showLead', 'softFlash'] as const),
];

/** What somebody begins with who has not chosen anything yet. */
const usual = (phone: boolean): Settings => ({
  ...DEFAULT_SETTINGS,
  ...(phone ? { quality: 'phone' } : {}),
});

/** Reads saved settings field by field, so an old or damaged record never breaks the start. */
export function decodeSettings(json: string | null, phone = false): Settings {
  const s = usual(phone);
  if (!json) return s;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return s;
  }
  if (typeof raw !== 'object' || raw === null) return s;
  const r = raw as Record<string, unknown>;
  for (const k of ['mouseSensitivity', 'touchSpeed'] as const) {
    const v = r[k];
    if (typeof v === 'number' && Number.isFinite(v)) s[k] = Math.min(3, Math.max(0.2, v));
  }
  for (const k of SWITCHES) if (typeof r[k] === 'boolean') s[k] = r[k];
  if (typeof r['volume'] === 'number' && Number.isFinite(r['volume']))
    s.volume = Math.min(1, Math.max(0, r['volume']));
  s.nick = readName(r['nick']) ?? '';
  const q = QUALITY_IDS.find((id) => id === r['quality']);
  if (q) s.quality = q;
  if (r['touchSteering'] === 'drag' || r['touchSteering'] === 'stick')
    s.touchSteering = r['touchSteering'];
  // It was a switch once.
  const help = r['touchHelp'] === false ? 'off' : HELP_LEVELS.find((h) => h === r['touchHelp']);
  if (help) s.touchHelp = help;
  if (r['flying'] === 'assisted' || r['flying'] === 'direct') s.flying = r['flying'];
  return s;
}

export function loadSettings(): Settings {
  try {
    return decodeSettings(localStorage.getItem(KEY), handheld());
  } catch {
    return usual(handheld());
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode: the choice lasts for this tab */
  }
}
