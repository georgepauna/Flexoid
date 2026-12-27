import { Matrix4, Vector3 } from 'three';
import { BoneName, Skin } from '../core/bones';
import { sweep } from '../core/builder';
import { angDiff, clamp, DEG, lerp, noise1, smoothstep, TAU, hyp } from '../core/math';
import { ball, box, cyl, facing, lathe, sheet, xf } from '../core/prims';
import { Tube } from '../core/tube';
import type { FlexoidConfig } from '../config';
import { belted, drawLoop, drop, hangs, loop } from './lie';
import { Ctx, Cover, Side, registerPart } from './types';
import { ITEM } from '../carry';
import type { CarryId } from '../carry';
import { beltPouch } from './pockets';
import { BACK, band, creases, finer, FRONT, frontLayer, HIP_LENGTH, INK, OWN_THIGH, joint, LAYER, legCover, near, patch, piping, ridge, rivets, seat, seatCover, skinAt, outsideThighs, skirt, skirtLines, slipFlare, SkirtOpts, pleatLines, spread, Stroke, strokes, topEase, topLayer, torsoEase, torsoStrokes, trouserLegs, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bodyLines, buttons, collarTrim, cuffs, Fit, fitted, fittedSleeves, frontEdges, Line, neckline, rolled, rolledTo, sleeveRolls, torsoCover, vneck } from './tops';
import { legLines, outer } from './bottoms';
import { backScale, baldric, onTorso, Pt, ribbon, slung, stand as backStand, torsoSkin } from './back';
import { bootCovers, BootSpec, buckle as wireBuckle, byIndex, collar as bootCollar, footRow, heelCounter, heelLines, junction, laceRows, lacing, onShaft, seam, SHAFT, shaft, shaftBand, shell, shoe, sole as bootSole, stud, tongue, UNDER, upper, welt } from './boots';
import { bandFrame, brim, dome, gapOf, lineOf } from './hats';
import { curtain, fromFront, hairline, hairOffsetAt, hangSkin, napeAt, lipsAt, noseAt, onHead, overHair, stand, T } from './hair';
import { curve } from '../anim/pose';
import { capeSkin, cloak, shoulderClear, topGap } from './capes';
import { drape, drapeSheet } from './drape';
import { fringe, hangStrip, strip } from './neck';
import { earTopT, fit, thetaAtX } from './glasses';
import { faceInfo } from '../body/body';
import { armGap, belt, BeltAt, legGap, shinGap, strap, hipSkin, mixSkin, on, plateBuckle, pouch, slab, waistGap, Y } from './gear';
import { filed } from './worlds';
import { drawProp } from '../props';


/**
 * Historical and fantasy wear: padded jacks and mail, doublets and wrap
 * robes, breeches, hose and kilts, period hats and helmets, masks, shoulder
 * pieces, and the things an adventurer hangs from the hip and the back.
 */

const _p = new Vector3();
const _n = new Vector3();

const tubeOf = (c: Ctx, tube: Tube | string): Tube => (typeof tube === 'string' ? c.t[tube as 'torso'] : tube);

/** A flat tape lying on a tube along a path of (t, theta): collar bands, bindings, straps. */
function tape(c: Ctx, channel: string, tube: Tube | string, path: (f: number) => [number, number], off: number | Fit, halfW: number | ((f: number) => number), thick = 0.003, n = 10): Pt[] {
  const tb = tubeOf(c, tube);
  const pts: Pt[] = [];
  const skins: Skin[] = [];
  for (let i = 0; i <= n; i++) {
    const [t, th] = path(i / n);
    pts.push(on(tb, t, th, typeof off === 'function' ? off(th, t) : off));
    skins.push(skinAt(tb, t));
  }
  ribbon(c.m(channel), pts, halfW, thick, (p) => {
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i <= n; i++) {
      const d = pts[i].p.distanceToSquared(p);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return skins[best];
  });
  return pts;
}

/** What a blade or claws leave behind: a few parallel pen strokes. */
function gashes(c: Ctx, ink: string, tube: Tube | string, off: number | Fit, t: number, theta: number, len: number, lean: number, count = 3): void {
  const tb = tubeOf(c, tube);
  const list: Stroke[] = [];
  for (let i = 0; i < count; i++) {
    const a = theta + (i - (count - 1) / 2) * 0.1;
    const l = (len * (0.7 + 0.3 * Math.cos(i * 2.3))) / tb.length;
    list.push([t + l / 2, t - l / 2, a - lean / 2, a + lean / 2]);
  }
  strokes(c, ink, tb, typeof off === 'function' ? (th, tt) => off(th, tt) + 0.0008 : off + 0.0008, list, { width: 0.0034 });
}

/** A cloth knot with two hanging tails, on the torso. */
function knotAndTails(c: Ctx, channel: string, t: number, theta: number, off: number, o: { size?: number; len?: number; bone?: BoneName } = {}): void {
  const torso = c.t.torso;
  const k = o.size ?? 1;
  const at = on(torso, t, theta, off);
  const sk = skinAt(torso, t);
  ball(c.m(channel), facing(at.p, at.n, [0.022 * k, 0.026 * k, 0.014 * k]), sk, { rows: 5, cols: 8, warp: (q) => void q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), 0.72)) });
  const side = new Vector3().crossVectors(Y, at.n).normalize();
  const len = o.len ?? 0.16;
  [-1, 1].forEach((s, i) => {
    const l = len * (i ? 0.78 : 1);
    const pts = [0, 0.33, 0.66, 1].map((f) => at.p.clone().addScaledVector(side, s * (0.012 + 0.02 * f) * k).add(new Vector3(0, -l * f, 0)).addScaledVector(at.n, 0.004 + 0.012 * f));
    sweep(c.m(channel), pts, () => [0.0035, 0.017 * k], c.rigid(o.bone ?? 'Hips'), { caps: true, cols: 6, up: at.n });
  });
}

// ---- tops ------------------------------------------------------------------------------

registerPart({
  id: 'gambeson',
  slot: 'top',
  ...filed('medieval renaissance europe'),
  label: 'Gambeson',
  tags: ['outer', 'skirted', 'longsleeve', 'thicksleeves'],
  channels: {
    main: { label: 'Quilted linen', color: '#b9a57c', kind: 'cloth' },
    trim: { label: 'Collar, cuffs & edging', color: '#6f3b2a', kind: 'cloth' },
    strap: { label: 'Belt & straps', color: '#4a3524', kind: 'leather' },
    metal: { label: 'Buckles', color: '#b5ad98', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const AL = arm.length;
    const O = LAYER.outer + 0.0015;
    const waist = t.m('waist', -0.035);
    const yoke = t.m("chest", 0.045);
    // diamond quilting: each diamond is a shallow pillow between two families of stitched lines
    const K = 6;
    const M = (Math.PI * L) / 0.1;
    const quilt = (th: number, tt: number) => 0.0034 * Math.abs(Math.sin(K * th + M * tt) * Math.sin(K * th - M * tt)) * (1 - smoothstep(yoke - 0.02 / L, yoke, tt));
    const fit: Fit = (th, tt) => O + quilt(th, tt);
    const neck: Line = () => t.m('neckBase', -0.006);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt), undefined, 34, 48);
    const lines: Stroke[] = [];
    const dth = (M * (yoke - waist)) / K;
    for (let i = 0; i < 2 * K; i++) {
      const a = (i * Math.PI - M * waist) / K;
      const b = (i * Math.PI + M * waist) / K;
      lines.push([waist + 0.004 / L, yoke, a, a - dth], [waist + 0.004 / L, yoke, b, b + dth]);
    }
    strokes(c, 'ink', 'torso', O + 0.0011, lines, { taper: false, width: 0.0017, n: 8 });
    // the yoke is stitched in straight channels
    for (const centre of [FRONT, BACK]) {
      strokes(c, 'ink', 'torso', O + 0.0008, [[yoke, yoke, centre - 1.0, centre + 1.0]], { taper: false, width: 0.002, n: 12 });
      torsoStrokes(c, 'ink', O + 0.0008, [[yoke, t.m('collar', 0.0), 0.3, 0.3], [yoke, t.m('shoulder', 0.012), 0.6, 0.62]], { taper: false, width: 0.0016 }, centre);
    }
    // standing collar, open at the throat
    if (!c.torn) c.loft('trim', 'torso', { from: t.m('neckBase', -0.016), to: t.m('neckBase', 0.036), theta: [FRONT + 0.16, FRONT + TAU - 0.16], steps: 5, lipEnd: 0.006, offset: (k) => lerp(O - 0.001, 0.0115, k) + 0.003 * Math.sin(Math.PI * k) });
    // closed down the front with buckled straps
    ridge(c, 'trim', 'torso', waist, t.m('neckBase', -0.012), FRONT, 0.05, O + 0.001, 0.0022, 30);
    const gone = c.ragged ? Math.floor(c.rand(1) * 4) : -1;
    for (let i = 0; i < 4; i++) {
      const tt = lerp(t.m('waist', 0.035), t.m('chest', 0.075), i / 3);
      const hw = 0.011 / L;
      if (i === gone || (c.torn && i === (gone + 2) % 4)) {
        // the strap has lost its buckle and hangs from its stitching
        patch(c, 'strap', 'torso', tt - hw, tt + hw, FRONT + 0.05, FRONT + 0.22, O + 0.003, 0.003, 3);
        piping(c, 'strap', 'torso', (f) => [tt - (0.006 + 0.05 * f) / L, FRONT + 0.06 - 0.03 * f], (_th, t2) => O + 0.006 + 0.01 * smoothstep(tt, tt - 0.05 / L, t2), 0.006, 4, 4);
        continue;
      }
      patch(c, 'strap', 'torso', tt - hw, tt + hw, FRONT - 0.24, FRONT + 0.22, O + 0.003, 0.003, 3);
      const b = on(t, tt, FRONT - 0.12, O + 0.0068);
      wireBuckle(c.m('metal'), b.p, b.n, new Vector3(1, 0, 0), 0.0105, 0.014, skinAt(t, tt), 0.002);
    }
    // sleeves quilted lengthwise
    const wrist = arm.m('wrist', -0.012);
    const sl = fitted(c, O - 0.003, { tight: 0.003, slack: 0.005, folds: 0.004 });
    fittedSleeves(c, 'main', wrist, sl, { ink: 'ink', neck });
    c.sides((side) =>
      strokes(c, 'ink', c.tube('arm', side), (th, tt) => sl(th, tt) + 0.0006, [45, 135, 225, 315].map((a): Stroke => [arm.m('shoulder', 0.045), wrist - 0.05 / AL, a * DEG, a * DEG]), { taper: false, width: 0.0014, n: 12 }),
    );
    if (!c.ragged) cuffs(c, 'trim', wrist, sl(0, wrist) - 0.001, 0.04, 0.005);
    // the skirt: stiff padded channels, split at the front
    const shape = { top: t.sOf(waist), hem: c.d.hipY - 0.115, offset: O, flare: 0.04, pleats: 12, pleatDepth: 0.007, stiff: 0.05, cols: 48, ...HIP_LENGTH, bloom: 0.009, rows: 12, theta: [FRONT + 0.07, FRONT + TAU - 0.07] as [number, number] };
    skirt(c, 'main', shape);
    if (!c.ragged) skirt(c, 'trim', { ...shape, range: [10 / 12, 1], extra: 0.003 });
    skirtLines(c, 'ink', shape, spread(FRONT + 0.07 + TAU / 24, FRONT + TAU - 0.07 - TAU / 24, 11), [2 / 12, c.ragged ? 1 : 10 / 12], 0.006);
    // belt with a long tail
    const b0 = t.m('waist', -0.062);
    const b1 = t.m('waist', -0.014);
    band(c, 'strap', 'torso', b0, b1, O + 0.004, 0.006);
    plateBuckle(c, 'metal', on(t, (b0 + b1) / 2, FRONT, O + 0.0105), 0.052, 0.05);
    piping(c, 'strap', 'torso', (f) => [(b0 + b1) / 2 - (0.11 * f) / L, FRONT - 0.2 - 0.07 * f], (_th, tt) => O + 0.012 + 0.016 * smoothstep((b0 + b1) / 2, b0 - 0.08 / L, tt), (f) => 0.0075 * (1 - 0.45 * f), 6, 4);
    if (c.torn) {
      // slashed open: the wadding shows
      gashes(c, 'ink', 'torso', O + 0.003, t.m('chest', -0.03), FRONT - 0.55, 0.11, 0.3);
      gashes(c, 'ink', c.t.armR, (th, tt) => sl(th, tt) + 0.001, arm.m('bicep', 0.03), 70 * DEG, 0.07, 0.5, 2);
    }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.035), c.t.torso.m('collar', -0.02)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'doublet',
  slot: 'top',
  ...filed('renaissance europe'),
  label: 'Doublet',
  tags: ['outer', 'longsleeve', 'thicksleeves'],
  channels: {
    main: { label: 'Doublet', color: '#7a2330', kind: 'felt' },
    slash: { label: 'Slashes & frills', color: '#e8dcc0', kind: 'cloth' },
    trim: { label: 'Piping, wings & collar', color: '#2b1d20', kind: 'leather' },
    buttons: { label: 'Buttons', color: '#d2b56a', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const AL = arm.length;
    const O = LAYER.outer - 0.001;
    const fit: Fit = () => O;
    const hem = t.m('belt', -0.022);
    const neck: Line = () => t.m('neckBase', -0.008);
    bodice(c, 'main', hem, neck, O, undefined, 30);
    bodyLines(c, 'ink', fit, hem + 0.016 / L, { front: 0.4 });
    strokes(c, 'ink', 'torso', fit, [[hem + 0.02 / L, t.m('shoulder', -0.05), BACK, BACK]], { taper: false, width: 0.0018 });
    // a panelled front: piped seams either side of the buttons
    for (const s of [1, -1]) piping(c, 'trim', 'torso', (f) => [lerp(hem + 0.012 / L, t.m('collar', 0.0), f), FRONT + s * lerp(0.2, 0.62, Math.pow(f, 1.6))], O + 0.0006, 0.0032, 12, 5);
    const nb = 7;
    for (let i = 0; i < nb; i++) {
      // a hard life costs buttons
      if (c.ragged && c.rand(10 + i) < (c.torn ? 0.45 : 0.25)) continue;
      const tt = lerp(hem + 0.03 / L, t.m('neckBase', -0.035), i / (nb - 1));
      const b = on(t, tt, FRONT, O + 0.0012);
      ball(c.m('buttons'), facing(b.p, b.n, [0.0075, 0.0075, 0.0045]), skinAt(t, tt), { rows: 4, cols: 8 });
    }
    // slashes over the chest, showing the lining
    for (const s of [1, -1]) {
      for (let i = 0; i < 3; i++) {
        const a = FRONT + s * (0.3 + 0.17 * i);
        const t0 = t.m('chest', -0.035 + 0.012 * i);
        c.loft('slash', 'torso', { from: t0, to: t0 + 0.075 / L, theta: [a - 0.05, a + 0.05], steps: 5, cols: 4, offset: (k, th) => O - 0.002 + 0.0045 * Math.pow(Math.max(0, Math.sin(Math.PI * k) * Math.cos(((th - a) / 0.05) * (Math.PI / 2))), 0.5) });
      }
    }
    // a waist seam, and a short skirt of stiff tabs below it
    band(c, 'trim', 'torso', hem - 0.002 / L, hem + 0.014 / L, O + 0.0005, 0.003);
    const tabs = { top: t.sOf(hem) + 0.006, hem: c.d.hipY - 0.03, offset: O - 0.002, flare: 0.1, pleats: 10, pleatDepth: 0.012, sharp: true, stiff: 0.3, rows: 5, cols: 50, clear: 0.045, bloom: 0.01, blend: [0.09, -0.02] as [number, number] };
    skirt(c, 'main', tabs);
    if (!c.ragged) skirt(c, 'trim', { ...tabs, range: [0.8, 1], extra: 0.0025 });
    // standing collar with a frill at its edge
    c.loft('trim', 'torso', { from: t.m('neckBase', -0.018), to: t.m('neckBase', 0.03), theta: [FRONT + 0.1, FRONT + TAU - 0.1], steps: 5, lipEnd: 0.005, offset: (k) => lerp(O - 0.001, 0.0105, k) + 0.0025 * Math.sin(Math.PI * k) });
    if (!c.ragged) c.loft('slash', 'torso', { from: t.m('neckBase', 0.022), to: t.m('neckBase', 0.044), steps: 3, cols: 48, lipEnd: 0.004, offset: (k, th) => 0.009 + 0.012 * k + 0.004 * k * Math.cos(th * 16) });
    // sleeves: a shoulder wing, a puffed and paned upper arm, a close forearm
    const wrist = arm.m('wrist', -0.012);
    const sl = fitted(c, O - 0.004, { tight: 0.0035, slack: 0.004, folds: 0.0035 });
    fittedSleeves(c, 'main', wrist, sl, { ink: 'ink', neck });
    const s0 = arm.m('shoulder', 0.04);
    const s1 = arm.m('elbow', -0.045);
    const puff = (k: number) => 0.003 + 0.013 * Math.pow(Math.sin(Math.PI * clamp(k, 0, 1)), 0.6);
    c.sides((side) => {
      const tube = c.tube('arm', side);
      c.loft('slash', tube, { from: s0, to: s1, steps: 8, offset: (k, th, tt) => sl(th, tt) + puff(k) });
      const N = 6;
      const w = (TAU / N) * 0.39;
      for (let i = 0; i < N; i++) {
        const a = ((i + 0.5) / N) * TAU;
        c.loft('main', tube, {
          from: s0 - 0.004 / AL,
          to: s1 + 0.004 / AL,
          theta: [a - w, a + w],
          steps: 8,
          cols: 4,
          offset: (k, th, tt) => sl(th, tt) + puff(k) - 0.003 + 0.009 * Math.pow(Math.max(0, Math.cos(((th - a) / w) * (Math.PI / 2))), 0.45) * (0.45 + 0.55 * Math.sin(Math.PI * k)),
        });
      }
      band(c, 'trim', tube, s1 - 0.006 / AL, s1 + 0.016 / AL, sl(0, s1) + 0.002, 0.0045);
      // the wing stands over the armhole seam
      c.loft('trim', tube, {
        from: arm.m('shoulder', -0.004),
        to: arm.m('shoulder', 0.046),
        theta: [-50 * DEG, 230 * DEG],
        steps: 5,
        cols: 16,
        offset: (k, th, tt) => sl(th, tt) + 0.003 + (0.014 + 0.003 * Math.cos(th * 9)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) * smoothstep(-50 * DEG, 5 * DEG, th) * smoothstep(230 * DEG, 175 * DEG, th),
      });
      if (!c.ragged) {
        band(c, 'trim', tube, wrist - 0.03 / AL, wrist + 0.003 / AL, sl(0, wrist) - 0.001, 0.0045);
        c.loft('slash', tube, { from: wrist - 0.004 / AL, to: wrist + 0.024 / AL, steps: 3, cols: 24, lipEnd: 0.003, offset: (k, th) => 0.006 + 0.012 * k + 0.004 * k * Math.cos(th * 9) });
      }
    });
    if (c.torn) gashes(c, 'ink', 'torso', O + 0.001, t.m('ribs', 0.02), FRONT + 0.75, 0.09, 0.3);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('belt', -0.022), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'hauberk',
  slot: 'top',
  ...filed('medieval europe norse'),
  label: 'Hauberk & tabard',
  tags: ['outer', 'skirted', 'ease', 'longsleeve', 'thicksleeves'],
  channels: {
    mail: { label: 'Mail', color: '#8d949c', kind: 'mail' },
    tabard: { label: 'Tabard', color: '#8a1f2b', kind: 'cloth' },
    stripe: { label: 'Stripe & border', color: '#e3c65a', kind: 'cloth' },
    under: { label: 'Padded sleeves', color: '#6a5a44', kind: 'cloth' },
    leather: { label: 'Belt & edging', color: '#4a3524', kind: 'leather' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const AL = arm.length;
    const d = c.d;
    const O = LAYER.outer - 0.003;
    const ease = torsoEase(c);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    const waist = t.m('waist', -0.03);
    const neck = neckline(c, 0.004);
    underBriefs(c, 'under');
    bodice(c, 'mail', waist, neck, (_k, th, tt) => fit(th, tt));
    // the mail stands up round the neck
    c.loft('mail', 'torso', { from: (th) => neck(th) - 0.014 / L, to: t.m('neckBase', 0.03), steps: 5, lipEnd: 0.006, offset: (k) => lerp(O, 0.0125, Math.pow(k, 0.7)) + 0.002 * Math.sin(Math.PI * k) });
    // mail to the elbow over padded sleeves
    const wrist = arm.m('wrist', -0.012);
    const end = arm.m('elbow', -0.035);
    const sl = fitted(c, O - 0.003, { tight: 0.002, slack: 0 });
    fittedSleeves(c, 'mail', end, sl, { neck, lip: 0.008 });
    const us = fitted(c, LAYER.top - 0.002, { tight: 0.002, slack: 0.005, folds: 0.0035 });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      band(c, 'leather', tube, end - 0.018 / AL, end + 0.002 / AL, sl(0, end) + 0.0005, 0.0028);
      c.loft('under', tube, { from: end - 0.04 / AL, to: wrist, offset: (_k, th, tt) => us(th, tt), lipEnd: 0.006, rows: finer(arm, arm.m('elbow'), 24) });
      joint(c, 'ink', tube, arm.m('elbow'), 0, us, { count: 3, reach: 0.035, arc: 1.2 });
      strokes(c, 'ink', tube, (th, tt) => us(th, tt) + 0.0005, [60, 180, 300].map((a): Stroke => [arm.m('elbow', 0.05), wrist - 0.045 / AL, a * DEG, a * DEG]), { taper: false, width: 0.0014, n: 8 });
      // rows of links, drawn where the mail turns away from the light
      strokes(c, 'ink', tube, (th, tt) => sl(th, tt) + 0.0008, [0.06, 0.1, 0.14].map((ds): Stroke => [arm.m('shoulder', ds), arm.m('shoulder', ds + 0.004), 200 * DEG, 340 * DEG]), { width: 0.002 });
    });
    if (!c.ragged) cuffs(c, 'under', wrist, us(0, wrist) - 0.0005, 0.03, 0.0035);
    // the skirt of the mail ends in points
    const mail = { top: t.sOf(waist), hem: d.hipY - 0.19, offset: O, flare: 0.03, cols: 48, ...HIP_LENGTH, bloom: 0.009, rows: 14, hemFn: (th: number) => 0.03 * Math.abs((((th * 8) / TAU) % 1) * 2 - 1) };
    skirt(c, 'mail', mail);
    for (const v of [0.3, 0.56, 0.8]) skirt(c, 'ink', { ...mail, range: [v, v + 0.012], extra: 0.0012, lip: 0, theta: [BACK - 1.9 + v, BACK - 0.5 + v] });
    for (const v of [0.42, 0.68]) skirt(c, 'ink', { ...mail, range: [v, v + 0.012], extra: 0.0012, lip: 0, theta: [BACK + 0.6 - v, BACK + 1.8 - v] });
    // tabard: a panel front and back, joined over the shoulders
    const W = 0.7;
    const T = 0.0045;
    const strapT = t.m('collar', 0.012);
    const top: Line = (th) => neck(th) - 0.005 / L;
    const edge = (th: number, centre: number) => 1 - smoothstep(0.86, 1, Math.abs(angDiff(th, centre)) / W);
    const worn = c.ragged ? (th: number) => -0.05 * noise1(th * 7 + 3) - 0.03 * noise1(th * 19) : undefined;
    for (const centre of [FRONT, BACK]) {
      const back = centre === BACK;
      c.loft('tabard', 'torso', { from: () => waist - 0.01 / L, to: top, theta: [centre - W, centre + W], rows: 24, cols: 14, offset: (_k, th, tt) => fit(th, tt) + T * edge(th, centre) });
      c.loft('stripe', 'torso', { from: () => waist - 0.01 / L, to: top, theta: [centre - 0.15, centre + 0.15], rows: 24, cols: 4, offset: (_k, th, tt) => fit(th, tt) + T + 0.0013 });
      // torn right off at the back when it has seen too many fights
      if (back && c.torn) continue;
      const panel = { ...mail, hem: d.hipY - 0.13, hemFn: worn, theta: [centre - W, centre + W] as [number, number], extra: T + 0.001, cols: 14 };
      skirt(c, 'tabard', panel);
      skirt(c, 'stripe', { ...panel, theta: [centre - 0.15, centre + 0.15], extra: T + 0.0024, cols: 4, lip: 0 });
      if (!c.ragged) skirt(c, 'stripe', { ...panel, range: [12 / 14, 1], extra: T + 0.0024 });
    }
    c.loft('tabard', 'torso', { from: strapT, to: top, rows: 5, cols: 40, lipStart: 0.004, lipEnd: 0.004, offset: (_k, th, tt) => fit(th, tt) + T });
    // belted over everything
    const b0 = t.m('waist', -0.058);
    const b1 = t.m('waist', -0.012);
    const over = (th: number, tt: number) => fit(th, tt) + 0.002 + (T + 0.001) * Math.max(edge(th, FRONT), edge(th, BACK));
    c.loft('leather', 'torso', { from: b0, to: b1, steps: 5, cols: 44, offset: (k, th, tt) => over(th, tt) + 0.0055 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    plateBuckle(c, 'mail', on(t, (b0 + b1) / 2, FRONT, over(FRONT, b0) + 0.006), 0.05, 0.048);
    piping(c, 'leather', 'torso', (f) => [(b0 + b1) / 2 - (0.12 * f) / L, FRONT + 0.2 + 0.06 * f], (_th, tt) => over(FRONT, b0) + 0.008 + 0.016 * smoothstep((b0 + b1) / 2, b0 - 0.08 / L, tt), (f) => 0.0075 * (1 - 0.45 * f), 6, 4);
    if (c.torn) gashes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + T + 0.002, t.m('chest', -0.02), FRONT - 0.4, 0.12, 0.35);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.02)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'peasant',
  slot: 'top',
  ...filed('medieval-sail europe'),
  label: 'Laced shirt & jerkin',
  tags: ['outer', 'open', 'ease', 'halfsleeves'],
  variants: rolled(['outer', 'open', 'ease', 'halfsleeves']),
  channels: {
    main: { label: 'Shirt', color: '#d8ceb6', kind: 'cloth' },
    jerkin: { label: 'Jerkin', color: '#6b4a2e', kind: 'leather' },
    lace: { label: 'Laces', color: '#2f2118', kind: 'leather' },
    cord: { label: 'Rope belt', color: '#a8905e', kind: 'straw' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const AL = arm.length;
    const ease = torsoEase(c);
    const S = LAYER.top - 0.003;
    const hem = t.m('hips', -0.01);
    // a loose shirt with a wide neck; its tail hangs out below the jerkin
    const shirt: Fit = (th, tt) => S + ease(th, tt) + 0.007 * (1 - smoothstep(hem, t.m('belt', 0.02), tt)) * (0.7 + 0.3 * Math.cos(th * 7));
    const neck: Line = (th) => t.m('neckBase', -0.03 - 0.04 * near(th, FRONT, 1.25));
    bodice(c, 'main', hem, neck, (_k, th, tt) => shirt(th, tt), undefined, 30, 36);
    collarTrim(c, 'main', neck, S, 0.011);
    // the neck slit, laced
    const n0 = neck(FRONT);
    strokes(c, 'ink', 'torso', S + 0.0006, [[n0 - 0.004 / L, n0 - 0.075 / L, FRONT - 0.07, FRONT], [n0 - 0.004 / L, n0 - 0.075 / L, FRONT + 0.07, FRONT]], { taper: false, width: 0.0022, n: 4 });
    const lace: Stroke[] = [];
    for (let i = 0; i < 3; i++) {
      if (c.torn && i === 0) continue;
      const f = 0.12 + i * 0.26;
      const w = 0.1 * (1 - f * 0.7);
      lace.push([n0 - (0.075 * f) / L, n0 - (0.075 * (f + 0.2)) / L, FRONT - w, FRONT + w], [n0 - (0.075 * f) / L, n0 - (0.075 * (f + 0.2)) / L, FRONT + w, FRONT - w]);
    }
    strokes(c, 'lace', 'torso', S + 0.002, lace, { taper: false, width: 0.0016, n: 3 });
    // sleeves pushed up and turned once below the elbow; or rolled fat to above it, for work
    const up = c.variant === 'rolled', end = up ? rolledTo(c) : arm.m('elbow', 0.045);
    const sl = fitted(c, LAYER.top + 0.001, { tight: 0.001, slack: up ? 0.007 : 0.009, folds: 0.005 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck, lip: 0.008 });
    if (up) sleeveRolls(c, 'main', 'ink', end, sl(0, end), 1.3);
    else if (!c.ragged)
      c.sides((side) => {
        const tube = c.tube('arm', side);
        band(c, 'main', tube, end - 0.04 / AL, end + 0.004 / AL, sl(0, end) + 0.001, 0.0085);
        strokes(c, 'ink', tube, sl(0, end) + 0.0085, [[end - 0.03 / AL, end - 0.012 / AL, 20 * DEG, 150 * DEG], [end - 0.01 / AL, end - 0.028 / AL, 190 * DEG, 330 * DEG]], { width: 0.002 });
      });
    // a sleeveless leather jerkin, laced loosely across the front
    const J = LAYER.outer - 0.001;
    const gap = 0.2;
    const jhem = t.m('belt', -0.012);
    const line: Line = (th) => {
      let dd = Math.abs(th - FRONT) % TAU;
      if (dd > Math.PI) dd = TAU - dd;
      return t.m('collar', 0.01 - 0.13 * (near(th, 0, 1.0) + near(th, Math.PI, 1.0)) - 0.17 * Math.max(0, 1 - dd / 0.75) - 0.014 * near(th, BACK, 0.9));
    };
    const proud = (th: number, tt: number) => ease(th, tt) + 0.008 * (near(th, 0, 1.25) + near(th, Math.PI, 1.25)) * smoothstep(t.m('chest', -0.02), t.m('chest', 0.05), tt);
    const jfit: Fit = (th, tt) => J + proud(th, tt);
    bodice(c, 'jerkin', jhem, line, (_k, th, tt) => jfit(th, tt), [FRONT + gap, FRONT + TAU - gap], 32);
    frontEdges(c, 'jerkin', jhem, line, gap, J, S, proud, 32);
    bodyLines(c, 'ink', jfit, jhem, { front: gap + 0.06, armpit: false });
    strokes(c, 'ink', 'torso', jfit, [[jhem + 0.01 / L, t.m('shoulder', -0.03), BACK, BACK]], { taper: false, width: 0.0018 });
    const cross: Stroke[] = [];
    const lt0 = t.m('waist', -0.005);
    const lt1 = t.m('chest', -0.045);
    const snapped = c.ragged ? 1 + Math.floor(c.rand(2) * 2) : -1;
    for (let i = 0; i < 4; i++) {
      if (i === snapped) continue;
      const a = lerp(lt0, lt1, i / 4);
      const b = lerp(lt0, lt1, (i + 1) / 4);
      cross.push([a, b, FRONT - gap - 0.03, FRONT + gap + 0.03], [a, b, FRONT + gap + 0.03, FRONT - gap - 0.03]);
    }
    strokes(c, 'lace', 'torso', (th, tt) => jfit(th, tt) + 0.0016, cross, { taper: false, width: 0.002, n: 5 });
    // a rope belt, knotted on the hip, over the jerkin
    const r0 = t.m('belt', 0.038);
    for (const dy of [0, 0.011]) band(c, 'cord', 'torso', r0 + (dy - 0.006) / L, r0 + (dy + 0.006) / L, 0, 0, { cols: 36, offset: (k, th, tt) => jfit(th, tt) + 0.0015 + 0.0055 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    knotAndTails(c, 'cord', r0 + 0.004 / L, FRONT - 0.55, J + ease(FRONT - 0.55, r0) + 0.008, { size: 0.62, len: 0.15 });
    if (c.torn) gashes(c, 'ink', 'torso', (th, tt) => jfit(th, tt) + 0.0005, t.m('ribs', 0.0), FRONT + 0.7, 0.1, 0.3);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', -0.01), c.t.torso.m('collar', -0.085)), ...armCover(c.variant === 'rolled' ? rolledTo(c) : c.t.armL.m('elbow', 0.045))],
});

registerPart({
  id: 'smock',
  slot: 'top',
  ...filed('medieval-steam europe'),
  label: 'Smock',
  tags: ['skirted', 'ease', 'longsleeve'],
  channels: {
    main: { label: 'Linen', color: '#b7b39c', kind: 'cloth' },
    trim: { label: 'Collar, cuffs & smocking', color: '#8f8b72', kind: 'cloth' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const ease = torsoEase(c);
    const S = LAYER.top + 0.001;
    const waist = t.m('waist', -0.02);
    // a wide overshirt pulled on over the head: it hangs from the shoulders and is never belted
    const fit: Fit = (th, tt) => S + ease(th, tt) + 0.004 * (1 - smoothstep(waist, t.m('chest', -0.02), tt)) * (0.6 + 0.4 * Math.cos(th * 6));
    const neck: Line = (th) => t.m('neckBase', -0.012 - 0.022 * near(th, FRONT, 1.0));
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt), undefined, 30, 36);
    collarTrim(c, 'trim', neck, S, 0.022);
    // the fullness is gathered into a stitched panel on the breast and between the shoulders
    const p1 = neck(FRONT) - 0.012 / L;
    const p0 = p1 - 0.085 / L;
    const W = 0.36;
    for (const [mid, w, lo] of [[FRONT, W, p0], [BACK, W * 1.25, p1 - 0.06 / L]] as const) {
      c.loft('trim', 'torso', { from: lo, to: p1, theta: [mid - w, mid + w], steps: 3, cols: 12, lipStart: 0.002, offset: (_k, th, tt) => fit(th, tt) + 0.0016 });
      const zig: Stroke[] = [];
      const n = 6;
      for (let r = 0; r < 3; r++) {
        const a = lerp(lo, p1, (r + 0.2) / 3);
        const b = lerp(lo, p1, (r + 0.8) / 3);
        for (let i = 0; i < n; i++) {
          const th0 = mid - w + ((2 * w) / n) * i;
          const th1 = th0 + (2 * w) / n;
          zig.push(i % 2 ? [a, b, th0, th1] : [b, a, th0, th1]);
        }
      }
      strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0024, zig, { taper: false, width: 0.0012, n: 3 });
    }
    bodyLines(c, 'ink', fit, waist, { armpit: true });
    // it falls to above the knee in soft folds; a ragged one has lost its hem, a torn one a corner
    const hem = c.d.hipY - c.d.legU + 0.075;
    const shape = { top: t.sOf(waist), hem, offset: S, flare: 0.16, pleats: 7, pleatDepth: 0.016, cols: 44, clear: 0.028, bloom: 0.006, ...OWN_THIGH, hemFn: c.torn ? (th: number) => 0.09 * near(th, FRONT - 0.9, 0.7) : undefined };
    skirt(c, 'main', shape);
    if (!c.ragged) skirt(c, 'trim', { ...shape, range: [0.95, 1], extra: 0.002 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.12, 0.9]);
    // full sleeves gathered into a band at the wrist
    const end = arm.m('wrist', -0.014);
    const sl = fitted(c, S, { tight: 0, slack: 0.012, folds: 0.006 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck, lip: 0.007 });
    cuffs(c, 'trim', end, sl(0, end) - 0.004, 0.034, 0.003);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.04)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.014))],
});

registerPart({
  id: 'kimono',
  slot: 'top',
  ...filed('medieval-machine eastasia'),
  label: 'Wrap robe',
  tags: ['outer', 'skirted', 'longsleeve', 'thicksleeves'],
  channels: {
    main: { label: 'Robe', color: '#33475c', kind: 'cloth' },
    trim: { label: 'Collar band & hems', color: '#1b2531', kind: 'cloth' },
    sash: { label: 'Sash', color: '#8c2f3f', kind: 'cloth' },
    under: { label: 'Under-robe', color: '#e6dfcd', kind: 'cloth' },
    cord: { label: 'Sash cord', color: '#d2b56a', kind: 'cloth' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const AL = arm.length;
    const O = LAYER.outer - 0.003;
    const fit: Fit = () => O;
    const waist = t.m('waist', -0.035);
    const neck = vneck(c, 0.13, 0.56);
    const inner = vneck(c, 0.085, 0.46);
    underBriefs(c, 'main');
    // the robe beneath shows in the V of the neck
    bodice(c, 'under', neck(FRONT) - 0.03 / L, inner, O - 0.007, [FRONT - 0.5, FRONT + 0.5], 12, 12);
    collarTrim(c, 'under', inner, O - 0.006, 0.02);
    bodice(c, 'main', waist, neck, O, undefined, 30);
    // the broad collar band runs on past the V and across to the sash: wrapped left over right
    collarTrim(c, 'trim', neck, O, 0.03);
    const wrap = FRONT + 0.62;
    const v0 = neck(FRONT) - 0.012 / L;
    tape(c, 'trim', 'torso', (f) => [lerp(v0, waist + 0.02 / L, f), lerp(FRONT + 0.02, wrap, f)], O + 0.0008, 0.0135, 0.0035, 10);
    torsoStrokes(c, 'ink', fit, [[waist + 0.03 / L, t.m('chest', 0.07), Math.PI / 2, Math.PI / 2]], { taper: false, width: 0.0018 });
    torsoStrokes(c, 'ink', fit, [
      [t.m('chest', 0.085), t.m('chest', 0.045), 1.38, 0.8],
      [t.m('waist', 0.075), t.m('waist', 0.04), 1.3, 0.62],
    ]);
    strokes(c, 'ink', 'torso', fit, [[t.m('waist', 0.11), t.m('waist', 0.045), FRONT - 0.9, FRONT - 0.25]], { width: 0.0028 });
    torsoStrokes(c, 'ink', fit, [[t.m('chest', 0.08), t.m('chest', 0.04), 1.35, 0.7], [t.m('waist', 0.08), t.m('waist', 0.04), 1.3, 0.45]], {}, BACK);
    strokes(c, 'ink', 'torso', fit, [[waist + 0.03 / L, t.m('shoulder', -0.02), BACK, BACK]], { taper: false, width: 0.0018 });
    // the skirt of the jacket, to the top of the thigh
    const shape = { top: t.sOf(waist), hem: c.d.hipY - 0.14, offset: O, flare: 0.05, cols: 44, ...HIP_LENGTH, bloom: 0.012, stiff: 0.12, pleats: 5, pleatDepth: 0.008, rows: 14 };
    skirt(c, 'main', shape);
    if (!c.ragged) skirt(c, 'trim', { ...shape, range: [12 / 14, 1], extra: 0.0028 });
    skirt(c, 'trim', { ...shape, theta: [wrap - 0.05, wrap + 0.05], range: [0, c.ragged ? 1 : 12 / 14], extra: 0.0026, lip: 0, cols: 2 });
    skirtLines(c, 'ink', shape, [0, Math.PI, BACK - 0.5, BACK + 0.5], [3 / 14, 12 / 14], 0.007);
    // a broad sash wound twice, a cord tied over it, and a flat knot at the back
    const s0 = t.m('waist', -0.06);
    const s1 = t.m('waist', 0.032);
    band(c, 'sash', 'torso', s0, s1, O + 0.0005, 0.0075);
    strokes(c, 'ink', 'torso', O + 0.0082, [[lerp(s0, s1, 0.56), lerp(s0, s1, 0.5), FRONT - 1.3, FRONT + 1.1], [lerp(s0, s1, 0.45), lerp(s0, s1, 0.52), BACK - 1.2, BACK + 1.2]], { taper: false, width: 0.0016, n: 12 });
    const sm = (s0 + s1) / 2;
    band(c, 'cord', 'torso', sm - 0.006 / L, sm + 0.006 / L, O + 0.0078, 0.0045, { cols: 36 });
    const kn = on(t, sm, FRONT, O + 0.014);
    ball(c.m('cord'), facing(kn.p, kn.n, [0.014, 0.011, 0.008]), skinAt(t, sm), { rows: 5, cols: 8 });
    for (const s of [1, -1]) piping(c, 'cord', 'torso', (f) => [sm - (0.004 + 0.05 * f) / L, FRONT + s * (0.04 + 0.05 * f)], O + 0.0125, (f) => (f > 0.8 ? 0.0052 : 0.003), 5, 5);
    const bk = on(t, sm, BACK, O + 0.008);
    slab(c.m('sash'), bk, Y, 0.15, 0.1, 0.034, skinAt(t, sm), { square: 0.8, rows: 8, cols: 16 });
    slab(c.m('sash'), { p: bk.p.clone().addScaledVector(bk.n, 0.026), n: bk.n }, Y, 0.045, 0.112, 0.016, skinAt(t, sm), { square: 0.78 });
    // wide sleeves that hang in a deep square below the forearm
    const end = arm.m('wrist', -0.07);
    const b0 = arm.m('shoulder', 0.07);
    const wide: Fit = (th, tt) => {
      const k = Math.pow(smoothstep(b0, end, tt), 0.7);
      return O - 0.006 + 0.014 * k + 0.085 * k * Math.pow(near(th, 250 * DEG, 1.3), 1.2);
    };
    fittedSleeves(c, 'main', end, wide, { neck, lip: 0.008 });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      if (!c.ragged) c.loft('trim', tube, { from: end - 0.032 / AL, to: end + 0.002 / AL, steps: 3, offset: (_k, th, tt) => wide(th, Math.min(tt, end)) + 0.003 });
      strokes(c, 'ink', tube, wide, [[arm.m('shoulder', 0.016), arm.m('shoulder', 0.016), 0, TAU]], { taper: false, width: 0.002, n: 16 });
      strokes(c, 'ink', tube, wide, [
        [arm.m('bicep', 0.0), end - 0.05 / AL, 232 * DEG, 248 * DEG],
        [arm.m('elbow', -0.02), end - 0.045 / AL, 300 * DEG, 285 * DEG],
        [arm.m('bicep', 0.03), arm.m('elbow', 0.07), 185 * DEG, 205 * DEG],
        [arm.m('shoulder', 0.035), arm.m('shoulder', 0.08), 290 * DEG, 370 * DEG],
      ], { width: 0.003 });
    });
    if (c.torn) gashes(c, 'ink', 'torso', O + 0.001, t.m('chest', -0.03), FRONT - 0.6, 0.11, 0.3);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.035), c.t.torso.m('collar', -0.11)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.07))],
});

// ---- bottoms ---------------------------------------------------------------------------

/** A point on a skirt made with `skirt()`: the same arithmetic, for whatever hangs against the cloth. */
export function onSkirt(c: Ctx, o: SkirtOpts, theta: number, y: number, lift = 0): Pt {
  const torso = c.t.torso;
  const widest = torso.m('hips');
  const hipsY = torso.sOf(widest);
  const hem = o.hem - (o.hemFn ? o.hemFn(theta) : 0);
  const t = Math.max(torso.tOf(y), widest);
  torso.surf(t, theta, _p, _n);
  const below = smoothstep(o.top, hem, y);
  const grow = 1 + o.flare * below + Math.max(0, hipsY - y) * 0.12;
  let gap = o.offset + (o.extra ?? 0) + lift + (o.bloom ?? 0) * smoothstep(0, 0.07, o.top - y);
  if (o.pleats) {
    const ph = (theta * o.pleats) / TAU;
    gap += (o.pleatDepth ?? 0.012) * below * (o.sharp ? Math.pow(Math.max(0, ph - Math.floor(ph + 1e-6)), 1.3) : 0.5 + 0.5 * Math.cos(theta * o.pleats));
  }
  let x = _p.x * grow + _n.x * gap;
  let z = _p.z * grow + _n.z * gap;
  const r = hyp(x, z) || 1e-6;
  const cx = x / r;
  const cz = z / r;
  const need = outsideThighs(c, o)(cx, cz, y);
  const more = (o.extra ?? 0) + lift;
  if (need && need + more > r) {
    x = cx * (need + more);
    z = cz * (need + more);
  }
  return { p: new Vector3(x, y, z), n: new Vector3(_n.x, 0, _n.z).normalize() };
}

/** Where a stocking leg stops: inside a shoe if there is one, otherwise footless, just above the bare ankle. */
const stockingEnd = (c: Ctx): number => ((c.wears('boots')?.id ?? 'sandals') !== 'sandals' ? 1 : c.t.legL.m('ankle', -0.034));
function stockingEdge(c: Ctx, channel: string, tube: Tube, off: number): void {
  const e = stockingEnd(c);
  if (e < 1) band(c, channel, tube, e - 0.012 / tube.length, e + 0.002 / tube.length, off, 0.0022, { steps: 3 });
}

const breechesEnd = (c: Ctx) => c.t.legL.m('knee', 0.062);
/** How each stocking is doing: up, slumped round the ankle, or gone. */
const stockingState = (c: Ctx, sgn: number): 'up' | 'down' | 'gone' => (c.torn && sgn > 0 ? 'gone' : c.ragged && sgn < 0 ? 'down' : 'up');

registerPart({
  id: 'breeches',
  slot: 'bottom',
  ...filed('renaissance-steam europe'),
  label: 'Knee breeches',
  tags: ['trousers', 'full'],
  channels: {
    main: { label: 'Cloth', color: '#5b4a3a', kind: 'cloth' },
    band: { label: 'Waistband & knee bands', color: '#2e2622', kind: 'cloth' },
    stocking: { label: 'Stockings', color: '#d9d2c0', kind: 'knit' },
    buckle: { label: 'Buckles & buttons', color: '#c9b37a', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const B = LAYER.bottom + 0.001;
    const leg = c.t.legL;
    const L = leg.length;
    const top = seat(c, 'main', B);
    const end = breechesEnd(c);
    const fold = creases(leg, leg.m('knee'), BACK, 0.003);
    // full in the thigh, gathered into a band below the knee
    const off = (th: number, t: number) => {
      const k = clamp(t / end, 0, 1);
      const full = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(k, 0.8))), 0.7);
      return B + full * (0.011 + 0.003 * Math.sin(th * 4 + k * 5)) + (t > 0 ? fold(th, t) : 0);
    };
    trouserLegs(c, 'main', end, (_k, th, t) => off(th, t), 0.004, finer(leg, leg.m('knee'), 28, 0.12));
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const o = outer(sgn);
      band(c, 'band', tube, end - 0.028 / L, end + 0.004 / L, B + 0.0008, 0.003);
      // the band buckles on the outside of the knee, under a short row of buttons
      const a = FRONT - sgn * (FRONT - 0.5);
      const lost = c.ragged && sgn > 0;
      if (!lost) {
        const b = on(tube, end - 0.012 / L, a, B + 0.0052);
        wireBuckle(c.m('buckle'), b.p, b.n, new Vector3().crossVectors(Y, b.n).normalize(), 0.0095, 0.013, skinAt(tube, end), 0.0019);
      }
      for (let i = 0; i < 3; i++) {
        if (c.torn && i === 1) continue;
        rivets(c, 'buckle', tube, end - (0.043 + 0.024 * i) / L, [o], (th, t) => off(th, t) + 0.0012, 0.0042);
      }
      // gathers running up out of the band
      const list: Stroke[] = [];
      for (let i = 0; i < 9; i++) {
        const g = (i + 0.5) * (TAU / 9);
        list.push([end - 0.03 / L, end - (0.062 + 0.02 * (i % 3)) / L, g, g + 0.05 * (i % 2 ? 1 : -1)]);
      }
      strokes(c, 'ink', tube, off, list, { width: 0.0022 });
      legLines(c, 'ink', tube, sgn, off, end);
      joint(c, 'ink', tube, leg.m('knee', -0.005), BACK, off, { count: 2, reach: 0.03, arc: 1.1 });
      // stockings
      const state = stockingState(c, sgn);
      if (state === 'gone') return;
      const S = LAYER.under + 0.0012;
      const from = state === 'down' ? leg.m('ankle', -0.1) : end - 0.008 / L;
      c.loft('stocking', tube, { from, to: stockingEnd(c), offset: S, rows: 20 });
      if (state === 'down') {
        // slipped down into a roll round the ankle
        band(c, 'stocking', tube, from - 0.006 / L, from + 0.022 / L, S, 0.0065, { steps: 5 });
        band(c, 'stocking', tube, from + 0.02 / L, from + 0.042 / L, S, 0.004, { steps: 4 });
        strokes(c, 'ink', tube, S + 0.0045, [[from + 0.021 / L, from + 0.021 / L, 0.4, TAU - 0.6]], { width: 0.0016, n: 12 });
      } else {
        strokes(c, 'ink', tube, S + 0.0004, [[end + 0.01 / L, leg.m('ankle', -0.03), BACK, BACK]], { taper: false, width: 0.0013, n: 10 });
      }
      stockingEdge(c, 'stocking', tube, S);
    });
    // a broad waistband and a buttoned fall front
    band(c, 'band', 'torso', top - 0.036, top + 0.002, B, 0.0038);
    rivets(c, 'buckle', 'torso', top - 0.052, [FRONT - 0.3, FRONT + 0.3], B + 0.0015, 0.005);
    rivets(c, 'buckle', 'torso', top - 0.018, [FRONT], B + 0.005, 0.0052);
    for (const s of [1, -1]) strokes(c, 'ink', 'torso', B + 0.0005, [[top - 0.04, top * 0.42, FRONT + s * 0.36, FRONT + s * 0.2]], { taper: false, width: 0.0016 });
    strokes(c, 'ink', 'torso', B + 0.0005, [[top - 0.04, top * 0.35, BACK, BACK]], { taper: false, width: 0.0017 });
    for (const s of [1, -1]) strokes(c, 'ink', 'torso', B + 0.0005, [[top * 0.36, top * 0.5, FRONT + s * 0.12, FRONT + s * 0.75], [top * 0.3, top * 0.36, FRONT + s * 0.2, FRONT + s * 0.6]]);
  },
  covers: (c) => {
    const leg = c.t.legL;
    const end = breechesEnd(c);
    const out: Cover[] = [seatCover(c, c.t.torso.m('belt', 0.035))];
    c.sides((side, sgn) => {
      const state = stockingState(c, sgn);
      const stop = stockingEnd(c) - 0.016 / leg.length;
      if (state === 'up') out.push({ tube: `leg${side}`, from: 0, to: stop });
      else {
        out.push({ tube: `leg${side}`, from: 0, to: end - 0.02 });
        if (state === 'down') out.push({ tube: `leg${side}`, from: leg.m('ankle', -0.08), to: stop });
      }
    });
    return out;
  },
});

const trousersEnd = (c: Ctx) => c.t.legL.m('ankle', -0.03);

registerPart({
  id: 'trousers',
  slot: 'bottom',
  ...filed('medieval-machine'),
  label: 'Work trousers',
  tags: ['trousers'],
  channels: {
    main: { label: 'Homespun', color: '#6f5d48', kind: 'cloth' },
    band: { label: 'Waistband & hems', color: '#54463a', kind: 'cloth' },
    buttons: { label: 'Buttons', color: '#cbbd9e', kind: 'plastic' },
    ink: INK,
  },
  build(c) {
    const B = LAYER.bottom + 0.001;
    const leg = c.t.legL;
    const L = leg.length;
    const top = seat(c, 'main', B);
    const end = trousersEnd(c);
    const knee = leg.m('knee', 0.01);
    const fold = creases(leg, knee, BACK, 0.0035);
    // homespun, cut loose and straight: room in the thigh, a bag at the knee, the cloth standing off the shin
    const off = (th: number, t: number) => {
      const k = clamp(t / end, 0, 1);
      const bag = 0.004 * near(th, FRONT, 1.1) * smoothstep(0.34, 0.5, k) * (1 - smoothstep(0.52, 0.7, k));
      return B + 0.007 * smoothstep(0.05, 0.3, k) + bag + 0.0016 * Math.sin(th * 3 + k * 7) * smoothstep(0.2, 0.5, k) + (t > 0 ? fold(th, t) : 0);
    };
    trouserLegs(c, 'main', end, (_k, th, t) => off(th, t), 0.006, finer(leg, knee, 26, 0.14));
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      // a felled seam down the outside, and the hem turned up twice (let down and fraying once it is ragged)
      ridge(c, 'main', tube, leg.m('hip', 0.03), end, outer(sgn), 0.07, (_k, th, t) => off(th, t), 0.0018, 26);
      if (!c.ragged) {
        band(c, 'band', tube, end - 0.052 / L, end + 0.002 / L, off(0, end) + 0.0004, 0.0036);
        strokes(c, 'ink', tube, off(0, end) + 0.0042, [[end - 0.026 / L, end - 0.026 / L, 0.3, TAU - 0.3]], { taper: false, width: 0.0013, n: 14 });
      }
      legLines(c, 'ink', tube, sgn, off, end, { stack: false });
      joint(c, 'ink', tube, leg.m('knee', -0.005), BACK, off, { count: 2, reach: 0.03, arc: 1.1 });
    });
    // a broad waistband and a buttoned fall front
    band(c, 'band', 'torso', top - 0.036, top + 0.002, B, 0.0038);
    rivets(c, 'buttons', 'torso', top - 0.052, [FRONT - 0.3, FRONT + 0.3], B + 0.0015, 0.005);
    rivets(c, 'buttons', 'torso', top - 0.018, [FRONT], B + 0.005, 0.0052);
    for (const s of [1, -1]) strokes(c, 'ink', 'torso', B + 0.0005, [[top - 0.04, top * 0.42, FRONT + s * 0.36, FRONT + s * 0.2]], { taper: false, width: 0.0016 });
    strokes(c, 'ink', 'torso', B + 0.0005, [[top - 0.04, top * 0.35, BACK, BACK]], { taper: false, width: 0.0017 });
    for (const s of [1, -1]) strokes(c, 'ink', 'torso', B + 0.0005, [[top * 0.36, top * 0.5, FRONT + s * 0.12, FRONT + s * 0.75], [top * 0.3, top * 0.36, FRONT + s * 0.2, FRONT + s * 0.6]]);
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(trousersEnd(c))],
});

const hoseEnd = (c: Ctx, sgn: number) => (c.ragged && sgn < 0 ? c.t.legL.m('calf', 0.05) : stockingEnd(c));
const HOLE = 0.036;

registerPart({
  id: 'hitched',
  slot: 'bottom',
  ...filed('medieval-steam europe'),
  label: 'Long skirt, hitched up',
  frame: 'feminine',
  channels: {
    main: { label: 'Fabric', color: '#6e4a3c' },
    band: { label: 'Waistband & hem', color: '#cdbf9c' },
    ink: INK,
  },
  build(c) {
    const torso = c.t.torso;
    underBriefs(c, 'main');
    const top = torso.m('belt', 0.035);
    const slip = c.has('top', 'skirted');
    const flare = slip ? slipFlare(c, 0.13, 0.3) : 0.38;
    if (flare === null) return;
    // caught up at the left hip and tucked into the waistband, out of the mud and out of the way of the work
    const AT = FRONT - 0.85;
    const up = (th: number) => 0.43 * Math.pow(near(th, AT, 1.3), 1.25);
    const shape: SkirtOpts = { top: torso.sOf(top), hem: 0.13, offset: LAYER.bottom, flare, pleats: 7, pleatDepth: slip ? 0.012 : 0.03, cols: 56, clear: slip ? 0.006 : undefined, ...OWN_THIGH, hemFn: (th) => -up(th) };
    skirt(c, 'main', shape);
    if (!c.ragged) skirt(c, 'band', { ...shape, range: [0.94, 1], extra: 0.003 });
    band(c, 'band', 'torso', top - 0.04, top + 0.004, LAYER.bottom, 0.0045);
    // the folds that run up to the tuck
    skirtLines(c, 'ink', shape, [AT - 0.5, AT - 0.17, AT + 0.17, AT + 0.5], [0.05, 0.7], 0.008);
    if (slip) return;
    // the wad of cloth pushed up under the band, and its end hanging over
    const at = on(torso, top - 0.026, AT, LAYER.bottom + 0.008);
    const sk = skinAt(torso, top - 0.026);
    slab(c.m('main'), at, Y, 0.062, 0.034, 0.02, sk, { square: 0.62, rows: 5, cols: 10 });
    const lo = on(torso, top - 0.085, AT + 0.05, LAYER.bottom + 0.012);
    sweep(c.m('main'), [at.p.clone().addScaledVector(at.n, 0.012), lo.p, lo.p.clone().add(new Vector3(0.004, -0.045, 0)).addScaledVector(lo.n, 0.006)], (f) => [0.006 * (1 - 0.5 * f), 0.024 * (1 - 0.45 * f)], sk, { caps: true, cols: 6, up: at.n });
  },
  covers: underBriefsCovers,
});

registerPart({
  id: 'hose',
  slot: 'bottom',
  ...filed('medieval renaissance europe'),
  label: 'Parti-coloured hose',
  channels: {
    left: { label: 'Left leg', color: '#8c2f2a', kind: 'knit' },
    right: { label: 'Right leg', color: '#d2b04c', kind: 'knit' },
    band: { label: 'Waistband', color: '#2e2622', kind: 'leather' },
    lace: { label: 'Points', color: '#e2d8c0', kind: 'cloth' },
    ink: INK,
  },
  build(c) {
    const H = LAYER.under + 0.0026;
    const torso = c.t.torso;
    const leg = c.t.legL;
    const L = leg.length;
    const top = torso.m('belt', 0.035);
    // each half in its own colour, joined down the middle
    c.loft('left', 'torso', { from: 0, to: top, offset: H, lipEnd: 0.006, rows: 60, cols: 14, theta: [-FRONT, FRONT] });
    c.loft('right', 'torso', { from: 0, to: top, offset: H, lipEnd: 0.006, rows: 60, cols: 14, theta: [FRONT, BACK] });
    const knee = leg.m('knee');
    const fold = creases(leg, knee, BACK, 0.0022);
    const off = (th: number, t: number) => H + (t > 0 ? fold(th, t) : 0);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const ch = sgn > 0 ? 'left' : 'right';
      const end = hoseEnd(c, sgn);
      const rows = finer(leg, knee, 26, 0.12);
      const o = { offset: (_k: number, th: number, t: number) => off(th, t), rows };
      // worn right through at one knee
      const hole = c.torn && sgn > 0;
      const w = 0.62;
      const lens = (th: number) => (hole ? (HOLE / L) * Math.sqrt(Math.max(0, 1 - Math.pow(angDiff(th, FRONT) / w, 2))) : 0);
      // cut off raggedly below the other
      const cut = c.ragged && sgn < 0;
      const edge = (th: number) => (cut ? end + (0.014 * Math.sin(th * 5 + 1) + 0.008 * Math.sin(th * 11)) / L : end);
      if (hole) {
        c.loft(ch, tube, { ...o, from: 0, to: (th) => knee - lens(th), cols: 20 });
        c.loft(ch, tube, { ...o, from: (th) => knee + lens(th), to: edge, cols: 20 });
        piping(c, 'ink', tube, (f) => [knee + (HOLE / L) * Math.sin(TAU * f), FRONT + w * Math.cos(TAU * f)], H + 0.0002, 0.0017, 18, 4);
      } else c.loft(ch, tube, { ...o, from: 0, to: edge, lipEnd: cut ? 0.003 : 0 });
      if (cut) strokes(c, 'ink', tube, H + 0.0006, [[end - 0.02 / L, end - 0.045 / L, FRONT - 0.5, FRONT - 0.3], [end - 0.015 / L, end - 0.05 / L, BACK + 0.4, BACK + 0.2]], { width: 0.002 });
      else stockingEdge(c, ch, tube, H);
      legLines(c, 'ink', tube, sgn, off, Math.min(end, leg.m('ankle', -0.02)), { seam: false, knee: !hole });
      strokes(c, 'ink', tube, H + 0.0005, [[leg.m('hip', 0.06), Math.min(end, leg.m('ankle', -0.03)) - 0.01 / L, BACK, BACK]], { taper: false, width: 0.0013, n: 14 });
    });
    // the seam between the halves, a narrow belt, and the laces ("points") that tie the hose up
    strokes(c, 'ink', 'torso', H + 0.0006, [[top - 0.03, top * 0.2, FRONT, FRONT], [top - 0.03, top * 0.2, BACK, BACK]], { taper: false, width: 0.0018, n: 12 });
    for (const s of [1, -1]) strokes(c, 'ink', 'torso', H + 0.0005, [[top - 0.03, top * 0.45, FRONT + s * 0.3, FRONT + s * 0.08]], { taper: false, width: 0.0014 });
    band(c, 'band', 'torso', top - 0.026, top + 0.002, H, 0.0034);
    const TL = torso.length;
    [FRONT - 0.55, FRONT + 0.55, 0.15, Math.PI - 0.15, BACK - 0.5, BACK + 0.5].forEach((a, i) => {
      if (c.ragged && i === 1) return;
      rivets(c, 'lace', 'torso', top - 0.012, [a - 0.03, a + 0.03], H + 0.0036, 0.003);
      for (const s of [1, -1]) piping(c, 'lace', 'torso', (f) => [top - 0.014 - (0.045 * f) / TL / 1.4, a + s * (0.012 + 0.03 * f * (1 - 0.4 * f))], H + 0.004, 0.0019, 4, 4);
    });
  },
  covers: (c) => {
    const leg = c.t.legL;
    const out: Cover[] = [seatCover(c, c.t.torso.m('belt', 0.035))];
    c.sides((side, sgn) => {
      const end = hoseEnd(c, sgn);
      const stop = end - (c.ragged && sgn < 0 ? 0.035 : 0.016) / leg.length;
      if (c.torn && sgn > 0) {
        out.push({ tube: `leg${side}`, from: 0, to: leg.m('knee', -HOLE - 0.012) });
        out.push({ tube: `leg${side}`, from: leg.m('knee', HOLE + 0.012), to: stop });
      } else out.push({ tube: `leg${side}`, from: 0, to: stop });
    });
    return out;
  },
});

registerPart({
  id: 'kilt',
  slot: 'bottom',
  ...filed('medieval-steam europe'),
  label: 'War kilt',
  channels: {
    main: { label: 'Wool', color: '#3f5a45', kind: 'cloth' },
    stripe: { label: 'Stripes & edging', color: '#b8a04a', kind: 'cloth' },
    belt: { label: 'Belt & straps', color: '#3a2a1e', kind: 'leather' },
    pouch: { label: 'Pouch', color: '#6b5335', kind: 'leather' },
    metal: { label: 'Buckle & pin', color: '#b5ad98', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const torso = c.t.torso;
    const d = c.d;
    underBriefs(c, 'main');
    const top = torso.m('belt', 0.035);
    const y0 = torso.sOf(top);
    // under a coat, robe or mail skirt it lies flat
    const slip = c.has('top', 'skirted');
    const B = LAYER.bottom + 0.001;
    const R = 12;
    const fray = (th: number) => (c.ragged ? -0.012 - 0.014 * noise1(th * 9 + 3) - (c.torn ? 0.07 * Math.pow(near(th, BACK + 1.1, 0.55), 2) : 0) : 0);
    const w = 0.58;
    const shape: SkirtOpts = { top: y0, hem: d.hipY - d.legU + 0.045, offset: B, flare: slip ? 0.04 : 0.24, pleats: 18, pleatDepth: slip ? 0.003 : 0.013, sharp: !slip, cols: 64, rows: R, clear: slip ? 0.006 : undefined, theta: [FRONT + w - 0.1, FRONT + TAU - w + 0.1], hemFn: fray };
    const apron: SkirtOpts = { ...shape, pleats: 0, theta: [FRONT - w, FRONT + w], extra: slip ? 0.002 : 0.0075, cols: 14 };
    skirt(c, 'main', shape);
    skirt(c, 'main', apron);
    // two woven stripes above the hem
    for (const [a, b] of [[8, 9], [10, 10.5]]) {
      skirt(c, 'stripe', { ...shape, range: [a / R, b / R], extra: 0.0012, lip: 0, rows: R * 2 });
      skirt(c, 'stripe', { ...apron, range: [a / R, b / R], extra: (apron.extra ?? 0) + 0.0012, lip: 0, rows: R * 2 });
    }
    if (!slip) {
      const lines = pleatLines(shape).map((a) => (a < FRONT + w ? a + TAU : a)).filter((a) => a > FRONT + w + 0.03 && a < FRONT + TAU - w - 0.03);
      skirtLines(c, 'ink', shape, lines, [2 / R, 11 / R], 0.006);
    }
    // the bound edge of the apron, with its pin
    const e = FRONT + w - 0.05;
    skirt(c, 'stripe', { ...apron, theta: [e - 0.045, e + 0.045], range: [1 / R, 1], extra: (apron.extra ?? 0) + 0.0015, lip: 0, cols: 2 });
    skirtLines(c, 'ink', apron, [FRONT - w + 0.03], [1 / R, 11 / R], 0.006);
    if (!c.ragged) {
      const pin = onSkirt(c, apron, e - 0.14, shape.hem + 0.075, 0.003);
      const sk = mixSkin(['Hips', 0.3], ['LeftUpperLeg', 0.7]);
      sweep(c.m('metal'), [pin.p.clone().add(new Vector3(0, 0.03, 0)), pin.p.clone().add(new Vector3(0, -0.028, 0))], (f) => 0.0042 * (1 - 0.7 * f), sk, { caps: true, cols: 5 });
      stud(c.m('metal'), pin.p.clone().add(new Vector3(0, 0.03, 0)), pin.n, 0.0105, sk, 0.005);
    }
    // a broad belt
    const b0 = top - 0.052;
    band(c, 'belt', 'torso', b0, top + 0.004, B + 0.002, 0.005, { cols: 40 });
    const bm = (b0 + top) / 2;
    plateBuckle(c, 'metal', on(torso, bm, FRONT, B + 0.0075), 0.054, 0.05);
    for (const a of [FRONT - 0.42, FRONT + 0.42, 0, Math.PI, BACK - 0.5, BACK + 0.5]) rivets(c, 'metal', 'torso', bm, [a], B + 0.0072, 0.0046);
    if (slip) return;
    // the pouch hangs in front on two straps
    const py = y0 - 0.15;
    const at = onSkirt(c, apron, FRONT, py, 0.006);
    const sk = mixSkin(['Hips', 0.6], ['LeftUpperLeg', 0.2], ['RightUpperLeg', 0.2]);
    const hips = c.rigid('Hips');
    slab(c.m('pouch'), at, Y, 0.1, 0.1, 0.038, sk, { square: 0.62, taper: -0.22, rows: 8, cols: 14 });
    const lid = { p: at.p.clone().add(new Vector3(0, 0.03, 0)).addScaledVector(at.n, 0.033), n: at.n };
    slab(c.m('belt'), lid, Y, 0.104, 0.05, 0.008, sk, { square: 0.7, taper: 0.25, rows: 5, cols: 12 });
    stud(c.m('metal'), lid.p.clone().add(new Vector3(0, -0.012, 0)).addScaledVector(at.n, 0.008), at.n, 0.0068, sk, 0.004);
    for (let i = -1; i <= 1; i++) {
      // three tassels
      const q = at.p.clone().add(new Vector3(i * 0.027, -0.03, 0)).addScaledVector(at.n, 0.037);
      sweep(c.m('stripe'), [q, q.clone().add(new Vector3(0, -0.03, 0))], (f) => 0.0035 + 0.003 * f, sk, { caps: true, cols: 5 });
    }
    for (const s of [1, -1]) {
      const a = on(torso, b0 + 0.004, FRONT + s * 0.2, B + 0.008);
      const b = at.p.clone().add(new Vector3(s * 0.036, 0.046, 0)).addScaledVector(at.n, 0.012);
      sweep(c.m('belt'), [a.p, a.p.clone().lerp(b, 0.5).addScaledVector(at.n, 0.004), b], () => [0.0075, 0.002], (_q, f) => (f < 0.5 ? hips : sk), { cols: 4, up: at.n });
    }
  },
  covers: underBriefsCovers,
});

const CLOUT = 0.1;
registerPart({
  id: 'loincloth',
  slot: 'bottom',
  ...filed('prehistoric ancient | medieval-sail americas africa southseas'),
  label: 'Loincloth',
  channels: {
    main: { label: 'Cloth panels', color: '#7a4a32', kind: 'cloth' },
    trim: { label: 'Borders', color: '#c9a86a', kind: 'cloth' },
    fur: { label: 'Fur', color: '#5a4636', kind: 'fur' },
    cord: { label: 'Belt cord', color: '#2e2219', kind: 'leather' },
    bone: { label: 'Toggle & beads', color: '#e0d6bd', kind: 'plastic' },
    ink: INK,
  },
  build(c) {
    const torso = c.t.torso;
    const leg = c.t.legL;
    const d = c.d;
    const U = LAYER.under + 0.001;
    // a breechclout wound between the legs
    seat(c, 'main', U, 0);
    trouserLegs(c, 'main', leg.m('hip', CLOUT), U, 0.004);
    const top = torso.m('belt', 0.012);
    const y0 = torso.sOf(top);
    const R = 12;
    const rough = (th: number, amp: number) => (c.ragged ? -amp * (0.5 + 0.5 * noise1(th * 13 + 2)) : 0);
    const wf = 0.44;
    const wb = 0.52;
    const front: SkirtOpts = { top: y0, hem: d.hipY - (c.torn ? 0.2 : 0.3), offset: U + 0.006, flare: 0.02, cols: 14, rows: R, stiff: 0.3, clear: 0.02, theta: [FRONT - wf, FRONT + wf], hemFn: (th) => -0.05 * Math.pow(Math.abs(angDiff(th, FRONT)) / wf, 2) + rough(th, 0.05), lip: 0.004 };
    const back: SkirtOpts = { top: y0, hem: d.hipY - 0.27, offset: U + 0.006, flare: 0.04, cols: 16, rows: R, stiff: 0.3, clear: 0.02, theta: [BACK - wb, BACK + wb], hemFn: (th) => -0.04 * Math.pow(Math.abs(angDiff(th, BACK)) / wb, 2) + rough(th, 0.04), lip: 0.004 };
    for (const [o, w, centre] of [[front, wf, FRONT], [back, wb, BACK]] as const) {
      skirt(c, 'main', o);
      if (!c.ragged) skirt(c, 'trim', { ...o, range: [10 / R, 1], extra: 0.0018 });
      // bound edges and a line of pattern
      for (const s of [1, -1]) skirt(c, 'trim', { ...o, theta: [centre + s * w - 0.05, centre + s * w + 0.05] as [number, number], range: [1 / R, c.ragged ? 9 / R : 10 / R], extra: 0.0016, lip: 0, cols: 2 });
      skirt(c, 'ink', { ...o, theta: [centre - w + 0.14, centre + w - 0.14], range: [8 / R, 8.5 / R], extra: 0.0014, lip: 0, rows: R * 2, cols: 6 });
      skirtLines(c, 'ink', o, [centre - 0.14, centre + 0.17], [2 / R, 7 / R], 0.008);
    }
    // a strip of fur over each hip, and a doubled cord to hold it all up
    for (const centre of [0, Math.PI]) {
      const hw = 0.62;
      skirt(c, 'fur', { top: y0 + 0.004, hem: d.hipY - 0.045, offset: U + 0.004, flare: 0.03, cols: 14, rows: 7, stiff: 0.6, clear: 0.014, theta: [centre - hw, centre + hw], hemFn: (th) => -0.07 * Math.pow(Math.abs(angDiff(th, centre)) / hw, 2) + 0.012 * noise1(th * 17), pleats: 40, pleatDepth: 0.006, lip: 0.004 });
    }
    const TL = torso.length;
    for (const dy of [0.004, -0.008]) band(c, 'cord', 'torso', top + (dy - 0.005) / TL, top + (dy + 0.005) / TL, U + 0.0085, 0.004, { cols: 36 });
    // a bone toggle at the front, with beads on the cord ends
    const tg = on(torso, top - 0.002 / TL, FRONT + 0.34, U + 0.016);
    const hips = skinAt(torso, top);
    sweep(c.m('bone'), [tg.p.clone().add(new Vector3(-0.004, 0.022, 0)), tg.p.clone(), tg.p.clone().add(new Vector3(0.004, -0.022, 0))], (f) => 0.0052 - 0.002 * Math.abs(f - 0.5), hips, { caps: true, cols: 6 });
    for (const [dx, len] of [[0.012, 0.085], [-0.008, 0.06]] as const) {
      const a = tg.p.clone().add(new Vector3(dx * 0.4, -0.006, 0.002));
      const b = a.clone().add(new Vector3(dx, -len, 0.006));
      sweep(c.m('cord'), [a, a.clone().lerp(b, 0.5).add(new Vector3(0, 0, 0.004)), b], 0.0024, c.rigid('Hips'), { cols: 4 });
      ball(c.m('bone'), xf([b.x, b.y - 0.006, b.z], [0, 0, 0], [0.0062, 0.0085, 0.0062]), c.rigid('Hips'), { rows: 4, cols: 6 });
    }
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt')), ...legCover(c.t.legL.m('hip', CLOUT))],
});

// ---- boots -----------------------------------------------------------------------------

const BUCKLED: BootSpec = { off: 0.008, top: 0.052, sole: 0.008, margin: 0.003, heel: 0.022, toe: 'cap', throat: 0.03, shaftOff: (k) => SHAFT + 0.002 * (1 - k), crisp: 0.28 };
const bucketSpec = (c: Ctx): BootSpec => ({ off: 0.008, top: c.d.legL - 0.1, sole: 0.01, margin: 0.003, heel: 0.03, toe: 'round', throat: 0.03, shaftOff: (k) => SHAFT + 0.004 * (1 - k), crisp: 0.24 });
registerPart({
  id: 'buckettops',
  slot: 'boots',
  ...filed('renaissance sail europe'),
  label: 'Bucket-top boots',
  about: 'A horseman\'s boots of soft heavy leather with a high heel: the top stands out from the leg in a wide funnel below the knee, lined in a paler leather, and a broad spur leather lies over the instep. A cavalier, a musketeer, a highwayman (one top fallen in on itself when torn).',
  walks: ['guard', 'gentry', 'rogue', 'traveller'],
  tags: ['tall'],
  channels: {
    main: { label: 'Leather', color: '#4a3524', kind: 'leather' },
    cuff: { label: 'Funnel top', color: '#5a4230', kind: 'leather' },
    lining: { label: 'Lining', color: '#b89a6a', kind: 'leather' },
    sole: { label: 'Sole & heel', color: '#221b17', kind: 'leather' },
    strap: { label: 'Spur leather', color: '#33251a', kind: 'leather' },
    buckle: { label: 'Buckle', color: '#b9a25a', kind: 'metal' },
  },
  build(c) {
    const s = bucketSpec(c);
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, s);
      const { leg } = sh;
      upper(sh, 'main');
      bootSole(sh, 'sole');
      welt(sh, 'sole');
      heelLines(sh, 'strap', [0.3, 0.6], 0.001);
      shaft(sh, 'main');
      // the funnel: out from the leg more and more to its lip, the lining showing inside it
      const wide = c.torn && sgn > 0 ? 0.012 : 0.042, from = leg.m('ankle', -s.top - 0.012), to = leg.m('ankle', -s.top + 0.13);
      const flare = (k: number) => 0.004 + wide * Math.pow(1 - Math.min(1, k), 1.5);
      shaft(sh, 'cuff', flare, { from, to, steps: 8, lipStart: 0.004, lipEnd: 0.008, rows: undefined });
      shaft(sh, 'lining', (k) => flare(k) - 0.004, { from, to: leg.m('ankle', -s.top + 0.03), steps: 3, lipStart: 0, lipEnd: 0, rows: undefined });
      heelCounter(sh, 'main', 0.0, -0.04, 0.0018);
      for (const a of [1, -1]) seam(sh, 'main', (f) => [sh.fz(lerp(0.02, 0.082, f)), (90 - a * lerp(86, 0, f * f)) * DEG], 0.0003, 0.0013, 8);
      // the spur leather: a broad butterfly over the instep, and a strap under the foot
      shaftBand(sh, 'strap', 0.02, 0.07, 0.0016, 0.003, { steps: 4 });
      const nrm = new Vector3(), at = onShaft(sh, leg.m('ankle', -0.045), sh.ang(60 * DEG), 0.006, new Vector3(), nrm);
      wireBuckle(c.m('buckle'), at, nrm, new Vector3(0, 1, 0), 0.011, 0.02, skinAt(leg, leg.m('ankle', -0.045)), 0.0016);
    });
  },
  covers: (c) => bootCovers(c, bucketSpec(c)),
});

registerPart({
  id: 'buckled',
  slot: 'boots',
  ...filed('renaissance-steam europe'),
  label: 'Buckled shoes',
  channels: {
    main: { label: 'Leather', color: '#2b2320', kind: 'leather' },
    cuff: { label: 'Cuff & tongue', color: '#5d4630', kind: 'leather' },
    sole: { label: 'Sole & heel', color: '#1b1614', kind: 'leather' },
    buckle: { label: 'Buckles', color: '#c9b37a', kind: 'metal' },
  },
  build(c) {
    const s = BUCKLED;
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, s);
      const { leg, ft } = sh;
      upper(sh, 'main');
      bootSole(sh, 'sole');
      welt(sh, 'sole', 0.0026);
      heelLines(sh, 'cuff', [0.45], 0.001);
      shaft(sh, 'main');
      // the top turns down in a deep cuff
      const worn = c.torn && sgn < 0;
      if (!worn) shaft(sh, 'cuff', (k) => 0.0045 + 0.0055 * Math.sin(Math.PI * Math.min(1, k * 1.2)), { from: leg.m('ankle', -s.top - 0.005), to: leg.m('ankle', -s.top + 0.034), steps: 6, lipStart: 0.007, lipEnd: 0.008, rows: undefined });
      heelCounter(sh, 'main', 0.0, -0.04, 0.0018);
      for (const a of [1, -1]) seam(sh, 'main', (f) => [sh.fz(lerp(0.02, 0.085, f)), (90 - a * lerp(86, 10, f * f)) * DEG], 0.0003, 0.0013, 8);
      // a long tongue stands up behind a strap and a big square buckle
      const J = junction(sh);
      const zB = J.z + 0.02 * ft;
      tongue(sh, 'cuff', zB + 0.03 * ft, J.h + 0.048, 0.021, 0.0024, 0.012);
      shell(sh, 'main', 0.0034, { from: sh.foot.tOf(zB - 0.011 * ft), to: sh.foot.tOf(zB + 0.011 * ft), theta: UNDER, cols: 12, rows: 3, lipStart: 0.002, lipEnd: 0.002 });
      if (c.ragged && sgn < 0) return;
      const row = footRow(sh, zB, 0.02, 0.0062);
      wireBuckle(c.m('buckle'), row.m, row.n, new Vector3(1, 0, 0), 0.021 * ft, 0.0165 * ft, row.skin, 0.003);
    });
  },
  covers: (c) => bootCovers(c, BUCKLED),
});

const CLOGS: BootSpec = { off: 0.0125, top: 0.006, sole: 0.019, margin: 0.0006, heel: 0.01, toe: 'cap', throat: 0.02, shaftOff: SHAFT + 0.004, crisp: 0.7 };
registerPart({
  id: 'clogs',
  slot: 'boots',
  ...filed('medieval-machine europe'),
  label: 'Clogs',
  channels: {
    main: { label: 'Wood', color: '#b9925c', kind: 'plastic' },
    band: { label: 'Instep strap', color: '#4a3524', kind: 'leather' },
    ink: INK,
  },
  build(c) {
    const s = CLOGS;
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, s);
      const { ft } = sh;
      // cut from one block: the thick shell and its sole are the same wood
      upper(sh, 'main');
      bootSole(sh, 'main');
      shaft(sh, 'main');
      bootCollar(sh, 'main', 0.0055, 0.001);
      heelLines(sh, 'ink', [0.5], 0.0012);
      // a line cut round the toe, and the strap nailed over the instep
      seam(sh, 'ink', (f) => [sh.fz(0.128), lerp(-10, 190, f) * DEG], 0.0008, 0.0014, 12);
      const J = junction(sh);
      const zB = J.z + 0.034 * ft;
      if (c.torn && sgn < 0) return;
      shell(sh, 'band', 0.0028, { from: sh.foot.tOf(zB - 0.013 * ft), to: sh.foot.tOf(zB + 0.013 * ft), theta: UNDER, cols: 12, rows: 3, lipStart: 0.002, lipEnd: 0.002 });
      const row = footRow(sh, zB, 0.034, 0.0034);
      for (const e of [row.a, row.b]) stud(c.m('ink'), e, row.n, 0.0032 * ft, row.skin);
    });
  },
  covers: (c) => bootCovers(c, CLOGS),
});

const LOWSHOES: BootSpec = { off: 0.0072, top: 0.03, sole: 0.0055, margin: 0.002, heel: 0.006, toe: 'round', throat: 0.03, shaftOff: (k) => SHAFT + 0.0015 * (1 - k), crisp: 0.45 };
registerPart({
  id: 'lowshoes',
  slot: 'boots',
  ...filed('medieval-machine'),
  label: 'Low work shoes',
  channels: {
    main: { label: 'Leather', color: '#5a4230', kind: 'leather' },
    sole: { label: 'Sole', color: '#2a211b', kind: 'leather' },
    laces: { label: 'Thong', color: '#c2a878', kind: 'leather' },
  },
  build(c) {
    const s = LOWSHOES;
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, s);
      const { ft } = sh;
      upper(sh, 'main');
      bootSole(sh, 'sole');
      welt(sh, 'sole', 0.002);
      shaft(sh, 'main');
      bootCollar(sh, 'main', 0.0032, 0.0004);
      heelCounter(sh, 'main', -0.03, -0.05, 0.0016);
      // sewn up the side, the two flaps drawn together over the instep by a thong
      for (const a of [1, -1]) seam(sh, 'main', (f) => [sh.fz(lerp(0.03, 0.1, f)), (90 - a * lerp(86, 22, Math.sqrt(f))) * DEG], 0.0003, 0.0013, 7);
      const zFront = 0.092 * ft;
      tongue(sh, 'main', zFront + 0.006 * ft, s.top + 0.004, 0.0105, 0.0006, 0.003);
      if (c.torn && sgn > 0) return;
      lacing(c, 'laces', null, laceRows(sh, zFront, s.top - 0.012, 0.0125, 0.0155 * ft), { r: 0.0017, lift: 0.003, bow: c.ragged ? 0 : 0.016 });
    });
  },
  covers: (c) => bootCovers(c, LOWSHOES),
});

const wrapSpec = (c: Ctx, sgn: number): BootSpec => {
  const g = c.has('bottom', 'bulky') ? LAYER.boot + 0.006 : c.has('bottom', 'trousers') ? LAYER.boot + 0.0015 : 0.0062;
  return { off: 0.0045, top: c.torn && sgn < 0 ? 0.085 : Math.min(0.27, c.d.legL - 0.13), topFn: (th) => 0.012 * Math.sin(th * 2 + sgn) + 0.006 * Math.sin(th * 5), sole: 0.0065, margin: 0.0015, toe: 'round', throat: 0.012, fit: g, shaftOff: g, crisp: 0.4 };
};
registerPart({
  id: 'wrapped',
  slot: 'boots',
  ...filed('prehistoric ancient medieval-steam'),
  label: 'Foot wraps',
  channels: {
    main: { label: 'Wraps', color: '#b9a98a', kind: 'cloth' },
    sole: { label: 'Sole', color: '#4a3a2a', kind: 'leather' },
    cord: { label: 'Cord', color: '#5a3f28', kind: 'leather' },
    ink: INK,
  },
  build(c) {
    c.sides((side, sgn) => {
      const s = wrapSpec(c, sgn);
      const sh = shoe(c, side, sgn, s);
      const { leg, foot } = sh;
      const L = leg.length;
      upper(sh, 'main');
      bootSole(sh, 'sole');
      // strips of cloth wound up the shin, each turn overlapping the last
      const pitch = 0.034;
      const turn = (th: number, t: number) => leg.sOf(t) / pitch + (sgn * th) / TAU;
      const lap = (th: number, t: number) => {
        const f = turn(th, t);
        return 0.0034 * (f - Math.floor(f));
      };
      shaft(sh, 'main', (_k, th, t) => lap(th, t), { rows: (t) => (t > leg.m('ankle', -0.055) ? 64 : 40), cols: 18 });
      const sTop = leg.sOf(sh.top);
      const sBot = leg.sOf(leg.m('ankle', -0.03));
      for (let i = Math.ceil(sTop / pitch) + 1; i <= Math.floor(sBot / pitch) - 1; i++) {
        // one inked edge for every turn
        const pts: Vector3[] = [];
        const skins: Skin[] = [];
        for (let j = 0; j <= 16; j++) {
          const th = (j / 16) * TAU;
          const t = leg.tOf((i - (sgn * th) / TAU) * pitch - 0.0005);
          pts.push(onShaft(sh, t, th, 0.0036, new Vector3()));
          skins.push(skinAt(leg, t));
        }
        sweep(c.m('ink'), pts, 0.0011, byIndex(skins), { cols: 3 });
      }
      // and round the foot
      for (const z of [0.045, 0.085, 0.125]) seam(sh, 'ink', (f) => [sh.fz(z + 0.02 * (f - 0.5) * sgn), lerp(-30, 210, f) * DEG], 0.0005, 0.0012, 10);
      for (const [z0, z1] of [[0.055, 0.078], [0.1, 0.12]] as const) shell(sh, 'main', 0.0026, { from: sh.fz(z0), to: sh.fz(z1), theta: UNDER, cols: 12, rows: 3, lipStart: 0.002, lipEnd: 0.002 });
      // bound with a cord crossed up the shin and knotted below the top
      const hK = s.top - 0.035;
      for (const dir of [1, -1]) {
        const pts: Vector3[] = [];
        const skins: Skin[] = [];
        const turns = Math.max(1, Math.round((hK - 0.03) / 0.075));
        const n = turns * 12;
        for (let j = 0; j <= n; j++) {
          const f = j / n;
          const t = leg.m('ankle', -lerp(0.03, hK, f));
          const th = FRONT + dir * f * turns * TAU;
          pts.push(onShaft(sh, t, th, lap(th, t) + 0.0022, new Vector3()));
          skins.push(skinAt(leg, t));
        }
        sweep(c.m('cord'), pts, 0.0021, byIndex(skins), { cols: 4 });
      }
      const tK = leg.m('ankle', -hK);
      const lb = c.rigid(sh.legBone);
      const knot = onShaft(sh, tK, FRONT, 0.006, new Vector3());
      ball(c.m('cord'), facing(knot, new Vector3(0, 0, 1), [0.006, 0.0075, 0.0045]), lb, { rows: 3, cols: 6 });
      for (const [dx, dy] of [[0.012, 0.04], [-0.01, 0.028]] as const) {
        const end = knot.clone().add(new Vector3(dx * sgn, -dy, 0.008));
        sweep(c.m('cord'), [knot, knot.clone().lerp(end, 0.5).add(new Vector3(0, 0.004, 0.006)), end], 0.0019, lb, { cols: 4, caps: true });
      }
      if (c.ragged) {
        // a loose end has come unwound and trails behind
        const a = onShaft(sh, sh.top + 0.02 / L, BACK - sgn * 0.5, 0.004, new Vector3());
        const b = a.clone().add(new Vector3(sgn * 0.012, -0.075, -0.028));
        sweep(c.m('main'), [a, a.clone().lerp(b, 0.45).add(new Vector3(0, 0.004, -0.014)), b], () => [0.012, 0.0016], lb, { cols: 4, caps: true, up: new Vector3(0, 0, -1) });
      }
      void foot;
    });
  },
  covers: (c) => {
    const out: Cover[] = [];
    c.sides((side, sgn) => {
      out.push({ tube: `foot${side}`, from: 0, to: 1 }, { tube: `leg${side}`, from: c.t.legL.m('ankle', -wrapSpec(c, sgn).top + 0.03), to: 1 });
    });
    return out;
  },
});

// ---- hats ------------------------------------------------------------------------------

/** A point in a hat's band units (see bandFrame), in metres. */
const inBand = (m: Matrix4, a: number, r: number, y: number): Vector3 => new Vector3(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(m);

registerPart({
  id: 'tricorn',
  slot: 'hat',
  ...filed('sail europe'),
  label: 'Tricorn',
  channels: {
    main: { label: 'Felt', color: '#2b2623', kind: 'felt' },
    trim: { label: 'Binding', color: '#c2a14a', kind: 'cloth' },
    cockade: { label: 'Cockade', color: '#8e1f28', kind: 'cloth' },
    feather: { label: 'Feather', color: '#e6dfcf', kind: 'fur' },
    button: { label: 'Button', color: '#c9b37a', kind: 'metal' },
  },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs;
    const GAP = gapOf(c, lineOf(c));
    const m = bandFrame(c, lineOf(c), GAP, { tilt: -5 });
    const hd = c.rigid('Head');
    const R1 = 1.9;
    // three sides pinned up against the crown: a point over the brow and one behind each ear
    const cock = (p: Vector3, a: number) => {
      const r = hyp(p.x, p.z);
      const k = clamp((r - 1) / (R1 - 1), 0, 1.15);
      let fold = Math.pow(0.5 + 0.5 * Math.cos(3 * (a - 30 * DEG)), 0.75);
      // a side that has come unpinned sags
      if (c.torn) fold *= 1 - 0.8 * near(a, 150 * DEG, 1.0);
      const rr = r * (1 - 0.36 * fold * k) * (1 + 0.14 * (1 - fold) * k);
      p.x = Math.cos(a) * rr;
      p.z = Math.sin(a) * rr;
      p.y += 0.112 * fold * Math.pow(k, 1.15) - 0.014 * (1 - fold) * k * Math.max(0, Math.sin(a));
    };
    brim(c, m, { r1: R1, y: () => 0.004, n: 9, cols: 54, edge: c.ragged ? undefined : 'trim', sweat: 'main', warp: cock });
    lathe(c.m('main'), [[1.022, 0.004], [1.0, 0.04], [0.96, 0.076], [0.82, 0.1], [0.5, 0.113], [0, 0.116]], m, hd, { cols: 32 });
    // a cockade on the left, with a button and a curled feather
    const at = (a: number, r: number, lift = 0) => {
      const p = new Vector3(Math.cos(a) * r, 0.004, Math.sin(a) * r);
      cock(p, a);
      p.y += lift;
      return p.applyMatrix4(m);
    };
    const a0 = 32 * DEG;
    const pos = at(a0, 1.62, 0.004);
    const out = new Vector3(Math.cos(a0), 0.3, Math.sin(a0)).normalize();
    const ck = pos.clone().addScaledVector(out, 0.006 * hs);
    lathe(c.m('cockade'), [[0, 0.5], [0.45, 0.62], [0.8, 0.3], [1, 0.42], [1.08, 0], [0, 0]], stand(ck, out, [0.024 * hs, 0.012 * hs, 0.024 * hs]), hd, {
      cols: 20,
      warp: (p, a) => {
        const s = 1 + 0.09 * Math.cos(a * 10);
        p.x *= s;
        p.z *= s;
      },
    });
    ball(c.m('button'), stand(ck.clone().addScaledVector(out, 0.0075 * hs), out, [0.007 * hs, 0.004 * hs, 0.007 * hs]), hd, { rows: 4, cols: 8 });
    if (c.torn) return;
    const n = c.ragged ? 4 : 9;
    const pts: Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const f = i / 9;
      const a = a0 - f * 1.5;
      pts.push(at(a, 1.56 + 0.06 * f, 0.01 + 0.05 * Math.sin(f * 2.2) - 0.03 * f * f).addScaledVector(new Vector3(Math.cos(a), 0, Math.sin(a)), (0.008 + 0.03 * f) * hs));
    }
    sweep(c.m('feather'), pts, (f) => [(0.004 + 0.015 * Math.pow(Math.sin(Math.PI * Math.min(1, f * 0.9 + 0.08)), 0.6)) * hs, 0.0045 * hs], hd, { caps: true, cols: 8, up: new Vector3(0, 1, 0) });
  },
});

registerPart({
  id: 'turban',
  slot: 'hat',
  ...filed('ancient medieval-machine mideast southasia'),
  label: 'Turban',
  channels: {
    main: { label: 'Wound cloth', color: '#cdb98f', kind: 'cloth' },
    cap: { label: 'Cap, tail & plume', color: '#7a2f2a', kind: 'cloth' },
    jewel: { label: 'Jewel', color: '#2f8a7a', kind: 'glass' },
    metal: { label: 'Brooch', color: '#c9a94e', kind: 'metal' },
    ink: INK,
  },
  hat: { hair: 'tuck', line: 0.66 },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const line = lineOf(c);
    const g = gapOf(c, line - 0.07);
    const from = line - 0.075;
    const T1 = lerp(from, 1, 0.93);
    const N = 6;
    const kOf = (t: number) => clamp((t - from) / (T1 - from), 0, 1);
    const front = (th: number) => 1 - Math.abs(angDiff(th, FRONT)) / Math.PI;
    // the turns climb to a peak above the brow, each lying over the one before
    const phase = (th: number, t: number) => kOf(t) * N - 1.5 * Math.pow(front(th), 1.5);
    const roll = (t: number) => 0.034 * hs * (0.3 + 0.7 * Math.pow(Math.sin(Math.PI * Math.pow(kOf(t), 0.62)), 0.9));
    const LAP = 0.0065 * hs;
    c.loft('main', 'head', {
      from,
      to: T1,
      rows: 40,
      cols: 44,
      lipStart: 0.01,
      lipEnd: 0.014,
      offset: (_k, th, t) => {
        const ph = phase(th, t);
        return g + roll(t) + LAP * (ph - Math.floor(ph));
      },
    });
    dome(c, 'cap', lerp(from, 1, 0.8), g + 0.004, undefined, 28, 6);
    const list: Stroke[] = [];
    for (let i = 0; i < N - 1; i++) {
      // the edge of each turn, drawn in short runs so it follows the curve of the wrap
      const tAt = (f: number) => from + ((T1 - from) * (i + 1.5 * Math.pow(f, 1.5))) / N;
      for (const s of [1, -1]) for (let j = 0; j < 6; j++) {
        const f0 = 1 - j / 6;
        const f1 = 1 - (j + 1) / 6;
        if (tAt(f0) > T1 - 0.01) continue;
        list.push([tAt(f0) - 0.002, tAt(f1) - 0.002, FRONT + s * (1 - f0) * Math.PI, FRONT + s * (1 - f1) * Math.PI]);
      }
    }
    strokes(c, 'ink', 'head', (_th, t) => g + roll(t) + LAP + 0.0008, list, { taper: false, width: 0.0016 * hs, n: 4 });
    // the end of the cloth hangs behind one ear
    const tailAt = onHead(c, from + 0.05, BACK + 0.75, (g + roll(from + 0.05)) / hs);
    const len = (c.ragged ? 0.2 : 0.15) * hs;
    const tp: Vector3[] = [];
    for (let i = 0; i <= 5; i++) {
      const f = i / 5;
      tp.push(tailAt.p.clone().add(new Vector3(0.012 * hs * f, -len * f - 0.01 * hs, -0.012 * hs * Math.sin(f * 2.5))));
    }
    sweep(c.m('cap'), tp, (f) => [(0.016 + 0.012 * f) * hs, 0.0035 * hs], (p) => hangSkin(c, p.y), { caps: true, cols: 6, up: new Vector3(0.73, 0, 0.68) });
    if (c.ragged) return;
    // a jewelled brooch over the brow, holding a short plume
    const tb = from + (T1 - from) * 0.3;
    const b = onHead(c, tb, FRONT, (g + roll(tb) + LAP) / hs + 0.002);
    const up = new Vector3(0, 1, 0);
    lathe(c.m('metal'), [[0, 0], [1.25, 0], [1.3, 0.5], [1.0, 0.8], [0, 0.6]], stand(b.p, b.n, [0.013 * hs, 0.005 * hs, 0.016 * hs], up), hd, { cols: 12 });
    ball(c.m('jewel'), stand(b.p.clone().addScaledVector(b.n, 0.003 * hs), b.n, [0.0095 * hs, 0.006 * hs, 0.012 * hs], up), hd, { rows: 5, cols: 8 });
    const pl: Vector3[] = [];
    for (let i = 0; i <= 5; i++) {
      const f = i / 5;
      pl.push(b.p.clone().add(new Vector3(0, (0.012 + 0.085 * f) * hs, (0.006 + 0.012 * Math.sin(f * 2.4) - 0.03 * f * f) * hs)));
    }
    sweep(c.m('cap'), pl, (f) => [(0.004 + 0.014 * Math.pow(Math.sin(Math.PI * Math.min(1, f + 0.12)), 0.7)) * hs, 0.004 * hs], hd, { caps: true, cols: 6, up: new Vector3(1, 0, 0) });
  },
});

/** A yoke lying over the shoulders round the neck: point at torso (t, theta), `extra` above the top that is worn. */
export function yokeOn(c: Ctx, over = 0.011): { at: (t: number, theta: number, extra: number, out: Vector3) => Vector3; gap: number } {
  const torso = c.t.torso;
  const gap = topGap(c) + over;
  const clear = shoulderClear(c, gap);
  const n = new Vector3();
  return {
    gap,
    at: (t, theta, extra, out) => {
      torso.surf(t, theta, out, n);
      return clear(out.addScaledVector(n, gap + extra), extra);
    },
  };
}

/** Short dashes in rows: the links of mail, drawn. */
function mailRows(c: Ctx, ink: string, tube: Tube | string, off: number | Fit, t0: number, t1: number, rows: number, per: number, theta: [number, number] = [0, TAU]): void {
  const list: Stroke[] = [];
  for (let r = 0; r < rows; r++) {
    const t = lerp(t0, t1, (r + 0.5) / rows);
    for (let j = 0; j < per; j++) {
      const a = theta[0] + ((theta[1] - theta[0]) * (j + (r % 2 ? 0.5 : 0))) / per;
      const w = ((theta[1] - theta[0]) / per) * 0.5;
      if (a + w > theta[1]) continue;
      list.push([t, t, a, a + w]);
    }
  }
  strokes(c, ink, tubeOf(c, tube), off, list, { taper: false, width: 0.0014, n: 4 });
}

registerPart({
  id: 'kerchief',
  slot: 'hat',
  ...filed('ancient | medieval-machine europe'),
  label: 'Kerchief',
  frame: 'feminine',
  channels: {
    main: { label: 'Linen', color: '#e6dfcc', kind: 'cloth' },
    trim: { label: 'Folded edge', color: '#cfc6ae', kind: 'cloth' },
    hair: { label: 'Hair at the brow', color: '@hair', kind: 'hair' },
    ink: INK,
  },
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs;
    const d = c.d;
    const head = c.t.head;
    const hd = c.rigid('Head');
    const hl = hairline(c, { front: 0.76, temple: 0.735, burn: 0.47, ear: 0.58, behind: 0.34, nape: 0.2 });
    // worn back off the brow so the hair shows, down in front of the ears and tied under the chin
    const tF = head.m('hairline') + 0.075;
    const edge = curve([[0, tF], [24, tF - 0.012], [46, tF - 0.085], [60, 0.5], [67, 0.3], [70, 0.15], [75, 0.03], [180, 0]]);
    const face = (th: number) => edge(fromFront(th));
    // the cloth stands off the skull by the hair gathered under it, most behind
    const full = (th: number, t: number) => (0.0075 + 0.012 * smoothstep(70, 150, fromFront(th)) * smoothstep(0.12, 0.5, t) * smoothstep(1, 0.8, t)) * hs;
    const fold = (th: number, t: number) => 0.0016 * hs * Math.sin(th * 7 + t * 21) * smoothstep(0.72, 0.4, t);
    c.loft('main', 'head', { from: face, to: 1, offset: (_k, th, t) => full(th, t) + fold(th, t), lipStart: 0.006, rows: 20, cols: 44 });
    // the doubled edge round the face
    const W = 73 * DEG;
    c.loft('trim', 'head', { from: (th) => face(th) + 0.004, to: (th) => face(th) + 0.04, theta: [FRONT - W, FRONT + W], steps: 2, cols: 36, offset: (_k, th, t) => full(th, t) + 0.0016 * hs });
    if (c.wears('hair')) {
      // hair parted in the middle, drawn back under the cloth
      const A = 56 * DEG;
      const part = (th: number) => 0.012 * near(th, FRONT, 0.16);
      c.loft('hair', 'head', { from: (th) => T(c, hl(th)) + part(th), to: (th) => face(th) + 0.03, theta: [FRONT - A, FRONT + A], steps: 4, cols: 28, lipStart: 0.003, offset: (k) => (0.003 + 0.0035 * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, k * 0.8 + 0.1))))) * hs });
    }
    // under the jaw to a knot below the chin, the two ends hanging short
    const under = (a: number) => lerp(0.042, 0.15, smoothstep(34, 70, a));
    c.loft('main', 'head', { from: 0, to: (th) => under(fromFront(th)), theta: [FRONT - 71 * DEG, FRONT + 71 * DEG], offset: 0.0055 * hs, lipEnd: 0.004, rows: 4, cols: 20 });
    const chin = onHead(c, 0.012, FRONT, 0);
    const kp = chin.p.clone().add(new Vector3(0, -0.006 * hs, 0.004 * hs));
    ball(c.m('main'), stand(kp, new Vector3(0, 1, 0), [0.012 * hs, 0.009 * hs, 0.009 * hs]), hd, { rows: 5, cols: 9 });
    const len = c.torn ? 0.35 : c.ragged ? 0.7 : 1;
    for (const sgn of [1, -1]) {
      const pts = [kp.clone()];
      for (const f of [0.2, 0.55, 1]) pts.push(kp.clone().add(new Vector3(sgn * (0.006 + 0.016 * f) * hs, -(0.008 + 0.034 * f * len) * hs * (sgn > 0 ? 1 : 0.82), (0.004 - 0.008 * f) * hs)));
      sweep(c.m('main'), pts, (f): [number, number] => [0.0016 * hs, (0.005 + 0.007 * f) * hs], hd, { caps: true, cols: 5, up: new Vector3(0, 0, 1) });
    }
    // behind, the cloth falls off the head in a point over the nape
    const yChin = head.sOf(0.03);
    const point = (a: number) => lerp(yChin + 0.012 * hs, d.shoulderY + (c.torn ? 0.06 : 0.018), clamp((a - 104) / 76, 0, 1)) + (c.ragged ? 0.008 * noise1(a * 0.21) : 0);
    // it comes out from under the cap without a step, and hangs in flutes
    const flute = (a: number) => 0.0045 * Math.abs(Math.sin((180 - a) * DEG * 4.5)) * smoothstep(96, 122, a);
    curtain(c, 'main', { a0: 72, top: 0.62, gapTop: 0.004, join: 0.43, bottom: point, gap: (a) => 0.0085 + 0.012 * smoothstep(70, 150, a) + flute(a), thick: 0.0045, hang: 0.42, curl: 0.28, rows: 8, cols: 40 });
    // folds drawn from the crown to the knot at the jaw and down the point
    const list: Stroke[] = [];
    for (const sgn of [1, -1]) {
      list.push([0.86, 0.5, FRONT + sgn * 62 * DEG, FRONT + sgn * 84 * DEG]);
      list.push([0.7, 0.3, FRONT + sgn * 84 * DEG, FRONT + sgn * 96 * DEG]);
      list.push([0.84, 0.56, FRONT + sgn * 128 * DEG, FRONT + sgn * 150 * DEG]);
    }
    list.push([0.93, 0.6, BACK - 0.03, BACK + 0.05]);
    strokes(c, 'ink', 'head', (th, t) => full(th, t) + fold(th, t) + 0.0009, list, { width: 0.0015 * hs, n: 6 });
  },
});

registerPart({
  id: 'coif',
  slot: 'hat',
  ...filed('medieval europe norse'),
  label: 'Mail coif',
  channels: {
    main: { label: 'Mail', color: '#8d949b', kind: 'mail' },
    trim: { label: 'Edging', color: '#4a3524', kind: 'leather' },
    pad: { label: 'Arming cap', color: '#b9a57c', kind: 'cloth' },
    ink: INK,
  },
  tags: ['wound'],
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs;
    const d = c.d;
    const head = c.t.head;
    const t = c.t.torso;
    const L = t.length;
    const hd = c.rigid('Head');
    const gap = 0.0095;
    const b = head.m('brow') + 0.05;
    // open round the face: over the brow, down past the cheeks and under the chin
    const edge = curve([[0, b], [20, b - 0.006], [34, b - 0.07], [46, 0.4], [55, 0.25], [63, 0.11], [72, 0.02], [180, 0]]);
    const face = (th: number) => edge(fromFront(th));
    c.loft('pad', 'head', { from: (th) => face(th) - 0.012, to: (th) => face(th) + 0.06, offset: gap - 0.0045, lipStart: 0.004, rows: 4, cols: 40, theta: [FRONT - 78 * DEG, FRONT + 78 * DEG] });
    c.loft('main', 'head', { from: face, to: 1, offset: gap, lipStart: 0.005, rows: 22, cols: 44 });
    const chin = (a: number) => lerp(0.1, 0.17, smoothstep(30, 62, a));
    c.loft('main', 'head', { from: 0, to: (th) => chin(fromFront(th)), theta: [FRONT - 64 * DEG, FRONT + 64 * DEG], offset: gap, lipEnd: 0.005, rows: 6, cols: 18 });
    // a rolled leather edge round the opening
    const rim: Vector3[] = [];
    for (let i = 0; i <= 28; i++) {
      const th = FRONT + lerp(-70, 70, i / 28) * DEG;
      rim.push(onHead(c, face(th), th, (gap + 0.001) / hs).p);
    }
    sweep(c.m('trim'), rim, 0.0036 * hs, hd, { cols: 5, caps: true });
    const jaw: Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const th = FRONT + lerp(-62, 62, i / 12) * DEG;
      jaw.push(onHead(c, chin(fromFront(th)), th, (gap + 0.001) / hs).p);
    }
    sweep(c.m('trim'), jaw, 0.0032 * hs, hd, { cols: 5, caps: true });
    mailRows(c, 'ink', 'head', gap + 0.0006, 0.3, 0.92, 6, 9, [FRONT + 1.35, FRONT + TAU - 1.35]);
    mailRows(c, 'ink', 'head', gap + 0.0006, b + 0.06, 0.94, 2, 5, [FRONT - 1.2, FRONT + 1.2]);
    // the throat, and a mantle over the shoulders cut in points
    const y = yokeOn(c, 0.009);
    c.loft('main', 'torso', { from: t.m('neckBase', -0.012), to: 1, offset: (k, th, tt) => lerp(y.gap, 0.011, Math.min(1, k * 2.5)) + napeAt(c, th, t.sOf(tt)), rows: 12, cols: 26 });
    // the mail drapes from the head onto the shoulders at the sides and behind
    curtain(c, 'main', { a0: 60, top: 0.3, bottom: () => d.shoulderY + 0.046, gap: (a) => (gap + 0.0012 + 0.014 * smoothstep(100, 165, a)) / hs, thick: 0.005, hang: 0.2, rows: 6, cols: 30 });
    const teeth = 9;
    const bite = c.torn ? FRONT + 0.9 : -9;
    const low = (th: number) => {
      const side = Math.abs(Math.cos(th));
      const dag = c.ragged ? 0.012 * noise1(th * 9) : 0.005 * Math.cos(th * teeth * 2);
      return t.tOf(d.shoulderY - 0.012 + 0.03 * smoothstep(0.35, 1, side) - 0.062 * near(th, FRONT, 0.9) - 0.044 * near(th, BACK, 0.9) - dag + 0.05 * near(th, bite, 0.4));
    };
    const tNeck = t.m('neckBase', 0.012);
    c.loft('main', 'torso', { from: low, to: tNeck, steps: 7, cols: teeth * 4, lipStart: 0.006, warp: (p, k, th, tt) => void y.at(tt, th, -0.003 * k, p) });
    if (!c.ragged) c.loft('trim', 'torso', { from: low, to: (th) => low(th) + 0.014 / L, steps: 2, cols: teeth * 4, warp: (p, _k, th, tt) => void y.at(tt, th, 0.0016, p) });
    for (const centre of [FRONT, BACK]) mailRows(c, 'ink', 'torso', y.gap + 0.001, t.tOf(d.shoulderY - 0.035), t.tOf(d.shoulderY + 0.02), 2, 5, [centre - 0.55, centre + 0.55]);
  },
});

registerPart({
  id: 'kettle',
  slot: 'hat',
  ...filed('medieval renaissance europe'),
  label: 'Kettle helmet',
  channels: {
    main: { label: 'Steel', color: '#8f969d', kind: 'metal' },
    trim: { label: 'Rim, bands & rivets', color: '#5d6166', kind: 'metal' },
    strap: { label: 'Chin strap & lining', color: '#4a3524', kind: 'leather' },
    ink: INK,
  },
  hat: { hair: 'tuck', line: 0.7 },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const line = lineOf(c);
    const g = gapOf(c, line - 0.03) + 0.002;
    const m = bandFrame(c, line - 0.01, g, { tilt: -4 });
    // a battered one has taken a blow on the crown
    const dent = (p: Vector3, a: number) => {
      if (!c.ragged) return;
      const w = near(a, 20 * DEG, 0.7) * smoothstep(0.05, 0.12, p.y);
      p.y -= 0.018 * w;
      p.x *= 1 - 0.07 * w;
    };
    const prof: [number, number][] = [[1.03, 0.0], [1.035, 0.03], [1.0, 0.064], [0.88, 0.096], [0.62, 0.121], [0.32, 0.134], [0, 0.138]];
    lathe(c.m('main'), prof, m, hd, { cols: 36, warp: dent });
    // a broad brim sloping down all round
    const bend = (p: Vector3, a: number) => {
      const k = clamp((hyp(p.x, p.z) - 1) / 0.7, 0, 1);
      if (c.torn) p.y -= 0.05 * k * k * near(a, 205 * DEG, 0.6);
    };
    brim(c, m, { r1: 1.7, y: (r) => 0.004 - 0.062 * Math.pow(Math.max(0, r - 1) / 0.7, 1.25), n: 7, cols: 44, edge: 'trim', sweat: 'strap', warp: bend, thick: 0.004 });
    lathe(c.m('trim'), [[1.034, 0.003], [1.052, 0.006], [1.05, 0.03], [1.03, 0.033]], m, hd, { cols: 36 });
    for (let i = 0; i < 14; i++) ball(c.m('trim'), new Matrix4().makeScale(0.0045 * hs, 0.0045 * hs, 0.0045 * hs).setPosition(inBand(m, ((i + 0.5) / 14) * TAU, 1.056, 0.018)), hd, { rows: 3, cols: 6 });
    // bands over the crown, front to back and side to side
    for (const a of [FRONT, 0]) {
      const pts: Vector3[] = [];
      for (let i = 1; i < prof.length; i++) {
        const q = new Vector3(Math.cos(a) * (prof[i][0] + 0.012), prof[i][1] + 0.002, Math.sin(a) * (prof[i][0] + 0.012));
        dent(q, a);
        pts.push(q.applyMatrix4(m));
      }
      const rest: Vector3[] = [];
      for (let i = prof.length - 2; i >= 1; i--) {
        const q = new Vector3(-Math.cos(a) * (prof[i][0] + 0.012), prof[i][1] + 0.002, -Math.sin(a) * (prof[i][0] + 0.012));
        dent(q, a + Math.PI);
        rest.push(q.applyMatrix4(m));
      }
      sweep(c.m('trim'), pts.concat(rest), () => [0.011 * hs, 0.003 * hs], hd, { cols: 6, up: a === FRONT ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1) });
    }
    if (c.ragged) strokes(c, 'ink', 'head', g + 0.02, [[0.86, 0.8, 0.2, 0.5], [0.84, 0.79, 0.34, 0.56]], { width: 0.002 });
    // chin strap: a broken one hangs from one side
    const full = !c.torn;
    const off: Fit = (th) => 0.004 + 0.002 * near(th, FRONT, 0.5);
    if (full) tape(c, 'strap', 'head', (f) => [lerp(line - 0.03, 0.045, Math.pow(Math.sin(Math.PI * f), 0.75)), lerp(8, 172, f) * DEG], off, 0.0065 * hs, 0.0028, 18);
    else tape(c, 'strap', 'head', (f) => [lerp(line - 0.03, 0.14, f), lerp(8, 24, f) * DEG], off, 0.0065 * hs, 0.0028, 8);
  },
});

registerPart({
  id: 'circlet',
  slot: 'hat',
  ...filed('ancient medieval renaissance'),
  label: 'Circlet',
  channels: {
    main: { label: 'Metal', color: '#c9a94e', kind: 'metal' },
    gem: { label: 'Gem', color: '#3a7fb8', kind: 'glass' },
    accent: { label: 'Small stones', color: '#e6e1d2', kind: 'glass' },
  },
  hat: { hair: 'keep', band: [-0.06, 0] },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const t0 = c.t.head.m('hatLine') - 0.03;
    const over = (th: number, t: number) => hairOffsetAt(c, t, th) + 0.002;
    // a broken one has lost a length of its band behind one ear
    const span: [number, number] = c.torn ? [BACK + 1.25 - TAU, BACK + 0.55] : [0, TAU];
    // the band dips to a point over the brow
    const dip = (th: number) => 0.045 * Math.pow(near(th, FRONT, 0.55), 1.6);
    c.loft('main', 'head', { from: (th) => t0 - dip(th), to: (th) => t0 + 0.028 - dip(th) * 0.55, steps: 3, cols: 48, theta: span, offset: (k, th, t) => over(th, t) + 0.0028 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    // two fine wires twined round it
    for (const s of [1, -1]) {
      const pts: Vector3[] = [];
      const n = 64;
      for (let i = 0; i <= n; i++) {
        const th = lerp(span[0], span[1], i / n);
        const tt = t0 + 0.014 - dip(th) * 0.8 + s * 0.022 * Math.sin(th * 9) * (1 - near(th, FRONT, 0.4));
        pts.push(onHead(c, tt, th, (over(th, tt) + 0.003) / hs).p);
      }
      sweep(c.m('main'), pts, 0.0017 * hs, hd, { cols: 4, closed: !c.torn });
    }
    const f = onHead(c, t0 - 0.03, FRONT, (over(FRONT, t0 - 0.03) + 0.004) / hs);
    const up = new Vector3(0, 1, 0);
    lathe(c.m('main'), [[0, 0], [1.3, 0], [1.36, 0.5], [1.0, 0.85], [0, 0.6]], stand(f.p, f.n, [0.0085 * hs, 0.0045 * hs, 0.012 * hs], up), hd, { cols: 12 });
    if (!c.ragged) ball(c.m('gem'), stand(f.p.clone().addScaledVector(f.n, 0.003 * hs), f.n, [0.0075 * hs, 0.006 * hs, 0.011 * hs], up), hd, { rows: 5, cols: 8 });
    for (const s of [1, -1]) {
      for (const da of [0.34, 0.62]) {
        const th = FRONT + s * da;
        if (c.torn && s < 0 && da > 0.5) continue;
        const tt = t0 + 0.014 - dip(th) * 0.8;
        const q = onHead(c, tt, th, (over(th, tt) + 0.0045) / hs);
        ball(c.m('accent'), stand(q.p, q.n, [0.0042 * hs, 0.0035 * hs, 0.0042 * hs], up), hd, { rows: 3, cols: 6 });
      }
    }
  },
});

registerPart({
  id: 'feathered',
  slot: 'hat',
  ...filed('medieval renaissance europe'),
  label: 'Feathered cap',
  channels: {
    main: { label: 'Felt', color: '#3f6a3a', kind: 'felt' },
    band: { label: 'Band & lining', color: '#2c2118', kind: 'leather' },
    feather: { label: 'Feather', color: '#b5382c', kind: 'fur' },
    ink: INK,
  },
  hat: { hair: 'tuck', line: 0.7 },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const GAP = gapOf(c, lineOf(c));
    const m = bandFrame(c, lineOf(c), GAP, { tilt: -7, roll: 3 });
    const R1 = 1.62;
    // the brim is turned up behind and drawn out into a long point over the brow
    const peak = (p: Vector3, a: number) => {
      const r = hyp(p.x, p.z);
      const k = clamp((r - 1) / (R1 - 1), 0, 1.15);
      const f = Math.pow(near(a, FRONT, 1.5), 1.4);
      const rr = r * (1 + 0.5 * f * f * k) * (1 - 0.3 * (1 - f) * k);
      p.x = Math.cos(a) * rr * (1 - 0.22 * f * k);
      p.z = Math.sin(a) * rr;
      p.y += 0.085 * (1 - f) * Math.pow(k, 1.1) - 0.02 * f * k;
    };
    brim(c, m, { r1: R1, y: () => 0.004, n: 8, cols: 48, sweat: 'band', warp: peak });
    // a soft crown with a crease from front to back, a little crushed when it has seen better days
    const H = 0.128;
    lathe(c.m('main'), [[1.022, 0.004], [1.0, 0.045], [0.95, 0.085], [0.8, 0.113], [0.5, H], [0, H + 0.004]], m, hd, {
      cols: 36,
      warp: (p, a) => {
        const k = clamp(p.y / H, 0, 1);
        p.x *= 1 - 0.18 * k * k;
        p.z += 0.12 * k * k;
        p.y -= 0.014 * smoothstep(0.75, 1, k) * Math.exp(-((p.x / 0.25) ** 2));
        if (c.ragged) p.y -= 0.03 * k * near(a, 200 * DEG, 0.9);
      },
    });
    lathe(c.m('band'), [[1.026, 0.005], [1.04, 0.008], [1.022, 0.03], [1.008, 0.031]], m, hd, { cols: 36 });
    if (c.torn) return;
    // one long feather, raked back from the band
    const n = c.ragged ? 5 : 10;
    const a0 = 15 * DEG;
    const base = inBand(m, a0, 1.07, 0.02);
    const pts: Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const f = i / 10;
      pts.push(base.clone().add(new Vector3((0.012 + 0.02 * f) * hs, (0.02 + 0.2 * f - 0.07 * f * f) * hs, (-0.19 * f - 0.05 * f * f) * hs)));
    }
    sweep(c.m('feather'), pts, (f) => [(0.004 + 0.021 * Math.pow(Math.sin(Math.PI * Math.min(1, f * 0.88 + 0.1)), 0.55)) * hs, 0.0035 * hs], hd, { caps: true, cols: 8, up: new Vector3(0, 1, 0.35).normalize() });
    sweep(c.m('ink'), pts.map((p) => p.clone().add(new Vector3(0.0042 * hs, 0, 0))), 0.0011 * hs, hd, { cols: 3 });
  },
});

// ---- masks -----------------------------------------------------------------------------

/** A gap that keeps a face covering clear of the nose, spread wider than the nose itself the way stretched cloth or leather is. */
export function faceGap(c: Ctx, base: number, spreadBy = 1): Fit {
  const head = c.t.head;
  const p = new Vector3();
  const n = new Vector3();
  return (th, t) => {
    head.surf(t, th, p, n);
    const y = head.sOf(t);
    return base + Math.max(noseAt(c, y, p.x / spreadBy), lipsAt(c, y, p.x / spreadBy));
  };
}

/** A cord or ribbon round the back of the head between two angles, lying on the hair, with room for the ears. */
function headTie(c: Ctx, channel: string, t: number, th0: number, th1: number, halfT: number, extra = 0.002): Fit {
  const U = c.d.hh / 0.235;
  const over: Fit = (th, tt) => Math.max(hairOffsetAt(c, tt, th), 0.012 * U * (near(th, 0, 0.32) + near(th, Math.PI, 0.32)) * smoothstep(0.62, 0.5, tt)) + extra;
  c.loft(channel, 'head', { from: t - halfT, to: t + halfT, steps: 3, cols: 30, theta: [th0, th1], offset: (k, th, tt) => over(th, tt) + 0.0018 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
  return over;
}

/** A knot at the back of the head with two tails. */
function headKnot(c: Ctx, channel: string, t: number, off: number, len: number): void {
  const hs = c.d.hs;
  const hd = c.rigid('Head');
  const k = onHead(c, t, BACK, 0);
  const kp = k.p.addScaledVector(k.n, off + 0.004 * hs);
  ball(c.m(channel), stand(kp, k.n, [0.009 * hs, 0.008 * hs, 0.01 * hs]), hd, { rows: 5, cols: 8 });
  for (const sgn of [1, -1]) {
    const pts = [kp.clone()];
    for (const f of [0.2, 0.5, 1]) pts.push(kp.clone().add(new Vector3(sgn * (0.005 + 0.02 * f) * hs, -len * f * hs * (sgn > 0 ? 1 : 0.8), -(0.003 + 0.01 * f) * hs)));
    sweep(c.m(channel), pts, (f) => [0.0014 * hs, (0.004 + 0.005 * f) * hs], hd, { caps: true, cols: 5, up: new Vector3(0, 0, 1) });
  }
}

registerPart({
  id: 'plague',
  slot: 'mask',
  ...filed('renaissance sail europe'),
  label: 'Beaked mask',
  tags: ['rigid', 'eyes'],
  channels: {
    main: { label: 'Leather', color: '#3b2f27', kind: 'leather' },
    lens: { label: 'Lenses', color: '#9fc4b4', kind: 'glass', opacity: 0.8 },
    rim: { label: 'Rims & rivets', color: '#b08d45', kind: 'metal' },
    strap: { label: 'Straps', color: '#241c17', kind: 'leather' },
    ink: INK,
  },
  build(c) {
    const hs = c.d.hs;
    const head = c.t.head;
    const hd = c.rigid('Head');
    const f = faceInfo(c);
    const U = c.d.hh / 0.235;
    const tEye = head.tOf(f.eyeL.y);
    const W = 76 * DEG;
    const gap = faceGap(c, 0.0075 * U, 2.2);
    const a = (th: number) => Math.abs(angDiff(th, FRONT)) / W;
    // the face piece: brow to chin, cheek to cheek
    c.loft('main', 'head', { from: (th) => 0.03 + 0.2 * Math.pow(a(th), 2.5), to: (th) => head.m('brow') + 0.09 - 0.07 * Math.pow(a(th), 3), theta: [FRONT - W, FRONT + W], offset: (_k, th, t) => gap(th, t), lipStart: 0.005, lipEnd: 0.005, rows: 18, cols: 30 });
    // the beak: long, curved down, stitched along the top
    head.surf(head.m('nose'), FRONT, _p, _n);
    const base = new Vector3(0, f.nose.y - 0.004 * U, _p.z - 0.004 * U);
    const at = (k: number) => base.clone().add(new Vector3(0, -(0.01 * k + 0.07 * k * k) * U, (0.165 * k - 0.02 * k * k) * U));
    const ry = (k: number) => (0.034 * Math.pow(1 - k, 0.75) + 0.0035) * U;
    const rx = (k: number) => (0.03 * Math.pow(1 - k, 0.85) + 0.003) * U;
    const N = 12;
    const path: Vector3[] = [];
    for (let i = 0; i <= N; i++) path.push(at(i / N));
    sweep(c.m('main'), path, (k) => [ry(k), rx(k)], hd, { caps: true, cols: 14, up: new Vector3(0, 1, 0) });
    const top = (k: number, lift = 0.0006) => at(k).add(new Vector3(0, ry(k) + lift * U, 0));
    const ridge: Vector3[] = [];
    for (let i = 1; i <= N; i++) ridge.push(top(i / N));
    sweep(c.m('ink'), ridge, 0.0012 * U, hd, { cols: 3 });
    for (let i = 2; i < N; i++) {
      // cross stitches
      const k = (i + 0.5) / N;
      const q = top(k, 0.0008);
      const w = rx(k) * 0.42;
      sweep(c.m('ink'), [q.clone().add(new Vector3(-w, -w * 0.25, 0)), q, q.clone().add(new Vector3(w, -w * 0.25, 0))], 0.001 * U, hd, { cols: 3 });
    }
    for (const s of [1, -1]) {
      // rivets round the root of the beak, and air holes down each side
      for (const ang of [-50, 0, 50]) {
        const k = 0.07;
        const q = at(k).add(new Vector3(s * Math.cos(ang * DEG) * rx(k), Math.sin(ang * DEG) * ry(k), 0));
        stud(c.m('rim'), q, new Vector3(s * Math.cos(ang * DEG), Math.sin(ang * DEG), 0.2).normalize(), 0.0034 * U, hd);
      }
      for (const k of [0.36, 0.46, 0.56]) {
        const q = at(k).add(new Vector3(s * rx(k) * 0.97, -ry(k) * 0.2, 0));
        stud(c.m('ink'), q, new Vector3(s, -0.2, 0.1).normalize(), 0.003 * U, hd, 0.0008 * U);
      }
    }
    // round glass eyes in brass rims, on short leather cups
    const ft = fit(c, { out: 0.007, wrap: 10, tilt: 4 });
    const R = 0.0205 * U;
    for (const s of [1, -1]) {
      const m = ft.M(s);
      const P = (r: number, y: number): [number, number] => [r * R, y * U];
      lathe(c.m('main'), [P(1.2, -0.016), P(1.24, -0.004), P(1.14, 0.001)], m, hd, { cols: 18 });
      lathe(c.m('rim'), [P(0.84, 0.0005), P(1.16, 0), P(1.2, 0.004), P(1.08, 0.0068), P(0.86, 0.0055)], m, hd, { cols: 18 });
      const broken = c.torn && s < 0;
      if (!broken) lathe(c.m('lens'), [P(0, 0.0012), P(0.6, 0.0014), P(0.88, 0.0022), P(0.6, 0.0042), P(0, 0.0048)], m, hd, { cols: 18 });
      if (c.ragged && s > 0) {
        // a cracked lens
        const q = (u: number, v: number) => ft.P(s, u * R, v * R, 0.0056 * U);
        sweep(c.m('ink'), [q(-0.7, 0.5), q(-0.1, 0.1), q(0.15, -0.3), q(0.6, -0.6)], 0.0009 * U, hd, { cols: 3 });
        sweep(c.m('ink'), [q(-0.1, 0.1), q(0.5, 0.45)], 0.0008 * U, hd, { cols: 3 });
      }
    }
    // straps: round the back of the head, and over the crown when no hat is in the way
    const over = headTie(c, 'strap', tEye + 0.01, FRONT + W - 0.06, FRONT + TAU - W + 0.06, 0.03);
    const bk = onHead(c, tEye + 0.01, BACK, 0);
    wireBuckle(c.m('rim'), bk.p.clone().addScaledVector(bk.n, over(BACK, tEye + 0.01) + 0.004), bk.n, new Vector3(1, 0, 0), 0.009 * hs, 0.011 * hs, hd, 0.0016);
    if (!c.has('hat')) {
      // (tight over the hair, which it presses down on the top)
      const pts: Vector3[] = [];
      for (let i = 0; i <= 24; i++) {
        const back = i > 12, k = back ? (i - 12) / 12 : i / 12, th = back ? BACK : FRONT, t = back ? lerp(0.999, tEye + 0.03, k) : lerp(head.m('brow') + 0.07, 0.999, k);
        const hair = overHair(c, t, th, 0.2), o = onHead(c, t, th, 0);
        pts.push(o.p.addScaledVector(o.n, Math.max(i ? 0 : 0.0075 * U, Math.min(hair, lerp(hair, 0.007 * hs, 0.75 * smoothstep(0.7, 0.95, t))) + 0.0025)));
      }
      for (let k = 0; k < 2; k++) for (let i = 1; i < 24; i++) pts[i].multiplyScalar(0.5).addScaledVector(pts[i - 1], 0.25).addScaledVector(pts[i + 1], 0.25);
      sweep(c.m('strap'), pts, () => [0.0075 * hs, 0.002 * hs], hd, { cols: 6, up: new Vector3(1, 0, 0) });
    }
    if (c.torn) for (const k of [0.62, 0.7, 0.78]) sweep(c.m('ink'), [at(k).add(new Vector3(rx(k) * 0.5, ry(k) * 0.95, 0)), at(k + 0.06).add(new Vector3(rx(k) * 1.02, -ry(k) * 0.1, 0))], 0.0012 * U, hd, { cols: 3 });
  },
});

registerPart({
  id: 'veil',
  slot: 'mask',
  ...filed('ancient medieval-machine mideast southasia'),
  label: 'Face veil',
  tags: ['drape'],
  channels: {
    main: { label: 'Cloth', color: '#7a2f2a', kind: 'cloth' },
    trim: { label: 'Border & ties', color: '#c9a94e', kind: 'cloth' },
    beads: { label: 'Coins', color: '#c9b37a', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const hs = c.d.hs;
    const head = c.t.head;
    const hd = c.rigid('Head');
    const U = c.d.hh / 0.235;
    const tNose = lerp(head.m('nose'), head.m('eyes'), 0.6);
    const tBand = earTopT(c) + 0.03;
    const W = 84 * DEG;
    const ang = (th: number) => Math.abs(angDiff(th, FRONT));
    // the top edge crosses the bridge of the nose and climbs in front of each ear to the ties
    const top = (th: number) => lerp(tNose, tBand, Math.pow(smoothstep(46 * DEG, W, ang(th)), 1.4));
    const lips: Fit = (th, t) => 0.0045 * U * near(th, FRONT, 0.6) * Math.exp(-Math.pow((t - head.m('mouth')) / 0.07, 2));
    const nose = faceGap(c, (c.wears('beard') ? 0.016 : 0.0062) * U, 2.6);
    const gap: Fit = (th, t) => nose(th, t) + lips(th, t);
    const tHang = 0.15;
    const drop = (th: number) => (0.03 + 0.085 * Math.pow(near(th, FRONT, 1.15), 1.5)) * hs * (c.torn ? 1 - 0.8 * near(th, FRONT - 0.95, 0.7) : 1) + (c.ragged ? 0.014 * hs * noise1(th * 11 + 4) : 0);
    const q = new Vector3();
    const n = new Vector3();
    // below the jaw the cloth leaves the face and hangs in a point
    const place = (p: Vector3, th: number, t: number, extra = 0) => {
      if (t >= tHang) return;
      const k = (tHang - t) / tHang;
      head.surf(tHang, th, q, n);
      p.copy(q).addScaledVector(n, gap(th, tHang) + extra + 0.004 * hs * k);
      p.y -= drop(th) * k;
    };
    c.loft('main', 'head', { from: 0, to: top, theta: [FRONT - W, FRONT + W], offset: (_k, th, t) => gap(th, t), warp: (p, _k, th, t) => place(p, th, t), rows: 18, cols: 32, lipEnd: 0.004 });
    c.loft('trim', 'head', { from: (th) => top(th) - 0.04, to: top, theta: [FRONT - W, FRONT + W], offset: (_k, th, t) => gap(th, t) + 0.0013, rows: 2, cols: 32 });
    // ties round the back of the head, knotted
    const over = headTie(c, 'trim', tBand, FRONT + W - 0.05, FRONT + TAU - W + 0.05, 0.013);
    headKnot(c, 'trim', tBand, over(BACK, tBand), 0.11);
    // the hem, with a row of small coins
    const hem: Vector3[] = [];
    const M = 20;
    for (let i = 0; i <= M; i++) {
      const th = FRONT + lerp(-W, W, i / M);
      const p = new Vector3();
      place(p, th, 0, 0.0008);
      hem.push(p);
    }
    if (!c.ragged) {
      sweep(c.m('trim'), hem, 0.0022 * hs, hd, { cols: 4, caps: true });
      for (let i = 3; i <= M - 3; i += 2) {
        const nrm = new Vector3(hem[i].x, 0, hem[i].z - c.d.headZ).normalize();
        ball(c.m('beads'), facing(hem[i].clone().add(new Vector3(0, -0.0085 * hs, 0)).addScaledVector(nrm, 0.001), nrm, [0.0058 * hs, 0.0058 * hs, 0.0014 * hs]), hd, { rows: 3, cols: 8 });
      }
    }
    // folds running down from the nose and the cheeks
    const list: Stroke[] = [];
    for (const s of [1, -1]) list.push([tNose - 0.05, tHang + 0.03, FRONT + s * 0.2, FRONT + s * 0.34], [tNose - 0.02, tHang + 0.06, FRONT + s * 0.62, FRONT + s * 0.56], [tBand - 0.1, tHang + 0.1, FRONT + s * 1.08, FRONT + s * 0.98]);
    strokes(c, 'ink', 'head', (th, t) => gap(th, t) + 0.0007, list, { width: 0.0022 });
  },
});

registerPart({
  id: 'domino',
  slot: 'mask',
  ...filed('renaissance sail europe'),
  label: 'Domino mask',
  channels: {
    main: { label: 'Mask', color: '#1e1b26', kind: 'leather' },
    trim: { label: 'Edging', color: '#c9a94e', kind: 'metal' },
    ribbon: { label: 'Ribbon', color: '#5a1f28', kind: 'cloth' },
    gem: { label: 'Gem', color: '#b8323a', kind: 'glass' },
    ink: INK,
  },
  build(c) {
    const hs = c.d.hs;
    const head = c.t.head;
    const hd = c.rigid('Head');
    const f = faceInfo(c);
    const U = c.d.hh / 0.235;
    const tEye = head.tOf(f.eyeL.y);
    const de = FRONT - thetaAtX(c, tEye, f.eyeL.x);
    const W = Math.min(78 * DEG, de * 2.3);
    const gap = faceGap(c, 0.0042 * U, 1.7);
    const ang = (th: number) => Math.abs(angDiff(th, FRONT));
    // almond eye holes
    const hw = Math.max(0.2, de * 0.56);
    const H = 0.034;
    const hole = (th: number) => {
      const x = (ang(th) - de) / hw;
      return x * x < 1 ? H * Math.sqrt(1 - x * x) : 0;
    };
    // the outline: swept up to a point beyond each eye, notched over the nose, chipped when it has been through a fight
    const up = (th: number) => Math.pow(smoothstep(0.5 * W, W, ang(th)), 1.5);
    const top = (th: number) => tEye + 0.105 - 0.03 * up(th) - (c.torn ? 0.05 * near(th, FRONT + 0.5 * W, 0.16) : 0);
    const bottom = (th: number) => tEye - 0.082 + 0.05 * near(th, FRONT, 0.2) + 0.13 * up(th);
    const o = { theta: [FRONT - W, FRONT + W] as [number, number], offset: (_k: number, th: number, t: number) => gap(th, t), cols: 44, rows: 5, lipStart: 0.003, lipEnd: 0.003 };
    c.loft('main', 'head', { ...o, from: (th) => tEye + hole(th), to: top });
    c.loft('main', 'head', { ...o, from: bottom, to: (th) => tEye - hole(th) });
    const off: Fit = (th, t) => gap(th, t) + 0.0006;
    piping(c, 'trim', 'head', (k) => [top(FRONT + lerp(-W, W, k)), FRONT + lerp(-W, W, k)], off, 0.0017 * U, 30, 4);
    piping(c, 'trim', 'head', (k) => [bottom(FRONT + lerp(-W, W, k)), FRONT + lerp(-W, W, k)], off, 0.0017 * U, 30, 4);
    for (const s of [1, -1]) piping(c, 'trim', 'head', (k) => [tEye + H * Math.sin(TAU * k), FRONT + s * (de + hw * Math.cos(TAU * k))], off, 0.0014 * U, 20, 4);
    // a ribbon tied behind the head
    const tR = tEye + 0.045;
    const over = headTie(c, 'ribbon', tR, FRONT + W - 0.05, FRONT + TAU - W + 0.05, 0.016);
    headKnot(c, 'ribbon', tR, over(BACK, tR), c.ragged ? 0.05 : 0.09);
    // a jewel between the brows
    const g = onHead(c, tEye + 0.08, FRONT, 0);
    const gp = g.p.addScaledVector(g.n, gap(FRONT, tEye + 0.08) + 0.001);
    const upv = new Vector3(0, 1, 0);
    lathe(c.m('trim'), [[0, 0], [1.3, 0], [1.34, 0.5], [1.0, 0.85], [0, 0.6]], stand(gp, g.n, [0.0052 * U, 0.003 * U, 0.007 * U], upv), hd, { cols: 10 });
    if (!c.ragged) ball(c.m('gem'), stand(gp.clone().addScaledVector(g.n, 0.002 * U), g.n, [0.0046 * U, 0.004 * U, 0.0064 * U], upv), hd, { rows: 4, cols: 8 });
    if (c.torn) strokes(c, 'ink', 'head', (th, t) => gap(th, t) + 0.001, [[tEye + 0.1, tEye + 0.045, FRONT + 0.5 * W, FRONT + 0.42 * W], [tEye + 0.07, tEye + 0.05, FRONT + 0.46 * W, FRONT + 0.62 * W]], { width: 0.0016 });
    void hs;
  },
});

// ---- shoulders -------------------------------------------------------------------------

/** Gap for things worn on an arm over whatever sleeve is there, including the sleeves in this file. */
export function armGapH(c: Ctx, fore = false): number {
  let g = armGap(c, fore);
  const top = c.wears('top');
  if (!top) return g;
  const base = c.has('top', 'outer') ? LAYER.outer : LAYER.top;
  if (c.has('top', 'longsleeve')) g = Math.max(g, base + 0.007);
  if (!fore) {
    if (top.id === 'doublet') g = Math.max(g, base + 0.02);
    if (top.id === 'peasant') g = Math.max(g, LAYER.top + 0.008);
  } else if (top.id === 'kimono') g = Math.max(g, base + 0.014);
  return g;
}

const sideSkin = (side: Side, arm = 0.6): Skin => {
  const pre = side === 'L' ? 'Left' : 'Right';
  return mixSkin([(pre + 'Deltoid') as BoneName, arm], [(pre + 'Shoulder') as BoneName, 1 - arm]);
};

/** A strap across the chest and one across the back, joining a pair of shoulder pieces. */
function crossStraps(c: Ctx, channel: string, metal: string, y: number): void {
  const gap = topGap(c) + 0.003;
  for (const [a0, a1] of [[24, 156], [204, 336]]) {
    const pts: Pt[] = [];
    for (let i = 0; i <= 12; i++) pts.push(onTorso(c, lerp(a0, a1, i / 12) * DEG, y - 0.012 * Math.sin((Math.PI * i) / 12), gap));
    ribbon(c.m(channel), pts, 0.011, 0.0034, c.rigid('Chest'));
    if (a0 < 180) {
      const b = pts[8];
      wireBuckle(c.m(metal), b.p.clone().addScaledVector(b.n, 0.004), b.n, pts[9].p.clone().sub(pts[7].p).normalize(), 0.011, 0.014, c.rigid('Chest'), 0.002);
    }
  }
}

registerPart({
  id: 'pauldrons',
  slot: 'shoulders',
  ...filed('ancient | medieval renaissance europe'),
  label: 'Pauldrons',
  channels: {
    main: { label: 'Plate', color: '#8b9299', kind: 'metal' },
    trim: { label: 'Edges & rivets', color: '#a8873f', kind: 'metal' },
    strap: { label: 'Straps', color: '#3b2b1f', kind: 'leather' },
    ink: INK,
  },
  build(c) {
    const d = c.d;
    const arm = c.t.armL;
    const A = armGapH(c) + 0.012;
    const r = arm.ring(arm.m('shoulder')).r[2];
    const R = r + A + 0.014;
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      const mix = sideSkin(side);
      // the cop: a broad dome with a keel over the top and a rolled edge
      const m = xf([sgn * (d.shX + 0.004), d.shoulderY + 0.014, 0], [0, 0, -sgn * 0.3], [R * 1.2, R * 1.0, R * 1.3]);
      const dome = (q: Vector3) => {
        if (q.y < 0) q.y *= 0.35;
        q.y += 0.13 * Math.max(0, 1 - Math.abs(q.x) * 3.2) * Math.max(0, q.y);
      };
      ball(c.m('main'), m, mix, { rows: 10, cols: 18, warp: dome });
      const rim: Vector3[] = [];
      for (let i = 0; i < 20; i++) rim.push(new Vector3(Math.cos((i / 20) * TAU) * 1.01, 0.02, Math.sin((i / 20) * TAU) * 1.01).applyMatrix4(m));
      sweep(c.m('trim'), rim, 0.0048, mix, { closed: true, cols: 5 });
      for (const a of [-55, 0, 55]) {
        const q = new Vector3(sgn * 0.5, 0.62, Math.sin(a * DEG) * 0.72).normalize();
        const nrm = q.clone().applyAxisAngle(new Vector3(0, 0, 1), -sgn * 0.3);
        dome(q);
        stud(c.m('trim'), q.applyMatrix4(m), nrm, 0.0055, mix, 0.0035);
      }
      // lames down the upper arm, each under the last; a torn set has lost the lower ones on one side
      const count = c.torn && sgn < 0 ? 1 : 3;
      for (let i = 0; i < count; i++) {
        const f0 = 0.026 + 0.04 * i;
        const base = A + 0.008 - 0.0035 * i;
        const th: [number, number] = [-52 * DEG, 232 * DEG];
        c.loft('main', tube, { from: arm.m('shoulder', f0), to: arm.m('shoulder', f0 + 0.062), theta: th, steps: 4, cols: 16, lipStart: 0.006, lipEnd: 0.007, offset: (k) => base + 0.008 * k * k });
        c.loft('trim', tube, { from: arm.m('shoulder', f0 + 0.052), to: arm.m('shoulder', f0 + 0.063), theta: th, steps: 2, cols: 16, offset: (k) => base + 0.008 * Math.pow(lerp(0.84, 1, k), 2) + 0.002 });
        rivets(c, 'trim', tube, arm.m('shoulder', f0 + 0.03), [20 * DEG, 160 * DEG], base + 0.004, 0.004);
      }
      // a strap round the arm holds the lowest lame
      if (count > 1) strap(c, 'strap', tube, arm.m('shoulder', 0.115), arm.m('shoulder', 0.133), A - 0.006, 0.003);
      if (c.ragged) strokes(c, 'ink', tube, A + 0.016, [[arm.m('shoulder', 0.035), arm.m('shoulder', 0.07), 60 * DEG, 100 * DEG], [arm.m('shoulder', 0.04), arm.m('shoulder', 0.065), 80 * DEG, 125 * DEG]], { width: 0.002 });
    });
    crossStraps(c, 'strap', 'trim', d.shoulderY - 0.05);
  },
});

registerPart({
  id: 'mantle',
  slot: 'shoulders',
  ...filed('prehistoric ancient | medieval norse steppe'),
  label: 'Fur mantle',
  channels: {
    fur: { label: 'Fur', color: '#6b5a48', kind: 'fur' },
    hide: { label: 'Hide & cord', color: '#3a2a1e', kind: 'leather' },
    clasp: { label: 'Clasp', color: '#b5ad98', kind: 'metal' },
    claw: { label: 'Claws', color: '#e0d6bd', kind: 'plastic' },
  },
  build(c) {
    const d = c.d;
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    // a pelt laid round the neck, deep over the chest and the shoulder blades and out over the point of each shoulder,
    // in one piece (a torn one has lost what lay over the right)
    const gap = topGap(c) + 0.007, dr = drape(c, gap, Math.max(gap, armGapH(c) + 0.005), 0.098);
    const shag = c.ragged ? 0.02 : 0.012;
    const reach = (phi: number) => {
      const side = Math.abs(Math.cos(phi));
      return 0.19 + 0.012 * side + 0.022 * near(phi, FRONT, 0.8) + 0.01 * near(phi, BACK, 1) + shag * noise1(phi * 13 + 1) - (c.torn ? 0.085 * near(phi, Math.PI + 0.25, 0.75) : 0);
    };
    const pile = (phi: number, k: number) => (0.017 + 0.007 * noise1(phi * 8 + k * 5)) * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, k * 0.86 + 0.1))), 0.5);
    drapeSheet(c, 'fur', dr, () => 0, reach, pile, { rows: 13, cols: 72, lip: 0.012 });
    drapeSheet(c, 'hide', dr, (phi) => reach(phi) - 0.03, (phi) => reach(phi) + 0.006, () => 0.001, { rows: 2, cols: 72, lip: 0 });
    // clasped at the throat with a ring, two cord ends and a claw on each
    const at = { p: dr.at(FRONT, reach(FRONT) - 0.034, 0.013, new Vector3()), n: dr.normal(FRONT, reach(FRONT) - 0.034, new Vector3()) };
    const ch = c.rigid('Chest');
    const ring: Vector3[] = [];
    const fm = facing(at.p, at.n, 1);
    for (let i = 0; i < 12; i++) ring.push(new Vector3(Math.cos((i / 12) * TAU) * 0.017, Math.sin((i / 12) * TAU) * 0.017, 0).applyMatrix4(fm));
    sweep(c.m('clasp'), ring, 0.0042, ch, { closed: true, cols: 5 });
    sweep(c.m('clasp'), [new Vector3(-0.02, 0.004, 0.002).applyMatrix4(fm), new Vector3(0.022, -0.004, 0.006).applyMatrix4(fm)], 0.0028, ch, { caps: true, cols: 4 });
    [[-1, 0.075], [1, 0.055]].forEach(([s, len], i) => {
      if (c.ragged && i === 1) return;
      const a = at.p.clone().add(new Vector3(s * 0.012, -0.014, 0));
      const b = a.clone().add(new Vector3(s * 0.018, -len, 0.004));
      sweep(c.m('hide'), [a, a.clone().lerp(b, 0.5).add(new Vector3(0, 0, 0.005)), b], 0.0026, ch, { cols: 4 });
      sweep(c.m('claw'), [b.clone().add(new Vector3(0, 0.004, 0)), b.clone().add(new Vector3(s * 0.004, -0.014, 0.002)), b.clone().add(new Vector3(s * 0.012, -0.028, -0.002))], (f) => 0.005 * (1 - 0.85 * f), ch, { caps: true, cols: 6 });
    });
  },
});

registerPart({
  id: 'epaulettes',
  slot: 'shoulders',
  ...filed('sail steam europe'),
  label: 'Epaulettes',
  channels: {
    main: { label: 'Lace', color: '#c9a94e', kind: 'metal' },
    board: { label: 'Strap', color: '#7a1f2a', kind: 'cloth' },
    fringe: { label: 'Fringe', color: '#d9bf62', kind: 'cloth' },
    button: { label: 'Buttons', color: '#e0cf8a', kind: 'metal' },
  },
  build(c) {
    const arm = c.t.armL;
    const AL = arm.length;
    const g = armGapH(c) + 0.002;
    const UP = 90 * DEG;
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      const t0 = arm.m('shoulder', -0.055);
      const tE = arm.m('shoulder', 0.006);
      const hw = 0.4;
      // the strap lies along the top of the shoulder, buttoned by the collar
      patch(c, 'board', tube, t0, tE, UP - hw, UP + hw, g, 0.0042, 4);
      const b = on(tube, t0 + 0.013 / AL, UP, g + 0.0045);
      stud(c.m('button'), b.p, b.n, 0.0065, skinAt(tube, t0), 0.004);
      // a torn one has lost everything but the strap
      if (c.torn && sgn < 0) return;
      patch(c, 'main', tube, t0 + 0.026 / AL, tE, UP - hw * 0.5, UP + hw * 0.5, g + 0.0042, 0.0022, 3);
      // the crescent at the point of the shoulder, with a rolled edge and the fringe hanging from it
      const w = 0.86;
      patch(c, 'main', tube, tE - 0.014 / AL, tE + 0.03 / AL, UP - w, UP + w, g + 0.002, 0.0085, 5);
      const edge = (f: number): [number, number] => [tE + (0.031 - 0.03 * Math.pow(Math.abs(2 * f - 1), 4)) / AL, UP + lerp(-w - 0.03, w + 0.03, f)];
      piping(c, 'main', tube, edge, g + 0.0075, 0.0056, 12, 6);
      const n = 12;
      for (let j = 0; j < n; j++) {
        if (c.ragged && (j === 2 || j === 7 || j === 8)) continue;
        const [ts, th] = edge((j + 0.5) / n);
        const len = (0.04 + 0.005 * Math.cos(j * 2.4)) / AL;
        piping(c, 'fringe', tube, (f) => [ts + 0.004 / AL + len * f, th + 0.16 * (th - UP) * f], g + 0.004, (f) => 0.0044 * (1 - 0.2 * f), 3, 5);
      }
      void sgn;
    });
  },
});

// ---- hip -------------------------------------------------------------------------------

/** Where hip gear hangs from: the belt that is worn or, failing that, a narrow strap of its own slung towards `dropAt`. */
export function hipHang(c: Ctx, channel: string, dropAt: number, drop = 0.03): BeltAt {
  const y = c.d.hipY + 0.072;
  if (!c.has('belt')) return belt(c, channel, { y, width: 0.024, drop, dropAt, thick: 0.004 });
  const torso = c.t.torso;
  const gap = waistGap(c);
  return (th, lift = 0, dy = 0) => {
    const t = torso.tOf(y + dy);
    return on(torso, t, th, gap(th, t) + 0.015 + lift);
  };
}

/** A point hanging `dy` below the belt line: on the hip, and clear of a coat or tunic skirt if one is worn. */
export function hung(c: Ctx, at: BeltAt, th: number, dy: number, lift = 0): Pt {
  const skirted = c.has('top', 'skirted') ? 0.02 * smoothstep(0, -0.08, dy) : 0;
  // the hips stop a little way down: below that it hangs straight, off whichever is wider, belt line or hip
  const a = at(th, lift, 0);
  const b = at(th, lift, Math.max(dy, -0.055));
  const base = hyp(b.p.x, b.p.z) > hyp(a.p.x, a.p.z) ? b : a;
  const n = a.n.clone().setY(0).normalize();
  return { p: new Vector3(base.p.x, a.p.y + dy, base.p.z).addScaledVector(n, Math.max(skirted, offSkirts(c, th, a.p.y + dy - 0.03) - hyp(base.p.x, base.p.z))), n };
}

/** What hangs down over a skirt lies on it as it flares: a point moved straight out until it stands `off` clear of every skirt worn. */
export function overSkirts(c: Ctx, p: Vector3, off: number): Vector3 {
  const r = hyp(p.x, p.z), need = offSkirts(c, Math.atan2(p.z, p.x), p.y);
  if (need && need + off > r) (p.x *= (need + off) / r), (p.z *= (need + off) / r);
  return p;
}

/** How far from the middle of the body the skirts worn stand out at a height, a finger's breadth of their folds left out; 0 without one. */
function offSkirts(c: Ctx, th: number, y: number): number {
  const torso = c.t.torso, hips = torso.sOf(torso.m('hips'));
  let r = 0;
  for (const { shape: o } of c.skirts) {
    if (y > o.top || y < o.hem - 0.02) continue;
    const below = smoothstep(o.top, o.hem, y), q = torso.pos(Math.max(torso.tOf(y), torso.m('hips')), th, new Vector3()), fold = 0.7 * (o.pleats ? o.pleatDepth ?? 0.012 : 0) * below + 0.002;
    // (the cloth where it really is, held off the thighs and the seat: the line of the hips alone runs under it halfway down)
    const cloth = onSkirt(c, { ...o, pleats: 0 }, th, y).p;
    r = Math.max(r, hyp(q.x, q.z) * (1 + o.flare * below + 0.12 * Math.max(0, hips - y)) + o.offset + fold, hyp(cloth.x, cloth.z) + fold);
  }
  return r;
}

/** A loop of strap over the belt: what a scabbard, a pouch or a flask actually hangs from. Returns its lower end. */
export function hanger(c: Ctx, channel: string, at: BeltAt, th: number, halfW = 0.009): Pt {
  const a = at(th, 0.0015, 0.02);
  const b = at(th, 0.0045, 0);
  const d = at(th, 0.0015, -0.022);
  const across = new Vector3().crossVectors(Y, b.n).normalize();
  sweep(c.m(channel), [a.p, b.p, d.p], () => [halfW, 0.0022], hipSkin(c, b.p), { cols: 4, caps: true, up: across });
  return d;
}

/** A strap from one point to another, sagging a little. */
export function dropStrap(c: Ctx, channel: string, a: Vector3, b: Vector3, out: Vector3, skin: Skin | ((p: Vector3, f: number) => Skin), halfW = 0.007): void {
  const across = new Vector3().crossVectors(b.clone().sub(a), out).normalize();
  sweep(c.m(channel), [a, a.clone().lerp(b, 0.5).addScaledVector(out, 0.004), b], () => [halfW, 0.002], skin, { cols: 4, up: across });
}

interface SheathOpts {
  /** Mouth of the sheath, direction it points, its length and half-width. */
  top: Vector3;
  dir: Vector3;
  out: Vector3;
  len: number;
  w: number;
  /** Grip length and half-length of the guard. */
  grip: number;
  guard: number;
  skin: Skin;
  /** Leave the blade out (an empty sheath) or the tip fitting off. */
  empty?: boolean;
  noChape?: boolean;
  /** The carry point this sheath is, on the bone it hangs from: the blade is then the thing kept there. */
  keep?: CarryId;
  bone?: BoneName;
  /** It is the left hand's: the blade faces the other way in it. */
  left?: boolean;
}

/** A blade in its sheath: leather with a metal mouth, band and tip, and the hilt standing out of it. Returns points for hanging it. */
export function sheathed(c: Ctx, sheath: string, metal: string, grip: string, o: SheathOpts): { mouth: Vector3; band: Vector3; wide: Vector3 } {
  const { top, dir, len, w, skin } = o;
  // the flat of the blade lies against the body
  const wide = new Vector3().crossVectors(dir, o.out).normalize();
  const P = (d: number, lift = 0) => top.clone().addScaledVector(dir, d).addScaledVector(o.out, lift);
  const th = w * 0.42;
  // with the blade out the mouth is open: the leather starts a little way down, and its end is the floor one looks in at
  const open = o.empty || (!!o.keep && !c.home(o.keep));
  const deep = open ? len * 0.06 : 0;
  sweep(c.m(sheath), [P(deep), P(len * 0.5), P(len)], (f) => [w * (1 - 0.5 * f), th * (1 - 0.3 * f)], skin, { caps: true, cols: 8, up: wide });
  if (open) {
    // the collar, turned over its rim and down the inside
    const flat = o.out.clone().addScaledVector(dir, -o.out.dot(dir)).normalize();
    const M = new Matrix4().makeBasis(wide.clone().multiplyScalar(-w * 1.12), dir.clone().negate(), flat.multiplyScalar(th * 1.25)).setPosition(P(0));
    lathe(c.m(metal), [[1, -len * 0.07], [1, 0.002], [0.94, 0.0045], [0.87, 0.002], [0.85, -deep]], M, skin, { cols: 8 });
  } else sweep(c.m(metal), [P(-0.002), P(len * 0.07)], () => [w * 1.12, th * 1.25], skin, { caps: true, cols: 8, up: wide });
  const bandAt = len * 0.3;
  sweep(c.m(metal), [P(bandAt - 0.009), P(bandAt + 0.009)], () => [w * 0.94, th * 1.2], skin, { caps: true, cols: 8, up: wide });
  if (!o.noChape) sweep(c.m(metal), [P(len * 0.88), P(len * 0.96), P(len + 0.012)], (f) => [w * (0.62 - 0.4 * f), th * (0.85 - 0.3 * f)], skin, { caps: true, cols: 8, up: wide });
  const hilt = () => {
    const g = P(-0.012);
    sweep(c.m(metal), [g.clone().addScaledVector(wide, -o.guard), g, g.clone().addScaledVector(wide, o.guard)], (f) => [th * 0.9, th * (0.75 + 0.5 * Math.abs(2 * f - 1))], skin, { caps: true, cols: 6, up: dir });
    sweep(c.m(grip), [P(-0.018), P(-0.018 - o.grip * 0.5), P(-0.018 - o.grip)], (f) => w * (0.44 + 0.08 * Math.sin(Math.PI * f)), skin, { cols: 8 });
    const pm = P(-0.018 - o.grip - w * 0.45);
    ball(c.m(metal), new Matrix4().makeScale(w * 0.72, w * 0.72, w * 0.72).setPosition(pm), skin, { rows: 5, cols: 8 });
    // the blade is only ever seen out of its sheath: a diamond section, slim enough to go back in
    const taper = [1, 0.86, 0.66, 0.08];
    if (c.alone) sweep(c.m(metal), [P(-0.008), P(len * 0.45), P(len * 0.82), P(len * 0.95)], (f) => [w * 0.76 * taper[Math.round(f * 3)], th * (0.34 - 0.14 * f)], skin, { caps: true, cols: 4, up: wide });
  };
  if (o.keep) c.keep(o.keep, { bone: o.bone ?? 'Hips', at: P(-0.018 - o.grip / 2), y: dir, z: o.left ? wide.clone().negate() : wide, pull: [0, -len, 0] }, o.empty ? null : hilt);
  else if (!o.empty) hilt();
  return { mouth: P(len * 0.035, th), band: P(bandAt, th), wide };
}

registerPart({
  id: 'scabbard',
  slot: 'hip',
  ...filed('ancient medieval-steam'),
  label: 'Sword & scabbard',
  keeps: { hipL: 'sword' },
  channels: {
    strap: { label: 'Belt & hangers', color: '#3b2b1f', kind: 'leather' },
    scabbard: { label: 'Scabbard', color: '#5a2e22', kind: 'leather' },
    metal: { label: 'Fittings & hilt', color: '#b5ad98', kind: 'metal' },
    grip: { label: 'Grip', color: '#241c18', kind: 'leather' },
  },
  build(c) {
    const at = hipHang(c, 'strap', 0, 0.04);
    const s = clamp(c.d.hipY / 0.93, 0.78, 1.25);
    // forward of the left hip, where the other hand reaches the hilt and the arm on this side hangs clear of it, and raked back so the point clears the heel
    const top = hung(c, at, 20 * DEG, -0.06, 0.024);
    const dir = new Vector3(0.1, -0.84, -0.53).normalize();
    const out = new Vector3(1, 0.05, 0.1).normalize();
    // all of it on the bone a hand tilts it by, as the sword's carry point is: it hangs with the hips, and a scabbard that swung with the thigh would leave its sword behind
    const sk = c.rigid('LeftHipGear');
    const h = sheathed(c, 'scabbard', 'metal', 'grip', { top: top.p, dir, out, len: 0.6 * s, w: 0.026, grip: 0.1, guard: 0.075, skin: sk, empty: c.torn, noChape: c.ragged, keep: 'hipL', bone: 'LeftHipGear' });
    // two hangers from the belt, one to the mouth and one to the band
    const a = hanger(c, 'strap', at, 40 * DEG);
    const b = hanger(c, 'strap', at, -14 * DEG);
    const hips = c.rigid('Hips');
    dropStrap(c, 'strap', a.p, h.mouth, out, (_p, f) => (f < 0.5 ? hips : sk));
    if (!c.torn) dropStrap(c, 'strap', b.p, h.band, out, (_p, f) => (f < 0.5 ? hips : sk));
    else {
      // the back hanger has snapped
      const e = b.p.clone().add(new Vector3(0.004, -0.07, -0.01));
      dropStrap(c, 'strap', b.p, e, b.n, hips);
    }
  },
});

registerPart({
  id: 'dagger',
  slot: 'hip',
  ...filed('ancient medieval-sail'),
  label: 'Dagger',
  keeps: { hipR: 'dagger' },
  channels: {
    strap: { label: 'Belt & frog', color: '#3b2b1f', kind: 'leather' },
    sheath: { label: 'Sheath', color: '#4a3524', kind: 'leather' },
    metal: { label: 'Fittings & hilt', color: '#b08d45', kind: 'metal' },
    grip: { label: 'Grip', color: '#1f1a17', kind: 'leather' },
  },
  build(c) {
    const right = Math.PI;
    const at = hipHang(c, 'strap', right, 0.02);
    // on the right hip, handle forward
    const th = right - 52 * DEG;
    const top = hung(c, at, th, -0.03, 0.016);
    const dir = new Vector3(-0.08, -0.9, -0.42).normalize();
    const out = top.n.clone().setY(0).normalize();
    const sk = c.rigid('Hips');
    const h = sheathed(c, 'sheath', 'metal', 'grip', { top: top.p, dir, out, len: 0.23, w: 0.019, grip: 0.075, guard: 0.04, skin: sk, empty: c.torn, noChape: c.ragged, keep: 'hipR' });
    const a = hanger(c, 'strap', at, th + 0.02, 0.012);
    dropStrap(c, 'strap', a.p, h.mouth, out, sk, 0.011);
    // a frog round the sheath
    sweep(c.m('strap'), [h.band.clone().addScaledVector(h.wide, -0.017), h.band.clone().addScaledVector(out, 0.003), h.band.clone().addScaledVector(h.wide, 0.017)], () => [0.009, 0.002], sk, { cols: 4, up: dir });
  },
});

registerPart({
  id: 'daggers',
  slot: 'hip',
  ...filed('ancient medieval-sail fantasy'),
  label: 'Two daggers',
  keeps: { hipL: 'dagger', hipR: 'dagger' },
  channels: {
    strap: { label: 'Belt & frogs', color: '#33261c', kind: 'leather' },
    sheath: { label: 'Sheaths', color: '#4a2a26', kind: 'leather' },
    metal: { label: 'Fittings & hilts', color: '#a9adb2', kind: 'metal' },
    grip: { label: 'Grips', color: '#1f1a17', kind: 'leather' },
  },
  build(c) {
    const at = hipHang(c, 'strap', Math.PI / 2, 0.012), sk = c.rigid('Hips');
    // one to a hip, each hung for the hand of its own side as the single one is
    for (const s of [-1, 1]) {
      const right = s < 0, turn = (deg: number) => (right ? Math.PI - deg * DEG : deg * DEG), th = turn(52);
      const top = hung(c, at, th, -0.03, 0.016), dir = new Vector3(0.08 * s, -0.9, -0.42).normalize(), out = top.n.clone().setY(0).normalize();
      // (a torn pair has lost the one of the left hand)
      const h = sheathed(c, 'sheath', 'metal', 'grip', { top: top.p, dir, out, len: 0.23, w: 0.019, grip: 0.075, guard: 0.04, skin: sk, empty: c.torn && !right, noChape: c.ragged && right, keep: right ? 'hipR' : 'hipL', left: !right });
      const a = hanger(c, 'strap', at, th - 0.02 * s, 0.012);
      dropStrap(c, 'strap', a.p, h.mouth, out, sk, 0.011);
      sweep(c.m('strap'), [h.band.clone().addScaledVector(h.wide, -0.017), h.band.clone().addScaledVector(out, 0.003), h.band.clone().addScaledVector(h.wide, 0.017)], () => [0.009, 0.002], sk, { cols: 4, up: dir });
    }
  },
});

/** A steel ring that stands out of a leather frog and is open to the outside: what a haft hangs in by its head, or by its grip. */
function openRing(c: Ctx, channel: string, at: Vector3, side: Vector3, out: Vector3, r: number, skin: Skin): void {
  const ring: Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = (0.31 + (i / 10) * 0.88) * TAU;
    ring.push(at.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(out, Math.sin(a) * r * 1.15));
  }
  sweep(c.m(channel), ring, 0.0026, skin, { cols: 5, caps: true });
}
/** How big a hand's things are made for this body (`drawProp`). */
const handed = (c: Ctx): number => c.d.handLen / (0.172 * 1.27);

registerPart({
  id: 'hatchet',
  slot: 'hip',
  ...filed('ancient medieval-sail wasteland'),
  label: 'Axe in a belt ring',
  keeps: { hipR: 'axe' },
  channels: {
    strap: { label: 'Belt & frog', color: '#3b2b1f', kind: 'leather' },
    ring: { label: 'Ring', color: '#8f9296', kind: 'metal' },
    handle: { label: 'Haft', color: '#8a6238', kind: 'plastic' },
    head: { label: 'Head', color: '#565b61', kind: 'metal' },
    edge: { label: 'Edge', color: '#c9d0d4', kind: 'metal' },
  },
  build(c) {
    const at = hipHang(c, 'strap', Math.PI, 0.02), th = 222 * DEG, held = c.rigid('Hips'), sk = c.rigid('RightHipGear');
    // behind the hip, where a swinging arm passes clear of it: a frog on the belt with a ring standing out of it, the axe in it by its head
    const a = hanger(c, 'strap', at, th, 0.017), out = a.n.clone().setY(0).normalize(), side = new Vector3().crossVectors(Y, out);
    const top = hung(c, at, th, -0.032, 0.03).p;
    const lug = top.clone().addScaledVector(out, -0.017);
    dropStrap(c, 'strap', a.p, lug, out, held, 0.017);
    openRing(c, 'ring', top, side, out, 0.0165, held);
    if (c.torn) return void c.keep('hipR', { bone: 'RightHipGear', at: top.clone().add(new Vector3(0, -0.187, 0)), y: Y, z: side.clone().multiplyScalar(side.z > 0 ? 1 : -1), pull: [0, 0.012, 0] }, null);
    // it hangs plumb but for what the hip under it pushes it out; its edge to the front, as a fist that lies on it from outside has it
    const lean = Math.max(0, Math.atan2(hung(c, at, th, -0.2, 0.016).p.sub(top).dot(out), 0.154)), up = new Vector3(0, Math.cos(lean), 0).addScaledVector(out, -Math.sin(lean));
    const z = side.clone().multiplyScalar(side.z > 0 ? 1 : -1), off = new Vector3().crossVectors(up, z).dot(out) > 0 ? 1 : -1;
    // taken some way up its haft, which is as low as a short arm gets
    const choke = 0.13;
    c.keep('hipR', { bone: 'RightHipGear', at: top.clone().addScaledVector(up, choke - 0.272), y: up, z, pull: [0.05 * off, 0.02, 0] }, (m) =>
      drawProp('hatchet', m.clone().multiply(new Matrix4().makeTranslation(0, -choke, 0)), sk, (ch) => c.m(ch), { hand: handed(c), worn: c.ragged ? 2 : 1 }));
  },
});

registerPart({
  id: 'mace',
  slot: 'hip',
  ...filed('ancient medieval renaissance'),
  label: 'Mace at the hip',
  keeps: { hipL: 'mace' },
  channels: {
    strap: { label: 'Belt & hanger', color: '#3b2b1f', kind: 'leather' },
    ring: { label: 'Ring', color: '#9a9da3', kind: 'metal' },
    handle: { label: 'Haft', color: '#5e4027', kind: 'plastic' },
    head: { label: 'Head', color: '#565b61', kind: 'metal' },
    trim: { label: 'Bands', color: '#9aa1a6', kind: 'metal' },
    grip: { label: 'Grip', color: '#3f2c20', kind: 'leather' },
  },
  build(c) {
    const at = hipHang(c, 'strap', 0, 0.03), th = 22 * DEG, hips = c.rigid('Hips'), sk = c.rigid('LeftHipGear');
    // head down at the left hip, where a sword would be and drawn as one: its grip stands in a ring that is open to the outside
    const top = hung(c, at, th, -0.06, 0.034), dir = new Vector3(0.13, -0.9, -0.4).normalize(), out = new Vector3(1, 0.05, 0.1).normalize();
    // (and further out over a hip that is wider below)
    let wider = 0;
    for (const down of [0.1, 0.18, 0.28]) {
      const p = top.p.clone().addScaledVector(dir, down), a = Math.atan2(p.z, p.x), q = hung(c, at, a, p.y - at(a, 0, 0).p.y, 0.02).p;
      wider = Math.max(wider, (hyp(q.x, q.z) - hyp(p.x, p.z)) / down);
    }
    dir.setX(dir.x + wider).normalize();
    const wide = new Vector3().crossVectors(dir, out).normalize(), flat = new Vector3().crossVectors(wide, dir).normalize();
    openRing(c, 'ring', top.p, wide, flat, 0.0185, sk);
    for (const [deg, k] of [[40, -1], [4, 1]] as const) {
      const a = hanger(c, 'strap', at, deg * DEG);
      dropStrap(c, 'strap', a.p, top.p.clone().addScaledVector(wide, 0.0185 * k * (wide.z > 0 ? -1 : 1)).addScaledVector(flat, -0.006), out, (_p, f) => (f < 0.5 ? hips : sk));
    }
    c.keep('hipL', { bone: 'LeftHipGear', at: top.p.clone().addScaledVector(dir, -0.082), y: dir, z: wide, pull: [0.05 * Math.sign(new Vector3().crossVectors(dir, wide).dot(out)), -0.05, 0] }, c.torn ? null : (m) =>
      drawProp('mace', m, sk, (ch) => c.m(ch), { hand: handed(c), worn: c.ragged ? 2 : 1 }));
  },
});

registerPart({
  id: 'pouches',
  slot: 'hip',
  ...filed('prehistoric medieval-steam wasteland'),
  keeps: { pouchR: ITEM },
  label: 'Purse & satchel',
  channels: {
    strap: { label: 'Belt & loops', color: '#3b2b1f', kind: 'leather' },
    pouch: { label: 'Satchel', color: '#6b5335', kind: 'leather' },
    flap: { label: 'Flap', color: '#4a3524', kind: 'leather' },
    purse: { label: 'Coin purse', color: '#7a2f2a', kind: 'cloth' },
    metal: { label: 'Clasp & coins', color: '#c9b37a', kind: 'metal' },
    cord: { label: 'Drawstring', color: '#d9c7a0', kind: 'cloth' },
  },
  build(c) {
    const right = Math.PI;
    const at = hipHang(c, 'strap', right, 0.025);
    // a satchel behind the right hip
    const ts = right + 22 * DEG;
    for (const da of [-0.11, 0.11]) hanger(c, 'strap', at, ts + da, 0.008);
    const a = hung(c, at, ts, -0.062, 0.002);
    pouch(c, 'pouch', 'flap', 'metal', a, Y, 0.092, 0.096, 0.036, hipSkin(c, a.p));
    beltPouch(c, a, 0.096, 0.036);
    // and a purse on its drawstring in front of it: gone, when a cutpurse has been by
    const tp = right - 58 * DEG;
    const hook = hanger(c, 'strap', at, tp, 0.006);
    const hips = c.rigid('RightBelt'), cord = belted(c, 'RightBelt', hook.p.y);
    const p = hung(c, at, tp, -0.105, 0.022);
    const neck = p.p.clone().add(new Vector3(0, 0.03, 0));
    for (const s of [1, -1]) {
      const from = hook.p.clone().add(new Vector3(0, 0.006, 0)).addScaledVector(hook.n, 0.002);
      const to = c.torn ? from.clone().add(new Vector3(s * 0.006, -0.03 - 0.012 * s, 0.004)) : neck.clone().add(new Vector3(s * 0.006, 0, 0));
      sweep(c.m('cord'), [from, from.clone().lerp(to, 0.5).addScaledVector(hook.n, 0.003 * s), to], 0.0018, cord, { cols: 4, caps: true });
    }
    if (c.torn) return;
    ball(c.m('purse'), new Matrix4().makeScale(0.03, 0.034, 0.027).setPosition(p.p), hips, {
      rows: 7,
      cols: 12,
      warp: (q) => {
        // drawn in at the neck, heavy at the bottom
        const k = smoothstep(0.2, 1, q.y);
        q.x *= 1 - 0.62 * k + 0.05 * Math.cos(Math.atan2(q.z, q.x) * 6) * k;
        q.z *= 1 - 0.62 * k;
        if (q.y < 0) q.y *= 0.9;
      },
    });
    // the gathered top above the drawstring
    lathe(c.m('purse'), [[0.0105, 0], [0.017, 0.012], [0.014, 0.013], [0.007, 0.002]], new Matrix4().makeTranslation(neck.x, neck.y, neck.z), hips, { cols: 10 });
    lathe(c.m('cord'), [[0.011, -0.003], [0.0135, -0.001], [0.011, 0.002]], new Matrix4().makeTranslation(neck.x, neck.y, neck.z), hips, { cols: 10 });
    if (!c.ragged) {
      // one coin has worked its way out
      const q = p.p.clone().add(new Vector3(-0.012, -0.03, 0.004)).addScaledVector(p.n, 0.012);
      ball(c.m('metal'), facing(q, p.n, [0.0085, 0.0085, 0.0016]), hips, { rows: 3, cols: 10 });
    }
  },
});

registerPart({
  id: 'sporran',
  slot: 'hip',
  ...filed('medieval-machine europe'),
  keeps: { pouchR: ITEM },
  label: 'Sporran',
  about: 'A pouch worn in front below the belt, where a kilt has no pocket: stiff leather under a rounded flap with a stud, hung on two short straps, three tassels down its face (one gone from a ragged one, all from a torn). With the kilt, or over any skirt or tunic that lacks a pocket.',
  walks: ['guard', 'traveller', 'townsfolk', 'gentry', 'performer'],
  channels: {
    strap: { label: 'Belt & straps', color: '#3b2b1f', kind: 'leather' },
    pouch: { label: 'Pouch', color: '#5a4230', kind: 'leather' },
    flap: { label: 'Flap', color: '#3f2c20', kind: 'leather' },
    metal: { label: 'Stud & tassel caps', color: '#c2c6cc', kind: 'metal' },
    tassel: { label: 'Tassels', color: '#d8d2c4', kind: 'fur' },
  },
  build(c) {
    const at = hipHang(c, 'strap', FRONT, 0.03);
    for (const da of [-0.14, 0.14]) hanger(c, 'strap', at, FRONT + da, 0.007);
    const a = hung(c, at, FRONT, -0.105, 0.004);
    // it hangs in front of the body, and lies in the lap of who sits
    const sk = c.rigid('BeltFront');
    pouch(c, 'pouch', 'flap', 'metal', a, Y, 0.12, 0.11, 0.04, sk);
    // on the middle of the body, and the right hand's to go to
    beltPouch(c, a, 0.11, 0.04, { side: 'R' });
    if (c.torn) return;
    for (const s of c.ragged ? [-1, 0] : [-1, 0, 1]) {
      const p = a.p.clone().add(new Vector3(s * 0.03, -0.026 - (s ? 0 : 0.008), 0)).addScaledVector(a.n, 0.043);
      ball(c.m('metal'), new Matrix4().makeScale(0.0075, 0.0075, 0.0075).setPosition(p.x, p.y + 0.02, p.z), sk, { rows: 4, cols: 8 });
      ball(c.m('tassel'), new Matrix4().makeScale(0.0085, 0.022, 0.0085).setPosition(p), sk, { rows: 5, cols: 8 });
    }
  },
});

/** Bottle outlines, as [radius, height] from the bottom up to the lip; the last entry is where the cork sits. */
const FLASKS: [number, number][][] = [
  [[0, -0.026], [0.017, -0.024], [0.025, -0.01], [0.024, 0.005], [0.013, 0.019], [0.0085, 0.025], [0.0085, 0.039], [0.011, 0.041], [0.011, 0.044]],
  [[0, -0.027], [0.022, -0.027], [0.0245, -0.021], [0.0095, 0.019], [0.008, 0.038], [0.0105, 0.04], [0.0105, 0.043]],
  [[0, -0.03], [0.0115, -0.028], [0.0135, -0.02], [0.0135, 0.028], [0.015, 0.03], [0.015, 0.033]],
].map((p) => p.map(([r, y]) => [r * 1.22, y * 1.22] as [number, number]));

registerPart({
  id: 'potions',
  slot: 'hip',
  ...filed('medieval renaissance fantasy'),
  label: 'Potion flasks',
  keeps: { hipL: 'flask' },
  channels: {
    strap: { label: 'Belt & loops', color: '#3b2b1f', kind: 'leather' },
    glass: { label: 'Glass', color: '#d6e6e2', kind: 'glass', opacity: 0.38 },
    red: { label: 'First potion', color: '#e0352b', kind: 'glow' },
    green: { label: 'Second potion', color: '#58c24a', kind: 'glow' },
    blue: { label: 'Third potion', color: '#4a8fe8', kind: 'glow' },
    cork: { label: 'Corks', color: '#b08a5a', kind: 'plastic' },
  },
  build(c) {
    const at = hipHang(c, 'strap', 50 * DEG, 0.03);
    // the first of them is the hindmost, which a hand that hangs is nearest to: that one is taken, and is on the bone a hand finds things on, beside the thigh. The others are before it and lie on the lap of one who sits
    const belt = c.rigid('Hips');
    const liquids = ['red', 'green', 'blue'];
    [26, 50, 74].forEach((deg, i) => {
      const th = deg * DEG, hips = c.rigid(i ? 'LeftBelt' : 'LeftHipGear');
      const prof = FLASKS[i];
      const lip = prof[prof.length - 1];
      const hook = hanger(c, 'strap', at, th, 0.006);
      const p = hung(c, at, th, -0.03 - lip[1] - 0.012, 0.03).p;
      const m = new Matrix4().makeTranslation(p.x, p.y, p.z);
      const neckY = prof[prof.length - 3][1] + 0.004;
      const neckR = prof[prof.length - 3][0];
      // the loop round the neck of the flask, and its strap up to the belt
      lathe(c.m('strap'), [[neckR + 0.0008, neckY], [neckR + 0.0038, neckY], [neckR + 0.0038, neckY + 0.008], [neckR + 0.0008, neckY + 0.008]], m, hips, { cols: 10 });
      const out = hook.n.clone().setY(0).normalize();
      dropStrap(c, 'strap', hook.p, p.clone().add(new Vector3(0, neckY + 0.004, 0)).addScaledVector(out, -neckR - 0.002), out, i ? belted(c, 'LeftBelt', hook.p.y) : (_p, f) => (f < 0.5 ? belt : hips), 0.005);
      // a torn set has lost its last flask: only the loop is left
      if (c.torn && i === 2) return;
      const flask = () => {
        lathe(c.m('glass'), [...prof, [0, lip[1]]], m, hips, { cols: 14 });
        lathe(c.m('cork'), [[lip[0] * 0.8, lip[1] - 0.004], [lip[0] * 0.92, lip[1] + 0.009], [0, lip[1] + 0.0095]], m, hips, { cols: 8 });
        if (c.ragged && i === 1) return;
        // the potion: the same outline, a little smaller, up to the shoulder of the bottle
        const fill = lerp(prof[0][1], lip[1], [0.52, 0.62, 0.7][i]);
        const liquid: [number, number][] = [];
        for (let j = 0; j < prof.length; j++) {
          const [r, yy] = prof[j];
          if (yy >= fill) {
            const [r0, y0] = prof[j - 1];
            liquid.push([lerp(r0, r, (fill - y0) / (yy - y0)) * 0.84, fill]);
            break;
          }
          liquid.push([r * 0.84, j === 0 ? yy + 0.002 : yy]);
        }
        liquid.push([0, fill]);
        lathe(c.m(liquids[i]), liquid, m, hips, { cols: 12 });
      };
      if (i) return flask();
      // held by its belly, its mouth up past the thumb, and pulled out of its loop sideways: down, a straight arm has no way left to go
      const n = p.clone().setY(0).normalize(), fwd = new Vector3().crossVectors(Y, n), z = fwd.multiplyScalar(fwd.z > 0 ? 1 : -1), off = new Vector3().crossVectors(Y, z).dot(n) > 0 ? 1 : -1;
      c.keep('hipL', { bone: 'LeftHipGear', at: p.clone().add(new Vector3(0, -0.008, 0)), y: Y, z, pull: [0.03 * off, 0.015, 0] }, flask);
    });
  },
});

registerPart({
  id: 'lantern',
  slot: 'hip',
  ...filed('ancient medieval-steam wasteland'),
  label: 'Lantern',
  channels: {
    strap: { label: 'Belt & loop', color: '#3b2b1f', kind: 'leather' },
    metal: { label: 'Frame', color: '#4f4a42', kind: 'metal' },
    glass: { label: 'Panes', color: '#f0dea0', kind: 'glass', opacity: 0.4 },
    glow: { label: 'Flame', color: '#ffc24a', kind: 'glow' },
  },
  build(c) {
    const right = Math.PI;
    const at = hipHang(c, 'strap', right, 0.02);
    // (before the hip, where the hand swings past it)
    const th = right - 42 * DEG;
    const hook = hanger(c, 'strap', at, th, 0.007);
    const hips = c.rigid('RightBelt');
    const R = 0.033;
    const H = 0.084;
    const p = hung(c, at, th, -0.062 - H, R + 0.014).p;
    const m = new Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new Matrix4().makeRotationY(Math.atan2(hook.n.x, hook.n.z) + Math.PI / 4));
    // a square frame: base, four posts and a peaked roof with a vent
    lathe(c.m('metal'), [[0, 0], [R * 1.12, 0], [R * 1.12, 0.006], [R * 0.9, 0.009], [0, 0.009]], m, hips, { cols: 4 });
    lathe(c.m('metal'), [[R * 0.9, H - 0.004], [R * 1.16, H - 0.003], [R * 1.12, H + 0.003], [R * 0.42, H + 0.022], [R * 0.42, H + 0.03], [R * 0.55, H + 0.032], [0, H + 0.036]], m, hips, { cols: 4, warp: c.ragged ? (q) => void (q.y += 0.28 * q.x) : undefined });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      const x = Math.cos(a) * R * 0.98;
      const z = Math.sin(a) * R * 0.98;
      sweep(c.m('metal'), [new Vector3(x, 0.006, z).applyMatrix4(m), new Vector3(x, H - 0.002, z).applyMatrix4(m)], 0.0028, hips, { cols: 4 });
    }
    if (!c.torn) {
      lathe(c.m('glass'), [[R * 0.9, 0.008], [R * 0.9, H - 0.003]], m, hips, { cols: 4 });
      // a candle stub and its flame
      lathe(c.m('metal'), [[0.006, 0.009], [0.006, 0.02], [0, 0.02]], m, hips, { cols: 6 });
      ball(c.m('glow'), new Matrix4().makeScale(0.0095, 0.018, 0.0095).setPosition(p.x, p.y + 0.04, p.z), hips, { rows: 6, cols: 8, warp: (q) => void (q.y > 0 && (q.x *= 1 - 0.6 * q.y, q.z *= 1 - 0.6 * q.y)) });
    }
    // a ring on the roof, hooked to the belt loop
    const ringC = new Vector3(0, H + 0.046, 0).applyMatrix4(m);
    const across = new Vector3().crossVectors(Y, hook.n).normalize();
    const ring: Vector3[] = [];
    for (let i = 0; i < 10; i++) ring.push(ringC.clone().addScaledVector(across, Math.cos((i / 10) * TAU) * 0.011).add(new Vector3(0, Math.sin((i / 10) * TAU) * 0.011, 0)));
    sweep(c.m('metal'), ring, 0.0022, hips, { closed: true, cols: 4 });
    sweep(c.m('metal'), [hook.p.clone().addScaledVector(hook.n, 0.002), hook.p.clone().lerp(ringC, 0.6).addScaledVector(hook.n, 0.004), ringC.clone().add(new Vector3(0, 0.01, 0))], 0.0024, belted(c, 'RightBelt', hook.p.y), { cols: 4, caps: true });
  },
});

registerPart({
  id: 'horn',
  slot: 'hip',
  ...filed('prehistoric ancient | medieval norse'),
  label: 'Drinking horn',
  channels: {
    strap: { label: 'Belt & loops', color: '#3b2b1f', kind: 'leather' },
    horn: { label: 'Horn', color: '#d8cdb4', kind: 'plastic' },
    metal: { label: 'Rim, band & tip', color: '#b08d45', kind: 'metal' },
    cord: { label: 'Cord', color: '#2e2219', kind: 'leather' },
    ink: INK,
  },
  build(c) {
    const right = Math.PI;
    const at = hipHang(c, 'strap', right, 0.025);
    const hips = c.rigid('RightBelt');
    const th = right - 26 * DEG;
    // slung at the right hip, mouth up and forward, the point curling down behind
    const mouth = hung(c, at, th, -0.05, 0.036);
    const out = mouth.n.clone().setY(0).normalize();
    const end = c.torn ? 0.74 : 1;
    const r = (f: number) => 0.028 * Math.pow(Math.max(0, 1 - f), 0.85) + 0.0045;
    const at2 = (f: number) => overSkirts(c, mouth.p.clone().add(new Vector3(0, -0.2 * Math.sin(f * 1.35) + 0.02 * f, 0.02 - 0.05 * f - 0.17 * f * f)).addScaledVector(out, 0.012 * f), r(f) + 0.003);
    const pts: Vector3[] = [];
    const N = 12;
    for (let i = 0; i <= N; i++) pts.push(at2((i / N) * end));
    sweep(c.m('horn'), pts, (f) => r(f * end), hips, { caps: true, cols: 10 });
    const seg = (ch: string, f0: number, f1: number, grow: number) => sweep(c.m(ch), [at2(f0), at2((f0 + f1) / 2), at2(f1)], (f) => r(lerp(f0, f1, f)) + grow, hips, { caps: true, cols: 10 });
    seg('metal', -0.01, 0.07, 0.0022);
    seg('metal', 0.46, 0.53, 0.002);
    if (!c.torn) seg('metal', 0.9, 1.02, 0.0016);
    // the hollow of the mouth
    const d0 = at2(0).sub(at2(0.05)).normalize();
    ball(c.m('ink'), facing(at2(-0.012), d0, [r(0) * 0.86, r(0) * 0.86, 0.002]), hips, { rows: 3, cols: 10 });
    // hung from the belt by a cord at the rim and one at the band
    const h1 = hanger(c, 'strap', at, th - 0.16, 0.006);
    const h2 = hanger(c, 'strap', at, th + 0.3, 0.006);
    for (const [h, f] of [[h1, 0.03], [h2, 0.5]] as const) {
      const to = at2(f).add(new Vector3(0, r(f) + 0.002, 0));
      sweep(c.m('cord'), [h.p, h.p.clone().lerp(to, 0.5).addScaledVector(out, 0.004), to], 0.0022, belted(c, 'RightBelt', h.p.y), { cols: 4 });
    }
    if (c.ragged) {
      // cracked along its length
      const side = (f: number) => at2(f).addScaledVector(out, r(f) + 0.0006);
      sweep(c.m('ink'), [side(0.12), side(0.22).add(new Vector3(0, 0.004, 0)), side(0.34), side(0.42).add(new Vector3(0, -0.004, 0))], 0.0011, hips, { cols: 3 });
    }
  },
});

// ---- back ------------------------------------------------------------------------------

const BACK_STRAP = { label: 'Strap', color: '#3d2716', kind: 'leather' as const };
const BACK_BUCKLE = { label: 'Buckle', color: '#b08d57', kind: 'metal' as const };

/** Points along local Y of a slung frame. */
const along = (M: Matrix4, pts: [number, number, number][]): Vector3[] => pts.map(([x, y, z]) => new Vector3(x, y, z).applyMatrix4(M));

registerPart({
  id: 'bedroll',
  slot: 'back',
  ...filed('prehistoric ancient medieval-machine'),
  label: 'Bedroll & tin cup',
  channels: {
    main: { label: 'Blanket', color: '#6f7d4f', kind: 'cloth' },
    stripe: { label: 'Stripes', color: '#c9b37a', kind: 'cloth' },
    strap: BACK_STRAP,
    buckle: BACK_BUCKLE,
    cup: { label: 'Cup', color: '#9aa3a8', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const chest = c.rigid('Chest');
    baldric(c, 'strap', 'buckle', 0.017);
    const k = backScale(c);
    const R = 0.062;
    const L = 0.2 * k;
    // rolled tight and carried across the shoulder blades; a worn-out one sags at one end
    const M = xf([0, c.d.chestY + 0.035, -(backStand(c) + R * 0.86)], [0, 0, 90 * DEG + (c.torn ? 0.16 : 0.04)]);
    const squash = M.clone().multiply(xf([0, 0, 0], [0, 0, 0], [1, 1, 0.9]));
    const lump = (p: Vector3, a: number) => {
      // not a machined cylinder: lumpy, and pinched under the straps
      const n = 1 + 0.035 * noise1(p.y * 31 + a * 2.2) - 0.07 * (Math.exp(-Math.pow((Math.abs(p.y) - L * 0.55) / 0.014, 2)));
      p.x *= n;
      p.z *= n;
    };
    lathe(c.m('main'), [[0, -L], [R * 0.55, -L], [R * 0.93, -L + 0.008], [R, -L + 0.03], [R, -L * 0.5], [R, 0], [R, L * 0.5], [R, L - 0.03], [R * 0.93, L - 0.008], [R * 0.55, L], [0, L]], squash, chest, { cols: 18, warp: lump });
    // woven stripes near each end, and the spiral of the roll on the end faces
    for (const s of [1, -1]) {
      for (const y of [0.74, 0.86]) lathe(c.m('stripe'), [[R + 0.0006, s * L * y - 0.006], [R + 0.0022, s * L * y - 0.004], [R + 0.0022, s * L * y + 0.004], [R + 0.0006, s * L * y + 0.006]], squash, chest, { cols: 18, warp: lump });
      const sp: Vector3[] = [];
      for (let i = 0; i <= 26; i++) {
        const a = (i / 26) * TAU * 2.4;
        const r = R * (0.12 + 0.68 * (i / 26));
        sp.push(new Vector3(Math.cos(a) * r, s * (L + 0.0012), Math.sin(a) * r * 0.9).applyMatrix4(M));
      }
      sweep(c.m('ink'), sp, 0.0013, chest, { cols: 3 });
    }
    // two straps with buckles hold it shut
    for (const s of [1, -1]) {
      if (c.torn && s > 0) continue;
      const y = s * L * 0.55;
      lathe(c.m('strap'), [[R * 0.93, y - 0.012], [R * 0.955, y - 0.01], [R * 0.955, y + 0.01], [R * 0.93, y + 0.012]], squash, chest, { cols: 18 });
      const b = new Vector3(0, y, -R * 0.9 * 0.955).applyMatrix4(M);
      wireBuckle(c.m('buckle'), b, BACKN, new Vector3(0, 1, 0), 0.012, 0.014, chest, 0.0022);
    }
    if (c.ragged) return;
    // a tin cup swings from the lower strap
    const hook = new Vector3(R * 0.5, -L * 0.55, -R * 0.75).applyMatrix4(M);
    const cup = hook.clone().add(new Vector3(0, -0.105, -0.012));
    const cm = new Matrix4().makeTranslation(cup.x, cup.y, cup.z).multiply(new Matrix4().makeRotationZ(0.14));
    const cupSkin = mixSkin(['Chest', 0.75], ['Spine', 0.25]);
    lathe(c.m('cup'), [[0, 0], [0.027, 0], [0.03, 0.004], [0.031, 0.058], [0.033, 0.06], [0.0305, 0.062], [0.0285, 0.056], [0.0275, 0.008], [0, 0.008]], cm, cupSkin, { cols: 12 });
    const handle = [[0.031, 0.05, 0], [0.046, 0.046, 0], [0.05, 0.03, 0], [0.044, 0.015, 0], [0.031, 0.012, 0]] as [number, number, number][];
    sweep(c.m('cup'), along(cm, handle), () => [0.005, 0.0018], cupSkin, { cols: 4, up: new Vector3(0, 0, 1) });
    sweep(c.m('strap'), [hook, hook.clone().lerp(cup, 0.5).add(new Vector3(0.012, 0.02, -0.004)), new Vector3(0.048, 0.04, 0).applyMatrix4(cm)], 0.0026, cupSkin, { cols: 4 });
  },
});

const BACKN = new Vector3(0, 0, -1);

registerPart({
  id: 'bow',
  slot: 'back',
  ...filed('prehistoric ancient medieval renaissance'),
  label: 'Longbow',
  channels: {
    main: { label: 'Stave', color: '#8a5a2c', kind: 'plastic' },
    grip: { label: 'Grip', color: '#2e2219', kind: 'leather' },
    tips: { label: 'Nocks', color: '#e2d6b8', kind: 'plastic' },
    string: { label: 'String', color: '#e8e2d2', kind: 'cloth' },
    strap: BACK_STRAP,
    buckle: BACK_BUCKLE,
  },
  build(c) {
    const chest = c.rigid('Chest');
    baldric(c, 'strap', 'buckle');
    const k = clamp(c.d.shoulderY / 1.45, 0.8, 1.2);
    const H = 0.62 * k;
    const M = slung(c, 0.022, -0.02, -32 * DEG, -0.01);
    // a D-shaped stave: belly towards the string, thickest at the grip
    const bend = (y: number) => 0.13 * k * (1 - Math.pow(y / H, 2));
    const pts: Vector3[] = [];
    const n = 20;
    for (let i = 0; i <= n; i++) {
      const y = lerp(-H, H, i / n);
      pts.push(new Vector3(bend(y), y, 0).applyMatrix4(M));
    }
    sweep(c.m('main'), pts, (f) => 0.0095 + 0.0085 * Math.pow(1 - Math.abs(2 * f - 1), 0.7), chest, { caps: true, cols: 8 });
    sweep(c.m('grip'), [-0.06, -0.02, 0.02, 0.06].map((y) => new Vector3(bend(y), y, 0).applyMatrix4(M)), 0.0205, chest, { cols: 8 });
    for (const s of [1, -1]) {
      sweep(c.m('tips'), [0.93, 0.97, 1.015].map((f) => new Vector3(bend(s * H * f) - 0.004 * (f - 0.93) * 10, s * H * f, 0).applyMatrix4(M)), (f) => 0.0085 - 0.003 * f, chest, { caps: true, cols: 6 });
      // a binding where the limb leaves the grip
      sweep(c.m('grip'), [0.3, 0.33].map((f) => new Vector3(bend(s * H * f), s * H * f, 0).applyMatrix4(M)), 0.0135, chest, { cols: 6 });
    }
    const a = new Vector3(bend(H * 0.97), H * 0.97, 0);
    const b = new Vector3(bend(-H * 0.97), -H * 0.97, 0);
    if (!c.torn) sweep(c.m('string'), along(M, [[a.x, a.y, 0], [0, 0, 0], [b.x, b.y, 0]]), 0.0017, chest, { cols: 4 });
    else {
      // snapped: an end curls off each nock
      sweep(c.m('string'), along(M, [[a.x, a.y, 0], [-0.03, a.y - 0.1, -0.008], [0.02, a.y - 0.2, -0.014], [-0.01, a.y - 0.27, -0.006]]), 0.0017, chest, { cols: 4, caps: true });
      sweep(c.m('string'), along(M, [[b.x, b.y, 0], [-0.02, b.y - 0.05, -0.01], [0.012, b.y - 0.1, -0.012]]), 0.0017, chest, { cols: 4, caps: true });
    }
  },
});

/**
 * How a long thing across the back lies where the seat or the skirts over it stand further out than the back does: leant out at
 * its foot by what that takes, about the place `y` along it where it rests on the shoulder blades. `lo`: where along it its foot
 * is; `thick`: from its middle to its back. Gives the place and the lean (radians), which is none where there is room.
 */
export function leant(c: Ctx, M: Matrix4, lo: number, y: number, thick: number): { M: Matrix4; lean: number } {
  const torso = c.t.torso, hips = torso.m('hips'), p = new Vector3(), q = new Vector3(), low = c.d.hipY - 0.16, gap = topGap(c);
  // (the chest has the thing, and in `Idle` the hips swing out under it by a hand's breadth, and the cloth with them)
  const room = (h: number) => thick + 0.072 * smoothstep(c.d.spineY, c.d.hipY, h), at = (a: number) => M.clone().multiply(xf([0, y, 0], [a, 0, 0])).multiply(xf([0, -y, 0]));
  let lean = 0;
  for (let i = 1; i <= 12; i++) {
    const along = lerp(y, lo, i / 12);
    for (let k = 0; k < 3; k++) {
      p.set(0, along, 0).applyMatrix4(at(lean));
      const th = Math.atan2(p.z, p.x), body = p.y > low ? torso.pos(Math.max(torso.tOf(p.y), hips), th, q) : q.set(0, 0, 0), need = Math.max(p.y > low ? hyp(body.x, body.z) + gap : 0, offSkirts(c, th, p.y)) + room(p.y);
      if (hyp(p.x, p.z) >= need - 1e-4 || need <= Math.abs(p.x)) break;
      lean += Math.asin(Math.min(0.5, (Math.sqrt(need * need - p.x * p.x) + p.z) / (y - along)));
    }
  }
  lean = Math.min(lean, 0.35);
  return { M: lean > 0 ? at(lean) : M, lean };
}

/**
 * Two short straps on the one across the body that tie down what lies along the back (`at`: where along it, and half the width they
 * go round; `deep`: from the back to over the thing, in the frame it lies in). With the thing gone they hang open from the strap.
 */
function tied(c: Ctx, id: CarryId, strap: (th: number) => Pt, M: Matrix4, at: [number, number][], deep: [number, number], skin: Skin): void {
  at.forEach(([y, w], i) => {
    if (c.home(id)) return void sweep(c.m('strap'), along(M, [[-w, y, deep[0]], [-w, y, deep[1] + 0.012], [0, y, deep[1]], [w, y, deep[1] + 0.012], [w, y, deep[0]]]), () => [0.009, 0.002], skin, { cols: 4, caps: true, up: new Vector3(0, 1, 0).transformDirection(M) });
    const p = strap((i ? -112 : -70) * DEG), end = p.p.clone().addScaledVector(p.n, 0.004).add(new Vector3(0.012, -0.085, 0));
    sweep(c.m('strap'), [p.p, p.p.clone().addScaledVector(p.n, 0.008).add(new Vector3(0, -0.02, 0)), end], () => [0.009, 0.002], skin, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
  });
}

registerPart({
  id: 'staff',
  slot: 'back',
  ...filed('prehistoric ancient medieval renaissance fantasy'),
  label: 'Crystal staff',
  keeps: { backR: 'staff' },
  channels: {
    main: { label: 'Wood', color: '#5a4030', kind: 'plastic' },
    wrap: { label: 'Bindings', color: '#8a2f2a', kind: 'cloth' },
    metal: { label: 'Claws & ferrule', color: '#b08d45', kind: 'metal' },
    crystal: { label: 'Crystal', color: '#62e0ff', kind: 'glow' },
    strap: BACK_STRAP,
    buckle: BACK_BUCKLE,
  },
  build(c) {
    const chest = c.rigid('Chest');
    const bal = baldric(c, 'strap', 'buckle');
    const k = clamp(c.d.shoulderY / 1.45, 0.8, 1.2);
    const lo = -0.78 * k;
    const hi = 0.52 * k;
    // over the left shoulder, its foot behind the right hip: a hand that hangs has it a third of the way up, as it is held
    const { M, lean } = leant(c, slung(c, 0.032, 0.02, -30 * DEG, 0), lo, 0.1 * k, 0.02);
    tied(c, 'backR', bal, M, [[0.1 * k, 0.022], [-0.2 * k, 0.022]], [0.02 + 0.3 * k * Math.sin(lean), -0.021], chest);
    const hold = -0.34 * k, gear = c.rigid('BackGear'), dir = new Vector3(0, 1, 0).transformDirection(M);
    c.keep('backR', { bone: 'BackGear', at: new Vector3(0, hold, 0).applyMatrix4(M), y: dir, z: lean > 0 ? new Vector3(0, 0, -1).transformDirection(M) : BACKN, pull: [0, 0, 0.07] }, () => {
      const chest = gear;
      // a gnarled shaft, crooked like the branch it was
      const wob = (y: number) => 0.012 * Math.sin(y * 9) + 0.006 * Math.sin(y * 23 + 1);
      const pts: Vector3[] = [];
      const n = 22;
      for (let i = 0; i <= n; i++) {
        const y = lerp(lo, hi, i / n);
        pts.push(new Vector3(wob(y), y, 0).applyMatrix4(M));
      }
      sweep(c.m('main'), pts, (f) => 0.0125 + 0.006 * f + 0.002 * Math.sin(f * 40), chest, { caps: true, cols: 8 });
      const P = (x: number, y: number, z = 0) => new Vector3(wob(y) + x, y, z).applyMatrix4(M);
      sweep(c.m('metal'), [P(0, lo - 0.012), P(0, lo + 0.05)], (f) => 0.012 + 0.004 * f, chest, { caps: true, cols: 8 });
      for (const y of [-0.12, -0.02, 0.3]) sweep(c.m('wrap'), [P(0, y * k - 0.02), P(0, y * k + 0.02)], 0.0195, chest, { cols: 8 });
      // the head: three claws grown round a crystal
      const top = hi + 0.01;
      const cy = top + 0.07;
      for (let i = 0; i < 3; i++) {
        if (c.ragged && i === 1) continue;
        const a = (i / 3) * TAU + 0.5;
        const cx = Math.cos(a);
        const cz = Math.sin(a) * 0.8;
        sweep(c.m('metal'), [P(cx * 0.01, top - 0.03, cz * 0.01), P(cx * 0.045, top + 0.02, cz * 0.045), P(cx * 0.055, cy, cz * 0.055), P(cx * 0.032, cy + 0.058, cz * 0.032)], (f) => 0.0085 * (1 - 0.72 * f), chest, { caps: true, cols: 6 });
      }
      sweep(c.m('metal'), [P(0, top - 0.04), P(0, top - 0.005)], 0.021, chest, { cols: 8, caps: true });
      if (c.torn) return;
      // an eight-sided crystal, long and pointed
      lathe(c.m('crystal'), [[0, -0.055], [0.022, -0.02], [0.029, 0.01], [0.02, 0.05], [0, 0.085]], M.clone().multiply(xf([wob(cy), cy, 0], [0, 0.3, 0.1])), chest, { cols: 6 });
    });
  },
});

registerPart({
  id: 'crossbow',
  slot: 'back',
  ...filed('medieval renaissance'),
  label: 'Crossbow',
  keeps: { backR: 'crossbow' },
  channels: {
    main: { label: 'Tiller', color: '#6b452a', kind: 'plastic' },
    metal: { label: 'Bow & fittings', color: '#6f767c', kind: 'metal' },
    cord: { label: 'String & binding', color: '#d8cba6', kind: 'straw' },
    strap: BACK_STRAP,
    buckle: BACK_BUCKLE,
  },
  build(c) {
    const chest = c.rigid('Chest'), gear = c.rigid('BackGear');
    const bal = baldric(c, 'strap', 'buckle');
    // nose down, its butt over the right shoulder, the groove against the back so that the grip stands out for the hand: a light one, four fifths of what stands on a wall
    const k = 0.82 * clamp(c.d.shoulderY / 1.45, 0.8, 1.15), M = slung(c, 0.02 + 0.09 * k, 0.03, 30 * DEG, -0.085), hold = 0.2 * k;
    tied(c, 'backR', bal, M, [[hold - 0.13 * k, 0.026], [hold - 0.42 * k, 0.026]], [0.09 * k, 0.016 * k], chest);
    c.keep('backR', { bone: 'BackGear', at: new Vector3(0, hold, 0).applyMatrix4(M), y: new Vector3(0, 0, 1), z: new Vector3(0, -1, 0).transformDirection(M), pull: [0, -0.06, -0.14 * k] }, (m) =>
      // (nobody carries one with a bolt on the string)
      drawProp('crossbow', m.clone().multiply(new Matrix4().makeScale(k, k, k)), gear, (ch) => c.m(ch), { hand: handed(c), worn: c.torn ? 3 : c.ragged ? 2 : 1, without: 'bolt' }));
  },
});

registerPart({
  id: 'lute',
  slot: 'back',
  ...filed('ancient medieval renaissance'),
  label: 'Lute',
  channels: {
    main: { label: 'Bowl', color: '#7a4a26', kind: 'plastic' },
    top: { label: 'Soundboard', color: '#e0c48a', kind: 'plastic' },
    neck: { label: 'Neck & pegs', color: '#2e2219', kind: 'plastic' },
    string: { label: 'Strings', color: '#efe9d6', kind: 'metal' },
    strap: { label: 'Strap', color: '#8a2f2a', kind: 'cloth' },
    buckle: BACK_BUCKLE,
    ink: INK,
  },
  build(c) {
    const chest = c.rigid('Chest');
    baldric(c, 'strap', 'buckle', 0.018);
    const k = backScale(c);
    // carried face out, neck up over the left shoulder
    const M = slung(c, 0.075, -0.07, -34 * DEG, -0.02).multiply(xf([0, 0, 0], [0, 0, 0], k));
    // the bowl: a half pear, ribbed
    ball(c.m('main'), M.clone().multiply(xf([0, 0, 0], [0, 0, 0], [0.135, 0.19, 0.085])), chest, {
      rows: 10,
      cols: 18,
      warp: (q) => {
        // narrow towards the neck, and cut flat where the soundboard goes
        const up = smoothstep(-0.2, 1, q.y);
        q.x *= 1 - 0.62 * up;
        q.z *= 1 - 0.45 * up;
        if (q.z < 0) q.z *= 0.06;
        q.y = q.y > 0 ? q.y * 1.25 : q.y;
      },
    });
    for (let i = 1; i < 6; i++) {
      // staves of the bowl, inked
      const a = (i / 6) * Math.PI;
      const pts: Vector3[] = [];
      for (let j = 0; j <= 8; j++) {
        const v = lerp(-0.9, 0.95, j / 8);
        const r = Math.sqrt(Math.max(0, 1 - v * v));
        const up = smoothstep(-0.2, 1, v);
        pts.push(new Vector3(Math.cos(a) * r * 0.135 * (1 - 0.62 * up), (v > 0 ? v * 1.25 : v) * 0.19, (Math.sin(a) * r * 0.085 * (1 - 0.45 * up)) + 0.0012).applyMatrix4(M));
      }
      sweep(c.m('ink'), pts, 0.0011, chest, { cols: 3 });
    }
    // soundboard with its rose, and the bridge
    ball(c.m('top'), M.clone().multiply(xf([0, 0, -0.004], [0, 0, 0], [0.132, 0.187, 0.004])), chest, {
      rows: 8,
      cols: 18,
      warp: (q) => {
        const up = smoothstep(-0.2, 1, q.y);
        q.x *= 1 - 0.62 * up;
        q.y = q.y > 0 ? q.y * 1.25 : q.y;
      },
    });
    ball(c.m('ink'), M.clone().multiply(xf([0, 0.035, -0.0075], [0, 0, 0], [0.034, 0.034, 0.0016])), chest, { rows: 3, cols: 12 });
    box(c.m('neck'), M.clone().multiply(xf([0, -0.105, -0.011])), [0.085, 0.012, 0.008], chest);
    // neck, and the pegbox cranked back
    sweep(c.m('neck'), along(M, [[0, 0.2, -0.004], [0, 0.33, -0.004], [0, 0.45, -0.004]]), () => [0.021, 0.0095], chest, { cols: 6, up: new Vector3(1, 0, 0).transformDirection(M) });
    sweep(c.m('neck'), along(M, [[0, 0.445, -0.004], [0, 0.5, 0.03], [0, 0.545, 0.072]]), (f) => [0.021 - 0.006 * f, 0.009], chest, { cols: 6, caps: true, up: new Vector3(1, 0, 0).transformDirection(M) });
    for (let i = 0; i < 3; i++) {
      const f = 0.25 + 0.27 * i;
      const y = lerp(0.455, 0.54, f);
      const z = lerp(0.004, 0.068, f);
      sweep(c.m('neck'), along(M, [[-0.04, y, z], [0.04, y, z]]), 0.0042, chest, { cols: 5, caps: true });
    }
    // four courses of strings: a hard-used lute has lost some, and one curls loose
    for (let i = 0; i < 4; i++) {
      const x = lerp(-0.027, 0.027, i / 3);
      if (c.torn && i === 1) {
        sweep(c.m('string'), along(M, [[x, -0.105, -0.017], [x - 0.02, -0.03, -0.045], [x + 0.015, 0.02, -0.06], [x + 0.03, -0.01, -0.05]]), 0.0011, chest, { cols: 3, caps: true });
        continue;
      }
      if (c.ragged && i === 2) continue;
      sweep(c.m('string'), along(M, [[x, -0.105, -0.017], [x * 0.5, 0.445, -0.0145]]), 0.0011, chest, { cols: 3 });
    }
  },
});

registerPart({
  id: 'axe',
  slot: 'back',
  ...filed('medieval europe norse'),
  label: 'Battle axe',
  channels: {
    main: { label: 'Haft', color: '#5a4030', kind: 'plastic' },
    blade: { label: 'Head', color: '#6f757c', kind: 'metal' },
    edge: { label: 'Edge', color: '#cfd4d8', kind: 'metal' },
    wrap: { label: 'Grip wrap', color: '#2e2219', kind: 'leather' },
    strap: BACK_STRAP,
    buckle: BACK_BUCKLE,
    ink: INK,
  },
  build(c) {
    const chest = c.rigid('Chest');
    baldric(c, 'strap', 'buckle');
    const k = clamp(c.d.shoulderY / 1.45, 0.82, 1.2);
    const M = slung(c, 0.026, 0.0, 34 * DEG, 0.01);
    const lo = -0.6 * k;
    const hi = 0.44 * k;
    sweep(c.m('main'), along(M, [[0, lo, 0], [0.004, (lo + hi) / 2, 0], [0, hi + 0.05, 0]]), (f) => [0.017 - 0.002 * f, 0.0135], chest, { caps: true, cols: 8, up: new Vector3(1, 0, 0).transformDirection(M) });
    for (const [y0, y1] of [[lo + 0.05, lo + 0.22], [-0.06, 0.04]]) sweep(c.m('wrap'), along(M, [[0.002, y0, 0], [0.003, y1, 0]]), () => [0.0195, 0.016], chest, { cols: 8, up: new Vector3(1, 0, 0).transformDirection(M) });
    ball(c.m('blade'), M.clone().multiply(xf([0, lo - 0.008, 0], [0, 0, 0], [0.021, 0.018, 0.018])), chest, { rows: 5, cols: 8 });
    // the head: a socket, a bearded blade to one side and a spike to the other
    sweep(c.m('blade'), along(M, [[0, hi - 0.075, 0], [0, hi + 0.035, 0]]), () => [0.024, 0.02], chest, { cols: 8, caps: true, up: new Vector3(1, 0, 0).transformDirection(M) });
    // blade outline in the plane of the back: [reach, height], cheek to edge
    const B = 0.2 * k;
    const profile = (u: number, v: number, out: Vector3) => {
      // u: socket → edge, v: bottom → top of the blade at that reach
      const flare = Math.pow(u, 1.5);
      const top = hi + 0.02 + 0.085 * flare;
      const bot = hi - 0.055 - 0.16 * flare * (1 - 0.25 * u);
      // the cutting edge is a curve, not a straight line
      const y = lerp(bot, top, v);
      const bulge = 0.03 * Math.sin(Math.PI * v) * u;
      return out.set(0.018 + B * u + bulge, y, 0);
    };
    const q = new Vector3();
    for (const s of [1, -1]) {
      sheet(c.m('blade'), 8, 6, (u, v, out) => {
        profile(Math.min(u, 0.88) , v, q);
        out.set(q.x, q.y, s * 0.0085 * (1 - Math.min(u, 0.88) * 0.85)).applyMatrix4(M);
      }, () => chest, new Vector3(0, 0, s).transformDirection(M));
      sheet(c.m('edge'), 8, 2, (u, v, out) => {
        const uu = lerp(0.88, 1, u);
        profile(uu, v, q);
        out.set(q.x, q.y, s * 0.0085 * (1 - 0.88 * 0.85) * (1 - u)).applyMatrix4(M);
      }, () => chest, new Vector3(0, 0, s).transformDirection(M));
    }
    // close the top and bottom of the blade
    for (const v of [0, 1]) sweep(c.m('blade'), [0, 0.3, 0.6, 0.88].map((u) => profile(u, v, new Vector3()).applyMatrix4(M)), (f) => 0.0088 * (1 - f * 0.75) + 0.001, chest, { cols: 5, caps: true });
    sweep(c.m('blade'), along(M, [[-0.018, hi - 0.02, 0], [-0.06, hi - 0.012, 0], [-0.1, hi + 0.005, 0]]), (f) => [0.02 * (1 - 0.85 * f), 0.008 * (1 - 0.6 * f)], chest, { caps: true, cols: 6, up: new Vector3(0, 1, 0).transformDirection(M) });
    if (c.ragged) {
      // notched and scored by use
      for (const [v, len] of [[0.3, 0.05], [0.62, 0.035], [0.8, 0.06]]) {
        const a = profile(1, v, new Vector3());
        const b = profile(1 - len / B, v + 0.03, new Vector3());
        for (const s of [1, -1]) sweep(c.m('ink'), [a.clone().setZ(s * 0.002).applyMatrix4(M), b.clone().setZ(s * 0.004).applyMatrix4(M)], (f) => 0.0022 * (1 - f) + 0.0005, chest, { cols: 3, caps: true });
      }
    }
  },
});

// ---- neck ------------------------------------------------------------------------------

/** A point on the chest, lying on whatever top is worn. */
function chestAt(c: Ctx, t: number, theta: number, gap: number): Pt {
  const p = new Vector3();
  const n = new Vector3();
  c.t.torso.surf(t, theta, p, n);
  const loose = gap >= topLayer(c) || !c.has('top', 'open') ? topEase(c)(theta, t) : 0;
  return { p: p.addScaledVector(n, gap + loose), n };
}

registerPart({
  id: 'amulet',
  slot: 'neck',
  ...filed('prehistoric ancient medieval-machine'),
  label: 'Amulet',
  channels: {
    cord: { label: 'Cord', color: '#2e2219', kind: 'leather' },
    main: { label: 'Setting', color: '#c9a44a', kind: 'metal' },
    gem: { label: 'Stone', color: '#7af0c0', kind: 'glow' },
    beads: { label: 'Beads', color: '#b8452f', kind: 'plastic' },
    ink: INK,
  },
  build(c) {
    const l = loop(c, { low: c.d.shoulderY - 0.075, r: 0.0036, heavy: 12 }), low = l.pts[l.low], h = drop(c, low, 0.075, 0.005);
    drawLoop(c, 'cord', l, 0.0026, 5);
    const s = hangs(c, low), n = h.n;
    const cen = low.clone().addScaledVector(h.down, 0.037);
    const M = facing(cen, n);
    const P = (x: number, y: number, z = 0) => new Vector3(x, y, z).applyMatrix4(M);
    // a heavy disc with a raised rim, a bail, and three points like a setting sun
    ball(c.m('main'), facing(cen, n, [0.027, 0.027, 0.0055]), s, { rows: 4, cols: 14 });
    const rim: Vector3[] = [];
    for (let i = 0; i < 14; i++) rim.push(P(Math.cos((i / 14) * TAU) * 0.026, Math.sin((i / 14) * TAU) * 0.026, 0.003));
    sweep(c.m('main'), rim, 0.0042, s, { closed: true, cols: 5 });
    sweep(c.m('main'), [P(0, 0.026, 0), P(0, 0.036, 0.001)], 0.0046, s, { cols: 5, caps: true });
    for (const a of [-0.6, 0, 0.6]) sweep(c.m('main'), [P(Math.sin(a) * 0.027, -Math.cos(a) * 0.027, 0.001), P(Math.sin(a) * 0.045, -Math.cos(a) * 0.045, 0)], (f) => 0.005 * (1 - 0.8 * f), s, { cols: 4, caps: true });
    if (c.torn) {
      // the stone is gone: an empty socket
      ball(c.m('ink'), facing(P(0, 0, 0.0045), n, [0.014, 0.014, 0.0016]), s, { rows: 3, cols: 10 });
    } else {
      ball(c.m('gem'), facing(P(0, 0, 0.004), n, [0.0155, 0.0155, 0.0095]), s, { rows: 4, cols: 6 });
    }
    if (c.ragged) return;
    // beads threaded on the cord either side
    for (const sx of [1, -1]) {
      for (let i = 0; i < 2; i++) {
        const b = l.pts[l.low + sx * (4 + 2 * i)];
        ball(c.m('beads'), new Matrix4().makeScale(0.0062, 0.0062, 0.0062).setPosition(b), hangs(c, b), { rows: 4, cols: 6 });
      }
    }
  },
});

registerPart({
  id: 'chain',
  slot: 'neck',
  ...filed('ancient medieval-sail'),
  label: 'Chain of office',
  channels: {
    main: { label: 'Links', color: '#c9a44a', kind: 'metal' },
    plate: { label: 'Seal', color: '#dcc06a', kind: 'metal' },
    gem: { label: 'Enamel', color: '#8a2030', kind: 'plastic' },
    ink: INK,
  },
  build(c) {
    // worn wide and low: pinned on the shoulders over whatever collar there is, and in a bow down to the breastbone and between the shoulder blades
    const l = loop(c, { low: c.d.shoulderY - 0.085, r: 0.0045, heavy: 10, n: 48, pin: 0.6 * c.d.shX }), N = l.pts.length, path: Pt[] = l.pts.map((p, i) => ({ p, n: l.out[i] }));
    const skinOf = (p: Vector3) => hangs(c, p);
    // the fine chain the plaques are linked by, which shows where one is lost
    sweep(c.m('main'), path.map((q) => q.p), 0.0021, skinOf, { closed: true, cols: 4 });
    // links laid at even steps along it, starting either side of the seal
    const len: number[] = [0];
    for (let i = 1; i <= N; i++) len.push(len[i - 1] + path[i % N].p.distanceTo(path[i - 1].p));
    const at = (d: number): { q: Pt; tan: Vector3 } => {
      const dd = ((d % len[N]) + len[N]) % len[N];
      let i = 0;
      while (len[i + 1] < dd) i++;
      const a = path[i], b = path[(i + 1) % N];
      const f = (dd - len[i]) / Math.max(1e-6, len[i + 1] - len[i]);
      return { q: { p: a.p.clone().lerp(b.p, f), n: a.n.clone().lerp(b.n, f).normalize() }, tan: b.p.clone().sub(a.p).normalize() };
    };
    const d0 = len[l.low]; // the front, where the seal hangs
    const count = 2 * Math.round(len[N] / 0.044);
    const step = len[N] / count;
    for (let k = 0; k < count; k++) {
      const { q, tan } = at(d0 + (k + 0.5) * step);
      const s = skinOf(q.p);
      if (k % 2) ball(c.m('main'), facing(q.p.clone().addScaledVector(q.n, 0.002), q.n, [0.0074, 0.0074, 0.0052]), s, { rows: 3, cols: 6 });
      else if (!(c.torn && k % 10 === 4) && !(c.ragged && k % 14 === 8)) slab(c.m('main'), q, tan, 0.0205, 0.0245, 0.0052, s, { square: 0.84, rows: 3, cols: 6 });
    }
    // the seal: a heavy disc with bosses round its rim, an enamelled field and a star on it
    const low = at(d0).q;
    const s = skinOf(low.p);
    const h = drop(c, low.p, 0.08, 0.006), n = h.n;
    const cen = low.p.clone().addScaledVector(h.down, 0.044);
    const M = facing(cen, n);
    const P = (x: number, y: number, z = 0) => new Vector3(x, y, z).applyMatrix4(M);
    sweep(c.m('plate'), [low.p.clone().addScaledVector(low.n, 0.002), P(0, 0.032, 0.001)], 0.0038, s, { cols: 5, caps: true });
    ball(c.m('plate'), facing(cen, n, [0.036, 0.036, 0.0062]), s, { rows: 4, cols: 16 });
    for (let i = 0; i < 8; i++) {
      if (c.ragged && (i === 2 || i === 5)) continue;
      const a = ((i + 0.5) / 8) * TAU;
      ball(c.m('plate'), facing(P(Math.cos(a) * 0.033, Math.sin(a) * 0.033, 0.0038), n, [0.0066, 0.0066, 0.0046]), s, { rows: 3, cols: 6 });
    }
    if (c.torn) {
      // the enamel has gone from its bed
      ball(c.m('ink'), facing(P(0, 0, 0.0052), n, [0.024, 0.024, 0.0014]), s, { rows: 3, cols: 12 });
      return;
    }
    ball(c.m('gem'), facing(P(0, 0, 0.005), n, [0.025, 0.025, 0.0038]), s, { rows: 3, cols: 12 });
    for (const a of [0, 0.5]) ball(c.m('plate'), facing(P(0, 0, 0.0078), n).multiply(xf([0, 0, 0], [0, 0, a * Math.PI], [0.0195, 0.0054, 0.0028])), s, { rows: 3, cols: 6, warp: (q) => void (q.y *= 1 - 0.85 * Math.abs(q.x)) });
  },
});

registerPart({
  id: 'jabot',
  slot: 'neck',
  ...filed('sail europe'),
  label: 'Lace jabot',
  channels: {
    main: { label: 'Lace', color: '#f2ecdc', kind: 'cloth' },
    band: { label: 'Neck band', color: '#e3dac4', kind: 'cloth' },
    pin: { label: 'Pin', color: '#c9a44a', kind: 'metal' },
    gem: { label: 'Stone', color: '#b02a3a', kind: 'plastic' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const g = Math.max(frontLayer(c), topLayer(c) * (c.has('top', 'lowneck') ? 0 : 1)) + 0.003;
    // a band wound twice round the neck
    band(c, 'band', 'torso', t.m('neckBase', 0.004), t.m('neckBase', 0.036), (c.has('top', 'lowneck') || !c.wears('top') ? 0.002 : topLayer(c)) + 0.002, 0.004);
    // tiers of gathered lace falling down the chest, each over the one below
    const tiers = c.torn ? 1 : c.ragged ? 2 : 3;
    for (let i = tiers - 1; i >= 0; i--) {
      const top = t.m('neckBase', 0.012 - 0.043 * i);
      const len = (0.062 + 0.006 * i) / L;
      const w = 0.3 - 0.035 * i;
      const frill = (th: number) => 0.5 + 0.5 * Math.cos((th - FRONT) * (30 - 3 * i) + i * 1.3);
      c.loft('main', 'torso', {
        from: (th) => top - len * (1 - 0.3 * Math.pow(Math.abs(th - FRONT) / w, 2) + 0.05 * frill(th) + (c.torn ? 0.2 * noise1(th * 23) : 0)),
        to: top,
        theta: [FRONT - w, FRONT + w],
        steps: 5,
        cols: 28,
        offset: (k, th) => g + 0.004 + 0.006 * (tiers - 1 - i) * 0 + 0.0065 * (2 - i) * 0.5 + (0.004 + 0.011 * (1 - k)) * frill(th) * (1 - 0.6 * k) + 0.004 * (1 - k),
        lipStart: 0.002,
      });
      // the gathers, inked
      for (const dth of [-0.62, -0.3, 0, 0.3, 0.62]) {
        const th = FRONT + dth * w;
        strokes(c, 'ink', t, g + 0.0115 + 0.0033 * (2 - i), [[top - len * 0.25, top - len * 0.8, th, th + dth * 0.03]], { width: 0.0011 });
      }
    }
    if (c.torn) return;
    const at = chestAt(c, t.m('neckBase', 0.004), FRONT, g + 0.017);
    const s = skinAt(t, t.m('neckBase'));
    ball(c.m('pin'), facing(at.p, at.n, [0.0125, 0.0155, 0.005]), s, { rows: 4, cols: 10 });
    ball(c.m('gem'), facing(at.p.clone().addScaledVector(at.n, 0.003), at.n, [0.0075, 0.0098, 0.0052]), s, { rows: 4, cols: 6 });
  },
});

registerPart({
  id: 'gorget',
  slot: 'neck',
  ...filed('renaissance sail europe'),
  label: 'Gorget',
  channels: {
    main: { label: 'Plate', color: '#8d9299', kind: 'metal' },
    trim: { label: 'Rolled edges', color: '#b08d45', kind: 'metal' },
    rivets: { label: 'Rivets', color: '#d6d2c4', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const g = topGap(c) + 0.007;
    const clear = shoulderClear(c, g);
    // a plate collar: low over the breastbone and the nape, high under the chin
    const lower = (th: number) => t.m('neckBase', -0.036 - 0.04 * Math.pow(Math.abs(Math.sin(th)), 2.4));
    const upper = t.m('neckMid', 0.012);
    const off = (k: number, th: number) => lerp(g, 0.011, smoothstep(0.15, 0.75, k)) + 0.004 * Math.pow(Math.max(0, Math.sin(th)), 8) * (1 - k) + (c.ragged ? -0.004 * Math.exp(-Math.pow(angDiff(th, FRONT + 0.5) / 0.14, 2) - Math.pow((k - 0.35) / 0.2, 2)) : 0);
    c.loft('main', 'torso', {
      from: lower,
      to: upper,
      steps: 9,
      cols: 30,
      offset: off,
      warp: (p) => void clear(p),
    });
    // rolled edges top and bottom, and a lame line between collar and yoke
    piping(c, 'trim', t, (f) => [upper, f * TAU], 0.0115, 0.0048, 30, 6);
    if (!c.torn) piping(c, 'trim', t, (f) => [lower(f * TAU) + 0.002 / L, f * TAU], g + 0.001, 0.0048, 36, 6);
    piping(c, 'ink', t, (f) => [lerp(lower(f * TAU), upper, 0.52), f * TAU], lerp(g, 0.011, 0.5) + 0.0036, 0.0012, 30, 3);
    const n = c.torn ? 5 : 8;
    for (let i = 0; i < n; i++) {
      const th = FRONT + ((i + 0.5) / 8 - 0.5) * TAU;
      const tt = lerp(lower(th), upper, 0.22);
      const p = new Vector3();
      const nn = new Vector3();
      t.surf(tt, th, p, nn);
      p.addScaledVector(nn, off(0.22, th) + topEase(c)(th, tt) * 0 + 0.0015);
      clear(p);
      stud(c.m('rivets'), p, nn, 0.0048, skinAt(t, tt), 0.003);
    }
    if (c.torn) {
      // a cut across the plate
      strokes(c, 'ink', t, g + 0.004, [[lerp(lower(FRONT - 0.5), upper, 0.15), lerp(lower(FRONT - 0.3), upper, 0.6), FRONT - 0.62, FRONT - 0.2]], { width: 0.0019 });
    }
  },
});

registerPart({
  id: 'torc',
  slot: 'neck',
  ...filed('ancient | medieval norse'),
  label: 'Torc',
  channels: {
    main: { label: 'Twisted ring', color: '#c9a44a', kind: 'metal' },
    ends: { label: 'Terminals', color: '#e0c060', kind: 'metal' },
    gem: { label: 'Inlay', color: '#2a6a8a', kind: 'plastic' },
  },
  build(c) {
    const t = c.t.torso;
    const r = 0.0068;
    const bare = !c.wears('top') || c.has('top', 'lowneck') || c.has('top', 'open');
    const gB = (bare ? 0.002 : topLayer(c)) + r;
    const gF = (c.wears('top') && !c.has('top', 'lowneck') ? frontLayer(c) : 0.002) + r;
    // a heavy ring of twisted rods, open at the throat; it rests on the collar bones
    const open = 0.3;
    const pts: Vector3[] = [];
    const skins: Skin[] = [];
    const n = 28;
    const short = c.torn ? 0.1 : 0;
    for (let i = 0; i <= n; i++) {
      const th = FRONT + lerp(open, TAU - open - short * TAU, i / n);
      const front = Math.pow(Math.max(0, Math.cos(th - FRONT)), 2);
      const tt = t.m('neckBase', 0.006 - 0.02 * front);
      pts.push(chestAt(c, tt, th, lerp(gB, gF, smoothstep(0.1, 0.6, front))).p);
      skins.push(skinAt(t, tt));
    }
    sweep(c.m('main'), pts, (f) => r * (1 + 0.16 * Math.sin(f * 150)), (_q, f) => skins[Math.round(f * n)], { cols: 7 });
    [0, n].forEach((i, j) => {
      if (c.ragged && j === 1) return;
      const dir = pts[i].clone().sub(pts[i === 0 ? 1 : n - 1]).normalize();
      const p = pts[i].clone().addScaledVector(dir, 0.008);
      ball(c.m('ends'), facing(p, dir, [0.0125, 0.0125, 0.0115]), skins[i], { rows: 5, cols: 8 });
      ball(c.m('gem'), facing(p.clone().addScaledVector(dir, 0.0085), dir, [0.0066, 0.0066, 0.0045]), skins[i], { rows: 3, cols: 6 });
      sweep(c.m('ends'), [pts[i].clone().addScaledVector(dir, -0.012), pts[i].clone().addScaledVector(dir, -0.004)], r * 1.3, skins[i], { cols: 7 });
    });
  },
});

// ---- cape ------------------------------------------------------------------------------

registerPart({
  id: 'furcloak',
  slot: 'cape',
  ...filed('prehistoric | medieval renaissance norse steppe'),
  label: 'Fur-collared cloak',
  channels: {
    main: { label: 'Wool', color: '#3d4a3a', kind: 'cloth' },
    lining: { label: 'Lining', color: '#2a2622', kind: 'cloth' },
    fur: { label: 'Fur collar', color: '#6b5a48', kind: 'fur' },
    clasp: { label: 'Clasps & chain', color: '#b5ad98', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const d = c.d;
    const t = c.t.torso;
    const hem = c.torn ? (a: number) => 0.72 + 0.2 * noise1(a * 7 + 3) + 0.1 * noise1(a * 23) : c.ragged ? (a: number) => 0.95 + 0.05 * noise1(a * 19) : undefined;
    const k = cloak(c, 'main', 'lining', { hemY: d.ankleY + d.legL * 0.32, hemW: 0.36, folds: 3, foldDepth: 0.03, lean: 0.085, hemFn: hem, ink: 'ink' });
    // a shaggy pelt lies round the shoulders, deepest at the back
    const pile = (th: number, kk: number) => 0.027 + 0.01 * noise1(th * 9 + kk * 5) + 0.006 * noise1(th * 31);
    c.loft('fur', 'torso', {
      from: (th) => k.edge(th) - (0.022 + 0.02 * Math.max(0, -Math.sin(th))) / t.length,
      to: t.m('neckBase', 0.022),
      steps: 7,
      cols: 30,
      warp: (p, kk, th, tt) => {
        k.yoke(tt, th, pile(th, kk) * Math.pow(Math.max(0, Math.sin(Math.PI * kk)), 0.45) - 0.004, p);
      },
    });
    // tufts along its lower edge
    for (let i = 0; i < 22; i++) {
      if (c.torn && i % 4 === 1) continue;
      const th = (i / 22) * TAU + 0.1;
      const tt = k.edge(th) - (0.014 + 0.02 * Math.max(0, -Math.sin(th))) / t.length;
      const a = k.yoke(tt, th, 0.014, new Vector3());
      const b = k.yoke(tt - 0.03 / t.length, th + 0.05, 0.004, new Vector3());
      sweep(c.m('fur'), [a, a.clone().lerp(b, 0.6).add(new Vector3(0, 0, 0)), b], (f) => 0.012 * (1 - 0.8 * f), skinAt(t, tt), { cols: 5, caps: true });
    }
    // two round clasps on the chest and a chain between them
    const ends: Vector3[] = [];
    for (const s of [1, -1]) {
      const th = FRONT + s * 0.5;
      const tt = k.edge(th) + 0.004 / t.length;
      const p = k.yoke(tt, th, 0.03, new Vector3());
      const nn = new Vector3();
      t.surf(tt, th, new Vector3(), nn);
      ball(c.m('clasp'), facing(p, nn, [0.019, 0.019, 0.007]), c.rigid('Chest'), { rows: 4, cols: 10 });
      ends.push(p.clone().addScaledVector(nn, 0.004));
    }
    if (!c.torn) {
      const mid = ends[0].clone().lerp(ends[1], 0.5).add(new Vector3(0, -0.022, 0.012));
      sweep(c.m('clasp'), [ends[0], ends[0].clone().lerp(mid, 0.6).add(new Vector3(0, -0.006, 0)), mid, ends[1].clone().lerp(mid, 0.6).add(new Vector3(0, -0.006, 0)), ends[1]], (f) => 0.0036 + 0.001 * Math.sin(f * 60), c.rigid('Chest'), { cols: 5 });
    }
  },
});

// ---- belts -----------------------------------------------------------------------------

registerPart({
  id: 'shawl',
  slot: 'cape',
  ...filed('ancient medieval-modern wasteland'),
  label: 'Shawl',
  frame: 'feminine',
  channels: {
    main: { label: 'Wool', color: '#8a4a3c', kind: 'knit' },
    trim: { label: 'Border & fringe', color: '#d9c9a3', kind: 'knit' },
    ink: INK,
  },
  build(c) {
    const d = c.d;
    const t = c.t.torso;
    const L = t.length;
    // a square folded cornerwise: round the shoulders, a point down the back, the ends knotted on the breast
    const hemY = d.hipY + 0.1;
    const cut = (a: number) => 1 - 0.8 * Math.pow(Math.abs(a), 1.15) - (c.torn ? 0.16 * smoothstep(0.1, 0.6, a) : 0) - (c.ragged ? 0.03 * noise1(a * 9 + 2) : 0);
    const k = cloak(c, 'main', 'main', { hemY, hemW: 0.21, folds: 2, foldDepth: 0.01, lean: 0.03, hemFn: cut, cols: 22, ink: 'ink', noYoke: true });
    const skinOf = capeSkin(c);
    const bySkin = (p: Vector3) => skinOf(p.y);
    // a woven border inside the two edges, and the fringe hanging from them
    sheet(c.m('trim'), 2, c.n(32), (u, v, out) => k.point(u * 1.9 - 0.95, lerp(0.8, 0.9, v), -0.0014, out), bySkin, new Vector3(0, 0, -1));
    const N = c.ragged ? 11 : 17;
    for (let i = 0; i < N; i++) {
      const a = lerp(-0.92, 0.92, i / (N - 1));
      if (c.torn && a > 0.1 && a < 0.6) continue;
      const p0 = k.point(a, 0.985, -0.001, new Vector3());
      const len = 0.03 + 0.008 * noise1(i * 3.7);
      sweep(c.m('trim'), [p0, p0.clone().add(new Vector3(0.002 * Math.sin(i * 2.3), -len * 0.55, -0.002)), p0.clone().add(new Vector3(0.004 * Math.sin(i * 2.3), -len, 0))], (f: number) => 0.0032 * (1 - 0.5 * f), bySkin, { caps: true, cols: 4 });
    }
    // it lies round the neck and over the point of each shoulder, a little way down the arm
    const dr = drape(c, k.gap + 0.0015, Math.max(k.gap, armGapH(c) + 0.004) + 0.001, 0.1);
    const reach = (phi: number) => 0.13 + 0.075 * smoothstep(0.45, 0.95, Math.abs(Math.cos(phi))) + 0.025 * near(phi, BACK, 1.2) - 0.02 * near(phi, FRONT, 0.7) + (c.ragged ? 0.014 * noise1(phi * 9) : 0);
    drapeSheet(c, 'main', dr, () => 0, reach, (phi, v) => 0.0022 * Math.sin(v * 9 + 1.5 * Math.cos(phi * 2)) * v, { rows: 11, cols: 72 });
    // the two ends come down over the collarbones to a knot, and hang a hand's length below it
    const tK = t.m('chest', 0.075);
    const gap = k.gap + 0.002;
    for (const sgn of [1, -1]) strip(c, 'main', (f) => FRONT + sgn * lerp(0.62, 0.05, Math.pow(f, 0.8)), k.edge(FRONT + sgn * 0.62) + 0.01 / L, tK, gap, (f) => lerp(0.1, 0.05, f), 0.006);
    t.surf(tK, FRONT, _p, _n);
    ball(c.m('main'), xf([_p.x + _n.x * (gap + 0.012), _p.y + _n.y * (gap + 0.012), _p.z + _n.z * (gap + 0.012)], [0, 0, 0], [0.024, 0.018, 0.014]), c.rigid('Chest'), { rows: 6, cols: 10 });
    const drop = c.torn ? 0.06 : 0.115;
    for (const sgn of [1, -1]) {
      const th = (f: number) => FRONT + sgn * (0.035 + 0.075 * f);
      const t1 = tK - (drop * (sgn > 0 ? 1 : 0.86)) / L;
      const l = hangStrip(c, 'main', th, tK - 0.004 / L, t1, gap + 0.005, (f) => 0.036 + 0.026 * f, 0.005);
      fringe(c, 'trim', l, (tK - t1) * L, c.ragged ? 2 : 5, 0.031, 0.026);
    }
  },
});

registerPart({
  id: 'sash',
  slot: 'belt',
  ...filed('ancient medieval-steam'),
  label: 'Sash',
  channels: {
    main: { label: 'Cloth', color: '#a8322a', kind: 'cloth' },
    trim: { label: 'Fringe', color: '#e0b84a', kind: 'cloth' },
    ink: INK,
  },
  build(c) {
    const y = c.d.hipY + 0.088;
    const at = belt(c, 'main', { y, width: 0.092, thick: 0.0065, extra: 0.002 });
    const torso = c.t.torso;
    // the folds of a long cloth wound twice round
    for (const dy of [0.022, -0.004, -0.026]) {
      const pts: Vector3[] = [];
      for (let i = 0; i <= 40; i++) {
        const th = (i / 40) * TAU;
        pts.push(at(th, 0.0006, dy + 0.007 * Math.sin(th * 2 + dy * 90)).p);
      }
      sweep(c.m('ink'), pts.slice(dy === -0.004 ? 6 : 0, dy === 0.022 ? 30 : 41), 0.0011, hipSkin(c, pts[0]), { cols: 3 });
    }
    // knotted on the left hip, the two ends hanging down the thigh
    const th = 28 * DEG;
    const k = at(th, 0.006, 0);
    const hips = c.rigid('Hips');
    ball(c.m('main'), facing(k.p, k.n, [0.03, 0.034, 0.02]), hips, { rows: 6, cols: 10, warp: (q) => void (q.x *= 1 + 0.25 * Math.sin(q.y * 4)) });
    sweep(c.m('ink'), [at(th - 0.1, 0.022, 0.016).p, at(th, 0.027, -0.002).p, at(th + 0.1, 0.022, -0.018).p], 0.0012, hips, { cols: 3 });
    const sk = belted(c, 'LeftBelt', k.p.y - 0.02, 0.05);
    [0, 1].forEach((i) => {
      if (c.torn && i === 1) return;
      const len = (i ? 0.2 : 0.27) * (c.ragged && !i ? 0.8 : 1);
      const dth = i ? 0.13 : -0.1;
      const top = at(th + dth * 0.3, 0.008, -0.022);
      const out = top.n.clone().setY(0).normalize();
      const side = new Vector3().crossVectors(Y, out).normalize();
      const P = (f: number) => overSkirts(c, top.p.clone().add(new Vector3(0, -len * f, 0)).addScaledVector(side, (i ? -1 : 1) * 0.03 * f).addScaledVector(out, 0.012 * Math.sin(f * 2.4) + (c.has('top', 'skirted') ? 0.015 * f : 0)), 0.006 + 0.006 * f);
      const pts = [0, 0.25, 0.5, 0.75, 1].map(P);
      sweep(c.m('main'), pts, (f) => [0.024 + 0.012 * f, 0.004], sk, { cols: 6, up: side });
      sweep(c.m('ink'), [0.1, 0.4, 0.8].map((f) => P(f).addScaledVector(out, 0.0045)), 0.001, sk, { cols: 3 });
      if (c.ragged) return;
      // a fringed end
      for (let j = 0; j < 6; j++) {
        const e = P(1).addScaledVector(side, lerp(-0.03, 0.03, j / 5));
        sweep(c.m('trim'), [e, e.clone().add(new Vector3(0.002 * Math.cos(j * 2), -0.03, 0))], 0.0028, sk, { cols: 4, caps: true });
      }
    });
    void torso;
  },
});

registerPart({
  id: 'swordbelt',
  slot: 'belt',
  ...filed('ancient medieval-steam'),
  label: 'Ring belt',
  channels: {
    main: { label: 'Belt', color: '#4a3020', kind: 'leather' },
    edge: { label: 'Tooled edges', color: '#2e1f15', kind: 'leather' },
    metal: { label: 'Ring & studs', color: '#b5ad98', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const y = c.d.hipY + 0.074;
    const W = 0.058;
    const at = belt(c, 'main', { y, width: W, thick: 0.0055 });
    const hips = c.rigid('Hips');
    // tooled borders
    for (const dy of [W / 2 - 0.006, -W / 2 + 0.006]) {
      const pts: Vector3[] = [];
      for (let i = 0; i < 40; i++) pts.push(at((i / 40) * TAU, 0.0002, dy).p);
      sweep(c.m('edge'), pts, 0.003, (p) => hipSkin(c, p), { closed: true, cols: 4 });
    }
    // a big ring for a buckle: the belt end is passed through, knotted round itself and left to hang
    const f = at(FRONT, 0.004, 0);
    const M = facing(f.p, f.n);
    const ring: Vector3[] = [];
    for (let i = 0; i < 16; i++) ring.push(new Vector3(Math.cos((i / 16) * TAU) * 0.036, Math.sin((i / 16) * TAU) * 0.036, 0.002).applyMatrix4(M));
    sweep(c.m('metal'), ring, 0.0062, hips, { closed: true, cols: 6 });
    const P = (x: number, yy: number, z: number) => new Vector3(x, yy, z).applyMatrix4(M);
    sweep(c.m('main'), [P(0.05, 0, 0.002), P(0.03, 0.004, 0.009), P(0.008, 0.01, 0.012), P(-0.006, 0, 0.014)], () => [0.019, 0.0032], hips, { cols: 5, up: new Vector3(0, 1, 0) });
    const len = c.torn ? 0.07 : 0.2;
    const sk = belted(c, 'BeltFront', f.p.y - 0.01, 0.04);
    const lean = c.has('top', 'skirted') ? 0.02 : 0.006;
    sweep(c.m('main'), [P(-0.006, 0.012, 0.013), P(-0.01, -0.03, 0.016), overSkirts(c, P(-0.006, -len * 0.5, 0.012 + lean * 0.5), 0.005), overSkirts(c, P(0, -len, 0.008 + lean), 0.005)], (ff) => [0.019 * (1 - 0.25 * smoothstep(0.85, 1, ff)), 0.0032], sk, { cols: 5, caps: true, up: new Vector3(1, 0, 0).transformDirection(M) });
    if (!c.torn) ball(c.m('metal'), facing(overSkirts(c, P(0, -len + 0.012, 0.012 + lean), 0.009), f.n, [0.012, 0.016, 0.004]), sk, { rows: 4, cols: 8 });
    // studs round the rest
    const n = 12;
    for (let i = 0; i < n; i++) {
      const th = FRONT + 0.5 + ((i + 0.5) / n) * (TAU - 1);
      if (c.ragged && (i === 3 || i === 8 || i === 9)) continue;
      const p = at(th, 0.0005, 0);
      stud(c.m('metal'), p.p, p.n, 0.0062, hipSkin(c, p.p), 0.004);
    }
  },
});

// ---- harness ---------------------------------------------------------------------------

registerPart({
  id: 'baldric',
  slot: 'harness',
  ...filed('ancient renaissance sail'),
  label: 'Baldric',
  channels: {
    main: { label: 'Strap', color: '#5a2e22', kind: 'leather' },
    edge: { label: 'Edges', color: '#2e1f15', kind: 'leather' },
    metal: { label: 'Buckle & studs', color: '#c9a44a', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const d = c.d;
    const gap = topGap(c) + (c.has('cape') ? 0.016 : 0.004);
    const HW = 0.034;
    // right shoulder to left hip and round the back
    const th0 = 172 * DEG;
    const yHi = d.shoulderY + 0.046;
    const yLo = d.hipY + 0.11;
    const yc = (yHi + yLo) / 2;
    const A = (yHi - yLo) / 2;
    const at = (th: number, off = 0) => onTorso(c, th, yc + A * Math.cos(th - th0), gap + off);
    const pts: Pt[] = [];
    const n = 44;
    for (let i = 0; i < n; i++) pts.push(at((i / n) * TAU));
    const sk = torsoSkin(c);
    ribbon(c.m('main'), pts, HW, 0.0042, sk, true);
    // darker edges, a keeper and a big buckle on the chest
    for (const s of [1, -1]) {
      const e: Vector3[] = [];
      for (let i = 0; i < n; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % n];
        const tan = b.p.clone().sub(a.p).normalize();
        const side = new Vector3().crossVectors(a.n, tan).normalize();
        e.push(a.p.clone().addScaledVector(side, s * (HW - 0.004)).addScaledVector(a.n, 0.0036));
      }
      sweep(c.m('edge'), e, 0.0034, sk, { closed: true, cols: 4 });
    }
    const dirAt = (th: number) => at(th + 0.03).p.sub(at(th - 0.03).p).normalize();
    const bTh = FRONT + 0.2;
    const b = at(bTh, 0.004);
    const along2 = dirAt(bTh);
    const side = new Vector3().crossVectors(b.n, along2).normalize();
    const M = new Matrix4().makeBasis(side, along2, b.n).setPosition(b.p);
    const P = (x: number, yy: number, z = 0) => new Vector3(x, yy, z).applyMatrix4(M);
    const w = HW + 0.008;
    sweep(c.m('metal'), [P(-w, -0.026, 0.002), P(w, -0.026, 0.002), P(w, 0.026, 0.002), P(-w, 0.026, 0.002)], 0.0052, sk, { closed: true, cols: 5 });
    sweep(c.m('metal'), [P(0, -0.026, 0.004), P(0, 0.03, 0.007)], 0.0034, sk, { cols: 4, caps: true });
    sweep(c.m('edge'), [P(-w + 0.003, 0.05, 0.003), P(w - 0.003, 0.05, 0.003)], () => [0.008, 0.003], sk, { cols: 4, up: along2 });
    // studs down the chest, and a pointed strap end
    for (let i = 0; i < 5; i++) {
      if (c.ragged && (i === 1 || i === 3)) continue;
      const p = at(bTh - 0.32 - i * 0.2, 0.0042);
      if (p.p.z > 0) stud(c.m('metal'), p.p, p.n, 0.0062, sk(p.p), 0.004);
    }
    if (c.torn) {
      // slashed halfway through, front and back
      for (const th of [FRONT - 0.5, FRONT + 3.3]) {
        const p = at(th, 0.0046);
        const t2 = dirAt(th);
        const s2 = new Vector3().crossVectors(p.n, t2).normalize();
        sweep(c.m('ink'), [p.p.clone().addScaledVector(s2, HW), p.p.clone().addScaledVector(s2, HW * 0.2).addScaledVector(t2, 0.012), p.p.clone().addScaledVector(s2, -HW * 0.3).addScaledVector(t2, 0.006)], (f) => 0.0024 * (1 - 0.7 * f), sk, { cols: 3, caps: true });
      }
    }
  },
});

// ---- arms & legs -----------------------------------------------------------------------

registerPart({
  id: 'vambraces',
  slot: 'arms',
  ...filed('ancient | medieval renaissance europe'),
  label: 'Vambraces',
  channels: {
    main: { label: 'Plate', color: '#8d9299', kind: 'metal' },
    trim: { label: 'Edges', color: '#b08d45', kind: 'metal' },
    strap: { label: 'Straps', color: '#33261c', kind: 'leather' },
    rivets: { label: 'Rivets', color: '#d6d2c4', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const arm = c.t.armL;
    const AL = arm.length;
    const g = armGapH(c, true);
    const gUp = armGapH(c, false);
    const BACKSIDE = 180 * DEG;
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      const lost = c.torn && sgn > 0;
      const t0 = arm.m('elbow', 0.05);
      const t1 = arm.m('wrist', -0.014);
      // a gutter-shaped plate over the outside of the forearm, flared at the elbow end
      const W = 1.75;
      const off = (k: number, th: number) => {
        const x = angDiff(th, 90 * DEG + (BACKSIDE - 90 * DEG) * 0.5) / W;
        return g + 0.005 + 0.006 * Math.pow(Math.max(0, 1 - x * x), 0.4) + 0.006 * smoothstep(0.2, 0, k) + 0.002 * smoothstep(0.85, 1, k);
      };
      const mid = 135 * DEG;
      c.loft('main', tube, { from: t0, to: t1, theta: [mid - W, mid + W], rows: 22, cols: 14, lipStart: 0.005, lipEnd: 0.004, offset: off });
      for (const f of [0, 1]) piping(c, 'trim', tube, (u) => [lerp(t0, t1, f), mid + lerp(-W, W, u)], off(f, mid) - 0.002 + (f ? 0 : 0.001), 0.0042, 12, 5);
      // a ridge along it, and two straps round the inside
      strokes(c, 'ink', tube, off(0.5, mid) + 0.0012, [[lerp(t0, t1, 0.1), lerp(t0, t1, 0.9), mid, mid]], { width: 0.0014, taper: false });
      for (const f of [0.25, 0.75]) {
        if (c.ragged && f > 0.5 && sgn < 0) continue;
        const t = lerp(t0, t1, f);
        const hw = 0.009 / AL;
        c.loft('strap', tube, { from: t - hw, to: t + hw, steps: 3, theta: [mid + W - 0.1, mid + TAU - W + 0.1], cols: 10, offset: (k) => g - 0.004 + 0.0026 * Math.sin(Math.PI * k) });
        rivets(c, 'rivets', tube, t, [mid - W + 0.25, mid + W - 0.25], off(f, mid - W + 0.25) + 0.001, 0.0042);
      }
      if (lost) return;
      // the elbow cop: a domed cap with a fan to guard the joint
      const te = arm.m('elbow', -0.004);
      const e = on(tube, te, BACKSIDE, Math.max(g, gUp) + 0.004);
      const sk = skinAt(tube, arm.m('elbow', 0.03));
      const axis = on(tube, te + 0.03 / AL, BACKSIDE, 0).p.sub(on(tube, te - 0.03 / AL, BACKSIDE, 0).p).normalize();
      const M = new Matrix4().makeBasis(new Vector3().crossVectors(axis, e.n).normalize(), axis, e.n).setPosition(e.p);
      ball(c.m('main'), M.clone().multiply(xf([0, 0, -0.012], [0, 0, 0], [0.043, 0.046, 0.03])), sk, { rows: 6, cols: 12, warp: (q) => void (q.z < -0.2 && (q.z = -0.2)) });
      ball(c.m('trim'), M.clone().multiply(xf([0, 0, 0.014], [0, 0, 0], [0.012, 0.012, 0.008])), sk, { rows: 4, cols: 8 });
      const rim: Vector3[] = [];
      for (let i = 0; i < 14; i++) rim.push(new Vector3(Math.cos((i / 14) * TAU) * 0.043, Math.sin((i / 14) * TAU) * 0.046, -0.017).applyMatrix4(M));
      sweep(c.m('trim'), rim, 0.0036, sk, { closed: true, cols: 4 });
    });
  },
});

registerPart({
  id: 'greaves',
  slot: 'legs',
  ...filed('ancient | medieval renaissance europe | medieval-sail eastasia'),
  label: 'Greaves',
  channels: {
    main: { label: 'Plate', color: '#8d9299', kind: 'metal' },
    trim: { label: 'Edges', color: '#b08d45', kind: 'metal' },
    strap: { label: 'Straps', color: '#33261c', kind: 'leather' },
    rivets: { label: 'Rivets', color: '#d6d2c4', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const leg = c.t.legL;
    const LL = leg.length;
    const tall = ['buckled', 'wrapped'].includes(c.wears('boots')?.id ?? '') ? 0.004 : 0;
    const g = shinGap(c) + tall;
    const gk = legGap(c, false);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const lost = c.torn && sgn < 0;
      const t0 = leg.m('knee', 0.07);
      const t1 = leg.m('ankle', -0.05);
      const W = 1.5;
      // shaped to the shin: a keel down the front, swelling over the calf, flared at the ankle
      const off = (k: number, th: number) => {
        const x = angDiff(th, FRONT) / W;
        return g + 0.0045 + 0.0075 * Math.pow(Math.max(0, 1 - x * x), 0.35) + 0.004 * Math.max(0, 1 - Math.abs(x) * 5) + 0.004 * smoothstep(0.1, 0, k) + 0.004 * smoothstep(0.86, 1, k);
      };
      c.loft('main', tube, { from: t0, to: t1, theta: [FRONT - W, FRONT + W], rows: 26, cols: 14, lipStart: 0.006, lipEnd: 0.005, offset: off });
      for (const f of [0, 1]) piping(c, 'trim', tube, (u) => [lerp(t0, t1, f), FRONT + lerp(-W, W, u)], off(f, FRONT + W) - 0.001, 0.0046, 12, 5);
      for (const f of [0.22, 0.76]) {
        if (c.ragged && f > 0.5 && sgn > 0) continue;
        const t = lerp(t0, t1, f);
        strap(c, 'strap', tube, t - 0.011 / LL, t + 0.011 / LL, g, 0.0034);
        rivets(c, 'rivets', tube, t, [FRONT - W + 0.3, FRONT + W - 0.3], off(f, FRONT - W + 0.3) + 0.001, 0.0046);
      }
      if (c.ragged) strokes(c, 'ink', tube, off(0.45, FRONT - 0.3) + 0.001, [[lerp(t0, t1, 0.35), lerp(t0, t1, 0.5), FRONT - 0.5 * sgn, FRONT - 0.2 * sgn], [lerp(t0, t1, 0.44), lerp(t0, t1, 0.56), FRONT - 0.1 * sgn, FRONT - 0.32 * sgn]], { width: 0.0016 });
      if (lost) return;
      // the knee cop, with a wing on the outside
      const tk = leg.m('knee', 0);
      const e = on(tube, tk, FRONT, Math.max(g, gk) + 0.004);
      const sk = skinAt(tube, leg.m('knee', 0.03));
      const M = facing(e.p, e.n);
      ball(c.m('main'), M.clone().multiply(xf([0, 0.004, -0.02], [0, 0, 0], [0.052, 0.06, 0.04])), sk, { rows: 6, cols: 12, warp: (q) => void (q.z < -0.1 && (q.z = -0.1)) });
      sweep(c.m('trim'), [[-0.9, 0.03], [-0.5, 0.008], [0, 0], [0.5, 0.008], [0.9, 0.03]].map(([x, z]) => new Vector3(x * 0.052, 0.004, 0.02 - z).applyMatrix4(M)), 0.004, sk, { cols: 4, caps: true });
      ball(c.m('main'), M.clone().multiply(xf([sgn * 0.052, 0.004, -0.03], [0, sgn * 1.1, 0], [0.03, 0.036, 0.006])), sk, { rows: 4, cols: 10 });
      const hw = 0.009 / LL;
      c.loft('strap', tube, { from: tk - hw, to: tk + hw, steps: 3, theta: [FRONT + 1.2, FRONT + TAU - 1.2], cols: 12, offset: (k) => Math.max(g, gk) + 0.002 + 0.0026 * Math.sin(Math.PI * k) });
    });
  },
});

// ---- presets ---------------------------------------------------------------------------

/** Original characters dressed from this file, mixed with the base catalogue. */
export const HISTORIC_PRESETS: Record<string, FlexoidConfig> = {
  // a forester who lives in what he made himself
  // knows forty songs, thirty of them about the same girl, and is owed supper in every inn on the road
  Minstrel: {
    features: 'long',
    build: 'slight',
    body: { height: 1.76, shoulders: 0.95, waist: 0.92, legs: 1.03 },
    colors: { skin: '#e8c3a2', hair: '#3a2416', eyes: '#3f6a8a' },
    face: { brows: 'thin', mouth: 'smile', lines: 'none' },
    parts: {
      hair: 'long',
      hat: { id: 'feathered', colors: { main: '#7a2a3a', feather: '#e6d9b0' } },
      top: { id: 'doublet', colors: { main: '#7a2a3a', slash: '#d9b24a' } },
      bottom: { id: 'hose', colors: { left: '#d9b24a', right: '#7a2a3a' } },
      boots: 'lowshoes',
      back: 'lute',
    },
  },
  Woodsman: {
    features: 'square',
    body: { height: 1.8, shoulders: 1.04, chest: 1.0, waist: 0.94, arms: 1.05, legs: 1.02, jaw: 1.02, noseSize: 1.1 },
    colors: { skin: '#d39c75', hair: '#7a4a26', eyes: '#4f7a4a' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', stubble: 'light', lines: 'light' },
    condition: 'worn',
    parts: {
      hair: 'short',
      beard: 'chops',
      hat: { id: 'feathered', colors: { main: '#4a5f33', feather: '#c9772a' } },
      top: { id: 'peasant', colors: { main: '#d6cbb0', jerkin: '#5a4a2c', cord: '#8a7448' } },
      bottom: { id: 'hose', colors: { left: '#5a4a32', right: '#3f5a3a', lace: '#d6cbb0' } },
      boots: { id: 'wrapped', colors: { main: '#8a7a5c', cord: '#3a2a1c' } },
      gloves: { id: 'fingerless', colors: { main: '#4a3524' } },
      back: { id: 'bow', colors: { main: '#9a6a34' } },
      belt: { id: 'swordbelt', colors: { main: '#3f2c1e', metal: '#a8905e' } },
      hip: { id: 'pouches', colors: { purse: '#4f5f3a' } },
      neck: { id: 'torc', colors: { main: '#8a6a3a', ends: '#b08d45', gem: '#3f6a3a' } },
      arms: 'wraps',
    },
  },
  // a town's hired spear, in the town's colours
  Footman: {
    features: 'round',
    body: { height: 1.88, shoulders: 1.16, chest: 1.14, waist: 1.04, belly: 0.2, arms: 1.18, legs: 1.12, jaw: 1.14, hands: 1.08 },
    colors: { skin: '#e8b592', hair: '#3a2618', eyes: '#3d6b8c' },
    face: { brows: 'angry', eyes: 'narrow', mouth: 'frown', stubble: 'heavy', lines: 'heavy' },
    condition: 'worn',
    parts: {
      hair: 'buzz',
      beard: 'moustache',
      hat: 'kettle',
      top: { id: 'hauberk', colors: { tabard: '#2f4a7a', stripe: '#e6e1d2' } },
      bottom: { id: 'breeches', colors: { main: '#4a4038', stocking: '#2f4a7a' } },
      boots: { id: 'buckled', colors: { main: '#2b2320', cuff: '#4a3524' } },
      gloves: { id: 'gauntlets' },
      neck: 'gorget',
      shoulders: 'pauldrons',
      arms: 'vambraces',
      legs: 'greaves',
      belt: 'swordbelt',
      hip: { id: 'scabbard', colors: { scabbard: '#2f3a52' } },
      back: { id: 'shield' },
    },
  },
  // a blade for hire with expensive tastes
  Duelist: {
    features: 'heart',
    body: { height: 1.76, bust: 0.36, waist: 0.84, hips: 1.02, shoulders: 0.94, arms: 0.98, legs: 1.06, legLength: 1.05, jaw: 0.86, eyeSize: 1.08, noseSize: 0.85 },
    colors: { skin: '#eec1a0', hair: '#16110e', eyes: '#5a4a8a', mouth: '#a8424a' },
    face: { lashes: 'full', brows: 'thin', eyes: 'tall', mouth: 'smile', lines: 'none' },
    parts: {
      hair: 'ponytail',
      hat: { id: 'tricorn', colors: { main: '#231f2b', trim: '#c9a94e', cockade: '#2f6a8a', feather: '#f2ecdc' } },
      mask: { id: 'domino', colors: { main: '#231f2b', ribbon: '#2f6a8a', gem: '#7ac0e0' } },
      top: { id: 'doublet', colors: { main: '#2f5a7a', slash: '#f2ecdc', trim: '#1b2531', buttons: '#c9a94e' } },
      bottom: { id: 'breeches', colors: { main: '#2b2a33', stocking: '#f2ecdc', buckle: '#c9a94e' } },
      boots: { id: 'tall', colors: { main: '#2b2320' } },
      gloves: { id: 'long', colors: { main: '#e6dcc4' } },
      neck: 'jabot',
      harness: { id: 'baldric', colors: { main: '#6a2a2a' } },
      hip: { id: 'scabbard', colors: { scabbard: '#2b2a33', metal: '#c9a94e', grip: '#6a2a2a' } },
      cape: { id: 'capelet', colors: { main: '#6a2a2a', lining: '#c9a94e' } },
    },
  },
  // a raider from the cold coast: everything he owns has been in a fight
  Reaver: {
    features: 'lean',
    body: { height: 2.0, shoulders: 1.32, chest: 1.3, waist: 1.12, belly: 0.1, arms: 1.5, legs: 1.26, jaw: 1.24, hands: 1.16, headSize: 0.96, noseSize: 1.2 },
    colors: { skin: '#c98f68', hair: '#b83a2a', eyes: '#7a8a5a' },
    face: { brows: 'angry', eyes: 'narrow', mouth: 'frown', stubble: 'heavy', lines: 'heavy' },
    condition: 'torn',
    parts: {
      hair: 'long',
      beard: 'full',
      bottom: { id: 'loincloth', colors: { main: '#6a3f2a', trim: '#b08d45' } },
      boots: { id: 'wrapped', colors: { main: '#6b5a48', cord: '#2e2219' } },
      shoulders: { id: 'mantle', colors: { fur: '#4a4038' } },
      neck: { id: 'torc', condition: 'worn' },
      back: { id: 'axe', condition: 'ragged' },
      belt: { id: 'heavy' },
      hip: 'horn',
      arms: 'wraps',
      legs: { id: 'greaves', colors: { main: '#5d6166', trim: '#4a3524' } },
      wear: 'battered',
    },
  },
  // nobody asks what is under the mask, or in the flasks
  PlagueDoctor: {
    features: 'long',
    body: { height: 1.82, shoulders: 0.9, chest: 0.9, waist: 0.86, arms: 0.9, legs: 0.94, legLength: 1.05, neckLength: 1.1 },
    colors: { skin: '#f6d7c0', hair: '#9a9a9a', eyes: '#4a3222' },
    face: { brows: 'worried', eyes: 'sleepy', mouth: 'neutral', lines: 'heavy' },
    condition: 'ragged',
    parts: {
      hair: 'short',
      hat: { id: 'cowboy', colors: { main: '#1e1b1a', band: '#3b2f27' } },
      mask: 'plague',
      top: { id: 'coat', colors: { main: '#231f1e', shirt: '#4a4038', trim: '#3b2f27' } },
      bottom: { id: 'breeches', colors: { main: '#1e1b1a', stocking: '#3b3532', band: '#3b2f27' } },
      boots: { id: 'buckled', colors: { main: '#1b1614', cuff: '#2b2320', buckle: '#8a7a5c' } },
      gloves: { id: 'long', colors: { main: '#3b2f27' } },
      neck: { id: 'amulet', colors: { gem: '#b6f04a' } },
      belt: { id: 'swordbelt', colors: { main: '#3b2f27', metal: '#8a7a5c' } },
      hip: { id: 'potions', colors: { red: '#b6f04a', green: '#e0a22b', blue: '#c04ae0' }, condition: 'worn' },
      back: { id: 'staff', colors: { crystal: '#b6f04a', wrap: '#3b2f27' } },
    },
  },
  // buys in one town, sells in the next, and haggles in both
  Caravaneer: {
    features: 'hawk',
    body: { height: 1.68, shoulders: 1.05, chest: 1.16, waist: 1.42, hips: 1.24, belly: 0.8, arms: 1.24, legs: 1.24, jaw: 1.1 },
    colors: { skin: '#96603f', hair: '#16110e', eyes: '#4a3222' },
    face: { brows: 'thick', eyes: 'round', mouth: 'smile', stubble: 'light', lines: 'light' },
    parts: {
      beard: 'goatee',
      hat: { id: 'turban', colors: { main: '#e6dcc0', cap: '#2f6a6a', jewel: '#c0392b' } },
      mask: { id: 'veil', colors: { main: '#2f6a6a', trim: '#c9a94e' } },
      top: { id: 'kimono', colors: { main: '#c9772a', trim: '#7a3a1c', sash: '#2f6a6a', under: '#f2ecdc' } },
      bottom: { id: 'breeches', colors: { main: '#e6dcc0', stocking: '#e6dcc0', band: '#7a3a1c' } },
      boots: { id: 'sandals' },
      neck: { id: 'amulet', colors: { gem: '#ffb84a', beads: '#2f6a6a' } },
      belt: { id: 'sash', colors: { main: '#2f6a6a', trim: '#c9a94e' } },
      hip: { id: 'lantern', colors: { metal: '#8a6a3a' } },
      back: { id: 'bedroll', colors: { main: '#8a2f3a', stripe: '#e6dcc0' } },
      shoulders: { id: 'epaulettes', colors: { main: '#c9a94e', board: '#2f6a6a' } },
    },
  },
  // knows every stone of the glen, and whose grandfather stole which cow from whom
  Clansman: {
    features: 'heavy',
    build: 'athletic',
    body: { height: 1.84, shoulders: 1.12, chest: 1.12, arms: 1.1, legs: 1.08, jaw: 1.1 },
    colors: { skin: '#e8b79a', hair: '#a8481e', eyes: '#4a6a7a' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    parts: {
      hair: 'long',
      beard: 'full',
      hat: { id: 'beret', colors: { main: '#22304a' } },
      top: { id: 'tunic', colors: { main: '#d9cfb8' } },
      bottom: { id: 'kilt', colors: { main: '#2f4a3a', stripe: '#8a2f2a' } },
      boots: 'lowshoes',
      belt: 'heavy',
      hip: 'sporran',
      legs: 'wraps',
      back: 'shield',
    },
  },
};
