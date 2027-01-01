import { expect, test } from '@playwright/test';
import { open, play } from './game.ts';

test('takes off from a carrier and lands on it again, caught by a wire', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Free flight' }).click();
  await page.getByText('Carriers near the Stewart Islands', { exact: true }).click();
  await page.getByText('On the deck of the carrier', { exact: true }).click();
  // Without a hook nobody gets there.
  await expect(page.getByRole('button', { name: /Spitfire/ })).toBeDisabled();
  await page.getByRole('button', { name: /Wildcat/ }).click();
  await expect.poll(() => play(page, (g) => g.phase), { timeout: 60_000 }).toBe('flying');
  const start = await play(page, (g) => {
    g.run(1);
    g.paint();
    const { grounded, flight } = g.player().plane;
    return { grounded, high: flight.position.y, map: g.session.ground.map };
  });
  expect(start).toMatchObject({ grounded: true, map: 'stewart' });
  expect(start.high).toBeGreaterThan(17);
  await page.keyboard.down('KeyW');
  const up = await play(page, (g) => {
    g.run(15);
    const { grounded, status } = g.player().plane;
    return { grounded, status };
  });
  await page.keyboard.up('KeyW');
  expect(up).toEqual({ grounded: false, status: 'flying' });

  // On the last part of the approach, wheels still down, the throttle closed.
  await page.keyboard.press('KeyF', { delay: 0 });
  await page.keyboard.down('KeyS');
  const down = await play(page, (g) => {
    g.run(1);
    const { plane } = g.player();
    const f = g.session.ground.fields.find((o) => o.deck && o.side === 'allies')!;
    const sin = Math.sin(f.heading);
    const cos = Math.cos(f.heading);
    const s = plane.flight;
    s.position = { x: f.x - 175 * sin, y: f.y + 9, z: f.z + 175 * cos };
    s.velocity = { x: 41 * sin, y: -2.4, z: -41 * cos };
    // Nose and aim along the deck, wherever both pointed after the take-off.
    const half = f.heading / 2;
    Object.assign(s.attitude, { x: 0, y: -Math.sin(half), z: 0, w: Math.cos(half) });
    g.aim.reset(s.attitude);
    s.flaps = 1;
    s.gear = 1;
    let held = 0;
    for (let i = 0; i < 400; i++) {
      g.run(0.05);
      held = Math.max(held, s.held);
    }
    g.paint();
    return { held, grounded: plane.grounded, status: plane.status, still: plane.still };
  });
  await page.keyboard.up('KeyS');
  expect(down).toMatchObject({ grounded: true, status: 'flying' });
  expect(down.held).toBeGreaterThan(3);
  expect(down.still).toBeGreaterThan(3);
});

test('a Kate brings a torpedo to the enemy carrier', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Quick battle' }).click();
  await page.getByText('Autumn 1942', { exact: true }).click();
  // Over Guadalcanal nothing is there for it.
  await page.getByText('Kate', { exact: true }).click();
  await expect(page.getByText('Guadalcanal', { exact: true })).toBeHidden();
  await expect(page.getByText('On the deck of the carrier', { exact: true })).toBeVisible();
  await page.getByRole('group', { name: 'Start' }).getByText('In the air').click();
  await page.getByRole('group', { name: 'Enemy fighters' }).getByText('0', { exact: true }).click();
  await page.getByRole('button', { name: 'Take off' }).click();
  await expect.poll(() => play(page, (g) => g.phase), { timeout: 60_000 }).toBe('flying');
  // Low over the water, ahead of the ship and across its way.
  const bombs = await play(page, (g) => {
    const ship = g.session.world.things.find((t) => t.kind === 'enterprise')!;
    for (const t of g.session.world.things) t.crews = [];
    const { plane } = g.player();
    const s = plane.flight;
    const [sin, cos] = [Math.sin(ship.heading), Math.cos(ship.heading)];
    // 900 m beside its way; it will be there when the torpedo is.
    const lead = 15.4 * (3 + 690 / 21.6);
    s.position = {
      x: ship.position.x + sin * lead - cos * 900,
      y: 30,
      z: ship.position.z - cos * lead - sin * 900,
    };
    s.velocity = { x: cos * 75, y: 0, z: sin * 75 };
    const half = (ship.heading + Math.PI / 2) / 2;
    Object.assign(s.attitude, { x: 0, y: -Math.sin(half), z: 0, w: Math.cos(half) });
    g.aim.reset(s.attitude);
    g.paint();
    return plane.bombs;
  });
  expect(bombs).toBe(1);
  await page.keyboard.down('KeyT');
  await play(page, (g) => g.run(0.2));
  await page.keyboard.up('KeyT');
  const seen = await play(page, (g) => {
    g.run(12);
    g.paint();
    const running = g.session.world.bombs.map((b) => b.run > 0);
    g.run(35);
    const ship = g.session.world.things.find((t) => t.kind === 'enterprise')!;
    return { running, bombs: g.player().plane.bombs, damage: ship.damage };
  });
  expect(seen).toMatchObject({ running: [true], bombs: 0 });
  expect(seen.damage).toBeGreaterThan(4000);
});

test('one key flies home to the ship and lands there', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Free flight' }).click();
  await page.getByText('Carriers near the Stewart Islands', { exact: true }).click();
  await page.getByRole('button', { name: /Wildcat/ }).click();
  await expect.poll(() => play(page, (g) => g.phase), { timeout: 60_000 }).toBe('flying');
  await page.keyboard.press('KeyL');
  const down = await play(page, (g) => {
    g.run(1);
    let held = 0;
    for (let i = 0; i < 6000 && g.player().plane.still < 3; i++) {
      g.run(0.1);
      held = Math.max(held, g.player().plane.flight.held);
    }
    g.paint();
    const { grounded, status, flight } = g.player().plane;
    return { grounded, status, held, legs: flight.health.legs };
  });
  expect(down).toMatchObject({ grounded: true, status: 'flying', legs: [1, 1] });
  expect(down.held).toBeGreaterThan(0);
  // Off again, until a key takes the controls back.
  await page.keyboard.press('KeyL');
  await play(page, (g) => g.run(4));
  await page.keyboard.down('ArrowLeft');
  const banks = await play(page, (g) => {
    for (let i = 0; i < 300 && g.player().plane.grounded; i++) g.run(0.1);
    g.run(1);
    return Math.abs(g.player().plane.flight.controls.roll);
  });
  await page.keyboard.up('ArrowLeft');
  expect(banks).toBeGreaterThan(0.1);
});
