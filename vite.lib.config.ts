import { defineConfig } from 'vite';

// Library build: ES modules, three.js left as a peer dependency.
export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    minify: false,
    lib: { entry: { flexoid: 'src/index.ts', play: 'src/play.ts', node: 'src/node.ts', worker: 'src/worker.ts' }, formats: ['es'] },
    rollupOptions: { external: [/^three($|\/)/] },
  },
});
