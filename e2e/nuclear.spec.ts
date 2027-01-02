import { expect, test } from '@playwright/test';
import { open, play, type TestOnline } from './game.ts';
import { ask, player, take } from './players.ts';

test('a Tu-95 drops 100 megatons, and the flash outshines everything unless it is dimmed', async ({
  page,
}) => {
  test.setTimeout(360_000);
  await open(page);
  await page.getByRole('button', { name: 'Quick battle' }).click();
  await page.getByText('Autumn 1961', { exact: true }).click();
  await page.getByText('Tu-95', { exact: true }).click();
  await page.getByText('AN602', { exact: true }).click();
  const power = page.getByRole('group', { name: 'Power of the explosion' });
  await power.getByText('100 Mt', { exact: true }).click();
  await page.getByRole('button', { name: 'Take off' }).click();
  await expect.poll(() => play(page, (g) => g.phase), { timeout: 90_000 }).toBe('flying');
  const carried = await play(page, (g) => {
    g.hold();
    const { planes } = g.session.world;
    for (const p of planes.slice(1)) Object.assign(p, { status: 'gone', lost: true });
    const own = planes[0]!;
    own.flight.position.y = 10_500;
    g.run(0.1);
    g.paint();
    return { ...own.special, bombs: own.bombs };
  });
  expect(carried).toEqual({ weapon: 'an602', kt: 100_000, bombs: 1 });
  await page.keyboard.down('KeyT');
  const falling = await play(page, (g) => {
    g.run(0.5);
    g.paint();
    return g.session.world.bombs.map((b) => b.kt);
  });
  await page.keyboard.up('KeyT');
  expect(falling).toEqual([100_000]);
  const seen = await play(page, (g) => {
    const w = g.session.world;
    // Three minutes under the parachute would take the browser very long.
    const bomb = w.bombs[0]!;
    bomb.at.y = 4300;
    bomb.age = 180;
    for (let i = 0; i < 40 && w.bursts.list.length === 0; i++) g.run(0.5);
    g.paint();
    const flash = { bright: g.stage.glareIn(false), soft: g.stage.glareIn(true) };
    return { flash, bursts: w.bursts.list.map((b) => b.kt) };
  });
  expect(seen.bursts).toEqual([100_000]);
  expect(seen.flash.bright).toBeGreaterThan(0.9);
  expect(seen.flash.soft).toBeLessThan(0.2);
});

test('free flight offers every power an aircraft could carry', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Free flight' }).click();
  await page.getByText('Nuclear bomb', { exact: true }).click();
  await expect(page.getByRole('heading', { name: /Mustang/ })).toBeHidden();
  await page.getByRole('button', { name: 'B61 · 0.3 kt', exact: true }).click();
  const seen = await play(page, (g) => {
    g.run(0.5);
    g.paint();
    const { type, special } = g.session.world.planes[0]!;
    return { type, special };
  });
  expect(seen).toEqual({ type: 'f16a', special: { weapon: 'b61', kt: 0.3 } });
});

test('a founder allows nuclear bombs, and everybody in the room sees the explosion', async ({
  browser,
}) => {
  test.setTimeout(360_000);
  const page = await player(browser, '/?test', 'en');
  await page.getByRole('button', { name: 'Online battle' }).click();
  await page.getByLabel('Your name').fill('Ada');
  await page.getByRole('button', { name: 'Open a room for friends' }).click();
  const rules = page.getByRole('group', { name: 'Nuclear weapons' });
  await expect(rules).toBeHidden();
  await page.getByText('Autumn 1989', { exact: true }).click();
  await expect(page.getByText('B61', { exact: true })).toBeHidden();
  await rules.getByText('Up to 50 kt', { exact: true }).click();
  await page.getByText('NATO', { exact: true }).click();
  await page.getByText('F-16A', { exact: true }).click();
  await page.getByText('B61', { exact: true }).click();
  const power = page.getByRole('group', { name: 'Power of the explosion' });
  await expect(power.getByText('10 kt', { exact: true })).toBeVisible();
  await expect(power.getByText('170 kt', { exact: true })).toBeHidden();
  const code = await ask(page, (g) => g.line.room!.code);
  const guest = await player(browser, `/?test&room=${code}`, 'en');
  await guest.getByLabel('Your name').fill('Bo');
  await guest.getByRole('button', { name: /Join room/ }).click();
  await expect(guest.getByText(/Nuclear weapons: Up to 50 kt/)).toBeVisible();
  await page.getByRole('button', { name: 'Begin the battle' }).click();
  await expect
    .poll(() => ask(page, (g) => g.player()?.plane.special), { timeout: 90_000 })
    .toEqual({ weapon: 'b61', kt: 10 });
  await expect
    .poll(() => ask(guest, (g) => g.player()?.plane.type), { timeout: 90_000 })
    .toBeTruthy();
  await take(page);
  await page.keyboard.down('KeyT');
  const falling = (g: TestOnline) => g.session.bombs.filter((b) => b.kt > 0).length;
  await expect.poll(() => ask(guest, falling)).toBe(1);
  await page.keyboard.up('KeyT');
  // About a minute under the parachute, on the clock of the server.
  for (const p of [page, guest])
    await expect
      .poll(() => ask(p, (g) => g.session.bursts.map((b) => b.kt)), { timeout: 150_000 })
      .toEqual([10]);
});
