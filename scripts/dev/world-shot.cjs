// Dev tool: the preview's World view driven by a script, and pictures of it.
//   node scripts/dev/world-shot.cjs <out prefix> <scenario>     (needs `npm run dev` on 5173; PORT for another)
// A scenario is steps separated by ';':  at x,z,yaw° | stick lx,ly | wait ms | use | shot name | cam yaw°,pitch,dist | js <code with w = the view>
const { chromium } = require('playwright');
(async () => {
  const [out, script] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 900, height: 620 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://localhost:${process.env.PORT || 5173}/preview.html`);
  await page.waitForFunction(() => window.app && window.app.views && window.app.views.length, null, { timeout: 60000 });
  await page.evaluate(() => { window.app.show('world'); });
  await page.addStyleTag({ content: '#panel, .bar, .tools, .glass, .hints { display: none !important; }' });
  await page.waitForTimeout(2500);
  for (const step of script.split(';').map((s) => s.trim()).filter(Boolean)) {
    const [verb, ...rest] = step.split(' '), arg = rest.join(' ');
    if (verb === 'wait') await page.waitForTimeout(+arg);
    else if (verb === 'shot') await page.screenshot({ path: `${out}_${arg}.png` });
    else {
      const said = await page.evaluate(([verb, arg]) => {
        const w = window.app.view, n = arg.split(',').map(Number);
        if (verb === 'at') (w.body.pos.set(n[0], w.floorAt(n[0], n[1]), n[1]), (w.yaw = ((n[2] || 0) * Math.PI) / 180), (w.speed = 0), w.does.reset(), w.free());
        else if (verb === 'stick') w.auto = { lx: n[0], ly: n[1] };
        else if (verb === 'use') { const u = w.use(); if (!u) return 'nothing to use'; u.run(); return u.label; }
        else if (verb === 'cam') window.app.stage.place((n[0] * Math.PI) / 180, n[1], n[2], window.app.stage.goal.target, true);
        else if (verb === 'js') return String(new Function('w', 'app', `return (${arg})`)(w, window.app));
        return '';
      }, [verb, arg]);
      if (said) console.log(`${verb}: ${said}`);
    }
  }
  if (errors.length) console.error(errors.slice(0, 10).join('\n'));
  await browser.close();
})();
