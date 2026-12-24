import { defineConfig } from '@playwright/test';

/** Port of the preview server under test; another one can be chosen to avoid clashes. */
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
    command: `pnpm --filter @df3d/web exec vite preview --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
