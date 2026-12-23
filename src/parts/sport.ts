import { Matrix4, Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG, lerp, smoothstep, TAU } from '../core/math';
import { Ctx, registerPart } from './types';
import { BACK, band, creases, finer, FRONT, HIP_LENGTH, INK, LAYER, legCover, near, patch, piping, ridge, rivets, seat, seatCover, skinAt, skirt, skirtLines, strokes, torsoEase, trouserLegs, TRUNK } from './util';
import { armCover, bodice, bodyLines, collarTrim, cuffs, Fit, fitted, fittedSleeves, Line, neckline, strapLine, torsoCover, vneck } from './tops';
import { legLines, outer } from './bottoms';
import { rings } from './modern';
import { legGap, on, ringOn, slab, strap, waistGap } from './gear';
import { buckle as wireBuckle } from './boots';
import * as B from './boots';
import * as G from './glasses';
import { fromFront, hairOffsetAt } from './hair';
import { curve } from '../anim/pose';
import { ball, box, facing, lathe } from '../core/prims';
import { dome, gapOf, lineOf, meridian, overTop } from './hats';
import { filed } from './worlds';


/**
 * What is worn to play, to train and to fight by rules: kit that says which side somebody is on. The shorts, the
 * track pants, the vest top and the shoes they go with are older parts (`shorts`, `joggers`, `tank`, `sneakers`).
 */

registerPart({
  id: 'tracktop',
  slot: 'top',
  ...filed('modern scifi wasteland'),
  label: 'Track jacket',
  about: 'A zipped jersey jacket with a stand collar, a band of the second colour across the chest and two round each arm, ribbed at the hem and the wrists: a warm-up, a touchline, a walk to the shop.',
  walks: ['townsfolk', 'performer', 'traveller', 'rogue', 'labourer'],
  tags: ['ease', 'sleeves'],
  channels: { main: { label: 'Jersey', color: '#27457a', kind: 'knit' }, stripe: { label: 'Bands', color: '#e9e6df', kind: 'knit' }, trim: { label: 'Ribbing', color: '#1d3359', kind: 'knit' }, zip: { label: 'Zip', color: '#c9ccd0', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.003, ease = torsoEase(c);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    const hem = t.m('hips', 0.035);
    const neck: Line = (th) => t.m('neckBase', 0.002 - 0.014 * near(th, FRONT, 0.5));
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    band(c, 'trim', 'torso', hem, hem + 0.045 / L, O, 0.004, { offset: (k, th, tt) => fit(th, tt) - 0.001 + 0.004 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    // the band across the chest and the back, broken by the zip
    const c0 = t.m('chest', 0.0), c1 = c0 + 0.05 / L;
    if (!c.torn) band(c, 'stripe', 'torso', c0, c1, O, 0.001, { offset: (_k, th, tt) => fit(th, tt) + 0.0012, steps: 3 });
    // a stand collar, open a finger at the throat
    c.loft('trim', 'torso', { from: (th) => neck(th) - 0.01 / L, to: t.m('neckBase', 0.045), theta: [FRONT + 0.09, FRONT + TAU - 0.09], steps: 5, lipEnd: 0.005, offset: (k) => O - 0.002 + 0.004 * Math.sin(Math.PI * Math.min(1, k * 1.05)) ** 0.6 });
    const z1 = neck(FRONT) - 0.002 / L;
    ridge(c, 'main', 'torso', hem, z1, FRONT, 0.06, (_k, th, tt) => fit(th, tt) + 0.0012, 0.002, 70);
    strokes(c, 'zip', 'torso', (th, tt) => fit(th, tt) + 0.0036, [[hem + 0.004 / L, z1, FRONT, FRONT]], { taper: false, width: 0.003, n: 40 });
    for (const s of [1, -1]) piping(c, 'ink', 'torso', (f) => [t.m('belt', 0.03) + (0.08 * (f - 0.5)) / L, FRONT + s * (0.6 + 0.14 * f)], (th, tt) => fit(th, tt) + 0.0006, 0.0018, 6, 4);
    bodyLines(c, 'ink', fit, hem + 0.045 / L, { front: 0 });
    const wrist = arm.m('wrist', -0.012);
    const sl = fitted(c, O - 0.001, { tight: 0.004, slack: 0.006, folds: 0.0035 });
    fittedSleeves(c, 'main', wrist, sl, { ink: 'ink', neck });
    cuffs(c, 'trim', wrist, sl(0, wrist) - 0.001, 0.04, 0.004);
    c.sides((side, sgn) => {
      if (c.torn && sgn < 0) return;
      const tube = c.tube('arm', side), b = arm.m('bicep', -0.02);
      for (const k of [0, 1]) band(c, 'stripe', tube, b + (k * 0.03) / AL, b + (k * 0.03 + 0.018) / AL, 0, 0, { offset: (_k, th, tt) => sl(th, tt) + 0.0012, steps: 2 });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'jersey',
  slot: 'top',
  ...filed('modern scifi'),
  label: 'Team shirt',
  about: 'A short-sleeved football shirt in broad upright stripes of two colours, with a ribbed round collar and sleeve ends: a team, a terrace of supporters, a kick-about in the park.',
  walks: ['townsfolk', 'performer', 'labourer', 'traveller'],
  tags: ['ease', 'halfsleeves'],
  channels: { main: { label: 'Shirt', color: '#c2302c', kind: 'knit' }, stripe: { label: 'Stripes', color: '#f1efe8', kind: 'knit' }, trim: { label: 'Collar & sleeve ends', color: '#1f2328', kind: 'knit' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top, ease = torsoEase(c);
    const fit: Fit = (th, tt) => O + 0.001 + ease(th, tt);
    const neck = neckline(c, -0.004);
    const hem = t.m('hips', 0.02);
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    band(c, 'main', 'torso', hem, hem + 0.02 / L, O + 0.0015, 0.002);
    // stripes on the chest and the back, not under the arms where the sleeves join (one of them gone from a torn one)
    for (const k of [0, 1, 3, 4, 5, 7]) {
      if (c.torn && k === 1) continue;
      const th = FRONT + (k * TAU) / 8;
      bodice(c, 'stripe', hem + 0.021 / L, (a) => neck(a) - 0.004 / L, (_k, a, tt) => fit(a, tt) + 0.0013, [th - 0.19, th + 0.19], 40, 12);
    }
    collarTrim(c, 'trim', neck, O + 0.0015, 0.016);
    bodyLines(c, 'ink', fit, hem);
    const end = c.t.armL.m('bicep', 0.035);
    const sl = fitted(c, O, { tight: 0.003, slack: 0.003 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    if (!c.ragged) cuffs(c, 'trim', end, sl(0, end) + 0.0006, 0.02, 0.0026);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.02), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('bicep', 0.035))],
});

registerPart({
  id: 'gi',
  slot: 'top',
  ...filed('steam machine eastasia | modern scifi'),
  label: 'Training jacket',
  about: 'A heavy cotton jacket for the mat: crossed left over right with a thick stitched lapel, short wide sleeves, a skirt to the top of the thigh, and a coloured belt knotted in front that says how far its wearer has come.',
  walks: ['performer', 'learned', 'townsfolk', 'guard'],
  tags: ['outer', 'skirted', 'sleeves'],
  channels: { main: { label: 'Cotton', color: '#eeeade', kind: 'cloth' }, under: { label: 'Vest beneath', color: '#d9d4c4', kind: 'knit' }, belt: { label: 'Belt', color: '#23262b', kind: 'cloth' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.004;
    const fit: Fit = () => O;
    const waist = t.m('waist', -0.035);
    const neck = vneck(c, 0.15, 0.5), inner = vneck(c, 0.07, 0.42);
    bodice(c, 'under', neck(FRONT) - 0.03 / L, inner, O - 0.007, [FRONT - 0.5, FRONT + 0.5], 12, 12);
    bodice(c, 'main', waist, neck, O, undefined, 30);
    // the lapel: a thick band round the neck, on down across the body to the belt
    collarTrim(c, 'main', neck, O + 0.001, 0.03);
    const wrap = FRONT + 0.55, v0 = neck(FRONT) - 0.012 / L;
    piping(c, 'main', 'torso', (f) => [v0 + (waist + 0.02 / L - v0) * f, FRONT + 0.02 + (wrap - FRONT - 0.02) * f], O + 0.001, 0.0075, 10, 6);
    for (const d of [-0.006, 0.006]) strokes(c, 'ink', 'torso', O + 0.0062, [[v0, waist + 0.03 / L, FRONT + 0.02 + d / 0.15, wrap + d / 0.15]], { taper: false, width: 0.0012, n: 12 });
    strokes(c, 'ink', 'torso', fit, [[waist + 0.03 / L, t.m('shoulder', -0.02), BACK, BACK]], { taper: false, width: 0.0018 });
    strokes(c, 'ink', 'torso', fit, [[t.m('waist', 0.1), t.m('waist', 0.04), FRONT - 0.9, FRONT - 0.3], [t.m('chest', 0.06), t.m('chest', 0.02), BACK - 0.9, BACK - 0.4]], { width: 0.0026 });
    // the skirt, slit at the sides, its hem stitched twice
    const shape = { top: t.sOf(waist), hem: c.d.hipY - 0.13, offset: O, flare: 0.04, cols: 44, ...HIP_LENGTH, bloom: 0.01, stiff: 0.2, pleats: 5, pleatDepth: 0.005, rows: 14 };
    skirt(c, 'main', shape);
    skirtLines(c, 'ink', shape, [0, Math.PI], [5 / 14, 1], 0.004);
    if (!c.ragged) skirtLines(c, 'ink', shape, [FRONT - 0.7, FRONT + 0.2, BACK - 0.5, BACK + 0.5], [12 / 14, 12.4 / 14], 0.0012);
    // the belt, wound twice and knotted, its two ends hanging
    const b0 = t.m('waist', -0.05), b1 = t.m('waist', -0.012), bm = (b0 + b1) / 2;
    band(c, 'belt', 'torso', b0, b1, O + 0.001, 0.005);
    rings(c, 'ink', 'torso', [bm], O + 0.0064, 0.0012);
    rivets(c, 'belt', 'torso', bm, [FRONT], O + 0.009, 0.015);
    for (const s of [1, -1]) {
      if (c.torn && s < 0) continue;
      piping(c, 'belt', 'torso', (f) => [bm - (0.006 + 0.1 * f) / L, FRONT + s * (0.03 + 0.2 * f)], O + 0.011, 0.0065, 5, 5);
    }
    // short wide sleeves, to the middle of the forearm
    const end = arm.m('wrist', -0.09), b = arm.m('shoulder', 0.07);
    const wide: Fit = (th, tt) => O - 0.006 + 0.016 * Math.pow(smoothstep(b, end, tt), 0.7) + 0.012 * smoothstep(b, end, tt) * near(th, 250 * (Math.PI / 180), 1.3);
    fittedSleeves(c, 'main', end, wide, { neck, lip: 0.007 });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      strokes(c, 'ink', tube, wide, [[arm.m('shoulder', 0.016), arm.m('shoulder', 0.016), 0, TAU]], { taper: false, width: 0.002, n: 16 });
      if (!c.ragged) strokes(c, 'ink', tube, (th, tt) => wide(th, tt) + 0.0004, [[end - 0.03 / AL, end - 0.03 / AL, 0, TAU]], { taper: false, width: 0.0013, n: 16 });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.035), c.t.torso.m('collar', -0.11)), ...armCover(c.t.armL.m('wrist', -0.09))],
});

const giEnd = (c: Parameters<typeof seat>[0]) => c.t.legL.m('ankle', -0.09);
registerPart({
  id: 'gipants',
  slot: 'bottom',
  ...filed('steam machine eastasia | modern scifi'),
  label: 'Training trousers',
  about: 'Wide straight cotton trousers on a drawstring, ending above the ankle so nothing catches a foot, with a doubled patch over each knee: worn under the training jacket, or alone with bare feet.',
  walks: ['performer', 'learned', 'townsfolk', 'guard', 'labourer'],
  tags: ['trousers'],
  channels: { main: { label: 'Cotton', color: '#eeeade', kind: 'cloth' }, ink: INK },
  build(c) {
    const B = LAYER.bottom, leg = c.t.legL, L = leg.length, TL = c.t.torso.length;
    const top = seat(c, 'main', B);
    const end = giEnd(c), knee = leg.m('knee', 0.01);
    const fold = creases(leg, knee, BACK, 0.003);
    const off = (th: number, t: number) => B + 0.002 + 0.013 * smoothstep(0.05, 0.6, t / end) + (t > 0 ? fold(th, t) : 0);
    trouserLegs(c, 'main', end, (_k, th, t) => off(th, t), 0.008, finer(leg, knee, 26, 0.14), c.torn);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      legLines(c, 'ink', tube, sgn, off, end, { stack: false });
      // the knee patch: its stitching above and below the knee, on the front
      if (!c.ragged) for (const d of [-0.085, 0.075]) strokes(c, 'ink', tube, (th, t) => off(th, t) + 0.0005, [[knee + d / L, knee + d / L, FRONT - 1.1, FRONT + 1.1]], { taper: false, width: 0.0012, n: 12 });
      strokes(c, 'ink', tube, (th, t) => off(th, t) + 0.0005, [[end - 0.025 / L, end - 0.025 / L, 0, TAU]], { taper: false, width: 0.0012, n: 16 });
    });
    band(c, 'main', 'torso', top - 0.03 / TL, top + 0.002 / TL, B, 0.003);
    for (const s of [1, -1]) piping(c, 'main', 'torso', (f) => [top - (0.016 + 0.07 * f) / TL, FRONT + s * (0.04 + 0.06 * f)], B + 0.004, 0.0028, 5, 5);
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(giEnd(c))],
});

registerPart({
  id: 'singlet',
  slot: 'top',
  ...filed('modern scifi'),
  label: 'Running vest',
  about: 'A light vest cut away from the shoulders, with a panel of a second colour down each side and a blank bib across the chest: a race, a training run, a hot day.',
  walks: ['performer', 'townsfolk', 'traveller'],
  tags: ['lowneck', 'fitted'],
  channels: { main: { label: 'Fabric', color: '#e8b23a', kind: 'knit' }, panel: { label: 'Side panels', color: '#27457a', kind: 'knit' }, trim: { label: 'Binding', color: '#1d3359' }, bib: { label: 'Bib', color: '#f1efe8', kind: 'cloth' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top;
    const line = strapLine(c, 0.14, 0.07, 0.04), hem = t.m('hips', 0.03);
    // light cloth that hangs off the chest and stands a little clear at the hem
    const fit: Fit = (_th, tt) => O + 0.0045 * (1 - smoothstep(t.m('belt', 0.0), t.m('belt', 0.09), tt));
    bodice(c, 'main', hem, line, (_k, th, tt) => fit(th, tt));
    for (const a of [TAU, Math.PI]) c.loft('panel', 'torso', { from: () => hem + 0.004 / L, to: (th) => Math.min(line(th - 0.07), line(th), line(th + 0.07)) - 0.012 / L, theta: [a - 0.36, a + 0.36], offset: (_k, th, tt) => fit(th, tt) + 0.0009, rows: 20, cols: 16 }); // (under the binding, however steep that is)
    collarTrim(c, 'trim', line, O, 0.011);
    band(c, 'trim', 'torso', hem, hem + 0.012 / L, O + 0.005, 0.002);
    // the bib: a blank sheet with two bars where a number would be, gone when the vest is torn
    const b0 = t.m('ribs', 0.005), b1 = t.m('chest', 0.0);
    if (!c.torn) {
      c.loft('bib', 'torso', { from: () => b0, to: () => b1, theta: [FRONT - 0.5, FRONT + 0.5], offset: (_k, th, tt) => fit(th, tt) + 0.0018, rows: 8, cols: 14, lipStart: 0.001, lipEnd: 0.001 });
      for (const k of [0.36, 0.64]) strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0026, [[b0 + (b1 - b0) * k, b0 + (b1 - b0) * k, FRONT - 0.3, FRONT + 0.3]], { taper: false, width: 0.0035, n: 10 });
    }
    bodyLines(c, 'ink', fit, hem + 0.012 / L, { armpit: false, seam: line(0) - 0.012 / L });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('chest', -0.03))],
});

const runEnd = (c: Parameters<typeof seat>[0]) => c.t.legL.m('hip', TRUNK + 0.05);
registerPart({
  id: 'runshorts',
  slot: 'bottom',
  ...filed('modern scifi'),
  label: 'Running shorts',
  about: 'Very short light shorts, loose at the hem and cut up at the outside of each leg, bound in a second colour: a track, a road, a beach.',
  walks: ['performer', 'townsfolk', 'traveller'],
  tags: ['trousers', 'short'],
  channels: { main: { label: 'Fabric', color: '#27457a' }, trim: { label: 'Binding & waistband', color: '#e8b23a' }, ink: INK },
  build(c) {
    const B = LAYER.bottom, leg = c.t.legL, L = leg.length;
    const top = seat(c, 'main', B);
    const end = runEnd(c);
    const off = (_th: number, t: number) => B + 0.012 * (t / end) ** 2;
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), o = outer(sgn);
      // the notch at the side that lets the thigh through
      const cut = (th: number) => end - (0.05 / L) * near(th, o, 0.5);
      c.loft('main', tube, { from: 0, to: cut, offset: (_k, th, t) => off(th, t), lipEnd: 0.005, rows: 14 });
      piping(c, 'trim', tube, (k) => [cut(k * TAU) - 0.004 / L, k * TAU], (th, t) => off(th, t) + 0.0012, 0.003, 32, 4);
      if (!c.ragged) strokes(c, 'ink', tube, (th, t) => off(th, t) + 0.0006, [[leg.m('hip', 0.03), end - 0.06 / L, o, o]], { taper: false, width: 0.0013, n: 8 });
    });
    band(c, 'trim', 'torso', top - 0.03, top + 0.002, B, 0.0035);
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('hip', TRUNK))],
});

registerPart({
  id: 'hoopvest',
  slot: 'top',
  ...filed('modern scifi'),
  label: 'Court vest',
  about: 'A loose sleeveless vest for the court, cut deep under the arms and long over the hips, with a broad band of a second colour across the chest, a stripe down each side and thick binding at the neck and the armholes: a team, a street game, a summer.',
  walks: ['performer', 'townsfolk', 'traveller', 'rogue'],
  tags: ['lowneck', 'ease'],
  channels: { main: { label: 'Mesh', color: '#7a2f8a', kind: 'knit' }, panel: { label: 'Chest band & side stripes', color: '#f1c232', kind: 'knit' }, trim: { label: 'Binding', color: '#f1efe8', kind: 'knit' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top + 0.001;
    const line = strapLine(c, 0.15, 0.065, 0.03, 0.85), hem = t.m('hips', 0.005);
    // heavy mesh that hangs straight from the chest, clear of the waist, and swings out a little at the hem
    const fit: Fit = (th, tt) => O + 0.009 * (1 - smoothstep(t.m('belt', 0.02), t.m('ribs', 0.03), tt)) * (0.75 + 0.25 * Math.sin(th * 4 + 0.6)) + 0.003 * (1 - smoothstep(hem, t.m('belt', 0), tt));
    bodice(c, 'main', hem, line, (_k, th, tt) => fit(th, tt));
    for (const a of [TAU, Math.PI]) c.loft('panel', 'torso', { from: () => hem + 0.004 / L, to: (th) => line(th) - 0.016 / L, theta: [a - 0.16, a + 0.16], offset: (_k, th, tt) => fit(th, tt) + 0.0009, rows: 20, cols: 6 });
    // the band across the chest (not round the back, where a name would go; torn off with the rest of the front)
    const b0 = t.m('ribs', 0.03), b1 = b0 + 0.075 / L;
    if (!c.torn) {
      c.loft('panel', 'torso', { from: () => b0, to: () => b1, theta: [FRONT - 0.95, FRONT + 0.95], offset: (_k, th, tt) => fit(th, tt) + 0.0011, rows: 6, cols: 22 });
      for (const y of [b0, b1]) strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0016, [[y, y, FRONT - 0.95, FRONT + 0.95]], { taper: false, width: 0.0012, n: 20 });
    }
    collarTrim(c, 'trim', line, O + 0.0005, 0.017);
    band(c, 'trim', 'torso', hem, hem + 0.016 / L, O + 0.0045, 0.0022);
    bodyLines(c, 'ink', fit, hem + 0.016 / L, { armpit: false });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.005), c.t.torso.m('chest', -0.03))],
});

const hoopEnd = (c: Parameters<typeof seat>[0]) => c.t.legL.m('knee', -0.035);
registerPart({
  id: 'hoopshorts',
  slot: 'bottom',
  ...filed('modern scifi'),
  label: 'Court shorts',
  about: 'Long baggy shorts to the top of the knee on a broad drawn waistband, a panel of a second colour down the outside of each leg and binding round the hems: under the court vest, or with a tee on a hot day.',
  walks: ['performer', 'townsfolk', 'traveller', 'rogue'],
  tags: ['trousers', 'short'],
  channels: { main: { label: 'Mesh', color: '#7a2f8a', kind: 'knit' }, panel: { label: 'Side panels', color: '#f1c232', kind: 'knit' }, trim: { label: 'Waistband & binding', color: '#f1efe8', kind: 'knit' }, ink: INK },
  build(c) {
    const B = LAYER.bottom + 0.001, leg = c.t.legL, L = leg.length, TL = c.t.torso.length;
    const top = seat(c, 'main', B);
    const end = hoopEnd(c);
    // wide legs that stand well off the thigh and hang in a few deep folds
    const off = (th: number, t: number) => B + 0.02 * (t / end) ** 1.5 + 0.005 * smoothstep(0.3, 1, t / end) * Math.sin(th * 3 + 0.8);
    trouserLegs(c, 'main', end, (_k, th, t) => off(th, t), 0.009, 30, c.torn);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), o = outer(sgn);
      c.loft('panel', tube, { from: leg.m('hip', 0.02), to: end - 0.012 / L, theta: [o - 0.42, o + 0.42], offset: (_k, th, t) => off(th, t) + 0.001, rows: 18, cols: 8 });
      for (const s of [-1, 1]) strokes(c, 'ink', tube, (th, t) => off(th, t) + 0.0015, [[leg.m('hip', 0.02), end - 0.012 / L, o + s * 0.42, o + s * 0.42]], { taper: false, width: 0.0012, n: 10 });
      if (!c.ragged) band(c, 'trim', tube, end - 0.014 / L, end, 0, 0.0015, { offset: (_k, th, t) => off(th, t) + 0.0012, steps: 2 });
      legLines(c, 'ink', tube, sgn, off, end, { stack: false });
    });
    band(c, 'trim', 'torso', top - 0.04 / TL, top + 0.002 / TL, B, 0.004);
    for (const s of [1, -1]) piping(c, 'trim', 'torso', (f) => [top - (0.03 + 0.07 * f) / TL, FRONT + s * (0.03 + 0.05 * f)], B + 0.005, 0.0024, 5, 5);
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(hoopEnd(c))],
});

const tightsEnd = (c: Parameters<typeof seat>[0]) => c.t.legL.m('ankle', -0.015);
registerPart({
  id: 'tights',
  slot: 'bottom',
  ...filed('steam machine europe | modern scifi'),
  label: 'Tights & trunks',
  about: 'Skin-tight tights to the ankle with short trunks of another colour over them and a broad belt: a strongman, a wrestler, an acrobat, somebody with a cape and a cause.',
  walks: ['performer', 'guard', 'rogue'],
  tags: ['trousers'],
  channels: { main: { label: 'Trunks', color: '#7a2f3a', kind: 'knit' }, tights: { label: 'Tights', color: '#d9cfb8', kind: 'knit' }, band: { label: 'Belt', color: '#2a1c12', kind: 'leather' }, ink: INK },
  build(c) {
    const U = LAYER.under, leg = c.t.legL, knee = leg.m('knee');
    const ankle = tightsEnd(c);
    seat(c, 'tights', U, 0.0);
    trouserLegs(c, 'tights', ankle, U, 0.003, finer(leg, knee, 26, 0.14), c.torn);
    const top = seat(c, 'main', U + 0.003, 0.0);
    trouserLegs(c, 'main', leg.m('hip', TRUNK - 0.03), U + 0.003, 0.004);
    band(c, 'band', 'torso', top - 0.05, top + 0.004, U + 0.004, 0.0045);
    for (const d of [-0.046, 0.0]) strokes(c, 'ink', 'torso', () => U + 0.0092, [[top + d, top + d, 0, TAU]], { taper: false, width: 0.0012, n: 40 });
    c.sides((side, sgn) => legLines(c, 'ink', c.tube('leg', side), sgn, () => U + 0.0006, ankle, { stack: false }));
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt')), ...legCover(tightsEnd(c))],
});

registerPart({
  id: 'stockings',
  slot: 'bottom',
  ...filed('steam machine europe | modern wasteland'),
  label: 'Striped stockings',
  about: 'Hooped stockings to the top of the leg under short gathered drawers with a ribbon at each hem: a witch under her ragged dress, a circus girl, a doll, a pirate\'s cabin boy.',
  walks: ['performer', 'rogue', 'townsfolk'],
  tags: ['trousers'],
  channels: { main: { label: 'Stockings', color: '#e2ddcf', kind: 'stripe' }, under: { label: 'Drawers', color: '#e9e3d4', kind: 'cloth' }, band: { label: 'Ribbons', color: '#7a2f3a', kind: 'cloth' }, ink: INK },
  build(c) {
    const U = LAYER.under, leg = c.t.legL, knee = leg.m('knee'), hem = leg.m('hip', TRUNK + 0.03);
    const ankle = tightsEnd(c);
    seat(c, 'main', U, 0.0);
    trouserLegs(c, 'main', ankle, U, 0.003, finer(leg, knee, 26, 0.14), c.torn);
    // the drawers: gathered, so they stand off the leg and pucker above the ribbon
    const puff = (k: number, th: number) => U + 0.004 + 0.006 * Math.sin(Math.PI * Math.min(1, k * 1.1)) * (0.75 + 0.25 * Math.sin(th * 9));
    seat(c, 'under', U + 0.004, 0.0);
    trouserLegs(c, 'under', hem, puff, 0.005);
    c.sides((side) => band(c, 'band', c.tube('leg', side), hem - 0.016 / leg.length, hem + 0.002 / leg.length, U + 0.0045, 0.003));
    c.sides((side, sgn) => legLines(c, 'ink', c.tube('leg', side), sgn, () => U + 0.0006, ankle, { stack: false }));
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt')), ...legCover(tightsEnd(c))],
});

const WETSUIT = {
  main: { label: 'Neoprene', color: '#1d2228', kind: 'plastic' },
  panel: { label: 'Panels', color: '#2f6f9a', kind: 'plastic' },
  trim: { label: 'Seals & knee pads', color: '#101215', kind: 'plastic' },
  metal: { label: 'Zip', color: '#a9adb3', kind: 'metal' },
  ink: INK,
} as const;

registerPart({
  id: 'wetsuit',
  slot: 'top',
  ...filed('modern'),
  label: 'Wetsuit',
  about: 'The top of a full wetsuit, close as a skin: a chevron and the flanks in a second colour, the forearms too, a stand collar, and a zip down the spine with a long cord to pull it up by. A surfer, a diver, a lifeboat crew. Wear the wetsuit legs with it.',
  walks: ['performer', 'traveller', 'labourer'],
  tags: ['fitted', 'sleeves', 'onepiece'],
  channels: WETSUIT,
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top;
    const fit: Fit = () => O;
    const hem = t.m('hips', 0.012), neck: Line = () => t.m('neckBase', -0.004);
    bodice(c, 'main', hem, neck, O);
    // the flanks, and a chevron across the chest that runs into them
    const pit = t.m('chest', 0.02);
    for (const side of [0, Math.PI]) c.loft('panel', 'torso', { from: () => hem + 0.006 / L, to: () => pit, theta: [side - 0.42, side + 0.42], offset: O + 0.0012, rows: 16, cols: 8, lipStart: 0.001, lipEnd: 0.001 });
    const vee = (th: number) => t.m('chest', -0.005) - (0.05 / L) * near(th, FRONT, 1.0);
    if (!c.torn) c.loft('panel', 'torso', { from: vee, to: (th) => vee(th) + 0.034 / L, theta: [FRONT - 1.16, FRONT + 1.16], offset: O + 0.0012, rows: 2, cols: 24, lipStart: 0.001, lipEnd: 0.001 });
    c.loft('trim', 'torso', { from: t.m('neckBase', -0.02), to: t.m('neckBase', 0.024), steps: 5, cols: 24, lipEnd: 0.003, offset: (k) => lerp(O + 0.001, 0.006, k) });
    // the zip down the spine and its cord, which hangs to the small of the back
    const z0 = t.m('waist', 0.0), z1 = t.m('neckBase', -0.022);
    piping(c, 'metal', 'torso', (f) => [lerp(z0, z1, f), BACK], O + 0.0006, 0.0028, 16, 4);
    strokes(c, 'ink', 'torso', O + 0.0007, [[z0, z1, BACK - 0.05, BACK - 0.04], [z0, z1, BACK + 0.05, BACK + 0.04]], { taper: false, width: 0.0013, n: 12 });
    if (!c.ragged) piping(c, 'trim', 'torso', (f) => [lerp(z1 - 0.005 / L, z0 + 0.03 / L, f), BACK + 0.09 + 0.03 * Math.sin(f * 3)], O + 0.0022, (f) => (f > 0.86 ? 0.0055 : 0.0022), 10, 5);
    // seams: round each shoulder to the armpit, and across the small of the back
    for (const s of [1, -1]) strokes(c, 'ink', 'torso', O + 0.0007, [[t.m('neckBase', -0.03), pit, FRONT + s * 0.35, FRONT + s * 1.05], [t.m('neckBase', -0.03), pit, BACK - s * 0.4, BACK - s * 1.05]], { taper: false, width: 0.0015, n: 12 });
    bodyLines(c, 'ink', fit, hem, { front: 0, armpit: false });
    const wrist = arm.m('wrist', -0.004), sl = fitted(c, O, { tight: 0.001, slack: 0.002, folds: 0.0015 });
    fittedSleeves(c, 'main', wrist, sl, { ink: 'ink', neck });
    c.sides((side) => {
      const tube = c.tube('arm', side), e = arm.m('elbow', 0.03);
      c.loft('panel', tube, { from: e, to: wrist - 0.03 / AL, rows: 10, offset: (_k, th, tt) => sl(th, tt) + 0.001 });
      strokes(c, 'ink', tube, (th, tt) => sl(th, tt) + 0.0016, [[e, e, 0, TAU]], { taper: false, width: 0.0014, n: 14 });
    });
    if (!c.ragged) cuffs(c, 'trim', wrist, sl(0, wrist) + 0.0004, 0.03, 0.002);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.012), c.t.torso.m('neckBase', -0.02)), ...armCover(c.t.armL.m('wrist', -0.004))],
});

registerPart({
  id: 'wetsuit',
  slot: 'bottom',
  ...filed('modern'),
  label: 'Wetsuit legs',
  about: 'The legs of the wetsuit: close to the ankle, the colour of the flanks carried down the outside of the thigh, a ribbed pad over each knee and a seal at each ankle.',
  walks: ['performer', 'traveller', 'labourer'],
  tags: ['trousers', 'onepiece', 'fitted'],
  channels: WETSUIT,
  build(c) {
    const leg = c.t.legL, L = leg.length, U = LAYER.bottom;
    seat(c, 'main', U);
    const end = leg.m('ankle', -0.02), knee = leg.m('knee', 0.01), rows = finer(leg, knee, 26, 0.14);
    const fit: Fit = () => U + 0.0004;
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), o = outer(sgn);
      c.loft('main', tube, { from: 0, to: end, offset: U + 0.0004, lipEnd: 0.004, rows });
      c.loft('panel', tube, { from: leg.m('hip', 0.03), to: leg.m('knee', -0.1), theta: [o - 0.5, o + 0.5], cols: 6, rows: 12, offset: U + 0.0015, lipEnd: 0.001 });
      legLines(c, 'ink', tube, sgn, fit, end, { knee: false });
      // the pad over the knee, ribbed across
      if (!c.torn || sgn > 0) {
        patch(c, 'trim', tube, leg.m('knee', -0.07), leg.m('knee', 0.065), FRONT - 0.8, FRONT + 0.8, U + 0.0008, 0.0035, 8);
        strokes(c, 'ink', tube, U + 0.0046, [-0.035, -0.005, 0.03].map((d): [number, number, number, number] => [leg.m('knee', d), leg.m('knee', d), FRONT - 0.5, FRONT + 0.5]), { taper: false, width: 0.0014, n: 8 });
      }
      if (!c.ragged) band(c, 'trim', tube, end - 0.03 / L, end + 0.002 / L, U + 0.0008, 0.002);
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.02))],
});

const CYCLE = {
  main: { label: 'Fabric', color: '#c2302c', kind: 'knit' },
  panel: { label: 'Side panels', color: '#1f2328', kind: 'knit' },
  trim: { label: 'Grippers, collar & zip', color: '#f1efe8', kind: 'knit' },
  ink: INK,
} as const;
const cycleEnd = (c: Parameters<typeof seat>[0]) => c.t.legL.m('knee', -0.075);

registerPart({
  id: 'cyclejersey',
  slot: 'top',
  ...filed('modern scifi'),
  label: 'Cycling jersey',
  about: 'A skin-tight jersey with a short zipped collar, a zip down the whole front, dark panels down the sides, a band of colour across the chest, sleeves to just above the elbow that end in grippers, and three pockets across the small of the back. A road rider, a courier, a club run on a Sunday morning.',
  walks: ['traveller', 'performer', 'townsfolk'],
  tags: ['halfsleeves'],
  channels: { ...CYCLE, stripe: { label: 'Chest band', color: '#f1efe8', kind: 'knit' } },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.top;
    const fit: Fit = () => O + 0.0008;
    const neck: Line = (th) => t.m('neckBase', 0.0 - 0.008 * near(th, FRONT, 0.6));
    const hem = t.m('hips', 0.0);
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    for (const s of [1, -1]) bodice(c, 'panel', hem + 0.004 / L, () => t.m('chest', 0.03), (_k, a, tt) => fit(a, tt) + 0.0012, [FRONT + s * 1.57 - 0.32, FRONT + s * 1.57 + 0.32], 30, 8);
    // the band across the chest and the back, between the panels (worn off a torn jersey)
    if (!c.torn) for (const mid of [FRONT, BACK]) bodice(c, 'stripe', t.m('chest', -0.012), () => t.m('chest', 0.03), (_k, a, tt) => fit(a, tt) + 0.0013, [mid - 1.23, mid + 1.23], 6, 24);
    band(c, 'trim', 'torso', hem, hem + 0.02 / L, O + 0.0018, 0.002);
    collarTrim(c, 'trim', neck, O + 0.0015, 0.026);
    // the zip, its puller at the throat
    strokes(c, 'ink', 'torso', O + 0.0026, [[hem + 0.02 / L, neck(FRONT) + 0.002 / L, FRONT, FRONT]], { taper: false, width: 0.0016, n: 16 });
    rivets(c, 'trim', 'torso', neck(FRONT) - 0.03 / L, [FRONT], O + 0.003, 0.006);
    // three pockets across the back: an elastic top edge and two seams (the elastic gone slack on a ragged one)
    const p1 = t.m('waist', 0.0);
    if (!c.ragged) piping(c, 'trim', 'torso', (f) => [p1, BACK - 0.72 + 1.44 * f], O + 0.0024, 0.0028, 14, 4);
    strokes(c, 'ink', 'torso', O + 0.0024, [[hem + 0.025 / L, p1 - 0.004 / L, BACK - 0.24, BACK - 0.24], [hem + 0.025 / L, p1 - 0.004 / L, BACK + 0.24, BACK + 0.24], [p1 - 0.006 / L, p1 - 0.006 / L, BACK - 0.72, BACK + 0.72]], { taper: false, width: 0.0013, n: 10 });
    bodyLines(c, 'ink', fit, hem, { front: 0 });
    const end = arm.m('elbow', -0.055);
    const sl = fitted(c, O, { tight: 0.002, slack: 0.002 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    cuffs(c, 'trim', end, sl(0, end) + 0.0006, 0.024, 0.0022);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.0), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('elbow', -0.055))],
});

registerPart({
  id: 'cycleshorts',
  slot: 'bottom',
  ...filed('modern scifi'),
  label: 'Cycling shorts',
  about: 'Skin-tight shorts to just above the knee with a panel of another colour down the outside of each leg and a gripper band at each end: worn with the jersey, or under anything at all by whoever rides far.',
  walks: ['traveller', 'performer', 'townsfolk'],
  tags: ['trousers', 'short'],
  channels: { ...CYCLE, main: { ...CYCLE.main, color: '#1f2328' }, panel: { ...CYCLE.panel, color: '#c2302c' } },
  build(c) {
    const U = LAYER.under + 0.001, leg = c.t.legL, LL = leg.length, end = cycleEnd(c);
    const top = seat(c, 'main', U, 0.0);
    trouserLegs(c, 'main', end, U, 0.003);
    band(c, 'trim', 'torso', top - 0.028, top + 0.004, U + 0.0012, 0.002);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), o = outer(sgn);
      c.loft('panel', tube, { from: leg.m('hip', 0.05), to: end - 0.02 / LL, theta: [o - 0.42, o + 0.42], rows: 14, cols: 6, offset: U + 0.0012 });
      if (!c.ragged) band(c, 'trim', tube, end - 0.024 / LL, end + 0.001 / LL, U + 0.0014, 0.002);
      legLines(c, 'ink', tube, sgn, () => U + 0.0006, end, { stack: false });
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt')), ...legCover(cycleEnd(c))],
});

registerPart({
  id: 'cyclehelmet',
  slot: 'hat',
  ...filed('modern scifi'),
  label: 'Cycling helmet',
  about: 'A light helmet of five thick ribs that run from the brow to a point behind the head, open between them to let the air through, with a stripe round its rim and straps that meet under the chin.',
  walks: ['traveller', 'performer', 'townsfolk'],
  channels: { main: { label: 'Shell', color: '#f1efe8', kind: 'plastic' }, vent: { label: 'Vents & liner', color: '#1f2226', kind: 'plastic' }, trim: { label: 'Stripe', color: '#c2302c', kind: 'plastic' }, strap: { label: 'Straps', color: '#26272b', kind: 'cloth' } },
  hat: { hair: 'tuck', line: 0.72 },
  build(c) {
    c.whole();
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), up = new Vector3(1, 0, 0);
    // lower behind than at the brow
    const low = (th: number) => line - 0.03 - 0.07 * near(th, BACK, 1.3);
    const g = gapOf(c, line - 0.1) + 0.006 * hs;
    dome(c, 'vent', low, g, undefined, 36, 16);
    const t0 = line - 0.015, t1 = line - 0.09, G = g + 0.004 * hs;
    sweep(c.m('main'), overTop(c, t0, t1, G), (): [number, number] => [0.021 * hs, 0.012 * hs], hd, { cols: 6, up, caps: true });
    for (const s of [1, -1]) for (const a of [27, 54]) {
      const pts = [...meridian(c, FRONT - s * a * DEG, t0, 0.93, G, 6), ...meridian(c, BACK + s * a * DEG, 0.93, t1, G, 6)];
      sweep(c.m('main'), pts, (): [number, number] => [(a > 30 ? 0.016 : 0.019) * hs, 0.011 * hs], hd, { cols: 6, up, caps: true });
    }
    piping(c, 'main', 'head', (f) => [low(f * TAU) + 0.004, f * TAU], g + 0.002 * hs, 0.0075 * hs, 40, 5);
    if (!c.ragged) piping(c, 'trim', 'head', (f) => [low(f * TAU) + 0.03, FRONT + 0.5 + (TAU - 1.0) * f], g + 0.0045 * hs, 0.004 * hs, 36, 4);
    // the straps: down before the ears and under the chin (a torn helmet has lost them)
    if (!c.torn) piping(c, 'strap', 'head', (f) => [lerp(low(FRONT + 1.3) + 0.01, 0.03, Math.sin(Math.PI * f)), FRONT + lerp(-75, 75, f) * DEG], 0.003 * hs, 0.0022, 16, 3);
  },
});

registerPart({
  id: 'climbhelmet',
  slot: 'hat',
  ...filed('modern scifi'),
  label: 'Climbing helmet',
  about: 'A climber\'s helmet: a smooth round shell that comes low behind, a rib over the crown, three vents a side, four clips for a head lamp and straps that fork round the ears to a buckle under the chin.',
  walks: ['traveller', 'labourer', 'performer'],
  channels: { main: { label: 'Shell', color: '#d9532c', kind: 'plastic' }, vent: { label: 'Vents & clips', color: '#1f2226', kind: 'plastic' }, strap: { label: 'Straps', color: '#26272b', kind: 'cloth' } },
  hat: { hair: 'tuck', line: 0.72 },
  build(c) {
    c.whole();
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), up = new Vector3(1, 0, 0);
    const low = (th: number) => line - 0.035 - 0.06 * near(th, BACK, 1.3);
    const g = gapOf(c, line - 0.1) + 0.011 * hs;
    dome(c, 'main', low, g, undefined, 36, 16);
    piping(c, 'main', 'head', (f) => [low(f * TAU) + 0.004, f * TAU], g + 0.001 * hs, 0.0065 * hs, 40, 5);
    sweep(c.m('main'), overTop(c, line - 0.03, line - 0.08, g + 0.001 * hs), (): [number, number] => [0.017 * hs, 0.006 * hs], hd, { cols: 6, up, caps: true });
    // vents: three dark slots a side, along the way the shell runs; the lamp clips at the four corners
    for (const s of [1, -1]) for (const [i, a] of [38, 62, 86].entries()) {
      if (c.torn && s > 0 && i === 1) continue;
      sweep(c.m('vent'), meridian(c, FRONT - s * a * DEG, lerp(0.84, 0.8, i / 2), lerp(0.93, 0.9, i / 2), g + 0.0012 * hs, 4), (): [number, number] => [0.0052 * hs, 0.0018 * hs], hd, { cols: 4, up, caps: true });
    }
    for (const a of [38, 142, 218, 322]) sweep(c.m('vent'), meridian(c, a * DEG, line - 0.02, line - 0.005, g + 0.002 * hs, 2), (): [number, number] => [0.006 * hs, 0.003 * hs], hd, { cols: 4, up, caps: true });
    if (!c.torn) for (const d of [-75, 75]) piping(c, 'strap', 'head', (f) => [lerp(low(FRONT + 1.3) + 0.01, 0.03, Math.sin((Math.PI * f) / 2)), FRONT + lerp(d, 0, f) * DEG], 0.003 * hs, 0.0022, 9, 3);
  },
});

registerPart({
  id: 'climbharness',
  slot: 'harness',
  ...filed('modern scifi wasteland'),
  label: 'Climbing harness',
  about: 'A sit harness of webbing: a padded belt high on the hips, a loop round each thigh, a belay loop in front that joins them, two gear loops with a pair of karabiners, and a chalk bag behind.',
  walks: ['traveller', 'labourer', 'performer'],
  channels: { main: { label: 'Webbing', color: '#2f3a55' }, trim: { label: 'Belay & gear loops', color: '#d9532c' }, metal: { label: 'Buckles & karabiners', color: '#b9bec4', kind: 'metal' }, bag: { label: 'Chalk bag', color: '#6a4a8a' } },
  build(c) {
    const torso = c.t.torso, leg = c.t.legL, wg = waistGap(c), lg = legGap(c) + 0.001;
    const tb = torso.tOf(c.d.hipY + 0.09), hw = 0.027 / torso.length, hips = skinAt(torso, tb);
    const belt = (th: number, off = 0, dt = 0) => on(torso, tb + dt, th, wg(th, tb + dt) + 0.007 + off);
    strap(c, 'main', torso, tb - hw, tb + hw, (th, t) => wg(th, t) + 0.002, 0.006);
    const b = belt(FRONT + 0.3);
    wireBuckle(c.m('metal'), b.p, b.n, new Vector3(0, 1, 0), 0.016, 0.012, hips, 0.0022);
    // a loop round each thigh, buckled outside, hung from the belt behind by a thin strap
    const tl = leg.m('hip', 0.105);
    const fronts: Vector3[] = [];
    c.sides((side) => {
      const sgn = side === 'L' ? 1 : -1, tube = c.tube('leg', side), sk = skinAt(tube, tl);
      strap(c, 'main', tube, tl - 0.022 / leg.length, tl + 0.022 / leg.length, lg, 0.005);
      const k = on(tube, tl, sgn > 0 ? 10 * DEG : 170 * DEG, lg + 0.005);
      wireBuckle(c.m('metal'), k.p, k.n, new Vector3(1, 0, 0), 0.011, 0.014, sk, 0.002);
      const f = on(tube, tl, 90 * DEG - sgn * 0.5, lg + 0.004), r = on(tube, tl, 270 * DEG, lg + 0.004);
      fronts.push(f.p);
      const up = belt(BACK - sgn * 0.5, -0.003, -hw);
      if (!c.torn || sgn > 0) sweep(c.m('main'), [r.p, r.p.clone().lerp(up.p, 0.5).addScaledVector(up.n, 0.012), up.p], () => [0.002, 0.006], (_q, v) => (v < 0.5 ? sk : hips), { cols: 4, up: up.n });
    });
    // the belay loop: from the belt down the front to a bridge between the two leg loops
    const top = belt(FRONT, 0.002), low = fronts[0].clone().add(fronts[1]).multiplyScalar(0.5).addScaledVector(top.n, 0.012);
    sweep(c.m('main'), [fronts[0], low, fronts[1]], () => [0.003, 0.009], hips, { cols: 4, up: top.n });
    sweep(c.m('trim'), [top.p.clone().addScaledVector(top.n, 0.002), top.p.clone().lerp(low, 0.5).addScaledVector(top.n, 0.012), low.clone().addScaledVector(top.n, 0.004)], () => [0.0045, 0.012], hips, { cols: 5, up: top.n, caps: true });
    // a gear loop each side, sagging under the belt, a karabiner or two clipped on it
    for (const s of [1, -1]) {
      const a = FRONT + s * 0.95, z = FRONT + s * 1.9, pts = [0, 0.25, 0.5, 0.75, 1].map((f) => belt(lerp(a, z, f), 0.004, -hw - (0.045 / torso.length) * Math.sin(Math.PI * f)).p);
      sweep(c.m('trim'), pts, 0.0042, hips, { cols: 5 });
      for (const f of s > 0 || c.ragged ? [0.5] : [0.35, 0.65]) {
        const q = belt(lerp(a, z, f), 0.01, -hw - (0.045 / torso.length) * Math.sin(Math.PI * f) - 0.03 / torso.length);
        ringOn(c.m('metal'), q, 0.03, 0.0035, hips, 0.55);
      }
    }
    if (!c.torn) {
      const q = belt(BACK + 0.25, 0.03, -hw - 0.06 / torso.length);
      slab(c.m('bag'), q, new Vector3(0, 1, 0), 0.1, 0.13, 0.07, hips, { square: 0.45, taper: -0.2 });
      sweep(c.m('trim'), [-1, 1].map((s) => q.p.clone().addScaledVector(q.n, 0.02).add(new Vector3(s * 0.05, 0.062, 0))), 0.005, hips, { cols: 4, caps: true });
    }
  },
});

/** How far off the ice the sole of a skate is. */
const SKATE = 0.05;
const skateSpec = (c: Ctx): B.BootSpec => ({ off: 0.0085, top: Math.min(0.13, c.d.legL * 0.34), sole: 0.012 + SKATE, margin: 0.004, lift: SKATE, toe: 'round', throat: 0.022, fit: B.SHAFT, shaftOff: () => B.SHAFT + 0.004, crisp: 0.24 });
const skiSpec = (c: Parameters<typeof seat>[0]): B.BootSpec => ({
  off: 0.014,
  top: Math.min(0.24, c.d.legL * 0.56),
  sole: 0.03,
  margin: 0.01,
  lift: 0.002,
  toe: 'cap',
  throat: 0.02,
  shaftOff: (k) => B.SHAFT + 0.007 + 0.003 * (1 - k),
  crisp: 0.16,
});
/** The two boots, shell and cuff; `more` is told of each, for what is under it. */
function hardBoots(c: Ctx, s: B.BootSpec, more?: (sh: B.Shoe, side: 'L' | 'R', sgn: number) => void): void {
  c.sides((side, sgn) => {
    const sh = B.shoe(c, side, sgn, s), { leg } = sh;
    B.upper(sh, 'main', 19);
    B.sole(sh, 'sole');
    B.shaft(sh, 'main', 0, { cols: 14 });
    // the cuff: a second shell over the shaft from the ankle up, and the liner standing out of it
    B.shaftBand(sh, 'cuff', 0.045, s.top - 0.004, 0.003, 0.002, { steps: 8 });
    B.shaftBand(sh, 'liner', s.top - 0.01, s.top + 0.022, -0.002, 0.007, { steps: 5 });
    // a buckle: a strap a third of the way round and a lever plate on the outside
    const plate = (p: Vector3, n: Vector3, sk: ReturnType<typeof skinAt>) => {
      box(c.m('metal'), facing(p, n, [1, 1, 1]), [0.034, 0.015, 0.006], sk);
    };
    const P = new Vector3(), N = new Vector3();
    for (const [i, h] of [0.085, s.top * 0.62].entries()) {
      // (a torn boot has lost its top buckle)
      if (c.torn && i === 1 && sgn > 0) continue;
      B.shaftSeam(sh, 'strap', (f) => [h, sh.ang(lerp(-60, 70, f) * DEG)], 0.0052, 0.004, 10);
      const t = leg.m('ankle', -h);
      plate(B.onShaft(sh, t, sh.ang(25 * DEG), 0.0075, P, N).clone(), N, skinAt(leg, t));
    }
    // the broad strap round the top
    B.shaftBand(sh, 'strap', s.top - 0.045, s.top - 0.014, 0.0052, 0.0016, { steps: 4 });
    // two more across the foot
    for (const [i, z] of [0.08, 0.118].entries()) {
      if (c.ragged && i === 1 && sgn < 0) continue;
      B.seam(sh, 'strap', (f) => [sh.fz(z), sh.ang(lerp(20, 150, f) * DEG)], 0.002, 0.004, 8);
      B.onUpper(sh, sh.fz(z), sh.ang(42 * DEG), 0.0045, P, N);
      box(c.m('metal'), facing(P.clone(), N, [1, 1, 1], Math.PI / 2), [0.03, 0.014, 0.006], skinAt(sh.foot, sh.fz(z)));
    }
    more?.(sh, side, sgn);
  });
}

registerPart({
  id: 'skiboots',
  slot: 'boots',
  ...filed('modern scifi'),
  label: 'Ski boots',
  about: 'Hard plastic shells to the middle of the shin over a padded liner, shut with buckles across the foot and the cuff and a broad strap at the top, on a flat sole with a ledge at toe and heel for a binding; skiers, mountain troops, and the walk they give a body.',
  walks: ['traveller', 'performer', 'guard'],
  tags: ['tall'],
  channels: {
    main: { label: 'Shell', color: '#d8dade', kind: 'plastic' },
    cuff: { label: 'Cuff', color: '#c2352e', kind: 'plastic' },
    liner: { label: 'Liner', color: '#22252b', kind: 'felt' },
    strap: { label: 'Straps', color: '#1b1d22', kind: 'plastic' },
    metal: { label: 'Buckles', color: '#b9bdc2', kind: 'metal' },
    sole: { label: 'Sole', color: '#17181b', kind: 'rubber' },
  },
  build: (c) => hardBoots(c, skiSpec(c)),
  covers: (c) => B.bootCovers(c, skiSpec(c)),
});

/** The same boots standing on something: the sole so far up. */
const raised = (c: Ctx, up: number): B.BootSpec => ({ ...skiSpec(c), sole: 0.022 + up, lift: up });
registerPart({
  id: 'skis',
  slot: 'boots',
  ...filed('modern scifi'),
  label: 'Skis',
  about: 'A pair of skis with the boots in their bindings: 1.65 m of ski under each foot, a little waisted, the tips turned up. They go where the foot goes: for a clip that keeps the feet flat (`Ski`, `Idle`), not for a walk.',
  walks: ['traveller', 'performer'],
  tags: ['tall'],
  channels: {
    main: { label: 'Shell', color: '#2b2f36', kind: 'plastic' },
    cuff: { label: 'Cuff', color: '#d8dade', kind: 'plastic' },
    liner: { label: 'Liner', color: '#22252b', kind: 'felt' },
    strap: { label: 'Straps', color: '#1b1d22', kind: 'plastic' },
    metal: { label: 'Buckles & edges', color: '#b9bdc2', kind: 'metal' },
    sole: { label: 'Sole', color: '#17181b', kind: 'rubber' },
    ski: { label: 'Skis', color: '#c2352e', kind: 'plastic' },
    bind: { label: 'Bindings', color: '#3a3e45', kind: 'plastic' },
  },
  build(c) {
    hardBoots(c, raised(c, 0.02), (sh, side) => {
      const sk = c.rigid(B.sideBone(side, 'Foot')), a = sh.foot.ring(0.2).c.clone(), dir = sh.foot.ring(0.6).c.clone().sub(a).setY(0).normalize(), out = new Vector3(dir.z, 0, -dir.x), k = sh.ft, up = new Vector3(0, 1, 0);
      const at = (z: number, y: number) => a.clone().setY(y).addScaledVector(dir, z * k);
      // (the middle of the boot is over the narrowest of it)
      const line: [number, number, number][] = [[-0.7, 0.012, 0.043], [-0.68, 0.0095, 0.048], [-0.4, 0.0095, 0.043], [0.05, 0.0105, 0.036], [0.5, 0.0095, 0.045], [0.72, 0.011, 0.052], [0.82, 0.03, 0.05], [0.89, 0.062, 0.04], [0.93, 0.09, 0.018]];
      sweep(c.m('ski'), line.map(([z, y]) => at(z, y)), (f): [number, number] => { const g = f * (line.length - 1), i = Math.min(Math.floor(g), line.length - 2); return [lerp(0.0075, 0.005, f), lerp(line[i][2], line[i + 1][2], g - i)]; }, sk, { cols: 8, up, caps: true });
      for (const [z, l] of [[0.2 * 0.9, 0.07], [-0.085, 0.09]]) box(c.m('bind'), new Matrix4().makeBasis(out, up, dir).setPosition(at(z, 0.024)), [0.058, 0.026, l], sk);
      for (const w of [1, -1]) sweep(c.m('metal'), [-0.6, -0.2, 0.25, 0.68].map((z, i) => at(z, 0.0045).addScaledVector(out, w * [0.047, 0.04, 0.04, 0.05][i])), 0.0035, sk, { cols: 4, caps: true });
    });
  },
  covers: (c) => B.bootCovers(c, raised(c, 0.02)),
});
/** How far off the snow the sole of a boot on a snowshoe is. */
const SNOWSHOE = 0.026;
const snowSpec = (c: Ctx): B.BootSpec => ({ off: 0.0125, top: Math.min(0.23, c.d.legL * 0.52), sole: 0.013 + SNOWSHOE, margin: 0.003, lift: SNOWSHOE, toe: 'round', throat: 0.02, fit: B.SHAFT, shaftOff: (k) => B.SHAFT + 0.007 + 0.004 * k, crisp: 0.3 });
registerPart({
  id: 'snowshoes',
  slot: 'boots',
  ...filed('prehistoric ancient medieval-modern norse americas steppe frontier'),
  label: 'Snowshoes',
  about: 'Soft hide boots with a fur top, laced to a pair of snowshoes: a hoop of bent ash 58 cm long and 17 wide under each, its front turned up, webbed with rawhide between two cross bars and drawn together to a short tail. They are bound by the toes alone, as the real ones are, so that in a walk the heel lifts off them and they stay flat on the snow.',
  walks: ['traveller', 'labourer', 'guard'],
  tags: ['tall'],
  channels: {
    main: { label: 'Hide', color: '#8a6642', kind: 'leather' },
    fur: { label: 'Fur', color: '#d9ccb2', kind: 'fur' },
    trim: { label: 'Thongs', color: '#5a3d26', kind: 'leather' },
    sole: { label: 'Sole', color: '#4a3524', kind: 'leather' },
    wood: { label: 'Ash', color: '#b98d58', kind: 'plastic' },
    web: { label: 'Rawhide', color: '#efe3c2', kind: 'leather' },
  },
  build(c) {
    const s = snowSpec(c);
    c.sides((side, sgn) => {
      const sh = B.shoe(c, side, sgn, s), sk = c.rigid(B.sideBone(side, 'Toes')), k = sh.ft, up = new Vector3(0, 1, 0);
      const a = sh.foot.ring(0.2).c.clone(), dir = sh.foot.ring(0.6).c.clone().sub(a).setY(0).normalize().lerp(new Vector3(0, 0, 1), 0.7).normalize(), out = new Vector3(dir.z, 0, -dir.x);
      B.upper(sh, 'main', 20);
      B.sole(sh, 'sole');
      B.shaft(sh, 'main', 0, { cols: 16 });
      // the fur turned down over the top, a thong wound round the shaft and one across the instep
      B.shaftBand(sh, 'fur', s.top - 0.05, s.top + 0.012, 0.003, 0.0085, { steps: 5 });
      for (const e of [1, -1]) B.shaftSeam(sh, 'trim', (f) => [lerp(0.03, s.top - 0.055, f), e * f * 2.4 * Math.PI + Math.PI / 2], 0.001, 0.0032, 26);
      B.seam(sh, 'trim', (f) => [sh.fz(0.07), lerp(8, 172, f) * DEG], 0.001, 0.0034, 9);
      // the frame: a hoop with its front turned up and its ends brought together behind; a little to the outside, so that one clears the other
      const at = (x: number, z: number, y = 0) => a.clone().setY(0.0085 + y).addScaledVector(dir, z * k).addScaledVector(out, x + sgn * 0.012);
      const half: [number, number, number][] = [[0, 0.345, 0.062], [0.042, 0.33, 0.05], [0.072, 0.28, 0.022], [0.084, 0.2, 0.004], [0.086, 0.08, 0], [0.08, -0.03, 0], [0.058, -0.12, 0], [0.026, -0.175, 0], [0.008, -0.2, 0.001], [0.0065, -0.235, 0.002]];
      const hoop = [...half.slice(1).reverse().map(([x, z, y]) => at(-x, z, y)), ...half.map(([x, z, y]) => at(x, z, y))];
      if (c.torn && sgn < 0) hoop.splice(0, 1);
      sweep(c.m('wood'), hoop, (): [number, number] => [0.012, 0.0068], sk, { cols: 6, up, caps: true });
      const wide = (z: number) => { for (let i = 1; i < half.length; i++) if (z >= half[i][1]) { const f = (z - half[i][1]) / (half[i - 1][1] - half[i][1]); return [lerp(half[i][0], half[i - 1][0], f), lerp(half[i][2], half[i - 1][2], f)]; } return [0.006, 0]; };
      const line = (ch: string, x0: number, z0: number, x1: number, z1: number, r: number) => { const y0 = wide(z0)[1], y1 = wide(z1)[1]; sweep(c.m(ch), [at(x0, z0, y0), at((x0 + x1) / 2, (z0 + z1) / 2, (y0 + y1) / 2 - 0.002), at(x1, z1, y1)], (): [number, number] => [0.0016, r], sk, { cols: 4, up }); };
      for (const z of [0.2, -0.035]) { const w = wide(z)[0]; sweep(c.m('wood'), [at(-w, z, 0.002), at(w, z, 0.002)], (): [number, number] => [0.0045, 0.0095], sk, { cols: 5, up }); }
      // the webbing: slanting both ways between the bars, finer before and behind them
      for (const [z0, z1, n] of [[0.315, 0.21, 2], [0.19, -0.025, 4], [-0.045, -0.165, 2]] as const) for (let i = 0; i < n; i++) for (const e of [1, -1]) {
        if (c.ragged && (i * 3 + (e > 0 ? 1 : 0)) % 4 === 1) continue;
        const p = lerp(z0, z1, i / n), q = lerp(z0, z1, (i + 1.35) / n), g = Math.max(z1, q); line('web', -e * wide(p)[0], p, e * wide(g)[0], g, 0.0036);
      }
      // the thong over the toes that binds it, and its ends tied down on either side
      for (const e of [1, -1]) sweep(c.m('trim'), [at(e * 0.056, 0.115, 0.002), at(e * 0.05, 0.118, 0.026)], (): [number, number] => [0.0024, 0.0062], sk, { cols: 4 });
      B.seam(sh, 'trim', (f) => [sh.fz(0.125), lerp(4, 176, f) * DEG], 0.0014, 0.0052, 9);
    });
  },
  covers: (c) => B.bootCovers(c, snowSpec(c)),
});
registerPart({
  id: 'iceskates',
  slot: 'boots',
  ...filed('modern scifi'),
  label: 'Ice skates',
  about: 'A pair of skates: hard laced boots to over the ankle on two posts and a steel blade the length of the foot, its toe rounded up. `Skate`.',
  walks: ['traveller', 'performer'],
  tags: ['tall'],
  channels: {
    main: { label: 'Leather', color: '#22252b', kind: 'leather' },
    trim: { label: 'Laces', color: '#e8e6df' },
    sole: { label: 'Sole', color: '#3a2a20', kind: 'leather' },
    metal: { label: 'Blade', color: '#c3cad0', kind: 'metal' },
  },
  build(c) {
    const s = skateSpec(c);
    c.sides((side, sgn) => {
      const sh = B.shoe(c, side, sgn, s), sk = c.rigid(B.sideBone(side, 'Foot')), a = sh.foot.ring(0.2).c.clone(), dir = sh.foot.ring(0.6).c.clone().sub(a).setY(0).normalize(), k = sh.ft, up = new Vector3(0, 1, 0), out = new Vector3(dir.z, 0, -dir.x);
      B.upper(sh, 'main', 19);
      B.sole(sh, 'sole');
      B.shaft(sh, 'main', 0, { cols: 14 });
      B.shaftBand(sh, 'main', s.top - 0.02, s.top + 0.004, 0.003, 0.003, { steps: 4 });
      B.lacing(c, 'trim', null, B.laceRows(sh, 0.112 * sh.ft, s.top - 0.012, 0.016, 0.02), { r: 0.0021, lift: 0.0036, bow: 0.02 });
      const at = (z: number, y: number) => a.clone().setY(y).addScaledVector(dir, z * k);
      sweep(c.m('metal'), ([[-0.1, 0.014], [-0.085, 0.0118], [0.0, 0.0112], [0.14, 0.0118], [0.178, 0.018], [0.196, 0.03]] as const).map(([z, y]) => at(z, y)), (): [number, number] => [0.011, 0.0042], sk, { cols: 6, up, caps: true });
      for (const [z, l] of [[-0.045, 0.05], [0.11, 0.055]]) box(c.m('metal'), new Matrix4().makeBasis(out, up, dir).setPosition(at(z, SKATE * 0.58)), [0.012, SKATE * 0.9, l * k], sk);
    });
  },
  covers: (c) => B.bootCovers(c, skateSpec(c)),
});

registerPart({
  id: 'divemask',
  slot: 'glasses',
  ...filed('modern scifi'),
  label: 'Diving mask',
  about: 'A diver\'s mask: two flat panes in a deep rubber skirt that covers the nose, a broad strap round the back of the head, and a snorkel up the left side from a mouthpiece that hangs by the jaw.',
  walks: ['traveller', 'labourer', 'performer'],
  channels: { main: { label: 'Skirt & strap', color: '#1d2126', kind: 'rubber' }, frame: { label: 'Frame', color: '#e0b33a', kind: 'plastic' }, lens: { label: 'Panes', color: '#9fd0dc', kind: 'glass', opacity: 0.3 }, snorkel: { label: 'Snorkel', color: '#e0b33a', kind: 'plastic' } },
  build(c) {
    const f = G.fit(c, { wrap: 10, tilt: 2, out: 0.008 });
    const hs = f.hs, head = c.t.head, hd = c.rigid('Head');
    const shape: G.Shape = (phi) => G.superellipse(1.12, 0.98, 3.4)(phi);
    const tube = (channel: string, sgn: number, prof: [number, number][]) =>
      lathe(c.m(channel), prof.map(([r, y]) => [r, y * hs] as [number, number]), f.M(sgn), hd, {
        cols: 24,
        warp: (p, a) => {
          const k = shape(G.phiOf(sgn, a)) * f.W;
          p.x *= k;
          p.z *= k;
        },
      });
    for (const sgn of [1, -1]) {
      G.lens(c, f, sgn, shape, 'lens', 0.97, 0.001 * hs);
      tube('frame', sgn, [[1.1, -0.004], [1.1, 0.002], [1.05, 0.004], [0.97, 0.004], [0.95, 0.001]]);
      // the skirt: back from the frame to the face, flaring where it seals
      tube('main', sgn, [[1.0, -0.02], [1.24, -0.019], [1.27, -0.012], [1.16, -0.004], [1.1, -0.004]]);
    }
    // the pocket over the nose, between and under the panes
    const a = G.rimAt(f, 1, shape, 0.1 * f.W, 180, -0.006 * hs), b = G.rimAt(f, -1, shape, 0.1 * f.W, 180, -0.006 * hs);
    const mid = a.clone().lerp(b, 0.5);
    ball(c.m('main'), new Matrix4().makeScale(0.019 * hs, 0.026 * hs, 0.02 * hs).setPosition(mid.x, mid.y - 0.014 * hs, mid.z + 0.004 * hs), hd, { rows: 6, cols: 10 });
    // the strap: from the frame over the ears and round the back of the head, over any hair
    const te = head.m('eyes'), a0 = 56, top = G.earTopT(c);
    const centre = curve([[a0, te + 0.01], [86, Math.max(te + 0.04, top + 0.05)], [130, top + 0.07], [180, top + 0.06]]);
    const half = 0.04, off = (th: number, t: number) => Math.max(hairOffsetAt(c, t, th), 0) + 0.0018;
    c.loft('main', 'head', { from: (th) => centre(fromFront(th)) - half, to: (th) => centre(fromFront(th)) + half, steps: 3, cols: 40, theta: [G.FRONT + a0 * DEG, G.FRONT + (360 - a0) * DEG], offset: (k, th, t) => off(th, t) + 0.0014 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    for (const sgn of [1, -1]) {
      const th = G.FRONT - sgn * a0 * DEG, t = centre(a0);
      head.surf(t, th, G._p, G._n);
      const s = G._p.clone().addScaledVector(G._n, off(th, t) + 0.0006), cup = G.rimAt(f, sgn, shape, 0.22 * f.W, 0, -0.01 * hs);
      sweep(c.m('main'), [cup, cup.clone().lerp(s, 0.5), s, s.clone().add(new Vector3(0, 0, -0.004 * hs))], () => [half * 0.25 * hs, 0.0014 * hs], hd, { cols: 6, up: G.Y });
    }
    // the snorkel, held by the strap on the left: up past the ear to above the crown, down to a mouthpiece by the jaw
    if (!c.torn) {
      const at = (deg: number, t: number, out: number) => (head.surf(t, G.FRONT - deg * DEG, G._p, G._n), G._p.clone().addScaledVector(G._n, Math.max(hairOffsetAt(c, t, G.FRONT - deg * DEG), 0) + out * hs));
      sweep(c.m('snorkel'), [at(38, te - 0.2, 0.03), at(58, te - 0.17, 0.02), at(74, te - 0.02, 0.014), at(80, top + 0.08, 0.014), at(84, 0.93, 0.03), at(86, 1.0, 0.07)], 0.009 * hs, hd, { cols: 7, caps: true });
      ball(c.m('main'), new Matrix4().makeScale(0.014 * hs, 0.011 * hs, 0.014 * hs).setPosition(at(36, te - 0.2, 0.03)), hd, { rows: 5, cols: 8 });
    }
  },
});

const FINS: B.BootSpec = { off: 0.005, top: 0.03, sole: 0.006, margin: 0.002, toe: 'round', throat: 0.02, crisp: 0.3 };

registerPart({
  id: 'fins',
  slot: 'boots',
  ...filed('modern scifi'),
  label: 'Swim fins',
  about: 'A pair of rubber fins: a foot pocket closed over the toes and the heel, and a long stiff blade that widens to a square end, with a rail along each edge and two ribs down it (a corner bitten off one of a torn pair).',
  walks: ['traveller', 'labourer', 'performer'],
  channels: { main: { label: 'Foot pocket & rails', color: '#1d2126', kind: 'rubber' }, blade: { label: 'Blade', color: '#e0b33a', kind: 'rubber' } },
  build(c) {
    c.sides((side, sgn) => {
      const sh = B.shoe(c, side, sgn, FINS), { foot } = sh;
      B.upper(sh, 'main', 24);
      B.sole(sh, 'main');
      B.shaft(sh, 'main');
      // the blade runs on from the toes the way the foot points, flat on the ground
      const tip = foot.ring(0.99).c.clone(), mid = foot.ring(0.5).c.clone();
      sh.warp(tip);
      sh.warp(mid);
      const dir = tip.clone().sub(mid).setY(0).normalize(), out = new Vector3(dir.z, 0, -dir.x), tb = c.rigid(B.sideBone(side, 'Toes'));
      const LEN = 0.4, y = FINS.sole + 0.012, short = c.torn && sgn > 0 ? 0.82 : 1;
      const at = (k: number, w = 0, up = 0) => tip.clone().setY(y + up - 0.006 * k).addScaledVector(dir, -0.07 + (LEN + 0.07) * k * short).addScaledVector(out, w);
      const wide = (k: number) => 0.048 + 0.062 * Math.pow(k, 0.8);
      sweep(c.m('blade'), [0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => at(k)), (k): [number, number] => [0.0045, wide(k)], tb, { cols: 6, up: new Vector3(0, 1, 0), caps: true });
      for (const s of [1, -1]) {
        sweep(c.m('main'), [0, 0.25, 0.5, 0.75, 1].map((k) => at(k, s * wide(k), 0.002)), (k): [number, number] => [0.011 - 0.005 * k, 0.007], tb, { cols: 5, up: new Vector3(0, 1, 0), caps: true });
        sweep(c.m('main'), [0.2, 0.5, 0.85].map((k) => at(k, s * wide(k) * 0.4, 0.004)), 0.004, tb, { cols: 4, caps: true });
      }
    });
  },
  covers: (c) => B.bootCovers(c, FINS),
});
