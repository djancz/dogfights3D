import { expect, it } from 'vitest';
import { decodeSettings, DEFAULT_SETTINGS } from './settings.ts';

it('keeps what is valid and replaces the rest', () => {
  expect(decodeSettings(null)).toEqual(DEFAULT_SETTINGS);
  expect(decodeSettings('not json')).toEqual(DEFAULT_SETTINGS);
  const s = decodeSettings('{"volume":9,"quality":"ultra","invertPad":true,"flying":"magic"}');
  expect(s).toEqual({ ...DEFAULT_SETTINGS, volume: 1, quality: 'ultra', invertPad: true });
});

it('understands the help for the aim from the time when it was a switch', () => {
  expect(decodeSettings('{"touchHelp":false}').touchHelp).toBe('off');
  expect(decodeSettings('{"touchHelp":true}').touchHelp).toBe('strong');
  expect(decodeSettings('{"touchHelp":"light"}').touchHelp).toBe('light');
  expect(decodeSettings('{"touchHelp":"magic"}').touchHelp).toBe('strong');
});

it('a phone begins with a picture of its own and keeps another one that was chosen', () => {
  expect(decodeSettings(null, true)).toEqual({ ...DEFAULT_SETTINGS, quality: 'phone' });
  expect(decodeSettings('{"volume":0.2}', true).quality).toBe('phone');
  expect(decodeSettings('{"quality":"medium"}', true).quality).toBe('medium');
  expect(decodeSettings('{"quality":"phone"}').quality).toBe('phone');
});
