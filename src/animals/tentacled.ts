import { Matrix4, Quaternion, Vector3 } from 'three';
import { addGrid, sweep } from '../core/builder';
import { BONE_COUNT, Skin } from '../core/bones';
import { clamp, hash, lerp, smoothstep, TAU } from '../core/math';
import { lathe } from '../core/prims';
import { curve, Kit, RingPoint, v3 } from './kit';
import type { APose } from './pose';
import { Skel, V3 } from './skel';
import type { ClipContext } from './types';

/**
 * What everything is made of whose body is a middle with arms round it: an octopus and its kin, a jellyfish, a starfish.
 *
 *   skeleton: (t) => { const s = tentacled({ body: [0, 0.27, 0], style: { hold: 'stand', ease, … } });
 *                      s.bone('Head', 'Body', …); s.arm({ way: 45, n: 7, line: spoke(45, [[0.07, 0.2], [0.2, 0.2], [0.4, 0.05], [0.95, 0.02]]), girth: (f) => 0.06 - 0.05 * f, foot: 0.5 }); return s; }
 *   flesh: (k) => { k.flesh.ball({ part: 'mantle', bone: 'Mantle', … }); armFlesh(k) }
 *   parts: (k) => { suckers(k, …); web(k, …); k.eye(…) }
 *   paint: (p, c, t) => { const a = onArm(p); if (a) … a.f … a.round … }
 *   clips: { Tap: clip('Tap', 'tricks', 2, true, (p, t, u, a, m) => { m.ease(u); m.near(20).grip([0.1, 0.02, 0.5], { k: hold(…) }); }) }
 *
 * **Where it is.** The root `Body` is the middle, which the arms hang on; `skel.high` is how high that is as it is modelled
 * and what `Solver.L` comes to. A clip says lengths in the units it is modelled in, on its `Moment` (`m.y`), not in leg
 * lengths. There are no legs for the solver: this file bends the arms itself.
 *
 * **An arm** is a chain of bones `Arm1_1`, `Arm1_2` … with a `way`: degrees round the middle, 0 ahead, 90 to its left, 180
 * behind. A place on it is `f`, 0 at its root to 1 at its tip, and an angle `round` it, 0 its back and 180 its sucker side.
 * `line` is how it is modelled, any curve; `spoke` draws one that goes out from the middle. `crown` tips the whole ring over: a
 * squid's arms go round the way it looks (`AHEAD`) and not round the upright. `kind` names a sort of arms ('arm', 'club',
 * 'lip', 'rim') that clips and paint can ask for. An arm may hang on another's bone (`on`), if that was made before it: a
 * jellyfish's threads on the eight short 'rim' arms its bell shuts with. 90 bones in all: 8 arms of 7, 5 of 5, 20 of 4.
 *
 * **What lies flat** (a starfish) has its root well over it and its arms on a bone of their own, `Disc`: a clip that stands it on
 * edge turns that about itself, and `skel.high`, which all times and speeds go by, is not next to nothing.
 *
 * **What an arm does** in a moment (`Arm`) is one of three things, or anything between them:
 * - it is held by angles: `pitch` (90 straight up, 0 out from the middle, -90 down, on its way under the body), `side` and `roll`
 *   for every bone, each of them where that bone points and not how far it is bent against the last. `flat`, `lift`,
 *   `bend`, `curl`, `sweep`, `wave` add to them. `stiff` 1: they go with the body, 0: they are level with the ground whatever it does.
 * - it stands (`plant`): its `foot` place is on a point of the ground, the arm arches from the body down to it (its length is
 *   kept, so it stretches as the body leaves and buckles as it comes), what is beyond lies on by its angles.
 * - it reaches (`grip`): a place of it is at a point, of the world or of a bone, and what is beyond wraps round what is there.
 * Whatever is asked, no bone goes into the ground (unless `m.float`), and bones keep their length.
 *
 * **No two arms alike.** `a.h` is a number of each arm's own, 0 to 1. Everything that moves an arm goes by it: `wave(at + a.h)`.
 *
 * **What a kind does its own way** is its `TentStyle`: how it holds itself at `ease`, how it goes along (`go`), swims
 * (`swim`), draws itself in (`hide`), threatens (`show`), and how it lies dead (`limp`). The clips in `clips/tentacled.ts` are made of those, so they
 * fit whatever says them; a breed that is another animal (a squid) says others, and what of the clips it does in no such way it says in `own`.
 *
 * **Things in one clip only** (a jar, the balls it juggles, a cloud of ink) hang on `tossed` bones: drawn small inside the body with `prop`,
 * put in place and made big by `m.toss(name, at, size)`.
 */
const DEG = Math.PI / 180, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const rx = (deg: number) => new Quaternion().setFromAxisAngle(X, deg * DEG), ry = (deg: number) => new Quaternion().setFromAxisAngle(Y, deg * DEG), rz = (deg: number) => new Quaternion().setFromAxisAngle(Z, deg * DEG);
/** The crown of what looks along its arms: the ring's top is up and its middle points ahead. */
export const AHEAD = -90;
const frac = (v: number): number => v - Math.floor(v);

export type Hold = 'stand' | 'flat' | 'hang';
/** One moment of a kind's own bearing: `at` in rounds (whole ones close a loop), `much` how lively. */
export type Bearing = (m: Moment, at: number, much: number) => void;
export interface TentStyle {
  /** Up on its arms, flat on the ground, or hanging in the water. */
  hold: Hold;
  /** How high its middle comes when it sits down (units), and how high over that place where it is modelled it hangs in the water. */
  low: number;
  hover: number;
  /** How steeply a standing arm leaves the body and comes down, degrees. */
  arch: number;
  land: number;
  /** How far the tips are curled up at ease, and how far the arms wind from side to side, degrees. */
  curl: number;
  wind: number;
  /** In its ordinary bearing, alive. */
  ease: Bearing;
  /** On its way over the ground, `u` of one stride of `g`. */
  go: (m: Moment, u: number, g: { stride: number; down: number; lift: number }, o: { fast: number; turn: number }) => void;
  /** One stroke through the water, `u` 0 to 1; `fast` 0 easy to 1 for its life. */
  swim: (m: Moment, u: number, fast: number) => void;
  /** Drawn in, `k` of the way: to hide, to sleep. */
  hide: (m: Moment, k: number, at: number) => void;
  /** Spread to threaten, `k` of the way. */
  show: (m: Moment, k: number, at: number) => void;
  /** Gone limp on the ground. */
  limp: (m: Moment, k: number) => void;
  /** It is at home upside down on the ground (a jellyfish that is a garden). */
  over?: boolean;
  /** Its middle as spheres, for the ground: the bone, where, how big. */
  lumps: { bone: string; at: V3; r: number }[];
  /** Clips of the plan it does altogether its own way, by name: a squid has no foot to stand on while it stretches. */
  own?: Record<string, (p: APose, t: number, u: number, a: ClipContext, m: Moment) => void>;
  /** Last in every frame: what it has more. */
  last?: (m: Moment) => void;
}

export interface ArmBuild {
  way: number;
  /** From its root to its end as it is modelled. */
  line: V3[];
  n: number;
  /** Half its width at `f`: a number, [to its sides, up and down], or [sides, back, sucker side]. */
  girth: (f: number) => number | [number, number] | [number, number, number];
  /** The bone it hangs on (`Body`), what sort it is (`arm`), and the length of its last bone against its first (0.7). */
  on?: string;
  kind?: string;
  taper?: number;
  /** The place that stands on the ground (0.5). */
  foot?: number;
}
export interface ArmInfo {
  i: number;
  name: string;
  kind: string;
  way: number;
  on: string;
  bones: string[];
  /** Its joints as modelled, the tip last; where along it each is, how long its bones are, how high it lies at each. */
  joint: Vector3[];
  f: number[];
  seg: number[];
  rest: number[];
  long: number;
  h: number;
  /** The joint that stands on the ground, and where. */
  foot: number;
  stand: Vector3;
  girth: [number, number, number][];
  fine: Place[];
  /** How each bone points as it is modelled, by the arm's own angles, and that as a turn, to be taken off. */
  pitch: number[];
  side: number[];
  turned: Quaternion[];
}
/** A place of an arm: where, which way it goes there, its back and its left. */
export interface Place { p: Vector3; d: Vector3; u: Vector3; x: Vector3 }

const FINE = 64;
export class TentSkel extends Skel {
  arms: ArmInfo[] = [];
  /** How far its ring is tipped over (`AHEAD`), degrees about X. */
  crown = 0;
  high = 1;
  style!: TentStyle;
  tossed: string[] = [];
  /** The arm's own frame: its way out along +Z. */
  frame(way: number): Quaternion {
    return rx(this.crown).multiply(ry(way));
  }
  arm(b: ArmBuild): ArmInfo {
    const i = this.arms.length, name = `Arm${i + 1}`, on = b.on ?? 'Body', c = curve(b.line.map(v3)), n = b.n, taper = b.taper ?? 0.7;
    // bones shorter towards the tip, where it bends most
    const f = [0];
    for (let q = 0; q < n; q++) f.push(f[q] + lerp(1, taper, n > 1 ? q / (n - 1) : 0));
    for (let q = 0; q <= n; q++) f[q] /= f[n] || 1;
    for (let q = n; q >= 0; q--) f[q] /= f[n];
    const joint = f.map((v) => c(v)), bones = Array.from({ length: n }, (_, q) => `${name}_${q + 1}`), seg = bones.map((_, q) => joint[q].distanceTo(joint[q + 1])), own = this.frame(b.way), back = own.clone().invert();
    const angles = (d: Vector3): [number, number] => { const e = d.clone().applyQuaternion(back).normalize(); return [Math.atan2(e.y, e.z) / DEG, Math.asin(clamp(e.x, -1, 1)) / DEG]; };
    const pitch: number[] = [], side: number[] = [], turned: Quaternion[] = [];
    for (let q = 0; q < n; q++) { const [p, s] = angles(joint[q + 1].clone().sub(joint[q])); pitch.push(p); side.push(s); turned.push(own.clone().multiply(rx(-p)).multiply(ry(s)).invert()); }
    const wide = (v: number): [number, number, number] => { const g = b.girth(v); return typeof g === 'number' ? [g, g, g] : g.length === 2 ? [g[0], g[1], g[1]] : g; };
    const fine: Place[] = Array.from({ length: FINE + 1 }, (_, q) => {
      const v = q / FINE, d = c(Math.min(1, v + 0.01)).sub(c(Math.max(0, v - 0.01))).normalize(), [p, s] = angles(d), r = own.clone().multiply(rx(-p)).multiply(ry(s));
      return { p: c(v), d, u: new Vector3(0, 1, 0).applyQuaternion(r), x: new Vector3(1, 0, 0).applyQuaternion(r) };
    });
    bones.forEach((bone, q) => this.bone(bone, q ? bones[q - 1] : on, joint[q].toArray() as V3));
    const at = b.foot ?? 0.5, foot = f.reduce((m, v, q) => (q && q < n && Math.abs(v - at) < Math.abs(f[m] - at) ? q : m), 1);
    const a: ArmInfo = { i, name, kind: b.kind ?? 'arm', way: b.way, on, bones, joint, f, seg, rest: f.map((v) => { const w = wide(v); return Math.min(w[2], w[0]) * 0.96; }), long: seg.reduce((x, y) => x + y, 0), h: frac(0.13 + i * 0.618034), foot, stand: joint[foot].clone(), girth: Array.from({ length: FINE + 1 }, (_, q) => wide(q / FINE)), fine, pitch, side, turned };
    this.arms.push(a);
    return a;
  }
  /** Bones for things that are there in one clip only: `Toss1` … swing them about, `names` are what they carry (`m.toss`). */
  toss(...names: string[]): this {
    const c = this.j('Body');
    for (const n of names) { this.bone('To' + n, 'Body', c).bone(n, 'To' + n, [c[0], c[1], c[2] + 0.1]); this.tossed.push(n); }
    return this;
  }
  place(a: ArmInfo, f: number): Place {
    const v = clamp(f, 0, 1) * FINE, i = Math.min(FINE - 1, Math.floor(v)), t = v - i, p = a.fine[i], q = a.fine[i + 1], d = p.d.clone().lerp(q.d, t).normalize(), x = p.x.clone().lerp(q.x, t);
    x.addScaledVector(d, -x.dot(d)).normalize();
    return { p: p.p.clone().lerp(q.p, t), d, x, u: new Vector3().crossVectors(d, x) };
  }
  wide(a: ArmInfo, f: number): [number, number, number] {
    const v = clamp(f, 0, 1) * FINE, i = Math.min(FINE - 1, Math.floor(v)), t = v - i, p = a.girth[i], q = a.girth[i + 1];
    return [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];
  }
  /** A place on the skin of an arm: `round` degrees from its back down its left (180 the sucker side), `out` from the skin. */
  on(a: ArmInfo, f: number, round: number, out = 0): RingPoint {
    const c = this.place(a, f), w = this.wide(a, f), s = Math.sin(round * DEG), o = Math.cos(round * DEG), v = o >= 0 ? w[1] : w[2], n = c.x.clone().multiplyScalar(s / w[0]).addScaledVector(c.u, o / v).normalize();
    return { p: c.p.clone().addScaledVector(c.x, s * w[0]).addScaledVector(c.u, o * v).addScaledVector(n, out), n };
  }
  /** The bones that move a place of an arm. */
  skinOf(a: ArmInfo, f: number, out: Skin = new Float32Array(BONE_COUNT), k = 1): Skin {
    const n = a.bones.length;
    let q = 0;
    while (q < n - 1 && f > a.f[q + 1]) q++;
    // (half and half at a joint, over a third of the bones on both sides of it)
    const w = (j: number) => (j <= 0 || j >= n ? 0.04 : 0.32 * Math.min(a.f[j + 1] - a.f[j], a.f[j] - a.f[j - 1])), lo = q ? 0.5 * (1 - smoothstep(0, w(q), f - a.f[q])) : 0, hi = q < n - 1 ? 0.5 * (1 - smoothstep(0, w(q + 1), a.f[q + 1] - f)) : 0;
    if (lo) out[this.index[a.bones[q - 1]]] += k * lo;
    if (hi) out[this.index[a.bones[q + 1]]] += k * hi;
    out[this.index[a.bones[q]]] += k * (1 - lo - hi);
    return out;
  }
}
/** The skeleton: the root in the middle; heads, mantles, bells and arms are added to it. */
export function tentacled(o: { body: V3; crown?: number; style: TentStyle }): TentSkel {
  const s = new TentSkel();
  s.bone('Body', null, o.body);
  s.crown = o.crown ?? 0;
  s.high = o.body[1] || 1;
  s.style = o.style;
  s.afloat = o.style.hold === 'hang' && !o.style.over;
  s.bed = !s.afloat;
  s.roles = { front: [], back: [], neck: [], head: 'Body', tail: [], ears: [], wing: [] };
  return s;
}
export const skelOf = (k: Kit): TentSkel => k.skel as TentSkel;
/**
 * A line that goes out from the middle `way` degrees round: points [how far out, how high]. `bow` is how far it winds to its left on
 * the way (units, by `f` 0 to 1). On a tipped crown "high" is back along its axis: `at` is the middle it goes round.
 */
export function spoke(way: number, pts: [number, number][], o: { bow?: (f: number) => number; crown?: number; at?: V3 } = {}): V3[] {
  const q = rx(o.crown ?? 0).multiply(ry(way)), at = v3(o.at ?? [0, 0, 0]);
  return pts.map(([r, h], i) => new Vector3(o.bow?.(i / (pts.length - 1)) ?? 0, h, r).applyQuaternion(q).add(at).toArray() as V3);
}
/** `n` ways round the middle: even ones, none of them straight ahead unless `first` says so. */
export const ring = (n: number, first = 180 / n): number[] => Array.from({ length: n }, (_, i) => { const w = first + (360 * i) / n; return w > 180 ? w - 360 : w; });

// ---- a moment of a clip ------------------------------------------------------------------------------------------------------------------------
export class Arm {
  way: number;
  pitch: Float64Array;
  side: Float64Array;
  roll: Float64Array;
  stiff = 1;
  /** Standing: how much of it, where on the ground (world), how steeply it leaves the body and lands. */
  stand: { k: number; x: number; y: number; z: number; arch: number; land: number };
  /** Reaching: how much, where (of the bone `on`, or of the world), with which joint, how it leaves and how it comes there, how far the rest wraps round (degrees). */
  hold: { k: number; at: Vector3; on: string | null; joint: number; leave: Vector3 | null; come: Vector3 | null; wrap: number; coil: number } = { k: 0, at: new Vector3(), on: null, joint: 1, leave: null, come: null, wrap: 0, coil: 0 };
  h: number;
  constructor(public skel: TentSkel, public info: ArmInfo) {
    this.way = info.way;
    this.h = info.h;
    this.pitch = Float64Array.from(info.pitch);
    this.side = Float64Array.from(info.side);
    this.roll = new Float64Array(info.bones.length);
    this.stand = { k: 0, x: info.stand.x, y: 0, z: info.stand.z, arch: skel.style.arch, land: skel.style.land };
  }
  /** How far ahead (1) or behind (-1) of the middle it is, and how far to its left. */
  get ahead(): number { return Math.cos(this.info.way * DEG); }
  get left(): number { return Math.sin(this.info.way * DEG); }
  /** Goes through its bones: `f` the middle of each. */
  each(fn: (f: number, i: number) => void): this {
    const { f } = this.info;
    for (let i = 0; i < this.pitch.length; i++) fn((f[i] + f[i + 1]) / 2, i);
    return this;
  }
  /** Straight, at this pitch: nothing left of how it was modelled. */
  flat(pitch = 0, stiff = this.stiff): this {
    this.stiff = stiff;
    return this.each((_f, i) => { this.pitch[i] = pitch; this.side[i] = this.roll[i] = 0; });
  }
  lift(fn: number | ((f: number) => number)): this { return this.each((f, i) => (this.pitch[i] += typeof fn === 'number' ? fn : fn(f))); }
  bend(fn: number | ((f: number) => number)): this { return this.each((f, i) => (this.side[i] += typeof fn === 'number' ? fn : fn(f))); }
  twist(fn: number | ((f: number) => number)): this { return this.each((f, i) => (this.roll[i] += typeof fn === 'number' ? fn : fn(f))); }
  /** Hanging down by its weight, so many degrees at the tip, on a crown that points ahead (`AHEAD`). */
  droop(deg: number, from = 0.1): this { const w = this.info.way * DEG, g = (f: number) => (f > from ? deg * ((f - from) / (1 - from)) : 0); return this.lift((f) => -g(f) * Math.cos(w)).bend((f) => g(f) * Math.sin(w)); }
  /** Curled up (over 0: its suckers outward) or in under itself, so many degrees at the tip, from the place `from` on. */
  curl(deg: number, from = 0.45, pow = 1.15): this { return this.lift((f) => (f > from ? deg * Math.pow((f - from) / (1 - from), pow) : 0)); }
  /** The same to its left. */
  sweep(deg: number, from = 0.3, pow = 1.15): this { return this.bend((f) => (f > from ? deg * Math.pow((f - from) / (1 - from), pow) : 0)); }
  /** A wave that runs down it as `at` grows (rounds), `up` and `side` degrees high, more of it to the tip; `turns` rounds of it lie on the arm. */
  wave(o: { at: number; up?: number; side?: number; turns?: number; from?: number }): this {
    const n = o.turns ?? 0.8, from = o.from ?? 0;
    return this.each((f, i) => {
      const g = f <= from ? 0 : 0.25 + 0.75 * ((f - from) / (1 - from)), w = TAU * (o.at - n * f);
      this.pitch[i] += (o.up ?? 0) * g * Math.sin(w);
      this.side[i] += (o.side ?? 0) * g * Math.sin(w + 1.3);
    });
  }
  /** On the ground, `k` of the way: at its own place, `spread` times as far out, or moved from there (`x`, `z`, `y` units). */
  plant(k = 1, o: { spread?: number; x?: number; y?: number; z?: number; arch?: number; land?: number } = {}): this {
    const s = this.stand, e = o.spread ?? 1, { stand } = this.info, c = this.skel.at[0];
    s.k = k;
    s.x = c.x + (stand.x - c.x) * e + (o.x ?? 0);
    s.z = c.z + (stand.z - c.z) * e + (o.z ?? 0);
    s.y = o.y ?? 0;
    if (o.arch !== undefined) s.arch = o.arch;
    if (o.land !== undefined) s.land = o.land;
    return this;
  }
  /**
   * A place `f` of it (0.6) brought to a point, `k` of the way; `on` a bone: the point is where that is as it is modelled and goes
   * with it. `leave` and `come`: which way it goes out of the body and in to the point; `wrap` how far what is left of it goes round, suckers inward.
   */
  grip(at: V3 | Vector3, o: { k?: number; f?: number; on?: string | null; leave?: V3; come?: V3; wrap?: number; coil?: number } = {}): this {
    const f = o.f ?? 0.6, j = this.info.f.reduce((m, v, q) => (q && Math.abs(v - f) < Math.abs(this.info.f[m] - f) ? q : m), 1);
    this.hold = { k: o.k ?? 1, at: v3(at), on: o.on ?? null, joint: j, leave: o.leave ? v3(o.leave).normalize() : null, come: o.come ? v3(o.come).normalize() : null, wrap: o.wrap ?? 0, coil: o.coil ?? 0 };
    return this;
  }
  /** On the way to what another says, `k` of it. */
  to(k: number, b: Arm): this {
    for (const n of ['pitch', 'side', 'roll'] as const) for (let i = 0; i < this[n].length; i++) this[n][i] = lerp(this[n][i], b[n][i], k);
    this.stiff = lerp(this.stiff, b.stiff, k);
    this.way = lerp(this.way, b.way, k);
    const s = this.stand, e = b.stand, w = s.k <= 0 ? 1 : e.k <= 0 ? 0 : k;
    for (const n of ['x', 'y', 'z', 'arch', 'land'] as const) s[n] = lerp(s[n], e[n], w);
    s.k = lerp(s.k, e.k, k);
    if (b.hold.k > 0 || this.hold.k > 0) { const near = b.hold.k >= this.hold.k ? b.hold : this.hold; this.hold = { ...near, k: lerp(this.hold.k, b.hold.k, k) }; }
    return this;
  }
}

/** One moment of all of it: where its middle is (units from where it is modelled) and what every arm does. The rest is said on the pose (`p.up`, `p.left`, `p.turn('Mantle', …)`). */
export class Moment {
  arms: Arm[];
  x = 0;
  y = 0;
  z = 0;
  /** No ground under it. */
  float = false;
  /** What its fins do, for a kind that has some (`TentStyle.last`): `at` in rounds, how hard, and how far they are laid back (0 to 1). */
  fins = { at: 0, much: 0.4, back: 0 };
  t = 0;
  u = 0;
  /** Things that are there in this clip only: where, how big, and turned how. */
  private things = new Map<string, { at: Vector3; size: number; turn: Quaternion | null }>();
  constructor(public skel: TentSkel, public p: APose) {
    this.arms = skel.arms.map((a) => new Arm(skel, a));
  }
  get style(): TentStyle { return this.skel.style; }
  each(fn: (a: Arm, i: number) => void, kind?: string): this {
    let n = 0;
    for (const a of this.arms) if (!kind || a.info.kind === kind) fn(a, n++);
    return this;
  }
  /** The arm that goes nearest to so many degrees round; `n` the next nearest … */
  near(way: number, n = 0, kind = 'arm'): Arm {
    const off = (a: Arm) => Math.abs((((a.info.way - way) % 360) + 540) % 360 - 180);
    return this.arms.filter((a) => a.info.kind === kind).sort((a, b) => off(a) - off(b))[n] ?? this.arms[0];
  }
  ease(at = 0, much = 1): this { this.style.ease(this, at, much); return this; }
  hide(k: number, at = 0): this { this.style.hide(this, k, at); return this; }
  show(k: number, at = 0): this { this.style.show(this, k, at); return this; }
  /** Its middle let down towards the ground, `k` of the way to where it sits. */
  sit(k: number): this { this.y -= k * (this.skel.high - this.style.low); return this; }
  /** Another moment drawn by itself, and this one brought `k` of the way to it: its middle and its arms. What the drawing says on the pose is laid on by `k` as well. */
  to(k: number, draw: (m: Moment) => void): this {
    if (k <= 0) return this;
    const { p } = this, was = { x: p.x, y: p.y, z: p.z, up: p.up, left: p.left, roll: p.roll }, turns = p.turns, scales = p.scales, b = new Moment(this.skel, p);
    Object.assign(p, { x: 0, y: 0, z: 0, up: 0, left: 0, roll: 0, turns: new Map(), scales: new Map() });
    b.t = this.t;
    b.u = this.u;
    draw(b);
    for (const n of ['x', 'y', 'z', 'up', 'left', 'roll'] as const) p[n] = lerp(was[n], p[n], k);
    const one = new Quaternion(), all = new Set([...turns.keys(), ...p.turns.keys()]), T = new Map<string, Quaternion>(), S = new Map<string, V3>();
    for (const n of all) T.set(n, (turns.get(n) ?? one).clone().slerp(p.turns.get(n) ?? one, k));
    for (const n of new Set([...scales.keys(), ...p.scales.keys()])) { const e = scales.get(n) ?? [1, 1, 1], g = p.scales.get(n) ?? [1, 1, 1]; S.set(n, [lerp(e[0], g[0], k), lerp(e[1], g[1], k), lerp(e[2], g[2], k)]); }
    p.turns = T;
    p.scales = S;
    for (const n of ['x', 'y', 'z'] as const) this[n] = lerp(this[n], b[n], k);
    this.float = k > 0.5 ? b.float : this.float;
    for (const n of ['at', 'much', 'back'] as const) this.fins[n] = lerp(this.fins[n], b.fins[n], k);
    this.arms.forEach((a, i) => a.to(k, b.arms[i]));
    b.things.forEach((v, n) => this.things.set(n, v));
    return this;
  }
  /** A thing of this clip put at a place (world, or of a bone), `size` times as big as `prop` was told to draw it. */
  toss(name: string, at: V3 | Vector3, size = 1, turn: V3 | null = null, on: string | null = null): this {
    if (size > 0.001) this.things.set(name, { at: v3(at), size, turn: turn && ry(turn[1]).multiply(rx(turn[0])).multiply(rz(turn[2])) });
    if (on) this.carried.set(name, on);
    return this;
  }
  private carried = new Map<string, string>();
  /** Where the bones are, as the pose has them so far: their joints and their turns (units). */
  frames(): (bone: string) => { p: Vector3; q: Quaternion } {
    const { p, skel: s } = this, L = s.high, memo = new Map<number, { p: Vector3; q: Quaternion }>(), of = (i: number): { p: Vector3; q: Quaternion } => {
      let m = memo.get(i);
      if (m) return m;
      const up = s.parent[i], own = p.turns.get(s.names[i]);
      if (up < 0) m = { p: s.at[i].clone().add(new Vector3(p.x * L + this.x, p.y * L + this.y, p.z * L + this.z)), q: ry(p.left).multiply(rx(-p.up)).multiply(rz(p.roll)) };
      else { const u = of(up), k = p.scales.get(s.names[up]), o = s.at[i].clone().sub(s.at[up]); if (k) o.set(o.x * k[0], o.y * k[1], o.z * k[2]); m = { p: o.applyQuaternion(u.q).add(u.p), q: u.q.clone() }; }
      if (own) m.q.multiply(own);
      memo.set(i, m);
      return m;
    };
    return (b) => of(s.index[b]);
  }
  /** A place of a bone, given as it is modelled, in this moment. */
  spot(bone: string, at: V3 | Vector3): Vector3 {
    const b = this.frames()(bone);
    return v3(at).sub(this.skel.at[this.skel.index[bone]]).applyQuaternion(b.q).add(b.p);
  }
  /** Made into the turns of bones. */
  set(): void {
    const { p, skel: s } = this, L = s.high;
    this.style.last?.(this);
    let at = this.frames();
    if (!this.float) {
      let low = 0;
      const v = new Vector3();
      for (const l of this.style.lumps) { const b = at(l.bone); low = Math.min(low, v.set(...l.at).sub(s.at[s.index[l.bone]]).applyQuaternion(b.q).y + b.p.y - l.r); }
      if (low < 0) (this.y -= low), (at = this.frames());
    }
    for (const a of this.arms) this.bendArm(a, at);
    for (const n of s.tossed) {
      // (a bone has no way to move but to be swung about the middle by the one it hangs on, made longer: what that does to its size is taken off again)
      const b = at('Body'), g = this.things.get(n), on = this.carried.get(n);
      if (!g) continue;
      const w = on ? g.at.clone().sub(s.at[s.index[on]]).applyQuaternion(at(on).q).add(at(on).p) : g.at.clone(), d = w.sub(b.p).applyQuaternion(b.q.clone().invert()), l = Math.max(1e-4, d.length()), k = l / 0.1, q = new Quaternion().setFromUnitVectors(Z, d.multiplyScalar(1 / l));
      p.turns.set('To' + n, q);
      p.scales.set('To' + n, [k, k, k]);
      const e = (g.size * PROP) / k;
      p.scales.set(n, [e, e, e]);
      p.turns.set(n, b.q.clone().multiply(q).invert().multiply(on ? at(on).q.clone() : new Quaternion()).multiply(g.turn ?? new Quaternion()));
    }
    p.x += this.x / L;
    p.y += this.y / L;
    p.z += this.z / L;
    this.x = this.y = this.z = 0;
  }
  private bendArm(a: Arm, at: (bone: string) => { p: Vector3; q: Quaternion }): void {
    const { info } = a, { p, skel: s } = this, n = info.bones.length, up = at(info.on), k0 = p.scales.get(info.on), R = info.joint[0].clone().sub(s.at[s.index[info.on]]);
    if (k0) R.set(R.x * k0[0], R.y * k0[1], R.z * k0[2]);
    R.applyQuaternion(up.q).add(up.p);
    // by its angles
    const own = s.frame(a.way), body = up.q.clone().multiply(own), base = a.stiff >= 1 ? body : a.stiff <= 0 ? own : own.clone().slerp(body, a.stiff);
    const Q = info.bones.map((_, i) => base.clone().multiply(rx(-a.pitch[i])).multiply(ry(a.side[i])).multiply(rz(a.roll[i])));
    if (a.stand.k > 0) {
      const g = a.stand, G = new Vector3(g.x, g.y + info.rest[info.foot], g.z), out = new Vector3(G.x - R.x, 0, G.z - R.z), w = new Vector3(Math.sin(a.way * DEG), 0, Math.cos(a.way * DEG));
      // (straight under its root it goes the arm's own way)
      const far = out.length();
      out.lerp(w, 1 - smoothstep(0, 0.12, far) * 0.92).setY(0).normalize();
      // (its bow is no closer than it can be bent: a foot that would come in under its root stays out)
      let all = 0;
      for (let i = 0; i < info.foot; i++) all += info.seg[i];
      const least = Math.max(0.34 * all, Math.sqrt(Math.max(0, (0.62 * all) ** 2 - (R.y - G.y) ** 2))), soft = 0.12 * all, near = least + soft - far;
      if (near > 0) { const e = near < 2 * soft ? (near * near) / (4 * soft) : near - soft; G.addScaledVector(out, e); }
      const leave = out.clone().multiplyScalar(Math.cos(g.arch * DEG)).addScaledVector(Y, Math.sin(g.arch * DEG)), come = out.clone().multiplyScalar(Math.cos(g.land * DEG)).addScaledVector(Y, -Math.sin(g.land * DEG));
      const J = reach(R, leave, G, come, info.seg, info.foot);
      for (let i = 0; i < info.foot; i++) {
        const d = J[i + 1].clone().sub(J[i]).normalize(), o = d.dot(out), b = Y.clone().multiplyScalar(o).addScaledVector(out, -d.y);
        b.addScaledVector(d, -b.dot(d)).normalize();
        Q[i].slerp(looking(d, b), clamp(g.k, 0, 1));
      }
    }
    const h = a.hold;
    if (h.k > 0) {
      const b = h.on ? at(h.on) : null, turnd = (v: Vector3) => (b ? v.clone().applyQuaternion(b.q) : v.clone()), G = b ? h.at.clone().sub(s.at[s.index[h.on!]]).applyQuaternion(b.q).add(b.p) : h.at.clone();
      const leave = h.leave ? turnd(h.leave) : Z.clone().applyQuaternion(Q[0]), come = h.come ? turnd(h.come) : G.clone().sub(R).normalize().lerp(leave, 0.2).normalize(), J = reach(R, leave, G, come, info.seg, h.joint), P: Quaternion[] = [];
      // (its back carried on from the root with no twist)
      let back = new Vector3(0, 1, 0).applyQuaternion(Q[0]), last = Z.clone().applyQuaternion(Q[0]);
      for (let i = 0; i < n; i++) {
        if (i < h.joint) {
          const d = J[i + 1].clone().sub(J[i]).normalize();
          back = back.applyQuaternion(new Quaternion().setFromUnitVectors(last, d));
          back.addScaledVector(d, -back.dot(d)).normalize();
          last = d;
          P.push(looking(d, back));
        } else { const v = h.wrap / Math.max(1, n - h.joint); P.push(P[i - 1].clone().multiply(rx(v)).multiply(ry(h.coil))); }
        Q[i].slerp(P[i], clamp(h.k, 0, 1));
      }
    }
    // nothing of it goes into the ground
    if (!this.float) {
      const at2 = R.clone(), d = new Vector3();
      for (let i = 0; i < n; i++) {
        // (how thick it is there towards the ground: a flat arm on its edge stands higher than on its belly; twice, for it turns as it is laid down)
        const w = s.wide(info, info.f[i + 1]), l = info.seg[i];
        d.set(0, 0, 1).applyQuaternion(Q[i]);
        for (let e = 0; e < 2; e++) {
          const g = Q[i], gx = 2 * (g.x * g.y + g.w * g.z), gu = 1 - 2 * (g.x * g.x + g.z * g.z), want = clamp((0.96 * Math.hypot(gx * w[0], gu * (gu > 0 ? w[2] : w[1])) - at2.y) / l, -1, 0.97);
          if (d.y >= want) break;
          const flat = Math.hypot(d.x, d.z), to = flat > 0.02 ? new Vector3(d.x, 0, d.z) : new Vector3(Math.sin(a.way * DEG), 0, Math.cos(a.way * DEG));
          to.normalize().multiplyScalar(Math.sqrt(1 - want * want)).setY(want);
          Q[i].premultiply(new Quaternion().setFromUnitVectors(d, to));
          d.copy(to);
        }
        at2.addScaledVector(d, l);
      }
    }
    for (let i = 0; i < n; i++) Q[i].multiply(info.turned[i]);
    const put = (bone: string, q: Quaternion) => p.turns.set(bone, p.turns.has(bone) ? q.multiply(p.turns.get(bone)!) : q);
    for (let i = n - 1; i >= 0; i--) put(info.bones[i], (i ? Q[i - 1] : up.q).clone().invert().multiply(Q[i]));
  }
}
const _m = new Matrix4();
/** The turn of a thing that lies along +Z with its back up to one that goes `d` with its back at `b`. */
const looking = (d: Vector3, b: Vector3): Quaternion => new Quaternion().setFromRotationMatrix(_m.makeBasis(new Vector3().crossVectors(b, d).normalize(), new Vector3().crossVectors(d, new Vector3().crossVectors(b, d).normalize()), d));

/**
 * The first `n` bones of a chain bent into a bow from `a`, which they leave along `da`, to `b`, where they come in along `db`: the bow
 * is as wide as their length asks for. Too far away, and they go nearly straight at it. Returns the joints.
 */
export function reach(a: Vector3, da: Vector3, b: Vector3, db: Vector3, seg: number[], n: number): Vector3[] {
  let all = 0;
  for (let i = 0; i < n; i++) all += seg[i];
  const far = a.distanceTo(b), out: Vector3[] = [a.clone()];
  // (the last of its length is given out little by little, or it would snap straight and buckle again)
  if (far > all * 0.88) { const d = (far / all - 0.88) / 0.1; b = b.clone().sub(a).multiplyScalar(((0.88 + 0.1 * (1 - Math.exp(-d))) * all) / far).add(a); }
  if (far >= all * 2) { const d = b.clone().sub(a).normalize(), q = a.clone(); for (let i = 0; i < n; i++) out.push(q.addScaledVector(d, seg[i]).clone()); return out; }
  const M = 24, P = new Float64Array((M + 1) * 3), draw = (h: number) => {
    const x1 = a.x + da.x * h, y1 = a.y + da.y * h, z1 = a.z + da.z * h, x2 = b.x - db.x * h, y2 = b.y - db.y * h, z2 = b.z - db.z * h;
    for (let i = 0; i <= M; i++) { const t = i / M, u = 1 - t, c0 = u * u * u, c1 = 3 * u * u * t, c2 = 3 * u * t * t, c3 = t * t * t; P[i * 3] = c0 * a.x + c1 * x1 + c2 * x2 + c3 * b.x; P[i * 3 + 1] = c0 * a.y + c1 * y1 + c2 * y2 + c3 * b.y; P[i * 3 + 2] = c0 * a.z + c1 * z1 + c2 * z2 + c3 * b.z; }
  };
  const len = new Float64Array(M + 1), long = (): number => { for (let i = 1; i <= M; i++) len[i] = len[i - 1] + Math.hypot(P[i * 3] - P[i * 3 - 3], P[i * 3 + 1] - P[i * 3 - 2], P[i * 3 + 2] - P[i * 3 - 1]); return len[M]; };
  let lo = 0, hi = all * 1.8;
  for (let i = 0; i < 18; i++) { const h = (lo + hi) / 2; draw(h); if (long() > all) hi = h; else lo = h; }
  draw((lo + hi) / 2);
  const whole = long();
  let q = 0, s = 0;
  for (let i = 0; i < n; i++) { s += (seg[i] / all) * whole; while (q < M - 1 && len[q + 1] < s) q++; const t = clamp((s - len[q]) / (len[q + 1] - len[q] || 1), 0, 1), o = q * 3; out.push(new Vector3(lerp(P[o], P[o + 3], t), lerp(P[o + 1], P[o + 4], t), lerp(P[o + 2], P[o + 5], t))); }
  // (bones are straight and cut the corners of it: drawn out to their length again, from its one end and from the other)
  const d = new Vector3();
  for (let e = 0; e < 14; e++) {
    out[n].copy(b);
    for (let i = n - 1; i > 0; i--) (d.copy(out[i]).sub(out[i + 1]).normalize(), out[i].copy(out[i + 1]).addScaledVector(d, seg[i]));
    for (let i = 1; i <= n; i++) (d.copy(out[i]).sub(out[i - 1]).normalize(), out[i].copy(out[i - 1]).addScaledVector(d, seg[i - 1]));
  }
  return out;
}

// ---- its flesh ---------------------------------------------------------------------------------------------------------------------------------
/** One arm of flesh (part `arm1` …, `skel.arms` in order), or all of them: each in a limb of its own. `k` is how widely it runs into the body. */
export function armFlesh(k: Kit, o: { k?: number; keys?: number; only?: (a: ArmInfo) => boolean; from?: number; e?: number; part?: string } = {}): void {
  const s = skelOf(k), f = k.flesh, thin = (0.72 * f.cell) / Math.min(1.2, k.detail);
  for (const a of s.arms) {
    if (o.only && !o.only(a)) continue;
    const K = o.keys ?? a.bones.length + 2, from = o.from ?? 0;
    f.limb(a.name, o.k ?? 0.03, () => f.tube({ part: (o.part ?? 'arm') + (a.i + 1), bones: a.bones, k: 0.02, e: o.e, side: s.place(a, 0.5).x.toArray() as V3, keys: Array.from({ length: K }, (_, i) => { const v = lerp(from, 1, i / (K - 1)), w = s.wide(a, v); return { p: s.place(a, v).p.toArray() as V3, r: w.map((x) => Math.max(thin, x)) as V3 }; }) }));
    // its back is its back all the way, whichever way it is modelled, and the bones change over at its joints
    const q = f.forms[f.forms.length - 1], N = q.d.length / q.n;
    for (let i = 0; i < q.n; i++) { const c = s.place(a, lerp(from, 1, q.d[i * N + 12] / q.length)); q.d.set([c.x.x, c.x.y, c.x.z, c.u.x, c.u.y, c.u.z], i * N + 3); }
    q.cuts = Float64Array.from(a.f.slice(1, -1).flatMap((v, i) => [((v - from) / (1 - from)) * q.length, Math.min(0.42 * a.seg[i], Math.max(0.3 * a.seg[i], s.wide(a, v)[0]))]));
  }
}
const PARTS = new Map<string, number>();
/** Which arm a place is on (its number, from 0), or -1: for the paint, where `p.s` is how far along it that is and `p.round` 90 on its back and -90 on its sucker side. */
export function armOf(p: { part: string }): number {
  let n = PARTS.get(p.part);
  if (n === undefined) { const m = /^arm(\d+)$/.exec(p.part); PARTS.set(p.part, (n = m ? +m[1] - 1 : -1)); }
  return n;
}
/** The bones that move a place of an arm, for `k.cord` and the like. */
export const armSkin = (k: Kit, a: ArmInfo, f: number): Skin => skelOf(k).skinOf(a, f);

export interface SuckerOptions {
  /** How many pairs along an arm, from where to where, and how big against the arm's width there (0.42). */
  n: number;
  from?: number;
  to?: number;
  size?: number | ((f: number) => number);
  channel?: string;
  /** One row or two. */
  rows?: 1 | 2;
  only?: (a: ArmInfo) => boolean;
}
/** Suckers down the underside of the arms: little cups, in two rows that take turns, smaller to the tip. */
export function suckers(k: Kit, o: SuckerOptions): void {
  const s = skelOf(k), cols = k.detail < 0.5 ? 5 : 8, sink = k.sink(o.channel ?? 'sucker'), from = o.from ?? 0.1, to = o.to ?? 0.97, rows = o.rows ?? 2;
  for (const a of s.arms) {
    if (o.only && !o.only(a)) continue;
    // (as far apart as they are wide: the thinner the arm the closer)
    for (let i = 0; i < o.n; i++) {
      const v = Math.pow((i + 0.5) / o.n, 0.86), f = lerp(from, to, v), w = s.wide(a, f)[0], z = (typeof o.size === 'function' ? o.size(f) : o.size ?? 0.42) * w * (0.92 + 0.16 * hash(i * 3.1 + a.i));
      if (z < 0.0026) continue;
      const q = s.on(a, f, 180 + (rows === 2 ? (i % 2 ? 1 : -1) * 27 : 0), 0), d = s.place(a, f).d, skin = s.skinOf(a, f), x = new Vector3().crossVectors(q.n, d).normalize(), y = q.n, m = new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)).setPosition(q.p.clone().addScaledVector(y, -z * 0.3));
      lathe(sink, [[z * 0.8, 0], [z, z * 0.42], [z * 0.86, z * 0.66], [z * 0.56, z * 0.6], [z * 0.22, z * 0.3], [0.0001, z * 0.26]], m, skin, { cols });
    }
  }
}

/**
 * The web between the roots of neighbouring arms: a skin in the coat's colours (`on: 'web'`) from one arm's middle to the next one's, `deep` of
 * their length far, cut back between them by `scallop`. It moves with both, so it opens as they are spread.
 */
export function web(k: Kit, o: { deep: number | ((a: ArmInfo) => number); from?: number; scallop?: number; sag?: number; thick?: number; kind?: string; skip?: (a: ArmInfo, b: ArmInfo) => boolean }): void {
  const s = skelOf(k), arms = s.arms.filter((a) => a.kind === (o.kind ?? 'arm')).sort((a, b) => a.way - b.way), rows = k.n(9), cols = k.n(8), th = o.thick ?? 0.006, from = o.from ?? 0.02;
  arms.forEach((a, i) => {
    const b = arms[(i + 1) % arms.length];
    if (arms.length < 2 || o.skip?.(a, b)) return;
    const deep = (x: ArmInfo) => (typeof o.deep === 'number' ? o.deep : o.deep(x)), at = (v: number, q: number): { p: Vector3; skin: Skin } => {
      // (its edge hangs in a bow from arm to arm)
      const e = lerp(deep(a), deep(b), q) * (1 - (o.scallop ?? 0.32) * Math.sin(Math.PI * q) ** 0.8), f = lerp(from, e, v), A = s.place(a, f), B = s.place(b, f), p = A.p.clone().lerp(B.p, q), c = Math.sin(Math.PI * q), mid = A.u.clone().add(B.u).normalize();
      const skin = new Float32Array(BONE_COUNT);
      s.skinOf(a, f, skin, 1 - q);
      s.skinOf(b, f, skin, q);
      return { p: p.addScaledVector(mid, -(o.sag ?? 0.0) * c * v), skin };
    };
    const grid = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: cols + 1 }, (_c, c) => at(r / rows, c / cols)));
    const nor = grid.map((r, i2) => r.map((_, c) => { const e = grid[Math.min(rows, i2 + 1)][c].p.clone().sub(grid[Math.max(0, i2 - 1)][c].p).cross(r[Math.min(cols, c + 1)].p.clone().sub(r[Math.max(0, c - 1)].p)).normalize(), u = s.place(a, from).u.clone().add(s.place(b, from).u); return e.dot(u) < 0 ? e.negate() : e; }));
    for (const g of [1, -1]) k.coat(g > 0 ? 'web' : 'webIn', (sink) => {
      const P = new Float32Array((rows + 1) * (cols + 1) * 3), H = new Float32Array(P.length);
      grid.forEach((r, i2) => r.forEach((q, c) => { const n = nor[i2][c], e = (i2 * (cols + 1) + c) * 3, h = th * g * (1 - 0.7 * (i2 / rows)); P.set([q.p.x + n.x * h, q.p.y + n.y * h, q.p.z + n.z * h], e); H.set([n.x * g, n.y * g, n.z * g], e); }));
      addGrid(sink, rows + 1, cols + 1, P, (i2, c) => grid[i2][c].skin, { hint: H });
    });
    // its hem
    k.coat('web', (sink) => sweep(sink, grid[rows].map((q) => q.p), th * 0.75, (_p, f) => grid[rows][Math.round(f * cols)].skin, { cols: 5 }));
  });
}

/** How much smaller a thing of one clip is drawn than it is shown (`m.toss`). */
const PROP = 60;
/** Draws a thing for one clip, on its `toss` bone: `draw` is given the way to its own space (units, its middle at the origin, upright), and it lies small inside the body until a clip says where it is. */
export function prop(k: Kit, name: string, draw: (at: (x: number, y: number, z: number) => Vector3, m: Matrix4, skin: Skin, scale: number) => void): void {
  const c = k.skel.at[k.skel.index[name]], e = 1 / PROP;
  draw((x, y, z) => new Vector3(c.x + x * e, c.y + y * e, c.z + z * e), new Matrix4().makeScale(e, e, e).setPosition(c), k.on(name), e);
}

// ---- what is worn on arms ------------------------------------------------------------------------------------------------------------------------------
/** A sleeve round an arm from `a` to `b` (0 to 1 along it), `off` over its skin: a glove, a boot, a sock; `end`: it closes over the tip. `rim` the channel of its hem. */
export function sleeve(k: Kit, arm: ArmInfo, channel: string, a: number, b: number, off: number | ((v: number) => number), o: { end?: boolean; rows?: number; cols?: number; rim?: string; rimR?: number } = {}): void {
  const s = skelOf(k), R = o.rows ?? k.n(8), n = k.n(o.cols ?? 12), P: number[] = [], H: number[] = [], skins: Skin[] = [], O = (v: number) => (typeof off === 'number' ? off : off(v));
  const row = (f: number, h: number, e: number) => { const c = s.place(arm, f), skin = s.skinOf(arm, f); for (let j = 0; j < n; j++) { const q = s.on(arm, f, (j / n) * 360, h); P.push(q.p.x, q.p.y, q.p.z); H.push(q.n.x * (1 - Math.abs(e)) - c.d.x * e, q.n.y * (1 - Math.abs(e)) - c.d.y * e, q.n.z * (1 - Math.abs(e)) - c.d.z * e); skins.push(skin); } };
  row(a, 0.0005, 0.8);
  for (let i = 0; i <= R; i++) row(lerp(a, b, i / R), O(i / R), 0);
  if (o.end) { const c = s.place(arm, 1), w = s.wide(arm, 1)[0] + O(1); for (const [v, g] of [[0.6, 0.72], [0.95, 0.1]]) for (let j = 0; j < n; j++) { const t = (j / n) * TAU, p = c.p.clone().addScaledVector(c.d, w * v * 1.3).addScaledVector(c.x, Math.sin(t) * w * g).addScaledVector(c.u, Math.cos(t) * w * g); P.push(p.x, p.y, p.z); H.push(c.d.x + c.x.x * Math.sin(t) * 0.5, c.d.y + c.x.y * Math.sin(t) * 0.5, c.d.z); skins.push(s.skinOf(arm, 1)); } }
  else row(b, 0.0005, -0.8);
  addGrid(k.sink(channel), P.length / 3 / n, n, Float32Array.from(P), (i, j) => skins[i * n + j], { closed: true, hint: Float32Array.from(H) });
  if (o.rim) band(k, arm, o.rim, a + 0.004, { off: O(0) * 0.55, r: o.rimR ?? O(0) * 0.8 });
}
/** A ring round an arm at `f`: a bangle, a hem, a cord; `r` half as thick as it is. Returns its points. */
export function band(k: Kit, arm: ArmInfo, channel: string, f: number, o: { off?: number; r: number | [number, number]; cols?: number }): RingPoint[] {
  const s = skelOf(k), n = k.n(o.cols ?? 14), pts = Array.from({ length: n }, (_, j) => s.on(arm, f, (j / n) * 360, o.off ?? 0)), d = s.place(arm, f).d;
  // (a flat band: [how far it stands out, half as wide as it is])
  sweep(k.sink(channel), pts.map((q) => q.p), o.r instanceof Array ? () => o.r as [number, number] : (o.r as number), s.skinOf(arm, f), { closed: true, cols: 6, up: d });
  return pts;
}
/** The frame of a thing held by an arm at `f`: +Y the way the arm goes there, +Z out of its back; `out` lifts it to one side of the arm (over 0 its back, under 0 its suckers). */
export function held(k: Kit, arm: ArmInfo, f: number, out = 0, tilt = 0): Matrix4 {
  const c = skelOf(k).place(arm, f), m = new Matrix4().makeBasis(c.x.clone().negate(), c.d, c.u).setPosition(c.p.clone().addScaledVector(c.u, out));
  return tilt ? m.multiply(new Matrix4().makeRotationX(tilt * DEG)) : m;
}
