import type { FleshMesh } from './flesh';

/**
 * What edges are taken out of: a skin, or a wing. `dug`: what is dug into it, by number. `col`: painted colours, a step from
 * black to white of which counts as `shade`; it is then one surface wherever its points lie on each other, for a wing is laid of
 * patches as a window is of coloured panes, each with points of its own. What costs less than `flat` goes in any case.
 */
export interface Surface { pos: ArrayLike<number>; nor: ArrayLike<number>; si: ArrayLike<number>; sw: ArrayLike<number>; idx: ArrayLike<number>; dug?: ArrayLike<number>; col?: ArrayLike<number> | null; shade?: number; flat?: number }

/**
 * A skin with fewer triangles: edges are taken out of it, cheapest first, until so many are left. It is done to the skin
 * while that is one closed surface, before its coat is laid out flat, so there is no seam to be careful of. One end of an
 * edge goes over to the other, which stays as it is: where it lies, how it faces and which bones it hangs on.
 *
 * An edge costs how far off the surface comes to lie (the mean over the faces that have gone into that point, so a thin
 * leg is as dear as a broad flank) and how much else the point would hang on, as a length. The rim of what is dug into the body
 * (a mouth, a nostril, the socket of an eye) stays a rim: along it an edge may go, across it none does.
 */
export function thinSkin(m: FleshMesh, triangles: number): FleshMesh {
  if (m.idx.length / 3 <= triangles) return m;
  const nv = m.pos.length / 3, idx = thinSurface(m, triangles), to = new Int32Array(nv).fill(-1), keep: number[] = [];
  for (const v of idx) if (to[v] < 0) (to[v] = -2), keep.push(v);
  keep.sort((a, b) => a - b).forEach((v, i) => (to[v] = i));
  const take = <T extends Float32Array | Uint16Array | Uint8Array>(a: T, per: number): T => { const r = new (a.constructor as new (n: number) => T)(keep.length * per); keep.forEach((v, i) => { for (let k = 0; k < per; k++) r[i * per + k] = a[v * per + k]; }); return r; };
  return { pos: take(m.pos, 3), nor: take(m.nor, 3), idx: Uint32Array.from(idx, (v) => to[v]), si: take(m.si, 4), sw: take(m.sw, 4), form: take(m.form, 1), dug: take(m.dug, 1), cuts: m.cuts, last: m.last, from: Uint32Array.from(keep) };
}
/**
 * The triangles that are left of a surface, in the order they were in and between the points it had. It may end somewhere, as
 * a wing does: its outline costs what it goes off its line, and keeps to itself. Where a corner goes to a place with
 * several points it takes the one that is nearest in colour, so the line between two colours costs as much as they differ.
 */
export function thinSurface(m: Surface, triangles: number): Uint32Array {
  const nv = m.pos.length / 3, nt = m.idx.length / 3, P = m.pos, idx = Int32Array.from(m.idx), gone = new Uint8Array(nt), dug = m.dug, col = m.col, own = col ? Int32Array.from(m.idx) : idx, twins: number[][] = [];
  let left = nt;
  if (col) {
    const one = joined(P, idx);
    for (let k = 0; k < idx.length; k++) { const v = idx[k], all = (twins[one[v]] ??= []); if (!all.includes(v)) all.push(v); idx[k] = one[v]; }
    for (let t = 0; t < nt; t++) if (idx[t * 3] === idx[t * 3 + 1] || idx[t * 3 + 1] === idx[t * 3 + 2] || idx[t * 3] === idx[t * 3 + 2]) (gone[t] = 1), left--;
  }
  // (as the eye has it: the root of how much light there is)
  const seenAs = col && Float32Array.from(col, (c) => Math.sqrt(Math.max(0, c)));
  const differ = (a: number, b: number) => Math.max(Math.abs(seenAs![a * 3] - seenAs![b * 3]), Math.abs(seenAs![a * 3 + 1] - seenAs![b * 3 + 1]), Math.abs(seenAs![a * 3 + 2] - seenAs![b * 3 + 2]));
  /** Of the points where `v` is, the one most like `a`. */
  const like = (a: number, v: number): number => { let best = v, least = Infinity; for (const o of twins[v]) { const d = differ(a, o); if (d < least) (least = d), (best = o); } return best; };
  // the faces round each vertex
  const round: number[][] = Array.from({ length: nv }, () => []);
  for (let t = 0; t < nt; t++) if (!gone[t]) for (let k = 0; k < 3; k++) round[idx[t * 3 + k]].push(t);
  // a quadric a vertex: ten numbers, and how much surface is in them
  const Q = new Float64Array(nv * 11), n = [0, 0, 0];
  const facing = (a: number, b: number, c: number): number => {
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z) || 1e-30;
    (n[0] = x / l), (n[1] = y / l), (n[2] = z / l);
    return l / 2;
  };
  for (let t = 0; t < nt; t++) {
    if (gone[t]) continue;
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2], area = facing(a, b, c), [x, y, z] = n, d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]);
    const q = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d, 1];
    for (const v of [a, b, c]) for (let k = 0; k < 11; k++) Q[v * 11 + k] += q[k] * area;
  }
  // (where it ends: a high wall stands on each edge that has one face; and a lower one where two colours meet, so that the line between them stays where it is)
  const end = new Uint8Array(nv);
  for (let t = 0; t < nt; t++) if (!gone[t]) for (let k = 0; k < 3; k++) {
    const a = idx[t * 3 + k], b = idx[t * 3 + ((k + 1) % 3)];
    let high = OUTLINE, open = true;
    for (const o of round[a]) for (let i = 0; i < 3; i++) if (o !== t && idx[o * 3 + i] === b) {
      open = false;
      high = col ? differ(own[o * 3 + i], own[t * 3 + ((k + 1) % 3)]) : 0;
    }
    if (!high) continue;
    facing(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]);
    const ex = P[b * 3] - P[a * 3], ey = P[b * 3 + 1] - P[a * 3 + 1], ez = P[b * 3 + 2] - P[a * 3 + 2], l = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1e-30;
    const x = (ey * n[2] - ez * n[1]) / l, y = (ez * n[0] - ex * n[2]) / l, z = (ex * n[1] - ey * n[0]) / l, d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]);
    const q = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d, 1];
    for (const v of [a, b]) { if (open) end[v] = 1; for (let e = 0; e < 11; e++) Q[v * 11 + e] += q[e] * l * l * high; }
  }
  // (a point on a rim is one with something else than itself dug at a neighbour)
  const rim = new Uint8Array(nv);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const a = idx[t * 3 + k], b = idx[t * 3 + ((k + 1) % 3)]; if (dug && dug[a] !== dug[b]) rim[a] = rim[b] = 1; }
  let wide = 0;
  for (let v = 0; v < nv; v++) wide = Math.max(wide, Math.abs(P[v * 3 + 1]), Math.abs(P[v * 3 + 2]));
  const LEVER = 0.02 * wide, LONG = 0.0004;
  /** What it costs to have `u` go over to `v`. */
  const cost = (u: number, v: number): number => {
    if ((dug && dug[u] !== dug[v]) || (rim[u] && !rim[v]) || (end[u] && !end[v])) return Infinity;
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], a = u * 11, b = v * 11, q = (k: number) => Q[a + k] + Q[b + k];
    const off = q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9);
    let other = 0;
    for (let i = 0; i < 4; i++) {
      const w = m.sw[u * 4 + i], s = m.si[u * 4 + i], z1 = m.sw[v * 4 + i], s1 = m.si[v * 4 + i];
      let has = 0, had = 0;
      for (let k = 0; k < 4; k++) { if (m.si[v * 4 + k] === s) has += m.sw[v * 4 + k]; if (m.si[u * 4 + k] === s1) had += m.sw[u * 4 + k]; }
      if (w > 0) other += Math.abs(w - has);
      if (z1 > 0 && !had) other += z1;
    }
    const dx = x - P[u * 3], dy = y - P[u * 3 + 1], dz = z - P[u * 3 + 2], hang = other * LEVER;
    let tint = 0;
    if (col) for (const a of twins[u]) tint = Math.max(tint, (m.shade ?? 0) * differ(a, like(a, v)));
    return Math.max(0, off) / (q(10) || 1) + hang * hang + tint * tint + LONG * (dx * dx + dy * dy + dz * dz);
  };
  // the edges by what they cost, in a heap; one that has changed since is passed over
  const at = new Uint32Array(nv), cs: number[] = [], us: number[] = [], vs: number[] = [], stamps: number[] = [];
  const less = (i: number, j: number) => cs[i] < cs[j] || (cs[i] === cs[j] && (us[i] < us[j] || (us[i] === us[j] && vs[i] < vs[j])));
  const heap: number[] = [];
  const up = (i: number) => { const e = heap[i]; for (; i > 0; ) { const p = (i - 1) >> 1; if (!less(e, heap[p])) break; (heap[i] = heap[p]), (i = p); } heap[i] = e; };
  const down = (i: number) => { const e = heap[i], N = heap.length; for (;;) { let c = 2 * i + 1; if (c >= N) break; if (c + 1 < N && less(heap[c + 1], heap[c])) c++; if (!less(heap[c], e)) break; (heap[i] = heap[c]), (i = c); } heap[i] = e; };
  const offer = (u: number, v: number) => { const c = cost(u, v); if (c === Infinity) return; heap.push(cs.push(c) - 1), us.push(u), vs.push(v), stamps.push(at[u] + at[v]), up(heap.length - 1); };
  const near = (v: number, mark: number): number[] => { const out: number[] = []; for (const t of round[v]) for (let k = 0; k < 3; k++) { const o = idx[t * 3 + k]; if (o !== v && seen[o] !== mark) (seen[o] = mark), out.push(o); } return out; };
  const seen = new Int32Array(nv).fill(-1);
  let mark = 0;
  for (let v = 0; v < nv; v++) for (const o of near(v, mark++)) offer(v, o);
  const flat = (m.flat ?? 0) * (m.flat ?? 0);
  // (one that may not go yet may once others have gone: they are tried again for as long as that helps)
  let later: number[] = [], before = left;
  for (;;) {
    if (!heap.length) {
      if (left <= triangles || left === before) break;
      before = left;
      for (const e of later) if (at[us[e]] !== 0xffffffff && at[vs[e]] !== 0xffffffff && stamps[e] === at[us[e]] + at[vs[e]]) heap.push(e), up(heap.length - 1);
      later = [];
      if (!heap.length) break;
    }
    if (left <= triangles && cs[heap[0]] >= flat) break;
    const e = heap[0], last = heap.pop()!;
    if (heap.length) (heap[0] = last), down(0);
    const u = us[e], v = vs[e];
    if (at[u] === 0xffffffff || at[v] === 0xffffffff || stamps[e] !== at[u] + at[v]) continue;
    // two faces lie along an edge (one, where the surface ends), and their far corners are all that its ends have in common: else a neck closes
    const mine = near(u, mark++), hers = new Set(near(v, mark++));
    let common = 0;
    for (const o of mine) if (hers.has(o)) common++;
    let along = 0;
    for (const t of round[u]) if (idx[t * 3] === v || idx[t * 3 + 1] === v || idx[t * 3 + 2] === v) along++;
    if (common !== along || along !== (end[u] ? 1 : 2) || !hers.has(u)) { later.push(e); continue; }
    // and no face turns over, or comes to be a sliver that was none (which way a sliver faces says nothing: its point does)
    let bad = false;
    for (const t of round[u]) {
      const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
      if (a === v || b === v || c === v) continue;
      const was = facing(a, b, c) / Math.max(far(P, a, b), far(P, b, c), far(P, c, a)), thin = was < 0.01, x = thin ? m.nor[u * 3] : n[0], y = thin ? m.nor[u * 3 + 1] : n[1], z = thin ? m.nor[u * 3 + 2] : n[2], area = facing(a === u ? v : a, b === u ? v : b, c === u ? v : c);
      const A = a === u ? v : a, B = b === u ? v : b, C = c === u ? v : c, l = Math.max(far(P, A, B), far(P, B, C), far(P, C, A));
      if (x * n[0] + y * n[1] + z * n[2] < 0.3 || (area < 0.03 * l && area <= was * l)) { bad = true; break; }
    }
    if (bad) { later.push(e); continue; }
    for (const t of round[u]) {
      const o = t * 3;
      if (idx[o] === v || idx[o + 1] === v || idx[o + 2] === v) {
        (gone[t] = 1), left--;
        for (let k = 0; k < 3; k++) if (idx[o + k] !== u) round[idx[o + k]].splice(round[idx[o + k]].indexOf(t), 1);
      } else {
        for (let k = 0; k < 3; k++) if (idx[o + k] === u) { idx[o + k] = v; if (col) own[o + k] = like(own[o + k], v); }
        round[v].push(t);
      }
    }
    round[u] = [];
    for (let k = 0; k < 11; k++) Q[v * 11 + k] += Q[u * 11 + k];
    at[u] = 0xffffffff;
    at[v]++;
    for (const o of near(v, mark++)) offer(v, o), offer(o, v);
  }
  // what is left, in the order it was in
  const out: number[] = [];
  for (let t = 0; t < nt; t++) if (!gone[t]) out.push(own[t * 3], own[t * 3 + 1], own[t * 3 + 2]);
  return Uint32Array.from(out);
}
/** For each point that a list of triangles uses, the first of them that lies where it does, to a hundredth of a millimetre. */
export function joined(P: ArrayLike<number>, idx: ArrayLike<number>): Int32Array {
  const one = new Int32Array(P.length / 3).fill(-1), first = new Map<string, number>(), near = (x: number) => Math.round(x * 1e5);
  for (let k = 0; k < idx.length; k++) {
    const v = idx[k];
    if (one[v] >= 0) continue;
    const key = `${near(P[v * 3])} ${near(P[v * 3 + 1])} ${near(P[v * 3 + 2])}`;
    if (!first.has(key)) first.set(key, v);
    one[v] = first.get(key)!;
  }
  return one;
}
/** How much more it counts that an outline goes off its line than that a surface does. */
const OUTLINE = 6;
/** The square of how far it is from one point to another. */
const far = (P: ArrayLike<number>, a: number, b: number): number => { const x = P[a * 3] - P[b * 3], y = P[a * 3 + 1] - P[b * 3 + 1], z = P[a * 3 + 2] - P[b * 3 + 2]; return x * x + y * y + z * z; };
