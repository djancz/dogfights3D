import { defineConfig } from '@playwright/test';

/** Port of the server under test; another one can be chosen to avoid clashes. */
const PORT = Number(process.env['DF3D_E2E_PORT'] ?? 5190);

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
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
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
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
