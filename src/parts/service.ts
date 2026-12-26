import { DEG, lerp, smoothstep, TAU, hyp } from '../core/math';
import { Skin } from '../core/bones';
import { sweep } from '../core/builder';
import { Matrix4, Vector3 } from 'three';
import { Ctx, getPart, PartDef, registerPart } from './types';
import { BACK, band, creases, finer, FRONT, INK, LAYER, near, patch, piping, ridge, rivets, seatCover, legCover, strokes, topEase, torsoEase, trouserLegs } from './util';
import { armCover, bodyLines, cuffs, Fit, fitted, fittedSleeves, Line, torsoCover } from './tops';
import { legLines, Off, outer, tailoring } from './bottoms';
import { BREAST_POCKETS, breastPocket, SEAT_POCKETS } from './pockets';
import { button, buttonRow, overShoulder, rings, turnCollar } from './modern';
import { onTorso, ribbon, torsoSkin } from './back';
import { topGap } from './capes';
import { frame, plate, pouch } from './gear';
import * as H from './hats';
import { fromFront, stand } from './hair';
import { ball, box, lathe } from '../core/prims';
import { filed } from './worlds';
// (its trousers are cut again here, by their name)
import './historic';

/** A star's first point is turned to stand straight up. */
const STAR_TURN = -18 * DEG;

/**
 * The uniformed services of now: the shirt of a constable, a guard or an ambulance crew, a stab vest over it, a
 * soldier's field jacket, and a firefighter's turnout coat, trousers and helmet. Generic, with no force's marks:
 * a badge is a plain shield, a band a plain colour.
 */

const SIDE = 90 * DEG;
const Y = new Vector3(0, 1, 0);

/** A flapped pocket on a breast or a skirt of a jacket: the bag, its flap with a drawn edge, and a button on it. `th` is its middle, `w` half its width in radians. */
export function flapPocket(c: Ctx, ch: { bag: string; ink: string; button?: string }, t0: number, t1: number, th: number, w: number, fit: Fit, flap = 0.3): void {
  const L = c.t.torso.length, f0 = lerp(t1, t0, flap);
  patch(c, ch.bag, 'torso', t0, t1, th - w, th + w, (_k, a, tt) => fit(a, tt), 0.003, 4);
  patch(c, ch.bag, 'torso', f0, t1 + 0.004 / L, th - w - 0.012, th + w + 0.012, (_k, a, tt) => fit(a, tt) + 0.0028, 0.002, 3);
  piping(c, ch.ink, 'torso', (f) => [f0 - (0.008 * Math.sin(Math.PI * f)) / L, th - w + 2 * w * f], (a, tt) => fit(a, tt) + 0.0052, 0.0011, 6, 4);
  if (ch.button) button(c, ch.button, f0 + 0.012 / L, th, fit(th, f0) + 0.0055, 0.005);
}

/** A strap on each shoulder from the sleeve seam in to the collar, buttoned at the collar end. */
export function epaulettes(c: Ctx, channel: string, buttons: string, fit: Fit): void {
  const t = c.t.torso, t0 = t.m('shoulder', -0.03), t1 = t.m('neckBase', -0.026);
  for (const s of [1, -1]) {
    const th = FRONT + s * SIDE;
    patch(c, channel, 'torso', t0, t1, th - 0.24, th + 0.24, (_k, a, tt) => fit(a, tt), 0.0032, 4);
    button(c, buttons, lerp(t0, t1, 0.82), th, fit(th, t1) + 0.0042, 0.0048);
  }
}

registerPart({
  id: 'dutyshirt',
  slot: 'top',
  ...filed('modern scifi'),
  label: 'Duty shirt',
  about: 'A short-sleeved uniform shirt with shoulder straps, two flapped breast pockets, a plain shield on the left one and a name strip on the right: a constable, a guard at a door, an ambulance crew, by its colour.',
  walks: ['guard', 'labourer', 'traveller'],
  keeps: BREAST_POCKETS,
  tags: ['ease', 'halfsleeves'],
  channels: { main: { label: 'Fabric', color: '#a9c1dc' }, trim: { label: 'Collar, straps & flaps', color: '#9ab3cf' }, badge: { label: 'Shield', color: '#c9ccd0', kind: 'metal' }, strip: { label: 'Name strip', color: '#1f2a44' }, buttons: { label: 'Buttons', color: '#3a465a', kind: 'plastic' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top, ease = torsoEase(c);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    const neck: Line = (th) => t.m('neckBase', -0.014 - 0.03 * near(th, FRONT, 0.45));
    const hem = t.m('hips', 0.03);
    c.loft('main', 'torso', { from: hem, to: neck, offset: (_k, th, tt) => fit(th, tt), lipStart: 0.007, lipEnd: 0.006, rows: 30 });
    const p0 = hem + 0.004 / L, p1 = neck(FRONT) - 0.004 / L;
    ridge(c, 'trim', 'torso', p0, p1, FRONT, 0.07, (_k, th, tt) => fit(th, tt), 0.0034, 60);
    buttonRow(c, 'buttons', lerp(p0, p1, 0.1), lerp(p0, p1, 0.95), 6, FRONT, (th, tt) => fit(th, tt) + 0.0036, 0.0062);
    turnCollar(c, 'trim', O, { gap: 0.12, leaf: 0.03, point: 0.04, roll: 0.011 });
    epaulettes(c, 'trim', 'buttons', fit);
    for (const s of [1, -1]) {
      const th = FRONT + s * 0.52, k0 = t.m('chest', -0.07), k1 = t.m('chest', 0.025);
      flapPocket(c, { bag: 'main', ink: 'ink', button: 'buttons' }, k0, k1, th, 0.33, fit);
      breastPocket(c, k1, th, fit(th, k1));
      // the shield over the wearer's left pocket, the name over the right
      if (s < 0 && !c.torn) button(c, 'badge', k1 + 0.04 / L, th, fit(th, k1) + 0.003, 0.016);
      if (s > 0) patch(c, 'strip', 'torso', k1 + 0.018 / L, k1 + 0.042 / L, th - 0.3, th + 0.3, (_k, a, tt) => fit(a, tt), 0.0018, 3);
    }
    bodyLines(c, 'ink', fit, t.m('hips', 0.05), { front: 0.07 });
    const yoke = t.m('shoulder', -0.05);
    strokes(c, 'ink', 'torso', fit, [[yoke, yoke, BACK - 1.05, BACK + 1.05]], { taper: false, width: 0.002, n: 12 });
    // a crease pressed down each side of the back
    strokes(c, 'ink', 'torso', fit, [[yoke, hem + 0.04 / L, BACK - 0.5, BACK - 0.42], [yoke, hem + 0.04 / L, BACK + 0.5, BACK + 0.42]], { taper: false, width: 0.0012, n: 10 });
    const end = c.t.armL.m('bicep', 0.035);
    const sl = fitted(c, O - 0.001, { tight: 0.002, slack: 0.003 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    if (!c.ragged) cuffs(c, 'trim', end, sl(0, end) + 0.0006, 0.026, 0.0026);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('bicep', 0.035))],
});

registerPart({
  id: 'fieldjacket',
  slot: 'top',
  ...filed('modern scifi wasteland'),
  label: 'Field jacket',
  about: 'A soldier\'s field jacket: four flapped bellows pockets, shoulder straps, a covered front, a drawcord at the waist and tabbed cuffs. A conscript, a veteran in his old one, a hunter.',
  walks: ['guard', 'labourer', 'traveller', 'rogue'],
  keeps: BREAST_POCKETS,
  tags: ['outer', 'ease', 'thicksleeves'],
  channels: { main: { label: 'Cloth', color: '#5b634a' }, pocket: { label: 'Pockets & straps', color: '#525a42' }, buttons: { label: 'Buttons', color: '#343829', kind: 'plastic' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.001, ease = torsoEase(c);
    const hem = t.m('hips', -0.012);
    const waist = t.m('belt', 0.045);
    // drawn in a little by the cord at the waist
    const fit: Fit = (th, tt) => O + ease(th, tt) - 0.0025 * Math.exp(-((((tt - waist) * L) / 0.03) ** 2));
    const neck: Line = (th) => t.m('neckBase', -0.008 - 0.022 * near(th, FRONT, 0.42));
    c.loft('main', 'torso', { from: hem, to: neck, offset: (_k, th, tt) => fit(th, tt), lipStart: 0.008, lipEnd: 0.006, rows: 34 });
    // the fly over the buttons, the cord's channel, and the cord's ends hanging at the front
    ridge(c, 'main', 'torso', hem + 0.004 / L, neck(FRONT) - 0.006 / L, FRONT, 0.085, (_k, th, tt) => fit(th, tt), 0.003, 60);
    rings(c, 'ink', 'torso', [waist - 0.011 / L, waist + 0.011 / L], (th, tt) => fit(th, tt) + 0.0004, 0.0012);
    if (!c.ragged) for (const s of [1, -1]) strokes(c, 'pocket', 'torso', (th, tt) => fit(th, tt) + 0.0036, [[waist - 0.012 / L, waist - 0.075 / L, FRONT + s * 0.13, FRONT + s * 0.16]], { taper: false, width: 0.0022, n: 6 });
    turnCollar(c, 'main', O + 0.001, { gap: 0.1, leaf: 0.034, point: 0.03, roll: 0.012 });
    epaulettes(c, 'pocket', 'buttons', fit);
    for (const s of [1, -1]) {
      const th = FRONT + s * 0.52, k0 = t.m('chest', -0.06), k1 = t.m('chest', 0.025);
      flapPocket(c, { bag: 'pocket', ink: 'ink', button: 'buttons' }, k0 - 0.02 / L, k1, th, 0.34, fit);
      breastPocket(c, k1, th, fit(th, k1));
      // the lower ones are bigger, and one flap is gone from a jacket that is torn
      if (!(c.torn && s < 0)) flapPocket(c, { bag: 'pocket', ink: 'ink', button: 'buttons' }, hem + 0.012 / L, t.m('belt', 0.02), FRONT + s * 0.66, 0.42, fit, 0.26);
    }
    bodyLines(c, 'ink', fit, t.m('hips', 0.03), { front: 0.0 });
    const yoke = t.m('shoulder', -0.055);
    strokes(c, 'ink', 'torso', fit, [[yoke, yoke, BACK - 1.05, BACK + 1.05]], { taper: false, width: 0.002, n: 12 });
    const end = arm.m('wrist', -0.014);
    const sl = fitted(c, O - 0.003, { tight: 0.003, slack: 0.006, folds: 0.004 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      if (!c.ragged) band(c, 'pocket', tube, end - 0.04 / AL, end + 0.003 / AL, sl(0, end) + 0.0002, 0.0036);
      // a patch on the elbow
      patch(c, 'pocket', tube, arm.m('elbow', -0.05), arm.m('elbow', 0.06), 270 * DEG - 0.8, 270 * DEG + 0.8, (_k, th, tt) => sl(th, tt), 0.0026, 5);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.01), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.014))],
});

/** A band of bright cloth with a silver stripe along its middle, round a tube. */
function reflective(c: Ctx, tube: Parameters<typeof band>[2], t0: number, t1: number, base: number): void {
  band(c, 'bands', tube, t0, t1, base, 0.0022);
  band(c, 'stripe', tube, lerp(t0, t1, 0.34), lerp(t0, t1, 0.66), base + 0.0016, 0.0014);
}

registerPart({
  id: 'turnout',
  slot: 'top',
  ...filed('modern scifi'),
  label: 'Turnout coat',
  about: 'A firefighter\'s turnout coat: heavy quilted cloth with a storm flap closed by clasps, a high collar, a radio pocket, and bright bands with a silver stripe round the chest, the hem and the sleeves.',
  walks: ['labourer', 'guard'],
  tags: ['outer', 'padded', 'ease', 'thicksleeves'],
  channels: { main: { label: 'Shell', color: '#3b3a36' }, bands: { label: 'Bands', color: '#d9de3c' }, stripe: { label: 'Stripe', color: '#c9ccd0', kind: 'metal' }, clasps: { label: 'Clasps', color: '#8d9499', kind: 'metal' }, trim: { label: 'Collar lining & pocket', color: '#2b2a27' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer + 0.004, ease = torsoEase(c);
    const hem = t.m('hips', -0.02);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    const neck: Line = (th) => t.m('neckBase', 0.002 - 0.012 * near(th, FRONT, 0.5));
    c.loft('main', 'torso', { from: hem, to: neck, offset: (_k, th, tt) => fit(th, tt), lipStart: 0.01, lipEnd: 0.006, rows: 34 });
    // the storm flap, lapped to the wearer's right, with four clasps down it
    const top = neck(FRONT) - 0.004 / L;
    ridge(c, 'main', 'torso', hem + 0.004 / L, top, FRONT + 0.06, 0.13, (_k, th, tt) => fit(th, tt), 0.0042, 60);
    strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0042, [[hem + 0.01 / L, top, FRONT + 0.2, FRONT + 0.2]], { taper: false, width: 0.0014, n: 30 });
    for (let i = 0; i < 4; i++) {
      if (c.torn && i === 1) continue;
      const tt = lerp(t.m('belt', 0.0), t.m('chest', 0.06), i / 3);
      patch(c, 'clasps', 'torso', tt - 0.009 / L, tt + 0.009 / L, FRONT + 0.1, FRONT + 0.3, (_k, a, b) => fit(a, b) + 0.0046, 0.0022, 3);
    }
    // a high collar, padded, its lining showing where it stands open
    c.loft('main', 'torso', { from: (th) => neck(th) - 0.012 / L, to: t.m('neckBase', 0.055), theta: [FRONT + 0.12, FRONT + TAU - 0.12], steps: 6, lipEnd: 0.008, offset: (k) => O - 0.006 + 0.009 * Math.sin(Math.PI * Math.min(1, k * 1.05)) ** 0.6 });
    c.loft('trim', 'torso', { from: (th) => neck(th) - 0.012 / L, to: t.m('neckBase', 0.048), steps: 3, offset: (k) => O - 0.009 - 0.002 * k });
    reflective(c, 'torso', hem + 0.03 / L, hem + 0.085 / L, O + 0.0015);
    const chest = t.m('chest', -0.03);
    for (const [a, b] of [[FRONT + 0.34, FRONT + TAU - 0.22]] as [number, number][]) {
      band(c, 'bands', 'torso', chest, chest + 0.055 / L, O + 0.0015, 0.0022, { theta: [a, b] });
      band(c, 'stripe', 'torso', chest + 0.019 / L, chest + 0.036 / L, O + 0.0031, 0.0014, { theta: [a, b] });
    }
    // a radio pocket high on the wearer's right
    patch(c, 'trim', 'torso', t.m('chest', 0.04), t.m('chest', 0.115), FRONT + 0.42, FRONT + 0.7, (_k, a, b) => fit(a, b), 0.008, 4);
    const end = arm.m('wrist', -0.012);
    const sl: Fit = (_th, tt) => O - 0.004 + 0.003 * smoothstep(0.02, 0.12, tt);
    fittedSleeves(c, 'main', end, sl, { neck });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      reflective(c, tube, end - 0.1 / AL, end - 0.05 / AL, sl(0, end) + 0.0012);
      reflective(c, tube, arm.m('bicep', 0.0), arm.m('bicep', 0.05), sl(0, arm.m('bicep')) + 0.0012);
      if (!c.ragged) band(c, 'trim', tube, end - 0.02 / AL, end + 0.004 / AL, sl(0, end) - 0.002, 0.004);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.01), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'turnouttrousers',
  slot: 'bottom',
  ...filed('modern scifi'),
  label: 'Turnout trousers',
  about: 'A firefighter\'s overtrousers: heavy and roomy, with padded knees and a bright band with a silver stripe above each ankle, cut to go over the boots.',
  walks: ['labourer', 'guard'],
  keeps: SEAT_POCKETS,
  tags: ['bulky'],
  channels: { main: { label: 'Shell', color: '#3b3a36' }, bands: { label: 'Bands', color: '#d9de3c' }, stripe: { label: 'Stripe', color: '#c9ccd0', kind: 'metal' }, pad: { label: 'Knee pads', color: '#2b2a27', kind: 'leather' }, ink: INK },
  build(c) {
    const leg = c.t.legL, LL = leg.length;
    const top = c.t.torso.m('belt', 0.04);
    const seatOff: Off = (_k, _th, t) => LAYER.bottom + 0.003 + 0.006 * (1 - smoothstep(0.3, 0.62, t / top));
    c.loft('main', 'torso', { from: 0, to: top, lipEnd: 0.006, rows: 60, offset: seatOff });
    tailoring(c, 'main', top, seatOff, { loops: false, front: false, ink: 'ink' });
    const end = leg.m('ankle', -0.03), knee = leg.m('knee', 0.01);
    const fold = creases(leg, knee, BACK, 0.005);
    // straight and wide all the way down
    const loose = (k: number, th: number, t: number, sgn: number) => LAYER.bottom + 0.006 + 0.005 * smoothstep(0, 0.25, k) * (1 - 0.5 * near(th, outer(-sgn), 1.2)) + (t > 0 ? fold(th, t) : 0);
    trouserLegs(c, 'main', end, loose, 0.008, finer(leg, knee, 26, 0.14));
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const fit = (th: number, t: number) => loose(t / end, th, t, sgn);
      legLines(c, 'ink', tube, sgn, fit, end, { stack: true });
      if (!(c.torn && sgn > 0)) patch(c, 'pad', tube, leg.m('knee', -0.075), leg.m('knee', 0.09), 90 * DEG - 1.0, 90 * DEG + 1.0, (_k, th, t) => fit(th, t) + 0.0005, 0.005, 7);
      const b0 = end - 0.13 / LL, b1 = end - 0.075 / LL;
      band(c, 'bands', tube, b0, b1, 0, 0, { offset: (k, th, t) => fit(th, t) + 0.0006 + 0.002 * Math.sin(Math.PI * k) ** 0.4 });
      band(c, 'stripe', tube, lerp(b0, b1, 0.34), lerp(b0, b1, 0.66), 0, 0, { offset: (k, th, t) => fit(th, t) + 0.0024 + 0.0012 * Math.sin(Math.PI * k) ** 0.4 });
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.04)), ...legCover(c.t.legL.m('ankle', -0.05))],
});

registerPart({
  id: 'firehelmet',
  slot: 'hat',
  ...filed('modern scifi'),
  label: 'Fire helmet',
  about: 'A firefighter\'s helmet: a deep shell with a comb over the crown, a brim that runs out long over the neck, a plain shield on its front and a cloth flap down to the collar.',
  walks: ['labourer', 'guard'],
  channels: { main: { label: 'Shell', color: '#c9a227', kind: 'plastic' }, badge: { label: 'Front shield', color: '#b3372b', kind: 'leather' }, flap: { label: 'Neck flap', color: '#3b3a36' }, band: { label: 'Harness', color: '#26272b' } },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head');
    const t0 = H.lineOf(c) - 0.03;
    const GAP = H.gapOf(c, t0) + 0.009 * hs;
    H.dome(c, 'main', t0, GAP, undefined, 36, 16);
    // the comb: a ridge from the front over the crown to the back, highest on top
    sweep(c.m('main'), H.overTop(c, t0 + 0.05, t0 + 0.03, GAP + 0.002, 18), (f): [number, number] => [0.011 * hs, (0.006 + 0.012 * Math.sin(Math.PI * f)) * hs], hd, { cols: 6, up: new Vector3(1, 0, 0), caps: true });
    // a short brim in front and at the sides that grows long and dips over the neck
    H.brim(c, H.bandFrame(c, t0, GAP, { tilt: -3 }), {
      channel: 'main',
      r1: 1.12,
      y: (r) => -0.003 - 0.06 * (r - 1),
      n: 4,
      sweat: 'band',
      warp: (p, a) => {
        const r = hyp(p.x, p.z), back = Math.pow(Math.max(0, -Math.sin(a)), 1.6);
        const rr = r + Math.max(0, r - 0.985) * 3.4 * back;
        p.x = Math.cos(a) * rr;
        p.z = Math.sin(a) * rr;
        p.y -= Math.max(0, r - 0.985) * 0.9 * back * hs;
      },
    });
    if (!c.torn) H.hoop(c, 'badge', t0 + 0.035, t0 + 0.2, GAP + 0.003, 0.004, 6, [FRONT - 0.3, FRONT + 0.3]);
    if (!c.ragged) H.hoop(c, 'flap', t0 - 0.3, t0 + 0.005, GAP - 0.004 * hs, 0.003, 18, [BACK - 1.25, BACK + 1.25]);
  },
});

registerPart({
  id: 'riothelmet',
  slot: 'hat',
  ...filed('modern scifi'),
  label: 'Riot helmet',
  about: 'A public-order helmet: a deep round shell with a thick rim and a flat rib over the crown, a clear visor on two pivots that comes down past the chin, and a padded guard over the nape of the neck.',
  walks: ['guard'],
  channels: { main: { label: 'Shell', color: '#20242c', kind: 'plastic' }, visor: { label: 'Visor', color: '#bfd6e0', kind: 'glass', opacity: 0.3 }, flap: { label: 'Nape guard', color: '#15181d' }, metal: { label: 'Pivots', color: '#8d9499', kind: 'metal' } },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head');
    const t0 = H.lineOf(c) - 0.05;
    const GAP = H.gapOf(c, t0) + 0.011 * hs;
    H.dome(c, 'main', t0, GAP, undefined, 36, 16);
    H.hoop(c, 'main', t0 - 0.012, t0 + 0.03, GAP + 0.002, 0.005, 36);
    sweep(c.m('main'), H.overTop(c, t0 + 0.07, t0 + 0.07, GAP + 0.001, 14), (): [number, number] => [0.02 * hs, 0.005 * hs], hd, { cols: 6, up: new Vector3(1, 0, 0), caps: true });
    if (!c.ragged) H.hoop(c, 'flap', t0 - 0.3, t0 + 0.005, GAP - 0.004 * hs, 0.006, 18, [BACK - 1.3, BACK + 1.3]);
    // the visor: round the face from pivot to pivot, standing well off the nose, down past the chin (gone from a torn helmet)
    const span = 82, near0 = GAP + 0.005 * hs;
    if (!c.torn) c.loft('visor', 'head', {
      from: (th) => 0.04 + 0.3 * smoothstep(50, span, fromFront(th)) ** 1.5,
      to: t0 + 0.024,
      theta: [FRONT - span * DEG, FRONT + span * DEG],
      steps: 9,
      cols: 40,
      offset: (_k, th) => lerp(near0, Math.max(near0, 0.062 * hs), Math.cos((Math.min(fromFront(th), span) / span) * 90 * DEG) ** 0.7),
    });
    rivets(c, 'metal', 'head', t0 + 0.012, [FRONT - span * DEG, FRONT + span * DEG], GAP + 0.008 * hs, 0.01 * hs);
  },
});

registerPart({
  id: 'stabvest',
  slot: 'harness',
  ...filed('modern scifi'),
  label: 'Stab vest',
  about: 'A covert-thin protective vest worn over the shirt: a front and a back panel on wide shoulder straps, closed at the sides, with a radio pouch on the chest, a pouch at the belly and a blank strip for a name.',
  walks: ['guard'],
  channels: { main: { label: 'Cover', color: '#1f232b' }, pouch: { label: 'Pouches', color: '#2a2f39' }, strap: { label: 'Side straps', color: '#15181d' }, patch: { label: 'Name strip', color: '#d9dde2', kind: 'felt' }, buckle: { label: 'Fastenings', color: '#0f1114', kind: 'plastic' } },
  build(c) {
    const d = c.d, t = c.t.torso, ease = topEase(c);
    const G = topGap(c) + (c.has('cape') ? 0.014 : 0.003);
    const t0 = t.tOf(d.chestY - 0.2), t1 = t.tOf(d.shoulderY - 0.05);
    const off = (k: number, th: number, tt: number) => G + 0.006 + ease(th, tt) + 0.002 * Math.sin(Math.PI * k);
    c.loft('main', 'torso', { from: t0, to: t1, theta: [FRONT - 0.95, FRONT + 0.95], steps: 12, cols: 18, lipStart: 0.007, lipEnd: 0.007, offset: off });
    c.loft('main', 'torso', { from: t0, to: t1 + 0.012 / t.length, theta: [BACK - 1.0, BACK + 1.0], steps: 12, cols: 18, lipStart: 0.007, lipEnd: 0.007, offset: off });
    // two straps close each side
    rings(c, 'strap', 'torso', [lerp(t0, t1, 0.16), lerp(t0, t1, 0.42)], (th, tt) => G + 0.004 + ease(th, tt), 0.016, FRONT + 0.9, BACK - 0.95);
    rings(c, 'strap', 'torso', [lerp(t0, t1, 0.16), lerp(t0, t1, 0.42)], (th, tt) => G + 0.004 + ease(th, tt), 0.016, BACK + 0.95, FRONT + TAU - 0.9);
    const keys = [[-70, -0.06], [-60, -0.024], [-46, 0.008], [-22, 0.048], [22, 0.05], [50, 0.006], [60, -0.024], [64, -0.06]];
    const sk = torsoSkin(c);
    for (const sgn of [1, -1]) ribbon(c.m('main'), overShoulder(c, sgn, keys, G + 0.003), 0.03, 0.005, sk);
    // a radio pouch high on the wearer's left, a wide pouch at the belly (gone from a torn one), the name strip on the right
    const a = onTorso(c, FRONT + 0.5, d.chestY + 0.03, G + 0.009);
    pouch(c, 'pouch', 'pouch', 'buckle', a, Y, 0.05, 0.1, 0.03, sk(a.p).slice() as Skin);
    if (!c.torn) {
      const b = onTorso(c, FRONT - 0.25, d.chestY - 0.12, G + 0.009);
      pouch(c, 'pouch', 'pouch', 'buckle', b, Y, 0.1, 0.075, 0.024, sk(b.p).slice() as Skin);
    }
    if (!c.ragged) c.loft('patch', 'torso', { from: t.tOf(d.chestY + 0.035), to: t.tOf(d.chestY + 0.062), theta: [FRONT - 0.62, FRONT - 0.2], steps: 2, cols: 6, offset: (k, th, tt) => off(0.5, th, tt) + 0.0014 });
    for (const s of [1, -1]) {
      const q = onTorso(c, FRONT + s * 0.98, d.chestY - 0.1, G + 0.006);
      plate(c.m('buckle'), q, Y, 0.024, 0.034, 0.004, sk(q.p).slice() as Skin);
    }
  },
});

registerPart({
  id: 'starbadge',
  slot: 'harness',
  ...filed('steam machine frontier | modern wasteland'),
  label: 'Star badge',
  about: 'A tin star pinned on the left of the chest: five points with a ball on each, a raised boss in the middle. A sheriff, a marshal, a deputy sworn in that morning; whoever the town has decided the law is. A torn one has lost two of its balls.',
  walks: ['guard'],
  channels: { main: { label: 'Star', color: '#c9ccd0', kind: 'metal' }, trim: { label: 'Boss & balls', color: '#8d9298', kind: 'metal' } },
  build(c) {
    const d = c.d, sk = torsoSkin(c);
    const a = onTorso(c, FRONT - 0.42, d.chestY + 0.07, topGap(c) + 0.002), skin = sk(a.p).slice() as Skin;
    const M = stand(a.p, a.n, [1, 1, 1], Y).multiply(new Matrix4().makeRotationY(STAR_TURN));
    const R = 0.034;
    lathe(c.m('main'), [[0, 0], [R, 0], [R, 0.003], [R * 0.5, 0.0065], [0, 0.0065]], M, skin, { cols: 10, warp: (q, ang) => void (Math.round((ang / TAU) * 10) % 2 && ((q.x *= 0.45), (q.z *= 0.45))) });
    lathe(c.m('trim'), [[0.011, 0.005], [0.011, 0.008], [0.006, 0.0095], [0, 0.0095]], M, skin, { cols: 10 });
    for (let i = 0; i < 5; i++) {
      if (c.torn && (i === 1 || i === 3)) continue;
      const ang = (i / 5) * TAU;
      ball(c.m('trim'), M.clone().multiply(new Matrix4().makeTranslation(Math.cos(ang) * R, 0.003, Math.sin(ang) * R)).scale(new Vector3(0.0052, 0.0045, 0.0052)), skin, { rows: 4, cols: 6 });
    }
  },
});

registerPart({
  id: 'medals',
  slot: 'harness',
  ...filed('steam-modern scifi'),
  label: 'Medals',
  about: 'A row of three medals on the left of the chest: a bar, three short ribbons and a disc under each. An old soldier on parade day, a general, a veteran at the door of the hall. A torn row has lost one.',
  walks: ['guard', 'gentry'],
  channels: { ribbon: { label: 'Ribbons', color: '#a8322e', kind: 'cloth' }, stripe: { label: 'Stripes & middle ribbon', color: '#2f4f8a', kind: 'cloth' }, metal: { label: 'Bar & medals', color: '#d0a94a', kind: 'metal' } },
  build(c) {
    const d = c.d, sk = torsoSkin(c);
    const a = onTorso(c, FRONT - 0.42, d.chestY + 0.09, topGap(c) + 0.002), skin = sk(a.p).slice() as Skin;
    const F = frame(a, Y), put = (x: number, y: number, z: number) => F.clone().multiply(new Matrix4().makeTranslation(x, y, z));
    box(c.m('metal'), put(0, 0, 0.002), [0.078, 0.007, 0.004], skin);
    for (let i = -1; i <= 1; i++) {
      if (c.torn && i === 1) continue;
      const x = i * 0.025;
      box(c.m(i ? 'ribbon' : 'stripe'), put(x, -0.02, 0.0018), [0.02, 0.034, 0.003], skin);
      box(c.m(i ? 'stripe' : 'ribbon'), put(x, -0.02, 0.0022), [0.005, 0.034, 0.003], skin);
      // the disc hangs flat under its ribbon, a boss raised on it
      const disc = put(x, -0.048, 0.001).multiply(new Matrix4().makeRotationX(90 * DEG));
      lathe(c.m('metal'), [[0, 0], [0.0125, 0], [0.0125, 0.003], [0.008, 0.0045], [0, 0.0045]], disc, skin, { cols: i ? 12 : 8 });
    }
  },
});

// The same cuts in printed cloth: what a part is made of is its channel's kind, so these are parts of their own.
// (filed for itself: the cloth has its own time, whatever the cut's)
const cut = (slot: 'top' | 'bottom', of: string, at: string): PartDef => ({ ...getPart(slot, of)!, themes: undefined, eras: undefined, cultures: undefined, genres: undefined, also: undefined, ...filed(at) });
const inCamo = (slot: 'top' | 'bottom', of: string, at: string, id: string, label: string, about: string, color: string, pocket: string): void => {
  const def = cut(slot, of, at);
  registerPart({ ...def, id, label, about, channels: { ...def.channels, main: { ...def.channels.main, color, kind: 'camo' }, pocket: { ...def.channels.pocket, color: pocket } } });
};
// and in hooped cloth, by the kind alone
const inStripes = (slot: 'top' | 'bottom', of: string, at: string, id: string, label: string, about: string): void => {
  const def = cut(slot, of, at);
  registerPart({ ...def, id, label, about, channels: { ...def.channels, main: { ...def.channels.main, label: 'Striped cloth', color: '#e2ddcf', kind: 'stripe' }, ...(def.channels.trim ? { trim: { ...def.channels.trim, label: 'Neck, cuffs & hem', color: '#cfc9b8', kind: 'cloth' } } : {}), ...(def.channels.band ? { band: { ...def.channels.band, color: '#cfc9b8' } } : {}) } });
};
inStripes('top', 'longsleeve', 'modern', 'stripedshirt', 'Striped shirt', 'A plain pull-on shirt with long sleeves in cloth hooped light and dark, a hand\'s width from band to band: a convict\'s issue, a bather\'s costume of a hundred years ago, a sailor ashore, a burglar in a drawing.');
inStripes('bottom', 'trousers', 'sail-machine europe', 'stripedtrousers', 'Striped trousers', 'The work trousers in the same hooped cloth as the striped shirt: with it a convict\'s suit; by themselves a pirate\'s or a clown\'s.');
inCamo('top', 'fieldjacket', 'modern scifi wasteland', 'camojacket', 'Camouflage jacket', 'The field jacket in cloth printed to break up a shape, three tones of one colour in blotches: green for the woods, sand for the desert, grey for a city. A soldier in the field, a hunter, a militiaman.', '#6f7550', '#5a6040');
inCamo('bottom', 'cargo', 'modern', 'camotrousers', 'Camouflage trousers', 'The cargo trousers in the same printed cloth as the camouflage jacket: big pockets on the thighs, a web belt. Jungle fatigues with the jacket, half a militia with a vest.', '#6f7550', '#5a6040');
