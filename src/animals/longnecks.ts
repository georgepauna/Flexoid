import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, hash, lerp, smoothstep, TAU } from '../core/math';
import { addGrid, sweep } from '../core/builder';
import { box, lathe } from '../core/prims';
import { curve, Kit } from './kit';
import { carried, down, lean, wag } from './clips/quadruped';
import { stride } from './gait';
import { APose, blinks, hold, keys, ramp, ring, wave } from './pose';
import { quadruped, QuadJoints, shaped, Skel, V3, YZ } from './skel';
import { registerWear } from './types';
import type { AnimalClip, ClipContext, Traits, WearDef } from './types';
import { backLine, buckle } from './wear';

/**
 * What the giraffe and the camel have in common: a neck of six or seven bones and how it is laid along a line, legs all
 * knee, the way down onto the ground and up from it, and things to wear that suit a long neck.
 */
export const DEG = Math.PI / 180;
/** Places of the head by its own line: to the side, off the brow, along to the lips; the face points `slope` degrees down as it stands. */
export type HeadFrame = (x: number, y: number, z: number) => V3;
export const headFrame = (j: V3, size: number, slope: number): HeadFrame => {
  const s = Math.sin(slope * DEG), c = Math.cos(slope * DEG);
  return (x, y, z) => [j[0] + x * size, j[1] + (y * c - z * s) * size, j[2] + (y * s + z * c) * size];
};
export interface Build {
  legs: number; trunk: number; neck: number; tail: number; head: number; wide: number;
  /** How steeply the face points down, degrees. */
  slope: number;
  /** In the head's own measures. */
  jaw: V3; eye: V3; ear: V3[]; lips: V3; tongue: V3[];
}
export interface Body {
  h: HeadFrame;
  hs: number;
  slope: number;
  /** The end of the lips, as it stands; and the line of the left ear. */
  lips: V3;
  ear: V3[];
  /** How far ahead of the head's joint they are, along the face and in its own measures. */
  face: number;
  /** How steeply each bone of the neck goes up, degrees, and how long it is. */
  rest: number[];
  long: number[];
  /** The lowest of the trunk at the breast and before the hind legs. */
  breast: number;
  belly: number;
}
const bodies = new WeakMap<Skel, Body>();
export const bodyOf = (s: Skel): Body => bodies.get(s)!;
/** The skeleton: the joints in other proportions, and what sits on the head put there by the line of the face. */
export function longneck(J: QuadJoints, o: Build): Skel {
  const q = shaped(J, o), h = headFrame([0, ...q.head], o.head, o.slope), yz = (p: V3): YZ => [p[1], p[2]], s = quadruped({ ...q, jaw: yz(h(...o.jaw)), eye: h(...o.eye), ear: o.ear.map((p) => h(...p)) });
  o.tongue.forEach((p, i) => s.bone(i ? `Tongue${i + 1}` : 'Tongue', i ? (i > 1 ? `Tongue${i}` : 'Tongue') : 'Jaw', h(...p)));
  const chain = [...s.roles.neck, 'Head'].map((n) => s.at[s.index[n]]), way = chain.slice(1).map((b, i) => b.clone().sub(chain[i]));
  bodies.set(s, { h, hs: o.head, slope: o.slope, lips: h(...o.lips), ear: o.ear.map((p) => h(...p)), face: o.lips[2], rest: way.map((v) => Math.atan2(v.y, v.z) / DEG), long: way.map((v) => v.length()), breast: q.fore.elbow[0], belly: q.hind.knee[0] });
  return s;
}
/** The trunk's underside measured, for lying on it. */
export function measure(k: Kit): void {
  const b = bodyOf(k.skel), low = (z: number, y: number) => k.flesh.hit([0, y, z], [0, -1, 0], 1, true)?.y ?? y - 0.15, el = k.j('LeftForearm'), kn = k.j('LeftShin');
  b.breast = low(el[2] + 0.02, k.j('Chest')[1] - 0.03);
  b.belly = low(kn[2] - 0.02, k.j('Loin')[1] - 0.04);
}

/** What the paint has to know of the body it is on, kept by the traits it was built from: a coat is painted again without being built again. */
const kept = new Map<string, unknown>();
let lastT: Traits | null = null, lastK: unknown;
const keyOf = (id: string, t: Traits) => id + JSON.stringify([t.body, t.options, t.toon]);
export function keep<T>(id: string, t: Traits, v: T): T {
  kept.set(keyOf(id, t), v);
  if (kept.size > 60) kept.delete(kept.keys().next().value!);
  lastT = null;
  return v;
}
export function recall<T>(id: string, t: Traits): T | undefined {
  if (t !== lastT) (lastT = t), (lastK = kept.get(keyOf(id, t)));
  return lastK as T | undefined;
}

// ---- cells over the skin -----------------------------------------------------------------------------------------------------------------------
/** Places on the outside of the body's tubes, about `gap` apart, for patches and curls to grow round. (By the forms and not by the mesh: they stay where they are however fine it is built.) */
export function strewn(k: Kit, gap: (x: number, y: number, z: number, part: string) => number): { p: V3; gap: number }[] {
  const out: { p: V3; gap: number }[] = [];
  for (const q of k.flesh.forms) {
    if (q.n < 2) continue;
    const d = q.d, at = (s: number): number[] => { let i = 0; while (i < q.n - 2 && s > d[(i + 1) * 20 + 12]) i++; const o = i * 20, m = o + 20, t = clamp((s - d[o + 12]) / (d[o + 13] || 1), 0, 1); return Array.from({ length: 12 }, (_, c) => lerp(d[o + c], d[m + c], t)); };
    for (let s = 0, row = 0; s <= q.length; row++) {
      const n = at(s), g = gap(n[0], n[1], n[2], q.part);
      if (g <= 0) { s += 0.02; continue; }
      const step = g * 0.3, m = Math.max(5, Math.ceil((TAU * ((n[9] + (n[10] + n[11]) / 2) / 2)) / step));
      for (let j = 0; j < m; j++) {
        const a = (TAU * (j + 0.5 * (row % 2))) / m, c = Math.cos(a) * n[9], v = Math.sin(a), u = v * (v > 0 ? n[10] : n[11]), p: V3 = [n[0] + n[3] * c + n[6] * u, n[1] + n[4] * c + n[7] * u, n[2] + n[5] * c + n[8] * u], f = k.flesh.at(p[0], p[1], p[2]);
        if (f > -0.014) out.push({ p, gap: gap(p[0], p[1], p[2], q.part) });
      }
      s += step;
    }
  }
  return out;
}
export interface Cell { d: number; edge: number; id: number; x: number; y: number; z: number; gap: number }
/** The skin parted into cells round chosen ones of the places given: the net on a giraffe, the curls of an alpaca. */
export class Net {
  private at: V3[] = [];
  private gap: number[] = [];
  private lo: V3 = [9, 9, 9];
  private n: V3 = [1, 1, 1];
  private side = 0.05;
  private grid: number[][] = [];
  private out: Cell = { d: 0, edge: 0, id: 0, x: 0, y: 0, z: 0, gap: 0 };
  constructor(places: { p: V3; gap: number }[], seed: number, even = 2) {
    this.side = places.reduce((a, q) => Math.max(a, q.gap), 0.03) * 1.05;
    const order = places.map((_, i) => i).filter((i) => places[i].gap > 0).sort((a, b) => hash(a * 1.31 + seed * 7.7) - hash(b * 1.31 + seed * 7.7)), hi: V3 = [-9, -9, -9];
    for (const { p } of places) for (let c = 0; c < 3; c++) (this.lo[c] = Math.min(this.lo[c], p[c] - 0.06)), (hi[c] = Math.max(hi[c], p[c] + 0.06));
    this.n = hi.map((v, c) => Math.max(1, Math.ceil((v - this.lo[c]) / this.side))) as V3;
    this.grid = Array.from({ length: this.n[0] * this.n[1] * this.n[2] }, () => []);
    for (const i of order) { const { p, gap } = places[i]; if (!this.close(p, gap * 0.86)) this.put(p, gap); }
    // (each moved into the middle of its own places: the cells come out of about one size and with straight sides)
    for (let pass = 0; pass < even; pass++) {
      const sum = this.at.map(() => [0, 0, 0, 0]);
      for (const { p, gap } of places) { if (gap <= 0) continue; const i = this.nearest(p[0], p[1], p[2]); if (i >= 0) (sum[i][0] += p[0]), (sum[i][1] += p[1]), (sum[i][2] += p[2]), sum[i][3]++; }
      const at = this.at.map((p, i): V3 => (sum[i][3] ? [0, 1, 2].map((c) => lerp(p[c], sum[i][c] / sum[i][3], 0.8)) as V3 : p)), gaps = this.gap;
      for (const g of this.grid) g.length = 0;
      (this.at = []), (this.gap = []);
      at.forEach((p, i) => this.put(p, gaps[i]));
    }
  }
  get size(): number { return this.at.length; }
  private put(p: V3, gap: number): void {
    const [i, j, k] = [0, 1, 2].map((c) => clamp(Math.floor((p[c] - this.lo[c]) / this.side), 0, this.n[c] - 1));
    this.grid[i + this.n[0] * (j + this.n[1] * k)].push(this.at.length);
    this.at.push(p);
    this.gap.push(gap);
  }
  private round(x: number, y: number, z: number): number[] {
    const [i, j, k] = [Math.floor((x - this.lo[0]) / this.side), Math.floor((y - this.lo[1]) / this.side), Math.floor((z - this.lo[2]) / this.side)];
    const all: number[] = [];
    for (let c = k - 1; c <= k + 1; c++) for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) if (a >= 0 && b >= 0 && c >= 0 && a < this.n[0] && b < this.n[1] && c < this.n[2]) for (const q of this.grid[a + this.n[0] * (b + this.n[1] * c)]) all.push(q);
    return all;
  }
  private close(p: V3, gap: number): boolean {
    for (const i of this.round(...p)) { const q = this.at[i]; if (Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < gap) return true; }
    return false;
  }
  private nearest(x: number, y: number, z: number): number {
    let best = Infinity, at = -1;
    for (const i of this.round(x, y, z)) { const q = this.at[i], d = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2; if (d < best) (best = d), (at = i); }
    return at;
  }
  private near: number[] = [];
  /** The cell a place is in: how far its middle is and the way there, and how far it is to the line between it and the next (units). Overwritten by the next call. */
  on(x: number, y: number, z: number): Cell | null {
    const { near, at, lo, n, side, grid, out } = this, i = Math.floor((x - lo[0]) / side), j = Math.floor((y - lo[1]) / side), k = Math.floor((z - lo[2]) / side);
    near.length = 0;
    let best = Infinity, m = -1;
    for (let c = Math.max(0, k - 1); c <= k + 1 && c < n[2]; c++) for (let b = Math.max(0, j - 1); b <= j + 1 && b < n[1]; b++) for (let a = Math.max(0, i - 1); a <= i + 1 && a < n[0]; a++) for (const e of grid[a + n[0] * (b + n[1] * c)]) {
      const q = at[e], d = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2;
      near.push(e);
      if (d < best) (best = d), (m = e);
    }
    if (m < 0) return null;
    const p = at[m];
    let edge = Infinity;
    for (const e of near) if (e !== m) { const q = at[e], d = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2, l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), v = (d - best) / (2 * l || 1); if (v < edge) edge = v; }
    out.d = Math.sqrt(best); out.edge = edge; out.id = hash(m * 3.7 + 1); out.x = p[0] - x; out.y = p[1] - y; out.z = p[2] - z; out.gap = this.gap[m];
    return out;
  }
}

// ---- legs --------------------------------------------------------------------------------------------------------------------------------------
/**
 * The four legs: `arm` and `thigh` how muscled they are at the top, `thin` how thick the dry part is, `knee` how far its
 * knobs stand out of it, `wool` how much fleece is on them (units), down to `to` (1: the knee and the hock); `high` how far up the shoulder they begin; `pad` draws the foot.
 */
export function legs(k: Kit, o: { arm: number; thigh: number; thin: number; knee: number; wool?: number; to?: number; foot: number; high?: number; pad?: (b: V3, bone: string) => void }): void {
  const f = k.flesh, { arm: w, thigh: g, thin: t, knee: n } = o, wl = o.wool ?? 0, J = (b: string) => k.j('Left' + b), to = o.to ?? 0.7;
  // (built coarse, a leg this thin falls between the cells: there it is thicker, and the cells across it finer)
  const cell = f.cell / k.detail, coarse = k.detail < 0.8, R = (x: number, z: number): [number, number] => (coarse ? [Math.max(x, cell * 0.5), Math.max(z, cell * 0.72)] : [x, z]), W = (v: number) => wl * (1 - smoothstep(to - 0.12, to + 0.1, v));
  if (coarse) for (const x of [J('Paw')[0], J('Toe')[0]]) for (const s of [1, -1]) f.finer('x', x * s - 0.025, x * s + 0.025, 1.6);
  const mid = (a: V3, b: V3, v: number, z = 0): V3 => [lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v) + z];
  f.both(() => {
    const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map(J), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map(J), fo = o.foot;
    f.limb('fore', 0.05, () => {
      f.tube({ part: 'foreleg', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], k: 0.018, keys: [
        { p: [sh[0] * 0.78, sh[1] + (o.high ?? 0.13), sh[2] - 0.55 * (o.high ?? 0.13)], r: [0.036 * w + wl * 0.5, 0.075 * w + wl * 0.5] },
        { p: [sh[0] * 0.98, sh[1] + 0.0, sh[2] - 0.03], r: [0.052 * w + wl, 0.076 * w + wl] },
        { p: [el[0], el[1] + 0.015, el[2] + 0.012], r: [0.042 * w + W(0.1), 0.057 * w + W(0.1)] },
        { p: mid(el, wr, 0.38, 0.006), r: R(0.03 * t + W(0.38), 0.037 * t + W(0.38)) },
        { p: mid(el, wr, 0.8, 0.001), r: R(0.0215 * t + W(0.8), 0.0245 * t + W(0.8)) },
        { p: [wr[0], wr[1] + 0.012, wr[2] + 0.004], r: R(0.0225 * t + 0.0085 * n + W(0.95), 0.025 * t + 0.0085 * n + W(0.95)) },
        { p: [wr[0], wr[1] - 0.016, wr[2] + 0.003], r: R(0.021 * t + 0.0075 * n + W(1.05), 0.0225 * t + 0.0075 * n + W(1.05)) },
        { p: mid(wr, ba, 0.28), r: R(0.0175 * t, 0.0205 * t) },
        { p: mid(wr, ba, 0.66), r: R(0.0165 * t, 0.0195 * t) },
        { p: [ba[0], ba[1] + 0.022, ba[2] - 0.004], r: R((0.0195 * t + 0.0045 * n) * lerp(1, fo, 0.3), (0.022 * t + 0.0045 * n) * lerp(1, fo, 0.3)) },
        { p: [ba[0], ba[1] - 0.012, ba[2] + 0.008], r: R(0.02 * t * lerp(1, fo, 0.7), 0.022 * t * lerp(1, fo, 0.7)) },
        { p: [ba[0], 0.031, ba[2] + 0.018], r: R(0.0215 * t * fo, 0.0235 * t * fo) },
      ] });
      o.pad?.(ba, 'LeftPaw');
    });
    f.limb('hind', 0.055, () => {
      f.tube({ part: 'hindleg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot', 'LeftToe'], k: 0.018, keys: [
        { p: [hp[0] * 0.75, hp[1] + 0.045, hp[2] + 0.005], r: [0.058 * g + wl * 0.5, 0.092 * g + wl * 0.5] },
        { p: mid(hp, kn, 0.45, -0.02), r: [0.058 * g + wl, 0.09 * g + wl] },
        { p: [kn[0], kn[1] + 0.005, kn[2] - 0.028], r: [0.042 * g + W(0.1), 0.06 * g + W(0.1)] },
        { p: mid(kn, ho, 0.45, -0.006), r: R(0.0275 * t + W(0.5), 0.038 * t + W(0.5)) },
        { p: mid(kn, ho, 0.82, 0.003), r: R(0.02 * t + W(0.85), 0.0265 * t + W(0.85)) },
        { p: [ho[0], ho[1] - 0.006, ho[2] + 0.006], r: R(0.0205 * t + 0.005 * n + W(1.02), 0.027 * t + 0.005 * n + W(1.02)) },
        { p: mid(ho, bt, 0.28, 0.003), r: R(0.0175 * t, 0.0215 * t) },
        { p: mid(ho, bt, 0.66), r: R(0.0165 * t, 0.0195 * t) },
        { p: [bt[0], bt[1] + 0.022, bt[2] - 0.004], r: R((0.0195 * t + 0.0045 * n) * lerp(1, fo, 0.3), (0.022 * t + 0.0045 * n) * lerp(1, fo, 0.3)) },
        { p: [bt[0], bt[1] - 0.012, bt[2] + 0.008], r: R(0.02 * t * lerp(1, fo, 0.7), 0.022 * t * lerp(1, fo, 0.7)) },
        { p: [bt[0], 0.031, bt[2] + 0.018], r: R(0.0215 * t * fo, 0.0235 * t * fo) },
      ] });
      // the point of the hock and the tendon up from it
      f.ball({ part: 'hindleg', bone: 'LeftFoot', at: [ho[0], ho[1] + 0.02, ho[2] - 0.02 * t - 0.004], r: [0.0125 * t, 0.032, 0.0135 * t], k: 0.02, turn: [18, 0, 0] });
      o.pad?.(bt, 'LeftToe');
    });
    // the edges of the shoulder and the thigh, and the fold of the flank
    f.crease([[sh[0] + 0.01, sh[1] + 0.22, sh[2] - 0.13], [sh[0] + 0.04, sh[1] + 0.08, sh[2] - 0.125], [el[0] + 0.05, el[1] + 0.05, el[2] - 0.055]], 0.015, 0.0085);
    f.crease([[sh[0] - 0.01, sh[1] + 0.2, sh[2] - 0.01], [sh[0] + 0.03, sh[1] + 0.08, sh[2] + 0.025], [sh[0] + 0.02, sh[1], sh[2] + 0.045]], 0.014, -0.006);
    f.crease([[hp[0] + 0.02, hp[1] + 0.07, hp[2] + 0.115], [hp[0] + 0.05, hp[1] - 0.05, hp[2] + 0.115], [kn[0] + 0.04, kn[1] + 0.01, kn[2] + 0.035]], 0.015, 0.0085);
  });
  f.finer('y', 0, 0.06, 1.35);
}

/** The tongue in the mouth along `pts`, tapered to its tip; `lap` puts it out. */
export function tongue(k: Kit, pts: V3[], r: [number, number]): void {
  const c = curve(pts.map((p) => new Vector3(...p))), line = Array.from({ length: 33 }, (_, i) => c(i / 32));
  sweep(k.sink('tongue'), line, (f) => { const w = Math.sqrt(1 - smoothstep(0.72, 1.12, f)); return [r[0] * (0.5 + 0.5 * w), r[1] * w]; }, k.chain(['Tongue', 'Tongue2', 'Tongue3', 'Tongue4']), { cols: 8, caps: true });
}

// ---- a long neck and where it goes ------------------------------------------------------------------------------------------------------------
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), _a = new Quaternion();
/** The turn of what looks `up` and to its `left` in the world, degrees. */
const facing = (up: number, left: number, tilt = 0): Quaternion => new Quaternion().setFromAxisAngle(Y, left * DEG).multiply(_a.setFromAxisAngle(X, -up * DEG)).multiply(_a.setFromAxisAngle(Z, -tilt * DEG));
const pitchOf = (p: APose, n: string): number => { const q = p.turns.get(n); return q ? (-2 * Math.atan2(q.x, q.w)) / DEG : 0; };
/** Where a bone of the neck points: how steeply up and how far to its left, degrees; and turned about itself. */
export type Way = [number, number, number?];
/**
 * The neck laid along a line, `k` of the way from how it is: for each of its bones where it points, by how far up the
 * neck it is (0 to 1), and last the head, as it is modelled turned up, left and tilted. In the world as the ground has
 * it, or (`own`) in the trunk's space, for one that lies on its side.
 */
export function along(p: APose, k: number, to: (f: number, i: number) => Way, head: Way, own = false): void {
  const neck = p.skel.roles.neck, rest = bodyOf(p.skel).rest, n = neck.length, was = own ? new Quaternion() : facing(p.up, p.left).multiply(new Quaternion().setFromAxisAngle(Z, p.roll * DEG));
  for (const b of [p.skel.names[0], ...p.skel.roles.front]) { const q = p.turns.get(b); if (q) was.multiply(q); }
  const put = (b: string, want: Quaternion) => { const q = p.turns.get(b) ?? new Quaternion(); p.turns.set(b, q.slerp(was.clone().invert().multiply(want), clamp(k, 0, 1))); was.copy(want); };
  neck.forEach((b, i) => { const [up, left, tilt] = to(n > 1 ? i / (n - 1) : 0, i); put(b, facing(up - rest[i], left, tilt)); });
  put(p.skel.roles.head, facing(...head));
}
/** The trunk turned up (or down) before by so many degrees about the hips, which stay where they are over the hind feet. */
export function rear(p: APose, a: ClipContext, deg: number): void {
  const r = p.skel.at[0], h = p.skel.at[p.skel.index.LeftThigh], y = h.y - r.y, z = h.z - r.z, c = Math.cos(deg * DEG), s = Math.sin(deg * DEG);
  p.up += deg;
  p.y += (y - y * c - z * s) / a.L;
  p.z += (z - z * c + y * s) / a.L;
}
/** Where a joint of the trunk is once the pose is on it: [y, z], units (as seen from the side). */
export function placed(p: APose, a: ClipContext, name: string): YZ {
  const r = p.skel.at[0], j = p.skel.at[p.skel.index[name]], y = j.y - r.y, z = j.z - r.z, c = Math.cos(p.up * DEG), s = Math.sin(p.up * DEG);
  return [r.y + p.y * a.L + y * c + z * s, r.z + p.z * a.L + z * c - y * s];
}
export interface Reach {
  /** How high over the ground the lips are to be, leg lengths, and how far the head is turned up from how it is modelled, degrees. */
  over: number;
  pitch: number;
  /** The forehand let down by so many degrees at the least. */
  bow?: number;
  /** How much steeper up the upper end of the neck goes than its root, degrees. */
  curve?: number;
  /** The steepest down it hangs. */
  steep?: number;
  left?: number;
  tilt?: number;
}
/**
 * The lips brought to a height over the ground, `k` of the way: the neck in one curve, and where it is too short the
 * forehand let down as far as it takes. Call it when the trunk is where it will be. Returns the degrees it went down.
 */
export function reach(p: APose, a: ClipContext, k: number, o: Reach): number {
  const b = bodyOf(p.skel), at = (n: string) => p.skel.at[p.skel.index[n]], root = at(p.skel.names[0]), hip = at('LeftThigh'), chest = at('Chest'), n1 = at('Neck1'), hd = at('Head'), n = b.rest.length, bent = pitchOf(p, 'Chest'), curve = o.curve ?? 0, steep = o.steep ?? -88;
  const high = (e: number, d: number): number => {
    const u = p.up - d, sn = Math.sin(u * DEG), cs = Math.cos(u * DEG), s0 = Math.sin(p.up * DEG), c0 = Math.cos(p.up * DEG), dy = hip.y - root.y, dz = hip.z - root.z;
    let y = root.y + p.y * a.L + (dy * c0 + dz * s0) - (dy * cs + dz * sn) + (chest.y - root.y) * cs + (chest.z - root.z) * sn;
    y += (n1.y - chest.y) * Math.cos((u + bent) * DEG) + (n1.z - chest.z) * Math.sin((u + bent) * DEG);
    for (let i = 0; i < n; i++) y += b.long[i] * Math.sin((e + curve * (i / (n - 1) - 0.5)) * DEG);
    return y + (b.lips[1] - hd.y) * Math.cos(o.pitch * DEG) + (b.lips[2] - hd.z) * Math.sin(o.pitch * DEG);
  };
  const goal = o.over * a.L, find = (fn: (v: number) => number, lo: number, hi: number) => { for (let i = 0; i < 18; i++) { const c = (lo + hi) / 2; if (fn(c) > goal) hi = c; else lo = c; } return (lo + hi) / 2; };
  let d = o.bow ?? 0;
  if (high(steep, d) > goal) d = -find((v) => high(steep, -v), -d - 26, -d);
  const e = find((v) => high(v, d), steep, 86);
  if (d) rear(p, a, -d * k);
  along(p, k, (f) => [e + curve * (f - 0.5), (o.left ?? 0) * (0.35 + 0.65 * f)], [o.pitch, o.left ?? 0, o.tilt]);
  return d * k;
}
/** The forelegs spread to where they are straight under shoulders that have come down: `l` and `r` of the way each, one ahead and the other back by `apart`. Between the two a foot is in the air. */
export function straddle(p: APose, a: ClipContext, l: number, r: number, apart = 0.1, much = 1): void {
  const J = (n: string) => p.skel.j('Left' + n), sh = J('UpperArm'), ba = J('Paw'), full = Math.hypot(sh[1] - ba[1], sh[2] - ba[2], sh[0] - ba[0]) * 0.992, [y, z] = placed(p, a, 'LeftUpperArm');
  for (const [id, k, s] of [['FL', l, 1], ['FR', r, -1]] as const) {
    const to = ba[2] + s * apart * a.L, dz = to - z, out = Math.sqrt(Math.max(0, full * full - (y - ba[1]) ** 2 - dz * dz)) + (sh[0] - ba[0]), lift = Math.sin(Math.PI * clamp(k, 0, 1));
    p.shift(id, { out: (Math.max(0, out) * k * much) / a.L, ahead: s * apart * k, up: 0.05 * lift, toe: 10 * k });
  }
}

const way = (y: number, z: number): number => Math.atan2(z, -y) / DEG;
/**
 * Down on its knees, and down altogether: `kl` and `kr` its left and right foreknee on the ground, `h` the hindquarters
 * down as well, with everything on the ground. Worked out from the bones, so the knees meet the ground on every breed.
 * `side` lays the hind legs over to its left; without it they are folded square under it.
 */
export function couch(p: APose, a: ClipContext, kl: number, kr: number, h: number, side = 0, crouch = 0): void {
  const s = p.skel, b = bodyOf(s), J = (n: string) => s.at[s.index[n]], hip = J('LeftThigh'), k = (kl + kr) / 2, sh = J('LeftUpperArm'), el = J('LeftForearm'), wr = J('LeftHand'), ba = J('LeftPaw'), len = (x: Vector3, y: Vector3) => Math.hypot(x.y - y.y, x.z - y.z), up = len(sh, el), fo = len(el, wr), low = 0.03;
  const kneel = Math.max(0, Math.min(b.breast, el.y - fo * 0.97 - low)), front = kneel * k + (b.breast - kneel - 0.006) * h * k, back = (b.belly - 0.012) * Math.max(h, crouch), root = J(s.names[0]), pitch = Math.atan2(back - front, sh.z - hip.z) / DEG;
  p.up += pitch;
  p.y -= (back + ((front - back) * (root.z - hip.z)) / (sh.z - hip.z)) / a.L;
  p.roll += 5 * h * side;
  const [Sy, Sz] = placed(p, a, 'LeftUpperArm'), u = p.up, r0 = way(el.y - sh.y, el.z - sh.z), r1 = way(wr.y - el.y, wr.z - el.z), r2 = way(ba.y - wr.y, ba.z - wr.z);
  ([['FL', kl], ['FR', kr]] as const).forEach(([id, ki], i) => {
    if (ki <= 0) return;
    // two bones from the shoulder to the knee on the ground, the elbow behind; the shank lies back under the forearm
    const wy = low, wz = el.z + p.z * a.L + 0.06 + (sh.z - el.z + 0.05 + 0.03 * i * side) * h, dy = wy - Sy, dz = wz - Sz, d = clamp(Math.hypot(dy, dz), Math.abs(up - fo) + 0.003, up + fo - 0.003), t = way(dy, dz);
    const B = Math.acos(clamp((up * up + d * d - fo * fo) / (2 * up * d), -1, 1)) / DEG, G = Math.acos(clamp((fo * fo + d * d - up * up) / (2 * fo * d), -1, 1)) / DEG, j0 = t - B - r0 - u, j1 = t + G - r1 - j0 - u, j2 = -97 - r2 - j0 - j1 - u;
    p.leg(id, { free: ki, joints: [j0, j1, j2, -24], flat: 1 - ki });
  });
  const c = Math.max(h, crouch);
  if (c > 0) {
    // (the hock as far behind the hip as the shank is longer than the thigh: anywhere nearer the knee would stand up beside the back)
    const l = Math.max(0, smoothstep(0.35, 1, c)), kn = J('LeftShin'), ho = J('LeftFoot'), bt = J('LeftToe'), [Hy, Hz] = placed(p, a, 'LeftThigh'), far = Math.max(0.03, len(kn, ho) - 0.78 * len(hip, kn)), ahead = (Hz - Math.sqrt(Math.max(0, far * far - (Hy - 0.03) ** 2)) + len(ho, bt) - bt.z) / a.L;
    p.leg('HL', { lay: l, ahead: ahead * c, out: lerp(0.1, 0.22, side) * c, up: -0.03 * l, splay: lerp(12, 24, side) * c });
    p.leg('HR', { lay: l, ahead: (ahead + 0.06 * side) * c, out: lerp(0.1, 0.02, side) * c, up: -0.03 * l, splay: lerp(12, 10, side) * c });
  }
}
/** The jaw goes down, over to one side and grinds back across: `at` in rounds, `wide` how far over (degrees). */
export function chew(p: APose, at: number, much = 1, wide = 10): void {
  p.jaw(much * (4.5 + 4.5 * Math.sin(TAU * at)));
  p.turn('Jaw', 0, wide * much * Math.sin(TAU * (at + 0.22)), 0.35 * wide * much * Math.sin(TAU * (at + 0.22)));
  p.head({ tilt: 1.4 * much * Math.sin(TAU * (at + 0.2)) });
}
/** A long neck swings after the body in every step: `nod` degrees up and down `times` a stride and `side` to the sides once, each bone a little later than the one below it. */
export function follow(p: APose, u: number, o: { nod?: number; times?: number; at?: number; side?: number; lag?: number }): void {
  const neck = p.skel.roles.neck, n = neck.length, lag = o.lag ?? 0.12;
  neck.forEach((b, i) => { const f = i / Math.max(1, n - 1), v = u - (lag * f) / (o.times ?? 2); p.turn(b, (-(o.nod ?? 0) / n) * Math.sin(TAU * (o.times ?? 2) * (v - (o.at ?? 0))), ((o.side ?? 0) / n) * Math.sin(TAU * (u - lag * f)), 0); });
}
/** The neck kept as it stands, or `up` from there and round to its `left` in a curve, whatever the trunk under it does. */
export function carry(p: APose, a: ClipContext, k: number, o: { up?: number; curve?: number; left?: number; head?: number; turn?: number; tilt?: number } = {}): void {
  const { rest } = bodyOf(p.skel), up = (o.up ?? 0) + (a.manner.neck ?? 0), l = o.left ?? 0;
  along(p, k, (f, i) => [rest[i] + up + (o.curve ?? 0) * (f - 0.5), l * (0.25 + 0.75 * f)], [(o.head ?? 0) + (a.manner.head ?? 0), l + (o.turn ?? 0), o.tilt]);
}
/** The tongue put out, `k` of the way: `up` curls its end up (degrees), `side` to its left. */
export function lap(p: APose, k: number, up = 0, side = 0, far = 1.5): void {
  if (k <= 0) return;
  p.scales.set('Tongue', [1 + 0.5 * far * k, 1 + far * k, 1 + far * k]);
  p.turn('Tongue', 3 * k);
  // (round the axes of the face, which points down)
  const s = bodyOf(p.skel).slope * DEG, over = new Vector3(0, Math.cos(s), Math.sin(s));
  for (const [b, u, l] of [['Tongue2', 0.42, 0.4], ['Tongue3', 0.33, 0.4], ['Tongue4', 0.25, 0.2]] as const) if (p.skel.has(b)) p.turns.set(b, new Quaternion().setFromAxisAngle(over, side * l * k * DEG).multiply(_a.setFromAxisAngle(X, -up * u * k * DEG)));
}

// ---- how they go about ------------------------------------------------------------------------------------------------------------------------
/** What is different between them in what they all do. */
export interface Ways {
  /** The head at the ground: how far it is turned down (from how it is modelled), how far the forehand bows for it, how much steeper the neck is at its root than at its end, and one forefoot before the other. */
  graze: { pitch: number; bow: number; curve: number; apart: number };
  /** How far the neck swings up and down, degrees: walking, pacing, cantering, galloping; and how far to the sides. */
  nod: [number, number, number, number];
  side: number;
  /** Lying, its hind legs laid over to one side (1), or folded square under it (0). */
  aside: number;
  /** Whatever shakes as it goes: `at` in rounds of one stride, `much` 0 to 1. */
  shake?(p: APose, at: number, much: number): void;
}
const going = (label: string, gait: string, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind: 'move', length: gait, loop: true, fn, ...more });
/** One foot after the other out to where the forelegs are straight again, as the forehand comes down; and back in. */
export function stoop(p: APose, a: ClipContext, w: Ways, k: number, over: number, o: { l?: number; r?: number; left?: number; pitch?: number; tilt?: number } = {}): void {
  const l = o.l ?? k, r = o.r ?? k, d = reach(p, a, k, { over, pitch: o.pitch ?? w.graze.pitch, bow: w.graze.bow, curve: w.graze.curve, left: o.left, tilt: o.tilt });
  straddle(p, a, l, r, w.graze.apart, d > 3 ? 1 : 0);
  p.leg('H', { splay: 4 * k });
}
export function longClips(w: Ways): Record<string, AnimalClip> {
  const step = (p: APose, u: number, n: number, times: number, at: number, side: number) => follow(p, u, { nod: n, times, at, side, lag: 0.14 });
  const turned = (way: 1 | -1): AnimalClip['fn'] => (p, _t, u, a) => {
    carried(p, a);
    stride(p, a.gaits.walk, u, { much: 0.5, turn: way });
    p.spine({ left: 12 * way });
    step(p, u, w.nod[0] * 0.4, 2, 0.08, 0);
    p.skel.roles.neck.forEach((b, i, n) => p.turn(b, 0, (44 * way * (1.4 - (0.8 * i) / n.length)) / n.length));
    p.head({ left: 8 * way }).level(0.8);
    p.tail({ wave: 5, at: u, turns: 0.4 });
  };
  return {
    Idle: { label: 'Stand', kind: 'stand', length: 7, loop: true, fn: (p, t, u, a) => {
      carried(p, a);
      // the weight on one side, a hind foot put up on its tip on the other
      const s = Math.sin(TAU * u) * 0.9, rest = hold(t, 0.8, 1.4, 2.6, 3.2);
      lean(p, s);
      p.leg('HR', { tip: 26 * rest, ahead: 0.05 * rest });
      p.breathe(u * 2);
      follow(p, u, { nod: 3, times: 1, at: 0.1, side: 9, lag: 0.16 });
      p.head({ left: 5 * wave(u - 0.1), up: 3 * hold(t, 4.2, 4.8, 5.6, 6.3), tilt: 3 * wave(u + 0.2) });
      p.ears({ turn: 20 * hold(t, 1.2, 1.35, 1.9, 2.1), back: 14 * hold(t, 4.4, 4.5, 4.6, 4.8) + 14 * hold(t, 4.9, 5, 5.1, 5.3) }, 'L').ears({ back: 18 * hold(t, 3.4, 3.55, 3.7, 3.95) }, 'R');
      wag(p, t, a.manner.wag ?? 6, 3 / 7);
      p.blink(blinks(t, 0.9, 3.1, 3.4, 5.4));
    } },
    Walk: going('Walk', 'walk', (p, _t, u, a) => {
      carried(p, a, 0.15);
      stride(p, a.gaits.walk, u);
      step(p, u, w.nod[0], 2, 0.08, w.side);
      p.level(0.75);
      p.tail({ wave: 6, at: u, turns: 0.4 });
      p.ears({ back: 5 + 5 * wave(u * 2 + 0.1) });
      w.shake?.(p, u * 2 + 0.1, 0.6);
    }),
    Trot: going('Pace', 'trot', (p, _t, u, a) => {
      carried(p, a, 0.4);
      stride(p, a.gaits.trot, u);
      step(p, u, w.nod[1], 2, 0.05, w.side * 1.2);
      p.level(0.8);
      p.tail({ wave: 7, at: u, turns: 0.4, dip: 3 });
      p.ears({ back: 10 + 8 * wave(u * 2 + 0.2) });
      w.shake?.(p, u * 2 + 0.2, 1);
    }),
    Canter: going('Canter', 'canter', (p, _t, u, a) => {
      carried(p, a, 0.7);
      stride(p, a.gaits.canter, u);
      step(p, u, w.nod[2], 1, -0.15, 0);
      p.level(0.85);
      p.tail({ dip: 7, at: u, turns: 0.4 });
      p.ears({ back: 14 + 10 * wave(u + 0.3) });
      w.shake?.(p, u, 1);
    }),
    Run: going('Run', 'gallop', (p, _t, u, a) => {
      carried(p, a, 1);
      stride(p, a.gaits.gallop, u);
      p.neck({ up: -8 });
      step(p, u, w.nod[3], 1, -0.17, 0);
      // (the hind feet land outside the fore ones)
      p.shift('H', { out: 0.08 });
      p.level(0.8);
      p.tail({ dip: 9, at: u, turns: 0.45 });
      p.ears({ back: 26 + 10 * wave(u + 0.3) });
      p.jaw(6 + 3 * wave(u));
      w.shake?.(p, u, 1.2);
    }),
    WalkBack: going('Walk backward', 'walk', (p, _t, u, a) => {
      carried(p, a);
      p.neck({ up: 5 });
      stride(p, { ...a.gaits.walk, bob: { much: 0.01, times: 2, at: 0 } }, 1 - u, { much: 0.55 });
      step(p, 1 - u, w.nod[0] * 0.7, 2, 0.1, w.side);
      p.level(0.8);
      p.ears({ back: 12 });
      p.tail({ wave: 4, at: u });
    }, { speed: -0.55 }),
    TurnLeft: going('Turn on the spot, left', 'walk', turned(1)),
    TurnRight: going('Turn on the spot, right', 'walk', turned(-1)),

    LieDown: { label: 'Lie down', kind: 'rest', length: 3.4, loop: false, into: 'Lie', fn: (p, t, _u, a) => {
      carried(p, a);
      // one knee, the other, and the hindquarters after them; the neck goes against it
      const kl = ramp(t, 0.35, 1), kr = ramp(t, 0.75, 1.4), h = ramp(t, 1.7, 2.8);
      couch(p, a, kl, kr, h, w.aside * h);
      carry(p, a, 1, { up: -16 * hold(t, 0.1, 0.8, 1.2, 1.9) + 9 * hold(t, 1.6, 2.2, 2.5, 3.3), head: -8 * hold(t, 0, 0.5, 1.2, 1.8) });
      p.ears({ back: 14 * hold(t, 0.4, 0.8, 2.6, 3) });
      p.blink(blinks(t, 1.5, 2.9));
      w.shake?.(p, t * 2.4, hold(t, 0.9, 1.1, 2.6, 3.3));
    } },
    Lie: { label: 'Lie', kind: 'rest', length: 6, loop: true, fn: (p, t, u, a) => {
      carried(p, a);
      couch(p, a, 1, 1, 1, w.aside);
      p.breathe(u * 2, 1.1);
      carry(p, a, 1, { up: 3 * wave(u + 0.3), left: 14 * wave(u), turn: 8 * wave(u - 0.08), tilt: 3 * wave(u + 0.2) });
      p.tail({ sweep: 20, wave: 4, at: u });
      p.ears({ turn: 16 * hold(t, 1.4, 1.6, 2.3, 2.6) }, 'R').ears({ back: 16 * hold(t, 3.6, 3.7, 3.8, 4) }, 'L');
      p.blink(blinks(t, 0.7, 2.9, 4.8));
    } },
    GetUp: { label: 'Get up', kind: 'rest', length: 3, loop: false, into: 'Idle', fn: (p, t, _u, a) => {
      carried(p, a);
      // the neck thrown forward lifts the hindquarters, and thrown back the forehand
      const h = 1 - ramp(t, 0.5, 1.3), kr = 1 - ramp(t, 1.4, 2), kl = 1 - ramp(t, 1.75, 2.45);
      couch(p, a, kl, kr, h, w.aside * h);
      carry(p, a, 1, { up: 10 * hold(t, 0, 0.35, 0.4, 0.7) - 24 * hold(t, 0.4, 0.8, 1.1, 1.6) + 8 * hold(t, 1.4, 1.8, 2, 2.8), head: -6 * hold(t, 0.4, 0.8, 1.1, 1.5) });
      p.ears({ back: 18 * hold(t, 0.3, 0.6, 1.8, 2.3) });
      p.blink(blinks(t, 0.3, 2.4));
      w.shake?.(p, t * 2.4, hold(t, 0.5, 0.8, 2.2, 3));
    } },

    EatStart: { label: 'Head down to eat', kind: 'eat', length: 1.8, loop: false, into: 'Eat', fn: (p, t, _u, a) => {
      carried(p, a);
      stoop(p, a, w, ramp(t, 0.1, 1.7), 0.04, { l: ramp(t, 0.2, 0.9), r: ramp(t, 0.8, 1.5) });
    } },
    Eat: { label: 'Eat off the ground', kind: 'eat', length: 5, loop: true, fn: (p, t, u, a) => {
      carried(p, a);
      // it takes hold with its lips, tears, and has a look about with its mouth full
      const up = hold(t, 3, 3.4, 4.1, 4.6);
      stoop(p, a, w, 1, 0.035 + 0.14 * up, { left: 10 * wave(u), pitch: w.graze.pitch + 16 * up, tilt: 5 * wave(u * 2) });
      p.head({ up: (1 - up) * 3 * wave(t * 1.6 + 0.2) });
      p.jaw((1 - up) * (4 + 4 * wave(t * 1.6)));
      chew(p, t * 2, up, 8);
      p.breathe(u * 2, 0.4);
      p.ears({ turn: 18 * hold(t, 1, 1.2, 1.7, 2) }, 'L').ears({ back: 14 * hold(t, 3.4, 3.5, 3.6, 3.8) }, 'R');
      wag(p, t, a.manner.wag ?? 6, 2 / 5);
      p.blink(blinks(t, 0.6, 2.5, 3.6));
    } },
    EatEnd: { label: 'Head up again', kind: 'eat', length: 1.8, loop: false, into: 'Idle', fn: (p, t, _u, a) => {
      carried(p, a);
      stoop(p, a, w, 1 - ramp(t, 0.1, 1.6), 0.035, { l: 1 - ramp(t, 0.9, 1.6), r: 1 - ramp(t, 0.35, 1) });
      chew(p, t * 2, hold(t, 0.3, 0.6, 1.4, 1.8), 8);
    } },
    Drink: { label: 'Drink', kind: 'eat', length: 3, loop: true, fn: (p, t, u, a) => {
      carried(p, a);
      stoop(p, a, w, 1, 0.012 + 0.004 * wave(t * 2), {});
      p.jaw(5 + 4 * wave(t * 2));
      lap(p, 0.3 + 0.3 * wave(t * 2 + 0.2), 0, 0, 0.4);
      // the draught goes up the long neck, gulp by gulp
      p.skel.roles.neck.forEach((b, i, n) => p.turn(b, 1.1 * Math.sin(TAU * (t * 2 - i / n.length))));
      p.breathe(u * 2, 0.4);
      p.ears({ back: 8 + 4 * wave(u) }).ears({ turn: 22 * hold(t, 1.7, 1.85, 2.2, 2.4) }, 'R');
      p.tail({ wave: 4, at: u });
      p.blink(blinks(t, 1.4));
    } },
    Sniff: { label: 'Sniff the ground', kind: 'eat', length: 4, loop: true, fn: (p, t, u, a) => {
      carried(p, a);
      stoop(p, a, w, 1, 0.09 + 0.035 * wave(t / 2), { left: 22 * wave(u), tilt: 5 * wave(u + 0.1), pitch: w.graze.pitch + 8 });
      p.head({ up: 1.6 * wave(t * 4) });
      p.breathe(t * 2, 0.4);
      p.jaw(1.5 + 1.5 * wave(t * 4));
      p.ears({ back: -6 });
      wag(p, t, a.manner.wag ?? 6, 0.5);
      p.blink(blinks(t, 1.8, 3.2));
    } },

    ShakeOff: { label: 'Shake itself', kind: 'feel', length: 2, loop: false, fn: (p, t, _u, a) => {
      carried(p, a);
      // it starts at the lips and runs down all of that neck to the tail
      const f = (d: number) => hold(t, 0.1 + d, 0.35 + d, 0.95 + d, 1.3 + d) * wave(t * 4 - d * 2.4), on = hold(t, 0, 0.25, 1.4, 1.9);
      p.leg('*', { out: 0.07 * on });
      p.y -= 0.03 * on;
      p.neck({ up: -9 * on });
      p.head({ tilt: 24 * f(0), left: 10 * f(0.06), up: -8 * on });
      p.skel.roles.neck.forEach((b, i, n) => { const v = f(0.05 + 0.25 * (1 - i / n.length)); p.turn(b, 0, 13 * v, 5 * v); });
      p.turn('Chest', 0, 0, 5 * f(0.34)).turn('Loin', 0, 0, 5 * f(0.4)).hips(0, 0, 8 * f(0.45));
      p.ears({ out: 34 * Math.abs(f(0.02)), back: 16 * f(0.1) });
      p.tail({ left: 26 * f(0.5), wave: 14 * hold(t, 0.6, 0.8, 1.4, 1.8), at: t * 4 });
      p.jaw(5 * on + 3 * f(0));
      p.blink(hold(t, 0.1, 0.2, 1.2, 1.4));
      w.shake?.(p, t * 4 - 0.9, 1.2 * hold(t, 0.4, 0.6, 1.4, 1.9));
    } },

    Die: { label: 'Fall and lie dead', kind: 'fight', length: 2.8, loop: false, into: 'Dead', marks: { fall: 1.35 }, fn: (p, t, _u, a) => {
      carried(p, a);
      const b = hold(t, 0, 0.5, 0.7, 1.2), k = keys(t, [[0.5, 0], [1.35, 1.02], [1.55, 0.985], [1.75, 1]]);
      p.y -= 0.2 * b;
      p.up -= 9 * b;
      down(p, Math.max(0, k));
      // the neck comes down after the rest of it, like a mast
      const n = keys(t, [[0.7, 0], [1.75, 1], [2.8, 1]]), hop = 7 * Math.max(0, ring(t - 1.75, 1.6, 0.8)) * ramp(t, 1.7, 1.76);
      p.neck({ up: 12 * hold(t, 0, 0.3, 0.5, 1), left: 26 * hold(t, 0.3, 0.8, 0.9, 1.5) });
      flop(p, n, hop);
      p.jaw(5 * ramp(t, 0.1, 0.4) + 3);
      p.ears({ back: 20 * ramp(t, 0.7, 1.2) });
      p.blink(ramp(t, 1.6, 2.1));
    } },
    Dead: { label: 'Lie dead', kind: 'fight', length: 1, loop: true, fn: (p, _t, _u, a) => {
      carried(p, a);
      down(p, 1);
      flop(p, 1, 0);
      p.jaw(8);
      p.ears({ back: 20 });
      p.blink(1);
    } },
  };
}
/** The neck of one that lies on its right side let down onto the ground, `k` of the way; `hop` degrees back up. */
export function flop(p: APose, k: number, hop: number): void {
  const { rest, long } = bodyOf(p.skel), n = rest.length, high = p.skel.at[p.skel.index.Head].distanceTo(p.skel.at[p.skel.index.Neck1]);
  // (it hangs from the middle of the trunk: down over its first half as far as the trunk is thicker than the neck, and flat from there)
  const drop = Math.asin(clamp(0.085 / (long.reduce((x, y) => x + y, 0) * 0.5), 0, 0.5)) / DEG;
  void high;
  along(p, k, (f, i) => [rest[i] * 0.55 + 12, -drop * 1.5 * (1 - smoothstep(0.35, 0.8, f)) + 4 + hop * f], [-6, 5 + hop, 0], true);
}

// ---- what they wear ---------------------------------------------------------------------------------------------------------------------------
export type Skinned = ReturnType<Kit['on']>;
type Way3 = { p: Vector3; n: Vector3 };
const at3 = (x: number, y: number, z: number) => new Vector3(x, y, z), DOWN = at3(0, -1, 0), loop = (n: number, f: (c: number, s: number, a: number) => Vector3): Vector3[] => Array.from({ length: n }, (_, i) => f(Math.cos((i / n) * TAU), Math.sin((i / n) * TAU), i / n));
/** A bunch of yarn under a knot, hanging along `dir`. */
export function tassel(k: Kit, yarn: string, knot: string, p: Vector3, len: number, skin: Skinned, dir = DOWN): void {
  const y = dir.clone().normalize().negate(), x = Math.abs(y.x) > 0.9 ? at3(0, 0, 1) : at3(1, 0, 0), z = new Vector3().crossVectors(x, y).normalize();
  x.crossVectors(y, z);
  const m = new Matrix4().makeBasis(x, y, z).setPosition(p);
  k.bead(knot, p, len * 0.15, skin, { rows: 5, cols: 8 });
  lathe(k.sink(yarn), ([[0.001, 0], [0.12, -0.04], [0.16, -0.12], [0.1, -0.2], [0.17, -0.42], [0.205, -0.9], [0.15, -0.95], [0.001, -0.88]] as [number, number][]).reverse().map(([a, b]) => [a * len, b * len] as [number, number]), m, skin, { cols: 12, warp: (q, a, i) => { if (i < 4) { const w = 1 + 0.16 * Math.sin(a * 6); q.x *= w; q.z *= w; if (i < 3) q.y += len * 0.05 * Math.sin(a * 3 + p.x * 90); } } });
  k.cord(knot, loop(8, (c, d) => p.clone().addScaledVector(y, -len * 0.2).addScaledVector(x, c * len * 0.105).addScaledVector(z, d * len * 0.105)).concat(p.clone().addScaledVector(y, -len * 0.2).addScaledVector(x, len * 0.105)), len * 0.028, skin, { cols: 5 });
}
/** A ball of cut wool. */
export function pompon(k: Kit, yarn: string, p: Vector3, r: number, skin: Skinned): void {
  k.bead(yarn, p, r * 0.8, skin, { rows: 6, cols: 9 });
  for (let i = 0; i < 26; i++) { const y = 1 - (2 * (i + 0.5)) / 26, a = i * 2.4, q = Math.sqrt(1 - y * y), d = at3(Math.cos(a) * q, y, Math.sin(a) * q); k.lock(p.clone().addScaledVector(d, r * 0.45), d, { len: r * (0.62 + 0.2 * hash(i * 3.3)), wide: r * 0.27, thick: 0.8, belly: 0.55, points: 3, skin, sink: yarn }); }
}
/** A round bell with a slit in it, hung by its loop at `p`. */
export function jingle(k: Kit, metal: string, dark: string, p: Vector3, r: number, skin: Skinned): void {
  const c = p.clone().add(at3(0, -r * 1.25, 0));
  k.cord(metal, loop(9, (a, b) => p.clone().add(at3(a * r * 0.3, b * r * 0.32 - r * 0.12, 0))), r * 0.09, skin, { cols: 5 });
  k.bead(metal, c, [r, r * 1.02, r], skin, { rows: 9, cols: 14 });
  sweep(k.sink(metal), loop(16, (a, b) => c.clone().add(at3(a * r * 1.02, 0, b * r * 1.02))), r * 0.1, skin, { closed: true, cols: 5 });
  // (the slit runs under it, with a hole at each end)
  k.cord(dark, [-0.62, -0.3, 0, 0.3, 0.62].map((v) => c.clone().add(at3(Math.sin(v * 1.5) * r * 0.98, -Math.cos(v * 1.5) * r * 0.98, 0))), [r * 0.09, r * 0.05], skin, { cols: 5, up: at3(0, 0, 1) });
  for (const v of [-0.94, 0.94]) k.bead(dark, c.clone().add(at3(Math.sin(v) * r * 0.97, -Math.cos(v) * r * 0.97, 0)), r * 0.16, skin, { rows: 4, cols: 7 });
}
/** Threads hanging in a row along a line, two or three to a knot. */
export function fringe(k: Kit, yarn: string, line: Vector3[], len: number, gap: number, skin: (p: Vector3) => Skinned, out = 0): void {
  const c = curve(line), all = line.slice(1).reduce((a, p, i) => a + p.distanceTo(line[i]), 0), n = Math.max(2, Math.round(all / gap));
  for (let i = 0; i <= n; i++) { const p = c(i / n), t = c(Math.min(1, (i + 0.5) / n)).sub(c(Math.max(0, (i - 0.5) / n))).setY(0).normalize(), o = at3(t.z, 0, -t.x); if (o.dot(p) < 0) o.negate(); k.lock(p, at3(t.x * 0.12 * (hash(i) - 0.5), -1, t.z * 0.12 * (hash(i) - 0.5)).addScaledVector(o, out), { len: len * (0.86 + 0.28 * hash(i * 1.7)), wide: gap * 0.44, thick: 0.55, belly: 0.68, points: 3, flat: t, skin: skin(p), sink: yarn }); }
}
/** A strap of its own through places on the skin. */
export function band(k: Kit, channel: string, pts: Vector3[], wide: number, thick: number, skin: Skinned | ((p: Vector3) => Skinned), up = at3(0, 1, 0)): void {
  const c = curve(pts), n = Math.max(6, pts.length * 3);
  sweep(k.sink(channel), Array.from({ length: n + 1 }, (_, i) => c(i / n)), () => [wide / 2, thick / 2], skin, { cols: 8, caps: true, up });
}
/** The middle of the neck from its root (0) to the head (1), and the way it goes there. */
export function neckLine(k: Kit): (f: number) => { p: Vector3; d: Vector3 } {
  const c = curve([...k.skel.roles.neck, 'Head'].map((b) => at3(...k.j(b))));
  return (f) => ({ p: c(f), d: c(Math.min(1, f + 0.03)).sub(c(Math.max(0, f - 0.03))).normalize() });
}
/** The outline of the neck in many places, to lay things round it: a point `f` along it, `a` round it (0 the back of it, 0.5 the throat), `off` over the skin. */
export function sleeve(k: Kit, from: number, to: number, rows = 18, cols = 28): (f: number, a: number, off: number) => Way3 {
  const at = neckLine(k), R = Array.from({ length: rows + 1 }, (_, i) => { const { p, d } = at(lerp(from, to, i / rows)); return k.ring(p, d, cols, 0, true); });
  return (f, a, off) => {
    const u = clamp((f - from) / (to - from), 0, 1) * rows, i = Math.min(rows - 1, Math.floor(u)), v = (((a % 1) + 1) % 1) * cols, j = Math.floor(v) % cols, j2 = (j + 1) % cols, s = u - i, t = v - Math.floor(v), mix = (q: (r: { p: Vector3; n: Vector3 }) => Vector3) => q(R[i][j]).clone().lerp(q(R[i][j2]), t).lerp(q(R[i + 1][j]).clone().lerp(q(R[i + 1][j2]), t), s), n = mix((r) => r.n).normalize();
    return { p: mix((r) => r.p).addScaledVector(n, off), n };
  };
}
const EDGE: [number, number][] = [[-1, 0], [-1, 0.55], [-0.8, 0.95], [0, 1.1], [0.8, 0.95], [1, 0.55], [1, 0]];
/** A flat thing of some thickness along a way that knows its own outside: `at(u, w)` where it lies at `u` along it and `w` (-1 to 1) across it. */
export function ribbon(k: Kit, channel: (i: number) => string, at: (u: number, w: number) => Way3, n: number, piece: number, thick: number, skin: (p: Vector3) => Skinned): void {
  for (let from = 0, m = 0; from < n; from += piece, m++) {
    const cols = Math.min(piece, n - from) + 1, P = new Float32Array(EDGE.length * cols * 3), H = new Float32Array(P.length), sk: Skinned[] = [];
    for (let j = 0; j < cols; j++) EDGE.forEach(([w, h], i) => { const q = at((from + j) / n, w), p = q.p.clone().addScaledVector(q.n, h * thick), o = (i * cols + j) * 3; P.set([p.x, p.y, p.z], o); H.set([q.n.x, q.n.y, q.n.z], o); sk[i * cols + j] = skin(q.p); });
    addGrid(k.sink(channel(m)), EDGE.length, cols, P, (i, j) => sk[i * cols + j], { hint: H });
  }
}
/** A line that falls from `p`, lying on whatever is under it. */
export function fall(k: Kit, p: Vector3, len: number, n: number, off: number, way = DOWN): Way3[] {
  const out: Way3[] = [], q = p.clone(), m = new Vector3();
  for (let i = 0; i <= n; i++) {
    k.flesh.normal(q.x, q.y, q.z, m);
    if (k.flesh.at(q.x, q.y, q.z) < off) { const o = k.flesh.onto(q.clone()); q.copy(o.p).addScaledVector(o.n, off); }
    out.push({ p: q.clone(), n: m.clone() });
    q.addScaledVector(way, len / n);
  }
  return out;
}
/** Cloth with a hole for the neck: laid from a ring round its root over whatever it meets, and straight down from there. `long` is how far down it comes, by how far round it is (0 behind, 0.5 before). */
export function poncho(k: Kit, f: number, long: (a: number) => number, o: { off: number; thick: number; cloth: string; hem: string; skin: (p: Vector3) => Skinned }): Vector3[][] {
  const at = neckLine(k)(f), cols = 48, rows = 16, ring = k.ring(at.p, at.d, cols, o.off, true), grid = ring.map((r, j) => {
    const L = long(j / cols), step = L / rows, col: Way3[] = [{ p: r.p.clone(), n: r.n.clone() }], q = r.p.clone(), n = new Vector3(), way = at.d.clone().negate().addScaledVector(r.n, 0.9).normalize();
    for (let i = 1; i <= rows; i++) {
      // along the skin as it goes, always a little more downward, and off it where it turns under
      const on = k.flesh.at(q.x, q.y, q.z, undefined, true) < o.off + 0.012;
      if (on) { const m = col[i - 1].n, pull = DOWN.clone().addScaledVector(m, -DOWN.dot(m)); way.addScaledVector(m, -way.dot(m)).normalize().addScaledVector(pull, 0.42 * (1 - Math.max(0, m.y))).normalize(); } else way.addScaledVector(DOWN, 0.5).normalize();
      q.addScaledVector(way, step);
      const s = k.flesh.at(q.x, q.y, q.z, undefined, true);
      k.flesh.normal(q.x, q.y, q.z, n, undefined, true);
      if (s < o.off || (s < o.off + 0.012 && n.y > 0.1)) { const p = k.flesh.onto(q.clone(), true); q.copy(p.p).addScaledVector(p.n, o.off); }
      way.copy(q).sub(col[i - 1].p).normalize();
      if (!on) k.flesh.normal(q.x, q.y, q.z, n, undefined, true);
      const flat = n.clone().addScaledVector(way, -n.dot(way));
      col.push({ p: q.clone(), n: (flat.lengthSq() > 0.02 ? flat : col[i - 1].n.clone()).normalize() });
    }
    return col;
  });
  // (smoothed round, or every column has its own mind)
  const elbow = k.j('LeftForearm')[1];
  for (let pass = 0; pass < 4; pass++) for (let i = 1; i <= rows; i++) { const p = grid.map((c) => c[i].p.clone()); grid.forEach((c, j) => { const m = p[(j + 1) % cols].clone().add(p[(j + cols - 1) % cols]).multiplyScalar(0.5); if (pass < 3) c[i].p.lerp(m, 0.5); /* (over the shoulders, but not round a leg) */ const bare = c[i].p.y < elbow + 0.02, d = k.flesh.at(c[i].p.x, c[i].p.y, c[i].p.z, undefined, bare); if (d < o.off) { const q = k.flesh.onto(c[i].p.clone(), bare); if (!(q.p.distanceTo(c[i].p) < 0.05)) return; c[i].p.copy(q.p).addScaledVector(q.n, o.off); } }); }
  bed(k, grid.flat().map((q) => q.p), 0.035);
  k.press(grid.flat().map((q) => q.p), 0.035);
  const skins = grid.map((c) => c.map((q) => o.skin(q.p.clone().addScaledVector(q.n, -o.off))));
  for (const [lift, sign] of [[o.thick, 1], [0, -1]]) {
    const P = new Float32Array((rows + 1) * cols * 3), H = new Float32Array(P.length);
    grid.forEach((c, j) => c.forEach((q, i) => { const p = q.p.clone().addScaledVector(q.n, lift), m = (i * cols + j) * 3; P.set([p.x, p.y, p.z], m); H.set([q.n.x * sign, q.n.y * sign, q.n.z * sign], m); }));
    addGrid(k.sink(o.cloth), rows + 1, cols, P, (i, j) => skins[j][i], { closed: true, hint: H });
  }
  for (const i of [0, rows]) sweep(k.sink(o.hem), grid.map((c) => c[i].p.clone().addScaledVector(c[i].n, o.thick * 0.5)), o.thick * (i ? 0.9 : 1.6), (_p, u) => skins[Math.round(u * cols) % cols][i], { closed: true, cols: 6 });
  return grid.map((c) => c.map((q) => q.p.clone().addScaledVector(q.n, o.thick)));
}
/** The long bone below the knee and the hock, on all four legs: where a thing goes round it, `f` from its upper end (0) to the fetlock (1). */
export function shanks(k: Kit, fn: (at: (f: number, n: number, off: number) => Way3[], skin: Skinned, s: 1 | -1, fore: boolean) => void, only?: 'fore' | 'hind'): void {
  for (const [a, b, fore] of [['Hand', 'Paw', true], ['Foot', 'Toe', false]] as const) if (!only || (only === 'fore') === fore) k.sides((s, side) => {
    const p = at3(...k.j('Left' + a)), q = at3(...k.j('Left' + b)), d = q.clone().sub(p).normalize();
    p.x *= s; q.x *= s; d.x *= s;
    fn((f, n, off) => k.ring(p.clone().lerp(q, f), d.clone().negate(), n, off, true), k.on(side + a), s as 1 | -1, fore);
  });
}
/** The top of the back at a place along it. */
export const topAt = (k: Kit, z: number): Vector3 => k.flesh.hit([0, k.j('Body')[1] - 0.02, z], [0, 1, 0], 2, true) ?? at3(0, k.j('Body')[1] + 0.1, z);
/** `Kit.ring` for one side of the trunk only, from the top down: `count` of `n` places, or until one lies below `low`. */
function flank(k: Kit, c: Vector3, z: Vector3, s: number, n: number, count: number, off: number, low = -Infinity): Vector3[] {
  const up = at3(0, z.z, -z.y).normalize(), out: Vector3[] = [], m = new Vector3();
  if (up.y < 0) up.negate();
  for (let i = 0; i < count; i++) {
    const a = (i / n) * TAU, d = up.clone().multiplyScalar(Math.cos(a)).setX(s * Math.sin(a)), p = k.flesh.hit(c, d, 1.5, true) ?? c.clone().addScaledVector(d, 0.05);
    if (off) { k.flesh.normal(p.x, p.y, p.z, m, undefined, true); m.addScaledVector(z, -m.dot(z)); if (m.lengthSq() < 0.05 || m.dot(d) < 0.2) m.copy(d); p.addScaledVector(m.normalize(), off); }
    out.push(p);
    if (p.y < low) break;
  }
  return out;
}
/** How far down a side a cloth over the back has to come to end at the height `y`, whatever hump it goes over first. */
export function downTo(k: Kit, line: V3[], y: number | ((f: number) => number)): (f: number, side: 1 | -1) => number {
  const c = curve(line.map((q) => at3(...q)));
  return (f) => {
    const goal = typeof y === 'number' ? y : y(f), ring = flank(k, c(f), c(Math.min(1, f + 0.02)).sub(c(Math.max(0, f - 0.02))).normalize(), 1, 48, 20, 0), widest = ring.reduce((m, q, i) => (q.x > ring[m].x + 1e-5 ? i : m), 0);
    let len = 0;
    for (let i = 1; i <= widest; i++) { const l = ring[i].distanceTo(ring[i - 1]); if (ring[i].y < goal) return Math.max(0.03, len + (l * (ring[i - 1].y - goal)) / (ring[i - 1].y - ring[i].y)); len += l; }
    return Math.max(0.03, len + Math.max(0, ring[widest].y - goal));
  };
}
/** No lock stands that has its root under cloth: its tip would come through, however flat the rest of it lies. */
export function bed(k: Kit, pts: Vector3[], near: number): void {
  if (!k.fur || !pts.length) return;
  const cells = new Map<string, Vector3[]>(), c = (v: number) => Math.floor(v / near), q = new Vector3();
  for (const p of pts) { const n = `${c(p.x)},${c(p.y)},${c(p.z)}`, at = cells.get(n); if (at) at.push(p); else cells.set(n, [p]); }
  const under = (p: Vector3): boolean => { for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const e of cells.get(`${c(p.x) + x},${c(p.y) + y},${c(p.z) + z}`) ?? []) if (e.distanceToSquared(p) < near * near) return true; return false; };
  for (const t of k.tags) {
    const m = t.on === 'lock' && t.at && k.fur.sinks.get(t.sink);
    if (!m || !under(t.at!)) continue;
    // (deep enough that `Kit.press`, coming after it, has nothing left to do here: finding the skin for every point is what takes the time)
    k.flesh.normal(t.at!.x, t.at!.y, t.at!.z, q).multiplyScalar(-0.075).add(t.at!);
    for (let i = t.from; i < t.to; i++) [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]] = [q.x, q.y, q.z];
  }
}
/** `backLine` drawn straight from end to end: cloth is cut in planes across its line, and a line that climbs over a hump would fan them out. */
export const evenLine = (k: Kit, from: number, to: number, n: number): V3[] => straight(backLine(k, from, to, n));
const straight = (l: V3[]): V3[] => l.map(([x, , z]) => [x, lerp(l[0][1], l[l.length - 1][1], (z - l[0][2]) / (l[l.length - 1][2] - l[0][2])), z]);
/** A place on a cloth (`cover`'s points) so far up from its hem. */
export function above(row: Vector3[], s: 1 | -1, up: number): Vector3 {
  const at = (i: number) => row[s > 0 ? i : row.length - 1 - i];
  for (let i = 1, l = 0; i <= row.length >> 1; i++) { const d = at(i).distanceTo(at(i - 1)); if (l + d >= up) return at(i - 1).clone().lerp(at(i), (up - l) / d); l += d; }
  return at(row.length >> 1).clone();
}
/** Said once of an animal as it is built: hair makes way for cloth over its back, and a plain blanket hangs level over a hump instead of drawing its hem up with it. */
export function bedded(k: Kit): void {
  const cover = k.cover.bind(k), press = k.press.bind(k);
  k.cover = (channel, line, o) => {
    const r = o.reach, humps = typeof r === 'number' && (k.opt('humps') ?? 'none') !== 'none', l = humps ? straight(line) : line;
    k.press = (pts, near) => { bed(k, pts, clamp(near, 0.03, 0.06)); press(pts, near); };
    const grid = cover(channel, l, humps ? { ...o, rows: Math.max(20, o.rows ?? 0), reach: downTo(k, l, Math.min(topAt(k, line[0][2]).y, topAt(k, line[line.length - 1][2]).y) - (r as number) * 0.92) } : o);
    k.press = press;
    return grid;
  };
}
/** The outline of the back in the plane at `z`, from its top down one side to the height `y`, `off` over the skin; it hangs straight from its widest place. */
export function side(k: Kit, z: number, s: 1 | -1, y: number, off: number): Vector3[] {
  const ring = flank(k, at3(0, k.j('Body')[1] - 0.03, z), at3(0, 0, 1), s, 48, 21, off, y), out: Vector3[] = [];
  let x = 0;
  for (const p of ring) { if (p.y < y) break; if (Math.abs(p.x) < x) p.x = s * x; x = Math.abs(p.x); out.push(p); }
  out.push(at3(s * x, y, z));
  return out;
}
/** A girth with its buckle at the left. */
export function girth(k: Kit, strap: string, metal: string, z: number, wide: number, thick: number, off: number): void {
  const s = k.strap(strap, [0, k.j('Body')[1] - 0.03, z], [0, 0, 1], { wide, thick, off }), b = s[Math.round(s.length * 0.32)];
  buckle(k, metal, b, wide * 1.15, at3(0, 1, 0), k.trunkAt(b.p));
}

const cloth = (color: string) => ({ kind: 'cloth' as const, color }), knit = (color: string) => ({ kind: 'knit' as const, color }), braid = (color: string) => ({ kind: 'braid' as const, color }), leather = (color: string) => ({ kind: 'leather' as const, color }), metal = (color: string) => ({ kind: 'metal' as const, color }), wood = (color: string) => ({ kind: 'straw' as const, color });
export const LOOKS = { cloth, knit, braid, leather, metal, wood };
const BOTH = ['giraffe', 'camel'];
const THINGS: WearDef[] = [
  {
    id: 'giraffe-scarf', label: 'A very long scarf', about: 'Four metres of knitting, wound round and round, and the fringe still hangs to its knees.', slot: 'neck', for: BOTH,
    channels: { wool: knit('#c23b32'), stripe: knit('#f0dfb8'), fringe: knit('#c23b32') },
    build(k) {
      const len = bodyOf(k.skel).long.reduce((a, b) => a + b, 0), r = k.need('neck').r, wide = Math.min(0.095, r * 1.15), t = 0.0135, from = k.opt('humps') === 'none' ? 0.24 : lerp(0.12, 0.27, clamp(k.b('curve') * (k.opt('humps') ? 1 : 0), 0, 1)), to = 0.86, lie = sleeve(k, 0.02, 0.96, 24), turns = clamp(Math.round(((to - from) * len) / (wide * 1.22)), 2, 8), half = wide / len / 2;
      // (every turn lies on the one below it)
      const n = turns * 26, at = (u: number, w: number): Way3 => { const f = lerp(from, to, u); return lie(f + w * half * 1.12, 0.36 + u * turns, 0.004 + 0.006 * (1 - w)); };
      ribbon(k, (i) => (i % 3 === 2 ? 'stripe' : 'wool'), at, n, 6, t, k.skinAt);
      const under = Array.from({ length: n * 3 }, (_, i) => at(i / (n * 3), 0).p);
      bed(k, under, wide * 0.6);
      k.press(under, wide * 0.62);
      // both ends come out in front and hang
      const end = (u: number, l: number, x: number) => {
        const a = at(u, 0), top = a.p.clone().addScaledVector(a.n, t * 1.4), skin = k.skinAt(a.p), path = fall(k, top, l, 12, t * 1.6, at3(x, -1, 0.05).normalize()), z = a.n.clone().setY(0).normalize(), c = curve(path.map((q) => q.p)), side = new Vector3().crossVectors(at3(0, 1, 0), z).normalize();
        ribbon(k, (i) => (i % 3 === 2 ? 'stripe' : 'wool'), (v, w) => ({ p: c(v).addScaledVector(side, (w * wide) / 2).addScaledVector(z, 0.006 * Math.sin(v * 7 + w)), n: z }), 18, 3, t, () => skin);
        const low = c(1);
        fringe(k, 'fringe', [-1, -0.5, 0, 0.5, 1].map((w) => low.clone().addScaledVector(side, (w * wide) / 2).addScaledVector(z, t * 0.5)), wide * 0.55, wide * 0.17, () => skin);
        k.bead('wool', top, [wide * 0.5, wide * 0.42, t * 2], skin, { rows: 6, cols: 10 });
      };
      const root = at(0.02, 0).p.y, drop = Math.max(0.12, (root - k.j('LeftHand')[1]) * 0.8);
      end(0.14 / turns, drop, 0.05);
      end(0.14 / turns + 0.02, drop * 0.78, -0.12);
    },
  },
  {
    id: 'giraffe-bowtie', label: 'Bow tie', about: 'Tied where a neck ends, which is a long way up.', slot: 'neck', for: BOTH,
    channels: { silk: cloth('#7a2f6b'), dot: cloth('#f3e3c0'), knot: cloth('#642457'), collar: cloth('#f4efe4'), button: metal('#d9b75a') },
    build(k) {
      const line = neckLine(k), free = [0.92, 0.88, 0.84, 0.8, 0.76, 0.72, 0.68].find((f) => { const { p, d } = line(f), q = k.ring(p, d, 8, 0, true); return q[4].p.distanceTo(p) < 1.35 * q[2].p.distanceTo(p) + 0.012; }) ?? 0.66, { p, d } = line(free), s = k.chain([k.skel.roles.neck[k.skel.roles.neck.length - 1], 'Head'])(p), ring = k.strap('collar', p, d, { wide: 0.03, thick: 0.008, off: 0.003, cols: 32, limbs: true, skin: () => s }), q = ring[Math.round(ring.length / 2)], R = Math.max(0.055, k.need('neck').r), y = d.clone(), z = q.n.clone(), x = new Vector3().crossVectors(y, z).normalize(), c = q.p.clone().addScaledVector(z, 0.012), on = (a: number, b: number, e = 0) => c.clone().addScaledVector(x, a * R).addScaledVector(y, b * R).addScaledVector(z, e * R);
      // two lobes, gathered at the knot and bulging, with their folds
      const high = (v: number) => (0.3 + 0.52 * Math.pow(v, 0.75) - 0.12 * Math.pow(v, 6)) * R, deep = (v: number) => (0.17 + 0.16 * Math.sin(Math.PI * Math.min(1, v * 1.02))) * R;
      for (const g of [1, -1]) {
        sweep(k.sink('silk'), Array.from({ length: 11 }, (_, i) => on(g * (0.1 + 1.24 * (i / 10)), 0.02 * Math.sin(i), 0.1 * Math.sin((i / 10) * Math.PI))), (v) => [high(v), deep(v)], s, { cols: 16, caps: true, up: y });
        for (const b of [-0.42, 0.05, 0.46]) k.cord('knot', [0.16, 0.4, 0.68].map((v) => on(g * (0.1 + 1.24 * v), (b * high(v)) / R * (0.6 + 0.5 * v), 0.1 * Math.sin(v * Math.PI) + (deep(v) / R) * Math.sqrt(1 - (b * (0.6 + 0.5 * v)) ** 2) + 0.004)), R * 0.018, s, { cols: 5 });
        for (const [a, b] of [[0.42, 0.2], [0.62, -0.3], [0.86, 0.12], [0.8, 0.52], [1.08, -0.18], [1.1, 0.42], [1.02, -0.58]]) { const v = (a - 0.1) / 1.24, h = (b * R) / high(v); k.lock(on(g * a, b, 0.1 * Math.sin(v * Math.PI) + (deep(v) / R) * Math.sqrt(Math.max(0.05, 1 - h * h)) - 0.03), z, { len: R * 0.05, wide: R * 0.062, thick: 1, belly: 0.7, points: 3, skin: s, sink: 'dot' }); }
        sweep(k.sink('silk'), [0, 0.35, 0.75, 1].map((v) => on(g * (0.12 + 0.34 * v), -0.18 - 0.86 * v, -0.02 + 0.05 * Math.sin(v * 3))), (v) => [R * (0.1 + 0.13 * v), R * 0.035], s, { cols: 8, caps: true, up: x });
      }
      k.bead('knot', on(0, 0, 0.12), [R * 0.24, R * 0.27, R * 0.22], s, { rows: 8, cols: 12, warp: (e) => { const m = Math.max(Math.abs(e.x), Math.abs(e.y)); if (m > 0.4) e.z *= 1.05; } });
      k.bead('button', ring[Math.round(ring.length * 0.04)].p, 0.008, s, { rows: 5, cols: 8 });
    },
  },
  {
    id: 'giraffe-necklaces', label: 'A stack of necklaces', about: 'Coils of brass and rows of beads, one for every year, with coins on the lowest.', slot: 'neck', for: BOTH,
    channels: { metal: metal('#d2a13c'), red: { kind: 'plastic', color: '#b7322b' }, blue: { kind: 'plastic', color: '#2f5f93' }, white: { kind: 'plastic', color: '#f1e8d4' }, cord: leather('#3c2a20') },
    build(k) {
      const len = bodyOf(k.skel).long.reduce((a, b) => a + b, 0), lie = sleeve(k, 0.02, 0.96, 24, 32), t = 0.0095, step = (t * 2.02) / len, circle = (f: number, off: number, n: number) => Array.from({ length: n }, (_, j) => lie(f, j / n, off)), low = lerp(0.14, 0.3, clamp(k.b('curve') * (k.opt('humps') ? 1 : 0), 0, 1));
      const rows = 'mrmbmwmmrmb'.split(''), top = Math.min(0.9, low + 0.3 + step * 8);
      // a stack at the root of the neck, and a short one under the chin
      const stack = (from: number, what: string[]) => what.forEach((w, i) => {
        const f = from + step * (i + 0.5);
        if (f > 0.95) return;
        if (w === 'm') sweep(k.sink('metal'), circle(f, t * 0.8, 40).map((q) => q.p), t, k.skinAt, { closed: true, cols: 8 });
        else { const c = circle(f, t * 0.85, 48), all = c.reduce((a, q, j) => a + q.p.distanceTo(c[(j + 1) % 48].p), 0), n = Math.round(all / (t * 2.15)), way = curve([...c, c[0]].map((q) => q.p)); for (let j = 0; j < n; j++) { const p = way(j / n); k.bead(w === 'r' ? 'red' : w === 'b' ? 'blue' : j % 3 ? 'white' : 'red', p, t * 1.04, k.skinAt(p), { rows: 5, cols: 7 }); } }
      });
      stack(low, rows);
      stack(Math.max(top, low + step * (rows.length + 3)), ['m', 'b', 'm', 'r', 'm']);
      // coins and drops along the front of the lowest
      for (let i = -5; i <= 5; i++) {
        const q = lie(low - step * 0.2, 0.5 + i * 0.045, t * 1.1), s = k.skinAt(q.p), way = fall(k, q.p, 0.03, 2, t * 1.1), p = way[2].p, n = q.n, big = i % 2 ? 0.0145 : 0.019;
        k.cord('cord', way.map((e) => e.p), 0.0024, s, { cols: 5 });
        k.bead('metal', p, big, s, { rows: 6, cols: 12, warp: (e) => { const d = e.dot(n); e.addScaledVector(n, -d * 0.78); } });
        k.bead(i % 2 ? 'red' : 'blue', p.clone().addScaledVector(n, big * 0.18), big * 0.34, s, { rows: 4, cols: 7 });
      }
    },
  },
  {
    id: 'giraffe-warmers', label: 'Leg warmers', about: 'Ribbed and striped, slouching over the hooves: nobody has more leg to keep warm.', slot: 'feet', for: BOTH,
    channels: { wool: knit('#3f7f86'), stripe: knit('#f1c95c'), cuff: knit('#d95f43') },
    build(k) {
      shanks(k, (at, skin) => {
        const rows = 20, cols = 18, rings = Array.from({ length: rows + 1 }, (_, i) => { const f = lerp(0.03, 0.88, i / rows); return at(f, cols, 0.004 + 0.0045 * (0.5 + 0.5 * Math.sin(i * 1.9)) + 0.006 * smoothstep(0.55, 1, i / rows)); });
        for (let b = 0; b < 5; b++) {
          const m = rows / 5 + 1, P = new Float32Array(m * cols * 3), H = new Float32Array(P.length);
          for (let i = 0; i < m; i++) rings[b * 4 + i].forEach((q, j) => { const p = q.p.clone().addScaledVector(q.n, 0.0022 * (j % 2)); P.set([p.x, p.y, p.z], (i * cols + j) * 3); H.set([q.n.x, q.n.y, q.n.z], (i * cols + j) * 3); });
          addGrid(k.sink(b % 2 ? 'stripe' : 'wool'), m, cols, P, () => skin, { closed: true, hint: H });
        }
        for (const [i, r] of [[0, 0.0085], [rows, 0.0095]] as const) for (const e of [-0.35, 0.65]) sweep(k.sink('cuff'), rings[i].map((q) => q.p.clone().add(at3(0, (i ? -1 : 1) * e * r * 1.5, 0))), r, skin, { closed: true, cols: 7 });
      });
    },
  },
  {
    id: 'camel-kneebells', label: 'Bells at the knee', about: 'A plaited band under each foreknee, with brass bells: heard before it is seen.', slot: 'feet', for: BOTH,
    channels: { band: braid('#a5312c'), trim: cloth('#e5c266'), metal: metal('#d5a541'), dark: leather('#33261c'), yarn: knit('#2f6b74') },
    build(k) {
      shanks(k, (at, skin, _s, fore) => {
        const f = fore ? 0.13 : 0.14, ring = at(f, 24, 0.0045), r = ring[0].p.distanceTo(ring[12].p) / 2;
        for (const [d, w, ch] of [[0, 0.0105, 'band'], [-0.012, 0.0035, 'trim'], [0.012, 0.0035, 'trim']] as const) sweep(k.sink(ch), ring.map((q) => q.p.clone().add(at3(0, d, 0))), () => [w, 0.0045], skin, { closed: true, cols: 8 });
        for (let i = 0; i < 7; i++) { const q = ring[Math.round((i / 7) * 24 + 1.5) % 24]; jingle(k, 'metal', 'dark', q.p.clone().addScaledVector(q.n, 0.007).add(at3(0, -0.009, 0)), 0.0088 + 0.12 * Math.max(0, r - 0.03), skin); }
        const out = ring[_s > 0 ? 6 : 18];
        tassel(k, 'yarn', 'trim', out.p.clone().addScaledVector(out.n, 0.011).add(at3(0, 0.002, 0)), 0.058, skin);
      }, 'fore');
    },
  },
  {
    id: 'camel-poncho', label: 'Poncho', about: 'Woven in stripes, a hole for the neck in the middle, its corners over the shoulders.', slot: 'body', for: BOTH,
    channels: { cloth: { kind: 'stripe', color: '#b5432f' }, hem: braid('#f0dcae'), diamond: cloth('#2f6f7a'), dot: cloth('#efc24e'), fringe: knit('#f0dcae') },
    build(k) {
      const g = k.need('girth').r, t = 0.0075, line = neckLine(k), f = [0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5].find((v) => line(v).d.y > 0.5) ?? 0.5, more = line(f).p.distanceTo(line(0.1).p) * 0.6, far = (a: number) => { const v = Math.abs(((a * 4) % 1) - 0.5) * 2; return more + g * (1.45 + 0.6 * Math.pow(v, 1.3)) * (a > 0.35 && a < 0.65 ? 0.92 : 1); };
      // (a square with its corners before, behind and at the sides)
      // (on a neck that starts level it hangs before the legs, and must not go with them)
      const skin: (p: Vector3) => Skinned = f > 0.12 ? k.chain([k.skel.names[0], ...k.skel.roles.front, ...k.skel.roles.neck]) : k.skinAt, grid = poncho(k, f, far, { off: 0.011, thick: t, cloth: 'cloth', hem: 'hem', skin }), n = grid.length, last = grid[0].length - 1;
      fringe(k, 'fringe', [...grid, grid[0]].map((c) => c[last]), g * 0.24, g * 0.075, skin, 0.06);
      // a row of diamonds round it, each with a dot
      for (let j = 0; j < n; j += 4) { const c = grid[j], i = 10, p = c[i], a = c[i - 2], b = c[i + 2], l = grid[(j + 1) % n][i], m = grid[(j + n - 1) % n][i], x = l.clone().sub(m), y = a.clone().sub(b), z = new Vector3().crossVectors(x, y).normalize(); if (z.dot(k.flesh.normal(p.x, p.y, p.z, new Vector3(), undefined, true)) < 0) z.negate(); const w = Math.min(0.03, x.length() * 0.62), h = Math.min(0.034, y.length() * 0.34), s = skin(p), dir = y.clone().normalize(), e = new Vector3().crossVectors(z, dir).normalize(); for (const [ch, q, o] of [['diamond', 1, 0.0022], ['dot', 0.42, 0.0045]] as const) k.bead(ch, p.clone().addScaledVector(z, o), 1, s, { rows: 4, cols: 4, warp: (v) => { const [X, Y, Z] = [v.x, v.y, v.z]; v.set(0, 0, 0).addScaledVector(e, X * w * q).addScaledVector(dir, Z * h * q).addScaledVector(z, Y * 0.0035); } }); }
    },
  },
  {
    id: 'camel-eartassels', label: 'Ear tassels', about: 'Bright yarn through the ears, as every herd has its own.', slot: 'head', for: BOTH,
    channels: { pink: knit('#d8397b'), yellow: knit('#f0bd35'), blue: knit('#2d7fa8'), knot: knit('#f4ead2'), thread: braid('#c22f3a') },
    build(k) {
      const { hs, ear } = bodyOf(k.skel), c = curve(ear.map((q) => at3(...q))), name = k.skel.roles.ears[0];
      k.sides((s, side) => {
        const skin = k.on(side + name), p = c(0.52), d = c(0.62).sub(c(0.42)).normalize(), out = at3(1, 0, 0).addScaledVector(d, -d.x).normalize();
        for (const v of [p, d, out]) v.x *= s;
        // sewn through the ear, three colours to a side, each a little lower
        for (const [i, ch] of (['pink', 'yellow', 'blue'] as const).entries()) { const q = p.clone().addScaledVector(d, (i - 1) * 0.012 * hs).addScaledVector(out, (0.013 + 0.004 * i) * hs).add(at3(0, 0, (1 - i) * 0.012 * hs)); k.cord('thread', [p.clone().addScaledVector(out, -0.008 * hs), p.clone().addScaledVector(out, 0.009 * hs), q], 0.0022 * hs, skin, { cols: 5 }); tassel(k, ch, 'knot', q, (0.058 + 0.012 * i) * hs, skin); }
        k.bead('knot', p.clone().addScaledVector(out, -0.01 * hs), 0.007 * hs, skin, { rows: 5, cols: 8 });
      });
    },
  },
  {
    id: 'camel-panniers', label: 'Woven bags', about: 'A striped blanket and two bags on it, a rolled rug behind and tassels at every corner.', slot: 'back', for: BOTH,
    channels: { blanket: { kind: 'stripe', color: '#a93a55' }, hem: braid('#f0d89a'), bag: { kind: 'stripe', color: '#3d6f8e' }, flap: cloth('#d9873a'), yarn: knit('#e9b93c'), knot: knit('#f4ead2'), strap: leather('#6a4129'), metal: metal('#c9a550'), rug: { kind: 'check', color: '#7d3b68' } },
    build(k) {
      const g = k.need('girth').r, t = 0.008, z0 = k.j('Body')[2], line = evenLine(k, 0.2, 0.84, 8), low = k.j('Body')[1] - g * 0.55, out = k.cover('blanket', line, { reach: downTo(k, line, low), off: t * 0.6, thick: t, hem: 'hem', rows: 18, cols: 28 }), rows = out.length, cols = out[0].length, body = k.on('Body');
      for (const j of [0, cols - 1]) fringe(k, 'yarn', out.map((r) => r[j]), g * 0.2, g * 0.07, k.trunkAt, 0.05);
      girth(k, 'strap', 'metal', k.need('girth').at.z, g * 0.16, t, t * 2.2);
      for (const s of [1, -1]) {
        const q = k.flesh.hit([0, k.j('Body')[1] - 0.05, z0], [s, 0, 0], 2, true)!, w = g * 0.34, h = g * 0.68, l = g * 0.62, y = topAt(k, z0).y - Math.max(g * 0.95, topAt(k, z0).y - k.j('Body')[1] - g * 0.05), c = at3(q.x + s * (w * 0.5 + t * 2), y - h * 0.32, z0);
        // the bag: full below, drawn in at its mouth
        k.bead('bag', c, 1, body, { rows: 14, cols: 24, warp: (v) => { const p = (a: number, e: number) => Math.sign(a) * Math.pow(Math.abs(a), e); const Y = v.y; v.set(p(v.x, 0.6) * w * 0.55 * (Y > 0 ? 1 - 0.35 * Y : 1), p(Y, 0.55) * h * 0.55, p(v.z, 0.45) * l * 0.55 * (Y > 0 ? 1 - 0.12 * Y : 1)); } });
        // its flap, two straps with buckles, and a tassel at either corner
        const face = c.x + s * w * 0.5;
        sweep(k.sink('flap'), [at3(q.x + s * t * 2, c.y + h * 0.5, z0), at3(c.x, c.y + h * 0.585, z0), at3(face - s * w * 0.12, c.y + h * 0.48, z0), at3(face + s * 0.004, c.y + h * 0.22, z0), at3(face + s * 0.007, c.y + h * 0.02, z0)], (f) => [l * (0.53 - 0.06 * f), 0.006], body, { cols: 10, caps: true, up: at3(0, 0, 1) });
        for (const dz of [-0.28, 0.28]) {
          const zz = z0 + dz * l;
          band(k, 'strap', [at3(c.x, c.y + h * 0.6, zz), at3(face - s * w * 0.08, c.y + h * 0.5, zz), at3(face + s * 0.012, c.y + h * 0.2, zz), at3(face + s * 0.013, c.y - h * 0.22, zz)], g * 0.075, 0.007, body, at3(0, 0, 1));
          buckle(k, 'metal', { p: at3(face + s * 0.018, c.y - h * 0.04, zz), n: at3(s, 0, 0) }, g * 0.12, at3(0, 1, 0), body);
          // over the back to its fellow
          band(k, 'strap', [...side(k, zz, s as 1 | -1, c.y + h * 0.75, t * 2.6), at3(c.x - s * w * 0.1, c.y + h * 0.61, zz)], g * 0.075, 0.007, k.trunkAt, at3(0, 0, 1));
        }
        for (const dz of [-1, 1]) tassel(k, 'yarn', 'knot', at3(c.x + s * w * 0.2, c.y - h * 0.46, z0 + dz * l * 0.46), g * 0.3, body);
      }
      // the rug, rolled up behind
      const zr = lerp(k.j('Loin')[2], k.j('Hips')[2], 0.25), top = topAt(k, zr), R = g * 0.23, c = top.clone().add(at3(0, R + t, 0)), W = g * 0.95, lo = k.on('Loin');
      sweep(k.sink('rug'), [-1, -0.98, -0.5, 0, 0.5, 0.98, 1].map((v) => c.clone().add(at3(v * W, -v * v * R * 0.5, 0))), (f) => R * (f < 0.01 || f > 0.99 ? 0.86 : 1), lo, { cols: 18, caps: true });
      for (const s of [1, -1]) {
        k.cord('hem', Array.from({ length: 40 }, (_, i) => { const a = i * 0.42, r = R * (0.94 - 0.022 * i); return c.clone().add(at3(s * (W + 0.0065), -R * 0.5 + Math.cos(a) * r, Math.sin(a) * r)); }), 0.0042, lo, { cols: 5 });
        sweep(k.sink('strap'), loop(18, (a, b) => c.clone().add(at3(s * W * 0.55, -R * 0.15 + a * (R + 0.003), b * (R + 0.003)))), () => [g * 0.05, 0.005], lo, { closed: true, cols: 8, up: at3(1, 0, 0) });
        const down = side(k, zr + R * 0.3, s as 1 | -1, low + g * 0.25, t * 2.4);
        band(k, 'strap', [c.clone().add(at3(s * W * 0.55, -R * 1.05, R * 0.3)), ...down.filter((p) => Math.abs(p.x) > W * 0.55)], g * 0.07, 0.007, k.trunkAt, at3(0, 0, 1));
      }
    },
  },
  {
    id: 'camel-headstall', label: 'Woven headstall', about: 'Bands of braid with pompons on the brow, tassels at the cheeks and a rope to lead it by.', slot: 'face', for: BOTH,
    channels: { band: braid('#a8302f'), trim: cloth('#edc55a'), pompon: knit('#e0862f'), pompon2: knit('#2f7f8c'), tassel: knit('#c23a5e'), knot: cloth('#edc55a'), rope: braid('#d9c08a'), metal: metal('#c9a24a') },
    build(k) {
      const { hs, h, slope } = bodyOf(k.skel), s = k.on('Head'), z = (v: number) => faceAt(k, v), d = at3(0, -Math.sin(slope * DEG), Math.cos(slope * DEG)), u = at3(0, d.z, -d.y), w = 0.0135 * hs, t = 0.0036 * hs, lay = (channel: string, c: V3, wide: number, off: number, arc?: [number, number], skin: (p: Vector3) => Skinned = () => s) => k.strap(channel, c, d, { wide, thick: t, off, cols: 32, limbs: true, arc, skin });
      // round the nose and over the brow, each band edged on both sides
      const cn = h(0, -0.008, z(0.36)), cb = h(0, 0, 0.048), nose = lay('band', cn, w, 0.001, undefined, k.skinAt), brow = lay('band', cb, w * 1.15, 0.001, [-118, 118]);
      for (const e of [-1, 1]) { lay('trim', at3(...cn).addScaledVector(d, e * w * 0.56).toArray() as V3, w * 0.2, 0.0014, undefined, k.skinAt); lay('trim', at3(...cb).addScaledVector(d, e * w * 0.63).toArray() as V3, w * 0.2, 0.0014, [-118, 118]); }
      // (the throat's cord goes under the chin, also where the neck goes straight down behind it)
      const lead = (slope - (k.opt('humps') ? 34 : 0)) * DEG;
      k.strap('rope', h(0, 0, 0.05), at3(0, -Math.sin(lead), Math.cos(lead)), { wide: w * 0.42, thick: t, off: 0.001, cols: 32, limbs: true, arc: [112, 248], skin: () => s });
      const lie = (from: V3, to: Vector3, off: number) => { const p = k.flesh.hit(from, to, 0.6) ?? at3(...from), n = k.flesh.normal(p.x, p.y, p.z, new Vector3()); return { p: p.addScaledVector(n, off), n }; };
      for (const g of [1, -1]) {
        const cheek = Array.from({ length: 9 }, (_, i) => lie(h(0, lerp(-0.008, -0.006, i / 8), lerp(z(0.36), 0.048, i / 8)), at3(g, 0, 0), t * 0.6)), c = cheek[0], b = cheek[8];
        band(k, 'band', cheek.map((q) => q.p), w * 0.9, t * 1.6, s, u);
        // a ring where the bands meet, a pompon by the ear and a tassel at the cheek
        sweep(k.sink('metal'), loop(14, (x, y) => c.p.clone().add(at3(g * t, 0, 0)).addScaledVector(u, x * w * 0.75).addScaledVector(d, y * w * 0.75)), 0.0023 * hs, k.skinAt(c.p), { closed: true, cols: 6 });
        tassel(k, 'tassel', 'knot', c.p.clone().add(at3(g * 0.006 * hs, -0.006 * hs, 0)), 0.062 * hs, k.skinAt(c.p));
        pompon(k, 'pompon', b.p.clone().addScaledVector(b.n, 0.006 * hs), 0.0125 * hs, s);
        tassel(k, 'tassel', 'knot', b.p.clone().addScaledVector(b.n, 0.007 * hs).add(at3(0, -0.012 * hs, 0)), 0.075 * hs, s);
      }
      // down the middle of the face, with a row of brass, and a crest of pompons on the brow
      const mid = Array.from({ length: 9 }, (_, i) => lie(h(0, 0, lerp(0.048, z(0.36), i / 8)), u, t * 0.6));
      band(k, 'band', mid.map((q) => q.p), w * 0.95, t * 1.6, s, at3(1, 0, 0));
      for (const i of [2, 4, 6]) k.bead('metal', mid[i].p.clone().addScaledVector(mid[i].n, t * 0.8), 0.0048 * hs, s, { rows: 5, cols: 8 });
      for (const [i, a] of [-52, -26, 0, 26, 52].entries()) { const q = brow[Math.round(((a + 118) / 236) * (brow.length - 1))]; pompon(k, i % 2 ? 'pompon2' : 'pompon', q.p.clone().addScaledVector(q.n, 0.007 * hs), (a ? 0.0115 : 0.015) * hs, s); }
      // the rope from under the chin, wound once round the neck and tied, so that nobody treads on it
      const chin = nose[Math.round(nose.length / 2)], over = sleeve(k, 0.34, 0.96, 16), a = chin.p.clone().addScaledVector(chin.n, 0.003 * hs), rope = 0.0048 * hs, wool = k.opt('humps') === 'none' ? 0.01 : 0, turn = Array.from({ length: 17 }, (_, i) => over(0.83 - 0.0065 * i, 0.4 - i * 0.066, rope * 1.1 + wool)), b = turn[0].p, e = turn[16], tie = e.p.clone().addScaledVector(e.n, rope * 1.6), len = bodyOf(k.skel).long.reduce((x, y) => x + y, 0), drop = Math.min(0.34, (0.09 * hs) / len), tail = [0, 0.34, 0.67, 1].map((v) => over(0.726 - v * drop, 0.4 - 16 * 0.066, rope * 1.4 + wool));
      bed(k, [...turn, ...tail].map((q) => q.p), 0.026 + wool);
      k.press(turn.map((q) => q.p), 0.026 + wool);
      k.cord('rope', [a, a.clone().lerp(b, 0.45).add(at3(0.006, -0.05 * hs, 0)), ...turn.map((q) => q.p)], rope, k.skinAt, { cols: 7 });
      k.bead('rope', tie, [rope * 2.1, rope * 2.4, rope * 1.8], k.skinAt(e.p), { rows: 6, cols: 9 });
      k.cord('rope', tail.map((q) => q.p), rope, k.skinAt, { cols: 7 });
      tassel(k, 'pompon2', 'knot', tail[3].p.clone(), 0.045 * hs, k.skinAt(tail[3].p), tail[3].p.clone().sub(tail[2].p));
      sweep(k.sink('metal'), loop(12, (x, y) => a.clone().add(at3(x * 0.008 * hs, y * 0.008 * hs - 0.005 * hs, 0))), 0.0022 * hs, k.skinAt(chin.p), { closed: true, cols: 6 });
    },
  },
  {
    id: 'camel-muzzlenet', label: 'Muzzle net', about: 'Knotted cord round the lips: for one who eats the load, or bites, or spits.', slot: 'face', for: BOTH,
    channels: { net: braid('#e0c684'), rim: braid('#8a4a2e'), knot: cloth('#e0c684'), yarn: knit('#c4453a') },
    build(k) {
      const { hs, h, slope } = bodyOf(k.skel), z = (v: number) => faceAt(k, v), d = at3(0, -Math.sin(slope * DEG), Math.cos(slope * DEG)), s = k.on('Head'), M = 9, R = 4, off = 0.007 * hs;
      const rings = Array.from({ length: R + 1 }, (_, i) => { const v = lerp(0.42, 0.95, i / R); return wrap(k, h(0, -0.016 - 0.01 * v, z(v)), d, M * 2, off, 0.11 * hs); }), tip = at3(...h(0, -0.022, z(1) + 0.012));
      rings.push(rings[R].map((p) => p.clone().lerp(tip, 0.42).addScaledVector(d, 0.008 * hs)));
      const S = rings.length, skin = k.skinAt;
      // meshes on the bias: every cord goes one step round for one step on
      for (const w of [1, -1]) for (let j = 0; j < M; j++) k.cord('net', [...rings.map((r, i) => r[(((j * 2 + w * i) % (M * 2)) + M * 2) % (M * 2)]), tip], 0.003 * hs, skin, { cols: 5 });
      for (let i = 1; i < S; i++) for (let j = 0; j < M; j++) k.bead('knot', rings[i][(j * 2 + (i % 2)) % (M * 2)], 0.0052 * hs, skin, { rows: 5, cols: 7 });
      k.bead('knot', tip, 0.006 * hs, skin, { rows: 5, cols: 8 });
      sweep(k.sink('rim'), rings[0], 0.0046 * hs, skin, { closed: true, cols: 8 });
      // held up by a band behind the ears
      for (const g of [1, -1]) {
        const p = [0, 0.25, 0.5, 0.75, 1].map((v) => { const from = h(0, lerp(-0.016, 0.006, v), lerp(z(0.42), 0.026, v)), q = k.flesh.hit(from, [g, 0, 0], 0.5) ?? at3(...from), n = k.flesh.normal(q.x, q.y, q.z, new Vector3()); return q.addScaledVector(n, 0.002 * hs); });
        band(k, 'rim', p, 0.009 * hs, 0.0045 * hs, s, at3(0, d.z, -d.y));
        tassel(k, 'yarn', 'knot', p[0].clone().add(at3(g * 0.006 * hs, 0, 0)), 0.05 * hs, k.skinAt(p[0]));
      }
      k.strap('rim', h(0, 0.004, 0.024), d, { wide: 0.009 * hs, thick: 0.0035 * hs, off: 0.001, limbs: true, arc: [-96, 96], skin: () => s });
    },
  },
  {
    id: 'giraffe-sunhat', label: 'Sun hat', about: 'A wide straw hat with holes cut for whatever comes out of the top of its owner.', slot: 'head', for: BOTH,
    channels: { straw: wood('#e2bf6c'), edge: braid('#c89a48'), band: cloth('#c43d4f'), hem: cloth('#f3e6c8'), petal: cloth('#f6f0df'), heart: knit('#e8b130'), cord: braid('#c43d4f') },
    build(k) {
      const { hs, h, slope, ear } = bodyOf(k.skel), s = k.on('Head'), top = k.flesh.hit(h(0, 0.01, 0.03), [0, 1, 0], 0.5)!, tilt = ((slope - 14) * 0.45 - (k.opt('humps') ? 7 : 0)) * DEG, y = at3(0, Math.cos(tilt), Math.sin(tilt)), z = at3(0, -Math.sin(tilt), Math.cos(tilt)), c = top.clone().addScaledVector(y, (ear[ear.length - 1][1] > ear[0][1] + 0.03 * hs ? -0.002 : 0.012) * hs), m = new Matrix4().makeBasis(at3(1, 0, 0), y, z).setPosition(c), R = 0.152 * hs, r = 0.056 * hs, on = (a: number, rr: number, u: number) => c.clone().addScaledVector(at3(1, 0, 0), Math.sin(a) * rr).addScaledVector(z, Math.cos(a) * rr).addScaledVector(y, u);
      const wave2 = (a: number, rr: number) => ((rr - r) / (R - r)) * hs * (0.009 * Math.sin(a * 3 + 1) - 0.011 * Math.cos(a * 2)), rows: [number, number][] = [[0.001, 0.071], [0.022, 0.07], [0.042, 0.063], [0.0525, 0.05], [0.056, 0.026], [0.058, 0.004], [0.072, 0.0], [0.092, -0.0015], [0.112, -0.004], [0.132, -0.009], [0.152, -0.016]].map(([a, b]) => [a * hs, b * hs]), warp = (p: Vector3, a: number) => { const d = Math.hypot(p.x, p.z); if (d > r * 1.05) p.y += wave2(a, d); };
      // (a lathe's profile goes upwards for its outside, and down for its inside)
      lathe(k.sink('straw'), [...rows].reverse(), m, s, { cols: 40, warp });
      lathe(k.sink('straw'), rows.map(([a, b], i) => [Math.max(0.001, a - (i < 6 ? 0.003 * hs : 0)), b - 0.0035 * hs] as [number, number]), m, s, { cols: 40, warp });
      sweep(k.sink('edge'), Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * TAU, p = at3(Math.cos(a) * R, 0, Math.sin(a) * R); warp(p, a); p.y -= 0.0175 * hs; return p.applyMatrix4(m); }), 0.0042 * hs, s, { closed: true, cols: 7 });
      // rings of plaiting, the ribbon, and a flower on it
      for (const [a, b] of [[0.046, 0.0605], [0.0575, 0.034]]) sweep(k.sink('edge'), loop(36, (x, w) => c.clone().addScaledVector(at3(1, 0, 0), x * a * hs).addScaledVector(z, w * a * hs).addScaledVector(y, b * hs)), 0.0018 * hs, s, { closed: true, cols: 5 });
      sweep(k.sink('band'), loop(36, (x, w) => c.clone().addScaledVector(at3(1, 0, 0), x * 0.0592 * hs).addScaledVector(z, w * 0.0592 * hs).addScaledVector(y, 0.0145 * hs)), () => [0.0098 * hs, 0.0026 * hs], s, { closed: true, cols: 8, up: y });
      const f = on(0.75, 0.064 * hs, 0.017 * hs), n = at3(Math.sin(0.75), 0.25, Math.cos(0.75)).normalize(), e = new Vector3().crossVectors(at3(0, 1, 0), n).normalize(), u = new Vector3().crossVectors(n, e);
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, d = e.clone().multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a)); k.lock(f.clone().addScaledVector(d, 0.003 * hs), d.clone().addScaledVector(n, 0.3), { len: 0.023 * hs, wide: 0.0068 * hs, thick: 0.35, belly: 0.62, points: 4, flat: new Vector3().crossVectors(n, d), skin: s, sink: 'petal' }); }
      k.bead('heart', f.clone().addScaledVector(n, 0.004 * hs), 0.0075 * hs, s, { rows: 6, cols: 9 });
      for (const v of [0.35, -0.3]) k.cord('band', [f, on(0.75 + v, 0.078 * hs, 0.004 * hs), on(0.75 + v * 2.1, 0.108 * hs, 0.002 * hs)], [0.0018 * hs, 0.0068 * hs], s, { cols: 6, up: y });
      // a hem round every hole
      for (const line of holes(k)) {
        const at = curve(line.pts), hit = (() => { let was = 1; for (let i = 0; i <= 60; i++) { const p = at(i / 60).sub(c), q = Math.hypot(p.x, p.dot(z)), hh = p.dot(y), lid = q < r ? 0.066 * hs * Math.sqrt(Math.max(0, 1 - (q / r) ** 4)) : 0.0; if (hh > lid && was <= 0) return i / 60; was = hh - lid > 0 ? 1 : 0; if (i === 0) was = hh > lid ? 1 : 0; } return -1; })();
        if (hit < 0) continue;
        for (const g of [1, -1]) { const p = at(hit), d = at(Math.min(1, hit + 0.05)).sub(at(Math.max(0, hit - 0.05))).normalize(); p.x *= g; d.x *= g; const a = new Vector3().crossVectors(d, at3(0, 0, 1)).normalize(), b = new Vector3().crossVectors(d, a); sweep(k.sink('hem'), loop(14, (x, w) => p.clone().addScaledVector(a, x * line.r[0]).addScaledVector(b, w * line.r[1])), 0.0036 * hs, s, { closed: true, cols: 6 }); }
      }
      k.press(Array.from({ length: 60 }, (_, i) => on(i * 2.4, Math.sqrt(i / 60) * 0.07 * hs, 0.004 * hs)), 0.02 * hs);
      // (under the chin, where a neck goes straight down behind it)
      const lead = k.opt('humps') ? 34 : 0, cord = k.strap('cord', h(0, -0.005, 0.066), at3(0, -Math.sin((slope - lead) * DEG), Math.cos((slope - lead) * DEG)), { wide: 0.007 * hs, thick: 0.004 * hs, off: 0.002, limbs: true, arc: lead ? [30, 330] : [58, 302], round: true, skin: () => s });
      bed(k, cord.map((q) => q.p), 0.03);
    },
  },
  {
    id: 'giraffe-howdah', label: 'Howdah', about: 'A seat with a roof on a fringed cloth: four poles, a rail, cushions, and the best view there is.', slot: 'back', for: BOTH,
    channels: { cloth: cloth('#7c2740'), hem: braid('#e5b84f'), fringe: knit('#e5b84f'), wood: wood('#8c5a33'), roof: { kind: 'stripe', color: '#c4553a' }, cushion: cloth('#2f6d74'), metal: metal('#d8ac49'), strap: leather('#5b3826') },
    build(k) {
      const g = k.need('girth').r, t = 0.0075, body = k.on('Body'), zc = k.j('Body')[2] + 0.005, W = g * 0.92, L = g * 1.12, line = evenLine(k, 0.12, 0.86, 9), out = k.cover('cloth', line, { reach: downTo(k, line, k.j('Body')[1] - g * 0.7), off: t * 0.6, thick: t, hem: 'hem', rows: 20, cols: 28 }), cols = out[0].length;
      for (const j of [0, cols - 1]) fringe(k, 'fringe', out.map((r) => r[j]), g * 0.24, g * 0.075, k.trunkAt, 0.05);
      for (const e of [1, -1] as const) sweep(k.sink('hem'), out.slice(1, -1).map((r) => { const q = above(r, e, g * 0.24); return q.setX(q.x + Math.sign(q.x) * t * 0.4); }), () => [g * 0.035, t * 0.5], k.trunkAt, { cols: 6 });
      for (const z of [k.need('girth').at.z, zc - L * 0.3]) girth(k, 'strap', 'metal', z, g * 0.13, t, t * 2.2);
      // the floor stands level on four feet, whatever the back under it does
      const high = Math.max(...[-1, -0.5, 0, 0.5, 1].map((v) => topAt(k, zc + v * L).y)) + g * 0.12, B = (ch: string, x: number, y: number, z: number, a: number, b: number, c: number, turn = 0) => box(k.sink(ch), new Matrix4().makeRotationX(turn).setPosition(x, y, z), [a, b, c], body), pole = g * 1.6, th = g * 0.06;
      B('wood', 0, high, zc, W * 2, th, L * 2);
      for (const s of [1, -1]) { B('wood', s * W * 0.94, high + th * 0.9, zc, th * 1.1, th * 1.3, L * 2.08); B('wood', 0, high + th * 0.9, zc + s * L * 0.98, W * 2.02, th * 1.3, th * 1.1); }
      for (const s of [1, -1]) for (const e of [1, -1]) {
        const x = s * W * 0.94, z = zc + e * L * 0.96, a = topAt(k, z - e * g * 0.12), side = k.flesh.hit([0, a.y - g * 0.34, z - e * g * 0.12], [s, 0, 0], 2, true)!;
        k.cord('wood', [at3(side.x + s * t * 1.6, side.y, side.z), at3(lerp(side.x, x, 0.6), lerp(side.y, high, 0.55), lerp(side.z, z, 0.5)), at3(x * 0.98, high, z)], g * 0.05, body, { cols: 8 });
        // turned poles with a brass ball on the top
        lathe(k.sink('wood'), ([[0.05, 0], [0.05, 0.12], [0.034, 0.16], [0.045, 0.2], [0.034, 0.24], [0.032, 0.6], [0.044, 0.64], [0.032, 0.68], [0.03, 1], [0.001, 1]] as [number, number][]).map(([r, v]) => [r * g, v * pole] as [number, number]), new Matrix4().setPosition(x, high + th, z), body, { cols: 9 });
        for (let i = 1; i < 5; i++) k.cord('wood', [at3(x, high + th, zc + e * L * 0.96 * (i / 5)), at3(x, high + g * 0.4, zc + e * L * 0.96 * (i / 5))], g * 0.02, body, { cols: 5 });
      }
      for (const s of [1, -1]) { k.cord('wood', [at3(s * W * 0.94, high + g * 0.42, zc - L * 0.96), at3(s * W * 0.94, high + g * 0.42, zc + L * 0.96)], g * 0.032, body, { cols: 7 }); for (let i = -3; i <= 3; i++) k.cord('wood', [at3((i / 4) * W * 0.94, high + th, zc - L * 0.96), at3((i / 4) * W * 0.94, high + g * 0.42, zc - L * 0.96)], g * 0.02, body, { cols: 5 }); }
      k.cord('wood', [at3(-W * 0.94, high + g * 0.42, zc - L * 0.96), at3(W * 0.94, high + g * 0.42, zc - L * 0.96)], g * 0.032, body, { cols: 7 });
      const pillow = (x: number, y: number, z: number, a: number, b: number, c: number, turn: number) => { k.bead('cushion', [x, y, z], 1, body, { rows: 8, cols: 16, turn: [turn, 0, 0], warp: (v) => { const p = (q: number, e: number) => Math.sign(q) * Math.pow(Math.abs(q), e); v.set(p(v.x, 0.5) * a, v.y * b, p(v.z, 0.5) * c); } }); };
      pillow(0, high + g * 0.13, zc + L * 0.05, W * 0.8, g * 0.1, L * 0.78, 0);
      for (const x of [-0.42, 0.42]) pillow(x * W, high + g * 0.4, zc - L * 0.7, W * 0.36, g * 0.09, g * 0.26, -72);
      // the roof, tented up to a knob, with a scalloped edge
      const y0 = high + th + pole, n = 32, RY = (f: number) => y0 + g * (0.02 + 0.62 * Math.pow(1 - f, 1.35)), sq = (a: number): [number, number] => { const c = Math.cos(a), s = Math.sin(a), m = Math.pow(Math.pow(Math.abs(c), 7) + Math.pow(Math.abs(s), 7), -1 / 7); return [c * m * W * 1.12, s * m * L * 1.1]; };
      for (const [lift, sign] of [[0, 1], [-g * 0.03, -1]]) { const R = 9, P = new Float32Array(R * n * 3), H = new Float32Array(P.length); for (let i = 0; i < R; i++) for (let j = 0; j < n; j++) { const f = Math.max(0.02, i / (R - 1)), [x, z] = sq((j / n) * TAU); P.set([x * f, RY(f) + lift, zc + z * f], (i * n + j) * 3); H.set([x * 0.4 * sign, sign * 0.3, z * 0.4 * sign], (i * n + j) * 3); } addGrid(k.sink('roof'), R, n, P, () => body, { closed: true, hint: H }); }
      const rim = Array.from({ length: 48 }, (_, j) => { const [x, z] = sq((j / 48) * TAU); return at3(x, RY(1) - g * 0.015, zc + z); });
      sweep(k.sink('hem'), rim, g * 0.045, body, { closed: true, cols: 7 });
      fringe(k, 'fringe', [...rim, rim[0]], g * 0.24, g * 0.09, () => body);
      k.bead('metal', [0, RY(0) + g * 0.05, zc], g * 0.09, body, { rows: 8, cols: 12 });
      k.spike('metal', [[0, RY(0) + g * 0.08, zc], [0, RY(0) + g * 0.2, zc], [0, RY(0) + g * 0.34, zc]], g * 0.04, body, { steps: 4, cols: 8 });
      for (const s of [1, -1]) for (const e of [1, -1]) tassel(k, 'fringe', 'metal', at3(s * W * 1.02, RY(1) - g * 0.06, zc + e * L * 1.0), g * 0.34, body);
    },
  },
];
/** Points round something in a plane, found from outside: a ring from within ends at the mouth's own gap. Index 0 is the top. */
function wrap(k: Kit, centre: V3, normal: Vector3, n: number, off: number, far: number): Vector3[] {
  const c = at3(...centre), u = at3(0, normal.z, -normal.y);
  return loop(n, (x, y) => { const d = u.clone().multiplyScalar(x).setX(y), p = k.flesh.hit(c.clone().addScaledVector(d, far), d.clone().negate(), far); return (p ?? c.clone().addScaledVector(d, 0.012)).addScaledVector(d, off); });
}
/** How far along the face a place before the eyes is: 0 just before them, 1 the end of the lips. */
const faceAt = (k: Kit, v: number): number => lerp(0.1, bodyOf(k.skel).face, v);
/** What comes out of the top of its head: the line of a horn, or of an ear that stands up, on the left; and how thick it is there. */
function holes(k: Kit): { pts: Vector3[]; r: [number, number] }[] {
  const { h, hs, ear } = bodyOf(k.skel), out: { pts: Vector3[]; r: [number, number] }[] = [], horns = k.opt('horns');
  if (horns && horns !== 'none') out.push(horns === 'broad' ? { pts: [[0.024, 0.045, 0], [0.05, 0.095, -0.018], [0.085, 0.15, -0.03]].map((p) => at3(...h(p[0], p[1], p[2]))), r: [0.019 * hs, 0.026 * hs] } : { pts: [0, 0.35, 0.7, 1].map((v) => at3(...hornAt(k, v))), r: [0.0175 * hs, 0.0175 * hs] });
  if (k.opt('ears') && ear[ear.length - 1][1] > ear[0][1] + 0.03 * hs) out.push({ pts: ear.map((q) => at3(...q)), r: [0.019 * hs, 0.0125 * hs] });
  return out;
}
/** A place along a giraffe's horn, from the skull (0) to its end (1). */
export const hornAt = (k: Kit, v: number): V3 => { const g = k.b('horns'); return bodyOf(k.skel).h(0.0215 + 0.006 * v, 0.052 + 0.082 * g * v, 0.022 - 0.022 * g * v); };
registerWear(...THINGS);
