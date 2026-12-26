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
  /** By corner: lengths along Y count for so much. Under 1, triangles are drawn out along it, as cloth hangs. */
  tall?: Float32Array;
}
export interface Facets {
  /** Triangles that are left, by the corners of the mesh that was given, and the region of each. */
  tri: number[];
  region: number[];
  /** Every corner's own: the first that lies where it does. */
  same: Int32Array;
}

/** How many planes a corner's error is kept as: a symmetrical 4 by 4, and the surface it was summed over. */
const Q = 11;
/** Past so many times the length wanted no edge is made. */
const LONGEST = 1.7;
/** A triangle turns by no more than this while its corner is moved (a cosine). */
const TURN = 0.25;

/** A number from 0 to 1 that is always the same for the same place. */
export const chance = (x: number, y: number, z: number, n: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + n * 53.3) * 43758.5453;
  return s - Math.floor(s);
};

export function cut(m: Cut): Facets {
  const { pos, size, give, pin, seen } = m, nv = pos.length / 3, tall = m.tall, parts = m.parts ?? 0, sums = m.sums;
  // corners that lie in one place are one
  const same = new Int32Array(nv), first = new Map<string, number>();
  for (let v = 0; v < nv; v++) {
    const key = `${Math.round(pos[v * 3] * 2e4)} ${Math.round(pos[v * 3 + 1] * 2e4)} ${Math.round(pos[v * 3 + 2] * 2e4)}`, at = first.get(key);
    if (at === undefined) first.set(key, (same[v] = v));
    else {
      same[v] = at;
      if (pin[v]) pin[at] = 1;
      if (seen[v]) seen[at] = 1;
      if (size[v] < size[at]) size[at] = size[v];
      if (give[v] < give[at]) give[at] = give[v];
      if (sums) for (let k = 0; k < parts; k++) sums[at * parts + k] += sums[v * parts + k];
    }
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
    const x = pos[a * 3] - pos[b * 3], y = (pos[a * 3 + 1] - pos[b * 3 + 1]) * (tall ? (tall[a] + tall[b]) / 2 : 1), z = pos[a * 3 + 2] - pos[b * 3 + 2];
    return Math.sqrt(x * x + y * y + z * z);
  };
  /** How well shaped a triangle is: 1 for one of even sides, 0 for a line. */
  const shape = (a: number, b: number, c: number): number => {
    const la = far(b, c), lb = far(c, a), lc = far(a, b), s = (la + lb + lc) / 2, area = s * (s - la) * (s - lb) * (s - lc);
    return area > 0 ? (6.928203230275509 * Math.sqrt(area)) / (la * la + lb * lb + lc * lc) : 0;
  };

  /** The corners round a corner. */
  const ring = (u: number, out: number[]): number[] => {
    out.length = 0;
    for (const t of of[u]) for (let k = 0; k < 3; k++) { const v = T[t * 3 + k]; if (v !== u && !out.includes(v)) out.push(v); }
    return out;
  };
  const stamp = new Int32Array(nv), onto = new Int32Array(nv).fill(-1), near: number[] = [], other: number[] = [];
  // the next to go is on top: a heap of [cost, corner, stamp]
  const heap: [number, number, number][] = [];
  const before = (a: [number, number, number], b: [number, number, number]) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  const push = (e: [number, number, number]) => {
    let i = heap.length;
    heap.push(e);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!before(e, heap[p])) break;
      heap[i] = heap[p];
      i = p;
    }
    heap[i] = e;
  };
  const pop = (): [number, number, number] => {
    const top = heap[0], e = heap.pop()!;
    if (heap.length) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && before(heap[c + 1], heap[c])) c++;
        if (!before(heap[c], e)) break;
        heap[i] = heap[c];
        i = c;
      }
      heap[i] = e;
    }
    return top;
  };
  /** Where a corner would best go, and what that costs. */
  const weigh = (u: number): void => {
    stamp[u]++;
    onto[u] = -1;
    if (pin[u] || !of[u].length) return;
    ring(u, near);
    const lines = near.filter((v) => held(u, v));
    // on one line it goes along it; where lines meet or end it stays
    if (lines.length && lines.length !== 2) return;
    let best = 1;
    for (const v of lines.length ? lines : near) {
      const s = (size[u] + size[v]) / 2, l = far(u, v) / s, g = give[u] < give[v] ? give[u] : give[v], p = l * l + off(u, v) / (g * g);
      if (p >= best || !fits(u, v, s)) continue;
      best = p;
      onto[u] = v;
    }
    if (onto[u] >= 0) push([best, u, stamp[u]]);
  };
  const fits = (u: number, v: number, s: number): boolean => {
    ring(v, other);
    // the two may share no more corners than the triangles between them have, or the surface folds onto itself
    let shared = 0, between = 0;
    for (const w of near) if (other.includes(w)) shared++;
    for (const t of of[u]) if (T[t * 3] === v || T[t * 3 + 1] === v || T[t * 3 + 2] === v) between++;
    if (shared !== between || near.length + other.length - shared - 2 > 11) return false;
    for (const t of of[u]) {
      const i = T[t * 3] === u ? 0 : T[t * 3 + 1] === u ? 1 : 2, a = T[t * 3 + ((i + 1) % 3)], b = T[t * 3 + ((i + 2) % 3)];
      if (a === v || b === v) continue;
      if (far(v, a) > LONGEST * s || far(v, b) > LONGEST * s) return false;
      const had = facing(u, a, b), x = n[0], y = n[1], z = n[2];
      if (!facing(v, a, b) || (had && n[0] * x + n[1] * y + n[2] * z < TURN)) return false;
      const q = shape(v, a, b);
      if (q < 0.22 && q < shape(u, a, b)) return false;
    }
    return true;
  };
  for (let v = 0; v < nv; v++) if (same[v] === v) weigh(v);
  const round: number[] = [];
  while (heap.length) {
    const [, u, s] = pop(), v = onto[u];
    if (s !== stamp[u] || v < 0) continue;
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
    for (const w of [v, ...round]) weigh(w);
  }

  // Two triangles that lie nearly in one plane are parted along whichever way makes the better two.
  for (let pass = 0; pass < 3; pass++) {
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
    if (!turned) break;
  }
  const tri: number[] = [], region: number[] = [];
  for (let t = 0; t < nt; t++) if (!dead[t]) tri.push(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]), region.push(R[t]);
  return { tri, region, same };
}
