import { Vector3 } from 'three';
import { Skin, skinMirror } from './bones';
import { clamp, spow } from './math';

/**
 * A Tube is a parametric body segment: a stack of super-elliptic rings along a
 * straight axis. The body is drawn from tubes, and garments are drawn as
 * offset shells of the same tubes, so clothes always fit and always deform
 * exactly like the skin underneath them.
 *
 * Surface coordinates: t in [0,1] along the tube, theta around it.
 * Ring radii are [u+, u-, v+, v-] so front/back and inner/outer can differ.
 */
export interface TubeKeyDef {
  s: number; // station along the axis (reference metres)
  c: [number, number, number]; // ring centre
  r: number | [number, number] | [number, number, number, number];
  e?: number; // super-ellipse exponent (2 = ellipse, higher = boxier)
  eb?: number; // the same for the v- half alone (the back of a head), where it differs
}

export interface Ring {
  c: Vector3;
  r: Float64Array;
  e: number;
  /** The exponent of the v- half. */
  eb: number;
  s: number;
}

export const makeRing = (): Ring => ({ c: new Vector3(), r: new Float64Array(4), e: 2, eb: 2, s: 0 });

const CH = 9; // cx cy cz r0² r1² r2² r3² e eb
const _f = new Float64Array(CH);
const _ring = makeRing();
const _ringA = makeRing();
const _ringB = makeRing();
const _a = new Vector3();
const _b = new Vector3();
const _c = new Vector3();
const _d = new Vector3();

export class Tube {
  readonly n: number;
  readonly st: Float64Array;
  private data: Float64Array;
  private tang: Float64Array;
  readonly s0: number;
  readonly s1: number;
  readonly length: number;
  readonly poleStart: boolean;
  readonly poleEnd: boolean;
  /** Named landmarks, as t values. */
  marks: Record<string, number> = {};
  /** A shape laid over the rings: it moves a ring's point to where the surface is (the bust on the torso). */
  relief?: (p: Vector3) => void;

  constructor(
    public name: string,
    public axis: Vector3,
    public u: Vector3,
    public v: Vector3,
    public keys: TubeKeyDef[],
    marksS: Record<string, number>,
    public skinAt: (s: number, out: Skin) => Skin,
    /** Run the rings together with no jump in how fast the surface turns (a head: any such jump is a line across a face under a light). */
    public smooth = false,
  ) {
    const n = (this.n = keys.length);
    this.st = new Float64Array(n);
    this.data = new Float64Array(n * CH);
    this.tang = new Float64Array(n * CH);
    for (let i = 0; i < n; i++) {
      const k = keys[i];
      this.st[i] = k.s;
      const r = typeof k.r === 'number' ? [k.r, k.r, k.r, k.r] : k.r.length === 2 ? [k.r[0], k.r[0], k.r[1], k.r[1]] : k.r;
      const o = i * CH;
      this.data[o] = k.c[0];
      this.data[o + 1] = k.c[1];
      this.data[o + 2] = k.c[2];
      for (let q = 0; q < 4; q++) this.data[o + 3 + q] = r[q] * r[q];
      this.data[o + 7] = k.e ?? 2;
      this.data[o + 8] = k.eb ?? k.e ?? 2;
    }
    this.s0 = this.st[0];
    this.s1 = this.st[n - 1];
    this.length = this.s1 - this.s0;
    this.poleStart = this.data[3] === 0 && this.data[5] === 0;
    this.poleEnd = this.data[(n - 1) * CH + 3] === 0 && this.data[(n - 1) * CH + 5] === 0;
    // Monotone (PCHIP) tangents: smooth, and never overshoot a key.
    for (let ch = 0; ch < CH; ch++) {
      for (let i = 0; i < n; i++) {
        const v = (j: number) => this.data[j * CH + ch];
        let m: number;
        if (i === 0) m = (v(1) - v(0)) / (this.st[1] - this.st[0]);
        else if (i === n - 1) m = (v(n - 1) - v(n - 2)) / (this.st[n - 1] - this.st[n - 2]);
        else {
          const h0 = this.st[i] - this.st[i - 1];
          const h1 = this.st[i + 1] - this.st[i];
          const d0 = (v(i) - v(i - 1)) / h0;
          const d1 = (v(i + 1) - v(i)) / h1;
          if (d0 * d1 <= 0) m = 0;
          else {
            const w1 = 2 * h1 + h0;
            const w2 = h1 + 2 * h0;
            m = (w1 + w2) / (w1 / d0 + w2 / d1);
          }
        }
        this.tang[i * CH + ch] = m;
      }
    }
    // The same curve as a spline: its bend is continuous as well as its slope. Not at the ends, where a tube closes
    // over a pole and a spline would swing wide of the rings.
    if (smooth && n > 6) {
      const h = (i: number) => this.st[i + 1] - this.st[i];
      const a = new Float64Array(n), b = new Float64Array(n), M = new Float64Array(n);
      for (let ch = 0; ch < CH; ch++) {
        const v = (j: number) => this.data[j * CH + ch];
        // (second derivatives, none at either end: the usual three-term system, solved down and back up)
        for (let i = 1; i < n - 1; i++) {
          const d = 2 * (h(i - 1) + h(i)) - h(i - 1) * (i > 1 ? a[i - 1] : 0);
          a[i] = h(i) / d;
          b[i] = (6 * ((v(i + 1) - v(i)) / h(i) - (v(i) - v(i - 1)) / h(i - 1)) - h(i - 1) * (i > 1 ? b[i - 1] : 0)) / d;
        }
        M[n - 1] = 0;
        for (let i = n - 2; i >= 1; i--) M[i] = b[i] - a[i] * M[i + 1];
        M[0] = 0;
        for (let i = 3; i < n - 3; i++) this.tang[i * CH + ch] = (v(i + 1) - v(i)) / h(i) - (h(i) * (2 * M[i] + M[i + 1])) / 6;
      }
    }
    for (const k in marksS) this.marks[k] = this.tOf(marksS[k]);
  }

  tOf(s: number): number {
    return (s - this.s0) / this.length;
  }
  sOf(t: number): number {
    return this.s0 + t * this.length;
  }
  /** t of a named landmark, plus an optional offset in reference metres. */
  m(name: string, ds = 0): number {
    const t = this.marks[name];
    if (t === undefined) throw new Error(`Tube ${this.name} has no mark "${name}"`);
    return clamp(t + ds / this.length, 0, 1);
  }

  ring(t: number, out: Ring = _ring): Ring {
    const s = this.s0 + clamp(t, 0, 1) * this.length;
    const st = this.st;
    let i = 0;
    while (i < this.n - 2 && s > st[i + 1]) i++;
    const h = st[i + 1] - st[i];
    const x = (s - st[i]) / h;
    const x2 = x * x;
    const x3 = x2 * x;
    const h00 = 2 * x3 - 3 * x2 + 1;
    const h10 = (x3 - 2 * x2 + x) * h;
    const h01 = -2 * x3 + 3 * x2;
    const h11 = (x3 - x2) * h;
    const o0 = i * CH;
    const o1 = o0 + CH;
    const d = this.data;
    const m = this.tang;
    // (asked for every vertex of every shell: no closure here)
    const f = _f;
    for (let ch = 0; ch < CH; ch++) f[ch] = h00 * d[o0 + ch] + h10 * m[o0 + ch] + h01 * d[o1 + ch] + h11 * m[o1 + ch];
    out.c.set(f[0], f[1], f[2]);
    for (let q = 0; q < 4; q++) out.r[q] = Math.sqrt(Math.max(0, f[3 + q]));
    out.e = f[7];
    out.eb = f[8];
    out.s = s;
    return out;
  }

  /** Point on a ring. */
  static ringPoint(ring: Ring, u: Vector3, v: Vector3, theta: number, out: Vector3): Vector3 {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const p = 2 / (s >= 0 ? ring.e : ring.eb);
    const a = (c >= 0 ? ring.r[0] : ring.r[1]) * spow(c, p);
    const b = (s >= 0 ? ring.r[2] : ring.r[3]) * spow(s, p);
    return out.copy(ring.c).addScaledVector(u, a).addScaledVector(v, b);
  }

  /** Point of the surface on a ring of this tube: the ring's own point, and whatever relief lies over it. */
  point(ring: Ring, theta: number, out: Vector3): Vector3 {
    Tube.ringPoint(ring, this.u, this.v, theta, out);
    if (this.relief) this.relief(out);
    return out;
  }

  pos(t: number, theta: number, out: Vector3): Vector3 {
    return this.point(this.ring(t, _ring), theta, out);
  }

  /** Surface point and outward unit normal. */
  surf(t: number, theta: number, outP: Vector3, outN: Vector3): void {
    const et = 2e-3;
    const eh = 4e-3;
    const ring = this.ring(t, _ring);
    this.point(ring, theta, outP);
    this.point(ring, theta + eh, _a);
    this.point(ring, theta - eh, _b);
    const t0 = Math.max(0, t - et);
    const t1 = Math.min(1, t + et);
    this.point(this.ring(t0, _ringA), theta, _c);
    this.point(this.ring(t1, _ringB), theta, _d);
    _a.sub(_b); // d/dtheta
    _d.sub(_c); // d/dt
    outN.crossVectors(_a, _d);
    const len = outN.length();
    const radial = _b.copy(outP).sub(ring.c);
    if (len < 1e-10 || radial.lengthSq() < 1e-10) {
      // At a pole: the normal is the axis, pointing away from the tube body.
      outN.copy(this.axis).multiplyScalar(t < 0.5 ? -1 : 1);
      return;
    }
    outN.multiplyScalar(1 / len);
    if (outN.dot(radial) < 0) outN.negate();
  }

  skin(t: number, out: Skin): Skin {
    return this.skinAt(this.sOf(clamp(t, 0, 1)), out);
  }

  /**
   * Row positions between two t values: every key in range is hit exactly and
   * rounded ends get denser rows so domes stay smooth.
   */
  stations(from: number, to: number, density: number | ((t: number) => number)): number[] {
    const out: number[] = [from];
    const cuts: number[] = [from];
    for (let i = 0; i < this.n; i++) {
      const t = this.tOf(this.st[i]);
      if (t > from + 1e-4 && t < to - 1e-4) cuts.push(t);
    }
    cuts.push(to);
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i];
      const b = cuts[i + 1];
      const startPole = this.poleStart && a <= 1e-6;
      const endPole = this.poleEnd && b >= 1 - 1e-6;
      const dens = typeof density === 'function' ? density((a + b) / 2) : density;
      let n = Math.max(1, Math.round((b - a) * dens));
      if (startPole || endPole) n = Math.max(3, n + 1);
      for (let j = 1; j <= n; j++) {
        let k = j / n;
        if (startPole) k = k * k;
        else if (endPole) k = 1 - (1 - k) * (1 - k);
        out.push(a + (b - a) * k);
      }
    }
    return out;
  }

  /** Mirror across the YZ plane (left ↔ right). */
  mirror(name: string): Tube {
    const swapU = Math.abs(this.u.x) > 0.5;
    const swapV = Math.abs(this.v.x) > 0.5;
    const keys = this.keys.map((k) => {
      const r = typeof k.r === 'number' ? [k.r, k.r, k.r, k.r] : k.r.length === 2 ? [k.r[0], k.r[0], k.r[1], k.r[1]] : [...k.r];
      if (swapU) [r[0], r[1]] = [r[1], r[0]];
      if (swapV) [r[2], r[3]] = [r[3], r[2]];
      return { s: k.s, c: [-k.c[0], k.c[1], k.c[2]] as [number, number, number], r: r as [number, number, number, number], e: swapV ? (k.eb ?? k.e) : k.e, eb: swapV ? k.e : k.eb };
    });
    const axis = this.axis.clone();
    axis.x = -axis.x;
    const src = this.skinAt;
    const t = new Tube(name, axis, this.u, this.v, keys, {}, (s, out) => skinMirror(out, src(s, out)), this.smooth);
    t.marks = { ...this.marks };
    const relief = this.relief;
    if (relief)
      t.relief = (p) => {
        p.x = -p.x;
        relief(p);
        p.x = -p.x;
      };
    return t;
  }
}
