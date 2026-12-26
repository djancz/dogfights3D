import { expect, test } from '@playwright/test';
import { open, play } from './game.ts';

test('the fighters of 1918 fly, fire and are drawn from both views', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await page.getByRole('button', { name: 'Quick battle' }).click();
  await page.getByText('Spring 1918', { exact: true }).click();
  for (const name of ['Camel', 'S.E.5a', 'Dr.I', 'Albatros D.Va'])
    await expect(page.getByText(name, { exact: true })).toBeVisible();
  await page.getByText('Dr.I', { exact: true }).click();
  await page.getByRole('button', { name: 'Take off' }).click();
  await expect.poll(() => play(page, (g) => g.phase)).toBe('flying');
  await page.keyboard.down('Space');
  const outside = await play(page, (g) => {
    g.run(1.5);
    g.paint();
    return { type: g.player().plane.type, left: g.player().plane.rounds.reduce((a, b) => a + b) };
  });
  expect(outside.type).toBe('dr1');
  expect(outside.left).toBeLessThan(1000);
  await page.keyboard.press('KeyV');
  await play(page, (g) => {
    g.run(0.5);
    g.paint();
  });
  await page.keyboard.up('Space');
  expect(errors).toEqual([]);
});

test('a mission of 1918 begins over the Somme', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Missions' }).click();
  await page.getByRole('button', { name: /Offensive Patrol/ }).click();
  await expect(page.getByText(/six days old/)).toBeVisible();
  await page.getByRole('button', { name: 'Take off' }).click();
  await expect.poll(() => play(page, (g) => g.phase)).toBe('flying');
  const seen = await play(page, (g) => {
    g.run(4);
    g.paint();
    const { world, run } = g.session;
    return {
      balloons: world.things.filter((t) => t.kind === 'kiteBalloon').length,
      enemies: world.planes.filter((p) => p.type === 'albatros5a').length,
      heard: run!.radio.length,
    };
  });
  expect(seen).toEqual({ balloons: 8, enemies: 3, heard: 1 });
});
