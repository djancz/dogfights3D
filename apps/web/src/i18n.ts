import { CS_1918 } from './i18n-cs-1918.ts';
import { CS_1942 } from './i18n-cs-1942.ts';
import { CS_AIRCRAFT } from './i18n-cs-aircraft.ts';
import { CS_CARRIERS } from './i18n-cs-carriers.ts';
import { CS_JETS } from './i18n-cs-jets.ts';
import { CS as GAME } from './i18n-cs.ts';
import { CS_MISSIONS } from './i18n-cs-missions.ts';
import { CS_ONLINE } from './i18n-cs-online.ts';
import { CS_RABAUL } from './i18n-cs-rabaul.ts';
import { CS_NUCLEAR } from './i18n-cs-nuclear.ts';
import { CS_TOUCH } from './i18n-cs-touch.ts';

export const CS = {
  ...GAME,
  ...CS_MISSIONS,
  ...CS_1918,
  ...CS_1942,
  ...CS_JETS,
  ...CS_ONLINE,
  ...CS_CARRIERS,
  ...CS_AIRCRAFT,
  ...CS_RABAUL,
  ...CS_NUCLEAR,
  ...CS_TOUCH,
};

/**
 * Game language. The English text stays in the code, where it is read
 * in context; `t()` looks the same sentence up in the Czech dictionary. No key
 * names to invent, no dependency, and a missing entry shows English instead of a
 * blank. `i18n.test.ts` fails when a sentence has no Czech, or the other way round.
 *
 * - `t('Range {m} m', { m })` fills placeholders; English is untouched.
 * - `t('off|shadows')` — the part after `|` only tells two Czech words for one
 *   English word apart, it is never shown.
 * - A Czech entry may be `[one, few, many]`; the form follows the variable `n`.
 * - `msg('…')` marks a constant that is translated later, where it is shown.
 */
export type Lang = 'en' | 'cs';
export const LANGS: readonly Lang[] = ['en', 'cs'];
export const LANG_LABELS: Record<Lang, string> = { en: 'English', cs: 'Čeština' };
const LANG_KEY = 'df3d-lang';

export type Vars = Record<string, string | number>;

let lang: Lang = 'en';

export function getLang(): Lang {
  return lang;
}

export function isLang(v: unknown): v is Lang {
  return (LANGS as readonly unknown[]).includes(v);
}

/** The saved choice wins; otherwise a Czech or Slovak browser starts in Czech. */
export function detectLang(saved: string | null, browser: readonly string[]): Lang {
  if (isLang(saved)) return saved;
  return /^(cs|sk)\b/i.test(browser[0] ?? '') ? 'cs' : 'en';
}

export function setLang(next: Lang, persist = true): void {
  lang = next;
  if (typeof document !== 'undefined') document.documentElement.lang = next;
  if (!persist) return;
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {
    /* private mode: the choice lasts for this tab */
  }
}

/** Called once before the first render. */
export function initLang(): void {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(LANG_KEY);
  } catch {
    /* private mode */
  }
  setLang(detectLang(saved, navigator.languages ?? [navigator.language]), false);
}

/** Czech plural form: 1 sestřel · 2–4 sestřely · 0, 5+ and decimals sestřelů. */
export function pluralIndex(n: number): 0 | 1 | 2 {
  if (n === 1) return 0;
  return n >= 2 && n <= 4 && Number.isInteger(n) ? 1 : 2;
}

export function t(en: string, vars?: Vars): string {
  let s: string | undefined;
  if (lang === 'cs') {
    const e = CS[en];
    s = typeof e === 'string' ? e : e?.[pluralIndex(Number(vars?.['n'] ?? 0))];
  }
  if (s === undefined) {
    const bar = en.indexOf('|');
    s = bar === -1 ? en : en.slice(0, bar);
  }
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

export { msg } from '@df3d/shared';

/** A number for the player: fixed decimals, with a decimal comma in Czech. */
export function fx(v: number, digits: number): string {
  const s = v.toFixed(digits);
  return lang === 'cs' ? s.replace('.', ',') : s;
}
