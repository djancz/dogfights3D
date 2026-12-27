import { defineConfig, devices } from '@playwright/test';

/** Port of the server under test; another one can be chosen to avoid clashes. */
const PORT = Number(process.env['DF3D_E2E_PORT'] ?? 5190);

/** Tests of the game on a phone run in the engine of Safari and in that of Chrome. */
const PHONES = /phone\.spec\.ts$/;
const SOFTWARE = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] };
/** Fewer pixels than the real display has: they are drawn in software. */
const phone = (name: string, launchOptions: object) => ({
  ...devices[name]!,
  deviceScaleFactor: 1,
  launchOptions,
});

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  timeout: 120_000,
  // Loading the map and the sky takes a while in software.
  expect: { timeout: 30_000 },
  // Software rendering keeps several cores busy per page.
  workers: 2,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 960, height: 540 },
    launchOptions: SOFTWARE,
    // Only `offline.phone.spec.ts` wants the worker, which would answer in place of a test.
    serviceWorkers: 'block',
  },
  webServer: {
    // The server hands out the built game, as it does for players.
    command: 'node apps/server/src/main.ts',
    // All pages come from one address, and the server keeps the rooms of a test for a minute.
    env: {
      DF3D_PORT: String(PORT),
      DF3D_ROOMS: '40',
      DF3D_ROOMS_EACH: '40',
      DF3D_PLAYERS_EACH: '80',
    },
    url: `http://localhost:${PORT}/health`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    { name: 'chromium', testIgnore: PHONES, use: { browserName: 'chromium' } },
    { name: 'iphone', testMatch: PHONES, use: phone('iPhone 15 landscape', {}) },
    { name: 'android', testMatch: PHONES, use: phone('Pixel 7 landscape', SOFTWARE) },
  ],
});
