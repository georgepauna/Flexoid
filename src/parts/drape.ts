import { Vector3 } from 'three';
import { BONE_COUNT, Skin } from '../core/bones';
import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import { sheet } from '../core/prims';
import type { Ctx } from './types';
import { seamAt, shoulderGrid } from './util';

/**
 * Cloth laid round the neck and over both shoulders, in one piece: a pelt, a shawl, a yoke of plates. A place on it is
 * a direction from the neck (`phi`, as round the trunk: 0 the left shoulder, 90° the front) and how far down the cloth
 * it is from the neck (`s`, metres, along the cloth), so an edge that is `s(phi)` runs over the chest, the arm and the
 * back in one line.
 */
export interface Drape {
  at(phi: number, s: number, extra: number, out: Vector3): Vector3;
  normal(phi: number, s: number, out: Vector3): Vector3;
  skin(p: Vector3): Skin;
}

/**
 * `gap` is how far it stands off the trunk, `arm` off the arms, `from` how far over the shoulder joints it starts (at the
 * neck). It lies on the body as it is (bust, blades and deltoids) and spans the hollows between chest and arm.
 */
export function drape(c: Ctx, gap: number, arm: number, from: number): Drape {
  const d = c.d, torso = c.t.torso, tube = c.t.armL, ss = c.shoulders;
  const Y0 = d.shoulderY - 0.05, NA = 144, NE = 88, E0 = -62 * DEG, E1 = 86 * DEG;
  const map = new Float64Array(NA * NE), n = new Vector3();
  // how far out the cloth is, by direction and elevation from a point between the shoulders
  type P3 = [number, number, number];
  const to = (p: Vector3): P3 => {
    const y = p.y - Y0, h = Math.hypot(p.x, p.z);
    return [(Math.atan2(p.z, p.x) / TAU) * NA, ((Math.atan2(y, h) - E0) / (E1 - E0)) * (NE - 1), Math.hypot(h, y)];
  };
  const tri = (a: P3, b: P3, e: P3) => {
    const wrap = (x: number) => x - NA * Math.round((x - a[0]) / NA), ba = wrap(b[0]), ea = wrap(e[0]);
    const det = (ba - a[0]) * (e[1] - a[1]) - (ea - a[0]) * (b[1] - a[1]), lo = Math.min(a[0], ba, ea), hi = Math.max(a[0], ba, ea);
    if (Math.abs(det) < 1e-9 || hi - lo > NA / 4) return;
    for (let j = Math.max(0, Math.ceil(Math.min(a[1], b[1], e[1]))); j <= Math.min(NE - 1, Math.max(a[1], b[1], e[1])); j++)
      for (let i = Math.ceil(lo); i <= hi; i++) {
        const u = ((i - a[0]) * (e[1] - a[1]) - (ea - a[0]) * (j - a[1])) / det, v = ((ba - a[0]) * (j - a[1]) - (i - a[0]) * (b[1] - a[1])) / det;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        const o = j * NA + (((i % NA) + NA) % NA), q = a[2] + u * (b[2] - a[2]) + v * (e[2] - a[2]);
        if (q > map[o]) map[o] = q;
      }
  };
  const grid = (H: number, W: number, at: (i: number, j: number) => Vector3 | null) => {
    const P: (P3 | null)[] = [];
    for (let i = 0; i <= H; i++) for (let j = 0; j <= W; j++) {
      const p = at(i, j);
      P.push(p && to(p));
    }
    for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) {
      const a = P[i * (W + 1) + j], b = P[i * (W + 1) + j + 1], e = P[(i + 1) * (W + 1) + j], f = P[(i + 1) * (W + 1) + j + 1];
      if (!a || !b || !e || !f) continue;
      tri(a, b, e);
      tri(b, f, e);
    }
  };
  const p = new Vector3(), ta = torso.tOf(d.shoulderY - 0.3), tb = torso.tOf(d.shoulderY + from + 0.03);
  grid(44, 72, (i, j) => (torso.surf(lerp(ta, tb, i / 44), (j / 72) * TAU, p, n), p.addScaledVector(n, gap)));
  const g = shoulderGrid(c), a1 = tube.m('elbow');
  for (const s of [1, -1]) {
    grid(g.H, g.W, (i, j) => {
      const v = i * (g.W + 1) + j;
      if (g.past[v] > 0.002) return null;
      p.copy(g.pos[v]).addScaledVector(g.nor[v], lerp(gap, arm, smoothstep(d.shX - 0.04, d.shX + 0.03, g.pos[v].x)));
      p.x *= s;
      return p;
    });
    grid(26, 28, (i, j) => {
      const t = lerp(tube.tOf(d.shX), a1, i / 26);
      tube.surf(t, (j / 28) * TAU, p, n);
      p.addScaledVector(n, arm);
      p.x *= s;
      return p;
    });
  }
  // it spans what is hollow, and does not follow every muscle
  for (let k = 0; k < 10; k++) {
    const was = map.slice();
    for (let j = 1; j < NE - 1; j++) for (let i = 0; i < NA; i++) {
      const l = was[j * NA + ((i + NA - 1) % NA)], r = was[j * NA + ((i + 1) % NA)], u = was[(j + 1) * NA + i], w = was[(j - 1) * NA + i], o = j * NA + i;
      if (l && r && u && w) map[o] = Math.max(map[o], (l + r + u + w) / 4);
    }
  }
  // each direction as a line down the cloth, by its length
  const DS = 0.004, NS = 100, line = new Float32Array(NA * NS * 3), q = new Vector3();
  for (let i = 0; i < NA; i++) {
    const a = (i / NA) * TAU;
    let on = false, k = 0, run = 0;
    const last = new Vector3();
    for (let j = NE - 1; j >= 0 && k < NS; j--) {
      const r = map[j * NA + i], e = lerp(E0, E1, j / (NE - 1));
      if (!r) continue;
      q.set(r * Math.cos(e) * Math.cos(a), Y0 + r * Math.sin(e), r * Math.cos(e) * Math.sin(a));
      const top = d.shoulderY + from;
      if (!on) {
        if (q.y <= top) {
          if (last.y > top) q.lerpVectors(last, q, (last.y - top) / (last.y - q.y));
          on = true;
          q.toArray(line, (i * NS + k++) * 3);
        }
        last.copy(q);
        continue;
      }
      const len = q.distanceTo(last);
      while (k < NS && run + len >= k * DS) {
        const f = len > 1e-9 ? (k * DS - run) / len : 0;
        for (let x = 0; x < 3; x++) line[(i * NS + k) * 3 + x] = lerp(last.getComponent(x), q.getComponent(x), f);
        k++;
      }
      run += len;
      last.copy(q);
    }
    for (; k < NS; k++) last.toArray(line, (i * NS + k) * 3);
  }
  const raw = (phi: number, s: number, out: Vector3) => {
    const u = ((((phi / TAU) * NA) % NA) + NA) % NA, v = clamp(s / DS, 0, NS - 1.001), i = Math.floor(u), k = Math.floor(v), fu = u - i, fv = v - k;
    out.set(0, 0, 0);
    for (const [a, b, w] of [[i, k, (1 - fu) * (1 - fv)], [i + 1, k, fu * (1 - fv)], [i, k + 1, (1 - fu) * fv], [i + 1, k + 1, fu * fv]]) {
      const o = ((a % NA) * NS + b) * 3;
      out.x += w * line[o], out.y += w * line[o + 1], out.z += w * line[o + 2];
    }
    return out;
  };
  const A = new Vector3(), B = new Vector3(), C = new Vector3(), D = new Vector3(), N = new Vector3();
  const normal = (phi: number, s: number, out: Vector3) => {
    raw(phi + 0.05, s, A).sub(raw(phi - 0.05, s, B));
    raw(phi, s + 0.006, C).sub(raw(phi, Math.max(0, s - 0.006), D));
    return out.crossVectors(A, C).normalize();
  };
  const w = new Float32Array(BONE_COUNT) as Skin, sk = new Float32Array(BONE_COUNT) as Skin;
  return {
    normal,
    at: (phi, s, extra, out) => {
      raw(phi, s, out);
      return extra ? out.addScaledVector(normal(phi, s, N), extra) : out;
    },
    skin: (v) => {
      const x = Math.abs(v.x);
      sk.set(torso.skin(torso.tOf(v.y), w));
      ss.torso(sk, v);
      const k = smoothstep(0, 0.045, x - seamAt(d, Math.atan2(v.y - d.shoulderY, v.z)));
      if (k > 0) {
        c.tube('arm', v.x < 0 ? 'R' : 'L').skin(tube.tOf(x), w);
        ss.arm(w, v);
        for (let i = 0; i < BONE_COUNT; i++) sk[i] = sk[i] * (1 - k) + w[i] * k;
      }
      return sk;
    },
  };
}

/** Where a column of a draped sheet is: closer together over the arms, where a hem turns sharply. */
export const drapePhi = (u: number) => u * TAU - 0.3 * Math.sin(2 * u * TAU);

/** A sheet of it from `s0` to `s1` (by direction), its lower edge turned under by `lip`. `v` in `extra` runs from the neck (0) to the edge (1). */
export function drapeSheet(c: Ctx, channel: string, dr: Drape, s0: (phi: number) => number, s1: (phi: number) => number, extra: (phi: number, v: number) => number, o: { rows?: number; cols?: number; lip?: number } = {}): void {
  const rows = c.n(o.rows ?? 10), cols = c.n(o.cols ?? 64), lip = o.lip ?? 0.006, all = rows + (lip ? 1 : 0), n = new Vector3();
  sheet(c.m(channel), all, cols, (u, v, out) => {
    const phi = drapePhi(u), i = Math.round(v * all), k = Math.min(1, i / rows);
    dr.at(phi, lerp(s0(phi), s1(phi), k), extra(phi, k) - (i > rows ? lip : 0), out);
  }, (p) => dr.skin(p), (p) => n.set(p.x, (p.y - c.d.shoulderY) + 0.12, p.z), true);
}
