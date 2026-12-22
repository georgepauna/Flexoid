import { Vector3 } from 'three';
import { BONE_COUNT, BONE_INDEX, Skin } from '../core/bones';
import { loft, LoftHole, LoftOpts, sweep } from '../core/builder';
import { clamp, DEG, lerp, smoothstep, TAU, hyp } from '../core/math';
import { ball, facing, xf } from '../core/prims';
import { Ctx, Cover, registerPart } from './types';
import { BACK, band, creases, finer, FRONT, HIP_LENGTH, INK, OWN_THIGH, joint, LAYER, near, patch, piping, pleatLines, ridge, rivets, armholeSeam, shoulderCaps, shoulderPoint, sleeveTube, skinAt, skirt, skirtLines, spread, strokes, torsoEase, torsoStrokes, underBriefs, underBriefsCovers } from './util';
import { buckle } from './bottoms';
import { INSIDE_POCKETS, insidePocket } from './pockets';
import { filed } from './worlds';

export type Line = (theta: number) => number;
export const _p = new Vector3();
export const _n = new Vector3();

/** A round neckline that dips a little at the front. `depth` deepens the scoop (metres). */
export function neckline(c: Ctx, depth = 0): Line {
  const t = c.t.torso;
  return (theta) => t.m('neckBase', -0.016 - (0.014 + depth) * near(theta, FRONT, 1.3));
}

/** A V neckline, `depth` metres deep at the centre front. */
export function vneck(c: Ctx, depth: number, width = 0.75): Line {
  const t = c.t.torso;
  return (theta) => {
    let d = Math.abs(theta - FRONT) % TAU;
    if (d > Math.PI) d = TAU - d;
    return t.m('neckBase', -0.014 - depth * Math.max(0, 1 - d / width));
  };
}

/** How a sleeveless top is cut: the line of its neck right round, over the shoulders, and the armholes, each a closed line of its own. */
export interface Cut {
  neck: Line;
  holes: LoftHole[];
  /** The edge of each armhole, once round (f 0..1): t, theta. */
  rims: ((f: number) => [number, number])[];
  /** The upper edge of the armhole at an angle, over the shoulder: what a strap there starts from (-1 where there is no armhole). */
  over: (theta: number) => number;
}
export type StrapLine = Line & { cut?: Cut };

/**
 * Sleeveless top edge: straps over the shoulders, scooped for the neck and cut away for the arms. As a line it is the
 * upper edge of the front, the back and the sides under the arms; its `cut` is the whole of it, with the straps, which
 * `bodice`, `collarTrim` and `edging` draw. `strap`: how broad they are over the shoulder (metres).
 */
export function strapLine(c: Ctx, arm = 0.125, front = 0.06, back = 0.03, reach = 1.0, strap = 0.036): StrapLine {
  const t = c.t.torso, E = 2.3;
  // the armholes are cut well clear of the arm roots, leaving straps that sit nearer the neck
  const line: StrapLine = (theta) => t.m('collar', 0.012 - arm * (near(theta, 0, reach) + near(theta, Math.PI, reach)) - front * near(theta, FRONT, 0.9) - back * near(theta, BACK, 0.9));
  const top = 0.052 - strap, mid = (top + 0.012 - arm) / 2, h = (top - 0.012 + arm) / 2, a = 0.84 * reach, wide = strap / 0.15;
  const from = (th: number) => { const d = Math.abs(((th % Math.PI) + Math.PI) % Math.PI); return Math.min(d, Math.PI - d); };
  const arch = (d: number, half: number, high: number) => (d >= half ? 0 : high * Math.pow(1 - Math.pow(d / half, E), 1 / E));
  const L = t.length, tm = t.m('collar', mid);
  const side = (th: number, k: number) => { const d = Math.abs(((th - k + Math.PI) % TAU + TAU) % TAU - Math.PI); return arch(d, a, h) / L; };
  line.cut = {
    // scooped at the front and the back, and never nearer an armhole than the strap is wide
    neck: (th) => {
      const f = near(th, FRONT, 1.25), b = near(th, BACK, 1.25);
      const scoop = 0.052 - f * (0.04 + front) - b * (0.04 + back), over = arch(from(th), a + wide, h + strap);
      return t.m('collar', over > 0 ? Math.max(scoop, mid + over) : scoop);
    },
    holes: [0, Math.PI].map((k) => ({ t: tm, half: (th: number) => side(th, k) })),
    rims: [0, Math.PI].map((k) => (f: number): [number, number] => {
      const u = f * TAU, x = Math.cos(u), y = Math.sin(u), q = 2 / E;
      return [tm + (Math.sign(y) * h * Math.pow(Math.abs(y), q)) / L, k + Math.sign(x) * a * Math.pow(Math.abs(x), q)];
    }),
    over: (th) => (from(th) < a ? tm + arch(from(th), a, h) / L : -1),
  };
  return line;
}

/** A top on one strap, over the left shoulder (`line`): its edge comes down from there to `edge` on the right. */
export function oneStrap(line: StrapLine, edge: Line): StrapLine {
  const cut = line.cut!, left = (th: number) => smoothstep(-0.2, 0.4, Math.cos(th));
  const one: StrapLine = (th) => lerp(edge(th), Math.max(edge(th), line(th)), left(th));
  one.cut = { neck: (th) => lerp(edge(th), Math.max(edge(th), cut.neck(th)), left(th)), holes: cut.holes.slice(0, 1), rims: cut.rims.slice(0, 1), over: (th) => (Math.cos(th) > 0 ? cut.over(th) : -1) };
  return one;
}

/** A band of cloth from `lo` to `hi` round the body that goes over the left shoulder: gathered there to the width of a strap (`line`), clear of the arm. */
export function overLeft(line: StrapLine, lo: Line, hi: Line): { lo: Line; hi: Line } {
  const cut = line.cut!, low: Line = (th) => Math.max(lo(th), Math.cos(th) > 0 ? cut.over(th) : -1);
  return { lo: low, hi: (th) => Math.max(low(th) + 0.004, lerp(hi(th), cut.neck(th), smoothstep(0.1, 0.6, Math.cos(th)))) };
}

/** Cloth on the trunk that goes over the shoulders: laid on the skin as it runs out onto the arm. */
export const overShoulder = (c: Ctx, offset: number | ((k: number, theta: number, t: number) => number)): Pick<LoftOpts, 'offset' | 'warp'> => {
  const at = shoulderPoint(c), top = c.d.shoulderY, off = typeof offset === 'function' ? offset : () => offset;
  return { offset, warp: (p, k, th, t) => { if (Math.abs(p.y - top) < 0.15) at(th, t, off(k, th, t), p); } };
};

/** The torso part of a garment, from a hem height (t) up to a neckline. Sleeveless (`strapLine`), its armholes are cut through it. */
export function bodice(c: Ctx, channel: string, hem: number, neck: StrapLine, offset: number | ((k: number, theta: number, t: number) => number), theta?: [number, number], rows = 28, cols?: number): void {
  const cut = neck.cut;
  if (!cut) return void c.loft(channel, 'torso', { from: () => hem, to: neck, offset, lipStart: 0.007, lipEnd: 0.006, rows, theta, cols });
  // rows close enough at the shoulders to round them
  const r = Math.round(rows * 1.5), n = Math.round(r * 0.45), k0 = clamp((c.t.torso.m('chest', 0.04) - hem) / (cut.neck(0) - hem), 0, 0.8);
  const ks = [...Array.from({ length: r - n }, (_, i) => (k0 * i) / (r - n)), ...Array.from({ length: n + 1 }, (_, i) => k0 + ((1 - k0) * i) / n)];
  c.loft(channel, 'torso', { from: () => hem, to: cut.neck, ...overShoulder(c, offset), holes: cut.holes, lipStart: 0.007, lipEnd: 0.004, ks, theta, cols: Math.max(cols ?? 0, 60) });
  const off = typeof offset === 'function' ? offset : () => offset;
  rims(c, channel, cut, (th, t) => off(clamp((t - hem) / (cut.neck(th) - hem), 0, 1), th, t) - 0.0012, 0.0022);
}

/** A cord round each armhole of a cut. */
export function rims(c: Ctx, channel: string, cut: Cut, off: Fit, radius: number): void {
  const at = shoulderPoint(c), held = c.held(c.t.torso), N = 40;
  for (const rim of cut.rims) {
    const pts: Vector3[] = [], skins: Skin[] = [];
    for (let i = 0; i < N; i++) {
      const [t, th] = rim(i / N), p = at(th, t, off(th, t), new Vector3()), s = skinAt(c.t.torso, t);
      held?.(s, 0, th, t, p);
      pts.push(p), skins.push(s);
    }
    sweep(c.m(channel), pts, radius, (_p, f) => skins[Math.round(f * N) % N], { closed: true, cols: 5 });
  }
}

/** A cord along the edge of a top: its neckline, and the armholes of a sleeveless one. */
export function edging(c: Ctx, channel: string, neck: StrapLine, offset: number, radius: number): void {
  const L = c.t.torso.length, line = neck.cut?.neck ?? neck;
  piping(c, channel, 'torso', (f) => [line(f * TAU) - 0.002 / L, f * TAU], offset, radius, 48, 4);
  if (neck.cut) rims(c, channel, neck.cut, () => offset, radius);
}

/** A ribbed band that follows a neckline, and binds the armholes of a sleeveless top. */
export function collarTrim(c: Ctx, channel: string, neck: StrapLine, offset: number, height = 0.014): void {
  const L = c.t.torso.length, line = neck.cut?.neck ?? neck;
  c.loft(channel, 'torso', { from: (th) => line(th) - height / L, to: (th) => line(th) + 0.004 / L, steps: 4, ...(neck.cut ? { cols: 60 } : {}), offset: (k) => offset + 0.0015 + 0.004 * Math.sin(Math.PI * k) });
  if (neck.cut) rims(c, channel, neck.cut, () => offset + 0.0008, Math.min(0.0045, 0.0018 + height * 0.2));
}

/** Sleeves on both arms, from inside the shoulder to a point on the arm tube. */
export function sleeves(c: Ctx, channel: string, to: number, offset: number | ((k: number, theta: number, t: number) => number), lip = 0.006, folds = 0): void {
  const arm = c.t.armL;
  const elbow = arm.m('elbow');
  const off = typeof offset === 'function' ? offset : () => offset as number;
  // long sleeves crease inside the elbow
  const fold = folds && to > elbow ? creases(arm, elbow, 0, folds, 0.045) : null;
  c.sides((side) =>
    c.loft(channel, c.tube('arm', side), {
      from: 0,
      to,
      offset: fold ? (k, th, t) => off(k, th, t) + fold(th, t) : offset,
      lipEnd: lip,
      rows: fold ? finer(arm, elbow, 24) : 24,
    }),
  );
}

export type Fit = (theta: number, t: number) => number;

/**
 * The gap of a fitted sleeve: full at the shoulder seam, close on the upper arm
 * and forearm, with the slack gathered behind the elbow in a few hard folds.
 */
export function fitted(c: Ctx, base: number, o: { tight?: number; slack?: number; folds?: number } = {}): Fit {
  const arm = c.t.armL;
  const L = arm.length;
  const el = arm.m('elbow');
  const s0 = arm.m('shoulder', 0.015);
  const s1 = arm.m('shoulder', 0.085);
  const tight = o.tight ?? 0.004;
  const slack = o.slack ?? 0.004;
  const fold = o.folds ? creases(arm, el, 0, o.folds, 0.04, 0.036) : null;
  return (th, t) => {
    const d = ((t - el) * L) / 0.055;
    return base - tight * smoothstep(s0, s1, t) + slack * Math.exp(-d * d) * (0.3 + 0.7 * near(th, 200 * DEG, 1.7)) + (fold ? fold(th, t) : 0);
  };
}

/** Fitted sleeves on both arms, with their seams and fold lines drawn in the `ink` channel. `halves`: the channel of the body on each side, for a garment of two colours (`channel` is then the left sleeve's, `right` the other's). */
export function fittedSleeves(c: Ctx, channel: string, to: number, off: Fit, o: { lip?: number; ink?: string; neck?: Line; halves?: { L: string; R: string }; right?: string } = {}): void {
  const arm = c.t.armL;
  const L = arm.length;
  const el = arm.m('elbow');
  const long = to > el;
  const cap = (ax: number) => off(90 * DEG, arm.tOf(Math.max(ax, c.d.shX)));
  if (o.halves) for (const side of ['L', 'R'] as const) shoulderCaps(c, o.halves[side], cap, o.neck, false, side);
  else shoulderCaps(c, channel, cap, o.neck);
  if (o.ink) armholeSeam(c, o.ink, off);
  c.sides((side) => {
    const tube = c.tube('arm', side);
    sleeveTube(c, side === 'R' && o.right ? o.right : channel, tube, to, off, { lip: o.lip, rows: long ? finer(arm, el, 24) : 24 });
    if (!o.ink) return;
    // the folds: out of the armpit, round the elbow, bunched above the cuff
    strokes(c, o.ink, tube, off, [
      [arm.m('shoulder', 0.03), arm.m('shoulder', 0.075), 285 * DEG, 372 * DEG],
      [arm.m('shoulder', 0.034), arm.m('shoulder', 0.06), 255 * DEG, 185 * DEG],
    ]);
    if (!long) return;
    joint(c, o.ink, tube, el, 0, off, { count: 4, reach: 0.045, arc: 1.35 });
    strokes(c, o.ink, tube, off, [
      [el + 0.012 / L, el + 0.03 / L, 215 * DEG, 150 * DEG],
      [to - 0.07 / L, to - 0.058 / L, -25 * DEG, 85 * DEG],
      [to - 0.05 / L, to - 0.042 / L, 210 * DEG, 320 * DEG],
    ]);
  });
}

/** The lines a shirt body needs: side seams (up to `seam`, where an armhole is cut deeper than most), drag lines at the waist and out of the armpits. */
export function bodyLines(c: Ctx, ink: string, off: Fit, hem: number, o: { front?: number; back?: boolean; armpit?: boolean; seam?: number } = {}): void {
  const t = c.t.torso;
  const w = t.m('waist');
  const L = t.length;
  const g = o.front ?? 0;
  torsoStrokes(c, ink, off, [[hem + 0.012 / L, o.seam ?? t.m('chest', o.armpit !== false ? 0.07 : 0.03), Math.PI / 2, Math.PI / 2]], { taper: false, width: 0.0018 });
  const front: [number, number, number, number][] = [
    [w + 0.02 / L, w - 0.012 / L, 1.3, Math.max(g + 0.08, 0.62)],
    [w - 0.03 / L, w - 0.06 / L, 1.36, Math.max(g + 0.12, 0.85)],
  ];
  if (o.armpit !== false) front.push([t.m('chest', 0.085), t.m('chest', 0.05), 1.38, Math.max(g + 0.12, 0.8)]);
  torsoStrokes(c, ink, off, front);
  bustLines(c, ink, off, { gap: g });
  if (o.back !== false)
    torsoStrokes(
      c,
      ink,
      off,
      [
        [w + 0.03 / L, w + 0.005 / L, 1.25, 0.45],
        [w - 0.02 / L, w - 0.045 / L, 1.3, 0.7],
        ...(o.armpit !== false ? ([[t.m('chest', 0.08), t.m('chest', 0.045), 1.35, 0.75]] as [number, number, number, number][]) : []),
      ],
      {},
      BACK,
    );
}

/**
 * What a bust does to cloth that lies close on it: the pull across the hollow between the two forms, drawn as a few
 * lines that dip into it, and the turn of the cloth under each form. Nothing on what bridges the hollow (a jacket,
 * plate). Call it after the cloth is lofted: the lines lie on its faces. `gap` keeps the centre front clear, for a
 * placket or a zip; `under: false` leaves out the turn under the forms, where seams already draw it.
 */
export function bustLines(c: Ctx, ink: string, off: Fit, o: { gap?: number; under?: boolean } = {}): void {
  const bust = c.rig.bust;
  if (!bust || bust.span > 0.5 || bust.depth < 0.014) return;
  const t = c.t.torso;
  const a = bust.apexX;
  const down = bust.apexY - bust.foldY;
  // fainter and shorter on a small one
  const k = smoothstep(0.014, 0.042, bust.depth);
  const width = 0.0018 + 0.0007 * k;
  // the angle on the torso of a point of its front, given how far from the middle and how high it is
  const at = (x: number, y: number): [number, number] => {
    const tt = t.tOf(y);
    let lo = FRONT - 1.45;
    let hi = FRONT + 1.45;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (t.pos(tt, mid, _p).x > x) lo = mid;
      else hi = mid;
    }
    return [tt, (lo + hi) / 2];
  };
  // across the hollow a line lies on the cloth's flat faces, which stand over the surface they are cut from
  const line = (x0: number, y0: number, x1: number, y1: number, bow: number, w = width, lift = 0.0006, faces = true): void => {
    const [t0, a0] = at(x0, y0);
    const [t1, a1] = at(x1, y1);
    strokes(c, ink, 'torso', (th, tt) => off(th, tt) + lift, [[t0, t1, a0, a1]], { width: w, bow, n: 14, facets: faces ? c.facets : null });
  };
  const y = bust.apexY;
  const reach = 0.5 + 0.12 * k;
  const gap = o.gap ?? 0;
  if (gap > 0) {
    // either side of a placket: pulled from the buttons towards the fullest point, where there is room for it
    const g = Math.abs(t.pos(t.tOf(y), FRONT + gap, _p).x) + 0.003;
    if (g < (reach - 0.25) * a)
      for (const s of [1, -1]) {
        line(s * g, y + 0.014, s * reach * a, y + 0.02, 0.004);
        line(s * g, y - 0.012, s * (reach - 0.1) * a, y - 0.004, -0.004);
      }
  } else {
    // from one form across to the other, each starting where the cloth leaves a form
    line(-reach * a, y + 0.022, 0.36 * a, y + 0.012, -0.005);
    line(reach * a, y - 0.004, -0.3 * a, y - 0.014, -0.005);
    if (k > 0.4) line(0.42 * a, y + 0.05, -0.12 * a, y + 0.04, -0.003, width * 0.8);
  }
  // under each form, running out before the hollow; the fold there is sharper than the cloth's rows, so it stands a little off
  if (o.under !== false) for (const s of [1, -1]) line(s * 1.36 * a, y - 0.46 * down, s * 0.5 * a, y - 0.62 * down, -0.38 * down * (0.7 + 0.3 * k), width, 0.002, false);
}

/** A shirt front: a buttoned placket from hem to neck. */
export function placket(c: Ctx, channel: string, t0: number, t1: number, offset: number, count = 6): void {
  ridge(c, channel, 'torso', t0, t1, FRONT, 0.055, offset, 0.0015, 30);
  buttons(c, channel, t0 + (t1 - t0) * 0.08, t1 - (t1 - t0) * 0.04, count, FRONT, offset + 0.0015, 0.0055);
}

/** A slanted welt pocket on each side of the front. */
export function weltPockets(c: Ctx, channel: string, t: number, offset: number | ((theta: number, t: number) => number), at = 0.75, length = 0.3): void {
  for (const s of [1, -1]) piping(c, channel, 'torso', (f) => [t + 0.045 * (f - 0.5), FRONT + s * (at + length * f)], offset, 0.0035, 6);
}

/**
 * The variant of a sleeved top whose sleeves are rolled to the elbow (`PartDef.variants`), for a top with these tags:
 * long sleeves are half sleeves then, to whatever is worn on the forearm. `from`: the wear level at which the top rolls them
 * of itself. And where such a sleeve ends: just above the bend.
 */
export const rolled = (tags: string[], from?: number) => ({ rolled: { label: 'Sleeves rolled to the elbow', ...(tags.includes('sleeves') ? { tags: tags.map((t) => (t === 'sleeves' ? 'halfsleeves' : t)) } : {}), ...(from === undefined ? {} : { from }) } });
export const rolledTo = (c: Ctx): number => c.t.armL.m('elbow', -0.03);
/**
 * A sleeve rolled up: a fat roll of two turns at `to`, the upper one proud of the lower, and the creases of the cloth
 * wound round it. `offset` is the sleeve's own there, `fat` how thick the cloth is (1: a shirt; more for homespun).
 * A torn sleeve has lost it.
 */
export function sleeveRolls(c: Ctx, channel: string, ink: string, to: number, offset: number, fat = 1): void {
  if (c.torn) return;
  const AL = c.t.armL.length;
  c.sides((side) => {
    const tube = c.tube('arm', side);
    for (const [a, b, h] of [[0.046, 0.004, 0.0052], [0.036, 0.008, 0.0078]]) band(c, channel, tube, to - a / AL, to + b / AL, offset + 0.0004, h * fat);
    strokes(c, ink, tube, offset + 0.0033 + 0.0052 * fat, [[to - 0.03 / AL, to - 0.012 / AL, 40 * DEG, 150 * DEG], [to - 0.006 / AL, to - 0.022 / AL, 200 * DEG, 310 * DEG]], { width: 0.002 });
  });
}

/** Cuff bands near the wrist (or wherever the sleeve ends). */
export function cuffs(c: Ctx, channel: string, to: number, offset: number, width = 0.03, height = 0.004): void {
  const L = c.t.armL.length;
  c.sides((side) => band(c, channel, c.tube('arm', side), to - width / L, to + 0.003 / L, offset, height));
}

export const armCover = (to: number): Cover[] => [
  { tube: 'armL', from: 0, to: to - 0.03 },
  { tube: 'armR', from: 0, to: to - 0.03 },
];
export const torsoCover = (c: Ctx, hem: number, upTo: number): Cover => ({ tube: 'torso', from: hem + 0.012, to: upTo });

/** Edge strips that close the cut of an open-front garment down to the layer beneath. */
export function frontEdges(c: Ctx, channel: string, hem: number, neck: Line, gap: number, outer: number, inner: number, ease: (theta: number, t: number) => number = () => 0, rows = 28): void {
  for (const sgn of [1, -1]) {
    const edge = FRONT + sgn * gap;
    loft(c.m(channel), c.t.torso, {
      from: () => hem,
      to: neck,
      rows: Math.round(rows * c.detail),
      cols: 3,
      theta: sgn > 0 ? [edge - 0.07, edge] : [edge, edge + 0.07],
      offset: (_k, th, tt) => lerp(outer + ease(edge, tt), inner, smoothstep(0.012, 0.07, Math.abs(th - edge))),
    });
  }
}

/** A row of buttons down the front, between two torso heights. */
export function buttons(c: Ctx, channel: string, t0: number, t1: number, count: number, theta: number, offset: number, size = 0.008): void {
  const torso = c.t.torso;
  for (let i = 0; i < count; i++) {
    const t = lerp(t0, t1, count === 1 ? 0.5 : i / (count - 1));
    torso.surf(t, theta, _p, _n);
    ball(c.m(channel), facing(_p.clone().addScaledVector(_n, offset), _n, [size, size, size * 0.5]), skinAt(torso, t), { rows: 4, cols: 8 });
  }
}

// ---- shirts -----------------------------------------------------------------------

registerPart({
  id: 'tee',
  slot: 'top',
  ...filed('modern scifi wasteland'),
  label: 'T-shirt',
  tags: ['ease', 'halfsleeves'],
  channels: { main: { label: 'Fabric', color: '#d9534a' }, trim: { label: 'Collar', color: '#f2efe8', kind: 'knit' }, ink: INK },
  build(c) {
    const t = c.t.torso;
    const neck = neckline(c);
    const hem = t.m('hips', 0.03);
    const ease = torsoEase(c);
    const fit: Fit = (th, tt) => LAYER.top + ease(th, tt);
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    band(c, 'main', 'torso', hem, hem + 0.02 / t.length, LAYER.top + 0.0005, 0.002);
    collarTrim(c, 'trim', neck, LAYER.top);
    bodyLines(c, 'ink', fit, hem);
    // short sleeves that hug the arm, with a stitched hem
    const end = c.t.armL.m('bicep', 0.02);
    const sl = fitted(c, LAYER.top - 0.001, { tight: 0.003, slack: 0 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    cuffs(c, 'main', end, sl(0, end) + 0.0005, 0.018, 0.002);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('bicep', 0.02))],
});

registerPart({
  id: 'longsleeve',
  slot: 'top',
  ...filed('modern scifi wasteland'),
  label: 'Sweater',
  tags: ['ease', 'sleeves'],
  channels: { main: { label: 'Knit', color: '#4f7f8a', kind: 'knit' }, trim: { label: 'Ribbing', color: '#3a626b', kind: 'knit' }, ink: INK },
  build(c) {
    const t = c.t.torso;
    const arm = c.t.armL;
    const neck = neckline(c, -0.006);
    const hem = t.m('hips', 0.02);
    const ease = torsoEase(c);
    const fit: Fit = (th, tt) => LAYER.top + 0.002 + ease(th, tt);
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    band(c, 'trim', 'torso', hem, t.m('hips', 0.06), LAYER.top + 0.001, 0.004, { offset: (k, th, tt) => LAYER.top + 0.001 + ease(th, tt) + 0.004 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    collarTrim(c, 'trim', neck, LAYER.top + 0.002, 0.02);
    bodyLines(c, 'ink', fit, t.m('hips', 0.06));
    const wrist = arm.m('wrist', -0.012);
    const sl = fitted(c, LAYER.top + 0.001, { tight: 0.004, slack: 0.005, folds: 0.0035 });
    fittedSleeves(c, 'main', wrist, sl, { ink: 'ink', neck });
    cuffs(c, 'trim', wrist, sl(0, wrist) - 0.0015, 0.035, 0.0045);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.02), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'tank',
  slot: 'top',
  ...filed('modern scifi wasteland'),
  label: 'Tank top',
  tags: ['lowneck', 'fitted'],
  channels: { main: { label: 'Fabric', color: '#e8e4dc', kind: 'knit' }, trim: { label: 'Binding', color: '#c9c3b6' }, ink: INK },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const line = strapLine(c);
    const hem = t.m('hips', 0.035);
    // a ribbed vest, skin tight (but clear of the chest it is stretched over)
    const O = LAYER.top - 0.0005;
    // the hem hangs just clear of a belt
    const fit: Fit = (_th, tt) => O + 0.0045 * (1 - smoothstep(t.m('belt', 0.0), t.m('belt', 0.07), tt));
    bodice(c, 'main', hem, line, (_k, th, tt) => fit(th, tt));
    collarTrim(c, 'trim', line, O, 0.013);
    band(c, 'trim', 'torso', hem, hem + 0.018 / L, O + 0.005, 0.0022);
    bodyLines(c, 'ink', fit, hem + 0.018 / L, { armpit: false });
    // pulled tight across the chest (a bust has lines of its own, from bodyLines) and into the small of the back
    if (!c.rig.bust)
      torsoStrokes(c, 'ink', fit, [
        // (from under the binding of the armhole)
        [t.m('chest', 0.012), t.m('chest', -0.012), 1.0, 0.45],
        [t.m('ribs', 0.03), t.m('ribs', 0.015), 1.25, 0.55],
      ]);
    torsoStrokes(c, 'ink', fit, [[t.m('ribs', 0.04), t.m('ribs', 0.015), 1.2, 0.4]], {}, BACK);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('chest', -0.03))],
});

registerPart({
  id: 'crop',
  slot: 'top',
  ...filed('modern'),
  label: 'Crop top',
  tags: ['cropped', 'fitted'],
  channels: { main: { label: 'Fabric', color: '#e3a23c' }, trim: { label: 'Trim', color: '#f4e9d2' }, ink: INK },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const neck = neckline(c, 0.02);
    const hem = t.m('ribs', 0.0);
    const O = LAYER.top - 0.003;
    const fit: Fit = () => O;
    bodice(c, 'main', hem, neck, O);
    // a broad elastic hem and a bound neck
    band(c, 'trim', 'torso', hem, t.m('ribs', 0.032), O - 0.0005, 0.0045);
    collarTrim(c, 'trim', neck, O, 0.012);
    torsoStrokes(c, 'ink', fit, [[t.m('ribs', 0.034), t.m('chest', 0.07), Math.PI / 2, Math.PI / 2]], { taper: false, width: 0.0018 });
    torsoStrokes(c, 'ink', fit, [
      [t.m('chest', 0.085), t.m('chest', 0.05), 1.38, 0.8],
      [t.m('ribs', 0.075), t.m('ribs', 0.05), 1.25, 0.5],
    ]);
    torsoStrokes(c, 'ink', fit, [[t.m('chest', 0.08), t.m('chest', 0.045), 1.35, 0.7]], {}, BACK);
    bustLines(c, 'ink', fit);
    // cap sleeves, cut close, with a turned cuff
    const end = c.t.armL.m('shoulder', 0.085);
    const sl = fitted(c, O + 0.0005, { tight: 0.002, slack: 0 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    cuffs(c, 'trim', end, sl(0, end) + 0.0005, 0.016, 0.003);
    void L;
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('ribs'), c.t.torso.m('collar', -0.045)), ...armCover(c.t.armL.m('shoulder', 0.085))],
});

// ---- outerwear ----------------------------------------------------------------------

registerPart({
  id: 'hoodie',
  slot: 'top',
  ...filed('modern wasteland'),
  label: 'Hoodie',
  tags: ['outer', 'ease', 'thicksleeves'],
  channels: { main: { label: 'Fleece', color: '#5b6b8c', kind: 'knit' }, trim: { label: 'Ribbing & cords', color: '#e6e2d8', kind: 'knit' }, pocket: { label: 'Pocket', color: '#52617f', kind: 'knit' }, ink: INK },
  build(c) {
    const t = c.t.torso;
    const arm = c.t.armL;
    const neck = neckline(c, 0.01);
    const hem = t.m('hips', 0.0);
    const O = LAYER.outer;
    // a body that follows the torso and breaks over a ribbed hem
    const ease = torsoEase(c);
    const hemTop = t.m('hips', 0.045);
    const fit: Fit = (th, tt) => O + ease(th, tt) - 0.007 * (1 - smoothstep(hem, hemTop, tt)) + 0.0035 * Math.sin(Math.PI * smoothstep(hemTop, hemTop + 0.07 / t.length, tt));
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    band(c, 'trim', 'torso', hem - 0.002, hemTop, O - 0.009, 0.005);
    bodyLines(c, 'ink', fit, hemTop);
    const wrist = arm.m('wrist', -0.01);
    const sl = fitted(c, O - 0.003, { tight: 0.0035, slack: 0.006, folds: 0.004 });
    fittedSleeves(c, 'main', wrist, sl, { ink: 'ink', neck });
    cuffs(c, 'trim', wrist, sl(0, wrist) - 0.002, 0.035, 0.005);
    // kangaroo pocket: a flat sewn panel with slanted openings
    c.loft('pocket', 'torso', {
      from: t.m('hips', 0.05),
      to: t.m('waist', 0.02),
      theta: [FRONT - 0.62, FRONT + 0.62],
      steps: 6,
      cols: 10,
      offset: (k, th, tt) => fit(th, tt) - 0.002 + 0.008 * Math.pow(Math.max(0, near(th, FRONT, 0.62 - 0.2 * k) * Math.sin(Math.PI * k)), 0.22),
    });
    // the hood, lying on the back, and its thick rim around the neck
    t.surf(t.m('collar', -0.005), BACK, _p, _n);
    const w = t.ring(t.m('shoulder')).r[0];
    const chest = c.rigid('Chest');
    ball(c.m('main'), xf([0, _p.y + 0.012, _p.z - 0.03], [0.5, 0, 0], [w * 0.74, 0.062, 0.058]), chest, {
      rows: 10,
      cols: 16,
      warp: (q) => {
        // a soft sagging pouch: flat against the back, heavier at the bottom
        if (q.z > 0) q.z *= 0.5;
        q.y -= 0.25 * (1 - q.x * q.x);
      },
    });
    c.loft('main', 'torso', {
      from: (th) => neck(th) - 0.016 / t.length,
      to: (th) => neck(th) + (0.014 + 0.012 * near(th, BACK, 1.6)) / t.length,
      steps: 6,
      lipEnd: 0.012,
      offset: (k, th) => O - 0.004 + (0.012 + 0.01 * near(th, BACK, 1.8)) * Math.sqrt(Math.sin(Math.PI * Math.min(1, k * 1.15))),
    });
    // drawstrings
    for (const sgn of [1, -1]) {
      const pts: Vector3[] = [];
      for (let i = 0; i <= 5; i++) {
        const tt = neck(FRONT) - (0.004 + i * 0.02) / t.length;
        t.surf(tt, FRONT + sgn * (0.2 - 0.012 * i), _p, _n);
        pts.push(_p.clone().addScaledVector(_n, O + 0.005));
      }
      const tips = skinAt(t, neck(FRONT) - 0.06 / t.length);
      sweep(c.m('trim'), pts, (f) => (f > 0.86 ? 0.0052 : 0.003), tips, { caps: true, cols: 6 });
    }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.0), c.t.torso.m('collar', -0.04)), ...armCover(c.t.armL.m('wrist', -0.01))],
});

/** The shared build of jacket, vest and coat: an open-front shell over a shirt. */
export function openFront(
  c: Ctx,
  o: { hem: number; gap: number; offset: number; sleeveTo?: number; sleeveOffset?: number; line?: Line; shirtSleeves?: number; collar?: number; hemBand?: boolean; cuffChannel?: string; ease?: (theta: number, t: number) => number; rows?: number; shirtFront?: number; shirtTail?: boolean },
): void {
  const t = c.t.torso;
  const arm = c.t.armL;
  const shirtNeck = neckline(c, 0.004);
  // the shirt underneath, kept well inside the shell so it never shows through it
  const S = LAYER.top - 0.003;
  if (o.shirtFront) {
    // only what shows: the front panel in the opening, and the tail below a short jacket
    bodice(c, 'shirt', t.m('hips', 0.035), shirtNeck, S, [FRONT - o.shirtFront, FRONT + o.shirtFront], 28, 8);
    if (o.shirtTail) c.loft('shirt', 'torso', { from: t.m('hips', 0.035), to: o.hem + 0.03 / t.length, steps: 5, offset: S, lipStart: 0.007 });
  } else bodice(c, 'shirt', t.m('hips', 0.035), shirtNeck, S);
  collarTrim(c, 'shirt', shirtNeck, S, 0.012);
  placket(c, 'shirt', t.m('hips', 0.04), shirtNeck(FRONT) - 0.012 / t.length, S);
  if (!o.collar) {
    // the shirt's own turned-down collar, open at the throat
    c.loft('shirt', 'torso', {
      from: t.m('neckBase', -0.03),
      to: t.m('neckBase', 0.016),
      theta: [FRONT + 0.1, FRONT + TAU - 0.1],
      steps: 6,
      lipStart: 0.005,
      offset: (k, thh) => LAYER.top + (0.012 + 0.012 * near(thh, FRONT, 0.9)) * Math.pow(1 - k, 1.5) + 0.002 * k,
    });
  }
  if (o.shirtSleeves) {
    const sl = fitted(c, LAYER.top - 0.001, { tight: 0.004, slack: 0.005, folds: 0.003 });
    fittedSleeves(c, 'shirt', o.shirtSleeves, sl, { ink: 'ink', neck: shirtNeck });
    cuffs(c, 'shirt', o.shirtSleeves, sl(0, o.shirtSleeves) - 0.001, 0.03, 0.004);
  }
  const line: Line = o.line ?? (() => t.m('neckBase', -0.012));
  const th: [number, number] = [FRONT + o.gap, FRONT + TAU - o.gap];
  const ez = o.ease ?? (() => 0);
  const fit: Fit = (thh, tt) => o.offset + ez(thh, tt);
  bodice(c, 'main', o.hem, line, (_k, thh, tt) => fit(thh, tt), th, o.rows ?? 28);
  bodyLines(c, 'ink', fit, o.hem + (o.hemBand ? 0.045 / t.length : 0), { front: o.gap + 0.06, armpit: !!o.sleeveTo });
  // centre-back seam
  strokes(c, 'ink', 'torso', fit, [[o.hem + (o.hemBand ? 0.05 : 0.01) / t.length, t.m('shoulder', o.sleeveTo ? -0.05 : -0.02), BACK, BACK]], { taper: false, width: 0.0018 });
  frontEdges(c, 'main', o.hem, line, o.gap, o.offset, LAYER.top, ez, o.rows ?? 28);
  if (o.hemBand) band(c, 'trim', 'torso', o.hem, o.hem + 0.045 / t.length, o.offset - 0.002, 0.005, { theta: th, offset: (k, thh, tt) => o.offset - 0.002 + ez(thh, tt) + 0.005 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
  if (o.sleeveTo) {
    const sl = fitted(c, o.sleeveOffset ?? o.offset - 0.004, { tight: 0.0035, slack: 0.005, folds: 0.004 });
    fittedSleeves(c, 'main', o.sleeveTo, sl, { ink: 'ink', neck: line });
    cuffs(c, o.cuffChannel ?? 'trim', o.sleeveTo, sl(0, o.sleeveTo) - 0.0015, 0.042, 0.0065);
    // yoke seams across the back and down from the shoulders at the front
    const yoke = t.m('shoulder', -0.05);
    strokes(c, 'ink', 'torso', fit, [[yoke, yoke, BACK - 1.05, BACK + 1.05]], { taper: false, width: 0.002, n: 12 });
    torsoStrokes(c, 'ink', fit, [[yoke - 0.012 / t.length, yoke + 0.004 / t.length, o.gap + 0.07, 1.0]], { taper: false, width: 0.002 });
  }
  if (o.collar) {
    // a turned-down collar: stands at the neck, rolls outward, open at the front
    const cg = o.gap * 0.55;
    c.loft('trim', 'torso', {
      from: (thh) => t.m('neckBase', -0.036 - 0.03 * near(thh, FRONT, 1.1)),
      to: t.m('neckBase', 0.016),
      theta: [FRONT + cg, FRONT + TAU - cg],
      steps: 6,
      lipStart: 0.005,
      // the leaf lies on the shoulders; only its fold stands a little proud of the neck
      offset: (k, thh) => o.offset - 0.003 + 0.35 * o.collar! * Math.sin(Math.PI * Math.pow(k, 0.8)) * (1 + 0.4 * near(thh, FRONT, 1.2)) + 0.003 * k,
    });
  }
  void arm;
}

registerPart({
  id: 'jacket',
  slot: 'top',
  ...filed('machine europe | modern wasteland'),
  keeps: INSIDE_POCKETS,
  label: 'Bomber jacket',
  tags: ['outer', 'open', 'ease', 'thicksleeves'],
  channels: {
    main: { label: 'Jacket', color: '#5c4630', kind: 'leather' },
    trim: { label: 'Collar & ribbing', color: '#2e2a26', kind: 'knit' },
    shirt: { label: 'Shirt', color: '#e7e3da' },
    zip: { label: 'Zip', color: '#b8b4a8', kind: 'metal' },
    panel: { label: 'Shoulder & elbow panels', color: '#3d2e1f', kind: 'leather' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const O = LAYER.outer;
    const gap = 0.3;
    const hem = t.m('belt', -0.02);
    const ease = torsoEase(c);
    const arm = c.t.armL;
    openFront(c, { hem, gap, offset: O, sleeveTo: arm.m('wrist', -0.012), sleeveOffset: O - 0.004, collar: 0.034, hemBand: true, ease, rows: 22, shirtFront: gap + 0.5, shirtTail: true });
    for (const s of [1, -1]) insidePocket(c, t.m('chest', -0.03), FRONT + s * (gap + 0.03), O + ease(FRONT + s * (gap + 0.03), t.m('chest', -0.03)));
    // reinforced panels: a pad on each shoulder, a patch on each elbow, a zipped pocket on the left sleeve
    const sl = fitted(c, O - 0.004, { tight: 0.0035, slack: 0.005 });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      patch(c, 'panel', tube, arm.m('shoulder', 0.03), arm.m('shoulder', 0.1), 35 * DEG, 145 * DEG, (_k, th, tt) => sl(th, tt) + 0.001, 0.0045, 5);
      patch(c, 'panel', tube, arm.m('elbow', -0.045), arm.m('elbow', 0.055), 125 * DEG, 235 * DEG, (_k, th, tt) => sl(th, tt) + 0.001, 0.0035, 6);
      if (sgn > 0) {
        patch(c, 'panel', tube, arm.m('bicep', -0.012), arm.m('bicep', 0.05), 40 * DEG, 110 * DEG, (_k, th, tt) => sl(th, tt), 0.004, 5);
        strokes(c, 'zip', tube, (th, tt) => sl(th, tt) + 0.0045, [[arm.m('bicep', -0.004), arm.m('bicep', 0.042), 62 * DEG, 62 * DEG]], { taper: false, width: 0.0016 });
      }
    });
    // zip tape down both edges, with the pull hanging at the bottom of one
    const zipTop = t.m('neckBase', -0.02);
    for (const s of [1, -1]) ridge(c, 'zip', 'torso', hem, zipTop, FRONT + s * (gap + 0.03), 0.03, (_k, th, tt) => O + ease(th, tt), 0.0012, 30);
    t.surf(hem + 0.05 / t.length, FRONT + gap + 0.03, _p, _n);
    ball(c.m('zip'), facing(_p.clone().addScaledVector(_n, O + 0.004), _n, [0.004, 0.011, 0.002]), skinAt(t, hem), { rows: 4, cols: 6 });
    weltPockets(c, 'trim', t.m('belt', 0.07), (th, tt) => O + ease(th, tt) + 0.0005, 0.62, 0.26);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('collar', -0.025)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'vest',
  slot: 'top',
  ...filed('steam machine europe | modern wasteland'),
  label: 'Waistcoat',
  tags: ['outer', 'open', 'sleeves'],
  channels: { main: { label: 'Vest', color: '#6e3b2f' }, shirt: { label: 'Shirt', color: '#efe9dc' }, trim: { label: 'Buttons', color: '#d2b56a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso;
    const O = LAYER.outer - 0.0015;
    // cut away for the arms, and in a deep V at the front like a tailored waistcoat
    const line: Line = (th) => {
      let dd = Math.abs(th - FRONT) % TAU;
      if (dd > Math.PI) dd = TAU - dd;
      return t.m('collar', 0.012 - 0.13 * (near(th, 0, 1.0) + near(th, Math.PI, 1.0)) - 0.2 * Math.max(0, 1 - dd / 0.8) - 0.012 * near(th, BACK, 0.9));
    };
    // it stands a little proud round the armholes, over the shirt's sleeve heads
    const ease = (th: number, tt: number) => 0.008 * (near(th, 0, 1.25) + near(th, Math.PI, 1.25)) * smoothstep(t.m('chest', -0.02), t.m('chest', 0.05), tt);
    openFront(c, { hem: t.m('belt', -0.015), gap: 0.16, offset: O, line, shirtSleeves: c.t.armL.m('wrist', -0.012), rows: 34, ease });
    buttons(c, 'trim', t.m('belt', 0.02), t.m('ribs', 0.03), 3, FRONT - 0.2, O + 0.001);
    weltPockets(c, 'main', t.m('belt', 0.05), O + 0.0005, 0.42, 0.3);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('collar', -0.025)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'coat',
  slot: 'top',
  ...filed('renaissance-machine europe | modern wasteland'),
  keeps: INSIDE_POCKETS,
  label: 'Long coat',
  tags: ['outer', 'open', 'skirted', 'swept', 'thicksleeves'],
  channels: { main: { label: 'Coat', color: '#3c4350', kind: 'felt' }, trim: { label: 'Collar & cuffs', color: '#2a2f39' }, shirt: { label: 'Shirt', color: '#d8d2c4' }, buttons: { label: 'Buttons', color: '#b9a36a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso;
    const O = LAYER.outer;
    const gap = 0.26;
    const waistY = t.sOf(t.m('waist', -0.02));
    openFront(c, { hem: t.m('waist', -0.03), gap, offset: O, sleeveTo: c.t.armL.m('wrist', -0.012), sleeveOffset: O - 0.004, collar: 0.048, rows: 18, shirtFront: gap + 0.5 });
    for (const s of [1, -1]) insidePocket(c, t.m('chest', -0.03), FRONT + s * (gap + 0.03), O);
    // tails to the knee, open at the front
    const tails = { top: waistY, hem: c.d.hipY - c.d.legU - 0.02, offset: O, flare: 0.34, theta: [FRONT + gap, FRONT + TAU - gap] as [number, number], pleats: 5, pleatDepth: 0.012, cols: 36, stiff: 0.05, clear: 0.046, blend: [0.07, -0.03] as [number, number], seat: 0.09, sweep: 1 };
    skirt(c, 'main', tails);
    // the back vent and the folds that hang from the belt
    skirtLines(c, 'ink', tails, [BACK], [0.3, 0.98], 0.006);
    skirtLines(c, 'ink', tails, [BACK - 0.62, BACK + 0.62, BACK - 1.3, BACK + 1.3], [0.08, 0.8]);
    band(c, 'trim', 'torso', t.m('waist', -0.045), t.m('waist', 0.0), O - 0.001, 0.005, { theta: [FRONT + gap, FRONT + TAU - gap] });
    buttons(c, 'buttons', t.m('waist', 0.03), t.m('chest', -0.02), 3, FRONT + gap + 0.09, O + 0.001, 0.009);
    // epaulettes buttoned down on the shoulders
    const arm = c.t.armL;
    c.sides((side) => patch(c, 'trim', c.tube('arm', side), arm.m('shoulder', -0.012), arm.m('shoulder', 0.05), 68 * DEG, 112 * DEG, O - 0.002, 0.004, 4));
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('collar', -0.025)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'duster',
  slot: 'top',
  ...filed('steam machine frontier | modern wasteland'),
  keeps: INSIDE_POCKETS,
  label: 'Duster coat',
  walks: ['traveller', 'rogue', 'labourer'],
  about: 'A long, light coat of canvas to the middle of the calf, open in front, with a broad collar and a half belt behind; drovers, coach drivers, drifters, anyone a long time on a dusty road.',
  tags: ['outer', 'open', 'skirted', 'swept', 'sleeved', 'thicksleeves'],
  channels: { main: { label: 'Canvas', color: '#9a8563' }, trim: { label: 'Collar, cuffs & flaps', color: '#6e5a40' }, shirt: { label: 'Shirt', color: '#cfc6b2' }, buttons: { label: 'Buttons', color: '#4a3a2a', kind: 'plastic' }, ink: INK },
  build(c) {
    const t = c.t.torso;
    const O = LAYER.outer - 0.002;
    const gap = 0.3;
    const open: [number, number] = [FRONT + gap, FRONT + TAU - gap];
    const waistY = t.sOf(t.m('waist', -0.02));
    openFront(c, { hem: t.m('waist', -0.03), gap, offset: O, sleeveTo: c.t.armL.m('wrist', -0.012), sleeveOffset: O - 0.004, collar: 0.056, rows: 18, shirtFront: gap + 0.5 });
    for (const s of [1, -1]) insidePocket(c, t.m('chest', -0.03), FRONT + s * (gap + 0.03), O);
    // Tails to the middle of the calf. Light cloth: it goes with the legs and has few folds, and its fronts hang
    // further apart than a coat's, so that a stride opens them and does not carry them.
    const tails = { top: waistY, hem: c.d.hipY - c.d.legU - 0.5 * c.d.legL, offset: O, flare: 0.3, theta: open, pleats: 4, pleatDepth: 0.01, cols: 40, stiff: 0, clear: 0.04, blend: [0.07, -0.03] as [number, number], seat: 0.09, sweep: 1 };
    skirt(c, 'main', tails);
    // the vent a rider's coat is cut with behind, and the folds that hang from the belt
    skirtLines(c, 'ink', tails, [BACK], [0.22, 0.99], 0.006);
    skirtLines(c, 'ink', tails, [BACK - 0.62, BACK + 0.62, BACK - 1.3, BACK + 1.3], [0.06, 0.7]);
    // the waist seam, and a half belt buttoned across the back
    band(c, 'main', 'torso', t.m('waist', -0.042), t.m('waist', -0.006), O - 0.0015, 0.003, { theta: open });
    band(c, 'trim', 'torso', t.m('waist', -0.05), t.m('waist', 0.0), O, 0.0055, { theta: [BACK - 0.85, BACK + 0.85], cols: 14 });
    for (const s of [1, -1]) buttons(c, 'buttons', t.m('waist', -0.025), t.m('waist', -0.025), 1, BACK + s * 0.7, O + 0.0055, 0.009);
    buttons(c, 'buttons', t.m('waist', 0.03), t.m('chest', -0.02), 3, FRONT + gap + 0.09, O + 0.001, 0.009);
    // a deep pocket on each hip under a flap, sewn on: its sides and its foot are seams
    for (const s of [1, -1]) {
      const a = FRONT + s * 0.98;
      skirt(c, 'trim', { ...tails, theta: [a - 0.31, a + 0.31], range: [0.15, 0.2], extra: 0.0035, lip: 0, cols: 6 });
      skirt(c, 'ink', { ...tails, theta: [a - 0.29, a + 0.29], range: [0.33, 0.337], extra: 0.0015, lip: 0, cols: 6 });
      skirtLines(c, 'ink', tails, [a - 0.29, a + 0.29], [0.2, 0.335], 0.004);
    }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('collar', -0.025)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

// ---- armour -------------------------------------------------------------------------

registerPart({
  id: 'plate',
  slot: 'top',
  ...filed('medieval renaissance europe'),
  label: 'Plate armour',
  tags: ['armor', 'skirted'],
  channels: {
    main: { label: 'Plate', color: '#9aa3ad', kind: 'metal' },
    trim: { label: 'Trim & rivets', color: '#c9a94e', kind: 'metal' },
    under: { label: 'Mail / cloth', color: '#4b505a' },
    strap: { label: 'Straps', color: '#4a3524', kind: 'leather' },
    ink: { label: 'Engraved lines', color: '#3a3f47', kind: 'metal' },
  },
  build(c) {
    // armour dents and rusts; the cloth under it is held together by the plates
    c.whole();
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const AL = arm.length;
    const A = LAYER.armor;
    // gambeson: sleeves and the strip between cuirass and trousers
    const wrist = arm.m('wrist', -0.012);
    const U = LAYER.top - 0.003;
    const usl = fitted(c, U, { tight: 0.002, slack: 0.004, folds: 0.003 });
    fittedSleeves(c, 'under', wrist, usl);
    cuffs(c, 'under', wrist, U, 0.03, 0.003);
    c.loft('under', 'torso', { from: t.m('hips', 0.03), to: t.m('waist', 0.0), offset: LAYER.top, lipStart: 0.006 });
    // cuirass: a breastplate with a sharp keel, overlapping the plackart below the ribs
    const c0 = t.m('belt', 0.0);
    const c1 = t.m('collar', 0.004);
    const lap = t.m('ribs', 0.012);
    const plate: Fit = (th, tt) => {
      const k = (tt - c0) / (c1 - c0);
      const keel = Math.pow(near(th, FRONT, 0.5), 1.6) * Math.sin(Math.PI * Math.min(1, k * 1.1));
      const upper = smoothstep(lap - 0.006 / L, lap + 0.004 / L, tt + (0.03 / L) * near(th, FRONT, 0.9) + (0.02 / L) * near(th, BACK, 0.9));
      return A - 0.004 + 0.012 * keel + 0.006 * smoothstep(0.25, 0, k) + 0.006 * upper;
    };
    c.loft('main', 'torso', { from: c0, to: c1, rows: 56, cols: 48, lipStart: 0.01, lipEnd: 0.008, offset: (_k, th, tt) => plate(th, tt) });
    // engraved borders: the lap of the breastplate, the arm openings, a line either side of the keel
    const edge: Fit = (th, tt) => plate(th, tt) + 0.001;
    strokes(c, 'ink', 'torso', edge, [
      [lap + 0.022 / L, lap - 0.012 / L, FRONT + 1.5, FRONT],
      [lap - 0.012 / L, lap + 0.022 / L, FRONT, FRONT - 1.5],
      [lap + 0.03 / L, lap + 0.004 / L, BACK - 1.4, BACK],
      [lap + 0.004 / L, lap + 0.03 / L, BACK, BACK + 1.4],
    ], { taper: false, width: 0.0022, n: 10 });
    torsoStrokes(c, 'ink', edge, [[t.m('chest', -0.03), t.m('chest', 0.09), 0.2, 0.34]], { width: 0.002 });
    band(c, 'trim', 'torso', t.m('belt', -0.004), t.m('belt', 0.03), A + 0.002, 0.006);
    rivets(c, 'trim', 'torso', lap + 0.036 / L, spread(FRONT - 1.25, FRONT + 1.25, 7), (th, tt) => plate(th, tt) + 0.0015, 0.0042);
    // straps and buckles at the sides, where breast and back plates close
    for (const s of [0, Math.PI]) {
      for (const dy of [0.05, 0.13]) {
        const tt = t.m('waist', dy);
        band(c, 'strap', 'torso', tt - 0.011 / L, tt + 0.011 / L, 0, 0, { theta: [s - 0.34, s + 0.34], cols: 5, offset: (k, th, t2) => plate(th, t2) + 0.0015 + 0.002 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.3) });
        rivets(c, 'trim', 'torso', tt, [s + (s ? -0.2 : 0.2)], (th, t2) => plate(th, t2) + 0.004, 0.006);
      }
    }
    // gorget: two lames
    c.loft('main', 'torso', { from: t.m('collar', -0.014), to: t.m('neckBase', 0.006), steps: 4, lipEnd: 0.007, offset: (k) => A - 0.012 + 0.01 * (1 - k) + 0.004 * k * k });
    c.loft('main', 'torso', { from: t.m('neckBase', -0.004), to: t.m('neckBase', 0.026), steps: 4, lipStart: 0.006, lipEnd: 0.008, offset: (k) => A - 0.017 + 0.007 * k * k });
    band(c, 'trim', 'torso', t.m('neckBase', 0.012), t.m('neckBase', 0.03), A - 0.012, 0.004);
    // tassets: overlapping hard lames
    const top = t.sOf(t.m('belt', 0.012));
    const shape = { top, hem: c.d.hipY - 0.13, offset: A - 0.004, flare: 0.14, pleats: 6, pleatDepth: 0.014, sharp: true, stiff: 0.35, rows: 6, cols: 36, clear: 0.036, room: false };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.84, 1], extra: 0.003 });
    skirt(c, 'ink', { ...shape, range: [0.3, 0.345], extra: 0.0016, lip: 0 });
    skirt(c, 'ink', { ...shape, range: [0.56, 0.605], extra: 0.0016, lip: 0 });
    // arms: layered pauldrons, plates on the upper arm and forearm, a cop on the elbow
    const r = arm.ring(arm.m('shoulder')).r[2];
    const d = c.d;
    const _q = new Vector3();
    const _m = new Vector3();
    c.sides((side, sgn, bone) => {
      const tube = c.tube('arm', side);
      const mix = new Float32Array(BONE_COUNT) as Skin;
      mix[BONE_INDEX[bone('Deltoid')]] = 0.6;
      mix[BONE_INDEX[bone('Shoulder')]] = 0.4;
      const R = r + A + 0.01;
      const dome = (q: Vector3) => {
        if (q.y < 0) q.y *= 0.4;
        // a ridge over the top, front to back
        q.y += 0.1 * Math.max(0, 1 - Math.abs(q.x) * 3.5) * Math.max(0, q.y);
      };
      ball(c.m('main'), xf([sgn * (d.shX + 0.006), d.shoulderY + 0.01, 0], [0, 0, -sgn * 0.3], [R * 1.1, R * 0.92, R * 1.14]), mix, { rows: 10, cols: 16, warp: dome });
      // two lames under the dome, each flaring over the next
      const lame = (f0: number, f1: number, base: number, ch = 'main') =>
        c.loft(ch, tube, { from: arm.m('shoulder', f0), to: arm.m('shoulder', f1), steps: 4, lipStart: 0.006, lipEnd: 0.007, offset: (k) => base + 0.007 * k * k });
      lame(0.03, 0.082, A - 0.009);
      lame(0.07, 0.122, A - 0.014);
      band(c, 'trim', tube, arm.m('shoulder', 0.108), arm.m('shoulder', 0.124), A - 0.007, 0.002);
      rivets(c, 'trim', tube, arm.m('shoulder', 0.062), [40 * DEG, 90 * DEG, 140 * DEG], A - 0.0025, 0.004);
      // rerebrace and vambrace, strapped on
      const plateOn = (t0: number, t1: number, base: number, flare: number) => {
        c.loft('main', tube, { from: t0, to: t1, rows: 20, lipStart: 0.006, lipEnd: 0.006, offset: (k, th) => base + flare * (1 - k) * (1 - k) + 0.004 * Math.pow(near(th, 180 * DEG, 0.5), 2) });
        band(c, 'trim', tube, t0, t0 + 0.012 / AL, base + flare + 0.0005, 0.002);
        band(c, 'trim', tube, t1 - 0.012 / AL, t1, base + 0.0005, 0.002);
        const mid = (t0 + t1) / 2;
        band(c, 'strap', tube, mid - 0.008 / AL, mid + 0.008 / AL, base + 0.0045, 0.0015, { theta: [-60 * DEG, 60 * DEG], cols: 5 });
      };
      plateOn(arm.m('bicep', -0.005), arm.m('elbow', -0.04), LAYER.top + 0.004, 0.003);
      plateOn(arm.m('elbow', 0.045), arm.m('wrist', -0.05), LAYER.top + 0.005, 0.006);
      // couter: a pointed cop on the back of the elbow, with a wing on the outside
      const et = arm.m('elbow');
      tube.surf(et, 180 * DEG, _q, _m);
      const er = 0.04 * Math.pow(c.rig.params.arms, 0.6);
      const es = skinAt(tube, et);
      ball(c.m('main'), facing(_q.clone().addScaledVector(_m, -0.014), _m, [er * 1.15, er, er * 0.85]), es, { rows: 7, cols: 12, warp: (q) => void (q.z += 0.35 * Math.max(0, q.z) * Math.max(0, 1 - 2.2 * hyp(q.x, q.y))) });
      ball(c.m('trim'), facing(_q.clone().addScaledVector(_m, er * 0.78), _m, [er * 0.22, er * 0.22, er * 0.16]), es, { rows: 4, cols: 8 });
      tube.surf(et, 90 * DEG, _q, _m);
      ball(c.m('main'), facing(_q.clone().addScaledVector(_m, 0.004), _m, [er * 0.95, er * 0.8, er * 0.22]), es, { rows: 5, cols: 10 });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

// ---- long garments ------------------------------------------------------------------

registerPart({
  id: 'robe',
  slot: 'top',
  ...filed('ancient medieval renaissance'),
  label: 'Robe',
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Cloth', color: '#4a3a7a' }, trim: { label: 'Trim', color: '#d9b95a' }, sash: { label: 'Sash', color: '#8c2f3f' }, ink: INK },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const AL = arm.length;
    const O = LAYER.outer - 0.004;
    const fit: Fit = () => O;
    const neck = vneck(c, 0.075, 0.6);
    const waist = t.m('waist', -0.03);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    collarTrim(c, 'trim', neck, O, 0.022);
    // wrapped left over right: the trimmed edge runs on from the neck to the sash, and down the skirt to the hem
    const wrap = FRONT - 0.3;
    piping(c, 'trim', 'torso', (f) => [lerp(neck(FRONT) - 0.004 / L, waist + 0.02 / L, f), lerp(FRONT, wrap, Math.pow(f, 0.8))], O + 0.001, 0.0055, 8, 6);
    torsoStrokes(c, 'ink', fit, [[waist + 0.03 / L, t.m('chest', 0.07), Math.PI / 2, Math.PI / 2]], { taper: false, width: 0.0018 });
    torsoStrokes(c, 'ink', fit, [
      [t.m('chest', 0.085), t.m('chest', 0.045), 1.38, 0.75],
      [t.m('waist', 0.07), t.m('waist', 0.035), 1.3, 0.55],
      [t.m('waist', 0.115), t.m('waist', 0.09), 1.2, 0.7],
    ]);
    torsoStrokes(c, 'ink', fit, [[t.m('chest', 0.08), t.m('chest', 0.04), 1.35, 0.7], [t.m('waist', 0.08), t.m('waist', 0.04), 1.3, 0.45]], {}, BACK);
    const yoke = t.m('shoulder', -0.045);
    strokes(c, 'ink', 'torso', fit, [[yoke, yoke, BACK - 1.05, BACK + 1.05]], { taper: false, width: 0.002, n: 12 });
    // the skirt hangs in a few heavy knife folds
    // the back stays with the hips over the seat: passed to the legs at the hip joint, a stride brought the trousers' seat through it
    const shape = { top: t.sOf(waist), hem: 0.06, offset: O, flare: 0.3, pleats: 6, pleatDepth: 0.04, sharp: true, cols: 48, clear: 0.034, seat: 0.09, bloom: 0.005, ...OWN_THIGH };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.945, 1], extra: 0.003 });
    skirt(c, 'trim', { ...shape, range: [0.9, 0.918], extra: 0.002, lip: 0 });
    skirt(c, 'trim', { ...shape, theta: [wrap - 0.05, wrap + 0.05], range: [0.03, 0.945], extra: 0.0025, lip: 0, cols: 2 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.2, 0.88]);
    // a broad sash, wound twice, with a knot and two hanging ends
    band(c, 'sash', 'torso', t.m('waist', -0.06), t.m('waist', 0.025), O, 0.007);
    band(c, 'sash', 'torso', t.m('waist', -0.045), t.m('waist', 0.002), O + 0.006, 0.004);
    t.surf(t.m('waist', -0.018), FRONT - 0.45, _p, _n);
    const knot = _p.clone().addScaledVector(_n, O + 0.014);
    ball(c.m('sash'), facing(knot, _n, [0.024, 0.028, 0.015]), skinAt(t, t.m('waist', -0.018)), { rows: 5, cols: 8, warp: (q) => void q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), 0.72)) });
    for (const dx of [-0.014, 0.016]) {
      const pts = [0, 0.06, 0.12, 0.18 + dx].map((dy) => knot.clone().add(new Vector3(dx * (1 + dy * 8), -dy, 0.004 + dy * 0.12)));
      sweep(c.m('sash'), pts, () => [0.004, 0.019], c.rigid('Hips'), { caps: true, cols: 6, up: new Vector3(0, 0, 1) });
    }
    // sleeves: close on the upper arm, opening into a hanging bell from the elbow
    const end = arm.m('wrist', 0.0);
    const el = arm.m('elbow');
    const bell: Fit = (th, tt) => {
      const k = smoothstep(el - 0.06 / AL, end, tt);
      return O - 0.007 + 0.016 * k + 0.075 * Math.pow(k, 1.6) * Math.pow(near(th, 270 * DEG, 1.5), 1.3);
    };
    shoulderCaps(c, 'main', bell(90 * DEG, arm.m('shoulder')), neck);
    armholeSeam(c, 'ink', bell);
    c.sides((side) => {
      const tube = c.tube('arm', side);
      sleeveTube(c, 'main', tube, end, bell, { lip: 0.008, rows: 28 });
      c.loft('trim', tube, { from: end - 0.03 / AL, to: end + 0.002 / AL, steps: 3, offset: (_k, th, tt) => bell(th, Math.min(tt, end)) + 0.003 });
      joint(c, 'ink', tube, el, 0, bell, { count: 3, reach: 0.04, arc: 1.2 });
      strokes(c, 'ink', tube, bell, [
        [el + 0.02 / AL, end - 0.05 / AL, 235 * DEG, 250 * DEG],
        [el + 0.05 / AL, end - 0.04 / AL, 305 * DEG, 292 * DEG],
        [el - 0.01 / AL, el + 0.12 / AL, 185 * DEG, 205 * DEG],
      ], { width: 0.003 });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.085)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', 0))],
});

registerPart({
  id: 'tunic',
  slot: 'top',
  ...filed('ancient medieval'),
  label: 'Tunic',
  tags: ['skirted', 'halfsleeves'],
  variants: rolled(['skirted', 'halfsleeves']),
  channels: {
    main: { label: 'Cloth', color: '#5d7f4a' },
    trim: { label: 'Trim', color: '#d8c48a' },
    belt: { label: 'Belt, laces & pouch', color: '#4a3524', kind: 'leather' },
    buckle: { label: 'Buckle', color: '#c9b37a', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const O = LAYER.top + 0.001;
    const fit: Fit = () => O;
    const neck = vneck(c, 0.05, 0.42);
    const waist = t.m('waist', -0.03);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    collarTrim(c, 'trim', neck, O, 0.015);
    // the neck slit is laced
    const nb = t.m('neckBase', -0.014);
    const lace: [number, number, number, number][] = [];
    for (let i = 0; i < 3; i++) {
      const f0 = 0.22 + i * 0.24;
      const f1 = f0 + 0.2;
      const s = i % 2 ? 1 : -1;
      lace.push([nb - (0.05 * f0) / L, nb - (0.05 * f1) / L, FRONT + s * 0.42 * (1 - f0) * 1.05, FRONT - s * 0.42 * (1 - f1) * 1.05]);
    }
    strokes(c, 'belt', 'torso', O + 0.0025, lace, { taper: false, width: 0.0017, n: 4 });
    torsoStrokes(c, 'ink', fit, [[waist + 0.03 / L, t.m('chest', 0.07), Math.PI / 2, Math.PI / 2]], { taper: false, width: 0.0018 });
    torsoStrokes(c, 'ink', fit, [
      [t.m('chest', 0.085), t.m('chest', 0.05), 1.38, 0.8],
      [t.m('waist', 0.06), t.m('waist', 0.03), 1.3, 0.6],
      [t.m('waist', 0.1), t.m('waist', 0.08), 1.2, 0.75],
    ]);
    torsoStrokes(c, 'ink', fit, [[t.m('chest', 0.08), t.m('chest', 0.045), 1.35, 0.75], [t.m('waist', 0.07), t.m('waist', 0.035), 1.3, 0.5]], {}, BACK);
    bustLines(c, 'ink', fit);
    const yoke = t.m('shoulder', -0.045);
    strokes(c, 'ink', 'torso', fit, [[yoke, yoke, BACK - 1.05, BACK + 1.05]], { taper: false, width: 0.002, n: 12 });
    // the skirt hangs from the belt in stiff knife pleats
    const shape = { top: t.sOf(waist), hem: c.d.hipY - 0.2, offset: O, flare: 0.05, pleats: 8, pleatDepth: 0.018, sharp: true, cols: 40, ...HIP_LENGTH, bloom: 0.008 };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.86, 1], extra: 0.003 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.25, 0.84]);
    // short sleeves with a band of the trim; or long ones of the same cloth, rolled to the elbow
    const up = c.variant === 'rolled', end = up ? rolledTo(c) : c.t.armL.m('bicep', 0.045);
    const sl = fitted(c, O, up ? { tight: 0.003, slack: 0.004, folds: 0.003 } : { tight: 0.003, slack: 0 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', lip: 0.007, neck });
    if (up) sleeveRolls(c, 'main', 'ink', end, sl(0, end), 1.15);
    else cuffs(c, 'trim', end, sl(0, end) + 0.0005, 0.024, 0.003);
    // a heavy belt with a long tail and a pouch on the hip
    const b0 = t.m('waist', -0.056);
    const b1 = t.m('waist', -0.008);
    band(c, 'belt', 'torso', b0, b1, O + 0.001, 0.006);
    buckle(c, 'buckle', (b0 + b1) / 2, O + 0.008, 1.25);
    piping(c, 'belt', 'torso', (f) => [(b0 + b1) / 2 - (0.1 * f) / L, FRONT - 0.16 - 0.06 * f], (_th, tt) => O + 0.009 + 0.02 * smoothstep((b0 + b1) / 2, b0 - 0.08 / L, tt), (f) => 0.0075 * (1 - 0.5 * f), 6, 4);
    const px = FRONT + 0.95;
    const pouch = (k: number, th: number, w: number) => Math.pow(Math.max(0, Math.sin(Math.PI * k) * near(th, px, w)), 0.22);
    c.loft('belt', 'torso', { from: b0 - 0.075 / L, to: b0 + 0.012 / L, theta: [px - 0.3, px + 0.3], steps: 6, cols: 8, offset: (k, th) => O + 0.008 + 0.03 * pouch(k, th, 0.3) });
    c.loft('belt', 'torso', { from: b0 - 0.03 / L, to: b0 + 0.016 / L, theta: [px - 0.33, px + 0.33], steps: 4, cols: 8, offset: (k, th) => O + 0.01 + 0.034 * pouch(k, th, 0.33) });
    rivets(c, 'buckle', 'torso', b0 - 0.022 / L, [px], O + 0.046, 0.005);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.06)), ...underBriefsCovers(c), ...armCover(c.variant === 'rolled' ? rolledTo(c) : c.t.armL.m('bicep', 0.045))],
});

registerPart({
  id: 'dress',
  slot: 'top',
  ...filed('medieval-machine europe | modern'),
  label: 'Dress',
  tags: ['skirted', 'lowneck', 'fitted'],
  channels: { main: { label: 'Fabric', color: '#c2456b' }, trim: { label: 'Ribbon & hem', color: '#f3e3c8' }, ink: INK },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const O = LAYER.top - 0.0005;
    const fit: Fit = () => O;
    const line = strapLine(c, 0.12, 0.075, 0.05);
    const waist = t.m('waist', -0.02);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, line, O);
    collarTrim(c, 'trim', line, O, 0.009);
    // a tailored bodice: side seams, and a shaping seam from each strap down to the waist, front and back
    torsoStrokes(c, 'ink', fit, [[waist + 0.03 / L, t.m('chest', 0.03), Math.PI / 2, Math.PI / 2]], { taper: false, width: 0.0018 });
    torsoStrokes(c, 'ink', fit, [[waist + 0.022 / L, t.m('chest', 0.075), 0.36, 0.6]], { taper: false, width: 0.0016, bow: -0.004 });
    torsoStrokes(c, 'ink', fit, [[waist + 0.022 / L, t.m('chest', 0.06), 0.34, 0.55]], { taper: false, width: 0.0016 }, BACK);
    torsoStrokes(c, 'ink', fit, [
      [t.m('chest', 0.0), t.m('chest', -0.025), 1.2, 0.62],
      [t.m('waist', 0.05), t.m('waist', 0.03), 1.3, 0.7],
    ]);
    bustLines(c, 'ink', fit, { under: false });
    // a full skirt in sharp pleats
    const shape = { top: t.sOf(waist), hem: c.d.hipY - c.d.legU + 0.03, offset: O, flare: 0.5, pleats: 10, pleatDepth: 0.032, sharp: true, cols: 60, clear: 0.03 };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.92, 1], extra: 0.003 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.16, 0.9]);
    // ribbon at the waist, tied in a bow at the back
    band(c, 'trim', 'torso', t.m('waist', -0.045), t.m('waist', 0.004), O, 0.0055);
    t.surf(t.m('waist', -0.02), BACK, _p, _n);
    const s = skinAt(t, t.m('waist', -0.02));
    const at = _p.clone().addScaledVector(_n, O + 0.013);
    for (const sgn of [1, -1]) {
      // flat, creased loops and two tails
      ball(c.m('trim'), facing(at.clone().add(new Vector3(sgn * 0.036, 0.006, 0)), _n, [0.036, 0.024, 0.009], sgn * 0.3), s, {
        rows: 6,
        cols: 10,
        warp: (q) => {
          const pinch = 0.3 + 0.7 * Math.min(1, Math.abs(q.x - sgn * -1) * 0.5);
          q.y *= pinch;
          q.z *= pinch;
          q.multiplyScalar(1 / Math.max(Math.abs(q.y) * 1.25, 0.8));
        },
      });
      const pts = [0, 0.05, 0.1].map((dy) => at.clone().add(new Vector3(sgn * (0.008 + dy * 0.35), -dy, -dy * 0.25)));
      sweep(c.m('trim'), pts, () => [0.003, 0.015], c.rigid('Hips'), { caps: true, cols: 6, up: new Vector3(0, 0, -1) });
    }
    ball(c.m('trim'), facing(at, _n, [0.013, 0.015, 0.012]), s, { rows: 5, cols: 8, warp: (q) => void q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), 0.7)) });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.02), c.t.torso.m('chest', -0.04)), ...underBriefsCovers(c)],
});
