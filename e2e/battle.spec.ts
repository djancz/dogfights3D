import { expect, test } from '@playwright/test';
import { open, play } from './game.ts';

test('a quick battle can be set up, fought and won', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Quick battle' }).click();
  await page.getByText('Bf 109 E', { exact: true }).click();
  await page.getByRole('group', { name: 'Enemy fighters' }).getByText('1', { exact: true }).click();
  await page.getByRole('button', { name: 'Take off' }).click();
  // Put the enemy in front of the guns and hold the trigger.
  await page.keyboard.down('Space');
  const seen = await play(page, (g) => {
    const w = g.session.world;
    const me = w.planes[0]!;
    const enemy = w.planes.find((p) => p.side !== me.side)!;
    const beside = me.flight.position;
    enemy.flight.position = { x: beside.x, y: beside.y + 1, z: beside.z - 110 };
    enemy.flight.velocity = { ...me.flight.velocity };
    enemy.flight.attitude = { ...me.flight.attitude };
    g.run(2);
    const hits = me.hits;
    enemy.damage.fire = 0.9;
    g.run(8);
    return { type: me.type, hits, status: enemy.status };
  });
  await page.keyboard.up('Space');
  expect(seen.type).toBe('bf109e4');
  expect(seen.hits).toBeGreaterThan(3);
  expect(seen.status).not.toBe('flying');
  await expect(page.getByRole('heading', { name: 'The sky is yours' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Victories/ })).toContainText('1');
});

test('the pilot can jump, which ends the battle', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Quick battle' }).click();
  await page.getByRole('button', { name: 'Take off' }).click();
  await page.keyboard.press('KeyJ', { delay: 0 });
  await page.keyboard.down('KeyJ');
  await play(page, (g) => g.run(7));
  await page.keyboard.up('KeyJ');
  await expect(page.getByRole('heading', { name: 'You were shot down' })).toBeVisible();
});
