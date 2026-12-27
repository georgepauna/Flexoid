import { hyp } from '../core/math';
/**
 * What lies on what, found in the rest pose for the game build.
 *
 * Everything here is asked with short rays along vertex normals. A vertex is
 * covered when its ray meets, within a few centimetres, the inside of another
 * piece that faces the same way: the shirt over the skin, the boot over the
 * trouser leg. Two fingers side by side face each other, so neither covers
 * the other. Cloth that hangs free (a skirt, a cloak) covers nothing: it
 * swings away.
 */
export interface CoverMesh {
  pos: ArrayLike<number>;
  nor: ArrayLike<number>;
  idx: ArrayLike<number>;
  /** A number per vertex that is the same within one drawn piece: a piece never covers itself. */
  piece: Int32Array;
  /** Can hide what is under it (not glass). */
  solid: boolean;
  /** Per vertex: hangs free, so it hides nothing for good. */
  loose?: Uint8Array | null;
  /** Skin indices and weights, four per vertex: a cover that moves with what it covers needs less margin. */
  si?: ArrayLike<number>;
  sw?: ArrayLike<number>;
  /** The same for the meshes of one part: a band on cloth that hangs free is sewn to it, where it is the part's own. */
  kin?: number;
}

/** Pieces are numbered below this, so a pair of them makes one key. */
export const PAIR = 1 << 20;
/** How differently a cover may be skinned (`apart`) and still be one from further off than `reach`. */
const WITH = 0.6;

/** How differently two vertices are skinned, 0 to 2: twice the weight the first has on bones the second has less of, or none. 2 where either says nothing. */
export function apart(m: CoverMesh, v: number, c: CoverMesh, q: number): number {
  if (!m.si || !m.sw || !c.si || !c.sw) return 2;
  let d = 0;
  for (let k = 0; k < 4; k++) {
    const bone = m.si[v * 4 + k], w = m.sw[v * 4 + k];
    let other = 0;
    for (let j = 0; j < 4; j++) if (c.si[q * 4 + j] === bone) other += c.sw[q * 4 + j];
    d += Math.max(0, w - other);
  }
  return 2 * d;
}

/** Every solid triangle in a grid of cells, for rays no longer than a few cells. */
export class Field {
  private lo = [Infinity, Infinity, Infinity];
  private n = [1, 1, 1];
  /** By cell the triangles in it, and of each the place of the next in the list that is of another piece. */
  private start = new Int32Array(2);
  private bucket = new Int32Array(0);
  private next = new Int32Array(0);
  /** Per triangle: its mesh and three vertices, and its piece. */
  readonly tri: Int32Array = new Int32Array(0);
  private tPiece = new Int32Array(0);
  /** Per triangle: 1 when it is cloth that hangs free. */
  readonly free: Uint8Array = new Uint8Array(0);
  /** Per triangle, side by side for the rays: its first corner, the way to the other two, its normal (as long as twice its area) and how steeply at least a ray has to meet it. */
  private geo = new Float64Array(0);
  /** Per triangle a ball that it lies in, its middle and the square of how far it goes: a ray that passes by that need not be held against the triangle, and most do. */
  private ball = new Float32Array(0);
  private seen = new Int32Array(0);
  private stamp = 0;
  readonly ok: boolean;

  /** `only`: by piece whether a ray can meet it at all; the rest is only counted. */
  constructor(meshes: CoverMesh[], private h: number, only: Uint8Array | null = null) {
    const lo = this.lo, hi = [-Infinity, -Infinity, -Infinity];
    for (const m of meshes) {
      const p = m.pos;
      for (let i = 0; i < p.length; i += 3) for (let a = 0; a < 3; a++) {
        if (p[i + a] < lo[a]) lo[a] = p[i + a];
        if (p[i + a] > hi[a]) hi[a] = p[i + a];
      }
    }
    this.ok = isFinite(lo[0]);
    if (!this.ok) return;
    // (cells half as wide, where that is not too many of them: a ray meets a quarter of the triangles in each)
    const many = (w: number) => this.n.map((_, a) => Math.floor((hi[a] - lo[a]) / w + 2) + 1);
    if (!only && many(h / 2).reduce((a, b) => a * b) < 3e6) h = this.h = h / 2;
    this.n = many(h);
    for (let a = 0; a < 3; a++) lo[a] -= h;
    const [nx, ny, nz] = this.n;
    if (nx * ny * nz > 8e6) { this.ok = false; return; }
    let nt = 0;
    for (const m of meshes) if (m.solid) nt += m.idx.length / 3;
    const tri = (this.tri = new Int32Array(nt * 4)), piece = (this.tPiece = new Int32Array(nt)), free = (this.free = new Uint8Array(nt)), geo = (this.geo = new Float64Array(nt * GEO)), ball = (this.ball = new Float32Array(nt * 4));
    // (counted two on and filled from one on, a list of where each begins is left)
    const N = nx * ny * nz, start = (this.start = new Int32Array(N + 2)), span = new Int32Array(nt * 6);
    let id = 0;
    meshes.forEach((m, mi) => {
      if (!m.solid) return;
      const p = m.pos, ix = m.idx;
      for (let t = 0; t < ix.length; t += 3, id++) {
        const a = ix[t], b = ix[t + 1], c = ix[t + 2], g = id * GEO, q = id * 6;
        tri[id * 4] = mi; tri[id * 4 + 1] = a; tri[id * 4 + 2] = b; tri[id * 4 + 3] = c;
        piece[id] = m.piece[a];
        free[id] = m.loose && (m.loose[a] || m.loose[b] || m.loose[c]) ? 1 : 0;
        for (let k = 0; k < 3; k++) {
          const u = p[a * 3 + k], v = p[b * 3 + k], w = p[c * 3 + k];
          geo[g + k] = u; geo[g + 3 + k] = v - u; geo[g + 6 + k] = w - u;
          span[q + k] = this.cell(Math.min(u, v, w), k);
          span[q + 3 + k] = this.cell(Math.max(u, v, w), k);
        }
        this.round(id);
        if (only && !only[piece[id]]) { span[q + 3] = span[q] - 1; continue; }
        for (let z = span[q + 2]; z <= span[q + 5]; z++) for (let y = span[q + 1]; y <= span[q + 4]; y++) for (let x = span[q]; x <= span[q + 3]; x++) start[x + nx * (y + ny * z) + 2]++;
      }
    });
    for (let i = 1; i <= N; i++) start[i + 1] += start[i];
    const bucket = (this.bucket = new Int32Array(start[N + 1])), next = (this.next = new Int32Array(start[N + 1]));
    for (let i = 0, q = 0; i < nt; i++, q += 6) for (let z = span[q + 2]; z <= span[q + 5]; z++) for (let y = span[q + 1]; y <= span[q + 4]; y++) for (let x = span[q]; x <= span[q + 3]; x++) bucket[start[x + nx * (y + ny * z) + 1]++] = i;
    for (let c = 0; c < N; c++) for (let k = start[c + 1] - 1; k >= start[c]; k--) next[k] = k + 1 < start[c + 1] && piece[bucket[k]] === piece[bucket[k + 1]] ? next[k + 1] : k + 1;
    this.seen = new Int32Array(nt).fill(-1);
  }

  private cell(x: number, a: number): number {
    return Math.min(this.n[a] - 1, Math.max(0, Math.floor((x - this.lo[a]) / this.h)));
  }

  /** What there is to know of a triangle but its sides: its normal, and the ball round its middle or that of its longest side, whichever is the smaller. */
  private round(id: number): void {
    const { geo, ball, h } = this, g = id * GEO, ax = geo[g], ay = geo[g + 1], az = geo[g + 2], bx = geo[g + 3], by = geo[g + 4], bz = geo[g + 5], cx = geo[g + 6], cy = geo[g + 7], cz = geo[g + 8];
    const x = by * cz - bz * cy, y = bz * cx - bx * cz, z = bx * cy - by * cx, twice = hyp(x, y, z);
    geo[g + 9] = x, geo[g + 10] = y, geo[g + 11] = z, geo[g + 12] = Math.max(1e-18, 0.3 * twice);
    const far2 = (x: number, y: number, z: number) => x * x + y * y + z * z, away = (x: number, y: number, z: number) => Math.max(far2(x, y, z), far2(bx - x, by - y, bz - z), far2(cx - x, cy - y, cz - z));
    const ab = far2(bx, by, bz), ac = far2(cx, cy, cz), bc = far2(cx - bx, cy - by, cz - bz), wb = bc >= ab && bc >= ac ? 0.5 : ab >= ac ? 0.5 : 0, wc = bc >= ab && bc >= ac ? 0.5 : ab >= ac ? 0 : 0.5;
    const mx = (bx + cx) / 3, my = (by + cy) / 3, mz = (bz + cz) / 3, sx = bx * wb + cx * wc, sy = by * wb + cy * wc, sz = bz * wb + cz * wc, r = away(mx, my, mz), s = away(sx, sy, sz), o = id * 4, least = Math.min(r, s);
    ball[o] = ax + (r < s ? mx : sx), ball[o + 1] = ay + (r < s ? my : sy), ball[o + 2] = az + (r < s ? mz : sz);
    // (with room for what is met a hair's breadth beside it; of one with next to no area a ray may be told anything)
    ball[o + 3] = twice < 1e-4 * r ? Infinity : least * 1.002 + 1e-6 * (Math.sqrt(least) + 10 * h);
  }
  /** Whether a ray passes by the ball round a triangle. `per`: one through the square of how long its way is. */
  private wide(t: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, per: number): boolean {
    const { ball } = this, x = ball[t * 4] - ox, y = ball[t * 4 + 1] - oy, z = ball[t * 4 + 2] - oz, along = x * dx + y * dy + z * dz;
    return x * x + y * y + z * z - along * along * per > ball[t * 4 + 3];
  }
  /** A ray against one triangle: what `cast` says of it; whether that was enough. */
  private against(t: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number, hit: Hit): boolean {
    const { geo } = this, g = t * GEO, gx = geo[g + 9], gy = geo[g + 10], gz = geo[g + 11];
    const run = gx * dx + gy * dy + gz * dz, lim = geo[g + 12];
    if (run < lim && run > -lim) return false; // grazing: says nothing
    const tx = ox - geo[g], ty = oy - geo[g + 1], tz = oz - geo[g + 2];
    const dist = -(tx * gx + ty * gy + tz * gz) / run;
    if (dist < -1e-5 || dist > far) return false;
    // where on the plane of the triangle that is
    const vx = dy * tz - dz * ty, vy = dz * tx - dx * tz, vz = dx * ty - dy * tx;
    const u = (vx * geo[g + 6] + vy * geo[g + 7] + vz * geo[g + 8]) / run;
    if (u < -1e-4 || u > 1.0001) return false;
    const w = -(vx * geo[g + 3] + vy * geo[g + 4] + vz * geo[g + 5]) / run;
    if (w < -1e-4 || u + w > 1.0001) return false;
    return hit(this.tPiece[t], dist, run > 0, t * 4, u, w) === true;
  }

  /**
   * Every triangle of another piece that the ray from `o` along `d` meets up to
   * `far` away: its piece, the distance, whether it is met from behind (it
   * faces the way the ray goes), its place in `tri`, and where on it: the
   * shares of its second and third corner. Where `hit` gives back `true`, the ray ends.
   * `only`: by piece whether it is one to be told of. `enough`: asked before what is further off than
   * so much; the ray ends there if so.
   */
  cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number, me: number, hit: Hit, only: Uint8Array | null = null, enough: ((at: number) => boolean) | null = null): void {
    if (!this.ok) return;
    const { tPiece, seen, start, bucket, next, h } = this, nx = this.n[0], ny = this.n[1], nz = this.n[2], lx = this.lo[0], ly = this.lo[1], lz = this.lo[2];
    const stamp = ++this.stamp, per = 1 / (dx * dx + dy * dy + dz * dz || 1);
    // from cell to cell along the ray: how far off the next wall is each way, and how far apart they are
    let X = Math.floor((ox - lx) / h), Y = Math.floor((oy - ly) / h), Z = Math.floor((oz - lz) / h);
    let toX = dx ? (lx + (dx > 0 ? X + 1 : X) * h - ox) / dx : Infinity, toY = dy ? (ly + (dy > 0 ? Y + 1 : Y) * h - oy) / dy : Infinity, toZ = dz ? (lz + (dz > 0 ? Z + 1 : Z) * h - oz) / dz : Infinity;
    const onX = Math.abs(h / dx), onY = Math.abs(h / dy), onZ = Math.abs(h / dz);
    for (let at = 0; at <= far; ) {
      if (enough?.(at)) return;
      const cell = X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz ? -1 : X + nx * (Y + ny * Z);
      if (toX <= toY && toX <= toZ) (at = toX), (toX += onX), (X += dx > 0 ? 1 : -1);
      else if (toY <= toZ) (at = toY), (toY += onY), (Y += dy > 0 ? 1 : -1);
      else (at = toZ), (toZ += onZ), (Z += dz > 0 ? 1 : -1);
      if (cell < 0) continue;
      for (let k = start[cell], e = start[cell + 1]; k < e; ) {
        const t = bucket[k], piece = tPiece[t];
        // (most of what is round a corner is of its own piece)
        if (piece === me || (only && !only[piece])) { k = next[k]; continue; }
        k++;
        if (seen[t] === stamp || this.wide(t, ox, oy, oz, dx, dy, dz, per)) continue;
        seen[t] = stamp;
        if (this.against(t, ox, oy, oz, dx, dy, dz, far, hit)) return;
      }
    }
  }

  /** The triangles in a box that are of some pieces (`only`) and not of `me`, for rays that stay in it: `among` them is quicker than one `cast` after another. */
  gather(low: number[], high: number[], me: number, only: Uint8Array, out: number[]): void {
    out.length = 0;
    if (!this.ok) return;
    const { tPiece, seen, start, bucket, next, ball } = this, [nx, ny] = this.n, stamp = ++this.stamp, x0 = this.cell(low[0], 0), x1 = this.cell(high[0], 0), y0 = this.cell(low[1], 1), y1 = this.cell(high[1], 1), z0 = this.cell(low[2], 2), z1 = this.cell(high[2], 2);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let k = start[x0 + nx * (y + ny * z)], e = start[x1 + nx * (y + ny * z) + 1]; k < e; ) {
      const t = bucket[k], piece = tPiece[t];
      if (piece === me || !only[piece]) { k = next[k]; continue; }
      k++;
      if (seen[t] === stamp) continue;
      seen[t] = stamp;
      let off = 0;
      for (let q = 0; q < 3; q++) { const o = ball[t * 4 + q], d = Math.max(0, low[q] - o, o - high[q]); off += d * d; }
      if (off <= ball[t * 4 + 3]) out.push(t);
    }
  }
  among(some: number[], ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number, hit: Hit): void {
    const per = 1 / (dx * dx + dy * dy + dz * dz || 1);
    for (let i = 0; i < some.length; i++) if (!this.wide(some[i], ox, oy, oz, dx, dy, dz, per) && this.against(some[i], ox, oy, oz, dx, dy, dz, far, hit)) return;
  }

  /** How far off a ray meets a triangle from behind, well inside it; -1 where it does not. */
  meets(t: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number {
    const { geo } = this, g = t * GEO, run = geo[g + 9] * dx + geo[g + 10] * dy + geo[g + 11] * dz;
    if (run <= 0 || run < geo[g + 12]) return -1;
    const tx = ox - geo[g], ty = oy - geo[g + 1], tz = oz - geo[g + 2], vx = dy * tz - dz * ty, vy = dz * tx - dx * tz, vz = dx * ty - dy * tx;
    const u = (vx * geo[g + 6] + vy * geo[g + 7] + vz * geo[g + 8]) / run, w = -(vx * geo[g + 3] + vy * geo[g + 4] + vz * geo[g + 5]) / run;
    return u > 1e-9 && w > 1e-9 && u + w < 1 - 1e-9 ? -(tx * geo[g + 9] + ty * geo[g + 10] + tz * geo[g + 11]) / run : -1;
  }
}
/** How many numbers of a triangle `Field.geo` holds. */
const GEO = 13;
type Hit = (piece: number, t: number, behind: boolean, tri: number, u: number, w: number) => void | boolean;

/** A set of pieces as a flag for each, for the rays. */
function flags(of: Iterable<number>): Uint8Array {
  const all = [...of], on = new Uint8Array(all.reduce((n, p) => Math.max(n, p + 1), 0));
  for (const p of all) on[p] = 1;
  return on;
}

/**
 * Of the given pieces (thin ones: line work), those that lie on another
 * surface: a fifth of their vertices (`share`) have one within `touch` along the normal.
 */
export const lyingOn = (field: Field, meshes: CoverMesh[], thin: Set<number>, touch: number, share = 0.2): Set<number> => new Lying(field, meshes, touch).of(thin, share);
/** The same, for whoever asks it again of others: what lies under a corner is looked for once. */
export class Lying {
  /** By mesh and corner: where in one list the pieces under it begin, how many of them first; -1 where nobody has looked. */
  private at: Int32Array[];
  private pool: number[] = [];
  constructor(private field: Field, private meshes: CoverMesh[], private touch: number) { this.at = meshes.map((m) => new Int32Array(m.piece.length).fill(-1)); }
  of(thin: Set<number>, share = 0.2): Set<number> {
    /** By piece: how many corners it has, and how many of them lie on something. */
    const { pool } = this, thinned = flags(thin), all = new Int32Array(thinned.length), on = new Int32Array(thinned.length), out = new Set<number>();
    this.meshes.forEach((m, i) => {
      if (!m.solid) return;
      const p = m.pos, n = m.nor, at = this.at[i];
      for (let v = 0; v < m.piece.length; v++) {
        const me = m.piece[v];
        if (!thinned[me]) continue;
        if (at[v] < 0) {
          const k = (at[v] = pool.length);
          pool.push(0);
          this.field.cast(p[v * 3], p[v * 3 + 1], p[v * 3 + 2], n[v * 3], n[v * 3 + 1], n[v * 3 + 2], this.touch, me, (piece) => {
            for (let j = k + 1; j < pool.length; j++) if (pool[j] === piece) return;
            pool[k]++, pool.push(piece);
          });
        }
        all[me]++;
        for (let j = at[v] + 1, e = j + pool[at[v]]; j < e; j++) if (!thinned[pool[j]]) { on[me]++; break; }
      }
    });
    for (let id = 0; id < all.length; id++) if (all[id] && on[id] >= share * all[id]) out.add(id);
    return out;
  }
}

export interface CoverResult {
  /** Per mesh and triangle: 1 where every corner is covered and away from any edge of the cover. */
  hidden: Uint8Array[];
  /** Per mesh and vertex: how many layers lie over it (0: bare). */
  layers: Uint8Array[];
  /** Per mesh and vertex: how far above it the nearest of those layers lies (infinite when bare), and which mesh that is and which of its vertices is there (-1 when bare). */
  gap: Float32Array[];
  by: Int32Array[];
  at: Int32Array[];
  /** How often piece P was found over piece Q, looking out from Q and in from P, keyed by the pair. */
  over: Map<number, number>;
  /**
   * Per mesh and vertex: the pieces of other meshes straight under it and those over it, the nearest `TOUCH`
   * of them, nearest first. Each as the triangle of it the ray met, by its place in the field's `tri` (-1: no
   * more), and three numbers: the shares of that triangle's second and third corner there, and how far off
   * it is. Under a vertex so is a surface that faces the other way: the far face of the wall it is a face of.
   * Not pieces of the vertex's own mesh: one colour through another shows, and the locks of one head of hair
   * run through each other as they are made. Not a surface drawn in the same place (two garments that each
   * bring the same briefs). And nothing has cloth that hangs free over it, nor has that anything under it: a
   * skirt over a skirt keeps its order by both thinning alike, and a price on one of them only sets them apart.
   * But for the other face of its own sheet (a cloak's lining, which is not made alike: half the rows): each of
   * the two is under the other. And for hanging cloth of its own part that it lies on (`kin`): the band round a
   * skirt is rolled under the hem, and with its edge row thinned away it ends inside the skirt, its lower half
   * behind the cloth.
   */
  under: Touch[];
  above: Touch[];
  /**
   * Per mesh and vertex: 1 where it faces another surface from close by, a fifth of `reach` off or less: the
   * underside of a strap that lies on a shirt, and the shirt under it. Nothing covers the strap's, so it is drawn,
   * and nobody sees it.
   */
  down: Uint8Array[];
}
export interface Touch {
  tri: Int32Array;
  at: Float32Array;
}
export const TOUCH = 3;

/** Points, for whoever asks whether one is nearer than so much: that by which the cells are wide, thrice at the most. */
class Near {
  private at: Float64Array;
  private start: Int32Array;
  private shift: number;
  /** Of cells three times as wide those that have a point in them or beside them. */
  private about = new Set<number>();
  constructor(private wide: number, points: number[]) {
    const n = points.length / 3;
    let bits = 4;
    while (1 << bits < n) bits++;
    this.shift = 32 - bits;
    const start = (this.start = new Int32Array((1 << bits) + 1)), mine = new Int32Array(n), at = (this.at = new Float64Array(points.length));
    for (let i = 0; i < n; i++) start[(mine[i] = this.list(Math.floor(points[i * 3] / wide), Math.floor(points[i * 3 + 1] / wide), Math.floor(points[i * 3 + 2] / wide))) + 1]++;
    for (let i = 1; i < start.length; i++) start[i] += start[i - 1];
    const fill = start.slice();
    for (let i = 0; i < n; i++) at.set([points[i * 3], points[i * 3 + 1], points[i * 3 + 2]], fill[mine[i]]++ * 3);
    const spread = new Set<number>();
    for (let i = 0; i < n * 3; i += 3) {
      const x = this.broad(at[i]), y = this.broad(at[i + 1]), z = this.broad(at[i + 2]), k = key(x, y, z);
      if (spread.has(k)) continue;
      spread.add(k);
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) this.about.add(key(x + a, y + b, z + c));
    }
  }
  private broad(x: number): number { return Math.floor(x / (3.0001 * this.wide)) + 65536; }
  /** (two cells may share a list: a point too many is only one more that is too far) */
  private list(x: number, y: number, z: number): number { return Math.imul(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791), 0x9e3779b1) >>> this.shift; }
  private in(X: number, Y: number, Z: number, x: number, y: number, z: number, m2: number): boolean {
    const { at, start } = this, l = this.list(X, Y, Z);
    for (let i = start[l] * 3, e = start[l + 1] * 3; i < e; i += 3) {
      const ex = at[i] - x, ey = at[i + 1] - y, ez = at[i + 2] - z;
      if (ex * ex + ey * ey + ez * ez < m2) return true;
    }
    return false;
  }
  /** (how far off a cell is, one way, and the square of it; less by more than reckoning loses) */
  private off(c: number, p: number): number { const d = Math.max(0, Math.max(c * this.wide - p, p - (c + 1) * this.wide) - 1e-9); return d * d; }
  any(x: number, y: number, z: number, most: number): boolean {
    if (!this.about.has(key(this.broad(x), this.broad(y), this.broad(z)))) return false;
    const { wide } = this, m2 = most * most, X = Math.floor(x / wide), Y = Math.floor(y / wide), Z = Math.floor(z / wide), far = Math.ceil(most / wide);
    if (this.in(X, Y, Z, x, y, z, m2)) return true;
    for (let a = X - far; a <= X + far; a++) {
      const dx = this.off(a, x);
      if (dx >= m2) continue;
      for (let b = Y - far; b <= Y + far; b++) {
        const dy = dx + this.off(b, y);
        if (dy >= m2) continue;
        for (let c = Z - far; c <= Z + far; c++) if ((a !== X || b !== Y || c !== Z) && dy + this.off(c, z) < m2 && this.in(a, b, c, x, y, z, m2)) return true;
      }
    }
    return false;
  }
}
const key = (x: number, y: number, z: number): number => (x * 131072 + y) * 131072 + z;

/** In `Covers.looked`, where no piece covers a point, and where one would that is skipped. */
const BARE = -1, BUT = -2;

/**
 * `reach`: how far above a point a cover may lie. A covered triangle is hidden
 * for good only if nothing bare of its own surface is near, which keeps a
 * strip under every hem, neckline and gap for the moment things slide:
 * `margin[0]` wide under a cover that moves with it, `margin[1]` under one that
 * hangs on other bones. Pieces in `skip` are not there at all.
 *
 * `far`: a cover that goes where the point goes (most of its weight on the same bones) is also one from here to
 * `far` away, where nothing nearer is: the tails of a thick coat stand a finger further off the seat than `reach`,
 * and a seat that is kept under them is thinned by itself and comes through them in a stride. It is no layer lying
 * on the point: nothing is said of it in `over`, `under` and `above`.
 */
export const findCovered = (field: Field, meshes: CoverMesh[], reach: number, margin: [number, number], skip: Set<number> = new Set(), far = reach): CoverResult => new Covers(field, meshes, reach, margin, far).without(skip);

/** The same for whoever asks again with others to skip: a ray is sent a second time only where one of those that come or go is on it. */
export class Covers {
  /** What was found last. */
  readonly result: CoverResult = { hidden: [], layers: [], gap: [], by: [], at: [], over: new Map(), under: [], above: [], down: [] };
  /** By mesh how often what is said of it was worked out: as long as that is the same, so is what is said. */
  readonly turns: number[];
  private was: Set<number> | null = null;
  /** By corner of each mesh how wide a strip it wants kept. */
  private keep: Float32Array[] = [];
  /** What each corner's rays met: how many pieces over it, under it and in all, and which, from a place in one list on. */
  private met: Int32Array[] = [];
  private pool: number[] = [];
  /** By triangle of each mesh, for the middles of its sides and its own: 0 where nobody has looked, the number of a piece that covers it and one more, BARE where none does, or BUT where one would that is skipped. */
  private looked: Int32Array[] = [];
  /** By mesh what is bare of it: its corners, and behind them the middles, four a triangle; and of each corner whether it is further in than its strip, -1 where nobody has asked. */
  private bare: number[][] = [];
  private deep: Int8Array[] = [];

  constructor(private field: Field, private meshes: CoverMesh[], private reach: number, private margin: [number, number], private far: number) { this.turns = meshes.map(() => 0); }
  without(skip: Set<number>): CoverResult {
    if (!this.was || this.was.size !== skip.size || [...skip].some((p) => !this.was!.has(p))) this.look(skip);
    return this.result;
  }

  /**
   * `skipped`: what is not there. What was found the last time holds for every corner and every triangle that none of
   * the pieces concerns that are there now and were not, or the other way round.
   */
  private look(skipped: Set<number>): void {
    const { field, meshes, reach, margin, far, result, pool } = this, first = !this.was, was = [...(this.was ?? [])], skip = flags(skipped), back = was.some((p) => !skipped.has(p)), other = flags([...[...skipped].filter((p) => !this.was?.has(p)), ...was.filter((p) => !skipped.has(p))]);
    const same = margin[0] * 0.002, flat = reach / 5, { over } = result, hits: number[] = [], above: number[] = [], round: number[] = [];
    let slide = 0, near = Infinity, nearest = -1, spot = -1, faced = false;
    // every piece of another mesh a ray met, each where it was nearest
    const met: number[] = [];
    let mine = -1;
    const note = (piece: number, t: number, tri: number, u: number, w: number) => {
      if (field.tri[tri] === mine) return;
      let k = 0;
      while (k < met.length && met[k] !== piece) k += 5;
      if (k === met.length) met.push(piece, t, tri, u, w);
      else if (t < met[k + 1]) { met[k + 1] = t; met[k + 2] = tri; met[k + 3] = u; met[k + 4] = w; }
    };
    const touch = (to: Touch, v: number) => {
      for (let s = 0; s < TOUCH; s++) {
        let k = -1;
        for (let j = 0; j < met.length; j += 5) if (met[j + 1] < (k < 0 ? Infinity : met[k + 1])) k = j;
        const o = v * TOUCH + s;
        if (k < 0) { to.tri[o] = -1, to.at[o * 3] = to.at[o * 3 + 1] = to.at[o * 3 + 2] = 0; continue; }
        to.tri[o] = met[k + 2];
        to.at[o * 3] = met[k + 3];
        to.at[o * 3 + 1] = met[k + 4];
        to.at[o * 3 + 2] = met[k + 1];
        met[k + 1] = Infinity;
      }
      met.length = 0;
    };
    // (what is further off than `reach` counts only where nothing nearer does)
    const enough = (at: number) => at > reach && hits.length > 0;
    let m = meshes[0], corner = -1, offT = Infinity, offMesh = -1, offSpot = -1, offSlide = 2;
    const seen: Hit = (piece, t, behind, tri, u, w) => {
      // a surface drawn twice in one place (both faces of a vane) covers nothing: each would hide the other
      if (t < same) return;
      if (!round.includes(piece)) round.push(piece);
      if (skip[piece]) return;
      if (t > reach) {
        if (!behind || field.free[tri / 4] || t >= offT) return;
        const d = apart(m, corner, meshes[field.tri[tri]], field.tri[tri + 1]);
        if (d <= WITH) { offT = t; offMesh = field.tri[tri]; offSpot = field.tri[tri + 1]; offSlide = d; }
        return;
      }
      if (!behind) {
        if (t < flat && !field.free[tri / 4]) faced = true;
        return;
      }
      if (!above.includes(piece)) above.push(piece);
      if (field.free[tri / 4]) return;
      note(piece, t, tri, u, w);
      if (!hits.includes(piece)) hits.push(piece);
      if (t < near) { near = t; nearest = field.tri[tri]; spot = field.tri[tri + 1]; }
      const d = apart(m, corner, meshes[field.tri[tri]], field.tri[tri + 1]);
      if (d < slide) slide = d;
    };
    /**
     * How many pieces cover a corner for good. Leaves in `above` every piece over it, hanging cloth
     * included, and in `slide` how differently the nearest-moving cover is skinned (0..2).
     */
    const probe = (v: number, me: number): number => {
      const p = m.pos, n = m.nor;
      hits.length = above.length = met.length = 0;
      slide = offSlide = 2;
      near = offT = Infinity;
      nearest = spot = offMesh = offSpot = -1;
      faced = false;
      corner = v;
      field.cast(p[v * 3], p[v * 3 + 1], p[v * 3 + 2], n[v * 3], n[v * 3 + 1], n[v * 3 + 2], far, me, seen, null, enough);
      if (hits.length || offMesh < 0) return hits.length;
      near = offT;
      nearest = offMesh;
      spot = offSpot;
      slide = offSlide;
      return 1;
    };
    /** Whether a point is covered at all: by which piece, as `looked` has it. A cover from further off is one for some corners and not for others: then this is said of corner `v` alone (`alone`). */
    let alone = false, guess = -1, by = 0, off = 0;
    const covering: Hit = (piece, t, behind, tri) => {
      if (t < same || !behind || field.free[tri / 4]) return;
      if (t > reach) {
        alone = true;
        if (off || apart(m, corner, meshes[field.tri[tri]], field.tri[tri + 1]) > WITH) return;
      }
      if (skip[piece]) by = BUT;
      else if (t > reach) off = piece + 1;
      else { off = piece + 1, alone = false, guess = tri; return true; }
    };
    const covers = (v: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, me: number, like: number): number => {
      by = BARE, off = 0, alone = false, corner = v;
      // (what covered the last, or a corner of this one, may well be over this one too)
      for (let k = 0; k < 2; k++) {
        const tri = k ? like : guess;
        if (tri < 0 || field.free[tri / 4]) continue;
        const piece = meshes[field.tri[tri]].piece[field.tri[tri + 1]];
        if (piece === me || skip[piece]) continue;
        const t = field.meets(tri / 4, x, y, z, dx, dy, dz);
        if (t >= same && t <= reach) return piece + 1;
      }
      field.cast(x, y, z, dx, dy, dz, far, me, covering);
      return off || by;
    };
    // (counted a piece at a time, most of its corners being under the same few)
    const counts: number[] = [];
    const count = (key: number, n: number) => {
      for (let k = 0; k < counts.length; k += 2) if (counts[k] === key) { counts[k + 1] += n; return; }
      counts.push(key, n);
    };
    const counted = () => { for (let k = 0; k < counts.length; k += 2) over.set(counts[k], (over.get(counts[k]) ?? 0) + counts[k + 1]); counts.length = 0; };
    let hangs = false;
    const down: Hit = (piece, t, behind, tri, u, w) => {
      if (!round.includes(piece)) round.push(piece);
      if (skip[piece]) return;
      // the other face of a wall (a lining inside a shell) is under this one as well: thinned, neither may come through the other.
      // Under cloth that hangs free that is all there is, half of `reach` off or less: the other face of its own sheet,
      // and hanging cloth of its own part (the skirt under the band round its hem)
      if (t >= same && (!hangs || (t < reach / 2 && !!field.free[tri / 4] && (behind || (m.kin !== undefined && meshes[field.tri[tri]].kin === m.kin))))) note(piece, t, tri, u, w);
      if (!behind && !above.includes(piece)) above.push(piece);
    };
    // (the middle of a side is that of the next triangle's as well)
    const sideA = new Int32Array(4096), sideB = new Int32Array(4096), sideBy = new Int32Array(4096);
    for (let mi = 0; mi < meshes.length; mi++) {
      m = meshes[mi], mine = mi;
      const p = m.pos, n = m.nor, ix = m.idx, nv = p.length / 3, nt = ix.length;
      if (first) {
        for (const l of [result.under, result.above]) l[mi] = { tri: new Int32Array(nv * TOUCH).fill(-1), at: new Float32Array(nv * TOUCH * 3) };
        result.layers[mi] = new Uint8Array(nv), result.gap[mi] = new Float32Array(nv).fill(Infinity), result.by[mi] = new Int32Array(nv).fill(-1), result.at[mi] = new Int32Array(nv).fill(-1), result.down[mi] = new Uint8Array(nv);
        this.met[mi] = new Int32Array(nv).fill(-1), this.keep[mi] = new Float32Array(nv), this.looked[mi] = new Int32Array((nt / 3) * 4), this.deep[mi] = new Int8Array(nv).fill(-1), this.bare[mi] = [];
      }
      const below = result.under[mi], up = result.above[mi], lay = result.layers[mi], lies = result.down[mi], clear = result.gap[mi], who = result.by[mi], where = result.at[mi], keep = this.keep[mi], from = this.met[mi], looked = this.looked[mi], deep = this.deep[mi];
      const gone = () => { const out = new Uint8Array(nt / 3); if (skip.length) for (let t = 0; t < nt; t += 3) if (skip[m.piece[ix[t]]]) out[t / 3] = 1; return (result.hidden[mi] = out); };
      if (!m.solid || !reach) { this.turns[mi]++, gone(); continue; }
      let any = false, anew = first, counting = -1;
      for (let v = 0; v < nv; v++) {
        const me = m.piece[v];
        if (!first) {
          // (as it was, unless one that comes or goes is on its rays, or is its own)
          const at = from[v];
          let on = !!other[me];
          if (at >= 0) for (let q = at + 3, e = q + pool[at] + pool[at + 1] + pool[at + 2]; q < e && !on; q++) on = !!other[pool[q]];
          if (!on) { any ||= lay[v] > 0; continue; }
          anew = true;
          if (me !== counting) counted(), (counting = me);
          if (at >= 0) {
            for (let k = 0; k < pool[at]; k++) count(pool[at + 3 + k] * PAIR + me, -1);
            for (let k = 0; k < pool[at + 1]; k++) count(me * PAIR + pool[at + 3 + pool[at] + k], -1);
          }
          from[v] = -1, met.length = 0, touch(up, v), touch(below, v), deep[v] = -1;
          lay[v] = 0, clear[v] = Infinity, who[v] = where[v] = -1, lies[v] = 0;
        }
        if (skip[me]) continue;
        if (me !== counting) counted(), (counting = me);
        round.length = 0;
        let k = probe(v, me);
        const close = near, which = nearest, there = spot, at = pool.length, many = above.length;
        if (faced) lies[v] = 1;
        touch(up, v);
        pool.push(many, 0, 0);
        for (const q of above) pool.push(q), count(q * PAIR + me, 1);
        // and downwards: a stripe narrower than the cloth's own grid has none of the cloth's vertices under it
        above.length = 0;
        hangs = !!m.loose && !!m.loose[v];
        field.cast(p[v * 3], p[v * 3 + 1], p[v * 3 + 2], -n[v * 3], -n[v * 3 + 1], -n[v * 3 + 2], reach, me, down);
        touch(below, v);
        for (const q of above) pool.push(q), count(me * PAIR + q, 1);
        if (!round.length && !above.length && !many) pool.length = at;
        else { from[v] = at, pool[at + 1] = above.length, pool[at + 2] = round.length; for (const q of round) pool.push(q); }
        if (hangs) k = 0;
        lay[v] = Math.min(3, k);
        if (!k) continue;
        clear[v] = close;
        who[v] = which;
        where[v] = there;
        any = true;
        keep[v] = margin[0] + (margin[1] - margin[0]) * Math.min(1, slide / 0.6);
      }
      counted();
      // a triangle can have every corner under something and still show in the middle: look there too
      for (let k = 0; k < looked.length && !anew; k++) if ((looked[k] > 0 && other[looked[k] - 1]) || (looked[k] === BUT && back)) anew = true;
      if (!anew) continue;
      this.turns[mi]++;
      const out = gone();
      if (!any) continue;
      // every bare point
      const open: number[] = [], inside = new Uint8Array(nt / 3);
      for (let v = 0; v < nv; v++) if (!lay[v] && !skip[m.piece[v]]) open.push(v);
      sideA.fill(-1);
      /** The middle of a side of a triangle, or its own, in what is said by corner. */
      const mid = (f: ArrayLike<number>, t: number, s: number, q: number): number => {
        const wa = s === 3 ? 1 / 3 : s === 0 ? 0 : 0.5, wb = s === 3 ? 1 / 3 : s === 1 ? 0 : 0.5, wc = 1 - wa - wb;
        return f[ix[t] * 3 + q] * wa + f[ix[t + 1] * 3 + q] * wb + f[ix[t + 2] * 3 + q] * wc;
      };
      for (let t = 0; t < nt; t += 3) {
        const a = ix[t], b = ix[t + 1], c = ix[t + 2], me = m.piece[a];
        if (out[t / 3] || !lay[a] || !lay[b] || !lay[c]) continue;
        let covered = true;
        for (let s = 0; s < 4 && covered; s++) {
          const o = (t / 3) * 4 + s;
          let is = looked[o];
          if (is === 0 || (is > 0 && other[is - 1]) || (is === BUT && back)) {
            const d = s === 0 ? b : s === 1 ? c : a, e = s === 0 ? c : s === 1 ? a : b, A = Math.min(d, e), B = Math.max(d, e), i = (A * 31 + B) & 4095;
            if (s < 3 && sideA[i] === A && sideB[i] === B && m.piece[d] === me) is = sideBy[i];
            else {
              let dx = mid(n, t, s, 0), dy = mid(n, t, s, 1), dz = mid(n, t, s, 2);
              const l = hyp(dx, dy, dz) || 1;
              dx /= l; dy /= l; dz /= l;
              is = covers(a, mid(p, t, s, 0), mid(p, t, s, 1), mid(p, t, s, 2), dx, dy, dz, me, up.tri[(s ? a : b) * TOUCH]);
              if (s < 3 && !alone) (sideA[i] = A), (sideB[i] = B), (sideBy[i] = is);
            }
            looked[o] = is;
          }
          if (is < 0) (covered = false), open.push(nv + o);
        }
        if (covered) inside[t / 3] = 1;
      }
      const place = (o: number, to: number[]) => {
        if (o < nv) to.push(p[o * 3], p[o * 3 + 1], p[o * 3 + 2]);
        else { const t = Math.floor((o - nv) / 4) * 3, s = (o - nv) % 4; to.push(mid(p, t, s, 0), mid(p, t, s, 1), mid(p, t, s, 2)); }
      };
      // (whoever is as near as that to one that is bare since, or no longer, is asked again)
      const had = this.bare[mi];
      this.bare[mi] = open;
      if (!first) {
        const points: number[] = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (let i = 0, j = 0; i < open.length || j < had.length; ) {
          if (j === had.length || open[i] < had[j]) place(open[i++], points);
          else if (i === open.length || had[j] < open[i]) place(had[j++], points);
          else i++, j++;
        }
        if (points.length) {
          const near = new Near(margin[1] / 3, points);
          for (let i = 0; i < points.length; i++) (lo[i % 3] = Math.min(lo[i % 3], points[i] - 1.01 * margin[1])), (hi[i % 3] = Math.max(hi[i % 3], points[i] + 1.01 * margin[1]));
          for (let v = 0; v < nv; v++) {
            const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2];
            if (deep[v] >= 0 && x > lo[0] && x < hi[0] && y > lo[1] && y < hi[1] && z > lo[2] && z < hi[2] && near.any(x, y, z, keep[v])) deep[v] = -1;
          }
        }
      }
      let all: Near | null = null;
      const isDeep = (v: number): boolean => {
        if (deep[v] < 0) {
          if (!all) { const points: number[] = []; for (const o of open) place(o, points); all = new Near(margin[1] / 3, points); }
          deep[v] = all.any(p[v * 3], p[v * 3 + 1], p[v * 3 + 2], keep[v]) ? 0 : 1;
        }
        return deep[v] === 1;
      };
      for (let t = 0; t < nt; t += 3) if (inside[t / 3] && isDeep(ix[t]) && isDeep(ix[t + 1]) && isDeep(ix[t + 2])) out[t / 3] = 1;
    }
    this.was = new Set(skipped);
  }
}

/**
 * After thinning, two layers that lay a few millimetres apart are two coarse
 * polygons with their corners in different places, and the lower one comes
 * through. This lifts every piece clear of the pieces that were under it in
 * the full build, working from the skin outwards: it returns, per mesh and
 * vertex, how far to move along the normal. `meshes` are the thinned ones and
 * `full` is the field of the same meshes before thinning, which says what the
 * order was at each spot; `gap` is what to leave between two layers, `most`
 * how far apart they are looked for. `sunk` is how far each vertex would go
 * inwards if nothing lay under it (`tuck` in the bake): what is returned has
 * that in it, so a layer that goes down takes the layers on it down with it,
 * and is itself held up by what it lies on.
 */
export function settle(meshes: CoverMesh[], full: Field, over: Map<number, number>, cell: number, gap: number, most: number, sunk?: Float32Array[]): Float32Array[] {
  // which piece belongs over which, and how deep in the stack each one is. Two that run through
  // each other (tufts of a beard, a knot) are over each other in turns: those are left as they are,
  // unless one is much the smaller: a badge whose rim is sunk into the plate it sits on.
  let pieces = 0;
  for (const m of meshes) for (let v = 0; v < m.piece.length; v++) if (m.piece[v] >= pieces) pieces = m.piece[v] + 1;
  const size = new Int32Array(pieces);
  for (const m of meshes) for (let v = 0; v < m.piece.length; v++) size[m.piece[v]]++;
  const links: number[][] = [];
  for (const [key, n] of over) {
    const p = Math.floor(key / PAIR), q = key % PAIR;
    if (n < 3) continue;
    if (n < 4 * (over.get(q * PAIR + p) ?? 0) && size[p] * 3 > size[q]) continue;
    links.push([n, p, q]);
  }
  // a ring has no order (the trouser leg over the boot's trim, the trim over the cuff, the cuff over the
  // leg): the surest links go in first, and one that would close a ring is left out
  links.sort((a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2]);
  const below: number[][] = Array.from({ length: pieces }, () => []);
  const isOver = (p: number, q: number): boolean => {
    const stack = [p], seen = new Set<number>(stack);
    while (stack.length) for (const r of below[stack.pop()!]) {
      if (r === q) return true;
      if (!seen.has(r)) { seen.add(r); stack.push(r); }
    }
    return false;
  };
  for (const [, p, q] of links) if (!isOver(q, p)) below[p].push(q);
  // (0 for what has nothing under it)
  const rank = new Int32Array(pieces).fill(-1), low = new Uint8Array(pieces);
  const depthOf = (p: number): number => {
    if (rank[p] < 0) { let r = 0; for (const q of below[p]) r = Math.max(r, depthOf(q) + 1); rank[p] = r; }
    return rank[p];
  };
  for (let p = 0; p < pieces; p++) { depthOf(p); for (const q of below[p]) low[q] = 1; }
  const lift = meshes.map((m, mi) => (sunk ? sunk[mi].map((d) => -d) : new Float32Array(m.pos.length / 3)));
  const field = new Field(meshes, cell, low), T = field.tri;
  // triangles of the pieces that have something under them, lowest first: of each its mesh and its place there
  const depths: number[][] = [];
  meshes.forEach((m, mi) => {
    if (!m.solid) return;
    for (let t = 0; t < m.idx.length; t += 3) { const r = rank[m.piece[m.idx[t]]]; if (r) (depths[r] ??= []).push(mi, t); }
  });
  const order = depths.flat();
  /** By piece whether it is under the one that is looked at, or is that; and the triangles it has (a corner of one may be another piece's, where the two are cut as one). */
  const beneath = new Uint8Array(pieces), has: number[][] = Array.from({ length: pieces }, () => []);
  for (let t = 0; t < T.length; t += 4) has[meshes[T[t]].piece[T[t + 1]]].push(t);
  // within one piece every triangle is measured before any of it moves
  const want = lift.map((l) => Float32Array.from(l));
  let at = 0;
  const flush = (to: number) => {
    for (; at < to; at += 2) {
      const mi = order[at], t = order[at + 1], ix = meshes[mi].idx;
      for (let k = 0; k < 3; k++) lift[mi][ix[t + k]] = want[mi][ix[t + k]];
    }
  };
  /** `under`: how far up any of what is under it has gone. */
  let current = -1, under = -Infinity, turn = 0;
  // A corner and a point on a side are those of the next triangle as well. Where there was room there still is, for as long
  // as the same piece is looked at: what is under it stays, and it only goes up. By corner and by side: in which turn, from
  // how far under, and of a side at which of its points.
  const corners: ({ lo: Float64Array; turn: Int32Array } | undefined)[] = meshes.map(() => undefined), sideA = new Int32Array(4096), sideB = new Int32Array(4096), sideN = new Int32Array(4096), sideTurn = new Int32Array(4096), sideAt = new Int32Array(4096), sideLo = new Float64Array(4096);
  const was: number[] = [], found: number[] = [], around: number[] = [], lowest = [0, 0, 0], highest = [0, 0, 0];
  // A point of a triangle has to stand at least so high: its corners go up by the least that does it,
  // each by its share of the point. Nothing ever comes down again, so what held before still holds.
  const raise = (w: Float32Array, a: number, b: number, c: number, wa: number, wb: number, wc: number, need: number) => {
    const short = Math.min(need, 2 * most) - (w[a] * wa + w[b] * wb + w[c] * wc);
    if (!(short > 0)) return;
    const k = short / (wa * wa + wb * wb + wc * wc);
    w[a] += k * wa;
    w[b] += k * wb;
    w[c] += k * wc;
  };
  let lo = 0, stood = 0, own = 0, me = -1;
  const above: Hit = (piece, d, behind, tri, u, w) => {
    if (!behind) return;
    // where that layer ends up once it has been moved itself
    const up = lift[T[tri]], h = d - lo + up[T[tri + 1]] * (1 - u - w) + up[T[tri + 2]] * u + up[T[tri + 3]] * w + gap;
    if (h > stood) found.push(piece, h);
  };
  const once: Hit = (piece, d, behind) => {
    if (!behind) return;
    if (piece === me) { if (d > own) own = d; }
    else was.push(piece, d);
  };
  for (let o = 0; o < order.length; o += 2) {
    const mi = order[o], t = order[o + 1], m = meshes[mi], p = m.pos, n = m.nor, ix = m.idx;
    me = m.piece[ix[t]];
    if (me !== current) {
      flush(o);
      if (current >= 0) { beneath[current] = 0; for (const q of below[current]) beneath[q] = 0; }
      beneath[me] = 1, under = -Infinity;
      for (const q of below[me]) {
        beneath[q] = 1;
        for (const t of has[q]) for (let k = 1; k < 4; k++) under = Math.max(under, lift[T[t]][T[t + k]]);
      }
      current = me, turn++;
    }
    const known = (corners[mi] ??= { lo: new Float64Array(m.piece.length), turn: new Int32Array(m.piece.length) });
    const A = ix[t], B = ix[t + 1], C = ix[t + 2], a = A * 3, b = B * 3, c = C * 3;
    // from well under the surface outwards, and from further under where the surface goes down itself
    lo = most - Math.min(0, lift[mi][A], lift[mi][B], lift[mi][C]);
    // points a centimetre apart: a coarse triangle is looked at in more places than a fine one
    const N = Math.max(3, Math.min(8, Math.ceil(Math.max(hyp(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]), hyp(p[b] - p[c], p[b + 1] - p[c + 1], p[b + 2] - p[c + 2]), hyp(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2])) / (5 * gap))));
    // what is under it anywhere near: often nothing
    for (let q = 0; q < 3; q++) (lowest[q] = Math.min(p[a + q], p[b + q], p[c + q]) - 1.001 * lo), (highest[q] = Math.max(p[a + q], p[b + q], p[c + q]) + 1.001 * lo);
    field.gather(lowest, highest, me, beneath, around);
    if (!around.length) continue;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N - i; j++) {
      const k = N - i - j;
      // (which corner this is, or which side it is on and where, counted from the corner with the lower number)
      let v = -1, s = -1, bit = 0;
      if (i === N || j === N || k === N) {
        v = i === N ? A : j === N ? B : C;
        if (known.turn[v] === turn && known.lo[v] === lo) continue;
      } else if (!i || !j || !k) {
        const d = i ? A : B, e = k ? C : B, first = i ? i : j, x = Math.min(d, e), y = Math.max(d, e);
        s = (x * 31 + y) & 4095, bit = 1 << (d < e ? first : N - first);
        if (sideTurn[s] !== turn || sideA[s] !== x || sideB[s] !== y || sideN[s] !== N || sideLo[s] !== lo) (sideTurn[s] = turn), (sideA[s] = x), (sideB[s] = y), (sideN[s] = N), (sideLo[s] = lo), (sideAt[s] = 0);
        if (sideAt[s] & bit) continue;
      }
      const wa = i / N, wb = j / N, wc = k / N;
      let need = -Infinity;
      let dx = n[a] * wa + n[b] * wb + n[c] * wc, dy = n[a + 1] * wa + n[b + 1] * wb + n[c + 1] * wc, dz = n[a + 2] * wa + n[b + 2] * wb + n[c + 2] * wc;
      const l = hyp(dx, dy, dz);
      if (l < 1e-6) continue;
      dx /= l; dy /= l; dz /= l;
      // what is found at `lo` is level with the surface
      const x = p[a] * wa + p[b] * wb + p[c] * wc - dx * lo, y = p[a + 1] * wa + p[b + 1] * wb + p[c + 1] * wc - dy * lo, z = p[a + 2] * wa + p[b + 2] * wb + p[c + 2] * wc - dz * lo;
      // the thinned build first, which is quick to ask: at most points every layer has room as it is
      const to = want[mi];
      stood = to[A] * wa + to[B] * wb + to[C] * wc;
      // (none of it goes up so far that this one would have to)
      if (stood - gap - under - 1e-4 > most) continue;
      found.length = 0;
      field.among(around, x, y, z, dx, dy, dz, lo + most, above);
      if (!found.length) {
        if (v >= 0) (known.turn[v] = turn), (known.lo[v] = lo);
        else if (s >= 0) sideAt[s] |= bit;
        continue;
      }
      // in the full build: this piece's own surface on the ray, and the layers that were under it there.
      // Looked for well above where the surface is now: a fold that was thinned away stood out from here, and so did the fold under it
      own = lo;
      was.length = 0;
      full.cast(x, y, z, dx, dy, dz, lo + 4 * most, -1, once, beneath);
      for (let f = 0; f < found.length; f += 2) {
        if (found[f + 1] <= need) continue;
        for (let k = 0; k < was.length; k += 2) if (was[k] === found[f] && was[k + 1] < own) { need = found[f + 1]; break; }
      }
      raise(to, A, B, C, wa, wb, wc, need);
    }
  }
  flush(order.length);
  return lift;
}
