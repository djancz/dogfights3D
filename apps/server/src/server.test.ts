import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_MATCH } from '@df3d/match';
import { Mirror, VERSION, type ServerMessage } from '@df3d/net';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { loadLands } from './land.ts';
import { startServer } from './server.ts';

const lands = await loadLands();
let server: Awaited<ReturnType<typeof startServer>>;
let web: string;

beforeAll(async () => {
  web = await mkdtemp(join(tmpdir(), 'df3d-'));
  await writeFile(join(web, 'index.html'), '<p>game</p>');
  await writeFile(join(web, 'worker.js'), '/* worker */');
  await writeFile(join(web, 'manifest.webmanifest'), '{}');
  server = await startServer({
    lands,
    port: 0,
    bind: '127.0.0.1',
    web,
    proxy: true,
    limits: { rooms: 2, roomsEach: 2, playersEach: 3, lists: true },
  });
});
afterAll(async () => {
  server.close();
  await rm(web, { recursive: true });
});

/** A path as it is, which `fetch` would tidy up first. */
const get = (path: string): Promise<{ status: number; body: string }> =>
  new Promise((resolve, reject) => {
    request({ host: '127.0.0.1', port: server.port, path }, (r) => {
      let body = '';
      r.on('data', (d) => (body += d));
      r.on('end', () => resolve({ status: r.statusCode!, body }));
    })
      .on('error', reject)
      .end();
  });

async function connect(name: string, address = '192.0.2.1') {
  const socket = new WebSocket(`ws://127.0.0.1:${server.port}/play`, {
    headers: { 'x-forwarded-for': address },
  });
  const mail: ServerMessage[] = [];
  const mirror = new Mirror(lands.dover);
  let snapshots = 0;
  socket.on('message', (data: Buffer, binary) => {
    if (!binary) return void mail.push(JSON.parse(data.toString()) as ServerMessage);
    mirror.receive(data);
    snapshots++;
  });
  const closed = new Promise<number>((resolve) => socket.on('close', resolve));
  await new Promise((resolve) => socket.on('open', resolve));
  const say = (m: object): void => socket.send(JSON.stringify(m));
  const until = async (test: () => boolean): Promise<void> => {
    for (const end = Date.now() + 20_000; !test();) {
      if (Date.now() > end) throw new Error(`nothing came: ${JSON.stringify(mail.at(-1))}`);
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  };
  say({ t: 'hello', version: VERSION, name });
  await until(() => mail.some((m) => m.t === 'welcome'));
  return { socket, mail, mirror, say, until, closed, snapshots: () => snapshots };
}

it('lets nobody keep the worker, which brings new versions', async () => {
  const headers = async (name: string): Promise<(string | null)[]> => {
    const { headers: h } = await fetch(`http://127.0.0.1:${server.port}/${name}`);
    return [h.get('content-type'), h.get('cache-control')];
  };
  expect(await headers('worker.js')).toEqual(['text/javascript; charset=utf-8', 'no-cache']);
  expect(await headers('manifest.webmanifest')).toEqual(['application/manifest+json', 'no-cache']);
});

it('hands out the game, and nothing beside it', async () => {
  expect(await get('/')).toEqual({ status: 200, body: '<p>game</p>' });
  expect(await get('/?room=ABCDE')).toMatchObject({ status: 200 });
  for (const path of ['/../package.json', '/%2e%2e/%2e%2e/etc/passwd', '/none.js', '/%00', '/%zz'])
    expect((await get(path)).status).toBeGreaterThanOrEqual(400);
  expect(JSON.parse((await get('/health')).body)).toMatchObject({ ok: true, rooms: 0 });
});

it('runs a battle in real time for those who are connected', async () => {
  const ada = await connect('Ada');
  ada.say({ t: 'create', open: false, setup: { ...DEFAULT_MATCH, planes: 1, guns: false } });
  await ada.until(() => ada.mail.some((m) => m.t === 'room'));
  ada.say({ t: 'begin' });
  await ada.until(() => ada.snapshots() > 3);
  const from = ada.mirror.latest;
  const since = performance.now();
  await ada.until(() => ada.snapshots() > 30);
  const seconds = (performance.now() - since) / 1000;
  const steps = (ada.mirror.latest - from) / 120;
  // Loose, for machines with other work to do; the battle never runs ahead of the clock.
  expect(steps).toBeLessThan(seconds + 0.3);
  expect(ada.mirror.planes.length).toBe(2);
  ada.say({ t: 'quit' });
  await ada.until(() => ada.mail.at(-1)?.t === 'left');
  ada.socket.close();
  await ada.closed;
});

it('closes the connection of whoever breaks the rules, and goes on', async () => {
  const a = await connect('Nonsense');
  a.socket.send('nonsense');
  expect(await a.closed).toBe(1008);
  const b = await connect('Large');
  b.socket.send(new Uint8Array(100_000));
  expect(await b.closed).toBe(1009);
  const c = await connect('Flood');
  for (let i = 0; i < 100; i++) c.say({ t: 'ping', n: i });
  expect(await c.closed).toBe(1008);
  expect(JSON.parse((await get('/health')).body)).toMatchObject({ ok: true, rooms: 0 });
});

it('tells everybody about open rooms, and nobody about players', async () => {
  const ada = await connect('Ada');
  ada.say({ t: 'create', open: true, setup: DEFAULT_MATCH });
  await ada.until(() => ada.mail.some((m) => m.t === 'room'));
  const { body } = await get('/rooms');
  expect(JSON.parse(body)).toMatchObject({ rooms: [{ stage: 'lobby', players: 1, places: 8 }] });
  expect(body).not.toMatch(/Ada|192\.0\.2/);
  ada.say({ t: 'quit' });
  await ada.until(() => ada.mail.some((m) => m.t === 'left'));
  expect(JSON.parse((await get('/rooms')).body)).toEqual({ rooms: [] });
  ada.socket.close();
});

it('takes only so many connections from one address', async () => {
  const all = [await connect('Ada'), await connect('Bo'), await connect('Cy')];
  const more = new WebSocket(`ws://127.0.0.1:${server.port}/play`, {
    headers: { 'x-forwarded-for': '192.0.2.1' },
  });
  const said = new Promise((resolve) => more.on('message', (d: Buffer) => resolve(d.toString())));
  expect(JSON.parse((await said) as string)).toEqual({ t: 'refused', why: 'crowd' });
  all.push(await connect('Di', '192.0.2.2'));
  for (const p of all) p.socket.close();
});
