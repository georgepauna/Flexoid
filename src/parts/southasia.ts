import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG, lerp, noise1, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import type { Skin } from '../core/bones';
import { Cover, Ctx, registerPart } from './types';
import { BACK, band, FRONT, HIP_LENGTH, INK, LAYER, near, OWN_THIGH, armholeSeam, piping, pleatLines, seat, seatCover, shoulderCaps, skinAt, skirt, skirtLines, SkirtOpts, sleeveTube, spread, strokes, torsoEase, torsoStrokes, trouserLegs, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bustLines, collarTrim, Fit, fitted, fittedSleeves, Line, neckline, torsoCover, vneck } from './tops';
import { bootCovers, BootSpec, collar as bootCollar, footEdge, rimLine, seam, SHAFT, shaft, shoe, sole as bootSole, upper, welt } from './boots';
import { bandFrame, gapOf, lineOf } from './hats';
import { curtain, onHead } from './hair';
import { armGap, hipSkin, on, shinGap } from './gear';
import { armGapH, hanger, hipHang, hung, onSkirt, overSkirts } from './historic';
import { backScale, baldric, stand } from './back';
import { dressed, fall, hangs, loop } from './lie';
import { girdleShawl, toeTip } from './caravan';
import { lapStrip } from './steppe';
import { filed } from './worlds';

/**
 * From the snows to the spice coast: cotton so fine that a coat of it goes through a ring, printed, painted and dyed in
 * every colour there is, silk for the court and brass for the temple. Coats tie under the arm and flare from the waist,
 * trousers bunch at the ankle, skirts are gathered from ten yards. (The long shirt, the draped cloths and the full
 * trousers are in `nations.ts`, the wound turban and the veil in `historic.ts`.)
 */

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
const GOLD = '#d9a640', THREAD = { label: 'Gold thread', color: '#dca24a', kind: 'braid' } as const;

/** Rings of bunched cloth where a sleeve or a trouser leg cut a hand too long is pushed up: a ripple that fades out up the limb. */
const bunched = (L: number, end: number, reach: number, depth: number, pitch = 0.019) => (th: number, t: number) => { const h = (end - t) * L; return h > reach ? 0 : depth * (1 - smoothstep(reach * 0.45, reach, h)) * (0.5 + 0.5 * Math.sin((h / pitch) * TAU + 0.9 * Math.sin(th * 2 + h * 40))); };
/** `fittedSleeves` for a sleeve that is bunched: as many rows as its ripples ask for. */
function bunchedSleeves(c: Ctx, channel: string, end: number, sl: Fit, neck: Line, reach: number, pitch: number, ink?: string): void {
  const arm = c.t.armL, AL = arm.length;
  shoulderCaps(c, channel, (ax) => sl(90 * DEG, arm.tOf(Math.max(ax, c.d.shX))), neck);
  if (ink) armholeSeam(c, ink, sl);
  c.sides((side) => sleeveTube(c, channel, c.tube('arm', side), end, sl, { rows: (t) => ((end - t) * AL < reach + 0.015 ? 5.2 / (pitch / AL) : Math.abs(t - arm.m('elbow')) * AL < 0.1 ? 90 : 26) }));
}
const bunchLines = (L: number, end: number, reach: number, pitch = 0.019) => spread(0, Math.floor(reach / pitch) - 1, Math.floor(reach / pitch)).map((i): [number, number, number, number] => { const h = (i + 0.72) * pitch, a = 0.7 * i + 0.4; return [end - h / L, end - (h + 0.004) / L, a, a + 2.1]; });

registerPart({
  id: 'courtcoat',
  slot: 'top',
  ...filed('renaissance-sail southasia'),
  label: 'Court coat with a flared skirt',
  about: 'A coat of the finest white cotton with small flowers woven into it, crossed over the breast and tied with ribbons under the arm, close to the waist and from there down one great gathered skirt to the shin, the sleeves so long that they lie in rings on the forearm; round it a sash of gold thread with its two broad ends hanging before.',
  walks: ['gentry', 'learned', 'townsfolk', 'performer', 'traveller'],
  tags: ['skirted', 'longsleeve'],
  channels: { main: { label: 'Fine cotton', color: '#f0e7d2' }, trim: { ...THREAD, label: 'Edges & sash ends' }, sash: { label: 'Sash', color: '#a8322f' }, sprig: { label: 'Woven flowers', color: '#b8483a' }, leaf: { label: 'Leaves', color: '#4f7a4a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.003, waist = t.m('waist', -0.022), fit: Fit = () => O, neck = vneck(c, 0.055, 0.5), W = FRONT - 1.12;
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt), undefined, 30);
    collarTrim(c, 'trim', neck, O, 0.014);
    const slant = lapStrip(c, 'trim', fit, { W, neck, waist: t.m('chest', -0.095), half: 0.05, from: FRONT - 0.02, cols: 3, lift: () => 0.0016 });
    // the ribbons it is tied with, at the breast and at the waist
    for (const [i, tt] of [t.m('chest', -0.03), t.m('chest', -0.095)].entries()) {
      if (c.torn && i) continue;
      const a = slant(tt), p = on(t, tt, a - 0.04, O + 0.005), sk = skinAt(t, tt);
      ball(c.m('sash'), facing(p.p, p.n, [0.0085, 0.007, 0.0055]), sk, { rows: 4, cols: 8 });
      for (const s of [1, -1]) { const e = on(t, tt - 0.055 / L, a - 0.04 + s * 0.07, O + 0.004).p, m = on(t, tt - 0.022 / L, a - 0.04 + s * 0.05, O + 0.008).p; sweep(c.m('sash'), [p.p, m, e], (): [number, number] => [0.0058, 0.0014], sk, { cols: 5, caps: true, up: X }); }
    }
    const end = arm.m('wrist', -0.004), base = fitted(c, O - 0.003, { tight: 0.002, slack: 0.003, folds: 0.002 }), ring = bunched(AL, end, 0.15, 0.0062), sl: Fit = (th, tt) => base(th, tt) + ring(th, tt);
    bunchedSleeves(c, 'main', end, sl, neck, 0.15, 0.019, 'ink');
    c.sides((side) => { const tube = c.tube('arm', side); strokes(c, 'ink', tube, (th, tt) => sl(th, tt) + 0.0006, bunchLines(AL, end, 0.14), { width: 0.0015, n: 12 }); band(c, 'trim', tube, end - 0.012 / AL, end + 0.002 / AL, O + 0.001, 0.0024); });
    // the woven flowers, five petals on a leaf
    const sprig = (p: Vector3, n: Vector3, sk: Skin) => {
      const u = new Vector3().crossVectors(Y, n).normalize(), v = new Vector3().crossVectors(n, u).normalize(), at = (x: number, y: number) => p.clone().addScaledVector(u, x).addScaledVector(v, y);
      ball(c.m('sprig'), facing(at(0, 0.009), n, [0.0122, 0.0112, 0.0016]), sk, { rows: 2, cols: 10, warp: (q) => { const k = 1 + 0.24 * Math.cos(5 * Math.atan2(q.y, q.x)); q.x *= k, q.y *= k; } });
      ball(c.m('leaf'), facing(at(0, -0.011), n, [0.0044, 0.0112, 0.0013]), sk, { rows: 2, cols: 6 });
    };
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.4 : 0.24, offset: O, flare: 0.42, pleats: 15, pleatDepth: 0.026, cols: 92, clear: 0.022, seat: 0.08, rows: 24, bloom: 0.005, ...OWN_THIGH };
    // (the woven flowers on it, in rows that shift by half)
    skirt(c, 'main', { ...shape, sewn: (at) => { for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const a = ((i + (r % 2) / 2) / 9) * TAU; if (r < 2 && Math.min(a, TAU - a) < 0.32) continue; const q = at(FRONT + a, 0.24 + 0.2 * r, 0.0012); sprig(q.p, q.n, q.s); } } });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.06, 0.88], 0.007);
    if (!c.ragged) skirt(c, 'trim', { ...shape, range: [0.955, 0.99], extra: 0.0018, lip: 0 });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const th = FRONT + ((i + (r % 2) / 2 + 0.25) / 6) * TAU, tt = lerp(waist + 0.075 / L, t.m('chest', 0.03), r / 2); if (Math.abs(Math.cos(th)) > 0.88 || Math.abs(th - slant(tt)) < 0.2 || tt > neck(th) - 0.05 / L) continue; const q = on(t, tt, th, O + 0.001); sprig(q.p, q.n, skinAt(t, tt)); }
    bustLines(c, 'ink', fit, { under: false });
    // the sash: wound flat, with two broad ends down the front
    band(c, 'sash', t, waist - 0.026 / L, waist + 0.026 / L, O + 0.002, 0.006, { cols: 48 });
    for (const y of [-0.009, 0.008]) strokes(c, 'ink', t, O + 0.0086, [[waist + y / L, waist + (y + 0.005) / L, 0.4, 5.6]], { width: 0.0014, n: 30 });
    if (c.torn) return;
    for (const [da, f, ex] of [[0.05, 0.62, 0.0065], [-0.17, 0.54, 0.009]]) {
      const th: [number, number] = [FRONT + da - 0.095, FRONT + da + 0.095];
      skirt(c, 'sash', { ...shape, theta: th, range: [0.0, f - 0.13], extra: ex, lip: 0, cols: 5 });
      skirt(c, 'trim', { ...shape, theta: th, range: [f - 0.135, f], extra: ex + 0.0004, lip: 0.001, cols: 5 });
      if (!c.ragged) for (const x of spread(-0.08, 0.08, 6)) { const y = shape.top - (shape.top - shape.hem) * f, a = onSkirt(c, shape, FRONT + da + x, y + 0.004, ex).p, b = onSkirt(c, shape, FRONT + da + x, y - 0.024, ex).p; sweep(c.m('trim'), [a, b], (q) => 0.0019 + 0.0009 * q, c.rigid('Hips'), { cols: 4, caps: true }); }
    }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.022), c.t.torso.m('collar', -0.09)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.01))],
});

registerPart({
  id: 'studcoat',
  slot: 'top',
  ...filed('medieval-sail southasia'),
  label: 'Quilted coat with gilt nails',
  about: 'A coat to the knee of velvet over a hand\'s breadth of wadding, stitched in lozenges with a gilt nail at every crossing, a plate of steel laced to each breast and one between the shoulders, sleeves of mail coming out from under the short quilted ones, a shawl round the waist: a gate guard, an elephant\'s rider, a hired blade between employers.',
  walks: ['guard', 'rogue', 'traveller'],
  tags: ['outer', 'skirted', 'ease', 'longsleeve', 'thicksleeves'],
  channels: { main: { label: 'Velvet', color: '#7c2430' }, nail: { label: 'Gilt nails & rims', color: GOLD, kind: 'metal' }, plate: { label: 'Plates', color: '#a9afb3', kind: 'metal' }, mail: { label: 'Mail sleeves', color: '#868d95', kind: 'mail' }, trim: THREAD, sash: { label: 'Shawl', color: '#3f6a4f' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer, waist = t.m('waist', -0.03), ease = torsoEase(c), N = 10, H = 0.082;
    // the wadding stands up between the lines of stitches, which cross
    const puff = (th: number, y: number, n = N) => 0.0042 * Math.pow(Math.abs(Math.sin((th - FRONT) * n * 0.5 + (y / H) * Math.PI) * Math.sin((th - FRONT) * n * 0.5 - (y / H) * Math.PI)), 0.5);
    const fit: Fit = (th, tt) => O + ease(th, tt) + puff(th, (tt - waist) * L), neck = neckline(c, 0.004), top = (th: number) => neck(th) - 0.02 / L;
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt), undefined, 44, 80);
    c.loft('main', t, { from: (th) => neck(th) - 0.012 / L, to: t.m('neckBase', 0.036), theta: [FRONT + 0.18, FRONT + TAU - 0.18], steps: 5, lipEnd: 0.006, offset: (k) => lerp(O + 0.001, 0.0125, k) + 0.004 * Math.sin(Math.PI * k) });
    piping(c, 'trim', t, (f) => [t.m('neckBase', 0.035), lerp(FRONT + 0.18, FRONT + TAU - 0.18, f)], 0.0125, 0.0034, 40, 5);
    // stitches and nails
    const chest = t.m('chest', 0.07), rows = Math.floor(((chest - waist) * L) / H), lines: [number, number, number, number][] = [];
    for (let i = 0; i < N; i++) for (let r = 0; r <= rows; r++) for (const s of [1, -1]) { const a = FRONT + (i / N) * TAU, y0 = waist + (r * H) / L, y1 = Math.min(y0 + H / L, chest + 0.02 / L), k = (y1 - y0) * L / H; if (y1 > y0 + 0.01 / L) lines.push([y0 + 0.002 / L, y1, a, a + (s * k * TAU) / N]); }
    strokes(c, 'ink', t, (th, tt) => O + ease(th, tt) + 0.0012, lines, { taper: false, width: 0.0016, n: 8 });
    const lose = (i: number) => c.ragged && c.rand(i) < (c.torn ? 0.55 : 0.25);
    let id = 0;
    for (let r = 0; r <= rows * 2 + 1; r++) for (let i = 0; i < N; i++) { const tt = waist + ((r + 0.02) * H * 0.5) / L, a = FRONT + ((i + (r % 2) / 2) / N) * TAU; if (tt > top(a) - 0.02 / L || lose(id++) || (tt > t.m('chest', -0.02) && Math.abs(Math.cos(a)) > 0.93)) continue; const p = on(t, tt, a, O + ease(a, tt) + 0.0046); ball(c.m('nail'), facing(p.p, p.n, [0.0062, 0.0062, 0.004]), skinAt(t, tt), { rows: 3, cols: 7 }); }
    // sleeves: quilted to above the elbow, mail from there
    const short = arm.m('elbow', 0.07), end = arm.m('wrist', -0.006), qs = fitted(c, O - 0.001, { tight: 0.003, slack: 0.003 }), ml = fitted(c, LAYER.top, { tight: 0.002, slack: 0.003, folds: 0.002 });
    fittedSleeves(c, 'main', short, (th, tt) => qs(th, tt) + puff(th, (tt - short) * AL, 6), { neck, lip: 0.008 });
    c.sides((side) => { const tube = c.tube('arm', side); c.loft('mail', tube, { from: short - 0.03 / AL, to: end, offset: (_k, th, tt) => ml(th, tt), lipEnd: 0.005, rows: 26 }); band(c, 'trim', tube, short - 0.02 / AL, short + 0.002 / AL, qs(0, short) + 0.003, 0.003); band(c, 'trim', tube, end - 0.02 / AL, end + 0.002 / AL, ml(0, end) + 0.0004, 0.0026); for (let i = 0; i < 6; i++) if (!lose(200 + i)) { const p = on(tube, short - H / AL, (i / 6) * TAU + FRONT, qs(0, short) + 0.0024); ball(c.m('nail'), facing(p.p, p.n, [0.0046, 0.0046, 0.0032]), skinAt(tube, short - H / AL), { rows: 3, cols: 7 }); } });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.32 : 0.42), offset: O, flare: 0.16, pleats: 6, pleatDepth: 0.01, cols: 72, ...HIP_LENGTH, bloom: 0.01, rows: 18, theta: [FRONT + 0.05, FRONT + TAU - 0.05] };
    skirt(c, 'main', { ...shape, sewn: (at) => { for (let r = 0; r < 5; r++) for (let i = 0; i < 13; i++) { const a = ((i + (r % 2) / 2 + 0.25) / 13) * TAU; if (lose(300 + r * 20 + i) || Math.min(a, TAU - a) < 0.24) continue; const q = at(FRONT + a, 0.2 + 0.15 * r, 0.001); ball(c.m('nail'), facing(q.p, q.n, [0.0062, 0.0062, 0.0036]), q.s, { rows: 3, cols: 7 }); } } });
    if (!c.ragged) skirt(c, 'trim', { ...shape, range: [0.93, 0.985], extra: 0.002, lip: 0 });
    for (const s of [1, -1]) skirt(c, 'trim', { ...shape, theta: s > 0 ? [FRONT + 0.05, FRONT + 0.15] : [FRONT + TAU - 0.15, FRONT + TAU - 0.05], range: [0, 0.99], extra: 0.0022, lip: 0, cols: 2 });
    // the plates: one on each breast, one behind, each with a gilt rim, a boss and four laces
    for (const [mid, tt, w, h] of [[FRONT - 0.48, t.m('chest', -0.012), 0.35, 0.115], [FRONT + 0.48, t.m('chest', -0.012), 0.35, 0.115], [BACK, t.m('chest', -0.005), 0.5, 0.15]] as const) {
      if (c.torn && mid < FRONT) continue;
      const a = tt - (h * 0.55) / L, b = tt + (h * 0.45) / L, up = (th: number, y: number) => O + ease(th, y) + 0.0066 + 0.0032 * (1 - Math.pow(Math.abs(th - mid) / w, 2));
      c.loft('plate', t, { from: a, to: b, theta: [mid - w, mid + w], steps: 6, cols: 10, lipStart: 0.004, lipEnd: 0.004, tear: false, offset: (_k, th, y) => up(th, y) });
      const rim = (f: number): [number, number] => { const q = f * 4, k = q % 1; return q < 1 ? [a, mid - w + 2 * w * k] : q < 2 ? [lerp(a, b, k), mid + w] : q < 3 ? [b, mid + w - 2 * w * k] : [lerp(b, a, k), mid - w]; };
      piping(c, 'nail', t, (f) => rim(Math.min(0.9999, f)), (th, y) => up(th, y) + 0.0008, 0.0036, 40, 5);
      const p = on(t, tt, mid, up(mid, tt)); ball(c.m('nail'), facing(p.p, p.n, [0.0135, 0.0135, 0.0075]), skinAt(t, tt), { rows: 4, cols: 11 });
    }
    girdleShawl(c, 'sash', 'sash', waist - 0.034 / L, waist + 0.034 / L, O + 0.006, { ...shape, theta: undefined, extra: 0.005 }, { knot: FRONT - 0.7, drop: 0.2 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.03)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.006))],
});

registerPart({
  id: 'fandress',
  slot: 'top',
  ...filed('medieval-sail southasia'),
  label: 'Dancer\'s silks with a pleated fan',
  about: 'Ten yards of stiff silk with a broad gold border, made up for dancing: a close bodice with short sleeves, one end drawn across the breast to the shoulder, the skirt parted over the knees and between them a fan of sharp pleats that opens when she bends, a shorter fan at the hips, a girdle of gold plates.',
  walks: ['performer', 'gentry', 'townsfolk'],
  frame: 'feminine',
  tags: ['skirted', 'halfsleeves'],
  channels: { main: { label: 'Silk', color: '#b52a55' }, second: { label: 'Bodice & fans', color: '#1f7a6d' }, trim: { ...THREAD, label: 'Gold border' }, gold: { label: 'Girdle', color: GOLD, kind: 'metal' }, stone: { label: 'Stones', color: '#c9302c', kind: 'glass' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.001, waist = t.m('waist', -0.035), fit: Fit = () => O, neck = neckline(c, 0.032);
    underBriefs(c, 'main');
    bodice(c, 'second', waist, neck, O);
    collarTrim(c, 'trim', neck, O, 0.016);
    const end = arm.m('bicep', 0.02), sl = fitted(c, O - 0.002, { tight: 0.002, slack: 0.001 });
    fittedSleeves(c, 'second', end, sl, { ink: 'ink', neck });
    c.sides((side) => band(c, 'trim', c.tube('arm', side), end - 0.034 / AL, end + 0.002 / AL, sl(0, end) + 0.0004, 0.0026));
    bustLines(c, 'ink', fit, {});
    // the end drawn across: from the right hip over the left shoulder, folded, its border below
    const A0 = Math.PI - 0.25, A1 = 0.95, lo = waist + 0.01 / L, hi = neck(A1) - 0.004 / L, path = (f: number): [number, number] => [lerp(lo, hi, Math.pow(f, 1.12)), lerp(A0, A1, smoothstep(-0.12, 1.05, f))];
    const sashAt = (off: number, u: number) => (f: number): [number, number] => { const [tt, a] = path(f); return [tt + (u * (0.8 + 0.2 * (1 - f))) / L, a + u * 1.6 * (1 - 0.4 * f) + off]; };
    for (const [u, ch, w] of [[-0.028, 'trim', 0.0125], [-0.008, 'main', 0.0115], [0.0095, 'main', 0.0115], [0.0265, 'main', 0.0105]] as const) {
      const at = sashAt(0, u), pts = spread(0, 1, 22).map((f) => { const [tt, a] = at(f); return on(t, tt, a, O + 0.0058 + 0.0012 * (u > 0 ? 1 : 0)); }), skins = spread(0, 1, 22).map((f) => skinAt(t, at(f)[0]));
      sweep(c.m(ch), pts.map((p) => p.p), (): [number, number] => [w, 0.0034], (p) => skins[pts.reduce((b, q, i) => (q.p.distanceToSquared(p) < pts[b].p.distanceToSquared(p) ? i : b), 0)], { cols: 7, caps: true, up: Y });
    }
    // the skirt, close, with a border at the foot; and the fans
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.34 : 0.17, offset: O, flare: 0.14, pleats: 7, pleatDepth: 0.01, cols: 70, clear: 0.02, seat: 0.07, rows: 22, bloom: 0.003, ...OWN_THIGH };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.9, 0.985], extra: 0.0018, lip: 0 });
    skirtLines(c, 'ink', shape, [FRONT + 1.0, FRONT - 1.0, FRONT + 1.7, FRONT - 1.7, BACK - 0.4, BACK + 0.4], [0.12, 0.88], 0.007);
    const fan = (half: number, n: number, to: number, ex: number) => {
      const th: [number, number] = [FRONT - half, FRONT + half];
      for (let i = 0; i < n; i++) {
        const a = lerp(th[0], th[1], i / n), b = lerp(th[0], th[1], (i + 1.3) / n), m = Math.abs((i + 0.5) / n - 0.5) * 2, len = to * (1 - 0.1 * m * m), o: SkirtOpts = { ...shape, theta: [a, b], lip: 0, cols: 3, extra: ex + 0.0011 * (i % 2 ? 1 : 0) };
        skirt(c, 'second', { ...o, range: [0.0, len - 0.045] });
        skirt(c, 'trim', { ...o, range: [len - 0.05, len], extra: o.extra! + 0.0004 });
      }
      skirtLines(c, 'ink', { ...shape, extra: ex + 0.0014 }, spread(th[0], th[1], n + 1), [0.03, to * 0.9], 0.0024);
    };
    fan(0.52, 11, c.torn ? 0.7 : 0.94, 0.0045);
    if (!c.torn) fan(0.68, 13, 0.3, 0.0085);
    // the girdle: plates on a chain, a drop before
    band(c, 'gold', t, waist - 0.02 / L, waist + 0.008 / L, O + 0.0085, 0.0034, { cols: 48 });
    for (let i = 0; i < 15; i++) { if (c.ragged && c.rand(i) < 0.3) continue; const a = FRONT + (i / 15) * TAU, tt = waist - 0.006 / L, p = on(t, tt, a, O + 0.013), big = i === 0 ? 1.7 : 1; ball(c.m('gold'), facing(p.p, p.n, [0.0125 * big, 0.0125 * big, 0.004]), skinAt(t, tt), { rows: 3, cols: 10 }); ball(c.m('stone'), facing(p.p.clone().addScaledVector(p.n, 0.003), p.n, [0.0055 * big, 0.0055 * big, 0.0035]), skinAt(t, tt), { rows: 3, cols: 7 }); }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.035), c.t.torso.m('collar', -0.06)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('bicep', 0.01))],
});

registerPart({
  id: 'tiedjacket',
  slot: 'top',
  ...filed('medieval-machine southasia'),
  label: 'Short jacket tied at the side',
  about: 'A thin cotton jacket to the hip, one front crossed over the other in a curve and tied with strings at the breast and the side, block-printed along its edges, the sleeves pushed up: carters, boatmen, jugglers, pickpockets and everybody\'s cousin.',
  walks: ['labourer', 'performer', 'rogue', 'traveller', 'townsfolk', 'guard'],
  tags: ['skirted', 'longsleeve'],
  channels: { main: { label: 'Cotton', color: '#e9dcbd' }, trim: { label: 'Printed edges', color: '#2f4f86', kind: 'braid' }, print: { label: 'Printed dots', color: '#a5392c' }, tie: { label: 'Strings', color: '#c98a35' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.004, waist = t.m('waist', -0.03), ease = torsoEase(c), fit: Fit = (th, tt) => O + ease(th, tt), neck = vneck(c, 0.1, 0.6), W = FRONT + 0.85;
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt), undefined, 28);
    collarTrim(c, 'trim', neck, O, 0.02);
    const slant = lapStrip(c, 'trim', fit, { W, neck, waist, half: 0.07, from: FRONT + 0.02, lift: () => 0.0018 });
    const end = arm.m('elbow', -0.09), sl = fitted(c, O - 0.002, { tight: 0.004, slack: 0.008, folds: 0.004 }), ring = bunched(AL, end, 0.07, 0.006, 0.022);
    bunchedSleeves(c, 'main', end, (th, tt) => sl(th, tt) + ring(th, tt), neck, 0.07, 0.022, 'ink');
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.06 : 0.13), offset: O, flare: 0.13, pleats: 9, pleatDepth: 0.013, cols: 60, ...HIP_LENGTH, bloom: 0.006 };
    skirt(c, 'main', shape);
    if (!c.ragged) skirt(c, 'trim', { ...shape, range: [0.84, 0.98], extra: 0.0018, lip: 0 });
    skirt(c, 'trim', { ...shape, theta: [W - 0.07, W + 0.07], range: [0, 0.98], extra: 0.0022, lip: 0, cols: 3 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.04, 0.6], 0.006);
    piping(c, 'tie', t, (f) => [waist, f * TAU], (th, tt) => fit(th, tt) + 0.0016, 0.0034, 44, 5);
    for (const tt of [t.m('chest', -0.05), waist]) {
      const a = slant(tt) + 0.09, p = on(t, tt, a, fit(a, tt) + 0.005), sk = skinAt(t, tt);
      ball(c.m('tie'), facing(p.p, p.n, [0.008, 0.0065, 0.005]), sk, { rows: 4, cols: 7 });
      if (c.torn) continue;
      for (const s of [1, -1]) { const b = tt === waist, y = p.p.y - 0.075 - 0.02 * (s > 0 ? 1 : 0), e = b ? onSkirt(c, shape, a + s * 0.09, y, 0.007).p : on(t, tt - 0.06 / L, a + s * 0.07, O + ease(a, tt) + 0.004).p; sweep(c.m('tie'), [p.p, p.p.clone().lerp(e, 0.45).addScaledVector(p.n, 0.005), e], (f) => 0.0028 + (f > 0.85 ? 0.0018 : 0), sk, { cols: 5, caps: true }); }
    }
    // dots printed in rows
    for (let r = 0; r < 6; r++) for (let i = 0; i < 14; i++) { const th = FRONT + ((i + (r % 2) / 2) / 14) * TAU, tt = lerp(waist + 0.03 / L, t.m('chest', 0.075), r / 5); if (Math.abs(Math.cos(th)) > 0.88 || tt > neck(th) - 0.03 / L || Math.abs(th - slant(tt)) < 0.14) continue; const q = on(t, tt, th, fit(th, tt) + 0.0008); ball(c.m('print'), facing(q.p, q.n, [0.0036, 0.0044, 0.0009]), skinAt(t, tt), { rows: 2, cols: 6 }); }
    bustLines(c, 'ink', fit, { under: false });
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('waist', 0.07), t.m('waist', 0.03), -1.3, -0.8], [t.m('waist', 0.07), t.m('waist', 0.03), 1.3, 0.8]], {}, BACK);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.13)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('elbow', -0.07))],
});

// ---- legs and feet --------------------------------------------------------------------------------

const BUNCH = 0.21, bunchEnd = (c: Ctx) => c.t.legL.m('ankle', 0.004);
registerPart({
  id: 'bunchtrousers',
  slot: 'bottom',
  ...filed('medieval-modern southasia'),
  label: 'Trousers bunched at the ankle',
  about: 'Trousers easy at the hip, tight from the knee down and cut half an arm\'s length too long, so that they sit in a stack of rings from the calf to the heel: under a long coat at court, under a short jacket on the parade ground, on anyone who rides.',
  walks: ['guard', 'gentry', 'performer', 'traveller', 'rogue', 'townsfolk', 'learned', 'labourer'],
  tags: ['trousers'],
  channels: { main: { label: 'Cotton', color: '#e8dfc9' }, band: { label: 'Drawstring', color: '#a8432e' }, ink: INK },
  build(c) {
    const B = LAYER.bottom, leg = c.t.legL, L = leg.length, top = seat(c, 'main', B), end = bunchEnd(c), T = c.t.torso, TL = T.length, ring = bunched(L, end, BUNCH, 0.0075, 0.0215), stop = (sgn: number) => (c.torn && sgn < 0 ? leg.m('knee', 0.02) : end);
    const off = (th: number, t: number) => B + 0.001 + 0.012 * smoothstep(0.03, 0.2, t) * (1 - smoothstep(leg.m('knee', -0.2), leg.m('knee', 0.02), t)) * (0.7 + 0.3 * near(th, BACK, 1.5)) + ring(th, t);
    trouserLegs(c, 'main', stop, (_k, th, t) => off(th, t), 0.005, (t) => ((end - t) * L < BUNCH + 0.02 ? 5 / (0.0215 / L) : Math.abs(t - leg.m('knee')) * L < 0.12 ? 100 : 28));
    c.sides((side, sgn) => {
      if (c.torn && sgn < 0) return;
      const tube = c.tube('leg', side);
      strokes(c, 'ink', tube, (th, t) => off(th, t) + 0.0006, bunchLines(L, end, BUNCH - 0.02, 0.0215), { width: 0.0018, n: 14 });
      strokes(c, 'ink', tube, (th, t) => off(th, t) + 0.0005, [[leg.m('knee', -0.02), leg.m('knee', -0.035), BACK - 0.9, BACK + 0.7], [leg.m('knee', 0.02), leg.m('knee', 0.03), BACK - 0.6, BACK + 0.9], [0.09, 0.16, sgn > 0 ? 2.4 : 0.7, sgn > 0 ? 1.7 : 1.4]], { width: 0.002 });
    });
    band(c, 'main', T, top - 0.024 / TL, top + 0.002 / TL, B, 0.004);
    piping(c, 'band', T, (f) => [top - 0.011 / TL, FRONT - 0.3 + 0.6 * f], B + 0.0045, 0.0022, 8, 5);
    for (const s of [1, -1]) piping(c, 'band', T, (f) => [top - (0.013 + 0.09 * f) / TL, FRONT + s * (0.02 + 0.06 * f)], B + 0.0048, 0.0026, 5, 5);
  },
  covers: (c) => { const l = bunchEnd(c), out: Cover[] = [seatCover(c, c.t.torso.m('belt', 0.035)), { tube: 'legL', from: 0, to: l - 0.02 }, { tube: 'legR', from: 0, to: (c.torn ? c.t.legL.m('knee', -0.01) : l) - 0.02 }]; return out; },
});

registerPart({
  id: 'mirrorskirt',
  slot: 'bottom',
  ...filed('medieval-machine southasia'),
  label: 'Gathered skirt with little mirrors',
  about: 'A skirt to the ankle gathered from ten yards of cotton onto a cord, dyed in one strong colour with a printed border a foot deep, and sewn all over with coin-sized mirrors that throw spots of light on the wall when she turns: a market in the desert, a well, a wedding.',
  walks: ['townsfolk', 'performer', 'labourer', 'gentry', 'traveller'],
  frame: 'feminine',
  channels: { main: { label: 'Cotton', color: '#c8542c' }, border: { label: 'Broad border', color: '#7a1f3a' }, trim: { ...THREAD, label: 'Needlework' }, mirror: { label: 'Mirrors', color: '#dfe8ec', kind: 'metal' }, cord: { label: 'Cord & tassels', color: '#2f6a5a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, B = LAYER.bottom + 0.001, top = t.m('belt', 0.05);
    underBriefs(c, 'main');
    const shape: SkirtOpts = { top: t.sOf(top), hem: c.torn ? 0.24 : 0.09, offset: B, flare: 0.5, pleats: 16, pleatDepth: 0.027, cols: 96, clear: 0.02, seat: 0.08, rows: 24, bloom: 0.008, ...OWN_THIGH };
    // (each mirror in a ring of needlework)
    skirt(c, 'main', { ...shape, sewn: (at) => {
      for (const [r, v] of [0.29, 0.4, 0.62, 0.86].entries()) for (let i = 0; i < 10; i++) {
        if (c.ragged && c.rand(r * 16 + i) < (c.torn ? 0.6 : 0.3)) continue;
        const q = at(FRONT + ((i + (r % 2) / 2 + 0.25) / 10) * TAU, v, 0.0022), k = v > 0.8 ? 1.25 : 1;
        ball(c.m('trim'), facing(q.p, q.n, [0.0178 * k, 0.0178 * k, 0.0026]), q.s, { rows: 2, cols: 12 });
        ball(c.m('mirror'), facing(q.p.addScaledVector(q.n, 0.0016), q.n, [0.0115 * k, 0.0115 * k, 0.003]), q.s, { rows: 2, cols: 10 });
      }
    } });
    skirt(c, 'border', { ...shape, range: [0.75, 0.985], extra: 0.0014, lip: 0 });
    for (const [a, b] of [[0.735, 0.765], [0.955, 0.988], [0.5, 0.52]]) skirt(c, 'trim', { ...shape, range: [a, b], extra: 0.0022, lip: 0 });
    // (none in the middle, where the cloth between two parted legs draws a line out into a strip)
    skirtLines(c, 'ink', { ...shape, extra: 0.0012 }, pleatLines(shape).filter((a) => !near(a, FRONT, 0.12) && !near(a, BACK, 0.12)), [0.05, 0.93], 0.0075);
    band(c, 'trim', t, top - 0.03 / L, top + 0.003 / L, B, 0.0046);
    for (const [da, len] of [[-0.06, 0.15], [0.05, 0.2]]) { if (c.torn) break; const a = FRONT + 0.75, p = on(t, top - 0.012 / L, a, B + 0.007).p, e = onSkirt(c, shape, a + da, p.y - len, 0.007).p, hips = c.rigid('Hips'); sweep(c.m('cord'), [p, p.clone().lerp(onSkirt(c, shape, a + da * 0.5, p.y - len * 0.5, 0.007).p, 1), e], 0.0026, hips, { cols: 5 }); sweep(c.m('cord'), [e.clone().addScaledVector(Y, 0.008), e, e.clone().addScaledVector(Y, -0.034)], (f) => 0.0048 + 0.003 * Math.min(1, f * 2), hips, { cols: 7, caps: true }); }
  },
  covers: underBriefsCovers,
});

const WORKED: BootSpec = { off: 0.0055, top: 0.004, topFn: (th) => 0.006 * near(th, BACK, 1.1) - 0.016 * near(th, FRONT, 1.4), sole: 0.0075, margin: 0.0024, toe: 'point', throat: 0.056, shaftOff: (k) => SHAFT - 0.001 + 0.0006 * (1 - k), crisp: 0.4 };
registerPart({
  id: 'workedshoes',
  slot: 'boots',
  ...filed('medieval-modern southasia'),
  label: 'Shoes worked in gold thread',
  about: 'Flat shoes of soft leather cut low round the foot, no left and no right to them, covered to the edge in flowers of gold and coloured thread, the toe drawn out into a thin tongue that curls back over it: they take a week to stop hurting.',
  walks: ['guard', 'gentry', 'performer', 'traveller', 'rogue', 'townsfolk', 'learned', 'labourer'],
  channels: { main: { label: 'Leather', color: '#8a3a26', kind: 'leather' }, sole: { label: 'Sole', color: '#5a3b24', kind: 'leather' }, trim: { label: 'Gold thread', color: '#d9b04a' }, flower: { label: 'Coloured thread', color: '#2f7a78' } },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, WORKED), tb = c.rigid(side === 'L' ? 'LeftToes' : 'RightToes'), k = sh.ft;
      upper(sh, 'main', 28);
      bootSole(sh, 'sole');
      welt(sh, 'trim', 0.0017);
      shaft(sh, 'main');
      bootCollar(sh, 'trim', 0.0026, 0.0004, 20);
      // a flower over the toes with a stem either side of it, and a line back along both quarters
      const at = (z: number, a: number): [number, number] => [sh.fz(z), a * DEG], petals = 6;
      for (let i = 0; i < petals; i++) { const a = (i / petals) * TAU; seam(sh, 'flower', (f) => { const r = 0.0175 * Math.sin(Math.PI * f), b = a + (f - 0.5) * 1.1; return at(0.119 + r * Math.sin(b), 90 + r * 1900 * Math.cos(b)); }, 0.0009, 0.0026, 8); }
      seam(sh, 'trim', (f) => at(0.1195 + 0.0026 * Math.sin(f * TAU), 90 + 5 * Math.cos(f * TAU)), 0.0014, 0.0022, 8);
      for (const s of [1, -1]) seam(sh, 'trim', (f) => at(lerp(0.142, 0.03, f), 90 + s * (20 + 44 * Math.sin(Math.min(1, f * 1.25) * Math.PI * 0.5))), 0.0007, 0.0021, 14);
      if (c.torn && sgn > 0) return;
      const tip = toeTip(sh);
      sweep(c.m('main'), ([[-0.003, -0.016], [0.003, 0.0], [0.014, 0.007], [0.0245, 0.003], [0.0275, -0.008], [0.0215, -0.014]] as const).map(([y, z]) => tip.clone().add(new Vector3(0, y * k, z * k))), (f): [number, number] => [0.0082 * k * (1 - 0.62 * f), 0.0042 * k * (1 - 0.5 * f)], tb, { cols: 7, caps: true, up: X });
    });
  },
  covers: (c) => bootCovers(c, WORKED),
});

const KNOB: BootSpec = { off: 0.0022, top: 0, sole: 0.024, margin: 0.003, toe: 'round', crisp: 0.24 };
registerPart({
  id: 'knobsandals',
  slot: 'boots',
  ...filed('ancient medieval-machine southasia'),
  label: 'Wooden sandals with a toe knob',
  about: 'A sole of light wood carved to the shape of the foot, standing on two low blocks, and nothing to hold it on but a post with a knob between the great toe and the next: teachers, hermits, bathers coming up from the river. The clack can be heard from the next street.',
  walks: ['learned', 'labourer', 'townsfolk', 'gentry'],
  channels: { main: { label: 'Wood', color: '#9a6a3e', kind: 'plastic' }, knob: { label: 'Post & knob', color: '#d9b04a', kind: 'metal' }, inlay: { label: 'Inlay', color: '#ead9ae' }, ink: INK },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, KNOB), tb = c.rigid(side === 'L' ? 'LeftToes' : 'RightToes'), hb = c.rigid(sh.footBone), H = KNOB.sole, k = sh.ft, cx = c.d.hipX * sgn;
      bootSole(sh, 'main');
      // hollowed out between two blocks: an arch in shadow on either side
      for (const e of [1, -1]) { const q = footEdge(sh, new Vector3(cx, 0.008, 0.038 * k), new Vector3(e, 0, 0), new Vector3()); ball(c.m('ink'), facing(new Vector3(q.x + e * KNOB.margin!, 0.0035, 0.038 * k), new Vector3(e, 0, 0), [0.034 * k, 0.0105, 0.0024]), hb, { rows: 4, cols: 12 }); }
      // the post comes up between the toes
      const z = 0.1295, p = new Vector3(), n = new Vector3(), th = (sgn > 0 ? 180 - 63 : 63) * DEG;
      sh.foot.surf(sh.fz(z), th, p, n);
      const top = p.y + 0.0075;
      sweep(c.m('knob'), [new Vector3(p.x, H - 0.004, p.z), new Vector3(p.x, top, p.z)], (f) => (0.0034 + 0.001 * (1 - f)) * k, tb, { cols: 7, caps: true });
      if (!(c.torn && sgn > 0)) ball(c.m('knob'), xf([p.x, top + 0.004, p.z], [0, 0, 0], [0.0098 * k, 0.0072 * k, 0.0098 * k]), tb, { rows: 6, cols: 12 });
      if (!c.ragged) rimLine(sh, 'inlay', -0.0045, () => H + 0.0003, 0.0013, 30);
    });
  },
});

// ---- on the head -----------------------------------------------------------------------------------

registerPart({
  id: 'plumeturban',
  slot: 'hat',
  ...filed('medieval-machine southasia'),
  label: 'Tight turban with a jewelled plume',
  about: 'A turban wound flat and close in bands of two colours, low over the ears and rising to the back, a broad gold ribbon tied across it and, standing at the front, a jewel with a heron\'s plume nodding over it: a prince on a bad day, a wrestler on a good one.',
  walks: ['gentry', 'guard', 'performer', 'rogue', 'traveller', 'townsfolk'],
  channels: { main: { label: 'Wound cloth', color: '#c9782c' }, second: { label: 'Second cloth', color: '#e8cf8e' }, trim: { ...THREAD, label: 'Ribbon' }, gold: { label: 'Jewel setting', color: GOLD, kind: 'metal' }, stone: { label: 'Stone', color: '#2f8a6a', kind: 'glass' }, plume: { label: 'Plume', color: '#1f1d22', kind: 'felt' } },
  hat: { hair: 'tuck', line: 0.66 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.06) + 0.002, m = bandFrame(c, line - 0.045, g, { tilt: -9 }), V = (r: number, a: number, y: number) => new Vector3(r * Math.cos(a), y, r * Math.sin(a)).applyMatrix4(m);
    // the cap underneath, and rolls of cloth laid round it, each tilted its own way
    lathe(c.m('main'), [[1.0, -0.015], [1.05, 0.0], [1.08, 0.05], [1.02, 0.1], [0.86, 0.142], [0.55, 0.168], [0, 0.176]], m, hd, { cols: 40 });
    const rolls: [r: number, y: number, amp: number, ph: number, w: number, ch: string][] = [[1.055, 0.012, 0.004, 1.2, 0.021, 'main'], [1.085, 0.038, 0.014, 2.6, 0.02, 'second'], [1.085, 0.05, 0.02, 0.5, 0.022, 'main'], [1.045, 0.083, 0.018, 3.6, 0.021, 'main'], [0.985, 0.103, 0.02, 1.4, 0.02, 'second'], [0.875, 0.13, 0.017, 4.4, 0.022, 'main'], [0.69, 0.151, 0.012, 2.0, 0.021, 'main'], [0.46, 0.166, 0.008, 5.2, 0.02, 'second'], [0.22, 0.174, 0.004, 1.0, 0.02, 'main']];
    for (const [r, y, amp, ph, w, ch] of rolls) {
      const loose = c.ragged ? 0.006 * noise1(ph * 3) : 0;
      sweep(c.m(ch), spread(0, TAU * (35 / 36), 36).map((a) => { const u = Math.cos(a - ph), h = y + amp * u; return V(r - 0.1 * amp * u * (y > 0.09 ? 4 : 0) + loose * Math.sin(a * 2), a, h); }), (): [number, number] => [w * hs, 0.0095 * hs], hd, { closed: true, cols: 7, up: Y });
    }
    // the ribbon, up from both temples to a point over the brow
    const rib = (s: number, f: number) => V(1.135 - 0.02 * f, FRONT + s * lerp(0.02, 1.35, f), 0.088 - 0.055 * Math.pow(f, 0.8));
    sweep(c.m('trim'), [...spread(1, 0, 9).map((f) => rib(-1, f)), ...spread(0, 1, 9).slice(1).map((f) => rib(1, f))], (): [number, number] => [0.0125 * hs, 0.0024 * hs], hd, { cols: 6, caps: true, up: Y });
    if (c.torn) return;
    const p = V(1.16, FRONT, 0.09), n = new Vector3(0, 0.12, 1).normalize();
    ball(c.m('gold'), facing(p, n, [0.0165 * hs, 0.0205 * hs, 0.006 * hs]), hd, { rows: 4, cols: 14 });
    ball(c.m('stone'), facing(p.clone().addScaledVector(n, 0.0045 * hs), n, [0.0092 * hs, 0.0125 * hs, 0.006 * hs]), hd, { rows: 5, cols: 10 });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, q = p.clone().add(new Vector3(Math.cos(a) * 0.0185 * hs, Math.sin(a) * 0.0225 * hs, 0.001)); ball(c.m('gold'), facing(q, n, 0.0034 * hs), hd, { rows: 3, cols: 6 }); }
    // the stem and the plume
    const s0 = p.clone().addScaledVector(Y, 0.018 * hs), s1 = s0.clone().add(new Vector3(0, 0.03 * hs, -0.004 * hs));
    sweep(c.m('gold'), [s0, s1], (f) => (0.0036 + 0.0022 * f) * hs, hd, { cols: 7, caps: true });
    for (let i = 0; i < (c.ragged ? 3 : 7); i++) { const x = (i / 6 - 0.5) * 0.052, h = 0.16 - 0.025 * Math.abs(i / 3 - 1); sweep(c.m('plume'), [s1, s1.clone().add(new Vector3(x * 0.5, h * 0.45, 0.004).multiplyScalar(hs)), s1.clone().add(new Vector3(x, h * 0.85, -0.012).multiplyScalar(hs)), s1.clone().add(new Vector3(x * 1.4, h, -0.045).multiplyScalar(hs)), s1.clone().add(new Vector3(x * 1.6, h * 0.86, -0.07).multiplyScalar(hs))], (f): [number, number] => [0.0072 * hs * Math.pow(Math.sin(Math.PI * lerp(0.12, 0.93, f)), 0.6), 0.003 * hs], hd, { cols: 5, caps: true, up: X }); }
  },
});

registerPart({
  id: 'studcap',
  slot: 'hat',
  ...filed('medieval-sail southasia'),
  label: 'Quilted war cap',
  about: 'A thick cap of quilted velvet drawn up to a brass knob, a flap to cover each cheek and a long one for the neck, gilt nails at every crossing of the stitches and a short brass bar before the nose: lighter than iron, cooler than iron, and it floats.',
  walks: ['guard', 'rogue'],
  channels: { main: { label: 'Velvet', color: '#7c2430' }, nail: { label: 'Nails & knob', color: GOLD, kind: 'metal' }, trim: THREAD, ink: INK },
  hat: { hair: 'hide', line: 0.71, hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.003, m = bandFrame(c, line - 0.02, g, { tilt: -4 }), G = 12, prof: [number, number][] = [[1.02, -0.01], [1.055, 0.02], [1.05, 0.07], [0.97, 0.115], [0.8, 0.155], [0.56, 0.188], [0.3, 0.211], [0.1, 0.223], [0, 0.224]];
    lathe(c.m('main'), prof, m, hd, { cols: 72, warp: (p, a) => { const s = 1 + 0.032 * (Math.pow(Math.abs(Math.sin((a * G) / 2)), 0.6) - 0.5) * smoothstep(0.215, 0.12, p.y); p.x *= s, p.z *= s; } });
    const at = (a: number, i: number, e = 0) => { const f = Math.min(prof.length - 1.001, i), j = Math.floor(f), r = lerp(prof[j][0], prof[j + 1][0], f - j) + e, y = lerp(prof[j][1], prof[j + 1][1], f - j); return new Vector3(r * Math.cos(a), y, r * Math.sin(a)).applyMatrix4(m); };
    for (let i = 0; i < G; i++) { const a = (i / G) * TAU; sweep(c.m('ink'), spread(0.6, 7, 10).map((q) => at(a, q, -0.009)), 0.0018 * hs, hd, { cols: 4 }); for (const q of [1.6, 2.7, 3.8]) if (!(c.ragged && c.rand(i * 3 + q) < 0.3)) ball(c.m('nail'), facing(at(a, q, 0.004), new Vector3(Math.cos(a), 0.4 * (q - 1), Math.sin(a)).normalize(), [0.005 * hs, 0.005 * hs, 0.0036 * hs]), hd, { rows: 3, cols: 7 }); }
    lathe(c.m('trim'), [[1.03, -0.016], [1.085, -0.012], [1.085, 0.014], [1.05, 0.019]], m, hd, { cols: 44 });
    lathe(c.m('nail'), [[0.2, 0.218], [0.17, 0.228], [0.07, 0.234], [0.1, 0.246], [0.09, 0.256], [0, 0.262]], m, hd, { cols: 14 });
    // the bar before the nose
    if (!c.torn) { const b = at(FRONT, 1, 0.03); sweep(c.m('nail'), [b.clone().add(new Vector3(0, 0.022 * hs, -0.002)), b, b.clone().add(new Vector3(0, -0.03 * hs, 0.004 * hs)), b.clone().add(new Vector3(0, -0.06 * hs, 0.011 * hs))], (f): [number, number] => [(0.0056 + 0.004 * smoothstep(0.7, 0.9, f)) * hs, 0.0026 * hs], hd, { cols: 7, caps: true, up: X }); }
    // flaps over the cheeks, and the neck-piece
    const y0 = line - 0.035, chin = c.t.head.m('chin');
    const yl = c.t.head.sOf(y0 + 0.02), yc = c.t.head.sOf(chin) + 0.01 * hs;
    curtain(c, 'main', { a0: 52, top: y0, bottom: (a) => lerp(yl, yc, Math.pow(near(a * DEG, 78 * DEG, 0.48), 0.55)), gap: () => (g + 0.0075) / hs, thick: 0.0085, hang: 0.1, rows: 9, cols: 84, rigid: true });
    curtain(c, 'main', { a0: 106, top: y0, bottom: () => c.d.shoulderY + (c.torn ? 0.07 : 0.022), gap: (a) => (g + 0.005 + 0.012 * smoothstep(106, 160, a)) / hs, thick: 0.0085, hang: 0.24, rows: 10, cols: 40 });
    for (const s of [1, -1]) for (const [a, y] of [[66, 0.32], [82, 0.32], [74, 0.6], [92, 0.6]]) { if (c.ragged && c.rand(a + y + s) < 0.3) continue; const tt = lerp(y0, chin + 0.02, y), q = onHead(c, tt, FRONT - s * a * DEG, (g + 0.0125) / hs); ball(c.m('nail'), facing(q.p, q.n, [0.0048 * hs, 0.0048 * hs, 0.0034 * hs]), hd, { rows: 3, cols: 7 }); }
  },
});

registerPart({
  id: 'tieredcrown',
  slot: 'hat',
  ...filed('medieval-sail southasia southseas'),
  label: 'Tiered dance crown',
  about: 'A tall crown of gilded paste and tin in rings that grow smaller to a bud at the top, a fringe of gold leaves over the brow, a round flower over each ear with a tassel under it: somebody is a queen, a god or a monkey king from sundown until the lamps go out.',
  walks: ['performer', 'gentry'],
  channels: { main: { label: 'Gilding', color: GOLD, kind: 'metal' }, stone: { label: 'Stones', color: '#c9302c', kind: 'glass' }, green: { label: 'Green stones', color: '#2f8a6a', kind: 'glass' }, tassel: { label: 'Tassels', color: '#c9302c' } },
  hat: { hair: 'tuck', line: 0.74 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.002, m = bandFrame(c, line - 0.012, g, { tilt: -6 }), V = (r: number, a: number, y: number) => new Vector3(r * Math.cos(a), y, r * Math.sin(a)).applyMatrix4(m), out = (a: number, u = 0) => new Vector3(Math.cos(a), u, Math.sin(a)).normalize();
    lathe(c.m('main'), [[1.02, -0.01], [1.07, -0.004], [1.075, 0.03], [1.04, 0.035], [1.03, 0.062], [0.92, 0.07], [0.95, 0.086], [0.86, 0.095], [0.8, 0.125], [0.7, 0.13], [0.735, 0.146], [0.65, 0.155], [0.58, 0.183], [0.48, 0.188], [0.51, 0.202], [0.43, 0.21], [0.34, 0.236], [0.24, 0.24], [0.27, 0.252], [0.17, 0.262], [0.2, 0.284], [0.1, 0.312], [0.03, 0.334], [0, 0.336]], m, hd, { cols: 36 });
    let id = 0; const lose = () => c.ragged && c.rand(id++) < (c.torn ? 0.55 : 0.25);
    // a leaf standing on every ring, stones between them
    for (const [r, y, n, k] of [[1.0, 0.046, 11, 1.25], [0.865, 0.11, 9, 1.15], [0.655, 0.168, 7, 1], [0.42, 0.222, 6, 0.8]] as const) for (let i = 0; i < n; i++) {
      const a = FRONT + (i / n) * TAU;
      if (!lose()) sweep(c.m('main'), [V(r + 0.045, a, y - 0.012), V(r + 0.05, a, y + 0.008 * k), V(r + 0.02, a, y + 0.034 * k)], (f): [number, number] => [0.0135 * k * hs * Math.pow(Math.sin(Math.PI * lerp(0.3, 0.97, f)), 0.7), 0.0024 * hs], hd, { cols: 6, caps: true, up: new Vector3(-Math.sin(a), 0, Math.cos(a)) });
      if (!lose()) ball(c.m(i % 2 ? 'green' : 'stone'), facing(V(r + 0.075, a, y - 0.004), out(a), [0.0064 * k * hs, 0.0064 * k * hs, 0.0044 * hs]), hd, { rows: 4, cols: 8 });
    }
    // little leaves that hang over the brow
    for (const a of spread(FRONT - 1.05, FRONT + 1.05, 13)) if (!lose()) sweep(c.m('main'), [V(1.08, a, 0.0), V(1.1, a, -0.014), V(1.085, a, -0.028)], (f): [number, number] => [0.0068 * hs * Math.sin(Math.PI * lerp(0.35, 0.96, f)), 0.0014 * hs], hd, { cols: 5, caps: true, up: new Vector3(-Math.sin(a), 0, Math.cos(a)) });
    // the flowers at the ears
    for (const s of [1, -1]) {
      if (c.torn && s > 0) continue;
      const a = FRONT + s * 1.42, p = V(1.13, a, -0.022), n = out(a, 0.05), u = new Vector3().crossVectors(Y, n).normalize();
      for (let i = 0; i < 9; i++) { const b = (i / 9) * TAU; ball(c.m('main'), facing(p.clone().addScaledVector(u, Math.cos(b) * 0.0165 * hs).addScaledVector(Y, Math.sin(b) * 0.0165 * hs), n, [0.0074 * hs, 0.0074 * hs, 0.004 * hs]), hd, { rows: 3, cols: 7 }); }
      ball(c.m('stone'), facing(p.clone().addScaledVector(n, 0.002 * hs), n, [0.0105 * hs, 0.0105 * hs, 0.0062 * hs]), hd, { rows: 5, cols: 10 });
      const e = p.clone().addScaledVector(Y, -0.026 * hs).addScaledVector(n, 0.002 * hs);
      ball(c.m('main'), facing(e, n, 0.0058 * hs), hd, { rows: 4, cols: 7 });
      sweep(c.m('tassel'), [e, e.clone().addScaledVector(Y, -0.03 * hs), e.clone().addScaledVector(Y, -0.058 * hs)], (f) => (0.0042 + 0.0032 * smoothstep(0, 0.4, f)) * hs, hd, { cols: 8, caps: true });
    }
  },
});

// ---- arms, ankles, neck, hip and back ---------------------------------------------------------------------

registerPart({
  id: 'bangles',
  slot: 'arms',
  ...filed('ancient-machine mideast southasia africa'),
  label: 'Stacked bangles',
  about: 'Bangles of glass on each forearm, a gold one at either end of the row to hold it in, and a band with a stone round the left upper arm: they ring at every gesture, which is the idea.',
  walks: ['performer', 'gentry', 'townsfolk', 'labourer'],
  channels: { main: { label: 'Gold', color: GOLD, kind: 'metal' }, glass: { label: 'Glass', color: '#b5283f', kind: 'glass' }, second: { label: 'Second glass', color: '#2f7a5a', kind: 'glass' }, stone: { label: 'Stone', color: '#c9302c', kind: 'glass' } },
  build(c) {
    const arm = c.t.armL, AL = arm.length, w = armGapH(c, true) + 0.0036, u = armGap(c) + 0.003;
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), n = c.torn ? 2 : c.ragged ? 4 : 6;
      for (let i = 0; i < n; i++) { const edge = i === 0 || i === n - 1, h = 0.014 + i * 0.0142, tilt = 0.0016 * Math.sin(i * 2.3 + sgn); piping(c, edge ? 'main' : i % 2 ? 'glass' : 'second', tube, (f) => [arm.m('wrist', -h - tilt * Math.cos(f * TAU + i)), f * TAU], w + 0.0005 * (i % 2), edge ? 0.0058 : 0.005, 28, 7); }
      if (sgn < 0) return;
      const b = arm.m('bicep', 0.01); band(c, 'main', tube, b - 0.007 / AL, b + 0.007 / AL, u - 0.002, 0.0042);
      const p = on(tube, b, 0, u + 0.0035), sk = skinAt(tube, b);
      ball(c.m('main'), facing(p.p, p.n, [0.0135, 0.0135, 0.0045]), sk, { rows: 4, cols: 11 });
      ball(c.m('stone'), facing(p.p.clone().addScaledVector(p.n, 0.003), p.n, [0.008, 0.008, 0.005]), sk, { rows: 4, cols: 9 });
    });
  },
});

registerPart({
  id: 'anklebells',
  slot: 'legs',
  ...filed('medieval-machine southasia africa'),
  label: 'Dancer\'s ankle bells',
  about: 'A pad of leather buckled round each shin above the foot with three rows of small brass bells sewn to it, a hundred to a leg for somebody who has earned them: every step is heard, and every wrong one.',
  walks: ['performer'],
  channels: { main: { label: 'Pad', color: '#7a2430', kind: 'leather' }, bell: { label: 'Bells', color: GOLD, kind: 'metal' }, ink: INK },
  build(c) {
    const leg = c.t.legL, g = shinGap(c) + 0.001;
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), hi = leg.m('ankle', -0.094), lo = leg.m('ankle', -0.03);
      band(c, 'main', tube, hi, lo, g, 0.0042);
      for (const [r, h] of [0.043, 0.06, 0.077].entries()) for (let i = 0; i < 15; i++) {
        if (c.ragged && c.rand(i + r * 15 + (sgn > 0 ? 50 : 0)) < (c.torn ? 0.6 : 0.3)) continue;
        const a = ((i + (r % 2) / 2) / 15) * TAU, tt = leg.m('ankle', -h), p = on(tube, tt, a, g + 0.0082), sk = skinAt(tube, tt);
        ball(c.m('bell'), facing(p.p, p.n, 0.0064), sk, { rows: 5, cols: 8 });
        const q = p.p.clone().addScaledVector(p.n, 0.0052).addScaledVector(Y, -0.0022), u = new Vector3().crossVectors(Y, p.n).normalize();
        sweep(c.m('ink'), [q.clone().addScaledVector(u, -0.0036).addScaledVector(p.n, -0.0008), q, q.clone().addScaledVector(u, 0.0036).addScaledVector(p.n, -0.0008)], 0.0009, sk, { cols: 4, caps: true });
      }
    });
  },
});

registerPart({
  id: 'flowergarland',
  slot: 'neck',
  ...filed('ancient medieval-modern southasia | medieval-modern southseas'),
  label: 'Garland of flowers',
  about: 'A thick rope of orange and yellow blossoms threaded that morning, down to the waist, with a white one at every hand\'s breadth and a tassel of petals at the bottom: for a guest, a winner, a bride, a politician or a bullock.',
  walks: ['performer', 'townsfolk', 'learned', 'gentry', 'labourer', 'traveller'],
  channels: { main: { label: 'Orange blossoms', color: '#e0761f', kind: 'felt' }, second: { label: 'Yellow blossoms', color: '#e8b62c', kind: 'felt' }, white: { label: 'White blossoms', color: '#f2ede0', kind: 'felt' }, leaf: { label: 'Leaves & thread', color: '#4f7a3a', kind: 'felt' } },
  build(c) {
    // round the nape as a necklace lies, and from the collarbones down as two heavy ropes that meet at the waist
    const R = 0.0125, l = loop(c, { low: c.d.shoulderY - 0.09, r: R, heavy: 6, n: 30, start: -0.02 }), low = c.t.torso.sOf(c.t.torso.m('waist', 0.04)), side: Vector3[] = [];
    for (let i = 0; i <= l.low; i++) { side.push(l.pts[i]); if (l.pts[i].z > 0 && l.pts[i].y < c.d.shoulderY - 0.004) break; }
    const a = side[side.length - 1], F = fall(c, (f) => a.x * (1 - Math.pow(f, 1.35)), a.y, low, R, 26);
    side.push(...F.slice(1));
    const all = [...side, ...side.slice(1, -1).reverse().map((q) => new Vector3(-q.x, q.y, q.z))], M = all.length, run = [0];
    for (let i = 1; i <= M; i++) run.push(run[i - 1] + all[i % M].distanceTo(all[i - 1]));
    const len = run[M], N = Math.round(len / 0.0215), put = (s: number) => { let i = 0; while (i < M - 1 && run[i + 1] < s) i++; return all[i].clone().lerp(all[(i + 1) % M], (s - run[i]) / Math.max(1e-6, run[i + 1] - run[i])); }, away = (q: Vector3) => { const n = new Vector3(); dressed(c).off(q, n); return n; };
    sweep(c.m('leaf'), all, 0.0045, (q) => hangs(c, q), { closed: true, cols: 6 });
    for (let i = 0; i < N; i++) {
      if (c.ragged && c.rand(i) < (c.torn ? 0.6 : 0.3)) continue;
      const q = put((i / N) * len), k = Math.min(i, N - i), white = k % 9 === 5, r = white ? 0.0148 : 0.0134 + 0.0012 * noise1(i * 2.3);
      ball(c.m(white ? 'white' : k % 9 < 5 ? 'main' : 'second'), facing(q, away(q), [r, r, r * 0.92]), hangs(c, q), { rows: 6, cols: 10, warp: (p) => { const s = 1 + 0.13 * Math.sin(p.x * 11 + i) * Math.sin(p.y * 10) * Math.cos(p.z * 9 + i); p.multiplyScalar(s); } });
    }
    if (c.torn) return;
    const p = F[F.length - 1], n = away(p), sk = hangs(c, p);
    for (const [j, y] of [0.022, 0.042, 0.058].entries()) ball(c.m(j === 1 ? 'white' : 'main'), facing(p.clone().addScaledVector(Y, -y).addScaledVector(n, 0.002), n, 0.0135 - 0.0022 * j), sk, { rows: 6, cols: 10, warp: (q) => void q.multiplyScalar(1 + 0.12 * Math.sin(q.x * 11) * Math.cos(q.y * 9)) });
    for (const x of [-0.006, 0, 0.006]) sweep(c.m('leaf'), [p.clone().addScaledVector(Y, -0.064).addScaledVector(X, x * 0.4), p.clone().addScaledVector(Y, -0.092).addScaledVector(X, x)], (f): [number, number] => [0.0036 * (1 - 0.6 * f), 0.0014], sk, { cols: 5, caps: true, up: X });
  },
});

registerPart({
  id: 'punchdagger',
  slot: 'hip',
  ...filed('medieval-sail southasia'),
  label: 'Punch dagger in the sash',
  about: 'A short broad blade with two bars set across it for a grip, so that the fist goes behind the point and not beside it, pushed into a folded sash in a sheath of green velvet: worn by people who are hardly ever robbed.',
  walks: ['guard', 'rogue', 'gentry', 'traveller'],
  channels: { strap: { label: 'Sash', color: '#c9a24a' }, main: { label: 'Sheath', color: '#2f5f4a' }, metal: { label: 'Grip & fittings', color: GOLD, kind: 'metal' }, stone: { label: 'Stone', color: '#c9302c', kind: 'glass' } },
  build(c) {
    const at = hipHang(c, 'strap', 0, 0.004), hips = c.rigid('Hips'), th = FRONT - 0.62, top = hung(c, at, th, 0.014, 0.0125), out = top.n.clone(), side = new Vector3().crossVectors(Y, out).normalize(), down = Y.clone().multiplyScalar(-0.94).addScaledVector(side, -0.34).normalize(), wide = new Vector3().crossVectors(down, out).normalize(), P = (y: number, w = 0, o = 0) => (y > 0 ? overSkirts(c, top.p.clone().addScaledVector(down, y).addScaledVector(wide, w), 0.0105 + o) : top.p.clone().addScaledVector(down, y).addScaledVector(wide, w).addScaledVector(out, o));
    sweep(c.m('main'), spread(0, 1, 7).map((f) => P(f * 0.142)), (f): [number, number] => [0.0275 * (1 - 0.86 * Math.pow(f, 1.35)) + 0.0025, 0.0082 * (1 - 0.45 * f)], hips, { cols: 10, caps: true, up: wide });
    for (const [a, b] of [[-0.002, 0.014], [0.118, 0.146]]) if (!(c.ragged && a > 0)) sweep(c.m('metal'), [a, (a + b) / 2, b].map((y) => P(y)), (f): [number, number] => { const y = lerp(a, b, f) / 0.142; return [0.0275 * (1 - 0.86 * Math.pow(Math.max(0, y), 1.35)) + 0.0045, 0.0098 * (1 - 0.45 * y)]; }, hips, { cols: 10, caps: true, up: wide });
    ball(c.m('stone'), facing(P(0.036, 0, 0.0085), out, [0.0066, 0.0088, 0.004]), hips, { rows: 4, cols: 9 });
    if (!c.torn) { for (const s of [1, -1]) sweep(c.m('metal'), [P(-0.002, s * 0.0225), P(-0.05, s * 0.024), P(-0.108, s * 0.029)], (f): [number, number] => [0.0042, 0.0034 - 0.001 * f], hips, { cols: 6, caps: true, up: wide }); for (const y of [-0.036, -0.056]) sweep(c.m('metal'), [P(y, -0.024), P(y, 0, 0.001), P(y, 0.024)], (f) => 0.0042 + 0.0022 * Math.sin(Math.PI * f), hips, { cols: 7, caps: true }); }
    hanger(c, 'strap', at, th, 0.013);
  },
});

registerPart({
  id: 'bossshield',
  slot: 'back',
  ...filed('medieval-sail southasia mideast'),
  label: 'Round hide shield with bosses',
  about: 'A round shield of hide boiled and lacquered till it shines, curved like a shallow bowl, four gilt bosses at the corners of a square, a painted sun between them and a border of leaves: light enough to wave about, tough enough for a sword.',
  walks: ['guard', 'rogue', 'traveller'],
  channels: { main: { label: 'Lacquered hide', color: '#2b2422', kind: 'leather' }, boss: { label: 'Bosses & rim', color: GOLD, kind: 'metal' }, paint: { label: 'Painted border', color: '#b8862f' }, back: { label: 'Lining', color: '#8a3a2e' }, strap: { label: 'Strap', color: '#5a3a22', kind: 'leather' } },
  build(c) {
    const chest = c.rigid('Chest'), R = 0.22 * Math.min(1.15, backScale(c));
    baldric(c, 'strap', 'boss', 0.016);
    const M = xf([0.004, c.d.chestY + 0.0, -(stand(c) + 0.034)], [-90 * DEG, 0, 0]).multiply(xf([0, 0, 0], [0, 10 * DEG, 0])), face = (r: number) => 0.004 + 0.05 * (1 - Math.pow(r / R, 2.2)), V = (r: number, a: number, e = 0) => new Vector3(r * Math.cos(a), face(r) + e, r * Math.sin(a)).applyMatrix4(M), n = (r: number, a: number) => new Vector3(Math.cos(a) * (r / R) * 0.5, 1, Math.sin(a) * (r / R) * 0.5).normalize().transformDirection(M), rs = [0.2, 0.4, 0.58, 0.74, 0.88, 0.96, 1];
    const bent = (p: Vector3, a: number) => { if (c.ragged) p.y += 0.016 * near(a, 0.7, 0.5) * smoothstep(R * 0.7, R, Math.hypot(p.x, p.z)); if (c.torn) { const w = near(a, 0.7, 0.24) * smoothstep(R * 0.6, R, Math.hypot(p.x, p.z)); p.x *= 1 - 0.3 * w, p.z *= 1 - 0.3 * w; } };
    lathe(c.m('main'), [...rs.slice().reverse().map((f): [number, number] => [f * R, face(f * R)]), [0, face(0)]], M, chest, { cols: 40, warp: bent });
    lathe(c.m('back'), [[0, face(0) - 0.009], ...rs.map((f): [number, number] => [f * R, face(f * R) - 0.009])], M, chest, { cols: 40, warp: bent });
    lathe(c.m('boss'), [[0.985 * R, face(R) - 0.011], [1.012 * R, face(R) - 0.006], [1.012 * R, face(R) + 0.001], [0.98 * R, face(R) + 0.0055]], M, chest, { cols: 40, warp: bent });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4, r = R * 0.4;
      if (c.torn && i === 1) continue;
      for (const [k, h, e] of [[0.031, 0.006, 0.001], [0.021, 0.013, 0.004]]) ball(c.m('boss'), facing(V(r, a, e), n(r, a), [k, k, h]), chest, { rows: 4, cols: 16 });
      ball(c.m('boss'), facing(V(r, a, 0.018), n(r, a), 0.0066), chest, { rows: 4, cols: 8 });
    }
    // a painted sun in the middle, and leaves round the border
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, l = i % 2 ? 0.2 : 0.25; sweep(c.m('paint'), [V(R * 0.09, a, 0.001), V(R * l, a, 0.001)], (f): [number, number] => [0.0012, 0.0062 * (1 - 0.9 * f)], chest, { cols: 4, caps: true, up: n(R * 0.1, a) }); }
    ball(c.m('boss'), facing(V(0, 0, 0.002), n(0, 0), [0.0165, 0.0165, 0.0075]), chest, { rows: 4, cols: 14 });
    if (!c.ragged) for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU, s = i % 2 ? 1 : -1; sweep(c.m('paint'), [V(R * (0.865 - 0.035 * s), a - 0.05, 0.001), V(R * 0.87, a, 0.0014), V(R * (0.865 + 0.035 * s), a + 0.05, 0.001)], (f): [number, number] => [0.0012, 0.0052 * Math.sin(Math.PI * lerp(0.1, 0.95, f))], chest, { cols: 4, caps: true, up: n(R * 0.87, a) }); }
  },
});

/** Kingdoms of South Asia. (The Cowherd, the Dyer and the Clothseller are in `nations.ts` and `everyday.ts`.) */
export const SOUTHASIA_PRESETS: Record<string, FlexoidConfig> = {
  // has the best stables in three kingdoms and has not paid for them
  Princeling: {
    features: 'fine',
    build: 'average',
    body: { height: 1.76 },
    colors: { skin: '#a06a42', hair: '#15100d', eyes: '#2e2018' },
    face: { brows: 'thick', mouth: 'smile' },
    parts: { hair: 'short', beard: 'moustache', hat: 'plumeturban', top: 'courtcoat', bottom: 'bunchtrousers', boots: 'workedshoes', neck: { id: 'coralbeads', colors: { main: '#efe9dc', blue: '#2f8a5a', amber: '#c9302c', box: '#d9a640' } }, hip: 'punchdagger', ears: 'stud' },
  },
  // stands at the elephant door; the elephant likes them
  Fortguard: {
    features: 'square',
    build: 'heavy',
    body: { height: 1.83, shoulders: 1.08 },
    colors: { skin: '#8a5836', hair: '#15100d', eyes: '#2a1c14' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'short', beard: 'full', hat: 'studcap', top: 'studcoat', bottom: 'bunchtrousers', boots: 'workedshoes', back: 'bossshield' },
  },
  // forty years of practice for the way she lifts one finger
  Templedancer: {
    features: 'heart',
    build: 'average',
    frame: 'feminine',
    body: { height: 1.64 },
    colors: { skin: '#96613c', hair: '#120d0b', eyes: '#2e2018', mouth: '#9a3a3a' },
    face: { brows: 'thin', mouth: 'smile', lashes: 'full' },
    parts: { hair: 'bun', hat: 'tieredcrown', top: 'fandress', bottom: 'briefs', arms: 'bangles', legs: 'anklebells' },
  },
  // walked here from the snows, and will walk back when somebody asks a good question
  Wanderingteacher: {
    features: 'long',
    age: 'elder',
    build: 'slight',
    body: { height: 1.72 },
    colors: { skin: '#8f5c3a', hair: '#e6e2da', eyes: '#2e2018' },
    face: { brows: 'thin', mouth: 'smile', lines: 'heavy' },
    parts: { hair: 'long', beard: 'long', top: { id: 'wraprobe', colors: { main: '#d9862c' } }, bottom: 'dhoti', boots: 'knobsandals', neck: 'flowergarland' },
  },
};
