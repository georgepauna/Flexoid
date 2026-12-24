import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, sweep } from '../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { Barb, bird, birdOf, BirdJoints, BirdWays, chestOf, cloth, hem, legs, neckLength, neckTo, plumage, press, ribbon, shapedBird, tailFan, TailOptions, trunk, tufts, wing } from './birds';
import { beat, BIRD, carried, dangling, darts, fan, flight, over as weight, toes, tread, Wings, wings } from './clips/bird';
import { stride } from './gait';
import { curve, Kit, v3 } from './kit';
import { edge, noise, RGB, Spot } from './paint';
import { APose, blinks, hold, ramp, ring, wave } from './pose';
import type { Skel, V3 } from './skel';
import type { AnimalClip, ChannelLook, ClipContext, ClipKind, Traits } from './types';

/**
 * What a parrot, a songbird and a pigeon have in common: they are small, round and quick, sit on their toes, keep a big
 * head on hardly any neck, and swell with a song or against the cold (the bones Throat, Breast and Belly). A `Build` is
 * their measures; `sitter` makes the skeleton, `figure` the flesh, `coat` the feathers, `Loc` says to the paint where on
 * such a bird a place is, `arched` draws any beak that is more than a cone. After that the words and the clips they
 * share, and last the pieces their things are made of.
 */
type Five = [number, number, number, number, number];
export interface Build {
  joints: BirdJoints;
  ways: BirdWays;
  /** The trunk in its own frame, from the breast to the vent: [along, up, half width, over the axis, under it]. */
  trunk: [number, number, number, number, number][];
  stern: [number, number];
  /** Where the breast is fullest and how full, and the belly: [along, down, half width, half height, half length]. */
  breast: Five;
  belly: Five;
  /** Half widths of the neck at its joints and under the skull. */
  neck: number[];
  /** The skull and a cheek from the head's joint: [up, ahead, half width, half height, half length], the cheek with how far out it is before them. */
  skull: Five;
  cheek: [number, number, number, number, number, number];
  thigh: [number, number];
  shank: number;
  toe: number;
  wing: Five;
}
const DEG = Math.PI / 180;

/** The joints of a build by the sliders all of them have; `hs` how big its head is. */
export function jointsOf(B: Build, t: Traits, hs: number): BirdJoints {
  const b = t.body, g = (n: string) => b[n] ?? 1, j = shapedBird(B.joints, { legs: g('legs'), neck: g('neck'), tail: g('tail'), wing: g('wings'), head: hs, wide: 0.45 + 0.55 * g('bulk'), stance: b.stance ?? 0, toes: g('feet') });
  // (the beak grows from its root)
  const l = g('beak');
  return { ...j, beak: [lerp(j.jaw[0], j.beak[0], l), lerp(j.jaw[1], j.beak[1], l)] };
}
export function sitter(j: BirdJoints, ways: BirdWays, B: Build, hs: number, fans = 2): Skel {
  const s = bird(j, ways, fans), n = j.neck[0], [ay, az] = j.body, T = (y: number, z: number): V3 => { const a = Math.atan2(j.chest[0] - j.hips[0], j.chest[1] - j.hips[1]); return [0, ay + y * Math.cos(a) + z * Math.sin(a), az + z * Math.cos(a) - y * Math.sin(a)]; };
  s.bone('Throat', s.roles.neck[0], [0, lerp(n[0], j.head[0], 0.55), j.head[1] + 0.03 * hs]);
  s.bone('Breast', 'Chest', T(-B.breast[1] * 0.4, B.breast[0] * 0.8)).bone('Belly', 'Body', T(-B.belly[1] * 0.4, B.belly[0]));
  return s;
}
/** The body: the trunk with its breast and belly, a neck that is hardly one, the skull with its cheeks, and the legs. `deep` is how full it is under against how broad. */
export function figure(k: Kit, B: Build, hs: number, o: { boots?: boolean; cell?: number } = {}): void {
  const f = k.flesh, w = k.b('bulk'), d = 0.3 + 0.7 * w, T = trunk(k), h = k.local('Head', hs), names = k.skel.roles.neck, tl = k.j('Tail1'), [bz, bd, bw, bh, bl] = B.breast, [cz, cd, cw, ch, cl] = B.belly, [ky, kz, kw, kh, kl] = B.skull, [qx, qy, qz, qw, qh, ql] = B.cheek, n = 0.4 + 0.6 * w;
  f.cell = o.cell ?? 0.0132;
  f.tube({ part: 'trunk', bones: ['Chest', 'Body', 'Hips'], k: 0.05, keys: [...B.trunk.map(([z, y, x, u, l]) => ({ p: T(0, y, z), r: [x * w, u * d, l * d] as V3 })), { p: [0, tl[1] - 0.004, tl[2] + 0.012] as V3, r: B.stern }] });
  f.ball({ part: 'trunk', bone: 'Breast', at: T(0, -bd * d, bz), r: [bw * w, bh * d, bl * d], k: 0.07 });
  f.ball({ part: 'trunk', bone: 'Belly', at: T(0, -cd * d, cz), r: [cw * w, ch * d, cl * d], k: 0.07 });
  f.tube({ part: 'neck', bones: ['Chest', ...names, 'Head'], k: 0.055, keys: [...names.map((b, i) => ({ p: k.j(b), r: B.neck[i] * lerp(n, hs, i / names.length) })), { p: h(0, 0.01, 0.0), r: B.neck[names.length] * hs }] });
  { const [, y, z] = k.j('Throat'), r = B.neck[names.length] * hs; f.ball({ part: 'neck', bone: 'Throat', at: [0, y, z + r * 0.42], r: [r * 0.72, r * 0.6, r * 0.55], k: 0.05 }); }
  f.ball({ part: 'head', bone: 'Head', at: h(0, ky, kz), r: [kw * hs, kh * hs, kl * hs], k: 0.04 * hs });
  f.both(() => f.ball({ part: 'head', bone: 'Head', at: h(qx, qy, qz), r: [qw * hs, qh * hs, ql * hs], k: 0.04 * hs }));
  const feet = 0.4 + 0.6 * k.b('feet');
  legs(k, { thigh: [B.thigh[0] * (0.5 + 0.5 * w), B.thigh[1] * (0.5 + 0.5 * w)], drum: [B.thigh[0] * 0.52, B.thigh[1] * 0.5], shank: B.shank * lerp(feet, 1, 0.4), toe: B.toe * feet });
  f.finer('y', h(0, ky - kh, 0)[1], h(0, ky + kh, 0)[1], 1.5);
}

// ---- where a place is, for the paint ---------------------------------------------------------------------------------------------------------------
/** A bird as the paint sees it: its joints and how big its head is, made once for a set of traits. */
export class Loc {
  /** From the head's joint, in heads: to its side, up, ahead; and from the eye: up over it, ahead of it. */
  x = 0;
  y = 0;
  z = 0;
  ey = 0;
  ez = 0;
  /** In the trunk's frame: up over its axis, along it, and the angle round it (90 the back, 0 the side, -90 the belly). */
  up = 0;
  along = 0;
  round = 0;
  /** 1 on the head, 0 on the trunk: how far up the neck a place is; and the angle round it there (90 the throat, 0 the side, -90 the nape). */
  high = 0;
  fore = 0;
  constructor(public j: BirdJoints, public hs: number) {}
  at(p: Spot): this {
    const { j, hs } = this, a = Math.atan2(j.chest[0] - j.hips[0], j.chest[1] - j.hips[1]), C = Math.cos(a), S = Math.sin(a), y = p.y - j.body[0], z = p.z - j.body[1];
    this.x = Math.abs(p.x) / hs;
    this.y = (p.y - j.head[0]) / hs;
    this.z = (p.z - j.head[1]) / hs;
    this.ey = (p.y - j.eye[1]) / hs;
    this.ez = (p.z - j.eye[2]) / hs;
    this.up = y * C - z * S;
    this.along = z * C + y * S;
    this.round = Math.atan2(this.up, Math.abs(p.x)) / DEG;
    this.high = clamp((p.y - j.neck[0][0]) / (j.head[0] - j.neck[0][0] || 1), -1, 2);
    this.fore = Math.atan2(p.z - lerp(j.neck[0][1], j.head[1], this.high) - 0.02, Math.abs(p.x)) / DEG;
    return this;
  }
  /** How far inside a region that runs from the head over the neck onto the trunk a place is (over 0: in it), from how far it is in each. */
  over(head: number, neck: number, trunk: number): number {
    return lerp(lerp(trunk, neck, smoothstep(-0.25, 0.2, this.high)), head, smoothstep(0.55, 1, this.high));
  }
}
/** `Loc`s by the traits they are for. */
export const locs = (make: (t: Traits) => Loc): ((t: Traits) => Loc) => { const all = new WeakMap<Traits, Loc>(); return (t) => { let l = all.get(t); if (!l) all.set(t, (l = make(t))); return l; }; };
export type Cs = Record<string, RGB>;
/** The dark rim of a feather, 0 to 1. */
export const rimOf = (b: Barb): number => (/^(primary|secondary|tertial|tail)$/.test(b.kind) ? Math.max(edge(Math.abs(b.u), 0.76, 0.12), edge(b.v, 0.93, 0.05)) : Math.max(edge(Math.abs(b.u), 0.65, 0.06), edge(b.v, 0.83, 0.04)));
/** Last over a feather's colour: its rim, darker on light ones and lighter on black ones, a sheen on what is dark, and its shaft. */
export function finish(p: Spot, b: Barb, sheen: RGB | null = null, much = 1): void {
  const rim = rimOf(b), sum = p.c[0] + p.c[1] + p.c[2], dark = sum < 0.75, big = b.kind === 'primary' || b.kind === 'secondary' || b.kind === 'tertial' || b.kind === 'tail';
  if (dark) { if (sheen) p.mix(sheen, much * ((big ? 0.5 : 0.28) * edge(b.u, 0.15, 0.4) * (0.3 + 0.8 * noise(p.x, p.y, p.z, 0.05, 5)) + 0.4 * rim)); else p.tone(1 + 0.7 * rim * much); }
  else p.tone(1 - (sum > 2.2 ? 0.13 : 0.22) * rim * much);
  if (big && Math.abs(b.u) < 0.05) p.tone(dark ? 1.5 : 0.8);
}
/** The outer vane of a quill, which is all that is seen of it on a shut wing: 1 there. */
export const outer = (b: Barb): number => edge(Math.abs(b.u), 0.55, 0.2);

/** A feather of the wing. */
export const big = (b: Barb | null): boolean => !!b && /^(primary|secondary|tertial|covert|lesser|under|wing)$/.test(b.kind);
/** On what is seen of a feather of the wing: `b.v` between two places along it. */
export const span = (v: number, a: number, z: number): number => edge(v, a, 0.03) * (1 - edge(v, z, 0.03));
/** The end of a feather. */
export const TIP = (b: Barb, at = 0.78): number => edge(b.v, at, 0.05);
/** How far inside an oval on the side of the head a place is (over 0: in it): its middle, up and ahead, its half axes, and how far its long end is tipped up. */
export const oval = (l: Loc, y: number, z: number, ry: number, rz: number, tip = 0): number => { const a = (tip * Math.PI) / 180, u = l.y - y, v = l.z - z, dy = u * Math.cos(a) - v * Math.sin(a), dz = v * Math.cos(a) + u * Math.sin(a); return (1 - Math.hypot(dy / ry, dz / rz)) * Math.min(ry, rz); };
/** 0 to 1 over the edge of a distance like these. */
export const inside = (d: number, soft = 0.006): number => edge(d, 0, soft);
/** A line through the eye, `thick` half as wide, from the bill to `back` behind it; `drop` how far it falls on its way back. */
export const eyeline = (l: Loc, thick: number, front: number, back: number, drop = 0.1): number => inside(Math.min(thick * (1 - 0.35 * smoothstep(0.02, 0.09, Math.abs(l.ez))) - Math.abs(l.ey + 0.003 - drop * l.ez), front - l.ez, l.ez + back));
/** Dark down the middle of a feather: a streak. */
export const streak = (b: Barb, wide = 0.34): number => (1 - edge(Math.abs(b.u), wide, 0.3)) * edge(b.v, 0.12, 0.1) * (1 - edge(b.v, 0.86, 0.06));
/** Bars across a feather: `n` along it, so much of each `fill`ed. */
export const ladder = (v: number, n: number, fill = 0.5): number => { const f = v * n; return 1 - edge(Math.abs(f - Math.floor(f) - 0.5) * 2, fill, 0.12); };

// ---- the feathers ----------------------------------------------------------------------------------------------------------------------------------
export interface CoatOptions {
  wing: Five;
  wide?: number;
  tip?: number;
  notch?: number;
  primaries?: number;
  secondaries?: number;
  tail: TailOptions;
  /** How long the small feathers are (1), and how far apart. */
  soft?: number;
  gap?: number;
  /** How far up the neck the feathers of the body come (0.2 to 0.9 of it); over that the head is painted. */
  collar?: number;
  /** Feathers of its own on the head: how long, 0 for a painted one. */
  head?: number;
  thigh?: number;
  off?: number;
}
/** All of its feathers but a crest: the trunk in rows, a ruff that goes over into the head, the thighs, the wings and the tail. */
export function coat(k: Kit, B: Build, hs: number, o: CoatOptions): void {
  const T = trunk(k), soft = o.soft ?? 1, gap = o.gap ?? 0.047, [z0] = B.trunk[0], zn = B.trunk[B.trunk.length - 1][0], names = k.skel.roles.neck, n0 = k.j(names[0]), h0 = k.j('Head'), top = lerp(n0[1], h0[1], o.collar ?? 0.35), h = k.local('Head', hs), wide = o.wide ?? 0.031;
  const line = [T(0, 0, z0 + 0.06), T(0, 0, z0 * 0.7), T(0, -0.012, z0 * 0.2), T(0, -0.01, zn * 0.6), T(0, 0, zn), k.j('Tail1')];
  plumage(k, { line, gap, len: 0.098 * soft, wide: 0.034, rise: 0.14, tip: 0.12, fine: 1, where: ({ part, s, p }) => (part === 'head' || p.y > top ? 0 : lerp(0.8, 1.05, s)) });
  // small ones from under the cheeks down over the first rows
  plumage(k, { kind: 'ruff', line: [h(0, -0.01, -0.005), ...[...names].reverse().map((b) => k.j(b)), T(0, 0.01, z0 * 0.62)], gap: gap * 0.66, len: 0.072 * soft * lerp(1, hs, 0.5), wide: 0.021, tip: 0.3, rise: 0.09, fine: 4, lift: 0.005, way: (_p, q) => new Vector3(q.x * 0.35, -1, -0.5 - 0.5 * q.y), where: ({ p, s }) => (p.y > lerp(top, h0[1] - 0.02 * hs, 0.55) ? 0 : 0.7 + 0.45 * s) });
  if (o.head) {
    const [ky, kz, kw, kh, kl] = B.skull, [ex, ey, ez] = k.j('LeftEye'), front = h(0, 0, kz + kl * 0.8)[2];
    tufts(k, 'head', (q) => { const f = (q.z - h0[2]) / hs; return (q.part === 'head' || (q.part === 'neck' && q.y > top - 0.02)) && q.z < front && Math.hypot(Math.abs(q.x) - ex, q.y - ey, q.z - ez) > kh * 0.33 * hs ? lerp(1.05, 0.55, clamp((f - kz) / kl + 0.4, 0, 1)) : 0; }, { gap: 0.0215 * hs, len: 0.05 * hs * o.head, wide: 0.0148 * hs, tip: 0.35, rise: 0.08, fine: 4, way: (_p, q) => [q.x * 0.1, -0.35 - 0.4 * Math.max(0, -q.y), -1] });
    void ky; void kw;
  }
  tufts(k, 'fluff', (q) => (q.part === 'thigh' ? 1 : 0), { gap: 0.032, len: 0.07 * (o.thigh ?? 1) * soft, wide: 0.021, tip: 0.25, rise: 0.16, way: (_p, q) => [q.x * 0.2, -1, -0.34] });
  const wl = k.b('wings');
  wing(k, { primaries: o.primaries ?? 9, secondaries: o.secondaries ?? 8, tertials: 3, long: o.wing.map((l) => l * wl) as Five, wide: wide * lerp(1, wl, 0.5), off: o.off ?? 0.012, thick: 0.019, tip: o.tip ?? 0.3, notch: o.notch, coverts: 3, camber: 0.09 });
  underwing(k, 1.4);
  tailFan(k, o.tail);
}
/** The row of small feathers under the wing made longer (straight after `wing()`): from below the lining of it is seen, and not the colour of its upper side. */
export function underwing(k: Kit, longer = 1.4): void {
  const s = k.sink('coat'), at = (i: number) => new Vector3(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]);
  let all: { i: number; v: number }[] = [], was = -1;
  const done = () => {
    if (!all.length) return;
    const mid = (v: number) => { const q = all.filter((e) => e.v === v); return q.reduce((m, e) => m.add(at(e.i)), new Vector3()).multiplyScalar(1 / q.length); }, root = mid(0), d = mid(Math.max(...all.map((e) => e.v))).sub(root), off = Math.sign(root.x) * d.length() * 0.14;
    for (const { i, v } of all) (s.pos[i * 3] += d.x * v * (longer - 1) - off * v), (s.pos[i * 3 + 1] += d.y * v * (longer - 1)), (s.pos[i * 3 + 2] += d.z * v * (longer - 1));
    all = [];
  };
  for (const t of k.tags) if (t.sink === 'coat' && t.on.startsWith('~under~')) { const v = +t.on.split('~')[3]; if (v < was) done(); was = v; all.push({ i: t.from, v }); }
  done();
}

// ---- beaks -----------------------------------------------------------------------------------------------------------------------------------------
type YZ = [number, number];
type Bow = [YZ, YZ, YZ, YZ];
/** A beak by its outline from the side: four points of a bow each, [up, ahead] from `at`. */
export interface Arched {
  at: V3;
  /** Its back, its cutting edge, and the underside of the lower one; the last points of the first two are its tip. */
  back: Bow;
  edge: Bow;
  chin: Bow;
  /** How far along the edge the lower one goes (0.8). */
  lower?: number;
  /** Half its width along it, 0 its root and 1 its end; how square it is across (1 round, 0.6 a box). */
  wide: (f: number) => number;
  square?: number;
  /** The bone of its upper half (`Bill` if there is one). */
  bone?: string;
  /** Only the upper half, and what `horn` calls it: a casque. */
  only?: string;
  rows?: number;
}
const bow = (b: Bow, t: number): YZ => { const s = 1 - t, w = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t]; return [w.reduce((a, v, i) => a + v * b[i][0], 0), w.reduce((a, v, i) => a + v * b[i][1], 0)]; };
/** Any beak but a cone: a parrot's, a toucan's. It has the coat's paint: `horn(p)` says where on it a place is. */
export function arched(k: Kit, o: Arched): void {
  const { at: [, y0, z0] } = o, sq = o.square ?? 0.75, n = o.rows ?? 18, cols = 14, W = cols + 1, low = o.lower ?? 0.8;
  for (const up of o.only ? [true] : [true, false]) {
    const skin = k.on(up ? o.bone ?? (k.skel.has('Bill') ? 'Bill' : 'Head') : 'Jaw'), f = (i: number) => Math.pow(i / n, 0.9), row = (v: number) => ({ e: bow(o.edge, up ? v : v * low), a: bow(up ? o.back : o.chin, v), w: up ? o.wide(v) : o.wide(v * low) * 0.88 * Math.pow(Math.max(0, 1 - Math.pow(v, 5)), 0.5) });
    const P = new Float32Array((n + 1) * W * 3), N = new Float32Array(P.length), M = new Float32Array((n + 1) * 5 * 3), Mn = new Float32Array(M.length), s = k.sink('coat'), base = s.count;
    for (let i = 0; i <= n; i++) {
      const { e, a, w } = row(f(i)), g = row(f(i) * 0.985);
      for (let j = 0; j <= cols; j++) { const q = (j / cols) * Math.PI, c = Math.cos(q), h = Math.sin(q), v = Math.pow(h, up ? 0.9 : 1.1), m = (i * W + j) * 3; P.set([Math.sign(c) * Math.pow(Math.abs(c), sq) * Math.max(w, 0.0008), y0 + lerp(e[0], a[0], v), z0 + lerp(e[1], a[1], v)], m); N.set([c, (up ? 0.9 : -0.9) * h + 0.001, 0.3 * h], m); }
      // what is seen when it opens
      for (let j = 0; j < 5; j++) { const u = j / 2 - 1, d = 0.05 + 0.4 * (1 - u * u), m = (i * 5 + j) * 3; M.set([u * g.w * 0.86, y0 + lerp(g.e[0], g.a[0], d), z0 + lerp(g.e[1], g.a[1], d)], m); Mn.set([0, up ? -1 : 1, 0], m); }
    }
    addGrid(s, n + 1, W, P, () => skin, { hint: N });
    for (let i = 0; i <= n; i++) for (let j = 0; j < W; j++) k.tags.push({ sink: 'coat', from: base + i * W + j, to: base + i * W + j + 1, on: `=${up ? o.only ?? 'up' : 'low'}=${f(i).toFixed(3)}=${Math.sin((j / cols) * Math.PI).toFixed(3)}`, at: null, tip: 1 });
    addGrid(k.sink('mouth'), n + 1, 5, M, () => skin, { hint: Mn });
  }
}
export interface Horn {
  up: boolean;
  /** 'up', 'low', or the name of an `only`. */
  name: string;
  /** 0 its root, 1 its end; 0 its cutting edge, 1 its back (or its underside). */
  f: number;
  v: number;
}
const HORN = new Map<string, Horn>();
/** In `paint`: where on an `arched` beak a place is, or null. */
export function horn(p: Spot): Horn | null {
  if (!p.on || p.on[0] !== '=') return null;
  let b = HORN.get(p.on);
  if (!b) { const [, w, f, v] = p.on.split('='); HORN.set(p.on, (b = { up: w !== 'low', name: w, f: +f, v: +v })); }
  return b;
}
export { bow };

// ---- the words of their clips ----------------------------------------------------------------------------------------------------------------------
export const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** One of the plan's clips with something more over it. */
export const upon = (name: string, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ ...BIRD[name], ...more, fn: (p, t, u, a) => { BIRD[name].fn(p, t, u, a); fn(p, t, u, a); } });
export interface Look { up?: number; left?: number; tilt?: number; arch?: number }
/** The head where the chest has it, moved (`o`, in neck lengths), and looking there against how it stands. `keep` (0 to 1) is how much of what the trunk does up and down and to and fro it leaves out. Said after the trunk. */
export function gaze(p: APose, a: ClipContext, look: Look = {}, o: { up?: number; ahead?: number; left?: number; keep?: number } = {}, k = 1): void {
  const s = p.skel, N = neckLength(s), t = p.left * DEG, C = Math.cos(t), S = Math.sin(t), round = (v: Vector3) => new Vector3(v.x * C + v.z * S, v.y, v.z * C - v.x * S), chest = s.at[s.index.Chest], root = s.at[0], now = chestOf(p, a.L).at, still = round(chest.clone().sub(root)).add(root), to = round(s.at[s.index.Head].clone().sub(chest).add(new Vector3((o.left ?? 0) * N, (o.up ?? 0) * N, (o.ahead ?? 0) * N)));
  // (a neck of two pieces bends to one side only, the one it is bent to as it stands: `neckTo` left to itself goes from one side to the other in a moment)
  const j = [...s.roles.neck, 'Head'].map((b) => s.at[s.index[b]]), lie = (i: number) => Math.atan2(j[i + 1].z - j[i].z, j[i + 1].y - j[i].y), arch = j.length === 3 ? Math.sign(lie(1) - lie(0)) || 1 : undefined;
  neckTo(p, a.L, to.add(still.lerp(now, 1 - (o.keep ?? 0))), { arch, ...look, up: (a.manner.head ?? 0) + (look.up ?? 0), left: (look.left ?? 0) + p.left }, k);
}
/** What swells: the throat with a voice or a crop, the breast and the belly with the feathers on them. 0 as it is, 1 as much as looks well. */
export function swell(p: APose, o: { throat?: number; breast?: number; belly?: number }): void {
  if (o.throat) { const v = o.throat; p.scales.set('Throat', [1 + 0.26 * v, 1 + 0.2 * v, 1 + 0.36 * v]); }
  if (o.breast) { const v = o.breast; p.scales.set('Breast', [1 + 0.24 * v, 1 + 0.18 * v, 1 + 0.22 * v]); }
  if (o.belly) { const v = o.belly; p.scales.set('Belly', [1 + 0.28 * v, 1 + 0.22 * v, 1 + 0.14 * v]); }
}
const TUCK: Four = [66, -62, -86, -76];
type Four = [number, number, number, number];
/** The legs in the air: drawn up into the feathers of the belly, the toes shut, whichever way the body points (`up`). */
export const tuckLegs = (p: APose, k: number, up = 0): void => { dangling(p, '*', k, TUCK.map((v) => v + up) as Four, -2); toes(p, { grip: 34 * k, shut: 0.6 * k }); };
/** In the air, tipped `up`, before the wings are said. */
export function airborne(p: APose, a: ClipContext, up: number, o: { bank?: number; fan?: number; legs?: number; look?: number; left?: number } = {}): void {
  carried(p, a);
  flight(p, a, 1, { up, bank: o.bank, fan: o.fan });
  tuckLegs(p, o.legs ?? 1, up);
  gaze(p, a, { up: o.look ?? up * 0.7, left: o.left ?? 0, tilt: -(o.bank ?? 0) * 0.8 }, { ahead: 0.25, up: -0.1 });
}
export const between = (x: Wings, y: Wings, k: number): Wings => Object.fromEntries((['spread', 'raise', 'sweep', 'fold', 'bend', 'pitch'] as const).map((n) => [n, lerp(x[n] ?? 0, y[n] ?? 0, k)]));
export const OPEN: Wings = { spread: 1, raise: 94, bend: 6, pitch: 3 };
const beatOf = (p: APose) => birdOf(p.skel).ways.beat;

/** A place to stand on: to its left, ahead (leg lengths) and turned to its left (degrees), from where it stands at rest. */
export type Place = [number, number, number];
/** One foot put down where it would be if the bird stood at `at`, `air` over the ground. */
export function footAt(p: APose, a: ClipContext, id: string, [x, z, left]: Place, air = 0): void {
  const s = p.skel, l = s.legs.find((q) => q.id === id)!, root = s.at[0], r = s.at[s.index[l.toe]], C = Math.cos(left * DEG), S = Math.sin(left * DEG), rx = r.x - root.x, rz = r.z - root.z;
  p.shift(id, { out: ((rx * C + rz * S - rx) / a.L + x) * l.side, ahead: (rz * C - rx * S - rz) / a.L + z, toe: left * l.side, up: air });
}
/** Both feet and the trunk over them brought to `at`; `air` is how high the feet are over it. */
export function standAt(p: APose, a: ClipContext, at: Place, air = 0): void {
  p.x += at[0];
  p.z += at[1];
  p.left += at[2];
  for (const l of p.skel.legs) footAt(p, a, l.id, at, air);
}
/** On foot along a path, `s` of the way (0 to 1) in `n` steps of each foot: a foot stands where it was put until it is its turn. Stops where `s` stops. Said last: the pose is made as if it stood at rest, and is taken along. */
export function stroll(p: APose, a: ClipContext, path: (s: number) => Place, s: number, n: number, lift = 0.2): void {
  const at = path(s), C = Math.cos(at[2] * DEG), S = Math.sin(at[2] * DEG), { x, z } = p;
  p.x = x * C + z * S + at[0];
  p.z = z * C - x * S + at[1];
  p.left += at[2];
  for (const [id, o] of [['L', 0], ['R', 0.5]] as const) {
    const w = s * n + o, k = Math.floor(w), f = w - k, go = clamp((f - 0.56) / 0.44, 0, 1), up = Math.sin(Math.PI * go);
    footAt(p, a, id, path((k - o + 0.28 + smoothstep(0, 1, go)) / n), lift * up);
    p.legs[id].flat = 1 - 0.9 * Math.min(1, up * 1.5);
    p.legs[id].curl += 26 * up;
    toes(p, { grip: 22 * up, shut: 0.7 * up }, id);
  }
  const v = Math.sin(TAU * (s * n - 0.03));
  p.roll -= 2.4 * v;
}
/** In hops from place to place: `[when it leaves, where to]`. A hop is as high as its time in the air is long (`time`, as `t` counts). Returns how deep it is in its knees, and how high in the air (0 to 1). */
export function hops(p: APose, a: ClipContext, t: number, list: [number, Place][], o: { time?: number; high?: number; from?: Place } = {}): { knee: number; air: number } {
  const time = o.time ?? 0.24, high = o.high ?? 0.36;
  let at: Place = o.from ?? [0, 0, 0], air = 0, knee = 0;
  for (const [t0, to] of list) {
    const v = clamp((t - t0) / time, 0, 1), end = t0 + time;
    air = Math.max(air, 4 * v * (1 - v));
    knee = Math.max(knee, hold(t, t0 - 0.16, t0 - 0.05, t0 - 0.04, t0 + 0.03), 0.8 * hold(t, end - 0.03, end + 0.05, end + 0.06, end + 0.2));
    at = [0, 1, 2].map((i) => lerp(at[i], to[i], v)) as Place;
  }
  standAt(p, a, at, (high + 0.16) * air);
  p.y += high * air - 0.17 * knee;
  p.up += -7 * knee + 6 * air;
  for (const id of ['L', 'R']) { p.legs[id].flat = 1 - Math.min(1, air * 1.6); p.legs[id].curl += 34 * air; }
  toes(p, { grip: 24 * air, shut: 0.6 * air });
  return { knee, air };
}
/** A stride that is a hop: both feet at once, up as a thing thrown up is, down into the knees. The head goes along more level than the body. */
export function hopping(p: APose, a: ClipContext, u: number, g = a.gaits.walk, o: { much?: number; back?: boolean; turn?: number; high?: number } = {}): { air: number } {
  carried(p, a, 0.3);
  const d = g.down, v = clamp((u - d) / (1 - d), 0, 1), air = 4 * v * (1 - v), on = u < d ? Math.sin((Math.PI * u) / d) : 0, much = o.much ?? 1, high = (o.high ?? 0.3) * lerp(0.6, 1, much);
  stride(p, { ...g, beats: { L: 0, R: 0.02 }, lift: 0.1, bob: undefined, roll: 0, bend: 0, sway: 0, nod: undefined, carry: -0.08, pitch: undefined }, u, { much, back: o.back, turn: o.turn });
  p.shift('*', { up: (high + 0.05) * air });
  tread(p);
  p.y += high * air - 0.13 * on;
  p.up += 6 * wave(u - d + 0.12) * much;
  p.tail({ up: 8 * wave(u - 0.1) });
  wings(p, a, { raise: 5 * air });
  gaze(p, a, {}, { keep: 0.45 });
  return { air };
}
export const HOPS: Record<string, AnimalClip> = {
  Walk: clip('Hop along', 'move', 'walk', true, (p, _t, u, a) => void hopping(p, a, u)),
  Run: clip('Bound along', 'move', 'trot', true, (p, _t, u, a) => {
    const { air } = hopping(p, a, u, a.gaits.trot, { high: 0.42 });
    p.up -= 7;
    gaze(p, a, {}, { ahead: 0.08, up: -0.03, keep: 0.12 });
    wings(p, a, { raise: 16 + 12 * air, spread: 0.14 + 0.1 * air });
    fan(p, 8 * air);
  }),
  WalkBack: clip('Hop backward', 'move', 'walk', true, (p, _t, u, a) => { hopping(p, a, u, a.gaits.walk, { much: 0.5, back: true }); p.up += 4; gaze(p, a, {}, { up: 0.08, keep: 0.4 }); }, { speed: -0.5 }),
  TurnLeft: clip('Turn on the spot, left', 'move', 'walk', true, (p, _t, u, a) => { hopping(p, a, u, a.gaits.walk, { much: 0.45, turn: 1 }); gaze(p, a, { left: 24 + 12 * wave(u) }, { left: 0.1, keep: 0.4 }); }),
  TurnRight: clip('Turn on the spot, right', 'move', 'walk', true, (p, _t, u, a) => { hopping(p, a, u, a.gaits.walk, { much: 0.45, turn: -1 }); gaze(p, a, { left: -24 - 12 * wave(u) }, { left: -0.1, keep: 0.4 }); }),
  Hop: clip('Hop high', 'move', 'bound', true, (p, _t, u, a) => { const { air } = hopping(p, a, u, a.gaits.bound, { high: 0.62 }); p.leg('*', { up: p.legs.L.up + 0.08 * air }); wings(p, a, { raise: 14 * air, spread: 0.1 * air }); }),
};
/** How fast and how far they hop. */
export const HOPPING = { walk: { time: 1.5, stride: 1.5, down: 0.42, lift: 0.1, curl: 34, tip: 18, ahead: [0, 0] as [number, number] }, trot: { time: 1.45, stride: 2.6, down: 0.34, lift: 0.1, curl: 40, tip: 24, ahead: [0, 0] as [number, number] }, bound: { time: 1.9, stride: 2.2, down: 0.34, lift: 0.1, curl: 40, tip: 22, ahead: [0, 0] as [number, number] } };

/** The flight of small birds: `n` quick beats that carry it up, and then with its wings shut a fall that costs it nothing. */
export const bounding = (n: number, length: number, rise = 0.5, on = 0.62): AnimalClip => clip('Fly in bounds', 'air', length, true, (p, _t, u, a) => {
  const shut = hold(u, on - 0.02, on + 0.1, 0.88, 0.995), w = (v: number) => Math.sin(TAU * (v - 0.4)), v = Math.min(u / on, 1) * n;
  p.y += rise * (w(u) - w(0));
  airborne(p, a, 13 * Math.cos(TAU * (u - 0.4)) + 1.5 * Math.sin(TAU * (v - 0.1)) * (1 - shut), { fan: lerp(birdOf(p.skel).ways.fan, 0, shut), look: 3 });
  wings(p, a, between({ spread: 1, ...beat(v, beatOf(p)) }, { spread: 0.06, raise: 4 }, shut));
}, { speed: 8, tempo: false });
const LAID: AnimalClip['fn'] = (p, _t, _u, a) => wings(p, a, { raise: -13, spread: -0.18 }, 'L');
/** What the plan has, done as a small one does it: on a branch, off the ground, asleep and dead. */
export const PERCHED: Record<string, AnimalClip | null> = {
  Perch: clip('Sit on a branch', 'rest', 8, true, (p, t, u, a) => {
    carried(p, a);
    p.through = true;
    // (the branch is under y = 0: the toes go round it)
    toes(p, { grip: 27 + 2 * wave(u * 2) });
    p.y -= 0.24;
    p.leg('*', { out: -0.05 });
    const slip = ring(t - 5.2, 1.6, 1.1) * (t > 5.2 ? 1 : 0), left = darts(t, [[0, 0], [0.6, 32], [1.7, 14], [2.6, -38], [3.7, -24], [4.6, 10], [6.6, 40], [7.4, 0]], 0.08), tilt = darts(t, [[0, 0], [0.6, 14], [1.7, 0], [3.7, -18], [4.6, 0], [6.6, 10], [7.4, 0]], 0.08);
    p.up += 4 + 1.5 * wave(u * 2) - 9 * slip;
    p.breathe(u * 4, 0.9);
    gaze(p, a, { left, tilt }, { up: -0.12, keep: 0.6 });
    p.tail({ up: 12 * slip - 9 * hold(t, 2.55, 2.62, 2.66, 2.86) });
    wings(p, a, { raise: 10 * Math.max(0, slip) + 5 * hold(t, 2.55, 2.65, 2.7, 2.9) });
    p.blink(blinks(t, 0.62, 2.62, 4.62, 6.62));
  }),
  TakeOff: upon('TakeOff', (p, t) => { const l = 0.24 * hold(t, 0.46, 0.66, 0.85, 1.15); p.y += l; p.shift('*', { up: l }); tuckLegs(p, ramp(t, 0.5, 0.95)); }),
  Fly: upon('Fly', (p) => tuckLegs(p, 1)),
  Glide: upon('Glide', (p) => tuckLegs(p, 1)),
  Land: upon('Land', (p, t) => { p.y += 0.56 * hold(t, 0, 0.12, 0.32, 0.72); }),
  Sit: upon('Sit', (p, _t, u) => swell(p, { breast: 0.25 + 0.1 * wave(u * 3), belly: 0.3 + 0.12 * wave(u * 3) })),
  Sleep: upon('Sleep', (p, _t, u) => swell(p, { breast: 0.65 + 0.16 * wave(u), belly: 0.7 + 0.2 * wave(u) })),
  FallAsleep: upon('FallAsleep', (p, t) => swell(p, { breast: 0.25 + 0.4 * ramp(t, 0.6, 2.4), belly: 0.3 + 0.4 * ramp(t, 0.6, 2.4) })),
  Die: upon('Die', (p, t, _u, a) => { p.y += 0.1 * hold(t, 0.3, 0.52, 0.8, 1.1); wings(p, a, { raise: -13 * ramp(t, 0.8, 1.3), spread: -0.18 * ramp(t, 0.8, 1.3) }, 'L'); }),
  Dead: upon('Dead', LAID),
  // (such short necks turn too fast in the time a hen takes)
  EatStart: { ...BIRD.EatStart, length: 0.85, fn: (p, t, u, a) => BIRD.EatStart.fn(p, t * (0.6 / 0.85), u, a) },
  EatEnd: { ...BIRD.EatEnd, length: 0.95, fn: (p, t, u, a) => BIRD.EatEnd.fn(p, t * (0.7 / 0.95), u, a) },
  Swim: null,
};
/** Things all three do. */
export const PASTIMES: Record<string, AnimalClip> = {
  PuffUp: clip('Puff up against the cold', 'feel', 5, true, (p, t, u, a) => {
    carried(p, a);
    // a ball with a beak in it; now and then it shivers, and draws up one foot and then the other
    const shiver = hold(t, 1.7, 1.85, 2.5, 2.8), one = hold(t, 0.2, 0.6, 1.4, 1.7), other = hold(t, 2.9, 3.3, 4.3, 4.7), s = shiver * wave(t * 9), b = 0.13 * wave(u * 2);
    weight(p, a, -0.85 * one + 0.85 * other);
    p.y -= 0.2;
    p.up += 3;
    p.roll += 1.6 * s;
    swell(p, { breast: 1.1 + b, belly: 1.25 + b, throat: 0.45 });
    for (const [id, k] of [['L', one], ['R', other]] as const) { p.leg(id, { up: 0.26 * k, flat: 1 - k, curl: 34 * k }); toes(p, { grip: 40 * k, shut: 0.7 * k }, id); }
    gaze(p, a, { up: -5, left: darts(t, [[0, -8], [1.7, 10], [3, 16], [4.6, -8]], 0.12), tilt: 2 * s }, { up: -0.42, ahead: -0.1, left: 0.02 * s });
    wings(p, a, { raise: 13 + 3 * s, spread: 0.05 });
    p.tail({ up: -4 + 2 * s });
    p.blink(Math.max(0.3 + 0.7 * shiver, blinks(t, 0.4, 3.2)));
  }),
  Bathe: clip('Bathe in a puddle', 'tricks', 4.2, true, (p, t, u, a) => {
    carried(p, a);
    p.through = true;
    // the breast goes in and throws the water over the back, twice; then the whole bird is a brush in a bucket
    const dip = hold(t, 0.2, 0.42, 0.5, 0.72) + hold(t, 0.95, 1.17, 1.25, 1.47), up = hold(t, 0.52, 0.74, 0.78, 0.98) + hold(t, 1.27, 1.49, 1.53, 1.75), shake = hold(t, 1.8, 2.0, 3.2, 3.45), w = shake * wave(t * 5), v = shake * wave(t * 5 + 0.25);
    p.y -= 0.34 + 0.08 * dip;
    p.up += -20 * dip + 16 * up;
    p.leg('*', { out: 0.05 });
    p.roll += 7 * w;
    swell(p, { breast: 0.6, belly: 0.7 });
    gaze(p, a, { up: -34 * dip + 26 * up, tilt: -13 * v, left: 9 * w + darts(t, [[0, 0], [3.5, 26], [3.95, 0]], 0.09) }, { up: -0.5 * dip + 0.1 * up - 0.15 * shake, ahead: 0.3 * dip });
    wings(p, a, { raise: 18 + 26 * dip + 14 * up + 30 * shake + 15 * w, spread: 0.12 + 0.1 * dip + 0.24 * shake, bend: 9 * v }, 'L');
    wings(p, a, { raise: 18 + 26 * dip + 14 * up + 30 * shake - 15 * w, spread: 0.12 + 0.1 * dip + 0.24 * shake, bend: -9 * v }, 'R');
    p.tail({ left: 18 * v, up: 8 + 8 * dip });
    fan(p, 20 + 14 * shake);
    p.jaw(5 * up);
    p.blink(Math.max(0.75 * dip, 0.65 * shake, blinks(t, 3.55)));
  }, { marks: { splash: 0.45, splash2: 1.2, shake: 1.95 } }),
};
/** A song: notes `[when, how long, how high (0 to 1), trilled so many times a second]`. The throat throbs, the beak keeps time, the tail beats it. */
export type Note = [number, number, number, number?];
export const sing = (label: string, length: number, notes: Note[], o: { up?: number; wide?: number; wings?: number; tail?: number; sway?: number; jerk?: number; crest?: number } = {}): AnimalClip => clip(label, 'voice', length, false, (p, t, _u, a) => {
  carried(p, a);
  const k = hold(t, 0.02, 0.32, length - 0.5, length - 0.12), up = o.up ?? 18;
  let open = 0, high = 0, hit = 0;
  for (const [b, l, h, hz] of notes) { const n = hold(t, b - 0.07, b, b + l, b + l + 0.09); open += n * (hz ? 0.62 + 0.38 * wave((t - b) * hz) : 1); high += n * h; hit += hold(t, b - 0.09, b, b + 0.02, b + 0.2); }
  const j = o.jerk ?? 1;
  p.up += (0.35 * up * k + 3 * j * hit) * 0.8;
  p.y += 0.03 * k - 0.05 * j * hit;
  swell(p, { throat: 0.45 * k + 0.85 * open, breast: 0.45 * k + 0.12 * open, belly: 0.2 * k });
  gaze(p, a, { up: up * k + 13 * high + 4 * j * hit, left: (o.sway ?? 6) * wave(t * 0.42) * k, tilt: 3 * wave(t * 0.7) * k }, { up: 0.14 * k + 0.05 * high, ahead: 0.08 * hit });
  p.jaw((o.wide ?? 27) * open);
  p.tail({ up: -(o.tail ?? 9) * hit });
  const w = o.wings ?? 0;
  wings(p, a, { raise: w * k * (12 + 4 * wave(t * 8)) + 3 * hit, spread: 0.1 * w * k });
  if (o.crest) p.turn('Crest', o.crest * k);
  p.blink(Math.max(0.28 * Math.min(1, open), blinks(t, length - 0.3)));
}, { into: 'Idle', marks: { call: notes[0][0] } });
/** Upside down from what its feet hold, which is over it; it swings, lets go with one foot, and thinks nothing of it. */
export const HANG = clip('Hang upside down', 'tricks', 6, true, (p, t, u, a) => {
  carried(p, a);
  p.through = true;
  const s = 9 * wave(u * 3), free = hold(t, 2.5, 2.9, 3.6, 4.0), h = 0.95;
  p.roll += 180;
  p.y += 1.15;
  p.up += s;
  p.z += h * Math.sin(s * DEG);
  dangling(p, '*', 1, [26 + s, -20 + s, 24 + s, 96 + s], 2);
  toes(p, { grip: 40 });
  if (free > 0) { p.leg('R', { joints: p.legs.R.joints.map((v, i) => lerp(v, [70, -70, 40, -30][i], free)) }); toes(p, { grip: -20 * free }, 'R'); }
  const left = darts(t, [[0, 0], [0.7, 34], [1.6, 12], [2.4, -30], [4.2, -44], [5.3, 0]], 0.12);
  p.neck({ up: 24 + 5 * wave(u * 3 + 0.2), left: left * 0.4 }).head({ up: 16, left: left * 0.6, tilt: left * 0.25 });
  swell(p, { breast: 0.2, belly: 0.2 });
  wings(p, a, { raise: 7 + 6 * Math.abs(wave(u * 3 + 0.1)) + 26 * free, spread: 0.05 + 0.24 * free, bend: 6 * free * wave(t * 3) });
  p.tail({ up: 6 * wave(u * 3 + 0.3) });
  fan(p, 14 * free);
  p.jaw(9 * hold(t, 4.3, 4.4, 4.5, 4.65));
  p.blink(blinks(t, 0.72, 2.42, 5.32));
});
/** The plan's walk for legs that are hardly for walking: a shuffle, with the head carried as `gaze` does it. */
export const SHUFFLE: Record<string, AnimalClip> = Object.fromEntries(([['Walk', 0], ['Run', 0], ['WalkBack', 0], ['TurnLeft', 1], ['TurnRight', -1]] as const).map(([n, w]) => [n, upon(n, (p, _t, u, a) => gaze(p, a, { left: w * (26 + 12 * wave(u * 2)) }, { left: 0.1 * w, ahead: n === 'Run' ? 0.12 : 0, keep: 0.4 }))]));
export const SHUFFLING = { walk: { time: 0.9, stride: 0.9, down: 0.62, lift: 0.12, tip: 16 }, trot: { time: 0.85, stride: 1.4, down: 0.5, lift: 0.14, tip: 18, carry: -0.04 } };

// ---- the pieces of what they wear ------------------------------------------------------------------------------------------------------------------
export const KIN = ['parrot', 'songbird', 'pigeon'];
const X = new Vector3(1, 0, 0);
export const made = (kind: ChannelLook['kind'], color: string): ChannelLook => ({ kind, color });
/** `turn` for a bead whose Z is to look along `n`. */
export const facing = (n: Vector3): V3 => [-Math.asin(clamp(n.y, -1, 1)) / DEG, Math.atan2(n.x, n.z) / DEG, 0];
/** Where a thing stands: its Y along `y`, its Z as far `ahead` as that allows, `size` to the unit. */
export function upright(at: Vector3, y: Vector3, size = 1, ahead = new Vector3(0, 0, 1)): Matrix4 {
  const u = y.clone().normalize(), z = ahead.clone().addScaledVector(u, -ahead.dot(u));
  if (z.lengthSq() < 1e-4) z.copy(X).addScaledVector(u, -u.x);
  z.normalize();
  return new Matrix4().makeBasis(new Vector3().crossVectors(u, z).multiplyScalar(size), u.clone().multiplyScalar(size), z.clone().multiplyScalar(size)).setPosition(at);
}
export const circle = (at: Vector3, n: Vector3, r: number, steps = 20): Vector3[] => { const m = upright(at, n, r); return Array.from({ length: steps }, (_, i) => new Vector3(Math.sin((i / steps) * TAU), 0, Math.cos((i / steps) * TAU)).applyMatrix4(m)); };
export const loop = (k: Kit, channel: string, pts: Vector3[], r: number | [number, number], skin: Skin | ((p: Vector3) => Skin), cols = 7): void => sweep(k.sink(channel), pts, typeof r === 'number' ? r : () => r, skin, { closed: true, cols });
/** Its own axes for a hat: `c` of half the head's width to the unit; `P` a place in them. */
export function onHead(k: Kit, c: number, o: { ahead?: number; up?: number; tilt?: number; roll?: number } = {}): { r: number; m: Matrix4; s: Skin; P: (x: number, y: number, z: number) => Vector3 } {
  // (a peaked crown has it further ahead, before the peak)
  const a = k.need('hat'), r = a.r * c, q = a.at.clone().addScaledVector(a.up, a.r * 0.3).addScaledVector(a.ahead, -a.r * 0.6), m = k.stand('hat', { up: (o.up ?? 0) * r, ahead: (o.ahead ?? 0) * r + (k.flesh.at(q.x, q.y, q.z) < 0 ? 0.32 * a.r : 0), tilt: o.tilt }).multiply(new Matrix4().makeRotationZ((o.roll ?? 0) * DEG)).scale(new Vector3(r, r, r));
  return { r, m, s: k.on('Head'), P: (x, y, z) => new Vector3(x, y, z).applyMatrix4(m) };
}
/** A round line in such axes, 0 ahead and on round by its left. */
export const hoop = (P: (x: number, y: number, z: number) => Vector3, r: number, y: number, n = 40): Vector3[] => Array.from({ length: n }, (_, i) => P(Math.sin((i / n) * TAU) * r, y, Math.cos((i / n) * TAU) * r));
/** A crest that has to go under a hat: laid flat on the crown. */
export const crush = (k: Kit): void => press(k, () => 1, ['crest']);
/** A flat band along points, each with its own way out. */
export function band(k: Kit, channel: string, pts: Vector3[], out: Vector3[], wide: number | ((f: number) => number), thick: number, skin: Skin | ((p: Vector3) => Skin)): void {
  const n = pts.length, prof: [number, number][] = [[-1, 0], [-1, 0.7], [-0.82, 1], [0.82, 1], [1, 0.7], [1, 0], [0, -0.05], [-1, 0]], P = new Float32Array(n * prof.length * 3), N = new Float32Array(P.length), sk = pts.map((p) => (typeof skin === 'function' ? skin(p).slice() : skin));
  pts.forEach((p, i) => {
    const t = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), o = out[i].clone().addScaledVector(t, -out[i].dot(t)).normalize(), x = new Vector3().crossVectors(o, t), w = (typeof wide === 'number' ? wide : wide(i / (n - 1))) / 2;
    prof.forEach(([a, b], j) => { const q = p.clone().addScaledVector(x, a * w).addScaledVector(o, b * thick), m = (i * prof.length + j) * 3, g = j > 5 ? -1 : 1; P.set([q.x, q.y, q.z], m); N.set([g * o.x + a * 0.4 * x.x, g * o.y + a * 0.4 * x.y, g * o.z + a * 0.4 * x.z], m); });
  });
  addGrid(k.sink(channel), n, prof.length, P, (i) => sk[i], { hint: N });
}
/** Points on the body (`lie`: laid on it, `off` out) between places near it, and the ways out there. */
export function along(k: Kit, pts: (V3 | Vector3)[], n: number, off: number | ((f: number) => number)): { p: Vector3; n: Vector3 }[] {
  const c = curve(pts.map((p) => v3(p)));
  return Array.from({ length: n + 1 }, (_, i) => { const q = k.flesh.onto(c(i / n), true); return { p: q.p.addScaledVector(q.n, typeof off === 'number' ? off : off(i / n)), n: q.n }; });
}
/** `n` places strung at equal distances on a closed line. */
export function strung(pts: Vector3[], n: number): Vector3[] {
  const c = [...pts, pts[0]], len = [0];
  for (let i = 1; i < c.length; i++) len.push(len[i - 1] + c[i].distanceTo(c[i - 1]));
  return Array.from({ length: n }, (_, i) => { const w = (i / n) * len[len.length - 1]; let j = 1; while (len[j] < w) j++; return c[j - 1].clone().lerp(c[j], (w - len[j - 1]) / (len[j] - len[j - 1] || 1)); });
}
/** Round the neck `f` of the way up it, tipped `lean` with its front down. */
export function neckRing(k: Kit, f: number, lean = 0): { at: Vector3; ahead: Vector3; r: number } {
  const c = curve([...k.skel.roles.neck, 'Head'].map((b) => v3(k.j(b)))), p = c(f), d = c(Math.min(1, f + 0.15)).sub(c(Math.max(0, f - 0.15))).normalize().add(new Vector3(0, 0, lean)).normalize(), q = k.ring(p, d, 16), at = q.reduce((m, e) => m.add(e.p), new Vector3()).multiplyScalar(1 / 16);
  return { at, ahead: d, r: q.reduce((s, e) => s + e.p.distanceTo(at), 0) / 16 };
}
/** The place of a ring that is in front, `x` to its left: where a ring begins depends on how steep the neck is. */
export function foremost(ring: { p: Vector3 }[], x = 0): number { const z = ring.reduce((m, q) => m + q.p.z, 0) / ring.length, off = (q: { p: Vector3 }) => Math.abs(q.p.x - x) + (q.p.z < z ? 1 : 0); return ring.reduce((b, q, i) => (off(q) < off(ring[b]) ? i : b), 0); }
/** The eye on its left: its middle, the way it looks, and how big it is. */
export function eyeOf(k: Kit): { e: Vector3; n: Vector3; r: number } {
  const e = v3(k.j('LeftEye')), n = k.flesh.normal(e.x + 0.01, e.y, e.z, new Vector3()).clone();
  return { e, n: new Vector3(Math.max(0.4, n.x), n.y * 0.3, clamp(n.z, 0.1, 0.8)).normalize(), r: k.need('hat').r * 0.3 };
}
/** Where a thing is held in the beak: `f` of the way from its hinge to its tip, between the halves; `out` the way it points, `up` over it. */
export function inBill(k: Kit, f = 0.68): { at: Vector3; out: Vector3; up: Vector3; r: number; s: Skin } {
  const a = v3(k.j('Jaw')).setX(0), b = v3(birdOf(k.skel).beak).setX(0), out = b.clone().sub(a).normalize();
  return { at: a.lerp(b, f), out, up: new Vector3(0, out.z, -out.y), r: k.need('hat').r, s: k.on('Head') };
}
/** The leg between the hock and the toes, `f` of the way down: the place, the way up along it, how thick it is. */
export function shankAt(k: Kit, side: string, f: number): { p: Vector3; up: Vector3; r: number; s: Skin } {
  const a = v3(k.j(side + 'Foot')), b = v3(k.j(side + 'Toe')), p = a.clone().lerp(b, f), h = k.flesh.hit(p, X.clone().multiplyScalar(side === 'Left' ? 1 : -1), 0.1);
  return { p, up: a.sub(b).normalize(), r: h ? h.distanceTo(p) : 0.015, s: k.on(side + 'Foot') };
}
/** Feathers on a foot out of the way of what is round it. */
export const bared = (k: Kit, at: Vector3, near: number): void => press(k, (p, part) => (part === 'shank' && p.distanceTo(at) < near ? 1 : -1), ['fluff', 'boot']);

export interface Cap {
  /** A place on it `a` degrees round from ahead (its left is over 0) and `t` down from its top, `lift` out from it, and the way out there. */
  on(a: number, t: number, lift?: number): { p: Vector3; n: Vector3 };
  low(a: number): number;
  s: Skin;
}
/**
 * Cloth, wool or leather over the head, from its top down to `low(a)` degrees, `a` from ahead round by its left (-180 to
 * 180): `off` out from the skin and drawn tight over what is hollow, `thick` from inside to outside. The crest goes under it.
 */
export function cap(k: Kit, channel: string, o: { low: (a: number) => number; off: number; thick: number; tilt?: number; stiff?: number; rows?: number; warp?: (p: Vector3, a: number, t: number) => void }): Cap {
  const h = k.need('hat'), s = k.on('Head'), { e } = eyeOf(k), c = new Vector3(0, lerp(e.y, h.at.y, 0.12), lerp(e.z, h.at.z, 0.55)), u = new Vector3(0, Math.cos((o.tilt ?? 0) * DEG), -Math.sin((o.tilt ?? 0) * DEG)), fw = new Vector3(0, -u.z, u.y), far = Math.max(h.at.distanceTo(c) * 1.4, h.r * 1.45), nt = 20, na = 40;
  const dir = (a: number, t: number) => u.clone().multiplyScalar(Math.cos(t * DEG)).addScaledVector(fw, Math.sin(t * DEG) * Math.cos(a * DEG)).addScaledVector(X, Math.sin(t * DEG) * Math.sin(a * DEG));
  let R = Array.from({ length: nt }, (_, i) => Array.from({ length: na }, (_, j) => Math.min(i < 9 ? far * 1.7 : far, k.flesh.hit(c, dir((j * 360) / na, i * 8), far * 2)?.distanceTo(c) ?? far)));
  const top = R[0].reduce((a, b) => a + b, 0) / na;
  R[0] = R[0].map(() => top);
  for (let n = 0; n < (o.stiff ?? 4); n++) R = R.map((row, i) => row.map((r, j) => Math.max(r, (row[(j + 1) % na] + row[(j + na - 1) % na] + (R[i - 1] ?? row)[j] + (R[i + 1] ?? row)[j]) / 4)));
  const size = (a: number, t: number) => { const x = ((((a % 360) + 360) % 360) / 360) * na, y = clamp(t / 8, 0, nt - 1.001), i = Math.floor(y), j = Math.floor(x) % na, g = (m: number) => lerp(R[m][j], R[m][(j + 1) % na], x - Math.floor(x)); return lerp(g(i), g(i + 1), y - i); };
  const at = (a: number, t: number, lift: number) => { const p = c.clone().addScaledVector(dir(a, t), size(a, t) + o.off + lift); o.warp?.(p, a, t); return p; };
  const on: Cap['on'] = (a, t, lift = 0) => {
    const d = dir(a, t), n = t < 8 ? u.clone() : new Vector3().crossVectors(at(a, t + 3, 0).sub(at(a, t - 3, 0)), at(a + 4, t, 0).sub(at(a - 4, t, 0))).normalize();
    if (n.dot(d) < 0) n.negate();
    return { p: at(a, t, o.thick + lift), n };
  };
  const low = (a: number) => o.low(a - 360 * Math.round(a / 360)), rows = o.rows ?? 14, nc = k.n(44), P = new Float32Array((rows + 3) * nc * 3), N = new Float32Array(P.length);
  for (let i = 0; i < rows + 3; i++) for (let j = 0; j < nc; j++) {
    // over its edge and a little way in under it
    const a = (j / nc) * 360, t = low(a) * Math.min(1, i / rows) - (i === rows + 2 ? 6 : 0), q = i <= rows ? on(a, t) : { p: at(a, t, 0), n: on(a, t).n.negate() };
    P.set([q.p.x, q.p.y, q.p.z], (i * nc + j) * 3);
    N.set([q.n.x, q.n.y, q.n.z], (i * nc + j) * 3);
  }
  addGrid(k.sink(channel), rows + 3, nc, P, () => s, { closed: true, hint: N });
  press(k, (p) => { const d = p.clone().sub(c), l = d.length(); return l > far * 1.9 ? -1 : low(Math.atan2(d.x, d.dot(fw)) / DEG) - Math.acos(clamp(d.dot(u) / l, -1, 1)) / DEG - 1; }, ['body', 'hackle', 'ruff', 'head']);
  crush(k);
  return { on, low, s };
}
/** Its edge, rolled or bound: `up` degrees over it. */
export const rimOfCap = (k: Kit, channel: string, c: Cap, r: number | [number, number], up = 0.5, n = 56): void => loop(k, channel, Array.from({ length: n }, (_, i) => c.on((i / n) * 360, c.low((i / n) * 360) - up, -(typeof r === 'number' ? r : r[0]) * 0.35).p), r, c.s);
/** A flower: petals round `at`, facing `n`, `r` from its middle to their ends; its middle is a cushion. */
export function flower(k: Kit, at: Vector3, n: Vector3, r: number, s: Skin, o: { petals?: number; petal: string; middle: string; wide?: number; rise?: number; rows?: number }): void {
  const m = upright(at, n), x = new Vector3().setFromMatrixColumn(m, 0), z = new Vector3().setFromMatrixColumn(m, 2), c = o.petals ?? 5;
  for (let l = 0; l < (o.rows ?? 1); l++) for (let i = 0; i < c; i++) { const w = ((i + l * 0.5) / c) * TAU, d = x.clone().multiplyScalar(Math.sin(w)).addScaledVector(z, Math.cos(w)), g = 1 - 0.25 * l; k.lock(at.clone().addScaledVector(d, r * 0.1), d.clone().addScaledVector(n, (o.rise ?? 0.3) + 0.5 * l), { len: r * g, wide: r * (o.wide ?? 0.34) * g, thick: 0.22, belly: 0.64, droop: 0, skin: s, sink: o.petal, flat: n.clone().cross(d) }); }
  k.bead(o.middle, at.clone().addScaledVector(n, r * 0.14), [r * 0.2, r * 0.2, r * 0.16], s, { rows: 7, cols: 10, turn: facing(n) });
}
export { cloth, hem, press, ribbon, trunk };
