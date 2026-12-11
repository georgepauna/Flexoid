import { Vector3 } from 'three';
import { addGrid, Sink, UV_UNIT } from '../core/builder';
import { BONE_COUNT, BONE_INDEX, BoneName, FingerName, Skin } from '../core/bones';
import { clamp, lerp, smoothstep } from '../core/math';
import { Rig } from '../core/rig';
import { makeRing } from '../core/tube';
import { Ctx } from '../parts/types';

/**
 * The bare hand: one skin from the wrist to the fingertips, modelled the way a hand is modelled by hand. A coarse cage
 * (a ring of twenty round the palm that parts into four fingers of eight at the webs, a thumb let out of its side
 * over the ball of the thumb, three loops at every joint) is smoothed once into the surface. The wrist end is the
 * palm tube of the rig, so the forearm meets it as it always did; a glove draws its own hand over that tube.
 *
 * A coarse build (`HAND_FINE`) has the same fingers as grids of their own, on the palm tube: the game build thins a
 * figure by taking rows and columns out, and a cage has none to take.
 */
export const HAND_FINE = 0.85;

/**
 * The form of a finger: its axes, and its cross-section `s` metres from the knuckle as half its width, how far its
 * back stands above the line of its bones and how far its pad hangs below. The back of a finger is up; a thumb's is
 * turned half way to the side, its pad to the palm.
 */
export interface FingerForm {
  name: FingerName;
  base: Vector3;
  dir: Vector3;
  up: Vector3;
  side: Vector3;
  r: number;
  len: [number, number, number];
  total: number;
  at(s: number): [number, number, number];
  /** The point on its skin `s` along and at the angle `a` round it (0 the back, pi the pad, a quarter turn its side towards the thumb), `lift` metres off. */
  on(s: number, a: number, lift?: number, out?: Vector3): Vector3;
}
// squarer than round: a finger has a back, two sides and a pad
const FINGER_SQUARE = 2.5;
// a coarse build's: thinned to its four corners (`fingerGrid`) a finger is the box inside its form, and that of a round one is a blade
const COARSE_SQUARE = 4.5;
// how far under the palm tube's skin the root of a coarse finger keeps, in finger radii
const ROOT_UNDER = 0.35;
export function fingerForm(rig: Rig, name: FingerName, sgn: number, fit = false, under?: (s: number) => [number, number], square = FINGER_SQUARE): FingerForm {
  const L = rig.fingers[name], [l0, l1, l2] = L.len, r = L.radius, total = l0 + l1 + l2, isThumb = name === 'Thumb';
  const base = L.base.clone(), dir = L.dir.clone();
  base.x *= sgn;
  dir.x *= sgn;
  const up = isThumb ? new Vector3(-0.3 * sgn, 0.6, 0.74) : new Vector3(0, 1, 0);
  up.addScaledVector(dir, -up.dot(dir)).normalize();
  const side = new Vector3().crossVectors(dir, up).multiplyScalar(sgn).normalize();
  // [where, half width, back, pad], the last three in finger radii
  const K: [number, number, number, number][] = isThumb
    ? [
        // the ball of the thumb, which the palm's own skin runs into
        [0.24 * l0, 1.4, 1.05, 1.5], [0.6 * l0, 1.3, 1.02, 1.6], [0.96 * l0, 1.06, 1.06, 1.1],
        [l0 + 0.3 * r, 1.04, 1.14, 0.94], [l0 + 0.5 * l1, 0.84, 0.82, 0.98], [l0 + l1 - 0.55 * r, 0.86, 0.84, 0.84],
        [l0 + l1, 0.98, 1.0, 0.78], [l0 + l1 + 0.34 * l2, 0.96, 0.78, 1.02], [l0 + l1 + 0.66 * l2, 0.9, 0.7, 0.98], [total - 0.8 * r, 0.76, 0.6, 0.84],
      ]
    : [
        // the knuckle stands out of the back of the hand, with a pad under it on the palm; the fingers part at the web
        [-2 * r, 1.0, 1.62, 1.34], [-1.0 * r, 1.04, 1.8, 1.62], [-0.1 * r, 1.08, 2.02, 1.72], [1.25 * r, 1.02, 1.1, 1.0], [0.5 * l0 + 0.3 * r, 0.94, 0.88, 1.08], [l0 - 0.75 * r, 0.93, 0.9, 0.88],
        [l0, 1.08, 1.2, 0.78], [l0 + 0.75 * r, 0.9, 0.88, 0.86], [l0 + 0.5 * l1, 0.84, 0.78, 0.98], [l0 + l1 - 0.6 * r, 0.84, 0.8, 0.8],
        [l0 + l1, 0.94, 0.96, 0.72], [l0 + l1 + 0.32 * l2, 0.84, 0.72, 0.98], [l0 + l1 + 0.64 * l2, 0.78, 0.64, 0.94], [total - 0.8 * r, 0.66, 0.54, 0.78],
      ];
  // under a glove that leaves the fingers bare, nothing stands further out than the hand the glove is cut for
  if (fit)
    for (const k of K)
      if (k[0] < (isThumb ? 0.98 : 0.9) * l0) {
        const knuckle = !isThumb && k[0] < 0;
        k[1] = Math.min(k[1], knuckle ? 1.08 : isThumb ? 0.98 : 1);
        k[2] = Math.min(k[2], knuckle ? 1.5 : isThumb ? 0.98 : 1.02);
        k[3] = Math.min(k[3], knuckle ? 1.45 : isThumb ? 0.98 : 1.02);
      }
  // on the palm tube of a coarse build (`under`: how far the tube's back and its underside stand off the finger's line) a
  // root keeps under the tube's skin by what thinning takes off that: a knuckle that stands out of a palm thinned to a
  // plate is a thorn on the back of the hand, and more of one when the finger closes
  if (under && !isThumb) for (const k of K) if (k[0] < 0) ((over) => ((k[2] = Math.min(k[2], Math.max(0.8, over[0] / r - ROOT_UNDER))), (k[3] = Math.min(k[3], Math.max(0.8, over[1] / r - ROOT_UNDER)))))(under(k[0]));
  const tc = total - 0.8 * r, last = K[K.length - 1];
  const at = (s: number): [number, number, number] => {
    if (s <= K[0][0]) return [K[0][1] * r, K[0][2] * r, K[0][3] * r];
    for (let i = 1; i < K.length; i++)
      if (s <= K[i][0]) {
        const a = K[i - 1], b = K[i], u = smoothstep(a[0], b[0], s);
        return [(a[1] + (b[1] - a[1]) * u) * r, (a[2] + (b[2] - a[2]) * u) * r, (a[3] + (b[3] - a[3]) * u) * r];
      }
    // the round of the tip
    const k = Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(1, (s - tc) / (0.8 * r)), 2)));
    return [last[1] * r * k, last[2] * r * k, last[3] * r * k];
  };
  const pw = 2 / square;
  const on = (s: number, a: number, lift = 0, out = new Vector3()): Vector3 => {
    const [w, top, pad] = at(s), ca = Math.cos(a), sa = Math.sin(a);
    const y = (ca >= 0 ? top + lift : -(pad + lift)) * Math.pow(Math.abs(ca), pw), z = (w + lift) * Math.sign(sa) * Math.pow(Math.abs(sa), pw);
    return out.copy(base).addScaledVector(dir, s).addScaledVector(up, y).addScaledVector(side, z);
  };
  return { name, base, dir, up, side, r, len: L.len, total, at, on };
}

const blend = (parts: [Skin, number][]): Skin => {
  const out = new Float32Array(BONE_COUNT);
  for (const [s, k] of parts) for (let b = 0; b < BONE_COUNT; b++) out[b] += s[b] * k;
  return out;
};

/**
 * A cage of polygons, rounded into a surface by one step of Catmull and Clark's subdivision, points and their weights
 * alike. The step draws every point in towards its neighbours, which takes the knuckles off a hand: `keep` gives that
 * much of it back, to the point and to the new points round it, so the surface runs through the cage and not inside it.
 */
export class Cage {
  p: Vector3[] = [];
  w: Skin[] = [];
  f: number[][] = [];
  add(p: Vector3, w: Skin): number {
    this.p.push(p.clone());
    this.w.push(w);
    return this.p.length - 1;
  }
  face(...v: number[]): void {
    this.f.push(v);
  }

  /** Every face wound the same way round, and that way outwards. */
  orient(): this {
    const N = this.p.length, key = (a: number, b: number) => (a < b ? a * N + b : b * N + a);
    const at = new Map<number, number[]>();
    this.f.forEach((f, i) => f.forEach((a, k) => ((e) => (at.get(e) ?? at.set(e, []).get(e)!).push(i))(key(a, f[(k + 1) % f.length]))));
    const goes = (f: number[], a: number, b: number) => f.some((v, k) => v === a && f[(k + 1) % f.length] === b);
    const seen = new Uint8Array(this.f.length);
    for (let s = 0; s < this.f.length; s++) {
      if (seen[s]) continue;
      seen[s] = 1;
      for (const todo = [s]; todo.length; ) {
        const f = this.f[todo.pop()!];
        f.forEach((a, k) => {
          const b = f[(k + 1) % f.length];
          for (const j of at.get(key(a, b))!) {
            if (seen[j]) continue;
            seen[j] = 1;
            if (goes(this.f[j], a, b)) this.f[j].reverse();
            todo.push(j);
          }
        });
      }
    }
    // (six times its volume, from fans of every face)
    let vol = 0;
    const x = new Vector3();
    for (const f of this.f) for (let k = 1; k + 1 < f.length; k++) vol += x.crossVectors(this.p[f[k]], this.p[f[k + 1]]).dot(this.p[f[0]]);
    if (vol < 0) for (const f of this.f) f.reverse();
    return this;
  }

  smooth(keep = 0): Cage {
    const out = new Cage(), N = this.p.length, key = (a: number, b: number) => (a < b ? a * N + b : b * N + a);
    const mean = (ids: number[], from: Cage): [Vector3, Skin] => {
      const p = new Vector3();
      for (const i of ids) p.add(from.p[i]);
      return [p.divideScalar(ids.length), blend(ids.map((i) => [from.w[i], 1 / ids.length]))];
    };
    // a point for every face
    const facePt = this.f.map((f) => out.add(...mean(f, this)));
    const edges = new Map<number, { a: number; b: number; faces: number[]; pt: number }>();
    const around: { faces: number[]; edges: number[] }[] = this.p.map(() => ({ faces: [], edges: [] }));
    this.f.forEach((f, i) =>
      f.forEach((a, k) => {
        const b = f[(k + 1) % f.length], e = key(a, b);
        if (!edges.has(e)) edges.set(e, { a, b, faces: [], pt: -1 }), around[a].edges.push(e), around[b].edges.push(e);
        edges.get(e)!.faces.push(i);
        around[a].faces.push(i);
      }),
    );
    // one for every edge: the middle of its ends and of the two faces' points
    for (const e of edges.values()) {
      const mid = this.p[e.a].clone().add(this.p[e.b]).multiplyScalar(0.5), w: [Skin, number][] = [[this.w[e.a], 0.5], [this.w[e.b], 0.5]];
      if (e.faces.length === 2) {
        mid.multiplyScalar(0.5).addScaledVector(out.p[facePt[e.faces[0]]], 0.25).addScaledVector(out.p[facePt[e.faces[1]]], 0.25);
        e.pt = out.add(mid, blend([[this.w[e.a], 0.25], [this.w[e.b], 0.25], [out.w[facePt[e.faces[0]]], 0.25], [out.w[facePt[e.faces[1]]], 0.25]]));
      } else e.pt = out.add(mid, blend(w));
    }
    // and every point moved towards its neighbours
    const moved = this.p.map((p, i) => {
      const { faces, edges: es } = around[i], n = es.length;
      if (n < 3 || faces.length !== n) return out.add(p, this.w[i]);
      const q = new Vector3(), r = new Vector3(), qw: [Skin, number][] = [], k = 1 / n;
      for (const f of faces) q.addScaledVector(out.p[facePt[f]], k / n), qw.push([out.w[facePt[f]], k / n]);
      for (const e of es) {
        const o = edges.get(e)!, other = o.a === i ? o.b : o.a;
        r.addScaledVector(this.p[other], k / n).addScaledVector(p, k / n);
        qw.push([this.w[other], k / n], [this.w[i], k / n]);
      }
      return out.add(q.add(r).addScaledVector(p, (n - 3) / n), blend([...qw, [this.w[i], (n - 3) / n]]));
    });
    if (keep > 0) {
      const back = this.p.map((p, i) => p.clone().sub(out.p[moved[i]]).multiplyScalar(keep));
      back.forEach((d, i) => out.p[moved[i]].add(d));
      for (const e of edges.values()) out.p[e.pt].addScaledVector(back[e.a], 0.5).addScaledVector(back[e.b], 0.5);
      this.f.forEach((f, i) => f.forEach((v) => out.p[facePt[i]].addScaledVector(back[v], 1 / f.length)));
    }
    this.f.forEach((f, i) =>
      f.forEach((a, k) => {
        const next = f[(k + 1) % f.length], prev = f[(k + f.length - 1) % f.length];
        out.face(moved[a], edges.get(key(a, next))!.pt, facePt[i], edges.get(key(prev, a))!.pt);
      }),
    );
    return out;
  }

  /** Into a mesh, with smooth normals; `mirror` for the other side of the body. */
  emit(sink: Sink, mirror: boolean): void {
    const n = this.p.map(() => new Vector3()), a = new Vector3(), b = new Vector3();
    for (const f of this.f) {
      // (Newell's: the normal of a polygon that need not be flat)
      a.set(0, 0, 0);
      f.forEach((v, k) => {
        const p = this.p[v], q = this.p[f[(k + 1) % f.length]];
        a.x += (p.y - q.y) * (p.z + q.z);
        a.y += (p.z - q.z) * (p.x + q.x);
        a.z += (p.x - q.x) * (p.y + q.y);
      });
      for (const v of f) n[v].add(a);
    }
    const base = sink.count;
    this.p.forEach((p, i) => {
      const m = n[i].normalize();
      a.copy(p);
      b.copy(m);
      if (mirror) (a.x = -a.x), (b.x = -b.x);
      // real-size skin, laid on from above and from below
      const flat = Math.abs(m.y) >= Math.abs(m.z);
      sink.vertex(a, b, p.x / UV_UNIT, (flat ? p.z : p.y) / UV_UNIT, this.w[i]);
    });
    for (const f of this.f) {
      // (a quad that is not flat is folded along its shorter diagonal)
      const o = f.length === 4 && this.p[f[1]].distanceToSquared(this.p[f[3]]) < this.p[f[0]].distanceToSquared(this.p[f[2]]) ? 1 : 0;
      for (let k = 1; k + 1 < f.length; k++) {
        const [x, y, z] = [f[o], f[(o + k) % f.length], f[(o + k + 1) % f.length]];
        mirror ? sink.idx.push(base + x, base + z, base + y) : sink.idx.push(base + x, base + y, base + z);
      }
    }
  }
}

const FOUR = ['Index', 'Middle', 'Ring', 'Little'] as const;
// how much of the cage's own form the smoothing leaves
export const KEEP = 0.85;

/**
 * A finger as a grid of its own, from inside the palm to a round end: `cols` round it (four, eight, twelve), `skin` by
 * how far along. Thinned by what each line costs alone, a finger loses its tip first and then its sides, and is a
 * thorn. So the ring before its tip stays (`Sink.frame`: it is the end of the whole finger), and its four corners,
 * which its columns start at, stay in a build that shows a thing `reads` metres across (`Sink.forms`: they are its
 * width): what is left of it there is a box with a blunt end, as wide as the finger nearly.
 */
export function fingerGrid(sink: Sink, f: FingerForm, cols: number, skin: (s: number) => Skin, reads = 0): void {
  const [l0, l1, l2] = f.len, r = f.r, tc = f.total - 0.8 * r, thumb = f.name === 'Thumb';
  const at = thumb
    ? [-0.9 * r, -0.3 * r, 0.24 * l0, 0.6 * l0, 0.96 * l0, l0 + 0.3 * r, l0 + 0.5 * l1, l0 + l1 - 0.55 * r]
    : [-1.7 * r, -1.1 * r, -0.1 * r, 1.25 * r, 0.5 * l0 + 0.3 * r, l0 - 0.75 * r, l0, l0 + 0.75 * r, l0 + 0.5 * l1, l0 + l1 - 0.6 * r];
  at.push(l0 + l1, l0 + l1 + 0.34 * l2, l0 + l1 + 0.66 * l2, tc, tc + 0.42 * r, tc + 0.7 * r, tc + 0.8 * r);
  const n = at.length, P = new Float32Array(n * cols * 3), H = new Float32Array(n * cols * 3), p = new Vector3(), mid = new Vector3();
  at.forEach((s, i) => {
    // (both ends close in a point: the one inside the hand, the other the fingertip; they face as the rows next to them)
    const near = at[Math.min(Math.max(i, 1), n - 2)];
    mid.copy(f.base).addScaledVector(f.dir, near);
    for (let j = 0; j < cols; j++) {
      const a = (j / cols + 0.125) * 2 * Math.PI, o = (i * cols + j) * 3;
      f.on(near, a, 0, p).sub(mid);
      H[o] = p.x; H[o + 1] = p.y; H[o + 2] = p.z;
      i === 0 ? p.copy(f.base).addScaledVector(f.dir, s) : f.on(s, a, 0, p);
      P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z;
    }
  });
  const skins = at.map(skin);
  const g = sink.grids.length / 3;
  addGrid(sink, n, cols, P, (i) => skins[i], { closed: true, hint: H });
  for (let k = 1; k < 4; k++) sink.forms.push(g, 1, (k * cols) / 4, reads);
  sink.frame.push(g, 0, n - 3);
}
// the rows of the palm: two of wrist inside the forearm, four over the back of the hand (as shares of the way to the knuckles), then behind the knuckles, on them, and at the webs (in finger radii from the knuckle)
const PALM_ROWS = [0.13, 0.48, 0.82, 0.93], KNUCKLE_ROWS: [number, number, number, number][] = [[-1.3, 0.5, 0.25, 40], [-0.1, 0.92, 0.7, 44], [1.25, 1, 1, 52]];

/**
 * The bare hand of one side, and its nails in a channel of their own (none with `nails` null). `fit` is for a hand
 * with a glove on that leaves the fingers bare: no pads, cords or knuckles that would come through it.
 */
export function bareHand(c: Ctx, channel: string, nails: string | null, side: 'L' | 'R', fit = false): void {
  const rig = c.rig, tube = rig.tubes.handL, hd = rig.dims.handLen / 0.172, wx = rig.dims.wristX, P = side === 'L' ? 'Left' : 'Right';
  // built as the left hand, in the rig's space, and mirrored for the right
  const bone = (n: string) => BONE_INDEX[(P + n) as BoneName];
  const only = (b: number): Skin => {
    const w = new Float32Array(BONE_COUNT);
    w[b] = 1;
    return w;
  };
  const hand = only(bone('Hand'));
  const F = FOUR.map((n) => fingerForm(rig, n, 1, fit)), T = fingerForm(rig, 'Thumb', 1, fit);
  const fingerSkin = (f: FingerForm, s: number, back: number): Skin => {
    const [l0, l1] = f.len, r = f.r, w = new Float32Array(BONE_COUNT);
    // (under a glove the skin turns at the knuckle where the glove's own pieces do)
    const a = f.name === 'Thumb' ? smoothstep(0.08 * l0, 0.45 * l0, s) : fit ? smoothstep(-0.5 * r, 0.4 * r, s) : lerp(smoothstep(-0.95 * r, 0.45 * r, s), smoothstep(-0.2 * r, 1.3 * r, s), back);
    const b = smoothstep(l0 - (f.name === 'Thumb' ? 0.35 : 0.7) * r, l0 + 0.7 * r, s), d = smoothstep(l0 + l1 - 0.6 * r, l0 + l1 + 0.6 * r, s);
    w[bone('Hand')] = 1 - a;
    w[bone(f.name + 'Proximal')] = a * (1 - b);
    w[bone(f.name + 'Intermediate')] = a * b * (1 - d);
    w[bone(f.name + 'Distal')] = a * b * d;
    return w;
  };
  // how big a finger reads, and its nail (reference metres): the middle finger's width and the length of its nail for all five, so that a hand is of one kind
  const long = clamp(rig.params.nails, 0, 1), mid = rig.fingers.Middle;
  const reads = 2 * mid.radius, nailReads = (1 - NAIL_FROM) * mid.len[2] + (2.1 * long - 0.2) * mid.radius;
  const digits = (): void => {
    if (nails) for (const name of ['Thumb', ...FOUR] as FingerName[]) fingerNail(c, nails, fingerForm(rig, name, side === 'L' ? 1 : -1, fit, undefined, c.detail < HAND_FINE ? COARSE_SQUARE : undefined), bone(name + 'Distal'), long, nailReads);
  };
  if (c.detail < HAND_FINE) {
    // the coarse hand: its fingers on the palm tube, which the body draws
    for (const name of ['Thumb', ...FOUR] as FingerName[]) {
      const own = name === 'Thumb' ? T : F[FOUR.indexOf(name as (typeof FOUR)[number])];
      const f = fingerForm(rig, name, side === 'L' ? 1 : -1, true, (s) => {
        // (measured on the left hand, as everything here is built)
        const x = own.base.x + own.dir.x * s, y = own.base.y + own.dir.y * s, z = own.base.z + own.dir.z * s, ring = tube.ring(tube.tOf(x), makeRing());
        const zeta = clamp((z - ring.c.z) / (z >= ring.c.z ? ring.r[0] : ring.r[1]), -0.97, 0.97), k = (e: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(zeta), e)), 1 / e);
        return [ring.c.y + ring.r[2] * k(ring.e) - y, y - (ring.c.y - ring.r[3] * k(ring.eb))];
      }, COARSE_SQUARE);
      fingerGrid(c.m(channel), f, 4 * Math.max(2, Math.round(4 * c.detail)), (s) => fingerSkin(own, s, 0.5), reads);
    }
    return digits();
  }
  const cage = new Cage(), ring = makeRing(), p = new Vector3(), q = new Vector3();
  // a point of the palm tube: `zeta` across it (1 the thumb's edge, -1 the little finger's), on its back or underneath
  const onPalm = (x: number, zeta: number, top: boolean, out: Vector3, ridge = false): Vector3 => {
    tube.ring(tube.tOf(x), ring);
    const e = top ? ring.e : ring.eb, k = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(zeta), e)), 1 / e);
    out.set(x, ring.c.y + (top ? ring.r[2] : -ring.r[3]) * k, ring.c.z + zeta * (zeta >= 0 ? ring.r[0] : ring.r[1]));
    // the pads of the palm: the ball of the thumb, the heel under the little finger, and the hollow between
    if (fit) return out;
    if (!top) {
      const u = (x - wx) / hd, g = (t: number) => Math.exp(-t * t), on = smoothstep(wx - 0.004, wx + 0.014 * hd, x) * (1 - smoothstep(0.82, 1, Math.abs(zeta)));
      out.y += on * hd * (-0.011 * g((u - 0.036) / 0.03) * g((zeta - 0.56) / 0.5) - 0.008 * g((u - 0.03) / 0.03) * g((zeta + 0.74) / 0.42) + 0.004 * g((u - 0.06) / 0.022) * g(zeta / 0.5));
    } else {
      // the back of the hand: a cord to each knuckle, and a furrow between
      const u = (x - wx) / hd;
      out.y += hd * (smoothstep(0.02, 0.07, u) * (ridge ? 0.0013 : -0.0009) + 0.0016 * smoothstep(0.05, 0.08, u));
    }
    return out;
  };
  // the twenty columns round the palm: nine over the back (corner, finger, corner, …), the little finger's edge, nine underneath, the thumb's edge
  tube.ring(tube.tOf(wx + 0.075 * hd), ring);
  const cz = ring.c.z, zr = [ring.r[0], ring.r[1]], zetaOf = (z: number) => clamp((z - cz) / (z >= cz ? zr[0] : zr[1]), -0.97, 0.97);
  const edge = (f: number, way: number) => F[f].base.z + way * F[f].at(0)[0];
  const zeta: number[] = [];
  for (let f = 0; f < 4; f++) zeta.push(zetaOf(f ? (edge(f - 1, -1) + edge(f, 1)) / 2 : edge(0, 0.8)), zetaOf(F[f].base.z));
  zeta.push(zetaOf(edge(3, -0.8)));
  const COLS = 20, TOP = (k: number) => k, BOTTOM = (k: number) => 18 - k, LITTLE = 9, THUMB = 19;
  // a column's point where the fingers give the form: `s` in finger radii from the knuckle, corners at `deg` round
  const formed = (col: number, k: number, deg: number, out: Vector3): Vector3 => {
    const A = (deg * Math.PI) / 180, top = col < LITTLE, i = top ? col : 18 - col;
    if (col === THUMB) return F[0].on(k * F[0].r, Math.PI / 2, 0, out);
    if (col === LITTLE) return F[3].on(k * F[3].r, -Math.PI / 2, 0, out);
    const f = i >> 1, a = top ? A : Math.PI - A;
    if (i & 1) return F[f].on(k * F[f].r, top ? 0 : Math.PI, 0, out);
    if (i === 0) return F[0].on(k * F[0].r, a, 0, out);
    if (i === 8) return F[3].on(k * F[3].r, -a, 0, out);
    return F[f - 1].on(k * F[f - 1].r, -a, 0, out).add(F[f].on(k * F[f].r, a, 0, q)).multiplyScalar(0.5);
  };
  const zetaAt = (col: number) => (col === THUMB ? 1 : col === LITTLE ? -1 : zeta[col < LITTLE ? col : 18 - col]);
  const rows: number[][] = [];
  const far = Array.from({ length: COLS }, (_, col) => formed(col, KNUCKLE_ROWS[0][0], KNUCKLE_ROWS[0][3], p).x);
  for (let i = 0; i < 2 + PALM_ROWS.length + KNUCKLE_ROWS.length; i++) {
    const row: number[] = [];
    for (let col = 0; col < COLS; col++) {
      const top = col < LITTLE, side = col === LITTLE || col === THUMB;
      if (i < 2 + PALM_ROWS.length) {
        onPalm(i < 2 ? wx - (i ? 0.004 : 0.024) : wx + PALM_ROWS[i - 2] * (far[col] - wx), zetaAt(col), top, p, top && !!(col & 1));
        // (the middle of the hole the thumb comes out of)
        if (i === 3 && col === BOTTOM(0)) { row.push(-1); continue; }
        // (the edge the thumb leaves under runs down from the back of the hand onto the thumb's own)
        if (col === THUMB && i >= 2) p.y += hd * (fit ? 0.3 : 1) * [0.002, 0.0055, 0.005, 0.002][i - 2];
      } else {
        const [k, w, ws, deg] = KNUCKLE_ROWS[i - 2 - PALM_ROWS.length];
        formed(col, k, deg, p);
        p.lerp(onPalm(Math.min(p.x, wx + 0.1 * hd), zetaAt(col), top, q, top && !!(col & 1)), 1 - (side ? ws : w));
      }
      // at the webs the fingers have their own skin; behind that it is the hand's
      let skin = hand;
      if (i === rows.length && i === 1 + PALM_ROWS.length + KNUCKLE_ROWS.length) {
        const k = KNUCKLE_ROWS[KNUCKLE_ROWS.length - 1][0], n = top ? col : 18 - col, f = n >> 1, of = (g: number, back: number) => fingerSkin(F[g], k * F[g].r, back);
        skin = col === THUMB ? blend([[hand, 0.5], [of(0, 0.5), 0.5]]) : col === LITTLE ? blend([[hand, 0.5], [of(3, 0.5), 0.5]]) : n & 1 ? of(f, top ? 1 : 0) : n === 0 ? blend([[hand, 0.5], [of(0, 0.5), 0.5]]) : n === 8 ? blend([[hand, 0.5], [of(3, 0.5), 0.5]]) : blend([[hand, 0.5], [of(f - 1, 0.5), 0.25], [of(f, 0.5), 0.25]]);
      }
      row.push(cage.add(p, skin));
    }
    rows.push(row);
  }
  const hole = (i: number, col: number) => (i === 2 || i === 3) && (col === BOTTOM(1) || col === BOTTOM(0));
  for (let i = 0; i + 1 < rows.length; i++) for (let col = 0; col < COLS; col++) if (!hole(i, col)) cage.face(rows[i][col], rows[i][(col + 1) % COLS], rows[i + 1][(col + 1) % COLS], rows[i + 1][col]);
  // (the wrist's end is inside the forearm)
  cage.face(...rows[0]);

  // a finger from the ring it leaves the hand by: loops of eight, three at each joint, and a round end
  const web = rows[rows.length - 1], kw = KNUCKLE_ROWS[KNUCKLE_ROWS.length - 1][0];
  const between = [1, 2, 3].map((f) => {
    F[f - 1].on(kw * F[f - 1].r, -Math.PI / 2, 0, p).add(F[f].on(kw * F[f].r, Math.PI / 2, 0, q)).multiplyScalar(0.5);
    return cage.add(p, blend([[hand, 0.5], [fingerSkin(F[f - 1], kw * F[f - 1].r, 0.5), 0.25], [fingerSkin(F[f], kw * F[f].r, 0.5), 0.25]]));
  });
  // (a loop is `s` along the finger, or [s, lean, to]: aslant, further along by `lean` at the angle `to` round it and nearer by as much across from there)
  type Station = number | [number, number, number];
  const loopAt = (f: FingerForm, st: Station, k: number, out: Vector3): number => {
    const a = (k * Math.PI) / 4, s = typeof st === 'number' ? st : st[0] + st[1] * Math.cos(a - st[2]);
    f.on(s, a, 0, out);
    return s;
  };
  const grow = (f: FingerForm, from: number[], stations: Station[]) => {
    let last = from;
    const tc = f.total - 0.8 * f.r;
    for (const st of [...stations, tc, tc + 0.42 * f.r, tc + 0.7 * f.r]) {
      const loop: number[] = [];
      for (let k = 0; k < 8; k++) {
        const s = loopAt(f, st, k, p);
        loop.push(cage.add(p, fingerSkin(f, s, (Math.cos((k * Math.PI) / 4) + 1) / 2)));
      }
      for (let k = 0; k < 8; k++) cage.face(last[k], last[(k + 1) % 8], loop[(k + 1) % 8], loop[k]);
      last = loop;
    }
    cage.face(...last);
  };
  F.forEach((f, i) => {
    const [l0, l1, l2] = f.len, r = f.r;
    const from = [web[TOP(2 * i + 1)], web[TOP(2 * i)], i ? between[i - 1] : web[THUMB], web[BOTTOM(2 * i)], web[BOTTOM(2 * i + 1)], web[BOTTOM(2 * i + 2)], i < 3 ? between[i] : web[LITTLE], web[TOP(2 * i + 2)]];
    // (the first loop is close to the web, so the fingers part in a round and not in a cut)
    grow(f, from, [1.72 * r, 0.5 * l0 + 0.55 * r, l0 - 0.75 * r, l0, l0 + 0.75 * r, l0 + l1 - 0.6 * r, l0 + l1, l0 + l1 + 0.34 * l2, l0 + l1 + 0.66 * l2]);
  });
  // the thumb leaves by a hole in the underside of the palm's edge, over the ball of the thumb. Its first loops lie
  // aslant: on the wrist's side they begin low on the first bone, on the side of the fingers at its far end, where the
  // web is. The first is turned to lie as the hole's rim does.
  {
    const [l0, l1, l2] = T.len, r = T.r;
    const rim = [rows[2][BOTTOM(1)], rows[2][BOTTOM(0)], rows[2][THUMB], rows[3][THUMB], rows[4][THUMB], rows[4][BOTTOM(0)], rows[4][BOTTOM(1)], rows[3][BOTTOM(1)]];
    const goes = [0.1, 0.25, 0.3, 0.5, 0.3, 0.25, 0.1, 0.15], thumb = only(bone('ThumbProximal'));
    rim.forEach((v, k) => (cage.w[v] = blend([[hand, 1 - goes[k]], [thumb, goes[k]]])));
    // (the way round the thumb that the fingers are)
    const x = q.set(1, 0, 0).addScaledVector(T.dir, -T.dir.x), to = Math.atan2(x.dot(T.side), x.dot(T.up));
    // (a glove has no web: there the thumb leaves the hand as its sleeve leaves the palm)
    const first: Station = [0.62 * l0, (fit ? 0.08 : 0.42) * l0, to];
    let best = rim, least = Infinity;
    for (const way of [1, -1])
      for (let shift = 0; shift < 8; shift++) {
        const order = rim.map((_, k) => rim[(((way * k + shift) % 8) + 8) % 8]);
        let d = 0;
        order.forEach((v, k) => (loopAt(T, first, k, p), (d += cage.p[v].distanceToSquared(p))));
        if (d < least) (least = d), (best = order);
      }
    grow(T, best, [first, [l0 + 0.4 * r, (fit ? 0.2 : 0.6) * r, to], l0 + 0.5 * l1, l0 + l1 - 0.55 * r, l0 + l1, l0 + l1 + 0.34 * l2, l0 + l1 + 0.66 * l2]);
  }
  cage.orient().smooth(KEEP).emit(c.m(channel), side === 'R');
  digits();
}

// how far round the back of a fingertip its nail reaches, radians (two thirds of the finger's width: skin shows either side of it), and where along the last bone it begins
const NAIL_ROUND = 0.64, NAIL_FROM = 0.26;
// across a nail: its two edges turn down into the skin, so the line where it ends is its own and not where it happens to meet the finger
const NAIL_ACROSS = [-1.14, -1, -0.5, 0, 0.5, 1, 1.14];
/**
 * A fingernail: a plate on the back of the last bone, standing a hair off the skin, with a round cuticle and its
 * edges turned down, that runs out past the fingertip by `long` (0 cut short, 1 some two finger widths) and ends round.
 * `reads`: how long a coarse build's reads (`Sink.small`): a build that shows nothing that small leaves it out whole.
 */
export function fingerNail(c: Ctx, channel: string, F: FingerForm, bone: number, long: number, reads = 0): void {
  // (a coarse build's is a plain arched plate, a little higher off a finger that is thinned under it: no rim to lose. The row where its
  // bed ends stays: without it the plate is one triangle from the cuticle to a point past the fingertip, a claw)
  const coarse = c.detail < HAND_FINE, across = coarse ? [-1, 0, 1] : NAIL_ACROSS, sink = c.m(channel);
  const r = F.r, end = F.total - 0.5 * r, from = F.len[0] + F.len[1] + NAIL_FROM * F.len[2];
  const free = r * (0.3 + 2.1 * long), lift = (coarse ? 0.0015 : 0.0009) * (r / 0.0086);
  // rows: [along the bed, out along the free edge, width]; the first is the cuticle's own turned-down edge
  const rows: [number, number, number][] = coarse ? [[0, 0, 0.8], [0.4, 0, 1], [1, 0, 1]] : [[-0.08, 0, 0.74], [0, 0, 0.8], [0.3, 0, 0.96], [0.65, 0, 1], [1, 0, 1]];
  // the free edge keeps the bed's curve, droops a little and narrows to a round end
  for (const u of coarse ? [0.5, 0.85, 1] : [0.3, 0.58, 0.82, 0.96, 1]) rows.push([1, u, Math.sqrt(Math.max(0, 1 - Math.pow(u, 2.6)))]);
  const cols = across.length, n = rows.length, pts = new Float32Array(n * cols * 3), hint = new Float32Array(n * cols * 3), p = new Vector3(), q = new Vector3();
  const skin = new Float32Array(BONE_COUNT);
  skin[bone] = 1;
  rows.forEach(([b, u, wide], i) => {
    const s = from + (end - from) * b;
    across.forEach((v, j) => {
      const o = (i * cols + j) * 3;
      F.on(s, v * NAIL_ROUND * wide, b < 0 || Math.abs(v) > 1 ? -1.3 * lift : lift, p);
      if (u > 0) {
        // (drawn in towards its own middle as it narrows, so the end is a point of the plate and not of the finger)
        F.on(s, 0, lift, q);
        p.lerp(q, 1 - wide).addScaledVector(F.dir, u * free).addScaledVector(F.up, -0.1 * u * u * free);
      }
      pts[o] = p.x; pts[o + 1] = p.y; pts[o + 2] = p.z;
      hint[o] = F.up.x; hint[o + 1] = F.up.y; hint[o + 2] = F.up.z;
    });
  });
  if (coarse) sink.frame.push(sink.grids.length / 3, 0, 2), sink.small.push(sink.grids.length / 3, reads);
  addGrid(sink, n, cols, pts, () => skin, { hint });
}
