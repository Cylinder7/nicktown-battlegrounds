import { defineConfig } from 'vite';

export default defineConfig({
  root: 'client',
  build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
  server: { proxy: { '/ws': { target: 'ws://localhost:3000', ws: true } } },
});
