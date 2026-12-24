// Dev tool: the preview's Scene view at moments of its scene, as one sheet of pictures.
//   node scripts/dev/scene-shot.cjs out.png "0.5 3.6 8.5 17.8" [cols] [width]     (needs `npm run dev` on 5173; PORT for another)
// A time may carry a camera of its own, to look at a moment from somewhere the scene's shot does not:
//   "17.8@1.2,1.4,2.5>0.8,1.1,-0.4"   (from x,y,z > at x,y,z, and `>30` after it for how wide it sees)
// or be on a hand of one of the cast, from so far off it:
//   "17.8@marlow:R"   "17.8@marlow:R:0.3,0.2,-0.4:28"   (who : hand : the camera from the hand : how wide)
// SCENE_JS runs in the page before each picture with `v` the view and `s` its show, and its value is printed.
// SCENE picks which of the scenes (its name in demo/preview/scenes.ts; default the first).
const { chromium } = require('playwright');
(async () => {
  const [out, times, cols = '4', width = '480'] = process.argv.slice(2);
  const w = +width, h = Math.round((w * 9) / 16);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://localhost:${process.env.PORT || 5173}/preview.html`);
  await page.waitForFunction(() => window.app && window.app.views && window.app.views.length, null, { timeout: 60000 });
  await page.evaluate((scene) => { window.app.show('scene'); if (scene) window.app.view.pick(scene); window.app.pause(true); }, process.env.SCENE || '');
  await page.addStyleTag({ content: '#panel, .bar, .stats, .ticker, .toast, .deck, .tools, .hints, .glass, .who { display: none !important; }' });
  await page.waitForFunction(() => window.app.view.ready, null, { timeout: 120000 });
  const shots = [];
  for (const spec of times.split(/\s+/).filter(Boolean)) {
    const [t, cam] = spec.split('@');
    const said = await page.evaluate(([t, cam, js]) => {
      const v = window.app.view, s = v.show;
      v.seek(+t);
      v.free = false;
      if (/^[a-z]/.test(cam || '')) {
        // a hand close up: who, which, and where the camera is from it
        const [who, hand, off = '0.25,0.15,0.4', fov = '30'] = cam.split(':'), at = s.who[who].actor.flex.grips[hand].getWorldPosition(s.view.at.clone());
        v.look = { from: at.clone().add(at.clone().set(...off.split(',').map(Number))), at, fov: +fov };
      } else {
        const [from, at, fov] = (cam || '').split('>').map((p) => p.split(',').map(Number));
        v.look = cam ? { from: s.view.from.clone().set(...from), at: s.view.at.clone().set(...at), fov: fov ? fov[0] : 40 } : null;
      }
      return (s.view.name + (s.line ? '  "' + s.line.text + '"' : '')) + (js ? '  ' + String(new Function('v', 's', 'app', `return (${js})`)(v, s, window.app)) : '');
    }, [t, cam, process.env.SCENE_JS || '']);
    await page.waitForTimeout(250);
    console.log(`${t}: ${said}`);
    shots.push({ t, png: (await page.screenshot()).toString('base64') });
  }
  if (errors.length) console.error(errors.slice(0, 10).join('\n'));
  await page.close();
  const n = +cols, sheet = await browser.newPage({ viewport: { width: w * Math.min(n, shots.length), height: h * Math.ceil(shots.length / n) }, deviceScaleFactor: 1 });
  await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${Math.min(n, shots.length)},${w}px);background:#000">${shots.map((s) => `<div style="position:relative;height:${h}px"><img src="data:image/png;base64,${s.png}" style="display:block"><b style="position:absolute;left:4px;top:2px;font:700 13px monospace;color:#fff;background:#000a;padding:1px 5px">${s.t}</b></div>`).join('')}</body>`);
  await sheet.waitForFunction(() => [...document.images].every((i) => i.complete));
  await sheet.screenshot({ path: out });
  await browser.close();
})();
