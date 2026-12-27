import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'packages/**/src/**/*.test.ts',
      'apps/**/src/**/*.test.ts',
      'apps/web/plugins/*.test.ts',
    ],
    environment: 'node',
    // A guard against hangs, not a speed check: whole battles take 10 s alone and several times
    // that when other programs keep the machine busy.
    testTimeout: 120_000,
    maxWorkers: 4,
  },
});
