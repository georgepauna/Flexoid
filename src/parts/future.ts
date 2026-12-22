import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { sweep } from '../core/builder';
import { clamp, DEG, lerp, noise1, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { Ctx, registerPart } from './types';
import { BACK, band, finer, FRONT, HIP_LENGTH, INK, LAYER, legCover, near, OWN_THIGH, overCloth, patch, piping, pleatLines, ridge, rivets, seat, seatCover, trouserLegs, skirt, skirtLines, SkirtOpts, strokes, torsoEase, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bodyLines, bustLines, collarTrim, edging, Fit, fitted, fittedSleeves, Line, neckline, strapLine, torsoCover, vneck } from './tops';
import { dome, gapOf, lineOf } from './hats';
import { onHead, overHair, stand } from './hair';
import { Gap } from './gear';
import { holes, noseClear } from './modern';
import { coatCovers, longCoat } from './casual';
import { onTorso, torsoSkin } from './back';
import { drape, drapeSheet } from './drape';
import { filed } from './worlds';


/**
 * More of the future, beside `scifi.ts`: what is worn on the bridge of a ship, in a boarding action, on a job
 * that must not be seen and on a street where the law carries a rifle. Hard plates over a dark under-suit, a few
 * lights, and seams where a body bends.
 */

const saw = (x: number) => x - Math.floor(x);
const GLOW = { label: 'Lights', color: '#45d6ff', kind: 'glow' } as const;
const UNDER = { label: 'Under-suit', color: '#23272e', kind: 'knit' as const };

registerPart({
  id: 'officertunic',
  slot: 'top',
  ...filed('scifi'),
  label: 'Officer\'s tunic',
  about: 'A close tunic that shuts to one side under a piped flap, with a high collar carrying rank pips, a yoke of a second colour across the shoulders, a lit badge on the breast and banded cuffs: an officer on the bridge of a ship or a station.',
  walks: ['gentry', 'guard', 'learned'],
  tags: ['ease', 'longsleeve'],
  channels: { main: { label: 'Tunic', color: '#2f4a6a' }, yoke: { label: 'Yoke & cuffs', color: '#1d2b3f' }, trim: { label: 'Piping & pips', color: '#d9c06a', kind: 'metal' }, glow: { ...GLOW, label: 'Badge' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.002, ease = torsoEase(c);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    const neck: Line = (th) => t.m('neckBase', 0.012 - 0.01 * near(th, FRONT, 0.3));
    const hem = t.m('hips', 0.015);
    c.loft('main', 'torso', { from: hem, to: neck, offset: (_k, th, tt) => fit(th, tt), lipStart: 0.007, lipEnd: 0.005, rows: 30 });
    // the yoke: over the shoulders and straight across the chest and the back
    const yk = t.m('chest', 0.075);
    c.loft('yoke', 'torso', { from: yk, to: neck, offset: (_k, th, tt) => fit(th, tt) + 0.0012, lipStart: 0.003, lipEnd: 0.005, rows: 10 });
    piping(c, 'trim', 'torso', (f) => [yk, f * TAU], (th, tt) => fit(th, tt) + 0.0012, 0.0022, 44, 4);
    // the flap: from the right of the collar down to the hem, piped
    const edge = FRONT - 0.3;
    ridge(c, 'trim', 'torso', hem + 0.004 / L, yk, edge, 0.03, (_k, th, tt) => fit(th, tt), 0.0026, 40);
    rivets(c, 'trim', 'torso', neck(FRONT) - 0.012 / L, c.ragged ? [FRONT + 0.5] : [FRONT + 0.5, FRONT + 0.66, FRONT - 0.5], O + 0.003, 0.0042);
    const bt = t.m('chest', 0.02);
    patch(c, 'yoke', 'torso', bt - 0.022 / L, bt + 0.022 / L, FRONT + 0.4, FRONT + 0.62, (_k, a, tt) => fit(a, tt), 0.0026, 3);
    if (!c.torn) strokes(c, 'glow', 'torso', (a, tt) => fit(a, tt) + 0.0032, [[bt, bt, FRONT + 0.44, FRONT + 0.58]], { taper: false, width: 0.008, n: 4 });
    bustLines(c, 'ink', fit);
    bodyLines(c, 'ink', fit, t.m('hips', 0.04), { front: 0.0 });
    band(c, 'yoke', 'torso', hem, hem + 0.03 / L, O + ease(0, hem) + 0.0006, 0.002);
    const end = arm.m('wrist', -0.008);
    const sl = fitted(c, O, { tight: 0.003, slack: 0.005 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', lip: 0.005, neck });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      band(c, 'yoke', tube, end - 0.05 / AL, end + 0.003 / AL, sl(0, end) + 0.0006, 0.003);
      for (let i = 0; i < (c.ragged ? 1 : 2); i++) band(c, 'trim', tube, end - (0.062 + i * 0.014) / AL, end - (0.056 + i * 0.014) / AL, sl(0, end) + 0.001, 0.0016);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.008))],
});

registerPart({
  id: 'marinearmor',
  slot: 'top',
  ...filed('scifi'),
  label: 'Marine armour',
  about: 'Heavy boarding armour: a breastplate in three lapped plates with a lit bar across it, a ridged gorget, broad shoulder plates, forearm guards and short thigh plates, all over a dark under-suit: a marine at an airlock, a guard who expects to be shot at.',
  walks: ['guard'],
  tags: ['armor', 'skirted', 'longsleeve', 'bulky'],
  channels: { main: { label: 'Plates', color: '#59664f', kind: 'metal' }, accent: { label: 'Edges & marks', color: '#e0b020', kind: 'plastic' }, under: UNDER, glow: { ...GLOW, label: 'Chest bar' }, ink: INK },
  build(c) {
    c.whole();
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.009;
    const neck = neckline(c, 0.0), waist = t.m('waist', -0.035), top = t.m('chest', 0.1);
    underBriefs(c, 'under');
    // belly, ribs, chest: each plate stands out over the one below; the chest swells
    const lap = (tt: number) => 0.005 * (1 - saw(((tt - waist) / (top - waist)) * 3)) + 0.008 * smoothstep(waist, top, tt) * (1 - smoothstep(top, top + 0.06 / L, tt));
    bodice(c, 'main', waist, neck, (_k, th, tt) => O + (tt < top + 0.06 / L ? lap(tt) * (0.5 + 0.5 * near(th, FRONT, 2.2)) : 0));
    for (let i = 1; i < 3; i++) { const tt = lerp(waist, top, i / 3); strokes(c, 'ink', 'torso', (_th, a) => O + lap(a) + 0.006, [[tt, tt, 0, TAU]], { taper: false, width: 0.002, n: 44 }); }
    strokes(c, 'glow', 'torso', (_th, a) => O + lap(a) + 0.0012, [[t.m('chest', 0.03), t.m('chest', 0.03), FRONT - 0.5, FRONT + 0.5]], { taper: false, width: 0.009, n: 10 });
    strokes(c, 'accent', 'torso', (_th, a) => O + lap(a) + 0.001, [[t.m('chest', 0.065), t.m('chest', 0.065), FRONT + 0.25, FRONT + 0.6], [waist + 0.03 / L, waist + 0.03 / L, FRONT - 0.5, FRONT - 0.2]], { taper: false, width: 0.006, n: 6 });
    // the gorget: a ridged ring that stands up round the neck
    c.loft('main', 'torso', { from: (th) => neck(th) - 0.03 / L, to: t.m('neckBase', 0.035), steps: 6, cols: 40, lipEnd: 0.006, offset: (k) => O - 0.002 + 0.01 * Math.sin(Math.PI * Math.min(1, k * 1.2)) });
    // thigh plates: five, short
    const shape = { top: t.sOf(waist), hem: c.d.hipY - 0.15, offset: O, flare: 0.1, pleats: 0, cols: 50, ...HIP_LENGTH, bloom: 0.004 };
    skirt(c, 'main', shape);
    skirt(c, 'accent', { ...shape, range: [0.9, 1], extra: 0.0016 });
    skirtLines(c, 'ink', shape, [0, 1, 2, 3, 4].map((i) => FRONT + 0.63 + (i * TAU) / 5), [0.02, 1]);
    band(c, 'under', 'torso', t.m('waist', -0.055), t.m('waist', -0.02), O + 0.003, 0.004);
    rivets(c, 'accent', 'torso', t.m('waist', -0.037), [FRONT], O + 0.008, 0.012);
    const end = arm.m('wrist', 0.01);
    const sl = fitted(c, LAYER.top, { tight: 0.003, slack: 0.004 });
    fittedSleeves(c, 'under', end, sl, { ink: 'ink', lip: 0.004, neck });
    c.sides((side) => {
      const tube = c.tube('arm', side), a0 = arm.m('shoulder', -0.02), a1 = arm.m('bicep', 0.02);
      // shoulder plate, two lames under it; a guard from the elbow to the wrist
      c.loft('main', tube, { from: a0, to: a1, theta: [-10 * DEG, 190 * DEG], rows: 10, cols: 14, lipStart: 0.005, lipEnd: 0.005, offset: (k) => O + 0.008 + 0.012 * Math.sin(Math.PI * Math.min(1, k * 1.3)) });
      c.loft('accent', tube, { from: lerp(a0, a1, 0.9), to: a1, theta: [-10 * DEG, 190 * DEG], steps: 2, cols: 14, offset: O + 0.0135 });
      const f0 = arm.m('elbow', 0.04), f1 = arm.m('wrist', -0.02);
      c.loft('main', tube, { from: f0, to: f1, rows: 8, lipStart: 0.004, lipEnd: 0.004, offset: (k, th) => sl(th, lerp(f0, f1, k)) + 0.006 + 0.004 * near(th, 90 * DEG, 1.4) });
      strokes(c, 'ink', tube, (th, tt) => sl(th, tt) + 0.0108, [[f0 + 0.02 / AL, f1 - 0.02 / AL, 90 * DEG, 90 * DEG]], { taper: false, width: 0.0018 });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.035), c.t.torso.m('collar', -0.05)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', 0.01))],
});

registerPart({
  id: 'marinehelmet',
  slot: 'hat',
  ...filed('scifi'),
  label: 'Marine helmet',
  about: 'A sealed helmet with a jutting face, a lit sight in the shape of a T, vents on the cheeks and a marked stripe before and behind the crown: worn with the marine armour, by whoever goes through the door first.',
  walks: ['guard'],
  channels: { main: { label: 'Shell', color: '#59664f', kind: 'metal' }, accent: { label: 'Crest & marks', color: '#e0b020', kind: 'plastic' }, glow: { ...GLOW, label: 'Sight' }, ink: { ...INK, label: 'Vents & seams' } },
  hat: { hair: 'hide', line: 0.7, hidesEars: true },
  build(c) {
    c.whole();
    const hs = c.d.hs;
    const line = lineOf(c);
    const g = gapOf(c, line - 0.03) + 0.01 * hs;
    // a round shell; the face pushed out into a muzzle below the eyes
    const off = (th: number, tt = 0.5) => g + 0.018 * hs * Math.pow(near(th, FRONT, 1.0), 1.5) + 0.014 * hs * Math.pow(near(th, FRONT, 0.7), 2) * (1 - smoothstep(0.3, 0.5, tt));
    dome(c, 'main', 0.0, (_k, th, tt) => off(th, tt), undefined, 40, 24);
    piping(c, 'main', 'head', (f) => [0.0, f * TAU], (th) => off(th, 0), 0.005 * hs, 40, 4);
    // the sight: a bar across the eyes and a stem down the middle of the face
    const eyes = 0.47;
    strokes(c, 'glow', 'head', (th, tt) => off(th, tt) + 0.0008, [[eyes, eyes, FRONT - 0.62, FRONT + 0.62], [eyes - 0.02, 0.2, FRONT, FRONT]], { taper: false, width: 0.011 * hs, n: 14 });
    strokes(c, 'ink', 'head', (th, tt) => off(th, tt) + 0.0005, [[eyes + 0.07, eyes + 0.07, FRONT - 0.9, FRONT + 0.9], [line + 0.02, line + 0.02, 0, TAU]], { taper: false, width: 0.0018, n: 30 });
    for (const s of [1, -1]) {
      const list: [number, number, number, number][] = [0, 1, 2].map((i) => [0.3 - i * 0.07, 0.27 - i * 0.07, FRONT + s * 0.55, FRONT + s * 0.95]);
      strokes(c, 'ink', 'head', (th, tt) => off(th, tt) + 0.0006, list, { taper: false, width: 0.005 * hs, n: 5 });
    }
    // the stripe: a flat ridge up the brow and one down the nape (they stop short of the crown, where a strip would pinch to a point)
    c.loft('accent', 'head', { from: line - 0.02, to: 0.9, theta: [FRONT - 0.13, FRONT + 0.13], rows: 8, cols: 3, offset: (_k, th, tt) => off(th, tt) + 0.005 * hs });
    c.loft('accent', 'head', { from: 0.3, to: 0.9, theta: [BACK - 0.13, BACK + 0.13], rows: 8, cols: 3, offset: (_k, th, tt) => off(th, tt) + 0.005 * hs });
  },
});

registerPart({
  id: 'stealthsuit',
  slot: 'top',
  ...filed('scifi'),
  label: 'Stealth suit',
  about: 'A skin-tight suit top of matt black weave, quilted in panels over the chest and shoulders, with a high neck and thin lines of light along the seams that go dark when it matters: an infiltrator, an assassin, a courier of things nobody carried.',
  walks: ['rogue', 'performer'],
  tags: ['fitted', 'longsleeve'],
  channels: { main: { label: 'Weave', color: '#1b1d22', kind: 'knit' }, panel: { label: 'Panels', color: '#2a2d35', kind: 'plastic' }, glow: { ...GLOW, color: '#7a5cff', label: 'Seam lights' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top;
    const fit: Fit = () => O;
    const neck: Line = () => t.m('neckBase', 0.022);
    const hem = t.m('hips', 0.02);
    c.loft('main', 'torso', { from: hem, to: neck, offset: O, lipStart: 0.004, lipEnd: 0.004, rows: 32 });
    // panels: a chest piece cut in a V, the ribs each side, a spine piece
    c.loft('panel', 'torso', { from: (th) => t.m('chest', -0.05 + 0.07 * (1 - near(th, FRONT, 1.1))), to: t.m('chest', 0.085), theta: [FRONT - 1.1, FRONT + 1.1], rows: 8, cols: 20, lipStart: 0.002, lipEnd: 0.002, offset: O + 0.002 });
    for (const s of [1, -1]) c.loft('panel', 'torso', { from: t.m('waist', -0.02), to: t.m('chest', -0.06), theta: [FRONT + s * 0.95 - 0.33, FRONT + s * 0.95 + 0.33], rows: 6, cols: 6, lipStart: 0.002, lipEnd: 0.002, offset: O + 0.002 });
    c.loft('panel', 'torso', { from: t.m('waist', 0.0), to: t.m('shoulder', -0.04), theta: [BACK - 0.3, BACK + 0.3], rows: 10, cols: 5, lipStart: 0.002, lipEnd: 0.002, offset: O + 0.002 });
    if (!c.torn) {
      const lights: [number, number, number, number][] = [];
      for (const s of [1, -1]) lights.push([t.m('waist', -0.03), t.m('chest', -0.05), FRONT + s * 0.45, FRONT + s * 0.6], [t.m('waist', 0.0), t.m('shoulder', -0.05), BACK + s * 0.38, BACK + s * 0.38]);
      strokes(c, 'glow', 'torso', O + 0.0012, lights, { taper: false, width: 0.0028, n: 12 });
    }
    bustLines(c, 'ink', fit);
    strokes(c, 'ink', 'torso', O + 0.0006, [[t.m('waist', -0.03), t.m('waist', -0.03), 0, TAU]], { taper: false, width: 0.0014, n: 40 });
    const end = arm.m('wrist', 0.012);
    const sl = fitted(c, O, { tight: 0.002, slack: 0.002 });
    fittedSleeves(c, 'main', end, sl, { lip: 0.003, neck });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      c.loft('panel', tube, { from: arm.m('shoulder', -0.01), to: arm.m('bicep', 0.0), theta: [0, 180 * DEG], rows: 6, cols: 10, lipEnd: 0.002, offset: (_k, th, tt) => sl(th, tt) + 0.002 });
      c.loft('panel', tube, { from: arm.m('elbow', 0.05), to: arm.m('wrist', -0.02), theta: [20 * DEG, 160 * DEG], rows: 6, cols: 8, lipStart: 0.002, lipEnd: 0.002, offset: (_k, th, tt) => sl(th, tt) + 0.002 });
      if (!c.ragged) strokes(c, 'glow', tube, (th, tt) => sl(th, tt) + 0.0032, [[arm.m('elbow', 0.07), arm.m('wrist', -0.04), 90 * DEG, 90 * DEG]], { taper: false, width: 0.0026 });
      void AL;
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('collar', -0.01)), ...armCover(c.t.armL.m('wrist', 0.012))],
});

registerPart({
  id: 'tacvest',
  slot: 'top',
  ...filed('modern scifi wasteland'),
  label: 'Cropped tactical vest',
  about: 'A short armoured vest that stops above the waist, with three pouches across the front, webbing on the back, a status light on the breast and a fitted shirt under it: private security, a street enforcer, a bounty hunter between jobs.',
  walks: ['guard', 'rogue', 'traveller', 'labourer'],
  tags: ['halfsleeves', 'padded'],
  channels: { main: { label: 'Vest', color: '#3a3f47', kind: 'leather' }, shirt: { label: 'Shirt', color: '#8a2f2f', kind: 'knit' }, strap: { label: 'Webbing & pouches', color: '#26292f' }, glow: { ...GLOW, label: 'Status light' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.top;
    const neck = neckline(c, 0.012);
    bodice(c, 'shirt', t.m('hips', 0.03), neck, O);
    const sl = fitted(c, O, { tight: 0.003, slack: 0.004 });
    fittedSleeves(c, 'shirt', arm.m('bicep', 0.03), sl, { ink: 'ink', lip: 0.004, neck });
    // the vest: from just above the waist up to two broad straps over the shoulders
    const V = O + 0.008, crop = t.m('waist', 0.02), line = strapLine(c, 0.09, 0.07, 0.04);
    bodice(c, 'main', crop, line, V);
    piping(c, 'strap', 'torso', (f) => [crop + 0.004 / L, f * TAU], V + 0.0006, 0.0034, 44, 4);
    edging(c, 'strap', line, V + 0.0006, 0.003);
    const n = c.torn ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const th = FRONT + (i - 1) * 0.5, p0 = crop + 0.012 / L, p1 = crop + 0.085 / L;
      patch(c, 'strap', 'torso', p0, p1, th - 0.2, th + 0.2, () => V, 0.011, 4);
      strokes(c, 'ink', 'torso', V + 0.0116, [[p1 - 0.025 / L, p1 - 0.025 / L, th - 0.18, th + 0.18]], { taper: false, width: 0.0016, n: 5 });
    }
    const webs: [number, number, number, number][] = [0, 1, 2].map((i) => [crop + (0.03 + i * 0.045) / L, crop + (0.03 + i * 0.045) / L, BACK - 0.8, BACK + 0.8]);
    strokes(c, 'strap', 'torso', V + 0.0008, webs, { taper: false, width: 0.009, n: 12 });
    const bt = t.m('chest', 0.03);
    patch(c, 'strap', 'torso', bt - 0.016 / L, bt + 0.016 / L, FRONT + 0.35, FRONT + 0.65, () => V, 0.003, 3);
    if (!c.ragged) strokes(c, 'glow', 'torso', V + 0.0036, [[bt, bt, FRONT + 0.42, FRONT + 0.58]], { taper: false, width: 0.007, n: 4 });
    bodyLines(c, 'ink', () => O, t.m('hips', 0.05), { front: 0.0 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.04), c.t.torso.m('collar', -0.085)), ...armCover(c.t.armL.m('bicep', 0.03))],
});

registerPart({
  id: 'labtunic',
  slot: 'top',
  ...filed('scifi'),
  label: 'Researcher\'s tunic',
  about: 'A long pale tunic to the middle of the thigh that shuts down one side under a seam of light, with a round stand collar, a pocket of instruments on the sleeve and a lit tag on the breast: a researcher, a ship\'s doctor, a keeper of an archive.',
  walks: ['learned', 'gentry'],
  tags: ['outer', 'skirted', 'longsleeve'],
  channels: { main: { label: 'Tunic', color: '#dfe6ea' }, trim: { label: 'Collar, cuffs & pocket', color: '#7fa3b8' }, glow: { ...GLOW, label: 'Seam & tag' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.006;
    const fit: Fit = () => O;
    const neck: Line = (th) => t.m('neckBase', 0.012 - 0.008 * near(th, FRONT, 0.3)), waist = t.m('waist', -0.03);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    c.loft('trim', 'torso', { from: (th) => neck(th) - 0.008 / L, to: (th) => neck(th) + 0.026 / L, steps: 4, lipEnd: 0.004, offset: (k) => O - 0.001 - 0.004 * k });
    const shape = { top: t.sOf(waist), hem: c.d.hipY - 0.3, offset: O, flare: 0.06, pleats: 0, cols: 48, ...HIP_LENGTH, bloom: 0.004 };
    skirt(c, 'main', shape);
    if (!c.ragged) skirt(c, 'trim', { ...shape, range: [0.93, 1], extra: 0.0014, lip: 0 });
    // the closing: off to the wearer's right, from the collar to the hem; it glows unless the cell is dead
    const edge = FRONT - 0.34, top = neck(edge) - 0.008 / L;
    ridge(c, 'main', 'torso', waist, top, edge, 0.035, () => O, 0.0022, 30);
    skirt(c, 'main', { ...shape, theta: [edge - 0.035, edge + 0.035], range: [0, 0.99], extra: 0.0022, lip: 0, cols: 2 });
    if (!c.torn) {
      strokes(c, 'glow', 'torso', O + 0.0036, [[waist, top, edge, edge]], { taper: false, width: 0.008, n: 20 });
      skirt(c, 'glow', { ...shape, theta: [edge - 0.014, edge + 0.014], range: [0, 0.6], extra: 0.0036, lip: 0, cols: 1 });
    }
    const bt = t.m('chest', 0.02);
    patch(c, 'trim', 'torso', bt - 0.022 / L, bt + 0.022 / L, FRONT + 0.3, FRONT + 0.75, () => O, 0.0022, 3);
    strokes(c, 'glow', 'torso', O + 0.003, [[bt, bt, FRONT + 0.38, FRONT + 0.67]], { taper: false, width: 0.012, n: 4 });
    bustLines(c, 'ink', fit);
    bodyLines(c, 'ink', fit, waist + 0.02 / L, { front: 0.0 });
    skirtLines(c, 'ink', shape, [BACK, FRONT + 1.5, FRONT - 1.5], [0.15, 0.92]);
    const end = arm.m('wrist', -0.008);
    const sl = fitted(c, O - 0.003, { tight: 0.003, slack: 0.006, folds: 0.003 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', lip: 0.005, neck });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      band(c, 'trim', tube, end - 0.04 / AL, end + 0.003 / AL, sl(0, end) + 0.0006, 0.0028);
      // the pocket on the left sleeve, three styli in it
      if (sgn > 0) {
        const p0 = arm.m('bicep', -0.03), p1 = arm.m('bicep', 0.04);
        patch(c, 'trim', tube, p0, p1, 60 * DEG, 120 * DEG, (_k, th, tt) => sl(th, tt) + 0.001, 0.003, 4);
        for (let i = 0; i < (c.ragged ? 1 : 3); i++) strokes(c, i === 1 ? 'glow' : 'ink', tube, (th, tt) => sl(th, tt) + 0.0046, [[p0 - 0.012 / AL, p0 + 0.03 / AL, (75 + i * 15) * DEG, (75 + i * 15) * DEG]], { taper: false, width: 0.003, n: 4 });
      }
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.03)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.008))],
});

registerPart({
  id: 'envoyrobe',
  slot: 'top',
  ...filed('scifi'),
  label: 'Envoy\'s robe',
  about: 'A robe of state to the ankle under a long stole of a second colour that hangs before and behind, with a high open collar standing behind the head, a lit clasp at the throat and deep banded sleeves: an envoy between worlds, a councillor, the speaker of a house.',
  walks: ['gentry', 'learned'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Robe', color: '#3a2f52' }, stole: { label: 'Stole & collar', color: '#c9b37a' }, trim: { label: 'Bands', color: '#8a7a4a', kind: 'metal' }, glow: { ...GLOW, label: 'Clasp', color: '#ffd27a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.004;
    const fit: Fit = () => O;
    const neck = neckline(c, 0.01), waist = t.m('waist', -0.03);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    const shape = { top: t.sOf(waist), hem: 0.07, offset: O, flare: 0.2, pleats: 6, pleatDepth: 0.026, cols: 48, rows: 16, clear: 0.034, seat: 0.09, bloom: 0.005, ...OWN_THIGH };
    skirt(c, 'main', shape);
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.2, 0.92]);
    if (!c.ragged) skirt(c, 'trim', { ...shape, range: [14.6 / 16, 15.2 / 16], extra: 0.0016, lip: 0 });
    // the stole: on the skirt's own columns and as long as it is, so that it folds as the robe does
    const W = 0.36, SW = (3 * TAU) / shape.cols;
    for (const mid of [FRONT, BACK]) {
      bodice(c, 'stole', waist, neck, O + 0.003, [mid - W, mid + W], 20, 8);
      skirt(c, 'stole', { ...shape, theta: [mid - SW, mid + SW], range: [0, c.torn && mid === FRONT ? 0.6 : 0.9], extra: 0.005, lip: 0.004, cols: 6 });
      for (const s of [-1, 1]) strokes(c, 'trim', 'torso', O + 0.0062, [[waist, t.m('shoulder', -0.06), mid + s * (W - 0.03), mid + s * (W - 0.03)]], { taper: false, width: 0.004, n: 14 });
    }
    // the collar: a fan standing behind the head, open in front; the clasp where it closes
    c.loft('stole', 'torso', { from: (th) => neck(th) - 0.01 / L, to: (th) => t.m('neckBase', 0.03 + 0.085 * Math.pow(near(th, BACK, 1.5), 0.8)), theta: [FRONT + 0.55, FRONT + TAU - 0.55], steps: 7, cols: 30, lipEnd: 0.005, offset: (k, th) => O + 0.002 + 0.03 * k * k * near(th, BACK, 1.9) });
    rivets(c, 'glow', 'torso', neck(FRONT) - 0.014 / L, [FRONT], O + 0.006, c.torn ? 0.006 : 0.011);
    band(c, 'trim', 'torso', t.m('waist', -0.045), t.m('waist', -0.015), O + 0.0045, 0.003);
    bodyLines(c, 'ink', fit, waist + 0.02 / L, { front: 0 });
    // sleeves that open into a deep cuff, banded twice
    const end = arm.m('wrist', 0.0), el = arm.m('elbow');
    const bell: Fit = (th, tt) => { const k = smoothstep(el - 0.06 / AL, end, tt); return O - 0.002 + 0.012 * k + 0.045 * Math.pow(k, 1.6) * Math.pow(near(th, 270 * DEG, 1.5), 1.3); };
    fittedSleeves(c, 'main', end, bell, { neck, lip: 0.008 });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      for (const d of c.ragged ? [0.03] : [0.03, 0.06]) band(c, 'trim', tube, end - (d + 0.012) / AL, end - d / AL, 0, 0, { offset: (_k, th, tt) => bell(th, tt) + 0.0016, steps: 2 });
      strokes(c, 'ink', tube, bell, [[el + 0.02 / AL, end - 0.07 / AL, 240 * DEG, 252 * DEG]], { width: 0.003 });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.085)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', 0))],
});

registerPart({
  id: 'scoutarmor',
  slot: 'top',
  ...filed('scifi'),
  label: 'Scout armour',
  about: 'Light armour to move far and fast in: one moulded plate over the chest and one over the back joined by straps, a single guard on the left shoulder, a lit band on the collar and a dark under-suit with ribbed joints: a pathfinder, a courier under fire, a ranger of a new world.',
  walks: ['guard', 'traveller', 'rogue'],
  tags: ['armor', 'longsleeve'],
  channels: { main: { label: 'Plates', color: '#b8b09a', kind: 'plastic' }, accent: { label: 'Straps & marks', color: '#c2532f' }, under: UNDER, glow: GLOW, ink: INK },
  build(c) {
    c.whole();
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, U = LAYER.top, O = LAYER.top + 0.007;
    const neck: Line = (th) => t.m('neckBase', 0.014 - 0.008 * near(th, FRONT, 0.3));
    const hem = t.m('hips', 0.02);
    const fit: Fit = () => U;
    c.loft('under', 'torso', { from: hem, to: neck, offset: U, lipStart: 0.006, lipEnd: 0.004, rows: 30 });
    for (const d of [-0.03, 0, 0.03]) strokes(c, 'ink', 'torso', U + 0.0005, [[t.m('waist', d), t.m('waist', d), 0, TAU]], { taper: false, width: 0.0014, n: 40 });
    // the plates: chest and back, each a shield that stops short of the arms and the belly
    const p0 = t.m('waist', 0.03), p1 = t.m('chest', 0.085);
    for (const mid of [FRONT, BACK]) {
      const W = mid === FRONT ? 0.95 : 0.85;
      c.loft('main', 'torso', { from: (th) => p0 + (0.05 * Math.pow(Math.abs(th - mid) / W, 2)) / L, to: (th) => p1 - (0.03 * Math.pow(Math.abs(th - mid) / W, 2)) / L, theta: [mid - W, mid + W], rows: 12, cols: 20, lipStart: 0.005, lipEnd: 0.005, offset: (k, th) => O + 0.006 * Math.sin(Math.PI * Math.min(1, k * 1.1)) * near(th, mid, W * 1.4) });
      strokes(c, 'ink', 'torso', O + 0.0066, [[p0 + 0.03 / L, p1 - 0.02 / L, mid, mid]], { taper: false, width: 0.0016 });
      if (!(c.torn && mid === BACK)) strokes(c, 'accent', 'torso', O + 0.0062, [[t.m('chest', 0.03), t.m('chest', 0.03), mid + 0.25, mid + 0.6]], { taper: false, width: 0.007, n: 6 });
    }
    // straps over the shoulders and round the ribs hold the two together
    for (const s of [1, -1]) {
      for (const mid of [FRONT, BACK]) patch(c, 'accent', 'torso', p1 - 0.02 / L, t.m('collar', -0.004), mid + s * 0.46, mid + s * 0.7, () => U + 0.0008, 0.003, 6);
      patch(c, 'accent', 'torso', t.m('waist', 0.075), t.m('waist', 0.105), FRONT + s * 0.85, FRONT + s * (Math.PI - 0.75), () => U + 0.0008, 0.003, 3);
    }
    c.loft('under', 'torso', { from: (th) => neck(th) - 0.008 / L, to: t.m('neckBase', 0.04), steps: 4, lipEnd: 0.004, offset: (k) => U + 0.001 + 0.003 * Math.sin(Math.PI * k) });
    if (!c.torn) piping(c, 'glow', 'torso', (f) => [t.m('neckBase', 0.024), FRONT + 0.5 + (TAU - 1.0) * f], U + 0.0065, 0.0024, 30, 4);
    bustLines(c, 'ink', fit);
    const end = arm.m('wrist', 0.008);
    const sl = fitted(c, U, { tight: 0.003, slack: 0.003 });
    fittedSleeves(c, 'under', end, sl, { ink: 'ink', lip: 0.004, neck });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), el = arm.m('elbow');
      for (const d of [-0.02, 0, 0.02]) strokes(c, 'ink', tube, (th, tt) => sl(th, tt) + 0.0005, [[el + d / AL, el + d / AL, 0, TAU]], { taper: false, width: 0.0013, n: 14 });
      band(c, 'main', tube, end - 0.07 / AL, end - 0.01 / AL, sl(0, end) + 0.001, 0.004);
      if (sgn > 0) {
        const a0 = arm.m('shoulder', -0.02), a1 = arm.m('bicep', 0.0);
        c.loft('main', tube, { from: a0, to: a1, theta: [-10 * DEG, 190 * DEG], rows: 10, cols: 14, lipStart: 0.005, lipEnd: 0.005, offset: (k) => O + 0.004 + 0.009 * Math.sin(Math.PI * Math.min(1, k * 1.3)) });
        c.loft('accent', tube, { from: lerp(a0, a1, 0.88), to: a1, theta: [-10 * DEG, 190 * DEG], steps: 2, cols: 14, offset: O + 0.0092 });
      }
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', 0.008))],
});

registerPart({
  id: 'medicarmor',
  slot: 'top',
  ...filed('scifi'),
  label: "Medic's armour",
  about: 'White armour that is seen from far off: a moulded plate over the chest and one over the back with three narrow plates under each down to the belt, a round guard on each shoulder and one along each forearm, the left with a lit strip to read by. A broad band of colour runs down the left of the chest and round the right arm, and three sealed cells ride between the shoulder blades. A medic of the line, a rescue crew, a ship\'s surgeon sent down with the landing party.',
  walks: ['learned', 'guard'],
  tags: ['armor', 'longsleeve'],
  channels: { main: { label: 'Plates', color: '#e6e8e4', kind: 'plastic' }, accent: { label: 'Marks', color: '#2f9a8c' }, pack: { label: 'Cells', color: '#9aa3a8', kind: 'metal' }, under: UNDER, glow: GLOW, ink: INK },
  build(c) {
    c.whole();
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, U = LAYER.top, O = LAYER.top + 0.007;
    const neck: Line = (th) => t.m('neckBase', 0.014 - 0.008 * near(th, FRONT, 0.3));
    const hem = t.m('hips', 0.02);
    const fit: Fit = () => U;
    c.loft('under', 'torso', { from: hem, to: neck, offset: U, lipStart: 0.006, lipEnd: 0.004, rows: 30 });
    // chest and back: a plate each to under the arms, and three lames below it that slide over one another
    const w0 = t.m('waist', -0.012), c0 = t.m('chest', -0.07), c1 = t.m('collar', -0.035);
    const swell = (k: number, th: number, mid: number) => O + 0.007 * Math.sin(Math.PI * Math.min(1, k * 1.15)) * near(th, mid, 1.7);
    for (const mid of [FRONT, BACK]) {
      const W = 1.42, w = mid === FRONT ? 1.2 : 1.1;
      c.loft('main', 'torso', { from: c0, to: (th) => c1 - (0.04 * Math.pow(Math.abs(th - mid) / W, 2)) / L, theta: [mid - W, mid + W], rows: 12, cols: 22, lipStart: 0.006, lipEnd: 0.005, offset: (k, th) => swell(k, th, mid) });
      for (let i = 0; i < 3; i++) {
        if (c.torn && mid === FRONT && i === 0) continue;
        c.loft('main', 'torso', { from: lerp(w0, c0, i / 3), to: lerp(w0, c0, (i + 1) / 3) + 0.01 / L, theta: [mid - w, mid + w], steps: 4, cols: 16, lipStart: 0.004, lipEnd: 0.004, offset: (k) => O - 0.002 + 0.0045 * Math.sin(Math.PI * Math.min(1, k * 1.2)) + 0.0012 * i });
        strokes(c, 'ink', 'torso', O + 0.0036 + 0.0012 * i, [[lerp(w0, c0, (i + 1) / 3), lerp(w0, c0, (i + 1) / 3), mid - w + 0.06, mid + w - 0.06]], { taper: false, width: 0.0014, n: 20 });
      }
    }
    // the mark of the trade: a band down the left of the chest (scraped off a ragged suit), a light on the right
    if (!c.ragged) strokes(c, 'accent', 'torso', (th) => swell(0.5, th, FRONT) + 0.0008, [[c0 + 0.03 / L, c1 - 0.075 / L, FRONT + 0.42, FRONT + 0.42]], { taper: false, width: 0.024, n: 8 });
    if (!c.torn) patch(c, 'glow', 'torso', t.m('chest', 0.036), t.m('chest', 0.05), FRONT - 0.52, FRONT - 0.3, (_k, th) => swell(0.55, th, FRONT) + 0.0006, 0.0012, 2);
    strokes(c, 'ink', 'torso', (th) => swell(0.5, th, BACK) + 0.0006, [[c0 + 0.02 / L, c1 - 0.05 / L, BACK, BACK]], { taper: false, width: 0.0015 });
    c.loft('main', 'torso', { from: (th) => neck(th) - 0.01 / L, to: t.m('neckBase', 0.04), steps: 4, lipEnd: 0.004, offset: (k) => U + 0.0025 + 0.004 * Math.sin(Math.PI * k) });
    // three cells on the back, under a bar that holds them (one gone from a ragged suit)
    const sk = torsoSkin(c);
    for (const i of [-1, 0, 1]) {
      if (c.ragged && i === 1) continue;
      const a = onTorso(c, BACK + i * 0.34, c.d.chestY + 0.045, O + 0.026);
      ball(c.m('pack'), facing(a.p, a.n, [0.027, 0.072, 0.024]), sk, { rows: 8, cols: 10 });
    }
    patch(c, 'accent', 'torso', t.m('chest', 0.03), t.m('chest', 0.06), BACK - 0.52, BACK + 0.52, () => O + 0.04, 0.003, 3);
    bustLines(c, 'ink', fit);
    const end = arm.m('wrist', 0.008);
    const sl = fitted(c, U, { tight: 0.003, slack: 0.003 });
    fittedSleeves(c, 'under', end, sl, { ink: 'ink', lip: 0.004, neck });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), el = arm.m('elbow');
      for (const d of [-0.02, 0, 0.02]) strokes(c, 'ink', tube, (th, tt) => sl(th, tt) + 0.0005, [[el + d / AL, el + d / AL, 0, TAU]], { taper: false, width: 0.0013, n: 14 });
      const a0 = arm.m('shoulder', -0.02), a1 = arm.m('bicep', 0.0);
      c.loft('main', tube, { from: a0, to: a1, theta: [-10 * DEG, 190 * DEG], rows: 10, cols: 14, lipStart: 0.005, lipEnd: 0.005, offset: (k) => O + 0.004 + 0.009 * Math.sin(Math.PI * Math.min(1, k * 1.3)) });
      if (sgn < 0) band(c, 'accent', tube, a1 + 0.012 / AL, a1 + 0.045 / AL, sl(0, a1) + 0.0012, 0.003);
      // a guard along the outside of the forearm
      const f0 = el + 0.045 / AL, f1 = end - 0.02 / AL;
      c.loft('main', tube, { from: f0, to: f1, theta: [-5 * DEG, 185 * DEG], rows: 8, cols: 12, lipStart: 0.004, lipEnd: 0.004, offset: (k, th, tt) => sl(th, tt) + 0.003 + 0.005 * Math.sin(Math.PI * Math.min(1, k * 1.3)) });
      if (sgn > 0 && !c.torn) c.loft('glow', tube, { from: lerp(f0, f1, 0.3), to: lerp(f0, f1, 0.7), theta: [70 * DEG, 110 * DEG], steps: 2, cols: 3, offset: (_k, th, tt) => sl(th, tt) + 0.0092 });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', 0.008))],
});

registerPart({
  id: 'corpsuit',
  slot: 'top',
  ...filed('scifi'),
  label: 'Corporate suit',
  about: 'A dark jacket to the hip cut close, shut slantwise from the right of a tall stand collar to the left hip under a piped edge with three lit studs, the mark of the house on the breast: somebody on the forty-first floor, a negotiator, a clean kind of threat.',
  walks: ['gentry', 'learned', 'townsfolk'],
  tags: ['outer', 'skirted', 'longsleeve'],
  channels: { main: { label: 'Suit', color: '#22252b' }, trim: { label: 'Piping & mark', color: '#8d9399', kind: 'metal' }, glow: { ...GLOW, label: 'Studs' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.004;
    const neck: Line = (th) => t.m('neckBase', 0.006 - 0.006 * near(th, FRONT, 0.3));
    const { fit, shape, waist, sl } = longCoat(c, { length: 0.12, flare: 0.03, neck, O });
    // the collar: tall, open two fingers at the throat, piped along its top
    const cth = (f: number) => FRONT + 0.14 + (TAU - 0.28) * f, ctop = (th: number) => Math.min(1, neck(th) + 0.05 / L);
    c.loft('main', 'torso', { from: (th) => neck(th) - 0.008 / L, to: ctop, theta: [cth(0), cth(1)], steps: 5, cols: 30, lipEnd: 0.004, offset: (k) => O - 0.001 - 0.005 * k });
    if (!c.ragged) piping(c, 'trim', 'torso', (f) => [ctop(cth(f)), cth(f)], O - 0.0055, 0.0022, 30, 4);
    // the closing: slantwise over the chest and straight down the skirt from where it meets the waist
    const a0 = FRONT - 0.22, a1 = FRONT + 0.5, y0 = neck(a0) - 0.012 / L, at = (f: number): [number, number] => [lerp(y0, waist, f), lerp(a0, a1, f)];
    piping(c, 'trim', 'torso', at, O + 0.0006, 0.003, 24, 4);
    skirt(c, 'trim', { ...shape, theta: [a1 - 0.025, a1 + 0.025], range: [0, 0.98], extra: 0.002, lip: 0, cols: 1 });
    for (const f of c.torn ? [0.25] : [0.25, 0.5, 0.75]) rivets(c, 'glow', 'torso', at(f)[0], [at(f)[1] + 0.11], O + 0.004, 0.009);
    // a welt pocket either side, and the mark
    for (const s of [1, -1]) strokes(c, 'ink', 'torso', O + 0.001, [[waist + 0.034 / L, waist + 0.03 / L, FRONT + s * 0.78, FRONT + s * 1.18]], { taper: false, width: 0.002 });
    patch(c, 'trim', 'torso', t.m('chest', 0.03), t.m('chest', 0.052), FRONT + 0.52, FRONT + 0.74, () => O, 0.002, 2);
    bustLines(c, 'ink', fit);
    bodyLines(c, 'ink', fit, waist + 0.02 / L, { front: 0 });
    skirtLines(c, 'ink', shape, [BACK], [0.1, 0.9]);
    c.sides((side) => {
      const w = arm.m('wrist', -0.012);
      band(c, 'trim', c.tube('arm', side), w - 0.012 / AL, w + 0.002 / AL, sl(0, w) + 0.0004, 0.002);
    });
  },
  covers: coatCovers,
});

registerPart({
  id: 'lighthoodie',
  slot: 'top',
  ...filed('scifi'),
  label: 'Light-strip hoodie',
  about: 'A dark hooded top with a line of light sewn round the hem, down the outside of each sleeve and round the edge of the hood that lies on the back: a street after rain, a courier who wants to be seen, a kid who does not.',
  walks: ['townsfolk', 'rogue', 'performer', 'traveller'],
  tags: ['outer', 'ease', 'thicksleeves'],
  channels: { main: { label: 'Fleece', color: '#26282e', kind: 'knit' }, trim: { label: 'Ribbing & cords', color: '#3a3d45', kind: 'knit' }, glow: { ...GLOW, label: 'Light strips', color: '#ff4fd8' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer;
    const neck = neckline(c, 0.01), hem = t.m('hips', 0.0), hemTop = t.m('hips', 0.045), ease = torsoEase(c);
    const fit: Fit = (th, tt) => O + ease(th, tt) - 0.007 * (1 - smoothstep(hem, hemTop, tt)) + 0.0035 * Math.sin(Math.PI * smoothstep(hemTop, hemTop + 0.07 / L, tt));
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    band(c, 'trim', 'torso', hem - 0.002, hemTop, O - 0.009, 0.005);
    // the strips: a dead cell leaves a gap in the one round the hem, and a torn sleeve has lost its own
    const lit = c.torn ? 0.62 : c.ragged ? 0.86 : 1;
    piping(c, 'glow', 'torso', (f) => [hemTop + 0.006 / L, FRONT + 0.3 + f * lit * TAU], (th, tt) => fit(th, tt) + 0.004, 0.0055, 44, 4);
    bodyLines(c, 'ink', fit, hemTop);
    // the pocket across the belly: its two slanted mouths
    for (const s of [1, -1]) strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.001, [[t.m('hips', 0.06), t.m('waist', 0.0), FRONT + s * 0.62, FRONT + s * 0.36]], { taper: false, width: 0.002 });
    const wrist = arm.m('wrist', -0.01);
    const sl = fitted(c, O - 0.003, { tight: 0.0035, slack: 0.006, folds: 0.004 });
    fittedSleeves(c, 'main', wrist, sl, { ink: 'ink', neck });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      band(c, 'trim', tube, wrist - 0.035 / AL, wrist + 0.002 / AL, sl(0, wrist) - 0.001, 0.004);
      if (!(c.torn && sgn < 0)) strokes(c, 'glow', tube, (th, tt) => sl(th, tt) + 0.0055, [[arm.m('shoulder', 0.03), wrist - 0.045 / AL, 90 * DEG, 90 * DEG]], { taper: false, width: 0.007, n: 18 });
    });
    // the hood, down: a fat roll round the back of the neck, lit along its edge, and the two cords
    const hth = (f: number) => FRONT + 0.45 + (TAU - 0.9) * f;
    c.loft('main', 'torso', { from: (th) => neck(th) - (0.02 + 0.1 * Math.pow(near(th, BACK, 1.1), 1.4)) / L, to: (th) => neck(th) + 0.018 / L, theta: [hth(0), hth(1)], steps: 6, cols: 36, offset: (k, th) => O + 0.004 + (0.012 + 0.016 * near(th, BACK, 1.3)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    piping(c, 'glow', 'torso', (f) => [neck(hth(f)) - (0.045 * Math.pow(near(hth(f), BACK, 1.1), 1.4)) / L, hth(f)], (th) => O + 0.02 + 0.016 * near(th, BACK, 1.3), 0.0055, 30, 4);
    for (const s of [1, -1]) strokes(c, 'trim', 'torso', O + 0.004, [[neck(FRONT + s * 0.3) - 0.005 / L, neck(FRONT + s * 0.3) - (0.09 - 0.012 * s) / L, FRONT + s * 0.2, FRONT + s * 0.16]], { taper: false, width: 0.0022 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.01), c.t.torso.m('collar', -0.03)), ...armCover(c.t.armL.m('wrist', -0.01))],
});

registerPart({
  id: 'asymcoat',
  slot: 'top',
  ...filed('scifi'),
  label: 'Asymmetrical coat',
  about: 'A coat cut on the slant: to the thigh on the right and to the calf on the left, where a long panel hangs from the hip, shut far over to one side by three buckled straps under a collar that stands to the jaw: a fixer, a duellist of the lower city, somebody who is paid to be remembered.',
  walks: ['rogue', 'gentry', 'traveller', 'performer'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Coat', color: '#3a2f3f' }, trim: { label: 'Straps, collar & panel edge', color: '#17151a', kind: 'leather' }, buckle: { label: 'Buckles', color: '#b9b4a8', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer;
    const neck: Line = (th) => t.m('neckBase', 0.004 - 0.01 * near(th, FRONT, 0.4));
    const { fit, shape, waist, sl } = longCoat(c, { length: 0.3, flare: 0.09, neck, O });
    // the long side: a panel from the front of the left hip round to the middle of the back, to the calf; rags of it once it is torn
    const p0 = FRONT + 0.35, p1 = BACK + 0.25, long = { ...shape, hem: c.d.hipY - (c.torn ? 0.48 : 0.66), theta: [p0, p1] as [number, number], extra: 0.003, cols: 20 };
    skirt(c, 'main', long);
    if (!c.ragged) skirt(c, 'trim', { ...long, range: [0.95, 1], extra: 0.0045, lip: 0 });
    skirtLines(c, 'ink', long, [FRONT + 1.1, FRONT + 2.0], [0.5, 0.95]);
    // the collar: to the jaw on the side the coat shuts from, lower round the other
    const cth = (f: number) => FRONT - 0.5 + (TAU - 0.35) * f;
    c.loft('trim', 'torso', { from: (th) => neck(th) - 0.008 / L, to: (th) => Math.min(1, neck(th) + (0.035 + 0.035 * near(th, FRONT - 1.2, 1.6)) / L), theta: [cth(0), cth(1)], steps: 5, cols: 30, lipEnd: 0.005, offset: (k) => O + 0.001 + 0.006 * k * k });
    // the closing, far over on the wearer's right, and the straps that hold it: each from the edge across the chest to a buckle
    const edge = FRONT - 0.55, top = neck(edge) - 0.01 / L;
    ridge(c, 'main', 'torso', waist, top, edge, 0.045, (_k, th, tt) => fit(th, tt), 0.003, 40);
    skirt(c, 'main', { ...shape, theta: [edge - 0.045, edge + 0.045], range: [0, 0.98], extra: 0.003, lip: 0, cols: 2 });
    for (const f of c.torn ? [0.2, 0.8] : [0.2, 0.5, 0.8]) {
      const y = lerp(waist + 0.02 / L, t.m('chest', 0.03), f);
      band(c, 'trim', 'torso', y - 0.011 / L, y + 0.011 / L, O + 0.0035, 0.003, { theta: [edge - 0.06, FRONT + 0.2], cols: 8 });
      rivets(c, 'buckle', 'torso', y, [FRONT + 0.12], O + 0.0075, 0.009);
    }
    bodyLines(c, 'ink', fit, waist + 0.02 / L, { front: 0 });
    skirtLines(c, 'ink', shape, [FRONT - 1.5, BACK - 0.4], [0.1, 0.9]);
    // a strap round the left upper arm, and deep plain cuffs
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), w = arm.m('wrist', -0.012);
      band(c, 'trim', tube, w - 0.07 / AL, w + 0.002 / AL, sl(0, w) + 0.0004, 0.003);
      if (sgn > 0 && !c.torn) {
        band(c, 'trim', tube, arm.m('bicep', -0.012), arm.m('bicep', 0.012), sl(0, arm.m('bicep')) + 0.003, 0.003);
        rivets(c, 'buckle', tube, arm.m('bicep'), [90 * DEG], sl(0, arm.m('bicep')) + 0.007, 0.007);
      }
    });
  },
  covers: coatCovers,
});

registerPart({
  id: 'securityarmor',
  slot: 'top',
  ...filed('scifi'),
  label: 'Security armour',
  about: 'The armour of a company\'s own guards: a hard cuirass all round the ribs, cut away under the arms, three lapped plates over the belly, a stiff collar, a cap on each shoulder and a guard on each forearm over a dark under-suit, with a lit bar on the breast where a name would be and a slanted stripe in the company\'s colour: a lobby, a checkpoint, a picket line.',
  walks: ['guard'],
  tags: ['armor', 'longsleeve'],
  channels: { main: { label: 'Plates', color: '#3d434c', kind: 'plastic' }, accent: { label: 'Stripe & edges', color: '#c8a02a' }, under: UNDER, glow: GLOW, ink: INK },
  build(c) {
    c.whole();
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, U = LAYER.top, O = LAYER.top + 0.008;
    const neck: Line = (th) => t.m('neckBase', 0.014 - 0.008 * near(th, FRONT, 0.3));
    const hem = t.m('hips', 0.02), fit: Fit = () => U;
    c.loft('under', 'torso', { from: hem, to: neck, offset: U, lipStart: 0.006, lipEnd: 0.004, rows: 30 });
    // the cuirass: lower under the arms than over the chest and the back
    const side = (th: number) => Math.pow(Math.abs(Math.cos(th)), 4);
    const p0 = t.m('waist', 0.07), p1 = (th: number) => t.m('chest', 0.09) - (0.075 * side(th)) / L;
    c.loft('main', 'torso', { from: p0, to: p1, rows: 12, cols: 44, lipStart: 0.005, lipEnd: 0.005, offset: (k, th) => O + 0.007 * Math.sin(Math.PI * Math.min(1, k * 1.1)) * (1 - 0.7 * side(th)) });
    for (const th of [0, Math.PI]) strokes(c, 'ink', 'torso', O + 0.0026, [[p0 + 0.01 / L, p1(th) - 0.01 / L, th, th]], { taper: false, width: 0.0018 });
    for (const mid of [FRONT, BACK]) strokes(c, 'ink', 'torso', O + 0.0076, [[p0 + 0.03 / L, t.m('chest', 0.07), mid, mid]], { taper: false, width: 0.0016 });
    piping(c, 'accent', 'torso', (f) => [p0 + 0.004 / L, f * TAU], O + 0.0012, 0.0022, 44, 4);
    // the belly: three plates, each lapping the one below (the lowest lost from a torn set)
    for (let i = c.torn ? 1 : 0; i < 3; i++) {
      const y1 = t.m('waist', 0.08 - (2 - i) * 0.043);
      band(c, 'main', 'torso', y1 - 0.052 / L, y1, O - 0.004 + 0.0018 * i, 0.0035, { cols: 40 });
    }
    // the stripe on the right breast and the bar of light on the left
    strokes(c, 'accent', 'torso', O + 0.0074, [[t.m('chest', 0.06), t.m('chest', -0.03), FRONT - 0.72, FRONT - 0.3]], { taper: false, width: 0.013, n: 8 });
    if (!c.torn) band(c, 'glow', 'torso', t.m('chest', 0.025), t.m('chest', 0.045), O + 0.0072, 0.0016, { theta: [FRONT + 0.26, FRONT + 0.64], cols: 6 });
    // the collar: stiff, open at the throat
    c.loft('main', 'torso', { from: (th) => neck(th) - 0.01 / L, to: t.m('neckBase', 0.048), theta: [FRONT + 0.4, FRONT + TAU - 0.4], steps: 4, cols: 30, lipEnd: 0.005, offset: (k) => U + 0.003 + 0.005 * k });
    bustLines(c, 'ink', fit);
    const end = arm.m('wrist', 0.008), sl = fitted(c, U, { tight: 0.003, slack: 0.003 });
    fittedSleeves(c, 'under', end, sl, { ink: 'ink', lip: 0.004, neck });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), el = arm.m('elbow');
      for (const d of [-0.02, 0, 0.02]) strokes(c, 'ink', tube, (th, tt) => sl(th, tt) + 0.0005, [[el + d / AL, el + d / AL, 0, TAU]], { taper: false, width: 0.0013, n: 14 });
      // the forearm guard, on the outside of the arm, and the cap on the shoulder (a torn set has lost the right one)
      const f0 = el + 0.05 / AL, f1 = end - 0.015 / AL;
      c.loft('main', tube, { from: f0, to: f1, theta: [-20 * DEG, 200 * DEG], rows: 8, cols: 14, lipStart: 0.004, lipEnd: 0.004, offset: (k) => U + 0.006 + 0.004 * Math.sin(Math.PI * k) });
      c.loft('accent', tube, { from: lerp(f0, f1, 0.9), to: f1, theta: [-20 * DEG, 200 * DEG], steps: 2, cols: 14, offset: U + 0.0072 });
      if (c.torn && sgn < 0) return;
      const a0 = arm.m('shoulder', -0.02), a1 = arm.m('bicep', -0.005);
      c.loft('main', tube, { from: a0, to: a1, theta: [-10 * DEG, 190 * DEG], rows: 10, cols: 14, lipStart: 0.005, lipEnd: 0.005, offset: (k) => O + 0.003 + 0.009 * Math.sin(Math.PI * Math.min(1, k * 1.3)) });
      strokes(c, 'ink', tube, O + 0.0105, [[lerp(a0, a1, 0.55), lerp(a0, a1, 0.55), 0, Math.PI]], { taper: false, width: 0.0015, n: 10 });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', 0.008))],
});

registerPart({
  id: 'orderrobe',
  slot: 'top',
  ...filed('medieval renaissance europe | scifi'),
  label: 'Robe over armour',
  about: 'The dress of a fighting order: a long sleeveless robe crossed over the chest and bound with a wide sash, its cowl lying on the shoulders, worn over armour that shows where the cloth stops: a plate at the throat, a guard on each shoulder and plated arms. A warrior monk, a templar of a far world, a keeper of an old oath.',
  walks: ['guard', 'learned', 'traveller'],
  tags: ['armor', 'skirted', 'longsleeve'],
  channels: { main: { label: 'Robe', color: '#7a5a3a' }, sash: { label: 'Sash & edging', color: '#3a2a20' }, plate: { label: 'Armour', color: '#9aa0a6', kind: 'metal' }, under: UNDER, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, U = LAYER.top, O = LAYER.top + 0.006;
    const waist = t.m('waist', -0.03), high: Line = (th) => t.m('neckBase', 0.01 - 0.008 * near(th, FRONT, 0.3)), low = vneck(c, 0.13, 0.8);
    const fit: Fit = () => O;
    underBriefs(c, 'under');
    // the armour under it: a breast and a gorget, of which the robe shows the middle
    bodice(c, 'plate', t.m('chest', -0.09), high, U + 0.002);
    strokes(c, 'ink', 'torso', U + 0.003, [[t.m('chest', -0.06), high(FRONT) - 0.02 / L, FRONT, FRONT], [t.m('chest', 0.075), t.m('chest', 0.075), FRONT - 0.5, FRONT + 0.5]], { taper: false, width: 0.0016 });
    bodice(c, 'main', waist, low, O);
    piping(c, 'sash', 'torso', (f) => [low(f * TAU) - 0.003 / L, f * TAU], O + 0.0008, 0.0038, 44, 4);
    // crossed left over right, down to the sash
    strokes(c, 'ink', 'torso', O + 0.0008, [[waist + 0.05 / L, low(FRONT) - 0.004 / L, FRONT - 0.3, FRONT + 0.02]], { taper: false, width: 0.002 });
    band(c, 'sash', 'torso', t.m('waist', -0.045), t.m('waist', 0.035), O + 0.002, 0.004);
    for (const d of [-0.018, 0.01]) strokes(c, 'ink', 'torso', O + 0.0064, [[t.m('waist', d), t.m('waist', d), 0, TAU]], { taper: false, width: 0.0013, n: 40 });
    // the skirt to the shin, open up the front from the knee; the ends of the sash hang on the left hip
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.42 : 0.27, offset: O, flare: 0.22, pleats: 6, pleatDepth: 0.03, cols: 52, clear: 0.03, seat: 0.09, bloom: 0.004, ...OWN_THIGH, hemFn: c.ragged ? (th) => -0.03 * Math.abs(Math.sin(th * 5.5)) : undefined };
    skirt(c, 'main', shape);
    if (!c.ragged) skirt(c, 'sash', { ...shape, range: [0.95, 0.985], extra: 0.0018, lip: 0 });
    skirtLines(c, 'ink', shape, [...pleatLines(shape), FRONT - 0.12], [0.12, 0.92]);
    for (const d of [0, 0.14]) skirt(c, 'sash', { ...shape, theta: [FRONT + 0.62 + d, FRONT + 0.72 + d], range: [0, 0.3 + d], extra: 0.004, lip: 0.002, cols: 2 });
    // the cowl, down: a thick roll round the back of the neck, deep between the shoulder blades
    c.loft('main', 'torso', { from: (th) => high(th) - (0.03 + 0.11 * Math.pow(near(th, BACK, 1.2), 1.4)) / L, to: (th) => high(th) + 0.02 / L, theta: [FRONT + 0.55, FRONT + TAU - 0.55], steps: 7, cols: 36, tear: false, offset: (k, th) => O + 0.004 + (0.013 + 0.016 * near(th, BACK, 1.3)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    bustLines(c, 'ink', fit);
    // plated arms: the under-suit to the wrist, a guard on the shoulder, the upper arm and the forearm
    const end = arm.m('wrist', 0.006), sl = fitted(c, U, { tight: 0.003, slack: 0.003 });
    fittedSleeves(c, 'under', end, sl, { ink: 'ink', lip: 0.004, neck: high });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), el = arm.m('elbow');
      const a0 = arm.m('shoulder', -0.025), a1 = arm.m('bicep', 0.0);
      if (!(c.torn && sgn > 0)) {
        c.loft('plate', tube, { from: a0, to: a1, theta: [-15 * DEG, 195 * DEG], rows: 10, cols: 14, lipStart: 0.005, lipEnd: 0.005, offset: (k) => O + 0.004 + 0.011 * Math.sin(Math.PI * Math.min(1, k * 1.3)) });
        for (const f of [0.45, 0.72]) strokes(c, 'ink', tube, O + 0.013 - 0.004 * f, [[lerp(a0, a1, f), lerp(a0, a1, f), 0, Math.PI]], { taper: false, width: 0.0015, n: 10 });
      }
      band(c, 'plate', tube, a1 + 0.012 / AL, el - 0.045 / AL, sl(0, el) + 0.0035, 0.003);
      band(c, 'plate', tube, el + 0.045 / AL, end - 0.012 / AL, sl(0, end) + 0.0045, 0.0035);
      for (const d of [-0.02, 0, 0.02]) strokes(c, 'ink', tube, (th, tt) => sl(th, tt) + 0.0005, [[el + d / AL, el + d / AL, 0, TAU]], { taper: false, width: 0.0013, n: 14 });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.02)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', 0.006))],
});

/** People of the ships, the stations and the streets under them. */
registerPart({
  id: 'faceplate',
  slot: 'mask',
  ...filed('scifi'),
  label: 'Face plate',
  about: 'A smooth moulded face over the whole of the real one, parted along its seams down the cheeks and across the brow, with a light at each temple: an android, a guard nobody is to know, a mannequin that walks.',
  walks: ['guard', 'rogue', 'performer', 'learned'],
  tags: ['rigid', 'eyes'],
  channels: { main: { label: 'Plate', color: '#e6e8ea', kind: 'plastic' }, trim: { label: 'Seams', color: '#2a2e35', kind: 'plastic' }, glow: GLOW },
  build(c) {
    const hs = c.d.hs, head = c.t.head, hd = c.rigid('Head');
    const nose = noseClear(c), te = head.m('eyes'), tn = head.m('nose');
    const W = 1.2, arc: [number, number] = [FRONT - W, FRONT + W];
    const dth = (th: number) => Math.abs(th - FRONT) / W;
    const tTop = Math.min(0.78, head.m('hatLine') + 0.03);
    const top = (th: number) => tTop - (tTop - te - 0.03) * Math.pow(dth(th), 4);
    const bot = (th: number) => 0.02 + (te - 0.08) * Math.pow(dth(th), 4);
    const off: Gap = (th, t) => Math.max(0.007 * hs + 1.05 * nose(th, t), overHair(c, t, th) * 1.25 + 0.004 * hs);
    const H = holes(te, [-0.4, 0.4].map((a) => ({ at: FRONT + a, w: 0.2, up: 0.03, down: 0.026 })));
    c.loft('main', 'head', { from: bot, to: H.bottom, theta: arc, steps: 12, cols: 44, lipStart: 0.005, offset: (_k, th, t) => off(th, t) });
    c.loft('main', 'head', { from: H.top, to: top, theta: arc, steps: 9, cols: 44, lipEnd: 0.005, offset: (_k, th, t) => off(th, t) });
    const over: Gap = (th, t) => off(th, t) + 0.0006 * hs;
    // where the plates part: across the brow, down each cheek from the corner of the eye, and a slot to speak through
    piping(c, 'trim', 'head', (k) => [te + 0.15, FRONT + lerp(-0.7, 0.7, k)], over, 0.0013 * hs, 24, 4);
    for (const s of [1, -1]) {
      if (c.torn && s < 0) continue;
      piping(c, 'trim', 'head', (k) => [lerp(te - 0.035, 0.07, k), FRONT + s * lerp(0.62, 0.44, k)], over, 0.0013 * hs, 14, 4);
    }
    piping(c, 'trim', 'head', (k) => [tn - 0.115, FRONT + lerp(-0.2, 0.2, k)], over, 0.0018 * hs, 8, 4);
    // a torn plate is cracked from the brow to the eye
    if (c.torn) piping(c, 'trim', 'head', (k) => [lerp(tTop - 0.04, te + 0.04, k), FRONT - 0.3 - 0.12 * Math.sin(k * 7)], over, 0.0011 * hs, 10, 4);
    for (const s of [1, -1]) {
      const th = FRONT + s * 1.02, o = onHead(c, te + 0.03, th, 0);
      const p = o.p.addScaledVector(o.n, off(th, te + 0.03) + 0.0004);
      ball(c.m('glow'), new Matrix4().makeTranslation(p.x, p.y, p.z).scale(new Vector3(0.0045 * hs, 0.0075 * hs, 0.0045 * hs)), hd, { rows: 4, cols: 8 });
    }
  },
});

registerPart({
  id: 'patroljacket',
  slot: 'top',
  ...filed('scifi'),
  label: 'Patrol jacket',
  about: 'The short jacket of a station\'s police: shut up the front under a covered flap, a stiff stand collar, a band that shows in the dark round the chest and each upper arm, a numbered plate on the left breast, a call box with its light on the right shoulder and a tab on each shoulder: a beat on the concourse, a customs gate, a knock on a cabin door.',
  walks: ['guard', 'townsfolk'],
  tags: ['ease', 'longsleeve'],
  channels: { main: { label: 'Jacket', color: '#27344a' }, accent: { label: 'Bright band', color: '#d8e23a', kind: 'plastic' }, trim: { label: 'Number plate & tabs', color: '#b9bec6', kind: 'metal' }, box: { label: 'Collar, cuffs & call box', color: '#17191d', kind: 'plastic' }, glow: { ...GLOW, label: 'Call light' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.003, ease = torsoEase(c);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    const neck: Line = (th) => t.m('neckBase', 0.01 - 0.01 * near(th, FRONT, 0.3));
    const hem = t.m('hips', 0.04);
    c.loft('main', 'torso', { from: hem, to: neck, offset: (_k, th, tt) => fit(th, tt), lipStart: 0.007, lipEnd: 0.005, rows: 30 });
    band(c, 'box', 'torso', hem, hem + 0.035 / L, O + ease(0, hem) + 0.0006, 0.0028);
    // the band that shows in the dark, all the way round under the arms
    const yb = t.m('chest', -0.035);
    c.loft('accent', 'torso', { from: yb - 0.02 / L, to: yb + 0.02 / L, steps: 3, cols: 44, lipStart: 0.0015, lipEnd: 0.0015, offset: (_k, th, tt) => fit(th, tt) + 0.0012 });
    ridge(c, 'main', 'torso', hem + 0.04 / L, neck(FRONT) - 0.012 / L, FRONT, 0.045, (_k, th, tt) => fit(th, tt) + 0.0012, 0.003, 40);
    for (const s of [1, -1]) strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0016, [[hem + 0.04 / L, neck(FRONT) - 0.02 / L, FRONT + s * 0.06, FRONT + s * 0.06]], { taper: false, width: 0.0014 });
    c.loft('box', 'torso', { from: (th) => neck(th) - 0.008 / L, to: t.m('neckBase', 0.042), theta: [FRONT + 0.22, FRONT + TAU - 0.22], steps: 4, cols: 30, lipEnd: 0.004, offset: (k) => O + 0.001 + 0.003 * k });
    // the number on the left breast; the call box high on the right, its light gone from a torn one
    const bt = t.m('chest', 0.035);
    patch(c, 'trim', 'torso', bt - 0.027 / L, bt + 0.027 / L, FRONT + 0.32, FRONT + 0.7, (_k, a, tt) => fit(a, tt), 0.0024, 3);
    strokes(c, 'ink', 'torso', (a, tt) => fit(a, tt) + 0.003, [-0.01, 0.01].map((d) => [bt + d / L, bt + d / L, FRONT + 0.4, FRONT + 0.62] as [number, number, number, number]), { taper: false, width: 0.0016, n: 4 });
    const c0 = t.m('chest', 0.05), c1 = t.m('chest', 0.105);
    patch(c, 'box', 'torso', c0, c1, FRONT - 0.78, FRONT - 0.5, (_k, a, tt) => fit(a, tt), 0.011, 4);
    strokes(c, 'ink', 'torso', (a, tt) => fit(a, tt) + 0.0116, [0.3, 0.45, 0.6].map((f) => [lerp(c0, c1, f), lerp(c0, c1, f), FRONT - 0.72, FRONT - 0.56] as [number, number, number, number]), { taper: false, width: 0.0013, n: 4 });
    if (!c.torn) rivets(c, 'glow', 'torso', lerp(c0, c1, 0.82), [FRONT - 0.64], (a, tt) => fit(a, tt) + 0.0115, 0.0042);
    bustLines(c, 'ink', fit);
    bodyLines(c, 'ink', fit, t.m('hips', 0.06), { front: 0.0 });
    const end = arm.m('wrist', -0.006);
    const sl = fitted(c, O, { tight: 0.003, slack: 0.006 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', lip: 0.005, neck });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), bi = arm.m('bicep', -0.01);
      band(c, 'accent', tube, bi - 0.016 / AL, bi + 0.016 / AL, sl(0, bi) + 0.0012, 0.0012);
      band(c, 'box', tube, end - 0.04 / AL, end + 0.003 / AL, sl(0, end) + 0.0006, 0.003);
      if (c.torn && sgn < 0) return;
      patch(c, 'trim', tube, arm.m('shoulder', 0.0), arm.m('shoulder', 0.06), 66 * DEG, 114 * DEG, (_k, th, tt) => sl(th, tt) + 0.003, 0.003, 3);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.05), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.006))],
});

registerPart({
  id: 'patrolhelm',
  slot: 'hat',
  ...filed('scifi'),
  label: 'Patrol helmet',
  about: 'An open duty helmet: a round shell down over the ears and the nape, a band of squares round it, a bar of light over the brow and a ridge along the crown: station police, port security, whoever answers the alarm.',
  walks: ['guard'],
  channels: { main: { label: 'Shell', color: '#27344a', kind: 'plastic' }, accent: { label: 'Squares', color: '#e6e8ea', kind: 'plastic' }, trim: { label: 'Rim & ridge', color: '#17191d', kind: 'rubber' }, glow: { ...GLOW, label: 'Brow light' }, ink: INK },
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs, b = c.t.head.m('brow') + 0.05;
    const g = gapOf(c, 0.25) + 0.004 * hs;
    // level over the brow, down over the ears and the nape
    const edge = (th: number) => lerp(0.24, b, Math.pow(near(th, FRONT, 1.5), 0.4));
    dome(c, 'main', edge, g, undefined, 44, 20);
    piping(c, 'trim', 'head', (f) => [edge(f * TAU) + 0.004, f * TAU], g + 0.0008, 0.0036 * hs, 56, 4);
    piping(c, 'trim', 'head', (f) => (f < 0.5 ? [lerp(b + 0.11, 0.97, f * 2), FRONT] : [lerp(0.97, 0.4, f * 2 - 1), BACK]), g + 0.001, 0.004 * hs, 24, 4);
    // every other square of the band (a ragged helmet has lost some)
    for (let i = 0; i < 14; i++) if (!(c.ragged && i % 5 === 2)) c.loft('accent', 'head', { from: b + 0.055, to: b + 0.125, theta: [((i + 0.25) * TAU) / 14, ((i + 0.75) * TAU) / 14], rows: 3, cols: 3, offset: g + 0.0016 * hs });
    if (!c.torn) strokes(c, 'glow', 'head', g + 0.0012, [[b + 0.028, b + 0.028, FRONT - 0.45, FRONT + 0.45]], { taper: false, width: 0.008 * hs, n: 8 });
    else strokes(c, 'ink', 'head', g + 0.001, [[0.86, 0.72, FRONT + 0.4, FRONT + 0.7]], { width: 0.002 });
  },
});

registerPart({
  id: 'mercrig',
  slot: 'top',
  ...filed('scifi wasteland'),
  label: 'Mercenary\'s rig',
  about: 'Armour bought a piece at a time: a scarred breastplate strapped over a padded sleeveless jacket, one big plate on the left shoulder and none on the right, a studded strap slung across the chest, a guard on the left forearm and a wrap on the right, the shirt under it rolled above the elbows: a gun for hire, a bounty hunter, a caravan\'s guard.',
  walks: ['guard', 'rogue', 'traveller'],
  tags: ['armor', 'halfsleeves', 'padded'],
  channels: { main: { label: 'Padded jacket', color: '#5a4a38', kind: 'leather' }, plate: { label: 'Plates', color: '#7d8388', kind: 'metal' }, shirt: { label: 'Shirt', color: '#3a3f38', kind: 'knit' }, strap: { label: 'Straps & wrap', color: '#2a231c', kind: 'leather' }, accent: { label: 'Paint', color: '#b8402e' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top;
    const neck = neckline(c, 0.012);
    bodice(c, 'shirt', t.m('hips', 0.03), neck, O);
    const sl = fitted(c, O, { tight: 0.003, slack: 0.004 }), roll = arm.m('elbow', -0.045);
    fittedSleeves(c, 'shirt', roll, sl, { ink: 'ink', lip: 0.004, neck });
    // the jacket: quilted in rows, to the hips
    const V = O + 0.006, hem = t.m('hips', 0.05), line = strapLine(c, 0.1, 0.05, 0.03);
    bodice(c, 'main', hem, line, V);
    piping(c, 'strap', 'torso', (f) => [hem + 0.004 / L, f * TAU], V + 0.0006, 0.003, 44, 4);
    const quilt: [number, number, number, number][] = [1, 2, 3].map((i) => { const tt = lerp(hem, t.m('waist', 0.04), i / 4); return [tt, tt, 0, TAU]; });
    strokes(c, 'ink', 'torso', V + 0.0006, quilt, { taper: false, width: 0.0014, n: 44 });
    // the breastplate: swelling over the chest, down to the jacket at its edges
    const p0 = t.m('waist', 0.045), p1 = t.m('chest', 0.085), W = 1.15;
    const swell = (th: number, tt: number) => (tt < p0 || tt > p1 ? 0 : (0.0065 + 0.006 * Math.sin((Math.PI * (tt - p0)) / (p1 - p0))) * Math.sqrt(near(th, FRONT, W + 0.1)));
    c.loft('plate', 'torso', { from: p0, to: p1, theta: [FRONT - W, FRONT + W], rows: 26, cols: 36, lipStart: 0.004, lipEnd: 0.004, tear: false, offset: (_k, th, tt) => V + swell(th, tt) });
    const over = (th: number, tt: number) => V + swell(th, tt);
    strokes(c, 'ink', 'torso', (th, tt) => over(th, tt) + 0.0006, [[p0 + 0.02 / L, p1 - 0.02 / L, FRONT, FRONT], [t.m('chest', -0.01), t.m('chest', 0.05), FRONT + 0.3, FRONT + 0.62], [t.m('chest', 0.0), t.m('chest', 0.03), FRONT + 0.5, FRONT + 0.36]], { width: 0.0018 });
    if (!c.torn) strokes(c, 'accent', 'torso', (th, tt) => over(th, tt) + 0.0005, [[t.m('chest', 0.06), t.m('chest', -0.05), FRONT - 0.85, FRONT - 0.45]], { taper: false, width: 0.016, n: 8 });
    // what holds it on: a strap over each shoulder and one round the back
    const mid = lerp(p0, p1, 0.4);
    for (const s of [1, -1]) strokes(c, 'strap', 'torso', V + 0.001, [[p1 - 0.012 / L, line(FRONT + s * 0.72) - 0.004 / L, FRONT + s * 0.66, FRONT + s * 0.72]], { taper: false, width: 0.013, n: 6 });
    strokes(c, 'strap', 'torso', V + 0.001, [[mid, mid, FRONT + W - 0.05, FRONT + TAU - W + 0.05]], { taper: false, width: 0.013, n: 26 });
    // the belt of charges: from the left shoulder down to the right hip
    const a0 = t.m('chest', 0.1), a1 = t.m('waist', -0.01), th0 = FRONT + 0.72, th1 = FRONT - 1.05;
    strokes(c, 'strap', 'torso', (th, tt) => over(th, tt) + 0.0012, [[a0, a1, th0, th1]], { taper: false, width: 0.02, n: 18 });
    const n = c.torn ? 2 : c.ragged ? 3 : 5;
    for (let i = 0; i < n; i++) { const f = 0.25 + i * 0.13; rivets(c, 'plate', 'torso', lerp(a0, a1, f), [lerp(th0, th1, f)], (th, tt) => over(th, tt) + 0.0075, 0.011); }
    bodyLines(c, 'ink', () => O, t.m('hips', 0.05), { front: 0.0 });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), el = arm.m('elbow'), f0 = el + 0.05 / AL, f1 = arm.m('wrist', -0.025);
      band(c, 'shirt', tube, roll - 0.022 / AL, roll + 0.002 / AL, sl(0, roll) + 0.0006, 0.004);
      if (sgn < 0) {
        // the right arm: a wrap round the forearm and nothing else
        band(c, 'strap', tube, f0 + 0.02 / AL, f1, 0.0015, 0.0022);
        const laps: [number, number, number, number][] = [0.2, 0.4, 0.6, 0.8].map((f) => [lerp(f0, f1, f), lerp(f0, f1, f + 0.08), 0, TAU]);
        strokes(c, 'ink', tube, 0.0042, laps, { taper: false, width: 0.0013, n: 14 });
        return;
      }
      c.loft('plate', tube, { from: f0, to: f1, theta: [-20 * DEG, 200 * DEG], rows: 8, cols: 14, lipStart: 0.004, lipEnd: 0.004, tear: false, offset: (k) => 0.006 + 0.004 * Math.sin(Math.PI * k) });
      for (const f of [0.25, 0.75]) band(c, 'strap', tube, lerp(f0, f1, f) - 0.008 / AL, lerp(f0, f1, f) + 0.008 / AL, 0.002, 0.002);
      const s0 = arm.m('shoulder', -0.03), s1 = arm.m('bicep', 0.015);
      c.loft('plate', tube, { from: s0, to: s1, theta: [-15 * DEG, 195 * DEG], rows: 10, cols: 14, lipStart: 0.005, lipEnd: 0.005, tear: false, offset: (k) => V + 0.006 + 0.014 * Math.sin(Math.PI * Math.min(1, k * 1.3)) });
      if (!c.ragged) c.loft('accent', tube, { from: lerp(s0, s1, 0.88), to: s1, theta: [-15 * DEG, 195 * DEG], steps: 2, cols: 14, offset: V + 0.0105 });
      strokes(c, 'ink', tube, V + 0.019, [[lerp(s0, s1, 0.5), lerp(s0, s1, 0.5), 10 * DEG, 170 * DEG], [lerp(s0, s1, 0.2), lerp(s0, s1, 0.45), 60 * DEG, 85 * DEG]], { taper: false, width: 0.0016, n: 10 });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.06), c.t.torso.m('collar', -0.085)), ...armCover(c.t.armL.m('elbow', -0.045))],
});

registerPart({
  id: 'pressuresuit',
  slot: 'top',
  ...filed('scifi'),
  label: 'Pressure suit',
  about: 'The top of a soft pressure suit: thick cloth blown a little round, a hard ring at the neck for a helmet to lock to, bellows at the shoulders and the elbows, a box on the chest with two hose couplings and a light, a harness strap over each shoulder and a locking ring at each wrist: a crew at launch and at landing, a pilot of anything that flies high, whoever is sent down to a deck that leaks.',
  walks: ['labourer', 'traveller', 'learned'],
  tags: ['bulky', 'thicksleeves', 'longsleeve'],
  channels: { main: { label: 'Cloth', color: '#d9772b' }, ring: { label: 'Rings & couplings', color: '#b9bec6', kind: 'metal' }, joint: { label: 'Bellows & harness', color: '#3a3f47', kind: 'rubber' }, box: { label: 'Chest box', color: '#e6e8ea', kind: 'plastic' }, glow: { ...GLOW, color: '#7dff6a', label: 'Light' }, ink: INK },
  build(c) {
    c.whole();
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.008;
    const hem = t.m('hips', 0.02), nk = t.m('neckBase', 0.012), neck: Line = () => nk;
    const fit: Fit = (_th, tt) => O + 0.006 * Math.sin(Math.PI * Math.min(1, Math.max(0, (tt - hem) / (nk - hem))));
    c.loft('main', 'torso', { from: hem, to: neck, offset: (_k, th, tt) => fit(th, tt), lipStart: 0.008, lipEnd: 0.004, rows: 30 });
    c.loft('ring', 'torso', { from: nk - 0.022 / L, to: t.m('neckBase', 0.036), steps: 6, cols: 40, lipStart: 0.004, lipEnd: 0.007, offset: (k) => O + 0.002 + 0.011 * Math.sin(Math.PI * Math.min(1, k * 1.2)) });
    band(c, 'joint', 'torso', t.m('waist', -0.035), t.m('waist', 0.005), fit(0, t.m('waist', -0.015)) + 0.0006, 0.004);
    strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0006, [[t.m('chest', 0.085), t.m('chest', 0.085), 0, TAU], [hem + 0.04 / L, hem + 0.04 / L, 0, TAU]], { taper: false, width: 0.0015, n: 44 });
    // the harness: up from the belt and over each shoulder
    const st = (tt: number) => [t.m('waist', 0.005), tt] as const;
    for (const s of [1, -1]) strokes(c, 'joint', 'torso', (th, tt) => fit(th, tt) + 0.001, [[...st(t.m('chest', 0.11)), FRONT + s * 0.6, FRONT + s * 0.66], [...st(t.m('chest', 0.11)), BACK + s * 0.5, BACK + s * 0.6]], { taper: false, width: 0.014, n: 10 });
    // the box: two couplings under it, a light on it (out on a torn suit)
    const b0 = t.m('chest', -0.07), b1 = t.m('chest', 0.025);
    patch(c, 'box', 'torso', b0, b1, FRONT - 0.36, FRONT + 0.36, (_k, a, tt) => fit(a, tt), 0.008, 4);
    rivets(c, 'ring', 'torso', b0 + 0.02 / L, [FRONT - 0.2, FRONT + 0.2], (a, tt) => fit(a, tt) + 0.011, 0.012);
    strokes(c, 'ink', 'torso', (a, tt) => fit(a, tt) + 0.0086, [[lerp(b0, b1, 0.55), lerp(b0, b1, 0.55), FRONT - 0.3, FRONT + 0.3]], { taper: false, width: 0.0014, n: 6 });
    if (!c.torn) strokes(c, 'glow', 'torso', (a, tt) => fit(a, tt) + 0.0088, [[lerp(b0, b1, 0.78), lerp(b0, b1, 0.78), FRONT + 0.08, FRONT + 0.26]], { taper: false, width: 0.008, n: 4 });
    const end = arm.m('wrist', 0.004), el = arm.m('elbow');
    const base = fitted(c, O, { tight: 0.005, slack: 0.008 }), sl: Fit = (th, tt) => base(th, tt) + 0.003;
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', lip: 0.006, neck });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      for (const at of [arm.m('shoulder', 0.05), el]) for (const d of [-0.026, 0, 0.026]) band(c, 'joint', tube, at + (d - 0.009) / AL, at + (d + 0.009) / AL, sl(0, at + d / AL) + 0.0005, 0.0045);
      band(c, 'ring', tube, end - 0.03 / AL, end + 0.002 / AL, sl(0, end) + 0.001, 0.005);
      // a patch taped over the forearm of one that has seen use
      if (c.ragged && side === 'L') patch(c, 'box', tube, lerp(el, end, 0.4), lerp(el, end, 0.62), 40 * DEG, 130 * DEG, (_k, th, tt) => sl(th, tt), 0.0016, 3);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('collar', -0.01)), ...armCover(c.t.armL.m('wrist', 0.004))],
});

registerPart({
  id: 'ensignjacket',
  slot: 'top',
  ...filed('scifi'),
  label: 'Ensign\'s jacket',
  about: 'A short close jacket cut off at the waist, its front lapped over to one side and shut along a piped edge from the shoulder down, with a stand collar, a board on each shoulder, a ring round each cuff and one lit pip of rank on the breast: the youngest officer on a bridge, a cadet on a first cruise, a courier with sealed orders.',
  walks: ['guard', 'learned', 'gentry'],
  tags: ['ease', 'longsleeve'],
  channels: { main: { label: 'Jacket', color: '#2c3e5a' }, trim: { label: 'Piping, boards & rings', color: '#c9b37a', kind: 'metal' }, dark: { label: 'Collar & waistband', color: '#17191d' }, glow: { ...GLOW, label: 'Pip of rank' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.003;
    const fit: Fit = () => O;
    const nk = t.m('neckBase', 0.006), neck: Line = () => nk, hem = t.m('waist', -0.055);
    bodice(c, 'main', hem, neck, O);
    band(c, 'dark', 'torso', hem, hem + 0.03 / L, O + 0.0008, 0.0028);
    c.loft('dark', 'torso', { from: () => nk - 0.008 / L, to: t.m('neckBase', 0.04), theta: [FRONT + 0.16, FRONT + TAU - 0.16], steps: 4, cols: 30, lipEnd: 0.004, offset: (k) => O + 0.001 + 0.003 * k });
    // the lap: from the wearer's left shoulder in to the edge, and down it to the waist
    const edge = FRONT - 0.42, sh = t.m('shoulder', -0.03);
    const turn = t.m('chest', 0.0);
    piping(c, 'trim', t, (f) => [lerp(sh, turn, f), lerp(FRONT - 0.95, edge, f)], O + 0.0016, 0.004, 14, 4);
    piping(c, 'trim', t, (f) => [lerp(turn, hem + 0.03 / L, f), edge], O + 0.0016, 0.004, 16, 4);
    strokes(c, 'ink', 'torso', O + 0.0006, [[hem + 0.03 / L, t.m('chest', 0.0), edge + 0.05, edge + 0.05]], { taper: false, width: 0.0014 });
    if (!c.torn) rivets(c, 'glow', 'torso', t.m('chest', 0.03), [FRONT + 0.5], O + 0.003, 0.009);
    bustLines(c, 'ink', fit);
    bodyLines(c, 'ink', fit, hem + 0.03 / L, { front: 0.0 });
    const end = arm.m('wrist', -0.006);
    const sl = fitted(c, O, { tight: 0.003, slack: 0.006 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', lip: 0.005, neck });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      patch(c, 'trim', tube, arm.m('shoulder', -0.03), arm.m('shoulder', 0.05), 62 * DEG, 118 * DEG, (_k, th, tt) => sl(th, tt) + 0.003, 0.0035, 4);
      if (!c.ragged) band(c, 'trim', tube, end - 0.06 / AL, end - 0.04 / AL, sl(0, end) + 0.0012, 0.002);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.055), c.t.torso.m('collar', -0.03)), ...armCover(c.t.armL.m('wrist', -0.006))],
});

registerPart({
  id: 'admiralcoat',
  slot: 'top',
  ...filed('scifi'),
  label: 'Admiral\'s long coat',
  about: 'A long coat of command to below the knee, shut to a tall stiff collar with two piped edges running down its front, a broad belt with a lit clasp, heavy boards on the shoulders and three rings of rank round each cuff: the flag officer of a fleet, the governor of a station, the one whose word moves ships.',
  walks: ['guard', 'gentry'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Coat', color: '#1f2838' }, trim: { label: 'Piping, boards & rings', color: '#c9b37a', kind: 'metal' }, belt: { label: 'Collar & belt', color: '#111318', kind: 'leather' }, glow: { ...GLOW, label: 'Clasp' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer;
    const nk = t.m('neckBase', 0.004), neck: Line = () => nk;
    const { fit, shape, waist, sl } = longCoat(c, { length: c.torn ? 0.36 : 0.52, flare: 0.14, neck, O });
    c.loft('belt', 'torso', { from: () => nk - 0.008 / L, to: t.m('neckBase', 0.055), theta: [FRONT + 0.12, FRONT + TAU - 0.12], steps: 5, cols: 30, lipEnd: 0.004, offset: (k) => O + 0.001 + 0.004 * k });
    // two piped edges from the collar to the hem, the coat's front between them
    for (const s of [1, -1]) {
      const a = FRONT + s * 0.2;
      piping(c, 'trim', t, (f) => [lerp(waist, nk - 0.012 / L, f), a + s * 0.1 * f * f], O + 0.0016, 0.004, 20, 4);
      skirt(c, 'trim', { ...shape, theta: [a - 0.035, a + 0.035], range: [0, c.ragged ? 0.7 : 0.97], extra: 0.0018, lip: 0, cols: 1 });
    }
    band(c, 'belt', 'torso', t.m('waist', -0.055), t.m('waist', -0.01), O + 0.002, 0.004);
    rivets(c, 'glow', 'torso', t.m('waist', -0.032), [FRONT], O + 0.0065, c.torn ? 0.008 : 0.014);
    skirtLines(c, 'ink', shape, [BACK, FRONT + 1.5, FRONT - 1.5], [0.15, 0.95]);
    bodyLines(c, 'ink', fit, waist + 0.02 / L, { front: 0.0 });
    c.sides((side) => {
      const tube = c.tube('arm', side), w = arm.m('wrist', -0.012);
      patch(c, 'trim', tube, arm.m('shoulder', -0.04), arm.m('shoulder', 0.06), 55 * DEG, 125 * DEG, (_k, th, tt) => sl(th, tt) + 0.004, 0.005, 5);
      for (let i = 0; i < (c.ragged ? 2 : 3); i++) band(c, 'trim', tube, w - (0.036 + i * 0.03) / AL, w - (0.02 + i * 0.03) / AL, sl(0, w) + 0.0012, 0.002);
    });
  },
  covers: coatCovers,
});

registerPart({
  id: 'hardsuit',
  slot: 'top',
  ...filed('scifi wasteland'),
  label: 'Miner\'s hard suit',
  about: 'The upper half of a suit for work in rock and vacuum: a thick shell with a broad neck ring, a lamp box on the chest, a striped band round the chest and each upper arm, ribbed joints at the elbows and scuffed plates on the shoulders: an ore face on an asteroid, a salvage crew, a tunnel under a dome.',
  walks: ['labourer', 'traveller'],
  tags: ['outer', 'thicksleeves'],
  channels: { main: { label: 'Shell', color: '#c98a2a' }, plate: { label: 'Plates & neck ring', color: '#6a6f78', kind: 'metal' }, joint: { label: 'Joints & lamp box', color: '#1d1f24', kind: 'rubber' }, accent: { label: 'Striped band', color: '#e8e2c8', kind: 'plastic' }, glow: { ...GLOW, label: 'Lamp', color: '#fff2c2' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer + 0.004;
    const fit: Fit = () => O;
    const nk = t.m('neckBase', -0.004), neck: Line = () => nk, hem = t.m('hips', 0.035);
    bodice(c, 'main', hem, neck, O);
    band(c, 'joint', 'torso', hem, hem + 0.04 / L, O + 0.0008, 0.004);
    c.loft('plate', 'torso', { from: () => nk - 0.022 / L, to: nk + 0.022 / L, steps: 4, cols: 32, lipStart: 0.004, lipEnd: 0.006, offset: (k) => O + 0.004 + 0.007 * Math.sin(Math.PI * k) ** 0.6 });
    // the band round the chest, striped, and the lamp box over it
    const yb = t.m('chest', -0.05);
    c.loft('accent', 'torso', { from: yb - 0.018 / L, to: yb + 0.018 / L, steps: 2, cols: 44, offset: () => O + 0.0012 });
    const bars: [number, number, number, number][] = [];
    for (let i = 0; i < 14; i++) bars.push([yb - 0.016 / L, yb + 0.016 / L, (i / 14) * TAU, (i / 14) * TAU + 0.12]);
    strokes(c, 'joint', 'torso', O + 0.002, bars, { taper: false, width: 0.006, n: 3 });
    const c0 = t.m('chest', 0.0), c1 = t.m('chest', 0.07);
    patch(c, 'joint', 'torso', c0, c1, FRONT - 0.2, FRONT + 0.2, O, 0.014, 4);
    rivets(c, 'glow', 'torso', lerp(c0, c1, 0.5), [FRONT], O + 0.0145, c.torn ? 0.008 : 0.017);
    bodyLines(c, 'ink', fit, hem + 0.05 / L, { front: 0.0 });
    const end = arm.m('wrist', -0.01), el = arm.m('elbow');
    const sl = fitted(c, O - 0.002, { tight: 0.006, slack: 0.009 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', lip: 0.006, neck });
    c.sides((side) => {
      const tube = c.tube('arm', side), bi = arm.m('bicep', -0.01);
      if (!(c.torn && side === 'L')) patch(c, 'plate', tube, arm.m('shoulder', -0.04), arm.m('shoulder', 0.085), 20 * DEG, 160 * DEG, (_k, th, tt) => sl(th, tt) + 0.003, 0.008, 6);
      band(c, 'accent', tube, bi - 0.014 / AL, bi + 0.014 / AL, sl(0, bi) + 0.0012, 0.0014);
      for (const d of [-0.03, 0, 0.03]) band(c, 'joint', tube, el + (d - 0.011) / AL, el + (d + 0.011) / AL, sl(0, el) + 0.0006, 0.0042);
      band(c, 'joint', tube, end - 0.04 / AL, end + 0.003 / AL, sl(0, end) + 0.0008, 0.004);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('collar', -0.03)), ...armCover(c.t.armL.m('wrist', -0.01))],
});

registerPart({
  id: 'housegown',
  slot: 'top',
  ...filed('scifi'),
  label: 'Great-collared gown',
  about: 'A close gown to the floor with a deep narrow neck, long sleeves, a girdle of plate with a lit stone, and a great ribbed collar that stands up and out behind the head like a fan: the heir of a great house, a regent, a guest nobody dares to seat low.',
  walks: ['gentry', 'performer'],
  frame: 'feminine',
  tags: ['outer', 'skirted', 'sleeves', 'lowneck'],
  channels: { main: { label: 'Gown', color: '#5a1f2a' }, trim: { label: 'Collar & edging', color: '#d9c48a' }, plate: { label: 'Girdle', color: '#b89a52', kind: 'metal' }, glow: { ...GLOW, label: 'Stone', color: '#7fe0ff' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.outer - 0.005;
    const fit: Fit = () => O;
    const neck = vneck(c, 0.12, 0.42), waist = t.m('waist', -0.03);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    collarTrim(c, 'trim', neck, O + 0.0006, 0.012);
    bustLines(c, 'ink', fit, { under: false });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.2 : 0.04, offset: O, flare: 0.16, pleats: 6, pleatDepth: 0.02, cols: 48, rows: 16, clear: 0.034, seat: 0.09, bloom: 0.004, hemFn: c.ragged ? (th) => 0.04 * Math.abs(Math.sin(th * 2.5)) : undefined, ...OWN_THIGH };
    skirt(c, 'main', shape);
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.15, 0.94]);
    if (!c.ragged) skirt(c, 'trim', { ...shape, range: [0.955, 1], extra: 0.0016, lip: 0.002 });
    // the great collar: it stands behind the head and spreads past the shoulders, ribbed like a fan (broken short when torn)
    const H = c.torn ? 0.08 : 0.23, SPAN = 0.75;
    const foot: Line = (th) => neck(th) - 0.012 / L, top: Line = (th) => t.m('neckBase', 0.02 + H * Math.pow(near(th, BACK, 2.1), 0.6));
    const out = (k: number, th: number) => O + 0.003 + (0.03 + 0.13 * near(th, BACK, 2.3)) * k * k;
    c.loft('trim', 'torso', { from: foot, to: top, theta: [FRONT + SPAN, FRONT + TAU - SPAN], steps: 8, cols: 36, lipEnd: 0.005, offset: out });
    const rib: Fit = (th, tt) => out(clamp((tt - foot(th)) / (top(th) - foot(th)), 0, 1), th) + 0.0012;
    for (let i = -3; i <= 3; i++) strokes(c, 'ink', 'torso', rib, [[foot(BACK + i * 0.38) + 0.03 / L, top(BACK + i * 0.38) - 0.012 / L, BACK + i * 0.38, BACK + i * 0.38]], { taper: false, width: 0.0016, n: 8 });
    band(c, 'plate', 'torso', t.m('waist', -0.05), t.m('waist', -0.012), O + 0.004, 0.003);
    rivets(c, 'glow', 'torso', t.m('waist', -0.031), [FRONT], O + 0.009, c.torn ? 0.006 : 0.012);
    const sl = fitted(c, O - 0.003, { tight: 0.005, slack: 0.006 });
    fittedSleeves(c, 'main', arm.m('wrist', -0.006), sl, { ink: 'ink', neck, lip: 0.005 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('chest', 0)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.006))],
});

registerPart({
  id: 'cultrobe',
  slot: 'top',
  ...filed('scifi wasteland'),
  label: 'Scrap-cult robe',
  about: 'A long rough robe with wide sleeves and a frayed hem, a stripe of paint daubed down its front, a rope round the waist, and plates of scrap metal riveted on over the breast and one arm: a preacher of the wastes, a keeper of dead machines, the one who rings the bell at the reactor.',
  walks: ['learned', 'rogue', 'traveller'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Robe', color: '#6a2f24' }, paint: { label: 'Painted stripe', color: '#d9cfae' }, rope: { label: 'Rope', color: '#a08a5a' }, plate: { label: 'Scrap plates', color: '#7d7f80', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.004;
    const neck = vneck(c, 0.06, 0.6), waist = t.m('waist', -0.03);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    collarTrim(c, 'main', neck, O + 0.0008, 0.02);
    const fray = (th: number) => (c.torn ? 0.07 : 0.035) * Math.abs(Math.sin(th * 3.5)) + 0.012 * Math.abs(Math.sin(th * 11));
    const shape: SkirtOpts = { top: t.sOf(waist), hem: 0.12, offset: O, flare: 0.2, pleats: 5, pleatDepth: 0.022, cols: 48, rows: 16, clear: 0.034, seat: 0.09, bloom: 0.004, hemFn: fray, ...OWN_THIGH };
    skirt(c, 'main', shape);
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.15, 0.9]);
    const SW = TAU / 48;
    // the stripe: daubed on down the front, and worn away with the robe
    if (!c.torn) {
      bodice(c, 'paint', waist, neck, O + 0.0012, [FRONT - 0.1, FRONT + 0.1], 16, 4);
      skirt(c, 'paint', { ...shape, theta: [FRONT - SW, FRONT + SW], range: [0, c.ragged ? 0.55 : 0.85], extra: 0.0016, lip: 0, cols: 2 });
    }
    band(c, 'rope', 'torso', t.m('waist', -0.04), t.m('waist', -0.015), O + 0.005, 0.006);
    skirt(c, 'rope', { ...shape, theta: [0.3, 0.3 + 2 * SW], range: [0, 0.34], extra: 0.006, lip: 0.003, cols: 2, pleats: 0 });
    // the scrap: a plate over the breast, held by four rivets
    c.loft('plate', 'torso', { from: t.m('chest', -0.07), to: t.m('chest', 0.035), theta: [FRONT - 0.42, FRONT + 0.42], steps: 3, cols: 8, lipStart: 0.004, lipEnd: 0.004, offset: O + 0.005 });
    for (const y of [-0.055, 0.02]) rivets(c, 'ink', 'torso', t.m('chest', y), [FRONT - 0.36, FRONT + 0.36], O + 0.0095, 0.004);
    // sleeves that widen to the wrist
    const end = arm.m('wrist', -0.01), el = arm.m('elbow');
    const bell: Fit = (th, tt) => { const k = smoothstep(el - 0.06 / AL, end, tt); return O - 0.002 + 0.01 * k + 0.03 * Math.pow(k, 1.6) * Math.pow(near(th, 270 * DEG, 1.5), 1.3); };
    fittedSleeves(c, 'main', end, bell, { ink: 'ink', neck, lip: 0.008 });
    if (!c.torn) band(c, 'plate', c.tube('arm', 'L'), el - 0.2 / AL, el - 0.09 / AL, 0, 0, { offset: (_k, th, tt) => bell(th, tt) + 0.004, steps: 2 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('chest', 0.03)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.01))],
});

registerPart({
  id: 'armhoodie',
  slot: 'top',
  ...filed('scifi wasteland'),
  label: 'Armoured hoodie',
  about: 'A heavy hooded top with plates strapped on over it: two across the chest on a webbing band, a row of three down the spine, a cap on each shoulder and a guard along each forearm, all scuffed. A ganger, a courier through a bad district, a guard nobody is paying enough.',
  walks: ['rogue', 'guard', 'traveller', 'labourer'],
  tags: ['outer', 'ease', 'thicksleeves'],
  channels: { main: { label: 'Fleece', color: '#3a3f38', kind: 'knit' }, trim: { label: 'Ribbing & cords', color: '#2a2e29', kind: 'knit' }, plate: { label: 'Plates', color: '#8a8f94', kind: 'metal' }, strap: { label: 'Webbing', color: '#1d1f1c', kind: 'cloth' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer;
    const neck = neckline(c, 0.01), hem = t.m('hips', 0.0), hemTop = t.m('hips', 0.045), ease = torsoEase(c);
    const fit: Fit = (th, tt) => O + ease(th, tt) - 0.007 * (1 - smoothstep(hem, hemTop, tt)) + 0.0035 * Math.sin(Math.PI * smoothstep(hemTop, hemTop + 0.07 / L, tt));
    const pf = (_k: number, th: number, tt: number) => fit(th, tt);
    bodice(c, 'main', hem, neck, pf);
    band(c, 'trim', 'torso', hem - 0.002, hemTop, O - 0.009, 0.005);
    bodyLines(c, 'ink', fit, hemTop);
    for (const s of [1, -1]) strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.001, [[t.m('hips', 0.06), t.m('waist', 0.0), FRONT + s * 0.62, FRONT + s * 0.36]], { taper: false, width: 0.002 });
    // the webbing the chest plates sit on: a band round the ribs, a strap over each shoulder
    const c0 = t.m('chest', -0.105), c1 = t.m('chest', 0.05), web = t.m('chest', -0.04);
    band(c, 'strap', 'torso', web - 0.016 / L, web + 0.016 / L, 0, 0, { offset: (k, th, tt) => fit(th, tt) + 0.0008 + 0.002 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    for (const s of [1, -1]) ridge(c, 'strap', 'torso', c1 - 0.01 / L, t.m('collar', -0.035), FRONT + s * 0.52, 0.07, pf, 0.0024, 12);
    for (const s of [1, -1]) ridge(c, 'strap', 'torso', web, t.m('collar', -0.035), BACK + s * 0.5, 0.07, pf, 0.0024, 16);
    // two plates on the chest (a torn one has lost its left), bolted at the corners, and three down the spine
    const plates = (s: number) => {
      const a0 = FRONT + s * 0.07, a1 = FRONT + s * 0.98;
      patch(c, 'plate', 'torso', c0, c1, Math.min(a0, a1), Math.max(a0, a1), (k, th, tt) => fit(th, tt) + 0.0026, 0.006, 6);
      for (const tt of [c0 + 0.014 / L, c1 - 0.014 / L]) rivets(c, 'strap', 'torso', tt, [FRONT + s * 0.16, FRONT + s * 0.88], (th, t2) => fit(th, t2) + 0.0085, 0.0045);
      strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0092, [[lerp(c0, c1, 0.3), lerp(c0, c1, 0.62), FRONT + s * 0.36, FRONT + s * 0.66]], { width: 0.0016, n: 6 });
    };
    plates(-1);
    if (!c.torn) plates(1);
    for (let i = 0; i < 3; i++) {
      const y0 = lerp(t.m('waist', -0.01), t.m('chest', 0.05), i / 3), y1 = y0 + (t.m('chest', 0.05) - t.m('waist', -0.01)) / 3 - 0.012 / L;
      patch(c, 'plate', 'torso', y0, y1, BACK - 0.34, BACK + 0.34, (k, th, tt) => fit(th, tt) + 0.0022, 0.0055, 5);
      strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.008, [[(y0 + y1) / 2, (y0 + y1) / 2, BACK - 0.12, BACK + 0.12]], { taper: false, width: 0.0014, n: 5 });
    }
    const wrist = arm.m('wrist', -0.01);
    const sl = fitted(c, O - 0.003, { tight: 0.0035, slack: 0.006, folds: 0.004 });
    fittedSleeves(c, 'main', wrist, sl, { ink: 'ink', neck });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), sf = (_k: number, th: number, tt: number) => sl(th, tt) + 0.002;
      band(c, 'trim', tube, wrist - 0.035 / AL, wrist + 0.002 / AL, sl(0, wrist) - 0.001, 0.004);
      // a cap on the shoulder and a guard along the forearm, each on two straps
      patch(c, 'plate', tube, arm.m('shoulder', 0.02), arm.m('shoulder', 0.115), 90 * DEG - 0.85, 90 * DEG + 0.85, sf, 0.0065, 6);
      band(c, 'strap', tube, arm.m('shoulder', 0.085), arm.m('shoulder', 0.105), 0, 0, { steps: 3, offset: (k, th, tt) => sl(th, tt) + 0.0006 + 0.0016 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
      if (c.torn && sgn < 0) return;
      const f0 = arm.m('elbow', 0.045), f1 = wrist - 0.05 / AL;
      patch(c, 'plate', tube, f0, f1, 90 * DEG - 0.7, 90 * DEG + 0.7, sf, 0.0055, 8);
      for (const k of [0.2, 0.8]) band(c, 'strap', tube, lerp(f0, f1, k) - 0.009 / AL, lerp(f0, f1, k) + 0.009 / AL, 0, 0, { steps: 3, offset: (kk, th, tt) => sl(th, tt) + 0.0006 + 0.0016 * Math.sqrt(Math.max(0, Math.sin(Math.PI * kk))) });
      strokes(c, 'ink', tube, (th, tt) => sl(th, tt) + 0.0078, [[lerp(f0, f1, 0.35), lerp(f0, f1, 0.65), 90 * DEG, 90 * DEG]], { taper: false, width: 0.0014, n: 6 });
    });
    // the hood, down: a fat roll round the back of the neck, and the two cords
    const hth = (f: number) => FRONT + 0.45 + (TAU - 0.9) * f;
    c.loft('main', 'torso', { from: (th) => neck(th) - (0.02 + 0.1 * Math.pow(near(th, BACK, 1.1), 1.4)) / L, to: (th) => neck(th) + 0.018 / L, theta: [hth(0), hth(1)], steps: 6, cols: 36, offset: (k, th) => O + 0.004 + (0.012 + 0.016 * near(th, BACK, 1.3)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    for (const s of [1, -1]) strokes(c, 'trim', 'torso', O + 0.004, [[neck(FRONT + s * 0.3) - 0.005 / L, neck(FRONT + s * 0.3) - (0.09 - 0.012 * s) / L, FRONT + s * 0.2, FRONT + s * 0.16]], { taper: false, width: 0.0022 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.01), c.t.torso.m('collar', -0.03)), ...armCover(c.t.armL.m('wrist', -0.01))],
});

/** A lock of long fur: from `p` along `dir` for `len`, standing off along `out` and turning in again at its tip. */
function lock(c: Ctx, channel: string, p: Vector3, dir: Vector3, out: Vector3, len: number, r: number, skin: Skin): void {
  sweep(c.m(channel), [p.clone().addScaledVector(dir, -len * 0.3), p.clone().addScaledVector(dir, len * 0.25).addScaledVector(out, r * 0.55), p.clone().addScaledVector(dir, len * 0.7).addScaledVector(out, r * 0.5), p.clone().addScaledVector(dir, len)], (f): [number, number] => { const w = r * (1 - 0.92 * Math.pow(f, 1.7)); return [w, w * 0.62]; }, skin, { cols: 5, caps: true, up: new Vector3().crossVectors(dir, out).normalize() });
}

registerPart({
  id: 'techfurs',
  slot: 'top',
  ...filed('scifi'),
  label: 'Furs over a heated suit',
  about: 'A sleeveless coat of long grey fur, the locks in rows over one another, a darker mantle of it over the shoulders, belted over a dark suit that is wired for warmth: lit lines run down the arms, a heater sits on the breast with a hose over the shoulder. For the ice worlds, where cloth cracks and a dead battery is a death.',
  walks: ['traveller', 'guard', 'labourer', 'rogue'],
  tags: ['outer', 'skirted', 'longsleeve', 'bulky'],
  channels: { main: { label: 'Fur', color: '#968c7e', kind: 'fur' }, dark: { label: 'Under-fur & mantle', color: '#5c544b', kind: 'fur' }, under: { ...UNDER, label: 'Heated suit' }, trim: { label: 'Belt & hose', color: '#2c2a28', kind: 'rubber' }, metal: { label: 'Heater & buckle', color: '#8e969f', kind: 'metal' }, glow: { ...GLOW, label: 'Heating lines', color: '#ff8a3a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, U = LAYER.top, O = LAYER.outer, ease = torsoEase(c);
    const high: Line = (th) => t.m('neckBase', 0.03 - 0.008 * near(th, FRONT, 0.3)), waist = t.m('waist', -0.03);
    underBriefs(c, 'under');
    // the suit under it: seen at the throat and along the arms
    bodice(c, 'under', t.m('chest', -0.02), high, U);
    const end = arm.m('wrist', 0.006), sl = fitted(c, U, { tight: 0.003, slack: 0.004 });
    fittedSleeves(c, 'under', end, sl, { ink: 'ink', lip: 0.004, neck: high });
    // the fur: a coat without sleeves, and over it locks in rows, each hanging over the next
    const wild = c.torn ? 1.5 : c.ragged ? 1.25 : 1, line = strapLine(c, 0.06, 0.03, 0.01, 1.0, 0.09);
    bodice(c, 'dark', waist, line, O);
    // (each row a sheet with a torn lower edge, a point to every other line of it)
    const C = 56, teeth = (seed: number) => (th: number) => { const j = Math.round((th / TAU) * c.n(C)) % c.n(C); return (j % 2 ? 1 : 0.18 + 0.4 * noise1(j * 1.7 + seed)) * (0.75 + 0.5 * noise1(j * 0.31 + seed * 2)) * wild; };
    const y0 = t.m('waist', 0.045), y1 = t.m('chest', 0.05), R = 4;
    for (let i = R - 1; i >= 0; i--) {
      const at = lerp(y0, y1, i / (R - 1)), edge = teeth(i * 3 + 1), top: Line = (th) => Math.max(at + 0.012 / L, Math.min(at + 0.085 / L, line(th) - 0.006 / L));
      c.loft('main', 'torso', { from: (th) => at - (0.052 * edge(th)) / L, to: top, steps: 4, cols: C, tear: false, lipStart: 0, offset: (k, th, tt) => O + 0.002 + ease(th, tt) + 0.0125 * Math.pow(Math.sin(Math.PI * (0.16 + 0.8 * k)), 0.7) + 0.001 * i });
    }
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - 0.24, offset: O, flare: 0.13, pleats: 0, cols: C, ...HIP_LENGTH, bloom: 0.006 }, rows: [number, number][] = [[0.66, 1], [0.34, 0.76], [0.02, 0.46]];
    skirt(c, 'dark', shape);
    for (const [i, [f0, f1]] of rows.entries()) { const hem = lerp(shape.top, shape.hem, f1), edge = teeth(i * 5 + 11); skirt(c, 'main', { ...shape, hem, range: [f0 / f1, 1], extra: 0.008 + 0.0045 * i, lip: 0.004, hemFn: (th) => 0.06 * edge(th) }); }
    // a mantle of it over the shoulders, darker, thick at the neck, its edge in locks
    const dr = drape(c, O + 0.008, U + 0.014, 0.098), low = (phi: number) => 0.135 + 0.02 * near(phi, BACK, 1.2) + 0.016 * noise1(phi * 9), pile = (phi: number, v: number) => (0.012 + 0.012 * noise1(phi * 9 + v * 6)) * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.8))), 0.5);
    drapeSheet(c, 'dark', dr, () => 0.018, low, pile, { rows: 8, cols: 72, lip: 0.01 });
    for (const [row, s0, m] of [[0, 0.0, 34], [1, 0.055, 28]] as const) for (let j = 0; j < m; j++) {
      const phi = ((j + row / 2) / m) * TAU, s1 = low(phi) - s0 - 0.006, q = dr.at(phi, s1, 0.011 + 0.006 * row, new Vector3()), e = dr.at(phi + 0.05 * (noise1(j * 3.3) - 0.5), s1 + 0.02, 0.011, new Vector3());
      lock(c, 'dark', q, e.sub(q).normalize(), dr.normal(phi, s1, new Vector3()), (0.052 + 0.02 * noise1(j * 1.9)) * wild, 0.017, dr.skin(q).slice() as Skin);
    }
    // the belt
    band(c, 'trim', 'torso', t.m('waist', -0.05), t.m('waist', 0.0), O + 0.014, 0.006);
    patch(c, 'metal', 'torso', t.m('waist', -0.056), t.m('waist', 0.006), FRONT - 0.2, FRONT + 0.2, () => O + 0.02, 0.005, 4);
    // the heater on the wearer's left breast and its hose over the shoulder
    const h0 = t.m('chest', -0.085), h1 = t.m('chest', -0.005);
    patch(c, 'metal', 'torso', h0, h1, FRONT + 0.22, FRONT + 0.78, () => O + 0.021, 0.009, 5);
    if (!c.torn) for (const f of [0.28, 0.5, 0.72]) strokes(c, 'glow', 'torso', O + 0.0305, [[lerp(h0, h1, f), lerp(h0, h1, f), FRONT + 0.32, FRONT + 0.68]], { taper: false, width: 0.0085, n: 5 });
    if (!c.ragged) piping(c, 'trim', 'torso', (f) => [lerp(h1 - 0.004 / L, t.m('collar', -0.006), Math.sin(Math.PI * 0.5 * f)), lerp(FRONT + 0.6, FRONT + 1.0, f)], (_th, tt) => O + 0.026 + 0.008 * smoothstep(h1, t.m('collar', -0.03), tt), 0.0095, 12, 7);
    // the lines down the arms
    c.sides((side) => {
      const tube = c.tube('arm', side), el = arm.m('elbow');
      if (!c.torn) strokes(c, 'glow', tube, (th, tt) => sl(th, tt) + 0.0012, [[arm.m('shoulder', 0.05), el - 0.03 / AL, 90 * DEG, 90 * DEG], [el + 0.03 / AL, end - 0.05 / AL, 90 * DEG, 90 * DEG]], { taper: false, width: 0.0058, n: 12 });
      band(c, 'trim', tube, el - 0.02 / AL, el + 0.02 / AL, sl(0, el) + 0.001, 0.003);
      // a cuff of fur
      c.loft('dark', tube, { from: end - 0.055 / AL, to: end - 0.004 / AL, steps: 5, cols: 20, offset: (k, th) => sl(th, end) + 0.003 + (0.013 + 0.007 * noise1(th * 6)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.02)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', 0.006))],
});

registerPart({
  id: 'patchcoat',
  slot: 'top',
  ...filed('scifi | wasteland'),
  label: 'Merchant\'s patched coat',
  about: 'A long coat that has been to more worlds than its wearer admits, mended at each with whatever was for sale: big squares of other cloth in big stitches, a deep collar turned down, pockets on pockets, and a row of trade tokens on a cord across the breast. A pedlar, a barterer, a finder of spare parts.',
  walks: ['townsfolk', 'traveller', 'rogue', 'learned', 'performer'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Coat', color: '#7a5a3f' }, patch: { label: 'Patches, first cloth', color: '#a5452f' }, patch2: { label: 'Patches, second cloth', color: '#2f6a6f' }, patch3: { label: 'Patches, third cloth', color: '#c99a3a' }, trim: { label: 'Collar & cuffs', color: '#3d2c22' }, metal: { label: 'Tokens & buttons', color: '#b9a878', kind: 'metal' }, ink: { ...INK, label: 'Stitches & seams' } },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer;
    const neck = vneck(c, 0.11, 0.62);
    const { fit, shape, waist, sl } = longCoat(c, { length: 0.5, flare: 0.13, neck, O });
    // it shuts down the front, left over right
    ridge(c, 'main', 'torso', waist, neck(FRONT) - 0.006 / L, FRONT - 0.07, 0.05, (_k, th, tt) => fit(th, tt), 0.003, 30);
    skirt(c, 'main', { ...shape, theta: [FRONT - 0.12, FRONT - 0.02], range: [0, 0.985], extra: 0.003, lip: 0, cols: 2 });
    // the collar, turned down: wide on the shoulders, two points in front
    c.loft('trim', 'torso', { from: (th) => neck(th) - (0.035 + 0.03 * near(th, FRONT, 0.9) + 0.012 * near(th, BACK, 1.2)) / L, to: (th) => neck(th) + 0.006 / L, theta: [FRONT + 0.1, FRONT + TAU - 0.1], steps: 5, cols: 44, lipStart: 0.004, offset: (k) => O + 0.003 + 0.007 * Math.sin(Math.PI * Math.min(1, 0.25 + 0.7 * k)) });
    // the patches: on the body, on the skirts, on the sleeves; stitches across their edges
    const on = (ch: string, y: number, h: number, a: number, w: number) => {
      const t0 = t.m('chest', y - h / 2), t1 = t.m('chest', y + h / 2);
      patch(c, ch, 'torso', t0, t1, a - w / 2, a + w / 2, fit, 0.0026, 5);
      const st: [number, number, number, number][] = [], d = 0.008 / L, e = 0.045;
      for (let i = 0; i < 4; i++) { const f = (i + 0.5) / 4, x = a + (f - 0.5) * w, q = lerp(t0, t1, f); st.push([t0 - d, t0 + d, x, x], [t1 - d, t1 + d, x, x], [q, q, a - w / 2 - e, a - w / 2 + e], [q, q, a + w / 2 - e, a + w / 2 + e]); }
      strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0034, st, { taper: false, width: 0.0022, n: 3 });
    };
    on('patch', -0.045, 0.085, FRONT + 0.55, 0.5); on('patch2', 0.01, 0.12, BACK - 0.35, 0.62); on('patch3', -0.075, 0.07, BACK + 0.5, 0.42);
    // on the skirts they lie on the cloth as it was drawn, a little raised, their edges turned under
    const cloth = overCloth(c)!, H = shape.top - shape.hem, spot = (a: number, f: number, lift: number) => cloth(a, shape.top - f * H, lift);
    const square = (ch: string, a: number, w: number, f0: number, f1: number, lift: number) => {
      const inner = (k: number, m: number) => clamp((k * (m + 2) - 1) / m, 0, 1), rows = Math.max(3, Math.round((f1 - f0) * H * 40)), cols = 7, at = (u: number, v: number, raised: number) => spot(a + w * (inner(u, cols) - 0.5), lerp(f0, f1, inner(v, rows)), raised);
      sheet(c.m(ch), rows + 2, cols + 2, (u, v, out) => { out.copy(at(u, v, u < 0.001 || u > 0.999 || v < 0.001 || v > 0.999 ? 0 : lift).p); }, (_p, u, v) => at(u, v, 0).s, (p) => p.clone().setY(0));
    };
    const low = (ch: string, a: number, w: number, f0: number, f1: number) => {
      square(ch, a, w, f0, f1, 0.004);
      const stitch = (x: number, f: number, dx: number, df: number) => { const q = [-1, 0, 1].map((k) => spot(a + x * w + k * dx, f + k * df, 0.0052 - 0.002 * Math.abs(k))); sweep(c.m('ink'), q.map((k) => k.p), 0.0023, q[1].s, { cols: 4, caps: true }); };
      for (const x of [-0.34, 0, 0.34]) for (const f of [f0, f1]) stitch(x, f, 0, 0.009 / H);
      for (const f of [0.22, 0.5, 0.78]) for (const x of [-0.5, 0.5]) stitch(x, lerp(f0, f1, f), 0.045, 0);
    };
    low('patch2', FRONT - 0.72, 0.5, 0.44, 0.72); low('patch3', FRONT + 0.62, 0.42, 0.66, 0.9); low('patch', BACK + 0.25, 0.6, 0.5, 0.82); if (!c.ragged) low('patch', FRONT + 1.75, 0.45, 0.3, 0.52);
    // two flapped pockets, and the buttons
    for (const s of [1, -1]) square('trim', FRONT + s * 0.7, 0.46, 0.09, 0.2, 0.007);
    rivets(c, 'metal', 'torso', waist + 0.04 / L, [FRONT + 0.01], O + 0.0035, 0.0095); if (!c.ragged) rivets(c, 'metal', 'torso', neck(FRONT) - 0.035 / L, [FRONT + 0.01], O + 0.0035, 0.0095);
    // the tokens on their cord, from collar to waist on the wearer's right
    const cord = (f: number): [number, number] => [lerp(t.m('chest', 0.045), t.m('chest', -0.06), f) - (0.02 / L) * Math.sin(Math.PI * f), FRONT - 0.72 + 0.6 * f];
    piping(c, 'trim', 'torso', cord, O + 0.0035, 0.0032, 14, 5);
    if (!c.torn) for (const f of [0.14, 0.32, 0.5, 0.68, 0.86]) { const [q, a] = cord(f); rivets(c, 'metal', 'torso', q - 0.012 / L, [a], O + 0.0045, 0.0105 + 0.003 * noise1(f * 40)); }
    bodyLines(c, 'ink', fit, waist + 0.02 / L, { front: 0 });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), w = arm.m('wrist', -0.012), el = arm.m('elbow');
      band(c, 'trim', tube, w - 0.075 / AL, w + 0.002 / AL, sl(0, w) + 0.0008, 0.0035);
      patch(c, sgn > 0 ? 'patch3' : 'patch2', tube, el - 0.05 / AL, el + 0.045 / AL, 270 * DEG - 0.75, 270 * DEG + 0.75, (th, tt) => sl(th, tt), 0.0026, 5);
      strokes(c, 'ink', tube, (th, tt) => sl(th, tt) + 0.0034, [-0.5, 0, 0.5].flatMap((x): [number, number, number, number][] => [-0.05, 0.045].map((y) => [el + (y - 0.008) / AL, el + (y + 0.008) / AL, 270 * DEG + x, 270 * DEG + x])), { taper: false, width: 0.0022, n: 3 });
    });
  },
  covers: coatCovers,
});

registerPart({
  id: 'trooperplates',
  slot: 'top',
  ...filed('scifi'),
  label: 'Line trooper\'s plates',
  about: 'The same armour ten thousand times: smooth plates pressed in one mould for breast, belly, back, shoulders and forearms, clipped to a black under-suit, with a bar of stripes on the breast that a machine can read and nothing that a friend could know you by.',
  walks: ['guard'],
  tags: ['armor', 'longsleeve'],
  channels: { main: { label: 'Plates', color: '#8f967c', kind: 'plastic' }, accent: { label: 'Unit mark', color: '#d9862f', kind: 'plastic' }, under: UNDER, ink: INK },
  build(c) {
    c.whole();
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, U = LAYER.top, O = LAYER.top + 0.006;
    const neck: Line = () => t.m('neckMid', 0.02), hem = t.m('hips', 0.015);
    c.loft('under', 'torso', { from: hem, to: neck, offset: U, lipStart: 0.006, lipEnd: 0.005, rows: 32 });
    for (const y of [0.0, 0.014, 0.028]) strokes(c, 'ink', 'torso', U + 0.0006, [[t.m('neckBase', y), t.m('neckBase', y), 0, TAU]], { taper: false, width: 0.0016, n: 36 });
    // breast and back: a shell with a swelling and a step along its lower edge
    const p0 = t.m('waist', 0.045), p1 = t.m('chest', 0.1), swell = (k: number) => 0.006 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.88))), 0.6);
    for (const mid of [FRONT, BACK]) {
      const W = 1.28, edge = (th: number) => Math.abs(th - mid) / W;
      c.loft('main', 'torso', { from: (th) => p0 + (0.028 * Math.pow(edge(th), 3)) / L, to: (th) => p1 - (0.06 * Math.pow(edge(th), 2.2)) / L, theta: [mid - W, mid + W], rows: 14, cols: 26, lipStart: 0.006, lipEnd: 0.006, offset: (k, th) => O + swell(k) + (mid === FRONT ? 0.004 * near(th, FRONT + 0.45, 0.5) + 0.004 * near(th, FRONT - 0.45, 0.5) : 0.003 * near(th, BACK, 0.4)) * Math.sin(Math.PI * k) });
      strokes(c, 'ink', 'torso', O + 0.0066, [[p0 + 0.022 / L, p0 + 0.022 / L, mid - 1.05, mid + 1.05]], { taper: false, width: 0.0022, n: 20 });
    }
    // the belly: three lames, narrower downwards; the small of the back likewise
    for (const mid of [FRONT, BACK]) for (let i = 0; i < 3; i++) { const a = lerp(t.m('waist', 0.034), hem + 0.012 / L, (i + 1) / 3), b = lerp(t.m('waist', 0.034), hem + 0.012 / L, i / 3) - 0.004 / L, W = 0.92 - 0.12 * i; c.loft('main', 'torso', { from: a, to: b, theta: [mid - W, mid + W], steps: 4, cols: 18, lipStart: 0.004, lipEnd: 0.004, offset: (k) => O - 0.0015 + 0.0025 * Math.sin(Math.PI * k) }); }
    // the mark: bars of different widths on the wearer's left breast
    if (!c.torn) for (const [x, w] of [[0.36, 0.01], [0.44, 0.005], [0.5, 0.013], [0.6, 0.005], [0.67, 0.008]] as const) patch(c, 'accent', 'torso', t.m('chest', 0.008), t.m('chest', 0.05), FRONT + x - w * 3.4, FRONT + x + w * 3.4, () => O + 0.0092, 0.0018, 4);
    patch(c, 'accent', 'torso', t.m('chest', 0.02), t.m('chest', 0.042), BACK - 0.55, BACK + 0.55, () => O + 0.0078, 0.002, 4);
    // clips at the sides between breast and back
    for (const s of [1, -1]) for (const y of [0.075, 0.115]) patch(c, 'ink', 'torso', t.m('waist', y), t.m('waist', y + 0.018), FRONT + s * (Math.PI / 2) - 0.26, FRONT + s * (Math.PI / 2) + 0.26, () => O + 0.0025, 0.003, 3);
    const end = arm.m('wrist', 0.008), sl = fitted(c, U, { tight: 0.003, slack: 0.003 });
    fittedSleeves(c, 'under', end, sl, { ink: 'ink', lip: 0.004, neck });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), el = arm.m('elbow'), a0 = arm.m('shoulder', -0.03), a1 = arm.m('bicep', -0.005);
      // a cap over the shoulder, a band under it, a cup on the elbow, a tube on the forearm
      c.loft('main', tube, { from: a0, to: a1, theta: [-20 * DEG, 200 * DEG], rows: 10, cols: 16, lipStart: 0.005, lipEnd: 0.006, offset: (k) => O + 0.003 + 0.014 * Math.sin(Math.PI * Math.min(1, 0.1 + k * 1.05)) });
      if (sgn > 0) c.loft('accent', tube, { from: lerp(a0, a1, 0.68), to: lerp(a0, a1, 0.84), theta: [10 * DEG, 170 * DEG], steps: 3, cols: 14, lipStart: 0.002, lipEnd: 0.002, offset: (k) => O + 0.0048 + 0.014 * Math.sin(Math.PI * (0.1 + lerp(0.68, 0.84, k) * 1.05)) });
      c.loft('main', tube, { from: a1 + 0.012 / AL, to: el - 0.05 / AL, rows: 5, cols: 18, lipStart: 0.004, lipEnd: 0.004, offset: (k, th) => sl(th, el) + 0.005 + 0.002 * Math.sin(Math.PI * k) });
      c.loft('main', tube, { from: el - 0.032 / AL, to: el + 0.03 / AL, theta: [270 * DEG - 1.05, 270 * DEG + 1.05], rows: 6, cols: 10, lipStart: 0.004, lipEnd: 0.004, offset: (k, th) => sl(th, el) + 0.004 + 0.008 * Math.sin(Math.PI * k) * near(th, 270 * DEG, 1.2) });
      c.loft('main', tube, { from: el + 0.045 / AL, to: end - 0.018 / AL, rows: 8, cols: 18, lipStart: 0.005, lipEnd: 0.005, offset: (k, th) => sl(th, end) + 0.006 + 0.005 * near(th, 90 * DEG, 1.3) * Math.sin(Math.PI * Math.min(1, 0.2 + 0.8 * k)) });
      strokes(c, 'ink', tube, (th) => sl(th, end) + 0.0118, [[el + 0.06 / AL, end - 0.03 / AL, 90 * DEG, 90 * DEG]], { taper: false, width: 0.002, n: 8 });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.015), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', 0.008))],
});

registerPart({
  id: 'troopergreaves',
  slot: 'bottom',
  ...filed('scifi'),
  label: 'Line trooper\'s leg plates',
  about: 'The lower half of the same mould: a black under-suit to the ankle, a plate over the hips, one round each thigh, a cup on the knee and a closed shell round the shin.',
  walks: ['guard'],
  tags: ['armor'],
  channels: { main: { label: 'Plates', color: '#8f967c', kind: 'plastic' }, accent: { label: 'Unit mark', color: '#d9862f', kind: 'plastic' }, under: UNDER, ink: INK },
  build(c) {
    c.whole();
    const t = c.t.torso, leg = c.t.legL, LL = leg.length, B = LAYER.bottom, end = leg.m('ankle', -0.02), knee = leg.m('knee');
    seat(c, 'under', B + 0.001, 0.03);
    trouserLegs(c, 'under', end, () => B + 0.002, 0.005, finer(leg, knee, 26, 0.14));
    band(c, 'under', 'torso', t.m('belt', -0.022), t.m('belt', 0.028), B + 0.006, 0.005);
    for (const a of [0.45, -0.45, 1.3, -1.3, Math.PI - 0.5, Math.PI + 0.5]) patch(c, 'main', 'torso', t.m('belt', -0.02), t.m('belt', 0.026), FRONT + a - 0.16, FRONT + a + 0.16, () => B + 0.011, 0.007, 4);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), out = sgn > 0 ? 0 : Math.PI, shell = (a: number, b: number, off: (k: number, th: number) => number, theta?: [number, number]) => c.loft('main', tube, { from: a, to: b, theta, rows: 10, cols: theta ? 14 : 24, lipStart: 0.005, lipEnd: 0.005, offset: (k, th) => B + off(k, th) });
      const h0 = leg.m('hip', 0.13), h1 = knee - 0.085 / LL;
      shell(h0, h1, (k, th) => 0.008 + 0.005 * Math.sin(Math.PI * k) + 0.003 * near(th, FRONT, 1));
      strokes(c, 'ink', tube, B + 0.0145, [[h0 + 0.02 / LL, h1 - 0.02 / LL, out, out]], { taper: false, width: 0.0022, n: 12 });
      if (sgn > 0 && !c.torn) c.loft('accent', tube, { from: lerp(h0, h1, 0.2), to: lerp(h0, h1, 0.31), theta: [FRONT - 0.6, FRONT + 0.6], steps: 3, cols: 10, lipStart: 0.002, lipEnd: 0.002, offset: (k, th) => B + 0.0097 + 0.005 * Math.sin(Math.PI * lerp(0.2, 0.31, k)) + 0.003 * near(th, FRONT, 1) });
      // the knee: a cup, with ribs of rubber behind it
      for (const d of [-0.024, -0.008, 0.008, 0.024]) strokes(c, 'ink', tube, B + 0.0028, [[knee + d / LL, knee + d / LL, 0, TAU]], { taper: false, width: 0.0016, n: 20 });
      shell(knee - 0.05 / LL, knee + 0.042 / LL, (k, th) => 0.006 + 0.013 * Math.sin(Math.PI * k) * near(th, FRONT, 1.25), [FRONT - 1.0, FRONT + 1.0]);
      const s0 = knee + 0.062 / LL, s1 = leg.m('ankle', -0.055);
      shell(s0, s1, (k, th) => 0.0085 + 0.004 * Math.sin(Math.PI * k) + 0.006 * near(th, FRONT, 0.55) * (1 - 0.5 * k));
      strokes(c, 'ink', tube, B + 0.0135, [[s0 + 0.015 / LL, s1 - 0.015 / LL, BACK, BACK]], { taper: false, width: 0.0022, n: 12 });
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.03)), ...legCover(c.t.legL.m('ankle', -0.02))],
});

registerPart({
  id: 'trooperhelmet',
  slot: 'hat',
  ...filed('scifi'),
  label: 'Line trooper\'s helmet',
  about: 'A smooth closed helmet with one broad dark window from ear to ear, a breather under it with a grille of five slots, a low keel over the crown and a round com on each ear. They all look alike from outside, and from inside too.',
  walks: ['guard'],
  channels: { main: { label: 'Shell', color: '#8f967c', kind: 'plastic' }, visor: { label: 'Window', color: '#15191f', kind: 'glass' }, accent: { label: 'Unit mark', color: '#d9862f', kind: 'plastic' }, trim: { label: 'Breather & coms', color: '#3a3f47', kind: 'rubber' }, ink: INK },
  hat: { hair: 'hide', line: 0.7, hidesEars: true },
  build(c) {
    c.whole();
    const hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.011 * hs;
    // round all over, a little drawn out at the chin
    const off = (th: number, tt = 0.5) => g + 0.012 * hs * Math.pow(near(th, FRONT, 1.1), 1.4) + 0.012 * hs * Math.pow(near(th, FRONT, 0.6), 2) * (1 - smoothstep(0.24, 0.42, tt)) + 0.008 * hs * near(th, BACK, 0.9) * (1 - smoothstep(0.1, 0.5, tt)) - 0.012 * hs * Math.pow(near(th, FRONT, 1.1), 1.4) * smoothstep(0.7, 0.98, tt);
    dome(c, 'main', 0.0, (_k, th, tt) => off(th, tt), undefined, 40, 24);
    piping(c, 'trim', 'head', (f) => [0.004, f * TAU], (th) => off(th, 0), 0.0062 * hs, 40, 5);
    // the window: deep in the middle, narrow at the ends, in a raised frame
    const W = 1.36, half = (th: number) => 0.078 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(th - FRONT) / W, 3)), 0.5) + 0.004, mid = (th: number) => 0.485 + 0.03 * Math.pow(Math.abs(th - FRONT) / W, 2);
    c.loft('visor', 'head', { from: (th) => mid(th) - half(th), to: (th) => mid(th) + half(th), theta: [FRONT - W, FRONT + W], steps: 6, cols: 34, tear: false, offset: (k, th, tt) => off(th, tt) + (0.0015 + 0.004 * Math.sin(Math.PI * k)) * hs });
    for (const s of [1, -1]) piping(c, 'main', 'head', (f) => { const th = FRONT + lerp(-W, W, f); return [mid(th) + s * (half(th) + 0.006), th]; }, (th, tt) => off(th, tt) + 0.001 * hs, 0.0046 * hs, 34, 5);
    // the breather and its slots
    c.loft('trim', 'head', { from: 0.09, to: 0.3, theta: [FRONT - 0.5, FRONT + 0.5], steps: 6, cols: 14, lipStart: 0.004, lipEnd: 0.004, tear: false, offset: (k, th, tt) => off(th, tt) + (0.002 + 0.007 * Math.sin(Math.PI * k) * near(th, FRONT, 0.6)) * hs });
    strokes(c, 'ink', 'head', (th, tt) => off(th, tt) + 0.0092 * hs, [-0.24, -0.12, 0, 0.12, 0.24].map((x): [number, number, number, number] => [0.15, 0.24, FRONT + x, FRONT + x]), { taper: false, width: 0.0058 * hs, n: 5 });
    // the keel and the mark on it
    c.loft('main', 'head', { from: 0.66, to: 0.88, theta: [FRONT - 0.17, FRONT + 0.17], rows: 8, cols: 4, offset: (_k, th, tt) => off(th, tt) + 0.0065 * hs });
    c.loft('main', 'head', { from: 0.42, to: 0.88, theta: [BACK - 0.17, BACK + 0.17], rows: 10, cols: 4, offset: (_k, th, tt) => off(th, tt) + 0.0065 * hs });
    if (!c.torn) for (const x of [0.0, 0.035]) c.loft('accent', 'head', { from: 0.69 + x, to: 0.712 + x, theta: [FRONT - 0.15, FRONT + 0.15], steps: 2, cols: 4, offset: (_k, th, tt) => off(th, tt) + 0.0078 * hs });
    // the coms
    for (const s of [1, -1]) { const p = onHead(c, 0.47, s > 0 ? 0 : Math.PI, (off(0) + 0.001) / hs); lathe(c.m('trim'), [[0.03, -0.004], [0.031, 0.006], [0.026, 0.011], [0.016, 0.011], [0.013, 0.007], [0, 0.007]], stand(p.p, p.n, [hs, hs, hs]), c.rigid('Head'), { cols: 16 }); }
  },
});

registerPart({
  id: 'machinerobe',
  slot: 'top',
  ...filed('scifi'),
  label: 'Robe of the machine\'s priest',
  about: 'A heavy red robe to the ankle with a cowl down on the shoulders and wide sleeves, a stole down the front worked with the lines of a circuit, a lit port over the breastbone and thick cables out of it, round the ribs and over the shoulders, into the back: one who tends the old engines, prays to them, and is on the way to being one.',
  walks: ['learned', 'performer', 'gentry', 'labourer'],
  tags: ['skirted', 'longsleeve', 'outer'],
  channels: { main: { label: 'Robe', color: '#8f2a24' }, lining: { label: 'Stole & hems', color: '#2b2422' }, trace: { label: 'Circuit lines', color: '#c9a44e', kind: 'metal' }, cable: { label: 'Cables', color: '#33383f', kind: 'rubber' }, metal: { label: 'Port & clamps', color: '#8e969f', kind: 'metal' }, glow: { ...GLOW, label: 'Port light', color: '#ff5a3a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer, waist = t.m('waist', -0.02);
    const high: Line = (th) => t.m('neckBase', 0.006 - 0.012 * near(th, FRONT, 0.5)), fit: Fit = () => O;
    underBriefs(c, 'lining');
    bodice(c, 'main', waist, high, O);
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.3 : 0.085, offset: O, flare: 0.3, pleats: 8, pleatDepth: 0.026, cols: 64, clear: 0.035, seat: 0.08, bloom: 0.004, ...OWN_THIGH, hemFn: c.ragged ? (th) => -0.035 * Math.abs(Math.sin(th * 5.5)) : undefined };
    skirt(c, 'main', shape);
    if (!c.ragged) skirt(c, 'lining', { ...shape, range: [0.945, 1], extra: 0.0025, lip: 0 });
    skirtLines(c, 'ink', shape, pleatLines(shape).filter((a) => near(a, FRONT, 0.4) === 0), [0.12, 0.93]);
    // the stole: two bands from the collar to the knee; circuits on it: runs with a bend and a pad at the end
    const w = 0.15, x = 0.2;
    for (const s of [1, -1]) {
      const a = FRONT + s * x;
      c.loft('lining', 'torso', { from: waist, to: (th) => high(th) - 0.004 / L, theta: [a - w / 2, a + w / 2], rows: 12, cols: 4, lipStart: 0, offset: () => O + 0.003 });
      skirt(c, 'lining', { ...shape, theta: [a - w / 2, a + w / 2], range: [0, c.torn && s < 0 ? 0.36 : 0.62], extra: 0.004, lip: 0.003, cols: 4 });
      const q = 0.028;
      skirtLines(c, 'trace', { ...shape, extra: 0.0074 }, [a - q], [0.02, 0.32]); skirtLines(c, 'trace', { ...shape, extra: 0.0074 }, [a + q], [0.02, 0.2]); skirtLines(c, 'trace', { ...shape, extra: 0.0074 }, [a + q], [0.32, 0.55]);
      for (const [f, b0, b1] of [[0.32, a - q, a + q], [0.2, a + q, a + 2 * q], [0.57, a - 1.6 * q, a + 1.6 * q], [0.12, a - 2 * q, a - q], [0.43, a - 1.8 * q, a + q]] as const) skirt(c, 'trace', { ...shape, theta: [b0, b1], range: [f - 0.005, f + 0.005], extra: 0.0088, lip: 0, cols: 2 });
    }
    band(c, 'lining', 'torso', t.m('waist', -0.034), t.m('waist', 0.018), O + 0.0036, 0.005);
    for (const a of [0.55, 1.15, 1.75, 2.35]) for (const s of [1, -1]) patch(c, 'metal', 'torso', t.m('waist', -0.03), t.m('waist', 0.014), FRONT + s * a - 0.07, FRONT + s * a + 0.07, () => O + 0.008, 0.004, 3);
    // the port over the breastbone: a ring, a light behind three bars
    const tp = t.m('chest', 0.005), p = new Vector3(), n = new Vector3(), chest = c.rigid('Chest');
    t.surf(tp, FRONT, p, n); p.addScaledVector(n, O + 0.003 + torsoEase(c)(FRONT, tp));
    const m = stand(p, n, [1, 1, 1]);
    lathe(c.m('metal'), [[0.043, -0.012], [0.043, 0.01], [0.037, 0.016], [0.03, 0.016], [0.028, 0.009]], m, chest, { cols: 20 });
    lathe(c.m(c.torn ? 'cable' : 'glow'), [[0.029, 0.007], [0.02, 0.012], [0, 0.013]], m, chest, { cols: 16 });
    // the cables: from the port over both shoulders and round the ribs, clamped where they turn
    const R = 0.0095, cable = (path: (f: number) => [number, number], k = 26) => piping(c, 'cable', 'torso', path, (th, tt) => O + R * 0.85 + 0.003 * near(th, FRONT, 0.6), R, k, 7);
    for (const s of [1, -1]) {
      if (!(c.torn && s > 0)) cable((f) => [lerp(tp + 0.012 / L, t.m('collar', -0.002), Math.sin((Math.PI / 2) * Math.min(1, f * 1.5))) - (0.09 / L) * smoothstep(0.7, 1, f), FRONT + s * lerp(0.26, Math.PI - 0.32, smoothstep(0, 1, f))]);
      cable((f) => [lerp(tp - 0.012 / L, t.m('waist', 0.05), smoothstep(0, 0.45, f)) + (0.05 / L) * smoothstep(0.6, 1, f), FRONT + s * lerp(0.26, Math.PI - 0.24, f)]);
      if (!c.ragged) cable((f) => [lerp(tp - 0.022 / L, t.m('waist', 0.03), f), FRONT + s * lerp(0.2, 0.42, Math.sin(Math.PI * 0.5 * f))], 12);
      for (const a of [0.95, 1.9]) patch(c, 'metal', 'torso', t.m('waist', 0.035), t.m('waist', 0.07), FRONT + s * a - 0.06, FRONT + s * a + 0.06, () => O + 0.0155, 0.005, 4);
    }
    // the plate in the back that they all run into
    patch(c, 'metal', 'torso', t.m('chest', -0.09), t.m('chest', 0.03), BACK - 0.36, BACK + 0.36, () => O + 0.01, 0.011, 6);
    for (const y of [-0.06, -0.035, -0.01]) strokes(c, c.torn ? 'ink' : 'glow', 'torso', O + 0.0222, [[t.m('chest', y), t.m('chest', y), BACK - 0.2, BACK + 0.2]], { taper: false, width: 0.007, n: 6 });
    // the cowl, down
    c.loft('main', 'torso', { from: (th) => high(th) - (0.03 + 0.05 * Math.pow(near(th, BACK, 1.2), 1.4)) / L, to: (th) => high(th) + 0.024 / L, theta: [FRONT + 0.42, FRONT + TAU - 0.42], steps: 7, cols: 38, tear: false, offset: (k, th) => O + 0.004 + (0.014 + 0.016 * near(th, BACK, 1.3)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    bustLines(c, 'ink', fit);
    const end = arm.m('wrist', -0.004), sl = fitted(c, O - 0.003, { tight: 0.004, slack: 0.009, folds: 0.005 }), wide: Fit = (th, tt) => sl(th, tt) + 0.026 * Math.pow(smoothstep(arm.m('elbow'), end, tt), 1.2) * (0.45 + 0.55 * near(th, 270 * DEG, 1.6));
    fittedSleeves(c, 'main', end, wide, { ink: 'ink', neck: high });
    c.sides((side) => { const tube = c.tube('arm', side); c.loft('lining', tube, { from: end - 0.03 / AL, to: end + 0.001 / AL, steps: 3, cols: 22, lipStart: 0.002, lipEnd: 0.006, offset: (_k, th, tt) => wide(th, tt) + 0.0022 }); });
  },
  covers: coatCovers,
});

export const FUTURE_PRESETS: Record<string, FlexoidConfig> = {
  // shot the furs, wired the suit, and has never once been asked in for tea
  Icewarden: {
    features: 'broad',
    build: 'heavy',
    age: 'adult',
    body: { height: 1.82 },
    colors: { skin: '#d9a583', hair: '#6e5a48', eyes: '#7fa0b5' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    condition: 'worn',
    parts: { hair: 'long', beard: 'full', glasses: 'goggles', top: 'techfurs', bottom: 'techpants', boots: 'fur', gloves: 'gauntlets' },
  },
  // has one of everything, and knows somebody who has two
  Farpedlar: {
    features: 'long',
    build: 'average',
    age: 'elder',
    colors: { skin: '#9a6a48', hair: '#a49c90', eyes: '#3a5a4a' },
    face: { brows: 'thick', mouth: 'smile', lines: 'heavy' },
    condition: 'worn',
    parts: { hair: 'halfup', beard: 'goatee', top: 'patchcoat', bottom: { id: 'techpants', colors: { main: '#4a4438', panel: '#5e5646' } }, boots: 'combat', hip: 'pouches', glasses: 'round' },
  },
  // number four of the third file of the ninth company, and very glad to be asked
  Linetrooper: {
    features: 'even',
    build: 'athletic',
    age: 'adult',
    body: { height: 1.83 },
    colors: { skin: '#b9825a', hair: '#1c1512', eyes: '#3a2a1c' },
    parts: { hair: 'buzz', hat: 'trooperhelmet', top: 'trooperplates', bottom: 'troopergreaves', boots: { id: 'sabatons', colors: { main: '#8f967c' } }, gloves: { id: 'eva', colors: { main: '#23272e', patch: '#8f967c' } } },
  },
  // the engine is four hundred years old and has asked for nobody else
  Enginepriest: {
    features: 'fine',
    build: 'slight',
    age: 'adult',
    body: { height: 1.8 },
    colors: { skin: '#c9a58c', hair: '#2a2420', eyes: '#e0683a' },
    face: { brows: 'thin', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'balding', mask: 'rebreather', top: 'machinerobe', bottom: 'briefs', boots: 'combat', gloves: 'cyberhand' },
  },
  // moves cargo the size of a house with two fingers, and is not allowed to do it to houses
  Highrigger: {
    features: 'heart',
    frame: 'feminine',
    build: 'athletic',
    age: 'adult',
    body: { height: 1.7 },
    colors: { skin: '#7a4a30', hair: '#1a1310', eyes: '#3a2418' },
    face: { brows: 'soft', mouth: 'smile', lashes: 'full' },
    condition: 'worn',
    parts: { hair: 'puffs', top: 'flightsuit', bottom: 'techpants', boots: 'combat', harness: 'gravharness', gloves: 'fingerless' },
  },
  // carries parcels through four turfs and pays a toll in none
  Ganger: {
    features: 'square',
    build: 'athletic',
    colors: { skin: '#8a5a3c', hair: '#16110e', eyes: '#3a2618' },
    face: { brows: 'thick', mouth: 'neutral', stubble: 'light' },
    condition: 'worn',
    parts: { hair: 'buzz', mask: 'bandit', top: 'armhoodie', bottom: 'cargo', boots: 'combat', gloves: 'fingerless', hip: 'pouches' },
  },
  // was taught to count in ships
  Heiress: {
    features: 'fine',
    build: 'slight',
    body: { height: 1.74, bust: 0.4, shoulders: 0.94, waist: 0.88, hips: 0.98, arms: 1.0, legs: 1.03 },
    colors: { skin: '#c99a76', hair: '#17131a', eyes: '#5a7a8a' },
    face: { lashes: 'full', brows: 'thin', mouth: 'neutral', lines: 'none' },
    parts: { hair: 'bun', ears: 'drop', top: 'housegown', bottom: 'briefs', boots: 'heels', neck: 'choker' },
  },
  // rings the bell at the reactor, and has never asked what answers
  Bellringer: {
    features: 'lean',
    age: 'elder',
    body: { height: 1.8, shoulders: 0.96, waist: 0.94, arms: 1.02, legs: 1.0 },
    colors: { skin: '#b08a6a', hair: '#8a8780', eyes: '#3a3a30' },
    face: { brows: 'thick', mouth: 'frown', lines: 'heavy' },
    condition: 'ragged',
    parts: { hair: 'balding', beard: 'full', top: 'cultrobe', bottom: 'briefs', boots: 'wrapped', belt: 'chain', neck: 'amulet', arms: 'wraps' },
  },
  // six weeks out of the academy, and the watch is hers tonight
  Ensign: {
    features: 'fine',
    build: 'slight',
    body: { height: 1.68, bust: 0.35, shoulders: 0.94, waist: 0.88, hips: 0.98 },
    colors: { skin: '#c99a78', hair: '#2a1c12', eyes: '#3a4a5a' },
    face: { lashes: 'full', brows: 'thin', mouth: 'neutral', lines: 'none' },
    parts: { hair: 'bun', top: 'ensignjacket', bottom: { id: 'slacks', colors: { main: '#1f2838' } }, boots: 'ankle', hip: 'datapad' },
  },
  // forty ships wait on a nod, and the nod has not come yet
  Admiral: {
    features: 'hawk',
    age: 'elder',
    build: 'average',
    colors: { skin: '#8a5a3c', hair: '#d9d6cf', eyes: '#3a2618' },
    face: { brows: 'thick', mouth: 'frown', lines: 'heavy' },
    parts: { hair: 'short', beard: 'full', top: 'admiralcoat', bottom: { id: 'slacks', colors: { main: '#1f2838' } }, boots: 'tall', gloves: 'short' },
  },
  // a year's pay in one seam of ice, if the drill holds
  Rockhound: {
    features: 'broad',
    build: 'heavy',
    colors: { skin: '#d9a982', hair: '#5a3a22', eyes: '#3a4a3a' },
    face: { brows: 'thick', mouth: 'neutral', stubble: 'heavy', lines: 'light' },
    condition: 'worn',
    parts: { hair: 'short', top: 'hardsuit', bottom: { id: 'cargo', colors: { main: '#3a3a36' } }, boots: 'workboots', gloves: 'work', hat: 'hardhat' },
  },
  // has the watch, and has had it for three days
  Officer: {
    features: 'fine',
    body: { height: 1.72, bust: 0.34, shoulders: 0.98, waist: 0.9, hips: 1.0, arms: 0.98, legs: 1.04 },
    colors: { skin: '#8a5a3c', hair: '#16110e', eyes: '#3a2a1c' },
    face: { lashes: 'full', brows: 'thin', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'bun', top: 'officertunic', bottom: { id: 'slacks', colors: { main: '#1d2b3f' } }, boots: 'magboots', hat: 'commset', hip: 'datapad' },
  },
  // first through the airlock, eleven times, and counting
  Marine: {
    features: 'heavy',
    build: 'heroic',
    body: { height: 1.9, shoulders: 1.2, chest: 1.18, waist: 1.04, arms: 1.22, legs: 1.14 },
    colors: { skin: '#c99a78', hair: '#2a2420', eyes: '#4a5a6a' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'frown', stubble: 'light', lines: 'light' },
    condition: 'worn',
    parts: { hair: 'buzz', hat: 'marinehelmet', top: 'marinearmor', bottom: { id: 'techpants', colors: { main: '#23272e' } }, boots: 'sabatons', gloves: 'eva', back: 'carbine', hip: 'grenades', belt: 'techbelt' },
  },
  // nobody saw anything, and the cameras agree
  Infiltrator: {
    features: 'lean',
    build: 'slight',
    body: { height: 1.76, shoulders: 0.98, chest: 0.94, waist: 0.86, arms: 0.98, legs: 1.06 },
    colors: { skin: '#d9ab82', hair: '#e6e1d2', eyes: '#7a5cff' },
    face: { brows: 'thin', eyes: 'narrow', mouth: 'neutral', lines: 'none' },
    parts: { hair: 'short', mask: 'cybermask', top: 'stealthsuit', bottom: { id: 'techpants', colors: { main: '#1b1d22', glow: '#7a5cff' } }, boots: 'runner', gloves: 'datagloves', hip: 'blaster' },
  },
  // keeps the peace on deck nine for whoever pays for deck nine
  Enforcer: {
    features: 'broad',
    build: 'athletic',
    body: { height: 1.82, shoulders: 1.12, chest: 1.1, waist: 1.0, arms: 1.12, legs: 1.06 },
    colors: { skin: '#6a4630', hair: '#16110e', eyes: '#3a2a1c' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'frown', stubble: 'heavy', lines: 'light' },
    parts: { hair: 'buzz', glasses: 'cybervisor', top: 'tacvest', bottom: 'techpants', boots: 'magboots', gloves: 'fingerless', hip: 'blaster', belt: 'techbelt', arms: 'wristcomp' },
  },
  // owns the building, and the one you can see from it
  Executive: {
    features: 'fine',
    frame: 'feminine',
    build: 'slight',
    colors: { skin: '#e8c9a8', hair: '#17151a', eyes: '#4a6a7a' },
    face: { lashes: 'full', brows: 'thin', mouth: 'neutral' },
    parts: { hair: 'bob', top: 'corpsuit', bottom: { id: 'slacks', colors: { main: '#22252b' } }, boots: 'ankle', hip: 'datapad' },
  },
  // nine deliveries a night, and never the same way twice
  Streetkid: {
    features: 'round',
    build: 'slight',
    colors: { skin: '#a8714a', hair: '#1c1512', eyes: '#3a2618' },
    face: { brows: 'soft', mouth: 'smile' },
    condition: 'worn',
    parts: { hair: 'short', hat: { id: 'beanie', colors: { main: '#3a3d45' } }, top: 'lighthoodie', bottom: 'cargo', boots: 'combat', hip: 'pouches' },
  },
  // knows a man who knows a man; is usually both of them
  Fixer: {
    features: 'lean',
    build: 'athletic',
    colors: { skin: '#c9966a', hair: '#d8d4cc', eyes: '#8a6a2a' },
    face: { brows: 'thin', eyes: 'narrow', mouth: 'smile', stubble: 'light' },
    parts: { hair: 'quiff', glasses: 'visor', top: 'asymcoat', bottom: { id: 'slacks', colors: { main: '#1c1a1f' } }, boots: 'combat', gloves: { id: 'short', colors: { main: '#17151a' } } },
  },
  // has not seen a sky in four years, and has not noticed
  Researcher: {
    features: 'fine',
    frame: 'feminine',
    build: 'slight',
    colors: { skin: '#c9966a', hair: '#1c1512', eyes: '#3a2a1c' },
    face: { lashes: 'full', brows: 'thin', mouth: 'neutral' },
    parts: { hair: 'bun', glasses: 'round', top: 'labtunic', bottom: { id: 'leggings', colors: { main: '#3a4650', stripe: '#7fa3b8' } }, boots: 'ankle', hip: 'datapad' },
  },
  // speaks for nine worlds, and listens for a tenth
  Envoy: {
    features: 'long',
    age: 'elder',
    build: 'average',
    colors: { skin: '#8a5a3c', hair: '#c9c4b8', eyes: '#3a2a1c' },
    face: { brows: 'thin', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'short', top: 'envoyrobe', bottom: 'briefs', boots: 'ankle' },
  },
  // has a steadier hand under fire than at the mess table
  Corpsman: {
    features: 'round',
    build: 'average',
    frame: 'feminine',
    colors: { skin: '#8a5a3c', hair: '#16110e', eyes: '#3a2618' },
    face: { brows: 'thin', mouth: 'neutral' },
    parts: { hair: 'bun', glasses: 'visor', top: 'medicarmor', bottom: { id: 'techpants', colors: { main: '#d9dcd8' } }, boots: 'magboots', gloves: { id: 'latex', colors: { main: '#2f9a8c' } }, hip: 'cells' },
  },
  // three days ahead of the column, and glad of it
  Pathfinder: {
    features: 'square',
    build: 'athletic',
    colors: { skin: '#d9a57e', hair: '#6a4a2c', eyes: '#4a6a5a' },
    face: { brows: 'thick', mouth: 'neutral', stubble: 'light' },
    condition: 'worn',
    parts: { hair: 'short', glasses: 'visor', top: 'scoutarmor', bottom: 'cargo', boots: 'combat', back: 'backpack', hip: 'blaster' },
  },
  // checks nine hundred passes a shift, and reads none of them
  Sentinel: {
    features: 'broad',
    build: 'athletic',
    colors: { skin: '#c99a78', hair: '#2a2420', eyes: '#4a5a6a' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'buzz', glasses: 'cybervisor', top: 'securityarmor', bottom: { id: 'techpants', colors: { main: '#23272e' } }, boots: 'magboots', gloves: { id: 'short', colors: { main: '#17151a' } }, belt: 'techbelt', hip: 'blaster' },
  },
  // was switched on in a warehouse, and has been polite about it ever since
  Android: {
    features: 'even',
    build: 'slight',
    colors: { skin: '#cfd3d8', hair: '#2a2e35', eyes: '#45d6ff' },
    face: { brows: 'thin', mouth: 'neutral', lines: 'none' },
    parts: { hair: 'buzz', mask: 'faceplate', top: { id: 'bodysuit', colors: { side: '#e6e8ea' } }, bottom: 'skinsuit', boots: 'magboots', neck: 'techcollar', arms: 'wristcomp' },
  },
  // was switched on eleven days ago, and is still deciding what it thinks of rain
  Synthetic: {
    features: 'even',
    build: 'slight',
    frame: 'feminine',
    body: { height: 1.7, bust: 0.3, shoulders: 0.94, waist: 0.88, hips: 1.0 },
    colors: { skin: '#cfd3d8', hair: '#e9edf2', eyes: '#45d6ff', mouth: '#9aa3ad' },
    face: { lashes: 'full', brows: 'thin', eyes: 'tall', mouth: 'neutral', lines: 'none' },
    parts: { hair: 'bob', top: { id: 'tank', colors: { main: '#e6e8ea' } }, bottom: { id: 'shorts', colors: { main: '#3a4048' } }, marks: 'panels' },
  },
  // walks deck four from end to end, and knows which doors to knock on twice
  Proctor: {
    features: 'square',
    build: 'average',
    body: { height: 1.78, shoulders: 1.06, chest: 1.04, waist: 1.02, arms: 1.02, legs: 1.02 },
    colors: { skin: '#a8714a', hair: '#1c1512', eyes: '#3a2618' },
    face: { brows: 'thick', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'buzz', hat: 'patrolhelm', top: 'patroljacket', bottom: { id: 'slacks', colors: { main: '#1d2738' } }, boots: 'magboots', gloves: { id: 'short', colors: { main: '#17191d' } }, belt: 'techbelt', hip: 'blaster' },
  },
  // has been on both sides of the same war, and was paid late by each
  Mercenary: {
    features: 'heavy',
    build: 'heroic',
    body: { height: 1.86, shoulders: 1.16, chest: 1.14, waist: 1.04, arms: 1.16, legs: 1.08 },
    colors: { skin: '#c99a78', hair: '#6a4a2c', eyes: '#4a6a5a' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'frown', stubble: 'heavy', lines: 'light' },
    condition: 'worn',
    parts: { hair: 'short', top: 'mercrig', bottom: 'cargo', boots: 'combat', gloves: 'fingerless', back: 'carbine', hip: 'grenades', belt: 'techbelt' },
  },
  // brings them back breathing, because the dead ones pay half
  Skiptracer: {
    features: 'hawk',
    frame: 'feminine',
    build: 'athletic',
    colors: { skin: '#8a5a3c', hair: '#16110e', eyes: '#8a6a2a' },
    face: { lashes: 'full', brows: 'thin', eyes: 'narrow', mouth: 'neutral' },
    condition: 'worn',
    parts: { hair: 'bun', mask: 'cybermask', top: { id: 'mercrig', colors: { main: '#3a3f47', plate: '#59664f', shirt: '#23272e', accent: '#e0b020' } }, bottom: { id: 'techpants', colors: { main: '#23272e' } }, boots: 'combat', gloves: 'fingerless', hip: 'blaster', arms: 'wristcomp' },
  },
  // suited up four hours before the burn, and will not sit down in it
  Spacer: {
    features: 'round',
    frame: 'feminine',
    build: 'average',
    colors: { skin: '#e8c9a8', hair: '#8a4a2a', eyes: '#4a6a7a' },
    face: { lashes: 'full', brows: 'soft', mouth: 'smile' },
    parts: { hair: 'bob', top: 'pressuresuit', bottom: { id: 'eva', colors: { main: '#d9772b', patch: '#e6e8ea' } }, boots: { id: 'magboots', colors: { main: '#3a3f47' } }, gloves: { id: 'eva', colors: { main: '#3a3f47', patch: '#b9bec6' } } },
  },
  // took the oath at nineteen, and has kept every word of it but one
  Templar: {
    features: 'long',
    build: 'athletic',
    colors: { skin: '#8a5a3c', hair: '#16110e', eyes: '#3a2a1c' },
    face: { brows: 'thick', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'buzz', beard: 'full', top: 'orderrobe', bottom: { id: 'techpants', colors: { main: '#23272e' } }, boots: 'sabatons', gloves: 'gauntlets' },
  },
};
