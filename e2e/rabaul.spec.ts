import { expect, test } from '@playwright/test';
import { open, play } from './game.ts';

// Both load a large map, and a busy computer draws it in software.
test.setTimeout(240_000);

test('a Japanese mission ends beyond the edge of the map', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Career' }).click();
  await page.getByRole('button', { name: /Imperial Japanese Navy/ }).click();
  await page.getByLabel('Your name').fill('Novák');
  await page.getByRole('button', { name: 'Join the squadron' }).click();
  await expect(page.getByRole('heading', { name: 'Shoi Novák' })).toBeVisible();
  await page.getByRole('button', { name: /A Thousand Kilometres/ }).click();
  await expect(page.getByLabel('Number two')).toBeVisible();
  // There is no strip to begin on.
  await expect(page.getByText('On the airfield', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Take off' }).click();
  await expect.poll(() => play(page, (g) => g.phase), { timeout: 60_000 }).toBe('flying');
  const won = await play(page, (g) => {
    g.run(1);
    for (const p of g.session.world.planes) if (p.group === 'bombers') p.bombs = 0;
    g.player().plane.victories = 1;
    g.run(4);
    const { stage } = g.session.run!;
    // Nearly home: the edge lies in the north.
    const { ground } = g.session;
    g.player().plane.flight.position = { x: 0, y: 3000, z: -ground.halfDepth * 0.96 };
    g.run(1);
    g.paint();
    return { stage, map: ground.map, phase: g.phase };
  });
  expect(won).toEqual({ stage: 'return', map: 'guadalcanal', phase: 'flying' });
  await play(page, (g) => g.run(6));
  await expect(page.getByRole('heading', { name: 'Mission accomplished' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Way home/ })).toContainText('+100');

  await page.getByRole('button', { name: 'Back to the squadron' }).click();
  await expect(page.getByRole('button', { name: /From the Deck of the Shokaku/ })).toContainText(
    'Mission 2 of 5',
  );
});

test('a mission begins on the deck of a carrier under way', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Missions' }).click();
  await page.getByRole('button', { name: /From the Deck of the Shokaku/ }).click();
  await page.getByRole('button', { name: 'Take off' }).click();
  await expect.poll(() => play(page, (g) => g.phase), { timeout: 60_000 }).toBe('flying');
  const deck = await play(page, (g) => {
    g.run(1);
    g.paint();
    const { grounded, flight, type } = g.player().plane;
    return { grounded, type, high: flight.position.y > 12, map: g.session.ground.map };
  });
  expect(deck).toEqual({ grounded: true, type: 'a6m2', high: true, map: 'stewart' });
});
