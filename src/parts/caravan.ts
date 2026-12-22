import { Matrix4, Vector3 } from 'three';
import { Skin } from '../core/bones';
import { sweep } from '../core/builder';
import { DEG, lerp, noise1, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { Cover, Ctx, registerPart } from './types';
import { BACK, band, creases, finer, FRONT, hemmedIn, HIP_LENGTH, INK, LAYER, near, OWN_THIGH, piping, pleatLines, ridge, rivets, seat, seatCover, skinAt, skirt, skirtLines, SkirtOpts, spread, strokes, torsoEase, torsoStrokes, trouserLegs, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bodyLines, bustLines, collarTrim, Fit, fitted, fittedSleeves, Line, neckline, strapLine, torsoCover, vneck } from './tops';
import { legLines, outer } from './bottoms';
import { bootCovers, BootSpec, collar as bootCollar, onShaft, seam, SHAFT, shaft, shaftBand, shaftSeam, Shoe, shoe, sideBone, sole as bootSole, upper, welt } from './boots';
import { bandFrame, dome, gapOf, hoop, lineOf } from './hats';
import { curtain, noseAt, onHead } from './hair';
import { backScale, baldric, stand as backStand } from './back';
import { capeSkin, cloak } from './capes';
import { hipSkin, on } from './gear';
import { hanger, hipHang, hung, onSkirt, overSkirts } from './historic';
import { filed } from './worlds';

/**
 * The cities at the edge of the desert and the roads between them: the bazaar, the coffee house, the caravanserai, the
 * walls and the riders outside them. Cloth is wide and hangs from the shoulder or the girdle; stripes run down it, gold
 * thread and coins are sewn on it, and shoes turn up at the toe. (The long robe, the kaftan, the full trousers and the
 * head cloth are in `nations.ts`, the turban and the veil in `historic.ts`.)
 */

const _q = new Vector3();
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
export const BRASS = '#c9a14a', STEEL = '#8b939b';
const EMBROIDERY = { label: 'Embroidery', color: '#dca24a', kind: 'braid' } as const;

/** `n` places round the hips from the angle `from` on, evenly by length and not by angle (the body is flat before and behind: equal angles are far apart there), each with the angle it takes up. */
export function roundHips(c: Ctx, from: number, n: number): { a: number; w: number }[] {
  const N = 240, t = c.t.torso, hips = t.m('hips'), run = [0], p = t.pos(hips, from, new Vector3());
  for (let i = 1; i <= N; i++) { t.pos(hips, from + (i / N) * TAU, _q); run.push(run[i - 1] + _q.distanceTo(p) + 0.0004), p.copy(_q); }
  const at = (f: number) => { let i = 0; while (i < N - 1 && run[i + 1] < f * run[N]) i++; return from + ((i + (f * run[N] - run[i]) / (run[i + 1] - run[i])) / N) * TAU; };
  return spread(0, n - 1, n).map((i) => { const a0 = at(i / n), a1 = at((i + 1) / n); return { a: (a0 + a1) / 2, w: a1 - a0 }; });
}

/** Stripes woven down the length of a garment: on the body from the waist to its neckline, on down the skirt, and along both sleeves to `end`. */
export function stripesDown(c: Ctx, channel: string, o: { fit: Fit; neck: Line; waist: number; shape: SkirtOpts; at: { a: number; w: number }[]; sleeve?: Fit; end?: number; along?: number[]; hem?: number }): void {
  const t = c.t.torso, L = t.length;
  for (const { a, w } of o.at) {
    const half = w * 0.17;
    ridge(c, channel, t, o.waist, o.neck(a) - 0.004 / L, a, half, (_k, th, tt) => o.fit(th, tt) + 0.0005, 0.0007, 26);
    skirt(c, channel, { ...o.shape, theta: [a - half, a + half], range: [0.01, o.hem ?? 0.99], extra: (o.shape.extra ?? 0) + 0.0013, lip: 0, cols: 2 });
  }
  const { sleeve, end } = o;
  if (sleeve && end !== undefined) c.sides((side) => { for (const a of o.along ?? spread(0, TAU * (5 / 6), 6)) c.loft(channel, c.tube('arm', side), { from: c.t.armL.m('shoulder', 0.045), to: end - 0.004 / c.t.armL.length, theta: [a - 0.16, a + 0.16], cols: 2, rows: finer(c.t.armL, c.t.armL.m('elbow'), 24), offset: (_k, th, tt) => sleeve(th, tt) + 0.0011 }); });
}

/** A sleeve wide in the forearm and gathered at the wrist, hanging more below the arm than it stands above it. */
export function gathered(c: Ctx, base: number, end: number, full: number, folds = 7): Fit {
  const arm = c.t.armL, AL = arm.length, s0 = arm.m('shoulder', 0.04), e = arm.m('elbow');
  return (th, tt) => base + full * smoothstep(s0, e, tt) * (1 - 0.94 * smoothstep(end - 0.06 / AL, end - 0.012 / AL, tt)) * (0.42 + 0.58 * near(th, BACK, 1.9)) * (0.86 + 0.14 * Math.sin(th * folds + tt * 9));
}

/** A shawl folded and wound round the waist: a thick soft roll with the lines of its folds, and an end that hangs with a fringe. */
export function girdleShawl(c: Ctx, channel: string, fringe: string, lo: number, hi: number, off: number, shape: SkirtOpts, o: { knot?: number; drop?: number; fat?: number } = {}): void {
  const t = c.t.torso, L = t.length, fat = o.fat ?? 0.0085, th = o.knot ?? FRONT - 0.5, over = (tt: number) => off + fat * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (tt - lo) / (hi - lo))))));
  c.loft(channel, t, { from: lo, to: hi, steps: 6, cols: 48, offset: (_k, a, tt) => over(tt) + 0.0012 * Math.sin(a * 3 + tt * 60) });
  for (const [f0, f1, a0, a1] of [[0.3, 0.42, 0.2, 2.6], [0.68, 0.56, 0.9, 3.4], [0.34, 0.5, 3.3, 5.7], [0.72, 0.6, 4.1, 6.4]]) strokes(c, 'ink', t, (_a, tt) => over(tt) + 0.0014, [[lerp(lo, hi, f0), lerp(lo, hi, f1), a0, a1]], { width: 0.0019, n: 14 });
  if (c.torn) return;
  const mid = (lo + hi) / 2, k = on(t, mid, th, over(mid) + 0.002), sk = hipSkin(c, k.p), drop = o.drop ?? 0.2;
  ball(c.m(channel), facing(k.p, k.n, [0.018, (hi - lo) * L * 0.42, 0.011]), sk, { rows: 6, cols: 10 });
  const y = k.p.y, len = Math.min(0.92, (drop + (hi - lo) * L * 0.5) / (shape.top - shape.hem));
  for (const [da, f] of [[-0.05, 1], [0.12, 0.78]]) {
    skirt(c, channel, { ...shape, theta: [th + da - 0.07, th + da + 0.07], range: [0.01, len * f], extra: (shape.extra ?? 0) + 0.0058 + (da > 0 ? 0.002 : 0), lip: 0.002, cols: 4 });
    if (c.ragged) continue;
    const yh = shape.top - (shape.top - shape.hem) * len * f;
    for (const x of [-0.055, -0.02, 0.015, 0.05]) { const a = onSkirt(c, shape, th + da + x, yh + 0.004, 0.006).p, b = onSkirt(c, shape, th + da + x * 1.2, yh - 0.028, 0.006).p; if (b.y < y) sweep(c.m(fringe), [a, a.clone().lerp(b, 0.5), b], (q) => 0.0021 + 0.0012 * q, c.rigid('Hips'), { cols: 4, caps: true }); }
  }
}

/** A coin sewn on by its edge, hanging flat. */
function coin(c: Ctx, channel: string, p: Vector3, n: Vector3, r: number, s: Skin): void {
  ball(c.m(channel), facing(p, n, [r, r, r * 0.2]), s, { rows: 3, cols: 8 });
}

registerPart({
  id: 'mirrormail',
  slot: 'top',
  ...filed('medieval-sail mideast'),
  label: 'Mail and plate coat',
  about: 'A shirt of mail to the hip with rows of small steel plates let into it over the belly and the back and a round polished disc on the breast, worn over a long quilted coat whose sleeves and skirts show, a bright shawl wound round the waist: a rider of the city guard, a captain who takes caravans across, somebody\'s bodyguard.',
  walks: ['guard'],
  tags: ['outer', 'skirted', 'ease', 'longsleeve', 'thicksleeves'],
  channels: { mail: { label: 'Mail', color: '#8d949c', kind: 'mail' }, plate: { label: 'Plates & disc', color: '#aeb4b8', kind: 'metal' }, gilt: { label: 'Rims & boss', color: BRASS, kind: 'metal' }, under: { label: 'Quilted coat', color: '#7a2f3a' }, sash: { label: 'Shawl', color: '#d9a23a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.002, waist = t.m('waist', -0.03), ease = torsoEase(c), fit: Fit = (th, tt) => O + ease(th, tt), neck = neckline(c, 0.004);
    underBriefs(c, 'under');
    bodice(c, 'mail', waist, neck, (_k, th, tt) => fit(th, tt));
    // the coat under it: a standing collar, long sleeves quilted along the arm, skirts to the knee
    c.loft('under', 'torso', { from: (th) => neck(th) - 0.012 / L, to: t.m('neckBase', 0.034), theta: [FRONT + 0.16, FRONT + TAU - 0.16], steps: 5, lipEnd: 0.006, offset: (k) => lerp(O - 0.001, 0.012, k) + 0.003 * Math.sin(Math.PI * k) });
    const end = arm.m('elbow', -0.02), wrist = arm.m('wrist', -0.01), ml = fitted(c, O - 0.002, { tight: 0.002, slack: 0 }), us = fitted(c, LAYER.top - 0.002, { tight: 0.002, slack: 0.005, folds: 0.003 });
    fittedSleeves(c, 'mail', end, ml, { neck, lip: 0.008 });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      c.loft('under', tube, { from: end - 0.04 / AL, to: wrist, offset: (_k, th, tt) => us(th, tt), lipEnd: 0.006, rows: finer(arm, arm.m('elbow'), 24) });
      strokes(c, 'ink', tube, (th, tt) => us(th, tt) + 0.0005, spread(0, 300 * DEG, 6).map((a): [number, number, number, number] => [end + 0.012 / AL, wrist - 0.03 / AL, a, a]), { taper: false, width: 0.0016, n: 10 });
      if (!c.ragged) for (const h of [0, 0.02]) band(c, 'gilt', tube, wrist - (0.012 + h) / AL, wrist - (0.004 + h) / AL, us(0, wrist) + 0.0004, 0.002);
    });
    const coat: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - 0.44, offset: O - 0.004, flare: 0.15, pleats: 8, pleatDepth: 0.014, cols: 56, ...HIP_LENGTH, bloom: 0.006 };
    skirt(c, 'under', coat);
    skirtLines(c, 'ink', coat, pleatLines(coat), [0.5, 0.93], 0.004);
    if (!c.ragged) skirt(c, 'gilt', { ...coat, range: [0.95, 0.985], extra: 0.0018, lip: 0 });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - 0.165, offset: O, flare: 0.06, cols: 48, ...HIP_LENGTH, bloom: 0.011, rows: 12, extra: 0.004, hemFn: (th) => 0.024 * Math.abs((((th * 10) / TAU) % 1) * 2 - 1) };
    skirt(c, 'mail', shape);
    // plates let into the mail: three columns before, two behind, each lapping over the one under it
    const lo = waist + 0.052 / L, hi = t.m('chest', -0.035), R = 5;
    for (const [mid, cols] of [[FRONT, [-0.42, 0, 0.42]], [BACK, [-0.27, 0.27]]] as [number, number[]][]) for (const x of cols) for (let i = 0; i < R; i++) {
      if (c.ragged && c.rand(i * 7 + Math.round((x + mid) * 20)) < (c.torn ? 0.45 : 0.2)) continue;
      const a = lerp(lo, hi, i / R), b = lerp(lo, hi, (i + 1.12) / R), w = mid === BACK ? 0.235 : 0.185;
      c.loft('plate', t, { from: a, to: b, theta: [mid + x - w, mid + x + w], steps: 3, cols: 5, lipStart: 0.004, tear: false, offset: (k, th, tt) => fit(th, tt) + 0.0018 + 0.0042 * (1 - k) - 0.0024 * Math.pow(Math.abs(th - mid - x) / w, 3) });
    }
    // the disc on the breast: a rim, a ring of studs and a boss
    const at = on(t, t.m('chest', 0.035), FRONT, fit(FRONT, t.m('chest', 0.035)) + 0.004), sk = c.rigid('Chest'), m = facing(at.p, at.n), P = (r: number, a: number, z: number) => new Vector3(r * Math.cos(a), r * Math.sin(a), z).applyMatrix4(m), k = Math.min(1.12, Math.max(0.86, c.t.torso.ring(c.t.torso.m('chest')).r[0] / 0.17));
    ball(c.m('plate'), facing(at.p, at.n, [0.056 * k, 0.056 * k, 0.017]), sk, { rows: 8, cols: 22 });
    sweep(c.m('gilt'), spread(0, TAU * (23 / 24), 24).map((a) => P(0.0555 * k, a, 0.002)), 0.0046, sk, { closed: true, cols: 6 });
    ball(c.m('gilt'), facing(P(0, 0, 0.0145), at.n, [0.0145, 0.0145, 0.0095]), sk, { rows: 5, cols: 12 });
    for (const a of spread(0, TAU * (7 / 8), 8)) ball(c.m('gilt'), facing(P(0.036 * k, a, 0.0125), at.n, 0.0042), sk, { rows: 3, cols: 6 });
    if (!c.torn) for (const s of [1, -1]) piping(c, 'gilt', t, (f) => [lerp(t.m('chest', 0.07), neck(FRONT - s * 0.9) - 0.012 / L, f), FRONT - s * lerp(0.2, 0.85, f)], (th, tt) => fit(th, tt) + 0.003, 0.0034, 10, 5);
    girdleShawl(c, 'sash', 'sash', waist - 0.034 / L, waist + 0.034 / L, O + 0.004, { ...coat, offset: O, bloom: 0.011, extra: 0.0055 }, { knot: FRONT - 0.6, drop: 0.19 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.03)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.01))],
});

registerPart({
  id: 'coindress',
  slot: 'top',
  ...filed('medieval-sail mideast'),
  label: 'Dancer\'s dress with coins',
  about: 'A close bodice of bright cloth with coins sewn along its edge, over a thin blouse with wide sleeves gathered at the wrist, a very full skirt to the ankle with bands of gold thread, and round the hips a scarf knotted at one side with coins all along its hem that ring at every step: a dancer in a palace, at a wedding or in the yard of an inn.',
  walks: ['performer', 'townsfolk'],
  frame: 'feminine',
  tags: ['skirted', 'sleeves', 'lowneck'],
  channels: { main: { label: 'Bodice', color: '#a3263c' }, skirt: { label: 'Skirt', color: '#c24a2e' }, blouse: { label: 'Blouse', color: '#f0e2c4' }, scarf: { label: 'Hip scarf', color: '#2f6f74' }, trim: EMBROIDERY, coins: { label: 'Coins', color: '#e0b34c', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, S = LAYER.top - 0.0035, O = LAYER.top + 0.001, waist = t.m('waist', -0.04), fit: Fit = () => O, neck = neckline(c, 0.05);
    underBriefs(c, 'skirt');
    // the blouse: a drawn-up round neck, sleeves full to the wrist
    const end = arm.m('wrist', -0.018), sl = gathered(c, S, end, 0.03);
    bodice(c, 'blouse', t.m('chest', -0.1), neck, S, undefined, 20);
    piping(c, 'trim', t, (f) => [neck(f * TAU) - 0.002 / L, f * TAU], S + 0.001, 0.0036, 48, 4);
    fittedSleeves(c, 'blouse', end, sl, { neck });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      strokes(c, 'ink', tube, (th, tt) => sl(th, tt) + 0.0004, spread(20 * DEG, 340 * DEG, 7).map((a, i): [number, number, number, number] => [end - (0.1 + 0.03 * (i % 3)) / AL, end - 0.02 / AL, a, a]), { width: 0.0017 });
      if (!c.torn) band(c, 'trim', tube, end - 0.022 / AL, end + 0.002 / AL, S + 0.001, 0.0026);
    });
    // the bodice, cut low and straight, held by two bands over the shoulders
    const line = strapLine(c, 0.115, 0.105, 0.07, 1, 0.03), cut = line.cut!;
    bodice(c, 'main', waist, line, O);
    collarTrim(c, 'trim', line, O, 0.018);
    bustLines(c, 'ink', fit, {});
    for (const s of [1, -1]) strokes(c, 'ink', t, O + 0.0005, [[waist + 0.012 / L, t.m('chest', -0.03), FRONT - s * 0.5, FRONT - s * 0.62], [waist + 0.012 / L, t.m('chest', -0.06), FRONT - s * 1.25, FRONT - s * 1.2]], { taper: false, width: 0.0017 });
    const lose = (i: number) => c.ragged && c.rand(i) < (c.torn ? 0.6 : 0.3);
    let id = 0;
    for (const [n, w, drop, r] of [[11, 0.72, 0.03, 0.0098], [8, 0.52, 0.047, 0.0088]]) for (const th of spread(FRONT - w, FRONT + w, n)) {
      if (lose(id++)) continue;
      const tt = cut.neck(th) - drop / L, at = on(t, tt, th, O + 0.0042);
      coin(c, 'coins', at.p, at.n, r, skinAt(t, tt));
    }
    // the skirt, with two bands of gold thread; the scarf over it, longest at the left hip
    const shape: SkirtOpts = { top: t.sOf(waist), hem: 0.07, offset: O - 0.002, flare: 0.42, pleats: 13, pleatDepth: 0.024, cols: 78, clear: 0.02, seat: 0.08, rows: 24, bloom: 0.004, ...OWN_THIGH };
    skirt(c, 'skirt', shape);
    skirt(c, 'trim', { ...shape, range: [0.935, 0.985], extra: 0.002, lip: 0.003 });
    skirt(c, 'trim', { ...shape, range: [0.82, 0.845], extra: 0.0018, lip: 0 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.3, 0.8]);
    const KN = 0.35, H = 0.2, low = (th: number) => 0.052 + 0.07 * near(th, KN, 1.2) + 0.045 * near(th, KN + Math.PI, 1.5), wrap: SkirtOpts = { ...shape, hem: shape.top - H, flare: shape.flare * (H / (shape.top - shape.hem)), pleats: 6, pleatDepth: 0.004, extra: 0.0065, hemFn: (th) => 0.055 + low(th) - H, rows: 10, cols: 60 };
    skirt(c, 'scarf', wrap);
    band(c, 'scarf', t, waist - 0.014 / L, waist + 0.014 / L, O + 0.0035, 0.007, { cols: 48 });
    for (const a of [KN + 0.7, KN + 1.3, KN - 0.7, KN - 1.3, KN + 2.2]) skirtLines(c, 'ink', { ...wrap, extra: 0.0068 }, [a], [0.15, 0.8], 0.006);
    const kp = on(t, waist, KN, O + 0.012), hips = c.rigid('Hips');
    ball(c.m('scarf'), facing(kp.p, kp.n, [0.021, 0.017, 0.013]), hips, { rows: 5, cols: 9 });
    if (!c.torn) for (const [da, len] of [[-0.09, 0.15], [0.08, 0.19]]) sweep(c.m('scarf'), [kp.p, onSkirt(c, wrap, KN + da, kp.p.y - 0.05, 0.012).p, onSkirt(c, shape, KN + da * 1.6, kp.p.y - len, 0.013).p], (f): [number, number] => [0.011 + 0.012 * f, 0.0032], hips, { cols: 6, caps: true, up: Z });
    // the coins along its hem
    const n = 44;
    for (let i = 0; i < n; i++) {
      if (lose(100 + i)) continue;
      const th = (i / n) * TAU, y = shape.top - 0.055 - low(th) - 0.004, p = onSkirt(c, wrap, th, y, 0.0045);
      coin(c, 'coins', p.p, p.n, 0.0098, hipSkin(c, p.p));
    }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.04), c.t.torso.m('collar', -0.13)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.018))],
});

registerPart({
  id: 'yokedress',
  slot: 'top',
  ...filed('medieval-sail mideast'),
  label: 'Embroidered long dress',
  about: 'A loose dark dress to the ankle, its whole breast a square panel of cross-stitch, two bands of the same running down the skirt from hip to hem and round the cuffs, a slit at the throat, a woven girdle: a village woman at the well, a market seller, a mother of six with keys to the storehouse.',
  walks: ['labourer', 'townsfolk', 'traveller', 'learned', 'gentry'],
  frame: 'feminine',
  tags: ['skirted', 'sleeves'],
  channels: { main: { label: 'Cloth', color: '#26293a' }, trim: { ...EMBROIDERY, color: '#c8433a' }, girdle: { label: 'Girdle', color: '#c98f3a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.0015, waist = t.m('waist', -0.03), ease = torsoEase(c), fit: Fit = (th, tt) => O + ease(th, tt), neck = neckline(c, 0.004);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt));
    // the panel: from the neck to under the breast, a slit in it, its lower edge fringed with little lozenges
    const lo = t.m('chest', -0.075), W = 0.62;
    c.loft('trim', t, { from: lo, to: (th) => neck(th) - 0.003 / L, theta: [FRONT - W, FRONT + W], rows: 18, cols: 16, tear: false, lipStart: 0.002, offset: (_k, th, tt) => fit(th, tt) + 0.0014 });
    piping(c, 'girdle', t, (f) => { const u = f * 3; return u < 1 ? [lerp(neck(FRONT - W) - 0.006 / L, lo, u), FRONT - W] : u < 2 ? [lo, FRONT - W + 2 * W * (u - 1)] : [lerp(lo, neck(FRONT + W) - 0.006 / L, u - 2), FRONT + W]; }, (th, tt) => fit(th, tt) + 0.0018, 0.0021, 45, 4);
    strokes(c, 'ink', t, (th, tt) => fit(th, tt) + 0.0022, [[neck(FRONT) - 0.095 / L, neck(FRONT) - 0.002 / L, FRONT, FRONT]], { taper: false, width: 0.0032, n: 8 });
    piping(c, 'girdle', t, (f) => [neck(f * TAU) - 0.003 / L, f * TAU], (th, tt) => fit(th, tt) + 0.0012, 0.0028, 44, 4);
    bustLines(c, 'ink', fit, { under: false });
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('waist', 0.07), t.m('waist', 0.03), 1.3, 0.8], [t.m('waist', 0.09), t.m('waist', 0.05), 0.9, 0.5]]);
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('waist', 0.08), t.m('waist', 0.035), 1.3, 0.7], [t.m('chest', 0.06), t.m('chest', 0.03), 1.3, 0.8]], {}, BACK);
    // sleeves that widen to the wrist, faced with the same work
    const end = arm.m('wrist', -0.02), base = fitted(c, O - 0.001, { tight: 0.004, slack: 0.005, folds: 0.003 }), sl: Fit = (th, tt) => base(th, tt) + 0.03 * Math.pow(smoothstep(arm.m('elbow', -0.02), end, tt), 1.4) * (0.25 + 0.75 * near(th, BACK, 1.7));
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck, lip: 0.007 });
    c.sides((side) => c.loft('trim', c.tube('arm', side), { from: end - 0.05 / AL, to: end - 0.004 / AL, steps: 4, cols: 22, tear: false, offset: (_k, th, tt) => sl(th, tt) + 0.0014 }));
    const shape: SkirtOpts = { top: t.sOf(waist), hem: 0.075, offset: O, flare: 0.2, pleats: 6, pleatDepth: 0.02, cols: 54, clear: 0.024, seat: 0.08, rows: 24, bloom: 0.006, ...OWN_THIGH };
    skirt(c, 'main', shape);
    for (const a of [FRONT - 0.62, FRONT + 0.62]) skirt(c, 'trim', { ...shape, theta: [a - 0.105, a + 0.105], range: [0.14, 0.9], extra: 0.0018, lip: 0, cols: 4 });
    skirt(c, 'trim', { ...shape, range: [0.915, 0.98], extra: 0.002, lip: 0.003 });
    skirtLines(c, 'ink', shape, [...pleatLines(shape), FRONT - 0.2, FRONT + 0.24].filter((a) => near(a, FRONT - 0.62, 0.16) + near(a, FRONT + 0.62, 0.16) === 0), [0.2, 0.88], 0.007);
    girdleShawl(c, 'girdle', 'girdle', waist - 0.026 / L, waist + 0.024 / L, O + 0.001, shape, { knot: FRONT + 0.42, drop: 0.22, fat: 0.0075 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.06)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.04))],
});

registerPart({
  id: 'stripedgown',
  slot: 'top',
  ...filed('medieval-sail mideast'),
  label: 'Striped gown with a shawl',
  about: 'A gown to the calf of glossy cotton striped from shoulder to hem, one front lapped over the other and nothing to hold it but a big shawl wound round the waist, long loose sleeves, a white shirt at the throat: the coffee seller, the scribe, the story teller, the man who can get you a camel.',
  walks: ['townsfolk', 'learned', 'performer', 'labourer', 'traveller', 'gentry', 'rogue'],
  tags: ['outer', 'skirted', 'longsleeve', 'ease'],
  channels: { main: { label: 'Cloth', color: '#d8b06a' }, stripe: { label: 'Stripes', color: '#7a2c30' }, shirt: { label: 'Shirt', color: '#efe8d8' }, sash: { label: 'Shawl', color: '#2f5f66' }, fringe: { label: 'Fringe', color: '#e6d6ac' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.outer - 0.002, waist = t.m('waist', -0.03), ease = torsoEase(c), fit: Fit = (th, tt) => O + ease(th, tt), neck = vneck(c, 0.15, 0.62), under = neckline(c, 0.004);
    underBriefs(c, 'main');
    bodice(c, 'shirt', neck(FRONT) - 0.03 / L, under, O - 0.0068, [FRONT - 0.8, FRONT + 0.8], 14, 16);
    piping(c, 'shirt', t, (f) => [under(f * TAU) - 0.001 / L, f * TAU], O - 0.006, 0.0036, 44, 4);
    strokes(c, 'ink', t, O - 0.006, [[neck(FRONT), under(FRONT) - 0.006 / L, FRONT, FRONT]], { taper: false, width: 0.002, n: 8 });
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt), undefined, 30);
    const end = arm.m('wrist', -0.004), base = fitted(c, O - 0.003, { tight: 0.006, slack: 0.01, folds: 0.004 }), sl: Fit = (th, tt) => base(th, tt) + 0.016 * smoothstep(arm.m('elbow'), end, tt) * (0.4 + 0.6 * near(th, BACK, 1.7));
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck, lip: 0.007 });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.ankleY + (c.torn ? 0.2 : 0.12), offset: O, flare: 0.2, pleats: 5, pleatDepth: 0.016, cols: 64, clear: 0.04, seat: 0.09, rows: 20, bloom: 0.005, ...OWN_THIGH, split: 0.11 };
    skirt(c, 'main', shape);
    // (none on the edge of the lap itself)
    const N = 20, lap = FRONT + 0.22;
    stripesDown(c, 'stripe', { fit, neck, waist, shape, at: roundHips(c, lap, N), sleeve: sl, end, along: spread(20 * DEG, 340 * DEG, 7) });
    collarTrim(c, 'main', neck, O + 0.0004, 0.022);
    // the edge of the front that lies on top, from the point of the neck down to the hem
    strokes(c, 'ink', t, (th, tt) => fit(th, tt) + 0.0008, [[waist, neck(FRONT) - 0.004 / L, lap, FRONT + 0.02]], { taper: false, width: 0.0036, n: 10 });
    skirtLines(c, 'ink', shape, [lap], [0, 0.99], 0.0085);
    skirtLines(c, 'ink', shape, [FRONT - 0.9, FRONT + 1.2, BACK - 0.6, BACK + 0.7], [0.2, 0.9]);
    bodyLines(c, 'ink', fit, waist + 0.05 / L, { front: 0 });
    girdleShawl(c, 'sash', 'fringe', waist - 0.05 / L, waist + 0.042 / L, O + 0.0015, shape, { knot: FRONT - 0.55, drop: 0.24, fat: 0.011 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.18)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.02))],
});

// ---- legs and feet --------------------------------------------------------------------------------

const SHIN = (c: Ctx) => c.t.legL.m('ankle', -0.026);
registerPart({
  id: 'shinbreeches',
  slot: 'bottom',
  ...filed('medieval-sail mideast'),
  label: 'Baggy breeches close at the shin',
  about: 'Trousers with so much cloth between waist and knee that they hang in a bag, and from the knee down cut close as a stocking, braided up the front of the shin and hooked shut behind: porters, sailors, mountain men, a guard who may have to run.',
  walks: ['labourer', 'guard', 'rogue', 'traveller', 'performer', 'townsfolk'],
  tags: ['trousers', 'full'],
  channels: { main: { label: 'Cloth', color: '#3d4f63' }, braid: { label: 'Braid & cord', color: '#c9a04a' }, hooks: { label: 'Hooks', color: STEEL, kind: 'metal' }, ink: INK },
  build(c) {
    const B = LAYER.bottom + 0.001, leg = c.t.legL, L = leg.length, top = seat(c, 'main', B), knee = leg.m('knee', 0.05), end = SHIN(c), fold = creases(leg, leg.m('knee', -0.02), BACK, 0.003);
    // under a skirt the bag lies flatter on the front of the thigh, where the skirt comes down on it in a lap
    const lap = c.has('top', 'skirted') ? 0.35 : 0, held = hemmedIn(c);
    const bag = (sgn: number, th: number, t: number) => {
      const k = Math.min(1, Math.max(0, t / knee)), full = (0.22 * smoothstep(0.04, 0.4, k) + 0.78 * smoothstep(0.45, 0.8, k)) * Math.sqrt(Math.max(0, 1 - Math.pow(k, 8))) * held(sgn, th, t), inside = near(th, outer(sgn) + Math.PI, 1.7);
      return B + 0.0008 + full * (0.044 * (1 - 0.6 * inside) * (1 - lap * near(th, FRONT, 1.1)) + 0.004 * Math.sin(th * 6 + 0.7) * smoothstep(0.2, 0.8, k)) + (t > 0 && t < knee ? fold(th, t) : 0);
    };
    trouserLegs(c, 'main', (sgn) => (c.torn && sgn < 0 ? leg.m('knee', 0.16) : end), (_k, th, t, sgn) => bag(sgn, th, t), 0.005, finer(leg, leg.m('knee', 0.02), 30, 0.12));
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), off: Fit = (th, t) => bag(sgn, th, t), cut = c.torn && sgn < 0;
      strokes(c, 'ink', tube, off, spread(0.3, 0.3 + TAU * (9 / 10), 10).map((a, i): [number, number, number, number] => [knee - 0.012 / L, knee - (0.09 + 0.03 * (i % 3)) / L, a, a + 0.05 * (i % 2 ? 1 : -1)]), { width: 0.0024 });
      legLines(c, 'ink', tube, sgn, off, leg.m('knee', -0.03), { stack: false });
      // braid: a figure on the front of the shin, two cords round the top
      for (const h of [0.004, 0.018]) piping(c, 'braid', tube, (f) => [knee + h / L, f * TAU], B + 0.0016, 0.0026, 28, 4);
      if (!cut) {
        for (const s of [1, -1]) piping(c, 'braid', tube, (f) => [lerp(knee + 0.03 / L, end - 0.02 / L, f), FRONT + s * (0.16 + 0.24 * Math.pow(Math.abs(Math.sin(f * Math.PI * 2.5)), 0.8))], B + 0.0014, 0.0023, 34, 4);
        piping(c, 'braid', tube, (f) => [end - 0.008 / L, f * TAU], B + 0.0014, 0.0026, 24, 4);
        // the opening behind, and its hooks
        strokes(c, 'ink', tube, off, [[knee + 0.03 / L, end - 0.012 / L, BACK, BACK]], { taper: false, width: 0.0022, n: 12 });
        for (let i = 0; i < 7; i++) if (!(c.ragged && i % 3 === 1)) rivets(c, 'hooks', tube, lerp(knee + 0.045 / L, end - 0.03 / L, i / 6), [BACK - 0.13], B + 0.002, 0.0042);
      }
    });
    const T = c.t.torso.length;
    band(c, 'main', 'torso', top - 0.026 / T, top + 0.002 / T, B, 0.0046);
    for (const s of [1, -1]) { piping(c, 'braid', 'torso', (f) => [top - (0.012 + 0.075 * f) / T, FRONT + s * (0.04 + 0.06 * f)], B + 0.005, 0.0024, 5, 5); strokes(c, 'ink', 'torso', B + 0.0005, [[top - 0.03, top * 0.45, FRONT + s * 0.4, FRONT + s * 0.2], [top - 0.03, top * 0.6, FRONT + s * 0.85, FRONT + s * 0.78]], { taper: false, width: 0.0016 }); }
  },
  covers: (c) => { const low = SHIN(c) - 0.02; const out: Cover[] = [seatCover(c, c.t.torso.m('belt', 0.035)), { tube: 'legL', from: 0, to: low }, { tube: 'legR', from: 0, to: c.torn ? c.t.legL.m('knee', 0.11) : low }]; return out; },
});

/** The tip of a turned-up toe, where a bead, a bell or a tuft is sewn. */
export function toeTip(sh: Shoe): Vector3 {
  const tip = sh.foot.ring(0.99).c.clone();
  tip.y = Math.max(tip.y, sh.s.sole * 0.6);
  sh.warp(tip);
  return tip;
}

const SLIPPER: BootSpec = { off: 0.0062, top: 0.006, topFn: (th) => 0.004 * near(th, BACK, 1.1) - 0.014 * near(th, FRONT, 1.3), sole: 0.0065, margin: 0.0022, toe: 'curl', throat: 0.05, shaftOff: (k) => SHAFT - 0.0008 + 0.0006 * (1 - k), crisp: 0.45 };
registerPart({
  id: 'curlslippers',
  slot: 'boots',
  ...filed('medieval-sail mideast'),
  label: 'Slippers with a turned-up toe',
  about: 'Low slippers of soft red leather whose toes run out to a point and curl up and back, a leaf of gold thread worked on the instep and a silk tuft on each tip: for carpets, courtyards, the counting house and the bath, and shuffled through the bazaar with the heel trodden down.',
  walks: ['townsfolk', 'gentry', 'learned', 'performer', 'labourer'],
  channels: { main: { label: 'Leather', color: '#a83428', kind: 'leather' }, sole: { label: 'Sole', color: '#5a3b24', kind: 'leather' }, trim: { label: 'Gold thread & edge', color: '#d9b04a' }, tuft: { label: 'Tuft', color: '#2f5f8a', kind: 'felt' } },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, SLIPPER), tb = c.rigid(sideBone(side, 'Toes'));
      upper(sh, 'main', 30);
      bootSole(sh, 'sole');
      welt(sh, 'sole', 0.0018);
      shaft(sh, 'main');
      bootCollar(sh, 'trim', 0.0026, 0.0004, 20);
      // a leaf on the instep, with its rib and two pairs of veins
      const Z0 = 0.078, Z1 = 0.142, leaf = (f: number, s: number): [number, number] => [sh.fz(lerp(Z0, Z1, f)), (90 + s * 30 * Math.sin(Math.PI * Math.pow(f, 0.8))) * DEG];
      for (const s of [1, -1]) {
        seam(sh, 'trim', (f) => leaf(f, s), 0.0008, 0.0017, 10);
        for (const f0 of [0.3, 0.55]) seam(sh, 'trim', (f) => { const a = leaf(f0, 0), b = leaf(f0 + 0.16, s * 0.72); return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)]; }, 0.0008, 0.0013, 4);
      }
      seam(sh, 'trim', (f) => leaf(f * 0.95, 0), 0.0008, 0.0014, 8);
      if (c.torn && sgn > 0) return;
      const tip = toeTip(sh);
      ball(c.m('tuft'), facing(tip.clone().add(new Vector3(0, 0.004, -0.005)), Z, 0.0105 * sh.ft), tb, { rows: 5, cols: 8, warp: (p) => void p.multiplyScalar(1 + 0.16 * Math.sin(p.x * 14 + p.y * 9) * Math.cos(p.z * 11)) });
      for (const x of [-0.005, 0, 0.005]) sweep(c.m('tuft'), [tip, tip.clone().add(new Vector3(x, 0.002, -0.013)), tip.clone().add(new Vector3(x * 1.7, -0.008, -0.019))], (f) => 0.0024 + 0.0008 * f, tb, { cols: 4, caps: true });
    });
  },
  covers: (c) => bootCovers(c, SLIPPER),
});

const CURLBOOT: BootSpec = { off: 0.0075, top: 0.27, topFn: (th) => 0.045 * near(th, FRONT, 0.9) - 0.022 * near(th, BACK, 0.8), sole: 0.009, margin: 0.0026, heel: 0.016, toe: 'curl', throat: 0.024, fit: SHAFT, shaftOff: (k) => SHAFT + 0.0075 * (1 - k), crisp: 0.35 };
registerPart({
  id: 'curlboots',
  slot: 'boots',
  ...filed('medieval-sail mideast'),
  label: 'Soft boots with a turned-up toe',
  about: 'Riding boots of supple yellow leather to below the knee, higher in front than behind, the toe drawn out and turned up to keep it in the stirrup, a low heel, a seam down the side and a tassel at the top: horsemen, couriers, the guard at the gate, a merchant who does not travel in the baggage.',
  walks: ['guard', 'traveller', 'gentry', 'rogue', 'performer'],
  tags: ['tall'],
  channels: { main: { label: 'Leather', color: '#c48a35', kind: 'leather' }, trim: { label: 'Facing & seams', color: '#7a2c26', kind: 'leather' }, sole: { label: 'Sole & heel', color: '#40281a', kind: 'leather' }, tassel: { label: 'Tassels', color: '#d9b04a' } },
  build(c) {
    c.sides((side, sgn) => {
      const s = CURLBOOT, sh = shoe(c, side, sgn, s), { leg } = sh;
      upper(sh, 'main', 30);
      bootSole(sh, 'sole');
      welt(sh, 'sole', 0.002);
      shaft(sh, 'main');
      // a facing round the top that follows its cut, and the seams
      shaft(sh, 'trim', (k) => 0.0008 + 0.0016 * Math.sin(Math.PI * k), { from: (th) => leg.m('ankle', -s.top - s.topFn!(th) - 0.001), to: (th) => leg.m('ankle', -s.top - s.topFn!(th) + 0.034), steps: 4, rows: undefined, cols: 24, lipStart: 0.005 });
      for (const a of [0, Math.PI]) shaftSeam(sh, 'trim', (f) => [lerp(s.top - 0.03, 0.012, f), a], 0.0006, 0.0019, 16);
      seam(sh, 'trim', (f) => [sh.fz(0.088 + 0.05 * Math.sin(Math.PI * f)), (90 + lerp(-70, 70, f)) * DEG], 0.0006, 0.0018, 14);
      shaftBand(sh, 'trim', 0.004, 0.018, 0.0008, 0.0022);
      if (c.torn) return;
      const th = FRONT, tt = leg.m('ankle', -s.top - 0.032), sk = skinAt(leg, tt), n = new Vector3(), p = onShaft(sh, tt, th, 0.004, new Vector3(), n);
      ball(c.m('tassel'), facing(p, n, [0.0066, 0.0066, 0.005]), sk, { rows: 4, cols: 7 });
      if (!c.ragged) for (const x of [-0.0045, 0, 0.0045]) sweep(c.m('tassel'), [p, p.clone().add(new Vector3(x, -0.02, 0)).addScaledVector(n, 0.0015), p.clone().add(new Vector3(x * 1.8, -0.044, 0))], (f) => 0.0024 + 0.0014 * f, sk, { cols: 4, caps: true });
    });
  },
  covers: (c) => bootCovers(c, { ...CURLBOOT, top: CURLBOOT.top - 0.03 }),
});

// ---- on the head -----------------------------------------------------------------------------------

registerPart({
  id: 'spikehelm',
  slot: 'hat',
  ...filed('medieval-sail mideast'),
  label: 'Spiked helm with a mail curtain',
  about: 'A tall fluted helm of bright steel that draws up to a long four-edged spike, a sliding bar before the nose, two brackets for plumes, a gilt band round the brow, and mail hanging from the rim to the shoulders: the rider of the guard, the man on the gate tower.',
  walks: ['guard'],
  channels: { main: { label: 'Steel', color: STEEL, kind: 'metal' }, trim: { label: 'Gilt band & fittings', color: BRASS, kind: 'metal' }, mail: { label: 'Mail curtain', color: '#868d95', kind: 'mail' }, plume: { label: 'Plumes', color: '#d8d2c2', kind: 'felt' }, ink: INK },
  hat: { hair: 'hide', line: 0.7, hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), head = c.t.head, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.002, m = bandFrame(c, line - 0.012, g, { tilt: -3 }), F = 18;
    const dent = (p: Vector3, a: number) => {
      const w = c.ragged ? near(a, 30 * DEG, 0.6) * smoothstep(0.03, 0.09, p.y) * smoothstep(0.19, 0.12, p.y) : 0, s = 1 - 0.1 * w - 0.022 * Math.pow(Math.abs(Math.sin((a * F) / 2)), 0.6) * smoothstep(0.045, 0.075, p.y) * smoothstep(0.235, 0.18, p.y);
      p.x *= s, p.z *= s;
    };
    lathe(c.m('main'), [[1.03, -0.004], [1.045, 0.03], [1.04, 0.07], [0.985, 0.105], [0.87, 0.142], [0.69, 0.178], [0.46, 0.21], [0.25, 0.233], [0.12, 0.25], [0, 0.252]], m, hd, { cols: 72, warp: dent });
    lathe(c.m('trim'), [[1.034, -0.009], [1.066, -0.005], [1.064, 0.036], [1.038, 0.041]], m, hd, { cols: 44 });
    lathe(c.m('trim'), [[0.3, 0.229], [0.26, 0.24], [0.13, 0.252], [0.1, 0.262], [0.13, 0.27], [0.1, 0.278], [0.06, 0.282]], m, hd, { cols: 14 });
    if (!c.torn) lathe(c.m('main'), [[0.075, 0.275], [0.084, 0.288], [0.05, 0.318], [0.02, 0.35], [0, 0.362]], m, hd, { cols: 4 });
    for (let i = 0; i < 14; i++) { const a = ((i + 0.5) / 14) * TAU; ball(c.m('main'), facing(new Vector3(Math.cos(a) * 1.066, 0.0155, Math.sin(a) * 1.066).applyMatrix4(m), new Vector3(Math.cos(a), 0, Math.sin(a)), [0.0046 * hs, 0.0046 * hs, 0.003 * hs]), hd, { rows: 3, cols: 6 }); }
    // the nose bar in its bracket: from the brow to the lip, spread at the end like a leaf
    const b0 = new Vector3(0, 0.12, 1.075).applyMatrix4(m), b1 = new Vector3(0, 0.012, 1.09).applyMatrix4(m), y1 = head.sOf(head.m('nose')) - 0.02 * hs, z1 = Math.max(b1.z, ...spread(b1.y, y1, 9).map((y) => noseAt(c, y) + 0.0075 * hs)), pts = [b0, b1, ...[0.4, 0.7, 0.88, 1].map((f) => new Vector3(0, lerp(b1.y, y1, f), lerp(b1.z, z1, f)))];
    if (!c.torn) sweep(c.m('trim'), pts, (f): [number, number] => [(0.0056 + 0.0085 * Math.pow(smoothstep(0.62, 0.88, f), 1.2)) * (1 - 0.55 * smoothstep(0.93, 1, f)) * hs, 0.003 * hs], hd, { cols: 7, caps: true, up: X });
    for (const y of [0.07, 0.012]) { const p = new Vector3(0, y, 1.088).applyMatrix4(m); sweep(c.m('main'), [p.clone().add(new Vector3(-0.0105 * hs, 0, -0.004)), p.clone().add(new Vector3(0, 0, 0.0036)), p.clone().add(new Vector3(0.0105 * hs, 0, -0.004))], (): [number, number] => [0.0046 * hs, 0.0022 * hs], hd, { cols: 5, caps: true, up: Y }); }
    // a plume either side of it
    for (const s of [1, -1]) {
      if (c.ragged && s < 0) continue;
      const a = FRONT + s * 0.42, p = new Vector3(Math.cos(a) * 1.075, 0.05, Math.sin(a) * 1.075).applyMatrix4(m), up = new Vector3(-s * 0.1, 1, 0.1).normalize();
      sweep(c.m('trim'), [p.clone().addScaledVector(up, -0.012 * hs), p.clone().addScaledVector(up, 0.018 * hs)], (f) => (0.0042 + 0.0016 * f) * hs, hd, { cols: 7, caps: true });
      if (c.torn) continue;
      const e = p.clone().addScaledVector(up, 0.018 * hs);
      sweep(c.m('plume'), [e, e.clone().addScaledVector(up, 0.035 * hs), e.clone().addScaledVector(up, 0.075 * hs).add(new Vector3(-s * 0.006, 0, -0.012 * hs)), e.clone().addScaledVector(up, 0.095 * hs).add(new Vector3(-s * 0.012, 0, -0.036 * hs))], (f): [number, number] => [0.0105 * hs * Math.pow(Math.sin(Math.PI * lerp(0.1, 0.94, f)), 0.7), 0.0042 * hs], hd, { cols: 7, caps: true, up: X });
    }
    const from = 60, holes = c.ragged ? 0.014 : 0;
    curtain(c, 'mail', { a0: from, top: line - 0.03, bottom: (a) => c.d.shoulderY + (c.torn ? 0.07 : 0.03) + 0.02 * smoothstep(100, 62, a) + holes * noise1(a * 0.17), gap: (a) => (g + 0.003 + 0.013 * smoothstep(80, 140, a)) / hs, thick: 0.005, hang: 0.24, rows: 12, cols: 48 });
  },
});

registerPart({
  id: 'coincap',
  slot: 'hat',
  ...filed('medieval-sail mideast'),
  label: 'Cap of coins with a veil',
  about: 'A small round cap sewn all over with coins, a double row of them hanging across the brow and a chain of beads down each temple, a thin veil pinned to it that covers the hair and falls to the shoulder blades: a bride\'s dowry worn on the head, a dancer, a woman of the tents with everything she owns about her.',
  walks: ['performer', 'townsfolk', 'gentry', 'traveller'],
  frame: 'feminine',
  channels: { main: { label: 'Cap', color: '#7a2433' }, coins: { label: 'Coins', color: '#e0b34c', kind: 'metal' }, beads: { label: 'Beads', color: '#2f8a86', kind: 'plastic' }, veil: { label: 'Veil', color: '#d8c7a2' } },
  hat: { hair: 'hide', line: 0.72, hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.0035, lo = line + 0.03;
    dome(c, 'main', lo, g + 0.001, undefined, 36, 12);
    hoop(c, 'main', lo - 0.004, lo + 0.055, g + 0.001, 0.0034, 36);
    // rows of coins, each lapping over the one below
    let id = 0;
    for (let r = 0; r < 4; r++) {
      const tt = lerp(lo + 0.09, 0.97, r / 3.4), n = Math.max(6, Math.round(22 * Math.sqrt(Math.max(0.05, 1 - Math.pow((tt - lo) / (1.01 - lo), 1.7)))));
      for (let i = 0; i < n; i++) {
        if (c.ragged && c.rand(id++) < (c.torn ? 0.55 : 0.28)) continue;
        const at = onHead(c, tt, ((i + (r % 2) / 2) / n) * TAU, (g + 0.0036) / hs);
        coin(c, 'coins', at.p, at.n.clone().add(new Vector3(0, 0.25, 0)).normalize(), 0.0115 * hs, hd);
      }
    }
    // the fringe over the brow, and the beads before the ears
    for (const [drop, n, w] of [[0.004, 15, 1.1], [0.05, 13, 0.95]]) for (const th of spread(FRONT - w, FRONT + w, n)) {
      if (c.ragged && c.rand(id++) < (c.torn ? 0.55 : 0.3)) continue;
      const at = onHead(c, lo - drop, th, (g + 0.0034 - 0.002 * (drop > 0.03 ? 1 : 0)) / hs);
      coin(c, 'coins', at.p, at.n, 0.0084 * hs, hd);
    }
    if (!c.torn) for (const s of [1, -1]) for (let i = 0; i < 7; i++) {
      const at = onHead(c, lo - 0.05 - 0.058 * i, FRONT + s * lerp(0.93, 0.86, i / 6), 0.0085);
      ball(c.m(i === 6 ? 'coins' : i % 3 === 1 ? 'main' : 'beads'), facing(at.p, at.n, (i === 6 ? 0.0078 : 0.0056) * hs), hd, { rows: 4, cols: 7 });
    }
    // the veil: from under the cap down over the temples, the ears and all the hair, to the shoulder blades
    const wav = (a: number) => 0.004 * Math.abs(Math.cos((180 - a) * DEG * 5));
    curtain(c, 'veil', { a0: 50, top: 0.84, gapTop: (g - 0.001) / hs, join: 0.6, bottom: (a) => c.d.chestY + (c.torn ? 0.16 : 0.045) + 0.13 * smoothstep(125, 60, a) + (c.ragged ? 0.016 * noise1(a * 0.21) : 0), gap: (a) => (g + 0.004) / hs + 0.014 * smoothstep(55, 120, a) + wav(a) * smoothstep(50, 80, a), thick: 0.0032, hang: 0.34, rows: 16, cols: 48 });
  },
});

// ---- round the shoulders, on the back and at the girdle --------------------------------------------------

registerPart({
  id: 'stripedcloak',
  slot: 'cape',
  ...filed('medieval-sail mideast'),
  label: 'Striped wool cloak',
  about: 'A heavy square-cut cloak of camel hair and goat hair woven in broad stripes that run from the shoulder to the shin, a flat band worked in gold thread round the neck, tied across the breast with two tasselled cords: a blanket by night, a tent in the wind, and the way one tribe knows another from far off.',
  walks: ['traveller', 'gentry', 'labourer', 'learned', 'guard', 'townsfolk'],
  channels: { main: { label: 'Wool', color: '#e2d6ba' }, stripe: { label: 'Stripes', color: '#4a3526' }, lining: { label: 'Lining', color: '#a8926c' }, trim: { ...EMBROIDERY, label: 'Neck band & cords' } },
  build(c) {
    const d = c.d, k = cloak(c, 'main', 'lining', { hemY: d.ankleY + (c.torn ? 0.24 : 0.14), hemW: 0.29, folds: 3, foldDepth: 0.026, lean: 0.025, cols: 30, hemFn: c.ragged ? (a) => 1 - 0.035 * noise1(a * 9 + 1) : undefined }), skinOf = capeSkin(c), by = (p: Vector3) => skinOf(p.y), away = new Vector3(0, 0, -1);
    // three broad stripes and a narrow one beside each
    for (const [a, w] of [[-0.76, 0.095], [-0.26, 0.095], [0.26, 0.095], [0.76, 0.095], [-0.51, 0.02], [0, 0.02], [0.51, 0.02]]) sheet(c.m('stripe'), c.n(30), w > 0.05 ? 7 : 2, (u, v, out) => k.point(a + (u * 2 - 1) * w, lerp(0.004, 0.992, v), -0.0016, out), by, away);
    const t = c.t.torso;
    for (const [th, w] of [[BACK + 0.336, 0.125], [BACK - 0.336, 0.125], [BACK + 0.98, 0.125], [BACK - 0.98, 0.125], [0.17, 0.11], [Math.PI - 0.17, 0.11], [FRONT + 0.78, 0.13], [FRONT - 0.78, 0.13], [FRONT + 0.26, 0.13], [FRONT - 0.26, 0.13]]) { c.loft('stripe', t, { from: (x) => k.edge(x), to: t.m('neckBase', 0.004), theta: [th - w, th + w], steps: 5, cols: 4, tear: false, warp: (p, _k, x, tt) => { k.yoke(tt, x, 0.0016, p); } }); }
    // the band round the neck and down the front of the yoke
    c.loft('trim', t, { from: t.m('neckBase', -0.02), to: t.m('neckBase', 0.013), steps: 4, cols: 36, tear: false, warp: (p, f, th, tt) => { k.yoke(tt, th, 0.002 + 0.0015 * Math.sin(Math.PI * f), p); } });
    if (c.torn) return;
    // the cords: tied in a bow, a tassel on each end
    const at = k.yoke(k.edge(FRONT) + 0.004 / t.length, FRONT, 0.006, new Vector3()), chest = c.rigid('Chest'), n = new Vector3(0, 0.15, 1).normalize();
    ball(c.m('trim'), facing(at, n, [0.0085, 0.0075, 0.0065]), chest, { rows: 4, cols: 8 });
    for (const s of [1, -1]) {
      sweep(c.m('trim'), [at, at.clone().add(new Vector3(s * 0.017, 0.009, 0.003)), at.clone().add(new Vector3(s * 0.026, -0.004, 0.003)), at.clone().add(new Vector3(s * 0.011, -0.007, 0.003)), at], 0.0024, chest, { cols: 5 });
      const e = on(t, t.tOf(at.y - 0.085 - 0.018 * s), FRONT - s * 0.13, k.gap - 0.004).p;
      sweep(c.m('trim'), [at, at.clone().lerp(e, 0.5).add(new Vector3(0, 0, 0.002)), e], 0.0024, chest, { cols: 5 });
      if (!c.ragged) sweep(c.m('trim'), [e, e.clone().add(new Vector3(0, -0.006, 0.001)), e.clone().add(new Vector3(0, -0.034, 0))], (f) => 0.0036 + 0.0042 * smoothstep(0, 0.3, f), chest, { cols: 7, caps: true });
    }
  },
});

registerPart({
  id: 'rugroll',
  slot: 'back',
  ...filed('medieval-sail mideast'),
  label: 'Rolled carpets',
  about: 'Two knotted carpets rolled up tight and roped together across the back, a big red one and a small blue one, the pattern showing on the outside and the fringe hanging from both ends: a seller on the way to market, a pilgrim, somebody moving house.',
  walks: ['traveller', 'labourer', 'townsfolk'],
  channels: { main: { label: 'Carpet', color: '#9a2f2a', kind: 'felt' }, border: { ...EMBROIDERY, label: 'Borders', color: '#d8a955' }, small: { label: 'Small carpet', color: '#2f4f73', kind: 'felt' }, fringe: { label: 'Fringe', color: '#e6dcc2' }, rope: { label: 'Rope', color: '#b99b67' }, strap: { label: 'Strap', color: '#4a2f1c', kind: 'leather' }, buckle: { label: 'Buckle', color: BRASS, kind: 'metal' }, ink: INK },
  build(c) {
    const chest = c.rigid('Chest');
    baldric(c, 'strap', 'buckle', 0.018);
    const s = Math.min(1.1, backScale(c)), M = new Matrix4().makeTranslation(0, c.d.chestY - 0.02, -(backStand(c) + 0.004)).multiply(xf([0, 0, 0], [0, 180 * DEG, 0], s)), P = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(M);
    const roll = (ch: string, y: number, z: number, r: number, half: number, lean: number, seed: number) => {
      const R = xf([0, y, z], [0, 0, 90 * DEG + lean]), at = (x: number, a: number, q: number) => new Vector3(Math.cos(a) * q, x, Math.sin(a) * q).applyMatrix4(R).applyMatrix4(M), spun = M.clone().multiply(R);
      lathe(c.m(ch), [[r * 0.6, -half + 0.006], [r * 0.94, -half], [r, -half + 0.008], [r * 1.02, 0], [r, half - 0.008], [r * 0.94, half], [r * 0.6, half - 0.006]], spun, chest, { cols: 26, warp: (p) => { const f = 1 - 0.1 * Math.exp(-Math.pow((Math.abs(p.y) - half * 0.5) / 0.012, 2)); p.x *= f, p.z *= f; } });
      // borders near both ends and a row of figures between them
      for (const e of [1, -1]) {
        lathe(c.m('border'), [[r * 1.006, e * half * 0.68 - 0.012], [r * 1.03, e * half * 0.68 - 0.011], [r * 1.03, e * half * 0.68 + 0.011], [r * 1.006, e * half * 0.68 + 0.012]], spun, chest, { cols: 26 });
        lathe(c.m('ink'), [[0, e * (half - 0.0072)], [r * 0.7, e * (half - 0.0068)]].sort((a, b) => (e > 0 ? b[0] - a[0] : a[0] - b[0])) as [number, number][], spun, chest, { cols: 14 });
        sweep(c.m(ch), Array.from({ length: 26 }, (_, i) => { const a = (i / 25) * TAU * 2.2 + seed; return at(e * (half - 0.003), a, r * (0.12 + 0.72 * (i / 25))); }), 0.0052 * s, chest, { cols: 5 });
        if (c.torn) continue;
        for (let i = 0; i < 11; i++) {
          if (c.ragged && i % 3 === 0) continue;
          const a = (i / 11) * TAU + seed, p = at(e * half, a, r * 0.9), q = p.clone().add(new Vector3(-e * 0.02 * s, -0.008, 0)), w = q.clone().add(new Vector3(-e * 0.008 * s, -0.024 * s, 0));
          sweep(c.m('fringe'), [p, q, w], (f) => (0.0026 + 0.0012 * f) * s, chest, { cols: 4, caps: true });
        }
      }
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; for (const x of [-half * 0.26, half * 0.26, 0]) { const p = at(x, a + (x ? 0 : 0.52), r * 1.012), n = p.clone().sub(at(x, a, 0)).normalize(); ball(c.m('border'), facing(p, n, [0.0135 * s, 0.0135 * s, 0.003 * s], x ? 0.785 : 0), chest, { rows: 2, cols: 4 }); } }
    };
    roll('main', 0.02, 0.078, 0.069, 0.245, 0.06, 1);
    roll('small', 0.128, 0.062, 0.045, 0.19, -0.05, 4);
    for (const x of [0.115, -0.115]) {
      if (c.torn && x > 0) continue;
      const hull: [number, number][] = [[0.172, 0.055], [0.165, 0.09], [0.12, 0.112], [0.075, 0.13], [0.03, 0.15], [-0.022, 0.138], [-0.048, 0.1], [-0.05, 0.06], [-0.03, 0.02], [0.02, 0.004], [0.11, 0.012], [0.155, 0.026]];
      sweep(c.m('rope'), hull.map(([y, z]) => P(x + (0.06 * x > 0 ? 1 : -1) * 0.002 * Math.sin(y * 40), y - 0.06 * (x > 0 ? x : x), z)), (f) => (0.0052 + 0.0007 * Math.sin(f * 240)) * s, chest, { closed: true, cols: 6 });
      for (const dx of [-0.009, 0.008]) sweep(c.m('rope'), [P(x, 0.05 - 0.06 * x, 0.148), P(x + dx, 0.028 - 0.06 * x, 0.157), P(x + dx * 1.8, -0.006 - 0.06 * x, 0.152)], 0.0035 * s, chest, { cols: 5, caps: true });
    }
  },
});

registerPart({
  id: 'girdledagger',
  slot: 'hip',
  ...filed('medieval-sail mideast'),
  label: 'Curved dagger in a worked belt',
  about: 'A broad belt sewn with silver thread and, upright in the front of it, a dagger in a sheath bent like a hook, the hilt of horn with two silver studs: every grown man of the mountain towns wears one, and nearly every one of them only cuts melons with it.',
  walks: ['townsfolk', 'guard', 'rogue', 'traveller', 'gentry', 'labourer'],
  keeps: { hipR: 'dagger' },
  channels: { strap: { label: 'Belt', color: '#5a3a22', kind: 'leather' }, trim: { ...EMBROIDERY, label: 'Silver thread', color: '#c8c4b4' }, sheath: { label: 'Sheath', color: '#3f5a45', kind: 'leather' }, metal: { label: 'Fittings', color: '#c3c6c8', kind: 'metal' }, blade: { label: 'Blade', color: '#aab0b5', kind: 'metal' }, grip: { label: 'Hilt', color: '#4a3426', kind: 'plastic' } },
  build(c) {
    const at = hipHang(c, 'strap', 0, 0.004), hips = c.rigid('Hips'), th = FRONT + 0.5;
    // a panel of silver thread across the front of the belt
    const pts = spread(FRONT - 0.72, FRONT + 0.98, 18).map((a) => at(a, 0.0032).p);
    sweep(c.m('trim'), pts, (): [number, number] => [0.0145, 0.0022], (p) => hipSkin(c, p), { cols: 6, caps: true, up: Y });
    const top = hung(c, at, th, 0.012, 0.011), out = top.n.clone(), side = new Vector3().crossVectors(Y, out).normalize(); // (to the character's left as it faces the front)
    // the sheath: straight down, then round to the right and up in a hook
    const curve = (f: number, w = 0, o = 0) => { const a = 1.9 * Math.pow(smoothstep(0.35, 1, f), 1.2), s = f * 0.15; _q.copy(top.p).addScaledVector(Y, -(s - 0.045 * Math.pow(smoothstep(0.35, 1, f), 2) * 1.6)).addScaledVector(side, -0.062 * Math.pow(smoothstep(0.3, 1, f), 1.5)).addScaledVector(out, o + 0.004 * f); return overSkirts(c, _q.clone(), 0.0085 + o).addScaledVector(side, w * Math.cos(a)).addScaledVector(Y, -w * Math.sin(a)); };
    const bare = c.torn || !c.home('hipR'), xs = spread(bare ? 0.04 : 0, 1, 12);
    sweep(c.m('sheath'), xs.map((f) => curve(f)), (f): [number, number] => [0.0078 * (1 - 0.3 * f), 0.0185 * (1 - 0.42 * f)], hips, { cols: 10, caps: true, up: out });
    if (!c.ragged) for (const f of [0.1, 0.46, 0.66]) sweep(c.m('metal'), [curve(f - 0.035), curve(f + 0.035)], (): [number, number] => [0.0096 * (1 - 0.3 * f), 0.0198 * (1 - 0.42 * f)], hips, { cols: 10, caps: true, up: out });
    ball(c.m('metal'), facing(curve(1), side, [0.0085, 0.0085, 0.0085]), hips, { rows: 5, cols: 8 });
    // the hilt: waisted in the middle, broad at the head
    const P = (y: number, w = 0, o = 0) => top.p.clone().addScaledVector(Y, y).addScaledVector(side, w).addScaledVector(out, o);
    c.keep('hipR', { bone: 'Hips', at: P(0.05), y: new Vector3(0, -1, 0), z: side.clone().negate(), pull: [0, -0.15, 0] }, c.torn ? null : () => {
      sweep(c.m('grip'), [P(0.002), P(0.022), P(0.05), P(0.078), P(0.1)], (f): [number, number] => [0.0205 - 0.011 * Math.sin(Math.PI * Math.min(1, f * 1.02)) + 0.002 * f, 0.0085], hips, { cols: 9, caps: true, up: side });
      for (const y of [0.012, 0.09]) for (const x of [-0.009, 0.009]) ball(c.m('metal'), facing(P(y, x, 0.0082), out, [0.0046, 0.0046, 0.003]), hips, { rows: 3, cols: 7 });
      sweep(c.m('metal'), [P(-0.002), P(0.006)], (): [number, number] => [0.0215, 0.0098], hips, { cols: 9, caps: true, up: side });
      if (c.alone) for (const o of [1, -1]) sheet(c.m('blade'), 2, 12, (u, v, p) => { const f = u * 0.93; p.copy(curve(f, (v * 2 - 1) * 0.0155 * (1 - 0.35 * f) * (1 - Math.pow(f, 5)), o * 0.0022 * (1 - Math.abs(v * 2 - 1)))); }, () => hips, out.clone().multiplyScalar(o));
    });
    hanger(c, 'strap', at, th, 0.012);
  },
});

/** People of the desert towns and the road between them. (The caravaneer, the coffee seller and the porter are in `historic.ts`, `nations.ts` and `everyday.ts`.) */
export const CARAVAN_PRESETS: Record<string, FlexoidConfig> = {
  // has shut the gate at sunset for nineteen years; nobody has ever been one minute late twice
  Gatecaptain: {
    features: 'hawk',
    build: 'athletic',
    body: { height: 1.84, shoulders: 1.08, chest: 1.08, arms: 1.08 },
    colors: { skin: '#a8714a', hair: '#1c1512', eyes: '#4a3018' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'short', beard: 'full', hat: 'spikehelm', top: 'mirrormail', bottom: { id: 'salwar', colors: { main: '#2f4a5c' } }, boots: 'curlboots', gloves: 'bracers', hip: { id: 'scabbard', colors: { scabbard: '#3f2a4a', metal: '#c9a14a' } } },
  },
  // the coins are her own, and she can tell by ear if one is missing
  Sanddancer: {
    features: 'heart',
    build: 'athletic',
    frame: 'feminine',
    body: { height: 1.67 },
    colors: { skin: '#c08a5e', hair: '#1a1210', eyes: '#3a5a3a', mouth: '#a8424a' },
    face: { brows: 'thin', lashes: 'full', mouth: 'smile' },
    parts: { hair: 'long', hat: { id: 'coincap', colors: { veil: '#e8d3a8' } }, top: 'coindress', bottom: { id: 'salwar', colors: { main: '#e8c86a', band: '#a3263c' } }, boots: { id: 'curlslippers', colors: { main: '#2f6f74', tuft: '#a3263c' } }, ears: 'hoop' },
  },
  // stops every night where the prince is about to open the door
  Storyteller: {
    features: 'long',
    age: 'elder',
    build: 'slight',
    body: { height: 1.74 },
    colors: { skin: '#b98a64', hair: '#e2ded4', eyes: '#4a3a20' },
    face: { brows: 'thick', mouth: 'smile', lines: 'heavy' },
    parts: { hair: 'balding', beard: 'long', hat: { id: 'turban', colors: { main: '#e9e2cf', cap: '#7a2c30', jewel: '#2f5f66' } }, top: 'stripedgown', bottom: 'salwar', boots: 'curlslippers' },
  },
  // forty days out and forty back, and never once the shorter way
  Roadmaster: {
    features: 'broad',
    build: 'heavy',
    body: { height: 1.77 },
    colors: { skin: '#9c6a45', hair: '#2a1d16', eyes: '#3a2818' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'smile', stubble: 'heavy', lines: 'light' },
    condition: 'worn',
    parts: { hair: 'short', beard: 'moustache', hat: 'keffiyeh', top: { id: 'thawb', colors: { main: '#c9b48c' } }, bottom: 'shinbreeches', boots: { id: 'curlboots', colors: { main: '#8a5a34', trim: '#3a2a1c' } }, cape: 'stripedcloak', hip: 'girdledagger' },
  },
};
