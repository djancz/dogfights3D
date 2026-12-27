import { expect, test } from '@playwright/test';
import { open, play } from './game.ts';

const PAGES = 'Career,Missions,Quick battle,Online battle,Free flight,App and offline'.split(',');

/** These run at the size of a phone, once in the engine of an iPhone and once in that of Android. */
test.beforeEach(async ({ page }) => {
  // Somebody who has chosen nothing yet.
  await page.addInitScript(() => (localStorage['df3d-settings'] ??= '{}'));
});

test('a phone begins with a picture of its own, and every page fits its width', async ({
  page,
}) => {
  await open(page);
  expect(await play(page, (g) => [g.settings.quality, g.stage.quality.id])).toEqual([
    'phone',
    'phone',
  ]);
  const back = page.getByRole('button', { name: 'Back', exact: true });
  for (const name of PAGES) {
    await page.getByRole('button', { name, exact: true }).tap();
    await expect(back).toBeAttached();
    const wide = await page.evaluate(() =>
      [...document.querySelectorAll('.panel, .panel *')].filter((e) => {
        const { left, right, width } = e.getBoundingClientRect();
        return width > 0 && (right > innerWidth + 1 || left < -1);
      }),
    );
    expect(wide, name).toEqual([]);
    await back.tap();
  }
  await page.getByRole('button', { name: 'Controls' }).tap();
  await page.getByText('Medium', { exact: true }).tap();
  expect(await play(page, (g) => g.stage.quality.id)).toBe('medium');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Career' })).toBeVisible();
  expect(await play(page, (g) => g.settings.quality)).toBe('medium');
});

test('a flight waits while the player is in another program', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Free flight' }).tap();
  await page.getByRole('button', { name: /Spitfire/ }).tap();
  await expect.poll(() => play(page, (g) => g.phase)).toBe('flying');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await play(page, (g) => g.phase)).toBe('paused');
  await page.getByRole('button', { name: 'Continue' }).tap();
  expect(await play(page, (g) => g.phase)).toBe('flying');
});

test('the measurement stops where a phone has had enough', async ({ page }) => {
  await open(page);
  // The clock stands still: no frame is drawn, which looks like a very slow graphics card.
  await play(page, (g) => g.bench(5, 5));
  await expect(page.getByRole('row', { name: /^Phone/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /^Low/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /^Medium/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Main menu' })).toBeInViewport({ ratio: 1 });
  expect(await play(page, (g) => g.stage.quality.id)).toBe('phone');
});

test('a browser that ran out of memory tells how far the measurement came', async ({ page }) => {
  await page.addInitScript(() => {
    const row = { quality: 'phone', mean: 41, low: 30, scenes: [40, 39, 44], work: 6.5 };
    const rows = [{ ...row, pixels: '1266 × 585' }];
    sessionStorage['told'] ??= localStorage['df3d-bench'] = JSON.stringify({ rows, next: 'low' });
  });
  await page.goto('/?test&bench');
  await expect(page.getByText('The browser gave up at the level Low')).toBeVisible();
  await expect(page.getByRole('row', { name: /^Phone.* 41 30 6\.5 ms/ })).toBeVisible();
  expect(await page.evaluate(() => localStorage['df3d-bench'])).toBeUndefined();
});
