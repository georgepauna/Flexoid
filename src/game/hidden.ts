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
  private start: Int32Array = new Int32Array(2);
  private bucket: Int32Array = new Int32Array(0);
  /** Per triangle: its mesh and three vertices, and its piece. */
  readonly tri: Int32Array = new Int32Array(0);
  private tPiece: Int32Array = new Int32Array(0);
  /** Per triangle: 1 when it is cloth that hangs free. */
  readonly free: Uint8Array = new Uint8Array(0);
  /** Per triangle, side by side for the rays: its first corner, the way to the other two, its normal (as long as twice its area) and how steeply at least a ray has to meet it. */
  private geo: Float64Array = new Float64Array(0);
  private seen: Int32Array = new Int32Array(0);
  private stamp = 0;
  readonly ok: boolean;

  constructor(meshes: CoverMesh[], private h: number) {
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
    if (many(h / 2).reduce((a, b) => a * b) < 3e6) h = this.h = h / 2;
    this.n = many(h);
    for (let a = 0; a < 3; a++) lo[a] -= h;
    const [nx, ny, nz] = this.n;
    if (nx * ny * nz > 8e6) { this.ok = false; return; }
    let nt = 0;
    for (const m of meshes) if (m.solid) nt += m.idx.length / 3;
    const tri = (this.tri = new Int32Array(nt * 4)), piece = (this.tPiece = new Int32Array(nt)), free = (this.free = new Uint8Array(nt)), geo = (this.geo = new Float64Array(nt * GEO));
    const N = nx * ny * nz, start = (this.start = new Int32Array(N + 1)), span = new Int32Array(nt * 6);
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
        const x = geo[g + 4] * geo[g + 8] - geo[g + 5] * geo[g + 7], y = geo[g + 5] * geo[g + 6] - geo[g + 3] * geo[g + 8], z = geo[g + 3] * geo[g + 7] - geo[g + 4] * geo[g + 6];
        geo[g + 9] = x; geo[g + 10] = y; geo[g + 11] = z;
        geo[g + 12] = Math.max(1e-18, 0.3 * hyp(x, y, z));
        for (let z = span[q + 2]; z <= span[q + 5]; z++) for (let y = span[q + 1]; y <= span[q + 4]; y++) for (let x = span[q]; x <= span[q + 3]; x++) start[x + nx * (y + ny * z) + 1]++;
      }
    });
    for (let i = 0; i < N; i++) start[i + 1] += start[i];
    const fill = start.slice(0, N), bucket = (this.bucket = new Int32Array(start[N]));
    for (let i = 0, q = 0; i < nt; i++, q += 6) for (let z = span[q + 2]; z <= span[q + 5]; z++) for (let y = span[q + 1]; y <= span[q + 4]; y++) for (let x = span[q]; x <= span[q + 3]; x++) bucket[fill[x + nx * (y + ny * z)]++] = i;
    this.seen = new Int32Array(nt).fill(-1);
  }

  private cell(x: number, a: number): number {
    return Math.min(this.n[a] - 1, Math.max(0, Math.floor((x - this.lo[a]) / this.h)));
  }

  /**
   * Every triangle of another piece that the ray from `o` along `d` meets up to
   * `far` away: its piece, the distance, whether it is met from behind (it
   * faces the way the ray goes), its place in `tri`, and where on it: the
   * shares of its second and third corner.
   */
  cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number, me: number, hit: (piece: number, t: number, behind: boolean, tri: number, u: number, w: number) => void): void {
    if (!this.ok) return;
    const { geo, tPiece, seen, start, bucket, h } = this, [nx, ny, nz] = this.n, [lx, ly, lz] = this.lo;
    const stamp = ++this.stamp;
    // from cell to cell along the ray: how far off the next wall is each way, and how far apart they are
    let X = Math.floor((ox - lx) / h), Y = Math.floor((oy - ly) / h), Z = Math.floor((oz - lz) / h);
    let toX = dx ? (lx + (dx > 0 ? X + 1 : X) * h - ox) / dx : Infinity, toY = dy ? (ly + (dy > 0 ? Y + 1 : Y) * h - oy) / dy : Infinity, toZ = dz ? (lz + (dz > 0 ? Z + 1 : Z) * h - oz) / dz : Infinity;
    const onX = Math.abs(h / dx), onY = Math.abs(h / dy), onZ = Math.abs(h / dz);
    for (let at = 0; at <= far; ) {
      const cell = X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz ? -1 : X + nx * (Y + ny * Z);
      if (toX <= toY && toX <= toZ) (at = toX), (toX += onX), (X += dx > 0 ? 1 : -1);
      else if (toY <= toZ) (at = toY), (toY += onY), (Y += dy > 0 ? 1 : -1);
      else (at = toZ), (toZ += onZ), (Z += dz > 0 ? 1 : -1);
      if (cell < 0) continue;
      for (let k = start[cell], e = start[cell + 1]; k < e; k++) {
        const t = bucket[k];
        if (seen[t] === stamp) continue;
        seen[t] = stamp;
        if (tPiece[t] === me) continue;
        const g = t * GEO, gx = geo[g + 9], gy = geo[g + 10], gz = geo[g + 11];
        const run = gx * dx + gy * dy + gz * dz, lim = geo[g + 12];
        if (run < lim && run > -lim) continue; // grazing: says nothing
        const tx = ox - geo[g], ty = oy - geo[g + 1], tz = oz - geo[g + 2];
        const dist = -(tx * gx + ty * gy + tz * gz) / run;
        if (dist < -1e-5 || dist > far) continue;
        // where on the plane of the triangle that is
        const vx = dy * tz - dz * ty, vy = dz * tx - dx * tz, vz = dx * ty - dy * tx;
        const u = (vx * geo[g + 6] + vy * geo[g + 7] + vz * geo[g + 8]) / run;
        if (u < -1e-4 || u > 1.0001) continue;
        const w = -(vx * geo[g + 3] + vy * geo[g + 4] + vz * geo[g + 5]) / run;
        if (w < -1e-4 || u + w > 1.0001) continue;
        hit(tPiece[t], dist, run > 0, t * 4, u, w);
      }
    }
  }
}
/** How many numbers of a triangle `Field.geo` holds. */
const GEO = 13;

/**
 * Of the given pieces (thin ones: line work), those that lie on another
 * surface: a fifth of their vertices (`share`) have one within `touch` along the normal.
 */
export function lyingOn(field: Field, meshes: CoverMesh[], thin: Set<number>, touch: number, share = 0.2): Set<number> {
  const all = new Map<number, number>(), on = new Map<number, number>();
  for (const m of meshes) {
    if (!m.solid) continue;
    const p = m.pos, n = m.nor;
    for (let v = 0; v < m.piece.length; v++) {
      const me = m.piece[v];
      if (!thin.has(me)) continue;
      all.set(me, (all.get(me) ?? 0) + 1);
      let found = false;
      field.cast(p[v * 3], p[v * 3 + 1], p[v * 3 + 2], n[v * 3], n[v * 3 + 1], n[v * 3 + 2], touch, me, (piece) => { if (!thin.has(piece)) found = true; });
      if (found) on.set(me, (on.get(me) ?? 0) + 1);
    }
  }
  const out = new Set<number>();
  for (const [id, n] of all) if ((on.get(id) ?? 0) >= share * n) out.add(id);
  return out;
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
export function findCovered(field: Field, meshes: CoverMesh[], reach: number, margin: [number, number], skip: Set<number> = new Set(), far = reach): CoverResult {
  const over = new Map<number, number>();
  const hits: number[] = [], above: number[] = [];
  const same = margin[0] * 0.002;
  const flat = reach / 5;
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
      if (k < 0) break;
      const o = v * TOUCH + s;
      to.tri[o] = met[k + 2];
      to.at[o * 3] = met[k + 3];
      to.at[o * 3 + 1] = met[k + 4];
      to.at[o * 3 + 2] = met[k + 1];
      met[k + 1] = Infinity;
    }
    met.length = 0;
  };
  /**
   * How many pieces cover a point for good. Leaves in `above` every piece over it, hanging cloth
   * included, and in `slide` how differently the nearest-moving cover is skinned (0..2).
   */
  const probe = (m: CoverMesh, v: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, me: number): number => {
    hits.length = 0;
    above.length = 0;
    slide = 2;
    near = Infinity;
    nearest = spot = -1;
    faced = false;
    met.length = 0;
    let off = Infinity, offMesh = -1, offSpot = -1, offSlide = 2;
    field.cast(x, y, z, dx, dy, dz, far, me, (piece, t, behind, tri, u, w) => {
      // a surface drawn twice in one place (both faces of a vane) covers nothing: each would hide the other
      if (t < same || skip.has(piece)) return;
      if (t > reach) {
        if (!behind || field.free[tri / 4] || t >= off) return;
        const d = apart(m, v, meshes[field.tri[tri]], field.tri[tri + 1]);
        if (d <= WITH) { off = t; offMesh = field.tri[tri]; offSpot = field.tri[tri + 1]; offSlide = d; }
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
      const d = apart(m, v, meshes[field.tri[tri]], field.tri[tri + 1]);
      if (d < slide) slide = d;
    });
    if (hits.length || offMesh < 0) return hits.length;
    near = off;
    nearest = offMesh;
    spot = offSpot;
    slide = offSlide;
    return 1;
  };
  const layers: Uint8Array[] = [], gap: Float32Array[] = [], by: Int32Array[] = [], at: Int32Array[] = [];
  const under: Touch[] = [], top: Touch[] = [], down: Uint8Array[] = [];
  const hidden = meshes.map((m, mi) => {
    mine = mi;
    const p = m.pos, n = m.nor, ix = m.idx, nv = p.length / 3;
    const below: Touch = { tri: new Int32Array(nv * TOUCH).fill(-1), at: new Float32Array(nv * TOUCH * 3) }, up: Touch = { tri: new Int32Array(nv * TOUCH).fill(-1), at: new Float32Array(nv * TOUCH * 3) };
    under.push(below);
    top.push(up);
    const lay = new Uint8Array(nv), clear = new Float32Array(nv).fill(Infinity), who = new Int32Array(nv).fill(-1), where = new Int32Array(nv).fill(-1), lies = new Uint8Array(nv);
    layers.push(lay);
    down.push(lies);
    gap.push(clear);
    by.push(who);
    at.push(where);
    const out = new Uint8Array(ix.length / 3);
    for (let t = 0; t < ix.length; t += 3) if (skip.has(m.piece[ix[t]])) out[t / 3] = 1;
    if (!m.solid || !reach) return out;
    // how wide a strip each covered vertex wants kept, and every bare point, in cells the size of the widest
    const keep = new Float32Array(nv);
    const bare = new Map<number, number[]>();
    const cell = (x: number) => Math.floor(x / margin[1]) + 2048;
    const key = (x: number, y: number, z: number) => x + 4096 * (y + 4096 * z);
    const isBare = (x: number, y: number, z: number) => {
      const k = key(cell(x), cell(y), cell(z));
      let list = bare.get(k);
      if (!list) bare.set(k, (list = []));
      list.push(x, y, z);
    };
    let any = false;
    for (let v = 0; v < nv; v++) {
      const me = m.piece[v];
      if (skip.has(me)) continue;
      const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2];
      let k = probe(m, v, x, y, z, n[v * 3], n[v * 3 + 1], n[v * 3 + 2], me);
      const close = near, which = nearest, there = spot;
      if (faced) lies[v] = 1;
      touch(up, v);
      for (const q of above) over.set(q * PAIR + me, (over.get(q * PAIR + me) ?? 0) + 1);
      // and downwards: a stripe narrower than the cloth's own grid has none of the cloth's vertices under it
      above.length = 0;
      const hangs = !!m.loose && !!m.loose[v];
      field.cast(x, y, z, -n[v * 3], -n[v * 3 + 1], -n[v * 3 + 2], reach, me, (piece, t, behind, tri, u, w) => {
        if (skip.has(piece)) return;
        // the other face of a wall (a lining inside a shell) is under this one as well: thinned, neither may come through the other.
        // Under cloth that hangs free that is all there is, half of `reach` off or less: the other face of its own sheet,
        // and hanging cloth of its own part (the skirt under the band round its hem)
        if (t >= same && (!hangs || (t < reach / 2 && !!field.free[tri / 4] && (behind || (m.kin !== undefined && meshes[field.tri[tri]].kin === m.kin))))) note(piece, t, tri, u, w);
        if (!behind && !above.includes(piece)) above.push(piece);
      });
      touch(below, v);
      for (const q of above) over.set(me * PAIR + q, (over.get(me * PAIR + q) ?? 0) + 1);
      if (m.loose && m.loose[v]) k = 0;
      lay[v] = Math.min(3, k);
      if (k) {
        clear[v] = close;
        who[v] = which;
        where[v] = there;
        any = true;
        keep[v] = margin[0] + (margin[1] - margin[0]) * Math.min(1, slide / 0.6);
      } else isBare(x, y, z);
    }
    if (!any) return out;
    // a triangle can have every corner under something and still show in the middle: look there too
    const inside = new Uint8Array(ix.length / 3);
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t], b = ix[t + 1], c = ix[t + 2];
      if (out[t / 3] || !lay[a] || !lay[b] || !lay[c]) continue;
      let covered = true;
      for (let s = 0; s < 4 && covered; s++) {
        const wa = s === 3 ? 1 / 3 : s === 0 ? 0 : 0.5, wb = s === 3 ? 1 / 3 : s === 1 ? 0 : 0.5, wc = 1 - wa - wb;
        const x = p[a * 3] * wa + p[b * 3] * wb + p[c * 3] * wc, y = p[a * 3 + 1] * wa + p[b * 3 + 1] * wb + p[c * 3 + 1] * wc, z = p[a * 3 + 2] * wa + p[b * 3 + 2] * wb + p[c * 3 + 2] * wc;
        let dx = n[a * 3] * wa + n[b * 3] * wb + n[c * 3] * wc, dy = n[a * 3 + 1] * wa + n[b * 3 + 1] * wb + n[c * 3 + 1] * wc, dz = n[a * 3 + 2] * wa + n[b * 3 + 2] * wb + n[c * 3 + 2] * wc;
        const l = hyp(dx, dy, dz) || 1;
        dx /= l; dy /= l; dz /= l;
        if (!probe(m, a, x, y, z, dx, dy, dz, m.piece[a])) {
          covered = false;
          isBare(x, y, z);
        }
      }
      if (covered) inside[t / 3] = 1;
    }
    const deep = new Uint8Array(nv);
    for (let v = 0; v < nv; v++) {
      if (!lay[v]) continue;
      const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2];
      const X = cell(x), Y = cell(y), Z = cell(z), m2 = keep[v] * keep[v];
      let near = false;
      for (let a = -1; a <= 1 && !near; a++) for (let b = -1; b <= 1 && !near; b++) for (let d = -1; d <= 1 && !near; d++) {
        const list = bare.get(key(X + a, Y + b, Z + d));
        if (!list) continue;
        for (let q = 0; q < list.length; q += 3) {
          const ex = list[q] - x, ey = list[q + 1] - y, ez = list[q + 2] - z;
          if (ex * ex + ey * ey + ez * ez < m2) { near = true; break; }
        }
      }
      if (!near) deep[v] = 1;
    }
    for (let t = 0; t < ix.length; t += 3) if (inside[t / 3] && deep[ix[t]] && deep[ix[t + 1]] && deep[ix[t + 2]]) out[t / 3] = 1;
    return out;
  });
  return { hidden, layers, gap, by, at, over, under, above: top, down };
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
  const size = new Map<number, number>();
  for (const m of meshes) for (let v = 0; v < m.piece.length; v++) size.set(m.piece[v], (size.get(m.piece[v]) ?? 0) + 1);
  const links: number[][] = [];
  for (const [key, n] of over) {
    const p = Math.floor(key / PAIR), q = key % PAIR;
    if (n < 3) continue;
    if (n < 4 * (over.get(q * PAIR + p) ?? 0) && size.get(p)! * 3 > size.get(q)!) continue;
    links.push([n, p, q]);
  }
  // a ring has no order (the trouser leg over the boot's trim, the trim over the cuff, the cuff over the
  // leg): the surest links go in first, and one that would close a ring is left out
  links.sort((a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2]);
  const below = new Map<number, number[]>();
  const isOver = (p: number, q: number): boolean => {
    const stack = [p], seen = new Set<number>(stack);
    while (stack.length) for (const r of below.get(stack.pop()!) ?? []) {
      if (r === q) return true;
      if (!seen.has(r)) { seen.add(r); stack.push(r); }
    }
    return false;
  };
  for (const [, p, q] of links) {
    if (isOver(q, p)) continue;
    const list = below.get(p);
    if (list) list.push(q);
    else below.set(p, [q]);
  }
  const rank = new Map<number, number>();
  const depthOf = (p: number): number => {
    let r = rank.get(p);
    if (r === undefined) {
      r = 0;
      for (const q of below.get(p) ?? []) r = Math.max(r, depthOf(q) + 1);
      rank.set(p, r);
    }
    return r;
  };
  for (const p of below.keys()) depthOf(p);
  const lift = meshes.map((m, mi) => (sunk ? sunk[mi].map((d) => -d) : new Float32Array(m.pos.length / 3)));
  const field = new Field(meshes, cell);
  // triangles of the pieces that have something under them, lowest first
  const todo: number[] = [];
  meshes.forEach((m, mi) => {
    if (!m.solid) return;
    for (let t = 0; t < m.idx.length; t += 3) if (rank.get(m.piece[m.idx[t]])) todo.push(mi, t);
  });
  const depth = (i: number) => rank.get(meshes[todo[i * 2]].piece[meshes[todo[i * 2]].idx[todo[i * 2 + 1]]])!;
  const order = Array.from({ length: todo.length / 2 }, (_, i) => i).sort((a, b) => depth(a) - depth(b));
  // within one piece every triangle is measured before any of it moves
  const want = lift.map((l) => Float32Array.from(l));
  let at = 0;
  const flush = (to: number) => {
    for (; at < to; at++) {
      const mi = todo[order[at] * 2], t = todo[order[at] * 2 + 1], ix = meshes[mi].idx;
      for (let k = 0; k < 3; k++) lift[mi][ix[t + k]] = want[mi][ix[t + k]];
    }
  };
  let current = -1;
  const T = field.tri;
  const was: number[] = [], found: number[] = [];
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
  for (let o = 0; o < order.length; o++) {
    const mi = todo[order[o] * 2], t = todo[order[o] * 2 + 1];
    const m = meshes[mi], p = m.pos, n = m.nor, ix = m.idx;
    const me = m.piece[ix[t]];
    if (me !== current) { flush(o); current = me; }
    const under = below.get(me)!;
    const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
    // from well under the surface outwards, and from further under where the surface goes down itself
    const lo = most - Math.min(0, lift[mi][ix[t]], lift[mi][ix[t + 1]], lift[mi][ix[t + 2]]);
    // points a centimetre apart: a coarse triangle is looked at in more places than a fine one
    const N = Math.max(3, Math.min(8, Math.ceil(Math.max(hyp(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]), hyp(p[b] - p[c], p[b + 1] - p[c + 1], p[b + 2] - p[c + 2]), hyp(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2])) / (5 * gap))));
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N - i; j++) {
      const wa = i / N, wb = j / N, wc = (N - i - j) / N;
      let need = -Infinity;
      let dx = n[a] * wa + n[b] * wb + n[c] * wc, dy = n[a + 1] * wa + n[b + 1] * wb + n[c + 1] * wc, dz = n[a + 2] * wa + n[b + 2] * wb + n[c + 2] * wc;
      const l = hyp(dx, dy, dz);
      if (l < 1e-6) continue;
      dx /= l; dy /= l; dz /= l;
      // what is found at `lo` is level with the surface
      const x = p[a] * wa + p[b] * wb + p[c] * wc - dx * lo, y = p[a + 1] * wa + p[b + 1] * wb + p[c + 1] * wc - dy * lo, z = p[a + 2] * wa + p[b + 2] * wb + p[c + 2] * wc - dz * lo;
      // the thinned build first, which is quick to ask: at most points every layer has room as it is
      const to = want[mi], stood = to[ix[t]] * wa + to[ix[t + 1]] * wb + to[ix[t + 2]] * wc;
      found.length = 0;
      field.cast(x, y, z, dx, dy, dz, lo + most, me, (piece, d, behind, tri, u, w) => {
        if (!behind || !under.includes(piece)) return;
        // where that layer ends up once it has been moved itself
        const up = lift[T[tri]];
        const h = d - lo + up[T[tri + 1]] * (1 - u - w) + up[T[tri + 2]] * u + up[T[tri + 3]] * w + gap;
        if (h > stood) found.push(piece, h);
      });
      if (!found.length) continue;
      // in the full build: this piece's own surface on the ray, and the layers that were under it there.
      // Looked for well above where the surface is now: a fold that was thinned away stood out from here, and so did the fold under it
      let own = lo;
      was.length = 0;
      full.cast(x, y, z, dx, dy, dz, lo + 4 * most, -1, (piece, d, behind) => {
        if (!behind) return;
        if (piece === me) { if (d > own) own = d; }
        else if (under.includes(piece)) was.push(piece, d);
      });
      for (let f = 0; f < found.length; f += 2) {
        if (found[f + 1] <= need) continue;
        for (let k = 0; k < was.length; k += 2) if (was[k] === found[f] && was[k + 1] < own) { need = found[f + 1]; break; }
      }
      raise(to, ix[t], ix[t + 1], ix[t + 2], wa, wb, wc, need);
    }
  }
  flush(order.length);
  return lift;
}
