import { Vector3 } from 'three';
import { skinForm } from '../body/body';
import { BONE_INDEX, Skin } from '../core/bones';
import { MeshBuilder, sweep } from '../core/builder';
import { clamp, hyp, lerp, smoothstep, TAU } from '../core/math';
import type { Ctx } from './types';
import { skinAt } from './util';

// What hangs round a neck or down a chest hangs: a chain falls from the shoulders under its own weight and touches the
// body only where the body is in its way. So the trunk as it is dressed is kept as a table of how far out it stands
// round an upright axis, and a chain is let fall on that, link by link, until it is still.

const NP = 72, DY = 0.008, NY = 78;
/** How far below the shoulders' height the table starts (it ends on the neck). */
const LOW = 0.5;

/** How far out the trunk stands with what is worn on it: by angle round an upright axis (as `theta`, from the left to the front) and height. */
export class Trunk {
  /** Distance from the axis at each angle of each row; 0 where nothing is. */
  readonly r = new Float32Array(NP * NY);
  constructor(readonly y0: number, readonly z0: number, readonly wide: number) {}

  /** Lay the triangles of a surface over what is there: of two layers the outer one counts. Arms and sleeves are left out. */
  lay(pos: ArrayLike<number>, idx: ArrayLike<number>): this {
    const { r, y0, z0, wide } = this, y1 = y0 + (NY - 1) * DY;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      const ya = pos[a + 1], yb = pos[b + 1], yc = pos[c + 1], lo = Math.min(ya, yb, yc), hi = Math.max(ya, yb, yc);
      if (hi < y0 || lo > y1) continue;
      if (Math.abs(pos[a]) > wide || Math.abs(pos[b]) > wide || Math.abs(pos[c]) > wide) continue;
      const pa = Math.atan2(pos[a + 2] - z0, pos[a]);
      const near = (p: number) => p - TAU * Math.round((p - pa) / TAU);
      const pb = near(Math.atan2(pos[b + 2] - z0, pos[b])), pc = near(Math.atan2(pos[c + 2] - z0, pos[c]));
      const left = Math.min(pa, pb, pc), right = Math.max(pa, pb, pc);
      // (a triangle the axis goes through has no side to be seen from)
      if (right - left > 2) continue;
      const ra = hyp(pos[a], pos[a + 2] - z0), rb = hyp(pos[b], pos[b + 2] - z0), rc = hyp(pos[c], pos[c + 2] - z0);
      const det = (pb - pa) * (yc - ya) - (pc - pa) * (yb - ya);
      if (Math.abs(det) < 1e-12) continue;
      const j0 = Math.max(0, Math.ceil((lo - y0) / DY)), j1 = Math.min(NY - 1, Math.floor((hi - y0) / DY));
      const k0 = Math.ceil((left / TAU) * NP), k1 = Math.floor((right / TAU) * NP);
      for (let j = j0; j <= j1; j++)
        for (let k = k0; k <= k1; k++) {
          const dp = (k / NP) * TAU - pa, dy = y0 + j * DY - ya;
          const u = (dp * (yc - ya) - (pc - pa) * dy) / det, v = ((pb - pa) * dy - dp * (yb - ya)) / det;
          if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
          const o = j * NP + (((k % NP) + NP) % NP), d = ra + u * (rb - ra) + v * (rc - ra);
          if (d > r[o]) r[o] = d;
        }
    }
    return this;
  }

  /** The outer of this and another, each counted the same on both sides of the middle: a chain hangs even over a coat that closes on one side. */
  with(other: Trunk | null): Trunk {
    const out = new Trunk(this.y0, this.z0, this.wide);
    for (let j = 0; j < NY; j++)
      for (let k = 0; k < NP; k++) {
        const m = (NP / 2 - k + NP) % NP;
        out.r[j * NP + k] = Math.max(this.r[j * NP + k], this.r[j * NP + m], other ? other.r[j * NP + k] : 0, other ? other.r[j * NP + m] : 0);
      }
    return out;
  }

  /** How far a point is outside the surface, about, along the surface's own normal, which goes to `n`. */
  off(p: Vector3, n?: Vector3): number {
    const x = p.x, z = p.z - this.z0, q = Math.max(1e-6, hyp(x, z));
    const f = (((Math.atan2(z, x) / TAU) * NP) % NP + NP) % NP, g = clamp((p.y - this.y0) / DY, 0, NY - 1.001);
    const k = Math.floor(f) % NP, j = Math.floor(g), u = f - Math.floor(f), v = g - j, k1 = (k + 1) % NP, r = this.r;
    const a = r[j * NP + k], b = r[j * NP + k1], c = r[(j + 1) * NP + k], d = r[(j + 1) * NP + k1];
    const R = lerp(lerp(a, b, u), lerp(c, d, u), v);
    const ry = lerp(c - a, d - b, u) / DY, rp = (lerp(b - a, d - c, v) * NP) / TAU / q;
    const l = hyp(1, ry, rp);
    if (n) n.set((x + rp * z) / q, -ry, (z - rp * x) / q).multiplyScalar(1 / l);
    return (q - R) / l;
  }

  /** A point brought out to `r` off the surface, if it is nearer or inside. */
  put(p: Vector3, r: number): void {
    const off = this.off(p, _m);
    if (off < r) p.addScaledVector(_m, Math.min(r - off, 0.03));
  }

  /** How far forward the surface stands at a point of the front, x to the side and y up. */
  front(x: number, y: number): number {
    let z = 0.1;
    for (let i = 0; i < 5; i++) {
      const f = (((Math.atan2(z, x) / TAU) * NP) % NP + NP) % NP, g = clamp((y - this.y0) / DY, 0, NY - 1.001);
      const k = Math.floor(f) % NP, j = Math.floor(g), u = f - Math.floor(f), v = g - j, k1 = (k + 1) % NP, r = this.r;
      const R = lerp(lerp(r[j * NP + k], r[j * NP + k1], u), lerp(r[(j + 1) * NP + k], r[(j + 1) * NP + k1], u), v);
      z = Math.sqrt(Math.max(1e-6, R * R - x * x));
    }
    return z + this.z0;
  }
}

const _m = new Vector3();
const empty = (c: Ctx): Trunk => {
  const t = c.t.torso;
  return new Trunk(c.d.shoulderY - LOW, t.ring(t.m('neckBase')).c.z, c.d.shX - 0.012);
};

/** What a part that has been drawn adds to the trunk, for what is hung over it. */
export function clothOf(c: Ctx, b: MeshBuilder): Trunk {
  const out = empty(c);
  for (const s of b.sinks.values()) out.lay(s.pos, s.idx);
  return out;
}

/** The trunk as it is dressed: the skin with its muscle and bust, and over it the top that is worn, as it was drawn. */
export function dressed(c: Ctx): Trunk {
  return c.memo('dressed', () => {
    const t = c.t.torso, bust = c.rig.bust, was = bust?.span ?? 0, out = empty(c);
    if (bust) bust.span = 0;
    const form = skinForm(c, 'torso'), cols = 48, rows = 34, t0 = t.tOf(out.y0 - 0.01), t1 = t.tOf(out.y0 + NY * DY);
    const pos: number[] = [], idx: number[] = [], p = new Vector3();
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j < cols; j++) {
        const tt = Math.min(1, lerp(t0, t1, i / rows)), th = (j / cols) * TAU;
        t.pos(tt, th, p);
        form(p, th, tt);
        pos.push(p.x, p.y, p.z);
        if (i) idx.push((i - 1) * cols + j, i * cols + j, i * cols + ((j + 1) % cols), (i - 1) * cols + j, i * cols + ((j + 1) % cols), (i - 1) * cols + ((j + 1) % cols));
      }
    if (bust) bust.span = was;
    return out.lay(pos, idx).with(c.cloth);
  });
}

/** What hangs round the neck, as it hangs. */
export interface Loop {
  /** Its points, the first at the nape, from there round the left side to the front and back by the right. */
  pts: Vector3[];
  /** Which way is off the body at each. */
  out: Vector3[];
  /** The place of the lowest point, in front (of an open one, where its left end is: the first point is its right end). */
  low: number;
  open: boolean;
}

const _n = new Vector3(), _d = new Vector3();

/**
 * A chain, a cord or a ribbon round the neck, let fall until it is still: `low` is the height its lowest point hangs at,
 * `r` how thick it is (its middle stays that far off whatever is worn), `heavy` how much more its lowest point weighs
 * than the chain (a pendant draws it into a V, a bare chain hangs as a U). `open`: it is only laid round the neck, and
 * its two ends hang free, that far apart (`right`: the height of the right one, where it is another). `pin`: it is fastened on the shoulders that far from the middle, as a chain of
 * office is, and falls in a bow in front and behind.
 */
export function loop(c: Ctx, o: { low: number; r: number; heavy?: number; n?: number; start?: number; open?: number; pin?: number; right?: number }): Loop {
  if (o.right !== undefined) {
    // (each end finds its own length)
    const a = loop(c, { ...o, right: undefined }), b = loop(c, { ...o, right: undefined, low: o.right }), N = (a.low / 2) | 0;
    return { ...a, pts: [...b.pts.slice(0, N), ...a.pts.slice(N)], out: [...b.out.slice(0, N), ...a.out.slice(N)] };
  }
  const body = dressed(c), t = c.t.torso, N = o.n ?? 32, d = c.d;
  // half of it: the other is its mirror image
  const P: Vector3[] = [], V: Vector3[] = [], top = d.shoulderY + 0.084 + (o.start ?? 0), p = new Vector3(), nn = new Vector3();
  for (let i = 0; i <= N; i++) {
    const f = i / N, th = -Math.PI / 2 + Math.PI * f, y = lerp(top, o.low, Math.pow(smoothstep(0.3, 1, f), 1.2));
    t.surf(t.tOf(y), th, p, nn);
    P.push(p.clone().addScaledVector(nn, 0.03));
    V.push(new Vector3());
  }
  // where it is fastened on the shoulder: the highest place there it lies on
  const pin = o.pin ? Math.round(0.42 * N) : -1;
  // (behind, it lies in the bend of the nape, and is not drawn through it by what hangs in front)
  body.put(P[0].set(0, top, body.z0 - 0.1), o.r);
  if (o.pin) {
    p.set(o.pin, top + 0.02, body.z0 - 0.004);
    for (let i = 0; i < 40 && body.off(p) > o.r; i++) p.y -= 0.004;
    P[pin].copy(p);
  }
  const end = o.open ? o.open / 2 : 0;
  let step = 0;
  for (let i = 1; i <= N; i++) step += P[i].distanceTo(P[i - 1]) / N;
  const w = P.map((_, i) => (i === pin || (i === 0 && !o.pin) ? 0 : 1));
  // (the pull is what tells a pendant from a link: told by their masses, a heavy end takes a light chain long to hold)
  const pull = P.map((_, i) => 0.0012 * (i === N ? 1 : 1 / (1 + (o.heavy ?? 0))));
  const ROUNDS = 16;
  for (let round = 0; round < ROUNDS; round++) {
    for (let s = 0; s < (round ? 9 : 34); s++) {
      for (let i = 0; i <= N; i++) {
        if (!w[i]) continue;
        V[i].multiplyScalar(0.86);
        V[i].y -= pull[i];
        P[i].add(V[i]);
        V[i].addScaledVector(P[i], -1);
      }
      for (let k = 0; k < 6; k++) {
        for (let q = 1; q <= N; q++) {
          // (to and fro along it, so a pull at one end is felt at the other)
          const i = k % 2 ? q : N + 1 - q, a = P[i - 1], b = P[i], ww = w[i - 1] + w[i];
          _d.copy(b).sub(a);
          const l = _d.length() || 1e-6, k2 = ww ? (l - step) / l / ww : 0;
          a.addScaledVector(_d, k2 * w[i - 1]);
          b.addScaledVector(_d, -k2 * w[i]);
        }
        (P[0].x = 0), (P[N].x = end);
        if (k % 2)
          for (let i = 0; i <= N; i++) {
            if (!w[i]) continue;
            body.put(P[i], o.r);
            // a loop laid over the shoulders stays on them: no further out than the slope that still carries it
            P[i].x = clamp(P[i].x, 0, 0.62 * d.shX);
          }
      }
      (P[0].x = 0), (P[N].x = end);
      for (let i = 0; i <= N; i++) if (w[i]) V[i].add(P[i]);
    }
    // longer or shorter, until it ends where it was asked to
    const over = P[N].y - o.low;
    if (Math.abs(over) < 0.002) break;
    if (round < ROUNDS - 1) step += (0.55 * over) / N;
  }
  const pts: Vector3[] = [], out: Vector3[] = [], open = !!o.open;
  const put = (a: Vector3, right: boolean) => {
    const q = a.clone();
    if (right) q.x = -q.x;
    pts.push(q);
  };
  if (open) {
    for (let i = N; i > 0; i--) put(P[i], true);
    for (let i = 0; i <= N; i++) put(P[i], false);
  } else for (let i = 0; i < 2 * N; i++) put(i <= N ? P[i] : P[2 * N - i], i > N);
  // (the table is a table: its steps are taken out of the line, and the line is put back on it)
  const M = pts.length;
  for (let k = 0; k < 2; k++) {
    const old = pts.map((q) => q.clone());
    for (let i = 0; i < M; i++) if (open ? i > 0 && i < M - 1 : i !== N) pts[i].copy(old[i]).multiplyScalar(2).add(old[(i + M - 1) % M]).add(old[(i + 1) % M]).multiplyScalar(0.25);
    for (const q of pts) body.put(q, o.r);
  }
  for (const q of pts) body.off(q, _n), out.push(_n.clone());
  return { pts, out, low: open ? M - 1 : N, open };
}

/** Something flat laid down the front: the point at `f` of its length, `lift` off its line, and which way its face looks there. */
export interface Fallen {
  at: (f: number, lift?: number) => Vector3;
  n: (f: number) => Vector3;
}
/** `fall` as a line to place things along. */
export function fallen(c: Ctx, x: number | ((f: number) => number), y0: number, y1: number, r: number): Fallen {
  const N = 20, p = fall(c, x, y0, y1, r, N);
  const n = (f: number) => {
    const i = clamp(Math.floor(f * N), 0, N - 1), a = p[Math.max(0, i - 1)], b = p[Math.min(N, i + 2)];
    return new Vector3(0, b.z - a.z, a.y - b.y).normalize();
  };
  return {
    n,
    at: (f, lift = 0) => {
      const g = clamp(f, 0, 1) * N, i = Math.min(N - 1, Math.floor(g)), q = p[i].clone().lerp(p[i + 1], g - i);
      // (past its end it goes on as it was going)
      if (f > 1) q.addScaledVector(_d.copy(p[N]).sub(p[N - 1]), (f - 1) * N);
      return lift ? q.addScaledVector(n(clamp(f, 0, 1)), lift) : q;
    },
  };
}

/**
 * The line something flat falls along down the front, from height `y0` to `y1` at `x(f)` to the side: drawn straight from
 * one high place of the body to the next, and plumb from the one that stands out furthest. `r`: how far off it stays.
 */
export function fall(c: Ctx, x: number | ((f: number) => number), y0: number, y1: number, r: number, n = 12): Vector3[] {
  const body = dressed(c), X = typeof x === 'function' ? x : () => x;
  const at = Array.from({ length: n + 1 }, (_, i) => new Vector3(X(i / n), lerp(y0, y1, i / n), 0));
  const z = at.map((p) => body.front(p.x, p.y) + r);
  // the upper hull of the outline, with its end free: past the furthest point nothing pulls it in
  let last = 0;
  for (let i = 1; i <= n; i++) if (z[i] > z[last]) last = i;
  const hull = [0];
  for (let i = 1; i <= last; i++) {
    while (hull.length > 1) {
      const a = hull[hull.length - 2], b = hull[hull.length - 1];
      if ((z[b] - z[a]) * (i - a) <= (z[i] - z[a]) * (b - a)) hull.pop();
      else break;
    }
    hull.push(i);
  }
  for (let k = 1; k < hull.length; k++) for (let i = hull[k - 1]; i <= hull[k]; i++) at[i].z = lerp(z[hull[k - 1]], z[hull[k]], (i - hull[k - 1]) / (hull[k] - hull[k - 1]));
  for (let i = last; i <= n; i++) at[i].z = Math.max(z[last], z[i]);
  return at;
}

/**
 * The weights of a point of something that hangs down the chest: with the skin where it goes round the neck and lies on
 * the shoulders, on `Pendant` in front of them, which swings it off the chest, and from the middle of the chest down
 * on `PendantTip` where it is long.
 */
export function hangs(c: Ctx, p: Vector3, long = true): Skin {
  const J = c.rig.joints, t = c.t.torso, s = skinAt(t, clamp(t.tOf(p.y), 0, 1)), a = J.Pendant, b = J.PendantTip;
  const w = smoothstep(a.z - 0.02, a.z + 0.045, p.z) * smoothstep(a.y + 0.025, a.y - 0.03, p.y);
  if (w <= 0) return s;
  for (let i = 0; i < s.length; i++) s[i] *= 1 - w;
  const tip = long ? smoothstep(b.y + 0.03, b.y - 0.03, p.y) : 0;
  s[BONE_INDEX.Pendant] += w * (1 - tip);
  s[BONE_INDEX.PendantTip] += w * tip;
  return s;
}

/** How a thing of a length hangs from a point in front of the chest: plumb, or as far out of plumb as the body under it pushes it. `n` is the way its face looks. */
export function drop(c: Ctx, p: Vector3, len: number, r: number): { down: Vector3; n: Vector3 } {
  const body = dressed(c);
  let out = 0;
  for (const f of [0.35, 0.7, 1]) out = Math.max(out, (body.front(p.x, p.y - f * len) + r - p.z) / (f * len));
  const down = new Vector3(0, -1, Math.min(out, 1.2)).normalize();
  return { down, n: new Vector3(0, down.z, -down.y) };
}

/** A loop round the neck, drawn as a cord; its weights are `hangs`. */
export function drawLoop(c: Ctx, channel: string, l: Loop, r: number, cols = 6): void {
  sweep(c.m(channel), l.pts, r, (p) => hangs(c, p), l.open ? { cols, caps: true } : { cols, closed: true });
}

/** The weights of something that hangs from the belt at height `y`: with the hips where it is tied, on the bone it swings on (`BeltFront`, `LeftBelt`, `RightBelt`) from a finger's breadth below. */
export function belted(c: Ctx, bone: 'BeltFront' | 'LeftBelt' | 'RightBelt', y: number, soft = 0.03): (p: Vector3) => Skin {
  return (p) => {
    const s = skinAt(c.t.torso, c.t.torso.tOf(p.y)), w = smoothstep(y + 0.004, y - soft, p.y);
    for (let i = 0; i < s.length; i++) s[i] *= 1 - w;
    s[BONE_INDEX[bone]] += w;
    return s;
  };
}
