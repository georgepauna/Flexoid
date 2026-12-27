import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, sweep } from '../core/builder';
import type { Sink } from '../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { lathe } from '../core/prims';
import { QUADRUPED } from './clips/quadruped';
import type { TubeKey } from './flesh';
import { stride } from './gait';
import { curve, Kit, v3 } from './kit';
import type { Spot } from './paint';
import { APose, blinks, hold, keys, LegPose, ramp, wave } from './pose';
import { SerpentSkel, where, Where } from './serpents';
import type { V3 } from './skel';
import type { AnimalClip, ClipContext, ClipKind, Manner, Traits } from './types';

/**
 * What a crocodile and a lizard have in common: a long body on legs that stand out to the side, a wave that goes
 * through all of it as it walks, scales, spines and plates, and the clips that go with that.
 *
 * The skeleton is a `ReptileSkel`: the body's middle line is known closely (as a snake's is: `place`, `wide`, `on`, and
 * `where(p, skel)` says of any point how far behind the head's joint it is, `s`, and how far round from the back), so
 * paint, plates, spines and cloth are laid along it even where a tail is curled up.
 */
const FINE = 256, DEG = Math.PI / 180;
/** A place of the middle line, from the head's joint back to the end of the tail: where, half its width, how far it goes up and down from there; the joint of a bone that lies here. */
export interface Station { y: number; z: number; w: number; up: number; dn: number; bone?: string }
export interface Limb { root: V3; mid: V3; end: V3; ball: V3 }
export interface ReptileBuild {
  /** `Head`, the neck from the head back (`Neck2`, `Neck1`), `Chest`, `Fore`, `Body` (the root), `Loin`, `Hips`, `Tail1` must be named among them. */
  line: Station[];
  /** How many bones the tail has (10). */
  tail?: number;
  jaw: V3;
  eye: V3;
  /** Left ones: the shoulder, the elbow, the wrist, the ball of the hand; the hip, the knee, the heel, the ball of the foot. */
  arm: Limb;
  leg: Limb;
}
export class ReptileSkel extends SerpentSkel {
  /** Where a bone's joint is on the line. */
  sOf: Record<string, number> = {};
  /** From the head's joint to the shoulders, the hips, the root of the tail. */
  neckEnd = 0;
  hip = 0;
  tailAt = 0;
  /** What a species wants to remember of its shape. */
  notes: Record<string, number> = {};
  /** How it winds as it walks and as it runs. */
  winds: { walk: Winding; run: Winding } = { walk: { girdle: 13, tail: 22 }, run: { girdle: 19, tail: 34 } };
}
export const rep = (k: Kit): ReptileSkel => k.skel as ReptileSkel;

/** The skeleton of a sprawling animal. */
export function sprawler(b: ReptileBuild): ReptileSkel {
  const s = new ReptileSkel(), pts = b.line.map((q) => new Vector3(0, q.y, q.z)), c = curve(pts), len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const long = (s.long = len[len.length - 1]), width = curve(b.line.map((q, i) => new Vector3(len[i], q.w, 0))), high = curve(b.line.map((q, i) => new Vector3(len[i], q.up, q.dn)));
  // (`curve` goes by its own length: the widths are read at the place that is `s` along)
  const read = (f: (v: number) => Vector3, at: number): Vector3 => { let lo = 0, hi = 1; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (f(m).x < at) lo = m; else hi = m; } return f((lo + hi) / 2); };
  for (let i = 0; i <= FINE; i++) {
    const v = (i / FINE) * long, w = read(width, v), h = read(high, v);
    s.girth.push([Math.max(0.002, w.y), Math.max(0.002, h.y), Math.max(0.002, h.z)]);
    const p = c(i / FINE), d = c(Math.max(0, i / FINE - 0.004)).sub(c(Math.min(1, i / FINE + 0.004))).normalize(), x = new Vector3(1, 0, 0);
    s.fine.push({ p, d, u: new Vector3().crossVectors(d, x).normalize(), x });
  }
  s.flat = Float64Array.from(s.fine.flatMap((q) => [q.p, q.d, q.u, q.x].flatMap((v) => [v.x, v.y, v.z])));
  b.line.forEach((q, i) => { if (q.bone) s.sOf[q.bone] = len[i]; });
  const need = (n: string): V3 => { const i = b.line.findIndex((q) => q.bone === n); if (i < 0) throw new Error(`no station for ${n}`); return [0, b.line[i].y, b.line[i].z]; };
  const necks = b.line.filter((q) => q.bone?.startsWith('Neck')).map((q) => q.bone!).reverse(), nt = b.tail ?? 10, t0 = s.sOf.Tail1;
  s.bone('Body', null, need('Body')).bone('Loin', 'Body', need('Loin')).bone('Hips', 'Loin', need('Hips')).bone('Fore', 'Body', need('Fore')).bone('Chest', 'Fore', need('Chest'));
  necks.forEach((n, i) => s.bone(n, i ? necks[i - 1] : 'Chest', need(n)));
  const head = need('Head');
  s.bone('Head', necks[necks.length - 1], head).bone('Jaw', 'Head', b.jaw).pair('Eye', 'Head', b.eye).pair('Lid', 'Head', b.eye);
  const tail = Array.from({ length: nt }, (_, i) => `Tail${i + 1}`);
  tail.forEach((n, i) => { const v = lerp(t0, long, i / nt); s.sOf[n] = v; s.bone(n, i ? tail[i - 1] : 'Hips', s.place(v).p.toArray() as V3); });
  // (a girdle of its own over each leg, which turns with it as a shoulder blade does)
  s.pair('Blade', 'Chest', [b.arm.root[0] * 0.5, b.arm.root[1], b.arm.root[2]]).pair('Haunch', 'Hips', [b.leg.root[0] * 0.5, b.leg.root[1], b.leg.root[2]]);
  for (const [n, up, p] of [['UpperArm', 'Blade', b.arm.root], ['Forearm', 'UpperArm', b.arm.mid], ['Hand', 'Forearm', b.arm.end], ['Paw', 'Hand', b.arm.ball], ['Thigh', 'Haunch', b.leg.root], ['Shin', 'Thigh', b.leg.mid], ['Foot', 'Shin', b.leg.end], ['Toe', 'Foot', b.leg.ball]] as const) s.pair(n, up, p);
  for (const [side, sg, q] of [['Left', 1, 'L'], ['Right', -1, 'R']] as const) {
    s.legs.push({ id: 'F' + q, side: sg, kind: 'fore', bones: ['UpperArm', 'Forearm', 'Hand'].map((n) => side + n), toe: side + 'Paw', fold: [1, 0.3] });
    s.legs.push({ id: 'H' + q, side: sg, kind: 'hind', bones: ['Thigh', 'Shin', 'Foot'].map((n) => side + n), toe: side + 'Toe', fold: [1, 0.7] });
  }
  s.roles = { front: ['Fore', 'Chest'], back: ['Loin', 'Hips'], neck: necks, head: 'Head', jaw: 'Jaw', tail, ears: [], eye: 'Eye', lid: 'Lid', wing: [] };
  s.spine = [...tail].reverse().concat('Hips', 'Loin', 'Body', 'Fore', 'Chest', necks);
  s.neckEnd = s.sOf.Chest;
  s.hip = s.sOf.Hips;
  s.tailAt = t0;
  return s;
}

/** The body in one skin along its line, from `a` to `b` behind the head, on these bones. `wide` changes a place's half widths. */
export function along(k: Kit, part: string, a: number, b: number, bones: string[], n: number, o: { k?: number; e?: number; wide?: (s: number, r: [number, number, number]) => [number, number, number] } = {}): void {
  const s = rep(k), keys: TubeKey[] = Array.from({ length: n }, (_, i) => { const v = lerp(a, b, i / (n - 1)), q = s.place(v).p, r = s.wide(v); return { p: [q.x, q.y, q.z], r: o.wide ? o.wide(v, r) : r }; });
  k.flesh.tube({ part, bones, keys, k: o.k ?? 0.004, e: o.e });
}
/** The trunk, the neck and the tail: three pieces that lie in each other where they meet. */
export function trunk(k: Kit, o: { neck?: number; body?: number; tail?: number; e?: number } = {}): void {
  const s = rep(k), nk = s.roles.neck, t = s.roles.tail, half = Math.ceil(t.length * 0.45), at = (n: string) => s.sOf[n], lap = 0.035;
  along(k, 'trunk', at('Chest') - lap, s.tailAt + lap, [nk[0], 'Chest', 'Fore', 'Body', 'Loin', 'Hips', t[0]], o.body ?? 9, { e: o.e });
  along(k, 'neck', 0, at('Chest') + lap, ['Head', ...[...nk].reverse(), 'Chest', 'Fore'], o.neck ?? 5);
  along(k, 'tail', s.tailAt - lap, at(t[half]) + lap, ['Loin', 'Hips', ...t.slice(0, half + 1)], o.tail ?? 7);
  along(k, 'tail', at(t[half]) - lap * 0.6, s.long, t.slice(half - 1), o.tail ?? 7);
}
/** One toe: which way (degrees out from straight ahead), how long, how thick at its root. */
export interface Toe { way: number; long: number; r: number }
export interface LimbLook {
  /** Half widths: at the root, over the elbow, below it, at the wrist; [along the body, up and down]. */
  r: [number, number][];
  /** The hand: half its width, how high. */
  palm: [number, number];
  toes: Toe[];
  web?: number;
  /** Discs at the ends of the toes, in half widths of the toe. */
  pad?: number;
}
/** Where a toe goes from and to, on the left. */
export function toeLine(ball: V3, t: Toe, back = 0.3): [V3, V3] {
  const a = t.way * DEG, d: [number, number] = [Math.sin(a), Math.cos(a)];
  return [[ball[0] - d[0] * t.long * back, ball[1], ball[2] - d[1] * t.long * back], [ball[0] + d[0] * t.long, t.r * 0.95, ball[2] + d[1] * t.long]];
}
/** Both forelegs, or both hind legs, from the body to the toes. */
export function limb(k: Kit, kind: 'arm' | 'leg', o: LimbLook, join = 0.03): void {
  const f = k.flesh, names = kind === 'arm' ? ['UpperArm', 'Forearm', 'Hand', 'Paw'] : ['Thigh', 'Shin', 'Foot', 'Toe'], [a, b, c, d] = names.map((n) => k.j('Left' + n)), girdle = kind === 'arm' ? 'LeftBlade' : 'LeftHaunch', bones = [girdle, ...names.map((n) => 'Left' + n)], mix = (p: V3, q: V3, v: number): V3 => [lerp(p[0], q[0], v), lerp(p[1], q[1], v), lerp(p[2], q[2], v)], [r0, r1, r2, r3] = o.r;
  f.both(() => f.limb(kind, join, () => {
    const inn = mix(k.j(girdle), a, 0.35);
    f.tube({ part: kind, bones: bones.slice(0, 4), side: [0, 0, 1], k: 0.012, keys: [{ p: inn, r: r0 }, { p: a, r: r0 }, { p: mix(a, b, 0.5), r: [(r0[0] + r1[0]) * 0.52, (r0[1] + r1[1]) * 0.52] }, { p: b, r: r1 }, { p: mix(b, c, 0.32), r: r2 }, { p: mix(b, c, 0.72), r: [lerp(r2[0], r3[0], 0.8), lerp(r2[1], r3[1], 0.8)] }, { p: c, r: r3 }] });
    const [pw, ph] = o.palm;
    f.tube({ part: kind + 'Foot', bones: ['Left' + names[2], 'Left' + names[3]], k: 0.012, keys: [{ p: c, r: [r3[0] * 0.95, r3[1] * 0.9] }, { p: mix(c, d, 0.6), r: [pw * 0.8, ph * 1.15] }, { p: [d[0], d[1], d[2]], r: [pw, ph] }] });
    for (const t of o.toes) {
      const [p, q] = toeLine(d, t), m = mix(p, q, 0.62);
      f.tube({ part: 'toe', bones: ['Left' + names[3]], k: 0.005, keys: [{ p, r: t.r }, { p: [m[0], Math.max(m[1], t.r * 1.02), m[2]], r: t.r * 0.92 }, { p: q, r: o.pad ? t.r * 0.8 : t.r * 0.72 }] });
      if (o.pad) f.ball({ part: 'pad', bone: 'Left' + names[3], at: [q[0], t.r * 0.62, q[2]], r: [t.r * o.pad, t.r * 0.62, t.r * o.pad], k: 0.004 });
    }
    // the web between them
    if (o.web) for (let i = 0; i + 1 < o.toes.length; i++) { const [p, q] = toeLine(d, o.toes[i]), [, q2] = toeLine(d, o.toes[i + 1]), e = mix(q, q2, 0.5); f.tube({ part: 'web', bones: ['Left' + names[3]], k: 0.004, keys: [{ p, r: [pw * 0.4, ph * 0.5] }, { p: mix(p, e, o.web), r: [q[0] === q2[0] ? 0.01 : Math.hypot(q[0] - q2[0], q[2] - q2[2]) * 0.34, 0.0055] }] }); }
  }));
}
/** A claw at the end of every toe. */
export function clawed(k: Kit, kind: 'arm' | 'leg', toes: Toe[], len: number, r: number, skip = 0): void {
  const bone = kind === 'arm' ? 'Paw' : 'Toe', d = k.j('Left' + bone);
  toes.slice(0, toes.length - skip).forEach((t) => { const [p, q] = toeLine(d, t), a = v3(p), b = v3(q), w = b.clone().sub(a).setY(0).normalize(), at = b.clone().addScaledVector(w, t.r * 0.35); k.claws(bone, [[at.x, t.r * 1.05, at.z]], len, r, { ahead: [w.x, 0.1, w.z], drop: 0.55 }); });
}

/** A place on the skin itself, `s` behind the head and `round` degrees from the back down its left, and the way out there. */
export function skinAt(k: Kit, s: number, round: number, trunkOnly = true): { p: Vector3; n: Vector3; d: Vector3 } {
  const q = rep(k).place(s), w = rep(k).wide(s), a = round * DEG, dir = q.x.clone().multiplyScalar(Math.sin(a) * w[0]).addScaledVector(q.u, Math.cos(a) * (Math.cos(a) > 0 ? w[1] : w[2])), far = dir.length() * 1.6 + 0.05, p = k.flesh.hit(q.p, dir, far, trunkOnly) ?? q.p.clone().add(dir);
  return { p, n: k.flesh.normal(p.x, p.y, p.z, new Vector3(), undefined, trunkOnly), d: q.d };
}
const _a = new Vector3(), _b = new Vector3(), _n = new Vector3();
/** One flat three-cornered face. */
export function face(s: Sink, a: Vector3, b: Vector3, c: Vector3, skin: Skin, out: Vector3): void {
  _n.crossVectors(_a.copy(b).sub(a), _b.copy(c).sub(a)).normalize();
  if (!(_n.lengthSq() > 0.5)) return;
  const f = _n.dot(out) < 0, n = _n.clone().multiplyScalar(f ? -1 : 1), i = s.count;
  for (const p of f ? [a, c, b] : [a, b, c]) s.vertex(p, n, p.x * 4 + p.y * 2, p.z * 4, skin);
  s.idx.push(i, i + 1, i + 2);
}
/** A bony plate with a keel along it that rises towards its hind end: `long` along the body, `wide` across, `high` at its highest. It lies `sunk` in the skin. */
export function plate(k: Kit, sink: Sink, at: { p: Vector3; n: Vector3; d: Vector3 }, long: number, wide: number, high: number, o: { lean?: number; sunk?: number; peak?: number; skin?: Skin } = {}): void {
  const n = at.n, d = at.d.clone().addScaledVector(n, -at.d.dot(n)).normalize(), x = new Vector3().crossVectors(n, d).normalize(), sk = o.skin ?? k.skinAt(at.p), sunk = o.sunk ?? 0.004, q = (a: number, b: number, h: number) => at.p.clone().addScaledVector(x, a * wide * 0.5).addScaledVector(d, b * long * 0.5).addScaledVector(n, h - sunk);
  // (a border that lies a little higher than the skin, then up to the keel)
  const rim = [q(-0.78, 1, 0), q(0.78, 1, 0), q(1, 0.55, 0), q(1, -0.7, 0), q(0.7, -1, 0), q(-0.7, -1, 0), q(-1, -0.7, 0), q(-1, 0.55, 0)], e = sunk + Math.min(high * 0.35, 0.006), up = [[-0.66, 0.84], [0.66, 0.84], [0.84, 0.46], [0.84, -0.6], [0.56, -0.86], [-0.56, -0.86], [-0.84, -0.6], [-0.84, 0.46]].map(([a, b]) => q(a, b, e)), pk = o.peak ?? -0.5, k0 = q(0, 0.7, e + high * 0.25), k1 = q(o.lean ?? 0, pk, sunk + high), k2 = q((o.lean ?? 0) * 0.5, -0.86, e + high * 0.3);
  for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, out = up[i].clone().sub(at.p); face(sink, rim[i], rim[j], up[j], sk, out); face(sink, rim[i], up[j], up[i], sk, out); }
  const ring: [number, number, Vector3][] = [[0, 1, k0], [1, 2, k0], [2, 3, k1], [3, 4, k1], [4, 5, k2], [5, 6, k1], [6, 7, k1], [7, 0, k0]];
  for (const [i, j, c] of ring) face(sink, up[i], up[j], c, sk, n);
  for (const [i, a, b] of [[2, k0, k1], [7, k0, k1], [4, k1, k2], [5, k1, k2]] as [number, Vector3, Vector3][]) face(sink, up[i], a, b, sk, n);
}
/** A flat blade that stands on the skin: one of the crest along a tail, a comb, a ray. `lean` of its length back. */
export function blade(k: Kit, sink: Sink, at: { p: Vector3; n: Vector3; d: Vector3 }, long: number, thick: number, high: number, o: { lean?: number; skin?: Skin; sunk?: number } = {}): void {
  const n = at.n, d = at.d, x = new Vector3().crossVectors(n, d).normalize(), sk = o.skin ?? k.skinAt(at.p), lean = o.lean ?? 0.45, q = (a: number, b: number, h: number) => at.p.clone().addScaledVector(x, a).addScaledVector(d, b).addScaledVector(n, h - (o.sunk ?? 0.008));
  const f = q(0, long * 0.55, 0), b = q(0, -long * 0.55, 0), l = q(thick, -long * 0.05, 0), r = q(-thick, -long * 0.05, 0), tip = q(0, -long * lean, high), ml = q(thick * 0.55, -long * 0.18, high * 0.5), mr = q(-thick * 0.55, -long * 0.18, high * 0.5), mf = q(0, long * 0.2, high * 0.55), mb = q(0, -long * 0.52, high * 0.5);
  for (const [m, base, o2] of [[ml, l, x], [mr, r, x.clone().negate()]] as const) { face(sink, f, base, m, sk, o2); face(sink, f, m, mf, sk, o2); face(sink, mf, m, tip, sk, o2); face(sink, base, b, m, sk, o2); face(sink, b, mb, m, sk, o2); face(sink, mb, tip, m, sk, o2); }
}

// ---- what they wear ------------------------------------------------------------------------------------------------------------------------------
/** Plates, spines and combs (what `coat` drew under these names) give way under cloth and straps as fur does: `Kit.press` lays them flat too. Called once they are drawn. */
export function yields(k: Kit, ...kinds: string[]): void {
  const was = k.press.bind(k);
  k.press = (pts: Vector3[], near: number, o?: Parameters<Kit['press']>[2]) => {
    was(pts, near, o);
    if (!k.fur || !pts.length) return;
    const r = near + 0.014, tall = 0.13, low = new Vector3(Infinity, Infinity, Infinity), high = low.clone().negate(), p = new Vector3();
    for (const q of pts) low.min(q), high.max(q);
    low.addScalar(-tall);
    high.addScalar(tall);
    for (const t of k.tags) {
      const s = kinds.includes(t.on) && k.fur.sinks.get(t.sink);
      if (s) for (let i = t.from; i < t.to; i++) {
        p.fromArray(s.pos, i * 3);
        if (p.x < low.x || p.y < low.y || p.z < low.z || p.x > high.x || p.y > high.y || p.z > high.z) continue;
        // (near the cloth itself, or so high over it that only its foot is under it)
        const by = pts.some((q) => q.distanceToSquared(p) < r * r), q = by || pts.some((e) => e.distanceToSquared(p) < tall * tall) ? k.flesh.onto(p) : null;
        if (!q || (!by && !pts.some((e) => e.distanceToSquared(q.p) < 0.036 ** 2))) continue;
        q.p.addScaledVector(q.n, -0.005).toArray(s.pos, i * 3);
      }
    }
  };
}
/** A place over the skin: where, the way out, the way to the head, the bones it goes with. */
export interface Edge { p: Vector3; n: Vector3; d: Vector3; skin: Skin }
export function onSkin(k: Kit, s: number, round: number, off = 0): Edge {
  const q = skinAt(k, s, round), skin = k.trunkAt(q.p);
  return { p: q.p.addScaledVector(q.n, off), n: q.n, d: q.d, skin };
}
/**
 * Cloth laid over the back from `a` to `b` behind the head, down to `to` degrees round on either side (180: all the way,
 * joined under the belly), with a hem. `fold` lifts places of it (`f` along, `e` -1 to 1 across). The plates and spines
 * under it are pressed flat. Gives its outside, [along][across, from the right edge to the left].
 */
export function rug(k: Kit, channel: string, a: number, b: number, to: number | ((f: number, side: 1 | -1) => number), o: { off?: number; thick?: number; rows?: number; cols?: number; hem?: string; hemR?: number; fold?: (f: number, e: number) => number; press?: number } = {}): Edge[][] {
  const off = o.off ?? 0.007, thick = o.thick ?? 0.007, R = o.rows ?? Math.max(4, k.n(Math.round((b - a) / 0.026))), C = k.n(o.cols ?? 26), whole = to === 180;
  const grid = Array.from({ length: R + 1 }, (_, i) => Array.from({ length: C + 1 }, (_, j) => { const f = i / R, e = (j / C) * 2 - 1; return onSkin(k, lerp(a, b, f), e * (typeof to === 'number' ? to : to(f, e >= 0 ? 1 : -1)), off + (o.fold?.(f, e) ?? 0)); }));
  k.press(grid.flat().map((q) => q.p), o.press ?? 0.055);
  for (const side of [1, -1]) {
    const P = new Float32Array((R + 1) * (C + 1) * 3), H = new Float32Array(P.length);
    grid.forEach((row, i) => row.forEach((q, j) => { const n = (i * (C + 1) + j) * 3, l = side > 0 ? thick : 0; P.set([q.p.x + q.n.x * l, q.p.y + q.n.y * l, q.p.z + q.n.z * l], n); H.set([q.n.x * side, q.n.y * side, q.n.z * side], n); }));
    addGrid(k.sink(channel), R + 1, C + 1, P, (i, j) => grid[i][j].skin, { hint: H });
  }
  const mid = (q: Edge) => q.p.clone().addScaledVector(q.n, thick * 0.5), r = o.hemR ?? thick * (o.hem ? 1.05 : 0.6), line = (e: Edge[], closed: boolean) => sweep(k.sink(o.hem ?? channel), e.map(mid), r, (_p, f) => e[Math.round(f * (closed ? e.length : e.length - 1)) % e.length].skin, { closed, cols: 6, caps: !closed });
  if (whole) for (const i of [0, R]) line(grid[i].slice(0, C), true);
  else line([...grid.map((q) => q[0]), ...grid[R].slice(1), ...grid.slice(0, R).reverse().map((q) => q[C]), ...grid[0].slice(1, C).reverse()], true);
  return grid.map((row) => row.map((q) => ({ ...q, p: q.p.clone().addScaledVector(q.n, thick) })));
}
/** A line over the skin through places of it, [behind the head, round]. */
export const line = (k: Kit, at: [number, number][], off = 0, n = at.length * 4): Edge[] => { const c = curve(at.map(([s, r]) => new Vector3(s, r / 200, 0))); return Array.from({ length: n + 1 }, (_, i) => { const q = c(i / n); return onSkin(k, q.x, q.y * 200, off); }); };
/** A flat strap along such a line, `wide` and `thick`. */
export function belt(k: Kit, channel: string, e: Edge[], wide: number, thick: number, closed = false): void {
  const N = e.length, prof: [number, number][] = [[-1, 0], [-1, 0.75], [-0.84, 1], [0.84, 1], [1, 0.75], [1, 0]], m = prof.length, P = new Float32Array(N * m * 3), H = new Float32Array(P.length), q = new Vector3();
  e.forEach((c, i) => { const d = e[closed ? (i + 1) % N : Math.min(N - 1, i + 1)].p.clone().sub(e[closed ? (i + N - 1) % N : Math.max(0, i - 1)].p), x = new Vector3().crossVectors(c.n, d).normalize(); prof.forEach(([a, h], j) => { const o = (i * m + j) * 3; q.copy(c.p).addScaledVector(x, a * wide * 0.5).addScaledVector(c.n, h * thick); P.set([q.x, q.y, q.z], o); q.copy(c.n).addScaledVector(x, a * (Math.abs(a) > 0.9 ? 1.5 : 0.2)); H.set([q.x, q.y, q.z], o); }); });
  // (rows and columns turned, so that it may be closed along its length)
  const T = new Float32Array(P.length), G = new Float32Array(P.length);
  for (let i = 0; i < N; i++) for (let j = 0; j < m; j++) for (let v = 0; v < 3; v++) { T[(j * N + i) * 3 + v] = P[(i * m + j) * 3 + v]; G[(j * N + i) * 3 + v] = H[(i * m + j) * 3 + v]; }
  addGrid(k.sink(channel), m, N, T, (_j, i) => e[i].skin, { closed, hint: G });
}
/** A place and three ways to stand a thing up in: `y` up out of it, `z` ahead. */
export function frame(p: Vector3 | V3, y: Vector3 | V3, z: Vector3 | V3, scale = 1): Matrix4 {
  const Y = v3(y).normalize(), Z = v3(z), X = new Vector3().crossVectors(Y, Z).normalize();
  return new Matrix4().makeBasis(X, Y, Z.crossVectors(X, Y)).scale(new Vector3(scale, scale, scale)).setPosition(v3(p));
}
/** Turned on a lathe, its outline written from the bottom up on its outside. */
export const lathed = (k: Kit, channel: string, prof: [number, number][], m: Matrix4, skin: Skin | ((p: Vector3) => Skin), cols = 22, warp?: (p: Vector3, a: number, i: number) => void): void => lathe(k.sink(channel), prof, m, skin, { cols: k.n(cols), warp });
/** A ring of wire or rope. */
export const loop = (k: Kit, channel: string, m: Matrix4, R: number, r: number | [number, number], skin: Skin | ((p: Vector3) => Skin), n = 18, tall = 1): void => sweep(k.sink(channel), Array.from({ length: n }, (_, i) => new Vector3(Math.cos((i / n) * TAU) * R, 0, Math.sin((i / n) * TAU) * R * tall).applyMatrix4(m)), typeof r === 'number' ? r : () => r, skin, { closed: true, cols: 7 });
/** Stitches along a line of edges. */
export function stitch(k: Kit, channel: string, e: Edge[], r: number, every = 2): void {
  for (let i = 0; i + 1 < e.length; i += every) k.cord(channel, [e[i].p, e[i].p.clone().lerp(e[i + 1].p, 0.4).addScaledVector(e[i].n, r * 0.5), e[i].p.clone().lerp(e[i + 1].p, 0.8)], r, e[i].skin, { cols: 4 });
}
/** Threads hanging from an edge. */
export function fringe(k: Kit, channel: string, e: Edge[], way: (q: Edge, i: number) => Vector3, len: number, r: number): void {
  e.forEach((q, i) => k.lock(q.p, way(q, i), { len: len * (0.9 + 0.2 * ((i * 7) % 5) / 5), wide: r, thick: 0.8, droop: 0.15, belly: 0.7, flat: new Vector3().crossVectors(q.n, way(q, i)), skin: q.skin, sink: channel }));
}
/** A ring round each leg (or a pair): on the upper bone (0) or the lower one (1), `f` of the way down it. */
export function cuffs(k: Kit, channel: string, which: ('arm' | 'leg')[], bone: 0 | 1, f: number, o: { wide: number; thick: number; off?: number; round?: boolean }): void {
  for (const w of which) k.sides((_s, side) => {
    const n = (w === 'arm' ? ['UpperArm', 'Forearm', 'Hand'] : ['Thigh', 'Shin', 'Foot']).map((b) => side + b), a = v3(k.j(n[bone])), b = v3(k.j(n[bone + 1])), sk = k.on(n[bone]);
    k.strap(channel, a.clone().lerp(b, f), b.clone().sub(a), { ...o, cols: 16, limbs: true, skin: () => sk });
  });
}

// ---- its skin, drawn -----------------------------------------------------------------------------------------------------------------------------
const w0: Where = { s: 0, round: 0, far: 0, a: 0, b: 0 };
/** The bodies made of late, by what they were made from: paint is asked again long after the body was built, and is told only that. */
const MADE = new Map<string, ReptileSkel>(), keyOf = (id: string, t: Traits): string => id + JSON.stringify([t.body, t.options, t.toon]);
let last: { t: Traits; id: string; s: ReptileSkel } | null = null;
export function remember(id: string, t: Traits, s: ReptileSkel): ReptileSkel {
  const n = keyOf(id, t);
  MADE.delete(n);
  MADE.set(n, s);
  if (MADE.size > 60) MADE.delete(MADE.keys().next().value!);
  last = null;
  return s;
}
/** The body that is being painted. */
export function painted(id: string, t: Traits, make: (t: Traits) => ReptileSkel): ReptileSkel {
  if (last && last.t === t && last.id === id) return last.s;
  const s = MADE.get(keyOf(id, t)) ?? make(t);
  last = { t, id, s };
  return s;
}
/** Where a spot of paint is along the body and round it. The result is overwritten by the next call. */
export const whereabouts = (p: Spot, s: ReptileSkel): Where => where(p, s, w0);

// ---- how it moves --------------------------------------------------------------------------------------------------------------------------------
const M = (a: ClipContext): Required<Pick<Manner, 'neck' | 'head' | 'tail' | 'tailRun' | 'curl' | 'graze'>> & Manner => ({ neck: 0, head: 0, tail: 0, tailRun: 0, curl: 0, graze: 24, ...a.manner });
/** As it stands about: neck, head and tail where this one has them. */
export function ease(p: APose, a: ClipContext, run = 0): void {
  const m = M(a);
  p.neck({ up: m.neck }).head({ up: m.head }).tail({ up: lerp(m.tail, m.tailRun, run), curl: m.curl * (1 - 0.4 * run) });
}
export interface Winding {
  /** How far the shoulders and the hips turn, each against the other, degrees; the middle of the back; the end of the tail. */
  girdle: number;
  mid?: number;
  tail?: number;
  /** How much of a round lies on the tail. */
  turns?: number;
  /** How much of its own turning the head keeps (0: it looks straight ahead all the time). */
  head?: number;
}
/**
 * The wave a sprawling body walks by, `u` 0 to 1 of a stride (its left hind foot comes down at 0): the shoulders turn to
 * the left as the hips turn to the right, the back between them bows from one side to the other, and the tail carries it on.
 */
export function wind(p: APose, u: number, w: Winding): APose {
  const { neck, tail } = p.skel.roles, c = (at: number) => Math.cos(TAU * (u - at)), front = w.girdle * c(0), hips = w.girdle * c(0.5), mid = (w.mid ?? w.girdle * 0.4) * c(0.25), T = w.tail ?? w.girdle * 1.6;
  p.left += mid;
  p.turn('Fore', 0, (front - mid) * 0.5).turn('Chest', 0, (front - mid) * 0.5).turn('Loin', 0, (hips - mid) * 0.5).turn('Hips', 0, (hips - mid) * 0.5);
  let was = front;
  const head = (w.head ?? 0) * w.girdle * c(-0.08), all = [...neck, p.skel.roles.head];
  all.forEach((b, i) => { const h = lerp(front, head, (i + 1) / all.length); p.turn(b, 0, h - was); was = h; });
  was = hips;
  tail.forEach((b, i) => { const f = (i + 1) / tail.length, h = lerp(w.girdle, T, Math.pow(f, 0.8)) * c(0.5 + (w.turns ?? 0.8) * f); p.turn(b, 0, h - was); was = h; });
  return p;
}
/** The whole body in a bow to its left (degrees from the shoulders to the hips), the tail bent on by `tail`. */
export function bow(p: APose, left: number, tail = left): APose {
  p.turn('Fore', 0, left * 0.25).turn('Chest', 0, left * 0.25).turn('Loin', 0, -left * 0.25).turn('Hips', 0, -left * 0.25);
  return p.tail({ sweep: tail });
}
/** A foot put on a place given as the body is modelled, carried along with the trunk as that is moved, turned and rolled: for legs that go with the body, in the water and in the air. Call it when the trunk is where it is to be. */
export function place(p: APose, a: ClipContext, id: string, at: V3, k = 1, more: Partial<LegPose> = {}): void {
  const l = p.skel.legs.find((q) => q.id === id)!, r = p.skel.at[0], ball = p.skel.at[p.skel.index[l.toe]], v = new Vector3(at[0] * l.side - r.x, at[1] - r.y, at[2] - r.z);
  v.applyAxisAngle(_z, p.roll * DEG).applyAxisAngle(_x, -p.up * DEG).applyAxisAngle(_y, p.left * DEG).add(r);
  p.shift(id, { out: k * (((v.x + p.x * a.L - ball.x) * l.side) / a.L), up: k * ((v.y - ball.y) / a.L + p.y), ahead: k * ((v.z - ball.z) / a.L + p.z) });
  if (Object.keys(more).length) p.leg(id, more);
}
const _x = new Vector3(1, 0, 0), _y = new Vector3(0, 1, 0), _z = new Vector3(0, 0, 1);
/** The legs laid back along the body as it swims, `k` of the way; `beat` moves them (rounds). */
export function trail(p: APose, a: ClipContext, k = 1, o: { out?: number; back?: number; down?: number; ids?: string[] } = {}): void {
  for (const id of o.ids ?? ['FL', 'FR', 'HL', 'HR']) {
    const l = p.skel.legs.find((q) => q.id === id)!, [h, m, e, b] = [...l.bones, l.toe].map((n) => p.skel.at[p.skel.index[n]]), long = (h.distanceTo(m) + m.distanceTo(e) + e.distanceTo(b)) * (o.back ?? 0.86);
    place(p, a, id, [Math.abs(h.x) + long * (o.out ?? 0.3), h.y - long * (o.down ?? 0.18), h.z - long * 0.92], k, { flat: k, toe: 150 * k });
  }
}
/** Lying flat on its belly, `k` of the way, the legs beside it, the chin on the ground (as far as `chin` says). */
export function flop(p: APose, a: ClipContext, k: number, chin = 1): void {
  p.lie = Math.max(p.lie, smoothstep(0, 1, k));
  p.sink = 0.03 * k;
  p.shift('F', { out: 0.12 * k, ahead: -0.1 * k }).shift('H', { out: 0.16 * k, ahead: 0.05 * k });
  if (chin) rest(p, a, k * chin);
}
/** The chin let down until it lies as low as the belly. */
export function rest(p: APose, a: ClipContext, k: number): void {
  const s = p.skel as ReptileSkel, h = s.j('Head'), n = s.j(s.roles.neck[0]), b = s.place(s.sOf.Body).p.y - s.wide(s.sOf.Body)[2], over = h[1] - (s.notes.chin ?? 0.08) - b, deg = Math.asin(clamp(over / Math.hypot(h[1] - n[1], h[2] - n[2]), -0.9, 0.9)) / DEG, m = M(a);
  p.neck({ up: -(deg + m.neck) * k }).head({ up: (deg + (s.notes.chinUp ?? 0) - m.head) * k });
}
/** Propped up on its forelegs, the hips on the ground. */
export function prop(p: APose, k: number, up = 12): void {
  p.up += up * k;
  p.lie = Math.max(p.lie, smoothstep(0, 1, k));
  p.sink = 0.03 * k;
  p.shift('F', { out: -0.25 * k, ahead: 0.1 * k }).shift('H', { out: 0.1 * k, ahead: 0.3 * k });
  p.neck({ up: -up * 0.3 * k }).head({ up: -up * 0.4 * k });
}
/** Up on its hind legs by `deg`: the trunk turns about the hips, which stay where they are. */
export function rear(p: APose, a: ClipContext, deg: number): void {
  const s = p.skel, h = s.at[s.index.Hips].clone().sub(s.at[0]), v = h.clone().applyAxisAngle(_x, -deg * DEG);
  p.up += deg;
  p.y += (h.y - v.y) / a.L;
  p.z += (h.z - v.z) / a.L;
}
/** On its back, `k` of the way over by its right. */
export function over(p: APose, k: number): void {
  p.roll += 176 * k;
  p.lie = Math.max(p.lie, smoothstep(0, 0.3, k));
  // (over the leg that is under it on the way)
  const m = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp(k, 0, 1), 0.7))), 0.7);
  p.sink = 0.02 - 0.7 * m;
  p.turn('RightHaunch', 0, -46 * m, -34 * m).turn('RightBlade', 0, -40 * m, -34 * m);
  // (the ones it rolls over are drawn up under it first)
  const f = smoothstep(0, 0.36, k), r = smoothstep(0, 0.14, k);
  for (const [id, js] of [['FL', [6, 18, -8, -26]], ['FR', [-4 - 74 * m, -14, 10, -34]], ['HL', [-8, 10, 6, -20]], ['HR', [10 - 78 * m, -20, -6, -30]]] as const) p.leg(id, { free: id[1] === 'R' ? r : f, joints: [...js], splay: 0 });
  // (its tail, which goes down as it stands, would now go up)
  p.tail({ curl: 30 * smoothstep(0.5, 1, k) });
}

export const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** How this one winds as it walks and as it runs. */
const windOf = (p: APose): { walk: Winding; run: Winding } => (p.skel as ReptileSkel).winds;

/** What every sprawling animal does in its own way, over the clips of the four-legged ones. */
export const SPRAWL: Record<string, AnimalClip | null> = {
  // (its chest is on the ground already: dead out of a run it is `Die`)
  DieRunning: null,
  Idle: clip('Stand', 'stand', 7, true, (p, t, u, a) => {
    ease(p, a);
    const s = wave(u);
    p.x += 0.05 * s;
    p.roll -= 1.2 * s;
    p.breathe(u * 3, 1.1);
    bow(p, 5 * wave(u + 0.1), 16 * wave(u - 0.12));
    p.tail({ wave: 3.5, at: u * 2, turns: 0.7 });
    p.neck({ left: 7 * wave(u + 0.18), up: 3 * hold(t, 2.4, 3, 4.4, 5.2) }).head({ left: 5 * wave(u + 0.14), tilt: 3 * wave(u + 0.4) });
    p.jaw(3 * hold(t, 4.6, 4.9, 5.2, 5.8));
    p.blink(blinks(t, 1.4, 4.1, 4.4));
  }),
  LookAround: clip('Look about', 'stand', 7, true, (p, t, u, a) => {
    ease(p, a);
    const l = keys(t, [[0, 0], [0.8, 0], [1.6, 40], [2.9, 36], [3.9, -32], [5.2, -42], [6.2, 0], [7, 0]]), up = keys(t, [[0, 0], [1.6, 8], [3.3, 1], [5, 9], [7, 0]]);
    p.y += 0.06 * hold(t, 0.4, 1.4, 5.6, 6.8);
    bow(p, l * 0.35, -l * 0.4);
    p.neck({ left: l * 0.42, up: up * 0.7 }).head({ left: l * 0.4, up: up * 0.4, tilt: l * 0.12 });
    p.breathe(u * 3, 0.9);
    p.look(l * 0.3 * hold(t, 0.8, 1.1, 1.5, 2.1));
    p.tail({ wave: 3, at: u * 2, turns: 0.6 });
    p.blink(blinks(t, 1.0, 3.4, 5.6));
  }),
  Alert: clip('Raise itself', 'stand', 4, true, (p, t, u, a) => {
    ease(p, a);
    p.y += 0.22;
    p.up += 4;
    p.neck({ up: 12, left: 5 * wave(u) }).head({ up: -10, left: 5 * wave(u + 0.05), tilt: 5 * hold(t, 1.5, 1.7, 2.6, 2.9) });
    p.shift('*', { out: -0.12 });
    p.breathe(u * 3, 0.8);
    p.tail({ up: 3, wave: 3, at: u, turns: 0.6 });
    p.look(12 * hold(t, 1.4, 1.5, 2.4, 2.5));
    p.blink(blinks(t, 3.1));
  }),
  Walk: clip('Walk', 'move', 'walk', true, (p, _t, u, a) => {
    ease(p, a, 0.4);
    stride(p, a.gaits.walk, u);
    wind(p, u, windOf(p).walk);
    p.level(0.6);
  }),
  Trot: clip('Hurry', 'move', 'trot', true, (p, _t, u, a) => {
    ease(p, a, 0.7);
    stride(p, a.gaits.trot, u);
    const w = windOf(p).walk;
    wind(p, u, { ...w, girdle: w.girdle * 1.1 });
    p.neck({ up: 4 });
    p.level(0.6);
  }),
  Canter: clip('Gallop', 'move', 'canter', true, (p, _t, u, a) => {
    ease(p, a, 1);
    stride(p, a.gaits.canter, u);
    p.neck({ up: 4 });
    p.level(0.75);
    p.jaw(10 + 3 * wave(u));
    p.tail({ up: 2 + 5 * wave(u + 0.2), dip: 1.6, at: u, turns: 0.4 });
  }),
  Run: clip('Run', 'move', 'gallop', true, (p, _t, u, a) => {
    ease(p, a, 1);
    stride(p, a.gaits.gallop, u);
    wind(p, u, windOf(p).run);
    p.neck({ up: 6 });
    p.level(0.7);
    p.jaw(8);
  }),
  WalkBack: clip('Walk backward', 'move', 'walk', true, (p, _t, u, a) => {
    ease(p, a);
    stride(p, a.gaits.walk, 1 - u, { much: 0.5 });
    const w = windOf(p).walk;
    wind(p, 1 - u, { ...w, girdle: w.girdle * 0.6, tail: (w.tail ?? 20) * 0.6 });
    p.neck({ up: 4 });
    p.level(0.6);
  }, { speed: -0.5 }),
  TurnLeft: clip('Turn on the spot, left', 'move', 'walk', true, (p, _t, u, a) => round(p, u, a, 1)),
  TurnRight: clip('Turn on the spot, right', 'move', 'walk', true, (p, _t, u, a) => round(p, u, a, -1)),
  Sneak: clip('Creep', 'move', 'stalk', true, (p, _t, u, a) => {
    ease(p, a, 0.3);
    stride(p, a.gaits.stalk, u);
    rest(p, a, 0.55);
    const w = windOf(p).walk;
    wind(p, u, { ...w, girdle: w.girdle * 0.75, tail: (w.tail ?? 20) * 0.7 });
    p.blink(0.2);
  }),
  // (as `HUNTING` has it for those that stand over their feet)
  SneakFast: clip('Creep up fast', 'move', 'slink', true, (p, _t, u, a) => {
    ease(p, a, 0.6);
    stride(p, a.gaits.slink, u);
    rest(p, a, 0.55);
    const w = windOf(p).walk;
    wind(p, u, { ...w, tail: (w.tail ?? 20) * 0.8 });
  }),
  Jump: clip('Leap', 'move', 1.2, false, (p, t, _u, a) => {
    ease(p, a, 1);
    const c = hold(t, 0, 0.28, 0.32, 0.46), v = clamp((t - 0.42) / 0.36, 0, 1), rise = 4 * v * (1 - v), air = hold(t, 0.4, 0.48, 0.72, 0.8), land = hold(t, 0.74, 0.86, 0.92, 1.2);
    p.y += -0.22 * c + 0.8 * rise - 0.18 * land;
    p.z += -0.25 * c;
    p.up += -3 * c + keys(t, [[0.3, 0], [0.46, 15], [0.62, 3], [0.78, -8], [0.95, -1], [1.2, 0]]);
    p.spine({ arch: 8 * c - 10 * hold(t, 0.4, 0.5, 0.56, 0.72) + 8 * land });
    p.neck({ up: 8 * air }).level(0.4);
    p.jaw(16 * air);
    for (const l of p.skel.legs) { const b = p.skel.at[p.skel.index[l.toe]], fore = l.kind === 'fore', reachOut = fore ? 0.05 * a.L : -0.6 * a.L * hold(t, 0.4, 0.5, 0.58, 0.76); if (air > 0) place(p, a, l.id, [Math.abs(b.x) * 0.92, b.y - 0.1 * a.L, b.z + reachOut + (fore ? 0.35 * a.L * v : 0)], air, { flat: 1 - 0.5 * air, curl: 20 * air }); }
    p.tail({ wave: 8 * air, at: t * 1.5, turns: 0.6 });
  }, { marks: { leap: 0.42, land: 0.78 } }),
  Swim: clip('Swim', 'water', 1.5, true, (p, _t, u, a) => {
    p.through = true;
    afloat(p, a, 5);
    wind(p, u, { girdle: 9, mid: 5, tail: 46, turns: 0.95, head: 0.15 });
    p.roll += 3 * wave(u + 0.1);
    trail(p, a);
  }, { speed: 2.6 }),

  SitDown: clip('Prop itself up', 'rest', 1.4, false, (p, t, _u, a) => (ease(p, a), prop(p, keys(t, [[0, 0], [1, 1.05], [1.4, 1]]))), { into: 'Sit' }),
  Sit: clip('Propped up', 'rest', 5, true, (p, t, u, a) => {
    ease(p, a);
    prop(p, 1);
    p.breathe(u * 3);
    bow(p, 5 * wave(u + 0.1), 18 + 10 * wave(u - 0.1));
    p.neck({ left: 10 * wave(u), up: 4 * hold(t, 1.5, 2, 3.4, 4) }).head({ left: 8 * wave(u - 0.04), tilt: 5 * wave(u + 0.3) });
    p.blink(blinks(t, 0.9, 2.9, 4.2));
  }),
  StandUp: clip('Stand up again', 'rest', 1.1, false, (p, t, _u, a) => (ease(p, a), prop(p, keys(t, [[0, 1], [0.8, -0.04], [1.1, 0]]))), { into: 'Idle' }),
  LieDown: clip('Lie down', 'rest', 1.7, false, (p, t, _u, a) => {
    ease(p, a);
    const k = keys(t, [[0.1, 0], [1.1, 0.96], [1.7, 1]]);
    flop(p, a, k, ramp(t, 0.6, 1.6));
    p.up += 4 * hold(t, 0.1, 0.5, 0.7, 1.2);
    bow(p, 6 * ramp(t, 0.4, 1.5), 22 * ramp(t, 0.3, 1.7));
  }, { into: 'Lie' }),
  Lie: clip('Lie', 'rest', 6, true, (p, t, u, a) => {
    ease(p, a);
    flop(p, a, 1, 1 - 0.5 * hold(t, 2.6, 3.2, 4.4, 5.2));
    p.breathe(u * 2, 1.2);
    bow(p, 6, 22 + 7 * wave(u));
    p.neck({ left: 9 * hold(t, 2.8, 3.4, 4.2, 5) });
    p.blink(blinks(t, 0.9, 2.5, 5.2));
  }),
  FallAsleep: clip('Fall asleep', 'rest', 2.6, false, (p, t, _u, a) => {
    ease(p, a);
    flop(p, a, 1, 1 - 0.3 * hold(t, 0.5, 0.9, 1.1, 1.8));
    bow(p, 6 + 6 * ramp(t, 0.4, 2.4), 22 + 24 * ramp(t, 0.3, 2.6));
    p.blink(keys(t, [[0, 0], [0.6, 0.7], [1, 0.3], [1.8, 1]]));
    asleep(p, ramp(t, 1, 2.6));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep', 'rest', 5, true, (p, _t, u, a) => {
    ease(p, a);
    flop(p, a, 1);
    p.breathe(u, 1.8);
    bow(p, 12, 46 + 2 * wave(u));
    p.blink(1);
    asleep(p, 1);
  }),
  GetUp: clip('Get up', 'rest', 1.5, false, (p, t, _u, a) => {
    ease(p, a);
    const k = 1 - ramp(t, 0.15, 1.2);
    flop(p, a, k);
    p.up += 6 * hold(t, 0.1, 0.5, 0.7, 1.3);
    bow(p, 6 * k, 22 * k);
  }, { into: 'Idle' }),

  Yawn: clip('Yawn', 'voice', 2.8, false, (p, t, _u, a) => {
    ease(p, a);
    const k = hold(t, 0.3, 1.2, 1.8, 2.5);
    p.neck({ up: 10 * k }).head({ up: 16 * k, tilt: 5 * k });
    p.y += 0.05 * k;
    p.jaw(46 * hold(t, 0.4, 1.2, 1.8, 2.25) + 1.5 * k * wave(t * 6));
    p.blink(hold(t, 0.6, 1, 1.9, 2.4));
    p.tail({ wave: 4 * k, at: t * 0.6 });
  }),
  Happy: clip('Happy', 'feel', 1.4, true, (p, _t, u, a) => {
    ease(p, a);
    wind(p, u, { girdle: 9, mid: 9, tail: 34, turns: 0.6, head: 0.5 });
    p.y += 0.12 + 0.07 * Math.abs(wave(u));
    p.up += 5 + 3 * wave(u * 2 + 0.1);
    for (const [id, s] of [['FL', 1], ['FR', -1]] as const) p.leg(id, { up: 0.34 * Math.max(0, s * wave(u)), curl: 30 * Math.max(0, s * wave(u)) });
    p.neck({ up: 9 }).head({ up: -4, tilt: 9 * wave(u + 0.1) });
    p.jaw(13 + 3 * wave(u * 2));
    p.blink(0.3);
  }),
  Scared: clip('Press itself flat', 'feel', 2.4, true, (p, t, u, a) => {
    ease(p, a);
    flop(p, a, 1);
    p.z -= 0.3;
    bow(p, 14, 52);
    p.shift('F', { ahead: -0.1, out: -0.2 }).shift('H', { ahead: 0.25, out: -0.15 });
    p.x += 0.006 * wave(t * 12.5);
    p.head({ left: 5 * wave(u), up: 1 * wave(t * 12.5) });
    p.blink(0.35 + 0.5 * hold(t, 1.2, 1.3, 1.5, 1.7));
    p.breathe(u * 5, 1.2);
  }),
  ShakeOff: clip('Shake itself', 'feel', 1.6, false, (p, t, _u, a) => {
    ease(p, a);
    const f = (d: number) => hold(t, 0.12 + d, 0.3 + d, 0.8 + d, 1.05 + d) * wave(t * 5 - d * 2.2);
    p.y += 0.12 * hold(t, 0, 0.2, 1.1, 1.5);
    p.head({ tilt: 24 * f(0), left: 10 * f(0.04) }).neck({ tilt: 14 * f(0.05), left: 12 * f(0.08) });
    p.turn('Chest', 0, 8 * f(0.12), 8 * f(0.13)).turn('Loin', 0, -7 * f(0.2), 7 * f(0.22)).turn('Hips', 0, -9 * f(0.26), 6 * f(0.28));
    p.tail({ left: 20 * f(0.34), wave: 16 * hold(t, 0.4, 0.6, 1.1, 1.5), at: t * 4 });
    p.blink(hold(t, 0.1, 0.2, 0.9, 1.05));
  }),
  Stretch: clip('Stretch', 'feel', 3, false, (p, t, _u, a) => {
    ease(p, a);
    // long in the back, one hind leg drawn out behind it and then the other forefoot ahead
    const f = hold(t, 0.1, 0.9, 1.9, 2.8), h = hold(t, 0.4, 1, 1.7, 2.3), g = hold(t, 0.9, 1.4, 1.9, 2.6);
    p.up += 5 * f;
    p.spine({ arch: -14 * f });
    bow(p, 10 * h - 6 * g, 24 * h);
    p.shift('HL', { ahead: -0.75 * h, out: 0.25 * h, up: 0.12 * hold(t, 0.4, 0.6, 0.8, 1) + 0.1 * hold(t, 1.6, 1.8, 2, 2.3) });
    p.shift('FR', { ahead: 0.5 * g, up: 0.1 * hold(t, 0.9, 1.1, 1.2, 1.4) + 0.1 * hold(t, 1.9, 2.1, 2.3, 2.6) });
    p.neck({ up: 12 * f }).head({ up: -6 * f });
    p.jaw(12 * hold(t, 1, 1.3, 1.6, 2));
    p.blink(hold(t, 0.6, 1, 1.7, 2.2));
  }),
  Threaten: clip('Threaten', 'fight', 2.8, true, (p, t, u, a) => {
    ease(p, a);
    p.y += 0.2;
    p.up += 3;
    p.spine({ arch: 5 });
    p.shift('F', { out: 0.08 });
    bow(p, 14 + 3 * wave(u), 58 + 8 * wave(u));
    p.neck({ up: 10, left: -4 + 4 * wave(u) }).head({ up: 12, left: -4, tilt: 4 * wave(u + 0.2) });
    p.jaw(38 + 2 * wave(t * 5));
    p.breathe(u * 3, 1.8);
    p.blink(0.15);
  }),
  Attack: clip('Lunge and bite', 'fight', 1, false, (p, t, _u, a) => {
    ease(p, a);
    const w = hold(t, 0, 0.22, 0.24, 0.46), s = hold(t, 0.25, 0.47, 0.58, 0.98);
    p.z += -0.3 * w + 0.75 * s;
    p.y += -0.1 * w + 0.14 * s;
    p.up += -2 * w + 7 * s;
    bow(p, 16 * w - 10 * s, 34 * w - 30 * s);
    p.neck({ up: 3 * w + 3 * s, left: -12 * w + 8 * s }).head({ up: 9 * w - 4 * s, tilt: 14 * s });
    p.jaw(56 * hold(t, 0.1, 0.34, 0.41, 0.47) + 7 * hold(t, 0.46, 0.5, 0.7, 0.95));
    p.shift('FL', { ahead: 0.9 * s, up: 0.3 * hold(t, 0.27, 0.36, 0.38, 0.47) }).shift('FR', { ahead: 0.65 * s, up: 0.25 * hold(t, 0.29, 0.38, 0.4, 0.5) });
    p.leg('H', { tip: 9 * s });
    p.blink(0.6 * hold(t, 0.4, 0.44, 0.52, 0.7));
  }, { marks: { bite: 0.45 } }),
  Die: clip('Roll over and lie dead', 'fight', 2, false, (p, t, _u, a) => {
    ease(p, a);
    const b = hold(t, 0, 0.3, 0.45, 0.9), k = keys(t, [[0.3, 0], [1.05, 1.02], [1.25, 0.985], [1.45, 1]]);
    p.y += 0.12 * hold(t, 0, 0.15, 0.25, 0.5);
    bow(p, 22 * b + 8 * ramp(t, 0.6, 1.4), 40 * b - 16 * ramp(t, 0.6, 1.5));
    over(p, Math.max(0, k));
    p.neck({ up: 12 * hold(t, 0, 0.2, 0.3, 0.7) - 8 * ramp(t, 0.8, 1.5) }).head({ up: -10 * ramp(t, 0.8, 1.4), left: 12 * ramp(t, 0.7, 1.4) });
    p.jaw(24 * ramp(t, 0.1, 0.4) - 4 * ramp(t, 0.9, 1.5));
    p.blink(ramp(t, 1.1, 1.5));
  }, { into: 'Dead', marks: { fall: 1 } }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => {
    ease(p, a);
    bow(p, 8, -16);
    over(p, 1);
    p.neck({ up: -8 }).head({ up: -10, left: 12 });
    p.jaw(20);
    p.blink(1);
  }),
};
/** In the water, `k` of the way from standing: its eyes and its nostrils just over y = 0, the tail end deeper by `up` degrees. */
export function afloat(p: APose, a: ClipContext, up = 6, high = 0, k = 1): void {
  const s = p.skel as ReptileSkel, r = s.at[0], e = s.j('LeftEye'), q = up * DEG, y = r.y + (e[1] - r.y) * Math.cos(q) + (e[2] - r.z) * Math.sin(q);
  p.through = true;
  p.up += up * k;
  p.y -= ((y - (s.notes.eye ?? 0.02) * 0.4 - high) / a.L) * k;
  p.neck({ up: -up * 0.4 * k }).head({ up: (-up * 0.6 + (s.notes.afloat ?? 0)) * k });
}
/** Where places of the trunk, the neck and the head come to, before the solver has laid it down: a chain of bones from the root, with what the pose has turned them. */
export function reach(p: APose, L: number, bones: string[]): Map<string, { p: Vector3; q: Quaternion }> {
  const s = p.skel, r = s.at[0], out = new Map<string, { p: Vector3; q: Quaternion }>(), turn = (b: string) => p.turns.get(b), q0 = new Quaternion().setFromAxisAngle(_y, p.left * DEG).multiply(new Quaternion().setFromAxisAngle(_x, -p.up * DEG)).multiply(new Quaternion().setFromAxisAngle(_z, p.roll * DEG));
  if (turn(s.names[0])) q0.multiply(turn(s.names[0])!);
  out.set(s.names[0], { p: r.clone().add(new Vector3(p.x, p.y, p.z).multiplyScalar(L)), q: q0 });
  for (const b of bones) { const i = s.index[b], up = out.get(s.names[s.parent[i]])!, q = up.q.clone(); if (turn(b)) q.multiply(turn(b)!); out.set(b, { p: s.at[i].clone().sub(s.at[s.parent[i]]).applyQuaternion(up.q).add(up.p), q }); }
  return out;
}
const BELLY = ['Loin', 'Hips', 'Fore', 'Chest'];
/**
 * What the ground does to a clip, called last in every one that has a ground. A long jaw needs room to open in: where it
 * would go into the ground the head is raised until it does not. And a heavy tail follows the trunk only a little as that
 * tips up and down, and lies on the ground where it would go through it, each bone of it by itself, so that it comes down
 * again behind whatever it was lifted over.
 */
export function ground(p: APose, a: ClipContext): void {
  if (p.through) return;
  const s = p.skel as ReptileSkel, L = a.L, long = s.notes.jaw ?? 0, chin = s.notes.chin ?? 0.05, g = Math.max(0, p.gape) * DEG, neck = s.roles.neck, tail = s.roles.tail, off = new Vector3(), chain = [...BELLY, ...neck, 'Head'];
  p.tail({ up: (Math.asin(clamp(off.set(0, 0, 1).applyQuaternion(reach(p, L, ['Loin', 'Hips']).get('Hips')!.q).y, -1, 1)) / DEG) * (s.notes.heavy ?? 0.75) });
  const floorOf = (at: Map<string, { p: Vector3; q: Quaternion }>): number => {
    if (!(p.lie > 0)) return 0;
    let low = Infinity;
    for (const b of ['Body', ...BELLY]) { const w = at.get(b)!, r = s.wide(s.sOf[b]); for (const e of [0, 90, 180, 270]) low = Math.min(low, off.set(e === 90 ? r[0] : e === 270 ? -r[0] : 0, e === 0 ? r[1] : e === 180 ? -r[2] : 0, 0).applyQuaternion(w.q).add(w.p).y); }
    return low * p.lie + p.sink * L;
  };
  const lowest = (at: Map<string, { p: Vector3; q: Quaternion }>, z = long): number => { const h = at.get('Head')!, tip = (deg: number, z: number, y: number) => { const c = Math.cos(deg), n = Math.sin(deg); return off.set(0, y * c - z * n, z * c + y * n).applyQuaternion(h.q).add(h.p).y; }; return Math.min(tip(g, z, -chin * 0.72), tip(g, z * 0.4, -chin), tip(0, z, -chin * 0.5)); };
  if (p.muzzle && p.muzzle.k > 0) {
    // the mouth brought to the ground: the neck bends as far as that takes, up as well as down, for a long head points down by itself
    const m = p.muzzle, was = new Map([...neck, 'Head'].map((b) => [b, p.turns.get(b)?.clone()])), pitchOf = (at: Map<string, { p: Vector3; q: Quaternion }>) => Math.asin(clamp(off.set(0, 0, 1).applyQuaternion(at.get('Head')!.q).y, -1, 1)) / DEG, back = () => was.forEach((q, b) => (q ? p.turns.set(b, q.clone()) : p.turns.delete(b)));
    const pitch0 = pitchOf(reach(p, L, chain)), yaw = (b: number, k: number) => { p.neck({ up: -b * k }); const now = pitchOf(reach(p, L, chain)); p.head({ up: lerp(pitch0, m.pitch, k) - now }); };
    let lo = -50, hi = m.bend ?? 75, y0 = 0, bowed = 0;
    for (;;) {
      back();
      yaw(hi, 1);
      if (lowest(reach(p, L, chain)) <= m.y * L || bowed > 0.9) break;
      // (a neck too short for legs so long: the forehand comes down)
      bowed += 0.1;
      p.up -= 1.8 * m.k;
      p.y -= 0.03 * m.k;
    }
    for (let i = 0; i < 12; i++) { const b = (lo + hi) / 2; back(); yaw(b, 1); y0 = lowest(reach(p, L, chain)); if (y0 > m.y * L) lo = b; else hi = b; }
    back();
    yaw(lo, m.k);
    p.shift('F', { out: 0.25 * bowed * m.k });
    p.muzzle = null;
  }
  if (long) for (let pass = 0; pass < 4; pass++) {
    const at = reach(p, L, chain), low = lowest(at) - floorOf(at);
    if (low > 0.004) break;
    const up = Math.asin(clamp((0.008 - low) / long, 0, 0.9)) / DEG;
    p.head({ up: up * 0.75 });
    p.neck({ up: up * 0.45 });
  }
  const at = reach(p, L, [...BELLY, ...tail]), floor = floorOf(at), q = at.get('Hips')!.q.clone(), pos = at.get(tail[0])!.p.clone(), d = new Vector3(), to = new Vector3();
  let moved = false;
  tail.forEach((b, i) => {
    const free = at.get(b)!.q, j = s.at[s.index[b]], next = i < tail.length - 1 ? s.at[s.index[tail[i + 1]]] : s.place(s.long).p, l = d.copy(next).sub(j).length(), v = i < tail.length - 1 ? s.sOf[tail[i + 1]] : s.long, r = s.wide(v);
    d.applyQuaternion(free);
    // (how far it goes down from its middle, whichever way it is turned)
    const x = off.set(1, 0, 0).applyQuaternion(free).y, y = off.set(0, 1, 0).applyQuaternion(free).y, need = Math.hypot(x * r[0], y * (y > 0 ? r[2] : r[1])) + floor + 0.002, want = clamp((need - pos.y) / l, -0.96, 0.96), own = free.clone();
    if (d.y / l < want) { to.set(d.x, 0, d.z); if (to.lengthSq() < 1e-8) to.set(0, 0, -1); to.normalize().multiplyScalar(Math.sqrt(1 - want * want)).setY(want); own.premultiply(new Quaternion().setFromUnitVectors(d.clone().divideScalar(l), to)); moved = true; }
    if (moved) p.turns.set(b, q.clone().invert().multiply(own));
    pos.add(off.copy(next).sub(j).applyQuaternion(own));
    q.copy(own);
  });
  if (!Object.values(p.legs).some((e) => e.free > 0)) p.through = true;
}
function asleep(p: APose, k: number): void {
  p.shift('HL', { ahead: -0.35 * k, out: 0.1 * k }).shift('FR', { ahead: -0.5 * k, out: 0.1 * k });
  p.head({ tilt: 4 * k });
}
function round(p: APose, u: number, a: ClipContext, way: 1 | -1): void {
  ease(p, a);
  stride(p, a.gaits.walk, u, { much: 0.5, turn: way });
  bow(p, 24 * way, 30 * way);
  p.neck({ left: 10 * way }).head({ left: 10 * way });
  p.tail({ wave: 5, at: u, turns: 0.6 });
}
/** The clips of a species: the four-legged ones, a sprawler's over them, its own over those, and `after` every one of them what only this animal has (a tongue that is in). */
export const clipsOf = (own: Record<string, AnimalClip | null>, after?: After, before?: After): Record<string, AnimalClip | null> => dressed({ ...QUADRUPED, ...SPRAWL, ...own }, after, before);
type After = (p: APose, t: number, u: number, a: ClipContext) => void;
/** The same for a few of them: a breed's own. `before` is done before the ground has had its say. */
export function dressed(all: Record<string, AnimalClip | null>, after?: After, before?: After): Record<string, AnimalClip | null> {
  return Object.fromEntries(Object.entries(all).map(([n, c]) => [n, c ? { ...c, raw: c.raw ?? c.fn, fn: (p: APose, t: number, u: number, a: ClipContext) => (c.fn(p, t, u, a), before?.(p, t, u, a), c.kind !== 'water' && n !== 'Stand' && ground(p, a), after?.(p, t, u, a)) } : c]));
}
