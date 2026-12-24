import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, sweep } from '../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../core/math';
import { box, cyl, lathe, sheet, xf } from '../core/prims';
import type { Flesh } from './flesh';
import { curve, EyeOptions, Kit, RingPoint, v3 } from './kit';
import { noise, Spot } from './paint';
import { APose } from './pose';
import type { Skel, V3 } from './skel';
import type { AnimalClip, ClipContext, ClipKind, Traits } from './types';

/** What the rabbit and the kangaroo share: how a leap goes up and comes down, long feet that roll off the ground, arms and tails put where they are wanted, and a few ways to draw cloth. */
export const D = Math.PI / 180;
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
export const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });

// ---- where things are in a pose -----------------------------------------------------------------------------------------------------------------
const LEN = new WeakMap<Skel, number>();
/** The leg length the poses of a skeleton go by, as the solver has it. */
export const legOf = (s: Skel): number => { let l = LEN.get(s); if (!l) LEN.set(s, (l = s.legs.reduce((a, g) => a + s.at[s.index[g.bones[0]]].y - s.at[s.index[g.toe]].y, 0) / s.legs.length)); return l; };
/** Where a bone's joint is and how it lies, by what the pose has turned so far (what the solver does later, lying down and stooping, is not in it). */
export function bone(p: APose, name: string): { p: Vector3; q: Quaternion } {
  const s = p.skel, line: number[] = [], L = legOf(s), none = new Quaternion();
  for (let i = s.index[name]; i >= 0; i = s.parent[i]) line.unshift(i);
  const q = new Quaternion().setFromAxisAngle(Y, p.left * D).multiply(new Quaternion().setFromAxisAngle(X, -p.up * D)).multiply(new Quaternion().setFromAxisAngle(Z, p.roll * D)).multiply(p.turns.get(s.names[line[0]]) ?? none), at = s.at[line[0]].clone().add(new Vector3(p.x * L, p.y * L, p.z * L));
  for (let k = 1; k < line.length; k++) {
    at.add(s.at[line[k]].clone().sub(s.at[line[k - 1]]).applyQuaternion(q));
    q.multiply(p.turns.get(s.names[line[k]]) ?? none);
  }
  return { p: at, q };
}
/** Where a point that rides on a bone is; `at` is where it is as the animal is modelled. */
export function point(p: APose, name: string, at: V3 | Vector3): Vector3 {
  const b = bone(p, name);
  return v3(at).sub(p.skel.at[p.skel.index[name]]).applyQuaternion(b.q).add(b.p);
}
/** A bone turned to where the world wants it, `k` of the way, whatever the bones before it do: round to its left, up, and tilted (its left side up). */
export function aim(p: APose, name: string, k: number, left: number, up: number, tilt = 0): void {
  if (!p.skel.has(name)) return;
  const i = p.skel.parent[p.skel.index[name]], q = bone(p, p.skel.names[i]).q.invert().multiply(new Quaternion().setFromAxisAngle(Y, left * D)).multiply(new Quaternion().setFromAxisAngle(X, -up * D)).multiply(new Quaternion().setFromAxisAngle(Z, tilt * D));
  p.turns.set(name, (p.turns.get(name) ?? new Quaternion()).clone().slerp(q, k));
}
/** The trunk turned nose up by so many degrees about a joint of its own, which stays where it is: the hips of one that sits up. */
export function tilt(p: APose, deg: number, about = 'Hips'): void {
  const a = bone(p, about).p, L = legOf(p.skel);
  p.up += deg;
  const b = bone(p, about).p;
  p.y += (a.y - b.y) / L;
  p.z += (a.z - b.z) / L;
}
/** A foot (or a hand) brought to a place in the world, `k` of the way from where the pose has it. */
export function put(p: APose, id: string, at: Vector3, k = 1): void {
  const l = p.skel.legs.find((q) => q.id === id)!, r = p.skel.at[p.skel.index[l.toe]], L = legOf(p.skel), g = p.legs[id];
  g.ahead = lerp(g.ahead, (at.z - r.z) / L, k);
  g.up = lerp(g.up, (at.y - r.y) / L, k);
  g.out = lerp(g.out, ((at.x - r.x) * l.side) / L, k);
}
/**
 * An arm, which goes with the trunk and not with the ground: its hand held to the chest's own space, so many leg lengths
 * out, up and ahead of where it hangs as modelled. Called when the trunk is where it is going to be.
 */
export function arm(p: APose, id: string, o: { out?: number; up?: number; ahead?: number; hang?: number; curl?: number; splay?: number; flex?: number } = {}, on = 'Chest'): void {
  const l = p.skel.legs.find((q) => q.id === id)!, r = p.skel.at[p.skel.index[l.toe]].clone(), L = legOf(p.skel);
  r.add(new Vector3((o.out ?? 0) * l.side * L, (o.up ?? 0) * L, (o.ahead ?? 0) * L));
  put(p, id, point(p, on, r));
  Object.assign(p.legs[id], { flat: 0, curl: o.curl ?? 0, splay: o.splay ?? 0, flex: o.flex ?? 0 });
}
/** The body let down (or up) until the lowest of some points of it lies on the ground, `k` of the way: [bone, where it is as modelled]. */
export function settle(p: APose, k: number, pts: [string, V3][], over = 0): void {
  const low = Math.min(...pts.map(([b, at]) => point(p, b, at).y));
  p.y += ((over * legOf(p.skel) - low) / legOf(p.skel)) * k;
}

const SPAN = new WeakMap<Skel, Record<string, number>>();
/** How far a leg of a skeleton is from its hip to the ball of its foot when it is all but straight. */
const span = (s: Skel, id: string): number => { let m = SPAN.get(s); if (!m) SPAN.set(s, (m = Object.fromEntries(s.legs.map((l) => { const j = [...l.bones, l.toe].map((b) => s.at[s.index[b]]); return [l.id, 0.985 * j.slice(1).reduce((a, v, i) => a + v.distanceTo(j[i]), 0)]; })))); return m[id]; };
/** Where the first joint of a leg is: the shoulder blade goes a little with the foot, as the solver has it. */
function root(p: APose, l: Skel['legs'][number]): Vector3 {
  if (!l.blade) return bone(p, l.bones[0]).p;
  const s = p.skel, b = bone(p, l.blade), g = p.legs[l.id];
  return s.at[s.index[l.bones[0]]].clone().sub(s.at[s.index[l.blade]]).applyAxisAngle(X, -clamp(g.ahead * 26 * (1 - g.free), -18, 18) * D).applyQuaternion(b.q).add(b.p);
}
/** The forehand let down (`most` degrees) about the hips until the paws that stand (`up` nought) are within reach: a chest does not rise further than its arms are long. */
export function lean(p: APose, most = 40): void {
  const s = p.skel, L = legOf(s), fore = s.legs.filter((l) => l.kind === 'fore'), was = [p.up, p.y, p.z], lack = (deg: number): number => {
    [p.up, p.y, p.z] = was;
    if (deg) tilt(p, -deg);
    return Math.max(...fore.map((l) => { const g = p.legs[l.id], r = s.at[s.index[l.toe]], a = root(p, l); return Math.hypot(r.x + g.out * l.side * L - a.x, r.y + g.up * L - a.y, r.z + g.ahead * L - a.z) - span(s, l.id) - 3 * L * smoothstep(0.04, 0.16, g.up); }));
  };
  if (lack(0) > 0) {
    let a = 0, b = most;
    for (let i = 0; i < 9; i++) { const c = (a + b) / 2; if (lack(c) > 0) a = c; else b = c; }
    lack(b);
  }
  within(p, 'F');
}
/** Feet in the air held no further from the hip than the leg is long, nor nearer than it folds: `F`, `H`, or one by its name. */
export function within(p: APose, which: string): void {
  const s = p.skel, L = legOf(s);
  for (const l of s.legs) {
    const g = p.legs[l.id], k = smoothstep(0, 0.05, g.up);
    if (!k || !(which === l.id || which === (l.kind === 'fore' ? 'F' : 'H'))) continue;
    const r = s.at[s.index[l.toe]], a = root(p, l), at = new Vector3(r.x + g.out * l.side * L, r.y + g.up * L, r.z + g.ahead * L), d = at.distanceTo(a), far = 0.96 * span(s, l.id), near = l.kind === 'hind' ? 0.38 * (1 - g.lay) * far : 0, to = clamp(d, near, far);
    if (to !== d) at.lerp(a, 1 - to / d), (at.y = Math.max(at.y, r.y + Math.min(g.up, 0.17) * L)), put(p, l.id, at, k);
  }
}
/** An arm that hangs from a trunk: its hand held no further from the shoulder than the arm is long, nor nearer than it folds, wherever the ground is. */
export function reach(p: APose, id: string, near = 0.34): void {
  const s = p.skel, l = s.legs.find((q) => q.id === id)!, L = legOf(s), g = p.legs[id], r = s.at[s.index[l.toe]], a = root(p, l), at = new Vector3(r.x + g.out * l.side * L, r.y + g.up * L, r.z + g.ahead * L), d = at.distanceTo(a), to = clamp(d, near * span(s, id), 0.97 * span(s, id));
  if (to !== d) put(p, id, at.lerp(a, 1 - to / Math.max(1e-6, d)));
}
/** A foot too near its hip for the leg to fold there: moved out along the ground, at its own height, as far as the leg needs. */
export function roomFor(p: APose, id: string, near: number): void {
  const s = p.skel, l = s.legs.find((q) => q.id === id)!, L = legOf(s), g = p.legs[id], r = s.at[s.index[l.toe]], a = root(p, l), at = new Vector3(r.x + g.out * l.side * L, r.y + g.up * L, r.z + g.ahead * L), dy = at.y - a.y, to = Math.sqrt(Math.max(0, (near * span(s, id)) ** 2 - dy * dy)), d = Math.hypot(at.x - a.x, at.z - a.z);
  if (d < to) put(p, id, d > 1e-4 ? new Vector3(a.x + ((at.x - a.x) * to) / d, at.y, a.z + ((at.z - a.z) * to) / d) : new Vector3(a.x, at.y, a.z + to));
}
/** The forehand let down (or up) about the hips, `k` of the way, until the shoulders are `high` over the ground (in the animal's own units). */
export function stoop(p: APose, high: number, k = 1): void {
  const was = [p.up, p.y, p.z], y = (deg: number): number => { [p.up, p.y, p.z] = was; if (deg) tilt(p, -deg); return bone(p, 'LeftUpperArm').p.y; };
  let a = -30, b = 100;
  for (let i = 0; i < 12; i++) { const c = (a + b) / 2; if (y(c) > high) a = c; else b = c; }
  y(((a + b) / 2) * k);
}
/**
 * A tail that stands on the ground as a leg does: the joint `n` along it brought to a height and a place (its own units,
 * in the plane the animal goes in), in one even bend from the root, steepest there; what comes after it lies as it does
 * at rest. It never rises again towards its end: under a low rump it slips back until it lies. `k` of the way from where the pose has it.
 */
export function tailTo(p: APose, y: number, z: number, n: number, k = 1, left = 0): void {
  const s = p.skel, t = s.roles.tail, j = t.map((b) => s.at[s.index[b]]), long = Array.from({ length: n }, (_, i) => j[i + 1].distanceTo(j[i])), was = Array.from({ length: n }, (_, i) => Math.atan2(j[i].y - j[i + 1].y, j[i].z - j[i + 1].z)), o = bone(p, t[0]).p, dy = o.y - y, dz = o.z - z, far = Math.hypot(dy, dz);
  const line = (bend: number): [number, number] => long.reduce(([a, b], l, i) => { const q = bend * (0.5 - i / (n - 1)); return [a + l * Math.sin(q), b + l * Math.cos(q)]; }, [0, 0]);
  let a = 0, b = 3.6;
  for (let i = 0; i < 16; i++) { const c = (a + b) / 2, [u, v] = line(c); if (Math.hypot(u, v) > far) a = c; else b = c; }
  let bend = (a + b) / 2, turn = ((q) => Math.atan2(dy, dz) - Math.atan2(q[0], q[1]))(line(bend));
  if (turn < bend / 2) {
    [a, b] = [0, 2.4];
    for (let i = 0; i < 14; i++) { const c = (a + b) / 2; if (long.reduce((m, l, j) => m + l * Math.sin(c * (1 - j / (n - 1))), 0) < dy) a = c; else b = c; }
    turn = (bend = (a + b) / 2) / 2;
  }
  for (let i = 0; i < t.length; i++) aim(p, t[i], k, left, i < n ? (turn + bend * (0.5 - i / (n - 1)) - was[i]) / D : 0);
}
/** A thick tail kept on the ground and not in it, however it is turned: each piece of it is lifted until its end is `r` over the ground (by its number, in the animal's own units). */
export function overGround(p: APose, r: (i: number) => number): void {
  const t = p.skel.roles.tail;
  for (let i = 0; i + 1 < t.length; i++) {
    const a = bone(p, t[i]).p, d = bone(p, t[i + 1]).p.sub(a), l = d.length(), want = clamp((r(i + 1) - a.y) / l, -1, 0.9);
    if (d.y / l >= want) continue;
    const flat = new Vector3(d.x, 0, d.z).normalize(), to = flat.multiplyScalar(Math.sqrt(1 - want * want)).setY(want), up = bone(p, p.skel.names[p.skel.parent[p.skel.index[t[i]]]]).q;
    p.turns.set(t[i], up.clone().invert().multiply(new Quaternion().setFromUnitVectors(d.multiplyScalar(1 / l), to)).multiply(up).multiply(p.turns.get(t[i]) ?? new Quaternion()));
  }
}
/** A bump that comes round with a gait: 1 at `at`, nought `wide` to both sides of it. */
export const pulse = (u: number, at: number, wide: number): number => { const d = Math.abs(u - at - Math.round(u - at)); return d < wide ? 0.5 + 0.5 * Math.cos((Math.PI * d) / wide) : 0; };

// ---- how a leap goes ----------------------------------------------------------------------------------------------------------------------------
/** How many real seconds one second of a clip that goes by its animal's size takes (`Animal.info` does the same). */
const pace = (a: ClipContext): number => clamp(Math.pow(a.leg / 0.5, 0.25), 0.55, 1.5) / (a.manner.tempo ?? 1);
/** How high something goes, in leg lengths, that is so many of a clip's seconds in the air: nothing falls faster or slower than that. */
export const rise = (a: ClipContext, seconds: number): number => (9.81 * (seconds * pace(a)) ** 2) / (8 * a.leg);
/**
 * How long a leap lasts, in seconds of its clip: `want`, or for one with short legs what takes it as high as such legs
 * throw it (its clips are slow for its size, and it would hang in the air like a flea).
 */
export const airOf = (a: ClipContext, want: number, whole: number): number => Math.min(want, 1.75 / (rise(a, 1) * whole));
/** The same for a gait, whose stride takes `time` seconds on a leg a metre long: `air` of it (0 to 1) off the ground. */
export const riseOf = (time: number, air: number): number => (9.81 * (time * air) ** 2) / 8;
/** Between two moments, with the speed it has at each: [seconds, height, height a second]. */
const bend = (t: number, a: [number, number, number], b: [number, number, number]): number => { const h = b[0] - a[0], u = clamp((t - a[0]) / h, 0, 1), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * h * a[2] + (-2 * u3 + 3 * u2) * b[1] + (u3 - u2) * h * b[2]; };
/** A height through moments, each with the speed it has there: [when, height, height a second]. For a path that joins on to a fall. */
export function path(t: number, k: [number, number, number][]): number {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) return bend(t, k[i - 1], k[i]);
  return k[k.length - 1][1];
}
export interface Leap {
  /** When it is lowest before, off the ground, on it again, lowest after, and at rest. */
  low: number;
  off: number;
  on: number;
  sunk: number;
  rest: number;
  /** How far it is down before and after, and how much higher than at rest it is as its feet leave (its legs are long then) and as they come down. */
  crouch: number;
  sink: number;
  tall?: number;
  land?: number;
}
/** The height of a body over a leap, in leg lengths, and how far through the air it is (0 before, 1 after): gathered, thrown, falling as a thing falls, and taken up in the joints. */
export function leap(t: number, a: ClipContext, o: Leap): { y: number; air: number; up: number } {
  const T = o.on - o.off, h = rise(a, T), y0 = o.tall ?? 0, y1 = o.land ?? 0, v0 = (4 * h + y1 - y0) / T, v1 = (-4 * h + y1 - y0) / T, air = clamp((t - o.off) / T, 0, 1);
  const y = t < o.low ? -o.crouch * smoothstep(0, o.low, t) : t < o.off ? bend(t, [o.low, -o.crouch, 0], [o.off, y0, v0]) : t < o.on ? y0 + (y1 - y0) * air + 4 * h * air * (1 - air) : t < o.sunk ? bend(t, [o.on, y1, v1], [o.sunk, -o.sink, 0]) : -o.sink * (1 - smoothstep(o.sunk, o.rest, t));
  return { y, air, up: t > o.off && t < o.on ? 1 : 0 };
}
/** The height of a body that hops along, in leg lengths over the mean: `u` 0 to 1 from the moment its feet come down, `down` of it on the ground, in strides of `time` (as `Gait.time`). */
export function hopping(u: number, down: number, time: number): number {
  const h = riseOf(time, 1 - down), s = u / down, v = (u - down) / (1 - down);
  return u < down ? (-4 * h * down * Math.sin(Math.PI * s)) / ((1 - down) * Math.PI) : 4 * h * v * (1 - v);
}
export interface Step {
  /** Where on its way the foot is, from 1 (as far ahead as it comes) to -1. */
  way: number;
  /** How far through its time on the ground, or through the air; -1 when it is not there. */
  on: number;
  air: number;
}
const fr = (x: number): number => x - Math.floor(x);
/** A foot of a gait: on the ground it goes back as fast as the ground does, and leaves and meets it at that speed (or, of a very quick one, near it: it would swing out beyond its reach). */
export function step(u: number, beat: number, down: number): Step {
  const at = fr(u - beat);
  if (at < down) return { way: 1 - (2 * at) / down, on: at / down, air: -1 };
  const v = (at - down) / (1 - down), v2 = v * v, v3 = v2 * v, m = -Math.min(3.6, (2 / down) * (1 - down));
  return { way: -(2 * v3 - 3 * v2 + 1) + (v3 - 2 * v2 + v) * m + (-2 * v3 + 3 * v2) + (v3 - v2) * m, on: -1, air: v };
}
/** A long hind foot over its step: flat on its sole as it comes down, then the heel up and off over the toes; `half` leg lengths to each side of `mid`, lifted `lift` in the air (over `over`, the height of the body itself) and drawn out `trail` behind as it leaves. `keep` of it stays level all the while, for one that creeps. */
export function sole(p: APose, id: string, s: Step, o: { half: number; mid: number; lift: number; over?: number; out?: number; roll?: number; tuck?: number; curl?: number; trail?: number; toes?: number; keep?: number }): void {
  const g = p.legs[id], roll = o.roll ?? 0.45, toes = o.toes ?? 0.13;
  g.ahead += s.way * o.half + o.mid;
  g.out += o.out ?? 0;
  if (s.on >= 0) {
    g.lay = 1 - smoothstep(roll, 0.96, s.on) * (1 - (o.keep ?? 0));
    g.flat = 1;
    g.tip = 34 * smoothstep(0.7, 1, s.on);
    g.up += toes * smoothstep(0.7, 1, s.on);
  } else {
    const v = s.air;
    g.up += o.lift * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.85)), 1.2) + (o.over ?? 0) * smoothstep(0, 0.12, v) * (1 - smoothstep(0.88, 1, v)) + toes * (1 - smoothstep(0, 0.25, v));
    const back = (o.trail ?? 0) * smoothstep(0, 0.22, v) * (1 - smoothstep(0.22, 0.58, v));
    g.ahead -= back;
    g.up += 0.45 * back;
    g.lay = Math.max(o.keep ?? 0, smoothstep(0.62, 0.98, v));
    g.flat = 1 - smoothstep(0, 0.2, v) * (1 - smoothstep(0.7, 0.98, v));
    g.tip = 34 * (1 - smoothstep(0, 0.25, v));
    g.flex = (o.tuck ?? 0) * smoothstep(0.3, 0.6, v) * (1 - smoothstep(0.75, 1, v));
    g.curl = (o.curl ?? 30) * Math.sin(Math.PI * Math.pow(v, 0.6));
  }
}
/** The whole animal turned to its left where it stands, its feet with it (what they do on the ground they go on doing the way they went). */
export function veer(p: APose, deg: number): void {
  const s = p.skel, L = legOf(s), o = s.at[0], c = Math.cos(deg * D), n = Math.sin(deg * D);
  p.left += deg;
  for (const l of s.legs) {
    const r = s.at[s.index[l.toe]], x = r.x - o.x, z = r.z - o.z, g = p.legs[l.id];
    g.out += ((x * c + z * n - x) * l.side) / L;
    g.ahead += (z * c - x * n - z) / L;
    g.toe += deg * l.side;
  }
}
/** One ear for itself: its bones from the root out, `back`, `out` and `turn` as `APose.ears` has them, `bend` over its length backward, `late` the tip after the root. */
export function ear(p: APose, side: 'L' | 'R', o: { back?: number; out?: number; turn?: number; bend?: number; droop?: number }): void {
  const g = side === 'L' ? 1 : -1, name = side === 'L' ? 'Left' : 'Right', e = p.skel.roles.ears;
  // (an ear that hangs swings the other way for the same thing, and less: laid back, it flies behind the cheek)
  const s = p.skel.j(name + e[e.length - 1])[1] < p.skel.j(name + e[0])[1] ? -0.42 : 1;
  p.ears({ back: (o.back ?? 0) * s, out: (o.out ?? 0) * Math.abs(s), turn: (o.turn ?? 0) * Math.abs(s) }, side);
  for (let i = 1; i < e.length; i++) p.turn(name + e[i], (-(o.bend ?? 0) * s) / (e.length - 1), 0, (-(o.droop ?? 0) * g) / (e.length - 1));
}
export const ears = (p: APose, o: Parameters<typeof ear>[2]): void => (ear(p, 'L', o), ear(p, 'R', o));

// ---- form and paint -----------------------------------------------------------------------------------------------------------------------------
/** What the paint has to know of a body beyond the place it is asked about: kept by the sliders it was made from, which are its own for each animal. */
const NOTES = new WeakMap<Traits['body'], unknown>();
export function note<T>(t: Traits, v: T): T { NOTES.set(t.body, v); return v; }
export const noted = <T>(t: Traits): T => NOTES.get(t.body) as T;
/** The cut of a mouth under a name of its own, so that the paint has a say in it: how deep a place lies says what is lip and what is red. */
export function cutAs(f: Flesh, name: string): void { for (const w of (f as unknown as { wedges: { cut: string }[] }).wedges) if (w.cut === 'mouth') w.cut = name; }
/** A border as fur has it: teeth `gap` long along the form that point the way the hair lies, about -0.5 to 0.5. */
export function jag(p: Spot, gap: number, seed = 0): number {
  const v = p.along / gap + 1.6 * noise(p.x, p.y, p.z, gap * 1.7, seed) + p.side * 0.37, i = Math.floor(v), f = v - i, big = 0.45 + 0.75 * hash(i * 7.3 + p.side * 3.1 + seed);
  return (f < 0.74 ? f / 0.74 : (1 - f) / 0.26) * big - 0.4;
}

/**
 * The eyes of an animal that is hunted: big and dark, at the sides of the head, each between two lids, with a light in
 * it that lies flat so that the lid goes over it. `lash` is a dark edge on the upper lid.
 */
export function eyes(k: Kit, o: EyeOptions & { lash?: number; low?: number }): void {
  const bone = o.bone ?? k.skel.roles.eye!, lid = o.lidBone ?? k.skel.roles.lid!;
  k.eye({ ...o, glint: 0 });
  const r = o.r * (1 + 0.12 * k.traits.toon), g = o.glint ?? 0.26, open = 62 - (o.lid ?? 12), slant = (o.slant ?? 0) * D;
  k.sides((s, side) => {
    const c = new Vector3(o.at[0] * s, o.at[1], o.at[2]), z = new Vector3(o.dir[0] * s, o.dir[1], o.dir[2]).normalize(), x = new Vector3(0, 1, 0).cross(z).normalize(), y = new Vector3().crossVectors(z, x), head = k.on(bone === k.skel.roles.eye ? k.skel.roles.head : k.skel.names[k.skel.parent[k.skel.index[side + bone]]]);
    const on = (a: number, e: number, R: number, out: Vector3) => out.copy(c).addScaledVector(x, Math.sin(a) * R).addScaledVector(z, Math.cos(a) * Math.cos(e) * R).addScaledVector(y, Math.cos(a) * Math.sin(e) * R);
    // the lower lid, a shallow cup the ball lies in
    k.coat('lid', (sink) => sheet(sink, 5, k.n(14), (u, v, out) => on((u * 2 - 1) * 86 * D, -((o.low ?? 48) + 8 * Math.cos((u * 2 - 1) * 1.5) + v * 82) * D, r * (v ? 1.055 : 0.98), out), () => head, (p) => p.clone().sub(c)), [c.x + z.x * r * 0.5, c.y - r * 1.4, c.z + z.z * r * 0.5]);
    if (o.lash) sweep(k.sink('lash'), Array.from({ length: 13 }, (_, i) => { const u = ((i / 12) * 2 - 1) * 82 * D; return on(u, open * D + -Math.sin(u) * Math.tan(slant) * s, r * 1.1, new Vector3()); }), (f) => r * o.lash! * (0.3 + 0.7 * Math.sin(Math.PI * f)), k.on(side + lid), { cols: 6, caps: true });
    // (a big light above and a small one below it: a wet eye)
    for (const [a, q, w] of [[0.62, 118, g], [0.6, -60, g * 0.42]]) {
      const d = z.clone().multiplyScalar(Math.cos(a)).addScaledVector(x, Math.sin(a) * Math.cos(q * D)).addScaledVector(y, Math.sin(a) * Math.sin(q * D)).normalize(), gx = new Vector3(0, 1, 0).cross(d).normalize(), gy = new Vector3().crossVectors(d, gx);
      sheet(k.sink('glint'), 3, 12, (u, v, out) => { const b = u * TAU, e = w * v; out.copy(c).addScaledVector(d, Math.cos(e) * r * 1.04).addScaledVector(gx, Math.sin(e) * Math.cos(b) * r * 1.04).addScaledVector(gy, Math.sin(e) * Math.sin(b) * r * 1.04); }, () => k.on(side + bone), d, true);
    }
  });
}
/** Whiskers (a channel of the species' own, with `ink: false`): thin hairs from the lip, each [height, how far up it goes, how long], in head sizes. */
export function whiskers(k: Kit, h: (x: number, y: number, z: number) => V3, hs: number, root: V3, hairs: [number, number, number][], back = 0.3, thick = 0.0015): void {
  k.sides((s) => {
    for (const [dy, up, len] of hairs) {
      const a = h(root[0] * s, root[1] + dy, root[2] - Math.abs(dy) * 0.4), at = (f: number) => new Vector3(a[0] + s * len * hs * f, a[1] + len * hs * (up * f + 0.07 * Math.sin(Math.PI * f) - 0.1 * f * f), a[2] - len * hs * back * f * f);
      sweep(k.sink('whisker'), [0, 0.25, 0.5, 0.75, 1].map(at), (f) => (thick - thick * 0.55 * f) * hs, k.on(k.skel.has('Nose') ? 'Nose' : 'Head'), { cols: 4 });
    }
  });
}
// ---- cloth and such -----------------------------------------------------------------------------------------------------------------------------
export interface Edge { p: Vector3; n: Vector3; skin: Skin }
/**
 * Cloth that is the skin itself, `off` out from it wherever `where` is over 0, so that it bends as the body does and
 * nothing comes through; cut along the line where `where` is nought. The fur under it is laid flat. Gives those edges,
 * each a closed line. What it is asked about is a place and the name of its form.
 */
export function shell(k: Kit, channel: string, off: number | ((p: Vector3, n: Vector3) => number), where: (p: Vector3, part: string) => number): Edge[][] {
  const m = k.skinMesh!, nv = m.pos.length / 3, s = k.sink(channel), at = (a: Float32Array | number[], i: number) => new Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]), f = Float32Array.from({ length: nv }, (_, i) => where(at(m.pos, i), k.flesh.forms[m.form[i]].part) || 1e-7), made = new Map<number, number>(), out: Edge[] = [], next = new Map<number, number>();
  const add = (i: number, w: number, to: Skin) => { for (let e = 0; e < 4; e++) to[m.si[i * 4 + e]] += w * m.sw[i * 4 + e]; return to; };
  const put = (a: number, b: number): number => {
    const key = Math.min(a, b) * nv + Math.max(a, b), had = made.get(key);
    if (had !== undefined) return had;
    const t = a === b ? 0 : f[a] / (f[a] - f[b]), p = at(m.pos, a).lerp(at(m.pos, b), t), n = at(m.nor, a).lerp(at(m.nor, b), t).normalize(), skin = add(b, t, add(a, 1 - t, k.on(k.skel.names[0]).fill(0)));
    p.addScaledVector(n, typeof off === 'number' ? off : off(p, n));
    const i = s.vertex(p, n, (Math.abs(n.x) > 0.55 ? p.y : p.x) * 5, p.z * 5, skin);
    made.set(key, i);
    out[i] = { p, n, skin };
    return i;
  };
  for (let t = 0; t < m.idx.length; t += 3) {
    const v = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], poly: number[] = [], cut: [number, number] = [-1, -1];
    for (let e = 0; e < 3; e++) {
      const a = v[e], b = v[(e + 1) % 3];
      if (f[a] > 0) poly.push(put(a, a));
      if (f[a] > 0 !== f[b] > 0) { const c = f[a] > 0 ? put(a, b) : put(b, a); poly.push(c); cut[f[a] > 0 ? 0 : 1] = c; }
    }
    for (let e = 1; e + 1 < poly.length; e++) s.idx.push(poly[0], poly[e], poly[e + 1]);
    if (cut[0] >= 0 && cut[1] >= 0) next.set(cut[0], cut[1]);
  }
  const lines: Edge[][] = [];
  while (next.size) {
    const line: Edge[] = [];
    let i = next.keys().next().value as number;
    while (next.has(i)) { line.push(out[i]); const n = next.get(i)!; next.delete(i); i = n; }
    if (line.length > 8) lines.push(line);
  }
  tuck(k, where);
  return lines;
}
/** No lock stands where `where` is over nought: it lies under the cloth. */
export function tuck(k: Kit, where: (p: Vector3, part: string) => number): void {
  if (k.fur) for (const t of k.tags) {
    const s = t.on === 'lock' && t.at && k.fur.sinks.get(t.sink);
    if (!s || where(t.at!, k.flesh.weigh(t.at!.x, t.at!.y, t.at!.z).form?.part ?? '') <= 0) continue;
    const q = k.flesh.onto(t.at!).p.lerp(new Vector3(0, t.at!.y, t.at!.z), 0.12);
    for (let i = t.from; i < t.to; i++) [s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]] = [q.x, q.y, q.z];
  }
}
/** A hem along an edge of a `shell`: evened out, `r` thick, or [thick, wide] lying on the cloth. */
export function hem(k: Kit, channel: string, line: Edge[], r: number | [number, number], lift = 0): void {
  const n = line.length, w = Math.max(2, Math.round(n / 40)), step = Math.max(1, Math.floor(n / 56)), pick = line.map((_, i) => i).filter((i) => i % step === 0 && n - i >= step), mean = (i: number, c: 'p' | 'n') => { const m = new Vector3(); for (let d = -w; d <= w; d++) m.add(line[(i + d + n) % n][c]); return m.multiplyScalar(1 / (2 * w + 1)); };
  tape(k, channel, pick.map((i) => { const nn = mean(i, 'n').normalize(); return { p: mean(i, 'p').addScaledVector(nn, lift), n: nn, skin: line[i].skin }; }), typeof r === 'number' ? r : r[1], typeof r === 'number' ? r : r[0], true);
}
/** A flat band along a line of places that each know which way is out: `wide` to both sides of it, `thick` over it. */
export function tape(k: Kit, channel: string, line: Edge[], wide: number | ((f: number) => number), thick: number, closed = false): void {
  const n = line.length, prof: [number, number][] = [[-1, -0.5], [-1, 0.5], [-0.75, 1], [0, 1.1], [0.75, 1], [1, 0.5], [1, -0.5]], P = new Float32Array(n * prof.length * 3), H = new Float32Array(P.length), t = new Vector3(), x = new Vector3();
  line.forEach((e, i) => {
    t.copy(line[closed ? (i + 1) % n : Math.min(n - 1, i + 1)].p).sub(line[closed ? (i + n - 1) % n : Math.max(0, i - 1)].p).normalize();
    x.crossVectors(t, e.n).normalize();
    const w = typeof wide === 'number' ? wide : wide(i / Math.max(1, n - 1));
    prof.forEach(([a, h], j) => { const q = e.p.clone().addScaledVector(x, a * w).addScaledVector(e.n, h * thick), m = (i * prof.length + j) * 3; P.set([q.x, q.y, q.z], m); H.set([x.x * a + e.n.x * (0.4 + h), x.y * a + e.n.y * (0.4 + h), x.z * a + e.n.z * (0.4 + h)], m); });
  });
  // (rows run along it, so that it closes on itself without a seam)
  const R = prof.length, Q = new Float32Array(P.length), G = new Float32Array(P.length);
  for (let i = 0; i < n; i++) for (let j = 0; j < R; j++) for (let c = 0; c < 3; c++) (Q[(j * n + i) * 3 + c] = P[(i * R + j) * 3 + c]), (G[(j * n + i) * 3 + c] = H[(i * R + j) * 3 + c]);
  addGrid(k.sink(channel), R, n, Q, (_j, i) => line[i].skin, { closed, hint: G });
}
/** Points through which something lies on the body: on the skin and `off` out from it. */
export function along(k: Kit, pts: (V3 | Vector3)[], off = 0, n = pts.length * 5, trunk = false): Edge[] {
  const c = curve(pts.map(v3));
  return Array.from({ length: n + 1 }, (_, i) => { const q = k.flesh.onto(c(i / n), trunk); return { p: q.p.addScaledVector(q.n, off), n: q.n, skin: (trunk ? k.trunkAt : k.skinAt)(q.p) }; });
}
/** A piece sewn on: a pocket, a patch, a plate. `r` its half width and height, `shape` its outline by the angle (1: an ellipse). Gives places on it, -1 to 1 both ways. */
export function patch(k: Kit, channel: string, at: V3 | Vector3, o: { r: [number, number]; off: number; thick: number; shape?: (a: number) => number; up?: V3 | Vector3; bulge?: number; hem?: string; edge?: number; skin?: Skin }): (u: number, v: number, lift?: number) => Edge {
  const c = k.flesh.onto(at), y = v3(o.up ?? [0, 1, 0]), shape = o.shape ?? (() => 1), cols = k.n(24);
  y.addScaledVector(c.n, -y.dot(c.n)).normalize();
  const x = new Vector3().crossVectors(y, c.n), place = (u: number, v: number, lift = 0): Edge => { const q = k.flesh.onto(c.p.clone().addScaledVector(x, u * o.r[0]).addScaledVector(y, v * o.r[1])), n = q.n.lerp(c.n, 0.5).normalize(); return { p: q.p.addScaledVector(n, o.off + o.thick + lift + (o.bulge ?? 0) * Math.max(0, 1 - u * u - v * v)), n, skin: o.skin ?? k.skinAt(q.p) }; };
  sheet(k.sink(channel), 5, cols, (u, v, out) => { const a = u * TAU, f = shape(a) * Math.max(0.01, v); out.copy(place(Math.cos(a) * f, Math.sin(a) * f).p); }, (p) => o.skin ?? k.skinAt(p), c.n, true);
  tape(k, o.hem ?? channel, Array.from({ length: cols }, (_, i) => { const a = (i / cols) * TAU; return place(Math.cos(a) * shape(a), Math.sin(a) * shape(a), -o.thick * 0.6); }), o.edge ?? o.thick, o.thick, true);
  return place;
}
/** An outline with corners for `patch`: `e` 2 is round, 8 nearly a box. */
export const boxed = (e = 5) => (a: number): number => Math.pow(Math.pow(Math.abs(Math.cos(a)), e) + Math.pow(Math.abs(Math.sin(a)), e), -1 / e);
/** Stitches along a line: dashes of thread lying on the cloth. */
export function stitches(k: Kit, channel: string, line: Edge[], r: number, every = 2): void {
  for (let i = 0; i + 1 < line.length; i += every) { const a = line[i], b = line[i + 1]; k.cord(channel, [a.p, a.p.clone().lerp(b.p, 0.4).addScaledVector(a.n, r * 0.5), a.p.clone().lerp(b.p, 0.8)], r, a.skin, { cols: 4 }); }
}
/** A button: a disc with a rim and two holes. */
export function button(k: Kit, channel: string, e: Edge, r: number, dark?: string): void {
  const x = new Vector3(0, 1, 0).addScaledVector(e.n, -e.n.y).normalize(), y = new Vector3().crossVectors(e.n, x), at = (a: number, R: number, l: number) => e.p.clone().addScaledVector(x, Math.cos(a) * R).addScaledVector(y, Math.sin(a) * R).addScaledVector(e.n, l);
  sheet(k.sink(channel), 4, 14, (u, v, out) => { const [R, l] = [[0.01, 0.2], [0.68, 0.2], [0.8, 0.42], [1, 0.34], [1, -0.2]][Math.round(v * 4)]; out.copy(at(u * TAU, R * r, l * r)); }, () => e.skin, e.n, true);
  if (dark) for (const a of [0, Math.PI]) sheet(k.sink(dark), 1, 6, (u, v, out) => { out.copy(at(a, r * 0.28, r * 0.24)).addScaledVector(x, Math.cos(u * TAU) * v * r * 0.13).addScaledVector(y, Math.sin(u * TAU) * v * r * 0.13); }, () => e.skin, e.n, true);
}
/** A bow of ribbon that stands out along `n`: two loops with a fold in them, two ends, a knot. `size` from its middle to the end of a loop. */
export function bow(k: Kit, channel: string, at: Vector3, n: Vector3, size: number, skin: Skin, o: { ends?: number; up?: Vector3 } = {}): void {
  const y = (o.up ?? new Vector3(0, 1, 0)).clone().addScaledVector(n, -(o.up ?? new Vector3(0, 1, 0)).dot(n)).normalize(), x = new Vector3().crossVectors(y, n), ends = o.ends ?? 0.9;
  for (const s of [1, -1]) {
    for (const face of [1, -1]) sheet(k.sink(channel), 9, 9, (u, v, out) => {
      const a = u * 2 - 1, w = 0.17 + 0.42 * Math.pow(v, 0.75) - 0.12 * Math.pow(v, 6), deep = Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.05)) * 0.19 * (1 - 0.75 * a * a) + (v < 0.98 ? 0.03 : 0);
      out.copy(at).addScaledVector(x, s * size * (0.04 + v * (1 - 0.08 * a * a))).addScaledVector(y, size * (a * w + 0.1 * v)).addScaledVector(n, size * (0.1 + face * deep + 0.045 * Math.cos(a * 7) * v * (1.4 - v)));
    }, () => skin, n.clone().multiplyScalar(face));
    // (an end hangs, waves once and is cut to a notch)
    if (ends) for (const face of [1, -1]) sheet(k.sink(channel), 7, 4, (u, v, out) => {
      const a = u * 2 - 1, l = v * ends - (v === 1 ? 0.16 * (1 - Math.abs(a)) : 0);
      out.copy(at).addScaledVector(x, size * (s * (0.06 + 0.42 * l) + a * (0.09 + 0.09 * v))).addScaledVector(y, -size * l).addScaledVector(n, size * (0.07 + 0.06 * Math.sin(l * 6) + face * 0.012));
    }, () => skin, n.clone().multiplyScalar(face));
  }
  k.bead(channel, at.clone().addScaledVector(n, size * 0.13), [size * 0.19, size * 0.2, size * 0.17], skin, { rows: 7, cols: 10 });
}
/** Something turned on a lathe that stands along `up` at a place: [half width, height] from its foot. `flat` presses it, `cols` how round. */
export function turned(k: Kit, channel: string, prof: [number, number][], m: Matrix4, skin: Skin, cols = 24, warp?: (p: Vector3, a: number) => void): void {
  // (its outside is where the line goes up: one drawn from the top down is turned round)
  const up = prof.slice(1).reduce((s, [r, y], i) => s + (r + prof[i][0]) * (y - prof[i][1]), 0);
  lathe(k.sink(channel), up < -1e-5 ? [...prof].reverse() : prof, m, skin, { cols: k.n(cols), warp });
}
export { addGrid, box, curve, cyl, sheet, sweep, xf };
export type { RingPoint, Skin };
export { Matrix4, Quaternion, Vector3 };
