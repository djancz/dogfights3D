import { expect, test } from '@playwright/test';
import { open, play } from './game.ts';

test('a mission leads from the briefing to the account of points', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Missions' }).click();
  await page.getByRole('button', { name: /Morning Patrol/ }).click();
  await expect(page.getByRole('img', { name: /Map/ })).toBeVisible();
  await page.getByText('Hard', { exact: true }).click();
  await page.getByRole('button', { name: 'Take off' }).click();
  const seen = await play(page, (g) => {
    g.run(2.5);
    const { run, world } = g.session;
    const open = run!.goals.map((o) => o.state);
    const scout = world.planes.find((p) => p.group === 'scout')!;
    scout.flight.health.leftWing = 0;
    g.run(0.5);
    return { open, radio: run!.radio.length, goals: run!.goals.map((o) => o.state) };
  });
  expect(seen).toEqual({ open: ['open', 'open'], radio: 2, goals: ['done', 'done'] });
  // It is won, so the player may end it right here.
  await page.keyboard.press('Enter');
  await play(page, (g) => g.run(0.1));
  await expect(page.getByRole('heading', { name: 'Mission accomplished' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Points/ })).toContainText('1760');
  await page.getByRole('button', { name: 'Missions' }).click();
  await expect(page.getByRole('button', { name: /The Big Raid/ })).toBeVisible();
});

test('a mission may begin on the airfield, and speaks Czech', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Čeština' }).click();
  await page.getByRole('button', { name: 'Mise' }).click();
  await page.getByRole('button', { name: /Vlak do Calais/ }).click();
  await expect(page.getByText('19. srpna 1944')).toBeVisible();
  await page.getByText('Na letišti', { exact: true }).click();
  await page.getByRole('button', { name: 'Vzlétnout' }).click();
  const seen = await play(page, (g) => {
    g.run(1);
    g.paint();
    const { run, world } = g.session;
    return {
      stage: run!.stage,
      grounded: g.player().plane.grounded,
      enemies: world.planes.filter((p) => p.side === 'axis').length,
      trains: world.things.filter((t) => t.kind === 'locomotive').length,
    };
  });
  expect(seen).toEqual({ stage: 'opening', grounded: true, enemies: 0, trains: 0 });
});
