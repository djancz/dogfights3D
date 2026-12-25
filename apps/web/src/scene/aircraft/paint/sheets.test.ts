import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { Sheets } from './sheets.ts';

const sheet = (): THREE.DataArrayTexture =>
  new THREE.DataArrayTexture(new Uint8Array(4 * 4 * 4 * 3), 4, 4, 3);
const BYTES = 4 * 4 * 4 * 3;

it('paints drawings once for all who wear them', () => {
  const sheets = new Sheets(0);
  const paint = vi.fn(sheet);
  const a = sheets.borrow('camel', paint);
  const b = sheets.borrow('camel', paint);
  expect(b.sheet).toBe(a.sheet);
  expect(paint).toHaveBeenCalledTimes(1);
  const gone = vi.spyOn(a.sheet, 'dispose');
  a.giveBack();
  // A material shared by many parts is disposed of many times.
  a.giveBack();
  expect(gone).not.toHaveBeenCalled();
  b.giveBack();
  expect(gone).toHaveBeenCalledTimes(1);
  expect(sheets.names).toEqual([]);
});

it('keeps those used last for the next flight, as far as there is room', () => {
  const sheets = new Sheets(2 * BYTES);
  const worn = ['camel', 'dr1', 'se5a', 'camel'].map((name) => sheets.borrow(name, sheet));
  for (const w of worn) w.giveBack();
  expect(sheets.names).toEqual(['se5a', 'camel']);
  const again = vi.fn(sheet);
  sheets.borrow('camel', again);
  expect(again).not.toHaveBeenCalled();
});
