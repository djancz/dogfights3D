import { expect, test, type Browser, type Page } from '@playwright/test';
import { open, ready } from './game.ts';
import type { TestGame, TestOnline } from './game.ts';

/** A player of his own, whose battle runs in real time but is not drawn. */
async function player(browser: Browser, address: string, locale: string): Promise<Page> {
  const context = await browser.newContext({ locale });
  const page = await context.newPage();
  await open(page, address);
  await letRun(page);
  return page;
}

async function reload(page: Page): Promise<void> {
  await page.reload();
  await ready(page, ['menu', 'flying', 'paused']);
  await letRun(page);
}

const letRun = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const g = (window as unknown as { __df3d: TestOnline }).__df3d;
    let last = performance.now();
    setInterval(() => {
      const now = performance.now();
      const dt = Math.min(1, (now - last) / 1000);
      last = now;
      if (g.session?.online) g.run(dt);
    }, 25);
  });

const ask = <T>(page: Page, script: (game: TestOnline) => T): Promise<T> =>
  page.evaluate(`(${script.toString()})(window.__df3d)`) as Promise<T>;

/** Without a click the mouse may stay with the browser, and the game offers the controls. */
async function take(p: Page): Promise<void> {
  await p.waitForTimeout(600);
  if ((await ask(p, (g) => g.phase)) === 'paused')
    await p.getByRole('button', { name: /Take the controls|Převzít řízení/ }).click();
}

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
  const link = await ada.getByLabel(/Pošli přátelům tuhle adresu/).inputValue();

  const bo = await player(browser, `/?test&room=${new URL(link).searchParams.get('room')}`, 'en');
  await bo.getByLabel('Your name').fill('Bo');
  await bo.getByRole('button', { name: /Join room/ }).click();
  await expect(bo.getByText('Ada begins the battle')).toBeVisible();
  await expect(ada.getByRole('listitem').filter({ hasText: 'Bo' })).toBeVisible();
  await ada.getByRole('button', { name: 'Začít bitvu' }).click();
  for (const p of [ada, bo])
    await expect.poll(() => ask(p, (g) => g.session.views().length)).toBe(2);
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

test('two players fly a mission together, and one takes over the aircraft of a bot', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const ada = await player(browser, '/?test', 'en');
  await ada.getByRole('button', { name: 'Online battle' }).click();
  await ada.getByLabel('Your name').fill('Ada');
  await ada.getByRole('button', { name: 'Open a room for friends' }).click();
  await ada.getByText('Mission together', { exact: true }).click();
  await ada.getByText('6 The Big Raid', { exact: true }).click();
  await expect(ada.getByText(/4 pilots fly it together/)).toBeVisible();
  const code = await ask(ada, (g) => g.line.room!.code);

  const bo = await player(browser, `/?test&room=${code}`, 'cs-CZ');
  await bo.getByLabel('Tvoje jméno').fill('Bo');
  await bo.getByRole('button', { name: /Vstoupit do místnosti/ }).click();
  await expect(bo.getByText('Rozbij svaz', { exact: true })).toBeVisible();
  await ada.getByRole('button', { name: 'Begin the battle' }).click();
  for (const p of [ada, bo]) {
    await expect.poll(() => ask(p, (g) => g.session.story?.goals.length)).toBe(2);
    await take(p);
  }
  const crew = (p: Page): Promise<string[]> =>
    ask(p, (g) =>
      g.session
        .views()
        .filter((v) => ['player', 'wing'].includes(v.plane.group))
        .map((v) => `${v.plane.group} ${v.plane.name}`)
        .sort(),
    );
  expect(await crew(bo)).toEqual(['player Ada', 'player Bo', 'wing Spitfire', 'wing Spitfire']);

  // Bo jumps, and flies on in the place of a bot.
  const first = await ask(bo, (g) => g.session.playerId);
  await bo.keyboard.down('KeyJ');
  await expect(bo.getByRole('heading', { name: 'Tvoje letadlo je ztracené' })).toBeVisible();
  await bo.keyboard.up('KeyJ');
  await bo.getByRole('button', { name: 'Převzít letadlo' }).click();
  await expect.poll(() => ask(bo, (g) => g.session.online?.flying)).toBe(true);
  expect(await ask(bo, (g) => g.session.playerId)).not.toBe(first);
  await expect.poll(() => ask(ada, (g) => g.session.online?.table?.seats[1]?.losses)).toBe(1);
  expect(await ask(ada, (g) => g.session.story?.outcome)).toBeNull();
});

test('attack and defence shows each side what it has to do', async ({ browser }) => {
  test.setTimeout(240_000);
  const page = await player(browser, '/?test', 'en');
  await page.getByRole('button', { name: 'Online battle' }).click();
  await page.getByLabel('Your name').fill('Ada');
  await page.getByRole('button', { name: 'Open a room for friends' }).click();
  await page.getByText('Attack and defence', { exact: true }).click();
  await page.getByText('The site in the woods (1944)', { exact: true }).click();
  await page.getByText('RAF (attacks)', { exact: true }).click();
  await page.getByText('Guns and bombs', { exact: true }).click();
  await page.getByRole('button', { name: 'Begin the battle' }).click();
  await expect.poll(() => ask(page, (g) => g.player()?.plane.bombs)).toBe(2);
  const seen = await ask(page, (g) => ({
    team: g.session.online?.seat?.team,
    type: g.player()?.plane.type,
    stock: g.session.online?.table?.stock.length,
    goals: g.session.story?.goals.map((o) => [o.team, o.guards, o.now]),
  }));
  expect(seen).toEqual({
    team: 1,
    type: 'mustang3',
    stock: 2,
    goals: [
      [1, false, 0],
      [2, true, 0],
    ],
  });
});

test('in 1942 the teams meet over Guadalcanal, where only one of them has airfields', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const page = await player(browser, '/?test', 'en');
  await page.getByRole('button', { name: 'Online battle' }).click();
  await page.getByLabel('Your name').fill('Ada');
  await page.getByRole('button', { name: 'Open a room for friends' }).click();
  await page.getByText('Autumn 1942', { exact: true }).click();
  await page.getByText('Marine Corps', { exact: true }).click();
  await expect(page.getByText('On the airfield', { exact: true })).toBeVisible();
  await page.getByText('Japanese Navy', { exact: true }).click();
  await expect(page.getByText('On the airfield', { exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Begin the battle' }).click();
  await expect
    .poll(() => ask(page, (g) => g.player()?.plane.type), { timeout: 90_000 })
    .toBe('a6m2');
  const seen = await ask(page, (g) => ({
    team: g.session.online?.seat?.team,
    map: g.session.ground.map,
    types: [...new Set(g.session.views().map((v) => v.plane.type))].sort(),
  }));
  expect(seen).toEqual({ team: 2, map: 'guadalcanal', types: ['a6m2', 'f4f4'] });
});

test('a Dauntless with its bomb and its gunner joins the attack on the transports', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const page = await player(browser, '/?test', 'en');
  await page.getByRole('button', { name: 'Online battle' }).click();
  await page.getByLabel('Your name').fill('Ada');
  await page.getByRole('button', { name: 'Open a room for friends' }).click();
  await page.getByText('Attack and defence', { exact: true }).click();
  await page.getByText('The transports (1942)', { exact: true }).click();
  await page.getByText('Marine Corps (attacks)', { exact: true }).click();
  await page.getByText('Dauntless', { exact: true }).click();
  await page.getByRole('button', { name: 'Begin the battle' }).click();
  await expect
    .poll(() => ask(page, (g) => g.player()?.plane.type), { timeout: 90_000 })
    .toBe('sbd3');
  await expect.poll(() => ask(page, (g) => g.player()?.plane.bombs)).toBe(1);
  await take(page);
  // The server hears the key, and the brakes open here at the same time.
  await page.keyboard.press('KeyB');
  await expect.poll(() => ask(page, (g) => g.player()?.plane.flight.airBrakes)).toBe(1);
  const seen = await ask(page, (g) => ({
    map: g.session.ground.map,
    goals: g.session.story?.goals.map((o) => [o.team, o.guards]),
    types: [...new Set(g.session.views().map((v) => v.plane.type))].sort(),
  }));
  expect(seen).toEqual({
    map: 'guadalcanal',
    goals: [
      [1, false],
      [2, true],
    ],
    types: ['a6m2', 'f4f4', 'sbd3'],
  });
});

test('a battle of the carriers begins on the deck', async ({ browser }) => {
  test.setTimeout(240_000);
  const page = await player(browser, '/?test', 'en');
  await page.getByRole('button', { name: 'Online battle' }).click();
  await page.getByLabel('Your name').fill('Ada');
  await page.getByRole('button', { name: 'Open a room for friends' }).click();
  await page.getByText('Battle of the carriers', { exact: true }).click();
  await page.getByText('US Navy', { exact: true }).click();
  await page.getByText('Avenger', { exact: true }).click();
  await page.getByText('On the deck of the carrier', { exact: true }).click();
  await page.getByRole('button', { name: 'Begin the battle' }).click();
  await expect
    .poll(() => ask(page, (g) => g.player()?.plane.type), { timeout: 90_000 })
    .toBe('tbf1');
  const seen = await ask(page, (g) => ({
    map: g.session.ground.map,
    bombs: g.player()!.plane.bombs,
    grounded: g.player()!.plane.grounded,
    goals: g.session.story?.goals.map((o) => [o.team, o.guards]),
    types: [...new Set(g.session.views().map((v) => v.plane.type))].sort(),
  }));
  expect(seen).toEqual({
    map: 'stewart',
    bombs: 1,
    grounded: true,
    goals: [
      [1, false],
      [1, true],
      [2, false],
      [2, true],
    ],
    types: ['a6m2', 'b5n2', 'd3a1', 'f4f4', 'sbd3', 'tbf1'],
  });
  // The ship sails on, and the aircraft on its deck with it.
  await page.waitForTimeout(4000);
  expect(await ask(page, (g) => g.player()!.plane.flight.position.y)).toBeGreaterThan(17);
});

test('a public room is found in the list, and its founder may send somebody away', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const ada = await player(browser, '/?test', 'en');
  await ada.getByRole('button', { name: 'Online battle' }).click();
  await expect(ada.getByRole('heading', { name: 'Public rooms' })).toBeVisible();
  await ada.getByLabel('Your name').fill('Ada');
  await ada.getByRole('button', { name: 'Open a room for friends' }).click();
  await expect(ada.getByRole('heading', { name: /^Room .+ \d+$/ })).toBeVisible();
  const name = await ask(ada, (g) => g.line.room!.name);

  // Nobody sees the room before it is meant for everybody.
  const bo = await player(browser, '/?test', 'cs-CZ');
  await bo.getByRole('button', { name: 'Online bitva' }).click();
  await bo.getByLabel('Tvoje jméno').fill('Bo');
  const entry = bo.getByRole('button', { name: new RegExp(`^${name} `) });
  await expect(entry).toHaveCount(0);
  await ada.getByText('Anybody, from the public list', { exact: true }).click();
  await expect(entry).toContainText('1 z 8');
  await expect(entry).toContainText('Připravuje se');
  await entry.click();
  await expect(bo.getByText('Bitvu začne Ada')).toBeVisible();

  await ada.getByRole('button', { name: 'Send away Bo' }).click();
  await ada.getByRole('button', { name: 'Really send away? Bo' }).click();
  await expect(bo.getByRole('alert')).toContainText('Z téhle místnosti tě vyhodili');
  await expect(ada.getByRole('listitem').filter({ hasText: 'Bo' })).toHaveCount(0);
});

test('whoever loses the connection comes back to the same aircraft', async ({ browser }) => {
  test.setTimeout(240_000);
  const page = await player(browser, '/?test', 'en');
  await page.getByRole('button', { name: 'Online battle' }).click();
  await page.getByLabel('Your name').fill('Ada');
  await page.getByRole('button', { name: 'Open a room for friends' }).click();
  await page.getByRole('button', { name: 'Begin the battle' }).click();
  await expect.poll(() => ask(page, (g) => g.session.online?.flying)).toBe(true);
  await take(page);
  const before = await ask(page, (g) => [g.line.id, g.session.online!.seatId, g.session.playerId]);
  const place = (): Promise<unknown> =>
    ask(page, (g) =>
      g.session.online?.flying && !g.line.returning
        ? [g.line.id, g.session.online.seatId, g.session.playerId]
        : null,
    );

  // The line breaks. The battle stays on the screen, and goes on as soon as the way back is found.
  const phase = await ask(page, (g) => {
    g.line.socket.close();
    return new Promise((resolve) => setTimeout(() => resolve([g.phase, g.line.returning]), 100));
  });
  expect(phase).toEqual(['flying', true]);
  await expect.poll(place).toEqual(before);

  // The page is loaded again.
  await reload(page);
  await expect.poll(place).toEqual(before);
  expect(await ask(page, (g) => g.line.room!.members.map((m) => [m.name, m.away]))).toEqual([
    ['Ada', false],
  ]);

  // Whoever leaves on purpose is not brought back.
  if ((await ask(page, (g) => g.phase)) === 'flying') await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Leave the battle' }).click();
  await expect(page.getByRole('heading', { name: 'Online battle' })).toBeVisible();
  await reload(page);
  await page.waitForTimeout(1500);
  expect(await ask(page, (g) => g.line.room)).toBeNull();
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
