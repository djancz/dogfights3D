import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CS, detectLang, pluralIndex, setLang, t } from './i18n.ts';

afterEach(() => setLang('en', false));

/** Every sentence handed to `t()` or `msg()` in the client, the missions and the battles. */
function sentences(): Set<string> {
  const packages = join(import.meta.dirname, '../../../packages');
  const roots = [
    import.meta.dirname,
    ...['aircraft', 'campaign', 'match'].map((name) => join(packages, name, 'src')),
  ];
  const files = roots.flatMap((root) =>
    readdirSync(root, { recursive: true, encoding: 'utf8' }).map((f) => join(root, f)),
  );
  const out = new Set<string>();
  for (const f of files) {
    if (!/\.tsx?$/.test(f) || f.includes('.test.') || f.includes('i18n-cs')) continue;
    const src = readFileSync(f, 'utf8').replace(/^\s*(\*|\/\/).*$/gm, '');
    for (const m of src.matchAll(/\b(?:t|msg)\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")/g))
      out.add((m[1] ?? m[2]!).replace(/\\(['"])/g, '$1'));
  }
  return out;
}

const placeholders = (s: string): string => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();

describe('Czech dictionary', () => {
  const used = sentences();

  it('covers every sentence in the code, and holds nothing else', () => {
    expect([...used].filter((k) => !(k in CS))).toEqual([]);
    expect(Object.keys(CS).filter((k) => !used.has(k))).toEqual([]);
  });

  it('keeps the placeholders and never leaves a translation empty', () => {
    for (const [en, cs] of Object.entries(CS))
      for (const form of typeof cs === 'string' ? [cs] : cs) {
        expect(form.trim(), en).not.toBe('');
        expect(placeholders(form), en).toBe(placeholders(en));
      }
  });
});

describe('t()', () => {
  it('speaks the chosen language and falls back to English', () => {
    expect(t('Paused')).toBe('Paused');
    setLang('cs', false);
    expect(t('Paused')).toBe('Pauza');
    expect(t('Nobody translated this|context')).toBe('Nobody translated this');
  });

  it('counts like Czech does and picks the language of the browser', () => {
    expect([1, 2, 5, 0, 1.5].map(pluralIndex)).toEqual([0, 1, 2, 2, 2]);
    expect(detectLang(null, ['sk-SK'])).toBe('cs');
    expect(detectLang('en', ['cs'])).toBe('en');
  });
});
