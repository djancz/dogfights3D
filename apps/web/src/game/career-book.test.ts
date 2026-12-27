import { nextMission, wingFor, type Career, type MissionResult } from '@df3d/campaign';
import { afterEach, expect, it, vi } from 'vitest';
import { CareerBook } from './career-book.ts';

afterEach(() => vi.unstubAllGlobals());

/** The next mission of a career, won. */
function won(c: Career): MissionResult {
  const m = nextMission(c)!;
  return {
    ...{ id: m.id, level: 1, won: true, failure: null, goals: [], victories: 1, destroyed: 0 },
    ...{ shots: 0, hits: 0, seconds: 1, landed: true, alive: true, account: [], points: 1400 },
    wing: wingFor(c, m).map((p) => ({ name: p.name, victories: 0, fate: 'home' })),
  };
}

it('two tabs do not wipe out what has been reached in the other one', () => {
  const store = new Map<string, string>();
  const pages: EventTarget[] = [];
  /** The storage of one tab: the others hear of every change. */
  const storageOf = (page: EventTarget) => ({
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
      for (const other of pages) if (other !== page) other.dispatchEvent(new Event('storage'));
    },
  });
  const open = () => {
    const page = new EventTarget();
    pages.push(page);
    vi.stubGlobal('localStorage', storageOf(page));
    const book = new CareerBook(page as Window);
    book.campaign = 'somme-raf';
    return { book, use: () => vi.stubGlobal('localStorage', storageOf(page)) };
  };
  const a = open();
  a.book.begin('Ada');
  const b = open();
  a.use();
  for (let i = 0; i < 3; i++) a.book.enter(won(a.book.career!));
  b.use();
  b.book.change({ ...b.book.career!, level: 0 });
  const saved = new CareerBook(null).all.get('somme-raf')!;
  expect(saved.log).toHaveLength(3);
  expect(saved.level).toBe(0);
});
