import { expect, test } from '@playwright/test';
import { open, play, ready } from './game.ts';

test('starts a flight from the menu and flies with the keyboard', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Free flight' }).click();
  await page.getByRole('button', { name: /Spitfire/ }).click();
  await expect(page.getByRole('heading', { name: 'Free flight' })).toBeHidden();
  await page.keyboard.down('ArrowRight');
  const roll = await play(page, (g) => {
    g.run(0.6);
    g.paint();
    return g.player().plane.flight.controls.roll;
  });
  await page.keyboard.up('ArrowRight');
  expect(roll).toBeGreaterThan(0.4);
});

test('a crash ends the flight and a new one can start', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Free flight' }).click();
  await page.getByRole('button', { name: /Bf 109 E/ }).click();
  await play(page, (g) => {
    g.aim.turn(0, -1.2);
    g.run(28);
  });
  await expect(page.getByRole('heading', { name: 'Aircraft lost' })).toBeVisible();
  await page.getByRole('button', { name: 'Start again' }).click();
  expect(await play(page, (g) => [g.phase, g.player().plane.flight.position.y > 500])).toEqual([
    'flying',
    true,
  ]);
});

test('takes off from an airfield, lands there again and is made ready', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Free flight' }).click();
  await page.getByText('On the airfield', { exact: true }).click();
  await page.getByRole('button', { name: /Spitfire/ }).click();
  await page.keyboard.down('KeyW');
  const up = await play(page, (g) => {
    g.run(17);
    const { flight, grounded } = g.player().plane;
    return { grounded, height: flight.touch.clearance, legs: flight.gear };
  });
  await page.keyboard.up('KeyW');
  expect(up.grounded).toBe(false);
  expect(up.height).toBeGreaterThan(8);
  expect(up.legs).toBe(1);

  // Put it on the last part of the approach, with the throttle closed and the flaps down.
  await page.keyboard.press('KeyF', { delay: 0 });
  await page.keyboard.down('KeyS');
  const down = await play(page, (g) => {
    g.run(2);
    const { plane } = g.player();
    const f = g.session.ground.fields[0]!;
    const sin = Math.sin(f.heading);
    const cos = Math.cos(f.heading);
    const s = plane.flight;
    s.position = { x: f.x - 330 * sin, y: f.y + 330 * 0.0145 + 11, z: f.z + 330 * cos };
    s.velocity = { x: 44 * sin, y: -2, z: -44 * cos };
    s.flaps = 1;
    g.run(45);
    g.paint();
    return {
      grounded: plane.grounded,
      status: plane.status,
      legs: s.health.legs,
      still: plane.still,
    };
  });
  await page.keyboard.up('KeyS');
  expect(down).toMatchObject({ grounded: true, status: 'flying', legs: [1, 1] });
  expect(down.still).toBeGreaterThan(3);
});

test('speaks Czech and remembers it', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Čeština' }).click();
  await expect(page.getByRole('button', { name: 'Volný let' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Volný let' })).toBeVisible();
});

test('runs by itself when nobody holds the clock', async ({ page }) => {
  await open(page, '/?test=live');
  const time = (): Promise<number> => play(page, (g) => g.session.time);
  const before = await time();
  await expect.poll(time).toBeGreaterThan(before + 0.3);
});

test('a second map comes when it is needed for the first time', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Free flight' }).click();
  await page.getByText('Guadalcanal', { exact: true }).click();
  await page.getByText('On the airfield', { exact: true }).click();
  // Only the allies have airfields there.
  await expect(page.getByRole('button', { name: /Bf 109 E/ })).toBeDisabled();
  await page.getByRole('button', { name: /Spitfire/ }).click();
  await ready(page, ['flying']);
  const at = await play(page, (g) => {
    g.run(1);
    g.paint();
    const { grounded, flight } = g.player().plane;
    const [first] = g.session.ground.fields;
    const { x, z } = flight.position;
    return {
      grounded,
      fields: g.session.ground.fields.length,
      away: Math.hypot(x - first!.x, z - first!.z),
    };
  });
  expect(at).toMatchObject({ grounded: true, fields: 2 });
  expect(at.away).toBeLessThan(700);
});

test('a map that does not arrive can be tried again', async ({ page }) => {
  await open(page);
  await page.route('**/guadalcanal*.bin', (route) => route.abort());
  const failed = page.getByRole('heading', { name: 'The map could not be loaded' });
  const fly = async (): Promise<void> => {
    await page.getByText('Guadalcanal', { exact: true }).click();
    await page.getByRole('button', { name: /Spitfire/ }).click();
    await expect(failed).toBeVisible();
  };
  await page.getByRole('button', { name: 'Free flight' }).click();
  await fly();
  await page.getByRole('button', { name: 'Back' }).click();
  await ready(page);
  await fly();
  await page.unroute('**/guadalcanal*.bin');
  await page.getByRole('button', { name: 'Try again' }).click();
  await ready(page, ['flying']);
});
