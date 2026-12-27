/// <reference lib="webworker" />

const worker = self as unknown as ServiceWorkerGlobalScope;

/** Written in front by the build (`plugins/app.ts`): the files of this version, and maps for later. */
declare const VERSION: string;
declare const GAME: readonly string[];
declare const MAPS: readonly string[];

/**
 * Keeps the game on the device, so that it starts without a network. A new version is fetched beside
 * the old one and takes over only when the page asks for it: nobody loses a flight to an update.
 */
const STORE = 'df3d-';
const MINE = STORE + VERSION;
/** The answer is the same whatever the browser can unpack. */
const LOOSE = { ignoreVary: true };

/** Files in this folder are named by what is in them, so one that is there never has to be asked for. */
const lasting = (path: string): boolean => path.startsWith('/assets/');

async function fetchGame(): Promise<void> {
  const cache = await caches.open(MINE);
  await Promise.all(
    GAME.map(async (path) => {
      const here = lasting(path) ? await caches.match(path, LOOSE) : undefined;
      const answer = here ?? (await fetch(path, { cache: lasting(path) ? 'default' : 'no-cache' }));
      // Half a game would be worse than the old one.
      if (!answer.ok) throw new Error(`${path}: HTTP ${answer.status}`);
      await cache.put(path, answer);
    }),
  );
}

/** Takes the maps over from the version before and throws the rest of it away. */
async function takeOver(): Promise<void> {
  const cache = await caches.open(MINE);
  for (const name of await caches.keys()) {
    if (!name.startsWith(STORE) || name === MINE) continue;
    const old = await caches.open(name);
    for (const path of MAPS) {
      const map = await old.match(path, LOOSE);
      if (map && !(await cache.match(path, LOOSE))) await cache.put(path, map);
    }
    await caches.delete(name);
  }
  await worker.clients.claim();
}

async function answer(path: string, request: Request): Promise<Response> {
  const cache = await caches.open(MINE);
  const kept = await cache.match(path, LOOSE);
  if (kept) return kept;
  const fresh = await fetch(request);
  // A device without room for it still gets its map.
  if (fresh.status === 200) await cache.put(path, fresh.clone()).catch(() => undefined);
  return fresh;
}

worker.addEventListener('install', (e) => e.waitUntil(fetchGame()));
worker.addEventListener('activate', (e) => e.waitUntil(takeOver()));
worker.addEventListener('message', (e) => {
  if (e.data === 'take over') void worker.skipWaiting();
});
worker.addEventListener('fetch', (e) => {
  const { request } = e;
  const { origin, pathname } = new URL(request.url);
  // Rooms and battles are no business of this worker.
  if (request.method !== 'GET' || origin !== worker.location.origin) return;
  if (GAME.includes(pathname) || MAPS.includes(pathname)) e.respondWith(answer(pathname, request));
});
