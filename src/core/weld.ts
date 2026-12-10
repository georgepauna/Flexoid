import { Vector3 } from 'three';
import { Sink } from './builder';
import { solid } from './solid';
import { makeRing, Tube } from './tube';

/**
 * Whether a point is inside a limb as it is drawn: its tube, with the `warp` that shapes it, and `more` to spare (a
 * point that close outside counts as in).
 */
export function within(tube: Tube, warp: ((p: Vector3, k: number, theta: number, t: number) => void) | undefined, more: number): (p: Vector3) => boolean {
  const f = solid(tube), c0 = tube.ring(0, makeRing()).c.clone(), c = new Vector3(), d = new Vector3(), q = new Vector3();
  return (p) => {
    const s = tube.s0 + (p.x - c0.x) * tube.axis.x + (p.y - c0.y) * tube.axis.y + (p.z - c0.z) * tube.axis.z;
    if (s <= tube.s0 || s >= tube.s1) return false;
    const off = f(p);
    if (!warp || off > 0.03) return off < more;
    // (what the warp does to the tube's own point on the way out to this one)
    const t = (s - tube.s0) / tube.length;
    c.copy(tube.ring(t).c);
    const l = d.copy(p).sub(c).length();
    if (l < 1e-6) return true;
    d.multiplyScalar(1 / l);
    q.copy(p).addScaledVector(d, -off);
    const r = q.distanceTo(c);
    warp(q, 0, Math.atan2(d.dot(tube.v), d.dot(tube.u)), t);
    return off < more + q.sub(c).dot(d) - r;
  };
}

/**
 * One skin of two: the open end of a limb is sewn to the surface it comes out of. What of that surface is under
 * the limb goes, quad by quad (a grid stays a grid with a hole in it), and the hole's rim is joined to the limb's
 * ring by a band of triangles. The band is of the surface: at the ring it has the ring's points a second time, with
 * the surface's own texture run on to them, and the two have one normal, so nothing shows where one ends and the
 * other begins. A build that thins its grids keeps the lines the band hangs on (`Sink.frame`).
 *
 * `ring`: the limb's end, vertex by vertex round it. `from`, `to`: the triangles of the surface it stands on, as a
 * range of `sink.idx`; `under`: whether a point of that surface is inside the limb. Gives back how many indices of
 * the range went: 0, and nothing changed, where the hole is not one plain rim.
 */
export function weld(sink: Sink, ring: number[], from: number, to: number, under: (p: Vector3) => boolean): number {
  const P = sink.pos, I = sink.idx, G = sink.grids, n = ring.length;
  const at = (v: number, out: Vector3) => out.set(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
  const p = new Vector3(), q = new Vector3(), mid = new Vector3();
  for (const v of ring) mid.add(at(v, p));
  mid.divideScalar(n);
  let reach = 0;
  for (const v of ring) reach = Math.max(reach, at(v, p).distanceTo(mid));
  reach = 1.5 * reach + 0.01;
  const state = new Map<number, boolean>();
  const buried = (v: number): boolean => {
    let b = state.get(v);
    if (b === undefined) state.set(v, (b = at(v, p).distanceTo(mid) < reach && under(p)));
    return b;
  };
  const gridOf = (v: number): number => {
    for (let k = 0; k < G.length; k += 3) if (v >= G[k] && v < G[k] + G[k + 1] * G[k + 2]) return k;
    return -1;
  };
  // the quad of a grid that a triangle is half of, as one number (-1: of no grid)
  const cell = (t: number): number => {
    const k = gridOf(I[t]);
    if (k < 0) return -1;
    const C = G[k + 2], a = I[t] - G[k], b = I[t + 1] - G[k], c = I[t + 2] - G[k], N = G[k + 1] * C;
    if (b < 0 || b >= N || c < 0 || c >= N) return -1;
    return (k / 3) * 2 ** 32 + Math.min(Math.floor(a / C), Math.floor(b / C), Math.floor(c / C)) * 65536 + Math.min(a % C, b % C, c % C);
  };
  const near: number[] = [], far = (reach + 0.03) ** 2;
  for (let t = from; t < to; t += 3) for (let k = 0; k < 3; k++) if (at(I[t + k], p).distanceToSquared(mid) < far) { near.push(t); break; }
  const cells = new Set<number>();
  let gone = new Set<number>();
  for (const t of near)
    if (buried(I[t]) || buried(I[t + 1]) || buried(I[t + 2])) {
      gone.add(t);
      const k = cell(t);
      if (k >= 0) cells.add(k);
    }
  for (const t of near) if (!gone.has(t) && cells.has(cell(t))) gone.add(t);
  if (!gone.size) return 0;

  // points that lie on each other are one (a seam is drawn twice), and of what goes, only the piece that hangs together
  const ids = new Map<string, number>(), ones = new Map<number, number>();
  const one = (v: number): number => {
    let c = ones.get(v);
    if (c !== undefined) return c;
    const k = `${P[v * 3]},${P[v * 3 + 1]},${P[v * 3 + 2]}`;
    if ((c = ids.get(k)) === undefined) ids.set(k, (c = v));
    ones.set(v, c);
    return c;
  };
  const sets = () => {
    const up = new Map<number, number>();
    const find = (a: number): number => {
      let r = a;
      for (let b: number | undefined; (b = up.get(r)) !== undefined; ) r = b;
      for (let b: number | undefined; (b = up.get(a)) !== undefined && b !== r; a = b) up.set(a, r);
      return r;
    };
    return { find, join: (a: number, b: number) => ((a = find(a)), (b = find(b)), a !== b && up.set(a, b)) };
  };
  const piece = sets(), side = sets();
  for (const t of gone) for (let k = 1; k < 3; k++) piece.join(one(I[t]), one(I[t + k])), side.join(I[t], I[t + k]);
  const sizes = new Map<number, number>();
  for (const t of gone) sizes.set(piece.find(one(I[t])), (sizes.get(piece.find(one(I[t]))) ?? 0) + 1);
  const main = [...sizes].sort((a, b) => b[1] - a[1])[0][0];
  gone = new Set([...gone].filter((t) => piece.find(one(I[t])) === main));

  // the rim of the hole: the edges that only one of the triangles gone has, each the way that triangle goes round
  const E = 2 ** 26, edges = new Map<number, [number, number, number]>();
  for (const t of gone) for (let k = 0; k < 3; k++) edges.set(one(I[t + k]) * E + one(I[t + ((k + 1) % 3)]), [I[t + k], I[t + ((k + 1) % 3)], t]);
  const next = new Map<number, [number, number, number]>();
  for (const [k, e] of edges) {
    const a = Math.floor(k / E), b = k % E;
    if (edges.has(b * E + a)) continue;
    if (next.has(a)) return 0;
    next.set(a, e);
  }
  const loop: [number, number, number][] = [];
  const first = next.keys().next().value!;
  for (let a = first; ; ) {
    const e = next.get(a);
    if (!e || loop.length >= next.size) return 0;
    loop.push(e);
    if ((a = one(e[1])) === first) break;
  }
  const m = loop.length;
  if (m !== next.size || m < 3) return 0;

  // the ring the way round that the rim goes
  const newell = (vs: number[], out: Vector3): Vector3 => {
    out.set(0, 0, 0);
    vs.forEach((v, k) => {
      at(v, p), at(vs[(k + 1) % vs.length], q);
      out.x += (p.y - q.y) * (p.z + q.z);
      out.y += (p.z - q.z) * (p.x + q.x);
      out.z += (p.x - q.x) * (p.y + q.y);
    });
    return out;
  };
  const R = newell(loop.map((e) => e[0]), new Vector3()).dot(newell(ring, new Vector3())) < 0 ? ring.slice().reverse() : ring;

  // what the surface is at a point of the ring, read off the triangle gone that is nearest it: its texture run on
  // to there (`uv`), and its normal
  const tris = [...gone], e1 = new Vector3(), e2 = new Vector3(), w = [0, 0, 0];
  const read = (v: number, of: number | null, uv: number[] | null, nor: Vector3 | null): void => {
    let best = -1, least = Infinity;
    at(v, q);
    for (const t of tris) {
      if (of !== null && side.find(I[t]) !== of) continue;
      const d = (P[I[t] * 3] + P[I[t + 1] * 3] + P[I[t + 2] * 3]) / 3 - q.x, e = (P[I[t] * 3 + 1] + P[I[t + 1] * 3 + 1] + P[I[t + 2] * 3 + 1]) / 3 - q.y, f = (P[I[t] * 3 + 2] + P[I[t + 1] * 3 + 2] + P[I[t + 2] * 3 + 2]) / 3 - q.z;
      if (d * d + e * e + f * f < least) (least = d * d + e * e + f * f), (best = t);
    }
    const a = I[best], b = I[best + 1], c = I[best + 2];
    at(b, e1).sub(at(a, p));
    at(c, e2).sub(p);
    q.sub(p);
    const d11 = e1.dot(e1), d12 = e1.dot(e2), d22 = e2.dot(e2), q1 = q.dot(e1), q2 = q.dot(e2), det = d11 * d22 - d12 * d12 || 1;
    w[1] = (d22 * q1 - d12 * q2) / det;
    w[2] = (d11 * q2 - d12 * q1) / det;
    w[0] = 1 - w[1] - w[2];
    if (uv) for (let k = 0; k < 2; k++) uv[k] = w[0] * sink.uv[a * 2 + k] + w[1] * sink.uv[b * 2 + k] + w[2] * sink.uv[c * 2 + k];
    if (nor) {
      nor.set(0, 0, 0);
      [a, b, c].forEach((x, k) => nor.addScaledVector(p.set(sink.nor[x * 3], sink.nor[x * 3 + 1], sink.nor[x * 3 + 2]), Math.max(0, w[k])));
      nor.normalize();
    }
  };
  // one normal at the ring for the limb and for the band: between the limb's own and the surface's
  const N = new Vector3();
  const normals = R.map((v) => {
    read(v, null, null, N);
    N.add(p.set(sink.nor[v * 3], sink.nor[v * 3 + 1], sink.nor[v * 3 + 2])).normalize();
    N.toArray(sink.nor, v * 3);
    return N.clone();
  });
  // a point of the ring as the band has it, on one side of a seam of the surface
  const made = new Map<number, number>(), uv = [0, 0];
  const twin = (k: number, of: number): number => {
    const id = k * E + of;
    let v = made.get(id);
    if (v !== undefined) return v;
    const r = R[k];
    read(r, of, uv, null);
    made.set(id, (v = sink.count));
    sink.pos.push(P[r * 3], P[r * 3 + 1], P[r * 3 + 2]);
    sink.nor.push(normals[k].x, normals[k].y, normals[k].z);
    sink.uv.push(uv[0], uv[1]);
    for (let j = 0; j < 4; j++) sink.si.push(sink.si[r * 4 + j]), sink.sw.push(sink.sw[r * 4 + j]);
    return v;
  };

  // a build that thins its grids keeps the rows and columns the band hangs on
  const held = new Set<number>();
  const hold = (v: number): void => {
    const g = gridOf(v);
    if (g < 0) return;
    const l = v - G[g], C = G[g + 2];
    [Math.floor(l / C), l % C].forEach((line, axis) => {
      const id = (g / 3) * 2 ** 20 + axis * 2 ** 18 + line;
      if (!held.has(id)) held.add(id), sink.frame.push(g / 3, axis, line);
    });
  };
  for (const e of loop) hold(e[0]), hold(e[1]);
  for (const v of R) hold(v);

  // the band: from the place on the rim nearest the ring's first point, a step along whichever of the two keeps it shortest
  const band: number[] = [];
  let i0 = 0, least = Infinity;
  at(R[0], q);
  loop.forEach((e, i) => {
    const d = at(e[0], p).distanceToSquared(q);
    if (d < least) (least = d), (i0 = i);
  });
  for (let i = 0, k = 0; i < m || k < n; ) {
    const e = loop[(i0 + i) % m], of = side.find(e[0]);
    const along = k >= n || (i < m && at(e[1], p).distanceToSquared(at(R[k % n], q)) <= at(e[0], p).distanceToSquared(at(R[(k + 1) % n], q)));
    if (along) band.push(e[0], e[1], twin(k % n, of)), i++;
    else band.push(e[0], twin((k + 1) % n, of), twin(k % n, of)), k++;
  }
  // What went is filled from the end of the range, which so stays one stretch, and the gap that leaves after it
  // by the band and then from the end of the list: nothing is moved but what fills a hole.
  let end = to;
  for (const t of [...gone].sort((a, b) => b - a)) {
    end -= 3;
    if (t !== end) for (let k = 0; k < 3; k++) I[t + k] = I[end + k];
  }
  for (let k = 0; k < band.length; k++) k < to - end ? (I[end + k] = band[k]) : I.push(band[k]);
  for (let w = end + band.length; w < to; w += 3) {
    const last = I.length - 3;
    if (last < to) {
      I.length = w;
      break;
    }
    for (let k = 0; k < 3; k++) I[w + k] = I[last + k];
    I.length = last;
  }
  return gone.size * 3;
}
