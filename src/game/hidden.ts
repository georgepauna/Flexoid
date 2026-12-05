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
}

/** Pieces are numbered below this, so a pair of them makes one key. */
const PAIR = 1 << 20;

/** Every solid triangle in a grid of cells, for rays no longer than a few cells. */
export class Field {
  private lo = [Infinity, Infinity, Infinity];
  private n = [1, 1, 1];
  private start: Int32Array = new Int32Array(2);
  private bucket: Int32Array = new Int32Array(0);
  /** Per triangle: its mesh and three vertices, and its piece. */
  readonly tri: number[] = [];
  private tPiece: number[] = [];
  /** Per triangle: 1 when it is cloth that hangs free. */
  readonly free: number[] = [];
  private seen: Int32Array = new Int32Array(0);
  private stamp = 0;
  readonly ok: boolean;

  constructor(private meshes: CoverMesh[], private h: number) {
    const pad = 0;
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
    for (let a = 0; a < 3; a++) {
      lo[a] -= pad + h;
      this.n[a] = Math.floor((hi[a] + pad + h - lo[a]) / h) + 1;
    }
    const [nx, ny, nz] = this.n;
    if (nx * ny * nz > 8e6) { this.ok = false; return; }
    const cells: number[] = []; // (cell, triangle) pairs, sorted into buckets below
    meshes.forEach((m, mi) => {
      if (!m.solid) return;
      const p = m.pos, ix = m.idx;
      for (let t = 0; t < ix.length; t += 3) {
        const a = ix[t], b = ix[t + 1], c = ix[t + 2];
        const id = this.tPiece.length;
        this.tri.push(mi, a, b, c);
        this.tPiece.push(m.piece[a]);
        this.free.push(m.loose && (m.loose[a] || m.loose[b] || m.loose[c]) ? 1 : 0);
        const c0 = [0, 0, 0], c1 = [0, 0, 0];
        for (let k = 0; k < 3; k++) {
          c0[k] = this.cell(Math.min(p[a * 3 + k], p[b * 3 + k], p[c * 3 + k]) - pad, k);
          c1[k] = this.cell(Math.max(p[a * 3 + k], p[b * 3 + k], p[c * 3 + k]) + pad, k);
        }
        for (let z = c0[2]; z <= c1[2]; z++) for (let y = c0[1]; y <= c1[1]; y++) for (let x = c0[0]; x <= c1[0]; x++) cells.push(x + nx * (y + ny * z), id);
      }
    });
    const N = nx * ny * nz;
    this.start = new Int32Array(N + 1);
    for (let i = 0; i < cells.length; i += 2) this.start[cells[i] + 1]++;
    for (let i = 0; i < N; i++) this.start[i + 1] += this.start[i];
    const fill = this.start.slice(0, N);
    this.bucket = new Int32Array(cells.length / 2);
    for (let i = 0; i < cells.length; i += 2) this.bucket[fill[cells[i]]++] = cells[i + 1];
    this.seen = new Int32Array(this.tPiece.length).fill(-1);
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
    const [nx, ny] = this.n;
    const steps = Math.max(1, Math.ceil(far / (this.h * 0.3)));
    const { tri, tPiece, seen, meshes, start, bucket } = this;
    const stamp = ++this.stamp;
    let last = -1;
    for (let s = 0; s <= steps; s++) {
      const f = (s / steps) * far;
      const cell = this.cell(ox + dx * f, 0) + nx * (this.cell(oy + dy * f, 1) + ny * this.cell(oz + dz * f, 2));
      if (cell === last) continue;
      last = cell;
      for (let k = start[cell]; k < start[cell + 1]; k++) {
        const t = bucket[k];
        if (seen[t] === stamp) continue;
        seen[t] = stamp;
        if (tPiece[t] === me) continue;
        const m = meshes[tri[t * 4]], p = m.pos, a = tri[t * 4 + 1] * 3, b = tri[t * 4 + 2] * 3, c = tri[t * 4 + 3] * 3;
        const ax = p[a], ay = p[a + 1], az = p[a + 2], bx = p[b], by = p[b + 1], bz = p[b + 2], cx = p[c], cy = p[c + 1], cz = p[c + 2];
        // Möller–Trumbore
        const e1x = bx - ax, e1y = by - ay, e1z = bz - az, e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-18) continue;
        const tx = ox - ax, ty = oy - ay, tz = oz - az;
        const u = (tx * px + ty * py + tz * pz) / det;
        if (u < -1e-4 || u > 1.0001) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
        const w = (dx * qx + dy * qy + dz * qz) / det;
        if (w < -1e-4 || u + w > 1.0001) continue;
        const dist = (e2x * qx + e2y * qy + e2z * qz) / det;
        if (dist < -1e-5 || dist > far) continue;
        const gx = e1y * e2z - e1z * e2y, gy = e1z * e2x - e1x * e2z, gz = e1x * e2y - e1y * e2x;
        const facing = (gx * dx + gy * dy + gz * dz) / (Math.hypot(gx, gy, gz) || 1);
        if (Math.abs(facing) < 0.3) continue; // grazing: says nothing
        hit(tPiece[t], dist, facing > 0, t * 4, u, w);
      }
    }
  }
}

/**
 * Of the given pieces (thin ones: line work), those that lie on another
 * surface: a fifth of their vertices have one within `touch` along the normal.
 */
export function lyingOn(field: Field, meshes: CoverMesh[], thin: Set<number>, touch: number): Set<number> {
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
  for (const [id, n] of all) if ((on.get(id) ?? 0) >= 0.2 * n) out.add(id);
  return out;
}

/**
 * The figure in another state (a face shape full on): a field of it, where each mesh's vertices
 * are there (null: where they were), and the box round everything that moved, a ray's length wider.
 */
export interface CoverState {
  field: Field;
  pos: (ArrayLike<number> | null)[];
  lo: number[];
  hi: number[];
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
}

/**
 * `reach`: how far above a point a cover may lie. A covered triangle is hidden
 * for good only if nothing bare of its own surface is near, which keeps a
 * strip under every hem, neckline and gap for the moment things slide:
 * `margin[0]` wide under a cover that moves with it, `margin[1]` under one that
 * hangs on other bones. Pieces in `skip` are not there at all. With `states`,
 * a point is covered only if it is in each of them as well: what a moving face
 * uncovers is not hidden.
 */
export function findCovered(field: Field, meshes: CoverMesh[], reach: number, margin: [number, number], skip: Set<number> = new Set(), states: CoverState[] = []): CoverResult {
  const over = new Map<number, number>();
  const hits: number[] = [], above: number[] = [];
  const same = margin[0] * 0.002;
  let slide = 0, near = Infinity, nearest = -1, spot = -1;
  /**
   * How many pieces cover a point for good. Leaves in `above` every piece over it, hanging cloth
   * included, and in `slide` how differently the nearest-moving cover is skinned (0..2).
   */
  const probe = (m: CoverMesh, v: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, me: number, look = field): number => {
    hits.length = 0;
    above.length = 0;
    slide = 2;
    near = Infinity;
    nearest = spot = -1;
    look.cast(x, y, z, dx, dy, dz, reach, me, (piece, t, behind, tri) => {
      // a surface drawn twice in one place (both faces of a vane) covers nothing: each would hide the other
      if (!behind || t < same || skip.has(piece)) return;
      if (!above.includes(piece)) above.push(piece);
      if (look.free[tri / 4]) return;
      if (!hits.includes(piece)) hits.push(piece);
      if (t < near) { near = t; nearest = look.tri[tri]; spot = look.tri[tri + 1]; }
      const c = meshes[look.tri[tri]], q = look.tri[tri + 1];
      if (!m.si || !m.sw || !c.si || !c.sw) { slide = 2; return; }
      let d = 0;
      for (let k = 0; k < 4; k++) {
        const bone = m.si[v * 4 + k], w = m.sw[v * 4 + k];
        let other = 0;
        for (let j = 0; j < 4; j++) if (c.si[q * 4 + j] === bone) other += c.sw[q * 4 + j];
        d += Math.max(0, w - other);
      }
      if (2 * d < slide) slide = 2 * d;
    });
    return hits.length;
  };
  const within = (s: CoverState, x: number, y: number, z: number) => x > s.lo[0] && x < s.hi[0] && y > s.lo[1] && y < s.hi[1] && z > s.lo[2] && z < s.hi[2];
  const layers: Uint8Array[] = [], gap: Float32Array[] = [], by: Int32Array[] = [], at: Int32Array[] = [];
  const hidden = meshes.map((m, mi) => {
    const p = m.pos, n = m.nor, ix = m.idx, nv = p.length / 3;
    const lay = new Uint8Array(nv), far = new Float32Array(nv).fill(Infinity), who = new Int32Array(nv).fill(-1), where = new Int32Array(nv).fill(-1);
    layers.push(lay);
    gap.push(far);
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
      const close = near, which = nearest, there = spot, slid = slide;
      for (const q of above) over.set(q * PAIR + me, (over.get(q * PAIR + me) ?? 0) + 1);
      // and with the face moved: where this point is then, under what is there then
      for (const s of states) {
        if (!k || !within(s, x, y, z)) continue;
        const q = s.pos[mi] ?? p;
        if (!probe(m, v, q[v * 3], q[v * 3 + 1], q[v * 3 + 2], n[v * 3], n[v * 3 + 1], n[v * 3 + 2], me, s.field)) k = 0;
      }
      // and downwards: a stripe narrower than the cloth's own grid has none of the cloth's vertices under it
      above.length = 0;
      field.cast(x, y, z, -n[v * 3], -n[v * 3 + 1], -n[v * 3 + 2], reach, me, (piece, _t, behind) => {
        if (!behind && !skip.has(piece) && !above.includes(piece)) above.push(piece);
      });
      for (const q of above) over.set(me * PAIR + q, (over.get(me * PAIR + q) ?? 0) + 1);
      if (m.loose && m.loose[v]) k = 0;
      lay[v] = Math.min(3, k);
      if (k) {
        far[v] = close;
        who[v] = which;
        where[v] = there;
        any = true;
        keep[v] = margin[0] + (margin[1] - margin[0]) * Math.min(1, slid / 0.6);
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
        const l = Math.hypot(dx, dy, dz) || 1;
        dx /= l; dy /= l; dz /= l;
        let under = probe(m, a, x, y, z, dx, dy, dz, m.piece[a]);
        for (const st of states) {
          if (!under || !within(st, x, y, z)) continue;
          const q = st.pos[mi] ?? p;
          under = probe(m, a, q[a * 3] * wa + q[b * 3] * wb + q[c * 3] * wc, q[a * 3 + 1] * wa + q[b * 3 + 1] * wb + q[c * 3 + 1] * wc, q[a * 3 + 2] * wa + q[b * 3 + 2] * wb + q[c * 3 + 2] * wc, dx, dy, dz, m.piece[a], st.field);
        }
        if (!under) {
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
  return { hidden, layers, gap, by, at, over };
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
    const N = Math.max(3, Math.min(8, Math.ceil(Math.max(Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]), Math.hypot(p[b] - p[c], p[b + 1] - p[c + 1], p[b + 2] - p[c + 2]), Math.hypot(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2])) / (5 * gap))));
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N - i; j++) {
      const wa = i / N, wb = j / N, wc = (N - i - j) / N;
      let need = -Infinity;
      let dx = n[a] * wa + n[b] * wb + n[c] * wc, dy = n[a + 1] * wa + n[b + 1] * wb + n[c + 1] * wc, dz = n[a + 2] * wa + n[b + 2] * wb + n[c + 2] * wc;
      const l = Math.hypot(dx, dy, dz);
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
      // in the full build: this piece's own surface on the ray, and the layers that were under it there
      let own = lo;
      was.length = 0;
      full.cast(x, y, z, dx, dy, dz, lo + most, -1, (piece, d, behind) => {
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
