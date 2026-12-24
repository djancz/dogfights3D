import { expect, type Page } from '@playwright/test';

interface Vec {
  x: number;
  y: number;
  z: number;
}

export interface TestPlane {
  side: string;
  type: string;
  status: string;
  hits: number;
  damage: { fire: number };
  flight: { position: Vec; velocity: Vec; attitude: object; controls: { roll: number } };
}

/** The part of the game the tests use; `?test` puts it on the window. */
export interface TestGame {
  phase: string;
  hold(): void;
  run(seconds: number): void;
  paint(): void;
  player(): { plane: TestPlane };
  session: { world: { planes: TestPlane[] } };
  aim: { turn(right: number, up: number): void };
}

/** Runs in the page with the clock stopped, so software rendering does not slow the test down. */
export const play = <T>(page: Page, script: (game: TestGame) => T): Promise<T> =>
  page.evaluate(`(${script.toString()})(window.__df3d)`) as Promise<T>;

export async function open(page: Page): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?test');
  await page.waitForFunction('window.__df3d !== undefined');
  await play(page, (g) => g.hold());
  expect(errors).toEqual([]);
}
