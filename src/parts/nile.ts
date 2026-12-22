import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import type { Skin } from '../core/bones';
import { DEG, lerp, noise1, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { Ctx, registerPart } from './types';
import { BACK, FRONT, HIP_LENGTH, INK, LAYER, near, OWN_THIGH, piping, pleatLines, skinAt, skirt, skirtLines, SkirtOpts, spread, strokes, torsoEase, torsoStrokes, underBriefs, underBriefsCovers, overCloth } from './util';
import { armCover, bodice, bustLines, Fit, fitted, fittedSleeves, Line, oneStrap, rims, strapLine, torsoCover } from './tops';
import { BootSpec, footEdge, seam, shoe, sole as bootSole, strap } from './boots';
import { bandFrame, gapOf, hoop, lineOf } from './hats';
import { hairOffsetAt, onHead } from './hair';
import { belt, hipSkin, on, slab } from './gear';
import { faceGap, hanger, hipHang, hung, onSkirt, overSkirts } from './historic';
import { backScale, baldric, stand } from './back';
import { hangs, loop, drawLoop } from './lie';
import { faceInfo } from '../body/body';
import { filed } from './worlds';

/**
 * Along the Nile: linen, because the river gives flax and nobody needs wool, bleached white and set in pleats with a
 * grooved board; colour is in the beads, the gold and the paint. A field hand has a cloth round the hips, a clerk a clean
 * one, a lady two layers of something one can read through. (The kilt, the sheath, the striped headcloth, the broad
 * collar and the braided wig are in `ancient.ts` and `hair.ts`.)
 */

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const LINEN = { label: 'Linen', color: '#f1ecdd' } as const, GOLD = { label: 'Gold', color: '#d9ad45', kind: 'metal' } as const, BLUE = { label: 'Blue glaze', color: '#2f7a9a', kind: 'plastic' } as const, RED = { label: 'Red glaze', color: '#b5472e', kind: 'plastic' } as const;
const _p = new Vector3(), _n = new Vector3();

// ---- on the body -----------------------------------------------------------------------------------

registerPart({
  id: 'pleatedgown',
  slot: 'top',
  ...filed('ancient nile'),
  label: 'Pleated linen gown',
  about: 'A great width of the finest linen set in narrow pleats, put on over the head, gathered up at the sides so that it falls in fluted wings over the arms to the elbow, and held under the breast by a long red sash whose ends hang to the knee: court dress for lords and ladies alike, and for whoever reads them their letters.',
  walks: ['gentry', 'learned', 'townsfolk', 'performer', 'traveller'],
  tags: ['outer', 'skirted', 'halfsleeves'],
  channels: { main: LINEN, sash: { label: 'Sash', color: '#b0402f' }, trim: { label: 'Fringed ends', color: '#d9ad45', kind: 'braid' }, ink: { ...INK, label: 'Pleats' } },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.004, waist = t.m('waist', 0.02), ease = torsoEase(c), fit: Fit = (th, tt) => O + 0.6 * ease(th, tt), neck: Line = (th) => t.m('neckBase', -0.012 - 0.085 * Math.pow(near(th, FRONT, 0.42), 1.2));
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt));
    bustLines(c, 'ink', fit, { under: false });
    // pleats run from the shoulders down to the sash, closing in on it
    for (const mid of [FRONT, BACK]) torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [0.16, 0.36, 0.56, 0.76, 0.96].flatMap((a) => [1, -1].map((s): [number, number, number, number] => [waist + 0.04 / L, t.m('collar', -0.03 - 0.05 * a), s * a * 0.7, s * a])), { taper: false, width: 0.0013 }, mid);
    // the wings: a sleeve that widens to the elbow, longest at the back
    const end = arm.m('elbow', -0.05), sl = fitted(c, O - 0.001, { tight: 0.006, slack: 0.02, folds: 0.004 }), wide: Fit = (th, tt) => sl(th, tt) + (0.024 + 0.034 * near(th, BACK, 1.7)) * smoothstep(arm.m('shoulder', 0.03), end, tt) + 0.0036 * Math.sin(th * 14) * smoothstep(arm.m('shoulder', 0.06), end, tt);
    fittedSleeves(c, 'main', end, wide, { ink: 'ink', neck, lip: 0.007 });
    c.sides((side) => { const tube = c.tube('arm', side); strokes(c, 'ink', tube, (th, tt) => wide(th, tt) + 0.0006, spread(0, TAU * (11 / 12), 12).map((a): [number, number, number, number] => [arm.m('shoulder', 0.075), end - 0.01 / AL, a, a]), { taper: false, width: 0.0014 }); });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.36 : 0.1, offset: O, flare: 0.24, pleats: 26, pleatDepth: 0.011, sharp: true, cols: 104, clear: 0.024, seat: 0.08, rows: 24, bloom: 0.008, ...OWN_THIGH };
    skirt(c, 'main', shape);
    skirtLines(c, 'ink', shape, pleatLines(shape, 2).filter((a) => !near(a, FRONT, 0.12)), [0.04, 0.95], 0.0036);
    // the sash, high, and its ends
    const lo = waist - 0.02 / L, hi = waist + 0.034 / L, over = (k: number) => O + 0.002 + 0.0075 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k)));
    c.loft('sash', t, { from: lo, to: hi, steps: 6, cols: 48, offset: (k, th) => over(k) + 0.0012 * Math.sin(th * 3 + k * 9) });
    for (const [f0, f1, a0, a1] of [[0.32, 0.46, 0.3, 3.0], [0.68, 0.54, 1.1, 3.9], [0.4, 0.56, 3.6, 6.1]]) strokes(c, 'ink', t, (_a, tt) => over((tt - lo) / (hi - lo)) + 0.0014, [[lerp(lo, hi, f0), lerp(lo, hi, f1), a0, a1]], { width: 0.0018, n: 14 });
    for (const [a, len] of [[FRONT - 0.09, 0.62], [FRONT + 0.08, 0.54]] as const) { if (c.torn && a > FRONT) continue; const s: SkirtOpts = { ...shape, theta: [a - 0.075, a + 0.075], extra: 0.006, lip: 0, cols: 4 }; skirt(c, 'sash', { ...s, range: [0, len] }); skirt(c, 'trim', { ...s, range: [len - 0.045, len], extra: 0.0072 }); }
    const k = on(t, waist, FRONT, O + 0.012);
    ball(c.m('sash'), facing(k.p, k.n, [0.023, 0.02, 0.012]), skinAt(t, waist), { rows: 5, cols: 10 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', 0.02), c.t.torso.m('collar', -0.09)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('bicep', 0.0))],
});

registerPart({
  id: 'linenshirt',
  slot: 'top',
  ...filed('ancient nile'),
  label: 'Linen bag tunic',
  about: 'A length of linen folded in two, sewn up the sides and slit for the head, with a drawstring at the throat, a row of coloured stitching round the neck and a fringe left on at one side: under nothing or under everything, for the brickyard, the boat, the brewery, the tax office.',
  walks: ['labourer', 'townsfolk', 'traveller', 'rogue', 'learned', 'performer', 'guard'],
  tags: ['skirted', 'halfsleeves', 'ease'],
  channels: { main: LINEN, trim: { label: 'Stitching', color: '#b0402f', kind: 'braid' }, cord: { label: 'Belt cord', color: '#8a6a3e' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.top + 0.002, waist = t.m('waist', -0.015), ease = torsoEase(c), fit: Fit = (th, tt) => O + ease(th, tt) + 0.006 * smoothstep(t.m('waist', 0.0), t.m('waist', 0.05), tt) * smoothstep(t.m('waist', 0.13), t.m('waist', 0.05), tt), neck: Line = (th) => t.m('neckBase', -0.008 - 0.09 * Math.pow(near(th, FRONT, 0.14), 0.7));
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt), undefined, 32);
    bustLines(c, 'ink', fit, { under: false });
    piping(c, 'trim', t, (f) => [neck(f * TAU + 0.01) - 0.002 / L, f * TAU + 0.01], (th, tt) => fit(th, tt) + 0.0004, 0.0036, 72, 5);
    if (!c.ragged) c.loft('trim', t, { from: (th) => t.m('neckBase', -0.04 - 0.0 * th), to: () => t.m('neckBase', -0.031), theta: [FRONT + 0.2, FRONT + TAU - 0.2], steps: 2, cols: 48, tear: false, offset: (_k, th, tt) => fit(th, tt) + 0.0012 });
    // the drawstring, tied at the throat
    const q = on(t, t.m('neckBase', -0.012), FRONT, O + 0.005), sk = skinAt(t, t.m('neckBase', -0.012));
    for (const s of [1, -1]) sweep(c.m('trim'), [q.p, on(t, t.m('neckBase', -0.04), FRONT + s * 0.07, O + 0.0045).p, on(t, t.m('neckBase', c.torn ? -0.05 : -0.085), FRONT + s * 0.06, O + 0.006).p], 0.0026, sk, { cols: 5, caps: true });
    const end = arm.m('bicep', 0.01), sl = fitted(c, O - 0.001, { tight: 0.007, slack: 0.014, folds: 0.004 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.6 : 0.47, offset: O, flare: 0.13, pleats: 7, pleatDepth: 0.012, cols: 64, clear: 0.022, seat: 0.07, rows: 14, bloom: 0.006, ...OWN_THIGH };
    skirt(c, 'main', shape);
    skirtLines(c, 'ink', shape, pleatLines(shape).filter((a) => !near(a, FRONT, 0.14)), [0.05, 0.86], 0.0052);
    if (!c.ragged) skirt(c, 'trim', { ...shape, range: [0.935, 0.955], extra: 0.0012, lip: 0 });
    // the fringe down one side
    if (!c.torn) skirt(c, 'main', { ...shape, theta: [-0.06, 0.1], range: [0.02, 1], extra: 0.006, lip: 0.004, cols: 3 });
    for (const h of [0.006, -0.006]) piping(c, 'cord', t, (f) => [waist + (h + 0.0016 * Math.sin(f * TAU * 18)) / L, f * TAU], (th, tt) => fit(th, tt) + 0.0036, 0.0048, 60, 5);
    const k = on(t, waist, FRONT + 0.45, O + 0.011), hips = c.rigid('Hips');
    ball(c.m('cord'), facing(k.p, k.n, [0.0125, 0.0125, 0.009]), hips, { rows: 4, cols: 8 });
    for (const [da, len] of [[0.05, 0.12], [-0.04, 0.16]]) sweep(c.m('cord'), [k.p, onSkirt(c, shape, FRONT + 0.45 + da, k.p.y - len * 0.5, 0.008).p, onSkirt(c, shape, FRONT + 0.45 + da * 1.5, k.p.y - len, 0.007).p], (f) => 0.0036 + 0.003 * smoothstep(0.8, 1, f), hips, { cols: 5, caps: true });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.015), c.t.torso.m('collar', -0.09)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('bicep', 0.0))],
});

registerPart({
  id: 'leopardskin',
  slot: 'top',
  ...filed('ancient nile'),
  label: 'Leopard skin of a priest',
  about: 'The whole skin of a leopard, worn over one shoulder with the head on the breast and the paws hanging, claws gilded, the tail down behind, over a bare chest: whoever opens the mouths of the dead, and whoever has to be impressed by it.',
  walks: ['learned', 'gentry', 'performer'],
  tags: ['skirted', 'sleeveless'],
  channels: { main: { label: 'Skin', color: '#d9a552', kind: 'fur' }, spot: { label: 'Spots', color: '#3a2416', kind: 'fur' }, pale: { label: 'Muzzle & edge', color: '#efdcb0', kind: 'fur' }, gold: { ...GOLD, label: 'Gilt claws & eyes' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top + 0.003, waist = t.m('waist', -0.01), st = strapLine(c, 0.13, 0.03, 0.02, 1, 0.055), low = t.m('chest', 0.0), high = t.m('collar', 0.0), mid = (high + low) / 2, amp = (high - low) / 2, edge: Line = (th) => mid + amp * Math.cos(th), top = oneStrap(st, edge), W: Fit = (th, tt) => O + 0.002 * Math.sin(th * 3 + tt * 30);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, top, (_k, th, tt) => W(th, tt), undefined, 26, 72);
    bustLines(c, 'ink', W, { under: false });
    piping(c, 'pale', t, (f) => [Math.min(top(f * TAU), edge(f * TAU) + 1), f * TAU], (th, tt) => W(th, tt) + 0.0006, 0.0052, 60, 5);
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.06 : 0.2), offset: O, flare: 0.12, cols: 60, ...HIP_LENGTH, bloom: 0.006, rows: 12, hemFn: (th) => 0.05 * Math.sin(th * 2 + 0.6) + 0.018 * noise1(th * 5), sewn: (at) => {
      for (let i = 0; i < 26; i++) { const v = 0.12 + 0.72 * ((i * 0.618) % 1), q = at(FRONT + (i / 26) * TAU + 0.2 * noise1(i * 3.1), v, 0.0012); rosette(q.p, q.n, q.s, i); }
    } };
    // a rosette: a broken ring of dark blots
    function rosette(p: Vector3, n: Vector3, s: Skin, i: number) { const m = facing(p, n), r = 0.0125 + 0.003 * noise1(i * 5.3), k = 3 + (i % 2); for (let j = 0; j < k; j++) { const a = (j / k) * TAU + i; ball(c.m('spot'), facing(new Vector3(Math.cos(a) * r * 0.75, Math.sin(a) * r, 0).applyMatrix4(m), n, [0.0068, 0.0078, 0.0013]), s, { rows: 2, cols: 7 }); } }
    skirt(c, 'main', shape);
    for (let i = 0; i < 26; i++) { const th = FRONT + (i / 26) * TAU + 0.3 * noise1(i * 2.7), y = lerp(waist + 0.03 / L, top(th) - 0.03 / L, (i * 0.618) % 1); if (y < waist + 0.02 / L || (Math.abs(th - FRONT) < 0.36 && y > t.m('waist', 0.06))) continue; const q = on(t, y, th, W(th, y) + 0.001); rosette(q.p, q.n, skinAt(t, y), i + 7); }
    // the head on the breast, chin down
    const hy = t.m('chest', -0.035), h = on(t, hy, FRONT - 0.06, O + 0.012), s = skinAt(t, hy), m = facing(h.p, h.n), V = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m), nf = (x: number, y: number, z: number) => new Vector3(x, y, z).transformDirection(m);
    ball(c.m('main'), facing(V(0, 0.012, 0), h.n, [0.046, 0.043, 0.024]), s, { rows: 8, cols: 14 });
    ball(c.m('main'), facing(V(0, -0.022, 0.008), h.n, [0.029, 0.036, 0.024]), s, { rows: 7, cols: 12 });
    ball(c.m('pale'), facing(V(0, -0.042, 0.019), h.n, [0.0215, 0.0185, 0.0155]), s, { rows: 6, cols: 12 });
    ball(c.m('spot'), facing(V(0, -0.0365, 0.034), h.n, [0.0095, 0.0068, 0.005]), s, { rows: 4, cols: 8 });
    for (const e of [1, -1]) { ball(c.m('main'), facing(V(e * 0.038, 0.044, 0.006), nf(e * 0.2, 0.2, 1), [0.0155, 0.0165, 0.007]), s, { rows: 5, cols: 9 }); ball(c.m('spot'), facing(V(e * 0.038, 0.042, 0.0115), nf(e * 0.2, 0.2, 1), [0.0082, 0.0092, 0.004]), s, { rows: 3, cols: 7 }); ball(c.m('gold'), facing(V(e * 0.0195, 0.002, 0.0235), nf(e * 0.35, 0, 1), [0.0088, 0.0066, 0.005]), s, { rows: 4, cols: 8 }); ball(c.m('spot'), facing(V(e * 0.0195, 0.002, 0.0275), nf(e * 0.35, 0, 1), [0.0034, 0.0058, 0.003]), s, { rows: 3, cols: 6 }); sweep(c.m('spot'), [V(e * 0.011, -0.004, 0.027), V(e * 0.014, -0.022, 0.028), V(e * 0.018, -0.036, 0.025)], 0.0024, s, { cols: 4, caps: true }); ball(c.m('spot'), facing(V(e * 0.013, 0.03, 0.022), h.n, [0.0065, 0.005, 0.0022]), s, { rows: 2, cols: 6 }); }
    // paws: two down the front; the tail behind. They lie on the skin and go with it
    const cloth = overCloth(c)!;
    if (!c.torn) for (const [a, y0, len] of [[FRONT + 0.72, t.m('waist', 0.05), 0.24], [FRONT - 0.95, t.m('waist', 0.02), 0.27]] as const) {
      const p0 = on(t, y0, a, O + 0.004).p, qs = spread(0, 1, 6).map((f): { p: Vector3; s: Skin } => (f < 0.3 ? { p: on(t, t.tOf(p0.y - len * f), a, O + 0.004 + 0.02 * f).p, s: skinAt(t, t.tOf(p0.y - len * f)) } : cloth(a, p0.y - len * f, 0.0125))), pts = qs.map((q) => q.p);
      sweep(c.m('main'), pts, (f): [number, number] => [0.021 - 0.004 * Math.sin(Math.PI * f) + 0.004 * smoothstep(0.8, 1, f), 0.0095], (_p, f) => qs[Math.round(f * 5)].s, { cols: 9, caps: true, up: new Vector3(-Math.sin(a), 0, Math.cos(a)) });
      const e = pts[5], out = new Vector3(Math.cos(a), 0, Math.sin(a)), u = new Vector3(-Math.sin(a), 0, Math.cos(a)); for (const x of [-0.013, 0, 0.013]) sweep(c.m('gold'), [e.clone().addScaledVector(u, x), e.clone().addScaledVector(u, x * 1.1).add(new Vector3(0, -0.017, 0)).addScaledVector(out, 0.003)], (f) => 0.0044 * (1 - 0.8 * f), qs[5].s, { cols: 5, caps: true });
    }
    const tail = spread(0, 1, 7).map((f) => cloth(BACK + 0.08 * Math.sin(f * 3), t.sOf(waist) - 0.06 - (c.torn ? 0.2 : 0.46) * f, 0.011 + 0.008 * f));
    sweep(c.m('main'), tail.map((q) => q.p), (f) => 0.0105 - 0.001 * f, (_p, f) => tail[Math.round(f * 6)].s, { cols: 8, caps: true });
    for (const i of [2, 3, 4]) { const a = tail[i].p; ball(c.m('spot'), xf([a.x, a.y, a.z], [0, 0, 0], [0.0122, 0.0085, 0.0122]), tail[i].s, { rows: 4, cols: 8 }); }
    const tip = tail[6].p;
    ball(c.m('spot'), xf([tip.x, tip.y, tip.z], [0, 0, 0], [0.0122, 0.021, 0.0122]), tail[6].s, { rows: 5, cols: 8 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.01), c.t.torso.m('chest', -0.02)), ...underBriefsCovers(c)],
});

registerPart({
  id: 'bandcuirass',
  slot: 'top',
  ...filed('ancient nile'),
  label: 'Banded cuirass',
  about: 'A corselet of linen glued in many layers and wound with stiff bands of red, blue and green, from under the arms to the hips, two straps over the shoulders and a gilt falcon spreading its wings across the breast: a charioteer, an archer of the guard, anybody paid in bread and beer to stand in front of a door.',
  walks: ['guard', 'rogue', 'gentry', 'traveller'],
  tags: ['outer', 'skirted', 'sleeveless', 'armor'],
  channels: { main: { ...LINEN, label: 'Glued linen' }, band: { label: 'Red bands', color: '#a83a2a', kind: 'leather' }, second: { label: 'Blue bands', color: '#2f5f8a', kind: 'leather' }, third: { label: 'Green bands', color: '#3f7a55', kind: 'leather' }, gold: GOLD, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.outer, waist = t.m('waist', -0.02), line = strapLine(c, 0.13, 0.055, 0.035, 1, 0.044), fit: Fit = () => O, CH = ['band', 'main', 'second', 'main', 'third', 'main'];
    underBriefs(c, 'main');
    bodice(c, 'main', waist, line, O);
    rims(c, 'band', line.cut!, fit, 0.0038);
    piping(c, 'band', t, (f) => [line.cut!.neck(f * TAU), f * TAU], O, 0.0038, 48, 5);
    // the bands, each lapping over the one under it
    const lo = waist, hi = t.m('chest', 0.005), n = 9;
    for (let i = 0; i < n; i++) { if (c.torn && i % 4 === 2) continue; const a = lerp(lo, hi, i / n), b = lerp(lo, hi, (i + 1) / n), ch = CH[i % 6]; c.loft(ch, t, { from: a, to: b, steps: 3, cols: 48, tear: false, offset: (k) => O + 0.0016 + 0.0036 * k, lipEnd: 0.003 }); }
    // the falcon: wings of three rows of feathers curving up from the middle to the straps
    if (!c.ragged || !c.torn) for (const s of [1, -1]) for (let r = 0; r < 3; r++) { const N = 8, R = 0.026; for (let i = 0; i < N - r; i++) { const f = (i + 0.7) / N, x = FRONT + s * lerp(0.05, 0.8, f), y = t.m('chest', 0.03 + 0.024 * Math.sin(f * 2.3) - R * r * 0.8), q = on(t, y, x, O + 0.0062 + 0.0007 * (2 - r)), sk = skinAt(t, y), dir = Y.clone().multiplyScalar(-1).addScaledVector(X, -s * (0.1 + 0.55 * f)).normalize(), u = new Vector3().crossVectors(dir, q.n).normalize(); sweep(c.m(r === 1 ? 'second' : 'gold'), [q.p.clone().addScaledVector(dir, -0.011), q.p.clone().addScaledVector(dir, 0.006), q.p.clone().addScaledVector(dir, 0.0175)], (k): [number, number] => [0.0092 * Math.pow(Math.sin(Math.PI * lerp(0.3, 0.92, k)), 0.6), 0.0017], sk, { cols: 6, caps: true, up: u }); } }
    { const y = t.m('chest', 0.02), q = on(t, y, FRONT, O + 0.0095), sk = skinAt(t, y); ball(c.m('gold'), facing(q.p, q.n, [0.0135, 0.026, 0.0068]), sk, { rows: 6, cols: 10 }); ball(c.m('gold'), facing(q.p.clone().addScaledVector(Y, 0.031), q.n, [0.0105, 0.0105, 0.008]), sk, { rows: 5, cols: 9 }); ball(c.m('band'), facing(q.p.clone().addScaledVector(Y, 0.052), q.n, [0.0125, 0.0125, 0.004]), sk, { rows: 4, cols: 11 }); }
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.03 : 0.1), offset: O, flare: 0.08, cols: 52, ...HIP_LENGTH, bloom: 0.004, rows: 8 };
    skirt(c, 'main', shape);
    for (const [i, v] of [0.1, 0.42, 0.74].entries()) skirt(c, CH[(i * 2) % 6], { ...shape, range: [v, v + 0.2], extra: 0.0034, lip: 0.002 });
    c.loft('gold', t, { from: waist - 0.011 / L, to: waist + 0.011 / L, steps: 3, cols: 48, offset: (k) => O + 0.0052 + 0.003 * Math.sin(Math.PI * k) });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.02), c.t.torso.m('chest', 0.03)), ...underBriefsCovers(c)],
});

registerPart({
  id: 'netdress',
  slot: 'top',
  ...filed('ancient nile'),
  label: 'Sheath with a net of beads',
  about: 'A plain close sheath of linen from under the breast to the ankle on two narrow straps, and over all of it a net of blue and red glazed beads in lozenges, with a heavy fringe that clicks: a singer in the temple, a rower on the king\'s pleasure boat, a lady who means to be heard coming.',
  walks: ['performer', 'gentry', 'townsfolk'],
  frame: 'feminine',
  tags: ['skirted', 'lowneck', 'fitted'],
  channels: { main: LINEN, bead: { ...BLUE, label: 'Blue beads' }, second: { ...RED, label: 'Red beads' }, gold: { ...GOLD, label: 'Gilt drops' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top, waist = t.m('waist', -0.02), line = strapLine(c, 0.13, 0.095, 0.075, 1, 0.026), fit: Fit = () => O;
    underBriefs(c, 'main');
    bodice(c, 'main', waist, line, O);
    bustLines(c, 'ink', fit, {});
    c.loft('second', t, { from: (th) => line(th) - 0.013 / L, to: (th) => line(th) + 0.001 / L, steps: 3, cols: 48, tear: false, offset: (k) => O + 0.0012 + 0.0022 * Math.sin(Math.PI * k) });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.34 : 0.13, offset: O, flare: 0.05, cols: 64, clear: 0.014, seat: 0.07, rows: 24, ...OWN_THIGH }, N = 10, rows = 6, gone = (i: number) => c.ragged && c.rand(i) < (c.torn ? 0.45 : 0.2);
    // the net on the skirt: beads on a thread along every side of every lozenge
    skirt(c, 'main', { ...shape, sewn: (at) => {
      for (let r = 0; r < rows; r++) for (let i = 0; i < N; i++) for (const s of [1, -1]) {
        if (gone(r * 40 + i * 2 + (s > 0 ? 1 : 0))) continue;
        const a0 = FRONT + ((i + (r % 2) / 2) / N) * TAU, a1 = a0 + (s * TAU) / N / 2, v0 = 0.02 + (0.9 * r) / rows, v1 = 0.02 + (0.9 * (r + 1)) / rows, qs = spread(0, 1, 6).map((f) => at(lerp(a0, a1, f), lerp(v0, v1, f), s > 0 ? 0.0056 : 0.0044));
        sweep(c.m('bead'), qs.map((q) => q.p), (): [number, number] => [0.0056, 0.0026], (_p, f) => qs[Math.round(f * 5)].s, { cols: 6, caps: true, up: new Vector3().crossVectors(qs[2].n, qs[5].p.clone().sub(qs[0].p)).normalize() });
        if (s > 0) ball(c.m(r % 2 ? 'gold' : 'second'), facing(qs[0].p.clone().addScaledVector(qs[0].n, 0.0012), qs[0].n, [0.0115, 0.0115, 0.0046]), qs[0].s, { rows: 4, cols: 8 });
      }
      for (let i = 0; i < 24; i++) { if (gone(700 + i)) continue; const q = at(FRONT + (i / 24) * TAU, 0.94, 0.0042); sweep(c.m(i % 2 ? 'gold' : 'bead'), [q.p, q.p.clone().addScaledVector(Y, -0.046).addScaledVector(q.n, 0.002)], (f) => 0.0052 + 0.0022 * f, q.s, { cols: 6, caps: true }); }
    } });
    skirt(c, 'second', { ...shape, range: [0.915, 0.94], extra: 0.0034, lip: 0 });
    // and on the body
    const M = 10, R = 2, y = (r: number) => lerp(waist, t.m('chest', -0.02), r / R);
    for (let r = 0; r < R; r++) for (const s of [1, -1]) for (let i = 0; i < M; i++) { if (gone(400 + r * 30 + i * 2 + (s > 0 ? 1 : 0))) continue; const a0 = FRONT + ((i + (r % 2) / 2) / M) * TAU; piping(c, 'bead', t, (f) => [lerp(y(r), y(r + 1), f), a0 + s * (f * TAU) / M / 2], O + 0.0018, 0.0052, 5, 5); }
    for (let r = 0; r <= R; r++) for (let i = 0; i < M; i++) { if (gone(500 + r * 30 + i)) continue; const a = FRONT + ((i + (r % 2) / 2) / M) * TAU, q = on(t, y(r), a, O + 0.0062); ball(c.m(r % 2 ? 'gold' : 'second'), facing(q.p, q.n, [0.0115, 0.0115, 0.0046]), skinAt(t, y(r)), { rows: 4, cols: 8 }); }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.02), c.t.torso.m('chest', 0.0)), ...underBriefsCovers(c)],
});

// ---- legs and feet --------------------------------------------------------------------------------

registerPart({
  id: 'fieldcloth',
  slot: 'bottom',
  ...filed('ancient nile'),
  label: 'Field hand\'s kilt',
  about: 'A short piece of unbleached linen wound once round the hips, its two corners pulled through and knotted in front with a tongue of cloth hanging down between: for treading mud, hauling stone, poling a boat, and quick to wring out.',
  walks: ['labourer', 'rogue', 'guard', 'traveller', 'townsfolk', 'performer'],
  channels: { main: { label: 'Unbleached linen', color: '#d9ccaa' }, trim: { label: 'Selvedge', color: '#a8925f' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, B = LAYER.bottom + 0.002, top = t.m('belt', 0.02), slip = c.has('top', 'skirted'), hemFn = (th: number) => 0.075 * Math.pow(near(th, FRONT, 0.9), 1.2) - 0.018 * near(th, BACK, 1.2);
    underBriefs(c, 'main');
    const shape: SkirtOpts = { top: t.sOf(top), hem: c.d.hipY - (c.torn ? 0.16 : 0.25), offset: B, flare: slip ? 0.04 : 0.12, pleats: 5, pleatDepth: slip ? 0.003 : 0.008, cols: 60, clear: 0.02, seat: 0.05, rows: 10, bloom: 0.004, ...OWN_THIGH, hemFn };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.93, 0.985], extra: 0.0012, lip: 0 });
    const lo = top - 0.022 / L, hi = top + 0.012 / L, over = (k: number) => B + 0.002 + (slip ? 0.003 : 0.009) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k)));
    c.loft('main', t, { from: lo, to: hi, steps: 5, cols: 44, offset: (k, th) => over(k) + 0.0012 * Math.sin(th * 4 + k * 5) });
    if (slip) return;
    strokes(c, 'ink', t, (_a, tt) => over((tt - lo) / (hi - lo)) + 0.0014, [[lerp(lo, hi, 0.4), lerp(lo, hi, 0.6), FRONT + 0.4, FRONT + 3.2], [lerp(lo, hi, 0.66), lerp(lo, hi, 0.42), FRONT + 2.8, FRONT + 5.9]], { width: 0.0018, n: 16 });
    // folds that run to the knot, the tongue, the knot
    strokes(c, 'ink', t, () => B + 0.004, [[top - 0.03 / L, top - 0.075 / L, FRONT + 0.2, FRONT + 0.75], [top - 0.03 / L, top - 0.075 / L, FRONT - 0.2, FRONT - 0.75]], { width: 0.0022 });
    if (!c.torn) { const tongue: SkirtOpts = { ...shape, pleats: 0, theta: [FRONT - 0.17, FRONT + 0.17], hemFn: () => 0.02, extra: 0.006, lip: 0.003, cols: 6 }; skirt(c, 'main', tongue); skirt(c, 'trim', { ...tongue, range: [0.92, 0.985], extra: 0.0074, lip: 0 }); }
    const k = on(t, top - 0.006 / L, FRONT, B + 0.014), hips = c.rigid('Hips');
    ball(c.m('main'), facing(k.p, k.n, [0.024, 0.02, 0.014]), hips, { rows: 6, cols: 11 });
    for (const s of [1, -1]) sweep(c.m('main'), [k.p, k.p.clone().add(new Vector3(s * 0.034, 0.008, -0.002)), k.p.clone().add(new Vector3(s * 0.058, -0.012, -0.008))], (f): [number, number] => [0.0125 * (1 - 0.35 * f), 0.0045], hips, { cols: 6, caps: true, up: Y });
  },
  covers: underBriefsCovers,
});

registerPart({
  id: 'starchedkilt',
  slot: 'bottom',
  ...filed('ancient nile'),
  label: 'Long kilt with a starched front',
  about: 'A kilt of sheer pleated linen to the calf over a short one, with a stiff three-cornered panel starched to stand out in front like the side of a pyramid and a coloured sash under the belly: an overseer, a judge, a man who has not lifted anything since the last flood.',
  walks: ['gentry', 'learned', 'performer', 'townsfolk', 'guard'],
  channels: { main: { ...LINEN, label: 'Pleated linen' }, panel: { label: 'Starched panel', color: '#fbf8ee' }, sash: { label: 'Sash', color: '#2f7a9a' }, trim: { label: 'Gilt edge', color: '#d9ad45', kind: 'braid' }, ink: { ...INK, label: 'Pleats' } },
  build(c) {
    const t = c.t.torso, L = t.length, B = LAYER.bottom + 0.002, top = t.m('belt', 0.035), slip = c.has('top', 'skirted');
    underBriefs(c, 'main');
    const shape: SkirtOpts = { top: t.sOf(top), hem: c.torn ? 0.5 : 0.3, offset: B, flare: slip ? 0.05 : 0.16, pleats: 24, pleatDepth: slip ? 0.002 : 0.008, sharp: !slip, cols: 96, clear: 0.022, seat: 0.07, rows: 18, bloom: 0.004, ...OWN_THIGH };
    skirt(c, 'main', shape);
    if (!slip) skirtLines(c, 'ink', shape, pleatLines(shape, 1).filter((a) => !near(a, FRONT, 0.42)), [0.04, 0.96], 0.0036);
    skirt(c, 'trim', { ...shape, range: [0.965, 0.995], extra: 0.0014, lip: 0 });
    c.loft('sash', t, { from: (th) => top - (0.034 + 0.016 * near(th, FRONT, 1.1)) / L, to: (th) => top + (0.01 + 0.012 * near(th, BACK, 1.2)) / L, steps: 5, cols: 48, offset: (k) => B + 0.002 + 0.0055 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    if (slip || c.has('belt', 'apron')) return;
    // the panel: a point at the belt, widest below, held well out by its starch
    const end = 0.62, w = (f: number) => 0.05 + 0.36 * f;
    skirt(c, 'main', { ...shape, pleats: 0, on: c.hung[c.hung.length - 1]?.lines, unseen: true, sewn: (place) => {
      const at = (u: number, f: number, e = 0) => place(FRONT + u * w(f), end * f, 0.015 + 0.012 * f + e);
      for (const o of [1, -1]) sheet(c.m('panel'), 12, 14, (u, v, q) => q.copy(at(u * 2 - 1, v, o > 0 ? 0 : -0.004).p), (_p, u, v) => at(u * 2 - 1, v).s, o > 0 ? Z : new Vector3(0, 0, -1));
      const edge = (qs: ReturnType<typeof at>[], up: Vector3) => sweep(c.m('trim'), qs.map((q) => q.p), (): [number, number] => [0.0075, 0.0034], (_p, f) => qs[Math.round(f * (qs.length - 1))].s, { cols: 6, caps: true, up });
      for (const e of [1, -1]) edge(spread(0.02, 1, 13).map((f) => at(e, f, 0.001)), X);
      edge(spread(-1.02, 1.02, 11).map((u) => at(u, 1, 0.002)), Y);
    } });
    const k = on(t, top - 0.02 / L, FRONT, B + 0.012);
    ball(c.m('sash'), facing(k.p, k.n, [0.019, 0.016, 0.011]), skinAt(t, top), { rows: 5, cols: 9 });
  },
  covers: underBriefsCovers,
});

const REED: BootSpec = { off: 0.0024, top: 0, sole: 0.011, margin: 0.004, toe: 'point', crisp: 0.24 };
registerPart({
  id: 'reedsandals',
  slot: 'boots',
  ...filed('ancient nile'),
  label: 'Reed sandals with a turned-up toe',
  about: 'Soles sewn of papyrus and palm leaf in long rows, their points turned up and back like the prow of a boat, a thong up between the toes to a band over the instep: carried in the hand on the way, put on at the door.',
  walks: ['labourer', 'townsfolk', 'learned', 'gentry', 'guard', 'rogue', 'performer', 'traveller'],
  channels: { main: { label: 'Straps', color: '#c9a65a', kind: 'straw' }, sole: { label: 'Reed sole', color: '#d9c288', kind: 'straw' }, edge: { label: 'Bound edge', color: '#8f7240', kind: 'straw' } },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, REED), { foot } = sh, H = REED.sole, hb = c.rigid(sh.footBone), tb = c.rigid(side === 'L' ? 'LeftToes' : 'RightToes'), k = sh.ft, at = (z: number, a: number, e = 0.003) => { foot.surf(sh.fz(z), a * DEG, _p, _n); return _p.clone().addScaledVector(_n, e); }, toe = sgn > 0 ? 180 - 63 : 63;
      bootSole(sh, 'sole');
      // the prow
      const centre = new Vector3(c.d.hipX * sgn, H * 0.5, 0.06 * k), tip = footEdge(sh, centre, new Vector3(-0.1 * sgn, 0, 1).normalize(), new Vector3());
      if (!(c.torn && sgn > 0)) sweep(c.m('sole'), [tip.clone().add(new Vector3(0, 0, -0.024 * k)), tip.clone().add(new Vector3(0, 0.002, 0.004 * k)), tip.clone().add(new Vector3(0, 0.02 * k, 0.022 * k)), tip.clone().add(new Vector3(0, 0.043 * k, 0.018 * k)), tip.clone().add(new Vector3(0, 0.05 * k, 0.0))], (f): [number, number] => [0.017 * k * (1 - 0.72 * f), 0.0052 * k * (1 - 0.4 * f)], tb, { cols: 8, caps: true, up: X });
      for (let i = 0; i < 7; i++) { const e = footEdge(sh, new Vector3(c.d.hipX * sgn, H * 0.55, lerp(-0.03, 0.11, i / 6) * k), new Vector3(sgn, 0, 0), new Vector3()); ball(c.m('edge'), facing(e.add(new Vector3(sgn * REED.margin!, 0, 0)), new Vector3(sgn, 0, 0), [0.0036 * k, 0.0056, 0.0022]), hb, { rows: 3, cols: 6 }); }
      // a thong between the toes, to a band across the instep
      const post = at(0.1285, toe, 0.0036), inst = at(0.062, 90, 0.004);
      sweep(c.m('main'), [new Vector3(post.x, H - 0.003, post.z), post], 0.0042 * k, tb, { cols: 6, caps: true });
      seam(sh, 'main', (f) => [sh.fz(lerp(0.1285, 0.062, f)), lerp(toe, 90, Math.pow(f, 1.4)) * DEG], 0.0026, 0.0045 * k, 12);
      seam(sh, 'main', (f) => [sh.fz(0.05 + 0.014 * Math.sin(Math.PI * f)), lerp(4, 176, f) * DEG], 0.0028, 0.0066 * k, 14);
      ball(c.m('main'), facing(inst, _n.clone(), [0.009 * k, 0.009 * k, 0.005]), hb, { rows: 4, cols: 8 });
      if (c.ragged) return;
      const c2 = new Vector3(c.d.hipX * sgn, 0.044, -0.004 * k), pts: Vector3[] = [at(0.05, sgn > 0 ? 18 : 162)];
      for (let i = 0; i <= 12; i++) { const a = lerp(-26, 206, i / 12) * DEG, dir = new Vector3(Math.cos(a) * sgn, 0, -Math.sin(a)); pts.push(footEdge(sh, c2, dir, new Vector3()).addScaledVector(dir, 0.0018)); }
      pts.push(at(0.05, sgn > 0 ? 162 : 18));
      strap(c.m('main'), pts, hb, 0.0042, 0.0017, Y);
    });
  },
});

// ---- on the head -----------------------------------------------------------------------------------

/** A cobra rearing over a brow: its hood, its head, a coil behind. */
function cobra(c: Ctx, main: string, eye: string, p: Vector3, out: Vector3, k: number, s: Skin): void {
  const at = (o: number, y: number) => p.clone().addScaledVector(out, o * k).addScaledVector(Y, y * k), side = new Vector3().crossVectors(Y, out).normalize();
  sweep(c.m(main), [at(-0.002, -0.012), at(0.009, 0.002), at(0.011, 0.022), at(0.007, 0.04), at(0.012, 0.05), at(0.022, 0.05)], (f): [number, number] => [(0.0062 + 0.0095 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, f * 1.45))), 1.2)) * k, 0.0048 * k], s, { cols: 9, caps: true, up: side });
  ball(c.m(main), facing(at(0.02, 0.0505), out, [0.0072 * k, 0.0058 * k, 0.0088 * k]), s, { rows: 5, cols: 8 });
  for (const e of [1, -1]) ball(c.m(eye), facing(at(0.022, 0.053).addScaledVector(side, e * 0.0056 * k), side.clone().multiplyScalar(e), 0.0026 * k), s, { rows: 3, cols: 5 });
}

registerPart({
  id: 'warcrown',
  slot: 'hat',
  ...filed('ancient nile'),
  label: 'Blue war crown',
  about: 'A tall helmet of blue leather that swells out over each ear like a pair of wings and is studded all over with little gold rings, a cobra rearing on the brow, two ribbons down the back: worn in a chariot, at the head of everybody, where the arrows are.',
  walks: ['gentry', 'guard'],
  channels: { main: { label: 'Blue leather', color: '#2b4f94', kind: 'leather' }, gold: GOLD, eye: { ...RED, label: 'Eyes' }, ribbon: { label: 'Ribbons', color: '#f1ecdd' } },
  hat: { hair: 'hide', line: 0.7 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.003, m = bandFrame(c, line - 0.014, g, { tilt: -9 }), prof: [number, number][] = [[1.02, -0.008], [1.055, 0.0], [1.07, 0.05], [1.06, 0.1], [0.99, 0.146], [0.84, 0.184], [0.6, 0.212], [0.32, 0.228], [0, 0.233]];
    // it rakes back as it rises, and has an edge from the temple up and over on each side
    const form = (p: Vector3, a: number) => { const u = smoothstep(0.02, 0.2, p.y), side = Math.pow(Math.abs(Math.cos(a)), 5); p.x *= 1 + 0.17 * side * Math.sin(Math.PI * Math.min(1, p.y / 0.2)); p.z -= 0.3 * u; p.z *= 1 - 0.06 * u; };
    lathe(c.m('main'), prof, m, hd, { cols: 44, warp: form });
    const R = (y: number) => { for (let i = 1; i < prof.length - 1; i++) if (y <= prof[i + 1][1]) return lerp(prof[i][0], prof[i + 1][0], (y - prof[i][1]) / (prof[i + 1][1] - prof[i][1])); return 0; }, V = (a: number, y: number, e = 0) => { const p = new Vector3(R(y) * Math.cos(a), y, R(y) * Math.sin(a)); form(p, a); const r = Math.hypot(p.x, p.z) || 1; p.x *= 1 + e / r, p.z *= 1 + e / r; return p.applyMatrix4(m); };
    lathe(c.m('gold'), [[1.03, -0.012], [1.078, -0.008], [1.088, 0.012], [1.066, 0.018]], m, hd, { cols: 44 });
    // the edges, piped
    for (const s of [1, -1]) sweep(c.m('main'), spread(0.02, 0.222, 12).map((y) => V(s > 0 ? 0 : Math.PI, y, 0.008)), 0.0052 * hs, hd, { cols: 6, caps: true });
    let i = 0;
    for (const [y, n] of [[0.045, 18], [0.079, 18], [0.113, 17], [0.146, 15], [0.177, 11], [0.203, 7]] as const) for (let k = 0; k < n; k++) { i++; const a = ((k + (i % 2) * 0 + (y * 100) % 1) / n) * TAU + 0.12, q = Math.abs(Math.cos(a)); if (q > 0.985 || (c.ragged && c.rand(i) < (c.torn ? 0.5 : 0.2))) continue; const p = V(a, y, 0.006), o = p.clone().sub(V(a, y, -0.3)).normalize(); ball(c.m('gold'), facing(p, o, [0.0072 * hs, 0.0072 * hs, 0.0026 * hs]), hd, { rows: 3, cols: 8 }); }
    if (!c.torn) cobra(c, 'gold', 'eye', V(FRONT, 0.018, 0.05), Z, 1.25 * hs, hd);
    // the ribbons from the back edge
    if (!c.ragged) for (const s of [1, -1]) { const q = V(BACK + s * 0.07, 0.0, 0.02), y1 = c.d.shoulderY - 0.02; sweep(c.m('ribbon'), [q, q.clone().add(new Vector3(s * 0.008, -0.05, -0.018)), new Vector3(q.x + s * 0.018, lerp(q.y, y1, 0.6), q.z - 0.03), new Vector3(q.x + s * 0.024, y1, q.z - 0.038)], (): [number, number] => [0.011 * hs, 0.0016 * hs], hd, { cols: 6, caps: true, up: X }); }
  },
});

registerPart({
  id: 'lotusband',
  slot: 'hat',
  ...filed('ancient nile'),
  label: 'Headband with a lotus',
  about: 'A band of beads and petals tied round the head, or the wig, with a blue lotus laid along the crown so that the flower hangs over the brow and can be smelled all evening: a guest at a banquet, a musician, a dancer.',
  walks: ['performer', 'gentry', 'townsfolk', 'learned'],
  channels: { main: { ...GOLD, label: 'Band' }, bead: { ...BLUE, label: 'Beads' }, petal: { label: 'Petals', color: '#8fb0e0' }, heart: { label: 'Heart of the flower', color: '#e8b62c' }, stem: { label: 'Stem & sepals', color: '#5f8a4a' } },
  hat: { hair: 'keep', band: [-0.05, 0.02] },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = c.t.head.m('hatLine') - 0.03, over = (th: number, t: number) => hairOffsetAt(c, t, th) + 0.002, at = (t: number, th: number, e: number) => onHead(c, t, th, (over(th, t) + e) / hs);
    hoop(c, 'main', t0 - 0.018, t0 + 0.034, over, 0.003, 40);
    for (let i = 0; i < 26; i++) { if (c.ragged && c.rand(i) < (c.torn ? 0.5 : 0.2)) continue; const q = at(t0 + 0.008, (i / 26) * TAU, 0.0042); ball(c.m(i % 2 ? 'bead' : 'petal'), facing(q.p, q.n, [0.0078 * hs, 0.0108 * hs, 0.0028 * hs]), hd, { rows: 3, cols: 7 }); }
    if (c.torn) return;
    // the stem over the crown, the flower open over the brow
    const line = spread(0.98, t0 + 0.06, 8).map((t) => at(t, FRONT, 0.007).p), back = spread(t0 + 0.05, 0.97, 7).map((t) => at(t, BACK, 0.007).p);
    sweep(c.m('stem'), [...back, ...line], 0.0052 * hs, hd, { cols: 6, caps: true });
    const root = at(t0 + 0.06, FRONT, 0.012), down = at(t0 - 0.03, FRONT, 0.02).p.sub(root.p).normalize().addScaledVector(Z, 0.55).normalize(), side = new Vector3().crossVectors(down, Z).normalize(), up = new Vector3().crossVectors(side, down).normalize();
    for (const [n, open, len, w, ch] of [[7, 0.78, 0.05, 0.0105, 'petal'], [7, 0.42, 0.047, 0.0092, 'petal'], [5, 0.98, 0.042, 0.0085, 'stem']] as const) for (let i = 0; i < n; i++) { const a = ((i + (open < 0.5 ? 0.5 : 0)) / n) * TAU, r = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)), P = (f: number) => root.p.clone().addScaledVector(down, len * hs * f * (1 - 0.25 * open * f)).addScaledVector(r, len * hs * open * f * (0.5 + 0.5 * f) * 0.85); sweep(c.m(ch), [0, 0.35, 0.7, 1].map(P), (f): [number, number] => [w * hs * Math.pow(Math.max(0, Math.sin(Math.PI * lerp(0.2, 0.97, f))), 0.8), 0.002 * hs], hd, { cols: 6, caps: true, up: new Vector3().crossVectors(r, down).normalize() }); }
    ball(c.m('heart'), facing(root.p.clone().addScaledVector(down, 0.017 * hs), down, [0.0095 * hs, 0.0095 * hs, 0.011 * hs]), hd, { rows: 5, cols: 9 });
  },
});

registerPart({
  id: 'bagkerchief',
  slot: 'hat',
  ...filed('ancient nile'),
  label: 'Linen bag kerchief',
  about: 'A square of linen tied tight across the brow and behind the ears, the rest of it gathered in a bag at the nape: brickmakers, bakers, nurses, embalmers, soldiers off duty, and the king when nobody is looking.',
  walks: ['labourer', 'townsfolk', 'rogue', 'guard', 'traveller', 'performer', 'learned'],
  channels: { main: LINEN, stripe: { label: 'Stripes', color: '#8fa0ad' }, ink: INK },
  hat: { hair: 'hide', hidesEars: false },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), head = c.t.head, tF = head.m('hairline') - 0.004, from = (th: number) => { const a = Math.abs(((th - FRONT + Math.PI + TAU) % TAU) - Math.PI) / DEG; return a < 62 ? tF : a < 84 ? lerp(tF, 0.62, smoothstep(62, 84, a)) : lerp(0.62, 0.2, smoothstep(96, 140, a)); }, g = 0.006 * hs;
    c.loft('main', 'head', { from, to: 1, rows: 18, cols: 48, lipStart: 0.005, offset: (k, th) => g + (0.004 * Math.sin(th * 9) * near(th, BACK, 1.6) * (1 - k) + 0.006 * near(th, BACK, 1.3) * Math.sin(Math.PI * Math.min(1, k * 1.4))) * hs });
    hoop(c, 'main', tF, tF + 0.045, g + 0.0012 * hs, 0.0032 * hs, 26, [FRONT - 1.25, FRONT + 1.25]);
    if (!c.ragged) for (const y of [0.062, 0.15, 0.24]) hoop(c, 'stripe', tF + y, tF + y + 0.04, g + 0.0009 * hs, 0.0008 * hs, 30, [FRONT - 1.35 - y, FRONT + 1.35 + y]);
    // the bag
    const q = onHead(c, 0.24, BACK, 0.012), p = q.p;
    sweep(c.m('main'), [p.clone().add(new Vector3(0, 0.05 * hs, 0.012 * hs)), p.clone().add(new Vector3(0, 0.018 * hs, -0.012 * hs)), p.clone().add(new Vector3(0, -0.022 * hs, -0.018 * hs)), p.clone().add(new Vector3(0, -0.062 * hs, -0.01 * hs)), p.clone().add(new Vector3(0, -0.082 * hs, -0.004 * hs))], (f): [number, number] => { const k = Math.pow(Math.max(0, Math.sin(Math.PI * lerp(0.14, 0.93, f))), 0.7); return [0.052 * hs * k, 0.03 * hs * k]; }, hd, { cols: 14, caps: true, up: X });
    for (const x of [-0.5, 0, 0.5]) sweep(c.m('ink'), [0.02, -0.02, -0.055].map((y) => p.clone().add(new Vector3(x * 0.055 * hs, y * hs, (-0.046 + 0.018 * Math.abs(x) + (y < -0.04 ? 0.01 : 0)) * hs))), 0.0017 * hs, hd, { cols: 4, caps: true });
    for (const s of [1, -1]) if (!c.torn) sweep(c.m('main'), [p.clone().add(new Vector3(s * 0.012 * hs, 0.026 * hs, -0.03 * hs)), p.clone().add(new Vector3(s * 0.034 * hs, 0.006 * hs, -0.05 * hs)), p.clone().add(new Vector3(s * 0.042 * hs, -0.034 * hs, -0.046 * hs))], (f): [number, number] => [0.0092 * hs * (0.6 + 0.5 * f), 0.002 * hs], hd, { cols: 6, caps: true, up: X });
  },
});

registerPart({
  id: 'disccrown',
  slot: 'hat',
  ...filed('ancient nile'),
  label: 'Crown of horns and a disc',
  about: 'A gold circlet with a cobra at the brow, and standing on it the horns of a cow with the disc of the sun between them: a queen on the great days, a goddess in a procession, and the girl who plays her.',
  walks: ['gentry', 'performer'],
  frame: 'feminine',
  channels: { main: GOLD, disc: { label: 'Disc', color: '#d9582a', kind: 'metal' }, bead: { ...BLUE, label: 'Beads' }, eye: { ...RED, label: 'Eyes' } },
  hat: { hair: 'keep', band: [-0.03, 0.06] },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = c.t.head.m('hatLine') - 0.005, over = (th: number, t: number) => hairOffsetAt(c, t, th) + 0.002, at = (t: number, th: number, e: number) => onHead(c, t, th, (over(th, t) + e) / hs);
    hoop(c, 'main', t0 - 0.02, t0 + 0.045, over, 0.0036, 40);
    for (let i = 0; i < 22; i++) { const q = at(t0 + 0.012, (i / 22) * TAU + 0.07, 0.0048); if (c.ragged && i % 4 === 1) continue; ball(c.m('bead'), facing(q.p, q.n, [0.0072 * hs, 0.0085 * hs, 0.003 * hs]), hd, { rows: 3, cols: 7 }); }
    cobra(c, 'main', 'eye', at(t0 + 0.02, FRONT, 0.005).p, Z, 1.0 * hs, hd);
    if (c.torn) return;
    // a low drum on the crown of the head, and on it horns and disc
    const top = at(1, FRONT, 0).p, y0 = top.y - 0.022 * hs, z0 = top.z + 0.004 * hs, V = (x: number, y: number, z = 0) => new Vector3(x * hs, y0 + y * hs, z0 + z * hs);
    lathe(c.m('main'), [[0.05 * hs, 0], [0.052 * hs, 0.004 * hs], [0.046 * hs, 0.036 * hs], [0.05 * hs, 0.042 * hs], [0.0, 0.042 * hs]], xf([0, y0, z0]), hd, { cols: 22 });
    ball(c.m('disc'), facing(V(0, 0.115), Z, [0.057 * hs, 0.057 * hs, 0.0085 * hs]), hd, { rows: 8, cols: 26 });
    for (const s of [1, -1]) sweep(c.m('main'), [V(s * 0.014, 0.04), V(s * 0.052, 0.062), V(s * 0.076, 0.108), V(s * 0.074, 0.16), V(s * 0.058, 0.205)], (f) => 0.0108 * hs * (1 - 0.74 * Math.pow(f, 1.3)), hd, { cols: 8, caps: true });
  },
});

// ---- the face, the neck ---------------------------------------------------------------------------------

registerPart({
  id: 'kingsbeard',
  slot: 'beard',
  ...filed('ancient nile'),
  label: 'False beard of a king',
  about: 'A narrow plaited beard of goat hair and gold thread, straight or a little curved at the tip, held to the chin by a strap round the jaw: a sign of office, worn by whoever holds the office, whether or not they could grow one.',
  walks: ['gentry', 'learned'],
  channels: { main: { label: 'Plait', color: '#2a3a5a', kind: 'braid' }, gold: { ...GOLD, label: 'Gold thread' }, strap: { label: 'Strap', color: '#2a211c', kind: 'leather' } },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), chin = c.t.head.m('chin'), p = onHead(c, chin + 0.02, FRONT, 0.004).p, len = (c.torn ? 0.045 : 0.1) * hs, P = (f: number) => p.clone().add(new Vector3(0, -0.006 * hs - len * f, (0.004 + 0.018 * f * f + 0.006 * smoothstep(0.7, 1, f)) * hs));
    sweep(c.m('main'), spread(0, 1, 8).map(P), (f) => (0.0125 + 0.0045 * f) * hs * (f > 0.97 ? 0.82 : 1), hd, { cols: 10, caps: true });
    for (let i = 1; i < 7; i++) { if (c.ragged && i % 3 === 0) continue; const f = i / 7, q = P(f), r = (0.0132 + 0.0045 * f) * hs; if (c.torn && f > 0.9) continue; sweep(c.m('gold'), spread(0, TAU * (11 / 12), 12).map((a) => q.clone().add(new Vector3(Math.cos(a) * r, 0.004 * hs * Math.sin(a), Math.sin(a) * r))), 0.0023 * hs, hd, { closed: true, cols: 5 }); }
    ball(c.m('gold'), xf([p.x, p.y - 0.004 * hs, p.z + 0.003 * hs], [0, 0, 0], [0.0145 * hs, 0.0072 * hs, 0.0145 * hs]), hd, { rows: 5, cols: 10 });
    // the strap along the jaw to the ears
    for (const s of [1, -1]) { const pts = spread(0.08, 1.45, 9).map((a) => onHead(c, lerp(chin + 0.02, 0.44, Math.pow(a / 1.45, 1.7)), FRONT + s * a, 0.0025).p); sweep(c.m('strap'), pts, 0.0024 * hs, hd, { cols: 5, caps: true }); }
  },
});

registerPart({
  id: 'jackalmask',
  slot: 'mask',
  ...filed('ancient nile'),
  label: 'Jackal mask',
  about: 'A mask of painted wood and plaster with the long black muzzle and the tall ears of a jackal, gold round the eyes and inside the ears: the priest who wears it at the wrapping of the dead sees out through the throat, and speaks with somebody else\'s voice.',
  tags: ['rigid', 'eyes'],
  walks: ['learned', 'performer'],
  channels: { main: { label: 'Black plaster', color: '#23211f', kind: 'plastic' }, gold: GOLD, eye: { label: 'Eyes', color: '#f1ecdd', kind: 'plastic' }, strap: { label: 'Ties', color: '#d9ccaa' }, ink: { ...INK, color: '#0d0b0a' } },
  build(c) {
    const hs = c.d.hs, head = c.t.head, hd = c.rigid('Head'), f = faceInfo(c), U = c.d.hh / 0.235, W = 80 * DEG, gap = faceGap(c, 0.0085 * U, 2.2), a = (th: number) => Math.abs(((th - FRONT + Math.PI + TAU) % TAU) - Math.PI) / W;
    c.loft('main', 'head', { from: (th) => 0.03 + 0.2 * Math.pow(a(th), 2.5), to: (th) => head.m('brow') + 0.17 - 0.1 * Math.pow(a(th), 3), theta: [FRONT - W, FRONT + W], offset: (_k, th, t) => gap(th, t), lipStart: 0.005, lipEnd: 0.005, rows: 18, cols: 30 });
    head.surf(head.m('nose'), FRONT, _p, _n);
    const base = new Vector3(0, f.nose.y - 0.002 * U, _p.z - 0.012 * U), at = (k: number, x = 0, y = 0) => base.clone().add(new Vector3(x * U, (0.004 - 0.03 * k + y) * U, 0.142 * k * U)), ry = (k: number) => lerp(0.042, 0.0145, Math.pow(k, 0.72)), rx = (k: number) => lerp(0.041, 0.0125, Math.pow(k, 0.7));
    sweep(c.m('main'), spread(0, 1, 11).map((k) => at(k)), (k) => [ry(k) * U * (k > 0.96 ? 0.8 : 1), rx(k) * U * (k > 0.96 ? 0.8 : 1)], hd, { caps: true, cols: 14, up: Y });
    ball(c.m('ink'), facing(at(1, 0, 0.006), Z, [0.0105 * U, 0.0088 * U, 0.0085 * U]), hd, { rows: 5, cols: 9 });
    // the line of the mouth, the eyes, long and rimmed with gold
    for (const s of [1, -1]) {
      sweep(c.m('gold'), spread(0.28, 0.96, 8).map((k) => at(k, s * (rx(k) * 0.93 + 0.0008), -ry(k) * 0.42)), 0.0021 * U, hd, { cols: 4, caps: true });
      const e = s > 0 ? f.eyeL : f.eyeR, th = Math.atan2(e.z - c.d.headZ, e.x), q = (dx: number, dy: number, o: number) => { const t = head.tOf(e.y + dy * U), h = th - (dx * s * U) / 0.075; head.surf(t, h, _p, _n); return { p: _p.clone().addScaledVector(_n, gap(h, t) + o), n: _n.clone() }; }, m = q(0.004, 0.008, 0.0015);
      ball(c.m('gold'), facing(m.p, m.n, [0.0205 * U, 0.0115 * U, 0.004 * U]), hd, { rows: 4, cols: 14 });
      ball(c.m('eye'), facing(m.p.clone().addScaledVector(m.n, 0.0022 * U), m.n, [0.0142 * U, 0.0072 * U, 0.0036 * U]), hd, { rows: 4, cols: 12 });
      ball(c.m('ink'), facing(m.p.clone().addScaledVector(m.n, 0.0042 * U), m.n, [0.0062 * U, 0.0066 * U, 0.0026 * U]), hd, { rows: 4, cols: 8 });
      sweep(c.m('gold'), [q(0.018, 0.008, 0.002).p, q(0.034, 0.004, 0.0024).p, q(0.046, 0.007, 0.0022).p], 0.0028 * U, hd, { cols: 5, caps: true });
      // the ear: tall, open to the front
      if (c.torn && s < 0) continue;
      const r = onHead(c, head.m('brow') + 0.13, FRONT - s * 0.62, 0.012), up = new Vector3(s * 0.16, 1, -0.12).normalize(), E = (y: number, o = 0) => r.p.clone().addScaledVector(up, y * hs).addScaledVector(Z, o * hs);
      sweep(c.m('main'), [E(-0.024), E(0.02), E(0.06), E(0.098), E(0.124)], (k): [number, number] => [0.0255 * hs * Math.pow(Math.max(0, Math.sin(Math.PI * lerp(0.3, 0.985, k))), 0.85), 0.0082 * hs * (1 - 0.5 * k)], hd, { cols: 10, caps: true, up: X });
      sweep(c.m('gold'), [E(0.004, 0.0082), E(0.05, 0.0072), E(0.1, 0.0052)], (k): [number, number] => [0.0132 * hs * Math.pow(Math.max(0, Math.sin(Math.PI * lerp(0.3, 0.97, k))), 0.85), 0.002 * hs], hd, { cols: 7, caps: true, up: X });
      // the tie behind the ear
      sweep(c.m('strap'), spread(0, 1, 9).map((k) => { const h = FRONT - s * lerp(W * 0.98, Math.PI, k), t = 0.5 + 0.04 * k; return onHead(c, t, h, (hairOffsetAt(c, t, h) + 0.003) / hs).p; }), 0.0034 * hs, hd, { cols: 5 });
    }
  },
});

registerPart({
  id: 'wingedpectoral',
  slot: 'neck',
  ...filed('ancient nile'),
  label: 'Winged pectoral',
  about: 'A gold plate cut out in the shape of a beetle with the wings of a falcon, inlaid with blue and red, hung on a double string of beads in front of the heart: for a vizier, for a general, and later for the journey.',
  walks: ['gentry', 'learned', 'guard', 'performer'],
  channels: { main: GOLD, blue: BLUE, red: RED, bead: { label: 'Beads', color: '#3f8f86', kind: 'plastic' } },
  build(c) {
    const l = loop(c, { low: c.d.shoulderY - 0.115, r: 0.0055, heavy: 7, n: 30, start: -0.02 });
    drawLoop(c, 'main', l, 0.0028, 5);
    const N = l.pts.length;
    for (let i = 0; i < N; i++) { if (c.ragged && c.rand(i) < (c.torn ? 0.5 : 0.2)) continue; const p = l.pts[i], n = p.clone().sub(new Vector3(0, p.y, -0.02)).normalize(); ball(c.m(i % 3 === 0 ? 'red' : 'bead'), facing(p, n, 0.0068), hangs(c, p), { rows: 4, cols: 7 }); }
    const p = l.pts[l.low].clone().add(new Vector3(0, -0.012, 0.006)), s = hangs(c, p), P = (x: number, y: number, z = 0) => p.clone().add(new Vector3(x, y, z - 1.1 * x * x));
    // wings swept up on each side: three long feathers each, one under another, and a gold edge along the top
    for (const e of [1, -1]) { if (c.torn && e < 0) continue; for (const [r, ch] of (['main', 'blue', 'red', 'bead'] as const).entries()) sweep(c.m(ch), [P(e * 0.01, -0.004 - 0.0105 * r), P(e * (0.036 - 0.002 * r), -0.012 - 0.0112 * r, 0.001), P(e * (0.068 - 0.007 * r), 0.01 - 0.0135 * r), P(e * (0.088 - 0.012 * r), 0.038 - 0.0155 * r, -0.001)], (k): [number, number] => [0.0066 * (1 - 0.3 * k), 0.003 - 0.0003 * r], s, { cols: 6, caps: true, up: Y }); }
    ball(c.m('blue'), facing(P(0, -0.014, 0.004), Z, [0.0165, 0.0225, 0.0095]), s, { rows: 6, cols: 12 });
    ball(c.m('main'), facing(P(0, 0.01, 0.004), Z, [0.0125, 0.0085, 0.008]), s, { rows: 5, cols: 10 });
    ball(c.m('red'), facing(P(0, 0.031, 0.003), Z, [0.0145, 0.0145, 0.0058]), s, { rows: 4, cols: 12 });
    sweep(c.m('main'), [P(-0.0145, -0.011, 0.0085), P(0, -0.0115, 0.0142), P(0.0145, -0.011, 0.0085)], 0.002, s, { cols: 4 });
    ball(c.m('main'), facing(P(0, -0.044, 0.003), Z, [0.012, 0.0085, 0.005]), s, { rows: 4, cols: 9 });
  },
});

// ---- hip, belt and back --------------------------------------------------------------------------------

registerPart({
  id: 'hooksword',
  slot: 'hip',
  ...filed('ancient nile mideast'),
  label: 'Hook sword in the belt',
  about: 'A bronze sword whose blade goes straight for a hand and then swings out in a half moon, sharpened on the outside like an axe, pushed bare through a loop on a leather belt: it chops, it hooks a shield aside, and kings are painted holding one over people by the dozen.',
  walks: ['guard', 'rogue', 'gentry'],
  keeps: { hipL: 'sword' },
  channels: { strap: { label: 'Belt & loop', color: '#6a4026', kind: 'leather' }, blade: { label: 'Bronze', color: '#c08a3e', kind: 'metal' }, grip: { label: 'Grip', color: '#2f2320', kind: 'plastic' }, gold: GOLD },
  build(c) {
    const at = hipHang(c, 'strap', 0, 0.02), th = 20 * DEG, a = hung(c, at, th, -0.03, 0.028), out = a.n.clone().setY(0).normalize(), side = new Vector3().crossVectors(new Vector3(0.24, -0.83, -0.5), out).normalize().negate(), sk = c.rigid('LeftHipGear'), root = a.p, lean = new Vector3(0.24, -0.83, -0.5).normalize(), P = (y: number, x = 0, o = 0) => root.clone().addScaledVector(lean, y).addScaledVector(side, x).addScaledVector(out, o);
    // straight, then the half moon to the front, and the straight tip
    const arc = (f: number) => { const y = lerp(0.02, 0.4, f), u = smoothstep(0.3, 1, f); return P(y, 0.062 * Math.sin(Math.PI * Math.pow(u, 0.85)) * (u > 0 ? 1 : 0)); }, len = c.torn ? 0.62 : 1;
    sweep(c.m('blade'), spread(0, len, 16).map(arc), (f): [number, number] => { const g = f * len; return [lerp(0.0095, 0.0215, smoothstep(0.32, 0.6, g)) * (1 - 0.86 * smoothstep(0.86, 1, g)), 0.0042]; }, sk, { cols: 8, caps: true, up: side });
    if (!c.ragged) sweep(c.m('gold'), spread(0.04, len * 0.86, 12).map((f) => arc(f).addScaledVector(out, 0.0044)), 0.0018, sk, { cols: 4, caps: true });
    c.keep('hipL', { bone: 'LeftHipGear', at: P(-0.05), y: lean.clone(), z: side.clone(), pull: [0, -0.2, 0] }, () => {
      sweep(c.m('grip'), [P(0.018), P(-0.02), P(-0.07), P(-0.1), P(-0.116)], (f) => 0.0102 + 0.0014 * Math.sin(f * 9) + 0.004 * smoothstep(0.8, 1, f), sk, { cols: 9, caps: true });
      for (const y of [0.016, -0.106]) ball(c.m('gold'), facing(P(y), lean, [0.0145, 0.0145, 0.0062]), sk, { rows: 4, cols: 10 });
    });
    const h = hanger(c, 'strap', at, th, 0.014);
    sweep(c.m('strap'), [h.p, P(0.012, -0.013, 0.004), P(0.026, -0.0165, 0.003), P(0.026, 0, 0.0125), P(0.026, 0.0165, 0.003), P(0.012, 0.013, 0.004), h.p.clone().addScaledVector(side, 0.006)], (): [number, number] => [0.0085, 0.0019], sk, { cols: 5, up: Y });
  },
});

registerPart({
  id: 'beadapron',
  slot: 'belt',
  ...filed('ancient nile'),
  label: 'Gold belt with a bead apron',
  about: 'A broad belt of gold plates and, hanging from it in front, a long narrow panel of coloured beads that ends in a row of small cobras, with a bull\'s tail behind: over a kilt it says that everything within sight belongs to the wearer.',
  walks: ['gentry', 'performer', 'guard'],
  tags: ['apron'],
  channels: { main: GOLD, blue: BLUE, red: RED, green: { label: 'Green glaze', color: '#3f8f6a', kind: 'plastic' }, tail: { label: 'Bull\'s tail', color: '#5a4030', kind: 'fur' } },
  build(c) {
    const y = c.d.hipY + 0.085, W = 0.042, at = belt(c, 'main', { y, width: W, thick: 0.0052 }), hips = c.rigid('Hips');
    for (let i = 0; i < 18; i++) { if (c.ragged && c.rand(i) < (c.torn ? 0.5 : 0.2)) continue; const a = at(FRONT + ((i + 0.5) / 18) * TAU, 0.0042); slab(c.m(['blue', 'red', 'green'][i % 3]), a, Y, 0.019, 0.026, 0.0042, hipSkin(c, a.p), { square: 0.8, rows: 4, cols: 10 }); }
    const b = at(FRONT, 0.005); slab(c.m('main'), b, Y, 0.05, 0.05, 0.0082, hipSkin(c, b.p), { square: 0.65, rows: 6, cols: 14 }); ball(c.m('blue'), facing(b.p.clone().addScaledVector(b.n, 0.0048), b.n, [0.0105, 0.0142, 0.0042]), hipSkin(c, b.p), { rows: 4, cols: 11 });
    // the panel: rows of beads as strips, narrower above; it lies on the skirts and goes with them
    const len = c.torn ? 0.16 : 0.3, R = 11, top = at(FRONT, 0.004, -W * 0.45), cloth = overCloth(c), swing = c.rigid('BeltFront'), w = (f: number) => lerp(0.028, 0.046, f);
    const place = (x: number, f: number, e = 0): { p: Vector3; s: Skin } => { const y1 = top.p.y - len * f; if (!cloth) return { p: overSkirts(c, new Vector3(x, y1, top.p.z), 0.0075 + 0.006 * f + e), s: swing }; const q = cloth(Math.atan2(top.p.z, x), y1, 0.0075 + 0.003 * f + e); if (f < 0.12 && q.p.z < top.p.z) q.p.z = lerp(top.p.z, q.p.z, f / 0.12); return q; };
    for (let r = 0; r < R; r++) { const f = (r + 0.6) / R, h = (len / R) * 0.46, ch = ['main', 'blue', 'main', 'red', 'main', 'green'][r % 6]; if (c.ragged && c.rand(40 + r) < 0.15) continue; const qs = [-1, -0.5, 0, 0.5, 1].map((x) => place(x * w(f), f)); sweep(c.m(ch), qs.map((q) => q.p), (): [number, number] => [h, 0.0036], (_q, k) => qs[Math.round(k * 4)].s, { cols: 6, caps: true, up: Y }); }
    if (!c.torn) for (const x of [-0.034, -0.0115, 0.0115, 0.034]) { const q = place(x, 1.02), p = q.p; sweep(c.m('main'), [p, p.clone().add(new Vector3(0, -0.014, 0.003)), p.clone().add(new Vector3(0, -0.032, 0.003))], (f): [number, number] => [0.005 + 0.0045 * Math.sin(Math.PI * f), 0.0036], q.s, { cols: 6, caps: true, up: X }); ball(c.m('red'), facing(p.clone().add(new Vector3(0, -0.041, 0.004)), Z, 0.0072), q.s, { rows: 4, cols: 7 }); }
    // the tail
    const q = at(BACK, 0.004, -W * 0.3).p, tl = c.torn ? 0.25 : 0.52, hang = [0, 0.25, 0.5, 0.75, 1].map((f): { p: Vector3; s: Skin } => (!f ? { p: q.clone(), s: hipSkin(c, q) } : cloth ? cloth(BACK, q.y - tl * f, 0.012) : { p: overSkirts(c, q.clone().addScaledVector(Y, -tl * f), 0.012), s: hips }));
    sweep(c.m('tail'), hang.map((h) => h.p), (f) => 0.0095 - 0.003 * f + 0.0095 * Math.pow(smoothstep(0.7, 0.9, f), 1) * (1 - 0.55 * smoothstep(0.93, 1, f)), (_p, f) => hang[Math.round(f * 4)].s, { cols: 8, caps: true });
  },
});

registerPart({
  id: 'cowhideshield',
  slot: 'back',
  ...filed('ancient nile'),
  label: 'Round-topped hide shield',
  about: 'A shield of cowhide stretched with the hair on over a wooden frame, straight at the foot and round at the top like a door, brown patches on white, a rim of rawhide and one round boss above the middle: a wall of them kept the border for a thousand years.',
  walks: ['guard', 'traveller', 'rogue'],
  channels: { main: { label: 'Hide', color: '#efe6d2', kind: 'fur' }, patch: { label: 'Patches', color: '#7a4526', kind: 'fur' }, rim: { label: 'Rawhide edge', color: '#a8794a', kind: 'leather' }, boss: { label: 'Boss', color: '#c08a3e', kind: 'metal' }, frame: { label: 'Frame', color: '#8a6236', kind: 'plastic' }, strap: { label: 'Strap', color: '#6a4026', kind: 'leather' } },
  build(c) {
    const chest = c.rigid('Chest'), s = Math.min(1.1, backScale(c)), A = 0.18 * s, H = 0.62 * s, cut = c.torn ? 0.14 : 0;
    baldric(c, 'strap', 'boss', 0.016);
    const M = xf([0.004, c.d.chestY - 0.39 * s, -(stand(c) + 0.036)], [0, 180 * DEG, 0]).multiply(xf([0, 0, 0], [0, 0, -4 * DEG])), away = new Vector3(0, 0, 1).transformDirection(M);
    // half its width at a height: straight sides that spread a little, then a round top
    const wide = (y: number) => { const r = H - A * 1.06; return y < r ? A * (0.9 + 0.16 * (y / r)) : A * 1.06 * Math.sqrt(Math.max(0, 1 - Math.pow((y - r) / (A * 1.06), 2))); }, face = (x: number) => 0.008 + 0.022 * (1 - Math.pow(x / A, 2)), P = (x: number, y: number, z = 0) => new Vector3(x, y, face(x) + z).applyMatrix4(M), Y_ = (u: number) => H * (1 - Math.pow(1 - u, 1.7));
    const lowAt = (x: number) => cut * s * Math.max(0, 1 - Math.abs(x / A - 0.45) * 2.2);
    for (const back of [false, true]) sheet(c.m(back ? 'frame' : 'main'), 16, 12, (u, v, q) => { const y0 = Y_(v) * 0.998, x = (u * 2 - 1) * wide(y0), y = Math.max(y0, lowAt(x)); q.copy(P(x, y, back ? -0.007 : 0)); }, () => chest, away.clone().multiplyScalar(back ? -1 : 1), true);
    const rim: Vector3[] = []; for (let i = 0; i <= 14; i++) { const y = Y_(i / 14); rim.push(P(wide(y), y, -0.003)); } for (let i = 13; i >= 0; i--) { const y = Y_(i / 14); rim.push(P(-wide(y), y, -0.003)); } if (cut) for (let i = 1; i < 6; i++) { const x = lerp(-1, 1, i / 6) * wide(0); rim.push(P(x, lowAt(x), -0.003)); }
    sweep(c.m('rim'), rim, 0.0072, chest, { closed: true, cols: 6 });
    for (const [x, y, rx, ry, q] of [[-0.42, 0.78, 0.46, 0.13, 1], [0.44, 0.5, 0.4, 0.16, 2], [-0.4, 0.26, 0.4, 0.14, 3], [0.5, 0.12, 0.34, 0.08, 4]] as const) sheet(c.m('patch'), 4, 16, (u, v, o) => { const a = u * TAU, r = v * (1 + 0.15 * Math.sin(a * 3 + q) + 0.08 * Math.sin(a * 5 + q * 2)), py = Math.max(0.006, Math.min(H * 0.985, y * H + Math.sin(a) * ry * H * r)), lim = wide(py) * 0.975, px = Math.max(-lim, Math.min(lim, x * A + Math.cos(a) * rx * A * r)); o.copy(P(px, py, 0.0014)); }, () => chest, away, true);
    if (!c.ragged) { ball(c.m('boss'), facing(P(0, H * 0.64, 0.002), away, [0.03 * s, 0.03 * s, 0.014 * s]), chest, { rows: 6, cols: 14 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; ball(c.m('boss'), facing(P(Math.cos(a) * 0.041 * s, H * 0.64 + Math.sin(a) * 0.041 * s, 0.001), away, [0.0052 * s, 0.0052 * s, 0.003]), chest, { rows: 3, cols: 6 }); } }
  },
});

/** Along the Nile. (The Scribe, the Dancer and the Pharaoh are in `ancient.ts`, the Weaver in `everyday.ts`.) */
export const NILE_PRESETS: Record<string, FlexoidConfig> = {
  // owns the river, the mud and everything that grows in it; is tired of the hat
  Rivermonarch: {
    features: 'long',
    age: 'adult',
    build: 'average',
    body: { height: 1.76, shoulders: 1.05 },
    colors: { skin: '#a06a3c', hair: '#16110e', eyes: '#2e2018' },
    face: { brows: 'thin', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    parts: { hat: 'warcrown', beard: 'kingsbeard', bottom: 'starchedkilt', belt: 'beadapron', boots: 'reedsandals', neck: 'wingedpectoral', arms: 'bracer' },
  },
  // runs beside the chariot, in front of it, and once under it
  Chariotrunner: {
    features: 'lean',
    age: 'adult',
    build: 'athletic',
    body: { height: 1.8, legs: 1.03 },
    colors: { skin: '#8a5530', hair: '#17110d', eyes: '#2a1c12' },
    face: { brows: 'angry', mouth: 'neutral', stubble: 'light' },
    parts: { hair: 'short', hat: 'bagkerchief', top: 'bandcuirass', bottom: 'fieldcloth', boots: 'reedsandals', hip: 'hooksword', back: 'cowhideshield' },
  },
  // seventy days for each customer, and not one complaint in thirty years
  Embalmer: {
    features: 'fine',
    age: 'elder',
    build: 'slight',
    body: { height: 1.72 },
    colors: { skin: '#a8743f', hair: '#8a837a', eyes: '#2e2018' },
    face: { brows: 'thin', mouth: 'neutral', lines: 'heavy' },
    parts: { hair: 'buzz', top: 'leopardskin', bottom: 'starchedkilt', boots: 'reedsandals', mask: 'jackalmask' },
  },
  // sings the sun up. It has never yet dared to stay down
  Sunsinger: {
    features: 'round',
    frame: 'feminine',
    age: 'adult',
    build: 'average',
    body: { height: 1.64 },
    colors: { skin: '#a8703f', hair: '#120d0b', eyes: '#2e2018', mouth: '#9a4238' },
    face: { brows: 'thin', mouth: 'smile', lashes: 'full' },
    parts: { hair: 'bob', hat: 'disccrown', top: 'netdress', bottom: 'briefs', boots: 'reedsandals', arms: 'bangles' },
  },
};
