import type { IncomingMessage } from 'node:http';
import { expect, it } from 'vitest';
import { addressOf } from './address.ts';

const from = (remoteAddress: string, passed?: string): IncomingMessage =>
  ({
    socket: { remoteAddress },
    headers: passed === undefined ? {} : { 'x-forwarded-for': passed },
  }) as never;

it('believes only what the own proxy has added', () => {
  expect(addressOf(from('192.0.2.1', '198.51.100.7'), false)).toBe('192.0.2.1');
  expect(addressOf(from('192.0.2.1', '203.0.113.9, 198.51.100.7'), true)).toBe('198.51.100.7');
  expect(addressOf(from('192.0.2.1'), true)).toBe('192.0.2.1');
});

it('takes a household as one, whatever its address looks like', () => {
  expect(addressOf(from('::ffff:192.0.2.1'), false)).toBe('192.0.2.1');
  const home = addressOf(from('2001:db8:0:7:1:2:3:4'), false);
  expect(home).toBe('2001:db8:0:7');
  expect(addressOf(from('2001:0db8::7:9:0:0:1'), false)).toBe(home);
  expect(addressOf(from('2001:db8:0:8::1'), false)).not.toBe(home);
  expect(addressOf(from('fe80::1%eth0'), false)).toBe('fe80:0:0:0');
});
