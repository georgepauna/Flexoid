import { Matrix4, Quaternion, Vector3 } from 'three';
import { addGrid, type Sink, sweep } from '../core/builder';
import { lerp, smoothstep } from '../core/math';
import { ball, box, facing, lathe, sheet } from '../core/prims';
import { carried, QUADRUPED } from './clips/quadruped';
import { type Gait, stride } from './gait';
import { curve, type Kit } from './kit';
import { APose, blinks, hold, keys, ramp, wave } from './pose';
import { QuadJoints, Skel, V3, YZ } from './skel';
import { type AnimalClip, type ChannelLook, type ClipContext, type ClipKind, registerWear, type Traits } from './types';
import { backLine, buckle, quad } from './wear';

export const DEG = Math.PI / 180;
type Local = (x: number, y: number, z: number) => V3;

// ---- bones --------------------------------------------------------------------------------------------------------------------------------------
/** What stands apart from the usual four legs: how long its hands' fingers and its feet's toes are, reference units. */
export interface Grip { finger: number; toe: number }
export interface Shape { legs: number; arms: number; trunk: number; neck: number; tail: number; head: number; wide: number; shoulders: number }

/** The joints with other proportions: as `shaped` in skel.ts, but arms and legs each by themselves, so that long arms lift the shoulders over the hips. */
export function proportioned(q: QuadJoints, k: Shape): QuadJoints {
  const mz = q.body[1], hipH = q.hind.hip[0] - q.hind.ball[0], shH = q.fore.shoulder[0] - q.fore.ball[0], at = (z: number) => Math.min(1, Math.max(0, (z - q.hind.hip[1]) / (q.fore.shoulder[1] - q.hind.hip[1])));
  const drop = (z: number) => lerp((k.legs - 1) * hipH, (k.arms - 1) * shH, at(z)), long = (z: number) => mz + (z - mz) * k.trunk, T = ([y, z]: YZ): YZ => [y + drop(z), long(z)];
  const limb = (from: YZ, foot: number, f: number) => ([y, z]: YZ): YZ => (y >= from[0] ? [y + (f - 1) * (from[0] - foot), z + long(from[1]) - from[1]] : [foot + (y - foot) * f, (z - from[1]) * (0.5 + 0.5 * f) + long(from[1])]);
  const n0 = q.neck[0], n1 = T(n0), N = ([y, z]: YZ): YZ => [n1[0] + (y - n0[0]) * k.neck, n1[1] + (z - n0[1]) * k.neck], h1 = N(q.head), H = ([y, z]: YZ): YZ => [h1[0] + (y - q.head[0]) * k.head, h1[1] + (z - q.head[1]) * k.head];
  const t0 = q.tail[0], t1 = T(t0), F = limb(q.fore.shoulder, q.fore.ball[0], k.arms), B = limb(q.hind.hip, q.hind.ball[0], k.legs), { fore: f, hind: h } = q;
  return {
    body: T(q.body), loin: T(q.loin), hips: T(q.hips), chest: T(q.chest), neck: q.neck.map(N), head: h1, jaw: H(q.jaw), tail: q.tail.map(([y, z]) => [t1[0] + (y - t0[0]) * k.tail, t1[1] + (z - t0[1]) * k.tail] as YZ),
    fore: { x: f.x * k.shoulders, foot: (f.foot ?? f.x) * (0.4 + 0.6 * k.shoulders), blade: F(f.blade), shoulder: F(f.shoulder), elbow: F(f.elbow), wrist: F(f.wrist), ball: F(f.ball) },
    hind: { x: h.x * k.wide, foot: (h.foot ?? h.x) * k.wide, hip: B(h.hip), knee: B(h.knee), hock: B(h.hock), ball: B(h.ball) },
    eye: q.eye && [q.eye[0] * k.head, ...H([q.eye[1], q.eye[2]])], ear: q.ear?.map(([x, y, z]) => [x * k.head, ...H([y, z])]),
  };
}

/**
 * A primate's skeleton: an animal on four legs whose feet are hands. Over `quadruped`'s bones a forearm that rolls
 * (`Twist`, in the middle of it, so that the wrist stays where it is), fingers that close (`Paw`, then `Fingers` and
 * `Index`), a thumb, toes and a great toe that do the same, brows, and lips that draw back from the teeth.
 */
export function primateSkeleton(q: QuadJoints, grip: Grip, head: number, tail = true): Skel {
  const s = new Skel(), mid = ([y, z]: YZ): V3 => [0, y, z], neck = q.neck.map((_, i) => `Neck${i + 1}`), h: Local = (x, y, z) => [x * head, q.head[0] + y * head, q.head[1] + z * head];
  s.bone('Body', null, mid(q.body)).bone('Loin', 'Body', mid(q.loin)).bone('Hips', 'Loin', mid(q.hips)).bone('Chest', 'Body', mid(q.chest));
  neck.forEach((n, i) => s.bone(n, i ? neck[i - 1] : 'Chest', mid(q.neck[i])));
  s.bone('Head', neck[neck.length - 1], mid(q.head)).bone('Jaw', 'Head', mid(q.jaw));
  s.pair('Eye', 'Head', q.eye!).pair('Lid', 'Head', q.eye!).pair('Brow', 'Head', h(0.02, 0.06, 0.01)).bone('LipUp', 'Head', h(0, 0.03, 0.045)).bone('LipLow', 'Jaw', h(0, -0.022, 0.045)).bone('Tongue', 'Jaw', h(0, -0.012, 0.055)).pair('Ear', 'Head', q.ear![0]);
  const tails = tail ? q.tail.slice(0, -1).map((_, i) => `Tail${i + 1}`) : [];
  tails.forEach((n, i) => s.bone(n, i ? tails[i - 1] : 'Hips', mid(q.tail[i])));
  const { fore: f, hind: b } = q, along = (a: number, e: number, y: number, top: number, low: number) => lerp(a, e, Math.min(1, Math.max(0, (top - y) / (top - low))));
  const fx = (p: YZ): V3 => [along(f.x, f.foot!, p[0], f.shoulder[0], f.ball[0]), ...p], hx = (p: YZ): V3 => [along(b.x, b.foot!, p[0], b.hip[0], b.ball[0]), ...p], e = fx(f.elbow), w = fx(f.wrist), p = fx(f.ball), a = hx(b.hock), t = hx(b.ball);
  s.pair('Blade', 'Chest', [f.x * 0.75, ...f.blade]).pair('UpperArm', 'Blade', fx(f.shoulder)).pair('Forearm', 'UpperArm', e).pair('Twist', 'Forearm', [(e[0] + w[0]) / 2, (e[1] + w[1]) / 2, (e[2] + w[2]) / 2]).pair('Hand', 'Twist', w).pair('Paw', 'Hand', p);
  const F = grip.finger, G = grip.toe;
  s.pair('Fingers', 'Paw', [p[0], p[1] - 0.004, p[2] + F * 0.48]).pair('Index', 'Paw', [p[0] - F * 0.24, p[1] - 0.004, p[2] + F * 0.46]);
  s.pair('Thumb', 'Hand', [lerp(w[0], p[0], 0.35) - F * 0.2, lerp(w[1], p[1], 0.45), lerp(w[2], p[2], 0.35)]).pair('Thumb2', 'Thumb', [lerp(w[0], p[0], 0.35) - F * 0.44, lerp(w[1], p[1], 0.75), lerp(w[2], p[2], 0.35) + F * 0.3]);
  s.pair('Thigh', 'Hips', hx(b.hip)).pair('Shin', 'Thigh', hx(b.knee)).pair('Foot', 'Shin', a).pair('Toe', 'Foot', t).pair('Toes', 'Toe', [t[0], t[1] - 0.004, t[2] + G * 0.45]);
  s.pair('BigToe', 'Foot', [lerp(a[0], t[0], 0.5) - G * 0.22, t[1], lerp(a[2], t[2], 0.45)]).pair('BigToe2', 'BigToe', [lerp(a[0], t[0], 0.5) - G * 0.52, t[1] - 0.004, lerp(a[2], t[2], 0.45) + G * 0.36]);
  for (const [side, sg, c] of [['Left', 1, 'L'], ['Right', -1, 'R']] as const) {
    s.legs.push({ id: 'F' + c, side: sg, kind: 'fore', bones: ['UpperArm', 'Forearm', 'Hand'].map((n) => side + n), toe: side + 'Paw', blade: side + 'Blade', fold: [1, 0.1], axis: [-1, 0, 0] });
    s.legs.push({ id: 'H' + c, side: sg, kind: 'hind', bones: ['Thigh', 'Shin', 'Foot'].map((n) => side + n), toe: side + 'Toe', fold: [1, 0.7], axis: [1, 0, 0] });
  }
  s.roles = { front: ['Chest'], back: ['Loin', 'Hips'], neck, head: 'Head', jaw: 'Jaw', tail: tails, ears: ['Ear'], eye: 'Eye', lid: 'Lid', wing: [] };
  return s;
}

// ---- the head ------------------------------------------------------------------------------------------------------------------------------------
/** What makes one face and not another; 1 is a macaque's, or as it says. Lengths are parts of a head whose skull is 0.072 half wide. */
export interface Face {
  /** How big the head is, and its skull: how wide, how high. */
  hs: number;
  wide: number;
  high: number;
  /** The muzzle: how far it comes out, how wide it is, how deep. */
  mz: number;
  mw: number;
  mh: number;
  /** The ridge over the eyes, the cheeks, the crest from the crown back. */
  brow: number;
  cheek: number;
  crest: number;
  /** The nose: a small one between two nostrils, one that turns sideways, a broad flat one with great nostrils, a snout's end. */
  nose: 'small' | 'wide' | 'broad' | 'snout';
  /** Where the eye is, and how big. */
  eye: [number, number, number, number];
  chin: number;
  /** How far the nose lies back from the end of the muzzle over a long upper lip, 0 to 1 (0). */
  back?: number;
}
/** Everything about the mouth is laid along one arc: the slit, both lips and the teeth. */
export function mouthOf(o: Face): { corner: V3; tip: V3; open: number; gap: number; arc: (a: number, much?: number) => [number, number] } {
  const z0 = 0.074 + 0.014 * (o.mz - 1) * (o.mz > 1 ? 1.4 : 1), z1 = 0.096 + 0.05 * o.mz, w = 0.038 * o.mw, y = -0.002 - 0.004 * o.mh;
  return { corner: [0, y - 0.001, z0], tip: [0, y - 0.004, z1], open: 8, gap: 0.0055, arc: (a, much = 1) => { const c = Math.cos(a), s = Math.sin(a), e = 0.8; return [w * much * Math.sign(s) * Math.pow(Math.abs(s), e), z0 + 0.004 + (z1 - z0 - 0.012) * much * Math.pow(Math.max(0, c), e)]; } };
}

export function primateHead(k: Kit, o: Face): void {
  const f = k.flesh, { hs } = o, h = k.local('Head', hs), S = (v: number) => v * hs, m = mouthOf(o), [ex, ey, ez, er] = o.eye, mt = 0.09 + 0.05 * o.mz;
  // the skull: a round vault over a flat face
  f.tube({ part: 'head', bones: ['Head'], k: S(0.03), cap: 0.8, keys: [
    { p: h(0, 0.058, 0.066), r: [S(0.054 * o.wide), S(0.046 * o.high)] },
    { p: h(0, 0.066, 0.028), r: [S(0.072 * o.wide), S(0.062 * o.high), S(0.058)] },
    { p: h(0, 0.056, -0.022), r: [S(0.063 * o.wide), S(0.056 * o.high), S(0.052)] },
  ] });
  if (o.crest > 0.03) f.tube({ part: 'crest', bones: ['Head'], k: S(0.045), keys: [
    { p: h(0, 0.052 + 0.05 * o.high, 0.048), r: [S(0.034), S(0.014 + 0.006 * o.crest)] },
    { p: h(0, 0.052 + 0.052 * o.high + 0.012 * o.crest, 0.0), r: [S(0.043), S(0.026 + 0.014 * o.crest)] },
    { p: h(0, 0.044 + 0.034 * o.high, -0.054), r: [S(0.05), S(0.026 + 0.012 * o.crest)] },
  ] });
  // the muzzle, from the front back as its hair lies, and the jaw under it
  const yn = 0.018 + 0.004 * o.mh, tight = o.nose === 'snout' ? 0.86 : 1;
  f.tube({ part: 'muzzle', bones: ['Head'], k: S(0.022), e: o.back ? 2 : 2.3, cap: o.back ? 1 : 0.7, keys: [
    { p: h(0, yn - 0.001 - 0.003 * (o.back ?? 0), mt - 0.012 - 0.007 * (o.back ?? 0)), r: [S(0.033 * o.mw * tight), S((0.021 - 0.005 * (o.back ?? 0)) * o.mh), S(0.021 * o.mh)] },
    { p: h(0, yn + 0.002, lerp(0.075, mt, 0.5)), r: [S(0.037 * o.mw), S(0.026 * o.mh), S(0.024 * o.mh)] },
    { p: h(0, yn + 0.008, 0.066), r: [S(0.043 * o.mw), S(0.034 * o.mh), S(0.03 * o.mh)] },
  ] });
  f.tube({ part: 'jaw', bones: ['Jaw'], k: S(0.02), e: 2.3, cap: 0.8, keys: [
    { p: h(0, -0.021 * o.mh, mt - 0.02), r: [S(0.026 * o.mw), S(0.0135 * o.mh), S(0.013 * o.chin)] },
    { p: h(0, -0.019 * o.mh, lerp(0.07, mt, 0.4)), r: [S(0.032 * o.mw), S(0.017 * o.mh), S(0.016 * o.chin)] },
    { p: h(0, -0.006, 0.04), r: [S(0.043 * o.mw), S(0.026), S(0.022)] },
  ] });
  // lips: two rolls along the arc of the mouth, each on a bone of its own
  for (const [bone, y, r, much] of [['LipUp', 0.0108, 0.0096, 1], ['LipLow', -0.013, 0.0092, 0.95]] as const)
    f.tube({ part: 'lip', bones: [bone], k: S(0.007), side: [0, 1, 0], keys: [-1.35, -1, -0.62, -0.3, 0, 0.3, 0.62, 1, 1.35].map((a) => { const [x, z] = m.arc(a, much); return { p: h(x, m.corner[1] + y * (0.72 + 0.28 * o.mh) * (1 - 0.3 * Math.abs(a) / 1.35), z), r: S(r * (1 - 0.35 * (Math.abs(a) / 1.35) ** 2)) }; }) });
  f.both(() => {
    f.ball({ part: 'brow', bone: 'LeftBrow', at: h(ex * 0.98, ey + er + 0.004 + 0.002 * o.brow, ez - 0.007 + 0.006 * o.brow), r: [S(0.025 + 0.004 * o.brow), S(0.008 + 0.0035 * o.brow), S(0.013 + 0.004 * o.brow)], k: S(0.022), turn: [0, 18, -10] });
    f.tube({ part: 'cheek', bones: ['Head'], k: S(0.026), side: [1, 0.2, 0.3], keys: [{ p: h(0.034 + 0.012 * o.cheek, 0.024, 0.066), r: [S(0.014 + 0.008 * o.cheek), S(0.024)] }, { p: h(0.036 + 0.022 * o.cheek, 0.022, 0.028), r: [S(0.018 + 0.012 * o.cheek), S(0.036)] }] });
    // the hollow the eye lies in, the furrow from the nose to the corner of the mouth
    f.dig({ cut: 'socket', at: h(ex, ey, ez + er * 0.72), r: S(er * 1.02), k: S(0.008) });
    f.crease([h(0.018 * o.mw, 0.036, lerp(0.08, mt, 0.45)), h(0.036 * o.mw, 0.018, lerp(0.075, mt, 0.3)), h(0.044 * o.mw, -0.004, 0.074)], S(0.006), S(0.0035));
  });
  // the nose: its bridge, its tip and the nostrils
  const back = o.back ?? 0, nz = lerp(mt + 0.005, 0.103 + 0.012 * o.mz, back), ny = yn + lerp(0.017, 0.0215, back) * o.mh;
  f.tube({ part: 'nose', bones: ['Head'], k: S(0.013), keys: [{ p: h(0, ny, nz - 0.012), r: [S(0.009), S(0.008)] }, { p: h(0, lerp(ny, ey, 0.55) + 0.003, lerp(nz, 0.1, 0.62)), r: [S(0.0085), S(0.008)] }, { p: h(0, ey + 0.004, ez + 0.006), r: [S(0.0085), S(0.009)] }] });
  if (back) {
    // a small flat nose where the long upper lip begins, wherever the muzzle has come to
    // (the trunk only: `Flesh.at` keeps the limbs it found the first time it was asked for them, and there are none yet)
    const z = (f.hit(h(0, ny, 0.06), [0, 0, 1], 2, true)?.z ?? h(0, 0, nz)[2]);
    f.ball({ part: 'nose', bone: 'Head', at: [0, h(0, ny + 0.002, 0)[1], z - S(0.004)], r: [S(0.017), S(0.0085), S(0.009)], k: S(0.008) });
    f.both(() => f.dig({ cut: 'nostril', at: [S(0.0068), h(0, ny - 0.001, 0)[1], z + S(0.005)], r: [S(0.0042), S(0.003), S(0.008)], turn: [0, 0, 24], k: S(0.002) }));
  } else if (o.nose === 'broad') f.both(() => {
    f.ball({ part: 'nose', bone: 'Head', at: h(0.0145, ny - 0.002, nz - 0.006), r: [S(0.0155), S(0.0125), S(0.0125)], k: S(0.007) });
    f.dig({ cut: 'nostril', at: h(0.0135, ny - 0.0045, nz + 0.0045), r: [S(0.0088), S(0.0062), S(0.009)], turn: [0, 14, 24], k: S(0.004) });
  });
  else {
    const w = o.nose === 'wide' ? 1.45 : o.nose === 'snout' ? 1.05 : 0.95;
    f.ball({ part: 'nose', bone: 'Head', at: h(0, ny, nz - 0.005), r: [S(0.0125 * w), S(0.0095), S(0.0105)], k: S(0.009) });
    f.both(() => f.dig({ cut: 'nostril', at: h(0.0062 * w, ny - 0.0025, nz + 0.0035), r: [S(0.0034 * w), S(0.0042), S(0.006)], turn: [0, o.nose === 'wide' ? 34 : 8, o.nose === 'wide' ? -18 : 20], k: S(0.002) }));
  }
  f.mouth({ corner: h(...m.corner), tip: h(...m.tip), open: m.open, gap: S(m.gap) });
  lipped(k, h(...m.corner), h(...m.tip));
}
/** What lies over the slit goes with the upper lip and what lies under it with the lower one, however near they are to each other: `weigh` knows it for the head and the jaw only. */
function lipped(k: Kit, corner: V3, tip: V3): void {
  const f = k.flesh, was = f.weigh.bind(f), U = k.skel.index.LipUp, D = k.skel.index.LipLow, dy = tip[1] - corner[1], dz = tip[2] - corner[2];
  f.weigh = (x, y, z, out, list, trunkOnly) => {
    const r = was(x, y, z, out, list, trunkOnly), s = r.skin, both = s[U] + s[D];
    if (both > 0) (s[U] = 0), (s[D] = 0), (s[(y - corner[1]) * dz - (z - corner[2]) * dy > 0 ? U : D] = both);
    return r;
  };
}

/** Teeth in two rows behind the lips: broad ones before, `canine` times as long an eye-tooth, and the grinders. */
export function primateTeeth(k: Kit, o: Face, canine = 1): void {
  const h = k.local('Head', o.hs), m = mouthOf(o), n = 6;
  for (const [bone, d] of [['Head', -1], ['Jaw', 1]] as const) {
    const skin = k.on(bone), open = d > 0 ? Math.tan(m.open * DEG) : 0;
    for (const s of [1, -1]) for (let i = 0; i < n; i++) {
      const [x, z] = m.arc(((i + 0.5) / n) * 1.2 * s, 0.84), eye = i === (d > 0 ? 2 : 2), w = o.hs * (i < 2 ? 0.0046 : 0.0042), y = m.corner[1] + (d < 0 ? 0.0065 : -0.0075 - 0.4 * open * (z - m.corner[2]));
      if (eye && canine > 0.6) k.spike('tooth', [h(x, y - d * 0.003, z), h(x, y + d * 0.004 * canine, z + 0.001), h(x, y + d * 0.0095 * canine, z - 0.001)], w * 1.15, skin, { steps: 4, cols: 7, tip: 0.2 });
      else k.bead('tooth', h(x, y, z), [w, o.hs * 0.0066, o.hs * 0.0034], skin, { rows: 6, cols: 10, turn: [0, ((i + 0.5) / n) * 62 * s, 0], warp: (p) => { const e = Math.pow(Math.abs(p.x) ** 5 + Math.abs(p.y) ** 5 + Math.abs(p.z) ** 3, 0.2) || 1; p.multiplyScalar(1 / Math.max(0.8, e)); } });
    }
    // the gums they stand in
    k.cord('gum', [-1.25, -0.8, -0.4, 0, 0.4, 0.8, 1.25].map((a) => { const [x, z] = m.arc(a, 0.83); return h(x, m.corner[1] + (d < 0 ? 0.0125 : -0.014 - 0.4 * open * (z - m.corner[2])), z); }), o.hs * 0.0052, skin, { cols: 7 });
  }
  k.cord('tongue', [h(0, -0.013, 0.05), h(0, -0.0125, lerp(m.corner[2], m.tip[2], 0.3)), h(0, -0.0145, lerp(m.corner[2], m.tip[2], 0.72))], [o.hs * 0.0045, o.hs * 0.016 * o.mw], k.chain(['Jaw', 'Tongue']), { cols: 10 });
}

/** A primate's ear: a round shell at the side of the head with a rolled rim and a fold inside. `r` half its width and height, `out` how far it is turned from straight ahead (90 lies along the head), `lobe` how narrow it is below. */
export function primateEar(k: Kit, at: V3, r: [number, number], out: number, o: { lobe?: number; cup?: number; lean?: number; point?: number } = {}): void {
  const R = k.n(8), C = k.n(26), lobe = o.lobe ?? 0.25, cup = o.cup ?? 0.5, point = o.point ?? 0;
  k.sides((s, side) => {
    const c = new Vector3(at[0] * s, at[1], at[2]), n = new Vector3(Math.sin(out * DEG) * s, 0.05, Math.cos(out * DEG)).normalize(), y = new Vector3(0, 1, 0).applyAxisAngle(n, (o.lean ?? 12) * DEG * s).addScaledVector(n, 0).normalize(), x = new Vector3().crossVectors(y, n).normalize().multiplyScalar(s), skin = k.on(side + 'Ear');
    y.addScaledVector(n, -y.dot(n)).normalize();
    // (x runs out from the head, to the rim that stands off it)
    if (x.x * s < 0) x.negate();
    for (const inner of [true, false]) k.coat(inner ? 'earIn' : 'ear', (sink: Sink) => {
      const P = new Float32Array((R + 1) * C * 3), H = new Float32Array(P.length), p = new Vector3();
      for (let i = 0; i <= R; i++) for (let j = 0; j < C; j++) {
        const v = i / R, a = (j / C) * Math.PI * 2, cx = Math.cos(a), sy = Math.sin(a), w = 1 - lobe * Math.max(0, -sy) - 0.12 * point * Math.max(0, sy), up = r[1] * (1 + 0.5 * point * Math.pow(Math.max(0, sy), 4)), g = (i * C + j) * 3, roll = smoothstep(0.72, 1, v), hollow = cup * r[0] * (v * v - 1);
        // a hollow, a fold round it, and the rim that rolls over to the front
        const fold = 0.13 * r[0] * Math.exp(-(((v - 0.58) / 0.13) ** 2)) * smoothstep(-0.9, 0.2, cx), rim = 0.16 * r[0] * Math.sin(roll * Math.PI) * smoothstep(-1.1, -0.2, cx + 0.3 * sy), wide = v * (1 - 0.07 * roll * roll);
        p.copy(c).addScaledVector(x, cx * r[0] * w * wide).addScaledVector(y, sy * up * wide).addScaledVector(n, hollow + (inner ? fold + rim : -0.09 * r[0] * (1 - v * v) - 0.02 * r[0]));
        P.set([p.x, p.y, p.z], g);
        H.set(inner ? [n.x, n.y, n.z] : [-n.x, -n.y, -n.z], g);
      }
      addGrid(sink, R + 1, C, P, () => skin, { closed: true, hint: H });
    });
  });
}

// ---- hands and feet --------------------------------------------------------------------------------------------------------------------------------
/** A palm with four fingers and a thumb, flat on the ground as it is modelled, and a foot that is all but the same. `r` how thick a finger is, `w` half the width of the palm. */
export function hand(k: Kit, o: { w: number; r: number; len: number; thumb: number; wrist: number }): void {
  const f = k.flesh, [wx, wy, wz] = k.j('LeftHand'), [x, , z] = k.j('LeftPaw'), t = o.r * 1.35;
  f.tube({ part: 'palm', bones: ['LeftHand'], side: [1, 0, 0], k: 0.012, e: 2.5, cap: 0.6, keys: [
    { p: [wx, wy + 0.004, wz], r: [o.wrist, o.wrist * 0.85] },
    { p: [lerp(wx, x, 0.5), lerp(wy, t, 0.5) + 0.001, lerp(wz, z, 0.5)], r: [lerp(o.wrist, o.w, 0.8), t * 1.25] },
    { p: [x, t + 0.001, z], r: [o.w, t * 1.08] },
    { p: [x, t * 0.96, z + o.len * 0.1], r: [o.w * 0.92, t * 0.9] },
  ] });
  // the ball of the thumb
  const [ax, ay, az] = k.j('LeftThumb'), [bx, by, bz] = k.j('LeftThumb2');
  f.tube({ part: 'palm', bones: ['LeftThumb'], side: [1, 0, 0], k: 0.01, keys: [{ p: [ax + o.w * 0.25, ay, az - o.len * 0.05], r: o.r * 1.35 }, { p: [lerp(ax, bx, 0.55), Math.max(o.r * 1.1, lerp(ay, by, 0.55)), lerp(az, bz, 0.55)], r: o.r * 1.12 }] });
}
export function digits(k: Kit, o: { w: number; r: number; len: number; thumb: number; bones: [string, string, string, string | null]; big: [string, string]; bigR: number; nail?: number }): void {
  const [root, base, end, index] = o.bones, [x0, , z0] = k.j('Left' + base), big = o.big.map((b) => k.j('Left' + b));
  k.sides((s, side) => {
    const w = (n: Record<string, number>) => k.skel.skin(Object.fromEntries(Object.entries(n).filter(([, v]) => v > 0).map(([b, v]) => [side + b, v])));
    [0, 1, 2, 3].forEach((i) => {
      const u = (i - 1.5) / 1.5, x = x0 + u * o.w * 0.78, l = o.len * [0.94, 1.06, 1, 0.82][i], R = o.r * [1, 1.04, 1, 0.9][i], z = z0 - 0.012 * Math.abs(u) * (o.w / 0.02), way = u * 0.13, tip = i === 0 && index ? index : end;
      const pt = (f: number, y: number) => new Vector3(s * (x + way * l * Math.max(0, f)), y, z + l * f), line = [pt(-0.32, R * 1.5), pt(-0.08, R * 1.5), pt(0.16, R * 1.42), pt(0.34, R * 1.3), pt(0.48, R * 1.3), pt(0.62, R * 1.12), pt(0.78, R * 1.06), pt(0.92, R * 0.98), pt(1, R * 0.92)];
      // thick at its joints and thinner between them, and out to a round pad
      const thick = [0.95, 1.06, 0.92, 0.94, 1.08, 0.9, 0.96, 0.86, 0.5], skins = line.map((_, j) => { const f = [-0.32, -0.08, 0.16, 0.34, 0.48, 0.62, 0.78, 0.92, 1][j], a = smoothstep(-0.2, 0.12, f), b = smoothstep(0.36, 0.6, f); return w({ [root]: 1 - a, [base]: a * (1 - b), [tip]: a * b }); });
      k.coat('finger', (sink) => sweep(sink, line, (f) => { const v = f * 8, a = Math.min(7, Math.floor(v)), q = lerp(thick[a], thick[a + 1], v - a) * R; return [q * 0.94, q]; }, (_p, f) => skins[Math.round(f * 8)], { cols: k.n(9), caps: true }));
      k.bead('claw', pt(0.93, R * 1.62), [R * 0.62, R * 0.26, R * 0.85 * (o.nail ?? 1)], w({ [tip]: 1 }), { rows: 5, cols: 8, turn: [16, 0, 0] });
    });
    // the thumb, or the great toe: set against the others
    const [a, b] = big.map((p) => new Vector3(p[0] * s, p[1], p[2])), d = b.clone().sub(a).normalize(), R = o.r * o.bigR, e = b.clone().addScaledVector(d, o.thumb).setY(R * 0.95), line = [a.clone().addScaledVector(d, o.thumb * 0.25), a.clone().lerp(b, 0.62), b.clone(), b.clone().lerp(e, 0.4), b.clone().lerp(e, 0.78), e], th = [0.98, 0.95, 1.08, 0.94, 0.94, 0.5];
    line.forEach((p) => (p.y = Math.max(p.y, R)));
    k.coat('finger', (sink) => sweep(sink, line, (f) => { const v = f * 5, i = Math.min(4, Math.floor(v)), q = lerp(th[i], th[i + 1], v - i) * R; return [q * 0.94, q]; }, (_p, f) => { const v = smoothstep(0.2, 0.55, f); return w({ [o.big[0]]: 1 - v, [o.big[1]]: v }); }, { cols: k.n(9), caps: true }));
    k.bead('claw', line[4].clone().lerp(e, 0.5).add(new Vector3(0, R * 0.66, 0)), [R * 0.62, R * 0.26, R * 0.8], w({ [o.big[1]]: 1 }), { rows: 5, cols: 8, turn: [16, (Math.atan2(d.x, d.z) / DEG), 0] });
  });
}
/** The sole from the heel to the ball, with the root of the great toe on its inner side. */
export function foot(k: Kit, o: { w: number; r: number; len: number; ankle: number; heel: number }): void {
  const f = k.flesh, [hx, hy, hz] = k.j('LeftFoot'), [x, , z] = k.j('LeftToe'), t = o.r * 1.45, [ax, ay, az] = k.j('LeftBigToe'), [bx, by, bz] = k.j('LeftBigToe2');
  f.tube({ part: 'sole', bones: ['LeftFoot'], side: [1, 0, 0], k: 0.014, e: 2.4, cap: 0.8, keys: [
    { p: [hx, o.heel + 0.002, hz - o.heel * 0.35], r: [o.heel * 0.92, o.heel] },
    { p: [lerp(hx, x, 0.45), lerp(o.heel * 1.15, t, 0.5) + 0.001, lerp(hz, z, 0.45)], r: [lerp(o.heel * 0.9, o.w, 0.5), lerp(o.heel * 1.15, t, 0.5)] },
    { p: [x, t + 0.001, z], r: [o.w, t * 1.02] },
    { p: [x, t * 0.94, z + o.len * 0.1], r: [o.w * 0.92, t * 0.86] },
  ] });
  f.tube({ part: 'sole', bones: ['LeftFoot'], side: [1, 0, 0], k: 0.016, keys: [{ p: [hx, hy + o.ankle * 1.4, hz], r: o.ankle }, { p: [lerp(hx, x, 0.3), hy * 0.7 + o.ankle * 0.8, lerp(hz, z, 0.32)], r: [o.ankle * 0.95, o.ankle * 0.8] }] });
  f.tube({ part: 'sole', bones: ['LeftBigToe'], side: [1, 0, 0], k: 0.01, keys: [{ p: [ax + o.w * 0.3, Math.max(ay, o.r * 1.3), az - o.len * 0.05], r: o.r * 1.4 }, { p: [lerp(ax, bx, 0.6), Math.max(o.r * 1.2, by), lerp(az, bz, 0.6)], r: o.r * 1.2 }] });
}
/** Half widths of a limb from where it hangs to its end: [to the side, ahead, behind]. */
export type Girth = [number, number, number];
/** An arm from the shoulder blade to the wrist: blade, shoulder, the middle of the upper arm, elbow, the thick of the forearm, wrist. */
export function arm(k: Kit, r: Girth[], blade: [number, number] = [0.05, -0.03]): void {
  const [sh, el, wr] = ['UpperArm', 'Forearm', 'Hand'].map((n) => k.j('Left' + n)), on = (a: V3, b: V3, t: number, z = 0, x = 0): V3 => [lerp(a[0], b[0], t) + x, lerp(a[1], b[1], t), lerp(a[2], b[2], t) + z];
  k.flesh.tube({ part: 'arm', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftTwist', 'LeftHand'], side: [1, 0, 0], k: 0.02, keys: [
    { p: [sh[0] * 0.72, sh[1] + blade[0], sh[2] + blade[1]], r: r[0] }, { p: [sh[0], sh[1], sh[2] + blade[1] * 0.35], r: r[1] }, { p: on(sh, el, 0.5), r: r[2] }, { p: on(sh, el, 1, 0.003), r: r[3] }, { p: on(el, wr, 0.34, 0.002), r: r[4] }, { p: on(el, wr, 0.94), r: r[5] },
  ] });
}
/** A leg from the hip to the ankle: hip, the middle of the thigh, knee, calf, ankle. */
export function leg(k: Kit, r: Girth[], hip: [number, number] = [0.02, 0]): void {
  const [hp, kn, an] = ['Thigh', 'Shin', 'Foot'].map((n) => k.j('Left' + n));
  k.flesh.tube({ part: 'leg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot'], side: [1, 0, 0], k: 0.02, keys: [
    { p: [hp[0] * 0.82, hp[1] + hip[0], hp[2] + hip[1]], r: r[0] }, { p: [lerp(hp[0], kn[0], 0.5), lerp(hp[1], kn[1], 0.5), lerp(hp[2], kn[2], 0.5) - 0.008], r: r[1] }, { p: [kn[0], kn[1], kn[2] - 0.008], r: r[2] }, { p: [lerp(kn[0], an[0], 0.36), lerp(kn[1], an[1], 0.36), lerp(kn[2], an[2], 0.36) - 0.004], r: r[3] }, { p: [an[0], an[1] + r[4][0] * 1.7, an[2] + 0.002], r: r[4] },
  ] });
}

/** Where things are on a body, for the paint, which is told its traits only: the head's own places by `h`, any joint by `j`. */
export function places(make: (t: Traits) => Skel, face: (t: Traits) => Face): (t: Traits) => { hs: number; face: Face; h: Local; j: (n: string) => V3 } {
  const made = new WeakMap<Traits, { hs: number; face: Face; h: Local; j: (n: string) => V3 }>();
  return (t) => {
    let m = made.get(t);
    if (!m) { const s = make(t), o = face(t), c = s.j('Head'); made.set(t, (m = { hs: o.hs, face: o, h: (x, y, z) => [c[0] + x * o.hs, c[1] + y * o.hs, c[2] + z * o.hs], j: (n) => s.j(n) })); }
    return m;
  };
}

// ---- how they move ----------------------------------------------------------------------------------------------------------------------------------
/** What a clip has to know of the body it is for: points of the trunk's skin, how its hands are made, and places of its face as it stands. */
interface Memo { skin: { at: Vector3; bones: [number, number][] }[]; knuckles: boolean; finger: number; ext: number; bend: number; slope: number; arm: number; mouth: Vector3; eyes: Vector3; crown: Vector3; chin: Vector3; breast: Vector3 }
const memos = new WeakMap<Skel, Memo>();
export function remember(k: Kit, o: { knuckles: boolean; finger: number; face: Face }): void {
  const m = k.skinMesh!, s = k.skel, trunk = new Set(['Body', 'Loin', 'Hips', 'Chest', ...s.roles.neck, 'Head', 'Jaw'].map((n) => s.index[n])), own: number[] = [], h = k.local('Head', o.face.hs), v = (p: V3) => new Vector3(...p), mo = mouthOf(o.face);
  for (let i = 0; i < m.form.length; i++) if (trunk.has(m.si[i * 4])) own.push(i);
  const step = Math.max(1, Math.floor(own.length / 260)), j = (n: string) => v(s.j(n)), fore = j('LeftHand').sub(j('LeftForearm')), palm = j('LeftPaw').sub(j('LeftHand')), a = Math.atan2(-palm.y, palm.z) / DEG, [, cy, cz] = s.j('Chest');
  memos.set(s, {
    knuckles: o.knuckles, finger: o.finger, ext: a, bend: Math.atan2(-fore.y, fore.z) / DEG - a, slope: Math.atan2(cy - s.j('Hips')[1], cz - s.j('Hips')[2]) / DEG, arm: j('LeftUpperArm').distanceTo(j('LeftForearm')) + fore.length() + palm.length(),
    mouth: v(h(0, mo.corner[1], mo.tip[2] + 0.004)), eyes: v(h(0, o.face.eye[1], o.face.eye[2] + 0.02)), crown: v(h(0, 0.125 * o.face.high, 0.03)), chin: v(h(0, -0.035 * o.face.mh, mo.tip[2] - 0.03)), breast: k.flesh.hit([0, cy - 0.03, cz + 0.05], [0, -1, 0.15], 2, true) ?? new Vector3(0, cy - 0.1, cz),
    skin: own.filter((_, i) => i % step === 0).map((q) => ({ at: new Vector3(m.pos[q * 3], m.pos[q * 3 + 1], m.pos[q * 3 + 2]), bones: [0, 1, 2, 3].filter((e) => m.sw[q * 4 + e] > 0).map((e) => [m.si[q * 4 + e], m.sw[q * 4 + e]] as [number, number]) })),
  });
}
const memo = (p: APose): Memo => memos.get(p.skel)!;
const AX = new Vector3(1, 0, 0), AY = new Vector3(0, 1, 0), AZ = new Vector3(0, 0, 1);
type Side = 'L' | 'R';
const NAME = { L: 'Left', R: 'Right' } as const, SIGN = { L: 1, R: -1 } as const;
/** How a hand is held: the forearm rolled (0 palm down as it walks, 90 the palms to each other, 180 turned up), its fingers bent at the knuckles and at their middle joints, the forefinger by itself, the thumb across. Degrees; a straight hand is 0. */
export interface Grasp { roll?: number; base?: number; curl?: number; index?: number; thumb?: number }
/** The hands a clip has posed itself: what is left is held by `finish`. */
const held = new WeakMap<APose, Set<Side>>();
export function grasp(p: APose, s: Side, o: Grasp): void {
  const n = NAME[s], c = o.curl ?? 30, t = o.thumb ?? 20;
  held.set(p, (held.get(p) ?? new Set()).add(s));
  if (o.roll) { const w = p.skel.at[p.skel.index[n + 'Hand']].clone().sub(p.skel.at[p.skel.index[n + 'Forearm']]).normalize(); p.turns.set(n + 'Twist', new Quaternion().setFromAxisAngle(w, -o.roll * DEG * SIGN[s])); }
  p.turn(n + 'Fingers', c).turn(n + 'Index', o.index ?? c).turn(n + 'Thumb', t * 0.5, -t * 0.9 * -SIGN[s], 0).turn(n + 'Thumb2', t * 0.5, t * 0.8 * SIGN[s], 0);
}
/** The bones of a pose as the solver will have them, all but the limbs, which it brings to where their hands and feet are asked. */
export class Frame {
  private q: Quaternion[] = [];
  private o: Vector3[] = [];
  constructor(public p: APose, public a: ClipContext) {
    const s = p.skel, t = new Quaternion();
    s.names.forEach((n, i) => {
      const own = p.turns.get(n)?.clone() ?? new Quaternion(), up = s.parent[i];
      if (up < 0) own.premultiply(t.setFromAxisAngle(AZ, p.roll * DEG)).premultiply(t.setFromAxisAngle(AX, -p.up * DEG)).premultiply(t.setFromAxisAngle(AY, p.left * DEG));
      this.q[i] = up < 0 ? own : this.q[up].clone().multiply(own);
      this.o[i] = up < 0 ? s.at[i].clone().add(new Vector3(p.x, p.y, p.z).multiplyScalar(a.L)) : s.at[i].clone().sub(s.at[up]).applyQuaternion(this.q[up]).add(this.o[up]);
    });
  }
  /** Where a place of the standing animal is that moves with a bone (its joint, if no place is given). */
  at(bone: string, place?: V3 | Vector3): Vector3 {
    const i = this.p.skel.index[bone];
    if (!place) return this.o[i].clone();
    return (Array.isArray(place) ? new Vector3(...place) : place.clone()).sub(this.p.skel.at[i]).applyQuaternion(this.q[i]).add(this.o[i]);
  }
  /** A way given in a bone's own space. */
  way(bone: string, d: V3): Vector3 { return new Vector3(...d).applyQuaternion(this.q[this.p.skel.index[bone]]); }
  turned(bone: string): Quaternion { return this.q[this.p.skel.index[bone]].clone(); }
  lowest(): number {
    let low = Infinity;
    for (const b of memo(this.p).skin) low = Math.min(low, b.bones.reduce((y, [i, w]) => y + w * this.at(this.p.skel.names[i], b.at).y, 0));
    return isFinite(low) ? low : 0;
  }
  /** A place before the face (reference units of the head's own size: to its left, up, ahead of the mouth, the eyes, the crown). */
  face(of: 'mouth' | 'eyes' | 'crown' | 'chin', x = 0, y = 0, z = 0): Vector3 { const m = memo(this.p)[of]; return this.at(of === 'chin' ? 'Jaw' : 'Head', [m.x + x, m.y + y, m.z + z]); }
  breast(x = 0, y = 0, z = 0): Vector3 { const m = memo(this.p).breast; return this.at('Chest', [m.x + x, m.y - z, m.z + y]); }
  /** The knuckles of a hand brought to a place, `k` of the way from where it stands on the ground. */
  hand(s: Side, to: Vector3, o: Grasp & { splay?: number; k?: number; flex?: number } = {}): this {
    const id = 'F' + s, m = memo(this.p), r = this.p.skel.at[this.p.skel.index[NAME[s] + 'Paw']], { L } = this.a, k = o.k ?? 1, f = smoothstep(0, 0.35, k), e = smoothstep(0, 1, k), P = this.p.legs[id];
    const x = lerp(r.x + P.out * SIGN[s] * L, to.x, e), y = lerp(r.y + P.up * L, to.y, e) + 0.05 * L * Math.sin(Math.PI * e), z = lerp(r.z + P.ahead * L, to.z, e);
    this.p.leg(id, { out: ((x - r.x) * SIGN[s]) / L, up: (y - r.y) / L, ahead: (z - r.z) / L, flat: 1 - f, free: 0, splay: lerp(P.splay, o.splay ?? 14, e), flex: (o.flex ?? -m.bend * Math.min(1, Math.abs(o.roll ?? 0) / 60)) * e, curl: (m.ext + (o.base ?? 15)) * f });
    if (k > 0.02) grasp(this.p, s, { roll: (o.roll ?? 0) * e, base: o.base, curl: lerp(m.knuckles ? 88 : 0, o.curl ?? 30, f), index: lerp(m.knuckles ? 88 : 0, o.index ?? o.curl ?? 30, f), thumb: (o.thumb ?? 20) * f });
    return this;
  }
  /** The ball of a foot brought to a place in the air: its sole pitched by `tip` (under 0 its toes up), `grip` its toes closed on something. */
  foot(s: Side, to: Vector3, o: { flat?: number; tip?: number; splay?: number; toe?: number; grip?: number } = {}): this {
    const r = this.p.skel.at[this.p.skel.index[NAME[s] + 'Toe']], { L } = this.a, g = o.grip ?? 0;
    this.p.leg('H' + s, { out: ((to.x - r.x) * SIGN[s]) / L, up: (to.y - r.y) / L, ahead: (to.z - r.z) / L, flat: o.flat ?? 1, tip: o.tip ?? 0, splay: o.splay ?? 10, toe: o.toe ?? 0 });
    this.p.turn(NAME[s] + 'Toes', 44 * g).turn(NAME[s] + 'BigToe2', 30 * g, 20 * g * SIGN[s]);
    return this;
  }
  /** An arm stretched out a way (to its own side, up, ahead), `far` of its length. */
  raise(s: Side, d: V3, far = 0.92, o: Parameters<Frame['hand']>[2] = {}): this {
    return this.hand(s, this.at(NAME[s] + 'UpperArm').add(new Vector3(d[0] * SIGN[s], d[1], d[2]).normalize().multiplyScalar(memo(this.p).arm * far)), { roll: 60, base: 6, curl: 24, ...o });
  }
  /** Where a knee is, about: the leg folded between its hip and a foot that is where the pose has it. */
  knee(s: Side): Vector3 {
    const { p, a } = this, n = NAME[s], g = p.legs['H' + s], J = (b: string) => p.skel.at[p.skel.index[n + b]], hip = this.at(n + 'Thigh'), t = J('Toe'), F = J('Foot').distanceTo(t), ankle = new Vector3(t.x + g.out * SIGN[s] * a.L, t.y + g.up * a.L + 0.01, t.z + g.ahead * a.L - F), l1 = J('Thigh').distanceTo(J('Shin')), l2 = J('Shin').distanceTo(J('Foot')), d = ankle.sub(hip), l = Math.min(d.length(), (l1 + l2) * 0.999), u = d.clone().normalize(), x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), v = new Vector3(0, 1, 0.6).applyAxisAngle(u, -g.splay * SIGN[s] * DEG);
    v.addScaledVector(u, -v.dot(u)).normalize();
    return hip.addScaledVector(u, x).addScaledVector(v, h);
  }
}
/** The arms free of the ground and set by their joints, `k` of the way: [shoulder, elbow, wrist, knuckles], degrees; a hand in line with its arm is 0. */
export function arms(p: APose, k: number, l: number[], r: number[] = l, out = 6, outR = out, g: Grasp = {}, gr: Grasp = g): void {
  const m = memo(p), set = (s: Side, j: number[], o: number, h: Grasp) => { p.leg('F' + s, { free: k, joints: [j[0], j[1], (j[2] ?? 0), -(m.ext + (j[3] ?? 20))], splay: o }); if (k > 0.02) grasp(p, s, { ...h, roll: (h.roll ?? 0) * k, curl: lerp(m.knuckles ? 88 : 0, h.curl ?? 35, k) }); };
  set('L', l, out, g);
  set('R', r, outR, gr);
}
/** The trunk let down (or lifted) until its lowest place is on the ground, `k` of the way, and never further. */
function settle(p: APose, a: ClipContext, k = 1, sink = 0.02): void {
  const y = -new Frame(p, a).lowest() / a.L - sink;
  p.y += Math.max(k * y, y);
}
/** Its face: brows up (under 0 down and together), the upper lip drawn up from the teeth and the lower one down (degrees), and both pushed out, 0 to 1. */
export function face(p: APose, o: { brow?: number; frown?: number; up?: number; low?: number; pout?: number }): void {
  if (o.brow) p.both('Brow', -o.brow);
  if (o.frown) { const f = o.frown * (memo(p).knuckles ? 0.45 : 1); p.both('Brow', f * 0.8, -f * 0.4, -f); }
  if (o.up) p.turn('LipUp', -o.up);
  if (o.low) p.turn('LipLow', o.low);
  if (o.pout) for (const b of ['LipUp', 'LipLow']) p.scales.set(b, [1 - 0.22 * o.pout, 1, 1 + 0.32 * o.pout]);
}
const eyes = (p: APose, t: number, ...at: number[]): APose => p.blink(blinks(t, ...at));

/** What every clip of a primate ends with: soles on the ground, a hand on its knuckles or its palm, fingers that hang loose in the air, lips that meet, and no limb asked further than it is long. */
function finish(p: APose, a: ClipContext, clamp = true): void {
  const m = memo(p), own = held.get(p), { L } = a;
  for (const l of p.skel.legs) {
    const g = p.legs[l.id], s = l.id[1] as Side, n = NAME[s];
    if (l.kind === 'hind') {
      g.lay = Math.max(g.lay, (1 - smoothstep(4, 30, g.tip)) * smoothstep(-50, -20, g.tip) * lerp(smoothstep(-0.1, 0.2, g.ahead), 1, g.flat));
      const air = 1 - g.flat * (1 - g.free);
      if (air > 0.01) p.turn(n + 'Toes', 28 * air).turn(n + 'BigToe2', 16 * air, 10 * air * SIGN[s]);
      else if (g.tip > 1) p.turn(n + 'Toes', -g.tip * 0.75);
      continue;
    }
    const on = g.flat * (1 - g.free) * (1 - g.lay);
    if (m.knuckles && on > 0.001) (g.up += (on * (m.finger * 0.46 - 0.004)) / L), (g.tip = g.tip * (1 - 0.75 * on) + 90 * on), (g.flex -= m.bend * on);
    if (own?.has(s)) continue;
    const c = m.knuckles ? 88 * on + 56 * (1 - on) : 38 * (1 - on) - 0.5 * g.tip * on;
    // (near the ground it only begins to hang: a hand does not snap off it as a paw does)
    g.curl += (m.ext + (m.knuckles ? 34 : 6)) * (1 - on) * (g.free || m.knuckles ? 1 : lerp(0.4, 1, smoothstep(0.2, 0.7, g.up)));
    if (g.free) g.joints = [g.joints[0] ?? 0, g.joints[1] ?? 0, g.joints[2] ?? 0, -(m.ext + 18)];
    p.turn(n + 'Fingers', c).turn(n + 'Index', c).turn(n + 'Thumb', 0, 14 * SIGN[s] * (1 - on * (m.knuckles ? 0 : 1)));
  }
  p.turn('LipUp', 1.6).turn('LipLow', -1.6);
  if (!clamp || p.muzzle || p.lie > 0) return;
  const f = new Frame(p, a), s = p.skel;
  for (const l of s.legs) {
    const g = p.legs[l.id];
    if (g.free >= 1) continue;
    const js = [...l.bones, l.toe].map((n) => new Vector3(...s.j(n))), long = (l.kind === 'hind' ? 0.95 : 0.97) * js.slice(1).reduce((d, j, i) => d + j.distanceTo(js[i]), 0), hang = f.at(l.bones[0]), r = js[js.length - 1], to = new Vector3(r.x + g.out * l.side * L, r.y + g.up * L, r.z + g.ahead * L).sub(hang), far = to.length();
    if (far > long) (to.multiplyScalar(long / far).add(hang)), (g.out = ((to.x - r.x) * l.side) / L), (g.up = (to.y - r.y) / L), (g.ahead = (to.z - r.z) / L), (g.flat *= 1 - smoothstep(1, 1.2, far / long));
  }
}
const own = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn: (p, t, u, a) => { fn(p, t, u, a); finish(p, a); }, ...more });

/** Down on its rump with its knees up before it and its feet where they stood, `k` of the way; `up` is how upright the back is, in the world. */
export function seated(p: APose, a: ClipContext, k: number, o: { up?: number; wide?: number; near?: number } = {}): void {
  const m = memo(p), up = (o.up ?? 74) - m.slope, s = p.skel, J = (n: string) => s.at[s.index[n]], long = J('LeftThigh').distanceTo(J('LeftShin')) + J('LeftShin').distanceTo(J('LeftFoot')), foot = J('LeftFoot').distanceTo(J('LeftToe'));
  p.up += up * k;
  p.spine({ arch: 16 * k });
  p.hips(16 * k);
  p.neck({ up: -0.42 * up * k });
  p.leg('H', { lay: k, out: 0.1 * k, splay: (o.wide ?? 24) * k, toe: 14 * k });
  const hip = new Frame(p, a).at('LeftThigh'), toe = J('LeftToe');
  p.z += ((toe.z - foot - (o.near ?? 0.42) * long - hip.z) / a.L) * k;
  settle(p, a, k);
}
/** Its hands on its knees as it sits, `k` of the way from the ground; `drop` of them hang down before the shins. */
function kneed(p: APose, a: ClipContext, k = 1, kr = k, drop = 0): void {
  const f = new Frame(p, a), F = memo(p).finger;
  for (const [s, v] of [['L', k], ['R', kr]] as const) if (v > 0) {
    // (an arm too long to lie on the knee without its elbow sticking out behind hangs down over it)
    const n = f.knee(s), sh = f.at(NAME[s] + 'UpperArm'), at = (d: number) => n.clone().add(new Vector3(-SIGN[s] * 0.1 * F, F * (0.3 - 1.5 * d), F * (0.55 + 0.9 * d)));
    let d = drop;
    while (d < 1.6 && at(d).distanceTo(sh) < 0.8 * memo(p).arm) d += 0.1;
    const to = at(d);
    to.y = Math.max(to.y, F * 0.5);
    f.hand(s, to, { k: v, base: 12 + 20 * Math.min(1, d), curl: 26, splay: 10 });
  }
}
/** Sitting and at peace: the back rounds and stretches with its breath and the head goes slowly from side to side, `much` of it. */
function lounge(p: APose, u: number, a: ClipContext, much = 1, o: Parameters<typeof seated>[3] = {}): void {
  carried(p, a);
  p.spine({ left: 3.5 * wave(u) * much, arch: 1.6 * wave(u * 2) }).roll += 1.6 * wave(u) * much;
  p.neck({ left: 12 * wave(u + 0.05) * much });
  seated(p, a, 1, o);
  p.level(0.9).head({ left: 10 * wave(u) * much, tilt: 6 * wave(u + 0.3) * much });
}
/** Up on its hind legs, `k` of the way: the hips over the feet, the back a little round, the knees never quite straight. `bend` lets it down in them (leg lengths). */
export function upright(p: APose, a: ClipContext, k: number, o: { bend?: number; ahead?: number; lean?: number; arms?: boolean } = {}): void {
  const s = p.skel, m = memo(p), J = (n: string) => s.at[s.index[n]], hip = J('LeftThigh'), an = J('LeftFoot'), bt = J('LeftToe'), long = hip.distanceTo(J('LeftShin')) + J('LeftShin').distanceTo(an), up = 80 - m.slope + (o.lean ?? 0);
  p.up += up * k;
  p.spine({ arch: 14 * k });
  p.hips(10 * k);
  p.neck({ up: -0.45 * up * k });
  p.tail({ up: 46 * k, curl: 20 * k });
  const now = new Frame(p, a).at('LeftThigh'), y = lerp(hip.y, an.y + 0.955 * long, k) - (o.bend ?? 0) * a.L * k, z = lerp(hip.z, lerp(an.z, bt.z, 0.42), k) + (o.ahead ?? 0) * a.L * k;
  p.y += (y - now.y) / a.L;
  p.z += (z - now.z) / a.L;
  p.shift('H', { out: 0.06 * k, toe: 12 * k });
  if (o.arms !== false) hang(p, a, smoothstep(0.12, 0.55, k));
}
/** The arms hanging as the trunk stands, whichever way it leans: `l` and `r` add to them. */
function hang(p: APose, a: ClipContext, k: number, l: number[] = [0, 0, 0, 0], r: number[] = l, out = 8, outR = out, g: Grasp = {}, gr: Grasp = g): void {
  const f = new Frame(p, a).way('Chest', [0, -1, 0]), down = -Math.atan2(f.z, -f.y) / DEG, base = [down + 8, 26, 6, 22], add = (x: number[]) => base.map((b, i) => b + (x[i] ?? 0));
  arms(p, k, add(l), add(r), out, outR, g, gr);
}
/** Something said out loud: the lips pushed out for an "ooh", drawn back for an "aah"; `k` how loud. */
function hoot(p: APose, ooh: number, aah: number): void {
  p.jaw(7 * ooh + 30 * aah);
  face(p, { pout: ooh, up: 5 * aah, low: 6 * aah, brow: 5 * ooh + 7 * aah });
}

export const PRIMATE_GAITS: Record<string, Partial<Gait>> = {
  walk: { time: 1.2, stride: 1.45, down: 0.64, lift: [0.15, 0.13], flex: [40, 8], curl: 30, tip: 26, sway: 0.045, roll: 3, bend: 7, bob: { much: 0.018, times: 2, at: 0.12 }, nod: { much: 3, times: 2, at: 0.05 } },
  trot: { time: 0.78, stride: 2, down: 0.44, flex: [50, 14], curl: 40, tip: 28 },
  canter: { stride: 2.6, time: 0.56, flex: [55, 20], curl: 40, tip: 30 },
  gallop: { stride: 3.6, time: 0.52, down: 0.24, beats: { HL: 0, HR: 0.06, FR: 0.46, FL: 0.53 }, flex: [50, 26], curl: 45, tip: 30, arch: { much: 24, at: 0.93 }, bob: { much: 0.1, times: 1, at: 0.88 }, pitch: { much: 10, at: 0.14 } },
  upright: { time: 1.05, stride: 1, down: 0.62, lift: 0.15, tip: 22, flex: [0, 6], curl: 20, sway: 0.07, roll: 4.5, bend: 3, bob: { much: 0.025, times: 2, at: 0.3 }, beats: { HL: 0, HR: 0.5, FL: 0.5, FR: 0 } },
};

/** A place on a way through places: each part of it by itself, eased from one to the next. */
export const track = (t: number, k: [number, Vector3][]): Vector3 => new Vector3(keys(t, k.map(([v, p]) => [v, p.x])), keys(t, k.map(([v, p]) => [v, p.y])), keys(t, k.map(([v, p]) => [v, p.z])));
/** A place on the ground beside its foot where a hand gets at what lies there. */
const ground = (p: APose, s: Side, a: ClipContext, out = 0.2, ahead = 0.16): Vector3 => { const r = p.skel.at[p.skel.index[NAME[s] + 'Toe']]; return new Vector3(r.x + SIGN[s] * out * a.L, memo(p).finger * 0.35, r.z + ahead * a.L); };
/** On its belly, `k` of the way: the knees drawn up beside it, the hands before the breast. */
function prone(p: APose, a: ClipContext, k: number): void {
  const m = memo(p), d = smoothstep(0, 1, k), r = p.skel.at[p.skel.index.LeftPaw];
  p.up += Math.max(0, 22 - m.slope) * 0.6 * d;
  p.leg('H', { lay: d, ahead: 0.46 * d, out: 0.1 * d, splay: 84 * d, toe: 30 * d });
  // (the elbows well out: the longer the arms, the deeper they would be in the ground)
  p.leg('F', { lay: d, ahead: 0.46 * d, out: (-0.7 * r.x * d) / a.L, splay: 74 * d });
  p.neck({ up: -8 * d });
  settle(p, a, d);
}
/** From its belly over on its right side with its knees drawn up, `k` of the way, an arm under its head. */
function curled(p: APose, a: ClipContext, k: number): void {
  p.y = 0;
  p.roll += 82 * k;
  p.spine({ arch: 26 * k, left: -8 * k });
  p.hips(14 * k);
  p.neck({ up: -20 * k, left: -(memo(p).knuckles ? 20 : 8) * k }).head({ up: -10 * k, tilt: -6 * k });
  // (it lies on its arm and on its thigh, which are thicker than the trunk there)
  settle(p, a, 1, 0.02 - 0.12 * k - 0.55 * k * (1 - k));
  const f = smoothstep(0.05, 0.9, k), w = new Frame(p, a), F = memo(p).finger, c = w.face('mouth', -F * 0.5, -F * 0.2, -F * 0.3), b = w.breast(0, 0, F * 1.6);
  const sh = w.at('LeftUpperArm');
  w.hand('R', c.setY(Math.max(F * 0.3, c.y)), { k, roll: 130, base: 6, curl: 22, splay: 0 }).hand('L', b.setY(F * 0.45).sub(sh).clampLength(0, 0.74 * memo(p).arm).add(sh), { k, roll: 0, base: 10, curl: 30, splay: 30 });
  p.leg('HR', { free: f, joints: [74, -50, 20, 0], splay: lerp(84, 4, f) }).leg('HL', { free: f, joints: [58, -44, 20, 0], splay: lerp(84, -12, f) });
  p.tail({ sweep: 50 * k, curl: -20 * k });
}
/** Sitting at its food: a hand takes it from the ground while the other one is at the mouth, `t` of four seconds, `k` of the way from standing. */
function dine(p: APose, a: ClipContext, t: number, k: number): void {
  const m = (v: number): number => keys(((v % 4) + 4) % 4, [[0, 0], [0.45, 0], [1.15, 1], [1.75, 1], [2.5, 0], [4, 0]]), l = m(t), r = m(t + 2), low = 1 - Math.max(l, r), side = r - l;
  carried(p, a);
  p.spine({ arch: 8 * low * k, left: 5 * side * k });
  p.neck({ up: -8 * low * k, left: -5 * side * k });
  seated(p, a, k, { up: 74 - 10 * low });
  p.level(lerp(0.9, 0.7, low) * k).head({ up: (-20 * low + 2) * k, left: -6 * side * low * k });
  const f = new Frame(p, a), F = memo(p).finger;
  for (const [s, v] of [['L', l], ['R', r]] as const) f.hand(s, track(v, [[0, ground(p, s, a)], [0.5, f.face('chin', SIGN[s] * 0.09, -0.14, 0.14)], [1, f.face('mouth', SIGN[s] * 0.012, -F * 0.28, F * 0.25)]]), { k, roll: 20 + 110 * v, base: 26, curl: 60 - 14 * v, index: 44, thumb: 46, splay: 22 });
  p.jaw((3 + 5 * Math.max(0, wave(t * 2.5))) * k + 10 * k * Math.max(hold(t, 0.9, 1.1, 1.2, 1.35), hold((t + 2) % 4, 0.9, 1.1, 1.2, 1.35)));
  face(p, { pout: 0.35 * k * (0.5 + 0.5 * wave(t * 1.25)) });
  p.look(0, -8 * low * k);
}

/** What monkeys and apes do alike: the plan's clips on their own hands and feet, and what they are loved for. */
export const PRIMATE_CLIPS: Record<string, AnimalClip> = {
  ...Object.fromEntries(Object.entries(QUADRUPED).map(([n, c]) => [n, { ...c, fn: (p, t, u, a) => { c.fn(p, t, u, a); if (p.lie) p.sink -= 0.1 * p.lie; finish(p, a, !/^(Swim|Die|Dead)$/.test(n)); } } as AnimalClip])),
  SitDown: own('Sit down', 'rest', 1.2, false, (p, t, _u, a) => {
    carried(p, a);
    const k = keys(t, [[0, 0], [0.85, 1.03], [1.2, 1]]);
    seated(p, a, Math.max(0, k));
    p.level(0.9);
    kneed(p, a, ramp(t, 0.45, 1.05), ramp(t, 0.55, 1.15));
  }, { into: 'Sit' }),
  Sit: own('Sit, hands on its knees', 'rest', 6, true, (p, t, u, a) => {
    lounge(p, u, a);
    kneed(p, a);
    p.ears({ turn: 10 * hold(t, 2, 2.2, 2.8, 3.1) }, 'L');
    p.look(8 * hold(t, 1.1, 1.25, 2.2, 2.4) - 9 * hold(t, 3.6, 3.75, 4.7, 4.9));
    face(p, { brow: 5 * hold(t, 3.6, 3.75, 4.5, 4.9) });
    eyes(p, t, 0.8, 2.5, 5.1);
  }),
  StandUp: own('Get up from sitting', 'rest', 1, false, (p, t, _u, a) => {
    carried(p, a);
    seated(p, a, Math.max(0, keys(t, [[0, 1], [0.15, 1.02], [0.8, -0.02], [1, 0]])));
    p.level(0.9);
    kneed(p, a, 1 - ramp(t, 0.05, 0.6), 1 - ramp(t, 0, 0.5));
  }, { into: 'Idle' }),
  LieDown: own('Lie down', 'rest', 1.8, false, (p, t, _u, a) => {
    carried(p, a);
    prone(p, a, ramp(t, 0.15, 1.6));
    p.y -= 0.12 * hold(t, 0, 0.5, 0.6, 1.2);
    p.level(0.6);
  }, { into: 'Lie' }),
  Lie: own('Lie on its belly', 'rest', 6, true, (p, t, u, a) => {
    carried(p, a);
    prone(p, a, 1);
    p.breathe(u * 2, 1.1);
    p.neck({ left: 12 * wave(u), up: 3 * wave(u + 0.3) }).level(0.7).head({ left: 9 * wave(u), tilt: 5 * wave(u + 0.2) });
    p.tail({ sweep: 24, wave: 4, at: u });
    p.look(9 * hold(t, 0.9, 1.05, 2, 2.2) - 9 * hold(t, 3.8, 3.95, 4.8, 5));
    eyes(p, t, 0.7, 2.9, 4.9);
  }),
  FallAsleep: own('Roll over and fall asleep', 'rest', 2.8, false, (p, t, _u, a) => {
    carried(p, a);
    prone(p, a, 1);
    const k = ramp(t, 0.5, 2.3);
    p.level(0.7 * (1 - k));
    curled(p, a, k);
    p.blink(keys(t, [[0, 0], [0.6, 0.7], [1, 0.3], [1.9, 1]]));
  }, { into: 'Sleep' }),
  Sleep: own('Asleep on its side', 'rest', 5, true, (p, t, u, a) => {
    carried(p, a);
    prone(p, a, 1);
    curled(p, a, 1);
    p.spine({ arch: 2.4 * wave(u) }).neck({ up: 1.5 * wave(u) });
    p.scales.set('Chest', [1 + 0.012 * wave(u), 1 + 0.012 * wave(u), 1]);
    p.blink(1);
    face(p, { pout: 0.25 + 0.2 * wave(u + 0.25) });
    p.turn('LeftFingers', 14 * hold(t, 2.6, 2.7, 2.75, 3)).turn('LeftIndex', 10 * hold(t, 2.7, 2.8, 2.85, 3.1));
  }),
  GetUp: own('Get up', 'rest', 1.5, false, (p, t, _u, a) => {
    carried(p, a);
    prone(p, a, 1 - ramp(t, 0.1, 1.3));
    p.up += 6 * hold(t, 0.2, 0.6, 0.7, 1.3);
    p.level(0.6);
  }, { into: 'Idle' }),

  EatStart: own('Sit down to eat', 'eat', 1.1, false, (p, t, _u, a) => dine(p, a, 0, ramp(t, 0, 1.1)), { into: 'Eat' }),
  Eat: own('Eat with its hands', 'eat', 4, true, (p, t, u, a) => {
    dine(p, a, t, 1);
    p.head({ tilt: 3 * wave(u) });
    eyes(p, t, 0.5, 2.6);
  }),
  EatEnd: own('Up again from eating', 'eat', 1.1, false, (p, t, _u, a) => dine(p, a, 0, 1 - ramp(t, 0, 1.1)), { into: 'Idle' }),
  Drink: own('Drink out of its hand', 'eat', 3, true, (p, t, _u, a) => {
    const k = keys(t, [[0, 0], [0.45, 0], [1.1, 1], [2, 1], [2.7, 0], [3, 0]]);
    carried(p, a);
    p.spine({ arch: 10 - 12 * k });
    p.neck({ up: -10 + 16 * k });
    seated(p, a, 1, { up: 56 + 12 * k });
    p.level(0.55).head({ up: -26 + 30 * k + 2 * wave(t * 4) * k });
    const f = new Frame(p, a), F = memo(p).finger;
    kneed(p, a, 0, 1);
    f.hand('L', track(k, [[0, ground(p, 'L', a)], [0.55, f.face('chin', 0.05, -0.12, 0.16)], [1, f.face('mouth', 0.012, -0.02 - F * 0.1, 0.012)]]), { roll: 40 + 120 * k, base: 12, curl: 34 - 10 * k, thumb: 26, splay: 26 });
    p.jaw(7 * k);
    face(p, { pout: 0.7 * k });
    p.look(0, -8 * (1 - k));
    p.blink(0.5 * k);
  }),
  Sniff: own('Sniff the ground', 'eat', 3, true, (p, t, u, a) => {
    carried(p, a);
    p.up -= 14;
    p.y -= 0.2;
    p.shift('F', { ahead: 0.12, out: 0.05 });
    p.shift('FL', { ahead: 0.1 });
    p.neck({ up: -34, left: 14 * wave(u) }).head({ left: 8 * wave(u + 0.06), up: -8 + 2.5 * wave(t * 4) });
    p.breathe(t * 2, 0.45);
    p.turn('LipUp', 2.5 * wave(t * 4));
    p.look(0, -6);
    eyes(p, t, 1.8);
  }),

  Yawn: own('Yawn', 'voice', 2.6, false, (p, t, u, a) => {
    QUADRUPED.Yawn.fn(p, t, u, a);
    const k = hold(t, 0.4, 1.1, 1.6, 1.95);
    p.jaw(6 * k);
    face(p, { up: 13 * k, low: 9 * k, brow: 8 * k });
  }),
  Call: own('Whoop', 'voice', 2.4, false, (p, t, _u, a) => {
    // "ooh, ooh, ooh, aah, aah": quicker and louder, and the body goes with each
    carried(p, a);
    const beats = [0.3, 0.7, 1.02, 1.3, 1.55], all = hold(t, 0.05, 0.3, 1.7, 2.3);
    let ooh = 0, aah = 0;
    beats.forEach((b, i) => { const s = hold(t, b - 0.09, b + 0.02, b + 0.1, b + (i > 2 ? 0.24 : 0.28)); if (i < 3) ooh = Math.max(ooh, s * (0.7 + 0.15 * i)); else aah = Math.max(aah, s); });
    const s = Math.max(ooh, aah);
    p.up += 5 * all + 3 * s;
    p.y += -0.05 * all + 0.05 * s;
    p.neck({ up: 9 * all + 5 * s }).level(0.5).head({ up: 9 * all + 7 * s });
    p.spine({ arch: 7 * all - 12 * s });
    p.tail({ up: 12 * all });
    hoot(p, ooh, aah);
    p.blink(0.45 * aah);
  }, { marks: { call: 0.3, scream: 1.3 } }),
  Happy: own('Dance about', 'feel', 1.6, true, (p, _t, u, a) => {
    // from foot to foot with its arms in the air
    carried(p, a);
    const s = wave(u), l = Math.max(0, s), r = Math.max(0, -s);
    p.x += 0.09 * -s;
    p.roll += 5 * s;
    p.spine({ left: 5 * s, twist: 6 * wave(u + 0.1) });
    upright(p, a, 1, { bend: 0.12 - 0.07 * Math.abs(s), arms: false, lean: -4 });
    p.leg('HL', { up: 0.17 * l, flat: 1 - 0.8 * smoothstep(0, 0.3, l) }).leg('HR', { up: 0.17 * r, flat: 1 - 0.8 * smoothstep(0, 0.3, r) });
    p.level(0.8).head({ up: 6, tilt: 9 * wave(u + 0.08) });
    const f = new Frame(p, a), b = 0.84 + 0.08 * wave(u * 2);
    f.raise('L', [0.55 + 0.25 * s, 1, 0.3], b, { roll: 0, splay: 40 }).raise('R', [0.55 - 0.25 * s, 1, 0.3], b, { roll: 0, splay: 40 });
    p.tail({ up: 10, wave: 9, at: u });
    p.jaw(15 + 5 * wave(u * 2));
    face(p, { low: 8, brow: 7 });
    p.blink(0.2);
  }),
  Scared: own('Cower and hold on to itself', 'feel', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    const shake = wave(t * 12.5);
    p.x += 0.005 * shake;
    p.spine({ arch: 26 });
    p.neck({ up: -16 });
    p.tail({ up: -20, curl: -30 });
    seated(p, a, 1, { up: 68, near: 0.34, wide: 6 });
    p.level(0.7).head({ up: -5 + shake, left: 11 * wave(u), tilt: 4 });
    const f = new Frame(p, a), F = memo(p).finger, kl = f.knee('L'), kr = f.knee('R');
    // (its arms crossed over its shins, each hand at the other leg)
    f.hand('L', kr.clone().add(new Vector3(0, -F * 0.5, F * 1.1)), { roll: 60, curl: 40, base: 20, splay: 40 });
    f.hand('R', kl.clone().add(new Vector3(0, -F * 1.3, F * 1.3)), { roll: 60, curl: 40, base: 20, splay: 40 });
    p.jaw(5 + 1.5 * shake);
    face(p, { up: 11, low: 12, brow: 11 });
    p.look(12 * wave(u + 0.1));
    p.ears({ back: 16 });
    p.blink(0.5 * hold(t, 1.2, 1.3, 1.4, 1.6));
    p.breathe(u * 4, 0.8);
  }),
  Threaten: own('Stare, bare its teeth and slap the ground', 'fight', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    const slap = hold(t, 0.9, 1.15, 1.2, 1.34), hit = hold(t, 1.28, 1.36, 1.38, 1.7);
    p.up -= 5 - 4 * slap + 3 * hit;
    p.y -= 0.09 + 0.04 * hit;
    p.z += 0.04 - 0.03 * slap;
    p.shift('F', { out: 0.07 });
    p.leg('FR', { up: 0.62 * slap, ahead: 0.2 * slap + 0.08 * hit, flat: 1 - smoothstep(0, 0.3, slap), flex: 10 * slap });
    p.spine({ arch: 6, twist: 6 * slap });
    p.neck({ up: -12, left: 3 * wave(u) }).level(0.85).head({ up: 2 + wave(t * 10), left: 3 * wave(u) - 5 * slap });
    p.jaw(17 + 8 * hit + 2 * wave(t * 10));
    face(p, { up: 12, low: 9, frown: 9 });
    p.tail({ up: 14, wave: 5, at: u * 2 });
    p.ears({ back: 24 });
    p.breathe(u * 3);
  }, { marks: { slap: 1.34 } }),
  Attack: own('Rear up and strike', 'fight', 1.2, false, (p, t, _u, a) => {
    carried(p, a);
    const r = keys(t, [[0, 0], [0.34, 1], [0.44, 1.02], [0.62, 0.3], [0.75, 0.24], [1.2, 0]]), w = hold(t, 0.05, 0.36, 0.42, 0.56), s = hold(t, 0.44, 0.58, 0.68, 1.05);
    p.spine({ twist: 9 * w - 12 * s });
    upright(p, a, 0.72 * r, { bend: 0.16, arms: false });
    p.z += 0.2 * s;
    p.y -= 0.06 * s;
    p.level(0.9).head({ up: -6 * s });
    // both arms high, and down with all of its weight
    const up = hold(t, 0.04, 0.26, 0.62, 0.98), f = new Frame(p, a), way = (o: number): V3 => { const v = track(t, [[0.05, new Vector3(0.3, -0.4, 1)], [0.36, new Vector3(0.45, 1, 0.1)], [0.44, new Vector3(0.45, 1, 0.1)], [0.58, new Vector3(0.12 + o, -0.5, 1)], [0.98, new Vector3(0.1, -1, 0.5)]]); return [v.x, v.y, v.z]; };
    f.raise('R', way(0), 0.86, { k: up, roll: 20, base: 20, curl: 56, splay: 30 }).raise('L', way(0.1), 0.82, { k: up, roll: 20, base: 20, curl: 56, splay: 30 });
    p.jaw(26 * hold(t, 0.15, 0.36, 0.6, 0.95));
    const b = hold(t, 0.1, 0.3, 0.75, 1.05);
    face(p, { up: 14 * b, low: 10 * b, frown: 9 * b });
    p.ears({ back: 24 * b });
    p.tail({ up: 12 * s });
  }, { marks: { hit: 0.57 } }),

  StandOnHind: own('Get up on its hind legs', 'tricks', 1.3, false, (p, t, _u, a) => {
    carried(p, a);
    p.y -= 0.1 * hold(t, 0, 0.2, 0.26, 0.5);
    upright(p, a, Math.max(0, keys(t, [[0.12, 0], [0.9, 1.04], [1.3, 1]])), { bend: 0.06 });
    p.level(0.9);
  }, { into: 'Upright' }),
  Upright: own('Stand on its hind legs', 'tricks', 6, true, (p, t, u, a) => {
    carried(p, a);
    const s = wave(u);
    p.x += 0.05 * s;
    p.roll -= 2.4 * s;
    p.spine({ left: 5 * wave(u + 0.1) });
    p.neck({ left: 14 * wave(u + 0.04) });
    upright(p, a, 1, { bend: 0.06 + 0.008 * wave(u * 2), arms: false });
    hang(p, a, 1, [4 * wave(u + 0.2), 4 * wave(u + 0.25)], [-4 * wave(u + 0.16), 6 + 4 * wave(u + 0.3)], 9 + 2 * s, 9 - 2 * s, { curl: 40, base: 16 });
    p.level(0.9).head({ left: 14 * wave(u), tilt: 5 * wave(u + 0.3) });
    p.look(8 * hold(t, 0.8, 0.95, 1.9, 2.1) - 8 * hold(t, 3.5, 3.65, 4.6, 4.8));
    eyes(p, t, 0.85, 3.55, 5.3);
  }),
  WalkUpright: own('Walk on its hind legs', 'tricks', 'upright', true, (p, _t, u, a) => {
    carried(p, a);
    const s = wave(u + 0.02), w = wave(u + 0.27);
    p.spine({ twist: 9 * w });
    upright(p, a, 1, { bend: 0.1, arms: false, lean: -5 });
    stride(p, a.gaits.upright, u);
    hang(p, a, 1, [26 * w, 8 + 10 * w], [-26 * w, 8 - 10 * w], 16 + 5 * s, 16 - 5 * s, { curl: 40, base: 14 });
    p.level(0.9).head({ tilt: 4 * s });
    p.tail({ wave: 6, at: u });
  }),
  DropDown: own('Down onto its hands', 'tricks', 1, false, (p, t, _u, a) => {
    carried(p, a);
    upright(p, a, keys(t, [[0, 1], [0.1, 1.02], [0.62, 0], [1, 0]]), { bend: 0.06 });
    p.y -= 0.09 * hold(t, 0.5, 0.66, 0.7, 1);
    p.level(0.9);
  }, { into: 'Idle' }),

  Climb: own('Climb a trunk', 'tricks', 1.5, true, (p, _t, u, a) => {
    // (in its place: the trunk goes down before it, and a game moves it up)
    const m = memo(p), s = wave(u), reach = m.arm * 0.36;
    p.up += 82 - m.slope;
    p.y += 0.75 + 0.05 * wave(u * 2 + 0.1);
    p.x += 0.03 * s;
    p.roll += 5 * s;
    p.spine({ left: 6 * s, arch: 6 });
    p.neck({ up: 8 }).level(0.75).head({ up: 12, left: 6 * s });
    const f = new Frame(p, a), sh = f.at('Chest'), hip = f.at('LeftThigh').add(f.at('RightThigh')).multiplyScalar(0.5), z = sh.z + m.arm * 0.5;
    // each limb holds on for six tenths of the round and is lifted over in the rest
    const go = (at: number): [number, number] => { const v = (((u + at) % 1) + 1) % 1; return v < 0.6 ? [1 - (2 * v) / 0.6, 0] : [-Math.cos((Math.PI * (v - 0.6)) / 0.4), Math.sin((Math.PI * (v - 0.6)) / 0.4)]; };
    for (const [id, at] of [['L', 0], ['R', 0.5]] as const) {
      const [h, off] = go(at), [k, back] = go(at + 0.45);
      f.hand(id, new Vector3(SIGN[id] * 0.15 * a.L, sh.y + m.arm * 0.34 + reach * h, z - 0.16 * a.L * off), { roll: 30 * (1 - off), base: 14 - 20 * off, curl: 44 - 26 * off, thumb: 40, splay: 40 });
      f.foot(id, new Vector3(SIGN[id] * 0.2 * a.L, hip.y - a.L * 0.36 + a.L * 0.24 * k, z - 0.02 * a.L - 0.2 * a.L * back), { tip: -72 + 40 * back, splay: 40, toe: 16, grip: 1 - back });
    }
    p.tail({ up: 26, wave: 6, at: u, curl: 24 });
  }),
  Swing: own('Swing along a branch, hand over hand', 'tricks', 1.7, true, (p, _t, u, a) => {
    // (in its place too: the branch goes by over it)
    const m = memo(p), half = u < 0.5 ? 0 : 1, v = (u - half * 0.5) * 2, on: Side = half ? 'L' : 'R', off: Side = half ? 'R' : 'L', turn = 30 * SIGN[on] * Math.cos(Math.PI * v), s = p.skel, J = (n: string) => s.at[s.index[n]], hang2 = J('LeftUpperArm').distanceTo(J('LeftThigh')) + 1.35 * a.L, far = 0.46 * m.arm, R = m.arm * 0.9;
    // the trunk hangs behind as it comes and is thrown on ahead of the hand
    const lag = -14 * Math.cos(2 * Math.PI * v);
    p.up += 76 - m.slope - lag;
    p.left += turn;
    p.spine({ arch: 12, twist: -turn * 0.3 });
    p.neck({ up: 10 }).level(0.8).head({ left: -turn * 0.9, up: 10 });
    const zh = far * (1 - 2 * v), y0 = hang2 + R, arc = Math.sqrt(R * R - zh * zh), now = new Frame(p, a), sh = now.at(NAME[off] + 'UpperArm').lerp(now.at(NAME[on] + 'UpperArm'), 0.5 + 0.5 * Math.sin(Math.PI * v));
    p.y += (y0 - arc - sh.y) / a.L;
    p.x += -sh.x / a.L;
    p.z += -sh.z / a.L;
    const f = new Frame(p, a), free = f.at(NAME[off] + 'UpperArm'), b = smoothstep(0, 1, v), grip = smoothstep(0.75, 1, v) + 1 - smoothstep(0, 0.2, v);
    f.hand(on, new Vector3(0, y0, zh), { roll: 20, base: 16, curl: 74, thumb: 50, splay: 10 });
    // the other one lets go behind, comes down past the hip and up to the next hold
    f.hand(off, track(b, [[0, new Vector3(0, y0, -far)], [0.45, new Vector3(free.x + SIGN[off] * 0.1 * a.L, free.y - 0.62 * m.arm, free.z + 0.1 * m.arm)], [1, new Vector3(0, y0, far)]]), { roll: 20, base: 16 * grip, curl: 26 + 48 * grip, thumb: 30 + 20 * grip, splay: 20 - 10 * grip });
    const sw = -Math.cos(2 * Math.PI * v), d = SIGN[on] * Math.cos(Math.PI * v), down = f.way('Hips', [0, -1, 0]), hip = -Math.atan2(down.z, -down.y) / DEG;
    p.leg('H', { free: 1, splay: 6 });
    p.leg('HL', { joints: [hip * 0.55 + 28 + 18 * sw - 9 * d, -38 - 14 * sw + 9 * d, 20, 0] }).leg('HR', { joints: [hip * 0.55 + 28 + 18 * sw + 9 * d, -38 - 14 * sw - 9 * d, 20, 0] });
    p.tail({ up: 30, wave: 8, at: u, dip: 6 });
    p.jaw(7);
  }),
  Somersault: own('Somersault', 'tricks', 2.2, false, (p, t, _u, a) => {
    // it goes as far as it rolls: `speed` carries it over the ground, and the pose makes good what a steady speed gets wrong
    const D = 2.9, turn = keys(t, [[0.38, 0], [0.95, 0.46], [1.4, 0.96], [1.6, 1.01], [1.8, 1]]), go = (D / a.length) * t, slip = D * keys(t, [[0.38, 0], [0.95, 0.42], [1.2, 0.6], [1.62, 1]]) - go, c = hold(t, 0.12, 0.5, 1.2, 1.7), w = hold(t, 0, 0.3, 0.36, 0.55);
    carried(p, a);
    p.z += slip;
    p.y -= 0.16 * w;
    p.up -= 10 * w + 360 * turn;
    p.spine({ arch: 48 * c }).hips(30 * c).neck({ up: -66 * c }).head({ up: -26 * c });
    // (the feet come down where they will stand, before the rump, and it goes on up over them)
    p.shift('*', { ahead: (t < 0.85 ? 0 : D) - go });
    const f = hold(t, 0.44, 0.62, 1.05, 1.3), h = hold(t, 0.6, 0.76, 1.25, 1.65);
    p.leg('FL', { free: h, joints: [44, 74, 6, -30], splay: 6 }).leg('FR', { free: h, joints: [36, 80, 6, -30], splay: 6 }).leg('H', { free: f, joints: [46, -30, 10, 0], splay: 8 });
    settle(p, a, hold(t, 0.42, 0.62, 1.35, 1.75), 0.02 - 0.08 * hold(t, 0.8, 0.94, 1.06, 1.2) - 0.26 * hold(t, 1.08, 1.28, 1.36, 1.6));
    p.tail({ curl: -50 * c });
    p.blink(0.9 * c);
  }, { tempo: false, speed: 2.9 / 2.2, marks: { roll: 0.5 } }),
  ThrowThing: own('Pick something up and throw it', 'tricks', 2.6, false, (p, t, _u, a) => {
    carried(p, a);
    const k = Math.max(0, keys(t, [[0.55, 0], [1.15, 1], [1.75, 1], [2.4, 0]])), w = hold(t, 0.9, 1.25, 1.32, 1.46), s = hold(t, 1.34, 1.48, 1.6, 2.1), r = p.skel.at[p.skel.index.RightPaw], F = memo(p).finger, d = hold(t, 0, 0.3, 0.5, 0.8);
    p.y -= 0.08 * d;
    p.up -= 7 * d;
    p.spine({ twist: 20 * w - 22 * s, left: -6 * w + 8 * s, arch: -6 * w + 8 * s });
    p.neck({ up: -12 * d });
    upright(p, a, k, { bend: 0.1, arms: false });
    p.z += -0.05 * w + 0.12 * s;
    p.level(0.9).head({ up: -10 * d + 5 * k });
    const f = new Frame(p, a), S = f.at('RightUpperArm'), A = memo(p).arm, at = (x: number, y: number, z: number) => S.clone().add(new Vector3(x, y, z).multiplyScalar(A)), pick = new Vector3(r.x, F * 0.35, r.z + 0.16 * a.L);
    // the hand goes back behind the head and comes over it like a whip
    f.hand('R', track(t, [[0, pick], [0.5, pick], [0.95, at(-0.35, -0.2, 0.55)], [1.28, at(-0.45, 0.42, -0.3)], [1.42, at(-0.2, 0.86, 0.3)], [1.52, at(0.05, 0.1, 0.93)], [1.85, at(0.1, -0.7, 0.45)], [2.5, r]]), { k: hold(t, 0.05, 0.35, 2.05, 2.55), roll: 30, base: 30 - 40 * s, curl: 66 - 56 * hold(t, 1.42, 1.5, 1.7, 2.1), thumb: 50 * (1 - s), splay: 26 });
    f.hand('L', at(0.9, -0.35 + 0.2 * w, 0.55 + 0.25 * w).add(f.at('LeftUpperArm')).sub(S).sub(new Vector3(0.6 * A, 0, 0)), { k: smoothstep(0.1, 0.8, k), roll: 20, curl: 34, splay: 30 });
    p.jaw(12 * s);
    face(p, { frown: 7 * w, up: 9 * s, low: 6 * s });
    p.tail({ up: 10 * k });
  }, { marks: { pick: 0.45, throw: 1.48 } }),

  EatBanana: own('Peel a banana and eat it', 'eat', 7, true, (p, t, u, a) => {
    carried(p, a);
    const peel = [0.5, 1.2, 1.9], pull = peel.reduce((s, b) => s + hold(t, b, b + 0.42, b + 0.45, b + 0.62), 0), bite = Math.max(hold(t, 2.8, 3.15, 3.35, 3.7), hold(t, 4.7, 5.05, 5.25, 5.6)), chew = hold(t, 3.3, 3.5, 4.4, 4.7) + hold(t, 5.2, 5.4, 6.3, 6.7);
    p.spine({ arch: 6 - 5 * bite, left: 3 * wave(u) });
    seated(p, a, 1);
    p.level(0.9).head({ up: -14 * (1 - bite) * (1 - chew) - 2 * bite, tilt: 5 * wave(u) * chew });
    const f = new Frame(p, a), F = memo(p).finger, held = track(bite, [[0, f.breast(0.02, -F * 0.3, 0).add(new Vector3(0, 0, memo(p).arm * 0.42))], [1, f.face('mouth', 0.004, -F * 1.1, F * 0.95)]]), tip = held.clone().add(new Vector3(-F * 0.2, F * 1.15, -F * 0.5));
    f.hand('L', held, { roll: 84, base: 20, curl: 104, thumb: 50, splay: 26 });
    // (three strips of the peel pulled down, one after the other)
    f.hand('R', track(pull, [[0, tip], [0.5, tip.clone().add(new Vector3(-F * 1.1, F * 0.1, F * 0.4))], [1, tip.clone().add(new Vector3(-F * 1.5, -F * 1.6, F * 0.2))]]), { k: 1, roll: 60, base: 40, curl: 50, index: 26, thumb: 60, splay: 30 });
    p.jaw(20 * hold(t, 2.8, 3.1, 3.18, 3.34) + 20 * hold(t, 4.7, 5, 5.08, 5.24) + chew * (5 + 4 * wave(t * 3)));
    face(p, { pout: 0.3 * chew, brow: 6 * bite });
    p.look(0, -10 * (1 - chew));
    p.blink(0.6 * chew * hold(t % 1.9, 0.2, 0.5, 1, 1.4));
  }, { marks: { bite: 3.2, bite2: 5.1 } }),
  ScratchHead: own('Scratch its head', 'tricks', 3.2, true, (p, t, u, a) => {
    carried(p, a);
    const s = wave(t * 2.5) * hold(t, 0.15, 0.4, 2.7, 3.1);
    p.spine({ left: 5 + 2 * wave(u), arch: 5 });
    seated(p, a, 1);
    p.level(0.9).head({ tilt: 11 - 1.6 * s, left: 5 + 5 * wave(u), up: 3 + 3 * wave(u + 0.2) });
    kneed(p, a, 0, 1);
    const f = new Frame(p, a), F = memo(p).finger;
    f.hand('L', f.face('crown', F * 0.7, F * 0.5 + F * 0.1 * s, F * (0.16 + 0.22 * s)), { roll: 40, base: 44, curl: 34 + 24 * s, splay: 50 });
    face(p, { brow: 7 });
    p.look(10 * hold(t, 0.3, 0.5, 1.6, 1.8) - 9 * hold(t, 1.9, 2.05, 2.8, 3), 9);
    p.turn('LipUp', 0, -7).turn('LipLow', 0, -7);
    eyes(p, t, 0.4, 1.85);
  }),
  Groom: own('Groom another one', 'tricks', 5, true, (p, t, u, a) => {
    carried(p, a);
    const eat = hold(t, 3, 3.45, 3.75, 4.3), pick = wave(t * 1.6) * (1 - eat);
    p.spine({ arch: 10, left: 3 * wave(u) });
    seated(p, a, 1, { up: 68 });
    p.level(0.9).head({ up: -15 * (1 - 0.6 * eat), left: 5 * wave(u), tilt: 5 * wave(u + 0.2) });
    const f = new Frame(p, a), F = memo(p).finger, A = memo(p).arm, at = f.breast(0, 0, 0).add(new Vector3(0, F * 0.6, A * 0.62));
    f.hand('L', at.clone().add(new Vector3(F * 0.75, F * 0.1 * wave(u * 2), 0)), { roll: 24, base: 36, curl: 16, thumb: 30, splay: 34 });
    f.hand('R', track(eat, [[0, at.clone().add(new Vector3(-F * 0.55, F * (0.2 + 0.18 * pick), F * 0.08 * pick))], [1, f.face('mouth', -0.006, -F * 0.3, F * 0.22)]]), { roll: 24 + 80 * eat, base: 40, curl: 34, index: 40 + 24 * pick, thumb: 56 + 10 * pick, splay: 34 });
    // (its lips smack as it looks)
    p.jaw(4 + 4 * wave(t * 4));
    face(p, { pout: 0.45 + 0.35 * wave(t * 4), frown: 3 });
    p.look(0, -12);
    eyes(p, t, 1.4, 3.9);
  }),
  ShowTeeth: own('Show all its teeth', 'voice', 2.4, false, (p, t, _u, a) => {
    carried(p, a);
    const k = Math.max(0, keys(t, [[0.1, 0], [0.5, 1.08], [0.7, 1], [1.9, 1], [2.3, 0]]));
    p.up += 3 * k;
    p.neck({ up: 10 * k, left: 7 * k }).level(0.7).head({ up: 6 * k, tilt: 13 * k + 1.5 * wave(t * 5) * k });
    p.jaw(4 * k + 2 * k * Math.max(0, wave(t * 5)));
    face(p, { up: 16 * k, low: 15 * k, brow: 8 * k });
    p.scales.set('LipUp', [1 + 0.14 * k, 1, 1]).set('LipLow', [1 + 0.14 * k, 1, 1]);
    p.ears({ back: 12 * k });
    p.blink(0.35 * k * hold(t, 0.9, 1, 1.6, 1.8));
  }),
  Clap: own('Clap', 'tricks', 1.6, true, (p, t, u, a) => {
    carried(p, a);
    // (four claps a round: together quickly, apart slowly)
    const v = (t * 2.5) % 1, o = v < 0.3 ? 1 - smoothstep(0, 0.3, v) : smoothstep(0.36, 1, v);
    p.spine({ left: 4 * wave(u), arch: 4 - 4 * o });
    seated(p, a, 1);
    p.level(0.9).head({ up: 4 + 3 * o, tilt: 7 * wave(u) });
    const f = new Frame(p, a), F = memo(p).finger, c = f.breast(0, F * 0.9, 0).add(new Vector3(0, 0, memo(p).arm * 0.5));
    for (const s of ['L', 'R'] as const) f.hand(s, c.clone().add(new Vector3(SIGN[s] * (F * 0.24 + memo(p).arm * 0.24 * o), F * 0.2 * o, 0)), { roll: 88, base: 4 + 8 * o, curl: 6 + 14 * o, thumb: 4, splay: 34 });
    p.jaw(12 + 5 * o);
    face(p, { low: 9, up: 3, brow: 6 });
    p.blink(0.15);
  }, { marks: { clap: 0.13 } }),
  Think: own('Think, its chin on its fist', 'tricks', 6, true, (p, t, u, a) => {
    carried(p, a);
    p.spine({ arch: 14, left: -3 });
    p.neck({ up: -8, left: 5 });
    seated(p, a, 1, { up: 64 });
    const hm = hold(t, 2.4, 2.8, 3.5, 4);
    p.level(0.8).head({ up: -5 + 5 * hm + 1.5 * wave(u * 2), left: 4 + 6 * wave(u), tilt: 5 });
    kneed(p, a, 1, 0);
    const f = new Frame(p, a), F = memo(p).finger;
    f.hand('R', f.face('chin', -0.002, -F * 0.46, F * 0.16), { roll: 96, base: 58, curl: 84, index: 84 - 60 * hm * (0.6 + 0.4 * wave(t * 3)), thumb: 20, splay: 14 });
    face(p, { frown: 5 * (1 - hm), brow: 9 * hm, pout: 0.3 + 0.3 * wave(u * 2) });
    p.look(9 * hold(t, 0.5, 0.65, 2.2, 2.4) - 8 * hold(t, 4.2, 4.35, 5.4, 5.6), 4 + 6 * hm);
    eyes(p, t, 0.55, 2.3, 4.25);
  }),
  CrackNut: own('Crack a nut with a stone', 'tricks', 4, true, (p, t, _u, a) => {
    carried(p, a);
    // two blows and a third that does it, and then the nut
    const blows = [0.7, 1.45, 2.2], up = blows.reduce((s, b, i) => Math.max(s, hold(t, b - 0.55, b - 0.16, b - 0.12, b) * (i === 2 ? 1 : 0.7)), 0), hit = blows.reduce((s, b) => Math.max(s, hold(t, b - 0.02, b, b + 0.03, b + 0.16)), 0), eat = hold(t, 2.55, 3.05, 3.4, 3.85);
    p.spine({ arch: 14 - 10 * up + 3 * hit, twist: 5 * up });
    p.neck({ up: -8 * (1 - eat) });
    seated(p, a, 1, { up: 62 + 6 * up + 7 * eat });
    p.level(0.75).head({ up: -24 * (1 - eat) - 3 * hit });
    const f = new Frame(p, a), F = memo(p).finger, toe = p.skel.at[p.skel.index.LeftToe], anvil = new Vector3(0, F * 0.95, toe.z + 0.1 * a.L);
    f.hand('R', track(up, [[0, anvil.clone().add(new Vector3(-F * 0.35, F * 0.55, 0))], [1, f.face('mouth', -F * 1.5, F * 0.7, F * 0.3)]]), { roll: 24, base: 18 - 20 * up, curl: 62, thumb: 46, splay: 26 });
    f.hand('L', track(eat, [[0, anvil.clone().add(new Vector3(F * 0.95, -F * 0.2 + 0, 0))], [1, f.face('mouth', 0.006, -F * 0.35, F * 0.2)]]), { roll: 40 + 60 * eat, base: 34, curl: 44, thumb: 56, splay: 24 });
    p.jaw(5 * eat + 6 * hold(t, 3.3, 3.5, 3.7, 3.95) * (0.5 + 0.5 * wave(t * 4)));
    p.blink(0.8 * hit);
    face(p, { frown: 6 * (1 - eat), pout: 0.4 * eat });
    p.look(0, -12 * (1 - eat));
  }, { marks: { blow: 0.7, blow2: 1.45, crack: 2.2 } }),
  HideEyes: own('Hide its eyes, and peep', 'feel', 5, true, (p, t, u, a) => {
    carried(p, a);
    const peep = hold(t, 2.3, 2.7, 3.5, 3.75), shy = 1 - peep;
    p.spine({ arch: 13 + 5 * shy });
    p.neck({ up: -8 * shy });
    seated(p, a, 1, { up: 70 });
    p.level(0.85).head({ up: -13 * shy, left: 5 * wave(u * 2) * shy - 9 * peep, tilt: -9 * peep });
    const f = new Frame(p, a), F = memo(p).finger, w = p.skel.at[p.skel.index.LeftEye].x;
    f.hand('L', f.face('eyes', w * 0.8, -F * 0.3, F * 0.3), { roll: 165, base: 14, curl: 18, thumb: 6, splay: 40 });
    f.hand('R', f.face('eyes', -w * (0.8 + 1.6 * peep), -F * (0.3 + 0.6 * peep), F * (0.3 + 0.16 * peep)), { roll: 165, base: 14, curl: 18, thumb: 6, splay: 40 });
    p.blink(shy * 0.9);
    p.look(-8 * peep);
    face(p, { brow: 9 * peep, pout: 0.35 * peep });

  }),
};

/** The great apes' own. */
export const APE_CLIPS: Record<string, AnimalClip> = {
  BeatChest: own('Beat its chest', 'fight', 4.2, false, (p, t, _u, a) => {
    carried(p, a);
    const k = Math.max(0, keys(t, [[0.45, 0], [1.1, 1.03], [1.35, 1], [3, 1], [3.55, 0]])), beat = hold(t, 1.2, 1.35, 2.75, 2.95), v = t * 4.5, l = Math.max(0, wave(v)), r = Math.max(0, -wave(v)), slap = hold(t, 3.3, 3.55, 3.6, 4.1);
    // it hoots first, quicker and quicker
    const ooh = [0.12, 0.42, 0.66, 0.86, 1.03].reduce((s, b) => Math.max(s, hold(t, b - 0.08, b, b + 0.05, b + 0.14)), 0), roar = hold(t, 1.9, 2.1, 2.7, 3);
    p.y -= 0.08 * hold(t, 0.2, 0.4, 0.45, 0.7) + 0.1 * slap;
    p.up += 3 * ooh;
    p.spine({ left: 5 * beat * wave(v), arch: -10 * beat - 6 * roar });
    upright(p, a, k, { bend: 0.08, arms: false });
    p.level(0.9).head({ up: 5 * beat + 10 * roar, left: 8 * beat * wave(t * 0.7) });
    const f = new Frame(p, a), F = memo(p).finger, A = memo(p).arm, out = (s: Side) => f.at(NAME[s] + 'UpperArm').add(new Vector3(SIGN[s] * 0.3, -0.38, 0.5).normalize().multiplyScalar(A * 0.62)), on = (s: Side) => f.breast(SIGN[s] * F * 0.62, F * 0.95, F * 0.3);
    for (const [s, w] of [['L', l], ['R', r]] as const) f.hand(s, on(s).lerp(out(s), lerp(1, 0.55 * w + 0.1, beat)), { k: hold(t, 0.62, 1.05, 3.05, 3.5), roll: 130, base: 4, curl: 26, thumb: 10, splay: 58 });
    hoot(p, ooh, roar);
    face(p, { up: 9 * roar, frown: 6 * beat });
  }, { marks: { rise: 0.6, beat: 1.35, slap: 3.55 } }),
};

/** The monkeys' own: a tail long enough holds all of them, and the others hang by their feet. */
export const MONKEY_CLIPS: Record<string, AnimalClip> = {
  HangByTail: own('Hang upside down', 'tricks', 4, true, (p, t, u, a) => {
    const s = p.skel, J = (n: string) => s.at[s.index[n]], tail = s.roles.tail, long = tail.slice(1).reduce((d, n, i) => d + J(n).distanceTo(J(tail[i])), 0), held = smoothstep(0.7, 1, long / a.L), sw = wave(u), leg = 0.95 * (J('LeftThigh').distanceTo(J('LeftShin')) + J('LeftShin').distanceTo(J('LeftFoot')));
    p.through = true;
    // head down and facing ahead
    p.left = 180;
    p.up = -90 - memo(p).slope * 0.5 + 7 * sw;
    p.spine({ arch: -8 + 4 * wave(u + 0.1), left: 5 * wave(u) });
    p.neck({ up: -34 }).head({ up: -36, left: 14 * wave(u + 0.15), tilt: 8 * wave(u + 0.3) });
    const low = new Frame(p, a), hip = low.at('LeftThigh').add(low.at('RightThigh')).multiplyScalar(0.5);
    p.y += -low.lowest() / a.L + 0.75;
    p.z += (-hip.z - 0.16 * a.L * sw) / a.L;
    // the tail straight up from the rump, and its end round the branch
    tail.forEach((n, i) => p.turn(n, i === 0 ? 14 - 7 * sw : i < tail.length - 4 ? -2 : -74 * held));
    const f = new Frame(p, a), bar = f.at('LeftThigh').y + leg;
    if (held < 0.5) for (const id of ['L', 'R'] as const) f.foot(id, new Vector3(-SIGN[id] * 0.09 * a.L, bar, 0), { tip: 150, splay: 0, grip: 1, flat: 0 });
    else p.leg('HL', { free: 1, joints: [-26 + 10 * wave(u + 0.2), -40, 20, 0], splay: 12 }).leg('HR', { free: 1, joints: [-6 - 10 * wave(u + 0.25), -64, 20, 0], splay: 14 });
    const g = 0.5 + 0.5 * wave(t * 0.5 + 0.1);
    hang(p, a, 1, [20 + 26 * g, 10 - 8 * g, 0, 0], [-6 - 8 * sw, 14, 0, 0], 12, 10, { curl: 40 - 24 * g, base: 10 });
    p.jaw(7);
    face(p, { low: 5, brow: 4 });
    eyes(p, t, 0.8, 2.7);
  }),
};

// ---- what they wear ---------------------------------------------------------------------------------------------------------------------------------
/** What clothes have to know of a head and a hand: places of the head in its own units, the root of the left ear, and the fingers' length and thickness and the palm's half width. */
export interface Fit { h: Local; face: Face; ear: V3; F: number; r: number; w: number; /** How far the hat's place stands over the crown, in halves of the head's width. */ lift?: number }
const fits = new WeakMap<Skel, Fit>();
const fit = (k: Kit): Fit => fits.get(k.skel)!;
const v = (p: V3 | Vector3): Vector3 => new Vector3(...(Array.isArray(p) ? p : p.toArray()));
/** Places of its own for hats, collars and what goes round the trunk; and the fit for clothes. */
export function dressed(k: Kit, o: Fit, tailless = false): void {
  const { h, face: f } = o, lift = tailless ? 0 : 0.12, top = k.flesh.hit(h(0, 0.06, 0.022), [0, 1, -0.1], 1, true), side = k.flesh.hit(h(0, 0.085, 0.03), [1, 0, 0], 1, true);
  fits.set(k.skel, { ...o, lift });
  // (a monkey's crown is all tufts: a hat that does not press them flat stands on them)
  if (top && side) k.anchor('hat', { bone: 'Head', at: top.addScaledVector(new Vector3(0, 1, -0.16).normalize(), lift * side.x), up: [0, 1, -0.16], r: side.x });
  k.anchor('mouth', { bone: 'Jaw', at: h(0, mouthOf(f).corner[1] - 0.012, mouthOf(f).tip[2]) });
  if (tailless) { const p = k.flesh.hit(k.j('Hips'), [0, 0.5, -1], 1, true); if (p) k.anchor('tail', { bone: 'Hips', at: p, ahead: [0, 0, -1], r: 0.05 }); }
}
interface Cloth { grid: Vector3[][]; nor: Vector3[][]; at(f: number, deg: number, lift?: number): { p: Vector3; n: Vector3; skin: ReturnType<Kit['skinAt']> } }
/** The trunk's middle line for cloth round it, `from` 0 (the hips) to the root of the neck. */
const middle = (k: Kit, from: number, to = 1): V3[] => { const [, y, z] = k.j('Neck1'); return [...backLine(k, from, Math.min(1, to), 6), ...(to > 1 ? [[0, y - 0.02, z - 0.012] as V3] : [])]; };
/** Cloth round the trunk, the arms coming out through it: round from the top `half` degrees to each side (180: closed), which may change along it. Thick, with a hem all the way round. */
function wrap(k: Kit, channel: string, line: V3[], o: { half: (f: number) => number; off: number; thick: number; hem?: string; edge?: number; rows?: number; cols?: number; lift?: (f: number, deg: number) => number }): Cloth {
  const c = curve(line.map(v)), R = o.rows ?? 16, C = k.n(o.cols ?? 36), grid: Vector3[][] = [], nor: Vector3[][] = [], skins: ReturnType<Kit['skinAt']>[][] = [], N = 48;
  for (let i = 0; i <= R; i++) {
    const f = i / R, p = c(f), z = c(Math.min(1, f + 0.03)).sub(c(Math.max(0, f - 0.03))).normalize(), ring = k.ring(p, z, N, 0), half = o.half(f), row: Vector3[] = [], nr: Vector3[] = [];
    // (what sticks out of the ring by itself, the root of a tail, is not gone round)
    const far = ring.map((q) => q.p.distanceTo(p)), mid = [...far].sort((a, b) => a - b)[N >> 1];
    ring.forEach((q, j) => { if (far[j] > 1.7 * mid) q.p.sub(p).multiplyScalar((1.7 * mid) / far[j]).add(p); });
    for (let j = 0; j <= C; j++) {
      const deg = lerp(-half, half, j / C), g = ((((deg % 360) + 360) % 360) / 360) * N, a = Math.floor(g) % N, n = ring[a].n.clone().lerp(ring[(a + 1) % N].n, g - Math.floor(g)).normalize();
      row.push(ring[a].p.clone().lerp(ring[(a + 1) % N].p, g - Math.floor(g)).addScaledVector(n, o.off + (o.lift?.(f, deg) ?? 0)));
      nr.push(n);
    }
    grid.push(row);
    nor.push(nr);
    skins.push(row.map((q, j) => k.trunkAt(q.clone().addScaledVector(nr[j], -o.off))));
  }
  laid(k, grid.flatMap((r, i) => r.map((q, j) => q.clone().addScaledVector(nor[i][j], -o.off))), nor.flat());
  for (const [lift, sign] of [[o.thick, 1], [0, -1]]) {
    const P = new Float32Array((R + 1) * (C + 1) * 3), H = new Float32Array(P.length);
    grid.forEach((r, i) => r.forEach((q, j) => { const n = nor[i][j], m = (i * (C + 1) + j) * 3; P.set([q.x + n.x * lift, q.y + n.y * lift, q.z + n.z * lift], m); H.set([n.x * sign, n.y * sign, n.z * sign], m); }));
    addGrid(k.sink(channel), R + 1, C + 1, P, (i, j) => skins[i][j], { hint: H });
  }
  const edge: [number, number][] = [...Array.from({ length: C }, (_, j) => [0, j]), ...Array.from({ length: R }, (_, i) => [i, C]), ...Array.from({ length: C }, (_, j) => [R, C - j]), ...Array.from({ length: R }, (_, i) => [R - i, 0])] as [number, number][];
  sweep(k.sink(o.hem ?? channel), edge.map(([i, j]) => grid[i][j].clone().addScaledVector(nor[i][j], o.thick * 0.5)), o.edge ?? o.thick * 0.8, (_p, f) => { const [i, j] = edge[Math.round(f * edge.length) % edge.length]; return skins[i][j]; }, { closed: true, cols: 6 });
  return { grid, nor, at: (f, deg, lift = 0) => { const a = Math.min(R - 1e-3, Math.max(0, f * R)), i = Math.floor(a), t = a - i, half = o.half(f), b = Math.min(C - 1e-3, Math.max(0, ((deg + half) / (2 * half)) * C)), j = Math.floor(b), u = b - j, mix = (g: Vector3[][]) => g[i][j].clone().lerp(g[i][j + 1], u).lerp(g[i + 1][j].clone().lerp(g[i + 1][j + 1], u), t), n = mix(nor).normalize(), p = mix(grid); return { p: p.addScaledVector(n, o.thick + lift), n, skin: skins[Math.round(a)][Math.round(b)] }; } };
}
/** Sleeves on both arms from `a` to `b` (0 the shoulder, 1 the elbow, 2 the wrist), each ring as wide as the arm is there. One that begins at the shoulder is set in: its first ring stands upright round the whole shoulder and the next ones turn down into the arm. */
function sleeves(k: Kit, channel: string, a: number, b: number, o: { off: number | ((f: number) => number); thick: number; hem?: string; edge?: number }): void {
  const hits = new Map<string, Vector3>();
  k.sides((s, side) => {
    const [sh, el, wr] = ['UpperArm', 'Forearm', 'Hand'].map((n) => v(k.j(side + n))), way = curve([sh, sh.clone().lerp(el, 0.5), el, el.clone().lerp(wr, 0.5), wr]), cap = a <= 0 ? 6 : 0, R = cap + Math.max(3, Math.round(6 * (b - a))), C = k.n(18), P = new Float32Array((R + 1) * C * 3), H = new Float32Array(P.length), pts: Vector3[][] = [], ways: Vector3[][] = [], deep: number[] = [], mids: Vector3[] = [], skins: ReturnType<Kit['skinAt']>[][] = [], sink = k.sink(channel), start = 0.36;
    for (let i = 0; i <= R; i++) {
      const g = cap ? Math.min(1, i / cap) : 1, f = (i <= cap ? lerp(0, cap ? start : a, g) : lerp(cap ? start : a, b, (i - cap) / (R - cap))) / 2, along = way(Math.min(1, f + 0.04)).sub(way(Math.max(0, f - 0.04))).normalize(), z = cap ? new Vector3(s, 0, 0).multiplyScalar(Math.cos((g * Math.PI) / 2)).addScaledVector(along, Math.sin((g * Math.PI) / 2)).normalize() : along, p = way(f), u = new Vector3(0, 0, 1).addScaledVector(z, -z.z).normalize(), w = new Vector3().crossVectors(z, u), off = typeof o.off === 'number' ? o.off : o.off(i / R);
      p.x -= sh.x * 0.28 * (1 - g);
      // (the right one is the left one's mirror image, and is not measured again)
      const far = Array.from({ length: C }, (_, j) => { const d = u.clone().multiplyScalar(Math.cos((j / C) * Math.PI * 2)).addScaledVector(w, Math.sin((j / C) * Math.PI * 2)), key = `${i},${s > 0 ? j : (C - j) % C}`; if (s > 0) hits.set(key, new Vector3(k.flesh.hit(p, d, 0.5)?.distanceTo(p) ?? 0.03)); return { d, l: hits.get(key)!.x }; }), mid = far.map((q) => q.l).sort((x, y) => x - y)[Math.floor(C * 0.4)], most = lerp(1.45, 1.25, g) * mid, L = far.map((q) => Math.min(q.l, most));
      const row = far.map((q, j) => p.clone().addScaledVector(q.d, Math.max(L[j], 0.25 * L[(j + 1) % C] + 0.5 * L[j] + 0.25 * L[(j + C - 1) % C]) + off + o.thick));
      row.forEach((q, j) => { P.set([q.x, q.y, q.z], (i * C + j) * 3); H.set([far[j].d.x, far[j].d.y, far[j].d.z], (i * C + j) * 3); });
      pts.push(row);
      ways.push(far.map((q) => q.d));
      deep.push(off + o.thick);
      mids.push(p);
      skins.push(row.map((q, j) => k.skinAt(q.clone().addScaledVector(far[j].d, -off - o.thick))));
    }
    laid(k, pts.flatMap((r, i) => r.map((q, j) => q.clone().addScaledVector(ways[i][j], -deep[i]))), ways.flat());
    addGrid(sink, R + 1, C, P, (i, j) => skins[i][j], { closed: true, hint: H });
    for (const i of cap ? [R] : [0, R]) sweep(k.sink(o.hem ?? channel), pts[i].map((q) => q.clone().addScaledVector(q.clone().sub(mids[i]).normalize(), -o.thick * 0.6)), o.edge ?? o.thick * 0.9, (_p, f) => skins[i][Math.round(f * C) % C], { closed: true, cols: 6 });
  });
}
/** Where cloth lies on the coat: the skin under it and which way is out there, until `flat` has laid all the hair there on the skin (`Kit.press` looks for the skin under every point of every lock, which takes seconds for a whole jacket). */
const cloth = new WeakMap<Kit, [Vector3, Vector3][]>();
const laid = (k: Kit, p: Vector3[], n: Vector3[]): void => { cloth.set(k, [...(cloth.get(k) ?? []), ...p.map((q, i) => [q, n[i]] as [Vector3, Vector3])]); };
function flat(k: Kit, near = Math.min(0.09, Math.max(0.03, 0.42 * k.need('girth').r))): void {
  const locks = k.tags.flatMap((t) => { const s = t.on === 'lock' && t.at ? k.fur?.sinks.get(t.sink) : null; return s ? [{ ...t, s, at: t.at! }] : []; }), p = new Vector3(), low = new Vector3(9, 9, 9), high = new Vector3(-9, -9, -9);
  // (hair may stand off as far as it is long, but only over the cloth, not beside it)
  const long = locks.map((t) => { let l = 0; for (let i = t.from; i < t.to; i++) l = Math.max(l, p.set(t.s.pos[i * 3], t.s.pos[i * 3 + 1], t.s.pos[i * 3 + 2]).distanceToSquared(t.at)); return Math.sqrt(l); }).sort((a, b) => a - b), far = Math.max(near, long[Math.floor(long.length * 0.95)] ?? 0);
  const cells = new Map<number, [Vector3, Vector3][]>(), c = (x: number) => Math.floor(x / far) + 200, key = (x: number, y: number, z: number) => (x * 512 + y) * 512 + z;
  for (const q of cloth.get(k) ?? []) { const n = key(c(q[0].x), c(q[0].y), c(q[0].z)), at = cells.get(n); if (at) at.push(q); else cells.set(n, [q]); low.min(q[0]); high.max(q[0]); }
  cloth.delete(k);
  low.subScalar(far), high.addScalar(far);
  let best: [Vector3, Vector3] | null = null, over = 0;
  const under = (p: Vector3): boolean => {
    if (p.x < low.x || p.y < low.y || p.z < low.z || p.x > high.x || p.y > high.y || p.z > high.z) return false;
    let least = near * near;
    best = null;
    const [a, b, d] = [c(p.x), c(p.y), c(p.z)];
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const q of cells.get(key(a + x, b + y, d + z)) ?? []) {
      const h = (p.x - q[0].x) * q[1].x + (p.y - q[0].y) * q[1].y + (p.z - q[0].z) * q[1].z, l = q[0].distanceToSquared(p) - 0.9 * h * h;
      if (l < least && h < far && h > -near) (least = l), (best = q), (over = h + 0.004);
    }
    return best !== null;
  };
  // (a lock that grows under the cloth is cut short as well, or it would come out wherever an arm is lifted)
  for (const { s, from, to, at } of locks) for (let i = from, short = under(at) ? 0.2 : 1; i < to; i++) {
    p.fromArray(s.pos, i * 3).sub(at).multiplyScalar(short).add(at);
    if (under(p) && over > 0) p.addScaledVector(best![1], -over);
    if (best) p.toArray(s.pos, i * 3);
  }
}
/** A band of one colour laid on cloth between two ways over it, `n` steps along. */
function braid(k: Kit, channel: string, pts: { p: Vector3; skin: ReturnType<Kit['skinAt']> }[], r: number, closed = false): void {
  sweep(k.sink(channel), pts.map((q) => q.p), r, (_p, f) => pts[Math.min(pts.length - 1, Math.round(f * (closed ? pts.length : pts.length - 1)) % pts.length)].skin, { cols: 6, caps: !closed, closed });
}
const button = (k: Kit, channel: string, q: { p: Vector3; n: Vector3; skin: ReturnType<Kit['skinAt']> }, r: number): void => { ball(k.sink(channel), facing(q.p, q.n, [r, r, r * 0.55]), q.skin, { rows: 5, cols: 9 }); };
/** Something turned on the hat's place: `prof` [half width, height] in halves of the head's width, the hair under it pressed flat. Gives its matrix (halves of the head's width). */
function hat(k: Kit, channel: string, prof: [number, number][], o: { up?: number; ahead?: number; tilt?: number; long?: number; press?: number; warp?: (p: Vector3, a: number, i: number) => void } = {}): Matrix4 {
  const a = k.need('hat'), m = k.stand('hat', { up: ((o.up ?? 0) - 0.17 - (fit(k).lift ?? 0)) * a.r, ahead: (o.ahead ?? 0) * a.r, tilt: o.tilt }).scale(new Vector3(a.r, a.r, a.r * (o.long ?? 1.08)));
  if (o.press !== 0) k.press([0.3, 0.6, 0.9, 1.15].flatMap((r) => [-0.5, -0.25, 0, 0.12].flatMap((y) => Array.from({ length: 14 }, (_, i) => new Vector3(Math.cos((i / 14) * Math.PI * 2) * r, y, Math.sin((i / 14) * Math.PI * 2) * r).applyMatrix4(m)))), a.r * (o.press ?? 0.42));
  lathe(k.sink(channel), prof, m, k.on(a.bone), { cols: k.n(26), warp: o.warp });
  return m;
}
/** A strap from the hat under the chin. */
function chinstrap(k: Kit, channel: string, wide = 0.0075, metal?: string): void {
  const { h, face: f } = fit(k), a = k.need('hat'), hs = f.hs, out = k.strap(channel, h(0, 0.05, 0.036), [0, 0.5, 1], { wide: wide * hs, thick: 0.0028 * hs, off: 0.003 * hs, arc: [64, 296], skin: (p) => (p.y < h(0, 0.02, 0)[1] ? k.skinAt(p) : k.on(a.bone)) });
  if (metal) { const b = out[Math.round(out.length * 0.2)]; buckle(k, metal, b, wide * 1.7 * hs, new Vector3(0, 1, 0), k.on(a.bone)); }
}
const BOTH = ['monkey', 'gorilla'], BRASS: ChannelLook = { kind: 'metal', color: '#d3ac4c' }, STEEL: ChannelLook = { kind: 'metal', color: '#b9bec4' }, HIDE: ChannelLook = { kind: 'leather', color: '#6b442b' };
/** One banana from its stalk to its tip, bent as they are. */
function banana(k: Kit, from: Vector3, way: Vector3, bend: Vector3, len: number, skin: ReturnType<Kit['skinAt']>): void {
  const at = (f: number) => from.clone().addScaledVector(way, len * f).addScaledVector(bend, len * 0.3 * Math.sin(f * Math.PI * 0.9)), line = Array.from({ length: 9 }, (_, i) => at(i / 8)), th = [0.055, 0.075, 0.125, 0.155, 0.165, 0.16, 0.14, 0.09, 0.035];
  sweep(k.sink('banana'), line, (f) => th[Math.round(f * 8)] * len, skin, { cols: 6, caps: true });
  sweep(k.sink('stalk'), [at(-0.16), at(-0.05), at(0.03)], (f) => (0.05 + 0.016 * f) * len, skin, { cols: 6, caps: true });
  k.bead('stalk', at(1.005), 0.042 * len, skin, { rows: 4, cols: 6 });
}

registerWear(
  {
    id: 'monkey-fez', label: 'Fez', about: 'Red felt, a black tassel, and an elastic under the chin.', slot: 'head', for: BOTH,
    channels: { felt: { kind: 'felt', color: '#a8272c' }, tassel: { kind: 'braid', color: '#1f1b20' }, strap: HIDE },
    build(k) {
      const a = k.need('hat'), r = a.r, s = k.on(a.bone), m = hat(k, 'felt', [[0.76, -0.2], [0.8, -0.23], [0.82, -0.2], [0.78, 0.2], [0.68, 0.82], [0.64, 0.87], [0.4, 0.89], [0.001, 0.89]], { tilt: -6 }), at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m);
      sweep(k.sink('felt'), Array.from({ length: 24 }, (_, i) => at(Math.cos((i / 24) * Math.PI * 2) * 0.8, -0.19, Math.sin((i / 24) * Math.PI * 2) * 0.8)), r * 0.035, s, { closed: true, cols: 6 });
      k.bead('tassel', at(0, 0.91, 0), r * 0.07, s);
      k.cord('tassel', [at(0, 0.92, 0), at(0.4, 0.95, 0.12), at(0.72, 0.84, 0.2), at(0.83, 0.55, 0.24)], r * 0.028, s, { cols: 6 });
      k.bead('tassel', at(0.84, 0.5, 0.24), r * 0.075, s);
      for (let i = 0; i < 12; i++) { const q = (i / 12) * Math.PI * 2; k.lock(at(0.84 + 0.03 * Math.cos(q), 0.48, 0.24 + 0.03 * Math.sin(q)), [Math.cos(q) * 0.14, -1, Math.sin(q) * 0.14], { len: r * 0.42, wide: r * 0.05, thick: 0.7, skin: s, sink: 'tassel', points: 3, belly: 0.8 }); }
      chinstrap(k, 'strap', 0.004);
    },
  },
  {
    id: 'monkey-pillbox', label: "Bellhop's cap", about: 'A round cap with a stripe of gold, worn over one ear.', slot: 'head', for: BOTH,
    channels: { cloth: { kind: 'cloth', color: '#b02a35' }, gold: { kind: 'braid', color: '#e0b64c' }, brass: BRASS, strap: { kind: 'leather', color: '#201a1c' } },
    build(k) {
      const a = k.need('hat'), r = a.r, s = k.on(a.bone), m = hat(k, 'cloth', [[0.78, -0.12], [0.83, -0.15], [0.84, -0.1], [0.83, 0.36], [0.79, 0.42], [0.5, 0.45], [0.001, 0.46]], { tilt: 7, ahead: 0.1 }), at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m), round = (y: number, R: number) => Array.from({ length: 26 }, (_, i) => at(Math.cos((i / 26) * Math.PI * 2) * R, y, Math.sin((i / 26) * Math.PI * 2) * R));
      for (const [y, w] of [[-0.1, 0.04], [0.08, 0.022], [0.15, 0.022], [0.37, 0.034]]) sweep(k.sink('gold'), round(y, 0.845), r * w, s, { closed: true, cols: 6 });
      k.bead('brass', at(0, 0.48, 0), [r * 0.12, r * 0.06, r * 0.12], s);
      k.bead('brass', at(0, 0.23, 0.87), [r * 0.11, r * 0.11, r * 0.045], s);
      chinstrap(k, 'strap', 0.0055);
    },
  },
  {
    id: 'monkey-leafhat', label: 'Hat of leaves', about: 'Big leaves laid over each other, held by a vine, with a blossom on top. The rain runs off it.', slot: 'head', for: BOTH,
    channels: { leaf: { kind: 'leather', color: '#4f8a3a' }, rib: { kind: 'leather', color: '#a9c25a' }, vine: { kind: 'braid', color: '#6a5a2e' }, petal: { kind: 'cloth', color: '#e0567a' }, heart: { kind: 'plastic', color: '#f2c53d' } },
    build(k) {
      const a = k.need('hat'), r = a.r, s = k.on(a.bone), m = hat(k, 'leaf', [[0.7, -0.1], [0.62, 0.08], [0.36, 0.24], [0.001, 0.32]], { tilt: -4 }), at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m), up = new Vector3(0, 1, 0).transformDirection(m);
      for (let i = 0; i < 9; i++) {
        // each leaf from the top out over the edge, folded along its rib and drooping at its point
        const q = i * 2.4, big = 1.32 + 0.16 * Math.sin(i * 1.9), low = i % 2 ? 0.03 : 0, d = [Math.cos(q), Math.sin(q)], leaf = (u: number, f: number) => { const w = 0.46 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * f)), 0.7), x = u * w, l = 0.06 + big * f; return at(d[0] * l - d[1] * x, 0.36 + low - 0.28 * f - 0.34 * f * f * f - 0.13 * Math.abs(u) * w * 2 + 0.02 * Math.sin(f * 24) * Math.abs(u), d[1] * l + d[0] * x); };
        for (const side of [1, -1]) sheet(k.sink('leaf'), 9, 6, (u, f, out) => out.copy(leaf(u * 2 - 1, f).addScaledVector(up, side * r * 0.006)), () => s, up.clone().multiplyScalar(side));
        sweep(k.sink('rib'), Array.from({ length: 7 }, (_, j) => leaf(0, j / 6).addScaledVector(up, r * 0.012)), (f) => r * lerp(0.028, 0.01, f), s, { cols: 5, caps: true });
      }
      for (let i = 0; i < 6; i++) { const q = (i / 6) * Math.PI * 2; ball(k.sink('petal'), facing(at(0.17 * Math.cos(q), 0.47, 0.17 * Math.sin(q)), new Vector3(Math.cos(q) * 0.6, 1, Math.sin(q) * 0.6), [r * 0.13, r * 0.13, r * 0.03]), s, { rows: 5, cols: 9 }); }
      k.bead('heart', at(0, 0.5, 0), r * 0.09, s);
      chinstrap(k, 'vine', 0.0055);
    },
  },
  {
    id: 'monkey-explorer', label: "Explorer's helmet", about: 'Cork and canvas, for expeditions as far as the fruit bowl.', slot: 'head', for: BOTH,
    channels: { canvas: { kind: 'cloth', color: '#d6c496' }, band: { kind: 'cloth', color: '#7d6a41' }, strap: HIDE, metal: BRASS },
    build(k) {
      const a = k.need('hat'), r = a.r, s = k.on(a.bone), m = hat(k, 'canvas', [[0.84, -0.13], [1.1, -0.2], [1.44, -0.34], [1.49, -0.36], [1.48, -0.31], [1.14, -0.13], [0.93, -0.05], [0.9, 0.12], [0.84, 0.38], [0.66, 0.62], [0.36, 0.75], [0.001, 0.79]], { tilt: -3, warp: (p) => { const z = Math.max(0, Math.abs(p.z) - 0.9); p.z += Math.sign(p.z) * z * 0.3; p.y -= 0.35 * z * z; } }), at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m);
      for (const [y, R, w] of [[0.0, 0.93, 0.05], [0.08, 0.925, 0.05], [0.15, 0.91, 0.045]]) sweep(k.sink('band'), Array.from({ length: 26 }, (_, i) => at(Math.cos((i / 26) * Math.PI * 2) * R, y, Math.sin((i / 26) * Math.PI * 2) * R)), r * w, s, { closed: true, cols: 6 });
      // the seams of its panels, the knob, the eyelets
      for (let i = 0; i < 6; i++) { const q = (i / 6) * Math.PI * 2 + 0.52, c = Math.cos(q), z = Math.sin(q); k.cord('band', [[0.9, 0.17], [0.85, 0.38], [0.67, 0.63], [0.37, 0.765], [0.08, 0.8]].map(([R, y]) => at(c * R, y, z * R)), r * 0.014, s, { cols: 5 }); }
      k.bead('metal', at(0, 0.82, 0), [r * 0.1, r * 0.07, r * 0.1], s);
      for (const x of [-1, 1]) for (const z of [-0.12, 0.12]) k.bead('metal', at(x * 0.84, 0.37, z), r * 0.035, s, { rows: 4, cols: 7 });
      chinstrap(k, 'strap', 0.0075, 'metal');
    },
  },
  {
    id: 'monkey-headphones', label: 'Headphones', about: 'Big padded ones. It hears nothing you say.', slot: 'head', for: BOTH,
    channels: { shell: { kind: 'plastic', color: '#e8663c' }, pad: { kind: 'leather', color: '#26242a' }, metal: STEEL, light: { kind: 'glow', color: '#7fe3c8' } },
    build(k) {
      const { h, face: f, ear: E } = fit(k), hs = f.hs, s = k.on('Head'), y = 0.056, z = 0.004, ring = k.ring(h(0, y, z), [0, 0, 1], 48, 0.007 * hs), out = (d: number) => ring[(d + 48) % 48], side = Math.max(k.flesh.hit(h(0, y, z), [1, 0, 0], 1, true)?.x ?? 0, E[0] * 0.94);
      k.press([-0.012, 0, 0.012].flatMap((d) => ring.map((q) => q.p.clone().add(new Vector3(0, 0, d * hs)))), 0.026 * hs);
      const top = Array.from({ length: 21 }, (_, i) => { const d = i - 10, q = out(d), lift = 0.006 * hs + 0.012 * hs * smoothstep(5, 10, Math.abs(d)); return q.p.clone().addScaledVector(q.n, lift); });
      sweep(k.sink('metal'), [new Vector3(-side - 0.018 * hs, h(0, y + 0.01, 0)[1], h(0, 0, z)[2]), ...top.slice().reverse().sort((p, q) => p.x - q.x), new Vector3(side + 0.018 * hs, h(0, y + 0.01, 0)[1], h(0, 0, z)[2])], () => [0.0075 * hs, 0.0026 * hs], s, { cols: 8, caps: true, up: new Vector3(0, 0, 1) });
      sweep(k.sink('pad'), top.slice(4, 17), () => [0.0115 * hs, 0.0055 * hs], s, { cols: 10, caps: true, up: new Vector3(0, 0, 1) });
      k.sides((x) => {
        const c = new Vector3(side * x, h(0, y, 0)[1], h(0, 0, z)[2]), m = new Matrix4().makeRotationZ((-Math.PI / 2) * x).setPosition(c), R = 0.03 * hs;
        lathe(k.sink('pad'), [[0.62, -0.05], [0.98, -0.02], [1.08, 0.16], [1, 0.36], [0.7, 0.4]].map(([a, b]) => [a * R, b * R]), m, s, { cols: 20 });
        lathe(k.sink('shell'), [[0.9, 0.34], [0.94, 0.44], [0.86, 0.72], [0.6, 0.86], [0.001, 0.88]].map(([a, b]) => [a * R, b * R]), m, s, { cols: 20 });
        lathe(k.sink('light'), [[0.42, 0.85], [0.44, 0.92], [0.34, 0.92], [0.33, 0.85]].map(([a, b]) => [a * R, b * R]), m, s, { cols: 16 });
      });
    },
  },
  {
    id: 'monkey-bubble', label: 'Space helmet', about: 'A glass bubble on a steel ring, with a lamp and an aerial. First in orbit, as so often.', slot: 'head', for: BOTH,
    channels: { glass: { kind: 'glass', color: '#cfe8f4', opacity: 0.2 }, metal: STEEL, shell: { kind: 'plastic', color: '#eceae4' }, lamp: { kind: 'glow', color: '#ff9b3d' } },
    build(k) {
      const { h, face: f, ear: E } = fit(k), hs = f.hs, s = k.on('Head'), tip = mouthOf(f).tip[2], a = k.need('hat'), z0 = -0.1, z1 = tip + 0.026, top = (a.at.y - h(0, 0, 0)[1]) / hs + 0.03, y0 = -0.075, c = v(h(0, (top + y0) / 2, (z0 + z1) / 2)), R: V3 = [Math.max(0.118 * hs, E[0] + 0.026 * hs), ((top - y0) / 2) * hs * 1.08, ((z1 - z0) / 2) * hs * 1.1], on = (x: number, y: number, z: number) => new Vector3(c.x + x * R[0], c.y + y * R[1], c.z + z * R[2]);
      k.bead('glass', c, R, s, { rows: 16, cols: 28 });
      // the ring it stands on, tipped as the neck is
      const n = k.need('neck'), N = n.ahead.clone(), m = c.clone().addScaledVector(N, -Math.min(R[1], R[2]) * 0.72), u = new Vector3(1, 0, 0), w = new Vector3().crossVectors(N, u).normalize(), Q = Math.max(n.r * 1.12, R[0] * 0.78), loop = (q: number, up: number) => Array.from({ length: 30 }, (_, i) => m.clone().addScaledVector(u, Math.cos((i / 30) * Math.PI * 2) * q).addScaledVector(w, Math.sin((i / 30) * Math.PI * 2) * q).addScaledVector(N, up));
      sweep(k.sink('metal'), loop(Q, 0), 0.0085 * hs, s, { closed: true, cols: 8 });
      sweep(k.sink('shell'), loop(Q * 1.04, -0.013 * hs), 0.0115 * hs, s, { closed: true, cols: 8 });
      for (let i = 0; i < 8; i++) { const q = (i / 8) * Math.PI * 2; k.bead('metal', m.clone().addScaledVector(u, Math.cos(q) * Q * 1.13).addScaledVector(w, Math.sin(q) * Q * 1.13).addScaledVector(N, -0.013 * hs), 0.0045 * hs, s, { rows: 4, cols: 7 }); }
      // the plates at the sides, an aerial on the one and a lamp on the other
      k.sides((x) => { const p = on(x * 0.985, 0.02, -0.12), M = new Matrix4().makeRotationZ((-Math.PI / 2) * x).setPosition(p); lathe(k.sink('shell'), [[0.024, -0.004], [0.025, 0.004], [0.019, 0.01], [0.001, 0.011]].map(([q, y]) => [q * hs, y * hs]), M, s, { cols: 18 }); });
      const p = on(1.05, 0.05, -0.12);
      k.cord('metal', [p, p.clone().add(new Vector3(0.006 * hs, 0.05 * hs, -0.006 * hs)), p.clone().add(new Vector3(0.004 * hs, 0.1 * hs, -0.02 * hs))], 0.0018 * hs, s, { cols: 5 });
      k.bead('lamp', p.clone().add(new Vector3(0.004 * hs, 0.103 * hs, -0.02 * hs)), 0.006 * hs, s);
      k.bead('lamp', on(-1.06, 0.02, -0.12), [0.006 * hs, 0.011 * hs, 0.011 * hs], s);
    },
  },
  {
    id: 'monkey-sunglasses', label: 'Sunglasses', about: 'Round, dark and far too cool.', slot: 'face', for: BOTH,
    channels: { lens: { kind: 'glass', color: '#17151c', opacity: 0.86 }, frame: { kind: 'plastic', color: '#d9a62e' } },
    build(k) {
      const { h, face: f, ear: E } = fit(k), hs = f.hs, [ex, ey] = f.eye, s = k.on('Head'), R = Math.min(ex * 0.96, 0.0285) * hs, x0 = Math.max(ex * 1.04 * hs, R * 1.08), y0 = ey - 0.002;
      // before whatever sticks out most round the eyes: a brow, the bridge of the nose, the eyes themselves
      let z = h(0, 0, f.eye[2] + f.eye[3] + 0.004)[2];
      for (const x of [0.35, 1, 1.5]) for (const y of [-0.008, 0.006, 0.02]) z = Math.max(z, (k.flesh.hit(h(ex * x, y0 + y, 0.03), [0, 0, 1], 1, true)?.z ?? 0) + (y > 0.01 ? -0.007 : 0.004) * hs);
      const yy = h(0, y0, 0)[1];
      k.sides((x) => {
        const c = new Vector3(x0 * x, yy, z), n = new Vector3(0.2 * x, -0.06, 1), m = facing(c, n, R), M = m.clone().multiply(new Matrix4().makeRotationX(Math.PI / 2)), rim = Array.from({ length: 24 }, (_, i) => new Vector3(Math.cos((i / 24) * Math.PI * 2), Math.sin((i / 24) * Math.PI * 2), 0).applyMatrix4(m));
        lathe(k.sink('lens'), [[0.98, 0], [0.7, 0.1], [0.35, 0.15], [0.001, 0.17]], M, s, { cols: 24 });
        sweep(k.sink('frame'), rim, R * 0.11, s, { closed: true, cols: 7 });
        // the arm back to the ear, and its hook behind it
        const a = new Vector3(1.02 * x, 0.3, -0.06).applyMatrix4(m), e = new Vector3(Math.max(E[0], Math.abs(a.x)) * x * 0.98, E[1] + 0.012 * hs, E[2]), wide = (p: Vector3) => { const q = k.flesh.hit([0, p.y, p.z], [x, 0, 0], 1, true); if (q) p.x = x * Math.max(Math.abs(p.x), Math.abs(q.x) + 0.004 * hs); return p; };
        k.cord('frame', [a, wide(a.clone().lerp(e, 0.4)), wide(a.clone().lerp(e, 0.75)), wide(e.clone()), wide(e.clone().add(new Vector3(0, -0.016 * hs, -0.016 * hs)))], [R * 0.06, R * 0.12], s, { cols: 6 });
        k.bead('frame', a, R * 0.13, s, { rows: 5, cols: 8 });
      });
      const b = x0 - R;
      k.cord('frame', [new Vector3(-b * 1.02, yy + R * 0.24, z), new Vector3(0, yy + R * 0.36, z + R * 0.1), new Vector3(b * 1.02, yy + R * 0.24, z)], R * 0.1, s, { cols: 6 });
    },
  },
  {
    id: 'monkey-tie', label: 'Collar and tie', about: 'A white collar and a striped tie: it has an appointment.', slot: 'neck', for: BOTH,
    channels: { collar: { kind: 'cloth', color: '#f1ede2' }, tie: { kind: 'stripe', color: '#2f4f86' }, knot: { kind: 'cloth', color: '#29406c' }, pin: BRASS },
    build(k) {
      const a = k.need('neck'), r = Math.min(a.r, 0.085 * fit(k).face.hs), t = r * 0.07, band = k.strap('collar', a.at, a.ahead, { wide: r * 0.42, thick: t, off: t * 0.4, skin: k.skinAt }), n = band.length, mid = Math.round(n / 2), low = band[mid], side = new Vector3(1, 0, 0), down = new Vector3(0, -1, 0).lerp(a.ahead.clone().negate(), 0.55).normalize();
      // its points turned down on both sides of the knot
      for (const x of [1, -1]) {
        const p = Array.from({ length: 5 }, (_, i) => { const q = band[(mid - x * (1 + i) * Math.max(1, Math.round(n / 28)) + n) % n]; return q.p.clone().addScaledVector(q.n, t * 0.4).addScaledVector(a.ahead, r * 0.2); }), e = p.map((q, i) => { const o = k.flesh.onto(q.clone().addScaledVector(down, r * (0.62 - 0.1 * i)).addScaledVector(side, x * r * 0.1), true); return o.p.addScaledVector(o.n, t * 1.6); });
        for (let i = 0; i < 4; i++) for (const d of [0, t * 0.5]) quad(k, 'collar', [p[i], p[i + 1], e[i + 1], e[i]].map((q) => q.clone().addScaledVector(low.n, d)));
        k.cord('collar', e, t * 0.4, k.skinAt, { cols: 5 });
      }
      // the tie lies on the breast: narrow at the knot, widest above its point
      const len = r * 2.9, R = 12, W = [0.13, 0.15, 0.17, 0.19, 0.21, 0.235, 0.26, 0.285, 0.31, 0.33, 0.33, 0.2, 0.01], top = low.p.clone().addScaledVector(low.n, t), grid: Vector3[][] = [], nor: Vector3[][] = [];
      let c = top.clone();
      for (let i = 0; i <= R; i++) {
        if (i) c = k.flesh.onto(c.addScaledVector(i < 3 ? down : new Vector3(0, -0.25, -1).normalize(), len / R), true).p;
        const o = k.flesh.onto(c, true), row = [-1, -0.5, 0, 0.5, 1].map((x) => { const q = k.flesh.onto(o.p.clone().addScaledVector(side, x * W[i] * r), true); return i ? q.p.addScaledVector(q.n.lerp(o.n, 0.6).normalize(), t * (2.2 + 0.5 * (1 - x * x))) : top.clone().addScaledVector(side, x * W[i] * r); });
        grid.push(row);
        nor.push(row.map(() => o.n));
      }
      k.press(grid.flat(), r * 0.55);
      for (const s of [1, -1]) { const P = new Float32Array((R + 1) * 5 * 3), H = new Float32Array(P.length); grid.forEach((q, i) => q.forEach((p, j) => { P.set([p.x + nor[i][j].x * t * 0.3 * s, p.y + nor[i][j].y * t * 0.3 * s, p.z + nor[i][j].z * t * 0.3 * s], (i * 5 + j) * 3); H.set([nor[i][j].x * s, nor[i][j].y * s, nor[i][j].z * s], (i * 5 + j) * 3); })); addGrid(k.sink('tie'), R + 1, 5, P, (i, j) => k.skinAt(grid[i][j]), { hint: H }); }
      const edge = [...grid.map((q) => q[0]), ...grid.map((q) => q[4]).reverse()];
      sweep(k.sink('knot'), edge, t * 0.38, k.skinAt, { closed: true, cols: 5 });
      ball(k.sink('knot'), facing(top.clone().addScaledVector(down, r * 0.06).addScaledVector(low.n, t * 0.6), low.n, [r * 0.21, r * 0.19, r * 0.13]), k.skinAt(low.p), { rows: 7, cols: 12, warp: (p) => { p.x *= 1 + 0.25 * p.y; } });
      const pin = grid[5];
      k.cord('pin', [pin[0], pin[2], pin[4]].map((p, i) => p.clone().addScaledVector(nor[5][i], t * 0.6)), t * 0.45, k.skinAt, { cols: 6 });
    },
  },
  {
    id: 'gorilla-tyre', label: 'Old tyre', about: 'Off a truck, and off its rope too. Worn round the neck, for the look of it.', slot: 'neck', for: BOTH,
    channels: { rubber: { kind: 'rubber', color: '#2a292c' }, white: { kind: 'rubber', color: '#c9c4b8' }, rope: { kind: 'braid', color: '#b08a55' } },
    build(k) {
      const a = k.need('neck'), N1 = v(k.j('Neck1')), c = N1.clone().lerp(a.at, 0.1).add(new Vector3(0, -0.25, -0.1).multiplyScalar(a.r)), z = new Vector3(0, 0.8, 1).normalize(), ring = k.ring(c, z, 40, 0, true), far = ring.map((q) => q.p.distanceTo(c)), R = Math.min(a.r * 1.75, [...far].sort((x, y) => x - y)[30]) , r = a.r * 0.4, s = k.skel.skin({ Chest: 0.6, Neck1: 0.4 }), u = new Vector3(1, 0, 0), w = new Vector3().crossVectors(z, u).normalize(), m = new Matrix4().makeBasis(u, z, w.clone().negate()).setPosition(c);
      k.press(Array.from({ length: 40 }, (_, i) => c.clone().addScaledVector(u, Math.cos((i / 40) * Math.PI * 2) * R).addScaledVector(w, Math.sin((i / 40) * Math.PI * 2) * R)), r * 1.1);
      const Q = R + r * 0.7, prof: [number, number][] = [[-0.62, -0.5], [-0.3, -0.82], [0.4, -0.86], [0.72, -0.72], [0.86, -0.4], [0.86, 0.4], [0.72, 0.72], [0.4, 0.86], [-0.3, 0.82], [-0.62, 0.5], [-0.5, 0.3], [-0.5, -0.3], [-0.62, -0.5]];
      lathe(k.sink('rubber'), prof.map(([x, y]) => [Q + x * r, y * r]), m, s, { cols: 40 });
      // the blocks of its tread, and a white line on its walls
      for (let i = 0; i < 26; i++) for (const y of [-0.52, 0, 0.52]) { const q = ((i + (y ? 0 : 0.5)) / 26) * Math.PI * 2, p = new Vector3(Math.cos(q) * (Q + r * 0.88), y * r, Math.sin(q) * (Q + r * 0.88)).applyMatrix4(m), n = new Vector3(Math.cos(q), 0, Math.sin(q)).transformDirection(m); box(k.sink('rubber'), facing(p, n), [r * 0.42, r * 0.34, r * 0.16], s); }
      for (const y of [-0.87, 0.87]) sweep(k.sink('white'), Array.from({ length: 36 }, (_, i) => new Vector3(Math.cos((i / 36) * Math.PI * 2) * (Q + r * 0.12), y * r, Math.sin((i / 36) * Math.PI * 2) * (Q + r * 0.12)).applyMatrix4(m)), r * 0.07, s, { closed: true, cols: 5 });
      // what is left of the rope
      const e = (d: number, x: number, y: number) => new Vector3(Math.cos(d) * (Q + x * r), y * r, Math.sin(d) * (Q + x * r)).applyMatrix4(m), d = 0.7;
      for (const o of [0, 0.09, 0.18]) sweep(k.sink('rope'), Array.from({ length: 14 }, (_, i) => { const q = (i / 14) * Math.PI * 2; return e(d + o * 0.8, 0.15 + 1.05 * Math.cos(q), 1.02 * Math.sin(q)); }), r * 0.13, s, { closed: true, cols: 6 });
      k.cord('rope', [e(d + 0.07, 1.1, 0.2), e(d + 0.1, 1.5, 0.5), e(d + 0.24, 1.6, 0.9), e(d + 0.3, 1.2, 1.3)], r * 0.13, s, { cols: 6 });
    },
  },
);

/** How thick cloth is: on a small animal thicker for its size, or its hems and braids would be nothing but lines. */
const stuff = (k: Kit): number => k.need('girth').r * lerp(0.095, 0.056, smoothstep(0.07, 0.17, k.need('girth').r));
/** How a coat's front goes: buttoned to `f` of its length, and from there open to a V. */
const front = (f: number, to: number, open: number, gap = 176): number => lerp(gap, open, smoothstep(to, 1, f));
/** A standing collar on the neck of a coat, from one lapel to the other. */
function stand(k: Kit, channel: string, hem: string, c: Cloth, o: { half: number; high: number; thick: number }): void {
  const C = 26, rim = Array.from({ length: C + 1 }, (_, i) => { const d = lerp(-o.half, o.half, i / C), q = c.at(1, d, -o.thick * 0.5), way = q.p.clone().sub(c.at(0.9, d, -o.thick * 0.5).p).normalize().addScaledVector(q.n, 0.1).normalize(), end = Math.min(i, C - i) / C; return { ...q, way, high: o.high * (0.35 + 0.65 * smoothstep(0, 0.16, end)) }; }), at = (i: number, f: number, l: number) => rim[i].p.clone().addScaledVector(rim[i].way, rim[i].high * f).addScaledVector(rim[i].n, l * o.thick);
  for (const l of [0.5, -0.5]) {
    const P = new Float32Array(4 * (C + 1) * 3), H = new Float32Array(P.length);
    for (let r = 0; r < 4; r++) for (let i = 0; i <= C; i++) at(i, r / 3 - (r ? 0 : 0.2), l).toArray(P, (r * (C + 1) + i) * 3), rim[i].n.clone().multiplyScalar(Math.sign(l)).toArray(H, (r * (C + 1) + i) * 3);
    addGrid(k.sink(channel), 4, C + 1, P, (_r, i) => rim[i].skin, { hint: H });
  }
  const edge = [at(0, 0, 0), ...rim.map((_, i) => at(i, 1, 0)), at(C, 0, 0)];
  sweep(k.sink(hem), edge, o.thick * 0.75, (_p, f) => rim[Math.min(C, Math.max(0, Math.round(f * (C + 2)) - 1))].skin, { cols: 6, caps: true });
}
registerWear(
  {
    id: 'monkey-waistcoat', label: 'Waistcoat', about: 'Buttoned over the belly, a watch in its pocket, a strap and a buckle behind.', slot: 'body', for: BOTH,
    channels: { cloth: { kind: 'check', color: '#7c5a3a' }, hem: { kind: 'cloth', color: '#4c3423' }, button: { kind: 'plastic', color: '#e6d6ae' }, brass: BRASS },
    build(k) {
      const r = k.need('girth').r, t = stuff(k), c = wrap(k, 'cloth', middle(k, 0.36, 1.1), { half: (f) => front(f, 0.68, 136), off: t * 0.9, thick: t, hem: 'hem' }), s = k.trunkAt;
      for (let i = 0; i < 4; i++) button(k, 'button', c.at(0.06 + i * 0.15, 171, t * 0.5), r * 0.052);
      // a pocket on each side with its welt, and the chain from a buttonhole to the watch
      for (const x of [1, -1]) braid(k, 'hem', [0, 1, 2, 3, 4].map((i) => c.at(0.26 + 0.012 * i, x * (118 + 7 * i), t * 0.4)), t * 0.75);
      const chain = Array.from({ length: 9 }, (_, i) => { const f = i / 8, q = c.at(lerp(0.36, 0.3, f) - 0.13 * Math.sin(f * Math.PI), lerp(171, 128, f), t * 0.7); return q; });
      braid(k, 'brass', chain, t * 0.32);
      const w = c.at(0.275, 124, t * 0.9);
      ball(k.sink('brass'), facing(w.p, w.n, [r * 0.12, r * 0.12, r * 0.045]), w.skin, { rows: 6, cols: 14 });
      // the strap behind, drawn in by a buckle
      const belt = [-62, -40, -20, 0, 20, 40, 62].map((d) => c.at(0.2, d, t * 0.4));
      braid(k, 'hem', belt, t * 1.1);
      const b = c.at(0.2, 0, t * 1.3);
      buckle(k, 'brass', b, r * 0.24, new Vector3(1, 0, 0), s(b.p));
      flat(k);
    },
  },
  {
    id: 'monkey-jacket', label: "Bellhop's jacket", about: 'Short, red and buttoned twice over, with gold round the cuffs. Take your bag?', slot: 'body', for: BOTH,
    channels: { cloth: { kind: 'cloth', color: '#b02a35' }, gold: { kind: 'braid', color: '#e0b64c' }, brass: BRASS, dark: { kind: 'cloth', color: '#5c1720' } },
    build(k) {
      const r = k.need('girth').r, t = stuff(k), c = wrap(k, 'cloth', middle(k, 0.34, 1.1), { half: (f) => front(f, 0.86, 164, 178), off: t * 0.9, thick: t, hem: 'gold', edge: t * 0.62 });
      for (const x of [1, -1]) {
        for (let i = 0; i < 5; i++) button(k, 'brass', c.at(0.09 + i * 0.165, x * (158 - 5 * i), t * 0.4), r * 0.056);
        braid(k, 'gold', Array.from({ length: 12 }, (_, i) => c.at(0.02 + (i / 11) * 0.94, x * (168 - 2 * i * 0.4), t * 0.15)), t * 0.3);
      }
      // the seams of its back run together at the waist
      for (const x of [1, -1]) braid(k, 'dark', Array.from({ length: 10 }, (_, i) => c.at(0.02 + (i / 9) * 0.9, x * (22 + 34 * Math.pow(i / 9, 2)), 0)), t * 0.22);
      sleeves(k, 'cloth', 0, 1.82, { off: (f) => t * (1.1 + 0.7 * (1 - f)), thick: t, hem: 'gold', edge: t * 0.7 });
      sleeves(k, 'dark', 1.52, 1.76, { off: t * 2, thick: t * 0.7, hem: 'gold', edge: t * 0.5 });
      stand(k, 'cloth', 'gold', c, { half: 164, high: k.need('neck').r * 0.36, thick: t });
      flat(k);
    },
  },
  {
    id: 'monkey-organcoat', label: "Organ-grinder's coat", about: 'Short sleeves, gold frogs across the breast and a tassel on each shoulder. It plays for coins.', slot: 'body', for: BOTH,
    channels: { cloth: { kind: 'felt', color: '#2f5d6b' }, gold: { kind: 'braid', color: '#dcb04a' }, trim: { kind: 'felt', color: '#c2402f' }, brass: BRASS },
    build(k) {
      const r = k.need('girth').r, t = stuff(k), c = wrap(k, 'cloth', middle(k, 0.24, 1.1), { half: (f) => lerp(128, 168, smoothstep(0, 0.42, f)), off: t * 0.8, thick: t, hem: 'trim', lift: (f, d) => 0.14 * r * (1 - smoothstep(0, 0.4, f)) * (0.6 + 0.4 * Math.cos((d / 180) * Math.PI * 6)) });
      // cords from edge to edge over the breast, a loop at each end and a toggle between
      for (let i = 0; i < 4; i++) {
        const f = 0.45 + i * 0.13, w = 26 - 2 * i, over = Array.from({ length: 9 }, (_, j) => { const d = 168 + (j / 8) * 24, q = c.at(f, d > 180 ? -(360 - d) : d, t * 0.5); return q; });
        for (const x of [1, -1]) braid(k, 'gold', [0, 0.25, 0.5, 0.75, 1, 1.05, 0.85, 0.7].map((a, j) => c.at(f + (j > 4 ? [0.03, 0.045, 0.012][j - 5] : 0), x * (167 - w * a), t * 0.35)), t * 0.36);
        braid(k, 'gold', over, t * 0.36);
        button(k, 'brass', { ...c.at(f, 167, t * 0.8) }, r * 0.05);
      }
      sleeves(k, 'cloth', 0, 0.92, { off: t, thick: t, hem: 'trim', edge: t * 0.9 });
      sleeves(k, 'gold', 0.72, 0.8, { off: t * 2.1, thick: t * 0.25 });
      stand(k, 'trim', 'gold', c, { half: 168, high: k.need('neck').r * 0.36, thick: t });
      k.sides((x, side) => {
        // an epaulette: a pad on the shoulder with a fringe
        const S = v(k.j(side + 'UpperArm')), B = v(k.j(side + 'Blade')), o = k.flesh.onto(S.clone().lerp(B, 0.35).add(new Vector3(x * r * 0.4, r * 0.7, 0))), skin = k.skinAt(o.p), n = o.n.clone().lerp(new Vector3(x * 0.5, 1, 0), 0.4).normalize(), m = facing(o.p.clone().addScaledVector(n, t * 2.2), n, [r * 0.26, r * 0.26, t * 0.9]);
        ball(k.sink('trim'), m, skin, { rows: 6, cols: 16 });
        const rim = Array.from({ length: 18 }, (_, i) => new Vector3(Math.cos((i / 18) * Math.PI * 2), Math.sin((i / 18) * Math.PI * 2), 0).applyMatrix4(m)), mid = new Vector3().setFromMatrixPosition(m);
        sweep(k.sink('gold'), rim, t * 0.45, skin, { closed: true, cols: 6 });
        rim.forEach((p) => { const d = p.clone().sub(mid).normalize(); if (d.x * x > -0.35) k.lock(p, d.multiplyScalar(0.5).add(new Vector3(0, -1, 0)), { len: r * 0.26, wide: r * 0.05, thick: 0.6, skin, sink: 'gold', points: 3, belly: 0.7 }); });
      });
      flat(k);
    },
  },
  {
    id: 'monkey-nappy', label: 'Nappy', about: 'White and well padded, closed with a big pin.', slot: 'body', for: BOTH,
    channels: { cloth: { kind: 'cloth', color: '#f3f0e8' }, hem: { kind: 'knit', color: '#a9cfe0' }, pin: { kind: 'metal', color: '#c6ccd2' }, head: { kind: 'plastic', color: '#e88aa0' } },
    build(k) {
      const r = k.need('girth').r, t = stuff(k) * 1.4, H = v(k.j('Hips')), L = v(k.j('Loin')), B = v(k.j('Body')), line: V3[] = [[0, H.y - r * 0.1, H.z - r * 0.34], [0, H.y - r * 0.12, H.z], [0, lerp(L.y, B.y, 0.15) - r * 0.2, lerp(L.z, B.z, 0.15)]];
      const c = wrap(k, 'cloth', line, { half: () => 180, off: t * 0.8, thick: t, hem: 'hem', edge: t * 0.5, rows: 10, lift: (f, d) => t * (0.5 * Math.sin(Math.PI * f) + 0.35 * Math.sin(Math.PI * f) * Math.cos((d / 180) * Math.PI * 11)) }), end = v(line[0]), seat = c.grid[0];
      // the seat of it, round behind
      const R = 5, C = seat.length - 1, P = new Float32Array((R + 1) * (C + 1) * 3), Q = new Float32Array(P.length), skins: ReturnType<Kit['skinAt']>[][] = [], far = seat.map((q) => q.distanceTo(end)), big = Math.min(...far);
      for (let i = 0; i <= R; i++) {
        const a = (i / R) * 1.5;
        skins.push([]);
        seat.forEach((q, j) => { const d = q.clone().sub(end).normalize(), w = d.clone().multiplyScalar(Math.cos(a)).add(new Vector3(0, 0, -Math.sin(a))), hit = k.flesh.hit(end, w, 1, true), l = lerp(far[j], Math.min(big * 1.05, (hit ? hit.distanceTo(end) : big) + t * 0.6), smoothstep(0, 0.35, i / R)), p = end.clone().addScaledVector(w, l + t * smoothstep(0, 0.2, i / R)); if (i === 0) p.copy(q).addScaledVector(c.nor[0][j], t * 1.4); P.set([p.x, p.y, p.z], (i * (C + 1) + j) * 3); Q.set([w.x, w.y, w.z], (i * (C + 1) + j) * 3); skins[i].push(k.trunkAt(p)); });
      }
      addGrid(k.sink('cloth'), R + 1, C + 1, P, (i, j) => skins[i][j], { hint: Q });
      // the flap over the belly, and the pin through it
      braid(k, 'hem', [176, 150, 124, 104].map((d, i) => c.at(0.94 - 0.2 * i, d, t * 0.2)), t * 0.3);
      braid(k, 'hem', [184, 210, 236, 256].map((d, i) => c.at(0.94 - 0.2 * i, d - 360, t * 0.2)), t * 0.3);
      for (const x of [1, -1]) { const q = [-1, 0, 1].map((i) => c.at(0.74, x * (132 + 11 * i), t * 0.7)); braid(k, 'pin', q, t * 0.2); braid(k, 'pin', q.map((e, i) => ({ ...e, p: c.at(0.84 - 0.02 * i, x * (121 + 11 * i), t * 0.6).p })), t * 0.17); ball(k.sink('head'), facing(q[2].p, q[2].n, [r * 0.085, r * 0.1, r * 0.05]), q[2].skin, { rows: 5, cols: 10 }); }
      const out = Array.from({ length: P.length / 3 }, (_, i) => new Vector3(Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]));
      laid(k, out.map((n, i) => new Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).addScaledVector(n, -1.6 * t)), out);
      flat(k);
    },
  },
  {
    id: 'monkey-harness', label: 'Space harness', about: 'A padded white suit with air on its back, two hoses and more buttons than it needs.', slot: 'body', for: BOTH,
    channels: { suit: { kind: 'cloth', color: '#e9e7e0' }, band: { kind: 'rubber', color: '#d9672c' }, box: { kind: 'plastic', color: '#c3c7cc' }, hose: { kind: 'rubber', color: '#4a4d55' }, metal: STEEL, lamp: { kind: 'glow', color: '#7de06a' }, red: { kind: 'glow', color: '#ff5a43' } },
    build(k) {
      const r = k.need('girth').r, t = stuff(k) * 1.45, puff = (f: number) => 0.55 * t * Math.abs(Math.sin(f * Math.PI * 5)), c = wrap(k, 'suit', middle(k, 0.2, 1.1), { half: () => 179.5, off: t * 0.7, thick: t, hem: 'band', edge: t * 0.62, rows: 30, lift: puff });
      for (const f of [0.2, 0.4, 0.6, 0.8]) braid(k, 'box', Array.from({ length: 32 }, (_, i) => c.at(f, -178 + i * 11.5, -t * 0.1)), t * 0.16, true);
      sleeves(k, 'suit', 0, 0.98, { off: (f) => t * (0.9 + 0.35 * Math.abs(Math.sin(f * Math.PI * 3))), thick: t, hem: 'band', edge: t * 0.62 });
      // the pack: a box with rounded edges between the shoulders, two bottles in it
      const b = c.at(0.62, 0), s = b.skin, n = b.n.clone(), M = new Matrix4().makeBasis(new Vector3(1, 0, 0), n, new Vector3(1, 0, 0).cross(n)), P = (x: number, y: number, w: number) => b.p.clone().add(new Vector3(x * r, y * r, w * r).applyMatrix4(M)), sq = (p: Vector3) => { for (const a of ['x', 'y', 'z'] as const) p[a] = Math.sign(p[a]) * Math.pow(Math.abs(p[a]), 0.42); };
      ball(k.sink('box'), M.clone().scale(new Vector3(r * 0.56, r * 0.26, r * 0.62)).setPosition(P(0, 0.16, 0)), s, { rows: 12, cols: 24, warp: sq });
      for (const x of [-0.25, 0.25]) { sweep(k.sink('metal'), [-0.52, -0.46, -0.3, 0, 0.3, 0.46, 0.52].map((w) => P(x, 0.42, w)), (f) => r * [0.05, 0.13, 0.17, 0.17, 0.17, 0.13, 0.05][Math.round(f * 6)], s, { cols: 12, caps: true }); for (const w of [-0.2, 0.2]) k.cord('band', [P(x - 0.19, 0.36, w), P(x - 0.12, 0.56, w), P(x, 0.61, w), P(x + 0.12, 0.56, w), P(x + 0.19, 0.36, w)], r * 0.028, s, { cols: 6 }); }
      k.bead('red', P(0, 0.44, 0.5), r * 0.05, s);
      // hoses over the shoulders to the box on the breast
      const g = c.at(0.7, 180, t * 0.4), G = facing(g.p, g.n), at = (x: number, y: number, w: number) => new Vector3(x * r, y * r, w * r).applyMatrix4(G);
      ball(k.sink('box'), G.clone().scale(new Vector3(r * 0.36, r * 0.24, r * 0.12)), g.skin, { rows: 10, cols: 20, warp: sq });
      [['lamp', -0.2], ['red', 0], ['metal', 0.2]].forEach(([ch, x]) => k.bead(ch as string, at(x as number, 0.1, 0.12), r * 0.045, g.skin, { rows: 5, cols: 8 }));
      k.cord('hose', [at(-0.2, -0.08, 0.125), at(0, -0.1, 0.13), at(0.2, -0.08, 0.125)], r * 0.022, g.skin, { cols: 5 });
      for (const x of [1, -1]) {
        const way = [30, 52, 78, 106, 134, 160].map((d, i) => c.at([0.72, 0.86, 0.93, 0.93, 0.86, 0.74][i], x * d, t * 0.8));
        braid(k, 'hose', Array.from({ length: 26 }, (_, i) => { const f = (i / 25) * 5, a = Math.min(4, Math.floor(f)); return { p: curve(way.map((q) => q.p))(i / 25), skin: way[a + (f - a > 0.5 ? 1 : 0)].skin }; }), r * 0.05);
      }
      flat(k);
    },
  },
  {
    id: 'monkey-bananabelt', label: 'Banana belt', about: 'Eight rounds, peeled as needed.', slot: 'body', for: BOTH,
    channels: { strap: HIDE, metal: BRASS, banana: { kind: 'plastic', color: '#f0c62f' }, stalk: { kind: 'leather', color: '#6d5a24' } },
    build(k) {
      const r = k.need('girth').r, t = stuff(k), big = memos.get(k.skel)?.knuckles === false ? 1.35 : 1, line = middle(k, 0.2, 0.75), c = curve(line.map(v)), p = c(0.35), belt = k.strap('strap', p, [0, 0, 1], { wide: r * 0.22, thick: t, off: t * 0.8, cols: 36 }), n = belt.length;
      for (const d of [42, 72, 102, 134, 226, 258, 288, 318]) {
        const q = belt[Math.round((d / 360) * n) % n], s = k.trunkAt(q.p), x = q.n.clone().cross(new Vector3(0, 0, 1)).normalize(), at = q.p.clone().addScaledVector(q.n, r * 0.09);
        banana(k, at.clone().add(new Vector3(0, 0, r * 0.3 * big)), new Vector3(0, 0, -1), q.n, r * 0.72 * big, s);
        // the loop it sits in
        k.cord('strap', [at.clone().addScaledVector(x, -r * 0.16).addScaledVector(q.n, -r * 0.1), at.clone().addScaledVector(x, -r * 0.13).addScaledVector(q.n, r * 0.16), at.clone().addScaledVector(q.n, r * 0.25), at.clone().addScaledVector(x, r * 0.13).addScaledVector(q.n, r * 0.16), at.clone().addScaledVector(x, r * 0.16).addScaledVector(q.n, -r * 0.1)], [r * 0.03, r * 0.075], s, { cols: 6, up: new Vector3(0, 0, 1) });
      }
      const b = belt[n >> 1];
      buckle(k, 'metal', b, r * 0.3, new Vector3(1, 0, 0), k.trunkAt(b.p));
    },
  },
  {
    id: 'gorilla-belt', label: "Champion's belt", about: 'More gold than leather. Nobody has asked for it back.', slot: 'body', for: BOTH,
    channels: { strap: { kind: 'leather', color: '#2a2228' }, gold: { kind: 'metal', color: '#e2b73f' }, gem: { kind: 'plastic', color: '#c8283c' }, trim: { kind: 'metal', color: '#c4c8ce' } },
    build(k) {
      const r = k.need('girth').r, t = stuff(k), c = curve(middle(k, 0.2, 0.75).map(v)), p = c(0.4), wide = r * 0.42, belt = k.strap('strap', p, [0, 0, 1], { wide, thick: t, off: t * 0.8, cols: 40 }), n = belt.length, plate = (d: number, w: number, h: number) => {
        // a plate laid on the strap, a raised rim round it, a stone in the middle and rays from it
        const q = belt[Math.round((d / 360) * n) % n], s = k.trunkAt(q.p), m = facing(q.p.clone().addScaledVector(q.n, t * 0.3), q.n), bend = (x: number, y: number, z: number) => new Vector3(x * w, y * h, z * t - 0.42 * ((x * w) ** 2) / r).applyMatrix4(m), shape = (a: number) => 1 + 0.07 * Math.cos(a * 8);
        sheet(k.sink('gold'), 5, 32, (u, f, o) => { const a = u * Math.PI * 2, e = f * shape(a); o.copy(bend(Math.cos(a) * e, Math.sin(a) * e, 1.5 - 0.5 * f)); }, () => s, q.n, true);
        sweep(k.sink('trim'), Array.from({ length: 32 }, (_, i) => { const a = (i / 32) * Math.PI * 2; return bend(Math.cos(a) * shape(a), Math.sin(a) * shape(a), 0.8); }), t * 0.8, s, { closed: true, cols: 6 });
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39; k.cord('trim', [bend(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 2), bend(Math.cos(a) * 0.58, Math.sin(a) * 0.58, 1.9), bend(Math.cos(a) * 0.8, Math.sin(a) * 0.8, 1.6)], t * 0.32, s, { cols: 5 }); }
        ball(k.sink('gem'), facing(bend(0, 0, 1.8), q.n, [h * 0.27, h * 0.27, t * 1.4]), s, { rows: 6, cols: 14 });
      };
      plate(180, r * 0.42, r * 0.36);
      plate(112, r * 0.22, r * 0.25);
      plate(248, r * 0.22, r * 0.25);
      plate(62, r * 0.15, r * 0.19);
      plate(298, r * 0.15, r * 0.19);
      const b = belt[0];
      buckle(k, 'trim', b, r * 0.34, new Vector3(1, 0, 0), k.trunkAt(b.p));
    },
  },
  {
    id: 'monkey-backpack', label: 'Little backpack', about: 'Room for a map, a rope and a great many nuts.', slot: 'back', for: BOTH,
    channels: { canvas: { kind: 'cloth', color: '#6f8a4c' }, flap: { kind: 'cloth', color: '#4f6637' }, strap: HIDE, metal: BRASS, roll: { kind: 'stripe', color: '#b8552f' } },
    build(k) {
      const g = k.need('girth').r, r = g * lerp(1.45, 1, smoothstep(0.08, 0.16, g)), line = curve(middle(k, 0.3, 1).map(v)), c = line(0.62), top = k.flesh.hit(c, [0, 1, 0], 2, true)!, o = k.flesh.onto(top, true), n = o.n.setX(0).normalize(), z = new Vector3(1, 0, 0).cross(n).normalize(), s = k.trunkAt(top), M = new Matrix4().makeBasis(new Vector3(1, 0, 0), n, z), P = (x: number, y: number, w: number) => top.clone().add(new Vector3(x * r, y * r, w * r).applyMatrix4(M)), sq = (e: number) => (p: Vector3) => { for (const a of ['x', 'y', 'z'] as const) p[a] = Math.sign(p[a]) * Math.pow(Math.abs(p[a]), e); }, B = (ch: string, at: V3, size: V3, e = 0.5) => ball(k.sink(ch), M.clone().scale(new Vector3(...size).multiplyScalar(r)).setPosition(P(...at)), s, { rows: 12, cols: 22, warp: sq(e) });
      k.press(Array.from({ length: 49 }, (_, i) => P((i % 7) * 0.18 - 0.54, 0.02, Math.floor(i / 7) * 0.2 - 0.6)), r * 0.24);
      B('canvas', [0, 0.32, -0.04], [0.5, 0.36, 0.56]);
      B('canvas', [0, 0.62, -0.2], [0.34, 0.16, 0.3]);
      B('flap', [0, 0.36, 0.3], [0.53, 0.39, 0.26], 0.55);
      B('flap', [0, 0.72, -0.12], [0.36, 0.09, 0.2], 0.55);
      // two straps with buckles hold the flap, and one the pocket
      for (const x of [-0.27, 0.27]) { k.cord('strap', [P(x, 0.62, 0.5), P(x, 0.77, 0.3), P(x, 0.75, 0.02), P(x, 0.72, -0.08)], [r * 0.014, r * 0.05], s, { cols: 6, up: new Vector3(1, 0, 0) }); buckle(k, 'metal', { p: P(x, 0.78, 0.1), n }, r * 0.14, z, s); }
      buckle(k, 'metal', { p: P(0, 0.83, -0.16), n }, r * 0.13, z, s);
      // a blanket rolled up on top, towards the head
      sweep(k.sink('roll'), [-0.62, -0.6, -0.3, 0, 0.3, 0.6, 0.62].map((x) => P(x, 0.34, 0.66)), (f) => r * [0.09, 0.17, 0.18, 0.18, 0.18, 0.17, 0.09][Math.round(f * 6)], s, { cols: 14, caps: true });
      for (const x of [-0.36, 0.36]) sweep(k.sink('strap'), Array.from({ length: 16 }, (_, i) => P(x, 0.34 + 0.2 * Math.sin((i / 16) * Math.PI * 2), 0.66 + 0.2 * Math.cos((i / 16) * Math.PI * 2))), () => [r * 0.02, r * 0.045], s, { closed: true, cols: 6, up: new Vector3(1, 0, 0) });
      // and one round each arm: over the shoulder, down the breast, back under the armpit
      k.sides((x, side) => {
        const S = v(k.j(side + 'UpperArm')), X = Math.abs(S.x), at = (px: number, y: number, w: number) => k.flesh.onto([x * px, S.y + y * g, S.z + w * g], true).p, way = curve([P(x * 0.34, 0.2, 0.56), at(X * 0.62, 0.85, 0.1), at(X * 0.72, 0.3, 0.62), at(X * 0.7, -0.35, 0.52), at(X * 0.72, -0.75, 0.02), at(X * 0.85, -0.6, -0.5), at(X * 0.9, -0.05, -0.8), P(x * 0.44, 0.16, -0.42)]);
        // (on the skin all the way, not only where the line was laid down)
        const pts = Array.from({ length: 25 }, (_, i) => { const p = way(i / 24); if (i === 0 || i === 24) return p; const q = k.flesh.onto(p, true); return p.sub(q.p).dot(q.n) > g * 0.07 ? p.add(q.p) : q.p.addScaledVector(q.n, g * 0.07); });
        k.press(pts, g * 0.24);
        k.cord('strap', pts, [r * 0.026, r * 0.075], (p) => k.trunkAt(p), { cols: 6, up: new Vector3(x, 0.2, 0) });
        const b = pts[10], q = k.flesh.onto(b, true);
        buckle(k, 'metal', { p: b.clone().addScaledVector(q.n, r * 0.02), n: q.n }, r * 0.17, new Vector3(0, 1, 0), k.trunkAt(b));
      });
    },
  },
  {
    id: 'monkey-cymbals', label: 'Cymbals', about: 'One in each hand. Made for Clap; everywhere else merely loud.', slot: 'feet', for: BOTH,
    channels: { brass: { kind: 'metal', color: '#dcb04c' }, strap: { kind: 'leather', color: '#8c2f2a' } },
    build(k) {
      const { F, r, w } = fit(k), R = Math.max(F, w * 1.9) * 1.15;
      k.sides((_x, side) => {
        const [px, , pz] = k.j(side + 'Paw'), s = k.skel.skin({ [side + 'Hand']: 0.5, [side + 'Paw']: 0.5 }), m = new Matrix4().setPosition(px, 0, pz + F * 0.12), y = r * 0.32;
        for (const [d, up] of [[0, 1], [-r * 0.16, -1]]) lathe(k.sink('brass'), [[1, 0], [0.8, 0.12], [0.62, 0.17], [0.44, 0.2], [0.36, 0.42], [0.22, 0.6], [0.001, 0.66]].slice(up > 0 ? 0 : 0).map(([q, h]) => [q * R, y + h * r * 0.7 + d]), m, s, { cols: 32, flip: up < 0 });
        for (const q of [1, 0.84, 0.68, 0.54]) sweep(k.sink('brass'), Array.from({ length: 30 }, (_, i) => new Vector3(Math.cos((i / 30) * Math.PI * 2) * q * R, y + r * (q === 1 ? 0 : 0.7 * (0.2 - 0.17 * (q - 0.44) / 0.4)), Math.sin((i / 30) * Math.PI * 2) * q * R).applyMatrix4(m)), r * (q === 1 ? 0.11 : 0.045), s, { closed: true, cols: 5 });
        // the loop over the back of the hand
        const h = r * 3.3;
        k.cord('strap', [new Vector3(px - w * 1.12, r * 0.6, pz - F * 0.1), new Vector3(px - w * 1.1, h * 0.62, pz - F * 0.12), new Vector3(px - w * 0.5, h, pz - F * 0.14), new Vector3(px + w * 0.5, h, pz - F * 0.14), new Vector3(px + w * 1.1, h * 0.62, pz - F * 0.12), new Vector3(px + w * 1.12, r * 0.6, pz - F * 0.1)], [r * 0.22, r * 0.75], s, { cols: 6, up: new Vector3(0, 0, 1) });
      });
    },
  },
  {
    id: 'gorilla-gloves', label: 'Boxing gloves', about: 'Laced and padded. The trees are glad of them.', slot: 'feet', for: BOTH,
    channels: { leather: { kind: 'leather', color: '#c22f2a' }, cuff: { kind: 'leather', color: '#f0ebe0' }, lace: { kind: 'braid', color: '#f0ebe0' } },
    build(k) {
      const { F, r, w } = fit(k);
      k.sides((x, side) => {
        const [W, P, T, E, B] = ['Hand', 'Paw', 'Thumb', 'Thumb2', 'Fingers'].map((n) => v(k.j(side + n))), el = v(k.j(side + 'Forearm')), H = r * 2.5;
        // the fingers are a fist in it: they are drawn in to where they fold, and the thumb into its own piece
        const named = (...n: string[]) => new Set(n.map((q) => k.skel.names.indexOf(side + q))), into: [Set<number>, Vector3, number][] = [[named('Fingers', 'Index'), B, 0.3], [named('Thumb2'), E, 0.45]];
        if (k.fur) for (const s of k.fur.sinks.values()) for (let i = 0; i < s.si.length / 4; i++) for (const [set, to, by] of into) if ([0, 1, 2, 3].reduce((n, j) => n + (set.has(s.si[i * 4 + j]) ? s.sw[i * 4 + j] : 0), 0) > 0.5) [to.x, to.y, to.z].forEach((c, j) => { s.pos[i * 3 + j] = c + (s.pos[i * 3 + j] - c) * by; });
        // three pieces, each as stiff as padding is: one that bent at the wrist and the knuckles would fold inside out there
        const tall = H * 1.28, up1 = W.clone().lerp(el, 0.22), mid = W.clone().lerp(P, 0.55), z0 = lerp(W.z, P.z, 0.45), z1 = B.z + tall * 0.85, square = (q: Vector3) => { for (const a of ['x', 'y', 'z'] as const) q[a] = Math.sign(q[a]) * Math.pow(Math.abs(q[a]), 0.78); }, hand = k.on(side + 'Hand');
        sweep(k.sink('leather'), [W.clone().lerp(el, 0.06), W.clone().lerp(el, 0.03), W], w * 1.12, hand, { cols: 18, caps: true });
        k.bead('leather', W, [w * 1.16, w * 1.16, w * 1.16], hand, { rows: 10, cols: 18 });
        k.bead('leather', mid, [w * 1.24, Math.max(w * 1.1, mid.y * 0.97), W.distanceTo(P) * 0.6], hand, { rows: 10, cols: 18 });
        ball(k.sink('leather'), new Matrix4().makeScale(w * 1.55, tall * 0.98, (z1 - z0) / 2).setPosition(P.x, tall * 0.98, (z0 + z1) / 2), k.on(side + 'Paw'), { rows: 14, cols: 22, warp: square });
        // nothing of the hand is thicker than the leather over it
        const line = [up1, W, mid, P, B], wide = [1.02 * w, 1.12 * w, 1.1 * w, tall, 0.9 * tall], palm = named('Hand', 'Paw', 'Fingers', 'Index', 'Thumb', 'Forearm', 'Twist'), at = new Vector3(), q = new Vector3(), way = up1.clone().sub(W);
        if (k.fur) for (const s of k.fur.sinks.values()) for (let i = 0; i < s.si.length / 4; i++) if ([0, 1, 2, 3].reduce((n, j) => n + (palm.has(s.si[i * 4 + j]) ? s.sw[i * 4 + j] : 0), 0) > 0.5) {
          let far = Infinity, most = 0;
          at.fromArray(s.pos, i * 3);
          if (at.clone().sub(W).dot(way) > way.lengthSq()) continue;
          for (let j = 0; j < 4; j++) { const d = line[j + 1].clone().sub(line[j]), t = Math.min(1, Math.max(0, at.clone().sub(line[j]).dot(d) / d.lengthSq())), c = line[j].clone().addScaledVector(d, t), l = c.distanceTo(at); if (l < far) (far = l), q.copy(c), (most = 0.6 * lerp(wide[j], wide[j + 1], t)); }
          if (far > most) at.sub(q).multiplyScalar(most / far).add(q).toArray(s.pos, i * 3);
        }
        // the thumb, sewn to it
        const d = E.clone().sub(T).normalize(), th = [T.clone().addScaledVector(d, -r * 0.6), T.clone().lerp(E, 0.6), E.clone(), E.clone().addScaledVector(d, F * 0.22), E.clone().addScaledVector(d, F * 0.36)];
        th.forEach((p) => { p.y = Math.max(p.y, r * 2); });
        sweep(k.sink('leather'), th, (f) => r * [1.8, 2.1, 2.2, 2, 1][Math.round(f * 4)], (_p, f) => k.on(side + (f < 0.4 ? 'Thumb' : 'Thumb2')), { cols: 12, caps: true });
        // the cuff, its lacing on the outside
        const a = W.clone().lerp(el, -0.02), b = W.clone().lerp(el, 0.27), s = k.skinAt(W), c = Math.max(w * 0.98, (k.flesh.hit(b, [x, 0, 0], 1)?.distanceTo(b) ?? w) + r * 0.6), up = new Vector3(0, 0, 1), pts = [0, 0.25, 0.5, 0.75, 1].map((f) => a.clone().lerp(b, f));
        sweep(k.sink('cuff'), pts, (f) => lerp(w * 1.02, c, f), s, { cols: 18, up });
        const n = b.clone().sub(a).normalize(), q1 = new Vector3().crossVectors(n, up).normalize(), q2 = new Vector3().crossVectors(q1, n), round = Array.from({ length: 18 }, (_, i) => q1.clone().multiplyScalar(Math.cos((i / 9) * Math.PI)).addScaledVector(q2, Math.sin((i / 9) * Math.PI)));
        for (const f of [0, 0.25, 0.5, 0.75, 1]) laid(k, round.map((d) => a.clone().lerp(b, f).addScaledVector(d, lerp(w * 1.02, c, f) * 0.92)), round);
        sweep(k.sink('leather'), round.map((d) => b.clone().addScaledVector(d, c)), r * 0.4, s, { closed: true, cols: 6 });
        for (let i = 0; i < 4; i++) { const q = a.clone().lerp(b, 0.18 + i * 0.2), R = lerp(w * 1.02, c, 0.18 + i * 0.2) + r * 0.1; k.cord('leather', [q.clone().add(new Vector3(x * R * 0.88, 0, R * 0.48)), q.clone().add(new Vector3(x * R, r * 0.5, 0)), q.clone().add(new Vector3(x * R * 0.88, 0, -R * 0.48))], r * 0.17, s, { cols: 5 }); }
      });
      flat(k, w * 1.3);
    },
  },
  {
    id: 'monkey-banana', label: 'A banana in its hand', about: 'Half peeled. Made for the clip that eats it.', slot: 'feet', for: BOTH,
    channels: { banana: { kind: 'plastic', color: '#f0c62f' }, stalk: { kind: 'leather', color: '#6d5a24' }, flesh: { kind: 'cloth', color: '#f7ecc4' } },
    build(k) {
      const { F, r } = fit(k), P = v(k.j('LeftPaw')), s = k.skel.skin({ LeftHand: 0.35, LeftPaw: 0.65 }), L = F * 2, c = P.clone().add(new Vector3(0, -r * 0.7, F * 0.36)), at = (f: number) => c.clone().add(new Vector3(-L * (f - 0.28), -r * 0.4 - L * 0.16 * Math.sin(f * Math.PI), 0)), th = [0.05, 0.1, 0.125, 0.13, 0.125], tip = [0.115, 0.115, 0.1, 0.075, 0.03];
      sweep(k.sink('banana'), [0, 0.14, 0.28, 0.42, 0.54].map(at), (f) => th[Math.round(f * 4)] * L, s, { cols: 6, caps: true });
      sweep(k.sink('stalk'), [at(-0.14), at(-0.05), at(0.02)], 0.04 * L, s, { cols: 6, caps: true });
      sweep(k.sink('flesh'), [0.5, 0.66, 0.8, 0.92, 1].map(at), (f) => tip[Math.round(f * 4)] * L, s, { cols: 9, caps: true });
      // four strips of its peel hang down over the hand
      const b = at(0.54);
      for (let i = 0; i < 4; i++) { const q = (i / 4) * Math.PI * 2 + 0.5, d = new Vector3(0.1, Math.cos(q), Math.sin(q)), e = [b.clone().addScaledVector(d, 0.1 * L), b.clone().addScaledVector(d, 0.24 * L).add(new Vector3(-0.07 * L, 0, 0)), b.clone().addScaledVector(d, 0.36 * L).add(new Vector3(0.02 * L, 0, 0)), b.clone().addScaledVector(d, 0.4 * L).add(new Vector3(0.18 * L, 0, 0))]; sweep(k.sink('banana'), e, (f) => [0.012 * L, lerp(0.075, 0.018, f) * L], s, { cols: 6, caps: true, up: new Vector3(1, 0, 0) }); }
    },
  },
);
