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

test('a battle of 1944 is fought in the aircraft of 1944', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Quick battle' }).click();
  await page.getByText('Summer 1944', { exact: true }).click();
  await expect(page.getByRole('group', { name: 'Enemy bombers' })).toBeHidden();
  await page.getByText('Guns and bombs', { exact: true }).click();
  await page.getByRole('button', { name: 'Take off' }).click();
  const seen = await play(page, (g) => {
    g.run(1);
    g.paint();
    return g.session.world.planes.map((p) => [p.type, p.bombs]);
  });
  expect(seen[0]).toEqual(['mustang3', 2]);
  expect(
    seen
      .slice(1)
      .map(([type]) => type)
      .sort(),
  ).toEqual(['bf109g6', 'bf109g6', 'mustang3']);
});

test('a battle of 1942 is fought over Guadalcanal', async ({ page }) => {
  // Drawn by software, the forest alone takes a minute.
  test.setTimeout(240_000);
  await open(page);
  await page.getByRole('button', { name: 'Quick battle' }).click();
  await page.getByText('Autumn 1942', { exact: true }).click();
  // Bombers came against the Americans only.
  await expect(page.getByRole('group', { name: 'Enemy bombers' })).toBeVisible();
  await page.getByText('Zero', { exact: true }).click();
  await expect(page.getByRole('group', { name: 'Enemy bombers' })).toBeHidden();
  await page.getByRole('button', { name: 'Take off' }).click();
  await expect.poll(() => play(page, (g) => g.phase), { timeout: 60_000 }).not.toBe('loading');
  // Drawn while tracers are in the air.
  await page.keyboard.down('Space');
  const seen = await play(page, (g) => {
    g.run(1);
    g.view = 'cockpit';
    g.paint();
    const { ground, shots, world } = g.session;
    return { map: ground.map, shots: shots.count, types: world.planes.map((p) => p.type) };
  });
  await page.keyboard.up('Space');
  expect(seen.map).toBe('guadalcanal');
  // The Zero and its wingman against two of one type of the Americans.
  expect(seen.types.slice(0, 2)).toEqual(['a6m2', 'a6m2']);
  expect(['f4f4,f4f4', 'f4u1,f4u1']).toContain(seen.types.slice(2).join());
  expect(seen.shots).toBeGreaterThan(10);
});

test('a Dauntless dives with open brakes and drops its bomb among the transports', async ({
  page,
}) => {
  await open(page);
  await page.getByRole('button', { name: 'Quick battle' }).click();
  await page.getByText('Autumn 1942', { exact: true }).click();
  await page.getByText('Dauntless', { exact: true }).click();
  await expect(page.getByRole('group', { name: 'Fighters of your escort' })).toBeVisible();
  // It has no use for a choice of load, and ships are enemies enough.
  await expect(page.getByText('Guns and bombs', { exact: true })).toBeHidden();
  await page.getByRole('group', { name: 'Enemy fighters' }).getByText('0', { exact: true }).click();
  await page.getByRole('button', { name: 'Take off' }).click();
  await expect.poll(() => play(page, (g) => g.phase), { timeout: 60_000 }).not.toBe('loading');
  // Above a transport and nose down.
  const ready = await play(page, (g) => {
    const ship = g.session.world.things.find((t) => t.kind === 'transport')!.position;
    const f = g.player().plane.flight;
    Object.assign(f.position, { x: ship.x, y: 2400, z: ship.z + 620 });
    const half = -1.3 / 2;
    Object.assign(f.attitude, { x: Math.sin(half), y: 0, z: 0, w: Math.cos(half) });
    Object.assign(f.velocity, { x: 0, y: -115, z: -32 });
    g.aim.reset(f.attitude);
    return { bombs: g.player().plane.bombs, types: g.session.world.planes.map((p) => p.type) };
  });
  expect(ready).toEqual({ bombs: 1, types: ['sbd3', 'f4f4'] });
  await page.keyboard.press('KeyB');
  await play(page, (g) => g.run(4));
  expect(await play(page, (g) => g.player().plane.flight.airBrakes)).toBe(1);
  await page.keyboard.down('KeyT');
  await play(page, (g) => g.run(0.2));
  await page.keyboard.up('KeyT');
  await page.keyboard.press('KeyB');
  const seen = await play(page, (g) => {
    g.aim.turn(0, 1.9);
    g.run(4);
    g.paint();
    const { flight, bombs } = g.player().plane;
    return { brakes: flight.airBrakes, bombs, high: flight.position.y > 200 };
  });
  expect(seen).toEqual({ brakes: 0, bombs: 0, high: true });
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

test('a fighter with a bomb sinks a ship of the convoy', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Free flight' }).click();
  await page.getByText('Guns and bombs', { exact: true }).click();
  await expect(page.getByRole('button', { name: /Spitfire/ })).toBeDisabled();
  await page.getByRole('button', { name: /Bf 109 E/ }).click();
  // Straight over a steamer and diving at it.
  const before = await play(page, (g) => {
    const { plane } = g.player();
    const ship = g.session.world.things.find((t) => t.kind === 'steamer')!;
    const s = plane.flight;
    s.position = { x: ship.position.x, y: 700, z: ship.position.z + 60 };
    s.velocity = { x: 0, y: -125, z: -10 };
    s.attitude = { x: -0.674, y: 0, z: 0, w: 0.739 };
    g.aim.reset(s.attitude);
    return { bombs: plane.bombs, status: ship.status };
  });
  expect(before).toEqual({ bombs: 1, status: 'whole' });
  await page.keyboard.down('KeyT');
  await play(page, (g) => g.run(0.3));
  await page.keyboard.up('KeyT');
  const after = await play(page, (g) => {
    g.aim.turn(0, 1.6);
    g.run(6);
    g.paint();
    const { plane } = g.player();
    return {
      bombs: plane.bombs,
      flying: plane.status,
      worst: Math.max(...g.session.world.things.map((t) => (t.kind === 'steamer' ? t.damage : 0))),
    };
  });
  expect(after.bombs).toBe(0);
  expect(after.flying).toBe('flying');
  expect(after.worst).toBeGreaterThan(300);
});
