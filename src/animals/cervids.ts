import { fights } from './clips/fight';
import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, Sink, sweep } from '../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe } from '../core/prims';
import { carried, graze, QUADRUPED } from './clips/quadruped';
import { Gait, gaitTime, stride } from './gait';
import { curve, Kit } from './kit';
import { APose, blinks, hold, keys, LegPose, ramp, ring, wave } from './pose';
import { quadruped, QuadJoints, shaped, Skel, V3, YZ } from './skel';
import type { AnimalClip, ClipContext, ClipKind } from './types';
import { backLine } from './wear';

/** What deer and antelopes have in common: a light body on dry legs, a neck carried up, a wedge of a head with something on it, and how all that goes. */
export const DEG = Math.PI / 180;

// ---- the frame ------------------------------------------------------------------------------------------------------------------------------------
/** The proportions of one of them, worked out from its sliders. All but `hang` and `lean` are factors, 1 a red deer hind. */
export interface Look {
  legs: number; trunk: number; neck: number; tail: number;
  /** The head: its size, how steeply it hangs (degrees), how long its muzzle is, how far that droops over (0), how wide it is, how bowed its profile (0; under 0 dished). */
  head: number; hang: number; long: number; droop: number; snout: number; roman: number;
  /** The neck turned up (over 0) or down about its root, degrees; how thick it is. */
  lean: number; throat: number;
  /** The trunk: how wide, how deep before, how full behind; a hump on the withers and a rump over the back (reference units). */
  bulk: number; deep: number; belly: number; hump: number; croup: number;
  /** How thick its bones are, and how broad its hooves. */
  bone: number; hoof: number;
  /** The ears, and how high they are held (1 up, 0 level to the sides, as under antlers); the eyes. */
  ears: number; perk: number; eyes: number;
}
export const LOOK: Look = { legs: 1, trunk: 1, neck: 1, tail: 1, head: 1, hang: 36, long: 1, droop: 0, snout: 1, roman: 0, lean: 0, throat: 1, bulk: 1, deep: 1, belly: 1, hump: 0, croup: 0, bone: 1, hoof: 1, ears: 1, perk: 1, eyes: 1 };

/** A place of the head: to the side, off it (to the forehead), along it (from the poll to the lips). Its size is in it; the muzzle's length and droop too. */
export type OnHead = (x: number, b: number, a: number) => V3;
const reach = (a: number, long: number): number => (a > 0.13 ? 0.13 + (a - 0.13) * long : a);
const sag = (a: number, droop: number): number => droop * 0.05 * Math.pow(Math.max(0, a - 0.15) / 0.14, 1.6);
export const headOf = (s: Skel, l: Look): OnHead => {
  const j = s.j('Head'), S = Math.sin(l.hang * DEG), C = Math.cos(l.hang * DEG);
  return (x, b, a) => { const v = reach(a, l.long), w = b - sag(a, l.droop); return [j[0] + x * l.head, j[1] + (w * C - v * S) * l.head, j[2] + (w * S + v * C) * l.head]; };
};
/** The way back, for the paint: [off it, along it]. */
export const headBack = (s: Skel, l: Look): ((y: number, z: number) => [number, number]) => {
  const j = s.j('Head'), S = Math.sin(l.hang * DEG), C = Math.cos(l.hang * DEG);
  return (y, z) => { const dy = (y - j[1]) / l.head, dz = (z - j[2]) / l.head, v = dz * C - dy * S, a = v > 0.13 ? 0.13 + (v - 0.13) / l.long : v; return [dy * C + dz * S + sag(a, l.droop), a]; };
};
/** Directions of the head: along it, and off it. */
export const headWays = (l: Look): { along: Vector3; up: Vector3 } => { const S = Math.sin(l.hang * DEG), C = Math.cos(l.hang * DEG); return { along: new Vector3(0, -S, C), up: new Vector3(0, C, S) }; };

export type Joints = Omit<QuadJoints, 'jaw' | 'eye' | 'ear'>;
/** Where the eye is on the head, and the root, the middle and the tip of an ear (to its size, from the root: out, up, ahead). */
export const EYE: V3 = [0.0335, 0.0245, 0.096];
export const EAR = { root: [0.032, 0.026, 0.004] as V3, mid: [0.058, 0.05, -0.022] as V3, tip: [0.118, 0.106, -0.04] as V3 };
const earAt = ([x, y, z]: V3, l: Look): V3 => { const q = (1 - l.perk) * -36 * DEG, c = Math.cos(q), s = Math.sin(q); return [(x * c - y * s) * l.ears, (x * s + y * c) * l.ears, z * l.ears]; };
export function graceful(J: Joints, l: Look): Skel {
  const [ny, nz] = J.neck[0], S = Math.sin(l.lean * DEG), C = Math.cos(l.lean * DEG), R = ([y, z]: YZ): YZ => { const a = y - ny, b = z - nz; return [ny + a * C + b * S, nz + b * C - a * S]; };
  const head = R(J.head), hs = Math.sin(l.hang * DEG), hc = Math.cos(l.hang * DEG), P: OnHead = (x, b, a) => [x, head[0] + b * hc - a * hs, head[1] + b * hs + a * hc], at = (p: V3): YZ => [p[1], p[2]];
  const e = P(...EYE), r = P(...EAR.root), ear = [r, ...[EAR.mid, EAR.tip].map((p): V3 => { const [x, y, z] = earAt(p, l); return [r[0] + x, r[1] + y, r[2] + z]; })];
  const s = quadruped(shaped({ ...J, tail: J.tail.map(([y, z]) => [y, J.tail[0][1] + (z - J.tail[0][1]) / Math.pow(clamp(l.tail, 0.35, 1.7), 0.85)]), neck: J.neck.map(R), head, jaw: at(P(0, -0.024, 0.062)), eye: e, ear }, { legs: l.legs, trunk: l.trunk, neck: l.neck, tail: l.tail, head: l.head, wide: 0.55 + 0.45 * l.bulk }));
  for (const [n, up] of [['Hoof', 'Paw'], ['HindHoof', 'Toe']]) { const [x, , z] = s.j('Left' + up); s.pair(n, up, [x, 0.036, z + 0.026]); }
  return s;
}

// ---- the body -------------------------------------------------------------------------------------------------------------------------------------
const between = (a: V3, b: V3, u: number, dz = 0, dx = 0): V3 => [lerp(a[0], b[0], u) + dx, lerp(a[1], b[1], u), lerp(a[2], b[2], u) + dz];
const looks = new WeakMap<Kit, Look>();
/** The proportions of the one that is being dressed. */
export const lookAt = (k: Kit): Look => looks.get(k)!;
/** The trunk, the neck and the four legs. */
export function frame(k: Kit, l: Look): void {
  looks.set(k, l);
  const f = k.flesh, w = l.bulk, bl = l.belly, dp = l.deep, th = l.throat;
  const [, by, bz] = k.j('Body'), [, ly, lz] = k.j('Loin'), [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest'), sh = k.j('LeftUpperArm'), P = headOf(k.skel, l), hs = l.head;
  // a narrow deep chest, a belly drawn up at the flank, a round rump that falls away to the tail
  f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.045, cap: 1.3, keys: [
    { p: [0, hy - 0.022 + l.croup * 0.5, hz - 0.055], r: [0.088 * w, 0.1 + l.croup * 0.5, 0.098] },
    { p: [0, ly - 0.022 + l.croup * 0.3, lz], r: [0.092 * w, 0.098 + l.croup * 0.3, 0.108 * (0.4 + 0.6 * bl)] },
    { p: [0, by - 0.03, bz + 0.02], r: [0.104 * w * (0.45 + 0.55 * bl), 0.11, 0.138 * (0.35 + 0.65 * bl) * (0.6 + 0.4 * dp)] },
    { p: [0, cy - 0.03, cz + 0.035], r: [0.1 * w, 0.13, 0.156 * dp] },
    { p: [0, sh[1] + 0.052, cz + 0.13], r: [0.076 * w, 0.105, 0.112 * dp] },
  ] });
  // the withers, or a hump that runs out along the back
  const hu = l.hump;
  f.ball({ part: 'trunk', at: [0, cy + 0.083 + hu * 0.36, cz + 0.035 + hu * 0.25], r: [0.03 * w + hu * 0.34, 0.036 + hu * 0.58, 0.095 + hu * 0.3], k: 0.05 });
  if (hu > 0.02) f.ball({ part: 'trunk', at: [0, cy + 0.06 + hu * 0.16, cz - 0.07], r: [0.03 * w + hu * 0.2, 0.03 + hu * 0.42, 0.1 + hu * 0.5], k: 0.05, turn: [-14, 0, 0] });
  f.both(() => f.ball({ part: 'trunk', at: [0.04 * w, hy + 0.03 + l.croup, hz - 0.04], r: [0.055 * w, 0.05, 0.095], k: 0.035 }));
  // the hip bone and the ribs show under a thin skin
  const n = [1, 2, 3, 4].map((i) => k.j(`Neck${i}`)), dy = n[1][1] - n[0][1], dz = n[1][2] - n[0][2], tw = 0.55 + 0.45 * th;
  f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Neck4', 'Head'], k: 0.05, cap: 0.5, keys: [
    { p: [0, n[0][1] - 1.0 * dy, n[0][2] - 1.0 * dz], r: [0.056 * w, 0.075, 0.08] },
    { p: [0, n[0][1] - 0.35 * dy, n[0][2] - 0.35 * dz], r: [0.064 * tw * w, 0.09, 0.105 * th] },
    { p: [0, n[0][1] + 0.3 * dy, n[0][2] + 0.3 * dz], r: [0.056 * tw, 0.075 * tw, 0.092 * th] },
    { p: [0, n[1][1], n[1][2]], r: [0.048 * tw, 0.062 * tw, 0.075 * th] },
    { p: [0, n[2][1], n[2][2]], r: [0.041 * tw, 0.051 * tw, 0.06 * th] },
    { p: [0, n[3][1], n[3][2]], r: [0.037 * lerp(1, tw, 0.7), 0.045 * lerp(1, tw, 0.7), 0.052 * lerp(1, th, 0.7)] },
    { p: P(0, -0.002, 0.004), r: [0.035 * hs, 0.038 * hs, 0.04 * hs] },
  ] });
  f.both(() => legs(k, l));
  // the breast in two halves
  f.crease([[0, sh[1] + 0.09, cz + 0.27], [0, sh[1] - 0.01, cz + 0.25], [0, sh[1] - 0.075, cz + 0.19]], 0.012, 0.008);
}
function legs(k: Kit, l: Look): void {
  const f = k.flesh, w = l.bulk, t = l.bone, d = 0.4 + 0.6 * t, ho = l.hoof;
  const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), [hp, kn, hk, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j)), at = between;
  // the pastern, given ahead of the fetlock, and what the hoof is put on
  const foot = (b: V3): { p: V3; r: number | [number, number] | [number, number, number] }[] => [
    { p: [b[0], b[1] - 0.024, b[2] + 0.011], r: [0.0135 * t, 0.0135 * d] },
    { p: [b[0], 0.044, b[2] + 0.024], r: [0.0185 * lerp(t, ho, 0.6), 0.019 * d] },
    { p: [b[0], 0.022, b[2] + 0.031], r: [0.0185 * lerp(t, ho, 0.7), 0.0205 * lerp(d, ho, 0.5)] },
  ];
  f.limb('fore', 0.035, () => {
    // the shoulder: a flat slab on the ribs, the elbow under it
    f.tube({ part: 'shoulder', bones: ['LeftBlade', 'LeftUpperArm'], k: 0.02, cap: 0.55, keys: [
      { p: [sh[0] * 0.75, sh[1] + 0.165, sh[2] - 0.105], r: [0.024 * w, 0.04] },
      { p: [sh[0] * 0.95, sh[1] + 0.075, sh[2] - 0.052], r: [0.033 * w, 0.064] },
      { p: [sh[0], sh[1] + 0.005, sh[2] - 0.02], r: [0.034 * w, 0.05] },
    ] });
    f.ball({ part: 'shoulder', bone: 'LeftUpperArm', at: [el[0] + 0.003, el[1] + 0.045, el[2] + 0.006], r: [0.036 * w, 0.062, 0.056], k: 0.026, turn: [-32, 0, 0] });
    f.tube({ part: 'foreleg', bones: ['LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw', 'LeftHoof'], k: 0.022, cap: 0.55, keys: [
      { p: [el[0] + 0.002, el[1] + 0.04, el[2] + 0.013], r: [0.031 * w, 0.046] },
      { p: at(el, wr, 0.12, 0.009), r: [0.0285 * t, 0.041 * d, 0.038 * d] },
      { p: at(el, wr, 0.38, 0.005), r: [0.0235 * t, 0.03 * d, 0.028 * d] },
      { p: at(el, wr, 0.7, 0.002), r: [0.0165 * t, 0.0195 * d] },
      { p: at(el, wr, 0.88, 0.001), r: [0.0165 * t, 0.018 * d] },
      { p: at(el, wr, 1, 0.002), r: [0.0205 * t, 0.0225 * d, 0.021 * d] },
      { p: at(wr, ba, 0.2, 0), r: [0.0145 * t, 0.0155 * d, 0.0175 * d] },
      { p: at(wr, ba, 0.6, -0.001), r: [0.012 * t, 0.0135 * d, 0.016 * d] },
      { p: ba, r: [0.0165 * t, 0.017 * d, 0.0205 * d] },
      ...foot(ba),
    ] });
  });
  f.limb('hind', 0.035, () => {
    f.ball({ part: 'haunch', bone: 'LeftThigh', at: at(hp, kn, 0.12, -0.02, -0.006), r: [0.052 * w, 0.1, 0.1], k: 0.04, turn: [-14, 0, 0] });
    f.ball({ part: 'haunch', bone: 'LeftThigh', at: at(hp, kn, 0.62, -0.034, 0.003), r: [0.048 * w, 0.098, 0.084], k: 0.04, turn: [-20, 0, 0] });
    f.ball({ part: 'haunch', bone: 'LeftThigh', at: at(hp, kn, 1.0, -0.004, 0.008), r: [0.031 * w, 0.047, 0.037], k: 0.026 });
    f.tube({ part: 'hindleg', bones: ['LeftShin', 'LeftFoot', 'LeftToe', 'LeftHindHoof'], k: 0.026, cap: 0.55, keys: [
      { p: at(kn, hk, 0.02, -0.014, 0.004), r: [0.036 * t, 0.054 * d] },
      { p: at(kn, hk, 0.34, -0.008, 0.003), r: [0.028 * t, 0.042 * d] },
      { p: at(kn, hk, 0.74, -0.002, 0.001), r: [0.0165 * t, 0.0255 * d] },
      { p: at(kn, hk, 1, 0.002, 0), r: [0.0195 * t, 0.026 * d] },
      { p: at(hk, bt, 0.22, 0), r: [0.0148 * t, 0.0185 * d, 0.019 * d] },
      { p: at(hk, bt, 0.62, -0.001), r: [0.0122 * t, 0.0145 * d, 0.0165 * d] },
      { p: bt, r: [0.0165 * t, 0.0175 * d, 0.021 * d] },
      ...foot(bt),
    ] });
    // the point of the hock, and the string that goes up from it
    f.ball({ part: 'hindleg', bone: 'LeftFoot', at: [hk[0], hk[1] + 0.012, hk[2] - 0.021], r: [0.0105 * t, 0.021, 0.0135], k: 0.013 });
  });
  // the muscles drawn in: the shoulder's edge and its ridge, the arm, the haunch, the hollow before the hock's string, the tendons of the shanks
  f.crease([[sh[0] * 0.8, sh[1] + 0.18, sh[2] - 0.175], [sh[0] + 0.005, sh[1] + 0.085, sh[2] - 0.148], [el[0] + 0.022, el[1] + 0.06, el[2] - 0.048], [el[0] + 0.03, el[1] + 0.0, el[2] - 0.042]], 0.015, 0.0065);
  f.crease([[sh[0], sh[1] + 0.135, sh[2] - 0.08], [sh[0] + 0.022, sh[1] + 0.045, sh[2] - 0.036], [sh[0] + 0.022, sh[1] - 0.02, sh[2] - 0.002]], 0.01, 0.004);
  f.crease([[sh[0] - 0.02, sh[1] + 0.13, sh[2] + 0.016], [sh[0] + 0.005, sh[1] + 0.05, sh[2] + 0.036], [sh[0] - 0.01, sh[1] - 0.04, sh[2] + 0.03]], 0.015, 0.0055);
  f.crease([[el[0] + 0.03, el[1] + 0.01, el[2] + 0.028], [el[0] + 0.024, el[1] - 0.05, el[2] + 0.024], [el[0] + 0.016, lerp(el[1], wr[1], 0.62), el[2] + 0.012]], 0.007, 0.0032);
  f.crease([[hp[0], hp[1] + 0.08, hp[2] + 0.09], [hp[0] + 0.03, hp[1] - 0.02, hp[2] + 0.088], [kn[0] + 0.026, kn[1] + 0.035, kn[2] + 0.044]], 0.014, 0.0062);
  f.crease([[hp[0] + 0.02, hp[1] + 0.05, hp[2] - 0.065], [hp[0] + 0.045, hp[1] - 0.04, hp[2] - 0.055], [hp[0] + 0.038, hp[1] - 0.115, hp[2] - 0.035], [hk[0] + 0.014, lerp(kn[1], hk[1], 0.4), lerp(kn[2], hk[2], 0.45) - 0.012]], 0.011, 0.005);
  f.crease([between(kn, hk, 0.55, -0.014, 0.014 * t), between(kn, hk, 0.92, -0.014, 0.014 * t)], 0.007, 0.0045);
  f.crease([[wr[0] + 0.012 * t, wr[1] - 0.022, wr[2] - 0.009], [ba[0] + 0.011 * t, ba[1] + 0.018, ba[2] - 0.008]], 0.0045, 0.0028);
  f.crease([[hk[0] + 0.012 * t, hk[1] - 0.018, hk[2] - 0.009], [bt[0] + 0.012 * t, bt[1] + 0.018, bt[2] - 0.008]], 0.0045, 0.0028);
  // ribs
  const [, by, bz] = k.j('Body');
  for (let i = 0; i < 4; i++) f.crease([[0.06 * w, by + 0.03, bz + 0.06 - i * 0.032], [0.104 * w, by - 0.05, bz + 0.068 - i * 0.034], [0.08 * w, by - 0.12, bz + 0.082 - i * 0.03]], 0.007, 0.0022);
}
/** The skull and the muzzle: a dry wedge, big hollows for the eyes, a small soft mouth. */
export function skull(k: Kit, l: Look): void {
  const f = k.flesh, P = headOf(k.skel, l), hs = l.head, sn = l.snout, ro = l.roman, t: V3 = [l.hang, 0, 0], S = (x: number, y: number, z: number): V3 => [x * hs, y * hs, z * hs], big = l.eyes;
  f.tube({ part: 'head', bones: ['Head'], k: 0.022 * hs, cap: 0.95, e: 2.25, keys: [
    { p: P(0, 0.0, 0.016), r: S(0.035, 0.035, 0.04) },
    { p: P(0, 0.004, 0.082), r: S(0.04, 0.043, 0.05) },
    { p: P(0, 0.0, 0.142), r: S(0.033 * lerp(1, sn, 0.4), 0.037 + 0.01 * ro, 0.045) },
    { p: P(0, -0.004, 0.2), r: S(0.0265 * lerp(1, sn, 0.8), 0.031 + 0.012 * ro, 0.0355) },
    { p: P(0, -0.005, 0.25), r: S(0.0265 * sn, 0.0295 + 0.006 * ro, 0.031) },
    { p: P(0, -0.007, 0.276), r: S(0.0235 * sn, 0.0235, 0.0245) },
  ] });
  f.both(() => {
    // the flat round cheek, the brow over the eye, the soft wing of the nostril
    f.ball({ part: 'head', at: P(0.0185, -0.032, 0.072), r: S(0.0195, 0.044, 0.052), k: 0.013 * hs, turn: t });
    f.ball({ part: 'head', at: P(0.027, 0.0355, 0.09), r: S(0.0165, 0.0155, 0.03), k: 0.013 * hs, turn: t });
    f.ball({ part: 'muzzle', at: P(0.0175 * sn, 0.004, 0.26), r: S(0.015 * sn, 0.0195, 0.022), k: 0.011 * hs, turn: t });
    f.dig({ cut: 'nostril', at: P(0.0285 * sn, 0.0095, 0.277), r: S(0.0085 * sn, 0.0062, 0.0105), k: 0.004 * hs, turn: [l.hang + 42, 0, 0] });
    f.dig({ cut: 'socket', at: P(EYE[0] + 0.005, EYE[1], EYE[2]), r: 0.0172 * hs * big, k: 0.008 * hs });
    f.crease([P(0.0395, 0.004, 0.122), P(0.0325, -0.002, 0.16), P(0.0245, -0.006, 0.2)], 0.01 * hs, -0.003 * hs);
    f.crease([P(0.034, -0.01, 0.128), P(0.034, -0.042, 0.124), P(0.028, -0.066, 0.1)], 0.006 * hs, 0.0032 * hs);
    // the pit before the eye, where a deer's scent is
    f.crease([P(0.0365, 0.013, 0.13), P(0.032, 0.009, 0.147)], 0.0055 * hs, 0.0042 * hs);
  });
  f.ball({ part: 'muzzle', bone: 'Jaw', at: P(0, -0.0335 - 0.004 * l.droop, 0.248), r: S(0.0195 * sn, 0.0125, 0.026), k: 0.011 * hs, turn: t });
  f.mouth({ corner: P(0, -0.018, 0.226), tip: P(0, -0.0215, 0.292), open: 6, gap: 0.0042 * hs, k: 0.006 });
}
/** Finer cells for the feet and the head. */
export function finer(k: Kit, l: Look): void {
  const f = k.flesh, P = headOf(k.skel, l), low = k.j('LeftUpperArm')[1];
  f.cell = 0.0122;
  f.finer('y', 0, Math.min(low * 0.56, 0.3), 1.7);
  f.finer('y', 0, 0.11, 2.1);
  // (at a low detail the dry shanks would fall between the lines of the grid)
  if (k.detail < 0.75) for (const j of ['LeftPaw', 'LeftToe']) { const [x, , z] = k.j(j); f.finer('x', x - 0.02, x + 0.02, 1.9); f.finer('z', z - 0.02, z + 0.05, 1.7); }
  f.finer('y', P(0, -0.045, 0.28)[1] - 0.012, P(0, 0.055, 0.03)[1], 1.75);
  f.finer('z', P(0, 0, 0.03)[2], P(0, 0, 0.3)[2], 1.75);
}
/** A short tail, its root in the rump. */
export function scut(k: Kit, l: Look, r: number, tuft = 0.02, thin = 0.25): void {
  const tail = k.skel.roles.tail, e = k.j(tail[tail.length - 1]), b = k.j(tail[tail.length - 2] ?? tail[0]), [, hy, hz] = k.j('Hips');
  k.flesh.limb('tail', 0.02, () => k.flesh.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.014, cap: 0.7, keys: [
    { p: [0, hy + 0.03 + l.croup * 0.6, hz - 0.095], r: 0.026 },
    ...tail.map((n, i) => ({ p: k.j(n), r: [r * (1 - thin * (i / tail.length)), r * 0.7 * (1 - thin * (i / tail.length))] as [number, number] })),
    { p: [0, e[1] + (e[1] - b[1]) * 0.8, e[2] + (e[2] - b[2]) * 0.8], r: tuft },
  ] }));
}

// ---- eyes, ears, nose and feet ----------------------------------------------------------------------------------------------------------------------
/** Everything on the head that is not skin but horn: big wet eyes at its sides, leaves for ears, the pad of the nose. */
export function face(k: Kit, l: Look, o: { lid?: number; slant?: number; hairs?: boolean; pad?: number; earWide?: number; round?: number; horned?: boolean } = {}): void {
  const P = headOf(k.skel, l), hs = l.head, eye = P(...EYE), er = 0.0208 * hs * l.eyes, grow = 1 + 0.12 * k.traits.toon;
  k.eye({ at: eye, r: er, dir: [1, 0.1, 0.52], iris: 0.86, pupil: 0.62, shape: 'bar', lid: o.lid ?? 14, slant: o.slant ?? -8, rim: 0.26, glint: 0 });
  k.sides((s, side) => { for (const [x, y, z, r] of [[0.62, 0.52, 0.6, 0.27], [0.84, -0.3, 0.4, 0.12]]) { const d = new Vector3(x * s, y, z).normalize(); ball(k.sink('glint'), facing(new Vector3(eye[0] * s, eye[1], eye[2]).addScaledVector(d, er * grow), d, [er * r, er * r, er * 0.05]), k.on(side + 'Eye'), { rows: 6, cols: 10 }); } });
  const r = new Vector3(...P(...EAR.root)), E = (v: V3): V3 => { const [x, y, z] = earAt(v, l); return [r.x + x * hs, r.y + y * hs, r.z + z * hs]; }, wide = 0.0305 * hs * l.ears * (o.earWide ?? 1), rd = o.round ?? 0;
  k.ear({ line: [P(0.026, 0.012, 0.012), E([0.014, 0.012, -0.008]), E(EAR.mid), E(EAR.tip)], face: [0.36, -0.1, 1], wide: (v) => wide * Math.pow(Math.sin(Math.PI * (0.13 + (0.86 - 0.1 * rd) * Math.pow(v, 0.86 + 0.3 * rd))), 0.85), cup: 0.95, thick: 0.006, rows: 10 });
  // long pale hairs in the shell of the ear, from both its edges to the middle
  if (o.hairs !== false) k.sides((s, side) => {
    const skin = k.chain([side + 'Ear', side + 'Ear2']), way = new Vector3(...earAt(EAR.tip, l)).normalize();
    way.x *= s;
    const over = new Vector3(0.36 * s, -0.1, 1).normalize(), across = new Vector3().crossVectors(way, over).normalize(), S = hs * l.ears;
    for (let i = 0; i < 8; i++) { const u = i % 2 ? 1 : -1, v = 0.1 + 0.035 * i, a = new Vector3(...E([0.118 * v + 0.004, 0.106 * v + 0.004, -0.034 * v])); a.x *= s; a.addScaledVector(across, u * wide * (0.42 + 0.035 * i)).addScaledVector(over, 0.007 * S); k.lock(a, way.clone().addScaledVector(across, -u * 0.2).addScaledVector(over, 0.09), { len: (0.06 - 0.002 * i) * S, wide: 0.0064 * S, thick: 0.35, skin, on: 'earHair', belly: 0.3 }); }
  });
  // the bare wet pad between the nostrils, down to the lip
  const pad = o.pad ?? 1, sn = l.snout;
  if (pad > 0) k.bead('nose', P(0, 0.0035, 0.2795), [0.0218 * hs * sn * pad, 0.0165 * hs * pad, 0.0135 * hs], k.on('Head'), { turn: [l.hang - 14, 0, 0], rows: 9, cols: 16, warp: (p) => { p.x *= p.y > 0 ? 1 : 1 + 0.42 * p.y; if (p.z > 0) p.z *= 1 - 0.26 * Math.exp(-((p.x / 0.18) ** 2)) * smoothstep(0.25, -0.5, p.y); } });
  k.anchor('nose', { bone: 'Head', at: P(0, 0.001, 0.294), up: headWays(l).along, ahead: headWays(l).up, r: 0.021 * hs * sn });
  k.anchor('mouth', { bone: 'Jaw', at: P(0, -0.022, 0.278), r: 0.02 * hs });
  // (a hat sits before the horns, on the brow, not among them)
  const w = headWays(l), top = o.horned && k.flesh.hit(new Vector3(...P(0, 0.14, 0.066)), w.up.clone().negate(), 0.3);
  if (top) k.anchor('hat', { bone: 'Head', at: top, up: w.up.clone().multiplyScalar(0.55).add(new Vector3(0, 0.8, 0.1)), r: 0.047 * hs });
}
/** Cloven hooves, each half a pointed shoe, and the two small ones behind. */
export function hooves(k: Kit, l: Look, o: { size?: number; splay?: number; channel?: string } = {}): void {
  const h = l.hoof * (o.size ?? 1), H = 0.042 * lerp(1, h, 0.4), W = 0.0142 * h, L = 0.0325 * lerp(1, h, 0.8), sink = o.channel ?? 'hoof', cols = k.n(12);
  for (const [bone, j, up] of [['Hoof', 'LeftPaw', 'Paw'], ['HindHoof', 'LeftToe', 'Toe']]) {
    const [x0, y0, z0] = k.j(j);
    k.sides((s, side) => {
      const skin = k.on(side + bone);
      for (const c of [-1, 1]) {
        const rows: [number, number, number][] = [[0.001, 0, 0], [0.92, 0, 0], [1, 0.03, 0], [0.98, 0.3, -0.05], [0.88, 0.72, -0.2], [0.8, 1, -0.3], [0.5, 1.08, -0.32]], P = new Float32Array(rows.length * cols * 3), N = new Float32Array(P.length), turn = (o.splay ?? 7) * c * DEG;
        rows.forEach(([f, y, back], i) => {
          for (let q = 0; q < cols; q++) {
            const a = (q / cols) * TAU, sn = Math.sin(a), x = Math.cos(a) * W * f * (sn > 0 ? 1 - 0.55 * sn * sn : 1) * (Math.cos(a) * c < 0 ? 0.72 : 1), z = L * f * (sn > 0 ? 1.22 : 0.8) * sn + back * L, m = (i * cols + q) * 3;
            P.set([x0 * s + c * W * 1.0 + x * Math.cos(turn) + z * Math.sin(turn), y * H, z0 + 0.034 + z * Math.cos(turn) - x * Math.sin(turn)], m);
            N.set([x, i ? 0.0001 : -1, z], m);
          }
        });
        addGrid(k.sink(sink), rows.length, cols, P, () => skin, { closed: true, hint: N });
        // the dewclaw
        const a = new Vector3(x0 * s + c * 0.0085 * l.bone, y0 - 0.008, z0 - 0.017);
        k.spike(sink, [a, a.clone().add(new Vector3(c * 0.002, -0.01, -0.008)), a.clone().add(new Vector3(c * 0.003, -0.022 * lerp(1, h, 0.7), -0.006))], 0.0066 * lerp(1, h, 0.6), k.on(side + up), { steps: 4, cols: 6, tip: 0.35 });
      }
    });
  }
}

// ---- what grows on the head -----------------------------------------------------------------------------------------------------------------------
export interface Bough {
  /** The left one, from its root to its tip. */
  line: Vector3[];
  /** Half its width along it (0 to 1): across, and to its front. */
  r: (f: number) => number | [number, number];
  /** Which way its front is (for one that is flat: across the blade). */
  front?: Vector3;
  /** Furrows along it (how deep, how many), pearls on it, rings round it (how many, how deep). */
  furrow?: number;
  furrows?: number;
  rings?: number;
  deep?: number;
  /** Its section turned round on the way, in rounds, and a keel on it: a screw. */
  screw?: number;
  keel?: number;
  steps?: number;
  cols?: number;
  /** How pale it is at its two ends, 0 the dark root to 1 the polished tip. */
  pale?: [number, number];
  seed?: number;
  /** What the paint is told: `<on>:<how pale>` (0 to 9). */
  on?: string;
}
/** Every bough drawn on a kit, for what is hung on them. */
export const boughs = new WeakMap<Kit, { line: (f: number) => Vector3; r: (f: number) => number; side: 1 | -1; skin: Skin }[]>();
/** One bough of horn or bone, on both sides or on one: a furrowed or ringed section carried along a line. It is painted by the species (`Spot.on`), from its root to its tip. */
export function bough(k: Kit, o: Bough, only?: 1 | -1): void {
  const cols = k.n(o.cols ?? 10), steps = Math.max(4, Math.round((o.steps ?? 10) * Math.sqrt(clamp(k.detail, 0.35, 1.5)))), skin = k.on('Head'), on = o.on ?? 'bone', [p0, p1] = o.pale ?? [0, 1];
  k.sides((s) => {
    if (only && only !== s) return;
    const c = curve(o.line.map((p) => new Vector3(p.x * s, p.y, p.z))), sink = k.sink('horns'), base = sink.count, rows = steps + 3, P = new Float32Array(rows * cols * 3), H = new Float32Array(P.length), f = (o.front ?? new Vector3(0, 0, 1)).clone(), t = new Vector3(), x = new Vector3(), v = new Vector3();
    f.x *= s;
    const emit = (row: number, u: number, size: number) => {
      const q = c(u), w = o.r(u), [rx, rf] = typeof w === 'number' ? [w, w] : w;
      t.copy(c(Math.min(1, u + 0.02))).sub(c(Math.max(0, u - 0.02))).normalize();
      f.addScaledVector(t, -f.dot(t)).normalize();
      x.crossVectors(t, f).multiplyScalar(s);
      // (a ring rises slowly and breaks off: each stands over the next)
      const g = o.rings ? (u * o.rings) % 1 : 0, ring = o.rings && u < 0.82 ? 1 - (o.deep ?? 0.14) * (1 - 0.5 * u) * (1 - Math.pow(Math.sin(Math.PI * Math.pow(g, 0.7)), 0.5)) : 1, turn = (o.screw ?? 0) * u * TAU;
      for (let j = 0; j < cols; j++) {
        const a = (j / cols) * TAU, key = 1 + (o.keel ?? 0) * (Math.pow(Math.max(0, Math.cos(a - turn)), 4) - 0.3), fur = 1 + (o.furrow ?? 0) * Math.sin(a * (o.furrows ?? 5) + u * 5 + (o.seed ?? 0)) + (o.furrow ?? 0) * 0.8 * (hash(row * 13 + j * 7 + (o.seed ?? 0)) - 0.5);
        v.copy(f).multiplyScalar(Math.cos(a) * rf).addScaledVector(x, Math.sin(a) * rx).multiplyScalar(Math.max(1e-4, size * ring * key * fur));
        const n = (row * cols + j) * 3;
        P.set([q.x + v.x, q.y + v.y, q.z + v.z], n);
        H.set([v.x + t.x * (size < 0.1 ? 0.01 : 0), v.y + t.y * (size < 0.1 ? 0.01 : 0), v.z + t.z * (size < 0.1 ? 0.01 : 0)], n);
      }
    };
    for (let i = 0; i <= steps; i++) emit(i, i / steps, 1);
    emit(steps + 1, 1, 0.55);
    emit(steps + 2, 1, 0.001);
    addGrid(sink, rows, cols, P, () => skin, { closed: true, hint: H });
    for (let i = 0; i < rows; i++) k.tags.push({ sink: 'horns', from: base + i * (cols + 1), to: base + (i + 1) * (cols + 1), on: `${on}:${Math.round(9 * clamp(lerp(p0, p1, Math.min(1, i / steps)), 0, 1))}${o.rings && ((i / steps) * o.rings) % 1 < 0.3 && i < steps * 0.8 ? 'r' : ''}`, at: null, tip: 1 });
    boughs.set(k, [...(boughs.get(k) ?? []), { line: c, r: (f) => { const w = o.r(f); return typeof w === 'number' ? w : Math.max(...w); }, side: s, skin }]);
  });
}
/** A bead of bone or horn, of the same paint. */
export function pearl(k: Kit, at: Vector3, r: number | V3, pale = 0.35, on = 'bone'): void {
  k.sides((s) => {
    const sink = k.sink('horns'), from = sink.count, R = typeof r === 'number' ? [r, r, r] : r, m = facing(new Vector3(at.x * s, at.y, at.z), new Vector3(0, 0, 1), [R[0], R[1], R[2]]);
    ball(sink, m, k.on('Head'), { rows: 4, cols: 6 });
    k.tags.push({ sink: 'horns', from, to: sink.count, on: `${on}:${Math.round(9 * pale)}`, at: null, tip: 1 });
  });
}
/** The burr round the root of an antler, a wreath of pearls. */
export function burr(k: Kit, at: Vector3, way: Vector3, r: number, n = 13): void {
  const z = way.clone().normalize(), x = new Vector3(0, 0, 1).cross(z).normalize(), y = new Vector3().crossVectors(z, x);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, q = 0.8 + 0.4 * hash(i * 3.1); pearl(k, at.clone().addScaledVector(x, Math.cos(a) * r * 1.12).addScaledVector(y, Math.sin(a) * r * 1.12).addScaledVector(z, r * 0.12 * (hash(i * 7) - 0.5)), r * 0.29 * q, 0.2 + 0.25 * hash(i * 5)); }
}
/** How the paint does horn and bone: from the dark root to the pale tip, the furrows darker. True if it was that. */
export const paled = (on: string): number | null => { const m = /^[a-z]+:(\d)(r?)$/.exec(on); return m ? Number(m[1]) / 9 - (m[2] ? 0.35 : 0) : null; };

/** The ridge of the neck, from the withers (0) to the poll (1): a point of it, the way out of it, the way on. */
export function crest(k: Kit, l: Look): (f: number) => { p: Vector3; up: Vector3; on: Vector3 } {
  const at = (n: string) => new Vector3(...k.j(n)), n1 = at('Neck1'), c = curve([n1.clone().add(new Vector3(0, -0.02, -0.075)), ...['Neck1', 'Neck2', 'Neck3', 'Neck4'].map(at), new Vector3(...headOf(k.skel, l)(0, 0.0, 0.01))]);
  return (f) => { const m = c(f), on = c(Math.min(1, f + 0.03)).sub(c(Math.max(0, f - 0.03))).normalize(), up = new Vector3(0, on.z, -on.y); return { p: k.flesh.hit(m, up, 0.6, true) ?? m.clone().addScaledVector(up, 0.06), up, on }; };
}
/** One strand of hair: flat, thickest a third of the way down, ending in a point. */
export function strand(k: Kit, sink: Sink, a: Vector3, d: Vector3, len: number, wide: number, skin: Skin | ((p: Vector3) => Skin), droop = 0): void {
  const w = d.clone().normalize(), n = 5, side = new Vector3(0, 1, 0).cross(w).normalize();
  sweep(sink, Array.from({ length: n + 1 }, (_, i) => a.clone().addScaledVector(w, (len * i) / n).add(new Vector3(0, -droop * len * (i / n) ** 2, 0))), (f) => { const r = wide * Math.max(0.04, f < 0.35 ? lerp(0.6, 1, f / 0.35) : Math.pow(1 - (f - 0.35) / 0.65, 0.8)); return [r * 0.45, r]; }, skin, { cols: k.n(6), caps: true, up: new Vector3().crossVectors(side, w) });
}
/** The hairs of the tail, all round it from `from` of its length to its end, dark above and pale below where the paint says so. */
export function brush(k: Kit, o: { n: number; from: number; len: number; wide: number; spread: number; thin?: number }): void {
  const tail = k.skel.roles.tail, at = tail.map((n) => new Vector3(...k.j(n))), last = at[at.length - 1], c = curve([...at, last.clone().add(last.clone().sub(at[at.length - 2]))]), skin = k.chain(tail);
  for (let i = 0; i < o.n; i++) {
    const v = o.from + (0.94 - o.from) * Math.sqrt(hash(i * 3.7)), q = i * 2.4, p = c(v), way = c(Math.min(1, v + 0.04)).sub(c(v - 0.04)).normalize(), out = new Vector3(Math.cos(q), 0, 0).addScaledVector(new Vector3(0, -way.z, way.y), Math.sin(q) * 0.8), a = p.clone().addScaledVector(out, 0.008);
    k.coat('flag', (sink) => strand(k, sink, a, way.clone().addScaledVector(out, o.spread * (1 - 0.5 * v)), o.len * (0.8 + 0.4 * hash(i)) * (1 - (o.thin ?? 0) * v), o.wide, skin), p.clone().add(new Vector3(0, out.y > 0 ? 0.02 : -0.02, 0)), 1.1);
  }
}
/** The other side of the neck, its throat, from the chest (0) to the jaw (1): a point of it, the way out of it. */
export function gullet(k: Kit, l: Look): (f: number) => { p: Vector3; out: Vector3 } | null {
  const at = (n: string) => new Vector3(...k.j(n)), n1 = at('Neck1'), c = curve([n1.clone().add(new Vector3(0, -0.05, -0.02)), ...['Neck1', 'Neck2', 'Neck3', 'Neck4'].map(at), new Vector3(...headOf(k.skel, l)(0, -0.01, 0.05))]);
  return (f) => { const m = c(f), on = c(Math.min(1, f + 0.03)).sub(c(Math.max(0, f - 0.03))).normalize(), out = new Vector3(0, -on.z, on.y); const p = k.flesh.hit(m, out, 0.4); // (none where the chin hangs before the throat)
    return p && p.distanceTo(m) < 0.115 * l.throat ? { p, out } : null; };
}
/** Bones of the neck by how far along it a thing is. */
export const neckSkin = (k: Kit) => k.chain(['Neck1', 'Neck2', 'Neck3', 'Neck4', 'Head']);

// ---- how things are put on them ---------------------------------------------------------------------------------------------------------------------
export type On = { p: Vector3; n: Vector3 };
type SkinAt = Skin | ((p: Vector3, f: number) => Skin);
/** A flat strap on the skin along a line of places near it (`free`: through the places themselves). Gives back its points, for buckles, beads and bells. */
export function tape(k: Kit, channel: string, pts: (V3 | Vector3)[], o: { wide: number | ((f: number) => number); thick: number; off?: number; n?: number; skin?: SkinAt; trunk?: boolean; free?: boolean; round?: boolean; out?: Vector3 }): On[] {
  const c = curve(pts.map((p) => (Array.isArray(p) ? new Vector3(...p) : p))), n = o.n ?? k.n(pts.length * 5), off = o.off ?? 0.002, w = o.wide, prof = o.round ? [[-1, 0], [-0.88, 0.62], [-0.45, 1], [0.45, 1], [0.88, 0.62], [1, 0]] : [[-1, -0.25], [-1, 0.75], [-0.86, 1], [0.86, 1], [1, 0.75], [1, -0.25]];
  const on: On[] = Array.from({ length: n + 1 }, (_, i) => { const p = c(i / n); return o.free && o.out ? { p, n: o.out.clone() } : ((q) => (o.free ? { p, n: q.n } : q))(k.flesh.onto(p, o.trunk ?? true)); }), P = new Float32Array(prof.length * (n + 1) * 3), H = new Float32Array(P.length), skins: Skin[] = [], t = new Vector3(), side = new Vector3();
  on.forEach((q, i) => {
    t.copy(on[Math.min(n, i + 1)].p).sub(on[Math.max(0, i - 1)].p).normalize();
    side.crossVectors(q.n, t).normalize();
    prof.forEach(([a, h], j) => { const p = q.p.clone().addScaledVector(side, (a * (typeof w === 'number' ? w : w(i / n))) / 2).addScaledVector(q.n, off + h * o.thick), m = (j * (n + 1) + i) * 3; P.set([p.x, p.y, p.z], m); H.set([q.n.x + side.x * a * 0.2, q.n.y + side.y * a * 0.2, q.n.z + side.z * a * 0.2], m); });
    skins.push(typeof o.skin === 'function' ? o.skin(q.p, i / n).slice() : o.skin ?? k.skinAt(q.p));
  });
  addGrid(k.sink(channel), prof.length, n + 1, P, (_r, i) => skins[i], { hint: H });
  return on.map((q) => ({ p: q.p.clone().addScaledVector(q.n, off + o.thick), n: q.n }));
}
/** A ring of wire round an axis. */
export function hoop(k: Kit, channel: string, at: Vector3, axis: Vector3, r: number, wire: number | [number, number], skin: Skin, flat = 1): void {
  const z = axis.clone().normalize(), x = new Vector3(0, 1, 0).cross(z);
  if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
  x.normalize();
  const y = new Vector3().crossVectors(z, x), n = 18, w = wire;
  sweep(k.sink(channel), Array.from({ length: n }, (_, i) => at.clone().addScaledVector(x, Math.cos((i / n) * TAU) * r).addScaledVector(y, Math.sin((i / n) * TAU) * r * flat)), typeof w === 'number' ? w : () => w, skin, { closed: true, cols: 6, up: z });
}
export const stud = (k: Kit, channel: string, q: On, r: number, skin: Skin, high = 0.5): void => ball(k.sink(channel), facing(q.p, q.n, [r, r, r * high]), skin, { rows: 5, cols: 8 });
/** A round bell on a strap, with its slit and the lip round it. */
export function bell(k: Kit, metal: string, dark: string, q: On, r: number, skin: Skin): void {
  const c = q.p.clone().addScaledVector(q.n, r * 0.82), ax = q.n.clone().add(new Vector3(0, -0.5, 0)).normalize();
  k.bead(metal, c, r, skin, { rows: 8, cols: 12 });
  hoop(k, metal, c, ax, r * 1.02, [r * 0.13, r * 0.13], skin);
  const m = c.clone().addScaledVector(ax, r * 0.95);
  k.bead(dark, m, [r * 0.5, r * 0.16, r * 0.16], skin, { rows: 5, cols: 8 });
}
/** A lantern that hangs by its ring from `at`: a roof, four posts, a light behind glass, a floor. */
export function lantern(k: Kit, at: Vector3, r: number, skin: Skin, c: { metal: string; light: string }): void {
  const M = (y: number) => new Matrix4().setPosition(at.x, at.y - y * r, at.z);
  hoop(k, c.metal, at.clone().add(new Vector3(0, -0.28 * r, 0)), new Vector3(0, 0, 1), r * 0.27, r * 0.075, skin);
  lathe(k.sink(c.metal), [[0.001, -0.08 * r], [1.0 * r, -0.08 * r], [1.04 * r, 0], [0.86 * r, 0.08 * r], [0.2 * r, 0.46 * r], [0.16 * r, 0.6 * r], [0.001, 0.62 * r]], M(1.12), skin, { cols: 12 });
  lathe(k.sink(c.light), [[0.001, -1.36 * r], [0.62 * r, -1.36 * r], [0.78 * r, -1.0 * r], [0.78 * r, -0.4 * r], [0.62 * r, 0], [0.001, 0]], M(1.18), skin, { cols: 12 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, p = (y: number, q: number) => new Vector3(at.x + Math.cos(a) * r * q, at.y - y * r, at.z + Math.sin(a) * r * q); k.cord(c.metal, [p(1.15, 0.72), p(1.6, 0.86), p(2.2, 0.86), p(2.6, 0.7)], r * 0.065, skin, { cols: 5 }); }
  lathe(k.sink(c.metal), [[0.001, -0.54 * r], [0.12 * r, -0.52 * r], [0.3 * r, -0.36 * r], [0.84 * r, -0.24 * r], [0.9 * r, -0.1 * r], [0.84 * r, 0], [0.001, 0]], M(2.5), skin, { cols: 12 });
}
/** A tassel that hangs from `at`: a head, a tie, a skirt of threads. */
export function tassel(k: Kit, channel: string, tie: string, at: Vector3, len: number, r: number, skin: SkinAt, way = new Vector3(0, -1, 0)): void {
  const s = typeof skin === 'function' ? skin(at, 0) : skin, w = way.clone().normalize();
  k.bead(channel, at.clone().addScaledVector(w, r * 0.7), r, s, { rows: 6, cols: 8 });
  hoop(k, tie, at.clone().addScaledVector(w, r * 1.5), w, r * 0.72, r * 0.2, s);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, q = i ? 0.75 : 0; strand(k, k.sink(channel), at.clone().addScaledVector(w, r * 1.2).add(new Vector3(Math.cos(a) * r * 0.42 * q, 0, Math.sin(a) * r * 0.42 * q)), w.clone().add(new Vector3(Math.cos(a) * 0.22 * q, 0, Math.sin(a) * 0.22 * q)), len * (0.85 + 0.2 * hash(i * 3.3)), r * 0.42, s); }
}
/** A leaf: pointed, folded along its middle. */
export const leaf = (k: Kit, channel: string, a: Vector3, d: Vector3, len: number, wide: number, skin: SkinAt, face?: Vector3): void => { const s = typeof skin === 'function' ? skin(a, 0) : skin; k.lock(a, d, { len, wide, thick: 0.16, belly: 0.42, droop: 0.12, points: 5, skin: s, sink: channel, ...(face ? { flat: new Vector3().crossVectors(face, d) } : {}) }); };
/** Two skins in one, `t` of the second. */
export const mixSkin = (a: Skin, b: Skin, t: number): Skin => a.map((v, i) => lerp(v, b[i], t));
/** Cloth over the haunches and shoulders goes with them a little: the lower, the more. */
export const loose = (k: Kit) => (p: Vector3): Skin => mixSkin(k.trunkAt(p), k.skinAt(p), 0.35);
export const drape = (k: Kit) => { const { y, z } = k.need('saddle').at; return (p: Vector3): Skin => mixSkin(k.trunkAt(p), k.skinAt(p), lerp(0.3, p.z < z ? 0.85 : 0.6, smoothstep(y - 0.04, y - 0.16, p.y))); };
/** The trunk's outline laid flat, to cut cloth and leather by: a place `z` along it and `s` down from the ridge of the back (over 0 on its left). With `hang` it goes straight down from its widest place. */
export interface Back { at(z: number, s: number, hang?: boolean): On }
export function backMap(k: Kit, from: number, to: number, n = 9): Back {
  const line = backLine(k, 0, 1, 12), N = 44, mid = (z: number): number => { let i = 0; while (i < line.length - 2 && z > line[i + 1][2]) i++; return lerp(line[i][1], line[i + 1][1], clamp((z - line[i][2]) / (line[i + 1][2] - line[i][2]), 0, 1)); };
  const cuts = Array.from({ length: n + 1 }, (_, i) => {
    const z = lerp(from, to, i / n), ring = k.ring([0, mid(z), z], [0, 0, 1], N, 0, true);
    return [1, -1].map((s) => {
      const path = Array.from({ length: N / 2 + 1 }, (_, j) => ring[(N + s * j) % N]), len = [0];
      let wide = 0;
      for (let j = 1; j < path.length; j++) { len.push(len[j - 1] + path[j].p.distanceTo(path[j - 1].p)); if (path[j].p.x * s > path[wide].p.x * s + 1e-5) wide = j; }
      return { path, len, wide };
    });
  });
  const one = (i: number, s: number, hang: boolean): On => {
    const { path, len, wide } = cuts[i][s < 0 ? 1 : 0], d = Math.abs(s), g = s < 0 ? -1 : 1;
    if (hang && d > len[wide]) { const e = path[wide], y = d - len[wide]; return { p: e.p.clone().add(new Vector3(0.06 * y * g, -y, 0)), n: new Vector3(g, 0, 0).lerp(e.n, Math.max(0, 1 - y * 14)).normalize() }; }
    let j = 0;
    while (j < len.length - 2 && len[j + 1] < d) j++;
    const t = clamp((d - len[j]) / (len[j + 1] - len[j] || 1), 0, 1);
    return { p: path[j].p.clone().lerp(path[j + 1].p, t), n: path[j].n.clone().lerp(path[j + 1].n, t).normalize() };
  };
  return { at: (z, s, hang = false) => { const f = clamp((z - from) / (to - from), 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), a = one(i, s, hang), b = one(i + 1, s, hang), p = a.p.lerp(b.p, f - i); p.z = z; return { p, n: a.n.lerp(b.n, f - i).normalize() }; } };
}
/** A piece laid on the back: `fn` says for its two ways (0 to 1 each) where it is ([z, s, how high over the skin]); its edges go down by `thick`, a `hem` runs round it. Gives back its points. */
export function panel(k: Kit, m: Back, channel: string, fn: (a: number, b: number) => [number, number, number], na: number, nb: number, thick: number, o: { hang?: boolean; hem?: string; hemWide?: number; skin?: (p: Vector3) => Skin } = {}): On[][] {
  const R = na + 3, C = nb + 3, P = new Float32Array(R * C * 3), H = new Float32Array(P.length), skins: Skin[] = [], out: On[][] = [], w = o.skin ?? loose(k);
  for (let i = 0; i < R; i++) {
    const row: On[] = [];
    for (let j = 0; j < C; j++) {
      const rim = i === 0 || j === 0 || i === R - 1 || j === C - 1, [z, s, up] = fn(clamp((i - 1) / na, 0, 1), clamp((j - 1) / nb, 0, 1)), q = m.at(z, s, o.hang), p = q.p.clone().addScaledVector(q.n, rim ? up - thick : up), n = (i * C + j) * 3;
      P.set([p.x, p.y, p.z], n);
      H.set([q.n.x, q.n.y, q.n.z], n);
      skins.push(w(q.p));
      if (!rim) row.push({ p, n: q.n });
    }
    if (row.length) out.push(row);
  }
  addGrid(k.sink(channel), R, C, P, (i, j) => skins[i * C + j], { hint: H });
  if (k.fur) k.press(out.flat().map((q) => q.p), 0.03);
  if (o.hem) { const e = [...out[0], ...out.slice(1).map((r) => r[nb]), ...out[na].slice(0, nb).reverse(), ...out.slice(1, na).reverse().map((r) => r[0])]; sweep(k.sink(o.hem), e.map((q) => q.p.clone().addScaledVector(q.n, -thick * 0.4)), o.hemWide ?? thick * 0.8, (p) => w(p), { closed: true, cols: 6 }); }
  return out;
}

// ---- how they move ----------------------------------------------------------------------------------------------------------------------------------
/**
 * What stands on the ground in a pose is the fetlock; the hoof is under it on a pastern that gives. Weight on a leg
 * (`tip` under 0) lets the fetlock down with the hoof flat; as a leg leaves (`tip` over 0) both roll over the toe,
 * which stays where it is. Done last in every clip, on whatever the clip has asked.
 */
function hoofs(p: APose, L: number): void {
  for (const l of p.skel.legs) {
    const g = p.legs[l.id], n = (l.side > 0 ? 'Left' : 'Right') + (l.kind === 'fore' ? 'Hoof' : 'HindHoof'), f = p.skel.j(l.toe), c = p.skel.j(n), own = clamp(g.flat, 0, 1) * (1 - clamp(g.free, 0, 1)), roll = g.tip > 0 ? g.tip * 0.72 : 0;
    const v1 = [c[1] - f[1], c[2] - f[2]], v2 = [-c[1], 0.042], R = ([y, z]: number[], d: number) => { const s = Math.sin(d * DEG), k = Math.cos(d * DEG); return [y * k - z * s, y * s + z * k]; }, a = R(v1, g.tip), b = R(v2, roll);
    g.up += ((v1[0] + v2[0] - a[0] - b[0]) / L) * own;
    g.ahead += ((v1[1] + v2[1] - a[1] - b[1]) / L) * own;
    p.turn(n, (roll - g.tip) * own + 0.3 * g.curl * (1 - own));
  }
}
const angle = (p: APose, names: string[], c: 'x' | 'y' | 'z'): number => names.reduce((a, n) => { const q = p.turns.get(n); return a + (q ? (2 * Math.atan2(q[c], q.w)) / DEG : 0); }, 0);
/** What hangs on it (a moose's bell, the tips of the ears, a long tail) comes after it: `q` is the pose a moment ago. */
function follow(p: APose, q: APose): void {
  const lead = ['Chest', ...p.skel.roles.neck, 'Head'], d = (names: string[], c: 'x' | 'y' | 'z') => clamp(angle(p, names, c) - angle(q, names, c), -30, 30), up = clamp(p.up - q.up, -25, 25), x = d(lead, 'x') - up, z = d(lead, 'z') + clamp(p.roll - q.roll, -30, 30), dy = clamp(p.y - q.y, -0.2, 0.2);
  p.turn('Bell', angle(p, lead, 'x') * -0.6 - 1.1 * x + 40 * dy, 0, -0.5 * angle(p, lead, 'z') - 1.1 * z);
  for (const s of ['Left', 'Right']) p.turn(s + 'Ear2', clamp(-0.55 * x + 34 * dy, -24, 24), 0, clamp(-0.5 * z, -18, 18));
  if (p.skel.roles.tail.length > 2) { const hx = d(['Loin', 'Hips'], 'x') - up, hz = d(['Loin', 'Hips'], 'y') + p.left - q.left; p.skel.roles.tail.forEach((b, i) => i && p.turn(b, -0.14 * hx + dy * 24, -0.2 * hz, 0)); }
}
/** Any clip on this body. */
function own(c: AnimalClip): AnimalClip {
  return { ...c, fn: (p, t, u, a) => {
    c.fn(p, t, u, a);
    const q = new APose(p.skel), long = typeof c.length === 'string' ? gaitTime(a.gaits[c.length], a.leg) * (c.strides ?? 1) : a.length, du = 0.09 / long, v = c.loop ? (u - du + 1) % 1 : Math.max(0, u - du);
    c.fn(q, typeof c.length === 'string' ? v : v * a.length, v, a);
    follow(p, q);
    hoofs(p, a.L);
  } };
}
/** The clips of a species: its plan's, what all of this family do, and its own over them. */
export const clipsOf = (mine: Record<string, AnimalClip | null>): Record<string, AnimalClip | null> => Object.fromEntries(Object.entries({ ...QUADRUPED, ...CERVID, ...mine }).map(([n, c]) => [n, c && own(c)]));
export const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
export const M = (a: ClipContext) => ({ neck: 0, head: 0, tail: 0, tailRun: 26, curl: 0, wag: 5, wagRate: 0.5, ...a.manner });
/** What it has on its head, as far as a pose has to know: how far out that stands (0 none, 1 a full rack). */
export const armed = (a: ClipContext): number => { const o = a.options.antlers ?? a.options.horns; return o === 'none' ? 0 : o === 'spikes' ? 0.25 : clamp(a.body.antlers ?? a.body.horns ?? 1, 0.3, 1.3); };

/** Each has its way of going: a light long walk, a trot that floats, a gallop with the back in it. */
export const GOING: Record<string, Partial<Gait>> = {
  walk: { time: 1.12, stride: 1.75, down: 0.63, lift: [0.17, 0.12], flex: [58, 12], curl: 46, tip: 34, bob: { much: 0.012, times: 2, at: 0.31 }, sway: 0.018, roll: 1.8, bend: 3, ahead: [0.05, 0.02], nod: { much: 4, times: 2, at: 0.31 } },
  trot: { time: 0.74, stride: 2.7, down: 0.37, beats: { HL: 0, FR: 0, HR: 0.5, FL: 0.5 }, lift: [0.28, 0.22], flex: [86, 26], curl: 62, tip: 40, carry: -0.025, bob: { much: 0.05, times: 2, at: 0.44 }, ahead: [0.08, 0.04], sway: 0.006, roll: 1.2, bend: 2, nod: { much: 1, times: 2, at: 0.4 } },
  canter: { time: 0.62, stride: 3.5, down: 0.32, beats: { HL: 0, HR: 0.2, FL: 0.24, FR: 0.46 }, lift: [0.32, 0.26], flex: [90, 30], curl: 64, tip: 42, carry: -0.05, bob: { much: 0.07, times: 1, at: 0.9 }, pitch: { much: 6, at: 0.05 }, ahead: [0.08, 0.05], arch: { much: 9, at: 0.95 }, roll: 1, bend: 1, nod: { much: 5, times: 1, at: 0.08 } },
  gallop: { time: 0.55, stride: 4.7, down: 0.18, beats: { HL: 0, HR: 0.11, FR: 0.44, FL: 0.55 }, lift: [0.38, 0.34], ahead: [0.07, 0.08], flex: [60, 34], curl: 74, tip: 46, carry: -0.075, bob: { much: 0.1, times: 1, at: 0.3 }, pitch: { much: 7, at: 0.1 }, arch: { much: 20, at: 0.92 }, roll: 0.8, bend: 0.8, nod: { much: 6, times: 1, at: 0.6 } },
  flee: { time: 0.86, stride: 4.5, down: 0.16, beats: { HL: 0, HR: 0.05, FR: 0.47, FL: 0.56 }, lift: [0.4, 0.34], ahead: [0.02, 0.06], flex: [96, 34], curl: 70, tip: 46, carry: -0.09, bob: { much: 0.16, times: 1, at: 0.31 }, pitch: { much: 9, at: 0.13 }, arch: { much: 17, at: 0.93 }, roll: 1, bend: 1, nod: { much: 6, times: 1, at: 0.6 } },
  stalk: { time: 2, stride: 1.2, down: 0.72, lift: [0.24, 0.17], flex: [82, 16], curl: 50, tip: 22, carry: -0.05, bob: { much: 0.008, times: 2, at: 0.1 }, sway: 0.02, roll: 2, bend: 4, nod: { much: 1.5, times: 2, at: 0 } },
  prance: { time: 1, stride: 1.75, down: 0.42, beats: { HL: 0, FR: 0, HR: 0.5, FL: 0.5 }, lift: [0.42, 0.22], flex: [96, 26], curl: 58, tip: 30, bob: { much: 0.05, times: 2, at: 0.44 }, ahead: [0.14, 0.04], sway: 0.008, roll: 1.4, bend: 2, nod: { much: 2.5, times: 2, at: 0.4 } },
};
/** A gait with the weight coming down through it: each fetlock gives under its load. */
export function go(p: APose, a: ClipContext, name: string, u: number, o: Parameters<typeof stride>[3] & { drop?: number } = {}): void {
  // (small ones go at so many strides a second that a knee has no time to fold as far, nor to snap straight)
  const g0 = a.gaits[name], q = g0.time < 0.8 ? clamp(Math.pow(a.leg / 0.4, 0.75), 0.55, 1) : 1, by = (v: Gait['lift']): Gait['lift'] => (typeof v === 'number' ? v * q : [v[0] * q, v[1] * q]), g = q < 1 ? { ...g0, lift: by(g0.lift), flex: by(g0.flex as Gait['lift']) as Gait['flex'], curl: (g0.curl ?? 0) * q, tip: (g0.tip ?? 0) * q, carry: (g0.carry ?? 0) - 0.42 * (1 - q) } : g0, drop = (o.drop ?? ({ walk: 10, trot: 22, canter: 24, gallop: 30, prance: 18 } as Record<string, number>)[name] ?? 8) * (o.much ?? 1) * q;
  stride(p, g, u, o);
  for (const l of p.skel.legs) { const at = (((u - (g.beats[l.id] ?? 0)) % 1) + 1) % 1 / g.down; if (at < 1) p.legs[l.id].tip -= drop * Math.sin(Math.PI * Math.min(1, at * 1.15)) * (1 - smoothstep(0.6, 0.85, at)); }
}
/** A leg that is off the ground goes with the trunk, `k` of the way: call it when the trunk is where it will be. `o` is where the foot is from where it hangs under a standing body. */
export function fly(p: APose, a: ClipContext, id: string, k: number, o: Partial<LegPose> = {}): void {
  for (const l of p.skel.legs) {
    if (l.id !== id && !(id.length === 1 && (id === 'F') === (l.kind === 'fore'))) continue;
    const hip = p.skel.j(l.bones[0]), root = p.skel.at[0], dz = (hip[2] - root.z) / a.L, dy = (hip[1] - root.y) / a.L, s = Math.sin(p.up * DEG), c = Math.cos(p.up * DEG), g = p.legs[l.id];
    Object.assign(g, o, { flat: 1 - k, up: (o.up ?? 0) + k * (p.y + dz * s + dy * (c - 1)), ahead: (o.ahead ?? 0) + k * (p.z + dz * (c - 1) - dy * s) });
  }
}
/** Turned up on its hind legs by so many degrees (under 0: down before) about the hips, which stay over the hind feet. */
export function heave(p: APose, a: ClipContext, deg: number): void {
  const r = p.skel.at[0], h = p.skel.at[p.skel.index.LeftThigh], y = h.y - r.y, z = h.z - r.z, c = Math.cos(deg * DEG), s = Math.sin(deg * DEG);
  p.up += deg;
  p.y += (y - y * c - z * s) / a.L;
  p.z += (z - z * c + y * s) / a.L;
}
/** One ear turned to a sound, from `a` to `d` seconds. */
export const listen = (p: APose, t: number, side: 'L' | 'R', turn: number, a: number, d: number, back = 0): APose => { const k = hold(t, a, a + 0.14, d - 0.2, d); return p.ears({ turn: turn * k, back: back * k }, side); };
/** The tail flicked up and to the sides, at `at` seconds. */
export const flick = (p: APose, t: number, at: number, much = 1): APose => {
  const b = p.skel.roles.tail, k = hold(t, at, at + 0.08, at + 0.42, at + 0.6) * much;
  if (p.skel.j(b[0])[1] - p.skel.j(b[b.length - 1])[1] < 0.17) return p.tail({ up: 46 * k, left: 34 * k * wave((t - at) * 4.2) });
  // (a long one swishes: once to each side, the tuft last)
  const w = hold(t, at, at + 0.2, at + 0.75, at + 1.05) * much;
  return p.tail({ up: 9 * w, left: 26 * w * wave((t - at) * 1.7), wave: 26 * w, at: (t - at) * 1.7, turns: 0.5 });
};
/** The jaw goes round sideways as it chews: `at` in rounds. */
export const chew = (p: APose, at: number, much = 1): APose => p.jaw(much * (5 + 5 * Math.cos(TAU * at))).turn('Jaw', 0, 7 * much * Math.sin(TAU * at), 2 * much * Math.sin(TAU * at));
/** A hind leg let rest on the tip of its hoof, the hip over it sunk. */
const cocked = (p: APose, id: 'HL' | 'HR', k: number): void => { const s = id === 'HL' ? 1 : -1; p.shift(id, { ahead: 0.1 * k, tip: 40 * k }); p.hips(0, 0, -4 * s * k); p.x -= 0.03 * s * k; };
/** The forelegs folded in the knee, the shanks back under them; and tucked away under the breast. */
const KNEEL = [18, 6, -96, -10], TUCK = [-34, 118, -160, -24];
/** Down on its knees before, `k` of the way, the rump still up. */
export function kneel(p: APose, a: ClipContext, k: number, late = 0.18): void {
  const J = (n: string) => p.skel.at[p.skel.index['Left' + n]], drop = J('Hand').y - 0.028, long = J('UpperArm').z - J('Thigh').z, deg = Math.asin(clamp(drop / long, 0, 0.75)) / DEG;
  heave(p, a, -deg * k);
  for (const [id, d] of [['FL', 0], ['FR', late]] as const) p.leg(id, { free: smoothstep(d, 0.6 + d, k), joints: [KNEEL[0] + deg - 20, ...KNEEL.slice(1)] });
}
/** Lying as what has hooves lies: the forelegs folded under the breast, over on one haunch with the hind ones to the other side. */
export function couch(p: APose, k: number): void {
  const d = smoothstep(0, 1, k);
  p.lie = Math.max(p.lie, d);
  p.sink = 0.03 * d;
  p.roll += 4 * d;
  p.leg('HL', { lay: d, ahead: 0.42 * d, out: 0.22 * d, splay: 32 * d }).leg('HR', { lay: d, ahead: 0.44 * d, out: 0.12 * d, splay: 38 * d });
  for (const [id, e] of [['FL', 0], ['FR', 1]] as const) { const l = p.legs[id], was = l.free ? l.joints : TUCK; l.joints = TUCK.map((v, i) => lerp(was[i] ?? 0, v + e * [8, -10, 4, 0][i], d)); l.free = Math.max(l.free, d); }
}
/** From standing (0) over the knees (0.45) to lying (1): down with the forehand first, up with it last. */
export function settle(p: APose, a: ClipContext, s: number): void {
  kneel(p, a, smoothstep(0, 0.42, s) * (1 - smoothstep(0.5, 0.95, s)));
  if (s > 0.42) for (const id of ['FL', 'FR']) p.legs[id].free = 1;
  couch(p, smoothstep(0.46, 1, s));
}
/** Antlers too broad to be laid along a flank: how much of them there is. */
const broad = (a: ClipContext): number => (a.options.antlers === 'shovels' || a.options.antlers === 'reindeer' ? smoothstep(0.4, 0.8, armed(a)) : 0);
/** The head laid back along its flank, `k` of the way, as it sleeps; a broad crown is held up over it instead, the chin on the ground before it. */
function curled(p: APose, a: ClipContext, k: number): void {
  if (broad(a) > 0.5) {
    p.muzzle = { k: clamp(k, 0, 1), y: 0.05, pitch: 4, bend: a.manner.bend };
    p.neck({ left: 20 * k }).head({ left: 6 * k });
    p.ears({ back: 20 * k, out: 14 * k });
    p.tail({ sweep: 40 * k });
    return;
  }
  const w = armed(a) * (a.options.antlers ? 1 : 0.4);
  p.neck({ left: 128 * k - 26 * w * k, up: (-52 - 0.6 * M(a).neck) * k + 14 * w * k }).head({ left: 34 * k, up: (4 - M(a).head) * k, tilt: (16 - 26 * w) * k });
  p.spine({ left: 10 * k });
  p.ears({ back: 20 * k, out: 14 * k });
  p.tail({ sweep: 40 * k });
}
/** The head put down so that what it wears on it points ahead, `k` of the way. */
export function present(p: APose, a: ClipContext, k: number, low = 1): void {
  p.neck({ up: (-46 * low - M(a).neck) * k }).head({ up: -30 * k });
  p.y -= 0.06 * k;
  p.up -= 5 * k;
}
/** The stag's roar, or a short bark for whatever has no great voice. */
export function roar(p: APose, t: number, a: ClipContext): void {
  const k = hold(t, 0.15, 0.75, 2.55, 3.25), v = Math.max(hold(t, 0.7, 0.85, 1.65, 1.85), 0.8 * hold(t, 1.95, 2.05, 2.3, 2.42), 0.7 * hold(t, 2.5, 2.56, 2.66, 2.8)), r = v * wave(t * 11);
  // the neck stretched out, the head laid back until the antlers lie along the withers
  p.neck({ up: (-20 - 0.5 * M(a).neck) * k + 0.8 * r }).head({ up: 62 * k + 1.3 * r, left: 5 * k * wave(t / 3.4) });
  p.jaw(24 * v + 3 * r + 3 * k);
  p.turn('Tongue', 6 * v);
  // the belly heaves each of them out
  p.spine({ arch: -7 * hold(t, 0.2, 0.6, 0.65, 0.9) + 9 * v });
  p.z += 0.07 * k - 0.05 * hold(t, 0.1, 0.45, 0.5, 0.75);
  p.y -= 0.035 * v;
  p.shift('FL', { ahead: 0.1 * k }).shift('FR', { ahead: -0.05 * k }).shift('HL', { ahead: -0.08 * k });
  p.ears({ back: 34 * k, out: 8 * k });
  p.tail({ up: 26 * v });
  p.blink(0.55 * v + 0.2 * k);
}
export function bark(p: APose, t: number, a: ClipContext, at: number[], wide = 24): void {
  const h = hold(t, 0.05, 0.3, at[at.length - 1] + 0.4, at[at.length - 1] + 0.8), v = at.reduce((m, s) => Math.max(m, hold(t, s, s + 0.05, s + 0.11, s + 0.26)), 0), w = at.reduce((m, s) => Math.max(m, hold(t, s - 0.2, s - 0.06, s - 0.04, s + 0.05)), 0);
  p.neck({ up: 12 * h - 7 * w + 9 * v }).head({ up: 4 * h - 5 * w + 20 * v });
  p.jaw(wide * v);
  p.y += -0.03 * w + 0.035 * v;
  p.up += 2.5 * v;
  p.spine({ arch: 7 * w - 6 * v });
  p.ears({ back: -12 * h + 22 * v });
  p.tail({ up: 60 * h });
  p.leg('FR', { ahead: 0.05 * h });
  p.blink(0.35 * v);
  void a;
}
/** How high (leg lengths) this body gets that is `T` of its clip's seconds in the air, if it falls as things do; not over `cap`. */
export const flight = (a: ClipContext, T: number, cap: number): number => Math.min(cap, (9.81 * (T * (clamp(Math.pow(a.leg / 0.5, 0.25), 0.55, 1.5) / (a.manner.tempo ?? 1))) ** 2) / 8 / a.leg);
/** In the air, off the ground at `from` and down at `to` seconds, 0 to 1 to 0 as a thing thrown up goes. */
export const thrown = (t: number, from: number, to: number): number => { const v = clamp((t - from) / (to - from), 0, 1); return 4 * v * (1 - v); };

export const CERVID: Record<string, AnimalClip | null> = {
  ...fights(['Jab', 'Butt']),
  SitDown: null,
  Sit: null,
  StandUp: null,
  Idle: clip('Stand', 'stand', 8, true, (p, t, u, a) => {
    carried(p, a);
    // never without an ear on something; it chews, stops to listen, and chews on
    const l = hold(t, 0.8, 1.6, 3.6, 4.4), q = hold(t, 4.7, 5.1, 7.2, 7.8);
    cocked(p, 'HL', l);
    p.breathe(u * 3, 0.9);
    p.neck({ up: 2 * wave(u + 0.2) - 2 * l + 5 * q, left: 6 * wave(u + 0.1) + 10 * q }).head({ left: 6 * wave(u + 0.04) + 8 * q, tilt: 2 * wave(u * 2) });
    chew(p, t * 1.5, 0.8 * hold(t, 0.4, 0.9, 4.0, 4.4));
    listen(p, t, 'L', 40, 1.2, 2.5, 14); listen(p, t, 'R', 46, 2.2, 3.9, 20); listen(p, t, 'L', -14, 4.7, 7.4, -12); listen(p, t, 'R', -10, 4.8, 6.1, -12); listen(p, t, 'R', 44, 6.2, 7.6, 16);
    p.tail({ wave: M(a).wag * 0.4, at: u * 2, turns: 0.35 });
    flick(p, t, 2.7); flick(p, t, 6.5, 0.8);
    p.blink(blinks(t, 0.9, 3.4, 4.6, 7.3));
  }),
  LookAround: clip('Look about', 'stand', 7, true, (p, t, u, a) => {
    carried(p, a);
    const l = keys(t, [[0, 0], [0.6, 0], [1.05, 46], [2.7, 42], [3.3, -34], [4.9, -48], [5.7, 0], [7, 0]]), up = keys(t, [[0, 0], [1.05, 12], [3.1, 5], [4.4, 13], [7, 0]]);
    p.neck({ left: l * 0.62, up: up * 0.9 }).head({ left: l * 0.5, up: up * 0.1, tilt: l * 0.08 });
    p.spine({ left: l * 0.1 });
    p.x -= l * 0.0005;
    // (the ears are there before the eyes)
    const e = keys(t, [[0, 0], [0.5, 0], [0.75, 26], [2.6, 20], [2.95, -26], [4.9, -22], [5.5, 0], [7, 0]]);
    p.ears({ turn: -e, back: -10 }, 'R').ears({ turn: e, back: -10 }, 'L');
    p.look(l * 0.18 * hold(t, 0.7, 0.85, 1.2, 1.6));
    p.breathe(u * 3, 0.7);
    flick(p, t, 2.1, 0.7);
    p.leg('FR', { ahead: 0.05 });
    p.blink(blinks(t, 0.95, 3.1, 5.3));
  }),
  Alert: clip('Prick up its ears', 'stand', 4, true, (p, t, u, a) => {
    carried(p, a);
    p.neck({ up: 15, left: 3 * wave(u) }).head({ up: -5, left: 4 * wave(u) });
    p.up += 3;
    p.y += 0.012;
    p.ears({ back: -16, turn: -12 });
    listen(p, t, 'R', 52, 1.5, 2.6, 24);
    p.breathe(u * 4, 0.6);
    p.leg('FR', { ahead: -0.05 }).leg('FL', { ahead: 0.05 });
    p.tail({ up: 34 + 6 * wave(u * 2) });
    p.blink(blinks(t, 2.9));
  }),
  Freeze: clip('Freeze in mid-step', 'stand', 5, true, (p, t, u, a) => {
    carried(p, a);
    // not a hair of it moves but the ears and the nostrils
    p.neck({ up: 17, left: 14 }).head({ up: -6, left: 12 });
    p.up += 2;
    p.z += 0.03;
    p.x -= 0.03;
    p.leg('FL', { up: 0.3 + 0.012 * wave(u * 2), ahead: 0.16, flex: 74, flat: 0.1, curl: 48 });
    p.leg('HL', { ahead: -0.12, tip: 12 }).leg('HR', { ahead: 0.05 });
    p.ears({ back: -16, turn: -12 });
    listen(p, t, 'L', 60, 1.1, 2.2, 22); listen(p, t, 'R', 64, 2.6, 4.2, 26);
    p.breathe(u * 3, 0.35);
    p.tail({ up: 22 + 70 * hold(t, 3.4, 3.5, 4.1, 4.4) });
    p.blink(blinks(t, 2.4));
  }),

  Walk: clip('Walk', 'move', 'walk', true, (p, _t, u, a) => {
    carried(p, a, 0.15);
    go(p, a, 'walk', u);
    p.up += 0.8 * Math.cos(TAU * 2 * (u - 0.06));
    p.level(0.62);
    p.tail({ wave: 6, at: u, turns: 0.4 });
    p.ears({ back: 3 + 4 * wave(u * 2 + 0.1), turn: 6 * wave(u) }, 'L').ears({ back: 3 + 4 * wave(u * 2 + 0.2), turn: -8 * wave(u + 0.2) }, 'R');
  }),
  Trot: clip('Trot', 'move', 'trot', true, (p, _t, u, a) => {
    carried(p, a, 0.6);
    p.neck({ up: 9 }).head({ up: 2 });
    go(p, a, 'trot', u);
    p.level(0.75);
    p.tail({ up: 26, wave: 5, at: u, turns: 0.4, dip: 1.5 });
    p.ears({ back: 2 + 6 * wave(u * 2 + 0.2) });
  }),
  Canter: clip('Canter', 'move', 'canter', true, (p, _t, u, a) => {
    carried(p, a, 0.8);
    p.neck({ up: 4 }).head({ up: 4 });
    go(p, a, 'canter', u);
    p.level(0.7);
    p.spine({ left: -3 });
    p.tail({ up: 30, dip: 3, at: u, turns: 0.4 });
    p.ears({ back: 10 + 8 * wave(u + 0.3) });
  }),
  Run: clip('Run, bound after bound', 'move', 'gallop', true, (p, _t, u, a) => {
    carried(p, a, 1);
    // the head stays up and steady, and what is on it is laid back
    p.neck({ up: -9 - M(a).neck * 0.4 }).head({ up: 9 + 7 * armed(a) });
    go(p, a, 'gallop', u);
    p.level(0.72);
    p.tail({ up: 62, dip: 5, at: u, turns: 0.45 });
    p.ears({ back: 38 + 10 * wave(u + 0.3) });
    p.jaw(6);
  }),
  WalkBack: clip('Walk backward', 'move', 'walk', true, (p, _t, u, a) => {
    carried(p, a);
    p.neck({ up: 6 }).head({ up: -5 });
    stride(p, { ...a.gaits.walk, beats: { HL: 0, FR: 0.06, HR: 0.5, FL: 0.56 }, bob: { much: 0.01, times: 2, at: 0 }, tip: 12 }, 1 - u, { much: 0.5 });
    p.level(0.7);
    p.ears({ back: 14 + 6 * wave(u) });
  }, { speed: -0.5 }),
  Sneak: clip('Go on tiptoe', 'move', 'stalk', true, (p, _t, u, a) => {
    carried(p, a, 0.2);
    // every foot is lifted high and put down as if the leaves would hear it
    p.neck({ up: -8, left: 7 * wave(u + 0.1) }).head({ up: 2, left: 8 * wave(u) });
    go(p, a, 'stalk', u);
    p.level(0.85);
    p.ears({ back: -12, turn: -8 }).ears({ turn: 34 * Math.max(0, wave(u)) }, 'L').ears({ turn: 34 * Math.max(0, -wave(u)) }, 'R');
    p.tail({ up: -6 });
  }),
  Jump: clip('Jump', 'move', 1.4, false, (p, t, _u, a) => {
    carried(p, a, ramp(t, 0.2, 0.5));
    const rise = thrown(t, 0.42, 1.02), crouch = hold(t, 0, 0.27, 0.32, 0.46), air = hold(t, 0.37, 0.48, 0.94, 1.03), land = hold(t, 0.98, 1.1, 1.14, 1.4);
    p.y += -0.17 * crouch + flight(a, 0.6, 0.75) * rise - 0.13 * land;
    p.up += keys(t, [[0, 0], [0.28, 9], [0.46, 21], [0.74, 0], [1, -14], [1.14, -4], [1.4, 0]]);
    p.spine({ arch: 14 * crouch - 6 * hold(t, 0.4, 0.5, 0.55, 0.7) + 9 * land });
    p.neck({ up: 7 * crouch - 12 * hold(t, 0.44, 0.62, 0.78, 1) + 6 * land });
    const f = hold(t, 0.28, 0.54, 0.78, 0.98);
    fly(p, a, 'F', air, { up: 0.23 * f, ahead: keys(t, [[0.28, 0], [0.54, 0.08], [0.94, 0.12], [1.08, 0.05], [1.4, 0]]), flex: 116 * f, curl: 60 * air });
    fly(p, a, 'H', air, { up: 0.12 * hold(t, 0.62, 0.8, 0.88, 1.05), ahead: keys(t, [[0, 0], [0.27, 0.12], [0.5, -0.4], [0.82, -0.18], [1.04, 0.14], [1.4, 0]]), tip: 40 * hold(t, 0.34, 0.43, 0.43, 0.5), curl: 50 * air });
    p.level(0.5);
    p.tail({ up: 70 * hold(t, 0.36, 0.6, 0.98, 1.35) });
    p.ears({ back: -8 + 34 * hold(t, 0.4, 0.55, 0.98, 1.3) });
  }, { marks: { leap: 0.42, land: 1.02 } }),
  LeapFence: clip('Leap a fence', 'move', 1.6, false, (p, t, _u, a) => {
    carried(p, a, 0.7);
    // two strides of its own height up, the forelegs folded away, the back round over the rail, the hind legs drawn up after it
    const rise = thrown(t, 0.4, 1.2), gather = hold(t, 0, 0.28, 0.33, 0.46), land = hold(t, 1.14, 1.28, 1.34, 1.6);
    p.y += -0.13 * gather + flight(a, 0.8, Math.min(1.3, 0.85 + a.leg)) * rise - 0.15 * land;
    p.up += keys(t, [[0, 0], [0.27, 16], [0.46, 32], [0.8, 3], [1.14, -28], [1.32, -7], [1.6, 0]]);
    p.spine({ arch: 12 * gather + 15 * hold(t, 0.5, 0.74, 0.86, 1.14) - 5 * hold(t, 0.36, 0.46, 0.5, 0.62) });
    p.neck({ up: keys(t, [[0, 0], [0.27, 8], [0.72, -20], [1.02, -6], [1.28, 12], [1.6, 0]]) }).head({ up: 10 * hold(t, 0.46, 0.68, 0.92, 1.2) });
    const f = hold(t, 0.14, 0.44, 0.84, 1.08), h = hold(t, 0.56, 0.82, 1.0, 1.24);
    fly(p, a, 'FL', hold(t, 0.12, 0.28, 1.1, 1.21), { up: 0.27 * f, ahead: keys(t, [[0, 0], [0.42, 0.1], [0.78, 0.13], [1.14, 0.3], [1.28, 0.12], [1.6, 0]]), flex: 126 * f, curl: 66 * f });
    fly(p, a, 'FR', hold(t, 0.15, 0.31, 1.18, 1.29), { up: 0.24 * f + 0.16 * hold(t, 1.02, 1.17, 1.18, 1.29), ahead: keys(t, [[0, 0], [0.42, 0.14], [0.78, 0.17], [1.16, 0.4], [1.3, 0.34], [1.6, 0]]), flex: 120 * f, curl: 66 * f });
    fly(p, a, 'H', hold(t, 0.4, 0.55, 1.2, 1.34), { up: 0.27 * h, ahead: keys(t, [[0, 0], [0.24, 0.26], [0.47, -0.42], [0.74, -0.44], [1.04, -0.24], [1.34, 0.32], [1.6, 0]]), tip: 40 * hold(t, 0.32, 0.4, 0.4, 0.48), curl: 60 * h });
    p.tail({ up: 88 * hold(t, 0.34, 0.6, 1.1, 1.5) });
    p.ears({ back: -10 + 38 * hold(t, 0.44, 0.7, 1.1, 1.5) });
  }, { speed: 3.6, marks: { leap: 0.4, top: 0.8, land: 1.2 } }),

  LieDown: clip('Lie down', 'rest', 2.7, false, (p, t, _u, a) => {
    carried(p, a);
    const g = hold(t, 0, 0.5, 0.6, 1.2);
    p.shift('F', { ahead: -0.08 * g }).shift('H', { ahead: 0.12 * g });
    settle(p, a, keys(t, [[0.35, 0], [1.15, 0.44], [1.45, 0.5], [2.45, 1]]));
    p.neck({ up: -12 * hold(t, 0.1, 0.8, 1.2, 2.2) }).level(0.7);
    p.ears({ back: 16 * hold(t, 0.4, 0.8, 1.8, 2.4) });
    p.tail({ up: 20 * hold(t, 1.2, 1.5, 1.8, 2.3) });
  }, { into: 'Lie' }),
  Lie: clip('Lie and chew the cud', 'rest', 8, true, (p, t, u, a) => {
    carried(p, a);
    settle(p, a, 1);
    p.breathe(u * 3, 1.1);
    p.neck({ left: 9 * wave(u), up: 3 * wave(u + 0.3) }).head({ left: 8 * wave(u), tilt: 3 * wave(u + 0.2) });
    // it swallows, and a new mouthful comes up the neck
    const s = hold(t, 4.5, 4.7, 4.9, 5.3);
    chew(p, t * 1.5, 1 - hold(t, 4.1, 4.4, 5.2, 5.6));
    p.neck({ up: 5 * s });
    listen(p, t, 'R', 42, 1.4, 2.9, 14); listen(p, t, 'L', 48, 3.6, 4.6, 18); listen(p, t, 'R', 30, 6, 6.9, 10);
    flick(p, t, 6.2, 0.6);
    p.blink(Math.max(0.15, blinks(t, 0.7, 2.9, 4.8, 6.9)));
  }),
  GetUp: clip('Get up', 'rest', 2, false, (p, t, _u, a) => {
    carried(p, a);
    // the rump first, a moment on the knees, and then before
    settle(p, a, keys(t, [[0.15, 1], [0.95, 0.5], [1.1, 0.44], [1.75, 0]]));
    p.neck({ up: keys(t, [[0, 0], [0.4, -14], [1, 4], [1.5, 9], [2, 0]]) }).level(0.6);
    p.ears({ back: 14 * hold(t, 0.1, 0.4, 1.2, 1.7) });
  }, { into: 'Idle' }),
  FallAsleep: clip('Curl up', 'rest', 2.8, false, (p, t, _u, a) => {
    carried(p, a);
    settle(p, a, 1);
    curled(p, a, keys(t, [[0, 0], [0.7, 0.12], [1, 0.08], [2.4, 1.02], [2.8, 1]]));
    p.blink(keys(t, [[0, 0], [0.5, 0.75], [0.9, 0.3], [1.9, 1]]));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep curled up', 'rest', 6, true, (p, t, u, a) => {
    carried(p, a);
    settle(p, a, 1);
    curled(p, a, 1);
    p.breathe(u * 2, 1.7);
    listen(p, t, 'R', 36, 2.4, 3.3, 8); listen(p, t, 'L', 26, 4.6, 5.1);
    p.blink(1 - 0.3 * hold(t, 2.5, 2.7, 3.0, 3.3));
  }),
  Hide: clip('Lie flat and hide', 'rest', 5, true, (p, t, u, a) => {
    carried(p, a);
    settle(p, a, 1);
    p.roll -= 5;
    // the neck along the ground, the ears flat, and not a sound
    p.muzzle = { k: 1, y: 0.09, pitch: 24, bend: a.manner.bend };
    p.ears({ back: 44, out: 20 });
    listen(p, t, 'L', 30, 2.2, 3, -20);
    p.breathe(u * 4, 0.5);
    p.tail({ up: -20 });
    p.blink(blinks(t, 1.2, 3.6));
  }),

  EatStart: clip('Head down to graze', 'eat', 1.1, false, (p, t, _u, a) => (carried(p, a), graze(p, a, ramp(t, 0, 1.1))), { into: 'Eat' }),
  Eat: clip('Graze', 'eat', 6, true, (p, t, u, a) => {
    carried(p, a);
    // nipped off with a jerk, here and there; once it looks up with its mouth full
    const pull = Math.max(hold(t, 0.7, 0.8, 0.82, 1.1), hold(t, 1.7, 1.8, 1.82, 2.1), hold(t, 5.2, 5.3, 5.32, 5.6)), look = hold(t, 2.6, 3.1, 4.2, 4.7);
    graze(p, a, 1 - 0.72 * look, 0.025 + 0.05 * pull);
    chew(p, t * 2, 0.8);
    p.head({ left: 6 * wave(u), tilt: 3 * wave(u * 2), up: 5 * pull + 20 * look });
    p.neck({ left: 13 * wave(u) });
    p.breathe(u * 3, 0.5);
    listen(p, t, 'L', 34, 0.9, 1.9, 8); listen(p, t, 'R', 40, 2.7, 4.3, -10); listen(p, t, 'L', 30, 3, 4.4, -12);
    flick(p, t, 1.4); flick(p, t, 4.9);
    p.blink(blinks(t, 0.6, 2.8, 4.4));
  }),
  EatEnd: clip('Head up again', 'eat', 1, false, (p, t, _u, a) => (carried(p, a), graze(p, a, 1 - ramp(t, 0, 0.95)), chew(p, t * 2, 0.7 * (1 - ramp(t, 0.7, 1)))), { into: 'Idle' }),
  Browse: clip('Eat leaves from above', 'eat', 5, true, (p, t, u, a) => {
    carried(p, a);
    // stretched to the leaves, a twig drawn through the lips and torn off
    const k = hold(t, 0.1, 0.8, 2.2, 3.1), pull = hold(t, 1.5, 1.95, 2.0, 2.2);
    p.up += 5 * k;
    p.z += 0.08 * k;
    p.y += 0.02 * k;
    p.leg('FL', { ahead: 0.14 }).leg('FR', { ahead: -0.06 }).leg('HL', { ahead: -0.05 });
    p.neck({ up: (20 - 0.7 * M(a).neck) * k - 5 * pull, left: 8 * k * wave(t * 0.4) }).head({ up: 38 * k - 16 * pull, left: 12 * k * wave(t * 0.5), tilt: 12 * k * wave(t * 0.7) });
    p.jaw(13 * Math.max(hold(t, 0.6, 0.75, 0.8, 0.95), hold(t, 1.05, 1.18, 1.22, 1.36)));
    chew(p, t * 2, 0.9 * hold(t, 2.4, 2.7, 4.6, 5));
    p.breathe(u * 2, 0.6);
    p.ears({ back: 6 * k });
    listen(p, t, 'R', 44, 3.2, 4.4, 10);
    flick(p, t, 3.4);
    p.blink(blinks(t, 0.7, 2.3, 4.1));
  }, { marks: { bite: 1.05 } }),
  BrowseHigh: clip('Up on its hind legs for the leaves', 'eat', 5, true, (p, t, u, a) => {
    carried(p, a);
    // it stands like a gerenuk, the forelegs let hang, and shifts a hind foot now and then to keep its balance
    const pull = Math.max(hold(t, 1.0, 1.4, 1.45, 1.65), hold(t, 3.2, 3.6, 3.65, 3.85)), s = wave(u);
    p.shift('H', { ahead: 0.16 });
    heave(p, a, 60 + 2 * wave(u * 2));
    p.hips(16);
    p.x += 0.03 * s;
    const st = hold(t, 2.2, 2.35, 2.4, 2.6);
    p.shift('HL', { out: 0.03, up: 0.05 * st, ahead: 0.05 }).shift('HR', { ahead: -0.06, out: 0.02 });
    p.leg('FL', { free: 1, joints: [30 + 5 * wave(u * 2), 34, -92 + 6 * s, -40] }).leg('FR', { free: 1, joints: [40 - 5 * wave(u * 2), 24, -84 - 6 * s, -36] });
    p.neck({ up: 10 - 0.5 * M(a).neck - 6 * pull, left: 9 * s }).head({ up: 18 - 14 * pull, left: 10 * wave(u + 0.1), tilt: 9 * wave(u * 2) });
    p.jaw(13 * Math.max(hold(t, 0.4, 0.55, 0.6, 0.75), hold(t, 0.8, 0.92, 0.96, 1.1), hold(t, 2.9, 3.05, 3.1, 3.25)));
    chew(p, t * 2, 0.8 * Math.max(hold(t, 1.7, 1.9, 2.6, 2.8), hold(t, 3.9, 4.1, 4.8, 5)));
    p.breathe(u * 3, 0.6);
    p.ears({ back: 10 });
    listen(p, t, 'L', 40, 1.9, 2.8, 8); listen(p, t, 'R', 40, 4, 4.8, 8);
    p.tail({ up: 44 + 8 * pull, wave: 6, at: u * 2 });
    p.blink(blinks(t, 0.9, 2.7, 3.7));
  }, { marks: { bite: 0.9 } }),
  PawSnow: clip('Dig for food', 'eat', 5.2, true, (p, t, u, a) => {
    carried(p, a);
    // the forefoot strikes through the snow three times, and then the muzzle goes into the hole
    const dig = hold(t, 0, 0.3, 2.2, 2.6), s = (t / 0.75) % 1, up = dig * hold(s, 0, 0.24, 0.36, 0.52), fw = keys(s, [[0, -0.14], [0.36, 0.42], [0.5, 0.4], [0.86, -0.2], [1, -0.14]]) * dig;
    graze(p, a, 0.45 * dig + 0.98 * hold(t, 2.4, 3, 4.5, 5.1), 0.035);
    p.x -= 0.05 * dig;
    p.z -= 0.04 * dig;
    p.leg('FL', { ahead: fw + 0.1 * (1 - dig), up: 0.22 * up + 0.01 * dig, flex: 78 * up, curl: 44 * up, flat: 1 - 0.8 * up, tip: 18 * dig * hold(s, 0.45, 0.6, 0.85, 1) });
    chew(p, t * 2, 0.8 * hold(t, 3, 3.2, 4.6, 5));
    p.head({ left: 8 * wave(t * 0.8) * hold(t, 2.8, 3.2, 4.2, 4.6), up: 17 * dig });
    p.breathe(u * 3, 0.6);
    p.ears({ back: 5 + 7 * dig });
    listen(p, t, 'R', 44, 3.2, 4.2);
    flick(p, t, 3.9);
    p.blink(blinks(t, 1.3, 3.5));
  }),
  ScratchEar: clip('Scratch its ear with a hind hoof', 'feel', 3, true, (p, t, u, a) => {
    carried(p, a);
    const k = hold(t, 0.15, 0.7, 2.3, 2.85), s = hold(t, 0.7, 0.85, 2.1, 2.3) * wave(t * 5);
    p.x -= 0.06 * k;
    p.y -= 0.09 * k;
    p.roll += 6 * k;
    p.spine({ left: 26 * k, arch: 12 * k });
    p.neck({ left: 44 * k, up: (-44 - 0.7 * M(a).neck) * k }).head({ left: 24 * k, tilt: 26 * k, up: -10 * k + 1.5 * s });
    p.leg('HL', { flat: 1 - k, up: 1.0 * k + 0.035 * s, ahead: 1.08 * k + 0.03 * s, out: 0.12 * k, splay: 16 * k, curl: 34 * k });
    p.shift('HR', { ahead: 0.1 * k, out: -0.06 * k });
    p.ears({ out: 26 * k, back: 10 * k }, 'L');
    p.blink(0.8 * k);
    p.breathe(u * 2, 0.5);
    p.tail({ up: 20 * k });
  }),
  Groom: clip('Lick its flank', 'feel', 4, true, (p, t, u, a) => {
    carried(p, a);
    const k = hold(t, 0.1, 0.8, 3.1, 3.8), s = k * wave(t * 1.75), w = broad(a);
    p.spine({ left: 16 * k });
    p.neck({ left: (104 - 34 * w) * k, up: (-24 + 14 * w - 0.6 * M(a).neck) * k + 5 * s }).head({ left: (44 - 14 * w) * k, up: 4 * k + 11 * s, tilt: (-8 + 40 * w) * k });
    p.jaw(7 * k + 5 * s);
    p.x += 0.03 * k;
    p.ears({ back: 18 * k });
    listen(p, t, 'R', 40, 1.6, 2.6);
    flick(p, t, 2.5);
    p.breathe(u * 2, 0.5);
    p.blink(Math.max(0.35 * k, blinks(t, 0.5, 2.2)));
  }),
  StampFoot: clip('Stamp and stare', 'voice', 2.4, false, (p, t, _u, a) => {
    carried(p, a);
    // something is there: the foot is lifted slowly and brought down hard, twice, and it blows through its nose
    const k = hold(t, 0, 0.3, 1.9, 2.4), up = Math.max(hold(t, 0.25, 0.62, 0.7, 0.8), hold(t, 1.05, 1.35, 1.42, 1.52)), hit = Math.max(hold(t, 0.78, 0.81, 0.83, 1.02), hold(t, 1.5, 1.53, 1.55, 1.75));
    p.neck({ up: 13 * k - 4 * hit }).head({ up: -4 * k - 5 * hit });
    p.y -= 0.018 * hit;
    p.x += 0.02 * k;
    p.leg('FR', { up: 0.34 * up, ahead: 0.12 * up, flex: 84 * up, curl: 50 * up, flat: 1 - 0.9 * Math.min(1, up * 3) });
    p.ears({ back: -16 * k + 10 * hit });
    p.jaw(4 * hit);
    p.tail({ up: 74 * k });
    p.blink(0.5 * hit);
  }, { marks: { stamp: 0.8, call: 0.8 } }),
  Happy: clip('Gambol', 'feel', 1.8, true, (p, t, u, a) => {
    carried(p, a, 0.5);
    // two hops, to one side and to the other, and the heels up behind
    for (const [t0, s] of [[0.1, 1], [1.0, -1]] as const) {
      const rise = 0.3 * thrown(t, t0 + 0.14, t0 + 0.56), w = hold(t, t0 - 0.12, t0 + 0.06, t0 + 0.1, t0 + 0.2), air = hold(t, t0 + 0.11, t0 + 0.18, t0 + 0.5, t0 + 0.56), land = hold(t, t0 + 0.52, t0 + 0.62, t0 + 0.64, t0 + 0.82);
      p.y += -0.08 * w + rise - 0.07 * land;
      p.up += 6 * w - 13 * hold(t, t0 + 0.16, t0 + 0.34, t0 + 0.38, t0 + 0.6);
      p.left += 7 * s * air;
      p.spine({ arch: 8 * w + 6 * air, left: -8 * s * air });
      p.neck({ up: 5 * w - 8 * air, left: 10 * s * air }).head({ tilt: 12 * s * air, up: 6 * air });
      if (air > 0) { fly(p, a, 'F', air, { up: 0.12 * air, flex: 58 * air, curl: 40 * air, ahead: 0.05 * air }); fly(p, a, 'H', air, { up: 0.16 * air, ahead: -0.2 * air, curl: 50 * air, flex: 20 * air }); }
    }
    p.tail({ up: 84, left: 26 * wave(u * 4) });
    p.ears({ back: 6 + 12 * wave(u * 2) });
    p.jaw(5);
  }),
  Scared: clip('Tremble', 'feel', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    p.y -= 0.13;
    p.z -= 0.07;
    p.up += 3;
    p.hips(13);
    p.spine({ arch: 12 });
    p.leg('F', { ahead: 0.1, out: 0.04 }).leg('H', { ahead: 0.12 });
    p.neck({ up: 4 }).head({ up: 5 + 1.2 * wave(t * 12.5), left: 9 * wave(u) });
    p.x += 0.004 * wave(t * 12.5);
    p.ears({ back: 38, out: 10 });
    p.tail({ up: -26 });
    p.look(12 * wave(u));
    p.breathe(u * 5, 1.2);
    p.blink(blinks(t, 0.8, 1.6));
  }),

  Call: clip('Bark', 'voice', 1.9, false, (p, t, _u, a) => (carried(p, a), bark(p, t, a, [0.42, 0.95])), { marks: { call: 0.42 } }),
  Threaten: clip('Show what it has on its head', 'fight', 3, true, (p, t, u, a) => {
    carried(p, a);
    if (armed(a) > 0.2) {
      present(p, a, 0.62 + 0.1 * wave(u * 2), 0.8);
      p.neck({ left: 12 * wave(u) }).head({ tilt: 13 * wave(u + 0.1), left: 6 * wave(u + 0.05) });
      const s = hold(t, 0.4, 0.6, 1.7, 1.9), q = ((t - 0.4) / 0.65) % 1, up = s * hold(q, 0, 0.24, 0.36, 0.52);
      p.leg('FR', { ahead: s * keys(q, [[0, -0.1], [0.36, 0.3], [0.5, 0.28], [0.86, -0.18], [1, -0.1]]), up: 0.18 * up, flex: 70 * up, curl: 40 * up, flat: 1 - 0.8 * up });
      p.x += 0.04 * s;
    } else {
      // what has nothing puts its ears down and its chin up, and lifts a hoof
      p.neck({ up: 14 }).head({ up: 16, left: 6 * wave(u) });
      const up = hold(t, 0.7, 1.05, 1.5, 1.7);
      p.leg('FL', { up: 0.4 * up, ahead: 0.22 * up, flex: 70 * up, curl: 40 * up, flat: 1 - up });
    }
    p.ears({ back: 48, out: 6 });
    p.tail({ up: 20 });
    p.breathe(u * 3, 1.2);
    p.blink(0.2);
  }),
  Attack: clip('Thrust with its head', 'fight', 1.15, false, (p, t, _u, a) => {
    carried(p, a);
    const w = hold(t, 0, 0.3, 0.34, 0.48), s = hold(t, 0.34, 0.48, 0.56, 1.05), hook = hold(t, 0.46, 0.6, 0.64, 1.0);
    present(p, a, Math.max(0.9 * w, s * (1 - 0.55 * hook)));
    p.z += -0.16 * w + 0.34 * s;
    p.y += -0.09 * w - 0.02 * s;
    p.spine({ arch: 13 * w - 9 * s });
    p.head({ up: 17 * hook, tilt: 13 * hook });
    p.leg('FL', { ahead: -0.04 * w + 0.4 * s, up: 0.12 * hold(t, 0.34, 0.41, 0.41, 0.49), flex: 40 * hold(t, 0.34, 0.41, 0.41, 0.49) });
    p.leg('FR', { ahead: 0.26 * s, up: 0.1 * hold(t, 0.38, 0.45, 0.45, 0.52) });
    p.leg('H', { tip: 26 * s });
    p.ears({ back: 48 * Math.max(w, s) });
    p.tail({ up: 40 * s });
    p.blink(0.6 * s);
  }, { marks: { hit: 0.52 } }),
  Box: clip('Up and strike with the forefeet', 'fight', 2.2, false, (p, t, _u, a) => {
    carried(p, a);
    const w = hold(t, 0, 0.28, 0.32, 0.52), k = keys(t, [[0.28, 0], [0.75, 1.03], [1, 0.98], [1.3, 1], [1.82, 0], [2.2, 0]]), land = hold(t, 1.76, 1.88, 1.92, 2.2), s = hold(t, 0.66, 0.8, 1.35, 1.55), v = wave(t * 2.1);
    p.y -= 0.12 * w + 0.08 * land;
    p.hips(10 * w);
    p.shift('H', { ahead: 0.14 * w + 0.1 * k });
    heave(p, a, 54 * k);
    p.hips(12 * k);
    const d = smoothstep(0.02, 0.3, k), J = (q: number) => [lerp(20, 52, k) + 16 * s * q, 26 - 22 * s * q, -72 + 54 * s * q, -40];
    p.leg('FL', { free: d, joints: J(v) }).leg('FR', { free: d, joints: J(-v) });
    p.neck({ up: -6 * w + 4 * k }).head({ up: 16 * k });
    p.jaw(6 * s);
    p.ears({ back: 52 * hold(t, 0.1, 0.4, 1.6, 2.1) });
    p.tail({ up: 60 * k });
    p.blink(0.3 * s);
  }, { marks: { hit: 0.85, land: 1.82 } }),
  Clash: clip('Lock heads and push', 'fight', 3, true, (p, t, u, a) => {
    carried(p, a);
    // forehead to forehead, the hind legs driving, a heave and a wrench to one side and the other
    const s = 0.5 + 0.5 * wave(u * 2), w = wave(u);
    present(p, a, 1);
    p.z += 0.1 + 0.09 * s;
    p.y -= 0.08 + 0.04 * s;
    p.hips(6 + 8 * s);
    p.spine({ arch: 9 * s, left: 7 * w });
    p.neck({ left: 9 * w }).head({ tilt: 20 * w, left: -5 * w, up: 4 * s });
    p.x += 0.05 * w;
    p.leg('FL', { ahead: 0.2, out: 0.06 }).leg('FR', { ahead: -0.02, out: 0.06 });
    const st = (id: string, at: number, base: number) => { const q = (((u * 2 - at) % 1) + 1) % 1, up = hold(q, 0, 0.12, 0.14, 0.28); p.leg(id, { ahead: base + 0.1 * keys(q, [[0, -1], [0.28, 1], [1, -1]]), up: 0.09 * up, flat: 1 - 0.7 * up, tip: 24 * hold(q, 0.6, 0.95, 0.97, 1) + 24 * (1 - smoothstep(0, 0.1, q)), out: 0.05 }); };
    st('HL', 0.1, -0.04);
    st('HR', 0.6, -0.16);
    p.ears({ back: 50 });
    p.tail({ up: 30, wave: 8, at: u * 2 });
    p.jaw(4 * s);
    p.blink(0.5);
  }),
  Hurt: clip('Hit', 'fight', 0.8, false, (p, t, _u, a) => {
    carried(p, a);
    const k = keys(t, [[0, 0], [0.09, 1], [0.26, 0.7], [0.62, -0.06], [0.8, 0]]);
    p.x -= 0.1 * k;
    p.z -= 0.06 * k;
    p.y -= 0.08 * k;
    p.roll += 6 * k;
    p.spine({ left: 14 * k, arch: 8 * k });
    p.neck({ up: 12 * k, left: 14 * k }).head({ tilt: 11 * k, up: 14 * k });
    p.leg('FL', { up: 0.14 * hold(t, 0.05, 0.16, 0.22, 0.4), flex: 50 * hold(t, 0.05, 0.16, 0.22, 0.4) });
    p.jaw(17 * hold(t, 0, 0.08, 0.2, 0.42));
    p.ears({ back: 44 * k });
    p.tail({ up: 60 * k });
    p.blink(hold(t, 0, 0.06, 0.25, 0.42));
  }),
  Die: clip('Fall and lie dead', 'fight', 2.2, false, (p, t, _u, a) => {
    carried(p, a);
    // the forelegs go, then it falls over to its side
    const b = hold(t, 0, 0.45, 0.6, 1.05), k = keys(t, [[0.45, 0], [1.2, 1.03], [1.4, 0.99], [1.55, 1]]);
    p.y -= 0.34 * b;
    p.up -= 13 * b;
    p.neck({ up: 22 * hold(t, 0, 0.25, 0.4, 0.9) }).head({ up: 20 * hold(t, 0.05, 0.3, 0.4, 0.9) });
    dead(p, a, Math.max(0, k));
    p.head({ tilt: 5 * ring(t - 1.25, 2, 0.5) });
    p.jaw(10 * ramp(t, 0.1, 0.4));
    p.ears({ back: 26 * ramp(t, 0, 0.3) * (1 - 0.5 * ramp(t, 1.2, 1.7)) });
    p.blink(ramp(t, 1.3, 1.8));
  }, { into: 'Dead', marks: { fall: 1.2 } }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => {
    carried(p, a);
    dead(p, a, 1);
    p.jaw(10);
    p.ears({ back: 13 });
    p.blink(1);
  }),
};
/** On its right side, `k` of the way; what it has on its head holds that up off the ground. */
function dead(p: APose, a: ClipContext, k: number): void {
  const f = smoothstep(0.1, 0.8, k), w = armed(a), wide = a.options.antlers === 'shovels' ? 1.5 : a.options.antlers ? 1 : a.options.horns === 'hooks' ? 0.7 : 0.35;
  p.roll += 86 * k;
  p.lie = smoothstep(0.35, 1, k);
  p.sink = 0.02;
  for (const [id, js] of [['FL', [10, 14, -20, -24]], ['FR', [24, 8, -26, -22]], ['HL', [-10, -14, 16, -18]], ['HR', [6, -22, 24, -18]]] as const) p.leg(id, { free: f, joints: [...js] });
  p.neck({ up: (-M(a).neck - 24) * f, left: 24 * w * wide * f }).head({ up: 6 * f, tilt: 40 * w * wide * f, left: 8 * w * f });
  p.tail({ up: -M(a).tail * f });
}
