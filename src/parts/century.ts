import { DEG, TAU } from '../core/math';
import type { Skin } from '../core/bones';
import { themed } from './types';
import { BACK, band, FRONT, INK, LAYER, near, patch, piping, ridge, rivets, skirt, skirtLines, strokes } from './util';
import { bodyLines, Line } from './tops';
import { buttonRow, overShoulder, turnCollar } from './modern';
import { coatCovers, longCoat } from './casual';
import { ribbon, torsoSkin } from './back';
import { on, slab, Y } from './gear';
import { topGap } from './capes';
import { dome, gapOf, lineOf } from './hats';
import { Vector3 } from 'three';

const registerPart = themed('modern');

/**
 * The twentieth century in uniform: what the armies of its two great wars and the long watch after them put on a
 * conscript. Generic: no nation's cut, badge or colour; the channels take any of them.
 */

registerPart({
  id: 'fieldtunic',
  slot: 'top',
  label: 'Field tunic',
  about: 'A wool service tunic buttoned to a fall collar, with four flapped pockets, shoulder straps and a leather belt over it, its skirt to the top of the thigh: the soldier of the first half of the century, of any army.',
  walks: ['guard', 'labourer', 'traveller'],
  themes: ['modern', 'wasteland'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Wool', color: '#6b6a47' }, trim: { label: 'Collar & flaps', color: '#5d5c3d' }, strap: { label: 'Belt', color: '#5a3a24', kind: 'leather' }, buttons: { label: 'Buttons & buckle', color: '#b8923f', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.002;
    const neck: Line = (th) => t.m('neckBase', 0.0 - 0.02 * near(th, FRONT, 0.4));
    const { fit, shape, waist, sl } = longCoat(c, { length: 0.15, flare: 0.05, neck, O });
    turnCollar(c, 'trim', O + 0.001, { gap: 0.07, leaf: 0.034, point: 0.03, roll: 0.01 });
    const top = neck(FRONT) - 0.012 / L;
    ridge(c, 'main', 'torso', waist, top, FRONT, 0.06, (_k, th, tt) => fit(th, tt), 0.0022, 40);
    buttonRow(c, 'buttons', waist + 0.05 / L, top - 0.015 / L, c.ragged ? 3 : 4, FRONT, O + 0.0036, 0.006, 2);
    // breast pockets with a box pleat and a pointed flap; skirt pockets under the belt
    for (const s of [1, -1]) {
      const mid = FRONT + s * 0.52, p0 = t.m('chest', -0.07), p1 = t.m('chest', 0.012);
      patch(c, 'main', 'torso', p0, p1, mid - 0.22, mid + 0.22, (_k, th, tt) => fit(th, tt) + 0.0008, 0.0026, 5);
      patch(c, 'trim', 'torso', p1 - 0.03 / L, p1 + 0.006 / L, mid - 0.24, mid + 0.24, (_k, th, tt) => fit(th, tt) + 0.003, 0.002, 3);
      strokes(c, 'ink', 'torso', O + 0.004, [[p0 + 0.004 / L, p1 - 0.03 / L, mid, mid]], { taper: false, width: 0.0014, n: 6 });
      rivets(c, 'buttons', 'torso', p1 - 0.02 / L, [mid], O + 0.0056, 0.0042);
      if (!(c.torn && s < 0)) skirt(c, 'trim', { ...shape, theta: [mid + s * 0.1 - 0.26, mid + s * 0.1 + 0.26], range: [0.28, 0.42], extra: 0.003, lip: 0.002, cols: 4 });
      skirt(c, 'main', { ...shape, theta: [mid + s * 0.1 - 0.24, mid + s * 0.1 + 0.24], range: [0.42, 0.86], extra: 0.0018, lip: 0.002, cols: 4 });
    }
    band(c, 'strap', 'torso', t.m('waist', -0.05), t.m('waist', -0.012), O + 0.002, 0.004);
    rivets(c, 'buttons', 'torso', t.m('waist', -0.031), [FRONT], O + 0.0065, 0.014);
    bodyLines(c, 'ink', fit, waist + 0.02 / L, { front: 0.0 });
    skirtLines(c, 'ink', shape, [BACK, FRONT + 1.5, FRONT - 1.5], [0.2, 0.95]);
    c.sides((side) => {
      const tube = c.tube('arm', side), w = arm.m('wrist', -0.05);
      patch(c, 'trim', tube, arm.m('shoulder', -0.02), arm.m('shoulder', 0.05), 70 * DEG, 110 * DEG, (_k, th, tt) => sl(th, tt) + 0.003, 0.003, 4);
      rivets(c, 'buttons', tube, arm.m('shoulder', -0.012), [90 * DEG], sl(0, 0) + 0.0075, 0.0044);
      strokes(c, 'ink', tube, (th, tt) => sl(th, tt) + 0.0004, [[w, w, 0, TAU]], { taper: false, width: 0.0013, n: 16 });
    });
  },
  covers: coatCovers,
});

registerPart({
  id: 'greatcoat',
  slot: 'top',
  label: 'Greatcoat',
  about: 'A heavy double-breasted wool coat to the calf with a deep collar that turns up to the ears, two rows of metal buttons, turned-back cuffs and a half belt behind: a sentry in winter, a retreat through snow, a railway platform at dawn.',
  walks: ['guard', 'traveller', 'labourer', 'gentry'],
  themes: ['historic', 'modern', 'wasteland'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Wool', color: '#5a6068' }, trim: { label: 'Collar & cuffs', color: '#4a5058' }, buttons: { label: 'Buttons', color: '#b8923f', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer + 0.002;
    const neck: Line = (th) => t.m('neckBase', -0.004 - 0.05 * Math.pow(near(th, FRONT, 0.5), 1.2));
    const { fit, shape, waist, sl } = longCoat(c, { length: c.torn ? 0.4 : 0.62, flare: 0.2, neck, O });
    turnCollar(c, 'trim', O + 0.001, { gap: 0.14, leaf: 0.07, point: 0.06, roll: 0.018, spread: 1.0 });
    const edge = FRONT - 0.36, top = neck(edge) - 0.01 / L;
    ridge(c, 'main', 'torso', waist, top, edge, 0.04, (_k, th, tt) => fit(th, tt), 0.003, 40);
    skirt(c, 'main', { ...shape, theta: [edge - 0.04, edge + 0.04], range: [0, 0.98], extra: 0.003, lip: 0, cols: 2 });
    for (const s of [1, -1]) buttonRow(c, 'buttons', waist + 0.02 / L, t.m('chest', 0.01), c.ragged ? 3 : 4, FRONT + s * 0.26, O + 0.0034, 0.0078, s + 7);
    // the half belt across the small of the back on two buttons, and the vent under it
    band(c, 'trim', 'torso', t.m('waist', -0.045), t.m('waist', -0.01), O + 0.002, 0.0035, { theta: [BACK - 0.7, BACK + 0.7], cols: 10 });
    rivets(c, 'buttons', 'torso', t.m('waist', -0.028), [BACK - 0.58, BACK + 0.58], O + 0.006, 0.0068);
    skirtLines(c, 'ink', shape, [BACK, FRONT + 1.5, FRONT - 1.5], [0.12, 0.96]);
    for (const s of [1, -1]) skirt(c, 'trim', { ...shape, theta: [FRONT + s * 0.95 - 0.22, FRONT + s * 0.95 + 0.22], range: [0.16, 0.24], extra: 0.003, lip: 0.002, cols: 4 });
    bodyLines(c, 'ink', fit, waist + 0.02 / L, { front: 0.0 });
    c.sides((side) => {
      const tube = c.tube('arm', side), w = arm.m('wrist', -0.012);
      if (!c.torn) band(c, 'trim', tube, w - 0.085 / AL, w + 0.002 / AL, sl(0, w) + 0.0004, 0.0034);
      patch(c, 'trim', tube, arm.m('shoulder', -0.02), arm.m('shoulder', 0.05), 70 * DEG, 110 * DEG, (_k, th, tt) => sl(th, tt) + 0.003, 0.003, 4);
      rivets(c, 'buttons', tube, arm.m('shoulder', -0.012), [90 * DEG], sl(0, 0) + 0.0075, 0.0048);
    });
  },
  covers: coatCovers,
});

registerPart({
  id: 'webbing',
  slot: 'harness',
  label: 'Webbing & pouches',
  about: 'A soldier\'s load on canvas straps: a broad belt, braces over both shoulders crossed behind, two ammunition pouches each side of the buckle and a haversack on the left hip.',
  walks: ['guard'],
  themes: ['modern', 'wasteland'],
  channels: { main: { label: 'Canvas', color: '#8f8a5c' }, metal: { label: 'Buckles & studs', color: '#b8923f', kind: 'metal' } },
  build(c) {
    const d = c.d, t = c.t.torso, gap = topGap(c) + 0.004, skin = torsoSkin(c);
    const yW = d.hipY + 0.1 - d.shoulderY;
    // braces: straight down the front, crossing to the other side behind
    for (const sgn of [1, -1]) {
      if (c.torn && sgn < 0) continue;
      const pts = overShoulder(c, sgn, [[-86, yW], [-85, -0.27], [-78, -0.11], [-64, -0.045], [-50, 0.004], [-24, 0.046], [22, 0.05], [52, 0.004], [60, -0.09], [63, -0.24], [64, yW]], gap);
      ribbon(c.m('main'), pts, 0.02, 0.0034, skin);
      const q = pts[Math.round(pts.length * 0.78)];
      slab(c.m('metal'), { p: q.p.clone().addScaledVector(q.n, 0.003), n: q.n }, Y, 0.046, 0.016, 0.004, skin(q.p).slice() as Skin, { square: 0.85 });
    }
    const b0 = t.tOf(d.hipY + 0.07), b1 = t.tOf(d.hipY + 0.118), bm = (b0 + b1) / 2;
    band(c, 'main', 'torso', b0, b1, gap, 0.004);
    rivets(c, 'metal', 'torso', bm, [FRONT], gap + 0.006, 0.016);
    // pouches: two a side, each with a flap and a stud (one lost from a torn set); the haversack
    for (const s of [1, -1]) for (const k of [0, 1]) {
      if (c.torn && s < 0 && k === 1) continue;
      const th = FRONT + s * (0.3 + 0.3 * k), at = on(t, bm - 0.012 / t.length, th, gap + 0.006), sk = skin(at.p).slice() as Skin;
      slab(c.m('main'), at, Y, 0.062, 0.085, 0.034, sk, { square: 0.8 });
      slab(c.m('main'), { p: at.p.clone().addScaledVector(at.n, 0.019).add(new Vector3(0, 0.026, 0)), n: at.n }, Y, 0.066, 0.036, 0.006, sk, { square: 0.8 });
      slab(c.m('metal'), { p: at.p.clone().addScaledVector(at.n, 0.023).add(new Vector3(0, 0.014, 0)), n: at.n }, Y, 0.01, 0.01, 0.004, sk, { square: 0.4 });
    }
    if (!c.ragged) {
      const at = on(t, bm - 0.06 / t.length, FRONT + 1.45, gap + 0.008), sk = skin(at.p).slice() as Skin;
      slab(c.m('main'), at, Y, 0.17, 0.16, 0.05, sk, { square: 0.8 });
      slab(c.m('main'), { p: at.p.clone().addScaledVector(at.n, 0.027).add(new Vector3(0, 0.04, 0)), n: at.n }, Y, 0.175, 0.085, 0.006, sk, { square: 0.8 });
      for (const e of [-1, 1]) slab(c.m('metal'), { p: at.p.clone().addScaledVector(at.n, 0.031).add(new Vector3(0, 0.006, e * 0.045)), n: at.n }, Y, 0.012, 0.016, 0.004, sk, { square: 0.5 });
    }
  },
});

registerPart({
  id: 'sidecap',
  slot: 'hat',
  label: 'Side cap',
  about: 'A soft folding cap like an upturned boat, worn tilted over one eyebrow, its turned-up sides piped in a second colour: off duty, in barracks, on leave.',
  walks: ['guard', 'labourer', 'performer'],
  themes: ['modern', 'wasteland'],
  channels: { main: { label: 'Wool', color: '#6b6a47' }, trim: { label: 'Piping', color: '#b8923f' }, buttons: { label: 'Buttons', color: '#b8923f', kind: 'metal' }, ink: INK },
  hat: { hair: 'tuck', line: 0.74 },
  build(c) {
    const hs = c.d.hs;
    const line = lineOf(c), g = gapOf(c, line - 0.03) + 0.004;
    // the crown: pinched to a ridge from front to back, so that it stands higher along the middle than a skull does
    const peak = (k: number, th: number) => g + 0.03 * hs * Math.pow(k, 2.2) * Math.pow(Math.abs(Math.sin(th - FRONT)) < 0.5 ? 1 - Math.abs(Math.sin(th - FRONT)) / 0.5 : 0, 1.5);
    dome(c, 'main', line, peak, undefined, 40, 16);
    // the turned-up sides: a second wall outside the crown, highest at the temples, piped along its top
    const up = (th: number) => line + 0.1 + 0.035 * Math.abs(Math.sin(th - FRONT));
    c.loft('main', 'head', { from: line - 0.01, to: up, rows: 5, cols: 40, lipStart: 0.004, lipEnd: 0.004, offset: (k) => g + 0.003 + 0.002 * k });
    piping(c, 'trim', 'head', (f) => [up(f * TAU), f * TAU], g + 0.0055, 0.0022 * hs, 36, 4);
    if (!c.ragged) rivets(c, 'buttons', 'head', line + 0.045, [FRONT - 0.07, FRONT + 0.07], g + 0.006, 0.0036 * hs);
  },
});
