import { Vector3 } from 'three';
import { BONE_COUNT, Skin } from '../core/bones';
import { clamp, hyp, smoothstep } from '../core/math';
import { otherSide, Skel, V3 } from './skel';

/**
 * An animal's body as soft forms that run together: tubes along its bones and balls for its muscles, hollows dug out of
 * them and creases drawn over them, all of it one function that says how far a point is from the skin (under 0:
 * inside). `mesh` draws the skin of it in one piece, legs, neck, tail and all, and `weigh` says which bones move a
 * point of it. What is worn is laid on the same function, so it fits whatever animal it is put on.
 */
export interface TubeKey {
  p: V3;
  /** Half its width: round, or [to the side, up and down], or [to the side, up, down]. On a form that stands upright (a leg) up is its front and down its back. */
  r: number | [number, number] | [number, number, number];
}
export interface TubeForm {
  /** What the paint calls it (`Spot.part`). */
  part: string;
  /** The bones it goes with, in order along it. None: it is shape only (a muscle), and moves with what it lies in. */
  bones: string[];
  keys: TubeKey[];
  /** How widely it runs out into what it joins. */
  k?: number;
  /** Which way "to the side" is (default +X). */
  side?: V3;
  /** 2 is an oval; higher is boxier. */
  e?: number;
  /** How long the round ends are, in half-widths (1). Near 0 is a flat end. */
  cap?: number;
  /** Straight from key to key, with no curve laid through them. */
  straight?: boolean;
}
export interface BallForm {
  part: string;
  bone?: string;
  at: V3;
  r: number | V3;
  k?: number;
  /** Turned, degrees about X, then Y, then Z. */
  turn?: V3;
}
export interface Dig {
  /** What the paint calls the inside of it (`Spot.cut`). */
  cut: string;
  k?: number;
}

const NODE = 20; // p3 side3 up3 rs ru rd s len cap ahead3 …
interface Prim {
  part: string;
  group: number;
  k: number;
  e: number;
  /** Nodes along it (a ball is one node). */
  n: number;
  d: Float64Array;
  bones: number[];
  /** Where along it (in its own length) each bone gives way to the next, and how gently. */
  cuts: Float64Array;
  length: number;
  c: Vector3;
  R: number;
  /** Dug out instead of added, and what that is called. */
  cut: string | null;
  mirror: number;
  thin: number;
  /** What `away` passes pieces over by (`bound`), and the piece that was the nearest one last: the next point asked about is mostly next to it. */
  near: Bound | null;
  last: number;
}
/**
 * The middle of a form, how far its axis goes from there, its widest radius, how much less than the true distance `away` can say, and
 * its `Clear`; by piece where it starts, its way, that squared, the last two again and its own `Clear`; and by run of pieces a sphere round
 * their axis and the furthest of their `Clear`s; `cut` is `corner`, squared.
 */
interface Bound { x: number; y: number; z: number; R: number; r: number; ratio: number; seg: Float64Array; runs: Float64Array; clear: Clear; cut: number }
const SEG = 13, RUN = 4, SPAN = 8;
/**
 * From how far off its axis a piece is surely no nearer than `best`, as `away` counts, flat as it may be: `[a, b, c, d]` for `clearOf`.
 * What `away` says at |q| from an axis whose half widths are between lo and hi (their ratio ρ) is k0²/k1 − k0/k1, and of these
 * k0/k1 is between lo and hi, k0 is |q|/hi at least, and k0²/k1 is |q|·4ρ²/(1+ρ²)² at least (Kantorovich); between two nodes that
 * are turned against each other the frame is a little short, by `s` at the most, and a squarer outline is out by a corner. An outline under an oval has none.
 */
type Clear = [number, number, number, number];
/** How much shorter than round a squarer outline measures at the most, which is across its corner. */
const corner = (e: number): number => (e > 2 ? Math.pow(2, 1 / e - 0.5) * (1 - 1e-9) : 1);
function clearance(lo: number, hi: number, s: number, e: number): Clear {
  if (e < 2) return [Infinity, Infinity, Infinity, Infinity];
  const g = corner(e), ratio = lo / hi, bend = (2 * ratio) / (1 + ratio * ratio), k = 1 / (g * g * bend * bend * s);
  // (a hair more, for what rounding does)
  return [k, hi * k, 1 / (g * g * ratio * s), hi / (g * s)].map((v) => v * (1 + 1e-9) + 1e-12) as Clear;
}
function clearOf(a: number, b: number, c: number, d: number, best: number): number {
  if (best < 0) return d + best;
  const u = b + a * best, v = d + c * best;
  return u < v ? u : v;
}
interface Crease {
  pts: Float64Array;
  n: number;
  width: number;
  depth: number;
  lo: V3;
  hi: V3;
  part: string | null;
}
interface Wedge {
  cut: string;
  corner: V3;
  /** Which way it opens (in the side view), and half the angle. */
  dy: number;
  dz: number;
  tan: number;
  gap: number;
  long: number;
  /** How far down (or up) the line of the lips goes on the way, for a mouth that is not straight. */
  sag: number;
  k: number;
}

/** Where a point lies on a form (`Spot` says what each of them is). */
export interface Place {
  part: string;
  s: number;
  along: number;
  round: number;
  wide: number;
  past: number;
  girth: number;
  side: number;
}
export interface FleshMesh {
  pos: Float32Array;
  nor: Float32Array;
  idx: Uint32Array;
  si: Uint16Array;
  sw: Float32Array;
  /** The form each vertex belongs to, by its place in `forms`; and what is dug there (0: nothing, else 1 + its place in `cuts`). */
  form: Uint16Array;
  dug: Uint8Array;
  cuts: string[];
  /** Which piece of every form and every dig was the nearest one last, once it was made (`Prim.last`). */
  last: Uint16Array;
  /** Of one that was thinned (`thinSkin`): the vertex of the whole skin that each is. */
  from?: Uint32Array;
}

const smin = (a: number, b: number, k: number): number => {
  if (k <= 0) return a < b ? a : b;
  const h = k - Math.abs(a - b);
  return h > 0 ? (a < b ? a : b) - (h * h) / (4 * k) : a < b ? a : b;
};

function bound(q: Prim): Bound {
  const d = q.d, N = Math.max(1, q.n - 1), seg = new Float64Array(N * SEG), runs = new Float64Array(Math.ceil(N / RUN) * SPAN), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], clear: Clear = [0, 0, 0, 0];
  let r = 0, ratio = 1;
  // (not before now: who draws a form may still turn its frames, as an arm's are)
  for (let o = 0; o < q.n * NODE; o += NODE) {
    const [sx, sy, sz, ux, uy, uz] = d.subarray(o + 3, o + 9);
    d.set([sy * uz - sz * uy, sz * ux - sx * uz, sx * uy - sy * ux], o + 15);
  }
  for (let i = 0; i < N; i++) {
    const a = i * NODE, z = q.n > 1 ? a + NODE : a, g = i * SEG;
    let least = Infinity, most = 0;
    for (const o of [a, z]) {
      for (const k of [9, 10, 11, 14]) (least = Math.min(least, d[o + k])), (most = Math.max(most, d[o + k]));
      for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], d[o + k])), (hi[k] = Math.max(hi[k], d[o + k]));
    }
    // how short the frame can be between the two nodes: its sides by how far they turn, and what they are off a right angle
    const dot = (o: number, k: number, e: number, l: number) => d[o + k] * d[e + l] + d[o + k + 1] * d[e + l + 1] + d[o + k + 2] * d[e + l + 2], short = (k: number) => { const m = Math.min(dot(a, k, a, k), dot(z, k, z, k)); return Math.min(m, (m + dot(a, k, z, k)) / 2); };
    const S = short(3), U = short(6), skew = Math.max(Math.abs(dot(a, 3, a, 6)), Math.abs(dot(z, 3, z, 6))) + Math.abs(dot(a, 3, z, 6) + dot(a, 6, z, 3)) / 4;
    const own = clearance(least, most, Math.sqrt(Math.max(0, Math.min(S, U, S * U) - skew - skew * skew - 1e-9)), q.e);
    // (a squarer outline reaches past its half widths into the corners)
    if (q.e > 2) most *= Math.SQRT2;
    const dx = d[z] - d[a], dy = d[z + 1] - d[a + 1], dz = d[z + 2] - d[a + 2];
    seg.set([d[a], d[a + 1], d[a + 2], dx, dy, dz, dx * dx + dy * dy + dz * dz, most, (least / most) * (q.e > 2 ? 0.7 : 1), ...own], g);
    const s = Math.floor(i / RUN) * SPAN + 4;
    for (let k = 0; k < 4; k++) (runs[s + k] = Math.max(runs[s + k], own[k])), (clear[k] = Math.max(clear[k], own[k]));
    r = Math.max(r, most);
    ratio = Math.min(ratio, seg[g + 8]);
  }
  for (let i = 0, s = 0; i < N; i += RUN, s += SPAN) {
    const from = i, to = q.n > 1 ? Math.min(N, i + RUN) : 0, c = [0, 1, 2].map((k) => { let a = Infinity, b = -Infinity; for (let j = from; j <= to; j++) (a = Math.min(a, d[j * NODE + k])), (b = Math.max(b, d[j * NODE + k])); return (a + b) / 2; });
    runs.set(c, s);
    for (let j = from; j <= to; j++) runs[s + 3] = Math.max(runs[s + 3], hyp(d[j * NODE] - c[0], d[j * NODE + 1] - c[1], d[j * NODE + 2] - c[2]) + 1e-12);
  }
  return (q.near = { x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2, R: hyp(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, r, ratio, seg, runs, clear, cut: corner(q.e) ** 2 });
}
/** Whether all of a form is so far off that `away` would find nothing under `most`: cheap, to pass over what is not near. */
function beyond(q: Prim, x: number, y: number, z: number, most: number): boolean {
  const b = q.near ?? bound(q), off = hyp(x - b.x, y - b.y, z - b.z) - b.R, v = off - b.r, c = b.clear;
  // (inside, it says no more than the true depth)
  return (v < 0 ? v : v * b.ratio) > most || off > clearOf(c[0], c[1], c[2], c[3], most);
}
const _hit = { s: 0, a: 0, b: 0, c: 0, r: 0 };
/**
 * How far a point is from one form, about: right at its surface, which is where it counts. `_hit` has where along it, and how far to
 * its side and up. Nothing over `most` is measured (it is Infinity then): who only wants to know whether it is near enough to matter says so.
 */
function away(q: Prim, x: number, y: number, z: number, most = Infinity): number {
  const near = q.near ?? bound(q), d = q.d, { seg, runs, cut } = near, N = q.n > 1 ? q.n - 1 : 1, first = q.last, e = q.e;
  let best = most, found = -1;
  // (the piece that was nearest last time comes first, so that most of the others need no measuring; then all in their order. Where two are
  // as near, or all but, which of them is `last` shows in the skin: so what is passed over is only what could not have been found)
  for (let j = -1; j < N; j++) {
    const i = j < 0 ? first : j;
    if (j >= 0) {
      if ((j & (RUN - 1)) === 0 && N > RUN) {
        const s = (j / RUN) * SPAN, px = x - runs[s], py = y - runs[s + 1], pz = z - runs[s + 2], far = runs[s + 3] + clearOf(runs[s + 4], runs[s + 5], runs[s + 6], runs[s + 7], best);
        if (px * px + py * py + pz * pz > far * far) { j += RUN - 1; continue; }
      }
      if (j === first) continue;
    }
    const g = i * SEG, dx = seg[g + 3], dy = seg[g + 4], dz = seg[g + 5], l2 = seg[g + 6];
    let qx = x - seg[g], qy = y - seg[g + 1], qz = z - seg[g + 2], t = 0, o = i * NODE, between = false;
    const on = qx * dx + qy * dy + qz * dz;
    if (on > 0) {
      if (on < l2) (between = true), (t = on / l2), (qx -= dx * t), (qy -= dy * t), (qz -= dz * t);
      else (t = 1), (qx -= dx), (qy -= dy), (qz -= dz), (o += NODE);
    }
    // (a piece that cannot be nearer than the best so far is not measured)
    const q2 = qx * qx + qy * qy + qz * qz, far = clearOf(seg[g + 9], seg[g + 10], seg[g + 11], seg[g + 12], best);
    if (q2 > far * far) continue;
    const v0 = Math.sqrt(q2) - seg[g + 7];
    if ((v0 < 0 ? v0 : v0 * seg[g + 8]) >= best) continue;
    let a: number, b: number, c: number, rs: number, ru: number, rc: number;
    if (between) {
      const m = o + NODE, f = 1 - t, sx = d[o + 3] * f + d[m + 3] * t, sy = d[o + 4] * f + d[m + 4] * t, sz = d[o + 5] * f + d[m + 5] * t, ux = d[o + 6] * f + d[m + 6] * t, uy = d[o + 7] * f + d[m + 7] * t, uz = d[o + 8] * f + d[m + 8] * t;
      a = qx * sx + qy * sy + qz * sz;
      b = qx * ux + qy * uy + qz * uz;
      c = qx * (sy * uz - sz * uy) + qy * (sz * ux - sx * uz) + qz * (sx * uy - sy * ux);
      const w = b > 0 ? 10 : 11;
      rs = d[o + 9] * f + d[m + 9] * t;
      ru = d[o + w] * f + d[m + w] * t;
      rc = d[o + 14] * f + d[m + 14] * t;
    } else {
      // (past an end, which is where most points are to most pieces, it is the node there, as it stands)
      a = qx * d[o + 3] + qy * d[o + 4] + qz * d[o + 5];
      b = qx * d[o + 6] + qy * d[o + 7] + qz * d[o + 8];
      c = qx * d[o + 15] + qy * d[o + 16] + qz * d[o + 17];
      rs = d[o + 9];
      ru = b > 0 ? d[o + 10] : d[o + 11];
      rc = d[o + 14];
    }
    const A = a / rs, B = b / ru, C = c / rc, A1 = A / rs, B1 = B / ru, C1 = C / rc, k1 = Math.sqrt(A1 * A1 + B1 * B1 + C1 * C1);
    let k0 = Math.sqrt(A * A + B * B + C * C);
    if (e !== 2) {
      // (squared, it is nearer than the round one by a corner's worth at the most, and never under its longer side: the powers are dear, and mostly this rules it out)
      const a2 = A * A, b2 = B * B, low = e > 2 ? Math.sqrt(Math.max(cut * (a2 + b2), a2, b2) * (1 - 1e-9) + C * C) : k0;
      if (low > 1 && low * (low - 1) >= best * k1) continue;
      k0 = Math.sqrt(Math.pow(Math.pow(Math.abs(A), e) + Math.pow(Math.abs(B), e), 2 / e) + C * C);
    }
    // (nowhere in a flat one is it deeper than half its thickness, though across its width this would say so)
    const v = k1 > 1e-9 ? (k0 < 1 ? Math.max((k0 * (k0 - 1)) / k1, -Math.min(rs, ru, rc)) : (k0 * (k0 - 1)) / k1) : -Math.min(rs, ru, rc);
    if (v < best) {
      best = v;
      found = i;
      const p = i * NODE;
      _hit.s = d[p + 12] + d[p + 13] * t;
      _hit.a = a;
      _hit.b = b;
      _hit.c = c;
      _hit.r = (rs + ru) / 2;
    }
  }
  if (found < 0) return Infinity;
  q.last = found;
  return best;
}

/** Where a way out of the body ended (`Flesh.hit`, `Flesh.onto`): the place, and the way out there. */
interface Found { p: Vector3 | null; n: Vector3 | null }
/** What was asked, where every form's `last` was after the first step and at the end, and what was found. */
interface Asked { ask: number[]; from: Uint16Array; to: Uint16Array; found: Found }

export class Flesh {
  forms: Prim[] = [];
  private digs: Prim[] = [];
  private creases: Crease[] = [];
  private wedges: Wedge[] = [];
  private reliefs: { fn: (x: number, y: number, z: number) => number; most: number }[] = [];
  private groups: { name: string; k: number }[] = [{ name: 'trunk', k: 0 }];
  private group = 0;
  private mirroring = false;
  /** Where the mesh is finer than its usual cell: an axis, from where to where, how many times. */
  private fines: { axis: 0 | 1 | 2; from: number; to: number; by: number }[] = [];
  /** The side of the mesh's cells, reference units. */
  cell = 0.014;
  /** The leg each limb is of (-1: none), and how far apart two legs are kept: known once the skin is made. */
  private legs: Int16Array | null = null;
  private slit = 0;

  constructor(private skel: Skel) {}

  /** Everything drawn inside is drawn on the left (+X) and again on the right, on that side's bones. */
  both(draw: () => void): void {
    if (this.mirroring) return draw();
    // (inside a limb the other side is a limb too)
    if (this.group && this.groups.length === this.group + 1) this.groups.push({ name: this.groups[this.group].name + "'", k: this.groups[this.group].k });
    this.mirroring = true;
    draw();
    this.mirroring = false;
  }
  /**
   * What is drawn inside joins the trunk (whatever is in no limb) as widely as `k` says and runs into no other limb,
   * however near it is: a leg, a tail that hangs between the legs, a wing.
   */
  limb(name: string, k: number, draw: () => void): void {
    const was = this.group;
    this.groups.push({ name, k });
    this.group = this.groups.length - 1;
    if (this.mirroring) this.groups.push({ name: name + "'", k });
    draw();
    this.group = was;
  }

  private add(q: Omit<Prim, 'c' | 'R' | 'mirror' | 'thin' | 'near' | 'last'>): void {
    const put = (p: Prim, into: Prim[]) => {
      // (who asked for the skin while it was still being drawn sees the rest of it later)
      this.orders.delete(into);
      this.forget();
      // (a sphere round it, to leave out what is far away)
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      let thin = Infinity;
      for (let i = 0; i < p.n; i++) {
        const o = i * NODE, r = Math.max(p.d[o + 9], p.d[o + 10], p.d[o + 11], p.d[o + 14]) * (p.e > 2 ? 1.2 : 1);
        thin = Math.min(thin, p.d[o + 9], p.d[o + 10], p.d[o + 11]);
        for (let a = 0; a < 3; a++) (lo[a] = Math.min(lo[a], p.d[o + a] - r)), (hi[a] = Math.max(hi[a], p.d[o + a] + r));
      }
      p.c = new Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
      p.R = hyp(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
      p.thin = thin;
      into.push(p);
    };
    const into = q.cut === null ? this.forms : this.digs;
    put({ ...q, c: new Vector3(), R: 0, mirror: 1, thin: 0, near: null, last: 0 }, into);
    if (!this.mirroring) return;
    const d = q.d.slice();
    // (the other side: every X the other way, and "to the side" turned with it so that the frame stays a frame)
    for (let i = 0; i < q.n; i++) { const o = i * NODE; d[o] = -d[o]; d[o + 4] = -d[o + 4]; d[o + 5] = -d[o + 5]; d[o + 6] = -d[o + 6]; }
    const bones = q.bones.map((b) => this.skel.index[otherSide(this.skel.names[b])]);
    put({ ...q, d, bones, group: q.group ? q.group + 1 : 0, c: new Vector3(), R: 0, mirror: -1, thin: 0, near: null, last: 0 }, into);
  }

  /** A round or oval limb, neck, trunk or tail through its keys. */
  tube(f: TubeForm, dig?: Dig): void {
    const K = f.keys.length;
    if (!K) throw new Error(`tube ${f.part} has no keys`);
    const R = f.keys.map(({ r }) => (typeof r === 'number' ? [r, r, r] : r.length === 2 ? [r[0], r[1], r[1]] : r));
    if (R.some((r) => r.some((v) => !(v > 0)))) throw new Error(`tube ${f.part}: a width that is not over 0`);
    // a curve through the keys, by how far apart they are: no key is overshot by much, and nothing has a corner
    const per = f.straight || K < 3 ? 3 : 5;
    const ch = f.keys.map(({ p }, i) => [...p, ...R[i]]);
    const gap = (i: number) => Math.max(1e-6, hyp(ch[i + 1][0] - ch[i][0], ch[i + 1][1] - ch[i][1], ch[i + 1][2] - ch[i][2]));
    const slope = (i: number, c: number): number => {
      if (f.straight || K < 3) return 0;
      if (i === 0) return (ch[1][c] - ch[0][c]) / gap(0);
      if (i === K - 1) return (ch[K - 1][c] - ch[K - 2][c]) / gap(K - 2);
      const h0 = gap(i - 1), h1 = gap(i), d0 = (ch[i][c] - ch[i - 1][c]) / h0, d1 = (ch[i + 1][c] - ch[i][c]) / h1;
      if (c >= 3) return d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
      return (d0 * h1 + d1 * h0) / (h0 + h1);
    };
    const at = (i: number, u: number): number[] => {
      const h = gap(i), u2 = u * u, u3 = u2 * u;
      return ch[i].map((a, c) => {
        const b = ch[i + 1][c];
        if (f.straight || K < 3) return a + (b - a) * u;
        return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * h * slope(i, c) + (-2 * u3 + 3 * u2) * b + (u3 - u2) * h * slope(i + 1, c);
      });
    };
    const pts: number[][] = [ch[0]];
    for (let i = 0; i + 1 < K; i++) {
      // as many pieces as the bend and the swelling between two keys need: under 3° from one to the next, or as many as there may be
      let most = 0;
      if (!f.straight && K > 2) {
        const q = [0, 0.25, 0.5, 0.75, 1].map((u) => at(i, u)), h = gap(i) / 4, w = [0, 0, 0, 0, 0, 0];
        for (let j = 0; j < 3; j++) for (let c = 0; c < 6; c++) w[c] += Math.abs(q[j + 2][c] - 2 * q[j + 1][c] + q[j][c]) / h;
        most = Math.max(hyp(w[0], w[1], w[2]), w[3], w[4], w[5]);
      }
      const n = clamp(Math.ceil((most * 4) / 3 / 0.05), 1, per);
      for (let j = 1; j <= n; j++) pts.push(at(i, j / n));
    }
    const total = pts.length;
    const d = new Float64Array(total * NODE), side = new Vector3(...(f.side ?? [1, 0, 0])).normalize(), t = new Vector3(), s = new Vector3(), u = new Vector3();
    const way = [0, 0];
    let len = 0;
    for (let i = 0; i < total; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(total - 1, i + 1)], p = pts[i], o = i * NODE;
      t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      if (t.lengthSq() < 1e-14) t.set(0, 0, 1);
      t.normalize();
      s.copy(side).addScaledVector(t, -side.dot(t));
      if (s.lengthSq() < 1e-4) s.set(0, 1, 0).addScaledVector(t, -t.y);
      s.normalize();
      u.crossVectors(t, s);
      way[0] += u.y;
      way[1] += u.z;
      const step = i < total - 1 ? hyp(pts[i + 1][0] - p[0], pts[i + 1][1] - p[1], pts[i + 1][2] - p[2]) : 0;
      d.set([p[0], p[1], p[2], s.x, s.y, s.z, u.x, u.y, u.z, p[3], p[4], p[5], len, step, Math.max(1e-4, Math.min(p[3], p[4], p[5]) * (f.cap ?? 1))], o);
      len += step;
    }
    // (up is up, whichever way along the tube goes; on one that stands upright, a leg, "up" is its front. One way for all of it, or it is wrung where it leans over)
    if (Math.abs(way[0]) > 0.7 * Math.abs(way[1]) ? way[0] < 0 : way[1] < 0) for (let i = 0; i < total; i++) for (let c = 6; c < 9; c++) d[i * NODE + c] *= -1;
    const bones = f.bones.map((b) => { const i = this.skel.index[b]; if (i === undefined) throw new Error(`tube ${f.part}: no bone ${b}`); return i; });
    const q = { part: f.part, group: this.group, k: f.k ?? 0.03, e: f.e ?? 2, n: total, d, bones, cuts: new Float64Array(0), length: len, cut: dig ? dig.cut : null };
    if (dig) q.k = dig.k ?? 0.006;
    // two bones that follow each other change over at the joint of the one that hangs on the other, and never before the last two did (the end of a hooked tail is near its root)
    const cuts: number[] = [];
    let last = 0;
    for (let i = 0; i + 1 < bones.length; i++) {
      const a = bones[i], b = bones[i + 1], j = this.skel.at[this.skel.isUnder(this.skel.names[a], this.skel.names[b]) ? a : b];
      let best = Infinity, where = 0, wide = 0.02;
      for (let n = 0; n < total - 1; n++) {
        const o = n * NODE, m = o + NODE, dx = d[m] - d[o], dy = d[m + 1] - d[o + 1], dz = d[m + 2] - d[o + 2], l2 = dx * dx + dy * dy + dz * dz || 1;
        const v = clamp(((j.x - d[o]) * dx + (j.y - d[o + 1]) * dy + (j.z - d[o + 2]) * dz) / l2, 0, 1);
        const e = hyp(j.x - d[o] - dx * v, j.y - d[o + 1] - dy * v, j.z - d[o + 2] - dz * v);
        if (e < best && d[o + 12] + d[o + 13] * v >= last - 1e-9) (best = e), (where = d[o + 12] + d[o + 13] * v), (wide = (d[o + 9] + d[o + 10] + d[o + 11]) / 3);
      }
      cuts.push((last = Math.max(last, where)), wide);
    }
    q.cuts = Float64Array.from(cuts);
    this.add(q);
  }

  /** A ball or an egg: a muscle, a cheek, a hump. */
  ball(f: BallForm, dig?: Dig): void {
    const r = typeof f.r === 'number' ? [f.r, f.r, f.r] : f.r, [a, b, c] = (f.turn ?? [0, 0, 0]).map((v) => (v * Math.PI) / 180), x = new Vector3(1, 0, 0), y = new Vector3(0, 1, 0);
    for (const v of [x, y]) v.applyAxisAngle(new Vector3(1, 0, 0), a).applyAxisAngle(new Vector3(0, 1, 0), b).applyAxisAngle(new Vector3(0, 0, 1), c);
    const d = new Float64Array(NODE);
    d.set([...f.at, x.x, x.y, x.z, y.x, y.y, y.z, r[0], r[1], r[1], 0, 0, r[2]]);
    const bone = f.bone === undefined ? [] : [this.skel.index[f.bone]];
    if (bone[0] === undefined && f.bone !== undefined) throw new Error(`ball ${f.part}: no bone ${f.bone}`);
    this.add({ part: f.part, group: this.group, k: dig ? dig.k ?? 0.006 : f.k ?? 0.03, e: 2, n: 1, d, bones: bone, cuts: new Float64Array(0), length: 0, cut: dig ? dig.cut : null });
  }
  /** Dug out of everything: a nostril, an eye's socket, the hollow of an ear. */
  dig(f: (Omit<BallForm, 'part'> | Omit<TubeForm, 'part' | 'bones'>) & Dig): void {
    if ('keys' in f) this.tube({ ...f, part: f.cut, bones: [] }, f);
    else this.ball({ ...f, part: f.cut }, f);
  }

  /**
   * The mouth: a slit from its corners (`corner`, on the middle line, where the lips meet at the cheek) forward to
   * `tip`, cut right across, `open` degrees wide. The animal is drawn with it a little open, which is what lets the lips
   * part; the clips close it by the same angle (`SpeciesDef.jawOpen`). `gap` is how wide it is at the corner: one and
   * a half cells at least. What is above goes with the head, what is below with the jaw (`weigh`).
   */
  mouth(o: { corner: V3; tip: V3; open: number; gap?: number; sag?: number; k?: number }): void {
    this.forget();
    const dy = o.tip[1] - o.corner[1], dz = o.tip[2] - o.corner[2], l = hyp(dy, dz);
    this.wedges.push({ cut: 'mouth', corner: o.corner, dy: dy / l, dz: dz / l, tan: Math.tan((o.open * Math.PI) / 360), gap: (o.gap ?? this.cell * 1.4) / 2, long: l * 1.6, sag: o.sag ?? 0, k: o.k ?? 0.004 });
  }
  /** A line pressed into the skin (`depth` over 0) or raised on it (under 0) along `line`: between two muscles, a wrinkle, a rib, a vein. With `part`, on that form alone. */
  crease(line: V3[], width: number, depth: number, part: string | null = null): void {
    this.forget();
    const put = (s: number) => {
      const pts = Float64Array.from(line.flatMap(([x, y, z]) => [x * s, y, z])), lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < pts.length; i++) (lo[i % 3] = Math.min(lo[i % 3], pts[i] - 2.4 * width)), (hi[i % 3] = Math.max(hi[i % 3], pts[i] + 2.4 * width));
      this.creases.push({ pts, n: line.length, width, depth, lo, hi, part });
    };
    put(1);
    if (this.mirroring) put(-1);
  }
  /** Any other shape laid over the whole skin: how far it stands out at a place (reference units), `most` at the most. Curls of wool, scales, the plates of a shell. */
  relief(fn: (x: number, y: number, z: number) => number, most: number): void {
    this.forget();
    this.reliefs.push({ fn, most });
  }
  /** Finer cells between two places along an axis, `by` times: feet (`y`, 0, 0.08), the head (`z`). The whole slab is finer, so use it where little else is. */
  finer(axis: 'x' | 'y' | 'z', from: number, to: number, by = 2): void {
    this.fines.push({ axis: axis === 'x' ? 0 : axis === 'y' ? 1 : 2, from, to, by });
  }

  private wedge(w: Wedge, x: number, y: number, z: number): number {
    const qy = y - w.corner[1], qz = z - w.corner[2], f = qy * w.dy + qz * w.dz, n = -qy * w.dz + qz * w.dy;
    // along the way, and off it; round at the corner; bowed by `sag`, most of it halfway
    const u = clamp(f / w.long, 0, 1), off = Math.abs(n - w.sag * 4 * u * (1 - u));
    if (f < 0) return hyp(f, n) - w.gap;
    return Math.max((off - w.gap - f * w.tan) / Math.sqrt(1 + w.tan * w.tan), f - w.long);
  }

  /** How far a point is from the skin, by the forms in `list` (all of them if none is given). `skip` leaves out limbs: the trunk alone. */
  at(x: number, y: number, z: number, list: Prim[] = this.forms, trunkOnly = false): number {
    let trunk = Infinity, d = Infinity;
    // (forms come in the order they were drawn, a limb's together)
    for (const q of list) if (!q.group && !(trunk < Infinity && beyond(q, x, y, z, trunk + q.k))) trunk = smin(trunk, away(q, x, y, z, trunk + q.k), q.k);
    d = trunk;
    if (!trunkOnly) {
      let rest = trunk, g = 0, limb = Infinity, one = Infinity, two = Infinity, whose = -1;
      const of = this.grouped(list), { legs } = this;
      for (let i = 0; i <= of.length; i++) {
        const q = of[i];
        if (!q || q.group !== g) {
          if (g) {
            const own = smin(trunk, limb, this.groups[g].k), l = legs ? legs[g] : -1;
            d = smin(d, own, 0.004);
            if (l < 0) rest = Math.min(rest, own);
            else {
              if (l === whose) one = Math.min(one, limb);
              else if (limb < one) (two = one), (one = limb), (whose = l);
              else two = Math.min(two, limb);
            }
          }
          if (!q) break;
          g = q.group;
          limb = Infinity;
        }
        if (!(limb < Infinity && beyond(q, x, y, z, limb + q.k))) limb = smin(limb, away(q, x, y, z, limb + q.k), q.k);
      }
      // (two legs that touch: where one ends and the other begins there is a slit, or the mesh, which sees no gap under a cell,
      // makes them one and a web is drawn out between them at every stride. In the trunk there is none, nor in a tail or a head)
      if (two - one < this.slit) d = Math.max(d, Math.min(this.slit - two + one, rest - 0.004));
    }
    for (const c of this.creases) {
      if (x < c.lo[0] || y < c.lo[1] || z < c.lo[2] || x > c.hi[0] || y > c.hi[1] || z > c.hi[2]) continue;
      let m = Infinity, run = 0, where = 0, whole = 0;
      const p = c.pts;
      for (let i = 0; i + 1 < c.n; i++) {
        const o = i * 3, dx = p[o + 3] - p[o], dy = p[o + 4] - p[o + 1], dz = p[o + 5] - p[o + 2], l2 = dx * dx + dy * dy + dz * dz || 1e-12;
        const t = clamp(((x - p[o]) * dx + (y - p[o + 1]) * dy + (z - p[o + 2]) * dz) / l2, 0, 1), e = hyp(x - p[o] - dx * t, y - p[o + 1] - dy * t, z - p[o + 2] - dz * t), l = Math.sqrt(l2);
        if (e < m) (m = e), (where = run + t * l);
        run += l;
      }
      whole = run || 1;
      // (it runs out at both ends as a pen line does)
      const u = where / whole, taper = Math.pow(Math.max(0, 4 * u * (1 - u)), 0.4), v = m / c.width;
      if (v < 2.4) d += c.depth * taper * Math.exp(-v * v);
    }
    for (const r of this.reliefs) if (Math.abs(d) < r.most * 3 + 0.03) d -= r.fn(x, y, z);
    for (const q of this.digs) {
      if (hyp(x - q.c.x, y - q.c.y, z - q.c.z) > q.R + 0.05) continue;
      d = -smin(-d, away(q, x, y, z, q.k - d), q.k);
    }
    for (const w of this.wedges) d = -smin(-d, this.wedge(w, x, y, z), w.k);
    return d;
  }
  private orders = new WeakMap<Prim[], Prim[]>();
  private grouped(list: Prim[]): Prim[] {
    let o = this.orders.get(list);
    if (!o) this.orders.set(list, (o = list.filter((q) => q.group).sort((a, b) => a.group - b.group)));
    return o;
  }

  /** The way out of the skin at a point. */
  normal(x: number, y: number, z: number, out: Vector3, list?: Prim[], trunkOnly = false, e = 0.0015): Vector3 {
    const a = this.at(x + e, y - e, z - e, list, trunkOnly), b = this.at(x - e, y - e, z + e, list, trunkOnly), c = this.at(x - e, y + e, z - e, list, trunkOnly), d = this.at(x + e, y + e, z + e, list, trunkOnly);
    out.set(a - b - c + d, -a - b + c + d, -a + b - c + d);
    return out.lengthSq() > 1e-20 ? out.normalize() : out.set(0, 1, 0);
  }

  /** How far a point is from each form of a list, and where on it: `weigh` and `placed` read it out of here. */
  private to = { d: new Float64Array(0), s: new Float64Array(0), a: new Float64Array(0), b: new Float64Array(0), c: new Float64Array(0), r: new Float64Array(0), near: 0 };
  /** The place in `list` of the form a point belongs to, or -1. (All of them are measured, near or not: each keeps its nearest piece, `away`.) */
  private nearest(x: number, y: number, z: number, list: Prim[], trunkOnly: boolean): number {
    const n = list.length, { to } = this;
    if (to.d.length < n) for (const k of ['d', 's', 'a', 'b', 'c', 'r'] as const) to[k] = new Float64Array(n);
    // (the trunk, and of the limbs the nearest: a thigh does not take the other thigh along)
    let near = 0, best = Infinity, least = Infinity, at = -1;
    for (let i = 0; i < n; i++) {
      const q = list[i], v = (to.d[i] = away(q, x, y, z));
      (to.s[i] = _hit.s), (to.a[i] = _hit.a), (to.b[i] = _hit.b), (to.c[i] = _hit.c), (to.r[i] = _hit.r);
      if (!trunkOnly && q.group && q.bones.length && v < best) (best = v), (near = q.group);
    }
    for (let i = 0; i < n; i++) { const q = list[i]; if (q.bones.length && (!q.group || (q.group === near && !trunkOnly)) && to.d[i] < least) (least = to.d[i]), (at = i); }
    to.near = near;
    return at;
  }

  /** What bones move a point of the skin, and which form it belongs to: the nearest forms, each by how near it is. `trunkOnly` leaves the limbs out, for a strap round the chest. */
  weigh(x: number, y: number, z: number, out: Skin = new Float32Array(BONE_COUNT), list: Prim[] = this.forms, trunkOnly = false): { skin: Skin; form: Prim | null; s: number; a: number; b: number } {
    out.fill(0);
    const own = this.nearest(x, y, z, list, trunkOnly), { d: ds, s: ss, near } = this.to;
    if (own < 0) return { skin: out, form: null, s: 0, a: 0, b: 0 };
    const form = list[own], least = ds[own], s = ss[own], a = this.to.a[own], b = this.to.b[own];
    for (let i = 0; i < list.length; i++) {
      const q = list[i];
      if (!q.bones.length || (q.group && (q.group !== near || trunkOnly))) continue;
      const wide = 0.7 * Math.max(q.k, form.k, q.group !== form.group ? this.groups[Math.max(q.group, form.group)].k : 0) + 0.004, h = 1 - (ds[i] - least) / wide;
      if (h <= 0) continue;
      const w = h * h;
      let left = w;
      for (let n = 0; n < q.bones.length - 1; n++) {
        const c = q.cuts[n * 2], r = Math.min(q.cuts[n * 2 + 1], q.length * 0.4), v = smoothstep(c - r, c + r, ss[i]), take = left * (1 - v);
        out[q.bones[n]] += take;
        left -= take;
      }
      out[q.bones[q.bones.length - 1]] += left;
    }
    // over a mouth is head, under it is jaw
    const jaw = this.skel.roles.jaw;
    if (jaw) {
      const J = this.skel.index[jaw], H = this.skel.index[this.skel.roles.head];
      for (const m of this.wedges) {
        const qy = y - m.corner[1], qz = z - m.corner[2], f = qy * m.dy + qz * m.dz, n = qy * m.dz - qz * m.dy, u = clamp(f / m.long, 0, 1);
        const both = out[J] + out[H], w = smoothstep(-2.4 * m.gap - 0.02, m.gap + 0.01, f);
        const low = n + m.sag * 4 * u * (1 - u) < 0 ? 1 : 0;
        out[J] = out[J] * (1 - w) + both * low * w;
        out[H] = both - out[J];
      }
    }
    let sum = 0;
    for (let i = 0; i < BONE_COUNT; i++) sum += out[i];
    for (let i = 0; i < BONE_COUNT; i++) out[i] /= sum || 1;
    return { skin: out, form, s, a, b };
  }

  /** What is dug out at a point of the skin, if that is what made it. */
  dug(x: number, y: number, z: number): string | null {
    const tol = this.cell * 0.35;
    for (const w of this.wedges) if (Math.abs(this.wedge(w, x, y, z)) < tol) return w.cut;
    for (const q of this.digs) if (hyp(x - q.c.x, y - q.c.y, z - q.c.z) < q.R + tol && Math.abs(away(q, x, y, z)) < tol) return q.cut;
    return null;
  }

  /** The same for a point of the painted skin, to a hair: in what is dug, or on the skin beside it. (`dug` knows it for a vertex, and a line between vertices is the teeth of a saw.) */
  cutAt(x: number, y: number, z: number): string | null {
    const tol = this.cell * 0.22;
    for (const w of this.wedges) if (this.wedge(w, x, y, z) < tol) return w.cut;
    for (const q of this.digs) if (hyp(x - q.c.x, y - q.c.y, z - q.c.z) < q.R + tol && away(q, x, y, z) < tol) return q.cut;
    return null;
  }

  private asked = new Map<number, Asked[]>();
  private measured: [Prim[], Prim[]] | null = null;
  /** Lets go of what `again` has kept: the flesh is another from here on, or the animal is done. */
  forget(): void {
    this.asked.clear();
    this.measured = null;
  }
  /**
   * What was found before for the same question. Plates share their corners, and a strap puts each of them back on the skin; the line of
   * the back is asked for by whatever lies on it. How a search goes on after its first step hangs on what is asked (`ask`, with
   * what that step measured) and on every form's `last`: where all of that is as it was, so is the rest, and each `last` goes where it went.
   */
  private again(ask: number[], trunkOnly: boolean, go: () => Found): Found {
    const of = (this.measured ??= [[...this.forms, ...this.digs], [...this.forms.filter((q) => !q.group), ...this.digs]])[trunkOnly ? 1 : 0], n = of.length;
    let key = 0;
    for (let i = 0; i < ask.length; i++) key = key * 31.7 + ask[i];
    const all = this.asked.get(key) ?? [];
    for (const w of all) {
      let same = w.ask.length === ask.length;
      for (let i = 0; same && i < ask.length; i++) same = Object.is(w.ask[i], ask[i]);
      for (let i = 0; same && i < n; i++) same = w.from[i] === of[i].last;
      if (!same) continue;
      for (let i = 0; i < n; i++) of[i].last = w.to[i];
      return { p: w.found.p && w.found.p.clone(), n: w.found.n && w.found.n.clone() };
    }
    const lasts = () => { const a = new Uint16Array(n); for (let i = 0; i < n; i++) a[i] = of[i].last; return a; }, from = lasts(), found = go();
    if (!all.length) this.asked.set(key, all);
    if (all.length < 8) all.push({ ask, from, to: lasts(), found: { p: found.p && found.p.clone(), n: found.n && found.n.clone() } });
    return found;
  }

  /** The first place out of the body on the way from `from` (inside it) along `dir`; or, from outside, the first place on it. Null if there is none within `far`. */
  hit(from: V3 | Vector3, dir: V3 | Vector3, far = 2, trunkOnly = false): Vector3 | null {
    const o = Array.isArray(from) ? new Vector3(...from) : from, v = (Array.isArray(dir) ? new Vector3(...dir) : dir.clone()).normalize(), p = new Vector3();
    const f = (t: number) => (p.copy(o).addScaledVector(v, t), this.at(p.x, p.y, p.z, this.forms, trunkOnly));
    let t = 0, was = 0, d = f(0);
    const inside = d < 0;
    return this.again([o.x, o.y, o.z, d, v.x, v.y, v.z, far, trunkOnly ? 1 : 0], trunkOnly, () => {
      for (let i = 0; i < 400 && t < far; i++) {
        was = t;
        t += Math.max(0.002, Math.min(0.02, Math.abs(d) * 0.7));
        if ((d = f(t)) < 0 !== inside) {
          for (let k = 0; k < 18; k++) { const m = (was + t) / 2; if (f(m) < 0 === inside) was = m; else t = m; }
          return f(t), { p: p.clone(), n: null };
        }
      }
      return { p: null, n: null };
    }).p;
  }
  /** The nearest place of the skin to a point, and the way out there. */
  onto(q: V3 | Vector3, trunkOnly = false): { p: Vector3; n: Vector3 } {
    const p = Array.isArray(q) ? new Vector3(...q) : q.clone(), n = new Vector3();
    let d = this.at(p.x, p.y, p.z, this.forms, trunkOnly);
    return this.again([p.x, p.y, p.z, d, trunkOnly ? 1 : 0], trunkOnly, () => {
      for (let i = 0; i < 24; i++) {
        if (i) d = this.at(p.x, p.y, p.z, this.forms, trunkOnly);
        this.normal(p.x, p.y, p.z, n, undefined, trunkOnly);
        p.addScaledVector(n, -clamp(d, -0.05, 0.05) * 0.9);
        if (Math.abs(d) < 1e-5) break;
      }
      return { p, n: this.normal(p.x, p.y, p.z, n, undefined, trunkOnly) };
    }) as { p: Vector3; n: Vector3 };
  }

  /** The skin as one mesh. `detail` 1 is as drawn; 0.5 has cells twice as big. `made` is the mesh of the very same forms and detail, from before: then nothing is measured, and all is as if it had been. */
  mesh(detail = 1, made?: FleshMesh | null): FleshMesh {
    if (!this.forms.length) throw new Error('an animal with no flesh');
    const of = this.skel.names.map((_, b) => { for (let i = b; i >= 0; i = this.skel.parent[i]) { const n = this.skel.names[i], l = this.skel.legs.findIndex((e) => e.toe === n || e.bones.includes(n)); if (l >= 0) return l; } return -1; });
    this.legs = new Int16Array(this.groups.length).fill(-1);
    for (const q of this.forms) if (q.group) this.legs[q.group] = Math.max(this.legs[q.group], ...q.bones.map((b) => of[b]));
    const cell = this.cell / Math.max(0.15, detail), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], more = this.reliefs.reduce((a, r) => a + r.most, 0) + this.creases.reduce((a, c) => Math.max(a, -c.depth), 0);
    // (as wide as the full mesh needs it: a coarse one would lose a thin leg to it)
    this.slit = 1.5 * Math.min(cell, this.cell);
    this.forget();
    if (made) {
      [...this.forms, ...this.digs].forEach((q, i) => (q.last = made.last[i]));
      return made;
    }
    for (const q of this.forms)
      for (let i = 0; i < q.n; i++) {
        const o = i * NODE, r = Math.max(q.d[o + 9], q.d[o + 10], q.d[o + 11], q.d[o + 14]) * (q.e > 2 ? 1.15 : 1);
        for (let a = 0; a < 3; a++) (lo[a] = Math.min(lo[a], q.d[o + a] - r)), (hi[a] = Math.max(hi[a], q.d[o + a] + r));
      }
    const pad = 2.5 * cell + more + 0.02;
    // the lines of the grid along each axis, closer together where it is to be finer
    const axis = (a: 0 | 1 | 2): Float64Array => {
      const out = [lo[a] - pad], size = (v: number) => { let s = cell; for (const f of this.fines) if (f.axis === a && v >= f.from - cell && v <= f.to) s = Math.min(s, cell / f.by); return s; };
      while (out[out.length - 1] < hi[a] + pad) {
        const v = out[out.length - 1], last = out.length > 1 ? v - out[out.length - 2] : size(v);
        // (from one size to the other in steps, or cells on the way are slivers)
        out.push(v + clamp(size(v), last / 1.35, last * 1.35));
      }
      return Float64Array.from(out);
    };
    // the two halves of the body get the same mesh: x runs out from the middle both ways
    const X = (() => {
      const w = Math.max(Math.abs(lo[0]), Math.abs(hi[0])) + pad, out = [0];
      const size = (v: number) => { let s = cell; for (const f of this.fines) if (f.axis === 0 && v >= f.from - cell && v <= f.to) s = Math.min(s, cell / f.by); return s; };
      while (out[out.length - 1] < w) { const v = out[out.length - 1], last = out.length > 1 ? v - out[out.length - 2] : size(v); out.push(v + clamp(size(v), last / 1.35, last * 1.35)); }
      return Float64Array.from([...out.slice(1).reverse().map((v) => -v), ...out]);
    })();
    const Y = axis(1), Z = axis(2), nx = X.length, ny = Y.length, nz = Z.length;
    if (nx * ny * nz > 40e6) throw new Error(`a grid of ${nx} × ${ny} × ${nz}: the cells (${cell}) are too small for the animal, which should be about 1 long`);
    const V = new Float32Array(nx * ny * nz).fill(1), at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
    const B = 4, bx = Math.ceil((nx - 1) / B), by = Math.ceil((ny - 1) / B), bz = Math.ceil((nz - 1) / B), lists: (Prim[] | null)[] = new Array(bx * by * bz).fill(null), done = new Uint8Array(nx * ny * nz);
    // block by block: what is far from the skin is not looked at, and near it only the forms that reach there
    for (let c = 0; c < bz; c++)
      for (let b = 0; b < by; b++)
        for (let a = 0; a < bx; a++) {
          const i0 = a * B, j0 = b * B, k0 = c * B, i1 = Math.min(nx - 1, i0 + B), j1 = Math.min(ny - 1, j0 + B), k1 = Math.min(nz - 1, k0 + B);
          const x = (X[i0] + X[i1]) / 2, y = (Y[j0] + Y[j1]) / 2, z = (Z[k0] + Z[k1]) / 2, R = hyp(X[i1] - X[i0], Y[j1] - Y[j0], Z[k1] - Z[k0]) / 2;
          const list: Prim[] = [];
          let deep = Infinity;
          for (const q of this.forms) {
            const reach = Math.max(q.k, this.groups[q.group].k) + more + 0.01;
            if (hyp(x - q.c.x, y - q.c.y, z - q.c.z) > q.R + R + reach) continue;
            const d = away(q, x, y, z);
            if (d < R * 1.6 + reach) list.push(q);
            deep = Math.min(deep, d);
          }
          if (!list.length) continue;
          const dug = this.digs.some((q) => hyp(x - q.c.x, y - q.c.y, z - q.c.z) < q.R + R + 0.02) || this.wedges.some((w) => this.wedge(w, x, y, z) < R * 1.5);
          if (deep < -(R * 2.2 + more + 0.03) && !dug) {
            // all inside
            for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!done[at(i, j, k)]) V[at(i, j, k)] = -1;
            continue;
          }
          // (near a form is not always near the skin: where forms run together, and along the way to a neighbour)
          const mid = this.at(x, y, z, list);
          if (Math.abs(mid) > R * 1.7 + more + 0.012) {
            if (mid < 0) for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!done[at(i, j, k)]) V[at(i, j, k)] = -1;
            continue;
          }
          lists[a + bx * (b + by * c)] = list;
          for (let k = k0; k <= k1; k++)
            for (let j = j0; j <= j1; j++)
              for (let i = i0; i <= i1; i++) {
                const n = at(i, j, k);
                if (done[n]) continue;
                done[n] = 1;
                let v = this.at(X[i], Y[j], Z[k], list);
                if (Math.abs(v) < 1e-9) v = 1e-9;
                V[n] = v;
              }
        }
    // one vertex in every cell the skin goes through
    const cellOf = new Int32Array(nx * ny * nz).fill(-1), P: number[] = [], from: number[] = [];
    for (let k = 0; k < nz - 1; k++)
      for (let j = 0; j < ny - 1; j++)
        for (let i = 0; i < nx - 1; i++) {
          const list = lists[Math.floor(i / B) + bx * (Math.floor(j / B) + by * Math.floor(k / B))];
          if (!list) continue;
          let sx = 0, sy = 0, sz = 0, n = 0;
          const edge = (i0: number, j0: number, k0: number, i1: number, j1: number, k1: number) => {
            const a = V[at(i0, j0, k0)], b = V[at(i1, j1, k1)];
            if (a < 0 === b < 0) return;
            const t = a / (a - b);
            sx += X[i0] + (X[i1] - X[i0]) * t;
            sy += Y[j0] + (Y[j1] - Y[j0]) * t;
            sz += Z[k0] + (Z[k1] - Z[k0]) * t;
            n++;
          };
          for (let q = 0; q < 4; q++) {
            const u = q & 1, v = q >> 1;
            edge(i, j + u, k + v, i + 1, j + u, k + v);
            edge(i + u, j, k + v, i + u, j + 1, k + v);
            edge(i + u, j + v, k, i + u, j + v, k + 1);
          }
          if (!n) continue;
          cellOf[at(i, j, k)] = P.length / 3;
          P.push(sx / n, sy / n, sz / n);
          from.push(Math.floor(i / B) + bx * (Math.floor(j / B) + by * Math.floor(k / B)));
        }
    // and four of them round every edge of the grid it crosses
    const quads: number[] = [];
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) quads.push(a, d, c, b); else quads.push(a, b, c, d); };
    for (let k = 1; k < nz - 1; k++)
      for (let j = 1; j < ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const v = V[at(i, j, k)] < 0;
          if (v !== V[at(i + 1, j, k)] < 0) quad(cellOf[at(i, j - 1, k - 1)], cellOf[at(i, j, k - 1)], cellOf[at(i, j, k)], cellOf[at(i, j - 1, k)], !v);
          if (v !== V[at(i, j + 1, k)] < 0) quad(cellOf[at(i - 1, j, k - 1)], cellOf[at(i - 1, j, k)], cellOf[at(i, j, k)], cellOf[at(i, j, k - 1)], !v);
          if (v !== V[at(i, j, k + 1)] < 0) quad(cellOf[at(i - 1, j - 1, k)], cellOf[at(i, j - 1, k)], cellOf[at(i, j, k)], cellOf[at(i - 1, j, k)], !v);
        }
    const nv = P.length / 3, pos = Float64Array.from(P), n = new Vector3();
    const settle = (times: number) => {
      for (let v = 0; v < nv; v++) {
        const o = v * 3, list = lists[from[v]]!;
        for (let t = 0; t < times; t++) {
          const d = this.at(pos[o], pos[o + 1], pos[o + 2], list);
          if (Math.abs(d) < cell * 0.002) break;
          this.normal(pos[o], pos[o + 1], pos[o + 2], n, list);
          const m = clamp(d, -cell * 0.5, cell * 0.5);
          pos[o] -= n.x * m; pos[o + 1] -= n.y * m; pos[o + 2] -= n.z * m;
        }
      }
    };
    settle(2);
    // the vertices even out along the skin, and are put back on it
    const sum = new Float64Array(nv * 3), cnt = new Uint8Array(nv);
    for (let pass = 0; pass < 2; pass++) {
      sum.fill(0);
      cnt.fill(0);
      for (let q = 0; q < quads.length; q += 4)
        for (let e = 0; e < 4; e++) {
          const a = quads[q + e], b = quads[q + ((e + 1) & 3)];
          for (let c = 0; c < 3; c++) (sum[a * 3 + c] += pos[b * 3 + c]), (sum[b * 3 + c] += pos[a * 3 + c]);
          cnt[a]++;
          cnt[b]++;
        }
      for (let v = 0; v < nv; v++) if (cnt[v]) for (let c = 0; c < 3; c++) pos[v * 3 + c] += 0.5 * (sum[v * 3 + c] / cnt[v] - pos[v * 3 + c]);
      settle(pass ? 2 : 1);
    }
    // (what is loose inside, a bubble between two forms, is left out: only the piece that the most vertices are of)
    const root = new Int32Array(nv).map((_, i) => i), find = (a: number): number => { while (root[a] !== a) a = root[a] = root[root[a]]; return a; };
    for (let q = 0; q < quads.length; q += 4) for (let e = 1; e < 4; e++) root[find(quads[q + e])] = find(quads[q]);
    const size = new Map<number, number>();
    for (let v = 0; v < nv; v++) size.set(find(v), (size.get(find(v)) ?? 0) + 1);
    const most = Math.max(...size.values()), keep = new Int32Array(nv).fill(-1);
    let kept = 0;
    for (let v = 0; v < nv; v++) if (size.get(find(v))! > most * 0.02) keep[v] = kept++;
    const idx: number[] = [], pick = (a: number, b: number) => { const x = pos[a * 3] - pos[b * 3], y = pos[a * 3 + 1] - pos[b * 3 + 1], z = pos[a * 3 + 2] - pos[b * 3 + 2]; return x * x + y * y + z * z; };
    for (let q = 0; q < quads.length; q += 4) {
      const [a, b, c, d] = [quads[q], quads[q + 1], quads[q + 2], quads[q + 3]];
      if (keep[a] < 0) continue;
      if (pick(a, c) <= pick(b, d)) idx.push(keep[a], keep[b], keep[c], keep[a], keep[c], keep[d]);
      else idx.push(keep[a], keep[b], keep[d], keep[b], keep[c], keep[d]);
    }
    const out: FleshMesh = { pos: new Float32Array(kept * 3), nor: new Float32Array(kept * 3), idx: Uint32Array.from(idx), si: new Uint16Array(kept * 4), sw: new Float32Array(kept * 4), form: new Uint16Array(kept), dug: new Uint8Array(kept), cuts: [...new Set([...this.wedges.map((w) => w.cut), ...this.digs.map((q) => q.cut!)])], last: new Uint16Array(this.forms.length + this.digs.length) };
    const skin = new Float32Array(BONE_COUNT), ix = new Map(this.forms.map((q, i) => [q, i]));
    for (let v = 0; v < nv; v++) {
      const w = keep[v];
      if (w < 0) continue;
      const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], list = lists[from[v]]!;
      out.pos.set([x, y, z], w * 3);
      this.normal(x, y, z, n, list);
      out.nor.set([n.x, n.y, n.z], w * 3);
      const { form } = this.weigh(x, y, z, skin, list);
      out.form[w] = form ? ix.get(form)! : 0;
      strongest(skin, out.si, out.sw, w * 4);
      const cut = this.dug(x, y, z);
      out.dug[w] = cut === null ? 0 : 1 + out.cuts.indexOf(cut);
    }
    out.last.set([...this.forms, ...this.digs].map((q) => q.last));
    return out;
  }

  /** Where a point lies on a form: its part, how far along it (0 to 1, and in units), and the angle round it (0 to its own side, 90 up). */
  place(form: number, x: number, y: number, z: number, out: Place = {} as Place): Place {
    const q = this.forms[form];
    away(q, x, y, z);
    return this.told(q, x, out);
  }
  /** The same for the form a point belongs to (`weigh`), if it belongs to any. */
  placed(x: number, y: number, z: number, out: Place): void {
    const i = this.nearest(x, y, z, this.forms, false), { to } = this;
    if (i < 0) return;
    (_hit.s = to.s[i]), (_hit.a = to.a[i]), (_hit.b = to.b[i]), (_hit.c = to.c[i]), (_hit.r = to.r[i]);
    this.told(this.forms[i], x, out);
  }
  private told(q: Prim, x: number, out: Place): Place {
    out.part = q.part;
    out.s = q.length ? _hit.s / q.length : 0;
    out.along = _hit.s;
    out.round = (Math.atan2(_hit.b, Math.abs(_hit.a)) * 180) / Math.PI;
    out.wide = hyp(_hit.a, _hit.b);
    out.past = _hit.c;
    out.girth = _hit.r;
    out.side = q.group ? q.mirror : x < 0 ? -1 : 1;
    return out;
  }
}

/** The four strongest bones of a point. */
export function strongest(s: Skin, si: Uint16Array | number[], sw: Float32Array | number[], o: number): void {
  let sum = 0;
  const used: number[] = [];
  for (let k = 0; k < 4; k++) {
    let b = 0, w = 0;
    for (let i = 0; i < BONE_COUNT; i++) if (s[i] > w && !used.includes(i)) (w = s[i]), (b = i);
    used.push(b);
    si[o + k] = w > 0.004 ? b : 0;
    sw[o + k] = w > 0.004 ? w : 0;
    sum += sw[o + k];
  }
  for (let k = 0; k < 4; k++) sw[o + k] /= sum || 1;
}
