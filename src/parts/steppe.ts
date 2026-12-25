import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG, lerp, noise1, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { Cover, Ctx, registerPart } from './types';
import { BACK, band, creases, finer, FRONT, HIP_LENGTH, INK, LAYER, near, OWN_THIGH, piping, pleatLines, ridge, rivets, seat, seatCover, skinAt, skirt, skirtLines, SkirtOpts, spread, strokes, torsoEase, torsoStrokes, trouserLegs, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bustLines, collarTrim, Fit, fitted, fittedSleeves, Line, neckline, rims, strapLine, torsoCover, vneck } from './tops';
import { legLines, outer } from './bottoms';
import { bootCovers, BootSpec, collar as bootCollar, seam, SHAFT, shaft, shaftBand, shaftSeam, shoe, sole as bootSole, upper, welt } from './boots';
import { bandFrame, dome, gapOf, hoop, lineOf } from './hats';
import { curtain, onHead } from './hair';
import { cuff, gloveCovers, hand, PALM, points } from './gloves';
import { backScale, baldric, slung } from './back';
import { capeSkin, cloak } from './capes';
import { belt, hipSkin, on, slab } from './gear';
import { drawLoop, drop, hangs, loop } from './lie';
import { hanger, hipHang, hung, overSkirts } from './historic';
import { furRoll } from './norse';
import { girdleShawl, toeTip } from './caravan';
import { filed } from './worlds';

/**
 * The wide grass from the river mouths to the great wall: tents of felt, herds, and everybody on a horse by the age of
 * three. What they wear is cut for the saddle. Coats lap over the breast and are split or wide below; wool, felt, sheepskin
 * and, from the caravans, silk; everything worth having is small enough to wear, so belts, caps and horses carry the
 * silver. (The wrapped coat, the coat of plates and the full trousers are in `nations.ts`; the fur boots and the hat with
 * ear flaps in the older files.)
 */

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
type Profile = [number, number][];
const _n = new Vector3();
const FLEECE = { label: 'Fleece', color: '#efe6d2', kind: 'fur' } as const, SILVER = '#c0c4c7', GILT = '#cfa54c';
const APPLIQUE = { label: 'Woven edges', color: '#e0b04e', kind: 'braid' } as const;

/** The edge of a front lapped over the other: a strip from the point of the neck across the breast to the angle `W` at the waist. Returns where its middle lies at a height. */
export function lapStrip(c: Ctx, channel: string, fit: Fit, o: { W: number; neck: Line; waist: number; half: number; lift?: (x: number, t: number) => number; from?: number; cols?: number }): (t: number) => number {
  const t = c.t.torso, L = t.length, v0 = o.neck(FRONT) - 0.006 / L, slant = (tt: number) => lerp(o.W, o.from ?? FRONT + 0.05, smoothstep(o.waist + 0.01 / L, v0, tt)), lift = o.lift ?? (() => 0.0024);
  c.loft(channel, 'torso', { from: () => o.waist - 0.003 / L, to: () => v0, theta: [-o.half, o.half], rows: 22, cols: o.cols ?? 4, tear: false, warp: (p, _k, th, tt) => { const a = slant(tt) + th; t.surf(tt, a, p, _n); p.addScaledVector(_n, fit(a, tt) + lift(th / o.half, tt)); } });
  return slant;
}

registerPart({
  id: 'sheepcoat',
  slot: 'top',
  ...filed('medieval-machine steppe'),
  label: 'Sheepskin coat',
  about: 'A long coat of sheepskin worn with the wool inside: the pale skin outside, the fleece standing out in a thick roll at the collar, down the edge that laps over the breast, round the cuffs and the hem, a bright sash wound over it that holds a knife, a bowl and a snuff bottle. Winter on the open grass, forty below.',
  walks: ['labourer', 'traveller', 'rogue', 'townsfolk', 'performer', 'learned', 'guard'],
  tags: ['outer', 'skirted', 'longsleeve', 'thicksleeves', 'ease'],
  channels: { main: { label: 'Skin side', color: '#d8bd8c', kind: 'leather' }, fleece: FLEECE, sash: { label: 'Sash', color: '#c4622a' }, trim: { label: 'Seams', color: '#7a5230', kind: 'leather' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer + 0.003, waist = t.m('waist', -0.03), ease = torsoEase(c), fit: Fit = (th, tt) => O + ease(th, tt), neck = vneck(c, 0.07, 0.6), W = FRONT - 0.62;
    const fluff = (a: number, s: number) => 0.0035 * noise1(a * 9 + s) + 0.002 * Math.sin(a * 23 + s);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt), undefined, 28);
    // the collar: the wool turned out all round the neck
    c.loft('fleece', t, { from: (th) => neck(th) - 0.036 / L, to: (th) => neck(th) + 0.018 / L, steps: 7, cols: 48, tear: false, offset: (k, th) => O - 0.002 + (0.018 + fluff(th, 2)) * Math.pow(Math.sin(Math.PI * lerp(0.06, 0.94, k)), 0.6) });
    lapStrip(c, 'fleece', fit, { W, neck, waist, half: 0.13, from: FRONT - 0.02, cols: 7, lift: (x, tt) => 0.001 + (0.0115 + fluff(tt * 60, 7)) * Math.pow(Math.max(0, 1 - x * x), 0.45) });
    const end = arm.m('wrist', -0.006), sl = fitted(c, O - 0.002, { tight: 0.007, slack: 0.011, folds: 0.0035 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    c.sides((side) => { const tube = c.tube('arm', side); c.loft('fleece', tube, { from: end - 0.045 / AL, to: end + 0.008 / AL, steps: 6, cols: 24, tear: false, offset: (k, th) => sl(th, end) - 0.001 + (0.013 + fluff(th, 4)) * Math.pow(Math.sin(Math.PI * lerp(0.06, 0.94, k)), 0.6) }); piping(c, 'trim', tube, (f) => [lerp(arm.m('shoulder', 0.05), end - 0.05 / AL, f), BACK], (th, tt) => sl(th, tt) + 0.0006, 0.0019, 18, 4); });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.36 : 0.46), offset: O, flare: 0.2, pleats: 5, pleatDepth: 0.014, cols: 56, clear: 0.024, crease: 0.01, seat: 0.06, rows: 15, bloom: 0.012, ...OWN_THIGH };
    skirt(c, 'main', shape);
    skirt(c, 'fleece', { ...shape, theta: [W - 0.12, W + 0.12], range: [0, 0.94], extra: 0.007, lip: 0.004, cols: 6 });
    for (const [a, b, ex] of [[0.925, 0.96, 0.008], [0.945, 1, 0.0125]] as const) skirt(c, 'fleece', { ...shape, range: [a, b], extra: ex, lip: 0.007 });
    // seams where one skin is sewn to the next
    for (const a of [0.35, Math.PI - 0.35]) piping(c, 'trim', t, (f) => [lerp(waist + 0.045 / L, t.m('chest', -0.03), f), a], (th, tt) => fit(th, tt) + 0.0006, 0.002, 12, 4);
    skirtLines(c, 'trim', shape, [0.2, Math.PI - 0.2, BACK], [0.12, 0.92], 0.007);
    skirtLines(c, 'ink', shape, pleatLines(shape).filter((a) => near(a, W, 0.3) === 0), [0.2, 0.86]);
    bustLines(c, 'ink', fit, { under: false });
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('waist', 0.1), t.m('waist', 0.06), 1.3, 0.8]]);
    girdleShawl(c, 'sash', 'sash', waist - 0.04 / L, waist + 0.038 / L, O + 0.007, { ...shape, extra: 0.006 }, { knot: FRONT + 0.75, drop: 0.2, fat: 0.0095 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.1)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.006))],
});

registerPart({
  id: 'ridingjacket',
  slot: 'top',
  ...filed('medieval-sail steppe'),
  label: 'Crossed riding jacket',
  about: 'A short close jacket of wool or silk crossed over the breast to the side and edged all round with a woven band, the skirts cut off at the hip so that nothing gets under a saddle, tight sleeves that come down over the backs of the hands, a cord wound round the waist: scouts, thieves of horses, acrobats and boys who win races.',
  walks: ['guard', 'rogue', 'performer', 'traveller', 'labourer', 'townsfolk', 'gentry'],
  tags: ['outer', 'skirted', 'longsleeve'],
  channels: { main: { label: 'Cloth', color: '#7a2c3a' }, trim: APPLIQUE, shirt: { label: 'Shirt', color: '#e9dfc8' }, cord: { label: 'Cord', color: '#e6d3a0' }, knot: { label: 'Buttons', color: '#d9a640', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.002, waist = t.m('waist', -0.03), ease = torsoEase(c), fit: Fit = (th, tt) => O + ease(th, tt), neck = vneck(c, 0.085, 0.55), under = neckline(c, 0.004), W = FRONT - 0.95;
    underBriefs(c, 'main');
    bodice(c, 'shirt', neck(FRONT) - 0.03 / L, under, O - 0.0068, [FRONT - 0.75, FRONT + 0.75], 12, 14);
    c.loft('shirt', t, { from: (th) => under(th) - 0.008 / L, to: t.m('neckBase', 0.022), steps: 4, cols: 40, tear: false, lipEnd: 0.004, offset: (k) => lerp(O - 0.006, 0.008, k) + 0.002 * Math.sin(Math.PI * k) });
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt), undefined, 30);
    collarTrim(c, 'trim', neck, O, 0.026);
    const half = 0.085, slant = lapStrip(c, 'trim', fit, { W, neck, waist, half, from: FRONT - 0.03 });
    // little ball buttons with loops down the edge
    for (const f of [0.28, 0.52, 0.76]) { if (c.ragged && f > 0.6) continue; const tt = lerp(neck(FRONT), waist, f), a = slant(tt) - half - 0.03, p = on(t, tt, a, fit(a, tt) + 0.004); ball(c.m('knot'), facing(p.p, p.n, 0.0066), skinAt(t, tt), { rows: 4, cols: 7 }); piping(c, 'cord', t, (g) => [tt + (0.006 * Math.sin(TAU * g)) / L, a + 0.02 + 0.11 * Math.abs(g - 0.5) * 2], (th, y) => fit(th, y) + 0.0034, 0.0018, 9, 4); }
    const end = arm.m('wrist', 0.012), sl = fitted(c, O - 0.003, { tight: 0.003, slack: 0.005, folds: 0.0035 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    c.sides((side) => { const tube = c.tube('arm', side); band(c, 'trim', tube, end - 0.036 / AL, end + 0.002 / AL, sl(0, end) + 0.0002, 0.0026); const b = arm.m('bicep', 0.02); c.loft('trim', tube, { from: b - 0.012 / AL, to: b + 0.012 / AL, steps: 2, cols: 22, tear: false, lipStart: 0.002, lipEnd: 0.002, offset: (_k, th, tt) => sl(th, tt) + 0.0016 }); });
    bustLines(c, 'ink', fit, { under: false });
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('waist', 0.075), t.m('waist', 0.03), -1.3, -0.85], [t.m('waist', 0.07), t.m('waist', 0.03), 1.3, 0.85]]);
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('waist', 0.08), t.m('waist', 0.035), 1.3, 0.7], [t.m('chest', 0.06), t.m('chest', 0.03), 1.3, 0.8]], {}, BACK);
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.12 : 0.17), offset: O, flare: 0.1, pleats: 4, pleatDepth: 0.008, cols: 52, ...HIP_LENGTH, bloom: 0.008 };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, theta: [W - half, W + half], range: [0, 0.99], extra: 0.0024, lip: 0, cols: 4 });
    skirt(c, 'trim', { ...shape, range: [0.86, 0.985], extra: 0.0022, lip: 0.002 });
    for (const a of [0, Math.PI]) { skirt(c, 'trim', { ...shape, theta: [a - 0.07, a + 0.07], range: [0.42, 0.99], extra: 0.003, lip: 0, cols: 2 }); skirtLines(c, 'ink', { ...shape, extra: 0.003 }, [a], [0.4, 1], 0.008); }
    // the cord: three turns, knotted at the side with its ends hanging
    for (const [i, y] of [-0.012, 0, 0.012].entries()) piping(c, 'cord', t, (f) => [waist + (y + 0.003 * Math.sin(f * TAU + i)) / L, f * TAU], O + 0.004, 0.0058, 44, 6);
    const k = on(t, waist, FRONT + 0.6, O + 0.011), hips = c.rigid('Hips');
    ball(c.m('cord'), facing(k.p, k.n, [0.0135, 0.0125, 0.0095]), hips, { rows: 5, cols: 8 });
    if (!c.torn) for (const [da, len] of [[-0.05, 0.13], [0.07, 0.17]]) sweep(c.m('cord'), [k.p, overSkirts(c, k.p.clone().add(new Vector3(da * -0.2, -len * 0.5, 0)), 0.01), overSkirts(c, k.p.clone().add(new Vector3(da * -0.35, -len, 0)), 0.01)], (f) => 0.0052 + (f > 0.86 ? 0.004 : 0), hips, { cols: 6, caps: true });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.12)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.004))],
});

registerPart({
  id: 'feltvest',
  slot: 'top',
  ...filed('medieval-steam steppe'),
  label: 'Long vest over a gown',
  about: 'A gown of silk or cotton to the ankle with a small standing collar and long close sleeves full at the shoulder, and over it a sleeveless coat to the shin, open down the front, bound along every edge with a broad woven band and with discs of silver sewn down both sides: a married woman, who runs the tent, the herd and most of what is said about both.',
  walks: ['townsfolk', 'gentry', 'labourer', 'learned', 'performer', 'traveller'],
  frame: 'feminine',
  tags: ['outer', 'skirted', 'longsleeve'],
  channels: { main: { label: 'Vest', color: '#2f4f73', kind: 'felt' }, gown: { label: 'Gown', color: '#b5453a' }, trim: APPLIQUE, disc: { label: 'Silver discs', color: SILVER, kind: 'metal' }, coral: { label: 'Coral', color: '#d9532f', kind: 'plastic' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, S = LAYER.top + 0.001, O = LAYER.outer - 0.001, waist = t.m('waist', -0.03), ease = torsoEase(c), fit: Fit = (th, tt) => O + ease(th, tt), low: Fit = (th, tt) => S + 0.7 * ease(th, tt), nk = neckline(c, 0.004);
    underBriefs(c, 'gown');
    bodice(c, 'gown', waist, nk, (_k, th, tt) => low(th, tt));
    c.loft('trim', t, { from: (th) => nk(th) - 0.01 / L, to: t.m('neckBase', 0.03), steps: 5, cols: 40, tear: false, lipEnd: 0.005, offset: (k) => lerp(S, 0.0085, k) + 0.002 * Math.sin(Math.PI * k) });
    strokes(c, 'ink', t, (th, tt) => low(th, tt) + 0.0005, [[waist + 0.02 / L, nk(FRONT) - 0.006 / L, FRONT, FRONT]], { taper: false, width: 0.0022 });
    for (const y of [0.03, 0.075, 0.12]) rivets(c, 'coral', t, nk(FRONT) - y / L, [FRONT], (th, tt) => low(th, tt) + 0.002, 0.0062);
    // the sleeves stand up at the shoulder and are close from the elbow down
    const end = arm.m('wrist', -0.002), base = fitted(c, S, { tight: 0.002, slack: 0.004, folds: 0.0025 }), sl: Fit = (th, tt) => base(th, tt) + 0.02 * smoothstep(arm.m('shoulder', 0.0), arm.m('shoulder', 0.06), tt) * smoothstep(arm.m('elbow', -0.03), arm.m('shoulder', 0.09), tt) * (0.75 + 0.25 * Math.cos(th * 8));
    fittedSleeves(c, 'gown', end, sl, { ink: 'ink', neck: nk });
    c.sides((side) => { const tube = c.tube('arm', side); band(c, 'trim', tube, end - 0.045 / AL, end + 0.002 / AL, sl(0, end) + 0.0002, 0.0026); band(c, 'main', tube, end - 0.056 / AL, end - 0.047 / AL, sl(0, end) + 0.0002, 0.002); });
    const under: SkirtOpts = { top: t.sOf(waist), hem: 0.09, offset: S, flare: 0.22, pleats: 8, pleatDepth: 0.018, cols: 56, clear: 0.018, seat: 0.08, rows: 22, bloom: 0.004, ...OWN_THIGH };
    skirt(c, 'gown', under);
    skirt(c, 'trim', { ...under, range: [0.93, 0.985], extra: 0.0018, lip: 0 });
    skirtLines(c, 'ink', under, pleatLines(under), [0.3, 0.9], 0.008);
    // the vest: cut away round the arms, a hand's breadth open before
    const line = strapLine(c, 0.1, 0.05, 0.022, 1, 0.05), GAP = 0.17, th: [number, number] = [FRONT + GAP, FRONT + TAU - GAP];
    bodice(c, 'main', waist, line, (_k, a, tt) => fit(a, tt), th);
    const cut = line.cut!;
    c.loft('trim', t, { from: (a) => cut.neck(a) - 0.024 / L, to: (a) => cut.neck(a) - 0.001 / L, theta: th, steps: 3, cols: 42, tear: false, lipStart: 0.002, offset: (_k, a, tt) => fit(a, tt) + 0.002 });
    const v: SkirtOpts = { ...under, theta: th, extra: 0.0075 }, V = 0.79;
    // (on the gown's own lines and folds: two skirts of two cuts come through each other in a stride)
    skirt(c, 'main', { ...v, range: [0, V] });
    skirt(c, 'main', { ...v, extra: 0.004, range: [V - 0.02, V], lip: 0 });
    for (const s of [1, -1]) {
      const a = FRONT + s * (GAP + 0.075);
      ridge(c, 'trim', t, waist, cut.neck(a) - 0.004 / L, a, 0.085, (_k, x, tt) => fit(x, tt) + 0.0004, 0.0022, 22);
      skirt(c, 'trim', { ...v, theta: [Math.min(a - 0.085, a + 0.085), Math.max(a - 0.085, a + 0.085)], range: [0, V], extra: 0.0099, lip: 0, cols: 3 });
      for (let i = 0; i < 5; i++) { if (c.ragged && c.rand(i * 2 + (s > 0 ? 1 : 0)) < (c.torn ? 0.6 : 0.3)) continue; const tt = lerp(waist + 0.03 / L, t.m('chest', 0.03), i / 4), b = FRONT + s * (GAP + 0.24), p = on(t, tt, b, fit(b, tt) + 0.003); ball(c.m('disc'), facing(p.p, p.n, [0.0105, 0.0105, 0.0032]), skinAt(t, tt), { rows: 3, cols: 10 }); if (i % 2 === 0) ball(c.m('coral'), facing(p.p.clone().addScaledVector(p.n, 0.003), p.n, [0.0042, 0.0042, 0.003]), skinAt(t, tt), { rows: 3, cols: 6 }); }
    }
    skirt(c, 'trim', { ...v, range: [V - 0.075, V], extra: 0.0099, lip: 0 });
    skirtLines(c, 'ink', v, [FRONT + 1.1, FRONT - 1.1, BACK - 0.5, BACK + 0.5], [0.2, V - 0.09]);
    rims(c, 'trim', cut, (a, tt) => fit(a, tt) + 0.001, 0.0034);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.03)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.01))],
});

// ---- legs and feet --------------------------------------------------------------------------------

const TIED = (c: Ctx) => c.t.legL.m('ankle', -0.022);
registerPart({
  id: 'ridingtrousers',
  slot: 'bottom',
  ...filed('medieval-steam steppe'),
  label: 'Riding trousers faced with hide',
  about: 'Wool trousers easy in the thigh and narrow at the shin, the seat and all the inside of the leg faced with a piece of soft hide where they meet the saddle, tied at the ankle with a cord so that they stay down in the boot: whoever wears them walks badly and does not care.',
  walks: ['guard', 'rogue', 'traveller', 'labourer', 'performer', 'townsfolk', 'gentry', 'learned'],
  tags: ['trousers'],
  channels: { main: { label: 'Wool', color: '#4b4a52' }, hide: { label: 'Hide facing', color: '#9c6b3f', kind: 'leather' }, stitch: { label: 'Stitching & cord', color: '#e0cfa0' }, ink: INK },
  build(c) {
    const B = LAYER.bottom + 0.001, leg = c.t.legL, L = leg.length, top = seat(c, 'main', B), end = TIED(c), knee = leg.m('knee', 0.01), fold = creases(leg, knee, BACK, 0.0035), T = c.t.torso, TL = T.length;
    const off = (sgn: number, th: number, t: number) => B + 0.013 * smoothstep(0.04, 0.3, t) * (1 - smoothstep(leg.m('knee', -0.12), leg.m('knee', 0.1), t)) * (1 - 0.7 * near(th, outer(sgn) + Math.PI, 1.6)) + 0.002 + (t > 0 ? fold(th, t) : 0);
    trouserLegs(c, 'main', (sgn) => (c.torn && sgn < 0 ? leg.m('knee', 0.18) : end), (_k, th, t, sgn) => off(sgn, th, t), 0.005, finer(leg, knee, 28, 0.13));
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), fit: Fit = (th, t) => off(sgn, th, t), inner = outer(sgn) + Math.PI, a = leg.m('hip', 0.02), b = leg.m('knee', 0.14), w = (t: number) => 1.12 - 0.45 * smoothstep(leg.m('knee', -0.16), b, t);
      // the facing runs down the inside to below the knee, wide at the fork and narrow at its end
      c.loft('hide', tube, { from: a, to: b, theta: [-1, 1], cols: 12, rows: finer(leg, knee, 22, 0.13), tear: false, lipEnd: 0.002, warp: (p, _k, x, t) => { const th = inner + x * w(t); tube.surf(t, th, p, _n); p.addScaledVector(_n, fit(th, t) + 0.0016); } });
      for (const s of [1, -1]) piping(c, 'stitch', tube, (f) => { const t = lerp(a + 0.01, b, f); return [t, inner + s * w(t) * 0.93]; }, (th, t) => fit(th, t) + 0.002, 0.0016, 24, 4);
      legLines(c, 'ink', tube, sgn, fit, end, { stack: false });
      if (c.torn && sgn < 0) return;
      for (const h of [0.008, 0.017]) piping(c, 'stitch', tube, (f) => [end - h / L, f * TAU], B + 0.0024, 0.0024, 22, 4);
    });
    // and over the seat
    c.loft('hide', T, { from: 0.01, to: T.m('hips', -0.02), theta: [BACK - 1.0, BACK + 1.0], steps: 6, cols: 16, tear: false, lipEnd: 0.002, offset: () => B + 0.0018 });
    piping(c, 'stitch', T, (f) => [T.m('hips', -0.024), BACK - 0.97 + 1.94 * f], B + 0.0022, 0.0016, 18, 4);
    band(c, 'main', T, top - 0.026 / TL, top + 0.002 / TL, B, 0.0044);
    for (const s of [1, -1]) piping(c, 'stitch', T, (f) => [top - (0.012 + 0.085 * f) / TL, FRONT + s * (0.03 + 0.06 * f)], B + 0.005, 0.0024, 5, 5);
  },
  covers: (c) => { const out: Cover[] = [seatCover(c, c.t.torso.m('belt', 0.035)), { tube: 'legL', from: 0, to: TIED(c) - 0.02 }, { tube: 'legR', from: 0, to: c.torn ? c.t.legL.m('knee', 0.13) : TIED(c) - 0.02 }]; return out; },
});

const FELTBOOT: BootSpec = { off: 0.0105, top: 0.29, topFn: (th) => 0.016 * near(th, FRONT, 1), sole: 0.018, margin: 0.0045, arch: 0.003, toe: 'point', throat: 0.026, fit: SHAFT + 0.002, shaftOff: (k) => SHAFT + 0.004 + 0.008 * (1 - k), crisp: 0.4 };
registerPart({
  id: 'feltboots',
  slot: 'boots',
  ...filed('medieval-machine steppe'),
  label: 'Felt boots with a turned-up toe',
  about: 'Tall stiff boots of leather on a sole of felt two fingers thick, the toe turned up so as not to hurt the earth, or to find the stirrup, depending on who is asked, scrolls cut out of coloured leather and sewn on the leg, and the worked edge of a felt stocking standing out at the top.',
  walks: ['guard', 'rogue', 'performer', 'traveller', 'labourer', 'townsfolk', 'gentry', 'learned'],
  tags: ['tall'],
  channels: { main: { label: 'Leather', color: '#5a3626', kind: 'leather' }, scroll: { label: 'Scrolls', color: '#2f7a5e', kind: 'leather' }, sock: { label: 'Felt stocking', color: '#e6dcc2', kind: 'felt' }, sole: { label: 'Felt sole', color: '#d8cba8', kind: 'felt' }, trim: { ...APPLIQUE, label: 'Stocking edge' } },
  build(c) {
    c.sides((side, sgn) => {
      const s = FELTBOOT, sh = shoe(c, side, sgn, s), { leg } = sh;
      upper(sh, 'main', 30);
      bootSole(sh, 'sole');
      welt(sh, 'scroll', 0.0024);
      shaft(sh, 'main');
      bootCollar(sh, 'scroll', 0.0032, 0.0006, 22);
      // the stocking, standing a finger above the leather
      shaft(sh, 'sock', (k) => -0.002 - 0.003 * k, { from: (th) => leg.m('ankle', -s.top - s.topFn!(th) - 0.036), to: (th) => leg.m('ankle', -s.top - s.topFn!(th) + 0.02), steps: 4, rows: undefined, cols: 24, lipStart: 0.004, tear: false });
      if (!c.ragged) shaft(sh, 'trim', () => -0.0006, { from: (th) => leg.m('ankle', -s.top - s.topFn!(th) - 0.034), to: (th) => leg.m('ankle', -s.top - s.topFn!(th) - 0.012), steps: 2, rows: undefined, cols: 24, lipStart: 0, tear: false });
      // a scroll on either side of the leg and one over the toes: two horns that curl in from a stem
      const horn = (h0: number, a: number) => { for (const e of [1, -1]) shaftSeam(sh, 'scroll', (f) => { const r = 0.03 * (1 - 0.62 * f), q = (225 - 345 * f) * DEG; return [h0 + 0.0212 + r * Math.sin(q), a + e * (0.0212 + r * Math.cos(q)) / 0.052]; }, 0.001, 0.0044, 20); };
      for (const a of [0, Math.PI]) { horn(0.14, a); horn(0.088, a); shaftSeam(sh, 'scroll', (f) => [lerp(0.05, 0.145, f), a], 0.001, 0.0044, 6); }
      for (const e of [1, -1]) seam(sh, 'scroll', (f) => [sh.fz(0.085 + 0.055 * Math.sin(f * Math.PI * 0.8)), (90 + e * 52 * Math.pow(Math.sin(f * Math.PI * 0.72), 0.8)) * DEG], 0.0006, 0.0032, 14);
      // the turned-up nose, sewn on in front of the toes
      const tip = toeTip(sh), tb = c.rigid(side === 'L' ? 'LeftToes' : 'RightToes'), k = sh.ft;
      sweep(c.m('main'), ([[-0.004, -0.036], [0.0, -0.016], [0.009, 0.001], [0.024, 0.009], [0.04, 0.008], [0.05, 0.001]] as const).map(([y, z]) => tip.clone().add(new Vector3(0, y * k, z * k))), (f): [number, number] => [0.0185 * k * (1 - 0.66 * f), 0.0135 * k * (1 - 0.6 * f)], tb, { cols: 9, caps: true, up: X });
      shaftBand(sh, 'scroll', 0.012, 0.034, 0.0006, 0.0026);
      shaftSeam(sh, 'main', (f) => [lerp(s.top - 0.02, 0.04, f), BACK], 0.0006, 0.003, 10);
    });
  },
  covers: (c) => bootCovers(c, { ...FELTBOOT, top: FELTBOOT.top - 0.01 }),
});

// ---- on the head -----------------------------------------------------------------------------------

registerPart({
  id: 'pointedcap',
  slot: 'hat',
  ...filed('medieval-steam steppe'),
  label: 'Pointed cap with a fur brim',
  about: 'A tall cap of quilted silk that goes up to a point with a red knot on it, a brim of dark fur turned up all round and split before and behind, and two red ribbons hanging down the back: a rider in his good clothes.',
  walks: ['gentry', 'traveller', 'guard', 'townsfolk', 'labourer', 'performer', 'rogue', 'learned'],
  channels: { main: { label: 'Silk', color: '#2f5f8a' }, trim: { ...APPLIQUE, label: 'Seams' }, fur: { label: 'Fur', color: '#4a3527', kind: 'fur' }, knot: { label: 'Knot & ribbons', color: '#b8342a' }, ink: INK },
  hat: { hair: 'tuck', line: 0.7 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.04) + 0.002, m = bandFrame(c, line - 0.02, g, { tilt: -6 });
    const soft = (p: Vector3) => { const k = smoothstep(0.16, 0.36, p.y); p.z -= (c.ragged ? 0.38 : 0.05) * k * k; p.y -= (c.ragged ? 0.07 : 0) * k * k; };
    const prof: Profile = [[1.02, -0.006], [1.04, 0.05], [0.99, 0.1], [0.86, 0.146], [0.66, 0.188], [0.45, 0.228], [0.27, 0.268], [0.135, 0.308], [0.05, 0.338], [0, 0.342]];
    lathe(c.m('main'), prof, m, hd, { cols: 36, warp: (p, a) => { const s = 1 - 0.03 * Math.pow(Math.abs(Math.cos(3 * (a - FRONT))), 8) * smoothstep(0.02, 0.09, p.y); p.x *= s, p.z *= s, soft(p); } });
    for (let i = 0; i < 6; i++) { const a = FRONT + (i * TAU) / 6; sweep(c.m('trim'), prof.slice(2, -1).map(([r, y]) => { const q = new Vector3(Math.cos(a) * (r * 0.98 + 0.012), y, Math.sin(a) * (r * 0.98 + 0.012)); soft(q); return q.applyMatrix4(m); }), (f): [number, number] => [0.006 * hs * (1 - 0.5 * f), 0.0026 * hs], hd, { cols: 5, up: new Vector3(-Math.sin(a), 0, Math.cos(a)) }); }
    // the brim: turned up, tallest at the sides, a notch before and behind
    furRoll(c, 'fur', m, [[1.03, -0.03], [1.12, -0.028], [1.19, -0.008], [1.21, 0.022], [1.2, 0.05], [1.15, 0.072], [1.06, 0.076], [1.0, 0.06]]);
    for (const a of [FRONT, BACK]) sweep(c.m('ink'), [-0.03, 0.0, 0.035, 0.07].map((y, i) => new Vector3(Math.cos(a) * [1.13, 1.215, 1.225, 1.17][i], y, Math.sin(a) * [1.13, 1.215, 1.225, 1.17][i]).applyMatrix4(m)), (f) => (0.0022 + 0.0035 * f) * hs, hd, { cols: 5, caps: true });
    const tip = new Vector3(0, 0.344, 0); soft(tip); tip.applyMatrix4(m);
    if (!c.torn) { ball(c.m('knot'), facing(tip.clone().addScaledVector(Y, 0.007 * hs), Y, [0.012 * hs, 0.012 * hs, 0.011 * hs]), hd, { rows: 6, cols: 9 }); sweep(c.m('knot'), spread(0, TAU * (9 / 10), 10).map((a) => tip.clone().add(new Vector3(Math.cos(a) * 0.0105 * hs, 0, Math.sin(a) * 0.0105 * hs))), 0.003 * hs, hd, { closed: true, cols: 5 }); }
    // the ribbons, from under the brim behind
    for (const s of [1, -1]) {
      if (c.torn && s > 0) continue;
      const p0 = new Vector3(s * 0.16, 0.0, -1.18).applyMatrix4(m), len = (c.ragged ? 0.11 : 0.19) * hs, q = (f: number) => new Vector3(p0.x + s * 0.02 * hs * f, p0.y - len * f, p0.z - 0.012 * hs * Math.sin(f * 3));
      sweep(c.m('knot'), [0, 0.25, 0.5, 0.75, 1].map(q), (): [number, number] => [0.0105 * hs, 0.0013 * hs], hd, { cols: 6, caps: true, up: X });
    }
  },
});

registerPart({
  id: 'tallheaddress',
  slot: 'hat',
  ...filed('medieval-renaissance steppe'),
  label: 'Tall headdress',
  about: 'A column of birch bark covered in red silk standing half a yard over a close cap, wider at the top, with strings of pearls and beads wound round it and hanging at both temples, a tuft of feathers above and a silk veil behind: a woman of a great tent. She takes care in doorways.',
  walks: ['gentry', 'performer'],
  frame: 'feminine',
  channels: { main: { label: 'Silk', color: '#b03230' }, trim: APPLIQUE, pearl: { label: 'Pearls', color: '#efe9dc', kind: 'plastic' }, bead: { label: 'Beads', color: '#2f8a86', kind: 'plastic' }, veil: { label: 'Veil', color: '#e6cf9a' }, gold: { label: 'Settings', color: GILT, kind: 'metal' }, plume: { label: 'Feathers', color: '#3a3f5a', kind: 'felt' } },
  hat: { hair: 'hide', line: 0.72, hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.003, lo = line + 0.03;
    dome(c, 'main', lo, g + 0.001, undefined, 36, 12);
    hoop(c, 'trim', lo - 0.004, lo + 0.07, g + 0.0016, 0.0034, 36);
    // the column: it leans back a little, out of round towards the front
    const m = bandFrame(c, line + 0.02, g, { tilt: -9 }), prof: Profile = [[0.8, 0.028], [0.68, 0.06], [0.5, 0.105], [0.43, 0.16], [0.44, 0.23], [0.52, 0.29], [0.6, 0.325], [0.61, 0.333], [0.5, 0.337], [0, 0.337]], P = (r: number, a: number, y: number) => new Vector3(r * Math.cos(a), y, r * Math.sin(a)).applyMatrix4(m), R = (y: number) => { for (let i = 0; i < 7; i++) if (y <= prof[i + 1][1]) return lerp(prof[i][0], prof[i + 1][0], (y - prof[i][1]) / (prof[i + 1][1] - prof[i][1])); return 0.6; };
    lathe(c.m('main'), prof, m, hd, { cols: 28 });
    for (const y of [0.095, 0.21, 0.312]) lathe(c.m('trim'), [[R(y - 0.012) + 0.004, y - 0.013], [R(y - 0.012) + 0.022, y - 0.011], [R(y + 0.012) + 0.022, y + 0.011], [R(y + 0.012) + 0.004, y + 0.013]], m, hd, { cols: 28 });
    let id = 0; const lose = () => c.ragged && c.rand(id++) < (c.torn ? 0.6 : 0.25);
    // pearls in a net round it, a set stone before
    for (let i = 0; i < 14; i++) for (const s of [1, -1]) { const a = (i / 14) * TAU; if (lose()) continue; const y = lerp(0.122, 0.185, (Math.sin(a * 3 * s) + 1) / 2), p = P(R(y) + 0.018, a, y); ball(c.m('pearl'), facing(p, new Vector3(Math.cos(a), 0, Math.sin(a)), 0.0048 * hs), hd, { rows: 4, cols: 6 }); }
    for (const [y, r, ch] of [[0.262, 0.012, 'bead'], [0.154, 0.0095, 'gold']] as const) { const p = P(R(y) + 0.02, FRONT, y), n = new Vector3(0, 0.05, 1).normalize(); ball(c.m('gold'), facing(p, n, [r * 1.35 * hs, r * 1.35 * hs, 0.004 * hs]), hd, { rows: 3, cols: 10 }); ball(c.m(ch), facing(p.clone().addScaledVector(n, 0.003 * hs), n, [r * hs, r * hs, 0.006 * hs]), hd, { rows: 4, cols: 9 }); }
    // the strings before the ears, and a row of pearls over the brow
    for (const th of spread(FRONT - 1.0, FRONT + 1.0, 15)) if (!lose()) { const q = onHead(c, lo - 0.008, th, (g + 0.004) / hs); ball(c.m('pearl'), facing(q.p, q.n, 0.0046 * hs), hd, { rows: 4, cols: 6 }); }
    if (!c.torn) for (const s of [1, -1]) for (const [j, da] of [0, 0.13].entries()) for (let i = 0; i < 9 - j * 2; i++) { const q = onHead(c, lo - 0.05 - 0.052 * i, FRONT + s * (1.02 + da - 0.006 * i), 0.0095); ball(c.m(i % 4 === 3 ? 'gold' : i % 2 ? 'bead' : 'pearl'), facing(q.p, q.n, (i % 4 === 3 ? 0.0072 : 0.0052) * hs), hd, { rows: 4, cols: 7 }); }
    curtain(c, 'veil', { a0: 62, top: 0.84, gapTop: (g - 0.001) / hs, join: 0.6, bottom: (a) => c.d.chestY + (c.torn ? 0.14 : -0.02) + 0.15 * smoothstep(125, 60, a) + (c.ragged ? 0.016 * noise1(a * 0.21) : 0), gap: (a) => (g + 0.003) / hs + 0.012 * smoothstep(62, 120, a) + 0.004 * Math.abs(Math.cos((180 - a) * DEG * 5)), thick: 0.0032, hang: 0.34, rows: 16, cols: 48 });
    if (c.torn) return;
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.2, k = i === 6 ? 0 : 0.18, p = P(k * 0.5, a, 0.333), up = new Vector3(Math.cos(a) * k, 1, Math.sin(a) * k - 0.1).normalize(); sweep(c.m('plume'), [p, p.clone().addScaledVector(up, 0.04 * hs), p.clone().addScaledVector(up, 0.078 * hs).add(new Vector3(Math.cos(a) * 0.012, -0.004, Math.sin(a) * 0.012))], (f): [number, number] => [0.0095 * hs * Math.pow(Math.sin(Math.PI * lerp(0.12, 0.95, f)), 0.7), 0.003 * hs], hd, { cols: 6, caps: true, up: new Vector3(-Math.sin(a), 0, Math.cos(a)) }); }
  },
});

registerPart({
  id: 'plumehelm',
  slot: 'hat',
  ...filed('medieval-renaissance steppe'),
  label: 'Horseman\'s helm with a plume',
  about: 'A helm of eight iron plates riveted to ribs, a small peak over the eyes, a tube at the top with a tail of red horsehair streaming from it, and round the back and the cheeks three rows of laced scales that hang to the collar: heavy horse, a captain of a hundred.',
  walks: ['guard'],
  channels: { main: { label: 'Plates', color: '#7d858c', kind: 'metal' }, trim: { label: 'Ribs & rim', color: GILT, kind: 'metal' }, scale: { label: 'Scales', color: '#8d949a', kind: 'metal' }, lace: { label: 'Lacing', color: '#7a2a26', kind: 'leather' }, plume: { label: 'Horsehair', color: '#b02c24', kind: 'hair' }, ink: INK },
  hat: { hair: 'hide', line: 0.7, hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.002, m = bandFrame(c, line - 0.012, g, { tilt: -3 }), at = (r: number, a: number, y: number) => new Vector3(r * Math.cos(a), y, r * Math.sin(a)).applyMatrix4(m);
    const prof: Profile = [[1.03, -0.004], [1.05, 0.03], [1.03, 0.072], [0.94, 0.112], [0.78, 0.148], [0.56, 0.18], [0.33, 0.206], [0.13, 0.224], [0, 0.228]], dent = (p: Vector3, a: number) => { const w = c.ragged ? near(a, 40 * DEG, 0.6) * smoothstep(0.03, 0.09, p.y) * smoothstep(0.19, 0.12, p.y) : 0, s = 1 - 0.1 * w; p.x *= s, p.z *= s; };
    lathe(c.m('main'), prof, m, hd, { cols: 40, warp: dent });
    for (let i = 0; i < 8; i++) { const a = FRONT + ((i + 0.5) / 8) * TAU, pts = prof.slice(1, -1).map(([r, y]) => { const p = new Vector3((r + 0.014) * Math.cos(a), y, (r + 0.014) * Math.sin(a)); dent(p, a); return p.applyMatrix4(m); }); sweep(c.m('trim'), pts, (f): [number, number] => [0.0092 * hs * (1 - 0.45 * f), 0.0028 * hs], hd, { cols: 5, up: new Vector3(-Math.sin(a), 0, Math.cos(a)) }); for (const j of [1, 3]) ball(c.m('main'), facing(pts[j], new Vector3(Math.cos(a), 0.3, Math.sin(a)).normalize(), 0.0042 * hs), hd, { rows: 3, cols: 6 }); }
    lathe(c.m('trim'), [[1.036, -0.01], [1.07, -0.006], [1.066, 0.026], [1.04, 0.031]], m, hd, { cols: 40 });
    // the peak
    sheet(c.m('trim'), 3, 14, (u, v, out) => { const a = FRONT + (u - 0.5) * 1.5, k = Math.cos((u - 0.5) * Math.PI); out.copy(at(1.05 + 0.2 * v * Math.pow(Math.max(0, k), 0.6), a, 0.006 - 0.028 * v)); }, () => hd, new Vector3(0, 1, 0.3));
    sheet(c.m('trim'), 3, 14, (u, v, out) => { const a = FRONT + (u - 0.5) * 1.5, k = Math.cos((u - 0.5) * Math.PI); out.copy(at(1.05 + 0.2 * v * Math.pow(Math.max(0, k), 0.6), a, 0.0 - 0.028 * v)); }, () => hd, new Vector3(0, -1, -0.3));
    // the tube and what streams from it
    const top = at(0, 0, 0.224), axis = at(0, 0, 0.3).sub(top).normalize();
    lathe(c.m('trim'), [[0.2, 0.216], [0.16, 0.226], [0.07, 0.234], [0.062, 0.275], [0.075, 0.282], [0.05, 0.287], [0, 0.287]], m, hd, { cols: 14 });
    if (!c.torn) {
      const p = top.clone().addScaledVector(axis, 0.058 * hs), N = c.ragged ? 7 : 13;
      for (let i = 0; i < N; i++) {
        const a = i / (N - 1) - 0.5, r = noise1(i * 3.7), V = (x: number, y: number, z: number) => p.clone().add(new Vector3(x, y, z).multiplyScalar(hs));
        sweep(c.m('plume'), [p, V(a * 0.03, 0.03 + 0.012 * r, -0.012), V(a * 0.09, 0.034 + 0.01 * r, -0.05), V(a * 0.14, 0.004 - 0.01 * r, -0.1), V(a * 0.16, -0.06 - 0.02 * r, -0.128 - 0.012 * r), V(a * 0.15, -0.125 - 0.045 * r, -0.128 - 0.02 * r)], (f): [number, number] => [(0.0088 - 0.0068 * f * f) * hs * (0.6 + 0.4 * smoothstep(0, 0.2, f)), 0.0062 * hs * (1 - 0.7 * f)], hd, { cols: 6, caps: true, up: X });
      }
    }
    // scales: three rows, the lowest under the one above, each plate a tongue
    const y0 = c.t.head.sOf(line - 0.02), y1 = c.d.shoulderY + 0.045, A0 = 66;
    for (let r = 2; r >= 0; r--) {
      const h = (y0 - y1) / 3, yt = y0 - r * h + 0.012, tooth = (a: number) => 0.02 * Math.pow(Math.abs(Math.sin((a / 20 + r / 2) * Math.PI)), 0.55) * hs;
      if (c.torn && r === 2) continue;
      curtain(c, 'scale', { a0: A0 + r * 1.5, top: c.t.head.tOf(yt), bottom: (a) => yt - h - 0.006 - tooth(a) + 0.012 * smoothstep(100, 64, a) * r, gap: (a) => (g + 0.003 - 0.0015 * r + 0.008 * smoothstep(80, 140, a) * (r + 1) * 0.5) / hs, thick: 0.0046, hang: 0.24, rows: 4, cols: 118, rigid: r === 0 });
      curtain(c, 'lace', { a0: A0 + r * 1.5, top: c.t.head.tOf(yt - h * 0.45), bottom: () => yt - h * 0.45 - 0.0065, gap: (a) => (g + 0.0046 - 0.0015 * r + 0.008 * smoothstep(80, 140, a) * (r + 1) * 0.5) / hs, thick: 0.002, hang: 0.24, rows: 2, cols: 48, rigid: r === 0 });
    }
  },
});

// ---- hands, neck, belt, shoulders and back ------------------------------------------------------------------

const HAWK = 0.17;
registerPart({
  id: 'hawkglove',
  slot: 'gloves',
  ...filed('medieval-machine steppe | medieval-renaissance europe mideast eastasia'),
  label: 'Falconer\'s glove',
  about: 'One long glove of thick buff leather on the left hand, its wide cuff to the elbow edged with a woven band, a tassel at its point and a ring with two thongs for the bird; the right hand bare but for a strap round the wrist. A hunter with an eagle, a page with a sparrowhawk.',
  walks: ['traveller', 'gentry', 'rogue', 'labourer', 'performer'],
  tags: ['cuffed'],
  channels: { main: { label: 'Leather', color: '#b58a55', kind: 'leather' }, trim: APPLIQUE, thong: { label: 'Thongs & strap', color: '#4a2f1e', kind: 'leather' }, ring: { label: 'Ring', color: SILVER, kind: 'metal' } },
  build(c) {
    c.sides((side, sgn) => {
      const arm = c.tube('arm', side), a = c.t.armL, AL = a.length, wrist = a.m('wrist', 0);
      if (side === 'R') { for (const h of [0.018, 0.027]) piping(c, 'thong', arm, (f) => [wrist - h / AL, f * TAU], 0.0045 + (c.wears('top') ? LAYER.top + 0.004 : 0), 0.0032, 22, 5); return; }
      hand(c, 'main', side, sgn, PALM + 0.002);
      points(c, 'thong', side, PALM + 0.0036);
      const len = c.torn ? HAWK * 0.6 : HAWK, wide = (k: number, th: number) => 0.012 + 0.02 * Math.pow(k, 1.3) + 0.012 * k * near(th, BACK, 1.4) + (c.wears('top') ? 0.008 : 0);
      cuff(c, 'main', side, len, (k, th) => wide(k, th), 0.006);
      const e = wrist - len / AL;
      c.loft('trim', arm, { from: e - 0.001 / AL, to: e + 0.02 / AL, steps: 3, cols: 24, tear: false, lipStart: 0.003, offset: (k, th) => wide(1 - k * 0.12, th) + 0.0022 });
      if (c.ragged) return;
      const p = new Vector3(), n = new Vector3(), tt = e + 0.004 / AL; arm.surf(tt, BACK, p, n); p.addScaledVector(n, wide(1, BACK) + 0.003);
      const sk = skinAt(arm, tt), down = new Vector3(0, -1, 0);
      ball(c.m('thong'), facing(p, n, 0.0062), sk, { rows: 4, cols: 7 });
      for (const x of [-0.006, 0, 0.006]) sweep(c.m('thong'), [p, p.clone().addScaledVector(down, 0.024).addScaledVector(X, x), p.clone().addScaledVector(down, 0.052).addScaledVector(X, x * 1.8)], (f) => 0.0027 + 0.001 * f, sk, { cols: 4, caps: true });
      const q = new Vector3(), qn = new Vector3(), t2 = wrist - 0.05 / AL; arm.surf(t2, FRONT + sgn * 0.6, q, qn); q.addScaledVector(qn, wide(0.3, FRONT) + 0.004);
      sweep(c.m('ring'), spread(0, TAU * 0.9, 10).map((x) => q.clone().add(new Vector3(0.0085 * Math.cos(x), 0.0085 * Math.sin(x) - 0.006, 0))), 0.002, skinAt(arm, t2), { closed: true, cols: 5 });
    });
  },
  covers: (c) => gloveCovers(c, HAWK * 0.55, false).filter((x) => x.tube.endsWith('L')), // (the right hand is bare)
});

registerPart({
  id: 'coralbeads',
  slot: 'neck',
  ...filed('medieval-machine steppe'),
  label: 'Coral beads and a charm box',
  about: 'Three strings of coral with turquoise and amber between, the lowest carrying a small square box of worked silver that holds a prayer nobody has unrolled in a hundred years: a bride\'s share of the herd, in a shape that can be ridden away with.',
  walks: ['gentry', 'performer', 'townsfolk', 'learned', 'labourer'],
  channels: { main: { label: 'Coral', color: '#c9452e', kind: 'plastic' }, blue: { label: 'Turquoise', color: '#3fa39a', kind: 'plastic' }, amber: { label: 'Amber', color: '#d9942e', kind: 'plastic' }, box: { label: 'Silver', color: SILVER, kind: 'metal' }, cord: { label: 'Cord', color: '#4a2f1e' } },
  build(c) {
    const rows = c.torn ? 1 : 3;
    for (let j = 0; j < rows; j++) {
      const l = loop(c, { low: c.d.shoulderY + 0.012 - 0.036 * j, r: 0.0052, heavy: 2, n: 44 + 6 * j }), N = l.pts.length;
      drawLoop(c, 'cord', l, 0.0016, 4);
      for (let i = 0; i < N; i++) {
        const q = l.pts[i], front = Math.abs(((i - l.low + N * 1.5) % N) - N / 2);
        if (front > N * 0.4 || (c.ragged && c.rand(i + j * 50) < 0.25)) continue;
        const big = front % 6 === 3, r = big ? 0.0078 : 0.0056;
        ball(c.m(big ? (j % 2 ? 'amber' : 'blue') : 'main'), facing(q, l.out[i], [r, r, r * 0.9]), hangs(c, q), { rows: 4, cols: 7 });
      }
      if (j === rows - 1 && !c.torn) {
        const p = l.pts[l.low], h = drop(c, p, 0.05, 0.004), side = X, at = (x: number, y: number, o = 0) => p.clone().addScaledVector(h.down, y).addScaledVector(side, x).addScaledVector(h.n, o), sk = hangs(c, p);
        slab(c.m('box'), { p: at(0, 0.028), n: h.n }, h.down.clone().negate(), 0.04, 0.036, 0.011, sk, { square: 0.7, rows: 6, cols: 12 });
        ball(c.m('blue'), facing(at(0, 0.028, 0.006), h.n, [0.0075, 0.0075, 0.004]), sk, { rows: 4, cols: 9 });
        for (const x of [-0.013, 0.013]) for (const y of [0.0165, 0.0395]) ball(c.m('main'), facing(at(x, y, 0.0056), h.n, 0.0032), sk, { rows: 3, cols: 6 });
        for (const x of [-0.012, 0, 0.012]) { const a = at(x, 0.047), b = at(x * 1.15, 0.066); sweep(c.m('box'), [a, b], 0.0011, sk, { cols: 4 }); ball(c.m('box'), facing(b, h.n, [0.0034, 0.0052, 0.0026]), sk, { rows: 3, cols: 6 }); }
      }
    }
  },
});

registerPart({
  id: 'plaquebelt',
  slot: 'belt',
  ...filed('medieval-sail steppe'),
  label: 'Belt with plaques and straps',
  about: 'A leather belt set all round with square gilt plaques and, hanging from it, a row of narrow straps each with a metal tongue at its end, for a knife, a whetstone, a purse: how many straps a man has is how much he matters.',
  walks: ['guard', 'gentry', 'traveller', 'rogue', 'performer'],
  channels: { main: { label: 'Leather', color: '#3a261a', kind: 'leather' }, plaque: { label: 'Plaques & tongues', color: GILT, kind: 'metal' }, stone: { label: 'Stones', color: '#3f8f86', kind: 'plastic' } },
  build(c) {
    const y = c.d.hipY + 0.078, W = 0.036, at = belt(c, 'main', { y, width: W, thick: 0.0052 }), hips = c.rigid('Hips');
    for (let i = 0; i < 14; i++) {
      if (c.ragged && c.rand(i) < (c.torn ? 0.5 : 0.2)) continue;
      const a = at(FRONT + ((i + 0.5) / 14) * TAU, 0.0036), s = hipSkin(c, a.p);
      slab(c.m('plaque'), a, Y, 0.0265, 0.0265, 0.0052, s, { square: 0.75, rows: 5, cols: 10 });
      ball(c.m(i % 2 ? 'stone' : 'plaque'), facing(a.p.clone().addScaledVector(a.n, 0.0026), a.n, [0.0062, 0.0062, 0.0038]), s, { rows: 3, cols: 8 });
    }
    const b = at(FRONT, 0.004);
    slab(c.m('plaque'), b, Y, 0.05, 0.042, 0.0072, hipSkin(c, b.p), { square: 0.6, rows: 6, cols: 14 });
    ball(c.m('stone'), facing(b.p.clone().addScaledVector(b.n, 0.0044), b.n, [0.0105, 0.0085, 0.0042]), hipSkin(c, b.p), { rows: 4, cols: 10 });
    // the straps, a knot of them on each side
    for (const [i, th] of [0.5, 0.78, 1.06, Math.PI - 1.06, Math.PI - 0.78, Math.PI - 0.5, BACK - 0.35, BACK + 0.35].entries()) {
      if (c.torn && i % 2) continue;
      const p = at(th, 0.003, -W * 0.4), len = 0.12 + 0.035 * (i % 3), side = new Vector3().crossVectors(Y, p.n).normalize(), q = [0, 0.3, 0.65, 1].map((f) => (f ? overSkirts(c, p.p.clone().addScaledVector(Y, -len * f), 0.006) : p.p.clone()));
      sweep(c.m('main'), q, (): [number, number] => [0.0068, 0.0018], hips, { cols: 6, caps: true, up: side });
      const e = q[3];
      sweep(c.m('plaque'), [e.clone().addScaledVector(Y, 0.014), e.clone().addScaledVector(Y, 0.002), e.clone().addScaledVector(Y, -0.016)], (f): [number, number] => [0.0088 * (1 - 0.55 * f * f), 0.0032], hips, { cols: 7, caps: true, up: side });
      ball(c.m('plaque'), facing(q[1].clone().addScaledVector(p.n, 0.002), p.n, [0.005, 0.005, 0.0025]), hips, { rows: 3, cols: 7 });
    }
  },
});

registerPart({
  id: 'feltcloak',
  slot: 'cape',
  ...filed('medieval-machine steppe'),
  label: 'Shaggy felt cloak',
  about: 'A cloak of felt a finger thick, black and shaggy outside, stiff enough to stand up by itself, wide at the shoulder and to the shin: it keeps out rain, snow and most arrows, covers the horse as well, and is a tent for one when pegged down.',
  walks: ['labourer', 'traveller', 'guard', 'rogue'],
  channels: { main: { label: 'Felt', color: '#2f2a28', kind: 'fur' }, tuft: { label: 'Shag', color: '#453d38', kind: 'fur' }, lining: { label: 'Inside', color: '#6b6058', kind: 'felt' }, trim: { ...APPLIQUE, label: 'Neck band' }, tie: { label: 'Ties', color: '#8a3b2a', kind: 'leather' } },
  build(c) {
    const d = c.d, k = cloak(c, 'main', 'lining', { hemY: d.ankleY + d.legL * (c.torn ? 0.42 : 0.26), hemW: 0.35, folds: 1, foldDepth: 0.02, lean: 0.05, cols: 28, hemFn: (a) => 1 - 0.012 * noise1(a * 14) - (c.ragged ? 0.05 * noise1(a * 7 + 3) : 0) }), skinOf = capeSkin(c), by = (p: Vector3) => skinOf(p.y), t = c.t.torso;
    // the shag: locks in rows, combed downward
    const R = 9;
    for (let r = 0; r < R; r++) for (let i = 0; i < 15; i++) {
      if (c.ragged && c.rand(r * 20 + i) < 0.22) continue;
      const a = lerp(-0.94, 0.94, (i + (r % 2 ? 0.5 : 0) + 0.4 * noise1(r * 7 + i)) / 15), v = 0.03 + (0.9 * r) / R + 0.03 * noise1(i * 3 + r);
      if (Math.abs(a) > 0.97) continue;
      sweep(c.m('tuft'), [0, 0.5, 1].map((f) => k.point(a + 0.03 * f * Math.sin(i * 2 + r), Math.min(0.992, v + 0.085 * f), -0.0045 - 0.005 * Math.sin(Math.PI * f), new Vector3())), (f): [number, number] => [0.0125 * Math.pow(Math.sin(Math.PI * lerp(0.15, 0.96, f)), 0.8), 0.003], by, { cols: 5, caps: true, up: X });
    }
    c.loft('trim', t, { from: t.m('neckBase', -0.024), to: t.m('neckBase', 0.013), steps: 4, cols: 36, tear: false, warp: (p, f, th, tt) => { k.yoke(tt, th, 0.0024 + 0.0024 * Math.sin(Math.PI * f), p); } });
    const at = k.yoke(k.edge(FRONT) + 0.012 / t.length, FRONT, 0.006, new Vector3()), chest = c.rigid('Chest');
    if (!c.torn) { ball(c.m('tie'), facing(at, Z, [0.0095, 0.0085, 0.007]), chest, { rows: 4, cols: 8 }); for (const s of [1, -1]) { sweep(c.m('tie'), [at, at.clone().add(new Vector3(s * 0.04, 0.012, -0.006))], 0.0036, chest, { cols: 5 }); const e = on(t, t.tOf(at.y - 0.09), FRONT - s * 0.12, k.gap - 0.004).p; sweep(c.m('tie'), [at, at.clone().lerp(e, 0.5).add(new Vector3(0, 0, 0.002)), e], 0.0034, chest, { cols: 5, caps: true }); } }
  },
});

registerPart({
  id: 'horsefiddle',
  slot: 'back',
  ...filed('medieval-machine steppe'),
  label: 'Fiddle with a horse\'s head',
  about: 'A fiddle with a box for a body, two strings of horsehair, a long neck and at the end of it a horse\'s head carved with its mane flying, slung across the back with its bow pushed through the strap: it can do a gallop, a neigh, the wind, and on occasion a tune.',
  walks: ['performer', 'traveller'],
  channels: { main: { label: 'Body', color: '#a8622c', kind: 'plastic' }, face: { label: 'Face', color: '#e0bf85', kind: 'plastic' }, neckwood: { label: 'Neck & head', color: '#5f3a20', kind: 'plastic' }, mane: { label: 'Mane & tuning pegs', color: '#2a2019', kind: 'plastic' }, string: { label: 'Strings', color: '#e9e2d0' }, strap: { label: 'Strap', color: '#8a3b2a', kind: 'leather' }, buckle: { label: 'Buckle', color: SILVER, kind: 'metal' }, ink: INK },
  build(c) {
    const chest = c.rigid('Chest');
    baldric(c, 'strap', 'buckle', 0.017);
    const s = 1.05 * Math.min(1.1, backScale(c)), M = slung(c, 0.03, -0.05, 0).multiply(xf([0, 0, 0], [0, 180 * DEG, 0])).multiply(xf([0, 0, 0], [0, 0, 24 * DEG], s)), P = (x: number, y: number, z = 0) => new Vector3(x, y, z).applyMatrix4(M), up = new Vector3(0, 0, 1).transformDirection(M), rt = new Vector3(1, 0, 0).transformDirection(M);
    // the box: narrow at the top, wide at the foot
    const box = (ch: string, z0: number, z1: number, k: number) => { const w = (v: number) => lerp(0.062, 0.088, v) * k, y = (v: number) => lerp(0.005 - 0.006 * (1 - k) * 10, -0.19 + 0.006 * (1 - k) * 10, v); for (const [zz, dir] of [[z1, 1], [z0, -1]] as const) sheet(c.m(ch), 3, 4, (u, v, out) => out.copy(P((u * 2 - 1) * w(v), y(v), zz)), () => chest, up.clone().multiplyScalar(dir)); for (const e of [1, -1]) sheet(c.m(ch), 3, 2, (u, v, out) => out.copy(P(e * w(v), y(v), lerp(z0, z1, u))), () => chest, rt.clone().multiplyScalar(e)); for (const v of [0, 1]) sheet(c.m(ch), 2, 4, (u, q, out) => out.copy(P((u * 2 - 1) * w(v), y(v), lerp(z0, z1, q))), () => chest, P(0, v ? -1 : 1).sub(P(0, 0)).normalize()); };
    box('main', -0.03, 0.03, 1);
    box('face', 0.028, 0.0325, 0.93);
    for (const e of [1, -1]) sweep(c.m('ink'), [0, 0.25, 0.5, 0.75, 1].map((f) => P(e * (0.036 + 0.008 * Math.sin(f * TAU)), lerp(-0.055, -0.115, f), 0.0332)), 0.0022 * s, chest, { cols: 4, caps: true });
    // neck and head
    sweep(c.m('neckwood'), [P(0, -0.02, 0.012), P(0, 0.12, 0.012), P(0, 0.26, 0.01), P(0, 0.33, 0.006)], (f) => (0.0115 - 0.0015 * f) * s, chest, { cols: 9, caps: true });
    const H = (x: number, y: number, z: number) => P(x, 0.33 + y, 0.006 + z);
    if (!c.torn) {
      sweep(c.m('neckwood'), [H(0, -0.01, 0), H(0, 0.028, -0.004), H(0, 0.056, 0.004), H(0, 0.068, 0.02)], (f): [number, number] => [(0.0105 + 0.002 * Math.sin(Math.PI * f)) * s, (0.017 - 0.002 * f) * s], chest, { cols: 9, caps: true, up: rt });
      sweep(c.m('neckwood'), [H(0, 0.068, 0.008), H(0, 0.062, 0.03), H(0, 0.05, 0.05), H(0, 0.042, 0.062)], (f): [number, number] => [(0.0125 - 0.004 * f) * s, (0.0155 - 0.0065 * f) * s], chest, { cols: 9, caps: true, up: rt });
      for (const e of [1, -1]) { sweep(c.m('neckwood'), [H(e * 0.007, 0.078, 0.01), H(e * 0.0085, 0.098, 0.009)], (f) => 0.0045 * (1 - 0.75 * f) * s, chest, { cols: 6, caps: true }); ball(c.m('mane'), facing(H(e * 0.0125, 0.066, 0.029), rt.clone().multiplyScalar(e), 0.0026 * s), chest, { rows: 3, cols: 6 }); }
      for (let i = 0; i < 7; i++) sweep(c.m('mane'), [H(0, 0.076 - 0.0135 * i, 0.002 - 0.006 * Math.min(1, i / 2)), H(0, 0.076 - 0.0135 * i, -0.018), H(0, 0.066 - 0.0135 * i, -0.031)], (f): [number, number] => [0.0042 * s * (1 - 0.6 * f), 0.0085 * s * (1 - 0.6 * f)], chest, { cols: 6, caps: true, up: rt });
    }
    for (const [y, e] of [[0.285, 1], [0.255, -1]]) { sweep(c.m('mane'), [P(e * 0.006, y, 0.01), P(e * 0.042, y, 0.01)], 0.004 * s, chest, { cols: 6, caps: true }); ball(c.m('mane'), facing(P(e * 0.05, y, 0.01), rt, [0.0085 * s, 0.0085 * s, 0.0115 * s]), chest, { rows: 5, cols: 8 }); }
    // the bridge, the strings and the bow
    sweep(c.m('neckwood'), [P(-0.024, -0.14, 0.039), P(0, -0.138, 0.042), P(0.024, -0.14, 0.039)], (): [number, number] => [0.0035 * s, 0.0075 * s], chest, { cols: 5, caps: true, up });
    for (const [i, e] of [-0.006, 0.006].entries()) if (!(c.ragged && i)) sweep(c.m('string'), [P(e * 0.5, 0.28, 0.022), P(e * 1.4, -0.138, 0.0475), P(e, -0.188, 0.034)], 0.0019 * s, chest, { cols: 4 });
    if (!c.torn) { sweep(c.m('neckwood'), [P(-0.13, 0.13, 0.048), P(-0.05, 0.022, 0.066), P(0.04, -0.1, 0.066), P(0.115, -0.2, 0.05)], 0.0045 * s, chest, { cols: 6, caps: true }); sweep(c.m('string'), [P(-0.118, 0.116, 0.052), P(0.106, -0.187, 0.053)], (): [number, number] => [0.0052 * s, 0.0014 * s], chest, { cols: 5, up }); }
  },
});

registerPart({
  id: 'bowcase',
  slot: 'hip',
  ...filed('ancient-renaissance steppe'),
  label: 'Bow case and quiver',
  about: 'A flat leather case on the left hip with half a short horn bow sticking out of it, strung and ready, its face worked with a running beast, and on the right hip a quiver that opens forward, the arrows feathers uppermost: a rider can loose twelve before the first one lands.',
  walks: ['guard', 'rogue', 'traveller'],
  channels: { strap: { label: 'Belt', color: '#3a261a', kind: 'leather' }, main: { label: 'Case & quiver', color: '#8a3b2a', kind: 'leather' }, trim: { ...APPLIQUE, label: 'Edges' }, metal: { label: 'Fittings', color: GILT, kind: 'metal' }, bow: { label: 'Bow', color: '#6a4426', kind: 'plastic' }, horn: { label: 'Horn & sinew', color: '#2a221e', kind: 'plastic' }, shaft: { label: 'Arrows', color: '#d2b27e', kind: 'plastic' }, feather: { label: 'Feathers', color: '#ece4d2', kind: 'felt' } },
  build(c) {
    const at = hipHang(c, 'strap', 0, 0.012), frame = (th: number, dy: number, lift: number) => { const a = hung(c, at, th, dy, lift), out = a.n.clone().setY(0).normalize(), side = new Vector3().crossVectors(Y, out).normalize(); return { a, out, side }; };
    // a stiff flat thing lies on the skirts as a board would: on their widest point, leaning out with them
    const board = (a: Vector3, out: Vector3, fwd: Vector3, axis: (f: number) => [number, number], w: number) => {
      const need = (f: number) => { let m = 0; for (const e of [-1, 0, 1]) { const [x, y] = axis(f), p = a.clone().addScaledVector(Y, -y).addScaledVector(fwd, x + e * w), q = overSkirts(c, p.clone(), 0.02); m = Math.max(m, q.sub(p).dot(out)); } return m; }, b0 = need(0);
      let slope = 0; for (const f of [0.25, 0.5, 0.75, 1]) slope = Math.max(slope, (need(f) - b0) / f);
      const [, y0] = axis(0), [, y1] = axis(1);
      return (x: number, y: number, o = 0) => a.clone().addScaledVector(Y, -y).addScaledVector(fwd, x).addScaledVector(out, o + b0 + slope * Math.max(0, (y - y0) / (y1 - y0)));
    };
    // ---- the case: (x forward along the hip, y down)
    {
      const th = 12 * DEG, { a, out, side } = frame(th, -0.03, 0.016), sk = c.rigid('LeftHipGear'), fwd = side.z > 0 ? side : side.clone().negate();
      const axis = (f: number): [number, number] => [lerp(0.045, -0.12, f), lerp(-0.05, 0.33, f)], P = board(a.p, out, fwd, axis, 0.045), w = (f: number) => lerp(0.066, 0.036, Math.pow(f, 0.8)), dir = new Vector3().addScaledVector(fwd, 0.92).addScaledVector(Y, -0.38).normalize();
      const fs = spread(0, 1, 9);
      sweep(c.m('main'), fs.map((f) => P(...axis(f), 0.004)), (f): [number, number] => [w(f), 0.0105 * (1 - 0.35 * f)], sk, { cols: 14, caps: true, up: dir });
      for (const f of [0.02, 0.3, 0.97]) sweep(c.m('trim'), [f - 0.02, f + 0.02].map((q) => P(...axis(q), 0.004)), (): [number, number] => [w(f) + 0.0022, 0.0128 * (1 - 0.35 * f)], sk, { cols: 14, up: dir });
      // the beast on its face: a curved back, four legs, a tail
      if (!c.ragged) { const Q = (u: number, v: number) => { const [x, y] = axis(v), q = P(x, y, 0.0148 - 0.003 * v); return q.addScaledVector(dir, u * w(v)); }, line = (pts: [number, number][], r = 0.0024) => sweep(c.m('trim'), pts.map(([u, v]) => Q(u, v)), r, sk, { cols: 5, caps: true }); line([[0.62, 0.36], [0.5, 0.44], [0.1, 0.47], [-0.3, 0.52], [-0.55, 0.48]], 0.0036); for (const u of [0.4, 0.22, -0.2, -0.38]) line([[u, 0.46], [u + 0.12, 0.53], [u + 0.02, 0.59]]); line([[-0.55, 0.48], [-0.7, 0.54], [-0.6, 0.6]]); line([[0.62, 0.36], [0.72, 0.4], [0.6, 0.43]]); }
      // the bow: its upper half, bending back and then forward again to the nock
      if (!c.torn) { const bow: [number, number][] = [[0.02, 0.06], [0.055, -0.05], [0.085, -0.12], [0.095, -0.19], [0.085, -0.245], [0.1, -0.29], [0.13, -0.315]]; sweep(c.m('bow'), bow.map(([x, y]) => P(x, y, 0.004)), (f): [number, number] => [0.0105 * (1 - 0.45 * f), 0.0062 * (1 - 0.3 * f)], sk, { cols: 7, caps: true, up: out }); sweep(c.m('horn'), bow.slice(1).map(([x, y]) => P(x + 0.0052, y, 0.004)), (f) => 0.0038 * (1 - 0.3 * f), sk, { cols: 5, caps: true }); sweep(c.m('horn'), [P(0.11, -0.3, 0.004), P(0.142, -0.32, 0.004)], (f) => 0.0056 * (1 - 0.4 * f), sk, { cols: 6, caps: true }); sweep(c.m('feather'), [P(0.124, -0.306, 0.004), P(0.075, -0.16, 0.007), P(0.028, -0.03, 0.006)], 0.0016, sk, { cols: 4 }); }
      for (const f of [0.06, 0.34]) { const p = P(axis(f)[0] - 0.02, axis(f)[1] - 0.012, 0.012); ball(c.m('metal'), facing(p, out, [0.0068, 0.0068, 0.004]), sk, { rows: 4, cols: 8 }); sweep(c.m('strap'), [p, at(th + (f < 0.2 ? 0.14 : -0.2), 0.004).p], (): [number, number] => [0.0062, 0.0018], sk, { cols: 5, up: fwd }); }
    }
    // ---- the quiver
    {
      const th = Math.PI - 14 * DEG, { a, out, side } = frame(th, -0.03, 0.02), sk = c.rigid('RightHipGear'), fwd = side.z > 0 ? side : side.clone().negate(), axis = (f: number): [number, number] => [lerp(0.05, -0.1, f), lerp(-0.03, 0.31, f)], P = board(a.p, out, fwd, axis, 0.035), dir = new Vector3().addScaledVector(fwd, 0.92).addScaledVector(Y, -0.38).normalize();
      sweep(c.m('main'), spread(0, 1, 8).map((f) => P(...axis(f), 0.004)), (f): [number, number] => [lerp(0.034, 0.044, f), 0.0185], sk, { cols: 12, caps: true, up: dir });
      for (const f of [0.03, 0.5, 0.96]) sweep(c.m('trim'), [f - 0.022, f + 0.022].map((q) => P(...axis(q), 0.004)), (): [number, number] => [lerp(0.034, 0.044, f) + 0.0024, 0.0208], sk, { cols: 12, up: dir });
      for (let i = 0; i < 7; i++) {
        if (c.ragged && i % 2) continue;
        const u = (i / 6 - 0.5) * 0.05, o = 0.004 + 0.009 * ((i % 2) - 0.5) * 2, A = (y: number) => P(0.05 - 0.44 * (y + 0.03), y, o).addScaledVector(dir, u), tip = -0.125 - 0.014 * ((i * 2) % 3);
        sweep(c.m('shaft'), [A(0.02), A(tip)], 0.0025, sk, { cols: 5, caps: true });
        for (const e of [0, 1, 2]) { const an = (e / 3) * TAU + i, n = new Vector3().addScaledVector(out, Math.cos(an)).addScaledVector(dir, Math.sin(an)); sweep(c.m('feather'), [A(tip + 0.052).addScaledVector(n, 0.004), A(tip + 0.022).addScaledVector(n, 0.0056), A(tip + 0.01).addScaledVector(n, 0.0044)], (f): [number, number] => [0.0052 * Math.sin(Math.PI * lerp(0.2, 0.9, f)), 0.0009], sk, { cols: 4, caps: true, up: n }); }
      }
      for (const f of [0.08, 0.4]) { const p = P(axis(f)[0] - 0.012, axis(f)[1] - 0.01, 0.024); ball(c.m('metal'), facing(p, out, [0.0068, 0.0068, 0.004]), sk, { rows: 4, cols: 8 }); sweep(c.m('strap'), [p, at(th - (f < 0.2 ? 0.14 : -0.2), 0.004).p], (): [number, number] => [0.0062, 0.0018], sk, { cols: 5, up: fwd }); }
    }
    hanger(c, 'strap', at, 20 * DEG, 0.01);
  },
});

/** Riders of the steppe. (The herder and the lancer are in `nations.ts`.) */
export const STEPPE_PRESETS: Record<string, FlexoidConfig> = {
  // has a hundred riders and a mother who still tells them what to wear
  Hundredcaptain: {
    features: 'broad',
    build: 'athletic',
    body: { height: 1.8, shoulders: 1.08 },
    colors: { skin: '#c18a5c', hair: '#17110d', eyes: '#2e2018' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'plaits', beard: { id: 'moustache', colors: { main: '#17110d' } }, hat: 'plumehelm', top: 'lamellar', bottom: { id: 'ridingtrousers', colors: { main: '#5a2a26' } }, boots: { id: 'feltboots', colors: { main: '#2e2420', scroll: '#a5342a' } }, belt: 'plaquebelt', hip: 'bowcase' },
  },
  // the eagle weighs as much as a lamb and is let go in its tenth spring
  Eaglehunter: {
    features: 'hawk',
    age: 'elder',
    build: 'average',
    body: { height: 1.72 },
    colors: { skin: '#b97f54', hair: '#cfcac0', eyes: '#3a2a1c' },
    face: { brows: 'thin', eyes: 'narrow', mouth: 'smile', lines: 'heavy' },
    parts: { hair: 'short', beard: 'goatee', hat: { id: 'pointedcap', colors: { main: '#8a2f2a', fur: '#b5733a' } }, top: 'sheepcoat', bottom: 'ridingtrousers', boots: 'feltboots', gloves: 'hawkglove', belt: 'plaquebelt' },
  },
  // knows four hundred songs, three hundred and ninety of them about a horse
  Horsefiddler: {
    features: 'round',
    build: 'average',
    body: { height: 1.7 },
    colors: { skin: '#c48f62', hair: '#17110d', eyes: '#2e2018' },
    face: { brows: 'soft', mouth: 'smile' },
    parts: { hair: 'long', hat: 'pointedcap', top: { id: 'ridingjacket', colors: { main: '#2f5f8a', cord: '#c4622a' } }, bottom: { id: 'ridingtrousers', colors: { main: '#6a5a44' } }, boots: 'feltboots', back: 'horsefiddle' },
  },
  // eleven tents, four thousand sheep, one doorway high enough
  Tentmistress: {
    features: 'heart',
    build: 'average',
    frame: 'feminine',
    body: { height: 1.68 },
    colors: { skin: '#c9966a', hair: '#17110d', eyes: '#2e2018', mouth: '#a5483e' },
    face: { brows: 'thin', mouth: 'neutral', lashes: 'full' },
    parts: { hair: 'bun', hat: 'tallheaddress', top: 'feltvest', bottom: 'briefs', boots: 'feltboots', neck: 'coralbeads' },
  },
};
