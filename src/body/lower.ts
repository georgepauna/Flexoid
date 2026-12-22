import { Vector3 } from 'three';
import { addGrid, Sink } from '../core/builder';
import { BONE_COUNT, BONE_INDEX, Skin, skinMirror } from '../core/bones';
import { clamp, lerp, smoothstep } from '../core/math';
import { HOLLOW, hipsSolid } from '../core/seat';
import { leave, onto, smin, solid } from '../core/solid';
import { makeRing, Tube } from '../core/tube';
import type { Ctx } from '../parts/types';
import type { HipSkin } from './hip';

/**
 * Where the leg runs into the foot, and the row the legs part from, for tuning (metres; the hollows of the hips
 * themselves are `HOLLOW`, which what is worn there shares). `ankle` is how wide the hollow is that shin and foot
 * meet in: the tendon behind and the instep in front. `loop` is how far over the crotch the row runs that the legs
 * part from, where no fold holds it: behind and at the side, and `low` in front, where it has to come down to the
 * crotch and the nearer the better.
 */
export const JOIN = { ankle: 0.02, loop: 0.04, low: 0.016 };

type At = (p: Vector3) => void;

export interface LowerOpts {
  /** Columns round a leg; the trunk has twice as many. */
  n: number;
  /** The trunk as it is drawn: rows per unit t, what is laid over a point of its tube, and its weights above the hips. */
  rows: (t: number) => number;
  warp: (p: Vector3, theta: number, t: number) => void;
  skin: (s: Skin, p: Vector3) => void;
  /** What is laid over any point of the hips: the trunk's own drawing where it needs no place on the tube. */
  soft: At;
  hip: HipSkin;
  /** What is laid over a point of the left leg, and of the left foot: the right side is their mirror image. */
  leg: At;
  foot: At;
  /** Where a bare foot stops for its toes, which are a skin of their own that it is sewn to (t on the foot): none, and it runs to its end. */
  toes?: number;
}

/** A leg's first stretch on show: where it ends (t on the leg), and whether a whole bare foot follows. */
export interface Shown {
  to: number;
  foot: boolean;
}

/** The ring a grid ends in, point by point, and its first point a second time, where the grid closes on itself. */
export interface End {
  ring: number[];
  again: number;
}

/** One row of the left side, front to back round the outside: n + 1 points, each with its weights. */
interface Row {
  p: Float32Array;
  s: Skin[];
  /** A point inside, for which way is out. */
  c: Vector3;
}

const Z = new Vector3(0, 0, 1), NZ = new Vector3(0, 0, -1);

/** `k` steps down a line whose size runs from `a` to `b`: how far along each one ends, of the whole (the last 1). */
function parts(k: number, a: number, b: number): number[] {
  const out: number[] = [];
  let at = 0;
  for (let i = 0; i < k; i++) out.push((at += lerp(a, b, (i + 0.5) / k)));
  return out.map((v) => v / at);
}

/**
 * The skin from the trunk down: one surface, not tubes pushed into each other. The body is taken as one solid, the
 * tubes run together with a hollow where two meet (`HOLLOW`, `JOIN`), and rows are laid round it: level rings round the trunk
 * that part at the crotch into a ring round each thigh, on down the leg, round the heel in a fan, and along the
 * foot to the toes. Drawn as one grid, so a build that thins rows and columns has no seam to open: its columns are
 * the trunk's, the left half from the middle of the front round the side to the middle of the back and the right
 * half back again, and each half closes on itself down the inside of its leg.
 */
export function lower(c: Ctx, o: LowerOpts) {
  const { d, t } = c;
  const { n } = o;
  const torso = t.torso, leg = t.legL, foot = t.footL;
  const { T, L, wide } = hipsSolid(torso, leg, c.rig.cheeks), F = solid(foot);
  const ring = makeRing();
  const p = new Vector3(), dir = new Vector3(), org = new Vector3();
  const sk = new Float32Array(BONE_COUNT) as Skin;
  const FOOT = BONE_INDEX.LeftFoot;
  const row = (x: number, y: number, z: number): Row => ({ p: new Float32Array((n + 1) * 3), s: new Array(n + 1), c: new Vector3(x, y, z) });
  const put = (r: Row, j: number, s: Skin) => {
    r.p[j * 3] = p.x; r.p[j * 3 + 1] = p.y; r.p[j * 3 + 2] = p.z;
    r.s[j] = s.slice();
  };
  // a ring round a leg ends where it began
  const close = (r: Row): Row => {
    r.p.copyWithin(n * 3, 0, 3);
    r.s[n] = r.s[0];
    return r;
  };
  const legSkin = (): Skin => {
    leg.skin(leg.tOf(d.hipY - p.y), sk);
    o.hip.leg(sk, p);
    return sk;
  };
  /** The angle of each column's own point on a tube, seen from the middle of its ring. */
  const own = (tube: Tube, tt: number, start: number, turn: number, out: Float64Array) => {
    const g = tube.ring(tt, ring), u = tube.u, v = tube.v;
    for (let j = 0; j <= n; j++) {
      Tube.ringPoint(g, u, v, start + (turn * j) / n, p).sub(g.c);
      out[j] = Math.atan2(p.dot(v), p.dot(u));
    }
    out[0] = start;
    out[n] = start + turn;
  };
  const azT = new Float64Array(n + 1), azL = new Float64Array(n + 1), azA = new Float64Array(n + 1), azF = new Float64Array(n + 1);

  // ---- the trunk, as its tube has it ----
  const trunk = (tt: number): Row => {
    const r = row(0, torso.sOf(tt), 0);
    for (let j = 0; j <= n; j++) {
      const th = Math.PI / 2 - (Math.PI * j) / n;
      torso.pos(tt, th, p);
      o.warp(p, th, tt);
      if (j === 0 || j === n) p.x = 0;
      torso.skin(tt, sk);
      o.skin(sk, p);
      o.hip.torso(sk, p);
      put(r, j, sk);
    }
    return r;
  };

  // ---- the hips: the trunk and the thighs run together ----
  const yTop = d.hipY - leg.s0, yPole = torso.sOf(0);
  const hips = (q: Vector3) => smin(T(q), L(q), wide(q));
  // the crotch: the lowest point of the body between the legs
  const under = (z: number): number => {
    let lo = yPole - 0.06, hi = yPole + 0.02;
    if (hips(p.set(0, hi, z)) >= 0) return hi;
    for (let i = 0; i < 18; i++) {
      const m = (lo + hi) / 2;
      if (hips(p.set(0, m, z)) < 0) hi = m;
      else lo = m;
    }
    return hi;
  };
  let yX = yPole + 0.02, zX = 0;
  for (let step = 0.004, from = -0.06, to = 0.08; step > 2e-4; step /= 4) {
    for (let z = from; z <= to + 1e-9; z += step) {
      const y = under(z);
      if (y < yX) (yX = y), (zX = z);
    }
    (from = zX - step * 0.75), (to = zX + step * 0.75);
  }
  const yA = yTop + 0.01, yLo = yX - HOLLOW.groin - 0.03;
  // the middle of the body in front and behind, by height over the crotch (taken closer together near it, where both turn under)
  const NP = 40;
  const mid = new Float64Array((NP + 1) * 2).fill(zX);
  for (let k = 1; k <= NP; k++) {
    const y = yX + (yA - yX) * (k / NP) * (k / NP);
    mid[k * 2] = zX + leave(hips, p.set(0, y, zX), Z, 0.3);
    mid[k * 2 + 1] = zX - leave(hips, p.set(0, y, zX), NZ, 0.3);
  }
  /** Where the middle of the body is at a height, in front (0) or behind (1); below the crotch, where the inside of a thigh turns to face the other one. */
  const middle = (y: number, back: number): number => {
    if (y <= yX) return zX * clamp((y - yLo) / (yX - yLo), 0, 1);
    const u = Math.sqrt(Math.min(1, (y - yX) / (yA - yX))) * NP, k = Math.min(NP - 1, Math.floor(u));
    return lerp(mid[k * 2 + back], mid[k * 2 + 2 + back], u - k);
  };
  // how far round each column is, of the whole way: on the trunk's last own ring, and on the thigh's first
  own(torso, torso.tOf(yA), Math.PI / 2, -Math.PI, azT);
  own(leg, leg.tOf(d.hipY - yLo), Math.PI, -2 * Math.PI, azL);
  const frT = Array.from(azT, (a) => (a + Math.PI / 2) / Math.PI), frL = Array.from(azL, (a) => (a + Math.PI) / (2 * Math.PI));
  /**
   * A point of the hips: where column `j`'s level ray at height `y` leaves the body. The ray starts on the trunk's
   * axis (`m` 0) or the thigh's (1) and goes the way the trunk's column does (`w` 0) or the thigh's (1), between the
   * middle of the front and the middle of the back, which it never crosses: the other side is this one's mirror image.
   * Round the thigh a column keeps the thigh's own way; only those that would point into the middle of the body,
   * above the crotch, give way, the nearest to it the most, and turn back as the legs part.
   */
  const cast = (j: number, y: number, m: number, w: number, out: Vector3): Vector3 => {
    org.set(m * d.hipX, y, 0);
    let aF = Math.atan2(middle(y, 0), -org.x), aB = Math.atan2(middle(y, 1), -org.x);
    if (aF < 0) aF += 2 * Math.PI;
    if (aB > 0) aB -= 2 * Math.PI;
    let a = (2 * frL[j] - 1) * Math.PI;
    const gap = a >= 0 ? Math.PI - aF : Math.PI + aB;
    if (gap > 1e-6) {
      const span = Math.min(Math.PI, Math.max(0.7, 2.2 * gap)), u = (Math.abs(a) - Math.PI + span) / span;
      if (u > 0) a -= Math.sign(a) * gap * u * u;
    }
    const az = lerp(aB + (aF - aB) * frT[j], a, w);
    dir.set(Math.cos(az), 0, Math.sin(az));
    return out.copy(org).addScaledVector(dir, leave(hips, org, dir, dir.x < -1e-6 ? Math.min(0.3, org.x / -dir.x) : 0.3));
  };
  // the row round the top of each thigh, where the trunk's form gives way to the thigh's: through the crotch and along
  // the fold under the seat, and round the front and the side, where there is no fold to follow, a little over the crotch
  const yJ = new Float64Array(n + 1).fill(yX);
  for (let j = 1; j < n; j++) {
    let lo = yX, hi = yX + JOIN.loop + 0.02;
    for (let i = 0; i < 14; i++) {
      const m = (lo + hi) / 2;
      cast(j, m, 1, 1, p);
      if (T(p) < L(p)) hi = m;
      else lo = m;
    }
    yJ[j] = smin(hi, yX + lerp(JOIN.low, JOIN.loop, smoothstep(0.2, 0.5, j / n)), 0.012);
  }
  for (let j = 1, was = yX; j < n; j++) {
    const v = yJ[j];
    yJ[j] = 0.25 * was + 0.5 * v + 0.25 * yJ[j + 1];
    was = v;
  }
  /**
   * The rows of the hips, from under the trunk's last own row to over the thigh's first, `h0` apart at the top and
   * `h1` at the bottom. Each column is followed down the skin and its points are laid by distance along it: level
   * rows would step over whatever turns under, the seat and the crotch, where the skin lies flat. `parted` is the row
   * round the top of each thigh: from there down the two legs are apart.
   */
  const zone = (h0: number, h1: number): { rows: Row[]; parted: number } => {
    const MA = 40, MB = 12, hL = 0.8 * Math.min(h0, h1);
    const A = new Float64Array((n + 1) * (MA + 1) * 3), B = new Float64Array(n * (MB + 1) * 3);
    for (let j = 0; j <= n; j++) {
      const seam = j === 0 || j === n;
      for (let k = 0; k <= MA; k++) {
        // (closer together towards the thigh, where the skin turns under)
        const tau = 1 - Math.pow(1 - k / MA, 1.5), y = lerp(yA, seam ? yX : yJ[j], tau);
        if (seam) p.set(0, y, middle(y, j ? 1 : 0));
        else cast(j, y, smoothstep(0.1, 0.8, tau), smoothstep(0.15, 0.95, tau), p);
        p.toArray(A, (j * (MA + 1) + k) * 3);
      }
      if (j < n) for (let k = 0; k <= MB; k++) cast(j, lerp(yJ[j], yLo, k / MB), 1, 1, p).toArray(B, (j * (MB + 1) + k) * 3);
    }
    const len = (src: Float64Array, at: number, m: number): number => {
      cum[0] = 0;
      for (let k = 1, a = at + 3; k <= m; k++, a += 3) cum[k] = cum[k - 1] + Math.hypot(src[a] - src[a - 3], src[a + 1] - src[a - 2], src[a + 2] - src[a - 1]);
      return cum[m];
    };
    const cum = new Float64Array(Math.max(MA, MB) + 1);
    let lenA = 0, lenB = 0;
    for (let j = 0; j <= n; j++) lenA += len(A, j * (MA + 1) * 3, MA) / (n + 1);
    for (let j = 0; j < n; j++) lenB += len(B, j * (MB + 1) * 3, MB) / n;
    const frA = parts(Math.max(4, Math.round((2 * lenA) / (h0 + hL))), h0, hL), frB = parts(Math.max(2, Math.round((2 * lenB) / (hL + h1))), hL, h1).slice(0, -1);
    const rows: Row[] = [...frA.map((f) => row(smoothstep(0.1, 0.8, f) * d.hipX, 0, 0)), ...frB.map(() => row(d.hipX, 0, 0))];
    const lay = (src: Float64Array, at: number, m: number, fr: number[], to: number, j: number) => {
      len(src, at, m);
      let k = 1;
      fr.forEach((f, i) => {
        const s = f * cum[m];
        while (k < m && cum[k] < s) k++;
        const u = cum[k] > cum[k - 1] ? clamp((s - cum[k - 1]) / (cum[k] - cum[k - 1]), 0, 1) : 1, a = at + k * 3, q = rows[to + i].p;
        for (let e = 0; e < 3; e++) q[j * 3 + e] = lerp(src[a - 3 + e], src[a + e], u);
      });
    };
    for (let j = 0; j <= n; j++) lay(A, j * (MA + 1) * 3, MA, frA, 0, j);
    for (let j = 0; j < n; j++) lay(B, j * (MB + 1) * 3, MB, frB, frA.length, j);
    // (down the middle the profile is read off a table and laid in straight steps: put on the skin itself, or the
    // shading shows the difference as a line)
    for (let i = 0; i < frA.length - 1; i++)
      for (const j of [0, n]) {
        onto(hips, p.fromArray(rows[i].p, j * 3)).x = 0;
        p.toArray(rows[i].p, j * 3);
      }
    // between the thighs the skin lies almost flat, and a level ray only grazes it: there the points are laid between
    // the sure ones round about, evened out and put on the skin (the row under the seat stays on its fold)
    const P = frA.length - 1, up = Math.max(0, P - Math.max(3, Math.round(0.3 * frA.length))), dn = Math.min(rows.length - 1, P + 3);
    const jf = Math.max(2, Math.round(0.25 * n)), jb = n - Math.max(2, Math.round(0.16 * n));
    const at = (i: number, j: number) => rows[i].p.subarray((i > P && j === n ? 0 : j) * 3, (i > P && j === n ? 0 : j) * 3 + 3);
    const patch = (i0: number, i1: number, j0: number, j1: number) => {
      if (i1 - i0 < 2) return;
      for (let i = i0 + 1; i < i1; i++)
        for (let j = j0 + 1; j < j1; j++) {
          const u = (j - j0) / (j1 - j0), v = (i - i0) / (i1 - i0), q = at(i, j);
          for (let e = 0; e < 3; e++)
            q[e] = (1 - u) * at(i, j0)[e] + u * at(i, j1)[e] + (1 - v) * at(i0, j)[e] + v * at(i1, j)[e]
              - ((1 - u) * (1 - v) * at(i0, j0)[e] + u * (1 - v) * at(i0, j1)[e] + (1 - u) * v * at(i1, j0)[e] + u * v * at(i1, j1)[e]);
        }
      for (let k = 0; k < 30; k++)
        for (let i = i0 + 1; i < i1; i++)
          for (let j = j0 + 1; j < j1; j++) {
            const q = at(i, j), a = at(i - 1, j), b = at(i + 1, j), l = at(i, j - 1), r = at(i, j + 1);
            // (one step towards the skin each time round is enough while the points still move; the last two put them on it)
            onto(hips, p.set((a[0] + b[0] + l[0] + r[0]) / 4, (a[1] + b[1] + l[1] + r[1]) / 4, (a[2] + b[2] + l[2] + r[2]) / 4), k < 28 ? 1 : 2);
            (q[0] = Math.max(p.x, 0)), (q[1] = p.y), (q[2] = p.z);
          }
    };
    patch(up, dn, 0, jf);
    patch(up, P, jb, n);
    patch(P, dn, jb, n);
    rows.forEach((r, i) => {
      const whole = i < frA.length;
      for (let j = 0; j < (whole ? n + 1 : n); j++) {
        p.fromArray(r.p, j * 3);
        r.c.y += p.y / (whole ? n + 1 : n);
        o.soft(p);
        o.leg(p);
        // the middle of the body is on neither side
        if (whole && (j === 0 || j === n)) p.x = 0;
        put(r, j, legSkin());
      }
      if (!whole) close(r);
    });
    return { rows, parted: frA.length - 1 };
  };

  // ---- the leg, as its tube has it ----
  const limb = (tt: number): Row => {
    const r = row(d.hipX, d.hipY - leg.sOf(tt), 0), g = leg.ring(tt, makeRing());
    for (let j = 0; j < n; j++) {
      // (its bare rings, as the hips and the heel have it: `leg` lays the whole of the muscle on them)
      Tube.ringPoint(g, leg.u, leg.v, Math.PI - (2 * Math.PI * j) / n, p);
      o.leg(p);
      put(r, j, legSkin());
    }
    return close(r);
  };

  // ---- the ankle: the rows turn from level rings of the shin to upright rings of the foot, about a line in front of the instep ----
  const yP = d.ankleY + 0.07;
  const tAnkle = leg.tOf(d.hipY - yP);
  const zP = leg.ring(tAnkle, ring).r[2] + JOIN.ankle + 0.008;
  const tArch = foot.tOf(zP);
  const cyF = foot.ring(tArch, ring).c.y;
  const heel = (q: Vector3) => smin(L(q), F(q), JOIN.ankle);
  const fan = (u: number): Row => {
    const al = (Math.PI / 2) * u, sa = Math.sin(al), ca = Math.cos(al);
    const rc = lerp(zP, yP - cyF, smoothstep(0, 1, u));
    const r = row(d.hipX, yP - rc * sa, zP - rc * ca);
    const wf = smoothstep(0.35, 0.8, u);
    for (let j = 0; j < n; j++) {
      const az = lerp(azA[j], azF[j], u), sn = Math.sin(az);
      dir.set(Math.cos(az), sn * sa, sn * ca);
      p.copy(r.c).addScaledVector(dir, leave(heel, r.c, dir, 0.25));
      o.leg(p);
      o.foot(p);
      // the shin's weights at its height, and towards the foot all the foot's
      leg.skin(leg.tOf(d.hipY - p.y), sk);
      for (let b = 0; b < BONE_COUNT; b++) sk[b] *= 1 - wf;
      sk[FOOT] += wf;
      put(r, j, sk);
    }
    return close(r);
  };
  const sole = (tt: number): Row => {
    const g = foot.ring(tt, ring);
    const r = row(g.c.x, g.c.y, g.c.z);
    for (let j = 0; j < n; j++) {
      foot.pos(tt, Math.PI - (2 * Math.PI * j) / n, p);
      o.foot(p);
      put(r, j, foot.skin(tt, sk));
    }
    return close(r);
  };
  /** The rows of a leg from `from` down: to `to`, or with a foot, round the heel and along the foot to its end. */
  const down = (from: number, to: number, withFoot: boolean): Row[] => {
    const out = leg.stations(from, withFoot ? tAnkle : to, 105 * c.detail).map(limb);
    if (!withFoot) return out;
    own(leg, tAnkle, Math.PI, -2 * Math.PI, azA);
    own(foot, tArch, Math.PI, -2 * Math.PI, azF);
    const nf = Math.max(6, Math.round(18 * c.detail));
    for (let i = 1; i < nf; i++) out.push(fan(i / nf));
    for (const tt of foot.stations(tArch, o.toes ?? 1, 30 * c.detail)) out.push(sole(tt));
    return out;
  };

  const mirrored = new Map<Skin, Skin>();
  const mirror = (s: Skin): Skin => {
    let m = mirrored.get(s);
    if (!m) mirrored.set(s, (m = skinMirror(new Float32Array(BONE_COUNT), s)));
    return m;
  };

  /** The ring a foot that stops for its toes ends in, and its first point a second time, where the grid closes. */
  const ends: { L?: End; R?: End } = {};
  const end = (base: number, C: number, R: number, first: number, step: number): End => ({ ring: Array.from({ length: n }, (_, j) => base + (R - 1) * C + first + step * j), again: base + (R - 1) * C + first + step * n });

  return {
    n,
    ends,
    /** Where on a leg the hips end (t on the leg): the trunk's grid has the legs at least this far down. */
    below: leg.tOf(d.hipY - yLo),
    /**
     * The trunk from `top` (t on the torso) down, and both legs as far as both are on show: to their feet, where both
     * have one. Says how far down the legs it went (t on the leg, 1 with the feet).
     */
    trunk(sink: Sink, top: number, l: Shown, r: Shown): number {
      const feet = l.foot && r.foot;
      const rows: Row[] = torso.stations(torso.tOf(yA), top, (tt) => o.rows(tt) * c.detail).reverse().map(trunk);
      const to = feet ? 1 : Math.min(l.to, r.to);
      const legs = down(leg.tOf(d.hipY - yLo), to, feet);
      const z = zone(rows[rows.length - 2].c.y - yA, legs.length > 1 ? legs[0].c.y - legs[1].c.y : leg.length / (84 * c.detail));
      const parted = rows.length + z.parted;
      rows.push(...z.rows);
      rows.push(...legs);
      const R = rows.length, C = 2 * n + 2;
      const P = new Float32Array(R * C * 3), H = new Float32Array(R * C * 3);
      const skins: Skin[] = new Array(R * C);
      rows.forEach((w, i) => {
        for (let j = 0; j <= n; j++) {
          const a = (i * C + j) * 3, b = (i * C + C - 1 - j) * 3, q = j * 3;
          P[a] = w.p[q]; P[a + 1] = w.p[q + 1]; P[a + 2] = w.p[q + 2];
          P[b] = -w.p[q]; P[b + 1] = w.p[q + 1]; P[b + 2] = w.p[q + 2];
          H[a] = w.p[q] - w.c.x; H[a + 1] = w.p[q + 1] - w.c.y; H[a + 2] = w.p[q + 2] - w.c.z;
          H[b] = -H[a]; H[b + 1] = H[a + 1]; H[b + 2] = H[a + 2];
          skins[i * C + j] = w.s[j];
          skins[i * C + C - 1 - j] = mirror(w.s[j]);
        }
      });
      const base = sink.count;
      // below the crotch nothing joins the inside of one leg to the other's
      // (where the rows come up steeply out of the crotch a quad is a long slant: it is split the short way)
      const d2 = (a: number, b: number) => (P[a] - P[b]) ** 2 + (P[a + 1] - P[b + 1]) ** 2 + (P[a + 2] - P[b + 2]) ** 2;
      const turned = (j: number, i: number) => {
        const a = (i * C + j) * 3;
        return d2(a, a + C * 3 + 3) < 0.6 * d2(a + 3, a + C * 3);
      };
      addGrid(sink, R, C, P, (i, j) => skins[i * C + j], { hint: H, cut: (i, j) => j === n && i >= parted, turned });
      const g = sink.grids.length / 3 - 1;
      sink.frame.push(g, 1, n, g, 1, n + 1);
      seamless(sink, base, R, C, n, parted, P);
      if (feet && o.toes !== undefined) (ends.L = end(base, C, R, 0, 1)), (ends.R = end(base, C, R, C - 1, -1));
      return to;
    },
    /** One leg by itself, from `from` (t on the leg) down: `sgn` 1 for the left, -1 for the right. */
    leg(sink: Sink, sgn: number, from: number, to: number, withFoot: boolean): void {
      const rows = down(withFoot ? Math.min(from, tAnkle) : from, to, withFoot);
      const R = rows.length;
      const P = new Float32Array(R * n * 3), H = new Float32Array(R * n * 3);
      rows.forEach((w, i) => {
        for (let j = 0; j < n; j++) {
          const a = (i * n + j) * 3, q = j * 3;
          P[a] = sgn * w.p[q]; P[a + 1] = w.p[q + 1]; P[a + 2] = w.p[q + 2];
          H[a] = sgn * (w.p[q] - w.c.x); H[a + 1] = w.p[q + 1] - w.c.y; H[a + 2] = w.p[q + 2] - w.c.z;
        }
      });
      const base = sink.count;
      addGrid(sink, R, n, P, (i, j) => (sgn > 0 ? rows[i].s[j] : mirror(rows[i].s[j])), { closed: true, hint: H });
      if (withFoot && o.toes !== undefined) ends[sgn > 0 ? 'L' : 'R'] = end(base, n + 1, R, 0, 1);
    },
  };
}

/**
 * The normals of the one grid of trunk and legs (`lower`), which a grid by itself gets wrong wherever its columns do
 * not run on into each other: down the middle of the front and the back, where the first column lies on the last
 * and the two in the middle on each other, and down the inside of each leg, where a half closes on itself. Each
 * point looks to the neighbours it has on the surface, so the same place has the same normal whichever column it is.
 */
function seamless(sink: Sink, base: number, R: number, C: number, n: number, parted: number, P: Float32Array): void {
  const a = new Vector3(), b = new Vector3(), du = new Vector3(), dv = new Vector3(), nr = new Vector3();
  const at = (i: number, j: number, out: Vector3) => out.fromArray(P, (i * C + j) * 3);
  const N = new Float32Array(R * C * 3);
  let vote = 0;
  for (let i = 0; i < R; i++)
    for (let j = 0; j < C; j++) {
      let jm = j - 1, jp = j + 1;
      if (i < parted) {
        // one ring round both halves: the first column is the last, and the two in the middle are one
        if (j === 0 || j === C - 1) (jm = C - 2), (jp = 1);
        else if (j === n || j === n + 1) (jm = n - 1), (jp = n + 2);
      } else if (j === 0 || j === n) (jm = n - 1), (jp = 1);
      else if (j === n + 1 || j === C - 1) (jm = C - 2), (jp = n + 2);
      at(i, jp, du).sub(at(i, jm, a));
      at(Math.min(i + 1, R - 1), j, dv).sub(at(Math.max(i - 1, 0), j, b));
      nr.crossVectors(du, dv);
      const o = (i * C + j) * 3, s = (base + i * C + j) * 3, len = nr.length();
      if (len < 1e-12) continue;
      nr.multiplyScalar(1 / len).toArray(N, o);
      vote += nr.x * sink.nor[s] + nr.y * sink.nor[s + 1] + nr.z * sink.nor[s + 2];
    }
  const sgn = vote < 0 ? -1 : 1;
  for (let k = 0; k < R * C; k++) {
    const o = k * 3, s = (base + k) * 3;
    if (!N[o] && !N[o + 1] && !N[o + 2]) continue;
    sink.nor[s] = sgn * N[o]; sink.nor[s + 1] = sgn * N[o + 1]; sink.nor[s + 2] = sgn * N[o + 2];
  }
  // the crotch itself, where four columns meet, faces straight down
  for (const j of [0, n, n + 1, C - 1]) sink.nor.splice((base + parted * C + j) * 3, 3, 0, -1, 0);
}
