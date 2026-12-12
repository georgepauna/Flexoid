import { DEG, lerp, smoothstep, TAU } from '../core/math';
import { Ctx, themed } from './types';
import { BACK, band, creases, finer, FRONT, INK, LAYER, near, patch, piping, ridge, rivets, seatCover, strokes, torsoEase } from './util';
import { armCover, bodice, bodyLines, collarTrim, cuffs, Fit, fitted, fittedSleeves, Line, neckline, openFront, torsoCover } from './tops';
import { legLines } from './bottoms';
import { BREAST_POCKETS, breastPocket } from './pockets';
import { button, buttonRow, rings, sleevesM, turnCollar } from './modern';
import { dome, gapOf, lineOf } from './hats';

const registerPart = themed('modern');

/**
 * What people wear now when nothing is asked of them, and what the commonest trades put on: the wardrobe a street,
 * a kitchen or an office is dressed from. Cut with the helpers of `tops.ts` and `modern.ts`, on the same layers.
 */

registerPart({
  id: 'polo',
  slot: 'top',
  label: 'Polo shirt',
  about: 'A short-sleeved knit shirt with a soft turned collar, three buttons at the throat and ribbed sleeve ends: a shop floor, a golf course, a day off.',
  walks: ['townsfolk', 'labourer', 'gentry', 'traveller'],
  themes: ['modern', 'scifi'],
  tags: ['ease', 'halfsleeves'],
  channels: { main: { label: 'Piqué', color: '#2f6b5a', kind: 'knit' }, trim: { label: 'Collar & sleeve ends', color: '#e9edf0', kind: 'knit' }, buttons: { label: 'Buttons', color: '#d9d4c4', kind: 'plastic' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top, ease = torsoEase(c);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    const neck: Line = (th) => t.m('neckBase', -0.012 - 0.026 * near(th, FRONT, 0.4));
    const hem = t.m('hips', 0.03);
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    band(c, 'main', 'torso', hem, hem + 0.02 / L, O + 0.0005, 0.002);
    // the placket: a short strip from the throat, three buttons on it
    const p1 = neck(FRONT) - 0.004 / L, p0 = p1 - 0.105 / L;
    ridge(c, 'trim', 'torso', p0, p1, FRONT, 0.075, (_k, th, tt) => fit(th, tt), 0.003, 40);
    buttonRow(c, 'buttons', lerp(p0, p1, 0.14), lerp(p0, p1, 0.9), 3, FRONT, (th, tt) => fit(th, tt) + 0.0034, 0.0058);
    turnCollar(c, 'trim', O, { gap: 0.13, leaf: 0.028, point: 0.03, roll: 0.009 });
    bodyLines(c, 'ink', fit, hem, { front: 0.075 });
    const end = c.t.armL.m('bicep', 0.03);
    const sl = fitted(c, O - 0.001, { tight: 0.003, slack: 0.001 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    if (!c.ragged) cuffs(c, 'trim', end, sl(0, end) + 0.0006, 0.022, 0.0028);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('bicep', 0.03))],
});

registerPart({
  id: 'rollneck',
  slot: 'top',
  label: 'Roll-neck jumper',
  about: 'A close knitted jumper with a rolled collar up to the chin, ribbed at the wrists and the hem: a sailor, a student, a thief in a film.',
  walks: ['townsfolk', 'learned', 'rogue', 'traveller', 'performer'],
  themes: ['modern', 'scifi', 'wasteland'],
  tags: ['ease', 'sleeves'],
  channels: { main: { label: 'Knit', color: '#2b2e33', kind: 'knit' }, trim: { label: 'Collar & ribbing', color: '#25282c', kind: 'knit' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.top + 0.002, ease = torsoEase(c);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    const neck = neckline(c, -0.012);
    const hem = t.m('hips', 0.02), hemTop = t.m('hips', 0.065);
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    const ribs = 40, rib = (th: number) => 0.0008 * Math.cos(th * ribs);
    if (!c.ragged) c.loft('trim', 'torso', { from: hem - 0.002 / L, to: hemTop, steps: 5, cols: ribs * 2, offset: (k, th, tt) => fit(th, tt) + 0.0005 + 0.0035 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) + rib(th) });
    // the collar: a tube up the neck, folded down on itself
    c.loft('trim', 'torso', {
      from: (th) => neck(th) - 0.014 / L,
      to: t.m('neckBase', 0.05),
      steps: 7,
      cols: 48,
      lipEnd: 0.006,
      offset: (k, th) => LAYER.top - 0.002 + 0.0085 * Math.sin(Math.PI * Math.min(1, k * 1.1)) ** 0.7 + 0.0006 * Math.cos(th * 24),
    });
    bodyLines(c, 'ink', fit, hemTop);
    const wrist = arm.m('wrist', -0.012);
    const sl = fitted(c, O - 0.001, { tight: 0.004, slack: 0.005, folds: 0.0035 });
    fittedSleeves(c, 'main', wrist, sl, { ink: 'ink', neck });
    if (!c.ragged) cuffs(c, 'trim', wrist, sl(0, wrist) - 0.0015, 0.04, 0.0045);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.02), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'puffer',
  slot: 'top',
  label: 'Puffer jacket',
  about: 'A quilted down jacket zipped to a stand collar, in fat horizontal tubes, with elastic at the wrists and the hem: a cold street, a school run, a mountain car park.',
  walks: ['townsfolk', 'labourer', 'traveller', 'rogue'],
  themes: ['modern', 'scifi', 'wasteland'],
  tags: ['outer', 'padded', 'ease', 'thicksleeves'],
  channels: { main: { label: 'Shell', color: '#c2532f' }, trim: { label: 'Collar lining & binding', color: '#2b2e33' }, zip: { label: 'Zip', color: '#b8b4a8', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer, ease = torsoEase(c);
    const hem = t.m('belt', -0.04);
    const neck: Line = (th) => t.m('neckBase', 0.004 - 0.014 * near(th, FRONT, 0.5));
    // tubes of down: the shell swells between seams that run round the body every 6.5 cm
    const pitch = 0.065 / L, puff = (tt: number) => Math.abs(Math.sin((Math.PI * (tt - hem)) / pitch)) ** 0.55;
    const fit: Fit = (th, tt) => O + ease(th, tt) + 0.009 * puff(tt);
    c.loft('main', 'torso', { from: hem, to: neck, offset: (_k, th, tt) => fit(th, tt), lipStart: 0.008, lipEnd: 0.006, rows: 64 });
    const seams: number[] = [];
    for (let tt = hem + pitch; tt < t.m('shoulder', -0.02); tt += pitch) seams.push(tt);
    rings(c, 'ink', 'torso', seams, (th, tt) => O + ease(th, tt) + 0.0012, 0.0016);
    if (!c.ragged) band(c, 'trim', 'torso', hem - 0.004 / L, hem + 0.016 / L, O - 0.002, 0.004);
    // a stand collar, padded, its lining showing at the open throat
    c.loft('main', 'torso', { from: (th) => neck(th) - 0.012 / L, to: t.m('neckBase', 0.05), theta: [FRONT + 0.1, FRONT + TAU - 0.1], steps: 6, lipEnd: 0.008, offset: (k) => O - 0.003 + 0.011 * Math.sin(Math.PI * Math.min(1, k * 1.05)) ** 0.6 });
    c.loft('trim', 'torso', { from: (th) => neck(th) - 0.012 / L, to: t.m('neckBase', 0.044), steps: 3, offset: (k) => O - 0.006 - 0.002 * k });
    // the zip, under a narrow flap, and its pull at the top
    const z1 = neck(FRONT) - 0.002 / L;
    ridge(c, 'trim', 'torso', hem, z1, FRONT, 0.07, (_k, th, tt) => fit(th, tt), 0.0022, 70);
    strokes(c, 'zip', 'torso', (th, tt) => fit(th, tt) + 0.0028, [[hem + 0.004 / L, z1, FRONT, FRONT]], { taper: false, width: 0.0032, n: 40 });
    // zipped hand pockets, slanted
    for (const s of [1, -1]) piping(c, 'zip', 'torso', (f) => [t.m('belt', 0.035) + (0.075 * (f - 0.5)) / L, FRONT + s * (0.55 + 0.16 * f)], (th, tt) => fit(th, tt) + 0.0008, 0.0022, 6, 4);
    // sleeves in the same tubes
    const end = arm.m('wrist', -0.012), ap = 0.06 / AL;
    const sl: Fit = (_th, tt) => O - 0.004 + 0.008 * Math.abs(Math.sin((Math.PI * tt) / ap)) ** 0.55 * smoothstep(0.02, 0.1, tt);
    sleevesM(c, 'main', end, sl, { rows: 60, neck });
    c.sides((side) => {
      const tube = c.tube('arm', side), at: number[] = [];
      for (let tt = ap * 2; tt < end - ap / 2; tt += ap) at.push(tt);
      rings(c, 'ink', tube, at, O - 0.003, 0.0015);
      if (!c.ragged) band(c, 'trim', tube, end - 0.022 / AL, end + 0.004 / AL, O - 0.006, 0.0035);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('belt', -0.02), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'denim',
  slot: 'top',
  label: 'Denim jacket',
  about: 'A short denim jacket worn open over a tee, with two buttoned breast pockets, a pointed collar and stitched seams down the front: anyone young, and anyone who was once.',
  walks: ['townsfolk', 'labourer', 'rogue', 'traveller', 'performer'],
  themes: ['modern', 'wasteland'],
  keeps: BREAST_POCKETS,
  tags: ['outer', 'open', 'ease', 'thicksleeves'],
  channels: { main: { label: 'Denim', color: '#4f6f96', kind: 'denim' }, trim: { label: 'Collar & cuffs', color: '#46638a', kind: 'denim' }, shirt: { label: 'Tee', color: '#e7e3da' }, buttons: { label: 'Buttons', color: '#b79a54', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.outer, gap = 0.28, ease = torsoEase(c);
    const hem = t.m('belt', -0.015);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    openFront(c, { hem, gap, offset: O, sleeveTo: arm.m('wrist', -0.012), sleeveOffset: O - 0.004, collar: 0, hemBand: true, cuffChannel: 'trim', ease, rows: 22, shirtFront: gap + 0.5, shirtTail: true });
    turnCollar(c, 'trim', O + 0.001, { gap: gap + 0.02, leaf: 0.034, point: 0.03, roll: 0.012, spread: 0.8 });
    for (const s of [1, -1]) {
      // a buttoned pocket flap on each breast, a seam from under it to the hem, and the buttons down that front
      const th = FRONT + s * (gap + 0.3), p1 = t.m('chest', 0.03), p0 = t.m('chest', -0.04);
      patch(c, 'main', 'torso', p0, p1, th - 0.17, th + 0.17, (_k, a, tt) => fit(a, tt), 0.003, 4);
      piping(c, 'ink', 'torso', (f) => [p0 - (0.012 * Math.sin(Math.PI * f)) / L, th - 0.17 + 0.34 * f], (a, tt) => fit(a, tt) + 0.0034, 0.0012, 6, 4);
      button(c, 'buttons', p0 + 0.012 / L, th, fit(th, p0) + 0.0036, 0.0055);
      breastPocket(c, p1, th, fit(th, p1));
      strokes(c, 'ink', 'torso', (a, tt) => fit(a, tt) + 0.0005, [[p0 - 0.006 / L, hem + 0.03 / L, th, th + s * 0.04]], { taper: false, width: 0.0013, n: 10 });
      if (s > 0) buttonRow(c, 'buttons', hem + 0.02 / L, t.m('chest', 0.06), 5, FRONT + s * (gap + 0.045), (a, tt) => fit(a, tt) + 0.003, 0.0058, 3);
    }
    // a yoke seam across the back and two down from it
    const yoke = t.m('shoulder', -0.06);
    strokes(c, 'ink', 'torso', fit, [[yoke, yoke, BACK - 1.0, BACK + 1.0]], { taper: false, width: 0.0016, n: 12 });
    strokes(c, 'ink', 'torso', fit, [[yoke, hem + 0.03 / L, BACK - 0.42, BACK - 0.3], [yoke, hem + 0.03 / L, BACK + 0.42, BACK + 0.3]], { taper: false, width: 0.0013, n: 10 });
    c.sides((side) => rivets(c, 'buttons', c.tube('arm', side), arm.m('wrist', -0.03), [205 * DEG], O - 0.0005, 0.0048));
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('collar', -0.025)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'chefcoat',
  slot: 'top',
  label: "Chef's coat",
  about: 'A white double-breasted cook\'s jacket with two rows of knot buttons, a low stand collar and the cuffs turned back: a cook at the pass of any kitchen that has one.',
  walks: ['labourer', 'townsfolk'],
  themes: ['modern', 'scifi'],
  tags: ['outer', 'ease', 'thicksleeves'],
  channels: { main: { label: 'Cotton', color: '#f1efe8' }, trim: { label: 'Piping & cuffs', color: '#dcd8cc' }, buttons: { label: 'Knot buttons', color: '#2b2e33', kind: 'felt' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.001, ease = torsoEase(c);
    const hem = t.m('hips', 0.0);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    const neck: Line = (th) => t.m('neckBase', -0.004 - 0.016 * near(th, FRONT, 0.4));
    c.loft('main', 'torso', { from: hem, to: neck, offset: (_k, th, tt) => fit(th, tt), lipStart: 0.008, lipEnd: 0.006, rows: 30 });
    // the front laps over to the wearer's right: its edge, piped, from the collar down, and a row of buttons either side of the middle
    const edge = FRONT - 0.36, top = neck(FRONT) - 0.012 / L;
    ridge(c, 'trim', 'torso', hem + 0.004 / L, top, edge, 0.035, (_k, th, tt) => fit(th, tt), 0.0028, 50);
    for (const s of [1, -1]) buttonRow(c, 'buttons', t.m('belt', 0.02), t.m('chest', 0.035), 5, FRONT + s * 0.25, (th, tt) => fit(th, tt) + 0.003, 0.0062, s + 2);
    // a low stand collar, open at the throat
    c.loft('main', 'torso', { from: (th) => neck(th) - 0.01 / L, to: t.m('neckBase', 0.03), theta: [FRONT + 0.12, FRONT + TAU - 0.12], steps: 5, lipEnd: 0.006, offset: (k) => O - 0.004 + 0.0045 * Math.sin(Math.PI * Math.min(1, k * 1.1)) + 0.002 * k });
    bodyLines(c, 'ink', fit, t.m('hips', 0.04), { front: 0.0 });
    // a thermometer pocket on the left sleeve, and the cuffs turned back
    const end = arm.m('wrist', -0.02);
    const sl = fitted(c, O - 0.003, { tight: 0.003, slack: 0.006, folds: 0.004 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      if (!c.ragged) band(c, 'trim', tube, end - 0.06 / AL, end + 0.004 / AL, sl(0, end) + 0.0005, 0.004);
      if (sgn > 0) {
        patch(c, 'main', tube, arm.m('bicep', -0.01), arm.m('bicep', 0.06), 60 * DEG, 110 * DEG, (_k, th, tt) => sl(th, tt), 0.003, 4);
        strokes(c, 'ink', tube, (th, tt) => sl(th, tt) + 0.0034, [[arm.m('bicep', 0.0), arm.m('bicep', 0.055), 85 * DEG, 85 * DEG]], { taper: false, width: 0.0012 });
      }
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.02), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.02))],
});

registerPart({
  id: 'leggings',
  slot: 'bottom',
  label: 'Leggings',
  about: 'Close stretch leggings to the ankle with a wide waistband and a stripe down each side: a run, a gym, a sofa.',
  walks: ['townsfolk', 'performer', 'traveller'],
  themes: ['modern', 'scifi'],
  frame: 'feminine',
  tags: ['trousers'],
  channels: { main: { label: 'Stretch', color: '#2b2e33', kind: 'knit' }, stripe: { label: 'Side stripe', color: '#c2532f', kind: 'knit' }, band: { label: 'Waistband', color: '#232629', kind: 'knit' }, ink: INK },
  build(c) {
    const H = LAYER.under + 0.0022, torso = c.t.torso, leg = c.t.legL, L = leg.length;
    const top = torso.m('belt', 0.03), end = leg.m('ankle', -0.03), knee = leg.m('knee');
    c.loft('main', 'torso', { from: 0, to: top, offset: H, lipEnd: 0.005, rows: 60, cols: 28 });
    band(c, 'band', 'torso', top - 0.05, top + 0.002, H, 0.0022);
    const fold = creases(leg, knee, BACK, 0.0018);
    const off = (th: number, t: number) => H + (t > 0 ? fold(th, t) : 0);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      // cut off above the knee on one leg when they are done for
      const cut = c.torn && sgn < 0, to = cut ? leg.m('knee', -0.07) : end;
      c.loft('main', tube, { from: 0, to, offset: (_k, th, t) => off(th, t), rows: finer(leg, knee, 26, 0.12), lipEnd: 0.003 });
      const out = sgn > 0 ? 0 : Math.PI;
      strokes(c, 'stripe', tube, (th, t) => off(th, t) + 0.0006, [[leg.m('hip', 0.05), to - 0.012 / L, out, out]], { taper: false, width: 0.011, n: 22 });
      legLines(c, 'ink', tube, sgn, off, to, { seam: false, knee: !cut });
    });
  },
  covers: (c) => {
    const leg = c.t.legL;
    return [seatCover(c, c.t.torso.m('belt', 0.03)), { tube: 'legL', from: 0, to: leg.m('ankle', -0.05) }, { tube: 'legR', from: 0, to: c.torn ? leg.m('knee', -0.09) : leg.m('ankle', -0.05) }];
  },
});

registerPart({
  id: 'toque',
  slot: 'hat',
  label: "Chef's toque",
  about: 'A tall white pleated cook\'s hat that billows over a stiff band: the head of a kitchen, and whoever wants to look it.',
  walks: ['labourer'],
  themes: ['modern'],
  channels: { main: { label: 'Crown', color: '#f1efe8' }, band: { label: 'Band', color: '#e4e1d6' } },
  hat: { hair: 'tuck', line: 0.7 },
  build(c) {
    const hs = c.d.hs, line = lineOf(c), GAP = gapOf(c, line - 0.05);
    // the crown: pleated straight up out of the band, then blown out and flopped a little to one side
    dome(c, 'main', line + 0.02, (_k, th, t) => GAP + 0.001 + 0.0025 * hs * Math.cos(th * 16) * (1 - smoothstep(0.9, 1, t)), (p, _k, _th, t) => {
      const k = smoothstep(line + 0.02, 1, t);
      p.y += 0.2 * hs * k;
      const out = 1 + 0.32 * Math.sin(Math.PI * Math.min(1, k * 1.15)) ** 1.5;
      p.x = p.x * out + 0.02 * hs * k * k;
      p.z *= out;
    }, 40);
    c.loft('band', 'head', { from: line - 0.05, to: line + 0.05, steps: 4, lipStart: 0.004, offset: GAP + 0.003 });
  },
});
