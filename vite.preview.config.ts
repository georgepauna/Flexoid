import { execSync } from 'node:child_process';
import { copyFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { defineConfig, Plugin } from 'vite';

// The preview page (demo/preview.html) as static files in dist-preview/: what the Android shell in android/ carries,
// and what the `preview` workflow publishes for it to fetch. Old WebViews are the target (Chromium 109 on the device it was made for).
const git = (cmd: string): string => {
  try {
    return execSync(`git ${cmd}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
};
const dirty = git('status --porcelain -- src demo') !== '';
const version = (git('rev-parse --short HEAD') || 'local') + (dirty ? '-' + Date.now().toString(36) : '');
const built = new Date().toISOString();

/** `version.json`: which build this is and every file of it with its size, which is all the shell needs to fetch one whole. */
const manifest = (): Plugin => ({
  name: 'flexoid-preview-manifest',
  apply: 'build',
  closeBundle() {
    const out = join(__dirname, 'dist-preview');
    copyFileSync(join(out, 'preview.html'), join(out, 'index.html'));
    const files: { path: string; size: number }[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const at = join(dir, name);
        if (statSync(at).isDirectory()) walk(at);
        else if (name !== 'version.json') files.push({ path: relative(out, at).split(sep).join('/'), size: statSync(at).size });
      }
    };
    walk(out);
    writeFileSync(join(out, 'version.json'), JSON.stringify({ version, built, files }, null, 1));
  },
});

export default defineConfig({
  root: 'demo',
  base: './',
  define: { __VERSION__: JSON.stringify(version), __BUILT__: JSON.stringify(built) },
  worker: { format: 'es' },
  build: { outDir: '../dist-preview', emptyOutDir: true, target: 'chrome109', rollupOptions: { input: 'demo/preview.html' } },
  plugins: [manifest()],
});
