import { Matrix4, Quaternion, Vector3 } from 'three';
import { faceInfo } from '../body/body';
import type { FlexoidConfig } from '../config';
import { FINGERS, Skin } from '../core/bones';
import { LoftOpts, Sink, sweep } from '../core/builder';
import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import { ball, box, cyl, facing, lathe, xf } from '../core/prims';
import { TubeName } from '../core/rig';
import { Tube } from '../core/tube';
import { backScale, baldric, onTorso, Pt, ribbon, slung, smooth as along, stand as backStand, torsoSkin } from './back';
import { topGap } from './capes';
import { digit, fingerLame, gloveCovers, GROW, hand as handGlove, handScale, PALM, sideBone } from './gloves';
import { BootSpec, bootCovers, collar, heelCounter, lugs, onShaft, onUpper, rimLine, shaft, shaftBand, shaftGap, shell, shoe, sole as bootSole, soleTop, toeCap, treadBars, UNDER, upper } from './boots';
import { legLines, tailoring } from './bottoms';
import { BREAST_POCKETS, breastPocket, FRONT_POCKETS, SEAT_POCKETS } from './pockets';
import { armGap, belt, frame, Gap, hipSkin, legGap, mixSkin, on, shinGap, slab, strap as gearStrap, waistGap, Y } from './gear';
import { fromFront, hairOffsetAt, noseAt, onHead, smooth, stand } from './hair';
import * as G from './glasses';
import { gapOf, hoop, meridian, overTop } from './hats';
import { armCover, bodice, bustLines, collarTrim, cuffs, Fit, fitted, fittedSleeves, frontEdges, Line, neckline, torsoCover } from './tops';
import { bent, block as cut, holster, holsterFrame, pocket } from './things';
import { DATAPAD, drawProp, PALM as HELD_PALM } from '../props';
import { hangs, loop } from './lie';
import { Ctx, registerPart } from './types';
import { drape, drapePhi, drapeSheet } from './drape';
import { BACK, band, creases, finer, FRONT, INK, LAYER, legCover, near, patch, ridge, rivets, seat, seatCover, trouserLegs, piping, shoulderCaps, shoulderLift, skinAt, Stroke, strokes, topEase, topLayer, torsoEase, torsoStrokes } from './util';
import { filed } from './worlds';


/**
 * Science fiction: space suits, powered armour, cyberpunk street wear and the
 * kit that goes with them. Hard panels with bevelled edges and drawn panel
 * lines, ribbed rubber at the joints, hoses, and lights in a `glow` channel
 * (recolour that one channel and a friendly suit turns hostile). A torn piece
 * has dead lights, panels missing over the ribbed under-suit and loose cables.
 */

const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
const _p = new Vector3();
const _n = new Vector3();

const GLOW = { label: 'Lights', color: '#45d6ff', kind: 'glow' } as const;
const PANEL_INK = { label: 'Panel lines', color: '#15171b', kind: 'felt' } as const;
const tubeOf = (c: Ctx, tube: Tube | TubeName): Tube => (typeof tube === 'string' ? c.t[tube] : tube);
const gapFn = (g: number | Gap): Gap => (typeof g === 'function' ? g : () => g);

/** The channel a light is drawn in: lit, or `dead` (a dark one of the same part) once the piece is torn, and for the odd lamp of a ragged one. */
export function lit(c: Ctx, dead: string, n = 0): string {
  return c.torn || (c.ragged && c.rand(40 + n) < 0.3) ? dead : 'glow';
}
/** True when a torn piece has lost its n-th optional bit. */
export const lost = (c: Ctx, n: number, chance = 0.5): boolean => c.torn && c.rand(n) < chance;

/** A ribbed rubber joint round a tube: rounded ribs with sharp valleys, about `pitch` metres apart. */
export function bellows(c: Ctx, channel: string, tube: Tube | TubeName, t0: number, t1: number, base: number | Gap, depth = 0.006, pitch = 0.015, o: Partial<LoftOpts> = {}): void {
  const tb = tubeOf(c, tube);
  const g = gapFn(base);
  const n = Math.max(2, Math.round(((t1 - t0) * tb.length) / pitch));
  const ks: number[] = [];
  for (let i = 0; i <= n * 4; i++) ks.push(i / (n * 4));
  c.loft(channel, tb, { from: t0, to: t1, ks, offset: (k, th, t) => g(th, t) + depth * Math.pow(Math.abs(Math.sin(Math.PI * k * n)), 0.6), ...o });
}

interface PanelOpts {
  /** How far the face stands above `base`. */
  thick?: number;
  /** Width of the bevel along the tube (metres); round it the bevel is one column wide. */
  bevel?: number;
  rows?: number;
  cols?: number;
  /** Extra height over the face: u runs across (0..1), k along. */
  shape?: (u: number, k: number) => number;
}

/** A hard panel on a tube: a flat face with bevelled edges that sink into whatever is under it. */
export function panel(c: Ctx, channel: string, tube: Tube | TubeName, t0: number, t1: number, th0: number, th1: number, base: number | Gap, o: PanelOpts = {}): void {
  const tb = tubeOf(c, tube);
  const g = gapFn(base);
  const thick = o.thick ?? 0.005;
  const len = Math.abs(t1 - t0) * tb.length;
  const bt = Math.min(0.3, (o.bevel ?? 0.005) / Math.max(1e-4, len));
  const rows = o.rows ?? Math.max(1, Math.round(len / 0.035));
  const ks = [0, bt];
  for (let i = 1; i < rows; i++) ks.push(lerp(bt, 1 - bt, i / rows));
  ks.push(1 - bt, 1);
  const cols = c.n(o.cols ?? 6);
  c.loft(channel, tb, {
    from: Math.min(t0, t1),
    to: Math.max(t0, t1),
    theta: [th0, th1],
    ks,
    cols: o.cols ?? 6,
    offset: (k, th, t) => {
      const u = (th - th0) / (th1 - th0);
      const e = Math.min(1, Math.min(u, 1 - u) * cols + 1e-6) * Math.min(1, Math.min(k, 1 - k) / bt + 1e-6);
      return g(th, t) - 0.003 + (thick + 0.003) * e + (o.shape ? o.shape(u, k) * e : 0);
    },
  });
}

/** A band whose cross-section is drawn point by point: `prof` lists [k, height] along it. */
function profiled(c: Ctx, channel: string, tube: Tube | TubeName, t0: number, t1: number, base: number | Gap, prof: [number, number][], o: Partial<LoftOpts> = {}): void {
  const g = gapFn(base);
  const hs = new Map(prof);
  c.loft(channel, tubeOf(c, tube), { from: t0, to: t1, ks: prof.map((q) => q[0]), offset: (k, th, t) => g(th, t) + (hs.get(k) ?? 0), ...o });
}
/** The usual machined ring: two shoulders and a groove. */
const RING: [number, number][] = [[0, 0], [0.1, 1], [0.36, 1], [0.44, 0.6], [0.56, 0.6], [0.64, 1], [0.9, 1], [1, 0]];
const ring = (h: number): [number, number][] => RING.map(([k, v]) => [k, v * h]);

/** A flat strip (a light, a tape) lying on a tube along a path of [t, theta]; it sits from `off` to `off + thick`. */
export function strip(c: Ctx, channel: string, tube: Tube | TubeName, path: (f: number) => [number, number], off: number | Gap, halfW = 0.004, n = 12, thick = 0.0024): void {
  const tb = tubeOf(c, tube);
  const g = gapFn(off);
  const lift = tb === c.t.torso ? shoulderLift(c) : null;
  const pts: Pt[] = [];
  const skins: Skin[] = [];
  for (let i = 0; i <= n; i++) {
    const [t, th] = path(i / n);
    tb.surf(t, th, _p, _n);
    pts.push({ p: _p.clone().addScaledVector(_n, g(th, t) + (lift ? lift(th, t) : 0)), n: _n.clone() });
    skins.push(skinAt(tb, t));
  }
  ribbon(c.m(channel), pts, halfW, thick, (q) => {
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i <= n; i++) {
      const dd = q.distanceToSquared(pts[i].p);
      if (dd < bd) (bd = dd), (best = i);
    }
    return skins[best];
  });
}

/** Panel lines: the outline of a rectangle on a tube, and loose lines, drawn as even strokes. */
export function lines(c: Ctx, channel: string, tube: Tube | TubeName, off: number | Gap, list: Stroke[], width = 0.0017): void {
  strokes(c, channel, tube, off, list, { taper: false, width });
}
const rect = (t0: number, t1: number, a0: number, a1: number): Stroke[] => [[t0, t0, a0, a1], [t1, t1, a0, a1], [t0, t1, a0, a0], [t0, t1, a1, a1]];

/** A hose or cable through some points; `ribs` corrugates it. */
function hose(sink: Sink, keys: Vector3[], r: number, skin: Skin | ((p: Vector3, f: number) => Skin), ribs = true, sub = 4): void {
  const pts = smooth(keys, sub);
  const n = pts.length - 1;
  sweep(sink, pts, ribs ? (f) => r * (1 + 0.16 * Math.cos(Math.round(f * n) * Math.PI)) : r, skin, { caps: true, cols: 6 });
}

/** A pipe stub standing on a surface: a flange, a neck and an open mouth. */
export function port(sink: Sink, pos: Vector3, dir: Vector3, r: number, len: number, skin: Skin, cols = 10): void {
  lathe(sink, [[r * 1.3, 0], [r * 1.3, len * 0.3], [r, len * 0.4], [r, len], [r * 0.65, len], [r * 0.65, len * 0.5]], stand(pos, dir, [1, 1, 1], Math.abs(dir.z) > 0.9 ? Y : Z), skin, { cols });
}

/** A status light: a bezel with a lens set in it. */
export function lamp(c: Ctx, at: Pt, up: Vector3, w: number, h: number, skin: Skin, housing: string, glow: string, d = 0.004): void {
  slab(c.m(housing), at, up, w + 0.007, h + 0.007, d, skin, { square: 0.86, rows: 4, cols: 8 });
  slab(c.m(glow), { p: at.p.clone().addScaledVector(at.n, d * 0.8), n: at.n }, up, w, h, d * 0.55, skin, { square: 0.8, rows: 4, cols: 8 });
}

/** A bevelled block lying on a surface (squarer than a pouch). */
export function block(sink: Sink, at: Pt, up: Vector3, w: number, h: number, d: number, skin: Skin, square = 0.87): void {
  slab(sink, at, up, w, h, d, skin, { square, rows: 6, cols: 12 });
}

/** A point in the frame of something lying on a surface: x across, y up, z out. */
const inFrame = (m: Matrix4) => (x: number, y: number, z = 0): Vector3 => new Vector3(x, y, z).applyMatrix4(m);

/** Gap for things on an arm, also over this file's tops (the shared armGap knows the classic tops by name). */
function armOver(c: Ctx, fore = false, gloves = true): number {
  let g = armGap(c, fore);
  if (c.has('top', 'outer')) g = Math.max(g, LAYER.outer + 0.007);
  else if (c.has('top', 'sleeves')) g = Math.max(g, LAYER.top + 0.006);
  if (fore && gloves && c.wears('gloves')?.id === 'eva') g = Math.max(g, 0.03);
  return g;
}
/** The same for a leg: `low` is at or below the knee. */
function legOver(c: Ctx, low = false): number {
  let g = low ? shinGap(c) : legGap(c, low);
  const b = c.wears('bottom')?.id;
  if (b === 'eva') g = Math.max(g, 0.032);
  else if (b === 'exolegs') g = Math.max(g, 0.027);
  if (low && ['magboots', 'sabatons'].includes(c.wears('boots')?.id ?? '')) g = Math.max(g, 0.03);
  return g;
}

// ---- tops ----------------------------------------------------------------------------

registerPart({
  id: 'spacesuit',
  slot: 'top',
  ...filed('scifi'),
  label: 'EVA suit',
  tags: ['armor', 'thicksleeves'],
  channels: {
    main: { label: 'Shell', color: '#e6e3da', kind: 'cloth' },
    joint: { label: 'Bellows & hoses', color: '#6c747d', kind: 'rubber' },
    metal: { label: 'Rings & control box', color: '#a3abb5', kind: 'metal' },
    patch: { label: 'Patch & stripes', color: '#c8452f', kind: 'cloth' },
    glow: GLOW,
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const AL = arm.length;
    const A = LAYER.armor + 0.004;
    const ease = torsoEase(c, 0.7, t.m('hips'), t.m('chest'), 0.024);
    const fit: Fit = (th, tt) => A + ease(th, tt);
    const ringT = t.m('neckBase', -0.014);
    const w0 = t.m('belt', 0.014);
    const w1 = t.m('waist', 0.045);
    const chest = c.rigid('Chest');
    // hard upper torso, the waist bellows, and the hip section the legs lock into
    c.loft('main', 'torso', { from: w1 - 0.012 / L, to: ringT, rows: 34, cols: 32, lipStart: 0.012, offset: (_k, th, tt) => fit(th, tt) });
    bellows(c, 'joint', 'torso', w0, w1, (th, tt) => fit(th, tt) - 0.009, 0.007, 0.021, { cols: 32 });
    c.loft('main', 'torso', { from: t.m('hips', 0.02), to: w0 + 0.014 / L, steps: 5, cols: 32, lipStart: 0.01, lipEnd: 0.01, offset: (_k, th, tt) => fit(th, tt) - 0.002 });
    profiled(c, 'metal', 'torso', w0 - 0.006 / L, w0 + 0.02 / L, (th, tt) => fit(th, tt) - 0.002, ring(0.0065), { cols: 32 });
    // the neck ring a helmet locks onto, and the rubber dam that closes it to the neck
    profiled(c, 'metal', 'torso', ringT - 0.016 / L, ringT + 0.028 / L, A - 0.002, [[0, 0], [0.08, 0.02], [0.34, 0.024], [0.44, 0.017], [0.56, 0.017], [0.66, 0.024], [0.92, 0.022], [1, 0.006]], { cols: 32 });
    c.loft('joint', 'torso', { from: ringT + 0.024 / L, to: ringT + 0.04 / L, steps: 3, cols: 24, offset: (k) => lerp(A + 0.008, 0.0055, k) });
    // seams: round the arm openings, across the chest, down the back
    lines(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0012, [
      [t.m('chest', 0.055), t.m('chest', 0.055), FRONT - 0.95, FRONT + 0.95],
      [t.m('shoulder', -0.03), t.m('shoulder', -0.03), BACK - 1.0, BACK + 1.0],
      [w1 + 0.01 / L, t.m('shoulder', -0.03), BACK, BACK],
    ]);
    // the control box on the chest: a display, three keys, a dial, and two hose ports underneath
    const by = c.d.chestY + 0.03;
    const tb = t.tOf(by);
    const k = clamp(t.ring(t.m('chest')).r[0] / 0.2, 0.8, 1.25);
    const bw = 0.176 * k;
    const bh = 0.108;
    const bd = 0.028;
    const bx = on(t, tb, FRONT, fit(FRONT, tb) - 0.004);
    block(c.m('metal'), bx, Y, bw, bh, bd, chest, 0.93);
    const m = frame(bx, Y, bd);
    const P = inFrame(m);
    const face = (x: number, y: number): Pt => ({ p: P(x, y, -0.002), n: bx.n });
    lamp(c, face(-0.022 * k, 0.02), Y, 0.064 * k, 0.022, chest, 'joint', lit(c, 'joint', 0));
    for (let i = 0; i < 3; i++) lamp(c, face((-0.046 + i * 0.024) * k, -0.02), Y, 0.012, 0.012, chest, 'joint', i === 2 ? 'patch' : lit(c, 'joint', 1 + i), 0.0045);
    lathe(c.m('joint'), [[0.016, 0], [0.016, 0.007], [0.012, 0.012], [0, 0.012]], stand(P(0.046 * k, -0.004, -0.002), bx.n, [1, 1, 1], Y), chest, { cols: 10 });
    box(c.m('patch'), m.clone().multiply(new Matrix4().makeTranslation(0.046 * k, -0.004, 0.011)), [0.004, 0.024, 0.004], chest);
    const skin = torsoSkin(c);
    for (const s of [1, -1]) {
      const root = P(s * bw * 0.3, -bh / 2 + 0.006, -bd * 0.8);
      const dir = new Vector3(s * 0.45, -1, 0.1).normalize();
      port(c.m('metal'), root, dir, 0.011, 0.024, chest);
      const tip = root.clone().addScaledVector(dir, 0.02);
      // one hose of a torn suit has come away and hangs from its port
      const loose = s > 0 && c.torn;
      const th = FRONT - s * 0.62;
      const end = on(t, w0 + 0.03 / L, th, fit(th, w0) + 0.004);
      const keys = loose
        ? [tip, tip.clone().add(new Vector3(s * 0.016, -0.03, 0.022)), tip.clone().add(new Vector3(s * 0.024, -0.085, 0.03)), tip.clone().add(new Vector3(s * 0.012, -0.135, 0.022))]
        : [tip, tip.clone().addScaledVector(dir, 0.03).add(new Vector3(0, 0, 0.012)), on(t, lerp(tb, w0, 0.6), th, fit(th, lerp(tb, w0, 0.6)) + 0.02).p, end.p.clone().add(new Vector3(0, 0.012, 0.004))];
      hose(c.m('joint'), keys, 0.0085, loose ? chest : (p) => skin(p));
      port(c.m('metal'), end.p.clone().add(new Vector3(0, -0.014, -0.004)), new Vector3(0, 1, 0.12).normalize(), 0.011, 0.02, skinAt(t, w0));
    }
    // mission patch on the left breast, a name tape on the right
    const pf = (_k: number, th: number, tt: number) => fit(th, tt);
    patch(c, 'patch', 'torso', t.tOf(by + 0.072), t.tOf(by + 0.126), FRONT - 0.78, FRONT - 0.34, pf, 0.0018, 4);
    patch(c, 'metal', 'torso', t.tOf(by + 0.088), t.tOf(by + 0.112), FRONT + 0.3, FRONT + 0.8, pf, 0.0014, 3);
    // arms: hard segments between bellows at the shoulder and the elbow, a locking ring at the wrist
    const S = 0.021;
    shoulderCaps(c, 'main', S, () => ringT, true);
    const sh = arm.m('shoulder');
    const el = arm.m('elbow');
    const wr = arm.m('wrist', -0.012);
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      c.loft('main', tube, { from: 0, to: sh + 0.02 / AL, offset: S - 0.002, lipEnd: 0.007, rows: 24 });
      bellows(c, 'joint', tube, sh + 0.012 / AL, sh + 0.072 / AL, S - 0.007, 0.0075, 0.015);
      c.loft('main', tube, { from: sh + 0.064 / AL, to: el - 0.048 / AL, rows: 24, lipStart: 0.008, lipEnd: 0.008, offset: (q) => S + 0.003 * Math.sin(Math.PI * q) });
      bellows(c, 'joint', tube, el - 0.056 / AL, el + 0.056 / AL, S - 0.007, 0.0075, 0.016);
      c.loft('main', tube, { from: el + 0.048 / AL, to: wr - 0.018 / AL, rows: 24, lipStart: 0.008, lipEnd: 0.008, offset: (q) => S + 0.002 - 0.003 * q });
      profiled(c, 'metal', tube, wr - 0.03 / AL, wr + 0.004 / AL, S - 0.006, ring(0.008));
      c.loft('joint', tube, { from: wr, to: arm.m('wrist', 0.004), steps: 3, offset: (q) => lerp(S - 0.002, 0.0055, q) });
      // rank stripes round the upper arm, a checklist window on the left forearm
      const b0 = arm.m('bicep', 0.01);
      for (const dx of [0, 0.022]) band(c, 'patch', tube, b0 + dx / AL, b0 + (dx + 0.013) / AL, S + 0.0035, 0.0012, { steps: 3 });
      lines(c, 'ink', tube, S + 0.003, [[el + 0.07 / AL, el + 0.07 / AL, 0, TAU]]);
      if (sgn > 0) {
        const f0 = el + 0.09 / AL;
        const f1 = wr - 0.05 / AL;
        panel(c, 'metal', tube, f0, f1, 90 * DEG - 0.55, 90 * DEG + 0.55, S, { thick: 0.005 });
        panel(c, lit(c, 'joint', 5), tube, lerp(f0, f1, 0.18), lerp(f0, f1, 0.82), 90 * DEG - 0.32, 90 * DEG + 0.32, S + 0.005, { thick: 0.0015, bevel: 0.002 });
      }
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('neckBase', 0.006)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'bodysuit',
  slot: 'top',
  ...filed('scifi'),
  label: 'Pilot bodysuit',
  tags: ['skintight', 'sleeves'],
  channels: {
    main: { label: 'Suit', color: '#262b36', kind: 'rubber' },
    side: { label: 'Side panels', color: '#8a2f3a', kind: 'cloth' },
    trim: { label: 'Collar, cuffs & flex', color: '#14161b', kind: 'rubber' },
    glow: GLOW,
    ink: { label: 'Panel lines', color: '#0c0d10', kind: 'felt' },
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const AL = arm.length;
    const O = LAYER.top - 0.003;
    const hem = t.m('hips', 0.03);
    const neck: Line = () => t.m('neckBase', 0.006);
    bodice(c, 'main', hem, neck, O);
    // contrast panels down the flanks, from the hip to the armpit
    for (const s of [0, Math.PI]) c.loft('side', 'torso', { from: hem + 0.004 / L, to: t.m('chest', 0.03), theta: [s - 0.5, s + 0.5], rows: 26, cols: 6, offset: (_k, th) => O + 0.0012 * Math.min(1, (0.5 - Math.abs(th - s)) * 12) });
    // a raised collar, closed at the throat
    c.loft('trim', 'torso', { from: t.m('neckBase', -0.016), to: t.m('neckMid', 0.016), steps: 6, lipEnd: 0.004, cols: 24, offset: (k) => lerp(O + 0.0015, 0.0052, smoothstep(0, 0.45, k)) });
    const g = lit(c, 'trim');
    // lines that follow the body: under the chest, down the stomach, in to the hips; shoulder blades and spine behind
    const w = t.m('waist');
    lines(c, 'ink', 'torso', O + 0.0008, [[hem + 0.01 / L, t.m('neckBase', -0.018), FRONT, FRONT], [hem + 0.01 / L, t.m('shoulder', 0.01), BACK, BACK]], 0.0015);
    // (under a bust where there is one, not across it)
    const under = c.rig.bust ? t.tOf(c.rig.bust.foldY - 0.006) : t.m('chest', -0.07);
    torsoStrokes(c, 'ink', O + 0.0008, [
      [under, under + 0.025 / L, 0.06, 0.95],
      [w + 0.045 / L, w - 0.03 / L, 0.4, 0.34],
      [w - 0.03 / L, hem + 0.03 / L, 0.34, 0.75],
      [t.m('chest', 0.07), t.m('shoulder', 0.012), 0.55, 0.3],
    ], { taper: false, width: 0.0015, bow: 0.004 });
    torsoStrokes(c, 'ink', O + 0.0008, [
      [t.m('chest', 0.06), t.m('chest', -0.05), 0.2, 0.62],
      [t.m('chest', -0.05), w + 0.0 / L, 0.62, 0.3],
      [w, hem + 0.03 / L, 0.3, 0.8],
    ], { taper: false, width: 0.0015, bow: 0.004 }, BACK);
    // piping: from the collar down either side of the chest and out along the edge of the side panels
    for (const s of [1, -1]) {
      strip(c, g, 'torso', (f) => [lerp(t.m('neckBase', -0.02), t.m('chest', -0.04), f), FRONT + s * lerp(0.26, 0.5, f * f)], O + 0.0006, 0.0038, 8);
      strip(c, g, 'torso', (f) => [lerp(t.m('chest', -0.04), hem + 0.05 / L, f), FRONT + s * lerp(0.5, 1.02, Math.sin((f * Math.PI) / 2))], O + 0.0008, 0.0038, 10);
      strip(c, g, 'torso', (f) => [lerp(t.m('shoulder', -0.02), w, f), BACK + s * lerp(0.5, 0.2, f)], O + 0.0006, 0.0038, 8);
    }
    const wrist = arm.m('wrist', -0.01);
    const sl = fitted(c, O + 0.0005, { tight: 0.0048, slack: 0.0006 });
    fittedSleeves(c, 'main', wrist, sl, { neck, lip: 0.004 });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      const el = arm.m('elbow');
      // a stripe along the top of the arm with a lit edge, flex ribbing behind the elbow, drawn seams
      c.loft('side', tube, { from: arm.m('shoulder', 0.03), to: wrist - 0.04 / AL, theta: [90 * DEG - 0.3, 90 * DEG + 0.3], rows: 24, cols: 4, offset: (_k, th, tt) => sl(th, tt) + 0.001 * Math.min(1, (0.3 - Math.abs(th - 90 * DEG)) * 14) });
      strip(c, g, tube, (f) => [lerp(arm.m('shoulder', 0.03), wrist - 0.04 / AL, f), 90 * DEG - 0.4], (th, tt) => sl(th, tt) + 0.0006, 0.0038, 12);
      bellows(c, 'trim', tube, el - 0.03 / AL, el + 0.036 / AL, (th, tt) => sl(th, tt) + 0.0004, 0.0026, 0.011, { theta: [115 * DEG, 245 * DEG], cols: 6 });
      lines(c, 'ink', tube, sl, [[arm.m('shoulder', 0.018), arm.m('shoulder', 0.018), 0, TAU], [arm.m('bicep', 0.03), arm.m('bicep', 0.045), 200 * DEG, 340 * DEG], [el + 0.06 / AL, el + 0.075 / AL, -30 * DEG, 60 * DEG]], 0.0014);
    });
    if (!c.ragged) cuffs(c, 'trim', wrist, sl(0, wrist) + 0.0004, 0.03, 0.0026);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('neckBase', 0.0)), ...armCover(c.t.armL.m('wrist', -0.01))],
});

/** An angular armour cap over the point of a shoulder. */
function shoulderCap(c: Ctx, channel: string, sgn: number, R: number, skin: Skin, lift = 0.012): void {
  const d = c.d;
  ball(c.m(channel), xfm([sgn * (d.shX + 0.006), d.shoulderY + lift, 0], -sgn * 0.3, [R * 1.14, R * 0.9, R * 1.2]), skin, {
    rows: 8,
    cols: 12,
    warp: (q) => {
      // chamfered rather than round, and cut off flat underneath
      q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y) * 1.08, Math.abs(q.z), 0.74));
      if (q.y < 0) q.y *= 0.35;
    },
  });
}
/** Position, a roll about z, and a scale. */
const xfm = (p: [number, number, number], rz: number, s: [number, number, number]): Matrix4 => new Matrix4().makeTranslation(p[0], p[1], p[2]).multiply(new Matrix4().makeRotationZ(rz)).scale(new Vector3(s[0], s[1], s[2]));

registerPart({
  id: 'exo',
  slot: 'top',
  ...filed('scifi'),
  label: 'Exo armour',
  tags: ['armor', 'thicksleeves'],
  channels: {
    main: { label: 'Plates', color: '#66727f', kind: 'metal' },
    trim: { label: 'Frame & spine', color: '#2b3038', kind: 'metal' },
    under: { label: 'Under-suit', color: '#1c1e22', kind: 'rubber' },
    accent: { label: 'Markings', color: '#d98a2b', kind: 'plastic' },
    glow: GLOW,
    ink: PANEL_INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const AL = arm.length;
    const d = c.d;
    const U = LAYER.top - 0.003;
    const A = LAYER.armor - 0.005;
    const hem = t.m('hips', 0.03);
    const belt = t.m('belt', 0.012);
    const ribs = t.m('ribs', 0.0);
    const neck: Line = () => t.m('neckBase', 0.0);
    const chest = c.rigid('Chest');
    // the under-suit: ribbed at the waist, the neck and the elbows
    c.loft('under', 'torso', { from: hem, to: belt + 0.004 / L, steps: 5, lipStart: 0.007, offset: U });
    bellows(c, 'under', 'torso', belt, ribs + 0.012 / L, U, 0.004, 0.013, { cols: 32 });
    c.loft('under', 'torso', { from: () => ribs + 0.008 / L, to: neck, rows: 14, offset: U });
    bellows(c, 'under', 'torso', t.m('neckBase', -0.008), t.m('neckMid', 0.012), 0.003, 0.003, 0.009, { cols: 20 });
    const wrist = arm.m('wrist', -0.012);
    const usl = fitted(c, U, { tight: 0.003, slack: 0.002 });
    fittedSleeves(c, 'under', wrist, usl, { neck });
    // cuirass: two slabs of chest either side of a channel that holds the core
    const lower = (th: number) => t.m('ribs', -0.014 + 0.045 * near(th, FRONT, 1.0) + 0.03 * near(th, BACK, 0.9));
    const c1 = t.m('collar', 0.006);
    const pecLo = t.m('chest', -0.1);
    const pecHi = t.m('shoulder', -0.005);
    const plate: Fit = (th, tt) => {
      const pec = Math.sqrt(near(th, FRONT + 0.5, 0.5) + near(th, FRONT - 0.5, 0.5)) * smoothstep(pecLo, pecLo + 0.03 / L, tt) * (1 - smoothstep(pecHi - 0.03 / L, pecHi, tt));
      const blade = Math.sqrt(near(th, BACK + 0.55, 0.45) + near(th, BACK - 0.55, 0.45)) * smoothstep(pecLo + 0.02 / L, pecLo + 0.05 / L, tt) * (1 - smoothstep(pecHi - 0.03 / L, pecHi, tt));
      return A + 0.009 * pec + 0.005 * blade;
    };
    c.loft('main', 'torso', { from: lower, to: c1, steps: 18, cols: 52, lipStart: 0.01, lipEnd: 0.008, offset: (_k, th, tt) => plate(th, tt) });
    const edge: Fit = (th, tt) => plate(th, tt) + 0.0012;
    torsoStrokes(c, 'ink', edge, [
      [t.m('chest', -0.085), t.m('chest', -0.085), 0.16, 0.98],
      [t.m('chest', -0.085), t.m('shoulder', -0.02), 0.98, 0.9],
      [t.m('shoulder', -0.02), t.m('shoulder', -0.02), 0.9, 0.2],
    ], { taper: false, width: 0.0018 });
    torsoStrokes(c, 'ink', edge, [[t.m('chest', -0.07), t.m('shoulder', -0.03), 0.16, 0.16], [t.m('chest', -0.06), t.m('chest', -0.06), 0.2, 0.95]], { taper: false, width: 0.0018 }, BACK);
    // the core: a lit hexagon in the breastbone, and a painted flash on the left chest
    const tc = t.m('chest', -0.01);
    const core = on(t, tc, FRONT, plate(FRONT, tc) - 0.001);
    const cm = stand(core.p, core.n, [1, 1, 1], Y);
    lathe(c.m('trim'), [[0.034, 0], [0.034, 0.008], [0.026, 0.012], [0.024, 0.007]], cm, chest, { cols: 6 });
    lathe(c.m(lit(c, 'under', 0)), [[0.024, 0.006], [0.018, 0.0095], [0, 0.0095]], cm, chest, { cols: 6 });
    panel(c, 'accent', 'torso', t.m('chest', 0.01), t.m('chest', 0.04), FRONT - 0.92, FRONT - 0.42, (th, tt) => plate(th, tt), { thick: 0.0018, bevel: 0.003 });
    // stomach: three lames, each lapping the one below, between the struts of the frame
    for (let i = 0; i < 3; i++) {
      if (i === 1 && lost(c, 2)) continue;
      const a = lerp(belt + 0.006 / L, ribs + 0.022 / L, i / 3);
      const b = lerp(belt + 0.006 / L, ribs + 0.022 / L, (i + 1) / 3) + 0.008 / L;
      const w = 0.6 + 0.09 * i;
      panel(c, 'main', 'torso', a, b, FRONT - w, FRONT + w, U + 0.004, { thick: 0.007 + 0.0025 * i, cols: 10, bevel: 0.006 });
    }
    for (const s of [0, Math.PI]) {
      panel(c, 'trim', 'torso', belt - 0.012 / L, ribs + 0.03 / L, s - 0.2, s + 0.2, U + 0.004, { thick: 0.009, cols: 6, rows: 4 });
      const ps = on(t, lerp(belt, ribs, 0.5), s, U + 0.014);
      lathe(c.m('main'), [[0.013, 0], [0.013, 0.004], [0.008, 0.007], [0, 0.007]], stand(ps.p, ps.n, [1, 1, 1], Y), skinAt(t, lerp(belt, ribs, 0.5)), { cols: 8 });
    }
    profiled(c, 'trim', 'torso', belt - 0.022 / L, belt + 0.006 / L, U + 0.003, ring(0.0075), { cols: 32 });
    // spine: a stack of segments up the back to a power unit between the shoulder blades
    const s0 = belt + 0.01 / L;
    const s1 = t.m('chest', -0.075);
    for (let i = 0; i < 4; i++) {
      const a = lerp(s0, s1, i / 4);
      panel(c, 'trim', 'torso', a, a + (s1 - s0) / 4 - 0.007 / L, BACK - 0.19, BACK + 0.19, U + 0.004, { thick: 0.011, cols: 6, rows: 1, bevel: 0.007 });
    }
    const py = d.chestY + 0.075;
    const pu = on(t, t.tOf(py), BACK, plate(BACK, t.tOf(py)) - 0.004);
    block(c.m('trim'), pu, Y, 0.12, 0.13, 0.012, chest, 0.9);
    const pm = inFrame(frame(pu, Y, 0.012));
    for (const s of [1, -1]) slab(c.m(lit(c, 'under', 1)), { p: pm(s * 0.032, 0.008, -0.001), n: pu.n }, Y, 0.014, 0.078, 0.003, chest, { square: 0.8, rows: 4, cols: 8 });
    box(c.m('accent'), frame({ p: pm(0, -0.045, 0.001), n: pu.n }, Y), [0.07, 0.01, 0.004], chest);
    // a collar guard, standing clear of the neck and open under the chin
    if (!lost(c, 3, 0.3))
      c.loft('main', 'torso', {
        from: t.m('collar', 0.0),
        to: (th) => t.m('neckBase', 0.012 + 0.03 * near(th, BACK, 1.9)),
        theta: [FRONT + 0.62, FRONT + TAU - 0.62],
        steps: 6,
        cols: 28,
        lipStart: 0.006,
        lipEnd: 0.007,
        offset: (k) => A - 0.004 + 0.024 * k * k,
      });
    // arms: lames and an angular cap on the shoulder, plates on the upper arm and forearm, a cop on the elbow
    const r = arm.ring(arm.m('shoulder')).r[2];
    const G = LAYER.top + 0.004;
    const el = arm.m('elbow');
    c.sides((side, sgn, bone) => {
      const tube = c.tube('arm', side);
      bellows(c, 'under', tube, el - 0.036 / AL, el + 0.036 / AL, (th, tt) => usl(th, tt) + 0.0004, 0.0032, 0.012);
      const gone = sgn < 0 && lost(c, 4, 0.6);
      const lame = (f0: number, f1: number, base: number) => c.loft('main', tube, { from: arm.m('shoulder', f0), to: arm.m('shoulder', f1), steps: 4, lipStart: 0.006, lipEnd: 0.007, offset: (k) => base + 0.007 * k * k });
      if (!gone) {
        shoulderCap(c, 'main', sgn, r + A + 0.012, mixSkin([bone('Deltoid'), 0.6], [bone('Shoulder'), 0.4]));
        lame(0.03, 0.09, A - 0.008);
      }
      lame(0.075, 0.125, A - 0.013);
      const u0 = arm.m('bicep', 0.0);
      const u1 = el - 0.05 / AL;
      panel(c, 'main', tube, u0, u1, -28 * DEG, 208 * DEG, G, { thick: 0.007, cols: 10, bevel: 0.007 });
      if (sgn > 0) panel(c, 'accent', tube, lerp(u0, u1, 0.2), lerp(u0, u1, 0.42), 30 * DEG, 150 * DEG, G + 0.007, { thick: 0.0014, bevel: 0.003 });
      const f0 = el + 0.052 / AL;
      const f1 = wrist - 0.028 / AL;
      if (!(sgn > 0 && lost(c, 5, 0.5))) {
        panel(c, 'main', tube, f0, f1, -42 * DEG, 222 * DEG, G, { thick: 0.008, cols: 10, bevel: 0.007, shape: (_u, k) => 0.004 * (1 - k) });
        panel(c, lit(c, 'under', 2 + (sgn > 0 ? 0 : 1)), tube, lerp(f0, f1, 0.16), lerp(f0, f1, 0.8), 90 * DEG - 0.13, 90 * DEG + 0.13, (_th, tt) => G + 0.008 + 0.004 * (1 - (tt - f0) / (f1 - f0)), { thick: 0.002, bevel: 0.003, cols: 2 });
        lines(c, 'ink', tube, G + 0.0095, [[lerp(f0, f1, 0.1), lerp(f0, f1, 0.9), 90 * DEG + 0.75, 90 * DEG + 0.6], [lerp(f0, f1, 0.1), lerp(f0, f1, 0.9), 90 * DEG - 0.75, 90 * DEG - 0.6]]);
      }
      profiled(c, 'trim', tube, wrist - 0.03 / AL, wrist + 0.002 / AL, G, ring(0.006));
      const ea = on(tube, el, 180 * DEG, G + 0.002);
      block(c.m('main'), ea, tube.axis, 0.07, 0.085, 0.016, skinAt(tube, el), 0.8);
      slab(c.m('trim'), { p: ea.p.clone().addScaledVector(ea.n, 0.014), n: ea.n }, tube.axis, 0.03, 0.036, 0.006, skinAt(tube, el), { square: 0.7, rows: 4, cols: 8 });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('neckBase', -0.004)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'cyberjacket',
  slot: 'top',
  ...filed('scifi'),
  label: 'Cyber jacket',
  tags: ['outer', 'open', 'thicksleeves'],
  channels: {
    main: { label: 'Jacket', color: '#23262d', kind: 'leather' },
    panel: { label: 'Pads, collar & cuffs', color: '#4a4f5a', kind: 'rubber' },
    shirt: { label: 'Tee', color: '#c9c8c0' },
    trim: { label: 'Zip & display frame', color: '#9aa0a8', kind: 'metal' },
    glow: { ...GLOW, color: '#ff3fa4', label: 'Light strips' },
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
    const hem = t.m('waist', -0.012);
    const g = lit(c, 'panel');
    // the tee underneath: only what shows in the opening and below the cropped hem
    const shirtNeck = neckline(c, 0.006);
    bodice(c, 'shirt', t.m('hips', 0.035), shirtNeck, S, [FRONT - gap - 0.5, FRONT + gap + 0.5], 28, 8);
    c.loft('shirt', 'torso', { from: t.m('hips', 0.035), to: hem + 0.03 / L, steps: 5, offset: S, lipStart: 0.007 });
    collarTrim(c, 'shirt', shirtNeck, S, 0.011);
    const line: Line = () => t.m('neckBase', -0.012);
    const th: [number, number] = [FRONT + gap, FRONT + TAU - gap];
    bodice(c, 'main', hem, line, O, th, 24);
    frontEdges(c, 'main', hem, line, gap, O, LAYER.top, undefined, 24);
    // a hard hem band with a light strip above it; zip tape and a strip of light down each edge
    band(c, 'panel', 'torso', hem - 0.002 / L, hem + 0.036 / L, O - 0.001, 0.0045, { theta: th });
    strip(c, g, 'torso', (f) => [hem + 0.047 / L, lerp(th[0] + 0.03, th[1] - 0.03, f)], O + 0.0008, 0.0038, 28);
    for (const s of [1, -1]) {
      piping(c, 'trim', 'torso', (f) => [lerp(hem + 0.004 / L, line(0) - 0.01 / L, f), FRONT + s * (gap + 0.02)], O + 0.0006, 0.0024, 12, 4);
      strip(c, g, 'torso', (f) => [lerp(hem + 0.05 / L, line(0) - 0.03 / L, f), FRONT + s * (gap + 0.085)], O + 0.0008, 0.0038, 12);
    }
    // seams: side seams, a yoke across the back with a light strip under it, a spine seam
    const yoke = t.m('shoulder', -0.05);
    lines(c, 'ink', 'torso', O + 0.001, [[hem + 0.04 / L, t.m('chest', 0.06), 0, 0], [hem + 0.04 / L, t.m('chest', 0.06), Math.PI, Math.PI], [yoke, yoke, BACK - 1.05, BACK + 1.05], [hem + 0.05 / L, yoke, BACK, BACK]]);
    strip(c, g, 'torso', (f) => [yoke - 0.014 / L, lerp(BACK - 0.8, BACK + 0.8, f)], O + 0.0008, 0.0038, 12);
    torsoStrokes(c, 'ink', O + 0.0005, [[t.m('chest', 0.07), t.m('chest', 0.03), 1.35, 0.8]]);
    // a breast panel with a status light
    const bp = t.m('chest', 0.0);
    panel(c, 'panel', 'torso', bp, bp + 0.05 / L, FRONT + 0.48, FRONT + 0.98, O, { thick: 0.003, cols: 6 });
    const dot = on(t, bp + 0.036 / L, FRONT + 0.6, O + 0.0035);
    slab(c.m(g), dot, Y, 0.016, 0.007, 0.002, c.rigid('Chest'), { square: 0.8, rows: 3, cols: 6 });
    // a high collar, standing higher on the left, open at the throat
    c.loft('main', 'torso', {
      from: t.m('neckBase', -0.034),
      to: (a) => t.m('neckBase', 0.008 + 0.036 * near(a, 0.35, 1.7) + 0.012 * near(a, BACK, 1.0)),
      theta: [FRONT + 0.46, FRONT + TAU - 0.3],
      steps: 6,
      cols: 26,
      lipStart: 0.004,
      lipEnd: 0.006,
      offset: (k) => O - 0.003 + 0.02 * Math.pow(k, 1.4),
    });
    strip(c, g, 'torso', (f) => {
      const a = lerp(FRONT + 0.5, FRONT + TAU - 0.34, f);
      return [t.m('neckBase', 0.008 + 0.036 * near(a, 0.35, 1.7) + 0.012 * near(a, BACK, 1.0)) - 0.012 / L, a];
    }, O - 0.003 + 0.02 * Math.pow(0.82, 1.4) + 0.0012, 0.0038, 26);
    const wrist = arm.m('wrist', -0.012);
    const sl = fitted(c, O - 0.004, { tight: 0.003, slack: 0.005, folds: 0.004 });
    fittedSleeves(c, 'main', wrist, sl, { ink: 'ink', neck: line });
    if (!c.ragged) cuffs(c, 'panel', wrist, sl(0, wrist) - 0.001, 0.036, 0.0055);
    const el = arm.m('elbow');
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      // padded shoulders, ribbed across; flex ribbing behind the elbows; a strip of light round the upper arm
      bellows(c, 'panel', tube, arm.m('shoulder', -0.022), arm.m('shoulder', 0.086), (a, tt) => sl(a, tt) + 0.001, 0.0062, 0.027, { theta: [8 * DEG, 172 * DEG], cols: 10 });
      bellows(c, 'panel', tube, el - 0.034 / AL, el + 0.04 / AL, (a, tt) => sl(a, tt) + 0.0004, 0.0035, 0.012, { theta: [118 * DEG, 242 * DEG], cols: 6 });
      strip(c, g, tube, (f) => [arm.m('shoulder', 0.1), lerp(-10, 190, f) * DEG], (a, tt) => sl(a, tt) + 0.0008, 0.0038, 12);
      if (sgn < 0) return;
      // the display on the left forearm
      const f0 = el + 0.075 / AL;
      const f1 = wrist - 0.045 / AL;
      panel(c, 'trim', tube, f0, f1, 90 * DEG - 0.62, 90 * DEG + 0.62, sl, { thick: 0.0045 });
      panel(c, lit(c, 'panel', 1), tube, lerp(f0, f1, 0.14), lerp(f0, f1, 0.86), 90 * DEG - 0.42, 90 * DEG + 0.42, (a, tt) => sl(a, tt) + 0.0045, { thick: 0.0014, bevel: 0.002 });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('collar', -0.025)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'flightsuit',
  slot: 'top',
  ...filed('scifi'),
  keeps: BREAST_POCKETS,
  label: 'Flight suit',
  tags: ['ease', 'sleeves'],
  channels: {
    main: { label: 'Suit', color: '#c06a2a', kind: 'cloth' },
    pocket: { label: 'Pockets & collar', color: '#a35a24', kind: 'cloth' },
    strap: { label: 'Harness', color: '#2c2e2b', kind: 'cloth' },
    metal: { label: 'Zip, rings & connector', color: '#a9adb3', kind: 'metal' },
    glow: GLOW,
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const AL = arm.length;
    const d = c.d;
    const O = LAYER.top + 0.001;
    const ease = torsoEase(c);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    const hem = t.m('hips', 0.012);
    const neck: Line = () => t.m('neckBase', -0.012);
    const chest = c.rigid('Chest');
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    // a stand collar, open at the throat; the zip from hem to collar with its pull
    c.loft('pocket', 'torso', { from: t.m('neckBase', -0.022), to: t.m('neckBase', 0.022), theta: [FRONT + 0.2, FRONT + TAU - 0.2], steps: 5, cols: 24, lipEnd: 0.004, offset: (k) => lerp(O + 0.001, 0.0075, k) });
    const zipTop = t.m('neckBase', -0.03);
    piping(c, 'metal', 'torso', (f) => [lerp(hem + 0.006 / L, zipTop, f), FRONT], (th, tt) => fit(th, tt) + 0.0006, 0.0032, 16, 4);
    lines(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0006, [[hem + 0.006 / L, zipTop, FRONT - 0.07, FRONT - 0.05], [hem + 0.006 / L, zipTop, FRONT + 0.07, FRONT + 0.05]], 0.0014);
    const pull = on(t, zipTop - 0.018 / L, FRONT, O + 0.004);
    box(c.m('metal'), frame(pull, Y), [0.008, 0.026, 0.004], skinAt(t, zipTop));
    // seams, and the cloth drawn in at an elastic waist
    const w = t.m('waist');
    lines(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0008, [[hem + 0.012 / L, t.m('chest', 0.07), 0, 0], [hem + 0.012 / L, t.m('chest', 0.07), Math.PI, Math.PI], [t.m('shoulder', -0.05), t.m('shoulder', -0.05), BACK - 1.05, BACK + 1.05]]);
    band(c, 'pocket', 'torso', w - 0.03 / L, w + 0.012 / L, 0, 0, { offset: (k, th, tt) => fit(th, tt) - 0.001 + 0.003 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    const gathers: Stroke[] = [];
    for (let i = 0; i < 14; i++) {
      const a = (i + 0.5) * (TAU / 14);
      if (Math.abs(a - FRONT) < 0.25) continue;
      gathers.push([w + 0.014 / L, w + (0.034 + 0.012 * (i % 3)) / L, a, a + 0.03], [w - 0.032 / L, w - (0.05 + 0.012 * ((i + 1) % 3)) / L, a + 0.1, a + 0.07]);
    }
    strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0004, gathers, { width: 0.0019 });
    bustLines(c, 'ink', fit, { gap: 0.08 });
    // slanted chest pockets with zips
    const pf = (_k: number, th: number, tt: number) => fit(th, tt);
    for (const s of [1, -1]) {
      patch(c, 'pocket', 'torso', t.m('chest', -0.085), t.m('chest', -0.005), FRONT + s * 0.3, FRONT + s * 0.86, pf, 0.0022, 5);
      piping(c, 'metal', 'torso', (f) => [t.m('chest', -0.012 - 0.022 * f), FRONT + s * lerp(0.34, 0.82, f)], (th, tt) => fit(th, tt) + 0.0026, 0.002, 6, 4);
      breastPocket(c, t.m('chest', -0.023), FRONT + s * 0.58, fit(FRONT + s * 0.58, t.m('chest', -0.023)));
    }
    // the harness: webbing from the waist over each shoulder and down the back, a chest strap with a quick release
    const skin = torsoSkin(c);
    const sY = d.shoulderY;
    const low = t.sOf(w) - sY;
    const web = (th: number, y: number, lift = 0): Pt => {
      const tt = t.tOf(y);
      const a = on(t, tt, th, fit(th, tt) + 0.0015 + lift);
      // stay off the ball of the shoulder
      const sx = a.p.x < 0 ? -d.shX : d.shX;
      const q = a.p.clone().sub(_p.set(sx, sY, 0));
      const R = arm.ring(arm.m('shoulder')).r[2] + O + 0.004;
      if (q.length() < R) a.p.copy(_p).addScaledVector(q.normalize(), R);
      return a;
    };
    const keys = [[-60, low], [-63, -0.2], [-64, -0.08], [-56, -0.008], [-24, 0.046], [22, 0.05], [54, 0.002], [62, -0.075], [62, -0.2], [60, low]];
    // (over a bust the webbing goes round a form, in shorter pieces: long ones go through it)
    const per = c.rig.bust ? 8 : 4;
    for (const sgn of [1, -1]) {
      const pts: Pt[] = [];
      for (let i = 0; i < keys.length - 1; i++) for (let j = 0; j < per; j++) pts.push(web(lerp(keys[i][0], keys[i + 1][0], j / per) * DEG, sY + lerp(keys[i][1], keys[i + 1][1], j / per)));
      pts.push(web(keys[9][0] * DEG, sY + low));
      if (sgn < 0) for (const q of pts) (q.p.x *= -1), (q.n.x *= -1);
      webbing(c.m('strap'), pts, 0.014, 0.0034, skin);
      // an adjuster on each strap, a ring where the chest strap crosses
      const a = pts[7.75 * per];
      box(c.m('metal'), frame(a, Y, 0.004), [0.034, 0.016, 0.005], chest);
    }
    const st: Pt[] = [];
    for (let i = 0; i <= 10; i++) st.push(web(lerp(62, 118, i / 10) * DEG, sY - 0.118, 0.003));
    webbing(c.m('strap'), st, 0.012, 0.0032, chest);
    const qr = st[5];
    const qm = stand(qr.p.clone().addScaledVector(qr.n, 0.003), qr.n, [1, 1, 1], Y);
    lathe(c.m('metal'), [[0.021, 0], [0.021, 0.006], [0.014, 0.009], [0.014, 0.006]], qm, chest, { cols: 12 });
    lathe(c.m('strap'), [[0.014, 0.005], [0.009, 0.0085], [0, 0.0085]], qm, chest, { cols: 12 });
    // the hose connector on the left of the stomach, capped, with its light
    const hc = on(t, lerp(w, t.m('ribs'), 0.75), FRONT - 0.62, fit(FRONT - 0.62, lerp(w, t.m('ribs'), 0.75)));
    const hs = skinAt(t, lerp(w, t.m('ribs'), 0.75));
    port(c.m('metal'), hc.p, hc.n, 0.016, 0.016, hs, 12);
    lathe(c.m(lit(c, 'strap', 0)), [[0.0105, 0.012], [0.0105, 0.0175], [0, 0.0175]], stand(hc.p, hc.n, [1, 1, 1], Y), hs, { cols: 10 });
    // sleeves: fitted, with a pen pocket on the left arm and a flash on the right shoulder
    const wrist = arm.m('wrist', -0.012);
    const sl = fitted(c, O - 0.0005, { tight: 0.003, slack: 0.005, folds: 0.0035 });
    fittedSleeves(c, 'main', wrist, sl, { ink: 'ink', neck });
    if (!c.ragged) cuffs(c, 'pocket', wrist, sl(0, wrist) - 0.0012, 0.034, 0.0042);
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      const sf = (_k: number, th: number, tt: number) => sl(th, tt);
      if (sgn > 0) {
        const b0 = arm.m('bicep', -0.005);
        patch(c, 'pocket', tube, b0, b0 + 0.075 / AL, 45 * DEG, 135 * DEG, sf, 0.003, 5);
        for (const a of [70, 92, 114]) {
          const q = on(tube, b0 + 0.012 / AL, a * DEG, sl(a * DEG, b0) + 0.004);
          cyl(c.m('metal'), new Matrix4().makeRotationZ(90 * DEG).setPosition(q.p), 0.0034, 0.0034, 0.024, skinAt(tube, b0), 6);
        }
      } else patch(c, 'strap', tube, arm.m('shoulder', 0.04), arm.m('shoulder', 0.085), 55 * DEG, 125 * DEG, sf, 0.0016, 4);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

/** A flat strap through points that carry the surface normal it lies on. */
function webbing(sink: Sink, pts: Pt[], halfW: number, thick: number, skin: Skin | ((p: Vector3) => Skin)): void {
  ribbon(sink, pts, halfW, thick, skin);
}

// ---- bottoms -------------------------------------------------------------------------

/** The angle on a leg tube `a` round from the outside (0) over the front (90°) to the inside. */
const legAng = (sgn: number, a: number): number => (sgn > 0 ? a : Math.PI - a);
/** A theta range on a leg centred `mid` round from the outside, `half` wide either way. */
const legArc = (sgn: number, mid: number, half: number): [number, number] => [legAng(sgn, mid) - half, legAng(sgn, mid) + half];

registerPart({
  id: 'eva',
  slot: 'bottom',
  ...filed('scifi'),
  label: 'EVA suit legs',
  tags: ['bulky'],
  channels: {
    main: { label: 'Suit', color: '#e6e3da', kind: 'cloth' },
    joint: { label: 'Bellows', color: '#6c747d', kind: 'rubber' },
    metal: { label: 'Rings', color: '#a3abb5', kind: 'metal' },
    patch: { label: 'Stripes & flaps', color: '#c8452f', kind: 'cloth' },
    glow: GLOW,
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const leg = c.t.legL;
    const L = leg.length;
    const B = LAYER.bottom;
    const top = t.m('belt', 0.035);
    // snug at the waist so a top closes over it, padded through the seat
    const seatOff = (_k: number, _th: number, tt: number) => B + 0.001 + 0.011 * (1 - smoothstep(0.35, 0.8, tt / top));
    c.loft('main', 'torso', { from: 0, to: top, lipEnd: 0.006, rows: 60, offset: seatOff });
    profiled(c, 'metal', 'torso', top - 0.034 / t.length, top - 0.004 / t.length, B + 0.001, ring(0.006), { cols: 32 });
    lines(c, 'ink', 'torso', (_th, tt) => seatOff(0, 0, tt) + 0.0006, [[t.m('crotch', 0.03), top - 0.04 / t.length, FRONT, FRONT], [t.m('crotch', 0.03), top - 0.04 / t.length, BACK, BACK]]);
    const knee = leg.m('knee');
    const k0 = knee - 0.062 / L;
    const k1 = knee + 0.058 / L;
    const end = leg.m('ankle', -0.03);
    const tuck = c.has('boots', 'tall') && !['magboots', 'sabatons'].includes(c.wears('boots')!.id) ? 1 : 0;
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const inner = legAng(sgn, Math.PI);
      const slim = (th: number) => 1 - 0.5 * near(th, inner, 1.2);
      const thigh: Gap = (th, tt) => B + 0.004 + 0.012 * smoothstep(0.03, 0.22, tt / k0) * slim(th) + 0.003 * Math.sin(Math.PI * clamp(tt / k0, 0, 1));
      // into any tall boot that is not made to go over it, the leg is tucked
      const shin: Gap = (th, tt) => lerp(B + 0.014 - 0.004 * smoothstep(k1, end, tt) + 0.003 * Math.sin(Math.PI * clamp((tt - k1) / (end - k1), 0, 1)), B, tuck * smoothstep(end - 0.27 / L, end - 0.19 / L, tt));
      // the thigh ends in the knee bellows, not in a hem: only the ankle frays
      c.loft('main', tube, { from: 0, to: k0 + 0.006 / L, rows: 26, lipEnd: 0.005, tear: false, offset: (_k, th, tt) => thigh(th, tt) });
      bellows(c, 'joint', tube, k0, k1, (th) => B + 0.008 + 0.004 * slim(th), 0.0065, 0.02);
      c.loft('main', tube, { from: k1 - 0.006 / L, to: end, rows: 26, lipStart: 0.005, lipEnd: 0.004, offset: (_k, th, tt) => shin(th, tt) });
      if (!tuck) profiled(c, 'metal', tube, end - 0.03 / L, end + 0.002 / L, B + 0.008, ring(0.007));
      // two stripes round the thigh, a seam down the outside
      const s0 = leg.m('hip', 0.115);
      for (const dt of [0, 0.02]) band(c, 'patch', tube, s0 + dt / L, s0 + (dt + 0.012) / L, 0, 0, { offset: (k, th, tt) => thigh(th, tt) + 0.0005 + 0.0012 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
      lines(c, 'ink', tube, (th, tt) => (tt < knee ? thigh(th, tt) : shin(th, tt)) + 0.0006, [[leg.m('hip', 0.05), k0 - 0.01 / L, inner, inner], [k1 + 0.012 / L, end - 0.036 / L, inner, inner], [k1 + 0.012 / L, k1 + 0.012 / L, 0, TAU]]);
      // a bellows pocket with a flap low on the outside of each thigh; a lamp on the left one
      const o = legAng(sgn, 0.12);
      const p0 = knee - 0.2 / L;
      const p1 = knee - 0.085 / L;
      const pf = (_k: number, th: number, tt: number) => thigh(th, tt);
      patch(c, 'main', tube, p0, p1, o - 0.55, o + 0.55, pf, 0.008, 6);
      if (!(sgn < 0 && lost(c, 11))) patch(c, 'patch', tube, p0 - 0.006 / L, p0 + 0.036 / L, o - 0.6, o + 0.6, (_k, th, tt) => thigh(th, tt) + 0.006, 0.003, 4);
      lines(c, 'ink', tube, (th, tt) => thigh(th, tt) + 0.0086, rect(p0 + 0.042 / L, p1 - 0.008 / L, o - 0.44, o + 0.44), 0.0014);
      if (sgn > 0) {
        const lp = on(tube, lerp(p0, p1, 0.72), o, thigh(o, lerp(p0, p1, 0.72)) + 0.008);
        lamp(c, lp, tube.axis, 0.03, 0.014, skinAt(tube, lerp(p0, p1, 0.72)), 'metal', lit(c, 'joint', 0), 0.003);
      }
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.03))],
});

registerPart({
  id: 'skinsuit',
  slot: 'bottom',
  ...filed('scifi'),
  label: 'Pilot bodysuit legs',
  tags: ['trousers'],
  channels: {
    main: { label: 'Suit', color: '#262b36', kind: 'rubber' },
    side: { label: 'Side panels', color: '#8a2f3a', kind: 'cloth' },
    trim: { label: 'Waist, knees & flex', color: '#14161b', kind: 'rubber' },
    glow: GLOW,
    ink: { label: 'Panel lines', color: '#0c0d10', kind: 'felt' },
  },
  build(c) {
    const t = c.t.torso;
    const leg = c.t.legL;
    const L = leg.length;
    const O = LAYER.bottom - 0.0025;
    const top = seat(c, 'main', O);
    const end = leg.m('ankle', -0.02);
    trouserLegs(c, 'main', end, O, 0.004);
    band(c, 'trim', 'torso', top - 0.03, top - 0.002, O, 0.0028);
    const g = lit(c, 'trim');
    lines(c, 'ink', 'torso', O + 0.0006, [[t.m('crotch', 0.03), top - 0.032, FRONT, FRONT], [t.m('crotch', 0.03), top - 0.032, BACK, BACK]], 0.0015);
    torsoStrokes(c, 'ink', O + 0.0006, [[top - 0.034, t.m('crotch', 0.045), 0.75, 0.3]], { taper: false, width: 0.0015 });
    const knee = leg.m('knee');
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const o = legAng(sgn, 0);
      // a contrast panel down the outside with a lit edge, hard pads on the knees, flex ribbing behind them
      c.loft('side', tube, { from: leg.m('hip', 0.02), to: end - 0.03 / L, theta: [o - 0.36, o + 0.36], rows: 26, cols: 4, offset: (_k, th) => O + 0.001 * Math.min(1, (0.36 - Math.abs(th - o)) * 14) });
      strip(c, g, tube, (f) => [lerp(leg.m('hip', 0.03), end - 0.035 / L, f), legAng(sgn, 0.44)], O + 0.0004, 0.0034, 16);
      panel(c, 'trim', tube, knee - 0.045 / L, knee + 0.05 / L, FRONT - 0.6, FRONT + 0.6, O, { thick: 0.0045, bevel: 0.006, cols: 6, rows: 6 });
      bellows(c, 'trim', tube, knee - 0.035 / L, knee + 0.035 / L, O + 0.0003, 0.0026, 0.011, { theta: [BACK - 1.0, BACK + 1.0], cols: 6 });
      const inn = legAng(sgn, Math.PI);
      lines(c, 'ink', tube, O + 0.0006, [
        [leg.m('hip', 0.06), knee - 0.07 / L, legAng(sgn, 1.0), legAng(sgn, 1.35)],
        [knee - 0.07 / L, knee - 0.05 / L, legAng(sgn, 1.35), legAng(sgn, 2.3)],
        [knee + 0.06 / L, end - 0.05 / L, legAng(sgn, 1.2), legAng(sgn, 1.5)],
        [leg.m('hip', 0.05), end - 0.03 / L, inn, inn],
        [knee + 0.065 / L, leg.m('calf', 0.03), legAng(sgn, -1.2), legAng(sgn, -1.5)],
      ], 0.0015);
      if (!c.ragged) band(c, 'trim', tube, end - 0.026 / L, end, O, 0.0024);
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.02))],
});

const RECLAIM = {
  main: { label: 'Suit', color: '#9a8a68', kind: 'knit' },
  panel: { label: 'Pads & ribbing', color: '#3f3b34', kind: 'rubber' },
  tube: { label: 'Tubes', color: '#24221f', kind: 'rubber' },
  trim: { label: 'Fittings', color: '#a89a7c', kind: 'metal' },
  ink: INK,
} as const;

registerPart({
  id: 'reclaimsuit',
  slot: 'top',
  ...filed('scifi wasteland'),
  label: 'Reclaim suit',
  about: 'The top of a sealed suit for a world without water: a close quilted weave with ribbed rubber over the belly and the back, a catch unit on the chest, and tubes that run from it over the collar bone to the mouth, round the ribs and down the arms. Every drop a body gives off is caught and drunk again. A torn one has lost the drinking tube. Worn with its own legs.',
  walks: ['traveller', 'labourer', 'guard'],
  tags: ['fitted', 'longsleeve'],
  channels: RECLAIM,
  build(c) {
    const t = c.t.torso, arm = c.t.armL, AL = arm.length, O = LAYER.top;
    const fit: Fit = () => O;
    const neck: Line = () => t.m('neckBase', 0.03);
    c.loft('main', 'torso', { from: t.m('hips', 0.02), to: neck, offset: O, lipStart: 0.004, lipEnd: 0.004, rows: 32 });
    band(c, 'panel', 'torso', t.m('neckBase', 0.004), t.m('neckBase', 0.032), O, 0.0035);
    // ribbed rubber where the body bends: over the belly and up the spine; hard pads on the chest
    bellows(c, 'panel', 'torso', t.m('waist', -0.05), t.m('waist', 0.07), O + 0.0003, 0.003, 0.013, { theta: [FRONT - 0.75, FRONT + 0.75], cols: 10 });
    bellows(c, 'panel', 'torso', t.m('waist', -0.03), t.m('chest', 0.02), O + 0.0003, 0.003, 0.016, { theta: [BACK - 0.3, BACK + 0.3], cols: 5 });
    for (const s of [1, -1]) panel(c, 'panel', 'torso', t.m('chest', -0.045), t.m('chest', 0.06), FRONT + s * 0.5 - 0.42, FRONT + s * 0.5 + 0.42, O, { thick: 0.004, bevel: 0.008, cols: 6, rows: 5 });
    // the quilting of the weave: rows round the flanks
    const quilt: Stroke[] = [];
    for (let i = 0; i < 6; i++) for (const s of [1, -1]) quilt.push([t.m('waist', -0.04 + i * 0.04), t.m('waist', -0.04 + i * 0.04), FRONT + s * 0.85, FRONT + s * 2.7]);
    strokes(c, 'ink', 'torso', O + 0.0012, quilt, { taper: false, width: 0.0016, n: 14 });
    bustLines(c, 'ink', fit);
    // the catch unit on the left of the chest, capped, and the tubes out of it: up over the collar bone to the mouth,
    // and round under the arm to the spine
    const U = FRONT + 0.5, R = 0.0095;
    panel(c, 'tube', 'torso', t.m('chest', -0.03), t.m('chest', 0.04), U - 0.2, U + 0.2, O + 0.004, { thick: 0.007, bevel: 0.006, cols: 4, rows: 3 });
    rivets(c, 'trim', 'torso', t.m('chest', 0.005), [U], O + 0.011, 0.008);
    if (!c.torn) piping(c, 'tube', 'torso', (f) => [lerp(t.m('chest', 0.04), t.m('neckBase', 0.03), f), U - 0.32 * smoothstep(0.2, 1, f)], (th, tt) => O + 0.004 + R * 0.6 + 0.004 * (1 - near(tt, t.m('chest', 0.04), 0.06)), R, 12, 6);
    piping(c, 'tube', 'torso', (f) => [lerp(t.m('chest', -0.03), t.m('waist', 0.06), smoothstep(0, 0.7, f)), lerp(U, BACK, f) + (BACK < U ? TAU * f : 0)], O + R * 0.6, R, 22, 6);
    rivets(c, 'trim', 'torso', t.m('waist', 0.06), [BACK], O + 0.01, 0.0095);
    if (!c.torn) rivets(c, 'trim', 'torso', t.m('neckBase', 0.026), [U - 0.32], O + 0.011, 0.0085);
    const end = arm.m('wrist', 0.012);
    const sl = fitted(c, O, { tight: 0.002, slack: 0.002 });
    fittedSleeves(c, 'main', end, sl, { lip: 0.003, neck });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      const g: Gap = (th, tt) => sl(th, tt);
      // a pad on the shoulder, ribbing in the crook of the elbow, a tube down the outside of the arm, a sealed cuff
      panel(c, 'panel', tube, arm.m('shoulder', 0.025), arm.m('bicep', -0.005), 20 * DEG, 160 * DEG, g, { thick: 0.004, bevel: 0.008, cols: 6, rows: 4 });
      bellows(c, 'panel', tube, arm.m('elbow', -0.035), arm.m('elbow', 0.035), (th, tt) => sl(th, tt) + 0.0003, 0.0026, 0.012, { cols: 12 });
      piping(c, 'tube', tube, (f) => [lerp(arm.m('bicep', -0.005), end - 0.03 / AL, f), 90 * DEG + 0.3 * Math.sin(f * Math.PI)], (th, tt) => sl(th, tt) + 0.0045 + 0.004 * near(tt, arm.m('elbow'), 0.14), 0.0076, 16, 6);
      rivets(c, 'trim', tube, arm.m('bicep', -0.005), [90 * DEG], (th, tt) => sl(th, tt) + 0.009, 0.0085);
      if (!c.ragged) band(c, 'panel', tube, end - 0.03 / AL, end, sl(0, end), 0.003);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('collar', -0.01)), ...armCover(c.t.armL.m('wrist', 0.012))],
});

registerPart({
  id: 'reclaimsuit',
  slot: 'bottom',
  ...filed('scifi wasteland'),
  label: 'Reclaim suit legs',
  about: 'The legs of the reclaim suit: the same close weave, hard pads on the knees with ribbing behind them, a tube down the outside of each thigh to a pump at the heel of the calf that the walking works. Worn with its own top.',
  walks: ['traveller', 'labourer', 'guard'],
  tags: ['trousers'],
  channels: RECLAIM,
  build(c) {
    const t = c.t.torso, leg = c.t.legL, L = leg.length, O = LAYER.bottom - 0.0025;
    const top = seat(c, 'main', O);
    const end = leg.m('ankle', -0.02), knee = leg.m('knee');
    trouserLegs(c, 'main', end, O, 0.004);
    band(c, 'panel', 'torso', top - 0.03, top - 0.002, O, 0.003);
    lines(c, 'ink', 'torso', O + 0.0006, [[t.m('crotch', 0.03), top - 0.032, FRONT, FRONT], [t.m('crotch', 0.03), top - 0.032, BACK, BACK]], 0.0015);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), o = legAng(sgn, 0);
      panel(c, 'panel', tube, knee - 0.05 / L, knee + 0.055 / L, FRONT - 0.65, FRONT + 0.65, O, { thick: 0.005, bevel: 0.007, cols: 6, rows: 6 });
      bellows(c, 'panel', tube, knee - 0.035 / L, knee + 0.035 / L, O + 0.0003, 0.0026, 0.011, { theta: [BACK - 1.0, BACK + 1.0], cols: 6 });
      // the tube: down the outside of the thigh, round behind the knee's pad and into the pump on the calf
      const calf = leg.m('calf', -0.02);
      piping(c, 'tube', tube, (f) => [lerp(leg.m('hip', 0.03), calf, f), legAng(sgn, 0.05 - 0.75 * smoothstep(0.45, 1, f))], O + 0.005, 0.0085, 18, 6);
      rivets(c, 'trim', tube, leg.m('hip', 0.03), [o], O + 0.009, 0.009);
      if (!c.torn) panel(c, 'tube', tube, calf - 0.005 / L, calf + 0.07 / L, legAng(sgn, -0.7) - 0.3, legAng(sgn, -0.7) + 0.3, O, { thick: 0.008, bevel: 0.008, cols: 4, rows: 3 });
      // quilting on the thigh, and a seam down the inside
      const q: Stroke[] = [];
      for (let i = 0; i < 4; i++) q.push([leg.m('hip', 0.07 + i * 0.045), leg.m('hip', 0.07 + i * 0.045), legAng(sgn, 0.5), legAng(sgn, 2.2)]);
      q.push([leg.m('hip', 0.05), end - 0.03 / L, legAng(sgn, Math.PI), legAng(sgn, Math.PI)]);
      lines(c, 'ink', tube, O + 0.0012, q, 0.0016);
      if (!c.ragged) band(c, 'panel', tube, end - 0.028 / L, end, O, 0.0026);
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.02))],
});

registerPart({
  id: 'exolegs',
  slot: 'bottom',
  ...filed('scifi'),
  label: 'Exo legs',
  tags: ['bulky'],
  channels: {
    main: { label: 'Plates', color: '#66727f', kind: 'metal' },
    trim: { label: 'Frame & joints', color: '#2b3038', kind: 'metal' },
    under: { label: 'Under-suit', color: '#1c1e22', kind: 'rubber' },
    accent: { label: 'Markings', color: '#d98a2b', kind: 'plastic' },
    glow: GLOW,
    ink: PANEL_INK,
  },
  build(c) {
    const t = c.t.torso;
    const TL = t.length;
    const leg = c.t.legL;
    const L = leg.length;
    const U = LAYER.bottom - 0.002;
    const top = seat(c, 'under', U);
    const end = leg.m('ankle', -0.025);
    trouserLegs(c, 'under', end, U, 0.004);
    // a belt ring, a plate over the groin and one over the tail
    profiled(c, 'trim', 'torso', top - 0.036, top - 0.002, U + 0.001, ring(0.0055), { cols: 32 });
    const g0 = t.m('crotch', 0.012);
    panel(c, 'main', 'torso', g0, top - 0.04, FRONT - 0.5, FRONT + 0.5, U, { thick: 0.008, bevel: 0.008, cols: 8, rows: 5, shape: (u, k) => -0.003 * Math.abs(u - 0.5) * (1 - k) });
    if (!lost(c, 21, 0.4)) panel(c, 'main', 'torso', t.m('crotch', 0.05), top - 0.04, BACK - 0.62, BACK + 0.62, U, { thick: 0.007, bevel: 0.008, cols: 8, rows: 4 });
    lines(c, 'ink', 'torso', U + 0.0088, [[g0 + 0.012 / TL, top - 0.05, FRONT, FRONT]]);
    const knee = leg.m('knee');
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const o = legAng(sgn, 0);
      bellows(c, 'under', tube, knee - 0.05 / L, knee + 0.05 / L, U + 0.0003, 0.0034, 0.013);
      // hip actuator: a disc on the outside of the hip, a strut down to the knee pivot
      const hp = on(tube, leg.m('hip', 0.035), o, U + 0.002);
      const hs = skinAt(tube, leg.m('hip', 0.035));
      const hm = stand(hp.p, hp.n, [1, 1, 1], Y);
      lathe(c.m('trim'), [[0.034, 0], [0.034, 0.008], [0.026, 0.013], [0.014, 0.013]], hm, hs, { cols: 12 });
      lathe(c.m(lit(c, 'under', sgn > 0 ? 0 : 1)), [[0.014, 0.011], [0.01, 0.0145], [0, 0.0145]], hm, hs, { cols: 8 });
      // cuisse: one plate round the front and outside of the thigh, with a raised rib and a light let into it
      const c0 = leg.m('hip', 0.085);
      const c1 = knee - 0.06 / L;
      const arc = legArc(sgn, 55 * DEG, 100 * DEG);
      const gone = sgn > 0 && lost(c, 22, 0.55);
      if (!gone) {
        panel(c, 'main', tube, c0, c1, arc[0], arc[1], U, { thick: 0.0105, bevel: 0.008, cols: 12, rows: 10, shape: (u, k) => 0.004 * (1 - k) + 0.003 * near(u, 0.5, 0.22) });
        const la = legAng(sgn, 22 * DEG);
        panel(c, lit(c, 'under', 2), tube, lerp(c0, c1, 0.2), lerp(c0, c1, 0.74), la - 0.085, la + 0.085, (_th, tt) => U + 0.0105 + 0.004 * (1 - (tt - c0) / (c1 - c0)), { thick: 0.002, bevel: 0.003, cols: 2 });
        lines(c, 'ink', tube, (_th, tt) => U + 0.0118 + 0.004 * (1 - (tt - c0) / (c1 - c0)), [[lerp(c0, c1, 0.08), lerp(c0, c1, 0.92), legAng(sgn, 1.25), legAng(sgn, 1.1)], [lerp(c0, c1, 0.82), lerp(c0, c1, 0.82), legAng(sgn, 1.15), legAng(sgn, 2.3)]]);
        if (sgn < 0) panel(c, 'accent', tube, lerp(c0, c1, 0.12), lerp(c0, c1, 0.3), legAng(sgn, 1.3), legAng(sgn, 2.2), (_th, tt) => U + 0.0105 + 0.004 * (1 - (tt - c0) / (c1 - c0)), { thick: 0.0014, bevel: 0.003 });
      }
      panel(c, 'trim', tube, leg.m('hip', 0.05), knee, o - 0.2, o + 0.2, U, { thick: 0.006, cols: 4, rows: 8, bevel: 0.005 });
      // greave: a plate over the shin, a smaller one behind the calf
      const s0 = knee + 0.06 / L;
      const s1 = end - 0.03 / L;
      panel(c, 'main', tube, s0, s1, FRONT - 1.5, FRONT + 1.5, U, { thick: 0.0095, bevel: 0.008, cols: 12, rows: 10, shape: (u, k) => 0.004 * (1 - k) + 0.004 * near(u, 0.5, 0.16) });
      if (!(sgn < 0 && lost(c, 23, 0.5))) panel(c, 'trim', tube, s0 + 0.02 / L, lerp(s0, s1, 0.62), BACK - 0.85, BACK + 0.85, U, { thick: 0.008, bevel: 0.008, cols: 8, rows: 6 });
      lines(c, 'ink', tube, (_th, tt) => U + 0.0108 + 0.004 * (1 - (tt - s0) / (s1 - s0)), [[lerp(s0, s1, 0.7), lerp(s0, s1, 0.7), FRONT - 1.3, FRONT + 1.3]]);
      profiled(c, 'trim', tube, end - 0.03 / L, end + 0.002 / L, U + 0.001, ring(0.006));
      // knee: a cop over the cap that rides with the joint, a pivot at the side
      const kp = on(tube, knee, FRONT, U + 0.003);
      const ks = skinAt(tube, knee);
      block(c.m('main'), kp, tube.axis, 0.082, 0.1, 0.02, ks, 0.78);
      slab(c.m('trim'), { p: kp.p.clone().addScaledVector(kp.n, 0.018), n: kp.n }, tube.axis, 0.036, 0.044, 0.006, ks, { square: 0.7, rows: 4, cols: 8 });
      const pv = on(tube, knee, o, U + 0.004);
      lathe(c.m('trim'), [[0.024, 0], [0.024, 0.007], [0.016, 0.011], [0, 0.011]], stand(pv.p, pv.n, [1, 1, 1], Y), ks, { cols: 10 });
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.025))],
});

registerPart({
  id: 'techpants',
  slot: 'bottom',
  ...filed('scifi'),
  keeps: { ...FRONT_POCKETS, ...SEAT_POCKETS },
  label: 'Tech cargo trousers',
  tags: ['bulky'],
  channels: {
    main: { label: 'Fabric', color: '#2d3037', kind: 'cloth' },
    panel: { label: 'Knees, pockets & cuffs', color: '#474c57', kind: 'rubber' },
    strap: { label: 'Straps', color: '#17181b', kind: 'cloth' },
    trim: { label: 'Buckles', color: '#9aa0a8', kind: 'metal' },
    glow: { ...GLOW, color: '#ff3fa4', label: 'Light strips' },
    ink: INK,
  },
  build(c) {
    const leg = c.t.legL;
    const L = leg.length;
    const top = c.t.torso.m('belt', 0.035);
    const seatOff = (_k: number, _th: number, tt: number) => LAYER.bottom + 0.001 + 0.006 * (1 - smoothstep(0.3, 0.62, tt / top));
    c.loft('main', 'torso', { from: 0, to: top, lipEnd: 0.006, rows: 60, offset: seatOff });
    tailoring(c, 'main', top, seatOff, { loops: true, front: true, ink: 'ink' });
    const end = leg.m('ankle', -0.03);
    const knee = leg.m('knee', 0.01);
    const fold = creases(leg, knee, BACK, 0.004);
    // roomy through the thigh, tapering to a hard cuff at the ankle
    const loose = (k: number, th: number, tt: number, sgn: number) => {
      const bag = (0.004 + 0.007 * Math.sin(Math.PI * Math.pow(k, 0.7))) * smoothstep(0, 0.3, k) - 0.004 * smoothstep(0.8, 1, k);
      return LAYER.bottom + 0.003 + bag * (1 - 0.55 * near(th, legAng(sgn, Math.PI), 1.2)) + (tt > 0 ? fold(th, tt) : 0);
    };
    trouserLegs(c, 'main', end, loose, 0.006, finer(leg, knee, 26, 0.14));
    const g = lit(c, 'panel');
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const fit: Gap = (th, tt) => loose(tt / end, th, tt, sgn);
      const o = legAng(sgn, 0);
      legLines(c, 'ink', tube, sgn, fit, end, { stack: true });
      if (!c.ragged) band(c, 'panel', tube, end - 0.05 / L, end + 0.002 / L, LAYER.bottom + 0.002, 0.0055);
      // ribbed armour over the knees
      bellows(c, 'panel', tube, leg.m('knee', -0.06), leg.m('knee', 0.07), (th, tt) => fit(th, tt) + 0.0005, 0.005, 0.026, { theta: [FRONT - 0.95, FRONT + 0.95], cols: 10 });
      // a strip of light down the outside seam, from the hip to above the knee
      strip(c, g, tube, (f) => [lerp(leg.m('hip', 0.04), leg.m('knee', -0.075), f), o], (th, tt) => fit(th, tt) + 0.0016, 0.0046, 12);
      if (sgn > 0) {
        // left leg: two straps round the thigh, joined by a hanging loop
        const loop: Vector3[] = [];
        for (const h of [0.1, 0.17]) {
          const s0 = leg.m('hip', h);
          const s1 = leg.m('hip', h + 0.024);
          band(c, 'strap', tube, s0, s1, 0, 0, { offset: (k, th, tt) => fit(th, tt) + 0.001 + 0.003 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.3) });
          const bp = on(tube, (s0 + s1) / 2, legAng(sgn, 60 * DEG), fit(legAng(sgn, 60 * DEG), (s0 + s1) / 2) + 0.0035);
          box(c.m('trim'), frame(bp, tube.axis, 0.002), [0.03, 0.02, 0.004], skinAt(tube, s0));
          const lp = on(tube, (s0 + s1) / 2, legAng(sgn, 15 * DEG), fit(o, (s0 + s1) / 2) + 0.005);
          loop.push(lp.p);
        }
        const mid = loop[0].clone().lerp(loop[1], 0.5).addScaledVector(X, 0.016 * sgn);
        mid.y -= c.ragged ? 0.03 : 0.012;
        sweep(c.m('strap'), smooth([loop[0], mid, loop[1]], 4), () => [0.0018, 0.007], skinAt(tube, leg.m('hip', 0.15)), { caps: true, cols: 6, up: X });
      } else {
        // right leg: a bellows pocket on the thigh with a lit tab on its flap
        const p0 = leg.m('knee', -0.2);
        const p1 = leg.m('knee', -0.075);
        const pf = (_k: number, th: number, tt: number) => fit(th, tt);
        patch(c, 'panel', tube, p0, p1, o - 0.52, o + 0.52, pf, 0.007, 6);
        patch(c, 'main', tube, p0 - 0.006 / L, p0 + 0.04 / L, o - 0.58, o + 0.58, (_k, th, tt) => fit(th, tt) + 0.0055, 0.003, 4);
        const tp = on(tube, p0 + 0.03 / L, o, fit(o, p0) + 0.0095);
        slab(c.m(lit(c, 'strap', 1)), tp, tube.axis, 0.02, 0.008, 0.002, skinAt(tube, p0), { square: 0.8, rows: 3, cols: 6 });
      }
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.03))],
});

// ---- boots ---------------------------------------------------------------------------

const magSpec = (c: Ctx): BootSpec => ({ off: 0.013, top: Math.min(0.17, c.d.legL * 0.42), sole: 0.034, margin: 0.007, lift: 0.005, toe: 'cap', throat: 0.03, fit: LAYER.boot + 0.012, shaftOff: (k) => LAYER.boot + 0.019 - 0.003 * k, crisp: 0.2 });
registerPart({
  id: 'magboots',
  slot: 'boots',
  ...filed('scifi'),
  label: 'Mag boots',
  tags: ['tall'],
  channels: {
    main: { label: 'Shell', color: '#dcd9d0', kind: 'cloth' },
    sole: { label: 'Sole', color: '#2a2d33', kind: 'rubber' },
    metal: { label: 'Clamps, cap & rings', color: '#8e969f', kind: 'metal' },
    joint: { label: 'Ankle bellows', color: '#6c747d', kind: 'rubber' },
    glow: GLOW,
  },
  build(c) {
    const s = magSpec(c);
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, s);
      const { ft, foot } = sh;
      upper(sh, 'main', 19);
      bootSole(sh, 'sole');
      treadBars(sh, 'sole');
      shaft(sh, 'main', 0, { cols: 14 });
      toeCap(sh, 'metal', 0.118, 0.003, 22);
      heelCounter(sh, 'metal', 0.0, -0.045, 0.003);
      // bellows round the ankle, a locking ring at the top
      for (const h of [0.03, 0.05, 0.07]) shaftBand(sh, 'joint', h - 0.011, h + 0.011, 0.0005, 0.006, { steps: 4 });
      shaftBand(sh, 'metal', s.top - 0.03, s.top + 0.004, 0.002, 0.007, { steps: 5 });
      // magnet clamps bolted to the sole, lit along the welt
      lugs(sh, 'metal', 8, { len: 0.03 * ft, depth: 0.007, from: 0.3, to: 1.02, zone: (z) => z < 0.14 * ft });
      rimLine(sh, lit(c, 'sole', sgn > 0 ? 0 : 1), -0.0012, (z) => soleTop(sh, z) * 0.56, 0.0042, 34);
      // a strap over the instep with a ratchet
      shell(sh, 'metal', 0.004, { from: sh.fz(0.062), to: sh.fz(0.094), theta: UNDER, cols: 12, rows: undefined, steps: 3, lipStart: 0.004, lipEnd: 0.004 });
      const nrm = new Vector3();
      const pos = onUpper(sh, sh.fz(0.078), sh.ang(40 * DEG), 0.0075, new Vector3(), nrm);
      box(c.m('joint'), frame({ p: pos, n: nrm }, Z, 0), [0.024, 0.018 * ft, 0.007], skinAt(foot, sh.fz(0.078)));
    });
  },
  covers: (c) => bootCovers(c, magSpec(c)),
});

const sabatonSpec = (c: Ctx): BootSpec => ({ off: 0.013, top: Math.min(0.2, c.d.legL * 0.5), sole: 0.016, margin: 0.003, heel: 0.008, toe: 'cap', fit: LAYER.armor - 0.011, throat: 0.022, shaftOff: LAYER.armor - 0.007, crisp: 0.24 });
registerPart({
  id: 'sabatons',
  slot: 'boots',
  ...filed('scifi'),
  label: 'Exo boots',
  tags: ['tall'],
  channels: {
    main: { label: 'Plates', color: '#66727f', kind: 'metal' },
    trim: { label: 'Frame & joints', color: '#2b3038', kind: 'metal' },
    sole: { label: 'Sole', color: '#17181b', kind: 'rubber' },
    glow: GLOW,
  },
  build(c) {
    const s = sabatonSpec(c);
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, s);
      const { leg } = sh;
      // three broad lames over the foot and a hard toe
      const lame = (tt: number) => 0.005 * (1 - ((tt * 4) % 1)) * smoothstep(0.26, 0.32, tt) * (1 - smoothstep(0.74, 0.76, tt));
      const plates = (o: Partial<LoftOpts>) => shell(sh, 'main', 0, { rows: 38, offset: (_k, _th, tt) => s.off + lame(tt), ...o });
      plates({ from: 0, to: 1 });
      toeCap(sh, 'trim', 0.13, 0.004, 22);
      heelCounter(sh, 'trim', 0.0, -0.04, 0.0035);
      bootSole(sh, 'sole');
      lugs(sh, 'sole', 14, { len: 0.018 * sh.ft, depth: 0.004, to: 0.6 });
      shaft(sh, 'main');
      // ankle: a collar of frame with a pivot each side; a rib down the shin; a light up the back of the calf
      shaftBand(sh, 'trim', 0.022, 0.06, 0.002, 0.005, { steps: 4 });
      for (const a of [8, 172]) {
        const t = leg.m('ankle', -0.036);
        const nrm = new Vector3();
        const pos = onShaft(sh, t, sh.ang(a * DEG), 0.004, new Vector3(), nrm);
        lathe(c.m('main'), [[0.017, 0], [0.017, 0.006], [0.011, 0.009], [0, 0.009]], stand(pos, nrm, [1, 1, 1], Y), skinAt(leg, t), { cols: 8 });
      }
      ridge(c, 'main', leg, leg.m('ankle', -s.top + 0.03), leg.m('ankle', -0.075), FRONT, 0.16, (_k, th, t) => shaftGap(sh, th, t), 0.005, 18);
      shaftBand(sh, 'trim', s.top - 0.024, s.top + 0.004, 0.002, 0.0055, { steps: 4 });
      strip(c, lit(c, 'sole', sgn > 0 ? 0 : 1), leg, (f) => [leg.m('ankle', -lerp(s.top - 0.04, 0.085, f)), BACK], (th, t) => shaftGap(sh, th, t), 0.0055, 8, 0.003);
    });
  },
  covers: (c) => bootCovers(c, sabatonSpec(c)),
});

const RUNNER: BootSpec = {
  off: 0.007,
  top: 0.04,
  topFn: (th) => 0.022 * near(th, BACK, 1.0) - 0.012 * Math.abs(Math.cos(th)),
  shaftOff: (k) => 0.0095 + 0.002 * (1 - k),
  throat: 0.018,
  sole: 0.03,
  margin: 0.005,
  arch: 0.02,
  toe: 'round',
  crisp: 0.36,
};
registerPart({
  id: 'runner',
  slot: 'boots',
  ...filed('scifi'),
  label: 'Light runners',
  channels: {
    main: { label: 'Knit', color: '#2a2d35', kind: 'knit' },
    sole: { label: 'Sole', color: '#e4e2dc', kind: 'rubber' },
    accent: { label: 'Cage & heel', color: '#565b66', kind: 'rubber' },
    glow: GLOW,
  },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, RUNNER);
      const { ft } = sh;
      upper(sh, 'main');
      bootSole(sh, 'sole');
      shaft(sh, 'main');
      collar(sh, 'accent', 0.0036, 0.0004);
      // a split sole: grooves across the forefoot, a clip round the heel, a cage over the instep
      lugs(sh, 'sole', 40, { len: 0.006 * ft, depth: 0.003, from: 0.1, to: 0.62, zone: (z) => z > 0.07 * ft });
      heelCounter(sh, 'accent', 0.01, -0.05, 0.003);
      toeCap(sh, 'accent', 0.158, 0.0016, 16);
      for (const z of [0.066, 0.092]) shell(sh, 'accent', 0.0018, { from: sh.fz(z), to: sh.fz(z + 0.016), theta: UNDER, cols: 12, rows: undefined, steps: 3, lipStart: 0.002, lipEnd: 0.002 });
      // light: a line round the sole, a bar up the heel
      rimLine(sh, lit(c, 'accent', sgn > 0 ? 0 : 1), -0.001, (z) => soleTop(sh, z) * 0.62, 0.0036, 34);
      const nrm = new Vector3();
      const pos = onUpper(sh, sh.fz(-0.058), BACK, 0.0035, new Vector3(), nrm);
      pos.y = Math.max(pos.y, RUNNER.sole + 0.024);
      slab(c.m(lit(c, 'accent', 2)), { p: pos, n: nrm.set(0, 0.2, -1).normalize() }, Y, 0.009, 0.028, 0.003, c.rigid(sh.footBone), { square: 0.8, rows: 4, cols: 6 });
    });
  },
  covers: (c) => bootCovers(c, RUNNER),
});

// ---- headgear ------------------------------------------------------------------------

/** How far a band across the eyes stands off the head: clear of the bridge of the nose in front, snug at the temples. */
function faceOff(c: Ctx, span = 70, front?: number): (theta: number) => number {
  const hs = c.d.hs;
  const head = c.t.head;
  const fr = front ?? Math.max(noseAt(c, head.sOf(head.m('eyes') - 0.02)) + 0.005 * hs, 0.012 * hs);
  return (th) => lerp(0.004 * hs, fr, Math.cos((Math.min(fromFront(th), span) / span) * 90 * DEG) ** 0.8);
}
/** How far the tip of the nose stands out of the head tube. */
const noseTip = (c: Ctx): number => noseAt(c, faceInfo(c).nose.y);
/** A muzzle: room for the nose and lips inside a closed face. */
export function muzzle(c: Ctx, base: number, extra = 0.005): Gap {
  const head = c.t.head;
  const tip = noseTip(c) + extra * c.d.hs;
  const te = head.m('eyes');
  return (th, t) => base + tip * Math.pow(near(th, FRONT, 0.75), 0.8) * smoothstep(0, 0.14, t) * (1 - smoothstep(te - 0.02, te + 0.1, t));
}
/** A strap round the back of the head at head t, from `a0` degrees either side of the front, lying on the hair. */
export function headStrap(c: Ctx, channel: string, t: number, a0: number, halfW = 0.007): void {
  const hs = c.d.hs;
  const pts: Vector3[] = [];
  for (let i = 0; i <= 26; i++) {
    const th = FRONT + lerp(a0, 360 - a0, i / 26) * DEG;
    pts.push(onHead(c, t, th, hairOffsetAt(c, t, th) / hs + 0.0025).p);
  }
  sweep(c.m(channel), pts, () => [halfW * hs, 0.0017 * hs], c.rigid('Head'), { caps: true, cols: 6, up: Y });
}
/** A microphone on a boom from beside the ear round to the corner of the mouth. */
function micBoom(c: Ctx, channel: string, tip: string, sgn: number, from: Vector3): void {
  const f = faceInfo(c);
  const U = c.d.hh / 0.235;
  const hd = c.rigid('Head');
  const end = new Vector3(sgn * 0.024 * U, f.mouth.y - 0.004 * U, f.mouth.z + 0.024 * U);
  const mid = new Vector3(sgn * (Math.abs(from.x) * 0.9 + 0.006 * U), lerp(from.y, end.y, 0.8), lerp(from.z, end.z, 0.55));
  sweep(c.m(channel), smooth([from, mid, end], 5), 0.0026 * U, hd, { caps: true, cols: 6 });
  ball(c.m(tip), new Matrix4().makeTranslation(end.x, end.y, end.z).scale(new Vector3(0.0085 * U, 0.0075 * U, 0.012 * U)), hd, { rows: 5, cols: 8 });
}
/** Cracks across a visor: a few forked strokes from one corner. */
function cracks(c: Ctx, channel: string, tube: Tube | TubeName, off: number | Gap, t0: number, t1: number, th0: number, th1: number, n0 = 60): void {
  const list: Stroke[] = [];
  const ot = lerp(t0, t1, 0.25 + 0.5 * c.rand(n0));
  const oa = lerp(th0, th1, 0.25 + 0.4 * c.rand(n0 + 1));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5 + 0.15 * c.rand(n0 + 2 + i)) * TAU;
    const tt = clamp(ot + 0.55 * (t1 - t0) * Math.sin(a), t0, t1);
    const ta = clamp(oa + 0.5 * (th1 - th0) * Math.cos(a), th0, th1);
    list.push([ot, lerp(ot, tt, 0.55), oa, lerp(oa, ta, 0.5)], [lerp(ot, tt, 0.55), tt, lerp(oa, ta, 0.5), lerp(oa, ta, 1.1 - 0.4 * c.rand(n0 + 8 + i))]);
  }
  lines(c, channel, tube, off, list, 0.0011);
}

registerPart({
  id: 'spacehelmet',
  slot: 'hat',
  ...filed('scifi'),
  label: 'Bubble helmet',
  tags: ['closed', 'sealed'],
  channels: {
    glass: { label: 'Dome', color: '#bfe6f2', kind: 'glass', opacity: 0.3 },
    main: { label: 'Housings', color: '#e6e3da', kind: 'plastic' },
    metal: { label: 'Neck ring', color: '#a3abb5', kind: 'metal' },
    glow: GLOW,
    ink: { label: 'Glints & cracks', color: '#f4fbff', kind: 'plastic' },
  },
  hat: { hair: 'tuck', hidesEars: false },
  build(c) {
    const head = c.t.head;
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const r = head.ring(head.m('eyes'));
    const rz = (r.r[2] + r.r[3]) / 2;
    const cz = r.c.z + (r.r[2] - r.r[3]) / 2 + 0.008 * hs;
    const cy = c.d.chinY + 0.53 * c.d.hh;
    const R = Math.max(rz, r.r[0]) + 0.056 * hs;
    const yCut = c.d.chinY - 0.012 * hs;
    const a0 = Math.asin(clamp((yCut - cy) / R, -0.95, 0));
    const m = new Matrix4().makeTranslation(0, cy, cz);
    const prof: [number, number][] = [];
    for (let i = 0; i <= 16; i++) {
      const a = lerp(a0, 90 * DEG, i / 16);
      prof.push([R * Math.cos(a), R * Math.sin(a)]);
    }
    lathe(c.m('glass'), prof, m, hd, { cols: 28 });
    const at = (el: number, az: number, out = 0): Pt => {
      const n = new Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
      return { p: new Vector3(0, cy, cz).addScaledVector(n, R + out), n };
    };
    // the locking ring it sits in
    const rc = R * Math.cos(a0);
    const u = hs;
    lathe(c.m('metal'), [[rc + 0.002 * u, -0.03 * u], [rc + 0.02 * u, -0.027 * u], [rc + 0.025 * u, -0.012 * u], [rc + 0.019 * u, -0.007 * u], [rc + 0.019 * u, 0.0], [rc + 0.025 * u, 0.005 * u], [rc + 0.02 * u, 0.015 * u], [rc + 0.003 * u, 0.02 * u], [rc - 0.004 * u, 0.008 * u]], new Matrix4().makeTranslation(0, yCut, cz), c.rigid('Neck'), { cols: 28 });
    // a housing at each ear with a lamp, a spine over the back with the top light, a connector at the nape
    for (const s of [1, -1]) {
      const e = at(-0.12, s * 90 * DEG, -0.004 * u);
      const em = stand(e.p, e.n, [u, u, u], Y);
      lathe(c.m('main'), [[0.04, 0], [0.04, 0.01], [0.031, 0.017], [0.02, 0.017]], em, hd, { cols: 12 });
      lathe(c.m(lit(c, 'metal', s > 0 ? 0 : 1)), [[0.02, 0.015], [0.014, 0.0195], [0, 0.0195]], em, hd, { cols: 10 });
    }
    const spine: Vector3[] = [];
    for (let i = 0; i <= 14; i++) spine.push(at(lerp(86, a0 / DEG + 6, i / 14) * DEG, Math.PI, 0.001 * u).p);
    spine.unshift(at(74 * DEG, 0, 0.001 * u).p, at(88 * DEG, 0, 0.001 * u).p);
    sweep(c.m('main'), spine, (f) => [0.016 * u * (0.7 + 0.5 * f), 0.005 * u], hd, { caps: true, cols: 8, up: X });
    const tl = at(70 * DEG, 0, 0.002 * u);
    lamp(c, tl, Y, 0.036 * u, 0.016 * u, hd, 'main', lit(c, 'metal', 2), 0.006 * u);
    const nb = at(a0 + 0.3, Math.PI, 0);
    block(c.m('main'), nb, Y, 0.07 * u, 0.05 * u, 0.02 * u, hd, 0.85);
    port(c.m('metal'), nb.p.clone().addScaledVector(nb.n, 0.012 * u), nb.n.clone().add(new Vector3(0, -0.8, 0)).normalize(), 0.011 * u, 0.03 * u, hd, 10);
    // glints so the glass reads; cracks when it has taken a knock
    for (const [e0, e1, az, w] of [[52, 22, 38, 0.0034], [16, 4, 44, 0.0024]] as const) {
      const g: Vector3[] = [];
      for (let i = 0; i <= 8; i++) g.push(at(lerp(e0, e1, i / 8) * DEG, (az + 3 * Math.sin((i / 8) * Math.PI)) * DEG, 0.0006).p);
      sweep(c.m('ink'), g, (f) => [0.0008, w * u * Math.sin(Math.PI * clamp(f, 0.04, 0.96))], hd, { caps: true, cols: 5, up: Z });
    }
    if (c.ragged) {
      const o = at(lerp(10, 40, c.rand(1)) * DEG, -lerp(15, 50, c.rand(2)) * DEG, 0.0008);
      for (let i = 0; i < (c.torn ? 7 : 4); i++) {
        const g: Vector3[] = [o.p];
        let el = Math.asin(o.n.y);
        let az = Math.atan2(o.n.x, o.n.z);
        const da = (i / (c.torn ? 7 : 4) + 0.1 * c.rand(3 + i)) * TAU;
        for (let j = 0; j < 4; j++) {
          const kink = da + 0.9 * (c.rand(10 + i * 4 + j) - 0.5);
          el += 0.11 * Math.sin(kink) * (c.torn ? 1.4 : 1);
          az += 0.13 * Math.cos(kink) * (c.torn ? 1.4 : 1);
          g.push(at(el, az, 0.0008).p);
        }
        sweep(c.m('ink'), g, (f) => 0.0011 * u * (1 - 0.7 * f), hd, { cols: 4 });
      }
    }
  },
});

registerPart({
  id: 'cyberhelm',
  slot: 'hat',
  ...filed('scifi'),
  label: 'Trooper helmet',
  tags: ['closed', 'sealed'],
  channels: {
    main: { label: 'Shell', color: '#4a515c', kind: 'metal' },
    trim: { label: 'Faceplate & crest', color: '#1e2126', kind: 'metal' },
    accent: { label: 'Markings', color: '#d98a2b', kind: 'plastic' },
    glow: { ...GLOW, label: 'Visor & vents' },
    ink: PANEL_INK,
  },
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const head = c.t.head;
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const te = head.m('eyes');
    const gap = 0.013 * hs;
    const shell = muzzle(c, gap);
    c.loft('main', 'head', { from: 0.035, to: 1, offset: (_k, th, t) => shell(th, t), lipStart: 0.012, rows: 26, cols: 44 });
    // faceplate: a jaw guard with a keel down the middle and lit vents in the cheeks
    const jaw = (th: number) => te - 0.075 + 0.05 * smoothstep(40, 80, fromFront(th));
    c.loft('trim', 'head', { from: 0.045, to: jaw, theta: [FRONT - 1.3, FRONT + 1.3], steps: 8, cols: 30, lipStart: 0.006, lipEnd: 0.006, offset: (_k, th, t) => shell(th, t) + 0.006 * hs });
    panel(c, 'main', 'head', 0.06, te - 0.085, FRONT - 0.17, FRONT + 0.17, (th, t) => shell(th, t) + 0.006 * hs, { thick: 0.006 * hs, bevel: 0.006, cols: 4, rows: 6 });
    const g = lit(c, 'trim');
    for (const s of [1, -1])
      for (let i = 0; i < 3; i++) {
        const t0 = 0.11 + 0.055 * i;
        panel(c, g, 'head', t0, t0 + 0.026, FRONT + s * 0.34, FRONT + s * (0.74 + 0.08 * i), (th, t) => shell(th, t) + 0.0065 * hs, { thick: 0.002 * hs, bevel: 0.003, cols: 4 });
      }
    // the visor: one lit slit from temple to temple in a dark frame
    const vis: Gap = (th, t) => shell(th, t) + 0.001 * hs;
    panel(c, 'trim', 'head', te - 0.058, te + 0.07, FRONT - 1.42, FRONT + 1.42, vis, { thick: 0.005 * hs, bevel: 0.006, cols: 26, rows: 4 });
    const slit = (u: number) => 0.016 + 0.02 * Math.abs(u - 0.5);
    c.loft(g, 'head', { from: (th) => te - 0.03 + slit((th - FRONT + 1.25) / 2.5) * 0.5, to: (th) => te + 0.05 - slit((th - FRONT + 1.25) / 2.5), theta: [FRONT - 1.25, FRONT + 1.25], steps: 3, cols: 26, lipStart: 0.002, lipEnd: 0.002, offset: (_k, th, t) => vis(th, t) + 0.0065 * hs });
    if (c.ragged) cracks(c, 'ink', 'head', (th, t) => vis(th, t) + 0.0075 * hs, te - 0.02, te + 0.04, FRONT - 0.9, FRONT + 0.2);
    // a ribbed seal round the neck
    bellows(c, 'trim', 'torso', c.t.torso.m('neckBase', -0.004), c.t.torso.m('neckTop', 0.004), 0.0045, 0.003, 0.009, { cols: 20 });
    // a crest over the crown, a disc over each ear, a flash on the brow
    sweep(c.m('trim'), overTop(c, te + 0.13, head.m('ears') - 0.06, gap + 0.001 * hs), (f) => [0.021 * hs * (0.75 + 0.25 * Math.sin(Math.PI * f)), 0.006 * hs], hd, { caps: true, cols: 8, up: X });
    for (const s of [0, Math.PI]) {
      const e = onHead(c, head.m('ears') + 0.02, s, gap / hs);
      const em = stand(e.p, e.n, [hs, hs, hs], Y);
      lathe(c.m('trim'), [[0.036, 0], [0.036, 0.008], [0.028, 0.014], [0.016, 0.014]], em, hd, { cols: 10 });
      lathe(c.m('main'), [[0.016, 0.012], [0.011, 0.017], [0, 0.017]], em, hd, { cols: 8 });
    }
    if (!lost(c, 1, 0.5)) panel(c, 'accent', 'head', te + 0.16, te + 0.3, FRONT - 0.62, FRONT - 0.3, gap, { thick: 0.0016 * hs, bevel: 0.003, cols: 3 });
    lines(c, 'ink', 'head', gap + 0.0006, [[te + 0.1, 0.86, FRONT + 0.9, BACK - 0.9], [te + 0.1, 0.86, FRONT - 0.9, BACK + 0.9 - TAU]], 0.0016);
  },
});

registerPart({
  id: 'pilot',
  slot: 'hat',
  ...filed('scifi'),
  label: 'Flight helmet',
  channels: {
    main: { label: 'Shell', color: '#dedbd1', kind: 'plastic' },
    visor: { label: 'Visor', color: '#27394b', kind: 'glass', opacity: 0.82 },
    trim: { label: 'Edge, cups & boom', color: '#1d1f23', kind: 'rubber' },
    accent: { label: 'Stripe', color: '#c8452f', kind: 'plastic' },
    glow: GLOW,
  },
  hat: { hair: 'tuck', hidesEars: true },
  build(c) {
    const head = c.t.head;
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const brow = head.m('brow');
    const ears = head.m('ears');
    const gap = gapOf(c, ears) + 0.007 * hs;
    // open-faced: the shell comes down over the ears and the nape
    const edge = (th: number) => lerp(brow + 0.075, ears - 0.11, smoothstep(26, 58, fromFront(th))) + 0.03 * smoothstep(130, 180, fromFront(th));
    c.loft('main', 'head', { from: edge, to: 1, offset: gap, lipStart: 0.008, rows: 18, cols: 44 });
    const rim: Vector3[] = [];
    for (let i = 0; i < 44; i++) {
      const th = (i / 44) * TAU;
      rim.push(onHead(c, edge(th), th, gap / hs - 0.001).p);
    }
    sweep(c.m('trim'), rim, 0.0055 * hs, hd, { closed: true, cols: 6 });
    // the visor pushed up on its track, a knob at each end; a stripe over the crown
    const v0 = brow + 0.09;
    const v1 = brow + 0.23;
    const span = 1.08;
    if (!lost(c, 1, 0.45)) {
      c.loft('visor', 'head', { from: v0, to: v1, theta: [FRONT - span, FRONT + span], steps: 6, cols: 28, lipStart: 0.003, lipEnd: 0.003, offset: (k, th) => gap + (0.006 + 0.007 * Math.sin(Math.PI * k) * Math.cos(((th - FRONT) / span) * 1.2)) * hs });
      if (c.ragged) cracks(c, 'trim', 'head', gap + 0.0125 * hs, v0 + 0.02, v1 - 0.02, FRONT - 0.7, FRONT + 0.5);
    }
    for (const s of [1, -1]) {
      const k = onHead(c, lerp(v0, v1, 0.35), FRONT + s * (span + 0.1), gap / hs);
      lathe(c.m('trim'), [[0.015, 0], [0.015, 0.008], [0.009, 0.012], [0, 0.012]], stand(k.p, k.n, [hs, hs, hs], Y), hd, { cols: 8 });
    }
    sweep(c.m('accent'), overTop(c, v1 + 0.012, ears - 0.04, gap + 0.0006 * hs, 18), () => [0.02 * hs, 0.0016 * hs], hd, { caps: true, cols: 6, up: X });
    // ear cups, the boom on the left one with a light on its hinge
    for (const s of [1, -1]) {
      const e = onHead(c, ears + 0.02, s > 0 ? 0 : Math.PI, gap / hs);
      const em = stand(e.p, e.n, [hs, hs, hs], Y);
      lathe(c.m('trim'), [[0.036, 0], [0.036, 0.006], [0.029, 0.012], [0, 0.012]], em, hd, { cols: 12 });
      if (s > 0) {
        const from = e.p.clone().add(new Vector3(0.012 * hs, -0.022 * hs, 0.012 * hs));
        micBoom(c, 'trim', 'trim', 1, from);
        slab(c.m(lit(c, 'trim')), { p: e.p.clone().addScaledVector(e.n, 0.012 * hs), n: e.n }, Y, 0.012 * hs, 0.012 * hs, 0.003 * hs, hd, { square: 0.75, rows: 3, cols: 6 });
      }
    }
  },
});

registerPart({
  id: 'commset',
  slot: 'hat',
  ...filed('scifi'),
  label: 'Comms headset',
  channels: {
    main: { label: 'Band & cups', color: '#2b2e35', kind: 'plastic' },
    pad: { label: 'Cushions', color: '#15161a', kind: 'rubber' },
    metal: { label: 'Antenna & boom', color: '#9aa0a8', kind: 'metal' },
    glow: GLOW,
  },
  hat: { hair: 'keep' },
  build(c) {
    const head = c.t.head;
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const ears = head.m('ears') + 0.025;
    const over = (th: number) => (t: number) => hairOffsetAt(c, t, th) + 0.004 * hs;
    const a = meridian(c, 0, ears + 0.05, 1, over(0), 9);
    const b = meridian(c, Math.PI, 1, ears + 0.05, over(Math.PI), 9);
    sweep(c.m('main'), a.concat(b.slice(1)), () => [0.0125 * hs, 0.0034 * hs], hd, { caps: true, cols: 8, up: Z });
    for (const s of [1, -1]) {
      const th = s > 0 ? 0 : Math.PI;
      const e = onHead(c, ears, th, Math.max(hairOffsetAt(c, ears, th) / hs, 0.014));
      const em = stand(e.p, e.n, [hs, hs, hs], Y);
      lathe(c.m('pad'), [[0.03, -0.012], [0.038, -0.006], [0.038, 0.004], [0.032, 0.008]], em, hd, { cols: 14 });
      lathe(c.m('main'), [[0.035, 0.004], [0.035, 0.016], [0.026, 0.023], [0.014, 0.023]], em, hd, { cols: 14 });
      lathe(c.m(lit(c, 'pad', s > 0 ? 0 : 1)), [[0.014, 0.021], [0.01, 0.0255], [0, 0.0255]], em, hd, { cols: 10 });
      const out = e.p.clone().addScaledVector(e.n, 0.018 * hs);
      if (s > 0) micBoom(c, 'metal', 'pad', 1, out.clone().add(new Vector3(0, -0.02 * hs, 0.02 * hs)));
      else if (!lost(c, 1, 0.5)) {
        // the antenna, raked back
        const tipP = out.clone().add(new Vector3(-0.004 * hs, 0.15 * hs, -0.045 * hs));
        const bent = c.torn ? tipP.clone().add(new Vector3(-0.03 * hs, -0.04 * hs, -0.03 * hs)) : tipP;
        sweep(c.m('metal'), [out.clone().add(new Vector3(0, 0.02 * hs, -0.01 * hs)), out.clone().lerp(tipP, 0.55), bent], (f) => 0.0032 * hs * (1 - 0.5 * f), hd, { caps: true, cols: 6 });
        ball(c.m(lit(c, 'pad', 2)), new Matrix4().makeTranslation(bent.x, bent.y, bent.z).scale(new Vector3(0.005 * hs, 0.005 * hs, 0.005 * hs)), hd, { rows: 4, cols: 6 });
      }
    }
  },
});

// ---- masks ---------------------------------------------------------------------------

registerPart({
  id: 'rebreather',
  slot: 'mask',
  ...filed('scifi'),
  label: 'Rebreather',
  tags: ['rigid'],
  channels: {
    main: { label: 'Mask', color: '#2b2e33', kind: 'rubber' },
    metal: { label: 'Canister & ports', color: '#8e969f', kind: 'metal' },
    hose: { label: 'Hoses', color: '#474c55', kind: 'rubber' },
    strap: { label: 'Strap', color: '#1b1c1f', kind: 'cloth' },
    glow: GLOW,
  },
  build(c) {
    const f = faceInfo(c);
    const U = c.d.hh / 0.235;
    const hd = c.rigid('Head');
    const t = c.t.torso;
    const mid = f.nose.clone().lerp(f.mouth, 0.62);
    const cup = new Vector3(0, mid.y - 0.003 * U, f.mouth.z - 0.012 * U);
    const depth = f.nose.z - cup.z + 0.012 * U;
    ball(c.m('main'), new Matrix4().makeTranslation(cup.x, cup.y, cup.z).scale(new Vector3(0.044 * U, 0.047 * U, depth)), hd, {
      rows: 9,
      cols: 16,
      warp: (q) => {
        q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y) * 0.96, Math.abs(q.z), 0.8));
        if (q.z < 0) q.z *= 0.3;
        // narrower over the bridge of the nose
        if (q.y > 0) q.x *= 1 - 0.35 * q.y;
      },
    });
    headStrap(c, 'strap', c.t.head.m('nose') + 0.01, 42);
    // the canister on the front, lit when the scrubber is live
    const fp = new Vector3(0, cup.y - 0.008 * U, cup.z + depth * 0.94);
    const dir = new Vector3(0, -0.25, 1).normalize();
    const fm = stand(fp, dir, [U, U, U], Y);
    lathe(c.m('metal'), [[0.024, -0.004], [0.027, 0.002], [0.027, 0.006], [0.024, 0.008], [0.024, 0.012], [0.027, 0.014], [0.027, 0.018], [0.022, 0.022], [0.014, 0.022]], fm, hd, { cols: 14 });
    lathe(c.m(lit(c, 'strap')), [[0.014, 0.02], [0.01, 0.024], [0, 0.024]], fm, hd, { cols: 10 });
    // a hose from each cheek back over the shoulder to the pack
    const out = topLayer(c) + 0.014;
    for (const s of [1, -1]) {
      const p0 = new Vector3(s * 0.038 * U, cup.y - 0.006 * U, cup.z + depth * 0.3);
      const d0 = new Vector3(s, -0.15, -0.1).normalize();
      port(c.m('metal'), p0, d0, 0.011 * U, 0.016 * U, hd, 10);
      const loose = s < 0 && c.torn;
      const sh = on(t, t.m('collar', 0.012), (s > 0 ? 0 : Math.PI) - s * 0.5, out + 0.006);
      const bk = on(t, t.m('shoulder', -0.04), BACK + s * 0.42, out);
      const keys = loose
        ? [p0.clone().addScaledVector(d0, 0.012 * U), p0.clone().addScaledVector(d0, 0.05 * U).add(new Vector3(0, -0.02, 0.01)), new Vector3(s * 0.085 * U, c.d.chinY - 0.06, cup.z + 0.02), new Vector3(s * 0.07 * U, c.d.chinY - 0.13, cup.z + 0.035)]
        : [p0.clone().addScaledVector(d0, 0.012 * U), p0.clone().addScaledVector(d0, 0.05 * U).add(new Vector3(0, -0.012, -0.012)), new Vector3(sh.p.x * 0.96, sh.p.y + 0.022, sh.p.z + 0.035), sh.p.clone().add(new Vector3(0, 0.004, -0.012)), bk.p.clone().add(new Vector3(0, 0.03, -0.006)), bk.p];
      hose(c.m('hose'), keys, 0.0095 * Math.sqrt(U), (_q, k) => (loose ? hd : mixSkin(['Head', 1 - smoothstep(0.12, 0.5, k)], ['Chest', smoothstep(0.12, 0.5, k)])));
      if (!loose) port(c.m('metal'), bk.p.clone().addScaledVector(bk.n, -0.004), new Vector3(0, 0.3, -1).normalize(), 0.012, 0.012, c.rigid('Chest'), 10);
    }
  },
});

registerPart({
  id: 'facevisor',
  slot: 'mask',
  ...filed('scifi'),
  label: 'Face shield',
  tags: ['rigid'],
  channels: {
    lens: { label: 'Shield', color: '#9fe0ea', kind: 'glass', opacity: 0.3 },
    main: { label: 'Brow band', color: '#2b2e35', kind: 'plastic' },
    metal: { label: 'Pivots', color: '#9aa0a8', kind: 'metal' },
    glow: { ...GLOW, label: 'Display' },
  },
  build(c) {
    const head = c.t.head;
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const brow = head.m('brow');
    const te = head.m('eyes');
    const span = 82;
    const over: Gap = (th, t) => hairOffsetAt(c, t, th) + 0.002 * hs;
    hoop(c, 'main', brow + 0.03, brow + 0.085, over, 0.003 * hs, 36);
    const front = noseTip(c) + 0.02 * hs;
    const off: Gap = (th, t) => lerp(0.006 * hs, front, Math.cos((Math.min(fromFront(th), span) / span) * 90 * DEG) ** 0.7) + 0.022 * hs * (1 - smoothstep(0.02, 0.4, t)) * near(th, FRONT, 1.5);
    const low = (th: number) => 0.03 + 0.34 * smoothstep(48, span, fromFront(th)) ** 1.5;
    c.loft('lens', 'head', { from: low, to: brow + 0.07, theta: [FRONT - span * DEG, FRONT + span * DEG], steps: 9, cols: 44, offset: (_k, th, t) => Math.max(off(th, t), over(th, t) + 0.002) });
    for (const s of [1, -1]) {
      const k = onHead(c, brow + 0.058, FRONT + s * (span - 4) * DEG, over(FRONT + s * span * DEG, brow + 0.058) / hs + 0.004);
      lathe(c.m('metal'), [[0.013, 0], [0.013, 0.006], [0.008, 0.009], [0, 0.009]], stand(k.p, k.n, [hs, hs, hs], Y), hd, { cols: 8 });
    }
    // the display: a horizon line and a few ticks lit inside the shield, in front of the left eye
    const g = lit(c, 'main');
    const hud: Gap = (th, t) => off(th, t) + 0.0006;
    if (!c.torn) {
      strip(c, g, 'head', (k) => [te + 0.055, FRONT + lerp(-0.62, 0.18, k)], hud, 0.0016 * hs, 10, 0.0008);
      for (let i = 0; i < 4; i++) strip(c, g, 'head', (k) => [te + 0.035 - 0.014 * k, FRONT - 0.58 + 0.1 * i], hud, 0.0014 * hs, 2, 0.0008);
      strip(c, g, 'head', (k) => [te - 0.07, FRONT + lerp(-0.5, -0.2, k)], hud, 0.0034 * hs, 4, 0.0008);
    }
    if (c.ragged) cracks(c, 'main', 'head', (th, t) => off(th, t) + 0.0008, te - 0.12, te + 0.08, FRONT - 0.2, FRONT + 0.8);
  },
});

registerPart({
  id: 'cybermask',
  slot: 'mask',
  ...filed('scifi'),
  label: 'Plated half-mask',
  tags: ['rigid'],
  channels: {
    main: { label: 'Plates', color: '#4a515c', kind: 'metal' },
    trim: { label: 'Keel & filters', color: '#1e2126', kind: 'metal' },
    strap: { label: 'Strap', color: '#1b1c1f', kind: 'cloth' },
    glow: { ...GLOW, color: '#ff6a3a', label: 'Vents' },
  },
  build(c) {
    const head = c.t.head;
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const tn = head.m('nose');
    const shell = muzzle(c, 0.0055 * hs, 0.004);
    // from under the chin to the bridge of the nose, cut away under the cheekbones
    const top = (th: number) => tn + 0.085 - 0.07 * smoothstep(22, 70, fromFront(th));
    c.loft('main', 'head', { from: 0.04, to: top, theta: [FRONT - 1.5, FRONT + 1.5], steps: 9, cols: 34, lipStart: 0.005, lipEnd: 0.005, offset: (_k, th, t) => shell(th, t) });
    panel(c, 'trim', 'head', 0.05, tn + 0.075, FRONT - 0.15, FRONT + 0.15, shell, { thick: 0.005 * hs, bevel: 0.005, cols: 4, rows: 8 });
    headStrap(c, 'strap', tn - 0.02, 78);
    const g = lit(c, 'trim');
    for (const s of [1, -1]) {
      // three raked vents in each cheek, a filter disc at the hinge of the jaw
      for (let i = 0; i < 3; i++) {
        const t0 = 0.1 + 0.05 * i;
        if (lost(c, 2 + i + (s > 0 ? 0 : 3), 0.3)) continue;
        panel(c, g, 'head', t0, t0 + 0.024, FRONT + s * 0.3, FRONT + s * (0.62 + 0.07 * i), shell, { thick: 0.0022 * hs, bevel: 0.003, cols: 4 });
      }
      const th = FRONT + s * 1.12;
      const k = onHead(c, tn - 0.07, th, shell(th, tn - 0.07) / hs);
      const km = stand(k.p, k.n, [hs, hs, hs], Y);
      lathe(c.m('trim'), [[0.022, 0], [0.022, 0.006], [0.018, 0.012], [0.008, 0.012]], km, hd, { cols: 10 });
      lathe(c.m('main'), [[0.008, 0.01], [0.005, 0.014], [0, 0.014]], km, hd, { cols: 8 });
    }
  },
});

// ---- eyewear -------------------------------------------------------------------------

registerPart({
  id: 'cybervisor',
  slot: 'glasses',
  ...filed('scifi'),
  label: 'Scanner visor',
  channels: {
    main: { label: 'Band', color: '#17181b', kind: 'plastic' },
    trim: { label: 'Emitters', color: '#8e969f', kind: 'metal' },
    glow: { ...GLOW, color: '#ff3b30', label: 'Scan line' },
  },
  build(c) {
    const head = c.t.head;
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const te = head.m('eyes');
    const span = 102;
    const face = faceOff(c, 76);
    const off: Gap = (th, t) => Math.max(face(th), hairOffsetAt(c, t, th) + 0.0015 * hs);
    const thin = (th: number) => 0.024 * smoothstep(48, span, fromFront(th));
    c.loft('main', 'head', { from: (th) => te - 0.042 + thin(th), to: (th) => te + 0.05 - thin(th), theta: [FRONT - span * DEG, FRONT + span * DEG], steps: 4, cols: 48, lipStart: 0.004, lipEnd: 0.004, offset: (k, th, t) => off(th, t) + 0.002 * hs * Math.sin(Math.PI * k) });
    const g = lit(c, 'main');
    strip(c, g, 'head', (k) => [te + 0.006, FRONT + lerp(-58, 58, k) * DEG], (th, t) => off(th, t) + 0.0016 * hs, 0.005 * hs, 22, 0.0014);
    for (const s of [1, -1]) {
      const th = FRONT + s * 72 * DEG;
      const k = onHead(c, te + 0.004, th, off(th, te) / hs + 0.002);
      box(c.m('trim'), frame(k, Y, 0.002 * hs), [0.016 * hs, 0.022 * hs, 0.006 * hs], hd);
    }
    if (c.torn) cracks(c, 'trim', 'head', (th, t) => off(th, t) + 0.003 * hs, te - 0.025, te + 0.035, FRONT - 0.8, FRONT + 0.3);
  },
});

registerPart({
  id: 'hud',
  slot: 'glasses',
  ...filed('scifi'),
  label: 'HUD eyepiece',
  channels: {
    main: { label: 'Ear piece & arm', color: '#2b2e35', kind: 'plastic' },
    lens: { label: 'Display', color: '#7fe3d2', kind: 'glass', opacity: 0.42 },
    metal: { label: 'Fittings', color: '#9aa0a8', kind: 'metal' },
    glow: GLOW,
  },
  build(c) {
    const head = c.t.head;
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const te = head.m('eyes');
    const face = faceOff(c, 86);
    const off: Gap = (th, t) => Math.max(face(th) + 0.004 * hs, hairOffsetAt(c, t, th) + 0.002 * hs);
    // worn on the left: a module over the ear, an arm round the temple, a pane in front of the eye
    const e0 = 0.16;
    const ep = on(head, te + 0.012, e0, off(e0, te));
    block(c.m('main'), ep, Y, 0.03 * hs, 0.044 * hs, 0.011 * hs, hd, 0.82);
    strip(c, 'main', 'head', (k) => [te + 0.03, lerp(e0 + 0.1, FRONT - 0.66, k)], off, 0.0048 * hs, 10, 0.0036 * hs);
    const p0 = FRONT - 0.7;
    const p1 = FRONT - 0.14;
    c.loft('lens', 'head', { from: te - 0.03, to: te + 0.048, theta: [p0, p1], steps: 3, cols: 8, lipStart: 0.0012, lipEnd: 0.0012, offset: (_k, th, t) => off(th, t) + 0.002 * hs });
    strip(c, 'metal', 'head', (k) => [te + 0.05, lerp(p0, p1, k)], (th, t) => off(th, t) + 0.0014 * hs, 0.0026 * hs, 6, 0.003 * hs);
    const g = lit(c, 'main');
    strip(c, g, 'head', (k) => [te + 0.012, lerp(p0 + 0.1, p1 - 0.08, k)], (th, t) => off(th, t) + 0.0034 * hs, 0.0013 * hs, 5, 0.0008);
    strip(c, g, 'head', (k) => [te + 0.03 - 0.03 * k, p0 + 0.2], (th, t) => off(th, t) + 0.0034 * hs, 0.0013 * hs, 3, 0.0008);
    slab(c.m(g), { p: ep.p.clone().addScaledVector(ep.n, 0.011 * hs).add(new Vector3(0, 0.008 * hs, 0)), n: ep.n }, Y, 0.008 * hs, 0.014 * hs, 0.003 * hs, hd, { square: 0.75, rows: 3, cols: 6 });
    if (c.torn) cracks(c, 'main', 'head', (th, t) => off(th, t) + 0.0036 * hs, te - 0.02, te + 0.04, p0 + 0.05, p1 - 0.05);
  },
});

registerPart({
  id: 'optics',
  slot: 'glasses',
  ...filed('scifi'),
  label: 'Tri-lens optics',
  channels: {
    main: { label: 'Housings', color: '#4a515c', kind: 'metal' },
    trim: { label: 'Face band & strap', color: '#1e2126', kind: 'rubber' },
    glow: { ...GLOW, color: '#54f08a', label: 'Lenses' },
  },
  build(c) {
    // on the eyes themselves, looking where they look: a cup and a stepped tube before each, and between and above
    // them, on the plate that holds the two together, the third, a small one that sees far
    const f = G.fit(c, { wrap: 0, tilt: 0, out: 0.004 });
    const hs = f.hs, hd = c.rigid('Head'), head = c.t.head, te = head.m('eyes'), R = 0.74 * f.W;
    const tube = (m: Matrix4, r: number, len: number, n: number) => {
      const turned = (ch: string, prof: [number, number][]) => lathe(c.m(ch), prof.map(([x, y]) => [x * r, y * hs] as [number, number]), m, hd, { cols: 16 });
      turned('main', [[0.9, 0], [0.9, len * 0.42], [1.02, len * 0.46], [1.02, len * 0.62], [0.92, len * 0.66], [0.92, len * 0.8], [1.1, len * 0.86], [1.1, len], [0.86, len + 0.001], [0.8, len - 0.005]]);
      // a ring to turn, ribbed, and the lens deep in its hood
      turned('trim', [[1.02, len * 0.47], [1.07, len * 0.49], [1.07, len * 0.59], [1.02, len * 0.61]]);
      turned(lit(c, 'trim', n), [[0.82, len - 0.0055], [0.55, len - 0.003], [0, len - 0.002]]);
    };
    for (const sgn of [1, -1]) {
      const M = f.M(sgn);
      lathe(c.m('trim'), ([[0.8, -0.014], [1.16, -0.012], [1.22, -0.006], [1.04, 0.005], [0.8, 0.005]] as [number, number][]).map(([x, y]) => [x * R, y * hs] as [number, number]), M, hd, { cols: 16 });
      if (sgn > 0 || !lost(c, 1, 0.4)) tube(M, R, sgn > 0 ? 0.044 : 0.037, sgn > 0 ? 0 : 1);
    }
    // the plate from one to the other over the bridge of the nose, and the little scope on it
    const a = f.P(1, -f.W * 0.72, 0.16 * f.W, 0.011 * hs), b = f.P(-1, -f.W * 0.72, 0.16 * f.W, 0.011 * hs), mid = a.clone().lerp(b, 0.5);
    box(c.m('main'), new Matrix4().setPosition(mid), [a.distanceTo(b), 0.017 * hs, 0.012 * hs], hd);
    const up = mid.clone().add(new Vector3(0, 0.94 * R + 0.006 * hs, 0));
    box(c.m('main'), new Matrix4().setPosition(mid.clone().lerp(up, 0.5)), [0.011 * hs, up.y - mid.y + 0.008 * hs, 0.01 * hs], hd);
    tube(stand(up, Z, [1, 1, 1], Y), 0.5 * R, 0.03, 2);
    // the strap: off the outer side of each cup, round over the ears
    const t1 = Math.max(te + 0.03, G.earTopT(c) + 0.04), a0 = 56;
    headStrap(c, 'trim', t1, a0, 0.008);
    for (const sgn of [1, -1]) {
      const th = FRONT - sgn * a0 * DEG, end = onHead(c, t1, th, hairOffsetAt(c, t1, th) / c.d.hs + 0.0025).p, cup = f.P(sgn, R * 1.12, 0, -0.005 * hs);
      const m = G.clearHead(c, cup.clone().lerp(end, 0.5), 0.004 * hs);
      sweep(c.m('trim'), [cup, m, end, end.clone().add(new Vector3(0, 0, -0.006 * hs))], () => [0.008 * hs, 0.0017 * hs], hd, { caps: true, cols: 6, up: Y });
    }
  },
});

// ---- shoulders -----------------------------------------------------------------------

/** A chamfered block: a ball squared off to flat faces with bevelled edges. */
function chamfer(sink: Sink, m: Matrix4, skin: Skin, k = 0.78, rows = 8, cols = 12): void {
  ball(sink, m, skin, { rows, cols, warp: (q) => void q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), Math.abs(q.z), k)) });
}
const _qq = new Quaternion();
const at3 = (p: Vector3): Matrix4 => new Matrix4().makeTranslation(p.x, p.y, p.z);
const sized = (m: Matrix4, x: number, y: number, z: number): Matrix4 => m.clone().scale(new Vector3(x, y, z));
const ROT_X = new Matrix4().makeRotationX(90 * DEG);

registerPart({
  id: 'rank',
  slot: 'shoulders',
  ...filed('modern scifi'),
  label: 'Rank slides & badge',
  channels: {
    main: { label: 'Slides', color: '#1f2a44' },
    bars: { label: 'Bars', color: '#d9c070', kind: 'metal' },
    badge: { label: 'Badge', color: '#c9ccd2', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const arm = c.t.armL;
    const t = c.t.torso;
    const g = armGap(c) + 0.002;
    const UP = 90 * DEG;
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      const AL = tube.length;
      const t0 = arm.m('shoulder', -0.052);
      const t1 = arm.m('shoulder', 0.006);
      // a cloth slide on the strap of each shoulder, with the bars of the rank across it
      patch(c, 'main', tube, t0, t1, UP - 0.36, UP + 0.36, g, 0.0044, 4);
      const bars = c.torn && sgn < 0 ? [] : c.ragged && sgn < 0 ? [0.034] : [0.02, 0.034];
      for (const d of bars) patch(c, 'bars', tube, t0 + (d - 0.0042) / AL, t0 + (d + 0.0042) / AL, UP - 0.28, UP + 0.28, g + 0.0052, 0.002, 2);
    });
    // on the right breast of whatever top is worn (the left has the pocket): a name tape and, under it, a badge like a
    // small shield with a bar across
    if (!c.wears('top')) return;
    const ease = topEase(c);
    const G = topLayer(c) + 0.0015;
    const th = FRONT + 0.47;
    const tt = t.m('chest', 0.03);
    const at = on(t, tt, th, G + ease(th, tt));
    const sk = skinAt(t, tt);
    const m = frame(at, Y);
    const P = (x: number, y: number, z = 0) => new Vector3(x, y, z).applyMatrix4(m);
    box(c.m('main'), frame({ p: P(0, 0.019, 0.0008), n: at.n }, Y), [0.05, 0.0125, 0.0022], sk);
    if (!c.ragged) for (const x of [-0.012, 0.003, 0.014]) box(c.m('ink'), frame({ p: P(x - 0.003, 0.019, 0.0022), n: at.n }, Y), [x < 0 ? 0.012 : 0.008, 0.0028, 0.0008], sk);
    if (c.torn) return;
    slab(c.m('badge'), { p: P(0, -0.008, 0), n: at.n }, Y, 0.03, 0.032, 0.0036, sk, { square: 0.8, taper: 0.3, rows: 4, cols: 8 });
    box(c.m('bars'), frame({ p: P(0, -0.004, 0.0034), n: at.n }, Y), [0.019, 0.005, 0.0016], sk);
  },
});

registerPart({
  id: 'powerpads',
  slot: 'shoulders',
  ...filed('scifi'),
  label: 'Power pauldrons',
  channels: {
    main: { label: 'Plates', color: '#66727f', kind: 'metal' },
    trim: { label: 'Frame', color: '#2b3038', kind: 'metal' },
    accent: { label: 'Markings', color: '#d98a2b', kind: 'plastic' },
    glow: GLOW,
  },
  build(c) {
    const d = c.d;
    const arm = c.t.armL;
    const G = topLayer(c);
    const R = arm.ring(arm.m('shoulder')).r[2] + G + 0.02;
    c.sides((side, sgn, bone) => {
      const tube = c.tube('arm', side);
      const skin = mixSkin([bone('Deltoid'), 0.5], [bone('Shoulder'), 0.5]);
      // a lame on the arm under each pad, then the pad itself: a rib over the top and a light let into its face
      c.loft('trim', tube, { from: arm.m('shoulder', 0.03), to: arm.m('shoulder', 0.12), steps: 4, lipStart: 0.006, lipEnd: 0.007, offset: (k) => G + 0.006 + 0.008 * k * k });
      if (sgn < 0 && lost(c, 1, 0.5)) return;
      shoulderCap(c, 'main', sgn, R, skin, 0.018);
      const ctr = new Vector3(sgn * (d.shX + 0.006), d.shoulderY + 0.018, 0);
      const out = new Vector3(sgn * Math.cos(0.3), -Math.sin(0.3), 0);
      const up = new Vector3(sgn * Math.sin(0.3), Math.cos(0.3), 0);
      const top: Pt = { p: ctr.clone().addScaledVector(up, R * 0.82), n: up };
      block(c.m('trim'), top, Z, 0.04, R * 2.2, 0.012, skin, 0.84);
      const face: Pt = { p: ctr.clone().addScaledVector(out, R * 1.13).addScaledVector(up, R * 0.3), n: out };
      slab(c.m('trim'), face, Z, R * 0.42, R * 1.5, 0.006, skin, { square: 0.85, rows: 4, cols: 8 });
      slab(c.m(lit(c, 'accent', sgn > 0 ? 0 : 1)), { p: face.p.clone().addScaledVector(out, 0.0075), n: out }, Z, R * 0.24, R * 1.15, 0.004, skin, { square: 0.85, rows: 4, cols: 8 });
      if (sgn > 0) for (const z of [0.5, -0.5]) slab(c.m('accent'), { p: ctr.clone().addScaledVector(up, R * 0.84).add(new Vector3(sgn * R * 0.55, -R * 0.1, z * R * 1.2)), n: up.clone().addScaledVector(out, 0.5).normalize() }, Z, R * 0.4, R * 0.22, 0.003, skin, { square: 0.85, rows: 3, cols: 6 });
    });
  },
});

registerPart({
  id: 'launcher',
  slot: 'shoulders',
  ...filed('scifi'),
  label: 'Shoulder launcher',
  channels: {
    main: { label: 'Pod', color: '#59616d', kind: 'metal' },
    trim: { label: 'Mount & tubes', color: '#22252b', kind: 'metal' },
    strap: { label: 'Straps', color: '#2c2e2b', kind: 'cloth' },
    accent: { label: 'Warheads', color: '#c8452f', kind: 'plastic' },
    glow: { ...GLOW, color: '#ff3b30', label: 'Sight' },
  },
  build(c) {
    const d = c.d;
    const t = c.t.torso;
    const hs = d.hs;
    const chest = c.rigid('Chest');
    const G = topLayer(c);
    // carried on the right: a saddle on the shoulder strapped front and back, the pod on a pivot above it
    const x0 = -Math.max(d.shX - 0.045, 0.085 * hs + 0.062);
    for (const a of [FRONT + 0.95, BACK - 0.95]) strip(c, 'strap', 'torso', (f) => [lerp(t.m('chest', -0.03), t.m('collar', 0.004), f), a + (a < Math.PI ? 0.22 : -0.22) * f], G + 0.001, 0.012, 10, 0.0034);
    strip(c, 'strap', 'torso', (f) => [t.m('chest', -0.03), lerp(FRONT + 0.95, BACK - 0.95, f)], G + 0.001, 0.011, 12, 0.0034);
    const saddle: Pt = { p: new Vector3(x0, d.shoulderY + 0.05 + G * 0.7, -0.012), n: new Vector3(-0.3, 1, -0.05).normalize() };
    slab(c.m('trim'), saddle, Z, 0.085, 0.13, 0.022, chest, { square: 0.8, rows: 5, cols: 10 });
    const base = new Vector3(x0 - 0.004, d.shoulderY + 0.088 + G * 0.7, -0.028);
    chamfer(c.m('trim'), sized(at3(base), 0.02, 0.03, 0.03), chest, 0.7, 5, 8);
    const m = at3(base.clone().add(new Vector3(0, 0.056, 0.012))).multiply(new Matrix4().makeRotationX(-0.14));
    const P = inFrame(m);
    chamfer(c.m('main'), sized(m, 0.05, 0.041, 0.095), chest, 0.82, 8, 12);
    chamfer(c.m('trim'), sized(m.clone().multiply(new Matrix4().makeTranslation(0, 0, 0.004)), 0.053, 0.044, 0.02), chest, 0.82, 5, 12);
    // four tubes in the face, a warhead in each that is still loaded; the sight on the inboard side
    let n = 0;
    for (const ix of [1, -1])
      for (const iy of [1, -1]) {
        const tm = m.clone().multiply(new Matrix4().makeTranslation(ix * 0.022, iy * 0.018, 0.094)).multiply(ROT_X);
        lathe(c.m('trim'), [[0.017, -0.004], [0.017, 0.006], [0.0125, 0.006], [0.0125, -0.02]], tm, chest, { cols: 10 });
        if (!lost(c, 2 + n++, 0.6)) lathe(c.m('accent'), [[0.0115, -0.018], [0.0115, -0.004], [0.007, 0.004], [0, 0.007]], tm, chest, { cols: 8 });
      }
    const sn = new Vector3(1, 0, 0);
    slab(c.m('trim'), { p: P(0.05, 0.008, 0.03), n: sn }, Z, 0.03, 0.07, 0.014, chest, { square: 0.8, rows: 4, cols: 8 });
    lathe(c.m(lit(c, 'trim')), [[0.009, 0], [0.006, 0.004], [0, 0.004]], at3(P(0.058, 0.008, 0.066)).multiply(ROT_X), chest, { cols: 8 });
    lathe(c.m('trim'), [[0.03, 0], [0.034, 0.012], [0.024, 0.02], [0.018, 0.012]], at3(P(0, 0, -0.09)).multiply(new Matrix4().makeRotationX(-90 * DEG)), chest, { cols: 10 });
  },
});

registerPart({
  id: 'drone',
  slot: 'shoulders',
  ...filed('scifi'),
  label: 'Shoulder drone',
  about: 'A drone the size of two fists docked on the left shoulder: a pod with one lit eye in front, a ducted rotor out on each side, a fin and a whip aerial behind, clipped to a post on a saddle that is strapped front and back. It goes up when it is sent and comes back to its post. Scouts, surveyors, couriers, anybody who wants eyes round the corner. A torn one has lost a rotor.',
  walks: ['guard', 'rogue', 'learned', 'traveller', 'labourer'],
  channels: {
    main: { label: 'Shell', color: '#d5dade', kind: 'plastic' },
    trim: { label: 'Dock & ducts', color: '#262a30', kind: 'metal' },
    strap: { label: 'Straps', color: '#2c2e2b', kind: 'cloth' },
    glow: { ...GLOW, label: 'Eye' },
  },
  build(c) {
    const d = c.d, t = c.t.torso, hs = d.hs, chest = c.rigid('Chest'), G = topLayer(c);
    // on the left: a saddle on the shoulder strapped front and back, a post on it, and the drone clipped to the post
    const x0 = Math.max(d.shX - 0.006, 0.085 * hs + 0.094), k = 1.3, big = (mm: Matrix4) => mm.multiply(new Matrix4().makeScale(k, k, k));
    for (const a of [FRONT - 0.95, BACK + 0.95]) strip(c, 'strap', 'torso', (f) => [lerp(t.m('chest', -0.03), t.m('collar', 0.004), f), a + (a < Math.PI ? -0.22 : 0.22) * f], G + 0.001, 0.012, 10, 0.0034);
    strip(c, 'strap', 'torso', (f) => [t.m('chest', -0.03), lerp(FRONT - 0.95, BACK + 0.95 - TAU, f)], G + 0.001, 0.011, 12, 0.0034);
    const saddle: Pt = { p: new Vector3(x0, d.shoulderY + 0.05 + G * 0.7, -0.012), n: new Vector3(0.3, 1, -0.05).normalize() };
    slab(c.m('trim'), saddle, Z, 0.085, 0.12, 0.02, chest, { square: 0.8, rows: 5, cols: 10 });
    const base = new Vector3(x0 + 0.004, d.shoulderY + 0.07 + G * 0.7, -0.016);
    lathe(c.m('trim'), [[0.016, 0], [0.016, 0.006], [0.008, 0.012], [0.008, 0.04], [0.013, 0.046], [0, 0.046]], at3(base), chest, { cols: 10 });
    const m = at3(base.clone().add(new Vector3(0, 0.046 + 0.028 * k, 0.008))).multiply(new Matrix4().makeRotationX(-0.1));
    const P0 = inFrame(m), P = (x: number, y: number, z: number) => P0(x * k, y * k, z * k);
    // the pod, a darker belly where it sits on the post, and the eye in its nose
    chamfer(c.m('main'), sized(m, 0.04 * k, 0.03 * k, 0.062 * k), chest, 0.9, 8, 12);
    chamfer(c.m('trim'), sized(m.clone().multiply(new Matrix4().makeTranslation(0, -0.02 * k, -0.004 * k)), 0.03 * k, 0.014 * k, 0.046 * k), chest, 0.8, 4, 10);
    lathe(c.m('trim'), [[0.019, -0.004], [0.021, 0.004], [0.015, 0.008], [0.015, 0.002]], big(at3(P(0, 0.002, 0.058)).multiply(ROT_X)), chest, { cols: 12 });
    lathe(c.m(lit(c, 'trim')), [[0.0145, 0.003], [0.011, 0.0085], [0, 0.0105]], big(at3(P(0, 0.002, 0.058)).multiply(ROT_X)), chest, { cols: 12 });
    // a duct on each side with its rotor in it, on a short arm
    for (const s of [1, -1]) {
      if (c.torn && s > 0) continue;
      const at = big(at3(P(s * 0.078, 0.004, 0.0)));
      sweep(c.m('trim'), [P(s * 0.036, 0.0, 0.0), P(s * 0.05, 0.004, 0.0)], 0.006 * k, chest, { cols: 6, caps: true });
      lathe(c.m('trim'), [[0.03, -0.011], [0.034, -0.006], [0.034, 0.006], [0.03, 0.011], [0.0275, 0.006], [0.0275, -0.006]], at, chest, { cols: 16 });
      lathe(c.m('main'), [[0, -0.007], [0.007, -0.006], [0.007, 0.006], [0, 0.009]], at, chest, { cols: 8 });
      for (let i = 0; i < 3; i++) box(c.m('trim'), at.clone().multiply(new Matrix4().makeRotationY((i / 3) * TAU + 0.4 * s)).multiply(new Matrix4().makeRotationX(0.3)).multiply(new Matrix4().makeTranslation(0.017, 0, 0)), [0.022, 0.0018, 0.008], chest);
    }
    // a fin and a whip aerial behind
    chamfer(c.m('main'), sized(m.clone().multiply(new Matrix4().makeTranslation(0, 0.028 * k, -0.05 * k)), 0.004 * k, 0.022 * k, 0.024 * k), chest, 0.6, 4, 6);
    if (!c.ragged) sweep(c.m('trim'), [P(0.012, 0.026, -0.04), P(0.014, 0.07, -0.06), P(0.016, 0.115, -0.09)], (f) => 0.0022 - 0.0008 * f, chest, { cols: 5, caps: true });
  },
});

registerPart({
  id: 'cowl',
  slot: 'shoulders',
  ...filed('scifi'),
  label: 'Armoured cowl',
  channels: {
    main: { label: 'Plates', color: '#4a515c', kind: 'metal' },
    trim: { label: 'Clasp & edging', color: '#1e2126', kind: 'metal' },
    glow: GLOW,
    ink: PANEL_INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const G = topLayer(c) + 0.005;
    const g = lit(c, 'trim');
    // a yoke over the chest, the shoulders and the blades, pointed front and back
    const dr = drape(c, G, Math.max(G, (c.has('top', 'sleeves') ? topLayer(c) : 0.004) + 0.008), 0.1), phi = (f: number) => drapePhi(f);
    const reach = (th: number) => 0.105 + 0.105 * Math.pow(near(th, FRONT, 0.95), 1.4) + 0.085 * Math.pow(near(th, BACK, 1.05), 1.4);
    drapeSheet(c, 'main', dr, () => 0, reach, () => 0, { rows: 10, cols: 64, lip: 0.007 });
    const edge = Array.from({ length: c.n(56) }, (_, i) => dr.at(phi(i / c.n(56)), reach(phi(i / c.n(56))) - 0.004, 0.001, new Vector3()));
    sweep(c.m('trim'), edge, 0.0046, (p: Vector3) => dr.skin(p), { closed: true, cols: 5 });
    // (the lines the plates are joined in)
    for (const th of [FRONT + 0.72, FRONT - 0.72, BACK + 0.75, BACK, BACK - 0.75]) {
      const pts = Array.from({ length: 9 }, (_, i) => dr.at(th, lerp(0.02, reach(th) - 0.014, i / 8), 0.0009, new Vector3()));
      sweep(c.m('ink'), pts, 0.0013, (p: Vector3) => dr.skin(p), { cols: 3 });
    }
    // the collar: standing clear of the neck, tall behind the head, open at the throat, lit along its edge
    const open = c.torn ? 0.95 : 0.55;
    const high = (th: number) => t.m('neckBase', 0.012 + 0.04 * near(th, BACK, 1.9));
    const flare = (k: number) => G - 0.002 + 0.028 * k * k;
    c.loft('main', 'torso', { from: t.m('neckBase', -0.03), to: high, theta: [FRONT + open, FRONT + TAU - open], steps: 7, cols: 32, lipStart: 0.004, lipEnd: 0.008, offset: (k) => flare(k) });
    strip(c, g, 'torso', (f) => { const th = FRONT + lerp(open + 0.06, TAU - open - 0.06, f); return [lerp(t.m('neckBase', -0.03), high(th), 0.78), th]; }, flare(0.78) + 0.0012, 0.0042, 30);
    // the clasp at the throat
    const cp = { p: dr.at(FRONT, reach(FRONT) - 0.05, 0, new Vector3()), n: dr.normal(FRONT, reach(FRONT) - 0.05, new Vector3()) };
    const cm = stand(cp.p, cp.n, [1, 1, 1], Y);
    const chest = c.rigid('Chest');
    lathe(c.m('trim'), [[0.028, 0], [0.028, 0.007], [0.02, 0.011], [0.017, 0.007]], cm, chest, { cols: 6 });
    lathe(c.m(lit(c, 'main', 1)), [[0.017, 0.006], [0.012, 0.009], [0, 0.009]], cm, chest, { cols: 6 });
  },
});

// ---- hip -----------------------------------------------------------------------------

/** A point on whatever covers the hips: `dy` metres above the hip line, `lift` proud of the clothes. */
function hipAt(c: Ctx, theta: number, dy = 0, lift = 0): Pt {
  const t = c.t.torso;
  const tt = t.tOf(c.d.hipY + dy);
  return on(t, tt, theta, waistGap(c)(theta, tt) + lift);
}
/** The clip an item hangs from: a tab of webbing over the belt line with a metal keeper. Returns the frame it hangs in. */
function hipClip(c: Ctx, strapCh: string, metalCh: string, theta: number, w = 0.03, skin = c.rigid('Hips')): Matrix4 {
  const a = hipAt(c, theta, 0.072, 0.0);
  slab(c.m(strapCh), a, Y, w, 0.05, 0.007, skin, { square: 0.85, rows: 4, cols: 6 });
  box(c.m(metalCh), frame(a, Y, 0.007), [w + 0.008, 0.008, 0.004], skin);
  return frame(hipAt(c, theta, 0.02, 0), Y, 0);
}

/** A blaster in its own frame (things.ts): a slab-sided receiver with a charge window, a shrouded barrel and a raked grip. `lamp` is the channel its lights are in. */
export function blasterGun(c: Ctx, metal: string, grip: string, lamp: string, M: Matrix4, skin: Skin): void {
  const g = c.m(metal);
  cut(g, M, [0, 0.06, 0.024], [0.0145, 0.02, 0.058], skin, { k: 0.84 });
  // the barrel in its shroud, ringed at the muzzle, and the emitter in it
  const bore = M.clone().multiply(xf([0, 0.064, 0.08], [Math.PI / 2, 0, 0]));
  lathe(g, [[0.0125, 0], [0.0125, 0.052], [0.016, 0.055], [0.016, 0.068], [0.0135, 0.071], [0.009, 0.071], [0.008, 0.062], [0, 0.062]], bore, skin, { cols: 8 });
  lathe(c.m(lamp), [[0.0055, 0.06], [0.0055, 0.068], [0, 0.07]], bore, skin, { cols: 6 });
  // a cell under the barrel, a rail along the top, the guard, and a charge window in either side
  cut(c.m(grip), M, [0, 0.036, 0.066], [0.0095, 0.009, 0.03], skin);
  cut(c.m(grip), M, [0, 0.083, 0.02], [0.006, 0.0045, 0.05], skin);
  bent(g, M, [[0, 0.04, 0.026], [0, 0.008, 0.03], [0, 0.006, 0.05], [0, 0.03, 0.058]], 0.005, 0.0026, skin);
  for (const s of [1, -1]) cut(c.m(lamp), M, [s * 0.0142, 0.062, 0.02], [0.0016, 0.006, 0.017], skin, { k: 0.85, rows: 4, cols: 6 });
  cut(c.m(grip), M, [0, -0.012, -0.004], [0.0125, 0.055, 0.019], skin, { turn: [0.3, 0, 0], k: 0.75 });
}

registerPart({
  id: 'blaster',
  slot: 'hip',
  ...filed('scifi'),
  label: 'Holstered blaster',
  keeps: { hipR: 'pistol' },
  channels: {
    main: { label: 'Holster', color: '#2c2e33', kind: 'plastic' },
    metal: { label: 'Blaster', color: '#8e969f', kind: 'metal' },
    grip: { label: 'Grip & straps', color: '#1a1b1e', kind: 'rubber' },
    glow: { ...GLOW, color: '#ff8a2a', label: 'Charge' },
  },
  build(c) {
    const skin = c.rigid('Hips');
    // on the right hip, forward of the arm, butt to the rear
    const th = Math.PI - 0.4;
    const m = hipClip(c, 'grip', 'metal', th, 0.044);
    const P = inFrame(m);
    // the blaster stands in it muzzle down, the receiver's end and the grip clear of the mouth
    const fwd = new Vector3(1, 0, 0).transformDirection(m);
    const M = c.keep('hipR', { bone: 'Hips', at: P(-0.0415, 0.062, 0.023), y: fwd, z: new Vector3(0, -1, 0), pull: [0, 0, -0.12] }, lost(c, 1, 0.45) ? null : (M) => blasterGun(c, 'metal', 'grip', lit(c, 'grip'), M, skin));
    // a hard shell cut to it, banded below its mouth
    holster(c.m('main'), M, skin, 0.165, 0.021);
    pocket(c.m('grip'), holsterFrame(M), [0.045, -0.058, 0], [0.047, 0.01, 0.0225], skin, { k: 0.86, rows: 3, cols: 12 });
  },
});

registerPart({
  id: 'cells',
  slot: 'hip',
  ...filed('scifi'),
  label: 'Power cells',
  channels: {
    main: { label: 'Carrier', color: '#2c2e33', kind: 'plastic' },
    metal: { label: 'Cell caps', color: '#9aa0a8', kind: 'metal' },
    strap: { label: 'Webbing', color: '#1a1b1e', kind: 'cloth' },
    glow: { ...GLOW, color: '#7cf04a', label: 'Charge' },
  },
  build(c) {
    // on the left hip, towards the front: three cells in a rack that gives way to the thigh
    const skin = c.rigid('LeftBelt'), m = hipClip(c, 'strap', 'metal', FRONT - 0.95, 0.07, skin);
    const P = inFrame(m);
    const out = new Vector3(0, 0, 1).transformDirection(m);
    slab(c.m('main'), { p: P(0, -0.012, 0), n: out }, Y, 0.094, 0.07, 0.012, skin, { square: 0.85, rows: 4, cols: 8 });
    slab(c.m('strap'), { p: P(0, -0.014, 0.022), n: out }, Y, 0.098, 0.016, 0.006, skin, { square: 0.85, rows: 3, cols: 8 });
    for (let i = 0; i < 3; i++) {
      if (i === 1 && lost(c, 1, 0.6)) continue;
      const cm = at3(P((i - 1) * 0.029, -0.046, 0.017));
      lathe(c.m('metal'), [[0, 0], [0.011, 0], [0.013, 0.003], [0.013, 0.014], [0.0115, 0.016]], cm, skin, { cols: 10 });
      lathe(c.m(lit(c, 'main', i)), [[0.0115, 0.015], [0.0115, 0.05]], cm, skin, { cols: 10 });
      lathe(c.m('metal'), [[0.0115, 0.049], [0.013, 0.051], [0.013, 0.062], [0.009, 0.066], [0.005, 0.066], [0.005, 0.071], [0, 0.071]], cm, skin, { cols: 10 });
    }
  },
});

/** How far the datapad's sleeve stands off the hip: room for the fingers that go in behind the slate. */
const SLEEVE_OFF = 0.005;
/** And how far it is canted, degrees. */
const SLEEVE_CANT = 38;

registerPart({
  id: 'datapad',
  slot: 'hip',
  ...filed('scifi'),
  label: 'Datapad',
  keeps: { hipL: 'datapad' },
  channels: {
    main: { label: 'Sleeve', color: '#3a3d45', kind: 'cloth' },
    trim: { label: 'Slate', color: '#17181b', kind: 'plastic' },
    metal: { label: 'Clip & bumpers', color: '#9aa0a8', kind: 'metal' },
    glow: { ...GLOW, label: 'Screen' },
  },
  build(c) {
    const skin = c.rigid('Hips');
    // behind the left hip: the library's datapad (`props.ts`) upright in an open sleeve, screen outwards. The sleeve
    // stands off the hip on a padded back and has no side to the front: the hand of this side comes in level from
    // there, its back to the hip and its fingers toward the spine behind the slate, the thumb over the screen, and
    // has the slate lying on its palm as `TakeNotes` holds one when it turns it up before the body (`SlateTake`).
    const { w: W, h: H, deep: T } = DATAPAD, off = SLEEVE_OFF;
    const hand = clamp(c.d.handLen / (0.172 * 1.27), 0.8, 1.2);
    // the slate's middle in the clip's frame, its top just under the keeper; and the sleeve is canted about it, the
    // top toward the spine, as far as a hand that comes down to the hip from its shoulder is slanted there
    const my = 0.044 - H / 2;
    const m = hipClip(c, 'main', 'metal', -0.7, 0.05).multiply(xf([0, my, 0], [0, 0, -SLEEVE_CANT * DEG])).multiply(xf([0, -my, 0]));
    const P = inFrame(m);
    const out = new Vector3(0, 0, 1).transformDirection(m), up = new Vector3(0, 1, 0).transformDirection(m), in_ = new Vector3(1, 0, 0).transformDirection(m);
    const pt = (x: number, y: number, z: number): Pt => ({ p: P(x, y, z + off), n: out });
    slab(c.m('main'), { p: P(0.012, my - 0.024, 0), n: out }, up, 0.07, 0.078, off - 0.002, skin, { square: 0.85, rows: 4, cols: 6 });
    slab(c.m('main'), pt(0, my - H / 2 + 0.024, T / 2), up, W + 0.014, 0.06, T + 0.006, skin, { square: 0.85, rows: 4, cols: 8 });
    slab(c.m('main'), pt(W / 2 + 0.001, my - 0.004, T / 2), up, 0.013, H - 0.036, T + 0.005, skin, { square: 0.85, rows: 4, cols: 6 });
    // a tab with a snap over the top corner by the spine holds it in
    slab(c.m('main'), pt(W / 2 - 0.016, my + H / 2 - 0.006, T + 0.001), up, 0.022, 0.034, 0.005, skin, { square: 0.85, rows: 3, cols: 5 });
    box(c.m('metal'), frame(pt(W / 2 - 0.016, my + H / 2 - 0.012, T + 0.004), up), [0.009, 0.009, 0.003], skin);
    const at = P(0, my, off + HELD_PALM * hand).addScaledVector(in_, -DATAPAD.at[0]).addScaledVector(up, -DATAPAD.at[1]);
    c.keep('hipL', { bone: 'Hips', at, y: up, z: out, pull: [-0.02, 0.062, 0.004] }, (k) =>
      drawProp('datapad', k, skin, (ch) => c.m(ch === 'glow' ? lit(c, 'trim') : ch === 'trim' ? 'metal' : 'trim'), { hand, worn: c.torn ? 3 : c.ragged ? 2 : 1 }));
  },
});

registerPart({
  id: 'grenades',
  slot: 'hip',
  ...filed('scifi'),
  label: 'Pulse grenades',
  channels: {
    main: { label: 'Casings', color: '#4f5a48', kind: 'metal' },
    metal: { label: 'Caps & levers', color: '#9aa0a8', kind: 'metal' },
    strap: { label: 'Webbing', color: '#1a1b1e', kind: 'cloth' },
    glow: { ...GLOW, color: '#ff3b30', label: 'Arming lights' },
  },
  build(c) {
    // a pair clipped to the right hip, towards the front, that gives way to the thigh
    const skin = c.rigid('RightBelt'), m = hipClip(c, 'strap', 'metal', FRONT + 0.95, 0.064, skin);
    const P = inFrame(m);
    for (let i = 0; i < 2; i++) {
      if (i === 0 && lost(c, 1, 0.6)) continue;
      const x = (i - 0.5) * 0.046;
      const gm = at3(P(x, -0.034, 0.024));
      ball(c.m('main'), sized(gm, 0.021, 0.024, 0.021), skin, { rows: 8, cols: 12, warp: (q) => void (q.y = Math.sign(q.y) * Math.pow(Math.abs(q.y), 0.8)) });
      lathe(c.m('metal'), [[0.022, -0.004], [0.0225, 0], [0.022, 0.004]], gm, skin, { cols: 12 });
      lathe(c.m('metal'), [[0.012, 0.02], [0.012, 0.03], [0.008, 0.033], [0, 0.033]], gm, skin, { cols: 8 });
      lathe(c.m(lit(c, 'strap', i)), [[0.0215, 0.0065], [0.0195, 0.0115]], gm, skin, { cols: 12 });
      sweep(c.m('metal'), [P(x, -0.004, 0.026), P(x + 0.013, -0.006, 0.03), P(x + 0.021, -0.03, 0.036), P(x + 0.021, -0.046, 0.034)], () => [0.004, 0.0013], skin, { caps: true, cols: 5, up: Z });
      sweep(c.m('metal'), [P(x - 0.006, 0.0, 0.026), P(x - 0.012, 0.012, 0.026), P(x - 0.006, 0.022, 0.014)], 0.0014, skin, { cols: 4 });
    }
  },
});

// ---- back ----------------------------------------------------------------------------

/** How far off the torso something worn over the top sits, easy tops included. */
function overTop2(c: Ctx, extra = 0.001): Gap {
  const ease = topEase(c);
  const g = (c.wears('top') ? topLayer(c) : 0.004) + extra;
  return (th, tt) => g + ease(th, tt);
}
/** Shoulder straps for a pack: two down the chest joined by a sternum strap, a pad over each shoulder. */
function packStraps(c: Ctx, strapCh: string, metalCh: string): void {
  const t = c.t.torso;
  const d = c.d;
  const G = overTop2(c);
  const chest = c.rigid('Chest');
  // from behind the pack over each shoulder, down the chest and back round under the arm, thinner from the adjuster on
  const path = along([[-62, -0.09], [-55, -0.008], [-24, 0.046], [22, 0.05], [50, 0.002], [54, -0.08], [50, -0.16], [36, -0.215], [8, -0.245], [-30, -0.255], [-66, -0.25]], 4), skin = torsoSkin(c);
  const gap = topGap(c) + (c.has('cape') ? 0.02 : 0.003);
  for (const s of [1, -1]) {
    const pts = path.map(([a, dy]) => onTorso(c, s > 0 ? a * DEG : Math.PI - a * DEG, d.shoulderY + dy, gap));
    ribbon(c.m(strapCh), pts, (f) => lerp(0.0165, 0.0085, smoothstep(0.6, 0.64, f)), (f) => lerp(0.0065, 0.0032, smoothstep(0.6, 0.64, f)), skin);
  }
  const ts = t.m('chest', -0.04);
  strip(c, strapCh, 'torso', (f) => [ts, FRONT + lerp(-0.78, 0.78, f)], (th, tt) => G(th, tt) + 0.002, 0.009, 10, 0.003);
  const b = on(t, ts, FRONT, G(FRONT, ts) + 0.004 + shoulderLift(c)(FRONT, ts));
  box(c.m(metalCh), frame(b, Y, 0.002), [0.03, 0.024, 0.005], chest);
}

registerPart({
  id: 'courierbox',
  slot: 'back',
  ...filed('modern scifi wasteland'),
  label: 'Courier box',
  about: 'A square insulated box as broad as the back and deeper than a pack, carried on two shoulder straps: a zipped lid, a blank panel and a reflective band behind. Whoever brings hot food, cold medicine or a parcel through traffic on two wheels or on foot.',
  walks: ['labourer', 'traveller'],
  channels: {
    main: { label: 'Box', color: '#e2702a', kind: 'plastic' },
    trim: { label: 'Zip, edges & buckle', color: '#22252b', kind: 'plastic' },
    panel: { label: 'Panel', color: '#f1efe8', kind: 'plastic' },
    accent: { label: 'Reflective band', color: '#d9e14a', kind: 'plastic' },
    strap: { label: 'Straps & handle', color: '#1f2022', kind: 'cloth' },
  },
  build(c) {
    const d = c.d, chest = c.rigid('Chest'), k = backScale(c), z0 = backStand(c);
    packStraps(c, 'strap', 'trim');
    const W = 0.185 * k, H = 0.2, D = 0.135;
    const C = new Vector3(0, d.chestY + 0.0, -(z0 + D));
    const back = new Vector3(0, 0, -1), at = (x: number, y: number, z: number) => C.clone().add(new Vector3(x * W, y * H, z * D));
    chamfer(c.m('main'), sized(at3(C), W, H, D), chest, 0.63, 14, 20);
    // the lid: a zip round the box a hand below the top, and a welt round the foot
    box(c.m('trim'), at3(at(0, 0.7, 0)), [2 * W + 0.005, 0.009, 2 * D + 0.005], chest);
    box(c.m('trim'), at3(at(0, -0.93, 0)), [2 * W + 0.005, 0.026, 2 * D + 0.005], chest);
    // behind: the blank panel, and the band that shows in headlights (half peeled off a torn box)
    slab(c.m('panel'), { p: at(0, 0.18, -1).add(new Vector3(0, 0, -0.001)), n: back }, Y, W * 1.3, H * 0.62, 0.004, chest, { square: 0.9, rows: 4, cols: 8 });
    slab(c.m('accent'), { p: at(c.torn ? 0.4 : 0, -0.5, -1).add(new Vector3(0, 0, -0.001)), n: back }, Y, W * (c.torn ? 0.9 : 1.7), 0.036, 0.003, chest, { square: 0.9, rows: 3, cols: 8 });
    for (const s of [1, -1]) slab(c.m('accent'), { p: at(s, -0.5, 0).add(new Vector3(s * 0.001, 0, 0)), n: new Vector3(s, 0, 0) }, Y, D * 1.5, 0.036, 0.003, chest, { square: 0.9, rows: 3, cols: 8 });
    // a grab handle on the lid
    sweep(c.m('strap'), [at(-0.3, 1, 0), at(-0.24, 1, 0).add(new Vector3(0, 0.03, 0)), at(0.24, 1, 0).add(new Vector3(0, 0.03, 0)), at(0.3, 1, 0)], (): [number, number] => [0.012, 0.003], chest, { cols: 6, caps: true, up: new Vector3(0, 0, 1) });
  },
});

registerPart({
  id: 'jetpack',
  slot: 'back',
  ...filed('scifi'),
  label: 'Jump pack',
  channels: {
    main: { label: 'Shell', color: '#d8d5cc', kind: 'metal' },
    trim: { label: 'Frame & nozzles', color: '#2b3038', kind: 'metal' },
    accent: { label: 'Markings', color: '#c8452f', kind: 'plastic' },
    strap: { label: 'Straps', color: '#2c2e2b', kind: 'cloth' },
    glow: { ...GLOW, color: '#ffa23a', label: 'Burners' },
  },
  build(c) {
    const d = c.d;
    const chest = c.rigid('Chest');
    const k = backScale(c);
    const z0 = backStand(c);
    packStraps(c, 'strap', 'trim');
    const C = new Vector3(0, d.chestY + 0.035, -(z0 + 0.042));
    // the spine block between two thruster pods
    chamfer(c.m('trim'), sized(at3(C), 0.062 * k, 0.125, 0.044), chest, 0.8, 8, 12);
    chamfer(c.m('main'), sized(at3(C.clone().add(new Vector3(0, 0.02, -0.03))), 0.04 * k, 0.07, 0.024), chest, 0.78, 6, 10);
    slab(c.m('accent'), { p: C.clone().add(new Vector3(0, 0.05, -0.054)), n: new Vector3(0, 0, -1) }, Y, 0.05 * k, 0.014, 0.003, chest, { square: 0.85, rows: 3, cols: 6 });
    for (const s of [1, -1]) {
      const dead = s < 0 && c.torn;
      const pm = at3(C.clone().add(new Vector3(s * 0.098 * k, 0, -0.014))).multiply(new Matrix4().makeRotationZ(-s * 0.06));
      lathe(c.m('main'), [[0.03, -0.1], [0.046, -0.085], [0.05, -0.04], [0.05, 0.085], [0.044, 0.125], [0.03, 0.15], [0.012, 0.16], [0, 0.16]], pm, chest, { cols: 14 });
      lathe(c.m('trim'), [[0.03, -0.1], [0.036, -0.125], [0.03, -0.165], [0.021, -0.165], [0.019, -0.13]], pm, chest, { cols: 12 });
      lathe(c.m(dead ? 'trim' : lit(c, 'trim', s > 0 ? 0 : 1)), [[0, -0.128], [0.0195, -0.14]], pm, chest, { cols: 10 });
      for (const y of [0.06, -0.05]) lathe(c.m('trim'), [[0.0505, y - 0.008], [0.053, y - 0.006], [0.053, y + 0.006], [0.0505, y + 0.008]], pm, chest, { cols: 14 });
      // an intake at the top, a vent glowing down the back, a stub wing
      const P = inFrame(pm);
      const back = new Vector3(0, 0, -1);
      slab(c.m(dead ? 'trim' : lit(c, 'trim', 2)), { p: P(0, 0.002, -0.0495), n: back }, Y, 0.012, 0.07, 0.003, chest, { square: 0.85, rows: 4, cols: 6 });
      if (!(s > 0 && lost(c, 1, 0.5))) chamfer(c.m('main'), sized(at3(P(s * 0.06, 0.07, -0.004)).multiply(new Matrix4().makeRotationZ(-s * 0.7)), 0.036, 0.05, 0.006), chest, 0.6, 5, 8);
    }
  },
});

registerPart({
  id: 'tanks',
  slot: 'back',
  ...filed('scifi'),
  label: 'Air tanks',
  channels: {
    main: { label: 'Tanks', color: '#d9a521', kind: 'metal' },
    metal: { label: 'Valves & bands', color: '#9aa0a8', kind: 'metal' },
    trim: { label: 'Backplate', color: '#2b3038', kind: 'plastic' },
    strap: { label: 'Straps & hose', color: '#2c2e2b', kind: 'rubber' },
    glow: { ...GLOW, color: '#7cf04a', label: 'Gauge' },
  },
  build(c) {
    const d = c.d;
    const t = c.t.torso;
    const chest = c.rigid('Chest');
    const k = backScale(c);
    const z0 = backStand(c);
    packStraps(c, 'strap', 'metal');
    const C = new Vector3(0, d.chestY + 0.02, -(z0 + 0.012));
    chamfer(c.m('trim'), sized(at3(C), 0.1 * k, 0.15, 0.014), chest, 0.82, 6, 10);
    const r = 0.044 * Math.sqrt(k);
    for (const s of [1, -1]) {
      const tm = at3(C.clone().add(new Vector3(s * (r + 0.004), 0, -(r + 0.012))));
      if (s < 0 && lost(c, 1, 0.4)) continue;
      lathe(c.m('main'), [[0, -0.17], [r * 0.6, -0.164], [r * 0.92, -0.145], [r, -0.12], [r, 0.1], [r * 0.9, 0.135], [r * 0.55, 0.16], [r * 0.3, 0.166]], tm, chest, { cols: 14 });
      lathe(c.m('metal'), [[r * 0.32, 0.162], [r * 0.32, 0.182], [r * 0.2, 0.186], [0, 0.186]], tm, chest, { cols: 8 });
      for (const y of [0.07, -0.08]) lathe(c.m('metal'), [[r + 0.0005, y - 0.011], [r + 0.003, y - 0.009], [r + 0.003, y + 0.009], [r + 0.0005, y + 0.011]], tm, chest, { cols: 14 });
    }
    // the manifold across the valves, its gauge, and the hose over the left shoulder to the chest strap
    const my = C.y + 0.178;
    const mz = C.z - (r + 0.012);
    cyl(c.m('metal'), xf([0, my, mz], [0, 0, 90 * DEG]), 0.008, 0.008, 2 * r + 0.03, chest, 8);
    chamfer(c.m('metal'), sized(at3(new Vector3(0, my + 0.004, mz)), 0.02, 0.018, 0.018), chest, 0.75, 5, 8);
    lathe(c.m(lit(c, 'trim')), [[0.011, 0], [0.008, 0.004], [0, 0.004]], at3(new Vector3(0, my + 0.004, mz - 0.018)).multiply(new Matrix4().makeRotationX(-90 * DEG)), chest, { cols: 8 });
    const G = overTop2(c, 0.012);
    const end = on(t, t.m('chest', -0.04), FRONT - 0.5, G(FRONT - 0.5, t.m('chest', -0.04)));
    const sh = new Vector3(d.shX - 0.075, d.shoulderY + 0.07 + (c.wears('top') ? topLayer(c) : 0.004), -0.01);
    const keys = c.torn
      ? [new Vector3(0.02, my + 0.012, mz), new Vector3(0.05, my + 0.03, mz + 0.01), new Vector3(0.1 * k, my - 0.02, mz - 0.01), new Vector3(0.12 * k, my - 0.1, mz - 0.005)]
      : [new Vector3(0.02, my + 0.012, mz), new Vector3(0.05, my + 0.035, mz + 0.015), sh, new Vector3(end.p.x + 0.012, lerp(sh.y, end.p.y, 0.5), end.p.z + 0.016), end.p];
    hose(c.m('strap'), keys, 0.0085, chest);
    if (!c.torn) port(c.m('metal'), end.p.clone().addScaledVector(end.n, -0.004), new Vector3(0.1, 0.6, 1).normalize(), 0.011, 0.012, chest, 10);
  },
});

registerPart({
  id: 'breathingset',
  slot: 'back',
  ...filed('modern scifi wasteland'),
  label: 'Breathing set',
  about: 'One air cylinder on a backplate, its valve at the foot: two cradle bands hold it, a reducer sits under the valve, and a hose comes up over the left shoulder to a gauge on the chest strap. A firefighter going into smoke, a rescue crew in a mine, a worker in a tank that has not been aired. A torn one has its hose hanging loose.',
  walks: ['labourer', 'guard'],
  channels: {
    main: { label: 'Cylinder', color: '#d9b521', kind: 'metal' },
    metal: { label: 'Valve, bands & gauge', color: '#9aa0a8', kind: 'metal' },
    trim: { label: 'Backplate', color: '#22252b', kind: 'plastic' },
    strap: { label: 'Straps & hose', color: '#2c2e2b', kind: 'rubber' },
    accent: { label: 'Cylinder neck', color: '#f1efe8', kind: 'metal' },
  },
  build(c) {
    const d = c.d, t = c.t.torso, chest = c.rigid('Chest'), k = backScale(c), z0 = backStand(c);
    packStraps(c, 'strap', 'metal');
    const C = new Vector3(0, d.chestY - 0.01, -(z0 + 0.012));
    chamfer(c.m('trim'), sized(at3(C), 0.085 * k, 0.19, 0.014), chest, 0.8, 6, 10);
    // the cylinder upside down, a painted shoulder at its neck, in two bands on the plate
    const r = 0.056 * Math.sqrt(k), tm = at3(C.clone().add(new Vector3(0, 0.02, -(r + 0.016))));
    lathe(c.m('main'), [[0, 0.21], [r * 0.6, 0.204], [r * 0.92, 0.185], [r, 0.16], [r, -0.13], [r * 0.985, -0.132]], tm, chest, { cols: 16 });
    lathe(c.m('accent'), [[r, -0.13], [r * 0.9, -0.165], [r * 0.55, -0.19], [r * 0.3, -0.196]], tm, chest, { cols: 16 });
    for (const y of [0.1, -0.08]) {
      lathe(c.m('metal'), [[r + 0.0005, y - 0.013], [r + 0.0035, y - 0.011], [r + 0.0035, y + 0.011], [r + 0.0005, y + 0.013]], tm, chest, { cols: 16 });
      box(c.m('metal'), at3(C.clone().add(new Vector3(r + 0.006, 0.02 + y, -(r + 0.016)))), [0.012, 0.03, 0.022], chest);
    }
    // the valve with its hand wheel, the reducer under it, and the hose over the left shoulder to the gauge
    const vy = C.y + 0.02 - 0.196, vz = C.z - (r + 0.016);
    lathe(c.m('metal'), [[r * 0.3, 0], [r * 0.3, -0.022], [r * 0.2, -0.026], [0, -0.026]], at3(new Vector3(0, vy, vz)), chest, { cols: 8 });
    lathe(c.m('trim'), [[0, 0], [0.02, 0], [0.022, 0.006], [0.02, 0.012], [0, 0.012]], at3(new Vector3(-0.022, vy - 0.014, vz)).multiply(new Matrix4().makeRotationZ(90 * DEG)), chest, { cols: 8 });
    chamfer(c.m('metal'), sized(at3(new Vector3(0.012, vy - 0.034, vz + 0.01)), 0.026, 0.014, 0.022), chest, 0.75, 5, 8);
    const G = overTop2(c, 0.012);
    const end = on(t, t.m('chest', -0.04), FRONT - 0.5, G(FRONT - 0.5, t.m('chest', -0.04)));
    const sh = new Vector3(d.shX - 0.075, d.shoulderY + 0.07 + (c.wears('top') ? topLayer(c) : 0.004), -0.01);
    const side = r + 0.014, hz = C.z - 0.02, ts = t.m('chest', -0.04);
    // down the front it lies on the chest
    const mid = (f: number, a: number) => { const tt = lerp(ts, t.m('collar', 0.008), f); return on(t, tt, FRONT - a, G(FRONT - a, tt) + 0.004).p; };
    const keys = c.torn
      ? [new Vector3(0.036, vy - 0.034, vz + 0.01), new Vector3(side, vy - 0.03, hz), new Vector3(side + 0.01, vy - 0.12, hz), new Vector3(side - 0.01, vy - 0.2, hz - 0.01)]
      : [new Vector3(0.036, vy - 0.034, vz + 0.01), new Vector3(side, vy - 0.01, hz), new Vector3(side, C.y + 0.1, hz), new Vector3(sh.x - 0.006, sh.y - 0.012, sh.z - 0.04), sh, mid(0.72, 0.6), mid(0.35, 0.56), end.p];
    hose(c.m('strap'), keys, 0.008, chest);
    if (!c.torn) {
      const gm = facing(end.p.clone().addScaledVector(end.n, 0.004), end.n);
      lathe(c.m('metal'), [[0.019, -0.004], [0.019, 0.006], [0.015, 0.009], [0, 0.009]], gm.clone().multiply(new Matrix4().makeRotationX(90 * DEG)), chest, { cols: 10 });
      lathe(c.m('accent'), [[0.014, 0.0095], [0, 0.0095]], gm.clone().multiply(new Matrix4().makeRotationX(90 * DEG)), chest, { cols: 10 });
    }
  },
});

registerPart({
  id: 'toolarms',
  slot: 'back',
  ...filed('scifi wasteland'),
  label: 'Tool arms',
  about: 'An engineer\'s rig: a power pack on the back with two jointed arms that stand up from it and come forward over the shoulders, a three-fingered claw on the left one and a cutting torch on the right, each with a ram along its upper length. For the yard, the hull and the reactor hall, where two hands are never enough. A torn rig has lost the torch arm at the elbow.',
  walks: ['labourer', 'learned', 'guard'],
  channels: {
    main: { label: 'Pack & arms', color: '#c4882a', kind: 'metal' },
    metal: { label: 'Joints & tools', color: '#8d949c', kind: 'metal' },
    trim: { label: 'Rams & vents', color: '#22252b', kind: 'metal' },
    strap: { label: 'Straps', color: '#2c2e2b', kind: 'cloth' },
    glow: { ...GLOW, color: '#ffb03a', label: 'Torch & lamp' },
  },
  build(c) {
    const d = c.d, chest = c.rigid('Chest'), k = backScale(c), z0 = backStand(c);
    packStraps(c, 'strap', 'metal');
    const C = new Vector3(0, d.chestY + 0.005, -(z0 + 0.045));
    chamfer(c.m('main'), sized(at3(C), 0.1 * k, 0.13, 0.04), chest, 0.78, 8, 12);
    chamfer(c.m('trim'), sized(at3(C.clone().add(new Vector3(0, -0.02, -0.036))), 0.07 * k, 0.07, 0.012), chest, 0.7, 5, 8);
    for (const y of [-0.045, -0.02, 0.005]) box(c.m('metal'), at3(C.clone().add(new Vector3(0, y, -0.05))), [0.11 * k, 0.006, 0.004], chest);
    lathe(c.m(lit(c, 'trim')), [[0.011, 0], [0.008, 0.005], [0, 0.006]], at3(C.clone().add(new Vector3(0, 0.085, -0.041))).multiply(new Matrix4().makeRotationX(-90 * DEG)), chest, { cols: 8 });
    const joint = (p: Vector3, r: number) => ball(c.m('metal'), xf(p.toArray(), [0, 0, 0], [r, r, r]), chest, { rows: 6, cols: 10 });
    for (const s of [1, -1]) {
      // a turret on the pack's shoulder, an upper length up and out over the body's shoulder, a forearm forward and down
      const base = C.clone().add(new Vector3(s * 0.075 * k, 0.12, 0.0));
      const elbow = new Vector3(s * (d.shX + 0.065), d.shoulderY + 0.2, -0.05);
      const tip = new Vector3(s * (d.shX + 0.12), d.shoulderY + 0.05, 0.14);
      lathe(c.m('metal'), [[0.036, 0], [0.036, 0.014], [0.026, 0.024], [0, 0.024]], at3(base.clone().add(new Vector3(0, -0.012, 0))), chest, { cols: 10 });
      joint(base.clone().add(new Vector3(0, 0.02, 0)), 0.029);
      const up = base.clone().add(new Vector3(0, 0.02, 0));
      sweep(c.m('main'), [up, elbow], (): [number, number] => [0.02, 0.027], chest, { cols: 8, caps: true });
      // the ram: from a lug on the turret to a lug two thirds up the length
      const dir = elbow.clone().sub(up).normalize(), side = new Vector3(0, 0, -1);
      const r0 = up.clone().addScaledVector(side, 0.046).addScaledVector(dir, 0.01), r1 = up.clone().lerp(elbow, 0.68).addScaledVector(side, 0.034);
      sweep(c.m('trim'), [r0, r0.clone().lerp(r1, 0.55)], 0.013, chest, { cols: 6, caps: true });
      sweep(c.m('metal'), [r0.clone().lerp(r1, 0.5), r1], 0.0075, chest, { cols: 5, caps: true });
      joint(elbow, 0.033);
      if (c.torn && s < 0) continue;
      sweep(c.m('main'), [elbow, tip], (f): [number, number] => [0.018 - 0.003 * f, 0.023 - 0.005 * f], chest, { cols: 8, caps: true });
      joint(tip, 0.024);
      const fwd = tip.clone().sub(elbow).normalize();
      if (s > 0) {
        // the claw: three fingers, each bent in at its tip
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU + 0.5, out = new Vector3(Math.cos(a), Math.sin(a), 0).applyQuaternion(facing(new Vector3(), fwd).decompose(new Vector3(), _qq, new Vector3()) && _qq);
          sweep(c.m('metal'), [tip.clone().addScaledVector(out, 0.012), tip.clone().addScaledVector(fwd, 0.04).addScaledVector(out, 0.042), tip.clone().addScaledVector(fwd, 0.085).addScaledVector(out, 0.036), tip.clone().addScaledVector(fwd, 0.105).addScaledVector(out, 0.012)], (f) => 0.0095 - 0.004 * f, chest, { cols: 5, caps: true });
        }
      } else {
        // the torch: a barrel, a nozzle, and the flame's seat lit
        const tm = facing(tip, fwd).multiply(new Matrix4().makeRotationX(90 * DEG));
        lathe(c.m('trim'), [[0.019, 0.012], [0.019, 0.07], [0.012, 0.08], [0.012, 0.11], [0.008, 0.118]], tm, chest, { cols: 8 });
        lathe(c.m(lit(c, 'metal', 1)), [[0.0078, 0.118], [0.0045, 0.13], [0, 0.135]], tm, chest, { cols: 6 });
      }
    }
  },
});

registerPart({
  id: 'powerpack',
  slot: 'back',
  ...filed('scifi'),
  label: 'Reactor pack',
  channels: {
    main: { label: 'Housing', color: '#59616d', kind: 'metal' },
    trim: { label: 'Fins & frame', color: '#22252b', kind: 'metal' },
    strap: { label: 'Straps & cables', color: '#2c2e2b', kind: 'rubber' },
    accent: { label: 'Hazard stripes', color: '#e0b020', kind: 'plastic' },
    glow: GLOW,
  },
  build(c) {
    const d = c.d;
    const t = c.t.torso;
    const chest = c.rigid('Chest');
    const k = backScale(c);
    const z0 = backStand(c);
    packStraps(c, 'strap', 'trim');
    const C = new Vector3(0, d.chestY + 0.03, -(z0 + 0.045));
    const back = new Vector3(0, 0, -1);
    chamfer(c.m('main'), sized(at3(C), 0.1 * k, 0.13, 0.046), chest, 0.84, 8, 12);
    // the core behind a barred window, cooling fins down both flanks, hazard stripes, vents on top
    const g = lit(c, 'trim');
    slab(c.m('trim'), { p: C.clone().add(new Vector3(0, 0.012, -0.046)), n: back }, Y, 0.076 * k, 0.15, 0.008, chest, { square: 0.85, rows: 5, cols: 8 });
    slab(c.m(g), { p: C.clone().add(new Vector3(0, 0.012, -0.053)), n: back }, Y, 0.05 * k, 0.12, 0.004, chest, { square: 0.85, rows: 4, cols: 6 });
    for (let i = 0; i < 4; i++) box(c.m('trim'), at3(C.clone().add(new Vector3(0, 0.012 + (i - 1.5) * 0.03, -0.058))), [0.056 * k, 0.007, 0.006], chest);
    for (const s of [1, -1]) {
      for (let i = 0; i < 6; i++) box(c.m('trim'), at3(C.clone().add(new Vector3(s * 0.103 * k, (i - 2.5) * 0.034, -0.004))), [0.014, 0.02, 0.07], chest);
      slab(c.m('accent'), { p: C.clone().add(new Vector3(s * 0.066 * k, -0.098, -0.0445)), n: back }, Y, 0.04 * k, 0.014, 0.003, chest, { square: 0.85, rows: 3, cols: 6 });
      lathe(c.m('trim'), [[0.016, 0], [0.018, 0.012], [0.012, 0.016], [0.009, 0.006]], at3(C.clone().add(new Vector3(s * 0.045 * k, 0.126, -0.006))), chest, { cols: 8 });
      // a cable from the bottom of the pack round to the hip
      const hip = on(t, t.m('belt', 0.03), (s > 0 ? 0 : Math.PI) - s * 0.25, overTop2(c, 0.01)(0, t.m('belt', 0.03)));
      const p0 = C.clone().add(new Vector3(s * 0.06 * k, -0.13, -0.01));
      const loose = s > 0 && c.torn;
      const keys = loose ? [p0, p0.clone().add(new Vector3(s * 0.01, -0.05, -0.012)), p0.clone().add(new Vector3(s * 0.03, -0.12, 0.0))] : [p0, p0.clone().add(new Vector3(s * 0.012, -0.045, -0.01)), new Vector3(lerp(p0.x, hip.p.x, 0.75), lerp(p0.y, hip.p.y, 0.6) - 0.01, lerp(p0.z, hip.p.z, 0.5) - 0.012), hip.p];
      hose(c.m('strap'), keys, 0.0075, (_q, f) => (loose ? chest : mixSkin(['Chest', 1 - smoothstep(0.3, 0.9, f)], ['Hips', smoothstep(0.3, 0.9, f)])));
      if (!loose) port(c.m('trim'), hip.p.clone().addScaledVector(hip.n, -0.004), hip.n, 0.011, 0.01, c.rigid('Hips'), 8);
    }
  },
});

registerPart({
  id: 'antenna',
  slot: 'back',
  ...filed('scifi'),
  label: 'Field radio',
  channels: {
    main: { label: 'Radio', color: '#55604c', kind: 'metal' },
    trim: { label: 'Panel & handset', color: '#22252b', kind: 'plastic' },
    metal: { label: 'Antennas', color: '#9aa0a8', kind: 'metal' },
    strap: { label: 'Straps & cord', color: '#2c2e2b', kind: 'cloth' },
    glow: { ...GLOW, color: '#7cf04a', label: 'Status lights' },
  },
  build(c) {
    const d = c.d;
    const chest = c.rigid('Chest');
    const k = backScale(c);
    const z0 = backStand(c);
    packStraps(c, 'strap', 'metal');
    const C = new Vector3(0, d.chestY + 0.045, -(z0 + 0.04));
    const back = new Vector3(0, 0, -1);
    chamfer(c.m('main'), sized(at3(C), 0.09 * k, 0.105, 0.04), chest, 0.85, 8, 12);
    // a control panel with a row of lights and two dials, a handset clipped to the side on a coiled cord
    slab(c.m('trim'), { p: C.clone().add(new Vector3(0, 0.035, -0.04)), n: back }, Y, 0.14 * k, 0.07, 0.006, chest, { square: 0.88, rows: 4, cols: 8 });
    for (let i = 0; i < 3; i++) slab(c.m(lit(c, 'main', i)), { p: C.clone().add(new Vector3((i - 1) * 0.026 * k - 0.02 * k, 0.052, -0.046)), n: back }, Y, 0.013, 0.01, 0.003, chest, { square: 0.8, rows: 3, cols: 6 });
    for (const x of [0.03, -0.012]) lathe(c.m('metal'), [[0.011, 0], [0.011, 0.007], [0.007, 0.009], [0, 0.009]], at3(C.clone().add(new Vector3(x * k, 0.022, -0.046))).multiply(new Matrix4().makeRotationX(-90 * DEG)), chest, { cols: 8 });
    for (let i = 0; i < 5; i++) box(c.m('trim'), at3(C.clone().add(new Vector3(0, -0.03 - i * 0.014, -0.04))), [0.12 * k, 0.005, 0.006], chest);
    const hsP = C.clone().add(new Vector3(-0.1 * k, 0.0, -0.01));
    chamfer(c.m('trim'), sized(at3(hsP), 0.012, 0.055, 0.018), chest, 0.7, 6, 8);
    const coil: Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const f = i / 40;
      coil.push(new Vector3(hsP.x + 0.006 * Math.cos(f * 44) + lerp(0, 0.03, f), hsP.y - 0.055 - 0.07 * Math.sin(Math.PI * f) * (c.ragged ? 1.4 : 1), hsP.z + 0.006 * Math.sin(f * 44) - 0.01 * f));
    }
    sweep(c.m('strap'), coil, 0.0022, chest, { cols: 4 });
    // a long whip on the right, bent when it has seen action, and a stub on the left
    const base = C.clone().add(new Vector3(-0.06 * k, 0.105, 0));
    lathe(c.m('trim'), [[0.012, 0], [0.012, 0.02], [0.007, 0.03], [0.004, 0.03]], at3(base), chest, { cols: 8 });
    const whip: Vector3[] = [];
    const bend = c.torn ? 0.22 : c.ragged ? 0.08 : 0.025;
    for (let i = 0; i <= 10; i++) {
      const f = i / 10;
      whip.push(base.clone().add(new Vector3(-bend * f * f * 0.6, 0.03 + 0.42 * f * (1 - 0.3 * bend * f), -bend * f * f)));
    }
    sweep(c.m('metal'), whip, (f) => 0.0032 * (1 - 0.55 * f), chest, { cols: 5 });
    const tipP = whip[10];
    ball(c.m(lit(c, 'main', 3)), sized(at3(tipP), 0.006, 0.006, 0.006), chest, { rows: 4, cols: 6 });
    const b2 = C.clone().add(new Vector3(0.06 * k, 0.105, 0));
    lathe(c.m('metal'), [[0.009, 0], [0.009, 0.012], [0.006, 0.016], [0.006, 0.075], [0, 0.08]], at3(b2), chest, { cols: 8 });
  },
});

registerPart({
  id: 'carbine',
  slot: 'back',
  ...filed('scifi'),
  label: 'Slung carbine',
  channels: {
    main: { label: 'Receiver & shroud', color: '#59616d', kind: 'metal' },
    trim: { label: 'Stock, grip & barrel', color: '#1e2126', kind: 'plastic' },
    strap: { label: 'Sling', color: '#2c2e2b', kind: 'cloth' },
    metal: { label: 'Fittings', color: '#9aa0a8', kind: 'metal' },
    glow: { ...GLOW, color: '#ff8a2a', label: 'Charge' },
  },
  build(c) {
    const chest = c.rigid('Chest');
    baldric(c, 'strap', 'metal');
    // muzzle up over the right shoulder; local +y runs up the weapon, -z is away from the back, +x is its top
    const M = slung(c, 0.03, 0.045, 36 * DEG, 0.0);
    const at = (x: number, y: number, z = 0, rz = 0) => M.clone().multiply(new Matrix4().makeTranslation(x, y, z)).multiply(new Matrix4().makeRotationZ(rz));
    const P = inFrame(M);
    const out = new Vector3(0, 0, -1).transformDirection(M);
    chamfer(c.m('main'), sized(at(0, 0, 0), 0.03, 0.11, 0.017), chest, 0.82, 8, 10);
    // stock, raked; grip and trigger guard underneath; the cell in its well
    chamfer(c.m('trim'), sized(at(-0.006, -0.19, 0, 0.06), 0.026, 0.09, 0.013), chest, 0.74, 6, 8);
    chamfer(c.m('trim'), sized(at(-0.02, -0.275, 0), 0.036, 0.012, 0.015), chest, 0.74, 4, 8);
    chamfer(c.m('trim'), sized(at(-0.05, -0.07, 0, -0.35), 0.03, 0.016, 0.012), chest, 0.7, 5, 8);
    chamfer(c.m('metal'), sized(at(-0.046, 0.03, 0, -0.1), 0.026, 0.024, 0.014), chest, 0.8, 5, 8);
    slab(c.m(lit(c, 'trim')), { p: P(-0.05, 0.03, -0.0145), n: out }, new Vector3(0, 1, 0).transformDirection(M), 0.026, 0.03, 0.003, chest, { square: 0.85, rows: 3, cols: 6 });
    // shroud with cooling slots, the barrel and its muzzle, a sight rail and optic along the top
    lathe(c.m('main'), [[0.02, 0.1], [0.022, 0.108], [0.022, 0.27], [0.017, 0.282], [0.011, 0.282]], M, chest, { cols: 8 });
    for (let i = 0; i < 4; i++) slab(c.m(lit(c, 'trim', 1)), { p: P(0, 0.135 + i * 0.036, -0.0215), n: out }, new Vector3(0, 1, 0).transformDirection(M), 0.012, 0.022, 0.002, chest, { square: 0.85, rows: 3, cols: 4 });
    lathe(c.m('trim'), [[0.011, 0.27], [0.011, 0.36], [0.015, 0.364], [0.015, 0.392], [0.008, 0.392], [0.008, 0.37]], M, chest, { cols: 8 });
    box(c.m('trim'), at(0.033, 0.03, 0), [0.008, 0.2, 0.014], chest);
    lathe(c.m('metal'), [[0.009, -0.03], [0.012, -0.025], [0.012, 0.03], [0.015, 0.034], [0.015, 0.05], [0.011, 0.05]], at(0.052, 0.03, 0), chest, { cols: 8 });
  },
});

// ---- gloves --------------------------------------------------------------------------

/** How far a glove's cuff has to stand off the forearm to swallow the sleeve of the top. */
const cuffOver = (c: Ctx, min: number): number => Math.max(min, armOver(c, true, false) - 0.002);

registerPart({
  id: 'cyberhand',
  slot: 'gloves',
  ...filed('scifi'),
  label: 'Powered gauntlets',
  tags: ['cuffed'],
  channels: {
    main: { label: 'Plates', color: '#66727f', kind: 'metal' },
    under: { label: 'Glove', color: '#1c1e22', kind: 'rubber' },
    trim: { label: 'Frame', color: '#2b3038', kind: 'metal' },
    glow: GLOW,
  },
  build(c) {
    const hs = handScale(c);
    c.sides((side, sgn) => {
      const arm = c.tube('arm', side);
      const h = c.tube('hand', side);
      const L = arm.length;
      const hb = c.rigid(sideBone(side, 'Hand'));
      handGlove(c, 'under', side, sgn, PALM, 0.0016);
      // one plate over the back of the hand with a light in it, a bar across the knuckles, a lame on every finger bone
      c.loft('main', h, { from: h.m('wrist', 0.006 * hs), to: h.m('knuckles', -0.016 * hs), theta: [-10 * DEG, 190 * DEG], cols: 10, steps: 5, offset: (k) => 0.0052 + 0.002 * Math.sin(Math.PI * k), lipStart: 0.003, lipEnd: 0.003 });
      const lp = on(h, lerp(h.m('wrist'), h.m('knuckles'), 0.5), 90 * DEG, 0.0074);
      lathe(c.m('trim'), [[0.0115 * hs, 0], [0.0115 * hs, 0.0025], [0.008 * hs, 0.004]], stand(lp.p, lp.n, [1, 1, 1], h.axis), hb, { cols: 6 });
      lathe(c.m(lit(c, 'under', sgn > 0 ? 0 : 1)), [[0.008 * hs, 0.0032], [0.005 * hs, 0.0048], [0, 0.0048]], stand(lp.p, lp.n, [1, 1, 1], h.axis), hb, { cols: 6 });
      c.loft('trim', h, { from: h.m('knuckles', -0.02 * hs), to: h.m('knuckles', 0.008 * hs), theta: [0, 180 * DEG], cols: 10, steps: 4, offset: (k) => 0.006 + 0.004 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.6), lipStart: 0.003, lipEnd: 0.003 });
      for (const f of FINGERS) {
        if (f === 'Index' && sgn < 0 && lost(c, 1, 0.5)) continue;
        const dg = digit(c, f, sgn);
        const [l0, l1] = dg.len;
        const tip = dg.total - dg.r0 * 0.7;
        const segs: [number, number][] = f === 'Thumb' ? [[l0 * 0.5, l0 - 0.002], [l0 + 0.002, l0 + l1 - 0.0015], [l0 + l1 + 0.0015, tip]] : [[0.004, l0 - 0.002], [l0 + 0.002, l0 + l1 - 0.0015], [l0 + l1 + 0.0015, tip]];
        for (const [a, b] of segs) fingerLame(c, 'main', dg, a, b, 0.003);
      }
      // a short cuff: a ring at the wrist and a flared guard up the forearm
      const flare = cuffOver(c, LAYER.top + 0.006);
      c.loft('main', arm, { from: arm.m('wrist', -0.085), to: arm.m('wrist', -0.012), steps: 6, lipStart: 0.007, lipEnd: 0.005, offset: (k) => flare + 0.006 * (1 - k) * (1 - k) });
      profiled(c, 'trim', arm, arm.m('wrist', -0.02), arm.m('wrist', 0.012), 0.006, ring(0.0055));
      strip(c, lit(c, 'under', 2), arm, (f) => [lerp(arm.m('wrist', -0.075), arm.m('wrist', -0.026), f), 90 * DEG], (_th, tt) => flare + 0.006 * Math.pow(1 - (tt - arm.m('wrist', -0.085)) / (0.073 / L), 2) + 0.0004, 0.004, 5, 0.0022);
    });
  },
  covers: (c) => gloveCovers(c, 0.085),
});

registerPart({
  id: 'eva',
  slot: 'gloves',
  ...filed('scifi'),
  label: 'EVA gloves',
  tags: ['cuffed'],
  channels: {
    main: { label: 'Glove', color: '#e6e3da', kind: 'cloth' },
    grip: { label: 'Palms & fingertips', color: '#6c747d', kind: 'rubber' },
    metal: { label: 'Wrist ring', color: '#a3abb5', kind: 'metal' },
    patch: { label: 'Stripe', color: '#c8452f', kind: 'cloth' },
    glow: GLOW,
  },
  build(c) {
    const hs = handScale(c);
    c.sides((side, sgn) => {
      const arm = c.tube('arm', side);
      const h = c.tube('hand', side);
      // padded: thicker than a fitted glove everywhere
      handGlove(c, 'main', side, sgn, PALM + 0.002, GROW + 0.0022);
      patch(c, 'grip', h, h.m('wrist', 0.014 * hs), h.m('knuckles', -0.006 * hs), 205 * DEG, 335 * DEG, PALM + 0.002, 0.002, 4);
      patch(c, 'main', h, h.m('knuckles', -0.03 * hs), h.m('knuckles', -0.002 * hs), 20 * DEG, 160 * DEG, PALM + 0.002, 0.0035, 4);
      for (const f of FINGERS) {
        const dg = digit(c, f, sgn);
        fingerLame(c, 'grip', dg, dg.total - dg.r0 * 2.4, dg.total - dg.r0 * 0.6, GROW + 0.003);
      }
      // a gauntlet cuff that swallows the sleeve, bellows at the wrist, a locking ring, a light on the back
      const flare = cuffOver(c, LAYER.outer + 0.004);
      c.loft('main', arm, { from: arm.m('wrist', -0.1), to: arm.m('wrist', -0.03), steps: 6, lipStart: 0.008, lipEnd: 0.004, offset: (k) => flare + 0.004 * Math.sin(Math.PI * k) });
      band(c, 'patch', arm, arm.m('wrist', -0.088), arm.m('wrist', -0.074), flare + 0.002, 0.0015);
      bellows(c, 'grip', arm, arm.m('wrist', -0.034), arm.m('wrist', 0.004), 0.0062, 0.004, 0.0125);
      profiled(c, 'metal', arm, arm.m('wrist', -0.05), arm.m('wrist', -0.028), flare - 0.003, ring(0.0065));
      const lp = on(arm, arm.m('wrist', -0.066), 90 * DEG, flare + 0.004);
      slab(c.m(lit(c, 'grip', sgn > 0 ? 0 : 1)), lp, arm.axis, 0.012, 0.012, 0.003, skinAt(arm, arm.m('wrist', -0.066)), { square: 0.8, rows: 3, cols: 6 });
    });
  },
  covers: (c) => gloveCovers(c, 0.1),
});

registerPart({
  id: 'datagloves',
  slot: 'gloves',
  ...filed('scifi'),
  label: 'Data gloves',
  tags: ['onhand'],
  channels: {
    main: { label: 'Glove', color: '#23262d', kind: 'cloth' },
    trim: { label: 'Circuit pads', color: '#8e969f', kind: 'metal' },
    strap: { label: 'Wrist unit', color: '#3a3f48', kind: 'plastic' },
    glow: { ...GLOW, color: '#ff3fa4', label: 'Traces' },
  },
  build(c) {
    const hs = handScale(c);
    c.sides((side, sgn) => {
      const arm = c.tube('arm', side);
      const h = c.tube('hand', side);
      const hb = c.rigid(sideBone(side, 'Hand'));
      // fingerless: the glove stops at the first joint, a contact pad rides each bare fingertip's first bone
      c.loft('main', h, { from: 0, to: 1, offset: PALM, rows: 20 });
      const g = lit(c, 'strap', sgn > 0 ? 0 : 1);
      for (const f of FINGERS) {
        const dg = digit(c, f, sgn);
        const [l0] = dg.len;
        fingerLame(c, 'main', dg, f === 'Thumb' ? l0 * 0.4 : 0.001, l0 * (c.ragged ? 0.62 : 0.86), GROW);
        if (f === 'Thumb') continue;
        box(c.m('trim'), new Matrix4().makeBasis(dg.bin, dg.dir, dg.nrm).setPosition(dg.on(l0 * 0.42, 0, GROW + 0.0012)), [0.0075 * hs, l0 * 0.36, 0.002], hb);
      }
      // traces from a hub on the back of the hand to each knuckle
      const hub = on(h, lerp(h.m('wrist'), h.m('knuckles'), 0.42), 90 * DEG, PALM + 0.0005);
      lathe(c.m('trim'), [[0.0105 * hs, 0], [0.0105 * hs, 0.002], [0.007 * hs, 0.003]], stand(hub.p, hub.n, [1, 1, 1], h.axis), hb, { cols: 6 });
      lathe(c.m(g), [[0.007 * hs, 0.0024], [0.004 * hs, 0.0036], [0, 0.0036]], stand(hub.p, hub.n, [1, 1, 1], h.axis), hb, { cols: 6 });
      for (const a of [38, 72, 108, 142]) strip(c, g, h, (f) => [lerp(lerp(h.m('wrist'), h.m('knuckles'), 0.55), h.m('knuckles', -0.004 * hs), f), lerp(90, a, f) * DEG], PALM + 0.0002, 0.0012 * hs, 3, 0.0011);
      strip(c, g, h, (f) => [lerp(h.m('wrist', 0.004 * hs), lerp(h.m('wrist'), h.m('knuckles'), 0.3), f), 90 * DEG], PALM + 0.0002, 0.0012 * hs, 2, 0.0011);
      // the wrist unit
      const w0 = arm.m('wrist', -0.04);
      band(c, 'main', arm, w0, arm.m('wrist', 0.002), 0.0048, 0.0016);
      const wp = on(arm, arm.m('wrist', -0.02), 90 * DEG, 0.006);
      block(c.m('strap'), wp, arm.axis, 0.03, 0.034, 0.008, skinAt(arm, w0), 0.85);
    });
  },
  covers: (c) => gloveCovers(c, 0.04, false),
});

/** The one power fist: how far up the forearm its housing goes. */
const POWERFIST = 0.18;
registerPart({
  id: 'powerfist',
  slot: 'gloves',
  ...filed('scifi wasteland'),
  label: 'Power fist',
  about: 'One great machine of a fist over the right hand: a drum of a housing round the forearm with a cell and a lit gauge on it, two pistons from that to a block on the back of the hand, thick plates down every finger and four blunt studs across the knuckles; the left hand bare but for a strap. It opens and shuts as the hand in it does. `Punch`, `Uppercut`, `Guard`.',
  walks: ['guard', 'labourer', 'rogue'],
  tags: ['cuffed'],
  channels: {
    main: { label: 'Plates', color: '#b0632e', kind: 'metal' },
    trim: { label: 'Steel', color: '#7d868c', kind: 'metal' },
    grip: { label: 'Under-glove', color: '#1f2226', kind: 'rubber' },
    strap: { label: 'Strap', color: '#3a2f28', kind: 'leather' },
    glow: { ...GLOW, color: '#ffb03a', label: 'Gauge' },
  },
  build(c) {
    const hs = handScale(c);
    c.sides((side, sgn) => {
      const arm = c.tube('arm', side), h = c.tube('hand', side);
      if (side === 'L') { band(c, 'strap', arm, arm.m('wrist', -0.03), arm.m('wrist', -0.008), 0.0036 + (c.wears('top') ? LAYER.top + 0.003 : 0), 0.002, { steps: 3 }); return; }
      const hb = c.rigid(sideBone(side, 'Hand')), len = Math.min(POWERFIST, (c.d.wristX - c.d.elbowX) * 0.76), e = arm.m('wrist', -len), sleeve = c.wears('top') ? 0.01 : 0;
      handGlove(c, 'grip', side, sgn, PALM + 0.001, GROW);
      // plates down the fingers, one on every bone of them, wider than the finger; the thumb has two
      const knuckles: Vector3[] = [], ahead = digit(c, 'Middle', sgn).dir.clone();
      for (const f of FINGERS) {
        const dg = digit(c, f, sgn), [l0, l1, l2] = dg.len, T = f === 'Thumb';
        const bones: [number, number][] = [[T ? l0 * 0.45 : 0.006, l0 - 0.001], [l0 + 0.001, l0 + l1 - 0.001], [l0 + l1 + 0.001, l0 + l1 + l2 * 0.9]];
        bones.forEach(([a, b], i) => {
          if (lost(c, 60 + i + f.length, 0.25)) return;
          const m = (a + b) / 2, q = dg.on(m, 0, GROW + 0.0016);
          slab(c.m('main'), { p: q, n: dg.nrm }, dg.dir, (2 * dg.r0 + 0.0064) * (T ? 1.06 : 1), b - a, 0.0135 - 0.002 * i, dg.skin(m), { square: 0.7, rows: 5, cols: 12 });
        });
        if (!T) knuckles.push(dg.on(-0.004 * hs, 0, 0.008));
      }
      // the bar across the knuckles with its four studs, which are what lands
      const K0 = knuckles[0], K3 = knuckles[3], mid = knuckles.reduce((q, k) => q.add(k), new Vector3()).multiplyScalar(0.25), across = K0.clone().sub(K3), wide = across.length() + 0.034 * hs;
      slab(c.m('main'), { p: mid.clone().addScaledVector(Y, 0.001), n: Y }, ahead, wide, 0.036 * hs, 0.036 * hs, hb, { square: 0.75, rows: 6, cols: 14 });
      for (const k of knuckles) lathe(c.m('trim'), [[0.0098 * hs, 0], [0.0098 * hs, 0.006], [0.0066 * hs, 0.013], [0, 0.0148]], stand(k.clone().addScaledVector(Y, 0.011 * hs).addScaledVector(ahead, 0.0165 * hs), ahead, [1, 1, 1]), hb, { cols: 8 });
      // the block on the back of the hand, its vents, and a plate that guards the thumb side
      const back = on(h, lerp(h.m('wrist'), h.m('knuckles'), 0.4), 90 * DEG, 0.002);
      slab(c.m('main'), back, h.axis, 0.082 * hs, 0.064 * hs, 0.036 * hs, hb, { square: 0.75, rows: 7, cols: 14 });
      for (let i = -1; i <= 1; i++) slab(c.m('grip'), { p: back.p.clone().addScaledVector(back.n, 0.036 * hs).addScaledVector(h.axis, i * 0.015 * hs), n: back.n }, h.axis, 0.046 * hs, 0.006, 0.0024, hb, { square: 0.8, rows: 3, cols: 8 });
      // the housing round the forearm: a drum with a lip at each end, a ribbed joint between it and the hand
      const gap = (k: number) => 0.0215 + sleeve + 0.006 * Math.sin(Math.PI * clamp(k, 0, 1));
      c.loft('main', arm, { from: e, to: arm.m('wrist', -0.018), steps: 8, cols: 20, offset: gap, lipStart: 0.012, lipEnd: 0.01 });
      for (const [a, b] of [[-len - 0.004, -len + 0.016], [-0.034, -0.014]]) band(c, 'trim', arm, arm.m('wrist', a), arm.m('wrist', b), 0.0235 + sleeve, 0.0056, { steps: 4 });
      bellows(c, 'grip', arm, arm.m('wrist', -0.02), 1, 0.008, 0.0065, 0.011);
      // the cell along the back of it with a lit gauge, and a hose from that down to the hand
      const t0 = arm.m('wrist', -len * 0.62), cell = on(arm, t0, 90 * DEG, gap(0.4)), sk = skinAt(arm, t0), lay = new Matrix4().makeBasis(Z, arm.axis, new Vector3().crossVectors(Z, arm.axis)).setPosition(cell.p.clone().addScaledVector(cell.n, 0.013));
      cyl(c.m('trim'), lay, 0.0165, 0.0165, 0.074, sk, 12);
      cyl(c.m(lit(c, 'grip', 3)), lay, 0.0172, 0.0172, 0.026, sk, 12);
      for (const y of [-0.0165, 0.0165]) cyl(c.m('main'), lay.clone().multiply(xf([0, y, 0])), 0.0182, 0.0182, 0.006, sk, 12);
      // two pistons over the wrist: their sleeves on the housing and their rods on the hand
      for (const a of [38, 142]) {
        if (lost(c, 70 + a, 0.4)) continue;
        const f = on(arm, arm.m('wrist', -0.055), a * DEG, gap(0.8) + 0.006), g = on(h, lerp(h.m('wrist'), h.m('knuckles'), 0.24), a * DEG, 0.017 * hs), m = f.p.clone().lerp(g.p, 0.52), fs = skinAt(arm, arm.m('wrist', -0.055));
        sweep(c.m('main'), [f.p, m], 0.0082, fs, { cols: 8, caps: true });
        sweep(c.m('trim'), [m.clone().lerp(f.p, 0.3), g.p], 0.0048, (_q, v) => (v < 0.5 ? fs : hb), { cols: 7, caps: true });
        ball(c.m('trim'), facing(g.p, g.n, 0.0078), hb, { rows: 4, cols: 8 });
      }
      const hose = on(arm, arm.m('wrist', -0.04), 118 * DEG, gap(0.8) + 0.012);
      if (!c.torn) sweep(c.m('grip'), [cell.p.clone().addScaledVector(arm.axis, 0.036).addScaledVector(cell.n, 0.013), hose.p.clone().addScaledVector(hose.n, 0.006), back.p.clone().addScaledVector(back.n, 0.024 * hs).addScaledVector(h.axis, -0.026 * hs)], 0.0046, (_q, v) => (v < 0.6 ? sk : hb), { cols: 6 });
    });
  },
  covers: (c) => [{ tube: 'armR', from: c.t.armR.m('wrist', -POWERFIST * 0.5), to: 1 }, { tube: 'handR', from: 0, to: 1 }],
});

// ---- neck ----------------------------------------------------------------------------

registerPart({
  id: 'techcollar',
  slot: 'neck',
  ...filed('scifi'),
  label: 'Tech collar',
  channels: {
    main: { label: 'Collar', color: '#8e969f', kind: 'metal' },
    trim: { label: 'Module & lock', color: '#22252b', kind: 'plastic' },
    glow: GLOW,
  },
  build(c) {
    const t = c.t.torso;
    const neck = c.rigid('Neck');
    const t0 = t.m('neckBase', 0.004);
    const t1 = t.m('neckBase', 0.034);
    profiled(c, 'main', 'torso', t0, t1, 0.0035, ring(0.0046), { cols: 24 });
    const mid = (t0 + t1) / 2;
    strip(c, lit(c, 'trim'), 'torso', (f) => [mid, FRONT + lerp(0.42, TAU - 0.42, f)], 0.0057, 0.0026, 28, 0.0016);
    const fp = on(t, mid, FRONT, 0.0075);
    block(c.m('trim'), fp, Y, 0.032, 0.03, 0.007, neck, 0.85);
    slab(c.m(lit(c, 'main', 1)), { p: fp.p.clone().addScaledVector(fp.n, 0.007), n: fp.n }, Y, 0.016, 0.008, 0.002, neck, { square: 0.85, rows: 3, cols: 6 });
    const bp = on(t, mid, BACK, 0.0075);
    block(c.m('trim'), bp, Y, 0.02, 0.034, 0.006, neck, 0.85);
  },
});

registerPart({
  id: 'hoses',
  slot: 'neck',
  ...filed('scifi'),
  label: 'Cable collar',
  channels: {
    main: { label: 'Cables', color: '#2b2e33', kind: 'rubber' },
    accent: { label: 'Marked cable', color: '#c8452f', kind: 'rubber' },
    metal: { label: 'Plugs', color: '#9aa0a8', kind: 'metal' },
    glow: GLOW,
  },
  build(c) {
    // three cables laid round the back of the neck one on the other, hanging to different lengths down the chest
    const skin = (p: Vector3) => hangs(c, p), y = c.d.shoulderY;
    for (let i = 0; i < 3; i++) {
      const long = y - 0.1 - 0.035 * i - (c.ragged ? 0.02 * c.rand(i) : 0), short = y - 0.035 - 0.02 * i, r = 0.0062 - 0.0006 * i;
      const l = loop(c, { low: i === 1 ? short : long, right: i === 1 ? long : short, r: r + 0.0012 + 0.003 * i, heavy: 2, n: 28, open: 0.11 + 0.035 * i, start: 0.006 * i });
      const cut = c.torn && i === 2, pts = cut ? l.pts.slice(l.low / 2) : l.pts;
      sweep(c.m(i === 1 ? 'accent' : 'main'), pts, r, skin, { cols: 6, caps: true });
      for (const e of cut ? [pts.length - 1] : [0, pts.length - 1]) {
        const a = pts[e], dir = a.clone().sub(pts[e === 0 ? 2 : pts.length - 3]).normalize();
        port(c.m('metal'), a.clone().addScaledVector(dir, -0.002), dir, 0.0085, 0.018, skin(a), 8);
        if (i === 0 && e) lathe(c.m(lit(c, 'main')), [[0.005, 0.016], [0.004, 0.021], [0, 0.021]], stand(a, dir, [1, 1, 1], Z), skin(a), { cols: 6 });
      }
    }
  },
});

// ---- belt ----------------------------------------------------------------------------

registerPart({
  id: 'techbelt',
  slot: 'belt',
  ...filed('scifi'),
  label: 'Tech belt',
  channels: {
    main: { label: 'Belt', color: '#2c2e33', kind: 'rubber' },
    trim: { label: 'Segments & packs', color: '#59616d', kind: 'metal' },
    metal: { label: 'Buckle', color: '#9aa0a8', kind: 'metal' },
    glow: GLOW,
  },
  build(c) {
    const at = belt(c, 'main', { y: c.d.hipY + 0.07, width: 0.05 });
    // a buckle unit with a status window, armoured segments round the sides, a battery either side of the spine
    const fp = at(FRONT);
    const fs = hipSkin(c, fp.p);
    block(c.m('metal'), fp, Y, 0.072, 0.058, 0.012, fs, 0.86);
    slab(c.m('main'), { p: fp.p.clone().addScaledVector(fp.n, 0.011), n: fp.n }, Y, 0.05, 0.036, 0.004, fs, { square: 0.88, rows: 3, cols: 6 });
    slab(c.m(lit(c, 'main')), { p: fp.p.clone().addScaledVector(fp.n, 0.014), n: fp.n }, Y, 0.036, 0.012, 0.002, fs, { square: 0.88, rows: 3, cols: 6 });
    let n = 0;
    for (const deg of [42, 14, -14, -42, 138, 166, 194, 222]) {
      if (lost(c, 2 + n++, 0.25)) continue;
      const a = at(deg * DEG);
      block(c.m('trim'), a, Y, 0.05, 0.04, 0.007, hipSkin(c, a.p), 0.86);
    }
    for (const s of [1, -1]) {
      const a = at(BACK + s * 0.42, 0.002);
      const sk = hipSkin(c, a.p);
      block(c.m('trim'), a, Y, 0.06, 0.066, 0.02, sk, 0.84);
      slab(c.m(lit(c, 'main', s > 0 ? 1 : 2)), { p: a.p.clone().addScaledVector(a.n, 0.0195).add(new Vector3(0, 0.016, 0)), n: a.n }, Y, 0.034, 0.008, 0.002, sk, { square: 0.85, rows: 3, cols: 6 });
      for (const dy of [-0.004, -0.018]) box(c.m('main'), frame({ p: a.p.clone().add(new Vector3(0, dy, 0)), n: a.n }, Y, 0.0195), [0.04, 0.005, 0.003], sk);
    }
  },
});

// ---- harness -------------------------------------------------------------------------

registerPart({
  id: 'core',
  slot: 'harness',
  ...filed('scifi'),
  label: 'Chest reactor',
  channels: {
    main: { label: 'Straps', color: '#2c2e2b', kind: 'cloth' },
    metal: { label: 'Housing', color: '#8e969f', kind: 'metal' },
    trim: { label: 'Guard bars', color: '#22252b', kind: 'metal' },
    glow: GLOW,
  },
  build(c) {
    const t = c.t.torso;
    const chest = c.rigid('Chest');
    const G = overTop2(c);
    const lift = shoulderLift(c);
    const tc = t.m('chest', -0.03);
    // straps: over each shoulder and down the back to a plate between the blades, and one right round the ribs
    for (const s of [1, -1]) {
      strip(c, 'main', 'torso', (f) => [lerp(tc, t.m('collar', 0.008), f), FRONT + s * lerp(0.1, 1.0, Math.pow(f, 0.8))], G, 0.011, 12, 0.0034);
      strip(c, 'main', 'torso', (f) => [lerp(tc, t.m('collar', 0.008), f), BACK - s * lerp(0.1, 1.0, Math.pow(f, 0.8))], G, 0.011, 12, 0.0034);
    }
    const tr = t.m('chest', -0.075);
    strip(c, 'main', 'torso', (f) => [lerp(tc, tr, Math.sin(Math.PI * f) ** 0.5), FRONT + lerp(0.1, TAU - 0.1, f)], G, 0.011, 40, 0.0034);
    const bp = on(t, tc, BACK, G(BACK, tc) + 0.003);
    block(c.m('metal'), bp, Y, 0.05, 0.05, 0.008, chest, 0.8);
    // the reactor: a ring housing on the sternum, the lit core behind three guard bars
    const cp = on(t, tc, FRONT, G(FRONT, tc) + lift(FRONT, tc) + 0.002);
    const cm = stand(cp.p, cp.n, [1, 1, 1], Y);
    lathe(c.m('metal'), [[0.05, 0], [0.05, 0.01], [0.043, 0.017], [0.035, 0.017], [0.033, 0.01]], cm, chest, { cols: 16 });
    lathe(c.m(lit(c, 'trim')), [[0.034, 0.008], [0.024, 0.013], [0, 0.0145]], cm, chest, { cols: 14 });
    const F = frame(cp, Y, 0.016);
    for (let i = -1; i <= 1; i++) {
      if (i === 1 && lost(c, 1, 0.5)) continue;
      box(c.m('trim'), F.clone().multiply(new Matrix4().makeTranslation(i * 0.02, 0, 0)), [0.006, 0.07 - 0.012 * Math.abs(i), 0.004], chest);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.5;
      lathe(c.m('trim'), [[0.004, 0], [0.004, 0.003], [0, 0.003]], F.clone().multiply(new Matrix4().makeTranslation(0.0465 * Math.cos(a), 0.0465 * Math.sin(a), -0.007)).multiply(ROT_X), chest, { cols: 6 });
    }
  },
});

registerPart({
  id: 'exoframe',
  slot: 'harness',
  ...filed('scifi'),
  label: 'Lifting frame',
  channels: {
    main: { label: 'Struts', color: '#c2a02a', kind: 'metal' },
    trim: { label: 'Joints & spine', color: '#22252b', kind: 'metal' },
    strap: { label: 'Straps', color: '#2c2e2b', kind: 'cloth' },
    glow: GLOW,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const chest = c.rigid('Chest');
    const G = overTop2(c, 0.002);
    const lift = shoulderLift(c);
    const at = (tt: number, th: number, extra = 0): Pt => on(t, tt, th, G(th, tt) + lift(th, tt) + extra);
    const hip = t.m('belt', 0.02);
    const top = t.m('shoulder', -0.03);
    // a hip band and a chest strap carry it; a segmented spine joins a yoke across the shoulders to the hips
    strip(c, 'strap', 'torso', (f) => [hip, FRONT + lerp(0.02, TAU - 0.02, f)], waistGap(c), 0.016, 44, 0.004);
    strip(c, 'strap', 'torso', (f) => [t.m('chest', -0.06), FRONT + lerp(0.02, TAU - 0.02, f)], G, 0.011, 44, 0.0034);
    const bk = at(t.m('chest', -0.06), FRONT, 0.004);
    box(c.m('trim'), frame(bk, Y, 0.001), [0.034, 0.026, 0.005], chest);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const tt = lerp(hip + 0.02 / L, top - 0.03 / L, i / (n - 1));
      const a = at(tt, BACK, 0.001);
      block(c.m('trim'), a, Y, 0.04, 0.034, 0.014, skinAt(t, tt), 0.82);
    }
    strip(c, 'main', 'torso', (f) => [top, BACK + lerp(-1.02, 1.02, f)], (th, tt) => G(th, tt) + 0.004, 0.012, 14, 0.009);
    const g = lit(c, 'trim');
    for (const s of [1, -1]) {
      // an actuator behind each shoulder and on each hip, a strut down the flank between them
      const sp = at(top, BACK + s * 1.0, 0.006);
      const sm = stand(sp.p, sp.n, [1, 1, 1], Y);
      lathe(c.m('trim'), [[0.027, 0], [0.027, 0.012], [0.019, 0.017], [0.01, 0.017]], sm, chest, { cols: 10 });
      lathe(c.m(g), [[0.01, 0.015], [0.007, 0.019], [0, 0.019]], sm, chest, { cols: 8 });
      const side = s > 0 ? 0 : Math.PI;
      strip(c, 'main', 'torso', (f) => [lerp(top - 0.01 / L, hip + 0.01 / L, f), lerp(BACK + s * 1.0, side + TAU * (s > 0 ? 1 : 0) - s * 0.25, Math.pow(f, 0.7))], (th, tt) => G(th, tt) + 0.004, 0.0125, 14, 0.007);
      const hp = at(hip, side - s * 0.25, 0.008);
      const hm = stand(hp.p, hp.n, [1, 1, 1], Y);
      const hs = c.rigid('Hips');
      if (s < 0 && lost(c, 1, 0.5)) continue;
      lathe(c.m('trim'), [[0.03, 0], [0.03, 0.012], [0.022, 0.018], [0.01, 0.018]], hm, hs, { cols: 10 });
      lathe(c.m('main'), [[0.01, 0.016], [0.007, 0.021], [0, 0.021]], hm, hs, { cols: 8 });
    }
  },
});

// ---- arms ----------------------------------------------------------------------------

registerPart({
  id: 'armband',
  slot: 'arms',
  ...filed('modern scifi wasteland'),
  label: 'Duty armband',
  channels: {
    main: { label: 'Band', color: '#c8452f' },
    stripe: { label: 'Stripes', color: '#ece8dc' },
    badge: { label: 'Emblem', color: '#d9c070', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const arm = c.t.armL;
    // on the right arm: the left is where a sleeve has its own patch or pocket
    const tube = c.tube('arm', 'R');
    const AL = tube.length;
    const g = armGap(c) + 0.001;
    const t = arm.m('bicep', 0.008);
    const hw = 0.033 / AL;
    // a broad band over whatever sleeve there is, with the emblem to the outside
    gearStrap(c, 'main', tube, t - hw, t + hw, g, 0.0036);
    for (const s of [1, -1]) {
      if (c.ragged && s < 0) continue;
      gearStrap(c, 'stripe', tube, t + s * hw * 0.66 - 0.004 / AL, t + s * hw * 0.66 + 0.004 / AL, g + 0.003, 0.0014);
    }
    // turned a little to the front, where it is seen
    const OUT = 60 * DEG;
    const b = on(tube, t, OUT, g + 0.0042);
    const up = on(tube, t - 0.02 / AL, OUT, g).p.sub(on(tube, t + 0.02 / AL, OUT, g).p).normalize();
    const sk = skinAt(tube, t);
    const m = frame(b, up);
    const P = (x: number, y: number, z = 0) => new Vector3(x, y, z).applyMatrix4(m);
    if (c.torn) {
      // the emblem is gone: the holes of its stitching are left
      for (const [x, y] of [[-0.011, 0.012], [0.011, 0.012], [-0.008, -0.01], [0.008, -0.01], [0, -0.016]]) ball(c.m('ink'), xf([0, 0, 0], [0, 0, 0], 0.0019).setPosition(P(x, y, 0.0006)), sk, { rows: 2, cols: 4 });
      return;
    }
    // a shield with a chevron on it
    slab(c.m('badge'), b, up, 0.033, 0.036, 0.0036, sk, { square: 0.8, taper: 0.3, rows: 4, cols: 8 });
    sweep(c.m('main'), [P(-0.0095, 0.006, 0.0036), P(0, -0.005, 0.0038), P(0.0095, 0.006, 0.0036)], 0.0024, sk, { cols: 4, caps: true });
  },
});

registerPart({
  id: 'wristcomp',
  slot: 'arms',
  ...filed('scifi'),
  label: 'Wrist computer',
  channels: {
    main: { label: 'Casing', color: '#3a3f48', kind: 'plastic' },
    strap: { label: 'Straps', color: '#17181b', kind: 'rubber' },
    metal: { label: 'Keys & aerial', color: '#9aa0a8', kind: 'metal' },
    glow: { ...GLOW, color: '#7cf04a', label: 'Screen' },
  },
  build(c) {
    // on the left forearm: screen on the back of the arm where a glance finds it
    const arm = c.tube('arm', 'L');
    const AL = arm.length;
    const G = armOver(c, true);
    const w = arm.m('wrist');
    const t0 = w - 0.135 / AL;
    const t1 = w - 0.04 / AL;
    for (const tt of [t0 + 0.014 / AL, t1 - 0.014 / AL]) gearStrap(c, 'strap', arm, tt - 0.009 / AL, tt + 0.009 / AL, G, 0.003);
    const mid = (t0 + t1) / 2;
    const a = on(arm, mid, 90 * DEG, G + 0.002);
    const sk = skinAt(arm, mid);
    block(c.m('main'), a, arm.axis, 0.056, 0.1, 0.014, sk, 0.88);
    const F = frame(a, arm.axis, 0.014);
    const P = inFrame(F);
    const pt = (x: number, y: number, z = 0): Pt => ({ p: P(x, y, z), n: a.n });
    slab(c.m(lit(c, 'strap')), pt(0, 0.014), arm.axis, 0.042, 0.05, 0.002, sk, { square: 0.9, rows: 3, cols: 6 });
    for (let i = 0; i < 3; i++) slab(c.m('metal'), pt((i - 1) * 0.014, -0.03), arm.axis, 0.009, 0.011, 0.003, sk, { square: 0.8, rows: 3, cols: 4 });
    if (c.ragged) cracks(c, 'strap', arm, G + 0.0185, mid - 0.004 / AL, mid + 0.03 / AL, 90 * DEG - 0.3, 90 * DEG + 0.3);
    if (!lost(c, 1, 0.5)) sweep(c.m('metal'), [P(0.024, 0.04, -0.006), P(0.03, 0.06, -0.004), P(0.032, 0.085, -0.002)], (f) => 0.0028 * (1 - 0.4 * f), sk, { caps: true, cols: 5 });
  },
});

/** A rail along a limb with a bracket clamped round it at each end. */
function rail(c: Ctx, tube: Tube, t0: number, t1: number, theta: number, G: number | Gap, railCh: string, clampCh: string): void {
  const g = gapFn(G);
  strip(c, railCh, tube, (f) => [lerp(t0, t1, f), theta], (th, tt) => g(th, tt) + 0.004, 0.0115, 8, 0.007);
  const L = tube.length;
  for (const tt of [t0 + 0.016 / L, t1 - 0.016 / L]) gearStrap(c, clampCh, tube, tt - 0.011 / L, tt + 0.011 / L, (th, t2) => g(th, t2), 0.0042);
}
/** A pivot disc on a limb, with a lit hub. */
function pivot(c: Ctx, tube: Tube, tt: number, theta: number, G: number, r: number, discCh: string, hubCh: string): void {
  const a = on(tube, tt, theta, G);
  const m = stand(a.p, a.n, [1, 1, 1], tube.axis);
  const sk = skinAt(tube, tt);
  lathe(c.m(discCh), [[r, 0], [r, 0.011], [r * 0.72, 0.017], [r * 0.4, 0.017]], m, sk, { cols: 10 });
  lathe(c.m(hubCh), [[r * 0.4, 0.015], [r * 0.28, 0.0195], [0, 0.0195]], m, sk, { cols: 8 });
}

registerPart({
  id: 'exoarms',
  slot: 'arms',
  ...filed('scifi'),
  label: 'Arm struts',
  channels: {
    main: { label: 'Struts', color: '#c2a02a', kind: 'metal' },
    trim: { label: 'Clamps & pivots', color: '#22252b', kind: 'metal' },
    glow: GLOW,
  },
  build(c) {
    const arm = c.t.armL;
    const AL = arm.length;
    const el = arm.m('elbow');
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      const GU = armOver(c);
      const GF = armOver(c, true);
      const g = lit(c, 'trim', sgn > 0 ? 0 : 1);
      // a strut along the outside of the upper arm and another along the forearm, hinged at the elbow
      rail(c, tube, arm.m('shoulder', 0.1), el - 0.035 / AL, 90 * DEG, GU, 'main', 'trim');
      if (!(sgn < 0 && lost(c, 1, 0.5))) rail(c, tube, el + 0.035 / AL, arm.m('wrist', -0.035), 90 * DEG, GF, 'main', 'trim');
      pivot(c, tube, el, 90 * DEG, Math.max(GU, GF) + 0.002, 0.026, 'trim', g);
    });
  },
});

registerPart({
  id: 'shieldgen',
  slot: 'arms',
  ...filed('scifi'),
  label: 'Shield projector',
  channels: {
    main: { label: 'Bracer', color: '#59616d', kind: 'metal' },
    trim: { label: 'Emitter & straps', color: '#22252b', kind: 'metal' },
    field: { label: 'Shield', color: '#6fd8ff', kind: 'glass', opacity: 0.3 },
    glow: GLOW,
  },
  build(c) {
    // on the left forearm: a bracer carrying an emitter, and the disc of light it throws
    const arm = c.tube('arm', 'L');
    const AL = arm.length;
    const G = armOver(c, true);
    const w = arm.m('wrist');
    const t0 = w - 0.17 / AL;
    const t1 = w - 0.035 / AL;
    panel(c, 'main', arm, t0, t1, 90 * DEG - 1.25, 90 * DEG + 1.25, G, { thick: 0.008, bevel: 0.007, cols: 10, rows: 8 });
    for (const tt of [t0 + 0.022 / AL, t1 - 0.022 / AL]) gearStrap(c, 'trim', arm, tt - 0.009 / AL, tt + 0.009 / AL, G, 0.003);
    const mid = (t0 + t1) / 2;
    const a = on(arm, mid, 90 * DEG, G + 0.008);
    const sk = skinAt(arm, mid);
    const m = stand(a.p, a.n, [1, 1, 1], arm.axis);
    lathe(c.m('trim'), [[0.03, 0], [0.03, 0.008], [0.022, 0.016], [0.012, 0.016]], m, sk, { cols: 12 });
    const on2 = !c.torn;
    lathe(c.m(on2 ? 'glow' : 'trim'), [[0.012, 0.014], [0.008, 0.02], [0, 0.02]], m, sk, { cols: 8 });
    if (!on2) return;
    const R = c.ragged ? 0.1 : 0.14;
    // the field: a shallow dome of light with a brighter rim and three ribs
    lathe(c.m('field'), [[R, 0.03], [R * 0.72, 0.044], [R * 0.36, 0.052], [0, 0.055]], m, sk, { cols: 20 });
    lathe(c.m('glow'), [[R - 0.004, 0.028], [R + 0.002, 0.03], [R - 0.004, 0.033]], m, sk, { cols: 20 });
    for (let i = 0; i < 3; i++) {
      const an = (i / 3) * TAU + 0.5;
      const P = inFrame(m);
      sweep(c.m('glow'), [P(0.03 * Math.cos(an), 0.022, 0.03 * Math.sin(an)), P(0.5 * R * Math.cos(an), 0.05, 0.5 * R * Math.sin(an)), P(R * Math.cos(an), 0.031, R * Math.sin(an))], 0.0016, sk, { cols: 4 });
    }
  },
});

// ---- legs ----------------------------------------------------------------------------

registerPart({
  id: 'exostruts',
  slot: 'legs',
  ...filed('scifi'),
  label: 'Leg struts',
  channels: {
    main: { label: 'Struts', color: '#c2a02a', kind: 'metal' },
    trim: { label: 'Clamps & pivots', color: '#22252b', kind: 'metal' },
    glow: GLOW,
  },
  build(c) {
    const leg = c.t.legL;
    const L = leg.length;
    const knee = leg.m('knee');
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const o = legAng(sgn, 0);
      const GU = legOver(c);
      const GL = legOver(c, true);
      const g = lit(c, 'trim', sgn > 0 ? 0 : 1);
      // a strut down the outside of the thigh and one down the shin, pivots at the hip and the knee, a stirrup at the ankle
      pivot(c, tube, leg.m('hip', 0.04), o, GU + 0.002, 0.03, 'trim', g);
      rail(c, tube, leg.m('hip', 0.07), knee - 0.04 / L, o, GU, 'main', 'trim');
      pivot(c, tube, knee, o, Math.max(GU, GL) + 0.002, 0.027, 'trim', g);
      if (sgn > 0 && lost(c, 1, 0.5)) return;
      rail(c, tube, knee + 0.04 / L, leg.m('ankle', -0.05), o, GL, 'main', 'trim');
    });
  },
});

registerPart({
  id: 'thrusters',
  slot: 'legs',
  ...filed('scifi'),
  label: 'Calf thrusters',
  channels: {
    main: { label: 'Pods', color: '#d8d5cc', kind: 'metal' },
    trim: { label: 'Nozzles & clamps', color: '#2b3038', kind: 'metal' },
    accent: { label: 'Markings', color: '#c8452f', kind: 'plastic' },
    glow: { ...GLOW, color: '#ffa23a', label: 'Burners' },
  },
  build(c) {
    const leg = c.t.legL;
    const L = leg.length;
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const G = legOver(c, true);
      const t0 = leg.m('knee', 0.09);
      const t1 = leg.m('ankle', -0.1);
      // clamped round the calf: a pod on the outside of each shin, nozzle down
      for (const tt of [t0 + 0.02 / L, t1 - 0.012 / L]) gearStrap(c, 'trim', tube, tt - 0.011 / L, tt + 0.011 / L, G, 0.004);
      const th = legAng(sgn, -0.5);
      const mid = (t0 + t1) / 2;
      const a = on(tube, mid, th, G + 0.03);
      const sk = skinAt(tube, mid);
      const len = (t1 - t0) * L;
      const down = new Vector3(0, -1, 0);
      const m = stand(a.p, down, [1, 1, 1], a.n);
      const h = len / 2;
      const dead = c.torn && sgn < 0;
      lathe(c.m('main'), [[0, -h - 0.012], [0.014, -h - 0.008], [0.027, -h + 0.012], [0.03, -h + 0.04], [0.03, h - 0.02], [0.024, h]], m, sk, { cols: 12 });
      lathe(c.m('trim'), [[0.024, h - 0.002], [0.029, h + 0.022], [0.025, h + 0.034], [0.019, h + 0.034], [0.017, h + 0.008]], m, sk, { cols: 10 });
      lathe(c.m(dead ? 'trim' : lit(c, 'trim', sgn > 0 ? 0 : 1)), [[0.0175, h + 0.014], [0, h + 0.004]], m, sk, { cols: 8 });
      lathe(c.m('accent'), [[0.0305, -h + 0.05], [0.0312, -h + 0.056], [0.0312, -h + 0.066], [0.0305, -h + 0.072]], m, sk, { cols: 12 });
      box(c.m('trim'), frame({ p: a.p.clone().addScaledVector(a.n, -0.022), n: a.n }, down, 0), [0.03, len * 0.7, 0.02], sk);
    });
  },
});

// ---- presets ---------------------------------------------------------------------------

registerPart({
  id: 'gravharness',
  slot: 'harness',
  ...filed('scifi'),
  label: 'Lift harness',
  about: 'Webbing over the shoulders and round the hips that carries four lift discs, two behind the shoulder blades and two at the hips, each with a ring of light on its underside, and a dial on the breastbone to say how much you would like to weigh: for riggers, cargo hands, and people who jump off things.',
  walks: ['labourer', 'traveller', 'rogue', 'guard'],
  channels: { main: { label: 'Webbing', color: '#2c2e2b' }, metal: { label: 'Discs & dial', color: '#8e969f', kind: 'metal' }, accent: { label: 'Markings', color: '#e0b020', kind: 'plastic' }, trim: { label: 'Brackets & buckles', color: '#22252b', kind: 'metal' }, glow: GLOW },
  build(c) {
    const t = c.t.torso, L = t.length, G = overTop2(c), chest = c.rigid('Chest'), hips = c.rigid('Hips'), lift = shoulderLift(c), tc = t.m('chest', 0.0), wg = waistGap(c), tb = t.tOf(c.d.hipY + 0.085), W = (th: number, tt: number) => wg(th, tt) + 0.002;
    // two straps over the shoulders, crossing behind, one round the ribs, and a wide belt
    for (const s of [1, -1]) {
      strip(c, 'main', 'torso', (f) => [lerp(tc, t.m('collar', 0.008), f), FRONT + s * lerp(0.08, 1.0, Math.pow(f, 0.8))], G, 0.015, 14, 0.0036);
      strip(c, 'main', 'torso', (f) => [lerp(tc - 0.02 / L, t.m('collar', 0.008), f), BACK - s * lerp(-0.1, 1.0, Math.pow(f, 0.8))], G, 0.015, 14, 0.0036);
      strip(c, 'main', 'torso', (f) => [lerp(tb + 0.02 / L, tc, f), FRONT + s * lerp(0.34, 0.05, f)], (th, tt) => Math.max(G(th, tt), lerp(W(th, tb), G(th, tc), smoothstep(tb, tc, tt))), 0.013, 14, 0.0034);
      strip(c, 'main', 'torso', (f) => [lerp(tb + 0.02 / L, tc - 0.02 / L, f), BACK + s * lerp(0.5, 0.05, f)], (th, tt) => Math.max(G(th, tt), lerp(W(th, tb), G(th, tc), smoothstep(tb, tc, tt))), 0.013, 14, 0.0034);
    }
    gearStrap(c, 'main', t, tb - 0.026 / L, tb + 0.026 / L, W, 0.0065);
    const bk = on(t, tb, FRONT, W(FRONT, tb) + 0.008);
    block(c.m('trim'), bk, Y, 0.05, 0.046, 0.007, hips, 0.8);
    // the dial
    const cp = on(t, tc, FRONT, G(FRONT, tc) + lift(FRONT, tc) + 0.004), cm = stand(cp.p, cp.n, [1, 1, 1], Y);
    lathe(c.m('trim'), [[0.046, -0.004], [0.046, 0.009], [0.04, 0.013], [0.036, 0.013]], cm, chest, { cols: 8 });
    lathe(c.m(lit(c, 'trim')), [[0.037, 0.0115], [0.026, 0.0135], [0.024, 0.0125]], cm, chest, { cols: 20 });
    lathe(c.m('metal'), [[0.0245, 0.011], [0.0225, 0.021], [0.018, 0.024], [0, 0.024]], cm, chest, { cols: 14 });
    const F = frame(cp, Y, 0.0255);
    box(c.m('accent'), F.clone().multiply(new Matrix4().makeRotationZ(-0.7)).multiply(new Matrix4().makeTranslation(0, 0.01, 0)), [0.0056, 0.018, 0.004], chest);
    const bp = on(t, tc - 0.01 / L, BACK, G(BACK, tc) + 0.004);
    block(c.m('trim'), bp, Y, 0.075, 0.07, 0.012, chest, 0.8);
    // a disc: a flat drum on a bracket, its lit ring downwards
    const disc = (at: Vector3, out: Vector3, from: Vector3, r: number, skin: Skin, dead: boolean, n: number) => {
      const up = Y.clone().addScaledVector(out, 0.28).normalize(), m = stand(at, up, [r, r, r], out);
      sweep(c.m('trim'), [from, from.clone().lerp(at, 0.5).add(new Vector3(0, 0.006, 0)), at.clone().addScaledVector(out, -r * 0.5)], (): [number, number] => [0.013, 0.0075], skin, { cols: 6, caps: true, up: new Vector3().crossVectors(out, Y).normalize() });
      lathe(c.m('metal'), [[0.3, -0.36], [0.62, -0.36], [0.68, -0.28], [0.98, -0.2], [1, 0], [0.92, 0.18], [0.5, 0.3], [0.42, 0.42], [0, 0.44]], m, skin, { cols: 22 });
      lathe(c.m(dead ? 'trim' : lit(c, 'trim', n)), [[1.0, -0.16], [1.025, -0.23], [0.9, -0.36], [0.69, -0.3]], m, skin, { cols: 22 });
      lathe(c.m('accent'), [[0.95, 0.12], [0.955, 0.15], [0.78, 0.245], [0.76, 0.22]], m, skin, { cols: 22 });
    };
    for (const s of [1, -1]) {
      const a = on(t, t.m('chest', 0.03), BACK + s * 0.42, G(BACK, tc) + 0.002), o = new Vector3(s * 0.5, 0, -1).normalize();
      disc(a.p.clone().addScaledVector(o, 0.1), o, a.p, 0.078, chest, c.torn && s > 0, 1 + s);
      const h = on(t, tb, s > 0 ? 0.0 - 0.35 : Math.PI + 0.35, W(0, tb) + 0.004), q = h.n.clone().setY(0).normalize();
      if (!(c.torn && s < 0)) disc(h.p.clone().addScaledVector(q, 0.092).add(new Vector3(0, 0.014, 0)), q, h.p, 0.066, hips, false, 4 + s);
    }
  },
});

export const SCIFI_PRESETS: Record<string, FlexoidConfig> = {
  Astronaut: {
    body: { height: 1.8, shoulders: 1.04, chest: 1.02, jaw: 1.04 },
    colors: { skin: '#d39c75', hair: '#2b1f19', eyes: '#5a7d6a' },
    face: { brows: 'thick', mouth: 'smile', lines: 'light' },
    parts: {
      hair: 'short',
      hat: 'spacehelmet',
      top: 'spacesuit',
      bottom: 'eva',
      boots: 'magboots',
      gloves: 'eva',
      back: { id: 'tanks', colors: { main: '#e6e3da' } },
      hip: 'datapad',
    },
  },
  Trooper: {
    features: 'square',
    body: { height: 1.94, shoulders: 1.24, chest: 1.22, waist: 1.08, arms: 1.3, legs: 1.18, jaw: 1.18, hands: 1.1 },
    colors: { skin: '#96603f', hair: '#1b1512', eyes: '#6a5a3a' },
    face: { brows: 'angry', eyes: 'narrow', mouth: 'frown', lines: 'heavy' },
    condition: 'worn',
    parts: {
      hair: 'buzz',
      hat: { id: 'cyberhelm', colors: { main: '#59664f', accent: '#e0b020', glow: '#ffb02e' } },
      top: { id: 'exo', colors: { main: '#59664f', accent: '#e0b020', glow: '#ffb02e' } },
      bottom: { id: 'exolegs', colors: { main: '#59664f', accent: '#e0b020', glow: '#ffb02e' } },
      boots: { id: 'sabatons', colors: { main: '#59664f', glow: '#ffb02e' } },
      gloves: { id: 'cyberhand', colors: { main: '#59664f', glow: '#ffb02e' } },
      shoulders: { id: 'launcher', colors: { main: '#59664f' } },
      back: 'carbine',
      belt: { id: 'techbelt', colors: { trim: '#59664f', glow: '#ffb02e' } },
      hip: 'grenades',
      wear: 'battered',
    },
  },
  Netrunner: {
    features: 'fine',
    body: { height: 1.68, bust: 0.4, waist: 0.86, hips: 1.04, shoulders: 0.9, legs: 1.04, jaw: 0.84, eyeSize: 1.12, noseSize: 0.8 },
    colors: { skin: '#eec1a0', hair: '#35d0c2', eyes: '#8a4fd0', mouth: '#a8424a' },
    face: { lashes: 'full', brows: 'thin', eyes: 'tall', mouth: 'smile' },
    parts: {
      hair: 'bob',
      hat: { id: 'commset', colors: { glow: '#ff3fa4' } },
      glasses: { id: 'hud', colors: { lens: '#ff8ad0', glow: '#ff3fa4' } },
      top: 'cyberjacket',
      bottom: 'techpants',
      boots: { id: 'runner', colors: { glow: '#ff3fa4' } },
      gloves: 'datagloves',
      neck: { id: 'hoses', colors: { accent: '#35d0c2', glow: '#ff3fa4' } },
      arms: { id: 'wristcomp', colors: { glow: '#ff3fa4' } },
      hip: { id: 'cells', colors: { glow: '#35d0c2' } },
    },
  },
  // four hands on the job, and the two that are hers are the ones holding the tea
  Shipwright: {
    features: 'broad',
    frame: 'feminine',
    build: 'athletic',
    body: { height: 1.72, bust: 0.34, shoulders: 1.02, waist: 0.94, hips: 1.0, arms: 1.04 },
    colors: { skin: '#c98f68', hair: '#7a2f1c', eyes: '#4a5a3a', mouth: '#9a4a3c' },
    face: { lashes: 'full', brows: 'thick', mouth: 'smile' },
    condition: 'worn',
    parts: {
      hair: 'ponytail',
      glasses: 'optics',
      top: 'flightsuit',
      bottom: 'techpants',
      boots: 'magboots',
      gloves: 'datagloves',
      back: 'toolarms',
      belt: 'utility',
    },
  },
  // has not seen open water in her life, and would not trust it if she did
  Dunewalker: {
    features: 'hawk',
    frame: 'feminine',
    build: 'athletic',
    body: { height: 1.72, bust: 0.32, shoulders: 0.98, waist: 0.9, hips: 1.0, legs: 1.04 },
    colors: { skin: '#a9714a', hair: '#1c1512', eyes: '#3f7a9a', mouth: '#8a4a3a' },
    face: { lashes: 'full', brows: 'thick', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    condition: 'worn',
    parts: {
      hair: 'ponytail',
      glasses: 'goggles',
      top: 'reclaimsuit',
      bottom: 'reclaimsuit',
      boots: { id: 'combat', colors: { main: '#4a4034' } },
      gloves: { id: 'fingerless', colors: { main: '#3f3b34' } },
      cape: { id: 'hooded', colors: { main: '#7a6a4e', lining: '#5a4e3a' } },
      belt: 'utility',
      hip: 'pouches',
    },
  },
  // sends the drone round the corner first, and has never yet been wrong to
  Spotter: {
    features: 'hawk',
    frame: 'feminine',
    body: { height: 1.7, bust: 0.36, shoulders: 0.96, waist: 0.88, hips: 1.02, legs: 1.04 },
    colors: { skin: '#b97d56', hair: '#16110e', eyes: '#3a2a20', mouth: '#8a4238' },
    face: { lashes: 'full', brows: 'thin', eyes: 'narrow', mouth: 'neutral', lines: 'light' },
    parts: {
      hair: 'ponytail',
      glasses: 'visor',
      top: 'cyberjacket',
      bottom: { id: 'cargo', colors: { main: '#3a4048' } },
      boots: 'runner',
      shoulders: 'drone',
      belt: 'utility',
      arms: 'wristcomp',
    },
  },
  // flies six drones at once from a chair in a van, and has not seen daylight this week
  Rigger: {
    features: 'lean',
    body: { height: 1.76, shoulders: 1.0, chest: 0.98, waist: 0.94, arms: 0.96 },
    colors: { skin: '#8a5a3c', hair: '#16110e', eyes: '#3a2618' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', stubble: 'light', lines: 'light' },
    parts: {
      hair: 'buzz',
      ears: { id: 'neuraljack', colors: { light: '#7dff5a' } },
      top: 'armhoodie',
      bottom: 'techpants',
      boots: { id: 'runner', colors: { glow: '#7dff5a' } },
      gloves: 'datagloves',
      arms: { id: 'wristcomp', colors: { glow: '#7dff5a' } },
    },
  },
  Pilot: {
    features: 'long',
    body: { height: 1.76, shoulders: 1.0, chest: 0.98, legLength: 1.03, jaw: 0.96 },
    colors: { skin: '#f0c7a6', hair: '#b5642a', eyes: '#3d6b8c' },
    face: { brows: 'thick', mouth: 'neutral', stubble: 'light', lines: 'light' },
    condition: 'worn',
    parts: {
      hair: 'quiff',
      hat: 'pilot',
      mask: 'rebreather',
      top: 'flightsuit',
      bottom: { id: 'cargo', colors: { main: '#c06a2a', pocket: '#a35a24', belt: '#2c2e2b' } },
      boots: { id: 'combat', colors: { main: '#2b2a28' } },
      gloves: { id: 'short', colors: { main: '#2b2a28', trim: '#1b1a19' } },
      back: 'jetpack',
      legs: 'thrusters',
      hip: 'blaster',
      neck: 'techcollar',
    },
  },
  Cyborg: {
    features: 'lean',
    body: { height: 1.84, shoulders: 1.06, chest: 0.98, waist: 0.9, arms: 1.06, legs: 1.02, jaw: 1.1, noseSize: 1.1 },
    colors: { skin: '#b9bec7', hair: '#e8e6e0', eyes: '#d0403a', mouth: '#6a6f7a' },
    face: { brows: 'angry', eyes: 'narrow', mouth: 'frown', lines: 'heavy' },
    condition: 'torn',
    parts: {
      hair: 'mohawk',
      glasses: { id: 'optics', colors: { glow: '#ff3b30' } },
      mask: 'cybermask',
      top: { id: 'bodysuit', colors: { side: '#3d4452', glow: '#ff3b30' } },
      bottom: { id: 'skinsuit', colors: { side: '#3d4452', glow: '#ff3b30' } },
      boots: { id: 'sabatons', colors: { main: '#4a515c', glow: '#ff3b30' } },
      gloves: { id: 'cyberhand', colors: { main: '#4a515c', glow: '#ff3b30' } },
      shoulders: { id: 'cowl', colors: { glow: '#ff3b30' } },
      harness: { id: 'core', colors: { glow: '#ff3b30' } },
      arms: { id: 'shieldgen', colors: { field: '#ff6a5a', glow: '#ff3b30' } },
      legs: { id: 'exostruts', colors: { main: '#8e969f', glow: '#ff3b30' } },
      wear: 'taped',
    },
  },
  Salvager: {
    features: 'broad',
    body: { height: 1.72, bust: 0.3, shoulders: 0.98, waist: 0.96, hips: 1.04, arms: 1.08, legs: 1.1, jaw: 0.92 },
    colors: { skin: '#b97d56', hair: '#3a2a20', eyes: '#7a8a5a' },
    face: { lashes: 'full', brows: 'thick', mouth: 'neutral', lines: 'light' },
    condition: 'ragged',
    parts: {
      hair: 'ponytail',
      mask: 'facevisor',
      top: { id: 'flightsuit', colors: { main: '#6f7a5c', pocket: '#5f694f' } },
      bottom: { id: 'eva', colors: { main: '#b9b39c', patch: '#d98a2b' } },
      boots: { id: 'magboots', colors: { main: '#b9b39c' } },
      gloves: { id: 'eva', colors: { main: '#b9b39c', patch: '#d98a2b' } },
      back: 'powerpack',
      harness: 'exoframe',
      arms: 'exoarms',
      belt: 'techbelt',
      hip: 'cells',
      wear: 'patched',
    },
  },
};
