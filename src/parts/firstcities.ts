import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import type { Skin } from '../core/bones';
import { DEG, lerp, noise1, smoothstep, TAU } from '../core/math';
import { ball, cyl, facing, lathe, sheet, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { Ctx, registerPart } from './types';
import { BACK, band, FRONT, HIP_LENGTH, INK, LAYER, near, OWN_THIGH, piping, pleatLines, skinAt, Sewn, skirt, skirtLines, SkirtOpts, overCloth, spread, strokes, topLayer, torsoEase, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bustLines, Fit, fitted, fittedSleeves, Line, neckline, oneStrap, overLeft, overShoulder, strapLine, torsoCover } from './tops';
import { bootCovers, BootSpec, collar as bootCollar, footEdge, seam, SHAFT, shaft, shaftBand, shaftSeam, shoe, sole as bootSole, upper, welt } from './boots';
import { bandFrame, gapOf, lineOf } from './hats';
import { curtain, hairOffsetAt, onHead } from './hair';
import { armGap, belt, hipSkin, on, slab } from './gear';
import { armGapH, hanger, hipHang, hung, onSkirt, overSkirts } from './historic';
import { backScale, baldric, slung, stand } from './back';
import { hangs, loop, drawLoop } from './lie';
import { BEARD, FULL_TOP, jawBeard, moustache } from './beards';
import { filed } from './worlds';

/**
 * The first cities, on the two rivers and in the hills round them: mud brick, bronze, sheep. Everything here has a
 * fringe. Cloth is finished with it, a person's own is as good as a signature (they press it into the clay), and the
 * oldest dress of all, the fleece, is nothing else. Beards are curled with hot irons and cut square. (The wrapped robe,
 * the turban and the veil are older parts, shared with their neighbours; the hook sword is in `nile.ts`.)
 */

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const BRONZE = { label: 'Bronze', color: '#b98542', kind: 'metal' } as const, GOLD = { label: 'Gold', color: '#d9ad45', kind: 'metal' } as const, LAPIS = { label: 'Blue stone', color: '#2a4f9a', kind: 'plastic' } as const, CARNELIAN = { label: 'Red stone', color: '#b5432a', kind: 'plastic' } as const, FRINGE = { label: 'Fringe', color: '#e6d3a4', kind: 'braid' } as const;
const _p = new Vector3(), _n = new Vector3();

/** A fringe along a skirt at `v` of its length: a braid, and under it threads side by side with a tooth of dark between. */
function fringed(c: Ctx, ch: string, shape: SkirtOpts, v: number, len: number, o: { theta?: [number, number]; extra?: number; n?: number } = {}): void {
  const e = (o.extra ?? 0) + (shape.extra ?? 0), base: SkirtOpts = { ...shape, sewn: undefined, theta: o.theta ?? shape.theta, lip: 0, cols: o.theta ? 8 : shape.cols };
  skirt(c, ch, { ...base, range: [v, v + 0.028], extra: e + 0.0034 });
  if (c.torn) return;
  skirt(c, ch, { ...base, range: [v + 0.02, Math.min(1, v + len)], extra: e + 0.0022, lip: 0.003 });
  const a0 = o.theta?.[0] ?? 0, a1 = o.theta?.[1] ?? TAU, n = o.n ?? Math.round((a1 - a0) / 0.13);
  skirtLines(c, 'ink', { ...base, extra: e + 0.0022 }, spread(a0, a1 - (a1 - a0) / n, n).map((a) => a + (a1 - a0) / n / 2).filter((a) => !near(a, FRONT, 0.05)), [v + 0.032, Math.min(0.995, v + len - 0.004)], 0.0044);
}

/** `n` angles all round, as far from one another along the cloth as they can be (by equal angles what is sewn on thins out over a flat front); `shift` moves them on by a part of a step. */
function evenly(n: number, at: (th: number) => Vector3, shift = 0): number[] {
  const N = 72, q = Array.from({ length: N + 1 }, (_v, i) => at(FRONT + (i / N) * TAU).clone()), sum = [0];
  for (let i = 1; i <= N; i++) sum.push(sum[i - 1] + q[i].distanceTo(q[i - 1]));
  let k = 0;
  return Array.from({ length: n }, (_v, i) => { const w = ((i + shift) / n) * sum[N]; while (k < N - 1 && sum[k + 1] < w) k++; return FRONT + ((k + (w - sum[k]) / (sum[k + 1] - sum[k])) / N) * TAU; });
}

/** A braid along a line drawn on a skirt, `v` of its length at an angle, with threads hanging from it `len` of the length long: for an edge that slants. Every point has the weights of the cloth under it. */
function edged(c: Ctx, at: Sewn, theta: [number, number], v: (f: number) => number, len: number, n: number, lift = 0): void {
  const th = (f: number) => lerp(theta[0], theta[1], f), low = (f: number) => Math.min(0.995, v(f) + len * (c.ragged && noise1(f * n * 0.7) > 0.3 ? 0.45 : 1)), braid = spread(0, 1, n + 1).map((f) => at(th(f), v(f), lift + 0.0075));
  if (!c.torn) {
    sheet(c.m('fringe'), 5, n, (u, k, q) => q.copy(at(th(u), lerp(v(u), low(u), k), lift + 0.0036 + 0.002 * k).p), (_p, u, k) => at(th(u), lerp(v(u), low(u), k)).s, (p) => _n.set(p.x, 0, p.z));
    for (let i = 1; i < n; i += n > 60 ? 2 : 1) { const f = (i + 0.5) / n, qs = [0.2, 0.6, 0.98].map((k) => at(th(f), lerp(v(f), low(f), k), lift + 0.0044 + 0.002 * k)); sweep(c.m('ink'), qs.map((q) => q.p), 0.0011, (_p, k) => qs[Math.round(k * 2)].s, { cols: 3 }); }
  }
  sweep(c.m('trim'), braid.map((q) => q.p), (): [number, number] => [0.0092, 0.003], (_p, f) => braid[Math.round(f * n)].s, { cols: 6, caps: true, up: Y });
}

// ---- on the body -----------------------------------------------------------------------------------

registerPart({
  id: 'tasseltunic',
  slot: 'top',
  ...filed('ancient mideast'),
  label: 'Long tunic with a tasselled hem',
  about: 'A close tunic of wool to the shin with short sleeves, little rosettes woven all over it, a band at every edge and a hem of tassels, held in by a broad belt with a narrow one over it: a clerk, a merchant, a guard at the gate, a musician; the plainer and shorter, the lower down the stairs.',
  walks: ['townsfolk', 'learned', 'guard', 'gentry', 'labourer', 'traveller', 'performer', 'rogue'],
  tags: ['outer', 'skirted', 'halfsleeves'],
  channels: { main: { label: 'Wool', color: '#8a3a34' }, trim: { label: 'Woven bands', color: '#d9b45a', kind: 'braid' }, fringe: FRINGE, belt: { label: 'Belt', color: '#3f2a1e', kind: 'leather' }, metal: BRONZE, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.006, waist = t.m('waist', -0.015), ease = torsoEase(c), fit: Fit = (th, tt) => O + 0.4 * ease(th, tt), neck = neckline(c, 0.012);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt));
    bustLines(c, 'ink', fit, { under: false });
    c.loft('trim', t, { from: (th) => neck(th) - 0.02 / L, to: (th) => neck(th) + 0.001 / L, steps: 3, cols: 48, tear: false, offset: (k, th) => fit(th, neck(th)) + 0.0012 + 0.0016 * Math.sin(Math.PI * k) });
    const end = arm.m('bicep', 0.02), sl = fitted(c, O - 0.001, { tight: 0.003, slack: 0.006, folds: 0.002 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    c.sides((side) => { const tube = c.tube('arm', side); band(c, 'trim', tube, end - 0.022 / AL, end + 0.002 / AL, sl(0, end) + 0.0002, 0.0024); if (!c.torn) for (let i = 0; i < 16; i++) { if (c.ragged && i % 4 === 1) continue; const q = on(tube, end, (i / 16) * TAU, sl((i / 16) * TAU, end) + 0.001), s = skinAt(tube, end); sweep(c.m('fringe'), [q.p, q.p.clone().addScaledVector(Y, -0.02).addScaledVector(q.n, 0.002)], (f) => 0.0028 + 0.0016 * f, s, { cols: 5, caps: true }); } });
    // rosettes: a disc in a ring, in rows that do not line up
    const rose = (p: Vector3, n: Vector3, s: Skin) => ball(c.m('trim'), facing(p, n, [0.0128, 0.0128, 0.0026]), s, { rows: 3, cols: 9 });
    for (let r = 0; r < 4; r++) for (const [i, a] of evenly(10, (th) => t.pos(lerp(waist + 0.05 / L, t.m('chest', 0.03), r / 3), th, _p), (r % 2) / 2).entries()) { const y = lerp(waist + 0.05 / L, t.m('chest', 0.03), r / 3); if (y > neck(a) - 0.035 / L || (c.ragged && c.rand(r * 10 + i) < 0.2)) continue; const q = on(t, y, a, fit(a, y) + 0.0012); rose(q.p, q.n, skinAt(t, y)); }
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.5 : 0.3, offset: O, flare: 0.1, pleats: 5, pleatDepth: 0.006, cols: 64, clear: 0.022, seat: 0.07, rows: 18, bloom: 0.004, ...OWN_THIGH, sewn: (at) => { for (let r = 0; r < 4; r++) for (const [i, a] of evenly(11, (th) => at(th, 0.14 + 0.165 * r).p, (r % 2) / 2).entries()) { if (c.ragged && c.rand(60 + r * 11 + i) < 0.2) continue; const q = at(a, 0.14 + 0.165 * r, 0.0016); rose(q.p, q.n, q.s); } } };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, sewn: undefined, range: [0.8, 0.845], extra: 0.0014, lip: 0 });
    fringed(c, 'fringe', shape, 0.87, 0.125);
    // the broad belt, the narrow one on it
    c.loft('belt', t, { from: waist - 0.03 / L, to: waist + 0.032 / L, steps: 5, cols: 48, offset: (k, th) => fit(th, waist) + 0.001 + 0.0046 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.35) });
    c.loft('trim', t, { from: waist - 0.008 / L, to: waist + 0.01 / L, steps: 3, cols: 48, offset: (k, th) => fit(th, waist) + 0.0056 + 0.0026 * Math.sin(Math.PI * k) });
    const b = on(t, waist, FRONT + 0.1, O + 0.0098); ball(c.m('metal'), facing(b.p, b.n, [0.0145, 0.0145, 0.004]), skinAt(t, waist), { rows: 4, cols: 11 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.015), c.t.torso.m('collar', -0.03)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('bicep', 0.01))],
});

registerPart({
  id: 'fringedshawl',
  slot: 'top',
  ...filed('ancient mideast'),
  label: 'Great fringed shawl',
  about: 'A shawl of ten feet of heavy wool, dyed purple and fringed a hand deep all round, wound about the body from the ankle up so that the fringe climbs it in a spiral, and thrown over the left shoulder: a king, a governor, a rich widow. It takes a servant to put on and there is no hurrying in it, which is what it is for.',
  walks: ['gentry', 'learned'],
  tags: ['outer', 'skirted', 'halfsleeves'],
  channels: { main: { label: 'Shawl', color: '#5a2f5f' }, under: { label: 'Tunic', color: '#e6dcc2' }, trim: { label: 'Woven border', color: '#d9ad45', kind: 'braid' }, fringe: FRINGE, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, S = LAYER.top, O = LAYER.outer - 0.001, waist = t.m('waist', -0.01), nk = neckline(c, 0.008), fit: Fit = (th, tt) => O + 0.0016 * Math.sin(th * 3 + tt * 34);
    underBriefs(c, 'under');
    bodice(c, 'under', waist, nk, S);
    piping(c, 'trim', t, (f) => [nk(f * TAU) - 0.002 / L, f * TAU], S + 0.0006, 0.0034, 44, 5);
    const end = arm.m('bicep', 0.04), sl = fitted(c, S, { tight: 0.003, slack: 0.005, folds: 0.002 });
    fittedSleeves(c, 'under', end, sl, { ink: 'ink', neck: nk });
    c.sides((side) => { const tube = c.tube('arm', side); band(c, 'trim', tube, end - 0.02 / AL, end + 0.002 / AL, sl(0, end) + 0.0002, 0.002); });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.34 : 0.1, offset: O, flare: 0.1, cols: 66, clear: 0.02, seat: 0.07, rows: 24, bloom: 0.004, ...OWN_THIGH, sewn: (at) => { const step = TAU / c.n(66), a = Math.round((FRONT + 1.1) / step) * step; edged(c, at, [a, a + 2 * TAU], (f) => 0.03 + 0.8 * f, 0.085, 2 * c.n(66), 0.003); } };
    skirt(c, 'main', shape);
    // (`sewn`: the border climbs it in a spiral, twice round, with its fringe)
    fringed(c, 'fringe', shape, 0.9, 0.095);
    // over the left shoulder
    const st = strapLine(c, 0.13, 0.03, 0.02, 1, 0.05), low = t.m('chest', 0.0), high = t.m('collar', 0.0), mid = (high + low) / 2, amp = (high - low) / 2, top = oneStrap(st, (th) => mid + amp * Math.cos(th));
    bodice(c, 'main', waist - 0.02 / L, top, (_k, th, tt) => fit(th, tt), undefined, 24, 72);
    const half = 0.055 / L, m2 = t.m('waist', 0.1), a2 = (high - t.m('waist', -0.02)) / 2, { lo, hi } = overLeft(st, (th) => m2 + a2 * Math.cos(th) - half, (th) => m2 + a2 * Math.cos(th) + half);
    c.loft('main', 'torso', { from: lo, to: hi, rows: 8, cols: 72, lipStart: 0.004, lipEnd: 0.004, ...overShoulder(c, (_k, th, tt) => fit(th, tt) + 0.0065) });
    c.loft('trim', 'torso', { from: (th) => lerp(lo(th), hi(th), 0.02), to: (th) => lerp(lo(th), hi(th), 0.24), rows: 2, cols: 72, ...overShoulder(c, (_k, th, tt) => fit(th, tt) + 0.0078) });
    if (!c.torn) { c.loft('fringe', 'torso', { from: (th) => Math.max(waist - 0.01 / L, lo(th) - 0.036 / L), to: (th) => lo(th) + 0.004 / L, rows: 2, cols: 72, theta: [FRONT - 0.75, FRONT + 1.0], lipStart: 0.002, offset: (_k, th, tt) => fit(th, tt) + 0.0052 }); strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0058, spread(FRONT - 0.7, FRONT + 0.95, 14).map((a): [number, number, number, number] => [Math.max(waist, lo(a) - 0.034 / L), lo(a) - 0.002 / L, a, a]), { taper: false, width: 0.0016 }); }
    strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0072, [[FRONT - 0.9, FRONT + 0.3], [FRONT + 0.2, FRONT + 1.15], [BACK - 0.9, BACK + 0.9]].map(([a, b]): [number, number, number, number] => [lerp(lo(a), hi(a), 0.6), lerp(lo(b), hi(b), 0.75), a, b]), { width: 0.0019, n: 12 });
    bustLines(c, 'ink', fit, { under: false });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.01), c.t.torso.m('collar', -0.03)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('bicep', 0.03))],
});

registerPart({
  id: 'scalecoat',
  slot: 'top',
  ...filed('ancient mideast nile'),
  label: 'Coat of bronze scales',
  about: 'Eight hundred scales of bronze laced in rows onto a coat of leather, each lapping over two below it, with short scaled sleeves, over a wool shirt whose fringe shows at the knee, and a broad belt to take the weight off the shoulders: a chariot soldier, a king\'s own guard. It comes in at the shoulder and jingles like a purse.',
  walks: ['guard'],
  tags: ['outer', 'skirted', 'halfsleeves', 'thicksleeves', 'armor'],
  channels: { main: { ...BRONZE, label: 'Scales' }, lace: { label: 'Leather coat', color: '#4a2f20', kind: 'leather' }, under: { label: 'Wool shirt', color: '#7a3a34' }, fringe: FRINGE, belt: { label: 'Belt', color: '#3a2519', kind: 'leather' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer, waist = t.m('waist', -0.02), ease = torsoEase(c), fit: Fit = (th, tt) => O + 0.5 * ease(th, tt), neck = neckline(c, 0.008), gone = (i: number) => c.ragged && c.rand(i) < (c.torn ? 0.34 : 0.1);
    underBriefs(c, 'under');
    bodice(c, 'lace', waist, neck, (_k, th, tt) => fit(th, tt));
    piping(c, 'lace', t, (f) => [neck(f * TAU) - 0.002 / L, f * TAU], O + 0.001, 0.0056, 48, 6);
    const scale = (p: Vector3, n: Vector3, s: Skin, k = 1) => ball(c.m('main'), facing(p, n.clone().addScaledVector(Y, 0.16).normalize(), [0.0205 * k, 0.0265 * k, 0.0036]), s, { rows: 3, cols: 9 });
    const rowH = 0.0335 / L, y1 = t.m('chest', 0.075); let r = 0;
    for (let y = waist + 0.03 / L; y < y1; y += rowH, r++) { const n = 27; for (const [i, a] of evenly(n, (th) => t.pos(y, th, _p), (r % 2) / 2).entries()) { if (y > neck(a) - 0.028 / L || (y > t.m('chest', 0.0) && Math.abs(Math.cos(a)) > 0.86) || gone(r * 40 + i)) continue; const q = on(t, y, a, fit(a, y) + 0.0022); scale(q.p, q.n, skinAt(t, y)); } }
    // the shirt's sleeves and, over them, the coat's
    const end = arm.m('bicep', 0.0), e2 = arm.m('elbow', -0.02), us = fitted(c, LAYER.top - 0.001, { tight: 0.003, slack: 0.006, folds: 0.003 }), sl = fitted(c, O - 0.001, { tight: 0.003, slack: 0.002 });
    fittedSleeves(c, 'lace', end, sl, { neck, lip: 0.007 });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      c.loft('under', tube, { from: end - 0.03 / AL, to: e2, offset: (_k, th, tt) => us(th, tt), lipEnd: 0.005, rows: 10 });
      band(c, 'fringe', tube, e2 - 0.018 / AL, e2 + 0.001 / AL, us(0, e2) + 0.0002, 0.002);
      for (let k = 0; k < 3; k++) for (let i = 0; i < 10; i++) { if (gone(500 + k * 14 + i + (sgn > 0 ? 60 : 0))) continue; const a = ((i + (k % 2) / 2) / 10) * TAU, y = end - (0.01 + 0.032 * k) / AL; if (k > 1 && Math.sin(a) < -0.5) continue; const q = on(tube, y, a, sl(a, y) + 0.0022), u = q.n.clone(); ball(c.m('main'), facing(q.p, u, [0.0198, 0.0245, 0.0036]), skinAt(tube, y), { rows: 3, cols: 9 }); }
    });
    const shirt: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.64 : 0.5, offset: O - 0.004, flare: 0.13, pleats: 6, pleatDepth: 0.006, cols: 60, ...HIP_LENGTH, clear: 0.024, bloom: 0.004, rows: 14 };
    skirt(c, 'under', shirt); fringed(c, 'fringe', shirt, 0.88, 0.115);
    const coat: SkirtOpts = { ...shirt, hem: c.d.hipY - (c.torn ? 0.1 : 0.21), offset: O, extra: 0.004, pleats: 0, cols: 56, rows: 10, sewn: (at) => { for (let k = 0; k < 5; k++) for (const [i, a] of evenly(32, (th) => at(th, 0.24 + 0.165 * k).p, (k % 2) / 2).entries()) { if (gone(700 + k * 40 + i)) continue; const q = at(a, 0.24 + 0.165 * k, 0.003); scale(q.p, q.n, q.s); } } };
    skirt(c, 'lace', coat);
    c.loft('belt', t, { from: waist - 0.036 / L, to: waist + 0.036 / L, steps: 5, cols: 48, offset: (k, th) => fit(th, waist) + 0.003 + 0.0058 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.35) });
    for (const h of [-0.022, 0.022]) piping(c, 'main', t, (f) => [waist + h / L, f * TAU], (th) => fit(th, waist) + 0.0078, 0.0028, 44, 5);
    for (let i = 0; i < 12; i++) { if (gone(990 + i)) continue; const a = FRONT + ((i + 0.5) / 12) * TAU, q = on(t, waist, a, fit(a, waist) + 0.0092); ball(c.m('main'), facing(q.p, q.n, [0.0098, 0.0098, 0.003]), skinAt(t, waist), { rows: 3, cols: 9 }); }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.02), c.t.torso.m('collar', -0.03)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('elbow', -0.03))],
});

registerPart({
  id: 'flouncedgown',
  slot: 'top',
  ...filed('ancient mideast'),
  label: 'Flounced gown',
  about: 'A gown to the ankle made of one flounce under another from the breast down, each a hand deep and pleated, leaving the right shoulder bare, with a gold band along its upper edge: a priestess, a queen, the goddess in the painting over both of them.',
  walks: ['gentry', 'learned', 'performer', 'townsfolk', 'labourer', 'traveller'],
  frame: 'feminine',
  tags: ['skirted', 'lowneck'],
  channels: { main: { label: 'Wool', color: '#e6d6b0' }, second: { label: 'Every other flounce', color: '#c9704a' }, trim: { label: 'Gold band', color: '#d9ad45', kind: 'braid' }, ink: { ...INK, label: 'Pleats' } },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top + 0.001, waist = t.m('waist', -0.01), st = strapLine(c, 0.13, 0.03, 0.02, 1, 0.044), low = t.m('chest', 0.045), high = t.m('collar', 0.0), mid = (high + low) / 2, amp = (high - low) / 2, top = oneStrap(st, (th) => mid + amp * Math.cos(th)), fit: Fit = () => O;
    underBriefs(c, 'main');
    bodice(c, 'main', waist, top, (_k, th, tt) => fit(th, tt), undefined, 26, 72);
    bustLines(c, 'ink', fit, { under: false });
    // the gold band along the slant, over the left shoulder
    const w = 0.02 / L, edge: Line = (th) => mid + amp * Math.cos(th), o = overLeft(st, (th) => edge(th) - w, edge);
    c.loft('trim', 'torso', { from: o.lo, to: o.hi, rows: 3, cols: 72, lipEnd: 0.002, ...overShoulder(c, (_k, th, tt) => fit(th, tt) + 0.0026) });
    // two flounces on the body, seven on the skirt
    const drape = (ch: string, y0: number, y1: number, e: number) => c.loft(ch, t, { from: (th) => y0 - (0.004 * Math.sin(th * 24)) / L, to: y1, steps: 4, cols: 96, tear: false, lipStart: 0.003, offset: (k, th) => O + 0.0015 + e * (1 - k) + 0.003 * Math.sin(th * 24) * (1 - k) });
    const ys = [waist - 0.004 / L, t.m('waist', 0.075)], hiB = t.m('chest', -0.055);
    drape('second', ys[1], hiB, 0.0105); drape('main', ys[0], ys[1] + 0.022 / L, 0.0115);
    for (const [y0, y1] of [[ys[1], hiB], [ys[0], ys[1]]]) strokes(c, 'ink', t, (th, tt) => O + 0.0024 + 0.0115 * (1 - (tt - y0) / (y1 - y0)) + 0.002 * Math.sin(th * 24), spread(0, TAU * (23 / 24), 24).map((a): [number, number, number, number] => [y0 + 0.004 / L, lerp(y0, y1, 0.75), a, a]), { taper: false, width: 0.0014 });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.36 : 0.08, offset: O, flare: 0.2, pleats: 24, pleatDepth: 0.004, cols: 96, clear: 0.022, seat: 0.08, rows: 24, bloom: 0.004, ...OWN_THIGH }, N = 7;
    skirt(c, 'main', shape);
    for (let i = N - 1; i >= 0; i--) {
      const v0 = i / N, v1 = (i + 1.12) / N, ch = i % 2 ? 'main' : 'second', S = 3;
      for (let k = 0; k < S; k++) skirt(c, ch, { ...shape, pleatDepth: 0.004, range: [lerp(v0, v1, k / S), Math.min(1, lerp(v0, v1, (k + 1) / S) + 0.004)], extra: 0.003 + 0.0042 * (k + 1), lip: k === S - 1 ? 0.004 : 0 });
      skirtLines(c, 'ink', { ...shape, extra: 0.0125 }, pleatLines(shape).filter((a) => !near(a, FRONT, 0.13) && !near(a, BACK, 0.13)), [lerp(v0, v1, 0.34), Math.min(0.995, lerp(v0, v1, 0.96))], 0.0036);
    }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.01), c.t.torso.m('chest', 0.02)), ...underBriefsCovers(c)],
});

// ---- legs and feet --------------------------------------------------------------------------------

registerPart({
  id: 'fleeceskirt',
  slot: 'bottom',
  ...filed('prehistoric | ancient mideast'),
  label: 'Skirt of fleece',
  about: 'A sheepskin with the wool outside, wound round the hips and combed into long locks that hang in rows like the feathers of a bird, a rolled girdle to hold it: the first thing anybody wore in the first town there was, and priests went on wearing it two thousand years after everyone else had cloth.',
  walks: ['gentry', 'learned', 'labourer', 'performer', 'guard', 'townsfolk'],
  channels: { main: { label: 'Fleece', color: '#cfc09c', kind: 'fur' }, lock: { label: 'Locks', color: '#ece2ca', kind: 'fur' }, girdle: { label: 'Girdle', color: '#a8703a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, B = LAYER.bottom + 0.003, top = t.m('belt', 0.04), slip = c.has('top', 'skirted'), rows = 5, n = 20;
    underBriefs(c, 'main');
    const shape: SkirtOpts = { top: t.sOf(top), hem: c.torn ? 0.54 : 0.36, offset: B, flare: slip ? 0.08 : 0.22, cols: 66, clear: 0.024, seat: 0.07, rows: 18, bloom: 0.01, ...OWN_THIGH, sewn: (at) => {
      // the locks: a leaf each, thick in the middle, in rows that lap
      for (let r = rows - 1; r >= 0; r--) for (const [i, a] of [...evenly(n, (th) => at(th, (r + 0.5) / rows).p, (r % 2) / 2), ...(r % 2 ? [-0.36, 0, 0.36] : [-0.18, 0.18]).map((d) => FRONT + d)].entries()) {
        if (c.ragged && c.rand(r * 30 + i) < (c.torn ? 0.36 : 0.14)) continue;
        const v0 = 0.01 + (0.93 * r) / rows, len = 1.42 / rows, e = slip ? 0.0015 : 0.004, wide = lerp(0.023, 0.031, r / (rows - 1)), qs = spread(0, 1, 6).map((f) => at(a + 0.05 * Math.sin(f * 3 + i * 2.1 + r) * f, Math.min(1, v0 + len * f), e + (slip ? 0.002 : 0.008) * f));
        if (v0 + len > 1) qs[5].p.y -= (v0 + len - 1) * (shape.top - shape.hem) * 0.6;
        sweep(c.m('lock'), qs.map((q) => q.p), (f): [number, number] => { const w = Math.pow(Math.max(0, Math.sin(Math.PI * lerp(0.2, 0.985, f))), 0.75); return [wide * w, (slip ? 0.0024 : 0.0062) * w]; }, (_p, f) => qs[Math.round(f * 5)].s, { cols: 7, caps: true, up: new Vector3(-Math.sin(a), 0, Math.cos(a)) });
      }
    } };
    skirt(c, 'main', shape);
    if (c.has('belt')) return;
    const fat = slip ? 0.005 : 0.013, lo = top - 0.026 / L, hi = top + 0.014 / L;
    c.loft('girdle', t, { from: lo, to: hi, steps: 6, cols: 44, offset: (k, th) => B + 0.003 + fat * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) + 0.001 * Math.sin(th * 16 + k * 6) });
    if (!slip) strokes(c, 'ink', t, () => B + 0.004 + fat, spread(0, TAU * (15 / 16), 16).map((a): [number, number, number, number] => [lo + 0.006 / L, hi - 0.006 / L, a, a + 0.16]), { width: 0.0018 });
  },
  covers: underBriefsCovers,
});

registerPart({
  id: 'fringekilt',
  slot: 'bottom',
  ...filed('ancient mideast'),
  label: 'Kilt with a fringed edge',
  about: 'A length of wool wrapped round the hips to the knee with its fringed edge coming down slantwise across the front, two bands woven in above the hem, a knotted cord for a belt: porters, potters, archers, thieves, and gentlemen in the hot months.',
  walks: ['labourer', 'rogue', 'guard', 'traveller', 'townsfolk', 'performer', 'gentry', 'learned'],
  channels: { main: { label: 'Wool', color: '#b08a5a' }, trim: { label: 'Woven bands', color: '#7a2f2a', kind: 'braid' }, fringe: FRINGE, cord: { label: 'Cord', color: '#5a3a24' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, B = LAYER.bottom + 0.002, top = t.m('belt', 0.04), slip = c.has('top', 'skirted');
    underBriefs(c, 'main');
    const shape: SkirtOpts = { top: t.sOf(top), hem: c.torn ? 0.62 : 0.47, offset: B, flare: slip ? 0.05 : 0.15, pleats: 5, pleatDepth: slip ? 0.003 : 0.009, cols: 62, clear: 0.022, seat: 0.07, rows: 14, bloom: 0.005, ...OWN_THIGH, sewn: (at) => { if (!slip) edged(c, at, [FRONT + 0.52, FRONT - 0.5], (f) => 0.03 + 0.8 * f, 0.12, 18, 0.001); } };
    skirt(c, 'main', shape);
    for (const v of [0.68, 0.77]) skirt(c, 'trim', { ...shape, range: [v, v + 0.035], extra: 0.0012, lip: 0 });
    fringed(c, 'fringe', shape, 0.86, 0.135);
    if (slip) return void band(c, 'cord', 'torso', top - 0.016 / L, top + 0.004 / L, B + 0.001, 0.003);
    skirtLines(c, 'ink', shape, pleatLines(shape).filter((a) => !near(a, FRONT, 0.6)), [0.08, 0.64], 0.006);
    if (c.has('belt')) return;
    for (const s of [0, 1]) piping(c, 'cord', t, (f) => [top + (-0.006 + 0.004 * Math.sin(f * TAU * 20 + s * Math.PI)) / L, f * TAU], (th) => B + 0.0065 + 0.003 * Math.cos(th * 20 + s * Math.PI), 0.0056, 80, 5);
    const k = on(t, top - 0.006 / L, FRONT - 0.6, B + 0.013), hips = c.rigid('Hips');
    ball(c.m('cord'), facing(k.p, k.n, [0.015, 0.014, 0.0105]), hips, { rows: 5, cols: 9 });
    for (const [da, len] of [[0.06, 0.14], [-0.05, 0.18]]) { const e = onSkirt(c, shape, FRONT - 0.6 + da * 1.5, k.p.y - len, 0.01).p; sweep(c.m('cord'), [k.p, onSkirt(c, shape, FRONT - 0.6 + da, k.p.y - len * 0.5, 0.01).p, e], 0.0044, hips, { cols: 6, caps: true }); sweep(c.m('fringe'), [e.clone().addScaledVector(Y, 0.006), e.clone().addScaledVector(Y, -0.03)], (f) => 0.0062 + 0.0035 * f, hips, { cols: 7, caps: true }); }
  },
  covers: underBriefsCovers,
});

const HEEL: BootSpec = { off: 0.0024, top: 0, sole: 0.013, margin: 0.0035, toe: 'round', crisp: 0.24 };
registerPart({
  id: 'heelsandals',
  slot: 'boots',
  ...filed('ancient mideast'),
  label: 'Sandals with a closed heel',
  about: 'A sole with a cup of leather round the heel, dyed in two colours, laced to the foot by a cord that goes from side to side over the instep and round the great toe: what the kings wear on the walls, and what their porters wear under them.',
  walks: ['townsfolk', 'learned', 'gentry', 'guard', 'labourer', 'traveller', 'performer', 'rogue'],
  channels: { main: { label: 'Heel cup', color: '#8a3a2a', kind: 'leather' }, sole: { label: 'Sole', color: '#6a4a2c', kind: 'leather' }, second: { label: 'Second colour', color: '#2f4f7a', kind: 'leather' }, cord: { label: 'Cord', color: '#d9c08a' } },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, HEEL), { foot } = sh, H = HEEL.sole, hb = c.rigid(sh.footBone), tb = c.rigid(side === 'L' ? 'LeftToes' : 'RightToes'), k = sh.ft, at = (z: number, a: number, e = 0.003) => { foot.surf(sh.fz(z), a * DEG, _p, _n); return _p.clone().addScaledVector(_n, e); }, toe = sgn > 0 ? 180 - 63 : 63;
      bootSole(sh, 'sole');
      // the cup: a wall round the heel in two colours, highest behind
      const ring = (h: number, a: number) => { const dir = new Vector3(Math.cos(a) * sgn, 0, -Math.sin(a)), q = footEdge(sh, new Vector3(c.d.hipX * sgn, Math.max(h, 0.012), 0.0), dir, new Vector3()); return { p: q.addScaledVector(dir, 0.0022), n: dir }; };
      for (const [ch, y0, y1, e] of [['main', H * 0.7, 0.036, 0.0014], ['second', 0.034, 0.062, 0]] as const) for (const o of [1, -1]) sheet(c.m(ch), 4, 18, (u, v, q) => { const a = lerp(-0.62, Math.PI + 0.62, u), hi = y1 - 0.02 * Math.pow(Math.abs(2 * u - 1), 3) * (y1 > 0.05 ? 1 : 0.4), r = ring(lerp(y0, hi, v), a); q.copy(r.p).addScaledVector(r.n, e + (o > 0 ? 0.0024 : 0)); }, () => hb, o > 0 ? new Vector3(0, 0, -1) : Z);
      sweep(c.m('cord'), spread(-0.62, Math.PI + 0.62, 16).map((a, i) => ring(0.061 - 0.02 * Math.pow(Math.abs((2 * i) / 15 - 1), 3), a).p.addScaledVector(ring(0.05, a).n, 0.0016)), 0.0028, hb, { cols: 5, caps: true });
      // the cord: three crossings, and round the great toe
      for (const [z0, z1] of [[0.036, 0.05], [0.056, 0.05], [0.056, 0.072]]) if (!(c.torn && z1 > 0.07)) seam(sh, 'cord', (f) => [sh.fz(lerp(z0, z1, f)), lerp(6, 174, f) * DEG], 0.0026, 0.0042 * k, 14);
      const post = at(0.1285, toe, 0.0036); sweep(c.m('cord'), [new Vector3(post.x, H - 0.003, post.z), post], 0.0038 * k, tb, { cols: 6, caps: true });
      seam(sh, 'cord', (f) => [sh.fz(lerp(0.1285, 0.066, f)), lerp(toe, 90, Math.pow(f, 1.4)) * DEG], 0.0026, 0.004 * k, 12);
      seam(sh, 'cord', (f) => [sh.fz(0.112 + 0.004 * Math.sin(Math.PI * f)), lerp(toe, sgn > 0 ? 176 : 4, f) * DEG], 0.0024, 0.0036 * k, 8);
    });
  },
});

const LACED: BootSpec = { off: 0.0062, top: 0.24, topFn: (th) => 0.012 * near(th, FRONT, 1), sole: 0.012, margin: 0.003, toe: 'round', throat: 0.03, fit: SHAFT, crisp: 0.4 };
registerPart({
  id: 'lacedboots',
  slot: 'boots',
  ...filed('ancient mideast'),
  label: 'Laced campaign boots',
  about: 'Boots of ox hide to the middle of the shin, laced up the front over a tongue with twelve turns of cord and tied under the knee, two bands of a lighter hide sewn on for looks: the best thing the army ever gave anybody, taken off the dead first.',
  walks: ['guard', 'rogue', 'traveller', 'labourer'],
  tags: ['tall'],
  channels: { main: { label: 'Ox hide', color: '#6a4228', kind: 'leather' }, sole: { label: 'Sole', color: '#3f281a', kind: 'leather' }, band: { label: 'Light bands', color: '#b98a5a', kind: 'leather' }, lace: { label: 'Laces', color: '#d9c08a' }, tongue: { label: 'Tongue', color: '#8a5a38', kind: 'leather' } },
  build(c) {
    c.sides((side, sgn) => {
      const s = LACED, sh = shoe(c, side, sgn, s);
      upper(sh, 'main', 28); bootSole(sh, 'sole'); welt(sh, 'band', 0.002); shaft(sh, 'main'); bootCollar(sh, 'band', 0.0036, 0.0006, 22);
      for (const h of [0.06, 0.14]) shaftBand(sh, 'band', h, h + 0.02, 0.0006, 0.002);
      // the tongue, with the lace crossing over it
      for (const x of [-0.18, -0.06, 0.06, 0.18]) shaftSeam(sh, 'tongue', (f) => [lerp(0.018, s.top - 0.012, f), FRONT + x], 0.0012, 0.0056, 14);
      const n = c.ragged ? 6 : 9; for (let i = 0; i < n; i++) for (const e of [1, -1]) { if (c.torn && i > 4) continue; const y0 = lerp(0.024, s.top - 0.03, i / n), y1 = lerp(0.024, s.top - 0.03, (i + 1) / n); shaftSeam(sh, 'lace', (f) => [lerp(y0, y1, f), FRONT + e * lerp(-0.34, 0.34, f)], 0.006, 0.0026, 6); }
      if (!c.torn) shaftSeam(sh, 'lace', (f) => [s.top - 0.018, f * TAU], 0.0034, 0.0034, 28);
      seam(sh, 'band', (f) => [sh.fz(0.118 + 0.008 * Math.sin(Math.PI * f)), lerp(8, 172, f) * DEG], 0.0007, 0.0026, 14);
      shaftSeam(sh, 'band', (f) => [lerp(s.top - 0.02, 0.02, f), BACK], 0.0006, 0.0022, 12);
    });
  },
  covers: (c) => bootCovers(c, LACED),
});

// ---- on the head -----------------------------------------------------------------------------------

registerPart({
  id: 'rollcap',
  slot: 'hat',
  ...filed('ancient mideast'),
  label: 'Cap with a rolled brim',
  about: 'A round cap of close-curled lambskin with its edge turned up into a brim as thick as a wrist: rulers of small cities wear it on their statues, and so does anybody who has once had his likeness made.',
  walks: ['gentry', 'learned', 'townsfolk', 'performer', 'traveller'],
  channels: { main: { label: 'Cap', color: '#8a6a48', kind: 'fur' }, brim: { label: 'Rolled brim', color: '#6a4c32', kind: 'fur' }, curl: { label: 'Curls', color: '#a8845c', kind: 'fur' } },
  hat: { hair: 'tuck', line: 0.72 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.003, m = bandFrame(c, line - 0.012, g, { tilt: -5 }), V = (r: number, a: number, y: number) => new Vector3(r * Math.cos(a), y, r * Math.sin(a)).applyMatrix4(m);
    lathe(c.m('main'), [[1.02, 0.03], [1.04, 0.07], [0.98, 0.112], [0.82, 0.145], [0.55, 0.168], [0.25, 0.178], [0, 0.18]], m, hd, { cols: 36 });
    lathe(c.m('brim'), [[1.0, -0.006], [1.1, -0.006], [1.2, 0.008], [1.245, 0.034], [1.21, 0.062], [1.1, 0.074], [1.0, 0.07]], m, hd, { cols: 40 });
    // snail curls, in rows
    const curl = (p: Vector3, n: Vector3, r: number) => { ball(c.m('curl'), facing(p, n, [r, r * 0.96, r * 0.52]), hd, { rows: 3, cols: 9 }); };
    const mid = V(0, 0, 0.02); let i = 0;
    for (const [y, r, n] of [[0.012, 1.225, 25], [0.042, 1.245, 25], [0.07, 1.14, 23], [0.092, 1.03, 21], [0.122, 0.945, 19], [0.148, 0.79, 15], [0.166, 0.55, 10], [0.177, 0.26, 5]] as const) for (let k = 0; k < n; k++) { i++; if (c.ragged && c.rand(i) < (c.torn ? 0.5 : 0.22)) continue; const a = ((k + (i % 3) * 0.1 + (y > 0.04 ? 0.5 : 0)) / n) * TAU, p = V(r, a, y); curl(p, p.clone().sub(mid).normalize(), 0.0168 * hs); }
  },
});

registerPart({
  id: 'conehelm',
  slot: 'hat',
  ...filed('ancient mideast'),
  label: 'Pointed bronze helmet',
  about: 'A tall cone of bronze beaten from one sheet, with two raised ribs that cross over the brow, flaps of leather and scales over the ears and a curtain of the same behind: a spearman of the line. The arrows of three empires have slid off it.',
  walks: ['guard', 'rogue'],
  channels: { main: BRONZE, trim: { label: 'Ribs & rim', color: '#d9a95a', kind: 'metal' }, flap: { label: 'Leather flaps', color: '#5a3a24', kind: 'leather' }, scale: { label: 'Scales', color: '#a87838', kind: 'metal' } },
  hat: { hair: 'hide', line: 0.7, hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.003, m = bandFrame(c, line - 0.014, g, { tilt: -5 }), prof: [number, number][] = [[1.02, -0.008], [1.07, 0.0], [1.06, 0.045], [0.97, 0.095], [0.77, 0.15], [0.5, 0.21], [0.26, 0.268], [0.1, 0.312], [0.045, 0.335], [0, 0.34]], R = (y: number) => { for (let i = 1; i < prof.length - 1; i++) if (y <= prof[i + 1][1]) return lerp(prof[i][0], prof[i + 1][0], (y - prof[i][1]) / (prof[i + 1][1] - prof[i][1])); return 0; }, dent = (p: Vector3) => { if (!c.ragged) return; const a = Math.atan2(p.z, p.x), k = near(a, 0.7, 0.5) * near(p.y, 0.09, 0.06); p.x *= 1 - 0.16 * k; p.z *= 1 - 0.16 * k; }, V = (a: number, y: number, e = 0) => { const p = new Vector3((R(y) + e) * Math.cos(a), y, (R(y) + e) * Math.sin(a)); dent(p); return p.applyMatrix4(m); };
    lathe(c.m('main'), prof, m, hd, { cols: 36, warp: dent });
    lathe(c.m('trim'), [[1.03, -0.012], [1.095, -0.01], [1.1, 0.01], [1.076, 0.016]], m, hd, { cols: 40 });
    // the ribs: up from the temples, crossing at the brow, round to the back
    for (const s of [1, -1]) for (const h of [0, 0.02]) sweep(c.m('trim'), spread(-0.35, 1, 14).map((f) => { const a = FRONT + s * f * 2.4; return V(a, 0.028 + h + 0.1 * Math.pow(Math.max(0, 1 - Math.abs(f) / 0.75), 1.4), 0.008); }), 0.0042 * hs, hd, { cols: 6, caps: true });
    for (const y of [0.15, 0.17]) sweep(c.m('trim'), spread(0, TAU * (23 / 24), 24).map((a) => V(a, y, 0.006)), 0.0034 * hs, hd, { closed: true, cols: 5 });
    // flaps, with scales on them
    const y0 = line - 0.03, yl = c.t.head.sOf(y0 + 0.02), yc = c.t.head.sOf(c.t.head.m('chin')) + 0.014 * hs;
    curtain(c, 'flap', { a0: 58, top: y0, bottom: (a) => (a > 116 ? c.d.shoulderY + (c.torn ? 0.08 : 0.05) : lerp(yl, yc, Math.pow(near(a * DEG, 82 * DEG, 0.52), 0.5))), gap: () => (g + 0.009) / hs, thick: 0.007, hang: 0.12, rows: 10, cols: 84, rigid: true });
    if (c.torn) return;
    for (const s of [1, -1]) for (let r = 0; r < 4; r++) for (let i = 0; i < 3 - (r === 3 ? 1 : 0); i++) { if (c.ragged && c.rand(r * 5 + i + (s > 0 ? 30 : 0)) < 0.25) continue; const a = 70 + 11 * i + (r % 2 ? 5 : 0), t = lerp(y0 - 0.07, 0.2, r / 3), q = onHead(c, t, FRONT - s * a * DEG, (g + 0.0185) / hs + 0.004); ball(c.m('scale'), facing(q.p, q.n, [0.0118 * hs, 0.0155 * hs, 0.003 * hs]), hd, { rows: 3, cols: 8 }); }
  },
});

registerPart({
  id: 'flutedcrown',
  slot: 'hat',
  ...filed('ancient mideast'),
  label: 'Tall felt crown with a spike',
  about: 'A tall cap of white felt like a flowerpot upside down with a small cone standing on its top, three bands of gold rosettes round it and two fringed ribbons down the back: only one person in the world may wear it, and that person is the king of the world, it says so on the wall.',
  walks: ['gentry'],
  channels: { main: { label: 'Felt', color: '#efe7d4', kind: 'felt' }, band: { label: 'Bands', color: '#a8322f' }, gold: GOLD, ribbon: { label: 'Ribbons', color: '#a8322f' }, fringe: FRINGE },
  hat: { hair: 'tuck', line: 0.74 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.003, m = bandFrame(c, line - 0.012, g, { tilt: -6 }), sag = c.torn ? 0.03 : 0, R = (y: number) => lerp(1.045, 0.74, y / 0.205), lean = (p: Vector3) => { p.z -= sag * 14 * Math.pow(Math.max(0, p.y) / 0.2, 2) * 0.05; }, V = (a: number, y: number, e = 0) => { const p = new Vector3((R(y) + e) * Math.cos(a), y, (R(y) + e) * Math.sin(a)); lean(p); return p.applyMatrix4(m); };
    lathe(c.m('main'), [[1.02, -0.006], [R(0), 0.0], [R(0.1), 0.1], [R(0.2), 0.198], [0.7, 0.207], [0.4, 0.214], [0.22, 0.22], [0.16, 0.24], [0.1, 0.268], [0.035, 0.288], [0, 0.29]], m, hd, { cols: 40, warp: lean });
    for (const [y, h] of [[0.004, 0.03], [0.086, 0.022], [0.17, 0.022]]) { lathe(c.m('band'), [[R(y) + 0.004, y], [R(y) + 0.022, y + 0.004], [R(y + h) + 0.022, y + h - 0.004], [R(y + h) + 0.004, y + h]], m, hd, { cols: 40, warp: lean }); const n = 18; for (let i = 0; i < n; i++) { if (c.ragged && c.rand(i + y * 900) < (c.torn ? 0.5 : 0.2)) continue; const a = (i / n) * TAU + 0.05, p = V(a, y + h / 2, 0.024); ball(c.m('gold'), facing(p, new Vector3(Math.cos(a), 0, Math.sin(a)), [0.0082 * hs, 0.0082 * hs, 0.0026 * hs]), hd, { rows: 3, cols: 8 }); } }
    // flutes between the bands
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; for (const [y0, y1] of [[0.038, 0.082], [0.112, 0.166]]) sweep(c.m('gold'), [V(a, y0, 0.004), V(a, y1, 0.004)], 0.0015 * hs, hd, { cols: 3 }); }
    if (!c.ragged) for (const s of [1, -1]) { const q = V(BACK + s * 0.1, 0.004, 0.02), y1 = c.d.shoulderY - 0.05, pts = [q, q.clone().add(new Vector3(s * 0.008, -0.05, -0.016)), new Vector3(q.x + s * 0.016, lerp(q.y, y1, 0.6), q.z - 0.03), new Vector3(q.x + s * 0.02, y1, q.z - 0.04)]; sweep(c.m('ribbon'), pts, (): [number, number] => [0.0125 * hs, 0.0018 * hs], hd, { cols: 6, caps: true, up: X }); for (const x of [-0.008, 0, 0.008]) sweep(c.m('fringe'), [pts[3].clone().add(new Vector3(x * hs, 0.002, 0)), pts[3].clone().add(new Vector3(x * hs, -0.028, 0))], 0.0032 * hs, hd, { cols: 5, caps: true }); }
  },
});

registerPart({
  id: 'leafdiadem',
  slot: 'hat',
  ...filed('ancient mideast'),
  label: 'Diadem of gold leaves',
  about: 'Gold leaves as thin as breath hung in rows on strings of blue and red beads across the brow and all round, ribbons of gold over the hair, and at the back a comb with three gold flowers on tall stems that tremble: she was buried in it, and forty people with her to hold the mirror.',
  walks: ['gentry', 'performer'],
  frame: 'feminine',
  channels: { main: { ...GOLD, label: 'Gold leaves' }, blue: LAPIS, red: CARNELIAN },
  hat: { hair: 'keep', band: [-0.06, 0.05] },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = c.t.head.m('hatLine') + 0.01, over = (th: number, t: number) => hairOffsetAt(c, t, th) + 0.002, at = (t: number, th: number, e: number) => onHead(c, t, th, (over(th, t) + e) / hs), gone = (i: number) => c.ragged && c.rand(i) < (c.torn ? 0.5 : 0.2);
    for (const [r, t] of [t0 + 0.028, t0 - 0.018].entries()) {
      sweep(c.m('main'), spread(0, TAU * (35 / 36), 36).map((a) => at(t, a, 0.0026).p), 0.0024 * hs, hd, { closed: true, cols: 5 });
      for (let i = 0; i < 26; i++) { if (gone(r * 60 + i)) continue; const q = at(t, ((i + 0.5) / 26) * TAU, 0.0036); ball(c.m(i % 2 ? 'blue' : 'red'), facing(q.p, q.n, [0.0072 * hs, 0.0058 * hs, 0.0046 * hs]), hd, { rows: 4, cols: 7 }); }
      // the leaves hang from it
      const n = 17; for (let i = 0; i < n; i++) { if (gone(r * 60 + 30 + i)) continue; const a = FRONT + ((i + (r ? 0.5 : 0)) / n) * TAU, q = [0, 0.4, 0.8, 1].map((f) => at(t - 0.012 - (r ? 0.082 : 0.075) * f, a, 0.0052 + 0.004 * Math.sin(Math.PI * f)).p); sweep(c.m('main'), q, (f): [number, number] => [0.0125 * hs * Math.pow(Math.max(0, Math.sin(Math.PI * lerp(0.16, 0.97, f))), 0.8), 0.0015 * hs], hd, { cols: 6, caps: true, up: new Vector3(-Math.sin(a), 0, Math.cos(a)) }); }
    }
    // ribbons over the hair, and the comb
    for (const s of [1, -1]) sweep(c.m('main'), spread(0, 1, 12).map((f) => { const a = f * Math.PI, y = Math.sin(a), t = lerp(t0 + 0.06, 0.93, y), th = FRONT + (f < 0.5 ? s * 0.5 : Math.PI - s * 0.5) * 1; return at(t, f < 0.5 ? th : FRONT + Math.PI - s * 0.5, 0.0034).p; }), (): [number, number] => [0.0052 * hs, 0.0014 * hs], hd, { cols: 5, caps: true, up: X });
    if (c.torn) return;
    const root = at(0.74, BACK, 0.006).p;
    for (const [x, h] of [[-0.5, 0.115], [0, 0.145], [0.5, 0.115]]) { const top = root.clone().add(new Vector3(x * 0.085 * hs, h * hs, -0.034 * hs)), mid = root.clone().lerp(top, 0.5).add(new Vector3(0, 0.004 * hs, -0.01 * hs)); sweep(c.m('main'), [root, mid, top], 0.0024 * hs, hd, { cols: 5 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, u = new Vector3(Math.cos(a), Math.sin(a), 0); ball(c.m('main'), facing(top.clone().addScaledVector(u, 0.0095 * hs), new Vector3(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 1).normalize(), [0.0068 * hs, 0.0068 * hs, 0.0022 * hs]), hd, { rows: 3, cols: 7 }); } ball(c.m('blue'), facing(top.clone().addScaledVector(Z, 0.002 * hs), Z, 0.0062 * hs), hd, { rows: 4, cols: 8 }); }
  },
});

registerPart({
  id: 'browcloth',
  slot: 'hat',
  ...filed('ancient mideast'),
  label: 'Cloth wound round the brow',
  about: 'A strip of striped wool wound twice round the head to keep the hair and the sweat off the face, tied at the back with its fringed ends hanging: brick carriers, boatmen, shepherds, and people who would rather not be recognised by their haircut.',
  walks: ['labourer', 'rogue', 'traveller', 'townsfolk', 'performer', 'guard'],
  channels: { main: { label: 'Wool', color: '#a8573a' }, stripe: { label: 'Stripes', color: '#e6d3a4' }, fringe: FRINGE, ink: INK },
  hat: { hair: 'keep', band: [-0.06, 0.05] },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = c.t.head.m('hatLine') - 0.02, over = (th: number, t: number) => hairOffsetAt(c, t, th) + 0.002, tilt = (th: number, s: number) => s * 0.014 * Math.cos(th);
    for (const [s, h] of [[1, 0.0], [-1, 0.0024]] as const) { const lo = (th: number) => t0 - 0.03 + tilt(th, s), hi = (th: number) => t0 + 0.04 + tilt(th, s); c.loft('main', 'head', { from: lo, to: hi, steps: 5, cols: 44, offset: (k, th, t) => over(th, t) + h + 0.0052 * hs * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) }); if (s < 0 && !c.ragged) for (const f of [0.28, 0.64]) c.loft('stripe', 'head', { from: (th) => lerp(lo(th), hi(th), f), to: (th) => lerp(lo(th), hi(th), f + 0.11), steps: 2, cols: 44, offset: (_k, th, t) => over(th, t) + h + 0.0078 * hs }); }
    const k = onHead(c, t0 + 0.005, BACK, (over(BACK, t0) + 0.01) / hs), end = (s: number, l: number) => [k.p, k.p.clone().add(new Vector3(s * 0.022 * hs, -0.03 * hs, -0.018 * hs)), k.p.clone().add(new Vector3(s * 0.034 * hs, -(l * 0.6) * hs, -0.022 * hs)), k.p.clone().add(new Vector3(s * 0.038 * hs, -l * hs, -0.016 * hs))];
    ball(c.m('main'), facing(k.p, k.n, [0.0165 * hs, 0.0145 * hs, 0.011 * hs]), hd, { rows: 5, cols: 9 });
    for (const [s, l] of [[1, 0.105], [-1, 0.13]]) { if (c.torn && s > 0) continue; const e = end(s, l); sweep(c.m('main'), e, (f): [number, number] => [(0.008 + 0.0065 * f) * hs, 0.0022 * hs], hd, { cols: 6, caps: true, up: X }); for (const x of [-0.009, 0, 0.009]) sweep(c.m('fringe'), [e[3].clone().add(new Vector3(x * hs, 0.002, 0)), e[3].clone().add(new Vector3(x * hs, -0.022 * hs, 0))], 0.0032 * hs, hd, { cols: 5, caps: true }); }
  },
});

// ---- the face, the neck ---------------------------------------------------------------------------------

registerPart({
  id: 'curledbeard',
  slot: 'beard',
  ...filed('ancient mideast'),
  label: 'Beard curled in rows and cut square',
  about: 'A beard to the breastbone, curled with hot irons into rows of tight ringlets one above the other, waves combed between them, and cut off straight at the bottom like a hedge: it is oiled every morning, and it is most of what is meant by dignity.',
  tags: ['jaw', 'wide', 'long'],
  walks: ['gentry', 'learned', 'guard'],
  channels: BEARD,
  build(c) {
    const d = c.d, hs = d.hs, t = c.t.torso, hd = c.rigid('Head');
    moustache(c, 1.15, 1.6, 23);
    jawBeard(c, FULL_TOP, 0.014, 98, 0.018);
    // rows of curls over the jaw
    const curl = (p: Vector3, n: Vector3, r: number, s: Skin) => ball(c.m('main'), facing(p, n, [r, r, r * 0.6]), s, { rows: 4, cols: 8 });
    for (const [t0, n, w] of [[0.13, 11, 1.25], [0.06, 11, 1.2]] as const) for (let i = 0; i < n; i++) { const a = FRONT + ((i + 0.5) / n - 0.5) * 2 * w, q = onHead(c, t0 + 0.12 * Math.pow(Math.abs(a - FRONT) / w, 2), a, 0.019); if (!(c.ragged && c.rand(i + t0 * 100) < 0.2)) curl(q.p, q.n, 0.0105 * hs, hd); }
    // the block of it, in front of the chest, as a slab with a flat foot
    const chin = d.chinY, len = (c.torn ? 0.075 : 0.135) * hs, front = (y: number) => { const tt = t.tOf(y); if (tt > t.m('neckBase')) return -9; t.surf(tt, FRONT, _p, _n); return _p.z + topLayer(c) + 0.012; };
    c.t.head.surf(c.t.head.tOf(chin + 0.03 * hs), FRONT, _p, _n);
    const z0 = _p.z - 0.018 * hs; let z = z0; const pts = spread(0.028, -len / hs, 7).map((v) => { const y = chin + v * hs; z = Math.max(z - 0.001, z0 - 0.004 * hs, front(y)); return new Vector3(0, y, z); }), sk = (p: Vector3) => { const k = smoothstep(d.neckY - 0.01, chin + 0.01, p.y), a = Float32Array.from(c.rigid('Chest')) as unknown as Skin, b = c.rigid('Head'), h = 0.4 + 0.6 * k; for (let i = 0; i < a.length; i++) a[i] = a[i] * (1 - h) + b[i] * h; return a; };
    const wide = (f: number) => lerp(0.05, 0.057, f) * hs;
    sweep(c.m('main'), pts, (f): [number, number] => [wide(f), 0.0165 * hs], sk, { cols: 14, caps: true, up: X });
    const R = c.torn ? 4 : 7;
    for (let r = 0; r < R; r++) { const f = (r + 0.7) / R, i = f * 6, p = pts[Math.min(5, Math.floor(i))].clone().lerp(pts[Math.min(6, Math.floor(i) + 1)], i % 1), wave = r % 3 === 2, n = 6; for (let k = 0; k < n; k++) { if (c.ragged && c.rand(60 + r * 8 + k) < 0.18) continue; const x = ((k + 0.5) / n) * 2 - 1, q = p.clone().add(new Vector3(x * wide(f) * 0.93, 0, 0.0155 * hs * Math.sqrt(1 - 0.75 * x * x))), nn = new Vector3(x * 0.7, 0, 1).normalize(); if (wave) sweep(c.m('main'), [q.clone().add(new Vector3(0, 0.011 * hs, 0)), q.clone().add(new Vector3(0.003 * hs, 0, 0.002)), q.clone().add(new Vector3(0, -0.011 * hs, 0))], 0.0062 * hs, sk(q), { cols: 6, caps: true }); else curl(q, nn, 0.0112 * hs, sk(q)); } }
  },
});

registerPart({
  id: 'sealstring',
  slot: 'neck',
  ...filed('ancient mideast'),
  label: 'String of beads with a seal',
  about: 'Long beads of blue stone and red, with gold between, and hanging from them a little stone roller carved all round with a scene: a bull, a star, a man before a god. Rolled over wet clay it is its owner\'s name, and losing it is announced by a trumpeter.',
  walks: ['learned', 'gentry', 'townsfolk', 'performer', 'traveller'],
  channels: { main: { ...LAPIS, label: 'Blue beads' }, second: { ...CARNELIAN, label: 'Red beads' }, gold: GOLD, seal: { label: 'Seal', color: '#e0dccf', kind: 'plastic' }, ink: { ...INK, label: 'Carving' } },
  build(c) {
    const l = loop(c, { low: c.d.shoulderY - 0.112, r: 0.0055, heavy: 5, n: 30, start: -0.02 }), N = l.pts.length;
    drawLoop(c, 'gold', l, 0.0022, 5);
    for (let i = 0; i < N; i++) { if (c.ragged && c.rand(i) < (c.torn ? 0.5 : 0.2)) continue; const a = l.pts[i], b = l.pts[(i + 1) % N], s = hangs(c, a); sweep(c.m(i % 2 ? 'second' : 'main'), [a.clone().lerp(b, 0.12), a.clone().lerp(b, 0.5), a.clone().lerp(b, 0.82)], (f) => 0.0058 * Math.pow(Math.sin(Math.PI * lerp(0.2, 0.8, f)), 0.6), s, { cols: 6, caps: true }); if (i % 2) ball(c.m('gold'), facing(a.clone().lerp(b, 0.96), b.clone().sub(a).normalize(), [0.0056, 0.0056, 0.003]), s, { rows: 3, cols: 7 }); }
    const p = l.pts[l.low].clone().add(new Vector3(0, -0.01, 0.005)), s = hangs(c, p), B = p.clone().add(new Vector3(0, -0.018, 0.0));
    cyl(c.m('seal'), xf([B.x, B.y, B.z], [0, 0, 90 * DEG]), 0.0098, 0.0098, 0.034, s, 14);
    for (const x of [-0.019, 0.019]) ball(c.m('gold'), facing(B.clone().add(new Vector3(x, 0, 0)), new Vector3(Math.sign(x), 0, 0), [0.0102, 0.0102, 0.0038]), s, { rows: 4, cols: 10 });
    for (const x of [-0.011, -0.003, 0.005, 0.012]) sweep(c.m('ink'), [B.clone().add(new Vector3(x, 0.0055, 0.0085)), B.clone().add(new Vector3(x + 0.002, 0, 0.0102)), B.clone().add(new Vector3(x - 0.001, -0.0055, 0.0085))], 0.0013, s, { cols: 4 });
    for (const x of [-0.019, 0.019]) sweep(c.m('gold'), [B.clone().add(new Vector3(x, 0.006, 0)), B.clone().add(new Vector3(x * 0.6, 0.017, -0.001)), p], 0.0016, s, { cols: 4 });
  },
});

// ---- arms, hip, belt and back ---------------------------------------------------------------------------

registerPart({
  id: 'rosettebands',
  slot: 'arms',
  ...filed('ancient mideast'),
  label: 'Rosette wristbands and coiled armlets',
  about: 'A gold band on each wrist with a rosette as big as an egg yolk on it, worn like a watch that has nothing to tell, and on each upper arm a rod of gold coiled once and a half with a ram\'s head at either end.',
  walks: ['gentry', 'guard', 'performer', 'learned'],
  channels: { main: GOLD, stone: { ...CARNELIAN, label: 'Stones' } },
  build(c) {
    const arm = c.t.armL, AL = arm.length, w = armGapH(c, true) + 0.002, u = armGap(c) + 0.0048;
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), y = arm.m('wrist', -0.024), b = arm.m('bicep', 0.004);
      band(c, 'main', tube, y - 0.0105 / AL, y + 0.0105 / AL, w - 0.001, 0.0042);
      if (!(c.torn && sgn > 0)) { const q = on(tube, y, 90 * DEG, w + 0.0044), s = skinAt(tube, y), m = facing(q.p, q.n); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; ball(c.m('main'), facing(new Vector3(Math.cos(a) * 0.0118, Math.sin(a) * 0.0118, 0).applyMatrix4(m), q.n, [0.0066, 0.0066, 0.0028]), s, { rows: 3, cols: 7 }); } ball(c.m('stone'), facing(q.p.clone().addScaledVector(q.n, 0.001), q.n, [0.0072, 0.0072, 0.0042]), s, { rows: 4, cols: 9 }); }
      if (c.torn) return;
      // the coil
      const s = skinAt(tube, b), pts = spread(0, 1, 30).map((f) => on(tube, b + (0.022 * (f - 0.5)) / AL, (-20 + 540 * f) * DEG, u).p);
      sweep(c.m('main'), pts, 0.0052, s, { cols: 7, caps: true });
      for (const e of [0, 29]) { const p = pts[e], d = p.clone().sub(pts[e ? 27 : 2]).normalize(); ball(c.m('main'), facing(p.clone().addScaledVector(d, 0.004), d, [0.0088, 0.0078, 0.012]), s, { rows: 5, cols: 9 }); ball(c.m('stone'), facing(p.clone().addScaledVector(d, 0.006).addScaledVector(on(tube, b, 0, 0).n, 0.002), d, 0.0036), s, { rows: 3, cols: 6 }); }
    });
  },
});

registerPart({
  id: 'tabletpouch',
  slot: 'hip',
  ...filed('ancient mideast'),
  label: 'Tablets, reed and pouch',
  about: 'A leather pouch at the hip with two clay tablets sticking out of it, covered to the edges in small wedges, a cut reed pushed through the flap to write with and a lump of wet clay in a rag below: a scribe, a tax collector, a merchant who trusts nobody\'s memory and least of all yours.',
  walks: ['learned', 'townsfolk', 'traveller', 'gentry'],
  channels: { strap: { label: 'Belt & loops', color: '#5a3a24', kind: 'leather' }, main: { label: 'Pouch', color: '#8a5a34', kind: 'leather' }, clay: { label: 'Tablets', color: '#c9a070', kind: 'plastic' }, ink: { ...INK, label: 'Wedges' }, reed: { label: 'Reed', color: '#d9c588', kind: 'straw' }, rag: { label: 'Rag & clay', color: '#a89a80' } },
  build(c) {
    const at = hipHang(c, 'strap', 0, 0.02), th = 20 * DEG, a = hung(c, at, th, -0.05, 0.02), out = a.n.clone().setY(0).normalize(), side = new Vector3().crossVectors(Y, out).normalize(), sk = c.rigid('LeftHipGear'), low = overSkirts(c, a.p.clone().addScaledVector(Y, -0.12), 0.026), lean = low.clone().sub(a.p).normalize(), up = lean.clone().negate(), P = (y: number, x = 0, o = 0) => a.p.clone().addScaledVector(lean, y).addScaledVector(side, x).addScaledVector(out, o);
    // the tablets, one before the other, then the pouch round them
    for (const [i, [x, y, o]] of ([[-0.012, 0.0, 0.0], [0.014, 0.014, 0.014]] as const).entries()) { if (c.torn && i) continue; const p = P(y, x, o); slab(c.m('clay'), { p, n: out }, up, 0.058, 0.076, 0.012, sk, { square: 0.62, rows: 6, cols: 14 }); for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) { if (noise1(r * 5 + k * 3 + i * 7) < -0.4) continue; const q = P(y - 0.028 + r * 0.0095, x + (k - 1.5) * 0.0115, o + 0.0076), dx = (k + r) % 2 ? 0.0036 : 0.0; sweep(c.m('ink'), [q.clone().addScaledVector(side, -dx).addScaledVector(up, 0.003), q.clone().addScaledVector(side, dx).addScaledVector(up, -0.003)], (f) => 0.0016 * (1 - 0.7 * f), sk, { cols: 4, caps: true }); } }
    slab(c.m('main'), { p: P(0.056, 0, 0.008), n: out }, up, 0.09, 0.082, 0.026, sk, { square: 0.7, rows: 7, cols: 16, taper: -0.06 });
    sweep(c.m('strap'), spread(-1, 1, 9).map((x) => P(0.02 + 0.004 * x * x, x * 0.044, 0.022 - 0.014 * x * x)), (): [number, number] => [0.0055, 0.002], sk, { cols: 5, caps: true, up });
    // the reed, through two slits
    if (!c.ragged) { sweep(c.m('reed'), [P(-0.052, 0.036, 0.022), P(0.02, 0.03, 0.026), P(0.095, 0.022, 0.022)], 0.0044, sk, { cols: 7, caps: true }); for (const y of [0.034, 0.066]) sweep(c.m('strap'), [P(y, 0.02, 0.023), P(y, 0.028, 0.0315), P(y, 0.037, 0.022)], (): [number, number] => [0.0045, 0.0016], sk, { cols: 5, up }); }
    const r = P(0.116, -0.022, 0.01); ball(c.m('rag'), facing(r, out, [0.017, 0.018, 0.0145]), sk, { rows: 6, cols: 10 }); sweep(c.m('rag'), [r.clone().addScaledVector(up, 0.012), r.clone().addScaledVector(up, 0.028)], (f) => 0.0062 - 0.002 * f, sk, { cols: 6, caps: true });
    for (const x of [-0.026, 0.026]) sweep(c.m('strap'), [at(th + x * 6, 0.006, 0.006).p, P(-0.016, x, -0.004), P(0.026, x, 0.004)], (): [number, number] => [0.0068, 0.002], sk, { cols: 5, caps: true, up: side });
    hanger(c, 'strap', at, th, 0.02);
  },
});

registerPart({
  id: 'broadgirdle',
  slot: 'belt',
  ...filed('ancient mideast'),
  label: 'Broad girdle with fringed ends',
  about: 'A belt of leather as wide as a hand, edged with bronze and covered with cloth in a pattern of rosettes, wound over the tunic, two long tasselled cords hanging from it at the side with a dagger pushed through behind them: an officer, a huntsman, a prince.',
  walks: ['guard', 'gentry', 'performer', 'rogue', 'traveller'],
  channels: { main: { label: 'Girdle', color: '#7a2f34' }, metal: BRONZE, fringe: FRINGE, cord: { label: 'Cords', color: '#d9b45a', kind: 'braid' }, grip: { label: 'Dagger grip', color: '#e6dcc4', kind: 'plastic' }, sheath: { label: 'Sheath', color: '#4a2f20', kind: 'leather' } },
  build(c) {
    const W = 0.074, at = belt(c, 'main', { y: c.d.hipY + 0.105, width: W, thick: 0.0056 }), hips = c.rigid('Hips');
    for (const e of [-0.44, 0.44]) sweep(c.m('metal'), spread(0, TAU * (47 / 48), 48).map((a) => at(a, 0.0044, W * e).p), 0.0038, (p) => hipSkin(c, p), { closed: true, cols: 6 });
    for (let i = 0; i < 18; i++) { if (c.ragged && c.rand(i) < (c.torn ? 0.5 : 0.2)) continue; const q = at(FRONT + ((i + 0.5) / 18) * TAU, 0.0042), s = hipSkin(c, q.p); ball(c.m('cord'), facing(q.p, q.n, [0.0158, 0.0158, 0.0026]), s, { rows: 3, cols: 8 }); ball(c.m('metal'), facing(q.p.clone().addScaledVector(q.n, 0.0018), q.n, [0.0076, 0.0076, 0.0036]), s, { rows: 3, cols: 8 }); }
    const th = FRONT + 0.62, k = at(th, 0.0062, -W * 0.36), cloth = overCloth(c);
    ball(c.m('cord'), facing(k.p, k.n, [0.0135, 0.0125, 0.0095]), hipSkin(c, k.p), { rows: 5, cols: 9 });
    for (const [x, len] of [[-0.014, 0.23], [0.014, 0.28]]) {
      if (c.torn && x > 0) continue;
      const sd = new Vector3().crossVectors(Y, k.n).normalize(), qs = spread(0, 1, 6).map((f): { p: Vector3; s: Skin } => { if (!f) return { p: k.p.clone(), s: hipSkin(c, k.p) }; const p = k.p.clone().addScaledVector(Y, -len * f).addScaledVector(sd, x * f * 1.6); return cloth ? cloth(Math.atan2(p.z, p.x), p.y, 0.008) : { p: overSkirts(c, p, 0.009), s: hips }; }), e = qs[5];
      sweep(c.m('cord'), qs.map((q) => q.p), 0.0052, (_p, f) => qs[Math.round(f * 5)].s, { cols: 6, caps: true });
      ball(c.m('cord'), xf([e.p.x, e.p.y, e.p.z], [0, 0, 0], 0.0105), e.s, { rows: 5, cols: 8 });
      sweep(c.m('fringe'), [e.p.clone().addScaledVector(Y, -0.004), e.p.clone().addScaledVector(Y, -0.056).addScaledVector(k.n, 0.002)], (f) => 0.0072 + 0.0048 * f, e.s, { cols: 8, caps: true });
    }
    // the dagger, slantwise at the back of the hip
    if (c.torn) return;
    const q = at(FRONT + 1.35, 0.0085), sd = new Vector3().crossVectors(Y, q.n).normalize(), dn = Y.clone().multiplyScalar(-0.86).addScaledVector(sd, 0.5).normalize(), wd = new Vector3().crossVectors(dn, q.n).normalize(), P = (y: number) => { const p = q.p.clone().addScaledVector(dn, y); return y > 0.03 ? overSkirts(c, p, 0.0095) : p; };
    sweep(c.m('sheath'), [P(-0.03), P(0.03), P(0.09), P(0.14)], (f): [number, number] => [0.0145 * (1 - 0.5 * f * f), 0.0068], hips, { cols: 8, caps: true, up: wd });
    sweep(c.m('metal'), [P(0.128), P(0.146), P(0.158)], (f): [number, number] => [0.0098 * (1 - 0.6 * f), 0.0078 * (1 - 0.5 * f)], hips, { cols: 8, caps: true, up: wd });
    sweep(c.m('grip'), [P(-0.03), P(-0.05), P(-0.075), P(-0.094)], (f): [number, number] => [0.0125 - 0.0052 * Math.sin(Math.PI * f), 0.0072], hips, { cols: 8, caps: true, up: wd }); sweep(c.m('metal'), [P(-0.028), P(-0.036)], (): [number, number] => [0.0165, 0.0088], hips, { cols: 8, caps: true, up: wd });
  },
});

registerPart({
  id: 'wickershield',
  slot: 'back',
  ...filed('ancient mideast'),
  label: 'Tall wicker shield',
  about: 'A shield as tall as whoever carries it and a head more, plaited of reeds and bound with leather in bands, its upper end bent over backwards to stop what comes from the top of a wall: one holds it, the other shoots from behind it, and both hope.',
  walks: ['guard', 'traveller'],
  channels: { main: { label: 'Reeds', color: '#d0b27a', kind: 'straw' }, band: { label: 'Leather bands', color: '#7a3a2a', kind: 'leather' }, rim: { label: 'Bound edge', color: '#5a3a24', kind: 'leather' }, metal: BRONZE, strap: { label: 'Strap', color: '#5a3a24', kind: 'leather' } },
  build(c) {
    const chest = c.rigid('Chest'), s = Math.min(1.08, backScale(c)), A = 0.165 * s, H = 0.86 * s, top = c.torn ? 0.8 : 1;
    baldric(c, 'strap', 'metal', 0.017);
    const M = xf([0.004, c.d.chestY - 0.52 * s, -(stand(c) + 0.034)], [0, 180 * DEG, 0]).multiply(xf([0, 0, 0], [0, 0, -3 * DEG])), away = new Vector3(0, 0, 1).transformDirection(M);
    // (its bent end leans over the wearer: back towards the head, but clear of it)
    const wide = (v: number) => A * (1 - 0.32 * Math.pow(smoothstep(0.62, 1, v), 1.3)), prof = (v: number) => 0.05 * Math.pow(smoothstep(0.58, 0.85, v), 1.2) - 0.03 * smoothstep(0.84, 1, v), P = (x: number, v: number, z = 0) => new Vector3(x, v * H, 0.008 + 0.034 * (1 - Math.pow(x / A, 2)) + prof(v) + z).applyMatrix4(M);
    for (const back of [false, true]) sheet(c.m('main'), 20, 16, (u, v, q) => { const w = v * top * (1 - (c.torn ? 0.12 * Math.abs(Math.sin(u * 9)) * v : 0)); q.copy(P((u * 2 - 1) * wide(w), w, (back ? -0.012 : 0) + (back ? 0 : 0.0018 * Math.sin(u * Math.PI * 16)))); }, () => chest, away.clone().multiplyScalar(back ? -1 : 1), true);
    // the reeds, the bands that bind them, the edge
    for (let i = 1; i < 11; i++) { const x = (i / 11) * 2 - 1; sweep(c.m('main'), spread(0.01, 0.985 * top, 12).map((v) => P(x * wide(v), v, 0.002)), 0.0056 * s, chest, { cols: 5, caps: true }); }
    for (const v of [0.08, 0.24, 0.4, 0.56, 0.72, 0.88]) { if (v > top || (c.ragged && (v === 0.4 || v === 0.72))) continue; sweep(c.m('band'), spread(-1, 1, 11).map((x) => P(x * wide(v) * 0.99, v, 0.0062)), (): [number, number] => [0.0145 * s, 0.0026], chest, { cols: 6, caps: true, up: new Vector3(0, 1, 0).transformDirection(M) }); for (const x of [-0.62, 0, 0.62]) ball(c.m('metal'), facing(P(x * wide(v), v, 0.0085), away, [0.0078 * s, 0.0078 * s, 0.0036]), chest, { rows: 3, cols: 8 }); }
    const rim: Vector3[] = []; for (let i = 0; i <= 14; i++) { const v = (i / 14) * top; rim.push(P(wide(v), v, -0.004)); } if (!c.torn) for (let i = 1; i < 7; i++) rim.push(P(lerp(1, -1, i / 7) * wide(1), 1, -0.004)); for (let i = 14; i >= 0; i--) { const v = (i / 14) * top; rim.push(P(-wide(v), v, -0.004)); } for (let i = 1; i < 7; i++) rim.push(P(lerp(-1, 1, i / 7) * wide(0), 0, -0.004));
    sweep(c.m('rim'), rim, 0.0088, chest, { closed: true, cols: 7 });
  },
});

registerPart({
  id: 'bulllyre',
  slot: 'back',
  ...filed('ancient mideast'),
  label: 'Lyre with a bull\'s head',
  about: 'A lyre with a box shaped like a boat, a bull\'s head of gold with a blue beard on its prow, two arms, a crossbar and eleven strings: it lows in the lower notes, everybody agrees, and it is played before the soup and after the funeral.',
  walks: ['performer', 'learned'],
  channels: { main: { label: 'Wood', color: '#6a3f22', kind: 'plastic' }, inlay: { label: 'Inlay', color: '#efe6d0', kind: 'plastic' }, gold: { ...GOLD, label: 'Gold head & bar' }, blue: { ...LAPIS, label: 'Beard & eyes' }, string: { label: 'Strings', color: '#efe8d8' }, strap: { label: 'Strap', color: '#7a3a2a', kind: 'leather' } },
  build(c) {
    const chest = c.rigid('Chest'), s = 1.0 * Math.min(1.1, backScale(c));
    baldric(c, 'strap', 'gold', 0.017);
    const M = slung(c, 0.02, -0.03, 0).multiply(xf([0, 0, -0.004], [0, 180 * DEG, 0])).multiply(xf([0, -0.02, 0], [0, 0, 12 * DEG], s)), P = (x: number, y: number, z = 0) => new Vector3(x, y, z).applyMatrix4(M), out = new Vector3(0, 0, 1).transformDirection(M), rt = new Vector3(1, 0, 0).transformDirection(M), up = new Vector3(0, 1, 0).transformDirection(M);
    // the box, and a border of shell round its face
    const box = (y: number, w: number, h: number) => slab(c.m('main'), { p: P(0, y, 0.004), n: out }, up, w * s, h * s, 0.036 * s, chest, { square: 0.78, rows: 8, cols: 18 });
    box(-0.13, 0.26, 0.13);
    const edge = [[-0.112, -0.178], [0.112, -0.178], [0.112, -0.082], [-0.112, -0.082]]; for (let i = 0; i < 4; i++) { const [x0, y0] = edge[i], [x1, y1] = edge[(i + 1) % 4], n = i % 2 ? 4 : 9; for (let k = 0; k < n; k++) { if (c.ragged && c.rand(i * 20 + k) < 0.25) continue; const f = (k + 0.5) / n; ball(c.m(k % 3 === 1 ? 'blue' : 'inlay'), facing(P(lerp(x0, x1, f), lerp(y0, y1, f), 0.0305), out, [0.0108 * s, 0.0108 * s, 0.003]), chest, { rows: 2, cols: 8 }); } }
    // two arms and the bar
    for (const e of [1, -1]) sweep(c.m('main'), [P(e * 0.105, -0.1, 0.006), P(e * 0.112, 0.04, 0.006), P(e * 0.122, 0.19, 0.006)], (): [number, number] => [0.0125 * s, 0.0085 * s], chest, { cols: 8, caps: true, up: rt });
    for (const e of [1, -1]) for (const y of [-0.01, 0.06, 0.13]) sweep(c.m('inlay'), [P(e * 0.1, y, 0.0155), P(e * 0.128, y, 0.0155)], 0.003 * s, chest, { cols: 4, caps: true });
    sweep(c.m('gold'), [P(-0.148, 0.186, 0.008), P(0, 0.19, 0.008), P(0.148, 0.186, 0.008)], 0.0108 * s, chest, { cols: 9, caps: true });
    for (let i = 0; i < 6; i++) { if (c.torn && i % 3) continue; if (c.ragged && i % 4 === 2) continue; const x = lerp(-0.08, 0.08, i / 5); sweep(c.m('string'), [P(x, 0.19, 0.02), P(x * 0.85, -0.03, 0.026), P(x * 0.62, -0.15, 0.034)], 0.0032 * s, chest, { cols: 5 }); sweep(c.m('inlay'), [P(x - 0.003, 0.18, 0.018), P(x + 0.003, 0.202, 0.018)], 0.0042 * s, chest, { cols: 5, caps: true }); }
    sweep(c.m('gold'), [P(-0.07, -0.13, 0.029), P(0.07, -0.13, 0.029)], 0.0058 * s, chest, { cols: 6, caps: true });
    // the bull: on the prow, looking out to the side
    const H = (x: number, y: number, z = 0) => P(0.142 + x, -0.1 + y, 0.006 + z);
    sweep(c.m('gold'), [H(-0.022, -0.02), H(0.004, 0.006), H(0.024, 0.006), H(0.046, -0.012), H(0.056, -0.022)], (f) => lerp(0.0265, 0.0135, Math.pow(f, 0.8)) * s, chest, { cols: 10, caps: true });
    for (const e of [1, -1]) { sweep(c.m('gold'), [H(0.012, 0.024, e * 0.014), H(0.014, 0.04, e * 0.03), H(0.02, 0.062, e * 0.024)], (f) => 0.0062 * s * (1 - 0.75 * f), chest, { cols: 7, caps: true }); sweep(c.m('gold'), [H(0.006, 0.016, e * 0.02), H(0.0, 0.012, e * 0.042)], (f): [number, number] => [0.0085 * s * (1 - 0.6 * f), 0.0036 * s], chest, { cols: 6, caps: true, up }); ball(c.m('blue'), facing(H(0.03, 0.012, e * 0.0165), out.clone().multiplyScalar(e), [0.0052 * s, 0.0046 * s, 0.0036]), chest, { rows: 4, cols: 7 }); }
    for (const [x, l] of [[0.03, 0.05], [0.042, 0.058], [0.018, 0.04]]) sweep(c.m('blue'), [H(x, -0.018), H(x + 0.002, -0.018 - l * 0.5), H(x - 0.002, -0.018 - l)], (f) => 0.0085 * s * (1 - 0.45 * f), chest, { cols: 7, caps: true });
  },
});

/** The first cities. (Nobody lived there before this file.) */
export const FIRSTCITIES_PRESETS: Record<string, FlexoidConfig> = {
  // king of the four corners of the world, and of the canal, when it is dredged
  Cornerking: {
    features: 'hawk',
    age: 'adult',
    build: 'heavy',
    body: { height: 1.8, shoulders: 1.06 },
    colors: { skin: '#b07a4c', hair: '#17110e', eyes: '#2e2018' },
    face: { brows: 'thick', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'long', beard: 'curledbeard', hat: 'flutedcrown', top: 'fringedshawl', bottom: 'briefs', boots: 'heelsandals', arms: 'rosettebands' },
  },
  // holds the shield for somebody who shoots better than they thank
  Wallbreaker: {
    features: 'square',
    age: 'adult',
    build: 'athletic',
    body: { height: 1.79 },
    colors: { skin: '#a56f43', hair: '#1a1310', eyes: '#2a1c12' },
    face: { brows: 'angry', mouth: 'frown', stubble: 'heavy' },
    parts: { hat: 'conehelm', top: 'scalecoat', bottom: 'briefs', boots: 'lacedboots', back: 'wickershield' },
  },
  // shaves twice a day, for the moon likes a clean face; wears what was worn before there was cloth
  Moonpriest: {
    features: 'long',
    age: 'elder',
    build: 'slight',
    body: { height: 1.73 },
    colors: { skin: '#b5825a', hair: '#cfc8ba', eyes: '#3a2a1c' },
    face: { brows: 'thin', mouth: 'neutral', lines: 'heavy' },
    parts: { bottom: 'fleeceskirt', boots: 'heelsandals', neck: 'sealstring' },
  },
  // plays before the soup and after the funeral, and once by mistake the other way about
  Bullharper: {
    features: 'heart',
    frame: 'feminine',
    age: 'adult',
    build: 'average',
    body: { height: 1.65 },
    colors: { skin: '#b5794d', hair: '#1a120e', eyes: '#2e2018', mouth: '#a04a40' },
    face: { brows: 'thin', mouth: 'smile', lashes: 'full' },
    parts: { hair: 'bun', hat: 'leafdiadem', top: 'flouncedgown', bottom: 'briefs', boots: 'heelsandals', back: 'bulllyre' },
  },
};
