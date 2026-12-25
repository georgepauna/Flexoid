// Dev tool: node scripts/reel.cjs outdir [clips|group:Work|all] [--yaw 30,90] [--config Scrapper] [--n 12] [--rows 6] [--w 130] [--h 190] [--dist 4.2] [--y 0.85] [--over CarryBlade,CarryShield] [--prefer sword]
// `--over`: gestures laid over each clip, with their things in the hands; `--prefer`: what a hand has, where a clip leaves the choice.
// Strips of clips, a sheet for every few of them (needs `npm run dev` running; PORT=5181 for another port). See demo/reel.ts.
const { chromium } = require('playwright');
const { mkdirSync } = require('node:fs');
(async () => {
  const args = process.argv.slice(2), opt = {}, free = [];
  for (let i = 0; i < args.length; i++) args[i].startsWith('--') ? (opt[args[i].slice(2)] = args[++i]) : free.push(args[i]);
  const [out, which = 'all'] = free, num = (k, d) => Number(opt[k] ?? d);
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
  page.on('pageerror', (e) => console.error(String(e.stack || e)));
  await page.goto(`http://localhost:${process.env.PORT || 5173}/reel.html`);
  await page.waitForFunction(() => window.ready);
  const all = (await page.evaluate(() => window.ready)).filter(([n]) => n !== 'TPose');
  const clips = which === 'all' ? all.map(([n]) => n) : which.startsWith('group:') ? all.filter(([, g]) => which.slice(6).split(',').includes(g)).map(([n]) => n) : which.split(',');
  const yaw = (opt.yaw ?? '30').split(',').map(Number), rows = Math.max(1, Math.floor(num('rows', 6) / yaw.length)), w = num('w', 130), h = num('h', 190), n = num('n', 12);
  const config = (opt.config ?? 'Scrapper').startsWith('{') ? JSON.parse(opt.config) : opt.config ?? 'Scrapper';
  for (let i = 0; i < clips.length; i += rows) {
    const some = clips.slice(i, i + rows), name = clips.length > rows ? `${String(i / rows).padStart(2, '0')}` : opt.name ?? 'reel';
    await page.evaluate((r) => (window.unlabel(), window.reel(r)), { clips: some, yaw, config, n, w, h, dist: num('dist', 4.2), y: num('y', 0.85), over: opt.over?.split(','), prefer: opt.prefer?.split(',') });
    await page.setViewportSize({ width: n * w, height: some.length * yaw.length * h });
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log(name, some.join(' '));
  }
  await browser.close();
})();
