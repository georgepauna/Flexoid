import { BONE_COUNT } from '../core/bones';

/**
 * Thinning for the game build. Nearly everything a character is made of is a
 * grid (a loft, a sweep, a ball, a sheet), so the mesh is thinned the way it
 * was made: whole rows and columns come out, cheapest first, until the figure
 * fits its triangle budget. What is left keeps its own vertices, so normals,
 * UVs, painted colours and skin weights need no interpolation, and a seam
 * stays a seam.
 *
 * The cost of taking a line out is how far the surface moves (the removed
 * points against the straight run between the lines either side) and how far
 * the skin weights would be off, as a distance: the rows that carry an elbow
 * are straight in the T-pose and would otherwise be the first to go.
 */
export interface ThinMesh {
  pos: ArrayLike<number>;
  si: ArrayLike<number>;
  sw: ArrayLike<number>;
  idx: ArrayLike<number>;
  /** (first vertex, rows, columns) per grid, as Sink records them. */
  grids: number[];
  /** Triangles to leave out before counting (hidden under something), one flag each. */
  hidden?: Uint8Array | null;
  /** Costs are multiplied by this: above 1 for what should keep its shape longest (the face). */
  care?: number;
  /** The same grid by grid, on top of `care`: where some of a mesh matters more than the rest (what sheathes a thing). */
  cares?: ArrayLike<number>;
  /** The fewest sides a ring of each grid keeps, where it is more than three. */
  sides?: ArrayLike<number>;
  /** Painted colours, three per vertex: with `shade`, a line whose shade its neighbours cannot stand in for costs as well. */
  col?: ArrayLike<number> | null;
  /** Shapes laid over the mesh (a mouth that opens), three per vertex each: a line that a shape bends at is as dear as one the surface bends at. */
  moves?: ArrayLike<number>[];
  /**
   * A picture painted on the mesh (a face), where its vertices are on it, and its pixels (RGBA, `size` square).
   * Taking a line out slides what is painted between its neighbours over the surface: that costs as far as it
   * slides, where the picture changes along the way (a lash line, a lip) and nothing where it is plain skin.
   */
  paint?: { uv: ArrayLike<number>; data: ArrayLike<number>; size: number } | null;
  /** Lines that never go, as (grid, axis, line) with the grid's place in `grids`; and (grid, axis, first, last) for two lines that never come to lie next to each other. As `Sink` records them. */
  frame?: number[];
  pockets?: number[];
}

interface Grid {
  m: number;
  base: number;
  R: number;
  C: number;
  rows: number[];
  cols: number[];
  flip: boolean;
  /** Prefix sums over the quads that are there, (R) × (C), and over those that never were (torn away, cut out). */
  sum: Int32Array;
  gone: Int32Array;
  tris: number;
  ver: number;
  closed: boolean;
  care: number;
  sides: number;
  /** Rows and columns that stay whatever they cost, and pairs of them (first * 65536 + last) that keep a line between them. */
  fixed: [Set<number>, Set<number>];
  apart: [Set<number>, Set<number>];
}
interface Cand {
  err: number;
  g: number;
  /** 0: a row, 1: a column. */
  axis: number;
  id: number;
  ver: number;
}

const _acc = new Float32Array(BONE_COUNT);

export interface ThinResult {
  /** New triangle lists, one per mesh. */
  idx: Uint32Array[];
  triangles: number;
  /** The largest cost paid, in the units of the positions. */
  worst: number;
}

/**
 * `target`: stop at this many triangles. `tolerance`: stop sooner, when the
 * cheapest line left would cost more than this (a length): with a target of 0
 * the figure is thinned by what is lost and not by a count. `shade` is the
 * length one whole step of painted colour (black to white) counts as.
 */
export function thin(meshes: ThinMesh[], target: number, lever: number, tolerance = Infinity, shade = 0): ThinResult {
  const grids: Grid[] = [];
  const free: number[][] = meshes.map(() => []);
  let total = 0;
  meshes.forEach((mesh, m) => {
    const nv = mesh.pos.length / 3;
    const owner = new Int32Array(nv).fill(-1);
    const first = grids.length;
    for (let k = 0; k < mesh.grids.length; k += 3) {
      const base = mesh.grids[k], R = mesh.grids[k + 1], C = mesh.grids[k + 2];
      for (let v = base; v < base + R * C; v++) owner[v] = grids.length;
      grids.push({ m, base, R, C, rows: Array.from({ length: R }, (_, i) => i), cols: Array.from({ length: C }, (_, i) => i), flip: false, sum: new Int32Array(R * C), gone: new Int32Array(R * C), tris: 0, ver: 0, closed: false, care: (mesh.care ?? 1) * (mesh.cares?.[k / 3] ?? 1), sides: Math.max(3, mesh.sides?.[k / 3] ?? 3), fixed: [new Set(), new Set()], apart: [new Set(), new Set()] });
    }
    for (let k = 0; k < (mesh.frame?.length ?? 0); k += 3) grids[first + mesh.frame![k]]?.fixed[mesh.frame![k + 1]].add(mesh.frame![k + 2]);
    for (let k = 0; k < (mesh.pockets?.length ?? 0); k += 4) grids[first + mesh.pockets![k]]?.apart[mesh.pockets![k + 1]].add(mesh.pockets![k + 2] * 65536 + mesh.pockets![k + 3]);
    const decided = new Uint8Array(grids.length - first);
    const ix = mesh.idx;
    for (let t = 0; t < ix.length; t += 3) {
      const out = mesh.hidden && mesh.hidden[t / 3];
      const a = ix[t], b = ix[t + 1], c = ix[t + 2];
      const gi = owner[a];
      if (gi < 0 || owner[b] !== gi || owner[c] !== gi) {
        if (out) continue;
        free[m].push(a, b, c);
        total++;
        continue;
      }
      const g = grids[gi];
      const la = a - g.base, lb = b - g.base, lc = c - g.base;
      const ra = (la / g.C) | 0, rb = (lb / g.C) | 0, rc = (lc / g.C) | 0;
      const ca = la % g.C, cb = lb % g.C, cc = lc % g.C;
      const i = Math.min(ra, rb, rc), j = Math.min(ca, cb, cc);
      if (Math.max(ra, rb, rc) !== i + 1 || Math.max(ca, cb, cc) !== j + 1) {
        if (out) continue;
        free[m].push(a, b, c);
        total++;
        continue;
      }
      // 1: to be drawn; 2: hidden under something, so it may be drawn or not, whichever is cheaper
      if (out) { if (!g.sum[i * g.C + j]) g.sum[i * g.C + j] = 2; }
      else g.sum[i * g.C + j] = 1;
      if (!decided[gi - first]) {
        // which way round the grid was drawn: the corner after (i, j) or (i, j+1) says
        const v = [la, lb, lc];
        const k0 = v.indexOf(i * g.C + j);
        if (k0 >= 0) {
          g.flip = v[(k0 + 1) % 3] !== i * g.C + j + 1;
          decided[gi - first] = 1;
        } else {
          const k1 = v.indexOf(i * g.C + j + 1);
          g.flip = v[(k1 + 1) % 3] !== (i + 1) * g.C + j + 1;
          decided[gi - first] = 1;
        }
      }
    }
  });
  const P = (g: Grid, r: number, c: number) => (g.base + r * g.C + c) * 3;
  const same = (p: ArrayLike<number>, a: number, b: number) => {
    const dx = p[a] - p[b], dy = p[a + 1] - p[b + 1], dz = p[a + 2] - p[b + 2];
    return dx * dx + dy * dy + dz * dz < 1e-13;
  };
  for (const g of grids) {
    const p = meshes[g.m].pos;
    // a closed grid carries its seam twice: the last column lies on the first
    g.closed = g.C > 3;
    for (let r = 0; r < g.R && g.closed; r++) if (!same(p, P(g, r, 0), P(g, r, g.C - 1))) g.closed = false;
    // quads there → prefix sums, so any block of them is counted in one step
    const s = g.sum, e = g.gone, C = g.C;
    const q = s.slice();
    s.fill(0);
    for (let i = 1; i < g.R; i++) for (let j = 1; j < C; j++) {
      const was = q[(i - 1) * C + j - 1];
      s[i * C + j] = (was === 1 ? 1 : 0) + s[(i - 1) * C + j] + s[i * C + j - 1] - s[(i - 1) * C + j - 1];
      e[i * C + j] = (was === 0 ? 1 : 0) + e[(i - 1) * C + j] + e[i * C + j - 1] - e[(i - 1) * C + j - 1];
    }
  }
  const count = (s: Int32Array, C: number, r0: number, r1: number, c0: number, c1: number) => s[r1 * C + c1] - s[r0 * C + c1] - s[r1 * C + c0] + s[r0 * C + c0];
  /** Walk the quads left in a grid; `emit` gets the corners of each triangle. */
  const walk = (g: Grid, emit: ((a: number, b: number, c: number) => void) | null): number => {
    const p = meshes[g.m].pos, s = g.sum, C = g.C;
    let n = 0;
    for (let i = 0; i + 1 < g.rows.length; i++) {
      const r0 = g.rows[i], r1 = g.rows[i + 1];
      for (let j = 0; j + 1 < g.cols.length; j++) {
        const c0 = g.cols[j], c1 = g.cols[j + 1];
        // a block is drawn if any of it shows: what is seen is never left out
        if (!count(s, C, r0, r1, c0, c1)) continue;
        const a = P(g, r0, c0), b = P(g, r0, c1), c = P(g, r1, c0), d = P(g, r1, c1);
        if (!same(p, a, b) && !same(p, b, c) && !same(p, a, c)) {
          n++;
          if (emit) g.flip ? emit(a / 3, c / 3, b / 3) : emit(a / 3, b / 3, c / 3);
        }
        if (!same(p, b, d) && !same(p, d, c) && !same(p, b, c)) {
          n++;
          if (emit) g.flip ? emit(b / 3, c / 3, d / 3) : emit(b / 3, d / 3, c / 3);
        }
      }
    }
    return n;
  };
  for (const g of grids) total += g.tris = walk(g, null);

  /** How far vertex q is from the run a → b, and how far its weights are from the blend. */
  const off = (mesh: ThinMesh, q: number, a: number, b: number): number => {
    const p = mesh.pos;
    const ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2];
    const ux = p[b * 3] - ax, uy = p[b * 3 + 1] - ay, uz = p[b * 3 + 2] - az;
    const wx = p[q * 3] - ax, wy = p[q * 3 + 1] - ay, wz = p[q * 3 + 2] - az;
    const uu = ux * ux + uy * uy + uz * uz;
    let t = uu > 1e-14 ? (wx * ux + wy * uy + wz * uz) / uu : 0.5;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = Math.hypot(wx - ux * t, wy - uy * t, wz - uz * t);
    const si = mesh.si, sw = mesh.sw;
    for (let k = 0; k < 4; k++) {
      _acc[si[q * 4 + k]] += sw[q * 4 + k];
      _acc[si[a * 4 + k]] -= (1 - t) * sw[a * 4 + k];
      _acc[si[b * 4 + k]] -= t * sw[b * 4 + k];
    }
    let w = 0;
    for (let k = 0; k < 4; k++)
      for (const v of [q, a, b]) {
        const bone = si[v * 4 + k];
        w += Math.abs(_acc[bone]);
        _acc[bone] = 0;
      }
    let e = Math.max(d, 0.5 * w * lever);
    const paint = mesh.paint;
    if (paint && uu > 1e-14) {
      const uv = paint.uv, au = uv[a * 2], av = uv[a * 2 + 1], du = uv[b * 2] - au, dv = uv[b * 2 + 1] - av, qu = uv[q * 2], qv = uv[q * 2 + 1];
      const dd = du * du + dv * dv;
      const slide = dd > 1e-12 ? Math.hypot(qu - au - t * du, qv - av - t * dv) * Math.sqrt(uu / dd) : 0;
      if (slide > e * 0.25) {
        // how much the picture changes on the way from one neighbour over this point to the other
        let lo = 255, hi = 0;
        for (let k = 0; k <= 12; k++) {
          const f = k / 6, x = f < 1 ? au + (qu - au) * f : qu + (au + du - qu) * (f - 1), y = f < 1 ? av + (qv - av) * f : qv + (av + dv - qv) * (f - 1);
          const o = (Math.min(paint.size - 1, Math.max(0, (y * paint.size) | 0)) * paint.size + Math.min(paint.size - 1, Math.max(0, (x * paint.size) | 0))) * 4;
          const l = 0.3 * paint.data[o] + 0.6 * paint.data[o + 1] + 0.1 * paint.data[o + 2];
          if (l < lo) lo = l;
          if (l > hi) hi = l;
        }
        e = Math.max(e, slide * Math.min(1, (hi - lo) / 64));
      }
    }
    for (const m of mesh.moves ?? []) e = Math.max(e, Math.hypot(m[q * 3] - (1 - t) * m[a * 3] - t * m[b * 3], m[q * 3 + 1] - (1 - t) * m[a * 3 + 1] - t * m[b * 3 + 1], m[q * 3 + 2] - (1 - t) * m[a * 3 + 2] - t * m[b * 3 + 2]));
    const col = shade ? mesh.col : null;
    if (col) for (let k = 0; k < 3; k++) e = Math.max(e, shade * Math.abs(col[q * 3 + k] - (1 - t) * col[a * 3 + k] - t * col[b * 3 + k]));
    return e;
  };
  /** Cost of taking out row or column `id`: the worst any point between its neighbours ends up off. */
  const cost = (g: Grid, axis: number, id: number): number => {
    const mesh = meshes[g.m];
    const line = axis ? g.cols : g.rows, across = axis ? g.rows : g.cols;
    const k = line.indexOf(id);
    if (k <= 0 || k >= line.length - 1) return Infinity;
    // a ring keeps three sides, a strip two lines
    if (line.length <= (axis && g.closed ? g.sides + 1 : 2)) return Infinity;
    const lo = line[k - 1], hi = line[k + 1];
    if (g.fixed[axis].has(id) || g.apart[axis].has(lo * 65536 + hi)) return Infinity;
    let worst = 0;
    // a block that would join cloth to a hole or to a torn edge closes it: that costs the size of what is closed
    const p = mesh.pos;
    for (let i = 0; i + 1 < across.length; i++) {
      const x0 = across[i], x1 = across[i + 1];
      const r0 = axis ? x0 : lo, r1 = axis ? x1 : hi, c0 = axis ? lo : x0, c1 = axis ? hi : x1;
      const gone = count(g.gone, g.C, r0, r1, c0, c1);
      if (!gone || !count(g.sum, g.C, r0, r1, c0, c1)) continue;
      const a = P(g, r0, c0), b = P(g, r0, c1), c = P(g, r1, c0);
      const area = Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]) * Math.hypot(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]);
      const e = Math.sqrt((area * gone) / ((r1 - r0) * (c1 - c0)));
      if (e > worst) worst = e;
    }
    for (const x of across) {
      const a = axis ? g.base + x * g.C + lo : g.base + lo * g.C + x;
      const b = axis ? g.base + x * g.C + hi : g.base + hi * g.C + x;
      for (let q = lo + 1; q < hi; q++) {
        const e = off(mesh, axis ? g.base + x * g.C + q : g.base + q * g.C + x, a, b);
        if (e > worst) worst = e;
      }
    }
    return worst * g.care;
  };

  // a binary heap of what could come out, cheapest on top; costs are brought up to date when they surface
  const heap: Cand[] = [];
  const push = (c: Cand) => {
    let i = heap.length;
    heap.push(c);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].err <= c.err) break;
      heap[i] = heap[p];
      i = p;
    }
    heap[i] = c;
  };
  const pop = (): Cand => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      let i = 0;
      for (;;) {
        let k = 2 * i + 1;
        if (k >= heap.length) break;
        if (k + 1 < heap.length && heap[k + 1].err < heap[k].err) k++;
        if (heap[k].err >= last.err) break;
        heap[i] = heap[k];
        i = k;
      }
      heap[i] = last;
    }
    return top;
  };
  grids.forEach((g, gi) => {
    if (!g.tris) return;
    for (let axis = 0; axis < 2; axis++) {
      const n = axis ? g.C : g.R;
      for (let id = 1; id < n - 1; id++) {
        const err = cost(g, axis, id);
        if (isFinite(err)) push({ err, g: gi, axis, id, ver: 0 });
      }
    }
  });
  let worst = 0;
  while (total > target && heap.length) {
    const c = pop();
    const g = grids[c.g];
    if (!g.tris) continue;
    if (c.ver !== g.ver) {
      c.err = cost(g, c.axis, c.id);
      c.ver = g.ver;
      if (!isFinite(c.err)) continue;
      if (heap.length && c.err > heap[0].err) {
        push(c);
        continue;
      }
    }
    if (c.err > tolerance) break;
    const line = c.axis ? g.cols : g.rows;
    const k = line.indexOf(c.id);
    if (k <= 0 || k >= line.length - 1) continue;
    line.splice(k, 1);
    g.ver++;
    const n = walk(g, null);
    total += n - g.tris;
    g.tris = n;
    if (c.err > worst) worst = c.err;
  }
  const out = free.map((f) => f.slice());
  for (const g of grids) if (g.tris) walk(g, (a, b, c) => out[g.m].push(a, b, c));
  return { idx: out.map((o) => Uint32Array.from(o)), triangles: total, worst };
}
