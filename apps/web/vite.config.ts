import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { app } from './plugins/app.ts';

export default defineConfig({
  plugins: [react(), app(fileURLToPath(new URL('src/worker.ts', import.meta.url)))],
  server: {
    port: 5180,
    strictPort: true,
    // `pnpm server` beside `pnpm dev`.
    proxy: {
      '/play': { target: 'ws://localhost:5188', ws: true },
      '/rooms': 'http://localhost:5188',
    },
  },
  preview: { port: 5180 },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
