import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG, lerp, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { Ctx, registerPart } from './types';
import { BACK, band, finer, FRONT, INK, LAYER, legCover, near, piping, ridge, seat, seatCover, skinAt, skirt, skirtLines, SkirtOpts, spread, strokes, topEase, topLayer, torsoEase, trouserLegs, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bodyLines, bustLines, edging, Fit, fitted, fittedSleeves, Line, openFront, strapLine, torsoCover } from './tops';
import { button, buttonRow, noseClear, turnCollar } from './modern';
import { bandFrame, gapOf, lineOf } from './hats';
import { on } from './gear';
import { backScale, torsoSkin, stand as clearBack } from './back';
import { hairOffsetAt, onHead, fromFront, smooth } from './hair';
import { outer } from './bottoms';
import * as B from './boots';
import { filed } from './worlds';

/**
 * Dressed up: for the ring, the stage, the school play, the one night in the year that the street is full of skeletons,
 * and the other one, when somebody large in red has to come in quietly. None of it keeps the weather out.
 */


registerPart({
  id: 'battlevest',
  slot: 'harness',
  ...filed('modern | modern wasteland'),
  label: 'Battle vest',
  about: 'A denim jacket with its sleeves torn off, sewn all over with patches of bands that never were, a big one on the back, rows of studs along the shoulders: twenty years of evenings, never once washed.',
  walks: ['rogue', 'performer', 'labourer', 'townsfolk'],
  tags: ['open'],
  channels: { main: { label: 'Denim', color: '#34435a', kind: 'denim' }, patch: { label: 'Patches', color: '#16161a', kind: 'felt' }, print: { label: 'Prints', color: '#e4e0d4', kind: 'felt' }, second: { label: 'Coloured patches', color: '#a5281f', kind: 'felt' }, stud: { label: 'Studs & buttons', color: '#c3c6ca', kind: 'metal' }, thread: { label: 'Seams', color: '#b98a4a' } },
  build(c) {
    const t = c.t.torso, L = t.length, ease = topEase(c), O = Math.max(topLayer(c), LAYER.top) + 0.006, fit: Fit = (th, tt) => O + ease(th, tt), gap = 0.42, hem = t.m('waist', -0.045);
    const arms: Line = (th) => { const s = Math.pow(Math.abs(Math.cos(th)), 5); return lerp(t.m('neckBase', -0.012), t.m('chest', -0.015), s); };
    c.loft('main', t, { from: hem, to: arms, theta: [FRONT + gap, FRONT + TAU - gap], rows: 34, cols: 52, lipStart: 0.004, lipEnd: 0.004, offset: (_k, th, tt) => fit(th, tt) });
    // the frayed holes for the arms: threads that stand out
    for (const s of [1, -1]) for (let i = 0; i < 9; i++) { const a = (s > 0 ? 0 : Math.PI) + lerp(-0.62, 0.62, i / 8), y = arms(a), p = on(t, y - 0.004 / L, a, fit(a, y) + 0.002); sweep(c.m('main'), [p.p, p.p.clone().addScaledVector(p.n, 0.006 + 0.006 * c.rand(i + 20)).add(new Vector3(0, 0.006 + 0.01 * c.rand(i + 40), 0))], (f) => 0.0016 * (1 - 0.6 * f), skinAt(t, y), { cols: 4, caps: true }); }
    band(c, 'main', t, hem - 0.004 / L, hem + 0.034 / L, 0, 0, { theta: [FRONT + gap, FRONT + TAU - gap], tear: false, steps: 3, offset: (k, th, tt) => fit(th, tt) + 0.003 * Math.sin(Math.PI * k) });
    turnCollar(c, 'main', O + 0.001, { gap: gap - 0.04, leaf: 0.05, point: 0.05, roll: 0.012, spread: 1.1 });
    const f1: Fit = (th, tt) => fit(th, tt) + 0.0006;
    for (const s of [1, -1]) {
      strokes(c, 'thread', t, f1, [[hem + 0.036 / L, t.m('collar', -0.06), FRONT + s * (gap + 0.1), FRONT + s * (gap + 0.1)], [hem + 0.036 / L, t.m('chest', 0.0), FRONT + s * 1.02, FRONT + s * 0.86]], { taper: false, width: 0.0013, n: 18 });
      strokes(c, 'thread', t, f1, [[t.m('chest', 0.03), t.m('chest', 0.03), FRONT + s * (gap + 0.02), FRONT + s * 1.05]], { taper: false, width: 0.0013, n: 10 });
      if (!(c.torn && s > 0)) for (let i = 0; i < 4; i++) button(c, 'stud', lerp(hem + 0.02 / L, t.m('chest', 0.02), i / 3), FRONT + s * (gap + 0.05), O + 0.003, 0.0062);
    }
    // patches: [height over the waist, angle from the front, half height, half width, channel, sign on it]
    const P = (y: number, th: number, h: number, w: number, ch: string, sign: number) => {
      c.loft(ch, t, { from: y - h / L, to: y + h / L, theta: [th - w, th + w], rows: 4, cols: 6, tear: false, lipStart: 0.002, lipEnd: 0.002, offset: (_k, a, tt) => fit(a, tt) + 0.0022 });
      const q = (u: number, v: number): [number, number] => [y + (v * h) / L, th + u * w], g: Fit = (a, tt) => fit(a, tt) + 0.0026, ln = (ps: [number, number][]) => { for (let i = 0; i + 1 < ps.length; i++) piping(c, 'print', t, (f) => [lerp(q(...ps[i])[0], q(...ps[i + 1])[0], f), lerp(q(...ps[i])[1], q(...ps[i + 1])[1], f)], g, 0.0021, 4, 4); };
      if (sign === 0) ln([[-0.7, 0.5], [-0.35, -0.5], [0, 0.5], [0.35, -0.5], [0.7, 0.5]]); else if (sign === 1) ln([[0, 0.65], [-0.6, -0.5], [0.6, -0.5], [0, 0.65]]); else if (sign === 2) { ln([[-0.7, 0.2], [0.7, 0.2]]); ln([[-0.5, -0.3], [0.5, -0.3]]); } else ln([[-0.6, -0.6], [0.6, 0.6]]), ln([[-0.6, 0.6], [0.6, -0.6]]);
    };
    const w = t.m('waist'), ch = t.m('chest');
    for (const [i, a] of ([[ch - 0.012 / L, FRONT + 0.74, 0.026, 0.2, 'patch', 0], [ch - 0.012 / L, FRONT - 0.74, 0.03, 0.18, 'second', 1], [w + 0.03 / L, FRONT - 0.78, 0.022, 0.24, 'patch', 2], [w + 0.03 / L, FRONT + 0.8, 0.03, 0.2, 'second', 3], [w - 0.0, BACK + 0.62, 0.026, 0.22, 'patch', 1], [w - 0.0, BACK - 0.62, 0.026, 0.22, 'second', 2]] as [number, number, number, number, string, number][]).entries()) if (!(c.ragged && i === 2) && !(c.torn && i > 3)) P(...a);
    // the big one behind: an arch over a grinning moon with nothing written on it
    const y0 = ch - 0.055 / L, bk: Fit = (a, tt) => fit(a, tt) + 0.0024;
    c.loft('patch', t, { from: y0 - 0.085 / L, to: y0 + 0.095 / L, theta: [BACK - 0.52, BACK + 0.52], rows: 9, cols: 12, tear: false, lipStart: 0.002, lipEnd: 0.002, offset: (_k, a, tt) => bk(a, tt) });
    piping(c, 'print', t, (f) => [y0 + (0.05 + 0.024 * Math.sin(Math.PI * f)) / L, BACK + lerp(-0.42, 0.42, f)], (a, tt) => bk(a, tt) - 0.001, 0.0062, 16, 5);
    const moon = on(t, y0 - 0.018 / L, BACK, bk(BACK, y0) + 0.001), sk = skinAt(t, y0);
    ball(c.m('print'), facing(moon.p, moon.n, [0.043, 0.043, 0.005]), sk, { rows: 6, cols: 18, warp: (q) => { q.z -= 0.9 * q.x * q.x; } });
    for (const s of [1, -1]) ball(c.m('patch'), facing(moon.p.clone().add(new Vector3(s * 0.016, 0.011, 0)).addScaledVector(moon.n, 0.004), moon.n, [0.0085, 0.0115, 0.0022]), sk, { rows: 3, cols: 9 });
    sweep(c.m('patch'), spread(-1, 1, 9).map((u) => moon.p.clone().add(new Vector3(u * 0.026, -0.018 + 0.01 * u * u, 0)).addScaledVector(moon.n, 0.0046 - 0.0016 * u * u)), 0.0022, sk, { cols: 5, caps: true });
    // studs along the shoulders
    for (const s of [1, -1]) for (let i = 0; i < 7; i++) for (const r of [0, 1]) { if (c.ragged && c.rand(i * 3 + r + 60) < 0.25) continue; const a = FRONT + s * lerp(0.62, 1.12, i / 6), y = arms(a) - (0.012 + 0.017 * r) / L; if (y < t.m('chest', 0.045)) continue; const p = on(t, y, a, fit(a, y) + 0.001); lathe(c.m('stud'), [[0.0062, 0], [0.0036, 0.004], [0, 0.0085]], facing(p.p, p.n, 1).multiply(xf([0, 0, 0], [90 * DEG, 0, 0])), skinAt(t, y), { cols: 7 }); }
  },
});

registerPart({
  id: 'ringcoat',
  slot: 'top',
  ...filed('steam-modern europe | modern'),
  label: 'Ring master\'s coat',
  about: 'A scarlet tailcoat with gold frogs across a white front, epaulettes with fringes and cuffs up to the elbow nearly, for the one person in the tent who does not do anything dangerous, and says so louder than anybody.',
  walks: ['performer', 'gentry', 'rogue'],
  tags: ['outer', 'open', 'thicksleeves'],
  channels: { main: { label: 'Coat', color: '#b0202a', kind: 'felt' }, trim: { label: 'Collar & cuffs', color: '#17161a', kind: 'felt' }, gold: { label: 'Braid & fringe', color: '#d9a93c', kind: 'braid' }, shirt: { label: 'Waistcoat', color: '#f1ede2' }, tie: { label: 'Bow tie', color: '#17161a' }, buttons: { label: 'Buttons', color: '#d9b34a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, d = c.d, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer, gap = 0.3, hem = t.m('waist', -0.05);
    openFront(c, { hem, gap, offset: O, sleeveTo: arm.m('wrist', -0.01), sleeveOffset: O - 0.004, collar: 0, rows: 22, shirtFront: gap + 0.5, shirtTail: true });
    turnCollar(c, 'trim', O + 0.001, { gap: gap + 0.02, leaf: 0.062, point: 0.07, roll: 0.016, spread: 1.15 });
    // frogs: a cord with a loop at each end on both edges, and the buttons they never meet over
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) {
      if (c.torn && i === 2 && s > 0) continue;
      const y = lerp(hem + 0.03 / L, t.m('chest', 0.015), i / 3), w = 0.44 + 0.07 * i, a0 = FRONT + s * (gap + 0.05);
      piping(c, 'gold', t, (f) => { const k = f * TAU; return [y + (0.011 * Math.sin(2 * k)) / L, a0 + s * w * 0.5 * (1 - Math.cos(k))]; }, () => O + 0.0014, 0.0034, 30, 5);
      if (!(c.ragged && i === 1)) button(c, 'buttons', y, a0 + s * 0.03, O + 0.004, 0.0085);
    }
    ridge(c, 'gold', t, hem + 0.004 / L, t.m('chest', 0.03), FRONT + gap + 0.012, 0.02, () => O + 0.0006, 0.0022, 24); ridge(c, 'gold', t, hem + 0.004 / L, t.m('chest', 0.03), FRONT - gap - 0.012, 0.02, () => O + 0.0006, 0.0022, 24);
    buttonRow(c, 'buttons', t.m('hips', 0.06), t.m('chest', -0.05), 5, FRONT, LAYER.top, 0.004, 5);
    const W = 0.8, shape: SkirtOpts = { top: t.sOf(hem), hem: d.hipY - d.legU + (c.torn ? 0.2 : 0.02), offset: O, flare: 0.05, pleats: 0, cols: 22, clear: 0.03, seat: 0.09, theta: [BACK - W, BACK + W], hemFn: (th) => -0.16 * (1 - near(th, BACK, W)) };
    skirt(c, 'main', shape);
    skirt(c, 'gold', { ...shape, range: [0.955, 1], extra: 0.002, lip: 0 });
    skirtLines(c, 'ink', shape, [BACK], [0.04, 1], 0.012);
    for (const s of [1, -1]) button(c, 'buttons', hem + 0.014 / L, BACK + s * 0.17, O + 0.003, 0.008);
    // cuffs, and a bow at the throat
    c.sides((side) => { const tube = c.tube('arm', side), w = arm.m('wrist', -0.01); band(c, 'trim', tube, w - 0.1 / AL, w + 0.002 / AL, O - 0.0036, 0.0042); for (const y of [0.1, 0.012]) band(c, 'gold', tube, w - (y + 0.008) / AL, w - y / AL, O - 0.0004, 0.0022, { tear: false }); });
    const n = on(t, t.m('neckBase', -0.012), FRONT, LAYER.top + 0.012), sn = skinAt(t, t.m('neckBase'));
    if (!c.torn) { for (const s of [1, -1]) ball(c.m('tie'), facing(n.p.clone().add(new Vector3(s * 0.026, 0, 0)), n.n, [0.027, 0.021, 0.007], s * -0.05), sn, { rows: 5, cols: 12, warp: (q) => { const o = q.x * s; q.y *= 0.3 + 0.7 * smoothstep(-1, 0.6, o); q.y = Math.sign(q.y) * Math.pow(Math.abs(q.y), 0.7); } }); ball(c.m('tie'), facing(n.p.clone().addScaledVector(n.n, 0.004), n.n, [0.008, 0.01, 0.007]), sn, { rows: 4, cols: 8 }); }
    // epaulettes: a board on each shoulder with a fringe round its outer end
    c.sides((side, sgn) => {
      if (c.torn && sgn < 0) return;
      const tube = c.tube('arm', side), a0 = arm.m('shoulder', 0.012), g = O + 0.004, up = 90 * DEG;
      c.loft('gold', tube, { from: arm.m('shoulder', -0.055), to: a0, theta: [up - 0.75, up + 0.75], rows: 6, cols: 12, tear: false, lipEnd: 0.005, offset: (_k, th) => g + 0.003 - 0.003 * Math.pow((th - up) / 0.75, 2) });
      for (const [i, th] of spread(up - 1.05, up + 1.05, 15).entries()) { if (c.ragged && c.rand(i + 80) < 0.2) continue; const p = on(tube, a0, th, g + 0.003), q = on(tube, a0 + 0.012 / AL, th, g + 0.007), r = on(tube, a0 + 0.05 / AL, th, g + 0.002); sweep(c.m('gold'), [p.p, q.p, r.p], 0.0036, skinAt(tube, a0), { cols: 5, caps: true }); }
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('collar', -0.025)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'tutu',
  slot: 'top',
  ...filed('steam-modern europe | modern'),
  label: 'Ballet tutu',
  about: 'A boned bodice on two thin straps and round the hips a flat plate of ten layers of stiff net that stands straight out: nobody can sit down in it, or stand close to anybody, and neither is the point.',
  walks: ['performer'],
  frame: 'feminine',
  tags: ['lowneck', 'fitted'],
  channels: { main: { label: 'Bodice', color: '#f0d3d8' }, net: { label: 'Net', color: '#f7ebec' }, trim: { label: 'Trimming', color: '#cfd6de', kind: 'metal' }, ink: { ...INK, color: '#9a7a82' } },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top - 0.001, fit: Fit = () => O, line = strapLine(c, 0.11, 0.1, 0.03, 0.72, 0.03), hem = t.m('hips', 0.02);
    underBriefs(c, 'main');
    bodice(c, 'main', hem, line, O);
    edging(c, 'trim', line, O + 0.0006, 0.0024);
    bustLines(c, 'ink', fit); bodyLines(c, 'ink', fit, hem, { front: 0 });
    for (const a of [FRONT - 0.36, FRONT + 0.36, FRONT]) strokes(c, 'ink', t, () => O + 0.0005, [[hem + 0.01 / L, t.m('chest', -0.06), FRONT + (a - FRONT) * 0.5, a]], { taper: false, width: 0.0012, n: 14 });
    // the plate: layers of net, each a little shorter and lower than the one over it
    const y = hem + 0.02 / L, sk = skinAt(t, y), N = 34;
    const layer = (i: number, reach: number, drop: number, up: number) => {
      const wave = (a: number, v: number) => v * (0.0055 * Math.sin(a * N + i * 2.1) + 0.006 * Math.sin(a * 5 + i));
      for (const dir of i === 0 ? [1] : i === 3 ? [-1] : [1]) sheet(c.m('net'), 5, 136, (u, v, q) => { const a = u * TAU, p = on(t, y - (0.004 * i) / L, a, O + 0.001), h = Math.hypot(p.n.x, p.n.z), r = v * (reach + 0.007 * Math.sin(a * 17 + i * 1.3)) * (c.torn ? 1 - 0.35 * Math.pow(Math.max(0, Math.sin(a * 2.5 + 1)), 3) : 1); q.copy(p.p).add(new Vector3((p.n.x / h) * r, up * v - drop * v * v + wave(a, v), (p.n.z / h) * r)); }, () => sk, new Vector3(0, dir, 0));
    };
    layer(0, 0.215, 0.012, 0.016); layer(1, 0.208, 0.03, 0.012); layer(2, 0.19, 0.055, 0.004); layer(3, 0.15, 0.085, -0.006);
    // a basque that points down over it, with small stones
    c.loft('main', t, { from: (th) => y - (0.012 + 0.03 * near(th, FRONT, 0.9) + 0.02 * near(th, BACK, 0.7)) / L, to: y + 0.03 / L, rows: 5, cols: 44, tear: false, lipStart: 0.002, offset: (k) => O + 0.0055 * (1 - k) + 0.001 });
    for (let i = 0; i < 16; i++) { if (c.ragged && c.rand(i) < 0.25) continue; const a = (i / 16) * TAU, w = y + 0.014 / L, p = on(t, w, a, O + 0.004); ball(c.m('trim'), facing(p.p, p.n, [0.0056, 0.0056, 0.003]), skinAt(t, w), { rows: 3, cols: 7 }); }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('chest', -0.03)), ...underBriefsCovers(c)],
});

const POINTE: B.BootSpec = { off: 0.0042, top: -0.012, topFn: (th) => -0.03 * near(th, FRONT, 1.5), sole: 0.0055, margin: 0.0, toe: 'round', throat: 0.062, shaftOff: () => LAYER.under + 0.004, crisp: 0.7 };
registerPart({
  id: 'pointeshoes',
  slot: 'boots',
  ...filed('steam-modern europe | modern'),
  label: 'Ballet slippers',
  about: 'Satin slippers with a hard blunt toe under the pink, tied on with ribbons that cross twice round the ankle and end in a knot tucked out of sight on the inside.',
  walks: ['performer'],
  channels: { main: { label: 'Satin', color: '#efb9bd' }, sole: { label: 'Sole', color: '#c9a98e', kind: 'leather' }, ribbon: { label: 'Ribbons', color: '#f3c9cb' } },
  build(c) {
    c.sides((side, sgn) => {
      const sh = B.shoe(c, side, sgn, POINTE);
      B.upper(sh, 'main', 26);
      B.sole(sh, 'sole');
      B.shaft(sh, 'main');
      // the box of the toe: a seam round it with fine pleats under
      B.seam(sh, 'ribbon', (f) => [sh.fz(0.168 + 0.02 * Math.sin(Math.PI * f)), lerp(8, 172, f) * DEG], 0.0006, 0.0014, 16);
      if (c.torn && sgn > 0) return;
      const tube = c.tube('leg', side), leg = c.t.legL, g = LAYER.under + 0.003, y0 = leg.m('ankle', 0.005), y1 = leg.m('ankle', -0.075);
      for (const s of [1, -1]) piping(c, 'ribbon', tube, (f) => [lerp(y0, y1, f), FRONT + s * lerp(1.45, -1.55, f)], () => g - 0.0014, 0.0042, 22, 5);
      for (const y of c.ragged ? [-0.078] : [-0.078, -0.09]) band(c, 'ribbon', tube, leg.m('ankle', y - 0.008), leg.m('ankle', y + 0.006), g - 0.001, 0.0022, { tear: false });
    });
  },
  covers: (c) => B.bootCovers(c, POINTE),
});

/** A roll of fur round a tube. */
const furRoll = (c: Ctx, ch: string, tube: Parameters<Ctx['loft']>[1], a: number, b: number, g: Fit, thick: number) => c.loft(ch, tube, { from: a, to: b, steps: 8, cols: 44, tear: false, offset: (k, th, t) => g(th, t) + thick * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.55) * (1 + 0.09 * Math.sin(th * 11 + k * 7) + 0.07 * Math.sin(th * 19 - k * 5)) });

registerPart({
  id: 'giftcoat',
  slot: 'top',
  ...filed('medieval-modern europe | modern fantasy'),
  label: 'Winter gift-bringer\'s coat',
  about: 'A long red coat edged all round with thick white fur and shut by a broad belt, for somebody who is expected once a year, at night, by way of whatever opening there is.',
  walks: ['traveller', 'performer', 'learned'],
  tags: ['outer', 'skirted', 'sleeved', 'thicksleeves', 'ease'],
  channels: { main: { label: 'Coat', color: '#a8232a', kind: 'felt' }, fur: { label: 'Fur', color: '#f5f1e8', kind: 'fur' }, belt: { label: 'Belt', color: '#1f1a18', kind: 'leather' }, buckle: { label: 'Buckle', color: '#d9b04a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, d = c.d, O = LAYER.outer, ease = torsoEase(c, 0.6), waist = t.m('waist', -0.03), fit: Fit = (th, tt) => O + ease(th, tt) * smoothstep(waist, waist + 0.06 / L, tt), neck: Line = () => t.m('neckBase', 0.0);
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt));
    const shape: SkirtOpts = { top: t.sOf(waist) + 0.004, hem: d.hipY - d.legU * (c.torn ? 0.62 : 0.8), offset: O, flare: 0.13, pleats: 9, pleatDepth: 0.008, cols: 72, clear: 0.035 };
    skirt(c, 'main', shape);
    // fur round the hem, up the front, at the neck and the cuffs
    skirt(c, 'fur', { ...shape, range: [0.86, 1.02], rows: 9, extra: 0.004, lip: 0.02 });
    skirt(c, 'fur', { ...shape, range: [0.86, 0.94], rows: 5, extra: 0.012, lip: 0.012 });
    skirt(c, 'fur', { ...shape, range: [0.93, 1.015], rows: 5, extra: 0.013, lip: 0.012 });
    skirt(c, 'fur', { ...shape, theta: [FRONT - 0.13, FRONT + 0.13], cols: 8, pleats: 0, range: [0.02, 0.9], extra: 0.012, lip: 0.012, crease: 0 });
    c.loft('fur', t, { from: waist, to: neck(FRONT) - 0.004 / L, theta: [FRONT - 0.17, FRONT + 0.17], rows: 26, cols: 8, tear: false, offset: (k, th, tt) => fit(th, tt) + 0.013 * Math.pow(Math.max(0, 1 - Math.pow((th - FRONT) / 0.17, 2)), 0.5) * (1 + 0.1 * Math.sin(k * 60)) });
    furRoll(c, 'fur', t, t.m('neckBase', -0.032), t.m('neckMid', 0.004), (_th, tt) => lerp(O, 0.008, smoothstep(t.m('neckBase', -0.01), t.m('neckMid', 0.0), tt)), 0.024);
    if (!c.ragged) for (let i = 0; i < 3; i++) button(c, 'belt', lerp(waist + 0.06 / L, t.m('chest', 0.04), i / 2), FRONT, O + 0.0165 + ease(FRONT, t.m('chest')), 0.0085);
    band(c, 'belt', t, waist - 0.028 / L, waist + 0.026 / L, 0, 0, { tear: false, steps: 5, lipStart: 0.004, lipEnd: 0.004, offset: (_k, th, tt) => fit(th, tt) + 0.005 + 0.011 * near(th, FRONT, 0.35) });
    const b = on(t, waist, FRONT, O + 0.021), sk = skinAt(t, waist);
    for (const [x, y, w, h] of [[0, 0.029, 0.037, 0.0055], [0, -0.029, 0.037, 0.0055], [0.033, 0, 0.0055, 0.034], [-0.033, 0, 0.0055, 0.034], [0.008, 0, 0.022, 0.004]] as const) ball(c.m('buckle'), facing(b.p.clone().add(new Vector3(x, y, 0)), b.n, [w, h, 0.0045]), sk, { rows: 4, cols: 8, warp: (q) => q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), 0.72)) });
    bodyLines(c, 'ink', fit, waist, { front: 0 }); skirtLines(c, 'ink', shape, [FRONT - 0.7, FRONT + 0.7, FRONT - 1.3, FRONT + 1.3], [0.05, 0.7], 0.004);
    const w = arm.m('wrist', -0.012), sl = fitted(c, O - 0.002, { tight: 0.006, slack: 0.012, folds: 0.004 });
    fittedSleeves(c, 'main', w, sl, { ink: 'ink', neck });
    c.sides((side) => furRoll(c, 'fur', c.tube('arm', side), w - 0.05 / AL, w + 0.008 / AL, (th, tt) => sl(th, tt) - 0.001, 0.016));
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', -0.05), c.t.torso.m('neckBase', -0.004)), ...armCover(c.t.armL.m('wrist', -0.014))],
});

registerPart({
  id: 'giftcap',
  slot: 'hat',
  ...filed('medieval-modern europe | modern fantasy'),
  label: 'Gift-bringer\'s cap',
  about: 'A long red cap with a roll of white fur round the brow, its tail fallen over to one side with a ball of the same fur at the end of it.',
  walks: ['traveller', 'performer', 'learned', 'townsfolk'],
  channels: { main: { label: 'Cap', color: '#a8232a', kind: 'felt' }, fur: { label: 'Fur', color: '#f5f1e8', kind: 'fur' }, ink: INK },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = lineOf(c) - 0.03, g = gapOf(c, t0), m = bandFrame(c, t0, g + 0.002 * hs);
    // the bag of it stands up a little, folds over and hangs behind the left ear
    const c0 = new Vector3(0, 0, 0).applyMatrix4(m), top = onHead(c, 1, FRONT, (g + 0.02 * hs) / hs).p, ear = onHead(c, 0.55, -0.35, (Math.max(hairOffsetAt(c, 0.55, -0.35), 0.01 * hs) + 0.03 * hs) / hs).p;
    const path = [c0.clone().lerp(top, 0.1), c0.clone().lerp(top, 0.62), top.clone().add(new Vector3(0.008 * hs, 0.012 * hs, -0.012 * hs)), top.clone().add(new Vector3(0.062 * hs, 0.012 * hs, -0.034 * hs)), top.clone().lerp(ear, 0.62).add(new Vector3(0.05 * hs, 0.012 * hs, -0.012 * hs)), ear.clone().add(new Vector3(0.012 * hs, -0.004 * hs, -0.004 * hs)), ear.clone().add(new Vector3(0.012 * hs, -0.052 * hs, 0.0))];
    const e = onHead(c, t0 + 0.03, 0, g / hs).p, fr = onHead(c, t0 + 0.03, FRONT, g / hs).p, bk = onHead(c, t0 + 0.03, BACK, g / hs).p, rx = Math.abs(e.x), rz = Math.abs(fr.z - bk.z) / 2, R = [1, 0.94, 0.7, 0.47, 0.3, 0.19, 0.1];
    const rad = (f: number) => { const x = f * (R.length - 1), i = Math.min(R.length - 2, Math.floor(x)); return lerp(R[i], R[i + 1], x - i); };
    sweep(c.m('main'), smooth(path, 5), (f): [number, number] => { const r = rad(f), k = 1 + 0.03 * Math.sin(f * 34); return [r * rz * k, r * rx * k]; }, hd, { cols: 22, up: new Vector3(1, 0, 0), caps: true });
    ball(c.m('fur'), xf(path[6].clone().add(new Vector3(0, -0.018 * hs, 0)).toArray() as [number, number, number], [0, 0, 0], 0.026 * hs), hd, { rows: 9, cols: 14, warp: (q) => q.multiplyScalar(1 + 0.08 * Math.sin(q.x * 9 + q.y * 7) * Math.cos(q.z * 8)) });
    for (const s of c.torn ? [1] : [1, -1]) sweep(c.m('ink'), [top.clone().add(new Vector3(0.03 * hs, 0.028 * hs, (-0.02 + s * 0.03) * hs)), top.clone().add(new Vector3(0.07 * hs, 0.012 * hs, (-0.03 + s * 0.022) * hs))], 0.0011 * hs, hd, { cols: 4, caps: true });
    lathe(c.m('fur'), spread(0, 1, 11).map((k) => [1.0 + 0.17 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.6), lerp(-0.006, 0.046, k)] as [number, number]), m, hd, { cols: 48, warp: (p, a) => { const k = 1 + 0.018 * Math.sin(a * 13) + 0.012 * Math.sin(a * 23); p.x *= k; p.z *= k; } });
  },
});

registerPart({
  id: 'skeletonsuit',
  slot: 'top',
  ...filed('modern horror | modern'),
  label: 'Skeleton suit, top',
  about: 'A black jersey with the bones printed on it in white, more or less where they are: breastbone, ribs, a spine down the back, the two bones of the forearm. For one night, and until it is in the wash.',
  walks: ['performer', 'rogue', 'townsfolk'],
  tags: ['skintight', 'sleeves'],
  channels: { main: { label: 'Jersey', color: '#17171b', kind: 'knit' }, bone: { label: 'Bones', color: '#ece8da', kind: 'felt' } },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.under + 0.0016, hem = t.m('hips', 0.02), neck: Line = () => t.m('neckMid', -0.012);
    bodice(c, 'main', hem, neck, O);
    // (each is a broad low ridge, most of it under the jersey: broad enough to stay white between its two ink lines)
    const bone = (tube: Parameters<typeof piping>[2], path: (f: number) => [number, number], r: number, n = 14, g: Fit = () => O) => piping(c, 'bone', tube, path, (th, tt) => g(th, tt) - r * 0.95, r * 1.75, n, 8);
    const ch = t.m('chest'), rib = (i: number) => ch + (0.05 - 0.027 * i) / L;
    // in front: the breastbone, the collar bones, five ribs a side; the hip bones
    bone(t, (f) => [lerp(ch - 0.055 / L, t.m('collar', -0.02), f), FRONT], 0.0078, 16);
    for (const s of [1, -1]) {
      bone(t, (f) => [lerp(t.m('collar', -0.016), t.m('collar', 0.012), f), FRONT + s * lerp(0.08, 1.2, f)], 0.0052);
      for (let i = 0; i < 5; i++) if (!(c.torn && c.rand(i + (s > 0 ? 0 : 7)) < 0.3)) bone(t, (f) => [rib(i) - (0.016 * Math.sin(Math.PI * f * 0.9) + 0.008 * i * f) / L, FRONT + s * lerp(0.07, 1.28 - 0.05 * i, f)], 0.0052);
      for (let i = 0; i < 5; i++) if (!(c.ragged && i === 3)) bone(t, (f) => [rib(i) + (0.012 - 0.024 * f) / L, BACK + s * lerp(0.06, 1.2, f)], 0.0054, 14, () => O + 0.002);
      bone(t, (f) => [t.m('hips', 0.055) + (0.028 * Math.sin(Math.PI * f) - 0.02 * f) / L, FRONT + s * lerp(0.28, 1.25, f)], 0.0095);
      // the shoulder blade
      const b = on(t, ch + 0.02 / L, BACK + s * 0.62, O + 0.0004); ball(c.m('bone'), facing(b.p, b.n, [0.027, 0.036, 0.0026], s * 0.25), skinAt(t, ch), { rows: 4, cols: 10, warp: (q) => { q.x *= 0.55 + 0.45 * q.y; q.z -= 0.8 * q.x * q.x; } });
    }
    for (let i = 0; i < 15; i++) { const y = lerp(t.m('hips', 0.05), t.m('neckBase', 0.004), i / 14), b = on(t, y, BACK, O + 0.0008); ball(c.m('bone'), facing(b.p, b.n, [0.0105, 0.0088, 0.003]), skinAt(t, y), { rows: 3, cols: 8, warp: (q) => { q.x *= 1 - 0.35 * Math.abs(q.y); } }); }
    for (let i = 0; i < 4; i++) { const y = lerp(t.m('waist', -0.02), ch - 0.09 / L, i / 3), b = on(t, y, FRONT, O + 0.0008); ball(c.m('bone'), facing(b.p, b.n, [0.0105, 0.0088, 0.003]), skinAt(t, y), { rows: 3, cols: 8 }); }
    const w = arm.m('wrist', -0.006), sl = fitted(c, O, { tight: 0.0006, slack: 0.0004 }), S: Fit = (th, tt) => sl(th, tt);
    fittedSleeves(c, 'main', w, sl, { neck, lip: 0.002 });
    c.sides((side) => {
      const tube = c.tube('arm', side), out = 60 * DEG, el = arm.m('elbow'), knob = (y: number, x: number, r: number) => { const b = on(tube, y, out + x, sl(out, y) + 0.0002); ball(c.m('bone'), facing(b.p, b.n, [r, r, 0.0028]), skinAt(tube, y), { rows: 3, cols: 8 }); };
      bone(tube, (f) => [lerp(arm.m('shoulder', 0.03), el - 0.03 / arm.length, f), out], 0.0068, 14, S); knob(arm.m('shoulder', 0.024), 0, 0.014); for (const x of [-0.17, 0.17]) knob(el - 0.026 / arm.length, x, 0.0085);
      for (const x of [-0.24, 0.24]) bone(tube, (f) => [lerp(el + 0.02 / arm.length, w - 0.012 / arm.length, f), out + x * (0.75 + 0.25 * Math.sin(Math.PI * f))], 0.005, 14, S);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.02), c.t.torso.m('neckBase', 0.0)), ...armCover(c.t.armL.m('wrist', -0.008))],
});

registerPart({
  id: 'skeletontights',
  slot: 'bottom',
  ...filed('modern horror | modern'),
  label: 'Skeleton suit, legs',
  about: 'Black tights with a thigh bone, a knee cap and the two bones of the shin printed down the front of each leg.',
  walks: ['performer', 'rogue', 'townsfolk'],
  tags: ['trousers'],
  channels: { main: { label: 'Jersey', color: '#17171b', kind: 'knit' }, bone: { label: 'Bones', color: '#ece8da', kind: 'felt' } },
  build(c) {
    const O = LAYER.under + 0.001, leg = c.t.legL, LL = leg.length, end = leg.m('ankle', 0.012), knee = leg.m('knee');
    seat(c, 'main', O, 0.0);
    trouserLegs(c, 'main', end, O, 0.002, finer(leg, knee, 26, 0.14), c.torn);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), mid = FRONT - (outer(sgn) === 0 ? 0.12 : -0.12), bone = (y0: number, y1: number, x: number, r: number, bow = 0) => piping(c, 'bone', tube, (f) => [lerp(y0, y1, f), mid + x + bow * Math.sin(Math.PI * f)], () => O - r * 0.95, r * 1.7, 16, 8), knob = (y: number, x: number, rx: number, ry: number) => { const b = on(tube, y, mid + x, O + 0.0004); ball(c.m('bone'), facing(b.p, b.n, [rx, ry, 0.0032]), skinAt(tube, y), { rows: 4, cols: 10, warp: (q) => { q.z -= 0.5 * q.x * q.x; } }); };
      bone(leg.m('hip', 0.05), knee - 0.05 / LL, 0, 0.0085); knob(leg.m('hip', 0.045), (outer(sgn) === 0 ? -1 : 1) * 0.12, 0.018, 0.015); for (const x of [-0.17, 0.17]) knob(knee - 0.046 / LL, x, 0.0125, 0.012);
      if (!(c.ragged && sgn > 0)) knob(knee - 0.004 / LL, 0, 0.0175, 0.0185);
      for (const x of [-0.15, 0.15]) knob(knee + 0.036 / LL, x, 0.0115, 0.0095);
      bone(knee + 0.036 / LL, end - 0.02 / LL, -0.08, 0.0072); bone(knee + 0.05 / LL, end - 0.02 / LL, 0.3, 0.0048, 0.08);
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt')), ...legCover(c.t.legL.m('ankle', 0.0))],
});

registerPart({
  id: 'skullmask',
  slot: 'mask',
  ...filed('medieval-modern horror americas | modern fantasy wasteland'),
  label: 'Skull mask',
  about: 'A moulded mask of a skull over the whole face: deep rims round the eyes, a hole for a nose and all its teeth. It has seen the day of the dead, a few banks and very many school halls.',
  walks: ['performer', 'rogue', 'townsfolk'],
  tags: ['rigid', 'eyes'],
  channels: { main: { label: 'Bone', color: '#e9e3d0', kind: 'plastic' }, dark: { label: 'Hollows', color: '#141214', kind: 'felt' }, strap: { label: 'Strap', color: '#2a2522' } },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), head = c.t.head, nose = noseClear(c), eye = head.m('eyes'), mth = head.m('mouth'), nt = head.m('nose'), W = 1.12, H = head.length;
    const face: Fit = (th, t) => { const a = Math.abs(th - FRONT); return Math.max(0.008 * hs, nose(th, t) + 0.0035 * hs) + hs * (0.012 * Math.exp(-Math.pow((a - 0.72) / 0.26, 2) - Math.pow(((t - (eye - 0.036 / H)) * H) / (0.016 * hs), 2)) + 0.008 * Math.exp(-Math.pow(((t - (eye + 0.036 / H)) * H) / (0.013 * hs), 2)) * (1 - smoothstep(0.7, 1.1, a)) - 0.004 * Math.exp(-Math.pow((a - 0.62) / 0.24, 2) - Math.pow(((t - mth) * H) / (0.022 * hs), 2))); };
    const topL = (th: number) => 0.86 - 0.1 * Math.pow((th - FRONT) / W, 2), low = (th: number) => 0.035 + 0.13 * Math.pow(Math.abs(th - FRONT) / W, 2);
    c.loft('main', 'head', { from: low, to: topL, theta: [FRONT - W, FRONT + W], rows: 34, cols: 46, tear: false, lipStart: 0.005, lipEnd: 0.005, offset: (_k, th, t) => face(th, t) });
    // hollows: the eyes, the nose, the line between the jaws and the teeth on it
    const P = (t: number, th: number, o: number) => { const q = onHead(c, t, th, 0); return { p: q.p.addScaledVector(q.n, face(th, t) + o * hs), n: q.n.clone() }; };
    for (const s of [1, -1]) {
      const y = eye + 0.002 / H, a = FRONT + s * 0.4;
      sheet(c.m('dark'), 7, 20, (u, v, q) => { const k = u * TAU, r = v; q.copy(P(y + (0.0255 * hs * r * Math.sin(k) * (1 - 0.1 * s * Math.cos(k))) / H, a + 0.27 * r * Math.cos(k), 0.0011).p); }, () => hd, new Vector3(0, 0, 1));
      // two sparks, far in
      if (!(c.ragged && s > 0)) { const q = P(y - 0.002 / H, a - s * 0.02, 0.002); ball(c.m('main'), facing(q.p, q.n, [0.0034 * hs, 0.0034 * hs, 0.001 * hs]), hd, { rows: 3, cols: 7 }); }
      sheet(c.m('dark'), 5, 6, (u, v, q) => { const h = v; q.copy(P(nt - (0.012 * hs) / H + (0.03 * hs * h) / H, FRONT + s * (0.018 + 0.1 * u * Math.pow(1 - h, 0.7)), 0.0012).p); }, () => hd, new Vector3(0, 0, 1));
      const c0 = P(0.7, FRONT + s * 0.95, 0.0008), k0 = P(0.62, FRONT + s * 0.75, 0.0008); if (!c.torn) sweep(c.m('dark'), [c0.p, k0.p], (f) => 0.002 * hs * (1 - 0.7 * f), hd, { cols: 4 });
    }
    const jaw = (u: number) => mth - (0.006 * hs * (1 - u * u)) / H;
    sweep(c.m('dark'), spread(-1, 1, 19).map((u) => P(jaw(u), FRONT + u * 0.66, 0.0006).p), 0.0019 * hs, hd, { cols: 4, caps: true });
    for (let i = 0; i < 11; i++) { if (c.torn && (i === 3 || i === 8)) continue; const u = lerp(-0.92, 0.92, i / 10), th = FRONT + u * 0.6, h = (0.0135 - 0.004 * u * u) * hs; sweep(c.m('dark'), [P(jaw(u) + h / H, th, 0.0004).p, P(jaw(u), th, 0.0007).p, P(jaw(u) - h / H, th, 0.0004).p], (f) => 0.0014 * hs * (0.4 + 0.6 * Math.sin(Math.PI * f)), hd, { cols: 4, caps: true }); }
    // the strap round the back
    c.loft('strap', 'head', { from: eye + 0.02, to: eye + 0.085, theta: [FRONT + W - 0.05, FRONT + TAU - W + 0.05], steps: 3, cols: 40, tear: false, offset: (_k, th, t) => Math.max(hairOffsetAt(c, t, th), 0) + 0.0035 * hs });
  },
});

registerPart({
  id: 'sackmask',
  slot: 'mask',
  ...filed('medieval-modern horror europe americas | modern fantasy wasteland'),
  label: 'Sack over the head',
  about: 'A flour sack pulled over the whole head and tied at the neck with string, two holes cut for the eyes, a mouth sewn on with six big stitches. In the field it scares crows; on a doorstep it does better than that.',
  walks: ['rogue', 'performer', 'labourer'],
  tags: ['eyes', 'head'],
  channels: { main: { label: 'Sacking', color: '#b99a6a' }, dark: { label: 'Holes & stitches', color: '#1d1612', kind: 'felt' }, cord: { label: 'String', color: '#7a5b34', kind: 'straw' }, patch: { label: 'Patch', color: '#7c5a3e', kind: 'check' }, straw: { label: 'Straw', color: '#d6b45c', kind: 'straw' } },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), head = c.t.head, H = head.length, nose = noseClear(c), eye = head.m('eyes'), mth = head.m('mouth'), open = c.torn ? 0.3 : 0;
    const G: Fit = (th, t) => { const h = c.has('hat') ? 0 : 1; return Math.max(0.009 * hs, nose(th, t) + 0.0035 * hs, h * Math.min(hairOffsetAt(c, t, th), 0.03 * hs) + 0.005 * hs) + hs * (0.0045 * (1 + Math.sin(th * 5 + t * 6)) * (1 - 0.7 * Math.exp(-Math.pow((th - FRONT) / 0.7, 2))) + 0.004 * Math.sin(th * 3 - t * 11) * (1 - Math.exp(-Math.pow((th - FRONT) / 0.8, 2))) + 0.01 * smoothstep(0.82, 1, t)); };
    c.loft('main', 'head', { from: (th) => 0.03 + 0.09 * smoothstep(110, 180, fromFront(th)), to: 1, rows: 30, cols: 56, tear: false, offset: (_k, th, t) => G(th, t) });
    // gathered under the jaw: a neck to the sack and a frill below the string
    const t = c.t.torso, n0 = t.m('neckMid', 0.012), g0 = Math.max(0.008, topLayer(c) * 0.4);
    c.loft('main', t, { from: t.m('neckBase', -0.012), to: t.m('neckMid', 0.045), rows: 12, cols: 48, tear: false, lipStart: 0.002, offset: (_k, th, tt) => { const f = ((tt - n0) * t.length) / 0.03; return g0 + 0.004 + (f > 0 ? 0.017 * Math.min(1.4, f) : 0.026 * Math.min(1.3, -f)) + 0.0028 * Math.sin(th * 14) * Math.min(1, Math.abs(f)); } });
    band(c, 'cord', t, n0 - 0.006 / t.length, n0 + 0.006 / t.length, g0 + 0.003, 0.005, { tear: false });
    const k = on(t, n0, FRONT + 0.3, g0 + 0.009), sn = skinAt(t, n0); ball(c.m('cord'), facing(k.p, k.n, 0.0075), sn, { rows: 5, cols: 8 }); for (const s of [1, -1]) sweep(c.m('cord'), [k.p, k.p.clone().add(new Vector3(s * 0.012, -0.018, 0.012)), k.p.clone().add(new Vector3(s * 0.016, -0.05, 0.014))], 0.0024, sn, { cols: 5, caps: true });
    const P = (y: number, th: number, o: number) => { const q = onHead(c, y, th, 0); return q.p.addScaledVector(q.n, G(th, y) + o * hs); };
    // the holes for the eyes, one larger than the other; the mouth
    for (const s of [1, -1]) sheet(c.m('dark'), 5, 18, (u, v, q) => { const a = u * TAU, r = v * (s > 0 ? 1 : 0.84) * (1 + 0.07 * Math.sin(a * 5 + s)); q.copy(P(eye + (0.02 * hs * r * Math.sin(a)) / H, FRONT + s * 0.42 + 0.23 * r * Math.cos(a), 0.0009)); }, () => hd, new Vector3(0, 0, 1));
    const m = (u: number) => mth - 0.006 + (0.022 * hs * u * u) / H; sweep(c.m('dark'), spread(-1, 1, 17).map((u) => P(m(u), FRONT + u * 0.68, 0.0003)), 0.0018 * hs, hd, { cols: 4, caps: true });
    for (let i = 0; i < 6; i++) { if (c.ragged && i === 4) continue; const u = lerp(-0.86, 0.86, i / 5), y = m(u), l = 0.0125 * hs * (1 + 0.2 * Math.sin(i * 2.7)); sweep(c.m('dark'), [P(y + l / H, FRONT + u * 0.68 + 0.02, 0.0003), P(y, FRONT + u * 0.68, 0.001), P(y - l / H, FRONT + u * 0.68 - 0.02, 0.0003)], 0.002 * hs, hd, { cols: 4, caps: true }); }
    // a patch over one brow, a seam on the crown, straw out at the neck
    c.loft('patch', 'head', { from: eye + 0.17, to: eye + 0.33, theta: [FRONT - 0.78, FRONT - 0.28], rows: 5, cols: 7, tear: false, offset: (_k, th, y) => G(th, y) + 0.0022 * hs });
    for (let i = 0; i < 4; i++) { const y = eye + 0.18 + 0.045 * i; for (const a of [-0.78, -0.28]) sweep(c.m('dark'), [P(y, FRONT + a - 0.05, 0.0016), P(y, FRONT + a + 0.05, 0.003)], 0.0014 * hs, hd, { cols: 4, caps: true }); }
    for (let i = 0; i < 16; i++) { if (c.rand(i + 9) < open) continue; const a = (i / 16) * TAU + 0.2 * c.rand(i), q = on(t, t.m('neckBase', -0.004), a, g0 + 0.026), l = 0.035 + 0.03 * c.rand(i + 30), dir = q.n.clone().setY(-0.5 - 0.7 * c.rand(i + 50)).normalize(); sweep(c.m('straw'), [q.p, q.p.clone().addScaledVector(dir, l)], (f) => 0.0021 * (1 - 0.5 * f), skinAt(t, t.m('neckBase')), { cols: 4, caps: true }); }
  },
});

registerPart({
  id: 'strawcuffs',
  slot: 'arms',
  ...filed('medieval-modern europe horror | modern fantasy'),
  label: 'Straw at the wrists',
  about: 'A bunch of straw tied round each wrist with string, to stick out of a sleeve where a hand might have been.',
  walks: ['rogue', 'performer', 'labourer'],
  channels: { main: { label: 'Straw', color: '#d6b45c', kind: 'straw' }, second: { label: 'Older straw', color: '#a9853c', kind: 'straw' }, cord: { label: 'String', color: '#6f5330' } },
  build(c) {
    const arm = c.t.armL, w = arm.m('wrist', -0.03), g = (c.has('top', 'thicksleeves') ? LAYER.outer + 0.004 : c.has('top', 'sleeves') || c.has('top', 'sleeved') ? LAYER.top + 0.006 : LAYER.under) + 0.002;
    c.sides((side) => {
      const tube = c.tube('arm', side), hold = c.rigid(side === 'L' ? 'LeftLowerArm' : 'RightLowerArm'), N = c.torn ? 15 : 30;
      band(c, 'main', tube, w - 0.012 / arm.length, w + 0.014 / arm.length, g, 0.0055, { tear: false, steps: 4 });
      band(c, 'cord', tube, w - 0.004 / arm.length, w + 0.004 / arm.length, g + 0.005, 0.0035, { tear: false });
      const ax = on(tube, w + 0.05 / arm.length, 0, 0).p.add(on(tube, w + 0.05 / arm.length, Math.PI, 0).p).multiplyScalar(0.5).sub(on(tube, w, 0, 0).p.add(on(tube, w, Math.PI, 0).p).multiplyScalar(0.5)).normalize();
      for (let i = 0; i < N; i++) for (const e of [1, -1]) { if (e < 0 && i % 2) continue; const a = (i / N) * TAU + 0.15 * c.rand(i + (side === 'L' ? 0 : 50)), q = on(tube, w + (0.008 * e) / arm.length, a, g + 0.002), l = (e > 0 ? 0.055 : 0.03) + 0.03 * c.rand(i + 70), d = ax.clone().multiplyScalar(e).addScaledVector(q.n, 0.35 + 0.45 * c.rand(i + 90)).normalize(); sweep(c.m(i % 3 ? 'main' : 'second'), [q.p, q.p.clone().addScaledVector(d, l * 0.5).addScaledVector(ax, 0.006 * e), q.p.clone().addScaledVector(d, l)], (f) => 0.0023 * (1 - 0.5 * f), hold, { cols: 4, caps: true }); }
    });
  },
});

registerPart({
  id: 'halo',
  slot: 'hat',
  ...filed('medieval-modern europe | modern fantasy'),
  label: 'Halo',
  about: 'A ring of light that hangs over the head by itself, for a saint; leave it ragged and it is a hoop of gilt wire on a stalk, for the nativity play.',
  walks: ['performer', 'learned', 'townsfolk'],
  channels: { glow: { label: 'Light', color: '#ffd978', kind: 'glow' }, wire: { label: 'Gilt wire', color: '#d9b04a', kind: 'metal' } },
  hat: { hair: 'keep' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), top = onHead(c, 1, FRONT, 0).p, up = hairOffsetAt(c, 1, FRONT), C = top.clone().add(new Vector3(0, up + 0.062 * hs, -0.012 * hs)), R = 0.098 * hs, old = c.ragged || c.torn, ring = (r: number) => spread(0, TAU, 49).slice(0, 48).map((a) => C.clone().add(new Vector3(Math.cos(a) * r, (old ? 0.004 * Math.sin(a * 3) * hs : 0) + 0.02 * hs * Math.sin(-a), Math.sin(a) * r)));
    sweep(c.m(old ? 'wire' : 'glow'), ring(R), old ? 0.0042 * hs : 0.0062 * hs, hd, { closed: true, cols: 8 });
    if (!old) return;
    // the wire: from the hoop down behind to a band round the head
    const t0 = 0.86, b = onHead(c, t0, BACK, (hairOffsetAt(c, t0, BACK) + 0.003 * hs) / hs).p;
    if (!c.torn) sweep(c.m('wire'), [C.clone().add(new Vector3(0, 0.02 * hs, -R)), C.clone().add(new Vector3(0, -0.03 * hs, -R - 0.004 * hs)), b], 0.0022 * hs, hd, { cols: 5, caps: true });
    piping(c, 'wire', 'head', (f) => [t0, FRONT + f * TAU], (th, t) => hairOffsetAt(c, t, th) + 0.002 * hs, 0.0024 * hs, 60, 5);
  },
});

registerPart({
  id: 'fairywings',
  slot: 'back',
  ...filed('steam-modern europe | modern fantasy'),
  label: 'Fairy wings',
  about: 'Two pairs of clear wings, veined like a dragonfly\'s with a rim of light wire: either they grew there, or they are on two loops of elastic and were bought this afternoon.',
  walks: ['performer', 'townsfolk'],
  channels: { main: { label: 'Membrane', color: '#c8e6f0', kind: 'glass', opacity: 0.42 }, vein: { label: 'Veins & rim', color: '#6fa9b8', kind: 'metal' }, spot: { label: 'Spots', color: '#e6a9cf', kind: 'glass', opacity: 0.75 } },
  build(c) {
    const d = c.d, chest = c.rigid('Chest'), z0 = clearBack(c) + 0.004, y0 = d.shoulderY - 0.09, k = backScale(c);
    // [reach, height, lean up, how far it stands back]
    for (const s of [1, -1]) for (const [w, [reach, wide, up, back]] of ([[0.5, 0.17, 0.62, 0.14], [0.36, 0.14, -0.55, 0.1]] as [number, number, number, number][]).entries()) {
      const root = new Vector3(s * 0.022, y0 - 0.05 * w, -z0), ca = Math.cos(up), sa = Math.sin(up), cut = c.torn && s > 0 && w === 0 ? 0.62 : 1;
      const P = (f: number, v: number, o = 0) => { const h = wide * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(f, 0.72))), 0.72) * (w ? 1.1 : 1), x = f * reach * cut, y = v * h * (v > 0 ? 0.62 : 1), u = x * ca - y * sa * 1, q = x * sa + y * ca; return root.clone().add(new Vector3(s * u * k, q * k, -(back * Math.sin(f * 1.7) + 0.02 * v * v * f) * k - o)); };
      sheet(c.m('main'), 10, 22, (u, v, q) => void q.copy(P(0.02 + 0.98 * u, v * 2 - 1)), () => chest, new Vector3(0, 0, -1));
      const rim = [...spread(0.02, 1, 22).map((f) => P(f, 1)), ...spread(1, 0.02, 22).map((f) => P(f, -1))]; sweep(c.m('vein'), rim, 0.0027, chest, { closed: true, cols: 5 });
      for (const v of [-0.62, -0.22, 0.2, 0.6]) sweep(c.m('vein'), spread(0.02, 0.93, 14).map((f) => P(f, v * Math.min(1, f * 2.2))), (f) => 0.0021 * (1 - 0.55 * f), chest, { cols: 4 });
      for (const f of c.ragged ? [0.62] : [0.4, 0.62, 0.8]) sweep(c.m('vein'), spread(-0.95, 0.95, 9).map((v) => P(f + 0.05 * (1 - v * v), v)), 0.0013, chest, { cols: 4 });
      for (const [f, v, r] of [[0.8, -0.35, 0.021], [0.68, -0.55, 0.014], [0.86, 0.15, 0.012]] as const) if (cut === 1) for (const o of [1, -1]) ball(c.m('spot'), facing(P(f, v, 0.0014 * o), new Vector3(0, 0, -1), [r * k, r * k, 0.001]), chest, { rows: 3, cols: 12 });
    }
    // the elastic: a loop over each shoulder, and the boss they hang from
    ball(c.m('vein'), facing(new Vector3(0, y0 - 0.02, -z0 - 0.002), new Vector3(0, 0, -1), [0.026, 0.042, 0.009]), chest, { rows: 6, cols: 12 });
    const t = c.t.torso, sk = torsoSkin(c), G = topLayer(c) + 0.003;
    for (const s of [1, -1]) { const p = [on(t, t.m('chest', 0.06), BACK + s * 0.12, G), on(t, t.m('collar', -0.04), BACK + s * 0.55, G), on(t, t.m('collar', 0.0), s > 0 ? 0 : Math.PI, G), on(t, t.m('collar', -0.05), FRONT - s * 0.75, G), on(t, t.m('chest', -0.02), FRONT - s * 1.05, G), on(t, t.m('chest', -0.05), s > 0 ? 0 : Math.PI, G), on(t, t.m('chest', -0.03), BACK + s * 0.5, G), on(t, t.m('chest', 0.03), BACK + s * 0.12, G)].map((q) => q.p); p[2].set(s * (d.shX - 0.075), Math.max(p[2].y, d.shoulderY + 0.05 + topLayer(c)), -0.004); sweep(c.m('vein'), smooth(p, 4), 0.0026, sk, { cols: 5 }); }
  },
});

export const PAGEANT_PRESETS: Record<string, FlexoidConfig> = {
  // was at the first one, in the rain, when there were nine people
  Metalhead: {
    features: 'heavy', build: 'heavy', age: 'adult',
    colors: { skin: '#e9b897', hair: '#3a2618', eyes: '#566470' },
    parts: { hair: 'long', beard: 'full', top: { id: 'tee', colors: { main: '#141316' } }, bottom: 'jeans', boots: 'hightops', harness: 'battlevest', arms: 'spiked', belt: 'chain' },
  },
  // ladies and gentlemen, children of all ages
  Ringmaster: {
    features: 'hawk', build: 'average', age: 'adult',
    colors: { skin: '#e6b092', hair: '#1e1512', eyes: '#4c5a62' },
    parts: { hair: 'sidepart', beard: 'moustache', hat: 'tophat', top: 'ringcoat', bottom: { id: 'breeches', colors: { main: '#f0ece2' } }, boots: { id: 'tall', colors: { main: '#17151a' } }, gloves: 'short' },
  },
  // has danced on that toe for a week, and it is broken
  Ballerina: {
    features: 'fine', build: 'slight', age: 'adult', frame: 'feminine',
    colors: { skin: '#f0d0bc', hair: '#2e1e16', eyes: '#5a4a3a', mouth: '#b5525c' },
    parts: { hair: 'chignon', top: 'tutu', bottom: { id: 'tights', colors: { main: '#f0d9da', tights: '#f0d9da', band: '#f0d9da' } }, boots: 'pointeshoes', neck: 'choker' },
  },
  // knows, and has it written down twice
  Giftbringer: {
    features: 'round', build: 'heavy', age: 'elder',
    body: { belly: 0.9 },
    colors: { skin: '#eeb49c', hair: '#f2efe8', eyes: '#4f7a94' },
    parts: { hair: 'long', beard: 'long', hat: 'giftcap', top: 'giftcoat', bottom: { id: 'trousers', colors: { main: '#8c1f26' } }, boots: { id: 'tall', colors: { main: '#1b1715' } }, gloves: 'mittens' },
  },
  // is eight, and has been all these houses already
  Partyskeleton: {
    features: 'round', build: 'average', age: 'child',
    colors: { skin: '#e8b592', hair: '#5a3a22', eyes: '#4a6a52' },
    parts: { hair: 'short', top: 'skeletonsuit', bottom: 'skeletontights', boots: { id: 'sneakers', colors: { main: '#1b1b1f' } }, mask: 'skullmask' },
  },
  // was put up in May. Nobody put up the second one
  Strawman: {
    features: 'lean', build: 'slight', age: 'adult',
    colors: { skin: '#c9a37c', hair: '#6a4a2c', eyes: '#3a2a1c' },
    parts: { hair: 'buzz', hat: 'straw', top: 'flannel', bottom: 'overalls', boots: 'workboots', mask: 'sackmask', arms: 'strawcuffs' },
  },
  // stands on the left of the stable and must not wave
  Nativityangel: {
    features: 'heart', build: 'average', age: 'child', frame: 'feminine',
    colors: { skin: '#f1cdb6', hair: '#d9b36a', eyes: '#6089a0' },
    parts: { hair: 'ringlets', hat: 'halo', top: { id: 'robe', colors: { main: '#f4f1e8' } }, bottom: 'briefs', boots: 'sandals', back: 'wings' },
  },
  // grants two of the three
  Fairy: {
    features: 'heart', build: 'slight', age: 'adult', frame: 'feminine',
    colors: { skin: '#e8bfa6', hair: '#c9803c', eyes: '#5aa088', mouth: '#c25a78' },
    parts: { hair: 'halfup', hat: 'flowerwreath', top: { id: 'sundress', colors: { main: '#b8d8b0' } }, bottom: 'briefs', boots: 'flats', back: 'fairywings' },
  },
};
