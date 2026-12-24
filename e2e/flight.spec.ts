import { expect, test } from '@playwright/test';
import { open, play } from './game.ts';

test('starts a flight from the menu and flies with the keyboard', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Free flight' }).click();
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
  await open(page);
  await page.getByRole('button', { name: 'Free flight' }).click();
  await page.getByRole('button', { name: /Bf 109/ }).click();
  await play(page, (g) => {
    g.aim.turn(0, -1.2);
    g.run(28);
  });
  await expect(page.getByRole('heading', { name: 'Aircraft lost' })).toBeVisible();
  await page.getByRole('button', { name: 'Start again' }).click();
  expect(await play(page, (g) => [g.phase, g.player().plane.flight.position.y > 500])).toEqual([
    'flying',
    true,
  ]);
});

test('speaks Czech and remembers it', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Čeština' }).click();
  await expect(page.getByRole('button', { name: 'Volný let' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Volný let' })).toBeVisible();
});

test('runs by itself when nobody holds the clock', async ({ page }) => {
  await open(page, '/?test=live');
  const time = (): Promise<number> => play(page, (g) => g.session.time);
  const before = await time();
  await expect.poll(time).toBeGreaterThan(before + 0.3);
});
