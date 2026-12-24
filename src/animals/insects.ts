import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, Sink, sweep } from '../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { CRAWLER } from './clips/crawler';
import { legIds } from './crawlers';
import { curve, Kit, RingPoint, v3 } from './kit';
import { lathe } from '../core/prims';
import type { APose } from './pose';
import type { V3, YZ } from './skel';
import type { AnimalClip, ClipContext, ClipKind } from './types';

/**
 * What `bee`, `butterfly`, `ant` and `dragonfly` have in common, over the plan of crawlers.ts:
 *
 * - `WingForm`: a wing with an outline of its own (front edge, back edge, outer edge) and a design on it. A design is a list of
 *   `WingLayer`s, each a colour and a function that is under 0 where that colour is: the mesh is cut along the line where it
 *   is 0, so borders, cells and eyespots have edges as sharp as a pen's on few triangles. The coat is asked for them as
 *   `on: 'w:<colour>'` (or `'w:<colour>@0.8'`, darker): `wingTint` in `paint` answers. A layer with a `sink` is of that
 *   channel (glass). `venation` lays the veins from the middle cell to the edge and knows the cells between them.
 * - `tuft`, `grooves`, `spiral`: fur in chunky locks, the rings of a hind body, a tongue rolled up.
 * - `over`: the plan's clips with something said first (how this one holds its wings); `roam`: about the place on its own feet.
 * - `hoop`, `basis`, `frame`, `clasp`, `ribbon`, `tie`, `daisy`, `hood`: for what is worn.
 */
const DEG = Math.PI / 180;

// ---- wings -------------------------------------------------------------------------------------------------------------------------------------
export interface WingPlan {
  /** Where the left one hangs, the way along it and the way ahead across it. */
  root: V3;
  along: V3;
  ahead: V3;
  /** Its edges, [along, ahead] in units: the front one and the back one from the root out, the outer one from the back corner to the front one. */
  front: YZ[];
  back: YZ[];
  end: YZ[];
  /** The outer edge scalloped: how many bays, and how deep. */
  bays?: [number, number];
  /** How far it is bowed up, and how many folds run along it and how deep. */
  camber?: number;
  folds?: [number, number];
}
/** A place on a wing: `s` 0 the back edge to 1 the front, `v` 0 the root to 1 the outer edge; `x` along, `y` ahead in units; how far it is from the outer edge, and from the front and the back one. */
export interface WingSpot { s: number; v: number; x: number; y: number; rim: number; fore: number; aft: number }
export interface WingLayer {
  /** The colour, by the species' name for it; '' cuts it away. */
  on: string;
  /** Under 0 where it is, over 0 where it is not, about as far as that is in units. */
  f: (q: WingSpot) => number;
  /** Darker (under 1) or lighter. */
  tone?: number;
  /** 1 the upper side alone, -1 the under side alone. */
  face?: 1 | -1;
  /** A channel of its own in place of the coat's paint: glass. */
  sink?: string;
}
const LUT = 160;
export class WingForm {
  private f: Vector3[];
  private b: Vector3[];
  private e: Vector3[];
  private a: Vector3;
  private c: Vector3;
  private n: Vector3;
  private o: Vector3;
  constructor(public plan: WingPlan) {
    const line = (p: YZ[]) => { const c = curve(p.map(([x, y]) => new Vector3(x, y, 0))); return Array.from({ length: LUT + 1 }, (_, i) => c(i / LUT)); };
    [this.f, this.b, this.e] = [line(plan.front), line(plan.back), line(plan.end)];
    if (plan.bays) {
      const [n, deep] = plan.bays, was = this.e.map((p) => p.clone());
      this.e = was.map((p, i) => { const t = was[Math.min(LUT, i + 1)].clone().sub(was[Math.max(0, i - 1)]).normalize(), k = Math.abs(Math.sin(Math.PI * n * (i / LUT))); return p.add(new Vector3(t.y, -t.x, 0).multiplyScalar(deep * (Math.pow(k, 0.6) - 0.5) * Math.sin(Math.PI * clamp(i / LUT, 0.02, 0.98)) ** 0.3)); });
    }
    this.a = v3(plan.along).normalize();
    this.c = v3(plan.ahead);
    this.c.addScaledVector(this.a, -this.c.dot(this.a)).normalize();
    this.n = new Vector3().crossVectors(this.c, this.a).normalize();
    this.o = v3(plan.root);
  }
  private look(l: Vector3[], t: number, out: Vector3): Vector3 {
    const u = clamp(t, 0, 1) * LUT, i = Math.min(LUT - 1, Math.floor(u));
    return out.copy(l[i]).lerp(l[i + 1], u - i);
  }
  /** Its upward normal, the left one's. */
  get up(): Vector3 { return this.n.clone(); }
  flat(s: number, v: number): [number, number] {
    const F = this.look(this.f, v, _f), B = this.look(this.b, v, _b), E = this.look(this.e, s, _e), F1 = this.f[LUT], B1 = this.b[LUT], g = v * v;
    return [lerp(B.x, F.x, s) + g * (E.x - lerp(B1.x, F1.x, s)), lerp(B.y, F.y, s) + g * (E.y - lerp(B1.y, F1.y, s))];
  }
  /** That place in space, on the left one, `lift` over it. */
  at(s: number, v: number, lift = 0): Vector3 {
    const [x, y] = this.flat(s, v), { camber = 0, folds } = this.plan, up = lift + camber * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) * (1 - (2 * s - 1) ** 2) + (folds ? folds[1] * Math.cos(TAU * folds[0] * s) * smoothstep(0, 0.4, v) : 0);
    return this.o.clone().addScaledVector(this.a, x).addScaledVector(this.c, y).addScaledVector(this.n, up);
  }
  spot(s: number, v: number): WingSpot {
    const [x, y] = this.flat(s, v), to = (l: Vector3[]) => { let m = Infinity; for (let i = 0; i <= LUT; i += 2) { const d = (l[i].x - x) ** 2 + (l[i].y - y) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
    return { s, v, x, y, rim: to(this.e), fore: to(this.f), aft: to(this.b) };
  }
  /** How near a place is to a line on the wing, given by [s, v]. */
  from(line: YZ[]): (q: WingSpot) => number {
    const c = curve(line.map(([s, v]) => new Vector3(s, v, 0))), p = Array.from({ length: 15 }, (_, i) => { const t = c(i / 14); return this.flat(t.x, t.y); });
    return (q) => { let m = Infinity; for (let i = 0; i < 14; i++) { const [ax, ay] = p[i], dx = p[i + 1][0] - ax, dy = p[i + 1][1] - ay, t = clamp(((q.x - ax) * dx + (q.y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = (q.x - ax - dx * t) ** 2 + (q.y - ay - dy * t) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
  }
  /** Bones along it: all of it on `bone`, or from `fold` on on `tip`. */
  skin(k: Kit, side: string, bone: string, tip?: string, fold = 0.5): (v: number) => Skin {
    const S = Array.from({ length: 25 }, (_, i) => { const t = tip ? smoothstep(fold - 0.16, fold + 0.16, i / 24) : 0; return k.skel.skin(t > 0 ? { [side + bone]: 1 - t, [side + tip]: t } : { [side + bone]: 1 }); });
    return (v) => S[Math.round(clamp(v, 0, 1) * 24)];
  }
  /**
   * Both of the pair, with their design. `ground` is the colour under all layers (or `glass`: a channel); `size` the side of
   * a mesh cell. `veins` are lines of [s, v] raised on it as cords `r` [thick, half wide].
   */
  draw(k: Kit, o: { bone: string; tip?: string; fold?: number; ground: string; glass?: string; layers?: WingLayer[]; size?: number; veins?: YZ[][]; vein?: string; r?: [number, number]; edge?: number; net?: YZ[][]; netWide?: number }): void {
    const size = (o.size ?? 0.0145) / Math.sqrt(clamp(k.detail, 0.25, 1.5)), len = (l: Vector3[]) => l.reduce((a, p, i) => (i ? a + p.distanceTo(l[i - 1]) : 0), 0), R = Math.max(6, Math.round(Math.max(len(this.f), len(this.b)) / size)), C = Math.max(5, Math.round(Math.max(len(this.e), 0.1) / size));
    type P = [number, number];
    const layers = o.layers ?? [], faces = o.glass && !layers.some((l) => l.face) ? ([1] as const) : ([1, -1] as const);
    const spots = new Map<string, WingSpot>(), spot = (p: P): WingSpot => { const n = `${p[0].toFixed(5)},${p[1].toFixed(5)}`; let q = spots.get(n); if (!q) spots.set(n, (q = this.spot(p[0], p[1]))); return q; };
    for (const face of faces) {
      const own = layers.filter((l) => !l.face || l.face === face), out = new Map<string, { sink?: string; polys: P[][] }>(), put = (name: string, sink: string | undefined, p: P[]) => { const g = out.get(name); if (g) g.polys.push(p); else out.set(name, { sink, polys: [p] }); };
      for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
        const q: P[] = [[j / C, i / R], [(j + 1) / C, i / R], [(j + 1) / C, (i + 1) / R], [j / C, (i + 1) / R]];
        for (const tri of (i + j) % 2 ? [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] : [[q[0], q[1], q[3]], [q[1], q[2], q[3]]]) {
          let polys: { p: P[]; l: number }[] = [{ p: tri, l: -1 }];
          own.forEach((l, n) => {
            const next: typeof polys = [];
            for (const g of polys) {
              const d = g.p.map((x) => l.f(spot(x)));
              if (d.every((x) => x >= 0)) { next.push(g); continue; }
              if (d.every((x) => x <= 0)) { next.push({ p: g.p, l: n }); continue; }
              const a: P[] = [], b: P[] = [];
              g.p.forEach((x, m) => {
                const y = g.p[(m + 1) % g.p.length], d0 = d[m], d1 = d[(m + 1) % d.length];
                if (d0 <= 0) a.push(x);
                if (d0 >= 0) b.push(x);
                if (d0 * d1 < 0) { const t = d0 / (d0 - d1), z: P = [lerp(x[0], y[0], t), lerp(x[1], y[1], t)]; a.push(z); b.push(z); }
              });
              if (a.length > 2) next.push({ p: a, l: n });
              if (b.length > 2) next.push({ p: b, l: g.l });
            }
            polys = next;
          });
          for (const g of polys) { const l = own[g.l]; if (g.l < 0) put(o.glass ? 'glass' : o.ground, o.glass, g.p); else if (l.on || l.sink) { if (!l.sink || face > 0) put(l.sink ? 'sink:' + l.sink : l.on + (l.tone ? '@' + l.tone : ''), l.sink, g.p); } }
        }
      }
      for (const [name, { sink, polys }] of out) k.sides((g, side) => this.fill(k, sink, name, polys, face, g, this.skin(k, side, o.bone, o.tip, o.fold)));
    }
    k.sides((g, side) => {
      const skin = this.skin(k, side, o.bone, o.tip, o.fold), m = (p: Vector3) => p.setX(p.x * g), up = m(this.up), r = o.r ?? [0.0032, 0.0032];
      const cord = (line: YZ[], w: (f: number) => [number, number], cols = 4) => { const c = curve(line.map(([s, v]) => new Vector3(s, v, 0))), n = k.n(Math.max(4, line.length * 3)), sv = Array.from({ length: n + 1 }, (_, i) => c(i / n)); sweep(k.sink(o.vein!), sv.map((q) => m(this.at(q.x, q.y))), w, (_p, f) => skin(sv[Math.round(f * n)].y), { cols, up }); };
      if (o.vein) {
        for (const l of o.veins ?? []) cord(l, (f) => [r[0] * lerp(1.5, 0.8, f), r[1] * lerp(1.7, 0.75, f)]);
        const e = o.edge ?? r[1] * 1.6;
        if (e > 0) cord([[1, 0], [1, 0.25], [1, 0.5], [1, 0.75], [1, 1]], (f) => [e * lerp(1.1, 0.5, f), e * lerp(1.3, 0.55, f)], 6);
        for (const l of o.net ?? []) this.strip(k.sink(o.vein), l, o.netWide ?? 0.0025, g, skin);
      }
    });
  }
  private fill(k: Kit, sink: string | undefined, name: string, polys: [number, number][][], face: 1 | -1, g: 1 | -1, skin: (v: number) => Skin): void {
    const s = k.sink(sink ?? 'coat'), from = s.count, made = new Map<string, number>(), lift = sink ? 0 : 0.0016 * face, e = 0.004;
    const vertex = ([a, v]: [number, number]): number => {
      const key = `${a.toFixed(5)},${v.toFixed(5)}`;
      let i = made.get(key);
      if (i !== undefined) return i;
      const p = this.at(a, v, lift), v0 = Math.max(0.02, v), dv = this.at(a, Math.min(1, v0 + e)).sub(this.at(a, v0 - e)), ds = this.at(Math.min(1, a + e), v0).sub(this.at(Math.max(0, a - e), v0)), n = new Vector3().crossVectors(ds, dv).normalize();
      if (!isFinite(n.x) || n.lengthSq() < 0.5) n.copy(this.n);
      if (n.dot(this.n) < 0) n.negate();
      n.multiplyScalar(face);
      made.set(key, (i = s.vertex(p.setX(p.x * g), n.setX(n.x * g), 0.03, 0.03, skin(v))));
      return i;
    };
    const P = (i: number) => new Vector3(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]);
    for (const q of polys) {
      const id = q.map(vertex);
      for (let i = 1; i + 1 < id.length; i++) {
        const [a, b, c] = [id[0], id[i], id[i + 1]];
        if (a === b || b === c || a === c) continue;
        const A = P(a), n = P(b).sub(A).cross(P(c).sub(A));
        if (n.lengthSq() < 1e-16) continue;
        if (n.dot(new Vector3(s.nor[a * 3], s.nor[a * 3 + 1], s.nor[a * 3 + 2])) >= 0) s.idx.push(a, b, c);
        else s.idx.push(a, c, b);
      }
    }
    // (one colour all over: the coat is asked for it once, at a place far from whatever is shaved or pressed)
    if (!sink && s.count > from) k.tags.push({ sink: 'coat', from, to: s.count, on: 'w:' + name, at: new Vector3(0, 9, 0), tip: 1 });
  }
  /** A flat line on it, two triangles a piece: the net of a dragonfly's wing. */
  private strip(s: Sink, line: YZ[], w: number, g: 1 | -1, skin: (v: number) => Skin): void {
    const pts = line.map(([a, v]) => this.at(a, v)), n = this.up.setX(this.n.x * g), base = s.count;
    pts.forEach((p, i) => {
      const t = pts[Math.min(pts.length - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]), x = new Vector3().crossVectors(t, this.n).normalize();
      for (const e of [1, -1]) { const q = p.clone().addScaledVector(x, w * e); s.vertex(q.setX(q.x * g), n, 0, 0, skin(line[i][1])); }
      if (i) s.idx.push(base + i * 2 - 2, base + i * 2 - 1, base + i * 2, base + i * 2, base + i * 2 - 1, base + i * 2 + 1);
    });
  }
}
const _f = new Vector3(), _b = new Vector3(), _e = new Vector3();

export interface Venation {
  lines: YZ[][];
  /** The `k`th cell at the outer edge (0 the hindmost): where its middle is at `v`, and how wide it is there against the whole wing. */
  mid: (k: number, v: number) => { s: number; w: number };
  cells: number;
}
/** Veins as an insect's run: a long cell in the middle from the root to `to`, between `lo` and `hi` (in `s`), and from it one to each of `ends` on the outer edge. */
export function venation(ends: number[], cell: { lo: number; hi: number; to: number }): Venation {
  const { lo, hi, to } = cell, inner = ends.filter((e) => e >= lo && e <= hi);
  const rays = ends.map((e): YZ[] => {
    const i = inner.indexOf(e), [s0, v0]: YZ = i >= 0 ? [inner.length > 1 ? lerp(lo, hi, i / (inner.length - 1)) : (lo + hi) / 2, to] : e < lo ? [lo, to * (0.3 + 0.65 * (e / lo))] : [hi, to * (0.3 + 0.65 * ((1 - e) / (1 - hi)))];
    return [[s0, v0], [lerp(s0, e, 0.62), lerp(v0, 1, 0.38)], [lerp(s0, e, 0.92), lerp(v0, 1, 0.72)], [e, 1]];
  });
  const sAt = (k: number, v: number): number => { if (k < 0) return 0; if (k >= rays.length) return 1; const r = rays[k]; let i = 0; while (i < r.length - 2 && v > r[i + 1][1]) i++; return lerp(r[i][0], r[i + 1][0], clamp((v - r[i][1]) / (r[i + 1][1] - r[i][1]), 0, 1)); };
  return { lines: [[[lo, 0.03], [lo, to * 0.5], [lo, to]], [[hi, 0.03], [hi, to * 0.5], [hi, to]], [[lo, to], [(lo + hi) / 2, to * 0.96], [hi, to]], ...rays], cells: ends.length + 1, mid: (k, v) => { const a = sAt(k - 1, v), b = sAt(k, v); return { s: (a + b) / 2, w: b - a }; } };
}
/** The colour of a wing's layer (`on: 'w:…'`), or null where it is something else. */
export function wingTint(on: string): { name: string; tone: number } | null {
  if (!on.startsWith('w:')) return null;
  const [name, tone] = on.slice(2).split('@');
  return { name, tone: tone ? +tone : 1 };
}
/** Round (or oval: [along, ahead], turned by degrees) about a place of the wing. */
export const disc = (w: WingForm, s: number, v: number, r: number | [number, number], turn = 0): ((q: WingSpot) => number) => {
  const [x, y] = w.flat(s, v), [a, b] = typeof r === 'number' ? [r, r] : r, c = Math.cos(turn * DEG), d = Math.sin(turn * DEG), m = Math.min(a, b);
  return (q) => { const u = q.x - x, t = q.y - y; return (Math.hypot((u * c + t * d) / a, (t * c - u * d) / b) - 1) * m; };
};
export const both = (...f: ((q: WingSpot) => number)[]) => (q: WingSpot): number => Math.max(...f.map((g) => g(q)));
export const either = (...f: ((q: WingSpot) => number)[]) => (q: WingSpot): number => Math.min(...f.map((g) => g(q)));
export const not = (f: (q: WingSpot) => number) => (q: WingSpot): number => -f(q);

// ---- the body ----------------------------------------------------------------------------------------------------------------------------------
/** Fur in chunky locks where `where` says, lying the way the body goes and standing `rise` out of it. */
export function tuft(k: Kit, where: (p: { x: number; y: number; z: number; part: string; s: number; n: Vector3 }) => number, o: { len: number; wide: number; gap: number; rise?: number; droop?: number; seed?: number; way?: (p: Vector3, n: Vector3) => Vector3 }): void {
  k.shag(where, { len: o.len, wide: o.wide, gap: o.gap, rise: o.rise ?? 0.42, droop: o.droop ?? 0.08, points: 3, thick: 0.5, belly: 0.34, vary: 0.6, seed: o.seed, way: o.way });
}
/** The rings of a hind body: a groove round it at each place [y, z] with its half widths [side, up, down]. */
export function grooves(k: Kit, part: string, at: { y: number; z: number; w: number; up: number; down: number; lean?: number }[], wide: number, deep: number): void {
  for (const q of at) k.flesh.crease(Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 12) * TAU, c = Math.cos(a), y = c > 0 ? c * q.up : c * q.down; return [Math.sin(a) * q.w, q.y + y, q.z + (q.lean ?? 0) * y]; }), wide, deep, part);
}
/** A tongue rolled up under the head: points of a spiral of `turns` that begins at `from` and goes down and in; and the joints of `n` bones along it. */
export function spiral(from: V3, r: number, turns: number, n: number): { pts: V3[]; joints: V3[] } {
  const N = 40, c: V3 = [from[0], from[1] - r * 0.2, from[2] - r], pts = Array.from({ length: N + 1 }, (_, i): V3 => { const t = i / N, a = 0.2 - t * turns * TAU, R = r * (1 - 0.72 * t); return [c[0], c[1] + Math.sin(a) * R, c[2] + Math.cos(a) * R]; });
  pts[0] = from;
  return { pts, joints: Array.from({ length: n }, (_, i) => pts[Math.round((i / n) * N)]) };
}
/** Along a line of points, by how far along it: the weights of `bones`, evenly spread over it. */
export function along(k: Kit, bones: string[]): (f: number) => Skin {
  return (f) => { const u = clamp(f, 0, 1) * bones.length - 0.5, i = clamp(Math.floor(u), 0, bones.length - 1), j = Math.min(bones.length - 1, i + 1), t = clamp(u - i, 0, 1); return k.skel.skin(i === j ? { [bones[i]]: 1 } : { [bones[i]]: 1 - t, [bones[j]]: t }); };
}

// ---- clips -------------------------------------------------------------------------------------------------------------------------------------
export const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** The plan's clips (or others) with something said before each: `say(p, t, u, a, name)`. It may give back another context, with other gaits. */
export function over<T extends AnimalClip | null = AnimalClip>(say: (p: APose, t: number, u: number, a: ClipContext, name: string) => ClipContext | void, from: Record<string, T> = CRAWLER as Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(from).map(([n, c]) => [n, n === 'Stand' || !c ? c : { ...c, fn: (p, t, u, a) => c.fn(p, t, u, say(p, t, u, a, n) ?? a) }]));
}

/** `show` for what stands on the ground (a flower, a leaf) on a bone of `Tow`: said after the body has been let down or raised, so that its foot is where the ground is. */
export function plant(p: APose, a: ClipContext, bone: string, big: number): void {
  if (!p.skel.has(bone)) return;
  p.scales.set(bone, [big, big * Math.max(0.3, 1 + (p.y * a.L) / p.skel.at[0].y), big]);
  p.turn(bone, 0.3);
}
export interface Way { x: number; z: number; left: number }
/**
 * On its way along `path` (from where it stands: `x`, `z` in leg lengths, `left` in degrees) in the clip itself, at `t` seconds:
 * a dance, a march round a thing. Each foot stays where it was put while the body goes on, `time` seconds a stride. The path has to answer for
 * times a little before 0 and after the end, and to come back to itself in a loop whose length is a number of strides.
 */
export function roam(p: APose, a: ClipContext, t: number, path: (t: number) => Way, o: { time: number; down?: number; lift?: number; beats?: Record<string, number> }): void {
  const root = p.skel.at[0], q = path(t), down = o.down ?? 0.6, beats = o.beats ?? { L1: 0, R2: 0.03, L3: 0.05, R1: 0.5, L2: 0.53, R3: 0.55 };
  p.x += q.x;
  p.z += q.z;
  p.left += q.left;
  for (const id of legIds(p, 'W')) {
    const l = p.skel.legs.find((x) => x.id === id)!, r = p.skel.at[p.skel.index[l.toe]], b = beats[id] ?? 0, v = t / o.time - b, n = Math.floor(v), f = v - n;
    const put = (m: number): Way => { const w = path((m + b + down / 2) * o.time), c = Math.cos(w.left * DEG), s = Math.sin(w.left * DEG), x = r.x - root.x, z = r.z - root.z; return { x: root.x + w.x * a.L + x * c + z * s, z: root.z + w.z * a.L - x * s + z * c, left: w.left }; };
    const u = clamp((f - down) / (1 - down), 0, 1), e = smoothstep(0, 1, u), A = put(n), B = u > 0 ? put(n + 1) : A;
    p.shift(id, { out: ((lerp(A.x, B.x, e) - r.x) * l.side) / a.L, ahead: (lerp(A.z, B.z, e) - r.z) / a.L, up: (o.lift ?? 0.4) * Math.sin(Math.PI * u), toe: lerp(A.left, B.left, e) * l.side });
  }
}

// ---- for what is worn --------------------------------------------------------------------------------------------------------------------------
export const basis = (x: Vector3, y: Vector3, z: Vector3, at: Vector3): Matrix4 => new Matrix4().makeBasis(x, y, z).setPosition(at);
export const hoop = (n: number, f: (q: number) => Vector3): Vector3[] => Array.from({ length: n }, (_, i) => f((i / n) * TAU));
/** Axes that stand on a place: `P(x, y, z)` a point `r` big from it, `d` a direction, `m` the matrix, `s` its bone. */
export function frame(k: Kit, name: string, r: number, o: { up?: number; ahead?: number; tilt?: number } = {}): { P: (x: number, y: number, z: number) => Vector3; d: (x: number, y: number, z: number) => Vector3; m: Matrix4; s: Skin; r: number } {
  const a = k.need(name), m = k.stand(name, { up: (o.up ?? 0) * r, ahead: (o.ahead ?? 0) * r, tilt: o.tilt });
  return { P: (x, y, z) => new Vector3(x * r, y * r, z * r).applyMatrix4(m), d: (x, y, z) => new Vector3(x, y, z).transformDirection(m), m, s: k.on(a.bone), r };
}
/** A buckle on a strap, where one of its points is: a frame, and its tongue. `way` the strap goes. */
export function clasp(k: Kit, channel: string, at: RingPoint, w: number, way: Vector3, skin: Skin): void {
  const x = way.clone().addScaledVector(at.n, -way.dot(at.n)).normalize(), z = new Vector3().crossVectors(at.n, x).normalize(), q = (u: number, v: number) => at.p.clone().addScaledVector(at.n, w * 0.1).addScaledVector(x, u * w * 0.55).addScaledVector(z, v * w * 0.8);
  k.cord(channel, [q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)], w * 0.13, skin, { closed: true, caps: false, cols: 6 });
  k.cord(channel, [q(-1, 0), q(0, 0.05), q(1.15, 0)], w * 0.09, skin, { cols: 5 });
}

/** A ribbon through points, `w` half as wide as it is (or along it), its face towards `up`; with `other`, in `n` pieces of two channels in turn. */
export function ribbon(k: Kit, channel: string, pts: Vector3[], w: number | ((f: number) => number), up: Vector3, skin: Skin | ((p: Vector3) => Skin), o: { thick?: number; other?: string; n?: number; fringe?: number } = {}): void {
  const c = curve(pts), n = o.other ? (o.n ?? 7) : 1, wide = (f: number) => (typeof w === 'number' ? w : w(f)), t = o.thick ?? wide(0.5) * 0.12, per = Math.max(3, Math.round((pts.length * 5) / n));
  for (let i = 0; i < n; i++) sweep(k.sink(i % 2 ? o.other! : channel), Array.from({ length: per + 1 }, (_, j) => c((i + j / per) / n)), (f) => [t, wide((i + f) / n)], skin, { cols: 6, caps: true, up });
  if (o.fringe) { const e = c(1), d = e.clone().sub(c(0.96)).normalize(), x = new Vector3().crossVectors(d, up).normalize(); for (let i = 0; i < 6; i++) { const a = e.clone().addScaledVector(x, wide(1) * (i / 2.5 - 1) * 0.92); k.cord(i % 2 && o.other ? o.other : channel, [a, a.clone().addScaledVector(d, o.fringe * 0.55), a.clone().addScaledVector(d, o.fringe).addScaledVector(up, -0.12 * o.fringe)], t * 0.95, skin, { cols: 5 }); } }
}
/** A bow: two loops and a knot, `w` half as wide as all of it, across `x` and facing `out`; with `tails` that long hanging down. */
export function tie(k: Kit, channel: string, knot: string, at: Vector3, o: { x: Vector3; out: Vector3; w: number; skin: Skin; high?: number; tails?: number; droop?: number }): void {
  const x = o.x.clone().normalize(), z = o.out.clone().addScaledVector(x, -o.out.dot(x)).normalize(), y = new Vector3().crossVectors(z, x), h = o.high ?? 0.42, P = (u: number, v: number, q: number) => at.clone().addScaledVector(x, u * o.w).addScaledVector(y, v * o.w).addScaledVector(z, q * o.w);
  for (const g of [1, -1]) {
    const line = [[0.04, 0.05], [0.42, 0.2], [0.82, 0.24], [1, 0.11], [0.82, -0.01], [0.42, 0.02], [0.04, 0.02]].map(([u, q]) => P(u * g, -(o.droop ?? 0.12) * u * u, q)), c = curve(line);
    sweep(k.sink(channel), Array.from({ length: 21 }, (_, i) => c(i / 20)), (f) => { const u = 1 - Math.abs(2 * f - 1); return [o.w * lerp(0.13, h, Math.pow(u, 0.7)), o.w * 0.028]; }, o.skin, { cols: 8, caps: true, up: y });
    // (the fold where it goes into the knot)
    k.cord(knot, [P(0.12 * g, 0.02, 0.18), P(0.34 * g, 0.03, 0.235), P(0.5 * g, 0.01, 0.25)], o.w * 0.016, o.skin, { cols: 4 });
    if (o.tails) ribbon(k, channel, [P(0.06 * g, -0.05, 0.06), P(0.2 * g, -o.tails * 0.4, 0.14), P(0.24 * g, -o.tails * 0.72, 0.05), P(0.36 * g, -o.tails, 0.1)], (f) => o.w * lerp(0.09, 0.16, f), z, o.skin, { thick: o.w * 0.025 });
  }
  k.bead(knot, P(0, 0, 0.1), [o.w * 0.17, o.w * 0.2, o.w * 0.13], o.skin, { rows: 7, cols: 10, turn: [0, 0, 0] });
}
/** Where the way `d` out of a head comes through its skin; no further than `far` (the body begins behind a short neck). Eyes that are most of the head (an anchor `domes`: the left one) count as skin. */
function onSkull(k: Kit, c: Vector3, d: Vector3, far = 9): RingPoint {
  const p = k.flesh.hit(c, d, 1, true), e = k.anchors.domes;
  if (e) {
    let t = p ? Math.min(far, p.distanceTo(c)) : 0, on: Vector3 | null = null;
    for (const s of [1, -1]) { const o = new Vector3(e.at.x * s, e.at.y, e.at.z), b = d.dot(o.clone().sub(c)), q = b * b - o.distanceToSquared(c) + e.r * e.r; if (q > 0 && b + Math.sqrt(q) > t) { t = b + Math.sqrt(q); on = o; } }
    if (on) { const at = c.clone().addScaledVector(d, t); return { p: at, n: at.clone().sub(on).normalize().lerp(d, 0.45).normalize() }; }
  }
  if (!p || p.distanceTo(c) > far) return { p: c.clone().addScaledVector(d, Math.min(far, 0.05 + far)), n: d.clone() };
  return { p, n: k.flesh.normal(p.x, p.y, p.z, new Vector3(), undefined, true).clone() };
}
/** The skin of a head from a point in it, by the way there: `az` degrees round (0 ahead, 90 its left), `polar` down from `up`. */
export function skull(k: Kit, from: V3, up: V3 = [0, 1, 0], far?: number): (az: number, polar: number, off?: number) => RingPoint {
  const y = v3(up).normalize(), x = new Vector3(1, 0, 0), z = new Vector3().crossVectors(x, y).normalize(), c = v3(from);
  return (az, polar, off = 0) => { const a = az * DEG, q = polar * DEG, d = y.clone().multiplyScalar(Math.cos(q)).addScaledVector(z, Math.sin(q) * Math.cos(a)).addScaledVector(x, Math.sin(q) * Math.sin(a)), { p, n } = onSkull(k, c, d, far); return { p: p.addScaledVector(n, off), n }; };
}
/** One glass of a pair of goggles: a thick rim, a rubber seal behind it, a bowed glass. */
export function lens(k: Kit, ch: { rim: string; seal: string; glass: string }, at: Vector3, out: Vector3, r: number, skin: Skin): void {
  const y = out.clone().normalize(), x = new Vector3(0, 1, 0).cross(y).normalize(), z = new Vector3().crossVectors(x, y), m = basis(x, y, z, at), l = (c: string, prof: [number, number][]) => lathe(k.sink(c), prof.map(([q, h]): [number, number] => [q * r, h * r]), m, skin, { cols: 22 });
  l(ch.seal, [[0.82, -0.42], [1.12, -0.4], [1.12, 0.02], [0.82, 0.04]]);
  l(ch.rim, [[0.8, -0.02], [1.18, -0.02], [1.2, 0.2], [1.06, 0.32], [0.86, 0.3], [0.82, 0.12]]);
  l(ch.glass, [[0.88, 0.16], [0.62, 0.3], [0.3, 0.36], [0, 0.38]]);
}
/** A small flower to put on things: `up` the way it faces. */
export function daisy(k: Kit, petal: string, heart: string, at: Vector3, up: Vector3, r: number, skin: Skin, n = 7): void {
  const y = up.clone().normalize(), x = new Vector3(0.3, 0.1, 1).cross(y).normalize(), z = new Vector3().crossVectors(x, y), d = (a: number, R: number, h: number) => at.clone().addScaledVector(x, Math.cos(a) * R * r).addScaledVector(z, Math.sin(a) * R * r).addScaledVector(y, h * r);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; sweep(k.sink(petal), [d(a, 0.2, 0.05), d(a, 0.55, 0.22), d(a, 0.85, 0.2), d(a, 1, 0.1)], (f) => [r * 0.05, r * (0.12 + 0.2 * Math.sin(Math.PI * Math.min(1, f * 0.8 + 0.12)))], skin, { cols: 6, caps: true, up: y }); }
  k.bead(heart, d(0, 0, 0.14), [r * 0.32, r * 0.24, r * 0.32], skin, { rows: 6, cols: 10 });
}
/** What is pulled over a head: leather, cloth, a shell, from the crown (along `up`, from `from` inside the head) down to `reach` degrees (all round: 0 ahead, 90 its left), `off` over the skin and `thick`; `rise` lifts the crown of it. Gives back its rim. */
export function hood(k: Kit, channel: string, o: { bone: string; from: V3; up?: V3; reach: (a: number) => number; off: number; thick: number; far?: number; rim?: string; rimR?: number; rise?: (f: number) => number; rows?: number; cols?: number }): RingPoint[] {
  const y = v3(o.up ?? [0, 1, 0]).normalize(), x = new Vector3(1, 0, 0), z = new Vector3().crossVectors(x, y).normalize(), c = v3(o.from), R = o.rows ?? 14, C = k.n(o.cols ?? 30), skin = k.on(o.bone), pts: RingPoint[][] = [];
  for (let i = 0; i <= R; i++) pts.push(Array.from({ length: C }, (_, j): RingPoint => {
    const a = (j / C) * TAU, q = (Math.max(0.02, i / R) * o.reach((a / TAU) * 360) * DEG), d = y.clone().multiplyScalar(Math.cos(q)).addScaledVector(z, Math.sin(q) * Math.cos(a)).addScaledVector(x, Math.sin(q) * Math.sin(a)), { p, n } = onSkull(k, c, d, o.far);
    return { p: p.addScaledVector(n, o.off + (o.rise?.(i / R) ?? 0)), n: n.clone() };
  }));
  for (const [lift, g] of [[o.thick, 1], [0, -1]] as const) {
    const P = new Float32Array((R + 1) * C * 3), H = new Float32Array(P.length);
    pts.forEach((row, i) => row.forEach((q, j) => { const m = (i * C + j) * 3; P.set([q.p.x + q.n.x * lift, q.p.y + q.n.y * lift, q.p.z + q.n.z * lift], m); H.set([q.n.x * g, q.n.y * g, q.n.z * g], m); }));
    addGrid(k.sink(channel), R + 1, C, P, () => skin, { hint: H, closed: true });
  }
  k.press(pts.flat().map((q) => q.p), 0.034);
  const rim = pts[R].map((q) => ({ p: q.p.clone().addScaledVector(q.n, o.thick * 0.5), n: q.n }));
  k.cord(o.rim ?? channel, rim.map((q) => q.p), o.rimR ?? o.thick * 0.9, skin, { closed: true, caps: false, cols: 6 });
  return rim;
}

// ---- more parts --------------------------------------------------------------------------------------------------------------------------------
/** Feelers like feathers: a shaft on the Feeler bones and a comb of fine teeth on both sides of it, longest in the middle. */
export function plume(k: Kit, channel: string, pts: V3[], r: number, len: number, o: { n?: number; wide?: number } = {}): void {
  const names = pts.slice(1).map((_, i) => `Feeler${i + 1}`), n = Math.round((o.n ?? 13) * clamp(k.detail, 0.5, 1));
  k.sides((s, side) => {
    const c = curve(pts.map(([x, y, z]) => new Vector3(x * s, y, z))), skin = k.chain(names.map((b) => side + b)), line = Array.from({ length: 13 }, (_, i) => c(i / 12));
    sweep(k.sink(channel), line, (f) => r * lerp(1.2, 0.5, f), (p) => skin(p), { cols: 6, caps: true });
    for (let i = 0; i < n; i++) for (const g of [1, -1]) {
      const v = lerp(0.12, 0.97, i / (n - 1)), p = c(v), t = c(Math.min(1, v + 0.04)).sub(c(Math.max(0, v - 0.04))).normalize(), x = new Vector3(s * 0.55, 0.5, -0.65), l = len * Math.pow(Math.sin(Math.PI * clamp(0.12 + 0.8 * v, 0, 1)), 0.8);
      x.addScaledVector(t, -x.dot(t)).normalize();
      const e = p.clone().addScaledVector(x, l * g).addScaledVector(t, l * 0.55), m = p.clone().lerp(e, 0.5).addScaledVector(t, -l * 0.08);
      sweep(k.sink(channel), [p, m, e], (f) => r * (o.wide ?? 0.8) * lerp(1, 0.4, f), skin(p), { cols: 4, caps: true });
    }
  });
}
/** A flower on a stem, modelled `big` times too small on the bone `bone` (`show(p, bone, big)` makes it): the middle of its head at `at`. Channels `petal`, `heart`, `stem`. */
export function bloom(k: Kit, bone: string, big: number, at: V3, r: number, petals = 11, tilt = 22): void {
  const c = v3(k.j(bone)), s = k.on(bone), up = new Vector3(0, Math.cos(tilt * DEG), -Math.sin(tilt * DEG)), x = new Vector3(1, 0, 0), z = new Vector3().crossVectors(x, up), P = (p: Vector3) => p.sub(c).multiplyScalar(1 / big).add(c), o = v3(at), q = (u: number, h: number, w: number) => P(o.clone().addScaledVector(x, u * r).addScaledVector(up, h * r).addScaledVector(z, w * r));
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * TAU, d = (R: number, h: number) => q(Math.cos(a) * R, h, Math.sin(a) * R), low = i % 2 ? -0.05 : 0.02, line = [d(0.28, 0), d(0.62, 0.13 + low), d(0.95, 0.08 + low), d(1.12, -0.03 + low)];
    sweep(k.sink('petal'), line, (f) => [(r / big) * 0.028, (r / big) * (0.13 + 0.1 * Math.sin(Math.PI * Math.min(1, f * 0.85 + 0.1)))], s, { cols: 6, caps: true, up });
  }
  const m = basis(x, up, z, P(o.clone().addScaledVector(up, r * 0.03)));
  k.bead('heart', new Vector3().setFromMatrixPosition(m), [(r * 0.36) / big, (r * 0.2) / big, (r * 0.36) / big], s, { rows: 8, cols: 14 });
  for (let i = 0; i < 22; i++) { const a = i * 2.4, R = 0.32 * Math.sqrt((i + 0.5) / 22); k.bead('heart', q(Math.cos(a) * R, 0.03 + 0.2 * Math.sqrt(1 - (R / 0.38) ** 2), Math.sin(a) * R), (r * 0.045) / big, s, { rows: 4, cols: 6 }); }
  const foot = new Vector3(at[0] + r * 0.12, 0.0, at[2] + r * 0.5), line = [q(0, -0.02, 0), P(o.clone().lerp(foot, 0.5).add(new Vector3(0, 0, r * 0.22))), P(foot.clone())];
  k.cord('stem', line, (r * 0.065) / big, s, { cols: 7 });
  // leaves round its foot, on the ground
  for (const w of [0.5, 2.1, 3.6, 5.2]) { const d = (R: number, h: number) => P(new Vector3(foot.x + Math.cos(w) * R * r, h * r, foot.z + Math.sin(w) * R * r)); k.spike('stem', [d(0, 0.05), d(0.4, 0.26), d(0.8, 0.2), d(1.15, 0.04)], (r * 0.17) / big, s, { flat: 0.2, tip: 0.08, cols: 7, steps: 7, up: new Vector3(0, 1, 0) }); }
}
