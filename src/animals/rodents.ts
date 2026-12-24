import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, sweep } from '../core/builder';
import { clamp, hash, lerp, smoothstep } from '../core/math';
import type { Flesh } from './flesh';
import { carried, graze, QUADRUPED } from './clips/quadruped';
import type { Gait } from './gait';
import { along, bone, clip, cutAs, ear, ears, Edge, eyes, jag, legOf, note, noted, path, point, put, rise, riseOf, settle, sheet, sole, Step, step, tilt, tuck, whiskers } from './hoppers';
import { curve, Kit } from './kit';
import { cloud, edge, noise, RGB, Spot } from './paint';
import { APose, blinks, hold, keys, ramp, ring, waterline, wave } from './pose';
import { quadruped, QuadJoints, shaped, Skel, V3, YZ } from './skel';
import type { AnimalClip, ClipContext, SliderDef, Traits } from './types';

/** What the mouse and the squirrel share: a small body hunched over long hind feet, a big head on hardly any neck, hands, gnawing teeth, and how such a one goes about. */
const D = Math.PI / 180;
type Side = 'Left' | 'Right';

// ---- the body -----------------------------------------------------------------------------------------------------------------------------------
export interface TailForm {
  /** From its root to its end as it stands, seen from the side: one bone less than points. */
  line: YZ[];
  /** Half its width along it (0 the root, 1 the tip), to the side and up, and what clothes it: rings of bare skin, thin fur, long fur, or scales on a blade. */
  r: (f: number) => [number, number];
  kind: 'bare' | 'thin' | 'fur' | 'paddle';
  /** Its fur: how long at `f`, and how much of it stands out from the tail. */
  hair?: (f: number) => number;
  rise?: number;
}
export interface RodentForm {
  id: string;
  joints: Omit<QuadJoints, 'tail'>;
  /** How big the head is with its slider at 1. */
  head: number;
  tail(t: Traits): TailForm;
  /** More bones, once the usual ones are there. */
  more?(s: Skel, t: Traits): void;
}
export const RODENT_SLIDERS: Record<string, SliderDef> = {
  legs: { label: 'Legs', min: 0.7, max: 1.8 },
  trunk: { label: 'Length', min: 0.75, max: 1.4 },
  bulk: { label: 'Bulk', min: 0.7, max: 1.6 },
  haunch: { label: 'Haunches', min: 0.75, max: 1.25 },
  head: { label: 'Head', min: 0.7, max: 1.5 },
  muzzle: { label: 'Muzzle', min: 0, max: 2 },
  blunt: { label: 'Blunt muzzle', min: 0, max: 1.6, def: 0 },
  cheeks: { label: 'Cheeks', min: 0.7, max: 1.7 },
  eyes: { label: 'Eyes', min: 0.6, max: 1.4 },
  ears: { label: 'Ears', min: 0.3, max: 1.6 },
  teeth: { label: 'Teeth', min: 0, max: 2 },
  limbs: { label: 'Leg thickness', min: 0.8, max: 1.8 },
  hands: { label: 'Hands', min: 0.7, max: 1.5 },
  feet: { label: 'Hind feet', min: 0.7, max: 1.5 },
  heels: { label: 'Heels off the ground', min: 0, max: 1, def: 0 },
  tail: { label: 'Tail length', min: 0.4, max: 1.4 },
  bush: { label: 'Tail width', min: 0.6, max: 1.5 },
  fur: { label: 'Fur', min: 0, max: 2, def: 0.4 },
};
export const headOf = (t: Traits, F: RodentForm): number => F.head * t.body.head * (1 + 0.18 * t.toon);
/** Where the muzzle ends, in head sizes ahead of the head's joint. */
export const tipOf = (t: Traits): number => 0.112 + 0.032 * t.body.muzzle;
const eyeAt = (t: Traits): V3 => { const b = Math.min(1, t.body.blunt); return [lerp(0.0365, 0.0425, b), lerp(0.047, 0.052, b), lerp(0.078, 0.07, b)]; };
/** The left ear, in head sizes: where it stands on the skull, and the way it goes up. */
export const EAR: V3 = [0.034, 0.066, 0.004];
const earWay = (t: Traits): V3 => (t.options.ears === 'small' ? [0.5, 0.74, -0.42] : t.options.ears === 'petal' ? [0.92, 0.12, -0.12] : [0.62, 0.86, -0.2]);

export function rodentSkeleton(t: Traits, F: RodentForm): Skel {
  const b = t.body, hs = headOf(t, F), J = F.joints, H = J.hind, up = b.heels, tf = F.tail(t);
  const q = shaped({ ...J, tail: tf.line, hind: { ...H, hock: [lerp(H.hock[0], 0.088, up), lerp(H.hock[1], H.ball[1] - 0.135, up)], ball: [H.ball[0], H.ball[1] - 0.055 * up] } }, { legs: b.legs, trunk: b.trunk, tail: b.tail, head: hs, wide: 0.55 + 0.45 * b.bulk });
  const s = quadruped({ ...q, eye: undefined, ear: undefined }), out = new Skel(), h = (x: number, y: number, z: number): V3 => [x * hs, q.head[0] + y * hs, q.head[1] + z * hs], more: Record<string, [string, number]> = { Chest: ['Ribs', 0.5], Hips: ['Waist', 0.5] };
  // (a back that folds and stretches like a spring has a joint more in the ribs and in the waist)
  s.names.forEach((n, i) => {
    const on = s.parent[i] < 0 ? null : s.names[s.parent[i]], m = more[n];
    if (m) out.bone(m[0], on, s.at[s.parent[i]].clone().lerp(s.at[i], m[1]).toArray() as V3);
    out.bone(n, m ? m[0] : on, s.at[i].toArray() as V3);
  });
  const e = b.ears, w = earWay(t), pz = tipOf(t);
  out.pair('Eye', 'Head', h(...eyeAt(t))).pair('Lid', 'Head', h(...eyeAt(t)));
  out.pair('Ear', 'Head', h(...EAR)).pair('Ear2', 'Ear', h(EAR[0] + w[0] * 0.036 * e, EAR[1] + w[1] * 0.036 * e, EAR[2] + w[2] * 0.036 * e));
  out.bone('Nose', 'Head', h(0, 0.014, pz - 0.022)).pair('Pouch', 'Head', h(0.026, 0.004, 0.044));
  const [fx, fy, fz] = out.j('LeftPaw');
  out.pair('Fingers', 'Paw', [fx, fy - 0.004, fz + 0.014]);
  out.legs = s.legs;
  // (the hock gives as much as the knee, or the long foot never leaves the ground)
  for (const l of out.legs) if (l.kind === 'hind') l.fold = [1, 0.95];
  out.roles = { ...s.roles, front: ['Ribs', 'Chest'], back: ['Loin', 'Waist', 'Hips'], ears: ['Ear', 'Ear2'], eye: 'Eye', lid: 'Lid' };
  F.more?.(out, t);
  return out;
}

/** Where things are on this one, for the paint and for what it wears. */
export interface Notes { hs: number; h: (x: number, y: number, z: number) => V3; flesh: Flesh; tip: number; eye: V3; back: number; belly: number; fore: number; tail: V3[]; tf: TailForm; F: RodentForm }
export const notes = (t: Traits): Notes => noted<Notes>(t);

export function rodentFlesh(k: Kit, F: RodentForm): void {
  const f = k.flesh, t = k.traits, b = t.body, hs = headOf(t, F), h = k.local('Head', hs), w = b.bulk, fat = 0.012 * b.fur, bl = Math.min(1, b.blunt), box = Math.max(0, b.blunt - 1), big = Math.max(0, w - 1), hq = b.haunch, ft = b.feet, hd = b.hands, pz = tipOf(t), tf = F.tail(t);
  const tail = k.skel.roles.tail.map((n) => k.j(n)), z0 = tf.line[0], end = tf.line[tf.line.length - 1], [, ty, tz] = tail[0];
  tail.push([0, ty + (end[0] - z0[0]) * b.tail, tz + (end[1] - z0[1]) * b.tail]);
  const [, by, bz] = k.j('Body'), [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest'), [, ly, lz] = k.j('Loin'), [, sy, sz] = k.j('LeftUpperArm');
  note(t, { hs, h, flesh: f, tip: pz, eye: k.j('LeftEye'), back: ly, belly: by - 0.1, fore: cz, tail, tf, F } satisfies Notes);
  f.cell = 0.0112;
  // the trunk: a pear with its big end behind, highest over the loin
  f.tube({ part: 'trunk', bones: ['Hips', 'Waist', 'Loin', 'Body', 'Ribs', 'Chest'], k: 0.05, keys: [
    { p: [0, ty + 0.026, tz + 0.055], r: [0.068 * w + fat, 0.066 + 0.4 * fat] },
    { p: [0, hy - 0.022, hz - 0.006], r: [0.102 * w + fat + 0.02 * big, 0.108 + fat, 0.108 * Math.sqrt(w) + fat] },
    { p: [0, ly - 0.047, lz], r: [0.113 * w + fat + 0.03 * big, 0.12 + fat, 0.118 * Math.sqrt(w) + fat] },
    { p: [0, by - 0.045, bz], r: [0.107 * w + fat + 0.03 * big, 0.113 + fat, 0.113 * Math.sqrt(w) + fat] },
    { p: [0, cy - 0.016, cz], r: [0.09 * w + fat + 0.02 * big, 0.095 + fat, 0.095 * Math.sqrt(w) + fat] },
    { p: [0, sy + 0.014, sz + 0.004], r: [0.062 * w + fat, 0.07, 0.07 * w + fat] },
  ] });
  // hardly a neck: the breast runs up into the cheeks
  const n = [1, 2].map((i) => k.j(`Neck${i}`));
  f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Head'], k: 0.045, keys: [
    { p: [0, n[0][1] - 0.042, n[0][2] - 0.045], r: [0.078 * w + fat, 0.082 + 0.5 * fat] },
    { p: [0, n[1][1] - 0.02, n[1][2] - 0.012], r: [0.066 * w + 1.3 * fat, 0.066 + fat, 0.072 + 1.4 * fat] },
    { p: h(0, 0.028, 0.012), r: [0.05 * hs, 0.05 * hs] },
  ] });
  f.ball({ part: 'neck', at: [0, sy + 0.022, sz + 0.012], r: [0.062 * w + fat, 0.066 + fat, 0.052 + fat], k: 0.04 });

  // the head: a wedge from the side, from a round skull down to the nose; a blunt one keeps its depth to the end
  f.tube({ part: 'head', bones: ['Head'], k: 0.022 * hs, keys: [
    { p: h(0, lerp(0.0125, 0.0215, bl), pz - 0.012), r: [lerp(0.0155, 0.0285, bl) * hs + 0.004 * box * hs, lerp(0.0155, 0.0275, bl) * hs + 0.006 * box * hs] },
    { p: h(0, lerp(0.0225, 0.0285, bl) + 0.004 * box, lerp(0.092, 0.099, bl)), r: [lerp(0.0265, 0.036, bl) * hs, (lerp(0.0275, 0.0385, bl) + 0.004 * box) * hs, lerp(0.025, 0.035, bl) * hs] },
    { p: h(0, 0.036, 0.056), r: [0.0455 * hs, 0.0475 * hs, 0.043 * hs] },
    { p: h(0, 0.037, 0.012), r: [0.053 * hs, 0.053 * hs, 0.05 * hs] },
    { p: h(0, 0.03, -0.02), r: [0.049 * hs, 0.047 * hs] },
  ] });
  f.tube({ part: 'chin', bones: ['Jaw'], k: 0.014 * hs, keys: [
    { p: h(0, -0.004, 0.046), r: [0.032 * hs, 0.026 * hs] },
    { p: h(0, lerp(-0.0055, -0.0125, bl), 0.08), r: [lerp(0.0215, 0.027, bl) * hs, lerp(0.0165, 0.02, bl) * hs] },
    { p: h(0, lerp(-0.0055, -0.0155, bl), pz - lerp(0.028, 0.02, bl)), r: [lerp(0.0115, 0.019, bl) * hs, lerp(0.0095, 0.0145, bl) * hs] },
  ] });
  f.both(() => {
    f.ball({ part: 'cheek', bone: 'LeftPouch', at: h(0.0275, 0.005, 0.043), r: [0.029 * hs * b.cheeks + 0.5 * fat, 0.035 * hs * (0.4 + 0.6 * b.cheeks) + 0.5 * fat, 0.04 * hs], k: 0.024 * hs, turn: [16, 0, 0] });
    // (what fills the hollow between the lip and the cheek)
    f.ball({ part: 'head', bone: 'Head', at: h(lerp(0.0125, 0.018, bl), 0.0125, lerp(0.09, 0.094, bl)), r: [lerp(0.018, 0.0225, bl) * hs, 0.022 * hs, 0.034 * hs], k: 0.02 * hs });
    // the pads the whiskers stand in, that go up and down with every breath
    f.ball({ part: 'lip', bone: 'Nose', at: h(lerp(0.0095, 0.0155, bl), lerp(0.0065, 0.0075, bl), pz - 0.008), r: [lerp(0.0145, 0.0205, bl) * hs, lerp(0.0135, 0.02, bl) * hs, 0.0185 * hs], k: 0.008 * hs });
    f.ball({ part: 'head', bone: 'Head', at: h(eyeAt(t)[0] - 0.007, eyeAt(t)[1] + 0.019, eyeAt(t)[2] - 0.01), r: [0.016 * hs, 0.009 * hs, 0.024 * hs], k: 0.018 * hs, turn: [18, 0, -26] });
    const e = k.j('LeftEye'), er = 0.0195 * hs * b.eyes;
    f.dig({ cut: 'socket', at: [e[0] + 0.007 * hs, e[1], e[2] + 0.003 * hs], r: [er * 0.92, er, er * 1.02], k: 0.009 * hs });
  });
  f.crease([h(0, 0.013, pz + 0.018), h(0, 0.002, pz + 0.014), h(0, -0.01, pz)], 0.0035 * hs, 0.007 * hs);
  const lip = lerp(-0.003, -0.0065, bl);
  f.mouth({ corner: h(0, lip + 0.0025, lerp(0.082, 0.088, bl)), tip: h(0, lip - 0.002, pz + 0.02), open: 7, gap: 0.0034 * hs });
  cutAs(f, 'lips');

  f.both(() => {
    const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j)), thin = (0.6 + 0.4 * w + 0.14 * b.fur) * b.limbs;
    f.limb('fore', 0.034, () => {
      f.tube({ part: 'foreleg', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], side: [1, 0, 0], k: 0.018, keys: [
        { p: [sh[0] * 0.8, sh[1] + 0.045, sh[2] - 0.045], r: [0.034 * w, 0.054] },
        { p: [sh[0], sh[1] - 0.01, sh[2] - 0.03], r: [0.034 * w, 0.045] },
        { p: [el[0], el[1], el[2] + 0.015], r: [0.0255 * thin, 0.031] },
        { p: [(el[0] + wr[0]) / 2, (el[1] + wr[1]) / 2 - 0.006, (el[2] + wr[2]) / 2 + 0.008], r: [0.0195 * thin, 0.0215] },
        { p: [wr[0], wr[1], wr[2]], r: [0.0148 * thin, 0.0158] },
        { p: [ba[0], ba[1] + 0.004, ba[2] - 0.006], r: [0.0162 * hd, 0.0118] },
      ] });
      f.ball({ part: 'paw', bone: 'LeftPaw', at: [ba[0], ba[1] - 0.004, ba[2] + 0.004], r: [0.0195 * hd, 0.0128, 0.02 * hd], k: 0.012 });
    });
    f.limb('hind', 0.034, () => {
      // the haunch: a wheel on the thigh
      f.ball({ part: 'haunch', bone: 'LeftThigh', at: [hp[0] + 0.003, lerp(hp[1], kn[1], 0.5) - 0.014 * hq, lerp(hp[2], kn[2], 0.5) + 0.002], r: [0.06 * w * (0.7 + 0.3 * hq) + 0.6 * fat, 0.09 * hq + 0.5 * fat, 0.112 * hq], k: 0.03, turn: [14, 0, 0] });
      f.tube({ part: 'hindleg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot'], side: [1, 0, 0], k: 0.018, keys: [
        { p: [hp[0] * 0.82, hp[1] - 0.004, hp[2] + 0.02], r: [0.046 * w, 0.062 * hq] },
        { p: [kn[0], lerp(hp[1], kn[1], 0.6), lerp(hp[2], kn[2], 0.6)], r: [0.046 * w, 0.06 * hq] },
        { p: [kn[0], kn[1] - 0.012, kn[2] - 0.024], r: [0.037 * w, 0.042] },
        { p: [lerp(kn[0], ho[0], 0.55), lerp(kn[1], ho[1], 0.55), lerp(kn[2], ho[2], 0.55)], r: [0.026 * thin, 0.029] },
        { p: [ho[0], ho[1] + 0.004, ho[2] + 0.004], r: [0.0185 * thin, 0.0195] },
      ] });
      // the long narrow foot, on its sole from the heel to the toes
      const sole = ho[1] > 0.05 ? ho[1] : 0.022;
      f.tube({ part: 'foot', bones: ['LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.012, keys: [
        { p: [ho[0], sole, ho[2] - 0.004], r: [0.0175 * thin, 0.0205] },
        { p: [lerp(ho[0], bt[0], 0.45), lerp(sole, 0.0195, 0.55), lerp(ho[2], bt[2], 0.45)], r: [0.0165 * thin * ft, 0.0175] },
        { p: [bt[0], 0.0185, bt[2] - 0.004], r: [0.021 * ft, 0.0165] },
        { p: [bt[0], 0.0155, bt[2] + 0.016 * ft], r: [0.0215 * ft, 0.0125] },
      ] });
    });
    // where the haunch lies on the flank, the shoulder on the ribs
    f.crease([[hp[0] - 0.01, hp[1] + 0.085 * hq, hp[2] + 0.03], [kn[0] + 0.02, kn[1] + 0.08 * hq, kn[2] - 0.018], [kn[0] + 0.026, kn[1] + 0.012, kn[2] + 0.034 * hq], [kn[0] + 0.01, kn[1] - 0.05 * hq, kn[2] + 0.024]], 0.009, 0.0065);
    f.crease([[sh[0], sh[1] + 0.08, sh[2] - 0.08], [sh[0] + 0.03, sh[1] + 0.02, sh[2] - 0.08], [el[0] + 0.03, el[1] + 0.01, el[2] - 0.028]], 0.01, 0.0055);
  });
  // the tail: of a bare one only the root is flesh, the rest is drawn ring by ring (`rodentTail`)
  const N = tail.length - 1, names = k.skel.roles.tail, bare = tf.kind === 'bare' || tf.kind === 'thin', to = bare ? Math.min(2, N) : N;
  f.limb('tail', bare ? 0.016 : 0.024, () => f.tube({ part: tf.kind === 'paddle' ? 'paddle' : 'tail', bones: ['Hips', ...names.slice(0, Math.max(1, to))], k: 0.02, e: tf.kind === 'paddle' ? 2.6 : 2, keys: [
    { p: [0, ty + 0.012, tz + 0.034], r: [tf.r(0)[0] * 1.25, tf.r(0)[1] * 1.25] },
    ...tail.slice(0, to + 1).map((p, i) => ({ p, r: tf.r(i / N) })),
  ] }));
  f.finer('y', 0, 0.04, 1.8);
  f.finer('y', h(0, -0.026, 0)[1], h(0, 0.08, 0)[1], 1.6);
  f.finer('z', h(0, 0, 0.07)[2], h(0, 0, pz + 0.02)[2], 2);
}

/** Along a line of points: how far a place is along it (0 to 1). */
export function alongLine(line: V3[], x: number, y: number, z: number): number {
  let m = Infinity, at = 0, all = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1e-9, l = Math.sqrt(l2), w = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l2, 0, 1), e = Math.hypot(x - a[0] - d[0] * w, y - a[1] - d[1] * w, z - a[2] - d[2] * w);
    if (e < m) (m = e), (at = all + w * l);
    all += l;
  }
  return at / all;
}

// ---- what is not skin -----------------------------------------------------------------------------------------------------------------------------
export const RODENT_CHANNELS = { whisker: { kind: 'hair', color: '#efe8da', ink: false }, eyeWhite: { kind: 'eye', color: 'eyes' }, pupil: { kind: 'eye', color: 'pupil' }, lash: { kind: 'eye', color: '#2a1a14' }, tooth: { kind: 'plastic', color: 'teeth' }, claw: { kind: 'leather', color: 'claws' }, nose: { kind: 'rubber', color: 'nose' } } as const;
/** Fingers or toes: little sausages with a pad at the end and a claw on it, each from its root to its tip on the left foot. */
function digits(k: Kit, bone: string, pairs: [V3, V3][], r: number, claw: number): void {
  k.sides((s, side) => {
    const skin = k.on(side + bone);
    for (const [a, b] of pairs) {
      const p = new Vector3(a[0] * s, a[1], a[2]), q = new Vector3(b[0] * s, b[1], b[2]), m = p.clone().lerp(q, 0.55).add(new Vector3(0, r * 0.75, 0)), c = curve([p, m, q]);
      k.coat('toe', (sink) => sweep(sink, [0, 0.2, 0.42, 0.62, 0.8, 0.92, 1].map((f) => c(f)), (f) => r * (0.94 - 0.2 * Math.sin(Math.PI * Math.min(1, f * 1.25)) + 0.12 * smoothstep(0.7, 0.95, f)), skin, { cols: k.n(7), caps: true }));
      if (claw > 0) { const d = q.clone().sub(m).setY(0).normalize(); k.spike('claw', [q.clone().addScaledVector(d, r * 0.3).add(new Vector3(0, r * 0.35, 0)), q.clone().addScaledVector(d, r * 0.9 + claw * 0.55).add(new Vector3(0, r * 0.35, 0)), q.clone().addScaledVector(d, r * 0.9 + claw).add(new Vector3(0, -r * 0.55, 0))], r * 0.52, skin, { steps: 4, cols: 6 }); }
    }
  });
}
export interface RodentLook {
  /** The round ear: how much narrower than long (1 round), and how far its opening is turned out. */
  ear?: { wide?: number; long?: number; cup?: number; point?: boolean };
  claws?: number;
  /** Skin between the hind toes, as far down them (0 to 1). */
  web?: number;
  whiskers?: number;
  /** How far down the upper lid is, degrees, and how it is tipped. */
  lid?: number;
  slant?: number;
}
export function rodentParts(k: Kit, o: RodentLook = {}): void {
  const N = notes(k.traits), { hs, h, tip: pz } = N, t = k.traits, b = t.body, bl = Math.min(1, b.blunt), box = Math.max(0, b.blunt - 1), head = k.on('Head'), jaw = k.on('Jaw');
  eyes(k, { at: k.j('LeftEye'), r: 0.0185 * b.eyes * hs, dir: [1, 0.22, 0.62], iris: 1, pupil: 0.62, lid: o.lid ?? 6, slant: o.slant ?? -4, rim: 0.16, glint: 0.34, lash: 0.06, low: 56 });
  // the ears: thin round shells
  const e = b.ears, wy = earWay(t), l = new Vector3(...wy).normalize(), L = 0.092 * e * (o.ear?.long ?? 1), R = 0.046 * e * (o.ear?.wide ?? 1), at = (v: number, out = 0): V3 => h(EAR[0] + (l.x * L * v + out) * 1, EAR[1] - 0.008 + l.y * L * v, EAR[2] + l.z * L * v);
  k.ear({ line: [at(0), at(0.3, 0.002), at(0.65, 0.002), at(1)], face: [0.52, 0.12, 1], cup: o.ear?.cup ?? 0.62, thick: 0.0042 * hs, rows: 14, wide: (v) => hs * (v < (o.ear?.point ? 0.36 : 0.5) ? lerp(0.5 * R, R, Math.sin((Math.min(1, v / (o.ear?.point ? 0.36 : 0.5)) * Math.PI) / 2)) : o.ear?.point ? R * Math.max(0.05, Math.pow(1 - Math.pow((v - 0.36) / 0.64, 1.7), 0.85)) : R * Math.sqrt(Math.max(0.003, 1 - ((v - 0.5) / 0.5) ** 2))) });
  // the nose, split below, on its own bone
  k.bead('nose', h(0, lerp(0.0165, 0.0235, bl) + 0.003 * box, pz + lerp(0.0035, 0.0125, bl)), [lerp(0.0078, 0.0115, bl) * hs, lerp(0.0064, 0.0078, bl) * hs, 0.0072 * hs], k.on('Nose'), { rows: 10, cols: 16, warp: (p) => { p.x *= 0.72 + 0.32 * p.y; if (p.z > 0) p.z -= 0.4 * Math.exp(-(((Math.abs(p.x) - 0.5) / 0.2) ** 2) - ((p.y + 0.1) / 0.35) ** 2); } });
  // two pairs of chisels
  if (b.teeth > 0) {
    const z = pz + lerp(-0.012, -0.002, bl), y = lerp(-0.0035, -0.0075, bl), T = b.teeth;
    const chisel = (s: number, y0: number, z0: number, long: number, w: number, skin: Skin, d: number) => k.bead('tooth', h(s * w * 1.02, y0 + (d * long) / 2, z0), [w * hs, (long / 2) * hs, w * 0.62 * hs], skin, { rows: 7, cols: 9, warp: (p) => { const m = Math.max(Math.abs(p.x), Math.abs(p.z)) || 1; p.x = clamp(p.x * (1 + 0.25 * (1 - m)), -0.92, 0.92); if (p.y * d > 0.35) (p.y = d * Math.min(0.86, Math.abs(p.y))), (p.z += 0.16); } });
    for (const s of [1, -1]) chisel(s, y + 0.004, z, 0.0125 * T + 0.004, 0.0036 + 0.0008 * T, head, -1), chisel(s, y - 0.0145, z - 0.0085, 0.0085 * T + 0.004, 0.003 + 0.0006 * T, jaw, 1);
  }
  k.cord('tongue', [h(0, lerp(-0.006, -0.011, bl), 0.078), h(0, lerp(-0.006, -0.011, bl), pz - 0.03), h(0, lerp(-0.0065, -0.0125, bl), pz - 0.018)], [0.0022 * hs, 0.0062 * hs], jaw);
  if ((o.whiskers ?? 1) > 0) whiskers(k, h, hs, [lerp(0.021, 0.032, bl), 0.0075, pz - 0.006], [[0.0065, 0.42, 0.092], [0.003, 0.18, 0.108], [-0.0015, -0.06, 0.104], [-0.006, -0.3, 0.084]].map(([a, u, z]) => [a, u, z * (o.whiskers ?? 1)] as V3), 0.34, 0.0013);
  // hands with four fingers, feet with five toes
  const [px, , pz2] = k.j('LeftPaw'), [tx, , tz] = k.j('LeftToe'), hd = b.hands, ft = b.feet, c = o.claws ?? 0.006, y = 0.0095;
  digits(k, 'Fingers', [[-0.0135, 0.029, -0.02], [-0.0048, 0.0385, -0.0062], [0.0048, 0.0385, 0.0075], [0.0135, 0.03, 0.0205]].map(([a, z, b2]) => [[px + a * hd, y, pz2 + 0.01], [px + b2 * hd, y * 0.72, pz2 + 0.006 + z * hd]] as [V3, V3]), 0.0061 * hd, c);
  digits(k, 'Toe', [[-0.0165, 0.026, -0.0235], [-0.0088, 0.041, -0.0112], [0, 0.0445, 0.0005], [0.0088, 0.041, 0.0122], [0.0165, 0.026, 0.0245]].map(([a, z, b2]) => [[tx + a * ft, y, tz + 0.012], [tx + b2 * ft, y * 0.76, tz + 0.012 + z * ft]] as [V3, V3]), 0.0069 * ft, c * 1.15);
  if (o.web) k.sides((s, side) => {
    const toes = [[-0.0165, 0.026, -0.0235], [-0.0088, 0.041, -0.0112], [0, 0.0445, 0.0005], [0.0088, 0.041, 0.0122], [0.0165, 0.026, 0.0245]].map(([a, z, b2]) => [new Vector3((tx + a * ft) * s, y, tz + 0.012), new Vector3((tx + b2 * ft) * s, y * 0.7, tz + 0.012 + z * ft)]), R = 5, C = 17, skin = k.on(side + 'Toe');
    for (const up of [1, -1]) {
      const P = new Float32Array(R * C * 3), H = new Float32Array(P.length);
      for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
        const q = (j / (C - 1)) * 4, a = Math.min(3, Math.floor(q)), f = q - a, v = lerp(0.05, o.web! * (1 - 0.16 * Math.sin(Math.PI * f)), i / (R - 1)), p = toes[a][0].clone().lerp(toes[a][1], v).lerp(toes[a + 1][0].clone().lerp(toes[a + 1][1], v), f);
        P.set([p.x, p.y - 0.0015 * Math.sin(Math.PI * f) + 0.0012 * up, p.z], (i * C + j) * 3);
        H[(i * C + j) * 3 + 1] = up;
      }
      k.coat('web', (sink) => addGrid(sink, R, C, P, () => skin, { hint: H }));
    }
  });
  rodentTail(k);
  // (as `Kit.usual` has it, but measured smaller: a blanket cut by it ends over the haunches, that would come through)
  const E = k.j('LeftForearm'), B = k.j('Body'), C = k.j('Chest'), gz = E[2] - 0.07, g: V3 = [0, lerp(B[1], C[1], clamp((gz - B[2]) / (C[2] - B[2]), 0, 1)) - 0.03, gz];
  k.anchor('girth', { bone: k.skel.names[0], at: g, r: 0.78 * (k.flesh.hit(g, [1, 0, 0], 2, true)?.x ?? 0.11) });
}
/** The bare tail, a cord of small rings, or a thin one in short fur. */
function rodentTail(k: Kit): void {
  const { tail, tf } = notes(k.traits), names = k.skel.roles.tail;
  if (tf.kind !== 'bare' && tf.kind !== 'thin') return;
  const c = curve(tail.map((p) => new Vector3(...p))), n = tf.kind === 'bare' ? k.n(34) * 3 : k.n(30), skin = k.chain(names), from = 0.02;
  k.coat('tail', (s) => sweep(s, Array.from({ length: n + 1 }, (_, i) => c(lerp(from, 1, i / n))), (f) => { const [a, b] = tf.r(lerp(from, 1, f)), i = Math.round(f * n); const g = tf.kind === 'bare' ? (i % 3 === 0 ? 0.9 : 1.03) : 1; return [b * g, a * g]; }, (p) => skin(p), { cols: k.n(9), caps: true, up: new Vector3(1, 0, 0) }));
}
/** Long fur on a tail: locks from every side of it that lie along it and stand out as they go; `where` thins them (0 to 1). */
export function brush(k: Kit, o: { gap: number; wide: number; rise: number; seed?: number; thick?: number; flat?: number }): void {
  const { tail, tf } = notes(k.traits), hair = tf.hair ?? (() => 0.05), c = curve(tail.map((p) => new Vector3(...p))), skin = k.chain(k.skel.roles.tail);
  const len = tail.reduce((a, p, i) => (i ? a + Math.hypot(p[1] - tail[i - 1][1], p[2] - tail[i - 1][2]) : 0), 0), rows = Math.round(len / (o.gap * 0.8));
  for (let i = 1; i <= rows; i++) {
    const f = i / rows, p = c(f), d = c(Math.min(1, f + 0.02)).sub(c(Math.max(0, f - 0.02))).normalize(), up = new Vector3(1, 0, 0).cross(d).normalize(), [a, b] = tf.r(f), L = hair(f), m = Math.max(4, Math.round(((a + b) * Math.PI) / o.gap));
    if (L < 0.008) continue;
    for (let j = 0; j < m; j++) {
      const id = i * 57 + j * 13 + (o.seed ?? 0), q = ((j + 0.5 * (i % 2) + 0.5 * (hash(id) - 0.5)) / m) * Math.PI * 2, side = Math.sin(q), top = Math.cos(q), out = new Vector3(side, 0, 0).addScaledVector(up, top), root = p.clone().add(new Vector3(side * a * 0.8, 0, 0)).addScaledVector(up, top * b * 0.8).addScaledVector(d, (hash(id + 3) - 0.5) * o.gap);
      // (the hair of a tail parts to its two sides more than up and down)
      const flat = 1 - (o.flat ?? 0) * Math.abs(top), rise = o.rise * flat * (0.8 + 0.4 * hash(id + 5));
      const way = d.clone().multiplyScalar(1 - rise).addScaledVector(out, rise).normalize(), s = skin(root);
      k.lock(root, way, { len: L * (0.75 + 0.5 * hash(id + 7)) * (0.75 + 0.25 * flat), wide: o.wide * (0.8 + 0.4 * hash(id + 9)), thick: o.thick ?? 0.4, droop: 0.02, curl: 0.12 * (hash(id + 11) - 0.5), points: 3, skin: s, flat: new Vector3().crossVectors(out, d), on: 'brush' });
    }
  }
  // the end: a spray of them
  const tip = c(1), d = tip.clone().sub(c(0.94)).normalize(), L = hair(1);
  if (L > 0.012) for (let j = 0; j < 9; j++) { const q = (j / 9) * Math.PI * 2, s = j ? 0.3 : 0; k.lock(c(0.985), d.clone().add(new Vector3(Math.sin(q) * s, 0, 0)).addScaledVector(new Vector3(1, 0, 0).cross(d), Math.cos(q) * s), { len: L * (j ? 1 : 1.2), wide: o.wide, thick: 0.5, points: 3, skin: skin(tip), on: 'brush' }); }
}
/** The fur that stands out from a body: cheeks, breast, rump and belly, and with `fur` over 1 all over it. */
export function rodentFur(k: Kit): void {
  const { h } = notes(k.traits), fur = k.b('fur'), [, , bz] = k.j('LeftFoot');
  if (fur < 0.12) return;
  const o = { len: 0.018 + 0.026 * fur, wide: 0.0085 + 0.0036 * fur, gap: 0.0205 + 0.003 * fur, rise: 0.13 + 0.12 * Math.min(1.2, fur), droop: 0.1, thick: 0.34, points: 3 };
  k.shag((q) => (q.part === 'cheek' && q.n.z < 0.3 && Math.abs(q.n.x) > 0.3 && q.y < h(0, 0.03, 0)[1] ? 0.85 : 0), { ...o, len: o.len * 0.9, way: (p) => [Math.sign(p.x) * 0.5, -0.6, -0.9] });
  k.shag((q) => (q.part === 'neck' && q.n.z * 0.8 - q.n.y * 0.6 > 0.25 && q.s < 0.8 ? 0.8 : q.part === 'trunk' && q.s > 0.93 && q.n.y < 0.4 ? 0.7 : 0), { ...o, len: o.len * 1.15, way: (_p, n) => [n.x * 0.35, -1, 0.1] });
  k.shag((q) => (q.part === 'haunch' && q.n.z < -0.35 && q.y < 0.17 ? 0.8 : q.part === 'trunk' && q.s < 0.14 ? 0.55 : 0), { ...o, way: () => [0, -1, -0.45] });
  k.shag((q) => (q.part === 'trunk' && q.round < -52 && q.s > 0.3 && q.z > bz ? 0.65 : 0), { ...o, way: () => [0, -0.5, -1] });
  if (fur > 0.9) {
    // so thick that the whole outline is of it
    k.shag((q) => (q.part === 'trunk' || (q.part === 'neck' && q.s < 0.85) || (q.part === 'haunch' && q.n.z > -0.4) ? 0.9 : 0), { ...o, len: o.len * 1.1, gap: o.gap * 1.25, rise: 0.16 + 0.06 * fur, seed: 4 });
    k.shag((q) => (q.part === 'head' && q.z < h(0, 0, 0.05)[2] && q.n.y > -0.2 ? 0.75 : 0), { ...o, len: 0.024 * fur, wide: 0.0095, gap: 0.018, rise: 0.2, seed: 5, way: (_p, n) => [n.x * 0.5, 0.15, -1] });
  }
}

// ---- the paint ------------------------------------------------------------------------------------------------------------------------------------
export type Colors = Record<string, RGB>;
/** Where a place of the coat is, in the words the patterns of both use. */
export interface Where { N: Notes; u: number; v: number; z: number; head: boolean; trunk: boolean; fore: boolean; hind: boolean; tail: boolean; ear: boolean; wild: number; fine: number; low: number; back: number; tailAt: number; eyeD: number }
export function whereOf(p: Spot, t: Traits): Where {
  const N = notes(t), { hs } = N, o = N.h(0, 0, 0), u = Math.abs(p.x) / hs, v = (p.y - o[1]) / hs, z = (p.z - o[2]) / hs, P = p.part, tail = P === 'tail' || P === 'paddle' || p.on === 'tail' || p.on === 'brush';
  const wild = (noise(p.x, p.y, p.z, 0.026, t.seed) - 0.5) * 2, fine = (noise(p.x, p.y, p.z, 0.009, t.seed + 3) - 0.5) * 2, trunk = P === 'trunk' || P === 'neck', nape = P === 'neck' ? 0.6 * p.ny - 0.8 * p.nz : 0;
  // how much a place is underneath, with the ragged line fur has between two colours
  const low = P === 'neck' ? 1 - edge(nape + 0.22 * wild, -0.3, 0.1) : P === 'trunk' ? p.under(-30 + 14 * wild + 14 * jag(p, 0.045, t.seed), 5) : 0;
  return { N, u, v, z, head: (P === 'head' || P === 'cheek' || P === 'lip' || P === 'chin') && !tail, trunk: trunk && !tail, fore: P === 'foreleg' || P === 'paw', hind: P === 'foot' || P === 'hindleg' || P === 'haunch', tail, ear: p.on === 'ear' || p.on === 'earIn', wild, fine, low, back: edge(p.y + 0.018 * wild, N.back + 0.0, 0.06), tailAt: tail ? alongLine(N.tail, 0, p.y, p.z) : 0, eyeD: Math.hypot(Math.abs(p.x) - N.eye[0], (p.y - N.eye[1]) * 1.05, p.z - N.eye[2]) / (hs * t.body.eyes) };
}
/** Naked skin at the ends of the legs, how far up it goes (reference units over the ground), with the fur's own edge. */
export function bareFeet(p: Spot, c: Colors, W: Where, high = 0.03, tone: RGB = c.skin): void {
  if (p.on === 'toe' || p.on === 'web') return void (p.set(tone).tone(p.on === 'web' ? 0.82 : 1), (p.on = 'skin'));
  if (!(W.fore || W.hind) || p.part === 'haunch') return;
  const k = 1 - edge(p.y + 0.006 * W.wild + 0.004 * W.fine, high, 0.004);
  p.mix(tone, k);
  if (k > 0.5) {
    // (the creases over the joints, and pads under the foot)
    if (p.part === 'foot') p.mix(c.dark, 0.16 * (1 - edge(Math.abs(((p.along / 0.017) % 1) - 0.5), 0.08, 0.08)));
    p.on = 'skin';
  }
}
/** The lips, the split under the nose and the mouth behind them; the lids; a bare tail in rings. Last of all. */
export function rodentFace(p: Spot, c: Colors, t: Traits, W: Where, o: { dots?: boolean } = {}): void {
  const { N, u, v, z, head } = W, { hs, tip: pz } = N, bl = Math.min(1, t.body.blunt);
  if (p.on === 'earIn') { p.set(c.earIn).tone(0.94 + 0.1 * W.fine * 0.5).mix(c.dark, 0.25 * (1 - edge(Math.hypot(u - EAR[0], v - EAR[1], z - EAR[2]), 0.03 * t.body.ears, 0.03))); return; }
  if (p.on === 'tail' && N.tf.kind === 'bare') { const f = W.tailAt * 34; p.set(c.tail ?? c.skin).mix(c.dark, 0.3 * (1 - edge(Math.abs(f - Math.round(f)), 0.17, 0.1)) + 0.18 * edge(p.ny, 0.2, 0.5)); p.on = 'skin'; return; }
  if (head && !p.on) {
    const lip = lerp(-0.003, -0.0065, bl), f = z - lerp(0.082, 0.088, bl), off = Math.abs(v - lip - 0.0025 + (0.0045 * f) / (pz - 0.065)), d = f < 0 ? Math.hypot(off, f) - 0.0017 : off - 0.0017 - 0.061 * f, deep = p.cut === 'lips' || d < 0.0025 ? -N.flesh.at(p.x, p.y, p.z) / hs : 0;
    p.mix(c.lips, 0.9 * Math.max(1 - edge(d, 0.0027, 0.0008), edge(deep, 0.0022, 0.001), z > pz - 0.004 && v < lerp(0.013, 0.02, bl) && v > lip - 0.002 ? 1 - edge(u, 0.0018, 0.0012) : 0));
    if (deep > 0) p.mix(c.mouth, edge(deep, 0.0065, 0.002)).tone(1 - 0.6 * edge(deep, 0.026, 0.02));
    // (where the whiskers stand)
    if (p.part === 'lip' && o.dots !== false) for (const [y, q] of [[0.0125, 0], [0.0075, 0.003], [0.0025, 0]]) for (const dz of [0, 0.007]) p.mix(c.dark, 0.6 * (1 - edge(Math.hypot(z - pz + 0.004 + dz + q * 0.5, v - y), 0.0011, 0.0008)) * edge(u, lerp(0.013, 0.02, bl), 0.004));
  }
  if (p.on === 'lid') p.mix(c.dark, 0.22);
  // (the pen leaves alone what has no way to go along)
  if (!p.on && (p.part === 'lip' || p.part === 'paw' || p.part === 'cheek' || p.part === 'chin' || (p.part === 'trunk' && (p.s > 0.97 || p.s < 0.03)) || (p.part === 'head' && p.s < 0.12))) p.on = 'skin';
}
// ---- how it holds itself --------------------------------------------------------------------------------------------------------------------------------
/** A value that goes from one to the next in quick jerks and rests between them, as a small head does: [when it goes, to where]. */
export function snap(t: number, k: [number, number][], quick = 0.12): number {
  let v = k[0][1];
  for (let i = 1; i < k.length; i++) v = lerp(v, k[i][1], smoothstep(k[i][0], k[i][0] + quick, t));
  return v;
}
/** Those that graze off the ground and hold nothing: the cavies. */
const grazer = (a: ClipContext): boolean => a.body.heels > 0.5 || a.options.ears === 'petal';
/** As it stands about, its long feet flat on the ground. */
export function stood(p: APose, a: ClipContext, run = 0): void {
  carried(p, a, run);
  p.leg('H', { lay: 1 - Math.min(1, 1.6 * a.body.heels) });
  // (a stub is no tail to be laid on the ground)
  if (tailKind(a) === 'stub') p.through = true;
}
/** How far one may tip up on all fours before its rump is on the ground: a fat one hardly (0 to 1). */
const lean = (a: ClipContext): number => clamp(1 - 2.6 * (a.body.bulk - 1), 0.15, 1);
/** The trunk brought up if it would go into the ground: a fat one on short legs has nowhere to go. */
export function clear(p: APose, a: ClipContext): void {
  const s = p.skel, w = a.body.bulk, fat = 0.012 * a.body.fur, big = Math.max(0, w - 1), r = Math.sqrt(w);
  let low = Infinity;
  for (const [b, dy, rx, ry] of [['Hips', -0.022, 0.102, 0.108], ['Loin', -0.047, 0.113, 0.118], ['Chest', -0.016, 0.09, 0.095]] as const) {
    const [, y, z] = s.j(b);
    for (let i = 0; i < 9; i++) { const q = ((i - 4) / 4) * 1.9; low = Math.min(low, point(p, b, [Math.sin(q) * (rx * w + fat + 0.02 * big), y + dy - Math.cos(q) * (ry * r + fat), z]).y); }
  }
  if (low < 0.004) p.y += (0.004 - low) / legOf(s);
}
/** How a tail lies against how it is modelled: `up` its angle against the ground at `f` along it (0 to 1, degrees), `side` its turn to the left there, `k` of the way. Called once the trunk is where it is going to be. */
export function tailAs(p: APose, k: number, up: ((f: number) => number) | null, side?: (f: number) => number): void {
  const s = p.skel, t = s.roles.tail, n = t.length, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
  if (!n) return;
  const H = bone(p, 'Hips').q, left = new Vector3(1, 0, 0).applyQuaternion(H), last = new Quaternion(), q = up ? H.clone().invert().multiply(new Quaternion().setFromAxisAngle(Y, Math.atan2(-left.z, left.x))) : new Quaternion();
  t.forEach((b, i) => {
    const f = n > 1 ? i / (n - 1) : 0, j = Math.max(0, Math.min(i, n - 2)), a = s.at[s.index[t[j]]], e = s.at[s.index[t[j + 1] ?? b]], rest = n > 1 ? Math.atan2(e.y - a.y, a.z - e.z) / D : 0;
    const at = q.clone().multiply(new Quaternion().setFromAxisAngle(Y, -(side ? side(f) : 0) * D)).multiply(new Quaternion().setFromAxisAngle(X, up ? (up(f) - rest) * D : 0));
    p.turns.set(b, (p.turns.get(b)?.clone() ?? new Quaternion()).multiply(new Quaternion().slerp(last.clone().invert().multiply(at), k)));
    last.copy(at);
  });
}
/** What sort of tail it has: one that drags, one that is carried over the back, or hardly any. */
export const tailKind = (a: ClipContext): 'cord' | 'plume' | 'stub' | 'flat' => { const o = a.options.tail; return o === 'long' || o === 'tuft' ? 'cord' : o === 'plume' || o === 'brush' || o === 'bush' ? 'plume' : o === 'stub' ? 'stub' : 'flat'; };
/** The tail of one that stands or sits: a cord lies on the ground in a loose S, a plume stays over the back. */
export function restTail(p: APose, a: ClipContext, u: number, k = 1): void {
  const q = tailKind(a), t = p.skel.roles.tail;
  if ((q === 'cord' || q === 'flat') && k > 0.98 && !p.lie && !p.muzzle && bone(p, t[0]).p.y < 3 * legOf(p.skel)) {
    // (laid on the ground here and not by the solver, that takes a tail for as thick as the rump it comes out of)
    const n = t.length, thick = a.options.tail === 'paddle' ? 0.017 : a.options.tail === 'short' ? 0.025 * a.body.bush : q === 'cord' ? 0.013 : 0.018, up: number[] = [];
    let y = bone(p, t[0]).p.y;
    t.forEach((b, i) => { const j = Math.min(i, n - 2), l = n > 1 ? p.skel.at[p.skel.index[t[j]]].distanceTo(p.skel.at[p.skel.index[t[j + 1]]]) : 0.03, s = clamp((thick - y) / (l * (i < n - 2 ? 1.9 : 1)), -0.66, 0.4); up.push(Math.asin(s) / D); y += s * l; });
    p.through = true;
    return tailAs(p, k, (f) => up[Math.round(f * (n - 1))], q === 'cord' ? (f) => 40 * Math.sin(Math.PI * 1.3 * f + 0.4 + 0.5 * wave(u)) * f + 8 * wave(u) * f : (f) => 10 * wave(u) * f);
  }
  if (q === 'cord') tailAs(p, k, (f) => -42 * (1 - f) + 2, (f) => 40 * Math.sin(Math.PI * 1.3 * f + 0.4 + 0.5 * wave(u)) * f + 8 * wave(u) * f);
  else if (q === 'flat') tailAs(p, k, (f) => -34 * (1 - f) ** 2, (f) => 10 * wave(u) * f);
  else if (q === 'plume') {
    // (it stays upright whatever the trunk does, close behind the back of one that sits up)
    const H = bone(p, 'Hips').q, fw = new Vector3(0, 0, 1).applyQuaternion(H), x = new Vector3(1, 0, 0).applyQuaternion(H), lift = Math.atan2(fw.y, fw.dot(x.cross(new Vector3(0, 1, 0)))) / D;
    [0.5, 0.35, 0.15].forEach((w, i) => p.turn(t[i], w * lift * k, 0, 0));
    p.tail({ up: 3 * wave(u), curl: 8 * wave(u + 0.1), wave: 2, at: u });
  }
}
/** The tail of one that runs: straight out behind, going up and down after the body. */
export function runTail(p: APose, a: ClipContext, u: number, up = 8, much = 12): void {
  const q = tailKind(a);
  if (q !== 'stub') tailAs(p, q === 'plume' ? 0.92 : 1, (f) => (a.options.tail === 'brush' ? 62 : up) + much * wave(u - 0.35 * f) * (0.4 + f), (f) => 5 * wave(u - 0.5 * f) * f);
}
/** One jerk of a plume that runs from its root to its end: `k` how hard. */
export function flick(p: APose, a: ClipContext, k: number, side = 0): void {
  const t = p.skel.roles.tail, n = t.length, plume = tailKind(a) === 'plume';
  // (what lies on the ground can only go up)
  if (k || side) t.forEach((b, i) => p.turn(b, plume ? (i < n * 0.4 ? -20 * k : 16 * k) : i ? -4 * Math.abs(k) : 34 * Math.abs(k), side * (i ? 0.35 : 1), 0));
}
const SPAN = new WeakMap<Skel, Record<string, number>>();
/** How far a leg is from its hip to the ball of its foot when it is all but straight. */
export const span = (s: Skel, id: string): number => { let m = SPAN.get(s); if (!m) SPAN.set(s, (m = Object.fromEntries(s.legs.map((l) => { const j = [...l.bones, l.toe].map((b) => s.at[s.index[b]]); return [l.id, 0.96 * j.slice(1).reduce((a, v, i) => a + v.distanceTo(j[i]), 0)]; })))); return m[id]; };
/** A hand (or a foot) brought to a place, or as near it as the arm is long, `k` of the way. */
export function reach(p: APose, id: string, at: Vector3, k = 1): void {
  const l = p.skel.legs.find((q) => q.id === id)!, sh = bone(p, l.bones[0]).p, d = at.clone().sub(sh), most = span(p.skel, id), far = d.length();
  // (nor nearer than it folds)
  if (far > most) d.multiplyScalar(most / far);
  else if (far < 0.27 * most) d.lengthSq() > 1e-8 ? d.setLength(0.27 * most) : d.set(0, -0.27 * most, 0);
  put(p, id, sh.add(d), k);
}
/** The hands before the breast of one that sits up: `out`, `up` and `ahead` of the middle between its shoulders, in arm lengths, upright whatever the trunk does (`own`: by the trunk itself). */
export function hands(p: APose, k: number, o: { out?: number; up?: number; ahead?: number; curl?: number; grip?: number; own?: boolean } = {}, only?: 'FL' | 'FR'): void {
  if (k < 0.01) return;
  const s = p.skel, [, y, z] = s.j('LeftUpperArm'), A = span(s, 'FL'), c = bone(p, 'Chest').q, mid = point(p, 'Chest', [0, y, z]), left = new Vector3(1, 0, 0).applyQuaternion(c), up = o.own ? new Vector3(0, 1, 0).applyQuaternion(c) : new Vector3(0, 1, 0), on = left.clone().cross(up).normalize();
  for (const [id, g] of [['FL', 1], ['FR', -1]] as const) if (!only || only === id) {
    reach(p, id, mid.clone().addScaledVector(left, (o.out ?? 0.2) * A * g).addScaledVector(up, (o.up ?? -0.24) * A).addScaledVector(on, (o.ahead ?? 0.55) * A), k);
    Object.assign(p.legs[id], { flat: Math.min(p.legs[id].flat, 1 - ramp(k, 0, 0.4)), curl: (o.curl ?? 40) * k });
    if (o.grip) p.turn((g > 0 ? 'Left' : 'Right') + 'Fingers', o.grip * k);
  }
}
/** A place on the head as it is modelled, in head sizes from its joint, where the pose has brought it. */
export const onHead = (p: APose, x: number, y: number, z: number): Vector3 => { const s = p.skel, o = s.j('Head'), hs = s.j('LeftEar')[0] / EAR[0]; return point(p, 'Head', [o[0] + x * hs, o[1] + y * hs, o[2] + z * hs]); };
/** Where the muzzle ends on this one, in head sizes. */
export const muzzleOf = (a: ClipContext): number => 0.112 + 0.032 * a.body.muzzle;
/** A hand brought to a place on the head. */
export function toFace(p: APose, id: 'FL' | 'FR', at: V3, k: number, curl = 30, grip = 0): void {
  const g = id === 'FL' ? 1 : -1;
  reach(p, id, onHead(p, at[0] * g, at[1], at[2]), k);
  Object.assign(p.legs[id], { flat: Math.min(p.legs[id].flat, 1 - ramp(k, 0, 0.4)), curl: curl * k });
  if (grip) p.turn((g > 0 ? 'Left' : 'Right') + 'Fingers', grip * k);
}
/** Sitting up on its haunches, `k` of the way, the trunk `deg` up about the hips that come over the feet; `high` leg lengths up off its rump when it stands on its toes. What the hands do is left to who calls. */
export function haunches(p: APose, a: ClipContext, k: number, deg = 48, high = 0): void {
  tilt(p, deg * k);
  p.z += 0.42 * k * (deg / 50);
  p.y += (high - 0.16) * k;
  p.hips(20 * k);
  p.spine({ arch: (18 - 14 * Math.min(1, high)) * k });
  p.neck({ up: -0.36 * deg * k }).head({ up: -0.4 * deg * k });
  p.leg('H', { lay: Math.max(p.legs.HL.lay, ramp(k, 0, 0.5)) * (1 - ramp(high, 0.5, 1.6) * k), out: 0.08 * k, splay: 10 * k });
}
/** Lying with everything folded away under it. */
export function loaf(p: APose, a: ClipContext, k: number): void {
  const d = ramp(k, 0, 1);
  p.lie = d;
  p.sink = 0.02 * d;
  p.leg('H', { lay: 1, ahead: 0.1 * d, out: 0.06 * d });
  p.leg('F', { lay: d, ahead: 0.36 * d, out: -0.05 * d, up: 0.02 * d });
}
/** Rolled up in a ball on its side, nose to tail, `k` of the way. */
export function ball(p: APose, a: ClipContext, k: number): void {
  const d = ramp(k, 0, 1), q = tailKind(a);
  p.lie = d;
  p.sink = 0.02 * d;
  p.roll -= 16 * d;
  p.leg('H', { lay: 1, ahead: 0.42 * d, out: -0.02 * d });
  p.leg('F', { lay: d, ahead: 0.2 * d, out: -0.12 * d, up: 0.03 * d });
  p.spine({ left: 74 * d, arch: 18 * d });
  p.neck({ left: 38 * d, up: -18 * d }).head({ left: 30 * d, up: -12 * d, tilt: 16 * d });
  if (q === 'cord') tailAs(p, d, () => -4, (f) => 24 + 190 * f);
  else if (q === 'plume') tailAs(p, d, (f) => 14 * (1 - f), (f) => 70 + 130 * f);
  else if (q === 'flat') tailAs(p, d, () => -4, (f) => 20 + 60 * f);
}
/** Over on its side (its right) as if thrown there, `k` of the way. */
export function fallen(p: APose, a: ClipContext, k: number): void {
  const f = ramp(k, 0, 0.6), s = p.skel, [, by, bz] = s.j('Hips'), [cx, , cz] = s.j('LeftUpperArm'), w = s.j('LeftThigh')[0], A = span(s, 'HL');
  p.roll += 82 * k;
  p.y += 0.5 * Math.sin(Math.PI * clamp(k, 0, 1));
  p.spine({ left: -10 * k, arch: 10 * k });
  settle(p, ramp(k, 0, 0.75), [['Hips', [-w - 0.066 * a.body.bulk - 0.008 * a.body.fur, by - 0.04, bz + 0.07]], ['Loin', [-0.113 * a.body.bulk - 0.012 * a.body.fur, by, bz + 0.1]], ['Chest', [-cx - 0.042 * a.body.bulk, by, cz]]], -0.05);
  for (const [id, y, z] of [['HL', -0.34, 0.5], ['HR', -0.46, 0.34]] as const) { reach(p, id, point(p, 'Hips', [id === 'HL' ? w : -w, by + y * lerp(-0.2, 1, ramp(k, 0.5, 1)) * A, bz + z * A]), f); Object.assign(p.legs[id], { flat: 1 - f, lay: p.legs[id].lay * (1 - f), curl: 30 * f }); }
  hands(p, f, { up: -0.5, ahead: 0.5, out: 0.24, curl: 50, own: true });
  // (a flat tail comes down on its flat)
  if (tailKind(a) === 'flat') p.turn(p.skel.roles.tail[0], 0, 0, -78 * k);
}
/** Hair on end: every bone of a bushy tail a little bigger. */
export const bristle = (p: APose, k: number): void => { if (k > 0.01) p.scales.set(p.skel.roles.tail[0], [1 + 0.4 * k, 1 + 0.4 * k, 1]); };
/** Both cheeks filled, `k` of the way (0 to 1); one `only`. */
export const stuffed = (p: APose, k: number, only?: Side): void => { for (const s of ['Left', 'Right'] as const) if (k > 0.004 && (!only || only === s)) p.scales.set(s + 'Pouch', [1 + 0.75 * k, 1 + 0.6 * k, 1 + 0.55 * k]); };

// ---- how it goes ------------------------------------------------------------------------------------------------------------------------------------------
/** The steps of a gait on long flat hind feet and quick hands; `at` leg lengths the middle of a step lies ahead: [fore, hind]. */
export function trip(p: APose, a: ClipContext, u: number, g: Gait, o: { much?: number; way?: 1 | -1; at?: [number, number]; out?: number } = {}): void {
  const much = o.much ?? 1, half = (g.stride * g.down * much) / 2, lift = typeof g.lift === 'number' ? [g.lift, g.lift] : g.lift, high = Math.min(1, 1.6 * a.body.heels), at = o.at ?? [0.06, 0.04];
  for (const l of p.skel.legs) {
    const s: Step = step(u, g.beats[l.id] ?? 0, g.down), fore = l.kind === 'fore';
    s.way *= o.way ?? 1;
    if (!fore && high < 0.5) sole(p, l.id, s, { half, mid: at[1], lift: lift[1] * much, out: o.out ?? 0, curl: 20, roll: 0.5 });
    else handStep(p, l.id, s, half, at[fore ? 0 : 1], lift[fore ? 0 : 1] * much, fore ? 34 : 12);
  }
}
function handStep(p: APose, id: string, s: Step, half: number, mid: number, lift: number, flex: number): void {
  const g = p.legs[id], v = Math.max(0, s.air);
  g.ahead += s.way * half + mid;
  if (s.on >= 0) g.tip = 40 * smoothstep(0.62, 1, s.on);
  else {
    g.up += lift * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 1.2);
    g.flat = 1 - smoothstep(0, 0.3, v) * (1 - smoothstep(0.55, 1, v));
    g.tip = 40 * (1 - smoothstep(0, 0.3, v));
    g.flex = flex * Math.sin(Math.PI * v);
    g.curl = 50 * Math.sin(Math.PI * Math.pow(v, 0.65));
  }
}
export interface Bound { fly: number; tall?: number; trail?: number; arch: number; pitch: number; hind: number; fore: number; deep: number; lift: [number, number]; at?: [number, number] }
/** At speed: thrown off both hind feet, stretched out in the air, down on the hands one after the other, and the back bent double until the hind feet are down ahead of them. */
export function bound(p: APose, a: ClipContext, u: number, g: Gait, o: Bound): void {
  p.leg('H', { lay: 1 - Math.min(1, 1.6 * a.body.heels) });
  if (tailKind(a) === 'stub') p.through = true;
  const off = 1 - o.fly, land = off - o.hind, h = 0.5 * riseOf(g.time, o.fly), tall = o.tall ?? 0.16, v = (4 * h - tall) / o.fly, vd = (4 * h + tall) / o.fly, v1 = (u - off) / o.fly, at = o.at ?? [0.02, -0.3];
  handStep(p, 'FL', step(u, 0, o.fore), g.stride * o.fore * 0.5, at[0], o.lift[0], 40);
  handStep(p, 'FR', step(u, 0.08, o.fore), g.stride * o.fore * 0.5, at[0], o.lift[0], 40);
  const stands = p.legs.HL.lay < 0.5;
  for (const [id, d] of [['HL', 0], ['HR', 0.02]] as const) if (stands) handStep(p, id, step(u, land + d, o.hind), g.stride * o.hind * 0.5, -0.12, 0.2, 10);
  else sole(p, id, step(u, land + d, o.hind), { half: g.stride * o.hind * 0.5, mid: at[1], lift: o.lift[1], out: 0.14, curl: 24, roll: 0.12 });
  const y = u > off ? tall * (1 - v1) + 4 * h * v1 * (1 - v1) : path(u, [[0, 0, -vd], [land * 0.42, -0.5 * o.deep, 0], [land * 0.9, -0.12, 0], [land + o.hind * 0.42, -o.deep, 0], [off, tall, v]]);
  tilt(p, o.pitch * Math.cos(2 * Math.PI * (u - 0.46)));
  const bent = 0.1 * o.arch + 1.1 * o.arch * Math.cos(2 * Math.PI * (u - land + 0.1));
  p.spine({ arch: bent });
  p.hips(0.25 * bent);
  // (the back goes up as it bends, and not the shoulders and the hips down)
  const over = (['LeftUpperArm', 'LeftThigh'] as const).reduce((m, b) => m + (bone(p, b).p.y - p.skel.at[p.skel.index[b]].y) / legOf(p.skel) / 2, 0);
  p.y += y - over;
  clear(p, a);
  // (what is in the air goes up with the body it hangs from)
  for (const [id, down, beat] of [['FL', o.fore, 0], ['FR', o.fore, 0.08], ['HL', o.hind, land], ['HR', o.hind, land + 0.02]] as const) {
    const s = step(u, beat, down);
    if (s.on < 0) hang(p, id, ramp(s.air, 0, 0.12) * (1 - ramp(s.air, 0.97, 1)));
    // (the hind feet left behind, stretched out)
    if (s.on < 0 && id[0] === 'H') p.legs[id].ahead -= (o.trail ?? 1.7) * (stands ? 0.25 : 1) * hold(s.air, 0, 0.2, 0.26, 0.62);
  }
}
/** A foot off the ground, that rises with the joint it hangs from, `k` of what that is over where it stands. */
function hang(p: APose, id: string, k: number): void {
  const b = p.skel.legs.find((l) => l.id === id)!.bones[0];
  if (k > 0) p.legs[id].up += k * Math.max(0, (bone(p, b).p.y - p.skel.at[p.skel.index[b]].y) / legOf(p.skel));
}
/** The height of a leap of a small thing (moments as `Leap`): as high as its time in the air allows, and no more than `most` leg lengths, or it would be a blur. */
export function vault(t: number, a: ClipContext, o: { low: number; off: number; on: number; sunk: number; rest: number; crouch: number; tall: number; land: number; sink: number }, most: number): number {
  const T = o.on - o.off, h = Math.min(most, rise(a, T));
  return path(t, [[0, 0, 0], [o.low, -o.crouch, 0], [o.off, o.tall, (4 * h + o.land - o.tall) / T], [o.on, o.land, (o.land - o.tall - 4 * h) / T], [o.sunk, -o.sink, 0], [o.rest, 0, 0]]);
}
/** The feet of a leap: on the ground until it is off, drawn after it in the air and put out before it comes down. */
export function fly(p: APose, t: number, o: { off: number; on: number }, kick = 0.3): void {
  const T = o.on - o.off, v = clamp((t - o.off) / T, 0, 1), air = hold(t, o.off - 0.02, o.off + 0.18 * T, o.on - 0.25 * T, o.on), early = hold(t, o.off - 0.14, o.off, o.on - 0.1, o.on - 0.02);
  // (the hands are off first and down first)
  p.leg('F', { up: 0.3 * early * (1 - v), ahead: 0.34 * early * (1 - v) + 0.3 * hold(v, 0.4, 0.8, 1, 1.4) * (1 - ramp(t, o.on, o.on + 0.16)), flat: 1 - air, curl: 50 * early * (1 - ramp(v, 0.5, 0.9)), flex: 30 * early * (1 - ramp(v, 0.4, 0.8)) });
  p.leg('H', { up: 0.24 * hold(v, 0.2, 0.55, 0.7, 0.98), ahead: -kick * hold(t, o.off - 0.1, o.off + 0.06, o.off + 0.2 * T, o.on - 0.15 * T) + 0.2 * hold(v, 0.6, 0.94, 1, 2) * (1 - ramp(t, o.on, o.on + 0.2)), lay: 1 - hold(t, o.off - 0.13, o.off - 0.02, o.on - 0.14 * T, o.on), flat: 1 - air, curl: 30 * air, tip: 30 * hold(t, o.off - 0.08, o.off, o.off, o.off + 0.1) });
  for (const id of ['FL', 'FR']) hang(p, id, hold(t, o.off - 0.1, o.off - 0.01, o.on - 0.03, o.on + 0.01));
  for (const id of ['HL', 'HR']) hang(p, id, hold(t, o.off - 0.01, o.off + 0.05, o.on - 0.03, o.on + 0.01));
}
/** Round on the spot, to its left (`way` 1): every foot along a circle about the root. */
function turning(p: APose, u: number, a: ClipContext, way: 1 | -1): void {
  stood(p, a);
  const s = p.skel, o = s.at[0], L = legOf(s), g = a.gaits.walk, A = 26;
  for (const l of s.legs) {
    const q = step(u, g.beats[l.id] ?? 0, 0.62), r = s.at[s.index[l.toe]], x = r.x - o.x, z = r.z - o.z, w = q.way * A * way * D, c = Math.cos(w), n = Math.sin(w), v = Math.max(0, q.air), leg = p.legs[l.id];
    leg.out += ((x * c + z * n - x) * l.side) / L;
    leg.ahead += (z * c - x * n - z) / L;
    leg.toe += (w / D) * l.side;
    leg.up += 0.2 * Math.sin(Math.PI * v);
    leg.curl = 26 * Math.sin(Math.PI * v);
  }
  p.y += 0.02 * wave(u * 2);
  p.spine({ left: way * 24 });
  p.neck({ left: 16 * way }).head({ left: 12 * way, up: 3 * wave(u * 2) });
  restTail(p, a, 0, 0.8);
}
/** What is never still: a nose that works in bursts, and the whiskers with it. Laid under every clip. */
export function alive(c: AnimalClip): AnimalClip {
  const len = typeof c.length === 'number' ? c.length : 1, n = Math.max(1, Math.round(len * 3.2)), bursts = Math.max(1, Math.round(len / 2.2));
  return { ...c, fn: (p, t, u, a) => {
    c.fn(p, t, u, a);
    const w = (t / len) * n, k = typeof c.length === 'number' ? 0.3 + 0.7 * smoothstep(-0.2, 0.5, wave((t / len) * bursts)) : 0.5;
    p.turn('Nose', -11 * k * Math.max(0, wave(w)) + 5 * k * Math.max(0, -wave(w)), 3 * k * wave((t / len) * Math.max(1, Math.round(n / 3))));
  } };
}
/** Food held in both hands at the teeth, and those going at it; `u` turns it in the hands. */
export function nibble(p: APose, a: ClipContext, t: number, k = 1, turn = 0): void {
  const z = muzzleOf(a), y = -0.034;
  toFace(p, 'FL', [0.017, y + 0.004 * wave(turn), z + 0.012 + 0.004 * wave(turn + 0.25)], k, 16, 30);
  toFace(p, 'FR', [0.017, y - 0.004 * wave(turn), z + 0.012 - 0.004 * wave(turn + 0.25)], k, 16, 30);
  p.jaw((5 + 4.5 * wave(t * 6)) * k);
  p.head({ up: 1.4 * wave(t * 6 + 0.2) * k });
}

export const RODENT_CLIPS: Record<string, AnimalClip | null> = {
  Idle: clip('Sit about', 'stand', 6, true, (p, t, u, a) => {
    stood(p, a);
    p.breathe(u * 14, 0.5);
    // it looks in jerks, lifts its nose to smell, and is still between
    const l = snap(t, [[0, 0], [0.7, 16], [2.1, -12], [3.5, -18], [4.6, 6], [5.5, 0]]), n = snap(t, [[0, 0], [1.2, 9], [2.1, -4], [2.9, 7], [3.5, 0], [4.9, -5], [5.6, 0]]);
    p.x += 0.02 * wave(u);
    p.up += 2.5 * hold(t, 1.2, 1.35, 2, 2.15) + 2 * hold(t, 2.9, 3, 3.4, 3.55);
    p.neck({ left: 0.45 * l, up: 0.6 * n }).head({ left: 0.6 * l, up: n, tilt: 0.25 * l });
    ear(p, 'L', { turn: 24 * hold(t, 0.6, 0.7, 1.5, 1.7), back: 6 * wave(u) });
    ear(p, 'R', { turn: 22 * hold(t, 3.4, 3.5, 4.3, 4.5), back: 5 * wave(u + 0.3) });
    restTail(p, a, u);
    p.blink(blinks(t, 2.05, 4.55));
  }),
  LookAround: clip('Look about', 'stand', 7, true, (p, t, u, a) => {
    stood(p, a);
    const k = hold(t, 0.2, 0.55, 5.9, 6.5), l = snap(t, [[0, 0], [0.8, 48], [1.9, 30], [2.7, -44], [4.1, -26], [4.7, 10], [5.8, 0]], 0.16);
    haunches(p, a, 0.42 * k, 40);
    p.spine({ left: 0.2 * l });
    p.neck({ left: 0.5 * l }).head({ left: 0.45 * l, tilt: 0.12 * l, up: snap(t, [[0, 0], [1.4, 8], [2.6, 0], [3.6, 12], [4.7, 0]]) });
    hands(p, Math.min(1, 2 * k), { up: -0.42, ahead: 0.5, out: 0.2 }, 'FL');
    hands(p, Math.min(1, 2 * k), { up: -0.58, ahead: 0.42, out: 0.2 }, 'FR');
    ears(p, { back: -8 * k });
    ear(p, 'L', { turn: 26 * hold(t, 2.6, 2.75, 4, 4.3) });
    ear(p, 'R', { turn: 26 * hold(t, 0.75, 0.9, 1.8, 2.1) });
    restTail(p, a, u);
    p.breathe(u * 16, 0.4);
    p.blink(blinks(t, 2.7, 4.75));
  }),
  Alert: clip('Up, all ears', 'stand', 4, true, (p, t, u, a) => {
    stood(p, a);
    haunches(p, a, 1, 60, 0.32);
    const l = snap(t, [[0, 0], [1.5, 14], [2.8, 0]], 0.1);
    p.neck({ up: 8, left: 0.4 * l }).head({ up: 2, left: 0.6 * l });
    hands(p, 1, { up: -0.36, ahead: 0.52, out: 0.19, curl: 62 });
    ears(p, { back: -14 });
    ear(p, 'R', { turn: 24 * hold(t, 2.2, 2.3, 3.1, 3.3) });
    restTail(p, a, 0);
    p.breathe(u * 12, 0.35);
    p.blink(blinks(t, 1.5));
  }),
  Walk: clip('Trip along', 'move', 'walk', true, (p, _t, u, a) => {
    carried(p, a, 0.3);
    const g = a.gaits.walk;
    trip(p, a, u, g);
    p.y += 0.03 * Math.cos(4 * Math.PI * (u - 0.12)) - 0.02;
    p.x += 0.03 * wave(u + 0.02);
    p.roll -= 2 * wave(u + 0.02);
    p.spine({ left: 6 * Math.cos(2 * Math.PI * u) });
    p.neck({ up: -4 + 3 * wave(u * 2), left: -3 * Math.cos(2 * Math.PI * u) }).head({ up: 4 - 2 * wave(u * 2), left: 4 * wave(u) });
    ears(p, { back: 4 + 4 * wave(u * 2) });
    if (tailKind(a) === 'plume') p.tail({ up: -14 + 4 * wave(u * 2), curl: -20, wave: 5, at: u });
    else tailAs(p, 1, (f) => -30 * (1 - f) + 6 * f, (f) => 16 * wave(u - 0.7 * f) * (0.3 + f));
  }),
  Trot: clip('Scurry', 'move', 'trot', true, (p, _t, u, a) => {
    carried(p, a, 0.7);
    trip(p, a, u, a.gaits.trot);
    p.y += 0.045 * Math.cos(4 * Math.PI * (u - 0.46)) - 0.06;
    p.up -= 2;
    p.roll -= 1.5 * wave(u);
    p.spine({ left: 5 * Math.cos(2 * Math.PI * u) });
    p.neck({ up: -6 }).head({ up: 8 + 2 * wave(u * 2) });
    ears(p, { back: 16 + 6 * wave(u * 2) });
    runTail(p, a, u * 2, 6, 5);
  }),
  Canter: clip('Bound along', 'move', 'canter', true, (p, _t, u, a) => {
    carried(p, a, 0.8);
    bound(p, a, u, a.gaits.canter, { fly: 0.32, arch: 22, pitch: 9, hind: 0.3, fore: 0.17, deep: 0.03, lift: [0.28, 0.1] });
    p.level(0.8);
    ears(p, { back: 16 + 12 * wave(u - 0.05) });
    runTail(p, a, u, 14, 20);
  }),
  Run: clip('Dash', 'move', 'gallop', true, (p, _t, u, a) => {
    carried(p, a, 1);
    bound(p, a, u, a.gaits.gallop, { fly: 0.36, arch: 25, pitch: 7, hind: 0.24, fore: 0.12, deep: 0.02, lift: [0.3, 0.1] });
    p.neck({ up: -8 }).level(0.84);
    ears(p, { back: 40 + 14 * wave(u - 0.05) });
    runTail(p, a, u, 8, 16);
    p.blink(0.08);
  }),
  WalkBack: clip('Back away', 'move', 'walk', true, (p, _t, u, a) => {
    carried(p, a);
    trip(p, a, 1 - u, { ...a.gaits.walk }, { much: 0.5 });
    p.y -= 0.05;
    p.neck({ up: 4 }).head({ up: -2 + 2 * wave(u * 2) });
    ears(p, { back: 14 });
    restTail(p, a, 0, 0.8);
  }, { speed: -0.5 }),
  TurnLeft: clip('Turn on the spot, left', 'move', 'walk', true, (p, _t, u, a) => turning(p, u, a, 1)),
  TurnRight: clip('Turn on the spot, right', 'move', 'walk', true, (p, _t, u, a) => turning(p, u, a, -1)),
  Sneak: clip('Creep', 'move', 'stalk', true, (p, _t, u, a) => {
    carried(p, a, 0.5);
    trip(p, a, u, a.gaits.stalk, { at: [0.14, 0.05] });
    p.y -= 0.16;
    p.up -= 3;
    p.x += 0.05 * wave(u + 0.1);
    p.spine({ arch: -10, left: 7 * Math.cos(2 * Math.PI * u) });
    p.neck({ up: -10, left: 4 * wave(u) }).head({ up: 14 + 3 * wave(u * 2), left: 5 * wave(u + 0.1) });
    ear(p, 'L', { back: -6 + 8 * wave(u), turn: 10 });
    ear(p, 'R', { back: -6 - 8 * wave(u), turn: 10 });
    if (tailKind(a) !== 'stub') tailAs(p, 1, (f) => -26 * (1 - f) + 4, (f) => 14 * wave(u - 0.6 * f) * f);
  }),
  Jump: clip('Jump', 'move', 0.86, false, (p, t, _u, a) => {
    stood(p, a, ramp(t, 0.1, 0.25));
    const T = 0.32, o = { low: 0.16, off: 0.25, on: 0.57, sunk: 0.64, rest: 0.86, crouch: 0.2, sink: 0.2, tall: 0.42, land: 0.16 }, y = vault(t, a, o, 0.8), at = (v: number) => o.off + v * T;
    p.y += y;
    p.up += keys(t, [[0, 0], [0.16, -4], [at(0.05), 26], [at(0.5), 3], [at(0.95), -20], [at(1) + 0.1, -4], [o.rest, 0]]);
    p.spine({ arch: keys(t, [[0, 0], [0.16, 18], [at(0.06), -26], [at(0.5), 8], [at(0.95), 26], [at(1) + 0.09, 16], [o.rest, 0]]) });
    fly(p, t, o, 0.35);
    p.level(0.75);
    ears(p, { back: 6 + 34 * hold(t, at(-0.15), at(0.25), at(0.6), at(1.5)) });
    const k = hold(t, 0.12, at(0.1), at(0.9), o.rest);
    if (tailKind(a) !== 'stub') tailAs(p, k, (f) => keys(t, [[at(0), -20], [at(0.5), 18], [at(1), 60], [o.rest, 20]]) * (0.4 + 0.6 * f));
    restTail(p, a, 0, 1 - k);
  }, { marks: { leap: 0.25, land: 0.57 } }),
  Swim: clip('Swim', 'water', 0.9, true, (p, t, u, a) => {
    stood(p, a);
    p.through = true;
    p.draft = waterline(p.skel, a.L);
    p.up += 7;
    p.y += 0.03 * wave(u * 2);
    p.spine({ left: 5 * wave(u) });
    p.neck({ up: 9 }).head({ up: 3 - 2 * wave(u * 2) });
    // the hands folded under the chin, the hind feet that kick by turns, the tail that steers
    hands(p, 1, { up: -0.5, ahead: 0.42, out: 0.18, curl: 60 });
    for (const [id, d] of [['HL', 0], ['HR', 0.5]] as const) { const s = wave(u + d), c = wave(u + d + 0.25), h = bone(p, id === 'HL' ? 'LeftThigh' : 'RightThigh').p, R = span(p.skel, id); reach(p, id, new Vector3(h.x * 1.12, h.y - R * (0.33 - 0.11 * c), h.z - R * (0.36 - 0.26 * s))); Object.assign(p.legs[id], { lay: 0, flat: 0, curl: 20 + 34 * Math.max(0, s) }); }
    tailAs(p, 1, (f) => (a.options.tail === 'paddle' ? 26 * wave(u - 0.4 * f) : 2), (f) => (a.options.tail === 'paddle' ? 0 : 26) * wave(u - 0.7 * f) * (0.3 + f));
    ears(p, { back: 16 });
  }, { speed: 1.4 }),

  SitDown: clip('Sit up', 'rest', 0.8, false, (p, t, _u, a) => {
    stood(p, a);
    const k = keys(t, [[0, 0], [0.5, 1.05], [0.8, 1]]);
    haunches(p, a, k);
    hands(p, Math.min(1, Math.max(0, 2.6 * k - 0.1)));
    restTail(p, a, 0);
  }, { into: 'Sit' }),
  Sit: clip('Sit up on its haunches', 'rest', 6, true, (p, t, u, a) => {
    stood(p, a);
    haunches(p, a, 1);
    const l = snap(t, [[0, 0], [0.9, 20], [2.3, -16], [3.9, -26], [5.1, 0]]);
    p.neck({ left: 0.45 * l }).head({ left: 0.6 * l, tilt: 0.3 * l, up: snap(t, [[0, 0], [1.4, 8], [2.3, 0], [4.4, 10], [5.1, 0]]) });
    hands(p, 1, { up: -0.24 + 0.07 * hold(t, 3, 3.1, 3.4, 3.6) });
    ear(p, 'L', { turn: 24 * hold(t, 2.2, 2.3, 3.2, 3.4) });
    ear(p, 'R', { turn: 24 * hold(t, 0.8, 0.9, 1.8, 2) });
    restTail(p, a, u);
    p.breathe(u * 14, 0.4);
    p.blink(blinks(t, 0.92, 3.92));
  }),
  StandUp: clip('Down on all fours', 'rest', 0.7, false, (p, t, _u, a) => {
    stood(p, a);
    const k = keys(t, [[0, 1], [0.5, -0.04], [0.7, 0]]);
    haunches(p, a, k);
    hands(p, Math.min(1, Math.max(0, 2.8 * k)));
    restTail(p, a, 0);
  }, { into: 'Idle' }),
  LieDown: clip('Settle down', 'rest', 1.4, false, (p, t, _u, a) => {
    stood(p, a);
    loaf(p, a, ramp(t, 0.15, 1.1));
    p.roll += 3 * wave(t * 1.8) * hold(t, 0.4, 0.7, 0.9, 1.3);
    ears(p, { back: 10 * ramp(t, 0.6, 1.3) });
    restTail(p, a, 0);
  }, { into: 'Lie' }),
  Lie: clip('Lie like a loaf', 'rest', 6, true, (p, t, u, a) => {
    stood(p, a);
    loaf(p, a, 1);
    p.breathe(u * 12, 0.8);
    const l = snap(t, [[0, 0], [1.6, 12], [3.4, -8], [5, 0]], 0.3);
    p.neck({ left: 0.6 * l }).head({ left: 0.5 * l, tilt: 0.3 * l });
    ear(p, 'L', { back: 10, turn: 22 * hold(t, 2.2, 2.35, 3.2, 3.5) });
    ear(p, 'R', { back: 10 + 4 * wave(u) });
    restTail(p, a, 0);
    p.blink(Math.max(0.25 + 0.6 * hold(t, 3.8, 4.4, 5, 5.6), blinks(t, 1.4)));
  }),
  FallAsleep: clip('Roll itself up', 'rest', 2.4, false, (p, t, _u, a) => {
    stood(p, a);
    const k = keys(t, [[0, 0], [1.7, 1.03], [2.1, 1], [2.4, 1]]);
    if (k < 1) loaf(p, a, 1 - k);
    restTail(p, a, 0, Math.max(0, 1 - k));
    ball(p, a, Math.min(1, k));
    p.lie = 1;
    p.blink(keys(t, [[0, 0.25], [0.6, 0.7], [0.9, 0.3], [1.9, 1]]));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep in a ball', 'rest', 5, true, (p, t, u, a) => {
    stood(p, a);
    ball(p, a, 1);
    p.breathe(u * 3, 2.2);
    p.blink(1);
    ears(p, { back: 26 });
    ear(p, 'L', { turn: 14 * hold(t, 3, 3.05, 3.1, 3.3) });
    hands(p, 0);
  }),
  GetUp: clip('Get up', 'rest', 1.1, false, (p, t, _u, a) => {
    stood(p, a);
    loaf(p, a, 1 - ramp(t, 0.05, 0.8));
    p.up += 7 * hold(t, 0.1, 0.4, 0.5, 1);
    restTail(p, a, 0);
    ears(p, { back: 10 * (1 - ramp(t, 0, 0.5)) });
  }, { into: 'Idle' }),

  EatStart: clip('Pick something up', 'eat', 1.1, false, (p, t, _u, a) => {
    stood(p, a);
    if (grazer(a)) return void (graze(p, a, ramp(t, 0.1, 0.9), 0.06), restTail(p, a, 0));
    // the nose finds it, both hands take it, and up
    const d = hold(t, 0, 0.32, 0.45, 0.72), k = ramp(t, 0.42, 0.98);
    haunches(p, a, k, 40);
    if (d > 0) p.muzzle = { k: d, y: 0.12, pitch: -40, bend: a.manner.bend };
    p.up -= 5 * d;
    nibble(p, a, 0, Math.min(1, 2 * k));
    restTail(p, a, 0);
  }, { into: 'Eat' }),
  Eat: clip('Eat out of its hands', 'eat', 4, true, (p, t, u, a) => {
    stood(p, a);
    if (grazer(a)) {
      graze(p, a, 1, 0.05 + 0.2 * hold(t, 2.3, 2.5, 3.3, 3.7));
      p.jaw(6 + 6 * wave(t * 3));
      p.neck({ left: 8 * wave(u) }).head({ left: 7 * wave(u + 0.05), up: 2.5 * wave(t * 3 + 0.2), tilt: 3 * wave(u * 2) });
    } else {
      haunches(p, a, 1, 40);
      // it goes round in the hands, a corner at a time
      const l = snap(t, [[0, 0], [1.7, 14], [2.9, 0]], 0.14);
      p.neck({ left: 0.4 * l }).head({ left: 0.6 * l, up: snap(t, [[0, -4], [1.7, 6], [2.9, -4]]) });
      nibble(p, a, t, 1, snap(t, [[0, 0], [0.9, 0.5], [2.2, 1], [3.3, 1.5]], 0.25) * (2 / 1.5));
    }
    ear(p, 'L', { turn: 22 * hold(t, 1.6, 1.7, 2.6, 2.8) });
    ear(p, 'R', { back: 5 * wave(u) });
    restTail(p, a, u);
    p.breathe(u * 8, 0.35);
    p.blink(blinks(t, 0.7, 2.95));
  }),
  EatEnd: clip('Done', 'eat', 0.9, false, (p, t, _u, a) => {
    stood(p, a);
    if (grazer(a)) return void (graze(p, a, 1 - ramp(t, 0.05, 0.8), 0.06), p.jaw(6 * Math.max(0, wave(t * 4)) * (1 - ramp(t, 0.6, 0.9))), restTail(p, a, 0));
    const k = 1 - ramp(t, 0.25, 0.8);
    haunches(p, a, k, 40);
    nibble(p, a, t, Math.min(1, 2.6 * k));
    p.jaw(5 * Math.max(0, wave(t * 5)) * (1 - ramp(t, 0.6, 0.9)));
    restTail(p, a, 0);
  }, { into: 'Idle' }),
  Drink: clip('Drink', 'eat', 3, true, (p, t, u, a) => {
    stood(p, a);
    graze(p, a, 1, 0.05);
    p.jaw(5 + 4 * wave(t * 5));
    p.head({ up: 1.2 * wave(t * 5) });
    p.breathe(u * 6, 0.35);
    ear(p, 'L', { back: 6 });
    ear(p, 'R', { back: 4, turn: 24 * hold(t, 1.6, 1.7, 2.3, 2.5) });
    restTail(p, a, u);
    p.blink(blinks(t, 1.2));
  }),
  Sniff: clip('Sniff about', 'eat', 3, true, (p, t, u, a) => {
    stood(p, a);
    graze(p, a, 0.92, 0.17 + 0.05 * wave(u * 3));
    p.neck({ left: 18 * wave(u) }).head({ left: 13 * wave(u + 0.06), up: 5 + 3 * wave(t * 5) });
    p.spine({ left: 8 * wave(u) });
    ears(p, { back: 2 });
    p.breathe(t * 4, 0.3);
    restTail(p, a, u);
    p.blink(blinks(t, 1.8));
  }),

  Yawn: clip('Yawn', 'voice', 2.2, false, (p, t, _u, a) => {
    stood(p, a);
    const k = hold(t, 0.25, 0.9, 1.3, 1.9);
    tilt(p, 6 * k);
    p.y -= 0.08 * k;
    p.leg('F', { ahead: 0.08 * k });
    p.neck({ up: 8 * k }).head({ up: 15 * k, tilt: 6 * k });
    p.jaw(40 * hold(t, 0.35, 0.9, 1.35, 1.7));
    ears(p, { back: 26 * k });
    restTail(p, a, 0);
    p.blink(hold(t, 0.45, 0.8, 1.4, 1.9));
    p.breathe(0.25 * k, 1.6);
  }),
  Happy: clip('Hop for joy', 'feel', 1.4, true, (p, t, u, a) => {
    stood(p, a);
    // straight up off all fours, twice, thrown a little round each time
    const half = 0.7, q = t % half, s = t < half ? 1 : -1, T = 0.27, o = { low: 0.11, off: 0.2, on: 0.2 + T, sunk: 0.28 + T, rest: half, crouch: 0.14, sink: 0.14, tall: 0.24, land: 0.12 }, y = vault(q, a, o, 0.42), v = hold(q, 0.18, 0.2 + 0.4 * T, 0.2 + 0.6 * T, 0.2 + T);
    p.y += y;
    p.left += 16 * s * v;
    p.roll += 9 * s * v;
    p.up += 12 * hold(q, 0.12, 0.22, 0.24, 0.36) - 7 * hold(q, 0.3, 0.42, 0.44, 0.6);
    fly(p, q, o, 0.1);
    p.spine({ left: 18 * s * v });
    p.neck({ up: 5 }).head({ up: 8 * v, tilt: -14 * s * v });
    ears(p, { back: 10 + 24 * wave(u * 2 - 0.2) });
    if (tailKind(a) === 'stub') p.tail({ left: 24 * wave(u * 6) });
    else tailAs(p, 0.8, tailKind(a) === 'plume' ? null : (f) => 20 * wave(u * 2 - 0.3 * f), (f) => 30 * wave(u - 0.4 * f) * f);
    p.jaw(6 * v);
    p.blink(0.25);
  }),
  Scared: clip('Press itself flat', 'feel', 2.4, true, (p, t, u, a) => {
    stood(p, a);
    p.lie = 0.94;
    p.leg('F', { ahead: 0.24, lay: 0.7 });
    p.spine({ arch: -4 });
    p.neck({ up: -14 }).head({ up: 13 + 1.2 * wave(u * 26), left: 4 * wave(u) });
    p.x += 0.012 * wave(u * 26);
    ears(p, { back: 58, out: 8 });
    p.breathe(u * 14, 1);
    if (tailKind(a) === 'plume') p.tail({ up: 12, curl: 60 });
    else tailAs(p, 1, () => -8, (f) => -70 * f);
    p.blink(blinks(t, 1.3));
  }),
  ShakeOff: clip('Shake itself', 'feel', 1.2, false, (p, t, _u, a) => {
    stood(p, a);
    const k = hold(t, 0.05, 0.2, 0.7, 0.95), f = (d: number, h = 7) => k * wave((t - d) * h);
    p.y -= 0.06 * k;
    p.head({ tilt: 30 * f(0) }).neck({ up: -5 * k, tilt: 14 * f(0.03) });
    p.spine({ twist: 11 * f(0.08) });
    p.hips(0, 0, 9 * f(0.16));
    ear(p, 'L', { out: 16 * k + 18 * f(0.05), back: 14 * k });
    ear(p, 'R', { out: 16 * k - 18 * f(0.05), back: 14 * k });
    restTail(p, a, 0);
    p.tail({ left: 22 * f(0.2), wave: 12 * k, at: t * 7 });
    p.blink(hold(t, 0.02, 0.18, 0.75, 0.95));
  }),
  Stretch: clip('Stretch', 'feel', 2.4, false, (p, t, _u, a) => {
    stood(p, a);
    const f = hold(t, 0.1, 0.65, 1.1, 1.55), b = hold(t, 1.25, 1.65, 1.85, 2.3);
    p.up -= 12 * f - 7 * b;
    p.y += 0.06 * f + 0.06 * b;
    p.z += -0.12 * f + 0.5 * b;
    p.shift('F', { ahead: 0.26 * f + 0.45 * b });
    p.spine({ arch: -24 * f - 14 * b });
    p.leg('H', { lay: 1 - ramp(b, 0, 0.6) });
    p.hips(-14 * f);
    p.neck({ up: 14 * f + 8 * b }).level(0.4);
    p.jaw(20 * hold(t, 0.45, 0.75, 1, 1.35));
    ears(p, { back: 22 * f });
    restTail(p, a, 0, 1 - 0.8 * f);
    if (tailKind(a) !== 'stub') tailAs(p, 0.8 * f, () => 34);
    p.blink(hold(t, 0.4, 0.7, 1.1, 1.5));
  }),

  Threaten: clip('Stand up to somebody', 'fight', 2, true, (p, t, u, a) => {
    stood(p, a);
    haunches(p, a, 1, 56, 0.2);
    p.z += 0.05 * wave(u * 2);
    p.neck({ up: 2 }).head({ up: -6 + 1 * wave(u * 20), left: 7 * wave(u) });
    // both fists up and the teeth to be seen, that chatter
    for (const [id, d] of [['FL', 0], ['FR', 0.4]] as const) hands(p, 1, { up: 0.02 + 0.1 * wave(u * 2 + d), ahead: 0.68, out: 0.42, curl: 6, grip: 40 }, id);
    p.jaw(12 + 5 * wave(t * 8));
    ears(p, { back: 34 });
    restTail(p, a, 0);
    if (tailKind(a) === 'plume') bristle(p, 1);
    p.breathe(u * 8, 0.7);
    p.blink(0.12);
  }),
  Attack: clip('Leap and bite', 'fight', 0.9, false, (p, t, _u, a) => {
    stood(p, a);
    const w = hold(t, 0, 0.2, 0.23, 0.36), s = hold(t, 0.22, 0.36, 0.44, 0.84);
    p.z += -0.24 * w + 0.75 * s;
    p.y += -0.1 * w - 0.04 * s;
    p.up += -4 * w + 4 * s;
    p.spine({ arch: 20 * w - 16 * s });
    p.leg('H', { lay: 1 - 0.9 * s, tip: 24 * s });
    p.neck({ up: 6 * w - 6 * s }).head({ up: 9 * w + 5 * s, tilt: 10 * s });
    for (const [id, d] of [['FL', 0], ['FR', 0.04]] as const) p.leg(id, { up: 0.45 * hold(t, 0.2 + d, 0.3 + d, 0.36 + d, 0.52 + d), ahead: -0.05 * w + 0.72 * s, flat: 1 - hold(t, 0.2, 0.28, 0.4, 0.52), curl: 20 * s });
    p.jaw(36 * hold(t, 0.16, 0.31, 0.36, 0.41) + 7 * hold(t, 0.4, 0.45, 0.65, 0.84));
    ears(p, { back: 44 * Math.max(w, s) });
    restTail(p, a, 0, 1 - s);
    if (tailKind(a) !== 'stub') tailAs(p, s, () => 14);
  }, { marks: { bite: 0.38 } }),
  Hurt: clip('Hit', 'fight', 0.65, false, (p, t, _u, a) => {
    stood(p, a);
    const k = keys(t, [[0, 0], [0.07, 1], [0.2, 0.7], [0.5, -0.05], [0.65, 0]]);
    p.x -= 0.16 * k;
    p.z -= 0.1 * k;
    p.y -= 0.05 * k;
    p.roll += 9 * k;
    p.spine({ left: 18 * k, arch: 14 * k });
    p.neck({ up: 8 * k, left: 12 * k }).head({ tilt: 14 * k, up: 8 * k });
    p.jaw(24 * hold(t, 0, 0.06, 0.2, 0.34));
    ears(p, { back: 40 * k });
    restTail(p, a, 0);
    p.tail({ up: 20 * k });
    p.blink(0.85 * hold(t, 0, 0.1, 0.2, 0.42));
  }),
  Die: clip('Fall and lie dead', 'fight', 1.5, false, (p, t, _u, a) => {
    stood(p, a);
    p.up += 12 * lean(a) * hold(t, 0, 0.18, 0.28, 0.6);
    p.jaw(20 * hold(t, 0.02, 0.1, 0.3, 0.5));
    clear(p, a);
    fallen(p, a, Math.max(0, keys(t, [[0.18, 0], [0.72, 1.05], [0.85, 0.98], [1, 1]])));
    limp(p, a, ramp(t, 0.4, 1.1));
    p.head({ tilt: 5 * ring(t - 0.76, 2.6, 0.35) });
    p.blink(ramp(t, 0.8, 1.15));
  }, { into: 'Dead', marks: { fall: 0.72 } }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => {
    stood(p, a);
    fallen(p, a, 1);
    limp(p, a, 1);
    p.blink(1);
  }),

  Upright: clip('Stand on its hind legs', 'tricks', 5, true, (p, t, u, a) => {
    stood(p, a);
    haunches(p, a, 1, 68, 0.62);
    p.y += 0.02 * wave(u * 2);
    const l = snap(t, [[0, 0], [0.6, 42], [1.9, -20], [2.7, -46], [4.2, 0]], 0.16);
    p.spine({ left: 0.15 * l });
    p.neck({ left: 0.45 * l, up: 4 }).head({ left: 0.5 * l, up: snap(t, [[0, 4], [1.2, 14], [1.9, 4], [3.3, 16], [4.2, 4]]) });
    hands(p, 1, { up: -0.4 + 0.04 * wave(u * 2), ahead: 0.48, out: 0.18, curl: 66 });
    ear(p, 'L', { back: -8, turn: 24 * hold(t, 2.6, 2.7, 4, 4.2) });
    ear(p, 'R', { back: -8, turn: 24 * hold(t, 0.55, 0.65, 1.7, 1.9) });
    restTail(p, a, 0);
    p.breathe(u * 12, 0.35);
    p.blink(blinks(t, 1.95, 4.25));
  }),
  SniffAir: clip('Smell what is in the wind', 'tricks', 3, true, (p, t, u, a) => {
    stood(p, a);
    haunches(p, a, 0.62, 44);
    const w = wave(u * 2);
    p.z += 0.06;
    p.neck({ up: 14 + 3 * w, left: 12 * wave(u) }).head({ up: 16 + 5 * w + 2 * wave(t * 6), left: 9 * wave(u + 0.06) });
    hands(p, 1, { up: -0.44, ahead: 0.55, curl: 58 }, 'FL');
    hands(p, 1, { up: -0.56, ahead: 0.45, curl: 62 }, 'FR');
    ears(p, { back: 8 });
    restTail(p, a, u);
    p.breathe(t * 5, 0.5);
    p.blink(Math.max(0.3, blinks(t, 1.7)));
  }),
  WashFace: clip('Wash its face', 'tricks', 3.2, true, (p, t, u, a) => {
    stood(p, a);
    // the hands licked, then both drawn down over the face from behind the ears, again and again
    const w = hold(t, 0.6, 0.85, 2.85, 3.1), lick = 1 - w, H = 2.5, z = muzzleOf(a);
    haunches(p, a, 1, 46);
    const s0 = 0.5 + 0.5 * Math.cos(2 * Math.PI * H * (t - 0.85));
    p.neck({ up: -5 }).head({ up: -8 - 12 * w * (1 - s0) + 3 * lick * wave(t * 6.25), tilt: 5 * wave(u * 2) * w });
    for (const [id, d] of [['FL', 0], ['FR', 0.04]] as const) {
      const q = 0.5 + 0.5 * Math.cos(2 * Math.PI * H * (t - 0.85 - d));
      // (over the face, a hand's thickness off it: an egg about the skull)
      const d3 = new Vector3(lerp(0.34, 0.62, q), lerp(-0.1, 0.8, q), lerp(1, 0.28, q)), l = 1 / Math.hypot(d3.x / 0.056, d3.y / 0.057, d3.z / (z - 0.045)) + 0.021;
      toFace(p, id, [lerp(0.009, d3.x * l, w), lerp(-0.018 + 0.006 * wave(t * 6.25 + d * 4), 0.034 + d3.y * l, w), lerp(z + 0.012, 0.045 + d3.z * l, w)], 1, 14);
    }
    p.jaw(7 * lick * (0.6 + 0.4 * wave(t * 6.25)));
    ears(p, { back: 10 + 30 * w * s0 });
    restTail(p, a, u);
    p.blink(w * (0.35 + 0.65 * s0));
  }),
  StuffCheeks: clip('Fill its cheeks', 'tricks', 4.2, false, (p, t, _u, a) => {
    stood(p, a);
    // one thing after the other, pushed in with both hands: left, right, left, right
    const k = keys(t, [[0, 0], [0.45, 1.04], [0.6, 1], [3.7, 1], [4.15, 0]]), n = Math.floor(clamp((t - 0.6) / 0.75, 0, 3.999)), q = clamp((t - 0.6) / 0.75, 0, 4) - n, go = t > 0.6 && t < 3.6 ? 1 : 0, push = go * hold(q, 0.42, 0.62, 0.74, 0.96), z = muzzleOf(a), s = n % 2 ? -1 : 1;
    const full = (side: number) => [0, 1, 2, 3].reduce((m, i) => (i % 2 === (side > 0 ? 0 : 1) ? m + 0.5 * ramp(t, 0.6 + 0.75 * (i + 0.5), 0.6 + 0.75 * (i + 0.82)) : m), 0) * (1 - 0.0 * t);
    haunches(p, a, k, 42);
    p.neck({ up: 2 * push }).head({ up: 9 * push - 3, left: -7 * s * push, tilt: 9 * s * push });
    const low = go * (1 - hold(q, 0.2, 0.44, 0.8, 1.02));
    for (const [id, d] of [['FL', 0], ['FR', 0.003]] as const) toFace(p, id, [0.012 + 0.012 * low, lerp(-0.016, -0.055, low) + d, z + 0.012 - 0.016 * push + 0.02 * low], Math.min(1, 1.2 * k), 18, 26);
    p.jaw(24 * go * hold(q, 0.32, 0.5, 0.62, 0.8) + 4 * Math.max(0, wave(t * 7)) * (1 - push) * k);
    stuffed(p, full(1), 'Left');
    stuffed(p, full(-1), 'Right');
    ears(p, { back: 10 * push });
    restTail(p, a, 0);
    p.blink(0.6 * push);
  }, { into: 'Stuffed' }),
  Stuffed: clip('Sit with full cheeks', 'tricks', 3, true, (p, t, u, a) => {
    stood(p, a);
    stuffed(p, 1 + 0.05 * wave(u * 3));
    const l = snap(t, [[0, 0], [0.8, 16], [1.9, -12], [2.6, 0]]);
    p.neck({ left: 0.4 * l }).head({ left: 0.6 * l, tilt: 0.3 * l, up: 3 });
    p.jaw(2 + 2 * Math.max(0, wave(t * 5)) * hold(t, 1, 1.1, 1.7, 1.8));
    p.breathe(u * 7, 0.45);
    restTail(p, a, u);
    p.blink(blinks(t, 0.85, 2));
  }),
  Scratch: clip('Scratch behind its ear', 'tricks', 2.4, true, (p, t, u, a) => {
    stood(p, a);
    // on three feet, the head held down to the hind foot that goes like a drum
    const k = hold(t, 0.15, 0.45, 1.95, 2.3), w = wave(t * 7.5) * hold(t, 0.4, 0.55, 1.8, 2);
    p.roll -= 9 * k;
    p.x -= 0.14 * k;
    p.up += 10 * lean(a) * k;
    p.spine({ left: 34 * k, arch: 14 * k });
    clear(p, a);
    p.neck({ left: 14 * k, up: -8 * k }).head({ tilt: 30 * k + 1.5 * w, left: 6 * k, up: -8 * k });
    const at = onHead(p, 0.062, 0.05, -0.012 + 0.016 * w).addScaledVector(new Vector3(0, 1, 0), (-0.02 + 0.012 * w) * 1.4);
    reach(p, 'HL', at, k);
    Object.assign(p.legs.HL, { lay: 1 - ramp(k, 0, 0.35), flat: 1 - ramp(k, 0, 0.35), curl: 30 * k, splay: 26 * k });
    p.legs.HR.lay = 1;
    ear(p, 'L', { back: 26 * k, out: 14 * k + 5 * w });
    restTail(p, a, 0);
    p.blink(0.75 * k);
  }),
  Freeze: clip('Freeze', 'tricks', 4, true, (p, t, u, a) => {
    stood(p, a);
    // caught in the middle of a step: nothing moves but one ear and the heart
    p.up += 4;
    p.x -= 0.05;
    p.leg('FL', { up: 0.32, ahead: 0.26, flat: 0, curl: 58, flex: 20 });
    p.neck({ up: 10 }).head({ up: -4 });
    p.breathe(u * 16, 0.25);
    ear(p, 'L', { back: -12 });
    ear(p, 'R', { back: -10, turn: 30 * hold(t, 1.9, 1.96, 2.9, 2.98) });
    p.look(0, 3 * hold(t, 2, 2.05, 2.6, 2.7));
    restTail(p, a, 0);
  }),
  Hurry: clip('Rush and check', 'tricks', 'walk', true, (p, t, u, a) => {
    carried(p, a, 0.6);
    // in fits and starts: four steps of the scurry's length in a time that runs now fast, now slow, the root going evenly on under it
    const g = a.gaits.trot, N = 4, warp = (0.27 / (4 * Math.PI)) * Math.sin(4 * Math.PI * t), slip = N * g.stride * warp, fast = Math.cos(4 * Math.PI * t), v = N * (t + warp);
    trip(p, a, v, g);
    p.z += slip;
    p.shift('*', { ahead: slip });
    p.y += 0.04 * Math.cos(4 * Math.PI * (v - 0.46)) - 0.09 - 0.04 * fast + (1 - lean(a)) * (a.body.heels > 0.4 ? -0.05 : 0.13);
    p.up += -1 - 4 * fast;
    p.spine({ left: 5 * Math.cos(2 * Math.PI * v) });
    p.neck({ up: 2 - 9 * fast }).head({ up: 4 + 5 * fast, left: 10 * wave(t) * Math.max(0, -fast) });
    ears(p, { back: 14 + 18 * fast });
    runTail(p, a, v, 8 + 8 * fast, 6);
  }, { strides: 8 }),
  Gnaw: clip('Gnaw at something', 'tricks', 2.4, true, (p, t, u, a) => {
    stood(p, a);
    // the head on one side, both hands against the wood, the chisels going, and a chip spat out now and then
    haunches(p, a, 0.8, 44);
    const spit = hold(t, 1.75, 1.85, 1.95, 2.15), k = 1 - spit;
    p.z += 0.12 + 0.03 * wave(t * 5) * k;
    p.neck({ up: -4, left: 10 }).head({ tilt: 34 * k - 6 * spit, up: -8 + 5 * wave(t * 5) * k, left: -8 - 26 * spit });
    hands(p, 1, { up: 0.12, ahead: 0.86, out: 0.32, curl: -30 });
    p.jaw((11 + 10 * wave(t * 5)) * k + 14 * spit);
    p.spine({ arch: 3 * wave(t * 5 + 0.1) * k });
    ears(p, { back: 16 + 4 * wave(t * 5) });
    restTail(p, a, u);
    p.blink(0.35 * k);
  }, { marks: { bite: 0.15 } }),
  Climb: clip('Climb up', 'tricks', 1, true, (p, _t, u, a) => climbing(p, u, a, 1)),
  ClimbDown: clip('Climb down head first', 'tricks', 0.9, true, (p, _t, u, a) => climbing(p, u, a, -1)),
  Burrow: clip('Dig', 'tricks', 2.2, true, (p, t, u, a) => {
    stood(p, a);
    // the hands go like a mill; now and then both hind feet throw the earth out behind
    const kick = hold(t, 1.6, 1.75, 1.8, 2.02), go = 1 - hold(t, 1.45, 1.6, 1.98, 2.15), w = u * 12;
    // (nose in the hole, rump in the air; it comes up a little to kick)
    p.up -= 17 - 5 * kick;
    p.y += -0.04 + 0.03 * wave(w * 2) * go + 0.1 * kick;
    p.z += 0.02 - 0.05 * kick;
    p.spine({ arch: 20 - 26 * kick });
    p.neck({ up: -16 + 8 * kick }).head({ up: 8 + 3 * wave(w * 2) * go, left: 9 * wave(u) });
    for (const [id, d] of [['FL', 0], ['FR', 0.5]] as const) { const s = wave(w + d), c = wave(w + d + 0.25); p.leg(id, { ahead: lerp(0.1, 0.3 + 0.4 * s, go), up: go * (0.14 + 0.26 * Math.max(0, c)), flat: 1 - 0.8 * go, curl: go * (24 - 26 * s), out: -0.08 }); }
    p.leg('H', { ahead: 0.16 - 0.95 * kick, up: 0.16 * kick + 0.24 * Math.sin(Math.PI * 0.8 * kick), lay: 1 - kick, out: 0.1, curl: 30 * kick, flat: 1 - kick });
    clear(p, a);
    ears(p, { back: 26 + 4 * wave(w * 2) });
    if (tailKind(a) !== 'plume') restTail(p, a, 0);
    p.tail({ up: 22 * kick - (tailKind(a) === 'plume' ? 14 : 0) });
    p.blink(0.35);
  }),
};
/** Up (or, head first, down) something as steep as a wall that stands before it: its feet take hold by turns, hands far over its head. */
export function climbing(p: APose, u: number, a: ClipContext, way: 1 | -1, much = 1): void {
  stood(p, a);
  const s = p.skel, L = legOf(s), A = span(s, 'FL'), B = span(s, 'HL'), o = s.at[0], up = way > 0 ? 82 : -78;
  // (the wall: so far before its belly, or behind its back when it hangs head down)
  p.up += up;
  p.y += (way > 0 && tailKind(a) === 'plume' ? 0.84 : 0.64) / L;
  p.x += 0.12 * wave(u + 0.1);
  p.spine({ left: 9 * wave(u), arch: 5 + 9 * wave(u * 2) });
  p.neck({ up: way > 0 ? 6 : 22, left: -5 * wave(u) }).head({ up: way > 0 ? 6 : 26, left: 6 * wave(u + 0.1) });
  p.z += 0.06 * wave(u * 2);
  const belly = 0.155 * Math.pow(a.body.bulk, 0.7);
  for (const l of s.legs) {
    const fore = l.kind === 'fore', beat = { FL: 0, HR: 0.08, FR: 0.5, HL: 0.58 }[l.id]!, q = step(u, beat, 0.62), hip = bone(p, l.bones[0]).p, v = Math.max(0, q.air);
    // along the wall the way it goes, out from it while a hand is off
    const at = new Vector3(hip.x * (fore ? 1.5 : 2.2), hip.y + way * (fore ? 0.18 * A : -0.42 * B) + way * 0.36 * A * q.way * much, o.z + p.z * L + way * (belly - 0.2 * A * Math.sin(Math.PI * v) * much));
    reach(p, l.id, at);
    Object.assign(p.legs[l.id], { flat: 0, lay: 0, curl: fore ? -34 + 60 * Math.sin(Math.PI * v) : 6 + 20 * Math.sin(Math.PI * v), toe: 0, splay: fore ? 40 : 70 });
  }
  ears(p, { back: 12 + 6 * wave(u * 2) });
  if (tailKind(a) !== 'stub') tailAs(p, 0.9, (f) => (way > 0 ? -84 : 84) + 10 * wave(u * 2 - 0.4 * f), (f) => 20 * wave(u - 0.5 * f) * f);
}
/** The neck, the ears and the tail of one that has nothing left in it. */
function limp(p: APose, a: ClipContext, k: number): void {
  p.neck({ up: 8 * k, tilt: -14 * k }).head({ up: 4 * k, tilt: -8 * k });
  p.jaw(8 * k);
  ears(p, { back: 18 * k });
  if (tailKind(a) === 'cord') p.tail({ sweep: 30 * k });
}
/** The clips of a kind: the plan's, these over them, its own over those, every one with a nose that is never still. */
export const rodentClips = (own: Record<string, AnimalClip | null>): Record<string, AnimalClip | null> => Object.fromEntries(Object.entries({ ...QUADRUPED, ...RODENT_CLIPS, ...own }).map(([n, c]) => [n, c && n !== 'Stand' ? alive(c) : c]));
/** What a gait of these is like: short legs that go round fast. */
export const RODENT_GAITS: Record<string, Partial<Gait>> = {
  walk: { time: 2.1, stride: 2.2, down: 0.6, lift: [0.2, 0.18] },
  trot: { time: 1.65, stride: 3.2, down: 0.42, lift: [0.24, 0.22] },
  canter: { time: 1.95, stride: 6.2, down: 0.3 },
  gallop: { time: 1.96, stride: 9 },
  stalk: { time: 3.2, stride: 1.5, down: 0.72, lift: [0.15, 0.13] },
};
// ---- for what they wear ---------------------------------------------------------------------------------------------------------------------------
/** The lines a tailor goes by on so small a customer: how far a place is from the arm, from the haunch, behind the neck (all over nought where there is room for cloth), and points on the skin. */
export function tailor(k: Kit) {
  const J = (n: string) => new Vector3(...k.j(n)), sh = J('LeftUpperArm'), el = J('LeftForearm'), hp = J('LeftThigh'), kn = J('LeftShin'), n1 = J('Neck1'), hq = k.b('haunch'), w = k.b('bulk'), fat = 0.012 * k.b('fur'), dir = J('Head').sub(J('Chest')).normalize(), q = new Vector3(), d = new Vector3();
  const seg = (p: Vector3, a: Vector3, b: Vector3) => { q.set(Math.abs(p.x), p.y, p.z).sub(a); d.copy(b).sub(a); return q.addScaledVector(d, -clamp(q.dot(d) / d.lengthSq(), 0, 1)).length(); }, top = new Vector3(sh.x * 0.8, sh.y + 0.045, sh.z - 0.045), c = new Vector3(hp.x + 0.003, lerp(hp.y, kn.y, 0.5) - 0.014 * hq, lerp(hp.z, kn.z, 0.5) + 0.002), r = new Vector3(0.06 * w * (0.7 + 0.3 * hq) + 0.6 * fat, 0.09 * hq + 0.5 * fat, 0.112 * hq);
  return {
    sh, el, n1, dir, fat,
    arm: (p: Vector3) => Math.min(seg(p, top, sh) - 0.038, seg(p, sh, el) - 0.028) - 0.5 * fat,
    haunch: (p: Vector3) => { q.set(Math.abs(p.x), p.y, p.z).sub(c).divide(r); return (q.length() - 1.0) * 0.1; },
    neck: (p: Vector3) => -d.copy(p).sub(n1).dot(dir),
    /** Down the breast and on under it, from the throat. */
    front: (off: number, from = 0, to = 1): Edge[] => along(k, Array.from({ length: 6 }, (_, i) => { const a = (72 + 106 * lerp(from, to, i / 5)) * D, o = new Vector3(0, sh.y + 0.02, sh.z - 0.02); return k.flesh.hit(o, [0, Math.cos(a), Math.sin(a)], 1, true) ?? o; }), off, 24, true),
    /** A place on the trunk at `z` along it, `deg` round from the top by the left. */
    side: (z: number, deg: number): Vector3 => { const B = J('Body'), L = J('Loin'), C = J('Chest'), y = z > B.z ? lerp(B.y, C.y, clamp((z - B.z) / (C.z - B.z), 0, 1)) : lerp(B.y, L.y, clamp((B.z - z) / (B.z - L.z), 0, 1)), o = new Vector3(0, y - 0.045, z); return k.flesh.hit(o, [Math.sin(deg * D), Math.cos(deg * D), 0], 1, true) ?? o; },
  };
}
/** Fur and flesh a piece of cloth may lie on. */
export const soft = (part: string): boolean => part === 'trunk' || part === 'neck' || part === 'foreleg' || part === 'haunch';
/** A place on the skull for a hat, before the ears and over the brow: a matrix, in head sizes. */
export const crownAt = (k: Kit, z: number, y: number, tip = 0, roll = 0): Matrix4 => { const { hs, h } = notes(k.traits); return new Matrix4().makeTranslation(...h(0, y, z)).multiply(new Matrix4().makeRotationX(tip * D)).multiply(new Matrix4().makeRotationZ(roll * D)).scale(new Vector3(hs, hs, hs)); };
/** The fur of its brow, that has to go under a hat. */
export const mop = (k: Kit): void => { const y = notes(k.traits).h(0, 0.06, 0)[1]; tuck(k, (p, part) => (part === 'head' ? p.y - y : -1)); };
/** A round spot that lies on something: a hole in a cheese, a dent in a thimble. */
export function dot(k: Kit, channel: string, p: Vector3, n: Vector3, r: number | [number, number], skin: Skin, lift = 0.0006): void {
  const y = (Math.abs(n.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1)).addScaledVector(n, -(Math.abs(n.y) < 0.9 ? n.y : n.z)).normalize(), x = new Vector3().crossVectors(y, n), [a, b] = typeof r === 'number' ? [r, r] : r;
  sheet(k.sink(channel), 1, 12, (u, v, out) => { out.copy(p).addScaledVector(n, lift).addScaledVector(x, Math.cos(u * 2 * Math.PI) * v * a).addScaledVector(y, Math.sin(u * 2 * Math.PI) * v * b); }, () => skin, n, true);
}
/** A flat thing with an outline (star shaped about its middle, going round against the clock as seen from over it) and a thickness, in the plane of x and z of a matrix, its rims a little rounded. */
export function slab(k: Kit, channel: string, line: [number, number][], high: number, m: Matrix4, skin: Skin, o: { rim?: string; round?: number; foot?: (x: number, z: number) => number } = {}): void {
  const n = line.length, c = line.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]), up = new Vector3(0, 1, 0).transformDirection(m), e = o.round ?? high * 0.18, foot = o.foot ?? (() => 0), at = (i: number, f: number, y: number, out: Vector3) => { const p = line[((i % n) + n) % n]; return out.set(lerp(c[0], p[0], f), y + (y < high / 2 ? foot(p[0], p[1]) * f : 0), lerp(c[1], p[1], f)).applyMatrix4(m); }, inset = 1 - e / Math.max(...line.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])));
  for (const s of [1, -1]) sheet(k.sink(channel), 2, n, (u, v, out) => { at(Math.round(u * n), v * inset, s > 0 ? high : 0, out); }, () => skin, up.clone().multiplyScalar(s), true);
  const ys: [number, number][] = [[inset, 0], [1, e], [1, high - e], [inset, high]], P = new Float32Array(4 * n * 3), H = new Float32Array(P.length), q = new Vector3(), mid = new Vector3(c[0], high / 2, c[1]).applyMatrix4(m);
  ys.forEach(([f, y], r) => { for (let i = 0; i < n; i++) { at(i, f, y, q); P.set([q.x, q.y, q.z], (r * n + i) * 3); q.sub(mid); H.set([q.x, q.y, q.z], (r * n + i) * 3); } });
  addGrid(k.sink(o.rim ?? channel), 4, n, P, () => skin, { closed: true, hint: H });
}
export { APose, blinks, bone, clip, cloud, curve, D, ear, ears, edge, hold, jag, keys, legOf, Matrix4, noise, point, put, ramp, ring, settle, sole, step, sweep, tilt, Vector3, wave };
export type { Side };
