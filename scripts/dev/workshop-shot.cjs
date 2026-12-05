// Dev tool: screenshot the Workshop itself (the UI, not a contact sheet).
//   node scripts/dev/workshop-shot.cjs out.png [width] [height] [light|dark] ["js to run in the page first"]
// Needs `npm run dev` running (PORT=5181 for another port). Console errors are printed.
// Example: load a preset and open a tab before the shot:
//   node scripts/dev/workshop-shot.cjs /tmp/ws.png 1380 900 dark "(async()=>{const s=document.getElementById('preset');s.value='Trooper';s.dispatchEvent(new Event('change'));})()"
const { chromium } = require('playwright');
(async () => {
  const [out, w, h, theme, actions] = process.argv.slice(2);
  if (!out) return console.error('usage: node scripts/dev/workshop-shot.cjs out.png [width] [height] [light|dark] [js]');
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: +w || 1280, height: +h || 800 }, deviceScaleFactor: 1, colorScheme: theme === 'dark' ? 'dark' : 'light' });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://localhost:${process.env.PORT || 5173}/index.html`);
  await page.waitForFunction(() => !!window.flexoid, null, { timeout: 30000 }).catch(() => errors.push('no flexoid'));
  await page.waitForTimeout(1200);
  if (actions) await page.evaluate(actions);
  await page.waitForTimeout(800);
  if (errors.length) console.error(errors.slice(0, 8).join('\n'));
  await page.screenshot({ path: out });
  await browser.close();
})();
