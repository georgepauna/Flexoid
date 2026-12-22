import { Matrix4, Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG, hyp, lerp, noise1, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { Ctx, registerPart } from './types';
import { BACK, band, creases, finer, FRONT, HIP_LENGTH, INK, joint, LAYER, legCover, near, OWN_THIGH, piping, pleatLines, ridge, rivets, seat, seatCover, shoulderCaps, armholeSeam, shoulderLift, skinAt, sleeveTube, skirt, skirtLines, SkirtOpts, spread, strokes, torsoEase, torsoStrokes, trouserLegs, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bodyLines, bustLines, collarTrim, cuffs, Fit, fitted, fittedSleeves, Line, neckline, rims, strapLine, torsoCover } from './tops';
import { legLines, outer } from './bottoms';
import { bootCovers, BootSpec, lacing, laceRows, seam, SHAFT, shaft, shoe, sole as bootSole, upper } from './boots';
import { bandFrame, gapOf, lineOf } from './hats';
import { hairOffsetAt, onHead, stand } from './hair';
import { backScale, baldric, Pt, stand as backStand, torsoSkin } from './back';
import { calfHem, capeSkin, cloak } from './capes';
import { drape, drapeSheet } from './drape';
import { belted } from './lie';
import { hipSkin, on, plate, plateBuckle, ringOn, waistGap } from './gear';
import { bloused, girdle } from './ancient';
import { dropStrap, hanger, hipHang, hung, onSkirt, overSkirts } from './historic';
import { filed } from './worlds';

/**
 * Europe north of the wine and the olive, in the age of iron: farms, hill forts and halls. The cloth is wool, woven in
 * checks and bordered on the tablets; the men wear trousers, the women a tube of a dress pinned on both shoulders over
 * a shift; shoes are cut from one piece of hide. What there is to show is bronze and gold: pins, rings, a belt of
 * links, a helmet with a beast on it. (What a Roman, a Greek or anyone on the Nile wears is in `ancient.ts`.)
 */

const _n = new Vector3();
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
export const BRONZE = '#b8873f', GOLD = '#d0a53e';

/** A leather belt at the waist of a tunic, run through a ring in front, its end hanging down over the skirt. */
function ringBelt(c: Ctx, strap: string, metal: string, off: number, shape: SkirtOpts, half = 0.018): void {
  const t = c.t.torso, L = t.length, mid = t.m('waist', -0.032);
  band(c, strap, t, mid - half / L, mid + half / L, off, 0.0048, { cols: 48 });
  const at = on(t, mid, FRONT, off + 0.0055), sk = hipSkin(c, at.p);
  ringOn(c.m(metal), at, half + 0.006, 0.0036, sk);
  if (c.torn) return;
  // (over the ring, down behind it and out below: the end lies on the skirt)
  const y = at.p.y, end = (dy: number, x: number) => onSkirt(c, shape, FRONT + x, y - dy, 0.004).p;
  sweep(c.m(strap), [at.p.clone().add(new Vector3(0.024, 0, -0.001)), at.p.clone().add(new Vector3(0.006, 0.006, 0.007)), at.p.clone().add(new Vector3(-0.008, -0.006, 0.006)), end(half + 0.03, 0.09), end(0.12, 0.13), end(0.19, 0.15)], (f): [number, number] => [(half - 0.004) * (1 - 0.35 * smoothstep(0.85, 1, f)), 0.002], (_q, f) => (f < 0.5 ? sk : c.rigid('Hips')), { cols: 5, caps: true, up: X });
}

/** A slit at the throat, bound along both edges and tied with a thong. */
export function throatSlit(c: Ctx, trim: string, thong: string, neck: Line, fit: Fit, deep = 0.075): void {
  const t = c.t.torso, L = t.length, hi = neck(FRONT) - 0.006 / L, lo = hi - deep / L;
  ridge(c, trim, t, lo - 0.012 / L, hi + 0.004 / L, FRONT, 0.08, (_k, th, tt) => fit(th, tt) + 0.0006, 0.0014, 8);
  strokes(c, 'ink', t, (th, tt) => fit(th, tt) + 0.0026, [[lo, hi + 0.004 / L, FRONT, FRONT]], { taper: false, width: 0.0034, n: 8 });
  if (c.ragged) return;
  const at = on(t, hi - 0.004 / L, FRONT, fit(FRONT, hi) + 0.005), sk = skinAt(t, hi);
  ball(c.m(thong), facing(at.p, at.n, [0.0062, 0.0052, 0.0042]), sk, { rows: 4, cols: 6 });
  for (const s of [1, -1]) {
    const q = on(t, hi - 0.05 / L, FRONT + s * 0.09, fit(FRONT, lo) + 0.004);
    sweep(c.m(thong), [at.p.clone(), at.p.clone().lerp(q.p, 0.5).add(new Vector3(s * 0.004, 0, 0.003)), q.p], 0.0021, sk, { cols: 4, caps: true });
  }
}

/** The folds a bloused wool body falls in: the pull lines of a tunic above its belt, front and back. */
export function woolFolds(c: Ctx, fit: Fit): void {
  const t = c.t.torso, off: Fit = (th, tt) => fit(th, tt) + 0.0004;
  torsoStrokes(c, 'ink', off, [[t.m('waist', 0.075), t.m('waist', 0.032), 1.3, 0.72], [t.m('waist', 0.105), t.m('waist', 0.08), 1.08, 0.3], [t.m('chest', 0.07), t.m('chest', 0.03), 1.38, 0.85]]);
  torsoStrokes(c, 'ink', off, [[t.m('waist', 0.08), t.m('waist', 0.04), 1.3, 0.7], [t.m('chest', 0.06), t.m('chest', 0.03), 1.3, 0.8]], {}, BACK);
  bustLines(c, 'ink', fit);
}

registerPart({
  id: 'checkedtunic',
  slot: 'top',
  ...filed('ancient europe'),
  label: 'Checked tunic',
  about: 'A long-sleeved wool tunic to the middle of the thigh, woven in checks, with a plain border at the neck, the cuffs and the hem, a slit at the throat tied with a thong, and a leather belt run through a bronze ring: what a farmer, a smith or a spearman of the north puts on every day.',
  walks: ['labourer', 'townsfolk', 'traveller', 'guard', 'rogue', 'performer'],
  tags: ['skirted', 'sleeves'],
  channels: { main: { label: 'Checked wool', color: '#a8683f', kind: 'check' }, trim: { label: 'Woven border', color: '#d9c794' }, belt: { label: 'Belt & thong', color: '#3a2a1c', kind: 'leather' }, ring: { label: 'Belt ring', color: BRONZE, kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, O = LAYER.top + 0.001, waist = t.m('waist', -0.03), fit = bloused(c, O, waist, 0.009), neck = neckline(c, 0.006);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt));
    collarTrim(c, 'trim', neck, O, 0.013);
    throatSlit(c, 'trim', 'belt', neck, fit);
    woolFolds(c, fit);
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - 0.26, offset: O, flare: 0.05, pleats: 6, pleatDepth: 0.012, cols: 48, ...HIP_LENGTH, bloom: 0.01 };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.9, 1], extra: 0.0022 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.25, 0.86]);
    const end = c.t.armL.m('wrist', -0.012), sl = fitted(c, O, { tight: 0.004, slack: 0.005, folds: 0.003 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    if (!c.ragged) cuffs(c, 'trim', end, sl(0, end) - 0.0006, 0.026, 0.003);
    ringBelt(c, 'belt', 'ring', O + 0.001, shape);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.06)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'tubedress',
  slot: 'top',
  ...filed('ancient europe'),
  label: 'Dress pinned on both shoulders',
  about: 'A tube of checked wool to the ankle, held up by a big bronze pin on either shoulder with a string of amber and glass beads hanging from one to the other, girdled with a woven cord over a long-sleeved linen shift: a woman of the farm, of the hall or of the grove.',
  walks: ['townsfolk', 'labourer', 'gentry', 'learned', 'performer', 'traveller'],
  frame: 'feminine',
  tags: ['skirted', 'sleeves'],
  channels: { main: { label: 'Checked wool', color: '#5f7a5c', kind: 'check' }, trim: { label: 'Borders & girdle', color: '#c9a24e' }, shift: { label: 'Shift', color: '#ece3cf' }, pins: { label: 'Shoulder pins', color: BRONZE, kind: 'metal' }, beads: { label: 'Beads', color: '#d07a26', kind: 'plastic' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, S = LAYER.top - 0.003, O = LAYER.top + 0.0035, waist = t.m('waist', -0.03);
    underBriefs(c, 'main');
    // the shift, close to the neck and to the wrist
    const collar = neckline(c, 0.012);
    bodice(c, 'shift', t.m('chest', -0.1), collar, S, undefined, 20);
    piping(c, 'shift', t, (f) => [collar(f * TAU) - 0.002 / L, f * TAU], S + 0.0006, 0.0026, 48, 4);
    const end = c.t.armL.m('wrist', -0.016), sl = fitted(c, S, { tight: 0.002, slack: 0.005, folds: 0.003 });
    fittedSleeves(c, 'shift', end, sl, { ink: 'ink', neck: collar });
    // the tube
    const line = strapLine(c, 0.12, 0.085, 0.055, 1, 0.034), fit = bloused(c, O, waist, 0.006);
    bodice(c, 'main', waist, line, (_k, th, tt) => fit(th, tt));
    collarTrim(c, 'trim', line, O, 0.015);
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[waist + 0.03 / L, t.m('chest', 0.0), 0.36, 0.5], [waist + 0.03 / L, t.m('chest', -0.03), 0.92, 0.86]], { width: 0.0017 });
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[waist + 0.03 / L, t.m('chest', 0.0), 0.4, 0.5], [waist + 0.03 / L, t.m('chest', -0.03), 0.95, 0.9]], { width: 0.0017 }, BACK);
    bustLines(c, 'ink', fit, { under: false });
    // a pin on each strap, and the beads strung from one to the other
    const cut = line.cut!, lift = shoulderLift(c), th0 = 0.72, sk = torsoSkin(c);
    const high = (cut.neck(th0) + cut.over(0.72)) / 2, tp = Math.max(high, cut.neck(th0) - 0.02 / L);
    for (const th of [th0, Math.PI - th0]) {
      const at = on(t, tp, th, O + 0.003 + lift(th, tp)), s = sk(at.p).slice();
      ball(c.m('pins'), facing(at.p, at.n, [0.018, 0.018, 0.006]), s, { rows: 5, cols: 12 });
      ball(c.m('beads'), facing(at.p.clone().addScaledVector(at.n, 0.0045), at.n, [0.0066, 0.0066, 0.0046]), s, { rows: 4, cols: 8 });
      // (its long foot, and the spring at the other end)
      sweep(c.m('pins'), [at.p.clone().addScaledVector(at.n, 0.003), at.p.clone().addScaledVector(at.n, 0.007).add(new Vector3(0, -0.016, 0)), at.p.clone().addScaledVector(at.n, 0.002).add(new Vector3(0, -0.033, 0.002))], (f) => 0.0036 * (1 - 0.4 * f), s, { cols: 5, caps: true });
    }
    const N = c.torn ? 0 : c.ragged ? 11 : 17;
    for (let i = 1; i < N; i++) {
      const f = i / 17, u = 2 * f - 1, th = lerp(th0, Math.PI - th0, f), low = t.m('chest', -0.018), tt = lerp(low, tp - 0.02 / L, Math.pow(Math.abs(u), 1.7));
      const at = on(t, tt, th, fit(th, tt) + 0.0062), big = i % 4 === 0;
      ball(c.m(i % 2 ? 'beads' : 'pins'), facing(at.p, at.n, big ? 0.0095 : 0.0066), sk(at.p).slice(), { rows: 4, cols: 7 });
    }
    const shape: SkirtOpts = { top: t.sOf(waist), hem: 0.075, offset: O, flare: 0.2, pleats: 10, pleatDepth: 0.02, cols: 60, clear: 0.02, seat: 0.08, bloom: 0.006, ...OWN_THIGH };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.945, 1], extra: 0.0026 });
    skirt(c, 'trim', { ...shape, range: [0.908, 0.922], extra: 0.0016, lip: 0 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.08, 0.89]);
    girdle(c, 'trim', t.m('waist', -0.022), O + 0.002, 0.0046, 0.2);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.06)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.016))],
});

registerPart({
  id: 'mailshirt',
  slot: 'top',
  ...filed('ancient europe'),
  label: 'Mail shirt',
  about: 'A shirt of iron rings to the hip with short sleeves and a second layer laid over the shoulders, its two flaps held across the breast by a bronze hook in the shape of a snake with a head at either end; a wool tunic shows at the arms and the hem. Only a chief\'s own men have one.',
  walks: ['guard'],
  tags: ['outer', 'skirted', 'ease', 'longsleeve', 'thicksleeves'],
  channels: { mail: { label: 'Mail', color: '#868d95', kind: 'mail' }, edge: { label: 'Edging & belt', color: '#4a3020', kind: 'leather' }, tunic: { label: 'Tunic', color: '#8a4a34', kind: 'check' }, hook: { label: 'Hook & buckle', color: BRONZE, kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.003, ease = torsoEase(c);
    const fit: Fit = (th, tt) => O + ease(th, tt), waist = t.m('waist', -0.03), neck = neckline(c, 0.004);
    underBriefs(c, 'tunic');
    bodice(c, 'mail', waist, neck, (_k, th, tt) => fit(th, tt));
    c.loft('tunic', 'torso', { from: (th) => neck(th) - 0.014 / L, to: t.m('neckBase', 0.012), steps: 4, lipEnd: 0.005, offset: (k) => lerp(O, 0.0115, Math.pow(k, 0.7)) });
    // short sleeves of mail over the long ones of the tunic
    const wrist = arm.m('wrist', -0.012), end = arm.m('bicep', 0.03);
    const sl = fitted(c, O, { tight: 0.002, slack: 0 }), us = fitted(c, LAYER.top - 0.002, { tight: 0.002, slack: 0.005, folds: 0.0035 });
    fittedSleeves(c, 'mail', end, sl, { neck, lip: 0.008 });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      band(c, 'edge', tube, end - 0.014 / AL, end + 0.003 / AL, sl(0, end) + 0.0004, 0.0026);
      c.loft('tunic', tube, { from: end - 0.02 / AL, to: wrist, offset: (_k, th, tt) => us(th, tt), lipEnd: 0.006, rows: finer(arm, arm.m('elbow'), 24) });
      joint(c, 'ink', tube, arm.m('elbow'), 0, us, { count: 3, reach: 0.035, arc: 1.2 });
    });
    // one skirt, the mail to two thirds of it and the tunic below
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - 0.26, offset: O - 0.001, flare: 0.04, cols: 48, ...HIP_LENGTH, bloom: 0.008, rows: 16 }, M = 0.7;
    skirt(c, 'tunic', shape);
    skirt(c, 'mail', { ...shape, range: [0, M], extra: 0.0042 });
    skirt(c, 'edge', { ...shape, range: [M - 0.035, M + 0.012], extra: 0.0058, lip: 0.003 });
    for (const [v, a, b] of [[0.2, -1.7, -0.4], [0.4, -1.4, -0.2], [0.3, 0.5, 1.6], [0.52, 0.3, 1.3]]) skirt(c, 'ink', { ...shape, range: [v, v + 0.012], extra: 0.0052, lip: 0, theta: [BACK + a, BACK + b] });
    // the doubling: round the neck and over both shoulders, open in front
    // (measured from high on the neck: from any lower the line over an arm would only start beyond the shoulder)
    const dr = drape(c, O + 0.0085, O + 0.0035, 0.098), U = 0.054, flap = (phi: number) => {
      const f = Math.abs(((phi - FRONT + Math.PI * 3) % TAU) - Math.PI);
      return lerp(U + 0.018, U + 0.15 - 0.02 * Math.pow(Math.abs(Math.cos(phi)), 3), smoothstep(0.1, 0.3, f)) - (c.torn ? 0.06 * near(phi, Math.PI + 0.3, 0.7) : 0);
    };
    drapeSheet(c, 'mail', dr, () => U - 0.012, flap, () => 0, { rows: 11, cols: 88, lip: 0.007 });
    drapeSheet(c, 'edge', dr, (phi) => flap(phi) - 0.012, (phi) => flap(phi) + 0.003, () => 0.0016, { rows: 2, cols: 88, lip: 0.006 });
    // the hook: a bar with a snake's head turned up at one end and down at the other, on a stud in the middle
    const P = (phi: number, s: number, e = 0.0075) => dr.at(FRONT + phi, U + s, e, new Vector3()), ch = c.rigid('Chest'), bent = c.ragged ? 0.012 : 0;
    sweep(c.m('hook'), [P(-0.36, 0.062), P(-0.42, 0.078), P(-0.32, 0.09), P(0, 0.085 + bent, 0.013), P(0.32, 0.08 + bent), P(0.42, 0.092 + bent), P(0.36, 0.108 + bent)], (f) => 0.0036 + 0.0016 * Math.pow(Math.abs(2 * f - 1), 6), ch, { cols: 6, caps: true });
    for (const [phi, s] of [[-0.36, 0.06], [0.36, 0.11 + bent]]) ball(c.m('hook'), facing(P(phi, s, 0.008), dr.normal(FRONT + phi, U + s, _n), [0.0068, 0.0082, 0.0052]), ch, { rows: 4, cols: 7 });
    ball(c.m('hook'), facing(P(0, 0.085 + bent, 0.015), dr.normal(FRONT, U + 0.085, _n), [0.0085, 0.0085, 0.005]), ch, { rows: 4, cols: 9 });
    // the weight of it is carried on a belt
    const b0 = t.m('waist', -0.055), b1 = t.m('waist', -0.012);
    c.loft('edge', 'torso', { from: b0, to: b1, steps: 5, cols: 44, offset: (k, th, tt) => fit(th, tt) + 0.0045 + 0.005 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    plateBuckle(c, 'hook', on(t, (b0 + b1) / 2, FRONT, fit(FRONT, b0) + 0.0095), 0.048, 0.044);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.045)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'bandedtunic',
  slot: 'top',
  ...filed('ancient europe'),
  label: 'Tunic with woven bands',
  about: 'A tunic of fine dyed wool to the knee with broad patterned bands down the front, round the hem and on the cuffs, little gold plates sewn along them, and a belt set with bronze plates: what the lord of a hill fort feasts in, or the singer he has dressed for it.',
  walks: ['gentry', 'performer'],
  tags: ['skirted', 'sleeves'],
  channels: { main: { label: 'Dyed wool', color: '#2f4d6b' }, band: { label: 'Woven bands', color: '#9a3328' }, gold: { label: 'Gold thread & plates', color: GOLD, kind: 'metal' }, belt: { label: 'Belt', color: '#3a2418', kind: 'leather' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.001, waist = t.m('waist', -0.03), fit = bloused(c, O, waist, 0.008), neck = neckline(c, 0.004);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt));
    collarTrim(c, 'band', neck, O, 0.02);
    piping(c, 'gold', t, (f) => [neck(f * TAU) - 0.021 / L, f * TAU], O + 0.0014, 0.0016, 56, 4);
    // the band down the front, a gold line along either edge and the plates down the middle
    const W = 0.17, up = neck(FRONT) - 0.014 / L;
    c.loft('band', 'torso', { from: () => waist - 0.004 / L, to: () => up, theta: [FRONT - W, FRONT + W], rows: 24, cols: 6, tear: false, offset: (_k, th, tt) => fit(th, tt) + 0.0014 });
    for (const s of [1, -1]) strokes(c, 'gold', t, (th, tt) => fit(th, tt) + 0.0022, [[waist + 0.012 / L, up, FRONT + s * (W - 0.02), FRONT + s * (W - 0.02)]], { taper: false, width: 0.0026, n: 14 });
    const lozenge = (at: Pt, r: number, s: ReturnType<typeof skinAt>) => ball(c.m('gold'), facing(at.p, at.n, [r, r * 1.25, r * 0.4]), s, { rows: 2, cols: 4 });
    for (let tt = waist + 0.05 / L, i = 0; tt < up - 0.012 / L; tt += 0.034 / L, i++) if (!c.ragged || c.rand(20 + i) > 0.45) lozenge(on(t, tt, FRONT, fit(FRONT, tt) + 0.0022), 0.0085, skinAt(t, tt));
    woolFolds(c, fit);
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - 0.4, offset: O, flare: 0.07, pleats: 8, pleatDepth: 0.013, cols: 56, ...HIP_LENGTH, bloom: 0.01 };
    skirt(c, 'main', shape);
    skirt(c, 'band', { ...shape, theta: [FRONT - W, FRONT + W], range: [0.02, 0.87], extra: 0.0014, lip: 0, cols: 4 });
    skirt(c, 'band', { ...shape, range: [0.86, 1], extra: 0.0022 });
    for (const [a, b] of [[0.852, 0.864], [0.97, 0.982]]) skirt(c, 'gold', { ...shape, range: [a, b], extra: 0.0032, lip: 0 });
    for (const s of [1, -1]) skirt(c, 'gold', { ...shape, theta: [FRONT + s * (W - 0.02) - 0.011, FRONT + s * (W - 0.02) + 0.011], range: [0.04, 0.855], extra: 0.0022, lip: 0, cols: 1 });
    skirtLines(c, 'ink', shape, pleatLines(shape).filter((a) => Math.abs(a - FRONT) > W + 0.05), [0.2, 0.82]);
    // (even steps along the hem, which is not round)
    const rim = Array.from({ length: 121 }, (_, i) => onSkirt(c, shape, FRONT + (i / 120) * TAU, lerp(shape.top, shape.hem, 0.917)).p), run = [0];
    for (let i = 1; i <= 120; i++) run.push(run[i - 1] + rim[i].distanceTo(rim[i - 1]));
    for (let i = 0, j = 0; i < 26; i++) {
      while (run[j + 1] < (run[120] * i) / 26) j++;
      if (c.ragged && c.rand(60 + i) < 0.4) continue;
      const step = run[j + 1] - run[j], a = FRONT + ((j + ((run[120] * i) / 26 - run[j]) / step) / 120) * TAU, w = (0.0075 / step / 120) * TAU;
      skirt(c, 'gold', { ...shape, theta: [a - w, a + w], range: [0.898, 0.938], extra: 0.0036, lip: 0, cols: 1, rows: 40 });
    }
    const end = arm.m('wrist', -0.01), sl = fitted(c, O, { tight: 0.004, slack: 0.005, folds: 0.003 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    if (!c.ragged) {
      cuffs(c, 'band', end, sl(0, end) - 0.0004, 0.05, 0.0026);
      c.sides((side) => { for (const x of [0.05, 0.006]) piping(c, 'gold', c.tube('arm', side), (f) => [end - x / AL, f * TAU], sl(0, end) + 0.0014, 0.0017, 20, 4); });
    }
    // the belt, plated all round
    const mid = t.m('waist', -0.032), h = 0.022;
    band(c, 'belt', t, mid - h / L, mid + h / L, O + 0.0015, 0.0046, { cols: 48 });
    for (const th of spread(FRONT + 0.42, FRONT + TAU - 0.42, 13)) {
      if (c.torn && c.rand(90 + Math.round(th * 10)) < 0.35) continue;
      const at = on(t, mid, th, O + 0.0062);
      plate(c.m('gold'), at, Y, 0.017, 0.033, 0.0032, hipSkin(c, at.p));
    }
    const hook = on(t, mid, FRONT, O + 0.0066), hs = hipSkin(c, hook.p);
    ball(c.m('gold'), facing(hook.p, hook.n, [0.03, 0.021, 0.0055]), hs, { rows: 6, cols: 14 });
    for (const s of [1, -1]) ball(c.m('band'), facing(hook.p.clone().add(new Vector3(s * 0.014, 0, 0)).addScaledVector(hook.n, 0.0048), hook.n, [0.006, 0.006, 0.0036]), hs, { rows: 4, cols: 8 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.06)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.01))],
});

/** A cord laid in a spiral on the chest, from the outside in. */
function spiral(c: Ctx, channel: string, tc: number, thc: number, r: number, off: Fit, dir: number, start: number, turns = 2): void {
  const t = c.t.torso, ring = t.ring(tc), wide = (ring.r[0] + ring.r[2]) / 2;
  piping(c, channel, t, (f) => {
    const q = r * (1 - 0.86 * f), a = start + dir * turns * TAU * f;
    return [tc + (q * Math.sin(a)) / t.length, thc + (q * Math.cos(a)) / wide];
  }, off, 0.0039, Math.round(turns * 14), 5);
}

registerPart({
  id: 'seergown',
  slot: 'top',
  ...filed('ancient europe'),
  label: 'Seer\'s gown',
  about: 'A long gown of undyed wool with wide sleeves, three spirals worked on the breast in green cord and a border of the same at the neck, the cuffs and the hem, tied with a cord that has three bronze charms hanging from it: a seer, a judge of the tribe, a teller of long tales.',
  walks: ['learned', 'performer'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Wool', color: '#ded5bd' }, trim: { label: 'Worked borders', color: '#4f6f4a' }, cord: { label: 'Cord', color: '#6b4a2c', kind: 'cloth' }, charm: { label: 'Charms', color: BRONZE, kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.004, waist = t.m('waist', -0.03), fit = bloused(c, O, waist, 0.007), neck = neckline(c, 0.012);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt));
    collarTrim(c, 'trim', neck, O, 0.024);
    // three spirals that turn into one another
    const on2: Fit = (th, tt) => fit(th, tt) + 0.0008, mid = t.m('chest', 0.012);
    for (let i = 0; i < 3; i++) {
      const a = 90 * DEG + (i * TAU) / 3, wide = (t.ring(mid).r[0] + t.ring(mid).r[2]) / 2;
      if (c.torn && i === 2) continue;
      spiral(c, 'trim', mid + (0.043 * Math.sin(a)) / L, FRONT + (0.043 * Math.cos(a)) / wide, 0.038, on2, 1, a + Math.PI, 1.6);
    }
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[waist + 0.045 / L, t.m('chest', -0.05), 0.42, 0.55], [t.m('waist', 0.075), t.m('waist', 0.035), 1.3, 0.8], [t.m('chest', 0.08), t.m('chest', 0.03), 1.36, 0.9]]);
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[waist + 0.045 / L, t.m('chest', 0.02), 0.3, 0.4], [t.m('waist', 0.08), t.m('waist', 0.04), 1.3, 0.75]], {}, BACK);
    bustLines(c, 'ink', fit, { under: false });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: 0.06, offset: O, flare: 0.27, pleats: 9, pleatDepth: 0.028, cols: 54, clear: 0.034, seat: 0.09, bloom: 0.008, ...OWN_THIGH };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.945, 1], extra: 0.003 });
    skirt(c, 'trim', { ...shape, range: [0.905, 0.92], extra: 0.002, lip: 0 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.12, 0.89]);
    girdle(c, 'cord', t.m('waist', -0.022), O + 0.002, 0.005, 0.26);
    // the charms: a wheel, a crescent and a leaf, on strings of three lengths at the left hip
    const hips = c.rigid('Hips');
    for (let i = 0; i < (c.torn ? 1 : 3); i++) {
      const th = FRONT - 0.62 - i * 0.17, y = shape.top - 0.105 - 0.026 * ((i + 1) % 3), at = onSkirt(c, shape, th, y, 0.006), top = on(t, t.m('waist', -0.026), th, O + 0.007);
      sweep(c.m('cord'), [top.p, onSkirt(c, shape, th, lerp(top.p.y, y, 0.55), 0.006).p, at.p], 0.0017, hips, { cols: 4 });
      if (i === 0) ringOn(c.m('charm'), at, 0.0125, 0.0026, hips), ball(c.m('charm'), facing(at.p, at.n, [0.012, 0.0024, 0.002]), hips, { rows: 3, cols: 6 }), ball(c.m('charm'), facing(at.p, at.n, [0.0024, 0.012, 0.002]), hips, { rows: 3, cols: 6 });
      else if (i === 1) sweep(c.m('charm'), spread(200 * DEG, 340 * DEG, 7).map((a) => new Vector3(Math.cos(a) * 0.013, Math.sin(a) * 0.013 + 0.012, 0).applyMatrix4(facing(at.p, at.n))), (f): [number, number] => [0.0012 + 0.0042 * Math.sin(Math.PI * f), 0.0018], hips, { cols: 5, caps: true, up: at.n });
      else ball(c.m('charm'), facing(at.p, at.n, [0.008, 0.0145, 0.0026]), hips, { rows: 5, cols: 8 });
    }
    // sleeves close to the elbow, then wide
    const end = arm.m('wrist', -0.004), el = arm.m('elbow');
    const bell: Fit = (th, tt) => {
      const k = smoothstep(el - 0.05 / AL, end, tt);
      return O - 0.006 + 0.018 * k + 0.058 * Math.pow(k, 1.5) * Math.pow(near(th, 270 * DEG, 1.5), 1.3);
    };
    shoulderCaps(c, 'main', bell(90 * DEG, arm.m('shoulder')), neck);
    armholeSeam(c, 'ink', bell);
    c.sides((side) => {
      const tube = c.tube('arm', side);
      sleeveTube(c, 'main', tube, end, bell, { lip: 0.008, rows: 28 });
      if (!c.ragged) c.loft('trim', tube, { from: end - 0.036 / AL, to: end + 0.002 / AL, steps: 3, offset: (_k, th, tt) => bell(th, Math.min(tt, end)) + 0.003 });
      strokes(c, 'ink', tube, (th, tt) => bell(th, tt) + 0.0006, [[arm.m('elbow', 0.05), end - 0.05 / AL, 250 * DEG, 262 * DEG], [arm.m('elbow', 0.08), end - 0.05 / AL, 292 * DEG, 284 * DEG], [arm.m('shoulder', 0.03), arm.m('shoulder', 0.08), 285 * DEG, 372 * DEG]]);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.06)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('elbow', 0.05))],
});

registerPart({
  id: 'fleecejerkin',
  slot: 'top',
  ...filed('ancient europe'),
  label: 'Fleece jerkin',
  about: 'A sleeveless coat of sheepskin to the hip with the wool inside, showing thick and pale at the neck, the armholes, the front and the hem, drawn together over the chest with a thong: a herdsman, a charcoal burner, a cattle thief.',
  walks: ['rogue', 'labourer', 'traveller', 'guard'],
  tags: ['ease'],
  channels: { main: { label: 'Skin', color: '#8f6540', kind: 'leather' }, fleece: { label: 'Fleece', color: '#dccfb2', kind: 'fur' }, thong: { label: 'Thong', color: '#33231a', kind: 'leather' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top + 0.001, ease = torsoEase(c), fit: Fit = (th, tt) => O + ease(th, tt);
    const line = strapLine(c, 0.118, 0.045, 0.015, 1, 0.044), cut = line.cut!, hem = t.m('hips', 0.005);
    bodice(c, 'main', hem, line, (_k, th, tt) => fit(th, tt));
    const tuft = (a: number, h: number) => (h + 0.0045 * noise1(a * 6 + 2)) * (c.ragged ? 0.8 : 1), round = (k: number) => Math.sqrt(Math.max(0, Math.sin(Math.PI * k)));
    c.loft('fleece', 'torso', { from: (th) => hem - (0.016 + 0.006 * noise1(th * 8)) / L, to: hem + 0.014 / L, steps: 4, cols: 48, tear: false, offset: (k, th, tt) => fit(th, tt) - 0.002 + tuft(th, 0.0085) * round(k) });
    c.loft('fleece', 'torso', { from: (th) => cut.neck(th) - 0.016 / L, to: (th) => cut.neck(th) + 0.007 / L, steps: 4, cols: 60, tear: false, offset: (k, th) => O - 0.001 + tuft(th + 3, 0.0095) * round(k) });
    rims(c, 'fleece', cut, () => O + 0.0005, 0.0085);
    // the two fronts meet: a roll of wool down each, the dark of the gap between, and the thong across
    const top = cut.neck(FRONT) - 0.012 / L;
    strokes(c, 'ink', t, (th, tt) => fit(th, tt) + 0.0008, [[hem, top, FRONT, FRONT]], { taper: false, width: 0.008, n: 18 });
    for (const s of [1, -1]) c.loft('fleece', 'torso', { from: hem - 0.008 / L, to: () => top + 0.004 / L, theta: s > 0 ? [FRONT + 0.012, FRONT + 0.17] : [FRONT - 0.17, FRONT - 0.012], rows: 30, cols: 5, tear: false, offset: (_k, th, tt) => fit(th, tt) - 0.001 + (0.0085 + 0.004 * noise1(tt * 70 + s * 9)) * round((Math.abs(th - FRONT) - 0.012) / 0.158) });
    const n = c.torn ? 2 : c.ragged ? 4 : 5, a = t.m('waist', 0.0), b = t.m('chest', 0.045), H = 0.25;
    for (let i = 0; i < n; i++) {
      const t0 = lerp(b, a, i / 5), t1 = lerp(b, a, (i + 1) / 5), over: Fit = (th, tt) => fit(th, tt) + 0.0012 + 0.0105 * smoothstep(0.23, 0.12, Math.abs(th - FRONT));
      for (const s of [1, -1]) piping(c, 'thong', t, (f) => [lerp(t0, t1, f), FRONT + s * lerp(-H, H, f)], over, 0.0024, 9, 4);
      for (const s of [1, -1]) rivets(c, 'thong', t, t0, [FRONT + s * H], (th, tt) => fit(th, tt) + 0.0008, 0.0042);
    }
    bodyLines(c, 'ink', fit, hem + 0.02 / L, { front: 0.34 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.01), c.t.torso.m('collar', -0.13))],
});

const trewsEnd = (c: Ctx) => c.t.legL.m('ankle', -0.032);
registerPart({
  id: 'checkedtrousers',
  slot: 'bottom',
  ...filed('ancient europe'),
  label: 'Checked trousers',
  about: 'Wool trousers woven in checks, held by a leather belt cord and bound to the shin with strips of plain wool crossed from the knee to the ankle: farmer, rider and spearman all wear them, and the south laughs at them.',
  walks: ['labourer', 'townsfolk', 'traveller', 'guard', 'rogue', 'gentry', 'performer'],
  tags: ['trousers'],
  channels: { main: { label: 'Checked wool', color: '#7d7a4e', kind: 'check' }, strip: { label: 'Bindings', color: '#b59a6a' }, cord: { label: 'Cord', color: '#3a2a1c', kind: 'leather' }, ink: INK },
  build(c) {
    const B = LAYER.bottom + 0.001, leg = c.t.legL, L = leg.length, top = seat(c, 'main', B), end = trewsEnd(c), knee = leg.m('knee', 0.01), fold = creases(leg, knee, BACK, 0.0035);
    // full in the thigh, close where it is bound
    const k0 = leg.m('knee', 0.06), off: Fit = (th, t) => B + 0.0075 * smoothstep(0.02, 0.2, t) * (1 - 0.85 * smoothstep(knee, k0, t)) + (t > 0 ? fold(th, t) : 0);
    trouserLegs(c, 'main', end, (_k, th, t) => off(th, t), 0.006, finer(leg, knee, 26, 0.14));
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), n = 4, lost = c.torn && sgn < 0 ? 2 : 0;
      ridge(c, 'main', tube, leg.m('hip', 0.03), k0, outer(sgn), 0.07, (_k, th, t) => off(th, t), 0.0018, 18);
      const lo = end - 0.018 / L, hi = k0 + 0.012 / L;
      for (let i = lost; i < n; i++) {
        const t0 = lerp(hi, lo, i / n), t1 = lerp(hi, lo, (i + 1) / n);
        for (const s of [1, -1]) c.loft('strip', tube, { from: (th) => lerp(t0, t1, wound(th, s)) - 0.0075 / L, to: (th) => lerp(t0, t1, wound(th, s)) + 0.0075 / L, steps: 2, cols: 24, theta: [BACK - TAU, BACK], tear: false, offset: (k, th, t) => off(th, t) + (s > 0 ? 0.0012 : 0.0024) + 0.0012 * Math.sin(Math.PI * k) });
      }
      // tied off under the knee and at the ankle
      if (!lost) band(c, 'strip', tube, hi - 0.012 / L, hi + 0.004 / L, off(0, hi) + 0.001, 0.0036);
      band(c, 'strip', tube, lo - 0.004 / L, lo + 0.012 / L, off(0, lo) + 0.001, 0.0036);
      legLines(c, 'ink', tube, sgn, off, k0, { stack: false });
      joint(c, 'ink', tube, leg.m('knee', -0.005), BACK, off, { count: 2, reach: 0.03, arc: 1.1 });
    });
    band(c, 'main', 'torso', top - 0.03, top + 0.002, B, 0.0048);
    piping(c, 'cord', 'torso', (f) => [top - 0.014, f * TAU], B + 0.0052, 0.0026, 40, 4);
    for (const s of [1, -1]) strokes(c, 'ink', 'torso', B + 0.0005, [[top - 0.035, top * 0.45, FRONT + s * 0.36, FRONT + s * 0.2]], { taper: false, width: 0.0016 });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(trewsEnd(c))],
});
/** How far down its turn a strip is that goes round a leg from the back to the back, by either side. */
function wound(th: number, s: number): number {
  const f = (th - (BACK - TAU)) / TAU;
  return s > 0 ? f : 1 - f;
}

const HIDESHOE: BootSpec = { off: 0.0062, top: 0.036, topFn: (th) => -0.012 * near(th, FRONT, 1.1), sole: 0.005, margin: 0.0012, toe: 'round', throat: 0.034, shaftOff: () => SHAFT + 0.0008, crisp: 0.5 };
registerPart({
  id: 'hideshoes',
  slot: 'boots',
  ...filed('ancient europe'),
  label: 'Laced hide shoes',
  about: 'Shoes cut from one piece of cowhide, slit into loops along both sides and drawn together over the foot by a single thong, a twist of raw wool showing round the ankle: every foot in the village, from the byre to the hall.',
  walks: ['labourer', 'townsfolk', 'learned', 'gentry', 'guard', 'rogue', 'traveller', 'performer'],
  channels: { main: { label: 'Hide', color: '#8a5f3a', kind: 'leather' }, thong: { label: 'Loops & thong', color: '#3d2918', kind: 'leather' }, wool: { label: 'Wool at the ankle', color: '#d2c4a4', kind: 'fur' } },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, HIDESHOE), { ft } = sh, seed = sgn > 0 ? 0 : 17;
      upper(sh, 'main');
      bootSole(sh, 'main');
      shaft(sh, 'main');
      // the wool the shoe is stuffed with
      if (!(c.torn && sgn < 0)) shaft(sh, 'wool', (k, th) => -0.0005 + (0.005 + 0.004 * noise1(th * 6 + seed)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))), { from: (th) => sh.leg.m('ankle', -HIDESHOE.top - 0.013 + 0.012 * near(th, FRONT, 1.1)), to: (th) => sh.leg.m('ankle', -HIDESHOE.top + 0.008 + 0.012 * near(th, FRONT, 1.1)), steps: 4, cols: 24, lipStart: 0, rows: undefined });
      // the loops: a strap from the sole up to the thong, five to a side
      const zs = [0.06, 0.078, 0.096, 0.114, 0.13];
      for (const z of zs) for (const s of [1, -1]) seam(sh, 'thong', (f) => [sh.fz(z - 0.012 * (1 - f)), (90 + s * lerp(82, 20, f)) * DEG], 0.0004, 0.0021, 7);
      lacing(c, 'thong', null, laceRows(sh, 0.13 * ft, 0.03, 0.0125, 0.018), { r: 0.0021, lift: 0.0034, bow: c.ragged ? 0 : 0.026 });
      // gathered over the heel with a stitch
      seam(sh, 'thong', (f) => [sh.fz(lerp(-0.036, -0.03, f)), (90 + lerp(-70, 70, f)) * DEG], 0.0004, 0.0015, 6);
    });
  },
  covers: (c) => bootCovers(c, HIDESHOE),
});

// ---- on the head -------------------------------------------------------------------------------

type Profile = [number, number][];
/** What the two helmets share: the bowl by its profile, a rolled brow, a small guard over the nape and hinged cheek pieces with three bosses. */
function helmet(c: Ctx, prof: Profile, o: { tilt?: number; boss: string }): Matrix4 {
  const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.002;
  const m = bandFrame(c, line - 0.012, g, { tilt: o.tilt ?? -3 });
  // a battered one has had a blow on one side
  const dent = (p: Vector3, a: number) => {
    if (!c.ragged) return;
    const w = near(a, 25 * DEG, 0.6) * smoothstep(0.03, 0.09, p.y) * smoothstep(0.17, 0.12, p.y);
    p.x *= 1 - 0.09 * w, p.z *= 1 - 0.05 * w;
  };
  lathe(c.m('main'), prof, m, hd, { cols: 40, warp: dent });
  lathe(c.m('trim'), [[1.03, -0.007], [1.058, -0.004], [1.06, 0.006], [1.05, 0.013], [1.034, 0.014]], m, hd, { cols: 40 });
  const W = 72 * DEG;
  const sag = (p: Vector3, a: number) => {
    // (it runs out to nothing at either end)
    const e = Math.sqrt(Math.max(0, Math.cos(((a - BACK) / W) * 90 * DEG))), h = hyp(p.x, p.z), f = h > 1.03 ? (1.03 + (h - 1.03) * e) / h : 1;
    p.x *= f, p.z *= f, p.y -= 0.02 * e * Math.pow(Math.max(0, h - 1.03) / 0.24, 2);
  };
  lathe(c.m('main'), [[1.03, 0.004], [1.12, -0.006], [1.24, -0.016], [1.27, -0.021], [1.24, -0.024], [1.12, -0.014], [1.02, -0.006]], m, hd, { cols: 20, arc: [BACK - W, BACK + W], warp: sag });
  // the cheek pieces: broad under the temple, scooped at the eye and at the mouth
  for (const s of [1, -1]) {
    if (c.torn && s < 0) continue;
    const mid = FRONT + s * 52 * DEG, w = 18 * DEG, hinge = line - 0.03;
    // (over whatever hair hangs there, but bushy hair wells up round them: they are not to stand out like wings)
    const lie = (th: number, tt: number) => Math.max(g + 0.0018, Math.min(0.017, hairOffsetAt(c, tt, th) + 0.0035));
    const edge = (k: number) => 1 - 0.34 * Math.pow(Math.sin(Math.PI * 2 * k), 2) * (k > 0.5 ? 1 : 0.8);
    c.loft('main', 'head', { from: 0.12, to: hinge, theta: [mid - w, mid + w], rows: 14, cols: 8, lipStart: 0.004, offset: g, warp: (p, k, th, tt) => {
      const q = (th - mid) / w, front = q * s < 0, round = k < 0.22 ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - k / 0.22, 2))) : 1;
      c.t.head.surf(tt, mid + q * w * (front ? edge(k) : 1) * (0.35 + 0.65 * round), p, _n);
      p.addScaledVector(_n, lie(th, tt));
    } });
    for (const [dt, dth] of [[0.08, 0], [0.2, 0.09], [0.2, -0.09]]) {
      const at = onHead(c, hinge - dt, mid + dth, (lie(mid + dth, hinge - dt) + 0.0004) / hs);
      ball(c.m(o.boss), facing(at.p, at.n, [0.0085 * hs, 0.0085 * hs, 0.0046 * hs]), hd, { rows: 4, cols: 8 });
    }
    const pin = onHead(c, hinge - 0.005, mid, (g + 0.003) / hs);
    sweep(c.m('trim'), [-1, 1].map((x) => onHead(c, hinge - 0.004, mid + x * 0.19, (g + 0.0036) / hs).p), 0.0034 * hs, hd, { cols: 5, caps: true });
    ball(c.m('trim'), facing(pin.p, pin.n, 0.004 * hs), hd, { rows: 3, cols: 6 });
  }
  if (!c.torn) piping(c, 'strap', 'head', (f) => [lerp(0.2, 0.05, Math.pow(Math.sin(Math.PI * f), 0.75)), lerp(34, 146, f) * DEG], (th) => 0.004 + 0.002 * near(th, FRONT, 0.5), 0.0032 * hs, 16, 4);
  return m;
}
const STRAP = { label: 'Chin strap', color: '#4a3524', kind: 'leather' } as const;

registerPart({
  id: 'cheekhelm',
  slot: 'hat',
  ...filed('ancient europe'),
  label: 'Iron cap with cheek pieces',
  about: 'A round iron cap with a knob on the crown, a rolled brow, a short guard over the nape and hinged cheek pieces with three bronze bosses each, tied under the chin: a spearman of the hill fort who has the price of one.',
  walks: ['guard'],
  channels: { main: { label: 'Iron', color: '#7f868d', kind: 'metal' }, trim: { label: 'Bronze fittings', color: BRONZE, kind: 'metal' }, strap: STRAP, ink: INK },
  hat: { hair: 'tuck', line: 0.7 },
  build(c) {
    const m = helmet(c, [[1.03, -0.004], [1.04, 0.03], [1.025, 0.066], [0.95, 0.104], [0.8, 0.138], [0.58, 0.164], [0.32, 0.181], [0.12, 0.187]], { boss: 'trim' }), hd = c.rigid('Head');
    lathe(c.m('trim'), [[0.24, 0.183], [0.2, 0.192], [0.09, 0.196], [0.075, 0.208], [0.12, 0.216], [0.135, 0.227], [0.1, 0.238], [0, 0.242]], m, hd, { cols: 14 });
    // two engraved lines above the brow
    for (const y of [0.034, 0.046]) lathe(c.m('ink'), [[1.041, y - 0.0012], [1.0475, y], [1.041, y + 0.0012]], m, hd, { cols: 40 });
  },
});

registerPart({
  id: 'boarhelm',
  slot: 'hat',
  ...filed('ancient europe'),
  label: 'Helmet with a boar on it',
  about: 'A tall helmet of beaten bronze with a band of red enamel studs round the brow, cheek pieces, and a little bronze boar with its bristles up standing on the crown: a chieftain on the day of a battle, or anyone who wants to be seen from the far end of the field.',
  walks: ['gentry', 'guard'],
  channels: { main: { label: 'Bronze', color: '#b98a45', kind: 'metal' }, trim: { label: 'Bands', color: '#7a5a2e', kind: 'metal' }, enamel: { label: 'Enamel', color: '#b0302a', kind: 'plastic' }, boar: { label: 'Boar', color: '#c99c50', kind: 'metal' }, strap: STRAP, ink: INK },
  hat: { hair: 'tuck', line: 0.7 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head');
    const prof: Profile = [[1.03, -0.004], [1.04, 0.036], [1.01, 0.08], [0.91, 0.124], [0.74, 0.163], [0.52, 0.194], [0.28, 0.215], [0.1, 0.222]];
    const m = helmet(c, prof, { boss: 'enamel' });
    // the brow band with its studs, and two ribs over the crown
    lathe(c.m('trim'), [[1.04, 0.024], [1.058, 0.027], [1.057, 0.056], [1.034, 0.06]], m, hd, { cols: 40 });
    for (let i = 0; i < 14; i++) {
      if (c.ragged && c.rand(i) < 0.3) continue;
      const a = ((i + 0.5) / 14) * TAU, p = new Vector3(Math.cos(a) * 1.06, 0.0415, Math.sin(a) * 1.06).applyMatrix4(m);
      ball(c.m('enamel'), facing(p, new Vector3(Math.cos(a), 0, Math.sin(a)), [0.0085 * hs, 0.0085 * hs, 0.0042 * hs]), hd, { rows: 4, cols: 8 });
    }
    for (const a of [0, 90 * DEG]) {
      const side = (s: number) => prof.slice(2).map(([r, y]) => new Vector3(Math.cos(a) * s * (r + 0.008), y + 0.001, Math.sin(a) * s * (r + 0.008)).applyMatrix4(m));
      sweep(c.m('trim'), [...side(1), ...side(-1).reverse()], () => [0.0075 * hs, 0.0026 * hs], hd, { cols: 5, up: a ? X : new Vector3(0, 0, 1) });
    }
    // the boar, a hand long, on a plate
    const top = new Vector3(0, 0.222, 0).applyMatrix4(m), k = 1.12 * hs, M = new Matrix4().makeTranslation(top.x, top.y, top.z).multiply(xf([0, 0, 0], [-3 * DEG, 0, 0], k));
    const at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(M), B = c.m('boar');
    lathe(c.m('trim'), [[0.03, -0.004], [0.026, 0.004], [0, 0.005]], M.clone().multiply(xf([0, 0, 0], [0, 0, 0], [0.72, 1, 1.35])), hd, { cols: 14 });
    ball(B, M.clone().multiply(xf([0, 0.036, -0.006], [0, 0, 0], [0.0145, 0.0185, 0.036])), hd, { rows: 8, cols: 10, warp: (q) => void (q.y *= 1 + 0.28 * q.z) });
    ball(B, M.clone().multiply(xf([0, 0.036, 0.034], [16 * DEG, 0, 0], [0.0105, 0.0125, 0.0225])), hd, { rows: 7, cols: 9, warp: (q) => void ((q.x *= 1 - 0.3 * Math.max(0, q.z)), (q.y *= 1 - 0.42 * Math.max(0, q.z))) });
    ball(B, M.clone().multiply(xf([0, 0.0295, 0.0555], [16 * DEG, 0, 0], [0.0062, 0.0062, 0.0042])), hd, { rows: 4, cols: 8 });
    for (const x of [-1, 1]) {
      for (const z of [0.014, -0.028]) sweep(B, [at(x * 0.009, 0.028, z), at(x * 0.0095, 0.012, z + 0.003), at(x * 0.0095, 0.002, z)], (f) => (0.0062 - 0.0026 * f) * k, hd, { cols: 6, caps: true });
      sweep(B, [at(x * 0.006, 0.047, 0.022), at(x * 0.0115, 0.058, 0.019)], (f): [number, number] => [0.0045 * (1 - 0.8 * f) * k, 0.0018 * k], hd, { cols: 5, caps: true, up: X });
      if (!(c.ragged && x < 0)) sweep(c.m('trim'), [at(x * 0.0062, 0.028, 0.046), at(x * 0.0105, 0.0315, 0.05), at(x * 0.0108, 0.039, 0.0475)], (f) => 0.0021 * (1 - 0.7 * f) * k, hd, { cols: 4, caps: true });
    }
    // the bristles, in one comb from between the ears to the tail
    if (!c.torn) sweep(c.m('enamel'), [[0.05, 0.024], [0.0575, 0.012], [0.06, -0.008], [0.055, -0.026], [0.045, -0.038]].map(([y, z]) => at(0, y, z)), (f): [number, number] => [0.0019 * k, (0.0035 + 0.0065 * Math.sin(Math.PI * Math.min(1, f * 1.1 + 0.05))) * k], hd, { cols: 6, caps: true, up: X });
    sweep(B, [at(0, 0.044, -0.04), at(0.004, 0.05, -0.047), at(-0.002, 0.044, -0.052)], 0.0016 * k, hd, { cols: 4, caps: true });
  },
});

registerPart({
  id: 'oakcrown',
  slot: 'hat',
  ...filed('ancient europe'),
  label: 'Crown of oak leaves',
  about: 'Oak twigs bound into a ring, the lobed leaves standing up from the brow with an acorn here and there, tied behind with a strip of wool: a seer in the grove, a singer at the turn of the year.',
  walks: ['learned', 'performer'],
  channels: { main: { label: 'Leaves', color: '#84943c' }, stem: { label: 'Twigs', color: '#5a4228', kind: 'leather' }, acorn: { label: 'Acorns', color: '#a8752f', kind: 'plastic' }, tie: { label: 'Tie', color: '#e0d6bb' } },
  hat: { hair: 'keep', band: [-0.045, 0.02] },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = c.t.head.m('hatLine') - 0.012;
    const at = (deg: number, dt = 0, out = 0.003) => {
      const th = FRONT + deg * DEG, tt = t0 + dt - 0.018 * Math.pow(Math.max(0, 1 - Math.abs(deg) / 80), 1.5);
      return onHead(c, tt, th, (hairOffsetAt(c, tt, th) + out) / hs);
    };
    // two twigs wound round one another
    for (const s of [0, Math.PI]) sweep(c.m('stem'), Array.from({ length: 48 }, (_, i) => at(i * 7.5, 0.011 * Math.sin((i / 48) * TAU * 7 + s), 0.0042 + 0.002 * Math.cos((i / 48) * TAU * 7 + s)).p), 0.0029 * hs, hd, { cols: 4, closed: true });
    const N = 22, lobes = (q: Vector3) => {
      const v = (q.y + 1) / 2, w = (0.3 + 0.95 * Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.06))) * (1 + 0.26 * Math.cos(v * 19));
      const r = Math.sqrt(Math.max(1e-6, 1 - q.y * q.y));
      q.x *= Math.min(1.25, w / Math.max(0.45, r)), q.z += 0.9 * q.x * q.x - 1.6 * v * v;
    };
    for (let i = 0; i < N; i++) {
      const deg = -168 + (336 * i) / (N - 1) + 3 * Math.sin(i * 2.4);
      if (c.ragged && c.rand(i) < (c.torn ? 0.5 : 0.22)) continue;
      const q = at(deg, 0.006, 0.006), side = new Vector3().crossVectors(Y, q.n).normalize(), lean = (i % 2 ? 1 : -1) * 0.42 + 0.12 * Math.sin(i * 1.7);
      const up = Y.clone().multiplyScalar(1).addScaledVector(side, lean).addScaledVector(q.n, 0.3).normalize(), len = (0.027 + 0.004 * Math.sin(i * 3.1)) * hs;
      ball(c.m('main'), stand(q.p.clone().addScaledVector(up, len * 0.86), up, [0.0148 * hs, len, 0.0026 * hs], q.n), hd, { rows: 12, cols: 6, warp: lobes });
    }
    for (const deg of [-96, -41, 24, 71, 118]) {
      if (c.torn && deg > 0) continue;
      const q = at(deg, -0.012, 0.0085), down = new Vector3(0, -1, 0).addScaledVector(q.n, 0.35).normalize();
      ball(c.m('acorn'), stand(q.p.clone().addScaledVector(down, 0.006 * hs), down, [0.0062 * hs, 0.0094 * hs, 0.0062 * hs], q.n), hd, { rows: 5, cols: 7 });
      ball(c.m('stem'), stand(q.p, down, [0.0074 * hs, 0.0046 * hs, 0.0074 * hs], q.n), hd, { rows: 4, cols: 7 });
    }
    const k = at(180, 0, 0.008);
    ball(c.m('tie'), stand(k.p, k.n, [0.01 * hs, 0.006 * hs, 0.009 * hs]), hd, { rows: 4, cols: 7 });
    for (const dx of [-1, 1]) sweep(c.m('tie'), [0, 0.5, 1].map((f) => k.p.clone().add(new Vector3(dx * (0.004 + 0.013 * f) * hs, -0.06 * f * hs, -0.006 * f * hs))), (): [number, number] => [0.0015 * hs, 0.0068 * hs], hd, { caps: true, cols: 5, up: new Vector3(0, 0, 1) });
  },
});

registerPart({
  id: 'skincap',
  slot: 'hat',
  ...filed('ancient europe'),
  label: 'Pointed sheepskin cap',
  about: 'A tall soft cap sewn from pieces of sheepskin with the wool inside, turned up in a thick pale roll round the brow and falling back at the point, a thong tied under the chin: a herdsman, a peat cutter, somebody who has slept outdoors.',
  walks: ['labourer', 'rogue', 'traveller', 'townsfolk'],
  channels: { main: { label: 'Skin', color: '#7d5836', kind: 'leather' }, fleece: { label: 'Fleece', color: '#dccfb2', kind: 'fur' }, thong: { label: 'Thong & stitches', color: '#33231a', kind: 'leather' } },
  hat: { hair: 'tuck', line: 0.7 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.04) + 0.002, m = bandFrame(c, line - 0.03, g, { tilt: -7 });
    // it stands by itself to two thirds and slumps from there
    const slump = (p: Vector3) => {
      const k = smoothstep(0.12, 0.29, p.y);
      p.z -= 0.62 * k * k, p.y -= (c.ragged ? 0.085 : 0.05) * k * k;
      p.x += 0.035 * Math.sin(p.y * 60) * (1 - Math.abs(p.x)) * k;
    };
    const prof: Profile = [[1.03, -0.006], [1.045, 0.04], [1.02, 0.085], [0.93, 0.128], [0.77, 0.17], [0.57, 0.208], [0.36, 0.242], [0.17, 0.272], [0, 0.288]];
    lathe(c.m('main'), prof, m, hd, { cols: 32, warp: slump });
    for (const a of [FRONT, FRONT + 100 * DEG, FRONT - 100 * DEG, BACK]) {
      const pts = prof.slice(1, -1).map(([r, y]) => { const q = new Vector3(Math.cos(a) * (r + 0.012), y, Math.sin(a) * (r + 0.012)); slump(q); return q.applyMatrix4(m); });
      sweep(c.m('thong'), pts, 0.0021 * hs, hd, { cols: 4 });
      for (let i = 0; i < pts.length - 1; i++) for (const f of [0.25, 0.75]) {
        const p = pts[i].clone().lerp(pts[i + 1], f), w = 0.0062 * hs * (1 - i / 9), side = new Vector3(-Math.sin(a), 0, Math.cos(a));
        sweep(c.m('thong'), [p.clone().addScaledVector(side, -w), p.clone().addScaledVector(side, w)], 0.0014 * hs, hd, { cols: 3 });
      }
    }
    lathe(c.m('fleece'), [[1.02, -0.022], [1.1, -0.021], [1.17, -0.008], [1.185, 0.01], [1.15, 0.029], [1.03, 0.034]], m, hd, { cols: 40, warp: (p, a, i) => {
      if (i === 0 || i === 5) return;
      const f = 1 + (0.045 * (noise1(a * 7 + i * 2.3) - 0.5) + 0.03 * Math.sin(a * 11 + i)) * (c.ragged ? 1.4 : 1);
      p.x *= f, p.z *= f;
    } });
    if (!c.torn) piping(c, 'thong', 'head', (f) => [lerp(line - 0.07, 0.05, Math.pow(Math.sin(Math.PI * f), 0.75)), lerp(6, 174, f) * DEG], (th) => 0.004 + 0.002 * near(th, FRONT, 0.5), 0.0028 * hs, 18, 4);
  },
});

// ---- round the shoulders and on the back ---------------------------------------------------------

registerPart({
  id: 'checkedcloak',
  slot: 'cape',
  ...filed('ancient europe'),
  label: 'Checked cloak',
  about: 'A heavy wool cloak in checks to the calf, a woven border and a knotted fringe along its lower edge, its top rolled over into a thick collar and pinned at the throat with a big open bronze ring: every shade in the glen, and it is a blanket at night.',
  walks: ['townsfolk', 'traveller', 'guard', 'gentry', 'rogue', 'performer', 'learned'],
  channels: { main: { label: 'Checked wool', color: '#8f4434', kind: 'check' }, lining: { label: 'Inside', color: '#6b3a2c', kind: 'check' }, trim: { label: 'Border & fringe', color: '#cdb581' }, clasp: { label: 'Ring brooch', color: BRONZE, kind: 'metal' }, ink: INK },
  build(c) {
    const cut = c.ragged ? (a: number) => 1 - 0.035 * noise1(a * 9 + 2) - (c.torn ? 0.14 * smoothstep(0.15, 0.7, a) : 0) : undefined;
    const k = cloak(c, 'main', 'lining', { hemY: calfHem(c) - 0.03, hemW: 0.27, folds: 3, foldDepth: 0.028, lean: 0.025, ink: 'ink', hemFn: cut });
    const skinOf = capeSkin(c), by = (p: Vector3) => skinOf(p.y);
    sheet(c.m('trim'), 2, c.n(36), (u, v, out) => k.point(u * 1.98 - 0.99, lerp(0.945, 0.985, v), -0.0016, out), by, new Vector3(0, 0, -1));
    const N = c.ragged ? 15 : 25;
    for (let i = 0; i < N; i++) {
      const a = lerp(-0.96, 0.96, i / (N - 1));
      if (c.torn && a > 0.2) continue;
      const p = k.point(a, 0.99, -0.001, new Vector3()), len = 0.036 + 0.008 * noise1(i * 3.7), sway = 0.004 * Math.sin(i * 2.3);
      sweep(c.m('trim'), [p, p.clone().add(new Vector3(sway * 0.5, -len * 0.55, -0.001)), p.clone().add(new Vector3(sway, -len, 0))], (f) => 0.0042 * (1 - 0.45 * f), by, { caps: true, cols: 4 });
      ball(c.m('trim'), xf([p.x, p.y - 0.006, p.z], [0, 0, 0], [0.0055, 0.005, 0.005]), by(p).slice(), { rows: 3, cols: 5 });
    }
    // the edge at the neck is rolled over on itself
    const dr = drape(c, k.gap + 0.002, k.gap + 0.002, 0.098);
    drapeSheet(c, 'main', dr, () => 0.03, (phi) => 0.098 + 0.016 * near(phi, BACK, 1.4) - 0.008 * Math.abs(Math.cos(phi)) + 0.006 * noise1(phi * 3), (phi, v) => 0.0165 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, v * 0.88 + 0.1))), 0.6) * (0.85 + 0.15 * Math.sin(phi * 7)) * (1 - 0.86 * near(phi, BACK, 1.15)), { rows: 9, cols: 56, lip: 0.008 });
    // the brooch: a ring open at the bottom with a knob on either end, and the long pin across
    const phi = Math.PI - 1.1, ch = c.rigid('Chest'), p = dr.at(phi, 0.086, 0.021, new Vector3()), m = facing(p, dr.normal(phi, 0.086, _n));
    const R = 0.0235, P = (a: number, z = 0) => new Vector3(Math.cos(a) * R, Math.sin(a) * R, z).applyMatrix4(m);
    sweep(c.m('clasp'), spread(-62 * DEG, 242 * DEG, 15).map((a) => P(a)), 0.0039, ch, { cols: 6, caps: true });
    for (const a of [-62 * DEG, 242 * DEG]) ball(c.m('clasp'), facing(P(a), _n, 0.0066), ch, { rows: 4, cols: 8 });
    if (!c.torn) sweep(c.m('clasp'), [[-0.012, 0.04], [0.002, 0.012], [0.011, -0.026]].map(([x, y]) => new Vector3(x, y, 0.0048).applyMatrix4(m)), (f) => 0.0027 * (1 - 0.6 * f), ch, { cols: 5, caps: true });
  },
});

/** Slides an ellipse out towards the box round it: 2 is the ellipse, more is squarer. */
const squarer = (a: number, e: number) => 1 / Math.pow(Math.pow(Math.abs(Math.cos(a)), e) + Math.pow(Math.abs(Math.sin(a)), e), 1 / e);

registerPart({
  id: 'longshield',
  slot: 'back',
  ...filed('ancient europe'),
  label: 'Long shield',
  about: 'A tall shield of boards with round ends, covered in painted hide and bound at the edge, a wooden spine down the middle that swells over the grip under a strap of iron, and a curling beast painted to either side of it. Slung on the back it covers a man from the nape to the thighs.',
  walks: ['guard', 'traveller'],
  channels: { main: { label: 'Face', color: '#8f2f28' }, paint: { label: 'Painted curls', color: '#e6d6a8' }, rim: { label: 'Edge & boards', color: '#5f452b', kind: 'leather' }, iron: { label: 'Boss', color: '#8b9198', kind: 'metal' }, strap: { label: 'Strap', color: '#3d2716', kind: 'leather' }, ink: INK },
  build(c) {
    const chest = c.rigid('Chest');
    baldric(c, 'strap', 'iron', 0.017);
    const s = Math.min(1.12, backScale(c)), A = 0.188 * s, H = 0.39 * s, E = 2.5;
    // in its own frame x is across, y up and z away from the back; it leans a little with the strap
    const M = xf([0.004, c.d.chestY - 0.075, -(backStand(c) + 0.034)], [0, 180 * DEG, 0]).multiply(xf([0, 0, 0], [0, 0, -7 * DEG]));
    const face = (x: number) => 0.012 + 0.03 * (1 - Math.pow(x / A, 2)), P = (x: number, y: number, z = 0) => new Vector3(x, y, face(x) + z).applyMatrix4(M);
    // the boards, by rings from the middle out; a torn one has been cloven from the top
    const split = (a: number) => (c.torn ? 0.42 * Math.pow(near(a, 78 * DEG, 0.2), 2) : 0);
    const disc = (ch: string, back: boolean) => {
      const rs = [0, 0.2, 0.4, 0.58, 0.74, 0.88, 1], cols = 44;
      sheet(c.m(ch), rs.length - 1, cols, (u, v, out) => {
        const a = u * TAU, r = rs[Math.round(v * (rs.length - 1))] * squarer(a, E) * (1 - split(a) * v);
        const x = Math.cos(a) * r * A, y = Math.sin(a) * r * H;
        out.set(x, y, face(x) - (back ? 0.011 : 0)).applyMatrix4(M);
      }, () => chest, new Vector3(0, 0, back ? 1 : -1), true);
    };
    disc('main', false);
    disc('rim', true);
    const rim: Vector3[] = [];
    for (let i = 0; i < 52; i++) {
      const a = (i / 52) * TAU, r = squarer(a, E) * (1 - split(a));
      rim.push(P(Math.cos(a) * r * A, Math.sin(a) * r * H, -0.0055));
    }
    sweep(c.m('rim'), rim, 0.0085, chest, { closed: true, cols: 7 });
    // the spine, and the iron over the hand
    const spine = [-0.86, -0.6, -0.36, -0.2, -0.1, 0, 0.1, 0.2, 0.36, 0.6, 0.86].map((f) => P(0, f * H, 0.002 + 0.03 * Math.exp(-Math.pow(f / 0.17, 2))));
    sweep(c.m('rim'), spine, (f): [number, number] => { const q = 2 * f - 1; return [0.0058 + 0.021 * Math.exp(-Math.pow(q / 0.24, 2)), 0.006 + 0.0135 * Math.exp(-Math.pow(q / 0.24, 2))]; }, chest, { cols: 9, caps: true, up: new Vector3(1, 0, 0).transformDirection(M) });
    const strapOver = [-0.108, -0.074, -0.04, -0.02, 0, 0.02, 0.04, 0.074, 0.108].map((x) => P(x * s, 0, 0.0036 + 0.0435 * Math.exp(-Math.pow(x / 0.032, 2))));
    sweep(c.m('iron'), strapOver, (f): [number, number] => [0.029 + 0.011 * Math.pow(Math.abs(2 * f - 1), 2), 0.0028], chest, { cols: 7, caps: true, up: new Vector3(0, 1, 0).transformDirection(M) });
    const away = new Vector3(0, 0, 1).transformDirection(M);
    for (const x of [-0.092, 0.092]) for (const y of [-0.02, 0.02]) ball(c.m('iron'), facing(P(x * s, y, 0.0068), away, [0.0062, 0.0062, 0.0045]), chest, { rows: 4, cols: 7 });
    // the painted beast: one long S that ends in a curl at the top and at the bottom, on either side of the spine
    for (const sx of [1, -1]) for (const sy of [1, -1]) {
      const cx = sx * 0.096 * s, cy = sy * 0.188 * s, r0 = 0.058 * s, pts: Vector3[] = [P(cx + sx * r0 * 0.35, sy * 0.062 * s, 0.0014), P(cx + sx * r0 * 0.98, sy * 0.115 * s, 0.0014)];
      for (let i = 0; i <= 16; i++) {
        const f = i / 16, a = -10 * DEG + f * 480 * DEG, r = r0 * (1 - 0.74 * f);
        pts.push(P(cx + sx * Math.cos(a) * r, cy + sy * Math.sin(a) * r, 0.0014));
      }
      sweep(c.m('paint'), pts, (f): [number, number] => [0.0012, (0.0088 - 0.0045 * f) * s], chest, { cols: 4, caps: true, up: away });
      ball(c.m('paint'), facing(P(cx, cy, 0.001), away, [0.0095 * s, 0.0095 * s, 0.0018]), chest, { rows: 3, cols: 10 });
    }
    if (c.ragged) for (const [x, y, dx, dy] of [[-0.12, 0.2, 0.05, -0.06], [0.05, -0.24, 0.07, 0.03]]) sweep(c.m('ink'), [P(x * s, y * s, 0.0016), P((x + dx) * s, (y + dy) * s, 0.0016)], (f): [number, number] => [0.001, 0.0026 * Math.sin(Math.PI * lerp(0.1, 0.95, f))], chest, { cols: 4, caps: true, up: away });
  },
});

registerPart({
  id: 'lyre',
  slot: 'back',
  ...filed('ancient europe | medieval norse'),
  label: 'Lyre',
  about: 'A harp to hold on the knee: a hollow round-bottomed body, two arms carved into the heads of birds that look away from one another, a yoke across with a peg for every string and six strings of gut, slung on the back by a woven strap. The singer of the hall, who knows whose grandfather did what.',
  walks: ['performer'],
  channels: { main: { label: 'Wood', color: '#8a5a30', kind: 'plastic' }, face: { label: 'Soundboard', color: '#d6b67a', kind: 'plastic' }, bronze: { label: 'Pegs & fittings', color: BRONZE, kind: 'metal' }, string: { label: 'Strings', color: '#efe6cc', kind: 'plastic' }, strap: { label: 'Strap', color: '#4f6f4a' }, ink: INK },
  build(c) {
    const chest = c.rigid('Chest');
    baldric(c, 'strap', 'bronze', 0.017);
    const s = 1.14 * Math.min(1.1, backScale(c)), M = xf([0, c.d.chestY - 0.035, -(backStand(c) + 0.03)], [0, 180 * DEG, 0]).multiply(xf([0, 0, 0], [0, 0, 14 * DEG], s));
    const P = (x: number, y: number, z = 0) => new Vector3(x, y, z).applyMatrix4(M), up = new Vector3(0, 0, 1).transformDirection(M);
    // the body, widest near the bottom, flat in front
    ball(c.m('main'), M.clone().multiply(xf([0, -0.085, 0], [0, 0, 0], [0.118, 0.102, 0.04])), chest, { rows: 12, cols: 22, warp: (q) => void ((q.x *= 1 - 0.2 * q.y), (q.z = Math.min(q.z, 0.5))) });
    ball(c.m('face'), M.clone().multiply(xf([0, -0.085, 0.02], [0, 0, 0], [0.098, 0.084, 0.0045])), chest, { rows: 8, cols: 22, warp: (q) => void (q.x *= 1 - 0.2 * q.y) });
    // the arms, out and up, each ending in a bird's head
    for (const x of [1, -1]) {
      sweep(c.m('main'), [P(x * 0.07, -0.03, 0.002), P(x * 0.098, 0.03, 0.004), P(x * 0.106, 0.09, 0.004), P(x * 0.094, 0.15, 0.004), P(x * 0.088, 0.186, 0.004)], (f): [number, number] => [(0.0165 - 0.005 * f) * s, (0.0125 - 0.002 * f) * s], chest, { cols: 8, caps: true, up });
      if (c.torn && x < 0) continue;
      sweep(c.m('main'), [P(x * 0.088, 0.178, 0.004), P(x * 0.089, 0.205, 0.005), P(x * 0.104, 0.221, 0.005), P(x * 0.121, 0.214, 0.005)], (f) => (0.0108 + 0.0035 * Math.sin(Math.PI * f)) * s, chest, { cols: 7, caps: true });
      sweep(c.m('bronze'), [P(x * 0.12, 0.215, 0.005), P(x * 0.137, 0.209, 0.005), P(x * 0.145, 0.196, 0.005)], (f) => 0.0062 * (1 - 0.8 * f) * s, chest, { cols: 6, caps: true });
      for (const z of [-0.007, 0.0175]) ball(c.m('bronze'), facing(P(x * 0.111, 0.221, z), up, 0.0032 * s), chest, { rows: 3, cols: 6 });
      sweep(c.m('bronze'), [P(x * 0.0995, 0.124, 0.004), P(x * 0.0975, 0.134, 0.004)], (): [number, number] => [0.0142 * s, 0.0122 * s], chest, { cols: 8, caps: true, up });
    }
    // the yoke with its pegs, the bridge, and what is strung between them
    sweep(c.m('main'), [P(-0.112, 0.156, 0.013), P(0, 0.162, 0.014), P(0.112, 0.156, 0.013)], 0.0088 * s, chest, { cols: 7, caps: true });
    sweep(c.m('main'), [P(-0.045, -0.092, 0.028), P(0.045, -0.092, 0.028)], (): [number, number] => [0.0045 * s, 0.006 * s], chest, { cols: 5, caps: true, up });
    ball(c.m('bronze'), facing(P(0, -0.158, 0.021), up, [0.02 * s, 0.009 * s, 0.006 * s]), chest, { rows: 4, cols: 9 });
    for (let i = 0; i < 6; i++) {
      const u = i / 2.5 - 1, x1 = u * 0.066;
      sweep(c.m('bronze'), [P(x1, 0.15, 0.022), P(x1, 0.18, 0.022)], 0.0034 * s, chest, { cols: 5, caps: true });
      if (c.ragged && c.rand(i) < (c.torn ? 0.6 : 0.3)) continue;
      sweep(c.m('string'), [P(x1, 0.158, 0.0245), P(u * 0.036, -0.092, 0.035), P(u * 0.012, -0.153, 0.026)], 0.0017 * s, chest, { cols: 3 });
    }
    // two sound holes, inked, and a spiral burnt between
    for (const x of [1, -1]) ball(c.m('ink'), facing(P(x * 0.056, -0.05, 0.0238), up, [0.0095 * s, 0.0095 * s, 0.0016]), chest, { rows: 3, cols: 10 });
  },
});

// ---- at the hips ---------------------------------------------------------------------------------

registerPart({
  id: 'chainbelt',
  slot: 'belt',
  ...filed('ancient europe'),
  label: 'Chain belt',
  about: 'A belt of bronze rings and flat links with studs of red enamel, hooked in front with three drops at the hook, the rest of the chain looped up again to the left hip: the wife of a chieftain, the chieftain\'s mother, a singer who was well paid.',
  walks: ['gentry', 'performer', 'learned'],
  frame: 'feminine',
  channels: { main: { label: 'Bronze', color: BRONZE, kind: 'metal' }, enamel: { label: 'Enamel', color: '#b0302a', kind: 'plastic' } },
  build(c) {
    const t = c.t.torso, gap = waistGap(c), y0 = c.d.hipY + 0.076;
    const at = (th: number, lift = 0, dy = 0) => { const tt = t.tOf(y0 - 0.012 * near(th, FRONT, 1.2) + dy); return on(t, tt, th, gap(th, tt) + 0.0015 + lift); };
    // ring and plate by turns, evenly by length and not by angle
    const N = 13, M = 180, len = [0];
    for (let i = 1; i <= M; i++) len.push(len[i - 1] + at(FRONT + (i / M) * TAU).p.distanceTo(at(FRONT + ((i - 1) / M) * TAU).p));
    const along = (f: number) => { const want = f * len[M]; let i = 1; while (i < M && len[i] < want) i++; return FRONT + ((i - 1 + (want - len[i - 1]) / (len[i] - len[i - 1])) / M) * TAU; };
    const pitch = len[M] / N, R = Math.min(0.0165, pitch * 0.27);
    for (let i = 1; i < N; i++) {
      const p = at(along(i / N), 0.001), s = hipSkin(c, p.p);
      if (i % 2) ringOn(c.m('main'), p, R, 0.003, s);
      else {
        plate(c.m('main'), p, Y, R * 1.9, R * 1.5, 0.0036, s);
        if (!(c.ragged && c.rand(i) < 0.4)) ball(c.m('enamel'), facing(p.p.clone().addScaledVector(p.n, 0.004), p.n, [R * 0.5, R * 0.5, 0.0034]), s, { rows: 4, cols: 8 });
      }
    }
    for (let i = 0; i < N; i++) {
      // what joins them: a short bar, a little under the faces
      const a = along((i + 0.24) / N), b = along((i + 0.5) / N), e = along((i + 0.76) / N), q = [a, b, e].map((th) => at(th, 0.0012).p);
      sweep(c.m('main'), q, (): [number, number] => [0.0042, 0.0018], (p) => hipSkin(c, p), { cols: 5, caps: true, up: Y });
    }
    const f = at(FRONT, 0.002), fs = hipSkin(c, f.p);
    ball(c.m('main'), facing(f.p, f.n, [0.022, 0.018, 0.006]), fs, { rows: 5, cols: 12 });
    ball(c.m('enamel'), facing(f.p.clone().addScaledVector(f.n, 0.0046), f.n, [0.0095, 0.0095, 0.004]), fs, { rows: 4, cols: 9 });
    if (c.torn) return;
    // what is left of the chain looped up again to a ring at the left hip (hung to its full length it would go into the
    // skirt: the cloth stands out before a bent knee), and three drops from the hook
    const end = along((N - 2) / N) - TAU, L = 11;
    for (let i = 1; i < L; i++) {
      const u = i / L, p = at(FRONT + (end - FRONT) * u, 0.0035, -0.012 - 0.2 * u * (1 - u)), P = overSkirts(c, p.p, 0.006);
      ringOn(c.m('main'), { p: P, n: i % 2 ? p.n.clone().multiplyScalar(0.6).add(new Vector3(0, 0.8, 0)) : p.n }, 0.0082, 0.0021, hipSkin(c, P), 1.25);
    }
    const sk = belted(c, 'BeltFront', f.p.y - 0.01, 0.02);
    for (const x of [-1, 0, 1]) {
      if (c.ragged && x < 0) continue;
      const b = overSkirts(c, f.p.clone().add(new Vector3(x * 0.012 - 0.002, x ? -0.045 : -0.056, 0.006)), 0.009);
      sweep(c.m('main'), [f.p.clone().add(new Vector3(x * 0.004, -0.012, 0.002)), b], 0.0016, sk, { cols: 4 });
      ball(c.m(x ? 'main' : 'enamel'), facing(b.clone().add(new Vector3(0, -0.006, 0)), f.n, [0.0056, 0.0094, 0.005]), sk(b).slice(), { rows: 5, cols: 7 });
    }
  },
});

registerPart({
  id: 'sickle',
  slot: 'hip',
  ...filed('ancient europe'),
  label: 'Sickle & herbs',
  about: 'A small bronze sickle through a loop at the right hip and a bunch of cut herbs tied beside it: for the seer it is mistletoe on the sixth day of the moon, for the farmer\'s wife it is supper.',
  walks: ['learned', 'labourer'],
  channels: { strap: { label: 'Belt & loop', color: '#3b2b1f', kind: 'leather' }, blade: { label: 'Blade', color: '#c49a4a', kind: 'metal' }, grip: { label: 'Handle', color: '#6b4a2c', kind: 'plastic' }, herb: { label: 'Herbs', color: '#6d8048', kind: 'cloth' }, bloom: { label: 'Berries', color: '#ece6cf', kind: 'plastic' } },
  build(c) {
    const right = Math.PI, at = hipHang(c, 'strap', right, 0.02), th = right - 60 * DEG, hips = c.rigid('Hips');
    const h = hanger(c, 'strap', at, th, 0.012), top = hung(c, at, th, -0.045, 0.012), out = top.n, side = new Vector3().crossVectors(Y, out).normalize();
    dropStrap(c, 'strap', h.p, top.p.clone().addScaledVector(out, -0.004), out, hips, 0.011);
    // handle down through the loop, the blade's hook above it, its point to the back
    const P = (x: number, y: number, z = 0) => top.p.clone().addScaledVector(side, x).add(new Vector3(0, y, 0)).addScaledVector(out, 0.004 + z);
    sweep(c.m('strap'), [P(-0.017, -0.006, -0.006), P(-0.011, -0.006, 0.0105), P(0.011, -0.006, 0.0105), P(0.017, -0.006, -0.006)], () => [0.0085, 0.0018], hips, { cols: 4, up: Y });
    sweep(c.m('grip'), [P(0, 0.012), P(0.001, -0.03), P(0.002, -0.075), P(0.004, -0.092)], (f) => 0.0076 + 0.002 * Math.sin(Math.PI * f) + 0.002 * smoothstep(0.85, 1, f), hips, { cols: 7, caps: true });
    if (!c.torn) {
      const pts = spread(-70 * DEG, 168 * DEG, 14).map((a) => P(0.036 - 0.036 * Math.cos(a + 70 * DEG) * 1 + 0.004, 0.05 + 0.04 * Math.sin(a + 0.25), 0.002));
      sweep(c.m('blade'), [P(0, 0.008, 0.002), P(0.001, 0.02, 0.002), ...pts.slice(4)], (f): [number, number] => [0.0019, 0.0092 * (1 - 0.86 * Math.pow(f, 1.6))], hips, { cols: 5, caps: true, up: out });
    }
    // the herbs, heads down, tied with the same thong
    const tie = at(th + 0.42, 0.006, -0.02), T = tie.p, o2 = tie.n.clone().setY(0).normalize(), s2 = new Vector3().crossVectors(Y, o2).normalize();
    const n = c.ragged ? 4 : 7;
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * 2 - 1, len = 0.074 + 0.012 * Math.sin(i * 2.7), e = overSkirts(c, T.clone().addScaledVector(s2, x * 0.026).add(new Vector3(0, -len, 0)).addScaledVector(o2, 0.006), 0.009);
      sweep(c.m('herb'), [T.clone().addScaledVector(s2, x * 0.006).add(new Vector3(0, 0.016, 0)), T.clone().addScaledVector(o2, 0.003), T.clone().lerp(e, 0.55).addScaledVector(s2, x * 0.004), e], 0.0019, hips, { cols: 4, caps: true });
      for (const [f, dx] of [[0.5, 1], [0.66, -1], [0.82, 1], [0.98, 0]]) {
        const q = T.clone().lerp(e, f).addScaledVector(s2, dx * 0.0065), dir = new Vector3(0, -1, 0).addScaledVector(s2, dx * 0.7).normalize();
        ball(c.m('herb'), stand(q.addScaledVector(o2, 0.002), dir, [0.0048, 0.0098, 0.0022], o2), hips, { rows: 4, cols: 6 });
      }
      if (i % 2 === 0) ball(c.m('bloom'), xf([e.x + o2.x * 0.004, e.y + 0.012, e.z + o2.z * 0.004], [0, 0, 0], 0.0044), hips, { rows: 4, cols: 6 });
    }
    sweep(c.m('strap'), spread(0, TAU * 0.92, 9).map((a) => T.clone().addScaledVector(s2, 0.0105 * Math.cos(a)).addScaledVector(o2, 0.002 + 0.008 * Math.sin(a))), 0.0026, hips, { closed: true, cols: 4 });
  },
});

/** People of the iron age: the hill fort on a feast day. (Those of its farms and roads are in `everyday.ts`.) */
export const IRONAGE_PRESETS: Record<string, FlexoidConfig> = {
  // has forty spears, two hundred cows and a cousin who wants both
  Chieftain: {
    features: 'heavy',
    build: 'heroic',
    body: { height: 1.84, shoulders: 1.12, chest: 1.12, waist: 1.06, belly: 0.22, arms: 1.1, legs: 1.06, jaw: 1.08 },
    colors: { skin: '#e8b592', hair: '#a8622c', eyes: '#4a6a7a' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'long', beard: 'moustache', hat: 'boarhelm', top: 'bandedtunic', bottom: { id: 'checkedtrousers', colors: { main: '#8a5a3a', strip: '#c9a24e' } }, boots: 'hideshoes', cape: { id: 'checkedcloak', colors: { main: '#4a6b50', lining: '#33503c', trim: '#d9c794', clasp: '#d0a53e' } }, neck: 'torc', hip: 'scabbard', belt: null },
  },
  // keeps the keys, the accounts and the peace, in that order
  ClanMother: {
    features: 'long',
    frame: 'feminine',
    build: 'average',
    body: { height: 1.7, waist: 0.96, hips: 1.06 },
    colors: { skin: '#eec1a0', hair: '#c9b48a', eyes: '#5a7a5a', mouth: '#a85a4a' },
    face: { brows: 'thick', mouth: 'neutral', lines: 'light', lashes: 'full' },
    parts: { hair: 'plaits', top: { id: 'tubedress', colors: { main: '#8f3f4a', trim: '#d9b65a', pins: '#d0a53e', beads: '#d08a2a' } }, bottom: 'briefs', boots: 'hideshoes', belt: 'chainbelt', cape: { id: 'checkedcloak', colors: { main: '#4d5a72', lining: '#3a4458' } }, neck: 'torc', arms: 'armlets' },
  },
  // the third man from the left in every song about the battle, and the only one who was there
  Shieldman: {
    features: 'square',
    build: 'athletic',
    body: { height: 1.8, shoulders: 1.1, chest: 1.08, arms: 1.1, legs: 1.08, jaw: 1.06 },
    colors: { skin: '#dba783', hair: '#7a4a26', eyes: '#56708c' },
    face: { brows: 'angry', eyes: 'narrow', mouth: 'frown', stubble: 'heavy' },
    condition: 'worn',
    parts: { hair: 'short', beard: 'moustache', hat: 'cheekhelm', top: 'mailshirt', bottom: 'checkedtrousers', boots: 'hideshoes', back: 'longshield', hip: 'scabbard', arms: 'bracer' },
  },
  // asked the birds, and will tell you what they said when you have eaten something
  Seer: {
    features: 'hawk',
    age: 'elder',
    frame: 'feminine',
    body: { height: 1.64 },
    colors: { skin: '#e2b896', hair: '#dcd8cc', eyes: '#6a8a9a' },
    face: { brows: 'thin', eyes: 'narrow', mouth: 'neutral', lines: 'heavy' },
    parts: { hair: 'long', hat: 'oakcrown', top: 'seergown', bottom: 'briefs', boots: 'hideshoes', hip: 'sickle' },
  },
  // knows nine hundred lines about your grandfather, and which of them you would pay him to leave out
  Bard: {
    features: 'fine',
    build: 'slight',
    body: { height: 1.76 },
    colors: { skin: '#eec1a0', hair: '#5a3a22', eyes: '#4a7a5a' },
    face: { brows: 'thin', mouth: 'smile', lines: 'none' },
    parts: { hair: 'long', top: { id: 'bandedtunic', colors: { main: '#4f6f4a', band: '#c98a3a' } }, bottom: { id: 'checkedtrousers', colors: { main: '#6a5a7a', strip: '#c9b48a' } }, boots: 'hideshoes', back: 'lyre', neck: 'torc' },
  },
};
