import { Matrix4, Vector3 } from 'three';
import { sweep } from '../core/builder';
import { clamp, DEG, lerp, noise1, smoothstep, TAU, hyp } from '../core/math';
import { ball, facing, lathe } from '../core/prims';
import { Skin } from '../core/bones';
import type { FlexoidConfig } from '../config';
import { registerPart } from './types';
import { armholeSeam, BACK, band, finer, FRONT, HIP_LENGTH, INK, joint, LAYER, legCover, near, seat, seatCover, OWN_THIGH, patch, piping, pleatLines, ridge, rivets, shoulderCaps, sleeveTube, skinAt, skirt, skirtLines, spread, strokes, topEase, torsoEase, torsoStrokes, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bodyLines, bustLines, collarTrim, cuffs, Fit, fitted, fittedSleeves, Line, neckline, torsoCover, vneck } from './tops';
import { bandFrame, brim, dome, gapOf, lineOf } from './hats';
import { curtain, napeAt, onHead } from './hair';
import { topGap } from './capes';
import { girdle } from './ancient';
import { buttonRow, overShoulder, rings } from './modern';
import { coatCovers, longCoat } from './casual';
import { onTorso, ribbon, torsoSkin } from './back';
import { on, plate, waistGap } from './gear';
import { filed } from './worlds';
const Y = new Vector3(0, 1, 0);


/**
 * The middle ages, beside what `historic.ts` has of them: the cloister, the alehouse and the man-at-arms. Wool and
 * linen in a few strong colours, rope and lacing for fastenings, iron plates behind cloth and rivets through it.
 */

registerPart({
  id: 'habit',
  slot: 'top',
  ...filed('medieval-machine europe'),
  label: 'Monk\'s habit',
  about: 'A long habit of coarse wool to the ankle with wide sleeves, a dark scapular hanging before and behind over it to the hem, the cowl lying in a roll round the neck, and a knotted rope for a belt: a monk, a friar, a hermit, a keeper of books.',
  walks: ['learned', 'traveller'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Habit', color: '#6a5540' }, scapular: { label: 'Scapular & cowl', color: '#30281f' }, cord: { label: 'Rope', color: '#d8cba6', kind: 'straw' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.004;
    const fit: Fit = () => O;
    const neck = neckline(c, 0.012), waist = t.m('waist', -0.03);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    // the scapular: one long strip with a hole for the head, hanging to the hem before and behind
    const W = 0.44;
    for (const mid of [FRONT, BACK]) bodice(c, 'scapular', waist, neck, O + 0.003, [mid - W, mid + W], 20, 8);
    // the cowl, thrown back: a thick roll round the neck that hangs to a point between the shoulders
    c.loft('scapular', 'torso', { from: (th) => neck(th) - (0.045 + 0.1 * Math.pow(near(th, BACK, 0.9), 1.5)) / L, to: (th) => neck(th) + 0.014 / L, steps: 6, cols: 44, offset: (k, th) => O + 0.004 + (0.013 + 0.008 * near(th, BACK, 1.2)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('chest', 0.07), t.m('chest', 0.03), 1.4, 0.85], [t.m('waist', 0.08), t.m('waist', 0.04), 1.35, 0.7]]);
    const shape = { top: t.sOf(waist), hem: 0.06, offset: O, flare: 0.26, pleats: 6, pleatDepth: 0.035, sharp: true, cols: 48, rows: 16, clear: 0.034, seat: 0.09, bloom: 0.005, ...OWN_THIGH };
    skirt(c, 'main', shape);
    // (its edges on the skirt's own columns, and as long as the skirt is, row for row, so that it folds exactly as the cloth under it does and never lets it through)
    const SW = (4 * TAU) / shape.cols;
    for (const mid of [FRONT, BACK]) skirt(c, 'scapular', { ...shape, theta: [mid - SW, mid + SW], extra: 0.005, lip: 0.004, cols: 8 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.2, 0.9]);
    girdle(c, 'cord', t.m('waist', -0.028), O + 0.0065, 0.0055, 0.3);
    // sleeves that widen from the elbow to a deep hanging cuff the hands are folded into
    const end = arm.m('wrist', 0.0), el = arm.m('elbow');
    const bell: Fit = (th, tt) => {
      const k = smoothstep(el - 0.08 / AL, end, tt);
      return O - 0.006 + 0.02 * k + 0.06 * Math.pow(k, 1.6) * Math.pow(near(th, 270 * DEG, 1.5), 1.3);
    };
    shoulderCaps(c, 'main', bell(90 * DEG, arm.m('shoulder')), neck);
    c.sides((side) => {
      const tube = c.tube('arm', side);
      sleeveTube(c, 'main', tube, end, bell, { lip: 0.009, rows: 28 });
      joint(c, 'ink', tube, el, 0, bell, { count: 3, reach: 0.04, arc: 1.2 });
      strokes(c, 'ink', tube, bell, [[el + 0.02 / AL, end - 0.05 / AL, 235 * DEG, 250 * DEG], [el + 0.05 / AL, end - 0.04 / AL, 305 * DEG, 292 * DEG]], { width: 0.003 });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.085)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', 0))],
});

registerPart({
  id: 'kirtle',
  slot: 'top',
  ...filed('medieval renaissance europe'),
  label: 'Laced kirtle',
  about: 'A woollen kirtle with a close bodice laced up the front over a linen shift, the shift showing at the square neck and in long sleeves, and a full skirt to the ankle: a townswoman, an alewife, a farmer\'s daughter on a feast day.',
  walks: ['townsfolk', 'labourer', 'performer', 'gentry'],
  frame: 'feminine',
  tags: ['skirted', 'longsleeve', 'fitted'],
  channels: { main: { label: 'Kirtle', color: '#7a2f3a' }, shift: { label: 'Shift', color: '#e6dfcc' }, lace: { label: 'Lacing', color: '#3a2a1c', kind: 'leather' }, trim: { label: 'Hem band', color: '#c9a44a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.top + 0.002;
    const fit: Fit = () => O + 0.0012;
    const waist = t.m('waist', -0.03);
    const high = neckline(c, 0.03), low = neckline(c, 0.075);
    underBriefs(c, 'main');
    bodice(c, 'shift', t.m('chest', -0.03), high, O - 0.0008);
    bodice(c, 'main', waist, low, O + 0.0012);
    piping(c, 'main', 'torso', (f) => [low(f * TAU) - 0.002 / L, f * TAU], O + 0.0016, 0.003, 40, 4);
    // laced: the shift shows in the gap, the lace crosses it five times and ends in a bow at the top
    const a = waist + 0.02 / L, b = low(FRONT) - 0.012 / L, G = 0.075;
    bodice(c, 'shift', waist, low, O + 0.0018, [FRONT - G * 0.7, FRONT + G * 0.7], 12, 3);
    const n = c.torn ? 3 : 5;
    for (let i = 0; i < n; i++) for (const s of [1, -1]) piping(c, 'lace', 'torso', (f) => [lerp(lerp(a, b, i / 5), lerp(a, b, (i + 1) / 5), f), FRONT + s * lerp(-G, G, f)], O + 0.003, 0.0024, 5, 4);
    for (const s of [1, -1]) {
      strokes(c, 'ink', 'torso', O + 0.0022, [[a, b, FRONT + s * G, FRONT + s * G]], { taper: false, width: 0.0016 });
      if (!c.torn) piping(c, 'lace', 'torso', (f) => [b - (0.035 * f * f) / L, FRONT + s * (0.02 + 0.05 * Math.sin(Math.PI * 0.6 * f))], O + 0.0035, 0.0016, 6, 3);
    }
    bustLines(c, 'ink', fit);
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('waist', 0.08), t.m('waist', 0.04), 1.3, 0.6]], {}, BACK);
    const shape = { top: t.sOf(waist), hem: 0.07, offset: O + 0.0012, flare: 0.4, pleats: 9, pleatDepth: 0.04, cols: 56, clear: 0.03, seat: 0.09, bloom: 0.009, ...OWN_THIGH };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.93, 0.965], extra: 0.002, lip: 0 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.12, 0.9]);
    // the shift's sleeves to the wrist, the kirtle's own to above the elbow
    const sl = fitted(c, O - 0.0008, { tight: 0.004, slack: 0.006 });
    fittedSleeves(c, 'shift', arm.m('wrist', 0), sl, { ink: 'ink', lip: 0.006, neck: high });
    const cap = arm.m('bicep', 0.02);
    fittedSleeves(c, 'main', cap, (th, tt) => sl(th, tt) + 0.0022, { lip: 0.006, neck: low });
    void L;
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.115)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', 0))],
});

registerPart({
  id: 'brigandine',
  slot: 'top',
  ...filed('medieval renaissance europe'),
  label: 'Brigandine',
  about: 'A coat of small iron plates riveted inside a covering of dyed canvas, so that only the rows of rivet heads show, buckled down the front, with a short skirt of the same and mail sleeves to the elbow: a man-at-arms, a town guard, a sellsword who has done well.',
  walks: ['guard', 'rogue', 'traveller'],
  tags: ['armor', 'skirted', 'halfsleeves'],
  channels: { main: { label: 'Covering', color: '#6a2a2a', kind: 'leather' }, rivet: { label: 'Rivets & buckles', color: '#c9a44a', kind: 'metal' }, mail: { label: 'Mail', color: '#8d949c', kind: 'mail' }, strap: { label: 'Straps & belt', color: '#3a2a1c', kind: 'leather' }, ink: INK },
  build(c) {
    c.whole();
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.top + 0.007;
    const neck = neckline(c, 0.01), waist = t.m('waist', -0.035);
    underBriefs(c, 'mail');
    bodice(c, 'main', waist, neck, O);
    piping(c, 'strap', 'torso', (f) => [neck(f * TAU) - 0.003 / L, f * TAU], O + 0.0006, 0.0038, 40, 4);
    // the plates lap in hoops: an inked line and a row of rivets at each, the rivets in threes
    const top = t.m('chest', 0.075), rows = 6;
    for (let i = 0; i < rows; i++) {
      const tt = lerp(waist + 0.018 / L, top, i / (rows - 1));
      strokes(c, 'ink', 'torso', O + 0.0014, [[tt - 0.012 / L, tt - 0.012 / L, 0, TAU]], { taper: false, width: 0.0017, n: 48 });
      const at: number[] = [];
      for (let j = 0; j < 9; j++) for (const d of [-0.07, 0, 0.07]) at.push(((j + 0.5 + (i % 2) * 0.5) / 9) * TAU + d);
      rivets(c, 'rivet', 'torso', tt, at.filter((th) => near(th, FRONT, 0.09) === 0), O + 0.0016, 0.0036);
    }
    // closed down the front with three straps
    strokes(c, 'ink', 'torso', O + 0.0006, [[waist, neck(FRONT) - 0.01 / L, FRONT, FRONT]], { taper: false, width: 0.0022 });
    for (let i = 0; i < 3; i++) {
      const tt = lerp(waist + 0.04 / L, t.m('chest', 0.04), i / 2);
      band(c, 'strap', 'torso', tt - 0.008 / L, tt + 0.008 / L, O + 0.0006, 0.0022, { theta: [FRONT - 0.2, FRONT + 0.2], cols: 6 });
      rivets(c, 'rivet', 'torso', tt, [FRONT + 0.07], O + 0.003, 0.0058);
    }
    const shape = { top: t.sOf(waist), hem: c.d.hipY - 0.17, offset: O, flare: 0.09, pleats: 0, cols: 48, ...HIP_LENGTH, bloom: 0.004 };
    skirt(c, 'main', shape);
    skirt(c, 'strap', { ...shape, range: [0.9, 1], extra: 0.0016 });
    skirtLines(c, 'ink', shape, [FRONT, FRONT - 0.9, FRONT + 0.9, BACK - 0.7, BACK + 0.7, BACK], [0.1, 0.9]);
    band(c, 'strap', 'torso', t.m('waist', -0.05), t.m('waist', -0.022), O + 0.001, 0.0035);
    rivets(c, 'rivet', 'torso', t.m('waist', -0.036), [FRONT], O + 0.005, 0.009);
    const end = arm.m('elbow', 0.03);
    // the covering goes on over the point of the shoulder and a hand's breadth down the arm, over the mail
    const sl = fitted(c, O - 0.003, { tight: 0.004, slack: 0.005 }), over: Fit = (th, tt) => sl(th, tt) + 0.0055;
    fittedSleeves(c, 'mail', end, sl, { lip: 0.006, neck, halves: { L: 'main', R: 'main' } });
    armholeSeam(c, 'ink', over);
    c.sides((side) => {
      const tube = c.tube('arm', side), a1 = arm.m('bicep', -0.035);
      sleeveTube(c, 'main', tube, a1, over, { rows: 12, lip: 0.005 });
      rivets(c, 'rivet', tube, a1 - 0.018 / arm.length, spread(0, TAU * 0.9, 10), (th, tt) => over(th, tt) + 0.001, 0.0036);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.035), c.t.torso.m('collar', -0.085)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('elbow', 0.03))],
});

registerPart({
  id: 'greathelm',
  slot: 'hat',
  ...filed('medieval europe'),
  label: 'Great helm',
  about: 'A flat-topped helm of riveted iron plates that shuts in the whole head, with a slit to see through, holes to breathe through on one side and a brass cross laid over the face: a knight of the crusades in the charge.',
  walks: ['guard'],
  channels: { main: { label: 'Iron', color: '#9aa0a6', kind: 'metal' }, trim: { label: 'Brass cross', color: '#b8923f', kind: 'metal' }, ink: { ...INK, label: 'Sights & breaths' } },
  hat: { hair: 'hide', line: 0.7, hidesEars: true },
  build(c) {
    c.whole();
    const hs = c.d.hs;
    const line = lineOf(c);
    const g = gapOf(c, line - 0.03) + 0.012 * hs;
    // a barrel that comes to a blunt edge down the face, cut off flat above the crown
    const prow = (th: number) => 0.024 * hs * Math.pow(near(th, FRONT, 1.1), 1.4);
    const off = (th: number) => g + prow(th);
    const flat = onHead(c, 1, FRONT, 0).p.y + 0.002 * hs;
    dome(c, 'main', 0.0, (_k, th) => off(th), (p) => void (p.y = Math.min(p.y, flat)), 40, 24);
    piping(c, 'main', 'head', (f) => [0.0, f * TAU], off, 0.004 * hs, 40, 4);
    // the cross: its upright down the edge of the face, its arms along the sights
    const eyes = 0.47;
    piping(c, 'trim', 'head', (f) => [lerp(0.03, line + 0.14, f), FRONT], (th) => off(th) + 0.0006, 0.0052 * hs, 14, 4);
    for (const s of [1, -1]) {
      piping(c, 'trim', 'head', (f) => [eyes + 0.055, FRONT + s * lerp(0.03, 0.78, f)], (th) => off(th) + 0.0006, 0.0048 * hs, 10, 4);
      strokes(c, 'ink', 'head', (th) => off(th) + 0.0008, [[eyes, eyes, FRONT + s * 0.1, FRONT + s * 0.7]], { taper: false, width: 0.0065 * hs, n: 10 });
    }
    // breaths on the wearer's right, the seams of the plates, a rivet at each end of them
    for (let i = 0; i < 3; i++) rivets(c, 'ink', 'head', 0.3 - i * 0.075, [0.2, 0.33, 0.46].map((d) => FRONT + d + (i % 2) * 0.06), (th) => off(th) + 0.0004, 0.0038 * hs);
    strokes(c, 'ink', 'head', (th) => off(th) + 0.0006, [[line + 0.02, line + 0.02, 0, TAU], [0.04, line + 0.02, BACK, BACK]], { taper: false, width: 0.0016, n: 36 });
    for (const th of [FRONT - 1.2, FRONT + 1.2, BACK - 0.6, BACK + 0.6]) rivets(c, 'main', 'head', line + 0.05, [th], (a) => off(a) + 0.0006, 0.004 * hs);
  },
});

registerPart({
  id: 'liripipe',
  slot: 'hat',
  ...filed('medieval europe'),
  label: 'Hood & tail',
  about: 'A woollen hood that frames the face and covers the shoulders in a short cape with a cut edge, its point drawn out into a long tail that hangs down the back: anyone out of doors in the middle ages, from a ploughman to a poacher.',
  walks: ['labourer', 'traveller', 'rogue', 'townsfolk', 'guard'],
  channels: { main: { label: 'Wool', color: '#4f6a3a' }, trim: { label: 'Edge', color: '#2e3d22' } },
  tags: ['wound'],
  hat: { hair: 'tuck', line: 0.76, hidesEars: true, low: 0.1 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t = c.t.torso, L = t.length;
    const line = lineOf(c);
    const g = gapOf(c, line - 0.03) + 0.005;
    // the face looks out of an opening from the brow to under the chin
    const open = (th: number) => lerp(0.0, line + 0.02, Math.pow(near(th, FRONT, 1.05), 0.7));
    const soft = (k: number, th: number) => g + 0.004 * hs * noise1(th * 5 + k * 4) + 0.008 * hs * near(th, BACK, 1.6) * (1 - k);
    dome(c, 'main', open, soft, undefined, 40, 18);
    piping(c, 'trim', 'head', (f) => { const th = FRONT - 1.05 + 2.1 * f; return [open(th), th]; }, g + 0.002, 0.0042 * hs, 24, 4);
    // the cape over the shoulders, its edge cut in tongues
    const G = topGap(c) + 0.006, n = 12;
    const edge = (th: number) => t.m('neckBase', -0.105 - 0.022 * Math.abs(Math.sin((th * n) / 2)) * (c.torn ? 1.8 : 1) - 0.02 * near(th, BACK, 1));
    c.loft('main', 'torso', { from: edge, to: 1, rows: 12, cols: 48, lipStart: 0.004, offset: (k, th, tt) => lerp(G + 0.006 * Math.sin(Math.PI * k), 0.006, smoothstep(0.55, 0.85, k)) + napeAt(c, th, t.sOf(tt)) });
    piping(c, 'trim', 'torso', (f) => [edge(f * TAU) + 0.004 / L, f * TAU], G + 0.0012, 0.0026, 72, 3);
    // the tail, from the point of the hood down between the shoulders (short on a torn one)
    const root = onHead(c, 0.9, BACK, (g + 0.004) / hs).p, len = (c.torn ? 0.16 : 0.34) * hs;
    const pts = [0, 0.2, 0.5, 0.8, 1].map((f) => root.clone().add(new Vector3(0.02 * hs * Math.sin(f * 3), -len * f + 0.03 * hs * Math.sin(Math.PI * Math.min(1, f * 2.5)) * (1 - f), -0.035 * hs * Math.sin(Math.PI * Math.min(1, f * 1.4)))));
    sweep(c.m('main'), pts, (f) => (0.02 - 0.012 * f) * hs, hd, { cols: 7, caps: true });
  },
});

registerPart({
  id: 'witchdress',
  slot: 'top',
  ...filed('medieval renaissance fantasy'),
  label: 'Ragged gown',
  about: 'A long dark gown that hangs to the ankle in points, every one its own length, laced across a patch of another cloth on the breast and tied with a cord, the sleeves widening past the wrist: a witch, a hedge-wife, a ghost of the moor, whoever lives at the end of the lane.',
  walks: ['learned', 'rogue', 'performer'],
  tags: ['outer', 'skirted', 'longsleeve'],
  channels: { main: { label: 'Gown', color: '#2a2530' }, trim: { label: 'Patch', color: '#5a3a5c' }, cord: { label: 'Lacing & cord', color: '#b9a57c', kind: 'straw' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.006;
    const fit: Fit = () => O;
    const neck = neckline(c, 0.035), waist = t.m('waist', -0.03);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    // points all round the hem: long teeth of cloth, longer and shorter by turns
    const points = (th: number) => 0.12 * Math.pow(Math.abs(Math.sin(th * 4.5 + 0.6)), 0.6) + 0.03 * Math.abs(noise1(th * 3.1 + 2));
    const shape = { top: t.sOf(waist), hem: 0.2, offset: O, flare: 0.15, pleats: 5, pleatDepth: 0.022, cols: 54, rows: 16, clear: 0.032, seat: 0.09, bloom: 0.005, hemFn: points, ...OWN_THIGH };
    skirt(c, 'main', shape);
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.2, 0.8]);
    // the patch on the breast, and the lacing that crosses it
    const p0 = waist + 0.012 / L, p1 = t.m('chest', 0.012), W = 0.36;
    patch(c, 'trim', 'torso', p0, p1, FRONT - W, FRONT + W, () => O, 0.002, 6);
    const n = c.torn ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const a = lerp(p0 + 0.008 / L, p1 - 0.03 / L, i / Math.max(1, n - 1)), b = a + 0.022 / L;
      strokes(c, 'cord', 'torso', O + 0.0034, [[a, b, FRONT - W + 0.03, FRONT + W - 0.03], [a, b, FRONT + W - 0.03, FRONT - W + 0.03]], { taper: false, width: 0.0017, n: 4 });
    }
    band(c, 'cord', 'torso', t.m('waist', -0.045), t.m('waist', -0.022), O + 0.004, 0.003);
    bustLines(c, 'ink', fit);
    // sleeves that hang open below the forearm from the elbow down
    const end = arm.m('wrist', 0.01), el = arm.m('elbow');
    const drip: Fit = (th, tt) => {
      const k = smoothstep(el - 0.04 / AL, end, tt);
      return O - 0.002 + 0.006 * k + 0.05 * k * k * Math.pow(near(th, 270 * DEG, 1.4), 1.3);
    };
    fittedSleeves(c, 'main', end, drip, { neck, lip: 0.004 });
    c.sides((side) => strokes(c, 'ink', c.tube('arm', side), drip, [[el + 0.03 / AL, end - 0.03 / AL, 236 * DEG, 250 * DEG], [el + 0.06 / AL, end - 0.02 / AL, 292 * DEG, 300 * DEG]], { width: 0.0028 }));
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.05)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', 0.01))],
});

// the turns of a bandage round a tube from `t0` to `t1`: the edge of each turn drawn as a line that climbs once round
function wound(c: Parameters<typeof underBriefs>[0], channel: string, tube: Parameters<typeof strokes>[2], t0: number, t1: number, turns: number, offset: number | ((theta: number, t: number) => number), back = false): void {
  const step = (t1 - t0) / turns, list: [number, number, number, number][] = [];
  for (let i = 0; i < turns; i++) list.push(back ? [t0 + (i + 1) * step, t0 + i * step, 0, TAU] : [t0 + i * step, t0 + (i + 1) * step, 0, TAU]);
  strokes(c, channel, tube, offset, list, { taper: false, width: 0.0055, n: 28 });
}

registerPart({
  id: 'bandages',
  slot: 'top',
  ...filed('medieval-modern wasteland horror'),
  label: 'Bandages',
  about: 'Strips of old linen wound round the body from the hips to the throat and down both arms to the wrists, turn over turn, a few crossing the other way, an end hanging loose at the hip. What was laid in a tomb and has got up again; or a patient from a burns ward, or somebody who does not wish to be seen. A torn one has come off one arm below the elbow.',
  walks: ['rogue', 'performer'],
  tags: ['skintight', 'sleeves'],
  channels: { main: { label: 'Linen', color: '#d6cbb0', kind: 'cloth' }, edge: { label: 'Edges of the turns', color: '#a8997a', kind: 'cloth' } },
  build(c) {
    const t = c.t.torso, O = LAYER.top - 0.002, arm = c.t.armL;
    const neck: Line = () => t.m('neckBase', 0.012);
    const hem = t.m('hips', 0.0);
    c.loft('main', 'torso', { from: hem, to: neck, offset: O, lipStart: 0.004, lipEnd: 0.004, rows: 34 });
    wound(c, 'edge', 'torso', hem + 0.01, neck(0) - 0.02, 10, O + 0.0002);
    wound(c, 'edge', 'torso', t.m('waist', -0.02), t.m('chest', 0.06), 3, O + 0.0002, true);
    const sl = fitted(c, O - 0.001, { tight: 0.001, slack: 0.001 });
    shoulderCaps(c, 'main', O - 0.001, neck);
    // (a turn round each armhole, which those of the body end in)
    armholeSeam(c, 'edge', sl, 0.0045);
    c.sides((side, sgn) => {
      const end = c.torn && sgn < 0 ? arm.m('elbow', 0.03) : arm.m('wrist', -0.004);
      const tube = c.tube('arm', side);
      sleeveTube(c, 'main', tube, end, sl, { lip: 0.004, rows: 30 });
      wound(c, 'edge', tube, arm.m('shoulder', 0.05), end - 0.01, c.torn && sgn < 0 ? 5 : 10, (th, tt) => sl(th, tt) + 0.0002);
    });
    // a loose end hanging from the last turn at the hip (two on a ragged one)
    for (const [th, len] of c.ragged || c.torn ? [[FRONT + 1.2, 0.2], [FRONT - 0.8, 0.13]] : [[FRONT + 1.2, 0.16]]) {
      const a = on(t, hem + 0.02, th, O + 0.002);
      ribbon(c.m('main'), [0, 0.5, 1].map((f) => ({ p: a.p.clone().add(new Vector3(a.n.x * 0.012 * Math.sin(f * Math.PI), -len * f, a.n.z * 0.012 * Math.sin(f * Math.PI))), n: a.n })), 0.018, 0.0022, torsoSkin(c));
    }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.0), c.t.torso.m('collar', -0.005)), ...armCover(c.t.armL.m(c.torn ? 'elbow' : 'wrist', -0.004))],
});

registerPart({
  id: 'bandagelegs',
  slot: 'bottom',
  ...filed('medieval-modern wasteland horror'),
  label: 'Bandaged legs',
  about: 'The same strips of old linen wound round the hips and down both legs to the ankles, turn over turn. With the bandages of the body it makes the whole figure from the tomb. A torn one has come off one leg below the knee.',
  walks: ['rogue', 'performer'],
  tags: ['trousers'],
  channels: { main: { label: 'Linen', color: '#d6cbb0', kind: 'cloth' }, edge: { label: 'Edges of the turns', color: '#a8997a', kind: 'cloth' } },
  build(c) {
    const U = LAYER.under + 0.001, leg = c.t.legL;
    const top = seat(c, 'main', U, 0.0);
    wound(c, 'edge', 'torso', 0.03, top - 0.01, 4, U + 0.0002);
    c.sides((side, sgn) => {
      const end = c.torn && sgn > 0 ? leg.m('knee', 0.04) : leg.m('ankle', -0.012);
      const tube = c.tube('leg', side);
      c.loft('main', tube, { from: 0, to: end, offset: U, lipEnd: 0.004, rows: finer(leg, leg.m('knee'), 26, 0.14) });
      wound(c, 'edge', tube, leg.m('hip', 0.09), end - 0.01, c.torn && sgn > 0 ? 5 : 12, U + 0.0002);
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt')), ...legCover(c.t.legL.m(c.torn ? 'knee' : 'ankle', -0.012))],
});

registerPart({
  id: 'nasalhelm',
  slot: 'hat',
  ...filed('ancient | medieval europe norse'),
  label: 'Nasal helm',
  about: 'A conical iron helm made of four plates under riveted bands, with a brow band and a bar down over the nose, a leather strap under the chin: a spearman of the shield wall, a raider from the sea, a knight of the first castles.',
  walks: ['guard', 'traveller'],
  channels: { main: { label: 'Iron', color: '#878e95', kind: 'metal' }, trim: { label: 'Bands, nasal & rivets', color: '#5d6166', kind: 'metal' }, strap: { label: 'Chin strap', color: '#4a3524', kind: 'leather' }, ink: INK },
  hat: { hair: 'tuck', line: 0.7 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.002;
    const m = bandFrame(c, line - 0.012, g, { tilt: -3 });
    const at = (a: number, r: number, y: number) => new Vector3(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(m);
    // a cone with a full cheek to it, come to a blunt point; a battered one has had a blow on one side
    const dent = (p: Vector3, a: number) => {
      if (!c.ragged) return;
      const w = near(a, 25 * DEG, 0.6) * smoothstep(0.04, 0.1, p.y) * smoothstep(0.17, 0.12, p.y);
      p.x *= 1 - 0.09 * w;
      p.z *= 1 - 0.05 * w;
    };
    const prof: [number, number][] = [[1.03, -0.004], [1.035, 0.03], [1.0, 0.07], [0.88, 0.112], [0.66, 0.15], [0.4, 0.178], [0.16, 0.193], [0, 0.197]];
    lathe(c.m('main'), prof, m, hd, { cols: 36, warp: dent });
    lathe(c.m('trim'), [[1.034, -0.006], [1.056, -0.003], [1.054, 0.028], [1.036, 0.031]], m, hd, { cols: 36 });
    for (let i = 0; i < 12; i++) ball(c.m('trim'), new Matrix4().makeScale(0.0042 * hs, 0.0042 * hs, 0.0042 * hs).setPosition(at(((i + 0.5) / 12) * TAU, 1.06, 0.013)), hd, { rows: 3, cols: 6 });
    // the bands the four plates are riveted under, from the brow band to the point
    for (let i = 0; i < 4; i++) {
      const a = FRONT + (i * TAU) / 4, pts: Vector3[] = [];
      for (let j = 1; j < prof.length - 1; j++) {
        const q = new Vector3(Math.cos(a) * (prof[j][0] + 0.012), prof[j][1] + 0.002, Math.sin(a) * (prof[j][0] + 0.012));
        dent(q, a);
        pts.push(q.applyMatrix4(m));
      }
      sweep(c.m('trim'), pts, () => [0.01 * hs, 0.0028 * hs], hd, { cols: 6, up: i % 2 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0) });
    }
    lathe(c.m('trim'), [[0.17, 0.188], [0.1, 0.2], [0, 0.206]], m, hd, { cols: 10 });
    // the nasal: a bar from the brow band to the tip of the nose, a hand broad at the top; a torn one is bent aside
    const bent = c.torn ? 0.16 : 0;
    sweep(c.m('trim'), [at(FRONT, 1.05, 0.024), at(FRONT, 1.065, -0.008), at(FRONT + bent * 0.5, 1.09, -0.045), at(FRONT + bent, 1.12, -0.078), at(FRONT + bent, 1.13, -0.092)], (f) => [lerp(0.017, 0.009, Math.min(1, f * 2.2)) * hs, 0.0032 * hs], hd, { cols: 6, up: new Vector3(1, 0, 0), caps: true });
    if (c.ragged) strokes(c, 'ink', 'head', g + 0.016, [[0.88, 0.82, 0.25, 0.5]], { width: 0.002 });
    // (the strap: from temple to temple under the jaw; a torn one has lost it)
    if (!c.torn) piping(c, 'strap', 'head', (f) => [lerp(line - 0.04, 0.05, Math.pow(Math.sin(Math.PI * f), 0.75)), lerp(8, 172, f) * DEG], (th) => 0.004 + 0.002 * near(th, FRONT, 0.5), 0.0034 * hs, 18, 4);
  },
});

registerPart({
  id: 'cotehardie',
  slot: 'top',
  ...filed('medieval europe'),
  label: 'Cotehardie',
  about: 'A gown cut close to the body from the neck to the hips and buttoned all the way down the front, with a wide low neck, tight sleeves buttoned from the elbow to the wrist, a belt of metal plaques slung low on the hips and a full skirt to the ankle: a merchant\'s wife, a courtier, a squire at a feast.',
  walks: ['gentry', 'townsfolk', 'performer'],
  tags: ['skirted', 'longsleeve', 'fitted'],
  channels: { main: { label: 'Gown', color: '#2f5a4a' }, trim: { label: 'Neck & hem bands', color: '#c9a44a' }, buttons: { label: 'Buttons', color: '#d9c06a', kind: 'metal' }, belt: { label: 'Hip belt', color: '#a8862f', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.002;
    const fit: Fit = () => O;
    const waist = t.m('waist', -0.03), neck = neckline(c, 0.05);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    piping(c, 'trim', 'torso', (f) => [neck(f * TAU) - 0.004 / L, f * TAU], O + 0.0006, 0.0042, 40, 4);
    const shape = { top: t.sOf(waist), hem: c.torn ? 0.34 : 0.07, offset: O, flare: 0.34, pleats: 7, pleatDepth: 0.034, cols: 56, clear: 0.03, seat: 0.09, bloom: 0.002, ...OWN_THIGH };
    skirt(c, 'main', shape);
    if (!c.torn) skirt(c, 'trim', { ...shape, range: [0.94, 0.975], extra: 0.002, lip: 0 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.3, 0.9]);
    // buttoned from the neck to below the hips: a row on the body, and on down the skirt
    strokes(c, 'ink', 'torso', O + 0.0006, [[waist, neck(FRONT) - 0.008 / L, FRONT, FRONT]], { taper: false, width: 0.0016 });
    buttonRow(c, 'buttons', waist + 0.012 / L, neck(FRONT) - 0.018 / L, c.ragged ? 6 : 8, FRONT, O + 0.002, 0.0044, 3);
    for (let i = 0; i < 4; i++) skirt(c, 'buttons', { ...shape, theta: [FRONT - 0.022, FRONT + 0.022], range: [0.02 + i * 0.045, 0.034 + i * 0.045], extra: 0.003, lip: 0.002, cols: 2 });
    // the belt low on the hips, a plaque every hand's breadth, its end hanging at the front
    skirt(c, 'belt', { ...shape, range: [0.115, 0.15], extra: 0.003, lip: 0.002 });
    if (!c.ragged) skirt(c, 'belt', { ...shape, theta: [FRONT + 0.1, FRONT + 0.16], range: [0.15, 0.36], extra: 0.003, lip: 0.002, cols: 2 });
    bustLines(c, 'ink', fit);
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('waist', 0.08), t.m('waist', 0.04), 1.3, 0.6]], {}, BACK);
    const sl = fitted(c, O - 0.0008, { tight: 0.004, slack: 0.005 });
    fittedSleeves(c, 'main', arm.m('wrist', 0.004), sl, { ink: 'ink', lip: 0.006, neck });
    c.sides((side) => {
      const tube = c.tube('arm', side), e = arm.m('elbow', 0.03), w = arm.m('wrist', -0.012), n = c.ragged ? 5 : 7;
      for (let i = 0; i < n; i++) rivets(c, 'buttons', tube, lerp(e, w, i / (n - 1)), [200 * DEG], (th, tt) => sl(th, tt) + 0.0016, 0.0034);
      band(c, 'trim', tube, w + 0.004 / AL, w + 0.016 / AL, sl(0, w) + 0.0006, 0.0022);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.09)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', 0))],
});

/** People of the cloister, the alehouse and the wall. */
registerPart({
  id: 'openshirt',
  slot: 'top',
  ...filed('renaissance sail europe'),
  label: 'Open shirt',
  about: 'A full linen shirt worn open to the breastbone with its laces hanging, a broad soft collar and sleeves gathered into the wrist: a deckhand, a duellist, a poet, a smith at the end of the day.',
  walks: ['labourer', 'rogue', 'traveller', 'performer'],
  tags: ['ease', 'sleeves', 'lowneck'],
  variants: { tucked: { label: 'Tucked in at the belt' } },
  channels: { main: { label: 'Linen', color: '#e6dcc6', kind: 'cloth' }, trim: { label: 'Collar & cuffs', color: '#d6cab0', kind: 'cloth' }, lace: { label: 'Laces', color: '#6b5137', kind: 'leather' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.top + 0.002, ease = torsoEase(c);
    const DEEP = 0.17, WIDE = 0.42;
    const neck = vneck(c, DEEP, WIDE), tucked = c.variant === 'tucked', hem = tucked ? t.m('belt', -0.012) : t.m('hips', 0.01);
    // (tucked in, it bags a little over the waistband and goes in under it)
    const fit: Fit = (th, tt) => { const f = O + ease(th, tt); return tucked ? lerp(LAYER.under + 0.002, f + 0.003 * near(tt, t.m('belt', 0.085), 0.06), smoothstep(t.m('belt', 0.03), t.m('belt', 0.07), tt)) : f; };
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    collarTrim(c, 'trim', neck, O + 0.001, 0.03);
    // the lacing: slack across the opening, and its two ends hanging from the bottom of it
    const at = (h: number) => t.m('neckBase', -0.014 - DEEP + h), half = (h: number) => (WIDE * h) / DEEP;
    const cross: [number, number, number, number][] = [];
    for (let i = 0; i < (c.torn ? 1 : 3); i++) {
      const h0 = 0.02 + 0.04 * i, h1 = h0 + 0.035;
      for (const s of [1, -1]) cross.push([at(h0), at(h1), FRONT - s * half(h0), FRONT + s * half(h1)]);
    }
    strokes(c, 'lace', 'torso', (th, tt) => fit(th, tt) + 0.0015, cross, { taper: false, width: 0.0022, n: 8 });
    for (const s of [1, -1]) piping(c, 'lace', 'torso', (k) => [at(0.004) - (k * (s > 0 ? 0.075 : 0.055)) / L, FRONT + s * (0.03 + 0.035 * k)], (th, tt) => fit(th, tt) + 0.002, 0.0022, 6, 4);
    bodyLines(c, 'ink', fit, hem, { front: 0 });
    // full sleeves, gathered into a band at the wrist
    const wrist = arm.m('wrist', -0.02);
    const sl = fitted(c, O, { tight: 0.006, slack: 0.014, folds: 0.006 });
    fittedSleeves(c, 'main', wrist, sl, { ink: 'ink', neck });
    cuffs(c, 'trim', wrist, sl(0, wrist) - 0.005, 0.03, 0.004);
  },
  covers: (c) => [torsoCover(c, c.variant === 'tucked' ? c.t.torso.m('belt', 0.01) : c.t.torso.m('hips', 0.01), c.t.torso.m('neckBase', -0.21)), ...armCover(c.t.armL.m('wrist', -0.02))],
});

registerPart({
  id: 'morion',
  slot: 'hat',
  ...filed('renaissance europe'),
  label: 'Morion',
  about: 'A steel helmet with a high comb from front to back and a brim drawn out and up to a point before and behind, a row of rivets round its band: a pikeman, a ship\'s soldier, the guard at a city gate in the age of powder.',
  walks: ['guard', 'traveller'],
  channels: { main: { label: 'Steel', color: '#8f969d', kind: 'metal' }, trim: { label: 'Comb, rim & rivets', color: '#b08d3f', kind: 'metal' }, strap: { label: 'Chin strap & lining', color: '#4a3524', kind: 'leather' }, ink: INK },
  hat: { hair: 'tuck', line: 0.7 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.002;
    const m = bandFrame(c, line - 0.012, g, { tilt: -3 });
    const at = (a: number, r: number, y: number) => new Vector3(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(m);
    const prof: [number, number][] = [[1.03, 0], [1.035, 0.03], [1.0, 0.07], [0.86, 0.108], [0.6, 0.136], [0.3, 0.15], [0, 0.154]];
    lathe(c.m('main'), prof, m, hd, { cols: 36 });
    // the brim: narrow at the sides, drawn out and up to a point before and behind (a torn one has one point bent down)
    brim(c, m, {
      r1: 1.5, y: (r) => 0.002 - 0.012 * (r - 1), n: 6, cols: 44, edge: 'trim', sweat: 'strap', thick: 0.004,
      warp: (p, a) => {
        const k = clamp((hyp(p.x, p.z) - 1) / 0.5, 0, 1), e = Math.pow(Math.abs(Math.sin(a)), 4);
        p.z *= 1 + 0.3 * k * e;
        p.x *= 1 - 0.16 * k * (1 - e);
        p.y += (c.torn && Math.sin(a) < 0 ? -0.03 : 0.062) * k * k * e - 0.012 * k * (1 - e);
      },
    });
    lathe(c.m('trim'), [[1.034, 0.002], [1.05, 0.005], [1.048, 0.024], [1.032, 0.027]], m, hd, { cols: 36 });
    for (let i = 0; i < 12; i++) ball(c.m('trim'), new Matrix4().makeScale(0.0042 * hs, 0.0042 * hs, 0.0042 * hs).setPosition(at(((i + 0.5) / 12) * TAU, 1.055, 0.014)), hd, { rows: 3, cols: 6 });
    // the comb: a fin over the crown from the brow to the nape, highest at the top
    const fin: Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const a = lerp(0.12, Math.PI - 0.12, i / 16), lift = 0.03 * Math.sin(a);
      fin.push(new Vector3(0, 0.155 * Math.sin(a) ** 0.8 + lift * 0.5, Math.cos(a) * (1.0 + 0.1 * lift)).applyMatrix4(m));
    }
    sweep(c.m('trim'), fin, (f) => [0.0032 * hs, (0.006 + 0.02 * Math.sin(Math.PI * f)) * hs], hd, { cols: 6, up: new Vector3(1, 0, 0), caps: true });
    if (c.ragged) strokes(c, 'ink', 'head', g + 0.016, [[0.88, 0.82, 0.25, 0.5]], { width: 0.002 });
    if (!c.torn) piping(c, 'strap', 'head', (f) => [lerp(line - 0.04, 0.05, Math.pow(Math.sin(Math.PI * f), 0.75)), lerp(8, 172, f) * DEG], (th) => 0.004 + 0.002 * near(th, FRONT, 0.5), 0.0034 * hs, 18, 4);
  },
});

registerPart({
  id: 'buffcoat',
  slot: 'top',
  ...filed('renaissance sail europe'),
  label: 'Buff coat',
  about: 'A coat of thick oiled hide, the colour of straw, to the middle of the thigh with full skirts, closed down the front with clasps, a plain linen collar falling over it, deep cuffs and a sash round the waist knotted at the hip. It turns a sword cut: a trooper of horse in the age of pike and shot wears it alone or under a breast and back.',
  walks: ['guard', 'traveller'],
  tags: ['outer', 'skirted', 'sleeves'],
  channels: { main: { label: 'Buff hide', color: '#c9a45c', kind: 'leather' }, trim: { label: 'Cuffs & front edge', color: '#b08a45', kind: 'leather' }, collar: { label: 'Linen collar', color: '#efeadb', kind: 'cloth' }, sash: { label: 'Sash', color: '#8c2a2a', kind: 'cloth' }, metal: { label: 'Clasps', color: '#b8b2a0', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.outer - 0.003;
    const neck: Line = (th) => t.m('neckBase', -0.004 - 0.014 * near(th, FRONT, 0.5));
    const { fit, shape, waist, sl } = longCoat(c, { length: c.torn ? 0.2 : 0.3, flare: 0.22, neck, O });
    // the front edge laps over, with a clasp every hand's width (some gone from a ragged coat)
    ridge(c, 'trim', 'torso', waist, neck(FRONT) - 0.012 / L, FRONT, 0.06, (_k, th, tt) => fit(th, tt), 0.0022, 30);
    skirt(c, 'trim', { ...shape, theta: [FRONT - 0.04, FRONT + 0.04], range: [0, 0.97], extra: 0.0022, lip: 0, cols: 2 });
    const n0 = neck(FRONT) - 0.03 / L;
    for (let i = 0; i < 6; i++) if (!(c.ragged && (i === 1 || i === 4))) rivets(c, 'metal', 'torso', lerp(waist + 0.02 / L, n0, i / 5), [FRONT - 0.03, FRONT + 0.03], O + 0.0034, 0.0062);
    // a falling band: broad over the shoulders, its two points on the chest
    const fall: Line = (th) => neck(th) - (0.06 + 0.045 * near(th, FRONT, 0.5)) / L;
    c.loft('collar', 'torso', { from: fall, to: (th) => neck(th) + 0.004 / L, rows: 6, cols: 40, offset: (k, th, tt) => fit(th, tt) + 0.003 + 0.002 * Math.sin(Math.PI * k), lipStart: 0.003 });
    strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0048, [[fall(FRONT) + 0.004 / L, neck(FRONT), FRONT, FRONT]], { taper: false, width: 0.0014, n: 4 });
    // the sash, twice round, knotted over the left hip with two ends hanging
    const w0 = waist + 0.004 / L;
    band(c, 'sash', 'torso', w0, w0 + 0.05 / L, O + 0.0012, 0.004, { cols: 40 });
    strokes(c, 'ink', 'torso', O + 0.0056, [[w0 + 0.026 / L, w0 + 0.024 / L, 0, TAU]], { taper: false, width: 0.0012, n: 40 });
    const kn = on(t, w0 + 0.025 / L, FRONT + 1.05, O + 0.006);
    ball(c.m('sash'), facing(kn.p, kn.n, [0.02, 0.022, 0.012]), torsoSkin(c), { rows: 5, cols: 8 });
    if (!c.torn) for (const s of [0, 1]) skirt(c, 'sash', { ...shape, theta: [FRONT + 0.95 + s * 0.13, FRONT + 1.05 + s * 0.13], range: [0, 0.5 + 0.18 * s], extra: 0.004, lip: 0, cols: 2 });
    bodyLines(c, 'ink', fit, waist + 0.06 / L, { front: 0 });
    skirtLines(c, 'ink', shape, [FRONT + 1.57, FRONT - 1.57, BACK], [0.12, 0.98], 0.0022);
    const wrist = arm.m('wrist', -0.012);
    cuffs(c, 'trim', wrist, sl(0, wrist) - 0.001, 0.075, 0.0055);
  },
  covers: coatCovers,
});

registerPart({
  id: 'cuirass',
  slot: 'harness',
  ...filed('renaissance sail europe'),
  label: 'Breast and back',
  about: 'A breastplate and a backplate of blackened or bright steel over the coat, buckled together over the shoulders and at the sides: the breast comes to a ridge down the middle and flares at the waist, and two tassets of narrow lames hang from it over the thighs. Pikemen and troopers of horse, a town guard on parade, a conqueror far from home.',
  walks: ['guard'],
  tags: ['armor'],
  channels: { main: { label: 'Steel', color: '#8a9096', kind: 'metal' }, strap: { label: 'Straps', color: '#4a3323', kind: 'leather' }, stud: { label: 'Rivets & buckles', color: '#c9b27a', kind: 'metal' }, ink: INK },
  build(c) {
    const d = c.d, t = c.t.torso, TL = t.length, ease = topEase(c);
    const G = topGap(c) + (c.has('cape') ? 0.016 : 0.004);
    const t0 = t.m('waist', -0.03), t1 = t.tOf(d.shoulderY - 0.06);
    // the breast swells to a ridge down the middle, deepest over the belly; the back is plainer
    const peak = (th: number, tt: number) => 0.012 * near(th, FRONT, 0.5) * (1 - 0.5 * smoothstep(t0, t1, tt));
    const front = (th: number, tt: number) => G + 0.008 + ease(th, tt) + peak(th, tt);
    const back = (th: number, tt: number) => G + 0.008 + ease(th, tt);
    const scoop = (mid: number, deep: number): Line => (th) => t1 - (deep / TL) * near(th, mid, 0.55);
    c.loft('main', 'torso', { from: t0, to: scoop(FRONT, 0.05), theta: [FRONT - 1.5, FRONT + 1.5], rows: 20, cols: 30, lipEnd: 0.006, offset: (_k, th, tt) => front(th, tt) });
    c.loft('main', 'torso', { from: t0, to: scoop(BACK, 0.02), theta: [BACK - 1.6, BACK + 1.6], rows: 20, cols: 30, lipEnd: 0.006, offset: (_k, th, tt) => back(th, tt) });
    strokes(c, 'ink', 'torso', (th, tt) => front(th, tt) + 0.0006, [[t0 + 0.02 / TL, t1 - 0.07 / TL, FRONT, FRONT]], { taper: false, width: 0.0014, n: 10 });
    // a turned flange round the waist, and the edge of the neck and the arm openings turned too
    c.loft('main', 'torso', { from: t0 - 0.018 / TL, to: t0 + 0.004 / TL, steps: 3, cols: 44, lipStart: 0.004, offset: (k, th, tt) => (near(th, FRONT, 1.5) > 0.02 ? front(th, tt) : back(th, tt)) + 0.011 * (1 - k) });
    rings(c, 'main', 'torso', [t0 + 0.012 / TL], (th, tt) => back(th, tt) + peak(th, tt) + 0.003, 0.004);
    // straps over the shoulders and one each side, each with its buckle
    const keys = [[-70, -0.06], [-60, -0.022], [-46, 0.01], [-22, 0.05], [22, 0.052], [50, 0.008], [60, -0.022], [64, -0.06]];
    const sk = torsoSkin(c);
    for (const sgn of [1, -1]) {
      if (c.torn && sgn < 0) continue;
      const pts = overShoulder(c, sgn, keys, G + 0.006);
      ribbon(c.m('strap'), pts, 0.02, 0.004, sk);
      const q = pts[Math.round(pts.length * 0.24)];
      plate(c.m('stud'), { p: q.p.clone().addScaledVector(q.n, 0.003), n: q.n }, Y, 0.026, 0.022, 0.004, sk(q.p).slice() as Skin);
    }
    for (const s of [1, -1]) {
      const a = onTorso(c, FRONT + s * 1.55, d.chestY - 0.13, G + 0.012);
      plate(c.m('stud'), a, Y, 0.022, 0.03, 0.004, sk(a.p).slice() as Skin);
    }
    rivets(c, 'stud', 'torso', t1 - 0.085 / TL, [FRONT - 0.42, FRONT + 0.42], (th, tt) => front(th, tt) + 0.002, 0.007);
    // the tassets: a panel of five lames over the front of each thigh (one lost from a torn harness)
    for (const s of [1, -1]) {
      if (c.torn && s > 0) continue;
      const a = FRONT + s * 0.5;
      const lame = { top: t.sOf(t0) - 0.012, hem: d.hipY - 0.2, offset: front(a, t0) + 0.006, flare: 0.3, clear: 0.03, rows: 15, cols: 10, theta: [a - 0.42, a + 0.42] as [number, number], lip: 0.005 };
      skirt(c, 'main', lame);
      for (let i = 1; i < 5; i++) skirt(c, 'ink', { ...lame, range: [i / 5 - 0.012, i / 5 + 0.012], extra: 0.0012, lip: 0 });
      for (const th of [a - 0.3, a + 0.3]) skirt(c, 'stud', { ...lame, theta: [th - 0.03, th + 0.03], range: [0.05, 0.12], extra: 0.003, lip: 0, cols: 2, rows: 60 });
      if (!c.ragged) skirt(c, 'stud', { ...lame, theta: [a - 0.035, a + 0.035], range: [0.88, 0.95], extra: 0.003, lip: 0, cols: 2, rows: 60 });
    }
  },
});

registerPart({
  id: 'bascinet',
  slot: 'hat',
  ...filed('medieval europe'),
  label: 'Bascinet',
  about: 'A helmet drawn up to a point, close down the cheeks and the nape, with a curtain of mail from its edge to the shoulders and a visor on two pivots that swells to a blunt snout: slits to see through, a few holes to breathe through on its right side. A knight or a man-at-arms of the fourteenth century. A torn one has lost its visor and shows the face.',
  walks: ['guard'],
  channels: { main: { label: 'Steel', color: '#8f969d', kind: 'metal' }, visor: { label: 'Visor', color: '#a2a8ae', kind: 'metal' }, trim: { label: 'Rim & pivots', color: '#b8923f', kind: 'metal' }, mail: { label: 'Mail', color: '#7c8288', kind: 'mail' }, ink: { ...INK, label: 'Sights & breaths' } },
  hat: { hair: 'hide', line: 0.7, hidesEars: true },
  build(c) {
    c.whole();
    const hs = c.d.hs, head = c.t.head, b = head.m('brow') + 0.05;
    const g = gapOf(c, 0.25) + 0.006 * hs;
    // open round the face from the brow to the jaw, down over the ears and the nape, and drawn up to a point behind the crown
    const edge = (th: number) => lerp(0.03, b, Math.pow(near(th, FRONT, 1.25), 0.45));
    const point = (th: number, tt: number) => 0.055 * hs * Math.pow(smoothstep(0.62, 1, tt), 1.6) * (1 + 0.5 * near(th, BACK, 1.4));
    const off = (th: number, tt: number) => g + point(th, tt);
    dome(c, 'main', edge, (_k, th, tt) => off(th, tt), undefined, 44, 24);
    piping(c, 'trim', 'head', (f) => [edge(f * TAU) + 0.004, f * TAU], g + 0.0008, 0.0034 * hs, 56, 4);
    // the mail: round the neck and the throat, and hanging from the helmet's edge onto the shoulders
    const tr = c.t.torso;
    c.loft('mail', 'torso', { from: tr.m('neckBase', -0.02), to: 1, offset: (k) => lerp(topGap(c) + 0.004, 0.014, Math.min(1, k * 2.5)), rows: 10, cols: 26 });
    curtain(c, 'mail', { a0: 52, top: 0.32, bottom: () => c.d.shoulderY + (c.ragged ? 0.04 : 0.012), gap: (a) => (g + 0.004 * hs + 0.016 * smoothstep(95, 165, a)) / hs, thick: 0.004, hang: 0.2, rows: 8, cols: 30 });
    if (c.torn) return;
    // the visor: a plate over the face that swells out to a snout below the eyes
    const W = 1.12, v0 = 0.02, v1 = b + 0.05, eyes = 0.47;
    const snout = (k: number, th: number) => g + 0.005 * hs + 0.062 * hs * Math.pow(near(th, FRONT, 0.95), 1.6) * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(k, 1.35))), 0.8);
    c.loft('visor', 'head', { from: v0, to: v1, theta: [FRONT - W, FRONT + W], rows: 20, cols: 26, lipStart: 0.004, lipEnd: 0.004, offset: snout });
    const at = (t: number) => (th: number) => snout((t - v0) / (v1 - v0), th);
    for (const s of [1, -1]) {
      strokes(c, 'ink', 'head', (th) => at(eyes)(th) + 0.0008, [[eyes, eyes, FRONT + s * 0.1, FRONT + s * 0.62]], { taper: false, width: 0.006 * hs, n: 10 });
      rivets(c, 'trim', 'head', b + 0.01, [FRONT + s * (W - 0.06)], g + 0.007 * hs, 0.009 * hs);
    }
    for (let i = 0; i < (c.ragged ? 2 : 3); i++) rivets(c, 'ink', 'head', 0.33 - i * 0.06, [0.16, 0.3, 0.44].map((d) => FRONT - d - (i % 2) * 0.06), at(0.33 - i * 0.06), 0.0036 * hs);
  },
});

registerPart({
  id: 'sallet',
  slot: 'hat',
  ...filed('medieval renaissance europe'),
  label: 'Sallet',
  about: 'A rounded steel helmet that comes down over the ears and low over the nape, open at the face, with a ridge along its crown: an archer, a man-at-arms, a town\'s watch at the end of the middle ages.',
  walks: ['guard', 'traveller'],
  channels: { main: { label: 'Steel', color: '#8f969d', kind: 'metal' }, trim: { label: 'Ridge & rim', color: '#5d6166', kind: 'metal' }, ink: INK },
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs, head = c.t.head, b = head.m('brow') + 0.045;
    const g = gapOf(c, 0.2) + 0.003 * hs;
    // level over the brow, down past the ears, lowest at the nape
    const edge = (th: number) => lerp(0.15, b, Math.pow(near(th, FRONT, 1.7), 0.35));
    const tail = (th: number) => 0.05 * hs * near(th, BACK, 1.25);
    dome(c, 'main', edge, (_k, th, tt) => g + tail(th) * (1 - smoothstep(0.15, 0.5, tt)), undefined, 44, 20);
    piping(c, 'trim', 'head', (f) => [edge(f * TAU) + 0.004, f * TAU], (th) => g + tail(th) + 0.0008, 0.0034 * hs, 56, 4);
    piping(c, 'trim', 'head', (f) => (f < 0.5 ? [lerp(b + 0.02, 0.97, f * 2), FRONT] : [lerp(0.97, 0.32, f * 2 - 1), BACK]), g + 0.001, 0.0036 * hs, 24, 4);
    // the line of the brow plate, and what a blow has left
    strokes(c, 'ink', 'head', g + 0.0008, [[b + 0.075, b + 0.075, FRONT - 0.75, FRONT + 0.75]], { taper: false, width: 0.0014, n: 16 });
    if (c.ragged) strokes(c, 'ink', 'head', g + 0.001, [[0.84, 0.72, FRONT + 0.5, FRONT + 0.75], [0.8, 0.74, FRONT + 0.72, FRONT + 0.6]], { width: 0.002 });
  },
});

registerPart({
  id: 'wimple',
  slot: 'hat',
  ...filed('medieval europe'),
  label: 'Wimple & veil',
  about: 'White linen drawn round the face from the brow to under the chin and down over the throat, with a dark veil over the crown that hangs behind to the shoulders: a nun, a widow, any married woman of the middle ages out of her house.',
  walks: ['learned', 'townsfolk', 'gentry'],
  frame: 'feminine',
  channels: { main: { label: 'Wimple', color: '#efe9dc', kind: 'cloth' }, veil: { label: 'Veil', color: '#2a2a30', kind: 'cloth' }, ink: INK },
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs, head = c.t.head, t = c.t.torso, b = head.m('brow') + 0.06, g = 0.0055 * hs;
    const face = (th: number) => lerp(0, b, Math.pow(near(th, FRONT, 1.15), 0.6));
    dome(c, 'main', face, g, undefined, 40, 18);
    // under the chin, and the throat down into the collar
    c.loft('main', 'head', { from: 0, to: (th) => 0.1 + 0.07 * (1 - near(th, FRONT, 1.0)), theta: [FRONT - 1.15, FRONT + 1.15], offset: g, lipEnd: 0.004, rows: 6, cols: 18 });
    c.loft('main', 'torso', { from: t.m('neckBase', -0.03), to: Math.min(1, t.m('neckTop', 0.035)), theta: [FRONT - 1.7, FRONT + 1.7], offset: (k) => lerp(topGap(c) + 0.003, 0.012, Math.min(1, k * 2.5)), rows: 8, cols: 26 });
    // the veil: from behind the brow over the crown, and down the back (to the nape only when it is torn)
    const vf = (th: number) => lerp(0.24, b + 0.055, Math.pow(near(th, FRONT, 1.5), 0.5));
    dome(c, 'veil', vf, (k, th) => g + 0.004 * hs + 0.01 * hs * near(th, BACK, 1.6) * (1 - k), undefined, 40, 18);
    curtain(c, 'veil', { a0: 78, top: 0.3, bottom: () => c.d.shoulderY + (c.torn ? 0.06 : -0.05), gap: (a) => (g + 0.012 * hs + 0.024 * smoothstep(95, 165, a)) / hs, thick: 0.004, hang: 0.25, rows: 8, cols: 30 });
    strokes(c, 'ink', 'head', g + 0.0008, [[b - 0.02, 0.3, FRONT - 0.95, FRONT - 1.05], [b - 0.02, 0.3, FRONT + 0.95, FRONT + 1.05]], { width: 0.0014 });
  },
});

registerPart({
  id: 'pilgrimhat',
  slot: 'hat',
  ...filed('medieval renaissance europe'),
  label: 'Pilgrim\'s hat',
  about: 'A broad hat of grey felt with a low round crown, its brim turned up hard in front and wide over the neck against sun and rain, a cord round the crown and a scallop shell sewn on the upturned brim: the badge of the long road (the brim fallen and the shell lost when torn).',
  walks: ['traveller', 'learned', 'townsfolk'],
  channels: { main: { label: 'Felt', color: '#7d776b', kind: 'felt' }, band: { label: 'Cord', color: '#3a2a1c', kind: 'cloth' }, shell: { label: 'Shell', color: '#e9dfc8', kind: 'plastic' } },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs, GAP = gapOf(c, lineOf(c)), m = bandFrame(c, lineOf(c), GAP, { tilt: -4 }), hd = c.rigid('Head');
    const up = c.torn ? 0.02 : 0.105;
    const turned = (p: Vector3, a: number) => {
      const r = hyp(p.x, p.z), k = clamp((r - 1) / 0.75, 0, 1), front = Math.max(0, Math.sin(a)) ** 2;
      // the front goes up and in against the crown; the back and the sides droop a little
      p.y += up * front * k ** 1.2 - 0.022 * (1 - front) * k * k;
      const rr = r * (1 - 0.2 * front * k * (up / 0.105));
      p.x = Math.cos(a) * rr;
      p.z = Math.sin(a) * rr;
    };
    brim(c, m, { r1: 1.75, y: () => 0.002, n: 8, warp: turned });
    lathe(c.m('main'), [[1.025, 0.004], [1.0, 0.05], [0.93, 0.095], [0.75, 0.125], [0.45, 0.14], [0, 0.145]], m, hd, { cols: 32 });
    lathe(c.m('band'), [[1.03, 0.008], [1.04, 0.013], [1.03, 0.026], [1.012, 0.03]], m, hd, { cols: 32 });
    if (!c.torn) {
      const at = new Vector3(0, 0.002, 1.62);
      turned(at, Math.PI / 2);
      at.applyMatrix4(m);
      ball(c.m('shell'), new Matrix4().makeRotationX(-50 * DEG).setPosition(at.x, at.y - 0.006 * hs, at.z + 0.006 * hs).multiply(new Matrix4().makeScale(0.021 * hs, 0.022 * hs, 0.006 * hs)), hd, { rows: 5, cols: 9, warp: (q) => void (q.y < 0 && (q.x *= 1 + 0.5 * q.y)) });
    }
  },
});

registerPart({
  id: 'motley',
  slot: 'top',
  ...filed('medieval renaissance europe'),
  label: 'Motley',
  about: 'A fool\'s coat in two colours, halved down the middle with each sleeve in the colour of the other side: close in the body, a round neck, big buttons like bells down the front, and a skirt to the hip cut in long points all round. A jester, a tumbler, a player at a fair.',
  walks: ['performer', 'rogue'],
  tags: ['skirted', 'longsleeve'],
  channels: { main: { label: 'One half', color: '#b8323a' }, alt: { label: 'Other half', color: '#e8b23a' }, bell: { label: 'Buttons', color: '#d9b648', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.001, HALF: [number, number] = [FRONT, BACK];
    const fit: Fit = () => O;
    const neck = neckline(c, 0.012), waist = t.m('waist', -0.03);
    underBriefs(c, 'main');
    // the body in one colour, the figure's right half in the other
    bodice(c, 'main', waist, neck, O, [BACK - TAU, FRONT], 28, 24);
    bodice(c, 'alt', waist, neck, O, HALF, 28, 24);
    strokes(c, 'ink', 'torso', O + 0.0016, [[waist, neck(FRONT) - 0.004 / L, FRONT, FRONT], [waist, neck(BACK) - 0.004 / L, BACK, BACK]], { taper: false, width: 0.0013, n: 14 });
    bustLines(c, 'ink', fit, { under: false });
    const n = c.torn ? 1 : c.ragged ? 2 : 3;
    for (let i = 0; i < n; i++) rivets(c, 'bell', 'torso', lerp(waist + 0.05 / L, neck(FRONT) - 0.045 / L, n > 1 ? i / (n - 1) : 0.5), [FRONT], O + 0.006, 0.011);
    // the skirt: long points all round, a ragged one has lost the ends of some
    const points = (th: number) => -0.11 * Math.pow(Math.abs(Math.sin((th - FRONT) * 4)), 0.8) - (c.ragged ? 0.03 * Math.abs(noise1(th * 5 + 1)) : 0);
    const shape = { top: t.sOf(waist), hem: c.d.hipY - 0.2, offset: O + 0.003, flare: 0.14, pleats: 0, cols: 64, rows: 10, hemFn: points, ...HIP_LENGTH };
    skirt(c, 'main', shape);
    skirt(c, 'alt', { ...shape, theta: HALF, extra: 0.0012, cols: 32 });
    band(c, 'alt', 'torso', waist - 0.012 / L, waist + 0.014 / L, O + 0.0042, 0.003);
    // sleeves: each in the colour of the other side; a cuff cut in the body's colour
    const end = arm.m('wrist', -0.005), sl = fitted(c, O, { tight: 0.003, slack: 0.005 });
    fittedSleeves(c, 'alt', end, sl, { ink: 'ink', lip: 0.004, neck, halves: { L: 'main', R: 'alt' }, right: 'main' });
    band(c, 'main', c.tube('arm', 'L'), end - 0.03 / AL, end + 0.002 / AL, sl(0, end) + 0.003, 0.003);
    band(c, 'alt', c.tube('arm', 'R'), end - 0.03 / AL, end + 0.002 / AL, sl(0, end) + 0.003, 0.003);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.03)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.02))],
});

registerPart({
  id: 'houppelande',
  slot: 'top',
  ...filed('medieval renaissance europe'),
  label: 'Fur-trimmed gown',
  about: 'A long full gown of heavy cloth to the ankle, girdled high and falling in deep folds: fur at the standing collar, down the front edge, round the hem and in broad cuffs. A merchant who has done well, an alderman, a lord at home, a lady in winter.',
  walks: ['gentry', 'learned', 'townsfolk'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Cloth', color: '#5a1f2e' }, fur: { label: 'Fur', color: '#cdbb96', kind: 'fur' }, belt: { label: 'Girdle', color: '#2e1d16', kind: 'leather' }, metal: { label: 'Buckle & studs', color: '#c9a44a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer + 0.002;
    const neck: Line = (th) => t.m('neckBase', 0.004 - 0.03 * Math.pow(near(th, FRONT, 0.4), 1.2));
    const { fit, shape, waist, sl } = longCoat(c, { length: c.torn ? 0.5 : 0.82, flare: 0.3, neck, O });
    // fur: the collar, the front edge from the collar to the hem, the hem (lost from a torn gown), the cuffs
    collarTrim(c, 'fur', neck, O + 0.003, 0.03);
    bodice(c, 'fur', waist, neck, O + 0.006, [FRONT - 0.07, FRONT + 0.07], 14, 3);
    skirt(c, 'fur', { ...shape, theta: [FRONT - 0.07, FRONT + 0.07], extra: 0.006, lip: 0.003, cols: 3 });
    if (!c.torn) skirt(c, 'fur', { ...shape, range: [0.925, 1], extra: 0.007, lip: 0.004 });
    c.sides((side) => {
      const tube = c.tube('arm', side), w = arm.m('wrist', -0.012);
      band(c, 'fur', tube, w - 0.075 / AL, w + 0.004 / AL, sl(0, w) + 0.002, 0.009);
    });
    // girdled high, the tongue of the belt hanging, a stud every hand's breadth
    const g0 = t.m('waist', 0.025), g1 = t.m('waist', 0.058), gm = (g0 + g1) / 2;
    band(c, 'belt', 'torso', g0, g1, O + 0.0075, 0.004);
    rivets(c, 'metal', 'torso', gm, [FRONT + 0.16, ...[0.9, 1.6, 2.4, 3.14, 3.9, 4.7, 5.4].map((a) => FRONT + a)], O + 0.0125, 0.006);
    if (!c.ragged) patch(c, 'belt', 'torso', g0 - 0.11 / L, g0 + 0.004 / L, FRONT + 0.1, FRONT + 0.22, O + 0.008, 0.003, 4);
    // the folds the girdle gathers: up into the breast, and long ones down the skirt
    bodyLines(c, 'ink', fit, waist + 0.02 / L, { front: 0.0 });
    skirtLines(c, 'ink', shape, [0.5, 1.1, 1.7, 2.4, 3.14, 3.9, 4.6, 5.2, 5.8].map((a) => FRONT + a), [0.06, 0.9]);
  },
  covers: coatCovers,
});

registerPart({
  id: 'corset',
  slot: 'belt',
  ...filed('renaissance-steam europe'),
  label: 'Laced corset',
  about: 'A stiff leather corset worn over the shirt or the gown, from the hips to under the breast: boned in upright seams, bound at both edges, cut to a point below the lacing, and laced up the front through brass eyelets over a tongue of cloth.',
  walks: ['townsfolk', 'performer', 'rogue', 'gentry'],
  channels: { main: { label: 'Leather', color: '#5a3324', kind: 'leather' }, tongue: { label: 'Tongue', color: '#2e211b' }, lace: { label: 'Lacing', color: '#d9cdb0' }, trim: { label: 'Binding', color: '#2e1d16', kind: 'leather' }, metal: { label: 'Eyelets', color: '#b8923f', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, gap = waistGap(c), O = 0.003, T = 0.0045, G = 0.15;
    // from the top of the hips to under the breast: the lower edge dips to a point in front, the upper one rises behind
    const y0 = t.tOf(c.d.hipY + 0.07), y1 = t.m('chest', -0.085);
    const lo = (th: number) => y0 - (0.034 / L) * Math.pow(near(th, FRONT, 0.55), 1.4);
    const hi = (th: number) => y1 + (0.02 / L) * near(th, BACK, 1.3) + (0.008 / L) * near(th, FRONT, 0.35);
    const off = (th: number, tt: number) => gap(th, tt) + O;
    c.loft('main', 'torso', { from: lo, to: hi, steps: 9, cols: 52, offset: (k, th, tt) => off(th, tt) + T * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.25) });
    for (const edge of [lo, hi]) piping(c, 'trim', 'torso', (f) => [edge(f * TAU), f * TAU], (th, tt) => off(th, tt) + T * 0.55, 0.0042, 52, 5);
    // the bones: a seam over each, closer together at the sides
    const bones = [0.36, 0.62, 0.92, 1.3, 1.75, 2.3, 2.85].flatMap((a) => [FRONT + a, FRONT - a]);
    strokes(c, 'ink', 'torso', (th, tt) => off(th, tt) + T + 0.0005, bones.map((a) => [lo(a) + 0.012 / L, hi(a) - 0.012 / L, a, a] as [number, number, number, number]), { taper: false, width: 0.0018 });
    // laced up the front over the tongue: crossed five times, an eyelet at each end of a cross, a bow at the top
    const a = lo(FRONT) + 0.02 / L, b = hi(FRONT) - 0.014 / L, n = c.torn ? 3 : 5;
    c.loft('tongue', 'torso', { from: a - 0.008 / L, to: b + 0.004 / L, steps: 5, cols: 6, theta: [FRONT - G * 0.6, FRONT + G * 0.6], offset: (_k, th, tt) => off(th, tt) + T + 0.0008 });
    for (let i = 0; i < n; i++) for (const s of [1, -1]) piping(c, 'lace', 'torso', (f) => [lerp(lerp(a, b, i / 5), lerp(a, b, (i + 1) / 5), f), FRONT + s * lerp(-G, G, f)], (th, tt) => off(th, tt) + T + 0.0026, 0.0024, 5, 4);
    for (let i = 0; i <= n; i++) rivets(c, 'metal', 'torso', lerp(a, b, i / 5), [FRONT - G, FRONT + G], (th, tt) => off(th, tt) + T + 0.001, 0.0048);
    for (const s of [1, -1]) {
      strokes(c, 'ink', 'torso', (th, tt) => off(th, tt) + T + 0.0012, [[a - 0.008 / L, b + 0.004 / L, FRONT + s * G * 0.62, FRONT + s * G * 0.62]], { taper: false, width: 0.0016 });
      if (!c.torn) piping(c, 'lace', 'torso', (f) => [lerp(a, b, n / 5) - (0.04 * f * f) / L, FRONT + s * (0.02 + 0.06 * Math.sin(Math.PI * 0.6 * f))], (th, tt) => off(th, tt) + T + 0.003, 0.0018, 6, 3);
    }
  },
});

registerPart({
  id: 'jestercap',
  slot: 'hat',
  ...filed('medieval renaissance europe'),
  label: 'Fool\'s cap',
  about: 'A close hood of two colours with three stuffed horns, one over each ear and one behind, a bell at the tip of each, and a collar cut in points over the shoulders: a jester, a tumbler, the lord of a feast of fools.',
  walks: ['performer', 'rogue'],
  channels: { main: { label: 'Hood', color: '#b8323a' }, alt: { label: 'Horns & collar', color: '#e8b23a' }, bell: { label: 'Bells', color: '#d9b648', kind: 'metal' } },
  tags: ['wound'],
  hat: { hair: 'tuck', line: 0.76, hidesEars: true, low: 0.1 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t = c.t.torso, line = lineOf(c);
    const g = gapOf(c, line - 0.03) + 0.004;
    const open = (th: number) => lerp(0.0, line + 0.02, Math.pow(near(th, FRONT, 1.05), 0.7));
    dome(c, 'main', open, g, undefined, 40, 18);
    piping(c, 'alt', 'head', (f) => { const th = FRONT - 1.05 + 2.1 * f; return [open(th), th]; }, g + 0.002, 0.004 * hs, 24, 4);
    // the horns: out, up and over, each with its bell (a torn cap has lost the bell behind)
    [0.12, Math.PI - 0.12, BACK].forEach((th, i) => {
      const root = onHead(c, i < 2 ? 0.8 : 0.88, th, (g + 0.002) / hs).p, out = new Vector3(Math.cos(th), 0, Math.sin(th));
      const pts = [0, 0.25, 0.5, 0.75, 1].map((f) => root.clone().addScaledVector(out, 0.15 * hs * f).add(new Vector3(0, (0.085 * Math.sin(Math.PI * Math.min(1, f * 1.25)) - 0.1 * f * f) * hs, 0)));
      sweep(c.m(i === 2 ? 'main' : 'alt'), pts, (f) => (0.027 - 0.019 * f) * hs, hd, { cols: 7, caps: true });
      if (!(c.torn && i === 2)) ball(c.m('bell'), new Matrix4().makeScale(0.011 * hs, 0.011 * hs, 0.011 * hs).setPosition(pts[4].clone().add(new Vector3(0, -0.008 * hs, 0))), hd, { rows: 5, cols: 8 });
    });
    // the collar, cut in long points
    const G = topGap(c) + 0.006, n = 8;
    const edge = (th: number) => t.m('neckBase', -0.06 - 0.085 * Math.pow(Math.abs(Math.sin((th * n) / 2)), c.torn ? 0.5 : 1.4));
    c.loft('alt', 'torso', { from: edge, to: 1, rows: 12, cols: 64, lipStart: 0.004, offset: (k, th, tt) => lerp(G + 0.006 * Math.sin(Math.PI * k), 0.006, smoothstep(0.55, 0.85, k)) + napeAt(c, th, t.sOf(tt)) });
  },
});

registerPart({
  id: 'ruff',
  slot: 'neck',
  ...filed('renaissance europe'),
  label: 'Ruff',
  about: 'A wheel of starched linen set in deep pleats, standing out round the neck like a plate under the head: a courtier, a magistrate, a merchant sitting for a portrait (limp and broken open once it is torn).',
  walks: ['gentry', 'learned', 'performer'],
  channels: { main: { label: 'Linen', color: '#f2ecdc', kind: 'cloth' }, band: { label: 'Neck band', color: '#e3dac4', kind: 'cloth' } },
  build(c) {
    const t = c.t.torso, L = t.length, tn = t.m('neckBase', 0.03);
    const at = (th: number) => { const p = new Vector3(), n = new Vector3(); t.surf(tn, th, p, n); return p; };
    const f = at(FRONT), b = at(BACK), l = at(0), r = at(Math.PI);
    const centre = f.clone().add(b).add(l).add(r).multiplyScalar(0.25);
    const r0 = (f.z - b.z + l.x - r.x) / 4 + 0.006, W = 0.085, N = 14;
    band(c, 'band', 'torso', tn - 0.014 / L, tn + 0.014 / L, 0.004, 0.003);
    // the wheel: a flat ring whose outer edge goes up and down in pleats, tipped a little down at the front
    const m = new Matrix4().makeTranslation(centre.x, centre.y, centre.z).multiply(new Matrix4().makeRotationX(0.14));
    const limp = c.torn ? 0.035 : c.ragged ? 0.012 : 0;
    lathe(c.m('main'), [[r0, -0.006], [r0 + W, -0.004], [r0 + W + 0.002, 0], [r0 + W, 0.004], [r0, 0.006]], m, skinAt(t, tn), {
      cols: N * 6,
      arc: c.torn ? [FRONT + 0.25, FRONT + TAU - 0.25] : undefined,
      warp: (q, a) => {
        const k = (hyp(q.x, q.z) - r0) / W;
        q.y += 0.014 * k * Math.sin(a * N) - limp * k * k;
      },
    });
  },
});

export const MEDIEVAL_PRESETS: Record<string, FlexoidConfig> = {
  // copies books by day and brews by night, and is prouder of the beer
  Monk: {
    features: 'round',
    build: 'heavy',
    body: { height: 1.7, shoulders: 0.98, chest: 1.04, waist: 1.14, arms: 0.96, legs: 0.96 },
    colors: { skin: '#e0b494', hair: '#6a4a30', eyes: '#5a6a4a' },
    face: { brows: 'thick', eyes: 'round', mouth: 'smile', lines: 'light' },
    parts: { hair: 'balding', top: 'habit', bottom: 'briefs', boots: 'sandals', neck: 'amulet', hip: 'pouches' },
  },
  // has worn out three pairs of shoes on the way, and prays for the fourth
  Pilgrim: {
    features: 'long',
    build: 'slight',
    colors: { skin: '#d2a37e', hair: '#7a6a58', eyes: '#5a5a48' },
    face: { brows: 'thick', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'long', beard: 'full', hat: 'pilgrimhat', top: { id: 'habit', colors: { main: '#6e675a' } }, bottom: 'briefs', boots: 'wrapped', neck: 'amulet', hip: 'pouches', back: 'scrip' },
  },
  // took the cross at nineteen, and has not seen home since
  Crusader: {
    features: 'square',
    build: 'athletic',
    body: { height: 1.84, shoulders: 1.12, chest: 1.1, waist: 0.98, arms: 1.1, legs: 1.08 },
    colors: { skin: '#d6a585', hair: '#3a2a1c', eyes: '#4a5a6a' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', stubble: 'light', lines: 'light' },
    condition: 'worn',
    parts: { hair: 'short', hat: 'greathelm', top: { id: 'hauberk', colors: { tabard: '#e6e1d2', stripe: '#a3262a' } }, bottom: { id: 'breeches', colors: { main: '#4a4038', stocking: '#6a5a44' } }, boots: 'buckled', gloves: 'gauntlets', legs: 'greaves', belt: 'swordbelt', hip: 'scabbard', back: 'shield' },
  },
  // keeps the best house on the bridge, and every secret told in it
  Alewife: {
    features: 'heart',
    body: { height: 1.64, bust: 0.5, waist: 0.96, hips: 1.1, shoulders: 0.96 },
    colors: { skin: '#e3b89a', hair: '#8a4a2a', eyes: '#4a6a4a', mouth: '#a8483e' },
    face: { lashes: 'full', brows: 'thin', eyes: 'round', mouth: 'smile', lines: 'none' },
    parts: { hair: 'bun', hat: 'kerchief', top: 'kirtle', bottom: 'briefs', boots: 'lowshoes', hip: 'pouches', belt: 'sash' },
  },
  // twenty years on the town wall, and knows every thief by his walk
  // knows what the hens are saying, and charges a penny to tell you
  Witch: {
    features: 'hawk',
    age: 'elder',
    frame: 'feminine',
    build: 'slight',
    colors: { skin: '#d9c7b0', hair: '#8f8a80', eyes: '#4d7a4a' },
    face: { lashes: 'full', brows: 'thin', mouth: 'smile', lines: 'heavy' },
    condition: 'worn',
    parts: { hair: 'long', hat: { id: 'wizard', colors: { main: '#2a2530' } }, top: 'witchdress', bottom: 'stockings', boots: 'buckled', neck: 'amulet', hip: 'pouches' },
  },
  // was a keeper of the seal once, and would like his heart back
  Mummy: {
    features: 'long',
    age: 'elder',
    build: 'slight',
    body: { height: 1.74, shoulders: 0.96, chest: 0.92, waist: 0.88, arms: 0.96, legs: 0.98 },
    colors: { skin: '#b9bec7', hair: '#3a3530', eyes: '#c9a44a' },
    face: { brows: 'thin', eyes: 'narrow', mouth: 'open', lines: 'heavy' },
    condition: 'ragged',
    parts: { top: 'bandages', bottom: 'bandagelegs', hat: { id: 'headwrap', colors: { main: '#d6cbb0' } }, gloves: { id: 'handwraps', colors: { main: '#d6cbb0' } }, neck: 'usekh' },
  },
  // has not been seen at breakfast in three hundred years
  Vampire: {
    features: 'long',
    build: 'slight',
    colors: { skin: '#d8d4cc', hair: '#17151a', eyes: '#8e1f28' },
    face: { brows: 'thin', eyes: 'narrow', mouth: 'neutral' },
    parts: { hair: 'quiff', top: { id: 'vest', colors: { main: '#3a1a22', shirt: '#e9e6df' } }, bottom: { id: 'trousers', colors: { main: '#1c1a1f' } }, boots: 'lowshoes', cape: 'highcape', neck: 'jabot' },
  },
  // stood in the shield wall at seventeen, and has the nose to show for it
  Huscarl: {
    features: 'square',
    build: 'heroic',
    colors: { skin: '#e0b494', hair: '#b0733a', eyes: '#56708c' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    condition: 'worn',
    parts: { hair: 'long', beard: 'full', hat: 'nasalhelm', top: { id: 'hauberk', colors: { tabard: '#7a2a24' } }, bottom: 'hose', boots: 'buckled', belt: 'swordbelt', hip: 'scabbard', back: { id: 'shield', colors: { main: '#7a2a24' } } },
  },
  Sergeant: {
    features: 'hawk',
    body: { height: 1.78, shoulders: 1.08, chest: 1.06, waist: 1.02, arms: 1.06, legs: 1.02 },
    colors: { skin: '#c99a78', hair: '#2a2420', eyes: '#3a3a3a' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'frown', stubble: 'heavy', lines: 'heavy' },
    condition: 'worn',
    parts: { hair: 'short', beard: 'moustache', hat: { id: 'liripipe', colors: { main: '#3a4a6a', trim: '#232c40' } }, top: { id: 'brigandine', colors: { main: '#2f4a6a' } }, bottom: 'hose', boots: 'buckled', gloves: 'gauntlets', arms: 'vambraces', belt: 'swordbelt', hip: 'scabbard' },
  },
  // counts the cloth in by the ell and the silver out by the grain
  Burgher: {
    features: 'fine',
    frame: 'feminine',
    build: 'average',
    colors: { skin: '#e8c9a8', hair: '#8a5a2c', eyes: '#4a6a5a' },
    face: { lashes: 'full', brows: 'thin', mouth: 'smile' },
    parts: { hair: 'bun', top: 'cotehardie', bottom: 'briefs', boots: 'lowshoes', hip: 'keys' },
  },
  // lost the estate at cards, kept the hat
  Cavalier: {
    features: 'heart',
    build: 'average',
    body: { height: 1.78, shoulders: 1.0, chest: 0.98, waist: 0.96, arms: 1.0, legs: 1.02 },
    colors: { skin: '#e8c4a0', hair: '#3a2618', eyes: '#3a2618' },
    face: { brows: 'thin', mouth: 'smile', lines: 'none' },
    parts: { hair: 'long', beard: 'goatee', hat: 'feathered', top: 'buffcoat', bottom: { id: 'breeches', colors: { main: '#3a3f5a' } }, boots: 'buckettops', gloves: 'gauntlets', harness: 'baldric', hip: 'scabbard' },
  },
  // rode in with the news and has not been asked to sit down yet
  Dragoon: {
    features: 'long',
    build: 'athletic',
    body: { height: 1.8, shoulders: 1.04, chest: 1.02, waist: 0.96, arms: 1.0, legs: 1.02 },
    colors: { skin: '#e3b890', hair: '#6a4426', eyes: '#3a4a5a' },
    face: { brows: 'thick', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'long', beard: 'goatee', hat: 'morion', top: 'buffcoat', harness: 'cuirass', bottom: { id: 'breeches', colors: { main: '#5a4a3a' } }, boots: 'tall', gloves: 'gauntlets', belt: 'swordbelt', hip: 'scabbard' },
  },
  // has stood at the same gate through three sieges and two mayors
  Pikeman: {
    features: 'broad',
    build: 'average',
    colors: { skin: '#d9b08c', hair: '#5a3d28', eyes: '#4a5a6a' },
    face: { brows: 'thick', mouth: 'neutral', stubble: 'light' },
    parts: { hair: 'short', beard: 'goatee', hat: 'morion', top: { id: 'brigandine', colors: { main: '#6b2f2a' } }, bottom: { id: 'breeches', colors: { main: '#c9a24a' } }, boots: 'buckled', gloves: 'gauntlets', belt: 'swordbelt', hip: 'scabbard' },
  },
  // draws a bow a boy could not bend, and complains of his shoulder
  Bowman: {
    features: 'lean',
    build: 'athletic',
    colors: { skin: '#c99a78', hair: '#3a2a1c', eyes: '#3a4a3a' },
    face: { brows: 'thick', mouth: 'neutral' },
    parts: { hair: 'short', hat: 'sallet', top: { id: 'gambeson', colors: { main: '#5c6b4a' } }, bottom: { id: 'hose', colors: { left: '#3a3f47', right: '#3a3f47' } }, boots: 'lowshoes', arms: 'bracer', back: 'quiver', belt: 'swordbelt', hip: 'dagger' },
  },
  // keeps the hours, the accounts and the bees
  Nun: {
    features: 'round',
    frame: 'feminine',
    age: 'elder',
    build: 'average',
    colors: { skin: '#ecc9a8', hair: '#8a8a8a', eyes: '#5a6a7a' },
    face: { brows: 'thin', mouth: 'smile', lines: 'light' },
    parts: { hat: 'wimple', top: { id: 'habit', colors: { main: '#2a2a30' } }, bottom: 'briefs', boots: 'lowshoes', neck: 'amulet' },
  },
  // carries six tankards in two hands and the reckoning in her head
  Barmaid: {
    features: 'heart',
    frame: 'feminine',
    build: 'average',
    colors: { skin: '#e8c0a0', hair: '#8a4a26', eyes: '#4a6a4a' },
    face: { lashes: 'full', brows: 'thin', mouth: 'smile' },
    parts: { hair: 'long', hat: 'kerchief', top: { id: 'openshirt', colors: { main: '#e6dfcc' } }, belt: 'corset', bottom: { id: 'longskirt', colors: { main: '#3f5a4a' } }, boots: 'lowshoes' },
  },
  // weighs every word as he weighs wool, and gives short measure of neither
  Alderman: {
    features: 'heavy',
    age: 'elder',
    build: 'heavy',
    colors: { skin: '#e2bd9c', hair: '#b9b3a8', eyes: '#4a5a6a' },
    face: { brows: 'thick', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'balding', beard: 'full', top: 'houppelande', neck: 'chain', bottom: { id: 'hose', colors: { left: '#2a2a30', right: '#2a2a30' } }, boots: 'lowshoes' },
  },
  // the only one at court who may say it
  Jester: {
    features: 'long',
    build: 'slight',
    colors: { skin: '#e2b392', hair: '#8a5a2c', eyes: '#4a6a5a' },
    face: { brows: 'thin', mouth: 'smile' },
    parts: { hat: 'jestercap', top: 'motley', bottom: { id: 'hose', colors: { left: '#e8b23a', right: '#b8323a' } }, boots: 'elf' },
  },
  // has sat for four portraits and paid for none
  Courtier: {
    features: 'fine',
    build: 'slight',
    colors: { skin: '#ecd0b4', hair: '#2a1c12', eyes: '#4a3a2a' },
    face: { brows: 'thin', mouth: 'neutral' },
    parts: { hair: 'short', beard: 'goatee', neck: 'ruff', top: { id: 'doublet', colors: { main: '#231f2b' } }, bottom: { id: 'breeches', colors: { main: '#231f2b' } }, boots: 'buckled', ears: 'drop', belt: 'swordbelt', hip: 'scabbard' },
  },
  // signed on for one voyage eleven years ago
  Corsair: {
    features: 'square',
    build: 'athletic',
    colors: { skin: '#b98a62', hair: '#1c1512', eyes: '#3a2a1c' },
    face: { brows: 'thick', mouth: 'smile', stubble: 'light' },
    parts: { hair: 'long', hat: { id: 'kerchief', colors: { main: '#8f2a22' } }, glasses: 'eyepatch', top: 'openshirt', bottom: { id: 'breeches', colors: { main: '#2b2f3a' } }, boots: 'buckled', belt: { id: 'sash', colors: { main: '#8f2a22' } }, hip: 'dagger', ears: 'hoop' },
  },
};
