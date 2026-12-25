import type { IncomingMessage } from 'node:http';
import { isIPv6 } from 'node:net';

/** The first half of an IPv6 address: one household can use everything behind it. */
function network(address: string): string {
  const [head = '', tail] = address.split('::');
  const front = head.split(':').filter(Boolean);
  const back = tail?.split(':').filter(Boolean) ?? [];
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - front.length - back.length);
  const all = [...front, ...Array<string>(zeros).fill('0'), ...back];
  return all
    .slice(0, 4)
    .map((g) => parseInt(g, 16).toString(16))
    .join(':');
}

/**
 * Where a connection comes from. Behind a proxy that is the last address in the header, the one the
 * proxy itself has added; whatever stands before it can be made up by anybody.
 */
export function addressOf(request: IncomingMessage, proxy: boolean): string {
  const passed = proxy ? String(request.headers['x-forwarded-for'] ?? '') : '';
  const last = passed.split(',').at(-1)!.trim();
  const address = (last || (request.socket.remoteAddress ?? ''))
    .replace(/%.*$/, '')
    .replace(/^::ffff:(?=\d+\.)/i, '');
  return isIPv6(address) ? network(address) : address;
}
