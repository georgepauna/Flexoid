// Dev tool: node scripts/shot.cjs <spec.json> <out.png>   (needs `npm run dev` running; PORT=5181 for another port,
// WAIT=240 for a sheet that takes more than a minute)
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');

(async () => {
const [specPath, out] = process.argv.slice(2);
const spec = JSON.parse(readFileSync(specPath, 'utf8'));
const wait = Number(process.env.WAIT) * 1000 || 0;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const rows = Math.ceil(spec.cells.length / spec.cols);
const page = await browser.newPage({ viewport: { width: spec.cols * spec.w, height: rows * spec.h }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
// (a sheet that threw is never done: it is not waited for)
let threw;
const broke = new Promise((_, no) => { threw = no; });
broke.catch(() => {});
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); threw(new Error('the sheet threw')); });
await page.addInitScript((s) => { window.__SPEC = s; }, spec);
await page.goto(`http://localhost:${process.env.PORT || 5173}/sheet.html`, { timeout: wait || 30000 });
try {
  await Promise.race([page.waitForFunction(() => window.__done === true, null, { timeout: wait || 60000 }), broke]);
} catch (e) {
  console.error(errors.length && e.message === 'the sheet threw' ? 'THREW' : 'TIMEOUT');
}
if (errors.length) console.error(errors.slice(0, 12).join('\n'));
await page.screenshot({ path: out });
await browser.close();
})();
