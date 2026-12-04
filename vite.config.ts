import { defineConfig } from 'vite';

// Dev server + demo build. The library build lives in vite.lib.config.ts.
export default defineConfig({
  root: 'demo',
  base: './',
  server: { port: 5173, strictPort: true },
  build: { outDir: '../dist-demo', emptyOutDir: true },
});
