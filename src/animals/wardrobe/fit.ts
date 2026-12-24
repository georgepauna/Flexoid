import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { sweep, type SweepOpts } from '../../core/builder';
import { clamp, lerp, TAU } from '../../core/math';
import { ball, lathe, type LatheOpts, sheet } from '../../core/prims';
import { type Anchor, type Kit, type RingPoint, turned } from '../kit';
import { backLine } from '../wear';

// What the things in this folder are measured and drawn with. None of it knows a species: a place is found on the body as it stands.

export const V = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
/** The way square to `n` that lies nearest to `d`. */
export const square = (d: Vector3, n: Vector3): Vector3 => { const v = d.clone().addScaledVector(n, -d.dot(n)); return v.lengthSq() > 1e-6 ? v.normalize() : V(n.y, -n.x, 0).lengthSq() > 1e-6 ? V(n.y, -n.x, 0).normalize() : V(1, 0, 0); };

/** A place to build on: `m` stands a thing on it that is made round the origin (+Y out of it, +Z ahead), measured in `r`. */
export class Spot {
  constructor(public k: Kit, public m: Matrix4, public r: number, public skin: Skin | ((p: Vector3) => Skin), public dome = 0) {}
  at(x: number, y: number, z: number): Vector3 { return V(x, y, z).applyMatrix4(this.m); }
  way(x: number, y: number, z: number): Vector3 { return V(x, y, z).transformDirection(this.m); }
  private heights: number[] | null = null;
  /** For a brim: how high the head comes up at a place beside the hat, so that a brim that is warped by `Math.max(y, over(x, z))` lies on it and is not cut by it. */
  over(x: number, z: number): number {
    const A = 24, R = [1, 1.25, 1.5, 1.8, 2.2], f = this.k.flesh, p = V(0, 0, 0), up = this.way(0, 1, 0);
    this.heights ??= Array.from({ length: A * R.length }, (_, i) => {
      const a = ((i % A) / A) * TAU, r = R[Math.floor(i / A)];
      p.copy(this.at(Math.sin(a) * r, 1.3, Math.cos(a) * r));
      let y = 1.3;
      for (let e = 0; e < 30 && y > -0.6; e++) { const d = f.at(p.x, p.y, p.z); if (d < 0.0015) break; const s = Math.max(0.002, d * 0.9); p.addScaledVector(up, -s); y -= s / this.r; }
      return y > 1.2 ? -1 : y;
    });
    const r = Math.hypot(x, z), a = (((Math.atan2(x, z) / TAU) * A) % A + A) % A, j = Math.floor(a), i = Math.max(0, Math.min(R.length - 2, R.findIndex((e) => e > r) - 1 + (r >= R[R.length - 1] ? R.length : 0))), u = a - j, v = clamp((r - R[i]) / (R[i + 1] - R[i]), 0, 1), h = (n: number, m: number) => this.heights![n * A + (m % A)];
    return r < 1.02 ? -1 : lerp(lerp(h(i, j), h(i, j + 1), u), lerp(h(i + 1, j), h(i + 1, j + 1), u), v) + 0.04;
  }
  /** The same place turned, shifted or resized (degrees; x tips it forward, z over to its right). */
  turn(o: { x?: number; y?: number; z?: number; to?: [number, number, number]; size?: number }): Spot {
    const d = Math.PI / 180, m = this.m.clone(), s = o.size ?? 1;
    if (o.to) m.multiply(new Matrix4().makeTranslation(...o.to));
    m.multiply(new Matrix4().makeRotationY((o.y ?? 0) * d)).multiply(new Matrix4().makeRotationX((o.x ?? 0) * d)).multiply(new Matrix4().makeRotationZ((o.z ?? 0) * d)).scale(V(s, s, s));
    return new Spot(this.k, m, this.r * s, this.skin, this.dome / s);
  }
  /** Turned on a lathe: `profile` of [radius, height] from the top down its outside and up its inside. */
  lathe(channel: string, profile: [number, number][], o: LatheOpts = {}): void { lathe(this.k.sink(channel), turned(profile), this.m, this.skin, { ...o, cols: this.k.n(o.cols ?? 26) }); }
  ball(channel: string, at: [number, number, number], r: number | [number, number, number], o: { rows?: number; cols?: number; warp?: (p: Vector3) => void; x?: number; y?: number; z?: number } = {}): void {
    const s = typeof r === 'number' ? [r, r, r] : r, d = Math.PI / 180;
    ball(this.k.sink(channel), this.m.clone().multiply(new Matrix4().makeTranslation(...at)).multiply(new Matrix4().makeRotationY((o.y ?? 0) * d)).multiply(new Matrix4().makeRotationX((o.x ?? 0) * d)).multiply(new Matrix4().makeRotationZ((o.z ?? 0) * d)).scale(V(s[0], s[1], s[2])), this.skin, { rows: o.rows ?? 8, cols: this.k.n(o.cols ?? 12), warp: o.warp });
  }
  /** A cord through points of the place, `w` thick in its own measure. */
  cord(channel: string, pts: [number, number, number][], w: number | [number, number] | ((f: number) => number | [number, number]), o: SweepOpts = {}): void { this.line(channel, pts.map((p) => this.at(...p)), w, o); }
  line(channel: string, pts: Vector3[], w: number | [number, number] | ((f: number) => number | [number, number]), o: SweepOpts = {}): void {
    const s = (v: number | [number, number]): number | [number, number] => (typeof v === 'number' ? v * this.r : [v[0] * this.r, v[1] * this.r]);
    sweep(this.k.sink(channel), pts, typeof w === 'function' ? (f) => s(w(f)) : typeof w === 'number' ? w * this.r : () => s(w), typeof this.skin === 'function' ? this.skin : this.skin, { cols: 7, caps: !o.closed, ...o });
  }
  /** A closed cord round it: [radius, height] by the turn, 0 ahead, a quarter of a turn (`a` in radians) its left. */
  hoop(channel: string, at: (a: number) => [number, number], w: number | [number, number] | ((f: number) => number | [number, number]), o: SweepOpts & { n?: number } = {}): void {
    const n = this.k.n(o.n ?? 32);
    this.line(channel, Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, [r, y] = at(a); return this.at(Math.sin(a) * r, y, Math.cos(a) * r); }), w, { closed: true, ...o });
  }
}

/** The hat's place (`Kit.crown`): one unit is the inside of its brow band, 0 the height of the band; `dome` how high the skull comes up in it. The hair under it is pressed. */
export function hat(k: Kit, o: { size?: number; x?: number; z?: number; bare?: boolean } = {}): Spot {
  const a = k.crown(), r = a.r * (o.size ?? 1);
  if (!o.bare) k.cap(a.at, r * 1.05);
  return new Spot(k, a.m.clone().scale(V(r, r, r)), r, k.on(a.bone), a.dome / r).turn({ x: o.x, z: o.z });
}

export interface Eye { p: Vector3; r: number; n: Vector3; bone: string; skin: Skin }
/** The left eye: its middle, how big, the way it looks, and the bone it sits in. The biggest, on an animal with more than two. */
export function eye(k: Kit): Eye {
  const all = k.rims.filter((e) => e.at[0] > 0).sort((a, b) => b.r - a.r)[0], name = 'Left' + (k.skel.roles.eye ?? 'Eye');
  if (!all) throw new Error('an animal without eyes');
  const p = V(...all.at), s = (k.fur ?? k.mesh).sinks.get('pupil'), n = V(0, 0, 0), q = V(0, 0, 0);
  if (s) for (let i = 0; i < s.count; i++) if (q.fromArray(s.pos, i * 3).distanceTo(p) < all.r * 1.3) n.add(q).sub(p);
  if (n.lengthSq() < 1e-8) n.set(0.7, 0, 0.7);
  const up = k.skel.has(name) ? k.skel.names[k.skel.parent[k.skel.index[name]]] : k.skel.roles.head;
  return { p, r: all.r, n: n.normalize(), bone: up, skin: k.on(up) };
}
export const mirror = (p: Vector3): Vector3 => V(-p.x, p.y, p.z);

export interface Neck { p: Vector3; r: number; d: Vector3; ring: RingPoint[]; at(turn: number): RingPoint; skin: (p: Vector3) => Skin }
/** Round the neck: the points of a band that has been laid there, and which of them is in front (under a neck that goes ahead, before one that stands up). `at` goes round from the front by the left, 0 to 1. */
export function round(k: Kit, ring: RingPoint[], a: Anchor = k.collar()): Neck {
  const n = ring.length, f = V(0, -Math.max(0.15, Math.abs(a.ahead.z)), Math.abs(a.ahead.y)), c = ring.reduce((m, e) => m.add(e.p), V(0, 0, 0)).multiplyScalar(1 / n);
  // (it starts in the middle plane, above or below)
  const front = ring[0].p.clone().sub(c).dot(f) > ring[Math.round(n / 2) % n].p.clone().sub(c).dot(f) ? 0 : n / 2;
  // (which way round is the left)
  const way = ring[Math.round(front + n / 4) % n].p.x >= c.x ? 1 : -1;
  const at = (t: number): RingPoint => { const v = (((front + way * t * n) % n) + n) % n, i = Math.floor(v), e = ring[i % n], g = ring[(i + 1) % n]; return { p: e.p.clone().lerp(g.p, v - i), n: e.n.clone().lerp(g.n, v - i).normalize() }; };
  return { p: c, r: a.r, d: a.ahead.clone(), ring, at, skin: k.neckAt };
}

export interface Back { p: Vector3; n: Vector3; along: Vector3; r: number; c: Vector3; skin: Skin; bone: string }
/**
 * A place in the middle of the back, `f` of the way from the hips (0) to the shoulders (1), whichever way the trunk
 * stands: over it on four legs, behind it on a penguin. `n` out of it, `along` to the head, `r` half the trunk's width.
 */
export function back(k: Kit, f = 0.6): Back {
  const { roles, names } = k.skel, own = k.anchors.girth ? null : k.anchors.neck;
  // (a serpent has none but what is behind its neck)
  if (own) {
    const a = k.collar(), n = square(V(0, 1, 0).addScaledVector(V(0, 0, -1), Math.abs(a.ahead.y)), a.ahead), c = a.at.clone().addScaledVector(a.ahead, -a.r * 1.3), p = k.flesh.hit(c, n, 1) ?? c.clone().addScaledVector(n, a.r);
    return { p, n, along: a.ahead.clone(), r: a.r, c, skin: k.skinAt(p), bone: a.bone };
  }
  const line = [...[...roles.back].reverse(), names[0], ...roles.front].map((b) => V(...k.j(b))), g = k.anchors.girth, lo = line[0], hi = line.length > 1 && line[line.length - 1].distanceTo(lo) > g.r * 0.4 ? line[line.length - 1] : (k.anchors.neck?.at ?? lo).clone(), d = hi.clone().sub(lo).setX(0).normalize(), along = d.lengthSq() > 0.5 ? d : V(0, 0, 1);
  if (along.z < 0 && along.y < 0.5) along.negate();
  const n = square(V(0, along.z, -along.y), along), c0 = lo.clone().lerp(hi, f), c = V(0, c0.y, c0.z), low = k.flesh.hit(c, n.clone().negate(), 2, true), top = k.flesh.hit(c, n, 2, true) ?? g.at;
  if (low) c.copy(low).lerp(top, 0.5);
  const p = k.flesh.hit(c, n, 2, true) ?? top, w = k.flesh.hit(c, [1, 0, 0], 2, true), skin = k.trunkAt(p), b = skin.reduce((m, v, i) => (v > skin[m] ? i : m), 0);
  return { p, n: V(0, 0, 0).copy(k.flesh.normal(p.x, p.y, p.z, V(0, 0, 0), undefined, true)).setX(0).lerp(n, 0.5).normalize(), along: square(along, n), r: w ? w.x - c.x : g.r, c, skin, bone: names[b] };
}
/** The middle of a level trunk by how far along it (`z`): for what is laid over the ribs at an angle. */
export function core(k: Kit): (z: number) => Vector3 {
  const l = backLine(k, 0, 1, 13);
  return (z) => { let i = 0; while (i < l.length - 2 && z > l[i + 1][2]) i++; const [a, b] = [l[i], l[i + 1]]; return V(0, lerp(a[1], b[1], clamp((z - a[2]) / (b[2] - a[2] || 1), -0.3, 1.3)), z); };
}
/** A place on the ribs: `a` radians round from the top by the left, `off` out from the skin. */
export function onRibs(k: Kit, c: Vector3, a: number, off: number): Vector3 {
  const p = k.flesh.hit(c, [Math.sin(a), Math.cos(a), 0], 2, true) ?? c.clone();
  return p.addScaledVector(k.flesh.normal(p.x, p.y, p.z, V(0, 0, 0), undefined, true), off);
}
/** A `Spot` on the back, `r` its unit: +Y out of it, +Z to the head. */
export function onBack(k: Kit, b: Back, r: number, off = 0): Spot {
  const z = square(b.along, b.n), x = V(0, 0, 0).crossVectors(b.n, z);
  return new Spot(k, new Matrix4().makeBasis(x, b.n, z).setPosition(b.p.clone().addScaledVector(b.n, off)).scale(V(r, r, r)), r, b.skin);
}
/** A `Spot` at a place of the skin, by the way out of it and the way that is up in it. */
export function facing(k: Kit, p: Vector3, n: Vector3, up: Vector3, r: number, skin: Skin | ((p: Vector3) => Skin) = k.skinAt(p)): Spot {
  const y = n.clone().normalize(), z = square(up, y), x = V(0, 0, 0).crossVectors(y, z);
  return new Spot(k, new Matrix4().makeBasis(x, y, z).setPosition(p).scale(V(r, r, r)), r, skin);
}

// ---- small things ----------------------------------------------------------------------------------------------------------------------------

/** A bow at a place that faces `n`, `up` the way its knot stands: two loops with the folds that run out of the knot, `ends` as long as its loops (0 none). */
export function bow(k: Kit, channel: string, at: Vector3, n: Vector3, up: Vector3, size: number, skin: Skin, o: { ends?: number; knot?: string; edge?: string; wide?: number } = {}): void {
  const y = square(up, n), x = V(0, 0, 0).crossVectors(y, n).normalize(), ends = o.ends ?? 0.8, wide = o.wide ?? 1;
  for (const s of [1, -1]) {
    const point = (u: number, v: number, side: number, out: Vector3) => {
      const a = u * 2 - 1, w = (0.17 + 0.42 * Math.pow(v, 0.75) - 0.09 * Math.pow(v, 6)) * wide, deep = Math.sin(Math.PI * Math.min(1, v * 0.96 + 0.04)) * 0.19 * (1 - a * a * 0.7) + 0.035 * (v < 0.98 ? 1 : 0), fold = 0.045 * Math.cos(a * 7) * (1 - v * 0.6) * v * 2;
      return out.copy(at).addScaledVector(x, s * size * (0.04 + v * (1 - 0.07 * a * a))).addScaledVector(y, a * w * size).addScaledVector(n, size * (0.1 + side * deep + fold));
    };
    for (const side of [1, -1]) sheet(k.sink(channel), 8, 8, (u, v, out) => { point(u, v, side, out); }, () => skin, n.clone().multiplyScalar(side));
    if (o.edge) for (const u of [0.02, 0.98]) k.cord(o.edge, [0.12, 0.4, 0.7, 1].map((v) => point(u, v, 0.4, V(0, 0, 0))), size * 0.022, skin, { cols: 5 });
    if (ends) {
      // cut to a swallow's tail
      const P = (u: number, v: number, lift: number) => { const a = u * 2 - 1, l = ends * (v - (v > 0.8 ? (1 - Math.abs(a)) * 0.16 * (v - 0.8) * 5 : 0)); return at.clone().addScaledVector(x, s * size * (0.07 + 0.42 * l) + a * size * (0.07 + 0.11 * v) * wide).addScaledVector(y, -size * l * 0.95).addScaledVector(n, size * (lift + 0.05 + 0.07 * Math.sin(v * 5 + s) * v)); };
      for (const side of [1, -1]) sheet(k.sink(channel), 8, 6, (u, v, out) => { out.copy(P(u, v, side * 0.014)); }, () => skin, n.clone().multiplyScalar(side));
    }
  }
  const s = facing(k, at.clone().addScaledVector(n, size * 0.13), n, y, size, skin);
  s.ball(o.knot ?? channel, [0, 0, 0], [0.19, 0.16, 0.23], { rows: 7, cols: 10, warp: (p) => { p.x *= 1 - 0.2 * Math.cos(p.z * 5); } });
}
/** An open flower that faces `n`: `n1` petals round a middle that stands out. */
export function daisy(k: Kit, petal: string, middle: string, at: Vector3, n: Vector3, size: number, skin: Skin, o: { petals?: number; wide?: number; cup?: number; turn?: number } = {}): void {
  const s = facing(k, at, n, Math.abs(n.y) > 0.9 ? V(0, 0, 1) : V(0, 1, 0), size, skin), c = o.petals ?? 9, w = o.wide ?? 0.2, cup = o.cup ?? 14;
  for (let i = 0; i < c; i++) {
    const a = (i / c) * 360 + (o.turn ?? 0), e = s.turn({ y: a });
    e.ball(petal, [0, 0.1 + 0.02 * (i % 2), 0.56], [w, 0.045, 0.45], { rows: 5, cols: 8, x: -cup - (i % 3) * 5, warp: (p) => { p.x *= 0.75 + 0.35 * p.z; p.y += p.z * p.z * 0.6; } });
  }
  s.ball(middle, [0, 0.12, 0], [0.27, 0.17, 0.27], { rows: 5, cols: 10 });
}
/** A rose: cups of petals one in the other, each turned against the last. */
export function rose(k: Kit, petal: string, at: Vector3, n: Vector3, size: number, skin: Skin, turn = 0): void {
  const s = facing(k, at, n, Math.abs(n.y) > 0.9 ? V(0, 0, 1) : V(0, 1, 0), size, skin);
  for (const [r, h, c, t] of [[0.98, 0.42, 5, 0], [0.68, 0.62, 4, 40], [0.38, 0.74, 3, 10]]) {
    const w = s.turn({ y: turn + t }), lobe = (p: Vector3, q: number, i: number) => { const l = Math.abs(Math.sin(q * c * 0.5)), rim = i < 3 ? 1 : 0; p.y += rim * (l - 0.7) * 0.16; const g = 1 - (1 - l) * 0.12; p.x *= g; p.z *= g; };
    w.lathe(petal, [[r * 1.02, h - 0.05], [r, h], [r * 0.9, h - 0.02], [r * 0.78, h * 0.62], [r * 0.55, h * 0.4], [0, h * 0.34]].reverse() as [number, number][], { cols: 13, warp: (p, q, i) => lobe(p, q, 5 - i) });
    w.lathe(petal, [[r * 1.02, h - 0.05], [r * 0.96, h * 0.6], [r * 0.68, 0.1], [0.1, 0]], { cols: 13, warp: (p, q, i) => lobe(p, q, 3 - i) });
  }
  s.ball(petal, [0, 0.62, 0], [0.16, 0.2, 0.16], { rows: 5, cols: 8 });
}
/** A pointed leaf that lies out from a place. */
export function leaf(k: Kit, channel: string, at: Vector3, dir: Vector3, n: Vector3, len: number, skin: Skin): void {
  k.lock(at, dir, { len, wide: len * 0.24, thick: 0.13, droop: 0.12, belly: 0.42, points: 7, flat: V(0, 0, 0).crossVectors(dir, n).normalize(), skin, sink: channel });
}
/** A round bell with its slit, hanging from a place. */
export function jingle(k: Kit, channel: string, at: Vector3, r: number, skin: Skin, dark: string, down = V(0, -1, 0)): void {
  const s = facing(k, at.clone().addScaledVector(down, r * 1.25), down.clone().negate(), V(0, 0, 1), r, skin);
  s.lathe(channel, [[0, 1], [0.3, 0.95], [0.62, 0.78], [0.86, 0.5], [0.98, 0.16], [1.1, 0.1], [1.13, 0], [1.1, -0.1], [0.98, -0.16], [0.86, -0.5], [0.62, -0.78], [0.3, -0.95], [0, -1]], { cols: 18 });
  s.hoop(channel, () => [0.2, 1.12], 0.09, { n: 10, cols: 5 });
  // the slit under it, a hole at each end
  s.cord(dark, [[-0.62, -0.74, 0], [-0.3, -0.945, 0], [0, -1.0, 0], [0.3, -0.945, 0], [0.62, -0.74, 0]], [0.055, 0.03], { cols: 5 });
  for (const x of [-0.62, 0.62]) s.ball(dark, [x, -0.72, 0], 0.13, { rows: 4, cols: 8 });
}
/** How much of a thing that hangs `need` down from a place has room there over the ground (0 to 1): a low animal wears it shorter. */
export const room = (k: Kit, p: Vector3, need: number): number => (k.skel.afloat ? 1 : clamp((p.y - 0.008) / need, 0, 1));
/** A ball of wool ends. */
export function pompon(s: Spot, channel: string, at: [number, number, number], r: number, n = 46): void {
  s.ball(channel, at, r * 0.82, { rows: 7, cols: 12 });
  const c = s.at(...at), R = r * s.r, skin = typeof s.skin === 'function' ? s.skin(c) : s.skin;
  for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, q = i * 2.39996, w = Math.sqrt(1 - y * y), d = V(Math.cos(q) * w, y, Math.sin(q) * w); s.k.lock(c.clone().addScaledVector(d, R * 0.62), d.clone().add(V(0.2 * Math.sin(i * 7.1), -0.15, 0.2 * Math.cos(i * 5.3))), { len: R * (0.5 + 0.12 * Math.sin(i * 3.7)), wide: R * 0.2, thick: 0.7, belly: 0.55, points: 4, skin, sink: channel }); }
}
/** Fur along a rim: short thick locks out of a rolled edge. */
export function furred(k: Kit, channel: string, pts: Vector3[], ways: Vector3[], w: number, skin: (i: number) => Skin): void {
  pts.forEach((p, i) => { for (const t of [-1, -0.33, 0.33, 1]) { const next = pts[(i + 1) % pts.length], along = next.clone().sub(p).normalize(), side = V(0, 0, 0).crossVectors(along, ways[i]), d = ways[i].clone().addScaledVector(side, t * 1.25 + 0.2 * Math.sin(i * 5.1)).addScaledVector(along, 1.3 + 0.5 * Math.sin(i * 3.3 + t * 4)); k.lock(p.clone().lerp(next, 0.4 * (t + 1)).addScaledVector(d.normalize(), w * 0.42), d, { len: w * (0.95 + 0.2 * Math.sin(i * 2.7 + t * 2)), wide: w * 0.33, thick: 0.6, droop: 0.3, belly: 0.4, points: 3, skin: skin(i), sink: channel }); } });
}
/** A spring: a cord wound round a line. */
export const coil = (a: Vector3, b: Vector3, r: number, turns: number, up: Vector3): Vector3[] => { const d = b.clone().sub(a).normalize(), x = square(up, d), y = V(0, 0, 0).crossVectors(d, x), n = turns * 9; return Array.from({ length: n + 1 }, (_, i) => { const f = i / n, q = f * turns * TAU, w = r * Math.min(1, f * 6, (1 - f) * 6); return a.clone().lerp(b, f).addScaledVector(x, Math.cos(q) * w).addScaledVector(y, Math.sin(q) * w); }); };
export { clamp, lerp, TAU };
