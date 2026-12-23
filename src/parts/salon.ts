import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG, lerp, noise1, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { Ctx, registerPart } from './types';
import { BACK, band, creases, finer, FRONT, HIP_LENGTH, INK, LAYER, legCover, near, piping, pleatLines, ridge, rivets, seat, seatCover, skinAt, skirt, skirtLines, SkirtOpts, spread, strokes, Stroke, torsoEase, torsoStrokes, trouserLegs, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bodyLines, bustLines, collarTrim, cuffs, Fit, fitted, fittedSleeves, Line, neckline, strapLine, torsoCover } from './tops';
import { button, buttonRow, turnCollar } from './modern';
import { bandFrame, dome, gapOf, lineOf } from './hats';
import { capeSkin, cloak, topGap } from './capes';
import { drape, drapePhi, drapeSheet } from './drape';
import { coatCovers, longCoat } from './casual';
import { on, sling, slingStrap } from './gear';
import { ribbon } from './back';
import { curtain, near as hnear } from './hair';
import { legLines, tailoring } from './bottoms';
import { restingHood } from './homelands';
import { filed } from './worlds';

/**
 * Two hundred years of dressing to be seen: the hips a door had to be widened for and the tail a chair had to be bought
 * for, a hussar in more braid than cloth, the coat with three capes, a nurse, a golfer, a student in a duffel coat, a
 * jacket won at school, tartan with zips in it and shoulders for the boardroom.
 */

/** A lozenge that lies on a tube: `hy` high (metres either way), `ha` wide (radians either way). */
export function lozenge(c: Ctx, channel: string, tube: Ctx['t']['torso'], t: number, th: number, hy: number, ha: number, off: Fit): void {
  const L = tube.length;
  c.loft(channel, tube, { from: t - hy / L, to: t + hy / L, theta: [-1, 1], rows: 6, cols: 4, tear: false, warp: (p, _k, u, tt) => { const w = ha * Math.max(0.02, 1 - Math.abs((tt - t) * L) / hy), a = th + u * w, q = on(tube, tt, a, off(a, tt)); p.copy(q.p); } });
}

registerPart({
  id: 'panniergown',
  slot: 'top',
  ...filed('sail europe'),
  label: 'Gown with side hoops',
  about: 'A gown of flowered silk over hoops that hold it out at the hips on both sides and let it fall flat before and behind, open in front over a frilled petticoat, a ladder of bows down the bodice and three falls of lace at each elbow. Its wearer goes through a door sideways and is announced first.',
  walks: ['gentry', 'performer'],
  frame: 'feminine',
  tags: ['skirted', 'lowneck', 'halfsleeves', 'thicksleeves'],
  channels: { main: { label: 'Silk', color: '#8fb0b4', kind: 'felt' }, petticoat: { label: 'Petticoat', color: '#efe3cc' }, bow: { label: 'Bows', color: '#c4637a' }, lace: { label: 'Lace', color: '#f6f1e6' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.0014, waist = t.m('waist', -0.02), fit: Fit = () => O;
    underBriefs(c, 'petticoat');
    const neck = (th: number) => t.m('neckBase', -0.034 - 0.05 * smoothstep(0.3, 0.55, near(th, FRONT, 1.05)) - 0.02 * near(th, BACK, 1.0));
    bodice(c, 'main', waist, neck, O);
    // a frill of lace round the neck
    c.loft('lace', t, { from: (th) => neck(th) - 0.012 / L, to: (th) => neck(th) + 0.01 / L, rows: 4, cols: 72, lipEnd: 0.002, tear: false, offset: (k, th) => O + 0.0015 + 0.005 * k + 0.0022 * k * Math.sin(th * 26) });
    // the stomacher runs to a point below the waist, the bows sit on it the smaller the lower
    const half = (tt: number) => lerp(0.08, 0.44, smoothstep(waist - 0.045 / L, t.m('chest', 0.03), tt));
    c.loft('petticoat', t, { from: waist - 0.045 / L, to: (th) => neck(th) - 0.004 / L, theta: [-1, 1], rows: 18, cols: 10, tear: false, warp: (p, _k, u, tt) => { const q = on(t, tt, FRONT + u * half(tt), O + 0.0036 + 0.004 * smoothstep(waist + 0.01 / L, waist - 0.045 / L, tt)); p.copy(q.p); } });
    for (let i = 0; i < 4; i++) {
      if (c.ragged && i === 2) continue;
      const y = lerp(t.m('chest', 0.012), waist + 0.016 / L, i / 3), q = on(t, y, FRONT, O + 0.0072), s = (0.026 - 0.004 * i), sk = skinAt(t, y);
      for (const e of [1, -1]) { ball(c.m('bow'), facing(q.p.clone().add(new Vector3(e * s * 0.95, 0.002, -0.0012)), q.n, [s, s * 0.55, 0.0056], e * 0.24), sk, { rows: 4, cols: 9 }); sweep(c.m('bow'), [q.p.clone(), q.p.clone().add(new Vector3(e * s * 0.45, -s * 0.9, 0.001)), q.p.clone().add(new Vector3(e * s * 0.7, -s * 1.35, 0))], (): [number, number] => [0.0056, 0.0016], sk, { cols: 5, caps: true, up: q.n }); }
      ball(c.m('bow'), facing(q.p.clone().addScaledVector(q.n, 0.002), q.n, [0.0066, 0.0078, 0.0056]), sk, { rows: 4, cols: 7 });
    }
    bustLines(c, 'ink', fit, { under: false });
    torsoStrokes(c, 'ink', () => O + 0.0005, [[waist + 0.01 / L, t.m('chest', 0.01), 0.2, 0.42]], { taper: false }, BACK);
    // the hoops: out at the hips to left and right, flat in front and behind
    const top = t.sOf(waist), hoop = (th: number, y: number) => { const s = Math.abs(Math.cos(th)); return O + 0.004 + (0.03 + 0.17 * Math.pow(s, 1.5)) * smoothstep(top + 0.005, top - 0.1, y); };
    const shape: SkirtOpts = { top, hem: c.torn ? 0.18 : 0.02, offset: O + 0.004, flare: 0.34, bloom: 0.0, stiff: 0.16, pleats: 0, cols: 64, rows: 22, clear: 0.05, over: hoop, hemFn: c.ragged ? (th) => -0.03 * Math.abs(Math.sin(th * 4)) : undefined };
    skirt(c, 'petticoat', { ...shape, theta: [FRONT - 0.62, FRONT + 0.62], cols: 18 });
    // two flounces on the petticoat
    for (const [a, b] of [[0.66, 0.78], [0.84, 0.985]] as const) skirt(c, 'lace', { ...shape, theta: [FRONT - 0.56, FRONT + 0.56], range: [a, b], extra: 0.005, lip: 0.004, cols: 30, pleats: 30, pleatDepth: 0.007 });
    skirt(c, 'main', { ...shape, theta: [FRONT + 0.46, FRONT + TAU - 0.46], extra: 0.006, lip: 0.005 });
    // its edges are gathered up in a ribbon, bows at the bend
    for (const s of [1, -1]) skirt(c, 'bow', { ...shape, theta: s > 0 ? [FRONT + 0.45, FRONT + 0.53] : [FRONT - 0.53, FRONT - 0.45], extra: 0.0088, lip: 0, cols: 2 });
    skirtLines(c, 'ink', { ...shape, extra: 0.006 }, spread(FRONT + 0.95, FRONT + TAU - 0.95, 9), [0.03, 0.6], 0.0055);
    // sprigs in the silk
    skirt(c, 'main', { ...shape, unseen: true, sewn: (at) => { for (let i = 0; i < 34; i++) { const f = c.rand(i), th = FRONT + 0.66 + (TAU - 1.32) * ((i * 0.618) % 1), v = 0.2 + 0.72 * f; if (c.ragged && i % 4 === 0) continue; const m = at(th, v, 0.0092); for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + i, o = new Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(0.0085); ball(c.m(k ? 'bow' : 'lace'), facing(m.p.clone().add(o), m.n, [0.0082, 0.0082, 0.002]), m.s, { rows: 3, cols: 6 }); } } } });
    // sleeves to the elbow and the falls of lace
    const end = arm.m('elbow', 0.0), sl = fitted(c, O, { tight: 0.003, slack: 0.005 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck, lip: 0.003 });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      for (let i = 0; i < (c.ragged ? 2 : 3); i++) { const a = end - (0.006 - 0.004 * i) / AL, b = end + (0.05 + 0.032 * i) / AL; c.loft('lace', tube, { from: a, to: (th) => lerp(a, b, 0.72 + 0.28 * near(th, 270 * DEG, 1.6)), rows: 6, cols: 44, lipEnd: 0.002, tear: false, offset: (k, th) => sl(th, end) + 0.0042 - 0.0012 * i + (0.03 - 0.007 * i) * k + 0.003 * k * Math.sin(th * 11 + i) }); }
      band(c, 'bow', tube, end - 0.016 / AL, end - 0.002 / AL, sl(0, end) + 0.003, 0.003);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.02), c.t.torso.m('collar', -0.09)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('elbow', 0.0))],
});

registerPart({
  id: 'grenadiercap',
  slot: 'hat',
  ...filed('sail steam europe'),
  label: 'Tall fronted cap',
  about: 'A cap without a brim, so that an arm can swing past it with something lit in the hand, and in front of it a tall stiff plate that comes to a point: worked in braid, topped with a tuft, and meant to make a big soldier bigger. It has no other use, and does it well.',
  walks: ['guard', 'performer'],
  channels: { main: { label: 'Bag', color: '#a8322c', kind: 'felt' }, plate: { label: 'Front plate', color: '#24365e', kind: 'felt' }, braid: { label: 'Braid', color: '#e9e0c6' }, brass: { label: 'Brass', color: '#c9a44a', kind: 'metal' }, tuft: { label: 'Tuft', color: '#ece6d4', kind: 'fur' } },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c) - 0.02, GAP = gapOf(c, line), m = bandFrame(c, line, GAP, { tilt: -7 }), H = 0.25, W = 1.12;
    const back = (y: number) => -0.72 * smoothstep(0.02, H, y);
    // the bag behind the plate, drawn up to its point
    lathe(c.m('main'), [[0.99, -0.002], [1.02, 0.002], [1.0, 0.05], [0.86, 0.11], [0.6, 0.17], [0.32, 0.215], [0.1, 0.238], [0, 0.24]], m, hd, { cols: 34, warp: (p) => { p.z += 0.35 * smoothstep(0.03, 0.23, p.y); if (c.torn) p.x += 0.3 * smoothstep(0.05, 0.24, p.y); } });
    lathe(c.m('braid'), [[1.022, 0.001], [1.045, 0.004], [1.04, 0.036], [1.018, 0.04]], m, hd, { cols: 36 });
    // the plate: k up it, u across
    const wide = (k: number) => W * Math.pow(Math.max(0, 1 - Math.pow(k, 2.1)), 0.62), P = (u: number, k: number, out: number) => { const a = FRONT + u * wide(k), r = 1.075 + out; return new Vector3(Math.cos(a) * r, 0.0 + k * H, Math.sin(a) * r + 0.12 * k + back(0) + (c.torn ? -0.25 * Math.pow(k, 3) : 0)).applyMatrix4(m); };
    for (const [ch, out, dir] of [['plate', 0.0, 1], ['main', -0.03, -1]] as const) sheet(c.m(ch), 14, 16, (u, v, q) => void q.copy(P(u * 2 - 1, v * 0.995, out)), () => hd, new Vector3(0, 0, dir));
    const edge = [...spread(0, 1, 16).map((k) => P(-1, k, -0.012)), ...spread(1, 0, 16).slice(1).map((k) => P(1, k, -0.012))];
    sweep(c.m('brass'), edge, 0.0046 * hs, hd, { cols: 6, caps: true });
    // a second line of braid inside it, a small flap at the brow and a rayed disc over that
    if (!c.ragged) sweep(c.m('braid'), [...spread(0.27, 0.9, 12).map((k) => P(-0.74, k, 0.012)), ...spread(0.9, 0.27, 12).map((k) => P(0.74, k, 0.012))], 0.0034 * hs, hd, { cols: 5, caps: true });
    sheet(c.m('main'), 6, 12, (u, v, q) => { const a = u * 2 - 1; q.copy(P(a * 0.72, 0.02 + 0.24 * v * Math.sqrt(Math.max(0, 1 - a * a * 0.9)), 0.022)); }, () => hd, new Vector3(0, 0, 1));
    sweep(c.m('brass'), spread(-1, 1, 15).map((a) => P(a * 0.72, 0.02 + 0.24 * Math.sqrt(Math.max(0, 1 - a * a * 0.9)), 0.03)), 0.003 * hs, hd, { cols: 5, caps: true });
    const mid = P(0, 0.52, 0.02), n = new Vector3(0, 0.05, 1).normalize();
    for (let i = 0; i < 12; i++) { if (c.ragged && i % 5 === 1) continue; const a = (i / 12) * TAU, d = new Vector3(Math.cos(a), Math.sin(a), 0); sweep(c.m('brass'), [mid.clone().addScaledVector(d, 0.011 * hs), mid.clone().addScaledVector(d, (i % 2 ? 0.027 : 0.034) * hs)], (f): [number, number] => [(0.0052 - 0.0036 * f) * hs, 0.0024 * hs], hd, { cols: 5, caps: true, up: n }); }
    ball(c.m('brass'), facing(mid.clone().addScaledVector(n, 0.002), n, [0.014 * hs, 0.014 * hs, 0.005 * hs]), hd, { rows: 5, cols: 12 });
    if (!c.torn) ball(c.m('tuft'), facing(P(0, 1, -0.03).add(new Vector3(0, 0.012 * hs, 0)), new Vector3(0, 0, 1), [0.021 * hs, 0.024 * hs, 0.02 * hs]), hd, { rows: 7, cols: 12, warp: (q) => q.multiplyScalar(1 + 0.12 * noise1(q.x * 9 + q.y * 7)) });
  },
});

/** Rows of braid across the breast from a middle row of buttons, each with a loop at its end. */
function frogs(c: Ctx, braid: string, knob: string, t0: number, t1: number, n: number, wide: (f: number) => number, off: Fit, r = 0.0036): void {
  const t = c.t.torso, L = t.length;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1), y = lerp(t0, t1, f), w = wide(f), lost = c.ragged && i % 4 === 2;
    for (const s of [1, -1]) {
      if (lost && s > 0) continue;
      // out in a pair of cords, round a loop at the end and back
      piping(c, braid, t, (k) => { const u = k < 0.5 ? k * 2 : 2 - k * 2, up = (k < 0.5 ? 1 : -1) * (0.0032 + 0.0048 * smoothstep(0.78, 0.93, u)) * (u > 0.995 ? 0 : 1); return [y + up / L, FRONT + s * (0.03 + w * u)]; }, (th, tt) => off(th, tt) + 0.0016, r * 0.86, 28, 5);
      if (i % 2 === 0) button(c, knob, y, FRONT + s * (w * 0.55), off(FRONT + s * w * 0.55, y) + 0.0054, 0.0056);
    }
    button(c, knob, y, FRONT, off(FRONT, y) + 0.0054, 0.0066);
  }
}

registerPart({
  id: 'hussarjacket',
  slot: 'top',
  ...filed('sail steam europe | fantasy'),
  label: 'Braided jacket',
  about: 'A jacket cut off at the waist and laced shut with row upon row of white cord, a knot of it on each cuff and more down the seams of the back: light cavalry, who rode ahead of everybody else and dressed as if somebody were waiting where they went.',
  walks: ['guard', 'performer', 'gentry'],
  tags: ['outer', 'thicksleeves'],
  channels: { main: { label: 'Cloth', color: '#2b3f78', kind: 'felt' }, braid: { label: 'Cord', color: '#ece6d4' }, collar: { label: 'Collar & cuffs', color: '#a8322c', kind: 'felt' }, buttons: { label: 'Buttons', color: '#d6b04c', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.002, fit: Fit = () => O, nk = t.m('neckBase', 0.002), neck: Line = () => nk;
    const hem = (th: number) => t.m('belt', 0.012 - 0.03 * near(th, FRONT, 0.7) - 0.02 * near(th, BACK, 0.5));
    c.loft('main', t, { from: hem, to: neck, rows: 40, lipStart: 0.007, lipEnd: 0.004, offset: O });
    piping(c, 'braid', t, (f) => [hem(f * TAU) + 0.006 / L, f * TAU], O + 0.001, 0.0036, 44, 5);
    band(c, 'collar', t, nk - 0.006 / L, nk + 0.036 / L, O + 0.001, 0.003, { theta: [FRONT + 0.05, FRONT + TAU - 0.05], cols: 32 });
    piping(c, 'braid', t, (f) => [nk + 0.034 / L, lerp(FRONT + 0.06, FRONT + TAU - 0.06, f)], O + 0.003, 0.003, 36, 5);
    frogs(c, 'braid', 'buttons', t.m('belt', 0.03), nk - 0.026 / L, c.torn ? 6 : 8, (f) => lerp(0.36, 0.86, smoothstep(0, 0.8, f)), fit);
    // down the back: two cords that part from the waist to the shoulders
    for (const s of [1, -1]) piping(c, 'braid', t, (f) => [lerp(t.m('belt', 0.0), t.m('shoulder', -0.07), f), BACK + s * (0.16 + 0.55 * f * f)], O + 0.001, 0.0034, 18, 5);
    bodyLines(c, 'ink', fit, t.m('waist', -0.02), { front: 0 });
    const end = arm.m('wrist', -0.01), sl = fitted(c, O - 0.003, { tight: 0.002, slack: 0.006, folds: 0.004 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    c.sides((side) => {
      const tube = c.tube('arm', side), up = (th: number) => end - (0.045 + 0.05 * near(th, 90 * DEG, 0.9)) / AL;
      c.loft('collar', tube, { from: up, to: end + 0.003 / AL, steps: 5, cols: 26, lipStart: 0.002, lipEnd: 0.003, offset: (_k, th, tt) => sl(th, tt) + 0.0018 });
      piping(c, 'braid', tube, (f) => [up(f * TAU), f * TAU], (th, tt) => sl(th, tt) + 0.0028, 0.0032, 40, 5);
      // the knot over it: a loop up the arm and one to each side
      if (!c.ragged) for (const [dy, dx, h, w] of [[0.115, 0, 0.034, 0.2], [0.095, 0.34, 0.017, 0.2], [0.095, -0.34, 0.017, 0.2]] as const) piping(c, 'braid', tube, (f) => [end - (dy + h * Math.cos(f * TAU)) / AL, 90 * DEG + dx + w * Math.sin(f * TAU)], (th, tt) => sl(th, tt) + 0.001, 0.003, 18, 5);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('belt', 0.01), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'pelisse',
  slot: 'cape',
  ...filed('sail steam europe | fantasy'),
  label: 'Jacket slung from the shoulder',
  about: 'A second jacket, lined and edged with fur, that is hardly ever put on: it hangs from the left shoulder by a cord, its empty sleeve swinging, and is there for the cold, for a sabre cut from that side, and above all for the look of it.',
  walks: ['guard', 'performer', 'gentry'],
  channels: { main: { label: 'Cloth', color: '#a8322c', kind: 'felt' }, lining: { label: 'Fur lining', color: '#d9cdb4', kind: 'fur' }, braid: { label: 'Cord', color: '#ece6d4' }, clasp: { label: 'Buttons', color: '#d6b04c', kind: 'metal' } },
  build(c) {
    const d = c.d, k = cloak(c, 'main', 'lining', { hemY: d.hipY + (c.torn ? 0.12 : 0.03), hemW: 0.17, folds: 1, foldDepth: 0.01, lean: 0.12, noYoke: true, span: [-0.22, 1] });
    const skin = capeSkin(c), by = (p: Vector3) => skin(p.y), q = new Vector3();
    // fur along the top, the hem and both edges
    const ring = [...spread(-0.22, 1, 12).map((a) => [a, 0.0]), ...spread(0.06, 1, 12).map((v) => [1, v]), ...spread(0.86, -0.22, 10).map((a) => [a, 1]), ...spread(0.94, 0.06, 12).map((v) => [-0.22, v])].map(([a, v]) => k.point(a, Math.max(0.004, v), -0.006, new Vector3()));
    sweep(c.m('lining'), ring, (f) => 0.0125 + 0.0028 * noise1(f * 60), (p) => by(p), { cols: 7, closed: true });
    // rows of cord on what is its breast, turned outward
    for (let i = 0; i < 6; i++) { if (c.ragged && i === 3) continue; const v = 0.12 + i * 0.13, pts = spread(0.0, 0.8, 9).map((a) => k.point(a, v, -0.0055, new Vector3())); sweep(c.m('braid'), pts, 0.0044, (p) => by(p), { cols: 5, caps: true }); ball(c.m('clasp'), facing(k.point(0.0, v, -0.009, q).clone(), new Vector3(0, 0, -1), [0.0075, 0.0075, 0.005]), by(q), { rows: 4, cols: 8 }); }
    // the empty sleeve down the left side
    const sh = k.point(0.92, 0.03, -0.012, new Vector3()), low = k.point(1.06, 0.98, -0.02, new Vector3());
    sweep(c.m('main'), [sh, sh.clone().lerp(low, 0.35).add(new Vector3(0.024, 0, 0.01)), sh.clone().lerp(low, 0.7).add(new Vector3(0.03, 0, 0.012)), low.clone().add(new Vector3(0.02, 0, 0.008))], (f): [number, number] => [0.036 - 0.004 * f, 0.013], (p) => by(p), { cols: 10, caps: true, up: new Vector3(1, 0, 0) });
    ball(c.m('lining'), xf(low.clone().add(new Vector3(0.02, 0.0, 0.008)).toArray() as [number, number, number], [0, 0.3, 0], [0.041, 0.016, 0.021]), by(low), { rows: 5, cols: 12 });
    // the cord that carries it, from the left shoulder round the neck under the right arm
    slingStrap(c, 'braid', sling(c, { hi: d.shoulderY + 0.03, lo: d.chestY - 0.03, top: 20 * DEG, extra: 0.004 }), 0.0055, 0.0055);
  },
});

/** A ring of cloth over the shoulders, open down the front, `drop` long and `gap` off the body. */
function shoulderCape(c: Ctx, channel: string, ink: string, drop: number, gap: number, seed = 0): void {
  const dr = drape(c, gap, gap + 0.002, 0.098), reach = (phi: number) => drop * (1 - 0.1 * Math.abs(Math.cos(phi)) + 0.08 * near(phi, BACK, 1.2)) - (c.ragged ? 0.02 * Math.abs(noise1(phi * 6 + seed)) : 0);
  drapeSheet(c, channel, dr, () => 0.01, reach, (phi, v) => 0.002 * Math.sin(v * 5 + 2 * Math.cos(phi * 3)) * v, { rows: 9, cols: 72, lip: 0.005 });
  const p = (phi: number, s: number) => dr.at(phi, s, 0.0012, new Vector3());
  sweep(c.m(ink), spread(0.02, reach(FRONT), 9).map((s) => p(FRONT, s)), 0.0022, (q) => dr.skin(q), { cols: 4 });
  sweep(c.m(ink), spread(0, 1, 60).map((u) => { const phi = drapePhi(u); return p(phi, reach(phi) - 0.012); }), 0.0012, (q) => dr.skin(q), { cols: 3, closed: true });
}

registerPart({
  id: 'redingote',
  slot: 'top',
  ...filed('sail steam europe'),
  label: 'Coat with three capes',
  about: 'A long close coat in two rows of buttons, its collar high enough to turn up round the ears, and on its shoulders three capes one over the other like slates on a roof, so that rain runs off on a box seat for twelve hours: coachmen first, and then anybody who wanted to look like one.',
  walks: ['traveller', 'gentry', 'rogue', 'labourer', 'guard'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Broadcloth', color: '#6b5236', kind: 'felt' }, trim: { label: 'Collar & cuffs', color: '#3e2f22', kind: 'felt' }, buttons: { label: 'Buttons', color: '#c9a44a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer, neck: Line = (th) => t.m('neckBase', -0.002 - 0.03 * Math.pow(near(th, FRONT, 0.5), 1.2));
    const { fit, shape, waist, sl } = longCoat(c, { length: c.torn ? 0.42 : 0.7, flare: 0.26, neck, O });
    const edge = FRONT - 0.34;
    ridge(c, 'main', t, waist, neck(edge) - 0.01 / L, edge, 0.04, (_k, th, tt) => fit(th, tt), 0.003, 40);
    skirt(c, 'main', { ...shape, theta: [edge - 0.04, edge + 0.04], range: [0, 0.98], extra: 0.003, lip: 0, cols: 2 });
    for (const s of [1, -1]) buttonRow(c, 'buttons', waist + 0.015 / L, t.m('chest', -0.01), c.ragged ? 3 : 4, FRONT + s * 0.25, O + 0.0034, 0.0078, s + 7);
    skirtLines(c, 'ink', shape, [BACK, FRONT + 1.5, FRONT - 1.5], [0.04, 0.96]);
    rivets(c, 'buttons', t, waist + 0.004 / L, [BACK - 0.2, BACK + 0.2], O + 0.003, 0.0068);
    bodyLines(c, 'ink', fit, waist + 0.02 / L, { front: 0 });
    // the capes: each a ring of cloth that lies on the shoulders and the upper arms, the lowest first
    for (let i = c.torn ? 1 : 0; i < 3; i++) shoulderCape(c, 'main', 'ink', 0.225 - 0.045 * i, O + 0.006 + 0.0062 * i, i);
    turnCollar(c, 'trim', O + 0.021, { gap: 0.15, leaf: 0.05, point: 0.05, roll: 0.02, spread: 0.7 });
    c.sides((side) => { const tube = c.tube('arm', side), w = arm.m('wrist', -0.012); band(c, 'trim', tube, w - 0.07 / AL, w + 0.002 / AL, sl(0, w) + 0.0004, 0.0036); if (!c.ragged) rivets(c, 'buttons', tube, w - 0.035 / AL, [185 * DEG, 215 * DEG], sl(0, w) + 0.0042, 0.005); });
  },
  covers: coatCovers,
});

registerPart({
  id: 'bustledress',
  slot: 'top',
  ...filed('steam europe'),
  label: 'Bustle dress',
  about: 'A walking dress that is all front from the front and all back from the side: a boned bodice buttoned to the chin, a narrow skirt with a pleated foot, an apron of the same silk drawn up over it, and behind, on a cage nobody mentions, a shelf of cloth in puffs with a bow on it. She sits on the edge of the chair.',
  walks: ['gentry', 'learned', 'townsfolk', 'performer'],
  frame: 'feminine',
  tags: ['skirted', 'longsleeve', 'thicksleeves'],
  channels: { main: { label: 'Silk', color: '#54375c', kind: 'felt' }, drape: { label: 'Apron & bustle', color: '#7a5884' }, trim: { label: 'Pleats & bow', color: '#2a1f30' }, lace: { label: 'Collar & cuffs', color: '#f1ebdd' }, buttons: { label: 'Buttons', color: '#d2b56a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.0014, waist = t.m('waist', -0.03), fit: Fit = () => O, nk = t.m('neckBase', 0.004), neck: Line = () => nk;
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    c.loft('main', t, { from: nk - 0.01 / L, to: t.m('neckMid', 0.012), rows: 6, cols: 40, tear: false, lipEnd: 0.003, offset: (k) => lerp(O, 0.006, k) });
    c.loft('lace', t, { from: t.m('neckMid', 0.006), to: t.m('neckMid', 0.024), rows: 3, cols: 72, tear: false, lipEnd: 0.002, offset: (k, th) => 0.0058 + 0.005 * k + 0.0018 * k * Math.sin(th * 24) });
    buttonRow(c, 'buttons', waist + 0.02 / L, nk - 0.012 / L, c.ragged ? 7 : 10, FRONT, O + 0.0022, 0.0048, 5);
    strokes(c, 'ink', t, O + 0.0005, [[waist, nk, FRONT, FRONT]], { taper: false, width: 0.0014, n: 12 });
    for (const s of [1, -1]) strokes(c, 'ink', t, O + 0.0005, [[waist + 0.01 / L, t.m('chest', -0.05), FRONT + s * 0.24, FRONT + s * 0.46], [waist + 0.01 / L, t.m('chest', 0.02), BACK + s * 0.2, BACK + s * 0.45]], { taper: false, width: 0.0014, n: 10 });
    bustLines(c, 'ink', fit, { under: false });
    // the shelf behind: out a forearm's length below the waist, and down from there in a slope
    const top = t.sOf(waist), shelf = (th: number, y: number, k = 1) => { const s = Math.pow(near(th, BACK, 1.25), 1.2), d = top - y; return O + 0.003 + k * s * (c.torn ? 0.1 : 0.17) * smoothstep(0, 0.075, d) * (1 - 0.42 * smoothstep(0.1, 0.6, d)); };
    const shape: SkirtOpts = { top, hem: c.torn ? 0.16 : 0.03, offset: O + 0.003, flare: 0.16, bloom: 0.004, stiff: 0.32, pleats: 8, pleatDepth: 0.008, cols: 60, rows: 22, clear: 0.05, over: (th, y) => shelf(th, y), hemFn: c.ragged ? (th) => -0.03 * Math.abs(Math.sin(th * 3.5)) : undefined };
    skirt(c, 'main', shape);
    // the pleated foot, and a band over it
    skirt(c, 'trim', { ...shape, range: [0.86, 1], extra: 0.0055, lip: 0.004, pleats: 46, pleatDepth: 0.006, sharp: true, cols: 140 });
    if (!c.ragged) skirt(c, 'drape', { ...shape, range: [0.838, 0.866], extra: 0.0085, lip: 0.002, pleats: 0 });
    // the apron, drawn up at both sides: its edge hangs in a curve from the seat round the front
    const apron = (th: number) => { const f = near(th, FRONT, 2.2); return -0.02 + 0.33 * Math.pow(f, 1.3); };
    skirt(c, 'drape', { ...shape, hem: top - 0.2, range: [0, 1], extra: 0.007, lip: 0.006, pleats: 0, theta: [FRONT - 2.1, FRONT + 2.1], hemFn: (th) => apron(th), rows: 12, over: (th, y) => shelf(th, y) + 0.003 });
    for (const [a, b] of [[0.32, 0.6], [0.58, 0.95]] as const) for (const s of [1, -1]) skirt(c, 'ink', { ...shape, hem: top - 0.2, range: [a, b], extra: 0.0082, lip: 0, cols: 2, rows: 8, pleats: 0, theta: [FRONT + s * (1.75 - a) - 0.008, FRONT + s * (1.75 - a) + 0.008], hemFn: (th) => apron(th), over: (th, y) => shelf(th, y) + 0.003 });
    // the puffs behind, three down, and the bow where they start
    skirt(c, 'main', { ...shape, unseen: true, sewn: (at) => {
      for (let i = 0; i < (c.torn ? 2 : 3); i++) for (const u of [-0.42, 0, 0.42]) { const m = at(BACK + u * (1 - 0.1 * i), 0.1 + 0.125 * i, 0.004 + 0.004 * (u ? 0 : 1)); ball(c.m('drape'), facing(m.p, m.n, [0.094 - 0.004 * i, 0.07, 0.036]), m.s, { rows: 8, cols: 14, warp: (q) => { q.y -= 0.22 * (1 - q.x * q.x); q.z *= 1 + 0.05 * Math.cos(q.x * 9); } }); }
      if (c.ragged) return;
      const b = at(BACK, 0.055, 0.035);
      for (const e of [1, -1]) { ball(c.m('trim'), facing(b.p.clone().add(new Vector3(e * 0.058, 0.012, 0)), b.n, [0.056, 0.032, 0.015], e * 0.3), b.s, { rows: 5, cols: 12 }); sweep(c.m('trim'), [0, 0.35, 0.7, 1].map((f) => at(BACK + e * 0.09 * f, 0.06 + 0.34 * f, 0.036 + 0.012 * Math.sin(Math.PI * f)).p), (): [number, number] => [0.021, 0.0026], (p) => { return b.s; }, { cols: 6, caps: true, up: b.n }); }
      ball(c.m('trim'), facing(b.p.clone().addScaledVector(b.n, 0.006), b.n, [0.017, 0.021, 0.014]), b.s, { rows: 5, cols: 9 });
    } });
    band(c, 'trim', t, waist - 0.012 / L, waist + 0.012 / L, O + 0.002, 0.003);
    // close sleeves, high at the shoulder
    const w = arm.m('wrist', -0.012), sl = fitted(c, O, { tight: 0.002, slack: 0.004, folds: 0.002 });
    fittedSleeves(c, 'main', w, sl, { ink: 'ink', neck });
    c.sides((side) => { const tube = c.tube('arm', side); band(c, 'trim', tube, w - 0.05 / AL, w - 0.004 / AL, sl(0, w) + 0.0006, 0.0028); c.loft('lace', tube, { from: w - 0.004 / AL, to: w + 0.018 / AL, rows: 3, cols: 40, tear: false, lipEnd: 0.002, offset: (k, th) => sl(th, w) + 0.0005 + 0.006 * k + 0.0016 * k * Math.sin(th * 12) }); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('neckBase', 0.0)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'saloondress',
  slot: 'top',
  ...filed('steam frontier | steam europe'),
  label: 'Saloon dress',
  about: 'A satin bodice laced tight, off the shoulders and edged with black frills, and a skirt that is up at the knee in front and down at the heel behind, over more frills than there is skirt. It is for dancing on a stage the size of a door, and it has been mended after most Saturdays.',
  walks: ['performer', 'townsfolk', 'rogue'],
  frame: 'feminine',
  tags: ['skirted', 'lowneck', 'fitted'],
  channels: { main: { label: 'Satin', color: '#a31f3a', kind: 'felt' }, frill: { label: 'Frills', color: '#1f1a20' }, under: { label: 'Underskirt', color: '#efe3d2' }, lace: { label: 'Lacing', color: '#e9d9b0' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top + 0.0014, waist = t.m('waist', -0.035), fit: Fit = () => O;
    underBriefs(c, 'frill');
    const line = strapLine(c, 0.13, 0.115, 0.13, 1.0, 0.0), neck = (th: number) => Math.min(line(th), t.m('chest', 0.05 + 0.018 * Math.abs(Math.cos(th))) - (0.018 * near(th, FRONT, 0.35)) / L);
    bodice(c, 'main', waist, neck, O);
    c.loft('frill', t, { from: (th) => neck(th) - 0.016 / L, to: (th) => neck(th) + 0.016 / L, rows: 5, cols: 88, tear: false, lipEnd: 0.002, offset: (k, th) => O + 0.002 + 0.006 * k + 0.0028 * k * Math.sin(th * 28) });
    // the lacing down the front between two bones
    for (const s of [1, -1]) { ridge(c, 'frill', t, waist, neck(FRONT) - 0.02 / L, FRONT + s * 0.15, 0.035, fit, 0.0026, 20); strokes(c, 'ink', t, O + 0.0005, [[waist + 0.01 / L, t.m('chest', -0.05), FRONT + s * 0.42, FRONT + s * 0.6], [waist + 0.01 / L, t.m('chest', 0.0), BACK + s * 0.3, BACK + s * 0.55]], { taper: false, width: 0.0014, n: 10 }); }
    for (let i = 0; i < 6; i++) { if (c.ragged && i % 3 === 1) continue; const a = lerp(waist + 0.012 / L, neck(FRONT) - 0.045 / L, i / 5), b = a + 0.02 / L; strokes(c, 'lace', t, O + 0.0036, [[a, b, FRONT - 0.15, FRONT + 0.15], [b, a, FRONT - 0.15, FRONT + 0.15]], { taper: false, width: 0.0022, n: 5 }); }
    bustLines(c, 'ink', fit, { under: false });
    // short at the knee in front, long behind
    const front = 0.52, high = (th: number) => (front - 0.12) * Math.pow(1 - near(th, FRONT, 2.4), 1.1) + (c.ragged ? 0.025 * Math.abs(Math.sin(th * 5)) : 0);
    const shape: SkirtOpts = { top: t.sOf(waist), hem: front, offset: O + 0.005, flare: 0.34, bloom: 0.025, pleats: 12, pleatDepth: 0.012, cols: 64, rows: 16, clear: 0.04, hemFn: high };
    skirt(c, 'under', { ...shape, hem: front - 0.03, extra: -0.004, lip: 0.005, pleats: 26, pleatDepth: 0.009, cols: 104 });
    skirt(c, 'main', shape);
    for (const r of (c.torn ? [[0.93, 1.01]] : [[0.66, 0.76], [0.93, 1.01]]) as [number, number][]) skirt(c, 'frill', { ...shape, range: r, extra: 0.006, lip: 0.004, pleats: 34, pleatDepth: 0.007, cols: 120 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.05, 0.62]);
    // hitched up on one hip by a bow
    skirt(c, 'main', { ...shape, unseen: true, sewn: (at) => { if (c.torn) return; const b = at(0.42, 0.24, 0.014); for (const e of [1, -1]) { ball(c.m('frill'), facing(b.p.clone().addScaledVector(new Vector3().crossVectors(new Vector3(0, 1, 0), b.n).normalize(), e * 0.036), b.n, [0.034, 0.021, 0.011], e * 0.3), b.s, { rows: 5, cols: 10 }); } ball(c.m('lace'), facing(b.p.clone().addScaledVector(b.n, 0.006), b.n, [0.011, 0.013, 0.009]), b.s, { rows: 4, cols: 8 }); } });
    band(c, 'frill', t, waist - 0.014 / L, waist + 0.012 / L, O + 0.002, 0.003);
    // a drop of frill round each upper arm
    c.sides((side) => { const tube = c.tube('arm', side), a = c.t.armL.m('shoulder', 0.045), AL = tube.length; c.loft('frill', tube, { from: a - 0.014 / AL, to: a + 0.026 / AL, rows: 5, cols: 40, tear: false, lipStart: 0.003, lipEnd: 0.002, offset: (k, th) => 0.006 + 0.012 * k + 0.0026 * k * Math.sin(th * 13) }); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.035), c.t.torso.m('chest', 0.02)), ...underBriefsCovers(c)],
});

registerPart({
  id: 'nursecape',
  slot: 'cape',
  ...filed('steam-modern europe'),
  label: 'Nurse\'s cape',
  about: 'A short round cape of navy wool with a red lining, buttoned at the throat and held by two straps that cross on the breast, thrown over the uniform to walk from one ward to another across a yard at four in the morning.',
  walks: ['learned', 'labourer'],
  channels: { main: { label: 'Wool', color: '#22304f', kind: 'felt' }, lining: { label: 'Lining & straps', color: '#b3262e' }, buttons: { label: 'Buttons', color: '#c9a44a', kind: 'metal' }, ink: INK },
  build(c) {
    const d = c.d, t = c.t.torso, L = t.length, k = cloak(c, 'main', 'lining', { hemY: d.hipY + (c.torn ? 0.16 : 0.07), hemW: 0.27, folds: 3, foldDepth: 0.018, lean: 0.09, ink: 'ink', hemFn: c.ragged ? (a) => 1 - 0.05 * Math.abs(noise1(a * 7)) : (a) => 1 - 0.05 * a * a });
    // the straps: from under each edge of the cape over the breast to the other side of the waist
    const y0 = t.m('chest', 0.075), y1 = t.m('waist', 0.0), G = topGap(c);
    for (const s of c.torn ? [1] : [1, -1]) {
      const pts = spread(0, 1, 14).map((f) => { const th = FRONT + s * lerp(-0.95, 1.12, f), tt = lerp(y0, y1, f); return on(t, tt, th, G + 0.0042 + (s > 0 ? 0.0032 : 0) * near(th, FRONT, 0.3)); });
      ribbon(c.m('lining'), pts, 0.0145, 0.0028, (p) => skinAt(t, t.tOf(p.y)));
    }
    // a stand of the same wool at the neck, two buttons
    c.loft('main', t, { from: t.m('neckBase', -0.006), to: t.m('neckBase', 0.032), theta: [FRONT + 0.16, FRONT + TAU - 0.16], rows: 5, cols: 30, tear: false, lipEnd: 0.005, offset: (kk) => k.gap - 0.003 + 0.004 * kk });
    for (const s of [1, -1]) { const e = k.edge(FRONT + s * 0.3) + 0.016 / L, p = k.yoke(e, FRONT + s * 0.3, 0.004, new Vector3()), n = new Vector3(); t.surf(e, FRONT + s * 0.3, new Vector3(), n); ball(c.m('buttons'), facing(p, n, [0.0105, 0.0105, 0.006]), skinAt(t, e), { rows: 5, cols: 10 }); }
  },
});

registerPart({
  id: 'nurseveil',
  slot: 'hat',
  ...filed('steam-modern europe'),
  label: 'Nurse\'s veil',
  about: 'A square of white starched linen folded back from the brow in a broad band, pinned over the hair and hanging to the shoulder blades: from the time when a hospital was half a convent and a clean head was the first rule of both.',
  walks: ['learned', 'labourer'],
  frame: 'feminine',
  channels: { main: { label: 'Linen', color: '#f4f2ec' }, band: { label: 'Fold', color: '#ffffff' }, mark: { label: 'Mark', color: '#b3262e' }, ink: INK },
  tags: ['hood-up'],
  hat: { hair: 'tuck', line: 0.74 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), head = c.t.head, b = lineOf(c), g = gapOf(c, b) + 0.002;
    // from the hairline over the crown; behind the ears it goes over into what hangs
    const edge = (th: number) => lerp(0.3, b + 0.02, Math.pow(hnear(th, FRONT, 1.75), 0.45));
    dome(c, 'main', edge, (k, th) => g + 0.004 * hs + 0.012 * hs * near(th, BACK, 1.8) * (1 - k), undefined, 40, 18);
    curtain(c, 'main', { a0: 82, top: 0.34, bottom: () => c.d.shoulderY + (c.torn ? 0.05 : -0.13), gap: (a) => (g + 0.011 * hs + 0.02 * smoothstep(95, 165, a)) / hs, thick: 0.004, hang: 0.3, rows: 10, cols: 30 });
    c.loft('band', head, { from: (th) => edge(th) - 0.012, to: (th) => edge(th) + 0.115 * Math.pow(hnear(th, FRONT, 1.85), 0.5), theta: [FRONT - 1.62, FRONT + 1.62], rows: 5, cols: 34, tear: false, lipStart: 0.004, lipEnd: 0.004, offset: (k) => g + 0.0065 * hs + 0.004 * hs * Math.sin(Math.PI * k) });
    piping(c, 'ink', head, (f) => { const th = lerp(FRONT - 1.55, FRONT + 1.55, f); return [edge(th) + 0.05 * Math.pow(hnear(th, FRONT, 1.85), 0.5), th]; }, g + 0.0108 * hs, 0.0009 * hs, 24, 3);
    // a small plain bar over the brow
    if (!c.ragged) { const m = on(head, edge(FRONT) + 0.055, FRONT, g + 0.011 * hs); ball(c.m('mark'), facing(m.p, m.n, [0.017 * hs, 0.0048 * hs, 0.002 * hs]), hd, { rows: 3, cols: 8, warp: (q) => q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), 0.7)) }); }
  },
});

registerPart({
  id: 'plusfours',
  slot: 'bottom',
  ...filed('machine europe | modern'),
  label: 'Plus fours & argyle socks',
  about: 'Tweed knickerbockers cut four inches longer than they need be, so that they fall over the band below the knee in a bag, and knitted stockings in lozenges under them. For golf, for grouse, for a bicycle, and for an uncle with a theory.',
  walks: ['gentry', 'learned', 'traveller', 'performer'],
  tags: ['trousers', 'full'],
  channels: { main: { label: 'Tweed', color: '#8a7350', kind: 'check' }, sock: { label: 'Stockings', color: '#c9b78e', kind: 'knit' }, lozenge: { label: 'Lozenges', color: '#8c3b2e', kind: 'knit' }, belt: { label: 'Belt', color: '#4a3020', kind: 'leather' }, buckle: { label: 'Buckle', color: '#c9b37a', kind: 'metal' }, ink: INK },
  build(c) {
    const B = LAYER.bottom + 0.001, leg = c.t.legL, L = leg.length, top = seat(c, 'main', B), band0 = leg.m('knee', 0.085), end = leg.m('knee', 0.125), full = (t: number) => Math.pow(Math.max(0, Math.sin(Math.PI * smoothstep(0.02, 1, t / end) * 0.94)), 0.75);
    const off: Fit = (th, t) => B + full(t) * (0.026 + 0.004 * Math.sin(th * 5 + t * 22)) * (0.7 + 0.3 * smoothstep(leg.m('knee', -0.12), leg.m('knee', 0.07), t));
    trouserLegs(c, 'main', end, (_k, th, t) => off(th, t), 0.012, finer(leg, leg.m('knee'), 28, 0.12));
    const S = LAYER.under + 0.0014, low = leg.m('ankle', 0.012);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), down = c.ragged && sgn > 0, from = down ? leg.m('calf', 0.06) : band0;
      c.loft('sock', tube, { from, to: low, offset: S, rows: 22 });
      if (down) for (let i = 0; i < 2; i++) band(c, 'sock', tube, from + (i * 0.022 - 0.006) / L, from + (i * 0.022 + 0.02) / L, S, 0.006 - 0.002 * i, { steps: 5 });
      // two rows of lozenges round the calf, a thin line crossing between them
      const n = 5, y0 = leg.m('calf', -0.02), y1 = leg.m('calf', 0.075), y2 = leg.m('calf', 0.17);
      for (let i = 0; i < n; i++) for (const [y, a] of [[y0, 0], [y1, 0.5], [y2, 0]] as const) { if (y < from + 0.03 / L) continue; lozenge(c, 'lozenge', tube, y, ((i + a) / n) * TAU, 0.044, TAU / n / 2.35, (th, tt) => { return S + 0.0009; }); }
      const list: Stroke[] = [];
      for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * TAU, w = TAU / n / 2; list.push([y0, y1, a - w, a], [y0, y1, a + w, a], [y1, y2, a, a - w], [y1, y2, a, a + w]); }
      if (!down) strokes(c, 'ink', tube, S + 0.0014, list, { taper: false, width: 0.0008, n: 6 });
      legLines(c, 'ink', tube, sgn, off, end, { stack: false });
      const g: Stroke[] = []; for (let i = 0; i < 9; i++) { const a = (i + 0.5) * (TAU / 9); g.push([end - 0.012 / L, end - (0.05 + 0.02 * (i % 3)) / L, a, a + 0.05 * (i % 2 ? 1 : -1)]); }
      strokes(c, 'ink', tube, off, g, { width: 0.0022 });
    });
    tailoring(c, 'main', top, LAYER.bottom, { loops: true, ink: 'ink' });
    band(c, 'belt', t2(c), top - 0.03, top - 0.004, LAYER.bottom, 0.003);
    const b = on(c.t.torso, top - 0.017, FRONT, LAYER.bottom + 0.005); ball(c.m('buckle'), facing(b.p, b.n, [0.017, 0.013, 0.003]), skinAt(c.t.torso, top), { rows: 3, cols: 8, warp: (q) => q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), 0.7)) });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...(c.ragged ? legCover(c.t.legL.m('knee', 0.1)) : legCover(c.t.legL.m('ankle', 0.012)))],
});
const t2 = (c: Ctx) => c.t.torso;

registerPart({
  id: 'argylevest',
  slot: 'top',
  ...filed('machine europe | modern'),
  label: 'Argyle pullover',
  about: 'A knitted pullover without sleeves, a row of lozenges across the front, over a shirt and a knotted tie: the golf club, the geography lesson, the uncle at Christmas and, two generations later, a guitarist who means it as a joke.',
  walks: ['gentry', 'learned', 'townsfolk', 'performer'],
  tags: ['ease', 'sleeves'],
  channels: { main: { label: 'Knit', color: '#d0c096', kind: 'knit' }, lozenge: { label: 'Lozenges', color: '#8c3b2e', kind: 'knit' }, second: { label: 'Second lozenges', color: '#3f5a4a', kind: 'knit' }, rib: { label: 'Ribbing', color: '#8c3b2e', kind: 'knit' }, shirt: { label: 'Shirt', color: '#f2efe6' }, tie: { label: 'Tie', color: '#3f5a4a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.outer - 0.002, S = LAYER.top - 0.002, ease = torsoEase(c, 0.4), shirtNeck = neckline(c, 0.004);
    // the shirt: sleeves, collar, and what shows in the V
    bodice(c, 'shirt', t.m('chest', -0.05), shirtNeck, S);
    const w = arm.m('wrist', -0.012), sl = fitted(c, S, { tight: 0.004, slack: 0.006, folds: 0.003 });
    fittedSleeves(c, 'shirt', w, sl, { ink: 'ink', neck: shirtNeck });
    cuffs(c, 'shirt', w, sl(0, w) - 0.001, 0.032, 0.004);
    // the knit: a V at the neck, cut away at the arms
    const line: Line = (th) => { let q = Math.abs(th - FRONT) % TAU; if (q > Math.PI) q = TAU - q; return t.m('collar', 0.006 - 0.11 * (near(th, 0, 1.0) + near(th, Math.PI, 1.0)) - 0.17 * Math.max(0, 1 - q / 0.7)); };
    const hem = t.m('hips', 0.03), fit: Fit = (th, tt) => O + ease(th, tt) + 0.006 * (near(th, 0, 1.25) + near(th, Math.PI, 1.25)) * smoothstep(t.m('chest', -0.02), t.m('chest', 0.05), tt) - 0.004 * (1 - smoothstep(hem + 0.03 / L, hem + 0.08 / L, tt));
    c.loft('main', t, { from: hem, to: line, rows: 40, cols: 60, lipStart: 0.007, lipEnd: 0.005, offset: (_k, th, tt) => fit(th, tt) });
    c.loft('rib', t, { from: (th) => line(th) - 0.014 / L, to: (th) => line(th) + 0.004 / L, steps: 4, cols: 72, tear: false, offset: (k, th, tt) => fit(th, tt) + 0.0008 + 0.003 * Math.sin(Math.PI * k) });
    c.loft('rib', t, { from: hem - 0.002 / L, to: hem + 0.045 / L, steps: 4, cols: 88, tear: false, offset: (k, th, tt) => fit(th, tt) + 0.0006 + 0.0022 * Math.sin(Math.PI * k) + 0.0006 * Math.cos(th * 44) });
    // two rows of lozenges in front, the second half a step across
    const y0 = t.m('waist', 0.035), dy = 0.062;
    for (const [r, m] of [[0, [-0.62, 0, 0.62]], [1, [-0.93, -0.31, 0.31, 0.93]], [-1, [-0.93, -0.31, 0.31, 0.93]]] as const) for (const a of m) { const y = y0 + (r * dy) / L; if (y + dy / L > line(FRONT + a) - 0.012 / L) continue; lozenge(c, r ? 'second' : 'lozenge', t, y, FRONT + a, dy * 0.94, 0.29, (th, tt) => fit(th, tt) + 0.0012); }
    bodyLines(c, 'ink', fit, hem + 0.05 / L, { front: 0 });
    // the collar and the tie
    c.loft('shirt', t, { from: t.m('neckBase', -0.028), to: t.m('neckBase', 0.02), theta: [FRONT + 0.08, FRONT + TAU - 0.08], steps: 6, tear: false, lipStart: 0.005, offset: (k, th) => LAYER.top + 0.001 + (0.011 + 0.01 * near(th, FRONT, 0.9)) * Math.pow(1 - k, 1.5) + 0.002 * k });
    if (c.torn) return;
    const k0 = t.m('neckBase', -0.012), kn = on(t, k0, FRONT, LAYER.top + 0.008); ball(c.m('tie'), facing(kn.p, kn.n, [0.0145, 0.016, 0.01]), skinAt(t, k0), { rows: 5, cols: 8, warp: (q) => void (q.x *= 1 + 0.28 * q.y) });
    c.loft('tie', t, { from: line(FRONT) - 0.02 / L, to: k0 - 0.006 / L, theta: [-1, 1], rows: 10, cols: 5, tear: false, warp: (p, _k, u, tt) => { const f = (k0 - tt) / (k0 - line(FRONT)), q = on(t, tt, FRONT + u * lerp(0.075, 0.17, Math.min(1, f)), S + 0.006 + 0.002 * (1 - u * u)); p.copy(q.p); } });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.04), c.t.torso.m('collar', -0.025)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'dufflecoat',
  slot: 'top',
  ...filed('machine europe | modern'),
  label: 'Duffel coat',
  about: 'A thick shapeless coat of camel wool with a hood, shut with wooden pegs through loops of rope because a hand in a glove can work those: a watch on a small ship\'s bridge first, a student at a march afterwards, a child whose mother chose it for ever after.',
  walks: ['learned', 'townsfolk', 'traveller', 'labourer'],
  tags: ['outer', 'skirted', 'thicksleeves', 'ease'],
  channels: { main: { label: 'Wool', color: '#b0884f', kind: 'felt' }, rope: { label: 'Loops', color: '#d9c9a0' }, peg: { label: 'Pegs', color: '#4f341f', kind: 'plastic' }, patch: { label: 'Peg patches', color: '#7a5a38', kind: 'leather' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer + 0.003, ease = torsoEase(c, 0.6), neck: Line = (th) => t.m('neckBase', 0.0 - 0.018 * near(th, FRONT, 0.5)), waist = t.m('hips', 0.0), fit: Fit = (th, tt) => O + ease(th, tt);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt));
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.2 : 0.3), offset: O + 0.004, flare: 0.05, pleats: 3, pleatDepth: 0.008, cols: 48, ...HIP_LENGTH, clear: 0.03 };
    skirt(c, 'main', shape);
    // the front laps over; the yoke is a second layer over the shoulders
    const e = FRONT - 0.16;
    ridge(c, 'main', t, waist, neck(e) - 0.01 / L, e, 0.045, (_k, th, tt) => fit(th, tt), 0.0034, 40);
    skirt(c, 'main', { ...shape, theta: [e - 0.045, e + 0.045], range: [0, 0.98], extra: 0.003, lip: 0, cols: 2 });
    const yoke = t.m('shoulder', -0.075);
    c.loft('main', t, { from: yoke, to: (th) => neck(th) - 0.004 / L, theta: [FRONT + 0.2, FRONT + TAU - 0.2], rows: 8, cols: 44, tear: false, lipStart: 0.004, offset: (_k, th, tt) => fit(th, tt) + 0.0028 });
    // four pegs in their loops
    const ys = [t.m('chest', 0.045), t.m('chest', -0.065), t.m('waist', -0.01), t.m('belt', -0.03)];
    ys.forEach((y, i) => {
      if (c.ragged && i === 2) return;
      for (const s of [1, -1]) { const a = FRONT + s * 0.3; c.loft('patch', t, { from: y - 0.019 / L, to: y + 0.019 / L, theta: [a - 0.07, a + 0.07], steps: 3, cols: 5, tear: false, lipStart: 0.002, lipEnd: 0.002, offset: (_k, th, tt) => fit(th, tt) + 0.003 }); piping(c, 'rope', t, (f) => { const u = f < 0.5 ? f * 2 : 2 - f * 2; return [y + ((f < 0.5 ? 1 : -1) * 0.0048 * (1 - Math.pow(u, 6))) / L, a - s * 0.3 * u]; }, (th, tt) => fit(th, tt) + 0.0052, 0.0028, 20, 5); }
      const q = on(t, y, FRONT + 0.02, fit(FRONT, y) + 0.011), sk = skinAt(t, y);
      sweep(c.m('peg'), spread(-1, 1, 7).map((f) => q.p.clone().add(new Vector3(0.027 * f, 0.002 * f, -0.002 * f * f))), (f) => 0.0036 + 0.0034 * Math.sin(Math.PI * lerp(0.1, 0.9, f)), sk, { cols: 7, caps: true });
    });
    // big square pockets on the skirts, a hood at the back
    for (const s of [1, -1]) { const m = FRONT + s * 0.82; skirt(c, 'main', { ...shape, theta: [m - 0.3, m + 0.3], range: [0.14, 0.82], extra: 0.0042, lip: 0.003, cols: 8 }); skirt(c, 'ink', { ...shape, theta: [m - 0.29, m + 0.29], range: [0.25, 0.262], extra: 0.0055, lip: 0, cols: 8 }); }
    bodyLines(c, 'ink', fit, t.m('waist', -0.02), { front: 0 });
    restingHood(c, 'main', neck, O + 0.002, undefined, 1.05);
    const w = arm.m('wrist', -0.006), sl = fitted(c, O - 0.002, { tight: 0.005, slack: 0.009, folds: 0.004 });
    fittedSleeves(c, 'main', w, sl, { ink: 'ink', neck, lip: 0.007 });
    c.sides((side) => strokes(c, 'ink', c.tube('arm', side), (th, tt) => sl(th, tt) + 0.0004, [[w - 0.045 / AL, w - 0.045 / AL, 0, TAU]], { taper: false, width: 0.0016, n: 16 }));
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.0), c.t.torso.m('collar', -0.03)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'varsityjacket',
  slot: 'top',
  ...filed('machine-modern americas | modern wasteland'),
  label: 'Award jacket',
  about: 'A wool jacket with leather sleeves, striped ribbing at the neck, the cuffs and the hem, and a big patch of chenille on the breast for something won with a ball at seventeen. Lent to somebody the same winter, and not given back.',
  walks: ['townsfolk', 'performer', 'rogue'],
  tags: ['outer', 'ease', 'sleeved', 'thicksleeves'],
  channels: { main: { label: 'Wool', color: '#7a2430', kind: 'felt' }, sleeve: { label: 'Leather sleeves', color: '#ece3cc', kind: 'leather' }, rib: { label: 'Ribbing', color: '#7a2430', kind: 'knit' }, stripe: { label: 'Stripes', color: '#f0e6cd', kind: 'knit' }, patch: { label: 'Chenille patch', color: '#f0e6cd', kind: 'fur' }, buttons: { label: 'Snaps', color: '#d8d5cc', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer, ease = torsoEase(c), hem = t.m('belt', -0.035), hemTop = t.m('belt', 0.028), neck: Line = (th) => t.m('neckBase', -0.01 - 0.022 * near(th, FRONT, 0.5));
    const fit: Fit = (th, tt) => O + ease(th, tt) - 0.006 * (1 - smoothstep(hem, hemTop, tt)) + 0.009 * Math.sin(Math.PI * smoothstep(hemTop - 0.01 / L, hemTop + 0.1 / L, tt));
    c.loft('main', t, { from: hem, to: neck, offset: (_k, th, tt) => fit(th, tt), lipStart: 0.007, lipEnd: 0.006, rows: 40 });
    // ribbing in three stripes: hem, neck, cuffs
    const ribbed = (tube: typeof t, a: number, b: number, off: Fit, cols: number, th?: [number, number]) => [['rib', 0, 1, 0], ['stripe', 0.28, 0.42, 0.0009], ['stripe', 0.6, 0.74, 0.0009]].forEach(([ch, f0, f1, up]) => c.loft(ch as string, tube, { from: lerp(a, b, f0 as number), to: lerp(a, b, f1 as number), theta: th, steps: ch === 'rib' ? 6 : 2, cols, tear: false, offset: (_k, a1, tt) => { const f = (tt - a) / (b - a); return off(a1, tt) + (up as number) + 0.0042 * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, f))))) + 0.0007 * Math.cos(a1 * (cols / 2)); } }));
    if (!c.torn) ribbed(t, hem - 0.004 / L, hemTop, () => O - 0.006, 88);
    ribbed(t, t.m('neckBase', -0.012), t.m('neckBase', 0.03), (th) => O - 0.002 + 0.004 * near(th, BACK, 1.5), 72, [FRONT + 0.14, FRONT + TAU - 0.14]);
    ridge(c, 'main', t, hem, neck(FRONT) - 0.006 / L, FRONT, 0.1, (_k, th, tt) => fit(th, tt), 0.0028, 50);
    buttonRow(c, 'buttons', hem + 0.012 / L, neck(FRONT) - 0.02 / L, c.ragged ? 5 : 6, FRONT, (th, tt) => fit(th, tt) + 0.0052, 0.0072, 4);
    // the patch: a five-pointed star, thick as a rug
    const y = t.m('chest', 0.0), m = on(t, y, FRONT + 0.56, fit(FRONT + 0.56, y) + 0.004), sk = skinAt(t, y);
    if (!(c.torn)) { ball(c.m('patch'), facing(m.p, m.n, [0.042, 0.042, 0.006]), sk, { rows: 4, cols: 20, warp: (q) => { const a = Math.atan2(q.y, q.x) - Math.PI / 2, f = 0.42 + 0.58 * Math.pow(Math.abs(Math.cos(a * 2.5)), 1.5); q.x *= f; q.y *= f; } }); }
    for (const s of [1, -1]) { const path = (f: number): [number, number] => [t.m('belt', 0.05) + (0.07 * (f - 0.5)) / L, FRONT + s * (0.52 + 0.3 * f)]; piping(c, 'sleeve', t, path, (th, tt) => fit(th, tt) + 0.001, 0.0065, 6, 5); piping(c, 'ink', t, path, (th, tt) => fit(th, tt) + 0.0068, 0.0012, 6, 4); }
    bodyLines(c, 'ink', fit, hemTop + 0.01 / L, { front: 0 });
    const w = arm.m('wrist', -0.012), sl = fitted(c, O - 0.003, { tight: 0.004, slack: 0.007, folds: 0.005 });
    fittedSleeves(c, 'sleeve', w, sl, { ink: 'ink', neck, halves: { L: 'main', R: 'main' } });
    c.sides((side) => { if (!c.ragged || side === 'L') ribbed(c.tube('arm', side), w - 0.045 / AL, w + 0.008 / AL, (th) => sl(th, w) - 0.004, 32); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('belt', -0.01), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'tartantrousers',
  slot: 'bottom',
  ...filed('modern wasteland'),
  label: 'Tartan trousers with straps',
  about: 'Narrow trousers in red tartan with a zip up the back of each calf, one more where nobody needs one, and a strap that joins the knees: the cloth of clan chiefs and golf clubs, worn by somebody who wanted both to notice.',
  walks: ['rogue', 'performer', 'townsfolk'],
  tags: ['trousers'],
  channels: { main: { label: 'Tartan', color: '#a3282c', kind: 'check' }, strap: { label: 'Straps & belt', color: '#1d1a1c', kind: 'leather' }, zip: { label: 'Zips & rings', color: '#c6c8cc', kind: 'metal' }, ink: INK },
  build(c) {
    const B = LAYER.bottom, leg = c.t.legL, L = leg.length, top = seat(c, 'main', B), end = leg.m('ankle', -0.035), knee = leg.m('knee', 0.01), fold = creases(leg, knee, BACK, 0.003);
    const off: Fit = (th, t) => { const k = t / end, x = (t * L) / 0.03 + 0.2 * Math.sin(th); return B + 0.001 + fold(th, t) + 0.0035 * smoothstep(0.86, 0.93, k) * (1 - smoothstep(0.965, 0.99, k)) * Math.pow(x - Math.floor(x), 1.6); };
    trouserLegs(c, 'main', end, (_k, th, t) => off(th, t), 0.005, finer(leg, knee, 26, 0.14));
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const zip = (a: number, b: number, th: number) => { ridge(c, 'strap', tube, a, b, th, 0.12, (_k, x, t) => off(x, t), 0.0012, 16); strokes(c, 'zip', tube, (x, t) => off(x, t) + 0.002, [[a + 0.004 / L, b - 0.004 / L, th, th]], { taper: false, width: 0.0034, n: 14 }); const q = on(tube, a + 0.012 / L, th, off(th, a) + 0.0045); ball(c.m('zip'), facing(q.p, q.n, [0.0048, 0.011, 0.0025]), skinAt(tube, a), { rows: 4, cols: 6 }); };
      zip(leg.m('calf', 0.0), end - 0.004 / L, BACK);
      zip(leg.m('hip', 0.13), leg.m('hip', 0.24), FRONT + (sgn > 0 ? -0.75 : 0.75));
      // the strap below the knee, a ring in front
      if (!(c.torn && sgn < 0)) { const y = leg.m('knee', -0.06); band(c, 'strap', tube, y - 0.011 / L, y + 0.011 / L, off(0, y) + 0.0008, 0.003); const q = on(tube, y, FRONT, off(FRONT, y) + 0.006), m = facing(q.p, q.n, 1); sweep(c.m('zip'), spread(0, TAU, 13).slice(0, 12).map((a) => new Vector3(Math.cos(a) * 0.013, Math.sin(a) * 0.013, 0).applyMatrix4(m)), 0.0028, skinAt(tube, y), { closed: true, cols: 5 }); }
      legLines(c, 'ink', tube, sgn, off, end, { stack: true });
    });
    tailoring(c, 'main', top, B, { loops: true, ink: 'ink' });
    band(c, 'strap', c.t.torso, top - 0.03, top - 0.004, B, 0.0032);
    rivets(c, 'zip', c.t.torso, top - 0.017, spread(FRONT + 0.3, FRONT + TAU - 0.3, 18), B + 0.0036, 0.0058);
    const b = on(c.t.torso, top - 0.017, FRONT, B + 0.0045); ball(c.m('zip'), facing(b.p, b.n, [0.019, 0.0145, 0.003]), skinAt(c.t.torso, top), { rows: 3, cols: 8, warp: (q) => q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), 0.7)) });
    // a flap of the same cloth hanging behind
    if (!c.torn) { const sh: SkirtOpts = { top: c.t.torso.sOf(top - 0.03), hem: c.d.hipY - 0.14, offset: B + 0.004, flare: 0.02, pleats: 0, cols: 14, clear: 0.02, theta: [BACK - 0.85, BACK + 0.85] }; skirt(c, 'main', sh); }
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.035))],
});

registerPart({
  id: 'powersuit',
  slot: 'top',
  ...filed('modern scifi'),
  label: 'Jacket with wide shoulders',
  about: 'A double-breasted jacket with pads that carry the shoulder out past the arm and a waist drawn in under them, big buttons, a silk blouse in the opening: a wedge of a silhouette, for a corner office with a plant in it and a telephone the size of a shoe.',
  walks: ['gentry', 'learned'],
  tags: ['outer', 'open', 'ease', 'thicksleeves'],
  channels: { main: { label: 'Wool', color: '#2f6f78', kind: 'felt' }, trim: { label: 'Lapels', color: '#275e66', kind: 'felt' }, shirt: { label: 'Blouse', color: '#f2ead8' }, buttons: { label: 'Buttons', color: '#d8b04a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer + 0.001, ease = torsoEase(c, 0.3), hem = t.m('hips', -0.03), neck: Line = (th) => t.m('neckBase', -0.012 - 0.0 * th);
    const fit: Fit = (th, tt) => O + ease(th, tt) + 0.012 * (1 - smoothstep(hem, t.m('belt', 0.04), tt));
    // the blouse in the V
    bodice(c, 'shirt', t.m('chest', -0.12), neckline(c, 0.006), LAYER.top - 0.003, [FRONT - 0.75, FRONT + 0.75], 20, 8);
    collarTrim(c, 'shirt', neckline(c, 0.006), LAYER.top - 0.003, 0.012);
    // it closes low and to one side
    const close = t.m('waist', 0.045), open = (tt: number) => 0.42 * Math.pow(smoothstep(close, t.m('shoulder', -0.02), tt), 0.8);
    c.loft('main', t, { from: hem, to: neck, theta: [0, 1], rows: 44, cols: 44, lipStart: 0.008, lipEnd: 0.004, tear: false, warp: (p, _k, u, tt) => { const g = Math.max(0.004, open(tt)), th = lerp(FRONT + g, FRONT + TAU - g, u), q = on(t, tt, th, fit(th, tt)); p.copy(q.p); } });
    // the overlap from the right front, and its edge
    const e = (tt: number) => FRONT - lerp(0.36, 0.0, smoothstep(close - 0.02 / L, close + 0.09 / L, tt)) - open(tt);
    c.loft('main', t, { from: hem, to: close + 0.05 / L, theta: [0, 1], rows: 18, cols: 10, lipStart: 0.006, tear: false, warp: (p, _k, u, tt) => { const th = lerp(e(tt), FRONT + 0.2 + open(tt), u), q = on(t, tt, th, fit(th, tt) + 0.0035); p.copy(q.p); } });
    piping(c, 'ink', t, (f) => { const tt = lerp(hem, close + 0.05 / L, f); return [tt, e(tt)]; }, (th, tt) => fit(th, tt) + 0.0032, 0.0014, 16, 4);
    for (let r = 0; r < 3; r++) for (const s of [1, -1]) { if (c.ragged && r === 1 && s > 0) continue; const y = lerp(t.m('belt', 0.0), close - 0.004 / L, r / 2); button(c, 'buttons', y, FRONT + s * (0.24 + 0.03 * r), fit(FRONT, y) + 0.0068, 0.0105); }
    // broad lapels up to the shoulders
    for (const s of [1, -1]) c.loft('trim', t, { from: close + 0.006 / L, to: t.m('neckBase', -0.002), theta: [0, 1], rows: 18, cols: 6, tear: false, lipEnd: 0.002, warp: (p, _k, u, tt) => { const f = smoothstep(close, t.m('shoulder', -0.0), tt), w = 0.5 * Math.pow(Math.sin(Math.PI * Math.min(0.92, 0.12 + f * 0.8)), 0.9) * (f > 0.74 ? 1 - 0.35 * smoothstep(0.74, 0.8, f) : 1), th = FRONT + s * (open(tt) - 0.02 + u * w), q = on(t, tt, th, fit(th, tt) + 0.003 + 0.004 * Math.sin(Math.PI * u)); p.copy(q.p); } });
    bodyLines(c, 'ink', fit, hem + 0.02 / L, { front: 0 });
    for (const s of [1, -1]) { const m = FRONT + s * 0.95, y = t.m('belt', -0.01); c.loft('main', t, { from: y - 0.03 / L, to: y + 0.022 / L, theta: [m - 0.27, m + 0.27], steps: 4, cols: 8, tear: false, lipStart: 0.003, offset: (_k, th, tt) => fit(th, tt) + 0.0036 }); strokes(c, 'ink', t, (th, tt) => fit(th, tt) + 0.0042, [[y + 0.022 / L, y + 0.022 / L, m - 0.27, m + 0.27]], { taper: false, width: 0.0014, n: 8 }); }
    strokes(c, 'ink', t, fit, [[t.m('shoulder', -0.04), hem + 0.01 / L, BACK, BACK]], { taper: false, width: 0.0014, n: 14 });
    // the sleeves come out from under a pad: high and far out at the shoulder, straight down from there
    const w = arm.m('wrist', -0.008), a0 = arm.m('shoulder', -0.02), a1 = arm.m('shoulder', 0.055), base = fitted(c, O - 0.003, { tight: 0.005, slack: 0.008, folds: 0.003 }), pad = c.torn ? 0.012 : 0.026;
    const sl: Fit = (th, tt) => base(th, tt) + pad * Math.pow(Math.max(0, Math.sin(th)), 0.8) * smoothstep(a0 - 0.03 / AL, a0 + 0.012 / AL, tt) * (1 - smoothstep(a1, a1 + 0.1 / AL, tt)) + 0.005 * (1 - smoothstep(a1, a1 + 0.16 / AL, tt)) * smoothstep(a0, a1, tt);
    fittedSleeves(c, 'main', w, sl, { ink: 'ink', neck });
    c.sides((side) => { const tube = c.tube('arm', side); rivets(c, 'buttons', tube, w - 0.03 / AL, [205 * DEG], sl(0, w) + 0.001, 0.006); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.02), c.t.torso.m('chest', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

export const SALON_PRESETS: Record<string, FlexoidConfig> = {
  // has to go through every door sideways, and has never once been seen to hurry
  Silkcountess: {
    features: 'fine', build: 'slight', age: 'adult', frame: 'feminine',
    colors: { skin: '#f1d3bf', hair: '#e6ddcb', eyes: '#5b6f8c', mouth: '#b8485a' },
    parts: { hair: 'wig', top: 'panniergown', bottom: 'briefs', boots: 'heels', neck: 'choker', ears: 'drop' },
  },
  // picked for height out of six villages, and made taller
  Grenadier: {
    features: 'square', build: 'athletic', age: 'adult',
    body: { height: 1.92 },
    colors: { skin: '#dca98a', hair: '#3a2a1e', eyes: '#4a5a6a' },
    parts: { hair: 'ponytail', beard: 'moustache', hat: 'grenadiercap', top: 'linecoat', bottom: 'breeches', boots: 'tall', harness: 'straps', hip: 'scabbard' },
  },
  // sleeps in the saddle, and in a good many other places
  Hussar: {
    features: 'hawk', build: 'athletic', age: 'adult',
    colors: { skin: '#d39a72', hair: '#241811', eyes: '#3d3026' },
    parts: { hair: 'plaits', beard: 'curledbeard', hat: 'tallfurcap', top: 'hussarjacket', bottom: 'ridingtrousers', boots: 'cuffedboots', cape: 'pelisse', hip: 'scabbard' },
  },
  // knows every inn on the road, and what the soup is made of
  Nightcoachman: {
    features: 'heavy', build: 'heavy', age: 'adult',
    colors: { skin: '#d89a80', hair: '#5a3a26', eyes: '#4f5b52' },
    parts: { hair: 'short', beard: 'chops', hat: 'tophat', top: 'redingote', bottom: 'breeches', boots: 'tall', gloves: 'short', neck: 'scarf' },
  },
  // walks up and down the pier from four to five, against the wind
  Promenader: {
    features: 'heart', build: 'slight', age: 'adult', frame: 'feminine',
    colors: { skin: '#efc9b0', hair: '#6b4128', eyes: '#4a6a50', mouth: '#b4555c' },
    parts: { hair: 'chignon', hat: 'bonnet', top: 'bustledress', bottom: 'briefs', boots: 'heels', gloves: 'short' },
  },
  // sings the slow one last, when they have all lost their money
  Saloonsinger: {
    features: 'even', build: 'average', age: 'adult', frame: 'feminine',
    colors: { skin: '#e9bd9c', hair: '#8a3d20', eyes: '#3f7050', mouth: '#b3283a' },
    parts: { hair: 'ringlets', hat: 'feathered', top: 'saloondress', bottom: 'stockings', boots: 'lacedboots', gloves: 'fingerless', neck: 'choker' },
  },
  // has forty beds, two of them quiet
  Wardsister: {
    features: 'long', build: 'average', age: 'adult', frame: 'feminine',
    colors: { skin: '#e6b698', hair: '#4b3527', eyes: '#5a6b78' },
    parts: { hair: 'bun', hat: 'nurseveil', top: { id: 'teadress', colors: { main: '#8fa6c0' } }, bottom: 'stockings', boots: 'oxfords', cape: 'nursecape', harness: 'apron' },
  },
  // is four over, and it was the wind
  Fairwayman: {
    features: 'round', build: 'heavy', age: 'adult',
    colors: { skin: '#e8b08e', hair: '#a08462', eyes: '#5b7a86' },
    parts: { hair: 'balding', beard: 'moustache', hat: 'flatcap', top: 'argylevest', bottom: 'plusfours', boots: 'oxfords' },
  },
};
