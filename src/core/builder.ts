import { BufferAttribute, BufferGeometry, Matrix3, Matrix4, Sphere, Vector3 } from 'three';
import { BONE_COUNT, BONE_INDEX, BoneName, Skin } from './bones';
import { angles, Rings, Tube } from './tube';
import { TAU, hyp } from './math';

/**
 * A weld left for after thinning: the limb's ring, the points made for the band at each of the ring's (one for each
 * side of a seam of the surface), the surface's points that are under the limb, and the surface's points as a range.
 */
export interface Sew {
  ring: number[];
  twins: number[][];
  buried: number[];
  from: number;
  to: number;
}

/** Vertex streams for one material channel of a part. */
export class Sink {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  si: number[] = [];
  sw: number[] = [];
  idx: number[] = [];
  /** UVs are a unique 0..1 layout (a painted texture), not tiling metres. */
  uniqueUV = false;
  /** How much of the painted shading in hollows and on ridges this mesh takes (`paintShading`): under 1 for one that paints its own. */
  relief = 1;
  /** The contact shadows between the pieces of a figure do not fall from this mesh on itself (`shadeOcclusion`): a face, which has its own paint under a nose and a brow. */
  ownShade = false;
  /** How light a vertex is painted, over what its hollows and ridges give it (by vertex; 1 where nothing is said): the parting between two locks of hair. */
  tones: number[] = [];
  /** Vertices whose hollows and ridges are not painted, and how much of them is not (0..1): where a skin tucks in under another, and it shows no fold. */
  even: [number, number][] = [];
  /** Every grid drawn into this sink, as (first vertex, rows, columns) triples: what the game build thins row by row. */
  grids: number[] = [];
  /** Hair drawn into it is combed out into finer strands (`strand`). */
  combed = false;
  /** Vertex ranges (start, end) of cloth that hangs free of the body and so hides nothing for good: skirts, cloaks. */
  loose: number[] = [];
  /** Those that hang in folds (only in the faceted look; `Folds` in parts/folds.ts): first corner, the one past the last, how many folds there is room for, and 1 where they go all the way round; and by corner where it is among them, across and down, and how much of them shows. */
  folds: number[] = [];
  among: number[] = [];
  /** Metal of a thing in the faceted look, where what is long and flat is ground as a blade is (`cut` in props/base.ts): triangles that stay as they are drawn, each with three corners of its own, as (first corner, how light it is) pairs. */
  flat = false;
  planes: number[] = [];
  /** Says that corners from `first` on hang in `n` folds, and where each is. */
  hang(first: number, n: number, round: boolean, at: (v: number) => [number, number, number]): void {
    this.folds.push(first, this.count, n, round ? 1 : 0);
    for (let v = first; v < this.count; v++) at(v).forEach((x, q) => (this.among[v * 3 + q] = x));
  }
  /** Vertex ranges (start, end) that are out of sight at rest and come to light when a face shape moves what is before them (the teeth): a build with a face keeps them. */
  shown: number[] = [];
  /** Lines as in `forms`, that only a build whose face moves has a use for: the edges of the lips and of the teeth. */
  moving: number[] = [];
  /**
   * For a build that thins its grids (the game build): lines that hold a feature together and never go, as
   * (grid, axis, line) triples with the grid's place in `grids`, axis 0 for a row and 1 for a column; and
   * `pockets`, (grid, axis, first, last) for two lines between which one at least stays, or the hollow
   * between them closes (the one an eyeball sits in).
   */
  frame: number[] = [];
  pockets: number[] = [];
  /**
   * Lines that hold the form of something small, as (grid, axis, line, size): they stay as `frame`'s do in a build
   * that shows things as small as `size` (reference metres, against `GameOptions.smallest`), and are lines like any
   * other in one that does not. A finger's corners and the ring before its tip: a line of a finger costs a
   * millimetre or two, so by cost alone a finger is a thorn before a thigh has lost a row.
   */
  forms: number[] = [];
  /** Grids that keep their form longest in such a build, by their place in `grids`: a palm, which goes to an arrowhead before a trunk loses a row it would miss. */
  firm: number[] = [];
  /**
   * Small stiff things worn for themselves (a jewel in an ear), as (grid, size) pairs: the grid's place in `grids` and
   * how big the thing reads, in metres on a figure of reference size. Such a build leaves a thing out whole where it
   * shows nothing that small (`GameOptions.smallest`), and keeps it otherwise: a wire of it is not taken for a line
   * drawn on the skin it touches, and the lines of it that `frame` names stay, so what is left is its plainest solid.
   */
  small: number[] = [];
  /** Welds that are made once the grids have been thinned, and not before (`weld`, `sewLater`). */
  sews: Sew[] = [];

  get count(): number {
    return this.pos.length / 3;
  }

  vertex(p: Vector3, n: Vector3, u: number, v: number, s: Skin): number {
    strongest(s, _four, 0);
    return this.packed(p, n, u, v, _four, 0);
  }

  /** A vertex whose weights are worked out already: the `k`th of `s`. */
  packed(p: Vector3, n: Vector3, u: number, v: number, s: Skins, k: number): number {
    const i = this.count;
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    const o = k * 4;
    this.si.push(s.i[o], s.i[o + 1], s.i[o + 2], s.i[o + 3]);
    this.sw.push(s.w[o], s.w[o + 1], s.w[o + 2], s.w[o + 3]);
    return i;
  }
}

/** The weights of a run of points, the four strongest bones of each. */
export interface Skins {
  i: Uint8Array;
  w: Float64Array;
}
const _four: Skins = { i: new Uint8Array(4), w: new Float64Array(4) };

/** Keep the 4 strongest influences of `s`, as the `k`th of `out`. */
function strongest(s: Skin, out: Skins, k: number): void {
  let i0 = 0, i1 = 0, i2 = 0, i3 = 0, w0 = 0, w1 = 0, w2 = 0, w3 = 0;
  for (let b = 0; b < BONE_COUNT; b++) {
    const w = s[b];
    if (w <= w3) continue;
    if (w > w0) { i3 = i2; w3 = w2; i2 = i1; w2 = w1; i1 = i0; w1 = w0; i0 = b; w0 = w; }
    else if (w > w1) { i3 = i2; w3 = w2; i2 = i1; w2 = w1; i1 = b; w1 = w; }
    else if (w > w2) { i3 = i2; w3 = w2; i2 = b; w2 = w; }
    else { i3 = b; w3 = w; }
  }
  const sum = w0 + w1 + w2 + w3 || 1;
  const o = k * 4, { i, w } = out;
  i[o] = i0;
  i[o + 1] = i1;
  i[o + 2] = i2;
  i[o + 3] = i3;
  w[o] = w0 / sum;
  w[o + 1] = w1 / sum;
  w[o + 2] = w2 / sum;
  w[o + 3] = w3 / sum;
}

const _p = new Vector3();
const _n = new Vector3();
const _q = new Vector3();
const _hint = new Vector3();

export interface GridOpts {
  /** Columns wrap around (a closed ring). */
  closed?: boolean;
  /** Rough outward directions (rows*cols*3), used only to pick the facing. */
  hint?: Float32Array | null;
  flip?: boolean;
  /** Extra UV tiling on top of the real-size layout. */
  uv?: [number, number];
  /** Explicit UVs (rows*cols*2) for uniquely painted surfaces. */
  uvs?: Float32Array | null;
  /** Leave out the quad whose first corner is row i, column j (holes). */
  cut?: (i: number, j: number) => boolean;
  /**
   * Split the quad from row i, column j to the next along its other diagonal (one half of a form that is the same on
   * both sides: a face; or a quad so slanted that its usual diagonal is the long one, and cuts across the curve).
   */
  turned?: (j: number, i: number) => boolean;
}

/** UVs are laid out at real size: one UV unit is this many reference metres. */
export const UV_UNIT = 0.25;
/** Texture places from here on (u) are not places on a tile but hairs on a sheet: see `combOut` in `parts/hair.ts`. */
export const HAIRS = 100;

/**
 * Append a rows×cols quad grid with smooth normals. Degenerate rows (poles)
 * are handled, and the facing is decided from the hint so callers never have
 * to think about winding or mirrored geometry.
 */
export function addGrid(sink: Sink, rows: number, cols: number, P: Float32Array, skinAt: ((i: number, j: number) => Skin) | Skins, opts: GridOpts = {}): void {
  const closed = !!opts.closed;
  const N = new Float32Array(rows * cols * 3);
  let vote = 0;
  const degenerate: number[] = [];
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const jp = closed ? (j + 1) % cols : Math.min(j + 1, cols - 1);
      const jm = closed ? (j + cols - 1) % cols : Math.max(j - 1, 0);
      const ip = Math.min(i + 1, rows - 1);
      const im = Math.max(i - 1, 0);
      const a = (i * cols + jp) * 3, b = (i * cols + jm) * 3, c = (ip * cols + j) * 3, d = (im * cols + j) * 3;
      const ux = P[a] - P[b], uy = P[a + 1] - P[b + 1], uz = P[a + 2] - P[b + 2], vx = P[c] - P[d], vy = P[c + 1] - P[d + 1], vz = P[c + 2] - P[d + 2];
      _n.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      const len = _n.length();
      const o = (i * cols + j) * 3;
      if (len < 1e-12) {
        degenerate.push(i * cols + j);
        continue;
      }
      _n.multiplyScalar(1 / len);
      N[o] = _n.x; N[o + 1] = _n.y; N[o + 2] = _n.z;
      if (opts.hint) vote += _n.x * opts.hint[o] + _n.y * opts.hint[o + 1] + _n.z * opts.hint[o + 2];
    }
  }
  // Degenerate vertices borrow the average normal of their nearest valid row.
  for (const vi of degenerate) {
    const i = Math.floor(vi / cols);
    _n.set(0, 0, 0);
    for (let d = 1; d < rows && _n.lengthSq() < 1e-12; d++) {
      for (const ii of [i - d, i + d]) {
        if (ii < 0 || ii >= rows) continue;
        for (let jj = 0; jj < cols; jj++) {
          const o = (ii * cols + jj) * 3;
          _n.x += N[o]; _n.y += N[o + 1]; _n.z += N[o + 2];
        }
      }
    }
    if (_n.lengthSq() < 1e-12) _n.set(0, 1, 0);
    _n.normalize();
    const o = vi * 3;
    N[o] = _n.x; N[o + 1] = _n.y; N[o + 2] = _n.z;
  }
  let flip = vote < 0;
  if (opts.flip) flip = !flip;
  const sgn = flip ? -1 : 1;
  const base = sink.count;
  const vc = closed ? cols + 1 : cols;
  sink.grids.push(base, rows, vc);
  const [us, vs] = opts.uv ?? [1, 1];
  // Real-size UVs: u follows the mean arc length across the columns, v along
  // the rows, so detail textures keep their scale on every part. Closed loops
  // are rounded to whole half-units so that tiles meet at the seam.
  const U = new Float32Array(vc);
  const V = new Float32Array(rows);
  if (!opts.uvs) {
    const dist = (a: number, b: number) => hyp(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
    for (let j = 1; j < vc; j++) {
      let sum = 0, n = 0;
      for (let i = 0; i < rows; i++) {
        const d = dist(i * cols + (j % cols), i * cols + j - 1);
        if (d > 1e-7) { sum += d; n++; }
      }
      U[j] = U[j - 1] + (n ? sum / n : 0);
    }
    for (let i = 1; i < rows; i++) {
      let sum = 0;
      for (let j = 0; j < cols; j++) sum += dist(i * cols + j, (i - 1) * cols + j);
      V[i] = V[i - 1] + sum / cols;
    }
    let ku = us / UV_UNIT;
    if (closed && U[vc - 1] > 0) {
      const total = (U[vc - 1] / UV_UNIT) * us;
      ku *= Math.max(0.5, Math.round(total * 2) / 2) / total;
    }
    for (let j = 0; j < vc; j++) U[j] *= ku;
    for (let i = 0; i < rows; i++) V[i] *= vs / UV_UNIT;
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < vc; j++) {
      const jj = j % cols;
      const o = (i * cols + jj) * 3;
      _p.set(P[o], P[o + 1], P[o + 2]);
      _n.set(N[o] * sgn, N[o + 1] * sgn, N[o + 2] * sgn);
      let u = U[j], v = V[i];
      if (opts.uvs) {
        // explicit layouts carry one extra column when closed, so the seam can wrap
        const k = (i * vc + j) * 2;
        u = opts.uvs[k];
        v = opts.uvs[k + 1];
      }
      if (typeof skinAt === 'function') sink.vertex(_p, _n, u, v, skinAt(i, jj));
      else sink.packed(_p, _n, u, v, skinAt, i * cols + jj);
    }
  }
  const same = (a: number, b: number) => {
    const p = sink.pos;
    const dx = p[a * 3] - p[b * 3], dy = p[a * 3 + 1] - p[b * 3 + 1], dz = p[a * 3 + 2] - p[b * 3 + 2];
    return dx * dx + dy * dy + dz * dz < 1e-14;
  };
  const tri = (a: number, b: number, c: number) => {
    if (same(a, b) || same(b, c) || same(a, c)) return;
    if (flip) sink.idx.push(a, c, b);
    else sink.idx.push(a, b, c);
  };
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < vc - 1; j++) {
      if (opts.cut && opts.cut(i, j)) continue;
      const a = base + i * vc + j;
      const b = a + 1;
      const c = a + vc;
      const d = c + 1;
      if (opts.turned && opts.turned(j % cols, i)) {
        tri(a, b, d);
        tri(a, d, c);
      } else {
        tri(a, b, c);
        tri(b, d, c);
      }
    }
  }
}

export interface LoftOpts {
  /** Range along the tube; may depend on theta (necklines, hairlines). */
  from?: number | ((theta: number) => number);
  to?: number | ((theta: number) => number);
  /** Rows per unit t when the range is constant (may vary with t), else the row count. */
  rows?: number | ((t: number) => number);
  cols?: number;
  /** Exact number of evenly spaced rows (short bands, cuffs). */
  steps?: number;
  /** Explicit row positions, 0..1 across the range (overrides rows and steps). */
  ks?: number[];
  /** Partial sweep in radians, e.g. an open-front jacket. */
  theta?: [number, number];
  /** Distance from the skin (reference metres). k runs 0..1 along the range. */
  offset?: number | ((k: number, theta: number, t: number) => number);
  /** Fold the open edges inward by this thickness so cloth looks solid. */
  lipStart?: number;
  lipEnd?: number;
  warp?: (p: Vector3, k: number, theta: number, t: number) => void;
  /** Adjust weights after the tube's own (k, theta, t, position). */
  skin?: (s: Skin, k: number, theta: number, t: number, p: Vector3) => void;
  flip?: boolean;
  uv?: [number, number];
  /** Torn ends: how much of the range (in t) is missing at each angle, from the start and from the end. */
  tearStart?: (theta: number) => number;
  tearEnd?: (theta: number) => number;
  /** Holes torn through the cloth. */
  holes?: LoftHole[];
  /** Angles that get a column, and places along the tube that get a row, whatever the grid's own are: those of the cloth a trim lies on (`laid` in parts/floor.ts). */
  across?: number[];
  through?: number[];
  /** Moves a finished point, `off` being how far over the tube it is meant to be, and sets its weights. */
  lay?: (p: Vector3, theta: number, t: number, off: number, skin: Skin) => void;
  /** Parts only: false keeps this piece whole however worn the part is, true lets it tear in a slot that normally does not. */
  tear?: boolean;
}

/** A hole in a loft: centred on (t, theta), `half(theta)` is its half-height in t at that angle (0 outside). */
export interface LoftHole {
  t: number;
  half: (theta: number) => number;
}

// rows that fall in a tear are gathered into this much of t at its edge, so the grid stays whole
const GATHER = 0.003;

/** The outer surface of a loft as it was drawn: its points in the sink (`vc` to a row) and where on the tube each is. */
export interface LoftGrid {
  base: number;
  rows: number;
  vc: number;
  closed: boolean;
  thetas: number[];
  t: Float32Array;
}

/** The numbers of `own` with those of `more` between its ends: one of its own that all but falls on one of those gives way to it. */
function merged(own: number[], more: number[], closed: boolean): number[] {
  const a = own[0], b = own[own.length - 1], step = (b - a) / Math.max(1, own.length - 1), eps = step * 0.04;
  const add = more.filter((x) => x > a + eps && x < (closed ? b + step - eps : b - eps));
  if (!add.length) return own;
  return [...own.filter((x, i) => i === 0 || (!closed && i === own.length - 1) || add.every((y) => Math.abs(y - x) > step * 0.3)), ...add].sort((x, y) => x - y);
}

/** Draw a tube, or a shell offset from it, into a sink. */
export function loft(sink: Sink, tube: Tube, o: LoftOpts = {}): LoftGrid {
  let cols = o.cols ?? 16;
  const closed = !o.theta;
  const th0 = o.theta ? o.theta[0] : 0;
  const th1 = o.theta ? o.theta[1] : TAU;
  const own = Array.from({ length: closed ? cols : cols + 1 }, (_, j) => th0 + ((th1 - th0) * j) / cols);
  // (a plain band all round takes the columns of what it lies on for its own; one with teeth or a tear keeps its own as well)
  const plain = closed && o.across && o.across.length >= cols && typeof o.from !== 'function' && typeof o.to !== 'function' && !o.tearStart && !o.tearEnd && !o.holes?.length;
  const thetas = plain ? o.across! : o.across?.length ? merged(own, o.across, closed) : own;
  const nCols = thetas.length;
  cols = closed ? nCols : nCols - 1;
  const fromF = typeof o.from === 'function' ? o.from : null;
  const toF = typeof o.to === 'function' ? o.to : null;
  const from = fromF ? 0 : ((o.from as number) ?? 0);
  const to = toF ? 1 : ((o.to as number) ?? 1);
  const offF = typeof o.offset === 'function' ? o.offset : null;
  const off0 = offF ? 0 : ((o.offset as number) ?? 0);

  // Row parameters k (0..1 across the range) and per-row extra inset (lips).
  let ks: number[];
  if (o.ks) ks = o.ks.slice();
  else if (fromF || toF || o.steps) {
    const n = o.steps ?? (typeof o.rows === 'number' ? o.rows : 12);
    ks = [];
    const poleEnd = !toF && to >= 1 && tube.poleEnd;
    const poleStart = !fromF && from <= 0 && tube.poleStart;
    for (let i = 0; i <= n; i++) {
      let k = i / n;
      if (poleEnd && poleStart) k = k * k * (3 - 2 * k);
      else if (poleEnd) k = 1 - (1 - k) * (1 - k);
      else if (poleStart) k = k * k;
      ks.push(k);
    }
  } else {
    const span = to - from || 1;
    ks = tube.stations(from, to, o.rows ?? 16).map((t) => (t - from) / span);
  }
  if (o.through?.length) {
    const mid = (th0 + th1) / 2, a = fromF ? fromF(mid) : from, b = toF ? toF(mid) : to;
    ks = merged(ks, o.through.map((t) => (t - a) / (b - a || 1e-9)), false);
  }
  const inset: number[] = ks.map(() => 0);
  if (o.lipStart) {
    ks.unshift(0.02, 0);
    inset.unshift(o.lipStart, o.lipStart);
  }
  if (o.lipEnd) {
    ks.push(1, 0.98);
    inset.push(o.lipEnd, o.lipEnd);
  }
  const rows = ks.length;
  const T = new Float32Array(rows * nCols);
  const P = new Float32Array(rows * nCols * 3);
  const H = new Float32Array(rows * nCols * 3);
  const skins: Skins = { i: new Uint8Array(rows * nCols * 4), w: new Float64Array(rows * nCols * 4) };
  const rowSkin = new Float32Array(BONE_COUNT);
  const needNormal = !!offF || off0 !== 0 || !!o.lipStart || !!o.lipEnd;
  const holes = o.holes && o.holes.length ? o.holes : null;
  // per hole and column: the last row below the hole's middle (-1 where the hole does not reach)
  const split = holes ? holes.map(() => new Int32Array(nCols).fill(-1)) : null;
  // where every column has its rows at the same places, what is asked of the tube there is asked once
  const even = !fromF && !toF && !o.tearStart && !o.tearEnd && !holes, plainSkin = !o.skin && !o.lay;
  const across: Rings[] = [], trig = new Float64Array(12);
  for (let j = 0; j < nCols; j++) {
    const theta = thetas[j];
    angles(theta, trig);
    const a = fromF ? fromF(theta) : from;
    const b = toF ? toF(theta) : to;
    const span = b - a || 1e-9;
    let a2 = o.tearStart ? a + Math.max(0, o.tearStart(theta)) : a;
    let b2 = o.tearEnd ? b - Math.max(0, o.tearEnd(theta)) : b;
    // nothing left at this angle: the whole column closes to a point on the torn line, lips and all
    const dead = !!(o.tearStart || o.tearEnd) && b2 - a2 < 0.004;
    if (dead) a2 = b2 = Math.min(b, Math.max(a, o.tearEnd ? b2 : a2));
    const halves = holes ? holes.map((h) => h.half(theta)) : null;
    for (let i = 0; i < rows; i++) {
      let k = ks[i];
      let t = a + (b - a) * k;
      if (dead) t = a2;
      else if (a2 > a && t < a2) t = a2 - (GATHER * (a2 - t)) / (a2 - a);
      else if (b2 < b && t > b2) t = b2 + (GATHER * (t - b2)) / (b - b2);
      else if (halves)
        for (let h = 0; h < halves.length; h++) {
          const half = halves[h];
          const c = holes![h].t;
          if (half <= 0 || c <= a2 || c >= b2) continue;
          // inset rows are lips, not cloth: the hole is cut through the outer surface only
          if (inset[i] === 0 && t < c && (i + 1 >= rows || inset[i + 1] !== 0 || a + (b - a) * ks[i + 1] >= c)) split![h][j] = i;
          const dt = t - c;
          if (Math.abs(dt) >= half) continue;
          t = dt < 0 ? c - half + GATHER * (1 + dt / half) : c + half - GATHER * (1 - dt / half);
        }
      if (t !== a + (b - a) * k) k = (t - a) / span;
      const d = (offF ? offF(k, theta, t) : off0) - (dead ? 0 : inset[i]);
      if (needNormal) {
        if (even) tube.surfOn((across[i] ??= tube.rings(t)), trig, _p, _hint);
        else tube.surf(t, theta, _p, _hint);
        _p.addScaledVector(_hint, d);
      } else {
        const ring = tube.ring(t);
        tube.point(ring, theta, _p);
        _hint.copy(_p).sub(ring.c);
      }
      if (o.warp) {
        o.warp(_p, k, theta, t);
        // (where a warp takes the angle for something else, a share of the way round, the way out is from where it put the point)
        if (o.theta) _hint.copy(_p).sub(tube.ring(t).c);
      }
      const vi = i * nCols + j;
      T[vi] = t;
      if (even && plainSkin && j) {
        // (the row's first point has them)
        for (let q = 0, to = vi * 4, of = i * nCols * 4; q < 4; q++) (skins.i[to + q] = skins.i[of + q]), (skins.w[to + q] = skins.w[of + q]);
      } else {
        tube.skin(t, rowSkin);
        if (o.skin) o.skin(rowSkin, k, theta, t, _p);
        if (o.lay) o.lay(_p, theta, t, d + inset[i], rowSkin);
        strongest(rowSkin, skins, vi);
      }
      P[vi * 3] = _p.x; P[vi * 3 + 1] = _p.y; P[vi * 3 + 2] = _p.z;
      // lips face the other way, so they do not vote on the facing
      const lip = inset[i] !== 0;
      H[vi * 3] = lip ? 0 : _hint.x; H[vi * 3 + 1] = lip ? 0 : _hint.y; H[vi * 3 + 2] = lip ? 0 : _hint.z;
    }
  }
  const cut = split
    ? (i: number, j: number) => {
        const j2 = (j + 1) % nCols;
        for (const s of split) if (s[j] >= 0 && s[j2] >= 0 && (s[j] === i || s[j2] === i)) return true;
        return false;
      }
    : undefined;
  const base = sink.count, vc = closed ? nCols + 1 : nCols, lead = o.lipStart ? 2 : 0, body = rows - lead - (o.lipEnd ? 2 : 0);
  addGrid(sink, rows, nCols, P, skins, { closed, hint: H, flip: o.flip, uv: o.uv, cut });
  return { base: base + lead * vc, rows: body, vc, closed, thetas, t: T.subarray(lead * nCols, (lead + body) * nCols) };
}

export interface SweepOpts {
  closed?: boolean;
  cols?: number;
  /** Close the ends with a rounded tip. */
  caps?: boolean;
  /** Reference "up" used to orient elliptical cross-sections. */
  up?: Vector3;
  flip?: boolean;
}

/**
 * For a closed ring of a round section that no one "up" does for (a coil that stands: straight up at its side, level at
 * its top): a frame carried on from row to row, and what is left over when it comes round again taken out a little at a
 * row. Null where the frames of `up` do, or where the section is not round.
 */
function spun(pts: Vector3[], up: Vector3, radius: number | ((f: number) => number | [number, number])): Vector3[] | null {
  const n = pts.length, tans: Vector3[] = [], side = new Vector3(1, 0, 0);
  for (let i = 0; i < n; i++) {
    const r = typeof radius === 'number' ? radius : radius(i / n);
    if (typeof r !== 'number' && Math.abs(r[0] - r[1]) > 1e-4) return null;
    tans.push(pts[(i + 1) % n].clone().sub(pts[(i + n - 1) % n]).normalize());
  }
  const own = tans.map((t) => { const b = new Vector3().crossVectors(t, up); if (b.lengthSq() < 1e-6) b.crossVectors(t, side); return b.normalize(); });
  let bad = false;
  for (let i = 1, s = 1; i <= n && !bad; i++) { const d = own[i % n].dot(own[i - 1]) * s; if (d < 0) s = -s; bad = Math.abs(d) < 0.6; }
  if (!bad) return null;
  const out = [own[0].clone()], b = own[0].clone();
  for (let i = 1; i <= n; i++) {
    const t = tans[i % n];
    b.addScaledVector(t, -b.dot(t));
    if (b.lengthSq() < 0.05) b.crossVectors(t, side);
    b.normalize();
    if (i < n) out.push(b.clone());
  }
  const over = Math.atan2(new Vector3().crossVectors(b, out[0]).dot(tans[0]), b.dot(out[0]));
  return out.map((v, i) => v.applyAxisAngle(tans[i], (over * i) / n));
}

/**
 * Sweep a round or elliptical cross-section along a polyline: straps, rims,
 * ponytails, horns, cords. radius may vary along the path (f = 0..1).
 * Two numbers make it an ellipse: the first is the half width along `up`, the second across it.
 */
export function sweep(
  sink: Sink,
  pts: Vector3[],
  radius: number | ((f: number) => number | [number, number]),
  skinAt: Skin | ((p: Vector3, f: number) => Skin),
  o: SweepOpts = {},
): void {
  const cols = o.cols ?? 8;
  const n = pts.length;
  const closed = !!o.closed;
  const caps = !!o.caps && !closed;
  const rowsN = n + (closed ? 1 : 0) + (caps ? 2 : 0);
  const P = new Float32Array(rowsN * cols * 3);
  const H = new Float32Array(rowsN * cols * 3);
  const skins: Skin[] = new Array(rowsN);
  const tan = new Vector3();
  const nrm = new Vector3();
  const bin = new Vector3();
  const pb = new Vector3();
  const pn = new Vector3();
  const up = o.up ?? new Vector3(0, 1, 0);
  let row = 0;
  const emit = (c: Vector3, f: number, scale: number) => {
    const r = typeof radius === 'number' ? radius : radius(f);
    const ru = (typeof r === 'number' ? r : r[0]) * scale;
    const rv = (typeof r === 'number' ? r : r[1]) * scale;
    for (let j = 0; j < cols; j++) {
      const a = (j / cols) * TAU;
      const o3 = (row * cols + j) * 3;
      _q.copy(nrm).multiplyScalar(Math.cos(a) * ru).addScaledVector(bin, Math.sin(a) * rv);
      H[o3] = _q.x; H[o3 + 1] = _q.y; H[o3 + 2] = _q.z;
      P[o3] = c.x + _q.x; P[o3 + 1] = c.y + _q.y; P[o3 + 2] = c.z + _q.z;
    }
    skins[row] = typeof skinAt === 'function' ? skinAt(c, f).slice() : skinAt;
    row++;
  };
  const total = closed ? n : n - 1;
  const wrung = closed ? spun(pts, up, radius) : null;
  for (let i = 0; i < (closed ? n + 1 : n); i++) {
    const ii = i % n;
    const prev = pts[closed ? (ii + n - 1) % n : Math.max(ii - 1, 0)];
    const next = pts[closed ? (ii + 1) % n : Math.min(ii + 1, n - 1)];
    tan.copy(next).sub(prev).normalize();
    // frame: keep "up" as stable as possible along the path
    bin.crossVectors(tan, up);
    if (bin.lengthSq() < 1e-6) bin.crossVectors(tan, Math.abs(tan.x) > 0.9 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0));
    bin.normalize();
    nrm.crossVectors(bin, tan).normalize();
    const f = i / total;
    // where the path goes past "up" (the top of a bail, a stick that leans one way and then the other) that frame turns
    // half round from one row to the next, and the surface between them would be wrung to a thread: the row is the same
    // ring either way about, so it keeps the side the last one had. A round one that would still be turned a quarter
    // (straight up, then leaning) goes on from the last row's frame
    if (wrung) {
      bin.copy(wrung[ii]);
      if (i === n) bin.copy(wrung[0]);
      nrm.crossVectors(bin, tan).normalize();
    } else if (i) {
      if (bin.dot(pb) + nrm.dot(pn) < 0) { bin.negate(); nrm.negate(); }
      if (!closed && bin.dot(pb) + nrm.dot(pn) < 1.2) {
        const r = typeof radius === 'number' ? radius : radius(f);
        if (typeof r === 'number' || Math.abs(r[0] - r[1]) < 1e-4) {
          bin.copy(pb).addScaledVector(tan, -pb.dot(tan));
          if (bin.lengthSq() < 0.05) bin.crossVectors(tan, pn);
          bin.normalize();
          nrm.crossVectors(bin, tan).normalize();
        }
      }
    }
    pb.copy(bin);
    pn.copy(nrm);
    if (caps && i === 0) emit(pts[0], 0, 0);
    emit(pts[ii], f, 1);
    if (caps && i === n - 1) emit(pts[n - 1], 1, 0);
  }
  addGrid(sink, rowsN, cols, P, (i) => skins[i], { closed: true, hint: H, flip: o.flip });
}

const _nm = new Matrix3();

/** Append any three.js geometry, transformed, with rigid or computed weights. */
export function addGeometry(sink: Sink, geo: BufferGeometry, matrix: Matrix4 | null, skinAt: Skin | ((p: Vector3) => Skin)): void {
  const g = geo;
  const pos = g.getAttribute('position');
  let nor = g.getAttribute('normal');
  if (!nor) {
    g.computeVertexNormals();
    nor = g.getAttribute('normal');
  }
  const base = sink.count;
  let flip = false;
  if (matrix) {
    _nm.getNormalMatrix(matrix);
    flip = matrix.determinant() < 0;
  }
  for (let i = 0; i < pos.count; i++) {
    _p.fromBufferAttribute(pos, i);
    _n.fromBufferAttribute(nor, i);
    if (matrix) {
      _p.applyMatrix4(matrix);
      _n.applyMatrix3(_nm).normalize();
    }
    // box-projected, real-size UVs
    const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
    const pu = ax > ay && ax > az ? _p.z : _p.x;
    const pv = ay > ax && ay > az ? _p.z : _p.y;
    sink.vertex(_p, _n, pu / UV_UNIT, pv / UV_UNIT, typeof skinAt === 'function' ? skinAt(_p) : skinAt);
  }
  const push = (a: number, b: number, c: number) => (flip ? sink.idx.push(base + a, base + c, base + b) : sink.idx.push(base + a, base + b, base + c));
  if (g.index) for (let i = 0; i < g.index.count; i += 3) push(g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2));
  else for (let i = 0; i < pos.count; i += 3) push(i, i + 1, i + 2);
  geo.dispose();
}

export const rigid = (() => {
  const cache = new Map<string, Skin>();
  return (bone: BoneName): Skin => {
    let s = cache.get(bone);
    if (!s) {
      s = new Float32Array(BONE_COUNT);
      s[BONE_INDEX[bone]] = 1;
      cache.set(bone, s);
    }
    return s;
  };
})();

/**
 * Painted shading, worked out from the shape and stored as vertex colours:
 * hollows and creases go dark, raised edges catch a worn highlight, and the
 * undersides of things sit in shadow. It is what a texture painter would put
 * in by hand, and it stays with the mesh in an export (COLOR_0).
 *
 * Positions are in reference metres. `amount` scales the whole effect. `even`: `Sink.even`.
 */
export function paintShading(pos: ArrayLike<number>, nor: ArrayLike<number>, idx: ArrayLike<number>, nv: number, amount = 1, relief = 1, even: readonly [number, number][] = []): Float32Array {
  const col = new Float32Array(nv * 3).fill(1);
  if (amount <= 0 || !idx.length) return col;
  // weld vertices that share a place, so shading runs across UV seams and hard edges
  const weld = new Int32Array(nv);
  // (a table of places twice as long as it can fill, each point looked for from where its place falls: a Map takes three times as long)
  const size = 1 << (33 - Math.clz32(nv)), keys = new Float64Array(size), held = new Int32Array(size).fill(-1);
  let nw = 0;
  for (let i = 0; i < nv; i++) {
    const x = Math.round(pos[i * 3] * 2500) + 8192, y = Math.round(pos[i * 3 + 1] * 2500) + 8192, z = Math.round(pos[i * 3 + 2] * 2500) + 8192;
    const k = x + 16384 * (y + 16384 * z);
    let s = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1);
    while (held[s] >= 0 && keys[s] !== k) s = (s + 1) & (size - 1);
    if (held[s] < 0) (keys[s] = k), (held[s] = nw++);
    weld[i] = held[s];
  }
  const I = new Int32Array(idx.length);
  for (let t = 0; t < I.length; t++) I[t] = weld[idx[t]];
  const P = new Float32Array(nw * 3);
  const N = new Float32Array(nw * 3);
  for (let i = 0; i < nv; i++) {
    const w = weld[i] * 3;
    P[w] = pos[i * 3];
    P[w + 1] = pos[i * 3 + 1];
    P[w + 2] = pos[i * 3 + 2];
    N[w] += nor[i * 3];
    N[w + 1] += nor[i * 3 + 1];
    N[w + 2] += nor[i * 3 + 2];
  }
  for (let w = 0; w < nw; w++) {
    const l = hyp(N[w * 3], N[w * 3 + 1], N[w * 3 + 2]) || 1;
    N[w * 3] /= l;
    N[w * 3 + 1] /= l;
    N[w * 3 + 2] /= l;
  }
  // how the surface curves at each vertex, hollow (+) or raised (-): the mean of how it curves along each edge
  // (edge by edge, so a surface reads the same whether its rows are close together or far apart; an edge under a
  // millimetre counts as that long, or two points that all but share a place would shout)
  const sum = new Float32Array(nw);
  const cnt = new Float32Array(nw);
  const edge = (a: number, b: number) => {
    if (a === b) return;
    const dx = P[b * 3] - P[a * 3], dy = P[b * 3 + 1] - P[a * 3 + 1], dz = P[b * 3 + 2] - P[a * 3 + 2];
    sum[a] += (2 * (dx * N[a * 3] + dy * N[a * 3 + 1] + dz * N[a * 3 + 2])) / Math.max(dx * dx + dy * dy + dz * dz, 1e-6);
    cnt[a]++;
  };
  for (let t = 0; t < idx.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    edge(a, b); edge(b, a); edge(b, c); edge(c, b); edge(c, a); edge(a, c);
  }
  let cur = new Float32Array(nw);
  for (let w = 0; w < nw; w++) {
    // curvature in 1/m, capped so slivers do not shout
    if (cnt[w]) cur[w] = Math.max(-160, Math.min(160, sum[w] / cnt[w]));
  }
  for (const [i, k] of even) cur[weld[i]] *= 1 - k;
  const smooth = (src: Float32Array, times: number): Float32Array => {
    let a = src;
    const acc = new Float32Array(nw);
    for (let k = 0; k < times; k++) {
      acc.fill(0);
      for (let t = 0; t < I.length; t += 3) {
        const x = I[t], y = I[t + 1], z = I[t + 2];
        acc[x] += a[y] + a[z];
        acc[y] += a[x] + a[z];
        acc[z] += a[x] + a[y];
      }
      const b = new Float32Array(nw);
      for (let w = 0; w < nw; w++) b[w] = cnt[w] ? 0.5 * a[w] + (0.5 * acc[w]) / cnt[w] : a[w];
      a = b;
    }
    return a;
  };
  const fine = smooth(cur, 1);
  const broad = smooth(fine, 7);
  const sat = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
  for (let i = 0; i < nv; i++) {
    const w = weld[i];
    const hollow = sat(broad[w] / 14); // a fold the width of a hand
    const crease = sat(fine[w] / 45); // a seam, a knuckle, the corner of a pocket
    const ridge = sat(-fine[w] / 40);
    const ny = N[w * 3 + 1];
    const under = ny < 0 ? Math.pow(-ny, 1.5) : 0;
    // (`relief`: how much the surface's own hollows and ridges are painted; a face has its own paint for them)
    // (skin, which is painted more strongly, is never black: the deepest hollow on it, behind a jaw, still takes light)
    const dark = Math.min(relief > 1 ? 0.36 : 1, sat(((0.34 * hollow + 0.26 * crease) * relief + 0.24 * under) * amount));
    const lit = (0.16 * ridge * relief + 0.04 * Math.max(0, ny)) * amount;
    const v = sat(0.84 * (1 - dark) + lit + 0.16 * (1 - amount));
    // shadows lean cool, as painted ones do
    col[i * 3] = v * (1 - 0.1 * dark);
    col[i * 3 + 1] = v * (1 - 0.13 * dark);
    col[i * 3 + 2] = v * (1 - 0.02 * dark);
  }
  return col;
}

/** Collects the material channels of one part and bakes a skinned geometry. */
export class MeshBuilder {
  sinks = new Map<string, Sink>();

  sink(material: string): Sink {
    let s = this.sinks.get(material);
    if (!s) this.sinks.set(material, (s = new Sink()));
    return s;
  }

  get empty(): boolean {
    for (const s of this.sinks.values()) if (s.idx.length) return false;
    return true;
  }

  /** Everything drawn so far the other way round, left for right: `bone` gives the bone on the other side. */
  mirror(bone: (index: number) => number): void {
    for (const s of this.sinks.values()) {
      for (let i = 0; i < s.pos.length; i += 3) {
        s.pos[i] = -s.pos[i];
        s.nor[i] = -s.nor[i];
      }
      for (let i = 0; i < s.si.length; i++) s.si[i] = bone(s.si[i]);
      for (let i = 0; i < s.idx.length; i += 3) [s.idx[i + 1], s.idx[i + 2]] = [s.idx[i + 2], s.idx[i + 1]];
    }
  }

  /**
   * One geometry per material channel (one material per mesh keeps exports
   * clean in every engine). scale takes positions from reference space to
   * character size.
   */
  build(scale: number, uvRepeat?: (channel: string) => number, paint?: (channel: string) => number): { channel: string; geometry: BufferGeometry; sink: Sink }[] {
    const out: { channel: string; geometry: BufferGeometry; sink: Sink }[] = [];
    for (const [channel, s] of this.sinks) {
      if (!s.idx.length) continue;
      const nv = s.count;
      const pos = new Float32Array(s.pos.length);
      for (let i = 0; i < pos.length; i++) pos[i] = s.pos[i] * scale;
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(pos, 3));
      geometry.setAttribute('normal', new BufferAttribute(new Float32Array(s.nor), 3));
      const uv = new Float32Array(s.uv);
      const rep = s.uniqueUV ? 1 : (uvRepeat?.(channel) ?? 1);
      // (from `HAIRS` on they are hairs of a sheet and no places on a tile)
      if (rep !== 1) for (let i = 0; i < uv.length; i += 2) if (uv[i] < HAIRS - 4) (uv[i] *= rep), (uv[i + 1] *= rep);
      geometry.setAttribute('uv', new BufferAttribute(uv, 2));
      const amount = paint ? paint(channel) : 0;
      if (amount > 0) {
        const col = paintShading(s.pos, s.nor, s.idx, nv, amount, s.relief, s.even);
        // (only what is hair or whisker has a tone: the list has gaps, and `forEach` would only skip them in JavaScript)
        for (let i = 0; i < s.tones.length; i++) {
          const v: number | undefined = s.tones[i];
          if (v !== undefined) for (let k = i * 3; k < i * 3 + 3; k++) col[k] = Math.min(1, col[k] * v);
        }
        geometry.setAttribute('color', new BufferAttribute(col, 3));
      }
      geometry.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(s.si), 4));
      geometry.setAttribute('skinWeight', new BufferAttribute(new Float32Array(s.sw), 4));
      geometry.setIndex(new BufferAttribute(nv > 65535 ? new Uint32Array(s.idx) : new Uint16Array(s.idx), 1));
      if (s.ownShade) geometry.userData.ownShade = true;
      if (s.relief > 1) geometry.userData.bareSkin = true;
      // generous static bounds: the mesh is animated by bones
      geometry.boundingSphere = new Sphere(new Vector3(0, 1 * scale, 0), 2.5 * scale);
      out.push({ channel, geometry, sink: s });
    }
    return out;
  }
}
