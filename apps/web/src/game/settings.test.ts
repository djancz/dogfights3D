import { expect, it } from 'vitest';
import { decodeSettings, DEFAULT_SETTINGS } from './settings.ts';

it('keeps what is valid and replaces the rest', () => {
  expect(decodeSettings(null)).toEqual(DEFAULT_SETTINGS);
  expect(decodeSettings('not json')).toEqual(DEFAULT_SETTINGS);
  const s = decodeSettings('{"volume":9,"quality":"ultra","invertPad":true,"flying":"magic"}');
  expect(s).toEqual({ ...DEFAULT_SETTINGS, volume: 1, quality: 'ultra', invertPad: true });
});
