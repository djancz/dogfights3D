/** Choices of the player that outlive the page. */
export interface Settings {
  mouseSensitivity: number;
  invertMouse: boolean;
  invertKeys: boolean;
  invertPad: boolean;
  /** `assisted`: point and fly; `direct`: the sticks move the control surfaces. */
  flying: 'assisted' | 'direct';
}

export const DEFAULT_SETTINGS: Settings = {
  mouseSensitivity: 1,
  invertMouse: false,
  invertKeys: false,
  invertPad: false,
  flying: 'assisted',
};

const KEY = 'df3d-settings';

/** Reads saved settings field by field, so an old or damaged record never breaks the start. */
export function decodeSettings(json: string | null): Settings {
  const s = { ...DEFAULT_SETTINGS };
  if (!json) return s;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return s;
  }
  if (typeof raw !== 'object' || raw === null) return s;
  const r = raw as Record<string, unknown>;
  if (typeof r['mouseSensitivity'] === 'number' && Number.isFinite(r['mouseSensitivity']))
    s.mouseSensitivity = Math.min(3, Math.max(0.2, r['mouseSensitivity']));
  for (const k of ['invertMouse', 'invertKeys', 'invertPad'] as const)
    if (typeof r[k] === 'boolean') s[k] = r[k];
  if (r['flying'] === 'assisted' || r['flying'] === 'direct') s.flying = r['flying'];
  return s;
}

export function loadSettings(): Settings {
  try {
    return decodeSettings(localStorage.getItem(KEY));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode: the choice lasts for this tab */
  }
}
