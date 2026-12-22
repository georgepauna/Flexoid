import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import type { Skin } from '../core/bones';
import { DEG, lerp, noise1, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { Cover, Ctx, registerPart } from './types';
import { BACK, band, FRONT, HIP_LENGTH, INK, LAYER, near, OWN_THIGH, piping, ridge, seat, seatCover, skinAt, skirt, skirtLines, SkirtOpts, spread, strokes, torsoEase, torsoStrokes, trouserLegs, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bustLines, Fit, fitted, fittedSleeves, Line, neckline, torsoCover, vneck } from './tops';
import { bootCovers, BootSpec, collar as bootCollar, footEdge, seam, SHAFT, shaft, shaftBand, shaftSeam, shoe, sole as bootSole, strap, upper, welt } from './boots';
import { bandFrame, gapOf, lineOf } from './hats';
import { curtain, onHead } from './hair';
import { on, slab } from './gear';
import { hanger, hipHang, hung, onSkirt, overSkirts } from './historic';
import { backScale, baldric, slung, stand } from './back';
import { shoulderClear, topGap } from './capes';
import { hangs } from './lie';
import { filed } from './worlds';

/**
 * South of the great desert, from the river towns of the grassland to the forest kingdoms and the coast: cotton woven in
 * strips a hand wide and sewn edge to edge, indigo, mud-dyed cloth, brass, glass beads from three continents, leather
 * worked in patches. Horsemen in quilted armour ride for the emperors, hunters go about in shirts nobody dares to count
 * the charms on. (The great gown, the printed wrapper, the head wrap and the veiled turban are in `nations.ts`.)
 */

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
const BRASS = '#c99a3f', SHELL = '#efe6d2';
const _p = new Vector3(), _n = new Vector3();

/** A cowrie: a small pale shell with a dark slit down it. */
export function cowrie(c: Ctx, p: Vector3, n: Vector3, up: Vector3, s: Skin, k = 1): void {
  const side = new Vector3().crossVectors(up, n).normalize(), v = new Vector3().crossVectors(n, side).normalize();
  sweep(c.m('shell'), [-1, -0.5, 0, 0.5, 1].map((f) => p.clone().addScaledVector(v, f * 0.0078 * k).addScaledVector(n, 0.0012 * k)), (f): [number, number] => { const q = Math.sqrt(Math.max(0.04, 1 - Math.pow(2 * f - 1, 2))); return [0.0062 * k * q, 0.0042 * k * q]; }, s, { cols: 7, caps: true, up: side });
  sweep(c.m('ink'), [p.clone().addScaledVector(v, -0.0048 * k).addScaledVector(n, 0.0051 * k), p.clone().addScaledVector(v, 0.0048 * k).addScaledVector(n, 0.0051 * k)], 0.0009 * k, s, { cols: 4 });
}

registerPart({
  id: 'stripsmock',
  slot: 'top',
  ...filed('medieval-modern africa'),
  label: 'Smock of woven strips',
  about: 'A smock sewn from strips of thick cotton a hand wide, each woven in its own stripes, plain and close over the shoulders and gathered from the breast down so that it swings out like a bell at the hip, short wide sleeves, a slit at the neck with a cord: farmers, chiefs\' sons, dancers who spin in it until it stands out flat.',
  walks: ['labourer', 'townsfolk', 'performer', 'traveller', 'rogue', 'gentry', 'guard'],
  tags: ['outer', 'skirted', 'halfsleeves'],
  channels: { main: { label: 'White cotton', color: '#ece4d0' }, stripe: { label: 'Dark strips', color: '#24324f' }, line: { label: 'Coloured threads', color: '#b5502c' }, trim: { label: 'Neck & hem', color: '#24324f' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.003, waist = t.m('waist', 0.03), chest = t.m('chest', -0.02), neck: Line = (th) => t.m('collar', 0.02 - 0.012 * near(th, FRONT, 1.2) - 0.075 * Math.pow(near(th, FRONT, 0.17), 0.8)), fit: Fit = (_th, tt) => O + 0.028 * smoothstep(chest, waist, tt), N = 14;
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt), undefined, 26);
    const at = spread(0, N - 1, N).map((i) => FRONT + ((i + 0.5) / N) * TAU);
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.12 : 0.22), offset: O + 0.028, flare: 0.62, pleats: N, pleatDepth: 0.03, cols: 84, clear: 0.03, seat: 0.05, crease: 0.01, rows: 14, bloom: 0.012, ...OWN_THIGH };
    skirt(c, 'main', shape);
    // the strips: every other one dark, with two coloured threads down each pale one
    for (const [i, a] of at.entries()) {
      const w = TAU / N / 2, top = neck(a) - 0.006 / L;
      if (i % 2) { ridge(c, 'stripe', t, waist, top, a, w * 0.92, (_k, th, tt) => fit(th, tt) + 0.0006, 0.0008, 22); skirt(c, 'stripe', { ...shape, theta: [a - w * 0.92, a + w * 0.92], range: [0, 0.99], extra: 0.0014, lip: 0, cols: 4 }); }
      else for (const s of [0.42, -0.42]) { ridge(c, 'line', t, waist, top, a + s * w, 0.014, (_k, th, tt) => fit(th, tt) + 0.0006, 0.0007, 22); skirt(c, 'line', { ...shape, theta: [a + s * w - 0.014, a + s * w + 0.014], range: [0, 0.985], extra: 0.0014, lip: 0, cols: 2 }); }
    }
    skirtLines(c, 'ink', { ...shape, extra: 0.0016 }, at, [0.02, 0.42], 0.005);
    if (!c.ragged) skirt(c, 'trim', { ...shape, range: [0.955, 0.99], extra: 0.0022, lip: 0 });
    // the neck: bound, with a worked square under the slit
    piping(c, 'trim', t, (f) => [neck(f * TAU + 0.01) - 0.002 / L, f * TAU + 0.01], O + 0.001, 0.0044, 64, 5);
    const low = neck(FRONT) - 0.012 / L;
    if (!c.torn) { c.loft('trim', t, { from: low - 0.05 / L, to: low, theta: [FRONT - 0.17, FRONT + 0.17], steps: 4, cols: 6, tear: false, offset: (_k, th, tt) => fit(th, tt) + 0.0022 }); for (const s of [1, -1]) piping(c, 'line', t, (f) => [low - (0.006 + 0.038 * f) / L, FRONT + s * 0.12 * (2 * f - 1)], (th, tt) => fit(th, tt) + 0.0036, 0.002, 6, 4); }
    const end = arm.m('bicep', -0.05), sl = fitted(c, O - 0.002, { tight: 0.008, slack: 0.02, folds: 0.006 }), wide: Fit = (th, tt) => sl(th, tt) + 0.024 * smoothstep(arm.m('shoulder', 0.05), end, tt);
    fittedSleeves(c, 'main', end, wide, { ink: 'ink', neck, lip: 0.009 });
    c.sides((side) => { const tube = c.tube('arm', side); for (const [i, h] of [0.0, 0.052, 0.104].entries()) c.loft(i % 2 ? 'line' : 'stripe', tube, { from: end - (h + 0.036) / AL, to: end - h / AL, steps: 3, cols: 24, tear: false, lipStart: 0.001, offset: (_k, th, tt) => wide(th, tt) + 0.0012 }); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', 0.03), c.t.torso.m('collar', -0.08)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('bicep', -0.03))],
});

registerPart({
  id: 'charmshirt',
  slot: 'top',
  ...filed('medieval-machine africa'),
  label: 'Hunter\'s shirt with charms',
  about: 'A shirt of coarse cotton dyed in leaves and river mud to the colour of the bush, hung all over with what has kept its owner alive so far: little leather packets with writing sewn up in them, cowries, claws, horn tips, knotted cords, a mirror. It is never washed and nobody has ever asked for it to be.',
  walks: ['rogue', 'guard', 'traveller', 'performer', 'learned', 'labourer'],
  tags: ['outer', 'skirted', 'halfsleeves', 'ease'],
  channels: { main: { label: 'Mud-dyed cotton', color: '#7a5a34' }, packet: { label: 'Leather packets', color: '#4a2f1e', kind: 'leather' }, red: { label: 'Red packets', color: '#9a3426', kind: 'leather' }, shell: { label: 'Cowries', color: SHELL, kind: 'plastic' }, horn: { label: 'Claws & horn', color: '#d8c79a', kind: 'plastic' }, cord: { label: 'Cords', color: '#d9c08a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.004, waist = t.m('waist', -0.02), ease = torsoEase(c), fit: Fit = (th, tt) => O + ease(th, tt) + 0.004, neck = vneck(c, 0.06, 0.45);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt));
    piping(c, 'cord', t, (f) => [neck(f * TAU) - 0.002 / L, f * TAU], O + 0.005, 0.0034, 48, 5);
    const end = arm.m('elbow', 0.05), sl = fitted(c, O - 0.003, { tight: 0.007, slack: 0.012, folds: 0.005 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    const lose = (i: number) => c.ragged && c.rand(i) < (c.torn ? 0.5 : 0.22);
    const packet = (p: Vector3, n: Vector3, s: Skin, i: number, k = 1) => {
      const ch = i % 3 === 1 ? 'red' : 'packet', w = (0.032 + 0.006 * (i % 2)) * k, h = (0.036 + 0.007 * ((i * 7) % 3)) * k;
      slab(c.m(ch), { p, n }, Y, w, h, 0.012 * k, s, { square: 0.75, rows: 5, cols: 10 });
      const u = new Vector3().crossVectors(Y, n).normalize();
      sweep(c.m('cord'), [p.clone().addScaledVector(u, -w * 0.36).addScaledVector(n, 0.0092 * k), p.clone().addScaledVector(u, w * 0.36).addScaledVector(n, 0.0092 * k)], 0.0022 * k, s, { cols: 4 });
    };
    const claw = (p: Vector3, n: Vector3, s: Skin, k = 1) => { const u = new Vector3().crossVectors(Y, n).normalize(); sweep(c.m('horn'), [p.clone().addScaledVector(Y, 0.004 * k), p.clone().addScaledVector(Y, -0.012 * k).addScaledVector(n, 0.003 * k), p.clone().addScaledVector(Y, -0.028 * k).addScaledVector(u, 0.005 * k), p.clone().addScaledVector(Y, -0.038 * k).addScaledVector(u, 0.013 * k)], (f) => 0.0056 * k * (1 - 0.82 * f), s, { cols: 7, caps: true }); };
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.1 : 0.2), offset: O + 0.004, flare: 0.14, pleats: 5, pleatDepth: 0.008, cols: 56, ...HIP_LENGTH, bloom: 0.006, sewn: (at) => {
      for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) { const id = 60 + r * 9 + i; if (lose(id)) continue; const q = at(FRONT + ((i + (r ? 0.5 : 0)) / 9) * TAU, r ? 0.76 : 0.38, 0.004); if ((i + r) % 3 === 0) cowrie(c, q.p, q.n, Y, q.s, 2.5); else if ((i + r) % 3 === 1) packet(q.p, q.n, q.s, i, 1.05); else claw(q.p, q.n, q.s, 1.5); }
      // a fringe of cords at the hem
      for (let i = 0; i < 30; i++) { if (lose(100 + i)) continue; const q = at(FRONT + (i / 30) * TAU, 0.985, 0.002), l = 0.034 + 0.02 * c.rand(300 + i); sweep(c.m('cord'), [q.p, q.p.clone().addScaledVector(Y, -l * 0.5).addScaledVector(q.n, 0.002), q.p.clone().addScaledVector(Y, -l)], 0.0024, q.s, { cols: 4, caps: true }); }
    } };
    skirt(c, 'main', shape);
    // on the breast and the back: strings of them, each hanging from a stitched cord
    for (const [mid, rows] of [[FRONT, 3], [BACK, 3]] as const) for (let r = 0; r < rows; r++) {
      const tt = lerp(t.m('chest', 0.028), t.m('waist', 0.03), r / (rows - 1)), W = 0.92 - 0.06 * r;
      piping(c, 'cord', t, (f) => [tt - (0.012 * Math.sin(Math.PI * f)) / L, mid - W + 2 * W * f], (th, y) => fit(th, y) + 0.0014, 0.0036, 16, 5);
      for (let i = 0; i < 5; i++) { const id = (mid > 3 ? 30 : 0) + r * 5 + i, f = (i + 0.5) / 5, a = mid - W + 2 * W * f, y = tt - (0.012 * Math.sin(Math.PI * f) + 0.02) / L; if (lose(id) || (mid === FRONT && y > neck(a) - 0.03 / L)) continue; const q = on(t, y, a, fit(a, y) + 0.0045), s = skinAt(t, y); if ((i + r) % 3 === 0) packet(q.p, q.n, s, id); else if ((i + r) % 3 === 1) cowrie(c, q.p, q.n, Y, s, 2.4); else claw(q.p, q.n, s, 1.45); }
    }
    c.sides((side) => { const tube = c.tube('arm', side), y = end - 0.05 / AL; for (const a of [40, 90, 140]) { if (lose(200 + a + (side === 'L' ? 1 : 0))) continue; const q = on(tube, y, a * DEG, sl(a * DEG, y) + 0.0045); packet(q.p, q.n, skinAt(tube, y), a / 10, 0.9); } });
    bustLines(c, 'ink', fit, { under: false });
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('waist', 0.05), t.m('waist', 0.0), -1.4, -1.0], [t.m('waist', 0.05), t.m('waist', 0.0), 1.4, 1.0]]);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.02), c.t.torso.m('collar', -0.09)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('elbow', 0.05))],
});

registerPart({
  id: 'quiltarmour',
  slot: 'top',
  ...filed('medieval-steam africa'),
  label: 'Quilted horseman\'s armour',
  about: 'A coat to the shin stuffed with wild cotton as thick as a thumb and covered in patches of every colour the market had, triangles in rows, squares at the shoulder, a stiff collar up to the ears: it turns an arrow, makes its rider twice as wide, and cannot be put on without two friends and a wall.',
  walks: ['guard'],
  tags: ['outer', 'skirted', 'longsleeve', 'thicksleeves'],
  channels: { main: { label: 'Ground', color: '#c9a24a' }, red: { label: 'Red patches', color: '#a5342a' }, dark: { label: 'Indigo patches', color: '#27375c' }, pale: { label: 'White patches', color: '#ece2c8' }, trim: { label: 'Binding', color: '#4a2f1e', kind: 'leather' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer + 0.006, waist = t.m('waist', -0.02), fit: Fit = (_th, tt) => O + 0.012 * smoothstep(t.m('chest', 0.02), t.m('waist', 0.06), tt), neck = neckline(c, 0.004), N = 14;
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt), undefined, 26);
    // the collar
    c.loft('dark', t, { from: (th) => neck(th) - 0.014 / L, to: (th) => t.m('neckBase', c.torn ? 0.03 : 0.062 - 0.016 * near(th, FRONT, 0.6)), theta: [FRONT + 0.2, FRONT + TAU - 0.2], steps: 6, lipEnd: 0.009, offset: (k) => lerp(O, 0.021, k) + 0.005 * Math.sin(Math.PI * k) });
    // rows of triangles: the ground's own colour and three others by turns
    const COL = ['red', 'pale', 'dark'], lose = (i: number) => c.ragged && c.rand(i) < (c.torn ? 0.3 : 0.12), rows = [[t.m('waist', 0.045), 0.062], [t.m('chest', -0.06), 0.062], [t.m('chest', 0.012), 0.062]];
    for (const [r, [y0, h]] of rows.entries()) for (let i = 0; i < N; i++) {
      const a = FRONT + ((i + (r % 2) / 2) / N) * TAU, w = TAU / N / 2;
      if (lose(r * N + i) || (r === 2 && Math.abs(Math.cos(a)) > 0.82)) continue;
      c.loft(COL[(i + r) % 3], t, { from: y0, to: y0 + h / L, steps: 5, cols: 6, tear: false, theta: [-1, 1], offset: 0, warp: (p, k, x, tt) => { const th = a + x * w * 0.94 * (1 - k); t.surf(tt, th, p, _n); p.addScaledVector(_n, fit(th, tt) + 0.0012 + 0.0024 * Math.sqrt(Math.max(0, (1 - x * x) * Math.min(1, 4 * k * (1 - k) + 0.2)))); } });
    }
    for (const [y0, h] of rows) for (const y of [y0 - 0.005 / L, y0 + (h + 0.004) / L]) if (y < t.m('chest', 0.075)) piping(c, 'trim', t, (f) => [y, f * TAU], (th, tt) => fit(th, tt) + 0.0008, 0.0027, 44, 4);
    const end = arm.m('wrist', -0.02), sl = fitted(c, O - 0.004, { tight: 0.008, slack: 0.006 });
    fittedSleeves(c, 'main', end, sl, { neck, lip: 0.01 });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      for (const [i, h] of [0.02, 0.085, 0.15, 0.215, 0.28].entries()) {
        const y = end - h / AL;
        piping(c, 'trim', tube, (f) => [y, f * TAU], (th, tt) => sl(th, tt) + 0.0008, 0.0026, 24, 4);
        if (i < 4) for (let j = 0; j < 6; j++) { if (lose(80 + i * 6 + j)) continue; const a = ((j + (i % 2) / 2) / 6) * TAU, w = TAU / 12; c.loft(COL[(i + j) % 3], tube, { from: y - 0.058 / AL, to: y - 0.007 / AL, steps: 4, cols: 5, tear: false, theta: [-1, 1], offset: 0, warp: (p, k, x, tt) => { const th = a + x * w * 0.92 * k; tube.surf(tt, th, p, _n); p.addScaledVector(_n, sl(th, tt) + 0.0012 + 0.0018 * Math.sqrt(Math.max(0, 1 - x * x))); } }); }
      }
      band(c, 'trim', tube, end - 0.012 / AL, end + 0.003 / AL, sl(0, end), 0.003);
    });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.44 : 0.58), offset: O + 0.012, flare: 0.26, pleats: 7, pleatDepth: 0.01, cols: 84, clear: 0.034, crease: 0.01, seat: 0.08, rows: 20, bloom: 0.01, ...OWN_THIGH, theta: [FRONT + 0.04, FRONT + TAU - 0.04] };
    skirt(c, 'main', shape);
    // triangles down the skirt, wider as it widens: strips cut narrower towards their points
    for (let r = 0; r < 4; r++) {
      const v0 = 0.06 + 0.228 * r, v1 = v0 + 0.2, M = 14;
      skirt(c, 'trim', { ...shape, range: [v0 - 0.022, v0 - 0.008], extra: 0.0022, lip: 0 });
      for (let i = 0; i < M; i++) { const a = FRONT + ((i + 0.5) / M) * TAU, w = TAU / M / 2, up = (i + r) % 2 === 0; if (lose(120 + r * M + i)) continue; const S = 7; for (let k = 0; k < S; k++) { const f = up ? 1 - (k + 0.5) / S : (k + 0.5) / S; skirt(c, COL[(i + r * 2) % 3], { ...shape, theta: [a - w * 0.94 * f, a + w * 0.94 * f], range: [lerp(v0, v1, k / S), lerp(v0, v1, (k + 1) / S)], extra: 0.0018, lip: 0, cols: 2 }); } }
    }
    if (!c.ragged) skirt(c, 'trim', { ...shape, range: [0.97, 1], extra: 0.0026, lip: 0.006 });
    for (const s of [0, 1]) skirt(c, 'trim', { ...shape, theta: s ? [FRONT + TAU - 0.1, FRONT + TAU - 0.04] : [FRONT + 0.04, FRONT + 0.1], range: [0, 0.99], extra: 0.003, lip: 0, cols: 2 });
    // a broad sash of leather, and ties down the breast
    c.loft('trim', t, { from: waist - 0.028 / L, to: waist + 0.028 / L, steps: 5, cols: 48, offset: (k) => O + 0.0125 + 0.006 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    for (let i = 0; i < 9; i++) { const q = on(t, waist, FRONT + ((i + 0.5) / 9) * TAU, O + 0.0185); ball(c.m('pale'), facing(q.p, q.n, [0.0085, 0.0085, 0.003]), skinAt(t, waist), { rows: 3, cols: 9 }); }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.02), c.t.torso.m('collar', -0.03)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.02))],
});

registerPart({
  id: 'tiedcloth',
  slot: 'top',
  ...filed('medieval-modern africa'),
  label: 'Two cloths, wrapped and tied',
  about: 'One printed cloth wound round under the arms and tucked in at the side, falling to the calf, and a second, of another pattern, folded and tied over it at the hips with a knot in front: the market, the river, the fields, and with better cloth a wedding. A child can be tied on behind with a third.',
  walks: ['townsfolk', 'labourer', 'performer', 'gentry', 'traveller', 'learned'],
  frame: 'feminine',
  tags: ['skirted', 'lowneck'],
  channels: { main: { label: 'Cloth', color: '#c8641f' }, second: { label: 'Second cloth', color: '#1f5a5f' }, figure: { label: 'Printed rings', color: '#f0d060' }, dot: { label: 'Printed dots', color: '#5a1f2c' }, trim: { label: 'Woven edge', color: '#f0d060', kind: 'braid' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top + 0.002, waist = t.m('waist', -0.03), fit: Fit = () => O, line: Line = (th) => t.m('chest', 0.062 - 0.012 * near(th, FRONT, 0.5) - 0.012 * near(th, BACK, 1.2));
    underBriefs(c, 'main');
    bodice(c, 'main', waist, line, O);
    c.loft('trim', t, { from: (th) => line(th) - 0.02 / L, to: (th) => line(th) + 0.002 / L, steps: 3, cols: 48, tear: false, lipEnd: 0.004, offset: (k) => O + 0.0016 + 0.0016 * Math.sin(Math.PI * k) });
    bustLines(c, 'ink', fit, {});
    const ring = (p: Vector3, n: Vector3, s: Skin, k = 1) => { const m = facing(p, n), V = (r: number, a: number) => new Vector3(r * k * Math.cos(a), r * k * Math.sin(a), 0.0004).applyMatrix4(m); sweep(c.m('figure'), spread(0, TAU * (11 / 12), 12).map((a) => V(0.0165, a)), (): [number, number] => [0.0046 * k, 0.0009], s, { closed: true, cols: 4, up: n }); ball(c.m('dot'), facing(p, n, [0.0082 * k, 0.0082 * k, 0.0012]), s, { rows: 2, cols: 8 }); };
    for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) { const a = FRONT + ((i + (r % 2) / 2) / 8) * TAU, y = lerp(waist + 0.05 / L, line(a) - 0.048 / L, r / 2), q = on(t, y, a, O + 0.0008); if (!(c.ragged && c.rand(i + r * 8) < 0.15)) ring(q.p, q.n, skinAt(t, y), 1.05); }
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.46 : 0.26, offset: O, flare: 0.13, pleats: 5, pleatDepth: 0.009, cols: 62, clear: 0.02, seat: 0.07, rows: 20, bloom: 0.004, ...OWN_THIGH, sewn: (at) => { for (let r = 0; r < 3; r++) for (let i = 0; i < 11; i++) { const q = at(FRONT + ((i + (r % 2) / 2) / 11) * TAU, 0.5 + 0.17 * r, 0.0008); ring(q.p, q.n, q.s, 1.5); } } };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, sewn: undefined, range: [0.945, 0.985], extra: 0.0016, lip: 0 });
    // where it laps over, at the side
    skirtLines(c, 'ink', { ...shape, sewn: undefined }, [0.45, BACK - 0.5, BACK + 0.5, FRONT + 1.0], [0.36, 0.93], 0.007);
    // the second cloth: folded double, longest at the side away from the knot
    const over: SkirtOpts = { ...shape, sewn: undefined, extra: 0.0062, range: [0, 0.4], lip: 0.004 };
    skirt(c, 'second', over);
    skirt(c, 'trim', { ...over, range: [0.36, 0.4], extra: 0.0078, lip: 0 });
    skirt(c, 'dot', { ...over, range: [0.27, 0.3], extra: 0.0074, lip: 0 });
    c.loft('second', t, { from: waist - 0.018 / L, to: waist + 0.024 / L, steps: 5, cols: 48, offset: (k, th) => O + 0.003 + 0.0085 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) + 0.0012 * Math.sin(th * 4 + k * 6) });
    for (const y of [-0.004, 0.012]) strokes(c, 'ink', t, () => O + 0.0128, [[waist + y / L, waist + (y + 0.006) / L, FRONT + 0.6, FRONT + 5.4]], { width: 0.0017, n: 34 });
    const k = on(t, waist, FRONT + 0.4, O + 0.013), hips = c.rigid('Hips');
    ball(c.m('second'), facing(k.p, k.n, [0.021, 0.017, 0.013]), hips, { rows: 5, cols: 10 });
    if (!c.torn) for (const [da, len, lift] of [[0.1, 0.12, 0.012], [-0.1, 0.15, 0.014]]) sweep(c.m('second'), [k.p, onSkirt(c, shape, FRONT + 0.4 + da * 0.6, k.p.y - len * 0.45, lift + 0.004).p, onSkirt(c, shape, FRONT + 0.4 + da, k.p.y - len, lift).p], (f): [number, number] => [0.0085 + 0.016 * f, 0.003], hips, { cols: 6, caps: true, up: X });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('chest', 0.03)), ...underBriefsCovers(c)],
});

// ---- legs and feet --------------------------------------------------------------------------------

const breechEnd = (c: Ctx) => c.t.legL.m('knee', 0.06);
registerPart({
  id: 'drawbreeches',
  slot: 'bottom',
  ...filed('medieval-modern africa'),
  label: 'Wide drawstring breeches',
  about: 'Breeches cut from two great squares of cotton, hung in folds from a cord at the waist to just under the knee, a panel of needlework down the outside of each leg: under a gown, under a hunter\'s shirt, or under nothing at all with the sun where it is.',
  walks: ['labourer', 'rogue', 'guard', 'traveller', 'townsfolk', 'performer', 'gentry', 'learned'],
  tags: ['trousers', 'full'],
  channels: { main: { label: 'Cotton', color: '#d9c9a4' }, trim: { label: 'Needlework', color: '#2f6a4a' }, cord: { label: 'Cord', color: '#a5442c' }, ink: INK },
  build(c) {
    const B = LAYER.bottom + 0.001, leg = c.t.legL, L = leg.length, T = c.t.torso, TL = T.length, top = seat(c, 'main', B), end = breechEnd(c), robed = c.has('top', 'skirted') ? 0.5 : 1, stop = (sgn: number) => (c.torn && sgn < 0 ? end - 0.07 / L : end);
    const off = (th: number, t: number, sgn: number) => { const k = smoothstep(0.02, end, t); return B + 0.003 + (0.012 + 0.026 * k) * robed * (0.7 + 0.3 * near(th, sgn > 0 ? 0 : Math.PI, 1.5)) * (1 - 0.45 * near(th, sgn > 0 ? Math.PI : 0, 1.2)) * smoothstep(0, 0.12, t) + 0.0055 * k * robed * Math.sin(th * 6 + 0.6 * sgn); };
    trouserLegs(c, 'main', stop, (_k, th, t, sgn) => off(th, t, sgn), 0.006, 26, c.torn);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), fit: Fit = (th, t) => off(th, t, sgn), out = sgn > 0 ? 0 : Math.PI, e = stop(sgn);
      if (!c.ragged) c.loft('trim', tube, { from: e - 0.03 / L, to: e - 0.006 / L, steps: 2, cols: 28, tear: false, offset: (_k, th, t) => fit(th, t) + 0.0012 });
      // the panel: a ladder of lozenges between two lines
      const a = leg.m('hip', 0.12), z = e - 0.045 / L;
      for (const s of [1, -1]) piping(c, 'trim', tube, (f) => [lerp(a, z, f), out + s * 0.22], (th, t) => fit(th, t) + 0.0006, 0.0021, 12, 4);
      for (let i = 0; i < 5; i++) { const y = lerp(a, z, (i + 0.5) / 5), h = ((z - a) / 5) * 0.42; piping(c, 'trim', tube, (f) => { const q = f * TAU; return [y + h * Math.sin(q), out + 0.17 * Math.cos(q)]; }, (th, t) => fit(th, t) + 0.0008, 0.0022, 4, 4); }
      strokes(c, 'ink', tube, (th, t) => fit(th, t) + 0.0006, spread(0.4, TAU - 0.5, 6).map((x, i): [number, number, number, number] => [e - (0.16 + 0.05 * (i % 2)) / L, e - 0.035 / L, x, x + 0.06 * sgn]), { width: 0.002 });
    });
    band(c, 'main', T, top - 0.03 / TL, top + 0.004 / TL, B + 0.001, 0.0055);
    piping(c, 'cord', T, (f) => [top - 0.013 / TL, f * TAU], B + 0.0065, 0.0026, 40, 5);
    for (const s of [1, -1]) piping(c, 'cord', T, (f) => [top - (0.014 + 0.1 * f) / TL, FRONT + s * (0.02 + 0.07 * f)], B + 0.0055, 0.0029, 6, 5);
  },
  covers: (c) => { const l = breechEnd(c), out: Cover[] = [seatCover(c, c.t.torso.m('belt', 0.035)), { tube: 'legL', from: 0, to: l - 0.02 }, { tube: 'legR', from: 0, to: l - (c.torn ? 0.12 : 0.02) }]; return out; },
});

registerPart({
  id: 'fibreskirt',
  slot: 'bottom',
  ...filed('prehistoric | medieval-machine africa southseas'),
  label: 'Skirt of fibres',
  about: 'A thick skirt of dried palm fibre or split leaf tied in bunches onto a plaited cord, two layers of it, the upper one short and dyed: it whispers when its wearer walks and roars when they dance.',
  walks: ['performer', 'labourer', 'townsfolk', 'rogue', 'gentry'],
  channels: { main: { label: 'Fibres', color: '#d9bf7a', kind: 'straw' }, second: { label: 'Dyed fibres', color: '#a5442c', kind: 'straw' }, cord: { label: 'Plaited cord', color: '#6a4a2a' }, shell: { label: 'Shells', color: SHELL, kind: 'plastic' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, B = LAYER.bottom + 0.002, top = t.m('belt', 0.045);
    underBriefs(c, 'cord');
    const tooth = (n: number, s: number) => (th: number) => (0.045 * Math.abs((((th * n) / TAU + 40) % 1) * 2 - 1) + 0.022 * noise1(th * 11 + s)) * (c.ragged ? 1.8 : 1);
    const shape: SkirtOpts = { top: t.sOf(top), hem: c.torn ? 0.6 : 0.43, offset: B, flare: 0.36, pleats: 24, pleatDepth: 0.014, cols: 120, clear: 0.022, seat: 0.07, rows: 16, bloom: 0.012, ...OWN_THIGH, whole: true, hemFn: tooth(30, 1), lip: 0 };
    skirt(c, 'main', shape);
    skirtLines(c, 'ink', shape, spread(0, TAU * (29 / 30), 30), [0.08, 0.86], 0.0036);
    const over: SkirtOpts = { ...shape, hemFn: undefined, extra: 0.0075, lip: 0.003 };
    // the upper layer: tufts of two lengths
    for (let i = 0; i < 30; i++) { if (c.ragged && c.rand(i) < (c.torn ? 0.5 : 0.2)) continue; const a = (i / 30) * TAU, w = TAU / 60; skirt(c, 'second', { ...over, theta: [a - w * 0.98, a + w * 0.98], range: [0.0, 0.26], cols: 2 }); skirt(c, 'second', { ...over, theta: [a - w * 0.55, a + w * 0.55], range: [0.25, 0.32 + 0.03 * (i % 2)], cols: 2 }); }
    // the cord, plaited, with shells knotted on
    for (const s of [0, 1, 2]) piping(c, 'cord', t, (f) => [top + (0.005 * Math.sin(f * TAU * 14 + (s * TAU) / 3)) / L, f * TAU], (th) => B + 0.0125 + 0.003 * Math.cos(th * 14 + (s * TAU) / 3), 0.0046, 84, 5);
    for (let i = 0; i < 12; i++) { if (c.ragged && c.rand(50 + i) < 0.35) continue; const a = FRONT + (i / 12) * TAU, q = on(t, top - 0.012 / L, a, B + 0.018); cowrie(c, q.p, q.n, Y, skinAt(t, top), 1.5); }
  },
  covers: underBriefsCovers,
});

const TOE: BootSpec = { off: 0.0024, top: 0, sole: 0.012, margin: 0.004, toe: 'round', crisp: 0.24 };
registerPart({
  id: 'hidesandals',
  slot: 'boots',
  ...filed('ancient medieval-machine africa'),
  label: 'Hide sandals with a tooled strap',
  about: 'A sole cut from the neck of an ox, a loop round the great toe and a broad strap over the foot tooled in checks of red and green, turned out like a wing at each side; a thin thong round the heel for whoever has to run.',
  walks: ['guard', 'rogue', 'performer', 'traveller', 'labourer', 'townsfolk', 'gentry', 'learned'],
  channels: { main: { label: 'Straps', color: '#7a3a24', kind: 'leather' }, sole: { label: 'Sole', color: '#a87a4a', kind: 'leather' }, tool: { label: 'Tooling', color: '#d9b45a' }, green: { label: 'Green inlay', color: '#2f6a4a', kind: 'leather' } },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, TOE), { foot } = sh, H = TOE.sole, hb = c.rigid(sh.footBone), tb = c.rigid(side === 'L' ? 'LeftToes' : 'RightToes'), k = sh.ft;
      bootSole(sh, 'sole');
      const floor = (p: Vector3) => { if (p.y < H * 0.6) p.y = H * 0.6; }, flat = (q: number) => Math.pow(Math.max(0, Math.sin(Math.PI * q)), 0.35);
      // the broad strap, higher over the instep than at the sides
      c.loft('main', foot, { from: (th) => sh.fz(0.052 - 0.008 * Math.sin(th)), to: (th) => sh.fz(0.1 + 0.006 * Math.sin(th)), steps: 6, cols: 20, offset: (q) => 0.0016 + 0.0034 * flat(q), warp: floor });
      for (const z of [0.0555, 0.0965]) seam(sh, 'tool', (f) => [sh.fz(z + (z > 0.07 ? 0.005 : -0.006) * Math.sin(Math.PI * f)), lerp(8, 172, f) * DEG], 0.0034, 0.0014, 14);
      for (let i = 0; i < 7; i++) { const a = (40 + (i * 100) / 6) * DEG, z = 0.076; foot.surf(sh.fz(z), a, _p, _n); ball(c.m(i % 2 ? 'green' : 'tool'), facing(_p.clone().addScaledVector(_n, 0.0048), _n, [0.0056 * k, 0.0075 * k, 0.0014]), skinAt(foot, sh.fz(z)), { rows: 2, cols: 4 }); }
      // the loop round the great toe
      foot.surf(sh.fz(0.1285), (sgn > 0 ? 180 - 62 : 62) * DEG, _p, _n);
      const p = _p.clone();
      foot.surf(sh.fz(0.1), 95 * DEG, _p, _n);
      sweep(c.m('main'), [new Vector3(p.x, H - 0.003, p.z), new Vector3(p.x, p.y + 0.004, p.z), p.clone().lerp(_p, 0.5).add(new Vector3(0, 0.006, 0)), _p.clone().addScaledVector(_n, 0.003)], (): [number, number] => [0.0042 * k, 0.0022], tb, { cols: 6, caps: true, up: X });
      if (c.torn && sgn > 0) return;
      // the thong round the heel
      const pts: Vector3[] = [], centre = new Vector3(c.d.hipX * sgn, 0.052, -0.004 * k);
      for (let i = 0; i <= 12; i++) { const a = lerp(-26, 206, i / 12) * DEG, dir = new Vector3(Math.cos(a) * sgn, 0, -Math.sin(a)); pts.push(footEdge(sh, centre, dir, new Vector3()).addScaledVector(dir, 0.0018)); }
      for (const [i, s] of [[0, 1], [12, -1]] as const) { foot.surf(sh.fz(0.056), (s * sgn > 0 ? 22 : 158) * DEG, _p, _n); if (i) pts.push(_p.clone().addScaledVector(_n, 0.0036)); else pts.unshift(_p.clone().addScaledVector(_n, 0.0036)); }
      strap(c.m('main'), pts, hb, 0.0045, 0.0013, Y);
    });
  },
});

const SOFT: BootSpec = { off: 0.0075, top: 0.31, topFn: (th) => 0.02 * near(th, FRONT, 1), sole: 0.008, margin: 0.002, toe: 'point', throat: 0.026, fit: SHAFT, shaftOff: (k) => SHAFT + 0.008 * (1 - k), crisp: 0.4 };
registerPart({
  id: 'softboots',
  slot: 'boots',
  ...filed('medieval-machine africa | medieval-sail mideast'),
  label: 'Soft red boots',
  about: 'Tall boots of goatskin as thin as cloth, dyed red, without a heel, cut patterns of green and yellow leather laid on the leg and the foot: for the saddle and the audience hall. For walking there are servants.',
  walks: ['guard', 'gentry', 'traveller', 'performer'],
  tags: ['tall'],
  channels: { main: { label: 'Goatskin', color: '#a8322a', kind: 'leather' }, sole: { label: 'Sole', color: '#5a3b24', kind: 'leather' }, green: { label: 'Green leather', color: '#2f6a4a', kind: 'leather' }, trim: { label: 'Yellow leather', color: '#d9b04a', kind: 'leather' } },
  build(c) {
    c.sides((side, sgn) => {
      const s = SOFT, sh = shoe(c, side, sgn, s);
      upper(sh, 'main', 28);
      bootSole(sh, 'sole');
      welt(sh, 'trim', 0.0018);
      shaft(sh, 'main');
      bootCollar(sh, 'trim', 0.0032, 0.0006, 22);
      shaftBand(sh, 'green', s.top - 0.062, s.top - 0.026, 0.0006, 0.002);
      for (const h of [s.top - 0.066, s.top - 0.022]) shaftSeam(sh, 'trim', (f) => [h, f * TAU], 0.0014, 0.0019, 28);
      shaftSeam(sh, 'trim', (f) => { const i = Math.round(f * 24); return [s.top - 0.044 + (i % 2 ? 0.012 : -0.012), (i / 24) * TAU]; }, 0.0024, 0.0018, 24);
      // a tall lozenge down each side, and a leaf on the foot
      for (const a of [0, Math.PI]) for (const [ch, k, w] of [['green', 1, 0.0042], ['trim', 0.55, 0.0032]] as const) shaftSeam(sh, ch, (f) => { const q = f * TAU; return [0.135 + 0.07 * k * Math.sin(q), a + 0.42 * k * Math.cos(q)]; }, 0.001, w, 4);
      for (const e of [1, -1]) seam(sh, 'trim', (f) => [sh.fz(lerp(0.06, 0.142, f)), (90 + e * 34 * Math.sin(Math.PI * Math.pow(f, 0.8))) * DEG], 0.0007, 0.0024, 12);
      shaftSeam(sh, 'trim', (f) => [lerp(s.top - 0.07, 0.03, f), BACK], 0.0006, 0.002, 12);
      shaftBand(sh, 'green', 0.012, 0.03, 0.0006, 0.002);
    });
  },
  covers: (c) => bootCovers(c, SOFT),
});

// ---- on the head -----------------------------------------------------------------------------------

registerPart({
  id: 'herdhat',
  slot: 'hat',
  ...filed('medieval-modern africa'),
  label: 'Herder\'s hat of straw and leather',
  about: 'A wide shallow hat plaited of grass with a peak of red leather in the middle, a leather edge and four leather tongues laid over the straw to hold it all together, a thong under the chin: the shade a herdsman brings with him.',
  walks: ['labourer', 'traveller', 'townsfolk', 'rogue', 'performer'],
  channels: { main: { label: 'Straw', color: '#d9bf82', kind: 'straw' }, leather: { label: 'Leather', color: '#8a3426', kind: 'leather' }, dark: { label: 'Black leather', color: '#2a211c', kind: 'leather' }, strap: { label: 'Thong', color: '#5a3a24', kind: 'leather' } },
  hat: { hair: 'tuck', line: 0.74 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.003, m = bandFrame(c, line - 0.01, g, { tilt: -3 }), R = 2.05, wob = (p: Vector3, a: number) => { const r = Math.hypot(p.x, p.z); p.y += (0.006 * Math.sin(a * 3 + 1) + (c.ragged ? 0.02 * noise1(a * 1.3) : 0)) * smoothstep(1.1, R, r); if (c.torn) { const w = near(a, 0.4, 0.26) * smoothstep(1.3, R, r); p.x *= 1 - 0.28 * w, p.z *= 1 - 0.28 * w; } };
    const prof: [number, number][] = [[R, -0.052], [1.7, -0.022], [1.36, 0.012], [1.12, 0.05], [0.9, 0.092], [0.62, 0.132], [0.34, 0.166], [0.12, 0.198], [0, 0.206]];
    lathe(c.m('main'), prof, m, hd, { cols: 48, warp: wob });
    lathe(c.m('main'), [[0.98, 0.02], [1.2, 0.014], [1.6, -0.022], [R - 0.01, -0.06], [R, -0.052]], m, hd, { cols: 48, warp: wob });
    // rings of plaiting, the edge, the peak and its four tongues
    const at = (r: number, a: number, e = 0) => { let i = 0; while (i < prof.length - 2 && prof[i + 1][0] > r) i++; const f = (r - prof[i][0]) / (prof[i + 1][0] - prof[i][0]), p = new Vector3(r * Math.cos(a), lerp(prof[i][1], prof[i + 1][1], f) + e, r * Math.sin(a)); wob(p, a); return p.applyMatrix4(m); };
    for (const r of [1.82, 1.58, 1.34]) sweep(c.m('main'), spread(0, TAU * (39 / 40), 40).map((a) => at(r, a, 0.004)), 0.0034 * hs, hd, { closed: true, cols: 4 });
    sweep(c.m('leather'), spread(0, TAU * (39 / 40), 40).map((a) => at(R - 0.02, a, 0.0)), 0.0068 * hs, hd, { closed: true, cols: 6 });
    lathe(c.m('leather'), [[0.7, 0.127], [0.68, 0.133], [0.4, 0.168], [0.17, 0.2], [0.07, 0.226], [0.03, 0.244], [0, 0.246]], m, hd, { cols: 24 });
    for (let i = 0; i < 4; i++) { const a = FRONT + ((i + 0.5) / 4) * TAU; if (c.torn && i === 2) continue; sweep(c.m('leather'), spread(0.62, 1.94, 9).map((r) => at(r, a, 0.006)), (f): [number, number] => [(0.021 - 0.009 * Math.sin(Math.PI * f)) * hs, 0.0022 * hs], hd, { cols: 5, caps: true, up: new Vector3(-Math.sin(a), 0, Math.cos(a)) }); for (const r of [0.86, 1.22, 1.58]) ball(c.m('dark'), facing(at(r, a, 0.0085), Y, [0.0085 * hs, 0.0085 * hs, 0.002 * hs]), hd, { rows: 2, cols: 4 }); }
    // the thong under the chin
    if (c.ragged) return;
    const chin = c.t.head.m('chin'), under = c.t.head.sOf(chin) - 0.012 * hs, pts: Vector3[] = [];
    for (let i = 0; i <= 12; i++) { const f = i / 12, a = (f * 2 - 1) * 92, y = lerp(under, c.t.head.sOf(line + 0.01), Math.pow(Math.abs(2 * f - 1), 1.5)), q = onHead(c, Math.max(c.t.head.tOf(y), chin - 0.02), FRONT - a * DEG, 0.006); q.p.y = y; if (Math.abs(a) < 30) q.p.z -= 0.022 * hs * (1 - Math.abs(a) / 30); pts.push(q.p); }
    sweep(c.m('strap'), pts, 0.0026 * hs, hd, { cols: 5 });
  },
});

registerPart({
  id: 'roundcap',
  slot: 'hat',
  ...filed('medieval-modern africa | medieval-modern mideast southasia'),
  label: 'Embroidered round cap',
  about: 'A brimless cap of stiff cotton with straight sides and a flat crown, worked all over in small patterns of thread so close that it stands up by itself: on the way to market, to prayers, to a wedding, to anything.',
  walks: ['townsfolk', 'learned', 'gentry', 'labourer', 'traveller', 'performer'],
  channels: { main: { label: 'Cotton', color: '#efe7d2' }, trim: { label: 'Needlework', color: '#b8862f' }, second: { label: 'Second thread', color: '#2f5f6a' } },
  hat: { hair: 'tuck', line: 0.76 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.02) + 0.002, m = bandFrame(c, line - 0.012, g, { tilt: -6 }), sag = c.ragged ? 0.014 : 0;
    lathe(c.m('main'), [[1.012, -0.004], [1.03, 0.0], [1.02, 0.05], [0.985, 0.088], [0.95, 0.098], [0.88, 0.103], [0.5, 0.106 - sag], [0, 0.107 - sag * 1.5]], m, hd, { cols: 40 });
    const V = (r: number, a: number, y: number) => new Vector3(r * Math.cos(a), y, r * Math.sin(a)).applyMatrix4(m), ring = (ch: string, r: number, y: number, w: number) => sweep(c.m(ch), spread(0, TAU * (35 / 36), 36).map((a) => V(r, a, y)), w * hs, hd, { closed: true, cols: 5 });
    ring('trim', 1.034, 0.006, 0.0032); ring('trim', 1.012, 0.082, 0.0026); ring('second', 1.036, 0.016, 0.0022);
    // arches round the side with a dot in each, and a star on the crown
    const n = 18; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, w = TAU / n / 2; sweep(c.m('trim'), spread(-1, 1, 7).map((x) => V(1.03 - 0.01 * (1 - x * x), a + x * w, 0.024 + 0.046 * Math.sqrt(1 - x * x * 0.98))), 0.0022 * hs, hd, { cols: 4 }); ball(c.m('second'), facing(V(1.034, a, 0.042), new Vector3(Math.cos(a), 0, Math.sin(a)), [0.0042 * hs, 0.0062 * hs, 0.0016 * hs]), hd, { rows: 2, cols: 6 }); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; sweep(c.m(i % 2 ? 'second' : 'trim'), [V(0.1, a, 0.111 - sag * 1.3), V(0.5, a + 0.12, 0.1095 - sag), V(0.82, a, 0.1065)], 0.0044 * hs, hd, { cols: 4, caps: true }); }
  },
});

registerPart({
  id: 'quilthelm',
  slot: 'hat',
  ...filed('medieval-steam africa'),
  label: 'Quilted helmet with plumes',
  about: 'A helmet of stuffed cotton as thick as a loaf, striped in two colours, with a brass plate over the brow, padded flaps to cover the ears and the back of the neck, and a tuft of ostrich feathers on top: it goes with the horse, which wears one as well.',
  walks: ['guard'],
  channels: { main: { label: 'Ground', color: '#c9a24a' }, second: { label: 'Second colour', color: '#a5342a' }, brass: { label: 'Brass', color: BRASS, kind: 'metal' }, trim: { label: 'Binding', color: '#4a2f1e', kind: 'leather' }, plume: { label: 'Plumes', color: '#efe8d8', kind: 'felt' }, ink: INK },
  hat: { hair: 'hide', line: 0.71, hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.004, m = bandFrame(c, line - 0.018, g, { tilt: -3 }), G = 12, prof: [number, number][] = [[1.05, -0.012], [1.13, 0.0], [1.14, 0.05], [1.07, 0.1], [0.9, 0.142], [0.64, 0.17], [0.34, 0.184], [0, 0.188]];
    const bulge = (p: Vector3, a: number) => { const s = 1 + 0.045 * (Math.pow(Math.abs(Math.sin((a * G) / 2)), 0.55) - 0.6) * smoothstep(0.186, 0.13, p.y); p.x *= s, p.z *= s; };
    for (let i = 0; i < G; i++) lathe(c.m(i % 2 ? 'second' : 'main'), prof, m, hd, { cols: 7, arc: [(i / G) * TAU, ((i + 1) / G) * TAU], warp: bulge });
    lathe(c.m('trim'), [[1.06, -0.018], [1.15, -0.014], [1.15, 0.008], [1.12, 0.013]], m, hd, { cols: 44 });
    // the plate over the brow
    const plate = (y: number) => { for (let i = 1; i < prof.length - 1; i++) if (y <= prof[i + 1][1]) return lerp(prof[i][0], prof[i + 1][0], (y - prof[i][1]) / (prof[i + 1][1] - prof[i][1])) * 1.02 + 0.035; return 1; };
    const V = (r: number, a: number, y: number) => new Vector3(r * Math.cos(a), y, r * Math.sin(a)).applyMatrix4(m);
    if (!c.torn) { sheet(c.m('brass'), 5, 12, (u, v, out) => { const a = FRONT + (u - 0.5) * 1.3, k = 1 - Math.pow(Math.abs(2 * u - 1), 2); const y = 0.006 + (0.016 + 0.07 * k) * v; out.copy(V(plate(y), a, y)); }, () => hd, new Vector3(0, 0, 1)); for (const x of [-0.42, -0.21, 0, 0.21, 0.42]) ball(c.m('trim'), facing(V(plate(0.018) + 0.006, FRONT + x, 0.018), new Vector3(Math.cos(FRONT + x), 0, Math.sin(FRONT + x)), 0.0068 * hs), hd, { rows: 3, cols: 7 }); }
    // the flaps
    const y0 = line - 0.03, yl = c.t.head.sOf(y0 + 0.02), yc = c.t.head.sOf(c.t.head.m('chin')) + 0.018 * hs;
    curtain(c, 'second', { a0: 54, top: y0, bottom: (a) => lerp(yl, yc, Math.pow(near(a * DEG, 82 * DEG, 0.52), 0.5)), gap: () => (g + 0.011) / hs, thick: 0.013, hang: 0.1, rows: 9, cols: 84, rigid: true });
    curtain(c, 'main', { a0: 108, top: y0, bottom: () => c.d.shoulderY + (c.torn ? 0.075 : 0.034), gap: (a) => (g + 0.008 + 0.012 * smoothstep(108, 160, a)) / hs, thick: 0.013, hang: 0.24, rows: 9, cols: 36 });
    // feathers
    lathe(c.m('brass'), [[0.17, 0.18], [0.13, 0.192], [0.09, 0.215], [0.11, 0.22], [0, 0.221]], m, hd, { cols: 12 });
    if (c.torn) return;
    const p = V(0, 0, 0.215);
    for (let i = 0; i < (c.ragged ? 4 : 8); i++) { const a = (i / 8) * TAU + 0.3, r = i % 2 ? 1 : 0.6, d = new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r), h = 0.12 + 0.02 * (i % 3), at = (o: number, y: number) => p.clone().addScaledVector(d, o * hs).addScaledVector(Y, y * hs); sweep(c.m('plume'), [p, at(0.012, h * 0.5), at(0.036, h * 0.9), at(0.066, h * 0.92), at(0.082, h * 0.76)], (f): [number, number] => [0.0185 * hs * Math.pow(Math.sin(Math.PI * lerp(0.08, 0.95, f)), 0.65), 0.0052 * hs], hd, { cols: 7, caps: true, up: new Vector3(-Math.sin(a), 0, Math.cos(a)) }); }
  },
});

registerPart({
  id: 'beadcrown',
  slot: 'hat',
  ...filed('medieval-modern africa'),
  label: 'Beaded crown with a veil of beads',
  about: 'A tall cone covered in thousands of glass beads, zigzags and faces worked round it in five colours, a beaded bird on the tip and three more on little perches below it, strings of beads hanging before the face, because nobody should look a king in the eye, nor be looked at by one.',
  walks: ['gentry', 'performer'],
  channels: { main: { label: 'Blue beads', color: '#1f4f8a', kind: 'plastic' }, red: { label: 'Red beads', color: '#b5302a', kind: 'plastic' }, yellow: { label: 'Yellow beads', color: '#e0b02e', kind: 'plastic' }, white: { label: 'White beads', color: '#f0ead8', kind: 'plastic' } },
  hat: { hair: 'tuck', line: 0.72 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.002, m = bandFrame(c, line - 0.012, g, { tilt: -5 }), prof: [number, number][] = [[1.03, -0.01], [1.06, 0.0], [1.0, 0.06], [0.86, 0.13], [0.66, 0.2], [0.42, 0.27], [0.2, 0.32], [0.1, 0.338], [0, 0.342]], R = (y: number) => { for (let i = 0; i < prof.length - 1; i++) if (y <= prof[i + 1][1]) return lerp(prof[i][0], prof[i + 1][0], (y - prof[i][1]) / (prof[i + 1][1] - prof[i][1])); return 0; }, V = (a: number, y: number, e = 0) => { const r = R(y) + e; return new Vector3(r * Math.cos(a), y, r * Math.sin(a)).applyMatrix4(m); };
    lathe(c.m('main'), prof, m, hd, { cols: 40 });
    const ring = (ch: string, y: number, w: number) => sweep(c.m(ch), spread(0, TAU * (35 / 36), 36).map((a) => V(a, y, 0.012)), w * hs, hd, { closed: true, cols: 6 });
    ring('white', 0.004, 0.0066); ring('red', 0.022, 0.006); ring('white', 0.1, 0.005); ring('yellow', 0.185, 0.005); ring('white', 0.255, 0.0045);
    const zigs = (ch: string, y0: number, y1: number, n: number, w: number) => sweep(c.m(ch), spread(0, n * 2 - 1, n * 2).map((i) => V((i / (n * 2)) * TAU, i % 2 ? y1 : y0, 0.01)), w * hs, hd, { closed: true, cols: 5 });
    zigs('yellow', 0.036, 0.086, 9, 0.0056); zigs('red', 0.052, 0.098, 9, 0.004); zigs('white', 0.115, 0.168, 7, 0.005); zigs('red', 0.2, 0.245, 5, 0.0045);
    // a face on the front: brows, eyes, a mouth
    for (const s of [1, -1]) { const a = FRONT + s * 0.24, n = new Vector3(Math.cos(a), 0.2, Math.sin(a)).normalize(); ball(c.m('white'), facing(V(a, 0.142, 0.022), n, [0.0125 * hs, 0.0082 * hs, 0.0042 * hs]), hd, { rows: 4, cols: 9 }); ball(c.m('main'), facing(V(a, 0.142, 0.036), n, [0.0052 * hs, 0.0056 * hs, 0.003 * hs]), hd, { rows: 3, cols: 7 }); }
    // birds: a body, a head, a tail
    const bird = (p: Vector3, out: Vector3, k: number, ch: string) => { const at = (f: number, y: number) => p.clone().addScaledVector(out, f * k * hs).addScaledVector(Y, y * k * hs); sweep(c.m(ch), [at(-0.03, -0.004), at(-0.012, 0.004), at(0.006, 0.01), at(0.016, 0.022), at(0.026, 0.026)], (f): [number, number] => [(0.003 + 0.0085 * Math.pow(Math.sin(Math.PI * lerp(0.05, 0.95, f)), 0.8)) * k * hs, (0.003 + 0.008 * Math.pow(Math.sin(Math.PI * lerp(0.05, 0.95, f)), 0.8)) * k * hs], hd, { cols: 7, caps: true }); sweep(c.m('red'), [at(0.027, 0.026), at(0.042, 0.021)], (f) => 0.0036 * k * hs * (1 - 0.8 * f), hd, { cols: 5, caps: true }); };
    if (!c.torn) bird(V(0, 0.341).add(new Vector3(0, 0.008 * hs, 0)), new Vector3(0, 0, 1), 1.5, 'white');
    for (const [a, y] of [[FRONT + 1.15, 0.19], [FRONT - 1.15, 0.19], [BACK, 0.19]] as const) if (!(c.ragged && a > FRONT)) { const d = new Vector3(Math.cos(a), 0, Math.sin(a)); sweep(c.m('white'), [V(a, y, -0.02), V(a, y, 0.16)], 0.004 * hs, hd, { cols: 5, caps: true }); bird(V(a, y + 0.012, 0.17), d, 1.25, 'yellow'); }
    // the strings before the face: they hang from the rim, clear of brow and nose
    const y0 = -0.004, n = 9, len = 0.15 * hs;
    for (let i = 0; i < n; i++) {
      if (c.ragged && c.rand(i) < (c.torn ? 0.6 : 0.3)) continue;
      const a = FRONT + (i / (n - 1) - 0.5) * 1.7, p = V(a, y0 + 0.004, 0.03), L = len * (1 - 0.16 * Math.abs(i / (n - 1) - 0.5)), e = p.clone().addScaledVector(Y, -L); e.z = Math.max(e.z, c.d.headZ + (p.z - c.d.headZ) + 0.012 * hs * near(a, FRONT, 0.6));
      sweep(c.m('white'), [p, p.clone().lerp(e, 0.5), e], 0.0012 * hs, hd, { cols: 4 });
      for (let j = 0; j < 8; j++) ball(c.m(['red', 'white', 'yellow', 'white'][(i + j) % 4]), facing(p.clone().lerp(e, (j + 0.6) / 8), new Vector3(0, 0, 1), 0.0072 * hs), hd, { rows: 5, cols: 7 });
      ball(c.m('red'), facing(e, new Vector3(0, 0, 1), [0.0072 * hs, 0.012 * hs, 0.0072 * hs]), hd, { rows: 5, cols: 7 });
    }
  },
});

// ---- neck, hip and back -----------------------------------------------------------------------------------

registerPart({
  id: 'beadcollar',
  slot: 'neck',
  ...filed('medieval-modern africa'),
  label: 'Flat bead collars',
  about: 'Flat discs of beads strung on wire, one over the other and each a little wider, that lie on the shoulders and rise and fall with every step; the more of them, the more people had an opinion about the marriage.',
  walks: ['gentry', 'performer', 'townsfolk', 'labourer'],
  channels: { main: { label: 'Red beads', color: '#b8322a', kind: 'plastic' }, second: { label: 'White beads', color: '#f0ead8', kind: 'plastic' }, third: { label: 'Blue beads', color: '#1f5a8a', kind: 'plastic' }, fourth: { label: 'Orange beads', color: '#e08a2a', kind: 'plastic' } },
  build(c) {
    const t = c.t.torso, g = topGap(c) + 0.003, clear = shoulderClear(c, g), rows = c.torn ? 4 : 9, CH = ['main', 'second', 'main', 'third', 'fourth', 'main', 'second', 'third', 'main'];
    for (let i = 0; i < rows; i++) {
      const y = (th: number) => t.m('neckBase', 0.018 - 0.0125 * i * (1 + 0.22 * near(th, FRONT, 1.1) - 0.1 * near(th, BACK, 1.1))), n = 54;
      if (c.ragged && i % 4 === 3) continue;
      const pts: Vector3[] = [], sk: Skin[] = [];
      for (let k = 0; k < n; k++) { const th = (k / n) * TAU; t.surf(y(th), th, _p, _n); const p = _p.clone().addScaledVector(_n, g + 0.0052 + 0.0008 * (i % 2)); clear(p); pts.push(p); sk.push(Float32Array.from(skinAt(t, y(th))) as unknown as Skin); }
      sweep(c.m(CH[i]), pts, (f) => 0.0064 + 0.0006 * Math.sin(f * TAU * n * 0.5), (p) => { let b = 0, d = 1e9; for (let k = 0; k < n; k++) { const q = pts[k].distanceToSquared(p); if (q < d) d = q, b = k; } return sk[b]; }, { closed: true, cols: 6 });
    }
    // a row of drops down the front
    if (!c.ragged) for (let i = 0; i < 7; i++) { const th = FRONT + (i / 6 - 0.5) * 1.5, y = t.m('neckBase', 0.018 - 0.0125 * rows * (1 + 0.22 * near(th, FRONT, 1.1)) - 0.012), q = on(t, y, th, g + 0.004); ball(c.m(i % 2 ? 'second' : 'fourth'), facing(q.p, q.n, [0.0085, 0.0145, 0.0055]), hangs(c, q.p), { rows: 4, cols: 7 }); }
  },
});

registerPart({
  id: 'gourdflask',
  slot: 'hip',
  ...filed('prehistoric ancient medieval-machine africa southasia americas'),
  label: 'Gourd flask',
  about: 'A bottle gourd, dried, scraped and scratched with patterns, stopped with a cob and carried at the hip in a net of cord: water for the road, or milk, or millet beer.',
  walks: ['traveller', 'labourer', 'performer', 'rogue', 'townsfolk'],
  channels: { strap: { label: 'Belt', color: '#5a3a22', kind: 'leather' }, main: { label: 'Gourd', color: '#c08a4a', kind: 'plastic' }, mark: { label: 'Scratched patterns', color: '#5a3318' }, cord: { label: 'Net', color: '#d9c08a' }, stop: { label: 'Stopper', color: '#8a6a3a', kind: 'straw' } },
  build(c) {
    const at = hipHang(c, 'strap', 0, 0.02), th = 14 * DEG, a = hung(c, at, th, -0.012, 0.03), out = a.n.clone().setY(0).normalize(), sk = c.rigid('LeftHipGear'), side = new Vector3().crossVectors(Y, out).normalize(), top = overSkirts(c, a.p.clone(), 0.034), low = overSkirts(c, top.clone().addScaledVector(Y, -0.16), 0.058), lean = low.clone().sub(top).normalize(), M = new Vector3(), C = (y: number, x = 0, o = 0) => M.copy(top).addScaledVector(lean, y).addScaledVector(side, x).addScaledVector(out, o).clone();
    const prof: [number, number][] = [[0.0, 0.0105], [0.02, 0.0115], [0.038, 0.0195], [0.052, 0.0265], [0.066, 0.0215], [0.078, 0.022], [0.098, 0.0385], [0.12, 0.0495], [0.145, 0.0485], [0.166, 0.031], [0.174, 0.012]], rad = (y: number) => { for (let i = 0; i < prof.length - 1; i++) if (y <= prof[i + 1][0]) return lerp(prof[i][1], prof[i + 1][1], (y - prof[i][0]) / (prof[i + 1][0] - prof[i][0])); return 0.012; };
    sweep(c.m('main'), prof.map(([y]) => C(y)), (f) => { const i = Math.min(prof.length - 1, Math.round(f * (prof.length - 1))); return prof[i][1]; }, sk, { cols: 14, caps: true, up: side });
    if (!c.torn) sweep(c.m('stop'), [C(0.004), C(-0.012), C(-0.022)], (f) => 0.0085 + 0.0022 * f, sk, { cols: 8, caps: true });
    // a band of zigzags, and the net
    const P = (y: number, b: number, e = 0.0012) => C(y, Math.cos(b) * (rad(y) + e), Math.sin(b) * (rad(y) + e));
    sweep(c.m('mark'), spread(0, 15, 16).map((i) => P(i % 2 ? 0.108 : 0.128, (i / 16) * TAU, 0.0006)), 0.0021, sk, { closed: true, cols: 4 });
    for (const y of [0.1, 0.136]) sweep(c.m('mark'), spread(0, TAU * (15 / 16), 16).map((b) => P(y, b, 0.0004)), 0.0017, sk, { closed: true, cols: 4 });
    for (let i = 0; i < 6; i++) { if (c.ragged && i % 3 === 1) continue; const b = (i / 6) * TAU; sweep(c.m('cord'), [0.024, 0.052, 0.072, 0.09, 0.12, 0.15, 0.172].map((y, j) => P(y, b + (j % 2 ? 0.2 : -0.2), 0.002)), 0.0019, sk, { cols: 4 }); }
    for (const x of [-1, 1]) sweep(c.m('cord'), [P(0.024, x > 0 ? 0 : Math.PI, 0.002), C(-0.008, x * 0.012, -0.006), at(th + x * 0.09, 0.004).p], 0.0028, sk, { cols: 5 });
    hanger(c, 'strap', at, th, 0.01);
  },
});

registerPart({
  id: 'hideshield',
  slot: 'back',
  ...filed('medieval-machine africa'),
  label: 'Tall shield of ox hide',
  about: 'A long pointed oval of ox hide with the hair on, black and white as the ox was, two rows of slits down the middle with strips of the other colour threaded through them, a stick behind to stiffen it and a tuft of fur at its top: as tall as it needs to be to crouch behind.',
  walks: ['guard', 'rogue', 'traveller', 'performer'],
  channels: { main: { label: 'Hide', color: '#e6ddc8', kind: 'fur' }, patch: { label: 'Dark patches', color: '#2f2622', kind: 'fur' }, lace: { label: 'Threaded strips', color: '#3a2c24', kind: 'leather' }, stick: { label: 'Stick', color: '#8a6236', kind: 'plastic' }, tuft: { label: 'Tuft', color: '#4a3a2e', kind: 'fur' }, strap: { label: 'Strap', color: '#5a3a22', kind: 'leather' }, metal: { label: 'Ring', color: BRASS, kind: 'metal' } },
  build(c) {
    const chest = c.rigid('Chest'), s = Math.min(1.1, backScale(c)), A = 0.17 * s, H = 0.42 * s;
    baldric(c, 'strap', 'metal', 0.015);
    const M = xf([0.004, c.d.chestY - 0.06, -(stand(c) + 0.036)], [0, 180 * DEG, 0]).multiply(xf([0, 0, 0], [0, 0, -6 * DEG])), away = new Vector3(0, 0, 1).transformDirection(M), acr = new Vector3(1, 0, 0).transformDirection(M), curl = c.ragged ? 0.03 : 0;
    const wide = (v: number) => A * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v), 2.1)), 0.62), face = (x: number, y: number) => 0.008 + 0.026 * (1 - Math.pow(x / A, 2)) + curl * Math.pow(Math.abs(y / H), 3), P = (x: number, y: number, z = 0) => new Vector3(x, y, face(x, y) + z).applyMatrix4(M);
    const skin = (ch: string, back: boolean) => sheet(c.m(ch), 18, 10, (u, v, out) => { const w = v * 2 - 1, y = w * H, x = (u * 2 - 1) * wide(w); out.copy(P(x, y, back ? -0.0055 : 0)); }, () => chest, away.clone().multiplyScalar(back ? -1 : 1));
    skin('main', false); skin('main', true);
    const rim: Vector3[] = []; for (let i = 0; i <= 18; i++) { const w = (i / 18) * 2 - 1; rim.push(P(wide(w), w * H, -0.0028)); } for (let i = 17; i > 0; i--) { const w = (i / 18) * 2 - 1; rim.push(P(-wide(w), w * H, -0.0028)); }
    sweep(c.m('main'), rim, 0.0046, chest, { closed: true, cols: 5 });
    // dark patches as they grew on the ox
    for (const [x, y, rx, ry, q] of [[-0.45, 0.42, 0.4, 0.2, 1], [0.5, 0.12, 0.36, 0.24, 2], [-0.5, -0.24, 0.36, 0.2, 3], [0.36, -0.52, 0.34, 0.16, 4]] as const) sheet(c.m('patch'), 4, 14, (u, v, out) => { const a = u * TAU, r = v * (1 + 0.16 * Math.sin(a * 3 + q) + 0.08 * Math.sin(a * 5 + q * 2)), px = x * A + Math.cos(a) * rx * A * r, py = y * H + Math.sin(a) * ry * H * r, lim = wide(py / H) * 0.985; out.copy(P(Math.max(-lim, Math.min(lim, px)), py, 0.0014)); }, () => chest, away, true);
    // the strips through their slits
    for (const sx of [1, -1]) for (let i = 0; i < 13; i++) { if (c.ragged && c.rand(i + (sx > 0 ? 20 : 0)) < 0.25) continue; const y = lerp(-0.74, 0.74, i / 12) * H, x = sx * 0.028 * s; sweep(c.m('lace'), [P(x - 0.0145 * s, y, 0.0022), P(x, y, 0.004), P(x + 0.0145 * s, y, 0.0022)], (): [number, number] => [0.0068 * s, 0.0018], chest, { cols: 5, caps: true, up: new Vector3(0, 1, 0).transformDirection(M) }); }
    // the stick behind it, showing above and below
    sweep(c.m('stick'), [P(0, -H * 1.12, -0.012), P(0, 0, -0.016), P(0, H * 1.16, -0.012)], 0.0072 * s, chest, { cols: 7, caps: true });
    if (!c.torn) for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, e = P(0, H * 1.12, -0.012), d = acr.clone().multiplyScalar(Math.cos(a)).addScaledVector(away, Math.sin(a)); sweep(c.m('tuft'), [e, e.clone().addScaledVector(d, 0.014).addScaledVector(Y, 0.014), e.clone().addScaledVector(d, 0.022).addScaledVector(Y, 0.042)], (f) => 0.0085 * (1 - 0.7 * f), chest, { cols: 5, caps: true }); }
  },
});

registerPart({
  id: 'gourdharp',
  slot: 'back',
  ...filed('medieval-modern africa'),
  label: 'Gourd harp',
  about: 'Half a great gourd covered with cowhide and nailed round with brass studs, a long neck of polished wood through it with rings of plaited hide for tuning, two hand posts, a tall notched bridge and twenty-one strings: on it hang the names of forty generations of kings, and it takes most of a night to play them.',
  walks: ['performer', 'learned', 'traveller'],
  channels: { main: { label: 'Gourd', color: '#a8652c', kind: 'plastic' }, face: { label: 'Cowhide', color: '#e6d5ae', kind: 'leather' }, wood: { label: 'Neck & posts', color: '#4a2c1a', kind: 'plastic' }, stud: { label: 'Studs', color: BRASS, kind: 'metal' }, ring: { label: 'Tuning rings', color: '#c99a5a', kind: 'leather' }, string: { label: 'Strings', color: '#efe8d8' }, strap: { label: 'Strap', color: '#7a3426', kind: 'leather' } },
  build(c) {
    const chest = c.rigid('Chest'), s = 1.02 * Math.min(1.1, backScale(c)), R = 0.145;
    baldric(c, 'strap', 'stud', 0.017);
    // the gourd's round side lies against the back
    const M = slung(c, 0.02, -0.06, 0).multiply(xf([0, 0, -0.06 * s], [0, 180 * DEG, 0])).multiply(xf([0, -0.04, 0], [0, 0, 22 * DEG], s)), P = (x: number, y: number, z = 0) => new Vector3(x, y, z).applyMatrix4(M), out = new Vector3(0, 0, 1).transformDirection(M), rt = new Vector3(1, 0, 0).transformDirection(M);
    const B = M.clone().multiply(xf([0, -0.06, 0.012], [90 * DEG, 0, 0]));
    lathe(c.m('main'), [[0, -0.085], [R * 0.5, -0.078], [R * 0.82, -0.05], [R * 0.97, -0.018], [R, 0]], B, chest, { cols: 28 });
    lathe(c.m('face'), [[R * 1.002, -0.026], [R * 1.012, -0.004], [R * 0.97, 0.006], [R * 0.6, 0.01], [0, 0.011]], B, chest, { cols: 28 });
    for (let i = 0; i < 20; i++) { if (c.ragged && c.rand(i) < 0.25) continue; const a = (i / 20) * TAU; ball(c.m('stud'), facing(P(Math.cos(a) * R * 0.9, -0.06 + Math.sin(a) * R * 0.9, 0.0205), out, [0.0062 * s, 0.0062 * s, 0.003]), chest, { rows: 3, cols: 7 }); }
    // the sound hole
    ball(c.m('wood'), facing(P(R * 0.52, -0.012, 0.0205), out, [0.0175 * s, 0.0175 * s, 0.0016]), chest, { rows: 2, cols: 12 });
    // the neck, the two posts and the bar
    sweep(c.m('wood'), [P(0, -0.24, 0.004), P(0, -0.06, 0.0), P(0, 0.18, 0.012), P(0, 0.42, 0.034), P(0, c.torn ? 0.44 : 0.52, 0.05)], (f) => (0.0125 - 0.002 * f) * s, chest, { cols: 9, caps: true });
    for (const e of [1, -1]) sweep(c.m('wood'), [P(e * 0.06, -0.19, 0.027), P(e * 0.062, 0.075, 0.03)], 0.0068 * s, chest, { cols: 7, caps: true });
    sweep(c.m('wood'), [P(-0.092, 0.012, 0.0245), P(0.092, 0.012, 0.0245)], 0.0056 * s, chest, { cols: 7, caps: true });
    // the bridge, the rings and the strings between them
    sweep(c.m('wood'), [P(0, -0.075, 0.022), P(0, -0.075, 0.082)], (): [number, number] => [0.0145 * s, 0.0036 * s], chest, { cols: 6, caps: true, up: rt });
    const N = 8;
    for (let i = 0; i < N; i++) {
      const y = 0.15 + i * 0.042, z = 0.01 + 0.075 * Math.pow(Math.max(0, y) / 0.52, 1.7) * 0.66;
      sweep(c.m('ring'), spread(0, TAU * (9 / 10), 10).map((a) => P(Math.cos(a) * 0.0138, y, z + Math.sin(a) * 0.0138)), 0.0042 * s, chest, { closed: true, cols: 5 });
      if (c.ragged && i % 3 === 1) continue;
      for (const e of [1, -1]) sweep(c.m('string'), [P(e * 0.011, y, z + 0.008), P(e * 0.0135, -0.075, 0.034 + i * 0.0058), P(e * 0.004, -0.215, 0.018)], 0.0011 * s, chest, { cols: 3 });
    }
  },
});

/** Kingdoms south of the desert. (The Marketwoman, the Marketqueen and the Elder are in `nations.ts`.) */
export const AFRICA_PRESETS: Record<string, FlexoidConfig> = {
  // the horse wears the same, and is said to be the better dressed
  Quiltrider: {
    features: 'square',
    build: 'athletic',
    body: { height: 1.84, shoulders: 1.06 },
    colors: { skin: '#4a2e1f', hair: '#120d0b', eyes: '#24170f' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'buzz', beard: 'goatee', hat: 'quilthelm', top: 'quiltarmour', bottom: 'drawbreeches', boots: 'softboots' },
  },
  // has seventeen lions and one scar, and tells you about the scar
  Lionhunter: {
    features: 'lean',
    age: 'adult',
    build: 'average',
    body: { height: 1.78 },
    colors: { skin: '#56361f', hair: '#1a1512', eyes: '#24170f' },
    face: { brows: 'soft', eyes: 'narrow', mouth: 'smile', stubble: 'light', lines: 'light' },
    parts: { hair: 'buzz', top: 'charmshirt', bottom: 'drawbreeches', boots: 'hidesandals', back: 'hideshield', hip: 'gourdflask', neck: 'toothnecklace' },
  },
  // knows what your great-grandfather promised, and to whom
  Harpkeeper: {
    features: 'long',
    age: 'elder',
    build: 'slight',
    body: { height: 1.74 },
    colors: { skin: '#5e3c28', hair: '#d8d2c6', eyes: '#2a1c12' },
    face: { brows: 'soft', mouth: 'smile', lines: 'heavy' },
    parts: { hair: 'buzz', beard: 'goatee', hat: 'roundcap', top: { id: 'widegown', colors: { main: '#e9e2cf', trim: '#b8862f', thread: '#b8862f' } }, bottom: 'drawbreeches', boots: 'hidesandals', back: 'gourdharp' },
  },
  // nobody has seen the face; somebody once saw the feet and was made a duke to say nothing
  Veiledking: {
    features: 'even',
    age: 'adult',
    build: 'heavy',
    body: { height: 1.79 },
    colors: { skin: '#46291b', hair: '#120d0b', eyes: '#24170f' },
    face: { brows: 'thick', mouth: 'neutral' },
    parts: { hair: 'buzz', hat: 'beadcrown', top: { id: 'wraprobe', colors: { main: '#a5342a' } }, bottom: 'drawbreeches', boots: { id: 'softboots', colors: { main: '#1f4f8a', green: '#b5302a' } }, neck: 'beadcollar', arms: 'bangles' },
  },
};
