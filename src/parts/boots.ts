import { Matrix4, Vector3 } from 'three';
import { BoneName, Skin } from '../core/bones';
import { LoftOpts, Sink, sweep } from '../core/builder';
import { clamp, DEG, lerp, noise1, smoothstep, spow, TAU } from '../core/math';
import { ball, box, facing } from '../core/prims';
import { makeRing, Tube } from '../core/tube';
import { Cover, Ctx, registerPart, Side } from './types';
import { BACK, FRONT, LAYER, near, ridge, skinAt } from './util';
import { filed } from './worlds';

// ---- hardware shared with the gloves -------------------------------------------

export const X = new Vector3(1, 0, 0);
export const Y = new Vector3(0, 1, 0);
export const Z = new Vector3(0, 0, 1);
export const _p = new Vector3();
export const _n = new Vector3();
export const _q = new Vector3();
export const _m = new Vector3();

/** Pick a per-point skin for a sweep from a list as long as its path. */
export const byIndex =
  (skins: Skin[], closed = false) =>
  (_pt: Vector3, f: number): Skin =>
    skins[closed ? Math.round(f * skins.length) % skins.length : Math.round(f * (skins.length - 1))];

/** A flat strap swept along a path; its width runs along `across`. */
export function strap(sink: Sink, pts: Vector3[], skin: Skin | ((p: Vector3, f: number) => Skin), halfW: number, halfT: number, across: Vector3, o: { closed?: boolean; caps?: boolean; cols?: number } = {}): void {
  sweep(sink, pts, () => [halfW, halfT], skin, { cols: o.cols ?? 6, caps: o.caps ?? !o.closed, closed: o.closed, up: across });
}

export const _rx = new Matrix4().makeRotationX(Math.PI / 2);

/** A small dome lying on a surface: rivets, snaps, eyelets. */
export function stud(sink: Sink, pos: Vector3, normal: Vector3, r: number, skin: Skin, h = r * 0.5, rows = 2, cols = 6): void {
  const m = facing(pos, normal, 1).multiply(_rx).scale(_m.set(r, h, r));
  ball(sink, m, skin, { rows, cols });
}

/** A buckle: a wire frame with a prong, lying on a surface. `along` is the way the strap runs. */
export function buckle(sink: Sink, pos: Vector3, normal: Vector3, along: Vector3, w: number, h: number, skin: Skin, wire = 0.0013): void {
  const u = along.clone().addScaledVector(normal, -along.dot(normal)).normalize();
  const v = new Vector3().crossVectors(normal, u);
  const at = (a: number, b: number, lift = 0) => pos.clone().addScaledVector(u, a * w).addScaledVector(v, b * h).addScaledVector(normal, lift);
  const k = 0.62;
  const frame = [at(1, k), at(k, 1), at(-k, 1), at(-1, k), at(-1, -k), at(-k, -1), at(k, -1), at(1, -k)];
  sweep(sink, frame, wire, skin, { closed: true, cols: 4, up: normal });
  sweep(sink, [at(-1, 0, wire * 0.6), at(0, 0, wire * 1.5), at(1.05, 0, wire * 1.2)], wire * 0.75, skin, { caps: true, cols: 3, up: normal });
}

export interface LaceRow {
  a: Vector3;
  b: Vector3;
  /** The surface midway between the eyelets, and its normal. */
  m: Vector3;
  n: Vector3;
  skin: Skin;
}

/** Criss-cross lacing through two columns of eyelets, tied in a bow after the last row. */
export function lacing(c: Ctx, laceCh: string, eyeCh: string | null, rows: LaceRow[], o: { r?: number; eye?: number; lift?: number; bow?: number } = {}): void {
  if (!rows.length) return;
  const r = o.r ?? 0.0016;
  const lift = o.lift ?? 0.004;
  const sink = c.m(laceCh);
  // each lace rises from its eyelet, crosses above the surface between the rows and dives into the next
  const line = (p0: Vector3, r0: LaceRow, p1: Vector3, r1: LaceRow) => {
    const a = p0.clone().addScaledVector(r0.n, r * 0.4);
    const b = p1.clone().addScaledVector(r1.n, r * 0.4);
    const mid = r0.m.clone().add(r1.m).multiplyScalar(0.5).addScaledVector(_q.copy(r0.n).add(r1.n).normalize(), lift);
    sweep(sink, [a, mid, b], r, byIndex([r0.skin, r0.skin, r1.skin]), { cols: 3 });
  };
  rows.forEach((row, i) => {
    if (eyeCh) for (const e of [row.a, row.b]) stud(c.m(eyeCh), e, row.n, o.eye ?? 0.0032, row.skin, 0.0014, 2, 5);
    if (i === 0) line(row.a, row, row.b, row);
    const next = rows[i + 1];
    if (!next) return;
    line(row.a, row, next.b, next);
    line(row.b, row, next.a, next);
  });
  if (!o.bow) return;
  // the bow: a knot, two loops and two loose ends
  const last = rows[rows.length - 1];
  const L = o.bow;
  const d = last.b.clone().sub(last.a).normalize();
  const g = new Vector3().crossVectors(last.n, d);
  if (g.z - g.y < 0) g.negate();
  const centre = last.m.clone().addScaledVector(last.n, lift * 0.9);
  const at = (x: number, y: number, z: number) => centre.clone().addScaledVector(d, x * L).addScaledVector(g, y * L).addScaledVector(last.n, z * L);
  ball(sink, facing(centre, last.n, [r * 2.2, r * 1.8, r * 1.6]), last.skin, { rows: 3, cols: 6 });
  for (const sd of [1, -1]) {
    sweep(sink, [at(0, 0, 0), at(0.55 * sd, -0.1, 0.16), at(1.05 * sd, 0.18, 0.1), at(0.8 * sd, 0.5, 0.04), at(0.12 * sd, 0.1, 0.02)], r, last.skin, { cols: 3 });
    sweep(sink, [at(0, 0, 0), at(0.3 * sd, 0.55, 0.03), at(0.55 * sd, 1.15, -0.03)], r, last.skin, { cols: 3, caps: true });
  }
}

// ---- the shoe -------------------------------------------------------------------

export type Toe = 'round' | 'cap' | 'point' | 'curl';

export interface BootSpec {
  /** Gap between the foot and the upper. */
  off: number;
  /** Shaft height above the ankle joint (reference metres). */
  top: number;
  /** Extra shaft height by angle around the leg (V-cuts, zigzags). */
  topFn?: (theta: number) => number;
  /** Shaft gap from the leg; k runs from the top (0) down to the foot (1). */
  shaftOff?: number | ((k: number, theta: number) => number);
  /** The shaft narrows to this gap around the ankle bone, below any trouser hem. */
  fit?: number;
  /** How far the front of the shaft sweeps forward into the vamp. */
  throat?: number;
  /** Sole thickness under the ball of the foot. */
  sole: number;
  /** How far the sole sticks out past the upper. */
  margin: number;
  /** Heel height: the welt line climbs from the ball to the heel, which stands on a block. */
  heel?: number;
  /** A notch cut out of a thick sole under the arch. */
  arch?: number;
  /** Tread depth: the sole floats this far up and lugs reach the floor. */
  lift?: number;
  /** Sole edge: smaller is squarer. */
  crisp?: number;
  toe: Toe;
}

/** Boot legs sit just outside trouser hems so slim trousers tuck in cleanly. */
export const SHAFT = LAYER.boot + 0.006;

/** Reshape the front of a shoe. Works on finished positions, so uppers and soles agree. */
export function toeWarp(c: Ctx, sgn: number, kind: Toe): (p: Vector3) => void {
  const foot = c.t.footL;
  const cx = c.d.hipX * sgn;
  const z0 = c.d.toesZ * 0.6;
  const z1 = foot.s1;
  const len = foot.length;
  return (p) => {
    if (kind === 'round') return;
    const f = smoothstep(z0, z1, p.z);
    if (kind === 'cap') {
      // a roomy toe box
      p.x = cx + (p.x - cx) * (1 + 0.05 * f);
      p.y *= 1 + 0.13 * f;
    } else if (kind === 'point') {
      p.x = cx + (p.x - cx) * (1 - 0.5 * f);
      p.z += 0.14 * len * f * f;
      p.y *= 1 - 0.12 * f;
    } else {
      // curl: stretch the tip forward, then roll it up and back
      const g = clamp((p.z - z0) / (z1 - z0), 0, 1);
      p.x = cx + (p.x - cx) * (1 - 0.55 * g);
      const a = g * g * 150 * DEG;
      const reach = 0.17 * len * g;
      p.z += reach * Math.cos(a * 0.75) - 0.02 * len * g * g * g;
      p.y = p.y * (1 - 0.35 * g) + 0.2 * len * (1 - Math.cos(a)) * 0.5 + 0.1 * len * g * g * g;
    }
  };
}

export const sideBone = (side: Side, n: string) => ((side === 'L' ? 'Left' : 'Right') + n) as BoneName;

/** Everything about one shoe that its pieces share. */
export interface Shoe {
  c: Ctx;
  side: Side;
  sgn: number;
  s: BootSpec;
  foot: Tube;
  leg: Tube;
  /** Foot size relative to the reference foot. */
  ft: number;
  warp: (p: Vector3) => void;
  /** t on the foot tube of a z measured on the reference foot. */
  fz: (z: number) => number;
  /** Angle on either tube from the outer side (0) over the top or front (90°) to the inner side. */
  ang: (a: number) => number;
  zc: number;
  grow: number;
  /** Where the heel block ends. */
  breast: number;
  ball: number;
  /** t on the leg of the top of the shaft. */
  top: number;
  footBone: BoneName;
  legBone: BoneName;
}

export function shoe(c: Ctx, side: Side, sgn: number, s: BootSpec): Shoe {
  const foot = c.tube('foot', side);
  const leg = c.tube('leg', side);
  const ft = c.d.toesZ / 0.11;
  const zc = (foot.s0 + foot.s1) / 2;
  const grow = 1 + (2 * (s.margin + s.off)) / foot.length;
  return {
    c,
    side,
    sgn,
    s,
    foot,
    leg,
    ft,
    warp: toeWarp(c, sgn, s.toe),
    fz: (z) => foot.tOf(z * ft),
    ang: (a) => (sgn > 0 ? a : Math.PI - a),
    zc,
    grow,
    breast: zc + (0.03375 * ft - zc) * grow,
    ball: c.d.toesZ * 0.94,
    top: leg.m('ankle', -s.top),
    footBone: sideBone(side, 'Foot'),
    legBone: sideBone(side, 'LowerLeg'),
  };
}

/** Height of the welt line (the top of the sole) at a point along the foot. */
export function soleTop(sh: Shoe, z: number): number {
  const s = sh.s;
  return s.sole + (s.heel ? s.heel * (1 - smoothstep(sh.breast - 0.012 * sh.ft, sh.ball, z)) : 0);
}

/** Underside of the sole: on the floor under the heel and the ball, clear of it under the arch. */
export function soleBottom(sh: Shoe, z: number): number {
  const s = sh.s;
  const top = soleTop(sh, z);
  const front = smoothstep(sh.breast - 0.0025, sh.breast + 0.0025, z);
  const notch = (s.arch ?? 0) * (1 - smoothstep(sh.ball - 0.042 * sh.ft, sh.ball - 0.014 * sh.ft, z));
  return Math.min(top - 0.004, Math.max(s.lift ?? 0, front * Math.max(top - s.sole, notch)));
}

/** A point on the upper (the shell of the foot), `extra` metres proud of it. */
export function onUpper(sh: Shoe, t: number, theta: number, extra: number, out: Vector3, nrm?: Vector3): Vector3 {
  sh.foot.surf(t, theta, out, _n);
  out.addScaledVector(_n, sh.s.off + extra);
  const floor = soleTop(sh, out.z) * 0.6;
  if (out.y < floor) out.y = floor;
  sh.warp(out);
  if (nrm) nrm.copy(_n);
  return out;
}

/** All of a foot shell that can show above the sole; its columns line up with a full turn of 16. */
export const UNDER: [number, number] = [-45 * DEG, 225 * DEG];
/** Reference z of the last ring before each rounded end of the foot. */
export const HEEL_END = -0.05;
export const TOE_END = 0.185;

/** A shell of the foot that sits down into the sole: the upper, or with a range a panel sewn onto it. */
export function shell(sh: Shoe, channel: string, extra: number, o: Partial<LoftOpts>): void {
  sh.c.loft(channel, sh.foot, {
    offset: sh.s.off + extra,
    rows: 24,
    cols: 16,
    ...o,
    warp: (p) => {
      const floor = soleTop(sh, p.z) * 0.6;
      if (p.y < floor) p.y = floor;
      sh.warp(p);
    },
  });
}

/** The shoe upper. Between the rounded ends its underside is buried in the sole, so it is left out. */
export function upper(sh: Shoe, channel: string, rows = 24, whole = false): void {
  if (whole) return shell(sh, channel, 0, { from: 0, to: 1, rows });
  shell(sh, channel, 0, { from: 0, to: sh.fz(HEEL_END), rows });
  shell(sh, channel, 0, { from: sh.fz(HEEL_END), to: sh.fz(TOE_END), rows, theta: UNDER, cols: 12 });
  shell(sh, channel, 0, { from: sh.fz(TOE_END), to: 1, rows });
}

/** A slab under the foot following its outline. `layer` picks part of its thickness (outsole, footbed). */
export function sole(sh: Shoe, channel: string, layer: [number, number] = [0, 1]): void {
  const { foot, s } = sh;
  const ring = makeRing();
  const e = s.crisp ?? 0.34;
  const w0 = 0.015 * sh.ft;
  const whole = layer[0] <= 0 && layer[1] >= 1;
  // a curled toe needs rows enough to follow the roll, or the upper shows through the sole
  const cut = s.toe === 'curl' ? foot.tOf(sh.c.d.toesZ * 0.75) : 1;
  for (const [from, to, rows] of cut < 1 ? [[0, cut, 20], [cut, 1, 64]] : [[0, 1, 22]]) sh.c.loft(channel, foot, {
    from,
    to,
    rows,
    cols: 14,
    warp: (p, _k, theta, t) => {
      foot.ring(t, ring);
      const end = Math.sqrt(Math.max(0, Math.sin(Math.PI * clamp(t, 0, 1))));
      const cs = Math.cos(theta);
      const sn = Math.sin(theta);
      const w = (cs >= 0 ? ring.r[0] : ring.r[1]) + (s.off + s.margin) * end;
      let z = sh.zc + (ring.s - sh.zc) * sh.grow;
      // gather the rows either side of the heel breast so it stands nearly upright
      const d = z - sh.breast;
      if ((s.heel || s.arch) && Math.abs(d) < w0) z = sh.breast + d * Math.pow(Math.abs(d) / w0, 1.5);
      const top = soleTop(sh, z);
      const bot = soleBottom(sh, z);
      const y0 = lerp(bot, top, layer[0]);
      const y1 = lerp(bot, top, layer[1]);
      const mid = (y0 + y1) / 2;
      p.x = ring.c.x + w * spow(cs, e);
      p.y = mid + (y1 - mid) * spow(sn, e) * (whole ? end : Math.min(1, end * 3));
      p.z = z;
      sh.warp(p);
    },
  });
}

export interface RimPt {
  p: Vector3;
  t: number;
  /** z before the toe was reshaped. */
  z: number;
  tan: Vector3;
  nrm: Vector3;
}

/** Evenly spaced points round the edge of the sole: from the heel up the +x side, round the toe and back. */
export function rim(sh: Shoe, n: number, out: number, height: (z: number) => number): RimPt[] {
  const { foot, s } = sh;
  const ring = makeRing();
  const M = 72;
  const raw: { x: number; z: number; t: number }[] = [];
  for (let i = 0; i < M; i++) {
    const u = i / M;
    const left = u < 0.5;
    const v = left ? u * 2 : 2 - u * 2;
    const t = 0.5 - 0.5 * Math.cos(Math.PI * v);
    foot.ring(t, ring);
    const w = (left ? ring.r[0] : ring.r[1]) + (s.off + s.margin) * Math.sqrt(Math.max(0, Math.sin(Math.PI * t)));
    raw.push({ x: ring.c.x + (left ? w : -w), z: sh.zc + (ring.s - sh.zc) * sh.grow, t });
  }
  const acc = [0];
  for (let i = 0; i < M; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % M];
    acc.push(acc[i] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const total = acc[M];
  const cx = sh.c.d.hipX * sh.sgn;
  const pts: RimPt[] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const want = (i / n) * total;
    while (j < M - 1 && acc[j + 1] < want) j++;
    const f = (want - acc[j]) / Math.max(1e-9, acc[j + 1] - acc[j]);
    const a = raw[j];
    const b = raw[(j + 1) % M];
    // the two halves meet at the tips, so t never wraps
    pts.push({ p: new Vector3(lerp(a.x, b.x, f), 0, lerp(a.z, b.z, f)), t: lerp(a.t, j === M - 1 ? 0 : b.t, f), z: 0, tan: new Vector3(), nrm: new Vector3() });
  }
  for (let i = 0; i < n; i++) {
    const q = pts[i];
    q.tan.copy(pts[(i + 1) % n].p).sub(pts[(i + n - 1) % n].p).normalize();
    q.nrm.set(q.tan.z, 0, -q.tan.x);
    if (q.nrm.x * (q.p.x - cx) + q.nrm.z * (q.p.z - sh.zc) < 0) q.nrm.negate();
  }
  for (const q of pts) {
    q.p.addScaledVector(q.nrm, out);
    q.z = q.p.z;
    q.p.y = height(q.z);
    sh.warp(q.p);
  }
  return pts;
}

/** The part of the rim behind a z, in one run round the back of the heel. */
export function heelPath(sh: Shoe, n: number, out: number, height: (z: number) => number, zMax: number): RimPt[] {
  const all = rim(sh, n, out, height);
  const left: RimPt[] = [];
  const right: RimPt[] = [];
  all.forEach((q, i) => {
    if (q.z < zMax) (i < n / 2 ? left : right).push(q);
  });
  return [...right, ...left];
}

/** A cord running right round the sole: the welt, a foxing stripe, a line of stitching. */
export function rimLine(sh: Shoe, channel: string, out: number, height: (z: number) => number, radius: number, n = 30): void {
  const pts = rim(sh, n, out, height);
  sweep(sh.c.m(channel), pts.map((q) => q.p), radius, byIndex(pts.map((q) => skinAt(sh.foot, q.t)), true), { closed: true, cols: 4 });
}

/** The welt: a stitched strip where the upper meets the sole. */
export function welt(sh: Shoe, channel: string, radius = 0.003): void {
  rimLine(sh, channel, -sh.s.margin * 0.45, (z) => soleTop(sh, z) + 0.001, radius);
}

/** The lifts of a stacked heel: lines round the back of the heel block. */
export function heelLines(sh: Shoe, channel: string, fracs: number[], radius = 0.0011): void {
  for (const f of fracs) {
    const path = heelPath(sh, 40, 0.0004, (z) => lerp(soleBottom(sh, z), soleTop(sh, z), f), sh.breast - 0.004);
    if (path.length >= 3) sweep(sh.c.m(channel), path.map((q) => q.p), radius, sh.c.rigid(sh.footBone), { cols: 3 });
  }
}

/** Tread blocks standing out of the sole wall; by default from the floor up to half its height. */
export function lugs(sh: Shoe, channel: string, n: number, o: { len: number; depth: number; from?: number; to?: number; zone?: (z: number) => boolean }): void {
  for (const q of rim(sh, n, o.depth * 0.15, () => 0)) {
    if (o.zone && !o.zone(q.z)) continue;
    const top = soleTop(sh, q.z);
    // lugs stand on the floor, so they have no place under the arch
    if (o.from === undefined && soleBottom(sh, q.z) > (sh.s.lift ?? 0) + 0.001) continue;
    const y0 = (o.from ?? 0) * top;
    const y1 = (o.to ?? 0.5) * top;
    const m = new Matrix4().makeBasis(q.tan, Y, q.nrm).setPosition(q.p.x, (y0 + y1) / 2, q.p.z);
    box(sh.c.m(channel), m, [o.len, y1 - y0, o.depth], skinAt(sh.foot, q.t));
  }
}

/** Bars of tread under the heel and the ball of a floating sole. */
export function treadBars(sh: Shoe, channel: string): void {
  const lift = sh.s.lift ?? 0;
  if (!lift) return;
  const ring = makeRing();
  const zs = [-0.046, -0.022, 0.002, 0.076, 0.1, 0.124, 0.148, 0.172];
  zs.forEach((zr, i) => {
    const t = sh.fz(zr);
    sh.foot.ring(t, ring);
    const z = sh.zc + (ring.s - sh.zc) * sh.grow;
    const w = (ring.r[0] + ring.r[1]) / 2 + sh.s.off;
    _p.set(ring.c.x, 0, z);
    sh.warp(_p);
    const m = new Matrix4().makeRotationY((i % 2 ? 1 : -1) * 0.22 * sh.sgn).setPosition(_p.x, (lift + 0.002) / 2, _p.z);
    box(sh.c.m(channel), m, [w * 1.7, lift + 0.002, 0.009 * sh.ft], skinAt(sh.foot, t));
  });
}

/** t on the leg of the shaft's top edge at an angle. */
export const topAt = (sh: Shoe, theta: number) => sh.leg.m('ankle', -sh.s.top - (sh.s.topFn ? sh.s.topFn(theta) : 0));

/** The shaft's gap from the leg: its own taper, pulled in around the ankle bone. */
export function shaftGap(sh: Shoe, theta: number, t: number): number {
  const off = sh.s.shaftOff ?? SHAFT;
  const g = typeof off === 'function' ? off(clamp((t - sh.top) / (1 - sh.top), 0, 1), theta) : off;
  const fit = sh.s.fit ?? LAYER.boot - 0.002;
  if (g <= fit) return g;
  const ankle = sh.leg.sOf(sh.leg.m('ankle'));
  return lerp(g, fit, smoothstep(ankle - 0.04, ankle, sh.leg.sOf(t)));
}

/** The front of the shaft sweeps forward over the instep instead of meeting it at a right angle. */
export function throat(sh: Shoe, p: Vector3, theta: number): void {
  const th = sh.s.throat;
  if (!th) return;
  const w = clamp((sh.c.d.ankleY + 0.068 - p.y) / 0.068, 0, 1.5);
  p.z += th * clamp(sh.ft, 0.7, 1.25) * w * w * near(theta, FRONT, 1.5);
}

/** A point on the shaft, `extra` metres proud of it. */
export function onShaft(sh: Shoe, t: number, theta: number, extra: number, out: Vector3, nrm?: Vector3): Vector3 {
  sh.leg.surf(t, theta, out, _n);
  out.addScaledVector(_n, shaftGap(sh, theta, t) + extra);
  throat(sh, out, theta);
  if (nrm) nrm.copy(_n);
  return out;
}

/** The boot leg, from its top edge down into the shoe; or with a range, a panel or band on it. */
export function shaft(sh: Shoe, channel: string, extra: number | ((k: number, theta: number, t: number) => number) = 0, o: Partial<LoftOpts> = {}): void {
  const { leg, s } = sh;
  const fn = s.topFn;
  const dense = leg.m('ankle', -0.055);
  const ex = typeof extra === 'function' ? extra : () => extra;
  sh.c.loft(channel, leg, {
    from: fn ? (th) => topAt(sh, th) : sh.top,
    to: 1,
    lipStart: 0.006,
    rows: fn ? Math.round(9 + s.top * 34) : (t) => (t > dense ? 64 : 26),
    ...o,
    offset: (k, th, t) => shaftGap(sh, th, t) + ex(k, th, t),
    warp: (p, _k, th) => throat(sh, p, th),
  });
}

/** A raised band round the shaft between two heights above the ankle. */
export function shaftBand(sh: Shoe, channel: string, h0: number, h1: number, base: number, height: number, o: Partial<LoftOpts> = {}): void {
  shaft(sh, channel, (k) => base + height * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))), {
    from: sh.leg.m('ankle', -Math.max(h0, h1)),
    to: sh.leg.m('ankle', -Math.min(h0, h1)),
    steps: 5,
    lipStart: 0,
    rows: undefined,
    ...o,
  });
}

/** A rolled edge round the top of the shaft, following any scallops. */
export function collar(sh: Shoe, channel: string, radius: number, extra = 0, n = 16): void {
  const pts: Vector3[] = [];
  const skins: Skin[] = [];
  for (let i = 0; i < n; i++) {
    const th = (i / n) * TAU;
    const t = topAt(sh, th);
    pts.push(onShaft(sh, t, th, extra, new Vector3()));
    skins.push(skinAt(sh.leg, t));
  }
  sweep(sh.c.m(channel), pts, radius, byIndex(skins, true), { closed: true, cols: 5 });
}

/** A seam or line of stitching drawn across the upper along a path of (t, angle). */
export function seam(sh: Shoe, channel: string, path: (f: number) => [number, number], extra = 0.0004, radius = 0.0012, n = 8): void {
  const pts: Vector3[] = [];
  const skins: Skin[] = [];
  for (let i = 0; i <= n; i++) {
    const [t, th] = path(i / n);
    pts.push(onUpper(sh, t, th, extra, new Vector3()));
    skins.push(skinAt(sh.foot, t));
  }
  sweep(sh.c.m(channel), pts, radius, byIndex(skins), { cols: 3 });
}

/** The same on the shaft: a path of (height above the ankle, angle). */
export function shaftSeam(sh: Shoe, channel: string, path: (f: number) => [number, number], extra = 0.0004, radius = 0.0012, n = 8): void {
  const pts: Vector3[] = [];
  const skins: Skin[] = [];
  for (let i = 0; i <= n; i++) {
    const [h, th] = path(i / n);
    const t = sh.leg.m('ankle', -h);
    pts.push(onShaft(sh, t, th, extra, new Vector3()));
    skins.push(skinAt(sh.leg, t));
  }
  sweep(sh.c.m(channel), pts, radius, byIndex(skins), { cols: 3 });
}

/** Where the front of the shaft lands on the instep: its height above the ankle and its z. */
export function junction(sh: Shoe): { h: number; z: number } {
  const a = new Vector3();
  const b = new Vector3();
  let h = 0.09;
  for (; h > -0.036; h -= 0.004) {
    onShaft(sh, sh.leg.m('ankle', -h), FRONT, 0, a);
    onUpper(sh, sh.foot.tOf(a.z), 90 * DEG, 0, b);
    if (a.y <= b.y + 0.001) break;
  }
  return { h, z: a.z };
}

/** A pair of eyelets either side of the instep. */
export function footRow(sh: Shoe, z: number, halfW: number, extra: number): LaceRow {
  const t = sh.foot.tOf(z);
  const r = sh.foot.ring(t).r[0] + sh.s.off;
  const a = Math.asin(Math.pow(clamp(halfW / r, 0, 0.95), 1.2));
  const row: LaceRow = { a: new Vector3(), b: new Vector3(), m: new Vector3(), n: new Vector3(), skin: skinAt(sh.foot, t) };
  onUpper(sh, t, 90 * DEG - a, extra, row.a);
  onUpper(sh, t, 90 * DEG + a, extra, row.b);
  onUpper(sh, t, 90 * DEG, extra, row.m, row.n);
  return row;
}

/** A pair of eyelets either side of the shin, `h` metres above the ankle. */
export function legRow(sh: Shoe, h: number, halfW: number, extra: number): LaceRow {
  const t = sh.leg.m('ankle', -h);
  const r = sh.leg.ring(t).r[0] + shaftGap(sh, FRONT, t);
  const a = Math.asin(clamp(halfW / r, 0, 0.9));
  const row: LaceRow = { a: new Vector3(), b: new Vector3(), m: new Vector3(), n: new Vector3(), skin: skinAt(sh.leg, t) };
  onShaft(sh, t, FRONT - a, extra, row.a);
  onShaft(sh, t, FRONT + a, extra, row.b);
  onShaft(sh, t, FRONT, extra, row.m);
  // the throat tilts the surface, so take the normal from the surface itself
  const dt = 0.006 / sh.leg.length;
  onShaft(sh, Math.max(0, t - dt), FRONT, extra, _p);
  onShaft(sh, Math.min(1, t + dt), FRONT, extra, _q);
  row.n.crossVectors(X, _p.sub(_q)).normalize();
  return row;
}

/** Eyelet rows from just behind the toe, up the instep and the shin to `hTop` above the ankle. */
export function laceRows(sh: Shoe, zFront: number, hTop: number, halfW: number, pitch: number, extra = 0.0006): LaceRow[] {
  const J = junction(sh);
  const rows: LaceRow[] = [];
  const z0 = J.z + 0.007;
  const nf = zFront > z0 ? Math.max(1, Math.round((zFront - z0) / pitch) + 1) : 0;
  for (let i = 0; i < nf; i++) rows.push(footRow(sh, nf > 1 ? lerp(zFront, z0, i / (nf - 1)) : zFront, halfW, extra));
  const h0 = J.h + 0.014;
  const nl = hTop > h0 ? Math.max(1, Math.round((hTop - h0) / pitch) + 1) : 0;
  for (let i = 0; i < nl; i++) rows.push(legRow(sh, nl > 1 ? lerp(h0, hTop, i / (nl - 1)) : hTop, halfW, extra));
  return rows;
}

/** The tongue: a padded strip under the laces, from behind the toe to above the collar. */
export function tongue(sh: Shoe, channel: string, zFront: number, hTop: number, halfW: number, extra = 0.002, flare = 0.006): void {
  const J = junction(sh);
  const pts: Vector3[] = [];
  const skins: Skin[] = [];
  const z0 = J.z + 0.005;
  const nf = zFront > z0 + 0.008 ? 3 : 1;
  for (let i = 0; i < nf; i++) {
    const t = sh.foot.tOf(nf > 1 ? lerp(zFront, z0, i / (nf - 1)) : Math.max(zFront, z0));
    pts.push(onUpper(sh, t, 90 * DEG, extra, new Vector3()));
    skins.push(skinAt(sh.foot, t));
  }
  // close steps round the curve of the throat, longer ones up the shin
  const h0 = J.h + 0.01;
  const hs: number[] = [];
  for (let h = h0; h < hTop - 0.004; h += h < 0.075 ? 0.014 : 0.05) hs.push(h);
  hs.push(hTop);
  for (const h of hs) {
    const f = (h - h0) / Math.max(1e-6, hTop - h0);
    const t = sh.leg.m('ankle', -h);
    const p = onShaft(sh, t, FRONT, extra, new Vector3());
    // the free end stands a little away from the shin
    p.z += flare * f * f * f;
    pts.push(p);
    skins.push(skinAt(sh.leg, t));
  }
  strap(sh.c.m(channel), pts, byIndex(skins), halfW, 0.002, X);
}

/** A loop of webbing or leather standing above the collar, for pulling the boot on. */
export function pullLoop(sh: Shoe, channel: string, theta: number, halfW = 0.007, rise = 0.016, drop = 0.024): void {
  const t0 = topAt(sh, theta);
  const dt = drop / sh.leg.length;
  const n = new Vector3();
  const p0 = onShaft(sh, t0 + dt, theta, 0.0015, new Vector3());
  const p1 = onShaft(sh, t0, theta, 0.003, new Vector3(), n);
  const p2 = p1.clone().addScaledVector(n, -0.004).add(_m.set(0, rise, 0));
  const p3 = onShaft(sh, t0, theta, -0.01, new Vector3());
  const p4 = onShaft(sh, t0 + dt * 0.8, theta, -0.008, new Vector3());
  const across = new Vector3().crossVectors(Y, n).normalize();
  const path = [p0, p1, p1.clone().lerp(p2, 0.6).addScaledVector(n, 0.002), p2, p3.clone().lerp(p2, 0.5).addScaledVector(n, -0.002), p3, p4];
  strap(sh.c.m(channel), path, skinAt(sh.leg, t0), halfW, 0.0011, across);
}

/** A strap round the shaft with a buckle on the outer side. */
export function buckledStrap(sh: Shoe, strapCh: string, buckleCh: string, h: number, width: number, base = 0.0015, at = 20 * DEG): void {
  shaftBand(sh, strapCh, h - width / 2, h + width / 2, base, 0.0022, { steps: 4 });
  const t = sh.leg.m('ankle', -h);
  const nrm = new Vector3();
  const pos = onShaft(sh, t, sh.ang(at), base + 0.0036, new Vector3(), nrm);
  const along = new Vector3().crossVectors(Y, nrm).normalize();
  const skin = skinAt(sh.leg, t);
  buckle(sh.c.m(buckleCh), pos, nrm, along, 0.009, width * 0.72, skin, 0.0014);
  // the loose end of the strap, through its keeper
  const tip = onShaft(sh, t, sh.ang(at - 38 * DEG), base + 0.0034, new Vector3());
  const mid = onShaft(sh, t, sh.ang(at - 19 * DEG), base + 0.004, new Vector3());
  strap(sh.c.m(strapCh), [pos, mid, tip], skin, width * 0.42, 0.0011, Y);
}

export function bootCovers(c: Ctx, s: BootSpec): Cover[] {
  const from = c.t.legL.m('ankle', -s.top + 0.025);
  return [
    { tube: 'footL', from: 0, to: 1 },
    { tube: 'footR', from: 0, to: 1 },
    { tube: 'legL', from, to: 1 },
    { tube: 'legR', from, to: 1 },
  ];
}

/** A cap sewn over the toes; z is on the reference foot. */
export function toeCap(sh: Shoe, channel: string, z: number, extra = 0.0022, rows = 30): void {
  shell(sh, channel, extra, { from: sh.fz(z), to: sh.fz(TOE_END), theta: UNDER, cols: 12, rows, lipStart: 0.003 });
  shell(sh, channel, extra, { from: sh.fz(TOE_END), to: 1, rows });
}

/** A stiffener sewn round the back of the heel, cut back towards the top. */
export function heelCounter(sh: Shoe, channel: string, zLow: number, zHigh: number, extra = 0.0022): void {
  shell(sh, channel, extra, { from: 0, to: (th) => sh.fz(lerp(zLow, zHigh, smoothstep(0.15, 0.95, Math.sin(th)))), cols: 12, rows: 6, lipEnd: 0.003 });
}

/** Where a ray from a point inside the foot leaves it: for straps that hug bare skin. */
export function footEdge(sh: Shoe, from: Vector3, dir: Vector3, out: Vector3): Vector3 {
  const ring = makeRing();
  const inside = (p: Vector3) => {
    const t = sh.foot.tOf(p.z);
    if (t <= 0 || t >= 1) return false;
    sh.foot.ring(t, ring);
    const dx = (p.x - ring.c.x) / Math.max(1e-6, p.x > ring.c.x ? ring.r[0] : ring.r[1]);
    const dy = (p.y - ring.c.y) / Math.max(1e-6, p.y > ring.c.y ? ring.r[2] : ring.r[3]);
    return Math.pow(Math.abs(dx), ring.e) + Math.pow(Math.abs(dy), ring.e) < 1;
  };
  let lo = 0;
  let hi = 0.12;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (inside(out.copy(from).addScaledVector(dir, mid))) lo = mid;
    else hi = mid;
  }
  return out.copy(from).addScaledVector(dir, lo);
}

// ---------------------------------------------------------------------------

export const SNEAKERS: BootSpec = {
  off: 0.008,
  top: 0.034,
  // the collar dips under the ankle bones and rises to a tab at the heel
  topFn: (th) => 0.014 * near(th, BACK, 1.1) - 0.01 * Math.abs(Math.cos(th)),
  shaftOff: (k) => 0.012 + 0.003 * (1 - k),
  throat: 0.016,
  sole: 0.024,
  margin: 0.0045,
  toe: 'cap',
  crisp: 0.3,
};
registerPart({
  id: 'sneakers',
  slot: 'boots',
  ...filed('modern scifi'),
  label: 'Sneakers',
  channels: {
    main: { label: 'Canvas', color: '#d4d0c5' },
    sole: { label: 'Sole', color: '#e3dfd3', kind: 'rubber' },
    accent: { label: 'Toe cap, heel & stripe', color: '#7d3a33', kind: 'rubber' },
    laces: { label: 'Laces', color: '#e9e5db' },
    eyelets: { label: 'Eyelets', color: '#a4a7ab', kind: 'metal' },
  },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, SNEAKERS);
      const { ft } = sh;
      upper(sh, 'main');
      sole(sh, 'sole');
      shaft(sh, 'main');
      collar(sh, 'main', 0.0042, 0.0005);
      // vulcanised rubber: toe cap, heel patch, a stripe round the foxing and a ribbed bumper
      toeCap(sh, 'accent', 0.128);
      heelCounter(sh, 'accent', -0.036, -0.058);
      rimLine(sh, 'accent', 0.0005, (z) => soleTop(sh, z) * 0.66, 0.0017);
      lugs(sh, 'sole', 46, { len: 0.0045 * ft, depth: 0.0035, from: 0.12, to: 0.52, zone: (z) => z > 0.135 * ft });
      // quarter panels meet the vamp in a curved seam each side
      for (const a of [1, -1]) seam(sh, 'main', (f) => [sh.fz(lerp(0.03, 0.096, f)), (90 - a * lerp(80, 30, Math.sqrt(f))) * DEG], 0.0003, 0.0013, 7);
      const zFront = 0.112 * ft;
      tongue(sh, 'main', zFront + 0.008 * ft, SNEAKERS.top + 0.012, 0.012, 0.0008, 0.006);
      lacing(c, 'laces', 'eyelets', laceRows(sh, zFront, SNEAKERS.top - 0.016, 0.0155, 0.0125 * ft), { r: 0.0019, lift: 0.0036, bow: 0.02 });
    });
  },
  covers: (c) => bootCovers(c, SNEAKERS),
});

export const ANKLE: BootSpec = { off: 0.008, top: 0.1, sole: 0.009, margin: 0.003, heel: 0.019, toe: 'round', throat: 0.03, shaftOff: (k) => SHAFT + 0.002 * (1 - k), crisp: 0.28 };
registerPart({
  id: 'ankle',
  slot: 'boots',
  ...filed('sail-modern'),
  label: 'Ankle boots',
  channels: {
    main: { label: 'Leather', color: '#4a3424', kind: 'leather' },
    sole: { label: 'Sole & heel', color: '#27201b', kind: 'leather' },
    welt: { label: 'Welt', color: '#6a543a', kind: 'leather' },
    elastic: { label: 'Elastic & loops', color: '#211e1c', kind: 'knit' },
  },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, ANKLE);
      const { leg } = sh;
      upper(sh, 'main');
      sole(sh, 'sole');
      welt(sh, 'welt');
      heelLines(sh, 'welt', [0.3, 0.55], 0.001);
      shaft(sh, 'main');
      collar(sh, 'main', 0.003, 0.0006);
      // elastic gussets either side, rounded at the bottom
      const t0 = sh.top + 0.003 / leg.length;
      const t1 = leg.m('ankle', -0.012);
      const half = 0.5;
      for (const centre of [0, Math.PI]) {
        shaft(sh, 'elastic', 0.0011, { from: t0, to: (th) => lerp(t1, t0, 0.42 * Math.pow(Math.abs(th - centre) / half, 2.4)), theta: [centre - half, centre + half], cols: 8, rows: 7, lipStart: 0 });
        for (const e of [-1, 1]) shaftSeam(sh, 'main', (f) => [lerp(ANKLE.top - 0.004, 0.03, f), centre + e * (half + 0.03) * (1 - 0.35 * f * f * f)], 0.0006, 0.0012, 6);
      }
      // the back seam, and the seam where the vamp meets the quarters
      ridge(c, 'main', leg, sh.top + 0.006 / leg.length, leg.m('ankle', -0.03), BACK, 0.07, (_k, th, t) => shaftGap(sh, th, t), 0.0016, 20);
      for (const a of [1, -1]) seam(sh, 'main', (f) => [sh.fz(lerp(0.012, 0.074, f)), (90 - a * lerp(88, 0, f * f)) * DEG], 0.0003, 0.0013, 8);
      pullLoop(sh, 'elastic', BACK, 0.0075, 0.02, 0.03);
      pullLoop(sh, 'elastic', FRONT, 0.0075, 0.016, 0.026);
    });
  },
  covers: (c) => bootCovers(c, ANKLE),
});

export const tallSpec = (c: Ctx): BootSpec => ({ off: 0.008, top: c.d.legL - 0.075, sole: 0.009, margin: 0.003, heel: 0.021, toe: 'round', throat: 0.03, shaftOff: (k) => SHAFT + 0.003 * (1 - k), crisp: 0.28 });
registerPart({
  id: 'tall',
  slot: 'boots',
  ...filed('medieval-modern wasteland'),
  label: 'Tall boots',
  tags: ['tall'],
  channels: {
    main: { label: 'Leather', color: '#3d2b1f', kind: 'leather' },
    cuff: { label: 'Cuff', color: '#59412e', kind: 'leather' },
    sole: { label: 'Sole & heel', color: '#221b17', kind: 'leather' },
    welt: { label: 'Welt', color: '#5a4630', kind: 'leather' },
    strap: { label: 'Straps', color: '#2a1e16', kind: 'leather' },
    buckle: { label: 'Buckles', color: '#8d8873', kind: 'metal' },
  },
  build(c) {
    const s = tallSpec(c);
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, s);
      const { leg } = sh;
      upper(sh, 'main');
      sole(sh, 'sole');
      welt(sh, 'welt');
      heelLines(sh, 'welt', [0.3, 0.55], 0.001);
      shaft(sh, 'main');
      // turned-down cuff with a stitched edge
      shaft(sh, 'cuff', (k) => 0.005 + 0.006 * Math.sin(Math.PI * Math.min(1, k * 1.2)), { from: leg.m('ankle', -s.top - 0.005), to: leg.m('ankle', -s.top + 0.07), steps: 6, lipStart: 0.007, lipEnd: 0.009, rows: undefined });
      // back seam, a seam across the vamp and the counter at the heel
      ridge(c, 'main', leg, leg.m('ankle', -s.top + 0.07), leg.m('ankle', -0.03), BACK, 0.06, (_k, th, t) => shaftGap(sh, th, t), 0.0016, 22);
      heelCounter(sh, 'main', 0.0, -0.04, 0.0018);
      for (const a of [1, -1]) seam(sh, 'main', (f) => [sh.fz(lerp(0.02, 0.082, f)), (90 - a * lerp(86, 0, f * f)) * DEG], 0.0003, 0.0013, 8);
      buckledStrap(sh, 'strap', 'buckle', 0.062, 0.017);
      buckledStrap(sh, 'strap', 'buckle', s.top - 0.1, 0.017);
      pullLoop(sh, 'strap', BACK, 0.007, 0.012, 0.03);
    });
  },
  covers: (c) => bootCovers(c, tallSpec(c)),
});

export const combatSpec = (c: Ctx): BootSpec => ({
  off: 0.0105,
  top: Math.min(0.185, c.d.legL * 0.48),
  sole: 0.024,
  margin: 0.0065,
  heel: 0.007,
  arch: 0.011,
  lift: 0.004,
  toe: 'cap',
  throat: 0.03,
  shaftOff: (k) => SHAFT + 0.002 + 0.003 * (1 - k),
  crisp: 0.26,
});
registerPart({
  id: 'combat',
  slot: 'boots',
  ...filed('modern scifi wasteland'),
  label: 'Combat boots',
  tags: ['tall'],
  channels: {
    main: { label: 'Leather', color: '#27272a', kind: 'leather' },
    sole: { label: 'Sole', color: '#161617', kind: 'rubber' },
    cap: { label: 'Toe cap & counter', color: '#1d1d20', kind: 'leather' },
    laces: { label: 'Laces', color: '#4a4636' },
    welt: { label: 'Welt', color: '#8a7a4a', kind: 'leather' },
    eyelets: { label: 'Eyelets', color: '#6c6e72', kind: 'metal' },
  },
  build(c) {
    const s = combatSpec(c);
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, s);
      const { leg, ft } = sh;
      upper(sh, 'main', 19);
      sole(sh, 'sole');
      lugs(sh, 'sole', 20, { len: 0.0145 * ft, depth: 0.0055, to: 0.5 });
      treadBars(sh, 'sole');
      welt(sh, 'welt', 0.0027);
      shaft(sh, 'main', 0, { cols: 14 });
      toeCap(sh, 'cap', 0.124, 0.0022, 22);
      heelCounter(sh, 'cap', 0.004, -0.04);
      // padded collar and the backstay down to the counter
      shaftBand(sh, 'main', s.top - 0.03, s.top + 0.004, 0.001, 0.0055, { steps: 4 });
      ridge(c, 'cap', leg, leg.m('ankle', -s.top + 0.032), leg.m('ankle', -0.02), BACK, 0.11, (_k, th, t) => shaftGap(sh, th, t), 0.0018, 14);
      pullLoop(sh, 'cap', BACK, 0.0075, 0.018, 0.03);
      // quarters stitched over the vamp
      for (const a of [1, -1]) seam(sh, 'main', (f) => [sh.fz(lerp(0.016, 0.086, f)), (90 - a * lerp(86, 22, f * f)) * DEG], 0.0003, 0.0014, 6);
      const zFront = 0.108 * ft;
      tongue(sh, 'main', zFront + 0.008 * ft, s.top + 0.012, 0.013, 0.0008, 0.006);
      lacing(c, 'laces', 'eyelets', laceRows(sh, zFront, s.top - 0.014, 0.017, 0.026), { r: 0.002, lift: 0.0038, bow: 0.022 });
    });
  },
  covers: (c) => bootCovers(c, combatSpec(c)),
});

export const cowboySpec = (c: Ctx): BootSpec => ({
  off: 0.008,
  top: Math.min(0.23, c.d.legL * 0.56),
  // scalloped top: high at the sides, dipping front and back
  topFn: (th) => 0.045 * Math.abs(Math.cos(th)) ** 1.5 - 0.02,
  sole: 0.008,
  margin: 0.002,
  heel: 0.03,
  toe: 'point',
  throat: 0.03,
  shaftOff: (k) => SHAFT + 0.012 * (1 - k) * (1 - k),
  crisp: 0.26,
});
registerPart({
  id: 'cowboy',
  slot: 'boots',
  ...filed('steam machine frontier | modern wasteland'),
  label: 'Cowboy boots',
  tags: ['tall'],
  channels: {
    main: { label: 'Leather', color: '#76502f', kind: 'leather' },
    sole: { label: 'Sole & heel', color: '#30211a', kind: 'leather' },
    trim: { label: 'Stitching & piping', color: '#c2ad84' },
    welt: { label: 'Welt', color: '#4b3421', kind: 'leather' },
  },
  build(c) {
    const s = cowboySpec(c);
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, s);
      upper(sh, 'main');
      sole(sh, 'sole');
      welt(sh, 'welt', 0.0026);
      heelLines(sh, 'welt', [0.3, 0.58], 0.001);
      shaft(sh, 'main');
      // piping round the scalloped top and down both side seams, with a pull strap at each
      collar(sh, 'trim', 0.0022, 0.0008, 24);
      for (const th of [0, Math.PI]) {
        shaftSeam(sh, 'trim', (f) => [lerp(s.top + 0.02, 0.035, f), th], 0.0006, 0.0017, 7);
        pullLoop(sh, 'main', th, 0.008, 0.014, 0.034);
      }
      // rows of fancy stitching on the shaft, front and back
      for (const centre of [FRONT, BACK]) {
        for (const lvl of [0.46, 0.64, 0.82]) {
          const wide = lvl < 0.5 ? 0.5 : 0.72;
          shaftSeam(sh, 'trim', (f) => [s.top * (lvl - 0.2 * (1 - 4 * (f - 0.5) * (f - 0.5))), centre + (f - 0.5) * 2 * wide], 0.0005, 0.0011, 8);
        }
      }
      // the vamp: its curved top line and the stitched toe "bug"
      for (const a of [1, -1]) seam(sh, 'trim', (f) => [sh.fz(lerp(0.004, 0.088, f)), (90 - a * lerp(84, 0, f * f)) * DEG], 0.0004, 0.0011, 9);
      for (const zr of [0.118, 0.134]) seam(sh, 'trim', (f) => [sh.fz(zr + 0.016 * Math.sin(Math.PI * f)), lerp(28, 152, f) * DEG], 0.0004, 0.001, 8);
    });
  },
  covers: (c) => bootCovers(c, { ...cowboySpec(c), top: cowboySpec(c).top - 0.03 }),
});

export const SANDALS: BootSpec = { off: 0.0025, top: 0, sole: 0.02, margin: 0.004, toe: 'round', crisp: 0.26 };
registerPart({
  id: 'sandals',
  slot: 'boots',
  ...filed('ancient medieval-modern'),
  label: 'Sandals',
  channels: {
    main: { label: 'Straps', color: '#684930', kind: 'leather' },
    sole: { label: 'Footbed', color: '#a58862', kind: 'leather' },
    outsole: { label: 'Outsole', color: '#2a2522', kind: 'rubber' },
    buckle: { label: 'Buckles', color: '#97907a', kind: 'metal' },
  },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, SANDALS);
      const { foot, leg, ft } = sh;
      const H = SANDALS.sole;
      sole(sh, 'outsole', [0, 0.42]);
      sole(sh, 'sole', [0.42, 1]);
      lugs(sh, 'outsole', 34, { len: 0.007 * ft, depth: 0.003, from: 0, to: 0.3 });
      // stitching round the footbed
      rimLine(sh, 'main', -0.0052, () => H + 0.0002, 0.0011, 30);
      const floor = (p: Vector3) => {
        if (p.y < H * 0.6) p.y = H * 0.6;
      };
      const flat = (k: number) => Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.35);
      const hb = c.rigid(sh.footBone);
      // two straps over the forefoot, each with its buckle on the outer side
      for (const [z0, z1] of [[0.118, 0.142], [0.064, 0.09]] as const) {
        c.loft('main', foot, { from: sh.fz(z0), to: sh.fz(z1), steps: 3, cols: 16, offset: (k) => 0.0012 + 0.0026 * flat(k), warp: floor });
        foot.surf(sh.fz((z0 + z1) / 2), sh.ang(38 * DEG), _p, _n);
        const nrm = _n.clone();
        buckle(c.m('buckle'), _p.clone().addScaledVector(nrm, 0.0055), nrm, new Vector3().crossVectors(Z, nrm).normalize(), 0.0075, 0.0105 * ft, hb, 0.0013);
      }
      // a strap cupping the heel, a riser each side, and the ankle strap with its buckle
      const centre = new Vector3(c.d.hipX * sgn, 0.058, -0.012 * ft);
      const cup: Vector3[] = [];
      for (let i = 0; i <= 10; i++) {
        const a = lerp(-14, 194, i / 10) * DEG;
        const dir = new Vector3(Math.cos(a) * sgn, 0, -Math.sin(a));
        cup.push(footEdge(sh, centre, dir, new Vector3()).addScaledVector(dir, 0.0022));
      }
      strap(c.m('main'), cup, hb, 0.0075, 0.0014, Y);
      const tA = leg.m('ankle', -0.012);
      const lb = skinAt(leg, tA);
      c.loft('main', leg, { from: tA - 0.011 / leg.length, to: tA + 0.011 / leg.length, steps: 3, offset: (k) => 0.0014 + 0.0026 * flat(k) });
      for (const a of [0, 180]) {
        leg.surf(tA, sh.ang(a * DEG), _p, _n);
        const high = _p.clone().addScaledVector(_n, 0.003);
        // up the side of the foot from the footbed, then on to the ankle strap
        const out = new Vector3(a ? -sgn : sgn, 0, 0);
        const path: Vector3[] = [];
        for (const y of [H * 0.8, 0.036, 0.054, 0.07]) path.push(footEdge(sh, _q.set(c.d.hipX * sgn, y, 0.002 * ft), out, new Vector3()).addScaledVector(out, 0.0022));
        for (const q of path) if (Math.abs(q.x - c.d.hipX * sgn) < Math.abs(high.x - c.d.hipX * sgn) && q.y > 0.05) q.x = high.x;
        strap(c.m('main'), [...path, high], byIndex([hb, hb, hb, hb, lb]), 0.0075, 0.0013, Z);
      }
      leg.surf(tA, sh.ang(48 * DEG), _p, _n);
      const nb = _n.clone();
      buckle(c.m('buckle'), _p.clone().addScaledVector(nb, 0.0056), nb, new Vector3().crossVectors(Y, nb).normalize(), 0.008, 0.0095, lb, 0.0013);
    });
  },
});

export const plateSpec = (c: Ctx): BootSpec => ({ off: 0.014, top: c.d.legL - 0.05, sole: 0.012, margin: 0.002, toe: 'point', fit: LAYER.armor - 0.01, throat: 0.02, shaftOff: LAYER.armor - 0.006, crisp: 0.3 });
registerPart({
  id: 'plate',
  slot: 'boots',
  ...filed('medieval renaissance europe'),
  label: 'Plate greaves',
  tags: ['tall'],
  channels: {
    main: { label: 'Plate', color: '#8b9299', kind: 'metal' },
    trim: { label: 'Trim & rivets', color: '#84703f', kind: 'metal' },
    sole: { label: 'Sole', color: '#2a2521', kind: 'leather' },
    strap: { label: 'Straps', color: '#3a2a1e', kind: 'leather' },
  },
  build(c) {
    const s = plateSpec(c);
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, s);
      const { foot, leg } = sh;
      // segmented sabaton: overlapping lames from the instep to the toe
      const lame = (t: number) => 0.0045 * (1 - ((t * 7) % 1)) * smoothstep(0.28, 0.34, t) * (1 - smoothstep(0.9, 1, t));
      const plates = (o: Partial<LoftOpts>) => shell(sh, 'main', 0, { rows: 38, offset: (_k, _th, t) => s.off + lame(t), ...o });
      plates({ from: 0, to: sh.fz(HEEL_END) });
      plates({ from: sh.fz(HEEL_END), to: sh.fz(TOE_END), theta: UNDER, cols: 12 });
      plates({ from: sh.fz(TOE_END), to: 1 });
      sole(sh, 'sole');
      // a rivet at each end of every lame
      for (let i = 2; i < 7; i++) {
        const t = (i + 0.55) / 7;
        for (const a of [16, 164]) {
          const nrm = new Vector3();
          const pos = onUpper(sh, t, a * DEG, 0.0035, new Vector3(), nrm);
          stud(c.m('trim'), pos, nrm, 0.0028, skinAt(foot, t), 0.0016);
        }
      }
      shaft(sh, 'main');
      // two lames over the ankle, then the greave: a ridge down the shin and rolled edges
      shaftBand(sh, 'main', 0.02, 0.058, 0.001, 0.004, { steps: 3 });
      shaftBand(sh, 'main', 0.05, 0.088, 0.002, 0.004, { steps: 3 });
      ridge(c, 'main', leg, leg.m('ankle', -s.top + 0.03), leg.m('ankle', -0.11), FRONT, 0.1, (_k, th, t) => shaftGap(sh, th, t), 0.003, 22);
      shaftBand(sh, 'trim', s.top - 0.02, s.top + 0.004, 0.003, 0.005, { steps: 4 });
      shaftBand(sh, 'trim', 0.084, 0.102, 0.003, 0.004, { steps: 4 });
      // straps buckled round the calf, riveted to the plate at each side
      for (const h of [s.top * 0.36, s.top * 0.72]) {
        shaft(sh, 'strap', (k) => 0.0012 + 0.002 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))), { from: leg.m('ankle', -h - 0.009), to: leg.m('ankle', -h + 0.009), steps: 3, theta: [150 * DEG, 390 * DEG], cols: 10, lipStart: 0, rows: undefined });
        const t = leg.m('ankle', -h);
        const sk = skinAt(leg, t);
        const nrm = new Vector3();
        const pos = onShaft(sh, t, sh.ang(-28 * DEG), 0.0045, new Vector3(), nrm);
        buckle(c.m('trim'), pos, nrm, new Vector3().crossVectors(Y, nrm).normalize(), 0.008, 0.0115, sk, 0.0014);
        for (const a of [22, 158]) {
          const p2 = onShaft(sh, t, sh.ang(a * DEG), 0.001, new Vector3(), nrm);
          stud(c.m('trim'), p2, nrm, 0.0034, sk, 0.002);
        }
      }
      // knee cop: a domed plate over the kneecap with a wing on the outer side
      const kt = leg.m('knee');
      leg.surf(kt, FRONT, _p, _n);
      const sk = skinAt(leg, kt);
      const r = leg.ring(kt).r[2];
      const kn = _n.clone();
      const kp = _p.clone();
      ball(c.m('main'), facing(kp.clone().addScaledVector(kn, -0.012), kn, [r * 1.0 + 0.012, r * 1.05 + 0.018, 0.036]), sk, { rows: 8, cols: 14 });
      stud(c.m('trim'), kp.clone().addScaledVector(kn, 0.022), kn, 0.011, sk, 0.008, 3);
      leg.surf(kt, sh.ang(8 * DEG), _p, _n);
      ball(c.m('main'), facing(_p.clone().addScaledVector(_n, LAYER.armor - 0.014), _n, [0.034, 0.04, 0.012]), sk, { rows: 4, cols: 8 });
      stud(c.m('trim'), _p.clone().addScaledVector(_n, LAYER.armor - 0.002), _n, 0.0045, sk, 0.003, 3);
    });
  },
  covers: (c) => bootCovers(c, plateSpec(c)),
});

export const furSpec = (c: Ctx): BootSpec => ({ off: 0.014, top: Math.min(0.17, c.d.legL * 0.42), sole: 0.02, margin: 0.005, arch: 0.004, toe: 'cap', throat: 0.022, fit: SHAFT + 0.004, shaftOff: (k) => SHAFT + 0.01 - 0.003 * k, crisp: 0.4 });
registerPart({
  id: 'fur',
  slot: 'boots',
  ...filed('prehistoric | medieval renaissance norse steppe'),
  label: 'Fur boots',
  tags: ['tall'],
  channels: {
    main: { label: 'Suede', color: '#94714c', kind: 'felt' },
    fur: { label: 'Fur', color: '#d6cebd', kind: 'fur' },
    sole: { label: 'Sole', color: '#3f342b', kind: 'rubber' },
    laces: { label: 'Cord', color: '#4f3d2d', kind: 'leather' },
  },
  build(c) {
    const s = furSpec(c);
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, s);
      const { leg, ft } = sh;
      upper(sh, 'main');
      sole(sh, 'sole');
      lugs(sh, 'sole', 40, { len: 0.0055 * ft, depth: 0.003, from: 0.08, to: 0.55 });
      rimLine(sh, 'main', -s.margin * 0.5, (z) => soleTop(sh, z) + 0.0012, 0.0024);
      shaft(sh, 'main');
      // moccasin seam round the toe, a back seam and a stitched heel
      seam(sh, 'main', (f) => [sh.fz(0.092 + 0.076 * Math.sin(Math.PI * f)), lerp(8, 172, f) * DEG], 0.0006, 0.002, 12);
      ridge(c, 'main', leg, leg.m('ankle', -s.top + 0.04), leg.m('ankle', -0.02), BACK, 0.07, (_k, th, t) => shaftGap(sh, th, t), 0.002, 18);
      heelCounter(sh, 'main', -0.004, -0.04, 0.002);
      const seed = sgn > 0 ? 0 : 37;
      shaft(sh, 'fur', (k, th) => (0.016 + 0.01 * noise1(th * 5 + seed + k * 3)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))), {
        from: leg.m('ankle', -s.top - 0.026),
        to: leg.m('ankle', -s.top + 0.045),
        steps: 7,
        cols: 22,
        lipStart: 0,
        rows: undefined,
      });
      // a cord wound twice round the ankle, tied at the front with two pom-poms
      const lb = c.rigid(sh.legBone);
      for (const h of [0.058, 0.07]) {
        const pts: Vector3[] = [];
        const skins: Skin[] = [];
        for (let i = 0; i < 14; i++) {
          const th = (i / 14) * TAU;
          const t = leg.m('ankle', -h - 0.004 * Math.sin(th * 2 + h * 90));
          pts.push(onShaft(sh, t, th, 0.0012, new Vector3()));
          skins.push(skinAt(leg, t));
        }
        sweep(c.m('laces'), pts, 0.0022, byIndex(skins, true), { closed: true, cols: 4 });
      }
      const knot = onShaft(sh, leg.m('ankle', -0.064), FRONT, 0.003, new Vector3());
      ball(c.m('laces'), facing(knot, Z, [0.0055, 0.0075, 0.004]), lb, { rows: 3, cols: 6 });
      for (const [dx, dy] of [[0.014, 0.032], [-0.011, 0.05]] as const) {
        const end = knot.clone().add(_m.set(dx * sgn, -dy, 0.012));
        sweep(c.m('laces'), [knot, knot.clone().lerp(end, 0.5).add(_m.set(0, 0.004, 0.008)), end], 0.0018, lb, { cols: 4 });
        ball(c.m('fur'), facing(end, Z, 0.0125), lb, { rows: 5, cols: 8 });
      }
    });
  },
  covers: (c) => bootCovers(c, furSpec(c)),
});

export const ELF: BootSpec = {
  off: 0.009,
  top: 0.07,
  // zigzag cuff
  topFn: (th) => 0.03 * Math.abs((((th / TAU) * 6) % 1) - 0.5) * 2 - 0.012,
  sole: 0.007,
  margin: 0.0015,
  toe: 'curl',
  throat: 0.022,
  fit: SHAFT,
  shaftOff: (k) => SHAFT + 0.016 * (1 - k) * (1 - k),
  crisp: 0.4,
};
registerPart({
  id: 'elf',
  slot: 'boots',
  ...filed('medieval renaissance fantasy'),
  label: 'Elf shoes',
  tags: ['tall'],
  channels: {
    main: { label: 'Felt', color: '#4c6647', kind: 'felt' },
    sole: { label: 'Sole', color: '#40311f', kind: 'leather' },
    bell: { label: 'Bell', color: '#ad9550', kind: 'metal' },
    trim: { label: 'Stitching', color: '#b9ac8a' },
  },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, ELF);
      const { foot } = sh;
      upper(sh, 'main', 30, true);
      sole(sh, 'sole');
      shaft(sh, 'main');
      // blanket-stitched cuff, the centre seam along the toe and a stitched sole
      collar(sh, 'trim', 0.0017, 0.0006, 36);
      seam(sh, 'trim', (f) => [lerp(sh.fz(0.07), 0.985, f), 90 * DEG], 0.0005, 0.0013, 14);
      rimLine(sh, 'trim', -ELF.margin, (z) => soleTop(sh, z) + 0.0012, 0.0013, 34);
      // a bell on the tip of the curl, hung on a loop
      const tip = foot.ring(0.99).c.clone();
      tip.y = Math.max(tip.y, ELF.sole * 0.6);
      sh.warp(tip);
      const tb = c.rigid(sideBone(side, 'Toes'));
      const bell = tip.clone().add(_m.set(0, 0.003, -0.006));
      ball(c.m('bell'), facing(bell, Z, 0.0115), tb, { rows: 6, cols: 9 });
      sweep(c.m('bell'), [bell.clone().add(_m.set(-0.008, -0.004, 0)), bell.clone().add(_m.set(0, -0.0118, 0)), bell.clone().add(_m.set(0.008, -0.004, 0))], 0.0012, tb, { cols: 4, caps: true });
      stud(c.m('bell'), bell.clone().add(_m.set(0, 0.0115, 0)), Y, 0.003, tb, 0.003, 3);
    });
  },
  covers: (c) => bootCovers(c, { ...ELF, top: ELF.top - 0.02 }),
});
