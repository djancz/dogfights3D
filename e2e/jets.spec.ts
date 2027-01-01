import { expect, test } from '@playwright/test';
import { open, play } from './game.ts';

// Painting a livery reads back from a canvas, which takes seconds when the graphics card is emulated.
test.setTimeout(240_000);

test('a jet of 1989 lights its afterburner, launches a missile and throws decoys', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await page.getByRole('button', { name: 'Quick battle' }).click();
  await page.getByText('Autumn 1989', { exact: true }).click();
  await page.getByText('F-16A', { exact: true }).click();
  await page.getByRole('button', { name: 'Take off' }).click();
  await expect.poll(() => play(page, (g) => g.phase), { timeout: 30_000 }).toBe('flying');
  await play(page, (g) => g.hold());
  await page.keyboard.down('Shift');
  const before = await play(page, (g) => {
    g.run(1.5);
    g.paint();
    const { flight, sensors } = g.player().plane;
    return { lit: flight.inflow, left: sensors!.left, flares: sensors!.flares };
  });
  expect(before.lit).toBeGreaterThan(0.9);
  expect(before.left).toEqual([4, 2]);
  // Somebody flies right ahead, so that the seeker has a target.
  await play(page, (g) => {
    const own = g.player().plane;
    const other = g.session.world.planes.find((p) => p.side !== own.side)!;
    const v = own.flight.velocity;
    const speed = Math.hypot(v.x, v.y, v.z);
    Object.assign(other.flight.position, {
      x: own.flight.position.x + (v.x / speed) * 2500,
      y: own.flight.position.y + (v.y / speed) * 2500,
      z: own.flight.position.z + (v.z / speed) * 2500,
    });
    Object.assign(other.flight.velocity, v);
    Object.assign(other.flight.attitude, own.flight.attitude);
    g.run(1);
  });
  await page.keyboard.down('KeyT');
  await page.keyboard.down('KeyZ');
  const after = await play(page, (g) => {
    g.run(0.6);
    g.paint();
    const { sensors } = g.player().plane;
    return {
      left: sensors!.left,
      flares: sensors!.flares,
      flying: g.session.world.missiles.length,
    };
  });
  await page.keyboard.up('KeyT');
  await page.keyboard.up('KeyZ');
  expect(after.left).toEqual([3, 2]);
  expect(after.flares).toBeLessThan(before.flares);
  expect(after.flying).toBeGreaterThan(0);
  await page.keyboard.press('KeyV');
  await page.keyboard.up('Shift');
  await play(page, (g) => {
    g.run(1);
    g.paint();
  });
  expect(errors).toEqual([]);
});

test('missions of 1989 stand in the list and begin over the Harz', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Missions' }).click();
  await page.getByRole('button', { name: /Long Arms/ }).click();
  await expect(page.getByText(/very large fighter/)).toBeVisible();
  await page.getByRole('button', { name: 'Take off' }).click();
  await expect.poll(() => play(page, (g) => g.phase), { timeout: 30_000 }).toBe('flying');
  const seen = await play(page, (g) => {
    g.hold();
    g.run(5);
    g.paint();
    const { world, run } = g.session;
    return {
      own: g.player().plane.type,
      enemies: world.planes.filter((p) => p.type === 'su27').length,
      heard: run!.radio.length,
    };
  });
  expect(seen).toEqual({ own: 'f16a', enemies: 2, heard: 1 });
});

test('a Sabre meets MiGs over the Yalu', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page);
  await page.getByRole('button', { name: 'Quick battle' }).click();
  await page.getByText('Autumn 1952', { exact: true }).click();
  await page.getByText('F-86F', { exact: true }).click();
  await page.getByRole('button', { name: 'Take off' }).click();
  await expect.poll(() => play(page, (g) => g.phase), { timeout: 90_000 }).toBe('flying');
  await play(page, (g) => g.hold());
  await page.keyboard.down('Space');
  const seen = await play(page, (g) => {
    g.run(1);
    g.paint();
    const { ground, shots, world } = g.session;
    return {
      map: ground.map,
      shots: shots.count > 10,
      types: [...new Set(world.planes.map((p) => p.type))].sort(),
    };
  });
  await page.keyboard.up('Space');
  expect(seen).toEqual({ map: 'yalu', shots: true, types: ['f86f', 'mig15bis'] });
});

test('a B-52 drops its load over Novaya Zemlya', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page);
  await page.getByRole('button', { name: 'Quick battle' }).click();
  await page.getByText('Autumn 1961', { exact: true }).click();
  await page.getByText('B-52G', { exact: true }).click();
  await expect(page.getByRole('group', { name: 'Fighters of your escort' })).toBeVisible();
  await page.getByRole('button', { name: 'Take off' }).click();
  await expect.poll(() => play(page, (g) => g.phase), { timeout: 90_000 }).toBe('flying');
  await play(page, (g) => g.hold());
  const before = await play(page, (g) => {
    g.run(0.5);
    g.paint();
    return { map: g.session.ground.map, bombs: g.player().plane.bombs };
  });
  expect(before).toEqual({ map: 'novaya', bombs: 27 });
  await page.keyboard.down('KeyT');
  const left = await play(page, (g) => {
    g.run(2);
    g.paint();
    return { bombs: g.player().plane.bombs, falling: g.session.world.bombs.length };
  });
  await page.keyboard.up('KeyT');
  expect(left.bombs).toBeLessThan(20);
  expect(left.falling).toBe(27 - left.bombs);
});
