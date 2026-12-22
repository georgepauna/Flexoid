import { Matrix4, Vector3 } from 'three';
import type { FlexoidConfig } from '../config';
import { BONE_COUNT, BONE_INDEX, BoneName, Skin } from '../core/bones';
import { sweep } from '../core/builder';
import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import { ball, box, cyl, facing, lathe, sheet, xf } from '../core/prims';
import { makeRing, Tube } from '../core/tube';
import { Ctx, Side, registerPart } from './types';
import { BACK, band, creases, finer, FRONT, frontLayer, HIP_LENGTH, INK, LAYER, legCover, near, patch, piping, ridge, rivets, seat, seatCover, shoulderCaps, sleeveTube, skinAt, skirt, SkirtOpts, skirtLines, spread, strokes, topEase, topLayer, torsoEase, torsoStrokes } from './util';
import { armCover, bodice, bodyLines, collarTrim, cuffs, Fit, fitted, fittedSleeves, frontEdges, Line, neckline, openFront, rolled, rolledTo, sleeveRolls, strapLine, torsoCover } from './tops';
import { buckle as beltPlate, legLines, Off, outer, tailoring } from './bottoms';
import { beltPouch, BREAST_POCKET, BREAST_POCKETS, breastPocket, FRONT_POCKETS, INSIDE_POCKETS, insidePocket, keepAt, SEAT_POCKETS } from './pockets';
import { ITEM } from '../carry';
import { drawProp } from '../props';
import { baldric, onTorso, Pt, ribbon, slung, smooth, torsoSkin } from './back';
import * as B from './boots';
import { holster, mouth as pouchMouth, pistol, pocket } from './things';
import * as H from './hats';
import * as G from './glasses';
import * as GL from './gloves';
import { lipsAt, napeAt, fromFront, hairOffsetAt, onHead, overHair, stand } from './hair';
import { curve } from '../anim/pose';
import { faceInfo } from '../body/body';
import { topGap } from './capes';
import { armGap, belt, frame, hipSkin, jointPad, legGap, mixSkin, on, PAD_CHANNELS, plate, plateBuckle, pouch, slab, sling, slingStrap, strap, waistGap } from './gear';
import { filed } from './worlds';


/**
 * Present day: office, street, building site, squad and what is left after it
 * all falls apart. Everything here is built from the same helpers as the rest
 * of the catalogue, and sits on the same layers.
 */

const _p = new Vector3();
const _n = new Vector3();
const Y = new Vector3(0, 1, 0);

type Gap = (theta: number, t: number) => number;

/** A flat strip lying down the front of the torso, with no ease: ties, zips, tabs under a jacket. */
export function flatStrip(c: Ctx, channel: string, theta: number, t0: number, t1: number, gap: number, width: (f: number) => number, thick = 0.004): void {
  const torso = c.t.torso;
  const pts: Vector3[] = [];
  const skins: Skin[] = [];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const t = lerp(t0, t1, i / n);
    torso.surf(t, theta, _p, _n);
    pts.push(_p.clone().addScaledVector(_n, gap));
    skins.push(skinAt(torso, t));
  }
  sweep(c.m(channel), pts, (f) => [thick, Math.max(0.002, width(f) / 2)], (_q, f) => skins[Math.round(f * n)], { caps: true, cols: 8, up: new Vector3(0, 0, 1) });
}

/** One button on the torso. */
export function button(c: Ctx, channel: string, t: number, theta: number, offset: number, size = 0.0065): void {
  const torso = c.t.torso;
  torso.surf(t, theta, _p, _n);
  ball(c.m(channel), facing(_p.clone().addScaledVector(_n, offset), _n, [size, size, size * 0.5]), skinAt(torso, t), { rows: 4, cols: 8 });
}

/** A row of buttons; a ragged garment has lost one of them. */
export function buttonRow(c: Ctx, channel: string, t0: number, t1: number, count: number, theta: number, offset: number | Gap, size = 0.0065, seed = 0): void {
  const lost = c.ragged ? Math.floor(c.rand(40 + seed) * count) : -1;
  for (let i = 0; i < count; i++) {
    if (i === lost) continue;
    const t = lerp(t0, t1, count === 1 ? 0.5 : i / (count - 1));
    button(c, channel, t, theta, typeof offset === 'function' ? offset(theta, t) : offset, size);
  }
}

/**
 * A neckline cut in a V that is straight in real width (not in angle): closed
 * at height yB, `xTop` metres wide on each side at yT, and `top` elsewhere.
 */
export function vCut(c: Ctx, yB: number, yT: number, xTop: number, top: Line, pow = 1): Line {
  const t = c.t.torso;
  const tB = t.tOf(yB);
  const q = new Vector3();
  const f = (tt: number, th: number) => {
    t.pos(tt, th, q);
    return Math.abs(q.x) - xTop * Math.pow(clamp((q.y - yB) / (yT - yB), 0, 1), pow);
  };
  return (th) => {
    const hi = top(th);
    if (Math.sin(th) <= 0.05 || f(hi, th) > 0) return hi;
    let lo = tB;
    let up = hi;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + up) / 2;
      if (f(mid, th) > 0) lo = mid;
      else up = mid;
    }
    return lo;
  };
}

/** A turned-down collar with points at the front: it stands at the neck and its leaf lies on the shoulders. */
export function turnCollar(c: Ctx, channel: string, off: number, o: { gap?: number; leaf?: number; point?: number; roll?: number; spread?: number } = {}): void {
  const t = c.t.torso;
  const gap = o.gap ?? 0.1;
  const leaf = o.leaf ?? 0.03;
  const point = o.point ?? 0.035;
  const roll = o.roll ?? 0.011;
  c.loft(channel, 'torso', {
    from: (th) => t.m('neckBase', -leaf - point * near(th, FRONT, o.spread ?? 0.6)),
    to: t.m('neckBase', 0.017),
    theta: [FRONT + gap, FRONT + TAU - gap],
    steps: 6,
    lipStart: 0.005,
    offset: (k, th) => off + roll * Math.sin(Math.PI * Math.pow(k, 0.8)) * (1 + 0.4 * near(th, FRONT, 1.2)) + 0.003 * k,
  });
}

/** Sleeves like `fittedSleeves`, but with a row density of their own (quilting needs many rows). */
export function sleevesM(c: Ctx, channel: string, to: number, off: Fit, o: { rows?: number; lip?: number; neck?: Line } = {}): void {
  const arm = c.t.armL;
  shoulderCaps(c, channel, (ax) => off(90 * DEG, arm.tOf(Math.max(ax, c.d.shX))), o.neck);
  c.sides((side) => sleeveTube(c, channel, c.tube('arm', side), to, off, { lip: o.lip, rows: o.rows }));
}

/** Rings of ink round a tube at the given t (quilting, ribbing, stripes). */
export function rings(c: Ctx, channel: string, tube: Tube | 'torso', ts: number[], off: number | Gap, width = 0.0018, th0 = 0, th1 = TAU): void {
  strokes(c, channel, tube, off, ts.map((t) => [t, t, th0, th1]), { taper: false, width, n: Math.max(8, Math.round((Math.abs(th1 - th0) / TAU) * 28)) });
}

/**
 * The part of a jacket that hangs below the hips. The torso narrows down there,
 * so this is a sheet of its own (after `skirt`): it keeps the outline of the
 * hips, stays outside both thighs and swings with them.
 */
interface Peplum {
  /** Hem, metres below the hip joint. */
  drop: number;
  /** Gap of the garment's body, which this continues. */
  fit: Fit;
  /** How far the hem stands out from the line of the hips (metres). */
  flare?: number;
  /** Room kept round the thighs. */
  clear?: number;
  theta?: [number, number];
  range?: [number, number];
  extra?: number;
  cols?: number;
  rows?: number;
  lip?: number;
  hemFn?: (theta: number) => number;
}
const _ring = makeRing();
const _s = new Float32Array(BONE_COUNT);
const _b = new Float32Array(BONE_COUNT);
/** Where a peplum passes from moving as the seat does to moving as the thighs do: z from behind the hip joints to in front of them. */
const BEHIND = [-0.05, 0.03];
function peplum(c: Ctx, channel: string, o: Peplum): void {
  const torso = c.t.torso;
  const leg = c.t.legL;
  const d = c.d;
  const top = d.hipY + 0.04;
  const [v0, v1] = o.range ?? [0, 1];
  const lip = o.range && v1 < 1 ? 0 : (o.lip ?? 0.007);
  const rows = Math.max(2, Math.round((o.rows ?? Math.max(6, (o.drop + 0.04) * 70)) * c.detail * (v1 - v0)));
  const total = rows + (lip ? 2 : 0);
  const cols = c.n(o.cols ?? 40);
  const th0 = o.theta ? o.theta[0] : 0;
  const th1 = o.theta ? o.theta[1] : TAU;
  const widest = torso.m('hips');
  const extra = o.extra ?? 0;
  const clear = (o.clear ?? 0.024) + (c.has('bottom', 'bulky') || c.has('bottom', 'full') ? 0.008 : 0);
  sheet(
    c.m(channel),
    total,
    cols,
    (u, vv, out) => {
      const i = Math.round(vv * total);
      const inLip = i > rows;
      const v = v0 + (v1 - v0) * (i <= rows ? i / rows : i === rows + 1 ? 1 : 0.96);
      const theta = th0 + (th1 - th0) * u;
      const hem = d.hipY - o.drop - (o.hemFn ? o.hemFn(theta) : 0);
      const y = top + (hem - top) * v;
      const t = Math.max(torso.tOf(y), widest);
      torso.surf(t, theta, _p, _n);
      const below = smoothstep(d.hipY, hem, y);
      const gap = o.fit(theta, t) + 0.0008 + extra - (inLip ? lip : 0) + (o.flare ?? 0.006) * below;
      let x = _p.x * (1 + Math.max(0, d.hipY - y) * 0.12) + _n.x * gap;
      let z = _p.z * (1 + Math.max(0, d.hipY - y) * 0.12) + _n.z * gap;
      // stay outside both thighs, from the crease of the hip down
      const r = Math.hypot(x, z) || 1e-6;
      const cx = x / r;
      const cz = z / r;
      leg.ring(leg.tOf(Math.max(0.02, d.hipY - y)), _ring);
      const need = Math.abs(cx) * d.hipX + Math.hypot(_ring.r[0] * cx, (cz >= 0 ? _ring.r[2] : _ring.r[3]) * cz) + clear + 0.009 * Math.max(0, -cz) + extra - (inLip ? lip : 0);
      const k = smoothstep(d.hipY + 0.05, d.hipY + 0.005, y);
      if (need > r) {
        const rr = lerp(r, need, k);
        x = cx * rr;
        z = cz * rr;
      }
      // and outside the seat: on broad hips it stands out behind further than the line of the hips does
      const ts = torso.tOf(y);
      if (ts < widest && ts > 0) {
        torso.surf(ts, theta, _p, _n);
        const rs = Math.hypot(_p.x + _n.x * gap, _p.z + _n.z * gap), now = Math.hypot(x, z);
        if (rs > now) (x *= rs / now), (z *= rs / now);
      }
      out.set(x, y, z);
    },
    (p) => {
      torso.skin(torso.tOf(p.y), _s);
      // behind, with the hips and the thighs by the share the seat under it has, or a cheek comes through in a stride
      _b.set(_s);
      c.hip.torso(_b as Skin, p);
      // in front and at the sides, with the thigh that lifts it
      const w = smoothstep(d.hipY + 0.04, d.hipY - 0.03, p.y) * 0.92;
      const left = smoothstep(-0.13, 0.13, p.x);
      for (let i = 0; i < BONE_COUNT; i++) _s[i] *= 1 - w;
      _s[BONE_INDEX.LeftUpperLeg] += w * left;
      _s[BONE_INDEX.RightUpperLeg] += w * (1 - left);
      const front = smoothstep(BEHIND[0], BEHIND[1], p.z);
      for (let i = 0; i < BONE_COUNT; i++) _s[i] = lerp(_b[i], _s[i], front);
      return _s as Skin;
    },
    (p) => _n.set(p.x, 0, p.z),
    !o.theta,
  );
}
/** Seams drawn down a peplum at the given angles. */
function peplumLines(c: Ctx, channel: string, o: Peplum, angles: number[], range: [number, number] = [0, 0.98], width = 0.006): void {
  for (const a of angles) peplum(c, channel, { ...o, theta: [a - width, a + width], range, extra: (o.extra ?? 0) + 0.0012, lip: 0, cols: 2 });
}

// ---- tops -------------------------------------------------------------------------

registerPart({
  id: 'shirt',
  slot: 'top',
  ...filed('steam machine europe | modern scifi'),
  keeps: BREAST_POCKET,
  label: 'Button-up shirt',
  tags: ['ease', 'sleeved', 'sleeves'],
  variants: rolled(['ease', 'sleeved', 'sleeves'], 2),
  channels: {
    main: { label: 'Fabric', color: '#9db7d1' },
    trim: { label: 'Collar, cuffs & placket', color: '#e9edf0' },
    buttons: { label: 'Buttons', color: '#5b6b7c', kind: 'plastic' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const AL = arm.length;
    const O = LAYER.top;
    const ease = torsoEase(c);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    // open at the throat; the tail hem dips front and back and is cut high over the hips
    const neck: Line = (th) => t.m('neckBase', -0.014 - 0.03 * near(th, FRONT, 0.45));
    const hemAt: Line = (th) => t.m('hips', 0.018 + 0.04 * (near(th, 0, 0.75) + near(th, Math.PI, 0.75)));
    c.loft('main', 'torso', { from: hemAt, to: neck, offset: (_k, th, tt) => fit(th, tt), lipStart: 0.007, lipEnd: 0.006, rows: 30 });
    piping(c, 'ink', 'torso', (f) => [hemAt(f * TAU) + 0.014 / L, f * TAU], (th, tt) => fit(th, tt) + 0.0004, 0.0011, 30, 4);
    const p0 = hemAt(FRONT) + 0.004 / L;
    const p1 = neck(FRONT) - 0.004 / L;
    ridge(c, 'trim', 'torso', p0, p1, FRONT, 0.07, (_k, th, tt) => fit(th, tt), 0.0034, 60);
    buttonRow(c, 'buttons', lerp(p0, p1, 0.1), lerp(p0, p1, 0.95), 6, FRONT, (th, tt) => fit(th, tt) + 0.0036, 0.0066);
    turnCollar(c, 'trim', O, { gap: 0.12, leaf: 0.03, point: 0.04, roll: 0.011 });
    // a patch pocket on the left breast, with its stitched top
    const pk0 = t.m('chest', -0.05);
    const pk1 = t.m('chest', 0.02);
    patch(c, 'main', 'torso', pk0, pk1, FRONT - 0.66, FRONT - 0.3, (_k, th, tt) => fit(th, tt), 0.003, 4);
    strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.003, [[pk1 - 0.012 / L, pk1 - 0.012 / L, FRONT - 0.64, FRONT - 0.32]], { taper: false, width: 0.0013 });
    breastPocket(c, pk1, FRONT - 0.48, fit(FRONT - 0.48, pk1));
    bodyLines(c, 'ink', fit, t.m('hips', 0.05), { front: 0.07 });
    // the yoke across the shoulders and the box pleat under it
    const yoke = t.m('shoulder', -0.05);
    strokes(c, 'ink', 'torso', fit, [[yoke, yoke, BACK - 1.05, BACK + 1.05]], { taper: false, width: 0.002, n: 12 });
    strokes(c, 'ink', 'torso', fit, [[yoke - 0.004 / L, yoke - 0.11 / L, BACK - 0.05, BACK - 0.06], [yoke - 0.004 / L, yoke - 0.09 / L, BACK + 0.05, BACK + 0.06]], { width: 0.002 });
    // sleeves: buttoned cuffs, or rolled to the elbow: when asked for, and once the shirt has seen some work
    const up = c.variant === 'rolled';
    const end = up ? rolledTo(c) : arm.m('wrist', -0.012);
    const sl = fitted(c, O - 0.001, { tight: 0.003, slack: up ? 0 : 0.005, folds: up ? 0 : 0.0035 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    if (up) sleeveRolls(c, 'main', 'ink', end, sl(0, end));
    else
      c.sides((side, sgn) => {
        const tube = c.tube('arm', side);
        band(c, 'trim', tube, end - 0.045 / AL, end + 0.003 / AL, sl(0, end) - 0.001, 0.0042);
        rivets(c, 'buttons', tube, end - 0.022 / AL, [(sgn > 0 ? 205 : 205) * DEG], sl(0, end) + 0.0034, 0.0048);
      });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.05), c.t.torso.m('collar', -0.02)), ...armCover(c.variant === 'rolled' ? rolledTo(c) : c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'suit',
  slot: 'top',
  ...filed('machine europe | modern'),
  keeps: { ...BREAST_POCKET, ...INSIDE_POCKETS },
  label: 'Suit jacket',
  tags: ['outer', 'ease', 'sleeved', 'thicksleeves'],
  channels: {
    main: { label: 'Jacket', color: '#2c3344', kind: 'felt' },
    shirt: { label: 'Shirt', color: '#eef0f2' },
    tie: { label: 'Tie & pocket square', color: '#8a2331' },
    buttons: { label: 'Buttons', color: '#14151a', kind: 'plastic' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const d = c.d;
    const arm = c.t.armL;
    const AL = arm.length;
    const O = LAYER.outer;
    const S = 0.0085;
    const ease = torsoEase(c);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    // the jacket closes on its top button and opens in a V up to the collar
    const yBtn = d.spineY + 0.04;
    const yTop = d.shoulderY + 0.075;
    const high: Line = () => t.m('neckBase', -0.012);
    const line = vCut(c, yBtn, yTop, 0.06, high, 0.92);
    // what shows in the V: shirt front, its collar, the tie
    const shirtNeck = neckline(c, 0.004);
    bodice(c, 'shirt', t.tOf(yBtn - 0.03), shirtNeck, S - 0.001, [FRONT - 1.0, FRONT + 1.0], 32, 12);
    collarTrim(c, 'shirt', shirtNeck, S, 0.012);
    c.loft('shirt', 'torso', {
      from: (th) => t.m('neckBase', -0.013 - 0.04 * near(th, FRONT, 0.55)),
      to: t.m('neckBase', 0.018),
      theta: [FRONT + 0.12, FRONT + TAU - 0.12],
      steps: 6,
      lipStart: 0.004,
      offset: (k, th) => S + 0.004 + 0.006 * Math.sin(Math.PI * Math.pow(k, 0.8)) * (0.5 + near(th, FRONT, 1.2)) + 0.003 * k,
    });
    const k0 = t.m('neckBase', -0.03);
    flatStrip(c, 'tie', FRONT, k0, t.tOf(yBtn + 0.012), S + 0.0015, (f) => lerp(0.03, 0.056, f), 0.0034);
    t.surf(k0, FRONT, _p, _n);
    ball(c.m('tie'), facing(_p.clone().addScaledVector(_n, S + 0.005), _n.clone().setY(0.2), [0.02, 0.018, 0.009]), skinAt(t, k0), { rows: 6, cols: 10, warp: (q) => void (q.x *= 0.62 + 0.38 * (q.y + 1) * 0.5) });
    // body to the hips, and a short skirt over the seat
    c.loft('main', 'torso', { from: t.m('hips'), to: line, offset: (_k, th, tt) => fit(th, tt), lipEnd: 0.004, rows: 30, cols: 56 });
    const tails: Peplum = { drop: 0.075, fit };
    peplum(c, 'main', tails);
    peplumLines(c, 'ink', tails, [BACK, FRONT + 0.1]);
    // lapels: the fronts folded back along the V, notched where they meet the collar
    const low = vCut(c, yBtn + 0.004, yTop, 0.115, high, 1.05);
    const tN = t.tOf(yTop - 0.105);
    const rise = (k: number) => 0.0028 + 0.0016 * Math.sin(Math.PI * k);
    c.loft('main', 'torso', { from: (th) => Math.min(low(th), line(th), tN), to: (th) => Math.min(line(th), tN), theta: [FRONT - 1.3, FRONT + 1.3], steps: 4, cols: 40, offset: (k, th, tt) => fit(th, tt) + rise(k) });
    const low2 = vCut(c, yBtn + 0.004, yTop, 0.098, high, 1.05);
    const tN2 = tN + 0.014 / L;
    c.loft('main', 'torso', {
      from: (th) => Math.min(Math.max(Math.min(low2(th), high(th) - 0.034 / L), tN2), line(th)),
      to: (th) => line(th) + 0.002 / L,
      steps: 4,
      cols: 56,
      offset: (k, th, tt) => fit(th, tt) + rise(k) + 0.001,
    });
    for (const s of [1, -1]) {
      let aN = 0.02;
      while (aN < 1.3 && low(FRONT + s * aN) < tN) aN += 0.02;
      let aV = 0.02;
      while (aV < aN && line(FRONT + s * aV) < tN) aV += 0.02;
      piping(c, 'ink', 'torso', (f) => { const th = FRONT + s * lerp(0.03, aN, f); return [Math.min(low(th), tN), th]; }, (th, tt) => fit(th, tt) + 0.0042, 0.0012, 10, 4);
      piping(c, 'ink', 'torso', (f) => [tN + (0.008 * f) / L, FRONT + s * lerp(aN, aV + 0.04, f)], (th, tt) => fit(th, tt) + 0.0046, 0.0012, 4, 4);
    }
    // seams: front edge below the buttons, darts, back seam
    strokes(c, 'ink', 'torso', fit, [[t.tOf(yBtn), t.m('hips'), FRONT + 0.03, FRONT + 0.1]], { taper: false, width: 0.0018 });
    bodyLines(c, 'ink', fit, t.m('hips', 0.01), { front: 0.3 });
    strokes(c, 'ink', 'torso', fit, [[t.m('hips', 0.01), t.m('shoulder', -0.05), BACK, BACK]], { taper: false, width: 0.0018 });
    torsoStrokes(c, 'ink', fit, [[t.m('belt', 0.03), t.m('chest', -0.03), 0.52, 0.5]], { taper: false, width: 0.0014 });
    buttonRow(c, 'buttons', t.tOf(yBtn - 0.01), t.tOf(yBtn - 0.085), 2, FRONT - 0.05, (th, tt) => fit(th, tt) + 0.001, 0.0085);
    // flap pockets on the hips, a welt on the breast with a folded square in it
    for (const s of [1, -1]) {
      patch(c, 'main', 'torso', t.m('belt', -0.012), t.m('belt', 0.022), FRONT + s * 0.5, FRONT + s * 1.02, (_k, th, tt) => fit(th, tt), 0.003, 3);
      strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0005, [[t.m('belt', 0.024), t.m('belt', 0.024), FRONT + s * 0.5, FRONT + s * 1.02]], { taper: false, width: 0.0014 });
    }
    const wy = t.m('chest', 0.0);
    piping(c, 'ink', 'torso', (f) => [wy + (0.008 * f) / L, FRONT - 0.42 - 0.26 * f], (th, tt) => fit(th, tt) + 0.0004, 0.0022, 5);
    if (!c.ragged) patch(c, 'tie', 'torso', wy + 0.004 / L, wy + 0.03 / L, FRONT - 0.64, FRONT - 0.46, (_k, th, tt) => fit(th, tt), 0.0025, 3);
    breastPocket(c, wy, FRONT - 0.55, fit(FRONT - 0.55, wy));
    for (const s of [1, -1]) insidePocket(c, t.m('chest', -0.02), FRONT + s * 0.2, fit(FRONT + s * 0.2, t.m('chest', -0.02)));
    // set-in sleeves with a line of shirt cuff showing
    const end = arm.m('wrist', -0.02);
    const sl = fitted(c, O - 0.004, { tight: 0.0035, slack: 0.004, folds: 0.0035 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck: high });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      if (!c.ragged) band(c, 'shirt', tube, end - 0.012 / AL, end + 0.014 / AL, sl(0, end) - 0.0045, 0.0022);
      rivets(c, 'buttons', tube, end - 0.014 / AL, [200 * DEG], sl(200 * DEG, end) + 0.0008, 0.004);
      rivets(c, 'buttons', tube, end - 0.028 / AL, [200 * DEG], sl(200 * DEG, end) + 0.0008, 0.004);
      strokes(c, 'ink', tube, sl, [[arm.m('elbow', 0.03), end, 195 * DEG, 185 * DEG]], { taper: false, width: 0.0014 });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.0), c.t.torso.m('collar', -0.03)), ...armCover(c.t.armL.m('wrist', -0.02))],
});

registerPart({
  id: 'parka',
  slot: 'top',
  ...filed('modern scifi wasteland'),
  label: 'Parka',
  tags: ['outer', 'ease', 'sleeved', 'thicksleeves'],
  channels: {
    main: { label: 'Shell', color: '#5f6e4c' },
    panel: { label: 'Storm flap & pockets', color: '#4d5a3e' },
    fur: { label: 'Fur trim', color: '#c9ae84', kind: 'fur' },
    lining: { label: 'Lining & cuffs', color: '#d1722a', kind: 'knit' },
    zip: { label: 'Snaps & toggles', color: '#b8b4a8', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const d = c.d;
    const arm = c.t.armL;
    const AL = arm.length;
    const O = LAYER.outer;
    const ease = torsoEase(c);
    const hem = t.m('hips');
    const waist = t.m('waist', -0.02);
    // quilted in broad baffles, drawn in at the waist by a cord
    const pitch = 0.072;
    const puff = (s: number) => 0.0034 * Math.pow(Math.abs(Math.sin((Math.PI * s) / pitch)), 0.6);
    const q1 = t.m('chest', 0.07);
    const fit: Fit = (th, tt) => O + ease(th, tt) * 0.8 + puff((tt - hem) * L) * (1 - smoothstep(q1 - 0.02 / L, q1, tt)) * (1 - near(th, FRONT, 0.26)) - 0.003 * Math.exp(-Math.pow(((tt - waist) * L) / 0.018, 2));
    const neck: Line = (th) => t.m('neckBase', 0.004 - 0.02 * near(th, FRONT, 0.5));
    c.loft('main', 'torso', { from: hem, to: neck, offset: (_k, th, tt) => fit(th, tt), lipEnd: 0.008, rows: 56 });
    const seams: number[] = [];
    for (let s = pitch; hem + s / L < q1 - 0.03 / L; s += pitch) seams.push(hem + s / L);
    rings(c, 'ink', 'torso', seams, fit, 0.0016);
    rings(c, 'ink', 'torso', [q1], fit, 0.0018, FRONT + 0.2, FRONT + TAU - 0.2);
    const tails: Peplum = { drop: 0.105, fit: (th, tt) => fit(th, tt) + 0.001, flare: 0.012, clear: 0.026 };
    peplum(c, 'main', tails);
    if (!c.ragged) peplum(c, 'panel', { ...tails, range: [0.8, 1], extra: 0.0025 });
    // storm flap over the zip, snapped shut
    ridge(c, 'panel', 'torso', hem, neck(FRONT) - 0.004 / L, FRONT, 0.14, (_k, th, tt) => fit(th, tt), 0.0036, 70);
    peplum(c, 'panel', { ...tails, theta: [FRONT - 0.11, FRONT + 0.11], range: [0, 0.99], extra: 0.003, lip: 0, cols: 2 });
    const lost = c.ragged ? Math.floor(c.rand(3) * 5) : -1;
    for (let i = 0; i < 5; i++) if (i !== lost) button(c, 'zip', lerp(t.m('hips', 0.03), t.m('chest', 0.09), i / 4), FRONT + 0.06, fit(FRONT, t.m('waist')) + 0.0042, 0.0062);
    // bellows pockets on the hips, their flaps snapped down
    for (const s of [1, -1]) {
      const a = FRONT + s * 0.78;
      const boxy = (k: number, th: number, w: number) => Math.pow(Math.max(0, near(th, a, w) * Math.sin(Math.PI * k)), 0.2);
      c.loft('panel', 'torso', { from: t.m('hips', 0.004), to: t.m('belt', 0.035), theta: [a - 0.36, a + 0.36], steps: 6, cols: 8, offset: (k, th, tt) => fit(th, tt) - 0.003 + 0.014 * boxy(k, th, 0.36) });
      c.loft('panel', 'torso', { from: t.m('belt', -0.004), to: t.m('belt', 0.042), theta: [a - 0.39, a + 0.39], steps: 4, cols: 8, offset: (k, th, tt) => fit(th, tt) - 0.003 + 0.019 * boxy(k, th, 0.39) });
      button(c, 'zip', t.m('belt', 0.008), a, fit(a, t.m('belt')) + 0.0165, 0.005);
      // the ends of the waist cord, each with a toggle
      const pts: Vector3[] = [];
      const b = FRONT + s * 0.2;
      for (let i = 0; i <= 4; i++) {
        const tt = waist - (i * 0.022) / L;
        t.surf(tt, b + s * 0.01 * i, _p, _n);
        pts.push(_p.clone().addScaledVector(_n, fit(b, tt) + 0.005 + 0.0015 * i));
      }
      const tip = skinAt(t, waist - 0.05 / L);
      sweep(c.m('lining'), pts, 0.0024, tip, { caps: true, cols: 5 });
      ball(c.m('zip'), xf(pts[4].toArray() as [number, number, number], [0, 0, 0], [0.0055, 0.008, 0.0055]), tip, { rows: 4, cols: 6 });
    }
    rings(c, 'ink', 'torso', [waist], (th, tt) => fit(th, tt) + 0.0004, 0.002);
    // the hood lies on the shoulders: a deep pouch behind, its fur-trimmed rim round the neck
    t.surf(t.m('collar', -0.012), BACK, _p, _n);
    const w = t.ring(t.m('shoulder')).r[0];
    const chest = c.rigid('Chest');
    ball(c.m('main'), xf([0, _p.y + 0.0, _p.z - 0.046], [0.5, 0, 0], [w * 0.9, 0.095, 0.082]), chest, {
      rows: 10,
      cols: 18,
      warp: (q) => {
        if (q.z > 0) q.z *= 0.5;
        q.y -= 0.28 * (1 - q.x * q.x);
      },
    });
    const rim = (th: number) => 0.014 + 0.014 * near(th, BACK, 1.8);
    c.loft('lining', 'torso', { from: (th) => neck(th) - 0.012 / L, to: (th) => neck(th) + 0.012 / L, steps: 3, offset: O + 0.001 });
    c.loft('main', 'torso', {
      from: (th) => neck(th) - 0.034 / L,
      to: (th) => neck(th) + (0.012 + 0.014 * near(th, BACK, 1.6)) / L,
      theta: [FRONT + 0.2, FRONT + TAU - 0.2],
      steps: 6,
      lipEnd: 0.012,
      offset: (k, th) => O + rim(th) * Math.sqrt(Math.sin(Math.PI * Math.min(1, k * 1.1))),
    });
    // fur: a thick roll along the rim, thinning where it has been torn out
    const N = 28;
    const furAt = (f: number) => {
      const th = lerp(FRONT + 0.22, FRONT + TAU - 0.22, f);
      const tt = neck(th) - (0.034 - 0.03 * near(th, BACK, 1.6)) / L;
      t.surf(tt, th, _p, _n);
      return { p: _p.clone().addScaledVector(_n, O + rim(th) + 0.016), tt };
    };
    const bald = c.torn ? 0.2 + 0.5 * c.rand(7) : -1;
    const runs: [number, number][] = bald < 0 ? [[0, N]] : [[0, Math.floor(bald * N) - 3], [Math.floor(bald * N) + 3, N]];
    for (const [i0, i1] of runs) {
      if (i1 - i0 < 2) continue;
      const pts: Vector3[] = [];
      const skins: Skin[] = [];
      for (let i = i0; i <= i1; i++) {
        const a = furAt(i / N);
        pts.push(a.p);
        skins.push(skinAt(t, a.tt));
      }
      const thin = c.ragged ? 0.78 : 1;
      sweep(c.m('fur'), pts, (f) => thin * (0.025 + 0.005 * Math.sin(f * 61 + i0)) * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, Math.min(f, 1 - f) * 6 + 0.25))), (_q, f) => skins[Math.round(f * (pts.length - 1))], { caps: true, cols: 8 });
    }
    // padded sleeves, quilted like the body, with a knit storm cuff inside each
    const end = arm.m('wrist', -0.014);
    const base = fitted(c, O - 0.002, { tight: 0.002, slack: 0.005, folds: 0.003 });
    const s0 = arm.m('shoulder', 0.03);
    const sl: Fit = (th, tt) => base(th, tt) + 0.9 * puff((tt - s0) * AL) * smoothstep(s0, s0 + 0.02 / AL, tt) * (1 - smoothstep(end - 0.03 / AL, end, tt));
    sleevesM(c, 'main', end, sl, { rows: 72, neck, lip: 0.008 });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      const qs: number[] = [];
      for (let s = pitch; s0 + s / AL < end - 0.02 / AL; s += pitch) qs.push(s0 + s / AL);
      rings(c, 'ink', tube, [s0 - 0.012 / AL, ...qs], sl, 0.0016);
      if (!c.ragged) band(c, 'lining', tube, end - 0.006 / AL, end + 0.016 / AL, sl(0, end) - 0.007, 0.003);
    });
    void d;
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.0), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.014))],
});

registerPart({
  id: 'bomber',
  slot: 'top',
  ...filed('modern'),
  label: 'Flight blouson',
  tags: ['outer', 'ease', 'sleeved', 'thicksleeves'],
  channels: {
    main: { label: 'Nylon', color: '#4d5c3d' },
    knit: { label: 'Ribbed collar, cuffs & hem', color: '#20241b', kind: 'knit' },
    lining: { label: 'Lining', color: '#d9661c' },
    zip: { label: 'Zips & snaps', color: '#b8b4a8', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const AL = arm.length;
    const O = LAYER.outer;
    const ease = torsoEase(c);
    const hem = t.m('belt', -0.03);
    const hemTop = t.m('belt', 0.03);
    // the body blouses out over a tight ribbed hem
    const fit: Fit = (th, tt) => O + ease(th, tt) - 0.006 * (1 - smoothstep(hem, hemTop, tt)) + 0.008 * Math.sin(Math.PI * smoothstep(hemTop - 0.01 / L, hemTop + 0.09 / L, tt));
    const neck: Line = (th) => t.m('neckBase', -0.01 - 0.022 * near(th, FRONT, 0.5));
    c.loft('main', 'torso', { from: hem, to: neck, offset: (_k, th, tt) => fit(th, tt), lipStart: 0.007, lipEnd: 0.006, rows: 40 });
    const ribs = 44;
    const rib = (th: number) => 0.0009 * Math.cos(th * ribs);
    if (!c.ragged) c.loft('knit', 'torso', { from: hem - 0.004 / L, to: hemTop, steps: 5, cols: ribs * 2, offset: (k, th) => O - 0.008 + 0.0055 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) + rib(th) });
    bodyLines(c, 'ink', fit, hemTop + 0.01 / L);
    // the lining shows inside a ribbed collar that stands open at the throat
    c.loft('lining', 'torso', { from: (th) => neck(th) - 0.012 / L, to: (th) => neck(th) + 0.022 / L, steps: 3, offset: (k) => O - 0.0035 - 0.004 * k });
    c.loft('knit', 'torso', {
      from: (th) => neck(th) - 0.014 / L,
      to: (th) => neck(th) + 0.034 / L,
      theta: [FRONT + 0.16, FRONT + TAU - 0.16],
      steps: 6,
      cols: 56,
      lipEnd: 0.005,
      offset: (k, th) => O - 0.002 + 0.006 * Math.sin(Math.PI * Math.min(1, k * 1.2)) + 0.004 * k + rib(th * 1.3),
    });
    // zip tape and teeth down the front, the pull at the top
    const z1 = neck(FRONT) - 0.004 / L;
    ridge(c, 'knit', 'torso', hem, z1, FRONT, 0.085, (_k, th, tt) => fit(th, tt), 0.0026, 60);
    strokes(c, 'zip', 'torso', (th, tt) => fit(th, tt) + 0.0032, [[hem + 0.004 / L, z1, FRONT, FRONT]], { taper: false, width: 0.0036, n: 24 });
    t.surf(z1 - 0.02 / L, FRONT, _p, _n);
    ball(c.m('zip'), facing(_p.clone().addScaledVector(_n, fit(FRONT, z1) + 0.0062), _n, [0.0055, 0.013, 0.0025]), skinAt(t, z1), { rows: 4, cols: 6 });
    // slanted pockets with snapped flaps
    for (const s of [1, -1]) {
      const path = (f: number): [number, number] => [t.m('belt', 0.05) + (0.07 * (f - 0.5)) / L, FRONT + s * (0.52 + 0.3 * f)];
      piping(c, 'main', 'torso', path, (th, tt) => fit(th, tt) + 0.001, 0.0075, 6, 5);
      piping(c, 'ink', 'torso', path, (th, tt) => fit(th, tt) + 0.0078, 0.0012, 6, 4);
      const [bt, bth] = path(0.5);
      button(c, 'zip', bt, bth, fit(bth, bt) + 0.0082, 0.0052);
    }
    // sleeves: full, gathered into ribbed cuffs; a utility pocket on the left one
    const end = arm.m('wrist', -0.012);
    const sl = fitted(c, O - 0.003, { tight: 0.003, slack: 0.006, folds: 0.004 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      if (!c.ragged) c.loft('knit', tube, { from: end - 0.04 / AL, to: end + 0.006 / AL, steps: 5, cols: 28, offset: (k, th) => sl(th, end) - 0.004 + 0.0045 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) + 0.0008 * Math.cos(th * 14) });
      if (sgn < 0) return;
      const a0 = arm.m('bicep', -0.02);
      const a1 = arm.m('bicep', 0.065);
      patch(c, 'main', tube, a0, a1, 48 * DEG, 132 * DEG, (_k, th, tt) => sl(th, tt), 0.0042, 5);
      strokes(c, 'zip', tube, (th, tt) => sl(th, tt) + 0.0046, [[a0 + 0.012 / AL, a0 + 0.012 / AL, 58 * DEG, 122 * DEG]], { taper: false, width: 0.0017 });
      // pen slots sewn onto the pocket
      for (const a of [74, 90, 106]) strokes(c, 'ink', tube, (th, tt) => sl(th, tt) + 0.0046, [[a0 + 0.028 / AL, a1 - 0.012 / AL, a * DEG, a * DEG]], { taper: false, width: 0.0012 });
      if (!c.torn) for (const a of [82, 98]) piping(c, 'lining', tube, (f) => [a0 + (0.004 + 0.03 * f) / AL, a * DEG], (th, tt) => sl(th, tt) + 0.0062, 0.0026, 3, 5);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('belt', 0.0), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'labcoat',
  slot: 'top',
  ...filed('modern scifi'),
  keeps: BREAST_POCKET,
  label: 'Lab coat',
  tags: ['outer', 'open', 'skirted', 'swept', 'sleeved', 'thicksleeves'],
  channels: {
    main: { label: 'Coat', color: '#eceee9' },
    trim: { label: 'Collar, belt & pockets', color: '#dfe2dc' },
    shirt: { label: 'Shirt', color: '#7f9bb3' },
    buttons: { label: 'Buttons', color: '#8a8f96', kind: 'plastic' },
    pens: { label: 'Pens', color: '#2a4f9a', kind: 'plastic' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const O = LAYER.outer;
    const gap = 0.24;
    const open: [number, number] = [FRONT + gap, FRONT + TAU - gap];
    const waistY = t.sOf(t.m('waist', -0.02));
    openFront(c, { hem: t.m('waist', -0.03), gap, offset: O, sleeveTo: c.t.armL.m('wrist', -0.012), sleeveOffset: O - 0.004, collar: 0.04, rows: 18, shirtFront: gap + 0.5, cuffChannel: 'main' });
    // straight tails to the knee
    const tails = { top: waistY, hem: c.d.hipY - c.d.legU + 0.01, offset: O, flare: 0.2, theta: open, pleats: 4, pleatDepth: 0.008, cols: 36, stiff: 0.05, clear: 0.046, blend: [0.07, -0.03] as [number, number], seat: 0.09, sweep: 1 };
    skirt(c, 'main', tails);
    skirtLines(c, 'ink', tails, [BACK], [0.34, 0.98], 0.006);
    skirtLines(c, 'ink', tails, [BACK - 0.7, BACK + 0.7], [0.08, 0.7]);
    // the waist seam, and a half belt buttoned across the back
    band(c, 'main', 'torso', t.m('waist', -0.042), t.m('waist', -0.006), O - 0.0015, 0.003, { theta: open });
    band(c, 'trim', 'torso', t.m('waist', -0.05), t.m('waist', 0.0), O, 0.0055, { theta: [BACK - 0.85, BACK + 0.85], cols: 14 });
    for (const s of [1, -1]) button(c, 'buttons', t.m('waist', -0.025), BACK + s * 0.7, O + 0.0055, 0.008);
    buttonRow(c, 'buttons', t.m('waist', 0.02), t.m('chest', -0.01), 3, FRONT + gap + 0.09, O + 0.001, 0.008);
    // big patch pockets on the tails, a breast pocket full of pens
    for (const s of [1, -1]) {
      const a = FRONT + s * 0.95;
      skirt(c, 'trim', { ...tails, theta: [a - 0.3, a + 0.3], range: [0.2, 0.47], extra: 0.003, lip: 0, cols: 6 });
      skirt(c, 'ink', { ...tails, theta: [a - 0.3, a + 0.3], range: [0.235, 0.25], extra: 0.0042, lip: 0, cols: 6 });
    }
    const pk0 = t.m('chest', -0.05);
    const pk1 = t.m('chest', 0.02);
    const a0 = FRONT - 0.78;
    const a1 = FRONT - 0.42;
    patch(c, 'trim', 'torso', pk0, pk1, a0, a1, O, 0.003, 4);
    breastPocket(c, pk1, (a0 + a1) / 2, O);
    const pens = c.torn ? 0 : c.ragged ? 1 : 3;
    for (let i = 0; i < pens; i++) {
      const a = lerp(a0 + 0.07, a1 - 0.07, i / 2);
      piping(c, 'pens', 'torso', (f) => [pk1 - (0.012 - 0.036 * f) / L, a], O + 0.0045, 0.0028, 3, 5);
      strokes(c, 'buttons', 'torso', O + 0.007, [[pk1 - 0.014 / L, pk1 + 0.016 / L, a + 0.012, a + 0.012]], { taper: false, width: 0.0011 });
    }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('collar', -0.025)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'flannel',
  slot: 'top',
  ...filed('modern wasteland'),
  keeps: BREAST_POCKETS,
  label: 'Plaid overshirt',
  tags: ['outer', 'open', 'ease', 'halfsleeves'],
  channels: {
    main: { label: 'Flannel', color: '#a3352b', kind: 'felt' },
    check: { label: 'Check', color: '#2a1d1b', kind: 'felt' },
    shirt: { label: 'T-shirt', color: '#e6e1d4', kind: 'knit' },
    buttons: { label: 'Buttons', color: '#e9e2cf', kind: 'plastic' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const AL = arm.length;
    const O = LAYER.outer;
    const S = LAYER.top - 0.003;
    const gap = 0.3;
    const open: [number, number] = [FRONT + gap, FRONT + TAU - gap];
    const ease = torsoEase(c);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    // the tee underneath: what shows in the opening, and its hem below
    const tee = neckline(c, 0.006);
    bodice(c, 'shirt', t.m('hips', 0.035), tee, S, [FRONT - gap - 0.5, FRONT + gap + 0.5], 28, 10);
    collarTrim(c, 'shirt', tee, S, 0.012);
    const line: Line = () => t.m('neckBase', -0.012);
    const hem = t.m('hips', 0.02);
    bodice(c, 'main', hem, line, (_k, th, tt) => fit(th, tt), open, 28);
    frontEdges(c, 'main', hem, line, gap, O, LAYER.top, ease, 28);
    turnCollar(c, 'main', O - 0.002, { gap: gap * 0.6, leaf: 0.032, point: 0.036, roll: 0.012, spread: 0.9 });
    bodyLines(c, 'ink', fit, hem + 0.01 / L, { front: gap + 0.06 });
    // the check: pairs of dark lines woven both ways
    const lift: Fit = (th, tt) => fit(th, tt) + 0.0006;
    const yoke = t.m('shoulder', -0.04);
    const cols = spread(open[0] + 0.14, open[1] - 0.14, 11);
    strokes(c, 'check', 'torso', lift, cols.map((a) => [hem + 0.008 / L, yoke + (0.03 * Math.abs(Math.sin(a))) / L, a, a]), { taper: false, width: 0.0026, n: 12 });
    const rows: number[] = [];
    for (let tt = hem + 0.035 / L; tt < yoke; tt += 0.085 / L) rows.push(tt);
    strokes(c, 'check', 'torso', lift, rows.flatMap((tt) => [[tt, tt, open[0] + 0.02, BACK], [tt, tt, BACK, open[1] - 0.02]] as [number, number, number, number][]), { taper: false, width: 0.0026, n: 22 });
    for (const s of [1, -1]) buttonRow(c, 'buttons', hem + 0.05 / L, t.m('chest', 0.04), 4, FRONT + s * (gap + 0.06), (th, tt) => fit(th, tt) + 0.0008, 0.006, s);
    // flapped chest pockets
    for (const s of [1, -1]) {
      patch(c, 'main', 'torso', t.m('chest', -0.05), t.m('chest', 0.025), FRONT + s * 0.42, FRONT + s * 0.82, (_k, th, tt) => fit(th, tt), 0.0032, 4);
      strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0034, [[t.m('chest', 0.002), t.m('chest', 0.002), FRONT + s * 0.44, FRONT + s * 0.8]], { taper: false, width: 0.0014 });
      button(c, 'buttons', t.m('chest', -0.006), FRONT + s * 0.62, fit(FRONT + s * 0.62, t.m('chest')) + 0.0038, 0.0048);
      breastPocket(c, t.m('chest', 0.002), FRONT + s * 0.62, fit(FRONT + s * 0.62, t.m('chest', 0.002)));
    }
    // sleeves rolled above the elbow
    const end = arm.m('elbow', -0.035);
    const sl = fitted(c, O - 0.004, { tight: 0.003, slack: 0 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck: line });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      const up: Fit = (th, tt) => sl(th, tt) + 0.0006;
      rings(c, 'check', tube, [arm.m('shoulder', 0.075)], up, 0.0024);
      strokes(c, 'check', tube, up, [45, 135, 225, 315].map((a) => [arm.m('shoulder', 0.03), end - 0.045 / AL, a * DEG, a * DEG]), { taper: false, width: 0.0024, n: 8 });
      if (c.torn) return;
      for (const [a, b, h] of [[0.05, 0.004, 0.0055], [0.038, 0.008, 0.008]]) band(c, 'main', tube, end - a / AL, end + b / AL, sl(0, end) + 0.0004, h);
      rings(c, 'check', tube, [end - 0.016 / AL], sl(0, end) + 0.0088, 0.0024);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('collar', -0.045)), ...armCover(c.t.armL.m('elbow', -0.035))],
});

registerPart({
  id: 'hivis',
  slot: 'top',
  ...filed('modern'),
  label: 'Safety vest',
  tags: ['outer', 'sleeved', 'sleeves'],
  channels: {
    main: { label: 'Vest', color: '#e8d21d' },
    band: { label: 'Reflective bands', color: '#d9dde0', kind: 'plastic' },
    under: { label: 'Work shirt', color: '#4b5560', kind: 'knit' },
    trim: { label: 'Binding & zip', color: '#2a2c30' },
    id: { label: 'ID card', color: '#f1f1ec', kind: 'plastic' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const O = LAYER.outer - 0.0015;
    const S = LAYER.top - 0.003;
    // the long-sleeved shirt underneath
    const crew = neckline(c, -0.004);
    bodice(c, 'under', t.m('hips', 0.042), crew, S);
    collarTrim(c, 'under', crew, S, 0.016);
    const wrist = arm.m('wrist', -0.012);
    const usl = fitted(c, LAYER.top - 0.001, { tight: 0.004, slack: 0.005, folds: 0.0035 });
    fittedSleeves(c, 'under', wrist, usl, { ink: 'ink', neck: crew });
    if (!c.ragged) cuffs(c, 'under', wrist, usl(0, wrist) - 0.0015, 0.035, 0.004);
    // the vest: cut away for the arms, a shallow V, zipped
    const line: Line = (th) => {
      let dd = Math.abs(th - FRONT) % TAU;
      if (dd > Math.PI) dd = TAU - dd;
      return t.m('collar', 0.012 - 0.125 * (near(th, 0, 1.0) + near(th, Math.PI, 1.0)) - 0.11 * Math.max(0, 1 - dd / 0.75) - 0.012 * near(th, BACK, 0.9));
    };
    const ease = (th: number, tt: number) => 0.008 * (near(th, 0, 1.25) + near(th, Math.PI, 1.25)) * smoothstep(t.m('chest', -0.02), t.m('chest', 0.05), tt);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    const hem = t.m('hips', 0.03);
    c.loft('main', 'torso', { from: hem, to: line, offset: (_k, th, tt) => fit(th, tt), lipStart: 0.007, lipEnd: 0.006, rows: 34 });
    collarTrim(c, 'trim', line, O + 0.0005, 0.009);
    band(c, 'trim', 'torso', hem, hem + 0.012 / L, O + 0.0004, 0.0016);
    const z1 = line(FRONT) - 0.006 / L;
    strokes(c, 'trim', 'torso', (th, tt) => fit(th, tt) + 0.0006, [[hem + 0.01 / L, z1, FRONT, FRONT]], { taper: false, width: 0.0028, n: 14 });
    // two bands round the body and one over each shoulder; a torn vest has lost a length of tape
    const lift: Fit = (th, tt) => fit(th, tt) + 0.0008;
    const bandAt = (y0: number, y1: number, th0: number, th1: number) => c.loft('band', 'torso', { from: y0, to: y1, steps: 3, theta: [th0, th1], cols: Math.max(4, Math.round(((th1 - th0) / TAU) * 40)), offset: (k, th, tt) => lift(th, tt) + 0.0012 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    const b0 = t.m('belt', 0.03);
    const b1 = t.m('waist', 0.02);
    const cut = c.torn ? FRONT + 0.5 + c.rand(2) * 2 : 0;
    for (const y of [b0, b1]) {
      if (cut && y === b1) {
        bandAt(y, y + 0.045 / L, cut + 0.5, cut + TAU - 0.12);
      } else bandAt(y, y + 0.045 / L, 0, TAU);
    }
    for (const s of [1, -1])
      for (const centre of [FRONT, BACK]) {
        const a = centre + s * 0.5;
        c.loft('band', 'torso', { from: b1 + 0.04 / L, to: (th) => line(th) - 0.008 / L, theta: [a - 0.12, a + 0.12], steps: 10, cols: 3, offset: (_k, th, tt) => lift(th, tt) + 0.0008 });
      }
    // a clear pocket on the left breast with a card in it, and a pen loop beside the zip
    const k0 = t.m('chest', -0.045);
    const k1 = t.m('chest', 0.02);
    patch(c, 'trim', 'torso', k0, k1, FRONT - 0.36, FRONT - 0.1, (_k, th, tt) => fit(th, tt), 0.0028, 4);
    if (!c.torn) patch(c, 'id', 'torso', k0 + 0.008 / L, k1 - 0.008 / L, FRONT - 0.335, FRONT - 0.125, (_k, th, tt) => fit(th, tt) + 0.0022, 0.002, 3);
    bodyLines(c, 'ink', fit, hem + 0.014 / L, { armpit: false });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

// ---- bottoms ----------------------------------------------------------------------

/** How far a ragged hem has ridden up one leg (metres), different for each side. */
const frayed = (c: Ctx, sgn: number, max: number): number => (c.ragged ? max * c.rand(sgn > 0 ? 11 : 12) : 0);

registerPart({
  id: 'slacks',
  slot: 'bottom',
  ...filed('machine europe | modern scifi'),
  keeps: FRONT_POCKETS,
  tags: ['trousers'],
  label: 'Suit trousers',
  channels: {
    main: { label: 'Cloth', color: '#2c3344', kind: 'felt' },
    belt: { label: 'Belt', color: '#1d1a18', kind: 'leather' },
    buckle: { label: 'Buckle', color: '#c8c9cc', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const top = seat(c, 'main', LAYER.bottom);
    const leg = c.t.legL;
    const L = leg.length;
    const knee = leg.m('knee', 0.01);
    const fold = creases(leg, knee, BACK, 0.003);
    const end = leg.m('ankle', -0.022);
    // cut straight from the thigh, with one soft break over the shoe
    const off: Off = (_k, th, t) => {
      const k = t / end;
      return LAYER.bottom + 0.001 + 0.0045 * smoothstep(0.08, 0.5, k) + fold(th, t) + 0.004 * smoothstep(0.86, 0.93, k) * (1 - smoothstep(0.95, 1, k)) * near(th, FRONT, 1.5);
    };
    const rows = finer(leg, knee, 26, 0.14);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const to = end - frayed(c, sgn, 0.05) / L;
      c.loft('main', tube, { from: 0, to, offset: off, lipEnd: 0.006, rows });
      // pressed creases, front and back
      for (const a of [FRONT, BACK]) {
        ridge(c, 'main', tube, leg.m('hip', a === FRONT ? 0.1 : 0.14), to - 0.004 / L, a, 0.055, off, 0.0026, rows);
        strokes(c, 'ink', tube, (th, t) => off(0, th, t) + 0.0028, [[leg.m('hip', a === FRONT ? 0.12 : 0.16), to - 0.02 / L, a, a]], { taper: false, width: 0.0011, n: 16 });
      }
      // turn-ups
      if (!c.ragged) band(c, 'main', tube, to - 0.04 / L, to + 0.002 / L, off(0, 0, to) + 0.0005, 0.0032);
      legLines(c, 'ink', tube, sgn, (th, t) => off(0, th, t), to, { stack: false });
    });
    tailoring(c, 'main', top, LAYER.bottom, { loops: true, back: false, ink: 'ink' });
    // jetted seat pockets, each with a button
    for (const s of [1, -1]) {
      piping(c, 'ink', 'torso', (f) => [top * 0.72, BACK + s * (0.28 + 0.46 * f)], LAYER.bottom + 0.0006, 0.002, 5);
      rivets(c, 'buckle', 'torso', top * 0.72 - 0.014 / c.t.torso.length, [BACK + s * 0.51], LAYER.bottom + 0.0006, 0.0042);
    }
    band(c, 'belt', 'torso', top - 0.027, top - 0.006, LAYER.bottom, 0.0026);
    beltPlate(c, 'buckle', top - 0.0165, LAYER.bottom + 0.001, 0.72);
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', c.ragged ? -0.075 : -0.022))],
});

registerPart({
  id: 'joggers',
  slot: 'bottom',
  ...filed('modern'),
  tags: ['bulky'],
  label: 'Track pants',
  channels: {
    main: { label: 'Jersey', color: '#5c6370', kind: 'knit' },
    stripe: { label: 'Side stripes', color: '#e9e6df' },
    rib: { label: 'Waistband & cuffs', color: '#454b56', kind: 'knit' },
    cord: { label: 'Drawstring', color: '#e9e6df' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const TL = t.length;
    const leg = c.t.legL;
    const L = leg.length;
    const top = t.m('belt', 0.035);
    const seatOff: Off = (_k, _th, tt) => LAYER.bottom + 0.001 + 0.006 * (1 - smoothstep(0.3, 0.62, tt / top));
    c.loft('main', 'torso', { from: 0, to: top, lipEnd: 0.006, rows: 60, offset: seatOff });
    // a broad ribbed waistband with the cord tied in front
    const ribs = 40;
    c.loft('rib', 'torso', { from: top - 0.04 / TL, to: top + 0.002 / TL, steps: 5, cols: ribs * 2, offset: (k, th) => LAYER.bottom + 0.0002 + 0.0026 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) + 0.0005 * Math.cos(th * ribs) });
    const wy = top - 0.02 / TL;
    for (const s of [1, -1]) {
      if (c.torn && s < 0) continue;
      const pts: Vector3[] = [];
      const len = (s > 0 ? 0.115 : 0.095) * (c.ragged ? 0.75 : 1);
      for (let i = 0; i <= 5; i++) {
        const tt = wy - (len * i) / 5 / TL;
        t.surf(tt, FRONT + s * (0.07 + 0.012 * i), _p, _n);
        pts.push(_p.clone().addScaledVector(_n, seatOff(0, FRONT, tt) + (i === 0 ? -0.001 : 0.0018)));
      }
      const sk = skinAt(t, wy - 0.04 / TL);
      sweep(c.m('cord'), pts, (): [number, number] => [0.0015, 0.0028], sk, { caps: true, cols: 6, up: new Vector3(0, 0, 1) });
      ball(c.m('cord'), xf(pts[5].toArray() as [number, number, number], [0, 0, 0], [0.0045, 0.007, 0.0024]), sk, { rows: 4, cols: 6 });
      rivets(c, 'ink', 'torso', wy, [FRONT + s * 0.07], LAYER.bottom + 0.0026, 0.0032);
    }
    // seams of the seat and the slanted pockets
    strokes(c, 'ink', 'torso', (th, tt) => seatOff(0, th, tt), [[top - 0.05 / TL, top * 0.35, BACK, BACK], [top - 0.05 / TL, top * 0.45, FRONT, FRONT]], { taper: false, width: 0.0016 });
    for (const s of [1, -1]) piping(c, 'ink', 'torso', (f) => [top - (0.05 + 0.09 * f) / TL, FRONT + s * (0.62 + 0.42 * f)], (th, tt) => seatOff(0, th, tt) + 0.0005, 0.0022, 6);
    // loose legs that taper into a ribbed cuff
    const cuffed = !c.ragged;
    const end = leg.m('ankle', -0.03);
    const knee = leg.m('knee', 0.01);
    const fold = creases(leg, knee, BACK, 0.004);
    const loose = (k: number, th: number, tt: number, sgn: number) => {
      const bag = (0.005 + 0.007 * Math.sin(Math.PI * Math.pow(k, 0.85))) * smoothstep(0.0, 0.3, k) - (cuffed ? 0.006 : 0.002) * smoothstep(0.86, 1, k);
      // the cloth piles up over the cuff
      const pile = cuffed ? 0.0045 * smoothstep(0.8, 0.9, k) * (1 - smoothstep(0.93, 0.98, k)) : 0;
      return LAYER.bottom + 0.003 + bag * (1 - 0.5 * near(th, outer(-sgn), 1.2)) + pile + (tt > 0 ? fold(th, tt) : 0);
    };
    const rows = finer(leg, knee, 26, 0.14);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const to = end - frayed(c, sgn, 0.07) / L;
      const fit = (th: number, tt: number) => loose(tt / end, th, tt, sgn);
      c.loft('main', tube, { from: 0, to, offset: (_k, th, tt) => fit(th, tt), lipEnd: 0.006, rows });
      if (cuffed) c.loft('rib', tube, { from: to - 0.012 / L, to: to + 0.045 / L, steps: 5, cols: 28, offset: (k, th) => LAYER.bottom - 0.001 + 0.0045 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) + 0.0007 * Math.cos(th * 14) });
      // two stripes down the outside
      for (const a of [-0.11, 0.11]) ridge(c, 'stripe', tube, leg.m('hip', 0.015), to - (cuffed ? 0.012 : 0.004) / L, outer(sgn) + a, 0.065, (_k, th, tt) => fit(th, tt), 0.0016, rows);
      legLines(c, 'ink', tube, sgn, fit, to, { seam: false, stack: cuffed });
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', c.ragged ? -0.1 : -0.03))],
});

registerPart({
  id: 'overalls',
  slot: 'bottom',
  ...filed('steam machine europe frontier | modern wasteland'),
  keeps: { ...FRONT_POCKETS, ...SEAT_POCKETS },
  tags: ['trousers'],
  label: 'Bib overalls',
  channels: {
    main: { label: 'Denim', color: '#42628f', kind: 'denim' },
    pocket: { label: 'Pockets & patches', color: '#37557f', kind: 'denim' },
    metal: { label: 'Buckles & buttons', color: '#c9a455', kind: 'metal' },
    stitch: { label: 'Stitching', color: '#d9a441' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const TL = t.length;
    const d = c.d;
    const leg = c.t.legL;
    const L = leg.length;
    // Over whatever top is worn, but under plate, and under a top with a skirt: there the denim lies on the body, and of
    // the bib only what an open front shows is made. On the top's own layer its seat came through a coat's tails, and
    // the bib stood on a tunic without its straps.
    const under = c.has('top', 'skirted');
    const open = under && c.has('top', 'open');
    const bib = !under || open;
    const inside = under || c.has('top', 'armor');
    const base = !c.worn.top ? LAYER.bottom + 0.002 : inside ? LAYER.top + 0.0015 : topLayer(c) + 0.0025;
    const ease = topEase(c);
    const hips = t.m('hips');
    const dist = (th: number, a: number) => {
      let x = Math.abs(th - a) % TAU;
      if (x > Math.PI) x = TAU - x;
      return x;
    };
    const shown = (th: number) => (!under ? 1 : open ? 1 - smoothstep(0.9, 1.3, dist(th, FRONT)) : 0);
    const W: Fit = (th, tt) => lerp(LAYER.bottom + 0.002, base + ease(th, tt), shown(th) * smoothstep(hips * 0.6, hips * 1.02, tt));
    const wOff: Off = (_k, th, tt) => W(th, tt);
    const waist = t.m('belt', 0.06);
    const bibTop = t.m('chest', 0.035);
    const backTop = t.m('chest', 0.0);
    const bibW = 0.5;
    const line: Line = (th) => waist + (bib ? (bibTop - waist) * (1 - smoothstep(bibW, bibW + 0.2, dist(th, FRONT))) : 0) + (under ? 0 : (backTop - waist) * (1 - smoothstep(0.12, 0.8, dist(th, BACK))));
    c.loft('main', 'torso', { from: 0, to: line, offset: wOff, lipEnd: 0.005, rows: 56, cols: 64 });
    // doubled seams: round the waist, along the top of the bib
    const st: Fit = (th, tt) => W(th, tt) + 0.0006;
    for (const y of [waist - 0.012 / TL, waist - 0.03 / TL]) rings(c, 'stitch', 'torso', [y], st, 0.0013);
    if (bib) {
      strokes(c, 'stitch', 'torso', st, [[bibTop - 0.014 / TL, bibTop - 0.014 / TL, FRONT - bibW + 0.03, FRONT + bibW - 0.03]], { taper: false, width: 0.0013, n: 10 });
      for (const s of [1, -1]) strokes(c, 'stitch', 'torso', st, [[waist, bibTop - 0.014 / TL, FRONT + s * (bibW + 0.13), FRONT + s * (bibW - 0.03)]], { taper: false, width: 0.0013, n: 10 });
    }
    tailoring(c, 'main', waist, wOff, { ink: 'ink' });
    if (bib) {
      // the bib pocket, split for a pencil
      const p0 = t.m('chest', -0.095);
      const p1 = t.m('chest', -0.012);
      patch(c, 'pocket', 'torso', p0, p1, FRONT - 0.3, FRONT + 0.3, wOff, 0.0034, 5);
      strokes(c, 'stitch', 'torso', (th, tt) => W(th, tt) + 0.0036, [[p0 + 0.01 / TL, p1 - 0.008 / TL, FRONT + 0.14, FRONT + 0.14], [p1 - 0.012 / TL, p1 - 0.012 / TL, FRONT - 0.26, FRONT + 0.26]], { taper: false, width: 0.0012 });
    }
    // buttons at the side openings
    if (!under) for (const y of [0.02, 0.06]) for (const s of [0, Math.PI]) rivets(c, 'metal', 'torso', waist - y / TL, [s], W(s, waist) + 0.0008, 0.0062);
    // straps: from the point of the back, over the shoulders, to a buckle on each corner of the bib
    const sY = d.shoulderY;
    const gap = !c.worn.top ? LAYER.under + 0.0055 : inside ? LAYER.under + 0.004 : base + 0.0025;
    const skin = torsoSkin(c);
    const yb = t.sOf(backTop) - 0.02 - sY;
    const yf = t.sOf(bibTop) - 0.012 - sY;
    const keys = [[-84, yb], [-76, lerp(yb, 0, 0.5)], [-64, -0.045], [-50, 0.004], [-24, 0.046], [22, 0.05], [52, 0.004], [61, lerp(yf, 0, 0.55)], [64, yf]];
    const path = smooth(keys, 4);
    for (const sgn of bib ? [1, -1] : []) {
      const pts = path.map(([th, dy]) => onTorso(c, sgn > 0 ? th * DEG : Math.PI - th * DEG, sY + dy, gap));
      const hook = pts[pts.length - 1];
      const sk = skin(hook.p).slice() as Skin;
      // a torn pair hangs from one strap: the other has gone, and left its button behind
      if (!(c.torn && sgn < 0)) {
        ribbon(c.m('main'), pts, 0.017, inside ? 0.0028 : 0.0038, skin);
        if (!inside) slab(c.m('metal'), { p: hook.p.clone().addScaledVector(hook.n, 0.003), n: hook.n }, Y, 0.03, 0.036, 0.006, sk, { square: 0.85 });
      }
      if (!inside) ball(c.m('metal'), facing(hook.p.clone().addScaledVector(hook.n, 0.007).add(new Vector3(0, -0.006, 0)), hook.n, [0.0075, 0.0075, 0.004]), sk, { rows: 4, cols: 8 });
    }
    // legs: straight and roomy, turned up at the hem
    const end = leg.m('ankle', -0.03);
    const knee = leg.m('knee', 0.01);
    const fold = creases(leg, knee, BACK, 0.004);
    const off: Off = (_k, th, tt) => {
      const k = tt / end;
      const x = (tt * L) / 0.034 + 0.24 * Math.sin(th);
      const stack = 0.005 * smoothstep(0.84, 0.92, k) * (1 - smoothstep(0.965, 0.99, k)) * Math.pow(x - Math.floor(x), 1.6);
      return LAYER.bottom + 0.002 + 0.004 * smoothstep(0.1, 0.6, k) + fold(th, tt) + stack;
    };
    const dense = finer(leg, knee, 26, 0.14);
    const rows = (tt: number) => (tt > end * 0.82 ? (3.5 * L) / 0.034 : dense(tt));
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const to = end - frayed(c, sgn, 0.06) / L;
      const fit = (th: number, tt: number) => off(0, th, tt);
      c.loft('main', tube, { from: 0, to, offset: off, lipEnd: 0.006, rows });
      ridge(c, 'main', tube, leg.m('hip', 0.03), to, outer(sgn), 0.07, off, 0.0016, rows);
      strokes(c, 'stitch', tube, (th, tt) => fit(th, tt) + 0.0018, [[leg.m('hip', 0.04), to - 0.03 / L, outer(sgn) + 0.09, outer(sgn) + 0.09]], { taper: false, width: 0.0011, n: 16 });
      if (!c.ragged) band(c, 'pocket', tube, to - 0.05 / L, to + 0.002 / L, LAYER.bottom + 0.004, 0.0034);
      legLines(c, 'ink', tube, sgn, fit, to, { stack: true });
      if (sgn > 0) {
        // a hammer loop and a rule pocket on the left thigh
        piping(c, 'main', tube, (f) => [leg.m('hip', 0.13) + (0.018 * Math.sin(Math.PI * f)) / L, outer(sgn) + lerp(-0.2, 0.75, f)], (th, tt) => fit(th, tt) + 0.0035 * Math.sin(Math.PI * Math.min(1, Math.max(0, (th - outer(sgn) + 0.2) / 0.95))) + 0.001, 0.0052, 8, 5);
        patch(c, 'pocket', tube, leg.m('hip', 0.17), leg.m('hip', 0.275), outer(sgn) - 0.42, outer(sgn) + 0.2, off, 0.0034, 5);
      }
      // a knee that has been patched once already
      if (c.ragged && sgn < 0) {
        const k0 = leg.m('knee', -0.06);
        const k1 = leg.m('knee', 0.055);
        patch(c, 'pocket', tube, k0, k1, FRONT - 0.75, FRONT + 0.7, off, 0.0034, 6);
        strokes(c, 'stitch', tube, (th, tt) => fit(th, tt) + 0.0036, [[k0 + 0.01 / L, k0 + 0.012 / L, FRONT - 0.62, FRONT + 0.58], [k1 - 0.012 / L, k1 - 0.01 / L, FRONT - 0.62, FRONT + 0.58]], { taper: false, width: 0.0013 });
      }
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.06)), ...legCover(c.t.legL.m('ankle', c.ragged ? -0.09 : -0.03))],
});

// ---- shoes ------------------------------------------------------------------------

const OXFORDS: B.BootSpec = {
  off: 0.007,
  top: 0.03,
  topFn: (th) => 0.01 * near(th, BACK, 1.1) - 0.012 * Math.abs(Math.cos(th)),
  shaftOff: (k) => 0.0105 + 0.002 * (1 - k),
  throat: 0.014,
  sole: 0.008,
  margin: 0.0032,
  heel: 0.016,
  toe: 'point',
  crisp: 0.26,
};
registerPart({
  id: 'oxfords',
  slot: 'boots',
  ...filed('steam machine europe | modern'),
  label: 'Oxford shoes',
  channels: {
    main: { label: 'Leather', color: '#2a1a12', kind: 'leather' },
    cap: { label: 'Toe cap & counter', color: '#1c110c', kind: 'leather' },
    sole: { label: 'Sole & heel', color: '#15100d', kind: 'leather' },
    welt: { label: 'Welt', color: '#5b4530', kind: 'leather' },
    laces: { label: 'Laces', color: '#17110e' },
  },
  build(c) {
    c.sides((side, sgn) => {
      const sh = B.shoe(c, side, sgn, OXFORDS);
      const { ft } = sh;
      B.upper(sh, 'main');
      B.sole(sh, 'sole');
      B.welt(sh, 'welt', 0.0024);
      B.heelLines(sh, 'welt', [0.5], 0.001);
      B.shaft(sh, 'main');
      B.collar(sh, 'main', 0.003, 0.0004);
      // a plain cap across the toes, punched along its edge, and a counter round the heel
      B.toeCap(sh, 'cap', 0.136, 0.0016);
      B.seam(sh, 'welt', (f) => [sh.fz(0.132), lerp(-20, 200, f) * DEG], 0.0018, 0.0011, 12);
      B.heelCounter(sh, 'cap', -0.03, -0.056, 0.0016);
      // closed lacing: the quarters meet over the tongue
      for (const a of [1, -1]) B.seam(sh, 'main', (f) => [sh.fz(lerp(0.036, 0.1, f)), (90 - a * lerp(84, 24, Math.sqrt(f))) * DEG], 0.0003, 0.0013, 7);
      const zFront = 0.108 * ft;
      B.tongue(sh, 'main', zFront + 0.006 * ft, OXFORDS.top + 0.006, 0.0105, 0.0006, 0.003);
      B.lacing(c, 'laces', null, B.laceRows(sh, zFront, OXFORDS.top - 0.014, 0.0115, 0.0105 * ft), { r: 0.0015, lift: 0.003, bow: c.torn ? 0 : 0.015 });
    });
  },
  covers: (c) => B.bootCovers(c, OXFORDS),
});

const workSpec = (c: Ctx): B.BootSpec => ({
  off: 0.0095,
  top: Math.min(0.13, c.d.legL * 0.36),
  sole: 0.024,
  margin: 0.007,
  heel: 0.008,
  arch: 0.01,
  lift: 0.004,
  toe: 'cap',
  throat: 0.03,
  shaftOff: (k) => B.SHAFT + 0.003 + 0.003 * (1 - k),
  crisp: 0.24,
});
registerPart({
  id: 'workboots',
  slot: 'boots',
  ...filed('steam-modern scifi wasteland'),
  label: 'Work boots',
  tags: ['tall'],
  channels: {
    main: { label: 'Leather', color: '#b8813a', kind: 'leather' },
    cap: { label: 'Toe bumper & counter', color: '#3a2c20', kind: 'rubber' },
    collar: { label: 'Padded collar', color: '#4a3524', kind: 'leather' },
    sole: { label: 'Sole', color: '#2b2520', kind: 'rubber' },
    laces: { label: 'Laces', color: '#d8b24a' },
    eyelets: { label: 'Eyelets & hooks', color: '#b99a55', kind: 'metal' },
    steel: { label: 'Steel toe', color: '#9aa0a6', kind: 'metal' },
  },
  build(c) {
    const s = workSpec(c);
    c.sides((side, sgn) => {
      const sh = B.shoe(c, side, sgn, s);
      const { leg, ft } = sh;
      B.upper(sh, 'main', 19);
      B.sole(sh, 'sole');
      B.lugs(sh, 'sole', 18, { len: 0.016 * ft, depth: 0.006, to: 0.5 });
      B.treadBars(sh, 'sole');
      B.rimLine(sh, 'laces', 0.0006, (z) => B.soleTop(sh, z) * 0.97, 0.0014);
      B.shaft(sh, 'main', 0, { cols: 14 });
      // a boot that has kicked enough things shows the steel under its bumper
      const bare = c.torn && sgn < 0;
      B.toeCap(sh, bare ? 'steel' : 'cap', 0.122, 0.0026, 22);
      if (bare) B.seam(sh, 'cap', (f) => [sh.fz(0.119), lerp(-25, 205, f) * DEG], 0.0026, 0.0026, 12);
      B.heelCounter(sh, 'cap', 0.006, -0.04, 0.0024);
      // a fat padded collar, quilted in three rolls
      for (let i = 0; i < 3; i++) B.shaftBand(sh, 'collar', s.top - 0.011 - 0.013 * i, s.top + 0.004 - 0.013 * i, 0.0006, 0.0062 - 0.001 * i, { steps: 4 });
      ridge(c, 'main', leg, leg.m('ankle', -s.top + 0.04), leg.m('ankle', -0.02), BACK, 0.11, (_k, th, t) => B.shaftGap(sh, th, t), 0.0018, 14);
      B.pullLoop(sh, 'collar', BACK, 0.008, 0.018, 0.03);
      for (const a of [1, -1]) B.seam(sh, 'main', (f) => [sh.fz(lerp(0.016, 0.086, f)), (90 - a * lerp(86, 22, f * f)) * DEG], 0.0003, 0.0015, 6);
      for (const a of [1, -1]) B.seam(sh, 'laces', (f) => [sh.fz(lerp(0.02, 0.083, f)), (90 - a * lerp(80, 26, f * f)) * DEG], 0.0006, 0.0009, 6);
      const zFront = 0.108 * ft;
      B.tongue(sh, 'collar', zFront + 0.008 * ft, s.top + 0.014, 0.014, 0.0008, 0.007);
      B.lacing(c, 'laces', 'eyelets', B.laceRows(sh, zFront, s.top - 0.03, 0.018, 0.024), { r: 0.0022, eye: 0.0036, lift: 0.004, bow: c.ragged && sgn > 0 ? 0 : 0.024 });
    });
  },
  covers: (c) => B.bootCovers(c, workSpec(c)),
});

registerPart({
  id: 'clownsuit',
  slot: 'top',
  ...filed('modern'),
  label: 'Clown\'s blouse',
  about: 'A circus clown\'s blouse, far too big: a loose body spotted with small dots, three pompoms down the front, a frill of two rolls round the neck and one at each wrist, and a short full skirt standing out over the hips (a pompom lost when ragged, two when torn).',
  walks: ['performer'],
  tags: ['skirted', 'longsleeve'],
  channels: { main: { label: 'Blouse', color: '#f0e6c8' }, dot: { label: 'Dots', color: '#d2452f' }, pom: { label: 'Pompoms', color: '#2f6fb0', kind: 'fur' }, frill: { label: 'Frills', color: '#f6f2ea' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.011;
    const neck = neckline(c, 0.014), waist = t.m('waist', -0.035);
    bodice(c, 'main', waist, neck, O);
    // dots, front and back, in rows that do not line up
    const top = neck(FRONT) - 0.05 / L;
    for (let i = 0; i < 3; i++) {
      const tt = lerp(waist + 0.04 / L, top, i / 2), a = i % 2 ? [0.55, 1.6, BACK - FRONT - 0.5, BACK - FRONT + 0.5] : [1.05, BACK - FRONT, 2.3];
      rivets(c, 'dot', 'torso', tt, a.flatMap((d) => (d > 2.9 ? [FRONT + d] : [FRONT + d, FRONT - d])), O + 0.0004, 0.016);
    }
    const n = c.torn ? 1 : c.ragged ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const tt = lerp(waist + 0.035 / L, top + 0.012 / L, n > 1 ? i / (n - 1) : 0.5), a = on(t, tt, FRONT, O + 0.014);
      ball(c.m('pom'), new Matrix4().makeScale(0.026, 0.026, 0.024).setPosition(a.p), skinAt(t, tt), { rows: 6, cols: 9 });
    }
    for (const [d, r] of [[0.006, 0.0125], [-0.016, 0.0105]] as const) piping(c, 'frill', 'torso', (f) => [neck(f * TAU) - d / L, f * TAU], O + 0.006 - d * 0.3, r, 44, 6);
    const shape = { top: t.sOf(waist), hem: c.d.hipY - 0.1, offset: O + 0.002, flare: 0.45, pleats: 0, cols: 48, rows: 8, ...HIP_LENGTH };
    skirt(c, 'main', shape);
    if (!c.ragged) skirt(c, 'dot', { ...shape, range: [0.9, 0.995], extra: 0.0016, lip: 0 });
    band(c, 'frill', 'torso', waist - 0.012 / L, waist + 0.014 / L, O + 0.003, 0.006);
    skirtLines(c, 'ink', shape, [FRONT - 0.9, FRONT + 0.9, BACK - 0.6, BACK + 0.6], [0.2, 0.9]);
    const end = arm.m('wrist', -0.012), sl = fitted(c, O - 0.003, { tight: 0.006, slack: 0.012 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', lip: 0.004, neck });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      band(c, 'frill', tube, end - 0.034 / AL, end + 0.004 / AL, sl(0, end) + 0.002, 0.011);
      rivets(c, 'dot', tube, arm.m('elbow', -0.07), [FRONT + 0.3, BACK + 0.3], (th, tt) => sl(th, tt) + 0.0004, 0.014);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.035), c.t.torso.m('collar', -0.03)), ...armCover(c.t.armL.m('wrist', -0.02))],
});

registerPart({
  id: 'clownnose',
  slot: 'mask',
  ...filed('modern'),
  label: 'Clown\'s nose',
  about: 'A round red nose on the end of the real one, with a spot of shine painted on it.',
  walks: ['performer'],
  channels: { main: { label: 'Nose', color: '#d2362c', kind: 'rubber' }, shine: { label: 'Shine', color: '#f6d9cf', kind: 'rubber' } },
  build(c) {
    const hs = c.d.hs, f = faceInfo(c), hd = c.rigid('Head'), r = 0.021 * hs;
    const at = new Vector3(0, f.nose.y + 0.002 * hs, f.nose.z - 0.004 * hs);
    ball(c.m('main'), new Matrix4().makeScale(r, r, r).setPosition(at), hd, { rows: 8, cols: 12 });
    ball(c.m('shine'), new Matrix4().makeScale(r * 0.3, r * 0.22, r * 0.12).setPosition(at.x + r * 0.42, at.y + r * 0.45, at.z + r * 0.72), hd, { rows: 4, cols: 6 });
  },
});

const CLOWNSHOES: B.BootSpec = { off: 0.012, top: 0.02, sole: 0.013, margin: 0.008, heel: 0.006, toe: 'round', throat: 0.02, crisp: 0.3 };
registerPart({
  id: 'clownshoes',
  slot: 'boots',
  ...filed('modern'),
  label: 'Clown\'s shoes',
  about: 'Long shoes half as long again as the foot, low and wide, swelling to a round bulb of a toe in a second colour, with a welt and a big bow of lace (the bow gone from one of a torn pair).',
  walks: ['performer'],
  channels: { main: { label: 'Leather', color: '#c8392f', kind: 'leather' }, cap: { label: 'Toe', color: '#f0d24a', kind: 'leather' }, sole: { label: 'Sole', color: '#2a1d16', kind: 'rubber' }, laces: { label: 'Bow', color: '#f6f2ea' } },
  build(c) {
    c.sides((side, sgn) => {
      const sh = B.shoe(c, side, sgn, CLOWNSHOES), { foot, ft } = sh;
      B.upper(sh, 'main', 22, true);
      B.sole(sh, 'sole');
      B.welt(sh, 'laces', 0.0024);
      B.shaft(sh, 'main');
      // the bulb: out past the toes the way the foot points, its own slab of sole under it, and a neck from the vamp to it
      const tip = foot.ring(0.99).c.clone(), mid = foot.ring(0.5).c.clone();
      sh.warp(tip);
      sh.warp(mid);
      const dir = tip.clone().sub(mid).setY(0).normalize(), tb = c.rigid(B.sideBone(side, 'Toes'));
      const turn = new Matrix4().lookAt(new Vector3(), dir.clone().negate(), new Vector3(0, 1, 0));
      const put = (d: number, y: number, s: [number, number, number]) => new Matrix4().makeTranslation(tip.x + dir.x * d, y, tip.z + dir.z * d).multiply(turn).multiply(new Matrix4().makeScale(...s));
      ball(c.m('main'), put(0.0, 0.036 * ft, [0.05 * ft, 0.03 * ft, 0.07 * ft]), tb, { rows: 7, cols: 10 });
      ball(c.m('cap'), put(0.065 * ft, 0.046 * ft, [0.062 * ft, 0.044 * ft, 0.064 * ft]), tb, { rows: 8, cols: 12 });
      ball(c.m('sole'), put(0.04 * ft, 0.008, [0.062 * ft, 0.009, 0.1 * ft]), tb, { rows: 5, cols: 12 });
      if (c.torn && sgn > 0) return;
      // the bow on the instep: two loops and a knot
      const k = foot.ring(0.55).c.clone();
      sh.warp(k);
      k.y += 0.034 * ft;
      const fb = c.rigid(B.sideBone(side, 'Foot')), out = new Vector3(dir.z, 0, -dir.x);
      for (const s of [1, -1]) sweep(c.m('laces'), [k, k.clone().addScaledVector(out, s * 0.045).add(new Vector3(0, 0.022, 0)), k.clone().addScaledVector(out, s * 0.07).add(new Vector3(0, 0.006, 0)), k.clone().addScaledVector(out, s * 0.042).add(new Vector3(0, -0.01, 0)), k], () => [0.0045, 0.009], fb, { cols: 5, up: dir });
      ball(c.m('laces'), new Matrix4().makeScale(0.012, 0.01, 0.012).setPosition(k), fb, { rows: 4, cols: 6 });
    });
  },
  covers: (c) => B.bootCovers(c, CLOWNSHOES),
});

const platformSpec = (c: Ctx): B.BootSpec => ({
  off: 0.0095,
  top: Math.min(0.27, c.d.legL * 0.62),
  sole: 0.064,
  margin: 0.007,
  heel: 0.028,
  arch: 0.014,
  toe: 'cap',
  throat: 0.03,
  shaftOff: (k) => B.SHAFT + 0.002 + 0.004 * (1 - k),
  crisp: 0.16,
});
registerPart({
  id: 'platforms',
  slot: 'boots',
  ...filed('modern'),
  label: 'Platform boots',
  about: 'Tall black boots on a slab of sole four fingers thick, ridged round its edge, with a blunt capped toe and four buckled straps up the shaft (the top strap of one is gone when torn). The foot stands in the slab, not on it: the figure is no taller for them.',
  tags: ['tall'],
  channels: {
    main: { label: 'Leather', color: '#1b1b1e', kind: 'leather' },
    sole: { label: 'Platform', color: '#34343a', kind: 'rubber' },
    cap: { label: 'Toe cap & counter', color: '#26262b', kind: 'leather' },
    ridge: { label: 'Ridges', color: '#0f0f11', kind: 'rubber' },
    strap: { label: 'Straps', color: '#2e2e34', kind: 'leather' },
    buckle: { label: 'Buckles', color: '#b9bdc4', kind: 'metal' },
  },
  build(c) {
    const s = platformSpec(c);
    c.sides((side, sgn) => {
      const sh = B.shoe(c, side, sgn, s);
      const { leg } = sh;
      B.upper(sh, 'main', 19);
      B.sole(sh, 'sole');
      B.treadBars(sh, 'sole');
      // the slab is ridged: two lines round it, and a bright welt where the upper sits on it
      for (const k of [0.38, 0.68]) B.rimLine(sh, 'ridge', 0.0008, (z) => B.soleTop(sh, z) * k, 0.0016);
      B.welt(sh, 'buckle', 0.0022);
      B.shaft(sh, 'main', 0, { cols: 14 });
      B.toeCap(sh, 'cap', 0.124, 0.0024, 22);
      B.heelCounter(sh, 'cap', 0.005, -0.04);
      B.shaftBand(sh, 'main', s.top - 0.02, s.top + 0.004, 0.001, 0.005, { steps: 4 });
      ridge(c, 'cap', leg, leg.m('ankle', -s.top + 0.03), leg.m('ankle', -0.02), BACK, 0.11, (_k, th, t) => B.shaftGap(sh, th, t), 0.0018, 14);
      const n = 4, undone = c.torn && sgn > 0;
      for (let i = 0; i < n - (undone ? 1 : 0); i++) B.buckledStrap(sh, 'strap', 'buckle', lerp(0.045, s.top - 0.045, i / (n - 1)), 0.027, 0.0016, (i % 2 ? 26 : 14) * DEG);
    });
  },
  covers: (c) => B.bootCovers(c, platformSpec(c)),
});

const LOAFERS: B.BootSpec = { off: 0.0075, top: 0.02, topFn: (th) => -0.012 * near(th, FRONT, 1.2), sole: 0.006, margin: 0.003, heel: 0.011, toe: 'round', throat: 0.045, shaftOff: (k) => B.SHAFT - 0.001 + 0.001 * (1 - k), crisp: 0.4 };
registerPart({
  id: 'loafers',
  slot: 'boots',
  ...filed('modern'),
  label: 'Loafers',
  about: 'Low leather slip-ons with no laces: a raised seam round the top of the toes, a strap across the instep with a slot cut in it, a low stacked heel. Offices, campuses, weekends, and anyone who will not bend to tie a shoe.',
  walks: ['gentry', 'learned', 'townsfolk'],
  channels: { main: { label: 'Leather', color: '#5a2f1e', kind: 'leather' }, sole: { label: 'Sole & heel', color: '#231915', kind: 'leather' }, strap: { label: 'Strap', color: '#4a2516', kind: 'leather' }, ink: INK },
  build(c) {
    const s = LOAFERS;
    c.sides((side, sgn) => {
      const sh = B.shoe(c, side, sgn, s), { ft } = sh;
      B.upper(sh, 'main');
      B.sole(sh, 'sole');
      B.welt(sh, 'sole', 0.002);
      B.shaft(sh, 'main');
      B.collar(sh, 'main', 0.003, 0.0004);
      B.heelCounter(sh, 'main', -0.03, -0.05, 0.0016);
      B.seam(sh, 'main', (f) => [sh.fz(0.108 + 0.05 * Math.sin(Math.PI * f)), (90 + lerp(-60, 60, f)) * DEG], 0.0006, 0.0019, 16);
      if (c.torn && sgn > 0) return;
      const zB = 0.094 * ft;
      B.shell(sh, 'strap', 0.0026, { from: sh.foot.tOf(zB - 0.012 * ft), to: sh.foot.tOf(zB + 0.012 * ft), theta: [20 * DEG, 160 * DEG], cols: 10, rows: 3, lipStart: 0.002, lipEnd: 0.002 });
      const row = B.footRow(sh, zB, 0.009, 0.0034);
      sweep(c.m('ink'), [row.a, row.b], 0.0016, row.skin, { cols: 4, caps: true });
    });
  },
  covers: (c) => B.bootCovers(c, LOAFERS),
});

const SLIPPERS: B.BootSpec = { off: 0.0105, top: 0.012, topFn: (th) => -0.012 * near(th, FRONT, 1.3), sole: 0.009, margin: 0.0015, toe: 'round', throat: 0.05, shaftOff: (k) => B.SHAFT + 0.002 + 0.002 * (1 - k), crisp: 0.9 };
registerPart({
  id: 'slippers',
  slot: 'boots',
  ...filed('modern'),
  label: 'Slippers',
  about: 'Soft padded house slippers: a quilted cloth upper on a thin flat sole, a thick roll of fleece round the opening and a tuft of it on the instep. For the landing at night, the hospital ward, the old man who has not been out of doors since the autumn. A worn pair has lost its tufts.',
  walks: ['townsfolk', 'learned'],
  channels: { main: { label: 'Cloth', color: '#7a3f46' }, sole: { label: 'Sole', color: '#3a2f2a', kind: 'cloth' }, fur: { label: 'Fleece', color: '#e6dccb', kind: 'fur' } },
  build(c) {
    const s = SLIPPERS;
    c.sides((side, sgn) => {
      const sh = B.shoe(c, side, sgn, s), { ft } = sh;
      B.upper(sh, 'main');
      B.sole(sh, 'sole');
      B.shaft(sh, 'main');
      B.collar(sh, 'fur', 0.0105, 0.0015);
      // the quilting: two rows sewn across the vamp and one down its middle
      for (const z of [0.118, 0.15]) B.seam(sh, 'sole', (f) => [sh.fz(z + 0.012 * Math.sin(Math.PI * f)), (90 + lerp(-62, 62, f)) * DEG], 0.0005, 0.0015, 12);
      B.seam(sh, 'sole', (f) => [sh.fz(lerp(0.1, 0.172, f)), 90 * DEG], 0.0005, 0.0015, 6);
      if (c.ragged || c.torn) return;
      const row = B.footRow(sh, 0.086 * ft, 0.004, 0.006);
      ball(c.m('fur'), xf(row.a.clone().lerp(row.b, 0.5).toArray(), [0, 0, 0], [0.019 * ft, 0.014 * ft, 0.019 * ft]), row.skin, { rows: 5, cols: 8 });
    });
  },
  covers: (c) => B.bootCovers(c, SLIPPERS),
});

const HIGHTOPS: B.BootSpec = {
  off: 0.0085,
  top: 0.105,
  topFn: (th) => 0.012 * near(th, BACK, 1.0) - 0.008 * near(th, FRONT, 0.9),
  shaftOff: (k) => B.SHAFT + 0.0015 + 0.003 * (1 - k),
  throat: 0.022,
  sole: 0.027,
  margin: 0.005,
  toe: 'cap',
  crisp: 0.3,
};
registerPart({
  id: 'hightops',
  slot: 'boots',
  ...filed('modern'),
  label: 'High-tops',
  channels: {
    main: { label: 'Upper', color: '#b3312b' },
    panel: { label: 'Panels & strap', color: '#e8e4da', kind: 'leather' },
    sole: { label: 'Sole', color: '#ece8dd', kind: 'rubber' },
    accent: { label: 'Toe, heel & stripe', color: '#1f1f22', kind: 'rubber' },
    laces: { label: 'Laces', color: '#f0ece2' },
    eyelets: { label: 'Eyelets', color: '#a4a7ab', kind: 'metal' },
  },
  build(c) {
    const s = HIGHTOPS;
    c.sides((side, sgn) => {
      const sh = B.shoe(c, side, sgn, s);
      const { ft } = sh;
      B.upper(sh, 'main');
      B.sole(sh, 'sole');
      B.shaft(sh, 'main');
      // a thick cupsole with a stripe, a rubber toe and a heel tab
      B.toeCap(sh, 'accent', 0.134);
      B.heelCounter(sh, 'panel', -0.02, -0.056);
      B.rimLine(sh, 'accent', 0.0006, (z) => B.soleTop(sh, z) * 0.55, 0.0022);
      B.lugs(sh, 'sole', 40, { len: 0.005 * ft, depth: 0.0035, from: 0.1, to: 0.5, zone: (z) => z > 0.13 * ft });
      // padded collar, an ankle strap closed on the outside, a panel down each side
      B.shaftBand(sh, 'panel', s.top - 0.022, s.top + 0.004, 0.0006, 0.0058, { steps: 4 });
      if (!(c.torn && sgn > 0)) {
        B.shaftBand(sh, 'panel', 0.05, 0.078, 0.001, 0.0034, { steps: 4 });
        B.onShaft(sh, sh.leg.m('ankle', -0.064), sh.ang(15 * DEG), 0.0046, _p, _n);
        box(c.m('accent'), facing(_p.clone(), _n, [1, 1, 1]), [0.022, 0.02, 0.003], skinAt(sh.leg, sh.leg.m('ankle', -0.064)));
      }
      for (const a of [1, -1]) B.seam(sh, 'panel', (f) => [sh.fz(lerp(0.03, 0.098, f)), (90 - a * lerp(80, 30, Math.sqrt(f))) * DEG], 0.0006, 0.0026, 7);
      const zFront = 0.112 * ft;
      B.tongue(sh, 'panel', zFront + 0.008 * ft, s.top + 0.022, 0.0135, 0.0008, 0.008);
      B.lacing(c, 'laces', 'eyelets', B.laceRows(sh, zFront, s.top - 0.03, 0.0165, 0.02), { r: 0.0021, lift: 0.0038, bow: 0.022 });
    });
  },
  covers: (c) => B.bootCovers(c, HIGHTOPS),
});

const wellySpec = (c: Ctx): B.BootSpec => ({
  off: 0.0095,
  top: Math.min(0.31, c.d.legL * 0.74),
  sole: 0.017,
  margin: 0.0045,
  heel: 0.011,
  lift: 0.003,
  toe: 'round',
  throat: 0.034,
  fit: B.SHAFT + 0.004,
  shaftOff: (k) => B.SHAFT + 0.009 - 0.003 * k,
  crisp: 0.32,
});
registerPart({
  id: 'wellies',
  slot: 'boots',
  ...filed('modern wasteland'),
  label: 'Rubber boots',
  tags: ['tall'],
  channels: {
    main: { label: 'Rubber', color: '#3d5a38', kind: 'rubber' },
    trim: { label: 'Top band & strap', color: '#2a3d27', kind: 'rubber' },
    sole: { label: 'Sole', color: '#23241f', kind: 'rubber' },
    buckle: { label: 'Buckle', color: '#a9a595', kind: 'metal' },
  },
  build(c) {
    const s = wellySpec(c);
    c.sides((side, sgn) => {
      const sh = B.shoe(c, side, sgn, s);
      const { leg, ft } = sh;
      // one boot of a torn pair has been cut down to the ankle
      const cut = c.torn && sgn > 0;
      const sp = cut ? { ...s, top: 0.11, topFn: (th: number) => 0.012 * Math.sin(th * 3 + 1) } : s;
      const shc = cut ? B.shoe(c, side, sgn, sp) : sh;
      B.upper(shc, 'main');
      B.sole(shc, 'sole');
      B.lugs(shc, 'sole', 22, { len: 0.011 * ft, depth: 0.0045, to: 0.5 });
      B.treadBars(shc, 'sole');
      B.rimLine(shc, 'trim', 0.0008, (z) => B.soleTop(shc, z) * 0.98, 0.0024);
      B.shaft(shc, 'main', 0, { cols: 14 });
      B.toeCap(shc, 'main', 0.13, 0.0018, 20);
      // mould seams front and back, a rib round the ankle
      for (const a of [FRONT, BACK]) ridge(c, 'main', leg, leg.m('ankle', -sp.top + 0.02), leg.m('ankle', a === FRONT ? -0.06 : -0.02), a, 0.07, (_k, th, t) => B.shaftGap(shc, th, t), 0.0016, 16);
      B.shaftBand(shc, 'main', 0.03, 0.05, 0.0005, 0.0028, { steps: 3 });
      if (cut) return;
      B.shaftBand(sh, 'trim', s.top - 0.036, s.top + 0.004, 0.0006, 0.0036, { steps: 4 });
      // the gusset at the top, drawn in by a strap
      B.buckledStrap(sh, 'trim', 'buckle', s.top - 0.062, 0.016, 0.0016, 12 * DEG);
    });
  },
  covers: (c) => B.bootCovers(c, { ...wellySpec(c), top: c.torn ? 0.1 : wellySpec(c).top }),
});

/** A low-cut shoe on a made `shoe`: a vamp over the toes, a cup round the heel, and a low quarter joining them each side. The instep is bare. */
export function lowCut(sh: B.Shoe, channel: string): void {
  B.shell(sh, channel, 0, { from: (th) => sh.fz(lerp(0.078, 0.126, Math.pow(Math.max(0, Math.sin(th)), 2.2))), to: sh.fz(B.TOE_END), theta: B.UNDER, cols: 12, rows: 12, lipStart: 0.003 });
  B.shell(sh, channel, 0, { from: sh.fz(B.TOE_END), to: 1, rows: 24 });
  B.shell(sh, channel, 0, { from: 0, to: (th) => sh.fz(lerp(0.012, -0.034, smoothstep(0.1, 0.9, Math.sin(th)))), cols: 12, rows: 8, lipEnd: 0.003 });
  for (const [a0, a1] of [[-45, 14], [166, 225]]) B.shell(sh, channel, 0, { from: sh.fz(-0.01), to: sh.fz(0.095), theta: [a0 * DEG, a1 * DEG], cols: 4, rows: 10 });
}
/** What a `lowCut` shoe hides of the foot: the toes go inside the vamp. */
export const lowCutCovers = (c: Ctx) => {
  const from = c.t.footL.tOf(0.132 * (c.d.toesZ / 0.11));
  return [
    { tube: 'footL' as const, from, to: 1 },
    { tube: 'footR' as const, from, to: 1 },
  ];
};

const HEELS: B.BootSpec = { off: 0.0052, top: 0, sole: 0.011, margin: 0.002, heel: 0.014, toe: 'round', crisp: 0.3 };
registerPart({
  id: 'heels',
  slot: 'boots',
  ...filed('machine europe | modern'),
  label: 'Court shoes',
  channels: {
    main: { label: 'Leather', color: '#8c1d27', kind: 'leather' },
    sole: { label: 'Sole & heel', color: '#1a1413', kind: 'leather' },
    strap: { label: 'Strap', color: '#8c1d27', kind: 'leather' },
    buckle: { label: 'Button', color: '#d8c27a', kind: 'metal' },
  },
  build(c) {
    c.sides((side, sgn) => {
      const sh = B.shoe(c, side, sgn, HEELS);
      const { foot } = sh;
      B.sole(sh, 'sole');
      lowCut(sh, 'main');
      // a strap over the instep, buttoned on the outside (a torn pair has lost one)
      if (c.torn && sgn < 0) return;
      const z0 = sh.fz(0.04);
      const z1 = sh.fz(0.056);
      c.loft('strap', foot, { from: z0, to: z1, steps: 3, cols: 16, theta: [0, Math.PI], offset: (k) => HEELS.off + 0.0002 + 0.0022 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.35) });
      foot.surf((z0 + z1) / 2, sh.ang(16 * DEG), _p, _n);
      B.stud(c.m('buckle'), _p.clone().addScaledVector(_n, HEELS.off + 0.002), _n.clone(), 0.0048, c.rigid(sh.footBone));
    });
  },
  covers: lowCutCovers,
});

const FLATS: B.BootSpec = { off: 0.005, top: 0, sole: 0.0055, margin: 0.0015, toe: 'round', crisp: 0.4 };
registerPart({
  id: 'flats',
  slot: 'boots',
  ...filed('modern'),
  label: 'Flats',
  about: 'Flat slip-on shoes cut low: a short rounded vamp over the toes, a cup round the heel, a thin sole with no heel to it and a small flat bow on the vamp. The shoe for a day on the feet, in an office, a shop or a school. A torn pair has lost a bow.',
  walks: ['townsfolk', 'learned', 'gentry', 'performer'],
  channels: { main: { label: 'Leather', color: '#2a2426', kind: 'leather' }, sole: { label: 'Sole', color: '#8a6f55', kind: 'leather' }, trim: { label: 'Bow', color: '#2a2426', kind: 'leather' } },
  build(c) {
    c.sides((side, sgn) => {
      const sh = B.shoe(c, side, sgn, FLATS), { foot, ft } = sh;
      B.sole(sh, 'sole');
      lowCut(sh, 'main');
      if (c.torn && sgn > 0) return;
      // the bow: two flat loops and a knot, behind the toes on the middle of the vamp
      foot.surf(sh.fz(0.142), sh.ang(90 * DEG), _p, _n);
      const at = _p.clone().addScaledVector(_n, FLATS.off + 0.003), skin = c.rigid(sh.footBone);
      for (const s of [-1, 1]) ball(c.m('trim'), xf([at.x + s * 0.011 * ft, at.y, at.z], [0, 0, s * 0.25], [0.0105 * ft, 0.0034, 0.0075 * ft]), skin, { rows: 4, cols: 8 });
      ball(c.m('trim'), xf(at.toArray(), [0, 0, 0], [0.0042 * ft, 0.0046, 0.0058 * ft]), skin, { rows: 4, cols: 6 });
    });
  },
  covers: lowCutCovers,
});

// ---- hats -------------------------------------------------------------------------

const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);

/** A crack drawn on a hard shell: a jagged line up a meridian of the head. */
function crack(c: Ctx, channel: string, theta: number, t0: number, t1: number, off: number, seed: number): void {
  const pts: Vector3[] = [];
  const n = 7;
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    c.t.head.surf(lerp(t0, t1, f), theta + (i % 2 ? 0.07 : -0.05) * (0.5 + c.rand(seed + i)) * (i === 0 || i === n ? 0 : 1), _p, _n);
    pts.push(_p.clone().addScaledVector(_n, off));
  }
  sweep(c.m(channel), pts, (f) => 0.0016 * Math.sin(Math.PI * Math.min(1, 0.15 + f)), c.rigid('Head'), { cols: 4, caps: true });
}

registerPart({
  id: 'hardhat',
  slot: 'hat',
  ...filed('modern scifi wasteland'),
  label: 'Hard hat',
  channels: {
    main: { label: 'Shell', color: '#f0c419', kind: 'plastic' },
    band: { label: 'Harness & lamp strap', color: '#26272b' },
    lamp: { label: 'Lamp', color: '#34373c', kind: 'plastic' },
    lens: { label: 'Lamp lens', color: '#fff4c2', kind: 'glow' },
  },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const t0 = H.lineOf(c) - 0.03;
    // the shell stands off the head on its harness
    const GAP = H.gapOf(c, t0) + 0.008 * hs;
    H.dome(c, 'main', t0, GAP, undefined, 36, 16);
    // three ribs over the crown
    sweep(c.m('main'), H.overTop(c, t0 + 0.07, t0 + 0.07, GAP + 0.001), (): [number, number] => [0.012 * hs, 0.0052 * hs], hd, { cols: 6, up: X, caps: true });
    for (const s of [1, -1]) {
      const pts = [...H.meridian(c, FRONT - s * 40 * DEG, t0 + 0.07, 0.9, GAP + 0.001, 6), ...H.meridian(c, BACK + s * 40 * DEG, 0.9, t0 + 0.07, GAP + 0.001, 6)];
      sweep(c.m('main'), pts, (): [number, number] => [0.008 * hs, 0.0042 * hs], hd, { cols: 6, up: X, caps: true });
    }
    // a narrow brim all round that grows into a peak in front
    const m = H.bandFrame(c, t0, GAP, { tilt: -2 });
    H.brim(c, m, {
      channel: 'main',
      r1: 1.13,
      y: (r) => -0.003 - 0.05 * (r - 1),
      n: 4,
      sweat: 'band',
      warp: (p, a) => {
        const r = Math.hypot(p.x, p.z);
        const rr = r + Math.max(0, r - 0.985) * 1.9 * Math.pow(Math.max(0, Math.sin(a)), 2);
        p.x = Math.cos(a) * rr;
        p.z = Math.sin(a) * rr;
      },
    });
    // a lamp on an elastic strap
    H.hoop(c, 'band', t0 + 0.04, t0 + 0.085, GAP + 0.0004, 0.0016, 36);
    const at = onHead(c, t0 + 0.07, FRONT, 0);
    const dir = at.n.clone().setY(at.n.y * 0.3).normalize();
    const base = at.p.clone().addScaledVector(at.n, GAP + 0.001);
    const r = 0.021 * hs;
    lathe(c.m('lamp'), [[0.7, 0], [1, 0.1], [1.12, 0.75], [1.2, 1], [0.95, 1], [0.9, 0.8], [0, 0.8]], stand(base, dir, [r, 0.026 * hs, r]), hd, { cols: 12 });
    ball(c.m(c.torn ? 'band' : 'lens'), stand(base.clone().addScaledVector(dir, 0.0195 * hs), dir, [r * 0.9, 0.004 * hs, r * 0.9]), hd, { rows: 4, cols: 12 });
    // a shell that has taken a knock is cracked from the edge up
    if (c.ragged) crack(c, 'band', FRONT - 1.0 - c.rand(3) * 0.6, t0 + 0.01, t0 + 0.2, GAP + 0.0006, 20);
    if (c.torn) crack(c, 'band', BACK + 0.5 + c.rand(4) * 0.5, t0 + 0.01, t0 + 0.24, GAP + 0.0006, 30);
  },
});

registerPart({
  id: 'combat',
  slot: 'hat',
  ...filed('modern'),
  label: 'Combat helmet',
  channels: {
    main: { label: 'Cover', color: '#5d6547' },
    shell: { label: 'Rim, rails & mount', color: '#2a2d27', kind: 'plastic' },
    patch: { label: 'Loop panels', color: '#4a513a', kind: 'felt' },
    strap: { label: 'Chin strap', color: '#3a3c32' },
    buckle: { label: 'Buckles', color: '#1c1d1b', kind: 'plastic' },
  },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const head = c.t.head;
    const tF = Math.min(H.lineOf(c) - 0.035, 0.69);
    const tE = head.m('ears') + 0.125;
    const tB = head.m('ears') - 0.02;
    const GAP = H.gapOf(c, tE) + 0.009 * hs;
    // high cut: clear of the ears, low over the nape
    const edge = curve([[0, tF], [50, tF], [66, tE], [112, tE], [136, tB], [180, tB]]);
    const line = (th: number) => edge(fromFront(th));
    c.loft('main', 'head', { from: line, to: 1, offset: GAP, lipStart: 0.008, rows: 16, cols: 40 });
    c.loft('shell', 'head', { from: (th) => line(th) - 0.008, to: (th) => line(th) + 0.022, steps: 3, cols: 40, offset: (k) => GAP + 0.0006 + 0.0022 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    // seams of the cover
    for (const th of [FRONT - 0.6, FRONT + 0.6, BACK - 0.7, BACK + 0.7]) sweep(c.m('main'), H.meridian(c, th, line(th) + 0.03, 0.97, GAP + 0.0003, 8), (): [number, number] => [0.001 * hs, 0.0024 * hs], hd, { cols: 4, up: Y });
    // loop panels on the top and the back, a mount plate on the brow
    c.loft('patch', 'head', { from: 0.86, to: 0.985, theta: [FRONT - 0.5, FRONT + 0.5], steps: 3, cols: 6, offset: (k, th) => GAP - 0.002 + 0.0036 * Math.pow(Math.max(0, Math.sin(Math.PI * k) * Math.sin((Math.PI * (th - FRONT + 0.5)) / 1.0)), 0.3) });
    c.loft('patch', 'head', { from: tB + 0.1, to: tB + 0.26, theta: [BACK - 0.42, BACK + 0.42], steps: 3, cols: 6, offset: (k, th) => GAP - 0.002 + 0.0036 * Math.pow(Math.max(0, Math.sin(Math.PI * k) * Math.sin((Math.PI * (th - BACK + 0.42)) / 0.84)), 0.3) });
    const fr = onHead(c, tF + 0.07, FRONT, 0);
    box(c.m('shell'), stand(fr.p.clone().addScaledVector(fr.n, GAP + 0.003), fr.n, [1, 1, 1], Y), [0.04 * hs, 0.008 * hs, 0.034 * hs], hd);
    box(c.m('buckle'), stand(fr.p.clone().addScaledVector(fr.n, GAP + 0.008), fr.n, [1, 1, 1], Y), [0.022 * hs, 0.006 * hs, 0.018 * hs], hd);
    // accessory rails along each side (a torn helmet has lost one)
    for (const sgn of [1, -1]) {
      if (c.torn && sgn > 0) continue;
      const th = sgn > 0 ? 0 : Math.PI;
      const a = onHead(c, tE + 0.055, th + sgn * 0.5, 0);
      const b = onHead(c, tE + 0.075, th - sgn * 0.62, 0);
      const pts = [a.p.addScaledVector(a.n, GAP + 0.003), onHead(c, tE + 0.06, th, 0).p.addScaledVector(X, sgn * (GAP + 0.003)), b.p.addScaledVector(b.n, GAP + 0.003)];
      sweep(c.m('shell'), pts, (): [number, number] => [0.011 * hs, 0.0042 * hs], hd, { cols: 6, up: Y, caps: true });
      for (const q of [pts[0], pts[1], pts[2]]) ball(c.m('buckle'), xf([q.x + sgn * 0.0035, q.y, q.z], [0, 0, 0], [0.003, 0.0045 * hs, 0.0045 * hs]), hd, { rows: 3, cols: 6 });
    }
    // chin strap: down from the rim either side of each ear to a cup under the chin
    const cup = onHead(c, 0.035, FRONT, 0);
    const cupP = cup.p.clone().addScaledVector(cup.n, 0.006);
    for (const sgn of [1, -1]) {
      const th = sgn > 0 ? 0 : Math.PI;
      // an unbuckled strap hangs from its own side
      const loose = c.ragged && sgn < 0;
      const j = onHead(c, head.m('mouth') + 0.06, th + sgn * 0.42, 0);
      const jp = j.p.clone().addScaledVector(j.n, 0.006);
      for (const [dt, dth] of [[tE + 0.01, 0.62], [tE + 0.005, -0.5]]) {
        const top = onHead(c, dt, th + sgn * dth, 0);
        sweep(c.m('strap'), [top.p.clone().addScaledVector(top.n, GAP - 0.004), top.p.clone().addScaledVector(top.n, 0.006).lerp(jp, 0.45), jp], (): [number, number] => [0.0016, 0.0058 * hs], hd, { cols: 6, up: X, caps: true });
      }
      ball(c.m('buckle'), stand(jp, j.n, [0.008 * hs, 0.004, 0.008 * hs]), hd, { rows: 3, cols: 6 });
      if (loose) {
        sweep(c.m('strap'), [jp, jp.clone().add(new Vector3(sgn * 0.004, -0.03 * hs, 0.004)), jp.clone().add(new Vector3(sgn * 0.006, -0.06 * hs, 0.002))], (): [number, number] => [0.0016, 0.0058 * hs], hd, { cols: 6, up: X, caps: true });
        continue;
      }
      const mid = onHead(c, 0.1, th + sgn * 0.75, 0);
      sweep(c.m('strap'), [jp, mid.p.clone().addScaledVector(mid.n, 0.0055), cupP], (): [number, number] => [0.0016, 0.0058 * hs], hd, { cols: 6, up: X, caps: true });
    }
    if (!c.ragged) ball(c.m('strap'), stand(cupP, cup.n, [0.02 * hs, 0.004, 0.014 * hs]), hd, { rows: 4, cols: 8 });
  },
});

registerPart({
  id: 'fedora',
  slot: 'hat',
  ...filed('machine europe | modern'),
  label: 'Fedora',
  channels: { main: { label: 'Felt', color: '#4a4640', kind: 'felt' }, band: { label: 'Ribbon', color: '#1d1b1a' } },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const GAP = H.gapOf(c, H.lineOf(c));
    const m = H.bandFrame(c, H.lineOf(c), GAP, { tilt: -6 });
    const limp = c.ragged ? 1 : 0;
    // snap brim: down in front, up behind
    H.brim(c, m, {
      r1: 1.46,
      y: () => 0.002,
      n: 7,
      sweat: 'band',
      warp: (p, a) => {
        const r = Math.hypot(p.x, p.z);
        const k = clamp((r - 1) / 0.46, 0, 1);
        p.y += k * k * (0.03 * Math.max(0, -Math.sin(a)) - 0.03 * Math.max(0, Math.sin(a)) + 0.012 * Math.abs(Math.cos(a))) + limp * 0.012 * k * Math.sin(a * 5 + 1);
      },
    });
    // a pinched crown, creased down the middle; a knocked-about one is dented on one side
    const T = 0.118;
    lathe(c.m('main'), [[1.025, 0.004], [1.0, 0.04], [0.97, 0.08], [0.9, 0.106], [0.76, T], [0.6, T + 0.003], [0.4, T], [0.2, T - 0.003], [0, T - 0.005]], m, hd, {
      cols: 40,
      warp: (p, a) => {
        const k = clamp(p.y / T, 0, 1);
        const front = smoothstep(-0.2, 1, Math.sin(a));
        p.x *= 1 - 0.24 * k * k * front;
        const side = Math.exp(-(((Math.abs(Math.cos(a)) - 0.6) / 0.3) ** 2)) * smoothstep(0, 1, Math.sin(a));
        const pinch = 1 - 0.13 * side * Math.sin(Math.PI * clamp((p.y - 0.04) / 0.09, 0, 1));
        p.x *= pinch;
        p.z *= pinch;
        const top = smoothstep(0.8, 1, k);
        p.y -= top * (0.022 * Math.exp(-((p.x / 0.22) ** 2)) + 0.014 * smoothstep(0.3, -0.9, p.z));
        if (c.torn) p.y -= 0.022 * top * smoothstep(0, 0.6, p.x);
      },
    });
    // a wide ribbon with a flat bow on the left
    lathe(c.m('band'), [[1.03, 0.005], [1.042, 0.007], [1.032, 0.04], [1.012, 0.041]], m, hd, { cols: 36 });
    if (!c.torn) {
      const b = new Vector3(1.05, 0.022, 0.1).applyMatrix4(m);
      box(c.m('band'), new Matrix4().makeRotationY(84 * DEG).setPosition(b), [0.03 * hs, 0.026 * hs, 0.005 * hs], hd);
      box(c.m('band'), new Matrix4().makeRotationY(84 * DEG).setPosition(b.clone().add(new Vector3(0.002, 0, 0))), [0.008 * hs, 0.03 * hs, 0.006 * hs], hd);
    }
  },
});

registerPart({
  id: 'pillbox',
  slot: 'hat',
  ...filed('modern'),
  label: 'Pillbox hat',
  about: 'A small stiff round hat with a flat top, worn level and a little forward: a band of a second colour round its foot, a metal badge at the front. Cabin crew, a bellhop, an usher, a smart woman of sixty years ago (the crown crushed in at one side when torn).',
  walks: ['townsfolk', 'gentry', 'performer'],
  channels: { main: { label: 'Felt', color: '#27344f', kind: 'felt' }, trim: { label: 'Band', color: '#b8323a', kind: 'cloth' }, badge: { label: 'Badge', color: '#c9a44a', kind: 'metal' } },
  hat: { hair: 'tuck', line: 0.86 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head');
    const f0 = onHead(c, 0.86, FRONT, 0).p, b0 = onHead(c, 0.86, BACK, 0).p, top = onHead(c, 1, FRONT, 0).p;
    const at = new Matrix4().makeTranslation((f0.x + b0.x) / 2, top.y - 0.038 * hs, (f0.z + b0.z) / 2 + 0.008 * hs).multiply(new Matrix4().makeRotationX(5 * DEG));
    const R = 0.079 * hs, H = 0.062 * hs, dent = c.torn ? (q: Vector3) => void (q.y > H * 0.5 && q.x > 0.02 * hs && (q.y -= 0.022 * hs)) : undefined;
    lathe(c.m('main'), [[R - 0.006 * hs, -0.004 * hs], [R, 0], [R * 0.985, H - 0.004 * hs], [R * 0.95, H], [R * 0.5, H + 0.003 * hs], [0, H + 0.0035 * hs]], at, hd, { cols: 22, warp: dent });
    lathe(c.m('trim'), [[R, 0.001 * hs], [R + 0.0022 * hs, 0.003 * hs], [R + 0.002 * hs, 0.019 * hs], [R * 0.995, 0.021 * hs]], at, hd, { cols: 22 });
    // the stitched edge of the top, and the badge
    if (!c.torn) lathe(c.m('trim'), [[R * 0.955, H - 0.003 * hs], [R * 0.972, H + 0.0015 * hs], [R * 0.93, H + 0.003 * hs]], at, hd, { cols: 22 });
    if (!c.ragged) ball(c.m('badge'), at.clone().multiply(new Matrix4().makeTranslation(0, H * 0.62, R * 0.985)).multiply(new Matrix4().makeScale(0.013 * hs, 0.01 * hs, 0.004 * hs)), hd, { rows: 4, cols: 8 });
  },
});

registerPart({
  id: 'ushanka',
  slot: 'hat',
  ...filed('medieval-machine steppe | modern wasteland'),
  label: 'Fur hat',
  channels: { main: { label: 'Crown', color: '#4b4035', kind: 'leather' }, fur: { label: 'Fur', color: '#8a6a45', kind: 'fur' }, cord: { label: 'Ties', color: '#2a2019' } },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const head = c.t.head;
    const t0 = H.lineOf(c) - 0.05;
    const GAP = H.gapOf(c, t0) + 0.003;
    H.dome(c, 'main', t0 + 0.02, (_k, _th, t) => GAP + 0.004 * hs * smoothstep(t0, t0 + 0.2, t), undefined, 32, 14);
    for (const th of [FRONT, FRONT + TAU / 4, BACK, BACK + TAU / 4]) sweep(c.m('main'), H.meridian(c, th, t0 + 0.12, 0.99, GAP + 0.0042 * hs, 7), (): [number, number] => [0.0012 * hs, 0.003 * hs], hd, { cols: 4, up: th === FRONT || th === BACK ? Z : Y });
    const roll = (k: number) => Math.sqrt(Math.max(0, Math.sin(Math.PI * k)));
    // the front flap is always turned up
    if (c.ragged) c.loft('fur', 'head', { from: t0 - 0.02, to: t0 + 0.12, theta: [FRONT - 1.0, FRONT + 1.0], steps: 5, cols: 14, offset: (k) => GAP + 0.003 + 0.015 * hs * roll(k) });
    // ear flaps: tied up over the crown, or let down once the weather (or the hat) has turned
    const down = c.ragged;
    const top = onHead(c, 1, 0, 0).p.add(new Vector3(0, GAP + 0.006 * hs, 0));
    if (!down) {
      c.loft('fur', 'head', { from: t0 - 0.03, to: (th) => t0 + 0.12 + 0.05 * smoothstep(40, 75, fromFront(th)) * (1 - 0.3 * smoothstep(120, 170, fromFront(th))), steps: 6, cols: 40, offset: (k) => GAP + 0.003 + 0.016 * hs * roll(k) });
      for (const th of [0, Math.PI]) sweep(c.m('cord'), [...H.meridian(c, th, t0 + 0.165, 0.97, GAP + 0.006 * hs, 6), top], 0.0022 * hs, hd, { cols: 5 });
      for (const s of [1, -1]) ball(c.m('cord'), stand(top.clone().add(new Vector3(0, 0.002, s * 0.011 * hs)), Y, [0.006 * hs, 0.004 * hs, 0.011 * hs]), hd, { rows: 4, cols: 8 });
    } else {
      c.loft('fur', 'head', { from: t0 - 0.03, to: t0 + 0.1, theta: [BACK - 0.75, BACK + 0.75], steps: 5, cols: 12, offset: (k) => GAP + 0.002 + 0.014 * hs * roll(k) });
      const low = head.m('mouth') + 0.03;
      for (const sgn of [1, -1]) {
        const th = sgn > 0 ? 0 : Math.PI;
        // a torn hat has lost a flap
        if (c.torn && sgn < 0) continue;
        c.loft('fur', 'head', { from: low, to: t0 + 0.05, theta: [th - 0.8, th + 0.8], steps: 8, cols: 10, lipStart: 0.006, offset: (k, a) => GAP + (0.014 + 0.006 * near(a, th, 0.8)) * hs * Math.min(1, 0.4 + roll(Math.min(1, k * 1.2))) });
        const e = onHead(c, low, th + sgn * 0.2, 0);
        const p0 = e.p.clone().addScaledVector(e.n, GAP + 0.012 * hs);
        sweep(c.m('cord'), [p0, p0.clone().add(new Vector3(sgn * 0.002, -0.03 * hs, 0.004)), p0.clone().add(new Vector3(-sgn * 0.004, -0.065 * hs, 0.006))], 0.0022 * hs, hd, { cols: 5, caps: true });
      }
    }
  },
});

registerPart({
  id: 'bucket',
  slot: 'hat',
  ...filed('modern wasteland'),
  label: 'Bucket hat',
  channels: { main: { label: 'Cloth', color: '#7c8a5e' }, band: { label: 'Sweatband', color: '#2f3326' }, stitch: { label: 'Stitching', color: '#c9c9a8' }, eyelets: { label: 'Eyelets', color: '#b5b09a', kind: 'metal' } },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const t0 = H.lineOf(c) - 0.025;
    const GAP = H.gapOf(c, t0);
    const m = H.bandFrame(c, t0, GAP, { tilt: -3 });
    const limp = c.ragged ? 1 : 0;
    const yAt = (r: number) => -0.004 - 0.085 * (r - 1) - 0.03 * (r - 1) * (r - 1);
    const wave = (p: Vector3, a: number) => {
      const r = Math.hypot(p.x, p.z);
      p.y += clamp((r - 1) / 0.5, 0, 1) * (0.008 * Math.sin(a * 3 + 0.6) + limp * 0.016 * Math.sin(a * 5 + 2));
    };
    H.brim(c, m, { r1: 1.5, y: yAt, n: 5, sweat: 'band', warp: wave });
    for (const r of [1.14, 1.26, 1.38, 1.48]) lathe(c.m('stitch'), [[r + 0.009, yAt(r + 0.009) + 0.0012], [r - 0.009, yAt(r - 0.009) + 0.0012]], m, hd, { cols: 36, warp: wave });
    // a soft flat-topped crown
    const T = 0.09;
    lathe(c.m('main'), [[1.02, -0.004], [1.0, 0.035], [0.955, 0.064], [0.84, 0.082], [0.55, T], [0, T + 0.002]], m, hd, { cols: 36, warp: (p, a) => void (p.y -= 0.008 * smoothstep(0.7, 1, p.y / T) * (1 + Math.sin(a * 2 + 1)) * (1 + limp)) });
    lathe(c.m('stitch'), [[0.86, 0.0815], [0.83, 0.0845]], m, hd, { cols: 36, warp: (p, a) => void (p.y -= 0.008 * 0.6 * (1 + Math.sin(a * 2 + 1)) * (1 + limp) - 0.0016) });
    for (const sgn of [1, -1])
      for (const dz of [-0.16, 0.16]) {
        const q = new Vector3(sgn * 0.975, 0.045, dz).applyMatrix4(m);
        lathe(c.m('eyelets'), [[0.45, 0], [1, 0], [0.85, 0.5], [0.45, 0.35]], stand(q, new Vector3(sgn, 0.25, 0), [0.0048 * hs, 0.0022 * hs, 0.0048 * hs]), hd, { cols: 8 });
      }
  },
});

registerPart({
  id: 'headphones',
  slot: 'hat',
  ...filed('modern'),
  label: 'Headphones',
  channels: {
    main: { label: 'Cups', color: '#d9502e', kind: 'plastic' },
    band: { label: 'Headband & yokes', color: '#232427', kind: 'plastic' },
    pad: { label: 'Cushions', color: '#141416', kind: 'leather' },
    metal: { label: 'Sliders', color: '#aeb2b6', kind: 'metal' },
  },
  hat: { hair: 'keep' },
  build(c) {
    const hs = c.d.hs;
    const head = c.t.head;
    const hd = c.rigid('Head');
    const tE = head.m('ears');
    const ear = faceInfo(c).earL;
    const out = Math.max(0.017 * hs, hairOffsetAt(c, tE + 0.03, 0) + 0.006);
    const over = (t: number, th: number) => hairOffsetAt(c, t, th) + 0.004 * hs;
    for (const sgn of [1, -1]) {
      const th = sgn > 0 ? 0 : Math.PI;
      const cupAt = new Vector3(sgn * (Math.abs(ear.x) + out), ear.y - 0.004 * hs, ear.z + 0.004 * hs);
      const axis = new Vector3(sgn, 0, 0);
      const r = 0.04 * hs;
      // cushion against the head, shell outside it
      lathe(c.m('pad'), [[0.55, -0.55], [0.98, -0.5], [1.04, -0.1], [0.9, 0.05], [0.55, 0.05]], stand(cupAt, axis, [r, 0.02 * hs, r * 1.12]), hd, { cols: 14 });
      // a cup that has been dropped once too often has lost its cap
      const open = c.torn && sgn < 0;
      lathe(c.m('main'), open ? [[0.96, 0], [1, 0.3], [0.9, 0.5], [0.5, 0.42], [0, 0.4]] : [[0.96, 0], [1, 0.3], [0.94, 0.8], [0.7, 1.05], [0, 1.12]], stand(cupAt, axis, [r, 0.022 * hs, r * 1.12]), hd, { cols: 14 });
      if (!open) lathe(c.m('band'), [[0.5, 1.07], [0.42, 1.2], [0, 1.22]], stand(cupAt, axis, [r, 0.022 * hs, r * 1.12]), hd, { cols: 12 });
      else ball(c.m('metal'), stand(cupAt.clone().addScaledVector(axis, 0.009 * hs), axis, [r * 0.5, 0.003, r * 0.5]), hd, { rows: 3, cols: 10 });
      // the band comes down to a yoke that holds the cup front and back
      const pts: Vector3[] = [];
      for (let i = 0; i <= 9; i++) {
        const t = lerp(tE + 0.26, 1, i / 9);
        const o = onHead(c, t, th, 0);
        pts.push(o.p.addScaledVector(o.n, over(t, th)));
      }
      const yokeTop = new Vector3(cupAt.x + sgn * 0.012 * hs, cupAt.y + r * 1.3, cupAt.z);
      const arm = [yokeTop, pts[0].clone().lerp(yokeTop, 0.35), pts[0]];
      sweep(c.m('metal'), arm, (): [number, number] => [0.005 * hs, 0.0018 * hs], hd, { cols: 6, up: Z, caps: true });
      sweep(c.m('band'), pts, (f): [number, number] => [(0.0105 + 0.004 * f) * hs, (0.003 + 0.0025 * f) * hs], hd, { cols: 8, up: Z, caps: true });
      const fork: Vector3[] = [];
      for (let i = 0; i <= 8; i++) {
        const a = lerp(-100, 100, i / 8) * DEG;
        fork.push(new Vector3(cupAt.x + sgn * 0.013 * hs, cupAt.y + Math.cos(a) * r * 1.22, cupAt.z + Math.sin(a) * r * 1.3));
      }
      sweep(c.m('band'), fork, (): [number, number] => [0.0045 * hs, 0.003 * hs], hd, { cols: 6, up: X, caps: true });
    }
    // padding under the top of the band
    const padPts: Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const s = i / 10;
      const t = s < 0.5 ? lerp(0.88, 1, s * 2) : lerp(1, 0.88, s * 2 - 1);
      const th = s < 0.5 ? 0 : Math.PI;
      const o = onHead(c, t, th, 0);
      padPts.push(o.p.addScaledVector(o.n, over(t, th) - 0.0025 * hs));
    }
    sweep(c.m('pad'), padPts, (): [number, number] => [0.0125 * hs, 0.004 * hs], hd, { cols: 8, up: Z, caps: true });
  },
});

registerPart({
  id: 'bandana',
  slot: 'hat',
  ...filed('sail-modern wasteland'),
  label: 'Head scarf',
  channels: { main: { label: 'Cloth', color: '#a3262c' }, trim: { label: 'Border', color: '#efe9da' } },
  hat: { hair: 'tuck', low: 0.42 },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const head = c.t.head;
    const tF = Math.min(H.lineOf(c) - 0.06, 0.66);
    const tS = head.m('ears') + 0.13;
    const tB = head.m('ears') + 0.02;
    const GAP = Math.max(0.004, H.gapOf(c, tS) - 0.002);
    // tied low over the brow, above the ears, knotted at the nape
    const edge = curve([[0, tF], [40, tF - 0.005], [80, tS], [110, tS], [150, tB + 0.03], [180, tB]]);
    const line = (th: number) => edge(fromFront(th));
    // (over the hair at the nape, which is thicker there than under the crown; the border goes up and down with the folds)
    const cloth = (th: number, t: number) => Math.max(GAP, Math.max(overHair(c, t, th), hairOffsetAt(c, t, th), hairOffsetAt(c, t - 0.03, th)) + 0.003 * hs) + 0.0015 * hs * Math.sin(th * 9 + t * 30) * smoothstep(0.75, 0.55, t);
    c.loft('main', 'head', { from: line, to: 1, offset: (_k, th, t) => cloth(th, t), lipStart: 0.005, rows: 18, cols: 60 });
    c.loft('trim', 'head', { from: (th) => line(th) + 0.012, to: (th) => line(th) + 0.034, steps: 2, cols: 60, offset: (_k, th, t) => cloth(th, t) + 0.0012 });
    // the knot and its two tails; a ragged one has frayed down to stubs
    const tk = tB + 0.03;
    const knot = onHead(c, tk, BACK, 0);
    const kp = knot.p.addScaledVector(knot.n, cloth(BACK, tk) + 0.005 * hs);
    ball(c.m('main'), stand(kp, knot.n, [0.014 * hs, 0.011 * hs, 0.013 * hs]), hd, { rows: 6, cols: 10 });
    const len = c.torn ? 0.3 : c.ragged ? 0.6 : 1;
    for (const sgn of [1, -1]) {
      const pts = [kp.clone()];
      for (const f of [0.15, 0.4, 0.7, 1]) pts.push(kp.clone().add(new Vector3(sgn * (0.008 + 0.03 * f) * hs, -(0.014 + 0.085 * f) * f * hs * len, -(0.004 + 0.014 * f) * hs)));
      sweep(c.m('main'), pts, (f): [number, number] => [0.0016 * hs, (0.006 + 0.013 * f) * hs], hd, { caps: true, cols: 6, up: Z });
      sweep(c.m('trim'), pts.slice(3).map((q) => q.clone().add(new Vector3(0, 0, -0.0012))), (f): [number, number] => [0.0012 * hs, (0.012 + 0.006 * f) * hs], hd, { caps: true, cols: 6, up: Z });
    }
  },
});

registerPart({
  id: 'motorcycle',
  slot: 'hat',
  ...filed('modern'),
  label: 'Full-face helmet',
  tags: ['closed', 'sealed'],
  channels: {
    main: { label: 'Shell', color: '#c2312b', kind: 'plastic' },
    stripe: { label: 'Stripe', color: '#f1eee5', kind: 'plastic' },
    visor: { label: 'Visor', color: '#1b2530', kind: 'glass' },
    trim: { label: 'Seals & vents', color: '#17181a', kind: 'rubber' },
  },
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const head = c.t.head;
    const tLow = 0.065;
    const p0 = head.m('eyes') - 0.1;
    const p1 = head.m('brow') + 0.07;
    const A = 72;
    // the shell is an egg round the whole head, not a skin over it: find how far out it lies from each point of the skull
    const top = onHead(c, 1, 0, 0).p;
    const chin = onHead(c, 0, 0, 0).p;
    const fr = onHead(c, head.m('brow'), FRONT, 0).p;
    const bk = onHead(c, head.m('brow'), BACK, 0).p;
    const lf = onHead(c, head.m('ears') + 0.1, 0, 0).p;
    const ctr = new Vector3(0, (top.y + chin.y) / 2 + 0.004 * hs, (fr.z + bk.z) / 2 + 0.004 * hs);
    const R = new Vector3(Math.abs(lf.x) + 0.034 * hs, (top.y - chin.y) / 2 + 0.03 * hs, (fr.z - bk.z) / 2 + 0.036 * hs);
    const G = (t: number, th: number) => {
      head.surf(t, th, _p, _n);
      const px = (_p.x - ctr.x) / R.x, py = (_p.y - ctr.y) / R.y, pz = (_p.z - ctr.z) / R.z;
      const nx = _n.x / R.x, ny = _n.y / R.y, nz = _n.z / R.z;
      const qa = nx * nx + ny * ny + nz * nz, qb = 2 * (px * nx + py * ny + pz * nz), qc = px * px + py * py + pz * pz - 1;
      const disc = qb * qb - 4 * qa * qc;
      return clamp(disc > 0 ? (-qb + Math.sqrt(disc)) / (2 * qa) : 0, 0.012 * hs, 0.07 * hs);
    };
    const port = curve([[0, p1], [A - 10, p1 - 0.01], [A, (p0 + p1) / 2], [A + 0.01, tLow], [180, tLow]]);
    const line = (th: number) => port(fromFront(th));
    c.loft('main', 'head', { from: line, to: 1, offset: (_k, th, t) => G(t, th), rows: 22, cols: 48 });
    const arc: [number, number] = [FRONT - (A + 2) * DEG, FRONT + (A + 2) * DEG];
    c.loft('main', 'head', { from: tLow, to: p0, theta: arc, offset: (_k, th, t) => G(t, th) + 0.0006, steps: 7, cols: 18 });
    // padded roll round the neck opening
    c.loft('trim', 'head', { from: tLow - 0.035, to: tLow + 0.012, steps: 4, cols: 32, offset: (k, th, t) => G(t, th) - 0.012 * hs * (1 - k) + 0.003 * Math.sin(Math.PI * k) });
    // the visor, on a pivot each side; a seal round the port
    if (!c.torn) c.loft('visor', 'head', { from: p0 - 0.012, to: p1 + 0.014, theta: [FRONT - (A + 5) * DEG, FRONT + (A + 5) * DEG], steps: 8, cols: 20, offset: (_k, th, t) => G(t, th) + 0.0022 });
    else {
      // smashed: a shard is left in the top of the port
      c.loft('visor', 'head', { from: (th) => p1 - 0.03 - 0.07 * Math.abs(Math.sin(th * 7)) * near(th, FRONT + 0.5, 0.9), to: p1 + 0.014, theta: [FRONT - (A + 5) * DEG, FRONT + (A + 5) * DEG], rows: 3, cols: 20, offset: (_k, th, t) => G(t, th) + 0.0022 });
    }
    for (const [a, b] of [[p0 - 0.016, p0 + 0.004], [p1 - 0.004, p1 + 0.016]]) c.loft('trim', 'head', { from: a, to: b, theta: arc, steps: 2, cols: 18, offset: (_k, th, t) => G(t, th) + 0.0012 });
    for (const sgn of [1, -1]) {
      const th = FRONT - sgn * (A + 4) * DEG;
      const tm = (p0 + p1) / 2;
      const o = onHead(c, tm, th, 0);
      ball(c.m('trim'), stand(o.p.addScaledVector(o.n, G(tm, th) + 0.002), o.n, [0.016 * hs, 0.006 * hs, 0.016 * hs]), hd, { rows: 4, cols: 10 });
    }
    // a stripe over the top from the brow to the nape
    {
      const pts: Vector3[] = [];
      const n = 26;
      for (let i = 0; i <= n; i++) {
        const f = i / n;
        const fwd = f < 0.4;
        const t = fwd ? lerp(p1 + 0.03, 1, f / 0.4) : lerp(1, tLow + 0.03, (f - 0.4) / 0.6);
        const th = fwd ? FRONT : BACK;
        const o = onHead(c, t, th, 0);
        pts.push(o.p.addScaledVector(o.n, G(t, th) + 0.0012 * hs));
      }
      sweep(c.m('stripe'), pts, (): [number, number] => [0.017 * hs, 0.0022 * hs], hd, { cols: 6, up: X, caps: true });
    }
    // breath vents in the chin bar
    for (const s of [-1, 0, 1]) c.loft('trim', 'head', { from: tLow + 0.07, to: tLow + 0.15, theta: [FRONT + s * 0.2 - 0.05, FRONT + s * 0.2 + 0.05], steps: 2, cols: 2, offset: (_k, th, t) => G(t, th) + 0.0018 });
    if (c.ragged) crack(c, 'trim', FRONT - 1.7, 0.3, 0.72, G(0.5, FRONT - 1.7) + 0.001, 40);
  },
});

// ---- masks ------------------------------------------------------------------------

/** How far a mask has to stand off the face to clear the nose: a broad, smooth hump. */
export function noseClear(c: Ctx): Gap {
  const head = c.t.head;
  const tn = head.m('nose');
  head.surf(tn, FRONT, _p, _n);
  const out = Math.max(0, faceInfo(c).nose.z - _p.z);
  // (as far up as it is thick there: a hooked one stands out most half way up; and the lips under it)
  const up = 0.05 * Math.max(0, c.rig.params.noseBridge);
  return (th, t) =>
    Math.max(
      out * Math.exp(-(((th - FRONT) / 0.36) ** 2)) * (t < tn ? smoothstep(tn - 0.14, tn - 0.005, t) : 1 - smoothstep(tn + 0.03 + up, tn + 0.17 + up, t)),
      lipsAt(c, head.sOf(t), (th - FRONT) * 0.07 * c.d.hs),
    );
}

/** The brow ridge and the rims of the eye sockets stand proud of the head's own surface too. */
function browClear(c: Ctx, amount = 0.0055): Gap {
  const head = c.t.head;
  const t0 = head.m('eyes') - 0.08;
  const t1 = head.m('brow') + 0.03;
  return (th, t) => amount * c.d.hs * near(th, FRONT, 1.45) * smoothstep(t0, t0 + 0.06, t) * (1 - smoothstep(t1, t1 + 0.08, t));
}

/** An angle on the head given as degrees round from the front: sgn +1 is the character's left. */
const sideTh = (sgn: number, deg: number): number => FRONT - sgn * deg * DEG;

/** A flat strap round the head, lying on the hair. Keys are [t, theta]; `per` 0 takes them as they are. */
function headStrap(c: Ctx, channel: string, keys: number[][], halfW: number, lift = 0.002, thick = 0.0024, per = 5): void {
  const hs = c.d.hs;
  const pts: Pt[] = [];
  for (const [t0, th] of per ? smooth(keys, per) : keys) {
    const t = clamp(t0, 0.02, 1);
    const o = onHead(c, t, th, 0);
    pts.push({ p: o.p.addScaledVector(o.n, hairOffsetAt(c, t, th) + lift * hs), n: o.n });
  }
  ribbon(c.m(channel), pts, halfW * hs, thick * hs, c.rigid('Head'));
}

/** A strap over the top of the head, from the brow to the back. */
function crownStrap(c: Ctx, channel: string, tFront: number, tBack: number, halfW: number, lift = 0.002): void {
  // drawn tight, it presses the hair down: most of all on the top, where the locks stand up
  const hs = c.d.hs, n = 12, pts: Pt[] = [];
  for (let i = 0; i <= 2 * n; i++) {
    const back = i > n, k = back ? (i - n) / n : i / n, t = back ? lerp(1, tBack, k) : lerp(tFront, 1, k), th = back ? BACK : FRONT;
    const hair = overHair(c, t, th, 0.2), top = smoothstep(0.7, 0.95, t);
    const o = onHead(c, Math.min(t, 0.999), th, 0);
    pts.push({ p: o.p.addScaledVector(o.n, Math.min(hair, lerp(hair, 0.007 * hs, 0.75 * top)) + lift * hs), n: o.n });
  }
  // (over the very top it runs in one curve, whatever the crown does under it)
  for (let k = 0; k < 2; k++) for (let i = 1; i < pts.length - 1; i++) pts[i].p.multiplyScalar(0.5).addScaledVector(pts[i - 1].p, 0.25).addScaledVector(pts[i + 1].p, 0.25);
  ribbon(c.m(channel), pts, halfW * hs, 0.0024 * hs, c.rigid('Head'));
}

/** The two edges of a hole in a shell over the face: both lie on `mid` outside the holes. */
export function holes(mid: number, list: { at: number; w: number; up: number; down: number }[]): { top: Line; bottom: Line } {
  const k = (th: number, i: number) => Math.sqrt(Math.max(0, 1 - ((th - list[i].at) / list[i].w) ** 2));
  return {
    top: (th) => mid + list.reduce((m, h, i) => Math.max(m, h.up * k(th, i)), 0),
    bottom: (th) => mid - list.reduce((m, h, i) => Math.max(m, h.down * k(th, i)), 0),
  };
}

registerPart({
  id: 'surgical',
  slot: 'mask',
  ...filed('modern scifi'),
  label: 'Face mask',
  channels: {
    main: { label: 'Mask', color: '#8cc3d4' },
    trim: { label: 'Binding', color: '#e4eef0' },
    loop: { label: 'Ear loops', color: '#f1f0ea' },
    ink: INK,
  },
  build(c) {
    const hs = c.d.hs;
    const head = c.t.head;
    const hd = c.rigid('Head');
    const nose = noseClear(c);
    const tn = head.m('nose');
    // a mask that has been worn all week has slipped under the nose
    const down = c.ragged;
    const tTop = down ? head.m('mouth') + 0.062 : tn + 0.095;
    const tBot = 0.05;
    const W = 1.0;
    const arc: [number, number] = [FRONT - W, FRONT + W];
    const off: Gap = (th, t) => 0.0042 * hs + (down ? 0.3 : 1) * nose(th, t) + 0.005 * hs * near(th, FRONT, 0.8) * (1 - smoothstep(tn - 0.02, tn + 0.08, t));
    const from = c.torn ? (th: number) => tBot + 0.07 * near(th, FRONT + 0.45, 0.6) * (0.65 + 0.35 * Math.sin(th * 29)) : tBot;
    c.loft('main', 'head', { from, to: tTop, theta: arc, steps: 12, cols: 22, offset: (k, th, t) => off(th, t) + 0.0011 * hs * Math.abs(Math.sin(k * Math.PI * 3.5)) });
    c.loft('trim', 'head', { from: tTop - 0.014, to: tTop + 0.004, theta: arc, steps: 2, cols: 22, offset: (_k, th, t) => off(th, t) + 0.0016 * hs });
    if (!c.torn) c.loft('trim', 'head', { from: tBot - 0.004, to: tBot + 0.014, theta: arc, steps: 2, cols: 22, offset: (_k, th, t) => off(th, t) + 0.0016 * hs });
    for (const sgn of [1, -1]) c.loft('trim', 'head', { from: tBot, to: tTop, theta: [sideTh(sgn, W / DEG) - 0.035, sideTh(sgn, W / DEG) + 0.035], steps: 8, cols: 2, offset: (_k, th, t) => off(th, t) + 0.0016 * hs });
    const span = tTop - tBot;
    rings(c, 'ink', head, [0.3, 0.52, 0.74].map((f) => tBot + span * f), (th, t) => off(th, t) + 0.0016 * hs, 0.0014, FRONT - W + 0.06, FRONT + W - 0.06);
    // loops round the ears
    const ear = faceInfo(c).earL;
    for (const sgn of [1, -1]) {
      const th = sideTh(sgn, W / DEG);
      const E = (x: number, y: number, z: number) => new Vector3(sgn * (ear.x + x * hs), ear.y + y * hs, ear.z + z * hs);
      const a = onHead(c, tTop - 0.01, th, 0);
      const b = onHead(c, tBot + 0.02, th, 0);
      const pts = [a.p.addScaledVector(a.n, off(th, tTop) + 0.001), E(0.004, 0.03, 0.004), E(0.003, 0.026, -0.014), E(0.002, 0, -0.022), E(0.003, -0.026, -0.012), b.p.addScaledVector(b.n, off(th, tBot) + 0.001)];
      sweep(c.m('loop'), smooth(pts.map((q) => q.toArray()), 4).map((q) => new Vector3(q[0], q[1], q[2])), 0.0013 * hs, hd, { cols: 5, caps: true });
    }
  },
});

registerPart({
  id: 'bandit',
  slot: 'mask',
  ...filed('modern'),
  label: 'Bandit scarf',
  tags: ['wrap'],
  channels: {
    main: { label: 'Cloth', color: '#7a2f2a' },
    trim: { label: 'Border', color: '#e3d9bd' },
    ink: INK,
  },
  build(c) {
    const hs = c.d.hs;
    const head = c.t.head;
    const hd = c.rigid('Head');
    const nose = noseClear(c);
    const tn = head.m('nose');
    const te = head.m('ears');
    // over the bridge of the nose, up over the ears, knotted behind the head
    const topK = curve([[0, tn + 0.09], [32, tn + 0.082], [58, te + 0.045], [84, te + 0.125], [120, te + 0.125], [180, te + 0.085]]);
    const botK = curve([[0, 0.03], [48, 0.04], [62, 0.2], [80, te + 0.05], [120, te + 0.05], [180, te + 0.01]]);
    const top = (th: number) => topK(fromFront(th));
    const bot = (th: number) => botK(fromFront(th));
    const off: Gap = (th, t) => Math.max(0.004 * hs + nose(th, t) + 0.006 * hs * near(th, FRONT, 0.9) * (1 - smoothstep(0.1, 0.3, t)), overHair(c, t, th) * 1.25 + 0.004 * hs);
    c.loft('main', 'head', { from: bot, to: top, steps: 10, cols: 44, lipEnd: 0.004, offset: (k, th, t) => off(th, t) + 0.0012 * hs * Math.sin(th * 11 + k * 5) * near(th, FRONT, 1.6) });
    if (!c.torn) c.loft('trim', 'head', { from: (th) => top(th) - 0.03, to: (th) => top(th) - 0.016, steps: 2, cols: 44, offset: (_k, th, t) => off(th, t) + 0.0014 * hs });
    // the point of the scarf hangs from the chin
    const chin = onHead(c, 0.14, FRONT, 0);
    const z0 = chin.p.z + off(FRONT, 0.14) + 0.001;
    const y0 = chin.p.y;
    const len = (c.torn ? 0.045 : c.ragged ? 0.065 : 0.08) * hs;
    const curl = 7.5 / hs;
    const wAt = (v: number) => lerp(0.056, 0.002, Math.pow(v, 1.25)) * hs * (1 + (c.ragged ? 0.1 * Math.sin(v * 31) : 0));
    const zAt = (v: number) => z0 - 0.02 * hs * v * v - 0.006 * hs * Math.sin(Math.PI * Math.min(1, v * 1.4));
    const at = (x: number, v: number, lift: number) => new Vector3(x, y0 - v * len, zAt(v) - curl * x * x + lift);
    const hint = new Vector3();
    sheet(
      c.m('main'),
      9,
      10,
      (u, v, out) => {
        const ang = u * TAU;
        const x = Math.cos(ang) * wAt(v);
        out.copy(at(x, v, (Math.sin(ang) * 0.5 + 0.5) * 0.0026 * hs));
        hint.set(Math.cos(ang), 0, Math.sin(ang) * 2.5);
      },
      () => hd,
      () => hint,
      true,
    );
    if (!c.ragged) for (const s of [1, -1]) sweep(c.m('trim'), spread(0, 0.86, 7).map((v) => at(s * wAt(v) * 0.8, v, 0.003 * hs)), 0.0016 * hs, hd, { cols: 4, caps: true });
    // the knot and two short tails
    const kt = te + 0.05;
    const knot = onHead(c, kt, BACK, 0);
    const kp = knot.p.addScaledVector(knot.n, hairOffsetAt(c, kt, BACK) + 0.007 * hs);
    ball(c.m('main'), stand(kp, knot.n, [0.013 * hs, 0.01 * hs, 0.012 * hs]), hd, { rows: 5, cols: 8 });
    for (const sgn of [1, -1]) {
      const pts = [kp.clone()];
      for (const f of [0.2, 0.55, 1]) pts.push(kp.clone().add(new Vector3(sgn * (0.008 + 0.022 * f) * hs, -(0.012 + 0.05 * f) * f * hs, -(0.004 + 0.008 * f) * hs)));
      sweep(c.m('main'), pts, (f): [number, number] => [0.0015 * hs, (0.006 + 0.009 * f) * hs], hd, { caps: true, cols: 6, up: Z });
    }
  },
});

registerPart({
  id: 'respirator',
  slot: 'mask',
  ...filed('modern scifi wasteland'),
  label: 'Respirator',
  tags: ['rigid'],
  channels: {
    main: { label: 'Facepiece', color: '#3d4349', kind: 'rubber' },
    filter: { label: 'Filters', color: '#a8487e', kind: 'plastic' },
    cap: { label: 'Filter covers', color: '#d9d5c9', kind: 'plastic' },
    valve: { label: 'Valve & mounts', color: '#1f2226', kind: 'plastic' },
    strap: { label: 'Straps', color: '#25262a' },
  },
  build(c) {
    const hs = c.d.hs;
    const head = c.t.head;
    const hd = c.rigid('Head');
    const f = faceInfo(c);
    const tn = head.m('nose');
    const tm = head.m('mouth');
    const face = onHead(c, (tn + tm) / 2, FRONT, 0).p;
    const ctr = new Vector3(0, (f.nose.y + f.mouth.y) / 2 - 0.006 * hs, face.z - 0.004 * hs);
    const fwd = new Vector3(0, -0.12, 1).normalize();
    // a cup over the nose and mouth, narrower over the bridge of the nose
    const depth = Math.max(0.04 * hs, f.nose.z - face.z + 0.02 * hs);
    const cupM = stand(ctr, fwd, [0.043 * hs, depth, 0.05 * hs], Y);
    const shape = (p: Vector3) => {
      // local z is up the face, local x across it
      p.x *= 1 + 0.2 * p.z - 0.12 * p.z * p.z;
    };
    lathe(c.m('main'), [[1.0, -0.35], [1.06, -0.05], [1.0, 0.25], [0.86, 0.6], [0.62, 0.86], [0.36, 0.98], [0, 1.0]], cupM, hd, { cols: 20, warp: shape });
    // exhale valve in the middle
    const vp = ctr.clone().addScaledVector(fwd, depth * 0.93).add(new Vector3(0, -0.006 * hs, 0));
    lathe(c.m('valve'), [[0.9, 0], [1, 0.2], [1, 0.75], [0.8, 1], [0.45, 1], [0.4, 0.8], [0, 0.8]], stand(vp, fwd, [0.016 * hs, 0.01 * hs, 0.016 * hs], Y), hd, { cols: 12 });
    // a filter either side, angled back along the cheeks (a torn one has lost its left filter)
    for (const sgn of [1, -1]) {
      const axis = new Vector3(sgn * 0.82, -0.2, 0.5).normalize();
      const at = ctr.clone().add(new Vector3(sgn * 0.03 * hs, -0.008 * hs, depth * 0.42));
      lathe(c.m('valve'), [[0.5, -0.2], [0.56, 0.5], [0.5, 0.56], [0, 0.56]], stand(at, axis, [0.03 * hs, 0.03 * hs, 0.03 * hs], Y), hd, { cols: 12 });
      if (c.torn && sgn > 0) continue;
      const fp = at.clone().addScaledVector(axis, 0.014 * hs);
      const R = 0.034 * hs;
      lathe(c.m('filter'), [[0.5, 0], [0.96, 0.04], [1, 0.2], [1, 0.8], [0.94, 0.96], [0.86, 1]], stand(fp, axis, [R, 0.026 * hs, R], Y), hd, { cols: 16 });
      lathe(c.m('cap'), [[0.88, 0.98], [0.86, 1.1], [0.7, 1.16], [0, 1.18]], stand(fp, axis, [R, 0.026 * hs, R], Y), hd, { cols: 16 });
      for (const r of [0.3, 0.58]) lathe(c.m('valve'), [[r + 0.07, 1.17 + (0.58 - r) * 0.03], [r, 1.2 + (0.58 - r) * 0.03], [r - 0.07, 1.175 + (0.58 - r) * 0.03]], stand(fp, axis, [R, 0.026 * hs, R], Y), hd, { cols: 14 });
    }
    // two straps a side: over the crown and round the nape
    const te = head.m('ears');
    for (const sgn of [1, -1]) {
      headStrap(c, 'strap', [[tn + 0.015, sideTh(sgn, 34)], [tn + 0.06, sideTh(sgn, 58)], [te + 0.11, sideTh(sgn, 88)], [te + 0.2, sideTh(sgn, 125)], [te + 0.27, sideTh(sgn, 160)], [te + 0.28, sideTh(sgn, 180)]], 0.0062, 0.0016);
      // an old harness: the lower strap has perished on one side
      if (c.ragged && sgn < 0) continue;
      headStrap(c, 'strap', [[tm - 0.02, sideTh(sgn, 36)], [tm, sideTh(sgn, 62)], [te - 0.11, sideTh(sgn, 90)], [te - 0.12, sideTh(sgn, 130)], [te - 0.13, sideTh(sgn, 180)]], 0.0062, 0.0016);
    }
  },
});

registerPart({
  id: 'gasmask',
  slot: 'mask',
  ...filed('machine modern wasteland'),
  label: 'Gas mask',
  tags: ['rigid', 'eyes'],
  channels: {
    main: { label: 'Rubber', color: '#30362f', kind: 'rubber' },
    lens: { label: 'Lenses', color: '#3f5548', kind: 'glass', opacity: 0.5 },
    rim: { label: 'Rims & fittings', color: '#8d918a', kind: 'metal' },
    filter: { label: 'Canister', color: '#5d6648', kind: 'metal' },
    strap: { label: 'Harness', color: '#1d1f1c' },
  },
  build(c) {
    const hs = c.d.hs;
    const head = c.t.head;
    const hd = c.rigid('Head');
    const nose = noseClear(c);
    const te = head.m('eyes');
    const tn = head.m('nose');
    const W = 1.22;
    const arc: [number, number] = [FRONT - W, FRONT + W];
    const dth = (th: number) => Math.abs(th - FRONT) / W;
    const tTop = Math.min(0.71, head.m('hatLine') - 0.005);
    const top = (th: number) => tTop - 0.09 * Math.pow(dth(th), 3);
    const bot = (th: number) => 0.03 + 0.12 * Math.pow(dth(th), 3);
    const brow = browClear(c, 0.005);
    const off: Gap = (th, t) => Math.max(0.0065 * hs + brow(th, t) + 0.9 * nose(th, t) + 0.007 * hs * near(th, FRONT, 0.9) * (1 - smoothstep(tn - 0.05, tn + 0.1, t)), overHair(c, t, th) * 1.25 + 0.004 * hs);
    // eye ports
    const eyeAt = 0.4;
    const eyeW = 0.25;
    const H2 = holes(te, [
      { at: FRONT - eyeAt, w: eyeW, up: 0.058, down: 0.058 },
      { at: FRONT + eyeAt, w: eyeW, up: 0.058, down: 0.058 },
    ]);
    c.loft('main', 'head', { from: bot, to: H2.bottom, theta: arc, steps: 12, cols: 40, lipStart: 0.006, offset: (_k, th, t) => off(th, t) });
    c.loft('main', 'head', { from: H2.top, to: top, theta: arc, steps: 8, cols: 40, lipEnd: 0.006, offset: (_k, th, t) => off(th, t) });
    // the seal round the edge
    for (const sgn of [1, -1]) c.loft('main', 'head', { from: bot(FRONT + W), to: top(FRONT + W), theta: [sideTh(sgn, W / DEG) - 0.05, sideTh(sgn, W / DEG) + 0.05], steps: 5, cols: 3, offset: (k, th, t) => off(th, t) + 0.003 * hs * Math.sin(Math.PI * k) });
    c.loft('main', 'head', { from: (th) => top(th) - 0.03, to: top, theta: arc, steps: 3, cols: 40, offset: (k, th, t) => off(th, t) + 0.003 * hs * Math.sin(Math.PI * k) });
    // lenses in screwed rims; a torn mask has one smashed
    for (const sgn of [1, -1]) {
      const th = FRONT - sgn * eyeAt;
      const o = onHead(c, te, th, 0);
      const axis = o.n.clone().lerp(Z, 0.12).normalize();
      const p = o.p.clone().addScaledVector(o.n, off(th, te) + 0.001 * hs);
      const R = 0.0275 * hs;
      const m = stand(p, axis, [R, 0.012 * hs, R], Y);
      lathe(c.m('rim'), [[0.84, -0.7], [1.1, -0.7], [1.1, 0.75], [1.0, 1], [0.84, 1], [0.82, 0.55], [0.82, -0.7]], m, hd, { cols: 18 });
      const smashed = c.torn && sgn < 0;
      if (!smashed) lathe(c.m('lens'), [[0.84, 0.6], [0.5, 0.72], [0, 0.76]], m, hd, { cols: 18 });
      else for (const a of [0.4, 2.3, 4.2]) sweep(c.m('lens'), [new Vector3(Math.cos(a) * 0.84, 0.6, Math.sin(a) * 0.84).applyMatrix4(m), new Vector3(Math.cos(a + 0.9) * 0.3, 0.62, Math.sin(a + 0.9) * 0.3).applyMatrix4(m), new Vector3(Math.cos(a + 1.5) * 0.84, 0.6, Math.sin(a + 1.5) * 0.84).applyMatrix4(m)], 0.0012 * hs, hd, { cols: 4 });
    }
    // snout and canister
    const tm = head.m('mouth');
    const face = onHead(c, tm + 0.02, FRONT, 0);
    const sp = face.p.clone().addScaledVector(face.n, off(FRONT, tm + 0.02) - 0.008 * hs);
    const fwd = new Vector3(0, -0.34, 0.94).normalize();
    lathe(c.m('main'), [[1.25, 0], [1.1, 0.35], [1, 0.7], [1, 1], [0, 1]], stand(sp, fwd, [0.026 * hs, 0.03 * hs, 0.026 * hs], Y), hd, { cols: 14 });
    lathe(c.m('rim'), [[1.02, 0.86], [1.1, 0.9], [1.1, 1.08], [1.0, 1.12], [0, 1.12]], stand(sp, fwd, [0.026 * hs, 0.03 * hs, 0.026 * hs], Y), hd, { cols: 14 });
    const cp = sp.clone().addScaledVector(fwd, 0.033 * hs);
    const CR = 0.043 * hs;
    const dent = (q: Vector3) => {
      if (c.ragged) q.x *= 1 - 0.16 * Math.max(0, q.x) * Math.sin(Math.PI * clamp(q.y, 0, 1));
    };
    lathe(c.m('filter'), [[0.5, 0], [0.96, 0.06], [1, 0.14], [0.97, 0.3], [1, 0.34], [0.97, 0.52], [1, 0.56], [0.97, 0.76], [1, 0.8], [0.96, 0.94], [0.8, 1], [0, 1]], stand(cp, fwd, [CR, 0.05 * hs, CR], Y), hd, { cols: 18, warp: dent });
    lathe(c.m('rim'), [[0.62, 1.0], [0.6, 1.04], [0.3, 1.05], [0, 1.05]], stand(cp, fwd, [CR, 0.05 * hs, CR], Y), hd, { cols: 12 });
    // outlet valves on the cheeks
    for (const sgn of [1, -1]) {
      const th = sideTh(sgn, 40);
      const o = onHead(c, tm + 0.04, th, 0);
      lathe(c.m('rim'), [[1, 0], [1, 0.7], [0.75, 1], [0, 1]], stand(o.p.clone().addScaledVector(o.n, off(th, tm + 0.04) - 0.002), o.n, [0.012 * hs, 0.008 * hs, 0.012 * hs], Y), hd, { cols: 10 });
    }
    // the head harness: one strap over the crown, two a side, to a pad behind the head
    const e = head.m('ears');
    crownStrap(c, 'strap', tTop - 0.01, e + 0.2, 0.0075, 0.0026);
    for (const sgn of [1, -1]) {
      headStrap(c, 'strap', [[te + 0.1, sideTh(sgn, 64)], [e + 0.16, sideTh(sgn, 95)], [e + 0.18, sideTh(sgn, 135)], [e + 0.16, sideTh(sgn, 180)]], 0.007, 0.0026);
      headStrap(c, 'strap', [[tm - 0.04, sideTh(sgn, 62)], [e - 0.12, sideTh(sgn, 92)], [e - 0.02, sideTh(sgn, 135)], [e + 0.1, sideTh(sgn, 180)]], 0.007, 0.0026);
      for (const [t, deg] of [[te + 0.1, 66], [tm - 0.04, 64]]) {
        const o = onHead(c, t, sideTh(sgn, deg), 0);
        B.stud(c.m('rim'), o.p.addScaledVector(o.n, off(sideTh(sgn, deg), t) + 0.003 * hs), o.n, 0.0055 * hs, hd);
      }
    }
    const pad = onHead(c, e + 0.15, BACK, 0);
    ball(c.m('strap'), stand(pad.p.addScaledVector(pad.n, hairOffsetAt(c, e + 0.15, BACK) + 0.003 * hs), pad.n, [0.026 * hs, 0.005 * hs, 0.03 * hs], Y), hd, { rows: 4, cols: 10 });
  },
});

registerPart({
  id: 'balaclava',
  slot: 'mask',
  ...filed('modern'),
  label: 'Balaclava',
  tags: ['wrap'],
  hat: { hair: 'hide', hidesEars: true },
  channels: {
    main: { label: 'Knit', color: '#25282d', kind: 'knit' },
    trim: { label: 'Ribbing', color: '#1a1c20', kind: 'knit' },
    ink: INK,
  },
  build(c) {
    const hs = c.d.hs;
    const head = c.t.head;
    const torso = c.t.torso;
    const nose = noseClear(c);
    const te = head.m('eyes');
    const tm = head.m('mouth');
    const tE = head.m('ears');
    const brow = browClear(c);
    const ears = (th: number, t: number) => 0.012 * hs * Math.max(near(th, -0.12, 0.42), near(th, Math.PI + 0.12, 0.42)) * smoothstep(tE - 0.1, tE - 0.03, t) * (1 - smoothstep(tE + 0.06, tE + 0.13, t));
    const off: Gap = (th, t) => {
      // a fringe hangs lower than the hairline it grows from
      const hair = Math.max(hairOffsetAt(c, t, th), t > te + 0.08 ? hairOffsetAt(c, Math.min(1, t + 0.1), th) : 0);
      return Math.max(0.0042 * hs + brow(th, t) + 0.0045 * hs * near(th, FRONT, 0.9) * (1 - smoothstep(tm + 0.04, tm + 0.12, t)) + ears(th, t), hair > 0 ? hair + 0.011 * hs : 0) + 0.95 * nose(th, t);
    };
    // one opening for both eyes
    const W = 0.98;
    const H2 = holes(te, [{ at: FRONT, w: W, up: 0.085, down: 0.052 }]);
    // a torn one has been cut away below the nose
    const from = c.torn ? (th: number) => (tm + 0.085) * near(th, FRONT, 1.35) * (0.94 + 0.06 * Math.sin(th * 23)) : 0;
    c.loft('main', 'head', { from, to: H2.bottom, steps: 12, cols: 40, offset: (_k, th, t) => off(th, t) });
    c.loft('main', 'head', { from: H2.top, to: 1, steps: 14, cols: 40, offset: (_k, th, t) => off(th, t) });
    // ribbed edge round the opening
    const arc: [number, number] = [FRONT - W - 0.06, FRONT + W + 0.06];
    c.loft('trim', 'head', { from: (th) => H2.bottom(th) - 0.022, to: H2.bottom, theta: arc, steps: 2, cols: 26, lipEnd: 0.004, offset: (_k, th, t) => off(th, t) + 0.0016 * hs });
    c.loft('trim', 'head', { from: H2.top, to: (th) => H2.top(th) + 0.022, theta: arc, steps: 2, cols: 26, lipStart: 0.004, offset: (_k, th, t) => off(th, t) + 0.0016 * hs });
    // the neck, down into the collar
    const n0 = torso.m('neckBase', 0.004);
    // (out over the nape, and in under the edge of the hood)
    const nape = (th: number, t: number) => napeAt(c, th, torso.sOf(t)) * 0.72 * (1 - 0.3 * smoothstep(0.6, 0.95, (t - n0) / (1 - n0)));
    c.loft('main', 'torso', { from: n0, to: 1, steps: 9, cols: 36, offset: (k, th, t) => 0.0042 + 0.002 * (1 - k) + nape(th, t) });
    rings(c, 'ink', torso, [0.25, 0.5, 0.75].map((f) => lerp(n0, 1, f)), (th, t) => 0.0058 + nape(th, t), 0.0014);
    c.loft('trim', 'torso', { from: n0 - 0.004, to: n0 + 0.012, steps: 2, cols: 24, offset: (_k, th, t) => 0.0072 + nape(th, t) });
    // darned where it has worn through
    if (c.ragged) {
      crack(c, 'ink', BACK + 0.9, 0.5, 0.68, off(BACK + 0.9, 0.6) + 0.0006, 50);
      crack(c, 'ink', FRONT - 1.25, 0.14, 0.3, off(FRONT - 1.25, 0.2) + 0.0006, 60);
    }
  },
});

registerPart({
  id: 'weldmask',
  slot: 'mask',
  ...filed('modern scifi wasteland'),
  label: 'Welding mask',
  about: 'A welder\'s mask down over the whole face: a deep hard shield from the brow to under the chin with a small dark window before the eyes, hung on a band round the head by a pivot at each temple. A welder, a scrapper, a shipyard.',
  walks: ['labourer', 'rogue'],
  tags: ['rigid', 'eyes'],
  channels: { main: { label: 'Shield', color: '#3b3f45', kind: 'plastic' }, glass: { label: 'Window', color: '#16261f', kind: 'glass' }, frame: { label: 'Window frame & pivots', color: '#8a8f94', kind: 'metal' }, strap: { label: 'Head band', color: '#2b2622', kind: 'leather' } },
  build(c) {
    const hs = c.d.hs, head = c.t.head, hd = c.rigid('Head'), nose = noseClear(c);
    const te = head.m('eyes'), W = 1.18, arc: [number, number] = [FRONT - W, FRONT + W], dth = (th: number) => Math.abs(th - FRONT) / W;
    const tTop = Math.min(0.8, head.m('hatLine') + 0.04);
    const top = (th: number) => tTop - 0.05 * Math.pow(dth(th), 2.4);
    // a burnt-through corner on a torn one
    const bot = (th: number) => 0.0 + 0.1 * Math.pow(dth(th), 2.6) + (c.torn ? 0.16 * near(th, FRONT + 0.7, 0.45) : 0);
    // a shield, not a face: it stands off the nose in one flat curve, with a crease down its middle
    const off: Gap = (th, t) => Math.max(0.014 * hs + 1.05 * nose(th, t) + 0.01 * hs * near(th, FRONT, 0.5), overHair(c, t, th) + 0.004 * hs);
    c.loft('main', 'head', { from: bot, to: top, theta: arc, steps: 16, cols: 40, lipStart: 0.005, lipEnd: 0.005, offset: (_k, th, t) => off(th, t) });
    // the window and its frame; three rivets under it
    c.loft('frame', 'head', { from: te - 0.075, to: te + 0.075, theta: [FRONT - 0.56, FRONT + 0.56], steps: 3, cols: 12, lipStart: 0.002, lipEnd: 0.002, offset: (_k, th, t) => off(th, t) + 0.0028 * hs });
    c.loft('glass', 'head', { from: te - 0.05, to: te + 0.05, theta: [FRONT - 0.46, FRONT + 0.46], steps: 2, cols: 10, offset: (_k, th, t) => off(th, t) + 0.0046 * hs });
    for (const a of [-0.4, 0, 0.4]) {
      const o = onHead(c, te - 0.13, FRONT + a, 0);
      B.stud(c.m('frame'), o.p.addScaledVector(o.n, off(FRONT + a, te - 0.13) + 0.0008), o.n, 0.0045 * hs, hd);
    }
    // the band round the head, and the pivot at each temple
    const e = head.m('ears');
    crownStrap(c, 'strap', tTop - 0.03, e + 0.14, 0.0075, 0.0028);
    for (const sgn of [1, -1]) {
      headStrap(c, 'strap', [[te + 0.06, sideTh(sgn, 62)], [e + 0.13, sideTh(sgn, 92)], [e + 0.14, sideTh(sgn, 135)], [e + 0.13, sideTh(sgn, 180)]], 0.009, 0.003);
      const th = sideTh(sgn, 64), o = onHead(c, te + 0.06, th, 0);
      B.stud(c.m('frame'), o.p.addScaledVector(o.n, off(th, te + 0.06) + 0.001), o.n, 0.0085 * hs, hd);
    }
  },
});

registerPart({
  id: 'hockey',
  slot: 'mask',
  ...filed('modern'),
  label: 'Goalie mask',
  tags: ['rigid', 'eyes'],
  channels: {
    main: { label: 'Shell', color: '#e4decd', kind: 'plastic' },
    holes: { label: 'Vent holes', color: '#1a1614' },
    strap: { label: 'Straps', color: '#2b2622', kind: 'leather' },
    snap: { label: 'Snaps', color: '#a9aba8', kind: 'metal' },
  },
  build(c) {
    const hs = c.d.hs;
    const head = c.t.head;
    const hd = c.rigid('Head');
    const nose = noseClear(c);
    const te = head.m('eyes');
    const tn = head.m('nose');
    const W = 1.12;
    const arc: [number, number] = [FRONT - W, FRONT + W];
    const dth = (th: number) => Math.abs(th - FRONT) / W;
    const tTop = Math.min(0.75, head.m('hatLine') + 0.02);
    const top = (th: number) => tTop - (tTop - te - 0.02) * Math.pow(dth(th), 3.2);
    // a torn shell has lost a corner of its jaw
    const bot = (th: number) => 0.025 + (te - 0.07) * Math.pow(dth(th), 3.2) + (c.torn ? 0.2 * near(th, FRONT - 0.62, 0.5) * (0.8 + 0.2 * Math.sin(th * 31)) : 0);
    // a hard shell: it stands off the face in one smooth curve
    const off: Gap = (th, t) => Math.max(0.0085 * hs + 1.05 * nose(th, t) + 0.006 * hs * near(th, FRONT, 1.0) * (1 - smoothstep(tn, tn + 0.2, t)), overHair(c, t, th) * 1.25 + 0.004 * hs);
    const eyeAt = 0.4;
    const H2 = holes(te, [
      { at: FRONT - eyeAt, w: 0.2, up: 0.042, down: 0.036 },
      { at: FRONT + eyeAt, w: 0.2, up: 0.042, down: 0.036 },
    ]);
    c.loft('main', 'head', { from: bot, to: H2.bottom, theta: arc, steps: 12, cols: 44, lipStart: 0.005, offset: (_k, th, t) => off(th, t) });
    c.loft('main', 'head', { from: H2.top, to: top, theta: arc, steps: 9, cols: 44, lipEnd: 0.005, offset: (_k, th, t) => off(th, t) });
    // vent holes, drilled in rows
    const dots: [number, number][] = [
      [0.66, 0], [0.61, 0.2], [0.61, -0.2], [0.56, 0],
      [0.36, 0.5], [0.36, -0.5], [0.29, 0.38], [0.29, -0.38], [0.29, 0.62], [0.29, -0.62],
      [0.215, 0.26], [0.215, -0.26], [0.215, 0.5], [0.215, -0.5], [0.14, 0.14], [0.14, -0.14], [0.14, 0.38], [0.14, -0.38], [0.215, 0],
    ];
    for (const [t, a] of dots) {
      const th = FRONT + a;
      if (t < bot(th) + 0.03) continue;
      const o = onHead(c, t, th, 0);
      ball(c.m('holes'), stand(o.p.addScaledVector(o.n, off(th, t) + 0.0002), o.n, [0.0042 * hs, 0.0012 * hs, 0.0042 * hs], Y), hd, { rows: 2, cols: 8 });
    }
    // straps: one over the crown, one each side, on snaps
    const e = head.m('ears');
    crownStrap(c, 'strap', tTop - 0.03, e + 0.14, 0.0075, 0.0028);
    for (const sgn of [1, -1]) {
      // a ragged mask hangs on with one side strap gone
      if (!(c.ragged && sgn > 0)) headStrap(c, 'strap', [[te + 0.03, sideTh(sgn, 60)], [e + 0.12, sideTh(sgn, 92)], [e + 0.13, sideTh(sgn, 135)], [e + 0.12, sideTh(sgn, 180)]], 0.0075, 0.0028);
      const th = sideTh(sgn, 55);
      const o = onHead(c, te + 0.03, th, 0);
      B.stud(c.m('snap'), o.p.addScaledVector(o.n, off(th, te + 0.03) + 0.0008), o.n, 0.0058 * hs, hd);
    }
    const o = onHead(c, tTop - 0.05, FRONT, 0);
    B.stud(c.m('snap'), o.p.addScaledVector(o.n, off(FRONT, tTop - 0.05) + 0.0008), o.n, 0.0058 * hs, hd);
    if (c.ragged) {
      crack(c, 'holes', FRONT + 0.3, 0.52, tTop - 0.02, off(FRONT + 0.3, 0.62) + 0.0004, 70);
      crack(c, 'holes', FRONT - 0.55, 0.16, 0.34, off(FRONT - 0.55, 0.25) + 0.0004, 80);
    }
  },
});

// ---- shoulders --------------------------------------------------------------------

/** How far out the covering of the upper arm reaches, whatever the top is. */
export const upperArmGap = (c: Ctx): number => Math.max(armGap(c), c.has('top', 'sleeved') ? topLayer(c) + 0.004 : 0);

export const shoulderMix = (side: Side): Skin => {
  const pre = side === 'L' ? 'Left' : 'Right';
  return mixSkin([(pre + 'Deltoid') as BoneName, 0.6], [(pre + 'Shoulder') as BoneName, 0.4]);
};

registerPart({
  id: 'pads',
  slot: 'shoulders',
  ...filed('modern'),
  label: 'Shoulder pads',
  channels: {
    main: { label: 'Shells', color: '#d9d6cd', kind: 'plastic' },
    pad: { label: 'Padding', color: '#2b2d31' },
    strap: { label: 'Straps & laces', color: '#1b1c1f' },
    rivet: { label: 'Rivets', color: '#9c9ea0', kind: 'metal' },
  },
  build(c) {
    const d = c.d;
    const arm = c.t.armL;
    const torso = c.t.torso;
    const A = upperArmGap(c) + 0.01;
    const r = arm.ring(arm.m('shoulder')).r[2];
    const R = r + A + 0.012;
    const ease = topEase(c);
    const G = topGap(c) + 0.006;
    // padded yoke over both shoulders, hard plates on the breast and the back
    c.loft('pad', 'torso', { from: torso.tOf(d.shoulderY - 0.06), to: torso.tOf(d.shoulderY + 0.042), steps: 7, cols: 32, lipEnd: 0.005, offset: (k, th, t) => G - 0.001 + ease(th, t) + 0.003 * Math.sin(Math.PI * k) });
    const t0 = torso.tOf(d.chestY - 0.035);
    const t1 = torso.tOf(d.shoulderY - 0.012);
    for (const mid of [FRONT, BACK]) {
      const w = mid === FRONT ? 0.8 : 0.9;
      c.loft('pad', 'torso', { from: t0 - 0.012, to: t1, theta: [mid - w - 0.1, mid + w + 0.1], steps: 8, cols: 14, lipStart: 0.005, offset: (_k, th, t) => G + ease(th, t) });
      c.loft('main', 'torso', { from: t0, to: t1 - 0.004, theta: [mid - w, mid + w], steps: 8, cols: 14, lipStart: 0.006, lipEnd: 0.006, offset: (k, th, t) => G + 0.0045 + ease(th, t) + 0.004 * Math.sin(Math.PI * k) });
    }
    // laced down the breastbone (the laces of an old set have gone)
    const yA = d.chestY - 0.02;
    const yB = d.shoulderY - 0.035;
    const chest = c.rigid('Chest');
    sweep(c.m('pad'), spread(yA, yB, 6).map((y) => onTorso(c, FRONT, y, G + 0.008).p), (): [number, number] => [0.0045, 0.002], chest, { cols: 4, up: X, caps: true });
    if (!c.ragged)
      for (const [i, y] of spread(yA + 0.02, yB - 0.015, 4).entries()) {
        const p = onTorso(c, FRONT, y, G + 0.0105).p;
        const s = i % 2 ? 1 : -1;
        sweep(c.m('strap'), [p.clone().add(new Vector3(-0.016, s * 0.008, 0)), p.clone().add(new Vector3(0.016, -s * 0.008, 0))], 0.0018, chest, { cols: 4, caps: true });
      }
    for (const mid of [FRONT, BACK]) for (const s of [-1, 1]) for (const y of [yA + 0.005, yB - 0.01]) {
      const o = onTorso(c, mid + s * 0.62, y, G + 0.0105);
      B.stud(c.m('rivet'), o.p, o.n, 0.0048, chest);
    }
    c.sides((side, sgn) => {
      const mix = shoulderMix(side);
      const tube = c.tube('arm', side);
      // a torn set has lost the right cup: only its padding is left
      const lost = c.torn && sgn < 0;
      const dome = (q: Vector3) => {
        if (q.y < 0) q.y *= 0.3;
      };
      const at = (k: number, drop: number) => xf([sgn * (d.shX + 0.014), d.shoulderY + 0.016 - drop, 0], [0, 0, -sgn * 0.38], [R * 1.22 * k, R * 0.92 * k, R * 1.3 * k]);
      ball(c.m('pad'), at(1, 0.012), mix, { rows: 8, cols: 14, warp: dome });
      if (!lost) {
        ball(c.m('main'), at(1.06, 0), mix, { rows: 8, cols: 16, warp: dome });
        // a ridge over the top of the cup
        const m = at(1.075, 0);
        sweep(c.m('main'), spread(-1.15, 1.15, 9).map((a) => new Vector3(0, Math.cos(a), Math.sin(a)).applyMatrix4(m)), (): [number, number] => [0.011, 0.004], mix, { cols: 6, up: X, caps: true });
      }
      // a flap down the upper arm, on an elastic strap
      const f0 = arm.m('shoulder', 0.05);
      const f1 = arm.m('shoulder', 0.135);
      const arc: [number, number] = [-8 * DEG, 188 * DEG];
      c.loft('pad', tube, { from: f0, to: f1 + 0.012, theta: [arc[0] - 0.12, arc[1] + 0.12], steps: 4, cols: 12, lipEnd: 0.005, offset: A });
      c.loft('main', tube, { from: f0, to: f1, theta: arc, steps: 4, cols: 12, lipStart: 0.006, lipEnd: 0.006, offset: (k) => A + 0.004 + 0.005 * Math.sin(Math.PI * k) });
      strap(c, 'strap', tube, arm.m('shoulder', 0.1), arm.m('shoulder', 0.12), A - 0.0035, 0.003);
      rivets(c, 'rivet', tube, arm.m('shoulder', 0.11), [20 * DEG, 160 * DEG], A + 0.0092, 0.0045);
    });
  },
});

registerPart({
  id: 'tire',
  slot: 'shoulders',
  ...filed('modern'),
  label: 'Tyre pauldron',
  channels: {
    main: { label: 'Tyre', color: '#27282b', kind: 'rubber' },
    tread: { label: 'Tread', color: '#1a1b1d', kind: 'rubber' },
    strap: { label: 'Belts', color: '#5c4129', kind: 'leather' },
    metal: { label: 'Buckles & bolts', color: '#a8a493', kind: 'metal' },
  },
  build(c) {
    const d = c.d;
    const arm = c.t.armL;
    const mix = shoulderMix('L');
    const A = upperArmGap(c);
    const r = arm.ring(arm.m('shoulder')).r[2];
    const Rr = r + A + 0.046;
    // a length of tyre arched over the left shoulder, tread outward, sloping down the arm
    const tilt = 0.5;
    const C = new Vector3(d.shX + 0.012, d.shoulderY - 0.03, 0);
    const L = new Vector3(Math.cos(tilt), -Math.sin(tilt), 0);
    const U = new Vector3(Math.sin(tilt), Math.cos(tilt), 0);
    const radial = (phi: number) => U.clone().multiplyScalar(Math.cos(phi)).addScaledVector(Z, Math.sin(phi));
    const at = (phi: number, x: number, dr: number) => C.clone().addScaledVector(L, x).addScaledVector(radial(phi), Rr + dr);
    const front = 76 * DEG;
    // a torn one has been cut short behind
    const back = (c.torn ? 48 : 76) * DEG;
    const w = 0.06;
    const wall = 0.042;
    const sect: [number, number][] = [[-w + 0.012, -wall], [-w, -0.014], [-w + 0.012, 0], [w - 0.012, 0], [w, -0.014], [w - 0.012, -wall], [w - 0.022, -wall], [w - 0.014, -0.014], [-w + 0.014, -0.014], [-w + 0.022, -wall]];
    const rows = 16;
    const hint = new Vector3();
    sheet(
      c.m('main'),
      rows,
      sect.length,
      (u, v, out) => {
        const j = Math.round(u * sect.length) % sect.length;
        const i = Math.round(v * rows);
        // the two end rows close the cut faces
        const k = i === 0 || i === rows ? 0 : 1;
        const phi = lerp(front, -back, clamp((i - 1) / (rows - 2), 0, 1));
        const [x, dr] = sect[j];
        out.copy(at(phi, x * (k ? 1 : 0.5), k ? dr : -wall * 0.3));
        hint.copy(L).multiplyScalar(x * 2).addScaledVector(radial(phi), dr + wall * 0.45);
      },
      () => mix,
      () => hint,
      true,
    );
    // chevron tread blocks, some of them long gone
    const n = Math.round((front + back) / (12.5 * DEG));
    for (let i = 0; i < n; i++) {
      const phi = lerp(front - 0.09, -back + 0.09, i / (n - 1));
      const rad = radial(phi);
      const tan = U.clone().multiplyScalar(-Math.sin(phi)).addScaledVector(Z, Math.cos(phi));
      for (const s of [1, -1]) {
        if (c.rand(i * 2 + (s > 0 ? 0 : 1)) < (c.torn ? 0.4 : c.ragged ? 0.22 : 0)) continue;
        const m = new Matrix4().makeBasis(L, rad, tan).multiply(new Matrix4().makeRotationY(s * 0.42)).setPosition(at(phi, s * 0.026, 0.0026));
        box(c.m('tread'), m, [0.046, 0.009, 0.016], mix);
      }
    }
    for (const s of [1, -1]) sweep(c.m('tread'), spread(front, -back, 14).map((phi) => at(phi, s * (w - 0.016), -wall + 0.002)), 0.0052, mix, { cols: 5, caps: true });
    // one belt across the chest and under the right arm, one round the upper arm
    const sl = sling(c, { hi: d.shoulderY + 0.02, lo: d.chestY - 0.03, top: 8 * DEG });
    slingStrap(c, 'strap', sl, 0.016);
    const b = sl(FRONT + 8 * DEG, 0.004);
    B.buckle(c.m('metal'), b.p, b.n, sl(FRONT + 4 * DEG).p.sub(sl(FRONT + 12 * DEG).p).normalize(), 0.012, 0.02, c.rigid('Chest'), 0.002);
    const ta = arm.m('shoulder', 0.105);
    strap(c, 'strap', arm, ta - 0.014, ta + 0.014, A, 0.004);
    const bb = on(arm, ta, 60 * DEG, A + 0.0055);
    B.buckle(c.m('metal'), bb.p, bb.n, Z, 0.01, 0.016, skinAt(arm, ta), 0.0018);
    // bolted to the belts through the side wall
    for (const phi of [42 * DEG, -32 * DEG]) {
      const p = at(phi, w - 0.004, -wall * 0.6);
      B.stud(c.m('metal'), p, L, 0.0058, mix);
      const q = on(arm, ta, phi > 0 ? 25 * DEG : 150 * DEG, A + 0.003);
      sweep(c.m('strap'), [p.clone().addScaledVector(L, -0.002), p.clone().lerp(q.p, 0.5).addScaledVector(L, 0.006), q.p], (): [number, number] => [0.002, 0.009], (_q, f) => (f < 0.5 ? mix : skinAt(arm, ta)), { cols: 6, up: L, caps: true });
    }
  },
});

// ---- hip --------------------------------------------------------------------------

interface Hip {
  /** A point on whatever goes round the hips: the belt if one is worn, else the waistband. */
  at: (theta: number, lift?: number, dy?: number) => Pt;
  belted: boolean;
}
function hipLine(c: Ctx): Hip {
  const torso = c.t.torso;
  const gap = waistGap(c);
  const belted = c.has('belt');
  const y = c.d.hipY + 0.07;
  const extra = belted ? 0.0068 : 0.0012;
  return {
    belted,
    at: (th, lift = 0, dy = 0) => {
      const t = torso.tOf(y + dy);
      return on(torso, t, th, gap(th, t) + extra + lift);
    },
  };
}
/** One set of weights for a whole thing hung at the hip, so it stays stiff. */
const hung = (c: Ctx, p: Vector3): Skin => hipSkin(c, p).slice() as Skin;
/** What it hangs from: a loop round the belt, or a spring clip hooked over the waistband. */
function hanger(c: Ctx, channel: string, h: Hip, th: number, w: number, sk: Skin): void {
  plate(c.m(channel), h.at(th, 0, h.belted ? 0 : 0.006), Y, w, h.belted ? 0.056 : 0.034, 0.003, sk);
}
/** Local axes at a point on the hip: x across, y up, z out. */
const local = (a: Pt, lift = 0) => {
  const m = frame(a, Y, lift);
  return { m, P: (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m), dir: (x: number, y: number, z: number) => new Vector3(x, y, z).transformDirection(m) };
};
/**
 * Which way a thing that hangs at the hip faces as a carry point has it (`z`): forward along the hip. The hand of
 * that side then lies on its outer face with the thumb to the front, as an arm that hangs brings it, and the thing
 * tips forward into the hand as it comes away.
 */
const ahead = (L: ReturnType<typeof local>): Vector3 => {
  const x = L.dir(1, 0, 0);
  return x.z > 0 ? x : x.negate();
};

registerPart({
  id: 'holster',
  slot: 'hip',
  ...filed('modern'),
  label: 'Hip holster',
  keeps: { hipR: 'pistol' },
  channels: {
    main: { label: 'Holster', color: '#2c2723', kind: 'leather' },
    gun: { label: 'Pistol', color: '#565a61', kind: 'metal' },
    grip: { label: 'Grip', color: '#6e4a2c', kind: 'plastic' },
    snap: { label: 'Snap & rivets', color: '#b5ad98', kind: 'metal' },
  },
  build(c) {
    const h = hipLine(c);
    const th = 176 * DEG;
    // all of it on the hips, as the pistol's carry point is
    const sk = c.rigid('Hips');
    hanger(c, 'main', h, th, 0.052, sk);
    const a = h.at(th, 0.005, -0.05);
    const L = local(a);
    // which way is forward along the hip
    const f = L.dir(1, 0, 0).z > 0 ? 1 : -1;
    // butt canted forward, muzzle to the rear: `at` is a point so far forward, up the holster and out from the hip
    const up = L.dir(f * 0.24, 1, 0);
    const fwd = L.dir(f, -0.24, 0);
    const at = (u: number, v: number, w: number) => a.p.clone().addScaledVector(fwd, u).addScaledVector(up, v).addScaledVector(a.n, w);
    // the pistol stands in it muzzle down, the end of the slide and the grip clear of the mouth for the hand; lost, once things have got that bad
    const M = c.keep('hipR', { bone: 'Hips', at: at(-0.0475, 0.085, 0.0135), y: fwd, z: up.clone().negate(), pull: [0, 0, -0.13] }, c.torn ? null : (M) => {
      pistol(c, 'gun', 'grip', M, sk);
      // retention strap over the back of the slide
      if (c.ragged || c.alone) return;
      sweep(c.m('main'), [at(0.0145, 0.045, 0.0315), at(0.0145, 0.113, 0.0305), at(0.0145, 0.131, 0.0135), at(0.0145, 0.116, -0.001)], (): [number, number] => [0.008, 0.002], sk, { cols: 6, up: fwd, caps: true });
      B.stud(c.m('snap'), at(0.0145, 0.056, 0.0325), a.n, 0.0048, sk);
    });
    holster(c.m('main'), M, sk);
    for (const v of [0.02, -0.05]) B.stud(c.m('snap'), at(-0.024 - 0.1 * v, v, 0.0295), a.n, 0.0042, sk);
  },
});

registerPart({
  id: 'radio',
  slot: 'hip',
  ...filed('modern scifi wasteland'),
  label: 'Handheld radio',
  keeps: { hipL: 'radio' },
  channels: {
    main: { label: 'Body', color: '#474d55', kind: 'plastic' },
    trim: { label: 'Speaker & keys', color: '#14151a', kind: 'plastic' },
    band: { label: 'Band', color: '#f0a020', kind: 'plastic' },
    antenna: { label: 'Antenna & knobs', color: '#1a1a1c', kind: 'rubber' },
    light: { label: 'Lamp', color: '#ff5a3c', kind: 'glow' },
    clip: { label: 'Clip', color: '#8b8e91', kind: 'metal' },
  },
  build(c) {
    const h = hipLine(c);
    const th = 322 * DEG;
    // the clip stays on the belt; the radio is on the bone what hangs at this hip swings on
    hanger(c, 'clip', h, th, 0.022, hung(c, h.at(th).p));
    const sk = c.rigid('LeftHipGear');
    const a = h.at(th, 0.003, -0.016);
    const L = local(a);
    // a chunky one, to be made out at the belt across a street: a brick of a body, a dark speaker, a band of colour and a thick aerial
    const W = 0.064, H = 0.124, D = 0.036;
    // slid up off its clip by the hand of this side, the palm on its face; taken by its lower half, so that the speaker and the aerial stand out of the fist
    c.keep('hipL', { bone: 'LeftHipGear', at: L.P(0, -0.034, D * 0.5), y: L.dir(0, 1, 0), z: ahead(L), pull: [0, 0.05, 0] }, () => {
      slab(c.m('main'), { p: L.P(0, 0, D * 0.5), n: a.n }, Y, W, H, D * 0.58, sk, { square: 0.86, rows: 6 });
      const face = D * 0.5 + D * 0.58 * 0.86;
      // the speaker: a dark plate with three ribs of the body's colour; under it a band right round, a row of keys, and the lamp
      box(c.m('trim'), frame({ p: L.P(0, 0.027, face - 0.0005), n: a.n }, Y), [0.05, 0.046, 0.003], sk);
      for (const y of [0.04, 0.027, 0.014]) box(c.m('main'), frame({ p: L.P(0, y, face + 0.001), n: a.n }, Y), [0.04, 0.005, 0.003], sk);
      slab(c.m('band'), { p: L.P(0, -0.008, D * 0.5), n: a.n }, Y, W + 0.004, 0.014, D * 0.58 + 0.002, sk, { square: 0.86 });
      for (const x of [-0.016, 0, 0.016]) box(c.m('trim'), frame({ p: L.P(x, -0.034, face), n: a.n }, Y), [0.011, 0.011, 0.003], sk);
      ball(c.m('light'), xf(L.P(0.021, 0.054, face - 0.001).toArray(), [0, 0, 0], 0.005), sk, { rows: 3, cols: 6 });
      // push-to-talk on the side
      box(c.m('trim'), frame({ p: L.P(-W / 2 - 0.0005, 0.014, D * 0.5), n: a.n }, Y), [0.006, 0.036, 0.014], sk);
      // a thick aerial with a knob on its end, and the channel knob beside it; a torn one has snapped off short
      const a0 = L.P(-0.017, H / 2 - 0.002, D * 0.5);
      const len = c.torn ? 0.025 : 0.11;
      const upv = L.dir(-0.06, 1, 0.1);
      sweep(c.m('antenna'), [a0, a0.clone().addScaledVector(upv, len * 0.5), a0.clone().addScaledVector(upv, len)], (f) => 0.0078 - 0.0026 * f, sk, { cols: 6, caps: true });
      if (!c.torn) ball(c.m('antenna'), xf(a0.clone().addScaledVector(upv, len).toArray(), [0, 0, 0], 0.0075), sk, { rows: 4, cols: 8 });
      lathe(c.m('antenna'), [[1, 0], [1, 0.8], [0.8, 1], [0, 1]], stand(L.P(0.017, H / 2 - 0.002, D * 0.5), Y, [0.009, 0.015, 0.009]), sk, { cols: 8 });
      // taped up where the case has split
      if (c.ragged) slab(c.m('clip'), { p: L.P(0, -0.042, D * 0.5), n: a.n }, Y, W + 0.004, 0.018, D * 0.6, sk, { square: 0.88 });
    });
  },
});

registerPart({
  id: 'canteen',
  slot: 'hip',
  ...filed('steam-modern wasteland'),
  label: 'Canteen',
  keeps: { hipR: 'canteen' },
  channels: {
    main: { label: 'Cover', color: '#6d7350' },
    flask: { label: 'Flask', color: '#9da09b', kind: 'metal' },
    cap: { label: 'Cap', color: '#1f201d', kind: 'plastic' },
    strap: { label: 'Straps', color: '#4b5037' },
  },
  build(c) {
    const h = hipLine(c);
    const th = 214 * DEG;
    // its loop and the webbing behind it stay on the belt; the canteen is on the bone what hangs at this hip swings on
    const held = hung(c, h.at(th).p);
    hanger(c, 'strap', h, th, 0.03, held);
    const sk = c.rigid('RightHipGear');
    const a = h.at(th, 0.004, -0.085);
    const L = local(a);
    const Dp = 0.027;
    // lifted out of its strap by the hand of this side, the palm on its face
    c.keep('hipR', { bone: 'RightHipGear', at: L.P(0, 0.004, Dp), y: L.dir(0, 1, 0), z: ahead(L), pull: [0, 0.06, 0] }, () => {
      const body = L.m.clone().multiply(xf([0, 0, Dp], [0, 0, 0], [0.05, 0.062, Dp]));
      const shape = (q: Vector3) => {
        // flat-bottomed, with shoulders; a torn one has taken a dent
        if (q.y < 0) q.y = -Math.pow(-q.y, 1.5) * 0.92;
        q.x *= 1 + 0.12 * Math.max(0, -q.y);
        if (c.torn) q.z -= 0.45 * Math.max(0, q.z) * Math.exp(-((q.x - 0.3) ** 2 + (q.y + 0.2) ** 2) / 0.12);
      };
      // the cover leaves the shoulders of the flask bare
      ball(c.m('flask'), body, sk, { rows: 10, cols: 14, warp: shape });
      ball(c.m('main'), body.clone().multiply(xf([0, -0.05, 0], [0, 0, 0], [1.06, 1, 1.08])), sk, {
        rows: 10,
        cols: 14,
        warp: (q) => {
          shape(q);
          // cut level below the shoulders (lower where the cover has worn away)
          const cut = c.ragged ? 0.18 + 0.2 * Math.sin(q.x * 9) : 0.5;
          if (q.y > cut) q.y = cut;
        },
      });
      // neck, cap and its keeper chain
      lathe(c.m('flask'), [[1.5, 0], [1, 0.4], [1, 1], [0, 1]], stand(L.P(0, 0.056, Dp), Y, [0.011, 0.018, 0.011]), sk, { cols: 10 });
      lathe(c.m('cap'), [[1.2, 0], [1.25, 0.2], [1.25, 0.8], [1.05, 1], [0, 1]], stand(L.P(0, 0.07, Dp), Y, [0.012, 0.014, 0.012]), sk, { cols: 10 });
      sweep(c.m('flask'), [L.P(0.012, 0.078, Dp), L.P(0.03, 0.064, Dp + 0.004), L.P(0.026, 0.046, Dp + 0.016)], 0.0014, sk, { cols: 4 });
    });
    // webbing: up to the belt, and across the front on a snap; with the canteen out it is snapped shut on itself
    sweep(c.m('strap'), [h.at(th, 0.003, -0.01).p, L.P(0, 0.045, 0.004), L.P(0, 0.02, -0.004)], (): [number, number] => [0.002, 0.014], held, { cols: 6, up: L.dir(1, 0, 0), caps: true });
    const round = c.home('hipR') ? Dp * 1.95 : 0.007;
    const band = c.home('hipR') ? sk : held;
    sweep(c.m('strap'), [L.P(-0.05, 0.012, Math.min(Dp * 0.6, round)), L.P(-0.03, 0.014, round), L.P(0.03, 0.014, round), L.P(0.05, 0.012, Math.min(Dp * 0.6, round))], (): [number, number] => [0.011, 0.002], band, { cols: 6, up: Y, caps: true });
    B.stud(c.m('flask'), L.P(0, 0.014, round + Dp * 0.11), a.n, 0.0048, band);
  },
});

registerPart({
  id: 'tools',
  slot: 'hip',
  ...filed('modern scifi wasteland'),
  label: 'Tool pouch, hammer & wrench',
  keeps: { hipR: 'wrench' },
  channels: {
    main: { label: 'Leather', color: '#6c4b2c', kind: 'leather' },
    handle: { label: 'Wood', color: '#b98b4e', kind: 'plastic' },
    steel: { label: 'Steel', color: '#8f9296', kind: 'metal' },
    grip: { label: 'Handles', color: '#c8402e', kind: 'plastic' },
    rivet: { label: 'Rivets', color: '#c9b27a', kind: 'metal' },
  },
  build(c) {
    const h = hipLine(c);
    // an open pouch on the right hip with handles standing out of it
    {
      const th = 122 * DEG;
      const sk = hung(c, h.at(th).p);
      hanger(c, 'main', h, th, 0.07, sk);
      const a = h.at(th, 0.003, -0.062);
      const L = local(a);
      slab(c.m('main'), { p: L.P(0, 0, 0.012), n: a.n }, Y, 0.09, 0.1, 0.022, sk, { square: 0.82, taper: 0.12, rows: 6 });
      slab(c.m('main'), { p: L.P(0, -0.016, 0.03), n: a.n }, Y, 0.07, 0.062, 0.012, sk, { square: 0.82, taper: 0.1 });
      for (const [x, y] of [[-0.038, 0.04], [0.038, 0.04], [-0.03, 0.01], [0.03, 0.01]]) B.stud(c.m('rivet'), L.P(x, y, x * x < 0.001 ? 0.042 : 0.031), a.n, 0.004, sk);
      // screwdriver, pliers, a pencil (fewer as times get harder)
      const zt = 0.014;
      lathe(c.m('grip'), [[0.7, 0], [1, 0.15], [0.85, 0.5], [1, 0.85], [0.6, 1], [0, 1]], stand(L.P(-0.024, 0.05, zt), L.dir(-0.08, 1, 0), [0.0085, 0.046, 0.0085]), sk, { cols: 8 });
      if (!c.ragged) {
        for (const s of [1, -1]) sweep(c.m('grip'), [L.P(0.012 + s * 0.004, 0.045, zt), L.P(0.012 + s * 0.007, 0.075, zt), L.P(0.012 + s * 0.012, 0.1, zt)], 0.0042, sk, { cols: 5, caps: true });
        sweep(c.m('steel'), [L.P(0.012, 0.044, zt), L.P(0.012, 0.056, zt)], 0.0055, sk, { cols: 5, caps: true });
      }
      if (!c.torn) sweep(c.m('handle'), [L.P(0.034, 0.04, zt + 0.006), L.P(0.036, 0.085, zt + 0.006)], (f) => (f > 0.86 ? 0.0012 : 0.0032), sk, { cols: 5, caps: true });
    }
    // a hammer hung in a steel loop behind it (a torn rig has lost the hammer)
    {
      const th = 197 * DEG;
      const sk = hung(c, h.at(th).p);
      hanger(c, 'main', h, th, 0.04, sk);
      const a = h.at(th, 0.003, -0.04);
      const L = local(a);
      slab(c.m('main'), { p: L.P(0, 0.005, 0.003), n: a.n }, Y, 0.044, 0.05, 0.006, sk, { square: 0.85 });
      const ring: Vector3[] = [];
      for (let i = 0; i < 10; i++) ring.push(L.P(Math.cos((i / 10) * TAU) * 0.021, -0.018, 0.02 + Math.sin((i / 10) * TAU) * 0.017));
      sweep(c.m('steel'), ring, 0.0026, sk, { closed: true, cols: 5 });
      if (!c.torn) {
        // it hangs plumb from the ring: the slope of the hip under the belt, carried down its handle, had it stand off sideways
        const side = new Vector3(a.n.x, 0, a.n.z).normalize();
        const H = local({ p: L.P(0, 0, 0.02), n: side });
        sweep(c.m('handle'), [H.P(0, 0.004, 0), H.P(0.004, -0.1, 0), H.P(0.01, -0.22, -0.004)], (f): [number, number] => [0.009 + 0.003 * f, 0.0075 + 0.002 * f], sk, { cols: 8, up: H.dir(1, 0, 0), caps: true });
        box(c.m('steel'), frame({ p: H.P(0, 0.02, 0), n: side }, Y), [0.03, 0.03, 0.028], sk);
        box(c.m('steel'), frame({ p: H.P(0.034, 0.02, 0), n: side }, Y), [0.04, 0.024, 0.024], sk);
        // the claw
        sweep(c.m('steel'), [H.P(-0.012, 0.022, 0), H.P(-0.034, 0.02, 0), H.P(-0.05, 0.008, 0)], (f): [number, number] => [0.011 - 0.006 * f, 0.009 - 0.005 * f], sk, { cols: 6, up: H.dir(0, 0, 1), caps: true });
      }
    }
    // and a wrench in a ring further back, which `BeltTake` lifts off for `Repair`
    wrenchLoop(c, h, 234 * DEG, { loop: 'main', stud: 'rivet', ring: 'steel', wrench: 'steel' });
  },
});

registerPart({
  id: 'flashlight',
  slot: 'hip',
  ...filed('modern scifi wasteland'),
  label: 'Flashlight',
  keeps: { hipL: 'flashlight' },
  channels: {
    main: { label: 'Barrel', color: '#23252b', kind: 'metal' },
    grip: { label: 'Grip & switch', color: '#3b3e46', kind: 'rubber' },
    lens: { label: 'Lens', color: '#ffe9a8', kind: 'glow' },
    holder: { label: 'Holder', color: '#2c2723', kind: 'leather' },
    ring: { label: 'Ring', color: '#a9aba8', kind: 'metal' },
  },
  build(c) {
    const h = hipLine(c);
    const th = 338 * DEG;
    // the holder stays on the belt; the torch is on the bone what hangs at this hip swings on
    const held = hung(c, h.at(th).p);
    hanger(c, 'holder', h, th, 0.034, held);
    const sk = c.rigid('LeftHipGear');
    const a = h.at(th, 0.003, -0.036);
    const L = local(a);
    const out = 0.024;
    // a leather tab with a spring ring, open to the outside: the torch hangs in it by its head and is pulled out sideways
    slab(c.m('holder'), { p: L.P(0, 0.006, 0.003), n: a.n }, Y, 0.036, 0.05, 0.006, held, { square: 0.85 });
    const ring: Vector3[] = [];
    for (let i = 0; i <= 10; i++) ring.push(L.P(Math.cos((0.36 + (i / 10) * 0.78) * TAU) * 0.0185, -0.012, out + Math.sin((0.36 + (i / 10) * 0.78) * TAU) * 0.0185));
    sweep(c.m('ring'), ring, 0.0026, held, { cols: 5, caps: true });
    const axis = L.dir(0.05, 1, 0);
    const top = L.P(0, 0.04, out);
    // taken by its grip, under the ring, the palm on it from outside; out of the ring away from the hip, and a little up
    const z = ahead(L);
    const off = new Vector3().crossVectors(axis, z).dot(a.n) > 0 ? 1 : -1;
    c.keep('hipL', { bone: 'LeftHipGear', at: top.clone().addScaledVector(axis, -0.148), y: axis, z, pull: [0.045 * off, 0.012, 0] }, () => {
      const m = (len: number, r: number, y: number) => stand(top.clone().addScaledVector(axis, y), axis, [r, len, r]);
      lathe(c.m('main'), [[0, 0], [0.92, 0], [1, 0.08], [1, 1]], m(0.2, 0.0135, -0.24), sk, { cols: 10 });
      lathe(c.m('grip'), [[1.08, 0], [1.1, 0.1], [1.1, 0.9], [1.08, 1]], m(0.085, 0.0135, -0.19), sk, { cols: 10 });
      lathe(c.m('main'), [[0.62, 0], [0.7, 0.2], [1, 0.6], [1, 0.95], [0.9, 1], [0.84, 1]], m(0.05, 0.0225, -0.05), sk, { cols: 12 });
      // a torn one has a dead lamp behind broken glass
      ball(c.m(c.torn ? 'grip' : 'lens'), m(0.004, 0.0195, -0.004), sk, { rows: 3, cols: 12 });
      ball(c.m('grip'), stand(top.clone().addScaledVector(axis, -0.075).addScaledVector(L.dir(0, 0, 1), 0.0135), L.dir(0, 0, 1), [0.005, 0.003, 0.007]), sk, { rows: 3, cols: 6 });
      // taped where the barrel has split
      if (c.ragged) lathe(c.m('ring'), [[1.12, 0], [1.14, 0.5], [1.12, 1]], m(0.022, 0.0135, -0.225), sk, { cols: 10 });
    });
  },
});

registerPart({
  id: 'fannypack',
  slot: 'hip',
  ...filed('modern wasteland'),
  keeps: { pouchL: ITEM },
  label: 'Belt bag',
  channels: {
    main: { label: 'Bag', color: '#2c6f6a' },
    trim: { label: 'Pocket', color: '#e0a13a' },
    strap: { label: 'Strap', color: '#1f2022' },
    zip: { label: 'Zips & buckle', color: '#c9c9c1', kind: 'metal' },
  },
  build(c) {
    const d = c.d;
    const mid = FRONT - 0.42;
    const at = belt(c, 'strap', { y: d.hipY + 0.088, width: 0.027, drop: 0.036, dropAt: mid, thick: 0.0036, extra: c.has('belt') ? 0.0075 : 0.0012 });
    const a = at(mid, 0, -0.016);
    const sk = hung(c, a.p);
    const L = local(a);
    const Dp = 0.026;
    const front = Dp * (0.55 + 1 / 0.72);
    // the bag wraps a little way round the hip
    const bend = (x: number) => Dp * 0.42 * (x / 0.086) ** 2;
    const wrap = (q: Vector3) => {
      q.z -= 0.42 * q.x * q.x;
      if (q.y < 0) q.x *= 1 - 0.1 * q.y * q.y;
    };
    ball(c.m('main'), L.m.clone().multiply(xf([0, 0, Dp * 0.55], [0, 0, 0], [0.086, 0.046, Dp])), sk, { rows: 8, cols: 16, warp: (q) => (q.multiplyScalar(1 / Math.max(Math.abs(q.x) * 0.9, Math.abs(q.y), 0.72, Math.hypot(q.x, q.y) * 0.86)), wrap(q)) });
    // a front pocket (ripped off a torn one)
    if (!c.torn) ball(c.m('trim'), L.m.clone().multiply(xf([0, -0.01, front - 0.004], [0, 0, 0], [0.05, 0.024, 0.011])), sk, { rows: 6, cols: 12, warp: (q) => (q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), 0.75)), void (q.z -= 0.18 * q.x * q.x)) });
    // zips: one along the top of the bag, one on the pocket
    const zipAt = (x: number) => L.P(x, 0.027, front - bend(x) + 0.0008);
    beltPouch(c, { p: L.P(0, 0, 0), n: a.n }, 0.09, Dp * 2, { deep: 0.01 });
    sweep(c.m('zip'), spread(-0.056, 0.056, 9).map(zipAt), 0.0022, sk, { cols: 4, caps: true });
    const pull = zipAt(c.ragged ? -0.02 : 0.05);
    box(c.m('zip'), frame({ p: pull.clone().addScaledVector(L.dir(0, -0.97, 0.243), 0.00825), n: a.n }, Y), [0.006, 0.016, 0.003], sk);
    if (!c.torn) sweep(c.m('zip'), spread(-0.036, 0.036, 5).map((x) => L.P(x, 0.002, front + 0.0105 - 1.6 * x * x)), 0.0018, sk, { cols: 4, caps: true });
    // side-release buckle where the strap meets the bag
    const bk = at(mid + 0.62, 0.002);
    plate(c.m('zip'), bk, Y, 0.03, 0.03, 0.005, hung(c, bk.p));
    const adj = at(mid - 0.62, 0.002);
    plate(c.m('zip'), adj, Y, 0.012, 0.032, 0.004, hung(c, adj.p));
  },
});

registerPart({
  id: 'keys',
  slot: 'hip',
  ...filed('modern scifi wasteland'),
  label: 'Keys on a chain',
  keeps: { hipL: 'keys' },
  channels: {
    metal: { label: 'Clip & ring', color: '#b9bcc0', kind: 'metal' },
    keys: { label: 'Keys', color: '#c9a44a', kind: 'metal' },
    fob: { label: 'Fob', color: '#c8402e', kind: 'plastic' },
    chain: { label: 'Chain', color: '#8d9094', kind: 'metal' },
    tab: { label: 'Belt loop', color: '#3b2b1f', kind: 'leather' },
  },
  build(c) {
    const h = hipLine(c);
    const th = 50 * DEG;
    // the loop, its snap hook and the chain stay on the belt; the bunch is on the bone what hangs at this hip swings on
    const held = hung(c, h.at(th).p);
    hanger(c, 'tab', h, th, 0.018, held);
    const sk = c.rigid('LeftHipGear');
    const a = h.at(th, 0.004, -0.03);
    const L = local(a);
    const hook: Vector3[] = [];
    for (let i = 0; i < 10; i++) hook.push(L.P(Math.cos((i / 10) * TAU) * 0.0095, 0.006 + Math.sin((i / 10) * TAU) * 0.024, 0.004));
    sweep(c.m('metal'), hook, 0.0022, held, { closed: true, cols: 5 });
    // the bunch is the library's ring of keys (`props.ts`) with a fob on it, flat to the hip: taken by the ring in the
    // fist, the palm on it from outside, and off the hook upward and away from the hip
    const up = L.dir(0, 1, 0), z = ahead(L);
    const off = new Vector3().crossVectors(up, z).dot(a.n) > 0 ? 1 : -1;
    c.keep('hipL', { bone: 'LeftHipGear', at: L.P(0, -0.016, 0.009), y: up, z, pull: [0.03 * off, 0.03, 0] }, (m) => {
      const flat = m.clone().multiply(new Matrix4().makeRotationY(off * 90 * DEG));
      drawProp('keys', flat, sk, (ch) => c.m(ch === 'ring' ? 'metal' : 'keys'), { worn: c.ragged ? 2 : 1 });
      const dir = new Vector3(Math.sin(0.9), -Math.cos(0.9), 0).transformDirection(flat), n = new Vector3(0, 0, 1).transformDirection(flat);
      const from = new Vector3(Math.sin(0.9) * 0.017, -0.017 - Math.cos(0.9) * 0.017, 0.006).applyMatrix4(flat);
      slab(c.m('fob'), { p: from.addScaledVector(dir, 0.02), n }, dir, 0.017, 0.032, 0.005, sk, { square: 0.8 });
    });
    // a chain swagged back from the hook to the hip pocket; a torn one has broken and hangs
    const pts: Vector3[] = [];
    const sks: Skin[] = [];
    const n = 12;
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const q = c.torn ? L.P(-0.012 + 0.004 * Math.sin(f * 5), 0.012 - 0.12 * f, 0.004) : h.at(th - f * 100 * DEG, 0.005, -0.02 - 0.085 * Math.sin(Math.PI * f) + 0.012 * f).p;
      pts.push(q);
      sks.push(c.torn ? held : hung(c, q));
    }
    sweep(c.m('chain'), pts, 0.0024, (_q, f) => sks[Math.round(f * n)], { cols: 5, caps: true });
  },
});

/**
 * A wrench hung by its jaw in a steel ring on a leather frog at `th` on the right hip: the library's wrench (`props.ts`),
 * kept at `hipR`, each piece in the channel `ch` names. Behind the hip (222°) is where a swinging arm passes clear of it.
 */
export function wrenchLoop(c: Ctx, h: Hip, th: number, ch: { loop: string; stud: string; ring: string; wrench: string }): void {
  // the loop stays on the belt; the wrench is on the bone what hangs at this hip swings on
  const held = hung(c, h.at(th).p);
  hanger(c, ch.loop, h, th, 0.04, held);
  const sk = c.rigid('RightHipGear');
  const a = h.at(th, 0.003, -0.04);
  const L = local(a);
  const out = 0.03;
  // a leather frog with a steel ring standing out of it, open to the outside: the wrench hangs in it by its jaw,
  // edge on to the hip, and comes out sideways
  slab(c.m(ch.loop), { p: L.P(0, 0.004, 0.003), n: a.n }, Y, 0.044, 0.056, 0.006, held, { square: 0.85 });
  for (const x of [-0.014, 0.014]) B.stud(c.m(ch.stud), L.P(x, 0.02, 0.0085), a.n, 0.004, held);
  const ring: Vector3[] = [];
  for (let i = 0; i <= 10; i++) ring.push(L.P(Math.cos((0.31 + (i / 10) * 0.88) * TAU) * 0.012, -0.008, out + Math.sin((0.31 + (i / 10) * 0.88) * TAU) * 0.017));
  sweep(c.m(ch.ring), ring, 0.0026, held, { cols: 5, caps: true });
  // the library's wrench (`props.ts`), as a fist has it, the palm on its outer edge, so that it is in the hand as `Repair`
  // turns it; taken close under its head (`choke` up the shaft from where a prop is held), which is as low as a short arm gets
  const choke = 0.055;
  // it hangs plumb, but for what the hip under it pushes it out: the slope of the hip at the belt, carried down the
  // whole length of a wrench, had it stand off like a tail and into the hand that swings by
  const top = L.P(0, -0.008, out), side = new Vector3(a.n.x, 0, a.n.z).normalize();
  let lean = 0;
  for (const dy of [-0.07, -0.1, -0.13]) {
    const q = h.at(th, 0, dy).p;
    if (top.y - q.y > 0.02) lean = Math.max(lean, Math.atan2(q.sub(top).dot(side) + 0.012, top.y - q.y));
  }
  const up = new Vector3(0, Math.cos(lean), 0).addScaledVector(side, -Math.sin(lean));
  const z = ahead(L);
  z.addScaledVector(up, -z.dot(up)).normalize();
  const off = new Vector3().crossVectors(up, z).dot(a.n) > 0 ? 1 : -1;
  c.keep('hipR', { bone: 'RightHipGear', at: top.clone().addScaledVector(up, choke - 0.147), y: up, z, pull: [0.045 * off, 0.012, 0] }, (m) =>
    drawProp('wrench', m.clone().multiply(new Matrix4().makeTranslation(0, -choke, 0)), sk, () => c.m(ch.wrench), { hand: c.d.handLen / (0.172 * 1.27) }));
}

registerPart({
  id: 'wrench',
  slot: 'hip',
  ...filed('modern scifi wasteland'),
  label: 'Wrench in a belt loop',
  keeps: { hipR: 'wrench' },
  channels: {
    main: { label: 'Wrench', color: '#9aa3ad', kind: 'metal' },
    loop: { label: 'Loop', color: '#6c4b2c', kind: 'leather' },
    ring: { label: 'Ring & rivets', color: '#c9b27a', kind: 'metal' },
  },
  build(c) {
    wrenchLoop(c, hipLine(c), 222 * DEG, { loop: 'loop', stud: 'ring', ring: 'ring', wrench: 'main' });
  },
});

// ---- back -------------------------------------------------------------------------

const spow = (x: number, p: number): number => Math.sign(x) * Math.pow(Math.abs(x), p);

registerPart({
  id: 'rifle',
  slot: 'back',
  ...filed('modern'),
  label: 'Slung rifle',
  channels: {
    main: { label: 'Receiver & barrel', color: '#2f3134', kind: 'metal' },
    furniture: { label: 'Stock & handguard', color: '#5a5f47', kind: 'plastic' },
    mag: { label: 'Magazine & butt pad', color: '#1c1d1f', kind: 'rubber' },
    strap: { label: 'Sling', color: '#3b3d33' },
    metal: { label: 'Sling buckle', color: '#8f9296', kind: 'metal' },
  },
  build(c) {
    baldric(c, 'strap', 'metal', 0.013);
    const chest = c.rigid('Chest');
    // muzzle up over the right shoulder; local +x is the top of the weapon
    const M = slung(c, 0.03, 0.03, 34 * DEG, 0);
    const part = (ch: string, x: number, y: number, size: [number, number, number], rot = 0, z = 0) => box(c.m(ch), M.clone().multiply(xf([x, y, z], [0, 0, rot])), size, chest);
    part('furniture', -0.014, -0.33, [0.052, 0.2, 0.026], 0.07);
    part('mag', -0.024, -0.436, [0.074, 0.02, 0.03], 0.07);
    part('main', 0, -0.13, [0.052, 0.22, 0.032]);
    part('main', 0.034, -0.1, [0.014, 0.16, 0.02]);
    part('main', 0.05, -0.165, [0.022, 0.02, 0.012]);
    part('furniture', 0.002, 0.1, [0.044, 0.24, 0.036]);
    cyl(c.m('main'), M.clone().multiply(xf([0.004, 0.31, 0])), 0.008, 0.008, 0.2, chest, 8);
    cyl(c.m('main'), M.clone().multiply(xf([0.004, 0.405, 0])), 0.012, 0.012, 0.05, chest, 8);
    part('main', 0.03, 0.275, [0.034, 0.012, 0.012]);
    part('furniture', -0.052, -0.2, [0.07, 0.03, 0.024], 0.36);
    // a torn one has lost its magazine; a ragged one is held together with tape
    if (!c.torn) part('mag', -0.066, -0.06, [0.1, 0.04, 0.022], -0.2);
    if (c.ragged) {
      part('strap', 0.002, 0.03, [0.05, 0.03, 0.04]);
      part('strap', -0.014, -0.28, [0.058, 0.03, 0.03], 0.07);
    }
  },
});

registerPart({
  id: 'messenger',
  slot: 'back',
  ...filed('modern scifi wasteland'),
  keeps: { sideL: ITEM },
  label: 'Messenger bag',
  channels: {
    main: { label: 'Bag', color: '#3b4b5c' },
    flap: { label: 'Flap', color: '#2b3846' },
    strap: { label: 'Strap', color: '#1f2022' },
    trim: { label: 'Reflective stripe', color: '#d9e14a' },
    metal: { label: 'Buckles', color: '#9da0a4', kind: 'metal' },
  },
  build(c) {
    baldric(c, 'strap', 'metal', 0.019);
    const d = c.d;
    const gap = topGap(c) + (c.has('cape') ? 0.03 : 0.006);
    // rides on the left hip, round towards the back
    const a = onTorso(c, 322 * DEG, d.spineY - 0.03, gap);
    const sk = torsoSkin(c)(a.p).slice() as Skin;
    const L = local(a);
    const hw = 0.145;
    const hh = 0.1;
    const dp = 0.04;
    const shape = (q: Vector3) => {
      q.set(spow(q.x, 0.5), spow(q.y, 0.55), spow(q.z, 0.7));
      q.z -= 0.3 * q.x * q.x;
    };
    ball(c.m('main'), L.m.clone().multiply(xf([0, 0, dp], [0, 0, 0], [hw, hh, dp])), sk, { rows: 10, cols: 18, warp: shape });
    // the flap comes over the top and most of the way down the front
    ball(c.m('flap'), L.m.clone().multiply(xf([0, 0.024, dp + 0.004], [0, 0, 0], [hw * 1.03, hh * 0.82, dp * 1.05])), sk, { rows: 8, cols: 18, warp: shape });
    // the flap does not lift, so the bag has an open pocket on the end that is nearest the front, and that is where a hand goes: over its mouth, the fingers hooked in
    const fore = L.P(hw, 0, 0).z > L.P(-hw, 0, 0).z ? 1 : -1;
    // the pocket's frame: x across it, y up out of its mouth, z out from the end of the bag
    const E = L.m.clone().multiply(xf([fore * (hw + 0.004), 0, dp * 0.8], [0, fore * 90 * DEG, 0]));
    pocket(c.m('flap'), E, [0, -0.02, 0.008], [0.031, 0.05, 0.016], sk, { taper: 0.1, k: 0.84, rows: 6, cols: 10 });
    pouchMouth(c.m('flap'), E.clone().multiply(xf([0, 0.042, 0.008])), 0.034, 0.0175, sk);
    const mouth = new Vector3(0, 0.042, 0.008).applyMatrix4(E);
    const m = new Vector3();
    c.t.torso.surf(c.t.torso.tOf(mouth.y), Math.atan2(mouth.z, mouth.x), new Vector3(), m);
    keepAt(c, { L: 'sideL', R: 'sideR' }, 'Hips', { p: mouth, n: m }, { deep: -0.03, tilt: 6, over: 1, down: new Vector3(0, -0.5, 0.6) });
    const face = (x: number, y: number, lift: number) => L.P(x, y, dp + 0.004 + dp * 1.05 * (1 - 0.3 * (x / (hw * 1.03)) ** 2) + lift);
    if (!c.torn) sweep(c.m('trim'), spread(-hw * 0.8, hw * 0.8, 9).map((x) => face(x, -0.012, 0.0008)), (): [number, number] => [0.008, 0.0014], sk, { cols: 6, up: Y, caps: true });
    for (const s of [1, -1]) {
      // a ragged bag has lost a buckle and gained a patch
      if (c.ragged && s > 0) {
        box(c.m('strap'), frame({ p: face(0.07, 0.03, 0.0005), n: a.n }, Y).multiply(xf([0, 0, 0], [0, 0, 0.2])), [0.05, 0.04, 0.002], sk);
        continue;
      }
      sweep(c.m('strap'), [face(s * 0.085, 0.04, 0.0006), face(s * 0.085, -0.03, 0.0006), L.P(s * 0.085, -0.075, dp * 1.75)], (): [number, number] => [0.011, 0.0016], sk, { cols: 6, up: L.dir(1, 0, 0), caps: true });
      B.buckle(c.m('metal'), face(s * 0.085, -0.045, 0.003), a.n, Y, 0.012, 0.014, sk, 0.0018);
    }
  },
});

registerPart({
  id: 'scrip',
  slot: 'back',
  ...filed('ancient medieval-sail wasteland'),
  label: 'Scrip',
  about: 'A small soft bag of leather on a strap across the body, at the left hip: a flap over it shut with a wooden toggle, a badge pinned to the flap. A pilgrim\'s, a shepherd\'s, a pedlar\'s, a messenger\'s on foot.',
  walks: ['traveller', 'labourer', 'learned', 'rogue'],
  channels: {
    main: { label: 'Bag', color: '#7a5a3a', kind: 'leather' },
    flap: { label: 'Flap', color: '#5a3e26', kind: 'leather' },
    strap: { label: 'Strap', color: '#4a3524', kind: 'leather' },
    trim: { label: 'Toggle, badge & buckle', color: '#c9b78a', kind: 'metal' },
  },
  build(c) {
    baldric(c, 'strap', 'trim', 0.012);
    const gap = topGap(c) + (c.has('cape') ? 0.03 : 0.006);
    const a = onTorso(c, 322 * DEG, c.d.spineY - 0.03, gap);
    const sk = torsoSkin(c)(a.p).slice() as Skin;
    const L = local(a);
    const hw = 0.1, hh = 0.09, dp = 0.032;
    // a pouch: gathered at the top, full and round at the bottom
    const shape = (q: Vector3) => {
      q.set(spow(q.x, 0.7), spow(q.y, 0.75), spow(q.z, 0.8));
      q.x *= 1 - 0.22 * Math.max(0, q.y);
      q.z *= 1 + 0.25 * Math.max(0, -q.y);
    };
    ball(c.m('main'), L.m.clone().multiply(xf([0, 0, dp], [0, 0, 0], [hw, hh, dp])), sk, { rows: 10, cols: 16, warp: shape });
    // the flap, over the top and down the front to a rounded point (a torn one has lost its lower half)
    const fh = c.torn ? 0.34 : 0.62;
    ball(c.m('flap'), L.m.clone().multiply(xf([0, hh * (1 - fh) + 0.004, dp + 0.004], [0, 0, 0], [hw * 0.96, hh * fh, dp * 1.08])), sk, { rows: 8, cols: 16, warp: (q) => {
      q.set(spow(q.x, 0.7), spow(q.y, 0.8), spow(q.z, 0.8));
      q.x *= 1 - 0.3 * Math.max(0, -q.y) ** 2;
    } });
    const face = (x: number, y: number, lift: number) => L.P(x, y, dp * 2.12 + lift);
    if (c.torn) return;
    // the toggle through its loop at the point of the flap, and the badge above it (lost from a ragged one)
    ball(c.m('trim'), frame({ p: face(0, -0.012, 0.001), n: a.n }, Y).multiply(xf([0, 0, 0], [0, 0, 0], [0.022, 0.007, 0.007])), sk, { rows: 4, cols: 8 });
    sweep(c.m('strap'), [face(0, -0.03, -0.008), face(0, -0.012, 0.006), face(0, 0.004, -0.002)], 0.0022, sk, { cols: 4, caps: true });
    if (!c.ragged) lathe(c.m('trim'), [[0, 0], [1, 0], [0.9, 0.6], [0.5, 1], [0, 1.1]], stand(face(0.035, 0.045, -0.001), a.n, [0.015, 0.005, 0.015]), sk, { cols: 10 });
  },
});

registerPart({
  id: 'skateboard',
  slot: 'back',
  ...filed('modern'),
  label: 'Skateboard',
  channels: {
    main: { label: 'Deck', color: '#b9743a', kind: 'plastic' },
    grip: { label: 'Grip tape', color: '#1b1b1d', kind: 'felt' },
    art: { label: 'Deck stripes', color: '#e04f3a', kind: 'plastic' },
    wheel: { label: 'Wheels', color: '#ece6d2', kind: 'rubber' },
    metal: { label: 'Trucks', color: '#a3a6aa', kind: 'metal' },
    strap: { label: 'Strap', color: '#2a2b2e' },
  },
  build(c) {
    baldric(c, 'strap', 'metal', 0.014);
    const chest = c.rigid('Chest');
    // wheels outward, nose up past the right shoulder
    const M = slung(c, 0.02, 0.04, 16 * DEG, 0);
    const deck = (q: Vector3) => {
      q.set(spow(q.x, 0.45), spow(q.y, 0.72), spow(q.z, 0.3));
      const e = Math.max(0, Math.abs(q.y) - 0.7) / 0.3;
      q.z -= 3.4 * e * e;
    };
    ball(c.m('main'), M.clone().multiply(xf([0, 0, 0], [0, 0, 0], [0.1, 0.39, 0.007])), chest, { rows: 14, cols: 14, warp: deck });
    ball(c.m('grip'), M.clone().multiply(xf([0, 0, 0.0045], [0, 0, 0], [0.097, 0.385, 0.005])), chest, { rows: 14, cols: 12, warp: deck });
    if (!c.ragged) for (const y of [-0.05, 0.05]) box(c.m('art'), M.clone().multiply(xf([0, y, -0.0078], [0, 0, 0.5])), [0.15, 0.03, 0.002], chest);
    for (const y of [-0.24, 0.24]) {
      box(c.m('metal'), M.clone().multiply(xf([0, y, -0.019])), [0.05, 0.05, 0.026], chest);
      cyl(c.m('metal'), M.clone().multiply(xf([0, y, -0.034], [0, 0, Math.PI / 2])), 0.006, 0.006, 0.19, chest, 6);
      for (const s of [1, -1]) {
        // a torn board has thrown a wheel
        if (c.torn && s > 0 && y > 0) continue;
        cyl(c.m('wheel'), M.clone().multiply(xf([s * 0.092, y, -0.034], [0, 0, Math.PI / 2])), 0.027, 0.027, 0.03, chest, 12);
      }
    }
  },
});

registerPart({
  id: 'duffel',
  slot: 'back',
  ...filed('modern scifi wasteland'),
  label: 'Duffel bag',
  channels: {
    main: { label: 'Canvas', color: '#6f7f8c' },
    ends: { label: 'End panels', color: '#4c5a66' },
    strap: { label: 'Webbing', color: '#23241f' },
    metal: { label: 'Zip & buckle', color: '#a3a6aa', kind: 'metal' },
  },
  build(c) {
    baldric(c, 'strap', 'metal', 0.018);
    const chest = c.rigid('Chest');
    // across the small of the back, a little askew
    const R = 0.1;
    const M = slung(c, R * 0.8, -0.075, 74 * DEG, 0);
    const sag = (p: Vector3) => {
      // soft: flat against the back, slumped in the middle
      if (p.z > 0) p.z *= 0.72;
      p.x *= 1 - 0.1 * (1 - p.y * p.y) * (c.ragged ? 2 : 1);
    };
    const body = M.clone().multiply(xf([0, 0, 0], [0, 0, 0], [R, 0.27, R]));
    lathe(c.m('main'), [[0.86, -1], [1, -0.93], [1.02, 0], [1, 0.93], [0.86, 1]], body, chest, { cols: 16, warp: sag });
    for (const s of [1, -1]) lathe(c.m('ends'), [[0, s * 1.02], [0.5, s * 1.03], [0.87, s * 1.0]], body, chest, { cols: 16, warp: sag });
    for (const y of [-0.42, 0.42]) lathe(c.m('strap'), [[1.035, y - 0.07], [1.045, y], [1.035, y + 0.07]], body, chest, { cols: 16, warp: sag });
    // the zip along the top, and two grab handles that meet over it
    sweep(c.m('metal'), spread(-0.8, 0.8, 7).map((y) => new Vector3(-1.0 * (1 - 0.1 * (1 - y * y) * (c.ragged ? 2 : 1)), y, -0.25).applyMatrix4(body)), 0.003, chest, { cols: 4, caps: true });
    if (!c.torn)
      for (const s of [1, -1]) {
        const pts = [-0.42, -0.2, 0, 0.2, 0.42].map((y, i) => new Vector3(-0.9 - [0, 0.34, 0.46, 0.34, 0][i], y, -0.2 + s * 0.14 * (1 - [0, 0.6, 1, 0.6, 0][i]) - 0.3).applyMatrix4(body));
        sweep(c.m('strap'), pts, (): [number, number] => [0.009, 0.0025], chest, { cols: 6, up: Z, caps: true });
      }
  },
});

registerPart({
  id: 'guitar',
  slot: 'back',
  ...filed('modern'),
  label: 'Guitar case',
  channels: {
    main: { label: 'Case', color: '#26282c' },
    pocket: { label: 'Pocket', color: '#33363b' },
    zip: { label: 'Zips & buckle', color: '#b3b6ba', kind: 'metal' },
    strap: { label: 'Straps & handle', color: '#17181a' },
  },
  build(c) {
    baldric(c, 'strap', 'zip', 0.018);
    const chest = c.rigid('Chest');
    // a soft case: body low on the back, neck up past the right ear
    const M = slung(c, 0.05, -0.06, 20 * DEG, 0);
    const pear = (q: Vector3) => {
      q.set(spow(q.x, 0.72), spow(q.y, 0.75), spow(q.z, 0.42));
      q.x *= (q.y < 0 ? 1 : 1 - 0.2 * q.y) - 0.17 * Math.exp(-(((q.y - 0.22) / 0.22) ** 2));
      if (c.torn) q.z *= 1 - 0.3 * Math.exp(-((q.x + 0.3) ** 2 + (q.y + 0.3) ** 2) / 0.1);
    };
    const body = M.clone().multiply(xf([0, -0.1, 0], [0, 0, 0], [0.19, 0.25, 0.05]));
    ball(c.m('main'), body, chest, { rows: 12, cols: 18, warp: pear });
    const boxy = (q: Vector3) => void q.set(spow(q.x, 0.5), spow(q.y, 0.6), spow(q.z, 0.5));
    ball(c.m('main'), M.clone().multiply(xf([0, 0.33, 0], [0, 0, 0], [0.05, 0.27, 0.032])), chest, { rows: 8, cols: 10, warp: boxy });
    ball(c.m('main'), M.clone().multiply(xf([0, 0.6, 0], [0, 0, 0], [0.066, 0.075, 0.03])), chest, { rows: 6, cols: 10, warp: boxy });
    // music pocket on the outside, its zip, and the zip that runs round the body
    ball(c.m('pocket'), M.clone().multiply(xf([0, -0.17, -0.047], [0, 0, 0], [0.13, 0.12, 0.014])), chest, { rows: 6, cols: 12, warp: boxy });
    sweep(c.m('zip'), spread(-0.1, 0.1, 5).map((x) => new Vector3(x, -0.085, -0.0615).applyMatrix4(M)), 0.0026, chest, { cols: 4, caps: true });
    const rim: Vector3[] = [];
    for (let i = 0; i < 28; i++) {
      const q = new Vector3(Math.cos((i / 28) * TAU), Math.sin((i / 28) * TAU), -0.38).normalize();
      pear(q);
      rim.push(q.multiplyScalar(1.015).applyMatrix4(body));
    }
    if (!c.ragged) sweep(c.m('zip'), rim, 0.0026, chest, { closed: true, cols: 4 });
    // carry handle on the side
    sweep(c.m('strap'), [[-0.185, -0.02], [-0.225, 0.03], [-0.225, 0.11], [-0.17, 0.16]].map(([x, y]) => new Vector3(x, y, 0).applyMatrix4(M)), (): [number, number] => [0.009, 0.004], chest, { cols: 6, up: Z, caps: true });
  },
});

// ---- neck -------------------------------------------------------------------------

/** A loop round the neck that hangs down the front to `lo` (a torso t). */
export function neckLoop(c: Ctx, lo: number, lift = 0.004, n = 32, pow = 1.35): { pts: Pt[]; skins: Skin[]; g: number } {
  const t = c.t.torso;
  const ease = topEase(c);
  const g = frontLayer(c) + lift;
  const gBack = (c.has('top', 'open') ? frontLayer(c) : c.has('top', 'lowneck') ? 0 : topLayer(c)) + lift;
  const hi = t.m('neckBase', -0.008);
  const bare = (tt: number) => smoothstep(t.m('neckBase', -0.034), t.m('neckBase', -0.014), tt);
  const pts: Pt[] = [];
  const skins: Skin[] = [];
  for (let i = 0; i < n; i++) {
    const theta = (i / n) * TAU;
    const front = Math.pow(Math.max(0, Math.cos(theta - FRONT)), pow);
    const tt = lerp(hi, lo, front);
    pts.push(on(t, tt, theta, lerp(lerp(gBack, lift, bare(tt)), g, smoothstep(0.02, 0.3, front)) + ease(theta, tt)));
    skins.push(skinAt(t, tt));
  }
  return { pts, skins, g };
}

registerPart({
  id: 'dogtags',
  slot: 'neck',
  ...filed('modern'),
  label: 'Dog tags',
  channels: {
    main: { label: 'Chain', color: '#a9acb0', kind: 'metal' },
    tag: { label: 'Tags', color: '#c3c6c9', kind: 'metal' },
    rim: { label: 'Silencers', color: '#1c1c1e', kind: 'rubber' },
  },
  build(c) {
    const t = c.t.torso;
    const lo = t.m('shoulder', -0.115);
    const { pts, skins, g } = neckLoop(c, lo, 0.0035, 48, 7);
    const n = pts.length;
    sweep(c.m('main'), pts.map((q) => q.p), 0.0017, (_q, f) => skins[Math.round(f * n) % n], { closed: true, cols: 5 });
    const s = skinAt(t, lo);
    const hang = on(t, lo, FRONT, g + 0.001);
    // two blank tags, one a little behind the other (one, on a torn set)
    for (const [i, lean] of [-0.2, 0.16].entries()) {
      if (c.torn && i === 0) continue;
      const up = new Vector3(lean, 1, 0).normalize();
      const p = hang.p.clone().addScaledVector(up, -0.02).addScaledVector(hang.n, 0.0012 + i * 0.0022);
      if (!c.ragged) slab(c.m('rim'), { p, n: hang.n }, up, 0.0245, 0.039, 0.0018, s, { square: 0.72, rows: 4, cols: 10 });
      slab(c.m('tag'), { p: p.clone().addScaledVector(hang.n, 0.0006), n: hang.n }, up, 0.021, 0.0355, 0.002, s, { square: 0.72, rows: 4, cols: 10 });
    }
  },
});

registerPart({
  id: 'lanyard',
  slot: 'neck',
  ...filed('modern scifi'),
  label: 'Lanyard & pass',
  channels: {
    main: { label: 'Ribbon', color: '#2f5fa8' },
    card: { label: 'Card', color: '#f2f0e8', kind: 'plastic' },
    photo: { label: 'Photo & stripe', color: '#8fa3b5', kind: 'plastic' },
    clip: { label: 'Clip', color: '#a9acb0', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const lo = t.m('chest', -0.02);
    const { pts, g } = neckLoop(c, lo, 0.0035, 56, 9);
    ribbon(c.m('main'), pts, 0.0062, 0.0016, torsoSkin(c), true);
    const s = skinAt(t, lo);
    const ease = topEase(c)(FRONT, lo);
    const hang = on(t, lo, FRONT, g + ease + 0.001);
    const L = local(hang);
    box(c.m('clip'), frame({ p: L.P(0, -0.008, 0.002), n: hang.n }, Y), [0.009, 0.02, 0.004], s);
    // a torn lanyard has lost its pass
    if (c.torn) return;
    const lean = c.ragged ? 0.16 : 0.04;
    const m = frame({ p: L.P(lean * 0.05, -0.062, 0.0026), n: hang.n }, Y).multiply(xf([0, 0, 0], [0, 0, lean]));
    box(c.m('card'), m, [0.056, 0.086, 0.0024], s);
    const on2 = (x: number, y: number, size: [number, number, number], ch: string) => box(c.m(ch), m.clone().multiply(xf([x, y, 0.0016])), size, s);
    on2(0, 0.034, [0.056, 0.014, 0.001], 'photo');
    if (!c.ragged) on2(-0.012, 0.004, [0.024, 0.03, 0.001], 'photo');
    for (const y of [-0.02, -0.028, -0.036]) on2(0.002, y, [0.04, 0.0022, 0.001], 'ink');
  },
});

registerPart({
  id: 'shemagh',
  slot: 'neck',
  tags: ['wound'],
  ...filed('modern'),
  label: 'Desert scarf',
  channels: {
    main: { label: 'Cloth', color: '#b8ac8a' },
    check: { label: 'Pattern & tassels', color: '#3b362d' },
  },
  build(c) {
    const t = c.t.torso;
    const TL = t.length;
    const ease = topEase(c);
    const g = topLayer(c) + 0.004;
    const n0 = t.m('neckBase', -0.035);
    const n1 = t.m('neckMid', 0.045);
    // wound round the neck in fat folds
    const wrap = (k: number, th: number) => g * (1 - k) + 0.006 + 0.02 * Math.sin(Math.PI * Math.min(1, k * 1.1)) + 0.0045 * Math.sin(k * 11 + th * 2);
    c.loft('main', 'torso', { from: n0, to: n1, steps: 9, cols: 30, lipEnd: 0.007, offset: (k, th) => wrap(k, th) });
    for (const f of [0.3, 0.52, 0.74]) c.loft('check', 'torso', { from: lerp(n0, n1, f) - 0.003 / TL, to: lerp(n0, n1, f) + 0.003 / TL, steps: 1, cols: 30, offset: (_k, th) => wrap(f, th) + 0.0012 });
    // one corner hangs down the chest (shorter and ragged-edged on a torn one)
    const W = 0.62;
    const lo = t.m('shoulder', c.torn ? -0.1 : -0.17);
    const edge = (th: number) => lerp(n0, lo, Math.pow(near(th, FRONT, W), 1.15)) + (c.torn ? (0.012 / TL) * Math.sin(th * 31) * near(th, FRONT, W) : 0);
    const fall: Gap = (th, tt) => frontLayer(c) + 0.006 + ease(th, tt) + 0.004 * Math.sin(th * 13) * smoothstep(n0, lo, tt);
    c.loft('main', 'torso', { from: edge, to: n0 + 0.02 / TL, theta: [FRONT - W, FRONT + W], steps: 8, cols: 18, lipStart: 0.004, offset: (_k, th, tt) => fall(th, tt) });
    for (const [d0, d1] of [[0.014, 0.022], [0.03, 0.034], [0.042, 0.046]]) c.loft('check', 'torso', { from: (th) => Math.min(n0, edge(th) + d0 / TL), to: (th) => Math.min(n0, edge(th) + d1 / TL), theta: [FRONT - W * 0.9, FRONT + W * 0.9], steps: 1, cols: 18, offset: (_k, th, tt) => fall(th, tt) + 0.0012 });
    // tassels along the edge
    for (const [i, th] of spread(FRONT - W * 0.8, FRONT + W * 0.8, 9).entries()) {
      if (c.ragged && c.rand(i) < 0.45) continue;
      const tt = edge(th);
      const p = on(t, tt, th, fall(th, tt)).p;
      sweep(c.m('check'), [p, p.clone().add(new Vector3(0, -0.012, 0.001)), p.clone().add(new Vector3(0, -0.024, 0))], 0.0018, skinAt(t, tt), { cols: 4, caps: true });
    }
  },
});

registerPart({
  id: 'gaiter',
  slot: 'neck',
  tags: ['wound'],
  ...filed('modern scifi wasteland'),
  label: 'Neck gaiter',
  channels: {
    main: { label: 'Cloth', color: '#8a8f6a' },
    trim: { label: 'Hem', color: '#4a4f3c' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const TL = t.length;
    const g = topLayer(c) + 0.003;
    // a tube of cloth pulled down off the face: it stands at the nape and slumps in fat rolls onto the chest
    const front = (th: number) => near(th, FRONT, 1.9);
    const n0 = (th: number) => t.m('neckBase', lerp(-0.02, -0.05, front(th)));
    const top = (th: number) => t.m('neckMid', lerp(0.04, 0.014, front(th)) + (c.torn ? 0.004 * Math.sin(th * 23) : 0));
    const turns = (th: number) => 2.5 + front(th);
    const roll = (k: number, th: number) => {
      const f = front(th);
      const r = Math.pow(Math.abs(Math.sin(Math.PI * (k * turns(th) + 0.1 * Math.sin(th * 3)))), 0.7);
      return g * (1 - smoothstep(0, 0.45, k)) + 0.005 + (0.012 + 0.012 * f) * Math.sin(Math.PI * Math.min(1, k * 1.06)) * (0.5 + 0.5 * r);
    };
    c.loft('main', 'torso', { from: n0, to: top, steps: 14, cols: 30, lipStart: 0.005, lipEnd: 0.006, offset: (k, th) => roll(k, th) });
    // a stitched hem at the upper edge (it frays off a ragged one)
    if (!c.ragged) c.loft('trim', 'torso', { from: (th) => top(th) - 0.006 / TL, to: (th) => top(th) + 0.0005 / TL, steps: 1, cols: 30, offset: (_k, th) => roll(0.97, th) + 0.0014 });
    // drawn into the valleys between the rolls
    for (const m of [1, 2, 3]) {
      const span = m === 3 ? 0.95 : 2.5;
      piping(c, 'ink', 'torso', (f) => {
        const th = FRONT + lerp(-span, span, f) + (m === 2 ? 0.5 : 0);
        const k = clamp((m - 0.1 * Math.sin(th * 3)) / turns(th), 0.05, 0.93);
        return [lerp(n0(th), top(th), k), th];
      }, (th, tt) => roll(clamp((tt - n0(th)) / (top(th) - n0(th)), 0, 1), th) + 0.0012, 0.0014, 22, 3);
    }
  },
});

// ---- glasses ----------------------------------------------------------------------

registerPart({
  id: 'nightvision',
  slot: 'glasses',
  ...filed('modern scifi wasteland'),
  label: 'Night-vision goggles',
  about: 'Two short tubes before the eyes on a housing between them, each with a ring to focus it and a lens that glows green, held to the face by a padded cup and a strap round the head: a patrol after dark, a raid, a watcher on a roof. A torn pair has one dead tube.',
  walks: ['guard', 'rogue'],
  channels: {
    main: { label: 'Tubes & housing', color: '#2e332c', kind: 'plastic' },
    ring: { label: 'Focus rings', color: '#1a1c1a', kind: 'rubber' },
    lens: { label: 'Lenses', color: '#7dff9a', kind: 'glow' },
    pad: { label: 'Eye cups', color: '#141414', kind: 'rubber' },
    strap: { label: 'Strap', color: '#3a4030', kind: 'cloth' },
  },
  build(c) {
    const f = G.fit(c, { wrap: 2, tilt: 0, out: 0.004 });
    const hs = f.hs, head = c.t.head, hd = c.rigid('Head'), R = 0.72 * f.W;
    const tube = (channel: string, sgn: number, prof: [number, number][]) => lathe(c.m(channel), prof.map(([r, y]) => [r * R, y * hs] as [number, number]), f.M(sgn), hd, { cols: 14 });
    for (const sgn of [1, -1]) {
      tube('pad', sgn, [[0.8, -0.012], [1.12, -0.011], [1.16, -0.006], [1.0, 0.004], [0.8, 0.004]]);
      tube('main', sgn, [[0.86, 0.002], [0.86, 0.04], [0.98, 0.043], [0.98, 0.07], [0.8, 0.072]]);
      tube('ring', sgn, [[0.99, 0.046], [1.06, 0.048], [1.06, 0.064], [0.99, 0.066]]);
      tube(c.torn && sgn < 0 ? 'ring' : 'lens', sgn, [[0, 0.0705], [0.8, 0.0705], [0.8, 0.0725], [0, 0.0735]]);
    }
    // the housing between the tubes, with a knob on top
    const a = f.P(1, -f.W * 0.9, 0, 0.03 * hs), b = f.P(-1, -f.W * 0.9, 0, 0.03 * hs), mid = a.clone().lerp(b, 0.5);
    box(c.m('main'), new Matrix4().lookAt(new Vector3(), f.N(1).clone().add(f.N(-1)).normalize(), G.Y).setPosition(mid), [a.distanceTo(b) + 0.012 * hs, 0.03 * hs, 0.04 * hs], hd);
    cyl(c.m('ring'), new Matrix4().makeTranslation(mid.x, mid.y + 0.02 * hs, mid.z), 0.007 * hs, 0.007 * hs, 0.012 * hs, hd, 8);
    // the strap: from the cups over the ears and round the back of the head, over any hair
    const te = head.m('eyes'), a0 = 50;
    const centre = curve([[a0, te + 0.012], [86, Math.max(te + 0.04, G.earTopT(c) + 0.05)], [130, G.earTopT(c) + 0.07], [180, G.earTopT(c) + 0.06]]);
    const half = 0.04;
    const off = (th: number, t: number) => Math.max(hairOffsetAt(c, t, th), 0) + 0.0018;
    c.loft('strap', 'head', { from: (th) => centre(fromFront(th)) - half, to: (th) => centre(fromFront(th)) + half, steps: 3, cols: 40, theta: [FRONT + a0 * DEG, FRONT + (360 - a0) * DEG], offset: (k, th, t) => off(th, t) + 0.0012 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    for (const sgn of [1, -1]) {
      const th = FRONT - sgn * a0 * DEG, t = centre(a0);
      head.surf(t, th, G._p, G._n);
      const s = G._p.clone().addScaledVector(G._n, off(th, t) + 0.0006);
      const cup = f.P(sgn, f.W * 0.86, 0, -0.004 * hs);
      sweep(c.m('strap'), [cup, cup.clone().lerp(s, 0.5), s, s.clone().add(new Vector3(0, 0, -0.004 * hs))], () => [half * 0.25 * hs, 0.0012 * hs], hd, { cols: 6, up: G.Y });
    }
  },
});

registerPart({
  id: 'safety',
  slot: 'glasses',
  ...filed('modern scifi wasteland'),
  label: 'Safety glasses',
  channels: {
    main: { label: 'Frame', color: '#e9b31d', kind: 'plastic' },
    lens: { label: 'Lenses & shields', color: '#d6eef0', kind: 'glass', opacity: 0.24 },
    hinge: G.HINGE,
  },
  build(c) {
    const shape = G.superellipse(1.1, 0.86, 3.0);
    const f = G.acetateFrame(c, shape, { depth: 0.0016, width: 0.0015 });
    const hs = f.hs;
    const hd = c.rigid('Head');
    for (const sgn of [1, -1]) {
      // clear shields down the sides (a torn pair has lost one)
      if (c.torn && sgn > 0) continue;
      const a = G.rimAt(f, sgn, shape, 0.001 * hs, 0);
      sweep(c.m('lens'), [a, a.clone().add(new Vector3(sgn * 0.004 * hs, 0, -0.012 * hs)), a.clone().add(new Vector3(sgn * 0.007 * hs, 0, -0.027 * hs))], (fr): [number, number] => [0.0135 * hs * (1 - 0.35 * fr), 0.0007 * hs], hd, { cols: 6, up: Y, caps: true });
    }
    // scratched across one lens
    if (c.ragged) {
      const e = 0.0016 * hs;
      sweep(c.m('main'), [f.P(-1, -0.5 * f.W, 0.45 * f.W, e), f.P(-1, -0.1 * f.W, 0.1 * f.W, e), f.P(-1, 0.1 * f.W, 0.05 * f.W, e), f.P(-1, 0.5 * f.W, -0.4 * f.W, e)], 0.0005 * hs, hd, { cols: 4 });
    }
  },
});

// ---- gloves -----------------------------------------------------------------------

/** A torn pair of gloves is one glove: the left hand is bare. */
const gloved = (c: Ctx, fn: (side: Side, sgn: number) => void): void =>
  c.sides((side, sgn) => {
    if (!(c.torn && sgn > 0)) fn(side, sgn);
  });
const glovedCovers = (c: Ctx, len: number) => GL.gloveCovers(c, len).filter((v) => !c.torn || v.tube.endsWith('R'));

registerPart({
  id: 'work',
  slot: 'gloves',
  ...filed('steam-modern scifi wasteland'),
  label: 'Work gloves',
  channels: {
    main: { label: 'Leather', color: '#c9a25a', kind: 'leather' },
    palm: { label: 'Palm patch', color: '#a67c3d', kind: 'leather' },
    cuff: { label: 'Cuff', color: '#d8cdb0' },
    trim: { label: 'Cuff band', color: '#b8402e' },
    ink: INK,
  },
  build(c) {
    const len = c.ragged ? 0.045 : 0.064;
    gloved(c, (side, sgn) => {
      const arm = c.tube('arm', side);
      GL.hand(c, 'main', side, sgn, GL.PALM + 0.0008, GL.GROW + 0.0006);
      GL.fingerSeams(c, 'ink', sgn, GL.GROW + 0.0006);
      c.loft('palm', c.tube('hand', side), { from: 0.14, to: 0.74, theta: [GL.PALMSIDE - 1.05, GL.PALMSIDE + 1.05], steps: 5, cols: 8, offset: GL.PALM + 0.0022 });
      // a stiff gauntlet cuff, flared
      const sg = Math.max(GL.sleeveGap(c), LAYER.under) + 0.002;
      GL.cuff(c, 'cuff', side, len, (k) => sg + 0.007 * (1 - k), 0.004, GL.PALM + 0.0012);
      if (!c.ragged) band(c, 'trim', arm, arm.m('wrist', -len - 0.002), arm.m('wrist', -len + 0.012), sg + 0.0064, 0.002);
    });
  },
  covers: (c) => glovedCovers(c, c.ragged ? 0.045 : 0.064),
});

registerPart({
  id: 'tactical',
  slot: 'gloves',
  ...filed('modern'),
  label: 'Tactical gloves',
  channels: {
    main: { label: 'Fabric', color: '#2b2d2f' },
    guard: { label: 'Knuckle guard', color: '#151617', kind: 'plastic' },
    strap: { label: 'Wrist strap', color: '#3a3c34' },
    buckle: { label: 'Buckle', color: '#8f9296', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    gloved(c, (side, sgn) => {
      const h = c.tube('hand', side);
      const hsc = GL.handScale(c);
      GL.hand(c, 'main', side, sgn);
      GL.fingerSeams(c, 'ink', sgn);
      GL.cuff(c, 'main', side, 0.04, Math.max(GL.sleeveGap(c), LAYER.under) + 0.0015, 0.004);
      GL.wristStrap(c, 'strap', 'buckle', side, 0.016, 0.016, Math.max(GL.sleeveGap(c), LAYER.under) + 0.002);
      // a moulded guard over the knuckles (cracked off the right hand of a ragged pair)
      if (c.ragged && sgn < 0) return;
      const at = on(h, h.m('knuckles', -0.008 * hsc), GL.BACK, GL.PALM + 0.0016);
      slab(c.m('guard'), at, h.axis, 0.066 * hsc, 0.024 * hsc, 0.007 * hsc, c.rigid(GL.sideBone(side, 'Hand')), { square: 0.7, rows: 5, cols: 12 });
    });
  },
  covers: (c) => glovedCovers(c, 0.04),
});

registerPart({
  id: 'latex',
  slot: 'gloves',
  ...filed('modern scifi'),
  label: 'Exam gloves',
  channels: {
    main: { label: 'Glove', color: '#4a86d6', kind: 'rubber' },
    cuff: { label: 'Rolled cuff', color: '#3d74c0', kind: 'rubber' },
  },
  build(c) {
    gloved(c, (side, sgn) => {
      const arm = c.tube('arm', side);
      GL.hand(c, 'main', side, sgn, GL.PALM - 0.0012, GL.GROW - 0.001);
      const sg = Math.max(GL.sleeveGap(c), LAYER.under) - 0.001;
      const len = c.ragged ? 0.03 : 0.055;
      GL.cuff(c, 'main', side, len, sg, 0.002, GL.PALM - 0.0012);
      band(c, 'cuff', arm, arm.m('wrist', -len - 0.003), arm.m('wrist', -len + 0.004), sg, 0.0022);
    });
  },
  covers: (c) => glovedCovers(c, c.ragged ? 0.03 : 0.055),
});

registerPart({
  id: 'scrapcuirass',
  slot: 'top',
  ...filed('scifi wasteland'),
  label: 'Scrap plate cuirass',
  about: 'Armour beaten out of what was lying about: a breastplate cut from a boiler, a painted panel off a road machine bolted over the belly, a back of two overlapping sheets and a single plate on the left shoulder, all of it riveted to a hide jerkin and held shut with straps down the right side. A raider, a caravan guard, a settlement\'s only soldier.',
  walks: ['guard', 'rogue', 'labourer'],
  tags: ['armor'],
  channels: { main: { label: 'Plates', color: '#948a7c', kind: 'metal' }, sign: { label: 'Painted panel', color: '#c9a02a', kind: 'metal' }, paint: { label: 'Stripe', color: '#1f1d1b', kind: 'plastic' }, under: { label: 'Jerkin', color: '#3a2c22', kind: 'leather' }, strap: { label: 'Straps', color: '#2e241a', kind: 'leather' }, rivet: { label: 'Bolts & buckles', color: '#b9b4a8', kind: 'metal' }, ink: INK },
  build(c) {
    c.whole();
    const t = c.t.torso, L = t.length, O = LAYER.top + 0.004, P = O + 0.004;
    const neck = strapLine(c, 0.13, 0.07, 0.035), hem = t.m('hips', 0.03);
    bodice(c, 'under', hem, neck, O);
    const sheetOf = (ch: string, t0: number, t1: number, a0: number, a1: number, lift = 0, corners = true) => {
      patch(c, ch, 'torso', t0, t1, a0, a1, P + lift, 0.006, 8);
      if (corners) for (const tt of [t0 + 0.016 / L, t1 - 0.016 / L]) rivets(c, 'rivet', 'torso', tt, [a0 + 0.09, a1 - 0.09], P + lift + 0.0045, 0.0062);
    };
    // the breastplate, a little skewed, and the painted panel over the belly with what is left of its stripe
    const cb = t.m('chest', -0.11), ct = t.m('chest', 0.09);
    sheetOf('main', cb, ct, FRONT - 1.0, FRONT + 0.92);
    strokes(c, 'ink', 'torso', P + 0.0045, [[cb + 0.03 / L, ct - 0.02 / L, FRONT + 0.05, FRONT - 0.04]], { taper: false, width: 0.0015 });
    const sb = t.m('waist', -0.075), st = t.m('waist', 0.07);
    sheetOf('sign', sb, st, FRONT - 0.5, FRONT + 0.62, 0.004);
    if (!c.torn) band(c, 'paint', 'torso', lerp(sb, st, 0.36), lerp(sb, st, c.ragged ? 0.52 : 0.64), P + 0.0085, 0.0012, { theta: [FRONT - 0.44, FRONT + 0.56], cols: 8 });
    // the back: two sheets, the upper lapping the lower
    sheetOf('main', t.m('waist', -0.07), t.m('chest', -0.04), BACK - 0.72, BACK + 0.72);
    sheetOf('main', t.m('chest', -0.07), t.m('chest', 0.09), BACK - 0.8, BACK + 0.66, 0.003);
    // shut down the right side with straps, the left laced with wire
    for (const f of [0.2, 0.5, 0.8]) {
      const y = lerp(t.m('waist', -0.05), t.m('chest', 0.0), f);
      band(c, 'strap', 'torso', y - 0.009 / L, y + 0.009 / L, P + 0.002, 0.0026, { theta: [Math.PI - 0.5, Math.PI + 0.5], cols: 8 });
      rivets(c, 'rivet', 'torso', y, [Math.PI - 0.12], P + 0.006, 0.0062);
      strokes(c, 'ink', 'torso', O + 0.0008, [[y - 0.02 / L, y + 0.02 / L, -0.2, 0.2], [y + 0.02 / L, y - 0.02 / L, -0.2, 0.2]], { taper: false, width: 0.0013, n: 5 });
    }
    // one plate on the left shoulder, hung from the neck edge by a strap
    const arm = c.tube('arm', 'L'), a = c.t.armL;
    patch(c, 'main', arm, a.m('shoulder', -0.035), a.m('shoulder', 0.085), 20 * DEG, 160 * DEG, LAYER.top + 0.008, 0.006, 8);
    rivets(c, 'rivet', arm, a.m('shoulder', 0.0), [50 * DEG, 130 * DEG], LAYER.top + 0.0135, 0.005);
    strokes(c, 'ink', arm, LAYER.top + 0.0128, [[a.m('shoulder', 0.045), a.m('shoulder', 0.045), 30 * DEG, 150 * DEG]], { taper: false, width: 0.0015, n: 8 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('chest', 0.06))],
});

// ---- harness ----------------------------------------------------------------------

/** A strap from the back, over one shoulder and down the front: keys are [degrees round from the side, height above the shoulder]. */
export function overShoulder(c: Ctx, sgn: number, keys: number[][], gap: number): Pt[] {
  return smooth(keys, 4).map(([th, dy]) => onTorso(c, sgn > 0 ? th * DEG : Math.PI - th * DEG, c.d.shoulderY + dy, gap));
}

registerPart({
  id: 'platecarrier',
  slot: 'harness',
  ...filed('modern'),
  label: 'Plate carrier',
  channels: {
    main: { label: 'Carrier', color: '#5b634a' },
    pouch: { label: 'Pouches', color: '#4c533e' },
    strap: { label: 'Cummerbund & webbing', color: '#3a3f31' },
    patch: { label: 'Loop panel', color: '#444a39', kind: 'felt' },
    buckle: { label: 'Buckles', color: '#1c1d1a', kind: 'plastic' },
  },
  build(c) {
    const d = c.d;
    const t = c.t.torso;
    const TL = t.length;
    const ease = topEase(c);
    const G = topGap(c) + (c.has('cape') ? 0.016 : 0.004);
    const t0 = t.tOf(d.chestY - 0.165);
    const t1 = t.tOf(d.shoulderY - 0.045);
    const off = (k: number, th: number, tt: number) => G + 0.009 + ease(th, tt) + 0.003 * Math.sin(Math.PI * k);
    // cummerbund round the ribs, plate bags front and back
    c.loft('strap', 'torso', { from: t.tOf(d.chestY - 0.15), to: t.tOf(d.chestY - 0.045), steps: 4, cols: 36, offset: (k, th, tt) => G + 0.003 + ease(th, tt) + 0.0025 * Math.sin(Math.PI * k) });
    c.loft('main', 'torso', { from: t0, to: t1, theta: [FRONT - 0.76, FRONT + 0.76], steps: 10, cols: 16, lipStart: 0.008, lipEnd: 0.008, offset: off });
    c.loft('main', 'torso', { from: t0, to: t1 + 0.012 / TL, theta: [BACK - 0.82, BACK + 0.82], steps: 10, cols: 16, lipStart: 0.008, lipEnd: 0.008, offset: off });
    for (const mid of [FRONT, BACK]) for (const s of [1, -1]) c.loft('main', 'torso', { from: t0, to: t1, theta: [mid + s * 0.76 - 0.05, mid + s * 0.76 + 0.05], steps: 6, cols: 2, offset: (k, th, tt) => off(k, th, tt) - 0.004 });
    // padded straps over the shoulders
    const keys = [[-70, -0.05], [-60, -0.022], [-46, 0.01], [-22, 0.05], [22, 0.052], [50, 0.008], [60, -0.022], [64, -0.05]];
    for (const sgn of [1, -1]) ribbon(c.m('main'), overShoulder(c, sgn, keys, G + 0.004), 0.021, 0.006, torsoSkin(c));
    // webbing rows on the back, a drag handle at the top
    const rows = [0.2, 0.36, 0.52].map((f) => lerp(t0, t1, f));
    rings(c, 'strap', 'torso', rows, (th, tt) => off(0.5, th, tt) + 0.0012, 0.0045, BACK - 0.7, BACK + 0.7);
    const sk = torsoSkin(c);
    const hy = d.shoulderY - 0.06;
    const hp = (th: number, lift: number) => onTorso(c, th, hy, G + 0.013 + lift).p;
    sweep(c.m('strap'), [hp(BACK - 0.2, 0), hp(BACK - 0.1, 0.012), hp(BACK + 0.1, 0.012), hp(BACK + 0.2, 0)], (): [number, number] => [0.01, 0.003], c.rigid('Chest'), { cols: 6, up: Y, caps: true });
    // three magazine pouches across the belly (a torn carrier has lost one), a blank loop panel on the chest
    for (const i of [-1, 0, 1]) {
      if (c.torn && i === 1) continue;
      const a = onTorso(c, FRONT + i * 0.36, d.chestY - 0.105, G + 0.0125);
      pouch(c, 'pouch', 'pouch', 'buckle', a, Y, 0.046, 0.085, 0.026, sk(a.p).slice() as Skin);
    }
    if (!c.ragged) c.loft('patch', 'torso', { from: t.tOf(d.chestY + 0.035), to: t.tOf(d.chestY + 0.085), theta: [FRONT - 0.36, FRONT + 0.36], steps: 3, cols: 8, offset: (k, th, tt) => off(0.5, th, tt) + 0.0016 });
    // side-release buckles where the cummerbund meets the front
    for (const s of [1, -1]) {
      const a = onTorso(c, FRONT + s * 0.9, d.chestY - 0.1, G + 0.0065);
      plate(c.m('buckle'), a, Y, 0.03, 0.04, 0.005, sk(a.p).slice() as Skin);
    }
  },
});

registerPart({
  id: 'flakvest',
  slot: 'harness',
  ...filed('modern wasteland'),
  label: 'Flak vest',
  about: 'A thick padded vest against splinters, worn over the jacket: quilted in bands, shut down the front under a flap with press studs, a deep pocket at each side of the belly and broad padded straps over the shoulders. A soldier of the middle of the last century, a press photographer, a bomb squad.',
  walks: ['guard', 'traveller', 'rogue'],
  channels: { main: { label: 'Vest', color: '#4f573d' }, pouch: { label: 'Pockets & flap', color: '#454c36' }, stud: { label: 'Press studs', color: '#2a2c25', kind: 'metal' }, ink: INK },
  build(c) {
    const d = c.d, t = c.t.torso, TL = t.length, ease = topEase(c);
    const G = topGap(c) + (c.has('cape') ? 0.016 : 0.004);
    const t0 = t.tOf(d.chestY - 0.215), tm = t.tOf(d.chestY - 0.04), t1 = t.tOf(d.shoulderY - 0.045);
    const flat = (th: number, tt: number) => G + 0.01 + ease(th, tt);
    // all round from the waist to under the arms, then a panel up the chest and one up the back
    c.loft('main', 'torso', { from: t0, to: tm, steps: 8, cols: 40, lipStart: 0.009, offset: (k, th, tt) => G + 0.01 + ease(th, tt) + 0.003 * Math.sin(Math.PI * Math.min(1, k * 2) * 0.5) });
    c.loft('main', 'torso', { from: tm - 0.01 / TL, to: t1, theta: [FRONT - 0.8, FRONT + 0.8], steps: 8, cols: 16, lipEnd: 0.009, offset: (k, th, tt) => G + 0.013 + ease(th, tt) });
    c.loft('main', 'torso', { from: tm - 0.01 / TL, to: t1 + 0.012 / TL, theta: [BACK - 0.86, BACK + 0.86], steps: 8, cols: 16, lipEnd: 0.009, offset: (k, th, tt) => G + 0.013 + ease(th, tt) });
    const keys = [[-70, -0.05], [-60, -0.022], [-46, 0.01], [-22, 0.05], [22, 0.052], [50, 0.008], [60, -0.022], [64, -0.05]];
    for (const sgn of [1, -1]) ribbon(c.m('main'), overShoulder(c, sgn, keys, G + 0.006), 0.034, 0.008, torsoSkin(c));
    // the quilting, in bands round the body (not across the flap)
    const rows = [0.16, 0.38, 0.6, 0.82].map((f) => lerp(t0, tm, f));
    rings(c, 'ink', 'torso', rows, (th, tt) => flat(th, tt) + 0.0034, 0.0016, FRONT + 0.2, FRONT + TAU - 0.2);
    rings(c, 'ink', 'torso', [lerp(tm, t1, 0.3), lerp(tm, t1, 0.62)], (th, tt) => flat(th, tt) + 0.0036, 0.0016, BACK - 0.8, BACK + 0.8);
    // the flap down the front, a little to the wearer's left, and its studs (two of them gone from a ragged vest)
    ridge(c, 'pouch', 'torso', t0 + 0.006 / TL, t1 - 0.02 / TL, FRONT + 0.05, 0.11, (_k, th, tt) => flat(th, tt) + 0.0035, 0.003, 30);
    const studs = [0.08, 0.3, 0.52, 0.74, 0.94].filter((_f, i) => !(c.ragged && (i === 1 || i === 3)));
    for (const f of studs) rivets(c, 'stud', 'torso', lerp(t0, t1 - 0.02 / TL, f), [FRONT + 0.11], (th, tt) => flat(th, tt) + 0.0062, 0.0085);
    // a pocket at each side of the belly, under a flap (one torn off a torn vest)
    const p0 = lerp(t0, tm, 0.1), p1 = lerp(t0, tm, 0.62);
    for (const s of [1, -1]) {
      if (c.torn && s < 0) continue;
      const a = FRONT + s * 0.52 + 0.05;
      patch(c, 'pouch', 'torso', p0, p1, a - 0.26, a + 0.26, (_k, th, tt) => flat(th, tt) + 0.003, 0.006, 6);
      patch(c, 'pouch', 'torso', p1 - 0.004 / TL, p1 + 0.03 / TL, a - 0.28, a + 0.28, (_k, th, tt) => flat(th, tt) + 0.0075, 0.003, 3);
      rivets(c, 'stud', 'torso', p1 + 0.006 / TL, [a], (th, tt) => flat(th, tt) + 0.0115, 0.008);
    }
  },
});

registerPart({
  id: 'tabard',
  slot: 'harness',
  ...filed('modern'),
  label: "Cleaner's tabard",
  about: 'A sleeveless overall of two panels, front and back, hung from the shoulders and tied at each side of the waist, bound round every edge, with one wide pocket across the belly split in two. Cleaners, dinner ladies, shop staff, care workers, volunteers at a stall.',
  walks: ['labourer', 'townsfolk'],
  channels: { main: { label: 'Cloth', color: '#4a7fa8' }, trim: { label: 'Binding & ties', color: '#e6e9ec' }, pocket: { label: 'Pocket', color: '#447599' }, ink: INK },
  build(c) {
    const d = c.d, t = c.t.torso, TL = t.length, ease = topEase(c);
    const G = topGap(c) + (c.has('cape') ? 0.016 : 0.004);
    // over trousers the panels hang on to the top of the thigh; over a skirt, a dress or coat tails they stop at the hips
    const hangs = c.skirts.length === 0 && !c.has('top', 'skirted');
    const t0 = hangs ? t.m('belt', 0.03) : t.tOf(d.hipY + 0.03), tw = t.tOf(d.chestY - 0.17), t1 = t.tOf(d.shoulderY - 0.05);
    const flat = (th: number, tt: number) => G + 0.006 + ease(th, tt);
    const HALF = 0.84;
    // the two panels, scooped at the neck (deeper in front), each bound down its edges, along the hem and round the scoop
    for (const [mid, deep] of [[FRONT, 0.075], [BACK, 0.035]]) {
      const top: Line = (th) => t1 - (deep / TL) * near(th, mid, 0.6);
      c.loft('main', 'torso', { from: t0, to: top, theta: [mid - HALF, mid + HALF], rows: 28, cols: 18, lipStart: 0.004, lipEnd: 0.004, offset: (_k, th, tt) => flat(th, tt) });
      for (const s of [1, -1]) ridge(c, 'trim', 'torso', t0, t1, mid + s * (HALF - 0.03), 0.035, (_k, th, tt) => flat(th, tt) + 0.0012, 0.002, 30);
      if (hangs) {
        const panel: SkirtOpts = { top: t.sOf(t0) + 0.004, hem: d.hipY - (c.ragged ? 0.11 : 0.14), offset: flat(mid, t0) + 0.001, flare: 0.03, clear: 0.03, rows: 10, cols: 18, theta: [mid - HALF, mid + HALF], lip: 0.004, hemFn: c.torn ? (th) => 0.03 * Math.sin(th * 9) : undefined };
        skirt(c, 'main', panel);
        for (const s of [1, -1]) skirt(c, 'trim', { ...panel, theta: [mid + s * (HALF - 0.03) - 0.035, mid + s * (HALF - 0.03) + 0.035], extra: 0.0014, lip: 0, cols: 2 });
        if (!c.ragged) skirt(c, 'trim', { ...panel, range: [0.9, 1], extra: 0.0016, lip: 0, rows: 60 });
      } else rings(c, 'trim', 'torso', [t0 + 0.007 / TL], (th, tt) => flat(th, tt) + 0.0016, 0.0055, mid - HALF, mid + HALF);
      const pts: Pt[] = [];
      for (let i = 0; i <= 24; i++) {
        const th = mid - 0.7 + (1.4 * i) / 24;
        pts.push(on(t, top(th) - 0.006 / TL, th, flat(th, top(th)) + 0.0016));
      }
      ribbon(c.m('trim'), pts, 0.0065, 0.002, torsoSkin(c));
    }
    const keys = [[-70, -0.055], [-60, -0.022], [-46, 0.01], [-22, 0.05], [22, 0.052], [50, 0.008], [60, -0.022], [64, -0.055]];
    for (const sgn of [1, -1]) ribbon(c.m('main'), overShoulder(c, sgn, keys, G + 0.004), 0.03, 0.004, torsoSkin(c));
    // a tie at each side of the waist, in a small knot (a torn tabard flaps loose on one side)
    for (const s of [1, -1]) {
      if (c.torn && s < 0) continue;
      const side = FRONT + s * Math.PI / 2;
      c.loft('trim', 'torso', { from: tw - 0.009 / TL, to: tw + 0.009 / TL, theta: [side - (Math.PI / 2 - HALF) - 0.06, side + (Math.PI / 2 - HALF) + 0.06], steps: 3, cols: 10, offset: (k, th, tt) => G + 0.003 + ease(th, tt) + 0.0016 * Math.sin(Math.PI * k) });
      const kn = on(t, tw, side, G + 0.006 + ease(side, tw));
      ball(c.m('trim'), facing(kn.p, kn.n, [0.009, 0.011, 0.006]), torsoSkin(c), { rows: 5, cols: 8 });
    }
    // the pocket across the belly, stitched down the middle
    const p0 = lerp(t0, tw, hangs ? 0.06 : 0.22), p1 = lerp(t0, tw, 0.92);
    patch(c, 'pocket', 'torso', p0, p1, FRONT - 0.52, FRONT + 0.52, (_k, th, tt) => flat(th, tt) + 0.002, 0.004, 6);
    rings(c, 'trim', 'torso', [p1 - 0.004 / TL], (th, tt) => flat(th, tt) + 0.0062, 0.0045, FRONT - 0.52, FRONT + 0.52);
    if (!c.ragged) strokes(c, 'ink', 'torso', (th, tt) => flat(th, tt) + 0.0066, [[p0 + 0.006 / TL, p1 - 0.012 / TL, FRONT, FRONT]], { taper: false, width: 0.0014, n: 8 });
  },
});

registerPart({
  id: 'suspenders',
  slot: 'harness',
  ...filed('steam-modern wasteland'),
  label: 'Braces',
  channels: {
    main: { label: 'Elastic', color: '#8c2f2a' },
    stripe: { label: 'Stripe', color: '#e0d0a6' },
    metal: { label: 'Clips & slides', color: '#b5b0a0', kind: 'metal' },
  },
  build(c) {
    const d = c.d;
    const gap = topGap(c) + 0.003;
    const yW = d.hipY + 0.092 - d.shoulderY;
    const keys = [[-86, yW], [-85, -0.27], [-78, -0.11], [-64, -0.045], [-50, 0.004], [-24, 0.046], [22, 0.05], [52, 0.004], [60, -0.09], [63, -0.24], [64, yW]];
    const skin = torsoSkin(c);
    for (const sgn of [1, -1]) {
      // a torn pair holds on by one strap
      if (c.torn && sgn < 0) continue;
      const pts = overShoulder(c, sgn, keys, gap);
      ribbon(c.m('main'), pts, 0.0135, 0.003, skin);
      ribbon(c.m('stripe'), pts.map((q) => ({ p: q.p.clone().addScaledVector(q.n, 0.0024), n: q.n })), 0.0035, 0.0012, skin);
      for (const q of [pts[0], pts[pts.length - 1]]) slab(c.m('metal'), { p: q.p.clone().addScaledVector(q.n, 0.003), n: q.n }, Y, 0.022, 0.03, 0.005, skin(q.p).slice() as Skin, { square: 0.85 });
      if (!c.ragged) {
        const q = pts[Math.round(pts.length * 0.8)];
        slab(c.m('metal'), { p: q.p.clone().addScaledVector(q.n, 0.003), n: q.n }, Y, 0.032, 0.012, 0.004, skin(q.p).slice() as Skin, { square: 0.85 });
      }
    }
  },
});

// ---- belts ------------------------------------------------------------------------

registerPart({
  id: 'toolbelt',
  slot: 'belt',
  ...filed('modern scifi wasteland'),
  keeps: { pouchL: ITEM, pouchR: ITEM },
  label: 'Tool belt',
  channels: {
    main: { label: 'Belt', color: '#7a5630', kind: 'leather' },
    pouch: { label: 'Pouches', color: '#93693a', kind: 'leather' },
    metal: { label: 'Buckle & rivets', color: '#c9b27a', kind: 'metal' },
    tape: { label: 'Tape measure & handles', color: '#e3b81f', kind: 'plastic' },
  },
  build(c) {
    const d = c.d;
    const at = belt(c, 'main', { y: d.hipY + 0.07, width: 0.056, thick: 0.005 });
    plateBuckle(c, 'metal', at(FRONT), 0.05, 0.05);
    for (const deg of [30, 150]) {
      const th = deg * DEG;
      const sk = hung(c, at(th).p);
      const a = at(th, 0, -0.066);
      const L = local(a);
      // a deep nail bag with a smaller pocket on its face
      plate(c.m('main'), at(th, 0.001, -0.02), Y, 0.1, 0.06, 0.004, sk);
      slab(c.m('pouch'), { p: L.P(0, 0, 0.016), n: a.n }, Y, 0.118, 0.125, 0.03, sk, { square: 0.8, taper: 0.14, rows: 6 });
      beltPouch(c, { p: L.P(0, 0, 0.016), n: a.n }, 0.125, 0.03, { deep: 0.03 });
      if (!(c.torn && deg > 90)) slab(c.m('pouch'), { p: L.P(0, -0.022, 0.042), n: a.n }, Y, 0.09, 0.072, 0.014, sk, { square: 0.8, taper: 0.1 });
      for (const x of [-0.045, 0.045]) B.stud(c.m('metal'), L.P(x, 0.048, 0.04), a.n, 0.0045, sk);
      // handles standing out of the left bag
      if (deg < 90 && !c.ragged) for (const x of [-0.025, 0.012]) sweep(c.m('tape'), [L.P(x, 0.05, 0.018), L.P(x * 1.2, 0.105, 0.018)], 0.0075, sk, { cols: 6, caps: true });
    }
    // a tape measure clipped on behind the right hip
    const tm = at(204 * DEG, 0.013, -0.006);
    const sk = hung(c, tm.p);
    box(c.m('tape'), frame(tm, Y), [0.052, 0.052, 0.026], sk);
    box(c.m('metal'), frame(tm, Y).multiply(xf([0.03, -0.018, 0])), [0.012, 0.012, 0.02], sk);
    // a steel hammer loop behind the left
    const hl = at(338 * DEG, 0, -0.03);
    const L = local(hl);
    const ring: Vector3[] = [];
    for (let i = 0; i < 10; i++) ring.push(L.P(Math.cos((i / 10) * TAU) * 0.021, -0.012, 0.018 + Math.sin((i / 10) * TAU) * 0.017));
    sweep(c.m('metal'), ring, 0.0026, hung(c, hl.p), { closed: true, cols: 5 });
    plate(c.m('main'), at(338 * DEG, 0.001, -0.016), Y, 0.04, 0.05, 0.004, hung(c, hl.p));
  },
});

registerPart({
  id: 'dress',
  slot: 'belt',
  ...filed('modern'),
  label: 'Dress belt',
  channels: {
    main: { label: 'Leather', color: '#211b17', kind: 'leather' },
    buckle: { label: 'Buckle', color: '#cfc9b6', kind: 'metal' },
  },
  build(c) {
    const at = belt(c, 'main', { y: c.d.hipY + 0.076, width: 0.03, thick: 0.0032 });
    const b = at(FRONT, 0.0012);
    const along = at(FRONT - 0.05).p.sub(at(FRONT + 0.05).p).normalize();
    B.buckle(c.m('buckle'), b.p, b.n, along, 0.015, 0.019, hung(c, b.p), 0.0022);
    // the keeper loop, and the tongue of the belt past it
    if (!c.ragged) {
      const k = at(FRONT - 0.26, 0.0006);
      plate(c.m('main'), k, Y, 0.008, 0.035, 0.002, hung(c, k.p));
    }
  },
});

// ---- arms -------------------------------------------------------------------------

/** How far out a thing strapped round the wrist has to sit. */
const wristGap = (c: Ctx): number => Math.max(armGap(c, true), c.has('top', 'sleeves') || c.has('top', 'thicksleeves') ? topLayer(c) + 0.003 : 0);

registerPart({
  id: 'watch',
  slot: 'arms',
  ...filed('modern scifi wasteland'),
  label: 'Wristwatch',
  channels: {
    strap: { label: 'Strap', color: '#3b2b1f', kind: 'leather' },
    case: { label: 'Case', color: '#b9bcc0', kind: 'metal' },
    dial: { label: 'Dial', color: '#f1eee4', kind: 'plastic' },
    hands: { label: 'Hands', color: '#1b1b1d', kind: 'metal' },
    glass: { label: 'Crystal', color: '#cfe6ee', kind: 'glass', opacity: 0.3 },
  },
  build(c) {
    const arm = c.t.armL;
    const g = wristGap(c);
    const t = arm.m('wrist', -0.024);
    strap(c, 'strap', arm, arm.m('wrist', -0.0335), arm.m('wrist', -0.0145), g, 0.0026);
    const a = on(arm, t, 90 * DEG, g + 0.0018);
    const sk = skinAt(arm, t);
    const R = 0.0175;
    const m = (h: number) => stand(a.p, a.n, [R, h, R], arm.axis);
    lathe(c.m('case'), [[1.0, 0], [1.08, 0.2], [1.08, 0.75], [0.92, 1], [0.84, 1], [0.84, 0.7]], m(0.0085), sk, { cols: 16 });
    lathe(c.m('dial'), [[0.84, 0.72], [0, 0.72]], m(0.0085), sk, { cols: 16 });
    // hands (a ragged watch has stopped and lost one), crown, lugs
    const hand = (ang: number, len: number) => box(c.m('hands'), m(1).multiply(xf([0, 0.0066, 0], [0, ang, 0])).multiply(xf([0, 0, len / 2])), [0.0013 / R, 0.0006, len], sk);
    hand(0.9, 0.62);
    if (!c.ragged) hand(-1.9, 0.44);
    B.stud(c.m('case'), a.p.clone().addScaledVector(arm.axis, R * 1.12).addScaledVector(a.n, 0.004), arm.axis, 0.003, sk, 0.003);
    // the crystal: smashed out of a torn one
    if (!c.torn) lathe(c.m('glass'), [[0.84, 0.86], [0.6, 0.98], [0, 1.04]], m(0.0085), sk, { cols: 16 });
    else sweep(c.m('hands'), [new Vector3(-0.7, 0.75, -0.3).applyMatrix4(m(0.0085)), new Vector3(-0.1, 0.75, 0.1).applyMatrix4(m(0.0085)), new Vector3(0.2, 0.75, -0.1).applyMatrix4(m(0.0085)), new Vector3(0.7, 0.75, 0.4).applyMatrix4(m(0.0085))], 0.0005, sk, { cols: 4 });
  },
});

registerPart({
  id: 'smartband',
  slot: 'arms',
  ...filed('modern'),
  label: 'Fitness band',
  channels: {
    main: { label: 'Band', color: '#1e2024', kind: 'rubber' },
    body: { label: 'Body', color: '#2b2e34', kind: 'plastic' },
    screen: { label: 'Display', color: '#6fe3c1', kind: 'glow' },
  },
  build(c) {
    const arm = c.t.armL;
    const g = wristGap(c);
    const t = arm.m('wrist', -0.024);
    strap(c, 'main', arm, arm.m('wrist', -0.032), arm.m('wrist', -0.016), g, 0.0024);
    const a = on(arm, t, 90 * DEG, g + 0.0016);
    const sk = skinAt(arm, t);
    slab(c.m('body'), a, arm.axis, 0.04, 0.021, 0.006, sk, { square: 0.74, rows: 5, cols: 12 });
    // a dead screen on a torn one, a cracked corner on a ragged one
    const lit = c.torn ? 'main' : 'screen';
    slab(c.m(lit), { p: a.p.clone().addScaledVector(a.n, 0.0046), n: a.n }, arm.axis, c.ragged ? 0.02 : 0.028, 0.012, 0.0016, sk, { square: 0.85, rows: 3, cols: 8 });
  },
});

registerPart({
  id: 'elbowpads',
  slot: 'arms',
  ...filed('modern'),
  label: 'Elbow pads',
  channels: PAD_CHANNELS,
  build(c) {
    const arm = c.t.armL;
    const g = Math.max(upperArmGap(c), wristGap(c)) + 0.002;
    c.sides((side, sgn) => {
      // only one left on a torn set
      if (c.torn && sgn > 0) return;
      jointPad(c, 'main', c.ragged && sgn < 0 ? 'main' : 'cap', 'strap', c.tube('arm', side), arm.m('elbow', 0.004), 180 * DEG, g, 0.088, 0.125, 0.024);
    });
  },
});

// ---- legs -------------------------------------------------------------------------

registerPart({
  id: 'kneebraces',
  slot: 'legs',
  ...filed('modern'),
  label: 'Knee braces',
  channels: {
    strap: { label: 'Cuffs', color: '#27292c' },
    frame: { label: 'Side bars', color: '#8e9195', kind: 'metal' },
    hinge: { label: 'Hinges', color: '#3b3e43', kind: 'plastic' },
    pad: { label: 'Knee pad', color: '#31343a', kind: 'rubber' },
  },
  build(c) {
    const L0 = c.t.legL;
    const g = Math.max(legGap(c), legGap(c, true)) + 0.002;
    c.sides((side, sgn) => {
      // a torn set is one brace
      if (c.torn && sgn < 0) return;
      const leg = c.tube('leg', side);
      const spans: [number, number][] = [[-0.125, -0.075], [0.07, 0.115]];
      for (const [i, [a, b]] of spans.entries()) if (!(c.ragged && sgn > 0 && i === 1)) strap(c, 'strap', leg, L0.m('knee', a), L0.m('knee', b), g, 0.0042);
      // a bar down each side, hinged at the knee
      for (const th of [outer(sgn), outer(sgn) + Math.PI]) {
        const ts = spread(L0.m('knee', -0.115), L0.m('knee', 0.105), 9);
        const pts = ts.map((tt) => on(leg, tt, th, g + 0.0062).p);
        const skins = ts.map((tt) => skinAt(leg, tt));
        sweep(c.m('frame'), pts, (): [number, number] => [0.0026, 0.0085], (_q, f) => skins[Math.round(f * 8)], { cols: 6, up: on(leg, L0.m('knee'), th, 0).n, caps: true });
        const h = on(leg, L0.m('knee', 0.004), th, g + 0.0075);
        lathe(c.m('hinge'), [[1, 0], [1, 0.7], [0.8, 1], [0, 1]], stand(h.p, h.n, [0.021, 0.009, 0.021], Y), skinAt(leg, L0.m('knee')), { cols: 12 });
        B.stud(c.m('frame'), h.p.clone().addScaledVector(h.n, 0.009), h.n, 0.0055, skinAt(leg, L0.m('knee')));
      }
      // an open pad round the kneecap
      const k = on(leg, L0.m('knee', 0.004), 90 * DEG, g);
      slab(c.m('pad'), k, leg.axis, 0.074, 0.084, 0.012, skinAt(leg, L0.m('knee')), { square: 0.6, rows: 6, cols: 12 });
    });
  },
});

// ---- presets ----------------------------------------------------------------------

/** Ready-made present-day characters built from the parts above (plus a few from the base set). */
export const MODERN_PRESETS: Record<string, FlexoidConfig> = {
  // knows the door, the knock and the name of the trumpet player
  // makes four people's rations into a pie, and a pie into a Sunday
  Homemaker: {
    features: 'round',
    body: { height: 1.64, bust: 0.45, shoulders: 0.94, waist: 0.94, hips: 1.02, arms: 0.98, legs: 0.98 },
    colors: { skin: '#eccaa8', hair: '#6a4226', eyes: '#4a5a4a' },
    face: { lashes: 'full', brows: 'thin', mouth: 'smile', lines: 'light' },
    parts: { hair: 'bun', top: 'teadress', bottom: 'briefs', boots: 'lowshoes', harness: { id: 'waistapron', colors: { main: '#f1ece0' } } },
  },
  // has been watching this bend of the river since Tuesday
  Scout: {
    features: 'lean',
    body: { height: 1.76, shoulders: 1.0, waist: 0.96, arms: 1.0, legs: 1.0 },
    colors: { skin: '#b98a62', hair: '#1c1714', eyes: '#3a3a2a' },
    face: { brows: 'thick', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'buzz', hat: 'boonie', top: { id: 'fieldjacket', colors: { main: '#5a6642' } }, bottom: { id: 'cargo', colors: { main: '#4f5a3a' } }, boots: 'combat', harness: 'webbing', neck: 'dogtags', hip: 'canteen' },
  },
  // has the step scrubbed and the washing out before the street is awake, and knows everything that happens in it
  Housewife: {
    features: 'round',
    build: 'average',
    body: { height: 1.63, bust: 0.56, shoulders: 0.94, waist: 1.0, hips: 1.08, arms: 1.02, legs: 0.97 },
    colors: { skin: '#eccaa8', hair: '#6b4a2e', eyes: '#4a5a4a' },
    face: { lashes: 'full', brows: 'soft', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'bun', hat: { id: 'kerchief', colors: { main: '#a8404a', trim: '#8a2f3a' } }, top: { id: 'teadress', colors: { main: '#7f96a8' } }, bottom: 'briefs', boots: 'lowshoes', harness: { id: 'tabard', colors: { main: '#d9c9a0', trim: '#a8404a', pocket: '#cdbb8e' } } },
  },
  Flapper: {
    features: 'heart',
    build: 'slight',
    body: { height: 1.66, bust: 0.36, shoulders: 0.92, waist: 0.9, hips: 0.96, arms: 1.0, legs: 1.02 },
    colors: { skin: '#f0d2b6', hair: '#1c1714', eyes: '#3a4a5a' },
    face: { lashes: 'full', brows: 'thin', mouth: 'smile', lines: 'none' },
    parts: { hair: 'bob', hat: 'cloche', ears: 'drop', top: 'flapperdress', bottom: 'briefs', boots: { id: 'heels', colors: { main: '#1c1714' } }, neck: 'necklace', gloves: 'long' },
  },
  // third one in, last one out, and counts the seconds in the wash-down
  Decon: {
    features: 'square',
    body: { height: 1.78, shoulders: 1.0, chest: 1.0, waist: 0.96, arms: 1.0, legs: 1.0 },
    colors: { skin: '#c99a72', hair: '#2a2420', eyes: '#3a4a5a' },
    face: { brows: 'thick', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'buzz', hat: 'hazmathood', top: 'hazmat', bottom: 'hazmat', boots: { id: 'wellies', colors: { main: '#2a2c30' } }, gloves: { id: 'latex', colors: { main: '#3a6a8a' } } },
  },
  // knows every family in the parish, and which of them are speaking to each other
  Curate: {
    features: 'long',
    build: 'slight',
    body: { height: 1.76, shoulders: 0.94, chest: 0.94, waist: 0.92, arms: 1.0, legs: 1.02 },
    colors: { skin: '#e8c4a0', hair: '#6a5238', eyes: '#4a5a4a' },
    face: { brows: 'thin', mouth: 'smile', lines: 'light' },
    parts: { hair: 'short', glasses: 'round', top: 'cassock', bottom: 'briefs', boots: { id: 'oxfords', colors: { main: '#141416' } } },
  },
  // has watched a fortune change hands eleven times tonight and not blinked once
  Croupier: {
    features: 'long',
    body: { height: 1.8, shoulders: 0.98, chest: 0.96, waist: 0.9, arms: 1.0, legs: 1.03 },
    colors: { skin: '#d9b08c', hair: '#1c1714', eyes: '#3a4a3a' },
    face: { brows: 'thin', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'quiff', top: 'dinnerjacket', bottom: { id: 'slacks', colors: { main: '#1b1c20' } }, boots: { id: 'oxfords', colors: { main: '#141416' } }, neck: { id: 'bowtie', colors: { main: '#141416' } } },
  },
  // heard a noise downstairs, and is nearly sure it was the cat
  Sleepwalker: {
    features: 'round',
    body: { height: 1.72, shoulders: 0.96, chest: 0.98, waist: 1.04, hips: 1.0, arms: 0.98, legs: 0.98 },
    colors: { skin: '#eccaa8', hair: '#8a6a44', eyes: '#5a6a4a' },
    face: { brows: 'thick', mouth: 'neutral', stubble: 'light', lines: 'light' },
    parts: { hair: 'balding', top: 'pyjamas', bottom: 'pyjamabottoms', boots: 'slippers' },
  },
  // forty lengths before the pool opens, every day since she was nine
  Swimmer: {
    features: 'heart',
    build: 'athletic',
    body: { height: 1.74, bust: 0.4, shoulders: 1.04, waist: 0.9, hips: 0.98, arms: 1.03, legs: 1.04 },
    colors: { skin: '#c99a72', hair: '#3a2a1c', eyes: '#3a5a6a' },
    face: { lashes: 'full', brows: 'thin', mouth: 'smile', lines: 'none' },
    parts: { hair: 'bun', top: 'swimsuit' },
  },
  // signs you in, finds you a badge, and knows which lift is working
  Receptionist: {
    features: 'heart',
    body: { height: 1.68, bust: 0.42, waist: 0.86, hips: 1.04, shoulders: 0.9 },
    colors: { skin: '#c68e68', hair: '#2a1a12', eyes: '#3f2f22', mouth: '#a84a4a' },
    face: { lashes: 'full', brows: 'thin', eyes: 'tall', mouth: 'smile', lines: 'none' },
    parts: { hair: 'bob', top: { id: 'blouse', colors: { main: '#dfe7ea' } }, bottom: { id: 'pencilskirt', colors: { main: '#34405a' } }, boots: 'flats', neck: { id: 'lanyard', colors: { main: '#2f7a5a' } }, arms: 'watch' },
  },
  // knows where every book is, and who has not brought one back
  Librarian: {
    features: 'long',
    age: 'elder',
    build: 'slight',
    body: { height: 1.66, bust: 0.4, shoulders: 0.92, waist: 0.9, hips: 1.02 },
    colors: { skin: '#e8c4a0', hair: '#b9b3a6', eyes: '#4a5a6a' },
    face: { lashes: 'full', brows: 'thin', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'bun', glasses: 'round', top: 'cardigan', bottom: 'pencilskirt', boots: 'lowshoes', neck: 'necklace' },
  },
  // third call of the night, and the kettle has only just boiled
  Nightowl: {
    features: 'round',
    build: 'heavy',
    colors: { skin: '#d9a982', hair: '#5a4a3a', eyes: '#3a2a1c' },
    face: { brows: 'thick', mouth: 'frown', stubble: 'light', lines: 'light' },
    parts: { hair: 'balding', top: 'dressinggown', bottom: { id: 'joggers', colors: { main: '#6a7a8a' } }, boots: { id: 'slippers', colors: { main: '#3f5a7a' } } },
  },
  // sings the last act tonight, and has a train at midnight
  Soprano: {
    features: 'heart',
    body: { height: 1.72, bust: 0.6, shoulders: 0.94, waist: 0.86, hips: 1.06 },
    colors: { skin: '#8a5a3c', hair: '#16110e', eyes: '#3a2618' },
    face: { lashes: 'full', brows: 'thin', mouth: 'smile', lines: 'none' },
    parts: { hair: 'bun', ears: 'drop', top: 'eveninggown', bottom: 'briefs', boots: 'heels', neck: 'necklace' },
  },
  'Office Worker': {
    features: 'fine',
    body: { height: 1.72, bust: 0.36, waist: 0.88, hips: 1.04, shoulders: 0.9, legLength: 1.05, jaw: 0.84, eyeSize: 1.08, noseSize: 0.82 },
    colors: { skin: '#d39c75', hair: '#3a2618', eyes: '#5a4632', mouth: '#a8424a' },
    face: { lashes: 'full', brows: 'thin', eyes: 'tall', mouth: 'smile', lines: 'none' },
    parts: {
      hair: 'bun',
      glasses: { id: 'square', colors: { main: '#5a2d2d' } },
      top: { id: 'shirt', colors: { main: '#e9e4d8', trim: '#f4f1e8', buttons: '#b9a98a' } },
      bottom: { id: 'slacks', colors: { main: '#3b3f4d' } },
      boots: { id: 'heels', colors: { main: '#1d1a1c', strap: '#1d1a1c' } },
      neck: { id: 'lanyard', colors: { main: '#c8402e' } },
      arms: { id: 'watch', colors: { strap: '#1d1a1c' } },
      hip: 'keys',
    },
  },
  Agent: {
    features: 'square',
    body: { height: 1.88, shoulders: 1.1, chest: 1.08, waist: 0.98, arms: 1.1, jaw: 1.12 },
    colors: { skin: '#b97d56', hair: '#16110e', eyes: '#3a2a20' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    parts: {
      hair: 'buzz',
      glasses: 'shades',
      top: { id: 'suit', colors: { main: '#1b1c20', tie: '#111114' } },
      bottom: { id: 'slacks', colors: { main: '#1b1c20' } },
      boots: { id: 'oxfords', colors: { main: '#141112', cap: '#0f0d0e' } },
      hip: 'holster',
      arms: { id: 'watch', colors: { strap: '#141112', dial: '#1d2733' } },
    },
  },
  Builder: {
    features: 'heavy',
    condition: 'worn',
    body: { height: 1.8, shoulders: 1.1, chest: 1.1, waist: 1.1, belly: 0.22, arms: 1.2, legs: 1.08, jaw: 1.08, hands: 1.08 },
    colors: { skin: '#c98f68', hair: '#7a4a26', eyes: '#5a7d6a' },
    face: { brows: 'thick', eyes: 'round', mouth: 'smile', stubble: 'heavy', lines: 'light' },
    parts: {
      hair: 'short',
      beard: 'moustache',
      hat: 'hardhat',
      glasses: 'safety',
      top: { id: 'hivis', colors: { main: '#f08a1c', under: '#3d4a5e' } },
      bottom: { id: 'jeans', colors: { main: '#4a5f7d' } },
      boots: 'workboots',
      gloves: 'work',
      belt: 'toolbelt',
      hip: 'tools',
      legs: { id: 'kneepads', colors: { cap: '#3a3c40' } },
      wear: 'battered',
    },
  },
  Operator: {
    condition: 'worn',
    body: { height: 1.84, shoulders: 1.12, chest: 1.1, waist: 0.98, arms: 1.18, legs: 1.08, jaw: 1.06 },
    colors: { skin: '#e0b08c', hair: '#3a2618', eyes: '#6f8a94' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    parts: {
      hair: 'buzz',
      hat: 'combat',
      mask: { id: 'balaclava', colors: { main: '#3a3f31', trim: '#2c3026' } },
      top: { id: 'longsleeve', colors: { main: '#4c533e' } },
      bottom: { id: 'cargo', colors: { main: '#5b634a', pocket: '#4c533e' } },
      boots: { id: 'combat', colors: { main: '#3a3226', cap: '#2c261d' } },
      gloves: 'tactical',
      harness: 'platecarrier',
      belt: { id: 'utility', colors: { main: '#3a3f31', pouch: '#4c533e' } },
      back: 'rifle',
      hip: 'radio',
      arms: { id: 'elbowpads', colors: { cap: '#3a3f31' } },
      legs: { id: 'kneepads', colors: { cap: '#3a3f31' } },
    },
  },
  Scientist: {
    features: 'long',
    body: { height: 1.68, bust: 0.3, waist: 0.9, hips: 1.02, shoulders: 0.88, arms: 0.92, legs: 0.96, jaw: 0.86, eyeSize: 1.06 },
    colors: { skin: '#96603f', hair: '#16110e', eyes: '#4a3222', mouth: '#8c3038' },
    face: { lashes: 'full', brows: 'soft', eyes: 'tall', mouth: 'neutral', lines: 'none' },
    parts: {
      hair: 'bob',
      glasses: { id: 'safety', colors: { main: '#3d74c0' } },
      mask: 'surgical',
      top: { id: 'labcoat', colors: { shirt: '#5fa08c' } },
      bottom: { id: 'slacks', colors: { main: '#4a4640' } },
      boots: { id: 'sneakers', colors: { main: '#e8e4da', accent: '#5fa08c' } },
      gloves: 'latex',
      neck: { id: 'lanyard', colors: { main: '#3f8a5a' } },
      arms: 'smartband',
    },
  },
  Survivor: {
    features: 'lean',
    condition: 'torn',
    body: { height: 1.8, shoulders: 1.02, chest: 1.0, waist: 0.94, arms: 1.06, jaw: 1.02 },
    colors: { skin: '#b9825c', hair: '#4a3222', eyes: '#7a8a5a' },
    face: { brows: 'angry', eyes: 'narrow', mouth: 'frown', stubble: 'heavy', lines: 'heavy' },
    parts: {
      hair: 'short',
      mask: 'gasmask',
      top: { id: 'parka', colors: { main: '#6b5a44', panel: '#57493a', lining: '#8a3a26' } },
      bottom: { id: 'cargo', colors: { main: '#4a4038', pocket: '#3f3630' } },
      boots: { id: 'workboots', colors: { main: '#5a4634', laces: '#3a2c20' } },
      gloves: { id: 'fingerless', colors: { main: '#2b2420' } },
      shoulders: 'tire',
      back: { id: 'duffel', colors: { main: '#6a6a4c', ends: '#55553c' } },
      hip: 'canteen',
      belt: 'heavy',
      legs: 'kneebraces',
      wear: 'taped',
    },
  },
  Farmhand: {
    features: 'round',
    condition: 'ragged',
    body: { height: 1.78, shoulders: 1.06, chest: 1.04, waist: 1.08, belly: 0.3, arms: 1.12, legs: 1.06, jaw: 1.04 },
    colors: { skin: '#eec1a0', hair: '#b0733a', eyes: '#3d6b8c' },
    face: { brows: 'soft', eyes: 'round', mouth: 'smile', stubble: 'light', lines: 'light' },
    parts: {
      hair: 'short',
      beard: 'full',
      hat: { id: 'bucket', colors: { main: '#b8a67a', band: '#5a4a30' } },
      top: 'flannel',
      bottom: 'overalls',
      boots: 'wellies',
      gloves: 'work',
      neck: { id: 'bandana', colors: { main: '#2f5fa8' } },
      hip: 'flashlight',
      wear: 'patched',
    },
  },
  Courier: {
    features: 'fine',
    body: { height: 1.74, shoulders: 0.96, chest: 0.96, waist: 0.9, arms: 1.0, legs: 1.06, legLength: 1.05, jaw: 0.94 },
    colors: { skin: '#70442b', hair: '#16110e', eyes: '#4a3222' },
    face: { brows: 'soft', eyes: 'round', mouth: 'smile', lines: 'none' },
    parts: {
      hair: 'afro',
      hat: { id: 'headphones', colors: { main: '#e0a13a' } },
      top: { id: 'bomber', colors: { main: '#2c4a6f', knit: '#1b2a3d', lining: '#e0a13a' } },
      bottom: 'joggers',
      boots: { id: 'hightops', colors: { main: '#e0a13a' } },
      back: { id: 'messenger', colors: { main: '#c8402e', flap: '#a3352b' } },
      hip: 'fannypack',
      arms: 'smartband',
    },
  },
  Marauder: {
    features: 'hawk',
    condition: 'ragged',
    body: { height: 1.94, shoulders: 1.26, chest: 1.24, waist: 1.1, arms: 1.42, legs: 1.2, jaw: 1.18, hands: 1.12 },
    colors: { skin: '#a8714c', hair: '#b83a2a', eyes: '#b5873a' },
    face: { brows: 'angry', eyes: 'narrow', mouth: 'frown', stubble: 'heavy', lines: 'heavy' },
    parts: {
      hair: 'mohawk',
      mask: 'hockey',
      top: { id: 'tank', colors: { main: '#3a3632', trim: '#8f2a22' } },
      bottom: { id: 'jeans', colors: { main: '#2e3440' } },
      boots: { id: 'combat', colors: { main: '#211c1a', cap: '#8a8d93' } },
      gloves: { id: 'fingerless', colors: { main: '#211c1a' } },
      shoulders: { id: 'pads', colors: { main: '#a3352b', pad: '#211c1a' } },
      neck: 'dogtags',
      belt: 'heavy',
      back: { id: 'skateboard', colors: { art: '#e0a13a' } },
      arms: 'elbowpads',
      legs: 'kneebraces',
      wear: 'stitched',
    },
  },
  Rider: {
    features: 'broad',
    body: { height: 1.76, bust: 0.34, waist: 0.86, hips: 1.04, shoulders: 0.94, legLength: 1.06, jaw: 0.86 },
    colors: { skin: '#e8b592', hair: '#16110e', eyes: '#3f8a8a' },
    face: { lashes: 'full', brows: 'thin', eyes: 'narrow', mouth: 'neutral', lines: 'none' },
    parts: {
      hair: 'short',
      hat: { id: 'motorcycle', colors: { main: '#1d1f24', stripe: '#d9e14a' } },
      top: { id: 'bomber', colors: { main: '#1f2024', knit: '#141518', lining: '#d9e14a' } },
      bottom: { id: 'jeans', colors: { main: '#23262d' } },
      boots: { id: 'combat', colors: { main: '#17181a', cap: '#2b2d31' } },
      gloves: 'tactical',
      neck: { id: 'shemagh', colors: { main: '#8f2a22', check: '#1d1f24' } },
      back: 'guitar',
      legs: 'kneebraces',
    },
  },  // nine kilometres before breakfast, and a number pinned on at the weekend
  Runner: {
    features: 'long',
    build: 'slight',
    colors: { skin: '#8a5a3c', hair: '#16110e', eyes: '#3a2618' },
    face: { brows: 'thin', mouth: 'neutral', lines: 'none' },
    parts: { hair: 'buzz', hat: { id: 'headband', colors: { main: '#f1efe8' } }, top: 'singlet', bottom: 'runshorts', boots: { id: 'sneakers', colors: { main: '#f1efe8', accent: '#e8b23a' } }, arms: 'watch' },
  },
  // forty miles before breakfast, and will tell you so
  Cyclist: {
    features: 'lean',
    build: 'slight',
    body: { height: 1.78, shoulders: 0.94, chest: 0.94, waist: 0.9, arms: 1.0, legs: 1.04 },
    colors: { skin: '#e0b18c', hair: '#8a5a32', eyes: '#3a4a5a' },
    face: { brows: 'thin', mouth: 'smile' },
    parts: { hair: 'short', hat: 'cyclehelmet', glasses: 'shades', top: 'cyclejersey', bottom: 'cycleshorts', boots: { id: 'sneakers', colors: { main: '#f1efe8' } }, gloves: 'fingerless' },
  },
  // knows which lights can be jumped and which kitchens are slow
  Deliverer: {
    features: 'lean',
    build: 'slight',
    colors: { skin: '#a8714a', hair: '#16110e', eyes: '#2a1c12' },
    face: { brows: 'thin', mouth: 'neutral', stubble: 'light' },
    parts: { hair: 'short', hat: 'cyclehelmet', top: { id: 'hoodie', colors: { main: '#3a3f4a', pocket: '#343944' } }, bottom: { id: 'joggers', colors: { main: '#22252b' } }, boots: { id: 'sneakers', colors: { main: '#e8e4da' } }, gloves: 'fingerless', back: 'courierbox' },
  },
  // reads a rock face the way other people read a menu
  Climber: {
    features: 'lean',
    frame: 'feminine',
    build: 'athletic',
    colors: { skin: '#c98f6a', hair: '#2a1c14', eyes: '#4a3a2a' },
    face: { lashes: 'full', brows: 'thin', mouth: 'smile' },
    parts: { hair: 'ponytail', hat: 'climbhelmet', top: { id: 'tank', colors: { main: '#3f8f8a' } }, bottom: { id: 'leggings', colors: { main: '#2b2e3a' } }, boots: { id: 'sneakers', colors: { main: '#c9c43a' } }, harness: 'climbharness', gloves: 'fingerless' },
  },
  // first lift up, last lift down, and soup from a flask in between
  Skier: {
    features: 'round',
    build: 'athletic',
    colors: { skin: '#e8b99a', hair: '#c9a05a', eyes: '#4a6a8a' },
    face: { brows: 'thin', mouth: 'smile' },
    parts: { hair: 'short', hat: { id: 'beanie', colors: { main: '#c2352e', cuff: '#e8e4da' } }, glasses: { id: 'goggles', colors: { main: '#1b1d22', lens: '#d98a2b', pad: '#1b1d22' } }, top: { id: 'puffer', colors: { main: '#2f5fa8' } }, bottom: { id: 'cargo', colors: { main: '#22252b', pocket: '#2c3038' } }, boots: 'skiboots', gloves: { id: 'mittens', colors: { main: '#22252b' } } },
  },
  // has a favourite graveyard, and opinions on the others
  Goth: {
    features: 'fine',
    frame: 'feminine',
    build: 'slight',
    colors: { skin: '#ead9cf', hair: '#121016', eyes: '#5a6a7a' },
    face: { lashes: 'full', brows: 'thin', mouth: 'neutral' },
    parts: { hair: 'long', top: { id: 'duster', colors: { main: '#17161a', trim: '#2a1420', shirt: '#3a1420', buttons: '#b9bdc4' } }, bottom: { id: 'leggings', colors: { main: '#141317', stripe: '#3a1420', band: '#141317' } }, belt: { id: 'corset', colors: { main: '#3a1420' } }, boots: 'platforms', neck: 'choker', gloves: 'fingerless' },
  },
  // has fallen off the same chair four hundred times, and means to make it five
  Clown: {
    features: 'round',
    build: 'average',
    colors: { skin: '#f1e4d8', hair: '#4aa36a', eyes: '#3d5a6a' },
    face: { brows: 'thick', mouth: 'smile' },
    parts: { hair: 'afro', mask: 'clownnose', top: 'clownsuit', bottom: { id: 'salwar', colors: { main: '#7a3f9a' } }, boots: 'clownshoes', gloves: { id: 'short', colors: { main: '#f6f2ea' } } },
  },
  // can pour coffee through turbulence and smile at the same passenger for nine hours
  Purser: {
    features: 'heart',
    frame: 'feminine',
    build: 'average',
    colors: { skin: '#d9a57f', hair: '#2a1a12', eyes: '#3a2a1e' },
    face: { lashes: 'full', brows: 'thin', mouth: 'smile' },
    parts: { hair: 'bun', hat: 'pillbox', top: 'blazer', bottom: 'pencilskirt', boots: { id: 'heels', colors: { main: '#1d2333' } }, neck: { id: 'bandana', colors: { main: '#b8323a', trim: '#efe9da' } }, gloves: { id: 'short', colors: { main: '#f2efe6' } } },
  },
  // counts the days on the wall in fives, and has stopped believing the count
  Convict: {
    features: 'lean',
    build: 'average',
    colors: { skin: '#c99a78', hair: '#2a2420', eyes: '#4a4a52' },
    face: { brows: 'thick', mouth: 'frown', stubble: 'heavy', lines: 'light' },
    condition: 'worn',
    parts: { hair: 'buzz', hat: { id: 'beanie', colors: { main: '#d6d0c0' } }, top: 'stripedshirt', bottom: 'stripedtrousers', boots: 'lowshoes' },
  },
  // sits in a tree from four in the morning and calls it a holiday
  Deerhunter: {
    features: 'heavy',
    build: 'heavy',
    colors: { skin: '#d8a888', hair: '#6a4a30', eyes: '#4a5a4a' },
    face: { brows: 'thick', mouth: 'neutral' },
    parts: { hair: 'short', beard: 'full', hat: { id: 'cap', colors: { main: '#e8721c', brim: '#c95f14' } }, top: 'camojacket', bottom: 'camotrousers', boots: 'workboots', gloves: 'fingerless' },
  },
  // walks first, and hears the forest go quiet before anyone else does
  Pointman: {
    features: 'lean',
    build: 'athletic',
    colors: { skin: '#9a6a48', hair: '#1a1410', eyes: '#3a2a1e' },
    face: { brows: 'thick', mouth: 'neutral' },
    parts: { hair: 'buzz', hat: { id: 'boonie', colors: { main: '#5a6040' } }, top: { id: 'camojacket', colors: { main: '#5f6e48', pocket: '#4f5c3c' } }, bottom: { id: 'camotrousers', colors: { main: '#5f6e48', pocket: '#4f5c3c' } }, boots: 'combat', neck: 'dogtags' },
  },
  // has lain on this ridge since before first light, and has moved twice
  Marksman: {
    features: 'square',
    build: 'athletic',
    body: { height: 1.8, shoulders: 1.04, chest: 1.02, waist: 0.94, arms: 1.02, legs: 1.02 },
    colors: { skin: '#b98a64', hair: '#2a211b', eyes: '#4a5a4a' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', stubble: 'light', lines: 'light' },
    parts: { hair: 'buzz', hat: { id: 'boonie', colors: { main: '#5a6040' } }, top: { id: 'camojacket', colors: { main: '#5f6e48', pocket: '#4f5c3c' } }, bottom: { id: 'camotrousers', colors: { main: '#5f6e48', pocket: '#4f5c3c' } }, boots: 'combat', gloves: 'fingerless', cape: 'scrimcloak', neck: { id: 'gaiter', colors: { main: '#4f5c3c' } } },
  },
  // counts every breath, and has never run short of one
  Diver: {
    features: 'even',
    build: 'athletic',
    colors: { skin: '#b9825a', hair: '#16110e', eyes: '#3a2618' },
    face: { brows: 'thick', mouth: 'neutral' },
    parts: { hair: 'buzz', glasses: 'divemask', top: 'wetsuit', bottom: 'wetsuit', boots: 'fins', back: 'tanks', gloves: 'short' },
  },
  // first on the court after school and the last to leave it
  Baller: {
    features: 'long',
    build: 'athletic',
    colors: { skin: '#6e4530', hair: '#16110e', eyes: '#2e2018' },
    face: { brows: 'thick', mouth: 'smile' },
    parts: { hair: 'buzz', hat: { id: 'headband', colors: { main: '#f1efe8' } }, top: 'hoopvest', bottom: 'hoopshorts', boots: { id: 'hightops', colors: { main: '#f1efe8' } }, arms: 'elbowpads' },
  },
  // eleven months in, one to go, and counting the days on the cover of the helmet
  Grunt: {
    features: 'lean',
    build: 'athletic',
    colors: { skin: '#c99a72', hair: '#3a2a1c', eyes: '#4a5a3a' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', stubble: 'light' },
    condition: 'worn',
    parts: {
      hair: 'buzz',
      hat: 'pothelmet',
      top: { id: 'fieldjacket', colors: { main: '#8e9468' } },
      bottom: { id: 'cargo', colors: { main: '#8e9468', pocket: '#80865c' } },
      boots: { id: 'combat', colors: { main: '#2c261d', cap: '#1f1b15' } },
      harness: 'flakvest',
      neck: 'dogtags',
      back: 'rifle',
    },
  },
  // out past the break before the sun is up, and late for work again
  Surfer: {
    features: 'long',
    build: 'athletic',
    colors: { skin: '#c98f62', hair: '#c9a05a', eyes: '#3a6a7a' },
    face: { brows: 'thin', mouth: 'smile', stubble: 'light' },
    parts: { hair: 'long', top: 'wetsuit', bottom: 'wetsuit', neck: 'toothnecklace' },
  },
  // can join anything to anything, and has the scars to say so
  Welder: {
    features: 'square',
    build: 'heavy',
    colors: { skin: '#b98a62', hair: '#2a2420', eyes: '#3a2a1c' },
    face: { brows: 'thick', mouth: 'neutral', stubble: 'heavy' },
    condition: 'worn',
    parts: { hair: 'buzz', mask: 'weldmask', top: 'coverall', bottom: 'coverall', boots: 'workboots', gloves: 'work', harness: 'smithapron' },
  },
  // lifts the anvil twice nightly, three times on Saturdays
  Strongman: {
    features: 'broad',
    build: 'heavy',
    colors: { skin: '#e2b392', hair: '#2a1c12', eyes: '#4a5a3a' },
    face: { brows: 'thick', mouth: 'smile' },
    parts: { beard: 'moustache', top: { id: 'tank', colors: { main: '#f1efe8' } }, bottom: 'tights', boots: { id: 'tall', colors: { main: '#2a1c12' } }, gloves: 'bracers' },
  },
  // nobody at the office has noticed the resemblance
  Hero: {
    features: 'square',
    build: 'athletic',
    colors: { skin: '#d9a57e', hair: '#1c1512', eyes: '#3a5a7a' },
    face: { brows: 'thick', mouth: 'neutral' },
    parts: { hair: 'quiff', mask: { id: 'domino', colors: { main: '#3a2f5c', trim: '#3a2f5c', ribbon: '#3a2f5c', gem: '#e6e8ea' } }, top: { id: 'bodysuit', colors: { main: '#2f6f5e', side: '#3a2f5c', glow: '#e6e8ea' } }, bottom: { id: 'tights', colors: { main: '#3a2f5c', tights: '#2f6f5e', band: '#e6e8ea' } }, boots: { id: 'tall', colors: { main: '#3a2f5c' } }, gloves: { id: 'long', colors: { main: '#3a2f5c' } }, cape: { id: 'classic', colors: { main: '#3a2f5c', lining: '#e6e8ea' } } },
  },
};
