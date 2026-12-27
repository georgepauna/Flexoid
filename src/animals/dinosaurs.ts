import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, sweep } from '../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../core/math';
import { ball, box } from '../core/prims';
import type { Flesh } from './flesh';
import { curve, Kit, v3 } from './kit';
import { cells, edge, noise } from './paint';
import type { RGB, Spot } from './paint';
import { APose, blinks, hold, keys, ramp, wave } from './pose';
import type { Skel, V3 } from './skel';
import { registerWear } from './types';
import type { AnimalClip, ClipContext, ClipFn, ClipKind, Traits } from './types';
import { backBetween, buckle } from './wear';

/**
 * What the dinosaurs on two legs and on four have in common: a hide of scales with patterns laid over it scale by scale,
 * skulls drawn from their outline, feet, rows of horn along a back, necks and trunks put where a clip wants them, an egg
 * to hatch out of, and tack that goes round a tail as well as a chest.
 */
export const D = Math.PI / 180;
export const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
export const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: ClipFn, more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
export const fr = (v: number): number => v - Math.floor(v);
/** A saw with even teeth: 1 at whole numbers and a half, 0 at whole numbers. */
export const tri = (v: number): number => 1 - Math.abs(fr(v) * 2 - 1);
export const mix3 = (a: V3, b: V3, v: number, y = 0, z = 0): V3 => [lerp(a[0], b[0], v), lerp(a[1], b[1], v) + y, lerp(a[2], b[2], v) + z];

// ---- where things are in a pose -----------------------------------------------------------------------------------------------------------------
const LEN = new WeakMap<Skel, number>();
/** The leg length the poses of a skeleton go by, as the solver has it. */
export const legOf = (s: Skel): number => { let l = LEN.get(s); if (!l) LEN.set(s, (l = s.legs.reduce((a, g) => a + s.at[s.index[g.bones[0]]].y - s.at[s.index[g.toe]].y, 0) / s.legs.length)); return l; };
/** Where a bone's joint is and how it lies, by what the pose has turned so far (what the solver does after it is not in it). */
export function bone(p: APose, name: string): { p: Vector3; q: Quaternion } {
  const s = p.skel, line: number[] = [], L = legOf(s);
  for (let i = s.index[name]; i >= 0; i = s.parent[i]) line.unshift(i);
  const q = new Quaternion().setFromAxisAngle(Y, p.left * D).multiply(new Quaternion().setFromAxisAngle(X, -p.up * D)).multiply(new Quaternion().setFromAxisAngle(Z, p.roll * D)), at = s.at[line[0]].clone().add(new Vector3(p.x * L, p.y * L, p.z * L)), t0 = p.turns.get(s.names[line[0]]);
  if (t0) q.multiply(t0);
  for (let k = 1; k < line.length; k++) {
    at.add(s.at[line[k]].clone().sub(s.at[line[k - 1]]).applyQuaternion(q));
    const t = p.turns.get(s.names[line[k]]);
    if (t) q.multiply(t);
  }
  return { p: at, q };
}
/** Where a point that rides on a bone is; `at` is where it is as the animal is modelled. */
export function point(p: APose, name: string, at: V3 | Vector3): Vector3 {
  const b = bone(p, name);
  return v3(at).sub(p.skel.at[p.skel.index[name]]).applyQuaternion(b.q).add(b.p);
}
/** The trunk turned nose up by so many degrees about a joint of its own, which stays where it is: a body on two legs rocks about its hips. */
export function tilt(p: APose, deg: number, about = 'LeftThigh'): void {
  if (!deg) return;
  const a = bone(p, about).p, L = legOf(p.skel);
  p.up += deg;
  const b = bone(p, about).p;
  p.y += (a.y - b.y) / L;
  p.z += (a.z - b.z) / L;
}
/** The tail let down on the ground, `k` of the way, joint after joint: `r` how thick it is there (0 its root, 1 its end), `under` how much lower the solver brings a lying body than the pose has it. */
export function drape(p: APose, k: number, under: number, r: (f: number) => number): void {
  if (k <= 0) return;
  const s = p.skel, n = s.roles.tail;
  n.forEach((b, i) => {
    if (i + 1 >= n.length) return;
    const a = bone(p, b).p, e = bone(p, n[i + 1]).p, len = a.distanceTo(e), to = Math.asin(clamp((r((i + 1) / n.length) + under - a.y) / len, -0.7, 0.7)), is = Math.asin(clamp((e.y - a.y) / len, -1, 1));
    p.turn(b, clamp((to - is) / D, -17, 12) * k);
  });
}
/** The same round to its left: a tail that swings one way sends the head the other. */
export function swivel(p: APose, deg: number, about = 'Hips'): void {
  if (!deg) return;
  const a = bone(p, about).p, L = legOf(p.skel);
  p.left += deg;
  const b = bone(p, about).p;
  p.x += (a.x - b.x) / L;
  p.z += (a.z - b.z) / L;
}
/** A foot brought to a place in the world, `k` of the way from where the pose has it. */
export function put(p: APose, id: string, at: Vector3, k = 1): void {
  const l = p.skel.legs.find((q) => q.id === id);
  if (!l) return;
  const r = p.skel.at[p.skel.index[l.toe]], L = legOf(p.skel), g = p.legs[id];
  g.ahead = lerp(g.ahead, (at.z - r.z) / L, k);
  g.up = lerp(g.up, (at.y - r.y) / L, k);
  g.out = lerp(g.out, ((at.x - r.x) * l.side) / L, k);
}
/** The body let down (or up) until the lowest of some points of it lies on the ground, `k` of the way: [bone, where it is as modelled]. */
export function settle(p: APose, k: number, pts: [string, V3][], over = 0): void {
  const low = Math.min(...pts.map(([b, at]) => point(p, b, at).y)), L = legOf(p.skel);
  p.y += ((over * L - low) / L) * k;
}
const REST = new WeakMap<Skel, { up: number[]; long: number[] }>();
/** How steeply each bone of the neck goes up as it is modelled, degrees, and how long it is. */
export function neckOf(s: Skel): { up: number[]; long: number[] } {
  let r = REST.get(s);
  if (!r) {
    const chain = [...s.roles.neck, 'Head'].map((n) => s.at[s.index[n]]), way = chain.slice(1).map((b, i) => b.clone().sub(chain[i]));
    REST.set(s, (r = { up: way.map((v) => Math.atan2(v.y, v.z) / D), long: way.map((v) => v.length()) }));
  }
  return r;
}
const facing = (up: number, left: number, tilted = 0): Quaternion => new Quaternion().setFromAxisAngle(Y, left * D).multiply(new Quaternion().setFromAxisAngle(X, -up * D)).multiply(new Quaternion().setFromAxisAngle(Z, -tilted * D));
/**
 * The neck laid along a line, `k` of the way from how it is: for every bone of it where it points in the world (degrees
 * up and to its left) by how far up the neck it is (0 to 1), and then how the head is turned from how it is modelled.
 * `own`: in the space of the trunk, for one that lies on its side.
 */
export function lay(p: APose, k: number, to: (f: number, i: number) => [number, number], head: { up?: number; left?: number; tilt?: number }, own = false): void {
  if (k <= 0) return;
  const neck = p.skel.roles.neck, rest = neckOf(p.skel).up, n = neck.length, was = own ? new Quaternion() : bone(p, p.skel.roles.front[p.skel.roles.front.length - 1]).q;
  const turn = (b: string, want: Quaternion) => { const q = p.turns.get(b) ?? new Quaternion(); p.turns.set(b, q.slerp(was.clone().invert().multiply(want), clamp(k, 0, 1))); was.copy(want); };
  neck.forEach((b, i) => { const [up, left] = to(n > 1 ? i / (n - 1) : 0, i); turn(b, facing(up - rest[i], left)); });
  turn(p.skel.roles.head, facing(head.up ?? 0, head.left ?? 0, head.tilt ?? 0));
}
/** The mouth of a skeleton as it is modelled, for `seek`; a species says it with its places. */
export const MOUTH = new WeakMap<Skel, Vector3>();
/**
 * The mouth brought to a height over the ground (leg lengths), `k` of the way: `way(v)` poses neck and trunk for `v` 0
 * (as it is) to 1 (as low as they go), and the first `v` that gets there is found.
 */
export function seek(p: APose, k: number, y: number, way: (v: number) => void): number {
  if (k <= 0) return 0;
  const s = p.skel, L = legOf(s), m = MOUTH.get(s) ?? s.at[s.index.Head], turns = new Map([...p.turns].map(([b, q]) => [b, q.clone()] as const)), was = [p.x, p.y, p.z, p.up, p.left, p.roll];
  const pose = (v: number): number => {
    p.turns = new Map([...turns].map(([b, q]) => [b, q.clone()] as const));
    [p.x, p.y, p.z, p.up, p.left, p.roll] = was;
    way(v);
    return point(p, 'Head', m).y / L;
  };
  let hit = 1;
  for (let i = 1, last = 0; i <= 10; i++) if (pose(i / 10) <= y) { let a = last, b = i / 10; for (let n = 0; n < 7; n++) { const c = (a + b) / 2; if (pose(c) > y) a = c; else b = c; } hit = (a + b) / 2; break; } else last = i / 10;
  pose(hit * clamp(k, 0, 1));
  return hit;
}
/** A slow wave up the neck, the head coming last: degrees up and to its left all together, `at` in rounds. */
export function sway(p: APose, up: number, left: number, at: number, turns = 0.35): void {
  const n = p.skel.roles.neck, m = n.length;
  n.forEach((b, i) => { const w = wave(at - (turns * i) / m); p.turn(b, (-up * w) / m * 1.4, (left * w) / m * 1.4); });
}
/** The tail thrown to a side by `turn(f)` degrees a bone, `f` 0 at its root and 1 at its end: what goes down it takes time. */
export const lash = (p: APose, turn: (f: number) => number, up: (f: number) => number = () => 0): void => { const n = p.skel.roles.tail, m = n.length; n.forEach((b, i) => p.turn(b, up(i / (m - 1)), -turn(i / (m - 1)))); };
/** Feet that roll off their toes: what a gait calls `tip` lifts the ball of the foot while the ends of the toes stay where they are. `toe` is how long the toes are, in the animal's own units. */
export function roll(p: APose, toe: number, which: 'hind' | 'all' = 'all'): void {
  const L = legOf(p.skel);
  for (const l of p.skel.legs) {
    const g = p.legs[l.id];
    if ((which === 'hind' && l.kind !== 'hind') || g.free >= 1 || g.lay > 0.5) continue;
    const a = g.tip * D;
    g.up += (Math.sin(Math.abs(a)) * toe * g.flat) / L;
    g.ahead += ((1 - Math.cos(a)) * toe * g.flat) / L;
  }
}
/** What goes up comes down no faster than it falls: the height of a leap, in leg lengths, that is `seconds` of its clip in the air. */
export const rise = (a: ClipContext, seconds: number): number => (9.81 * (seconds * clamp(Math.pow(a.leg / 0.5, 0.25), 0.55, 1.5)) / (a.manner.tempo ?? 1) * (seconds * clamp(Math.pow(a.leg / 0.5, 0.25), 0.55, 1.5)) / (a.manner.tempo ?? 1)) / (8 * a.leg);

// ---- the middle line, for paint and for what lies along it ---------------------------------------------------------------------------------------
export interface Along { s: number; round: number; far: number; over: number }
/** The line from the end of the tail (`s` under 0) over the root (0) to the head: where along it a place is, and how far round it (90 the back, 0 the side, -90 the belly). */
export class Line {
  private d: Float64Array;
  private n: number;
  from = 0;
  to = 0;
  /** Where along it the joints are. */
  at: Record<string, number> = {};
  private out: Along = { s: 0, round: 0, far: 0, over: 0 };
  constructor(s: Skel, down: (name: string) => number = () => 0) {
    const names = [...[...s.roles.tail].reverse(), ...[...s.roles.back].reverse(), s.names[0], ...s.roles.front, ...s.roles.neck, s.roles.head], pts = names.map((n) => { const [, y, z] = s.j(n); return [y - down(n), z]; });
    const first = pts[0], next = pts[1];
    pts.unshift([2 * first[0] - next[0], 2 * first[1] - next[1]]);
    names.unshift('end');
    const len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const root = len[names.indexOf(s.names[0])];
    this.n = pts.length - 1;
    this.d = new Float64Array(this.n * 6);
    for (let i = 0; i < this.n; i++) { const l = len[i + 1] - len[i] || 1e-6; this.d.set([pts[i][0], pts[i][1], (pts[i + 1][0] - pts[i][0]) / l, (pts[i + 1][1] - pts[i][1]) / l, l, len[i] - root], i * 6); }
    names.forEach((n, i) => (this.at[n] = len[i] - root));
    this.from = -root;
    this.to = len[len.length - 1] - root;
  }
  /** Where along it a place on the back is, by how far ahead it is alone: over a hollow the nearest place of the line jumps from one side of it to the other. */
  behind(z: number): number {
    const { d, n } = this;
    let i = 0;
    while (i < n - 1 && z > d[(i + 1) * 6 + 1]) i++;
    return d[i * 6 + 5] + (z - d[i * 6 + 1]) / Math.max(0.2, d[i * 6 + 3]);
  }
  on(x: number, y: number, z: number): Along {
    const { d, n, out } = this;
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      const o = i * 6, qy = y - d[o], qz = z - d[o + 1];
      let t = qy * d[o + 2] + qz * d[o + 3];
      const l = d[o + 4];
      t = t < 0 ? (i ? 0 : t) : t > l ? (i === n - 1 ? t : l) : t;
      const ey = qy - d[o + 2] * t, ez = qz - d[o + 3] * t, e = ey * ey + ez * ez;
      if (e < best) { best = e; out.s = d[o + 5] + t; out.over = ey * d[o + 3] - ez * d[o + 2]; }
    }
    out.round = Math.atan2(out.over, Math.abs(x)) / D;
    out.far = Math.sqrt(x * x + out.over * out.over);
    return out;
  }
}
/** What the paint has to know of the body it is on, kept by the traits it was built from: a coat is painted again without being built again. */
const kept = new Map<string, unknown>();
let lastT: Traits | null = null, lastId = '', lastV: unknown;
const keyOf = (id: string, t: Traits) => id + JSON.stringify([t.body, t.options, t.toon]);
export function chart<T>(id: string, t: Traits, make: (t: Traits) => T): T {
  if (t === lastT && id === lastId) return lastV as T;
  const k = keyOf(id, t);
  let v = kept.get(k) as T | undefined;
  if (!v) { kept.set(k, (v = make(t))); if (kept.size > 80) kept.delete(kept.keys().next().value!); }
  [lastT, lastId, lastV] = [t, id, v];
  return v;
}

// ---- the hide ------------------------------------------------------------------------------------------------------------------------------------
/** A pattern: over 0 in a mark, by how deep in it, under 0 outside. `s` along the body, `r` degrees round it, `side` its left or its right. */
export type Field = (s: number, r: number, side: number, seed: number) => number;
const wob = (s: number, r: number, side: number, size: number, seed: number): number => noise(s, r * 0.0022, side * 3, size, seed) - 0.5;
export const FIELDS: Record<string, Field> = {
  plain: () => -1,
  // broad bars that come down from the back and run to a point
  banded: (s, r, side, seed) => { const gap = s < -0.2 ? 0.125 : 0.15, u = s / gap + 0.9 * wob(s, r, side, 0.16, seed) + 0.0012 * (90 - r); return lerp(0.06, 0.62, smoothstep(-32, 74, r)) - 1 + tri(u) - (r < -34 ? 0.4 : 0); },
  // pairs of narrow ones
  barred: (s, r, side, seed) => { const u = s / 0.17 + 0.5 * wob(s, r, side, 0.16, seed) - 0.0016 * (90 - r), f = fr(u), k = smoothstep(-40, 60, r); return Math.max(0.17 * k - Math.abs(f - 0.36), 0.09 * k - Math.abs(f - 0.68)) * 3 - (r < -30 ? 0.4 : 0); },
  // a row of dark saddles over the back, and a spot under every gap
  saddled: (s, r, side, seed) => { const gap = 0.19, u = s / gap, i = Math.floor(u), f = u - i - 0.5, deep = 58 + 26 * hash(i * 1.7 + seed), w = 0.8 * wob(s, r, side, 0.08, seed), v = Math.floor(u + 0.5), g = u + 0.5 - v - 0.5; return Math.max(1 - Math.hypot(f / 0.4, (90 - r) / deep) + w * 0.5, 0.5 - 0.5 * Math.hypot(g / 0.2, (r - (4 + 14 * hash(v + seed + side))) / 15) + w * 0.3); },
  // one colour above and one below, the border in long teeth
  toothed: (s, r, side, seed) => { const u = s / 0.115 + 0.4 * wob(s, r, side, 0.2, seed), i = Math.floor(u); return (r - (46 - (34 + 26 * hash(i * 2.3 + seed + side)) * Math.pow(tri(u), 1.1))) / 40; },
  // round spots in rows
  spotted: (s, r, side, seed) => { let m = -1; for (let k = 0; k < 4; k++) { const gap = 0.105, u = s / gap + 0.5 * (k % 2) + 0.18 * hash(k + seed), i = Math.floor(u), f = u - i - 0.5, at = [74, 40, 10, -16][k] + 9 * (hash(i * 3.1 + k + side * 7 + seed) - 0.5), big = [0.36, 0.34, 0.27, 0.19][k] * (0.75 + 0.5 * hash(i * 1.3 + k * 5 + side)); m = Math.max(m, 1 - Math.hypot(f / big, (r - at) / (big * 52))); } return m; },
};
export interface HideLook {
  /** From one scale to the next, units. */
  size: number;
  /** Degrees round the body from which it is dark above, light below, and all belly. */
  back?: number;
  light?: number;
  belly?: number;
  /** How much of a line there is between the scales (1). */
  ink?: number;
  /** The tiles under the belly, from one to the next. */
  tile?: number;
}
/** What is known of the last scale painted. */
export const scale = { id: 0, gap: 0, s: 0, round: 0, x: 0, y: 0, z: 0 };
/**
 * The hide at a place: every scale has one colour, that of its middle, so a border runs along the scales as it does on a
 * living one. The back dark, the flank `coat`, the belly light with tiles across it, `mark` where the pattern is and
 * `rim` along its edge.
 */
export function hide(p: Spot, c: Record<string, RGB>, L: Line, t: Traits, o: HideLook, field = FIELDS[t.pattern] ?? FIELDS.plain, legs = false): void {
  const q = cells(p.x, p.y, p.z, o.size, 3, 0.72), id = q.id, gap = q.d2 - q.d, x = p.x + q.x * o.size, y = p.y + q.y * o.size, z = p.z + q.z * o.size, a = L.on(x, y, z), r = a.round + 7 * (id - 0.5), side = p.x < 0 ? -1 : 1, s = a.s;
  Object.assign(scale, { id, gap, s, round: a.round, x, y, z });
  const lo = legs ? -edge(-p.side * p.nx, 0.35, 0.2) : 0, belly = o.belly ?? -36;
  p.set(c.coat);
  if (legs) p.mix(c.light, -0.8 * lo);
  else p.mix(c.back, edge(r, o.back ?? 58, 3)).mix(c.light, edge(-r, -(o.light ?? -8), 3)).mix(c.belly, edge(-r, -belly, 3));
  const f = legs ? -1 : field(s, r, side, t.seed);
  if (f > -0.16 && (legs || r > belly - 6)) p.mix(f > 0 ? c.mark : c.rim, f > 0 ? 1 : c.rim === c.coat ? 0 : 1);
  if (!legs && a.round < belly - 8) {
    // tiles under the belly, right across it
    const v = a.s, g = o.tile ?? 0.034, l = 1 - edge(Math.min(fr(v / g), 1 - fr(v / g)) * 2, 0.16, 0.12);
    p.set(c.belly).tone(0.95 + 0.08 * hash(Math.floor(v / g))).mix(c.ink, 0.5 * l * (o.ink ?? 1));
    return;
  }
  const much = (o.ink ?? 1) * lerp(0.16, 0.62, edge(noise(p.x + 3, p.y, p.z, 0.11, 21), 0.47, 0.16));
  p.tone(0.93 + 0.13 * id).mix(c.ink, much * (1 - edge(gap, 0.1, 0.09))).mix([1, 0.98, 0.9], 0.14 * edge(gap, 0.42, 0.1) * edge(id, 0.55, 0.1));
}
/** Bars round a leg, by its height, for a hide whose pattern has bars. */
export function legBars(p: Spot, c: Record<string, RGB>, t: Traits, gap: number, from: number, to: number): void {
  if (t.pattern === 'plain' || t.pattern === 'toothed') return;
  const v = scale.y / gap + 0.5 * noise(scale.x, scale.y, scale.z, 0.09, t.seed), out = edge(p.side * p.nx + 0.4 * p.nz * 0, -0.1, 0.2), f = (t.pattern === 'spotted' ? 0.5 - 0.6 * hash(Math.floor(v * 2) + Math.floor(scale.z / 0.05)) : 0.42) - 1 + tri(v);
  if (scale.y > from && scale.y < to && f > -0.12) p.mix(f > 0 ? c.mark : c.rim, out * (f > 0 ? 0.95 : 0.9));
}
/** Broad plates one under the other down the front of a foot and along the toes, as a bird has them. */
export function shingles(p: Spot, c: Record<string, RGB>, v: number, gap: number, much = 1): void {
  const f = fr(v / gap);
  p.mix(c.light, 0.35 * much * edge(f, 0.3, 0.2) * (1 - edge(f, 0.8, 0.1))).mix(c.ink, 0.62 * much * (1 - edge(Math.min(f, 1 - f) * 2, 0.2, 0.14)));
}

// ---- skulls ----------------------------------------------------------------------------------------------------------------------------------------
/** The outline of a skull at a place of its length, in its own measures: the middle of it, half its width, up and down from there. */
export interface Prof { z: number; y: number; w: number; up: number; dn: number }
export type Place = (x: number, y: number, z: number) => V3;
/** The outline between its places. */
export function wide(q: Prof[], z: number): Prof {
  let i = 0;
  while (i < q.length - 2 && z > q[i + 1].z) i++;
  const a = q[i], b = q[i + 1], u = clamp((z - a.z) / (b.z - a.z), 0, 1), g = (n: 'y' | 'w' | 'up' | 'dn') => lerp(a[n], b[n], u);
  return { z, y: g('y'), w: g('w'), up: g('up'), dn: g('dn') };
}
/** Places of the head by its own line: to the side, up and ahead of its joint, with the face `nod` degrees down as it is modelled. */
export function headFrame(at: V3, size: number, nod = 0): Place {
  const s = Math.sin(nod * D), c = Math.cos(nod * D);
  return (x, y, z) => [at[0] + x * size, at[1] + (y * c - z * s) * size, at[2] + (y * s + z * c) * size];
}
/** Places of the lower jaw, let down by `open` degrees about its hinge as it is modelled. */
export function jawFrame(h: Place, hinge: [number, number], open: number): Place {
  const c = Math.cos(open * D), s = Math.sin(open * D);
  return (x, y, z) => { const dy = y - hinge[0], dz = z - hinge[1]; return h(x, hinge[0] + dy * c - dz * s, hinge[1] + dz * c + dy * s); };
}
/** Teeth along the lips of an outline, both sides: from `a` to `b` along it, `n` of them, each `size(f)` long. They stand in the skin at `in` of the half width. */
export function teeth(k: Kit, h: Place, q: Prof[], bone: 'Head' | 'Jaw', a: number, b: number, n: number, size: (f: number) => number, o: { inn?: number; lean?: number; thick?: number } = {}): void {
  const down = bone === 'Head' ? -1 : 1, skin = k.on(bone);
  for (let i = 0; i < n; i++) {
    const f = n > 1 ? i / (n - 1) : 0.5, z = lerp(a, b, f), w = wide(q, z), l = size(f), y = down < 0 ? w.y - w.dn * 0.78 : w.y + w.up * 0.72, x = w.w * (o.inn ?? 0.84), le = o.lean ?? -0.25;
    if (l <= 0) continue;
    k.sides((s) => k.spike('tooth', [h(x * s, y, z), h((x + 0.1 * l) * s, y + down * l * 0.55, z + 0.02 * l), h(x * s, y + down * l, z + le * l)], l * (o.thick ?? 0.27) * hsOf(h), skin, { cols: 6, steps: 4, flat: 0.7 }));
  }
}
export const hsOf = (h: Place): number => { const a = h(0, 0, 0), b = h(1, 0, 0); return b[0] - a[0]; };

// ---- the head, by its outline -------------------------------------------------------------------------------------------------------------------------
/** A skull in its own measures: the upper jaw and the lower (as they lie shut), the corner of the mouth and the end of the snout, the eye, the nostril, the hinge, teeth above and below ([from, to, how many, how long]). */
export interface Skull {
  top: Prof[]; low: Prof[]; corner: number; eye: V3; eyeR: number; look: V3; nostril: V3; nr: number; hinge: [number, number];
  teeth?: [number, number, number, number]; brow: number; cheek: number;
}
export const P = (z: number, y: number, w: number, up: number, dn: number): Prof => ({ z, y, w, up, dn });
/** How far the mouth is open and how far down from level the head looks as it is modelled, degrees. */
export const OPEN = 10, NOD = 4;
/** A skull where it is: `H` and `J` give places of it and of its jaw, `hs` how big it is. */
export interface Head { hs: number; H: Place; J: Place; skull: Skull }
/** The head and the jaw, brows, cheeks, eye sockets, nostrils and the mouth cut between them. */
export function skullFlesh(k: Kit, b: Head, sag = 0.002): void {
  const f = k.flesh, { H, J, hs, skull: q } = b;
  f.tube({ part: 'head', bones: ['Head'], k: 0.014 * hs, e: 2.35, keys: q.top.map((o) => ({ p: H(0, o.y, o.z), r: [o.w * hs, o.up * hs, o.dn * hs] })) });
  f.tube({ part: 'jaw', bones: ['Jaw'], k: 0.012 * hs, e: 2.3, keys: q.low.map((o) => ({ p: J(0, o.y, o.z), r: [o.w * hs, o.up * hs, o.dn * hs] })) });
  const [ex, ey, ez] = q.eye, zt = q.top[q.top.length - 1].z, at = (z: number) => wide(q.top, z);
  f.both(() => {
    // the brow over the eye, the bone under it, the muscle that shuts the jaw, the ridge along the snout
    if (q.brow > 0.3) f.tube({ part: 'brow', bones: ['Head'], k: 0.011 * hs, keys: [{ p: H(ex * 0.98, ey + 0.021, ez - 0.036), r: [0.012 * hs * q.brow, 0.011 * hs * q.brow] }, { p: H(ex * 1.05, ey + 0.0245, ez + 0.0), r: [0.0155 * hs * q.brow, 0.0125 * hs * q.brow] }, { p: H(ex * 0.88, ey + 0.017, ez + 0.036), r: [0.011 * hs * q.brow, 0.0095 * hs * q.brow] }] });
    f.ball({ part: 'cheek', bone: 'Head', at: H(ex * 0.95, ey - 0.042 * q.top[1].dn / 0.05, ez - 0.012), r: [0.017 * hs * q.cheek, 0.013 * hs, 0.04 * hs], k: 0.014 * hs });
    f.ball({ part: 'cheek', bone: 'Head', at: H(at(0.02).w * 0.78, -0.018, 0.012), r: [0.024 * hs * q.cheek, 0.042 * hs * q.top[1].dn / 0.05, 0.036 * hs], k: 0.02 * hs });
    f.ball({ part: 'cheek', bone: 'Jaw', at: J(q.low[0].w * 0.82, q.low[0].y + 0.004, 0.035), r: [0.017 * hs * q.cheek, 0.024 * hs, 0.036 * hs], k: 0.016 * hs });
    f.dig({ cut: 'socket', at: H(ex + 0.004, ey, ez + 0.001), r: q.eyeR * 1.02 * hs, k: 0.007 * hs });
    const n = q.nostril, m = at(n[2]);
    f.ball({ part: 'head', bone: 'Head', at: H(n[0] * 0.82, n[1] - 0.002, n[2] - 0.006), r: [q.nr * 1.6 * hs, q.nr * 1.7 * hs, q.nr * 2.2 * hs], k: 0.009 * hs });
    f.dig({ cut: 'nostril', at: H(n[0] + 0.012 * (m.w / 0.036), n[1] + 0.003, n[2] + 0.003), r: [q.nr * 0.95 * hs, q.nr * 0.8 * hs, q.nr * 1.35 * hs], turn: [-24, 24, 0], k: 0.004 * hs });
    // the hollow in the cheek before the eye, and the fold behind the mouth
    f.crease([H(at(ez + 0.045).w * 1.0, ey - 0.004, ez + 0.036), H(at(ez + 0.06).w * 1.02, ey - 0.018, ez + 0.058), H(at(ez + 0.085).w * 1.02, ey - 0.014, ez + 0.085)], 0.0105 * hs, 0.0062 * hs * (q.brow > 0.4 ? 1 : 0.4));
    f.crease([H(at(0.0).w * 1.05, 0.03, -0.02), H(at(0.0).w * 1.1, -0.02, -0.022), H(at(0.0).w * 0.95, -0.07, -0.005)], 0.011 * hs, 0.0042 * hs);
  });
  const cy0 = (() => { const a = wide(q.top, q.corner), l = wide(q.low, q.corner); return (a.y - a.dn + l.y + l.up) / 2; })(), ty = (() => { const a = at(zt), l = q.low[q.low.length - 1]; return (a.y - a.dn + l.y + l.up) / 2; })();
  const co = H(0, cy0, q.corner), tp = H(0, ty, zt + 0.035), half = Math.tan((OPEN / 2) * D) * Math.hypot(tp[1] - co[1], tp[2] - co[2]);
  f.mouth({ corner: co, tip: [0, tp[1] - half, tp[2]], open: OPEN, gap: 0.0082 * hs, sag: sag * hs, k: 0.003 * hs });

}
/**
 * To be called when all else of a pose is said: a long jaw that opens near the ground does not go into it. A muzzle that
 * the solver brings down stays as much higher as the jaw hangs under it; a head that the pose itself let down looks up.
 */
export function chin(p: APose, b: Head, over = p.lie > 0.5 ? 0.1 : 0.012): void {
  if (p.through) return;
  const s = p.skel, L = legOf(s), q = b.skull, hd = s.at[s.index[s.roles.head]], h = b.H(0, ...q.hinge), a = (p.gape - OPEN) * D, c = Math.cos(a), n = Math.sin(a), end = q.top[q.top.length - 1];
  const pts: [number, number][] = q.low.slice(1).map((o) => { const j = b.J(0, o.y - o.dn, o.z), y = j[1] - h[1], z = j[2] - h[2]; return [h[1] + y * c - z * n - hd.y, h[2] + z * c + y * n - hd.z]; });
  { const j = b.H(0, end.y - end.dn, end.z); pts.push([j[1] - hd.y, j[2] - hd.z]); }
  if (p.muzzle) {
    const t = p.muzzle.pitch * D, f = (y: number, z: number) => y * Math.cos(t) + z * Math.sin(t), m = b.H(0, end.y, end.z + 0.6 * end.w), low = Math.min(...pts.map(([y, z]) => f(y, z)));
    p.muzzle.y = Math.max(p.muzzle.y, (f(m[1] - hd.y, m[2] - hd.z) - low + over) / L);
    return;
  }
  if (p.lie > 0.5 || Math.abs(p.roll) > 40 || Math.abs(p.up) > 60) return;
  const v = new Vector3();
  for (let i = 0; i < 6; i++) {
    const w = bone(p, s.roles.head);
    let low = Infinity, far = 0.1;
    for (const [y, z] of pts) { v.set(0, y, z).applyQuaternion(w.q); if (w.p.y + v.y < low) (low = w.p.y + v.y), (far = Math.hypot(v.x, v.z)); }
    if (low >= over - 0.001) return;
    const up = Math.min(14, ((over - low) / Math.max(far, 0.08) / D) * 0.8);
    p.head({ up }).neck({ up: up * 0.25 });
  }
}
/** Every clip of a set with something done after it. */
export const after = (set: Record<string, AnimalClip | null>, then: (p: APose) => void): Record<string, AnimalClip | null> => Object.fromEntries(Object.entries(set).map(([n, c]) => [n, c && { ...c, fn: (p, t, u, a) => { c.fn(p, t, u, a); then(p); } } as AnimalClip]));
/** Eyes, teeth and tongue. */
export function skullParts(k: Kit, b: Head, o: { round?: boolean; bar?: boolean; teeth?: number; lid?: number; low?: boolean } = {}): void {
  const { H, J, hs, skull: q } = b;
  k.eye({ at: H(...q.eye), r: q.eyeR * hs, dir: q.look, iris: 0.84, pupil: o.round ? 0.56 : 0.6, shape: o.bar ? 'bar' : o.round ? 'round' : 'slit', lid: (o.lid ?? 10) + 12 * q.brow, slant: 16 * q.brow - 4, rim: 0.2 });
  if (q.teeth) {
    const [a0, a1, n, l] = q.teeth, T = o.teeth ?? 1;
    teeth(k, H, q.top, 'Head', a0, a1, n, (f) => l * T * (0.62 + 0.5 * Math.sin(Math.PI * Math.pow(f, 0.8)) - 0.12 * f) * (0.86 + 0.28 * hash(Math.round(f * 40))));
    if (o.low !== false) teeth(k, J, q.low, 'Jaw', a0 + 0.012, a1 - 0.014, n - 1, (f) => 0.74 * l * T * (0.7 + 0.4 * f) * (0.86 + 0.28 * hash(Math.round(f * 40) + 9)), { lean: -0.15 });
  }
  if (q.teeth) for (const [w, on, y] of [[q.top, 'Head', -1], [q.low, 'Jaw', 1]] as const) {
    // and four across the front
    const e = w[w.length - 1], l = q.teeth[3] * (o.teeth ?? 1) * 0.5, h = y < 0 ? H : J, y0 = y < 0 ? e.y - e.dn * 0.7 : e.y + e.up * 0.7;
    if (l > 0) for (const x of [-0.6, -0.2, 0.2, 0.6]) {
      // (as far ahead as there is lip to stand in)
      let z = e.z + e.w * 0.5 * (1 - 0.5 * x * x); while (z > e.z - 0.02 && k.flesh.at(...h(x * e.w, y0, z)) > -0.0012 * hs) z -= 0.001;
      k.spike('tooth', [h(x * e.w, y0, z), h(x * e.w * 1.04, y0 + y * l, z + e.w * 0.02)], l * 0.3 * hs, k.on(on), { cols: 6, steps: 3 });
    }
  }
  const m = q.low[q.low.length - 1].z, tw = wide(q.low, m * 0.7).w * 0.62 * hs;
  k.cord('tongue', [J(0, wide(q.low, 0.05).y + 0.4 * wide(q.low, 0.05).up, 0.045), J(0, wide(q.low, m * 0.5).y + 0.62 * wide(q.low, m * 0.5).up, m * 0.5), J(0, wide(q.low, m * 0.85).y + 0.72 * wide(q.low, m * 0.85).up, m * 0.86)], [0.0055 * hs, tw], k.chain(['Tongue', 'Tongue2']), { cols: 8 });
}
/** The head by its own measures: how far out, up and ahead of its joint. */
export function face(p: Spot, c: Record<string, RGB>, b: Head, look: { band?: boolean; beak?: number; size?: number; ear?: number } = {}): void {
  const h = b.H(0, 0, 0), s = Math.sin(NOD * D), k = Math.cos(NOD * D), dy = (p.y - h[1]) / b.hs, dz = (p.z - h[2]) / b.hs, y = dy * k + dz * s, z = dz * k - dy * s, x = Math.abs(p.x) / b.hs, q = b.skull, [ex, ey, ez] = q.eye, zt = q.top[q.top.length - 1].z, jaw = p.part === 'jaw' || (p.part === 'cheek' && y < q.hinge[0] - 0.012);
  if (p.cut === 'mouth') { const o = wide(q.top, clamp(z, 0, zt)), deep = Math.min(o.w - x, zt - z); p.set(c.mouth).mix(c.throat, smoothstep(q.corner + 0.07, q.corner + 0.01, z)).mix(c.light, 0.35 * (1 - edge(deep, 0.009, 0.004))); return; }
  const o = cells(p.x, p.y, p.z, look.size ?? 0.0175 * lerp(1, b.hs, 0.7), 8, 0.7), gap = o.d2 - o.d, id = o.id, up = smoothstep(0.15, 0.6, p.ny);
  p.set(c.coat).mix(c.back, up * edge(y + 0.02 * (id - 0.5), ey * 0.6, 0.01));
  if (jaw) p.set(c.light).mix(c.belly, edge(-p.ny, 0.3 + 0.3 * (id - 0.5), 0.1));
  else p.mix(c.light, edge(-(y - q.top[1].y), 0.018 + 0.012 * (id - 0.5), 0.006) * (p.ny < 0.5 ? 1 : 0));
  // a band from the nostril through the eye to the neck
  if (look.band !== false && !jaw) {
    const l = z > ez ? lerp(ey, q.nostril[1], (z - ez) / (q.nostril[2] - ez)) : ey + (ez - z) * 0.16, wd = (z > ez ? lerp(0.021, 0.006, (z - ez) / (q.nostril[2] - ez)) : 0.021 + (ez - z) * 0.1) + 0.006 * (id - 0.5);
    const f = wd - Math.abs(y - l);
    if (x > ex * 0.45 && f > -0.0045) p.mix(f > 0 ? c.mark : c.rim, 1);
  }
  if (p.part === 'crest' || p.part === 'dome') { p.set(p.part === 'dome' ? c.dome : c.crest).tone(0.92 + 0.12 * id); if (p.part === 'crest') { const v = tri(p.along / (0.085 * b.hs) + 0.1 * noise(p.x, p.y, p.z, 0.03, 2)); if (v > 0.55) p.mix(c.mark, 0.95); else if (v > 0.47) p.mix(c.rim, 0.8); } }
  if (p.part === 'shelf') p.set(c.dome).mix(c.ink, 0.12);
  if (look.beak) { const e = z - look.beak - 0.012 * Math.sin(y * 90) - (jaw ? 0.012 : 0); if (e > 0) { p.set(c.beak).mix(c.ink, 0.35 * edge(noise(p.x * 3, p.y * 3, p.z, 0.02, 5), 0.6, 0.1)); if (e < 0.0045) p.mix(c.ink, 0.6); return; } }
  if (p.on === 'lid') { p.set(c.coat).mix(c.back, 0.5).tone(1 - 0.2 * edge(tri(p.y / (0.009 * b.hs)), 0.6, 0.3)); return; }
  const m = edge(noise(p.x, p.y, p.z, 0.06, 17), 0.42, 0.16);
  p.tone(0.94 + 0.11 * id).mix(c.ink, lerp(0.16, 0.5, m) * (1 - edge(gap, 0.1, 0.09)));
  // the lips drawn, wrinkles that run down from them, the ear's hole behind the jaw
  if (!look.beak) { const line = jaw ? 0 : Math.abs(y - (wide(q.top, clamp(z, 0, zt)).y - wide(q.top, clamp(z, 0, zt)).dn * 0.8)); if (!jaw && z > q.corner) p.mix(c.ink, 0.5 * (1 - edge(line, 0.0018, 0.002))); }
  const ear = Math.hypot((y - ey + 0.004) * 0.8, z - (ez - (look.ear ?? 0.078))); if (!jaw && x > ex * 0.5) p.mix(c.ink, 0.8 * (1 - edge(ear, 0.0055, 0.002)));
  const d = Math.hypot(y - ey, z - ez) / q.eyeR; if (d < 2.1 && x > ex * 0.5) p.mix(c.ink, 0.45 * (1 - edge(Math.abs(tri(d / 0.62) - 0.5) * 2, 0.32, 0.25)) * (y < ey ? 1 : 0.4));
}

// ---- feet ------------------------------------------------------------------------------------------------------------------------------------------
export interface Toe { name: string; way: number; long: number; r: number }
/** Where a toe goes from and to, on the left foot, and its middle joint. */
export function toeLine(ball: V3, t: Toe): { a: V3; m: V3; b: V3 } {
  const w = t.way * D, d = [Math.sin(w), Math.cos(w)];
  return { a: [ball[0] + d[0] * 0.012, ball[1] * 0.9, ball[2] + d[1] * 0.012], m: [ball[0] + d[0] * t.long * 0.5, Math.max(t.r * 1.15, ball[1] * 0.75), ball[2] + d[1] * t.long * 0.5], b: [ball[0] + d[0] * t.long, t.r * 0.86, ball[2] + d[1] * t.long] };
}
/** The toes of the left foot, each with a pad under every joint: `bone` is the foot's, and a toe has a bone of its own from its middle on if the skeleton has one called by its name. */
export function toes(k: Kit, f: Flesh, ball: V3, bone: string, list: Toe[]): void {
  for (const t of list) {
    const { a, m, b } = toeLine(ball, t), own = k.skel.has('Left' + t.name) ? [bone, 'Left' + t.name] : [bone];
    f.tube({ part: 'toe', bones: own, k: 0.008, keys: [{ p: a, r: t.r * 1.05 }, { p: mix3(a, m, 0.55), r: t.r * 0.94 }, { p: m, r: t.r * 1.08 }, { p: mix3(m, b, 0.55), r: t.r * 0.86 }, { p: b, r: [t.r * 0.86, t.r * 0.84] }] });
  }
}
/** A claw at the end of each toe of both feet, hooked down and blunt with use. */
export function claws(k: Kit, foot: string, ball: V3, list: Toe[], len: number, channel = 'claw', drop = 0.5): void {
  k.sides((s, side) => {
    for (const t of list) {
      const { b } = toeLine(ball, t), w = t.way * D, d = new Vector3(Math.sin(w) * s, 0, Math.cos(w)), at = new Vector3(b[0] * s, b[1] + t.r * 0.25, b[2]).addScaledVector(d, t.r * 0.25), l = len * (t.r / list[0].r), bone = k.skel.has(side + t.name) ? side + t.name : side + foot;
      k.spike(channel, [at, at.clone().addScaledVector(d, l * 0.55).add(new Vector3(0, l * 0.1, 0)), at.clone().addScaledVector(d, l).add(new Vector3(0, -Math.min(l * drop, at.y - 0.001), 0))], t.r * 0.72, k.on(bone), { steps: 5, cols: 7, tip: 0.1 });
    }
  });
}

// ---- along the back ---------------------------------------------------------------------------------------------------------------------------------
/** The skin where the middle line, `s` along it, is left in the direction `round` degrees (90 the back, 0 its left side). */
export function onHide(k: Kit, z: Vector3, along: Vector3, round: number, side = 1, trunk = true): { p: Vector3; n: Vector3; d: Vector3 } | null {
  const up = new Vector3().crossVectors(along, X).normalize(), dir = up.multiplyScalar(Math.sin(round * D)).addScaledVector(X, Math.cos(round * D) * side), p = k.flesh.hit(z, dir, 0.6, trunk);
  return p && { p, n: k.flesh.normal(p.x, p.y, p.z, new Vector3(), undefined, trunk), d: along };
}
/** The middle line of the whole animal from the end of its tail to its head as a curve, by names of joints, and where along it (0 to 1) each of them is. */
export function backbone(k: Kit, names?: string[]): { c: (f: number) => Vector3; way: (f: number) => Vector3; f: Record<string, number>; long: number } {
  const s = k.skel, all = names ?? [...[...s.roles.tail].reverse(), ...[...s.roles.back].reverse(), s.names[0], ...s.roles.front, ...s.roles.neck, s.roles.head], pts = all.map((n) => new Vector3(0, s.j(n)[1], s.j(n)[2])), c = curve(pts), len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const long = len[len.length - 1];
  return { c, way: (f) => c(Math.min(1, f + 0.01)).sub(c(Math.max(0, f - 0.01))).normalize(), f: Object.fromEntries(all.map((n, i) => [n, len[i] / long])), long };
}
/** A horn or a spine that stands on the skin at a place, leaning back by `lean` of its length. */
export function thorn(k: Kit, channel: string, q: { p: Vector3; n: Vector3; d: Vector3 }, len: number, r: number, lean = 0.4, o: { flat?: number; skin?: Skin; cols?: number; tip?: number } = {}): void {
  const a = q.p.clone().addScaledVector(q.n, -r * 0.4), e = q.p.clone().addScaledVector(q.n, len).addScaledVector(q.d, -len * lean), m = q.p.clone().addScaledVector(q.n, len * 0.55).addScaledVector(q.d, -len * lean * 0.22);
  const as = { steps: 5, cols: o.cols ?? 7, tip: o.tip ?? 0.08, flat: o.flat, up: q.d.clone().negate() }, skin = o.skin ?? k.skinAt(q.p);
  hard(k, channel, q.p, () => (channel === 'horn' ? horn(k, [a, m, e], r, skin, as) : k.spike(channel, [a, m, e], r, skin, as)));
}
/** A round boss of bone in the hide, with a keel or without: `r` half its width, `long` against that, `high`. In the coat's own mesh, painted as `on`. */
export function boss(k: Kit, on: string, q: { p: Vector3; n: Vector3; d: Vector3 }, r: number, long: number, high: number, keel = 0): void {
  const z = q.d.clone().addScaledVector(q.n, -q.d.dot(q.n)).normalize(), x = new Vector3().crossVectors(q.n, z).normalize(), m = new Matrix4().makeBasis(x, q.n, z).scale(new Vector3(r, high, r * long)).setPosition(q.p.clone().addScaledVector(q.n, -high * 0.25)), skin = k.skinAt(q.p);
  hard(k, 'coat', q.p, () => k.coat(on, (sink) => ball(sink, m, skin, { rows: 5, cols: 9, warp: keel ? (p) => { const e = 1 - Math.min(1, Math.abs(p.x) * 1.4); p.y *= 1 + keel * e * (0.55 - p.z * 0.45); } : undefined })));
}
/** A flat plate of bone that stands on the back, its edge drawn by `line` ([ahead, up] in its own measures, from its root before round its point to its root behind). */
export function plate(k: Kit, on: string, at: Vector3, up: Vector3, ahead: Vector3, line: [number, number][], thick: number, skin: Skin, sink = 'coat'): void {
  const x = new Vector3().crossVectors(up, ahead).normalize(), c = curve(line.map(([a, b]) => new Vector3(a, b, 0))), n = k.n(26), top = line.reduce((a, b) => Math.max(a, b[1]), 0.001), foot = new Vector3((line[0][0] + line[line.length - 1][0]) / 2, 0, 0);
  // from its middle line out to the edge, thinner as it goes; the outermost of it is told apart (`<on>Rim`)
  for (const [tag, fs] of [[on, [0, 0.3, 0.55, 0.72, 0.82]], [on + 'Rim', [0.82, 0.92, 1]]] as const) hard(k, sink, at, () => k.coat(tag, (s) => {
    for (const g of [1, -1]) {
      const P = new Float32Array(fs.length * (n + 1) * 3), H = new Float32Array(P.length);
      fs.forEach((f, i) => { for (let j = 0; j <= n; j++) {
        const e = c(j / n), q = new Vector3(foot.x + (e.x - foot.x) * 0.12, e.y * 0.4, 0).lerp(e, f), t = thick * Math.pow(Math.max(0, 1 - f * f), 0.5) * (1 - 0.5 * clamp(q.y / top, 0, 1)), p = at.clone().addScaledVector(ahead, q.x).addScaledVector(up, q.y).addScaledVector(x, g * t), o = (i * (n + 1) + j) * 3;
        P.set([p.x, p.y, p.z], o);
        H.set([x.x * g, x.y * g, x.z * g], o);
      } });
      addGrid(s, fs.length, n + 1, P, () => skin, { hint: H });
    }
  }, null, 1, sink), true);
}
/**
 * A sail on the back: skin between spines that stand on the middle line, `high` over a place of it. A spine every `gap`
 * along it, counted from `from` as `on` measures it. Two sides of one sheet, thick at the spines.
 */
export function fin(k: Kit, on: string, names: string[], high: (p: Vector3) => number, o: { thick: number; gap: number; from: number; on: (p: Vector3) => number; lean?: number }): void {
  const { c, way } = backbone(k, names), nc = k.n(64), nr = k.n(9), cols = Array.from({ length: nc + 1 }, (_, j) => { const f = j / nc, z = c(f), d = way(f), q = onHide(k, z, d, 90)!, up = new Vector3().crossVectors(d, X).normalize(); return { at: q.p.clone().addScaledVector(up, -0.02), up: up.addScaledVector(d, -(o.lean ?? 0.12)), h: high(z) + 0.02, skin: k.trunkAt(q.p), rib: tri((o.on(z) - o.from) / o.gap + 0.5) }; });
  k.coat(on, (s) => {
    for (const g of [1, -1]) {
      const P = new Float32Array((nr + 1) * (nc + 1) * 3), H = new Float32Array(P.length);
      for (let i = 0; i <= nr; i++) for (let j = 0; j <= nc; j++) { const q = cols[j], v = i / nr, t = o.thick * (0.45 + 0.75 * Math.pow(q.rib, 3)) * (1 - 0.72 * v) * (i === nr ? 0 : 1), p = q.at.clone().addScaledVector(q.up, q.h * v * (1 - 0.05 * (1 - q.rib) * v)), n = (i * (nc + 1) + j) * 3; P.set([g * t, p.y, p.z], n); H.set([g, 0, 0], n); }
      addGrid(s, nr + 1, nc + 1, P, (_i, j) => cols[j].skin, { hint: H });
    }
  });
}
/** Feathers in a row along a line, each a flat blade with a round end: which way, how long and how wide by how far along the row it is. */
export function row(k: Kit, on: string, line: (f: number) => Vector3, n: number, o: { way: (f: number) => Vector3; len: (f: number) => number; wide: number | ((f: number) => number); flat: (f: number) => Vector3; skin: Skin | ((p: Vector3, f: number) => Skin); droop?: number; belly?: number; thick?: number; tip?: number }): void {
  for (let i = 0; i < n; i++) {
    const f = n > 1 ? i / (n - 1) : 0.5, a = line(f), l = o.len(f), w = typeof o.wide === 'number' ? o.wide : o.wide(f), d = o.way(f).normalize(), side = o.flat(f).normalize(), sk = typeof o.skin === 'function' ? o.skin(a, f) : o.skin, N = 6, pts = Array.from({ length: N + 1 }, (_, j) => a.clone().addScaledVector(d, (l * j) / N).add(new Vector3(0, -(o.droop ?? 0) * l * (j / N) ** 2, 0))), up = new Vector3().crossVectors(side, d).normalize();
    k.coat(on, (s) => sweep(s, pts, (v) => { const g = Math.max(0.06, v < 0.62 ? lerp(0.42, 1, Math.sin((v / 0.62) * Math.PI * 0.5)) : Math.pow(Math.max(0, 1 - ((v - 0.62) / 0.4) ** 2), 0.55)); return [w * g * (o.thick ?? 0.16), w * g]; }, sk, { cols: k.n(6), caps: true, up }), a, o.tip ?? 1);
  }
}

// ---- the egg ------------------------------------------------------------------------------------------------------------------------------------------
/** How far the egg's two arms reach, and by how much its shell is made smaller than it is shown. */
const ARM = 0.5, TINY = 0.01;
export interface Egg { r: number; h: number; rim: number }
export const EGG = new WeakMap<Skel, Egg>();
/** The colours of the shell: a species with an egg has these channels. */
export const EGG_LOOKS = { shell: { kind: 'plastic' as const, color: 'egg' }, shellIn: { kind: 'plastic' as const, color: '#f7efdc' }, speck: { kind: 'plastic' as const, color: 'speck' } };
/**
 * An egg for a hatchling: two bones like an arm folded on itself, so that turning them puts the shell anywhere while the
 * animal climbs out of it, one for the shell and one for its cap. As it is modelled the shell is a crumb inside the
 * body, out of sight; the clips with an egg in them make it as big as it is (`eggAt`).
 */
export function eggBones(s: Skel, e: Egg): void {
  const root = s.names[0], [x, y, z] = s.j(root);
  s.bone('Egg1', root, [x, y, z]).bone('Egg2', 'Egg1', [x - ARM, y, z]).bone('Egg3', 'Egg2', [x, y, z]).bone('EggCap', 'Egg3', [x, y + e.h * Math.sin(e.rim * D) * TINY, z - e.r * Math.cos(e.rim * D) * TINY]);
  EGG.set(s, e);
}
/** The shell itself, cracked round where it opens. */
export function eggShell(k: Kit): void {
  const e = EGG.get(k.skel);
  if (!e) return;
  const c = v3(k.j('Egg3')), cols = 40, jag = (q: number) => e.rim + 9 * (tri(q * 5 + 0.2) - 0.5) + 6 * (tri(q * 8) - 0.5), at = (deg: number, q: number, k2: number) => { const a = deg * D, w = Math.cos(a) * (1 - 0.1 * Math.sin(a)); return new Vector3(Math.sin(q * TAU) * w * e.r * k2, Math.sin(a) * e.h * k2, Math.cos(q * TAU) * w * e.r * k2).multiplyScalar(TINY).add(c); };
  const half = (bone: string, from: (q: number) => number, to: (q: number) => number, rows: number) => {
    for (const [sink, size, g] of [['shell', 1, 1], ['shellIn', 0.955, -1]] as const) {
      const P = new Float32Array((rows + 1) * cols * 3), H = new Float32Array(P.length);
      for (let i = 0; i <= rows; i++) for (let j = 0; j < cols; j++) { const q = j / cols, p = at(lerp(from(q), to(q), i / rows), q, size), n = (i * cols + j) * 3; P.set([p.x, p.y, p.z], n); H.set([(p.x - c.x) * g, (p.y - c.y) * g, (p.z - c.z) * g], n); }
      addGrid(k.sink(sink), rows + 1, cols, P, () => k.on(bone), { closed: true, hint: H });
    }
  };
  half('Egg3', () => -89.5, jag, 12);
  half('EggCap', jag, () => 89.5, 8);
  // speckles, flat on it
  for (let i = 0; i < 46; i++) {
    const deg = lerp(-55, 78, hash(i * 1.7 + 2)), q = hash(i * 3.1 + 5), cut = jag(q), r = 0.022 + 0.035 * hash(i * 5.3) ** 2;
    if (Math.abs(deg - cut) < 7) continue;
    const p = at(deg, q, 1.0), n = p.clone().sub(c).normalize(), m = facingTo(p, n, [r * TINY, r * TINY * (0.7 + 0.5 * hash(i)), r * TINY * 0.12]);
    ball(k.sink('speck'), m, k.on(deg > cut ? 'EggCap' : 'Egg3'), { rows: 4, cols: 8 });
  }
}
/** A thing of size `s` stood at `p` with its z along `z`. */
export const facingTo = (p: Vector3, z: Vector3, s: V3): Matrix4 => { const x = new Vector3(0, 1, 0).cross(z).normalize(), y = new Vector3().crossVectors(z, x); return new Matrix4().makeBasis(x, y, z).scale(new Vector3(...s)).setPosition(p); };
/** The egg put at a place in the world (its middle), turned, its cap open by so many degrees, `big` of its size (0: gone). To be called last, when the trunk is where it will be. */
export function eggAt(p: APose, at: Vector3, turn: Quaternion, cap: number, big = 1): void {
  if (!p.skel.has('Egg1')) return;
  const root = bone(p, p.skel.names[0]), d = at.clone().sub(root.p).applyQuaternion(root.q.clone().invert()), u = d.multiplyScalar(1 / (2 * ARM));
  if (u.length() > 0.98) u.setLength(0.98);
  const n = new Vector3(-1, 0, 0).addScaledVector(u, u.x / Math.max(1e-6, u.lengthSq())), side = n.lengthSq() > 1e-6 ? n.normalize() : Z.clone(), h = Math.sqrt(Math.max(0, 1 - u.lengthSq())), q1 = new Quaternion().setFromUnitVectors(X.clone().negate(), u.clone().addScaledVector(side, h).normalize()), q2 = new Quaternion().setFromUnitVectors(X, u.clone().addScaledVector(side, -h).normalize());
  p.turns.set('Egg1', q1).set('Egg2', q1.clone().invert().multiply(q2)).set('Egg3', root.q.clone().multiply(q2).invert().multiply(turn)).set('EggCap', new Quaternion().setFromAxisAngle(X, -cap * D));
  const g = Math.max(1, big / TINY);
  p.scales.set('Egg3', [g, g, g]);
}
export interface Hatchling {
  /** As it lies in the egg, `k` of the way from how it stands: the trunk stays over its middle. */
  curl(p: APose, k: number): void;
  /** Its feet and what else belongs to a leap, `air` of the way off the ground. */
  leap(p: APose, air: number, crouch: number): void;
  /** How it stands in the open shell, `k` of the way, if its head does not come over the edge as it is. */
  stand?(p: APose, k: number): void;
  /** What it says. */
  jaw(p: APose, open: number): void;
  after(p: APose): void;
}
const EDGE = new Vector3();
/** Head and neck as small as the shell has room for, where nobody sees it. */
const snug = (p: APose, k: number): void => { const n = p.skel.roles.neck[0], s = lerp(1, 0.58, smoothstep(0.25, 1, k)); if (s < 0.999) p.scales.set(n, [s, s, s]); };
/** Out of the egg: it rocks, it cracks, the cap goes up and over, a head comes out and looks round, and it hops over the rim. And sitting in the open egg, which nobody has to leave at once. */
export function hatching(y: Hatchling): Record<string, AnimalClip> {
  const spin = (x: number, z: number) => new Quaternion().setFromAxisAngle(Z, z * D).multiply(new Quaternion().setFromAxisAngle(X, x * D));
  /** Where the middle of an egg is that stands at `z` and rocks on its end. */
  const place = (e: Egg, z: number, x: number, r: number) => { const q = spin(x, r); return { q, at: EDGE.set(0, e.h * 0.995, 0).add(new Vector3((-r * D * e.r) * 1.0, 0, z + x * D * e.r)).clone() }; };
  return {
    Hatch: clip('Hatch out of an egg', 'tricks', 7, false, (p, t) => {
      const e = EGG.get(p.skel) ?? { r: 0.3, h: 0.38, rim: 12 }, L = legOf(p.skel), z0 = -(e.r + 0.5), v = clamp((t - 4.72) / 0.6, 0, 1), over = 4 * v * (1 - v), crouch = hold(t, 4.4, 4.64, 4.68, 4.78), land = hold(t, 5.3, 5.52, 5.54, 5.95), inside = 1 - ramp(t, 3.0, 3.45), air = hold(t, 4.68, 4.8, 5.2, 5.33), look = keys(t, [[3.4, 0], [3.75, 34], [4.0, 30], [4.25, -26], [4.45, 0]]);
      const dz = (z0 / L) * (1 - smoothstep(0, 1, v) * 0.35 - v * 0.65), dy = (e.h * 0.82 * over + 0.05 * (1 - v)) / L;
      p.z += dz;
      p.y += dy - 0.2 * crouch - 0.17 * land;
      y.curl(p, inside);
      y.stand?.(p, hold(t, 3.02, 3.5, 4.5, 4.8));
      y.leap(p, air, Math.max(crouch, land));
      p.shift('*', { ahead: dz, up: dy });
      p.neck({ left: look * 0.6, up: 6 * hold(t, 3.3, 3.6, 4.3, 4.5) }).head({ left: look * 0.5, tilt: look * 0.3 });
      y.jaw(p, Math.max(20 * hold(t, 3.5, 3.6, 3.7, 3.8), 24 * hold(t, 4.05, 4.15, 4.25, 4.35), 22 * hold(t, 5.6, 5.7, 5.8, 5.95)));
      p.blink(Math.max(inside, 0.8 * hold(t, 3.4, 3.45, 3.5, 3.6)));
      const sh = hold(t, 5.6, 5.75, 6.1, 6.4) * wave(t * 6);
      p.neck({ tilt: 14 * sh }).tail({ wave: 10 * hold(t, 5.6, 5.8, 6.2, 6.5), at: t * 5 });
      // the tail is wound up as long as there is no room for it
      const s = lerp(0.36, 1, ramp(t, 4.7, 5.05)), tail = p.skel.roles.tail[0];
      if (s < 0.999) p.scales.set(tail, [s, s, s]);
      snug(p, inside);
      y.after(p);
      const rock = 9 * hold(t, 0.4, 0.6, 0.9, 1.3) * wave((t - 0.4) * 2.2) + 13 * hold(t, 1.5, 1.7, 2.1, 2.5) * wave((t - 1.5) * 2.4) + 3 * hold(t, 2.8, 2.95, 3, 3.3) * wave((t - 2.8) * 3), tip = -16 * hold(t, 4.75, 5, 5.1, 6) * Math.cos((t - 4.75) * 7) * (1 - ramp(t, 4.9, 6.1) * 0.8), g = place(e, z0, tip, rock), cap = keys(t, [[1.9, 0], [2, 9], [2.15, 2], [2.5, 2], [2.62, 15], [2.8, 7], [3.02, 9], [3.3, 112], [3.45, 126], [3.6, 119], [3.75, 122]]);
      // (and at last it shrinks away where it stands, and what is left slips to where it is kept)
      eggAt(p, g.at.lerp(bone(p, p.skel.names[0]).p, ramp(t, 6.34, 6.52)), g.q, cap, 1 - ramp(t, 5.9, 6.4));
    }, { into: 'Idle', marks: { crack: 2, open: 3.1, leap: 4.72, land: 5.32 } }),
    InEgg: clip('Sit in the egg', 'tricks', 6, true, (p, t, u) => {
      const e = EGG.get(p.skel) ?? { r: 0.3, h: 0.38, rim: 12 }, L = legOf(p.skel), l = keys(t, [[0, 0], [0.8, 0], [1.2, 40], [2.4, 34], [2.9, -36], [4.2, -40], [4.7, 0], [6, 0]]), duck = hold(t, 4.8, 5.05, 5.35, 5.7), r = 3 * wave(u * 2);
      p.y += 0.05 / L;
      y.curl(p, 0.1 + 0.8 * duck);
      y.stand?.(p, 1 - duck);
      p.shift('*', { up: 0.05 / L });
      p.neck({ left: l * 0.6 }).head({ left: l * 0.5, tilt: l * 0.25 });
      y.jaw(p, Math.max(18 * hold(t, 1.5, 1.6, 1.75, 1.9), 22 * hold(t, 3.3, 3.4, 3.6, 3.75)));
      p.breathe(u * 3, 0.7);
      p.blink(Math.max(blinks(t, 0.6, 2.6, 4.5), 0.9 * duck));
      const s = 0.36, tail = p.skel.roles.tail[0];
      p.scales.set(tail, [s, s, s]);
      snug(p, duck);
      y.after(p);
      const g = place(e, 0, 0, r);
      eggAt(p, g.at, g.q, 122 + 2 * wave(u * 2));
    }),
  };
}

// ---- what they all can wear --------------------------------------------------------------------------------------------------------------------------
/** What stands on the body and does not bend as a lock of hair does: horns, plates, bosses. By the mesh it was drawn into. */
interface Hard { sink: string; from: number; to: number; p: Vector3; tall: boolean }
const HARD = new WeakMap<object, Hard[]>();
const hard = (k: Kit, sink: string, p: Vector3, draw: () => void, tall = false): void => { const from = k.sink(sink).count; draw(); let l = HARD.get(k.mesh); if (!l) HARD.set(k.mesh, (l = [])); l.push({ sink, from, to: k.sink(sink).count, p: p.clone(), tall }); };
/** Horns and bosses that stand where something is worn are left out: `under` says where. The great plates stay (cloth is cut for them) unless `tall`. */
export function clearAway(k: Kit, under: (p: Vector3) => boolean, tall = false): void {
  const own = k.fur;
  for (const h of (own && HARD.get(own)) || []) {
    const s = own!.sinks.get(h.sink);
    if (!s || (h.tall && !tall) || !under(h.p)) continue;
    const n = k.flesh.normal(h.p.x, h.p.y, h.p.z, new Vector3()), q = h.p.clone().addScaledVector(n, -0.03);
    for (let i = h.from; i < h.to; i++) q.toArray(s.pos, i * 3);
  }
}
/** A point no nearer to the skin than `off`. */
export const clearOf = (k: Kit, p: Vector3, off: number, trunk = true): Vector3 => { if (k.flesh.at(p.x, p.y, p.z) >= off) return p; const q = k.flesh.onto(p, trunk); return q.p.addScaledVector(q.n, off); };
/** A ring of its own: round `axis` at `c`, `R` wide and `r` thick. */
export function hoop(k: Kit, channel: string, c: Vector3, axis: Vector3, R: number, r: number | [number, number], skin: Skin, n = 16): void {
  const z = axis.clone().normalize(), x = Math.abs(z.y) > 0.9 ? X.clone() : new Vector3().crossVectors(Y, z).normalize(), y = new Vector3().crossVectors(z, x).normalize(); x.crossVectors(y, z);
  sweep(k.sink(channel), Array.from({ length: n }, (_, i) => c.clone().addScaledVector(x, Math.cos((i / n) * TAU) * R).addScaledVector(y, Math.sin((i / n) * TAU) * R)), () => (typeof r === 'number' ? r : r), skin, { closed: true, cols: 6, up: z });
}
/** Something round stood on a place: a stud, a rivet, a disc. `r` across, `h` high. */
export const stud = (k: Kit, channel: string, q: { p: Vector3; n: Vector3 }, r: number, h: number, skin: Skin, rows = 5): void => ball(k.sink(channel), facingTo(q.p, q.n, [r, r, h]), skin, { rows, cols: 10 });
/** A knuckle bone from `a` to `b`: a shaft with two knobs at each end. */
export function knuckle(k: Kit, channel: string, a: Vector3, b: Vector3, r: number, skin: Skin): void {
  const d = b.clone().sub(a).normalize(), x = Math.abs(d.x) > 0.8 ? new Vector3(0, 0, 1) : new Vector3().crossVectors(d, Z).normalize();
  k.cord(channel, [a, a.clone().lerp(b, 0.5), b], (f) => r * (0.62 + 0.4 * Math.abs(f * 2 - 1) ** 2), skin, { cols: 7 });
  for (const [e, s] of [[a, -1], [b, 1]] as const) for (const q of [-0.62, 0.62]) k.bead(channel, e.clone().addScaledVector(x, q * r).addScaledVector(d, s * r * 0.4), r * 0.92, skin, { rows: 5, cols: 8 });
}
/** A feather hung by its quill: a flat blade with a shaft, and another colour at its end. */
export function plume(k: Kit, channel: string, tip: string, a: Vector3, d: Vector3, side: Vector3, len: number, wide_: number, skin: Skin): void {
  k.lock(a, d, { len, wide: wide_, thick: 0.16, belly: 0.55, points: 6, flat: side, skin, sink: channel, droop: 0.06 });
  k.lock(a.clone().addScaledVector(d, len * 0.62), d, { len: len * 0.44, wide: wide_ * 0.86, thick: 0.24, belly: 0.3, points: 5, flat: side, skin, sink: tip, droop: 0.06 });
}
/** A piece of cloth or hide on the back as a map: places of it by `u` along the body (0 behind, 1 before) and `v` across (-1 its left hem, 0 the spine, 1 the right one), and the way out of it. */
export function chartOf(grid: Vector3[][]): (u: number, v: number, off?: number) => { p: Vector3; n: Vector3 } {
  const R = grid.length - 1, C = grid[0].length - 1, at = (u: number, v: number): Vector3 => { const a = clamp(u, 0, 1) * R, b = clamp((v + 1) / 2, 0, 1) * C, i = Math.min(R - 1, Math.floor(a)), j = Math.min(C - 1, Math.floor(b)), s = a - i, t = b - j; return grid[i][j].clone().lerp(grid[i + 1][j], s).lerp(grid[i][j + 1].clone().lerp(grid[i + 1][j + 1], s), t); };
  return (u, v, off = 0) => { const p = at(u, v), a = at(u + 0.03, v).sub(at(u - 0.03, v)), b = at(u, v + 0.03).sub(at(u, v - 0.03)), n = new Vector3().crossVectors(b, a).normalize(); if (n.dot(new Vector3(-v * Math.sign(at(0.5, -1).x - at(0.5, 1).x), 1 - Math.abs(v) * 0.7, 0)) < 0) n.negate(); return { p: p.addScaledVector(n, off), n }; };
}
/** A lantern that hangs from a hook at `c`: `S` high. Iron, glass and a flame. */
export function lantern(k: Kit, c: Vector3, S: number, skin: Skin, o: { iron: string; glass: string; flame: string }): void {
  const at = (x: number, y: number, z: number) => c.clone().add(new Vector3(x * S, y * S, z * S));
  hoop(k, o.iron, at(0, -0.09, 0), Z, S * 0.075, S * 0.018, skin, 12);
  k.spike(o.iron, [at(0, -0.36, 0), at(0, -0.25, 0), at(0, -0.15, 0)], S * 0.3, skin, { cols: 14, steps: 6, tip: 0.12 });
  for (const [y, r, h] of [[-0.38, 0.31, 0.035], [-0.93, 0.29, 0.05], [-0.99, 0.22, 0.04]] as const) k.bead(o.iron, at(0, y, 0), [r * S, h * S, r * S], skin, { rows: 6, cols: 14 });
  for (let i = 0; i < 4; i++) { const a = (i / 4 + 0.125) * TAU, x = Math.cos(a) * 0.25, z = Math.sin(a) * 0.25; k.cord(o.iron, [at(x, -0.38, z), at(x * 1.06, -0.65, z * 1.06), at(x, -0.93, z)], S * 0.022, skin, { cols: 5 }); }
  k.bead(o.flame, at(0, -0.7, 0), [S * 0.085, S * 0.17, S * 0.085], skin, { rows: 8, cols: 10, warp: (p) => { if (p.y > 0) (p.x *= 1 - 0.75 * p.y), (p.z *= 1 - 0.75 * p.y); } });
  k.bead(o.glass, at(0, -0.65, 0), [S * 0.215, S * 0.275, S * 0.215], skin, { rows: 8, cols: 14 });
}
/** A horn as it was drawn: its line, half its width at the root and how much of that is left at its tip. */
export interface HornLine { c: (f: number) => Vector3; r: number; tip: number; len: number; skin: Skin }
const HORNS = new WeakMap<object, HornLine[]>();
/** A horn of the head or the hide, remembered for what is put on horns (`hornsOf`). */
export function horn(k: Kit, pts: (V3 | Vector3)[], r: number, skin: Skin, o: { cols?: number; steps?: number; flat?: number; tip?: number; up?: Vector3 } = {}): void {
  k.spike('horn', pts, r, skin, o);
  const line = pts.map((p) => (p instanceof Vector3 ? p.clone() : v3(p))), len = line.slice(1).reduce((s, p, i) => s + p.distanceTo(line[i]), 0);
  let l = HORNS.get(k.mesh); if (!l) HORNS.set(k.mesh, (l = []));
  l.push({ c: curve(line), r, tip: o.tip ?? 0.08, len, skin });
}
export const hornsOf = (k: Kit): HornLine[] => (k.fur && HORNS.get(k.fur)) || [];
/** A flower: a ring of petals that open towards `n`, and its heart. `r` half its width. */
export function bloom(k: Kit, p: Vector3, n: Vector3, r: number, petal: string, heart: string, skin: Skin, petals = 6): void {
  const x = new Vector3().crossVectors(Math.abs(n.y) > 0.9 ? X : Y, n).normalize(), y = new Vector3().crossVectors(n, x);
  for (let i = 0; i < petals; i++) { const a = (i / petals) * TAU, d = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), z = n.clone().addScaledVector(d, -0.55).normalize(), m = new Matrix4().makeBasis(new Vector3().crossVectors(z, d).normalize(), d.clone().addScaledVector(z, -d.dot(z)).normalize(), z).scale(new Vector3(r * 0.36, r * 0.52, r * 0.1)).setPosition(p.clone().addScaledVector(d, r * 0.52).addScaledVector(n, r * 0.2)); ball(k.sink(petal), m, skin, { rows: 4, cols: 7 }); }
  ball(k.sink(heart), facingTo(p.clone().addScaledVector(n, r * 0.2), n, [r * 0.27, r * 0.27, r * 0.2]), skin, { rows: 4, cols: 8 });
}
/** A round bell that hangs from `c`: `r` half its width. */
export function jingle(k: Kit, c: Vector3, r: number, skin: Skin, metal: string, dark: string): void {
  hoop(k, metal, c.clone().add(new Vector3(0, -r * 0.12, 0)), X, r * 0.3, r * 0.1, skin, 8);
  const m = c.clone().add(new Vector3(0, -r * 1.3, 0));
  k.bead(metal, m, r, skin, { rows: 7, cols: 12 }); hoop(k, metal, m, Y, r * 1.0, r * 0.11, skin, 14);
  k.bead(dark, m.clone().add(new Vector3(0, -r * 0.62, 0)), [r * 0.72, r * 0.42, r * 0.17], skin, { rows: 5, cols: 8 });
}
/** A tassel that hangs from `c`: a knot and a brush of threads, `len` long. */
export function tassel(k: Kit, c: Vector3, len: number, skin: Skin, knot: string, thread: string): void {
  k.bead(knot, c.clone().add(new Vector3(0, -len * 0.12, 0)), len * 0.13, skin, { rows: 5, cols: 8 });
  k.bead(thread, c.clone().add(new Vector3(0, -len * 0.6, 0)), [len * 0.2, len * 0.42, len * 0.2], skin, { rows: 7, cols: 10, warp: (p) => { const f = (1 - p.y) / 2, a = Math.atan2(p.z, p.x), w = lerp(0.55, 1.15, f) * (1 + 0.14 * Math.cos(a * 5)); p.x *= w; p.z *= w; if (p.y < 0) p.y = Math.max(p.y * 1.4, -1); } });
}
/** What a seat is made of, by channel. */
export interface Tack { pad: string; trim: string; leather: string; dark: string; brass: string; iron: string }
export interface Seat { S: (x: number, y: number, z: number) => Vector3; skin: Skin; r: number; t: number; top: Vector3; up: Vector3; ahead: Vector3; z0: number; z1: number; low: number; pad: Vector3[][] }
/**
 * A saddle on a back at `z`, for something `r` across: a felt pad, leather flaps, a hollow seat with a cantle and a grip,
 * a girth with a buckle on each side and stirrups. It lies in the slope of the back. The rider's place (`rider`) is in it.
 */
export function seat(k: Kit, z: number, r: number, m: Tack, o: { long?: number; reach?: number; tall?: boolean; girth?: Vector3; grip?: boolean; high?: number } = {}): Seat {
  const long = o.long ?? 1, t = r * 0.055, z0 = z - r * 1.05 * long, z1 = z + r * 0.9 * long, reach = r * (o.reach ?? 1.5), top0 = (v: number) => backBetween(k, v, v + 0.001, 2).map((p) => k.flesh.hit(p, Y, 2, true) ?? v3(p))[0];
  const a = top0(z - r * 0.45), b = top0(z + r * 0.4), ahead = b.clone().sub(a).setX(0).normalize(), up = new Vector3(0, ahead.z, -ahead.y), hem = top0(z).y - reach * 0.9;
  clearAway(k, (p) => p.z > z0 - t && p.z < z1 + t && p.y > hem, true);
  const pad = k.cover(m.pad, backBetween(k, z0, z1), { reach, over: true, off: t * 0.6, thick: t, rows: 16, cols: 28, hem: m.trim }), C = pad[0].length - 1;
  k.cover(m.leather, backBetween(k, z - r * 0.62 * long, z + r * 0.6 * long), { reach: (f) => reach * (0.72 + 0.12 * Math.sin(Math.PI * f)), over: true, off: t * 1.9, thick: t * 0.7, rows: 10, cols: 24, hem: m.dark });
  const row_ = pad[Math.round((pad.length - 1) * clamp((z - z0) / (z1 - z0), 0, 1))], top = row_[C / 2].clone().addScaledVector(up, t * 1.4), skin = k.trunkAt(row_[C / 2]), L = r * 0.64, S = (x: number, y: number, q: number) => top.clone().addScaledVector(X, x * r).addScaledVector(up, y * r).addScaledVector(ahead, q * L), turn: V3 = [Math.atan2(-ahead.y, ahead.z) / D, 0, 0], H = o.high ?? 1;
  // the seat: hollow in the middle, a high cantle behind, a grip before
  k.bead(m.leather, S(0, 0.09, 0), [r * 0.42, r * 0.14, L], skin, { rows: 12, cols: 22, turn, warp: (p) => { const h = p.z < 0 ? 2.7 * H * Math.pow(-p.z, 3) : 1.6 * Math.pow(p.z, 4); p.x *= 1 - 0.24 * Math.max(0, p.z); p.y = p.y * (p.y > 0 ? 1 : 0.6) + (p.y > -0.2 ? h : h * 0.4) - 0.95 * p.x * p.x * (p.y > 0 ? 1 : 1.5); } });
  k.cord(m.dark, [S(-0.36, 0.2, -0.82), S(-0.22, 0.1 + 0.32 * H, -0.95), S(0, 0.12 + 0.37 * H, -0.99), S(0.22, 0.1 + 0.32 * H, -0.95), S(0.36, 0.2, -0.82)], r * 0.052, skin);
  for (const x of [-0.24, 0, 0.24]) k.bead(m.brass, S(x, 0.03 + 0.27 * H * (1 - 0.6 * x * x * 6), -0.86 - 0.05), r * 0.028, skin, { rows: 5, cols: 8 });
  if (o.grip !== false) { k.cord(m.dark, [S(-0.17, 0.16, 0.86), S(-0.15, 0.4, 0.98), S(0, 0.5, 1.03), S(0.15, 0.4, 0.98), S(0.17, 0.16, 0.86)], r * 0.042, skin); k.cord(m.trim, [S(-0.09, 0.47, 1.01), S(0, 0.5, 1.03), S(0.09, 0.47, 1.01)], r * 0.056, skin); }
  k.anchor('rider', { bone: k.skel.names[0], at: S(0, 0.24, -0.05), up, ahead, r: r * 0.42 });
  // the girth over the flaps
  const g = o.girth ?? k.need('girth').at, low = Math.min(...pad.map((q) => Math.min(q[0].y, q[C].y))), gz = o.girth ? ahead : Z, s = k.strap(m.dark, g, gz, { wide: r * 0.19, thick: t * 0.9, off: (p) => t * (p.y > low + r * 0.05 ? 3 : 0.5), lie: true }), n = s.length;
  k.sides((q) => {
    const e = s[Math.round(n * (q > 0 ? 0.3 : 0.7))]; buckle(k, m.brass, { p: e.p.clone().addScaledVector(e.n, t * 0.4), n: e.n }, r * 0.24, new Vector3().crossVectors(gz, e.n), k.trunkAt(e.p));
    // a stirrup: a leather that comes out from under the seat, and an iron at its end
    const at = (y: number, off: number) => { const c = top.clone().addScaledVector(up, y * r).addScaledVector(ahead, -0.05 * r), p = k.flesh.hit([0, c.y, c.z], [q, 0, 0], 2, true); return new Vector3(q * ((p ? Math.abs(p.x) : r) + off), c.y, c.z); }, p0 = S(0.3 * q, 0.06, -0.05), p1 = at(-0.5, t * 4), p2 = at(-0.95, t * 3.6), wideAt = Math.max(Math.abs(p2.x), Math.abs(p1.x)), p3 = new Vector3(q * wideAt, top.y - r * 1.5, p2.z), I = r * 0.17, c = p3.clone().add(new Vector3(q * 0.002, -I, 0));
    k.cord(m.dark, [p0, p1, new Vector3(q * wideAt, p2.y, p2.z), p3], [t * 0.45, r * 0.065], skin, { up: new Vector3(q, 0.3, 0), cols: 6 });
    k.bead(m.brass, p1.clone().lerp(p2, 0.45).setX(q * (wideAt + t * 0.5)), [t * 0.6, r * 0.075, r * 0.085], skin, { rows: 5, cols: 8 });
    sweep(k.sink(m.iron), [[0, 1], [0.6, 0.75], [0.92, 0.1], [0.95, -0.72], [0, -0.82], [-0.95, -0.72], [-0.92, 0.1], [-0.6, 0.75]].map(([u, v]) => new Vector3(c.x, c.y + v * I, c.z + u * I)), r * 0.024, skin, { closed: true, cols: 6 });
    box(k.sink(m.iron), new Matrix4().makeTranslation(c.x, c.y - 0.8 * I, c.z), [r * 0.13, r * 0.035, I * 1.75], skin);
  });
  return { S, skin, r, t, top, up, ahead, z0, z1, low, pad };
}
/** The head's own outline round both jaws at `z`: from the top round by the left, `off` out from it. For what is strapped round a snout: it keeps to both jaws as they open. */
export function muzzleRing(b: Head, z: number, off: number, n = 28, tiltBy = 0): { p: Vector3; n: Vector3; low: number }[] {
  const at = (i: number): V3 => { const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a), e = 2 / 2.35, zz = z + tiltBy * c, u = wide(b.skull.top, zz), l = wide(b.skull.low, zz), w = lerp(l.w, u.w, smoothstep(-0.5, 0.3, c)), x = Math.sign(s) * w * Math.pow(Math.abs(s), e); return c >= 0 ? b.H(x, u.y + u.up * Math.pow(c, e), zz) : (() => { const o = b.J(x, l.y - l.dn * Math.pow(-c, e), zz); return o; })(); };
  const P_ = Array.from({ length: n }, (_, i) => v3(at(i))), m = P_.reduce((q, p) => q.add(p), new Vector3()).multiplyScalar(1 / n);
  return P_.map((p, i) => { const d = P_[(i + 1) % n].clone().sub(P_[(i + n - 1) % n]), o = new Vector3().crossVectors(d, Z); if (o.dot(p.clone().sub(m)) < 0) o.negate(); o.normalize(); return { p: p.clone().addScaledVector(o, off), n: o, low: smoothstep(0.12, -0.25, Math.cos((i / n) * TAU)) }; });
}
const KIN = ['tyrant', 'longneck', 'hornface'];
const ofLegs = (k: Kit, f: number): { p: Vector3; d: Vector3; r: number; bone: string; of: ReturnType<Kit['only']>; side: number }[] => k.skel.legs.map((l) => {
  const b = l.bones[l.bones.length - 1], a = v3(k.j(b)), e = v3(k.j(l.toe)), p = e.clone().lerp(a, f), d = a.clone().sub(e).normalize(), of = k.only(...l.bones, l.toe), q = k.ring(p, d, 10, 0, true, { of }).map((g) => g.p.distanceTo(p)).sort((u, v) => u - v);
  return { p, d, r: (q[4] + q[5]) / 2, bone: b, of, side: l.side };
});
registerWear(
  {
    id: 'tyrant-bones', label: 'Bone collar', about: 'Knuckle bones, teeth and feathers knotted on a red cord. Every one of them has a story, and it tells them all at once.', slot: 'neck', for: KIN,
    channels: { cord: { kind: 'braid', color: '#8c2f2a' }, bone: { kind: 'plastic', color: '#efe4c8' }, feather: { kind: 'cloth', color: '#2f7f86' }, tip: { kind: 'cloth', color: '#f0b04a' }, knot: { kind: 'leather', color: '#5c3524' } },
    build(k) {
      const a = k.collar(), r = a.r, t = r * 0.075, s = k.strap('cord', a.at, a.ahead, { wide: r * 0.15, thick: t, round: true, lie: true, skin: k.neckAt }), n = s.length;
      for (let i = -5; i <= 5; i++) {
        const q = s[(Math.round((0.5 + i * 0.058) * n) + n) % n], skin = k.neckAt(q.p), root = q.p.clone().addScaledVector(q.n, -t * 0.2), way = new Vector3(0, -1, 0).addScaledVector(q.n, 0.18).addScaledVector(a.ahead, -0.12 * Math.sign(a.ahead.y + 0.2)).normalize(), side = new Vector3().crossVectors(way, q.n).normalize(), len = r * (0.78 - 0.055 * Math.abs(i)), end = clearOf(k, root.clone().addScaledVector(way, len), r * 0.09), d = end.clone().sub(root).normalize();
        k.bead('knot', q.p, r * 0.07, skin, { rows: 6, cols: 8 });
        if (i % 2 === 0) knuckle(k, 'bone', root.clone().addScaledVector(d, len * 0.16), end, r * 0.062, skin);
        else if (Math.abs(i) === 3) k.spike('bone', [root, root.clone().addScaledVector(d, len * 0.4).addScaledVector(q.n, r * 0.05), root.clone().addScaledVector(d, len * 0.75).addScaledVector(q.n, -r * 0.02)], r * 0.09, skin, { cols: 8, steps: 5 });
        else plume(k, 'feather', 'tip', root.clone().addScaledVector(q.n, r * 0.04), d, side, len * 1.05, r * 0.1, skin);
      }
    },
  },
  {
    id: 'tyrant-tailrings', label: 'Tail rings', about: 'Three broad rings of beaten brass, riveted, and a drop of turquoise from each. It hears itself coming.', slot: 'tail', for: KIN,
    channels: { brass: { kind: 'metal', color: '#c9973f' }, dark: { kind: 'metal', color: '#6b4a26' }, stone: { kind: 'plastic', color: '#3fa6a0' } },
    build(k) {
      for (const [f, z] of [[0.14, 1], [0.27, 0.94], [0.39, 0.86]] as const) {
        const t = k.tail(f), W = t.r * 0.62 * z, h = t.r * 0.1; clearAway(k, (p) => Math.abs(p.clone().sub(t.p).dot(t.d)) < W * 0.62 && p.distanceTo(t.p) < t.r * 2.5);
        const s = k.strap('brass', t.p, t.d, { wide: W, thick: h, of: t.of, limbs: true, lie: true, skin: () => t.skin }), n = s.length;
        for (const e of [-1, 1]) sweep(k.sink('dark'), s.map((q) => q.p.clone().addScaledVector(t.d, e * W * 0.47)), h * 0.62, t.skin, { closed: true, cols: 6 });
        for (let i = 0; i < 10; i++) { const q = s[Math.round((i / 10) * n) % n]; if (i !== 5) stud(k, i % 2 ? 'dark' : 'stone', q, t.r * (i % 2 ? 0.06 : 0.1), h * 0.9, t.skin); }
        const low = s[n >> 1], c = low.p.clone().add(new Vector3(0, -t.r * 0.16, 0));
        hoop(k, 'dark', c, t.d, t.r * 0.11, t.r * 0.028, t.skin, 12);
        k.bead('stone', c.clone().add(new Vector3(0, -t.r * 0.32, 0)), [t.r * 0.11, t.r * 0.21, t.r * 0.11], t.skin, { rows: 8, cols: 10, warp: (p) => { if (p.y > 0) (p.x *= 1 - 0.65 * p.y), (p.z *= 1 - 0.65 * p.y); } });
      }
    },
  },
  {
    id: 'tyrant-lantern', label: 'Tail lantern', about: 'A lantern on an iron crook, strapped where the tail is steadiest: for whoever walks behind.', slot: 'tail', for: KIN,
    channels: { strap: { kind: 'leather', color: '#6b3d26' }, iron: { kind: 'metal', color: '#4c4f55' }, brass: { kind: 'metal', color: '#c9973f' }, glass: { kind: 'glass', color: '#ffd98a', opacity: 0.32 }, flame: { kind: 'glow', color: '#ffb340' } },
    build(k) {
      const t = k.tail(0.42), big = k.tail(0.1).r, W = big * 0.42, tops: Vector3[] = [];
      for (const e of [-1, 1]) {
        const p = t.p.clone().addScaledVector(t.d, e * big * 0.5), s = k.strap('strap', p, t.d, { wide: W * 0.7, thick: big * 0.075, of: t.of, limbs: true, lie: true, skin: () => t.skin }), q = s[Math.round(s.length * 0.27)];
        buckle(k, 'brass', { p: q.p.clone().addScaledVector(q.n, big * 0.02), n: q.n }, W * 0.62, new Vector3().crossVectors(t.d, q.n), t.skin);
        tops.push(s[0].p.clone());
      }
      // a foot of iron over both straps, the crook that grows from it, and the lantern under its curl
      const up = new Vector3(0, 1, 0), S = big * 1.75, m = tops[0].clone().lerp(tops[1], 0.5), C = (y: number, z: number) => m.clone().addScaledVector(up, y * S).addScaledVector(Z, z * S);
      k.cord('iron', [tops[1].clone().addScaledVector(Z, W * 0.3), m.clone().addScaledVector(up, big * 0.05), tops[0].clone().addScaledVector(Z, -W * 0.3)], [big * 0.05, big * 0.2], t.skin, { up, cols: 8 });
      k.cord('iron', [C(0, 0.12), C(0.62, 0.2), C(1.2, 0.17), C(1.46, -0.08), C(1.4, -0.36), C(1.27, -0.4)], (f) => S * (0.05 - 0.02 * f), t.skin, { cols: 8 });
      k.cord('iron', [C(0.55, 0.19), C(0.86, -0.02), C(1.38, -0.16)], S * 0.024, t.skin, { cols: 6 });
      lantern(k, C(1.33, -0.38), S * 1.02, t.skin, { iron: 'iron', glass: 'glass', flame: 'flame' });
    },
  },
  {
    id: 'tyrant-cloth', label: 'Painted hide', about: 'A hide over the back with the whole hunt on it in ochre and soot: hands, herds, the sun, and somebody running.', slot: 'body', for: KIN,
    channels: { hide: { kind: 'leather', color: '#e0c696' }, hem: { kind: 'braid', color: '#7a4a2c' }, ochre: { kind: 'cloth', color: '#b04a26' }, soot: { kind: 'cloth', color: '#3a2a26' }, strap: { kind: 'leather', color: '#5c3524' }, bone: { kind: 'plastic', color: '#efe4c8' } },
    build(k) {
      const g = k.need('girth'), hips = k.j(k.skel.roles.back[k.skel.roles.back.length - 1])[2], two = k.skel.legs.length < 4, z1 = g.at.z + g.r * (two ? 0.7 : 0.45), z0 = lerp(hips, g.at.z, 0.12), t = g.r * 0.05, wide_ = g.r * (two ? 1.28 : 1.75), line = backBetween(k, z0, z1), grid = k.cover('hide', line, { reach: (f) => wide_ * (two ? lerp(0.82, 1, smoothstep(0, 0.6, f)) : 1), over: true, off: t * 0.6, thick: t, hem: 'hem', rows: 22, cols: 34 }), at = chartOf(grid), L = z1 - z0, w = g.r * 0.034, ln = 1 / L, ac = 1 / wide_, us = (g.at.z - z0) / L, back = us - (g.r * 0.12) / L;
      clearAway(k, (p) => p.z > z0 - t && p.z < z1 + t && p.y > Math.min(...grid.map((r) => Math.min(r[0].y, r[r.length - 1].y))));
      // a drawing of so many lines, put at a place of the hide, so big: x ahead, y up the flank
      const draw = (ch: string, u: number, v: number, big: number, lines: [number, number][][], fat = 1) => { const s = Math.sign(v) || 1; for (const l of lines) k.cord(ch, l.map(([x, y]) => at(u + x * big * ln, v - s * y * big * ac, t * 0.12).p), [t * 0.22, w * fat * Math.min(1, 0.25 + (big / g.r) * 1.5)], undefined, { up: at(u, v).n, cols: 5 }); };
      const beast: [number, number][][] = [[[-0.5, 0.1], [-0.2, 0.2], [0.2, 0.16], [0.42, 0.3], [0.62, 0.22]], [[-0.36, 0.14], [-0.4, -0.3]], [[-0.24, 0.16], [-0.18, -0.3]], [[0.16, 0.14], [0.1, -0.3]], [[0.28, 0.18], [0.38, -0.28]], [[0.46, 0.32], [0.4, 0.62], [0.56, 0.74]], [[-0.5, 0.1], [-0.66, -0.08]]];
      const man: [number, number][][] = [[[0, 0.5], [0, 0.05]], [[0, 0.05], [-0.2, -0.32]], [[0, 0.05], [0.24, -0.26]], [[-0.24, 0.2], [0, 0.4], [0.3, 0.5]], [[0.32, 0.12], [0.3, 0.5], [0.3, 0.86]]];
      const spiral = [Array.from({ length: 14 }, (_, i) => [Math.cos(i * 0.9) * (0.08 + i * 0.034), Math.sin(i * 0.9) * (0.08 + i * 0.034)] as [number, number])], q = wide_ / 1.75;
      k.sides((s) => {
        draw('soot', back * 0.72, 0.6 * s, Math.min(q * 0.62, L * back * 0.34), beast, 1.5); draw('ochre', back * 0.24, 0.68 * s, Math.min(q * 0.46, L * back * 0.27), beast, 1.4);
        const front = (1 + us) / 2 + 0.035, mb = Math.min(q * 0.42, L * (1 - us) * 0.8);
        draw('soot', front, 0.6 * s, mb, man, 1.2);
        k.bead('soot', at(front, (0.6 - 0.62 * mb * ac) * s, t * 0.15).p, [w * 1.5, w * 1.5, w * 1.5], k.skinAt(at(front, 0.5 * s).p), { rows: 5, cols: 8 });
        draw('ochre', front, 0.24 * s, mb * 0.5, spiral, 1.2);
        // the sun, and a hand: a palm and five fingers
        const sun = back * 0.3, palm = back * 0.8, c = at(sun, 0.26 * s, t * 0.05); stud(k, 'ochre', c, q * 0.085, t * 0.5, k.skinAt(c.p));
        for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; draw('ochre', sun, 0.26 * s, q, [[[Math.cos(a) * 0.12, Math.sin(a) * 0.12], [Math.cos(a) * 0.2, Math.sin(a) * 0.2]]]); }
        const h = at(palm, 0.22 * s, t * 0.05); stud(k, 'ochre', h, q * 0.075, t * 0.5, k.skinAt(h.p));
        for (const a of [-62, -24, 0, 24, 48]) draw('ochre', palm, 0.22 * s, q, [[[Math.sin(a * D) * 0.06, Math.cos(a * D) * 0.06], [Math.sin(a * D) * (a === -62 ? 0.14 : 0.18), Math.cos(a * D) * (a === -62 ? 0.14 : 0.18)]]], 1.5);
        for (let i = 0; i < 16; i++) { const d = at((i + 0.5) / 16, 0.905 * s, t * 0.05); stud(k, i % 2 ? 'soot' : 'ochre', d, w * 1.1, t * 0.4, k.skinAt(d.p)); }
      });
      // a girth, held by two toggles of bone
      const st = k.strap('strap', g.at, g.ahead, { wide: g.r * 0.17, thick: t, off: (p) => t * (p.y > g.at.y - g.r * 0.5 ? 2.2 : 0.6), lie: true }), n = st.length;
      for (const e of [0.34, 0.66]) { const p = st[Math.round(n * e)]; knuckle(k, 'bone', p.p.clone().addScaledVector(g.ahead, -g.r * 0.14).addScaledVector(p.n, t * 0.7), p.p.clone().addScaledVector(g.ahead, g.r * 0.14).addScaledVector(p.n, t * 0.7), g.r * 0.05, k.trunkAt(p.p)); }
    },
  },
  {
    id: 'tyrant-warpaint', label: 'War paint', about: 'Bars of white and ochre over the ribs, rings round the tail and the neck, laid on with four fingers.', slot: 'body', for: KIN,
    channels: { white: { kind: 'cloth', color: '#f3ead2' }, red: { kind: 'cloth', color: '#b5382c' } },
    build(k) {
      const L = new Line(k.skel, (n) => (/Neck|Head|Tail/.test(n) ? 0 : 0.04)), { at } = L, chest = at.Chest ?? 0.1, hips = at.Hips ?? -0.15, long = chest - hips, n1 = at.Neck1, tail = at.Tail2 ?? hips - 0.15, W = Math.max(long * 0.055, k.need('girth').r * 0.1), rough = (p: Vector3) => 0.35 * W * (noise(p.x * 1.4, p.y * 1.4, p.z, 0.03, 4) - 0.5);
      // (as deep inside a bar as a place is: the bars lean back as they go down, and run out in points)
      const bar = (p: Vector3, s0: number, lean_: number, to: number, w: number) => { const a = L.on(p.x, p.y, p.z), low = clamp((a.round - to) / 46, -1, 1); return Math.min(w * Math.min(1, 0.25 + low * 1.4) - Math.abs(a.s - s0 + lean_ * long * (62 - a.round) / 90) + rough(p), (74 - a.round) * 0.0012); };
      const body = (p: string) => p === 'trunk' || p === 'neck' || p === 'tail', ring = (p: Vector3, s0: number, w: number) => w - Math.abs(L.on(p.x, p.y, p.z).s - s0) + rough(p);
      k.shell('white', 0.0016, (p, part) => (body(part) ? Math.max(...[0.86, 0.6, 0.34].map((f) => bar(p, hips + f * long, 0.12, -22, W)), ring(p, lerp(tail, L.from, 0.18), W * 0.7)) : -1), { press: false });
      k.shell('red', 0.0016, (p, part) => (body(part) ? Math.max(...[0.73, 0.47].map((f) => bar(p, hips + f * long, 0.12, -8, W * 0.72)), ring(p, tail, W * 0.8), ring(p, lerp(n1, at.Head, 0.42), W * 0.75)) : -1), { press: false });
    },
  },
  {
    id: 'tyrant-anklets', label: 'Anklets', about: 'Twisted bark cord round every ankle, with teeth and painted beads. They were loose teeth.', slot: 'feet', for: KIN,
    channels: { cord: { kind: 'braid', color: '#8a6238' }, bead: { kind: 'plastic', color: '#c8452e' }, blue: { kind: 'plastic', color: '#2f8f94' }, tooth: { kind: 'plastic', color: '#efe4c8' } },
    build(k) {
      for (const l of ofLegs(k, 0.56)) {
        const R = l.r, skin = k.on(l.bone);
        let s: { p: Vector3; n: Vector3 }[] = [];
        for (const [o, z] of [[-0.24, 1], [0.0, 1.08], [0.24, 1]] as const) { const q = k.strap('cord', l.p.clone().addScaledVector(l.d, o * R), l.d, { wide: R * 0.26, thick: R * 0.14 * z, round: true, limbs: true, of: l.of, skin: () => skin, cols: 20 }); if (o === 0) s = q; }
        const n = s.length, out = s.reduce((m, q, i) => (q.p.x * l.side > s[m].p.x * l.side ? i : m), 0);
        for (let i = -4; i <= 4; i++) {
          const q = s[(out + Math.round(i * n * 0.075) + n * 4) % n];
          if (i % 2) { const a = q.p.clone().addScaledVector(l.d, -R * 0.1), e = a.clone().addScaledVector(l.d, -R * 0.72).addScaledVector(q.n, R * 0.16); k.spike('tooth', [a, a.clone().lerp(e, 0.5).addScaledVector(q.n, R * 0.1), e], R * 0.15, skin, { cols: 7, steps: 4 }); }
          else stud(k, i % 4 ? 'blue' : 'bead', { p: q.p, n: q.n }, R * 0.19, R * 0.16, skin, 6);
        }
      }
    },
  },
  {
    id: 'tyrant-eggshell', label: 'Eggshell hat', about: 'The half of the egg that was on top. Nobody has had the heart to say anything.', slot: 'head', for: KIN,
    channels: { shell: { kind: 'plastic', color: '#f1e6cc' }, inside: { kind: 'plastic', color: '#fbf5e4' }, spot: { kind: 'plastic', color: '#8fa89a' }, leaf: { kind: 'cloth', color: '#5f9a44' } },
    build(k) {
      const a = k.crown(), R = a.r * 1.12, H = R * 1.24 + a.dome * 0.5, skin = k.on(a.bone), cols = 44, m = a.m.clone().multiply(new Matrix4().makeRotationZ(-0.1)).multiply(new Matrix4().makeRotationX(-0.08)), jag = (q: number) => -0.1 + 0.2 * tri(q * 6 + 0.15) + 0.13 * tri(q * 11 + 0.4), at = (v: number, q: number, z: number) => { const y0 = jag(q), y = lerp(y0, 1, v), w = Math.sqrt(Math.max(0, 1 - (y < 0 ? 0.2 * y * y : y * y * 0.985))) * (1 - 0.08 * Math.max(0, y)); return new Vector3(Math.sin(q * TAU) * w * R * z, y * H * (z > 0.99 ? 1 : 0.965), Math.cos(q * TAU) * w * R * z).applyMatrix4(m); };
      const c = new Vector3(0, H * 0.3, 0).applyMatrix4(m);
      for (const [sink, z, g] of [['shell', 1, 1], ['inside', 0.945, -1]] as const) {
        const rows = 10, P = new Float32Array((rows + 1) * cols * 3), N = new Float32Array(P.length);
        for (let i = 0; i <= rows; i++) for (let j = 0; j < cols; j++) { const p = at(Math.sin((i / rows) * Math.PI * 0.5), j / cols, z), o = (i * cols + j) * 3; P.set([p.x, p.y, p.z], o); N.set([(p.x - c.x) * g, (p.y - c.y) * g, (p.z - c.z) * g], o); }
        addGrid(k.sink(sink), rows + 1, cols, P, () => skin, { closed: true, hint: N });
      }
      sweep(k.sink('inside'), Array.from({ length: cols }, (_, j) => at(0, j / cols, 0.975)), R * 0.03, skin, { closed: true, cols: 5 });
      for (let i = 0; i < 15; i++) { const v = 0.22 + 0.62 * hash(i * 2.7), q = hash(i * 4.9), p = at(v, q, 1.004), n = p.clone().sub(c).normalize(), r = R * (0.05 + 0.09 * hash(i * 7.1) ** 2); ball(k.sink('spot'), facingTo(p, n, [r, r * (0.7 + 0.5 * hash(i)), r * 0.12]), skin, { rows: 4, cols: 8 }); }
      const top = at(0.97, 0.1, 1);
      k.lock(top, new Vector3(0.5, 0.7, 0.3), { len: R * 0.62, wide: R * 0.17, thick: 0.2, belly: 0.5, droop: 0.35, points: 6, skin, sink: 'leaf', flat: X });
      k.cap();
    },
  },
);
