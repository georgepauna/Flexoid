/**
 * A fine mesh cut down to big triangles. Edges are drawn together one at a time, always onto a corner that was there:
 * so whatever a corner carries (its bones, what a face shape does to it) goes on being true of it, and nothing has to
 * be worked out again. Which edge goes next is told by how long it is against the length wanted there, and by how far
 * the surface would come away from where it was (the sum of the planes a corner stands for).
 */
export interface Cut {
  /** Corners, three numbers each, and triangles over them. */
  pos: ArrayLike<number>;
  idx: ArrayLike<number>;
  /** By corner: which way the smooth surface faces there. A triangle never ends up facing away from it. */
  nor: ArrayLike<number>;
  /** By corner: how long an edge is to be there, and how far the surface may come away from where it was. */
  size: Float32Array;
  give: Float32Array;
  /** By corner: 1 for one that stays whatever happens. */
  pin: Uint8Array;
  /** By triangle: what it is part of. The line between two of these holds, as an open edge does. */
  region: Uint8Array | Int32Array;
  /** By corner: 1 for one that is seen. A corner that takes in one that is seen is seen. */
  seen: Uint8Array;
  /** What is added up over the corners each one takes in (`parts` numbers a corner), by the surface they stand for. */
  sums?: Float64Array;
  parts?: number;
  /** By corner: 1 for cloth that hangs free of the body. */
  hangs?: ArrayLike<number> | null;
  /** By corner: the four bones it hangs on, and how much on each. Two that move apart are not drawn together over one flat side. */
  si?: ArrayLike<number>;
  sw?: ArrayLike<number>;
  /** By corner: how thin a triangle may be made there, where that is thinner than usual (1 for even sides): what is narrow has room for no other. */
  slim?: Float32Array;
  /** By corner: which way the folds of the cloth run there, one long, or nothing. Triangles are longer that way, by `STRETCH`. */
  runs?: Float32Array | null;
  /** By corner, 0 to 3: two that lie in one place and have different numbers are not one (the lips of a closed mouth, which opens). */
  apart?: Uint8Array;
  /** For a figure further off: how many times bigger the triangles are to be made next, once they are as big as `size` says, and so on. The corners of each step are some of those of the one before. */
  steps?: number[];
  /** Corners inside a flat stretch may be put in the middle of those round them, so that sides come out alike (`Facets.pos`). */
  even?: Uint8Array | null;
}
export interface Facets {
  /** Triangles that are left, by the corners of the mesh that was given, and the region of each. */
  tri: number[];
  region: number[];
  /** Every corner's own: the first that lies where it does. */
  same: Int32Array;
  /** Where the corners are now, where any was put elsewhere. */
  pos: ArrayLike<number>;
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

/** A number from 0 to 1 that is always the same for the same place. */
export const chance = (x: number, y: number, z: number, n: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + n * 53.3) * 43758.5453;
  return s - Math.floor(s);
};

export function cut(m: Cut): Facets {
  const { size, give, pin, seen, si, sw, slim, runs } = m, nv = m.pos.length / 3, hangs = m.hangs, parts = m.parts ?? 0, sums = m.sums;
  const N = Float32Array.from(m.nor);
  let pos = m.pos;
  // corners that lie in one place are one, unless they come apart
  const same = new Int32Array(nv), first = new Map<number, number>(), cell = (x: number) => Math.min(131071, Math.max(0, Math.floor(x * 2e4 + 65536.5)));
  for (let v = 0; v < nv; v++) {
    const key = ((cell(pos[v * 3]) * 131072 + cell(pos[v * 3 + 1])) * 131072 + cell(pos[v * 3 + 2])) * 4 + (m.apart ? m.apart[v] : 0), at = first.get(key);
    if (at === undefined) first.set(key, (same[v] = v));
    else {
      same[v] = at;
      for (let k = 0; k < 3; k++) N[at * 3 + k] += N[v * 3 + k];
      if (pin[v]) pin[at] = 1;
      if (seen[v]) seen[at] = 1;
      if (size[v] < size[at]) size[at] = size[v];
      if (slim && slim[v] > slim[at]) slim[at] = slim[v];
      if (give[v] < give[at]) give[at] = give[v];
      if (sums) for (let k = 0; k < parts; k++) sums[at * parts + k] += sums[v * parts + k];
    }
  }
  for (let v = 0; v < nv; v++) {
    if (same[v] !== v) continue;
    // (where the two faces of a sheet meet there is no such way)
    const l = Math.sqrt(N[v * 3] ** 2 + N[v * 3 + 1] ** 2 + N[v * 3 + 2] ** 2), k = l > 0.5 ? 1 / l : 0;
    for (let q = 0; q < 3; q++) N[v * 3 + q] *= k;
  }
  const T: number[] = [], R: number[] = [];
  for (let t = 0; t < m.idx.length; t += 3) {
    const a = same[m.idx[t]], b = same[m.idx[t + 1]], c = same[m.idx[t + 2]];
    if (a !== b && b !== c && a !== c) T.push(a, b, c), R.push(m.region[t / 3]);
  }
  const nt = R.length, dead = new Uint8Array(nt), of: number[][] = Array.from({ length: nv }, () => []);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) of[T[t * 3 + k]].push(t);

  const err = new Float64Array(nv * Q), n = [0, 0, 0];
  /** The unit normal of a triangle into `n`; gives back twice its area. */
  const facing = (a: number, b: number, c: number): number => {
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
    const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az, vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z);
    if (l > 1e-14) (n[0] = x / l), (n[1] = y / l), (n[2] = z / l);
    else n[0] = n[1] = n[2] = 0;
    return l;
  };
  const plane = (v: number, x: number, y: number, z: number, d: number, w: number) => {
    const o = v * Q;
    err[o] += w * x * x; err[o + 1] += w * x * y; err[o + 2] += w * x * z; err[o + 3] += w * x * d;
    err[o + 4] += w * y * y; err[o + 5] += w * y * z; err[o + 6] += w * y * d;
    err[o + 7] += w * z * z; err[o + 8] += w * z * d;
    err[o + 9] += w * d * d;
  };
  /** How many live triangles hang on an edge, and whether it is a line that holds: an open edge, one between two regions, or one where more than two meet. */
  const held = (a: number, b: number): boolean => {
    let count = 0, was = -1, mixed = false;
    for (const t of of[a]) {
      if (T[t * 3] !== b && T[t * 3 + 1] !== b && T[t * 3 + 2] !== b) continue;
      count++;
      if (was >= 0 && was !== R[t]) mixed = true;
      was = R[t];
    }
    return count !== 2 || mixed;
  };
  for (let t = 0; t < nt; t++) {
    const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2], area = facing(a, b, c), nx = n[0], ny = n[1], nz = n[2];
    if (!area) continue;
    const d = -(nx * pos[a * 3] + ny * pos[a * 3 + 1] + nz * pos[a * 3 + 2]);
    for (const v of [a, b, c]) plane(v, nx, ny, nz, d, area), (err[v * Q + 10] += area);
    // a line that holds is held by a plane that stands on it
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      if (!held(p, q)) continue;
      const ux = pos[q * 3] - pos[p * 3], uy = pos[q * 3 + 1] - pos[p * 3 + 1], uz = pos[q * 3 + 2] - pos[p * 3 + 2], l = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
      const x = (uy * nz - uz * ny) / l, y = (uz * nx - ux * nz) / l, z = (ux * ny - uy * nx) / l, e = -(x * pos[p * 3] + y * pos[p * 3 + 1] + z * pos[p * 3 + 2]);
      plane(p, x, y, z, e, l * l), plane(q, x, y, z, e, l * l);
    }
  }
  /** How far the corner `v` is from the planes that `u` stands for, on the mean of their squares. */
  const off = (u: number, v: number): number => {
    const o = u * Q, x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const e = x * x * err[o] + 2 * x * y * err[o + 1] + 2 * x * z * err[o + 2] + 2 * x * err[o + 3] + y * y * err[o + 4] + 2 * y * z * err[o + 5] + 2 * y * err[o + 6] + z * z * err[o + 7] + 2 * z * err[o + 8] + err[o + 9];
    return e > 0 ? e / (err[o + 10] || 1e-12) : 0;
  };
  const far = (a: number, b: number): number => {
    const x = pos[a * 3] - pos[b * 3], y = pos[a * 3 + 1] - pos[b * 3 + 1], z = pos[a * 3 + 2] - pos[b * 3 + 2];
    if (!runs) return Math.sqrt(x * x + y * y + z * z);
    const s = (x * (runs[a * 3] + runs[b * 3]) + y * (runs[a * 3 + 1] + runs[b * 3 + 1]) + z * (runs[a * 3 + 2] + runs[b * 3 + 2])) / 2;
    return Math.sqrt(x * x + y * y + z * z - STRETCH * s * s);
  };
  /** How differently two corners hang on the bones, 0 to 2. */
  const spread = (a: number, b: number): number => {
    let d = 1;
    for (let k = 0; k < 4; k++) {
      const w = sw![a * 4 + k], bone = si![a * 4 + k];
      if (!w) continue;
      let o = 0;
      for (let j = 0; j < 4; j++) if (si![b * 4 + j] === bone) o += sw![b * 4 + j];
      d -= w < o ? w : o;
    }
    return d > 0 ? 2 * d : 0;
  };
  const loose = (v: number): number => (hangs?.[v] ? HANGS : SPREAD);
  /** How well shaped a triangle is: 1 for one of even sides, 0 for a line. */
  const shape = (a: number, b: number, c: number): number => {
    const la = far(b, c), lb = far(c, a), lc = far(a, b), s = (la + lb + lc) / 2, area = s * (s - la) * (s - lb) * (s - lc);
    return area > 0 ? (6.928203230275509 * Math.sqrt(area)) / (la * la + lb * lb + lc * lc) : 0;
  };

  /** How far the way that was last found by `facing` goes with the smooth surface at three corners. */
  const along = (a: number, b: number, c: number): number => (n[0] * (N[a * 3] + N[b * 3] + N[c * 3]) + n[1] * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + n[2] * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2])) / 3;

  /** The corners round a corner. */
  const ring = (u: number, out: number[]): number[] => {
    out.length = 0;
    for (const t of of[u]) for (let k = 0; k < 3; k++) { const v = T[t * 3 + k]; if (v !== u && !out.includes(v)) out.push(v); }
    return out;
  };
  // the next to go is on top: a heap of corners by what their going costs, each with the stamp it had when that was worked out
  const stamp = new Int32Array(nv), onto = new Int32Array(nv).fill(-1), near: number[] = [], other: number[] = [], lines: number[] = [];
  const cost: number[] = [], who: number[] = [], when: number[] = [];
  const before = (c: number, v: number, i: number) => c < cost[i] || (c === cost[i] && v < who[i]);
  const set = (i: number, c: number, v: number, w: number) => { cost[i] = c; who[i] = v; when[i] = w; };
  const push = (c: number, v: number) => {
    let i = cost.length;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!before(c, v, p)) break;
      set(i, cost[p], who[p], when[p]);
      i = p;
    }
    set(i, c, v, stamp[v]);
  };
  const drop = () => {
    const c = cost.pop()!, v = who.pop()!, w = when.pop()!, n = cost.length;
    if (!n) return;
    let i = 0;
    for (;;) {
      let k = i * 2 + 1;
      if (k >= n) break;
      if (k + 1 < n && before(cost[k + 1], who[k + 1], k)) k++;
      if (before(c, v, k)) break;
      set(i, cost[k], who[k], when[k]);
      i = k;
    }
    set(i, c, v, w);
  };
  /**
   * Where a corner would best go, and what that costs: of the ways dearer than `past`, those up to that being tried and
   * found not to fit. (Whether one fits is asked when it is its turn: most never have one.)
   */
  const weigh = (u: number, past = -1): void => {
    stamp[u]++;
    onto[u] = -1;
    if (pin[u] || !of[u].length) return;
    ring(u, near);
    lines.length = 0;
    for (const v of near) if (held(u, v)) lines.push(v);
    // on one line it goes along it; where lines meet or end it stays
    if (lines.length && lines.length !== 2) return;
    let best = 1;
    for (const v of lines.length ? lines : near) {
      const s = (size[u] + size[v]) / 2, l = far(u, v) / s, g = give[u] < give[v] ? give[u] : give[v];
      let p = l * l;
      if (p >= best) continue;
      p += off(u, v) / (g * g);
      if (p >= best) continue;
      if (si) p += (spread(u, v) / loose(u)) ** 2;
      if (p >= best || p <= past) continue;
      best = p;
      onto[u] = v;
    }
    if (onto[u] >= 0) push(best, u);
  };
  let further = 1;
  const fits = (u: number, v: number): boolean => {
    const s = (size[u] + size[v]) / 2, crumb = far(u, v) < CRUMB * s;
    ring(u, near);
    ring(v, other);
    // the two may share no more corners than the triangles between them have, or the surface folds onto itself
    let shared = 0, between = 0;
    for (const w of near) if (other.includes(w)) shared++;
    for (const t of of[u]) if (T[t * 3] === v || T[t * 3 + 1] === v || T[t * 3 + 2] === v) between++;
    if (shared !== between || (near.length + other.length - shared - 2 > 11 && near.length > 3)) return false;
    // (a thin triangle is only made where there was one as thin)
    let worst = 0.22;
    if (slim) worst = Math.min(worst, Math.max(slim[u], slim[v]));
    for (const t of of[u]) worst = Math.min(worst, shape(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]));
    for (const t of of[u]) {
      const i = T[t * 3] === u ? 0 : T[t * 3 + 1] === u ? 1 : 2, a = T[t * 3 + ((i + 1) % 3)], b = T[t * 3 + ((i + 2) % 3)];
      if (a === v || b === v) continue;
      const la = far(v, a), lb = far(v, b);
      if (la > LONGEST * s || lb > LONGEST * s) return false;
      // (nor is a side drawn out that goes from what moves with one bone to what moves with another: the bend is where it was)
      if (si && ((la > 1.5 * far(u, a) && spread(v, a) > loose(v)) || (lb > 1.5 * far(u, b) && spread(v, b) > loose(v)))) return false;
      const had = facing(u, a, b), x = n[0], y = n[1], z = n[2], went = along(u, a, b);
      // (one that is far too small as it is may turn as it likes: it has to go somewhere. So may a splinter whose corner goes a hair's breadth)
      const speck = crumb || (la < 0.3 * s && lb < 0.3 * s && far(a, b) < 0.3 * s);
      if (!facing(v, a, b) || (!speck && had && n[0] * x + n[1] * y + n[2] * z < TURN)) return false;
      const goes = along(v, a, b);
      if (goes < FACES - 0.35 * (further - 1) && goes < went) return false;
      if (!speck && shape(v, a, b) < worst) return false;
    }
    return true;
  };
  const round: number[] = [];
  for (const times of [1, ...(m.steps ?? [])]) {
    if (times !== 1) for (let v = 0; v < nv; v++) (size[v] *= times), (give[v] *= times * times);
    further *= times;
    for (let v = 0; v < nv; v++) if (same[v] === v) weigh(v);
    while (cost.length) {
      const u = who[0], p = cost[0], fresh = when[0] === stamp[u], v = onto[u];
      drop();
      if (!fresh || v < 0) continue;
      if (!fits(u, v)) {
        weigh(u, p);
        continue;
      }
      for (const t of of[u]) {
        if (T[t * 3] === v || T[t * 3 + 1] === v || T[t * 3 + 2] === v) {
          dead[t] = 1;
          for (let k = 0; k < 3; k++) { const w = T[t * 3 + k]; if (w !== u) of[w].splice(of[w].indexOf(t), 1); }
          continue;
        }
        for (let k = 0; k < 3; k++) if (T[t * 3 + k] === u) T[t * 3 + k] = v;
        of[v].push(t);
      }
      of[u] = [];
      for (let k = 0; k < Q; k++) err[v * Q + k] += err[u * Q + k];
      if (sums) for (let k = 0; k < parts; k++) sums[v * parts + k] += sums[u * parts + k];
      if (seen[u]) seen[v] = 1;
      ring(v, round);
      weigh(v);
      for (const w of round) weigh(w);
    }
  }

  if (m.even) pos = Float32Array.from(pos);
  /** How even the worst triangle round a corner is. */
  const least = (v: number): number => of[v].reduce((s, t) => Math.min(s, shape(T[t * 3], T[t * 3 + 1], T[t * 3 + 2])), 1);
  // Two triangles that lie nearly in one plane are parted along whichever way makes the better two.
  for (let pass = 0; pass < (m.even ? 5 : 3); pass++) {
    let turned = 0;
    for (let t = 0; t < nt; t++) {
      if (dead[t]) continue;
      for (let k = 0; k < 3; k++) {
        const a = T[t * 3 + k], b = T[t * 3 + ((k + 1) % 3)], c = T[t * 3 + ((k + 2) % 3)];
        if (held(a, b)) continue;
        const o = of[a].find((x) => x !== t && (T[x * 3] === b || T[x * 3 + 1] === b || T[x * 3 + 2] === b))!;
        const d = T[o * 3] !== a && T[o * 3] !== b ? T[o * 3] : T[o * 3 + 1] !== a && T[o * 3 + 1] !== b ? T[o * 3 + 1] : T[o * 3 + 2];
        if (d === c || ring(c, other).includes(d) || of[a].length < 4 || of[b].length < 4) continue;
        const now = Math.min(shape(a, b, c), shape(b, a, d)), then = Math.min(shape(c, d, b), shape(d, c, a));
        if (then < now + 0.08) continue;
        facing(a, b, c);
        const x = n[0], y = n[1], z = n[2];
        facing(b, a, d);
        if (n[0] * x + n[1] * y + n[2] * z < 0.93) continue;
        if (!facing(d, b, c) || n[0] * x + n[1] * y + n[2] * z < 0.8 || !facing(a, d, c) || n[0] * x + n[1] * y + n[2] * z < 0.8) continue;
        // (a, b, c) and (b, a, d) become (a, d, c) and (d, b, c)
        T[t * 3] = a, T[t * 3 + 1] = d, T[t * 3 + 2] = c;
        T[o * 3] = d, T[o * 3 + 1] = b, T[o * 3 + 2] = c;
        of[b].splice(of[b].indexOf(t), 1);
        of[a].splice(of[a].indexOf(o), 1);
        of[d].push(t);
        of[c].push(o);
        turned++;
        break;
      }
    }
    if (!turned && !m.even) break;
    if (!m.even || pass === 4) continue;
    for (let v = 0; v < nv; v++) {
      if (!m.even[v] || same[v] !== v || pin[v] || of[v].length < 3) continue;
      ring(v, near);
      if (near.some((w) => held(v, w))) continue;
      const was = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], to = [0, 0, 0], P = pos as Float32Array, had = least(v);
      for (const w of near) for (let q = 0; q < 3; q++) to[q] += (pos[w * 3 + q] - was[q]) / near.length;
      const up = to[0] * N[v * 3] + to[1] * N[v * 3 + 1] + to[2] * N[v * 3 + 2];
      for (let q = 0; q < 3; q++) to[q] -= up * N[v * 3 + q];
      // (along a fold and not over it: no plane it lies in may be left by more than a hair)
      let k = 0.7;
      for (const t of of[v]) {
        facing(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]);
        const away = Math.abs(n[0] * to[0] + n[1] * to[1] + n[2] * to[2]);
        if (away * k > EVEN * size[v]) k = (EVEN * size[v]) / away;
      }
      for (let q = 0; q < 3; q++) P[v * 3 + q] = was[q] + to[q] * k;
      if (least(v) <= had) for (let q = 0; q < 3; q++) P[v * 3 + q] = was[q];
    }
  }
  const tri: number[] = [], region: number[] = [];
  for (let t = 0; t < nt; t++) if (!dead[t]) tri.push(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]), region.push(R[t]);
  return { tri, region, same, pos };
}
