import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/**/src/**/*.test.ts', 'apps/**/src/**/*.test.ts'],
    environment: 'node',
    // A guard against hangs, not a speed check.
    testTimeout: 30_000,
    maxWorkers: 4,
  },
});
