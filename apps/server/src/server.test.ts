import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_MATCH } from '@df3d/match';
import { Mirror, VERSION, type ServerMessage } from '@df3d/net';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { loadLand } from './land.ts';
import { startServer } from './server.ts';

const land = await loadLand();
let server: Awaited<ReturnType<typeof startServer>>;
let web: string;

beforeAll(async () => {
  web = await mkdtemp(join(tmpdir(), 'df3d-'));
  await writeFile(join(web, 'index.html'), '<p>game</p>');
  server = await startServer({ ground: land, port: 0, bind: '127.0.0.1', web, mostRooms: 2 });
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

async function connect(name: string) {
  const socket = new WebSocket(`ws://127.0.0.1:${server.port}/play`);
  const mail: ServerMessage[] = [];
  const mirror = new Mirror(land);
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
  for (let i = 0; i < 1000; i++) c.say({ t: 'ping', n: i });
  expect(await c.closed).toBe(1008);
  expect(JSON.parse((await get('/health')).body)).toMatchObject({ ok: true, rooms: 0 });
});
