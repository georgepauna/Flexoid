import { Vector3 } from 'three';
import { DEG, lerp, smoothstep, TAU } from '../core/math';
import { sweep } from '../core/builder';
import { ball, xf } from '../core/prims';
import { sheet } from '../core/prims';
import type { Skin } from '../core/bones';
import { Ctx, registerPart } from './types';
import { BACK, band, creases, FRONT, INK, LAYER, legCover, near, patch, piping, ridge, seat, seatCover, skinAt, strokes, topLayer, torsoEase, trouserLegs } from './util';
import { armCover, bodice, bodyLines, cuffs, Fit, fitted, fittedSleeves, frontEdges, Line, rolled, sleeveRolls, torsoCover } from './tops';
import { legLines } from './bottoms';
import { button, buttonRow, turnCollar } from './modern';
import { flapPocket } from './service';
import { buckle, BootSpec, bootCovers, heelCounter, heelLines, seam, shaft, SHAFT, shoe, sole as bootSole, upper, welt } from './boots';
import { BREAST_POCKETS, breastPocket } from './pockets';
import { ribbon, onTorso, torsoSkin } from './back';
import { on } from './neck';
import { topGap } from './capes';
import { filed } from './worlds';
import type { FlexoidConfig } from '../config';

/**
 * What somebody wears who is on the road for weeks: everything loose, layered, mended and worn soft. Cut roomier than
 * the rest of the wardrobe, so that the folds are the cloth's own.
 */
const _p = new Vector3(), _n = new Vector3();

registerPart({
  id: 'trailjacket',
  slot: 'top',
  ...filed('steam machine europe | modern wasteland'),
  keeps: BREAST_POCKETS,
  label: 'Trail jacket',
  about: 'A roomy canvas jacket to the top of the thigh, worn open: a turned-down collar with lapels, four flapped bellows pockets, buttons down one edge. Under it a loose collarless shirt whose tails hang out, with a leather belt over it. A walker, a surveyor, a young adventurer.',
  walks: ['traveller', 'labourer', 'learned', 'rogue'],
  tags: ['outer', 'open', 'ease', 'thicksleeves', 'belted'],
  variants: rolled(['outer', 'open', 'ease', 'thicksleeves', 'belted', 'sleeves']),
  channels: {
    main: { label: 'Canvas', color: '#7a6242' },
    pocket: { label: 'Pockets & collar', color: '#84694a' },
    lining: { label: 'Lining & rolled cuffs', color: '#b5a37e' },
    shirt: { label: 'Shirt', color: '#b9a680' },
    belt: { label: 'Belt', color: '#5a3a24', kind: 'leather' },
    buttons: { label: 'Buttons', color: '#5a4326', kind: 'leather' },
    buckle: { label: 'Buckle', color: '#9b9484', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.outer + 0.001, S = LAYER.top - 0.003, ease = torsoEase(c);
    const hem = t.m('hips', -0.085), beltT = t.m('belt', 0.01), gap = 0.44;
    // it hangs from the chest and stands off below: a box, not a skin
    const box = (th: number, tt: number) => {
      const down = smoothstep(t.m('chest', -0.06), hem, tt);
      return 0.032 * down * (0.8 + 0.2 * Math.sin(th * 5 + 1.1)) + 0.004 * near(th, 0, 0.7) * down + 0.004 * near(th, Math.PI, 0.7) * down;
    };
    const fit: Fit = (th, tt) => O + ease(th, tt) + box(th, tt);
    // the shirt: loose, bloused over the belt, its tails cut up at the middle
    const blouse: Fit = (th, tt) => S + 0.0035 * Math.exp(-((((tt - beltT) * L - 0.04) / 0.025) ** 2)) * (0.7 + 0.3 * Math.sin(th * 9 + 2)) - 0.002 * Math.exp(-((((tt - beltT) * L) / 0.016) ** 2)) + 0.013 * smoothstep(beltT, beltT - 0.045 / L, tt);
    const throat: Line = (th) => t.m('neckBase', -0.006 - 0.05 * near(th, FRONT, 0.3));
    const tails: Line = (th) => t.m('hips', -0.045 + 0.042 * near(th, FRONT, 0.2) ** 1.2);
    c.loft('shirt', 'torso', { from: tails, to: throat, theta: [FRONT - gap - 0.42, FRONT + gap + 0.42], lipEnd: 0, offset: (_k, th, tt) => blouse(th, tt), rows: 40, cols: 20, lipStart: 0.005 });
    strokes(c, 'ink', 'torso', blouse, [
      [t.m('chest', 0.0), t.m('waist', 0.035), FRONT - 0.3, FRONT - 0.05], [t.m('waist', 0.05), t.m('waist', 0.0), FRONT + 0.32, FRONT + 0.05],
      [t.m('waist', 0.03), t.m('waist', -0.005), FRONT - 0.38, FRONT - 0.12], [t.m('chest', -0.02), t.m('chest', -0.075), FRONT + 0.3, FRONT + 0.12],
    ]);
    piping(c, 'shirt', 'torso', (f) => [lerp(t.m('chest', 0.05), throat(FRONT), f), FRONT + 0.012 * Math.sin(f * 5)], (th, tt) => blouse(th, tt), 0.0016, 6);
    if (!c.has('belt')) {
      band(c, 'belt', 'torso', beltT - 0.019 / L, beltT + 0.019 / L, S + 0.0035, 0.003, { theta: [FRONT - gap - 0.4, FRONT + gap + 0.4] });
      buckle(c.m('buckle'), on(c, beltT, FRONT, S + 0.0085).clone(), new Vector3(0, 0, 1), new Vector3(1, 0, 0), 0.024, 0.026, skinAt(t, beltT), 0.0032);
    }
    // the jacket
    const open: [number, number] = [FRONT + gap, FRONT + TAU - gap], line: Line = () => t.m('neckBase', -0.012);
    bodice(c, 'main', hem, line, (_k, th, tt) => fit(th, tt), open, 38);
    frontEdges(c, 'main', hem, line, gap, O, LAYER.top, (th, tt) => ease(th, tt) + box(th, tt), 38);
    // a facing turned out down either edge, stitched
    for (const s of [1, -1]) ridge(c, 'main', 'torso', hem + 0.003 / L, t.m('chest', 0.0), FRONT + s * (gap + 0.075), 0.075, (_k, th, tt) => fit(th, tt), 0.0022, 40);
    strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0006, [[hem + 0.02 / L, hem + 0.02 / L, open[0] + 0.16, BACK], [hem + 0.02 / L, hem + 0.02 / L, BACK, open[1] - 0.16]], { taper: false, width: 0.0014, n: 26 });
    // the lapels: the edge folded back from the collar to the breastbone, over a deep collar
    for (const s of [1, -1]) {
      const top = t.m('neckBase', -0.028), low = t.m('chest', -0.015), at = (u: number, v: number, lift: number, out: Vector3) => {
        const tt = lerp(top, low, v), w = 0.44 * (1 - v) ** 0.75 * (v < 0.12 ? 0.8 + 1.7 * v : 1), th = FRONT + s * (gap - 0.02 + w * u);
        return out.copy(on(c, tt, th, fit(th, tt) + lift + 0.001 + 0.007 * Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.12)) * (1 - 0.6 * v)));
      };
      sheet(c.m('pocket'), 10, 6, (u, v, out) => void out.copy(at(u, v, 0.003, out)), (p) => skinAt(t, t.tOf(p.y)), (p) => _n.set(p.x, 0, p.z + 0.1));
    }
    turnCollar(c, 'pocket', O + 0.002, { gap: gap * 0.72, leaf: 0.042, point: 0.034, roll: 0.016, spread: 1.0 });
    // pockets with bellows: two on the breast, two big ones at the hip
    for (const s of [1, -1]) {
      const th = FRONT + s * 0.94;
      flapPocket(c, { bag: 'pocket', ink: 'ink', button: 'buttons' }, t.m('chest', -0.075), t.m('chest', 0.012), th, 0.25, fit, 0.34);
      breastPocket(c, t.m('chest', 0.012), th, fit(th, t.m('chest', 0.012)));
      if (!(c.torn && s < 0)) flapPocket(c, { bag: 'pocket', ink: 'ink', button: 'buttons' }, hem + 0.026 / L, t.m('belt', -0.03), FRONT + s * 1.02, 0.33, fit, 0.3);
    }
    buttonRow(c, 'buttons', hem + 0.06 / L, t.m('chest', -0.03), 4, FRONT + gap + 0.075, (th, tt) => fit(th, tt) + 0.0026, 0.0068, 2);
    bodyLines(c, 'ink', fit, hem + 0.02 / L, { front: gap + 0.2 });
    const yoke = t.m('shoulder', -0.055);
    strokes(c, 'ink', 'torso', fit, [[yoke, yoke, BACK - 1.05, BACK + 1.05]], { taper: false, width: 0.002, n: 12 });
    // the sleeves: wide, slack at the elbow, and turned back over their pale lining if they are rolled
    const up = c.variant === 'rolled', end = up ? arm.m('elbow', c.ragged ? 0.02 : 0.05) : arm.m('wrist', -0.018);
    const slack = fitted(c, O + 0.0015, { tight: 0.0015, slack: 0.007, folds: 0.006 });
    const sl: Fit = (th, tt) => slack(th, tt) + 0.0045 * smoothstep(arm.m('bicep'), arm.m('elbow'), tt) * (0.8 + 0.2 * Math.sin(th * 4 + tt * 60));
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck: line });
    // (outside the fullest of its folds)
    const wide = Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [end, end - 0.03 / arm.length].map((tt) => sl((i * TAU) / 8, tt))));
    if (up) sleeveRolls(c, 'lining', 'ink', end, wide - 0.001, 1.7);
    else if (!c.ragged) cuffs(c, 'pocket', end, wide - 0.001, 0.036, 0.0045);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.0), c.t.torso.m('collar', -0.045)), ...armCover(c.variant === 'rolled' ? c.t.armL.m('elbow', 0.02) : c.t.armL.m('wrist', -0.018))],
});

registerPart({
  id: 'neckerchief',
  slot: 'neck',
  tags: ['wound'],
  ...filed('medieval-modern wasteland'),
  label: 'Wound neckerchief',
  about: 'A big soft square of cloth folded in a triangle and wound twice round the neck: deep loose folds up to the jaw, and a point of it hanging over the chest. A traveller, a shepherd, a rider in the dust.',
  walks: ['traveller', 'labourer', 'rogue', 'performer'],
  channels: { main: { label: 'Cloth', color: '#8a4a2c' }, ink: INK },
  build(c) {
    const t = c.t.torso, g = topLayer(c), top = t.m('neckMid', 0.026), sag = (th: number) => near(th, FRONT, 1.5) ** 1.3;
    // each fold runs down to the front and lies on the one under it
    const bottom: Line = (th) => t.m('neckBase', -0.036 - 0.05 * sag(th));
    const fold = (k: number, th: number): number => {
      const x = (1 - k) * 3.3 + 0.35 * Math.sin(th * 2 + 0.6) + 0.2 * Math.sin(th * 3.7 + 2), f = x - Math.floor(x);
      return Math.pow(f, 0.7) * (1 - smoothstep(0.86, 1, f)) * (0.8 + 0.2 * Math.sin(th * 5 + Math.floor(x) * 2.1));
    };
    const off = (k: number, th: number): number => Math.max(0.007, (g + 0.006) * (1 - k * 1.25)) + 0.008 + (0.015 + 0.012 * sag(th)) * fold(k, th) * (1 - 0.35 * k) + 0.012 * sag(th) * Math.sin(Math.PI * k);
    c.loft('main', 'torso', { from: bottom, to: top, rows: 46, cols: 40, lipStart: 0.012, lipEnd: 0.012, offset: off });
    // the point, from under the folds down over the breastbone, a little off the middle
    const t0 = t.m('neckBase', -0.03), tip = t.m('chest', c.torn ? 0.05 : 0.012), half = 0.82, at = (u: number, v: number, lift: number, out = _p) => {
      const th = FRONT + 0.06 * v + (u - 0.5) * 2 * half * (1 - v) ** 0.9, crease = Math.sin((u - 0.5) * 13 * (1 - 0.5 * v) + 1.4 * v) * 0.0035 * (1 - v);
      return out.copy(on(c, lerp(t0, tip, v), th, g + lerp(0.022, 0.008, smoothstep(0, 0.6, v)) + crease + lift));
    };
    sheet(c.m('main'), 14, 20, (u, v, out) => void out.copy(at(u, v, 0)), (p) => skinAt(t, t.tOf(p.y)), (p) => _n.set(p.x, 0, p.z + 0.2));
    strokes(c, 'ink', 'torso', (th, tt) => off((tt - bottom(th)) / (top - bottom(th)), th) + 0.001, [[t.m('neckBase', -0.03), t.m('neckBase', 0.0), FRONT + 0.2, FRONT + 1.0], [t.m('neckBase', -0.016), t.m('neckBase', 0.014), FRONT - 0.1, FRONT - 0.9]], { width: 0.0022 });
    // knotted behind, two short ends
    const kt = t.m('neckBase', -0.004), kn = on(c, kt, BACK, g + 0.03).clone(), ks = skinAt(t, kt).slice() as ReturnType<typeof skinAt>;
    for (const s of [1, -1]) sweep(c.m('main'), [kn.clone(), kn.clone().add(new Vector3(s * 0.022, -0.028, -0.012)), kn.clone().add(new Vector3(s * 0.036, -0.075, -0.012))], (f) => [0.0035, 0.008 + 0.014 * f], ks, { caps: true, cols: 8, up: new Vector3(0, 0, -1) });
  },
});

const cuffedSpec = (c: Ctx): BootSpec => ({ off: 0.0085, top: Math.min(0.215, c.d.legL * 0.52), sole: 0.014, margin: 0.004, heel: 0.024, toe: 'round', throat: 0.032, crisp: 0.3,
  // soft leather: it stands off the shin and sags in folds over the ankle
  shaftOff: (k, th) => SHAFT + 0.007 * (1 - k) + 0.0045 * smoothstep(0.35, 0.6, k) * (1 - smoothstep(0.9, 1, k)) * Math.sin(k * 34 + 1.6 * Math.sin(th + 0.6)) });
registerPart({
  id: 'cuffedboots',
  slot: 'boots',
  ...filed('medieval-modern wasteland'),
  label: 'Cuffed boots',
  about: 'Soft leather boots to the middle of the shin, sagging a little at the ankle, their tops turned down in a broad cuff that is slit at the front. A wanderer, a woodsman, a deckhand.',
  walks: ['traveller', 'labourer', 'rogue', 'performer'],
  tags: ['tall'],
  channels: { main: { label: 'Leather', color: '#5c3a24', kind: 'leather' }, cuff: { label: 'Turned-down cuff', color: '#76502f', kind: 'leather' }, sole: { label: 'Sole & heel', color: '#33231a', kind: 'leather' }, ink: INK },
  build(c) {
    const s = cuffedSpec(c);
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, s), { leg } = sh, slit = FRONT - sgn * 0.12;
      upper(sh, 'main');
      bootSole(sh, 'sole');
      welt(sh, 'sole', 0.0032);
      heelLines(sh, 'ink', [0.5], 0.0008);
      shaft(sh, 'main');
      // the cuff: turned over at the top, standing off below, its two corners either side of the slit
      if (!(c.torn && sgn < 0)) shaft(sh, 'cuff', (k, th) => 0.006 + 0.015 * smoothstep(0, 1, k) + 0.003 * Math.sin(th * 5 + sgn), {
        theta: [slit + 0.05, slit + TAU - 0.05], from: leg.m('ankle', -s.top - 0.006), to: (th) => leg.m('ankle', -s.top + 0.072 - 0.026 * near(th, slit, 0.34)), steps: 9, cols: 30, lipStart: 0.011, lipEnd: 0.006, rows: undefined });
      heelCounter(sh, 'main', 0.0, -0.04, 0.0018);
      for (const a of [1, -1]) seam(sh, 'main', (f) => [sh.fz(lerp(0.02, 0.085, f)), (90 - a * lerp(86, 0, f * f)) * DEG], 0.0003, 0.0013, 8);
    });
  },
  covers: (c) => bootCovers(c, cuffedSpec(c)),
});

registerPart({
  id: 'trailtrousers',
  slot: 'bottom',
  ...filed('medieval-modern wasteland'),
  label: 'Trail trousers',
  about: 'Loose trousers of heavy twill, drawn in at the shin and close below it: they bag at the knee and hang in a deep fold over the top of a boot. A walker, a stable hand, anyone who does not dress to be looked at.',
  walks: ['traveller', 'labourer', 'rogue', 'learned'],
  tags: ['trousers'],
  channels: { main: { label: 'Twill', color: '#4a4034' }, band: { label: 'Waistband & hems', color: '#3e352b' }, ink: INK },
  build(c) {
    // wide to the shin, there drawn in under a deep fold that hangs over the gather (and over the top of a boot), and close below it
    const leg = c.t.legL, L = leg.length, W = LAYER.bottom + 0.001, top = seat(c, 'main', W), end = leg.m('ankle', -0.03), tie = leg.m('ankle', -0.205), knee = leg.m('knee', 0.01), fold = creases(leg, knee, BACK, 0.009, 0.07), low = creases(leg, leg.m('ankle', -0.275), FRONT, 0.011, 0.05, 0.036);
    const off = (th: number, t: number): number => {
      const wide = smoothstep(0.02, 0.26, t / tie) * (1 - smoothstep(tie - 0.034 / L, tie, t));
      return W + (0.017 + 0.0035 * Math.sin(th * 3 + (t / tie) * 9)) * wide + 0.007 * near(th, FRONT, 1.2) * Math.exp(-((((t - knee) * L - 0.02) / 0.06) ** 2)) + 0.013 * smoothstep(tie - 0.12 / L, tie - 0.045 / L, t) * wide + (t > 0 ? (fold(th, t) + low(th, t)) * (1 - smoothstep(tie - 0.03 / L, tie, t)) : 0);
    };
    trouserLegs(c, 'main', end, (_k, th, t) => off(th, t), 0.004, (t) => (t < tie + 0.02 && t > knee - 0.1 ? 90 : 40));
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      ridge(c, 'main', tube, leg.m('hip', 0.03), leg.m('knee', 0.1), sgn > 0 ? 0 : Math.PI, 0.07, (_k, th, t) => off(th, t), 0.0016, 26);
      band(c, 'band', tube, end - 0.02 / L, end + 0.002 / L, W + 0.0004, 0.002);
      legLines(c, 'ink', tube, sgn, off, tie - 0.05 / L, { stack: false });
      if (c.ragged) patch(c, 'band', tube, leg.m('knee', -0.045), leg.m('knee', 0.05), FRONT - 0.6, FRONT + 0.6, (_k, th, t) => off(th, t), 0.0022, 5);
    });
    band(c, 'band', 'torso', top - 0.036, top + 0.002, W, 0.0036);
    button(c, 'ink', top - 0.018, FRONT, W + 0.004, 0.005);
    strokes(c, 'ink', 'torso', W + 0.0005, [[top - 0.04, top * 0.4, FRONT, FRONT], [top - 0.05, top * 0.62, FRONT + 0.5, FRONT + 0.95], [top - 0.05, top * 0.62, FRONT - 0.5, FRONT - 0.95], [top * 0.36, top * 0.5, FRONT + 0.12, FRONT + 0.75], [top * 0.36, top * 0.5, FRONT - 0.12, FRONT - 0.75]], { taper: false, width: 0.0015 });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.03))],
});

registerPart({
  id: 'satchel',
  slot: 'back',
  ...filed('renaissance-modern wasteland'),
  label: 'Leather satchel',
  about: 'A leather bag with rounded corners at the right hip, on a broad strap from the left shoulder with a buckle on the breast: a deep flap over it, held by one strap. A student, a courier, a naturalist, somebody on a journey.',
  walks: ['traveller', 'learned', 'labourer', 'rogue'],
  channels: { main: { label: 'Bag', color: '#6a4227', kind: 'leather' }, flap: { label: 'Flap', color: '#75492b', kind: 'leather' }, strap: { label: 'Straps', color: '#5a3520', kind: 'leather' }, metal: { label: 'Buckles', color: '#a29a88', kind: 'metal' } },
  build(c) {
    const d = c.d, gap = topGap(c) + (c.has('cape') ? 0.016 : 0.009), th0 = 8 * DEG, hi = d.shoulderY + 0.046, lo = d.spineY - 0.01, yc = (hi + lo) / 2, A = (hi - lo) / 2, n = c.n(44);
    const at = (th: number, lift = 0) => onTorso(c, th, yc + A * Math.cos(th - th0), gap + lift);
    ribbon(c.m('strap'), Array.from({ length: n }, (_, i) => at(th0 + (i / n) * TAU)), 0.0185, 0.0042, torsoSkin(c), true);
    // the buckle on the breast, the strap's end past it
    const b = at(FRONT - 26 * DEG, 0.004), along = at(FRONT - 20 * DEG).p.clone().sub(at(FRONT - 32 * DEG).p).normalize();
    buckle(c.m('metal'), b.p.clone(), b.n.clone(), along, 0.024, 0.021, c.rigid('Chest'), 0.0028);
    ribbon(c.m('strap'), Array.from({ length: 7 }, (_, i) => at(FRONT - lerp(24, -6, i / 6) * DEG, 0.0042)), 0.0165, 0.0028, torsoSkin(c), false);
    // the bag, hanging at the side
    const a = onTorso(c, 194 * DEG, d.hipY + 0.045, gap + (c.has('top', 'outer') ? 0.022 : 0.008)), sk = torsoSkin(c)(a.p).slice() as Skin;
    const z = a.n.clone().setY(0).normalize(), x = new Vector3(0, 1, 0).cross(z), m = xf().makeBasis(x, new Vector3(0, 1, 0), z).setPosition(a.p.clone());
    const hw = 0.108, hh = 0.098, dp = 0.034, square = (v: number, p: number) => Math.sign(v) * Math.abs(v) ** p;
    const shape = (q: Vector3) => {
      q.set(square(q.x, 0.42), square(q.y, 0.42), square(q.z, 0.6));
      (q.x *= 1 + 0.07 * Math.max(0, -q.y)), (q.z *= 1 + 0.25 * Math.max(0, -q.y)), (q.z -= 0.22 * q.x * q.x);
    };
    ball(c.m('main'), m.clone().multiply(xf([0, 0, dp], [0, 0, 0], [hw, hh, dp])), sk, { rows: 14, cols: 24, warp: shape });
    const fh = c.torn ? 0.5 : 0.74;
    ball(c.m('flap'), m.clone().multiply(xf([0, hh * (1 - fh) + 0.004, dp + 0.0035], [0, 0, 0], [hw * 1.03, hh * fh, dp * 1.1])), sk, { rows: 12, cols: 24, warp: shape });
    const face = (u: number, y: number, lift: number) => new Vector3(u, y, dp + 0.0035 + dp * 1.1 * (1 - 0.22 * (u / hw) ** 2) + lift).applyMatrix4(m);
    sweep(c.m('strap'), [face(0, hh * 0.86, -0.004), face(0, 0.03, 0.0014), face(0, -hh * 0.5, 0.0016), face(0, -hh * 0.78, 0.0)], () => [0.0115, 0.002], sk, { cols: 6, up: x, caps: true });
    buckle(c.m('metal'), face(0, -hh * 0.42, 0.004), z, new Vector3(0, 1, 0), 0.014, 0.016, sk, 0.002);
    // the ears it hangs by
    for (const s of [1, -1]) sweep(c.m('strap'), [face(s * hw * 0.93, -0.02, -dp * 0.9), face(s * hw * 0.95, hh * 0.7, -dp * 1.1), a.p.clone().addScaledVector(x, s * hw * 0.7).add(new Vector3(0, hh + 0.035, 0)).addScaledVector(z, 0.012)], () => [0.0115, 0.002], sk, { cols: 6, up: x, caps: true });
  },
});

export const WAYFARER_PRESETS: Record<string, FlexoidConfig> = {
  Wayfarer: {
    age: 'adult', build: 'slight', frame: 'masculine', features: 'even', condition: 'worn',
    body: { height: 1.68, headSize: 1.15, noseSize: 0.88, noseBridge: -0.15, cheeks: 1.16, faceWidth: 1.03, chin: 0.88, eyeSize: 1.06 },
    colors: { skin: '#dba27c', hair: '#4a2c1a', brows: '#3a2114', eyes: '#6b4526', mouth: '#b0604e' },
    face: { mouth: 'smile', brows: 'thick' },
    parts: {
      hair: 'tousled',
      top: { id: 'trailjacket', variant: 'rolled' },
      bottom: 'trailtrousers',
      boots: 'cuffedboots',
      gloves: { id: 'fingerless', colors: { main: '#4a2f20' } },
      neck: 'neckerchief',
      back: 'satchel',
    },
  },
};
