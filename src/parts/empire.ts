import { Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { DEG, TAU } from '../core/math';
import { ball, facing, lathe } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { themed } from './types';
import { BACK, band, FRONT, INK, LAYER, near, patch, rivets, skirt, skirtLines, SkirtOpts, strokes } from './util';
import { armCover, bodice, bodyLines, Fit, fitted, fittedSleeves, Line, torsoCover } from './tops';
import { buttonRow } from './modern';
import { torsoSkin } from './back';
import { slab, sling, slingStrap, Y } from './gear';
import { bandFrame, gapOf, lineOf } from './hats';
import { peak } from './everyday';

const registerPart = themed('historic');

/**
 * Powder and empire: the hundred and fifty years in which armies wore bright wool, stood in lines and fired by
 * volleys. Generic: no nation's cut, badge or colour; the channels take any of them.
 */

registerPart({
  id: 'linecoat',
  slot: 'top',
  label: 'Line infantry coat',
  about: 'A wool coatee shut to a standing collar and cut off square at the waist in front, with short tails behind whose corners are turned back to show the lining. Collar, cuffs, shoulder wings and turnbacks are in a facing colour, a bar of lace lies across the chest at each button, and two broad pale belts cross on the breast under a brass plate: the foot soldier of the age of the musket, of any army.',
  walks: ['guard'],
  tags: ['outer', 'thicksleeves'],
  channels: { main: { label: 'Coat', color: '#a8322c' }, facing: { label: 'Facings', color: '#e0c66a' }, lace: { label: 'Lace', color: '#ece6d4' }, belts: { label: 'Cross belts', color: '#ece6d4', kind: 'leather' }, buttons: { label: 'Buttons & plate', color: '#c9a44a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, d = c.d, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.002;
    const fit: Fit = () => O;
    const nk = t.m('neckBase', 0.002), neck: Line = () => nk, waist = t.m('waist', -0.055);
    bodice(c, 'main', waist, neck, O);
    band(c, 'facing', 'torso', nk - 0.006 / L, nk + 0.034 / L, O + 0.0012, 0.003, { theta: [FRONT + 0.1, FRONT + TAU - 0.1], cols: 30 });
    // buttoned down the front, a bar of lace at each button
    const top = nk - 0.02 / L, n = c.ragged ? 4 : 5;
    strokes(c, 'ink', 'torso', O + 0.0006, [[waist, nk, FRONT, FRONT]], { taper: false, width: 0.0016 });
    for (let i = 0; i < n; i++) {
      const y = waist + 0.03 / L + ((top - waist - 0.03 / L) * i) / (n - 1), w = 0.2 + 0.1 * (i / (n - 1));
      band(c, 'lace', 'torso', y - 0.006 / L, y + 0.006 / L, O + 0.0008, 0.0016, { theta: [FRONT - w, FRONT + w], cols: 8 });
    }
    buttonRow(c, 'buttons', waist + 0.03 / L, top, n, FRONT, O + 0.003, 0.005, 6);
    bodyLines(c, 'ink', fit, waist + 0.02 / L, { front: 0 });
    // the tails: down the back to above the knee, split up the middle, their front corners turned back
    const W = 1.0, shape: SkirtOpts = { top: t.sOf(waist), hem: d.hipY - (c.torn ? 0.16 : 0.3), offset: O, flare: 0.04, pleats: 0, cols: 26, clear: 0.03, seat: 0.09, theta: [BACK - W, BACK + W], hemFn: (th) => -0.1 * (1 - near(th, BACK, W * 0.9)) };
    skirt(c, 'main', shape);
    for (const s of [1, -1]) skirt(c, 'facing', { ...shape, theta: s > 0 ? [BACK + W - 0.3, BACK + W] : [BACK - W, BACK - W + 0.3], range: [0.3, 1], extra: 0.002, lip: 0, cols: 4 });
    skirtLines(c, 'ink', shape, [BACK], [0.08, 1]);
    rivets(c, 'buttons', 'torso', waist + 0.012 / L, [BACK - 0.16, BACK + 0.16], O + 0.003, 0.005);
    // sleeves with a deep cuff, and a wing on each shoulder
    const sl = fitted(c, O - 0.003, { tight: 0.003, slack: 0.007, folds: 0.004 });
    fittedSleeves(c, 'main', arm.m('wrist', -0.012), sl, { ink: 'ink', neck });
    c.sides((side) => {
      const tube = c.tube('arm', side), w = arm.m('wrist', -0.012);
      band(c, 'facing', tube, w - 0.075 / AL, w + 0.002 / AL, sl(0, w) + 0.0004, 0.0032);
      if (!c.ragged) rivets(c, 'buttons', tube, w - 0.04 / AL, [170 * DEG, 200 * DEG, 230 * DEG], sl(0, w) + 0.0036, 0.0038);
      patch(c, 'facing', tube, arm.m('shoulder', -0.03), arm.m('shoulder', 0.045), 40 * DEG, 140 * DEG, (_k, th, tt) => sl(th, tt) + 0.004, 0.005, 5);
      strokes(c, 'lace', tube, (th, tt) => sl(th, tt) + 0.0075, [[arm.m('shoulder', 0.04), arm.m('shoulder', 0.04), 45 * DEG, 135 * DEG]], { taper: false, width: 0.004, n: 8 });
    });
    // the belts: one from each shoulder to the other hip (a torn coat has lost one), and the plate where they cross
    for (const s of c.torn ? [1] : [1, -1]) slingStrap(c, 'belts', sling(c, { hi: d.shoulderY + 0.028, lo: d.hipY + 0.1, top: s > 0 ? 172 * DEG : 8 * DEG, extra: s > 0 ? 0.004 : 0 }), 0.026, 0.0036);
    if (!c.torn) {
      const at = sling(c, { hi: d.shoulderY + 0.028, lo: d.hipY + 0.1, top: 172 * DEG, extra: 0.008 })(FRONT);
      slab(c.m('buttons'), at, Y, 0.05, 0.064, 0.006, torsoSkin(c)(at.p).slice() as Skin, { square: 0.75 });
    }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.055), c.t.torso.m('collar', -0.03)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'shako',
  slot: 'hat',
  label: 'Shako',
  about: 'A tall stiff cap of felt, a little wider at its flat top than at the head, bound in leather round both ends, with a short peak, a brass plate on the front and a woollen tuft standing above it: the infantry of the line, a drummer, a cadet on parade.',
  walks: ['guard', 'performer'],
  channels: { main: { label: 'Felt', color: '#1d1d21', kind: 'felt' }, brim: { label: 'Peak & bands', color: '#111114', kind: 'leather' }, badge: { label: 'Plate', color: '#c9a44a', kind: 'metal' }, plume: { label: 'Tuft', color: '#ece6d4', kind: 'felt' } },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = lineOf(c) - 0.03, GAP = gapOf(c, t0), m = bandFrame(c, t0, GAP), H = 0.175;
    const dent = c.torn ? (p: Vector3) => void (p.y > H * 0.55 && p.x < 0 && (p.x *= 0.86)) : undefined;
    lathe(c.m('main'), [[0.99, -0.003], [1.016, 0], [1.03, 0.06], [1.075, H - 0.004], [1.07, H], [0.6, H + 0.002], [0, H + 0.002]], m, hd, { cols: 36, warp: dent });
    lathe(c.m('brim'), [[1.018, 0.001], [1.03, 0.004], [1.036, 0.026], [1.022, 0.028]], m, hd, { cols: 36 });
    lathe(c.m('brim'), [[1.066, H - 0.026], [1.086, H - 0.022], [1.09, H - 0.002], [1.07, H + 0.001]], m, hd, { cols: 36, warp: dent });
    peak(c, 'brim', t0, GAP, { r1: 1.4, reach: 50, slope: 0.07, droop: 0.012, lift: 0.004 });
    const at = (a: number, r: number, y: number) => new Vector3(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(m);
    if (!c.ragged) ball(c.m('badge'), facing(at(FRONT, 1.05, 0.078), new Vector3(0, -0.1, 1).normalize(), [0.024 * hs, 0.03 * hs, 0.005 * hs]), hd, { rows: 4, cols: 10, warp: (q) => void (q.y < 0 && (q.x *= 1 + 0.4 * q.y)) });
    if (!c.torn) {
      ball(c.m('plume'), facing(at(FRONT, 0.97, H + (c.ragged ? 0.02 : 0.034)), new Vector3(0, 0, 1), [0.017 * hs, (c.ragged ? 0.022 : 0.036) * hs, 0.017 * hs]), hd, { rows: 6, cols: 10 });
      ball(c.m('badge'), facing(at(FRONT, 1.0, H + 0.002), new Vector3(0, 0, 1), [0.012 * hs, 0.008 * hs, 0.012 * hs]), hd, { rows: 4, cols: 8 });
    }
  },
});

/** People of the age of powder. */
export const EMPIRE_PRESETS: Record<string, FlexoidConfig> = {
  // three rounds a minute, in any weather, and has never been asked why
  Fusilier: {
    features: 'square',
    build: 'athletic',
    colors: { skin: '#e0b090', hair: '#6a4a2c', eyes: '#4a5a6a' },
    face: { brows: 'thick', mouth: 'neutral', stubble: 'light' },
    parts: { hair: 'short', beard: 'chops', hat: 'shako', top: 'linecoat', bottom: { id: 'breeches', colors: { main: '#e6dfcc' } }, boots: 'buckled' },
  },
};
