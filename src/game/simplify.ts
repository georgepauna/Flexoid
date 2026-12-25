import { BONE_COUNT } from '../core/bones';
import { hyp } from '../core/math';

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
  /** The vertices where they are in a few poses of the figure: a line costs as far as its points are out of place in any of them. */
  poses?: ArrayLike<number>[];
  idx: ArrayLike<number>;
  /** (first vertex, rows, columns) per grid, as Sink records them. */
  grids: number[];
  /** Triangles to leave out before counting (hidden under something), one flag each. */
  hidden?: Uint8Array | null;
  /** What a line's shape costs is multiplied by this: above 1 for what should keep its shape longest (the face). */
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
  /** None of its grids goes altogether: a hand is thinned to a wedge and never to nothing, which would leave its fingers in the air. */
  whole?: boolean;
  /**
   * For layers that lie on each other, with a `room` to keep between them: a number the others name this mesh
   * by, its normals, and per vertex the grid straight under it and the one over it.
   */
  id?: number;
  nor?: ArrayLike<number>;
  under?: Lie | null;
  over?: Lie | null;
}
/**
 * Per vertex, the grids that lie under it (or over it): each one's mesh by `id` (-1: no more), the grid's place
 * in that mesh's `grids`, where on the grid as a row and a column with their fractions, and how far off it is.
 */
export interface Lie {
  /** How many of them a vertex has places for; those it has come first. */
  per: number;
  mesh: Int32Array;
  grid: Int32Array;
  row: Float32Array;
  col: Float32Array;
  gap: Float32Array;
}

interface Grid {
  m: number;
  base: number;
  R: number;
  C: number;
  rows: number[];
  cols: number[];
  flip: boolean;
  /** Columns whose quads the full build cut along the other diagonal (one half of a face, the other in a mirror), if any. */
  turn: Uint8Array | null;
  /** Prefix sums over the quads that are there, (R) × (C), and over those that never were (torn away, cut out). */
  sum: Int32Array;
  gone: Int32Array;
  tris: number;
  ver: number;
  closed: boolean;
  /** Its last row lies on its first: a loop (the ring a strap hangs by, the frame of a buckle, the rim of a lens). */
  loop: boolean;
  care: number;
  sides: number;
  /** Rows and columns that stay whatever they cost, and pairs of them (first * 65536 + last) that keep a line between them. */
  fixed: [Set<number>, Set<number>];
  apart: [Set<number>, Set<number>];
  /** The grids that lie on this one: a line of theirs that would dive under it is cheaper once this one is thinned there. */
  on: Set<number>;
  /** Has something under it or over it that its lines cost by. */
  layered: boolean;
  /** Rows and columns that cost more than their shape for what lies under them, with the cost they were last offered at and what their shape costs: cheaper once that is thinned. */
  held: [Map<number, number[]>, Map<number, number[]>];
}
interface Cand {
  err: number;
  /** How far the surface moves, of `err`: the rest is layers. */
  shape: number;
  /** How many lines had gone when this was worked out. */
  when: number;
  g: number;
  /** 0: a row, 1: a column. */
  axis: number;
  id: number;
  ver: number;
}

const sq = (x: number, y: number, z: number) => x * x + y * y + z * z;
const _acc = new Float32Array(BONE_COUNT);
const _p = [0, 0, 0], _new = [0, 0, 0], _was = [0, 0, 0];
/** An outer layer under the one it lies on shows as a patch of the wrong colour: that is this many times worse than a surface as far out of place. */
const DIVE = 8;
/** What a link of a thing's chain is dearer than its size says: gone one by one, they leave what hangs by them in the air. */
const LINK = 5;

export interface ThinResult {
  /** New triangle lists, one per mesh. */
  idx: Uint32Array[];
  triangles: number;
  /** The largest cost paid, in the units of the positions. */
  worst: number;
}

/** The box round all of these points. */
export function boundsOf(all: ArrayLike<number>[]): { lo: number[]; hi: number[] } {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of all) for (let i = 0; i < p.length; i++) { const k = i % 3; if (p[i] < lo[k]) lo[k] = p[i]; if (p[i] > hi[k]) hi[k] = p[i]; }
  return { lo, hi };
}
/** What of a list of triangles hangs together, by where its corners are (a box has each of them three times): which triangles, and half of how big it is. */
function pieces(pos: ArrayLike<number>, ix: number[]): { tris: number[]; half: number; lo: number[]; hi: number[] }[] {
  const at = new Map<string, number>(), top: number[] = [], find = (i: number) => { while (top[i] !== i) i = top[i] = top[top[i]]; return i; };
  const corner = ix.map((v) => { const key = `${pos[v * 3]} ${pos[v * 3 + 1]} ${pos[v * 3 + 2]}`; let k = at.get(key); if (k === undefined) at.set(key, (k = top.push(top.length) - 1)); return k; });
  for (let t = 0; t < ix.length; t += 3) for (const k of [1, 2]) { const a = find(corner[t]), b = find(corner[t + k]); if (a !== b) top[Math.max(a, b)] = Math.min(a, b); }
  const out = new Map<number, { tris: number[]; lo: number[]; hi: number[] }>();
  for (let i = 0; i < ix.length; i++) {
    const r = find(corner[i]), o = out.get(r) ?? out.set(r, { tris: [], lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] }).get(r)!;
    if (i % 3 === 0) o.tris.push(i / 3);
    for (let k = 0; k < 3; k++) { const x = pos[ix[i] * 3 + k]; o.lo[k] = Math.min(o.lo[k], x); o.hi[k] = Math.max(o.hi[k], x); }
  }
  return [...out.values()].map((o) => ({ ...o, half: hyp(o.hi[0] - o.lo[0], o.hi[1] - o.lo[1], o.hi[2] - o.lo[2]) / 2 }));
}

/**
 * `target`: stop at this many triangles. `tolerance`: stop sooner, when the
 * cheapest line left would cost more than this (a length): with a target of 0
 * the figure is thinned by what is lost and not by a count. `shade` is the
 * length one whole step of painted colour (black to white) counts as. `bits`:
 * what is no grid (a box: a key, a stud, a fringe) may go as well, each whole
 * and at half its size, which is what a ball costs that is taken away; and a
 * rod that would be gone costs half its length, not its thickness. What a
 * thing's own length is measured to stays.
 */
export function thin(meshes: ThinMesh[], target: number, lever: number, tolerance = Infinity, shade = 0, room = 0, bits = false): ThinResult {
  const grids: Grid[] = [];
  const free: number[][] = meshes.map(() => []);
  const firsts: number[] = [], owners: Int32Array[] = [];
  let total = 0;
  meshes.forEach((mesh, m) => {
    const nv = mesh.pos.length / 3;
    const owner = new Int32Array(nv).fill(-1);
    const first = grids.length;
    firsts.push(first);
    owners.push(owner);
    for (let k = 0; k < mesh.grids.length; k += 3) {
      const base = mesh.grids[k], R = mesh.grids[k + 1], C = mesh.grids[k + 2];
      for (let v = base; v < base + R * C; v++) owner[v] = grids.length;
      grids.push({ m, base, R, C, rows: Array.from({ length: R }, (_, i) => i), cols: Array.from({ length: C }, (_, i) => i), flip: false, turn: null, sum: new Int32Array(R * C), gone: new Int32Array(R * C), tris: 0, ver: 0, closed: false, loop: false, care: (mesh.care ?? 1) * (mesh.cares?.[k / 3] ?? 1), sides: Math.max(3, mesh.sides?.[k / 3] ?? 3), fixed: [new Set(), new Set()], apart: [new Set(), new Set()], on: new Set(), layered: false, held: [new Map(), new Map()] });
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
      const lo = i * g.C + j, hi = lo + g.C + 1;
      if ((la === lo || lb === lo || lc === lo) && (la === hi || lb === hi || lc === hi)) (g.turn ??= new Uint8Array(g.C))[j] = 1;
      if (!decided[gi - first]) {
        // which way round the grid was drawn: along a row and then down the columns, or the other way (whichever
        // diagonal its quads are cut by)
        g.flip = (cb - ca) * (rc - ra) - (rb - ra) * (cc - ca) < 0;
        decided[gi - first] = 1;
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
    g.loop = g.R > 3;
    for (let c = 0; c < g.C && g.loop; c++) if (!same(p, P(g, 0, c), P(g, g.R - 1, c))) g.loop = false;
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
  /** Walk the quads left in a grid, all or those between some of its lines; `emit` gets the corners of each triangle. */
  const walk = (g: Grid, emit: ((a: number, b: number, c: number) => void) | null, i0 = 0, i1 = g.rows.length - 1, j0 = 0, j1 = g.cols.length - 1): number => {
    const p = meshes[g.m].pos, s = g.sum, C = g.C;
    let n = 0;
    for (let i = i0; i < i1; i++) {
      const r0 = g.rows[i], r1 = g.rows[i + 1];
      for (let j = j0; j < j1; j++) {
        const c0 = g.cols[j], c1 = g.cols[j + 1];
        // a block is drawn if any of it shows: what is seen is never left out
        if (!count(s, C, r0, r1, c0, c1)) continue;
        const a = P(g, r0, c0), b = P(g, r0, c1), c = P(g, r1, c0), d = P(g, r1, c1);
        // (cut along the diagonal the full build cut it by)
        const e = g.turn?.[c0] ? d : c, f = g.turn?.[c0] ? a : b;
        if (!same(p, a, b) && !same(p, b, e) && !same(p, a, e)) {
          n++;
          if (emit) g.flip ? emit(a / 3, e / 3, b / 3) : emit(a / 3, b / 3, e / 3);
        }
        if (!same(p, f, d) && !same(p, d, c) && !same(p, f, c)) {
          n++;
          if (emit) g.flip ? emit(f / 3, c / 3, d / 3) : emit(f / 3, d / 3, c / 3);
        }
      }
    }
    return n;
  };
  for (const g of grids) total += g.tris = walk(g, null);
  const ends = bits ? boundsOf(meshes.map((m) => m.pos)) : null, loose = bits ? meshes.flatMap((mesh, m) => pieces(mesh.pos, free[m]).map((b) => ({ m, ...b }))) : [];

  // Layers: per mesh and vertex, the grids under it and those over it by their places in `grids`
  const place = new Map<number, number>();
  if (room) meshes.forEach((mesh, m) => mesh.id !== undefined && place.set(mesh.id, m));
  const link = (lie: Lie | null | undefined, m: number, lying: boolean): Int32Array | null => {
    if (!room || !lie || !meshes[m].nor) return null;
    const out = new Int32Array(lie.mesh.length).fill(-1), own = owners[m];
    for (let k = 0; k < out.length; k++) {
      const v = (k / lie.per) | 0, o = lie.mesh[k] < 0 || own[v] < 0 ? undefined : place.get(lie.mesh[k]);
      if (o === undefined) continue;
      out[k] = firsts[o] + lie.grid[k];
      grids[own[v]].layered = true;
      if (lying) grids[out[k]].on.add(own[v]);
    }
    return out;
  };
  const under = meshes.map((mesh, m) => link(mesh.under, m, true)), over = meshes.map((mesh, m) => link(mesh.over, m, false));
  /** The place of `x` among the lines left: the last of them not after it, short of the last. */
  const seat = (line: number[], x: number): number => {
    let lo = 0, hi = line.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (line[mid] <= x) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  /** The point of the block between rows r0, r1 and columns c0, c1, drawn as its two triangles, that stands for row `r` and column `c` of the grid as it was made. */
  const spot = (g: Grid, r0: number, r1: number, c0: number, c1: number, r: number, c: number, out: number[]) => {
    const fr = (r - r0) / (r1 - r0), fc = (c - c0) / (c1 - c0);
    const p = meshes[g.m].pos, a = P(g, r0, c0), b = P(g, r0, c1), e = P(g, r1, c0), d = P(g, r1, c1);
    if (fr + fc <= 1) for (let k = 0; k < 3; k++) out[k] = p[a + k] + fc * (p[b + k] - p[a + k]) + fr * (p[e + k] - p[a + k]);
    else for (let k = 0; k < 3; k++) out[k] = p[d + k] + (1 - fc) * (p[e + k] - p[d + k]) + (1 - fr) * (p[b + k] - p[d + k]);
  };
  /** Where a grid's surface is now at a row and column of the grid it was made as, into `_p`: false where it draws nothing. */
  const where = (g: Grid, row: number, col: number): boolean => {
    if (!g.tris) return false;
    const i = seat(g.rows, row), j = seat(g.cols, col);
    const r0 = g.rows[i], r1 = g.rows[i + 1], c0 = g.cols[j], c1 = g.cols[j + 1];
    if (!count(g.sum, g.C, r0, r1, c0, c1)) return false;
    spot(g, r0, r1, c0, c1, row, col, _p);
    return true;
  };
  /**
   * Whether anything is drawn beside line `across[i]` between the lines `l0` and `l1` that cross it; with
   * `half`, only in the block after it.
   */
  const shown = (g: Grid, axis: number, l0: number, l1: number, across: number[], i: number, half: number): boolean => {
    const n = across.length - 1, ring = g.closed && !axis;
    for (let s = half; s < 2; s++) {
      let j = i - 1 + s;
      if (j < 0 || j >= n) {
        if (!ring) continue;
        j = j < 0 ? n - 1 : 0;
      }
      if (axis ? count(g.sum, g.C, across[j], across[j + 1], l0, l1) : count(g.sum, g.C, l0, l1, across[j], across[j + 1])) return true;
    }
    return false;
  };
  // of the line last costed: whether it would be cheaper with what is under it thinned, and how far the surface moves
  let held = false, shape = 0, low = 0;
  const slack = 3 * room, through = 60 * room;
  /**
   * What a layer costs that is `v` short of its room over the one under it: as far as that up to what lifting it
   * clear mends unseen, and steeply from there. Once it is through it is through: deeper costs no more than a
   * surface as far out of place again. Else, at a budget that layers in order cannot meet, what hangs free of
   * everything pays for them all (a coat's skirt down to three rows, and the seat under it through that).
   */
  const price = (v: number) => (v <= 0 ? 0 : v <= slack ? v : Math.min(slack + (v - slack) * DIVE, through + v));
  /**
   * What it costs two layers when the surface at vertex q moves from `_was` to `_new`: how much further the
   * upper one dives under the lower than before, where both are drawn. `end`: q is on a line that stays, and
   * has not moved; `after` and `drawn`: whether the surface is drawn there once the line is out, and whether
   * it was. What was out of sight under something and no longer is counts in full.
   */
  const dive = (g: Grid, q: number, end: boolean, after: boolean, drawn: boolean): number => {
    const mesh = meshes[g.m], n = mesh.nor!;
    let worst = 0;
    for (let side = 0; side < 2; side++) {
      // side 0: this is the upper layer, and what is under it may come through; side 1: this is the lower one, where it is drawn
      const to = (side ? over : under)[g.m];
      if (!to || (side ? !after || (end && drawn) : end)) continue;
      const lie = side ? mesh.over! : mesh.under!, up = side ? -1 : 1;
      for (let k = q * lie.per, e = k + lie.per; k < e && to[k] >= 0; k++) {
        if (!where(grids[to[k]], lie.row[k], lie.col[k])) continue;
        const lim = Math.min(lie.gap[k], room);
        const now = price(lim - up * ((_new[0] - _p[0]) * n[q * 3] + (_new[1] - _p[1]) * n[q * 3 + 1] + (_new[2] - _p[2]) * n[q * 3 + 2]));
        if (now <= 0) continue;
        const before = side && !drawn ? 0 : price(lim - up * ((_was[0] - _p[0]) * n[q * 3] + (_was[1] - _p[1]) * n[q * 3 + 1] + (_was[2] - _p[2]) * n[q * 3 + 2]));
        if (now - before > worst) worst = now - before;
        if (!side && now - before > low) low = now - before;
      }
    }
    return worst;
  };

  /** How far vertex q is from the run a → b, and how far its weights are from the blend. */
  const off = (mesh: ThinMesh, q: number, a: number, b: number): number => {
    const p = mesh.pos;
    const ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2];
    const ux = p[b * 3] - ax, uy = p[b * 3 + 1] - ay, uz = p[b * 3 + 2] - az;
    const wx = p[q * 3] - ax, wy = p[q * 3 + 1] - ay, wz = p[q * 3 + 2] - az;
    const uu = ux * ux + uy * uy + uz * uz;
    let t = uu > 1e-14 ? (wx * ux + wy * uy + wz * uz) / uu : 0.5;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    // (squared, till the furthest off is known)
    let far = sq(wx - ux * t, wy - uy * t, wz - uz * t);
    const si = mesh.si, sw = mesh.sw;
    for (let k = 0; k < 4; k++) {
      _acc[si[q * 4 + k]] += sw[q * 4 + k];
      _acc[si[a * 4 + k]] -= (1 - t) * sw[a * 4 + k];
      _acc[si[b * 4 + k]] -= t * sw[b * 4 + k];
    }
    let w = 0;
    for (let i = 0; i < 12; i++) {
      const bone = si[(i % 3 === 0 ? q : i % 3 === 1 ? a : b) * 4 + ((i / 3) | 0)];
      w += Math.abs(_acc[bone]);
      _acc[bone] = 0;
    }
    const s0 = 1 - t, q3 = q * 3, a3 = a * 3, b3 = b * 3;
    if (mesh.poses) for (const s of mesh.poses) far = Math.max(far, sq(s[q3] - s0 * s[a3] - t * s[b3], s[q3 + 1] - s0 * s[a3 + 1] - t * s[b3 + 1], s[q3 + 2] - s0 * s[a3 + 2] - t * s[b3 + 2]));
    let e = Math.max(Math.sqrt(far), 0.5 * w * lever);
    const paint = mesh.paint;
    if (paint && uu > 1e-14) {
      const uv = paint.uv, au = uv[a * 2], av = uv[a * 2 + 1], du = uv[b * 2] - au, dv = uv[b * 2 + 1] - av, qu = uv[q * 2], qv = uv[q * 2 + 1];
      const dd = du * du + dv * dv;
      const slide = dd > 1e-12 ? hyp(qu - au - t * du, qv - av - t * dv) * Math.sqrt(uu / dd) : 0;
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
    if (mesh.moves?.length) {
      far = 0;
      for (const m of mesh.moves) far = Math.max(far, sq(m[q3] - s0 * m[a3] - t * m[b3], m[q3 + 1] - s0 * m[a3 + 1] - t * m[b3 + 1], m[q3 + 2] - s0 * m[a3 + 2] - t * m[b3 + 2]));
      e = Math.max(e, Math.sqrt(far));
    }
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
    // a loop keeps three sides too, or goes whole: with two it is one bar, there and back (a ring closed up, a rim folded flat)
    const whole = !axis && g.loop && line.length === 4;
    const lo = whole ? line[0] : line[k - 1], hi = whole ? line[3] : line[k + 1];
    if (g.fixed[axis].has(id) || g.apart[axis].has(lo * 65536 + hi) || (whole && (g.fixed[0].has(line[1]) || g.fixed[0].has(line[2])))) return Infinity;
    // the last row between two ends that are points: without it there is nothing left to draw
    const last = (mesh.whole || bits) && !axis && line.length === 3 && [lo, hi].every((r) => g.cols.every((c) => same(mesh.pos, P(g, r, g.cols[0]), P(g, r, c))));
    if (last && mesh.whole) return Infinity;
    // (of a thing: a rod that goes is missed by its length, not by how thick it was)
    let worst = last ? Math.sqrt(sq(mesh.pos[P(g, hi, 0)] - mesh.pos[P(g, lo, 0)], mesh.pos[P(g, hi, 0) + 1] - mesh.pos[P(g, lo, 0) + 1], mesh.pos[P(g, hi, 0) + 2] - mesh.pos[P(g, lo, 0) + 2])) / 2 : 0;
    // a block that would join cloth to a hole or to a torn edge closes it: that costs the size of what is closed
    const p = mesh.pos;
    for (let i = 0; i + 1 < across.length; i++) {
      const x0 = across[i], x1 = across[i + 1];
      const r0 = axis ? x0 : lo, r1 = axis ? x1 : hi, c0 = axis ? lo : x0, c1 = axis ? hi : x1;
      const gone = count(g.gone, g.C, r0, r1, c0, c1);
      if (!gone || !count(g.sum, g.C, r0, r1, c0, c1)) continue;
      const a = P(g, r0, c0), b = P(g, r0, c1), c = P(g, r1, c0);
      const area = hyp(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]) * hyp(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]);
      const e = Math.sqrt((area * gone) / ((r1 - r0) * (c1 - c0)));
      if (e > worst) worst = e;
    }
    const dn = g.layered ? under[g.m] : null, up = g.layered ? over[g.m] : null, per = (mesh.under ?? mesh.over)?.per ?? 1, ring = !!axis && g.closed, n = line.length;
    let deep = 0;
    low = 0;
    for (let i = 0; i < across.length; i++) {
      const x = across[i];
      const at = (q: number) => (axis ? g.base + x * g.C + q : g.base + q * g.C + x);
      const a = at(lo), b = at(hi);
      for (let q = lo + 1; q < hi; q++) {
        const e = off(mesh, at(q), a, b);
        if (e > worst) worst = e;
      }
      if (!dn && !up) continue;
      // Layers. Looked at along this line, and along the middle of the block after it: a tube of three sides has its top there
      const p0 = k >= 2 ? k - 2 : ring ? n - 2 : -1, p1 = k + 2 < n ? k + 1 : ring ? 0 : -1;
      for (let half = 0; half < 2; half++) {
        if (half && (i + 1 >= across.length || across[i + 1] - x < 2)) break;
        const y = half ? (x + across[i + 1]) >> 1 : x;
        // the block the line is looked at in: the one after it, or for the last line the one before
        const j = i + 1 < across.length ? i : i - 1, y0 = across[j], y1 = across[j + 1];
        // what is drawn there now, either side of the line that goes, and once it is gone
        const after = shown(g, axis, lo, hi, across, i, half), b0 = shown(g, axis, lo, id, across, i, half), b1 = shown(g, axis, id, hi, across, i, half);
        for (let q = lo; q <= hi; q++) {
          const v = axis ? g.base + y * g.C + q : g.base + q * g.C + y;
          if (!((dn && dn[v * per] >= 0) || (up && up[v * per] >= 0))) continue;
          const end = q === lo || q === hi;
          let drawn = q < id ? b0 : q > id ? b1 : b0 || b1;
          if (end) {
            // an end stays where it is: it counts where it was out of sight, under something, and no longer is
            if (!after || !up || drawn) continue;
            const pj = q === lo ? p0 : p1;
            if (pj >= 0 && shown(g, axis, line[pj], line[pj + 1], across, i, half)) continue;
          }
          const m0 = q <= id ? lo : id, m1 = q <= id ? id : hi;
          if (axis) { spot(g, y0, y1, lo, hi, y, q, _new); spot(g, y0, y1, m0, m1, y, q, _was); }
          else { spot(g, lo, hi, y0, y1, q, y, _new); spot(g, m0, m1, y0, y1, q, y, _was); }
          const e = dive(g, v, end, after, drawn);
          if (e > deep) deep = e;
        }
      }
    }
    // (and of a thing, a loop that goes whole may be a link of the chain the rest of it hangs by)
    if (whole && bits) worst *= LINK;
    shape = worst * g.care;
    held = low > worst;
    // a layer that comes through is as bad wherever it is: care is for shape
    return Math.max(worst * g.care, deep);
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
        if (isFinite(err)) push({ err, shape, when: 0, g: gi, axis, id, ver: 0 });
        if (isFinite(err) && held) g.held[axis].set(id, [err, shape]);
      }
    }
  });
  loose.forEach((b, i) => ends!.lo.every((x, k) => b.lo[k] > x + 1e-6) && ends!.hi.every((x, k) => b.hi[k] < x - 1e-6) && push({ err: b.half, shape: b.half, when: 0, g: -1 - i, axis: 0, id: 0, ver: 0 }));
  let worst = 0, when = 0;
  const stale = new Set<number>(), lost = new Set<number>();
  while (total > target && heap.length) {
    const c = pop();
    if (c.g < 0) {
      if (c.err > tolerance) break;
      const b = loose[-1 - c.g];
      for (const t of b.tris) lost.add(b.m * 2 ** 32 + t);
      total -= b.tris.length;
      if (c.err > worst) worst = c.err;
      continue;
    }
    const g = grids[c.g];
    if (!g.tris) continue;
    // a line is costed again when its grid has changed, or anything has where it lies on something
    if (c.ver !== g.ver || (g.layered && c.when !== when)) {
      c.err = cost(g, c.axis, c.id);
      c.shape = shape;
      c.ver = g.ver;
      c.when = when;
      if (isFinite(c.err) && held) g.held[c.axis].set(c.id, [c.err, c.shape]);
      else g.held[c.axis].delete(c.id);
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
    // (only the blocks either side of it change)
    const whole = !c.axis && g.loop && line.length === 4, from = whole ? 0 : k - 1, lines = whole ? 2 : 1;
    const beside = (to: number) => (c.axis ? walk(g, null, 0, g.rows.length - 1, from, to) : walk(g, null, from, to));
    const were = beside(from + lines + 1);
    line.splice(from + 1, lines);
    g.ver++;
    when++;
    g.held[c.axis].delete(c.id);
    const n = beside(from + 1) - were;
    total += n;
    g.tris += n;
    if (c.shape > worst) worst = c.shape;
    // a line of what lies on this grid that was dear for diving under it may be cheap now, and is offered again:
    // every so often, not at once (there are many, and most stay dear)
    for (const d of g.on) if (d !== c.g) stale.add(d);
    if (when % 32) continue;
    for (const d of stale) {
      const o = grids[d];
      if (!o.tris) continue;
      for (let axis = 0; axis < 2; axis++)
        for (const [id, was] of o.held[axis]) {
          // not one whose shape alone keeps it out of reach for now
          if (was[1] > 2 * c.err) continue;
          const err = cost(o, axis, id);
          if (!isFinite(err) || !held) o.held[axis].delete(id);
          if (isFinite(err) && err < 0.9 * was[0]) {
            if (held) o.held[axis].set(id, [err, shape]);
            push({ err, shape, when, g: d, axis, id, ver: o.ver });
          }
        }
    }
    stale.clear();
  }
  const out = free.map((f, m) => (lost.size ? f.filter((_, i) => !lost.has(m * 2 ** 32 + ((i / 3) | 0))) : f.slice()));
  for (const g of grids) if (g.tris) walk(g, (a, b, c) => out[g.m].push(a, b, c));
  return { idx: out.map((o) => Uint32Array.from(o)), triangles: total, worst };
}
