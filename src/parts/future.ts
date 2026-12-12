import { DEG, lerp, smoothstep, TAU } from '../core/math';
import type { FlexoidConfig } from '../config';
import { themed } from './types';
import { BACK, band, FRONT, HIP_LENGTH, INK, LAYER, near, OWN_THIGH, patch, piping, pleatLines, ridge, rivets, skirt, skirtLines, strokes, torsoEase, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bodyLines, bustLines, Fit, fitted, fittedSleeves, Line, neckline, strapLine, torsoCover } from './tops';
import { dome, gapOf, lineOf } from './hats';

const registerPart = themed('scifi');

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
    void L;
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('collar', -0.01)), ...armCover(c.t.armL.m('wrist', 0.012))],
});

registerPart({
  id: 'tacvest',
  slot: 'top',
  label: 'Cropped tactical vest',
  about: 'A short armoured vest that stops above the waist, with three pouches across the front, webbing on the back, a status light on the breast and a fitted shirt under it: private security, a street enforcer, a bounty hunter between jobs.',
  walks: ['guard', 'rogue', 'traveller', 'labourer'],
  themes: ['scifi', 'modern', 'wasteland'],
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
    piping(c, 'strap', 'torso', (f) => [line(f * TAU) - 0.003 / L, f * TAU], V + 0.0006, 0.003, 48, 4);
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

/** People of the ships, the stations and the streets under them. */
export const FUTURE_PRESETS: Record<string, FlexoidConfig> = {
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
  // three days ahead of the column, and glad of it
  Pathfinder: {
    features: 'square',
    build: 'athletic',
    colors: { skin: '#d9a57e', hair: '#6a4a2c', eyes: '#4a6a5a' },
    face: { brows: 'thick', mouth: 'neutral', stubble: 'light' },
    condition: 'worn',
    parts: { hair: 'short', glasses: 'visor', top: 'scoutarmor', bottom: 'cargo', boots: 'combat', back: 'backpack', hip: 'blaster' },
  },
};
