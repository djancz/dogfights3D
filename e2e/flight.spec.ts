import { expect, test, type Page } from '@playwright/test';

/** The part of the game the tests use; `?test` puts it on the window. */
interface TestGame {
  phase: string;
  scheme?: string;
  hold(): void;
  run(seconds: number): void;
  paint(): void;
  player(): { plane: { flight: { position: { y: number }; controls: { roll: number } } } };
  aim: { turn(right: number, up: number): void };
}

/** Runs in the page with the clock stopped, so software rendering does not slow the test down. */
const play = <T>(page: Page, script: (game: TestGame) => T): Promise<T> =>
  page.evaluate(`(${script.toString()})(window.__df3d)`) as Promise<T>;

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?test');
  await page.waitForFunction('window.__df3d !== undefined');
  await play(page, (g) => g.hold());
  expect(errors).toEqual([]);
});

test('starts a flight from the menu and flies with the keyboard', async ({ page }) => {
  await page.getByRole('button', { name: /Spitfire/ }).click();
  await expect(page.getByRole('heading', { name: 'Free flight' })).toBeHidden();
  await page.keyboard.down('ArrowRight');
  const roll = await play(page, (g) => {
    g.run(0.6);
    g.paint();
    return g.player().plane.flight.controls.roll;
  });
  await page.keyboard.up('ArrowRight');
  expect(roll).toBeGreaterThan(0.4);
});

test('a crash ends the flight and a new one can start', async ({ page }) => {
  await page.getByRole('button', { name: /Bf 109/ }).click();
  await play(page, (g) => {
    g.aim.turn(0, -1.2);
    g.run(25);
  });
  await expect(page.getByRole('heading', { name: 'Aircraft lost' })).toBeVisible();
  await page.getByRole('button', { name: 'Start again' }).click();
  expect(await play(page, (g) => [g.phase, g.player().plane.flight.position.y > 1000])).toEqual([
    'flying',
    true,
  ]);
});

test('speaks Czech and remembers it', async ({ page }) => {
  await page.getByRole('button', { name: 'Čeština' }).click();
  await expect(page.getByRole('heading', { name: 'Volný let' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Volný let' })).toBeVisible();
});
