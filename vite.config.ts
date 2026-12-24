import { defineConfig } from 'vite';

// The dev server over demo/. The library is built by vite.lib.config.ts, the page (demo/preview.html) by vite.preview.config.ts.
export default defineConfig({
  root: 'demo',
  base: './',
  server: { port: 5173, strictPort: true },
});
