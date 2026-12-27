import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';

const KINDS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.bin': 'application/octet-stream',
};
const PACKED = new Set(['.html', '.js', '.css', '.json', '.svg', '.bin', '.webmanifest']);

/** The page needs nothing from anywhere else, and the code of a room is nobody else's business. */
const PAGE = {
  'content-security-policy':
    "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
  'referrer-policy': 'same-origin',
};

interface Kept {
  body: Buffer;
  small: Buffer | null;
  tag: string;
}

const pack = promisify(gzip);

/** Hands out the files of the built client. Each is read once and kept. */
export function filesOf(
  folder: string,
): (request: IncomingMessage, response: ServerResponse) => Promise<void> {
  const kept = new Map<string, Kept>();

  const load = async (path: string): Promise<Kept | null> => {
    const known = kept.get(path);
    if (known) return known;
    const body = await readFile(path).catch(() => null);
    if (!body) return null;
    const file = {
      body,
      small: PACKED.has(extname(path)) ? await pack(body) : null,
      tag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 20)}"`,
    };
    kept.set(path, file);
    return file;
  };

  return async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405).end();
      return;
    }
    let name: string;
    try {
      name = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    } catch {
      response.writeHead(400).end();
      return;
    }
    const path = normalize(join(folder, name.endsWith('/') ? `${name}index.html` : name));
    const inside = path.startsWith(normalize(folder) + sep) && !name.includes('\0');
    const file = inside ? await load(path) : null;
    if (!file) {
      response.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
      return;
    }
    const small = file.small !== null && /\bgzip\b/.test(request.headers['accept-encoding'] ?? '');
    const body = small ? file.small! : file.body;
    const headers = {
      'content-type': KINDS[extname(path)] ?? 'application/octet-stream',
      // Names of built files change with their content.
      'cache-control': name.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
      etag: file.tag,
      vary: 'accept-encoding',
      'x-content-type-options': 'nosniff',
      ...(extname(path) === '.html' ? PAGE : {}),
    };
    if (request.headers['if-none-match'] === file.tag) {
      response.writeHead(304, headers).end();
      return;
    }
    response.writeHead(200, {
      ...headers,
      'content-length': body.length,
      ...(small ? { 'content-encoding': 'gzip' } : {}),
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  };
}
