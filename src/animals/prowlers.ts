import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, sweep } from '../core/builder';
import { clamp, hash, lerp, TAU } from '../core/math';
import { ball, lathe } from '../core/prims';
import type { Flesh, TubeKey } from './flesh';
import { curve, Kit, v3 } from './kit';
import { noise, Spot } from './paint';
import { APose, blinks, hold, keys, LegPose, ramp, wave } from './pose';
import { carried, QUADRUPED } from './clips/quadruped';
import { quadruped, QuadJoints, shaped, Skel, V3, YZ } from './skel';
import type { AnimalClip, ChannelLook, ClipContext, ClipKind, SliderDef, Traits } from './types';

/** What the small prowlers of the night have in common, the raccoon and the badger with their kin and the hedgehog: low bodies, feet with five toes, a face drawn from a few numbers, fur in clumps; and how they stand up, sit and use their hands. */

// ---- the face --------------------------------------------------------------------------------------------------------------------------------------
/** A head in its own units (from the head's joint, before it has its size): a skull, cheeks, a muzzle `long` ahead of `base`, and where things sit on it. Forms along the muzzle are given by how far along it they are, 0 to 1. */
export interface Face {
  /** Half widths, and the middle of it [up, ahead]. */
  skull: V3;
  at: YZ;
  cheek: { at: V3; r: V3 };
  /** How far the brows stand out (1). */
  brow: number;
  base: number;
  long: number;
  /** [along, up, half width, half height over, under]. */
  muzzle: [number, number, number, number, number][];
  jaw: [number, number, number, number][];
  /** The corner of the mouth, as far along as the muzzle goes (under 0: behind its base), and its height there and at the tip. */
  lips: [number, number, number];
  eye: V3;
  eyeR: number;
  dir: V3;
  lid?: number;
  slant?: number;
  /** The ear's root, the way it goes, how long and how wide it is, which way it opens. */
  ear: { at: V3; way: V3; len: number; wide: number; face: V3; tip?: number };
  /** The nose: up, half width; and how far it stands out past the muzzle. */
  nose: [number, number, number];
}
/** The numbers of one animal, for its flesh, its paint and its parts alike: joints with their proportions, and its head. */
export interface Build {
  q: QuadJoints;
  hs: number;
  F: Face;
  /** The muzzle as long as the slider has it, and the head's own places. */
  long: number;
  h: (x: number, y: number, z: number) => V3;
  /** Along the muzzle, 0 its base and 1 its end. */
  z: (f: number) => number;
  /** The tail's length. */
  far: number;
}
export interface Make {
  joints(t: Traits): QuadJoints;
  face(t: Traits): Face;
  /** How big heads are drawn (1.2). */
  big?: number;
  /** The least its first tail bone may be long: with a short tail on a round rump the second joint would be inside, and the solver takes the rump's thickness there for the tail's. */
  root?: number;
}
const builds = new WeakMap<Traits, Build>();
/** Everything about one animal's measures, worked out once. */
export function build(t: Traits, make: Make): Build {
  let m = builds.get(t);
  if (!m) {
    const b = t.body, F = make.face(t), hs = (make.big ?? 1.2) * b.head * (1 + 0.2 * t.toon), J = make.joints(t), [hy, hz] = J.head, on = ([x, y, z]: V3): V3 => [x, y + hy, z + hz], e = F.ear, root = e.at, big = b.ears;
    const q = shaped({ ...J, eye: on(F.eye), ear: [on(root), on([root[0] + e.way[0] * e.len * 0.5 * big, root[1] + e.way[1] * e.len * 0.5 * big, root[2] + e.way[2] * e.len * 0.5 * big]), on([root[0] + e.way[0] * e.len * big, root[1] + e.way[1] * e.len * big, root[2] + e.way[2] * e.len * big])] }, { legs: b.legs, trunk: b.trunk, neck: b.neck, tail: b.tail ?? 1, head: hs, wide: 0.6 + 0.4 * b.bulk });
    // (on short legs a tail hangs only as far as there is room for it)
    const top = q.tail[0][0], end = Math.min(...q.tail.map(([y]) => y)), room = Math.min(1, (top - 0.06 * (0.5 + 0.5 * (b.brush ?? 1))) / Math.max(0.01, top - end));
    q.tail = q.tail.map(([y, z]) => [y < top ? top + (y - top) * room : y, z] as YZ);
    if (make.root) { const [[y0, z0], [y1, z1]] = q.tail, l = Math.hypot(y1 - y0, z1 - z0), f = Math.max(0, make.root / l - 1); q.tail = q.tail.map(([y, z], i) => (i ? [y + (y1 - y0) * f, z + (z1 - z0) * f] : [y, z]) as YZ); }
    const long = F.long * b.muzzle, far = q.tail.slice(1).reduce((n, [y, z], i) => n + Math.hypot(y - q.tail[i][0], z - q.tail[i][1]), 0);
    m = { q, hs, F, long, h: (x, y, z) => [x * hs, q.head[0] + y * hs, q.head[1] + z * hs], z: (f) => F.base + long * f, far };
    builds.set(t, m);
  }
  return m;
}
/** Its bones: the plan's, with a joint for the fingers of each forefoot and one for the tongue. */
export function bones(m: Build): Skel {
  const s = quadruped(m.q), [y, z] = m.q.fore.ball, L = m.F.lips;
  s.pair('Fingers', 'Paw', [(m.q.fore.foot ?? m.q.fore.x), y * 0.9, z + 0.022]);
  return s.bone('Tongue', 'Jaw', m.h(0, lerp(L[1], L[2], 0.3) - 0.006, m.z(lerp(L[0], 1, 0.3))));
}
const S = (r: V3, k: number): V3 => [r[0] * k, r[1] * k, r[2] * k];

/** The head from its numbers: skull, cheeks, brows, the muzzle over a jaw of its own, and the slit between them. */
export function head(k: Kit, m: Build): void {
  const f = k.flesh, { F, hs, h, z } = m, ck = k.b('cheeks'), J = F.jaw, M = F.muzzle, L = F.lips;
  f.ball({ part: 'head', bone: 'Head', at: h(0, F.at[0], F.at[1]), r: S(F.skull, hs), k: 0.03 * hs });
  f.tube({ part: 'muzzle', bones: ['Head'], k: 0.022 * hs, e: 2.3, cap: 0.7, keys: M.map(([a, y, w, up, low]) => ({ p: h(0, y, z(a)), r: S([w, up, low], hs) })) });
  f.tube({ part: 'jaw', bones: ['Jaw'], k: 0.013 * hs, e: 2.2, cap: 0.8, keys: J.map(([a, y, w, r]) => ({ p: h(0, y, z(a)), r: [w * hs, r * hs] })) });
  f.both(() => {
    f.ball({ part: 'cheek', bone: 'Head', at: h(F.cheek.at[0] * (0.6 + 0.4 * ck), F.cheek.at[1], F.cheek.at[2]), r: S([F.cheek.r[0] * ck, F.cheek.r[1] * (0.4 + 0.6 * ck), F.cheek.r[2]], hs), k: 0.028 * hs });
    const [ex, ey, ez] = F.eye, R = F.eyeR, br = F.brow;
    // the brow runs from the bridge of the nose over the eye and down behind it
    if (br > 0) f.tube({ part: 'head', bones: ['Head'], k: 0.018 * hs, keys: [
      { p: h(ex * 0.42, ey + R * 0.75, ez + R * 0.35), r: 0.0075 * br * hs },
      { p: h(ex * 0.95, ey + R * 1.35, ez - R * 0.15), r: 0.0105 * br * hs },
      { p: h(ex * 1.38, ey + R * 0.8, ez - R * 1.5), r: 0.0095 * br * hs },
    ] });
    f.dig({ cut: 'socket', at: k.j('LeftEye'), r: R * 0.97 * hs * k.b('eyes'), k: 0.008 * hs });
    // the lips stand out over the jaw
    f.crease([h(M[0][2] * 0.9, L[1] + 0.006, z(L[0] + 0.12)), h(lerp(M[0][2], M[M.length - 1][2], 0.55), lerp(L[1], L[2], 0.6) + 0.006, z(0.5)), h(M[M.length - 1][2] * 0.8, L[2] + 0.006, z(0.96))], 0.006 * hs, -0.0022 * hs, null);
  });
  f.mouth({ corner: h(0, L[1], z(L[0])), tip: h(0, L[2], z(1)), open: 9, gap: 0.0045 * hs });
}
/** How far it is from the line of the mouth, in head units: for the dark of the lips. */
export function lipLine(p: Spot, m: Build): number {
  const L = m.F.lips, [, hy, hz] = m.h(0, 0, 0), y = (p.y - hy) / m.hs, z = (p.z - hz) / m.hs, z0 = m.z(L[0]), u = (z - z0) / (m.z(1) - z0);
  return u < -0.03 ? 9 : Math.max(0, Math.abs(y - lerp(L[1], L[2], u)) - 0.00225 - Math.max(0, z - z0) * 0.0787);
}

export const PROWL_CHANNELS: Record<string, ChannelLook> = {
  eyeWhite: { kind: 'eye', color: '#35241b' },
  nose: { kind: 'rubber', color: 'nose' },
  whisker: { kind: 'plastic', color: 'whisker', ink: false },
  finger: { kind: 'leather', color: 'paws' },
  claw: { kind: 'leather', color: 'claws' },
};
/** What is not skin on a head: eyes, ears, the nose, teeth, tongue and whiskers. */
export function faceParts(k: Kit, m: Build, o: { iris?: number; pupil?: number; fang?: number; whiskers?: number; glint?: number; rim?: number } = {}): void {
  const { F, hs, h, z } = m, L = F.lips, M = F.muzzle, tip = M[M.length - 1], hd = k.on('Head');
  k.eye({ at: k.j('LeftEye'), r: F.eyeR * hs * k.b('eyes'), dir: F.dir, iris: o.iris ?? 0.98, pupil: o.pupil ?? 0.62, lid: F.lid ?? 14, slant: F.slant ?? 0, glint: o.glint ?? 0.3, rim: o.rim });
  // round ears: a shell as wide as it is high, `tip` how pointed
  const e = F.ear, big = k.b('ears'), W = e.wide * big * hs, at = (f: number, d = 0): V3 => h(e.at[0] + e.way[0] * e.len * big * f, e.at[1] + e.way[1] * e.len * big * f, e.at[2] + e.way[2] * e.len * big * f + d), sharp = e.tip ?? 0;
  k.ear({ line: [at(-0.28), at(0.45, -0.004), at(1, -0.001)], face: e.face, wide: (v) => W * lerp(Math.pow(Math.sin(Math.PI * (0.2 + 0.77 * v)), 0.55), Math.pow(1 - v, 0.8) * (0.8 + 1.0 * v) + 0.03, sharp), cup: 0.62, thick: 0.009 * hs, rows: 10 });
  const [ny, nr, out] = F.nose;
  k.bead('nose', h(0, ny, z(1) + out), S([nr, nr * 0.78, nr * 0.8], hs), hd, { rows: 10, cols: 16, warp: (p) => { p.x *= 1 + 0.24 * p.y; if (p.z > 0) p.z -= 0.45 * Math.exp(-(((Math.abs(p.x) - 0.54) / 0.2) ** 2) - ((p.y + 0.08) / 0.28) ** 2) + 0.15 * Math.exp(-((p.x / 0.1) ** 2)) * (p.y < 0.1 ? 1 : 0); } });
  const y = (f: number) => lerp(L[1], L[2], (f - L[0]) / (1 - L[0])), fang = o.fang ?? 1, gap = (f: number) => 0.0787 * m.long * Math.max(0, f - L[0]);
  k.teeth([h(tip[2] * 0.72, y(0.9) + 0.002 + gap(0.9) * 0.6, z(0.86)), h(lerp(M[0][2], tip[2], 0.6) * 0.82, y(0.35) + 0.002, z(0.3))], 5, (f) => hs * (f < 0.1 ? 0.0085 * fang : 0.0038), [0, -1, 0], 'Head');
  k.teeth([h(tip[2] * 0.6, y(0.84) - 0.003 - gap(0.84) * 0.6, z(0.8)), h(lerp(M[0][2], tip[2], 0.6) * 0.72, y(0.35) - 0.002, z(0.3))], 5, (f) => hs * (f < 0.1 ? 0.0075 * fang : 0.0036), [0, 1, 0], 'Jaw');
  k.cord('tongue', [h(0, y(L[0]) - 0.004, z(L[0] + 0.04)), h(0, y(0.45) - 0.005 - gap(0.45) * 0.4, z(0.45)), h(0, y(0.85) - 0.006 - gap(0.85) * 0.5, z(0.8))], [0.0035 * hs, tip[2] * 0.75 * hs], k.chain(['Jaw', 'Tongue']));
  const w = o.whiskers ?? 1;
  if (w > 0) k.sides((s) => { for (const [i, [u, up, l]] of ([[0.78, 0.22, 0.95], [0.72, 0.02, 1.1], [0.66, -0.2, 1]] as V3[]).entries()) { const a = h(s * lerp(M[0][2], tip[2], u) * 0.95, y(u) + 0.0105 - 0.003 * i, z(u)), q = (f: number, d: number): V3 => [a[0] + s * 0.085 * l * w * hs * f, a[1] + 0.085 * l * w * hs * (up * f - d), a[2] - 0.085 * l * w * hs * (0.3 * f * f)]; sweep(k.sink('whisker'), [q(0, 0), q(0.4, 0.02), q(0.75, 0.09), q(1, 0.2)].map(v3), (f) => 0.0016 * hs * (1 - 0.8 * f), hd, { cols: 4, caps: true }); } });
}

// ---- the body --------------------------------------------------------------------------------------------------------------------------------------
/** One place along the trunk: by a joint and so far ahead of it, how high the back is over that joint, how deep the belly under it, half the width. */
export type Band = [joint: string, ahead: number, over: number, under: number, wide: number];
export interface BodyLook {
  bands: Band[];
  /** Neck widths at its root, its middle and behind the skull [side, up, down]. */
  neck: [V3, V3, V3];
  fat: number;
  /** Thickness of the legs (1: a forearm of 2.6 cm half width), of their muscles, and the feet. */
  leg: number;
  muscle: number;
  paw: number;
  /** The forefeet are hands with fingers of their own (`fingers`), and need no toes in the skin; `web` between the toes. */
  hands?: boolean;
  web?: boolean;
  /** The tail's half width along it, 0 to 1. */
  tail: (f: number) => number;
  cell?: number;
}
export function body(k: Kit, m: Build, o: BodyLook): void {
  const f = k.flesh, w = k.b('bulk'), { h, hs } = m, fat = o.fat;
  f.cell = o.cell ?? 0.0115;
  f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.04, keys: o.bands.map(([j, dz, up, low, wide]): TubeKey => { const [, y, z] = k.j(j), a = y + up + fat, b = Math.max(0.045, y - low * (0.6 + 0.4 * w) - fat * 0.7); return { p: [0, (a + b) / 2, z + dz], r: [wide * w + fat, (a - b) / 2] }; }) });
  const N = k.skel.roles.neck, n0 = k.j(N[0]), n1 = k.j(N[N.length - 1]), wide = (r: V3, more = 1): V3 => [r[0] * (0.5 + 0.5 * w) + fat * more, r[1] + fat * more * 0.7, r[2] * (0.6 + 0.4 * w) + fat * more];
  const [, cy, cz] = k.j('Chest');
  f.tube({ part: 'neck', bones: ['Chest', ...N, 'Head'], k: 0.04, keys: [
    { p: [0, lerp(cy, n0[1], 0.6) - 0.02, lerp(cz, n0[2], 0.6)], r: wide(o.neck[0]) },
    { p: [0, lerp(n0[1], n1[1], 0.5) - 0.008, lerp(n0[2], n1[2], 0.5)], r: wide(o.neck[1], 1.2) },
    { p: h(0, m.F.at[0] * 0.45, 0), r: S(o.neck[2], hs) },
  ] });
  head(k, m);
  legs(k, o);
  f.finer('y', 0, 0.05, 1.5);
  f.finer('y', h(0, -0.05, 0)[1], h(0, 0.1, 0)[1], 1.5);
  f.finer('z', h(0, 0, m.F.base - 0.035)[2], h(0, 0, m.z(1) + 0.02)[2], 1.7);
  const tail = k.skel.roles.tail, last = m.q.tail[m.q.tail.length - 1], [, hy, hz] = k.j('Hips'), T = m.q.tail.length - 1;
  f.limb('tail', 0.022, () => f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.016, keys: [{ p: [0, lerp(hy, m.q.tail[0][0], 0.7), lerp(hz, m.q.tail[0][1], 0.72)], r: o.tail(0) }, ...tail.map((b, i) => ({ p: k.j(b), r: o.tail(i / T) })), { p: [0, last[0], last[1]], r: o.tail(1) }] }));
}

/** Short legs with the muscle high up, a wrist and a heel near the ground, and feet with five toes on their whole sole. */
export function legs(k: Kit, o: { leg: number; muscle: number; paw: number; fat: number; hands?: boolean; web?: boolean }): void {
  const f = k.flesh, { leg: u, muscle: w, fat, paw: pw } = o, mid = (a: V3, b: V3, v: number): V3 => [lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v)], plus = (a: V3, x: number, y: number, z: number): V3 => [a[0] + x, a[1] + y, a[2] + z];
  f.both(() => {
    const [bl, sh, el, wr, ba] = ['Blade', 'UpperArm', 'Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j));
    f.limb('fore', 0.035, () => {
      f.tube({ part: 'foreleg', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], side: [1, 0, 0], k: 0.016, keys: [
        { p: [bl[0] * 0.82, lerp(sh[1], bl[1], 0.6), lerp(sh[2], bl[2], 0.6)], r: [0.032 * w * u + fat, 0.062 * u] },
        { p: [sh[0] * 0.96, sh[1] + 0.008, sh[2] - 0.022 * u], r: [0.043 * w * u + fat, 0.058 * u + fat * 0.5] },
        { p: plus(el, 0, 0.012 * u, 0.008 * u), r: [0.036 * u + fat * 0.7, 0.042 * u, 0.046 * u + fat * 0.6] },
        { p: plus(mid(el, wr, 0.5), 0, 0, 0.004), r: [0.0265 * u + fat * 0.4, 0.029 * u, 0.03 * u + fat * 0.4] },
        { p: plus(wr, 0, 0.004, 0), r: [0.022 * u * (0.7 + 0.3 * pw), 0.0225 * u] },
        { p: [ba[0], Math.max(ba[1] + 0.012 * u, 0.026 * u), ba[2] - 0.016 * u], r: [0.026 * u * pw, 0.0195 * u] },
      ] });
      foot(f, ba, 'LeftPaw', u * pw, o.hands ? 'hand' : o.web ? 'web' : 'paw');
    });
    f.limb('hind', 0.04, () => {
      f.tube({ part: 'hindleg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot'], side: [1, 0, 0], k: 0.016, keys: [
        { p: [hp[0] * 0.8, hp[1] + 0.01, hp[2] + 0.002], r: [0.046 * w * u + fat, 0.078 * u, 0.08 * u] },
        { p: plus(mid(hp, kn, 0.6), 0.002, 0, -0.022 * u), r: [0.052 * w * u + fat, 0.066 * u, 0.074 * u + fat * 0.6] },
        { p: plus(mid(kn, ho, 0.28), 0.003, 0, 0.004), r: [0.038 * u + fat * 0.6, 0.043 * u, 0.047 * u + fat * 0.6] },
        { p: mid(kn, ho, 0.72), r: [0.025 * u + fat * 0.2, 0.029 * u, 0.03 * u] },
        { p: plus(ho, 0, 0.004, 0.006), r: [0.0215 * u, 0.0225 * u, 0.024 * u] },
      ] });
      // the sole, from the heel to the ball
      f.tube({ part: 'paw', bones: ['LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.012, keys: [
        { p: [ho[0], Math.min(ho[1], 0.024 * u), ho[2] + 0.002], r: [0.0195 * u * pw, 0.022 * u] },
        { p: [lerp(ho[0], bt[0], 0.55), 0.022 * u, lerp(ho[2], bt[2], 0.55)], r: [0.022 * u * pw, 0.0215 * u] },
        { p: [bt[0], 0.02 * u, bt[2] - 0.004], r: [0.028 * u * pw, 0.0195 * u] },
      ] });
      foot(f, bt, 'LeftToe', u * pw * 0.96, o.web ? 'web' : 'paw');
    });
    // the muscles are drawn in: the shoulder's edge, the haunch, the thigh
    f.crease([plus(bl, 0.02, -0.01, -0.05 * u), [sh[0] + 0.03, lerp(bl[1], sh[1], 0.55), sh[2] - 0.095 * u], plus(el, 0.03, 0.03 * u, -0.045 * u)], 0.013 * u, 0.0075 * u);
    f.crease([plus(hp, 0.01, 0.075 * u, 0.066 * u), plus(hp, 0.03, -0.03 * u, 0.1 * u), plus(kn, 0.03, 0.03 * u, 0.034 * u)], 0.014 * u, 0.0085 * u);
  });
}
/** A foot on the ground: a pad and five toes, or a broad paddle with skin between them; of a hand only the palm (its fingers are parts of their own). */
function foot(f: Flesh, [x, y, z]: V3, bone: string, u: number, kind: 'paw' | 'web' | 'hand'): void {
  const top = Math.max(0.0185 * Math.sqrt(u), y * 0.9);
  if (kind === 'hand') return f.ball({ part: 'paw', bone, at: [x, top * 0.92, z + 0.001], r: [0.027 * u, top * 0.9, 0.028 * u], k: 0.012 });
  if (kind === 'web') {
    f.ball({ part: 'paw', bone, at: [x, top * 0.72, z + 0.012 * u], r: [0.042 * u, top * 0.68, 0.04 * u], k: 0.012 });
    for (const [dx, dz] of TOES) f.tube({ part: 'paw', bones: [bone], k: 0.005, keys: [{ p: [x + dx * 0.6 * u, top * 0.95, z + 0.004 * u], r: 0.0085 * u }, { p: [x + dx * 1.3 * u, top * 0.68, z + (dz + 0.03) * u], r: [0.0085 * u, Math.min(0.0095 * u, top * 0.66)] }] });
    return;
  }
  f.ball({ part: 'paw', bone, at: [x, top * 0.92, z - 0.002], r: [0.031 * u, top * 0.9, 0.03 * u], k: 0.012 });
  for (const [dx, dz] of TOES) f.ball({ part: 'paw', bone, at: [x + dx * u, top * 0.66, z + dz * u], r: [0.0088 * u, Math.min(top * 0.64, 0.0145 * u), 0.0175 * u], k: 0.0035 });
}
const TOES: [number, number][] = [[-0.0285, 0.013], [-0.0155, 0.026], [0, 0.031], [0.0155, 0.026], [0.0285, 0.013]];
/** Claws on every toe. `fore` how much longer those of the forefeet are. */
export function claws(k: Kit, u: number, len: number, o: { fore?: number; web?: boolean; hind?: number; thick?: number; hands?: boolean } = {}): void {
  for (const bone of ['Paw', 'Toe']) {
    if (bone === 'Paw' && o.hands) continue;
    const [x, y, z] = k.j('Left' + bone), s = bone === 'Toe' ? 0.96 * u : u, l = len * (bone === 'Paw' ? o.fore ?? 1 : o.hind ?? 1), top = Math.max(0.0185 * Math.sqrt(u), y * 0.9);
    if (l > 0) k.claws(bone, TOES.map(([dx, dz]) => [x + dx * s * (o.web ? 1.3 : 1), top * 0.62, z + (dz + (o.web ? 0.036 : 0.0125)) * s] as V3), l, (o.thick ?? 0.0042) * Math.sqrt(s), { drop: 0.5 });
  }
}
/** Hands: five long fingers spread on the ground before each palm, on a bone of their own so that they can close, with a small claw each. */
export function fingers(k: Kit, u: number, len = 0.05): void {
  const [x, , z] = k.j('LeftPaw'), top = 0.017;
  k.sides((s, side) => {
    const skin = k.chain([side + 'Paw', side + 'Fingers']), tip = k.on(side + 'Fingers');
    for (const [i, a] of [-52, -22, 2, 25, 56].entries()) {
      const d = new Vector3(s * Math.sin((a * Math.PI) / 180), 0, Math.cos((a * Math.PI) / 180)), l = len * u * [0.72, 0.95, 1.05, 0.98, 0.76][i], root = new Vector3(s * (x + (i - 2) * 0.0088 * u), top, z + (0.014 - 0.0022 * (i - 2) ** 2) * u), at = (f: number, y: number) => root.clone().addScaledVector(d, l * f).setY(y);
      sweep(k.sink('finger'), [at(-0.15, top * 0.9), at(0.2, top * 1.05), at(0.52, top * 0.95), at(0.8, 0.0085 * u), at(1, 0.0068 * u)], (f) => 0.0072 * u * (1 - 0.32 * f + 0.14 * Math.exp(-(((f - 0.5) / 0.14) ** 2))), (p) => skin(p), { cols: 7, caps: true });
      k.spike('claw', [at(0.9, 0.0085 * u), at(1.14, 0.0095 * u), at(1.32, 0.0025)], 0.0034 * u, tip, { steps: 3, cols: 5 });
    }
  });
}

// ---- the coat --------------------------------------------------------------------------------------------------------------------------------------
/** A border as fur has it: teeth `gap` long along the form that point the way the hair lies, -0.5 to 0.5, to be added to the place or the angle where one colour gives way to the next. */
export function jag(p: Spot, gap: number, seed = 0): number {
  const v = p.along / gap + 1.6 * noise(p.x, p.y, p.z, gap * 1.7, seed) + p.side * 0.37, i = Math.floor(v), f = v - i, big = 0.45 + 0.75 * hash(i * 7.3 + p.side * 3.1 + seed);
  return (f < 0.74 ? f / 0.74 : (1 - f) / 0.26) * big - 0.4;
}
/** The same for a border across the form (a stocking's top, a ring of the tail): teeth side by side round it. */
export function fringe(p: Spot, n: number, seed = 0): number {
  const v = ((p.round * p.side + 180) / 360) * n + 0.8 * noise(p.x, p.y, p.z, 0.05, seed), i = Math.floor(v), f = v - i;
  return (1 - Math.abs(f * 2 - 1)) * (0.45 + 0.75 * hash(i * 5.7 + p.side + seed)) - 0.4;
}
/** Which way the hair lies, for the pen: back over the head from the nose, and down where the body faces ahead (left to themselves the strokes run together in a star there). */
export function combed(p: Spot, m: Build): void {
  const [, hy, hz] = m.h(0, 0, 0), to = (along: number, across: number) => { p.along = along; p.past = 0; p.girth = 1; p.round = (across * 180) / Math.PI; };
  if (p.part === 'head' || p.part === 'cheek') to(-(p.z - hz), Math.atan2(p.y - hy - 0.03 * m.hs, Math.abs(p.x)) * 0.07 * m.hs);
  else if (p.part === 'muzzle' || p.part === 'jaw') to(-(p.z - hz), Math.atan2(p.y - hy, Math.abs(p.x)) * 0.045 * m.hs);
  else if ((p.part === 'trunk' || p.part === 'neck') && Math.abs(p.nz) > 0.62) to(-p.y, Math.abs(p.x));
  else if (p.part === 'paw') to(p.z + p.y, p.x);
}
export interface FurLook {
  /** 1 a raccoon's; under 0.15 none is drawn. */
  fur: number;
  /** The tail's: length of its locks, 0 for none; how far they stand out. */
  tail?: number;
  tailRise?: number;
  /** Points at the cheeks. */
  cheeks?: number;
  /** Clumps over the back and the flanks, how thickly (0.85). */
  back?: number;
}
/** Fur in flat clumps over the trunk, one over the next, fringes under the belly, the throat and behind the legs, points at the cheeks, and the brush of the tail. */
export function fur(k: Kit, m: Build, o: FurLook): void {
  const { fur: much } = o, { hs, h, F } = m, g = 0.8 + 0.2 * much, L = (x: number) => x * (0.35 + 0.65 * much), c = { wide: 0.02 * g, thick: 0.32, belly: 0.4, points: 4, vary: 0.5 };
  if (o.tail) brushed(k, m, o.tail, o.tailRise ?? 0.14);
  if (much < 0.15) return;
  const back = o.back ?? 0.85;
  k.shag((q) => (q.n.y < -0.45 ? 0 : (q.part === 'trunk' && q.s > 0.05) || (q.part === 'neck' && q.s < 0.85) ? back : (q.part === 'hindleg' && q.s < 0.5) || (q.part === 'foreleg' && q.s < 0.42) ? back * 0.95 : 0), { ...c, len: L(0.064), gap: 0.041, rise: 0.06, droop: 0.05, way: (_p, n) => [n.x * 0.2, -0.55 * Math.abs(n.x) - 0.12, -0.75 - 0.6 * Math.max(0, n.y)] });
  k.shag((q) => ((q.part === 'trunk' || q.part === 'neck') && q.n.y < -0.3 && q.s > 0.12 ? 0.85 : 0), { ...c, len: L(0.052), wide: 0.017 * g, gap: 0.034, rise: 0.3, way: (_p, n) => [n.x * 0.25, -1, -0.55], seed: 1 });
  k.shag((q) => (q.part === 'foreleg' && q.s > 0.3 && q.s < 0.62 && q.n.z < -0.4 ? 0.9 : q.part === 'hindleg' && q.s > 0.25 && q.s < 0.7 && q.n.z < -0.5 ? 0.9 : 0), { ...c, len: L(0.038), wide: 0.0145 * g, gap: 0.027, rise: 0.25, way: () => [0, -1, -0.4], seed: 2 });
  const ck = o.cheeks ?? 1;
  if (ck > 0) k.sides((s) => {
    const [cx, cy, cz] = F.cheek.at, [rx, ry] = F.cheek.r, b = k.b('cheeks');
    for (let i = 0; i < 10; i++) {
      const f = i / 9, at = k.flesh.onto(h(s * (cx * (0.6 + 0.4 * b) + rx * b * lerp(0.9, 0.35, f)), cy + ry * lerp(0.75, -0.75, f), cz - 0.012 + 0.012 * Math.sin(f * 9)));
      k.lock(at.p, [s * lerp(0.95, 0.4, f), lerp(0.1, -0.8, f), -0.6], { len: 0.042 * ck * hs * lerp(0.75, 1.1, Math.sin(Math.PI * f)) * (0.4 + 0.6 * much), wide: 0.0125 * hs, thick: 0.36, droop: 0.12, skin: k.on('Head'), flat: [0, 1, -0.4], points: 4 });
    }
  });
}
/** How long the locks of a brush `l` thick are; and how much further along than its root the part of one that shows lies (rows of them cover each other like tiles, so rings are asked for there: `p.on` is 'brush'). */
const LOCK = (l: number) => 0.05 * Math.sqrt(l);
export const showing = (m: Build, l: number): number => (0.72 * LOCK(l)) / m.far;
/** The brush of a tail, in rows round it. */
function brushed(k: Kit, m: Build, l: number, rise: number): void {
  const c = curve([...k.skel.roles.tail.map((b) => k.j(b)), [0, ...m.q.tail[m.q.tail.length - 1]] as V3].map(v3)), len = LOCK(l), rows = Math.max(5, Math.round((m.far - len * 0.5) / (len * 0.5))), skin = k.chain(k.skel.roles.tail), t = new Vector3(), a = new Vector3();
  for (let i = 0; i <= rows; i++) {
    const f = lerp(0.03, 0.985, i / rows), p = c(f);
    t.copy(c(Math.min(1, f + 0.03))).sub(c(Math.max(0, f - 0.03))).normalize();
    const u = new Vector3(1, 0, 0).cross(t).negate().normalize(), r = Math.max(0.012, k.flesh.onto(p.clone().addScaledVector(u, 0.05)).p.distanceTo(p)), n = Math.max(6, Math.round((TAU * r) / (0.021 * Math.sqrt(l))));
    for (let j = 0; j < n; j++) {
      const q = ((j + (i % 2) * 0.5 + 0.25 * hash(i * 3.1 + j)) / n) * TAU, v = 0.88 + 0.26 * hash(i * 7 + j * 1.7), end = i >= rows - 1 ? 0.4 : 1;
      a.set(Math.sin(q), 0, 0).addScaledVector(u, Math.cos(q));
      const at = k.flesh.onto(p.clone().addScaledVector(a, r * 1.05)), d = t.clone().addScaledVector(at.n, -t.dot(at.n) * end).normalize().multiplyScalar(1 - rise).addScaledVector(at.n, rise * end);
      k.lock(at.p.clone().addScaledVector(at.n, -0.004), d, { len: len * v * (i === rows ? 1.15 : 1), wide: ((TAU * r) / n) * 0.86, thick: 0.36, belly: 0.45, points: 4, on: 'brush', skin, flat: new Vector3().crossVectors(at.n, d) });
    }
  }
}
/** Hair of its own colour: a crest along the back, tufts in the ears. `on` is what the paint calls it. */
export function tufts(k: Kit, m: Build, on: string, len = 1): void {
  const e = m.F.ear, big = k.b('ears'), { h, hs } = m;
  k.sides((s, side) => { for (const [x, l] of [[-0.35, 0.85], [0.05, 1.05], [0.4, 0.8]]) k.lock(h(s * (e.at[0] + (x * e.wide + e.way[0] * e.len * 0.1) * big), e.at[1] - 0.002, e.at[2] + e.wide * 0.35 * big), [s * (e.way[0] + x * 0.5), e.way[1], e.way[2] + 0.12], { len: e.len * 0.68 * l * len * big * hs, wide: e.wide * 0.24 * big * hs, thick: 0.4, skin: k.on(side + 'Ear'), on, points: 4, flat: [1, 0, 0] }); });
}

// ---- how they stand up, sit and use their hands ----------------------------------------------------------------------------------------------------
const DEG = Math.PI / 180, _x = new Vector3(1, 0, 0), _y = new Vector3(0, 1, 0), _z = new Vector3(0, 0, 1);
/** Some points of the skin with the bones that move them, by skeleton: how low a body lies in a pose. */
const hides = new WeakMap<Skel, { at: Vector3; bones: [number, number][] }[]>();
/** To be called once by a species' `parts`, for `settle`. */
export function remember(k: Kit): void {
  const m = k.skinMesh!, n = m.pos.length / 3, legs = new Set(k.skel.names.map((b, i) => (/Arm|Forearm|Hand|Paw|Fingers|Thigh|Shin|Foot|Toe|Tail|Jaw|Tongue|Ear/.test(b) ? i : -1))), out: { at: Vector3; bones: [number, number][] }[] = [];
  for (let v = 0; v < n; v += Math.max(1, Math.round(n / 1500))) {
    const bones: [number, number][] = [];
    for (let j = 0; j < 4; j++) if (m.sw[v * 4 + j] > 0) bones.push([m.si[v * 4 + j], m.sw[v * 4 + j]]);
    if (bones.every(([b]) => !legs.has(b))) out.push({ at: new Vector3(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]), bones });
  }
  hides.set(k.skel, out);
}
/** Where the bones are in a pose as it is so far, in the animal's own units. */
export class Now {
  private q: Quaternion[] = [];
  private o: Vector3[] = [];
  constructor(private p: APose, a: ClipContext) {
    const s = p.skel, t = new Quaternion();
    s.names.forEach((n, i) => {
      const own = p.turns.get(n)?.clone() ?? new Quaternion(), up = s.parent[i];
      if (up < 0) own.premultiply(t.setFromAxisAngle(_z, p.roll * DEG)).premultiply(t.setFromAxisAngle(_x, -p.up * DEG)).premultiply(t.setFromAxisAngle(_y, p.left * DEG));
      this.q[i] = up < 0 ? own : this.q[up].clone().multiply(own);
      this.o[i] = up < 0 ? s.at[i].clone().add(new Vector3(p.x, p.y, p.z).multiplyScalar(a.L)) : s.at[i].clone().sub(s.at[up]).applyQuaternion(this.q[up]).add(this.o[up]);
    });
  }
  /** Where a place of the standing animal has come to that goes with a bone (its joint, if none is given). */
  at(bone: string, place?: V3): Vector3 {
    const i = this.p.skel.index[bone];
    return place ? new Vector3(...place).sub(this.p.skel.at[i]).applyQuaternion(this.q[i]).add(this.o[i]) : this.o[i].clone();
  }
  lowest(): number {
    let low = Infinity;
    for (const h of hides.get(this.p.skel) ?? []) low = Math.min(low, h.bones.reduce((y, [i, w]) => y + w * h.at.clone().sub(this.p.skel.at[i]).applyQuaternion(this.q[i]).add(this.o[i]).y, 0));
    return isFinite(low) ? low : 0;
  }
}
/** The trunk let down or lifted until its lowest place is on the ground, `k` of the way. */
export function settle(p: APose, a: ClipContext, k = 1, sink = 0.02): void {
  p.y += k * (-new Now(p, a).lowest() / a.L - sink);
}
/** A foot brought to a place, `k` of the way from where it stands; a hand hangs from its arm, `curl` degrees from as it stands on the ground. */
export function reach(p: APose, a: ClipContext, id: string, to: Vector3, k = 1, o: Partial<LegPose> = {}): void {
  const l = p.skel.legs.find((q) => q.id === id)!, r = p.skel.at[p.skel.index[l.toe]], g = p.legs[id];
  p.leg(id, { out: lerp(g.out, ((to.x - r.x) * l.side) / a.L, k), up: lerp(g.up, (to.y - r.y) / a.L, k), ahead: lerp(g.ahead, (to.z - r.z) / a.L, k), flat: lerp(g.flat, 0, k), free: 0, ...o });
}
/** Both hands somewhere before it: `ahead` and `up` from between the shoulders, `apart` from the middle, in leg lengths as the world has them (turned with `p.left` only). `own` moves one of them (1 the left): out, up, ahead. */
export function hands(p: APose, a: ClipContext, k: number, at: { ahead: number; up: number; apart: number; curl?: number; splay?: number }, own?: (side: 1 | -1) => V3): void {
  const now = new Now(p, a), mid = now.at('LeftUpperArm').lerp(now.at('RightUpperArm'), 0.5), turn = new Quaternion().setFromAxisAngle(_y, p.left * DEG);
  for (const [id, g] of [['FL', 1], ['FR', -1]] as const) {
    const [x, y, z] = own?.(g) ?? [0, 0, 0];
    reach(p, a, id, new Vector3((at.apart + x) * g, at.up + y, at.ahead + z).multiplyScalar(a.L).applyQuaternion(turn).add(mid), k, { curl: (at.curl ?? 40) * k, splay: (at.splay ?? 12) * k });
  }
}
/** What is wanted of a pose that no solver sees to: no part of the trunk or the head in the ground, and no foot asked for further than its leg is long (it leaves the ground instead). */
export function tidy(p: APose, a: ClipContext, sink = 0.018): void {
  if (p.lie > 0 || p.muzzle) return;
  const low = new Now(p, a).lowest() + sink;
  if (low < 0) p.y -= low / a.L;
  const now = new Now(p, a), s = p.skel;
  for (const l of s.legs) {
    const g = p.legs[l.id], js = [...l.bones, l.toe].map((b) => s.at[s.index[b]]), long = 0.985 * js.slice(1).reduce((n, j, i) => n + j.distanceTo(js[i]), 0), ball = js[js.length - 1], hip = now.at(l.bones[0]), to = new Vector3(ball.x + g.out * l.side * a.L, ball.y + g.up * a.L, ball.z + g.ahead * a.L), d = to.clone().sub(hip), far = d.length();
    if (far > long) to.copy(hip).addScaledVector(d, long / far), (g.out = ((to.x - ball.x) * l.side) / a.L), (g.up = (to.y - ball.y) / a.L), (g.ahead = (to.z - ball.z) / a.L);
  }
}
/** A clip that is seen to in that way. */
export const tidied = (c: AnimalClip): AnimalClip => ({ ...c, fn: (p, t, u, a) => (c.fn(p, t, u, a), tidy(p, a)) });
/** Up on its hind legs, `k` of the way: `lean` past upright (under 0: stooped), `crouch` with the knees bent (0 to 1; 0.3), on the `tip` of its toes (degrees). The hips are put over the feet and the head looks ahead. */
export function upright(p: APose, a: ClipContext, k: number, o: { lean?: number; crouch?: number; tip?: number; ahead?: number } = {}): void {
  const s = p.skel, hip = s.j('LeftThigh'), kn = s.j('LeftShin'), ho = s.j('LeftFoot'), bt = s.j('LeftToe'), long = Math.hypot(hip[1] - kn[1], hip[2] - kn[2]) + Math.hypot(kn[1] - ho[1], kn[2] - ho[2]), up = 78 + (o.lean ?? 0), crouch = o.crouch ?? 0.3, tip = (o.tip ?? 0) * DEG, sole = Math.hypot(ho[1] - bt[1], ho[2] - bt[2]);
  p.up += up * k;
  p.spine({ arch: 6 * k });
  p.hips(10 * k);
  // (its tail lies on the ground behind it and does not come through between its legs)
  p.tail({ up: 0.78 * up * k });
  p.neck({ up: -0.5 * up * k }).head({ up: -0.42 * up * k });
  const now = new Now(p, a).at('LeftThigh'), y = lerp(hip[1], ho[1] * 0.6 + sole * Math.sin(tip) + (0.96 - 0.34 * crouch) * long, k), z = lerp(hip[2], lerp(ho[2], bt[2], 0.45 + 0.4 * Math.sin(tip)) + (o.ahead ?? 0) * a.L, k);
  p.y += (y - now.y) / a.L;
  p.z += (z - now.z) / a.L;
  p.shift('H', { out: 0.06 * k, toe: 10 * k, splay: 10 * k, tip: (o.tip ?? 0) * k });
  p.leg('H', { lay: k * (1 - Math.min(1, (o.tip ?? 0) / 30)) });
}
/** On its rump with its back up and its soles on the ground before it, `k` of the way: how a small beast sits to use its hands. */
export function squat(p: APose, a: ClipContext, k: number, up = 58): void {
  p.up += up * k;
  p.spine({ arch: 26 * k });
  p.hips(26 * k);
  // (well back: a tail that passes straight down is laid on the ground to the other side)
  p.tail({ up: (0.66 * up + 38) * k, curl: -56 * k });
  p.neck({ up: -0.4 * up * k }).head({ up: -0.38 * up * k });
  settle(p, a, k);
  const hip = new Now(p, a).at('LeftThigh'), bt = p.skel.j('LeftToe');
  // (the feet stay where they stood, and the rump comes to them)
  p.z += k * ((bt[2] - hip.z) / a.L - 0.42);
  p.shift('H', { out: 0.2 * k, splay: 34 * k, toe: 16 * k });
  p.leg('H', { lay: k });
}

/** The fingers closed, degrees (over 90 a fist), of both hands or of one. */
export const grip = (p: APose, deg: number, side?: 'Left' | 'Right'): APose => (side ? p.turn(side + 'Fingers', deg) : p.both('Fingers', deg));
export const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** Arms that hang before the chest of one that stands up, wrists loose. */
const hung = (p: APose, a: ClipContext, k: number, more = 0): void => hands(p, a, k, { ahead: 0.34, up: -0.3 + more, apart: 0.24, curl: 34 });
/** Up on the hind legs for a look round, and down again: `RiseUp`, `Upright` and `DropDown`; `tall` stretches the neck. */
export const standing = (label: string, tall = 0): Record<string, AnimalClip> => ({
  RiseUp: clip(label + ': up', 'tricks', 1.1, false, (p, t, _u, a) => {
    carried(p, a);
    const d = hold(t, 0, 0.22, 0.26, 0.5), k = keys(t, [[0.18, 0], [0.75, 1.05], [0.92, 0.985], [1.1, 1]]);
    p.y -= 0.1 * d;
    p.neck({ up: tall * k });
    upright(p, a, k);
    hung(p, a, ramp(t, 0.16, 0.55));
    p.tail({ up: 12 * k });
  }, { into: 'Upright' }),
  Upright: clip(label, 'tricks', 6, true, (p, t, u, a) => {
    carried(p, a);
    const l = keys(t, [[0, 0], [0.5, 0], [0.9, 38], [2.1, 34], [2.6, -30], [3.9, -40], [4.6, 0], [6, 0]]);
    p.neck({ up: tall + 2 * wave(u * 3), left: l * 0.5 }).head({ left: l * 0.55, tilt: 6 * hold(t, 4.4, 4.8, 5.3, 5.8) });
    p.spine({ left: l * 0.1 });
    p.x += 0.02 * wave(u);
    upright(p, a, 1, { lean: 1.5 * wave(u * 2) });
    hung(p, a, 1, 0.02 * wave(u * 3));
    p.head({ up: 5 * wave(t * 3) * hold(t, 4.5, 4.7, 5.4, 5.8) });
    p.ears({ back: -12, turn: 14 * hold(t, 1.2, 1.4, 1.9, 2.1) });
    p.tail({ up: 12, wave: 4, at: u });
    p.blink(blinks(t, 0.7, 2.35, 4.3, 5.6));
  }),
  DropDown: clip(label + ': down', 'tricks', 0.85, false, (p, t, _u, a) => {
    carried(p, a);
    const k = 1 - keys(t, [[0, 0], [0.55, 1.02], [0.85, 1]]), land = hold(t, 0.42, 0.55, 0.58, 0.85);
    p.neck({ up: tall * k });
    p.y -= 0.09 * land;
    upright(p, a, k);
    hung(p, a, 1 - ramp(t, 0.2, 0.52));
    p.tail({ up: 12 * k });
  }, { into: 'Idle' }),
});
/** How far up the tail is carried as it stands, degrees from level (0 for one that hangs). */
const high = (p: APose, a: ClipContext): number => { const T = p.skel.roles.tail, r = p.skel.j(T[0]), e = p.skel.j(T[T.length - 1]); return Math.max(0, Math.atan2(e[1] - r[1], r[2] - e[2]) / DEG + (a.manner.tail ?? 0)); };
/** Cowering: so much tail does not go between legs as short as these, it hangs behind them. */
export const SCARED: AnimalClip = { ...QUADRUPED.Scared, fn: (p, t, u, a) => { QUADRUPED.Scared.fn(p, t, u, a); const f = Math.max(0, 1 - high(p, a) / 44); p.tail({ up: 44 * f, curl: 30 * f }); } };
/** Asleep in a ring, the nose by the tail: the plan's two clips, curled up. */
export const CURLED: Record<string, AnimalClip> = Object.fromEntries((['FallAsleep', 'Sleep'] as const).map((n) => [n, { ...QUADRUPED[n], fn: (p, t, u, a) => {
  QUADRUPED[n].fn(p, t, u, a);
  const k = n === 'Sleep' ? 1 : ramp(t, 0.5, 2.3);
  p.spine({ left: 46 * k });
  p.neck({ left: 34 * k }).head({ left: 26 * k });
  // (a tail carried high is laid down for it)
  p.tail({ up: -(high(p, a) + 8) * k });
  p.tail({ left: 30 * k, sweep: 96 * k });
  p.shift('F', { ahead: -0.2 * k });
} }]));
/** Sitting as a small bear does, on its rump with its hands in its lap. */
const lap = (p: APose, a: ClipContext, k: number, m = 0): void => (squat(p, a, k, 44), hands(p, a, ramp(k, 0.3, 0.95), { ahead: 0.4, up: -0.62 + m, apart: 0.2, curl: 30 }));
export const SITTING: Record<string, AnimalClip> = {
  SitDown: clip('Sit down', 'rest', 1.2, false, (p, t, _u, a) => (carried(p, a), lap(p, a, keys(t, [[0, 0], [0.9, 1.03], [1.2, 1]]))), { into: 'Sit' }),
  Sit: clip('Sit', 'rest', 5, true, (p, t, u, a) => {
    carried(p, a);
    p.neck({ left: 10 * wave(u), up: 1.5 * wave(u * 2) }).head({ left: 9 * wave(u), tilt: 7 * wave(u + 0.3) });
    p.spine({ arch: 1.4 * wave(u * 2) });
    lap(p, a, 1, 0.02 * wave(u * 2));
    p.tail({ wave: 5, at: u });
    p.ears({ turn: 16 * hold(t, 2, 2.2, 2.8, 3.1) }, 'L');
    p.blink(blinks(t, 0.8, 2.6, 4.1));
  }),
  StandUp: clip('Stand up from sitting', 'rest', 1, false, (p, t, _u, a) => (carried(p, a), lap(p, a, keys(t, [[0, 1], [0.8, -0.02], [1, 0]]))), { into: 'Idle' }),
};
export const JUMP: AnimalClip = tidied(QUADRUPED.Jump);
/** Digging: the forefeet rake the earth under the chest one after the other, the head low beside them; now and then the hind feet kick it out behind. */
export const DIG: AnimalClip = clip('Dig', 'tricks', 2.4, true, (p, t, _u, a) => {
  carried(p, a);
  const b = hold(t, 1.55, 1.7, 2.1, 2.3), w = 1 - b;
  p.up -= 9 + 1.5 * wave(t * 2.5);
  p.y -= 0.16;
  p.z -= 0.03 * wave(t * 2.5);
  p.shift('F', { out: 0.04 });
  p.neck({ up: -16, left: 5 * wave(t * 1.25) }).head({ up: 4 + 3 * wave(t * 2.5 + 0.2), left: 5 * wave(t * 1.25 + 0.1) });
  p.hips(6 * wave(t * 2.5), 4 * wave(t * 1.25));
  for (const [id, at] of [['FL', 0], ['FR', 0.5]] as const) {
    // forward through the air, back along the ground
    const s = t * 1.25 * 2 + at, air = Math.max(0, wave(s));
    p.shift(id, { ahead: 0.1 + (0.05 - 0.26 * wave(s + 0.25)) * w, up: 0.22 * air * w, flex: 46 * air * w });
    p.leg(id, { flat: 1 - 0.7 * air * w, curl: 30 * air * w });
  }
  for (const [id, at] of [['HL', 0], ['HR', 0.5]] as const) { const s = Math.max(0, wave(t * 2.5 + at)) * b; p.shift(id, { ahead: 0.1 * b - 0.34 * s, up: 0.13 * s, tip: 30 * s }); }
  p.ears({ back: 12 });
  p.tail({ up: 8, wave: 5, at: t * 1.25 });
  p.blink(0.35 + 0.5 * b);
}, { tempo: true });

// ---- what they wear --------------------------------------------------------------------------------------------------------------------------------
export const UP = new Vector3(0, 1, 0);
/** Cloth made to the body: sections of it from behind forward, the outside of the garment and which way is out, by row and by place round it. */
export interface Shell { grid: Vector3[][]; nor: Vector3[][]; skin: Skin[][]; closed: boolean; thick: number }
/** A garment round the trunk along `line` (points inside it, from the loin forward). It goes over the shoulders and the thighs as far as they stand out (`most`), and the legs come out of it below. `arc` leaves it open: degrees from the top, over 0 to the left. */
export function shell(k: Kit, line: V3[], o: { thick: number; off?: number; arc?: (f: number) => [number, number]; rows?: number; cols?: number; most?: number; flare?: (f: number, deg: number) => number }): Shell {
  const c = curve(line.map(v3)), rows = o.rows ?? 20, n = k.n(o.cols ?? 36), closed = !o.arc, grid: Vector3[][] = [], nor: Vector3[][] = [], skin: Skin[][] = [], N = 48, off = (o.off ?? 0.003) + o.thick;
  for (let i = 0; i <= rows; i++) {
    const f = i / rows, p = c(f), z = c(Math.min(1, f + 0.03)).sub(c(Math.max(0, f - 0.03))).normalize(), up = UP.clone().addScaledVector(z, -z.y).normalize(), x = new Vector3().crossVectors(up, z).normalize();
    const a = k.ring(p, z, N, 0, false), b = k.ring(p, z, N, 0, true), far = a.map((q, j) => { const d = q.p.distanceTo(p); return Math.max(d, Math.min(b[j].p.distanceTo(p), d + (o.most ?? 0.05))); });
    let d = far;
    for (let s = 0; s < 2; s++) d = d.map((v, j) => Math.max(far[j], 0.25 * d[(j + 1) % N] + 0.5 * v + 0.25 * d[(j + N - 1) % N]));
    const [a0, a1] = o.arc?.(f) ?? [0, 360], row: Vector3[] = [], nr: Vector3[] = [], sk: Skin[] = [];
    for (let j = 0; j < (closed ? n : n + 1); j++) {
      const deg = lerp(a0, a1, j / n), g = ((((deg % 360) + 360) % 360) / 360) * N, m = Math.floor(g) % N, t = g - Math.floor(g), way = up.clone().multiplyScalar(Math.cos(deg * DEG)).addScaledVector(x, Math.sin(deg * DEG)), q = p.clone().addScaledVector(way, lerp(d[m], d[(m + 1) % N], t) + off + (o.flare?.(f, deg) ?? 0));
      const s1 = k.skinAt(q), s2 = k.trunkAt(q), w = way.y > -0.2 ? 0.55 : 0.2;
      row.push(q); nr.push(way); sk.push(s1.map((v, e) => lerp(s2[e], v, w)) as Skin);
    }
    grid.push(row); nor.push(nr); skin.push(sk);
  }
  k.press(grid.flatMap((r) => r.map((q, j) => q.clone().addScaledVector(nor[0][j] ?? UP, 0))), 0.032);
  return { grid, nor, skin, closed, thick: o.thick };
}
/** Some of the rows of a garment in one colour; `lift` over the rest, `cols` of the way round only. One that is open shows its lining. */
export function band(k: Kit, channel: string, s: Shell, rows: [number, number], o: { lift?: number; cols?: [number, number]; lining?: string } = {}): void {
  const [a, b] = rows, C = s.grid[0].length, [c0, c1] = o.cols ?? [0, s.closed ? C : C - 1], whole = s.closed && !o.cols, nc = whole ? C : c1 - c0 + 1, R = b - a + 1;
  for (const [channel2, lift, sign] of [[channel, o.lift ?? 0, 1], ...(s.closed || o.lift ? [] : [[o.lining ?? channel, -s.thick, -1] as const])] as const) {
    const P = new Float32Array(R * nc * 3), H = new Float32Array(P.length);
    for (let i = 0; i < R; i++) for (let j = 0; j < nc; j++) {
      const e = (c0 + j) % C, n = s.nor[a + i][e], p = s.grid[a + i][e].clone().addScaledVector(n, lift);
      P.set([p.x, p.y, p.z], (i * nc + j) * 3); H.set([n.x * sign, n.y * sign, n.z * sign], (i * nc + j) * 3);
    }
    addGrid(k.sink(channel2), R, nc, P, (i, j) => s.skin[a + i][(c0 + j) % C], { closed: whole, hint: H });
  }
}
/** Its edges rolled over: the first and the last row, and the two long ones of one that is open. */
export function hem(k: Kit, channel: string, s: Shell, w: number, which: 'all' | 'rows' | 'sides' = 'all'): void {
  const R = s.grid.length - 1, C = s.grid[0].length - 1, line = (e: [number, number][], closed: boolean) => sweep(k.sink(channel), e.map(([i, j]) => s.grid[i][j].clone().addScaledVector(s.nor[i][j], -s.thick * 0.4)), w, (_p, f) => { const [i, j] = e[Math.min(e.length - 1, Math.round(f * (closed ? e.length : e.length - 1)) % e.length)]; return s.skin[i][j]; }, { closed, caps: !closed, cols: 6 });
  if (which !== 'sides') for (const i of [0, R]) line(Array.from({ length: C + 1 }, (_, j) => [i, j] as [number, number]), s.closed);
  if (which !== 'rows' && !s.closed) for (const j of [0, C]) line(Array.from({ length: R + 1 }, (_, i) => [i, j] as [number, number]), false);
}
/** A place on a garment: so far along it and round it, 0 to 1 each. */
export function on(s: Shell, f: number, g: number): { p: Vector3; n: Vector3; skin: Skin } {
  const i = Math.round(clamp(f, 0, 1) * (s.grid.length - 1)), C = s.grid[0].length, j = s.closed ? Math.round(g * C) % C : Math.round(clamp(g, 0, 1) * (C - 1));
  return { p: s.grid[i][j].clone(), n: s.nor[i][j].clone(), skin: s.skin[i][j] };
}
/** A seam that lies on the cloth, from corner to corner ([along, round] as `on` has them). */
export function seam(k: Kit, channel: string, s: Shell, way: [number, number][], w: number, lift = 0.1): void {
  k.cord(channel, way.slice(1).flatMap((b, i) => [0, 0.02, 0.2, 0.4, 0.6, 0.8, 0.98].map((f) => { const a = way[i], e = on(s, lerp(a[0], b[0], f), lerp(a[1], b[1], f)); return e.p.addScaledVector(e.n, lift * s.thick); })).filter((p, i, l) => !i || p.distanceTo(l[i - 1]) > 1e-4), w, (p) => k.trunkAt(p), { cols: 5 });
}
/** Sleeves to the middle of the forearm, in as many rings of colour as there are channels. */
export function sleeves(k: Kit, channels: string[], thick: number, to = 0.4, cuff = channels[0]): void {
  k.sides((s, side) => {
    const [sh, el, wr] = ['UpperArm', 'Forearm', 'Hand'].map((b) => v3(k.j(side + b))), way = curve([sh.clone().lerp(el, 0.25), el, el.clone().lerp(wr, to)]), M = channels.length * 3, pts = Array.from({ length: M + 1 }, (_, i) => way(i / M)), far = (p: Vector3, d: V3, most: number) => clamp((k.flesh.hit(p, d, 0.3) ?? p).distanceTo(p), 0.012, most) + thick, w = pts.map((p, i): [number, number] => { const f = i / M, m = lerp(0.075, 0.05, f); return [Math.max(far(p, [0, 0, 1], m), far(p, [0, 0, -1], m)), far(p, [s, 0, 0], m)]; });
    channels.forEach((c, e) => sweep(k.sink(c), pts.slice(e * 3, e * 3 + 4), (f) => w[e * 3 + Math.round(f * 3)], (p) => k.skinAt(p), { cols: 14, up: new Vector3(0, 0, 1) }));
    const end = pts[M], d = end.clone().sub(pts[M - 1]).normalize();
    sweep(k.sink(cuff), [end.clone().addScaledVector(d, -0.008), end.clone().addScaledVector(d, 0.004)], () => [w[M][0] * 1.1, w[M][1] * 1.1], (p) => k.skinAt(p), { cols: 14, caps: true, up: new Vector3(0, 0, 1) });
    k.press(pts, 0.035);
  });
}
/** A strap laid along the skin through points near it, its face out. */
export function lash(k: Kit, channel: string, way: (V3 | Vector3)[], o: { wide: number; thick: number; off?: number; trunk?: boolean; skin?: Skin; n?: number }): { p: Vector3; n: Vector3 }[] {
  const c = curve(way.map(v3)), n = o.n ?? 18, got = Array.from({ length: n + 1 }, (_, i) => k.flesh.onto(c(i / n), o.trunk)), prof: [number, number][] = [[-1, -0.4], [-1, 0.75], [-0.8, 1], [0.8, 1], [1, 0.75], [1, -0.4]], P = new Float32Array(prof.length * (n + 1) * 3), H = new Float32Array(P.length), off = o.off ?? 0.002, skins = got.map((q) => o.skin ?? (o.trunk ? k.trunkAt(q.p) : k.skinAt(q.p)));
  got.forEach((q, j) => {
    const side = got[Math.min(n, j + 1)].p.clone().sub(got[Math.max(0, j - 1)].p).cross(q.n).normalize();
    prof.forEach(([a, b], i) => { const p = q.p.clone().addScaledVector(side, (a * o.wide) / 2).addScaledVector(q.n, off + b * o.thick), m = (i * (n + 1) + j) * 3; P.set([p.x, p.y, p.z], m); H.set([q.n.x, q.n.y, q.n.z], m); });
  });
  addGrid(k.sink(channel), prof.length, n + 1, P, (_i, j) => skins[j], { hint: H });
  k.press(got.map((q) => q.p), Math.max(0.02, o.wide * 0.7));
  return got.map((q) => ({ p: q.p.clone().addScaledVector(q.n, off + o.thick), n: q.n }));
}
/** A frame to make a thing in: at a place, +Y out of it (`n`), +Z the way `ahead` says. */
export function frameAt(p: V3 | Vector3, n: V3 | Vector3, ahead: V3 | Vector3 = [0, 0, 1]): Matrix4 {
  const y = v3(n).normalize(), z = v3(ahead);
  z.addScaledVector(y, -z.dot(y));
  if (z.lengthSq() < 1e-6) z.set(1, 0, 0).addScaledVector(y, -y.x);
  z.normalize();
  return new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z).setPosition(v3(p));
}
/** A ball with corners: a pouch, a bag, a cushion. `square` 0 is a ball. */
export function pad(k: Kit, channel: string, m: Matrix4, r: V3, skin: Skin | ((p: Vector3) => Skin), square = 0.6, warp?: (p: Vector3) => void): void {
  const e = 1 - square;
  ball(k.sink(channel), m.clone().scale(new Vector3(...r)), skin, { rows: 10, cols: k.n(16), warp: (p) => { for (const a of ['x', 'y', 'z'] as const) p[a] = Math.sign(p[a]) * Math.pow(Math.abs(p[a]), e); p.divideScalar(Math.max(1, p.length() / 1.35)); warp?.(p); } });
}
/** A turned thing in a frame: `prof` its [half width, height] from below upward. */
export const turned = (k: Kit, channel: string, m: Matrix4, prof: [number, number][], skin: Skin, cols = 18, warp?: (p: Vector3, a: number, i: number) => void): void => lathe(k.sink(channel), prof, m, skin, { cols: k.n(cols), warp });
/** A thin plate in a frame, its outline by the angle round it: a leaf, a petal, a shell, a patch. `dome` lifts its middle. */
export const plate = (k: Kit, channel: string, m: Matrix4, outline: (a: number) => number, thick: number, skin: Skin, o: { dome?: number; cols?: number; wave?: (p: Vector3, a: number) => number } = {}): void => lathe(k.sink(channel), [[0.001, -thick], [0.55, -thick], [1, -thick * 0.4], [1, thick * 0.4], [0.55, thick], [0.001, thick]], m, skin, { cols: o.cols ?? 24, warp: (p, a) => { const r = outline(a), f = Math.hypot(p.x, p.z); p.x *= r; p.z *= r; p.y += (o.dome ?? 0) * (1 - f * f) + (o.wave?.(p, a) ?? 0); } });
/** A ring of wire. */
export const hoop = (k: Kit, channel: string, m: Matrix4, r: number, w: number, skin: Skin, squash = 1): void => sweep(k.sink(channel), Array.from({ length: 18 }, (_, i) => new Vector3(Math.cos((i / 18) * TAU) * r, 0, Math.sin((i / 18) * TAU) * r * squash).applyMatrix4(m)), w, skin, { closed: true, cols: 6 });
/** A chain hanging from one place to another: links that stand and lie in turn. */
export function chain(k: Kit, channel: string, a: Vector3, b: Vector3, sag: number, link: number, skin: (p: Vector3) => Skin): void {
  const c = curve([a, a.clone().lerp(b, 0.25).add(new Vector3(0, -sag * 0.75, 0)), a.clone().lerp(b, 0.5).add(new Vector3(0, -sag, 0)), a.clone().lerp(b, 0.75).add(new Vector3(0, -sag * 0.75, 0)), b]), n = Math.max(4, Math.round((a.distanceTo(b) + sag) / (link * 1.35)));
  for (let i = 0; i <= n; i++) { const p = c(i / n), t = c(Math.min(1, i / n + 0.02)).sub(c(Math.max(0, i / n - 0.02))).normalize(), side = new Vector3(0, 0, 1).cross(t).lengthSq() > 0.1 ? new Vector3(1, 0, 0) : UP; k.bead(channel, p, 0.001, skin(p), { rows: 2, cols: 4 }); sweep(k.sink(channel), Array.from({ length: 8 }, (_, j) => p.clone().addScaledVector(t, Math.cos((j / 8) * TAU) * link).addScaledVector(i % 2 ? side : new Vector3().crossVectors(t, side).normalize(), Math.sin((j / 8) * TAU) * link * 0.6)), link * 0.24, skin(p), { closed: true, cols: 4 }); }
}
/** The head's own frame for hats: over the skull between the ears, `r` half as wide as the skull is there. */
export function crown(k: Kit): { at: (x: number, y: number, z: number) => Matrix4; r: number; skin: Skin } {
  const a = k.need('hat');
  return { at: (x, y, z) => frameAt(a.at.clone().add(new Vector3(x, y, z).multiplyScalar(a.r)), [0, 1, -0.12], [0, 0, 1]), r: a.r, skin: k.on('Head') };
}

export const sliders = (own: Record<string, SliderDef> = {}): Record<string, SliderDef> => ({
  legs: { label: 'Legs', min: 0.6, max: 1.5 },
  trunk: { label: 'Length', min: 0.75, max: 1.35 },
  bulk: { label: 'Bulk', min: 0.6, max: 1.5 },
  neck: { label: 'Neck', min: 0.6, max: 1.7 },
  head: { label: 'Head', min: 0.7, max: 1.5 },
  muzzle: { label: 'Muzzle', min: 0.6, max: 1.6 },
  cheeks: { label: 'Cheeks', min: 0.7, max: 1.5 },
  ears: { label: 'Ears', min: 0.6, max: 1.7 },
  eyes: { label: 'Eyes', min: 0.75, max: 1.5 },
  paws: { label: 'Paws', min: 0.75, max: 1.4 },
  claws: { label: 'Claws', min: 0.3, max: 1.8 },
  tail: { label: 'Tail', min: 0.4, max: 1.4 },
  brush: { label: 'Brush', min: 0.4, max: 1.6 },
  fur: { label: 'Fur', min: 0, max: 1.7 },
  ...own,
});
