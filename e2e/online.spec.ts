import { expect, test, type Browser, type Page } from '@playwright/test';
import { open } from './game.ts';
import type { TestGame, TestOnline } from './game.ts';

/** A player of his own, whose battle runs in real time but is not drawn. */
async function player(browser: Browser, address: string, locale: string): Promise<Page> {
  const context = await browser.newContext({ locale });
  const page = await context.newPage();
  await open(page, address);
  await page.evaluate(() => {
    const g = (window as unknown as { __df3d: TestOnline }).__df3d;
    let last = performance.now();
    setInterval(() => {
      const now = performance.now();
      const dt = Math.min(1, (now - last) / 1000);
      last = now;
      if (g.session?.online) g.run(dt);
    }, 25);
  });
  return page;
}

const ask = <T>(page: Page, script: (game: TestOnline) => T): Promise<T> =>
  page.evaluate(`(${script.toString()})(window.__df3d)`) as Promise<T>;

test('two players meet through a link, one shoots the other down, and he flies again', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const ada = await player(browser, '/?test', 'cs-CZ');
  await ada.getByRole('button', { name: 'Online bitva' }).click();
  await ada.getByLabel('Tvoje jméno').fill('Ada');
  await ada.getByRole('button', { name: 'Založit místnost pro přátele' }).click();
  await ada.getByText('Každý proti každému', { exact: true }).click();
  await ada
    .getByRole('group', { name: 'Letadel ve vzduchu' })
    .getByText('2', { exact: true })
    .click();
  await ada
    .getByRole('group', { name: 'Boti na volných místech' })
    .getByText('Žádní', { exact: true })
    .click();
  const link = await ada.getByLabel('Pošli tuhle adresu přátelům').inputValue();

  const bo = await player(browser, `/?test&room=${new URL(link).searchParams.get('room')}`, 'en');
  await bo.getByLabel('Your name').fill('Bo');
  await bo.getByRole('button', { name: /Join room/ }).click();
  await expect(bo.getByText('Ada begins the battle')).toBeVisible();
  await expect(ada.getByRole('listitem').filter({ hasText: 'Bo' })).toBeVisible();
  await ada.getByRole('button', { name: 'Začít bitvu' }).click();
  for (const p of [ada, bo])
    await expect.poll(() => ask(p, (g) => g.session.views().length)).toBe(2);
  // Without a click the mouse may stay with the browser, and the game offers the controls.
  const take = async (p: Page): Promise<void> => {
    await p.waitForTimeout(600);
    if ((await ask(p, (g) => g.phase)) === 'paused')
      await p.getByRole('button', { name: /Take the controls|Převzít řízení/ }).click();
  };
  await Promise.all([take(ada), take(bo)]);
  expect(await ask(bo, (g) => g.session.views().map((v) => v.plane.name))).toEqual(
    expect.arrayContaining(['Ada', 'Bo']),
  );

  // Bo glides straight on; Ada points the nose at him, and shoots when he is near.
  await bo.keyboard.down('KeyS');
  await ada.evaluate(() => {
    const g = (window as unknown as { __df3d: TestOnline }).__df3d;
    const press = (down: boolean): boolean =>
      window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: 'Space' }));
    setInterval(() => {
      const own = g.player()?.plane;
      const other = g.session.views().find((v) => v.plane.id !== g.session.playerId)?.plane;
      if (!own || !other || other.status !== 'flying') return;
      const [p, q, v, w] = [
        own.flight.position,
        other.flight.position,
        own.flight.velocity,
        other.flight.velocity,
      ];
      const away = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
      press(away < 320);
      const time = away / 700;
      const x = q.x - p.x + (w.x - v.x) * time;
      const y = q.y - p.y + (w.y - v.y) * time;
      const z = q.z - p.z + (w.z - v.z) * time;
      const yaw = -Math.atan2(x, -z) / 2;
      const pitch = Math.atan2(y, Math.hypot(x, z)) / 2;
      g.aim.reset({
        x: Math.cos(yaw) * Math.sin(pitch),
        y: Math.sin(yaw) * Math.cos(pitch),
        z: -Math.sin(yaw) * Math.sin(pitch),
        w: Math.cos(yaw) * Math.cos(pitch),
      });
    }, 25);
  });
  await expect(bo.getByRole('heading', { name: 'Next flight' })).toBeVisible({ timeout: 150_000 });
  await expect.poll(() => ask(ada, (g) => g.session.online?.seat?.victories)).toBe(1);
  expect(await ask(bo, (g) => g.session.online?.seat?.losses)).toBe(1);
  await expect(bo.getByRole('row', { name: /Ada/ })).toContainText('1');

  await bo.getByRole('button', { name: 'Fly again' }).click();
  await expect.poll(() => ask(bo, (g) => g.session.online?.flying)).toBe(true);

  // The founder ends the battle, and both are back in the room.
  await ada.keyboard.press('Escape');
  await ada.getByRole('button', { name: 'Ukončit bitvu pro všechny' }).click();
  await expect(bo.getByRole('heading', { name: /^Room/ })).toBeVisible();
  await expect(ada.getByRole('button', { name: 'Začít bitvu' })).toBeVisible();
});

test('a wrong code and a bad name are explained', async ({ page }) => {
  await open(page, '/?test&room=ZZZZZ');
  await page.getByLabel('Your name').fill('<b>');
  await expect(page.getByRole('button', { name: 'Join room ZZZZZ' })).toBeDisabled();
  await page.getByLabel('Your name').fill('Cy');
  await page.getByRole('button', { name: 'Join room ZZZZZ' }).click();
  await expect(page.getByRole('alert')).toContainText('There is no room with this code');
  expect(
    await page.evaluate(() => (window as unknown as { __df3d: TestGame }).__df3d.line.room),
  ).toBe(null);
});
