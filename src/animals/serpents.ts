import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { addGrid } from '../core/builder';
import type { Skin } from '../core/bones';
import type { TubeKey } from './flesh';
import type { Kit, RingPoint } from './kit';
import type { Spot } from './paint';
import { APose, hold, wave } from './pose';
import { Skel, V3 } from './skel';

/**
 * What everything has in common that lies on the ground its whole length: snakes, snails, worms, caterpillars, a
 * dragon's body.
 *
 *   skeleton: (t) => serpent({ long: 3.2, girth: (f) => [0.08, 0.075], jaw: [0, -0.02, 0.02], eye: [0.05, 0.03, 0.1], style: { rear: 0.9 } })
 *   flesh: (k) => { trunk(k); k.flesh.ball({ part: 'skull', bone: 'Head', … }) }
 *   paint: (p, c) => { const w = where(p, skelOf(p)); … scaleAt(w, …) … }
 *   clips: { Wriggle: clip('Wriggle', 'tricks', 2, true, (p, t, u, a, l) => { ease(l); l.wave({ swing: 20, long: 0.8, at: u }); }) }
 *
 * **Where it is.** A place on it is `s`, units behind the joint of the head (0) to the end of the tail (`long`), and an
 * angle `round` from the middle of its back, over 0 down its left side, 180 the middle of the belly. Its root `Body` is
 * the middle of its length, where the weight is; ahead of it `Fore1` … `Neck1` … `Head`, behind it `Aft1` … `Tail1` ….
 * The joint of the root lies on the ground under it, so that `Solver.L` is 1 and a pose's lengths are the units it is
 * modelled in. `ribs` puts a bone beside each bone of the spine that nothing hangs on: made bigger (`Line.swell`) it is
 * a breath, a mouthful on its way down, the ripple of a foot, and what lies ahead of it stays as it is.
 *
 * **How it is modelled** (`rest`: the way it goes and how steeply, at every `s`) is no pose of any clip. A long one
 * stands as a `statue` (`ringed` finds one that fits): lying in a ring with its neck straight up in the middle and the head looking ahead. So it has a
 * collar and a hat as any animal has, `Flesh.both` works for the head and the neck (they lie on the middle line), and
 * its skin falls into short pieces, of which the texture takes twice the size of one long strip. A short one
 * (a snail) is modelled `straight`.
 *
 * **Its flesh** is `trunk(k)`, one tube cut into pieces (a point of the skin asks only those near it), widened by
 * `girth`; `skel.on(s, round, out)` is a place on it, `skel.place(s)` the middle line with its way (`d`), its back (`u`) and
 * its left (`x`). `where(p, skel)` says for the paint and for a relief where a point is, `scaleAt` which scale that is
 * (its own middle, so that a pattern goes by whole scales, as a real one does), `band` and `sleeve` lay on what is worn.
 *
 * **How it lies** is a `Line`: for every bone of the spine which way it goes over the ground (`yaw`, degrees to the
 * left of straight ahead) and how steeply (`pitch`). Bend it with `wave`, `bend`, `rear`, `coil`, `to`; `centre` puts
 * its weight over the origin, `hold` nails one place of it down for what comes after (a strike goes out from there).
 * `set` (the `clip` helper calls it) makes bones of it: nothing goes through the ground, what crosses lies
 * on what it crosses (`over`: the head's end on top, or the tail's), and the back stays up unless `roll` says otherwise.
 * The bones keep their length whatever is asked, so a line may say nonsense and still be a body.
 *
 * **Getting along.** `glide(l, swing, stride, u)` lays the whole body on a track that lies still on the ground and
 * takes it on by one wave a round: every joint goes where the one before it went and nothing slides sideways. The clip is a gait (`crawl`,
 * `slither` in `clips/serpent.ts`, tuned in the species' `gaits`), its `stride` the length of the wave, so its speed is
 * the wave's own. `along` lays it on any curve in space instead (`drawn` makes one): round a branch, over the ground sideways.
 *
 * **What else a clip does** are numbers of the line that its `show` turns into bones: `tongue` and `lick`, `hood`, `fangs`,
 * `rattle`, and `more` by names of your own; `SerpentStyle.show` of a species makes something of them (a snail's shell to hide in).
 */
export interface SerpentStyle {
  /** Lying at ease: how far its bends swing to either side (degrees), how long one wave of them is (units along it), and where in it the head is. */
  ease: { swing: number; wave: number; at: number };
  /** How far it swings as it glides, and as it hurries. */
  glide: number;
  dash: number;
  /** The radius of a coil at the top and at the bottom, in half widths of the body there. */
  coil: [number, number];
  /** How much of it rises when it rears up, units, and how far that leans back, degrees past upright. */
  rear: number;
  lean: number;
  /** How tightly it is coiled up behind a threat: 0 not at all, 1 as when it rests. */
  guard: number;
  /** How steeply it holds up the end of its tail as it threatens, degrees (a rattlesnake). */
  flag: number;
  /** How high it carries the head at ease, units over where it lies. */
  carry: number;
  /** How far it reaches when it strikes, of what is raised (0.9). */
  reach: number;
  /** How far behind the head it stays on its belly when the rest of it rolls over (0.12 units; more where a hood would come to lie on its edge). */
  still: number;
  /** Whatever this one has more: called last in every frame. */
  show?: (p: APose, l: Line) => void;
}
export const SERPENT_STYLE: SerpentStyle = { ease: { swing: 74, wave: 1.7, at: 0.1 }, glide: 50, dash: 40, coil: [2, 4.2], rear: 0.95, lean: 9, guard: 0.55, flag: 0, carry: 0.05, reach: 0.9, still: 0.12 };

export type Course = (s: number) => [yaw: number, pitch: number];
export interface SerpentBuild {
  /** From the joint of the head to the end of the tail, units. */
  long: number;
  /** How many bones the spine has (26; 90 is the most an animal may have in all). */
  joints?: number;
  /** Half its width at `f` 0 (the head's root) to 1 (the end of the tail): a number, [to the side, up and down], or [side, up, down]. */
  girth: (f: number) => number | [number, number] | [number, number, number];
  /** How it is modelled (`ringed` with 0.9 units of neck). */
  rest?: Course;
  /** How high the joint of the head is when the chin lies on the ground (0.06). */
  chin?: number;
  /** How many of its bones are neck (4) and tail (8). */
  neck?: number;
  tail?: number;
  /** Where its root is, `f` 0 to 1, if not in the middle of its weight: under a shell, a rider. */
  root?: number;
  /** From where to where it has bones to swell by, `f` 0 to 1. */
  ribs?: [number, number];
  /** From the joint of the head: the hinge of the jaw, the left eye. */
  jaw?: V3;
  eye?: V3;
  style?: Partial<SerpentStyle>;
}
/** A place of the middle line: where, which way it goes there, its back and its left. */
export interface Place {
  p: Vector3;
  d: Vector3;
  u: Vector3;
  x: Vector3;
}
const DEG = Math.PI / 180, UP = new Vector3(0, 1, 0);
const heading = (yaw: number, pitch: number): Vector3 => new Vector3(Math.sin(yaw * DEG) * Math.cos(pitch * DEG), Math.sin(pitch * DEG), Math.cos(yaw * DEG) * Math.cos(pitch * DEG));
/** The angle from `a` to `b` round `axis`, all of them at right angles to it. */
const about = (axis: Vector3, a: Vector3, b: Vector3): number => Math.atan2(new Vector3().crossVectors(a, b).dot(axis), a.dot(b));

/**
 * Lying in a spiral, the neck straight up out of the middle of it: `rise` units of it stand up, from its foot the body
 * goes round in a ring `wide` in radius, which grows by `gap` a round (over the thickness of the body, or it touches itself).
 */
export function statue(o: { rise: number; wide: number; gap: number }): Course {
  const g = o.gap / TAU, soft = 0.24;
  return (s) => {
    const q = 1 - s / o.rise;
    if (q >= 0) return [0, 90 * smoothstep(0, 0.42, q) * (1 - smoothstep(0.7, 1, q))];
    const c = s - o.rise, l = c < soft ? (c * c) / (2 * soft) : c - soft / 2;
    return [-(Math.sqrt(o.wide * o.wide + 2 * g * l) - o.wide) / g / DEG, 0];
  };
}
/** How near a body modelled so comes to itself where it should not (units; under 0 it grows together there). */
function clearance(rest: Course, long: number, girth: (f: number) => number): number {
  const n = 120, ds = long / n, p: [number, number, number, number][] = [];
  let x = 0, z = 0, y = 0;
  for (let i = 0; i <= n; i++) { p.push([x, y, z, girth(i / n)]); const [yaw, pitch] = rest((i + 0.5) * ds), c = Math.cos(pitch * DEG) * ds; x -= Math.sin(yaw * DEG) * c; z -= Math.cos(yaw * DEG) * c; y -= Math.sin(pitch * DEG) * ds; }
  let m = 9;
  for (let i = 0; i <= n; i++) for (let j = i + 1; j <= n; j++) { const a = p[i], b = p[j], r = a[3] + b[3]; if ((j - i) * ds > 2.8 * r + 0.08) m = Math.min(m, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - r); }
  return m;
}
/** A `statue` as narrow as this body allows without touching itself. */
export function ringed(long: number, rise: number, girth: (f: number) => number): Course {
  const T = Math.max(girth(0.2), girth(0.35), girth(0.5));
  for (let i = 0; ; i++) { const c = statue({ rise, wide: 2 * T + 0.07 + 0.012 * i, gap: 2.5 * T + 0.03 + 0.03 * i }); if (i > 14 || clearance(c, long, girth) > 0.03) return c; }
}
/** Straight ahead along the ground. */
export const straight: Course = () => [0, 0];

/** The back of a line carried on from one bone to the next with no twist, and turned upright where it lies level. */
function backs(d: Vector3[], from: number, most = 16): Vector3[] {
  const out: Vector3[] = new Array(d.length), q = new Quaternion(), t = new Vector3();
  const level = (dir: Vector3, u: Vector3, w: number): Vector3 => {
    t.copy(UP).addScaledVector(dir, -dir.y);
    const flat = t.length();
    if (flat < 0.05) return u;
    const a = about(dir, u, t.normalize()), k = flat * flat;
    return u.applyAxisAngle(dir, clamp(a * k * w, -most * DEG, most * DEG));
  };
  const start = new Vector3().copy(UP).addScaledVector(d[from], -d[from].y);
  out[from] = start.lengthSq() < 1e-4 ? new Vector3(0, 0, -1).addScaledVector(d[from], d[from].z).normalize() : start.normalize();
  for (const way of [1, -1]) for (let i = from + way; i >= 0 && i < d.length; i += way) out[i] = level(d[i], out[i - way].clone().applyQuaternion(q.setFromUnitVectors(d[i - way], d[i])).addScaledVector(d[i], 0).normalize(), 0.8);
  return out;
}
const _m = new Matrix4(), _x = new Vector3();
/** The turn of a thing that lies unturned along +Z with its back up, to one that goes `d` with its back at `u`. */
const frame = (d: Vector3, u: Vector3): Quaternion => { _x.crossVectors(u, d).normalize(); return new Quaternion().setFromRotationMatrix(_m.makeBasis(_x, new Vector3().crossVectors(d, _x), d)); };

const FINE = 256;
export class SerpentSkel extends Skel {
  long = 1;
  /** The bones of the spine from the end of the tail to the neck, the one in the middle (the root), and beside them those it swells by. */
  spine: string[] = [];
  mid = 0;
  ribs: (string | null)[] = [];
  /** Where the joints are, units behind the head's: `joint[i]` begins `spine[i]`, the last is the head's own. And how long the bones are. */
  joint: number[] = [];
  seg: number[] = [];
  chin = 0.06;
  style: SerpentStyle = SERPENT_STYLE;
  /** The turn of each bone as it is modelled, to be taken off. */
  turned: Quaternion[] = [];
  /** The middle line, closely; and the same as bare numbers (p, d, u, x of each). */
  fine: Place[] = [];
  flat = new Float64Array(0);
  /** How many scales lie before each place of it, by how they lie (`scaleAt`). */
  counts = new Map<number, Float64Array>();
  girth: [number, number, number][] = [];

  /** The middle line at `s`. */
  place(s: number): Place {
    const f = clamp(s / this.long, 0, 1) * FINE, i = Math.min(FINE - 1, Math.floor(f)), t = f - i, a = this.fine[i], b = this.fine[i + 1];
    const d = a.d.clone().lerp(b.d, t).normalize(), u = a.u.clone().lerp(b.u, t).addScaledVector(d, 0), x = new Vector3().crossVectors(u, d).normalize();
    return { p: a.p.clone().lerp(b.p, t), d, u: new Vector3().crossVectors(d, x), x };
  }
  /** Half its width there: [to the side, up, down]. */
  wide(s: number): [number, number, number] {
    const f = clamp(s / this.long, 0, 1) * FINE, i = Math.min(FINE - 1, Math.floor(f)), t = f - i, a = this.girth[i], b = this.girth[i + 1];
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  }
  /** Half as thick as it is there, all round. */
  thick(s: number): number {
    const w = this.wide(s);
    return (2 * w[0] + w[1] + w[2]) / 4;
  }
  /** A place on the skin and the way out there: `s` behind the head's joint, `round` degrees from the back down its left, `out` from the skin. */
  on(s: number, round: number, out = 0): RingPoint {
    const c = this.place(s), w = this.wide(s), a = round * DEG, si = Math.sin(a), co = Math.cos(a), v = co >= 0 ? w[1] : w[2];
    const n = c.x.clone().multiplyScalar(si / w[0]).addScaledVector(c.u, co / v).normalize();
    return { p: c.p.clone().addScaledVector(c.x, si * w[0]).addScaledVector(c.u, co * v).addScaledVector(n, out), n };
  }
  /** Which bone of the spine `s` is on. */
  boneAt(s: number): number {
    for (let i = this.seg.length - 1; i > 0; i--) if (s <= this.joint[i]) return i;
    return 0;
  }
}

/** The skeleton of what lies on the ground its whole length. */
export function serpent(b: SerpentBuild): SerpentSkel {
  const s = new SerpentSkel(), n = b.joints ?? 26, long = b.long, rest = b.rest ?? ringed(long, 0.9, (f) => { const g = b.girth(f); return typeof g === 'number' ? g : Math.max(g[0], g[1]); }), ds = long / FINE;
  s.long = long;
  s.chin = b.chin ?? 0.06;
  s.style = { ...SERPENT_STYLE, ...b.style };
  for (let i = 0; i <= FINE; i++) { const g = b.girth(i / FINE); s.girth.push(typeof g === 'number' ? [g, g, g] : g.length === 2 ? [g[0], g[1], g[1]] : g); }
  // from the tail forward how high it is, then from the head back where it is
  const high = new Float64Array(FINE + 1), at: Vector3[] = [];
  for (let i = FINE - 1; i >= 0; i--) high[i] = high[i + 1] + Math.sin(rest((i + 0.5) * ds)[1] * DEG) * ds;
  const p = new Vector3();
  for (let i = 0; i <= FINE; i++) {
    at.push(new Vector3(p.x, s.girth[i][2] + high[i], p.z));
    if (i < FINE) { const [yaw, pitch] = rest((i + 0.5) * ds); p.addScaledVector(heading(yaw, 0), -Math.cos(pitch * DEG) * ds); }
  }
  let mass = 0, z = 0;
  at.forEach((q, i) => { const m = s.girth[i][0] * s.girth[i][1]; mass += m; z += m * q.z; });
  for (const q of at) q.z -= z / mass;
  const way = at.map((_, i) => at[Math.max(0, i - 1)].clone().sub(at[Math.min(FINE, i + 1)]).normalize());
  // (carried on from the tail: that is what lies on the ground)
  const up = backs([...way].reverse(), 0, 9).reverse();
  s.fine = at.map((q, i) => ({ p: q, d: way[i], u: up[i], x: new Vector3().crossVectors(up[i], way[i]).normalize() }));
  s.flat = Float64Array.from(s.fine.flatMap((q) => [q.p, q.d, q.u, q.x].flatMap((v) => [v.x, v.y, v.z])));
  // the joints: as far apart as each other, from the end of the tail to the head
  const J: Vector3[] = [];
  for (let i = 0; i <= n; i++) { s.joint.push(long * (1 - i / n)); J.push(s.place(s.joint[i]).p); }
  for (let i = 0; i < n; i++) s.seg.push(J[i].distanceTo(J[i + 1]));
  // the middle of its weight
  let w = 0;
  const own = s.joint.map((v) => s.thick(v) ** 2), all = own.reduce((a, v) => a + v, 0);
  if (b.root !== undefined) w = Math.floor((1 - b.root) * n);
  else while (w < n - 2 && own.slice(0, w + 1).reduce((a, v) => a + v, 0) < all / 2) w++;
  s.mid = clamp(w, 2, n - 3);
  const neck = Math.min(b.neck ?? 4, n - s.mid - 2), tail = Math.min(b.tail ?? 8, s.mid), v3 = (q: Vector3): V3 => [q.x, q.y, q.z], m = s.mid;
  s.spine = Array.from({ length: n }, (_, i) => (i === m ? 'Body' : i > m ? (i >= n - neck ? `Neck${i - (n - neck) + 1}` : `Fore${i - m}`) : i < tail ? `Tail${tail - i}` : `Aft${m - i}`));
  const root = J[m].clone().lerp(J[m + 1], 0.5);
  s.bone('Body', null, [root.x, 0, root.z]);
  for (let i = m + 1; i < n; i++) s.bone(s.spine[i], s.spine[i - 1], v3(J[i]));
  s.bone('Head', s.spine[n - 1], v3(J[n]));
  for (let i = m - 1; i >= 0; i--) s.bone(s.spine[i], s.spine[i + 1], v3(J[i + 1]));
  s.ribs = s.spine.map(() => null);
  if (b.ribs) for (let i = n - 1, k = 1; i >= 0; i--) { const f = (s.joint[i] + s.joint[i + 1]) / 2 / long; if (f >= b.ribs[0] && f <= b.ribs[1]) s.bone((s.ribs[i] = `Rib${k++}`), s.spine[i], v3(J[i].clone().lerp(J[i + 1], 0.5))); }
  const h = J[n], on = (q: V3): V3 => [q[0], h.y + q[1], h.z + q[2]];
  if (b.jaw) s.bone('Jaw', 'Head', on(b.jaw));
  if (b.eye) s.pair('Eye', 'Head', on(b.eye)).pair('Lid', 'Head', on(b.eye));
  const d = s.seg.map((_, i) => J[i + 1].clone().sub(J[i]).normalize()), u = d.map((q, i) => { const f = s.place((s.joint[i] + s.joint[i + 1]) / 2).u.clone(); return f.addScaledVector(q, -f.dot(q)).normalize(); });
  s.turned = d.map((q, i) => frame(q, u[i]).invert());
  s.roles = { front: s.spine.slice(m + 1, n - neck), back: s.spine.slice(tail, m).reverse(), neck: s.spine.slice(n - neck), head: 'Head', jaw: b.jaw ? 'Jaw' : undefined, tail: s.spine.slice(0, tail).reverse(), ears: [], eye: b.eye ? 'Eye' : undefined, lid: b.eye ? 'Lid' : undefined, wing: [] };
  return s;
}

// ---- how it lies -------------------------------------------------------------------------------------------------------------------------------
/** A way over the ground that repeats itself, by how far along it (units): made of the way it goes at each place of one round (`q` 0 to 1). */
export class Track {
  /** How far one round takes it ahead, when it is one unit along. */
  ahead: number;
  private x = new Float64Array(FINE + 1);
  private z = new Float64Array(FINE + 1);
  constructor(way: (q: number) => number, public round: number) {
    for (let i = 0; i < FINE; i++) { const a = way((i + 0.5) / FINE) * DEG; this.x[i + 1] = this.x[i] + Math.sin(a) / FINE; this.z[i + 1] = this.z[i] + Math.cos(a) / FINE; }
    this.ahead = this.z[FINE];
  }
  at(s: number): [number, number] {
    const q = s / this.round, r = Math.floor(q), f = (q - r) * FINE, i = Math.min(FINE - 1, Math.floor(f)), t = f - i;
    return [(this.x[i] + (this.x[i + 1] - this.x[i]) * t + r * this.x[FINE]) * this.round, (this.z[i] + (this.z[i + 1] - this.z[i]) * t + r * this.z[FINE]) * this.round];
  }
}
const TRACKS = new Map<number, Track>();
/** The way of a thing that winds as it goes: it swings `swing` degrees to either side. */
const winding = (swing: number): Track => { let t = TRACKS.get(swing); if (!t) TRACKS.set(swing, (t = new Track((q) => swing * Math.sin(TAU * q), 1))); return t; };

export interface Turned {
  left?: number;
  up?: number;
  tilt?: number;
}
/** One moment of how it lies: see at the top. `s` is always units behind the head's joint. */
export class Line {
  n: number;
  /** For each bone of the spine, tail first: which way it goes (degrees, over 0 to the left of +Z), how steeply up, rolled about itself, and how much fatter it is. */
  yaw: Float64Array;
  pitch: Float64Array;
  roll: Float64Array;
  fat: Float64Array;
  over: 1 | -1 = 1;
  /** All of it so far over the ground; `float`: there is no ground, and nothing lies on anything. */
  y = 0;
  float = false;
  /** Where the head looks, in the world (degrees); what is not said it has from the neck. And turned from there. */
  face: Turned = {};
  nod = { left: 0, up: 0, tilt: 0 };
  /** The tongue out (0 to 1) and flicked up (degrees); the hood spread, the fangs out, the rattle: 0 to 1, for `show`. */
  tongue = 0;
  lick = 0;
  hood = 0;
  fangs = 0;
  rattle = 0;
  /** Whatever else a clip has to say to its `show`, by names of its own. */
  more: Record<string, number> = {};
  /** Seconds, and how far through the clip, for `show`. */
  t = 0;
  u = 0;
  private pin: { j: number; x: number; z: number };
  private course: { at: (s: number) => V3; up?: (s: number) => V3; from: number } | null = null;
  constructor(public skel: SerpentSkel) {
    this.n = skel.spine.length;
    const a = () => new Float64Array(this.n);
    (this.yaw = a()), (this.pitch = a()), (this.roll = a()), (this.fat = a());
    this.pin = { j: skel.mid, x: 0, z: 0 };
  }
  get long(): number {
    return this.skel.long;
  }
  get style(): SerpentStyle {
    return this.skel.style;
  }
  /** Goes through its bones: `s` the middle of each. */
  each(fn: (s: number, i: number) => void): this {
    const j = this.skel.joint;
    for (let i = 0; i < this.n; i++) fn((j[i] + j[i + 1]) / 2, i);
    return this;
  }
  /** Bent by so many degrees at every place. */
  bend(fn: (s: number) => number): this {
    return this.each((s, i) => (this.yaw[i] += fn(s)));
  }
  lift(fn: (s: number) => number): this {
    return this.each((s, i) => (this.pitch[i] += fn(s)));
  }
  twist(fn: (s: number) => number): this {
    return this.each((s, i) => (this.roll[i] += fn(s)));
  }
  /** A wave of bends along it: `swing` degrees to either side, one every `long` units, `at` in rounds (it runs to the tail as that grows); less of it where `much` says. */
  wave(o: { swing: number; long: number; at?: number; much?: (s: number) => number }): this {
    return this.bend((s) => o.swing * (o.much?.(s) ?? 1) * Math.sin(TAU * (s / o.long - (o.at ?? 0))));
  }
  /** Made fatter round `s` over `wide` units: a breath, a mouthful. */
  swell(s0: number, much: number, wide: number): this {
    return this.each((s, i) => (this.fat[i] += much * Math.exp(-(((s - s0) / wide) ** 2))));
  }
  /** Drawn straight ahead at the head's end: none of what is there is left at the head, all of it `long` units behind it. */
  steady(long: number, k = 1, to = 0): this {
    return this.each((s, i) => (this.yaw[i] = lerp(this.yaw[i], to, k * (1 - smoothstep(0, long, s)))));
  }
  /**
   * The fore part raised, `k` of the way: `long` units of it stand up (`SerpentStyle.rear`), straight up and forward
   * again under the head, facing `way`. `bow` folds what is raised from side to side as a neck drawn back to strike is.
   */
  rear(k: number, o: { long?: number; way?: number; lean?: number; bow?: number; bows?: number; top?: number; high?: number } = {}): this {
    const L = o.long ?? this.style.rear, lean = o.lean ?? this.style.lean, way = o.way ?? 0, top = o.top ?? 0.72, high = o.high ?? 90;
    return this.each((s, i) => {
      const q = 1 - s / L;
      if (q <= 0) return;
      const on = smoothstep(0, 0.46, q), over = smoothstep(top, 1.02, q);
      this.pitch[i] += k * (high * on + lean * smoothstep(0.3, 0.6, q)) * (1 - over);
      this.yaw[i] = lerp(this.yaw[i], way + (o.bow ?? 0) * Math.sin(TAU * (o.bows ?? 1) * q) * on * (1 - over * 0.8), k * smoothstep(0, 0.35, q));
    });
  }
  /**
   * The way of a coil: from the tail at the bottom round to its left, narrower to the top, where the last `neck` units come out of it straight ahead.
   * `r` says how wide it is at every place instead (half widths of the body, by `f` 0 the head's end to 1). It is what `yaw` becomes: use it with `to`.
   */
  coil(o: { neck?: number; in?: number; out?: number; way?: 1 | -1; ahead?: number; r?: (f: number) => number } = {}): this {
    const { skel } = this, neck = o.neck ?? 0.4, [a, b] = this.style.coil, way = o.way ?? 1, r = (s: number) => Math.max(skel.thick(this.long * 0.45) * 0.85, skel.thick(s)) * (o.r?.(s / this.long) ?? lerp(o.in ?? a, o.out ?? b, smoothstep(neck, this.long * 0.9, s)));
    let turn = 0;
    for (let i = this.n - 1; i >= 0; i--) {
      const s = (skel.joint[i] + skel.joint[i + 1]) / 2, k = skel.seg[i] / r(s) / DEG;
      this.yaw[i] = (o.ahead ?? 0) - way * (turn + (s > neck ? k / 2 : 0));
      if (s > neck) turn += k * smoothstep(neck, neck + 0.15, s);
    }
    return this;
  }
  /** On the way to another shape: `draw` draws it on an empty line, and this one becomes it, `k` of the way (at each place of it, if that is a function). */
  to(k: number | ((s: number) => number), draw: (l: Line) => void): this {
    if (k === 0) return this;
    const b = new Line(this.skel);
    draw(b);
    this.over = b.over;
    return this.each((s, i) => { const v = typeof k === 'number' ? k : k(s); for (const f of ['yaw', 'pitch', 'roll', 'fat'] as const) this[f][i] = lerp(this[f][i], b[f][i], v); });
  }
  private plan(flat?: Float64Array): { x: Float64Array; z: Float64Array } {
    const n = this.n, x = new Float64Array(n + 1), z = new Float64Array(n + 1), { j } = this.pin, { seg } = this.skel;
    x[j] = this.pin.x;
    z[j] = this.pin.z;
    const step = (i: number) => seg[i] * (flat ? flat[i] : Math.cos(this.pitch[i] * DEG));
    for (let i = j; i < n; i++) { const a = this.yaw[i] * DEG, l = step(i); x[i + 1] = x[i] + Math.sin(a) * l; z[i + 1] = z[i] + Math.cos(a) * l; }
    for (let i = j - 1; i >= 0; i--) { const a = this.yaw[i] * DEG, l = step(i); x[i] = x[i + 1] - Math.sin(a) * l; z[i] = z[i + 1] - Math.cos(a) * l; }
    return { x, z };
  }
  /** Its weight over a place of the ground, `k` of the way from where it is. */
  centre(x = 0, z = 0, k = 1): this {
    const p = this.plan(), { skel } = this;
    let m = 0, cx = 0, cz = 0;
    for (let j = 0; j <= this.n; j++) { const w = skel.thick(skel.joint[j]) ** 2; m += w; cx += w * p.x[j]; cz += w * p.z[j]; }
    this.pin.x += (x - cx / m) * k;
    this.pin.z += (z - cz / m) * k;
    return this;
  }
  /** From here on the place `s` stays where it is now, whatever is bent before and behind it. */
  hold(s: number): this {
    const p = this.plan(), j = clamp(Math.round((1 - s / this.long) * this.n), 0, this.n);
    this.pin = { j, x: p.x[j], z: p.z[j] };
    return this;
  }
  /** All of it turned to its left about the origin; moved over the ground. */
  turn(deg: number): this {
    const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG), { x, z } = this.pin;
    this.pin.x = x * c + z * s;
    this.pin.z = z * c - x * s;
    return this.bend(() => deg);
  }
  move(x: number, z: number): this {
    this.pin.x += x;
    this.pin.z += z;
    return this;
  }
  /** The other way about: what goes to its left goes to its right. */
  mirror(): this {
    this.pin.x = -this.pin.x;
    return this.each((_s, i) => { this.yaw[i] *= -1; this.roll[i] *= -1; });
  }
  /** Where a joint is over the ground: the one nearest to `s`. */
  spot(s: number): [number, number] {
    const p = this.plan(), j = clamp(Math.round((1 - s / this.long) * this.n), 0, this.n);
    return [p.x[j], p.z[j]];
  }
  /** Laid on a track, the middle of it `s` units along: each joint on it, as far from the last as its bone is long. */
  follow(t: { at(s: number): [number, number] }, s: number): this {
    const { seg, mid } = this.skel, walk = (from: number, way: 1 | -1) => {
      let q = s, [x, z] = t.at(s);
      for (let i = from; i >= 0 && i < this.n; i += way) {
        let e = q + way * seg[i], X = 0, Z = 0;
        for (let k = 0; k < 6; k++) { [X, Z] = t.at(e); e += way * (seg[i] - Math.hypot(X - x, Z - z)); }
        [X, Z] = t.at(e);
        this.yaw[i] = Math.atan2(way * (X - x), way * (Z - z)) / DEG;
        q = e;
        x = X;
        z = Z;
      }
    };
    const [x, z] = t.at(s);
    walk(mid, 1);
    walk(mid - 1, -1);
    this.pin = { j: mid, x, z };
    return this;
  }
  /** Laid on a curve in space, and nothing said of the ground: `at(s)` a place of it, `up` which way its back is there. The place `from` lies right on it, the rest as its bones reach. */
  along(at: (s: number) => V3, up?: (s: number) => V3, from = this.long * 0.5): this {
    this.course = { at, up, from };
    return this;
  }

  /** How high each joint is: on the ground, over what it crosses, and up from there where it rises. */
  private heights(x: Float64Array, z: Float64Array): Float64Array {
    const { skel, n } = this, Y = new Float64Array(n + 1), low = (s: number) => lerp(skel.chin, skel.wide(s)[2], smoothstep(0, 0.12, s));
    if (this.float) {
      const j0 = this.pin.j;
      for (let j = j0; j < n; j++) Y[j + 1] = Y[j] + skel.seg[j] * Math.sin(this.pitch[j] * DEG);
      for (let j = j0; j > 0; j--) Y[j - 1] = Y[j] - skel.seg[j - 1] * Math.sin(this.pitch[j - 1] * DEG);
      return Y.map((v) => v + this.y);
    }
    // (twice as many places as joints, or a body goes through another between two of them)
    const N = 2 * n + 1, px = new Float64Array(N), pz = new Float64Array(N), r = new Float64Array(N), a = new Float64Array(N), H = new Float64Array(N), floor = new Float64Array(N);
    for (let q = 0; q < N; q++) {
      const i = q >> 1, h = q & 1;
      px[q] = h ? (x[i] + x[i + 1]) / 2 : x[i];
      pz[q] = h ? (z[i] + z[i + 1]) / 2 : z[i];
      a[q] = h ? (skel.joint[i] + skel.joint[i + 1]) / 2 : skel.joint[i];
      r[q] = skel.thick(a[q]);
      H[q] = floor[q] = low(a[q]);
    }
    const slope = 0.62, one = skel.long / n / 2, o = (k: number) => (this.over > 0 ? k : N - 1 - k);
    let crossed = false;
    for (let k = 0; k < N; k++) {
      const q = o(k);
      let h = H[q];
      for (let e = 0; e < k; e++) {
        const w = o(e), R = (r[q] + r[w]) * 0.95, dx = px[q] - px[w], dz = pz[q] - pz[w];
        if (dx > R || dx < -R || dz > R || dz < -R || Math.abs(a[q] - a[w]) < 2.4 * (r[q] + r[w])) continue;
        const d2 = dx * dx + dz * dz;
        if (d2 < R * R) (h = Math.max(h, H[w] + Math.sqrt(R * R - d2))), (crossed = true);
      }
      if (k) h = Math.max(h, H[o(k - 1)] - slope * one);
      H[q] = h;
      for (let e = k - 1; e >= 0; e--) { const need = H[o(e + 1)] - slope * one; if (H[o(e)] >= need) break; H[o(e)] = need; }
    }
    if (crossed) for (let pass = 0; pass < 3; pass++) { let was = H[0]; for (let q = 1; q < N - 1; q++) { const v = H[q]; H[q] = Math.max(floor[q], (was + 2 * v + H[q + 1]) / 4); was = v; } }
    for (let j = 0; j <= n; j++) Y[j] = H[2 * j];
    let up = false;
    for (let j = 0; j < n; j++) {
      if (!(this.pitch[j] > 0.01) && !up) continue;
      const y = Y[j] + skel.seg[j] * Math.sin(this.pitch[j] * DEG);
      up = y > H[2 * j + 2] + 1e-5;
      if (up) Y[j + 1] = y;
    }
    up = false;
    for (let j = Math.max(this.pin.j, Math.round(n * 0.6)); j > 0; j--) {
      if (!(this.pitch[j - 1] < -0.01) && !up) continue;
      const y = Y[j] - skel.seg[j - 1] * Math.sin(this.pitch[j - 1] * DEG);
      up = y > H[2 * j - 2] + 1e-5;
      if (up) Y[j - 1] = Math.max(Y[j - 1], y);
    }
    return Y.map((v) => v + this.y);
  }
  /** The joints as they come to lie, tail first. */
  joints(): Vector3[] {
    const { skel, n } = this;
    if (this.course) {
      const { at, from } = this.course, j0 = clamp(Math.round((1 - from / skel.long) * n), 0, n), out: Vector3[] = new Array(n + 1);
      out[j0] = new Vector3(...at(skel.joint[j0]));
      for (const way of [1, -1]) {
        let s = skel.joint[j0];
        for (let j = j0; way > 0 ? j < n : j > 0; j += way) {
          const l = skel.seg[way > 0 ? j : j - 1], q = new Vector3();
          let e = s - way * l;
          for (let k = 0; k < 7; k++) { q.set(...at(e)); e -= way * (l - q.distanceTo(out[j])); }
          q.set(...at(e)).sub(out[j]).setLength(l).add(out[j]);
          out[j + way] = q;
          s = e;
        }
      }
      for (const q of out) (q.x += this.pin.x), (q.y += this.y), (q.z += this.pin.z);
      return out;
    }
    const flat = new Float64Array(n);
    for (let i = 0; i < n; i++) flat[i] = Math.cos(this.pitch[i] * DEG);
    let P = this.plan(flat), Y = this.heights(P.x, P.z);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) { const e = clamp((Y[i + 1] - Y[i]) / skel.seg[i], -0.995, 0.995); flat[i] = Math.sqrt(1 - e * e); }
      P = this.plan(flat);
      if (!pass) Y = this.heights(P.x, P.z);
    }
    return Array.from({ length: n + 1 }, (_, j) => new Vector3(P.x[j], Y[j], P.z[j]));
  }

  /** Made into the turns of the bones. What the pose has turned them already is added to it. */
  set(p: APose): void {
    const { skel, n } = this, m = skel.mid, J = this.joints(), d = skel.seg.map((_, i) => J[i + 1].clone().sub(J[i]).normalize());
    const own = this.course?.up, u = own ? d.map((q, i) => { const v = new Vector3(...own((skel.joint[i] + skel.joint[i + 1]) / 2)); return v.addScaledVector(q, -v.dot(q)).normalize(); }) : backs(d, m);
    // the head, and the neck turned after it so far as it is turned about itself
    const last = d[n - 1], f = this.face, left = (f.left ?? Math.atan2(last.x, last.z) / DEG) + this.nod.left, up = (f.up ?? clamp(Math.asin(last.y) / DEG, -70, 70) * 0.35) + this.nod.up, tilt = (f.tilt ?? 0) + this.nod.tilt;
    const head = new Quaternion().setFromAxisAngle(UP, left * DEG).multiply(new Quaternion().setFromAxisAngle(_x.set(1, 0, 0), -up * DEG)).multiply(new Quaternion().setFromAxisAngle(_x.set(0, 0, 1), -tilt * DEG));
    const crown = new Vector3(0, 1, 0).applyQuaternion(head);
    crown.addScaledVector(last, -crown.dot(last));
    if (crown.lengthSq() > 0.12) { const a = about(last, u[n - 1], crown.normalize()), k = Math.min(9, n - m - 1); for (let i = 0; i < k; i++) u[n - 1 - i].applyAxisAngle(d[n - 1 - i], a * smoothstep(0, 1, 1 - (i + 0.5) / k)); }
    const Q = d.map((q, i) => { if (this.roll[i]) u[i].applyAxisAngle(q, this.roll[i] * DEG); return frame(q, u[i]).multiply(skel.turned[i]); });
    const put = (bone: string, q: Quaternion) => p.turns.set(bone, p.turns.has(bone) ? q.multiply(p.turns.get(bone)!) : q);
    const root = skel.at[0], first = skel.at[skel.index[skel.spine[m + 1]]], at = first.clone().sub(root).applyQuaternion(Q[m]).negate().add(J[m + 1]);
    p.x += at.x - root.x;
    p.y += at.y - root.y;
    p.z += at.z - root.z;
    put('Body', Q[m]);
    for (let i = m + 1; i < n; i++) put(skel.spine[i], Q[i - 1].clone().invert().multiply(Q[i]));
    for (let i = m - 1; i >= 0; i--) put(skel.spine[i], Q[i + 1].clone().invert().multiply(Q[i]));
    put('Head', Q[n - 1].clone().invert().multiply(head));
    for (let i = 0; i < n; i++) { const r = skel.ribs[i], v = 1 + this.fat[i]; if (r && Math.abs(v - 1) > 1e-4) grow(p, r, [v, v, v]); }
    if (skel.has('Tongue')) {
      const o = clamp(this.tongue, 0, 1.2);
      grow(p, 'Tongue', [lerp(0.7, 1, o), 1, Math.max(0.04, o)]);
      p.turn('Tongue', -this.lick * 0.35).turn('Tongue2', -this.lick * 0.65).both('Fork', -this.lick * 0.3, 6 * o);
    }
    this.style.show?.(p, this);
  }
}
/** A bone made bigger or smaller. */
export function grow(p: APose, bone: string, by: V3): void {
  if (!p.skel.has(bone)) return;
  const w = p.scales.get(bone);
  p.scales.set(bone, w ? [w[0] * by[0], w[1] * by[1], w[2] * by[2]] : by);
}

/** A curve for `along`, drawn from the place `s0`, which is at `p0`, to both ends: `way` says which way it goes there, towards the head. */
export function drawn(long: number, s0: number, p0: V3, way: (s: number) => V3): (s: number) => V3 {
  const n = 160, ds = long / n, i0 = Math.round(s0 / ds), P: V3[] = new Array(n + 1);
  P[i0] = p0;
  for (const w of [1, -1]) for (let i = i0; w > 0 ? i < n : i > 0; i += w) { const d = way((i + w / 2) * ds), l = (ds * w) / (Math.hypot(...d) || 1), q = P[i]; P[i + w] = [q[0] - d[0] * l, q[1] - d[1] * l, q[2] - d[2] * l]; }
  return (s) => { const f = s / ds, i = clamp(Math.floor(f), 0, n - 1), t = f - i, a = P[i], b = P[i + 1]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
}
/** The line of a pose at the start of a clip: straight ahead on the ground, the mouth shut. */
export function lying(p: APose, t = 0, u = 0): Line {
  p.through = true;
  p.jaw(0);
  const l = new Line(p.skel as SerpentSkel);
  l.t = t;
  l.u = u;
  return l;
}
/** Lying at ease in loose bends, its weight over the origin; `at` moves the bends along it (rounds), `much` is how far it is bent of what it usually is, `head` how far it carries its head of what it does. */
export function ease(l: Line, at = 0, much = 1, head = 1): Line {
  const e = l.style.ease;
  l.wave({ swing: e.swing * much, long: e.wave, at: at - e.at, much: (s) => smoothstep(-0.05, 0.42, s) * (1 - 0.25 * smoothstep(l.long * 0.75, l.long, s)) });
  return carry(l.centre(), l.style.carry * head);
}
/** The head carried a little over the ground. */
export function carry(l: Line, high = l.style.carry, long = 0.42): Line {
  const a = clamp((high / long) * 2.6, 0, 1.1) / DEG;
  return l.lift((s) => a * smoothstep(long, long * 0.7, s) * (1 - smoothstep(long * 0.55, 0, s) * 1.25));
}
/** On its way, `u` of one wave of its track: `stride` is how far that takes it, `swing` how far it winds. Its head goes steadily ahead. */
export function glide(l: Line, swing: number, stride: number, u: number, steady = 0.5): Line {
  const t = winding(swing), round = stride / t.ahead, own = new Track((q) => swing * Math.sin(TAU * q), round), at = u * round;
  l.follow(own, at);
  l.move(0, -u * stride);
  return l.steady(steady, 0.75);
}
/** All of it in a coil, `k` of the way: the head's end comes last, or first (`late` under 0). */
export function coiled(l: Line, k: number, o: Parameters<Line['coil']>[0] = {}, late = 0): Line {
  l.to(late ? (s) => smoothstep(0, 1, clamp(k * (1 + Math.abs(late)) - Math.abs(late) * (late > 0 ? 1 - s / l.long : s / l.long), 0, 1)) : k, (b) => b.coil(o));
  return l.centre();
}
/** The tongue out and in again, flicked up and down twice, at these seconds. */
export function flick(l: Line, t: number, ...at: number[]): Line {
  for (const a of at) {
    const k = hold(t, a, a + 0.1, a + 0.42, a + 0.55);
    if (k > 0) (l.tongue = Math.max(l.tongue, k)), (l.lick += 30 * k * wave((t - a) / 0.22));
  }
  return l;
}
/** Breath: the body behind the head a little wider and narrower, `at` in rounds. */
export const breathe = (l: Line, at: number, much = 1): Line => l.swell(l.long * 0.3, 0.03 * much * (1 + wave(at)), l.long * 0.16);
/** A mouthful on its way down: `k` 0 in the throat, 1 where it has gone. */
export const gulp = (l: Line, k: number, much = 0.5, to = l.long * 0.45): Line => (k <= 0 || k >= 1 ? l : l.swell(lerp(0.02, to, k), much * smoothstep(0, 0.12, k) * (1 - smoothstep(0.7, 1, k)), 0.13));

// ---- its flesh, its scales and what it wears ---------------------------------------------------------------------------------------------------
/** The body from the end of the tail to the root of the head, on the bones it swells by where it has them. `to` ends it before the head (units behind its joint), `drop` lays it so far under the middle line (the edge of a foot). */
export function trunk(k: Kit, o: { part?: string; per?: number; to?: number; from?: number; wide?: (s: number, w: [number, number, number]) => [number, number, number]; drop?: (s: number, w: [number, number, number]) => number; k?: number } = {}): void {
  const s = k.skel as SerpentSkel, n = s.seg.length, per = o.per ?? 4, bone = (i: number) => s.ribs[i] ?? s.spine[i], to = o.to ?? 0, from = o.from ?? s.long;
  const piece = (a: number, b: number) => {
    // bones a to b, away from the middle, with half of the ones before and after them, whose skin it shares there
    const way = b >= a ? 1 : -1, near = way > 0 ? s.joint[a] : s.joint[a + 1], far = way > 0 ? s.joint[b + 1] : s.joint[b], half = (s.long / n) * 0.5, first = clamp(near + way * half, to, from), end = clamp(far - way * half, to, from);
    const list: number[] = [];
    for (let i = a - 2 * way; way > 0 ? i <= b + 2 * way : i >= b + 2 * way; i += way) if (i >= 0 && i < n) list.push(i);
    // (few keys, but two close together at each end, or it leaves its line there: the next piece goes on from it)
    const run = Math.abs(end - first), nk = Math.max(1, Math.round(run / half / 4)), at = [0, Math.min(0.12, half * 0.5 / run), ...Array.from({ length: nk - 1 }, (_, i) => (i + 1) / nk), 1 - Math.min(0.12, half * 0.5 / run), 1].map((v) => lerp(first, end, v));
    const keys: TubeKey[] = at.map((v) => { const w = s.wide(v), at = s.place(v), q = o.drop ? at.p.addScaledVector(at.u, -o.drop(v, w)) : at.p; return { p: [q.x, q.y, q.z], r: o.wide ? o.wide(v, w) : w }; });
    k.flesh.tube({ part: o.part ?? 'trunk', bones: list.map(bone), keys, k: o.k ?? 0.001, side: s.place((first + end) / 2).x.toArray() as V3 });
    // (where one bone gives way to the next: at the joint between them, whichever bone swells there)
    const f = k.flesh.forms[k.flesh.forms.length - 1];
    f.cuts = Float64Array.from(list.slice(1).flatMap((i) => [Math.abs((way > 0 ? s.joint[i] : s.joint[i + 1]) - first), half * 2]));
  };
  for (let a = s.mid; a < n; a += per) { const b = Math.min(n - 1, a + per - 1); if (s.joint[a] > to) piece(a, b); }
  for (let a = s.mid - 1; a >= 0; a -= per) { const b = Math.max(0, a - per + 1); if (s.joint[a + 1] < from) piece(a, b); }
}
export interface Where {
  /** Units behind the head's joint, degrees from the middle of the back down its left, and how far from the middle line. */
  s: number;
  round: number;
  far: number;
  /** The same across it: how far to its left, and how far to its back. */
  a: number;
  b: number;
}
/** Where a point of the skin is along the body and round it. (Asked for every point of the skin and of its texture: no objects and no closures in here.) */
export function where(p: { x: number; y: number; z: number }, k: SerpentSkel, out: Where = { s: 0, round: 0, far: 0, a: 0, b: 0 }): Where {
  const F = k.flat, { x, y, z } = p;
  let best = Infinity, i = 0;
  for (let j = 0, o = 0; j <= FINE; j += 4, o += 48) { const u = F[o] - x, v = F[o + 1] - y, w = F[o + 2] - z, d = u * u + v * v + w * w; if (d < best) (best = d), (i = j); }
  for (let j = i > 3 ? i - 3 : 0, e = i < FINE - 3 ? i + 3 : FINE, o = j * 12; j <= e; j++, o += 12) { const u = F[o] - x, v = F[o + 1] - y, w = F[o + 2] - z, d = u * u + v * v + w * w; if (d < best) (best = d), (i = j); }
  const o = i * 12, dx = x - F[o], dy = y - F[o + 1], dz = z - F[o + 2], on = dx * F[o + 3] + dy * F[o + 4] + dz * F[o + 5], a = dx * F[o + 9] + dy * F[o + 10] + dz * F[o + 11], b = dx * F[o + 6] + dy * F[o + 7] + dz * F[o + 8];
  // (between two of its places: by how far along the bend this is, not how far along the middle)
  const m = (on > 0 ? Math.max(0, i - 1) : Math.min(FINE, i + 1)) * 12, on2 = (x - F[m]) * F[m + 3] + (y - F[m + 1]) * F[m + 4] + (z - F[m + 2]) * F[m + 5], t = on === on2 ? 0 : clamp(on / (on - on2), 0, 1);
  out.s = ((i + (on > 0 ? -t : t)) * k.long) / FINE;
  out.round = Math.atan2(a, b) / DEG;
  out.far = Math.sqrt(a * a + b * b);
  out.a = a;
  out.b = b;
  return out;
}
export const skelOf = (k: Kit): SerpentSkel => k.skel as SerpentSkel;

export interface Scale {
  /** The middle of the scale this place is on, and a number of its own (0 to 1). */
  s: number;
  round: number;
  id: number;
  /** How near its edge this is, 0 at it and 1 in the middle; `tail`: whether that is the edge towards the tail, which lies on the next one. */
  edge: number;
  tail: boolean;
  /** Broad ones across the belly. */
  belly: boolean;
  /** The keel along its middle: 0 on it. */
  keel: number;
}
const _scale: Scale = { s: 0, round: 0, id: 0, edge: 0, tail: false, belly: false, keel: 0 };
/**
 * Which scale a place of the body is on. They lie in rows that cross, `rows` of them from one edge of the belly over
 * the back to the other, `long` times as long as wide; under `belly` degrees from the back lie broad plates. The
 * result is overwritten by the next call.
 */
export function scaleAt(k: SerpentSkel, w: Where, o: { rows: number; long?: number; belly?: number; plate?: number }): Scale {
  const belly = o.belly ?? 122, long = o.long ?? 1.25, plate = o.plate ?? 0.62, W = (belly * 2) / o.rows, t = k.counts.get(o.rows * 1000 + long) ?? count(k, o.rows * 1000 + long, W * DEG * long);
  const f = clamp(w.s / k.long, 0, 1) * FINE, i = Math.min(FINE - 1, Math.floor(f)), n = t[i] + (t[i + 1] - t[i]) * (f - i), e = _scale;
  if (Math.abs(w.round) > belly) {
    const v = n * plate, c = Math.floor(v), g = v - c;
    e.s = back(t, i, (c + 0.5) / plate) * k.long;
    e.round = 180;
    e.id = frac(Math.sin(c * 12.9898) * 43758.5453);
    e.edge = Math.min(g, 1 - g) * 2;
    e.tail = g > 0.5;
    e.belly = true;
    e.keel = 1;
    return e;
  }
  const c = w.round / W + 0.5, a = n + c, b = n - c, ia = Math.floor(a), ib = Math.floor(b), fa = a - ia, fb = b - ib;
  e.s = back(t, i, (ia + ib + 1) / 2) * k.long;
  e.round = ((ia - ib) / 2 - 0.5) * W;
  e.id = frac(Math.sin(ia * 12.9898 + ib * 78.233) * 43758.5453);
  const near = Math.min(fa, fb), far = Math.min(1 - fa, 1 - fb);
  e.edge = Math.min(near, far) * 2;
  e.tail = far < near;
  e.belly = false;
  e.keel = Math.abs(fa - fb);
  return e;
}
/** How many scales there are to every place of the middle line: they grow with the body. */
function count(k: SerpentSkel, key: number, wide: number): Float64Array {
  const t = new Float64Array(FINE + 1);
  for (let i = 0; i < FINE; i++) t[i + 1] = t[i] + k.long / FINE / (Math.max(0.006, k.thick(((i + 0.5) * k.long) / FINE)) * wide);
  k.counts.set(key, t);
  return t;
}
/** Where on the middle line (0 to 1) so many of them have been, near place `i`. */
function back(t: Float64Array, i: number, v: number): number {
  while (i > 0 && t[i] > v) i--;
  while (i < FINE - 1 && t[i + 1] < v) i++;
  return (i + (v - t[i]) / (t[i + 1] - t[i])) / FINE;
}
const frac = (v: number): number => v - Math.floor(v);
/** The scale a spot of paint is on, and where that is. */
export function scaleOf(p: Spot, k: SerpentSkel, o: Parameters<typeof scaleAt>[2]): { w: Where; e: Scale } {
  const w = where(p, k, _where);
  return { w, e: scaleAt(k, w, o) };
}
const _where: Where = { s: 0, round: 0, far: 0, a: 0, b: 0 };

/** The skin round it at `s`: `n` points from the middle of the back round by its left, `off` out from it. */
export function hoop(k: Kit, s: number, n = 24, off = 0): RingPoint[] {
  const q = skelOf(k).place(s);
  return k.ring(q.p, q.d, n, off);
}
/** A band round the body at `s`; `k.strap` with the way the body goes. */
export function band(k: Kit, channel: string, s: number, o: Omit<Parameters<Kit['strap']>[3], 'skin'>): RingPoint[] {
  const q = skelOf(k).place(s);
  return k.strap(channel, q.p, q.d, { skin: k.skinAt, ...o });
}
/**
 * Cloth round the body from `a` to `b` (units behind the head), its edges turned in to the skin. `off` is how far its outside
 * lies over the skin, by how far along it (`f` 0 to 1) and which way round (degrees). Returns the points of its outside: [along][round].
 */
export function sleeve(k: Kit, channel: string, a: number, b: number, off: number | ((f: number, round: number) => number), o: { rows?: number; cols?: number } = {}): RingPoint[][] {
  const S = skelOf(k), R = o.rows ?? Math.max(4, k.n(Math.round((b - a) / 0.03))), n = k.n(o.cols ?? 22), at = (f: number, j: number, h = 1): RingPoint => { const r = (j / n) * 360; return S.on(lerp(a, b, f), r, h * (typeof off === 'number' ? off : off(f, r))); };
  const rows: [number, number][] = [[0, 0.1], [0, 0.75], ...Array.from({ length: R + 1 }, (_, i): [number, number] => [(i + 0.12 * (i === 0 ? 1 : i === R ? -1 : 0)) / R, 1]), [1, 0.75], [1, 0.1]], P = new Float32Array(rows.length * n * 3), H = new Float32Array(P.length), skins: Skin[] = [];
  const c = new Vector3();
  rows.forEach(([f, h], i) => { const mid = S.place(lerp(a, b, f)); for (let j = 0; j < n; j++) { const q = at(f, j, h), m = (i * n + j) * 3, e = i < 2 ? 1 : i > rows.length - 3 ? -1 : 0; P.set([q.p.x, q.p.y, q.p.z], m); c.copy(q.n).multiplyScalar(e ? 0.35 : 1).addScaledVector(mid.d, e); H.set([c.x, c.y, c.z], m); skins.push(k.skinAt(q.p.clone().addScaledVector(q.n, -h * 0.01))); } });
  addGrid(k.sink(channel), rows.length, n, P, (i, j) => skins[i * n + j], { closed: true, hint: H });
  return Array.from({ length: R + 1 }, (_, i) => Array.from({ length: n }, (_, j) => at(i / R, j)));
}
/** A flat strip laid along the skin through places of it (`s`, `round`), `half` wide to either side and `thick` high, `off` over the skin: the end of a scarf, a stripe, a strap. */
export function ribbon(k: Kit, channel: string, line: [s: number, round: number][], half: number, thick: number, off: number | ((s: number) => number) = 0.002): void {
  const S = skelOf(k), at = line.map(([s, r]) => S.on(s, r, typeof off === 'number' ? off : off(s))), n = line.length, prof: [number, number][] = [[-1, 0.1], [-1, 0.7], [-0.86, 1], [0, 1.08], [0.86, 1], [1, 0.7], [1, 0.1], [0, 0]], m = prof.length, P = new Float32Array((n + 2) * m * 3), H = new Float32Array(P.length), skins: Skin[] = [];
  for (let i = 0; i < n + 2; i++) {
    const j = clamp(i - 1, 0, n - 1), q = at[j], d = at[Math.min(n - 1, j + 1)].p.clone().sub(at[Math.max(0, j - 1)].p).normalize(), x = new Vector3().crossVectors(q.n, d).normalize(), end = i !== j + 1 ? 0.02 : 1, e = i === 0 ? -1 : i === n + 1 ? 1 : 0;
    prof.forEach(([a, h], c) => { const v = q.p.clone().addScaledVector(x, a * half * (end < 1 ? 0.96 : 1)).addScaledVector(q.n, thick * (end < 1 ? 0.5 : h)), o = (i * m + c) * 3; P.set([v.x, v.y, v.z], o); v.copy(x).multiplyScalar(Math.abs(a) > 0.95 ? a : a * 0.2).addScaledVector(q.n, c === m - 1 ? -1 : h > 0.8 ? 1 : 0.1).addScaledVector(d, 2 * e); H.set([v.x, v.y, v.z], o); skins.push(k.skinAt(q.p)); });
  }
  addGrid(k.sink(channel), n + 2, m, P, (i, j) => skins[i * m + j], { closed: true, hint: H });
}
/** A knitted scarf wound twice from `a` on, each winding `wide`, its ends along the back, the longer `long`. Channels `wool` and `stripe`. */
export function scarf(k: Kit, a: number, wide: number, long: number): void {
  const S = skelOf(k), w = S.thick(a + wide * 0.8), roll = (f: number, r: number) => 0.012 + w * 0.42 * Math.sin(Math.PI * clamp(f * 0.94 + 0.03, 0, 1)) ** 0.6 * (1 + 0.1 * Math.sin((r / 360) * TAU * 5 + f * 4));
  sleeve(k, 'wool', a + wide * 0.8, a + wide * 1.85, roll, { rows: 8 });
  sleeve(k, 'wool', a, a + wide * 1.05, (f, r) => roll(f, r) * 1.16, { rows: 8 });
  // one end longer than the other, each with two stripes and a fringe
  const s0 = a + wide * 1.4, half = w * 0.5;
  for (const [side, len] of [[1, long], [-1, long * 0.75]]) {
    const at = (s: number): [number, number] => [s, side * (24 + 10 * Math.sin((s - s0) * 9))], strip = (sink: string, from: number, to: number, off: number) => ribbon(k, sink, Array.from({ length: 15 }, (_, i) => at(lerp(from, to, i / 14))), half, 0.011, off), e = s0 + len, u = long / 0.4;
    strip('wool', s0, e, 0.013);
    strip('stripe', e - 0.13 * u, e - 0.09 * u, 0.0165);
    strip('stripe', e - 0.06 * u, e - 0.02 * u, 0.0165);
    const q = S.on(...at(e), 0.013), d = S.place(e).d, x = new Vector3().crossVectors(q.n, d).normalize();
    for (let i = 0; i < 5; i++) k.lock(q.p.clone().addScaledVector(x, (i - 2) * half * 0.42), d.clone().negate().addScaledVector(x, (i - 2) * 0.08), { len: 0.05 * u, wide: 0.0085, thick: 0.8, belly: 0.6, flat: x, skin: k.skinAt(q.p), sink: 'wool' });
  }
}
