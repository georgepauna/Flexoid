import { Vector3 } from 'three';
import { BONE_COUNT } from '../core/bones';
import { HAIRS, type Sink } from '../core/builder';
import { clamp, lerp, smoothstep as ss } from '../core/math';
import type { Ctx } from '../parts/types';
import type { FaceOptions } from './body';
import type { HeadGrid } from './head';

/** A number out of a hat that is always the same for the same place. */
const chance = (n: number): number => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};
const _a = new Vector3(), _b = new Vector3(), _t = new Vector3(), _s = new Vector3();

/** One hair: a ribbon a hair wide along `C`, lying with its face to `up`, that runs out to nothing. `roots`: the place on the face it grows from, for each vertex. */
export function whisker(sink: Sink, C: Vector3[], up: Vector3, wide: number, skin: Float32Array, root: number, roots: number[] | null, tone: number): void {
  const n = C.length, first = sink.count;
  for (let i = 0; i < n; i++) {
    _t.copy(C[Math.min(i + 1, n - 1)]).sub(C[Math.max(i - 1, 0)]).normalize();
    _s.crossVectors(_t, up).normalize();
    const w = wide * Math.pow(1 - (i / (n - 1)) ** 2, 0.7) + wide * 0.08;
    for (const side of [-1, 1]) {
      sink.vertex(_a.copy(C[i]).addScaledVector(_s, side * w), _b.copy(up).addScaledVector(_s, 0.5 * side).normalize(), side * 0.5 + 0.5, i / (n - 1), skin as never);
      sink.tones[sink.count - 1] = tone * lerp(0.8, 1.15, i / (n - 1));
      roots?.push(root);
    }
    if (i) {
      const v = first + i * 2;
      sink.idx.push(v - 2, v - 1, v, v - 1, v + 1, v);
    }
  }
}

/**
 * Brows and lashes hair by hair, on the finished face: for a character in a realistic style, whose paint leaves them
 * out. Each vertex is noted with the place of the face it grows from (`HeadGrid.hairs`), and goes where that goes.
 */
export function faceHairs(c: Ctx, g: HeadGrid, face: FaceOptions): void {
  const { P, X, Y, cols, row, ang } = g, U = g.U, hd = c.rigid('Head') as unknown as Float32Array;
  const { xc, ye, w } = g.eye, soft = g.soft;
  g.hairs = { brow: [], lash: [] };
  const p = (v: number, out: Vector3) => out.fromArray(P, v * 3);
  // the place on the face at a height over the chin and so far from the middle: the four points of the grid round it
  const place = (x: number, y: number, at: Vector3, n: Vector3): number => {
    let j = 1;
    while (j < cols - 2 && !(Math.abs(ang[j]) < 88 && X[row.brow * cols + j + 1] > x)) j++;
    let i = row.lidU;
    while (i < row.top && Y[(i + 1) * cols + j] < y) i++;
    const v = i * cols + j, fj = clamp((x - X[v]) / Math.max(1e-6, X[v + 1] - X[v]), 0, 1), fi = clamp((y - Y[v]) / Math.max(1e-6, Y[v + cols] - Y[v]), 0, 1);
    const A = p(v, new Vector3()), B = p(v + 1, new Vector3()), C = p(v + cols, new Vector3()), D = p(v + cols + 1, new Vector3());
    n.crossVectors(_a.subVectors(B, A), _b.subVectors(C, A)).normalize();
    at.copy(A.lerp(B, fj)).lerp(C.lerp(D, fj), fi);
    return fj > 0.5 ? v + 1 : v;
  };
  const at = new Vector3(), n = new Vector3();

  if (face.brows !== 'none') {
    const sink = c.m('brow'), thick = (face.brows === 'thick' ? 1.35 : face.brows === 'thin' ? 0.5 : 0.95) * (1 - 0.22 * soft);
    const lift = (face.brows === 'thin' ? 0.0022 : 0) + 0.0012 * soft + g.eye.browUp, tilt = face.brows === 'angry' ? -1 : face.brows === 'worried' ? 1 : 0;
    const many = Math.round((face.brows === 'thin' ? 340 : 600) * lerp(1, 0.8, soft));
    for (const side of [1, -1])
      for (let k = 0; k < many; k++) {
        const r = (q: number) => chance(k * 5.137 + q * 1.7 + (side > 0 ? 0 : 900));
        // (thin at its inner end, full a quarter of the way out, a line at the temple)
        const t = Math.pow(r(1), 0.92), v = 2 * r(2) - 1, dense = lerp(0.45, 1, ss(0, 0.2, t)) * lerp(1, 0.25, ss(0.55, 1, t));
        if (r(3) > dense) continue;
        const arch = ye + 0.0196 + lift + (0.0046 + 0.0014 * soft) * Math.sin(Math.PI * Math.pow(t, 1.25)) * (1 - 0.35 * t) - 0.0034 * t * t - 0.003 * ss(0.55, 1, t) * t + tilt * 0.0042 * (0.45 - t);
        const half = lerp(0.0052, 0.0011, Math.pow(t, 1.25)) * lerp(0.75, 1, ss(0, 0.2, t)) * thick;
        const x = 0.0098 + 0.0395 * t + 0.0012 * (r(4) - 0.5), y = arch + v * half;
        const root = place(side * x, y, at, n);
        // they stand up at the nose, lie outward along the brow, and the upper ones comb down over the lower
        const turn = lerp(1.25, 0.12, ss(0, 0.32, t)) - 0.42 * v * ss(0.1, 0.5, t) + 0.35 * (r(5) - 0.5), long = lerp(0.0062, 0.0078, Math.sin(Math.PI * t)) * lerp(0.7, 1.1, r(6)) * lerp(1, 0.72, ss(0.7, 1, t));
        const C: Vector3[] = [];
        for (let i = 0; i < 5; i++) {
          const f = i / 4, a = turn - 0.5 * f * Math.sign(turn) * Math.min(1, Math.abs(turn)), q = at.clone(), m = n.clone();
          if (i) place(side * (x + Math.cos(a) * long * f), y + Math.sin(a) * long * f, q, m);
          C.push(q.addScaledVector(m, (0.00005 + 0.0011 * f * (1 - 0.55 * f) * (0.6 + 0.7 * r(7))) * U));
        }
        whisker(sink, C, n.clone(), 0.000052 * U * lerp(0.7, 1.3, r(8)), hd, root, g.hairs.brow, 0.95 + 0.7 * r(9));
      }
  }

  const sink = c.m('lash'), full = face.lashes === 'full' ? 1 : 0;
  // the columns between the corners of an eye, by the way across it
  for (const side of [1, -1]) {
    const mine = Array.from({ length: cols }, (_, j) => j).filter((j) => ang[j] * side > 0 && Math.abs(ang[j]) < 88).map((j) => ({ j, s: (Math.abs(X[row.lidU * cols + j]) - xc) / w })).sort((a, b) => a.s - b.s);
    for (const upper of [true, false]) {
      const many = upper ? 95 + 45 * full : 52, r0 = upper ? row.lidU : row.lidL;
      for (let k = 0; k < many; k++) {
        const r = (q: number) => chance(k * 7.31 + q + (side > 0 ? 40 : 1300) + (upper ? 0 : 500)), s = lerp(upper ? -0.86 : -0.7, 0.985, (k + r(1)) / many);
        let i = 0;
        while (i < mine.length - 2 && mine[i + 1].s < s) i++;
        const a = mine[i], b = mine[i + 1], f = clamp((s - a.s) / Math.max(1e-6, b.s - a.s), 0, 1), root = r0 * cols + (f > 0.5 ? b.j : a.j);
        at.copy(p(r0 * cols + a.j, new Vector3())).lerp(p(r0 * cols + b.j, new Vector3()), f);
        // (they grow in two or three rows, in little bunches, and fan out to the sides)
        at.y += (upper ? -1 : 1) * 0.00035 * r(2) * U;
        at.z += 0.0002 * U;
        const bunch = 0.16 * Math.sin(k * 1.9), fan = (0.12 + 0.5 * s + bunch + 0.16 * (r(3) - 0.5)) * side;
        const long = (upper ? (0.0066 + 0.0022 * ss(-0.8, 0.6, s) + 0.0016 * full) : 0.0036 + 0.0012 * ss(-0.5, 0.7, s)) * lerp(0.72, 1.08, r(4)) * U;
        const C: Vector3[] = [];
        for (let q = 0; q < 6; q++) {
          const v = q / 5, curl = upper ? -0.42 * v + 0.72 * v * v : -0.62 * v + 0.2 * v * v;
          C.push(new Vector3(at.x + fan * long * v, at.y + curl * long, at.z + long * (upper ? 1.02 * v - 0.24 * v * v : 0.72 * v)));
        }
        whisker(sink, C, _t.set(0.2 * side, upper ? 0.8 : -0.6, 0.6).normalize().clone(), 0.000072 * U * (upper ? 1.1 : 0.72) * lerp(0.8, 1.15, r(5)), hd, root, g.hairs.lash, 0.9);
      }
    }
  }
}

/**
 * A beard that is hairs: what is drawn of it as a solid goes in under them and dark, and they grow out of that, down and
 * out over the jaw, to the sides on the upper lip.
 */
export function beardHairs(c: Ctx, sink: Sink): void {
  const { hs, chinY, hh } = c.d, { pos, nor, idx, uv } = sink, solid: number[] = [], sum: number[] = [], many = sink.count;
  let all = 0;
  const A = new Vector3(), B = new Vector3(), C = new Vector3(), at = new Vector3(), n = new Vector3(), way = new Vector3(), side = new Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    if (uv[idx[t] * 2] >= HAIRS - 4) continue;
    A.fromArray(pos, idx[t] * 3), B.fromArray(pos, idx[t + 1] * 3), C.fromArray(pos, idx[t + 2] * 3);
    all += B.sub(A).cross(C.sub(A)).length() / 2;
    solid.push(t), sum.push(all);
  }
  if (!solid.length) return;
  const sk = new Float32Array(BONE_COUNT);
  const total = Math.min(8000, Math.round(all / (0.0011 * 0.0011 * hs * hs * 1.1)));
  for (let k = 0, i = 0; k < total; k++) {
    const r = (q: number) => chance(k * 3.717 + q * 1.31 + 5), goal = ((k + r(0)) / total) * all;
    while (i < sum.length - 1 && sum[i] < goal) i++;
    const t = solid[i], u = Math.sqrt(r(1)), v = r(2), a = 1 - u, b = u * (1 - v), e = u * v, [ia, ib, ic] = [idx[t], idx[t + 1], idx[t + 2]];
    for (const [out, from] of [[at, pos], [n, nor]] as const) out.set(0, 0, 0).addScaledVector(A.fromArray(from, ia * 3), a).addScaledVector(A.fromArray(from, ib * 3), b).addScaledVector(A.fromArray(from, ic * 3), e);
    n.normalize();
    const y = (at.y - chinY) / hh, lip = ss(0.2, 0.235, y) * (1 - ss(0.03, 0.042, Math.abs(at.x) / hs)), hang = 1 - ss(-0.06, 0.02, y);
    // (under the chin and round the back of a hanging one nothing grows inward)
    way.set(Math.sign(at.x) * lerp(0.12 + 0.3 * r(3), 1, lip) + 0.3 * (r(4) - 0.5), -lerp(1, 0.42 + 0.3 * r(5), lip), lerp(0.18, 0.25, lip) * (1 - hang)).addScaledVector(n, 0.12);
    way.addScaledVector(n, -way.dot(n) * 0.75).addScaledVector(n, 0.2).normalize();
    const long = lerp(lerp(0.012, 0.0095, lip), 0.026, hang) * lerp(0.6, 1.25, r(6)) * hs, curl = 0.22 * (r(7) - 0.5), P: Vector3[] = [];
    side.crossVectors(way, n).normalize();
    at.addScaledVector(n, -0.0022 * hs);
    for (let s = 0; s < 5; s++) {
      const f = s / 4;
      P.push(at.clone().addScaledVector(way, long * f).addScaledVector(side, long * curl * Math.sin(3 * f + 6 * r(8)) * f).addScaledVector(n, long * 0.34 * f * (1 - 0.95 * f)).add(A.set(0, -0.12 * long * f * f, 0)));
    }
    sk.fill(0);
    for (let q = 0; q < 4; q++) sk[sink.si[ia * 4 + q]] += sink.sw[ia * 4 + q];
    whisker(sink, P, n, 0.00012 * hs * lerp(0.7, 1.3, r(9)), sk, 0, null, lerp(0.7, 1.25, r(13)));
  }
  for (const v of new Set(solid.flatMap((t) => [idx[t], idx[t + 1], idx[t + 2]]))) {
    if (v >= many) continue;
    for (let q = 0; q < 3; q++) pos[v * 3 + q] -= nor[v * 3 + q] * 0.0028 * hs;
    sink.tones[v] = 0.8 * (sink.tones[v] ?? 1);
  }
}

/**
 * Brows and the line of the upper lashes in the faceted look: a few flat shards each, that stand a little off the skin.
 * As with `faceHairs`, every corner is noted with the place of the face it grows from, and goes where that goes.
 */
export function faceShards(c: Ctx, g: HeadGrid, face: FaceOptions): void {
  const { P, X, Y, cols, row, ang } = g, U = g.U, hd = c.rigid('Head') as unknown as Float32Array, { xc, ye, w } = g.eye, soft = g.soft;
  const roots = (g.hairs = { brow: [], lash: [] } as { brow: number[]; lash: number[] });
  const at = new Vector3(), n = new Vector3(), q = new Vector3();
  // a corner: the place of the face at a width and a height, so far off the skin
  const corner = (sink: Sink, list: number[], x: number, y: number, off: number): number => {
    let j = 1;
    while (j < cols - 2 && !(Math.abs(ang[j]) < 88 && X[row.brow * cols + j + 1] > x)) j++;
    let i = row.lidU;
    while (i < row.top && Y[(i + 1) * cols + j] < y) i++;
    const v = i * cols + j, fj = clamp((x - X[v]) / Math.max(1e-6, X[v + 1] - X[v]), 0, 1), fi = clamp((y - Y[v]) / Math.max(1e-6, Y[v + cols] - Y[v]), 0, 1);
    n.set(0, 0, 0);
    at.set(0, 0, 0);
    for (const [k, f] of [[v, (1 - fj) * (1 - fi)], [v + 1, fj * (1 - fi)], [v + cols, (1 - fj) * fi], [v + cols + 1, fj * fi]]) at.addScaledVector(q.fromArray(P, k * 3), f);
    n.crossVectors(_a.fromArray(P, (v + 1) * 3).sub(q.fromArray(P, v * 3)), _b.fromArray(P, (v + cols) * 3).sub(q)).normalize();
    list.push(fj > 0.5 ? v + 1 : v);
    return sink.vertex(at.addScaledVector(n, off * U), n, 0, 0, hd as never);
  };
  /** A strip of quads between two rows of corners, facing out on either side of the face. */
  const strip = (sink: Sink, lo: number[], hi: number[], side: number) => {
    for (let k = 0; k + 1 < lo.length; k++) {
      const [a, b, d, e] = [lo[k], lo[k + 1], hi[k], hi[k + 1]], t = k & 1 ? [a, b, d, b, e, d] : [a, b, e, a, e, d];
      for (let m = 0; m < 6; m += 3) sink.idx.push(t[m], side > 0 ? t[m + 1] : t[m + 2], side > 0 ? t[m + 2] : t[m + 1]);
    }
  };
  if (face.brows !== 'none') {
    const sink = c.m('brow'), thick = (face.brows === 'thick' ? 1.45 : face.brows === 'thin' ? 0.62 : 1) * (1 - 0.2 * soft);
    const lift = (face.brows === 'thin' ? 0.0022 : 0) + 0.0012 * soft + g.eye.browUp, tilt = face.brows === 'angry' ? -1 : face.brows === 'worried' ? 1 : 0;
    for (const side of [1, -1]) {
      const lo: number[] = [], hi: number[] = [];
      for (const [t, wide] of [[0, 0.62], [0.16, 1], [0.42, 0.98], [0.66, 0.78], [0.86, 0.46], [1, 0.1]]) {
        const x = side * (0.0094 + 0.0405 * t), y = ye + 0.0192 + lift + (0.0048 + 0.0014 * soft) * Math.sin(Math.PI * Math.pow(t, 1.25)) * (1 - 0.35 * t) - 0.0038 * t * t - 0.0032 * ss(0.55, 1, t) * t + tilt * 0.0042 * (0.45 - t);
        lo.push(corner(sink, roots.brow, x, y - 0.0042 * wide * thick, 0.0006));
        hi.push(corner(sink, roots.brow, x, y + 0.0034 * wide * thick, 0.0012));
      }
      strip(sink, lo, hi, side);
    }
  }
  // the upper lashes: along the edge of the lid, from near the inner corner to a little past the outer one
  const sink = c.m('lash'), full = face.lashes === 'full' ? 1.5 : 1;
  for (const side of [1, -1]) {
    const lo: number[] = [], hi: number[] = [];
    const mine = Array.from({ length: cols }, (_, j) => j).filter((j) => ang[j] * side > 0 && Math.abs(ang[j]) < 88).map((j) => ({ j, s: (Math.abs(X[row.lidU * cols + j]) - xc) / w })).sort((k, m) => k.s - m.s);
    for (const [s, high] of [[-0.9, 0.15], [-0.5, 0.7], [-0.05, 1], [0.42, 1.1], [0.8, 1.1], [0.99, 0.75], [1.2, 0.12]]) {
      const on = Math.min(s, 0.99);
      let i = 0;
      while (i < mine.length - 2 && mine[i + 1].s < on) i++;
      const m = mine[i], k = mine[i + 1], f = clamp((on - m.s) / Math.max(1e-6, k.s - m.s), 0, 1), root = row.lidU * cols + (f > 0.5 ? k.j : m.j);
      const put = (up: number): Vector3 => at.fromArray(P, ((row.lidU + up) * cols + m.j) * 3).lerp(q.fromArray(P, ((row.lidU + up) * cols + k.j) * 3), f);
      n.copy(put(3)).sub(_a.copy(put(0))).setLength(0.0019 * high * full * U);
      _a.x += side * (s - on) * w * U, (_a.y += 0.35 * (s - on) * w * U), (_a.z += 0.0007 * U);
      _b.set(0.2 * side, 0.1, 1).normalize();
      lo.push(sink.vertex(at.copy(_a), _b, 0, 0, hd as never)), hi.push(sink.vertex(at.copy(_a).add(n), _b, 0, 0, hd as never));
      roots.lash.push(root, root);
    }
    strip(sink, lo, hi, side);
  }
}
