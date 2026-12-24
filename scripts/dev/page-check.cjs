// Walks the whole page (demo/preview) as a finger would: every place, every step, every tab of its strip, on an upright
// phone, a phone on its side, a handheld and a desk, light and dark. Says what is wrong: errors, anything wider than the
// screen, buttons too small for a finger, words that are cut, pictures that are missing. Pictures of each page go to a folder.
//   node scripts/dev/page-check.cjs [outdir] [--only phone,desk]      (the dev server must run; PORT=5181 for another port)
const { chromium } = require('playwright');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const SCREENS = { phone: [390, 844, true, 'light'], small: [360, 640, true, 'dark'], side: [844, 390, true, 'light'], handheld: [960, 540, true, 'dark'], desk: [1440, 900, false, 'light'] };
const PAGES = [['people', ['who', 'body', 'face', 'wear', 'move']], ['animals', ['animal', 'shape', 'coat', 'wear', 'move']], ['world', []], ['duo', []], ['scene', []]];

/** What is wrong with the page as it is now. */
const look = () => {
  const out = [], W = innerWidth, H = innerHeight, seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  if (document.documentElement.scrollWidth > W || document.documentElement.scrollHeight > H) out.push(`the page is ${document.documentElement.scrollWidth} × ${document.documentElement.scrollHeight}`);
  const page = document.querySelector('.page');
  if (page && page.clientWidth && page.scrollWidth > page.clientWidth + 1) out.push(`the panel goes ${page.scrollWidth - page.clientWidth} px to the side`);
  for (const e of document.querySelectorAll('button, input:not([type=file]), textarea')) {
    if (!seen(e)) continue;
    const r = e.getBoundingClientRect(), name = (e.getAttribute('aria-label') || e.textContent || e.id).trim().slice(0, 30), after = getComputedStyle(e, '::after'), past = (side) => (after.position === 'absolute' ? 2 * Math.max(0, -parseFloat(after[side]) || 0) : 0);
    if (Math.min(r.width + past('left'), r.height + past('top')) < 34 && !e.matches('.swatch')) out.push(`small: "${name}" ${r.width.toFixed(0)} × ${r.height.toFixed(0)}`);
    if (!name) out.push(`a ${e.className || e.tagName} without a name`);
    if (!e.closest('.strip, .line, .page') && (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1)) out.push(`off the screen: "${name}"`);
    if (e.matches('.chip, .btn, .tab, .step') && e.scrollWidth > e.clientWidth + 1 && !e.closest('.strip')) out.push(`cut: "${name}"`);
  }
  for (const e of document.querySelectorAll('.step span')) if (seen(e) && e.scrollWidth > e.clientWidth + 1) out.push(`cut: "${e.textContent}"`);
  const bare = [...document.querySelectorAll('.tile.bare')].map((e) => e.textContent).filter((t) => !/^(None|Nothing|As the clip asks|Empty)$/.test(t));
  if (bare.length) out.push(`no picture: ${bare.slice(0, 5).join(', ')}${bare.length > 5 ? ` and ${bare.length - 5} more` : ''}`);
  // the signs over the picture do not lie on each other
  const over = [...document.querySelectorAll('#stage .sign, #stage .deck, #stage .glass button, #stage .places')].filter((e) => seen(e) && !(e.closest('.deck') && !e.matches('.deck')));
  over.forEach((a, i) => over.slice(i + 1).forEach((b) => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) out.push(`on each other: ${a.ariaLabel || a.className || a.textContent} and ${b.ariaLabel || b.className || b.textContent}`); }));
  return out;
};

(async () => {
  const args = process.argv.slice(2), at = args.indexOf('--only'), only = at >= 0 ? args.splice(at, 2)[1].split(',') : Object.keys(SCREENS), dir = args[0];
  if (dir) mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] });
  let faults = 0, pages = 0;
  const walk = async (screen) => {
    const [width, height, touch, colorScheme] = SCREENS[screen], said = new Map(), say = (what, where) => said.set(what, [...(said.get(what) ?? []), where]);
    const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, colorScheme })).newPage();
    let where = 'start';
    page.on('pageerror', (e) => say(`error: ${String(e.stack || e).slice(0, 300)}`, where));
    page.on('console', (m) => m.type() === 'error' && say(`console: ${m.text().slice(0, 200)}`, where));
    // (a file that is saved meanwhile does not start it again)
    await page.routeWebSocket(/./, () => {});
    await page.goto(`http://localhost:${process.env.PORT || 5173}/preview.html`);
    await page.waitForFunction(() => window.app?.view, null, { timeout: 60000 });
    const check = async (name, wait = 160) => {
      where = name;
      await page.waitForTimeout(wait);
      for (const f of await page.evaluate(look)) say(f, name);
      if (dir) await page.screenshot({ path: join(dir, `${screen}-${name.replace(/\W+/g, '-')}.png`) });
      pages++;
    };
    for (const [view, steps] of PAGES) {
      await page.evaluate(async (v) => (v === 'animals' ? void (await window.app.goTo(v)) : window.app.show(v)), view);
      await page.evaluate(() => window.app.fold === 'shut' && window.app.setFold('half'));
      await page.waitForTimeout(700);
      for (const step of steps.length ? steps : [view]) {
        if (steps.length) await page.evaluate((s) => window.app.step(s), step);
        await page.waitForTimeout(120);
        const tabs = await page.evaluate(() => document.querySelectorAll('.strip:not([hidden]) .tab').length);
        if (!tabs) await check(`${view} ${step}`);
        for (let i = 0; i < tabs; i++) {
          // (a tab that opens the world's lists narrows everything after it: the first is left on again)
          const name = await page.evaluate((k) => { const t = document.querySelectorAll('.strip .tab')[k]; t.click(); return t.textContent; }, i);
          await check(`${view} ${step} ${name}`);
          // what is worn there, with one of its adjustments open
          if (step === 'wear' && i % 5 === 1) await page.evaluate(() => document.querySelector('.page .line .chip')?.click()), await check(`${view} ${step} ${name} open`);
        }
        if (step === 'who') await page.evaluate(() => document.querySelector('.strip .tab').click());
      }
    }
    await page.evaluate(() => window.app.show('people', 'who'));
    for (const over of ['find', 'take', 'set']) await page.evaluate((o) => window.app.over(o), over), await check(over);
    console.log(`${screen} ${width} × ${height}: ${said.size ? '' : 'no faults'}`);
    for (const [what, on] of said) console.log(`  ${what}\n    on ${on.slice(0, 4).join('; ')}${on.length > 4 ? ` and ${on.length - 4} more` : ''}`);
    faults += said.size;
  };
  await Promise.all(only.map(walk));
  await browser.close();
  console.log(`${pages} pages looked at, ${faults ? `${faults} faults` : 'no faults'}`);
  process.exit(faults ? 1 : 0);
})().catch((e) => (console.error(e), process.exit(2)));
