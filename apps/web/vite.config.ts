import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: { port: 5180, strictPort: true },
  preview: { port: 5180 },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
