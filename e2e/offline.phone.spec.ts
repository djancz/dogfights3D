import { spawn, type ChildProcess } from 'node:child_process';
import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { open, play, ready } from './game.ts';

test.use({ serviceWorkers: 'allow' });

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const back = (page: Page): Promise<void> =>
  page.getByRole('button', { name: 'Back', exact: true }).tap();

/** Waits until the worker keeps the game; a page that is left sooner has nothing to come back to. */
async function kept(page: Page): Promise<void> {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
}

async function flyOver(page: Page, map: string): Promise<void> {
  await button(page, 'Free flight').tap();
  await page.getByText(map, { exact: true }).tap();
  await button(page, /Spitfire/).tap();
}

test('the game starts and flies without a connection', async ({ page, context }) => {
  await open(page);
  await kept(page);
  await context.setOffline(true);
  await page.reload();
  await ready(page);
  await flyOver(page, 'Strait of Dover');
  await ready(page, ['flying']);
  expect(await play(page, (g) => (g.run(1), g.session.time))).toBeGreaterThan(0.9);
  await page.reload();
  await ready(page);

  // What is not here yet cannot be flown over, and nobody is left in the dark about it.
  await flyOver(page, 'Guadalcanal');
  await expect(page.getByRole('heading', { name: 'The map could not be loaded' })).toBeVisible();
  await back(page);
  await ready(page);
  await back(page);
  await button(page, 'Online battle').tap();
  await expect(page.getByText('There is no connection.')).toBeVisible();
  await expect(button(page, 'Open a room for friends')).toBeDisabled();
  await back(page);

  // One button brings the rest while there is a connection.
  await context.setOffline(false);
  await button(page, 'App and offline').tap();
  await expect(page.getByText('On this device: Strait of Dover.')).toBeVisible();
  await button(page, /^Fetch the other maps/).tap();
  await expect(page.getByText('The whole game is on this device.')).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await ready(page);
  await flyOver(page, 'Guadalcanal');
  await ready(page, ['flying']);
  expect(await play(page, (g) => g.session.ground.map)).toBe('guadalcanal');
});

test('a new version waits for the end of the flight, and careers stay', async ({
  page,
  baseURL,
}, info) => {
  // A server of its own, whose files change under way.
  const port = Number(new URL(baseURL!).port) + 100 + info.parallelIndex;
  const web = info.outputPath('web');
  await cp('apps/web/dist', web, { recursive: true });
  const serve = async (): Promise<ChildProcess> => {
    const env = { ...process.env, DF3D_PORT: String(port), DF3D_WEB: web };
    const server = spawn('node', ['apps/server/src/main.ts'], { env, stdio: 'ignore' });
    const up = (): Promise<boolean> =>
      fetch(`http://localhost:${port}/health`).then(
        (r) => r.ok,
        () => false,
      );
    await expect.poll(up, { timeout: 30_000 }).toBe(true);
    return server;
  };
  let server = await serve();
  try {
    await open(page, `http://localhost:${port}/?test`);
    await kept(page);
    await button(page, 'Career').tap();
    await button(page, /^Over the Strait/).tap();
    await page.getByLabel('Your name').fill('Ada');
    await button(page, 'Join the squadron').tap();
    await expect(page.getByRole('heading', { name: /Ada$/ })).toBeVisible();
    await page.reload();
    await ready(page);
    await flyOver(page, 'Strait of Dover');
    await ready(page, ['flying']);

    server.kill();
    await new Promise((resolve) => server.once('exit', resolve));
    for (const [name, from, to] of [
      ['index.html', '<title>Dogfights 3D', '<title>Dogfights 3D, second edition'],
      ['worker.js', 'const VERSION = "', 'const VERSION = "2'],
    ] as const) {
      const text = await readFile(join(web, name), 'utf8');
      expect(text).toContain(from);
      await writeFile(join(web, name), text.replace(from, to));
    }
    server = await serve();
    await page.evaluate(async () => {
      const r = (await navigator.serviceWorker.getRegistration())!;
      await r.update();
    });
    const waits = (): Promise<boolean> =>
      page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting);
    await expect.poll(waits).toBe(true);
    const change = button(page, /^Change to the new version/);
    await expect(change).toBeHidden();
    expect(await play(page, (g) => g.phase)).toBe('flying');

    await button(page, 'Pause').tap();
    await play(page, (g) => g.run(0.1));
    await button(page, 'Leave the flight').tap();
    await back(page);
    await expect(page).toHaveTitle('Dogfights 3D');
    await change.tap();
    await expect(page).toHaveTitle('Dogfights 3D, second edition');
    await ready(page);
    await expect(change).toBeHidden();
    await button(page, 'Career').tap();
    await expect(button(page, /Ada/)).toBeVisible();
  } finally {
    server.kill();
  }
});

test('careers travel to another browser in a file', async ({ page, browser }, info) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }),
  );
  const begin = async (p: Page, name: string): Promise<void> => {
    await button(p, 'Career').tap();
    await button(p, /^Over the Strait/).tap();
    await p.getByLabel('Your name').fill(name);
    await button(p, 'Join the squadron').tap();
    await back(p);
    await back(p);
    await button(p, 'App and offline').tap();
  };
  await open(page);
  await begin(page, 'Ada');
  const coming = page.waitForEvent('download');
  await button(page, 'Save careers to a file').tap();
  const download = await coming;
  expect(download.suggestedFilename()).toMatch(/^dogfights3D-\d{4}-\d\d-\d\d\.json$/);
  const file = info.outputPath('careers.json');
  await download.saveAs(file);

  const context = await browser.newContext();
  const other = await context.newPage();
  await open(other);
  await begin(other, 'Bo');
  const input = other.getByLabel('Load careers from a file');
  const broken = { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1') };
  await input.setInputFiles(broken);
  await expect(other.getByText('This file holds no career of this game.')).toBeVisible();

  // The one that is here is not lost without a question.
  const pilot = async (): Promise<string> => {
    const saved = await other.evaluate(() => localStorage['df3d-career'] as string);
    return (JSON.parse(saved) as { pilot: string }).pilot;
  };
  await input.setInputFiles(file);
  await expect(other.getByText(/: Ada, Missions flown: 0 of/)).toBeVisible();
  await expect(other.getByText(/: Bo, Missions flown: 0 of/)).toBeVisible();
  await button(other, 'Keep what is here').tap();
  expect(await pilot()).toBe('Bo');
  await input.setInputFiles(file);
  await button(other, 'Replace them').tap();
  await expect(other.getByText('Careers loaded: 1')).toBeVisible();
  expect(await pilot()).toBe('Ada');
  await context.close();
});
