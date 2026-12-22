import { Vector3 } from 'three';
import { BONE_INDEX, Skin } from '../core/bones';
import { clamp, lerp, smoothstep, hyp } from '../core/math';
import { makeRing, Tube } from '../core/tube';
import type { Ctx } from '../parts/types';

/** The neck's skin lands this far under the head's, so the two cross at a definite line where they run the same way. */
const SINK = 0.0007;
const STEP = 0.004;
/** The share of the neck's rows up to where it lands; the rest go in under the head's skin. */
const LAST = 0.92;
/** How far up it may land: a little over the end of the torso's tube, which stands inside the skull there. */
const HIGH = 1.15;
/** What a column goes on under the head's skin. */
const TUCK = 0.005;

export interface Nape {
  /**
   * Place a point of the neck's skin at `t` of the torso, from which each column's rows are laid out up to where it lands on the
   * head, with a last few that go on the same way under the head's skin. `bare` gives the neck itself there.
   */
  place(p: Vector3, theta: number, t: number, bare: (p: Vector3, theta: number, t: number) => void): void;
  /** Give the skin there to the head, the more so the nearer it is. */
  skin(s: Skin, p: Vector3): void;
}

/** How wide the arc is under the ear, by head size: a slender neck under a wide jaw, a child's most of all, has further to go. */
export const napeSide = (c: Ctx): number =>
  c.memo('nape:side', () => clamp(0.02 + 0.5 * ((c.t.head.ring(c.t.head.m('ears')).r[0] - c.t.torso.ring(c.t.torso.m('neckTop', -0.02)).r[0]) / c.d.hs - 0.025), 0.02, 0.036));

/**
 * The neck runs out into the head in an arc tangent to both, instead of the head sitting on it like a lid on a
 * jar: wide behind, where the muscle of the back of the neck goes up onto the skull, and under the ear, closer under
 * the jaw, which keeps its edge. It is the smooth union of the two: a point of the neck goes straight out until it is
 * on the surface of that, or a little under the head's own skin.
 */
export function napeBlend(c: Ctx, from: number): Nape {
  const { t, d } = c, hs = d.hs, cz = CZ, field = ringField(t.head, 0.05 * hs), top = 0.045 * hs;
  const lo = t.head.sOf(0) - top;
  const q = new Vector3();
  /** How far from the head the neck begins to turn out to it, by the way it faces. */
  const side = napeSide(c);
  const under = 0.011 * c.natural;
  const reach = (dz: number) => hs * (0.001 + Math.max(side * smoothstep(0.8, 0.02, dz), dz > 0 ? under : 0) + 0.007 * smoothstep(0.1, -0.75, dz));
  // the height at which each column's arc lands on the head: where a point as far out as the arc goes is on its skin
  const N = c.natural ? 288 : 72, torso = t.torso;
  const steps = c.natural ? 60 : 20;
  let ends: Float64Array | null = null;
  const land = (): Float64Array => {
    const e = new Float64Array(N), at = new Vector3();
    for (let j = 0; j < N; j++) {
      const gap = (tt: number) => {
        torso.pos(Math.min(1, tt), (j / N) * Math.PI * 2, at).y += Math.max(0, tt - 1) * torso.length;
        const r = hyp(at.x, at.z - cz) || 1, dx = at.x / r, dz = (at.z - cz) / r, k = reach(dz);
        return field(q.set(at.x + dx * k, at.y, at.z + dz * k)) + SINK;
      };
      // (behind the ear of a face with full cheeks a column may pass the head by a hair: it ends where it is nearest, or it
      // would run on to the crown and take its neighbours up with it)
      let a = from, b = HIGH, near = Infinity, hit = false;
      for (let i = 1; i <= steps && !hit; i++) {
        const m = lerp(from, HIGH, i / steps), g = gap(m);
        if ((hit = g <= 0)) b = m;
        else if (g < near) (near = g), (e[j] = m);
        if (!hit) a = m;
      }
      if (!hit) continue;
      for (let i = 0; i < (c.natural ? 12 : 7); i++) {
        const m = (a + b) / 2;
        if (gap(m) <= 0) b = m;
        else a = m;
      }
      e[j] = b;
    }
    // where the edge of the jaw climbs to the ear it is steep: a column goes on up inside the head rather than stop far under the next
    const most = (0.016 * (72 / N)) / torso.length;
    for (const way of [1, N - 1]) for (let i = 0, j = 0; i < 2 * N; i++, j = (j + way) % N) e[(j + way) % N] = Math.max(e[(j + way) % N], e[j] - most);
    return e;
  };
  /** Move a point of the neck out to the surface of the two together. */
  const warp = (p: Vector3): void => {
    if (p.y < lo) return;
    const r = hyp(p.x, p.z - cz) || 1, dx = p.x / r, dz = (p.z - cz) / r, k = reach(dz);
    /** Under nought inside the union of the two, `u` out from the neck. */
    const at = (u: number): [number, number] => {
      const a = field(q.set(p.x + dx * u, p.y, p.z + dz * u)) + SINK, h = Math.max(0, k - Math.abs(a - u)) / k;
      return [Math.min(a, u) - (h * h * k) / 4, a];
    };
    let u = 0;
    const n = c.natural ? 24 : 6, [, ak] = at(k);
    if (ak > 0) {
      // from outside in, to the first of the surface: the foot of the arc may be inside the head already
      if (at(0)[1] >= k) return;
      u = k;
      for (let i = n - 1; i >= 0; i--) {
        const u0 = (k * i) / n, [f0] = at(u0);
        if (f0 <= 0) {
          // (it runs along the surface where the head lies flat over it: looked for closely)
          let a = u0;
          for (let m = 0; m < 6; m++) {
            const mid = (a + u) / 2;
            if (at(mid)[0] <= 0) a = mid;
            else u = mid;
          }
          break;
        }
        u = u0;
      }
    } else {
      // above where the arc lands: under the head's skin
      for (let i = 1, a0 = at(0)[1]; i <= n && a0 > 0; i++) {
        const u1 = (k * i) / n, [, a1] = at(u1);
        if (a1 <= 0) {
          u += (u1 - u) * (a0 / (a0 - a1));
          break;
        }
        (u = u1), (a0 = a1);
      }
    }
    p.x += dx * u;
    p.z += dz * u;
  };
  const q0 = new Vector3();
  type Bare = Parameters<Nape['place']>[3];
  const lay = (p: Vector3, theta: number, tt: number, bare: Bare): void => {
      ends ??= land();
      const u = ((((theta / (Math.PI * 2)) % 1) + 1) % 1) * N, j = Math.floor(u) % N, end = lerp(ends[j], ends[(j + 1) % N], u - Math.floor(u));
      const f = (tt - from) / (1 - from), over = Math.max(0, (f - LAST) / (1 - LAST));
      bare(p, theta, over ? end : lerp(from, end, f / LAST));
      warp(p);
      if (!over) return;
      bare(q0, theta, end - 0.0025 / torso.length);
      warp(q0);
      p.addScaledVector(q0.sub(p).normalize(), -TUCK * over);
      p.addScaledVector(q0.set(p.x, p.y - d.headY - 0.07 * hs, p.z).normalize(), -0.0015 * over);
  };
  const p1 = new Vector3(), p2 = new Vector3(), sum = new Vector3();
  return {
    place(p, theta, tt, bare) {
      if (!c.natural) return lay(p, theta, tt, bare);
      // (under a person's jaw the arc is wide, and one column of it lands on the flat of the jaw and the next beside it: what
      // the arc does to the neck is taken as the mean of the columns about, or there are pleats)
      sum.set(0, 0, 0);
      for (let i = -3; i <= 3; i++) {
        const at = theta + i * 0.045, k = (4 - Math.abs(i)) / 16;
        lay(p1, at, tt, bare);
        bare(p2, at, Math.min(tt, 1));
        sum.addScaledVector(p1.sub(p2), k);
      }
      bare(p, theta, Math.min(tt, 1));
      p.add(sum);
    },
    skin(s, p) {
      if (p.y < lo) return;
      const w = 1 - smoothstep(0, top, field(p));
      if (w <= 0) return;
      for (let i = 0; i < s.length; i++) s[i] *= 1 - w;
      s[BONE_INDEX.Head] += w;
    },
  };
}

/**
 * How far the bare skin of the neck stands out from the line `x = 0, z = CZ` at a height, by the way it faces (`Math.atan2(z - CZ, x)`):
 * hair that goes down over the nape lies on this, not on the skull, which is deep inside it there.
 */
export const CZ = -0.011;
export function napeSkin(c: Ctx): (y: number, az: number) => number {
  return c.memo('nape:out', () => {
    const torso = c.t.torso, from = torso.m('neckTop', -0.055), nape = napeBlend(c, from), COLS = 40, ROWS = 24;
    const bare = (p: Vector3, th: number, tt: number) => void (torso.pos(Math.min(1, tt), th, p).y += Math.max(0, tt - 1) * torso.length);
    const p = new Vector3(), Y: Float64Array[] = [], R: Float64Array[] = [], A = new Float64Array(COLS + 1);
    // (from the left side round the back to the right; the last rows go in under the skin of the head and are left out)
    for (let j = 0; j <= COLS; j++) {
      const th = 0.35 - (j / COLS) * (Math.PI + 0.7), ys = new Float64Array(ROWS), rs = new Float64Array(ROWS);
      for (let i = 0; i < ROWS; i++) {
        nape.place(p, th, lerp(from, 1, (LAST * i) / (ROWS - 1)), bare);
        (ys[i] = p.y), (rs[i] = hyp(p.x, p.z - CZ));
        if (i === ROWS >> 1) A[j] = -Math.atan2(p.z - CZ, p.x);
      }
      if (j && A[j] < A[j - 1]) A[j] += Math.PI * 2;
      Y.push(ys), R.push(rs);
    }
    const column = (j: number, y: number): number => {
      const ys = Y[j], rs = R[j];
      if (y > ys[ROWS - 1]) return 0;
      let i = ROWS - 2;
      while (i > 0 && ys[i] > y) i--;
      return lerp(rs[i], rs[i + 1], clamp((y - ys[i]) / Math.max(1e-6, ys[i + 1] - ys[i]), 0, 1));
    };
    return (y, az) => {
      let a = -az;
      if (a < A[0] - 1) a += Math.PI * 2;
      if (a < A[0] || a > A[COLS]) return 0;
      let j = 0;
      while (j < COLS - 1 && A[j + 1] < a) j++;
      const k = (a - A[j]) / Math.max(1e-6, A[j + 1] - A[j]), u = column(j, y), v = column(j + 1, y);
      return u && v ? lerp(u, v, k) : Math.max(u, v) && lerp(u, v, k);
    };
  });
}

/** The angles its outline is noted at. */
const WAYS = 180;

/**
 * How far a point is outside a tube that is a stack of rings along Y (metres, under nought inside), up to `far`: to the
 * line that the rings draw in the plane through the point, not to the rings, which are far apart where it lies flat.
 * What each ring is out from its middle is worked out once, by angle: it is asked for some ten thousand times.
 */
function ringField(tube: Tube, far: number): (p: Vector3) => number {
  const y0 = tube.sOf(0), n = Math.ceil((tube.sOf(1) - y0) / STEP);
  const rows: ({ x: number; z: number; out: Float64Array } | undefined)[] = [], g = makeRing();
  const row = (i: number) => {
    const had = rows[i];
    if (had) return had;
    const r = tube.ring(clamp(tube.tOf(y0 + i * STEP), 0, 1), g), out = new Float64Array(WAYS + 1);
    for (let j = 0; j <= WAYS; j++) {
      const a = (j / WAYS - 0.5) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), e = z >= 0 ? r.e : r.eb;
      out[j] = 1 / Math.pow(Math.pow(Math.abs(x) / Math.max(1e-4, x >= 0 ? r.r[0] : r.r[1]), e) + Math.pow(Math.abs(z) / Math.max(1e-4, z >= 0 ? r.r[2] : r.r[3]), e), 1 / e);
    }
    return (rows[i] = { x: r.c.x, z: r.c.z, out });
  };
  /** How far out from a point the ring is, along the way from its middle. */
  const out = (i: number, px: number, pz: number): number => {
    const o = rows[i] ?? row(i), dx = px - o.x, dz = pz - o.z, a = (Math.atan2(dz, dx) / (Math.PI * 2) + 0.5) * WAYS, j = Math.min(WAYS - 1, Math.floor(a));
    return o.out[j] + (o.out[j + 1] - o.out[j]) * (a - j) - Math.sqrt(dx * dx + dz * dz);
  };
  /** The square of how far the line between two rings is, `v0` up from the point to the lower one. */
  const seg = (v0: number, s0: number, s1: number): number => {
    const ds = s1 - s0, k = clamp(-(s0 * ds + v0 * STEP) / (ds * ds + STEP * STEP), 0, 1), x = s0 + ds * k, y = v0 + STEP * k;
    return x * x + y * y;
  };
  return (p) => {
    const at = (p.y - y0) / STEP, mid = Math.floor(at), within = mid >= 0 && mid < n, i0 = clamp(mid, 0, n), i1 = clamp(mid + 1, 0, n);
    const a = out(i0, p.x, p.z), b = i1 === i0 ? a : out(i1, p.x, p.z);
    let best = within ? Math.min(far * far, seg((mid - at) * STEP, a, b)) : far * far;
    // up from the point and down from it, as long as anything there can be nearer
    for (let i = i1, s0 = b; i < n && (i <= at || ((i - at) * STEP) ** 2 < best); i++) {
      const s1 = out(i + 1, p.x, p.z);
      best = Math.min(best, seg((i - at) * STEP, s0, s1));
      s0 = s1;
    }
    for (let i = i0, s1 = a; i > 0 && (i >= at || ((at - i) * STEP) ** 2 < best); i--) {
      const s0 = out(i - 1, p.x, p.z);
      best = Math.min(best, seg((i - 1 - at) * STEP, s0, s1));
      s1 = s0;
    }
    return within && a + (b - a) * (at - mid) > 0 ? -Math.sqrt(best) : Math.sqrt(best);
  };
}
