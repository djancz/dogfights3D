import { expect, test } from '@playwright/test';
import { open, play, ready } from './game.ts';

test('a career goes on after a lost flight, a won one, and a reload', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Career' }).click();
  await page.getByRole('button', { name: /Over the Strait/ }).click();
  await expect(page.getByRole('button', { name: 'Join the squadron' })).toBeDisabled();
  await page.getByLabel('Your name').fill('Novák');
  await page.getByRole('button', { name: 'Join the squadron' }).click();
  await expect(page.getByRole('heading', { name: 'Pilot Officer Novák' })).toBeVisible();
  // Twelve pilots and the line above them.
  const squadron = page.getByRole('table', { name: 'Squadron' });
  await expect(squadron.getByRole('row')).toHaveCount(13);

  await page.getByRole('button', { name: /Morning Patrol/ }).click();
  const choice = page.getByLabel('Blue Two');
  await choice.selectOption({ index: 11 });
  const mate = (await choice.inputValue()).trim();
  await page.getByRole('button', { name: 'Take off' }).click();
  const wing = await play(page, (g) => {
    g.run(0.5);
    g.player().plane.flight.health.leftWing = 0;
    g.run(9);
    return g.session.world.planes.filter((p) => p.group === 'wing').map((p) => p.name);
  });
  expect(wing).toEqual([mate]);
  await expect(page.getByText('This flight does not count.')).toBeVisible();

  await page.getByRole('button', { name: 'Fly it again' }).click();
  await play(page, (g) => {
    g.run(1);
    for (const p of g.session.world.planes) if (p.group === 'scout') p.flight.health.leftWing = 0;
    g.run(1);
  });
  // What has been won is not thrown away: to start again leads to the account as well.
  await page.keyboard.press('r');
  await play(page, (g) => g.run(0.1));
  await expect(page.getByRole('heading', { name: 'Mission accomplished' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fly it again' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to the squadron' }).click();
  await expect(page.getByRole('button', { name: /Convoy/ })).toBeVisible();

  await page.reload();
  await ready(page);
  await page.getByRole('button', { name: 'Čeština' }).click();
  await page.getByRole('button', { name: 'Kariéra' }).click();
  // The list of careers knows how far each one is.
  const strait = page.getByRole('button', { name: /Nad průlivem/ });
  await expect(strait).toContainText('Splněné mise: 1 z 10');
  await strait.click();
  await expect(page.getByRole('button', { name: /Konvoj/ })).toContainText('Mise 2 z 10');
  await expect(page.getByRole('table', { name: 'Deník letů' })).toContainText('Ranní hlídka');
  await expect(
    page.getByRole('table', { name: 'Letka' }).getByRole('row', { name: mate }),
  ).toContainText('1');

  // A new career asks first, and leaves the old one alone until it begins.
  await page.getByRole('button', { name: 'Začít novou kariéru' }).click();
  await page.getByRole('button', { name: 'Nechat si tuhle' }).click();
  await expect(page.getByRole('button', { name: /Konvoj/ })).toBeVisible();

  // Another campaign has a career of its own.
  await page.getByRole('button', { name: 'Zpět' }).click();
  await page.getByRole('button', { name: /německé letectvo/ }).click();
  await page.getByLabel('Tvoje jméno').fill('Vogt');
  await page.getByRole('button', { name: 'Nastoupit k letce' }).click();
  await expect(page.getByRole('heading', { name: 'Leutnant Vogt' })).toBeVisible();
  await page.getByRole('button', { name: /Dělostřelecký letec/ }).click();
  await expect(page.getByLabel('Dvojka')).toBeVisible();
  await page.reload();
  await ready(page);
  await page.getByRole('button', { name: 'Kariéra' }).click();
  await expect(page.getByRole('button', { name: /Nad průlivem/ })).toContainText('Novák');
  await expect(page.getByRole('button', { name: /německé letectvo/ })).toContainText('Vogt');
});

test('the marines on Guadalcanal have a career of their own', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Career' }).click();
  await page.getByRole('button', { name: /United States Marines/ }).click();
  await page.getByLabel('Your name').fill('Novák');
  await page.getByRole('button', { name: 'Join the squadron' }).click();
  await expect(page.getByRole('heading', { name: 'Second Lieutenant Novák' })).toBeVisible();
  await page.getByRole('button', { name: /The First Patrol/ }).click();
  await page.getByRole('button', { name: 'Take off' }).click();
  await expect.poll(() => play(page, (g) => g.phase), { timeout: 60_000 }).not.toBe('loading');
  const seen = await play(page, (g) => {
    g.run(1);
    g.player().plane.victories = 1;
    g.run(0.5);
    const { ground, world } = g.session;
    return { map: ground.map, types: world.planes.map((p) => p.type) };
  });
  expect(seen.map).toBe('guadalcanal');
  expect(new Set(seen.types)).toEqual(new Set(['f4f4', 'a6m2']));
  await page.keyboard.press('Enter');
  await play(page, (g) => g.run(0.1));
  await expect(page.getByRole('heading', { name: 'Mission accomplished' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to the squadron' }).click();
  await expect(page.getByRole('button', { name: /Fighters from the Ryujo/ })).toContainText(
    'Mission 2 of 8',
  );
  // The career over the Strait has not begun with it.
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('button', { name: /Over the Strait/ })).toContainText('Not begun');
});
