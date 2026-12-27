import { fights } from './clips/fight';
import { Matrix4, Vector3 } from 'three';
import { clamp, hash, lerp, smoothstep } from '../core/math';
import type { Skin } from '../core/bones';
import { addGrid, sweep } from '../core/builder';
import { ball, facing } from '../core/prims';
import { carried, down, HUNTING, lean, lie, QUADRUPED, sit } from './clips/quadruped';
import type { Flesh } from './flesh';
import { Gait, stride } from './gait';
import { curve, Kit, RingPoint } from './kit';
import { edge, noise, RGB, Spot } from './paint';
import { APose, blinks, hold, keys, ramp, ring, wave } from './pose';
import { quadruped, QuadJoints, shaped, Skel, V3, YZ } from './skel';
import type { AnimalClip, ClipContext, ClipKind, SliderDef, Traits } from './types';

/**
 * What the big cats have in common: one body with its weight in front (blades that stand over a long low back, thick
 * legs, big paws, a broad muzzle with its whisker pads and a chin), and how its kinds differ, as numbers (`CatForm`).
 * `lion.ts`, `tiger.ts` and `leopard.ts` are this body with a coat, a mane or a tail of their own; the clips and the
 * things they share are below.
 */
const JOINTS: QuadJoints = {
  body: [0.475, 0], loin: [0.485, -0.13], hips: [0.485, -0.27], chest: [0.465, 0.13],
  neck: [[0.5, 0.265], [0.525, 0.322], [0.546, 0.37]], head: [0.562, 0.412], jaw: [0.562, 0.457],
  tail: [[0.487, -0.385], [0.44, -0.455], [0.36, -0.505], [0.265, -0.535], [0.175, -0.565], [0.11, -0.625], [0.095, -0.7], [0.125, -0.765]],
  fore: { x: 0.092, foot: 0.08, blade: [0.52, 0.17], shoulder: [0.4, 0.275], elbow: [0.285, 0.155], wrist: [0.092, 0.182], ball: [0.028, 0.215] },
  hind: { x: 0.086, foot: 0.088, hip: [0.45, -0.31], knee: [0.285, -0.195], hock: [0.142, -0.385], ball: [0.028, -0.335] },
};

/** How a kind of cat differs from the others: factors on the one body, 1 as a lioness has them. */
export interface CatForm {
  /** The head against the body, and in it: the muzzle's length, width and depth, the vault of the skull, the cheekbones, the chin, the bridge of the nose (width, and how far it is dished: 0 straight). */
  head: number;
  muzzle: number;
  wide: number;
  deep: number;
  dome: number;
  cheek: number;
  chin: number;
  bridge: number;
  dish: number;
  /** The eye: out, up, ahead (in the head's own units) and how big. */
  eye: V3;
  eyeR: number;
  /** The neck, the chest, the belly (over 1 it hangs, under 1 it is drawn up as a greyhound's), the haunch, the bones of the legs, the paws. */
  neck: number;
  chest: number;
  belly: number;
  haunch: number;
  bone: number;
  paw: number;
  /** The tail's thickness at its root and at its end. */
  tail: [number, number];
  /** How much fur stands on the skin, reference units. */
  fat: number;
}
export const FORM: CatForm = { head: 1.32, muzzle: 1, wide: 1, deep: 1, dome: 1, cheek: 1, chin: 1, bridge: 1, dish: 0, eye: [0.0425, 0.0575, 0.1165], eyeR: 0.0158, neck: 1, chest: 1, belly: 1, haunch: 1, bone: 1.1, paw: 1.25, tail: [1, 1], fat: 0 };

/** The sliders every one of them has. */
export const CAT_SLIDERS: Record<string, SliderDef> = {
  legs: { label: 'Legs', min: 0.6, max: 1.4 },
  trunk: { label: 'Length', min: 0.75, max: 1.25 },
  bulk: { label: 'Bulk', min: 0.7, max: 1.4 },
  withers: { label: 'Shoulders', min: 0.6, max: 1.6 },
  waist: { label: 'Belly', min: 0.7, max: 1.3 },
  neck: { label: 'Neck', min: 0.6, max: 1.3 },
  head: { label: 'Head', min: 0.75, max: 1.45 },
  muzzle: { label: 'Muzzle', min: 0.5, max: 1.3 },
  face: { label: 'Width of its face', min: 0.8, max: 1.25 },
  paws: { label: 'Paws', min: 0.75, max: 1.5 },
  tail: { label: 'Tail', min: 0.25, max: 1.4 },
  ears: { label: 'Ears', min: 0.6, max: 1.6 },
  eyes: { label: 'Eyes', min: 0.8, max: 1.5 },
  fur: { label: 'Fur', min: 0, max: 1.8, def: 0.3 },
};

/** What the sliders make of a kind's form. */
export const formed = (t: Traits, f: Partial<CatForm> = {}): CatForm => {
  const g = { ...FORM, ...f }, b = t.body;
  return { ...g, wide: g.wide * (0.4 + 0.6 * b.face), cheek: g.cheek * b.face, belly: g.belly * b.waist, fat: g.fat + 0.008 * b.fur };
};
/** The size its head is drawn at: more than life, and more yet in a cartoon. */
export const headOf = (t: Traits, f: CatForm): number => f.head * t.body.head * (1 + 0.2 * t.toon);
/** How far ahead of the head's joint the muzzle ends, in the head's own units. */
export const snout = (t: Traits, f: CatForm): number => 0.112 + 0.083 * t.body.muzzle * f.muzzle;

export function catSkeleton(t: Traits, f: CatForm): Skel {
  const b = t.body, [hy0, hz] = JOINTS.head, [ex, ey, ez] = f.eye, big = headOf(t, f), more = ((b.withers ?? 1) - 1) * 0.085, { fore, hind } = JOINTS;
  // (higher at the shoulders than at the hips, or lower: the forelegs longer above the wrist, and all that hangs on them)
  const U = ([y, z]: YZ): YZ => [y + more * clamp((z - hind.hip[1]) / (fore.shoulder[1] - hind.hip[1]), 0, 1), z], P = ([y, z]: YZ): YZ => [y + more * smoothstep(0.06, 0.4, y), z], hy = hy0 + more;
  const J: QuadJoints = { ...JOINTS, body: U(JOINTS.body), loin: U(JOINTS.loin), hips: U(JOINTS.hips), chest: U(JOINTS.chest), neck: JOINTS.neck.map(U), head: U(JOINTS.head), jaw: U(JOINTS.jaw), fore: { ...fore, blade: P(fore.blade), shoulder: P(fore.shoulder), elbow: P(fore.elbow), wrist: P(fore.wrist) } };
  // (a tail that is longer than the legs are high lies out along the ground, and does not go into it)
  const flat = (q: QuadJoints): QuadJoints => ({ ...q, tail: q.tail.map(([y, z], i) => { const low = 0.03 * f.tail[1] + 0.03 + 0.012 * i; return [y < low + 0.06 ? low + 0.06 * Math.exp((y - low) / 0.06 - 1) : y, z]; }) });
  const s = quadruped(flat(shaped({ ...J, eye: [ex, hy + ey, hz + ez], ear: [[0.056, hy + 0.09, hz + 0.03], [0.07, hy + 0.115, hz + 0.024], [0.082, hy + 0.15, hz + 0.02]] }, { legs: b.legs, trunk: b.trunk, neck: b.neck, tail: b.tail, head: big, wide: 0.72 + 0.28 * b.bulk * f.chest })));
  const h = (y: number, z: number): V3 => { const j = s.j('Head'); return [0, j[1] + y * big, j[2] + z * big]; };
  s.bone('Tongue', 'Jaw', h(-0.036, 0.075));
  // the points of the shoulder blades, which rise over the back as the weight comes on a foreleg. They turn about a
  // place far behind them, so that turning lifts them (`blades`)
  const c = s.j('LeftBlade');
  s.pair('Withers', 'Chest', [c[0], c[1], c[2] - 0.17]);
  return s;
}

/** A paw: a broad pad, four toes, and the wrist pad behind it. */
function paw(f: Flesh, at: V3, bone: string, r: number): void {
  const [x, y, z] = at;
  f.ball({ part: 'paw', bone, at: [x, y - 0.0285 + 0.0305 * r, z + 0.004], r: [0.042 * r, 0.031 * r, 0.047 * r], k: 0.016 });
  for (const [dx, dz, s] of [[-0.03, 0.021, 0.92], [-0.0105, 0.036, 1], [0.0115, 0.036, 1], [0.031, 0.02, 0.92]]) f.ball({ part: 'paw', bone, at: [x + dx * r, y - 0.028 + 0.0195 * r * s, z + 0.004 + dz * r], r: [0.0138 * r * s, 0.0195 * r * s, 0.0235 * r * s], k: 0.005 });
}

/** The body in one skin. */
export function catFlesh(k: Kit, F: CatForm): void {
  const f = k.flesh, w = k.b('bulk'), hs = headOf(k.traits, F), L = snout(k.traits, F), fat = F.fat, h = k.local('Head', hs), mz = k.b('muzzle') * F.muzzle;
  f.cell = 0.0125;
  const [, by, bz] = k.j('Body'), [, ly, lz] = k.j('Loin'), [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest'), [, sy, sz] = k.j('LeftUpperArm'), g = w * F.chest, b = F.belly * w, hn = w * F.haunch;
  // the trunk: a deep chest, a long level back, a belly that is not drawn up much, a rump that falls away to the tail
  f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.05, keys: [
    { p: [0, hy - 0.035, hz - 0.115], r: [0.052 * hn, 0.055 + fat, 0.06] },
    { p: [0, hy - 0.03, hz - 0.02], r: [0.09 * hn + fat, 0.078 + fat, 0.09 * w] },
    { p: [0, ly - 0.032, lz - 0.01], r: [0.096 * b + fat, 0.074 + fat, 0.112 * b + fat] },
    { p: [0, by - 0.038, bz], r: [0.114 * (0.5 * b + 0.5 * g) + fat, 0.086 + fat, 0.126 * (0.55 * b + 0.45 * g) + fat] },
    { p: [0, cy - 0.052, cz - 0.01], r: [0.12 * g + fat, 0.1 + fat, 0.137 * g + fat] },
    { p: [0, sy + 0.032, sz - 0.03], r: [0.1 * g + fat, 0.1 + fat, 0.108 * g + fat] },
    { p: [0, sy + 0.03, sz + 0.045], r: [0.062 * g + fat, 0.075, 0.075 * g + fat] },
  ] });
  // the neck: as thick as the head, from between the blades
  const n = [1, 2, 3].map((i) => k.j(`Neck${i}`)), nk = F.neck * (0.45 + 0.55 * w);
  f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'], k: 0.05, keys: [
    { p: [0, n[0][1] - 0.05, n[0][2] - 0.05], r: [0.108 * nk + fat, 0.094 + fat, 0.118 * nk] },
    { p: [0, n[1][1] - 0.03, n[1][2] - 0.01], r: [0.1 * nk + fat * 1.3, 0.088 + fat, 0.114 * nk + fat * 1.6] },
    { p: [0, n[2][1] - 0.012, n[2][2]], r: [0.092 * nk + fat * 1.3, 0.08 + fat, 0.103 * nk + fat * 1.8] },
    { p: h(0, 0.022, 0.02), r: [0.066 * hs, 0.056 * hs, 0.068 * hs] },
  ] });
  f.both(() => {
    // the points of the shoulder blades over the back
    const q = k.j('LeftBlade');
    f.ball({ part: 'blade', bone: 'LeftWithers', at: [0.05 * (0.6 + 0.4 * g), q[1] - 0.012 + fat * 0.6, q[2] - 0.012], r: [0.03, 0.068, 0.056], k: 0.045, turn: [-24, 0, 14] });
  });

  // the head: a long low vault, broad cheekbones, a heavy square muzzle
  f.ball({ part: 'head', bone: 'Head', at: h(0, 0.044, 0.042), r: [0.077 * hs, 0.062 * hs * F.dome, 0.088 * hs], k: 0.03 * hs });
  f.tube({ part: 'head', bones: ['Head'], k: 0.022 * hs, e: 2.5, keys: [
    { p: h(0, 0.072 * F.dome, 0.06), r: [0.05 * hs, 0.03 * hs] },
    { p: h(0, 0.062 - 0.008 * F.dish, 0.118), r: [0.031 * hs * F.bridge, 0.025 * hs] },
    { p: h(0, 0.034, L - 0.016), r: [0.024 * hs * F.bridge, 0.02 * hs] },
  ] });
  f.tube({ part: 'muzzle', bones: ['Head'], k: 0.024 * hs, e: 2.6, cap: 0.7, keys: [
    { p: h(0, 0.006, 0.075), r: [0.057 * hs * F.wide, 0.036 * hs, 0.062 * hs * F.deep] },
    { p: h(0, 0.002, 0.09 + 0.045 * mz), r: [0.049 * hs * F.wide, 0.032 * hs, 0.06 * hs * F.deep] },
    { p: h(0, 0.002, L - 0.022), r: [0.037 * hs * F.wide, 0.03 * hs, 0.052 * hs * F.deep] },
  ] });
  f.ball({ part: 'chin', bone: 'Jaw', at: h(0, -0.052 * F.deep, L - 0.036), r: [0.03 * hs * F.wide, 0.0215 * hs * F.chin, 0.033 * hs], k: 0.016 * hs });
  f.both(() => {
    f.ball({ part: 'head', bone: 'Head', at: h(0.05 * F.cheek, 0.018, 0.066), r: [0.038 * hs, 0.046 * hs, 0.054 * hs], k: 0.028 * hs });
    f.ball({ part: 'head', bone: 'Head', at: h(F.eye[0] - 0.005, F.eye[1] + 0.0215, F.eye[2] - 0.008), r: [0.027 * hs, 0.011 * hs, 0.026 * hs], k: 0.016 * hs, turn: [0, 0, 14] });
    // the whisker pads
    f.ball({ part: 'muzzle', bone: 'Head', at: h(0.024 * F.wide, -0.01, L - 0.022), r: [0.029 * hs * F.wide, 0.0295 * hs, 0.034 * hs], k: 0.008 * hs, turn: [0, 0, 24] });
    f.dig({ cut: 'socket', at: h(F.eye[0] + 0.0015, F.eye[1], F.eye[2] + 0.004), r: 0.88 * F.eyeR * k.b('eyes') * hs, k: 0.008 * hs });
    // from the inner corner of the eye down beside the nose, and the fold of the cheek
    f.crease([h(F.eye[0] - 0.014, F.eye[1] - 0.012, F.eye[2] + 0.014), h(0.026 * F.wide, 0.028, 0.14), h(0.03 * F.wide, 0.018, L - 0.03)], 0.007 * hs, 0.004 * hs);
    f.crease([h(0.056 * F.wide, 0.01, 0.112), h(0.058 * F.wide, -0.012, 0.102), h(0.048 * F.wide, -0.03, 0.088)], 0.008 * hs, 0.0035 * hs);
    f.dig({ cut: 'nostril', at: h(0.0125 * F.bridge, 0.028, L + 0.001), r: [0.0035 * hs, 0.0045 * hs, 0.007 * hs], k: 0.003 * hs });
  });
  f.crease([h(0, 0.024, L + 0.004), h(0, 0.006, L + 0.011), h(0, -0.03, L + 0.01)], 0.0045 * hs, 0.005 * hs);
  f.crease([h(0, 0.112 * F.dome, 0.06), h(0, 0.092, 0.1), h(0, 0.078, 0.125)], 0.008 * hs, 0.0035 * hs);
  // the mouth, lower than its corner in front, where the pads hang over it and part under the nose
  f.mouth({ corner: h(0, -0.021, 0.086), tip: h(0, -0.036, L + 0.02), open: 8, gap: 0.0045 * hs, sag: 0.002 * hs });
  // (called something else than the inside of the mouth, so that the paint has a say in it: dark lips, and red only behind them)
  for (const m of (f as unknown as { wedges: { cut: string }[] }).wedges) m.cut = 'lips';
  f.dig({ cut: 'mouth', at: h(0, -0.03, (0.084 + L - 0.018) / 2), r: [0.026 * hs * F.wide, 0.013 * hs, ((L - 0.102) / 2 + 0.004) * hs], k: 0.004 });
  f.dig({ cut: 'lip', at: h(0, -0.036, L + 0.007), r: [0.0085 * hs, 0.0095 * hs, 0.0085 * hs * Math.min(1, mz)], k: 0.004 * hs });

  // the legs
  f.both(() => {
    const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j)), t = F.bone * (0.6 + 0.4 * w), pw = F.paw * k.b('paws') * (0.8 + 0.2 * w), ft = fat * 0.7;
    f.limb('fore', 0.045, () => {
      f.tube({ part: 'foreleg', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], side: [1, 0, 0], k: 0.02, keys: [
        { p: [sh[0] * 0.72, sh[1] + 0.095, sh[2] - 0.085], r: [0.04 * g + ft, 0.075] },
        { p: [sh[0] * 0.98, sh[1] + 0.008, sh[2] - 0.035], r: [0.05 * g + ft, 0.074] },
        { p: [el[0], (sh[1] + el[1]) / 2 - 0.012, (sh[2] + el[2]) / 2 - 0.004], r: [0.049 * t + ft, 0.07 * t] },
        { p: [el[0], el[1] - 0.012, el[2] + 0.014], r: [0.043 * t + ft, 0.053 * t + ft, 0.054 * t + ft] },
        { p: [el[0], lerp(el[1], wr[1], 0.55), lerp(el[2], wr[2], 0.55) + 0.006], r: [0.036 * t + ft, 0.041 * t + ft] },
        { p: [wr[0], wr[1] + 0.012, wr[2] + 0.002], r: [0.032 * t + ft, 0.034 * t + ft] },
        { p: [ba[0], ba[1] + 0.034, ba[2] - 0.016], r: [0.035 * t + ft * 0.6, 0.032 * t] },
      ] });
      paw(f, ba, 'LeftPaw', pw);
    });
    f.limb('hind', 0.05, () => {
      f.tube({ part: 'hindleg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.02, keys: [
        { p: [hp[0] * 0.78, hp[1] + 0.004, hp[2] + 0.012], r: [0.056 * hn + ft, 0.092] },
        { p: [kn[0] + 0.004, (hp[1] + kn[1]) / 2 + 0.006, (hp[2] + kn[2]) / 2 - 0.018], r: [0.055 * hn + ft, 0.083 * (0.5 + 0.5 * hn)] },
        { p: [kn[0] + 0.004, kn[1] - 0.004, kn[2] - 0.028], r: [0.043 * t + ft, 0.056 * t + ft] },
        { p: [ho[0], lerp(kn[1], ho[1], 0.55), lerp(kn[2], ho[2], 0.55) + 0.004], r: [0.031 * t + ft, 0.039 * t + ft] },
        { p: [ho[0], ho[1] + 0.004, ho[2] + 0.006], r: [0.026 * t + ft * 0.8, 0.031 * t + ft * 0.6] },
        { p: [bt[0], (ho[1] + bt[1]) / 2 + 0.004, (ho[2] + bt[2]) / 2], r: [0.028 * t + ft * 0.6, 0.027 * t] },
        { p: [bt[0], bt[1] + 0.024, bt[2] - 0.006], r: [0.032 * t, 0.028 * t] },
      ] });
      paw(f, bt, 'LeftToe', pw * 0.94);
    });
    // drawn in: the edge of the blade, the long muscle of the arm, the haunch, the tendon over the hock
    f.crease([[sh[0] * 0.75, sh[1] + 0.13, sh[2] - 0.16], [sh[0] + 0.03, sh[1] + 0.04, sh[2] - 0.13], [el[0] + 0.035, el[1] + 0.045, el[2] - 0.052]], 0.014, 0.008);
    f.crease([[sh[0] * 0.9, sh[1] + 0.09, sh[2] - 0.02], [sh[0] + 0.045, sh[1] + 0.005, sh[2] - 0.03], [el[0] + 0.045, el[1] + 0.03, el[2] + 0.01]], 0.011, 0.005);
    f.crease([[hp[0], hp[1] + 0.045, hp[2] + 0.095], [hp[0] + 0.02, hp[1] - 0.04, hp[2] + 0.11], [kn[0] + 0.035, kn[1] + 0.03, kn[2] + 0.028]], 0.014, 0.008);
    f.crease([[hp[0] + 0.045, hp[1] - 0.02, hp[2] - 0.05], [kn[0] + 0.05, kn[1] + 0.06, kn[2] - 0.075], [kn[0] + 0.04, kn[1] - 0.02, kn[2] - 0.07]], 0.012, 0.0045);
    f.crease([[ho[0] + 0.026 * t, ho[1] + 0.07, ho[2] + 0.028], [ho[0] + 0.024 * t, ho[1] + 0.02, ho[2] + 0.02]], 0.008, 0.004);
    // a few ribs, where it is lean
    if (F.fat < 0.012) for (let i = 0; i < 3; i++) f.crease([[0.1 * g, cy + 0.0, cz - 0.075 - 0.036 * i], [0.115 * g, cy - 0.06, cz - 0.09 - 0.036 * i], [0.09 * g, cy - 0.125, cz - 0.075 - 0.036 * i]], 0.009, 0.0028);
  });
  f.finer('y', 0, 0.066, 1.6);
  f.finer('y', h(0, -0.06, 0)[1], h(0, 0.1, 0)[1], 1.8);
  f.finer('z', h(0, 0, 0.075)[2], h(0, 0, L + 0.015)[2], 1.9);

  const tail = k.skel.roles.tail, m = tail.length, r = (i: number) => lerp(0.0275 * F.tail[0], 0.0165 * F.tail[1], Math.pow(i / m, 0.8)) + fat * 0.5, last = k.j(tail[m - 1]), was = k.j(tail[m - 2]);
  f.limb('tail', 0.025, () => f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.02, keys: [
    { p: [0, hy - 0.012, hz - 0.075], r: 0.034 * F.tail[0] },
    ...tail.map((b2, i) => ({ p: k.j(b2), r: r(i) })),
    { p: [0, last[1] + (last[1] - was[1]) * 0.55 + 0.018 * k.b('tail'), last[2] + (last[2] - was[2]) * 0.72] as V3, r: r(m) },
  ] }));
}

export interface CatLook {
  /** The pupil: a big cat's is round, a lynx's a slit. */
  pupil?: 'round' | 'slit';
  lid?: number;
  slant?: number;
  /** The ear: round, or pointed with a tuft on it. */
  ear?: 'round' | 'tufted';
  earBig?: number;
  /** The upper fangs against the usual ones: a sabre-tooth's are 4. */
  fangs?: number;
  /** Where the ears sit, moved out and up. */
  earAt?: V3;
}
/** Eyes, ears, nose, teeth, tongue, whiskers and claws. */
export function catParts(k: Kit, F: CatForm, o: CatLook = {}): void {
  const hs = headOf(k.traits, F), L = snout(k.traits, F), h = k.local('Head', hs), head = k.on('Head'), jaw = k.on('Jaw'), W = F.wide;
  k.eye({ at: h(...F.eye), r: F.eyeR * k.b('eyes') * hs, dir: [0.36, 0.05, 1], iris: 0.84, pupil: o.pupil === 'slit' ? 0.62 : 0.4, shape: o.pupil ?? 'round', lid: (o.lid ?? 38) - 90 * Math.max(0, k.b('eyes') - 1), slant: (o.slant ?? 18) * clamp(1 - 3 * (k.b('eyes') - 1), 0.1, 1.4), rim: 0.3, glint: 0 });
  // (the light in the eye lies flat on it, or it stands out through the shut lid)
  k.sides((s, side) => {
    const r = F.eyeR * k.b('eyes') * hs * (1 + 0.12 * k.traits.toon), c = h(...F.eye), z = new Vector3(0.36 * s, 0.05, 1).normalize(), x = new Vector3(0, 1, 0).cross(z).normalize(), y = new Vector3().crossVectors(z, x), d = z.clone().multiplyScalar(0.8).addScaledVector(x, -0.3).addScaledVector(y, 0.48).normalize(), a = new Vector3().crossVectors(y, d).normalize(), b = new Vector3().crossVectors(d, a), m = new Matrix4().makeBasis(a.multiplyScalar(r * 0.24), b.multiplyScalar(r * 0.27), d.clone().multiplyScalar(r * 0.05));
    ball(k.sink('glint'), m.setPosition(new Vector3(c[0] * s, c[1], c[2]).addScaledVector(d, r * 1.02)), k.on(side + 'Eye'), { rows: 4, cols: 8 });
  });
  // the nose: a broad shield with its nostrils cut into its sides
  k.bead('nose', h(0, 0.0275, L - 0.002), [0.021 * hs * F.bridge, 0.0145 * hs, 0.0125 * hs], head, { rows: 10, cols: 16, warp: (p) => { p.x *= 1 + 0.42 * p.y; p.z -= 0.25 * Math.max(0, p.y); p.z -= 0.5 * Math.exp(-(((Math.abs(p.x) - 0.62) / 0.2) ** 2) - ((p.y + 0.25) / 0.3) ** 2); } });
  // the ears
  const e = k.b('ears') * (o.earBig ?? 1), [ax, ay, az] = o.earAt ?? [0, 0, 0], E = (x: number, y: number, z: number) => h(0.056 + ax + x * e, 0.082 + ay + y * e, 0.03 + az + z * e);
  if (o.ear === 'tufted') {
    k.ear({ line: [E(-0.004, -0.006, 0), E(0.012, 0.045, -0.004), E(0.022, 0.1, -0.004)], face: [0.35, 0.05, 1], wide: 0.036 * e * hs, cup: 0.6, thick: 0.008 * hs });
    for (const s of [1, -1]) for (const [dx, l] of [[0, 1], [0.004, 0.7]]) k.lock([E(0.021, 0.092, -0.004)[0] * s, ...E(0, 0.092, -0.004).slice(1)] as V3, [s * (0.22 + dx * 20), 1, -0.15], { len: 0.044 * hs * l * e, wide: 0.0065 * hs, thick: 0.8, skin: k.on((s > 0 ? 'Left' : 'Right') + 'Ear2'), on: 'tuft' });
  } else k.ear({ line: [E(-0.006, -0.012, 0.004), E(0.012, 0.026, 0), E(0.026, 0.06, 0.002)], face: [0.5, 0.05, 1], wide: (v) => 0.038 * e * hs * Math.pow(Math.max(0, Math.sin(Math.PI * (0.22 + 0.76 * Math.pow(v, 1.5)))), 0.55), cup: 0.62, thick: 0.011 * hs, rows: 11 });
  // fur in the ear, from its front edge over the hollow
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) k.lock([E(-0.008 + 0.012 * i, 0.0, 0.012)[0] * s, ...E(0, -0.002 + 0.006 * i, 0.012).slice(1)] as V3, [s * (0.55 - 0.25 * i), 1, 0.25], { len: 0.04 * e * hs, wide: 0.0085 * hs, thick: 0.4, skin: k.on((s > 0 ? 'Left' : 'Right') + 'Ear'), on: 'earFur' });
  // the teeth: small ones between two fangs, and the cheek teeth
  const slit = (z: number) => slitAt(z, L), up = (x: number, z: number): V3 => h(x * W, slit(z) + 0.006, z), low = (x: number, z: number): V3 => h(x * W, slit(z) - 0.008, z), fang = o.fangs ?? 1;
  if (F.muzzle * k.b('muzzle') > 0.62) k.teeth([up(0.003, L - 0.013), up(0.0125, L - 0.016)], 3, 0.0062 * hs, [0, -1, 0.1], 'Head');
  k.teeth([low(0.003, L - 0.02), low(0.01, L - 0.022)], 3, 0.0058 * hs, [0, 1, 0.1], 'Jaw');
  k.teeth([up(0.036, 0.098), up(0.034, 0.128)], 4, 0.0095 * hs, [0, -1, 0], 'Head');
  k.teeth([low(0.032, 0.096), low(0.03, 0.126)], 4, 0.0095 * hs, [0, 1, 0], 'Jaw');
  k.sides((s) => {
    const a = up(0.0215, L - 0.03), l = 0.024 * hs * fang, r = 0.0068 * hs * (0.5 + 0.5 * Math.min(3.8, fang));
    k.spike('tooth', [[a[0] * s, a[1] + 0.008 * hs, a[2]], [a[0] * s * 1.02, a[1] - l * 0.5, a[2] + (fang > 2 ? 0.006 : 0.003) * hs], [a[0] * s, a[1] - l, a[2] - (fang > 2 ? 0.024 : 0.004) * hs]], r, head, { cols: 8, steps: 6, flat: fang > 2 ? 0.62 : 1 });
    const c = low(0.0175, L - 0.016);
    k.spike('tooth', [[c[0] * s, c[1] - 0.006 * hs, c[2]], [c[0] * s * 1.05, c[1] + 0.009 * hs, c[2] + 0.002 * hs], [c[0] * s, c[1] + 0.019 * hs, c[2] - 0.002 * hs]], 0.0056 * hs, jaw, { cols: 8, steps: 5 });
  });
  k.cord('tongue', [h(0, -0.036, 0.07), h(0, -0.035, 0.1), h(0, -0.039, L - 0.045), h(0, -0.044, L - 0.026)], [0.005 * hs, 0.018 * hs * W], (p) => { const v = smoothstep(h(0, 0, 0.075)[2], h(0, 0, 0.11)[2], p.z); return k.skel.skin({ Jaw: 1 - v, Tongue: v || 0 }); });
  // whiskers, two rows on each pad (too thin for a line round them: `ink: false`)
  k.sides((s) => {
    for (let r = 0; r < 2; r++) for (let i = 0; i < 2; i++) {
      const a = h(0, 0.002 - 0.014 * r, L - 0.014 - 0.018 * i), p = k.flesh.hit(a, [s, 0, 0.12], 0.3);
      if (!p) continue;
      const len = (0.085 + 0.025 * i + 0.012 * hash(r * 7 + i * 3 + (s > 0 ? 0 : 5))) * hs, d = new Vector3(s, 0.14 - 0.3 * r, -0.12 - 0.32 * i + 0.1 * hash(i + r * 5)).normalize(), bow = 0.022 * hs * (r ? 1.3 : 0.7);
      sweep(k.sink('whisker'), Array.from({ length: 7 }, (_, n) => { const f = n / 6; return p.clone().addScaledVector(d, len * f - 0.003).add(new Vector3(0, -bow * f * f, -bow * 0.7 * f * f)); }), (f) => 0.0019 * hs * (1 - 0.6 * f), head, { cols: 4, caps: true });
    }
  });
  const pw = F.paw * k.b('paws') * (0.8 + 0.2 * k.b('bulk'));
  for (const [bone, j, r] of [['Paw', 'LeftPaw', pw], ['Toe', 'LeftToe', pw * 0.94]] as const) { const [x, y, z] = k.j(j); k.claws(bone, ([[-0.03, 0.021], [-0.0105, 0.036], [0.0115, 0.036], [0.031, 0.02]] as const).map(([dx, dz]) => [x + dx * r, y - 0.028 + 0.017 * r, z + (dz + 0.021) * r] as V3), 0.02 * r, 0.0048 * r, { drop: 0.6 }); }
}
/** Long fur, where a thick coat has it: the bib, the belly, behind the elbows and the thighs, along the tail. `much` is its length against a snow leopard's. */
export function catFur(k: Kit, F: CatForm, much: number, o: { tail?: number; cheeks?: number } = {}): void {
  const hs = headOf(k.traits, F), h = k.local('Head', hs), cy = k.j('Chest')[1], one = { wide: 0.0165, gap: 0.027, rise: 0.3, droop: 0.12, points: 4, on: 'fur' };
  if (much > 0.35) {
    const len = 0.05 * much;
    k.shag((q) => ((q.part === 'neck' && q.round < -12) || (q.part === 'trunk' && q.s > 0.84 && q.y < cy - 0.02) ? 0.9 : 0), { ...one, len, way: (_p, n) => [n.x * 0.25, -1, -0.3] });
    k.shag((q) => (q.part === 'trunk' && q.round < -42 && q.s < 0.86 && q.s > 0.12 ? 0.9 : 0), { ...one, len: len * 0.9, rise: 0.25, way: (_p, n) => [n.x * 0.2, -0.7, -0.8] });
    k.shag((q) => ((q.part === 'hindleg' && q.s > 0.1 && q.s < 0.5 && q.n.z < -0.72) || (q.part === 'foreleg' && q.s > 0.22 && q.s < 0.55 && q.n.z < -0.7) ? 0.95 : 0), { ...one, gap: 0.021, wide: 0.0135, len: len * 0.8, rise: 0.22, way: () => [0, -1, -0.3], on: 'breech' });
  }
  if ((o.tail ?? 0) > 0.1) k.shag((q) => (q.part === 'tail' && q.s > 0.1 ? 0.95 : 0), { ...one, len: 0.038 * o.tail!, gap: 0.022, rise: 0.2, on: 'lock' });
  if ((o.cheeks ?? 0) > 0.1) {
    const [, y1, z1] = h(0, 0.052, 0.07), [, y0, z0] = h(0, -0.07, -0.012), len = 0.055 * o.cheeks! * hs;
    k.shag((q) => ((q.part === 'head' || q.part === 'neck' || q.part === 'muzzle') && q.z > z0 && q.z < z1 && q.y > y0 && q.y < y1 && Math.abs(q.n.x) > 0.3 ? 1 : 0), { len, wide: 0.0125 * hs, gap: 0.0165 * hs, rise: 0.36, droop: 0.1, way: (p) => [Math.sign(p.x) * 0.4, -1, -0.5], points: 5, on: 'ruff' });
  }
}
export const CAT_CHANNELS = { whisker: { kind: 'hair', color: '#f6efe2', ink: false }, claw: { kind: 'leather', color: '#5a4b3c' }, nose: { kind: 'rubber', color: 'nose' }, tongue: { kind: 'skin', color: 'tongue' } } as const;

// ---- paint ---------------------------------------------------------------------------------------------------------------------------------------
/** A stroke of a brush along a line on the animal, 0 to 1: `wide` at its thickest (at `belly` of its length), out to a point at both ends. `mirrored`: on both sides of it. `seen` along an axis (0, 1, 2), it lies wherever the line is in front of or behind from there. */
export function brush(p: Spot, line: V3[], wide: number, o: { mirrored?: boolean; belly?: number; soft?: number; blunt?: number; seen?: 0 | 1 | 2 } = {}): number {
  const x = o.mirrored ? Math.abs(p.x) : p.x, X = o.seen === 0 ? 0 : 1, Y = o.seen === 1 ? 0 : 1, Z = o.seen === 2 ? 0 : 1;
  let m = Infinity, run = 0, at = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1], dx = (b[0] - a[0]) * X, dy = (b[1] - a[1]) * Y, dz = (b[2] - a[2]) * Z, l2 = dx * dx + dy * dy + dz * dz || 1e-12, t = clamp(((x - a[0]) * dx + (p.y - a[1]) * dy + (p.z - a[2]) * dz) / l2, 0, 1), l = Math.sqrt(l2);
    const ex = (x - a[0]) * X - dx * t, ey = (p.y - a[1]) * Y - dy * t, ez = (p.z - a[2]) * Z - dz * t, d = ex * ex + ey * ey + ez * ez;
    if (d < m) (m = d), (at = run + t * l);
    run += l;
  }
  m = Math.sqrt(m);
  if (m > wide * 1.3) return 0;
  const u = at / (run || 1), b = o.belly ?? 0.4, w = wide * Math.pow(u < b ? lerp(o.blunt ?? 0.08, 1, u / b) : lerp(1, o.blunt ?? 0.08, (u - b) / (1 - b)), 0.7), s = Math.max(0.0012, wide * (o.soft ?? 0.25));
  return 1 - smoothstep(w - s / 2, w + s / 2, m + (noise(p.x, p.y, p.z, wide * 1.6, 3) - 0.5) * wide * 0.35);
}
/** The heights and lengths a coat is laid out by, from the joints: the back and the belly, the flank and the armpit. */
export interface Lay { top: number; low: number; hind: [number, number]; fore: [number, number]; neck: [number, number]; elbow: number; knee: number }
const lays = new WeakMap<Traits, Lay>();
export function layOf(t: Traits, F: CatForm): Lay {
  let l = lays.get(t);
  if (!l) {
    const s = catSkeleton(t, F), y = (n: string) => s.j(n)[1], z = (n: string) => s.j(n)[2];
    lays.set(t, (l = { top: y('Loin') + 0.045 + F.fat, low: y('Loin') - 0.14 * F.belly, hind: [y('LeftShin') + 0.045, z('LeftShin') + 0.035], fore: [y('LeftForearm') + 0.05, z('LeftForearm') - 0.03], neck: [y('Neck2'), z('Neck2')], elbow: y('LeftForearm'), knee: y('LeftShin') }));
  }
  return l;
}
/**
 * A tiger's stripes, 0 to 1. Each is one stroke of a brush laid over the back and down the side, thick in its middle
 * and out to a point, some of them split into two that meet again, some coming up from the belly between the others.
 * Behind the flank they turn with the haunch until they lie across the leg, as the skin has them. `gap` from one to the
 * next (reference units), `fat` how thick (1), `reach` how far down they come (1).
 */
export function tigerStripes(p: Spot, J: Lay, o: { gap?: number; fat?: number; reach?: number; seed?: number } = {}): number {
  const gap = o.gap ?? 0.052, fat = o.fat ?? 1, seed = o.seed ?? 0, reach = o.reach ?? 1, [hy, hz] = J.hind, R = 0.17, leg = p.part === 'hindleg' || p.part === 'foreleg' || p.part === 'paw', fore = p.part === 'foreleg' || (p.part === 'paw' && p.z > 0);
  // where it is along the animal (`at`), and how far from the belly to the back (`v`)
  let at = p.z, v = (p.y - J.low) / (J.top - J.low), thin = 1;
  if (p.part === 'paw') return 0;
  if (leg && fore) {
    // the forelegs have few, and those thin, mostly behind and inside
    const k = smoothstep(J.elbow + 0.06, J.elbow + 0.01, p.y);
    thin = 1 - smoothstep(J.elbow + 0.005, J.elbow + 0.055, p.y);
    if (p.y > J.elbow + 0.06) thin = 0.55 * smoothstep(J.elbow + 0.08, J.elbow + 0.15, p.y);
    else { at = p.y * 1.25 + 7; v = 0.75 - (p.round + 90) / 230; thin *= 0.72 * k; }
  } else if (p.z < hz) {
    const a = Math.atan2(hz - p.z, Math.max(p.y - hy, 0));
    at = p.y > hy ? hz - a * R : hz - (Math.PI / 2) * R - (hy - p.y);
    if (p.y > hy) v = Math.min(1.1, Math.sqrt((hz - p.z) ** 2 + (p.y - hy) ** 2) / 0.19);
    else if (leg) v = 0.82 - (p.round + 90) / 260;
  } else if (p.z > J.fore[1] + 0.06) v = (p.y - J.neck[0] + 0.09) / 0.17;
  if (leg && p.nx * p.side < -0.25) thin *= 0.75;
  // the lines wander, and lean back as they come down
  const bend = (noise(p.x * 0.6, p.y, p.z, 0.075, seed) - 0.5) * gap * 1.5 + (leg ? 0 : (1 - v) * (1 - v) * gap * 0.9);
  let out = 0;
  const u = (at + bend) / gap, i0 = Math.floor(u);
  for (let i = i0 - 1; i <= i0 + 1; i++) {
    const q = i * 3.1 + seed * 17 + (leg && fore ? 400 : 0) + (p.side > 0 ? 0 : 0.37), h1 = hash(q), h2 = hash(q + 0.41), h3 = hash(q + 0.73), c = i + 0.5 + (h1 - 0.5) * 0.42, d = (u - c) * gap;
    // from the back down, or up from the belly between two of them
    const up = h2 > 0.8 && !leg, from = up ? -0.12 : 1.25, to = up ? 0.42 + 0.3 * h3 : lerp(0.34, -0.22, h3) + (1 - reach) * 0.5, s = (v - from) / (to - from);
    if (s < 0 || s > 1) continue;
    const w = gap * 0.27 * fat * thin * (0.7 + 0.55 * h1) * Math.pow(Math.min(1, s < 0.5 ? 0.42 + 1.16 * s : 2 * (1 - s)), 0.75), split = h3 > 0.52 && !up ? gap * 0.24 * Math.pow(Math.max(0, Math.sin(Math.PI * clamp((s - 0.16) / 0.72, 0, 1))), 0.8) : 0;
    const e = Math.abs(Math.abs(d) - split) - (split ? w * 0.72 : w);
    // (as wide as it is drawn or not at all: what is thinner than the brush would be grey)
    if (w > 0.0011) out = Math.max(out, 1 - smoothstep(-0.0011, 0.0011, e));
  }
  return out;
}
/** Rings round a tail, wider towards its end, not quite closed underneath; the end itself dark. */
export function tailRings(p: Spot, n: number, fill = 0.45, tip = 0.93, seed = 0): number {
  const s = p.s + (noise(p.x, p.y, p.z, 0.03, seed) - 0.5) * 0.035, u = s * n, f = Math.abs(u - Math.floor(u) - 0.5) * 2, w = fill * (0.7 + 0.5 * s) * (0.85 + 0.3 * hash(Math.floor(u) + seed)) * (p.round < -40 && s < 0.7 ? 0.35 : 1);
  return Math.max(edge(s, tip, 0.02), s > 0.06 ? 1 - edge(f, w, 0.1) : 0);
}

/** The head's own space, for the paint: from its units to a place on the animal as it stands. */
const heads = new WeakMap<Traits, { h: (x: number, y: number, z: number) => V3; hs: number; L: number }>();
export function headSpace(t: Traits, F: CatForm): { h: (x: number, y: number, z: number) => V3; hs: number; L: number } {
  let s = heads.get(t);
  if (!s) {
    const [, y0, z0] = catSkeleton(t, F).j('Head'), hs = headOf(t, F);
    heads.set(t, (s = { h: (x, y, z) => [x * hs, y0 + y * hs, z0 + z * hs], hs, L: snout(t, F) }));
  }
  return s;
}
/** The line of the lips: how high it is in the head's own units, so far ahead. */
const slitAt = (z: number, L: number): number => lerp(-0.021, -0.036, clamp((z - 0.086) / (L - 0.066), 0, 1));
/** What is not skin and looks the same on all of them: true if it was that. */
export function catTags(p: Spot, c: Record<string, RGB>): boolean {
  if (p.on === 'earFur') p.set(c.light);
  else if (p.on === 'earIn') p.set(c.earIn);
  else return false;
  return true;
}
export interface FaceColors { light: RGB; dark: RGB; coat: RGB; mouth: RGB }
/** What every big cat has in its face: a pale chin and lips, pale places over and under the eyes, a dark line from the eye to the nose, rows of dark dots the whiskers grow from. True if there is nothing more to paint there (the mouth). */
export function catFace(p: Spot, c: FaceColors, h: (x: number, y: number, z: number) => V3, hs: number, L: number, F: CatForm, o: { white?: number; tear?: number; tearTo?: 'nose' | 'mouth'; dots?: number; brow?: number; lips?: number } = {}): void {
  const [ex, ey, ez] = F.eye, x = Math.abs(p.x) / hs, H = h(0, 0, 0), y = (p.y - H[1]) / hs, z = (p.z - H[2]) / hs, W = F.wide, wob = (noise(p.x, p.y, p.z, 0.02, 5) - 0.5) * 0.008, white = o.white ?? 1, slit = slitAt(z, L);
  if (p.on === 'lid') return void p.mix(c.light, 0.3).tone(1.12); // (it lies folded in the socket at rest and has the shadow of it baked in)
  if (p.cut === 'lip') return void p.set(c.dark);
  if (p.cut === 'lips') return void p.set(c.dark).mix(c.mouth, (1 - edge(x, (0.044 - 0.006 * smoothstep(0.1, L, z)) * W, 0.004)) * (1 - edge(z, L - 0.016, 0.004)));
  // chin, lips and the side of the muzzle, up to a line that rises from the corner of the mouth to the nose
  if (p.part === 'chin') p.mix(c.light, white);
  if (p.part === 'muzzle' || p.part === 'head') {
    p.mix(c.light, white * edge(z, 0.104, 0.012) * (1 - edge(y + wob, 0.004 + 0.016 * smoothstep(0.12, L, z), 0.007)));
    p.mix(c.light, 0.85 * white * (1 - edge(y + wob, -0.03, 0.012)) * edge(z, 0.045, 0.03));
    p.mix(c.light, (o.brow ?? 1) * white * brush(p, [h(ex - 0.016, ey + 0.0175, ez + 0.014), h(ex + 0.002, ey + 0.027, ez + 0.006), h(ex + 0.022, ey + 0.032, ez - 0.012)], 0.0085 * hs, { mirrored: true, blunt: 0.5 }));
    p.mix(c.light, (o.brow ?? 1) * white * brush(p, [h(ex - 0.012, ey - 0.021, ez + 0.012), h(ex + 0.008, ey - 0.026, ez + 0.002), h(ex + 0.026, ey - 0.018, ez - 0.012)], 0.0085 * hs, { mirrored: true, blunt: 0.5 }));
  }
  // the dark corner of the eye, running down beside the nose
  if (o.tearTo === 'mouth') p.mix(c.dark, 0.95 * brush(p, [h(0, ey - 0.002, ez + 0.009), h(0, 0.036, ez + 0.012), h(0, 0.016, ez + 0.009), h(0, -0.004, ez - 0.001), h(0, -0.022, ez - 0.012)], 0.0062 * hs, { belly: 0.5, blunt: 0.7, seen: 0 }) * edge(x, 0.02, 0.004) * (1 - edge(y, 0.056, 0.004)));
  else if (o.tear !== 0) p.mix(c.dark, 0.92 * brush(p, [h(ex - 0.011, ey - 0.004, ez + 0.012), h(ex - 0.018, ey - 0.018, ez + 0.02), h(0.02 * F.bridge, 0.036, lerp(ez, L, 0.42))], 0.0045 * hs * (o.tear ?? 1), { mirrored: true, belly: 0.15 }));
  if (p.part === 'muzzle' || p.part === 'chin') {
    // the lips, dark at their edge, and the split under the nose
    p.mix(c.dark, (o.lips ?? 0.9) * (1 - edge(Math.abs(y - slit), 0.0052, 0.003)) * edge(z, 0.09, 0.008));
    p.mix(c.dark, 0.85 * brush(p, [h(0, 0.022, L + 0.006), h(0, -0.03, L + 0.008)], 0.0028 * hs, { blunt: 0.7 }));
    if (o.dots !== 0 && y > slit + 0.007) for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) {
      const dy = y - (0.006 - 0.0105 * r), dz = z - (L - 0.006 - 0.0125 * i - (r % 2) * 0.006), d = Math.sqrt(dy * dy + dz * dz);
      if (d < 0.005 && x > 0.016 * W) p.mix(c.dark, 0.85 * (o.dots ?? 1) * (1 - edge(d, 0.0025, 0.0014)));
    }
  }
}

// ---- spots: strewn over the skin itself, each with its own way of lying -----------------------------------------------------------------------------
/** One rosette or spot: where it is, which way along and across the animal lie there, how big, a number of its own, and what kind. */
export interface Mark { x: number; y: number; z: number; u: V3; v: V3; r: number; id: number; kind: number }
interface Strewn { cell: number; near: Map<number, Mark[]> }
/** What a place of the coat has: how far from the next mark's middle, how big it is, and what kind (-1: nothing there). */
export type Sow = (q: { part: string; s: number; round: number; x: number; y: number; z: number; n: V3 }) => { gap: number; r: number; kind: number; fill?: number } | null;
interface Ground { pos: Float32Array; nor: Float32Array; at: { part: string; s: number; round: number }[] }
const grounds = new Map<string, Ground>(), strewn = new WeakMap<Traits, Strewn | null>();
const shapeOf = (t: Traits): string => JSON.stringify([t.body, t.options, t.toon]);
/** The skin kept for its marks (call it in `parts`): a coat may be painted again with other colours or another seed when the kit is long gone. */
export function sowOn(k: Kit): void {
  const m = k.skinMesh!, n = m.pos.length / 3, at: Ground['at'] = [], pos: number[] = [], nor: number[] = [], key = shapeOf(k.traits);
  for (let i = 0; i < n; i++) {
    if (m.dug[i]) continue;
    const o = i * 3, q = k.flesh.place(m.form[i], m.pos[o], m.pos[o + 1], m.pos[o + 2]);
    at.push({ part: q.part, s: q.s, round: q.round });
    pos.push(m.pos[o], m.pos[o + 1], m.pos[o + 2]);
    nor.push(m.nor[o], m.nor[o + 1], m.nor[o + 2]);
  }
  grounds.delete(key);
  grounds.set(key, { pos: Float32Array.from(pos), nor: Float32Array.from(nor), at });
  // (the last dozen shapes: more than are ever changed at a time)
  while (grounds.size > 12) grounds.delete(grounds.keys().next().value!);
}
const CELL = 0.03, slot = (x: number, y: number, z: number): number => (Math.floor(x / CELL) + 128) | ((Math.floor(y / CELL) + 128) << 8) | ((Math.floor(z / CELL) + 128) << 16);
function strew(t: Traits, sow: Sow): Strewn | null {
  const g = grounds.get(shapeOf(t));
  if (!g) return null;
  const n = g.at.length, order = Array.from({ length: n }, (_, i) => i).sort((a, b) => hash(a * 1.7 + 31 * t.seed) - hash(b * 1.7 + 31 * t.seed)), near = new Map<number, Mark[]>(), taken = new Map<number, { x: number; y: number; z: number; gap: number }[]>(), BIG = 0.08, big = (x: number, y: number, z: number) => (Math.floor(x / BIG) + 64) | ((Math.floor(y / BIG) + 64) << 8) | ((Math.floor(z / BIG) + 64) << 16);
  const put = (i: number, r: number, kind: number) => {
    const o = i * 3, x = g.pos[o], y = g.pos[o + 1], z = g.pos[o + 2];
    // along the body on the trunk, down the leg on a leg
    const d = /leg|paw/.test(g.at[i].part) ? new Vector3(0, -1, 0) : new Vector3(0, 0.25, 1), N = new Vector3(g.nor[o], g.nor[o + 1], g.nor[o + 2]);
    d.addScaledVector(N, -d.dot(N)).normalize();
    const v = new Vector3().crossVectors(N, d), id = hash(i * 0.77 + t.seed * 5), m: Mark = { x, y, z, u: [d.x, d.y, d.z], v: [v.x, v.y, v.z], r: r * (0.84 + 0.34 * id), id, kind }, R = m.r * 1.45;
    for (let e = Math.floor((x - R) / CELL); e <= Math.floor((x + R) / CELL); e++) for (let f = Math.floor((y - R) / CELL); f <= Math.floor((y + R) / CELL); f++) for (let c = Math.floor((z - R) / CELL); c <= Math.floor((z + R) / CELL); c++) { const q = (e + 128) | ((f + 128) << 8) | ((c + 128) << 16), l = near.get(q); if (l) l.push(m); else near.set(q, [m]); }
  };
  // the marks first, and then small dots where there is room between them (`fill`)
  for (const second of [false, true]) for (const i of order) {
    const o = i * 3, x = g.pos[o], y = g.pos[o + 1], z = g.pos[o + 2], s = sow({ ...g.at[i], x, y, z, n: [g.nor[o], g.nor[o + 1], g.nor[o + 2]] });
    if (!s || (second && !s.fill)) continue;
    const gap = second ? s.fill! * 3.6 : s.gap;
    let free = true;
    for (let e = -1; e <= 1 && free; e++) for (let f = -1; f <= 1 && free; f++) for (let c = -1; c <= 1 && free; c++) for (const q of taken.get(big(x + e * BIG, y + f * BIG, z + c * BIG)) ?? []) { const m = (q.gap + gap) / 2; if ((q.x - x) ** 2 + (q.y - y) ** 2 + (q.z - z) ** 2 < m * m) { free = false; break; } }
    if (!free) continue;
    const key = big(x, y, z), l = taken.get(key);
    if (l) l.push({ x, y, z, gap }); else taken.set(key, [{ x, y, z, gap }]);
    put(i, second ? s.fill! : s.r, second ? 0 : s.kind);
  }
  return { cell: CELL, near };
}
/**
 * The marks at a place: [the dark of them, the tinted middle of a rosette], 0 to 1 each. Kinds: 0 a solid spot, 1 a
 * leopard's rosette (three or four dabs round a darker middle), 2 a jaguar's (bigger, angular, dots in it), 3 a snow
 * leopard's (a wide smoky ring).
 */
export function marks(p: Spot, t: Traits, sow: Sow, out: [number, number] = [0, 0]): [number, number] {
  let s = strewn.get(t);
  if (s === undefined) strewn.set(t, (s = strew(t, sow)));
  out[0] = out[1] = 0;
  const l = s?.near.get(slot(p.x, p.y, p.z));
  if (!l) return out;
  const wob = noise(p.x, p.y, p.z, 0.011, 3) - 0.5;
  for (const m of l) {
    const dx = p.x - m.x, dy = p.y - m.y, dz = p.z - m.z;
    if (dx * dx + dy * dy + dz * dz > m.r * m.r * 2.1) continue;
    const a = (dx * m.u[0] + dy * m.u[1] + dz * m.u[2]) / (m.r * 1.1), b = (dx * m.v[0] + dy * m.v[1] + dz * m.v[2]) / (m.r * 0.92), q = Math.atan2(b, a), soft = 0.0022 / m.r;
    const rr = Math.sqrt(a * a + b * b) / (1 + 0.13 * Math.sin(q * 3 + m.id * 20) + 0.07 * Math.sin(q * 5 + m.id * 47)) + wob * 0.3;
    if (m.kind === 0) { out[0] = Math.max(out[0], 1 - edge(rr, 0.82, soft * 1.4)); continue; }
    const n = m.kind === 2 ? 4 + Math.floor(m.id * 2.9) : m.kind === 3 ? 2 : 3 + Math.floor(m.id * 1.9), open = Math.cos(n * q + m.id * 40), wide = m.kind === 3 ? 0.36 : m.kind === 2 ? 0.27 : 0.4, gap = edge(open, m.kind === 2 ? 0.86 : m.kind === 3 ? 0.9 : 0.72, 0.16), ring = (1 - edge(Math.abs(rr - 1 + wide / 2), (wide / 2) * (1 - 0.35 * Math.max(0, open)), soft)) * (1 - gap);
    out[0] = Math.max(out[0], ring);
    out[1] = Math.max(out[1], 1 - edge(rr, 0.9, soft));
    if (m.kind === 2) for (let i = 0; i < 1 + Math.floor(m.id * 2.6); i++) { const c = m.id * 31 + i * 2.6, e = Math.hypot(a - 0.26 * Math.cos(c), b - 0.26 * Math.sin(c)); out[0] = Math.max(out[0], 1 - edge(e, 0.15 + 0.05 * hash(i + m.id * 9), soft)); }
  }
  return out;
}

// ---- how a big cat moves ----------------------------------------------------------------------------------------------------------------------------
/** The gaits: a long loose walk with the hips swinging, a stalk with the belly at the ground, a gallop that folds and opens the whole back; and a cheetah's, that is in the air more than half of the time. */
export const CAT_GAITS: Record<string, Partial<Gait>> = {
  walk: { time: 1.24, stride: 1.56, down: 0.64, beats: { HL: 0, FL: 0.21, HR: 0.5, FR: 0.71 }, lift: [0.13, 0.1], flex: [62, 16], curl: 56, tip: 30, carry: -0.025, bob: { much: 0.016, times: 2, at: 0.12 }, sway: 0.04, roll: 3.4, bend: 6.5, nod: { much: 2, times: 2, at: 0.05 } },
  trot: { stride: 2.1, lift: [0.22, 0.17], carry: -0.04 },
  canter: { stride: 3.1, arch: { much: 15, at: 0 }, carry: -0.05 },
  gallop: { stride: 4.6, arch: { much: 34, at: 0.93 }, carry: -0.08, lift: [0.38, 0.29], flex: [51, 24] },
  slink: { time: 0.7, flex: [66, 18], curl: 54 },
  stalk: { time: 2.4, stride: 1.1, down: 0.76, lift: [0.15, 0.1], flex: [56, 12], curl: 46, tip: 14, carry: -0.36, bob: { much: 0.006, times: 2, at: 0.1 }, sway: 0.03, roll: 3.4, bend: 7, nod: { much: 0, times: 2, at: 0 } },
  sprint: { time: 0.42, stride: 6, down: 0.14, beats: { HL: 0, HR: 0.07, FR: 0.45, FL: 0.54 }, lift: [0.42, 0.32], ahead: [0.05, 0.05], flex: [42, 28], curl: 50, tip: 40, carry: -0.07, bob: { much: 0.07, times: 1, at: 0.88 }, sway: 0, roll: 0.6, bend: 0, pitch: { much: 7, at: 0.14 }, arch: { much: 46, at: 0.92 }, nod: { much: 6, times: 1, at: 0.66 } },
};
/** The points of the blades: up as the weight comes on their leg, and high over the back when the body hangs low between them. */
export function blades(p: APose): void {
  for (const [id, side] of [['FL', 'Left'], ['FR', 'Right']] as const) {
    const g = p.legs[id], on = (1 - g.free) * (1 - smoothstep(0, 0.06, g.up - Math.max(0, p.y))), mid = Math.max(0, 1 - Math.abs(g.ahead) * 1.6), low = clamp(-p.y, 0, 0.5) * (1 - p.lie * 0.6) * (1 - smoothstep(8, 34, p.up));
    p.turn(side + 'Withers', -(on * (-3 + 9 * mid) - (1 - on) * 4 + 30 * low), 0, 0);
  }
}
const cat = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** The end of the tail flicks by itself, whatever the rest of it does: the last of its bones turned to a side. */
export function flick(p: APose, a: number, up = 0): void {
  const t = p.skel.roles.tail, n = t.length;
  for (let i = Math.max(1, n - 4); i < n; i++) p.turn(t[i], up * 0.4, a * (0.3 + 0.24 * (i - n + 4)));
}
/** The tail laid round to its left along the ground, `deg` in all, however the hips are tipped (`tip`: degrees nose up, less what the tail itself is raised). */
function coil(p: APose, deg: number, tip: number): void {
  const t = p.skel.roles.tail, r = (tip * Math.PI) / 180;
  for (const b of t) p.turn(b, 0, (-deg * Math.cos(r)) / t.length, (-deg * Math.sin(r)) / t.length);
}
/** The body turned nose up about its hips, which stay where they are: rearing, climbing, a paw high up on a tree. `sink` lets the hips down, in leg lengths. */
export function rear(p: APose, a: ClipContext, deg: number, sink = 0): void {
  const s = p.skel, root = s.at[0], hip = s.at[s.index.LeftThigh], dz = (root.z - hip.z) / a.L, dy = (root.y - hip.y) / a.L, r = (deg * Math.PI) / 180;
  p.up += deg;
  p.y += dz * Math.sin(r) - dy * (1 - Math.cos(r)) - sink;
  p.z -= dz * (1 - Math.cos(r)) + dy * Math.sin(r);
}
/** Crouched with its elbows up beside its back and its chin over the ground, `k` of the way. */
export function crouch(p: APose, a: ClipContext, k: number): void {
  p.y -= 0.42 * k;
  p.up += 3 * k;
  p.leg('F', { ahead: 0.1 * k, out: 0.03 * k });
  p.leg('H', { ahead: 0.2 * k, tip: 16 * k, splay: 8 * k });
  p.spine({ arch: 7 * k });
  p.neck({ up: -(a.manner.neck ?? 0) * k - 14 * k }).level(0.9);
}
/** Sitting upright, the tail laid round its feet. */
export function sitCat(p: APose, a: ClipContext, k: number): void {
  sit(p, k, a);
  p.up += 3 * k;
  p.y += 0.02 * k;
  p.tail({ up: 104 * k, curl: -26 * k });
  coil(p, 205 * k, -42 * k);
}
/** How high a nose is over the ground, in leg lengths, when the chin lies on it: by how big the head is for the legs, and a cub's is. */
const chinDown = (a: ClipContext): number => (0.1 * (a.body.head ?? 1)) / a.L;
/** The muzzle to the ground with the forehand let down between bent forelegs, `k` of the way; `over` is how high it stays. */
function stoop(p: APose, k: number, over: number, pitch = 30): void {
  p.y -= 0.12 * k;
  // (the neck comes down late, when the head is level, or the chin goes through the ground on the way)
  over += 0.3 * Math.sin(Math.PI * clamp(k, 0, 1));
  p.muzzle = { k, y: over, pitch: -pitch };
  p.shift('FL', { ahead: 0.16 * k, out: 0.05 * k });
  p.shift('FR', { ahead: -0.02 * k, out: 0.05 * k });
}

const OWN: Record<string, AnimalClip> = {
  Idle: cat('Stand', 'stand', 7, true, (p, t, u, a) => {
    carried(p, a);
    const s = wave(u);
    lean(p, 0.9 * s);
    p.breathe(u * 2, 1.1);
    p.neck({ up: 2 * wave(u + 0.2), left: 6 * wave(u + 0.05) }).head({ left: 6 * wave(u + 0.02), tilt: 2 * wave(u * 2) });
    p.tail({ sweep: 16 * wave(u + 0.1), wave: 4, at: u * 2, turns: 0.4 });
    flick(p, 34 * (hold(t, 1.0, 1.2, 1.25, 1.6) - hold(t, 1.5, 1.7, 1.75, 2.1)) + 26 * hold(t, 4.6, 4.8, 4.9, 5.4), -20);
    p.ears({ turn: 18 * hold(t, 1.6, 1.75, 2.4, 2.8) }, 'L').ears({ back: 14 * hold(t, 4.2, 4.35, 4.5, 4.8), turn: 10 * hold(t, 4.2, 4.4, 5, 5.4) }, 'R');
    // a slow blink, as a cat does that is at its ease, and a quick one
    p.blink(Math.max(blinks(t, 1.1), hold(t, 3.1, 3.4, 3.6, 4)));
    p.look(8 * hold(t, 4.8, 4.9, 5.8, 6));
  }),
  Walk: cat('Walk', 'move', 'walk', true, (p, _t, u, a) => {
    carried(p, a, 0.2);
    p.neck({ up: -7 });
    stride(p, a.gaits.walk, u);
    p.hips(0, 3.5 * wave(u + 0.02), 2.4 * wave(u + 0.02));
    p.level(0.85);
    p.tail({ sweep: 12 * wave(u + 0.1), wave: 6, at: u, turns: 0.5, curl: 8 });
    p.ears({ back: 3 * wave(u * 2 + 0.1) });
  }),
  Run: cat('Run', 'move', 'gallop', true, (p, _t, u, a) => {
    carried(p, a, 1);
    p.neck({ up: -10 }).head({ up: 4 });
    stride(p, a.gaits.gallop, u);
    open(p, u, 0.16);
    p.level(0.85);
    p.tail({ dip: 11, at: u, turns: 0.45 });
    p.ears({ back: 26 + 8 * wave(u + 0.3) });
    p.jaw(9);
  }),
  Sneak: cat('Stalk', 'move', 'stalk', true, (p, _t, u, a) => {
    carried(p, a, 0.4);
    p.neck({ up: -(a.manner.neck ?? 0) - 17 });
    stride(p, a.gaits.stalk, u);
    p.leg('H', { splay: 8 });
    p.level(1);
    p.ears({ back: -12 });
    p.tail({ up: -8, sweep: 6 * wave(u), curl: 10 });
    flick(p, 24 * wave(u * 3), -10);
    p.blink(0.12);
  }),
  Sit: cat('Sit', 'rest', 6, true, (p, t, u, a) => {
    carried(p, a);
    sitCat(p, a, 1);
    p.breathe(u * 2, 1.1);
    p.neck({ left: 12 * wave(u) }).head({ left: 9 * wave(u), tilt: 4 * wave(u + 0.3) });
    flick(p, 30 * (hold(t, 1.4, 1.6, 1.7, 2.1) + hold(t, 3.8, 4, 4.1, 4.6)), -14);
    p.ears({ turn: 18 * hold(t, 2, 2.2, 2.8, 3.1) }, 'L').ears({ turn: 14 * hold(t, 4.4, 4.6, 5, 5.3) }, 'R');
    p.blink(Math.max(blinks(t, 0.8, 5.2), hold(t, 2.9, 3.2, 3.5, 3.9)));
  }),
  SitDown: cat('Sit down', 'rest', 1.3, false, (p, t, _u, a) => {
    carried(p, a);
    sitCat(p, a, keys(t, [[0, 0], [0.95, 1.012], [1.3, 1]]));
    p.shift('FR', { ahead: 0.1 * hold(t, 0.1, 0.3, 0.3, 0.5), up: 0.07 * hold(t, 0.1, 0.3, 0.3, 0.5) });
  }, { into: 'Sit' }),
  StandUp: cat('Stand up from sitting', 'rest', 1.1, false, (p, t, _u, a) => (carried(p, a), sitCat(p, a, keys(t, [[0, 1], [0.85, -0.02], [1.1, 0]]))), { into: 'Idle' }),
  Lie: cat('Lie like a sphinx', 'rest', 7, true, (p, t, u, a) => {
    carried(p, a);
    lie(p, 1);
    p.breathe(u * 2, 1.3);
    p.neck({ left: 15 * wave(u), up: 5 + 3 * wave(u + 0.3) }).head({ left: 9 * wave(u), tilt: 3 * wave(u + 0.2) });
    p.tail({ up: -34, sweep: 88, wave: 3, at: u, curl: -34 });
    flick(p, 30 * (hold(t, 1.2, 1.5, 1.6, 2.1) - hold(t, 2, 2.3, 2.4, 2.8)) + 26 * hold(t, 5, 5.3, 5.4, 5.9), -18);
    p.ears({ turn: 16 * hold(t, 1.4, 1.6, 2.3, 2.6) }, 'R').ears({ back: 16 * hold(t, 4.4, 4.5, 4.6, 4.8) }, 'L');
    p.blink(Math.max(blinks(t, 0.7, 5.6), hold(t, 2.8, 3.2, 3.8, 4.3)));
  }),
  LieDown: cat('Lie down', 'rest', 2, false, (p, t, _u, a) => {
    carried(p, a);
    const f = hold(t, 0, 0.75, 0.8, 1.7), k = ramp(t, 0.25, 1.7);
    lie(p, k);
    p.up -= 11 * f;
    p.neck({ up: 5 * k - 10 * f });
    p.tail({ up: -34 * k, sweep: 88 * k, curl: -34 * k });
    p.level(0.5 * (1 - k));
  }, { into: 'Lie' }),
  GetUp: cat('Get up', 'rest', 1.6, false, (p, t, _u, a) => {
    carried(p, a);
    const k = 1 - ramp(t, 0.1, 1.35);
    lie(p, k);
    p.up += 9 * hold(t, 0.2, 0.6, 0.75, 1.4);
    p.neck({ up: 5 * k });
    p.tail({ up: -34 * k, sweep: 88 * k, curl: -34 * k });
    p.level(0.5 * (1 - k));
  }, { into: 'Idle' }),
  FallAsleep: cat('Fall asleep', 'rest', 3, false, (p, t, _u, a) => {
    carried(p, a);
    lie(p, 1);
    const k = keys(t, [[0, 0], [0.8, 0.35], [1.25, 0.18], [2.5, 1.02], [3, 1]]);
    napping(p, a, k);
    p.neck({ up: 5 * (1 - k) });
    p.blink(keys(t, [[0, 0], [0.7, 0.75], [1.15, 0.3], [2, 1]]));
  }, { into: 'Sleep' }),
  Sleep: cat('Sleep', 'rest', 6, true, (p, t, u, a) => {
    carried(p, a);
    lie(p, 1);
    napping(p, a, 1);
    p.breathe(u, 2.4);
    p.blink(1);
    p.ears({ back: 14 * hold(t, 3, 3.05, 3.1, 3.3) }, 'L');
    flick(p, 24 * hold(t, 4.4, 4.7, 4.8, 5.3));
    // a paw that dreams
    p.turn('RightPaw', 16 * hold(t, 1.6, 1.7, 1.75, 1.9) + 12 * hold(t, 1.9, 2, 2.05, 2.2));
  }),

  EatStart: cat('Head down to eat', 'eat', 1, false, (p, t, _u, a) => (carried(p, a), stoop(p, ramp(t, 0, 1), chinDown(a))), { into: 'Eat' }),
  Eat: cat('Eat', 'eat', 4, true, (p, t, u, a) => {
    carried(p, a);
    const pull = hold(t, 1.9, 2.25, 2.6, 3);
    stoop(p, 1 - 0.18 * pull, chinDown(a) + 0.1 * pull);
    // it chews, sets its teeth in, tears with a jerk of the head
    p.jaw(9 + 9 * wave(t * 2) * (1 - pull));
    p.head({ up: 3 * wave(t * 2 + 0.2) * (1 - pull), left: 7 * wave(u), tilt: 12 * wave(u) + 14 * pull * wave(t * 2.5) });
    p.neck({ left: 8 * wave(u), up: 8 * pull });
    p.z -= 0.05 * pull;
    p.breathe(u * 2, 0.5);
    p.ears({ back: 12 + 5 * wave(u * 2) });
    p.tail({ sweep: 14 * wave(u), wave: 5, at: u });
    p.blink(Math.max(blinks(t, 0.6), 0.5 * pull));
  }),
  EatEnd: cat('Head up again', 'eat', 1.1, false, (p, t, _u, a) => {
    carried(p, a);
    stoop(p, 1 - ramp(t, 0, 1), chinDown(a));
    // and licks its chops
    p.jaw(9 * hold(t, 0.45, 0.6, 0.85, 1.05));
    p.turn('Tongue', -26 * hold(t, 0.45, 0.65, 0.8, 1.02), 24 * wave(t) * hold(t, 0.45, 0.65, 0.8, 1.02));
  }, { into: 'Idle' }),
  Drink: cat('Drink', 'eat', 3, true, (p, t, u, a) => {
    carried(p, a);
    stoop(p, 1, chinDown(a) + 0.01, 24);
    const l = 0.5 + 0.5 * wave(t * 3);
    p.jaw(7 + 6 * l);
    p.turn('Tongue', 34 * l);
    p.head({ up: 1.5 * wave(t * 3) });
    p.breathe(u * 2, 0.6);
    p.ears({ back: 5 + 3 * wave(u), turn: 12 * hold(t, 1.8, 1.95, 2.3, 2.6) });
    p.tail({ sweep: 10 * wave(u), wave: 4, at: u });
    p.blink(blinks(t, 1.4));
  }),
  Sniff: cat('Sniff the ground', 'eat', 3, true, (p, t, u, a) => {
    carried(p, a);
    stoop(p, 1, chinDown(a) + 0.01 + 0.03 * wave(t), 30);
    p.neck({ left: 15 * wave(u) }).head({ left: 8 * wave(u + 0.06), up: 3 + 2 * wave(t * 4) });
    p.breathe(t * 2, 0.45);
    p.ears({ back: -5 });
    p.tail({ sweep: 10 * wave(u), wave: 4, at: u });
    p.blink(blinks(t, 1.8));
  }),

  Yawn: cat('Yawn with all its teeth', 'voice', 3.4, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.35, 1.35, 1.9, 2.7), m = hold(t, 0.45, 1.4, 1.95, 2.35);
    p.neck({ up: 4 * k - 4 * hold(t, 0, 0.4, 0.4, 0.9) }).head({ up: 17 * k, tilt: 7 * k });
    p.jaw(57 * m + 9 * hold(t, 2.6, 2.75, 2.95, 3.15));
    p.turn('Tongue', -22 * m - 24 * hold(t, 2.6, 2.75, 2.95, 3.15), 18 * hold(t, 2.6, 2.75, 2.95, 3.15));
    p.ears({ back: 34 * k, out: 14 * k });
    p.blink(hold(t, 0.8, 1.2, 2, 2.6));
    p.spine({ arch: -4 * k });
    p.breathe(0.25 * k, 2);
    p.tail({ curl: 16 * k });
  }, { marks: { widest: 1.6 } }),

  Happy: cat('Rub its head and purr', 'feel', 3, true, (p, t, u, a) => {
    carried(p, a);
    const s = wave(u);
    // the cheek goes along something to one side and back along the other, and the body leans after it
    p.x += 0.07 * s;
    p.roll -= 4 * s;
    p.spine({ left: 9 * wave(u + 0.08) });
    p.neck({ left: 17 * s, up: -6 + 7 * Math.abs(wave(u + 0.25)), tilt: 14 * s }).head({ tilt: 20 * wave(u + 0.04), left: 8 * s, up: 8 });
    p.tail({ up: 124, curl: -58, sweep: 10 * wave(u + 0.2) });
    flick(p, 24 * wave(u * 2), 26);
    p.blink(0.72 + 0.28 * wave(u * 2));
    p.ears({ back: 8, out: 5 });
    p.breathe(t * 2, 0.35);
    p.leg('FL', { up: 0.05 * Math.max(0, wave(u * 2)), flex: 24 * Math.max(0, wave(u * 2)) }).leg('FR', { up: 0.05 * Math.max(0, -wave(u * 2)), flex: 24 * Math.max(0, -wave(u * 2)) });
  }),
  Scared: cat('Hump its back and hiss', 'feel', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    p.y += 0.3;
    // (the back is stiff between chest and loin: the hump comes of its two ends folded down under it)
    p.turn('Chest', 44).turn('Loin', -34).turn('Hips', -22);
    p.leg('F', { ahead: -0.26, tip: 16 }).leg('H', { ahead: 0.34, tip: 16 });
    p.neck({ up: -a.manner.neck! + 2, left: 5 * wave(u) }).head({ up: 36 + 1.5 * wave(t * 11), tilt: 6 });
    p.x += 0.004 * wave(t * 12.5);
    p.ears({ back: 58, out: 26 });
    p.jaw(24 * hold(t, 0.4, 0.6, 1.5, 1.9) + 2 * wave(t * 10) * hold(t, 0.4, 0.6, 1.5, 1.9));
    p.tail({ up: 176, curl: -90, wave: 6, at: u * 2 });
    p.blink(0.18);
    p.breathe(u * 4);
  }),
  Threaten: cat('Snarl', 'fight', 2.8, true, (p, t, u, a) => {
    carried(p, a);
    p.y -= 0.15;
    p.up -= 3;
    p.shift('F', { out: 0.07 });
    p.neck({ up: -(a.manner.neck ?? 0) - 11, left: 5 * wave(u) }).head({ up: 9 + 1 * wave(t * 10), left: 3 * wave(u), tilt: 6 * wave(u + 0.2) });
    const s = hold(t, 0.5, 0.75, 1.5, 1.9);
    p.jaw(12 + 22 * s + 2 * wave(t * 10));
    p.z += 0.05 * s;
    p.spine({ arch: 9 });
    p.ears({ back: 52, out: 20 });
    p.tail({ up: 4, sweep: 44 * wave(u * 2), wave: 9, at: u * 2, turns: 0.5 });
    p.leg('FR', { up: 0.13 * hold(t, 1.7, 1.85, 1.95, 2.1), ahead: 0.08 * hold(t, 1.7, 1.85, 2.2, 2.6), flex: 30 * hold(t, 1.7, 1.85, 1.95, 2.1) });
    p.blink(0.26);
    p.breathe(u * 3);
  }),
  Die: cat('Fall and lie dead', 'fight', 2.1, false, (p, t, _u, a) => {
    carried(p, a);
    const b = hold(t, 0, 0.4, 0.55, 1), k = keys(t, [[0.35, 0], [1.1, 1.03], [1.35, 0.99], [1.5, 1]]);
    p.y -= 0.26 * b;
    p.up -= 7 * b;
    down(p, Math.max(0, k));
    p.sink = -0.01 - (0.17 + 1.2 * Math.max(0, (a.body.paws ?? 1) - 1)) * hold(t, 0.35, 0.64, 0.95, 1.3);
    dead(p, a, ramp(t, 0.8, 1.6));
    p.neck({ up: 14 * hold(t, 0, 0.2, 0.3, 0.7) }).head({ tilt: 5 * ring(t - 1.15, 2, 0.5) });
    p.blink(ramp(t, 1.2, 1.6));
  }, { into: 'Dead', marks: { fall: 1.1 } }),
  Dead: cat('Lie dead', 'fight', 1, true, (p, _t, _u, a) => (carried(p, a), down(p, 1), (p.sink = -0.01), dead(p, a, 1), p.blink(1))),

  Crouch: cat('Crouch, ready to spring', 'fight', 3, true, (p, t, u, a) => {
    carried(p, a, 0.3);
    crouch(p, a, 1);
    p.ears({ back: -12 });
    // the hips tread from side to side before the leap, the end of the tail lashes, the eyes hold still
    const w = hold(t, 1.1, 1.4, 2.1, 2.5) * wave(t * 2.5);
    p.hips(0, 7 * w, 5 * w);
    p.shift('HL', { up: 0.05 * Math.max(0, w), tip: 10 * Math.max(0, w) });
    p.shift('HR', { up: 0.05 * Math.max(0, -w), tip: 10 * Math.max(0, -w) });
    p.tail({ up: -6, sweep: 8 * wave(u), curl: 12 });
    flick(p, 40 * wave(t), -12);
    p.breathe(u * 3, 0.5);
    p.blink(0.14);
  }),
  Pounce: cat('Pounce', 'fight', 1.9, false, (p, t, _u, a) => {
    carried(p, a, ramp(t, 0.4, 0.6));
    const c = hold(t, 0, 0.38, 0.46, 0.62), air = hold(t, 0.52, 0.62, 0.98, 1.08), v = clamp((t - 0.55) / 0.5, 0, 1), rise = 4 * v * (1 - v), land = hold(t, 1.0, 1.14, 1.3, 1.85), bite = hold(t, 1.1, 1.24, 1.32, 1.7);
    crouch(p, a, c);
    p.z += keys(t, [[0, 0], [0.44, -0.12], [0.7, 0.1], [1.06, 0.16], [1.9, 0]]);
    p.y += 0.54 * rise - (0.3 - 0.35 * Math.max(0, (a.body.head ?? 1) - 1)) * land;
    p.up += keys(t, [[0.4, 0], [0.66, 21], [0.84, 3], [1.04, -24], [1.25, -12], [1.9, 0]]);
    p.spine({ arch: -22 * hold(t, 0.5, 0.66, 0.74, 0.9) + 20 * hold(t, 0.84, 1.04, 1.2, 1.7) });
    // both paws out ahead, wide, and down on it together
    p.leg('F', { flat: 1 - air, up: Math.max(0, 0.54 * rise + 0.42 * hold(t, 0.48, 0.64, 0.84, 1.05)), ahead: keys(t, [[0.44, 0.1], [0.72, 0.36], [0.98, 0.34], [1.12, 0.24], [1.6, 0.2], [1.9, 0]]), out: 0.12 * hold(t, 0.5, 0.75, 0.9, 1.4), flex: 40 * hold(t, 0.46, 0.6, 0.66, 0.8), curl: 20 * air });
    p.leg('H', { flat: 1 - air, up: 0.54 * rise + 0.14 * hold(t, 0.74, 0.9, 0.96, 1.08), ahead: keys(t, [[0, 0], [0.38, 0.18], [0.64, -0.42], [0.9, 0], [1.1, 0.34], [1.5, 0.2], [1.9, 0]]), tip: 42 * hold(t, 0.44, 0.54, 0.54, 0.64) + 12 * land, curl: 45 * air });
    p.level(0.8 - 0.5 * bite);
    p.neck({ up: (-24 / (a.body.head ?? 1) ** 2) * bite });
    p.jaw(40 * hold(t, 0.9, 1.08, 1.14, 1.24) + 9 * hold(t, 1.24, 1.3, 1.6, 1.8));
    p.head({ tilt: 12 * bite });
    p.tail({ up: 26 * hold(t, 0.5, 0.7, 0.8, 1.2) - 14 * hold(t, 0.9, 1.1, 1.2, 1.6) });
    p.ears({ back: 30 * hold(t, 0.5, 0.65, 1.3, 1.8) });
  }, { marks: { leap: 0.55, hit: 1.05, bite: 1.24 } }),
  Swipe: cat('Strike with a paw', 'fight', 1.25, false, (p, t, _u, a) => {
    carried(p, a);
    const w = hold(t, 0, 0.32, 0.4, 0.56), s = hold(t, 0.4, 0.56, 0.62, 1.1), arm = hold(t, 0.08, 0.32, 0.62, 0.86);
    // back on its haunches, the paw drawn out to the side, then right across and the shoulders after it
    p.z += -0.13 * w + 0.12 * s;
    p.y += -0.09 * w - 0.05 * s;
    p.up += 13 * w + 9 * s;
    p.x += 0.07 * w - 0.02 * s;
    p.roll += -5 * w + 6 * s;
    p.spine({ left: -9 * w + 15 * s, twist: -7 * w + 11 * s });
    const out = keys(t, [[0.05, 0], [0.34, 0.42], [0.42, 0.36], [0.56, -0.5], [0.7, -0.56], [0.95, -0.12], [1.15, 0]]);
    p.leg('FR', { out, up: 0.8 * arm - 0.2 * hold(t, 0.42, 0.52, 0.6, 0.86), ahead: 0.24 * arm + 0.62 * hold(t, 0.34, 0.47, 0.6, 0.85), flat: 1 - smoothstep(0, 0.3, arm), curl: 34 * w - 30 * s, flex: 26 * w, splay: 16 * arm });
    p.leg('FL', { ahead: 0.1 * s, out: 0.08 * Math.max(w, s) });
    p.neck({ up: 7 * w - 3 * s, left: -7 * w + 10 * s }).head({ up: 3 * w, tilt: -8 * w + 12 * s });
    p.level(0.7);
    p.jaw(27 * hold(t, 0.2, 0.42, 0.62, 0.95));
    p.ears({ back: 46 * Math.max(w, s), out: 14 * Math.max(w, s) });
    p.tail({ sweep: 40 * w - 46 * s, up: 10 * s });
  }, { marks: { hit: 0.52 } }),
  Groom: cat('Lick its paw and wash', 'rest', 5, true, (p, t, u, a) => {
    carried(p, a);
    sitCat(p, a, 1);
    p.breathe(u * 2);
    // three licks along the paw, then the paw goes over the ear and down the cheek, twice
    const long = (a.body.legs ?? 1) - 1, lick = hold(t, 0.1, 0.5, 2, 2.4), wash = hold(t, 2.1, 2.5, 4.3, 4.8), l = wave(t * 2), s = wave((t - 2.4) * 1);
    p.x += 0.03;
    p.y += 0.02;
    p.leg('FL', { free: 1, joints: [20 - 26 * long + 14 * lick + 3 * l * lick + 40 * wash + 7 * s * wash, 52 - 80 * Math.max(0, long) + 6 * lick + 5 * l * lick + 26 * wash + 14 * s * wash, 8 + 22 * wash, -24], splay: 9 * lick + 16 * wash });
    p.neck({ up: -24 * lick - 27 * wash + 3 * l * lick, left: 11 * lick + 5 * wash }).head({ up: -18 * lick + 7 * l * lick - 20 * wash - 8 * s * wash, tilt: 6 * lick + 26 * wash, left: 6 * lick - 8 * wash });
    p.jaw((13 + 5 * l) * lick);
    p.turn('Tongue', (22 - 20 * l) * lick);
    p.blink(Math.max(0.55 * lick, wash));
    p.ears({ back: 26 * wash * (0.6 + 0.4 * s), out: 14 * wash }, 'L');
    flick(p, 26 * hold(t, 1.2, 1.5, 1.6, 2.2));
  }),
  Roll: cat('Roll on its back', 'tricks', 5.4, false, (p, t, _u, a) => {
    carried(p, a);
    const r = keys(t, [[0, 0], [0.5, 8], [1.35, 96], [2, 172], [2.5, 192], [3, 160], [3.5, 190], [3.95, 165], [4.7, 60], [5.2, -3], [5.4, 0]]), k = smoothstep(20, 90, r), w = hold(t, 1.7, 2.1, 3.7, 4.1);
    lie(p, 1);
    p.roll -= r;
    p.sink = 0.015 * (1 - k);
    // the paws in the air, folded, each going its own way; the back wriggles under it
    const s = wave(t * 0.9), q = wave(t * 0.9 + 0.3), over = Math.sin((r * Math.PI) / 180);
    // (the pair on the side it rolls over is drawn in, or it goes through the ground)
    p.sink -= 0.31 * (1 + 2.4 * Math.max(0, (a.body.legs ?? 1) - 1)) * hold(r, 6, 34, 66, 104);
    p.leg('FL', { free: k, joints: [34 + 16 * s, 64 - 16 * q, 30, 30], splay: 10 - 46 * over }).leg('FR', { free: k, joints: [22 - 14 * s, 82 + 14 * q, 36, 34], splay: 12 + 24 * over });
    p.leg('HL', { free: k, joints: [44 + 10 * q, -44 - 12 * s, 26, -16], splay: 26 * k + 6 * s - 58 * over }).leg('HR', { free: k, joints: [30 - 10 * q, -30 + 12 * s, 22, -20], splay: 28 * k - 6 * s });
    p.spine({ left: 15 * w * wave(t * 0.9 + 0.1), arch: 6 * k });
    p.neck({ up: 5 * (1 - k) - 8 * k, left: -16 * w * wave(t * 0.9) }).head({ up: 16 * k, tilt: 14 * w * q });
    p.tail({ sweep: 88 * (1 - k) + 26 * k * s, up: 8 * k - 34 * (1 - k), curl: -34 * (1 - k) });
    p.jaw(14 * w);
    p.blink(0.6 * w);
    p.ears({ back: 18 * k });
  }, { into: 'Lie' }),
  Flop: cat('Drop on its side', 'rest', 1.5, false, (p, t, _u, a) => (carried(p, a), lounge(p, a, keys(t, [[0, 0], [0.85, 1.04], [1.1, 0.99], [1.5, 1]]), 0)), { into: 'LieSide' }),
  LieSide: cat('Lie on its side', 'rest', 8, true, (p, t, u, a) => {
    carried(p, a);
    lounge(p, a, 1, wave(u));
    p.breathe(u * 2, 1.4);
    p.ears({ turn: 18 * hold(t, 2, 2.2, 3, 3.4) }, 'L');
    flick(p, 44 * (hold(t, 1.2, 1.5, 1.6, 2.1) - hold(t, 2, 2.3, 2.4, 2.9) + hold(t, 5.2, 5.5, 5.6, 6.2)), -24);
    p.blink(Math.max(blinks(t, 1), hold(t, 3.6, 4.1, 5.2, 5.8), blinks(t, 7)));
  }),
  ScratchTree: cat('Scratch a tree', 'tricks', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    rear(p, a, 52 + 2 * wave(u * 2), 0.14);
    p.leg('H', { ahead: 0.12, tip: 14 });
    // one paw down along the bark while the other reaches up again
    for (const [id, o] of [['FL', 0], ['FR', 0.5]] as const) {
      const v = (((u + o) % 1) + 1) % 1, rake = v < 0.56 ? smoothstep(0, 0.56, v) : 1 - smoothstep(0.56, 1, v), off = Math.sin(Math.PI * smoothstep(0.56, 1, v));
      p.leg(id, { free: 1, joints: [104 - 44 * rake - 8 * off, 12 + 24 * off, -8 - 12 * rake - 14 * off, 6 - 34 * rake], splay: 9 });
      if (o) p.roll += 0; else p.spine({ twist: 7 * wave(u + 0.1), left: 5 * wave(u + 0.1) });
    }
    p.neck({ up: -34, left: 6 * wave(u) }).head({ up: -6, tilt: 8 * wave(u + 0.1) });
    p.ears({ back: 26 });
    p.jaw(8);
    p.blink(0.45);
    p.tail({ up: 32, curl: 26, wave: 5, at: u });
  }),
  Drag: cat('Drag its prey', 'eat', 'walk', true, (p, _t, u, a) => {
    carried(p, a);
    // backward, with its teeth in something heavy: it leans away from it and pulls with every step
    const pull = wave(u * 2 + 0.1);
    stoop(p, 1, chinDown(a) + 0.04 + 0.02 * pull, 34);
    stride(p, { ...a.gaits.walk, bob: { much: 0.012, times: 2, at: 0 }, carry: -0.08 }, 1 - u, { much: 0.5 });
    p.z -= 0.05 * pull;
    p.up += 2 * pull;
    p.spine({ arch: 8 + 4 * pull });
    p.head({ up: 5 * pull, tilt: 7 * wave(u) });
    p.jaw(15);
    p.ears({ back: 24 });
    p.tail({ up: 12, sweep: 14 * wave(u), wave: 5, at: u });
    p.blink(0.2);
  }, { speed: -0.5 }),
};
/** The legs of a gallop thrown further out and further under than the ground asks, while they are in the air. */
function open(p: APose, u: number, much: number): void {
  const s = Math.cos(2 * Math.PI * (u - 0.36));
  for (const l of p.skel.legs) { const g = p.legs[l.id], k = smoothstep(0.02, 0.2, g.up); g.ahead += (l.kind === 'fore' ? 1 : -1) * much * s * k; }
}
/** The head laid on the forelegs, `k` of the way. */
function napping(p: APose, a: ClipContext, k: number): void {
  p.muzzle = { k, y: chinDown(a) + 0.08 + 0.75 * Math.sin(Math.PI * clamp(k, 0, 1)), pitch: -4 };
  p.neck({ left: 13 * k }).head({ tilt: 9 * k });
  p.tail({ up: -34, sweep: 88 + 50 * k, curl: -34 });
  p.ears({ back: 14 * k, out: 8 * k });
}
function dead(p: APose, a: ClipContext, k: number): void {
  p.neck({ up: -((a.manner.neck ?? 0) + 12) * k }).head({ up: -10 * k });
  p.jaw(13 * k);
  p.turn('Tongue', 0, -16 * k, 0);
  p.tail({ up: -(a.manner.tail ?? 0) * k });
  p.ears({ back: 16 * k });
}
/** On its side with its head up and its legs stretched out, `k` of the way over; `s` looks about. */
function lounge(p: APose, a: ClipContext, k: number, s: number): void {
  p.roll += 64 * k;
  p.lie = smoothstep(0, 0.6, k);
  p.sink = (-0.02 - 0.3 * Math.max(0, (a.body.paws ?? 1) - 1)) * k - (0.42 + 0.5 * Math.max(0, (a.body.paws ?? 1) - 1)) * k * (1 - k);
  p.up += 7 * k;
  const f = smoothstep(0.05, 0.8, k);
  for (const [id, js] of [['FL', [34, 14, -10, -14]], ['FR', [50, 8, -12, -20]], ['HL', [22, -20, 14, -14]], ['HR', [34, -34, 22, -16]]] as const) p.leg(id, { free: f, joints: [...js], splay: id[1] === 'L' ? 8 : id === 'FR' ? -13 : -8 });
  p.spine({ twist: -13 * k, left: 6 * k });
  p.neck({ up: 6 * k, tilt: 30 * k, left: (14 + 12 * s) * k }).head({ tilt: 20 * k, left: 10 * s * k });
  p.tail({ sweep: 20 * k, up: 6 * k });
  void a;
}
/** Every clip of a big cat: the plan's and its own, with the blades moving in all of them. */
export const CAT_CLIPS: Record<string, AnimalClip> = Object.fromEntries(Object.entries({ ...QUADRUPED, ...OWN }).map(([n, c]) => [n, n === 'Stand' ? c : withBlades(c)]));
/** What the big ones do besides, to somebody. */
export const bigCat = (): Record<string, AnimalClip> => Object.fromEntries(Object.entries({ ...HUNTING, ...fights(['Bite', 'Lunge', 'Leap']) }).map(([n, c]) => [n, withBlades(c!)]));
export function withBlades(c: AnimalClip): AnimalClip {
  return { ...c, fn: (p, t, u, a) => {
    c.fn(p, t, u, a);
    // (a big paw that goes up on its toes: the toes are thick, the foot comes up by as much)
    for (const id in p.legs) { const g = p.legs[id], dip = (0.05 * (a.body.paws ?? 1) * Math.sin((clamp(g.tip * g.flat + g.curl, 0, 80) * Math.PI) / 180)) / a.L; if (dip > g.up && g.free < 1) g.up = lerp(dip, g.up, clamp(g.up / dip, 0, 1) * 0.5); }
    blades(p);
  } };
}
export { cat as catClip, open as openStride, stoop };

// ---- what big cats wear -----------------------------------------------------------------------------------------------------------------------------
/** The things of one are for all three. */
export const CATS = ['lion', 'tiger', 'leopard'];
const HAIR = new Set(['fur', 'breech', 'lock', 'ruff', 'mane1', 'mane2', 'mane3']), yielding = new WeakMap<Kit, (c: Vector3, z: Vector3, wide: number, ring: RingPoint[], reach?: number) => void>();
/**
 * Long hair gives way: what is strapped round a body presses it down under itself, so that a collar lies in a mane and
 * is not lost in it, and what is laid on the breast (`Flesh.onto`) lies on the hair. Call it last in `parts`: it is for
 * all that is put on after it, the things every animal wears too.
 */
export function combed(k: Kit): void {
  const own = k.mesh, hair = k.tags.filter((t) => HAIR.has(t.on)), flesh = k.flesh, strap = k.strap.bind(k), onto = flesh.onto.bind(flesh);
  if (!hair.length) return;
  const each = (fn: (pos: number[], i: number) => void): void => { for (const t of hair) { const { pos } = own.sink(t.sink); for (let i = t.from * 3; i < t.to * 3; i += 3) fn(pos, i); } };
  const press = (c: Vector3, z: Vector3, wide: number, ring: RingPoint[], reach = 0.14): void => {
    const rel = ring.map((q) => { const d = q.p.clone().sub(c); return d.addScaledVector(z, -d.dot(z)); }), far = rel.map((d) => d.length()), v = new Vector3(), spill = 0.05;
    rel.forEach((d, i) => d.multiplyScalar(1 / (far[i] || 1)));
    each((pos, i) => {
      v.set(pos[i], pos[i + 1], pos[i + 2]).sub(c);
      const h = v.dot(z), out = Math.max(0, Math.abs(h) - wide / 2 - 0.004);
      if (out > spill) return;
      v.addScaledVector(z, -h);
      const r = v.length();
      let b = 0, most = -2;
      for (let j = 0; j < rel.length; j++) { const d = rel[j].dot(v); if (d > most) (most = d), (b = j); }
      const free = far[b] - 0.004 + 0.9 * out + 0.6 * smoothstep(0, spill, out) * Math.max(0, r - far[b]);
      if (most < 0.93 * r || r <= free || r > far[b] + reach) return;
      v.multiplyScalar(free / r).addScaledVector(z, h).add(c);
      (pos[i] = v.x), (pos[i + 1] = v.y), (pos[i + 2] = v.z);
    });
  };
  yielding.set(k, press);
  k.strap = (channel, centre, normal, o) => { const ring = strap(channel, centre, normal, o); press(vec(centre), vec(normal).normalize(), o.wide, ring); return ring; };
  flesh.onto = (q, trunkOnly) => {
    const at = onto(q, trunkOnly), d = new Vector3();
    let up = 0;
    each((pos, i) => { d.set(pos[i], pos[i + 1], pos[i + 2]).sub(at.p); const h = d.dot(at.n); if (h > up && h < 0.09 && d.lengthSq() - h * h < 0.0003) up = h; });
    return { p: at.p.addScaledVector(at.n, up * 0.92), n: at.n };
  };
}
const vec = (p: V3 | Vector3): Vector3 => (Array.isArray(p) ? new Vector3(...p) : p.clone());
/** The hair pressed down under a ring that is not a strap. */
export const pressed = (k: Kit, c: Vector3, z: Vector3, wide: number, ring: RingPoint[], reach?: number): void => yielding.get(k)?.(c, z.clone().normalize(), wide, ring, reach);

/** A closed cord: a rim, a hoop, a link. */
export const hoop = (k: Kit, channel: string, pts: Vector3[], r: number | [number, number], skin: Skin | ((p: Vector3) => Skin), cols = 6, up?: Vector3): void => sweep(k.sink(channel), pts, typeof r === 'number' ? r : () => r, skin, { closed: true, cols, up });
/** A round frame in the plane of a matrix from `facing` (x, y across; z out). */
export const round = (m: Matrix4, r: number, tall = 1, n = 14, z = 0): Vector3[] => Array.from({ length: n }, (_, i) => new Vector3(Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r * tall, z).applyMatrix4(m));
/** A stone in its setting, on a point of a strap or a plate. */
export function gem(k: Kit, at: RingPoint, r: number, skin: Skin, o: { set?: string; stone?: string; tall?: number } = {}): void {
  const m = facing(at.p, at.n), t = o.tall ?? 1;
  ball(k.sink(o.stone ?? 'gem'), facing(at.p.clone().addScaledVector(at.n, r * 0.12), at.n, [r, r * t, r * 0.62]), skin, { rows: 6, cols: k.n(9) });
  hoop(k, o.set ?? 'gold', round(m, r * 1.06, t), r * 0.26, skin, 6);
}
/** Domed studs along the points of a ring, every one of `at` (0 to 1 round it). */
export function studs(k: Kit, channel: string, ring: RingPoint[], at: number[], r: number, skin: (p: Vector3) => Skin): void {
  for (const f of at) { const q = ringAt(ring, f); ball(k.sink(channel), facing(q.p, q.n, [r, r, r * 0.6]), skin(q.p), { rows: 4, cols: 7 }); }
}
/** A point of a ring by how far round it is, 0 the top, 0.25 the animal's left side. */
export function ringAt(ring: RingPoint[], f: number): RingPoint {
  const n = ring.length, a = (((f % 1) + 1) % 1) * n, i = Math.floor(a) % n, j = (i + 1) % n, t = a - Math.floor(a);
  return { p: ring[i].p.clone().lerp(ring[j].p, t), n: ring[i].n.clone().lerp(ring[j].n, t).normalize() };
}
/** A strap with a rolled rim along both its edges. Returns the ring of its outside. */
export function rimmed(k: Kit, channel: string, rim: string, centre: V3 | Vector3, normal: V3 | Vector3, o: Parameters<Kit['strap']>[3] & { rim?: number }): RingPoint[] {
  const ring = k.strap(channel, centre, normal, o), c = vec(centre), z = vec(normal).normalize(), r = o.rim ?? o.thick * 0.55, skin = o.skin ?? (o.limbs ? k.skinAt : k.trunkAt);
  if (!o.arc) for (const s of [1, -1]) { const e = k.strap(rim, c.clone().addScaledVector(z, (s * (o.wide - r)) / 2), z, { ...o, wide: r * 2.4, thick: r * 1.3, off: (typeof o.off === 'number' ? o.off : 0.002) + o.thick * 0.7, round: true }); void e; }
  return ring;
}
/**
 * A plate bent over the body: a piece of its outline from `arc[0]` to `arc[1]` degrees (0 the top, round by the left),
 * `wide` along it, its hind edge lifted by `lift` over what comes next. Returns the outside of its front edge.
 */
export function lame(k: Kit, channel: string, centre: V3 | Vector3, normal: V3 | Vector3, o: { wide: number; thick: number; arc: [number, number]; off?: number; lift?: number; limbs?: boolean; rim?: string; skin?: (p: Vector3) => Skin }): RingPoint[] {
  const c = vec(centre), z = vec(normal).normalize(), n = k.n(26), off = o.off ?? 0.004, rows: [number, number][] = [[-1, 0], [-1, 0.9], [-0.7, 1.15], [0.1, 1.25], [0.75, 1.1], [1, 0.9], [1, 0]], vs = [...new Set(rows.map((r) => r[0]))];
  const rings = new Map(vs.map((v) => [v, k.ring(c.clone().addScaledVector(z, (v * o.wide) / 2), z, 36, 0, o.limbs)])), skin = o.skin ?? (o.limbs ? k.skinAt : k.trunkAt), P = new Float32Array(rows.length * (n + 1) * 3), H = new Float32Array(P.length), skins: Skin[] = [];
  const at = (v: number, h: number, i: number): RingPoint => { const q = ringAt(rings.get(v)!, lerp(o.arc[0], o.arc[1], i / n) / 360); return { p: q.p.addScaledVector(q.n, off + h * o.thick + (o.lift ?? 0) * 0.5 * (1 - v)), n: q.n }; };
  rows.forEach(([v, h], r) => { for (let i = 0; i <= n; i++) { const q = at(v, h, i), m = r * (n + 1) + i; P.set([q.p.x, q.p.y, q.p.z], m * 3); H.set([q.n.x, q.n.y, q.n.z], m * 3); skins[m] = r ? skins[m - n - 1] : skin(q.p); } });
  addGrid(k.sink(channel), rows.length, n + 1, P, (r, i) => skins[r * (n + 1) + i], { hint: H });
  const edge = (v: number): RingPoint[] => Array.from({ length: n + 1 }, (_, i) => at(v, 1, i));
  if (o.rim) for (const v of [-1]) sweep(k.sink(o.rim), edge(v).map((q) => q.p), o.thick * 0.75, (p) => skin(p), { cols: 6, caps: true });
  return edge(0.75);
}
/** The trunk's middle line from the root of the tail (0) to the root of the neck (1), halfway between back and belly: `backLine` ends at the hips and the shoulders. */
export function topLine(k: Kit, from: number, to: number, n = 7): V3[] {
  const c = curve([k.skel.roles.tail[0], 'Hips', 'Loin', k.skel.names[0], 'Chest', 'Neck1'].map((b) => vec(k.j(b))));
  return Array.from({ length: n }, (_, i) => { const p = c(lerp(from, to, i / (n - 1))), a = k.flesh.hit(p, [0, 1, 0], 2, true), b = k.flesh.hit(p, [0, -1, 0], 2, true); return [0, a && b ? a.y * 0.55 + b.y * 0.45 : p.y, p.z] as V3; });
}
/** The bones that move cloth over a haunch: those of the trunk and, where it lies on a thigh, that thigh's too, gone over softly along the body, so that a knee that comes up lifts the cloth and does not come through it. */
export function draped(k: Kit): (p: Vector3) => Skin {
  const { trunkAt } = k, hind = k.skel.legs.filter((l) => l.kind === 'hind').flatMap((l) => l.bones.map((b) => k.skel.index[b])), q = new Vector3();
  const one = (p: Vector3): Skin => { const t = trunkAt(p), s = k.skinAt(p), on = hind.reduce((a, b) => a + s[b], 0); return on > 0.01 ? (t.map((v, i) => lerp(v, s[i], Math.min(1, on * 1.4))) as Skin) : t; };
  return (p) => { const out = one(p); for (const z of [-0.05, 0.05, 0.1]) one(q.copy(p).setZ(p.z - z)).forEach((v, i) => (out[i] += v)); return out.map((v) => v / 4) as Skin; };
}
/** What is laid over the back measured over the thighs and the shoulders too, not over the trunk alone, and moved by `draped`. */
export function over<T>(k: Kit, draw: () => T, loose = 0): T {
  const { ring, trunkAt } = k;
  const soft = draped(k), hind = k.skel.legs.filter((l) => l.kind === 'hind').flatMap((l) => l.bones.map((b) => k.skel.index[b]));
  // (`loose`: how far it stands off where thigh and trunk pull at it both and a hand further on: there a folded knee comes up through it)
  const at = (p: Vector3): number => { const s = soft(p), on = hind.reduce((a, b) => a + s[b], 0); return Math.min(1, 5 * on * (1.1 - on)); }, q = new Vector3();
  k.ring = (c, z, n, off) => ring.call(k, c, z, n, off, true).map((e) => ({ ...e, p: e.p.clone().addScaledVector(e.n, loose * k.b('bulk') * Math.max(at(e.p), at(q.copy(e.p).setZ(e.p.z - 0.07)), 0.7 * at(q.setZ(e.p.z - 0.12)))) }));
  k.trunkAt = soft;
  try { return draw(); } finally { (k.ring = ring), (k.trunkAt = trunkAt); }
}
/** Where something is on the tail, `f` of its length from the root: its middle, the way it goes and the bone that moves it. */
export function tailAt(k: Kit, f: number): { p: Vector3; d: Vector3; skin: Skin } {
  const at = k.skel.roles.tail.map((b) => vec(k.j(b))), c = curve(at), p = c(f), d = c(Math.min(1, f + 0.03)).sub(c(Math.max(0, f - 0.03))).normalize();
  return { p, d, skin: k.skinAt(p) };
}
/** The outline of the tail there and nothing else: near the rump a plane through a tail cuts the thighs too. */
export function tailRing(k: Kit, q: { p: Vector3; d: Vector3 }, n: number, off: number): RingPoint[] {
  const ring = k.ring(q.p, q.d, n, 0, true), far = ring.map((e) => e.p.distanceTo(q.p)), most = Math.min(0.055, 1.25 * Math.min(...far));
  return ring.map((e, i) => { const d = e.p.clone().sub(q.p).normalize(); return { p: far[i] > most ? q.p.clone().addScaledVector(d, most + off) : e.p.addScaledVector(d, off), n: d }; });
}
/** A band round the tail, `wide` along it. */
export function tailBand(k: Kit, channel: string, f: number, wide: number, thick: number): { p: Vector3; d: Vector3; skin: Skin; ring: RingPoint[] } {
  const q = tailAt(k, f), ring = tailRing(k, q, 20, thick * 0.4);
  pressed(k, q.p, q.d, wide, ring, 0.035);
  hoop(k, channel, ring.map((e) => e.p), [thick, wide / 2], q.skin, 8, q.d);
  return { ...q, ring: ring.map((e) => ({ p: e.p.clone().addScaledVector(e.n, thick * 0.8), n: e.n })) };
}
/** The four legs by a bone of theirs, `f` of the way down it: the middle of a cuff, and the way the leg goes there. */
export function cuffs(k: Kit, which: 'fore' | 'hind' | 'all', bone: number, f: number): { p: Vector3; d: Vector3; side: 1 | -1 }[] {
  return k.skel.legs.filter((l) => which === 'all' || l.kind === which).map((l) => { const js = [...l.bones, l.toe].map((b) => vec(k.j(b))), d = js[bone + 1].clone().sub(js[bone]); return { p: js[bone].clone().addScaledVector(d, f), d: d.negate().normalize(), side: l.side as 1 | -1 }; });
}
/** A matrix that seats a round thing of radius `r` on the skull: as low as the skull lets it, so that no light comes under it. */
export function seat(k: Kit, r: number, o: { ahead?: number; tilt?: number; up?: number } = {}): Matrix4 {
  const a = k.need('hat'), z = a.at.z + (o.ahead ?? 0);
  let low = a.at.y;
  for (let i = 0; i < 12; i++) { const q = (i / 12) * Math.PI * 2, p = k.flesh.hit([Math.sin(q) * r, a.at.y + 0.12, z + Math.cos(q) * r], [0, -1, 0], 0.4); if (p) low = Math.min(low, p.y); }
  return new Matrix4().makeRotationX(((o.tilt ?? 0) * Math.PI) / 180).setPosition(0, lerp(low, a.at.y, 0.12) + (o.up ?? 0), z);
}
/** Points down the breast and round it: a strap from side to side in front of the shoulders, `deg` to each side of the middle, at the height `y`. */
export function breastband(k: Kit, channel: string, y: number, deg: number, o: { wide: number; thick: number; off?: number; dip?: number }): RingPoint[] {
  const [, , cz] = k.j('Chest');
  return k.strap(channel, [0, y, cz + 0.05], [0, 1, o.dip ?? 0.3], { ...o, arc: [180 - deg, 180 + deg], limbs: true, skin: k.trunkAt });
}
