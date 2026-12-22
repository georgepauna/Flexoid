import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import type { Skin } from '../core/bones';
import { DEG, lerp, noise1, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { Ctx, registerPart } from './types';
import { BACK, band, FRONT, HIP_LENGTH, INK, LAYER, near, OWN_THIGH, piping, ridge, skinAt, skirt, skirtLines, SkirtOpts, spread, strokes, topEase, topLayer, torsoEase, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bustLines, Fit, fitted, fittedSleeves, Line, neckline, rims, strapLine, torsoCover, vneck } from './tops';
import { BootSpec, footEdge, seam, shoe, sole as bootSole, strap } from './boots';
import { bandFrame, gapOf, hoop, lineOf } from './hats';
import { curtain, hairOffsetAt, onHead } from './hair';
import { armGap, on, shinGap } from './gear';
import { armGapH, hanger, hipHang, hung, onSkirt, overSkirts } from './historic';
import { backScale, baldric, slung } from './back';
import { capeSkin, cloak } from './capes';
import { feather } from './americas';
import { cowrie } from './africa';
import { filed } from './worlds';

/**
 * The south seas: the islands and their harbours, from the spice ports to the last atoll. Nothing here was woven of
 * wool. Bark is beaten into cloth and stamped with patterns, palm leaf and fibre are plaited into armour, sandals and
 * sails, and what a chief wears comes from birds, whales and the reef. (The wrapped cloth, the conical hat and the tooth
 * necklace are older parts; the skirt of fibres and the garland are shared with their neighbours.)
 */

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const BARK = { label: 'Bark cloth', color: '#d8bf94' } as const, STAMP = { label: 'Stamped pattern', color: '#6e3a22' } as const, BLACK = { label: 'Black pattern', color: '#2a1d16' } as const, LEAF = '#5f8a3c', PEARL = '#ece4d6';
const _p = new Vector3(), _n = new Vector3();

/** Bark cloth stamped in panels: every other one filled, a lozenge in it, two bars across the ones between. */
function stamped(c: Ctx, shape: SkirtOpts, cols: number, rows: [number, number][], turn = 0): void {
  for (const [r, [v0, v1]] of rows.entries()) for (let i = 0; i < cols; i++) {
    if (c.ragged && c.rand(r * 31 + i) < (c.torn ? 0.3 : 0.14)) continue;
    const a = FRONT + ((i + 0.5 + turn) / cols) * TAU, w = (TAU / cols) * 0.46, h = v1 - v0, box = (ch: string, k0: number, k1: number, x: number, e: number) => skirt(c, ch, { ...shape, sewn: undefined, theta: [a - w * x, a + w * x], range: [v0 + h * k0, v0 + h * k1], extra: (shape.extra ?? 0) + e, lip: 0, cols: 3 });
    if ((i + r) % 2) { box('stamp', 0.03, 0.97, 1, 0.001); const S = 5; for (let k = 0; k < S; k++) box('main', lerp(0.16, 0.84, k / S), lerp(0.16, 0.84, (k + 1) / S), 0.82 * (1 - Math.abs((2 * (k + 0.5)) / S - 1)), 0.0019); }
    else for (const k of [0.22, 0.5, 0.78]) box('dark', k - 0.055, k + 0.055, 0.86, 0.001);
  }
}

registerPart({
  id: 'barkwrap',
  slot: 'top',
  ...filed('medieval-steam southseas'),
  label: 'Wrapped bark cloth',
  about: 'A sheet of bark beaten thin and soft and stamped in panels of brown and black, wound round the body under the arms with its upper edge rolled over, to below the knee, a sash of plaited fibre at the waist: it rustles when new, is worn to every feast, and is not washed, because it is paper.',
  walks: ['townsfolk', 'gentry', 'performer', 'labourer', 'learned', 'traveller'],
  frame: 'feminine',
  tags: ['skirted', 'lowneck'],
  channels: { main: BARK, stamp: STAMP, dark: BLACK, sash: { label: 'Plaited sash', color: '#c9a45a', kind: 'straw' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top + 0.002, waist = t.m('waist', -0.02), fit: Fit = () => O, line: Line = (th) => t.m('chest', 0.06 - 0.01 * near(th, FRONT, 0.5) - 0.012 * near(th, BACK, 1.2));
    underBriefs(c, 'main');
    bodice(c, 'main', waist, line, O);
    c.loft('main', t, { from: (th) => line(th) - 0.017 / L, to: (th) => line(th) + 0.007 / L, steps: 5, cols: 48, tear: false, offset: (k) => O + 0.001 + 0.0085 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    bustLines(c, 'ink', fit, {});
    // panels on the body too
    for (let i = 0; i < 8; i++) { const a = FRONT + ((i + 0.5) / 8) * TAU, w = TAU / 16.5, lo = waist + 0.03 / L, hi = line(a) - 0.024 / L; if (i % 2) for (const f of [0.18, 0.5, 0.82]) ridge(c, 'dark', t, lerp(lo, hi, f) - 0.006 / L, lerp(lo, hi, f) + 0.006 / L, a, w * 0.86, () => O + 0.0006, 0.0006, 2); else ridge(c, 'stamp', t, lo, hi, a, w * 0.92, () => O + 0.0006, 0.0006, 12); }
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.56 : 0.38, offset: O, flare: 0.12, pleats: 5, pleatDepth: 0.006, cols: 64, clear: 0.02, seat: 0.07, rows: 18, bloom: 0.004, ...OWN_THIGH };
    skirt(c, 'main', shape);
    stamped(c, shape, 10, [[0.1, 0.36], [0.38, 0.64], [0.66, 0.92]]);
    if (!c.ragged) skirt(c, 'dark', { ...shape, range: [0.945, 0.985], extra: 0.001, lip: 0 });
    // the sash, plaited, tied at the side
    for (const s of [0, 1, 2]) piping(c, 'sash', t, (f) => [waist + (0.009 * Math.sin(f * TAU * 13 + (s * TAU) / 3)) / L, f * TAU], (th) => O + 0.006 + 0.0025 * Math.cos(th * 13 + (s * TAU) / 3), 0.0066, 80, 5);
    const k = on(t, waist, FRONT + 0.9, O + 0.012), hips = c.rigid('Hips');
    ball(c.m('sash'), facing(k.p, k.n, [0.018, 0.015, 0.012]), hips, { rows: 5, cols: 9 });
    if (!c.torn) for (const [da, len] of [[0.07, 0.15], [-0.05, 0.2]]) sweep(c.m('sash'), [k.p, onSkirt(c, shape, FRONT + 0.9 + da, k.p.y - len * 0.5, 0.01).p, onSkirt(c, shape, FRONT + 0.9 + da * 1.6, k.p.y - len, 0.009).p], (f) => 0.0062 + 0.003 * smoothstep(0.8, 1, f), hips, { cols: 6, caps: true });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.02), c.t.torso.m('chest', 0.03)), ...underBriefsCovers(c)],
});

registerPart({
  id: 'fibrearmour',
  slot: 'top',
  ...filed('medieval-steam southseas'),
  label: 'Plaited fibre armour',
  about: 'A cuirass as thick as a doormat, plaited of coconut fibre with lozenges of hair worked into it, over a netted shirt of the same cord to the wrists; behind the head stands a high stiff board of plaiting, because on these islands your own side throws stones from the back.',
  walks: ['guard'],
  tags: ['outer', 'skirted', 'longsleeve', 'thicksleeves'],
  channels: { main: { label: 'Coconut fibre', color: '#a8794a', kind: 'straw' }, net: { label: 'Netted shirt', color: '#8a6238', kind: 'knit' }, hair: { label: 'Hair pattern', color: '#2a1d16', kind: 'felt' }, trim: { label: 'Bound edges', color: '#6a4526', kind: 'braid' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, S = LAYER.top + 0.001, O = LAYER.outer + 0.012, waist = t.m('waist', -0.02), nk = neckline(c, 0.004), line = strapLine(c, 0.108, 0.035, 0.02, 1, 0.055), fit: Fit = () => O;
    underBriefs(c, 'net');
    bodice(c, 'net', waist, nk, S);
    const end = arm.m('wrist', -0.01), sl = fitted(c, S, { tight: 0.003, slack: 0.004 });
    fittedSleeves(c, 'net', end, sl, { neck: nk });
    c.sides((side) => { const tube = c.tube('arm', side); for (const y of spread(arm.m('bicep', -0.02), end - 0.03 / AL, 7)) piping(c, 'trim', tube, (f) => { const i = Math.round(f * 14); return [y + ((i % 2 ? 0.011 : -0.011) / AL), (i / 14) * TAU]; }, (th, tt) => sl(th, tt) + 0.0004, 0.0019, 14, 4); band(c, 'trim', tube, end - 0.014 / AL, end + 0.002 / AL, sl(0, end), 0.003); });
    // the cuirass
    bodice(c, 'main', waist, line, O);
    rims(c, 'trim', line.cut!, fit, 0.0056);
    piping(c, 'trim', t, (f) => [line.cut!.neck(f * TAU), f * TAU], O, 0.0056, 48, 5);
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.05 : 0.12), offset: O, flare: 0.1, cols: 52, ...HIP_LENGTH, bloom: 0.004, rows: 8 };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.93, 1], extra: 0.0026, lip: 0.005 });
    // lozenges of hair: pairs of zigzags that meet
    const N = 12, top = t.m('chest', -0.045), rowsN = 3;
    for (let r = 0; r < rowsN; r++) for (const s of [1, -1]) {
      if (c.ragged && c.rand(r * 2 + (s > 0 ? 1 : 0)) < (c.torn ? 0.4 : 0.16)) continue;
      const mid = lerp(waist + 0.03 / L, top, r / (rowsN - 1)), amp = ((top - waist - 0.03 / L) / (rowsN - 1)) * 0.46;
      piping(c, 'hair', t, (f) => { const i = Math.round(f * N * 2); return [mid + s * (i % 2 ? amp : 0.004 / L), FRONT + (i / (N * 2)) * TAU]; }, O + 0.0006, 0.0034, N * 2, 5);
    }
    for (const mid of [FRONT, BACK]) for (const x of [-0.42, 0, 0.42]) piping(c, 'hair', t, (f) => { const q = f * TAU; return [t.m('chest', 0.012) + (0.03 * Math.sin(q)) / L, mid + x + 0.15 * Math.cos(q)]; }, O + 0.0006, 0.0034, 4, 5);
    // the board behind the head: from shoulder to shoulder, to the height of the ears, a hand's breadth off
    if (c.torn) return;
    const chest = c.rigid('Chest'), d = c.d, hs = d.hs, y0 = d.shoulderY - 0.02; t.surf(t.tOf(y0), BACK, _p, _n);
    const y1 = c.t.head.sOf(c.t.head.m('chin')) + (c.ragged ? 0.05 : 0.105) * hs, z0 = _p.z - O - 0.004, z1 = Math.min(z0 - 0.02, d.headZ - 0.155 * hs), W = 0.145;
    const at = (u: number, v: number, e: number, q: Vector3) => { const x = u * 2 - 1, w = W * (1 - 0.1 * v), h = v * (1 - 0.12 * Math.pow(Math.abs(x), 3)); return q.set(x * w, lerp(y0, y1, h), lerp(z0, z1, Math.pow(h, 0.8)) + 0.05 * x * x + e); };
    for (const e of [0.0075, -0.0075]) sheet(c.m('main'), 8, 12, (u, v, q) => void at(u, v, e, q), () => chest, e > 0 ? Z : new Vector3(0, 0, -1));
    const rim: Vector3[] = []; for (let i = 0; i <= 5; i++) rim.push(at(0, i / 5, 0, new Vector3())); for (let i = 1; i < 10; i++) rim.push(at(i / 10, 1, 0, new Vector3())); for (let i = 5; i >= 0; i--) rim.push(at(1, i / 5, 0, new Vector3()));
    sweep(c.m('trim'), rim, 0.0098, chest, { cols: 7, caps: true });
    for (const v of [0.42, 0.7]) sweep(c.m('hair'), spread(0, 12, 13).map((i) => at(0.06 + 0.88 * (i / 12), v + (i % 2 ? 0.1 : -0.02), -0.009, new Vector3())), 0.0036, chest, { cols: 5 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.02), c.t.torso.m('collar', -0.03)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.01))],
});

registerPart({
  id: 'barkponcho',
  slot: 'top',
  ...filed('medieval-steam southseas'),
  label: 'Bark-cloth poncho',
  about: 'A long strip of bark cloth with a hole for the head, hanging to the thigh before and behind and tied under the arms with cords, a fringe cut along the hem and leaves and stars stamped down the front in brown and black: to dance in, to paddle in, to be married in, and good for about ten rains.',
  walks: ['rogue', 'performer', 'traveller', 'learned', 'townsfolk', 'labourer', 'gentry', 'guard'],
  tags: ['outer', 'skirted', 'sleeveless', 'ease'],
  channels: { main: BARK, stamp: STAMP, dark: BLACK, cord: { label: 'Cords', color: '#c9a45a', kind: 'straw' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top + 0.002, ease = torsoEase(c), fit: Fit = (th, tt) => O + ease(th, tt), waist = t.m('waist', -0.02), line = strapLine(c, 0.13, 0.02, 0.0, 1, 0.075), slit = 0.24;
    underBriefs(c, 'main');
    bodice(c, 'main', waist, line, (_k, th, tt) => fit(th, tt));
    rims(c, 'cord', line.cut!, fit, 0.0034);
    piping(c, 'cord', t, (f) => [line.cut!.neck(f * TAU), f * TAU], fit, 0.0036, 48, 5);
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.16 : 0.32), offset: O + 0.004, flare: 0.17, cols: 44, ...HIP_LENGTH, clear: 0.034, seat: 0.075, bloom: 0.012, rows: 12 }, panel = (mid: number): SkirtOpts => ({ ...shape, theta: [mid - Math.PI / 2 + slit * 0.5, mid + Math.PI / 2 - slit * 0.5], cols: 24 });
    for (const [j, mid] of [FRONT, BACK].entries()) {
      const p = panel(mid);
      skirt(c, 'main', { ...p, hemFn: (th) => 0.03 * Math.abs((((th * 30) / Math.PI + 60) % 1) * 2 - 1) });
      if (c.torn && j) continue;
      skirt(c, 'dark', { ...p, range: [0.76, 0.8], extra: 0.0012, lip: 0 }); skirt(c, 'dark', { ...p, range: [0.05, 0.08], extra: 0.0012, lip: 0 });
      // triangles between the two lines
      const n = 8, a0 = p.theta![0], a1 = p.theta![1]; for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) { const a = lerp(a0, a1, (i + 0.5) / n), w = ((a1 - a0) / n) * 0.46 * ((k + 0.5) / 6); skirt(c, i % 2 ? 'stamp' : 'dark', { ...p, theta: [a - w, a + w], range: [lerp(0.5, 0.74, k / 6), lerp(0.5, 0.74, (k + 1) / 6)], extra: 0.0012, lip: 0, cols: 2 }); }
    }
    // stars and leaves down the front and the back
    const star = (y: number, a: number, r: number, ch: string) => { const q = on(t, y, a, fit(a, y) + 0.001), m = facing(q.p, q.n), s = skinAt(t, y), V = (x: number, z: number) => new Vector3(x, z, 0.0004).applyMatrix4(m); for (let i = 0; i < 4; i++) { const b = (i / 4) * TAU + TAU / 8, u = new Vector3(-Math.sin(b), Math.cos(b), 0).transformDirection(m); sweep(c.m(ch), [V(0.003 * Math.cos(b), 0.003 * Math.sin(b)), V(r * 0.5 * Math.cos(b), r * 0.5 * Math.sin(b)), V(r * Math.cos(b), r * Math.sin(b))], (f): [number, number] => [0.0014 + 0.0085 * Math.sin(Math.PI * Math.min(0.97, f)), 0.0009], s, { cols: 5, caps: true, up: u }); } };
    for (const mid of [FRONT, BACK]) for (let r = 0; r < 3; r++) for (const x of [-0.36, 0.36]) { if (c.ragged && c.rand(r * 7 + (x > 0 ? 3 : 0) + mid) < 0.2) continue; star(lerp(waist + 0.05 / L, t.m('chest', 0.0), r / 2), mid + x * (r === 2 ? 0.9 : 1), 0.031, r % 2 ? 'dark' : 'stamp'); }
    for (const mid of [FRONT, BACK]) ridge(c, 'stamp', t, waist + 0.01 / L, line.cut!.neck(mid) - 0.03 / L, mid, 0.05, (_k, th, tt) => fit(th, tt) + 0.0008, 0.0006, 16);
    bustLines(c, 'ink', fit, { under: false });
    // a belt of cord, twice round
    for (const h of [0.004, -0.008]) piping(c, 'cord', t, (f) => [waist + (h + 0.0016 * Math.sin(f * TAU * 20)) / L, f * TAU], (th, tt) => fit(th, tt) + 0.0036, 0.0048, 60, 5);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.02), c.t.torso.m('chest', 0.0)), ...underBriefsCovers(c)],
});

registerPart({
  id: 'pinnedjacket',
  slot: 'top',
  ...filed('renaissance-machine southseas'),
  label: 'Fitted jacket with three brooches',
  about: 'A jacket of thin cotton cut close to the body, narrow in the sleeve and longer to a point at the front, worked with flowers along every edge and held together not by buttons but by three brooches on a chain, over a cloth wound round the breast: the harbour towns, the pepper trade, a lady who owns ships.',
  walks: ['gentry', 'townsfolk', 'performer', 'learned', 'traveller'],
  frame: 'feminine',
  tags: ['outer', 'skirted', 'longsleeve', 'fitted'],
  channels: { main: { label: 'Cotton', color: '#e9e0cf' }, trim: { label: 'Worked edge', color: '#c8485f', kind: 'braid' }, leaf: { label: 'Worked leaves', color: '#3f7a5a' }, under: { label: 'Breast cloth', color: '#7a2f4a' }, metal: { label: 'Brooches', color: '#d9ad4a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, S = LAYER.top - 0.003, O = LAYER.top + 0.003, waist = t.m('waist', -0.015), fit: Fit = () => O, neck = vneck(c, 0.17, 0.62), line: Line = (th) => t.m('chest', 0.05 - 0.008 * near(th, FRONT, 0.5));
    underBriefs(c, 'under');
    bodice(c, 'under', waist, line, S);
    bodice(c, 'main', waist, neck, O);
    bustLines(c, 'ink', fit, {});
    // the edge, a band of flowers, runs round the neck and down the front
    c.loft('trim', t, { from: (th) => neck(th) - 0.021 / L, to: (th) => neck(th) + 0.001 / L, steps: 3, cols: 60, tear: false, offset: (k) => O + 0.0012 + 0.0014 * Math.sin(Math.PI * k) });
    const low = neck(FRONT) - 0.012 / L; ridge(c, 'trim', t, waist, low, FRONT, 0.085, () => O + 0.0012, 0.0014, 14);
    strokes(c, 'ink', t, O + 0.003, [[waist, low, FRONT, FRONT]], { taper: false, width: 0.0018 });
    const end = arm.m('wrist', -0.02), sl = fitted(c, O - 0.001, { tight: 0.001, slack: 0.003, folds: 0.002 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    c.sides((side) => { const tube = c.tube('arm', side); band(c, 'trim', tube, end - 0.034 / AL, end + 0.002 / AL, sl(0, end) + 0.0002, 0.002); });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.02 : 0.05), offset: O, flare: 0.1, cols: 52, ...HIP_LENGTH, bloom: 0.005, rows: 10, hemFn: (th) => -0.085 * Math.pow(near(th, FRONT, 0.85), 1.6) };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.86, 0.99], extra: 0.0014, lip: 0 });
    skirt(c, 'trim', { ...shape, theta: [FRONT - 0.075, FRONT + 0.075], range: [0, 0.99], extra: 0.0013, lip: 0, cols: 3 });
    // sprigs on the breast and down each side of the front
    for (const [y, x] of [[0.0, 0.34], [-0.055, 0.4], [-0.105, 0.34]]) for (const s of [1, -1]) { if (c.ragged && y < -0.08) continue; const yy = t.m('chest', y - 0.02), q = on(t, yy, FRONT + s * x, O + 0.0012), sk = skinAt(t, yy), u = new Vector3().crossVectors(Y, q.n).normalize(); ball(c.m('trim'), facing(q.p, q.n, [0.0078, 0.0078, 0.002]), sk, { rows: 2, cols: 7 }); for (const e of [1, -1]) sweep(c.m('leaf'), [q.p.clone().addScaledVector(Y, -0.006), q.p.clone().addScaledVector(Y, -0.014).addScaledVector(u, e * 0.008), q.p.clone().addScaledVector(Y, -0.017).addScaledVector(u, e * 0.016)], (f): [number, number] => [0.0036 * Math.sin(Math.PI * lerp(0.2, 0.95, f)), 0.0012], sk, { cols: 5, caps: true, up: Y }); }
    // the brooches and their chain
    const ys = [low - 0.004 / L, lerp(low, waist, 0.42), lerp(low, waist, 0.86)];
    for (const [i, y] of ys.entries()) { if (c.torn && i) continue; const q = on(t, y, FRONT, O + 0.0045), sk = skinAt(t, y); ball(c.m('metal'), facing(q.p, q.n, [0.0155, 0.0155, 0.0036]), sk, { rows: 4, cols: 12 }); ball(c.m('trim'), facing(q.p.clone().addScaledVector(q.n, 0.0026), q.n, [0.007, 0.007, 0.004]), sk, { rows: 4, cols: 9 }); if (i < 2 && !c.ragged) piping(c, 'metal', t, (f) => [lerp(y, ys[i + 1], f), FRONT + 0.1 * Math.sin(Math.PI * f)], O + 0.004, 0.0024, 10, 5); }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.015), c.t.torso.m('chest', 0.03)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.02))],
});

// ---- legs and feet --------------------------------------------------------------------------------

registerPart({
  id: 'barkkilt',
  slot: 'bottom',
  ...filed('medieval-steam southseas'),
  label: 'Bark-cloth kilt',
  about: 'A sheet of stamped bark cloth folded round the hips to the knee, a second folded narrow and wound over it as thick as an arm, and one corner hanging down in front: chiefs, fishermen and everybody in between, by the number of layers.',
  walks: ['labourer', 'guard', 'rogue', 'gentry', 'performer', 'townsfolk', 'traveller', 'learned'],
  channels: { main: BARK, stamp: STAMP, dark: BLACK, roll: { label: 'Wound cloth', color: '#b8623a' }, ink: INK },
  build(c) {
    // (under a top with a skirt it hangs straight and is wound thin, and the corner would only come through)
    const t = c.t.torso, L = t.length, B = LAYER.bottom + 0.002, top = t.m('belt', 0.05), worn = c.skirts.filter((h) => h.slot === 'top').reduce((y, h) => Math.min(y, h.shape.hem), 9), under = worn < c.d.hipY - 0.2, thin = worn < 9 ? 0.3 : 1;
    underBriefs(c, 'main');
    const shape: SkirtOpts = { top: t.sOf(top), hem: c.torn ? 0.62 : 0.49, offset: B, flare: under ? 0.06 : 0.17, pleats: 6, pleatDepth: 0.008, cols: 60, clear: 0.022, seat: 0.07, rows: 14, bloom: 0.006, ...OWN_THIGH };
    skirt(c, 'main', shape);
    stamped(c, shape, 9, [[0.2, 0.52], [0.56, 0.88]], 0.5);
    skirt(c, 'dark', { ...shape, range: [0.925, 0.97], extra: 0.001, lip: 0 });
    // the corner in front, on the kilt's own lines
    if (!under) skirt(c, 'roll', { ...shape, theta: [FRONT - 0.3, FRONT + 0.22], range: [0, 0.7], extra: 0.006, lip: 0.004, cols: 8 });
    if (!under) skirt(c, 'dark', { ...shape, theta: [FRONT - 0.3, FRONT + 0.22], range: [0.62, 0.665], extra: 0.0072, lip: 0, cols: 8 });
    // the wound cloth
    const lo = top - 0.045 / L, hi = top + 0.016 / L, over = (k: number) => B + 0.002 + 0.0165 * thin * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.6);
    c.loft('roll', t, { from: lo, to: hi, steps: 7, cols: 48, offset: (k, th) => over(k) + 0.0016 * Math.sin(th * 3 + k * 7) });
    for (const [f0, f1, a0, a1] of [[0.3, 0.44, 0.3, 2.9], [0.66, 0.5, 1.2, 3.9], [0.36, 0.54, 3.5, 6.2], [0.74, 0.62, 4.4, 6.9]]) strokes(c, 'ink', t, (_a, tt) => over((tt - lo) / (hi - lo)) + 0.002, [[lerp(lo, hi, f0), lerp(lo, hi, f1), a0, a1]], { width: 0.0022, n: 16 });
  },
  covers: underBriefsCovers,
});

registerPart({
  id: 'leafskirt',
  slot: 'bottom',
  ...filed('prehistoric | medieval-steam southseas'),
  label: 'Skirt of green leaves',
  about: 'Long leaves picked this morning, split, wilted over a fire until they are soft and knotted side by side onto a cord, two rows of them, green over yellow: for a dance, a visit, a harvest. It lasts a day. There are more leaves.',
  walks: ['performer', 'labourer', 'townsfolk', 'rogue', 'traveller'],
  channels: { main: { label: 'Green leaves', color: LEAF }, second: { label: 'Yellow leaves', color: '#b9a83f' }, cord: { label: 'Cord', color: '#8a6238', kind: 'straw' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, B = LAYER.bottom + 0.002, top = t.m('belt', 0.03), n = 20;
    underBriefs(c, 'main');
    const tooth = (th: number) => { const x = Math.abs((((th * n) / TAU + 40) % 1) * 2 - 1); return 0.1 * Math.pow(x, 1.7) * (c.ragged ? 1.5 : 1) + 0.02 * noise1(th * 7); };
    const shape: SkirtOpts = { top: t.sOf(top), hem: c.torn ? 0.64 : 0.49, offset: B, flare: 0.24, pleats: n, pleatDepth: 0.009, cols: 120, clear: 0.022, seat: 0.07, rows: 14, bloom: 0.01, ...OWN_THIGH, whole: true, hemFn: tooth, lip: 0 };
    skirt(c, 'second', shape);
    skirtLines(c, 'ink', shape, spread(0, n - 1, n).map((i) => ((i + 0.5) / n) * TAU).filter((a) => !near(a, FRONT, 0.1) && !near(a, BACK, 0.1)), [0.4, 0.8], 0.004);
    // the upper row: broad to two thirds of the way and then to a point
    const over: SkirtOpts = { ...shape, hemFn: undefined, extra: 0.007, lip: 0 }, half = TAU / n / 2;
    for (let i = 0; i < n; i++) {
      if (c.ragged && c.rand(i) < (c.torn ? 0.45 : 0.18)) continue;
      const a = (i / n) * TAU, len = 0.62 + 0.05 * noise1(i * 2.7), S = 6;
      skirt(c, 'main', { ...over, theta: [a - half * 0.97, a + half * 0.97], range: [0, len * 0.55], cols: 3 });
      for (let k = 0; k < S; k++) { const w = half * 0.97 * Math.sqrt(1 - Math.pow((k + 0.6) / S, 2)); skirt(c, 'main', { ...over, theta: [a - w, a + w], range: [len * lerp(0.55, 1, k / S), len * lerp(0.55, 1, (k + 1) / S)], cols: 2 }); }
      if (i % 2 === 0) skirtLines(c, 'ink', over, [a], [0.1, len * 0.86], 0.0036);
    }
    for (const s of [0, 1]) piping(c, 'cord', t, (f) => [top + (0.004 * Math.sin(f * TAU * 22 + s * Math.PI)) / L, f * TAU], (th) => B + 0.0125 + 0.003 * Math.cos(th * 22 + s * Math.PI), 0.0056, 88, 5);
  },
  covers: underBriefsCovers,
});

const CORD: BootSpec = { off: 0.0024, top: 0, sole: 0.013, margin: 0.004, toe: 'round', crisp: 0.24 };
registerPart({
  id: 'cordsandals',
  slot: 'boots',
  ...filed('prehistoric-ancient | medieval-steam southseas'),
  label: 'Plaited sandals',
  about: 'Soles plaited of palm fibre as thick as a finger, a cord up between the toes and out to both sides, another round the heel and twice round the ankle: for the reef and for hot black rock. On sand nobody bothers.',
  walks: ['labourer', 'traveller', 'guard', 'rogue', 'townsfolk', 'performer', 'learned', 'gentry'],
  channels: { main: { label: 'Cord', color: '#8a6238', kind: 'straw' }, sole: { label: 'Plaited sole', color: '#c9a45a', kind: 'straw' } },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, CORD), { foot, leg } = sh, H = CORD.sole, hb = c.rigid(sh.footBone), tb = c.rigid(side === 'L' ? 'LeftToes' : 'RightToes'), k = sh.ft;
      bootSole(sh, 'sole');
      const at = (z: number, a: number, e = 0.003) => { foot.surf(sh.fz(z), a * DEG, _p, _n); return _p.clone().addScaledVector(_n, e); }, inner = sgn > 0 ? 180 : 0, toe = sgn > 0 ? 180 - 63 : 63;
      const post = at(0.1285, toe, 0.0036);
      sweep(c.m('main'), [new Vector3(post.x, H - 0.003, post.z), post], 0.0042 * k, tb, { cols: 6, caps: true });
      // out from between the toes to either side of the foot
      for (const e of [1, -1]) { const out = e > 0 ? 14 : 166; seam(sh, 'main', (f) => [sh.fz(lerp(0.127, 0.052, f)), lerp(toe, out, Math.pow(f, 1.25)) * DEG], 0.0026, 0.0044 * k, 14); }
      seam(sh, 'main', (f) => [sh.fz(0.066 + 0.008 * Math.sin(Math.PI * f)), lerp(12, 168, f) * DEG], 0.0026, 0.0042 * k, 12);
      ball(c.m('main'), facing(at(0.074, 90, 0.006), _n.clone(), [0.0085 * k, 0.0085 * k, 0.005]), hb, { rows: 4, cols: 8 });
      if (c.torn && sgn > 0) return;
      const centre = new Vector3(c.d.hipX * sgn, 0.046, -0.004 * k), pts: Vector3[] = [at(0.054, sgn > 0 ? 20 : 160)];
      for (let i = 0; i <= 12; i++) { const a = lerp(-26, 206, i / 12) * DEG, dir = new Vector3(Math.cos(a) * sgn, 0, -Math.sin(a)); pts.push(footEdge(sh, centre, dir, new Vector3()).addScaledVector(dir, 0.0018)); }
      pts.push(at(0.054, inner === 180 ? 160 : 20));
      strap(c.m('main'), pts, hb, 0.0045, 0.0018, Y);
      for (const h of [0.012, 0.0215]) piping(c, 'main', c.tube('leg', side), (f) => [leg.m('ankle', -h - 0.004 * Math.sin(f * TAU)), f * TAU], 0.003, 0.0042, 28, 6);
    });
  },
});

// ---- on the head -----------------------------------------------------------------------------------

/** A flower: five petals round a heart. */
function flower(c: Ctx, petal: string, heart: string, p: Vector3, n: Vector3, r: number, s: Skin, turn = 0): void {
  const m = facing(p, n);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + turn, q = new Vector3(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.12).applyMatrix4(m), out = new Vector3(Math.cos(a) * -0.4, Math.sin(a) * -0.4, 1).transformDirection(m); ball(c.m(petal), facing(q, out, [r * 0.42, r * 0.42, r * 0.16]), s, { rows: 3, cols: 7 }); }
  ball(c.m(heart), facing(p.clone().addScaledVector(n, r * 0.2), n, [r * 0.24, r * 0.24, r * 0.24]), s, { rows: 4, cols: 7 });
}

registerPart({
  id: 'flowerwreath',
  slot: 'hat',
  ...filed('prehistoric-ancient medieval-modern southseas'),
  label: 'Wreath of flowers and leaves',
  about: 'White and red flowers and glossy leaves bound onto a vine to fit the head, and one flower larger than the rest over the ear, on the side that says whether anybody need trouble to ask.',
  walks: ['performer', 'townsfolk', 'gentry', 'labourer', 'traveller', 'learned'],
  channels: { main: { label: 'White flowers', color: '#f3ede0' }, second: { label: 'Red flowers', color: '#cf3a48' }, heart: { label: 'Hearts', color: '#e8b62c' }, leaf: { label: 'Leaves', color: LEAF } },
  hat: { hair: 'keep', band: [-0.05, 0.03] },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = c.t.head.m('hatLine') - 0.02, over = (th: number, t: number) => hairOffsetAt(c, t, th) + 0.002, at = (t: number, th: number, e: number) => onHead(c, t, th, (over(th, t) + e) / hs), N = 9;
    sweep(c.m('leaf'), spread(0, TAU * (35 / 36), 36).map((a) => at(t0 + 0.008 * Math.sin(a * 6), a, 0.004).p), 0.0058 * hs, hd, { closed: true, cols: 6 });
    // leaves lie back along the vine, a flower between each two pairs
    for (let i = 0; i < N * 2; i++) { if (c.ragged && c.rand(i) < (c.torn ? 0.5 : 0.25)) continue; const a = FRONT + ((i + 0.5) / (N * 2)) * TAU, up = i % 2 ? 1 : -1, e = [0, 0.35, 0.75, 1].map((f) => at(t0 + up * 0.06 * f, a + 0.24 * f, 0.005 + 0.012 * Math.sin(Math.PI * f * 0.8)).p); sweep(c.m('leaf'), e, (f): [number, number] => [0.0145 * hs * Math.pow(Math.sin(Math.PI * lerp(0.12, 0.97, f)), 0.8), 0.0018 * hs], hd, { cols: 6, caps: true, up: e[3].clone().sub(e[0]).cross(at(t0, a, 0).n).normalize() }); }
    for (let i = 0; i < N; i++) { if (c.ragged && c.rand(40 + i) < (c.torn ? 0.6 : 0.3)) continue; const a = FRONT + ((i + 0.0) / N) * TAU, q = at(t0 + 0.006 * (i % 2 ? 1 : -1), a, 0.0095); flower(c, i % 3 === 1 ? 'second' : 'main', 'heart', q.p, q.n, 0.0285 * hs, hd, i); }
    const b = at(t0 - 0.035, FRONT - 1.12, 0.016); if (!c.torn) flower(c, 'second', 'heart', b.p, b.n, 0.042 * hs, hd, 0.4);
  },
});

registerPart({
  id: 'crestedhelm',
  slot: 'hat',
  ...filed('medieval-steam southseas'),
  label: 'Crested feather helmet',
  about: 'A close cap of basketwork netted all over with thousands of tiny red feathers, and over it from the brow to the nape a high crest of yellow ones: a chief\'s, worn with the cloak, and worth more than the war it is worn to.',
  walks: ['gentry', 'guard'],
  channels: { main: { label: 'Red feathers', color: '#b3271e', kind: 'fur' }, crest: { label: 'Yellow feathers', color: '#e6b42a', kind: 'fur' }, dark: { label: 'Black feathers', color: '#241a16', kind: 'fur' }, trim: { label: 'Plaited edge', color: '#a8794a', kind: 'straw' } },
  hat: { hair: 'tuck', line: 0.7 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.004, m = bandFrame(c, line - 0.014, g, { tilt: -7 }), prof: [number, number][] = [[1.03, -0.012], [1.075, 0.0], [1.075, 0.045], [1.01, 0.092], [0.84, 0.132], [0.58, 0.157], [0.3, 0.17], [0, 0.174]];
    lathe(c.m('main'), prof, m, hd, { cols: 40 });
    lathe(c.m('trim'), [[1.04, -0.016], [1.095, -0.012], [1.1, 0.002], [1.076, 0.008]], m, hd, { cols: 40 });
    const V = (r: number, a: number, y: number) => new Vector3(r * Math.cos(a), y, r * Math.sin(a)).applyMatrix4(m), R = (y: number) => { for (let i = 1; i < prof.length - 1; i++) if (y <= prof[i + 1][1]) return lerp(prof[i][0], prof[i + 1][0], (y - prof[i][1]) / (prof[i + 1][1] - prof[i][1])); return 0; };
    // a black line under a yellow one, sweeping up on each side to the crest
    for (const s of [1, -1]) for (const [ch, h, w] of [['crest', 0.0, 0.0072], ['dark', 0.013, 0.005]] as const) sweep(c.m(ch), spread(0, 1, 14).map((f) => { const y = 0.03 + h + 0.075 * Math.pow(Math.abs(2 * f - 1), 2); return V(R(y) + 0.012, FRONT + s * lerp(0.16, Math.PI - 0.16, f), y); }), w * hs, hd, { cols: 6, caps: true });
    // the crest: a thick fin that leans over the brow
    const n = 26, base: Vector3[] = [], top: Vector3[] = [], c0 = new Vector3(0, 0.03, 0).applyMatrix4(m);
    for (let i = 0; i <= n; i++) { const f = i / n, b = lerp(-0.08, 1.02, f) * Math.PI, y = 0.174 * Math.sin(Math.max(0, Math.min(Math.PI, b))), z = Math.cos(b), rr = Math.abs(z) < 0.02 ? 0 : z, p = new Vector3(0, y, rr * Math.min(1.08, Math.max(Math.abs(z) * 1.08, 0))).applyMatrix4(m), out = p.clone().sub(c0).setX(0).normalize(), h = (c.torn ? 0.6 : 1) * hs * (0.008 + 0.064 * Math.pow(Math.sin(Math.PI * lerp(0.07, 0.97, Math.pow(f, 0.85))), 0.8)) * (c.ragged ? 1 - 0.3 * Math.max(0, noise1(f * 17)) : 1); base.push(p.clone().addScaledVector(out, -0.006 * hs)); top.push(p.clone().addScaledVector(out, h)); }
    sweep(c.m('crest'), base.map((p, i) => p.clone().lerp(top[i], 0.5)), (f): [number, number] => { const i = Math.round(f * n); return [0.0135 * hs, base[i].distanceTo(top[i]) / 2]; }, hd, { cols: 10, caps: true, up: X });
    for (const s of [1, -1]) sweep(c.m('dark'), spread(2, n - 2, 12).map((k) => { const i = Math.round(k); return base[i].clone().lerp(top[i], 0.42).addScaledVector(X, s * 0.0128 * hs); }), 0.0026 * hs, hd, { cols: 5, caps: true });
  },
});

registerPart({
  id: 'leafvisor',
  slot: 'hat',
  ...filed('prehistoric-ancient medieval-modern southseas'),
  label: 'Plaited eye shade',
  about: 'A strip of green palm leaf plaited in five minutes into a band with a wide shade over the eyes and nothing on top: against the glare off the lagoon. Thrown away at sunset.',
  walks: ['labourer', 'traveller', 'rogue', 'townsfolk'],
  channels: { main: { label: 'Palm leaf', color: '#9aa552', kind: 'straw' }, dark: { label: 'Darker strips', color: '#6d7a35', kind: 'straw' } },
  hat: { hair: 'keep', band: [-0.05, 0.02] },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = c.t.head.m('hatLine') - 0.03, over = (th: number, t: number) => hairOffsetAt(c, t, th) + 0.002;
    hoop(c, 'main', t0 - 0.022, t0 + 0.034, over, 0.0036, 40);
    for (const s of [0, 1]) sweep(c.m('dark'), spread(0, TAU * (39 / 40), 40).map((a) => { const t = t0 + 0.006 + 0.016 * Math.sin(a * 11 + s * Math.PI); return onHead(c, t, a, (over(a, t) + 0.0046) / hs).p; }), 0.0032 * hs, hd, { closed: true, cols: 4 });
    // the shade: longest before the eyes
    const A = 1.32, at = (u: number, v: number, e: number, q: Vector3) => { const x = u * 2 - 1, a = FRONT + x * A, s = onHead(c, t0 + 0.004, a, (over(a, t0) + 0.002) / hs), out = s.p.clone().sub(new Vector3(0, 0, c.d.headZ)).setY(0).normalize(), len = 0.102 * hs * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x), 2.4)), 0.6) * (c.torn && x > 0.1 && x < 0.5 ? 0.45 : 1); return q.copy(s.p).addScaledVector(out, len * v).addScaledVector(Y, (-0.03 * v * hs - 0.012 * hs * v * v) * (1 - x * x * 0.5) + e + 0.003 * hs * Math.sin(v * 9)); };
    for (const e of [0.0022, -0.0022]) sheet(c.m('main'), 6, 26, (u, v, q) => void at(v, u, e * hs, q), () => hd, e > 0 ? Y : new Vector3(0, -1, 0));
    sweep(c.m('dark'), spread(0.02, 0.98, 22).map((u) => at(u, 1, 0, new Vector3())), 0.0052 * hs, hd, { cols: 6, caps: true });
    for (const v of [0.35, 0.68]) sweep(c.m('dark'), spread(0.06, 0.94, 20).map((u) => at(u, v, 0.0036 * hs, new Vector3())), 0.003 * hs, hd, { cols: 4 });
    for (let i = 1; i < 8; i++) sweep(c.m('dark'), [0.05, 0.4, 0.7, 0.98].map((v) => at(i / 8, v, 0.0036 * hs, new Vector3())), 0.0026 * hs, hd, { cols: 4 });
    // the loose ends at the back
    if (!c.ragged) for (const s of [1, -1]) { const q = onHead(c, t0, BACK + s * 0.08, (over(BACK, t0) + 0.006) / hs).p; sweep(c.m('main'), [q, q.clone().add(new Vector3(s * -0.022 * hs, 0.022 * hs, -0.02 * hs)), q.clone().add(new Vector3(s * -0.045 * hs, 0.022 * hs, -0.034 * hs))], (f): [number, number] => [0.0075 * hs * (1 - 0.7 * f), 0.0016 * hs], hd, { cols: 5, caps: true, up: Y }); }
  },
});

registerPart({
  id: 'spinehelm',
  slot: 'hat',
  ...filed('medieval-steam southseas'),
  label: 'Helmet of a spiny fish',
  about: 'The skin of a porcupine fish, blown up, dried hard and set on the head over a cap of plaited fibre, its hundred spines standing out all round and its small fins still on: it is quite light, frightens children and turns a club once.',
  walks: ['guard', 'performer', 'rogue'],
  channels: { main: { label: 'Fish skin', color: '#c9b27e', kind: 'leather' }, spine: { label: 'Spines', color: '#efe6cd', kind: 'plastic' }, fin: { label: 'Fins', color: '#8f7446', kind: 'leather' }, lining: { label: 'Fibre cap', color: '#8a6238', kind: 'straw' } },
  hat: { hair: 'hide', line: 0.7, hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.006, m = bandFrame(c, line - 0.012, g, { tilt: -5 }), prof: [number, number][] = [[1.0, -0.006], [1.1, 0.004], [1.19, 0.04], [1.18, 0.085], [1.05, 0.128], [0.8, 0.162], [0.48, 0.182], [0.18, 0.19], [0, 0.191]], V = (r: number, a: number, y: number) => new Vector3(r * Math.cos(a), y, r * Math.sin(a)).applyMatrix4(m), R = (y: number) => { for (let i = 1; i < prof.length - 1; i++) if (y <= prof[i + 1][1]) return lerp(prof[i][0], prof[i + 1][0], (y - prof[i][1]) / (prof[i + 1][1] - prof[i][1])); return 0; }, mid = V(0, 0, 0.05);
    lathe(c.m('main'), prof, m, hd, { cols: 32 });
    curtain(c, 'lining', { a0: 62, top: line - 0.02, bottom: () => c.t.head.sOf(c.t.head.m('chin')) + 0.03 * hs, gap: () => (g + 0.002) / hs, thick: 0.006, hang: 0.05, rows: 8, cols: 48, rigid: true });
    sweep(c.m('lining'), spread(0, TAU * (31 / 32), 32).map((a) => V(1.05, a, -0.003)), 0.0062 * hs, hd, { closed: true, cols: 6 });
    let i = 0;
    for (const [y, n] of [[0.022, 15], [0.062, 15], [0.103, 13], [0.142, 10], [0.172, 6], [0.19, 1]] as const) for (let k = 0; k < n; k++) {
      i++;
      if (c.ragged && c.rand(i) < (c.torn ? 0.5 : 0.22)) continue;
      const a = ((k + (n % 2 ? 0.5 : 0) + 0.2 * noise1(i)) / n) * TAU, p = V(n === 1 ? 0 : R(y), a, y), out = p.clone().sub(mid).normalize(), l = (0.034 + 0.008 * noise1(i * 3.7)) * hs;
      sweep(c.m('spine'), [p.clone().addScaledVector(out, -0.004 * hs), p.clone().addScaledVector(out, l * 0.4), p.clone().addScaledVector(out, l)], (f) => 0.0056 * hs * (1 - 0.88 * f), hd, { cols: 6, caps: true });
    }
    // a fin on each side, a tail behind
    for (const [a, y, s] of [[0, 0.05, 1], [Math.PI, 0.05, -1]] as const) { const p = V(1.14, a, y), q = (u: number, v: number) => p.clone().add(new Vector3(s * (0.006 + 0.044 * v) * hs, (u - 0.5) * (0.026 + 0.034 * v) * hs, (-0.012 - 0.012 * v) * hs)); for (const f of [1, -1]) sheet(c.m('fin'), 3, 6, (u, v, o) => void o.copy(q(u, v)).addScaledVector(Z, f * 0.0018 * hs), () => hd, new Vector3(0, 0, f)); }
    if (!c.torn) { const p = V(1.12, BACK, 0.035), q = (u: number, v: number) => p.clone().add(new Vector3(0, (u - 0.5) * (0.02 + 0.05 * v) * hs, -0.052 * v * hs)); for (const f of [1, -1]) sheet(c.m('fin'), 3, 6, (u, v, o) => void o.copy(q(u, v)).addScaledVector(X, f * 0.0018 * hs), () => hd, new Vector3(f, 0, 0)); }
  },
});

// ---- over the shoulders, round the neck -------------------------------------------------------------------

registerPart({
  id: 'feathercloak',
  slot: 'cape',
  ...filed('medieval-steam southseas'),
  label: 'Feather cloak',
  about: 'A half circle of fine netting covered edge to edge with red and yellow feathers no longer than a finger joint, crescents of the one on a field of the other: three generations caught the birds, plucked two feathers from each and let it go. The islands count their history by who wore which.',
  walks: ['gentry', 'guard', 'performer'],
  channels: { main: { label: 'Red feathers', color: '#b3271e', kind: 'fur' }, second: { label: 'Yellow feathers', color: '#e6b42a', kind: 'fur' }, dark: { label: 'Black feathers', color: '#241a16', kind: 'fur' }, lining: { label: 'Netting', color: '#a8794a', kind: 'knit' }, tie: { label: 'Cords', color: '#c9a45a', kind: 'straw' } },
  build(c) {
    const d = c.d, k = cloak(c, 'main', 'lining', { hemY: d.ankleY + d.legL * (c.torn ? 0.44 : 0.28), hemW: 0.34, folds: 2, foldDepth: 0.018, lean: 0.04, cols: 32, hemFn: (a) => 1 - (c.ragged ? 0.05 * noise1(a * 7 + 3) : 0) }), skinOf = capeSkin(c), by = (p: Vector3) => skinOf(p.y), t = c.t.torso;
    // a yellow crescent between the shoulders, points of yellow up from the hem, a black line round both
    const moon = (a: number, v: number) => { const x = a * 0.36 * (0.62 + 0.38 * v), y = v * 0.95, r = Math.hypot(x, y - 0.4), q = Math.hypot(x, y - 0.28), z = v - 0.66 - 0.24 * Math.abs((((a + 1) * 2.5) % 1) * 2 - 1); return z > 0.05 ? 1 : z > -0.005 ? 2 : r < 0.2 && q > 0.16 ? (r > 0.172 || q < 0.186 ? 2 : 1) : 0; };
    const R = 19, N = 25;
    for (let r = 0; r < R; r++) for (let i = 0; i < N; i++) {
      if (c.ragged && c.rand(r * 27 + i) < (c.torn ? 0.3 : 0.14)) continue;
      const a = lerp(-0.96, 0.96, (i + (r % 2 ? 0.5 : 0) + 0.25) / N), v = 0.012 + (0.955 * r) / R, m = moon(a, v + 0.035);
      sweep(c.m(m === 2 ? 'dark' : m ? 'second' : 'main'), [0, 0.5, 1].map((f) => k.point(a, Math.min(0.996, v + 0.068 * f), -0.0042 - 0.003 * Math.sin(Math.PI * f), new Vector3())), (f): [number, number] => [0.0142 * Math.pow(Math.sin(Math.PI * lerp(0.22, 0.95, f)), 0.6), 0.0022], by, { cols: 4, caps: true, up: X });
    }
    c.loft('second', t, { from: t.m('neckBase', -0.026), to: t.m('neckBase', 0.012), steps: 4, cols: 36, tear: false, warp: (p, f, th, tt) => { k.yoke(tt, th, 0.0028 + 0.0045 * Math.sin(Math.PI * f), p); } });
    const at = k.yoke(k.edge(FRONT) + 0.012 / t.length, FRONT, 0.007, new Vector3()), chest = c.rigid('Chest');
    if (!c.torn) { ball(c.m('tie'), facing(at, Z, [0.0105, 0.0095, 0.0075]), chest, { rows: 4, cols: 8 }); for (const s of [1, -1]) { sweep(c.m('tie'), [at, at.clone().add(new Vector3(s * 0.04, 0.012, -0.006))], 0.0042, chest, { cols: 5 }); const e = on(t, t.tOf(at.y - 0.1), FRONT - s * 0.1, k.gap - 0.004).p; sweep(c.m('tie'), [at, at.clone().lerp(e, 0.5).add(new Vector3(0, 0, 0.002)), e], 0.004, chest, { cols: 5, caps: true }); } }
  },
});

registerPart({
  id: 'leafcloak',
  slot: 'cape',
  ...filed('prehistoric | medieval-machine southseas eastasia'),
  label: 'Rain cloak of leaves',
  about: 'Three tiers of long dry leaves tied by the stalk onto a net, each tier hanging over the next like the thatch of a house, to the knee: it sheds a cloudburst, weighs nothing, and the wearer standing still in a field is a haystack.',
  walks: ['labourer', 'traveller', 'rogue', 'townsfolk'],
  channels: { main: { label: 'Leaves', color: '#b09a55', kind: 'straw' }, second: { label: 'Darker leaves', color: '#8a7840', kind: 'straw' }, lining: { label: 'Netting', color: '#6a5230', kind: 'knit' }, tie: { label: 'Cords', color: '#8a6238', kind: 'straw' } },
  build(c) {
    const d = c.d, k = cloak(c, 'second', 'lining', { hemY: d.ankleY + d.legL * (c.torn ? 0.62 : 0.5), hemW: 0.33, folds: 1, foldDepth: 0.014, lean: 0.05, cols: 28, hemFn: (a) => 1 - 0.03 * Math.abs(((a * 12 + 24) % 1) * 2 - 1) - (c.ragged ? 0.06 * noise1(a * 7 + 3) : 0) }), skinOf = capeSkin(c), by = (p: Vector3) => skinOf(p.y), t = c.t.torso;
    const tiers = [0.02, 0.27, 0.52];
    for (const [r, v0] of tiers.entries()) for (let i = 0; i < 19; i++) {
      if (c.ragged && c.rand(r * 20 + i) < (c.torn ? 0.4 : 0.2)) continue;
      const a = lerp(-0.96, 0.96, (i + (r % 2 ? 0.5 : 0.2)) / 19.2), len = 0.36 + 0.05 * noise1(i * 2.1 + r * 5);
      sweep(c.m((i + r) % 3 === 1 ? 'second' : 'main'), [0, 0.3, 0.65, 0.88, 1].map((f) => k.point(a + 0.02 * f * Math.sin(i * 2.2), Math.min(1.0, v0 + len * f), -0.005 - 0.013 * f * (r < 2 ? 1 : 0.6), new Vector3())), (f): [number, number] => [0.0185 * Math.pow(Math.max(0, Math.sin(Math.PI * lerp(0.3, 0.98, f))), 0.55), 0.003], by, { cols: 5, caps: true, up: X });
    }
    c.loft('tie', t, { from: t.m('neckBase', -0.02), to: t.m('neckBase', 0.013), steps: 4, cols: 36, tear: false, warp: (p, f, th, tt) => { k.yoke(tt, th, 0.0028 + 0.006 * Math.sin(Math.PI * f), p); } });
    const at = k.yoke(k.edge(FRONT) + 0.012 / t.length, FRONT, 0.007, new Vector3()), chest = c.rigid('Chest');
    if (!c.torn) { ball(c.m('tie'), facing(at, Z, [0.0105, 0.0095, 0.0075]), chest, { rows: 4, cols: 8 }); for (const s of [1, -1]) sweep(c.m('tie'), [at, at.clone().add(new Vector3(s * 0.04, 0.012, -0.006))], 0.0042, chest, { cols: 5 }); }
  },
});

registerPart({
  id: 'pearlshell',
  slot: 'neck',
  ...filed('medieval-steam southseas'),
  label: 'Pearl-shell breastplate',
  about: 'A crescent cut from one great pearl shell and polished until it holds the light like water, a pattern of birds and waves scratched into it and filled with soot, hung on a cord of plaited hair with a row of small shells: it was someone\'s father\'s, and his father\'s.',
  walks: ['gentry', 'guard', 'performer', 'learned'],
  channels: { main: { label: 'Pearl shell', color: PEARL, kind: 'plastic' }, mark: { label: 'Scratched pattern', color: '#3a2a20' }, cord: { label: 'Plaited cord', color: '#2f221a', kind: 'braid' }, shell: { label: 'Small shells', color: '#e8dcc0', kind: 'plastic' }, ink: { ...INK, label: 'Slits' } },
  build(c) {
    const t = c.t.torso, L = t.length, g = topLayer(c) + 0.0045, ease = topEase(c), W = 0.5, y0 = t.m('chest', 0.03), up = (x: number) => y0 + (0.012 - 0.05 * Math.sqrt(Math.max(0, 1 - x * x))) / L, lo = (x: number) => y0 + (0.01 - (c.torn && x > 0.35 ? 0.05 : 0.118) * Math.sqrt(Math.max(0, 1 - x * x))) / L, flat = (th: number, tt: number) => g + ease(th, tt) + 0.0035 * (1 - Math.pow((th - FRONT) / W, 2)), P = (x: number, v: number, e: number, q: Vector3) => { const th = FRONT + x * W, tt = lerp(lo(x), up(x), v); t.surf(tt, th, q, _n); return q.addScaledVector(_n, flat(th, tt) + e); }, sk = skinAt(t, y0), own = Float32Array.from(sk) as unknown as Skin;
    sheet(c.m('main'), 6, 22, (u, v, q) => void P((v * 2 - 1) * 0.995, u, 0.0052, q), () => own, Z);
    const rim: Vector3[] = []; for (let i = 0; i <= 18; i++) rim.push(P(Math.sin(((i / 18) * 2 - 1) * 1.5), 0, 0.0026, new Vector3())); for (let i = 17; i > 0; i--) rim.push(P(Math.sin(((i / 18) * 2 - 1) * 1.5), 1, 0.0026, new Vector3()));
    sweep(c.m('main'), rim, 0.0048, own, { closed: true, cols: 6 });
    if (!c.ragged) { sweep(c.m('mark'), spread(-0.86, 0.86, 26).map((x, i) => P(x, 0.3 + (i % 2 ? 0.14 : -0.04), 0.0056, new Vector3())), 0.0019, own, { cols: 4 }); for (const x of [-0.55, 0, 0.55]) { const q = P(x, 0.68, 0.0058, new Vector3()), u = P(x + 0.09, 0.8, 0.0058, new Vector3()), w = P(x - 0.09, 0.8, 0.0058, new Vector3()); sweep(c.m('mark'), [w, q, u], 0.0021, own, { cols: 4, caps: true }); } }
    // the cord from its horns round the neck
    const nb = t.m('neckBase', -0.002);
    for (const s of [1, -1]) piping(c, 'cord', t, (f) => [lerp(up(0.96), nb, Math.pow(f, 0.8)), FRONT + s * lerp(W * 0.96, 1.3, Math.pow(f, 1.5))], (th, tt) => g + ease(th, tt) + 0.002, 0.0046, 14, 6);
    piping(c, 'cord', t, (f) => [nb, FRONT + 1.3 + (TAU - 2.6) * f], (th, tt) => g + ease(th, tt) + 0.002, 0.0046, 20, 6);
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) { if (c.ragged && i % 2) continue; const f = 0.16 + 0.2 * i, tt = lerp(up(0.96), nb, Math.pow(f, 0.8)), th = FRONT + s * lerp(W * 0.96, 1.3, Math.pow(f, 1.5)), q = on(t, tt, th, g + ease(th, tt) + 0.005); cowrie(c, q.p, q.n, Y, own, 1.7); }
  },
});

// ---- limbs, hip and back --------------------------------------------------------------------------------

registerPart({
  id: 'tuskarmlet',
  slot: 'arms',
  ...filed('prehistoric | medieval-steam southseas'),
  label: 'Tusk armlet and shell rings',
  about: 'A plaited band on the left upper arm with a boar\'s tusk curling round it and a tuft of feathers, and three white rings cut from giant clam on the right wrist, which went on when the hand was small and do not come off.',
  walks: ['guard', 'gentry', 'rogue', 'performer', 'labourer'],
  channels: { main: { label: 'Plaited band', color: '#8a6238', kind: 'straw' }, tusk: { label: 'Tusk', color: '#efe4c8', kind: 'plastic' }, ring: { label: 'Shell rings', color: '#f1ece2', kind: 'plastic' }, feather: { label: 'Feathers', color: '#b3271e' } },
  build(c) {
    const arm = c.t.armL, AL = arm.length, u = armGap(c) + 0.002, w = armGapH(c, true) + 0.004;
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      if (sgn < 0) { for (let i = 0; i < (c.torn ? 1 : 3); i++) piping(c, 'ring', tube, (f) => [arm.m('wrist', -0.016 - i * 0.019 - 0.002 * Math.cos(f * TAU + i)), f * TAU], w, 0.0078, 28, 8); return; }
      const b = arm.m('bicep', 0.005), s = skinAt(tube, b);
      band(c, 'main', tube, b - 0.017 / AL, b + 0.017 / AL, u - 0.001, 0.0036);
      for (const k of [0, 1]) piping(c, 'main', tube, (f) => [b + (0.0095 * Math.sin(f * TAU * 8 + k * Math.PI)) / AL, f * TAU], (th) => u + 0.004 + 0.002 * Math.cos(th * 8 + k * Math.PI), 0.0048, 48, 5);
      // the tusk goes three quarters round, thickest behind
      if (!c.torn) sweep(c.m('tusk'), spread(0, 1, 16).map((f) => on(tube, b + (0.004 - 0.02 * f * f) / AL, (-50 + 250 * f) * DEG, u + 0.0125 + 0.006 * f * f).p), (f) => 0.0076 * Math.pow(1 - 0.92 * f, 0.6), s, { cols: 8, caps: true });
      for (const [i, a] of [-30, 0, 30].entries()) { if (c.ragged && i) continue; const q = on(tube, b + 0.012 / AL, a * DEG, u + 0.006); feather(c, { blade: 'feather' }, q.p, new Vector3(0, -1, 0).addScaledVector(q.n, 0.35).normalize(), new Vector3().crossVectors(Y, q.n).normalize(), 0.085, 0.0115, q.n.clone().multiplyScalar(-0.25), s); }
    });
  },
});

registerPart({
  id: 'leafanklets',
  slot: 'legs',
  ...filed('prehistoric | medieval-machine southseas africa'),
  label: 'Anklets of leaves',
  about: 'Bunches of long leaves tied round both legs under the knee, hanging over the shin: they hiss together with every stamp of forty feet, and that is half of the music.',
  walks: ['performer', 'guard', 'rogue'],
  channels: { main: { label: 'Leaves', color: LEAF }, second: { label: 'Pale leaves', color: '#b9b05a' }, cord: { label: 'Cord', color: '#8a6238', kind: 'straw' } },
  build(c) {
    const leg = c.t.legL, L = leg.length, g = shinGap(c) + 0.001, t0 = leg.m('knee', 0.075);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), s = skinAt(tube, t0), n = 16;
      for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) {
        if (c.ragged && c.rand(i + r * 20 + (sgn > 0 ? 50 : 0)) < (c.torn ? 0.55 : 0.25)) continue;
        const a = ((i + r / 2) / n) * TAU, len = (r ? 0.12 : 0.17) + 0.02 * noise1(i * 3.3 + r), P = (f: number, e: number) => { const tt = t0 + (len * f) / L; tube.surf(tt, a + 0.05 * Math.sin(i * 2 + f), _p, _n); return _p.clone().addScaledVector(_n, g + e); };
        const e = r ? 0.016 : 0.005;
        sweep(c.m((i + r) % 3 ? 'main' : 'second'), [P(0, 0.003 + e * 0.4), P(0.35, 0.006 + e), P(0.75, 0.011 + e * 1.4), P(1, 0.017 + e * 1.8)], (f): [number, number] => [0.0145 * Math.pow(Math.max(0, Math.sin(Math.PI * lerp(0.25, 0.98, f))), 0.6), 0.0024], s, { cols: 5, caps: true, up: new Vector3(-Math.sin(a), 0, Math.cos(a)) });
      }
      for (const h of [0, 0.011]) piping(c, 'cord', tube, (f) => [t0 + (h - 0.004) / L, f * TAU], g + 0.014, 0.0052, 26, 6);
    });
  },
});

registerPart({
  id: 'wavydagger',
  slot: 'hip',
  ...filed('medieval-machine southseas'),
  label: 'Wavy dagger in a sash',
  about: 'A dagger whose blade runs in waves like a snake in water, in a slim wooden sheath with a mouth carved like the hull of a boat, pushed slantwise into a silk sash; the grip is a small bent figure that nobody will tell you the name of. It is asked before a wedding and before a murder.',
  walks: ['gentry', 'guard', 'rogue', 'performer', 'traveller', 'townsfolk'],
  keeps: { hipR: 'dagger' },
  channels: { strap: { label: 'Sash', color: '#8a2f4a' }, sheath: { label: 'Sheath', color: '#8a5a32', kind: 'plastic' }, metal: { label: 'Fittings', color: '#d9ad4a', kind: 'metal' }, grip: { label: 'Grip', color: '#3f2718', kind: 'plastic' }, blade: { label: 'Blade', color: '#8f959a', kind: 'metal' } },
  build(c) {
    const at = hipHang(c, 'strap', 0, 0.004), hips = c.rigid('Hips'), th = FRONT + 0.62, top = hung(c, at, th, 0.012, 0.0125), out = top.n.clone(), side = new Vector3().crossVectors(Y, out).normalize(), down = Y.clone().multiplyScalar(-0.88).addScaledVector(side, 0.47).normalize(), wide = new Vector3().crossVectors(down, out).normalize(), P = (y: number, w = 0, o = 0) => (y > 0 ? overSkirts(c, top.p.clone().addScaledVector(down, y).addScaledVector(wide, w), 0.01 + o) : top.p.clone().addScaledVector(down, y).addScaledVector(wide, w).addScaledVector(out, o));
    const bare = c.torn || !c.home('hipR');
    sweep(c.m('sheath'), spread(bare ? 0.02 : 0, 1, 8).map((f) => P(f * 0.27)), (f): [number, number] => [0.0145 * (1 - 0.35 * f), 0.0078 * (1 - 0.3 * f)], hips, { cols: 9, caps: true, up: wide });
    // the mouth like a boat, higher at one end
    sweep(c.m('sheath'), [P(-0.018, -0.056), P(-0.004, -0.034), P(0.004, 0), P(-0.002, 0.034), P(-0.024, 0.05)], (f): [number, number] => [0.0145 * Math.pow(Math.sin(Math.PI * lerp(0.1, 0.92, f)), 0.7), 0.0098], hips, { cols: 9, caps: true, up: down });
    if (!c.ragged) for (const y of [0.05, 0.255]) sweep(c.m('metal'), [P(y - 0.009), P(y + 0.009)], (): [number, number] => { const f = y / 0.27; return [0.0165 * (1 - 0.35 * f), 0.0096 * (1 - 0.3 * f)]; }, hips, { cols: 9, caps: true, up: wide });
    c.keep('hipR', { bone: 'Hips', at: P(-0.06), y: down.clone(), z: side.clone().negate(), pull: [0, -0.15, 0] }, c.torn ? null : () => {
      ball(c.m('metal'), facing(P(-0.024), down, [0.0125, 0.0125, 0.0085]), hips, { rows: 5, cols: 10 });
      sweep(c.m('grip'), [P(-0.026), P(-0.052), P(-0.076, 0.004), P(-0.094, 0.018), P(-0.1, 0.034)], (f): [number, number] => [0.0092 + 0.0052 * Math.sin(Math.PI * Math.min(1, f * 1.25)), 0.0088 + 0.002 * f], hips, { cols: 9, caps: true, up: wide });
      if (c.alone) for (const o of [1, -1]) sheet(c.m('blade'), 2, 22, (u, v, p) => { const y = u * 0.255; p.copy(P(Math.max(0.0001, y), 0.0075 * Math.sin(u * 22) * (1 - u) + (v * 2 - 1) * 0.0115 * (1 - Math.pow(u, 4)), o * 0.0022 * (1 - Math.abs(v * 2 - 1)))); }, () => hips, out.clone().multiplyScalar(o));
    });
    hanger(c, 'strap', at, th, 0.013);
  },
});

registerPart({
  id: 'carvedpaddle',
  slot: 'back',
  ...filed('medieval-modern southseas'),
  label: 'Carved paddle',
  about: 'A paddle of dark wood with a blade like a leaf, waves and birds cut into it and rubbed with lime, a small crutch at the head for the upper hand, slung across the back on a cord: whoever has their own is crew, and is fed.',
  walks: ['labourer', 'traveller', 'rogue', 'guard', 'performer', 'gentry'],
  channels: { main: { label: 'Wood', color: '#6a3f24', kind: 'plastic' }, mark: { label: 'Carving', color: '#e9dfc8' }, cord: { label: 'Bindings', color: '#c9a45a', kind: 'straw' }, strap: { label: 'Strap', color: '#8a6238', kind: 'straw' }, buckle: { label: 'Toggle', color: PEARL, kind: 'plastic' } },
  build(c) {
    const chest = c.rigid('Chest'), s = Math.min(1.08, backScale(c));
    baldric(c, 'strap', 'buckle', 0.013);
    const M = slung(c, 0.02, -0.02, 0).multiply(xf([0, 0, -0.006], [0, 180 * DEG, 0])).multiply(xf([0, 0, 0], [0, 0, -37 * DEG], s)), P = (x: number, y: number, z = 0) => new Vector3(x, y, z).applyMatrix4(M), rt = new Vector3(1, 0, 0).transformDirection(M);
    const B = 0.36, wide = (f: number) => 0.074 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(lerp(0.035, 0.985, f), 0.72))), 0.75);
    // the blade hangs down, its shaft goes up over the shoulder
    sweep(c.m('main'), spread(0, 1, 14).map((f) => P(0, -0.06 - B * f, 0.004 * Math.sin(Math.PI * f))), (f): [number, number] => [Math.max(0.0075, wide(f)) * s, (0.0115 - 0.005 * f) * s], chest, { cols: 12, caps: true, up: rt });
    sweep(c.m('main'), [P(0, -0.11), P(0, 0.12), P(0, c.torn ? 0.2 : 0.4)], (f) => (0.0135 - 0.0015 * f) * s, chest, { cols: 9, caps: true });
    if (!c.torn) { sweep(c.m('main'), [P(-0.044, 0.392), P(-0.02, 0.404), P(0.02, 0.404), P(0.044, 0.392)], (f) => (0.0098 + 0.003 * Math.sin(Math.PI * f)) * s, chest, { cols: 8, caps: true }); for (const y of [0.35, 0.33]) sweep(c.m('cord'), spread(0, TAU * (11 / 12), 12).map((a) => P(Math.cos(a) * 0.0138, y, Math.sin(a) * 0.0138)), 0.0036 * s, chest, { closed: true, cols: 5 }); }
    // waves cut across the blade and a bird above them
    const face = (x: number, f: number) => P(x, -0.06 - B * f, 0.0125 - 0.005 * f + 0.004 * Math.sin(Math.PI * f) - 0.0085 * Math.pow(x / Math.max(0.02, wide(f)), 2));
    for (const f of [0.36, 0.52, 0.68]) if (!(c.ragged && f > 0.6)) sweep(c.m('mark'), spread(-1, 1, 13).map((x, i) => face(x * wide(f) * 0.72, f + (i % 2 ? 0.022 : -0.022))), 0.0028 * s, chest, { cols: 4 });
    sweep(c.m('mark'), [face(-0.028, 0.2), face(-0.012, 0.235), face(0, 0.215), face(0.012, 0.235), face(0.028, 0.2)], 0.003 * s, chest, { cols: 4, caps: true });
    sweep(c.m('mark'), [face(0, 0.26), face(0, 0.31)], 0.003 * s, chest, { cols: 4, caps: true });
  },
});

/** Islands and harbours of the south seas. (The Boatman is in `nations.ts`.) */
export const SOUTHSEAS_PRESETS: Record<string, FlexoidConfig> = {
  // forty islands, one cloak, and nobody may step on its shadow
  Reefchief: {
    features: 'broad',
    build: 'heavy',
    age: 'adult',
    body: { height: 1.86, shoulders: 1.08 },
    colors: { skin: '#8f5a38', hair: '#15100d', eyes: '#2a1c12' },
    face: { brows: 'thick', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'curls', hat: 'crestedhelm', bottom: 'barkkilt', cape: 'feathercloak', neck: 'pearlshell', arms: 'tuskarmlet' },
  },
  // looks like something out of the sea, and means to
  Clubbearer: {
    features: 'square',
    build: 'athletic',
    body: { height: 1.8, shoulders: 1.08 },
    colors: { skin: '#a06a42', hair: '#15100d', eyes: '#2a1c12' },
    face: { brows: 'angry', eyes: 'narrow', mouth: 'neutral', stubble: 'light' },
    parts: { hair: 'short', hat: 'spinehelm', top: 'fibrearmour', bottom: 'barkkilt', boots: 'cordsandals', back: 'carvedpaddle' },
  },
  // three ships, two husbands, and the only honest scales in the harbour
  Shipmistress: {
    features: 'fine',
    age: 'adult',
    build: 'average',
    frame: 'feminine',
    body: { height: 1.62 },
    colors: { skin: '#b07c50', hair: '#120d0b', eyes: '#2a1c12', mouth: '#a0403c' },
    face: { brows: 'thin', mouth: 'smile', lashes: 'full' },
    parts: { hair: 'bun', top: 'pinnedjacket', bottom: 'sarong', boots: 'sandals', hip: 'wavydagger', ears: 'hoop' },
  },
  // finds an island by the colour under a cloud
  Starpilot: {
    features: 'long',
    age: 'elder',
    build: 'average',
    body: { height: 1.76 },
    colors: { skin: '#7d4c2e', hair: '#ddd7cb', eyes: '#2a1c12' },
    face: { brows: 'soft', mouth: 'smile', lines: 'heavy' },
    parts: { hair: 'curls', beard: 'full', top: 'barkponcho', bottom: { id: 'barkkilt', colors: { main: '#8f6a45', stamp: '#3a2418', dark: '#e0cda4' } }, neck: 'toothnecklace', back: 'carvedpaddle' },
  },
};
