// Dev tool: pictures of animals, by a spec or by a few words (the dev server must run; PORT= for another port).
//   node scripts/animals.cjs out.png --species dog                      the usual look at one: six sides and close-ups
//   node scripts/animals.cjs out.png --species dog --breeds             every breed, from the front and the side
//   node scripts/animals.cjs out.png --species dog --clip Walk,Run      clips as strips, eight moments each (--n 10, --yaw 90)
//   node scripts/animals.cjs out.png --species dog --clips              every clip, four moments each, in as many sheets as it takes (out-1.png …)
//   node scripts/animals.cjs out.png --species dog --wear collar,bandana   things it wears, two sides each
//   node scripts/animals.cjs out.png spec.json                          cells as demo/animals-sheet.ts has them
// With any of them: --breed husky, --set '{"style":"cartoon","detail":0.6}' (laid over the config), --clay, --glb, --w 420 --h 360.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');

// (as the dev server writes it: a file asked for in another spelling would be another module)
const ROOT = require('node:path').resolve(__dirname, '..').replace(/\\/g, '/').replace(/^[a-z]:/, (d) => d.toUpperCase());
const args = process.argv.slice(2), out = args[0], o = {};
for (let i = 1; i < args.length; i++) if (args[i].startsWith('--')) o[args[i].slice(2)] = args[i + 1] === undefined || args[i + 1].startsWith('--') ? true : args[++i]; else o.spec = args[i];
const n = (k, d) => (o[k] === undefined ? d : Number(o[k]));

// So many browsers at a time and no more, whoever starts them: a dozen at once take all the memory there is, and none of them finishes.
const { mkdirSync, rmSync, writeFileSync } = require('node:fs'), { join } = require('node:path'), SLOTS = join(require('node:os').tmpdir(), 'flexoid-sheets');
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
async function slot(most = Number(process.env.SHEETS || 6)) {
  mkdirSync(SLOTS, { recursive: true });
  for (let t = 0; ; t++) {
    for (let i = 0; i < most; i++) {
      const f = join(SLOTS, String(i));
      try { writeFileSync(f, String(process.pid), { flag: 'wx' }); process.on('exit', () => rmSync(f, { force: true })); return; } catch { /* taken */ }
      // (one whose owner is gone is free again)
      try { const pid = Number(readFileSync(f, 'utf8')); if (pid && !alive(pid)) rmSync(f, { force: true }); } catch { /* just let go */ }
    }
    if (t === 60) console.error('waiting for the other sheets to be done…');
    await new Promise((r) => setTimeout(r, 200 + Math.random() * 300));
  }
}

(async () => {
  await slot();
  const browser = await chromium.launch({ args: process.env.SOFT ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
  const base = { species: o.species, ...(o.breed ? { breed: o.breed } : {}), ...(o.set ? JSON.parse(o.set) : {}) }, more = { ...(o.clay ? { clay: true } : {}), ...(o.glb ? { glb: true } : {}) };
  const url = `http://localhost:${process.env.PORT || 5173}/animals-sheet.html`;
  // (somebody saving a file is not to load the page anew while it draws)
  const still = (page) => page.route('**/@vite/client', (r) => r.fulfill({ contentType: 'text/javascript', body: 'const no = () => {}; export const createHotContext = () => new Proxy({}, { get: () => no }), updateStyle = no, removeStyle = no, injectQuery = (u) => u; export class ErrorOverlay {}' }));
  const about = async () => {
    const page = await browser.newPage();
    await still(page);
    await page.addInitScript((root) => { window.__ROOT = root; }, ROOT);
    await page.goto(url.replace('animals-sheet.html', 'animals-ask.html') + '#' + o.species + '/' + (base.breed || ''));
    await page.waitForFunction(() => window.__about, null, { timeout: 45000 });
    const a = await page.evaluate(() => window.__about);
    await page.close();
    return a;
  };
  const shoot = async (spec, file) => {
    const rows = Math.ceil(spec.cells.length / spec.cols), page = await browser.newPage({ viewport: { width: spec.cols * spec.w, height: rows * spec.h }, deviceScaleFactor: 1 }), errors = [];
    await still(page);
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e.stack || e)));
    // (a file made since the server started is not in its list: it is asked for by its place on the disk)
    await page.addInitScript(([s, root]) => { window.__SPEC = s; window.__ROOT = root; }, [spec, ROOT]);
    // (asked for anew each time, or the server's list of species is as old as its last look)
    await page.route('**/animals-sheet.ts*', (r) => (r.request().url().includes('x=') ? r.continue() : r.continue({ url: `${r.request().url()}${r.request().url().includes('?') ? '&' : '?'}x=${Date.now()}` })));
    await page.goto(url, { timeout: 60000 });
    // (a page that has thrown will never be done)
    await page.waitForFunction(() => window.__done === true, null, { timeout: Number(process.env.WAIT || 55) * 1000 }).catch(() => console.error('TIMEOUT: the sheet did not finish (the errors above it say why; WAIT=120 gives it longer)'));
    const said = errors.filter((e) => !/PCFSoftShadowMap|GPU stall/.test(e));
    if (said.length) console.error(said.slice(0, 8).join('\n'));
    const log = await page.evaluate(() => window.__log || {});
    console.log(file, spec.cells.length, 'cells; built in ms:', Object.values(log).join(', '));
    // (straight from the canvas, with the words laid over it there: a screenshot waits for a frame, which a busy machine does not give in time)
    const data = await page.evaluate(() => window.__picture && window.__picture());
    if (data) require('node:fs').writeFileSync(file, Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
    else await page.screenshot({ path: file, timeout: 60000 });
    await page.close();
  };
  const w = n('w', 420), h = n('h', 360);
  if (o.spec) await shoot(JSON.parse(readFileSync(o.spec, 'utf8')), out);
  else if (o.breeds) {
    const a = await about();
    await shoot({ cols: Math.min(6, a.breeds.length), w: n('w', 340), h: n('h', 300), cells: [35, 90].flatMap((yaw) => Array.from({ length: Math.ceil(a.breeds.length / 6) * 6 }, (_, i) => a.breeds[i]).slice(0, a.breeds.length <= 6 ? a.breeds.length : undefined).map((b) => (b ? { animal: { ...base, breed: b }, yaw, clip: 'Idle', ...more } : { animal: null }))) }, out);
  } else if (o.clip) {
    const N = n('n', 8), names = o.clip.split(',');
    await shoot({ cols: N, w: n('w', 260), h: n('h', 220), cells: names.flatMap((clip) => Array.from({ length: N }, (_, i) => ({ animal: base, clip, u: i / N, yaw: n('yaw', 90), pitch: n('pitch', 8), ...more }))) }, out);
  } else if (o.clips) {
    const a = await about(), per = 12, sheets = [];
    for (let i = 0; i < a.clips.length; i += per) sheets.push(a.clips.slice(i, i + per));
    await Promise.all(sheets.map((s, k) => shoot({ cols: 12, w: n('w', 170), h: n('h', 150), cells: s.flatMap((clip) => [0.12, 0.38, 0.62, 0.88].map((u) => ({ animal: { detail: 0.6, ...base }, clip, u, yaw: n('yaw', 70), ...more }))) }, out.replace(/\.png$/, `-${k + 1}.png`))));
  } else if (o.wear) {
    const a = await about(), slot = Object.fromEntries(a.wear.map((x) => [x.id, x.slot])), ids = o.wear === true ? a.wear.map((x) => x.id) : o.wear.split(',');
    await shoot({ cols: 6, w: n('w', 340), h: n('h', 300), cells: ids.flatMap((id) => [30, 90, 215].map((yaw) => ({ animal: { ...base, wear: { [slot[id]]: id } }, yaw, label: `${id} ${yaw}`, ...(slot[id] === 'neck' || slot[id] === 'head' || slot[id] === 'face' ? { at: 'head', zoom: 0.8 } : {}), ...more }))) }, out);
  } else {
    const c = o.anim || 'Idle';
    await shoot({ cols: 3, w, h, cells: [{ yaw: 35 }, { yaw: 90 }, { yaw: 0 }, { yaw: 205 }, { yaw: 40, at: 'head', zoom: 1.1 }, { yaw: 90, at: 'head', zoom: 1.1 }, { yaw: 0, at: 'head', zoom: 1.1 }, { yaw: 60, pitch: 45 }, { yaw: 40, clay: true, label: 'clay' }].map((x) => ({ animal: base, clip: c, ...x, ...more })) }, out);
  }
  await browser.close();
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
