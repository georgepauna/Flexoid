import { DEG, lerp, smoothstep, TAU } from '../core/math';
import { sweep } from '../core/builder';
import { lathe } from '../core/prims';
import type { Skin } from '../core/bones';
import { Ctx, registerPart } from './types';
import { BACK, band, creases, finer, FRONT, INK, LAYER, legCover, near, patch, piping, ridge, rivets, seat, seatCover, skirt, skirtLines, strokes } from './util';
import { armCover, bodice, bodyLines, collarTrim, cuffs, Fit, fitted, fittedSleeves, Line, neckline, torsoCover, vneck } from './tops';
import { legLines, Off, tailoring } from './bottoms';
import { FRONT_POCKETS } from './pockets';
import { buttonRow, overShoulder, turnCollar } from './modern';
import { coatCovers, longCoat } from './casual';
import { ribbon, torsoSkin } from './back';
import { on, slab, Y } from './gear';
import { topGap } from './capes';
import { bandFrame, dome, gapOf, lineOf } from './hats';
import { Vector3 } from 'three';
import { filed } from './worlds';


/**
 * The twentieth century in uniform: what the armies of its two great wars and the long watch after them put on a
 * conscript. Generic: no nation's cut, badge or colour; the channels take any of them.
 */

// the service tunic of the century, in wool to the wrist and the throat, or (`open`) in drill with the collar open and the sleeves cut short
function serviceTunic(c: Ctx, open: boolean): void {
  const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.002;
  // (the open one lies back from the throat in a V)
  const neck: Line = (th) => t.m('neckBase', open ? -0.004 - 0.075 * Math.pow(near(th, FRONT, 0.42), 1.3) : 0.0 - 0.02 * near(th, FRONT, 0.4));
  const end = open ? arm.m('elbow', -0.07) : arm.m('wrist', -0.012);
  const { fit, shape, waist, sl } = longCoat(c, { length: 0.15, flare: 0.05, neck, O, sleeve: end });
  turnCollar(c, 'trim', O + 0.001, open ? { gap: 0.2, leaf: 0.04, point: 0.045, roll: 0.008 } : { gap: 0.07, leaf: 0.034, point: 0.03, roll: 0.01 });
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
    const tube = c.tube('arm', side), w = end - (open ? 0.022 : 0.038) / AL;
    patch(c, 'trim', tube, arm.m('shoulder', -0.02), arm.m('shoulder', 0.05), 70 * DEG, 110 * DEG, (_k, th, tt) => sl(th, tt) + 0.003, 0.003, 4);
    rivets(c, 'buttons', tube, arm.m('shoulder', -0.012), [90 * DEG], sl(0, 0) + 0.0075, 0.0044);
    strokes(c, 'ink', tube, (th, tt) => sl(th, tt) + 0.0004, [[w, w, 0, TAU]], { taper: false, width: 0.0013, n: 16 });
  });
}

registerPart({
  id: 'fieldtunic',
  slot: 'top',
  ...filed('machine europe | modern wasteland'),
  label: 'Field tunic',
  about: 'A wool service tunic buttoned to a fall collar, with four flapped pockets, shoulder straps and a leather belt over it, its skirt to the top of the thigh: the soldier of the first half of the century, of any army.',
  walks: ['guard', 'labourer', 'traveller'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Wool', color: '#6b6a47' }, trim: { label: 'Collar & flaps', color: '#5d5c3d' }, strap: { label: 'Belt', color: '#5a3a24', kind: 'leather' }, buttons: { label: 'Buttons & buckle', color: '#b8923f', kind: 'metal' }, ink: INK },
  build: (c) => serviceTunic(c, false),
  covers: coatCovers,
});

registerPart({
  id: 'bushjacket',
  slot: 'top',
  ...filed('steam machine europe | modern wasteland'),
  label: 'Bush jacket',
  about: 'The service tunic cut for the heat in pale cotton drill: the collar open at the throat, the sleeves ending above the elbow, four flapped pockets and a belt over it. Khaki drill: a garrison in the tropics, a desert column, a surveyor, a game warden, a war correspondent.',
  walks: ['guard', 'traveller', 'learned', 'gentry'],
  tags: ['outer', 'skirted', 'sleeves'],
  channels: { main: { label: 'Drill', color: '#c9b78a' }, trim: { label: 'Collar & flaps', color: '#bba878' }, strap: { label: 'Belt', color: '#b09c6c' }, buttons: { label: 'Buttons & buckle', color: '#8a7a52', kind: 'plastic' }, ink: INK },
  build: (c) => serviceTunic(c, true),
  covers: (c) => coatCovers(c, c.t.armL.m('elbow', -0.07)),
});

registerPart({
  id: 'dresstunic',
  slot: 'top',
  ...filed('steam machine europe | modern'),
  label: 'Dress tunic',
  about: 'The tunic of the parade ground and the ballroom: buttoned to a stand collar with one row of bright buttons, piped down the front and round the cuffs, a board of braid on each shoulder, cords looped from the right shoulder to the breast, two rows of medal ribbons on the left and a belt of cloth. An officer at a review, a guard at a palace gate, an attaché, a bandmaster. A ragged one has lost its cords; a torn one its ribbons as well.',
  walks: ['guard', 'gentry'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Cloth', color: '#1f2a44' }, trim: { label: 'Collar & cuffs', color: '#8a1f28' }, piping: { label: 'Piping', color: '#d9b85a' }, braid: { label: 'Braid & cords', color: '#d9b85a', kind: 'metal' }, ribbons: { label: 'Ribbons', color: '#a8404a' }, strap: { label: 'Belt', color: '#e9e6df' }, buttons: { label: 'Buttons & buckle', color: '#d9b85a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.002;
    const neck: Line = () => t.m('neckBase', 0.004);
    const end = arm.m('wrist', -0.012);
    const { fit, shape, waist, sl } = longCoat(c, { length: 0.15, flare: 0.04, neck, O, sleeve: end });
    // the stand collar, closed at the throat, piped along its top
    band(c, 'trim', 'torso', t.m('neckBase', 0.0), t.m('neckBase', 0.034), O + 0.0005, 0.003);
    band(c, 'piping', 'torso', t.m('neckBase', 0.031), t.m('neckBase', 0.038), O + 0.002, 0.0025);
    // the front edge piped, one row of buttons beside it
    const top = neck(FRONT) - 0.006 / L;
    ridge(c, 'piping', 'torso', t.m('belt', -0.1), top, FRONT + 0.05, 0.02, (_k, th, tt) => fit(th, tt), 0.0022, 40);
    buttonRow(c, 'buttons', waist + 0.05 / L, top - 0.018 / L, c.ragged ? 6 : 7, FRONT - 0.02, O + 0.0036, 0.0062, 2);
    // the belt and its plate
    band(c, 'strap', 'torso', t.m('waist', -0.052), t.m('waist', -0.008), O + 0.002, 0.004);
    rivets(c, 'buttons', 'torso', t.m('waist', -0.03), [FRONT], O + 0.0065, 0.016);
    // ribbons in two rows on the left breast, every other one of the braid's colour
    if (!c.torn) for (let row = 0; row < 2; row++) for (let i = 0; i < 3; i++) {
      const p1 = t.m('chest', 0.024 - row * 0.026), th = FRONT - 0.36 - i * 0.16;
      patch(c, (i + row) % 2 ? 'braid' : 'ribbons', 'torso', p1 - 0.021 / L, p1, th - 0.074, th + 0.074, (_k, a, tt) => fit(a, tt) + 0.0012, 0.0016, 2);
    }
    // cords from the right shoulder, two loops of them to the second button
    if (!c.ragged && !c.torn) for (const [sag, r] of [[0.03, 0.0032], [0.06, 0.0028]]) {
      const t0 = t.m('collar', -0.012), t1 = top - 0.07 / L;
      piping(c, 'braid', 'torso', (f) => [lerp(t0, t1, f) - (sag / L) * Math.sin(Math.PI * f), FRONT + lerp(0.95, 0.06, f)], (th, tt) => fit(th, tt) + 0.003, r, 14);
    }
    bodyLines(c, 'ink', fit, waist + 0.02 / L, { front: 0.0 });
    skirtLines(c, 'ink', shape, [BACK, FRONT + 1.5, FRONT - 1.5], [0.2, 0.95]);
    // shoulder boards with a button, and deep cuffs piped along their top
    c.sides((side) => {
      const tube = c.tube('arm', side);
      patch(c, 'braid', tube, arm.m('shoulder', -0.024), arm.m('shoulder', 0.045), 66 * DEG, 114 * DEG, (_k, th, tt) => sl(th, tt) + 0.0035, 0.004, 4);
      rivets(c, 'buttons', tube, arm.m('shoulder', -0.016), [90 * DEG], sl(0, 0) + 0.009, 0.0044);
      band(c, 'trim', tube, end - 0.07 / AL, end + 0.003 / AL, sl(0, end) + 0.0012, 0.003);
      band(c, 'piping', tube, end - 0.078 / AL, end - 0.068 / AL, sl(0, end) + 0.002, 0.0025);
    });
  },
  covers: coatCovers,
});

registerPart({
  id: 'greatcoat',
  slot: 'top',
  ...filed('steam machine europe | modern wasteland'),
  label: 'Greatcoat',
  about: 'A heavy double-breasted wool coat to the calf with a deep collar that turns up to the ears, two rows of metal buttons, turned-back cuffs and a half belt behind: a sentry in winter, a retreat through snow, a railway platform at dawn.',
  walks: ['guard', 'traveller', 'labourer', 'gentry'],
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
  id: 'peacoat',
  slot: 'top',
  ...filed('steam machine europe | modern wasteland'),
  label: 'Pea coat',
  about: 'A short double-breasted coat of thick navy wool, cut to the hip: a broad collar that turns up against the wind, two rows of big buttons, a slanted hand pocket each side and a button on the cuff. A watch on deck, a docker, a fisherman ashore, anyone on a cold quay.',
  walks: ['labourer', 'traveller', 'guard', 'townsfolk'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Wool', color: '#232a3a' }, trim: { label: 'Collar', color: '#2e3850' }, buttons: { label: 'Buttons', color: '#a8966a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.outer + 0.002;
    const neck: Line = (th) => t.m('neckBase', -0.004 - 0.06 * Math.pow(near(th, FRONT, 0.5), 1.2));
    const { fit, shape, waist, sl } = longCoat(c, { length: c.torn ? 0.06 : 0.11, flare: 0.1, neck, O });
    turnCollar(c, 'trim', O + 0.001, { gap: 0.16, leaf: 0.075, point: 0.07, roll: 0.018, spread: 1.1 });
    // the front edge lapped well over to one side, and three buttons a row (one row a button short on a ragged coat)
    const edge = FRONT - 0.4, top = neck(edge) - 0.01 / L;
    ridge(c, 'main', 'torso', waist, top, edge, 0.04, (_k, th, tt) => fit(th, tt), 0.003, 40);
    skirt(c, 'main', { ...shape, theta: [edge - 0.04, edge + 0.04], range: [0, 0.98], extra: 0.003, lip: 0, cols: 2 });
    for (const s of [1, -1]) buttonRow(c, 'buttons', waist - 0.005 / L, t.m('chest', -0.02), c.ragged && s > 0 ? 2 : 3, FRONT + s * 0.27, O + 0.0036, 0.0125, s + 3);
    // a slanted welt pocket each side, a seam down the back to a short vent
    for (const s of [1, -1]) strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0006, [[waist - 0.012 / L, waist + 0.05 / L, FRONT + s * 0.62, FRONT + s * 0.86]], { taper: false, width: 0.0034 });
    skirtLines(c, 'ink', shape, [BACK], [0.2, 0.96]);
    bodyLines(c, 'ink', fit, waist + 0.02 / L, { front: 0.0 });
    c.sides((side) => {
      const tube = c.tube('arm', side), w = arm.m('wrist', -0.012);
      strokes(c, 'ink', tube, sl(0, w) + 0.0006, [[w - 0.06 / arm.length, w - 0.06 / arm.length, 0, TAU]], { taper: false, width: 0.0014, n: 14 });
      if (!c.torn) rivets(c, 'buttons', tube, w - 0.03 / arm.length, [90 * DEG], sl(0, w) + 0.004, 0.0058);
    });
  },
  covers: coatCovers,
});

registerPart({
  id: 'webbing',
  slot: 'harness',
  ...filed('machine europe | modern wasteland'),
  label: 'Webbing & pouches',
  about: 'A soldier\'s load on canvas straps: a broad belt, braces over both shoulders crossed behind, two ammunition pouches each side of the buckle and a haversack on the left hip.',
  walks: ['guard'],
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
  ...filed('machine europe | modern wasteland'),
  label: 'Side cap',
  about: 'A soft folding cap like an upturned boat, worn tilted over one eyebrow, its turned-up sides piped in a second colour: off duty, in barracks, on leave.',
  walks: ['guard', 'labourer', 'performer'],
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

/** The lower deck: a rating's jumper, bell-bottoms and round cap, as navies wore them for a hundred years. */
registerPart({
  id: 'sailorjumper',
  slot: 'top',
  ...filed('steam machine europe | modern'),
  label: 'Sailor\'s jumper',
  about: 'A serge jumper pulled on over the head: a V neck over a striped vest, a broad collar that lies on the shoulders and hangs square down the back with tapes round its edge, a dark silk tied at the point of the V, and plain sleeves to a buttoned cuff. A rating on a quay, a gun crew, a liberty boat, a recruiting poster.',
  walks: ['guard', 'labourer', 'traveller'],
  tags: ['longsleeve'],
  channels: { main: { label: 'Serge', color: '#1f2a44', kind: 'felt' }, collar: { label: 'Collar', color: '#2f4f86' }, trim: { label: 'Tapes', color: '#f1efe8' }, shirt: { label: 'Vest', color: '#f1efe8', kind: 'knit' }, scarf: { label: 'Silk', color: '#17171b' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.top + 0.001;
    const fit: Fit = () => O + 0.002;
    const neck = vneck(c, 0.115, 0.62), hem = t.m('hips', 0.01), v = neck(FRONT);
    // the vest in the V, three stripes across it
    const high = neckline(c, 0.004);
    bodice(c, 'shirt', v - 0.03 / L, high, O - 0.0012, [FRONT - 0.85, FRONT + 0.85], 8, 16);
    for (let i = 0; i < 3; i++) strokes(c, 'collar', 'torso', O - 0.0006, [[v + (0.024 + 0.03 * i) / L, v + (0.024 + 0.03 * i) / L, FRONT - 0.1 - 0.1 * i, FRONT + 0.1 + 0.1 * i]], { taper: false, width: 0.005, n: 6 });
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    band(c, 'main', 'torso', hem, hem + 0.03 / L, O + 0.0034, 0.003);
    bodyLines(c, 'ink', fit, hem, { front: 0 });
    // the collar: along the V in front, square down the back to the shoulder blades, two rows of tape round its edge
    collarTrim(c, 'collar', neck, O + 0.0026, 0.05);
    const c0 = t.m('chest', 0.005), c1 = t.m('neckBase', -0.012), W = 1.0, CO: Off = () => O + 0.0032;
    patch(c, 'collar', 'torso', c0, c1, BACK - W, BACK + W, CO, 0.0028, 9);
    if (!c.torn) for (const d of [0.014, 0.032]) {
      const lo = c0 + d / L, w = W - d * 6;
      strokes(c, 'trim', 'torso', O + 0.0085, [[lo, lo, BACK - w, BACK + w], [lo, c1 - 0.01 / L, BACK - w, BACK - w], [lo, c1 - 0.01 / L, BACK + w, BACK + w]], { taper: false, width: 0.0034, n: 12 });
    }
    // the silk: a knot at the point of the V and two ends under it
    rivets(c, 'scarf', 'torso', v - 0.012 / L, [FRONT], O + 0.0046, 0.012);
    if (!c.ragged) strokes(c, 'scarf', 'torso', O + 0.0042, [[v - 0.02 / L, v - 0.085 / L, FRONT - 0.015, FRONT - 0.09], [v - 0.02 / L, v - 0.075 / L, FRONT + 0.015, FRONT + 0.08]], { width: 0.008, n: 6 });
    const end = arm.m('wrist', -0.005), sl = fitted(c, O, { tight: 0.004, slack: 0.007 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', lip: 0.004, neck });
    cuffs(c, 'main', end, sl(0, end) + 0.0008, 0.045, 0.0026);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.01), c.t.torso.m('collar', -0.03)), ...armCover(c.t.armL.m('wrist', -0.02))],
});

registerPart({
  id: 'bellbottoms',
  slot: 'bottom',
  ...filed('steam machine europe | modern'),
  keeps: FRONT_POCKETS,
  tags: ['trousers'],
  label: 'Bell-bottoms',
  about: 'Serge trousers cut close on the thigh and wide from the knee down, so that they roll up over the knee to scrub a deck, with a broad buttoned flap across the front in place of a fly. A rating\'s, and any deckhand\'s after him.',
  walks: ['guard', 'labourer', 'traveller'],
  channels: { main: { label: 'Serge', color: '#1f2a44', kind: 'felt' }, buckle: { label: 'Buttons', color: '#1a1a1e', kind: 'plastic' }, ink: INK },
  build(c) {
    const top = seat(c, 'main', LAYER.bottom), leg = c.t.legL, L = leg.length, TL = c.t.torso.length;
    const knee = leg.m('knee', 0.01), fold = creases(leg, knee, BACK, 0.003), end = leg.m('ankle', -0.03);
    // close to the knee, then out in a bell that covers the shoe behind
    const off: Off = (_k, th, t) => LAYER.bottom + 0.001 + 0.004 * smoothstep(0.08, 0.5, t / end) + fold(th, t) + (0.05 + 0.014 * near(th, BACK, 1.4)) * Math.pow(smoothstep(knee - 0.04, end, t), 1.4);
    const rows = finer(leg, knee, 26, 0.14);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), to = end - (c.ragged ? 0.05 * c.rand(sgn > 0 ? 11 : 12) : 0) / L;
      c.loft('main', tube, { from: 0, to, offset: off, lipEnd: 0.008, rows });
      legLines(c, 'ink', tube, sgn, (th, t) => off(0, th, t), to, { stack: false });
    });
    tailoring(c, 'main', top, LAYER.bottom, { loops: false, back: false, ink: 'ink' });
    // the flap: a seam down each side of the front and across under it, buttons up the sides
    const f0 = top - 0.115 / TL, w = 0.52;
    strokes(c, 'ink', 'torso', LAYER.bottom + 0.0012, [[f0, top - 0.01 / TL, FRONT - w, FRONT - w], [f0, top - 0.01 / TL, FRONT + w, FRONT + w], [f0, f0, FRONT - w, FRONT + w]], { taper: false, width: 0.0013, n: 10 });
    const n = c.ragged ? 2 : 3;
    for (let i = 0; i < n; i++) rivets(c, 'buckle', 'torso', lerp(f0 + 0.02 / TL, top - 0.025 / TL, i / (n - 1)), [FRONT - w + 0.07, FRONT + w - 0.07], LAYER.bottom + 0.0016, 0.0058);
    band(c, 'main', 'torso', top - 0.03, top - 0.004, LAYER.bottom + 0.0006, 0.0024);
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', c.ragged ? -0.08 : -0.03))],
});

registerPart({
  id: 'sailorcap',
  slot: 'hat',
  ...filed('steam machine europe | modern'),
  label: 'Sailor\'s cap',
  about: 'A round cap with no peak: a stiff band, a flat top wider than the band, and a ribbon round it whose two ends hang at the back. A rating\'s cap, worn square on the head.',
  walks: ['guard', 'labourer', 'traveller'],
  channels: { main: { label: 'Cloth', color: '#f1efe8', kind: 'felt' }, band: { label: 'Ribbon', color: '#17171b' }, ink: INK },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = lineOf(c) - 0.012, m = bandFrame(c, t0, gapOf(c, t0), { tilt: -4 });
    const sag = (p: Vector3) => void (p.y -= (c.ragged ? 0.012 : 0.003) * smoothstep(1.05, 1.25, Math.hypot(p.x, p.z)));
    lathe(c.m('main'), [[1.0, -0.004], [1.012, 0], [1.014, 0.034], [1.2, 0.052], [1.24, 0.062], [1.2, 0.072], [0.6, 0.079], [0, 0.08]], m, hd, { cols: 36, warp: sag });
    lathe(c.m('band'), [[1.016, 0.003], [1.024, 0.006], [1.024, 0.03], [1.016, 0.033]], m, hd, { cols: 36 });
    if (c.torn) return;
    // the ends of the ribbon, hanging at the back from a flat bow
    const P = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m);
    for (const s of [1, -1]) sweep(c.m('band'), [P(s * 0.04, 0.018, -1.04), P(s * 0.1, -0.03, -1.16), P(s * 0.15, -0.11, -1.22)], () => [0.009 * hs, 0.0014 * hs], hd, { cols: 4 });
    for (const s of [1, -1]) sweep(c.m('band'), [P(0, 0.018, -1.035), P(s * 0.16, 0.024, -1.0)], () => [0.009 * hs, 0.002 * hs], hd, { cols: 4 });
  },
});
