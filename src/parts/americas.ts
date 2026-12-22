import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG, lerp, noise1, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { Cover, Ctx, registerPart } from './types';
import { BACK, band, creases, finer, FRONT, HIP_LENGTH, INK, LAYER, near, OWN_THIGH, piping, pleatLines, ridge, rivets, seat, seatCover, skinAt, skirt, skirtLines, SkirtOpts, spread, strokes, topEase, topLayer, torsoEase, torsoStrokes, trouserLegs, underBriefs, underBriefsCovers, zig } from './util';
import { armCover, bodice, bustLines, collarTrim, Fit, fitted, fittedSleeves, Line, neckline, strapLine, torsoCover } from './tops';
import { legLines, outer } from './bottoms';
import { bootCovers, BootSpec, seam, SHAFT, shaft, shaftBand, shaftSeam, onShaft, shoe, sole as bootSole, upper } from './boots';
import { dome, gapOf, hoop, lineOf, overTop } from './hats';
import { curtain, hairOffsetAt, maxHairAt, onHead } from './hair';
import { backScale, stand as backStand } from './back';
import { capeSkin, cloak } from './capes';
import { on, sling, slingStrap } from './gear';
import { hanger, hipHang, hung, overSkirts } from './historic';
import { sinew } from './prehistoric';
import { filed } from './worlds';

/**
 * The old Americas: the wide grass, the woods by the lakes and the terraces of the high mountains, each with a way of its
 * own. On the plains and in the woods it is smoked hide with a fringe, beads and quills in bands; in the mountains wool and
 * cotton woven to the shape they are worn in, squares and steps in it, and long pins of silver. (The fringed shirt, the
 * poncho and the moccasins are in `nations.ts`; the leggings, the hide boots, the feather band and the tooth necklace in
 * `prehistoric.ts`.)
 */

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
const HIDE = { label: 'Hide', color: '#c9a878', kind: 'leather' } as const, FRINGE = { label: 'Fringe', color: '#a37f52', kind: 'leather' } as const;
const BEADWORK = { label: 'Beadwork', color: '#2f7a96', kind: 'braid' } as const, SILVER = '#c3c8cb';

/** A fringe of cut thongs hanging from a line round a tube: `n` of them to the sweep, every other one short. */
export function fringe(c: Ctx, channel: string, tube: Parameters<Ctx['loft']>[1], at: number | Line, len: number, dir: 1 | -1, off: Fit, o: { theta?: [number, number]; n?: number; L?: number } = {}): void {
  const L = o.L ?? c.t.torso.length, [a, b] = o.theta ?? [0, TAU], n = o.n ?? 44, y = (th: number) => (typeof at === 'number' ? at : at(th)), cut = (th: number) => (0.35 + 0.65 * zig(th, a, b - a, n)) * (c.ragged ? 0.55 + 0.45 * noise1(th * 7 + len * 90) : 1);
  const top: Line = (th) => y(th) - (dir * 0.004) / L, end: Line = (th) => y(th) + (dir * len * cut(th)) / L;
  c.loft(channel, tube, { from: dir > 0 ? top : end, to: dir > 0 ? end : top, theta: [a, b], steps: 3, cols: n, tear: false, offset: (k, th, tt) => off(th, tt) + 0.0012 + 0.003 * (dir > 0 ? k : 1 - k) });
}

/** Where on a skirt `more` metres longer than `o` its fringe begins: a finger above the edge of the hide it hangs from, and no higher, or it comes through the hide in a stride. */
export const fringeFrom = (o: SkirtOpts, more: number): number => (o.top - o.hem - 0.006) / (o.top - o.hem + more);

/** Two thongs tied through the cloth, their ends hanging, a bead at the knot: sewn on a skirt in rows. */
function ties(c: Ctx, thong: string, bead: string, shape: SkirtOpts, at: number[], v: number, len: number, extra = 0): void {
  at.forEach((a, i) => {
    if (c.ragged && c.rand(i * 5 + Math.round(v * 40)) < (c.torn ? 0.6 : 0.3)) return;
    for (const s of [1, -1]) skirt(c, thong, { ...shape, theta: [a + s * 0.013 - 0.009, a + s * 0.013 + 0.009], range: [v, v + len * (s > 0 ? 1 : 0.8)], extra: extra + 0.0032, lip: 0, cols: 2 });
    skirt(c, bead, { ...shape, theta: [a - 0.024, a + 0.024], range: [v - 0.012, v + 0.006], extra: extra + 0.0036, lip: 0, cols: 2 });
  });
}

/** A figure in steps, as a loom makes it: `rows` bars one over another, each narrower than the last, upward (1) from the waist on the body or downward (-1) on the skirt. */
function steps(c: Ctx, channel: string, fit: Fit, shape: SkirtOpts, mid: number, half: number, rows: number, h: number, dir: 1 | -1, base = 0, lift = 0.0016): void {
  const t = c.t.torso, L = t.length, y0 = t.tOf(shape.top), len = shape.top - shape.hem;
  for (let i = 0; i < rows; i++) {
    const w = half * (1 - i / rows), a = base + i * h, b = a + h;
    if (dir > 0) c.loft(channel, t, { from: y0 + a / L, to: y0 + b / L, theta: [mid - w, mid + w], steps: 1, cols: Math.max(2, Math.round(w * 14)), tear: false, offset: (_k, th, tt) => fit(th, tt) + lift });
    else skirt(c, channel, { ...shape, theta: [mid - w, mid + w], range: [Math.max(0.002, a / len), b / len], extra: (shape.extra ?? 0) + lift, lip: 0, cols: Math.max(2, Math.round(w * 14)) });
  }
}

registerPart({
  id: 'hidedress',
  slot: 'top',
  ...filed('medieval-steam americas'),
  label: 'Hide dress with a beaded yoke',
  about: 'A dress of two soft smoked skins to the calf, a third laid over the shoulders as a yoke with rows of beadwork across it, open sleeves that end at the elbow in a fringe, thongs tied in rows down the skirt and a deep fringe at the hem, a belt set with silver discs: a woman of the plains, on a working day or at a dance.',
  walks: ['townsfolk', 'labourer', 'learned', 'performer', 'traveller', 'gentry'],
  frame: 'feminine',
  tags: ['skirted', 'halfsleeves'],
  channels: { main: HIDE, yoke: { label: 'Yoke & sleeves', color: '#e0c79c', kind: 'leather' }, fringe: FRINGE, trim: BEADWORK, bead: { label: 'Beads', color: '#c8402f', kind: 'plastic' }, belt: { label: 'Belt', color: '#5a3826', kind: 'leather' }, disc: { label: 'Discs', color: SILVER, kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.0015, waist = t.m('waist', -0.03), ease = torsoEase(c), fit: Fit = (th, tt) => O + ease(th, tt), over: Fit = (th, tt) => fit(th, tt) + 0.0022;
    const neck: Line = (th) => t.m('neckBase', -0.012 - 0.012 * near(th, FRONT, 1.1));
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt));
    // the yoke, over the shoulders and down to the breast, its edge cut in a fringe under a band of beads
    const yl = t.m('chest', 0.005), W = 0.98;
    bodice(c, 'yoke', yl, neck, (_k, th, tt) => over(th, tt), undefined, 16);
    for (const mid of [FRONT, BACK]) {
      const th: [number, number] = [mid - W, mid + W];
      fringe(c, 'fringe', 'torso', yl + 0.006 / L, 0.075, -1, over, { theta: th, n: 30 });
      for (const [y, h] of [[0.004, 0.02], [0.05, 0.013], [0.085, 0.008]]) c.loft('trim', t, { from: yl + y / L, to: yl + (y + h) / L, theta: [mid - W + y * 2.4, mid + W - y * 2.4], steps: 2, cols: 18, tear: false, lipStart: 0.002, lipEnd: 0.002, offset: (_k, a, tt) => over(a, tt) + 0.0016 });
      if (!c.ragged) rivets(c, 'bead', t, yl + 0.0385 / L, spread(mid - W * 0.8, mid + W * 0.8, 9), (a, tt) => over(a, tt) + 0.001, 0.0042);
    }
    piping(c, 'trim', t, (f) => [neck(f * TAU) - 0.003 / L, f * TAU], (a, tt) => over(a, tt) + 0.0006, 0.0034, 44, 4);
    // sleeves of the same skin, open below the elbow
    const end = arm.m('elbow', 0.03), base = fitted(c, O + 0.0012, { tight: 0.004, slack: 0.006, folds: 0.002 }), sl: Fit = (a, tt) => base(a, tt) + 0.034 * Math.pow(smoothstep(arm.m('shoulder', 0.06), end, tt), 1.3) * (0.3 + 0.7 * near(a, BACK, 1.8));
    fittedSleeves(c, 'yoke', end, sl, { ink: 'ink', neck, lip: 0.007 });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      if (!(c.torn && sgn > 0)) fringe(c, 'fringe', tube, end - 0.004 / AL, 0.07, 1, (a) => sl(a, end), { n: 26, L: AL });
      c.loft('trim', tube, { from: end - 0.026 / AL, to: end - 0.006 / AL, steps: 2, cols: 22, tear: false, lipStart: 0.002, offset: (_k, a, tt) => sl(a, tt) + 0.0014 });
    });
    bustLines(c, 'ink', fit, { under: false });
    torsoStrokes(c, 'ink', (a, tt) => fit(a, tt) + 0.0004, [[t.m('waist', 0.07), t.m('waist', 0.03), 1.3, 0.8]]);
    torsoStrokes(c, 'ink', (a, tt) => fit(a, tt) + 0.0004, [[t.m('waist', 0.08), t.m('waist', 0.035), 1.3, 0.7]], {}, BACK);
    for (const a of [0, Math.PI]) sinew(c, 'ink', fit, waist + 0.03 / L, t.m('chest', -0.04), a, 5);
    // the skirt: the fringe is the same skin a little longer, under it
    const shape: SkirtOpts = { top: t.sOf(waist), hem: 0.31, offset: O, flare: 0.2, pleats: 5, pleatDepth: 0.014, cols: 52, clear: 0.02, seat: 0.07, rows: 18, bloom: 0.006, ...OWN_THIGH };
    skirt(c, 'fringe', { ...shape, hem: shape.hem - 0.06, offset: O - 0.0015, hemFn: (th) => -0.05 * (1 - zig(th, 0, TAU, 52)) * (c.torn ? 1.3 : 1), range: [fringeFrom(shape, 0.06), 1] });
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.925, 0.965], extra: 0.0018, lip: 0 });
    skirt(c, 'trim', { ...shape, range: [0.865, 0.88], extra: 0.0018, lip: 0 });
    for (const [v, k] of [[0.34, 0.18], [0.62, 0]] as const) ties(c, 'fringe', 'bead', shape, spread(FRONT - 1.05 + k, FRONT + 1.05 - k, 5).concat(spread(BACK - 0.8, BACK + 0.8, 3)), v, 0.13);
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.2, 0.84], 0.007);
    // the belt: discs all the way round, and its long end at the left hip
    const by = waist - 0.004 / L, bo = O + 0.001, n = 11;
    band(c, 'belt', t, by - 0.019 / L, by + 0.019 / L, bo, 0.0042);
    for (let i = 0; i < n; i++) {
      if (c.ragged && c.rand(i + 60) < (c.torn ? 0.5 : 0.2)) continue;
      const at = on(t, by, FRONT + (i / n) * TAU, bo + 0.0048);
      ball(c.m('disc'), facing(at.p, at.n, [0.017, 0.017, 0.0042]), skinAt(t, by), { rows: 4, cols: 12 });
      ball(c.m('belt'), facing(at.p.clone().addScaledVector(at.n, 0.004), at.n, [0.0044, 0.0044, 0.0012]), skinAt(t, by), { rows: 2, cols: 6 });
    }
    if (!c.torn) for (const [v0, v1, ch, w] of [[0.0, 0.42, 'belt', 0.05], [0.1, 0.14, 'disc', 0.034], [0.22, 0.26, 'disc', 0.034], [0.34, 0.38, 'disc', 0.034]] as const) skirt(c, ch, { ...shape, theta: [0.5 - w, 0.5 + w], range: [Math.max(0.01, v0), v1], extra: ch === 'belt' ? 0.0056 : 0.0072, lip: 0.001, cols: 3 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.08)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('elbow', -0.03))],
});

registerPart({
  id: 'warshirt',
  slot: 'top',
  ...filed('medieval-steam americas'),
  label: 'War shirt',
  about: 'A shirt of pale tanned skin to the thigh, open at the sides, a broad strip of beadwork over each shoulder and down each sleeve with locks of dark hair and white fur hanging from its edge, a bib of red cloth at the neck, short bars painted on the arms for what has been done: not worn every day, nor by everybody.',
  walks: ['guard', 'gentry', 'rogue', 'performer', 'learned'],
  tags: ['skirted', 'longsleeve'],
  channels: { main: { ...HIDE, color: '#dcc79f' }, fringe: { ...FRINGE, color: '#c0a171' }, trim: { ...BEADWORK, color: '#3a78a8' }, bib: { label: 'Bib', color: '#a83428', kind: 'felt' }, lock: { label: 'Hair locks', color: '#2a211b', kind: 'hair' }, fur: { label: 'Fur tails', color: '#efe9dc', kind: 'fur' }, paint: { label: 'Paint', color: '#7a2f22' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.002, ease = torsoEase(c), fit: Fit = (th, tt) => O + ease(th, tt), waist = t.m('waist', -0.03), neck = neckline(c, 0.012);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt));
    // the bib, before and behind, edged with beads
    for (const mid of [FRONT, BACK]) {
      const W = 0.46, lo: Line = (th) => neck(FRONT) - (0.016 + 0.092 * (1 - Math.pow(Math.abs(th - mid) / W, 1.4))) / L;
      c.loft('bib', t, { from: lo, to: (th) => neck(th) - 0.001 / L, theta: [mid - W, mid + W], rows: 6, cols: 16, tear: false, lipStart: 0.002, offset: (_k, th, tt) => fit(th, tt) + 0.0016 });
      piping(c, 'trim', t, (f) => { const th = mid - W + 2 * W * f; return [lo(th) + 0.003 / L, th]; }, (th, tt) => fit(th, tt) + 0.0026, 0.0032, 18, 4);
    }
    // the strips over the shoulders, with locks hanging from their lower ends and their outer edge
    const yl = t.m('chest', -0.06), S = 0.66, gone = (i: number) => c.ragged && c.rand(i) < (c.torn ? 0.6 : 0.3);
    let id = 0;
    const hang = (tube: Parameters<Ctx['loft']>[1], p: (f: number) => [number, number], off: Fit, fat = 1) => { const i = id++; if (gone(i)) return; const ch = i % 3 === 1 ? 'fur' : 'lock'; piping(c, ch, tube, p, (a, tt) => off(a, tt) + 0.0052, (f) => fat * 0.0052 * Math.pow(Math.sin(Math.PI * lerp(0.14, 0.97, f)), 0.7), 7, 5); };
    for (const mid of [FRONT, BACK]) for (const s of [1, -1]) {
      const a = mid + s * S;
      ridge(c, 'trim', t, yl, neck(a) - 0.006 / L, a, 0.15, (_k, th, tt) => fit(th, tt) + 0.0004, 0.0022, 16);
      for (const e of [1, -1]) piping(c, 'bib', t, (f) => [lerp(yl, neck(a) - 0.008 / L, f), a + e * 0.155], (th, tt) => fit(th, tt) + 0.0012, 0.0022, 10, 4);
      for (const x of [-0.11, 0, 0.11]) hang(t, (f) => [yl - (0.075 * f) / L, a + x + s * 0.02 * f], fit);
      for (const y of [0.05, 0.1]) hang(t, (f) => [yl + (y - 0.07 * f) / L, a + s * (0.18 + 0.05 * f)], fit, 0.9);
    }
    for (const a of [0, Math.PI]) sinew(c, 'ink', fit, waist + 0.03 / L, t.m('chest', -0.05), a, 4);
    bustLines(c, 'ink', fit, { under: false });
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('waist', 0.07), t.m('waist', 0.03), 1.3, 0.8]]);
    const wrist = arm.m('wrist', -0.008), sl = fitted(c, O, { tight: 0.006, slack: 0.009, folds: 0.003 });
    fittedSleeves(c, 'main', wrist, sl, { ink: 'ink', lip: 0.006, neck });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), a0 = arm.m('shoulder', 0.045), UP = 90 * DEG;
      c.loft('trim', tube, { from: a0, to: wrist - 0.012 / AL, theta: [UP - 0.36, UP + 0.36], cols: 5, rows: finer(arm, arm.m('elbow'), 22), tear: false, offset: (_k, a, tt) => sl(a, tt) + 0.0018 });
      for (const e of [1, -1]) piping(c, 'bib', tube, (f) => [lerp(a0, wrist - 0.014 / AL, f), UP + e * 0.37], (a, tt) => sl(a, tt) + 0.001, 0.0021, 22, 4);
      // (the locks lie along the sleeve, down its back edge)
      const back = UP + sgn * -0.42;
      for (let i = 0; i < 7; i++) hang(tube, (f) => [lerp(a0 + 0.03 / AL, wrist - 0.1 / AL, i / 6) + (0.072 * f) / AL, back - sgn * (0.02 + 0.3 * f)], sl);
      if (!(c.torn && sgn > 0)) fringe(c, 'fringe', tube, wrist - 0.003 / AL, 0.04, 1, (a) => sl(a, wrist) - 0.001, { n: 20, L: AL });
      const e0 = arm.m('elbow', 0.05);
      for (let i = 0; i < 4; i++) strokes(c, 'paint', tube, (a, tt) => sl(a, tt) + 0.0009, [[e0 + (0.022 * i) / AL, e0 + (0.022 * i) / AL, UP + sgn * 0.55, UP + sgn * 1.5]], { taper: false, width: 0.0085, n: 6 });
    });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - 0.2, offset: O, flare: 0.07, pleats: 4, pleatDepth: 0.008, cols: 52, ...HIP_LENGTH, bloom: 0.006, hemFn: (th) => 0.045 * Math.pow(Math.abs(Math.cos(th)), 3) * -1 };
    skirt(c, 'fringe', { ...shape, hem: shape.hem - 0.055, offset: O - 0.0015, hemFn: (th) => shape.hemFn!(th) - (c.torn ? 0.06 : 0.045) * (1 - zig(th, 0, TAU, 52)), range: [fringeFrom(shape, 0.055), 1] });
    skirt(c, 'main', shape);
    // the sides open from the hip down
    skirtLines(c, 'ink', shape, [0, Math.PI], [0.35, 1], 0.014);
    skirtLines(c, 'ink', shape, [FRONT - 0.7, FRONT + 0.8, BACK - 0.6, BACK + 0.5], [0.3, 0.88]);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.07)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.02))],
});

registerPart({
  id: 'steptunic',
  slot: 'top',
  ...filed('medieval-sail americas'),
  label: 'Woven tunic with a stepped band',
  about: 'A wide straight tunic to the knee, one piece of fine wool folded over at the shoulder and sewn up the sides with holes left for the arms, a stepped yoke let into it at the neck and a band of stepped figures woven round the middle: the mountain towns, where who somebody is can be read off what they have on.',
  walks: ['gentry', 'guard', 'learned', 'labourer', 'townsfolk', 'traveller'],
  tags: ['skirted', 'halfsleeves', 'ease'],
  channels: { main: { label: 'Wool', color: '#a5322a' }, band: { label: 'Band & yoke', color: '#26222a' }, figure: { label: 'Figures', color: '#e0b13e' }, second: { label: 'Second figures', color: '#e9e0c8' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.002, waist = t.m('waist', -0.03), neck = neckline(c, 0.01), chest = t.m('chest', 0.02), FULL = 0.024;
    // it falls straight from the chest and does not go in at the waist
    const fit: Fit = (th, tt) => O + FULL * smoothstep(chest, t.m('waist', 0.05), tt) * (0.7 + 0.3 * Math.abs(Math.cos(th)));
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt));
    // the yoke, before and behind: a stepped point under the neck
    for (const mid of [FRONT, BACK]) for (const [w, d0, d1] of [[0.6, 0, 0.05], [0.42, 0.05, 0.085], [0.24, 0.085, 0.12]]) c.loft('band', t, { from: (th) => (d0 ? 0 : 0) + neck(FRONT) - (d1 + 0.004) / L, to: (th) => (d0 ? neck(FRONT) - d0 / L : neck(th) - 0.001 / L), theta: [mid - w, mid + w], steps: 2, cols: Math.round(w * 26), tear: false, offset: (_k, th, tt) => fit(th, tt) + 0.0015 });
    for (const mid of [FRONT, BACK]) if (!c.ragged || mid === FRONT) for (const x of [-0.3, 0, 0.3]) steps4(c, t, fit, mid + x, neck(FRONT) - (x ? 0.03 : 0.07) / L);
    piping(c, 'figure', t, (f) => [neck(f * TAU) - 0.002 / L, f * TAU], (th, tt) => fit(th, tt) + 0.0008, 0.0034, 44, 4);
    // short wide sleeves: the width of the cloth, no more
    const end = arm.m('bicep', 0.01), sl: Fit = (th, tt) => O + 0.003 + 0.02 * smoothstep(arm.m('shoulder', 0.02), end, tt) * (0.45 + 0.55 * near(th, BACK, 1.8));
    fittedSleeves(c, 'main', end, sl, { neck, lip: 0.007 });
    c.sides((side) => { const tube = c.tube('arm', side); c.loft('band', tube, { from: end - 0.03 / AL, to: end - 0.004 / AL, steps: 2, cols: 20, tear: false, offset: (_k, th, tt) => sl(th, tt) + 0.0014 }); c.loft('figure', tube, { from: end - 0.02 / AL, to: end - 0.014 / AL, steps: 1, cols: 20, tear: false, offset: (_k, th, tt) => sl(th, tt) + 0.0022 }); });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.32 : 0.4), offset: O + FULL * 0.86, flare: 0.05, pleats: 4, pleatDepth: 0.01, cols: 56, clear: 0.024, crease: 0.01, seat: 0.06, rows: 14, ...OWN_THIGH };
    skirt(c, 'main', shape);
    // the band round the middle: dark, a stepped lozenge every so often, a small one between
    const H = 0.066, len = shape.top - shape.hem, N = 9;
    c.loft('band', t, { from: waist, to: waist + H / L, steps: 3, cols: 56, tear: false, offset: (_k, th, tt) => fit(th, tt) + 0.0012 });
    skirt(c, 'band', { ...shape, range: [0, H / len], extra: 0.0012, lip: 0 });
    for (const [y, dir] of [[H, 1], [H, -1]] as const) dir > 0 ? c.loft('figure', t, { from: waist + y / L, to: waist + (y + 0.007) / L, steps: 1, cols: 56, tear: false, offset: (_k, th, tt) => fit(th, tt) + 0.0016 }) : skirt(c, 'figure', { ...shape, range: [y / len, (y + 0.007) / len], extra: 0.0016, lip: 0 });
    for (let i = 0; i < N; i++) {
      const a = FRONT + (i / N) * TAU, w = 0.3, fade = c.torn && i % 4 === 2;
      if (fade) continue;
      for (const dir of [1, -1] as const) { steps(c, i % 2 ? 'second' : 'figure', fit, shape, a, w, 4, 0.0135, dir, 0, 0.0022); steps(c, 'main', fit, shape, a, w * 0.5, 2, 0.0135, dir, 0, 0.003); }
    }
    skirt(c, 'band', { ...shape, range: [0.93, 0.985], extra: 0.0015, lip: 0 });
    skirt(c, 'figure', { ...shape, range: [0.95, 0.963], extra: 0.0024, lip: 0 });
    skirtLines(c, 'ink', shape, [0, Math.PI, FRONT - 0.7, FRONT + 0.75, BACK - 0.5, BACK + 0.6], [0.3, 0.9], 0.008);
    for (const a of [0, Math.PI]) strokes(c, 'ink', t, (th, tt) => fit(th, tt) + 0.0004, [[waist + (H + 0.012) / L, t.m('chest', -0.03), a, a]], { taper: false, width: 0.0017 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.06)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('bicep', -0.03))],
});
/** A small four-stepped square on a yoke. */
function steps4(c: Ctx, t: Ctx['t']['torso'], fit: Fit, a: number, at: number): void {
  const L = t.length, h = 0.0085;
  for (const [w, y] of [[0.035, -1], [0.075, 0], [0.035, 1]]) c.loft(w > 0.05 ? 'figure' : 'second', t, { from: at + ((y - 0.5) * h) / L, to: at + ((y + 0.5) * h) / L, theta: [a - w, a + w], steps: 1, cols: 2, tear: false, offset: (_k, th, tt) => fit(th, tt) + 0.0024 });
}

registerPart({
  id: 'pinneddress',
  slot: 'top',
  ...filed('medieval-sail americas'),
  label: 'Wrapped dress with two pins',
  about: 'One great rectangle of woven wool wrapped round under the arms down to the ankle, drawn up over the shoulders and held there by two long silver pins with a cord between them, a broad patterned belt wound tight round the waist: a woman of the terraces, a weaver, a lady of the high city.',
  walks: ['townsfolk', 'labourer', 'learned', 'gentry', 'performer'],
  frame: 'feminine',
  tags: ['skirted', 'lowneck'],
  channels: { main: { label: 'Wool', color: '#2f3f66' }, band: { label: 'Bands', color: '#b8403a' }, figure: { label: 'Figures', color: '#e6c35a' }, belt: { label: 'Belt', color: '#c25a2c', kind: 'braid' }, pins: { label: 'Pins', color: SILVER, kind: 'metal' }, cord: { label: 'Cord & tassels', color: '#d9a640' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top + 0.0015, waist = t.m('waist', -0.03), ease = torsoEase(c), fit: Fit = (th, tt) => O + ease(th, tt), line = strapLine(c, 0.115, 0.055, 0.03, 1, 0.05), cut = line.cut!;
    underBriefs(c, 'main');
    bodice(c, 'main', waist, line, (_k, th, tt) => fit(th, tt));
    collarTrim(c, 'band', line, O, 0.018);
    bustLines(c, 'ink', fit, {});
    // drawn up into folds under each pin
    for (const s of [1, -1]) strokes(c, 'ink', t, (th, tt) => fit(th, tt) + 0.0005, [[t.m('chest', -0.03), t.m('chest', 0.06), FRONT - s * 0.42, FRONT - s * 0.78], [t.m('chest', 0.0), t.m('chest', 0.065), FRONT - s * 1.12, FRONT - s * 0.9], [t.m('waist', 0.05), t.m('chest', -0.06), FRONT - s * 0.75, FRONT - s * 1.02]], { width: 0.002 });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: 0.1, offset: O, flare: 0.15, pleats: 6, pleatDepth: 0.016, cols: 54, clear: 0.024, seat: 0.08, rows: 22, bloom: 0.004, ...OWN_THIGH }, len = shape.top - shape.hem;
    skirt(c, 'main', shape);
    for (const [v0, v1, ch, ex] of [[0.86, 0.985, 'band', 0.0016], [0.885, 0.9, 'figure', 0.0024], [0.945, 0.96, 'figure', 0.0024], [0.79, 0.81, 'band', 0.0016]] as const) skirt(c, ch, { ...shape, range: [v0, v1], extra: ex, lip: 0 });
    // the edge of the wrap, down the left side, bound in the same colour
    skirt(c, 'band', { ...shape, theta: [0.32, 0.4], range: [0.02, 0.99], extra: 0.0022, lip: 0, cols: 2 });
    skirtLines(c, 'ink', shape, [0.29, ...pleatLines(shape)], [0.12, 0.78], 0.008);
    // the belt: broad, a stripe along each edge, its figures between, the ends hanging at the right hip
    const b0 = waist - 0.034 / L, b1 = waist + 0.05 / L, bo = O + 0.002;
    c.loft('belt', t, { from: b0, to: b1, steps: 5, cols: 48, tear: false, lipStart: 0.004, lipEnd: 0.004, offset: (k, th, tt) => fit(th, tt) + bo - O + 0.003 * Math.sqrt(Math.sin(Math.PI * lerp(0.08, 0.92, k))) });
    for (const y of [b0 + 0.009 / L, b1 - 0.009 / L]) c.loft('figure', t, { from: y - 0.0045 / L, to: y + 0.0045 / L, steps: 2, cols: 48, tear: false, offset: (k, th, tt) => fit(th, tt) + bo - O + 0.0034 + 0.0008 * Math.sin(Math.PI * k) });
    if (!c.torn) for (const [da, f] of [[-0.06, 0.3], [0.07, 0.24]]) { skirt(c, 'belt', { ...shape, theta: [2.35 + da - 0.05, 2.35 + da + 0.05], range: [0.01, f], extra: 0.0055, lip: 0.001, cols: 3 }); if (!c.ragged) skirt(c, 'cord', { ...shape, theta: [2.35 + da - 0.05, 2.35 + da + 0.05], range: [f, f + 0.035 / len], extra: 0.0052, lip: 0, cols: 6, hemFn: undefined }); }
    // the pins: a broad flat disc on a long shank that sticks up behind it, a cord slung between
    const th0 = 0.86, tp = Math.min(cut.neck(th0) - 0.004 / L, t.m('chest', 0.085)), sk = (p: Vector3) => skinAt(t, t.tOf(p.y));
    for (const th of [th0, Math.PI - th0]) {
      const at = on(t, tp, th, fit(th, tp) + 0.006), s = sk(at.p), side = Math.sign(Math.cos(th)), dir = new Vector3(-side * 0.45, 0.85, 0.12).normalize();
      ball(c.m('pins'), facing(at.p, at.n, [0.0205, 0.0205, 0.0046]), s, { rows: 4, cols: 16 });
      ball(c.m('pins'), facing(at.p.clone().addScaledVector(at.n, 0.004), at.n, [0.007, 0.007, 0.004]), s, { rows: 3, cols: 8 });
      sweep(c.m('pins'), [at.p.clone().addScaledVector(dir, 0.012), at.p.clone().addScaledVector(dir, -0.045).addScaledVector(at.n, 0.002), at.p.clone().addScaledVector(dir, -0.082).addScaledVector(at.n, 0.004)], (f) => 0.0028 * (1 - 0.75 * f), s, { cols: 5, caps: true });
    }
    if (!c.torn) {
      piping(c, 'cord', t, (f) => [tp - (0.02 + 0.055 * Math.sin(Math.PI * f)) / L, lerp(th0 + 0.04, Math.PI - th0 - 0.04, f)], (th, tt) => fit(th, tt) + 0.004, 0.003, 22, 5);
      if (!c.ragged) for (const x of [-0.05, 0.05]) piping(c, 'cord', t, (f) => [tp - (0.074 + 0.05 * f) / L, FRONT + x * (1 + f)], (th, tt) => fit(th, tt) + 0.0052, (f) => 0.0028 + 0.0045 * smoothstep(0.45, 0.6, f), 7, 6);
    }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('chest', 0.02)), ...underBriefsCovers(c)],
});

// ---- legs and feet --------------------------------------------------------------------------------

const LEGEND = (c: Ctx) => c.t.legL.m('ankle', -0.02);
registerPart({
  id: 'flapleggings',
  slot: 'bottom',
  ...filed('medieval-steam americas'),
  label: 'Leggings with a beaded flap',
  about: 'Leggings of dark trade cloth cut straight, their outer seam left as a wide flap edged with ribbon and beads, gartered under the knee, and between them a long breechcloth whose ends hang before and behind with a border worked on them: the woods, the lakes and the plains alike.',
  walks: ['guard', 'traveller', 'gentry', 'performer', 'rogue', 'townsfolk', 'learned'],
  tags: ['trousers'],
  channels: { main: { label: 'Cloth', color: '#28344f' }, flap: { label: 'Breechcloth', color: '#a83428', kind: 'felt' }, trim: { ...BEADWORK, color: '#e3d6b4', label: 'Beaded edges' }, garter: { label: 'Garters', color: '#d08a34', kind: 'braid' }, ink: INK },
  build(c) {
    const B = LAYER.bottom + 0.001, leg = c.t.legL, L = leg.length, top = seat(c, 'main', B), end = LEGEND(c), knee = leg.m('knee', 0.01), fold = creases(leg, knee, BACK, 0.003), off: Fit = (th, t) => B + 0.0035 * smoothstep(0.03, 0.2, t) + 0.004 * smoothstep(leg.m('knee', 0.09), end, t) + (t > 0 ? fold(th, t) : 0);
    trouserLegs(c, 'main', (sgn) => (c.torn && sgn > 0 ? leg.m('knee', 0.2) : end), (_k, th, t) => off(th, t), 0.005, finer(leg, knee, 26, 0.14));
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), low = c.torn && sgn > 0 ? leg.m('knee', 0.19) : end - 0.002, o = outer(sgn), hi = leg.m('hip', 0.09);
      // the flap: it stands off the outside of the leg, and its edge is the ribbon
      const wing = (ch: string, a: number, b: number, extra: number) => c.loft(ch, tube, { from: hi, to: low, theta: [o + sgn * a, o + sgn * b].sort((x, y) => x - y) as [number, number], cols: 4, rows: finer(leg, knee, 26, 0.14), tear: false, lipStart: 0.002, lipEnd: 0.003, offset: (_k, th, t) => off(th, t) + extra + 0.009 * smoothstep(0.75, 0, Math.abs(th - o - sgn * -0.3) / 0.6) * smoothstep(hi, hi + 0.12, t) });
      wing('main', -0.42, 0.08, 0.0016);
      wing('trim', -0.42, -0.26, 0.0032);
      const g = leg.m('knee', 0.075);
      band(c, 'garter', tube, g - 0.013 / L, g + 0.013 / L, B + 0.006, 0.0032);
      if (!c.ragged) for (const x of [-0.12, 0.06, 0.2]) piping(c, 'garter', tube, (f) => [g + (0.012 + 0.07 * f) / L, o + sgn * (0.35 + x) + 0.03 * f], (th, t) => off(th, t) + 0.006, (f) => 0.0026 + 0.0022 * f, 6, 5);
      legLines(c, 'ink', tube, sgn, off, low, { stack: false, seam: false });
    });
    const t = c.t.torso, TL = t.length;
    for (const [mid, len] of [[FRONT, 0.4], [BACK, 0.36]] as const) {
      const W = 0.42, shape: SkirtOpts = { top: t.sOf(top - 0.02), hem: c.d.hipY - (c.torn && mid === BACK ? 0.2 : len), offset: B + 0.005, flare: 0.02, cols: 12, clear: 0.02, crease: 0.008, seat: 0.05, theta: [mid - W, mid + W], rows: 14, split: 0.16, blend: OWN_THIGH.blend }, at = (a: number, b: number, v0: number, v1: number, ch: string, ex: number) => skirt(c, ch, { ...shape, theta: [mid + a, mid + b], range: [v0, v1], extra: ex, lip: 0, cols: 2 });
      skirt(c, 'flap', shape);
      at(-W + 0.03, W - 0.03, 0.9, 0.95, 'trim', 0.0016);
      for (const s of [1, -1]) at(s > 0 ? W - 0.09 : -W + 0.03, s > 0 ? W - 0.03 : -W + 0.09, 0.3, 0.92, 'trim', 0.0016);
      // a flower worked in the middle of it: a stem, leaves in pairs, a round head
      if (!c.ragged) { at(-0.012, 0.012, 0.58, 0.86, 'garter', 0.0014); for (const v of [0.64, 0.72, 0.8]) for (const s of [1, -1]) at(s > 0 ? 0.02 : -0.02 - 0.1, s > 0 ? 0.12 : -0.02, v, v + 0.028, 'trim', 0.0014); at(-0.075, 0.075, 0.5, 0.58, 'trim', 0.0014); at(-0.035, 0.035, 0.522, 0.558, 'garter', 0.0022); }
      skirtLines(c, 'ink', shape, [mid - 0.2, mid + 0.22], [0.08, 0.4], 0.006);
    }
    band(c, 'garter', t, top - 0.028 / TL, top + 0.002 / TL, B + 0.004, 0.0044);
  },
  covers: (c) => { const low = LEGEND(c) - 0.03; const out: Cover[] = [seatCover(c, c.t.torso.m('belt', 0.035)), { tube: 'legL', from: 0, to: c.torn ? c.t.legL.m('knee', 0.15) : low }, { tube: 'legR', from: 0, to: low }]; return out; },
});

registerPart({
  id: 'bandskirt',
  slot: 'bottom',
  ...filed('medieval-steam americas'),
  label: 'Woven skirt with bands',
  about: 'A length of heavy wool wrapped round and pleated in at the hips, down to the calf, woven across in bands of five colours, a long sash wound over the top of it with its tassels hanging: the market in a mountain valley, or a field above it.',
  walks: ['townsfolk', 'labourer', 'performer', 'learned', 'traveller'],
  frame: 'feminine',
  channels: { main: { label: 'Wool', color: '#8a2f3f' }, band: { label: 'Broad bands', color: '#24607a' }, light: { label: 'Light lines', color: '#ecd9a8' }, figure: { label: 'Patterned bands', color: '#d9822e', kind: 'braid' }, sash: { label: 'Sash', color: '#3f7a4a', kind: 'braid' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, B = LAYER.bottom + 0.001, top = t.m('belt', 0.055);
    underBriefs(c, 'main');
    const shape: SkirtOpts = { top: t.sOf(top), hem: c.torn ? 0.36 : 0.23, offset: B, flare: 0.3, pleats: 9, pleatDepth: 0.024, cols: 64, clear: 0.018, seat: 0.08, rows: 20, bloom: 0.006, ...OWN_THIGH };
    skirt(c, 'main', shape);
    for (const [v0, v1, ch] of [[0.24, 0.3, 'figure'], [0.42, 0.52, 'band'], [0.62, 0.66, 'figure'], [0.74, 0.86, 'band'], [0.92, 0.985, 'figure']] as const) {
      skirt(c, ch, { ...shape, range: [v0, v1], extra: 0.0014, lip: 0 });
      for (const v of [v0 - 0.006, v1 - 0.006]) skirt(c, 'light', { ...shape, range: [v, v + 0.012], extra: 0.002, lip: 0 });
    }
    skirtLines(c, 'ink', { ...shape, extra: 0.0012 }, pleatLines(shape), [0.08, 0.9], 0.009);
    band(c, 'sash', t, top - 0.05 / L, top + 0.006 / L, B + 0.001, 0.0062);
    strokes(c, 'ink', t, B + 0.008, [[top - 0.02 / L, top - 0.026 / L, 0, TAU]], { taper: false, width: 0.0014, n: 36 });
    if (!c.torn) for (const [da, f] of [[-0.05, 0.42], [0.08, 0.34]]) { skirt(c, 'sash', { ...shape, theta: [0.95 + da - 0.045, 0.95 + da + 0.045], range: [0.01, f], extra: 0.0068, lip: 0.001, cols: 3 }); if (!c.ragged) skirt(c, 'light', { ...shape, theta: [0.95 + da - 0.045, 0.95 + da + 0.045], range: [f, f + 0.06], extra: 0.0066, lip: 0, cols: 3 }); }
  },
  covers: underBriefsCovers,
});

const HIGHMOC: BootSpec = { off: 0.0066, top: 0.33, topFn: (th) => 0.012 * near(th, FRONT, 1), sole: 0.004, margin: 0.001, toe: 'round', throat: 0.03, fit: SHAFT, shaftOff: (k) => SHAFT + 0.004 * (1 - k), crisp: 0.55 };
registerPart({
  id: 'highmoccasins',
  slot: 'boots',
  ...filed('prehistoric | medieval-steam americas'),
  label: 'Tall wrapped moccasins',
  about: 'Soft hide from the sole to just under the knee, one edge wrapped over the other down the outside of the leg and shut with silver buttons, bound twice with a thong, the top folded over in a cuff with a fringe: they make no noise, turn thorns and come off quickly.',
  walks: ['guard', 'rogue', 'traveller', 'performer', 'gentry', 'learned', 'labourer'],
  tags: ['tall'],
  channels: { main: { ...HIDE, color: '#b58a58' }, cuff: { label: 'Cuff & fringe', color: '#d2b283', kind: 'leather' }, seam: { label: 'Seam & thongs', color: '#5a3f28', kind: 'leather' }, disc: { label: 'Buttons', color: SILVER, kind: 'metal' }, bead: { ...BEADWORK, label: 'Beads' } },
  build(c) {
    c.sides((side, sgn) => {
      const s = HIGHMOC, sh = shoe(c, side, sgn, s), { leg } = sh, o = sgn > 0 ? 0 : Math.PI, wrap = 0.0012;
      upper(sh, 'main');
      bootSole(sh, 'main');
      shaft(sh, 'main', (_k, th, t) => 0.0014 * Math.sin(th * 3 + leg.sOf(t) * 48));
      // the lap down the outside, and the gathered seam round the toes
      shaftSeam(sh, 'seam', (f) => [lerp(s.top - 0.05, 0.03, f), o + sgn * (0.35 + 0.12 * Math.sin(f * 5))], wrap, 0.002, 18);
      seam(sh, 'seam', (f) => [sh.fz(0.098 + 0.056 * Math.sin(Math.PI * f)), (90 + lerp(-64, 64, f)) * DEG], 0.0008, 0.002, 16);
      seam(sh, 'bead', (f) => [sh.fz(lerp(0.075, 0.13, f)), 90 * DEG], 0.001, 0.0034, 8);
      for (const [h, n] of [[0.045, 0], [0.19, 1]] as const) { for (const d of [0, 0.011]) shaftBand(sh, 'seam', h + d, h + d + 0.006, 0.0022, 0.002); if (!c.torn || n) { const nn = new Vector3(), p = onShaft(sh, leg.m('ankle', -h - 0.008), o + sgn * 0.75, 0.005, new Vector3(), nn); ball(c.m('seam'), facing(p, nn, [0.006, 0.005, 0.004]), skinAt(leg, leg.m('ankle', -h)), { rows: 3, cols: 6 }); for (const x of [0.1, -0.08]) shaftSeam(sh, 'seam', (f) => [h - 0.045 * f, o + sgn * (0.75 + x * f)], 0.0036, 0.0019, 6); } }
      for (const [i, h] of [0.09, 0.135, 0.245].entries()) { if (c.ragged && (i + (sgn > 0 ? 1 : 0)) % 2) continue; const nn = new Vector3(), p = onShaft(sh, leg.m('ankle', -h), o + sgn * 0.2, 0.003, new Vector3(), nn); ball(c.m('disc'), facing(p, nn, [0.0105, 0.0105, 0.004]), skinAt(leg, leg.m('ankle', -h)), { rows: 4, cols: 10 }); }
      // the cuff, and the fringe under it
      const ch = s.top - 0.055;
      if (!(c.torn && sgn > 0)) shaft(sh, 'cuff', (k) => 0.0022 + 0.004 * k, { from: leg.m('ankle', -ch - 0.006), to: (th) => leg.m('ankle', -ch + (0.03 + 0.045 * zig(th, 0, TAU, 26)) * (c.ragged ? 0.7 : 1)), steps: 3, rows: undefined, cols: 26, lipStart: 0, tear: false });
      shaftBand(sh, 'cuff', ch, s.top + 0.004, 0.0016, 0.0044, { steps: 4 });
      shaftBand(sh, 'bead', ch + 0.004, ch + 0.016, 0.006, 0.0018, { steps: 2 });
    });
  },
  covers: (c) => bootCovers(c, { ...HIGHMOC, top: HIGHMOC.top - 0.02 }),
});

// ---- on the head -----------------------------------------------------------------------------------

/** One feather: a flat blade on a quill, its tip in another colour, from `p` along `up` (they fan out by the way each one leans). */
export function feather(c: Ctx, o: { blade: string; tip?: string; quill?: string }, p: Vector3, up: Vector3, side: Vector3, len: number, w: number, bend: Vector3, skin: Parameters<typeof sweep>[3], from = 0.12): void {
  const P = (f: number) => p.clone().addScaledVector(up, len * f).addScaledVector(bend, len * f * f), wide = (f: number): [number, number] => [w * Math.pow(Math.max(0, Math.sin(Math.PI * lerp(0.2, 0.97, Math.pow(f, 1.25)))), 0.55), w * 0.13], cut = o.tip ? 0.76 : 1;
  sweep(c.m(o.blade), [from, 0.3, 0.5, cut * 0.9, cut].map(P), (f) => wide(lerp(from, cut, f)), skin, { cols: 6, caps: true, up: side });
  if (o.tip) sweep(c.m(o.tip), [cut - 0.03, 0.86, 0.94, 1].map(P), (f) => { const [a, b] = wide(lerp(cut - 0.03, 1, f)); return [a * 1.05, b * 1.2]; }, skin, { cols: 6, caps: true, up: side });
  if (o.quill) sweep(c.m(o.quill), [P(0), P(0.5), P(0.9)], (f) => w * 0.14 * (1 - 0.6 * f), skin, { cols: 4, caps: true });
}

registerPart({
  id: 'featherbonnet',
  slot: 'hat',
  ...filed('medieval-steam americas'),
  label: 'Feathered bonnet',
  about: 'A band of beadwork round the brow and standing up from it all the way round, leaning back like a flame in the wind, a crown of long white feathers tipped with black, red cloth wound at the foot of each and tails of white fur at the temples: every feather was given for something others saw done, and very few people ever have the whole of it.',
  walks: ['gentry'],
  channels: { main: { ...BEADWORK, color: '#2f6f96', label: 'Brow band' }, feather: { label: 'Feathers', color: '#f1ece0' }, tip: { label: 'Feather tips', color: '#231d1a' }, wrap: { label: 'Red cloth', color: '#b23426', kind: 'felt' }, fluff: { label: 'Down', color: '#e9ddc4', kind: 'fur' }, quill: { label: 'Quills', color: '#8a6a44' } },
  hat: { hair: 'keep', band: [-0.04, 0.03] },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = c.t.head.m('hatLine') - 0.035, over = (th: number, t: number) => hairOffsetAt(c, t, th) + 0.0015, N = 25, mid = new Vector3(0, 0, c.d.headZ);
    hoop(c, 'main', t0, t0 + 0.085, over, 0.0026, 40);
    for (const e of [0.004, 0.078]) hoop(c, 'wrap', t0 + e - 0.006, t0 + e + 0.006, (th, t) => over(th, t) + 0.0018, 0.0018, 36);
    for (let i = 0; i < N; i++) {
      if (c.ragged && c.rand(i + 3) < (c.torn ? 0.5 : 0.18)) continue;
      const a = ((i + 0.5) / N - 0.5) * 2, th = FRONT + a * Math.PI * 0.94, q = onHead(c, t0 + 0.075, th, (over(th, t0 + 0.075) + 0.0035) / hs), out = q.p.clone().sub(mid).setY(0).normalize(), k = Math.abs(a);
      // they stand up at the brow and lie further back towards the nape, the longest before
      const up = new Vector3(0, 1, 0).addScaledVector(out, 0.12 + 0.42 * k).add(new Vector3(0, 0, -0.32 * (1 - k) - 0.1)).normalize(), side = new Vector3().crossVectors(up, out).normalize(), len = lerp(0.205, 0.165, k) * hs * (0.96 + 0.08 * noise1(i * 3.1));
      feather(c, { blade: 'feather', tip: 'tip', quill: 'quill' }, q.p, up, side, len, 0.0165 * hs, out.clone().multiplyScalar(0.12).add(new Vector3(0, 0, -0.08)), hd);
      sweep(c.m('wrap'), [q.p.clone().addScaledVector(up, -0.006 * hs), q.p.clone().addScaledVector(up, 0.02 * hs)], (f) => (0.0052 - 0.0012 * f) * hs, hd, { cols: 6, caps: true });
      ball(c.m('fluff'), facing(q.p.clone().addScaledVector(up, 0.026 * hs).addScaledVector(out, 0.002 * hs), out, [0.0085 * hs, 0.0105 * hs, 0.005 * hs]), hd, { rows: 4, cols: 6 });
    }
    // the tails at the temples: from the band down past the jaw
    if (!c.torn) for (const s of [1, -1]) for (const [j, da] of [0, 0.14].entries()) {
      if (c.ragged && j) continue;
      const th = FRONT + s * (1.22 + da), pts = spread(t0 + 0.02, 0.14, 6).map((tt) => onHead(c, tt, th, Math.max(over(th, tt), 0.004) / hs + 0.0075).p), e = pts[5];
      ball(c.m('wrap'), facing(pts[0], new Vector3(s, 0, 0.3).normalize(), [0.0125 * hs, 0.0125 * hs, 0.006 * hs]), hd, { rows: 4, cols: 9 });
      sweep(c.m('fluff'), [...pts, e.clone().add(new Vector3(0, -0.028 * hs, 0.004))], (f) => (0.0062 + 0.0018 * Math.sin(f * 20)) * hs * (f > 0.95 ? 0.4 : 1), hd, { cols: 6, caps: true });
    }
  },
});

registerPart({
  id: 'flapcap',
  slot: 'hat',
  ...filed('medieval-machine americas'),
  label: 'Knitted cap with ear flaps',
  about: 'A cap knitted in fine bright wool to a soft point with a tassel on it, rows of zigzags and little beasts worked round it, a flap over each ear that ends in a plaited cord: the high pastures, where the wind comes straight off the ice.',
  walks: ['labourer', 'traveller', 'townsfolk', 'performer', 'learned'],
  channels: { main: { label: 'Wool', color: '#b8362e', kind: 'knit' }, band: { label: 'Bands', color: '#2c5f86', kind: 'knit' }, figure: { label: 'Figures', color: '#f0dca0' }, tuft: { label: 'Tassels & cords', color: '#e0a02e', kind: 'knit' }, ink: INK },
  hat: { hair: 'tuck', line: 0.68, hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.05) + 0.003, lo = line + 0.015, wide = Math.max(g + 0.002, maxHairAt(c, line - 0.16) + 0.003), mid = new Vector3(0, c.t.head.sOf(0.62), c.d.headZ), way = new Vector3(0, 0.94, -0.34).normalize(), v = new Vector3(), peak = (p: Vector3) => void p.addScaledVector(way, 0.062 * hs * Math.pow(Math.max(0, v.copy(p).sub(mid).normalize().dot(way)), 9));
    dome(c, 'main', lo, (k) => g + 0.001 * k, peak, 40, 18);
    const ring = (ch: string, a: number, b: number, lift: number) => c.loft(ch, 'head', { from: a, to: b, steps: 3, cols: 40, tear: false, lipStart: 0.0018, lipEnd: 0.0018, offset: () => g + lift, warp: undefined });
    ring('band', lo - 0.006, lo + 0.05, 0.0022);
    ring('band', lo + 0.115, lo + 0.165, 0.0018);
    // zigzags in the bands, and a row of small beasts between them
    for (const [y, h, n, seed] of [[lo + 0.022, 0.014, 26, 0], [lo + 0.14, 0.014, 22, 1]]) piping(c, 'figure', 'head', (f) => { const i = Math.round(f * n * 2); return [y + (i % 2 ? h : -h), FRONT + seed * 0.1 + (i / (n * 2)) * TAU]; }, g + 0.0038, 0.0017 * hs, n * 2, 4);
    if (!c.ragged) for (let i = 0; i < 14; i++) { const a = FRONT + ((i + 0.5) / 14) * TAU, y = lo + 0.082; for (const [dx, dy, w, h] of [[0, 0, 0.0095, 0.0036], [0.0085, 0.0065, 0.0028, 0.0062], [-0.006, -0.0062, 0.0018, 0.004], [0.005, -0.0062, 0.0018, 0.004]]) { const q = onHead(c, y + dy / (0.24 * hs) * hs, a + dx * 9.5, (g + 0.0022) / hs); ball(c.m('figure'), facing(q.p, q.n, [w * hs, h * hs, 0.0014 * hs]), hd, { rows: 2, cols: 4 }); } }
    // the flaps: long over the ear, nothing before or behind
    const yLine = c.t.head.sOf(lo + 0.02), flap = (a: number) => yLine - (0.012 + 0.125 * Math.pow(near((a * DEG) as number, 92 * DEG, 0.72), 0.8)) * hs;
    for (const [ch, ex, k] of [['band', 0, 1], ['main', 0.0035, 0.86]] as const) curtain(c, ch, { a0: 50, top: lo + 0.03, bottom: (a) => lerp(yLine, flap(a), k), gap: (wide + ex) / hs, gapTop: (g + ex * 0.4) / hs, join: lo - 0.12, thick: 0.007, hang: 0.2, rows: 7, cols: 64, rigid: true });
    // a cord from each flap, and the tassels
    const tassel = (p: Vector3, s: number, k = 1) => { ball(c.m('tuft'), facing(p, Y, [0.007 * hs * k, 0.007 * hs * k, 0.007 * hs * k]), hd, { rows: 4, cols: 7 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; sweep(c.m('tuft'), [p, p.clone().add(new Vector3(Math.cos(a) * 0.008 * k, s * 0.012 * k, Math.sin(a) * 0.008 * k).multiplyScalar(hs)), p.clone().add(new Vector3(Math.cos(a) * 0.011 * k, s * 0.034 * k, Math.sin(a) * 0.011 * k).multiplyScalar(hs))], (f) => (0.0032 - 0.0006 * f) * hs * k, hd, { cols: 4, caps: true }); } };
    for (const s of [1, -1]) {
      if (c.torn && s > 0) continue;
      const tt = c.t.head.tOf(flap(92) + 0.004 * hs), a = onHead(c, tt, FRONT + s * 92 * DEG, (wide + 0.002) / hs).p, e = a.clone().add(new Vector3(s * 0.004, -0.062, 0.006).multiplyScalar(hs));
      sweep(c.m('tuft'), [a, a.clone().lerp(e, 0.5), e], (f) => (0.005 + 0.0009 * Math.sin(f * 40)) * hs, hd, { cols: 5 });
      if (!c.ragged) tassel(e, -1, 0.8);
    }
    const tip = c.t.head.pos(1, FRONT, new Vector3()).addScaledVector(Y, g); peak(tip);
    if (!c.torn) tassel(tip.addScaledVector(way, -0.002), 0.5, 1.6);
  },
});

registerPart({
  id: 'roachcrest',
  slot: 'hat',
  ...filed('prehistoric | medieval-steam americas'),
  label: 'Crest of red hair',
  about: 'A stiff crest of deer hair dyed red, with a ruff of longer dark hair down its middle, standing from the brow to the nape, and one long feather upright in it that turns as the head does: a dancer, a scout, a young man who would like to be looked at.',
  walks: ['guard', 'rogue', 'performer'],
  channels: { main: { label: 'Dyed hair', color: '#b8382a', kind: 'hair' }, dark: { label: 'Dark hair', color: '#241c18', kind: 'hair' }, base: { label: 'Base', color: '#7a5a3a', kind: 'leather' }, feather: { label: 'Feather', color: '#efe8d8' }, tip: { label: 'Feather tip', color: '#2a211c' }, bone: { label: 'Bone socket', color: '#e2d8bf', kind: 'plastic' } },
  hat: { hair: 'keep', band: [-0.04, 0.0] },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), M = 26, mid = new Vector3(0, c.t.head.sOf(0.45), c.d.headZ), base = overTop(c, 0.83, 0.5, 0, M).map((p) => { const n = p.clone().sub(mid).setX(0).normalize(), th = p.z >= c.d.headZ ? FRONT : BACK, tt = c.t.head.tOf(p.y); return { p: p.clone().addScaledVector(n, hairOffsetAt(c, Math.min(0.995, tt), th) + 0.002), n }; }), run = base.reduce<number[]>((r, b, i) => (r.push(i ? r[i - 1] + b.p.distanceTo(base[i - 1].p) : 0), r), []), at = (u: number) => { const x = u * run[M] * 0.9999; let i = 0; while (run[i + 1] < x) i++; const f = (x - run[i]) / (run[i + 1] - run[i]); return { p: base[i].p.clone().lerp(base[i + 1].p, f), n: base[i].n.clone().lerp(base[i + 1].n, f).normalize() }; };
    sweep(c.m('base'), base.map((b) => b.p), (f): [number, number] => [(0.013 - 0.004 * f) * hs, 0.003 * hs], hd, { cols: 7, caps: true, up: X });
    // two rows of red either side of a taller dark one, every hair by itself at the tip
    const row = (ch: string, x: number, lean: number, h: number, n: number, seed: number) => {
      for (let i = 0; i < n; i++) {
        if (c.ragged && c.rand(i + seed) < (c.torn ? 0.45 : 0.15)) continue;
        const u = (i + 0.5) / n, b = at(u), tall = h * hs * (0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, 0.25 + u * 0.8))) * (0.9 + 0.2 * noise1(i * 2.3 + seed)), dir = b.n.clone().add(new Vector3(lean, 0, 0)).add(new Vector3(0, 0, -0.22)).normalize(), p = b.p.clone().add(new Vector3(x * hs, 0, 0));
        sweep(c.m(ch), [p, p.clone().addScaledVector(dir, tall * 0.55), p.clone().addScaledVector(dir, tall)], (f): [number, number] => [0.0065 * hs * (1 - 0.85 * f * f), 0.0024 * hs * (1 - 0.7 * f)], hd, { cols: 5, caps: true, up: new Vector3(0, 0.4, 1).normalize() });
      }
    };
    for (const s of [1, -1]) { row('main', s * 0.0085, s * 0.42, 0.054, 40, s > 0 ? 10 : 60); row('main', s * 0.004, s * 0.2, 0.064, 40, s > 0 ? 110 : 160); }
    row('dark', 0, 0, 0.076, 40, 210);
    if (c.torn) return;
    const f0 = at(0.36), up = f0.n.clone().add(new Vector3(0.05, 0.25, -0.05)).normalize(), root = f0.p.clone().addScaledVector(f0.n, 0.012 * hs);
    sweep(c.m('bone'), [f0.p, root.clone().addScaledVector(up, 0.018 * hs)], 0.0046 * hs, hd, { cols: 7, caps: true });
    feather(c, { blade: 'feather', tip: 'tip', quill: 'bone' }, root, up, X, 0.17 * hs, 0.0155 * hs, new Vector3(0, 0, -0.12), hd);
  },
});

// ---- on the breast, round the shoulders, on the back and at the belt ------------------------------------------

registerPart({
  id: 'bonebreastplate',
  slot: 'harness',
  ...filed('medieval-steam americas'),
  label: 'Breastplate of bone',
  about: 'Long polished tubes of bone strung crosswise in two columns between straps of hide from the collar bone to the belt, brass beads down the middle, thongs with a bead on each hanging from the last row: it turns a blow a little and looks very well.',
  walks: ['guard', 'gentry', 'performer', 'rogue'],
  channels: { main: { label: 'Bone', color: '#ece3cd', kind: 'plastic' }, strap: { label: 'Straps & thongs', color: '#6a4630', kind: 'leather' }, bead: { label: 'Brass beads', color: '#c79a3e', kind: 'metal' }, glass: { label: 'Glass beads', color: '#2f6f96', kind: 'plastic' } },
  build(c) {
    const t = c.t.torso, L = t.length, g = topLayer(c) + 0.003, ease = topEase(c), fit: Fit = (th, tt) => g + ease(th, tt), hi = t.m('chest', 0.075), lo = t.m('waist', 0.0), R = 15, W = 0.6, r = 0.0058, w = (i: number) => W * (1 - 0.16 * (i / R));
    for (let i = 0; i < R; i++) {
      const tt = lerp(hi, lo, i / (R - 1)), gone = (k: number) => c.ragged && c.rand(i * 3 + k) < (c.torn ? 0.42 : 0.14);
      for (const [k, s] of [1, -1].entries()) if (!gone(k)) piping(c, 'main', t, (f) => [tt - (gone(5) ? 0.006 * f : 0) / L, FRONT + s * lerp(0.075, w(i), f)], (th, a) => fit(th, a) + r + 0.001, (f) => r * (0.72 + 0.28 * Math.pow(Math.sin(Math.PI * lerp(0.06, 0.94, f)), 0.4)), 8, 6);
      for (const [k, x] of [-0.03, 0.03].entries()) if (!gone(k + 2)) rivets(c, 'bead', t, tt, [FRONT + x], (th, a) => fit(th, a) + r + 0.001, 0.0056);
    }
    for (const x of [0, W * 0.52, -W * 0.52]) ridge(c, 'strap', t, lo - 0.008 / L, hi + 0.008 / L, FRONT + x, x ? 0.026 : 0.014, (_k, th, tt) => fit(th, tt) + (x ? r * 1.85 : r * 1.2), 0.0018, 14);
    for (const s of [1, -1]) piping(c, 'strap', t, (f) => { const i = f * (R - 1); return [lerp(hi + 0.006 / L, lo - 0.006 / L, f), FRONT + s * (w(i) + 0.012)]; }, (th, tt) => fit(th, tt) + 0.004, 0.0046, 16, 5);
    // hung round the neck, tied behind the back
    const nb = t.m('neckBase', -0.004);
    for (const s of [1, -1]) piping(c, 'strap', t, (f) => [lerp(hi + 0.004 / L, nb, Math.pow(f, 0.8)), FRONT + s * lerp(W * 0.52, 1.25, Math.pow(f, 1.6))], (th, tt) => fit(th, tt) + 0.0036, 0.0036, 12, 5);
    piping(c, 'strap', t, (f) => [nb, FRONT + 1.25 + (TAU - 2.5) * f], (th, tt) => fit(th, tt) + 0.0036, 0.0036, 20, 5);
    if (!c.torn) piping(c, 'strap', t, (f) => [lo + 0.03 / L, FRONT + W * 0.9 + (TAU - W * 1.8) * f], (th, tt) => fit(th, tt) + 0.003, 0.0032, 30, 5);
    for (let i = 0; i < 7; i++) {
      if (c.ragged && i % 2) continue;
      const x = lerp(-w(R) * 0.85, w(R) * 0.85, i / 6), drop = 0.075 + 0.02 * (1 - Math.abs(i - 3) / 3), off: Fit = (th, tt) => fit(th, Math.max(tt, lo)) + 0.01 + 0.006 * smoothstep(lo, lo - drop / L, tt);
      piping(c, 'strap', t, (f) => [lo - (0.004 + drop * f) / L, FRONT + x], off, 0.0023, 6, 4);
      for (const f of [0.35, 0.92]) { const tt = lo - (0.004 + drop * f) / L; rivets(c, f > 0.5 ? 'bead' : 'glass', t, tt, [FRONT + x], off, f > 0.5 ? 0.0062 : 0.0052); }
    }
  },
});

registerPart({
  id: 'wovenblanket',
  slot: 'cape',
  ...filed('medieval-machine americas'),
  label: 'Woven blanket',
  about: 'A thick blanket off an upright loom worn round the shoulders, broad bands of colour across it and a row of stepped diamonds down the middle of the back, pinned over the breast with a skewer of bone: against the cold, against the sun, and to say who has come.',
  walks: ['traveller', 'gentry', 'townsfolk', 'learned', 'labourer', 'guard'],
  channels: { main: { label: 'Wool', color: '#e6dcc4', kind: 'felt' }, band: { label: 'Bands', color: '#a5322a', kind: 'felt' }, dark: { label: 'Dark bands', color: '#2a2a33', kind: 'felt' }, figure: { label: 'Diamonds', color: '#d99a35', kind: 'felt' }, lining: { label: 'Inside', color: '#b9ac90', kind: 'felt' }, pin: { label: 'Pin', color: '#e8dfc8', kind: 'plastic' } },
  build(c) {
    const d = c.d, k = cloak(c, 'main', 'lining', { hemY: d.ankleY + d.legL * (c.torn ? 0.56 : 0.42), hemW: 0.27, folds: 2, foldDepth: 0.02, lean: 0.03, cols: 30, hemFn: c.ragged ? (a) => 1 - 0.04 * noise1(a * 9 + 1) : undefined }), skinOf = capeSkin(c), by = (p: Vector3) => skinOf(p.y), away = new Vector3(0, 0, -1), t = c.t.torso;
    const across = (ch: string, a: number, b: number, v0: number, v1: number, lift: number, cols = 30) => sheet(c.m(ch), 3, c.n(cols), (u, v, out) => k.point(lerp(a, b, u), lerp(v0, v1, v), -lift, out), by, away);
    for (const [v0, v1, ch] of [[0.05, 0.11, 'dark'], [0.14, 0.24, 'band'], [0.27, 0.29, 'dark'], [0.67, 0.69, 'dark'], [0.72, 0.82, 'band'], [0.86, 0.92, 'dark'], [0.96, 0.985, 'band']] as const) across(ch, -0.985, 0.985, v0, v1, 0.0016);
    // the diamonds, in steps: a whole one in the middle, a half at either edge
    const bar = (mid: number, half: number, y: number, h: number, ch: string, lift: number) => { const a = Math.max(-0.985, mid - half), b = Math.min(0.985, mid + half); if (b > a) across(ch, a, b, y, y + h, lift, Math.max(2, Math.round((b - a) * 14))); };
    for (const mid of [-0.98, 0, 0.98]) for (const [ch, S, lift] of [['band', 5, 0.0018], ['figure', 3, 0.0026], ['dark', 1, 0.0034]] as const) for (let i = -S + 1; i < S; i++) bar(mid, (S - Math.abs(i)) * 0.105, 0.48 + (i - 0.5) * 0.034, 0.0342, ch, lift);
    // its upper edge folded over round the neck
    c.loft('band', t, { from: t.m('neckBase', -0.03), to: t.m('neckBase', 0.012), steps: 5, cols: 36, tear: false, warp: (p, f, th, tt) => { k.yoke(tt, th, 0.003 + 0.006 * Math.sin(Math.PI * f), p); } });
    for (const s of [1, -1]) c.loft('dark', t, { from: (x) => k.edge(x), to: (x) => k.edge(x) + 0.022 / t.length, theta: s > 0 ? [FRONT + 0.05, FRONT + 1.35] : [FRONT - 1.35, FRONT - 0.05], steps: 2, cols: 14, tear: false, warp: (p, _f, th, tt) => { k.yoke(tt, th, 0.0018, p); } });
    const at = k.yoke(k.edge(FRONT) + 0.03 / t.length, FRONT, 0.006, new Vector3()), chest = c.rigid('Chest');
    if (!c.torn) { sweep(c.m('pin'), [at.clone().add(new Vector3(-0.05, 0.014, -0.004)), at, at.clone().add(new Vector3(0.05, -0.012, -0.004))], (f) => 0.0036 * (1 - 0.6 * f), chest, { cols: 6, caps: true }); ball(c.m('pin'), facing(at.clone().add(new Vector3(-0.052, 0.0146, -0.004)), X, [0.0062, 0.0062, 0.0062]), chest, { rows: 4, cols: 7 }); }
  },
});

registerPart({
  id: 'packbasket',
  slot: 'back',
  ...filed('medieval-machine americas'),
  label: 'Pack basket',
  about: 'A tall basket of split ash woven square at the foot and round at the mouth, carried on the back by two straps of hide crossed on the breast, with what is being carried showing over the rim: cobs of maize, a gourd, a rolled blanket. To the field, from the field, to the market.',
  walks: ['labourer', 'traveller', 'townsfolk'],
  channels: { main: { label: 'Basket', color: '#c49a5e', kind: 'straw' }, weave: { label: 'Coloured splints', color: '#8a3b2a', kind: 'straw' }, strap: { label: 'Straps', color: '#6a4630', kind: 'leather' }, load: { label: 'Maize', color: '#e0ae3a', kind: 'plastic' }, husk: { label: 'Husks', color: '#cfc48c' }, blanket: { label: 'Blanket', color: '#2f5f80', kind: 'felt' }, gourd: { label: 'Gourd', color: '#b9773a', kind: 'plastic' } },
  build(c) {
    const chest = c.rigid('Chest'), s = Math.min(1.08, backScale(c)), R = 0.122 * s, H = 0.32 * s, z = -(backStand(c) + R * 0.94), M = xf([0, c.d.chestY - 0.2 * s, z], [4 * DEG, 0, 0]);
    // square below, round above, flat towards the back it lies on
    const form = (p: Vector3) => { const k = 1 - smoothstep(0, H * 0.75, p.y), a = Math.atan2(p.z, p.x), sq = 1 / Math.pow(Math.pow(Math.abs(Math.cos(a)), 6) + Math.pow(Math.abs(Math.sin(a)), 6), 1 / 6), f = lerp(1, sq, k * 0.85); p.x *= f; p.z *= f * (p.z > 0 ? 0.86 : 0.94); };
    const wall: [number, number][] = [[R * 0.3, 0], [R * 0.84, 0.002], [R * 0.9, 0.02 * s], [R * 0.95, H * 0.35], [R * 0.98, H * 0.7], [R, H], [R * 0.93, H], [R * 0.86, H * 0.86], [R * 0.4, H * 0.84], [0, H * 0.84]];
    lathe(c.m('main'), wall, M, chest, { cols: 32, warp: form });
    for (const [y, h, ch] of [[0.3, 0.05, 'weave'], [0.52, 0.03, 'weave'], [0.74, 0.05, 'weave']] as const) lathe(c.m(ch), [[R * (0.945 + 0.045 * y), H * y - 0.001], [R * (0.965 + 0.045 * y), H * y + 0.002], [R * (0.965 + 0.045 * (y + h)), H * (y + h) - 0.002], [R * (0.945 + 0.045 * (y + h)), H * (y + h) + 0.001]], M, chest, { cols: 32, warp: form });
    const P = (a: number, y: number, k: number) => { const p = new Vector3(Math.cos(a) * R * k, y, Math.sin(a) * R * k); form(p); return p.applyMatrix4(M); };
    // uprights, and the rim lashed on
    for (let i = 0; i < 16; i++) { if (c.torn && i % 5 === 2) continue; const a = (i / 16) * TAU; sweep(c.m('main'), spread(0.02 * s, H, 6).map((y) => P(a, y, 0.93 + 0.085 * (y / H))), (): [number, number] => [0.0062 * s, 0.0018 * s], chest, { cols: 4, up: new Vector3(-Math.sin(a), 0, Math.cos(a)) }); }
    sweep(c.m('main'), spread(0, TAU * (27 / 28), 28).map((a) => P(a, H - 0.004, 1.02)), 0.0072 * s, chest, { closed: true, cols: 6 });
    for (let i = 0; i < 14; i++) { const a = ((i + 0.5) / 14) * TAU; sweep(c.m('strap'), [P(a, H - 0.02, 1.02), P(a + 0.03, H - 0.002, 1.09), P(a + 0.06, H + 0.006, 1.0)], 0.0026 * s, chest, { cols: 4 }); }
    // what is in it
    const cob = (x: number, zz: number, y: number, lean: number, turn: number) => { const B = M.clone().multiply(xf([x * R, H * 0.86 + y * s, zz * R], [lean, turn, 0.2 * x], s)), at = (d: number) => new Vector3(0, d, 0).applyMatrix4(B); ball(c.m('load'), B.clone().multiply(xf([0, 0.05, 0], [0, 0, 0], [0.019, 0.062, 0.019])), chest, { rows: 9, cols: 9, warp: (p) => void p.multiplyScalar(1 + 0.05 * Math.sin(p.y * 40)) }); for (const q of [0, 1, 2]) { const a = (q / 3) * TAU + turn, e = new Vector3(Math.cos(a) * 0.03, 0.06, Math.sin(a) * 0.03).applyMatrix4(B); sweep(c.m('husk'), [at(-0.02), new Vector3(Math.cos(a) * 0.022, 0.02, Math.sin(a) * 0.022).applyMatrix4(B), e], (f): [number, number] => [0.013 * s * (1 - 0.8 * f), 0.0018 * s], chest, { cols: 5, caps: true, up: new Vector3(-Math.sin(a), 0, Math.cos(a)) }); } };
    cob(-0.42, 0.18, 0, -0.1, 0.4); cob(-0.1, -0.36, -0.006, -0.25, 1.6); if (!c.ragged) cob(-0.62, -0.26, -0.012, -0.2, 2.6);
    ball(c.m('gourd'), M.clone().multiply(xf([0.42 * R, H * 0.94, -0.2 * R], [0, 0, -0.3], [0.045 * s, 0.05 * s, 0.045 * s])), chest, { rows: 8, cols: 12, warp: (p) => { if (p.y > 0.3) { const k = 1 - 0.62 * smoothstep(0.3, 0.95, p.y); p.x *= k, p.z *= k, (p.y *= 1.25); } } });
    if (!c.torn) { const a = P(2.4, H + 0.018 * s, 0.62), b = P(0.7, H + 0.018 * s, 0.62); sweep(c.m('blanket'), [a, a.clone().lerp(b, 0.5), b], 0.026 * s, chest, { cols: 10, caps: true }); for (const f of [0.22, 0.5, 0.78]) { const q = a.clone().lerp(b, f), d2 = b.clone().sub(a).normalize(); sweep(c.m('husk'), [q.clone().addScaledVector(d2, -0.005), q.clone().addScaledVector(d2, 0.005)], 0.0272 * s, chest, { cols: 10 }); } }
    for (const side of [1, -1]) { if (c.torn && side > 0) continue; const at = sling(c, { hi: c.d.shoulderY + 0.045, lo: c.d.chestY - 0.16, top: side > 0 ? 28 * DEG : 152 * DEG }); slingStrap(c, 'strap', at, 0.015); }
  },
});

registerPart({
  id: 'beadbag',
  slot: 'hip',
  ...filed('medieval-steam americas'),
  label: 'Beaded bag',
  about: 'A flat bag of soft hide at the belt, a flower in glass beads on its flap, a fringe under it and a little rattle of tin cones on the fringe: tobacco, flint and tinder, herbs, whatever has to be kept dry.',
  walks: ['learned', 'traveller', 'gentry', 'townsfolk', 'labourer', 'rogue', 'performer'],
  channels: { strap: { label: 'Belt', color: '#5a3826', kind: 'leather' }, main: { ...HIDE, label: 'Bag', color: '#d2b283' }, fringe: FRINGE, trim: { ...BEADWORK, label: 'Beaded edge' }, petal: { label: 'Petals', color: '#c8402f', kind: 'plastic' }, leaf: { label: 'Leaves', color: '#3f7a4a', kind: 'plastic' }, cone: { label: 'Tin cones', color: SILVER, kind: 'metal' } },
  build(c) {
    const at = hipHang(c, 'strap', 0, 0.014), th = 40 * DEG, hips = c.rigid('LeftHipGear'), W = 0.058, H = 0.105, a = hung(c, at, th, -0.018, 0.012), out = a.n.clone(), side = new Vector3().crossVectors(Y, out).normalize(), dy = (d: number) => overSkirts(c, a.p.clone().addScaledVector(Y, -d), 0.013);
    hanger(c, 'strap', at, th, 0.012);
    const P = (x: number, y: number, o = 0) => dy(y).addScaledVector(side, x).addScaledVector(out, o), fat = (u: number, v: number) => 0.0125 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u * 2 - 1), 3)) * Math.max(0, 1 - Math.pow(Math.abs(v * 2 - 1), 4)), 0.6);
    // the bag: two sides of a cushion, narrower at the mouth, round below
    const edge = (v: number) => W * (0.86 + 0.14 * smoothstep(0, 0.5, v)) * Math.sqrt(Math.max(0.02, 1 - Math.pow(Math.max(0, v - 0.72) / 0.3, 2)));
    for (const o of [1, -1]) sheet(c.m('main'), 9, 12, (u, v, q) => q.copy(P((u * 2 - 1) * edge(v), v * H, 0.006 + o * fat(u, v) * (o > 0 ? 1 : 0.5))), () => hips, out.clone().multiplyScalar(o));
    const flap = (v: number) => W * 0.93 * Math.sqrt(Math.max(0.01, 1 - Math.pow(v, 2.6)));
    if (!c.torn) {
      sheet(c.m('main'), 6, 12, (u, v, q) => q.copy(P((u * 2 - 1) * flap(v), -0.006 + v * H * 0.6, 0.0092 + fat(u, 0.1 + v * 0.5) + 0.001)), () => hips, out);
      sweep(c.m('trim'), spread(0, 1, 17).map((f) => { const g = f * 2 - 1, v = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(g), 2.2)), 1 / 2.2); return P(Math.sign(g) * flap(v) * (Math.abs(g) < 0.02 ? 0 : 1), -0.006 + v * H * 0.6, 0.0104 + fat(Math.min(1, Math.max(0, 0.5 + g * 0.5)), 0.1 + v * 0.5)); }), 0.0027, hips, { cols: 5 });
      // the flower: five petals round a heart, a leaf on either side
      const o0 = 0.0245, fy = H * 0.24;
      for (let i = 0; i < 5; i++) { const q = (i / 5) * TAU + 0.3; ball(c.m('petal'), facing(P(Math.cos(q) * 0.0105, fy + Math.sin(q) * 0.0105, o0), out, [0.0066, 0.0066, 0.0022]), hips, { rows: 3, cols: 7 }); }
      ball(c.m('cone'), facing(P(0, fy, o0 + 0.0012), out, [0.0048, 0.0048, 0.0026]), hips, { rows: 3, cols: 7 });
      for (const s of [1, -1]) sweep(c.m('leaf'), [P(s * 0.017, fy + 0.006, o0 - 0.0006), P(s * 0.026, fy - 0.001, o0 - 0.002), P(s * 0.036, fy - 0.004, o0 - 0.006)], (f): [number, number] => [0.0052 * Math.sin(Math.PI * lerp(0.15, 0.95, f)), 0.0017], hips, { cols: 5, caps: true, up: Y });
    }
    for (let i = 0; i < 9; i++) {
      if (c.ragged && i % 3 === 1) continue;
      const x = lerp(-W * 0.8, W * 0.8, i / 8), y0 = H * (1 - 0.18 * Math.pow(Math.abs(x) / W, 2.4)) - 0.004, len = 0.055 + 0.012 * (i % 2);
      sweep(c.m('fringe'), [P(x, y0, 0.006), P(x * 1.04, y0 + len * 0.5, 0.0065), P(x * 1.08, y0 + len, 0.0065)], 0.0024, hips, { cols: 4, caps: true });
      if (i % 2 === 0) sweep(c.m('cone'), [P(x * 1.06, y0 + len * 0.72, 0.0065), P(x * 1.08, y0 + len + 0.004, 0.0065)], (f) => 0.003 + 0.0026 * f, hips, { cols: 7, caps: true });
    }
    for (const s of [1, -1]) sweep(c.m('strap'), [P(s * W * 0.6, 0.004, 0.006), P(s * W * 0.4, -0.012, 0.006), P(s * 0.006, -0.02, 0.003)], 0.0028, hips, { cols: 5 });
  },
});

/** People of the old Americas. */
export const AMERICAS_PRESETS: Record<string, FlexoidConfig> = {
  // is asked last, says least, and is the one they remember afterwards
  Councillor: {
    features: 'hawk',
    age: 'elder',
    build: 'average',
    body: { height: 1.78 },
    colors: { skin: '#a5683f', hair: '#c9c5bd', eyes: '#2e2018' },
    face: { brows: 'thin', eyes: 'narrow', mouth: 'neutral', lines: 'heavy' },
    parts: { hair: 'plaits', hat: 'featherbonnet', top: 'warshirt', bottom: 'flapleggings', boots: 'moccasins', harness: 'bonebreastplate', hip: 'beadbag' },
  },
  // sleeps in his moccasins, one hour in three
  Lookout: {
    features: 'lean',
    build: 'athletic',
    body: { height: 1.81, shoulders: 1.05 },
    colors: { skin: '#9c5f3a', hair: '#15100d', eyes: '#2a1c14' },
    face: { brows: 'thin', eyes: 'narrow', mouth: 'neutral' },
    condition: 'worn',
    parts: { hair: 'mohawk', hat: 'roachcrest', top: { id: 'warshirt', colors: { main: '#c9a878', trim: '#b8432f', bib: '#26344f' } }, bottom: { id: 'flapleggings', colors: { main: '#6a4a34', flap: '#26344f' } }, boots: 'highmoccasins', back: 'bow', marks: { id: 'warpaint', colors: { main: '#a83428' } } },
  },
  // learned the steps from her grandmother, who says she is getting there
  Rounddancer: {
    features: 'round',
    build: 'average',
    frame: 'feminine',
    body: { height: 1.65 },
    colors: { skin: '#ab6e46', hair: '#15100d', eyes: '#2e2018', mouth: '#8f4238' },
    face: { brows: 'thin', mouth: 'smile', lashes: 'full' },
    parts: { hair: 'plaits', top: { id: 'hidedress', colors: { yoke: '#efe2c4', main: '#dcc197' } }, bottom: 'briefs', boots: 'highmoccasins', neck: { id: 'toothnecklace', colors: { bead: '#2f7a96' } }, ears: 'drop', hip: 'beadbag' },
  },
  // ten bends of the road and two bridges, then the knotted cords go into the next pair of hands
  Relayrunner: {
    features: 'fine',
    build: 'slight',
    body: { height: 1.7, legs: 1.04 },
    colors: { skin: '#a3663f', hair: '#15100d', eyes: '#2a1c14' },
    face: { brows: 'soft', mouth: 'smile' },
    parts: { hair: 'short', hat: { id: 'flapcap', colors: { main: '#2f6a5a', band: '#a5322a' } }, top: 'steptunic', bottom: 'briefs', boots: 'sandals', hip: 'horn', legs: { id: 'wraps', colors: { main: '#e6dcc4' } } },
  },
};
