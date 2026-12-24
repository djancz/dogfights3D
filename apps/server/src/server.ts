import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { VERSION } from '@df3d/net';
import { TICK_RATE } from '@df3d/sim';
import type { Ground } from '@df3d/world';
import { WebSocketServer } from 'ws';
import { filesOf } from './files.ts';
import { Rooms } from './rooms.ts';

export interface ServerOptions {
  ground: Ground;
  port: number;
  bind: string;
  /** Folder of the built client. */
  web: string;
  mostRooms: number;
}

/** Path of the connection for the game; everything else is a file. */
const PLAY = '/play';
/** Steps made up for after the machine was busy; more are dropped, and the battle slows down. */
const CATCH_UP = TICK_RATE / 4;
/** Messages one player may send in a second, and at once after a pause. */
const RATE = 180;
const BURST = 360;
const LARGEST = 4096;
/** Bytes that may wait for a slow connection before it is given up. */
const BACKLOG = 1_000_000;

/** Codes of closed connections: broken rules, and too slow. */
const BROKEN = 1008;
const SLOW = 1013;

export async function startServer(o: ServerOptions): Promise<{ port: number; close(): void }> {
  const rooms = new Rooms(o.ground, o.mostRooms);
  const files = filesOf(o.web);
  const http = createServer((request, response) => {
    if (request.url === '/health') {
      response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      response.end(JSON.stringify({ ok: true, version: VERSION, ...rooms.counts }));
      return;
    }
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
  sockets.on('connection', (socket) => {
    const id = nextId++;
    let credit = BURST;
    let since = performance.now();
    const send = (data: string | Uint8Array): void => {
      if (socket.readyState !== socket.OPEN) return;
      if (socket.bufferedAmount > BACKLOG) socket.close(SLOW);
      else socket.send(data);
    };
    rooms.connect({
      id,
      name: '',
      room: null,
      tell: (m) => send(JSON.stringify(m)),
      send,
    });
    socket.on('message', (data: Buffer, binary) => {
      const now = performance.now();
      credit = Math.min(BURST, credit + ((now - since) / 1000) * RATE) - 1;
      since = now;
      if (credit < 0) {
        send(JSON.stringify({ t: 'refused', why: 'flood' }));
        socket.close(BROKEN);
      } else if (!rooms.receive(id, binary ? data : data.toString('utf8'))) socket.close(BROKEN);
    });
    socket.on('close', () => rooms.disconnect(id));
    // A close always follows; without a listener an error would end the server.
    socket.on('error', () => undefined);
  });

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
      for (const s of sockets.clients) s.terminate();
      sockets.close();
      http.close();
    },
  };
}
