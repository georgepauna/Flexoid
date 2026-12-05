/**
 * Grade a game build by what it loses against the full build: every preset
 * from three sides, the full build and the game build side by side, and the
 * share of pixels that differ strongly between the two.
 *
 *   npx tsx scripts/dev/lod-grade.ts spec /tmp/g0- '{"lod":0}'    → /tmp/g0-0.json …, six presets a sheet
 *   for f in /tmp/g0-*.json; do node scripts/shot.cjs $f ${f%.json}.png; done
 *   npx tsx scripts/dev/lod-grade.ts score /tmp/g0- [rows]         → the worst views, the median and the worst
 *
 * `spec` takes any `GameOptions` as JSON, then `ink=0` for sheets without ink
 * lines, `detail=0.6` for the full build's density and `scale=1` for smaller
 * cells (1.5: 330 × 570 px, the figure about 500 px tall). A pixel differs
 * strongly when a colour channel is off by more than 60 of 255 after a slight
 * blur, which forgives a line that moved by a pixel and counts one that is gone.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import '../../src/node';
import { PRESETS } from '../../src';

const [mode, prefix, ...rest] = process.argv.slice(2);
if ((mode !== 'spec' && mode !== 'score') || !prefix) {
  console.log("Usage: lod-grade.ts spec <prefix> '<GameOptions as JSON>' [ink=0] [detail=N] [scale=N]\n       lod-grade.ts score <prefix> [rows]");
  process.exit(1);
}
const COLS = 12, PER = 6, LABEL = 20;
const VIEWS = [{ yaw: 25, anim: 'Idle', time: 0 }, { yaw: 205, anim: 'Idle', time: 0 }, { yaw: 70, anim: 'Run', time: 0.3 }];

if (mode === 'spec') {
  const game = JSON.parse(rest.find((a) => a.startsWith('{')) ?? 'true');
  const kv = Object.fromEntries(rest.filter((a) => !a.startsWith('{') && a.includes('=')).map((a) => a.split('=')));
  const scale = Number(kv.scale ?? 1.5);
  const names = Object.keys(PRESETS);
  for (let part = 0; part * PER < names.length; part++) {
    const cells: object[] = [];
    for (const name of names.slice(part * PER, (part + 1) * PER))
      for (const view of VIEWS) {
        cells.push({ config: name, ...view, dist: 2.3, label: name, ...(kv.detail ? { detail: Number(kv.detail) } : {}) });
        cells.push({ config: name, ...view, dist: 2.3, game });
      }
    writeFileSync(`${prefix}${part}.json`, JSON.stringify({ cols: COLS, w: Math.round(220 * scale), h: Math.round(380 * scale), ...(kv.ink === '0' ? { ink: false } : {}), cells }));
  }
  console.log(`${Math.ceil(names.length / PER)} sheets: ${prefix}0.json …`);
  process.exit(0);
}

/** An 8-bit RGB or RGBA PNG as rows of RGB. */
function readPng(file: string): { w: number; h: number; rgb: Float32Array } {
  const b = readFileSync(file);
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), n = b[25] === 6 ? 4 : 3;
  if (b[24] !== 8 || (b[25] !== 2 && b[25] !== 6) || b[28]) throw new Error(`${file}: not an 8-bit RGB(A) PNG`);
  const data: Buffer[] = [];
  for (let at = 8; at < b.length; ) {
    const len = b.readUInt32BE(at);
    if (b.toString('latin1', at + 4, at + 8) === 'IDAT') data.push(b.subarray(at + 8, at + 8 + len));
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(data)), stride = w * n;
  const px = new Uint8Array(h * stride), rgb = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)], row = y * stride, src = y * (stride + 1) + 1;
    for (let i = 0; i < stride; i++) {
      const left = i >= n ? px[row + i - n] : 0, up = y ? px[row - stride + i] : 0, diag = y && i >= n ? px[row - stride + i - n] : 0;
      let add = 0;
      if (filter === 1) add = left;
      else if (filter === 2) add = up;
      else if (filter === 3) add = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - diag, a = Math.abs(p - left), c = Math.abs(p - up), d = Math.abs(p - diag);
        add = a <= c && a <= d ? left : c <= d ? up : diag;
      }
      px[row + i] = (raw[src + i] + add) & 255;
    }
    for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) rgb[(y * w + x) * 3 + c] = px[row + x * n + c];
  }
  return { w, h, rgb };
}

/** A Gaussian blur of 1.5 px, in place. */
function blur(im: { w: number; h: number; rgb: Float32Array }): void {
  const R = 4, k = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / (2 * 1.5 * 1.5)));
  const sum = k.reduce((a, v) => a + v, 0);
  const { w, h, rgb } = im, tmp = new Float32Array(rgb.length);
  for (const [src, dst, dx, dy] of [[rgb, tmp, 1, 0], [tmp, rgb, 0, 1]] as const)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        for (let c = 0; c < 3; c++) {
          let v = 0;
          for (let i = -R; i <= R; i++) v += k[i + R] * src[(Math.min(h - 1, Math.max(0, y + i * dy)) * w + Math.min(w - 1, Math.max(0, x + i * dx))) * 3 + c];
          dst[(y * w + x) * 3 + c] = v / sum;
        }
}

const rows: { strong: number; mean: number; what: string }[] = [];
for (let part = 0; existsSync(`${prefix}${part}.json`); part++) {
  const spec = JSON.parse(readFileSync(`${prefix}${part}.json`, 'utf8')) as { cols: number; w: number; h: number; cells: { config: string; yaw: number; anim: string }[] };
  const im = readPng(`${prefix}${part}.png`);
  blur(im);
  for (let i = 0; i + 1 < spec.cells.length; i += 2) {
    const x0 = (i % spec.cols) * spec.w, y0 = Math.floor(i / spec.cols) * spec.h;
    let strong = 0, total = 0;
    for (let y = y0 + LABEL; y < y0 + spec.h; y++)
      for (let x = x0; x < x0 + spec.w; x++) {
        const a = (y * im.w + x) * 3, b = a + spec.w * 3;
        const d = Math.max(Math.abs(im.rgb[a] - im.rgb[b]), Math.abs(im.rgb[a + 1] - im.rgb[b + 1]), Math.abs(im.rgb[a + 2] - im.rgb[b + 2]));
        if (d > 60) strong++;
        total += d;
      }
    const n = spec.w * (spec.h - LABEL), c = spec.cells[i];
    rows.push({ strong: (strong / n) * 100, mean: total / n, what: `${c.config}, ${c.anim} from ${c.yaw}°` });
  }
}
if (!rows.length) throw new Error(`No sheets at ${prefix}0.json and ${prefix}0.png`);
rows.sort((a, b) => b.strong - a.strong || b.mean - a.mean);
for (const r of rows.slice(0, Number(rest[0] ?? 10))) console.log(`${r.strong.toFixed(2)}% differ strongly, mean difference ${r.mean.toFixed(2)} of 255   ${r.what}`);
const mid = (v: number[]) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)];
console.log(`${rows.length} views. Differ strongly: median ${mid(rows.map((r) => r.strong)).toFixed(2)}%, worst ${rows[0].strong.toFixed(2)}%. Mean difference: median ${mid(rows.map((r) => r.mean)).toFixed(2)}, worst ${Math.max(...rows.map((r) => r.mean)).toFixed(2)} of 255.`);
