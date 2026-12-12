import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import { Ctx, themed } from './types';
import { BACK, band, creases, finer, FRONT, HIP_LENGTH, INK, LAYER, legCover, near, patch, piping, ridge, rivets, seat, seatCover, skirt, skirtLines, strokes, torsoEase, trouserLegs, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bodyLines, bustLines, collarTrim, cuffs, Fit, fitted, fittedSleeves, Line, neckline, openFront, strapLine, torsoCover } from './tops';
import { legLines, outer, tailoring } from './bottoms';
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

registerPart({
  id: 'blazer',
  slot: 'top',
  label: 'Blazer',
  about: 'A single-breasted jacket with notched lapels, two buttons and patch pockets, worn open over a shirt: an office, a school, a dinner, anyone who was told to look smart.',
  walks: ['townsfolk', 'gentry', 'learned', 'performer', 'traveller'],
  themes: ['modern', 'scifi'],
  tags: ['outer', 'open', 'ease', 'thicksleeves'],
  channels: { main: { label: 'Cloth', color: '#27344f', kind: 'felt' }, trim: { label: 'Lapels', color: '#222d45', kind: 'felt' }, shirt: { label: 'Shirt', color: '#eef0f2' }, buttons: { label: 'Buttons', color: '#c9a44a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.outer, gap = 0.22, ease = torsoEase(c);
    const hem = t.m('hips', -0.015);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    openFront(c, { hem, gap, offset: O, sleeveTo: arm.m('wrist', -0.01), sleeveOffset: O - 0.004, collar: 0, ease, rows: 26, shirtFront: gap + 0.5 });
    turnCollar(c, 'trim', O + 0.001, { gap: gap + 0.02, leaf: 0.05, point: 0.05, roll: 0.012, spread: 1.0 });
    buttonRow(c, 'buttons', t.m('belt', 0.035), t.m('waist', 0.0), 2, FRONT + gap + 0.045, (a, tt) => fit(a, tt) + 0.003, 0.0065, 7);
    for (const s of [1, -1]) {
      // a patch pocket on each hip, and one on the left breast
      const th = FRONT + s * (gap + 0.42), p1 = t.m('belt', 0.035), p0 = t.m('belt', -0.05);
      patch(c, 'main', 'torso', p0, p1, th - 0.2, th + 0.2, (_k, a, tt) => fit(a, tt), 0.003, 4);
      strokes(c, 'ink', 'torso', (a, tt) => fit(a, tt) + 0.0034, [[p1 - 0.01 / L, p1 - 0.01 / L, th - 0.19, th + 0.19]], { taper: false, width: 0.0012, n: 6 });
      c.sides((side) => rivets(c, 'buttons', c.tube('arm', side), arm.m('wrist', -0.03 - 0.012 * (s + 1)), [205 * DEG], O - 0.0005, 0.0042));
    }
    const bp = t.m('chest', 0.01);
    strokes(c, 'ink', 'torso', (a, tt) => fit(a, tt) + 0.0006, [[bp, bp, FRONT + gap + 0.22, FRONT + gap + 0.5]], { taper: false, width: 0.0016, n: 6 });
    // a seam down the middle of the back, to a vent
    strokes(c, 'ink', 'torso', fit, [[t.m('shoulder', -0.04), hem + 0.01 / L, BACK, BACK]], { taper: false, width: 0.0014, n: 14 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('collar', -0.025)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'blouse',
  slot: 'top',
  label: 'Blouse',
  about: 'A light blouse with a small collar, a row of little buttons and full sleeves gathered into a cuff below the elbow, tucked in at the waist: a desk, a classroom, a Sunday.',
  walks: ['townsfolk', 'gentry', 'learned', 'performer'],
  themes: ['modern', 'historic'],
  frame: 'feminine',
  tags: ['ease', 'longsleeve'],
  channels: { main: { label: 'Cloth', color: '#e9e2ef' }, trim: { label: 'Collar & cuffs', color: '#d6cde0' }, buttons: { label: 'Buttons', color: '#b9a8c9', kind: 'plastic' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top, ease = torsoEase(c);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    const neck: Line = (th) => t.m('neckBase', -0.012 - 0.04 * near(th, FRONT, 0.35));
    const hem = t.m('hips', 0.03);
    c.loft('main', 'torso', { from: hem, to: neck, offset: (_k, th, tt) => fit(th, tt), lipStart: 0.006, lipEnd: 0.005, rows: 30 });
    turnCollar(c, 'trim', O + 0.001, { gap: 0.1, leaf: 0.026, point: 0.016, roll: 0.008, spread: 0.6 });
    strokes(c, 'ink', 'torso', (a, tt) => fit(a, tt) + 0.0005, [[hem + 0.03 / L, neck(FRONT) - 0.008 / L, FRONT + 0.035, FRONT + 0.035]], { taper: false, width: 0.0012, n: 14 });
    buttonRow(c, 'buttons', t.m('belt', 0.05), neck(FRONT) - 0.03 / L, 5, FRONT, (a, tt) => fit(a, tt) + 0.002, 0.0042, 11);
    bustLines(c, 'ink', fit);
    bodyLines(c, 'ink', fit, t.m('hips', 0.05), { front: 0.0 });
    // sleeves that fill out below the shoulder and are gathered into a band
    const end = arm.m('elbow', 0.1), el = arm.m('elbow');
    const sl = fitted(c, O, { tight: 0.003, slack: 0.006 });
    const full: Fit = (th, tt) => sl(th, tt) + 0.014 * Math.sin(Math.PI * clamp((tt - arm.m('bicep', -0.04)) / (end - arm.m('bicep', -0.04)), 0, 1)) * (1 - 0.5 * near(th, 90 * DEG, 1.2));
    fittedSleeves(c, 'main', end, full, { ink: 'ink', lip: 0.004, neck });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      band(c, 'trim', tube, end - 0.028 / AL, end + 0.003 / AL, sl(0, end) + 0.0006, 0.003);
      strokes(c, 'ink', tube, (th, tt) => full(th, tt) + 0.0004, [0, 1, 2, 3, 4].map((i): [number, number, number, number] => [end - 0.07 / AL, end - 0.03 / AL, i * 1.25 + 0.3, i * 1.25 + 0.3]), { width: 0.0018 });
      void el;
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.04), c.t.torso.m('collar', -0.06)), ...armCover(c.t.armL.m('elbow', 0.1))],
});

registerPart({
  id: 'sundress',
  slot: 'top',
  label: 'Sundress',
  about: 'A light cotton dress on two narrow straps, close to the waist and flared to the knee, a band of another colour at the hem: a hot day, a garden, a seafront.',
  walks: ['townsfolk', 'performer', 'traveller', 'gentry'],
  themes: ['modern'],
  frame: 'feminine',
  tags: ['skirted', 'lowneck', 'fitted'],
  channels: { main: { label: 'Cotton', color: '#e6b83f' }, trim: { label: 'Straps & hem band', color: '#f4efe2' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top + 0.001;
    const fit: Fit = () => O;
    const waist = t.m('waist', -0.02);
    const line = strapLine(c, 0.11, 0.075, 0.05);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, line, O);
    piping(c, 'trim', 'torso', (f) => [line(f * TAU) - 0.002 / L, f * TAU], O + 0.0006, 0.0028, 48, 4);
    bustLines(c, 'ink', fit);
    strokes(c, 'ink', 'torso', O + 0.0005, [[waist, waist, 0, TAU]], { taper: false, width: 0.0014, n: 40 });
    const shape = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.3 : 0.4), offset: O, flare: 0.24, pleats: 8, pleatDepth: 0.022, cols: 48, ...HIP_LENGTH, bloom: 0.012 };
    skirt(c, 'main', shape);
    if (!c.torn) skirt(c, 'trim', { ...shape, range: [0.9, 0.96], extra: 0.0016, lip: 0 });
    skirtLines(c, 'ink', shape, [FRONT - 0.8, FRONT + 0.35, FRONT + 1.4, BACK - 0.5, BACK + 0.6], [0.15, 0.85]);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.02), c.t.torso.m('chest', 0.01)), ...underBriefsCovers(c)],
});

/** A coat that closes to the neck and has a skirt below the waist: the body, the skirt, the sleeves. Gives back what the rest is laid on. */
export function longCoat(c: Ctx, o: { length: number; flare: number; neck: Line; O: number }): { fit: Fit; shape: Parameters<typeof skirt>[2]; waist: number; sl: Fit } {
  const t = c.t.torso, arm = c.t.armL, { O } = o;
  const waist = t.m('waist', -0.03);
  underBriefs(c, 'main');
  bodice(c, 'main', waist, o.neck, O);
  const shape = { top: t.sOf(waist), hem: c.d.hipY - o.length, offset: O, flare: o.flare, pleats: 4, pleatDepth: 0.012, cols: 48, ...HIP_LENGTH, bloom: 0.005 };
  skirt(c, 'main', shape);
  const sl = fitted(c, O - 0.003, { tight: 0.003, slack: 0.007, folds: 0.004 });
  fittedSleeves(c, 'main', arm.m('wrist', -0.012), sl, { ink: 'ink', neck: o.neck });
  return { fit: () => O, shape, waist, sl };
}
export const coatCovers = (c: Ctx) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.03)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.012))];

registerPart({
  id: 'raincoat',
  slot: 'top',
  label: 'Raincoat',
  about: 'A waterproof coat to the thigh, shut to the chin under a storm flap with press studs, its hood lying on the shoulders and a strap at each cuff: a wet street, a harbour, a school run.',
  walks: ['townsfolk', 'labourer', 'traveller', 'learned'],
  themes: ['modern', 'wasteland'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Oilcloth', color: '#e0b020', kind: 'plastic' }, trim: { label: 'Flap, hood lining & straps', color: '#b88a12', kind: 'plastic' }, buttons: { label: 'Studs', color: '#d9dcdf', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer;
    const neck: Line = (th) => t.m('neckBase', 0.004 - 0.012 * near(th, FRONT, 0.4));
    const { fit, shape, waist, sl } = longCoat(c, { length: 0.31, flare: 0.07, neck, O });
    // the storm flap down the front, studded; it goes on down the skirt
    const edge = FRONT - 0.16, top = neck(FRONT) - 0.008 / L;
    ridge(c, 'trim', 'torso', waist, top, edge, 0.05, (_k, th, tt) => fit(th, tt), 0.003, 40);
    skirt(c, 'trim', { ...shape, theta: [edge - 0.045, edge + 0.045], range: [0, 0.97], extra: 0.0026, lip: 0, cols: 2 });
    buttonRow(c, 'buttons', waist + 0.02 / L, top - 0.02 / L, 4, edge + 0.07, O + 0.003, 0.005, 5);
    // the hood, down: a fat roll round the back of the neck
    c.loft('trim', 'torso', { from: (th) => neck(th) - (0.02 + 0.09 * Math.pow(near(th, BACK, 1.1), 1.4)) / L, to: (th) => neck(th) + 0.016 / L, theta: [FRONT + 0.5, FRONT + TAU - 0.5], steps: 6, cols: 36, offset: (k, th) => O + 0.004 + (0.012 + 0.014 * near(th, BACK, 1.3)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    bodyLines(c, 'ink', fit, waist + 0.02 / L, { front: 0.0 });
    skirtLines(c, 'ink', shape, [FRONT + 1.5, BACK, FRONT - 1.5], [0.1, 0.9]);
    // flapped pockets on the skirt, a strap at each cuff
    for (const s of [1, -1]) skirt(c, 'trim', { ...shape, theta: [FRONT + s * 0.75 - 0.2, FRONT + s * 0.75 + 0.2], range: [0.22, 0.34], extra: 0.003, lip: 0.002, cols: 4 });
    c.sides((side) => {
      const tube = c.tube('arm', side), w = arm.m('wrist', -0.045);
      if (!c.torn) band(c, 'trim', tube, w - 0.012 / AL, w + 0.012 / AL, sl(0, w) + 0.0006, 0.0026);
      rivets(c, 'buttons', tube, w, [200 * DEG], sl(0, w) + 0.003, 0.0042);
    });
  },
  covers: coatCovers,
});

registerPart({
  id: 'trenchcoat',
  slot: 'top',
  label: 'Trench coat',
  about: 'A belted double-breasted coat to the knee with wide lapels, shoulder straps, a storm flap across the back and a buckled belt: an officer of the old wars, a private eye, a reporter in the rain.',
  walks: ['guard', 'gentry', 'learned', 'rogue', 'traveller', 'townsfolk'],
  themes: ['modern', 'wasteland'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Gabardine', color: '#b39a6c' }, trim: { label: 'Collar, belt & straps', color: '#a08858' }, buttons: { label: 'Buttons & buckle', color: '#4a3a28', kind: 'plastic' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer;
    const neck: Line = (th) => t.m('neckBase', -0.006 - 0.06 * Math.pow(near(th, FRONT, 0.55), 1.2));
    const { fit, shape, waist, sl } = longCoat(c, { length: c.torn ? 0.34 : 0.44, flare: 0.16, neck, O });
    turnCollar(c, 'trim', O + 0.001, { gap: 0.16, leaf: 0.055, point: 0.055, roll: 0.014, spread: 1.05 });
    // lapped to the wearer's right: the edge, and two rows of three buttons
    const edge = FRONT - 0.34, top = neck(edge) - 0.01 / L;
    ridge(c, 'main', 'torso', waist, top, edge, 0.04, (_k, th, tt) => fit(th, tt), 0.0028, 40);
    skirt(c, 'main', { ...shape, theta: [edge - 0.04, edge + 0.04], range: [0, 0.98], extra: 0.0028, lip: 0, cols: 2 });
    for (const s of [1, -1]) buttonRow(c, 'buttons', waist + 0.05 / L, t.m('chest', 0.0), 3, FRONT + s * 0.24, O + 0.003, 0.0072, s + 4);
    // the belt, its buckle and its loose end
    band(c, 'trim', 'torso', t.m('waist', -0.05), t.m('waist', -0.012), O + 0.002, 0.004);
    rivets(c, 'buttons', 'torso', t.m('waist', -0.031), [FRONT - 0.06], O + 0.0065, 0.013);
    piping(c, 'trim', 'torso', (f) => [t.m('waist', -0.031 - 0.09 * f * f), FRONT + 0.12 + 0.12 * Math.sqrt(f)], O + 0.0065, 0.0045, 8, 4);
    // straps on the shoulders, the cape over the back, a vent below it
    const yoke = t.m('shoulder', -0.09);
    strokes(c, 'ink', 'torso', O + 0.0006, [[yoke, yoke, BACK - 1.1, BACK + 1.1]], { taper: false, width: 0.002, n: 14 });
    skirtLines(c, 'ink', shape, [BACK, FRONT + 1.5, FRONT - 1.5], [0.2, 0.95]);
    bodyLines(c, 'ink', fit, waist + 0.02 / L, { front: 0.0 });
    c.sides((side) => {
      const tube = c.tube('arm', side), w = arm.m('wrist', -0.05);
      patch(c, 'trim', tube, arm.m('shoulder', -0.02), arm.m('shoulder', 0.05), 70 * DEG, 110 * DEG, (_k, th, tt) => sl(th, tt) + 0.003, 0.003, 4);
      rivets(c, 'buttons', tube, arm.m('shoulder', -0.012), [90 * DEG], sl(0, 0) + 0.0075, 0.0048);
      band(c, 'trim', tube, w - 0.013 / AL, w + 0.013 / AL, sl(0, w) + 0.0006, 0.0028);
    });
  },
  covers: coatCovers,
});

const chinosEnd = (c: Ctx) => c.t.legL.m('ankle', -0.03);
registerPart({
  id: 'chinos',
  slot: 'bottom',
  label: 'Chinos',
  about: 'Straight cotton twill trousers with slant pockets, belt loops and a button at the waist, a little short over the shoe: the trousers of anyone who is neither at work nor at a wedding.',
  walks: ['townsfolk', 'gentry', 'learned', 'labourer', 'traveller', 'performer'],
  themes: ['modern', 'scifi'],
  tags: ['trousers'],
  channels: { main: { label: 'Twill', color: '#b9a37a' }, buttons: { label: 'Button', color: '#6a5a40', kind: 'plastic' }, ink: INK },
  build(c) {
    const B = LAYER.bottom;
    const leg = c.t.legL, L = leg.length;
    const top = seat(c, 'main', B);
    const end = chinosEnd(c), knee = leg.m('knee', 0.01);
    const fold = creases(leg, knee, BACK, 0.003);
    const off = (th: number, t: number) => B + 0.001 + 0.004 * smoothstep(0.08, 0.5, t / end) + (t > 0 ? fold(th, t) : 0);
    trouserLegs(c, 'main', end, (_k, th, t) => off(th, t), 0.006, finer(leg, knee, 26, 0.14));
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      ridge(c, 'main', tube, leg.m('hip', 0.03), end, outer(sgn), 0.07, (_k, th, t) => off(th, t), 0.002, 26);
      legLines(c, 'ink', tube, sgn, off, end, { stack: false });
      if (!c.ragged) strokes(c, 'ink', tube, (th, t) => off(th, t) + 0.0005, [[end - 0.03 / L, end - 0.03 / L, 0, TAU]], { taper: false, width: 0.0012, n: 16 });
    });
    tailoring(c, 'main', top, B, { loops: true, ink: 'ink' });
    // slant pockets, and the button
    for (const s of [1, -1]) piping(c, 'ink', 'torso', (f) => [top - 0.03 / c.t.torso.length - (0.1 * f) / c.t.torso.length, FRONT + s * (0.62 + 0.4 * f)], B + 0.0006, 0.0018, 6);
    rivets(c, 'buttons', 'torso', top - 0.014 / c.t.torso.length, [FRONT], B + 0.002, 0.0055);
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(chinosEnd(c))],
});

registerPart({
  id: 'steelhelmet',
  slot: 'hat',
  label: 'Steel helmet',
  about: 'A shallow steel bowl with a wide brim all round, painted drab and held by a strap under the chin: a soldier in the trenches of the first great war, an air-raid warden in the second.',
  walks: ['guard', 'labourer'],
  themes: ['modern', 'wasteland'],
  channels: { main: { label: 'Painted steel', color: '#5d6547', kind: 'metal' }, trim: { label: 'Rim', color: '#454b35', kind: 'metal' }, strap: { label: 'Chin strap', color: '#6b4a30', kind: 'leather' } },
  hat: { hair: 'tuck', line: 0.74 },
  build(c) {
    c.whole();
    const hs = c.d.hs;
    const line = lineOf(c);
    const g = gapOf(c, line - 0.03) + 0.006 * hs;
    dome(c, 'main', line - 0.02, g, undefined, 40, 16);
    // the brim: wider at the sides than fore and aft, a dent in it once it has seen service
    const out = (k: number, th: number) => g + 0.001 + (0.05 + 0.012 * Math.abs(Math.cos(th))) * hs * Math.pow(1 - k, 1.15) * (c.ragged && near(th, FRONT + 2.1, 0.5) > 0 ? 1 - 0.35 * near(th, FRONT + 2.1, 0.5) : 1);
    c.loft('main', 'head', { from: line - 0.085, to: line - 0.012, rows: 5, cols: 40, lipStart: 0.004, offset: out });
    piping(c, 'trim', 'head', (f) => [line - 0.085, f * TAU], (th) => out(0, th), 0.003 * hs, 40, 4);
    piping(c, 'strap', 'head', (f) => [lerp(line - 0.04, 0.03, Math.sin(Math.PI * f)), FRONT + lerp(-72, 72, f) * DEG], 0.003 * hs, 0.0024, 16, 3);
  },
});
