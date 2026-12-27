/**
 * A fine mesh cut down to big triangles. Edges are drawn together one at a time, always onto a corner that was there:
 * so whatever a corner carries (its bones, what a face shape does to it) goes on being true of it, and nothing has to
 * be worked out again. Which edge goes next is told by how long it is against the length wanted there, and by how far
 * the surface would come away from where it was (the sum of the planes a corner stands for).
 *
 * This is the mesh, as it is however big its triangles are to be. The lists are somebody else's, and are not to change for as long as it is cut.
 */
export interface Whole {
  /** Corners, three numbers each, and triangles over them. */
  pos: ArrayLike<number>;
  idx: ArrayLike<number>;
  /** By corner: which way the smooth surface faces there. A triangle never ends up facing away from it. */
  nor: ArrayLike<number>;
  /** By triangle: what it is part of. The line between two of these holds, as an open edge does. */
  region: ArrayLike<number>;
  /** What is added up over the corners each one takes in (`parts` numbers a corner), by the surface they stand for. */
  sums?: Float64Array;
  parts?: number;
  /** By corner: 1 for cloth that hangs free of the body. */
  hangs?: ArrayLike<number> | null;
  /** By corner: the four bones it hangs on, and how much on each. Two that move apart are not drawn together over one flat side. */
  si?: ArrayLike<number>;
  sw?: ArrayLike<number>;
  /** By corner, 0 to 3: two that lie in one place and have different numbers are not one (the lips of a closed mouth, which opens). */
  apart?: Uint8Array | null;
  /** Corners inside a flat stretch may be put in the middle of those round them, so that sides come out alike (`Pieces.pos`). */
  even?: Uint8Array | null;
  /** By corner: which way hair runs there, one long, or nothing. Triangles are longer that way, by `STRETCH`. */
  runs?: Float32Array | null;
}
/** How it is to be cut this time. */
export interface Wanted {
  /** By triangle: 1 for one that is not there. */
  out?: Uint8Array;
  /** By corner: how long an edge is to be there, and how far the surface may come away from where it was. */
  size: Float32Array;
  give: Float32Array;
  /** By corner: how thin a triangle may be made there, where that is thinner than usual (1 for even sides): what is narrow has room for no other. */
  slim?: Float32Array;
  /** By corner: 1 for one that stays whatever happens. */
  pin: Uint8Array;
  /** By corner: 1 for one that is seen. A corner that takes in one that is seen is seen. */
  seen: Uint8Array;
  /** For a figure further off: how many times bigger the triangles are to be made next, once they are as big as `size` says, and so on. The corners of each step are some of those of the one before. */
  steps?: number[];
  /** Whether what hangs together and has no corner that is seen is cut as well. */
  all?: boolean;
}
export interface Pieces {
  /** Triangles that are left, by the corners of the mesh that was given, and the region of each. What hangs together and has no corner that is seen is not among them, unless `all` was asked for. */
  tri: number[];
  region: number[];
  /** Where the corners are now, where any was put elsewhere. */
  pos: ArrayLike<number>;
  /** What was added up, and what is seen, by the corners that are left. */
  sums: Float64Array;
  seen: Uint8Array;
}

/** How many planes a corner's error is kept as: a symmetrical 4 by 4, and the surface it was summed over. */
const Q = 11;
/** Past so many times the length wanted no edge is made. */
const LONGEST = 1.7;
/** How much of the weight of one end of an edge may hang elsewhere than the other's: 2 is all of it. Cloth that hangs lies in layers,
 *  and those part where a side of one goes straight from one leg to the other and a side of the next does not. */
const SPREAD = 0.8, HANGS = 0.55;
/** A triangle turns by no more than this while its corner is moved (a cosine). */
const TURN = 0.25;
/** How far a corner may leave the planes it lies in while it is put in the middle of its neighbours: a share of the length wanted. */
const EVEN = 0.05;
/** In a fold a length along it counts for so little of itself (the square of it, taken from 1): 2.2 times as long is as good as even. */
const STRETCH = 0.79;
/** Corners nearer each other than such a share of the length wanted are as good as one. */
const CRUMB = 0.12;
/** A triangle goes at least so far with the smooth surface it stands for (a cosine); of a figure further off, by so much less. */
const FACES = 0.3;

/** Which corner went into which, one after another; what went before these is in the list they stand behind. */
interface Gone { before: Gone | null; pairs: number[] }
/** What was said of the corners and triangles of a mesh, corners in one place taken together. */
interface Said { size: Float32Array; give: Float32Array; slim: Float32Array; pin: Uint8Array; out: Uint8Array | null }
interface Kept {
  /** How many steps past the first it is, and which; the stretches it has, and what was said of them. */
  steps: number[];
  mine: Uint8Array;
  said: Said;
  stage: Stage;
}

/** A mesh, or some of its stretches, on the way from fine to big: the corners and triangles that are left, in the order they had. */
class Stage {
  /** By corner all that is asked of it while its neighbours are weighed, and its place in the mesh (`who`). */
  p: Float64Array;
  n: Float32Array;
  run: Float32Array;
  sw: Float32Array;
  si: Uint16Array;
  size: Float32Array;
  give: Float32Array;
  slim: Float32Array;
  pin: Uint8Array;
  hangs: Uint8Array;
  even: Uint8Array;
  who: Int32Array;
  err: Float64Array;
  T: Int32Array;
  R: Int32Array;
  id: Int32Array;
  /** For each corner the triangles on it, in the order they came there: all of them in one list (`pool`, so much of it taken as `top` says), each with a little room to grow, and moved to its end when that is full. */
  pool: Int32Array;
  top = 0;
  from: Int32Array;
  many: Int32Array;
  room: Int32Array;
  further = 1;
  gone: Gone | null = null;

  constructor(readonly nv: number, readonly nt: number) {
    this.p = new Float64Array(nv * 3), this.n = new Float32Array(nv * 3), this.run = new Float32Array(nv * 3), this.sw = new Float32Array(nv * 4), this.si = new Uint16Array(nv * 4);
    this.size = new Float32Array(nv), this.give = new Float32Array(nv), this.slim = new Float32Array(nv), this.pin = new Uint8Array(nv), this.hangs = new Uint8Array(nv), this.even = new Uint8Array(nv), this.who = new Int32Array(nv);
    this.err = new Float64Array(nv * Q), this.T = new Int32Array(nt * 3), this.R = new Int32Array(nt), this.id = new Int32Array(nt);
    // (three corners a triangle, and room for two more at each corner)
    this.pool = new Int32Array(nt * 3 + nv * 2), this.from = new Int32Array(nv), this.many = new Int32Array(nv), this.room = new Int32Array(nv);
  }
  add(v: number, t: number): void {
    const m = this.many[v];
    if (m === this.room[v]) {
      const room = (this.room[v] = 2 * m + 2), from = this.top;
      if ((this.top += room) > this.pool.length) { const more = new Int32Array(Math.max(2 * this.pool.length, this.top)); more.set(this.pool), (this.pool = more); }
      this.pool.copyWithin(from, this.from[v], this.from[v] + m), (this.from[v] = from);
    }
    this.pool[this.from[v] + m] = t, this.many[v]++;
  }
  drop(v: number, t: number): void {
    const { pool } = this, end = this.from[v] + --this.many[v];
    let k = this.from[v];
    while (pool[k] !== t) k++;
    for (; k < end; k++) pool[k] = pool[k + 1];
  }
  /** The lists by corner, laid out for the triangles as they are. */
  lay(): void {
    const { T, room, from, many, pool, nv } = this;
    room.fill(2), many.fill(0);
    for (let i = 0; i < T.length; i++) room[T[i]]++;
    this.top = 0;
    for (let v = 0; v < nv; v++) from[v] = this.top, this.top += room[v];
    for (let i = 0; i < T.length; i++) { const v = T[i]; pool[from[v] + many[v]++] = (i / 3) | 0; }
  }
  /** The same without what has gone, and without the stretches that are not `mine`. */
  packed(of: Int32Array, mine: Uint8Array): Stage {
    const { nv, nt, many, who, T, R } = this, to = new Int32Array(nv).fill(-1), is = new Int32Array(nt).fill(-1);
    let left = 0, tris = 0;
    for (let v = 0; v < nv; v++) if (many[v] && mine[of[who[v]]]) to[v] = left++;
    // (a triangle that has gone is on none of its corners)
    for (let t = 0; t < nt; t++) if (R[t] >= 0 && to[T[t * 3]] >= 0) is[t] = tris++;
    const s = new Stage(left, tris);
    s.further = this.further, s.gone = this.gone;
    for (let v = 0; v < nv; v++) {
      const w = to[v];
      if (w < 0) continue;
      for (let q = 0; q < 3; q++) (s.p[w * 3 + q] = this.p[v * 3 + q]), (s.n[w * 3 + q] = this.n[v * 3 + q]), (s.run[w * 3 + q] = this.run[v * 3 + q]);
      for (let q = 0; q < 4; q++) (s.sw[w * 4 + q] = this.sw[v * 4 + q]), (s.si[w * 4 + q] = this.si[v * 4 + q]);
      for (let q = 0; q < Q; q++) s.err[w * Q + q] = this.err[v * Q + q];
      s.size[w] = this.size[v], s.give[w] = this.give[v], s.slim[w] = this.slim[v], s.pin[w] = this.pin[v], s.hangs[w] = this.hangs[v], s.even[w] = this.even[v], s.who[w] = who[v];
      const from = (s.from[w] = s.top);
      s.many[w] = many[v], s.room[w] = many[v] + 2, s.top += s.room[w];
      for (let k = 0; k < many[v]; k++) s.pool[from + k] = is[this.pool[this.from[v] + k]];
    }
    for (let t = 0; t < nt; t++) {
      const n = is[t];
      if (n < 0) continue;
      s.R[n] = R[t], s.id[n] = this.id[t];
      for (let k = 0; k < 3; k++) s.T[n * 3 + k] = to[T[t * 3 + k]];
    }
    return s;
  }
  /** Another like it, to be cut on: what a cut leaves as it is, the two have in common. */
  copy(): Stage {
    const s: Stage = Object.assign(Object.create(Stage.prototype), this);
    for (const k of ['p', 'size', 'give', 'err', 'T', 'R', 'pool', 'from', 'many', 'room'] as const) (s as unknown as Record<string, unknown>)[k] = this[k].slice();
    return s;
  }
}

/** By corner, how much of what was worked out for it holds for as long as the triangles on it do (`Work.sure`). */
const enum Sure { not, sure, clear }

/** A stage while it is cut. */
class Work {
  nx = 0;
  ny = 0;
  nz = 0;
  /** By corner: the stamp of what was last worked out for it, where it would go and at what cost, and a mark for walks round it. */
  private stamp: Int32Array;
  private onto: Int32Array;
  private mark: Int32Array;
  private cost: Float64Array;
  /**
   * By corner, how much of that holds for as long as the triangles on it do: nothing, where a way was left out that had
   * been tried; all of it; or all of it, there being no line that holds at the corner and no other way as good, so that
   * where one corner round it takes the place of another only those two need be looked at.
   */
  private sure: Uint8Array;
  private tick = 0;
  /** The next to go is on top: a heap of corners by what their going costs, each with the stamp it had when that was worked out. */
  private costs: number[] = [];
  private whose: number[] = [];
  private when: number[] = [];
  /** The corners beside another: which, on how many triangles of its, the region of the last, and whether two differ. */
  private near = new Int32Array(64);
  private times = new Int32Array(64);
  private regions = new Int32Array(64);
  private mixed = new Uint8Array(64);
  private longs = new Float64Array(64);

  constructor(private s: Stage, private runs: boolean) {
    this.stamp = new Int32Array(s.nv), this.onto = new Int32Array(s.nv).fill(-1), this.mark = new Int32Array(s.nv), this.cost = new Float64Array(s.nv), this.sure = new Uint8Array(s.nv);
  }

  private on(t: number, v: number): boolean { const { T } = this.s; return T[t * 3] === v || T[t * 3 + 1] === v || T[t * 3 + 2] === v; }

  /** The unit normal of a triangle into `nx`, `ny` and `nz`; gives back twice its area. */
  facing(a: number, b: number, c: number): number {
    const { p } = this.s, ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2];
    const ux = p[b * 3] - ax, uy = p[b * 3 + 1] - ay, uz = p[b * 3 + 2] - az, vx = p[c * 3] - ax, vy = p[c * 3 + 1] - ay, vz = p[c * 3 + 2] - az;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z);
    if (l > 1e-14) (this.nx = x / l), (this.ny = y / l), (this.nz = z / l);
    else this.nx = this.ny = this.nz = 0;
    return l;
  }
  plane(v: number, x: number, y: number, z: number, d: number, w: number): void {
    const { err } = this.s, o = v * Q;
    err[o] += w * x * x; err[o + 1] += w * x * y; err[o + 2] += w * x * z; err[o + 3] += w * x * d;
    err[o + 4] += w * y * y; err[o + 5] += w * y * z; err[o + 6] += w * y * d;
    err[o + 7] += w * z * z; err[o + 8] += w * z * d;
    err[o + 9] += w * d * d;
  }
  /** Whether an edge is a line that holds: an open edge, one between two regions, or one where more than two triangles meet. */
  held(a: number, b: number): boolean {
    const { pool, R, from, many } = this.s;
    let count = 0, was = -1, mixed = false;
    for (let i = from[a], e = i + many[a]; i < e; i++) {
      const t = pool[i];
      if (!this.on(t, b)) continue;
      count++;
      if (was >= 0 && was !== R[t]) mixed = true;
      was = R[t];
    }
    return count !== 2 || mixed;
  }
  /** Every corner round a corner into `near`, with what tells whether the edge to it holds, in one walk; gives back how many there are. */
  private look(u: number): number {
    const { pool, R, T, from, many } = this.s;
    if (this.near.length < 2 * many[u]) { const n = 4 * many[u]; this.near = new Int32Array(n), this.times = new Int32Array(n), this.regions = new Int32Array(n), this.mixed = new Uint8Array(n); }
    const { near, times, regions, mixed } = this;
    let n = 0;
    for (let i = from[u], e = i + many[u]; i < e; i++) {
      const t = pool[i], region = R[t];
      for (let k = t * 3; k < t * 3 + 3; k++) {
        const c = T[k];
        if (c === u) continue;
        let j = 0;
        while (j < n && near[j] !== c) j++;
        if (j === n) (near[n] = c), (times[n] = 1), (regions[n] = region), (mixed[n++] = 0);
        else if ((times[j]++, regions[j] !== region)) (mixed[j] = 1), (regions[j] = region);
      }
    }
    return n;
  }
  /** Whether the edge to one of those holds. */
  private line(i: number): boolean { return this.times[i] !== 2 || this.mixed[i] === 1; }
  /** How far the corner `v` is from the planes that `u` stands for, on the mean of their squares. */
  private off(u: number, v: number): number {
    const { err, p } = this.s, o = u * Q, x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2];
    const e = x * x * err[o] + 2 * x * y * err[o + 1] + 2 * x * z * err[o + 2] + 2 * x * err[o + 3] + y * y * err[o + 4] + 2 * y * z * err[o + 5] + 2 * y * err[o + 6] + z * z * err[o + 7] + 2 * z * err[o + 8] + err[o + 9];
    return e > 0 ? e / (err[o + 10] || 1e-12) : 0;
  }
  /** The square of how far two corners are apart. */
  private far2(a: number, b: number): number {
    const { p, run } = this.s, x = p[a * 3] - p[b * 3], y = p[a * 3 + 1] - p[b * 3 + 1], z = p[a * 3 + 2] - p[b * 3 + 2];
    if (!this.runs) return x * x + y * y + z * z;
    const s = (x * (run[a * 3] + run[b * 3]) + y * (run[a * 3 + 1] + run[b * 3 + 1]) + z * (run[a * 3 + 2] + run[b * 3 + 2])) / 2;
    return x * x + y * y + z * z - STRETCH * s * s;
  }
  private far(a: number, b: number): number { return Math.sqrt(this.far2(a, b)); }
  /** How differently two corners hang on the bones, 0 to 2. */
  private spread(a: number, b: number): number {
    const { sw, si } = this.s;
    let d = 1;
    for (let k = a * 4; k < a * 4 + 4; k++) {
      const w = sw[k], bone = si[k];
      if (!w) continue;
      let o = 0;
      for (let j = b * 4; j < b * 4 + 4; j++) if (si[j] === bone) o += sw[j];
      d -= w < o ? w : o;
    }
    return d > 0 ? 2 * d : 0;
  }
  private loose(v: number): number { return this.s.hangs[v] ? HANGS : SPREAD; }
  private shape(a: number, b: number, c: number): number { return shaped(this.far(b, c), this.far(c, a), this.far(a, b)); }
  /** How far the way that was last found by `facing` goes with the smooth surface at three corners. */
  private along(a: number, b: number, c: number): number {
    const { n } = this.s;
    return (this.nx * (n[a * 3] + n[b * 3] + n[c * 3]) + this.ny * (n[a * 3 + 1] + n[b * 3 + 1] + n[c * 3 + 1]) + this.nz * (n[a * 3 + 2] + n[b * 3 + 2] + n[c * 3 + 2])) / 3;
  }
  /** How even the worst triangle round a corner is. */
  private least(v: number): number {
    const { pool, T, from, many } = this.s;
    let s = 1;
    for (let i = from[v], e = i + many[v]; i < e; i++) { const t = pool[i] * 3; s = Math.min(s, this.shape(T[t], T[t + 1], T[t + 2])); }
    return s;
  }

  private before(c: number, v: number, i: number): boolean { return c < this.costs[i] || (c === this.costs[i] && v < this.whose[i]); }
  private set(i: number, c: number, v: number, w: number): void { this.costs[i] = c, this.whose[i] = v, this.when[i] = w; }
  private push(c: number, v: number, w: number): void {
    const { costs, whose, when } = this;
    let i = costs.length;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.before(c, v, p)) break;
      this.set(i, costs[p], whose[p], when[p]);
      i = p;
    }
    this.set(i, c, v, w);
  }
  private pop(): void {
    const { costs, whose, when } = this, c = costs.pop()!, v = whose.pop()!, w = when.pop()!, n = costs.length;
    if (!n) return;
    let i = 0;
    for (;;) {
      let k = i * 2 + 1;
      if (k >= n) break;
      if (k + 1 < n && this.before(costs[k + 1], whose[k + 1], k)) k++;
      if (this.before(c, v, k)) break;
      this.set(i, costs[k], whose[k], when[k]);
      i = k;
    }
    this.set(i, c, v, w);
  }

  /** What it costs to draw `u` onto `v`; infinite where that is more than `most`. */
  private price(u: number, v: number, most: number): number {
    const { size, give } = this.s, s = (size[u] + size[v]) / 2, way = this.far2(u, v);
    // (too far by more than the last bits of a root and a quotient can be out)
    if (way > most * s * s * (1 + 1e-9)) return Infinity;
    const l = Math.sqrt(way) / s, g = give[u] < give[v] ? give[u] : give[v];
    let p = l * l;
    if (p > most) return Infinity;
    p += this.off(u, v) / (g * g);
    if (p > most) return Infinity;
    const apart = this.spread(u, v) / this.loose(u);
    p += apart * apart;
    return p > most ? Infinity : p;
  }
  /**
   * Where a corner would best go, and what that costs: of the ways dearer than `past`, those up to that being tried and
   * found not to fit. (Whether one fits is asked when it is its turn: most never have one.)
   */
  private weigh(u: number, past = -1): void {
    const { onto, sure } = this;
    this.stamp[u]++;
    onto[u] = -1;
    sure[u] = past < 0 ? Sure.sure : Sure.not;
    if (this.s.pin[u] || !this.s.many[u]) return;
    const many = this.look(u), { near } = this;
    let lines = 0;
    for (let i = 0; i < many; i++) if (this.line(i)) lines++;
    // on one line it goes along it; where lines meet or end it stays
    if (lines && lines !== 2) return;
    let best = 1, other = false;
    for (let i = 0; i < many; i++) {
      if (lines && !this.line(i)) continue;
      const p = this.price(u, near[i], best);
      if (p >= best) { if (p === best) other = true; continue; }
      if (p <= past) continue;
      best = p, onto[u] = near[i], other = false;
    }
    this.cost[u] = best;
    if (past < 0 && !lines && !other) sure[u] = Sure.clear;
    if (onto[u] >= 0) this.push(best, u, this.stamp[u]);
  }
  /** The same once `v` is where `was` was among those round `u`, which all else about it stays with; `fresh`: and was not there before. */
  private weighed(u: number, was: number, v: number, fresh: boolean): void {
    const { onto, cost } = this;
    if (this.sure[u] !== Sure.clear || onto[u] === was) return this.weigh(u);
    if (!fresh) return;
    const p = this.price(u, v, cost[u]);
    if (p > cost[u]) return;
    if (p === cost[u]) return this.weigh(u);
    onto[u] = v, cost[u] = p;
    this.push(p, u, ++this.stamp[u]);
  }

  private fits(u: number, v: number): boolean {
    const { mark } = this, { pool, T, size, slim, from, many } = this.s, s = (size[u] + size[v]) / 2, crumb = this.far(u, v) < CRUMB * s;
    // the two may share no more corners than the triangles between them have, or the surface folds onto itself
    let shared = 0, between = 0, mine = 0, others = 0;
    const his = ++this.tick, both = ++this.tick, first = from[u], end = first + many[u];
    for (let i = from[v], e = i + many[v]; i < e; i++) for (let k = pool[i] * 3, n = k + 3; k < n; k++) { const c = T[k]; if (c !== v && mark[c] !== his) (mark[c] = his), others++; }
    for (let i = first; i < end; i++) {
      const t = pool[i];
      if (this.on(t, v)) between++;
      for (let k = t * 3; k < t * 3 + 3; k++) { const c = T[k]; if (c !== u && mark[c] !== both) { if (mark[c] === his) shared++; (mark[c] = both), mine++; } }
    }
    if (shared !== between || (mine + others - shared - 2 > 11 && mine > 3)) return false;
    if (this.longs.length < many[u] * 2) this.longs = new Float64Array(many[u] * 4);
    const { longs } = this;
    for (let i = first; i < end; i++) {
      const t = pool[i] * 3, k = T[t] === u ? 0 : T[t + 1] === u ? 1 : 2, a = T[t + ((k + 1) % 3)], b = T[t + ((k + 2) % 3)];
      if (a === v || b === v) continue;
      const la = (longs[(i - first) * 2] = this.far(v, a)), lb = (longs[(i - first) * 2 + 1] = this.far(v, b));
      if (la > LONGEST * s || lb > LONGEST * s) return false;
    }
    // (a thin triangle is only made where there was one as thin)
    let worst = -1;
    for (let i = first; i < end; i++) {
      const t = pool[i] * 3, k = T[t] === u ? 0 : T[t + 1] === u ? 1 : 2, a = T[t + ((k + 1) % 3)], b = T[t + ((k + 2) % 3)];
      if (a === v || b === v) continue;
      const la = longs[(i - first) * 2], lb = longs[(i - first) * 2 + 1];
      // (nor is a side drawn out that goes from what moves with one bone to what moves with another: the bend is where it was)
      if ((la > 1.5 * this.far(u, a) && this.spread(v, a) > this.loose(v)) || (lb > 1.5 * this.far(u, b) && this.spread(v, b) > this.loose(v))) return false;
      const had = this.facing(u, a, b), x = this.nx, y = this.ny, z = this.nz, went = this.along(u, a, b), lc = this.far(a, b);
      // (one that is far too small as it is may turn as it likes: it has to go somewhere. So may a splinter whose corner goes a hair's breadth)
      const speck = crumb || (la < 0.3 * s && lb < 0.3 * s && lc < 0.3 * s);
      if (!this.facing(v, a, b) || (!speck && had && this.nx * x + this.ny * y + this.nz * z < TURN)) return false;
      const goes = this.along(v, a, b);
      if (goes < FACES - 0.35 * (this.s.further - 1) && goes < went) return false;
      if (speck) continue;
      if (worst < 0) {
        worst = Math.min(0.22, Math.max(slim[u], slim[v]));
        for (let j = first; j < end; j++) { const o = pool[j] * 3; worst = Math.min(worst, this.shape(T[o], T[o + 1], T[o + 2])); }
      }
      if (shaped(lc, lb, la) < worst) return false;
    }
    return true;
  }

  /** On to triangles so many times bigger. `of`: by corner of the mesh the stretch it is in, of so many. */
  step(times: number, of: Int32Array, stretches: number, pairs: number[]): void {
    const { size, give, who, nv } = this.s;
    if (times !== 1) for (let v = 0; v < nv; v++) (size[v] *= times), (give[v] *= times * times);
    this.s.further *= times;
    // one stretch after another: none knows of the next, and what one takes up is soon at hand
    const from = new Int32Array(stretches + 1), order = new Int32Array(nv);
    for (let v = 0; v < nv; v++) from[of[who[v]] + 1]++;
    for (let k = 1; k <= stretches; k++) from[k] += from[k - 1];
    const to = from.slice();
    for (let v = 0; v < nv; v++) order[to[of[who[v]]]++] = v;
    for (let k = 0; k < stretches; k++) if (from[k + 1] > from[k]) this.stretch(order, from[k], from[k + 1], pairs);
  }
  private stretch(order: Int32Array, first: number, last: number, pairs: number[]): void {
    const { s, stamp, onto, mark, sure, costs, whose, when } = this, { T, R, err, who, from, many } = s, list: number[] = [], kinds: number[] = [], thirds: number[] = [];
    for (let i = first; i < last; i++) this.weigh(order[i]);
    while (costs.length) {
      const p = costs[0], u = whose[0], fresh = when[0] === stamp[u], v = onto[u];
      this.pop();
      if (!fresh || v < 0) continue;
      if (!this.fits(u, v)) {
        this.weigh(u, p);
        continue;
      }
      list.length = thirds.length = 0;
      for (let i = from[u], e = i + many[u]; i < e; i++) list.push(s.pool[i]);
      many[u] = 0;
      const beside = ++this.tick, both = ++this.tick;
      // (two that go may lie on the same three corners: then one beside `u` alone may have been beside `v` all along)
      let gone = 0;
      for (let i = 0; i < list.length; i++) {
        const t = list[i], dies = this.on(t, v);
        if (dies) gone++;
        for (let k = t * 3; k < t * 3 + 3; k++) {
          const c = T[k];
          if (c !== u && mark[c] !== both) { mark[c] = dies ? both : beside; if (dies && c !== v) thirds.push(c); }
          if (dies) { if (c !== u) s.drop(c, t); }
          else if (c === u) T[k] = v;
        }
        if (dies) R[t] = -1;
        else s.add(v, t);
      }
      for (let k = 0; k < Q; k++) err[v * Q + k] += err[u * Q + k];
      pairs.push(who[u], who[v]);
      this.weigh(v);
      // (what was worked out for a corner stands for as long as the triangles on it do)
      list.length = kinds.length = 0;
      const now = ++this.tick;
      for (let i = from[v], e = i + many[v]; i < e; i++) for (let k = s.pool[i] * 3, n = k + 3; k < n; k++) { const c = T[k]; if (c !== v && mark[c] !== now) list.push(c), kinds.push(mark[c]), (mark[c] = now); }
      for (let i = 0; i < list.length; i++) {
        if (kinds[i] === beside || kinds[i] === both) { if (gone === thirds.length) this.weighed(list[i], u, v, kinds[i] === beside); else this.weigh(list[i]); }
        else if (sure[list[i]] === Sure.not) this.weigh(list[i]);
      }
      // (one that held to them by a triangle that has gone, and by no other, is looked at when something next to it goes)
      for (const c of thirds) if (mark[c] !== now) sure[c] = Sure.not;
    }
  }

  /** Two triangles that lie nearly in one plane are parted along whichever way makes the better two; and corners go to the middle of those round them, where that is wanted. */
  even(evens: boolean): void {
    const { s } = this, { T, R, p, n, from, many, nv, nt } = s;
    // when a triangle was last looked at, and when last something changed at a corner: what stayed as it was stays as it is
    const seen = new Int32Array(nt), changed = new Int32Array(nv).fill(1);
    let when = 1;
    for (let pass = 0; pass < (evens ? 5 : 3); pass++) {
      let turned = 0;
      for (let t = 0; t < nt; t++) {
        if (R[t] < 0 || (changed[T[t * 3]] <= seen[t] && changed[T[t * 3 + 1]] <= seen[t] && changed[T[t * 3 + 2]] <= seen[t])) continue;
        seen[t] = when;
        for (let k = 0; k < 3; k++) {
          const a = T[t * 3 + k], b = T[t * 3 + ((k + 1) % 3)], c = T[t * 3 + ((k + 2) % 3)];
          if (this.held(a, b)) continue;
          let i = from[a];
          while (s.pool[i] === t || !this.on(s.pool[i], b)) i++;
          const o = s.pool[i], d = T[o * 3] !== a && T[o * 3] !== b ? T[o * 3] : T[o * 3 + 1] !== a && T[o * 3 + 1] !== b ? T[o * 3 + 1] : T[o * 3 + 2];
          if (d === c || many[a] < 4 || many[b] < 4) continue;
          let beside = false;
          for (let j = from[c], e = j + many[c]; j < e && !beside; j++) beside = this.on(s.pool[j], d);
          if (beside) continue;
          const now = Math.min(this.shape(a, b, c), this.shape(b, a, d)), then = Math.min(this.shape(c, d, b), this.shape(d, c, a));
          if (then < now + 0.08) continue;
          this.facing(a, b, c);
          const x = this.nx, y = this.ny, z = this.nz;
          this.facing(b, a, d);
          if (this.nx * x + this.ny * y + this.nz * z < 0.93) continue;
          if (!this.facing(d, b, c) || this.nx * x + this.ny * y + this.nz * z < 0.8 || !this.facing(a, d, c) || this.nx * x + this.ny * y + this.nz * z < 0.8) continue;
          // (a, b, c) and (b, a, d) become (a, d, c) and (d, b, c)
          T[t * 3] = a, T[t * 3 + 1] = d, T[t * 3 + 2] = c;
          T[o * 3] = d, T[o * 3 + 1] = b, T[o * 3 + 2] = c;
          s.drop(b, t), s.drop(a, o);
          s.add(d, t), s.add(c, o);
          changed[a] = changed[b] = changed[c] = changed[d] = ++when;
          turned++;
          break;
        }
      }
      if (!turned && !evens) break;
      if (!evens || pass === 4) continue;
      for (let v = 0; v < nv; v++) {
        if (!s.even[v] || s.pin[v] || many[v] < 3) continue;
        const round = this.look(v), { near } = this;
        let held = false;
        for (let i = 0; i < round && !held; i++) held = this.line(i);
        if (held) continue;
        const wx = p[v * 3], wy = p[v * 3 + 1], wz = p[v * 3 + 2], had = this.least(v), fx = n[v * 3], fy = n[v * 3 + 1], fz = n[v * 3 + 2];
        let x = 0, y = 0, z = 0;
        for (let i = 0; i < round; i++) (x += (p[near[i] * 3] - wx) / round), (y += (p[near[i] * 3 + 1] - wy) / round), (z += (p[near[i] * 3 + 2] - wz) / round);
        const up = x * fx + y * fy + z * fz;
        x -= up * fx, y -= up * fy, z -= up * fz;
        // (along a fold and not over it: no plane it lies in may be left by more than a hair)
        let k = 0.7;
        for (let i = from[v], e = i + many[v]; i < e; i++) {
          const t = s.pool[i] * 3;
          this.facing(T[t], T[t + 1], T[t + 2]);
          const away = Math.abs(this.nx * x + this.ny * y + this.nz * z);
          if (away * k > EVEN * s.size[v]) k = (EVEN * s.size[v]) / away;
        }
        p[v * 3] = Math.fround(wx + x * k), p[v * 3 + 1] = Math.fround(wy + y * k), p[v * 3 + 2] = Math.fround(wz + z * k);
        if (this.least(v) <= had) { p[v * 3] = wx, p[v * 3 + 1] = wy, p[v * 3 + 2] = wz; continue; }
        changed[v] = ++when;
        for (let i = 0; i < round; i++) changed[near[i]] = when;
      }
    }
  }
}
/** How well shaped a triangle of such sides is: 1 for one of even sides, 0 for a line. */
function shaped(la: number, lb: number, lc: number): number {
  const s = (la + lb + lc) / 2, area = s * (s - la) * (s - lb) * (s - lc);
  return area > 0 ? (6.928203230275509 * Math.sqrt(area)) / (la * la + lb * lb + lc * lc) : 0;
}

/**
 * Cuts one mesh as often as it is asked, and goes on from what it cut before: a level further off begins as the one
 * before it did, and so does one that came out with more triangles than there may be. What of the mesh hangs together
 * is cut by itself, whatever is beside it; where something was said otherwise than the last time (what is narrow may be
 * cut thinner further off, and a line falls away), that alone begins anew.
 */
export class Cutter {
  /** Every corner's own: the first that lies where it does. */
  readonly same: Int32Array;
  /** The way each faces, and what is added up, with those that lie where it does. */
  private N: Float32Array;
  private sums: Float64Array;
  /** The triangles over those, the place of each in the list that was given, and by corner which one of the stretches that hang together it is of. */
  private T: number[] = [];
  private id: number[] = [];
  private of: Int32Array;
  private stretches = 0;
  private kept: Kept[] = [];

  constructor(private m: Whole) {
    const { pos, idx } = m, nv = pos.length / 3, parts = m.parts ?? 0, N = (this.N = Float32Array.from(m.nor)), sums = (this.sums = m.sums ? m.sums.slice() : new Float64Array(0));
    // corners that lie in one place are one, unless they come apart
    const same = (this.same = new Int32Array(nv)), first = new Map<number, number>(), cell = (x: number) => Math.min(131071, Math.max(0, Math.floor(x * 2e4 + 65536.5)));
    for (let v = 0; v < nv; v++) {
      const key = ((cell(pos[v * 3]) * 131072 + cell(pos[v * 3 + 1])) * 131072 + cell(pos[v * 3 + 2])) * 4 + (m.apart ? m.apart[v] : 0), at = first.get(key);
      if (at === undefined) { first.set(key, (same[v] = v)); continue; }
      same[v] = at;
      for (let k = 0; k < 3; k++) N[at * 3 + k] += N[v * 3 + k];
      for (let k = 0; k < parts; k++) sums[at * parts + k] += sums[v * parts + k];
    }
    for (let v = 0; v < nv; v++) {
      if (same[v] !== v) continue;
      // (where the two faces of a sheet meet there is no such way)
      const x = N[v * 3], y = N[v * 3 + 1], z = N[v * 3 + 2], l = Math.sqrt(x * x + y * y + z * z), k = l > 0.5 ? 1 / l : 0;
      for (let q = 0; q < 3; q++) N[v * 3 + q] *= k;
    }
    // what hangs together, by its first corner
    const to = Int32Array.from(same, (_, v) => v), root = (v: number): number => { while (to[v] !== v) v = to[v] = to[to[v]]; return v; };
    for (let t = 0; t < idx.length; t += 3) {
      const a = same[idx[t]], b = same[idx[t + 1]], c = same[idx[t + 2]];
      if (a === b || b === c || a === c) continue;
      this.T.push(a, b, c), this.id.push(t / 3);
      let x = root(a), y = root(b);
      if (x !== y) (to[Math.max(x, y)] = Math.min(x, y)), (x = Math.min(x, y));
      if (x !== (y = root(c))) to[Math.max(x, y)] = Math.min(x, y);
    }
    const of = (this.of = new Int32Array(nv));
    for (let v = 0; v < nv; v++) if (same[v] === v) of[v] = to[v] === v ? this.stretches++ : of[root(v)];
    for (let v = 0; v < nv; v++) of[v] = of[same[v]];
  }

  /** The mesh as it is before anything is cut, but for the triangles that are not there and the stretches that are not `mine`. */
  private begin(said: Said, mine: Uint8Array): Stage {
    const { m, T, id, of, same, N } = this, nv = same.length, to = new Int32Array(nv).fill(-1), has = (t: number) => !said.out?.[id[t]] && !!mine[of[T[t * 3]]];
    let many = 0, corners = 0;
    for (let t = 0; t < id.length; t++) if (has(t)) { many++; for (let k = 0; k < 3; k++) to[T[t * 3 + k]] = 0; }
    for (let v = 0; v < nv; v++) if (!to[v]) to[v] = corners++;
    const s = new Stage(corners, many);
    for (let v = 0; v < nv; v++) {
      const w = to[v];
      if (w < 0) continue;
      for (let q = 0; q < 3; q++) (s.p[w * 3 + q] = m.pos[v * 3 + q]), (s.n[w * 3 + q] = N[v * 3 + q]), (s.run[w * 3 + q] = m.runs ? m.runs[v * 3 + q] : 0);
      // (where nothing was said of bones, all hang on one)
      for (let q = 0; q < 4; q++) (s.sw[w * 4 + q] = m.sw ? m.sw[v * 4 + q] : q ? 0 : 1), (s.si[w * 4 + q] = m.si ? m.si[v * 4 + q] : 0);
      s.size[w] = said.size[v], s.give[w] = said.give[v], s.slim[w] = said.slim[v], s.pin[w] = said.pin[v], s.hangs[w] = m.hangs ? m.hangs[v] : 0, s.even[w] = m.even ? m.even[v] : 0, s.who[w] = v;
    }
    for (let t = 0, n = 0; t < id.length; t++) if (has(t)) { (s.R[n] = m.region[id[t]]), (s.id[n] = id[t]); for (let k = 0; k < 3; k++) s.T[n * 3 + k] = to[T[t * 3 + k]]; n++; }
    s.lay();
    const w = new Work(s, !!m.runs), { p } = s;
    const wall = (a: number, b: number, nx: number, ny: number, nz: number) => {
      const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2], l = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
      const x = (uy * nz - uz * ny) / l, y = (uz * nx - ux * nz) / l, z = (ux * ny - uy * nx) / l, e = -(x * p[a * 3] + y * p[a * 3 + 1] + z * p[a * 3 + 2]);
      w.plane(a, x, y, z, e, l * l), w.plane(b, x, y, z, e, l * l);
    };
    for (let t = 0; t < many; t++) {
      const a = s.T[t * 3], b = s.T[t * 3 + 1], c = s.T[t * 3 + 2], area = w.facing(a, b, c), nx = w.nx, ny = w.ny, nz = w.nz;
      if (!area) continue;
      const d = -(nx * p[a * 3] + ny * p[a * 3 + 1] + nz * p[a * 3 + 2]);
      w.plane(a, nx, ny, nz, d, area), w.plane(b, nx, ny, nz, d, area), w.plane(c, nx, ny, nz, d, area);
      s.err[a * Q + 10] += area, s.err[b * Q + 10] += area, s.err[c * Q + 10] += area;
      // a line that holds is held by a plane that stands on it
      if (w.held(a, b)) wall(a, b, nx, ny, nz);
      if (w.held(b, c)) wall(b, c, nx, ny, nz);
      if (w.held(c, a)) wall(c, a, nx, ny, nz);
    }
    return s;
  }

  to(how: Wanted): Pieces {
    const { m, same, T, id, of, stretches, kept } = this, nv = same.length, parts = m.parts ?? 0, steps = how.steps ?? [];
    const said: Said = { size: how.size.slice(), give: how.give.slice(), slim: how.slim?.slice() ?? new Float32Array(nv).fill(1), pin: how.pin.slice(), out: how.out ?? null };
    const sums = this.sums.slice(), seen = how.seen.slice(), pos = m.even ? Float32Array.from(m.pos) : m.pos;
    for (let v = 0; v < nv; v++) {
      const at = same[v];
      if (at === v) continue;
      if (how.pin[v]) said.pin[at] = 1;
      if (how.seen[v]) seen[at] = 1;
      if (said.size[v] < said.size[at]) said.size[at] = said.size[v];
      if (said.slim[v] > said.slim[at]) said.slim[at] = said.slim[v];
      if (said.give[v] < said.give[at]) said.give[at] = said.give[v];
    }
    // what nobody sees any of is not cut
    const left = new Uint8Array(stretches), done = new Int32Array(m.idx.length).fill(-1);
    for (let t = 0; t < id.length; t++) if (!said.out?.[id[t]] && (how.all || seen[T[t * 3]] || seen[T[t * 3 + 1]] || seen[T[t * 3 + 2]])) left[of[T[t * 3]]] = 1;

    // the stretches that are `mine` from the stage they are at on to the end; every stage on the way is kept
    const on = (stage: Stage, next: number, mine: Uint8Array) => {
      for (let k = next; k <= steps.length; k++) {
        const pairs: number[] = [];
        new Work(stage, !!m.runs).step(k ? steps[k - 1] : 1, of, stretches, pairs);
        stage.gone = { before: stage.gone, pairs };
        const at = stage.packed(of, mine);
        kept.push({ steps: steps.slice(0, k), mine, said, stage: at });
        stage = at.copy();
      }
      new Work(stage, !!m.runs).even(!!m.even);
      for (let t = 0; t < stage.nt; t++) for (let k = 0; k < 3; k++) done[stage.id[t] * 3 + k] = stage.who[stage.T[t * 3 + k]];
      if (m.even) for (let v = 0; v < stage.nv; v++) for (let q = 0; q < 3; q++) (pos as Float32Array)[stage.who[v] * 3 + q] = stage.p[v * 3 + q];
      // what the corners that went leave to those they went into, in the order they went
      const all: Gone[] = [];
      for (let g = stage.gone; g; g = g.before) all.unshift(g);
      for (const { pairs } of all)
        for (let i = 0; i < pairs.length; i += 2) {
          const u = pairs[i], v = pairs[i + 1];
          if (!mine[of[v]]) continue;
          for (let k = 0; k < parts; k++) sums[v * parts + k] += sums[u * parts + k];
          if (seen[u]) seen[v] = 1;
        }
    };
    // from the furthest stage of each that was reached with the same said of it, or from the beginning
    const ways = kept.filter((k) => k.steps.length <= steps.length && k.steps.every((s, i) => s === steps[i])).sort((a, b) => b.steps.length - a.steps.length), alike = new Map<Said, Uint8Array>();
    for (const way of ways) {
      let is = alike.get(way.said);
      if (!is) {
        alike.set(way.said, (is = new Uint8Array(stretches).fill(1)));
        const a = way.said, b = said;
        for (let v = 0; v < nv; v++) if (same[v] === v && (a.size[v] !== b.size[v] || a.give[v] !== b.give[v] || a.slim[v] !== b.slim[v] || a.pin[v] !== b.pin[v])) is[of[v]] = 0;
        for (let t = 0; t < id.length; t++) if ((a.out?.[id[t]] ?? 0) !== (b.out?.[id[t]] ?? 0)) is[of[T[t * 3]]] = 0;
      }
      const mine = new Uint8Array(stretches);
      let any = false;
      for (let s = 0; s < stretches; s++) if (left[s] && way.mine[s] && is[s]) (mine[s] = 1), (left[s] = 0), (any = true);
      if (any) on(way.stage.packed(of, mine), way.steps.length + 1, mine);
    }
    if (left.includes(1)) on(this.begin(said, left), 0, left);
    const tri: number[] = [], region: number[] = [];
    for (let t = 0; t < done.length; t += 3) if (done[t] >= 0) tri.push(done[t], done[t + 1], done[t + 2]), region.push(m.region[t / 3]);
    return { tri, region, pos, sums, seen };
  }
}
