import { expect, test, type Page } from '@playwright/test';
import { Finger } from './fingers.ts';
import { open, play, ready } from './game.ts';
import { ask, chase, letRun, player, take } from './players.ts';

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true });
const lever = (page: Page) => page.getByRole('slider', { name: 'Throttle' });
/** Lets game time pass and draws, so that the buttons follow. */
const pass = (page: Page, seconds: number): Promise<void> =>
  page.evaluate(`window.__df3d.run(${seconds}); window.__df3d.paint()`);

async function fly(page: Page): Promise<void> {
  await open(page);
  await page.getByRole('button', { name: 'Free flight' }).tap();
  await page.getByRole('button', { name: /Spitfire/ }).tap();
  await pass(page, 0.1);
}

test('fingers take off from an airfield and land there again', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Free flight' }).tap();
  await page.getByText('On the airfield', { exact: true }).tap();
  await page.getByRole('button', { name: /Spitfire/ }).tap();
  await pass(page, 0.1);
  // On the ground there is nothing to do with the wheels.
  await expect(button(page, 'Undercarriage')).toBeHidden();
  const thumb = await new Finger(page).down(lever(page));
  await thumb.move(0, -90);
  await pass(page, 0.1);
  await thumb.up();
  await pass(page, 17);
  const up = await play(page, (g) => {
    const { grounded, flight } = g.player().plane;
    return { grounded, throttle: flight.throttle, height: flight.touch.clearance };
  });
  expect(up).toMatchObject({ grounded: false, throttle: 1 });
  expect(up.height).toBeGreaterThan(8);
  await expect(button(page, 'Undercarriage')).toHaveAttribute('aria-pressed', 'true');
  await thumb.tap(button(page, 'Undercarriage'));
  await pass(page, 7);
  expect(await play(page, (g) => g.player().plane.flight.gear)).toBe(0);

  // The last part of the approach, as in the test with the keyboard.
  await thumb.down(lever(page));
  await thumb.move(0, 108);
  await pass(page, 0.1);
  await thumb.up();
  await play(page, (g) => {
    const f = g.session.ground.fields[0]!;
    const sin = Math.sin(f.heading);
    const cos = Math.cos(f.heading);
    const s = g.player().plane.flight;
    s.position = { x: f.x - 330 * sin, y: f.y + 330 * 0.0145 + 11, z: f.z + 330 * cos };
    s.velocity = { x: 44 * sin, y: -2, z: -44 * cos };
    g.paint();
  });
  await thumb.tap(button(page, 'Undercarriage'));
  await thumb.tap(button(page, 'Flaps'));
  await play(page, (g) => {
    const s = g.player().plane.flight;
    s.gear = s.flaps = 1;
  });
  await pass(page, 45);
  const down = await play(page, (g) => {
    const { grounded, status, still, flight } = g.player().plane;
    return { grounded, status, still, legs: flight.health.legs };
  });
  expect(down).toMatchObject({ grounded: true, status: 'flying', legs: [1, 1] });
  expect(down.still).toBeGreaterThan(3);
});

test('one thumb steers while the other one shoots an enemy down', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Quick battle' }).tap();
  await page.getByRole('group', { name: 'Enemy fighters' }).getByText('1', { exact: true }).tap();
  await page.getByRole('button', { name: 'Take off' }).tap();
  await pass(page, 0.1);
  const before = await play(page, (g) => g.aim.direction());
  const left = await new Finger(page, 1).down({ x: 150, y: 250 });
  const right = await new Finger(page, 2).down(button(page, 'Fire'));
  await left.move(12, 0);
  await pass(page, 0.05);
  const after = await play(page, (g) => g.aim.direction());
  expect(before.x * after.z - before.z * after.x).not.toBeCloseTo(0, 3);
  const seen = await play(page, (g) => {
    const w = g.session.world;
    const me = w.planes[0]!;
    const enemy = w.planes.find((p) => p.side !== me.side)!;
    g.aim.reset(me.flight.attitude);
    const beside = me.flight.position;
    enemy.flight.position = { x: beside.x, y: beside.y + 1, z: beside.z - 110 };
    enemy.flight.velocity = { ...me.flight.velocity };
    enemy.flight.attitude = { ...me.flight.attitude };
    g.run(2);
    const hits = me.hits;
    enemy.damage.fire = 0.9;
    g.run(8);
    return { hits, status: enemy.status };
  });
  await right.up();
  expect(seen.hits).toBeGreaterThan(3);
  expect(seen.status).not.toBe('flying');
  await expect(page.getByRole('heading', { name: 'The sky is yours' })).toBeVisible();
  await expect(button(page, 'Fire')).toBeHidden();
});

test('the aim stays with a target that crosses, and the guns can fire by themselves', async ({
  page,
}) => {
  await open(page);
  await page.getByRole('button', { name: 'Controls' }).tap();
  await page.getByText('Fire by itself when the nose points at the target').tap();
  await page.getByRole('button', { name: 'Back', exact: true }).tap();
  await page.getByRole('button', { name: 'Quick battle' }).tap();
  await page.getByRole('group', { name: 'Enemy fighters' }).getByText('1', { exact: true }).tap();
  await page.getByRole('button', { name: 'Take off' }).tap();
  await pass(page, 0.1);
  const seen = await play(page, (g) => {
    const w = g.session.world;
    const me = w.planes[0]!;
    const enemy = w.planes.find((p) => p.side !== me.side)!;
    /** Puts him so many metres ahead on the same way, drifting to the right. */
    const ahead = (drift: number): void => {
      const { position: at, velocity: v } = me.flight;
      const l = Math.hypot(v.x, v.z);
      const [x, z] = [v.x / l, v.z / l];
      enemy.flight.position = { x: at.x + x * 250, y: at.y + (v.y / l) * 250, z: at.z + z * 250 };
      enemy.flight.velocity = { x: v.x - z * drift, y: v.y, z: v.z + x * drift };
      enemy.flight.attitude = { ...me.flight.attitude };
      g.aim.reset(me.flight.attitude);
      g.paint();
    };
    const follow = (): number => {
      const before = g.aim.direction();
      for (let i = 0; i < 24; i++) {
        g.run(1 / 30);
        g.paint();
      }
      const after = g.aim.direction();
      return Math.acos(before.x * after.x + before.y * after.y + before.z * after.z);
    };
    ahead(30);
    const turned = follow();
    const before = [...me.rounds];
    ahead(0);
    follow();
    return { turned, fired: before[0]! - me.rounds[0]! };
  });
  expect(seen.turned).toBeGreaterThan(0.06);
  expect(seen.fired).toBeGreaterThan(3);
});

test('one button lands the aircraft, and a finger takes it back', async ({ page }) => {
  await fly(page);
  const itself = button(page, 'Land, or take off, by itself');
  const thumb = new Finger(page);
  const busy = () => expect(itself).toHaveAttribute('aria-pressed', 'true');
  await thumb.tap(itself);
  await pass(page, 1);
  await busy();
  await thumb.down({ x: 150, y: 250 });
  await thumb.move(40, 0);
  await pass(page, 0.1);
  await thumb.up();
  await pass(page, 0.1);
  await expect(itself).toHaveAttribute('aria-pressed', 'false');
  await thumb.tap(itself);
  await pass(page, 1);
  await busy();
  // Most of the way is the same for every aircraft; here it is about the end of it.
  const seconds = await play(page, (g) => {
    const from = g.session.time;
    while (!g.player().plane.grounded && g.session.time < from + 900) g.run(5);
    g.run(25);
    g.paint();
    return g.session.time - from;
  });
  expect(seconds).toBeLessThan(900);
  const down = await play(page, (g) => g.player().plane);
  expect(down).toMatchObject({ status: 'flying', grounded: true });
  expect(down.still).toBeGreaterThan(1);
  // The same button starts again.
  await expect(itself).toHaveAttribute('aria-pressed', 'false');
  await thumb.tap(itself);
  await pass(page, 60);
  expect(await play(page, (g) => g.player().plane.grounded)).toBe(false);
  await expect(itself).toHaveAttribute('aria-pressed', 'false');
});

test('the stick from the settings appears under the thumb', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Controls' }).tap();
  await page.getByText('Holds a stick', { exact: true }).tap();
  await page.getByRole('button', { name: 'Back', exact: true }).tap();
  await page.getByRole('button', { name: 'Free flight' }).tap();
  await page.getByRole('button', { name: /Spitfire/ }).tap();
  await pass(page, 0.1);
  await expect(page.locator('.stick')).toBeHidden();
  const thumb = await new Finger(page).down({ x: 180, y: 220 });
  await thumb.move(60, 0);
  await pass(page, 0.6);
  await expect(page.locator('.stick')).toBeVisible();
  expect(await play(page, (g) => g.player().plane.flight.controls.roll)).toBeGreaterThan(0.4);
  await thumb.up();
  await pass(page, 0.1);
  await expect(page.locator('.stick')).toBeHidden();
});

test('a flight waits until the phone lies on its side again', async ({ page }) => {
  await fly(page);
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width: height, height: width });
  await expect(page.getByRole('heading', { name: 'Turn the phone on its side' })).toBeVisible();
  await expect(button(page, 'Fire')).toBeHidden();
  const time = await play(page, (g) => g.session.time);
  await pass(page, 1);
  expect(await play(page, (g) => g.session.time)).toBe(time);
  await page.setViewportSize({ width, height });
  await expect(button(page, 'Fire')).toBeVisible();
  await pass(page, 1);
  expect(await play(page, (g) => g.session.time)).toBeGreaterThan(time + 0.9);
});

test('nothing stays pressed after a pause', async ({ page }) => {
  await fly(page);
  await new Finger(page, 1).down(button(page, 'Fire'));
  await pass(page, 0.5);
  const shots = await play(page, (g) => g.session.shots.count);
  expect(shots).toBeGreaterThan(5);
  // The tap is one of the browser itself.
  await button(page, 'Pause').tap();
  await pass(page, 0.1);
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).tap();
  await pass(page, 6);
  expect(await play(page, (g) => g.session.shots.count)).toBe(0);
});

test('two real touches at once steer and fire', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chrome lets a test touch with two fingers');
  await fly(page);
  const box = (await button(page, 'Fire').boundingBox())!;
  const trigger = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 2 };
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number | null) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: x === null ? [] : [{ x, y: 220, id: 1 }, trigger],
    });
  const before = await play(page, (g) => g.aim.direction());
  await touch('touchStart', 150);
  for (let x = 155; x <= 200; x += 5) await touch('touchMove', x);
  await pass(page, 0.5);
  const after = await play(page, (g) => g.aim.direction());
  expect(before.x * after.x + before.z * after.z).toBeLessThan(0.999);
  expect(await play(page, (g) => g.session.shots.count)).toBeGreaterThan(5);
  await touch('touchEnd', null);
  await pass(page, 6);
  expect(await play(page, (g) => g.session.shots.count)).toBe(0);
});

test('a player with a phone meets one with a mouse', async ({ page, browser }) => {
  test.setTimeout(240_000);
  await open(page);
  await letRun(page);
  await page.getByRole('button', { name: 'Online battle' }).tap();
  await page.getByLabel('Your name').fill('Ada');
  await page.getByRole('button', { name: 'Open a room for friends' }).tap();
  await page.getByText('Everybody for himself', { exact: true }).tap();
  await page
    .getByRole('group', { name: 'Aircraft in the air' })
    .getByText('2', { exact: true })
    .tap();
  await page
    .getByRole('group', { name: 'Bots in empty places' })
    .getByText('None', { exact: true })
    .tap();
  const code = await ask(page, (g) => g.line.room!.code);
  const bo = await player(browser, `/?test&room=${code}`, 'en', {
    ...{ hasTouch: false, isMobile: false, viewport: { width: 960, height: 540 } },
  });
  await bo.getByLabel('Your name').fill('Bo');
  await bo.getByRole('button', { name: /Join room/ }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Bo' })).toBeVisible();
  await page.getByRole('button', { name: 'Begin the battle' }).tap();
  await ready(page, ['flying']);
  await expect.poll(() => ask(page, (g) => g.session.views().length)).toBe(2);
  await take(bo);

  await page.evaluate('window.__df3d.paint()');
  const thumb = new Finger(page);
  await thumb.tap(button(page, 'Table and radio calls of an online battle'));
  await page.evaluate('window.__df3d.paint()');
  await expect(button(page, 'Fire')).toBeHidden();
  await thumb.tap(button(page, 'Attacking!'));
  await expect
    .poll(() => ask(bo, (g) => g.log.messages.map((m) => m.text)))
    .toContain('Ada: Attacking!');
  await page.evaluate('window.__df3d.paint()');
  await expect(button(page, 'Fire')).toBeVisible();

  // Nothing has asked for a mouse.
  expect(await ask(page, (g) => g.phase)).toBe('flying');

  // Bo glides straight on.
  await bo.keyboard.down('KeyS');
  await chase(page);
  await expect(bo.getByRole('heading', { name: 'Next flight' })).toBeVisible({ timeout: 150_000 });
  await expect.poll(() => ask(page, (g) => g.session.online?.seat?.victories)).toBe(1);
});
