// Draws the pictures of the preview's lists (demo/preview/pictures/*.webp and index.json) through demo/pictures.ts.
//   node scripts/pictures.cjs                  every sheet that is missing something the library has now
//   node scripts/pictures.cjs part-hat clip    these sets again, whatever they hold (after a part was changed); `all` for every one
//   node scripts/pictures.cjs --check          says what has no picture, and draws nothing
// Needs `npm run dev` running (PORT=5181 for another port). AT=6 pages draw side by side (default 5).
const { chromium } = require('playwright');
const { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

(async () => {
  const args = process.argv.slice(2), check = args.includes('--check'), asked = args.filter((a) => !a.startsWith('--'));
  const dir = join(__dirname, '../demo/preview/pictures'), file = join(dir, 'index.json');
  mkdirSync(dir, { recursive: true });
  const index = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  // (the real graphics card where there is one: forty times as fast as drawing in software)
  const browser = await chromium.launch({ args: process.env.SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] });
  const open = async () => {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error(String(e.stack || e)));
    // (the dev server tells every page to load itself again when any file is saved: these do not hear it)
    await page.routeWebSocket(/./, () => {});
    await page.goto(`http://localhost:${process.env.PORT || 5173}/pictures.html`);
    await page.waitForFunction(() => window.__jobs, null, { timeout: 60000 });
    return page;
  };
  const first = await open(), jobs = await first.evaluate(() => window.__jobs());
  const known = new Set(jobs.map((j) => j.set)), odd = asked.find((a) => a !== 'all' && !known.has(a));
  if (odd) throw new Error(`no such set: ${odd} (${[...known].join(', ')})`);
  const have = (j) => JSON.stringify(index[j.set]?.sheets[j.sheet]?.ids) === JSON.stringify(j.ids);
  const lacking = jobs.map((j) => [j, j.ids.filter((id) => !index[j.set]?.sheets.some((s) => s.ids.includes(id)))]).filter(([, l]) => l.length);
  if (check) {
    for (const [j, l] of lacking) console.log(`${j.set}: ${l.length} without a picture: ${l.slice(0, 12).join(', ')}${l.length > 12 ? ' …' : ''}`);
    console.log(lacking.length ? 'run: node scripts/pictures.cjs' : 'every one has its picture');
    await browser.close();
    process.exit(lacking.length ? 1 : 0);
  }
  const todo = jobs.filter((j) => (asked.length ? asked.includes('all') || asked.includes(j.set) : !have(j))).sort((a, b) => b.ids.length - a.ids.length);
  const n = Math.min(+process.env.AT || 5, todo.length), t0 = Date.now(), wrong = [];
  let bytes = 0;
  // (a line a sheet, in a set order, so that a change to one is a change of one line; and after each, so that a run that is broken off is gone on with)
  const write = () => {
    const whole = [...known].filter((s) => index[s] && Array.from(index[s].sheets).every(Boolean));
    writeFileSync(file, `{\n${whole.map((s) => ` ${JSON.stringify(s)}: {"w": ${index[s].w}, "h": ${index[s].h}, "sheets": [\n${index[s].sheets.map((x) => '  ' + JSON.stringify(x)).join(',\n')}\n ]}`).join(',\n')}\n}\n`);
  };
  const work = async (page) => {
    for (let j = todo.shift(); j; j = todo.shift()) {
      const t = Date.now(), r = await page.evaluate(([j, q]) => window.__draw(j, q), [j, +process.env.QUALITY || 0.72]), data = Buffer.from(r.data, 'base64');
      const name = `${j.set}-${j.sheet}.webp`, set = (index[j.set] ??= { w: j.w, h: j.h, sheets: [] });
      writeFileSync(join(dir, name), data);
      Object.assign(set, { w: j.w, h: j.h });
      set.sheets[j.sheet] = { cols: r.cols, rows: r.rows, ids: j.ids };
      set.sheets.length = jobs.filter((x) => x.set === j.set).length;
      write();
      bytes += data.length;
      wrong.push(...r.failed.map((f) => `${j.set} ${f}`));
      console.log(`${name}: ${j.ids.length} in ${((Date.now() - t) / 1000).toFixed(0)} s, ${(data.length / 1024).toFixed(0)} KB${r.failed.length ? `, ${r.failed.length} failed` : ''}`);
    }
  };
  await Promise.all([work(first), ...Array.from({ length: Math.max(0, n - 1) }, async () => work(await open()))]);
  await browser.close();
  for (const s of Object.keys(index)) if (!known.has(s)) delete index[s];
  const names = new Set(Object.entries(index).flatMap(([s, d]) => d.sheets.map((_, i) => `${s}-${i}.webp`)));
  for (const f of readdirSync(dir)) if (f.endsWith('.webp') && !names.has(f)) rmSync(join(dir, f));
  write();
  if (wrong.length) console.error(`${wrong.length} could not be drawn:\n  ${wrong.join('\n  ')}`);
  console.log(`${(bytes / 1048576).toFixed(1)} MB in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
})();
