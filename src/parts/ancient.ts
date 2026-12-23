import { CatmullRomCurve3, Matrix4, Vector3 } from 'three';
import { FINGERS, Skin } from '../core/bones';
import { sweep } from '../core/builder';
import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import { ball, facing, sheet } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { Ctx, registerPart } from './types';
import { armholeSeam, topEase, topLayer, BACK, band, creases, finer, FRONT, HIP_LENGTH, INK, joint, LAYER, legCover, near, OWN_THIGH, piping, pleatLines, ridge, rivets, seat, seatCover, shoulderCaps, shoulderLift, shoulderPoint, skinAt, sleeveTube, skirt, skirtLines, SkirtOpts, spread, strokes, torsoStrokes, trouserLegs, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bustLines, collarTrim, cuffs, Fit, fitted, fittedSleeves, Line, neckline, overLeft, overShoulder, strapLine, StrapLine, torsoCover } from './tops';
import { legLines, outer } from './bottoms';
import { bootCovers, BootSpec, collar as bootCollar, onShaft, seam, SHAFT, shaft, shaftBand, shaftSeam, shoe, sole as bootSole, stud, upper, welt, footEdge } from './boots';
import { dome, gapOf, hoop, lineOf, overTop } from './hats';
import { curtain, fromFront, hairOffsetAt, hangSkin, onHead, stand } from './hair';
import { onTorso } from './back';
import { cloak, shoulderClear, topGap } from './capes';
import { drape } from './drape';
import { digit, handScale, PALM, sideBone, sleeveGap } from './gloves';
import { strap } from './boots';
import { armGap, mixSkin, shinGap, sling, slingStrap, strap as gearStrap, legGap, on } from './gear';
import { upperArmGap } from './modern';
import { curve } from '../anim/pose';
import { filed } from './worlds';


/**
 * The ancient world, from the Nile to the northern frontier: draped and pinned cloth, belted tunics, a soldier's
 * banded armour, a pleated linen kilt. Nothing here is tailored; what gives a garment its shape is a belt, a pin
 * at the shoulder and the way the cloth is wound. The slots it has nothing of its own for are filled from the
 * core and the historic wardrobe, which are filed under `ancient` as well.
 */

const _p = new Vector3();
const _n = new Vector3();
const X = new Vector3(1, 0, 0);

/** Cloth pulled up through a belt and let fall over it: the gap of a bodice that blouses out above the waist. */
export const bloused = (c: Ctx, O: number, waist: number, full = 0.008): Fit => {
  const L = c.t.torso.length;
  return (_th, tt) => O + full * smoothstep(waist - 0.01 / L, waist + 0.03 / L, tt) * (1 - smoothstep(waist + 0.04 / L, waist + 0.13 / L, tt));
};

/** A round brooch on each shoulder, where a pinned garment is held together. */
export function shoulderPins(c: Ctx, channel: string, line: StrapLine, off: number, r = 0.014): void {
  const t = c.t.torso, cut = line.cut, lift = shoulderLift(c);
  // (on the middle of the strap, a little to the front)
  for (const th of cut ? [0.5, Math.PI - 0.5] : [FRONT - 0.98, FRONT + 0.98]) {
    const at = cut ? (cut.neck(th) + cut.holes[0].t + Math.max(...cut.holes.map((h) => h.half(th)))) / 2 : line(th) - 0.026 / t.length;
    rivets(c, channel, t, at, [th], off + lift(th, at), r);
  }
}

/** A cord tied round the waist, knotted a little off the middle with two ends hanging. */
export function girdle(c: Ctx, channel: string, at: number, off: number, r = 0.0042, tails = 0.1): void {
  const t = c.t.torso;
  piping(c, channel, t, (f) => [at, f * TAU], off, r, 36, 5);
  const th = FRONT - 0.3;
  t.surf(at, th, _p, _n);
  const knot = _p.clone().addScaledVector(_n, off + r);
  const s = skinAt(t, at);
  ball(c.m(channel), facing(knot, _n, [r * 2.2, r * 2.4, r * 1.6]), s, { rows: 4, cols: 7 });
  for (const dx of [-0.008, 0.01]) {
    const pts = [0, 0.4, 1].map((f) => knot.clone().add(new Vector3(dx * (1 + f), -tails * f * (dx > 0 ? 1 : 0.8), 0.003 + 0.004 * f)));
    sweep(c.m(channel), pts, r * 0.85, c.rigid('Hips'), { caps: true, cols: 5 });
  }
}

registerPart({
  id: 'tunica',
  slot: 'top',
  ...filed('ancient mediterranean'),
  label: 'Belted tunic',
  about: 'A knee-length wool tunic with short loose sleeves and two dyed stripes from shoulder to hem, bloused over a cord belt: what nearly everyone in an ancient town works and walks in.',
  walks: ['labourer', 'townsfolk', 'traveller', 'rogue', 'guard'],
  tags: ['skirted', 'halfsleeves'],
  variants: { broad: { label: 'One broad stripe down the middle, a senator\'s' } },
  channels: { main: { label: 'Wool', color: '#d8ccb0' }, stripe: { label: 'Stripes', color: '#8a2f2f' }, belt: { label: 'Cord belt', color: '#5a3f28', kind: 'leather' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top + 0.001;
    const waist = t.m('waist', -0.03);
    const fit = bloused(c, O, waist);
    const neck = neckline(c, 0.012);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt));
    // the stripes run over the shoulders and down to the hem, front and back
    const S = 0.46, broad = c.variant === 'broad', bars = broad ? [FRONT, BACK] : [FRONT - S, FRONT + S, BACK - S, BACK + S], half = broad ? 0.27 : 0.085;
    for (const a of bars) ridge(c, 'stripe', 'torso', waist, neck(a) - 0.004 / L, a, half, (_k, th, tt) => fit(th, tt) + 0.0004, 0.001, 30);
    torsoStrokes(c, 'ink', fit, [[waist + 0.03 / L, t.m('chest', 0.07), Math.PI / 2, Math.PI / 2]], { taper: false, width: 0.0018 });
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('waist', 0.07), t.m('waist', 0.03), 1.3, 0.75], [t.m('waist', 0.1), t.m('waist', 0.075), 1.05, 0.2], [t.m('chest', 0.07), t.m('chest', 0.03), 1.38, 0.85]]);
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('waist', 0.08), t.m('waist', 0.04), 1.3, 0.75], [t.m('chest', 0.06), t.m('chest', 0.03), 1.3, 0.8]], {}, BACK);
    bustLines(c, 'ink', fit);
    const shape = { top: t.sOf(waist), hem: c.d.hipY - 0.31, offset: O, flare: 0.05, pleats: 7, pleatDepth: 0.014, cols: 44, ...HIP_LENGTH, bloom: 0.009 };
    skirt(c, 'main', shape);
    for (const a of bars) skirt(c, 'stripe', { ...shape, theta: [a - half, a + half], range: [0.02, 1], extra: 0.0012, lip: 0, cols: broad ? 6 : 2 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.3, 0.9]);
    const end = c.t.armL.m('bicep', 0.05);
    const sl = fitted(c, O, { tight: 0.005, slack: 0.004 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', lip: 0.007, neck });
    girdle(c, 'belt', t.m('waist', -0.028), O + 0.002);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.085)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('bicep', 0.05))],
});

// the pinned tunic of the Greek street, to the knee, or (`long`) to the ankle in finer and deeper folds
function chitonOf(c: Ctx, long: boolean): void {
  const t = c.t.torso, L = t.length, O = LAYER.top;
  const waist = t.m('waist', -0.03);
  const fit = bloused(c, O, waist, 0.011);
  const line = strapLine(c, 0.105, 0.045, 0.03);
  underBriefs(c, 'main');
  bodice(c, 'main', waist, line, (_k, th, tt) => fit(th, tt));
  shoulderPins(c, 'pins', line, O + 0.002);
  // the cloth falls from the pins in long folds that the belt gathers
  const lines: [number, number, number, number][] = [];
  for (const a of [0.2, 0.48, 0.78, 1.1]) lines.push([waist + 0.045 / L, t.m('chest', 0.03 + 0.05 * (1 - a)), a, a * 0.86 + 0.04]);
  torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, lines, { width: 0.0017 });
  torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, lines.slice(1), { width: 0.0017 }, BACK);
  bustLines(c, 'ink', fit, { under: false });
  const shape = { top: t.sOf(waist), hem: long ? c.d.ankleY + 0.045 : c.d.hipY - 0.34, offset: O, flare: long ? 0.075 : 0.05, pleats: long ? 15 : 11, pleatDepth: 0.012, cols: 48, ...HIP_LENGTH, bloom: 0.011 };
  skirt(c, 'main', shape);
  skirt(c, 'trim', { ...shape, range: [long ? 0.95 : 0.9, 1], extra: 0.0022 });
  skirt(c, 'trim', { ...shape, range: long ? [0.92, 0.931] : [0.84, 0.862], extra: 0.0014, lip: 0 });
  skirtLines(c, 'ink', shape, pleatLines(shape), [0.2, long ? 0.9 : 0.82]);
  band(c, 'trim', 'torso', t.m('waist', -0.048), t.m('waist', -0.012), O + 0.001, 0.0045);
}

registerPart({
  id: 'chiton',
  slot: 'top',
  ...filed('ancient mediterranean'),
  label: 'Pinned chiton',
  about: 'A sleeveless knee-length tunic of light linen, pinned with a brooch on each shoulder and belted with a band, a patterned border at the hem: the dress of the Greek street, of a messenger, a potter or a young philosopher.',
  walks: ['townsfolk', 'learned', 'traveller', 'performer', 'labourer'],
  tags: ['skirted', 'lowneck'],
  channels: { main: { label: 'Linen', color: '#efe8d6' }, trim: { label: 'Border & belt', color: '#2f5a8a' }, pins: { label: 'Shoulder pins', color: '#c9a44a', kind: 'metal' }, ink: INK },
  build: (c) => chitonOf(c, false),
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.11)), ...underBriefsCovers(c)],
});

registerPart({
  id: 'longchiton',
  slot: 'top',
  ...filed('ancient mediterranean'),
  label: 'Long chiton',
  about: 'The pinned tunic let down to the ankle: fine linen in many narrow folds, a brooch on each shoulder, a band at the waist and a patterned border above the feet. A charioteer at the games, a player of the lyre, an elder of the council, a priest at the altar.',
  walks: ['gentry', 'learned', 'performer', 'townsfolk'],
  tags: ['skirted', 'lowneck'],
  channels: { main: { label: 'Linen', color: '#efe8d6' }, trim: { label: 'Border & belt', color: '#8a3a2e' }, pins: { label: 'Shoulder pins', color: '#c9a44a', kind: 'metal' }, ink: INK },
  build: (c) => chitonOf(c, true),
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.11)), ...underBriefsCovers(c)],
});

registerPart({
  id: 'peplos',
  slot: 'top',
  ...filed('ancient mediterranean'),
  label: 'Peplos',
  about: 'A long sleeveless gown of one length of wool, folded over at the top so a second layer hangs to the waist, pinned on both shoulders and girdled: a woman of the ancient town, a priestess, a figure from a vase.',
  walks: ['townsfolk', 'gentry', 'learned', 'performer'],
  frame: 'feminine',
  tags: ['skirted', 'lowneck'],
  channels: { main: { label: 'Wool', color: '#c9683e' }, trim: { label: 'Borders', color: '#f0e2b8' }, cord: { label: 'Girdle', color: '#e6d9b0', kind: 'cloth' }, pins: { label: 'Shoulder pins', color: '#c9a44a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top;
    const waist = t.m('waist', -0.03);
    const line = strapLine(c, 0.105, 0.05, 0.03);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, line, O);
    // the overfold: a second layer from the shoulders, its free edge swinging clear above the girdle
    const fold = t.m('waist', 0.035);
    const over: Fit = (th, tt) => O + 0.003 + 0.007 * smoothstep(fold + 0.09 / L, fold, tt) + 0.0018 * Math.sin(th * 9) * smoothstep(fold + 0.14 / L, fold, tt);
    bodice(c, 'main', fold, line, (_k, th, tt) => over(th, tt));
    band(c, 'trim', 'torso', fold + 0.004 / L, fold + 0.026 / L, 0, 0, { cols: 60, offset: (_k, th, tt) => over(th, tt) + 0.0018 });
    shoulderPins(c, 'pins', line, O + 0.005);
    torsoStrokes(c, 'ink', (th, tt) => over(th, tt) + 0.0005, [[fold + 0.04 / L, t.m('chest', 0.04), 0.3, 0.36], [fold + 0.04 / L, t.m('chest', 0.0), 0.95, 0.85]], { width: 0.0017 });
    torsoStrokes(c, 'ink', (th, tt) => over(th, tt) + 0.0005, [[fold + 0.04 / L, t.m('chest', 0.05), 0.4, 0.44], [fold + 0.04 / L, t.m('chest', 0.0), 1.0, 0.9]], { width: 0.0017 }, BACK);
    bustLines(c, 'ink', over, { under: false });
    const shape = { top: t.sOf(waist), hem: 0.065, offset: O, flare: 0.26, pleats: 12, pleatDepth: 0.02, cols: 60, clear: 0.02, seat: 0.08, ...OWN_THIGH };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.95, 1], extra: 0.0026 });
    skirt(c, 'trim', { ...shape, range: [0.918, 0.932], extra: 0.0016, lip: 0 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.08, 0.9]);
    girdle(c, 'cord', t.m('waist', -0.02), O + 0.002, 0.0038, 0.16);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.11)), ...underBriefsCovers(c)],
});

registerPart({
  id: 'toga',
  slot: 'top',
  ...filed('ancient mediterranean'),
  label: 'Toga',
  about: 'A long white tunic under a great length of wool wound round the body, over the left shoulder and arm and across the chest, with a coloured border: a citizen of rank, a magistrate, a senator.',
  walks: ['gentry', 'learned'],
  tags: ['skirted', 'halfsleeves', 'outer'],
  channels: { main: { label: 'Tunic', color: '#e9e2d0' }, drape: { label: 'Toga', color: '#f3eee0' }, border: { label: 'Border', color: '#6a2a5a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top;
    const waist = t.m('waist', -0.03);
    const neck = neckline(c, 0.014);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    collarTrim(c, 'main', neck, O, 0.008);
    const end = c.t.armL.m('bicep', 0.05);
    const sl = fitted(c, O, { tight: 0.005, slack: 0.004 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', lip: 0.007, neck });
    // the wool crosses the chest from the left shoulder to the right hip and comes back up behind
    const u = (th: number) => Math.pow((1 + Math.cos(th)) / 2, 0.75);
    const hi = (th: number) => lerp(t.m('waist', 0.075), neck(th) - 0.004 / L, u(th));
    const lo = (th: number) => lerp(t.m('waist', -0.08), t.m('collar', -0.13), u(th));
    const D = LAYER.outer + 0.002;
    const sash = (k: number, th: number) => D + 0.0055 * Math.pow(Math.sin(k * Math.PI * 4.5), 2) * Math.sin(Math.PI * Math.min(1, k * 1.2)) + 0.007 * Math.sin(Math.PI * k) * (1 - 0.5 * u(th));
    c.loft('drape', 'torso', { from: lo, to: hi, offset: (k, th) => sash(k, th), lipStart: 0.006, lipEnd: 0.006, rows: 27, cols: 56 });
    c.loft('border', 'torso', { from: (th) => lerp(lo(th), hi(th), 0.86), to: (th) => lerp(lo(th), hi(th), 0.97), offset: (k, th) => sash(0.86 + 0.11 * k, th) + 0.0012, rows: 2, cols: 56 });
    for (const f of [2, 4, 6].map((i) => i / 9)) piping(c, 'ink', t, (g) => [lerp(lo(g * TAU), hi(g * TAU), f), g * TAU], (th) => sash(f, th) + 0.0006, 0.0011, 56, 3);
    // and falls to the ankles in heavy folds, shorter on the right where it is gathered up
    const shape = { top: t.sOf(waist), hem: 0.1, offset: D - 0.002, flare: 0.24, pleats: 7, pleatDepth: 0.034, sharp: true, cols: 52, clear: 0.03, seat: 0.09, bloom: 0.006, hemFn: (th: number) => -0.1 * near(th, Math.PI - 0.5, 1.3), ...OWN_THIGH };
    skirt(c, 'drape', shape);
    skirt(c, 'border', { ...shape, range: [0.94, 0.985], extra: 0.002, lip: 0 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.12, 0.9]);
    // the end of it lies over the left arm to the elbow
    const arm = c.tube('arm', 'L'), a0 = arm.m('shoulder', 0.02), a1 = arm.m('elbow', 0.015);
    const over = (th: number, tt: number) => { const k = clamp((tt - a0) / (a1 - a0), 0, 1); return D + 0.009 + 0.003 * Math.sin(th * 5 + k * 6) * k + 0.006 * k * k; };
    shoulderCaps(c, 'drape', D + 0.009, hi, false, 'L');
    sleeveTube(c, 'drape', arm, a1, over, { rows: 16, lip: 0.008 });
    armholeSeam(c, 'drape', over, 0.003, 'L');
    c.loft('border', arm, { from: lerp(a0, a1, 0.9), to: lerp(a0, a1, 0.985), steps: 2, cols: 20, offset: (_k, th, tt) => over(th, tt) + 0.0012 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.085)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('bicep', 0.05))],
});

/**
 * Strips of leather or stiffened linen hanging over the skirt of a tunic, `drop` below the hips: cut from the tunic's
 * own surface and lying on it, so that neither comes through the other in a stride. Draws a band across them.
 */
function stripsOver(c: Ctx, channel: string, tunic: SkirtOpts, drop: number, n: number, lift: number, shift = 0, theta?: [number, number]): (channel: string, a: number, b: number) => void {
  const end = (tunic.top - (c.d.hipY - drop)) / (tunic.top - tunic.hem), rows = 26, on = { ...tunic, rows, theta, extra: lift, lip: 0 };
  skirt(c, channel, { ...on, range: [0, end] });
  // (the thickness of their ends)
  skirt(c, 'ink', { ...on, range: [end - 0.012, end + 0.004], extra: lift - 0.0012 });
  const lines = Array.from({ length: n }, (_, i) => ((i + shift) * TAU) / n + 0.02).filter((a) => !theta || (a > theta[0] + 0.03 && a < theta[1] - 0.03));
  skirtLines(c, 'ink', on, lines, [0.03, end], 0.006);
  return (ch, a, b) => skirt(c, ch, { ...on, range: [a * end, b * end], extra: lift + 0.0014 });
}

registerPart({
  id: 'lorica',
  slot: 'top',
  ...filed('ancient mediterranean'),
  label: 'Banded cuirass',
  about: 'Armour of overlapping iron hoops round the body and curved plates over the shoulders, tied with brass fittings, worn on a red tunic with a studded belt and a fringe of leather strips: the soldier of an ancient legion.',
  walks: ['guard'],
  tags: ['armor', 'skirted', 'halfsleeves'],
  channels: {
    main: { label: 'Iron hoops', color: '#9aa0a6', kind: 'metal' },
    trim: { label: 'Brass fittings', color: '#b8923f', kind: 'metal' },
    under: { label: 'Tunic', color: '#9a2f2a' },
    strap: { label: 'Belt & strips', color: '#5a3a24', kind: 'leather' },
    ink: INK,
  },
  build(c) {
    c.whole();
    const t = c.t.torso, L = t.length, A = LAYER.armor - 0.004, U = LAYER.top;
    const waist = t.m('waist', -0.03);
    const neck = neckline(c, 0.01);
    underBriefs(c, 'under');
    bodice(c, 'under', waist, neck, U);
    const end = c.t.armL.m('bicep', 0.06);
    const sl = fitted(c, U, { tight: 0.004, slack: 0.004 });
    fittedSleeves(c, 'under', end, sl, { ink: 'ink', lip: 0.007, neck });
    const tunic = { top: t.sOf(waist), hem: c.d.hipY - 0.3, offset: U, flare: 0.05, pleats: 8, pleatDepth: 0.007, cols: 60, ...HIP_LENGTH };
    skirt(c, 'under', tunic);
    skirtLines(c, 'ink', tunic, pleatLines(tunic), [0.85, 0.96]);
    // girth hoops, each lapping over the one below
    const g0 = t.m('belt', 0.012), g1 = t.m('chest', 0.012), N = 6;
    for (let i = 0; i < N; i++) {
      const a = lerp(g0, g1, i / N), b = lerp(g0, g1, (i + 1.22) / N);
      c.loft('main', 'torso', { from: a, to: b, steps: 3, cols: 44, lipStart: 0.005, offset: (k) => A + 0.0075 * (1 - k) });
      piping(c, 'ink', t, (f) => [a + 0.001 / L, f * TAU], A + 0.0076, 0.0013, 40, 3);
    }
    // breast and back plates up to the collar, and a brass-bound neck
    const top: Line = (th) => neck(th) - 0.012 / L;
    c.loft('main', 'torso', { from: g1 - 0.006 / L, to: top, rows: 12, cols: 44, lipStart: 0.004, lipEnd: 0.006, offset: (k) => A - 0.003 - 0.004 * k });
    piping(c, 'trim', t, (f) => [top(f * TAU), f * TAU], A - 0.006, 0.0034, 40, 5);
    strokes(c, 'ink', 'torso', A - 0.002, [[g1 + 0.004 / L, top(FRONT), FRONT, FRONT], [g1 + 0.004 / L, top(BACK), BACK, BACK]], { taper: false, width: 0.0016 });
    // the hoops close down the front with brass ties
    for (let i = 0; i < N; i++) {
      const tt = lerp(g0, g1, (i + 0.5) / N);
      band(c, 'trim', 'torso', tt - 0.007 / L, tt + 0.007 / L, A + 0.0045, 0.0016, { theta: [FRONT - 0.13, FRONT + 0.13], cols: 4 });
      rivets(c, 'trim', 'torso', tt, [BACK - 0.1, BACK + 0.1], A + 0.004, 0.0048);
    }
    strokes(c, 'ink', 'torso', A + 0.0082, [[g0, g1, FRONT, FRONT]], { taper: false, width: 0.0014 });
    rivets(c, 'trim', 'torso', lerp(g1, top(FRONT), 0.45), [FRONT - 0.38, FRONT + 0.38], A - 0.004, 0.0075);
    // shoulder guards: four curved lames over each arm, the upper ones lapping the lower
    c.sides((side) => {
      const arm = c.tube('arm', side);
      const s0 = arm.m('shoulder', -0.035), s1 = arm.m('bicep', 0.0);
      for (let i = 0; i < 4; i++) {
        const a = lerp(s0, s1, i / 4), b = lerp(s0, s1, (i + 1.25) / 4);
        c.loft('main', arm, { from: a, to: b, steps: 3, cols: 18, theta: [FRONT - 1.9, FRONT + 1.9], lipEnd: 0.005, offset: (k) => A + 0.003 + 0.007 * k });
        piping(c, 'ink', arm, (f) => [b - 0.001 / arm.length, FRONT - 1.85 + 3.7 * f], A + 0.0105, 0.0013, 16, 3);
      }
      rivets(c, 'trim', arm, lerp(s0, s1, 0.5), [FRONT - 1.5, FRONT + 1.5], A + 0.008, 0.0044);
    });
    // a broad belt with brass plates, a fringe of leather strips all round and the studded apron in front
    const b0 = t.m('belt', -0.03), b1 = t.m('belt', 0.016);
    band(c, 'strap', 'torso', b0, b1, A + 0.003, 0.004);
    rivets(c, 'trim', 'torso', (b0 + b1) / 2, spread(FRONT - 2.6, FRONT + 2.6, 11), A + 0.0075, 0.0062);
    stripsOver(c, 'strap', tunic, 0.19, 22, 0.007);
    const apron = stripsOver(c, 'strap', tunic, 0.26, 40, 0.0125, 0, [FRONT - 0.3, FRONT + 0.3]);
    for (const r of [0.3, 0.55, 0.8]) apron('trim', r, r + 0.07);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.085)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('bicep', 0.06))],
});

registerPart({
  id: 'kalasiris',
  slot: 'top',
  ...filed('ancient nile'),
  label: 'Linen sheath',
  about: 'A narrow ankle-length dress of finely pleated white linen on two broad straps, with a long coloured sash knotted in front: a woman of the Nile, from a weaver to a queen.',
  walks: ['townsfolk', 'gentry', 'performer', 'learned', 'labourer'],
  frame: 'feminine',
  tags: ['skirted', 'lowneck', 'fitted'],
  channels: { main: { label: 'Pleated linen', color: '#f2eee2' }, sash: { label: 'Sash', color: '#b5472e' }, trim: { label: 'Sash ends & hem', color: '#d9b04a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top - 0.0005;
    const fit: Fit = () => O;
    const line = strapLine(c, 0.125, 0.085, 0.05);
    const waist = t.m('waist', -0.02);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, line, O);
    // fine pleats run the whole length of it
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [0.14, 0.42, 0.72, 1.02, 1.32].map((a): [number, number, number, number] => [waist + 0.03 / L, t.m('chest', -0.02 - 0.04 * a), a, a]), { taper: false, width: 0.0012 });
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [0.14, 0.42, 0.72, 1.02, 1.32].map((a): [number, number, number, number] => [waist + 0.03 / L, t.m('chest', 0.02), a, a]), { taper: false, width: 0.0012 }, BACK);
    bustLines(c, 'ink', fit, { under: false });
    const shape = { top: t.sOf(waist), hem: 0.1, offset: O, flare: 0.1, pleats: 26, pleatDepth: 0.0045, cols: 78, clear: 0.014, seat: 0.07, ...OWN_THIGH };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.965, 1], extra: 0.002 });
    skirtLines(c, 'ink', shape, pleatLines(shape).filter((_a, i) => i % 2 === 0), [0.03, 0.95], 0.003);
    // the sash, wound twice, its two long ends hanging down the front
    band(c, 'sash', 'torso', t.m('waist', -0.05), t.m('waist', 0.012), O + 0.0005, 0.0055);
    for (const [a, len] of [[FRONT - 0.075, 0.62], [FRONT + 0.06, 0.52]] as const) {
      skirt(c, 'sash', { ...shape, theta: [a - 0.07, a + 0.07], range: [0, len], extra: 0.005, lip: 0, cols: 3, pleats: 0 });
      skirt(c, 'trim', { ...shape, theta: [a - 0.07, a + 0.07], range: [len - 0.05, len], extra: 0.0062, lip: 0, cols: 3, pleats: 0 });
    }
    t.surf(t.m('waist', -0.02), FRONT, _p, _n);
    ball(c.m('sash'), facing(_p.clone().addScaledVector(_n, O + 0.012), _n, [0.024, 0.02, 0.012]), skinAt(t, t.m('waist', -0.02)), { rows: 5, cols: 8 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.02), c.t.torso.m('collar', -0.13)), ...underBriefsCovers(c)],
});

registerPart({
  id: 'shendyt',
  slot: 'bottom',
  ...filed('ancient nile'),
  label: 'Linen kilt',
  about: 'A wrapped kilt of pleated white linen that ends above the knee, with a stiff panel hanging in front from a knotted belt: field hands, scribes and soldiers of the Nile, and the men who rule them.',
  walks: ['labourer', 'townsfolk', 'learned', 'gentry', 'guard', 'performer'],
  frame: 'masculine',
  channels: { main: { label: 'Pleated linen', color: '#f0ebdc' }, apron: { label: 'Front panel', color: '#e2d6b4' }, belt: { label: 'Belt', color: '#c9a44a', kind: 'cloth' }, ink: INK },
  build(c) {
    const t = c.t.torso, d = c.d, B = LAYER.bottom + 0.001;
    underBriefs(c, 'main');
    const top = t.m('belt', 0.035);
    // under a tunic or a robe it lies flat
    const slip = c.has('top', 'skirted');
    const shape: SkirtOpts = { top: t.sOf(top), hem: d.hipY - d.legU + 0.085, offset: B, flare: slip ? 0.04 : 0.1, pleats: 24, pleatDepth: slip ? 0.002 : 0.006, sharp: !slip, cols: 72, rows: 12, clear: slip ? 0.006 : 0.02, hemFn: (th) => -0.035 * near(th, FRONT, 0.6), ...OWN_THIGH };
    skirt(c, 'main', shape);
    band(c, 'belt', 'torso', top - 0.04, top + 0.004, B, 0.0045);
    if (slip) return;
    skirtLines(c, 'ink', shape, pleatLines(shape).filter((a) => Math.abs(((a - FRONT + Math.PI + TAU * 2) % TAU) - Math.PI) > 0.3), [0.06, 0.96], 0.004);
    // the wrapped edges curve away to either side of a stiff panel that widens to its hem
    for (const s of [1, -1]) skirt(c, 'ink', { ...shape, theta: [FRONT + s * 0.5 - 0.02, FRONT + s * 0.5 + 0.02], range: [0.04, 0.98], extra: 0.0016, lip: 0, cols: 2, pleats: 0 });
    const w = 0.24;
    const panel: SkirtOpts = { ...shape, pleats: 0, theta: [FRONT - w, FRONT + w], hemFn: () => -0.03, flare: 0.13, extra: 0.006, cols: 10, stiff: 0.3 };
    skirt(c, 'apron', panel);
    skirt(c, 'belt', { ...panel, range: [0.86, 0.93], extra: 0.0072, lip: 0 });
    skirtLines(c, 'ink', panel, [FRONT - 0.1, FRONT, FRONT + 0.1], [0.08, 0.86], 0.0068);
    t.surf(top - 0.018, FRONT, _p, _n);
    ball(c.m('belt'), facing(_p.clone().addScaledVector(_n, B + 0.011), _n, [0.022, 0.019, 0.011]), skinAt(t, top - 0.018), { rows: 5, cols: 8 });
  },
  covers: underBriefsCovers,
});

const braccaeEnd = (c: Ctx) => c.t.legL.m('ankle', -0.035);
registerPart({
  id: 'braccae',
  slot: 'bottom',
  ...filed('ancient'),
  label: 'Tied trousers',
  about: 'Loose wool trousers held up by a drawstring and tied in at the ankle with a thong: the northern tribes wear them, and the soldiers and riders who learnt from the cold.',
  walks: ['labourer', 'traveller', 'guard', 'rogue', 'townsfolk'],
  tags: ['trousers'],
  channels: { main: { label: 'Wool', color: '#6d5a3c', kind: 'cloth' }, cord: { label: 'Drawstring & ties', color: '#3a2a1c', kind: 'leather' }, ink: INK },
  build(c) {
    const B = LAYER.bottom + 0.001;
    const leg = c.t.legL, L = leg.length;
    const top = seat(c, 'main', B);
    const end = braccaeEnd(c);
    const knee = leg.m('knee', 0.01);
    const fold = creases(leg, knee, BACK, 0.0035);
    // cut full and gathered: wide through the thigh and the calf, drawn in where the tie is
    const off = (th: number, t: number) => {
      const k = clamp(t / end, 0, 1);
      return B + 0.009 * smoothstep(0.04, 0.3, k) * (1 - 0.75 * smoothstep(0.86, 0.97, k)) + 0.002 * Math.sin(th * 4 + k * 9) * smoothstep(0.2, 0.5, k) + (t > 0 ? fold(th, t) : 0);
    };
    trouserLegs(c, 'main', end, (_k, th, t) => off(th, t), 0.006, finer(leg, knee, 26, 0.14));
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      ridge(c, 'main', tube, leg.m('hip', 0.03), end, outer(sgn), 0.07, (_k, th, t) => off(th, t), 0.0018, 26);
      // the thong goes twice round the ankle
      const tie = end - 0.05 / L;
      for (const dy of [-0.008, 0.008]) piping(c, 'cord', tube, (f) => [tie + dy / L, f * TAU], (th, t) => off(th, t) + 0.0008, 0.0022, 16, 4);
      legLines(c, 'ink', tube, sgn, off, end, { stack: false });
      joint(c, 'ink', tube, leg.m('knee', -0.005), BACK, off, { count: 2, reach: 0.03, arc: 1.1 });
      strokes(c, 'ink', tube, (th, t) => off(th, t) + 0.0005, [0.6, 2.2, 3.8, 5.4].map((a): [number, number, number, number] => [tie - 0.012 / L, tie - 0.06 / L, a, a + 0.1]), { width: 0.0014 });
    });
    // the waist is rolled over its drawstring
    band(c, 'main', 'torso', top - 0.03, top + 0.002, B, 0.0048);
    piping(c, 'cord', 'torso', (f) => [top - 0.014, FRONT - 0.5 + f], B + 0.0052, 0.002, 6, 4);
    for (const s of [1, -1]) strokes(c, 'ink', 'torso', B + 0.0005, [[top - 0.035, top * 0.45, FRONT + s * 0.36, FRONT + s * 0.2]], { taper: false, width: 0.0016 });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(braccaeEnd(c))],
});

const CALCEI: BootSpec = { off: 0.006, top: 0.125, sole: 0.007, margin: 0.003, toe: 'round', throat: 0.022, shaftOff: () => SHAFT + 0.0012, crisp: 0.3 };
const STRAPPED: BootSpec = { off: 0.0024, top: 0, sole: 0.0105, margin: 0.0035, toe: 'round', crisp: 0.24 };
registerPart({
  id: 'strapsandals',
  slot: 'boots',
  ...filed('ancient'),
  label: 'Sandals strapped to the knee',
  about: 'A plain sole and two very long thongs: up between the toes, over the instep, round the heel, then crossing and crossing again up the calf to a knot under the knee. For a messenger, a hunter, a dancer, a young man who thinks well of his legs.',
  walks: ['traveller', 'performer', 'guard', 'townsfolk', 'rogue', 'gentry', 'labourer', 'learned'],
  channels: { main: { label: 'Thongs', color: '#7a4a2c', kind: 'leather' }, sole: { label: 'Sole', color: '#b08a5a', kind: 'leather' }, edge: { label: 'Under-sole', color: '#4a3020', kind: 'leather' } },
  build(c) {
    const gap = legGap(c, true) + 0.0028, high = Math.min(0.31, c.d.legL - 0.06) * (c.torn ? 0.55 : 1);
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, STRAPPED), { foot, leg } = sh, H = STRAPPED.sole, hb = c.rigid(sh.footBone), tb = c.rigid(side === 'L' ? 'LeftToes' : 'RightToes'), k = sh.ft, toe = sgn > 0 ? 180 - 63 : 63, p = new Vector3(), n = new Vector3(), at = (z: number, a: number, e = 0.003) => { foot.surf(sh.fz(z), a * DEG, p, n); return p.clone().addScaledVector(n, e); };
      bootSole(sh, 'edge', [0, 0.5]); bootSole(sh, 'sole', [0.5, 1]);
      const post = at(0.1285, toe, 0.0036);
      sweep(c.m('main'), [new Vector3(post.x, H - 0.003, post.z), post], 0.004 * k, tb, { cols: 6, caps: true });
      seam(sh, 'main', (f) => [sh.fz(lerp(0.1285, 0.058, f)), lerp(toe, 90, Math.pow(f, 1.4)) * DEG], 0.0026, 0.0044 * k, 12);
      for (const [z0, z1] of [[0.098, 0.098], [0.066, 0.046]]) seam(sh, 'main', (f) => [sh.fz(lerp(z0, z1, Math.abs(2 * f - 1))), lerp(4, 176, f) * DEG], 0.0026, 0.0044 * k, 14);
      // round the heel, and up to the ankle on both sides
      const h0 = 0.014, theta = (e: number, f: number) => FRONT + e * f * Math.PI * (c.torn ? 2 : 4), tt = (f: number) => leg.m('ankle', -lerp(h0, high, f)), centre = new Vector3(c.d.hipX * sgn, 0.05, -0.006 * k), cup = spread(-24, 204, 13).map((a) => { const dir = new Vector3(Math.cos(a * DEG) * sgn, 0, -Math.sin(a * DEG)); return footEdge(sh, centre, dir, new Vector3()).addScaledVector(dir, 0.0024); });
      sweep(c.m('main'), [at(0.048, sgn > 0 ? 14 : 166), ...cup, at(0.048, sgn > 0 ? 166 : 14)], 0.004, hb, { cols: 6, caps: true });
      // the crossings: before and behind, higher and higher
      for (const e of [1, -1]) sweep(c.m('main'), spread(0, 1, 56).map((f) => on(leg, tt(f), theta(e, f), gap + (e > 0 ? 0.0022 : 0) * Math.pow(Math.cos(theta(e, f) - FRONT), 2)).p), 0.0038, (_p, f) => skinAt(leg, tt(f)), { cols: 6, caps: true });
      if (c.torn) return;
      const top = tt(1), q = on(leg, top, FRONT, gap + 0.004), s = skinAt(leg, top);
      band(c, 'main', leg, top - 0.0062 / leg.length, top + 0.0062 / leg.length, gap - 0.001, 0.0042);
      ball(c.m('main'), facing(q.p, q.n, [0.0105, 0.0092, 0.0075]), s, { rows: 4, cols: 8 });
      for (const x of [-1, 1]) sweep(c.m('main'), [q.p.clone(), q.p.clone().add(new Vector3(x * 0.012, -0.016, 0.004)), q.p.clone().add(new Vector3(x * 0.017, -0.046, 0.001))], 0.0034, s, { cols: 5, caps: true });
    });
  },
});

const OPENWORK: BootSpec = { off: 0.003, top: 0, sole: 0.0155, margin: 0.004, toe: 'round', crisp: 0.26 };
registerPart({
  id: 'openboots',
  slot: 'boots',
  ...filed('ancient mediterranean'),
  label: 'Open-work marching boots',
  about: 'One piece of ox hide cut into a net of straps and laced up the front over the instep and the ankle, on a thick sole of three layers studded with iron nails: cool, dry again in an hour, good for twenty miles a day, and heard two streets away.',
  walks: ['guard', 'traveller', 'labourer', 'rogue'],
  channels: { main: { label: 'Straps', color: '#8a5630', kind: 'leather' }, sole: { label: 'Sole', color: '#3f2a1c', kind: 'leather' }, inner: { label: 'Insole', color: '#a87c4c', kind: 'leather' }, nail: { label: 'Nails', color: '#8f8a80', kind: 'metal' }, lace: { label: 'Lace', color: '#2e2018', kind: 'leather' } },
  build(c) {
    const gap = legGap(c, true) + 0.0018, flat = (k: number) => Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.35);
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, OPENWORK), { foot, leg } = sh, H = OPENWORK.sole, LL = leg.length, hb = c.rigid(sh.footBone), floor = (p: Vector3) => { if (p.y < H * 0.6) p.y = H * 0.6; }, UP = 0.118;
      bootSole(sh, 'sole', [0, 0.74]); bootSole(sh, 'inner', [0.74, 1]);
      // the nails: seen at the edge of the sole, where they stand proud
      for (let i = 0; i < 16; i++) { if (c.ragged && i % 3 === 1) continue; const a = (i / 16) * TAU, dir = new Vector3(Math.cos(a), 0, Math.sin(a)), e = footEdge(sh, new Vector3(c.d.hipX * sgn, H * 0.5, 0.045 * sh.ft), dir, new Vector3()).addScaledVector(dir, OPENWORK.margin! + 0.0004); ball(c.m('nail'), facing(e.setY(H * 0.34), dir, [0.0048, 0.0048, 0.0026]), hb, { rows: 3, cols: 7 }); }
      // straps over the foot, and the wall round the heel they are cut from
      for (const [i, [z0, z1]] of ([[0.119, 0.134], [0.093, 0.109], [0.066, 0.083], [0.038, 0.056]] as const).entries()) if (!(c.torn && i === 1 && sgn > 0)) c.loft('main', foot, { from: sh.fz(z0), to: sh.fz(z1), steps: 3, cols: 16, offset: (k) => 0.0012 + 0.0027 * flat(k), warp: floor });
      const ring = (h: number, a: number) => { const dir = new Vector3(Math.cos(a) * sgn, 0, -Math.sin(a)); return { p: footEdge(sh, new Vector3(c.d.hipX * sgn, Math.max(h, 0.012), 0), dir, new Vector3()).addScaledVector(dir, 0.0022), n: dir }; };
      for (const o of [1, -1]) sheet(c.m('main'), 4, 18, (u, v, q) => { const a = lerp(-0.6, Math.PI + 0.6, u), r = ring(lerp(H * 0.7, 0.05 - 0.018 * Math.pow(Math.abs(2 * u - 1), 3), v), a); q.copy(r.p).addScaledVector(r.n, o > 0 ? 0.0024 : 0); }, () => hb, new Vector3(0, 0, -o));
      // straps round the ankle, held together by uprights behind and at the sides
      for (const h of [0.018, 0.048, 0.078, 0.108]) { if (c.torn && h > 0.09) continue; const t = leg.m('ankle', -h); band(c, 'main', leg, t - 0.0078 / LL, t + 0.0078 / LL, gap, 0.0032); }
      for (const a of [0, 180, 270]) { const top = c.torn ? 0.08 : UP, foot0 = ring(0.034, (sgn > 0 ? a : 180 - a) * DEG), up = spread(0.004, top, 6).map((h) => on(leg, leg.m('ankle', -h), a * DEG, gap + 0.0016).p), low = foot0.p.clone().addScaledVector(foot0.n, 0.003); sweep(c.m('main'), [low, low.clone().lerp(up[0], 0.5).addScaledVector(foot0.n, 0.003), ...up], (): [number, number] => [0.0068, 0.0019], (_p, f) => (f < 0.2 ? hb : skinAt(leg, leg.m('ankle', -lerp(0.004, top, (f - 0.25) / 0.75)))), { cols: 6, caps: true, up: a === 270 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1) }); }
      // the lace up the front
      seam(sh, 'lace', (f) => [sh.fz(lerp(0.13, 0.036, f)), 90 * DEG], 0.0034, 0.0042, 12);
      sweep(c.m('lace'), spread(0.0, c.torn ? 0.08 : UP, 30).map((h) => on(leg, leg.m('ankle', -h), FRONT + 0.15 * Math.sin((h - 0.003) * (TAU / 0.06)), gap + 0.0042).p), 0.004, (_p, f) => skinAt(leg, leg.m('ankle', -UP * f)), { cols: 6, caps: true });
      if (c.torn) return;
      const q = on(leg, leg.m('ankle', -UP), FRONT, gap + 0.006), s = skinAt(leg, leg.m('ankle', -UP));
      for (const x of [-1, 1]) sweep(c.m('lace'), [q.p.clone(), q.p.clone().add(new Vector3(x * 0.014, 0.006, 0.005)), q.p.clone().add(new Vector3(x * 0.02, -0.018, 0.005))], 0.0034, s, { cols: 5, caps: true });
    });
  },
});

registerPart({
  id: 'calcei',
  slot: 'boots',
  ...filed('ancient mediterranean'),
  label: 'Thonged boots',
  about: 'Closed boots of soft leather to above the ankle on a thin flat sole, bound round the foot and the ankle with long thongs knotted in front: the outdoor shoe of the ancient town.',
  walks: ['townsfolk', 'gentry', 'learned', 'guard', 'traveller', 'labourer', 'rogue', 'performer'],
  channels: { main: { label: 'Leather', color: '#7a4a2c', kind: 'leather' }, sole: { label: 'Sole', color: '#3a2a1e', kind: 'leather' }, strap: { label: 'Thongs', color: '#2e2018', kind: 'leather' } },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, CALCEI);
      const { leg } = sh;
      upper(sh, 'main');
      bootSole(sh, 'sole');
      welt(sh, 'sole', 0.0022);
      shaft(sh, 'main');
      bootCollar(sh, 'main', 0.003, 0.0006);
      // two turns round the ankle, a cross over the instep, and the knot
      for (const h of [0.034, 0.078]) shaftBand(sh, 'strap', h, h + 0.013, 0.0006, 0.0018);
      for (const s of [1, -1]) {
        shaftSeam(sh, 'strap', (f) => [lerp(0.04, 0.085, f), FRONT + s * lerp(-1.5, 1.5, f)], 0.0008, 0.0022, 10);
        seam(sh, 'strap', (f) => [sh.fz(lerp(0.05, 0.1, f)), (90 + s * lerp(-110, 110, f)) * DEG], 0.0006, 0.0022, 10);
      }
      const out = new Vector3(), nrm = new Vector3();
      const tk = leg.m('ankle', -0.09);
      onShaft(sh, tk, FRONT, 0.0035, out, nrm);
      ball(c.m('strap'), facing(out, nrm, [0.008, 0.007, 0.005]), skinAt(leg, tk), { rows: 4, cols: 7 });
      for (const dx of [-1, 1]) sweep(c.m('strap'), [out.clone(), out.clone().add(new Vector3(dx * 0.008, -0.012, 0.004)), out.clone().add(new Vector3(dx * 0.012, -0.03, 0.003))], 0.0019, skinAt(leg, tk), { caps: true, cols: 4 });
    });
  },
  covers: (c) => bootCovers(c, CALCEI),
});

registerPart({
  id: 'laurel',
  slot: 'hat',
  ...filed('ancient mediterranean'),
  label: 'Laurel wreath',
  about: 'A wreath of leaves bound on a stem, open over the brow and tied with a ribbon behind: a victor, a poet, a general on his day.',
  walks: ['gentry', 'performer', 'learned'],
  channels: { main: { label: 'Leaves', color: '#5f7a3a', kind: 'cloth' }, stem: { label: 'Stem', color: '#6b5335', kind: 'leather' }, tie: { label: 'Ribbon', color: '#b5472e', kind: 'cloth' } },
  hat: { hair: 'keep', band: [-0.045, 0.01] },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head');
    const t0 = c.t.head.m('hatLine') - 0.015;
    const at = (deg: number, s: number, dt = 0, out = 0.003) => {
      const th = FRONT + s * deg * DEG, tt = t0 + dt - 0.03 * Math.pow(Math.max(0, 1 - deg / 70), 1.5);
      return onHead(c, tt, th, (hairOffsetAt(c, tt, th) + out) / hs);
    };
    for (const s of [1, -1]) {
      const stem: Vector3[] = [];
      for (let a = 22; a <= 180; a += 8) stem.push(at(Math.min(a, 180), s).p);
      sweep(c.m('stem'), stem, 0.0022 * hs, hd, { cols: 4, caps: true });
      // the leaves point forward to the brow, in pairs to either side of the stem
      const N = c.torn ? 11 : 17;
      for (let i = 0; i < N; i++) {
        const deg = 20 + i * 9;
        const q = at(deg, s, 0, 0.0048), ahead = at(deg - 6, s).p;
        const dir = ahead.sub(q.p).normalize();
        for (const up of c.ragged && i % 3 === 0 ? [1] : [1, -1]) {
          const lean = dir.clone().addScaledVector(new Vector3(0, 1, 0), 0.62 * up).normalize();
          const p = q.p.clone().addScaledVector(lean, 0.011 * hs);
          ball(c.m('main'), stand(p, q.n, [0.0062 * hs, 0.0026 * hs, 0.0155 * hs], lean), hd, { rows: 4, cols: 6 });
        }
      }
    }
    // tied at the back, two short ends
    const k = at(180, 1, 0, 0.006);
    ball(c.m('tie'), stand(k.p, k.n, [0.009 * hs, 0.005 * hs, 0.008 * hs]), hd, { rows: 4, cols: 7 });
    for (const dx of [-1, 1]) {
      const pts = [0, 0.5, 1].map((f) => k.p.clone().add(new Vector3(dx * (0.004 + 0.012 * f) * hs, -0.05 * f * hs, -0.006 * f * hs)));
      sweep(c.m('tie'), pts, (): [number, number] => [0.0014 * hs, 0.0062 * hs], hd, { caps: true, cols: 5, up: new Vector3(0, 0, 1) });
    }
  },
});

registerPart({
  id: 'nemes',
  slot: 'hat',
  ...filed('ancient nile'),
  label: 'Striped headcloth',
  about: 'A stiff striped cloth bound across the brow with a band, standing out in a wing behind each ear and hanging in two lappets on the chest: the Nile court, its kings and its statues.',
  walks: ['gentry', 'learned', 'performer'],
  channels: { main: { label: 'Cloth', color: '#d9b04a', kind: 'cloth' }, stripe: { label: 'Stripes', color: '#2f4f8a', kind: 'cloth' }, band: { label: 'Brow band', color: '#e6c860', kind: 'metal' }, ink: INK },
  hat: { hair: 'hide' },
  build(c) {
    const hs = c.d.hs, head = c.t.head;
    const tF = head.m('hairline') - 0.005;
    // straight across the brow, up over the ears and down behind them to the nape
    const edge = curve([[0, tF], [42, tF], [58, 0.64], [78, 0.62], [92, 0.4], [104, 0.12], [118, 0], [180, 0]]);
    const face = (th: number) => edge(fromFront(th));
    const g = 0.007 * hs;
    // the wings: below the temples the cloth stands away from the head to the sides, widest at the jaw
    const wing = (p: Vector3, _k: number, th: number, t: number) => {
      const side = smoothstep(72, 100, fromFront(th)) * (1 - 0.45 * smoothstep(140, 180, fromFront(th)));
      p.x += Math.sign(p.x) * 0.062 * hs * side * smoothstep(0.66, 0.08, t);
      p.z -= 0.012 * hs * side * smoothstep(0.5, 0.05, t);
    };
    dome(c, 'main', face, g, wing, 48, 22);
    // (it stands off the neck: its inside is seen)
    c.loft('main', 'head', { from: face, to: 0.9, offset: g - 0.003, rows: 16, cols: 48, flip: true, warp: wing });
    // stripes round the crown and down the wings
    for (let i = 0; i < 7; i++) {
      const a = 0.08 + i * 0.125;
      c.loft('stripe', 'head', { from: (th) => Math.max(a, face(th) + 0.012), to: (th) => Math.max(a + 0.05, face(th) + 0.012), steps: 3, cols: 48, offset: g + 0.0009 * hs, warp: (p, _k, th, t) => wing(p, 0, th, t) });
    }
    hoop(c, 'band', tF + 0.004, tF + 0.05, g + 0.0015 * hs, 0.002 * hs, 24, [FRONT - 44 * DEG, FRONT + 44 * DEG]);
    const boss = onHead(c, tF + 0.03, FRONT, (g + 0.004 * hs) / hs);
    ball(c.m('band'), stand(boss.p, boss.n, [0.008 * hs, 0.006 * hs, 0.013 * hs], new Vector3(0, 1, 0)), c.rigid('Head'), { rows: 4, cols: 7 });
    // behind the wings it is drawn together over the nape and tied into a short tail between the shoulders
    const tail = (a: number) => lerp(c.d.neckY + 0.02 * hs, c.d.shoulderY - (c.torn ? 0 : 0.045), smoothstep(148, 164, a)), sheetAt = { a0: 100, top: 0.55, gapTop: 0.002, join: 0.03, bottom: tail, hang: 0.05, rows: 16, cols: 44 };
    curtain(c, 'main', { ...sheetAt, gap: 0.0085, thick: 0.003 });
    for (let i = 0; i < 10; i++) curtain(c, 'stripe', { ...sheetAt, gap: 0.0097, thick: 0.002, rows: 28, from: 0.1 + i * 0.09, to: 0.14 + i * 0.09 });
    // out of the front of each wing the cloth falls over the collarbone and down the chest in a lappet, narrower as it goes;
    // it lies there when the head turns
    const len = c.torn ? 0.12 : 0.2, lay = drape(c, topLayer(c) + 0.004, topLayer(c) + 0.004, 0.1), wide = topEase(c);
    const skin = (p: Vector3) => hangSkin(c, p.y).slice() as Skin, dir = new Vector3(), q = new Vector3();
    for (const s of [1, -1]) {
      const edgeAt = (t: number, a: number, u: number) => {
        head.surf(t, FRONT + s * a, q, _n);
        q.addScaledVector(_n, g - 0.004);
        wing(q, 0, FRONT + s * a, t);
        // (from beside the neck to the edge of the wing)
        return new Vector3(q.x * lerp(0.62, 0.97, u), q.y, q.z + 0.004 * hs);
      };
      const columns = Array.from({ length: 9 }, (_, i) => {
        const u = i / 8, on = (k: number, w: number) => {
          const m = 0.68 - 0.2 * k, phi = FRONT + s * lerp(m - w, m + w, u), at = len * k;
          return lay.at(phi, at, wide(phi, c.t.torso.m('chest')) * smoothstep(0.08, 0.16, at) + 0.002 + 0.0022 * Math.abs(Math.sin(u * Math.PI * 3)), new Vector3());
        };
        return new CatmullRomCurve3([edgeAt(0.42, 98 * DEG, u), edgeAt(0.1, 102 * DEG, u), on(0.22, 0.34), on(0.5, 0.21), on(0.76, 0.15), on(1, 0.125)], false, 'centripetal');
      });
      const put = (channel: string, v0: number, v1: number, rows: number, extra: number) =>
        sheet(c.m(channel), rows, 8, (u, v, out) => {
          const col = columns[Math.round(u * 8)], f = lerp(v0, v1, v);
          col.getPoint(f, out);
          out.addScaledVector(dir.set(0, 0.25, 1).normalize(), extra);
        }, skin, dir.set(0, 0.2, 1), false);
      put('main', 0, 1, 22, 0);
      put('main', 1, 0, 22, -0.0025);
      for (let i = 0; i < 8; i++) put('stripe', 0.3 + i * 0.087, 0.342 + i * 0.087, 2, 0.0014);
    }
  },
});

registerPart({
  id: 'galea',
  slot: 'hat',
  ...filed('ancient mediterranean'),
  label: 'Crested helmet',
  about: 'An iron helmet with a brow band, hinged cheek pieces, a broad guard over the neck and a crest of dyed horsehair from front to back: a soldier or an officer of an ancient army.',
  walks: ['guard'],
  channels: { main: { label: 'Iron', color: '#9aa0a6', kind: 'metal' }, trim: { label: 'Brass bands', color: '#b8923f', kind: 'metal' }, crest: { label: 'Crest', color: '#a8322a', kind: 'fur' }, ink: INK },
  hat: { hair: 'tuck', line: 0.7 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head');
    const line = lineOf(c);
    const g = gapOf(c, line - 0.03) + 0.003;
    dome(c, 'main', line - 0.02, g, undefined, 40, 18);
    hoop(c, 'trim', line - 0.03, line + 0.035, g + 0.0012, 0.003, 40);
    // the guard over the nape sweeps out like the brim of a hat; a dented one has it bent up on one side
    const W = 1.25;
    c.loft('main', 'head', { from: line - 0.3, to: line - 0.015, theta: [BACK - W, BACK + W], rows: 6, cols: 24, lipStart: 0.004, offset: (k, th) => g + 0.001 + 0.045 * hs * Math.pow(1 - k, 2) * Math.cos(((th - BACK) / W) * 1.2) * (c.torn && th > BACK ? 0.5 : 1) });
    piping(c, 'trim', 'head', (f) => [line - 0.3, BACK - W + 2 * W * f], (th) => g + 0.001 + 0.045 * hs * Math.cos(((th - BACK) / W) * 1.2) * (c.torn && th > BACK ? 0.5 : 1), 0.0026, 20, 4);
    // cheek pieces in front of the ears, tied under the chin
    for (const s of [1, -1]) {
      const mid = FRONT + s * 54 * DEG, w = 17 * DEG;
      c.loft('main', 'head', { from: (th) => 0.1 + 0.14 * Math.pow(Math.abs(th - mid) / w, 2), to: line - 0.02, theta: [mid - w, mid + w], rows: 10, cols: 8, lipStart: 0.004, offset: (k) => g + 0.0015 - 0.003 * (1 - k) });
      rivets(c, 'trim', 'head', line - 0.06, [mid], g + 0.003, 0.005 * hs);
      rivets(c, 'trim', 'head', 0.22, [mid], g + 0.001, 0.0036 * hs);
    }
    piping(c, 'ink', 'head', (f) => [0.085, FRONT + lerp(-50, 50, f) * DEG], 0.004 * hs, 0.0014, 12, 3);
    // the crest: a holder along the crown and the hair standing out of it
    const ridgeLine = overTop(c, line + 0.05, line - 0.02, g + 0.004, 18);
    sweep(c.m('trim'), ridgeLine, (): [number, number] => [0.004 * hs, 0.006 * hs], hd, { caps: true, cols: 5, up: X });
    const tall = (c.torn ? 0.02 : c.ragged ? 0.03 : 0.038) * hs;
    const hair = overTop(c, line + 0.04, line - 0.01, g + 0.008 + tall, 18);
    sweep(c.m('crest'), hair, (f): [number, number] => [0.0075 * hs, tall * (0.75 + 0.25 * Math.sin(Math.PI * f))], hd, { caps: true, cols: 8, up: X });
  },
});

registerPart({
  id: 'cestus',
  slot: 'gloves',
  ...filed('ancient mediterranean'),
  label: 'Fist thongs',
  about: 'Long leather thongs wound round the fist and halfway up the forearm, with a hard band across the knuckles: a boxer of the arena.',
  walks: ['performer', 'rogue'],
  tags: ['onhand'],
  channels: { main: { label: 'Leather', color: '#6b4a30', kind: 'leather' }, strap: { label: 'Thongs', color: '#3a2a1c', kind: 'leather' }, pad: { label: 'Knuckle band', color: '#8a8478', kind: 'metal' } },
  build(c) {
    const hs = handScale(c);
    const base = sleeveGap(c) + PALM;
    c.sides((side, sgn) => {
      const h = c.tube('hand', side), arm = c.tube('arm', side);
      const hb = c.rigid(sideBone(side, 'Hand'));
      c.loft('main', h, { from: 0, to: h.m('knuckles', -0.004 * hs), offset: PALM, lipEnd: 0.003, rows: 24 });
      // turns round the hand, and wider-spaced ones up the forearm
      for (const m of [0.02, 0.045]) band(c, 'strap', h, h.m('wrist', m * hs), h.m('wrist', (m + 0.012) * hs), PALM + 0.0006, 0.0016);
      const n = c.torn ? 3 : 5;
      for (let i = 0; i < n; i++) {
        const tw = arm.m('wrist', -0.012 - i * 0.026), dt = 0.006 / arm.length;
        c.loft('strap', arm, { from: tw - dt, to: tw + dt, steps: 3, offset: (k) => base + 0.0008 + 0.0018 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.4) });
      }
      const guard: Vector3[] = [];
      for (const f of FINGERS) {
        if (f === 'Thumb') continue;
        const dg = digit(c, f, sgn);
        guard.push(dg.on(-0.006 * hs, 0, PALM + 0.0016));
      }
      strap(c.m('pad'), guard, hb, 0.0085 * hs, 0.003, X, { cols: 6, caps: true });
    });
  },
});

registerPart({
  id: 'manica',
  slot: 'arms',
  ...filed('ancient mediterranean'),
  label: 'Arm guard',
  about: 'A guard for the sword arm alone, from under the shoulder to the wrist: narrow curved plates that lap over each other like a lobster\'s tail, riveted down the outside to the padded sleeve they ride on. The other arm is bare. A torn one has lost the plates above the elbow.',
  walks: ['performer', 'guard', 'rogue'],
  channels: { main: { label: 'Plates', color: '#8f8a7c', kind: 'metal' }, trim: { label: 'Plate edges', color: '#5a564c', kind: 'metal' }, pad: { label: 'Padded sleeve', color: '#b89a6a', kind: 'cloth' }, rivets: { label: 'Rivets', color: '#c9a44a', kind: 'metal' }, strap: { label: 'Ties', color: '#3a2a1c', kind: 'leather' } },
  build(c) {
    const arm = c.t.armL, AL = arm.length;
    c.sides((side, sgn) => {
      if (sgn > 0) return;
      const tube = c.tube('arm', side);
      const g = Math.max(armGap(c, true), armGap(c)) + 0.002;
      const t0 = arm.m('shoulder', 0.085), t1 = arm.m('wrist', -0.012), N = 8;
      // the sleeve shows at both ends and between plates that have gone
      c.loft('pad', tube, { from: t0 - 0.012 / AL, to: t1 + 0.008 / AL, rows: 30, lipStart: 0.004, lipEnd: 0.003, offset: (k) => g + 0.0012 * Math.abs(Math.sin(k * N * Math.PI)) });
      for (let i = 0; i < N; i++) {
        if (c.torn ? i > 0 && i < 4 : c.ragged && i === 2) continue;
        // each plate laps over the one below it, its lower edge standing proud
        const a = lerp(t0, t1, i / N), b = lerp(t0, t1, (i + 1.16) / N), top = i ? 0 : 0.004;
        c.loft('main', tube, { from: a, to: Math.min(b, t1), steps: 5, lipStart: 0.003, lipEnd: 0.008, offset: (k) => g + 0.003 + top * (1 - k) + 0.011 * k * k * k });
        piping(c, 'trim', tube, (u) => [Math.min(b, t1), u * TAU], g + 0.0125, 0.0034, 20, 5);
        rivets(c, 'rivets', tube, lerp(a, b, 0.62), [105 * DEG, 165 * DEG], g + 0.0075, 0.0042);
      }
      // tied round at the top and above the wrist
      for (const t of [t0 + 0.02 / AL, t1 - 0.018 / AL]) band(c, 'strap', tube, t - 0.005 / AL, t + 0.005 / AL, g + 0.0085, 0.002);
    });
  },
});

registerPart({
  id: 'shoulderguard',
  slot: 'shoulders',
  ...filed('ancient mediterranean'),
  label: 'Shoulder guard',
  about: 'One tall plate of bronze on the left shoulder alone, strapped across the chest and round the arm: it stands up past the ear and leans away from the head, so that a turn of the shoulder puts it between a blow and the neck. The fighter with the net and the fork, who carries no shield. A torn one has been cut down to half its height.',
  walks: ['performer', 'guard', 'rogue'],
  channels: { main: { label: 'Plate', color: '#b08a45', kind: 'metal' }, trim: { label: 'Rim & rivets', color: '#d9bd6a', kind: 'metal' }, strap: { label: 'Straps', color: '#5a3d26', kind: 'leather' } },
  build(c) {
    const d = c.d, arm = c.t.armL, A = upperArmGap(c);
    // the foot of the plate goes with the arm; the top stands with the collar bone, or it would swing out as the arm comes down
    const skins = spread(0, 1, 9).map((h) => mixSkin(['LeftDeltoid', lerp(0.5, 0.08, h)], ['LeftShoulder', lerp(0.5, 0.92, h)])), sk = (h: number) => skins[Math.round(clamp(h, 0, 1) * 8)];
    const Rr = arm.ring(arm.m('shoulder')).r[2] + A + 0.012, tilt = 0.5, span = 80 * DEG, tall = c.torn ? 0.06 : 0.14;
    const C = new Vector3(d.shX + 0.012, d.shoulderY - 0.03, 0);
    const L = new Vector3(Math.cos(tilt), -Math.sin(tilt), 0), U = new Vector3(Math.sin(tilt), Math.cos(tilt), 0), Z = new Vector3(0, 0, 1), UP = new Vector3(0.12, 1, 0).normalize();
    const radial = (phi: number) => U.clone().multiplyScalar(Math.cos(phi)).addScaledVector(Z, Math.sin(phi));
    // v runs up the plate: from round the upper arm, in over the point of the shoulder, and up and out beside the head, highest over the top
    const at = (phi: number, v: number, dr: number) =>
      C.clone().addScaledVector(L, 0.09 - 0.1 * v).addScaledVector(radial(phi * (1 - 0.12 * v)), Rr + dr + 0.012 * v * v).addScaledVector(UP, tall * Math.pow(v, 1.5) * Math.pow(Math.cos(phi * 0.9), 0.8));
    const K = 9, rows = 22, hint = new Vector3(), hOf = (u: number) => { const j = Math.round(u * 2 * K) % (2 * K); return j >= K ? 1 - (j - K) / (K - 1) : j / (K - 1); };
    sheet(
      c.m('main'),
      rows,
      2 * K,
      (u, v, out) => {
        const j = Math.round(u * 2 * K) % (2 * K), inner = j >= K, h = inner ? 1 - (j - K) / (K - 1) : j / (K - 1);
        const phi = lerp(span, -span, v), th = 0.006 * Math.min(1, 6 * Math.min(v, 1 - v));
        out.copy(at(phi, h, inner ? -th : 0));
        hint.copy(radial(phi)).multiplyScalar(inner ? -1 : 1).addScaledVector(L, (0.5 - h) * 0.6);
      },
      (_p, u) => sk(hOf(u)),
      () => hint,
      true,
    );
    // a rolled rim up the front edge, over the top and down the back, and a ridge beaten up the middle
    const rim = [...spread(0, 1, 7).map((v) => at(span, v, -0.002)), ...spread(span, -span, 18).slice(1, -1).map((phi) => at(phi, 1, -0.002)), ...spread(1, 0, 7).map((v) => at(-span, v, -0.002))];
    sweep(c.m('trim'), rim, 0.0052, (_q, f) => sk(4 * Math.min(f, 1 - f)), { cols: 6, caps: true });
    sweep(c.m('trim'), spread(span, -span, 16).map((phi) => at(phi, 0, -0.001)), 0.0046, sk(0), { cols: 5, caps: true });
    sweep(c.m('main'), spread(0.12, 0.9, 8).map((v) => at(0, v, 0.001)), 0.0058, (_q, f) => sk(lerp(0.12, 0.9, f)), { cols: 5, caps: true });
    for (const phi of [-52 * DEG, -26 * DEG, 26 * DEG, 52 * DEG]) stud(c.m('trim'), at(phi, 0.2, 0.001), radial(phi), 0.0056, sk(0.2));
    // one strap across the chest and under the right arm, one round the upper arm
    const sl = sling(c, { hi: d.shoulderY + 0.02, lo: d.chestY - 0.03, top: 8 * DEG });
    slingStrap(c, 'strap', sl, 0.015);
    const ta = arm.m('shoulder', 0.1);
    gearStrap(c, 'strap', arm, ta - 0.013, ta + 0.013, A, 0.004);
    const b = sl(FRONT + 8 * DEG, 0.005);
    stud(c.m('trim'), b.p, b.n, 0.0075, c.rigid('Chest'));
  },
});

registerPart({
  id: 'armlets',
  slot: 'arms',
  ...filed('ancient'),
  label: 'Armlets',
  about: 'A broad band of gold round each upper arm with a raised rim and a stone set in it, and two thin bangles at each wrist: riches worn where they can be seen, from the Nile to the northern halls. A torn pair is one armlet short.',
  walks: ['gentry', 'performer', 'guard', 'learned'],
  channels: { main: { label: 'Bands', color: '#d9b04a', kind: 'metal' }, trim: { label: 'Rims & bangles', color: '#b8892e', kind: 'metal' }, gem: { label: 'Stones', color: '#2f7a9a', kind: 'glass' } },
  build(c) {
    const arm = c.t.armL, AL = arm.length;
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      const g = armGap(c) - 0.001, gw = armGap(c, true) - 0.001;
      for (const m of c.ragged ? [0.03] : [0.022, 0.04]) band(c, 'trim', tube, arm.m('wrist', -m), arm.m('wrist', -m - 0.009), gw, 0.0035);
      if (c.torn && sgn > 0) return;
      const t = arm.m('bicep', 0.01), hw = 0.019 / AL;
      band(c, 'main', tube, t - hw, t + hw, g, 0.003);
      for (const s of [-1, 1]) band(c, 'trim', tube, t + s * hw - 0.004 / AL, t + s * hw + 0.004 / AL, g + 0.0012, 0.0036);
      rivets(c, 'gem', tube, t, [90 * DEG], g + 0.0034, 0.0085);
    });
  },
});

registerPart({
  id: 'anklets',
  slot: 'legs',
  ...filed('ancient'),
  label: 'Anklets',
  about: 'Two rings of metal above each ankle, one broad and one thin, that knock together at a step: a dancer, a bride, a temple servant, anyone barefoot or sandalled with something to show. A ragged pair has only the broad rings.',
  walks: ['performer', 'gentry', 'townsfolk'],
  channels: { main: { label: 'Rings', color: '#d9b04a', kind: 'metal' }, trim: { label: 'Thin rings', color: '#b8892e', kind: 'metal' } },
  build(c) {
    const leg = c.t.legL, L = leg.length;
    c.sides((side) => {
      const tube = c.tube('leg', side), g = shinGap(c) + 0.0005;
      const t = leg.m('ankle', -0.052);
      band(c, 'main', tube, t - 0.008 / L, t + 0.008 / L, g, 0.0042);
      if (!c.ragged) band(c, 'trim', tube, t - 0.02 / L, t - 0.013 / L, g, 0.0034);
    });
  },
});

registerPart({
  id: 'usekh',
  slot: 'neck',
  ...filed('ancient nile'),
  label: 'Broad collar',
  about: 'A wide collar of beads in bright rows that covers the shoulders and the top of the chest, a row of drops along its edge: Nile finery for anyone who can afford it.',
  walks: ['gentry', 'learned', 'performer', 'townsfolk'],
  channels: { main: { label: 'Gold rows', color: '#d9b04a', kind: 'metal' }, beads: { label: 'Blue rows', color: '#2f7a9a', kind: 'plastic' }, accent: { label: 'Red row & drops', color: '#b5472e', kind: 'plastic' } },
  build(c) {
    const t = c.t.torso, L = t.length;
    const g = topGap(c) + 0.0025;
    const clear = shoulderClear(c, g);
    const upper = t.m('neckBase', -0.012);
    const lower = (th: number) => t.m('neckBase', -0.074 - 0.022 * near(th, FRONT, 0.9) + 0.012 * near(th, BACK, 0.9));
    const rows: [string, number, number][] = [['main', 0, 0.2], ['beads', 0.2, 0.5], ['accent', 0.5, 0.64], ['beads', 0.64, 0.86], ['main', 0.86, 1]];
    for (const [ch, a, b] of rows) {
      c.loft(ch, 'torso', { from: (th) => lerp(lower(th), upper, a), to: (th) => lerp(lower(th), upper, b), steps: 3, cols: 40, offset: (k) => g + 0.0016 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))), warp: (p) => void clear(p) });
    }
    const n = c.torn ? 6 : 11;
    for (let i = 0; i < n; i++) {
      const th = FRONT + ((i + 0.5) / 11 - 0.5) * 2.4;
      rivets(c, 'accent', t, lower(th) - 0.006 / L, [th], g, 0.0046);
    }
  },
});

registerPart({
  id: 'thorax',
  slot: 'top',
  ...filed('ancient mediterranean'),
  label: 'Muscle cuirass',
  about: 'A breast and a back plate of bronze beaten to the shape of the body they cover, hinged at the sides and held by shoulder straps, flaring at the waist over two rows of stiffened linen strips and a short tunic: the citizen in the line of shields, an officer, a hero on a vase.',
  walks: ['guard', 'gentry'],
  tags: ['armor', 'skirted', 'halfsleeves'],
  channels: {
    main: { label: 'Bronze', color: '#b08a45', kind: 'metal' },
    trim: { label: 'Rims & studs', color: '#d9bd6a', kind: 'metal' },
    under: { label: 'Tunic', color: '#e6dcc0' },
    strap: { label: 'Linen strips', color: '#ece6d6', kind: 'cloth' },
    ink: INK,
  },
  build(c) {
    c.whole();
    const t = c.t.torso, L = t.length, A = LAYER.armor - 0.004, U = LAYER.top;
    const waist = t.m('waist', -0.03);
    const neck = neckline(c, 0.014);
    underBriefs(c, 'under');
    bodice(c, 'under', waist, neck, U);
    const end = c.t.armL.m('bicep', 0.04);
    const sl = fitted(c, U, { tight: 0.004, slack: 0.005 });
    fittedSleeves(c, 'under', end, sl, { ink: 'ink', lip: 0.007, neck });
    const tunic = { top: t.sOf(waist), hem: c.d.hipY - 0.28, offset: U, flare: 0.05, pleats: 8, pleatDepth: 0.007, cols: 60, ...HIP_LENGTH };
    skirt(c, 'under', tunic);
    skirtLines(c, 'ink', tunic, pleatLines(tunic), [0.85, 0.96]);
    // the shell: one skin of bronze from the belt to the collar, swelling over the breast and flaring out at its foot
    const g0 = t.m('belt', 0.0), top: Line = (th) => neck(th) - 0.012 / L, chest = t.m('chest', 0.02);
    const shell: Fit = (th, tt) => {
      const k = clamp((tt - g0) / (top(th) - g0), 0, 1);
      const breast = 0.006 * (near(th, FRONT - 0.42, 0.4) + near(th, FRONT + 0.42, 0.4)) * near(tt, chest, 0.07 / L + 0.06);
      return A - 0.002 + 0.009 * Math.pow(1 - k, 6) + breast - 0.003 * k;
    };
    c.loft('main', 'torso', { from: g0, to: top, rows: 30, cols: 48, lipStart: 0.006, lipEnd: 0.006, offset: (_k, th, tt) => shell(th, tt) });
    piping(c, 'trim', t, (f) => [top(f * TAU), f * TAU], (th, tt) => shell(th, tt) - 0.001, 0.0034, 40, 5);
    piping(c, 'trim', t, (f) => [g0 + 0.003 / L, f * TAU], (th, tt) => shell(th, tt) + 0.001, 0.0036, 44, 5);
    // the body drawn on it: the line under each breast, the furrow down the middle, the arch of the ribs, three bands of the belly
    const on = (th: number, tt: number) => shell(th, tt) + 0.0006;
    for (const s of [1, -1]) {
      strokes(c, 'ink', 'torso', on, [[chest - 0.045 / L, chest - 0.062 / L, FRONT + s * 0.1, FRONT + s * 0.5], [chest - 0.062 / L, chest - 0.03 / L, FRONT + s * 0.5, FRONT + s * 0.82]], { width: 0.0026, n: 10 });
      strokes(c, 'ink', 'torso', on, [[chest - 0.09 / L, t.m('waist', 0.01), FRONT + s * 0.12, FRONT + s * 0.46]], { width: 0.002, n: 10 });
      for (const d of [0.02, -0.03]) strokes(c, 'ink', 'torso', on, [[t.m('waist', d), t.m('waist', d - 0.004), FRONT + s * 0.05, FRONT + s * 0.3]], { width: 0.0016, n: 6 });
      strokes(c, 'ink', 'torso', on, [[t.m('chest', -0.02), t.m('waist', 0.02), BACK + s * 0.3, BACK + s * 0.12]], { width: 0.002, n: 8 });
    }
    strokes(c, 'ink', 'torso', on, [[t.m('belt', 0.04), chest - 0.03 / L, FRONT, FRONT], [t.m('belt', 0.03), t.m('shoulder', -0.05), BACK, BACK]], { taper: false, width: 0.0016 });
    // side hinges, and the straps over the shoulders tied down to a stud on each breast
    for (const side of [0, Math.PI]) for (const d of [0.03, 0.1]) band(c, 'trim', 'torso', t.m('belt', d), t.m('belt', d + 0.022), A, 0, { theta: [side - 0.1, side + 0.1], cols: 3, offset: (_k, th, tt) => shell(th, tt) + 0.002 });
    for (const s of [1, -1]) {
      if (c.torn && s < 0) continue;
      piping(c, 'main', 'torso', (f) => [lerp(top(FRONT + s * 0.5) + 0.004 / L, chest + 0.035 / L, f), FRONT + s * lerp(0.62, 0.4, f)], (th, tt) => shell(th, Math.min(tt, top(th))) + 0.002, 0.008, 6, 5);
      rivets(c, 'trim', 'torso', chest + 0.03 / L, [FRONT + s * 0.4], (th, tt) => shell(th, tt) + 0.005, 0.007);
    }
    // two rows of strips under the flare, the upper lapping the lower
    const low = stripsOver(c, 'strap', tunic, 0.2, 20, 0.006);
    if (!c.ragged) low('trim', 0.9, 1);
    stripsOver(c, 'strap', tunic, 0.1, 20, 0.0115, 0.5);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.085)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('bicep', 0.04))],
});

registerPart({
  id: 'corinthian',
  slot: 'hat',
  ...filed('ancient mediterranean'),
  label: 'Closed crested helmet',
  about: 'A helmet beaten from one sheet of bronze that covers the whole head: almond holes for the eyes, a long guard down the nose, a slit before the mouth, cheeks that nearly meet, and a tall crest of horsehair from the brow to the nape.',
  walks: ['guard'],
  channels: { main: { label: 'Bronze', color: '#b08a45', kind: 'metal' }, trim: { label: 'Rims & crest box', color: '#d9bd6a', kind: 'metal' }, crest: { label: 'Crest', color: '#a8322a', kind: 'fur' }, ink: INK },
  hat: { hair: 'hide', line: 0.7, hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head');
    const line = lineOf(c), g = gapOf(c, line - 0.03) + 0.005;
    // the skull, down to the brow in front; then the walls: all round the back and the sides to the jaw, and forward
    // over the cheeks, leaving the eyes, and a slit from the nose guard down
    const BROW = 0.58;
    dome(c, 'main', BROW, g, undefined, 44, 18);
    const SLIT = 0.11, EYE = 0.62, low = c.torn ? 0.12 : 0.04;
    const wall = (k: number, th: number) => g + 0.001 + 0.01 * hs * Math.pow(1 - k, 2) * (1 - near(th, FRONT, 1.2));
    for (const s of [1, -1]) {
      const a0 = FRONT + s * SLIT, a1 = FRONT + s * Math.PI;
      // (the eye: the top of the wall drops in a curve between the nose guard and the temple)
      const topOf = (th: number) => { const d = Math.abs(th - FRONT); return BROW + 0.012 - 0.2 * near(d, (SLIT + EYE) / 2 + 0.03, 0.27) * (d < EYE + 0.12 ? 1 : 0); };
      c.loft('main', 'head', { from: (th) => low + 0.05 * near(Math.abs(th - FRONT), 0, 0.5), to: topOf, theta: s > 0 ? [a0, a1] : [a1, a0], rows: 12, cols: 26, lipStart: 0.005, offset: wall });
      piping(c, 'trim', 'head', (f) => { const th = FRONT + s * lerp(SLIT + 0.02, EYE + 0.1, f); return [topOf(th) + 0.004, th]; }, g + 0.002, 0.0026 * hs, 14, 4);
      piping(c, 'trim', 'head', (f) => [lerp(low + 0.05, 0.36, f), FRONT + s * (SLIT + 0.012)], (th) => wall(0.3, th) + 0.001, 0.0026 * hs, 8, 4);
    }
    // the nose guard, down from the brow between the eyes
    c.loft('main', 'head', { from: 0.32, to: BROW + 0.012, theta: [FRONT - 0.085, FRONT + 0.085], rows: 6, cols: 4, lipStart: 0.004, offset: (k) => g + 0.002 + 0.034 * hs * Math.pow(1 - k, 1.2) });
    piping(c, 'trim', 'head', (f) => [low + 0.012, FRONT + SLIT + 0.05 + (TAU - 2 * SLIT - 0.1) * f], (th) => wall(0.02, th) + 0.001, 0.003 * hs, 30, 4);
    // the crest
    const ridgeLine = overTop(c, line + 0.06, line - 0.16, g + 0.006, 20);
    sweep(c.m('trim'), ridgeLine, (): [number, number] => [0.005 * hs, 0.008 * hs], hd, { caps: true, cols: 5, up: X });
    const tall = (c.torn ? 0.025 : c.ragged ? 0.04 : 0.055) * hs;
    const hair = overTop(c, line + 0.05, line - 0.15, g + 0.012 + tall, 20);
    sweep(c.m('crest'), hair, (f): [number, number] => [0.008 * hs, tall * (0.7 + 0.3 * Math.sin(Math.PI * f))], hd, { caps: true, cols: 8, up: X });
  },
});

registerPart({
  id: 'mantle',
  slot: 'cape',
  ...filed('ancient mediterranean'),
  label: 'Mantle over one shoulder',
  about: 'A great rectangle of wool wound round the body over whatever is worn: over the left shoulder and down that arm, across the back, under the right arm and across the chest, a border along its edge and its end falling to the knee. A philosopher, a prophet, an elder, a citizen in the street.',
  channels: { main: { label: 'Wool', color: '#c9b48a' }, trim: { label: 'Border', color: '#7a3b2e' }, ink: INK },
  build(c) {
    const t = c.t.torso, d = c.d, gap = topGap(c) + 0.012, clear = shoulderClear(c, gap);
    // high on the left shoulder, low under the right arm; its lower edge at the hips all round
    const u = (th: number) => Math.pow((1 + Math.cos(th)) / 2, 0.75);
    const lo = t.m('waist', -0.085), hi = (th: number) => lerp(t.m('waist', 0.07), t.m('neckBase', -0.014), u(th));
    const fold = (k: number, th: number) => 0.0055 * Math.pow(Math.sin(k * Math.PI * 4.5), 2) * Math.sin(Math.PI * Math.min(1, k * 1.2)) + 0.007 * Math.sin(Math.PI * k) * (1 - 0.5 * u(th));
    const lie = (extra: number) => (p: Vector3, k: number, th: number, tt: number) => {
      t.surf(tt, th, p, _n);
      clear(p.addScaledVector(_n, gap + fold(k, th) + extra));
    };
    const wool = c.m('main'), from = wool.count;
    c.loft('main', 'torso', { from: lo, to: hi, lipStart: 0.006, lipEnd: 0.006, rows: 24, cols: 56, tear: false, warp: lie(0) });
    // the end of it lies over the left arm to the elbow, in one with what is on the shoulder
    const arm = c.tube('arm', 'L'), a0 = arm.m('shoulder', 0.02), a1 = arm.m('elbow', 0.015), A = Math.max(gap, sleeveGap(c) + 0.005);
    const over = (th: number, tt: number) => { const k = clamp((tt - a0) / (a1 - a0), 0, 1); return A + 0.003 * Math.sin(th * 5 + k * 6) * k + 0.008 * k * k; };
    c.bodies.set('main', { off: (th, tt) => gap + fold(clamp((tt - lo) / (hi(th) - lo), 0, 1), th), sink: wool, from, to: wool.count });
    shoulderCaps(c, 'main', A, hi, false, 'L');
    sleeveTube(c, 'main', arm, a1, over, { rows: 16, lip: 0.008 });
    armholeSeam(c, 'main', over, 0.003, 'L');
    c.loft('trim', arm, { from: lerp(a0, a1, 0.9), to: lerp(a0, a1, 0.985), steps: 2, cols: 20, tear: false, offset: (_k, th, tt) => over(th, tt) + 0.0014 });
    // (the border goes over the shoulder on the cloth as that lies there)
    const over2 = shoulderPoint(c), side = (p: Vector3) => smoothstep(d.shX - 0.06, d.shX + 0.02, p.x);
    c.loft('trim', 'torso', { from: (th) => lerp(lo, hi(th), 0.86), to: (th) => lerp(lo, hi(th), 0.97), rows: 4, cols: 64, tear: false, warp: (p, k, th, tt) => {
      const g = gap + fold(0.86 + 0.11 * k, th);
      t.surf(tt, th, p, _n);
      clear(over2(th, tt, lerp(g, Math.max(g, A), side(p)) + 0.0024, p));
    } });
    for (const f of [2, 4, 6].map((i) => i / 9)) piping(c, 'ink', t, (g) => [lerp(lo, hi(g * TAU), f), g * TAU], (th) => gap + fold(f, th) + 0.0008, 0.0011, 56, 3);
    // wound round the hips and let fall: to the knee on the left, gathered up higher on the right; a ragged one is shorter, a torn one open at the right hip
    const shape: SkirtOpts = { top: t.sOf(lo) + 0.012, hem: (d.ankleY + d.legL) - 0.05 + (c.ragged ? 0.06 : 0), offset: gap + 0.009, flare: 0.2, pleats: 6, pleatDepth: 0.03, sharp: true, cols: 48, clear: 0.034, seat: 0.09, bloom: 0.004, hemFn: (th) => -0.13 * near(th, Math.PI - 0.4, 1.4) - (c.ragged ? 0.025 * Math.abs(Math.sin(th * 5.3)) : 0), ...(c.torn ? { theta: [Math.PI - 0.1 + 0.55, Math.PI - 0.1 - 0.55 + TAU] as [number, number] } : {}) };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.93, 0.985], extra: 0.002, lip: 0 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.1, 0.9]);
  },
});

registerPart({
  id: 'pinnedcloak',
  slot: 'cape',
  ...filed('ancient'),
  label: 'Cloak pinned at the shoulder',
  about: 'A square of heavy wool thrown round the body and pinned with a round brooch on the right shoulder: it hangs to the knee down the back and over the left side, and leaves the right arm free. A soldier off duty, a rider, a herdsman, a messenger on the road.',
  channels: { main: { label: 'Wool', color: '#8a3a2e' }, lining: { label: 'Inside', color: '#6a2c24' }, trim: { label: 'Border', color: '#d9c08a' }, clasp: { label: 'Brooch', color: '#c9a44a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, d = c.d, PIN = Math.PI - 0.95;
    const k = cloak(c, 'main', 'lining', { hemY: (d.ankleY + d.legL) - 0.02, hemW: 0.25, folds: 3, foldDepth: 0.026, lean: 0.02, ink: 'ink', hemFn: c.ragged ? (a) => 1 - 0.05 * Math.abs(Math.sin(a * 7)) - (c.torn ? 0.12 * smoothstep(0.2, 0.7, a) : 0) : undefined });
    // the front of it: from the brooch across the chest and down the left side, its edge slanting away from the right arm
    const lo = t.m('waist', -0.075), front = (th: number) => lerp(lo, k.edge(th), smoothstep(FRONT - 0.5, PIN - 0.1, th));
    const fold = (kk: number, th: number) => 0.004 * Math.pow(Math.sin(th * 3.2 + 0.4), 2) * (1 - kk);
    c.loft('main', 'torso', { from: front, to: (th) => k.edge(th) + 0.004 / t.length, theta: [-1.25, PIN - 0.08], rows: 14, cols: 30, lipStart: 0.006, tear: false, warp: (p, kk, th, tt) => void k.yoke(tt, th, (th < -0.4 ? -0.004 : fold(kk, th) + 0.001) + 0.009 * (1 - kk) * (1 - kk), p) }); // (round the back it lies under the cloth that hangs there, so that no gap opens when that swings)
    c.loft('trim', 'torso', { from: (th) => front(th), to: (th) => front(th) + 0.02 / t.length, theta: [-1.25, PIN - 0.08], rows: 2, cols: 30, tear: false, warp: (p, kk, th, tt) => void k.yoke(tt, th, (th < -0.4 ? -0.004 : fold(0, th) + 0.001) + 0.009 + 0.0016, p) });
    // and below the hip on the left, down to the knee
    const shape: SkirtOpts = { top: t.sOf(lo) + 0.012, hem: (d.ankleY + d.legL) - 0.02 + (c.ragged ? 0.05 : 0), offset: k.gap + 0.011, flare: 0.16, pleats: 3, pleatDepth: 0.024, cols: 22, clear: 0.034, theta: [-1.25, FRONT - 0.5], hemFn: (th) => -0.07 * smoothstep(0.2, FRONT - 0.5, th) };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.93, 0.985], extra: 0.002, lip: 0 });
    // the brooch on the right collarbone, over the edge of the cloth, and the pin through it
    k.yoke(k.edge(PIN) + 0.014 / t.length, PIN - 0.1, 0.013, _p);
    t.surf(k.edge(PIN), PIN - 0.1, new Vector3(), _n);
    ball(c.m('clasp'), facing(_p.clone(), _n, [0.021, 0.021, 0.006]), c.rigid('Chest'), { rows: 5, cols: 12 });
    ball(c.m('clasp'), facing(_p.clone().addScaledVector(_n, 0.004), _n, [0.009, 0.009, 0.006]), c.rigid('Chest'), { rows: 4, cols: 8 });
    _p.addScaledVector(_n, 0.006);
    sweep(c.m('clasp'), [_p.clone().add(new Vector3(0.02, 0.016, 0)), _p.clone().add(new Vector3(-0.02, -0.016, 0))], 0.0022, c.rigid('Chest'), { caps: true, cols: 4 });
  },
});

/** People of the ancient world. */
registerPart({
  id: 'stola',
  slot: 'top',
  ...filed('ancient mediterranean'),
  label: 'Stola and palla',
  about: 'A long gown girdled high under the breast, its short sleeves caught along the arm with pins, a border at its foot, and over it a broad wrap brought from the left shoulder across the body to the right hip and round the back: a married woman of the ancient city, a matron at her door, a lady in a litter.',
  walks: ['townsfolk', 'gentry', 'learned'],
  frame: 'feminine',
  tags: ['skirted', 'halfsleeves'],
  channels: { main: { label: 'Gown', color: '#e6dcc0' }, wrap: { label: 'Wrap', color: '#7a3a5a' }, trim: { label: 'Borders', color: '#b8862f' }, cord: { label: 'Girdle', color: '#b8862f', kind: 'cloth' }, pins: { label: 'Pins', color: '#c9a44a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.top;
    const waist = t.m('waist', -0.03), neck = neckline(c, 0.03), high = t.m('chest', -0.085);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    const end = arm.m('bicep', 0.03), sl = fitted(c, O, { tight: 0.006, slack: 0.008 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', lip: 0.006, neck });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      rivets(c, 'pins', tube, lerp(arm.m('shoulder', 0.03), end, 0.5), [90 * DEG], (th, tt) => sl(th, tt) + 0.0015, 0.006);
      if (!c.torn) rivets(c, 'pins', tube, end - 0.02 / arm.length, [90 * DEG], (th, tt) => sl(th, tt) + 0.0015, 0.006);
    });
    girdle(c, 'cord', high, O + 0.002, 0.0036, 0.12);
    bustLines(c, 'ink', () => O, { under: false });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.16 : 0.045, offset: O, flare: 0.24, pleats: 14, pleatDepth: 0.018, cols: 60, clear: 0.02, seat: 0.08, ...OWN_THIGH, hemFn: c.ragged ? (th) => -0.02 * Math.abs(Math.sin(th * 4.5)) : undefined };
    skirt(c, 'main', shape);
    if (!c.ragged) skirt(c, 'trim', { ...shape, range: [0.94, 1], extra: 0.0026 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.06, 0.9]);
    // the wrap: a broad band of cloth that goes round the body on a slant, highest over the left shoulder
    const mid = t.m('waist', 0.075), amp = (t.m('collar', 0.0) - t.m('waist', -0.06)) / 2, half = 0.1 / L;
    const { lo, hi } = overLeft(strapLine(c, 0.13, 0.03, 0.02, 1, 0.044), (th) => mid + amp * Math.cos(th) - half, (th) => mid + amp * Math.cos(th) + half);
    const W: Fit = (th, tt) => O + 0.0065 + 0.0022 * Math.sin(th * 3 + tt * 40);
    c.loft('wrap', 'torso', { from: lo, to: hi, rows: 8, cols: 72, lipStart: 0.005, lipEnd: 0.004, ...overShoulder(c, (_k, th, tt) => W(th, tt)) });
    const folds: [number, number, number, number][] = [];
    for (const f of [0.3, 0.62]) for (const [a, b] of [[FRONT - 0.9, FRONT + 0.2], [FRONT + 0.3, FRONT + 1.2], [BACK - 0.9, BACK + 0.9]]) folds.push([lerp(lo(a), hi(a), f), lerp(lo(b), hi(b), f), a, b]);
    strokes(c, 'ink', 'torso', (th, tt) => W(th, tt) + 0.0006, folds, { width: 0.0018, n: 12 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.06)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('bicep', 0.03))],
});

registerPart({
  id: 'linothorax',
  slot: 'top',
  ...filed('ancient mediterranean'),
  label: 'Linen cuirass',
  about: 'A corselet of many layers of glued linen, stiff as a board: a tube round the body with a dyed band at its waist and its top, a yoke over the shoulders whose two flaps come forward and are tied down on the breast, and a row of stiff strips below it over a short tunic: a spearman of the ancient cities, a marine, an archer who can afford no bronze.',
  walks: ['guard', 'traveller'],
  tags: ['armor', 'skirted', 'halfsleeves'],
  channels: { main: { label: 'Linen', color: '#ece6d6', kind: 'cloth' }, trim: { label: 'Dyed bands', color: '#a8322a' }, under: { label: 'Tunic', color: '#b5462f' }, stud: { label: 'Studs', color: '#b08a45', kind: 'metal' }, ink: INK },
  build(c) {
    c.whole();
    const t = c.t.torso, L = t.length, A = LAYER.armor - 0.005, U = LAYER.top;
    const waist = t.m('waist', -0.03), neck = neckline(c, 0.014);
    underBriefs(c, 'under');
    bodice(c, 'under', waist, neck, U);
    const end = c.t.armL.m('bicep', 0.04), sl = fitted(c, U, { tight: 0.004, slack: 0.005 });
    fittedSleeves(c, 'under', end, sl, { ink: 'ink', lip: 0.007, neck });
    const tunic = { top: t.sOf(waist), hem: c.d.hipY - 0.28, offset: U, flare: 0.05, pleats: 8, pleatDepth: 0.007, cols: 60, ...HIP_LENGTH };
    skirt(c, 'under', tunic);
    skirtLines(c, 'ink', tunic, pleatLines(tunic), [0.85, 0.96]);
    // the tube: straight from the belt to the breast, lower under the arms
    const g0 = t.m('belt', 0.0), side = (th: number) => Math.pow(Math.abs(Math.cos(th)), 4);
    const top: Line = (th) => t.m('chest', 0.07) - (0.05 * side(th)) / L;
    c.loft('main', 'torso', { from: g0, to: top, rows: 24, cols: 48, lipStart: 0.006, lipEnd: 0.006, offset: A });
    for (const [a, b] of [[t.m('waist', -0.02), t.m('waist', 0.03)]] as const) band(c, 'trim', 'torso', a, b, A + 0.0008, 0.0012);
    c.loft('trim', 'torso', { from: (th) => top(th) - 0.026 / L, to: (th) => top(th) - 0.004 / L, steps: 2, cols: 48, offset: A + 0.0012 });
    const zig: [number, number, number, number][] = [];
    if (!c.ragged) for (let i = 0; i < 24; i++) zig.push([t.m('waist', i % 2 ? -0.012 : 0.022), t.m('waist', i % 2 ? 0.022 : -0.012), (i * TAU) / 24, ((i + 1) * TAU) / 24]);
    strokes(c, 'ink', 'torso', A + 0.0026, zig, { taper: false, width: 0.0014, n: 3 });
    strokes(c, 'ink', 'torso', A + 0.0008, [[g0 + 0.03 / L, top(Math.PI) - 0.03 / L, Math.PI, Math.PI]], { taper: false, width: 0.0018 });
    // the yoke: across the back of the shoulders, a flap forward over each to a stud on the breast (one hangs untied on a torn one)
    const cut = strapLine(c, 0.1, 0.05, 0.02, 1, 0.05).cut!, Y = A + 0.004;
    // (over the shoulder it starts at the armhole's upper edge)
    const yoke = (low: number, theta: [number, number], cols: number) => c.loft('main', 'torso', { from: (th) => Math.max(low, cut.over(th)), to: cut.neck, theta, rows: 12, cols, lipStart: 0.005, lipEnd: 0.005, ...overShoulder(c, Y) });
    yoke(t.m('chest', 0.0), [Math.PI + (c.torn ? 0.5 : 0), TAU], 40);
    for (const s of [1, -1]) {
      if (c.torn && s < 0) continue;
      const mid = FRONT + s * 0.62;
      yoke(t.m('chest', -0.035), s > 0 ? [mid - 0.3, Math.PI] : [0, mid + 0.3], 18);
      c.loft('trim', 'torso', { from: t.m('chest', -0.03), to: t.m('chest', -0.008), theta: [mid - 0.28, mid + 0.28], steps: 2, cols: 8, offset: Y + 0.0012 });
      rivets(c, 'stud', 'torso', t.m('chest', 0.015), [mid], Y + 0.0025, 0.007);
      strokes(c, 'ink', 'torso', Y + 0.003, [[t.m('chest', 0.015), t.m('chest', -0.07), mid, FRONT + s * 0.2]], { width: 0.0016 });
    }
    rivets(c, 'stud', 'torso', t.m('chest', -0.075), [FRONT], A + 0.002, 0.006);
    // one row of stiff strips under it
    const row = stripsOver(c, 'main', tunic, 0.2, 18, 0.007);
    if (!c.ragged) row('trim', 0.9, 1);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.05)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('bicep', 0.04))],
});

registerPart({
  id: 'pilos',
  slot: 'hat',
  ...filed('ancient mediterranean'),
  label: 'Conical cap helmet',
  about: 'A plain helmet of beaten bronze in the shape of a felt cap: a tall rounded cone open at the face and the ears, with a narrow rolled rim: light infantry, a sailor of a war galley, a traveller who expects trouble.',
  walks: ['guard', 'traveller', 'labourer'],
  channels: { main: { label: 'Bronze', color: '#b08a45', kind: 'metal' }, trim: { label: 'Rim', color: '#8a6a30', kind: 'metal' }, ink: INK },
  hat: { hair: 'tuck', line: 0.72 },
  build(c) {
    const hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.003;
    // drawn up to a blunt point over the crown
    const up = (k: number) => g + 0.085 * hs * Math.pow(k, 2.2);
    dome(c, 'main', line - 0.02, (k) => up(k), undefined, 40, 20);
    piping(c, 'trim', 'head', (f) => [line - 0.016, f * TAU], g + 0.0008, 0.0042 * hs, 44, 5);
    strokes(c, 'ink', 'head', g + 0.0012, [[line + 0.05, line + 0.05, 0, TAU]], { taper: false, width: 0.0014, n: 40 });
    // a dent or two in one that has stopped something
    if (c.ragged) strokes(c, 'ink', 'head', g + 0.004, [[line + 0.2, line + 0.12, FRONT + 0.5, FRONT + 0.8], [line + 0.16, line + 0.1, FRONT + 0.75, FRONT + 0.62]], { width: 0.002 });
  },
});

export const ANCIENT_PRESETS: Record<string, FlexoidConfig> = {
  // twenty years under the eagle, and the knees to show for it
  Legionary: {
    features: 'square',
    body: { height: 1.76, shoulders: 1.14, chest: 1.14, waist: 1.02, arms: 1.16, legs: 1.14, jaw: 1.12 },
    colors: { skin: '#d9a57e', hair: '#2a1c12', eyes: '#4a3222' },
    face: { brows: 'angry', eyes: 'narrow', mouth: 'frown', stubble: 'light', lines: 'light' },
    condition: 'worn',
    parts: {
      hair: 'buzz',
      hat: 'galea',
      top: 'lorica',
      bottom: { id: 'braccae', colors: { main: '#7a3a2e' } },
      boots: 'openboots',
      neck: { id: 'scarf', colors: { main: '#9a2f2a' } },
      back: 'shield',
      belt: 'swordbelt',
      hip: 'scabbard',
      legs: 'greaves',
    },
  },
  // holds four horses with one hand at the turn, and has never looked back to see who fell
  Charioteer: {
    features: 'long',
    build: 'athletic',
    body: { height: 1.76, shoulders: 1.0, chest: 0.98, waist: 0.9, arms: 1.03, legs: 1.02 },
    colors: { skin: '#c99a72', hair: '#2a211b', eyes: '#4a3a2a' },
    face: { brows: 'thick', mouth: 'neutral', lines: 'none' },
    parts: { hair: 'short', hat: { id: 'headband', colors: { main: '#8a3a2e' } }, top: 'longchiton', bottom: 'briefs', boots: 'sandals' },
  },
  // speaks for an hour without notes, and votes as he is paid to
  Horseman: {
    features: 'square',
    build: 'athletic',
    body: { height: 1.8, shoulders: 1.06, jaw: 1.06 },
    colors: { skin: '#c99a72', hair: '#3a2a1e', eyes: '#5a4a3a' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral' },
    condition: 'worn',
    parts: { hair: 'short', top: { id: 'tunica', colors: { main: '#d8cdb4' } }, bottom: { id: 'braccae', colors: { main: '#6f5a40' } }, boots: 'calcei', cape: 'pinnedcloak' },
  },
  Senator: {
    features: 'hawk',
    age: 'elder',
    body: { height: 1.72, shoulders: 0.96, chest: 1.02, waist: 1.2, belly: 0.5, jaw: 1.04, noseSize: 1.2 },
    colors: { skin: '#e2b48e', hair: '#c9c4b8', eyes: '#4f5f6a' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'frown', lines: 'heavy' },
    parts: { hair: 'balding', hat: { id: 'laurel', colors: { main: '#c9a44a', stem: '#b08d45' } }, top: 'toga', bottom: 'briefs', boots: { id: 'calcei', colors: { main: '#8a2f2a' } } },
  },
  // keeps the granary accounts, and knows who is short
  Scribe: {
    features: 'fine',
    body: { height: 1.7, shoulders: 0.96, chest: 0.94, waist: 0.92, arms: 0.9, legs: 0.94 },
    colors: { skin: '#b07a4e', hair: '#16110e', eyes: '#2e2018' },
    face: { brows: 'thin', eyes: 'round', mouth: 'neutral', lines: 'none' },
    parts: { hair: 'nilewig', bottom: 'shendyt', boots: 'sandals', neck: 'usekh', arms: 'bracer', belt: null },
  },
  // forty fights, and still has both ears
  Gladiator: {
    features: 'heavy',
    body: { height: 1.84, shoulders: 1.22, chest: 1.24, waist: 1.02, arms: 1.3, legs: 1.2, jaw: 1.16, hands: 1.1 },
    colors: { skin: '#9a6a48', hair: '#1c140e', eyes: '#3a2a1c' },
    face: { brows: 'angry', eyes: 'narrow', mouth: 'frown', stubble: 'heavy', lines: 'light' },
    condition: 'worn',
    parts: {
      hair: 'buzz',
      bottom: { id: 'loincloth', colors: { main: '#8a2f2a', trim: '#c9a44a' } },
      boots: 'wrapped',
      gloves: 'cestus',
      belt: 'heavy',
      shoulders: 'pauldrons',
      legs: 'greaves',
      arms: 'manica',
    },
  },
  // fights with a net and a fork and no shield; the plate on his shoulder is all he has for one
  Netfighter: {
    features: 'lean',
    body: { height: 1.8, shoulders: 1.12, chest: 1.1, waist: 0.92, arms: 1.16, legs: 1.14 },
    colors: { skin: '#b07f58', hair: '#2a1c12', eyes: '#4a3a28' },
    face: { brows: 'angry', eyes: 'narrow', mouth: 'neutral', stubble: 'light', lines: 'light' },
    condition: 'worn',
    parts: {
      hair: 'buzz',
      bottom: { id: 'loincloth', colors: { main: '#e4d9bf', trim: '#8a2f2a' } },
      boots: 'wrapped',
      belt: 'heavy',
      shoulders: 'shoulderguard',
      arms: 'wraps',
    },
  },
  // serves the temple on the hill and reads the smoke
  Priestess: {
    features: 'heart',
    body: { height: 1.68, bust: 0.4, waist: 0.84, hips: 1.04, shoulders: 0.92 },
    colors: { skin: '#e6bd98', hair: '#3a2416', eyes: '#4a5a3a', mouth: '#a8524a' },
    face: { lashes: 'full', brows: 'thin', eyes: 'tall', mouth: 'neutral', lines: 'none' },
    parts: { hair: 'bun', hat: 'laurel', top: { id: 'peplos', colors: { main: '#efe8d6', trim: '#6a2a5a' } }, bottom: 'briefs', boots: 'sandals', neck: 'necklace' },
  },
  // rules two lands and trusts nobody in either
  Pharaoh: {
    features: 'long',
    body: { height: 1.78, shoulders: 1.08, chest: 1.06, waist: 0.9, arms: 1.04, legs: 1.02 },
    colors: { skin: '#a8703f', hair: '#16110e', eyes: '#2e2018' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', lines: 'none' },
    parts: { hat: 'nemes', bottom: { id: 'shendyt', colors: { belt: '#2f4f8a' } }, boots: 'sandals', neck: 'usekh', arms: 'bracer', back: 'staff' },
  },
  // runs a house of forty and a husband, and lets him think otherwise
  Domina: {
    features: 'long',
    frame: 'feminine',
    age: 'elder',
    build: 'average',
    colors: { skin: '#d9ab82', hair: '#8a8580', eyes: '#3a2a1c' },
    face: { lashes: 'full', brows: 'thin', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'bun', top: 'stola', bottom: 'briefs', boots: 'calcei', neck: 'necklace' },
  },
  // rows when there is wind against them and fights when there is not
  Oarsman: {
    features: 'lean',
    build: 'athletic',
    body: { height: 1.74, shoulders: 1.06, chest: 1.06, waist: 0.96, arms: 1.08, legs: 1.04 },
    colors: { skin: '#b9825a', hair: '#1c1512', eyes: '#3a2a1c' },
    face: { brows: 'thick', mouth: 'neutral', stubble: 'light' },
    condition: 'worn',
    parts: { hair: 'short', beard: 'full', hat: 'pilos', top: 'linothorax', bottom: 'briefs', boots: 'calcei', back: { id: 'shield', colors: { main: '#ece6d6' } } },
  },
  // came down the river in spring, and means to go back richer
  Northman: {
    features: 'heavy',
    build: 'heroic',
    body: { height: 1.86, shoulders: 1.14, chest: 1.12, waist: 1.02, arms: 1.12, legs: 1.06 },
    colors: { skin: '#e2b896', hair: '#b8863a', eyes: '#4a6a8a' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'frown', lines: 'light' },
    parts: { hair: 'long', beard: 'full', hat: 'nasalhelm', top: 'hauberk', bottom: 'braccae', boots: 'calcei', neck: 'torc', back: 'shield' },
  },
  // stands in the third rank with his neighbours, as his father did
  Hoplite: {
    features: 'square',
    build: 'athletic',
    body: { height: 1.76, shoulders: 1.1, chest: 1.1, waist: 0.98, arms: 1.08, legs: 1.08 },
    colors: { skin: '#c9966a', hair: '#1c1512', eyes: '#3a2a1c' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'frown' },
    parts: { hair: 'short', hat: 'corinthian', top: 'thorax', bottom: 'briefs', boots: 'calcei', legs: { id: 'greaves', colors: { main: '#b08a45', trim: '#5a3a24' } }, back: { id: 'shield', colors: { main: '#b08a45' } } },
  },
  // dances at the feast of the flood, and is paid in bread, beer and looks
  Dancer: {
    features: 'heart',
    build: 'slight',
    body: { height: 1.66, bust: 0.35, waist: 0.82, hips: 1.04 },
    colors: { skin: '#b9825a', hair: '#14100e', eyes: '#3a2a1c', mouth: '#9a4a3a' },
    face: { lashes: 'full', brows: 'thin', eyes: 'tall', mouth: 'smile' },
    parts: { hair: 'nilewig', top: { id: 'kalasiris', colors: { main: '#efe8d6' } }, bottom: 'briefs', boots: 'sandals', neck: 'usekh', arms: 'armlets', legs: 'anklets' },
  },
};
