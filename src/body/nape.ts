import { Vector3 } from 'three';
import { BONE_INDEX, Skin } from '../core/bones';
import { clamp, lerp, smoothstep, hyp } from '../core/math';
import { makeRing, type Ring, Tube } from '../core/tube';
import type { Ctx } from '../parts/types';

/** The neck's skin lands this far under the head's, so the two cross at a definite line where they run the same way. */
const SINK = 0.0007;
const STEP = 0.004;
/** The share of the neck's rows up to where it lands; the rest go in under the head's skin. */
const LAST = 0.92;
/** How far up it may land: a little over the end of the torso's tube, which stands inside the skull there. */
const HIGH = 1.15;
/** What a column goes on under the head's skin. */
const TUCK = 0.016;
/** From where a column was measured, what is found there says nothing further off than this. */
const AROUND = 0.03;
/** How near the head the neck's normal begins to be the head's, by head size; and how far to each side the way the head faces is felt for. */
const NEAR = 0.007, EPS = 0.0015;
/** How far off `RingField.about` may be, and more. */
const HAIR = 1e-9;

export interface Nape {
  /**
   * Place a point of the neck's skin at `t` of the torso, from which each column's rows are laid out up to where it lands on the
   * head, with a last few that go on the same way under the head's skin. `bare` gives the neck itself there.
   */
  place(p: Vector3, theta: number, t: number, bare: (p: Vector3, theta: number, t: number) => void): void;
  /** Give the skin there to the head, the more so the nearer it is. */
  skin(s: Skin, p: Vector3): void;
  /** Turn the neck's normal `n` at `p` to the head's as it comes to it: the arc lands at a slant, and a bald head would have a step across its back in the light. The edge of the jaw stays. Gives how much it did so (0..1). */
  light(n: Vector3, p: Vector3): number;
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
  // (the neck and the hair that lies on it ask for the same)
  return c.memo(`nape:${from}`, () => blend(c, from));
}
function blend(c: Ctx, from: number): Nape {
  const { t, d } = c, hs = d.hs, cz = CZ, field = new RingField(t.head, 0.05 * hs), top = 0.045 * hs;
  const lo = t.head.sOf(0) - top;
  /** How far from the head the neck begins to turn out to it, by the way it faces. */
  const side = napeSide(c);
  const under = 0.011 * c.natural, near = lerp(NEAR, 0.022, c.natural) * hs;
  const back = lerp(1, 0.55, c.natural);
  const reach = (dz: number) => hs * (0.001 + Math.max(side * smoothstep(0.8, 0.02, dz), dz > 0 ? under : 0) + 0.007 * smoothstep(0.1, -0.75, dz)) * lerp(1, back, smoothstep(0.4, -0.2, dz));
  // the height at which each column's arc lands on the head: where a point as far out as the arc goes is on its skin
  const N = c.natural ? 288 : 72, torso = t.torso;
  const steps = c.natural ? 60 : 20;
  let ends: Float64Array | null = null;
  const land = (): Float64Array => {
    const e = new Float64Array(N), p = new Vector3();
    // (the same heights for every column)
    const rings = Array.from({ length: steps + 1 }, (_, i) => torso.ring(Math.min(1, lerp(from, HIGH, i / steps)), makeRing()));
    for (let j = 0; j < N; j++) {
      const theta = (j / N) * Math.PI * 2;
      const out = (tt: number, ring: Ring): Vector3 => {
        torso.point(ring, theta, p).y += Math.max(0, tt - 1) * torso.length;
        const r = hyp(p.x, p.z - cz) || 1, dx = p.x / r, dz = (p.z - cz) / r, k = reach(dz);
        return p.set(p.x + dx * k, p.y, p.z + dz * k);
      };
      // where the field was measured last, and how far from there it is sure to stay on that side
      let was = 0, steep = 0, lx = 0, ly = 0, lz = 0;
      const inside = ({ x, y, z }: Vector3): boolean => {
        if (y < field.y0) return false;
        if (was) {
          const flat = hyp(x - lx, z - lz), way = flat * steep + Math.abs(y - ly) + HAIR;
          if (flat < AROUND && way < Math.abs(was)) return was < 0;
        }
        (lx = x), (ly = y), (lz = z), (was = field.about(x, y, z, AROUND) + SINK), (steep = field.steep);
        return Math.abs(was) > HAIR ? was < 0 : field.at(x, y, z) + SINK <= 0;
      };
      // (behind the ear of a face with full cheeks a column may pass the head by a hair: it ends where it is nearest, or it
      // would run on to the crown and take its neighbours up with it)
      let a = from, b = HIGH, hit = false;
      for (let i = 1; i <= steps && !hit; i++) {
        const m = lerp(from, HIGH, i / steps);
        if ((hit = inside(out(m, rings[i])))) b = m;
        else a = m;
      }
      if (!hit) {
        for (let i = 1, near = Infinity; i <= steps; i++) {
          const m = lerp(from, HIGH, i / steps), q = out(m, rings[i]), g = field.at(q.x, q.y, q.z) + SINK;
          if (g < near) (near = g), (e[j] = m);
        }
        continue;
      }
      for (let i = 0; i < (c.natural ? 12 : 7); i++) {
        const m = (a + b) / 2;
        if (inside(out(m, torso.ring(Math.min(1, m))))) b = m;
        else a = m;
      }
      e[j] = b;
    }
    // where the edge of the jaw climbs to the ear it is steep: a column goes on up inside the head rather than stop far under the next
    const most = (0.016 * (72 / N)) / torso.length;
    for (const way of [1, N - 1]) for (let i = 0, j = 0; i < 2 * N; i++, j = (j + way) % N) e[(j + way) % N] = Math.max(e[(j + way) % N], e[j] - most);
    return e;
  };
  const head = new Known(field);
  /** Move a point of the neck out to the surface of the two together. */
  const warp = (p: Vector3): void => {
    if (p.y < lo) return;
    const r = hyp(p.x, p.z - cz) || 1, dx = p.x / r, dz = (p.z - cz) / r, k = reach(dz);
    // (the arc begins where the head is `k` away)
    if (field.y0 - p.y > k + HAIR) return;
    // how far a point `u` out from the neck is from the head alone; and under nought where it is inside the union of the two (the nearer the head, the less)
    head.along(p, dx, dz, k);
    const within = (u: number): boolean => !head.over(u, (a) => { const h = Math.max(0, k - Math.abs(a - u)) / k; return Math.min(a, u) - (h * h * k) / 4; });
    const outside = (u: number): boolean => head.over(u, (a) => a);
    let u = 0;
    const n = c.natural ? 24 : 6;
    if (outside(k)) {
      // from outside in, to the first of the surface: the foot of the arc may be inside the head already
      if (head.over(0, (a) => (a >= k ? 1 : a - k))) return;
      u = k;
      for (let i = n - 1; i >= 0; i--) {
        const u0 = (k * i) / n;
        if (within(u0)) {
          // (it runs along the surface where the head lies flat over it: looked for closely)
          let a = u0;
          for (let m = 0; m < 6; m++) {
            const mid = (a + u) / 2;
            if (within(mid)) a = mid;
            else u = mid;
          }
          break;
        }
        u = u0;
      }
    } else if (outside(0)) {
      // above where the arc lands: under the head's skin
      for (let i = 1; i <= n; i++) {
        const u1 = (k * i) / n;
        if (!outside(u1)) {
          const a0 = head.at(u), a1 = head.at(u1);
          u += (u1 - u) * (a0 / (a0 - a1));
          break;
        }
        u = u1;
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
      p.addScaledVector(q0.set(p.x, p.y - d.headY - 0.07 * hs, p.z).normalize(), -0.006 * over * over);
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
      const w = 1 - smoothstep(0, top, field.at(p.x, p.y, p.z));
      if (w <= 0) return;
      for (let i = 0; i < s.length; i++) s[i] *= 1 - w;
      s[BONE_INDEX.Head] += w;
    },
    light(n, p) {
      if (p.y < lo) return 0;
      const { x, y, z } = p, off = field.at(x, y, z), w = 1 - smoothstep(0, near, off);
      if (w <= 0) return 0;
      q0.set(field.at(x + EPS, y, z) - field.at(x - EPS, y, z), field.at(x, y + EPS, z) - field.at(x, y - EPS, z), field.at(x, y, z + EPS) - field.at(x, y, z - EPS)).normalize();
      // (what goes in under the head's skin has turned there, and its own normal says nothing: there it goes by the way out)
      const k = w * (off > 0 ? smoothstep(0.64, 0.88, n.dot(q0)) : smoothstep(0.45, 0.65, (x * q0.x + (z - cz) * q0.z) / (hyp(x, z - cz) || 1)));
      n.lerp(q0, k).normalize();
      return k;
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
    // the skin from the left side round the back to the right; the last rows go in under the skin of the head and are left out. A place is worked out when it is first asked for: hair asks for few of them
    const p = new Vector3(), Y = new Float64Array((COLS + 1) * ROWS).fill(NaN), R = new Float64Array((COLS + 1) * ROWS), A = new Float64Array(COLS + 1);
    const at = (j: number, i: number): number => {
      const o = j * ROWS + i;
      if (Y[o] !== Y[o]) {
        nape.place(p, 0.35 - (j / COLS) * (Math.PI + 0.7), lerp(from, 1, (LAST * i) / (ROWS - 1)), bare);
        (Y[o] = p.y), (R[o] = hyp(p.x, p.z - CZ));
        if (i === ROWS >> 1) A[j] = -Math.atan2(p.z - CZ, p.x);
      }
      return o;
    };
    const column = (j: number, y: number): number => {
      if (y > Y[at(j, ROWS - 1)]) return 0;
      let i = ROWS - 2;
      while (i > 0 && Y[at(j, i)] > y) i--;
      const o = at(j, i), u = at(j, i + 1);
      return lerp(R[o], R[u], clamp((y - Y[o]) / Math.max(1e-6, Y[u] - Y[o]), 0, 1));
    };
    let asked = false;
    return (y, az) => {
      if (!asked) for (let j = 0; j <= COLS; j++) if ((at(j, ROWS >> 1), j && A[j] < A[j - 1])) A[j] += Math.PI * 2;
      asked = true;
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

/** `atan2` to a ten thousand millionth: from the next of 65 that are known. */
const KNOWN = Float64Array.from({ length: 65 }, (_, i) => Math.atan2(i / 64, 1));
function angle(z: number, x: number): number {
  const ax = Math.abs(x), az = Math.abs(z), big = Math.max(ax, az);
  if (big === 0) return 0;
  const t = Math.min(ax, az) / big, i = Math.floor(t * 64 + 0.5), d = (t - i / 64) / (1 + t * (i / 64));
  let a = KNOWN[i] + d * (1 - (d * d) / 3);
  if (az > ax) a = Math.PI / 2 - a;
  if (x < 0) a = Math.PI - a;
  return z < 0 ? -a : a;
}
/** The square of how far the line between two rings is, `v0` up from the point to the lower one. */
function seg(v0: number, s0: number, s1: number): number {
  const ds = s1 - s0, k = clamp(-(s0 * ds + v0 * STEP) / (ds * ds + STEP * STEP), 0, 1), x = s0 + ds * k, y = v0 + STEP * k;
  return x * x + y * y;
}

/**
 * How far a point is outside a tube that is a stack of rings along Y (metres, under nought inside), up to `far`: to the
 * line that the rings draw in the plane through the point, not to the rings, which are far apart where it lies flat.
 * What each ring is out from its middle is worked out once, by angle: it is asked for some ten thousand times.
 */
class RingField {
  /** The lowest of the tube: under that no point is inside. */
  readonly y0: number;
  /** After `about`: by how much more than the way itself, at the most, what it gave changes on a level way of no more than `along` from the point. */
  steep = 0;
  private n: number;
  private rows: { x: number; z: number; turn: number; out: Float64Array }[] = [];
  private ring = makeRing();
  /** What `out` was last asked with: whether it is to be exact, and how far along; and how it leans. */
  private exact = true;
  private along = 0;
  private lean = 0;
  constructor(private tube: Tube, private far: number) {
    this.y0 = tube.sOf(0);
    this.n = Math.ceil((tube.sOf(1) - this.y0) / STEP);
  }
  at(x: number, y: number, z: number): number { return (this.exact = true), this.away(x, y, z); }
  /** The same to within less than `HAIR`, and quicker. */
  about(x: number, y: number, z: number, along: number): number {
    (this.exact = false), (this.along = along), (this.lean = 0);
    const a = this.away(x, y, z);
    this.steep = Math.sqrt(1 + this.lean * this.lean);
    return a;
  }
  private row(i: number) {
    const { tube, y0 } = this, r = tube.ring(clamp(tube.tOf(y0 + i * STEP), 0, 1), this.ring), out = new Float64Array(WAYS + 1);
    let turn = 0;
    for (let j = 0; j <= WAYS; j++) {
      const a = (j / WAYS - 0.5) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), e = z >= 0 ? r.e : r.eb;
      out[j] = 1 / Math.pow(Math.pow(Math.abs(x) / Math.max(1e-4, x >= 0 ? r.r[0] : r.r[1]), e) + Math.pow(Math.abs(z) / Math.max(1e-4, z >= 0 ? r.r[2] : r.r[3]), e), 1 / e);
      if (j) turn = Math.max(turn, (Math.abs(out[j] - out[j - 1]) * WAYS) / (Math.PI * 2));
    }
    return (this.rows[i] = { x: r.c.x, z: r.c.z, turn, out });
  }
  /** How far out from a point the ring is, along the way from its middle. */
  private out(i: number, px: number, pz: number): number {
    const o = this.rows[i] ?? this.row(i), dx = px - o.x, dz = pz - o.z, a = ((this.exact ? Math.atan2(dz, dx) : angle(dz, dx)) / (Math.PI * 2) + 0.5) * WAYS, j = Math.min(WAYS - 1, Math.floor(a)), away = Math.sqrt(dx * dx + dz * dz);
    if (!this.exact) this.lean = Math.max(this.lean, away > this.along + 1e-3 ? o.turn / (away - this.along) : 1e6);
    return o.out[j] + (o.out[j + 1] - o.out[j]) * (a - j) - away;
  }
  private away(x: number, y: number, z: number): number {
    const { n, far } = this, at = (y - this.y0) / STEP, mid = Math.floor(at), within = mid >= 0 && mid < n, i0 = clamp(mid, 0, n), i1 = clamp(mid + 1, 0, n);
    const a = this.out(i0, x, z), b = i1 === i0 ? a : this.out(i1, x, z);
    let best = within ? Math.min(far * far, seg((mid - at) * STEP, a, b)) : far * far;
    // up from the point and down from it, as long as anything there can be nearer
    for (let i = i1, s0 = b; i < n && (i <= at || ((i - at) * STEP) ** 2 < best); i++) {
      const s1 = this.out(i + 1, x, z);
      best = Math.min(best, seg((i - at) * STEP, s0, s1));
      s0 = s1;
    }
    for (let i = i0, s1 = a; i > 0 && (i >= at || ((at - i) * STEP) ** 2 < best); i--) {
      const s0 = this.out(i - 1, x, z);
      best = Math.min(best, seg((i - 1 - at) * STEP, s0, s1));
      s1 = s0;
    }
    return within && a + (b - a) * (at - mid) > 0 ? -Math.sqrt(best) : Math.sqrt(best);
  }
}

/**
 * What is known of the field on a level way: it changes there by no more than so much, so between what was measured it is
 * mostly known on which side of a line it lies. A point is measured only where it is not, and exactly only where that leaves it open.
 */
class Known {
  /** Of each that was measured how far along it is, what was found, and how steeply that changes. */
  private of = new Float64Array(64 * 3);
  private many = 0;
  private x = 0;
  private y = 0;
  private z = 0;
  private dx = 0;
  private dz = 0;
  private far = 0;
  constructor(private field: RingField) {}
  along(p: Vector3, dx: number, dz: number, far: number): void { (this.many = 0), (this.x = p.x), (this.y = p.y), (this.z = p.z), (this.dx = dx), (this.dz = dz), (this.far = far); }
  /** How far a point `u` along the way is from the head. */
  at(u: number): number { return this.field.at(this.x + this.dx * u, this.y, this.z + this.dz * u) + SINK; }
  /** Whether what `of` makes of that is over nought: of two, it may not make less of the greater. */
  over(u: number, of: (a: number) => number): boolean {
    const { of: known, field } = this, hair = 2 * HAIR, n = this.many * 3;
    let lo = -Infinity, hi = Infinity;
    for (let i = 0; i < n; i += 3) {
      const way = known[i + 2] * Math.abs(u - known[i]);
      (lo = Math.max(lo, known[i + 1] - way)), (hi = Math.min(hi, known[i + 1] + way));
    }
    if (of(lo - hair) > hair) return true;
    if (of(hi + hair) < -hair) return false;
    if (n < known.length) {
      const a = field.about(this.x + this.dx * u, this.y, this.z + this.dz * u, this.far) + SINK;
      (known[n] = u), (known[n + 1] = a), (known[n + 2] = field.steep), this.many++;
      if (of(a - hair) > hair) return true;
      if (of(a + hair) < -hair) return false;
    }
    return of(this.at(u)) > 0;
  }
}
