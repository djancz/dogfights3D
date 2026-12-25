import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { VERSION, type ServerMessage } from '@df3d/net';
import { TICK_RATE } from '@df3d/sim';
import type { Ground } from '@df3d/world';
import { WebSocketServer, type WebSocket } from 'ws';
import { addressOf } from './address.ts';
import { filesOf } from './files.ts';
import { Rooms, type Limits } from './rooms.ts';

export interface ServerOptions {
  ground: Ground;
  port: number;
  bind: string;
  /** Folder of the built client. */
  web: string;
  limits: Limits;
  /** The server stands behind a proxy of its owner, which says where players come from. */
  proxy: boolean;
}

/** Path of the connection for the game; everything else is a file. */
const PLAY = '/play';
/** Steps made up for after the machine was busy; more are dropped, and the battle slows down. */
const CATCH_UP = TICK_RATE / 4;
/**
 * Messages one player may send in a second, and at once after a pause. Commands of a pilot come sixty
 * times a second; a text makes the server think, or goes out to everybody, and counts for more.
 */
const RATE = 180;
const BURST = 360;
const TEXT = 15;
const LARGEST = 4096;
/** Bytes that may wait for a slow connection before it is given up. */
const BACKLOG = 1_000_000;

/** Every connection has to answer so often (ms); one that is dead would stay open for minutes. */
const ALIVE = 10_000;

/** Codes of closed connections: broken rules, too slow, and of no use any more. */
const BROKEN = 1008;
const SLOW = 1013;
const DONE = 1000;

export async function startServer(o: ServerOptions): Promise<{ port: number; close(): void }> {
  const rooms = new Rooms(o.ground, o.limits);
  const files = filesOf(o.web);
  const http = createServer((request, response) => {
    const answer = (what: object): void => {
      response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      response.end(JSON.stringify(what));
    };
    if (request.url === '/health') return answer({ ok: true, version: VERSION, ...rooms.counts });
    if (request.url === '/rooms') return answer(rooms.list);
    files(request, response).catch((e: unknown) => {
      console.error('a file could not be sent', e);
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });

  const sockets = new WebSocketServer({
    server: http,
    path: PLAY,
    maxPayload: LARGEST,
    perMessageDeflate: false,
  });
  let nextId = 1;
  let warned = false;
  const answered = new WeakSet<WebSocket>();
  sockets.on('connection', (socket, request) => {
    // A close always follows; without a listener an error would end the server.
    socket.on('error', () => undefined);
    if (!o.proxy && !warned && request.headers['x-forwarded-for'] !== undefined) {
      warned = true;
      console.warn(
        'connections come through a proxy: set DF3D_PROXY=1, or all count as one player',
      );
    }
    const id = nextId++;
    let credit = BURST;
    let since = performance.now();
    const send = (data: string | Uint8Array): void => {
      if (socket.readyState !== socket.OPEN) return;
      if (socket.bufferedAmount > BACKLOG) socket.close(SLOW);
      else socket.send(data);
    };
    const tell = (m: ServerMessage): void => send(JSON.stringify(m));
    const known = rooms.connect(id, {
      address: addressOf(request, o.proxy),
      tell,
      send,
      close: (why) => {
        if (why === 'moved') tell({ t: 'refused', why });
        socket.close(DONE);
      },
    });
    if (!known) return socket.close(BROKEN);
    answered.add(socket);
    socket.on('pong', () => answered.add(socket));
    socket.on('message', (data: Buffer, binary) => {
      const now = performance.now();
      credit = Math.min(BURST, credit + ((now - since) / 1000) * RATE) - (binary ? 1 : TEXT);
      since = now;
      if (credit < 0) {
        tell({ t: 'refused', why: 'flood' });
        socket.close(BROKEN);
      } else if (!rooms.receive(id, binary ? data : data.toString('utf8'))) socket.close(BROKEN);
    });
    socket.on('close', () => rooms.disconnect(id));
  });
  const pulse = setInterval(() => {
    for (const s of sockets.clients)
      if (answered.delete(s)) s.ping();
      else s.terminate();
  }, ALIVE);

  let start = performance.now();
  let done = 0;
  let timer: NodeJS.Timeout;
  const beat = (): void => {
    const due = Math.floor(((performance.now() - start) * TICK_RATE) / 1000);
    if (due - done > CATCH_UP) {
      start += ((due - done - CATCH_UP) * 1000) / TICK_RATE;
    }
    const now = Math.floor(((performance.now() - start) * TICK_RATE) / 1000);
    for (; done < now; done++) rooms.step();
    timer = setTimeout(beat, rooms.counts.battles > 0 ? 4 : 50);
  };
  beat();

  await new Promise<void>((resolve, reject) => {
    http.once('error', reject);
    http.listen(o.port, o.bind, resolve);
  });
  return {
    port: (http.address() as AddressInfo).port,
    close: () => {
      clearTimeout(timer);
      clearInterval(pulse);
      for (const s of sockets.clients) s.terminate();
      sockets.close();
      http.close();
    },
  };
}
