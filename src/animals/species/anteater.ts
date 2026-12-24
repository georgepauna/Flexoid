import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { sweep } from '../../core/builder';
import { clamp, hash, hyp, lerp, smoothstep, TAU } from '../../core/math';
import { sheet } from '../../core/prims';
import { graze, QUADRUPED } from '../clips/quadruped';
import { type Gait, stride } from '../gait';
import { curve, type Kit, type RingPoint, v3 } from '../kit';
import { AHEAD, also, type Band, bow, carried, clip, crown, DEG, FORE, frameAt, hands, HIND, hoop, inside, leg, lips, type Mouth, neat, Now, once, pad, type Place, placed, plate, reach, remember, ribbon, type Ring, rot, scoop, settle, squat, stud, tidied, trunk, turned, UP, upright } from '../oddities';
import { cells, cloud, edge, noise, type RGB, type Spot, spots, strokes } from '../paint';
import { type APose, blinks, hold, keys, ramp, ring, wave } from '../pose';
import { quadruped, type QuadJoints, shaped, type V3 } from '../skel';
import { type AnimalClip, type ClipContext, type Manner, registerSpecies, type Traits, type WearDef } from '../types';
import { buckle } from '../wear';

/** A log on legs with a tube at the one end and a flag at the other; it walks on the backs of its hands. One unit is 1.15 m. */
const ANTEATER: QuadJoints = {
  body: [0.4, 0], loin: [0.395, -0.13], hips: [0.37, -0.245], chest: [0.4, 0.125],
  neck: [[0.42, 0.22], [0.428, 0.295]], head: [0.425, 0.365], jaw: [0.4, 0.4],
  tail: [[0.365, -0.35], [0.345, -0.46], [0.325, -0.57], [0.305, -0.68], [0.285, -0.79]],
  fore: { x: 0.085, blade: [0.47, 0.14], shoulder: [0.35, 0.185], elbow: [0.225, 0.13], wrist: [0.085, 0.165], ball: [0.036, 0.185] },
  hind: { x: 0.08, hip: [0.33, -0.24], knee: [0.205, -0.165], hock: [0.07, -0.265], ball: [0.028, -0.2] },
};
/** A pointed thing under a roof. */
const ARMADILLO: QuadJoints = {
  body: [0.235, 0], loin: [0.24, -0.1], hips: [0.222, -0.185], chest: [0.22, 0.1],
  neck: [[0.21, 0.175], [0.208, 0.215]], head: [0.21, 0.25], jaw: [0.19, 0.3],
  tail: [[0.175, -0.29], [0.135, -0.37], [0.1, -0.45], [0.07, -0.53], [0.05, -0.61]],
  fore: { x: 0.074, blade: [0.27, 0.12], shoulder: [0.165, 0.145], elbow: [0.11, 0.095], wrist: [0.048, 0.125], ball: [0.02, 0.155] },
  hind: { x: 0.08, hip: [0.17, -0.18], knee: [0.12, -0.105], hock: [0.045, -0.22], ball: [0.02, -0.165] },
};
/** The same as big as a small car: a dome on four pillars, with a club behind. */
const DOME: QuadJoints = {
  body: [0.33, 0], loin: [0.33, -0.13], hips: [0.3, -0.24], chest: [0.3, 0.13],
  neck: [[0.27, 0.225], [0.265, 0.268]], head: [0.268, 0.305], jaw: [0.23, 0.35],
  tail: [[0.215, -0.36], [0.175, -0.45], [0.15, -0.54], [0.135, -0.63], [0.13, -0.72]],
  fore: { x: 0.105, blade: [0.36, 0.15], shoulder: [0.22, 0.175], elbow: [0.15, 0.14], wrist: [0.075, 0.158], ball: [0.028, 0.18] },
  hind: { x: 0.112, hip: [0.22, -0.23], knee: [0.15, -0.165], hock: [0.078, -0.245], ball: [0.028, -0.205] },
};
/** An artichoke with a long tail. */
const PANGOLIN: QuadJoints = {
  body: [0.285, 0], loin: [0.295, -0.11], hips: [0.275, -0.21], chest: [0.262, 0.105],
  neck: [[0.247, 0.185], [0.24, 0.23]], head: [0.238, 0.27], jaw: [0.22, 0.31],
  tail: [[0.23, -0.32], [0.18, -0.43], [0.13, -0.54], [0.088, -0.65], [0.06, -0.76]],
  fore: { x: 0.074, blade: [0.32, 0.125], shoulder: [0.2, 0.15], elbow: [0.135, 0.095], wrist: [0.056, 0.13], ball: [0.022, 0.16] },
  hind: { x: 0.084, hip: [0.21, -0.205], knee: [0.14, -0.13], hock: [0.052, -0.24], ball: [0.022, -0.182] },
};
/** A bent back, the ears of a hare, the nose of a pig and a tail like a third hind leg. */
const AARDVARK: QuadJoints = {
  body: [0.425, 0], loin: [0.44, -0.13], hips: [0.415, -0.24], chest: [0.395, 0.12],
  neck: [[0.405, 0.205], [0.428, 0.265]], head: [0.44, 0.325], jaw: [0.415, 0.37],
  tail: [[0.35, -0.36], [0.275, -0.45], [0.2, -0.54], [0.135, -0.625], [0.08, -0.71]],
  fore: { x: 0.078, blade: [0.46, 0.14], shoulder: [0.335, 0.18], elbow: [0.215, 0.12], wrist: [0.08, 0.15], ball: [0.028, 0.18] },
  hind: { x: 0.084, hip: [0.365, -0.24], knee: [0.22, -0.145], hock: [0.095, -0.27], ball: [0.028, -0.215] },
};
/** Of a head: how big, the eye, the ear from its root to its tip and how wide, the snout from the skull to its end (how far under the middle line, how far ahead with none and with one of it, how thick at four places). */
const FORMS = {
  anteater: { q: ANTEATER, hs: 1.04, eye: [0.0345, 0.008, 0.052], ear: [[0.034, 0.03, -0.004], [0.052, 0.058, -0.014]], wide: 0.02, snout: { y: [0.0, -0.013, -0.031, -0.052], z: [0.05, 0.3], r: [0.0385, 0.0285, 0.0215, 0.0158] }, skull: [0.05, 0.047] },
  armadillo: { q: ARMADILLO, hs: 1.12, eye: [0.0345, 0.008, 0.046], ear: [[0.02, 0.036, -0.014], [0.042, 0.122, -0.036]], wide: 0.023, snout: { y: [-0.002, -0.012, -0.019, -0.021], z: [0.042, 0.118], r: [0.036, 0.026, 0.019, 0.0148] }, skull: [0.046, 0.045] },
  glyptodont: { q: DOME, hs: 1.15, eye: [0.056, 0.012, 0.072], ear: [[0.05, 0.042, -0.012], [0.072, 0.056, -0.026]], wide: 0.014, snout: { y: [-0.006, -0.014, -0.02, -0.022], z: [0.07, 0.07], r: [0.064, 0.062, 0.058, 0.048] }, skull: [0.068, 0.062] },
  pangolin: { q: PANGOLIN, hs: 1.06, eye: [0.0335, 0.006, 0.048], ear: [[0.037, 0.008, -0.006], [0.046, 0.022, -0.014]], wide: 0.01, snout: { y: [-0.002, -0.012, -0.019, -0.023], z: [0.044, 0.108], r: [0.036, 0.0265, 0.0192, 0.014] }, skull: [0.045, 0.043] },
  aardvark: { q: AARDVARK, hs: 1.06, eye: [0.0385, 0.02, 0.052], ear: [[0.022, 0.044, -0.022], [0.062, 0.218, -0.062]], wide: 0.036, snout: { y: [-0.004, -0.02, -0.032, -0.036], z: [0.052, 0.178], r: [0.0425, 0.0335, 0.0275, 0.0245] }, skull: [0.048, 0.05] },
} as const;
type Form = keyof typeof FORMS;
/** A place along the snout, 0 at the skull and 1 at its end, `off` thicknesses above its middle; and how thick it is there. */
interface Look { form: Form; q: QuadJoints; hs: number; h: Place; eye: V3; at: (f: number, off?: number, x?: number) => V3; thick: (f: number) => number; long: number }
const four = (v: readonly number[], f: number): number => { const x = clamp(f, 0, 1) * 3, i = Math.min(2, Math.floor(x)); return lerp(v[i], v[i + 1], x - i); };
const lookOf = once((t: Traits): Look => {
  const form = (t.options.form as Form) in FORMS ? (t.options.form as Form) : 'anteater', F = FORMS[form], b = t.body, hs = F.hs * b.head * (1 + 0.14 * t.toon), S = F.snout, long = S.z[1] * b.snout, bend = Math.min(1.15, 0.35 + 0.65 * b.snout);
  const local = (f: number, off = 0): [number, number] => [four(S.y, f) * bend + four(S.r, f) * off, S.z[0] + long * f], h0 = placed([0, ...F.q.head], 1), J = local(0.8, -0.3), grow = 1 + (b.ears - 1), E = F.ear as unknown as V3[], tip = E[0].map((v, i) => lerp(v, E[1][i], grow)) as V3;
  const q = shaped({ ...F.q, jaw: h0(0, J[0], J[1]).slice(1) as [number, number], eye: h0(...(F.eye as unknown as V3)), ear: [h0(...E[0]), h0(...tip)] }, { legs: b.legs, trunk: b.long, neck: b.neck, head: hs, wide: 0.6 + 0.4 * b.bulk, tail: b.tail });
  const h = placed([0, ...q.head], hs);
  return { form, q, hs, h, eye: q.eye!, long, at: (f, off = 0, x = 0) => { const [y, z] = local(f, off); return h(x, y, z); }, thick: (f) => four(S.r, f) * hs };
});
const plated = (f: Form): boolean => f === 'armadillo' || f === 'glyptodont';
/** What is only there in some clips is kept inside it, this many times as small. */
const TINY = 40;

interface Build { cell: number; bands: (w: number) => Band[]; neck: V3[]; fore: (w: number, u: number) => Ring[]; hind: (w: number, u: number) => Ring[]; paw: V3; tail: number[] }
const BUILDS: Record<Form, Build> = {
  anteater: {
    cell: 0.0128, neck: [[0.082, 0.082, 0.092], [0.062, 0.06, 0.064]], paw: [0.031, 0.026, 0.034], tail: [0.052, 0.038, 0.031, 0.026, 0.02],
    bands: (w) => [['Hips', -0.085, 0.035, 0.06, 0.06 * w], ['Hips', -0.02, 0.088, 0.125 * w, 0.112 * w], ['Loin', 0, 0.094, 0.125 * w, 0.112 * w], ['Body', 0, 0.098, 0.122 * w, 0.112 * w], ['Chest', 0, 0.102, 0.125 * w, 0.114 * w], ['Chest', 0.07, 0.085, 0.1 * w, 0.09 * w]],
    fore: (w, u) => [['UpperArm', 'Forearm', 0, [0.053 * w, 0.075]], ['UpperArm', 'Forearm', 0.6, [0.047 * u, 0.056]], ['Forearm', 'Hand', 0, [0.045 * u, 0.053]], ['Forearm', 'Hand', 0.55, [0.042 * u, 0.045]], ['Hand', 'Paw', 0, [0.036 * u, 0.036]], ['Hand', 'Paw', 1, [0.03, 0.026], 0, 0, 0.002]],
    hind: (w, u) => [['Thigh', 'Shin', 0, [0.056 * w, 0.088], -0.012, 0.01], ['Thigh', 'Shin', 0.6, [0.05 * w, 0.063]], ['Shin', 'Foot', 0, [0.04 * u, 0.045]], ['Shin', 'Foot', 0.6, [0.033 * u, 0.036]], ['Foot', 'Toe', 0, [0.031 * u, 0.031]], ['Foot', 'Toe', 1, [0.031, 0.02], 0, 0, 0.004]],
  },
  armadillo: {
    cell: 0.0118, neck: [[0.075, 0.062, 0.072], [0.056, 0.047, 0.054]], paw: [0.025, 0.017, 0.027], tail: [0.046, 0.034, 0.026, 0.019, 0.013],
    bands: (w) => [['Hips', -0.1, 0.045, 0.06, 0.075 * w], ['Hips', -0.065, 0.095, 0.1, 0.12 * w], ['Hips', -0.01, 0.124, 0.118, 0.138 * w], ['Loin', 0, 0.13, 0.125, 0.14 * w], ['Body', 0, 0.13, 0.122, 0.138 * w], ['Chest', 0, 0.127, 0.108, 0.127 * w], ['Chest', 0.066, 0.098, 0.082, 0.1 * w]],
    fore: (w, u) => [['UpperArm', 'Forearm', 0, [0.038 * w, 0.048]], ['Forearm', 'Hand', 0, [0.033 * u, 0.036]], ['Forearm', 'Hand', 0.7, [0.027 * u, 0.028]], ['Hand', 'Paw', 1, [0.025, 0.017], 0, 0.002, 0.004]],
    hind: (w, u) => [['Thigh', 'Shin', 0, [0.045 * w, 0.06], -0.012, 0.004], ['Thigh', 'Shin', 0.7, [0.041 * w, 0.049]], ['Shin', 'Foot', 0, [0.035 * u, 0.039]], ['Shin', 'Foot', 0.65, [0.028 * u, 0.03]], ['Foot', 'Toe', 0, [0.026, 0.026]], ['Foot', 'Toe', 1, [0.026, 0.017], 0, 0.002, 0.004]],
  },
  glyptodont: {
    cell: 0.0136, neck: [[0.105, 0.085, 0.09], [0.085, 0.07, 0.076]], paw: [0.044, 0.026, 0.044], tail: [0.07, 0.056, 0.05, 0.05, 0.062],
    bands: (w) => [['Hips', -0.15, 0.0, 0.05, 0.08 * w], ['Hips', -0.105, 0.1, 0.11, 0.15 * w], ['Hips', -0.02, 0.205, 0.145, 0.198 * w], ['Loin', 0.02, 0.215, 0.18, 0.212 * w], ['Body', 0, 0.218, 0.18, 0.212 * w], ['Chest', 0, 0.195, 0.145, 0.19 * w], ['Chest', 0.08, 0.13, 0.1, 0.145 * w], ['Chest', 0.11, 0.06, 0.06, 0.09 * w]],
    fore: (w, u) => [['UpperArm', 'Forearm', 0, [0.062 * w, 0.07]], ['Forearm', 'Hand', 0, [0.056 * u, 0.06]], ['Forearm', 'Hand', 0.7, [0.05 * u, 0.052]], ['Hand', 'Paw', 1, [0.046, 0.027], 0, 0.002, 0.002]],
    hind: (w, u) => [['Thigh', 'Shin', 0, [0.07 * w, 0.082], -0.012, 0], ['Thigh', 'Shin', 0.7, [0.066 * w, 0.074]], ['Shin', 'Foot', 0, [0.06 * u, 0.064]], ['Shin', 'Foot', 0.7, [0.054 * u, 0.056]], ['Foot', 'Toe', 1, [0.048, 0.027], 0, 0.002, 0.002]],
  },
  pangolin: {
    cell: 0.0122, neck: [[0.075, 0.072, 0.074], [0.057, 0.055, 0.056]], paw: [0.026, 0.019, 0.029], tail: [0.082, 0.068, 0.054, 0.04, 0.022],
    bands: (w) => [['Hips', -0.1, 0.062, 0.07, 0.085 * w], ['Hips', -0.03, 0.098, 0.105, 0.114 * w], ['Loin', 0, 0.1, 0.118, 0.118 * w], ['Body', 0, 0.1, 0.118, 0.117 * w], ['Chest', 0, 0.094, 0.105, 0.106 * w], ['Chest', 0.065, 0.074, 0.08, 0.083 * w]],
    fore: (w, u) => [['UpperArm', 'Forearm', 0, [0.043 * w, 0.056]], ['Forearm', 'Hand', 0, [0.038 * u, 0.042]], ['Forearm', 'Hand', 0.65, [0.033 * u, 0.035]], ['Hand', 'Paw', 1, [0.027, 0.019], 0, 0.002, 0.004]],
    hind: (w, u) => [['Thigh', 'Shin', 0, [0.05 * w, 0.068], -0.012, 0.004], ['Thigh', 'Shin', 0.7, [0.046 * w, 0.056]], ['Shin', 'Foot', 0, [0.04 * u, 0.044]], ['Shin', 'Foot', 0.65, [0.034 * u, 0.036]], ['Foot', 'Toe', 0, [0.031, 0.031]], ['Foot', 'Toe', 1, [0.03, 0.019], 0, 0.002, 0.004]],
  },
  aardvark: {
    cell: 0.0126, neck: [[0.082, 0.084, 0.09], [0.063, 0.062, 0.066]], paw: [0.03, 0.021, 0.033], tail: [0.085, 0.064, 0.047, 0.032, 0.018],
    bands: (w) => [['Hips', -0.09, 0.05, 0.08, 0.085 * w], ['Hips', -0.02, 0.09, 0.13 * w, 0.122 * w], ['Loin', 0, 0.092, 0.148 * w, 0.13 * w], ['Body', 0, 0.09, 0.145 * w, 0.128 * w], ['Chest', 0, 0.092, 0.122 * w, 0.112 * w], ['Chest', 0.068, 0.078, 0.095 * w, 0.088 * w]],
    fore: (w, u) => [['UpperArm', 'Forearm', 0, [0.046 * w, 0.064]], ['UpperArm', 'Forearm', 0.65, [0.041 * u, 0.047]], ['Forearm', 'Hand', 0, [0.039 * u, 0.043]], ['Forearm', 'Hand', 0.6, [0.034 * u, 0.036]], ['Hand', 'Paw', 0.4, [0.03, 0.028]], ['Hand', 'Paw', 1, [0.031, 0.021], 0, 0.002, 0.003]],
    hind: (w, u) => [['Thigh', 'Shin', 0, [0.057 * w, 0.09], -0.012, 0.006], ['Thigh', 'Shin', 0.6, [0.051 * w, 0.064]], ['Shin', 'Foot', 0, [0.041 * u, 0.047]], ['Shin', 'Foot', 0.55, [0.032 * u, 0.034]], ['Foot', 'Toe', 0, [0.029, 0.03]], ['Foot', 'Toe', 1, [0.031, 0.021], 0, 0.002, 0.003]],
  },
};

/** The tail from its root to the tip: the joints, and the end of the last bone. */
const tailOf = (k: Kit): Vector3[] => { const js = k.skel.roles.tail.map((b) => v3(k.j(b))), a = js[js.length - 1], b = js[js.length - 2]; return [...js, a.clone().add(a.clone().sub(b))]; };
// ---- the roof ---------------------------------------------------------------------------------------------------------------------------------------
/** Where the shell ends at the side: this far up, from here to there; and the borders between its bands. */
interface Shell { low: (z: number) => number; from: number; to: number; cuts: number[]; at: (z: number, a: number, off?: number) => V3 }
const shellOf = (q: QuadJoints, form: Form, w: number, kind: string): Shell => {
  const dome = form === 'glyptodont', from = q.chest[1] + (dome ? 0.112 : 0.062), to = q.hips[1] - (dome ? 0.152 : 0.1), base = q.body[0] + (dome ? -0.075 : -0.042), n = dome ? 0 : { nine: 8, six: 6, three: 3 }[kind] ?? 8, z0 = q.chest[1] - 0.005, z1 = q.hips[1] + 0.035;
  // (the same widths the trunk is made of, or a groove would miss the shell)
  const rows = BUILDS[form].bands(w).map(([j, dz, up, low, wide]) => { const [y, z] = ({ Hips: q.hips, Loin: q.loin, Body: q.body, Chest: q.chest } as Record<string, [number, number]>)[j], a = y + up, b = Math.max(0.03, y - low); return [z + dz, (a + b) / 2, (a - b) / 2, wide]; });
  const row = (z: number) => { let i = 0; while (i < rows.length - 2 && rows[i + 1][0] < z) i++; const f = clamp((z - rows[i][0]) / (rows[i + 1][0] - rows[i][0]), 0, 1); return rows[i].map((v, j) => lerp(v, rows[i + 1][j], f)); };
  const low = (z: number) => base + (dome ? 0.05 : 0.06) * (Math.pow(clamp((z - from + 0.07) / 0.08, 0, 1), 2) + (dome ? 0.9 : 0.55) * Math.pow(clamp((to + 0.07 - z) / 0.08, 0, 1), 2));
  return { low, from, to, cuts: n ? Array.from({ length: n + 1 }, (_, i) => lerp(z0, z1, i / n)) : [], at: (z, a, off = 0) => { const [, cy, ry, rx] = row(z); return [Math.sin(a) * (rx + off), cy + Math.cos(a) * (ry + off), z]; } };
};
const shellFor = once((t: Traits): Shell => { const m = lookOf(t); return shellOf(m.q, m.form, t.body.bulk ?? 1, String(t.options.bands ?? 'nine')); });
/** The angle from the top at which the side of the shell is as low as its rim. */
const rimAt = (s: Shell, z: number): number => { let a = 0.6; while (a < 2.4 && s.at(z, a)[1] > s.low(z)) a += 0.03; return a; };

function flesh(k: Kit): void {
  const f = k.flesh, m = lookOf(k.traits), w = k.b('bulk'), u = 0.7 + 0.3 * w, { form, hs, h, at, thick } = m, B = BUILDS[form], F = FORMS[form], S = (...r: number[]) => r.map((v) => v * hs) as V3, n = [1, 2].map((i) => k.j('Neck' + i)), roof = plated(form);
  f.cell = B.cell;
  trunk(k, B.bands(w), { join: 0.04, low: 0.05 });
  const [sr, sh] = F.skull;
  f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Head'], k: roof ? 0.018 : 0.045, keys: [{ p: [0, n[0][1] - 0.006, n[0][2] - 0.02], r: [B.neck[0][0] * (0.4 + 0.6 * w), B.neck[0][1], B.neck[0][2]] }, { p: n[1], r: [B.neck[1][0] * u, B.neck[1][1], B.neck[1][2]] }, { p: h(0, 0, -0.004), r: S(sr * 0.95, sh * 0.96, sh * 0.98) }] });
  f.tube({ part: 'head', bones: ['Head'], k: 0.03 * hs, cap: 0.85, keys: [{ p: h(0, 0.002, -0.014), r: S(sr * 0.96, sh, sh) }, { p: h(0, 0.002, 0.022), r: S(sr, sh, sh * 0.96) }, { p: at(0.02), r: [thick(0) * 1.04, thick(0)] }] });
  const snub = form === 'aardvark' ? 1.12 : 1;
  f.tube({ part: 'snout', bones: ['Head'], k: 0.02 * hs, cap: form === 'aardvark' ? 0.45 : 0.85, keys: [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ p: at(v), r: [thick(v) * 1.06 * (v === 1 ? snub : 1), thick(v) * (v === 1 ? snub : 1)] })) });
  f.both(() => {
    f.ball({ part: 'cheek', bone: 'Head', at: h(sr * 0.62, -sh * 0.36, 0.022), r: S(sr * 0.46, sh * 0.5, 0.036), k: 0.02 * hs });
    f.ball({ part: 'head', bone: 'Head', at: [m.eye[0] * 0.9, m.eye[1] + 0.011 * hs, m.eye[2] - 0.002], r: S(0.0135, 0.0085, 0.018), k: 0.01 * hs });
  });
  if (form === 'armadillo') f.ball({ part: 'shield', bone: 'Head', at: h(0, 0.034, 0.02), r: S(0.036, 0.0145, 0.058), turn: [14, 0, 0], k: 0.005 });
  if (form === 'glyptodont') { f.ball({ part: 'shield', bone: 'Head', at: h(0, 0.052, 0.024), r: S(0.062, 0.022, 0.066), turn: [8, 0, 0], k: 0.006 }); f.both(() => f.ball({ part: 'jaw', bone: 'Head', at: h(0.044, -0.034, 0.05), r: S(0.025, 0.044, 0.036), k: 0.02 * hs })); }
  const er = eyeR(m);
  f.both(() => f.dig({ cut: 'socket', at: m.eye, r: er * 0.96, k: 0.004 }));
  f.mouth(gobOf(m));

  if (roof) {
    const s = shellFor(k.traits), rim = form === 'glyptodont' ? 0.017 : 0.0105, zs = Array.from({ length: 9 }, (_, i) => lerp(s.to, s.from, i / 8)), over = (z: number, dz: number) => { const a = rimAt(s, z); return [-1, -0.72, -0.4, 0, 0.4, 0.72, 1].map((v) => { const p = s.at(z, v * a, rim * 0.5); return [p[0], p[1], p[2] + dz * (1 - v * v)] as V3; }); };
    f.both(() => f.tube({ part: 'shell', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.008, cap: 0.8, keys: zs.map((z) => { const p = s.at(z, rimAt(s, z), rim * 0.55); return { p, r: rim }; }) }));
    f.tube({ part: 'shell', bones: ['Chest'], k: 0.008, keys: over(s.from, 0.012).map((p) => ({ p, r: rim * 0.95 })) });
    f.tube({ part: 'shell', bones: ['Hips'], k: 0.008, keys: over(s.to, -0.012).map((p) => ({ p, r: rim * 0.95 })) });
    for (const z of s.cuts) { const a = rimAt(s, z) * 0.93; f.crease(Array.from({ length: 11 }, (_, i) => s.at(z, lerp(-a, a, i / 10), 0.001)), 0.0085, 0.0085); }
  }
  f.both(() => {
    leg(k, 'fore', 'foreleg', FORE, B.fore(w, u), { join: roof ? 0.014 : 0.042, k: 0.014, more: () => paw(k, 'LeftPaw', form, true) });
    leg(k, 'hind', 'hindleg', HIND, B.hind(w, u), { join: roof ? 0.014 : 0.045, k: 0.014, more: () => paw(k, 'LeftToe', form, false) });
  });
  if (form === 'anteater' || form === 'aardvark') f.both(() => { const p = k.j('LeftBlade'), q = k.j('LeftUpperArm'); f.ball({ part: 'trunk', bone: 'LeftBlade', at: [lerp(p[0], q[0], 0.5) * 0.9, lerp(p[1], q[1], 0.5), lerp(p[2], q[2], 0.5)], r: [0.044 * w, 0.078, 0.06], k: 0.05 }); });
  // the tail: a flagpole, a rat's, a third leg
  const T = k.skel.roles.tail, js = tailOf(k).map((p) => p.toArray() as V3), fat = B.tail.map((r) => r * (0.55 + 0.45 * k.b('tail')) * (form === 'pangolin' || form === 'aardvark' ? 0.6 + 0.4 * w : 1)), last = js[js.length - 1], d = v3(last).sub(v3(js[js.length - 2])), root = roof ? 0.02 : 0.05, flat = form === 'pangolin' ? 1.2 : 1;
  f.tube({ part: 'tail', bones: ['Hips', ...T], k: root, cap: 0.9, keys: [{ p: [0, js[0][1] + 0.012, js[0][2] + 0.07], r: [fat[0] * 1.12 * flat, fat[0] * 1.08] }, ...js.map((p, i) => ({ p, r: [fat[i] * flat, fat[i]] as [number, number] })), { p: v3(last).addScaledVector(d, form === 'glyptodont' ? 0.5 : 0.35).toArray() as V3, r: form === 'glyptodont' ? 0.066 * (0.5 + 0.5 * k.b('tail')) : fat[4] * 0.55 }] });
  if (roof) {
    const way = curve(js.map(v3)), N = form === 'glyptodont' ? 5 : 11;
    for (let i = 0; i < N; i++) { const v = (i + 0.6) / (N + (form === 'glyptodont' ? 1.4 : 0.6)), p = way(v), r = four([fat[0], fat[1], (fat[2] + fat[3]) / 2, fat[4]], v) * 1.01, t = way(Math.min(1, v + 0.02)).sub(way(Math.max(0, v - 0.02))).normalize(), y = new Vector3(0, 1, 0).addScaledVector(t, -t.y).normalize(); f.crease(Array.from({ length: 13 }, (_, j) => { const a = (j / 12) * TAU; return p.clone().addScaledVector(y, Math.cos(a) * r).add(new Vector3(Math.sin(a) * r, 0, 0)).toArray() as V3; }), 0.007, 0.006, 'tail'); }
  }
  if (form === 'aardvark') for (const v of [0.16, 0.3, 0.44]) f.crease([-1, -0.5, 0, 0.5, 1].map((x) => { const p = at(v), r = thick(v); return [Math.sin(x * 1.5) * r, p[1] + Math.cos(x * 1.5) * r, p[2] - 0.004 * Math.abs(x)] as V3; }), 0.005, 0.0035);
  f.finer('y', 0, 0.045, 1.25);
  f.finer('z', at(0.0)[2], at(1)[2] + 0.03, form === 'glyptodont' ? 1.5 : 2.1);
  f.finer('z', h(0, 0, -0.03)[2], at(0)[2], 1.5);
}
const eyeR = (m: Look): number => ({ anteater: 0.0098, armadillo: 0.0098, glyptodont: 0.0115, pangolin: 0.0102, aardvark: 0.0108 })[m.form] * m.hs;
function paw(k: Kit, bone: string, form: Form, fore: boolean): void {
  const f = k.flesh, [x, y, z] = k.j(bone), [a, b, c] = BUILDS[form].paw;
  // (the anteater walks on its fist, the rest on their soles)
  if (form === 'anteater' && fore) return f.ball({ part: 'foot', bone, at: [x, y - 0.006, z + 0.004], r: [a, b, c], k: 0.012 });
  f.ball({ part: 'foot', bone, at: [x, b, z + 0.004], r: [a, b, c], k: 0.012 });
  for (const i of [-1, 0, 1]) f.ball({ part: 'foot', bone, at: [x + i * a * 0.62, b * 0.86, z + c * 0.72 - 0.005 * i * i], r: [a * 0.4, b * 0.8, c * 0.42], k: 0.006 });
}

// ---- five coats -------------------------------------------------------------------------------------------------------------------------------------
/** The black sash from the throat over the shoulder to the back, seen from the side: how far a place is from it, over how wide it is there. */
function sash(p: Spot, q: QuadJoints): number {
  const l: [number, number, number][] = [[q.neck[0][1] + 0.05, q.neck[0][0] - 0.1, 0.085], [q.chest[1] + 0.045, q.chest[0] - 0.03, 0.062], [q.body[1] - 0.02, q.body[0] + 0.062, 0.024], [q.loin[1] + 0.03, q.loin[0] + 0.1, 0.004]];
  let m = 9;
  for (let i = 0; i < 3; i++) { const [az, ay, aw] = l[i], [bz, by, bw] = l[i + 1], dz = bz - az, dy = by - ay, f = clamp(((p.z - az) * dz + (p.y - ay) * dy) / (dz * dz + dy * dy), 0, 1); m = Math.min(m, Math.hypot(p.z - az - f * dz, p.y - ay - f * dy) - lerp(aw, bw, f)); }
  return m;
}
/** A mouth no longer than it needs to be for a tongue. */
const gobOf = (m: ReturnType<typeof lookOf>): Mouth => ({ corner: m.at(m.form === 'glyptodont' ? 0.35 : 0.8, -0.32), tip: m.at(1.04, m.form === 'aardvark' ? -0.62 : -0.42), open: 9, gap: 0.003 * m.hs });
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const m = lookOf(t), { form, hs, q } = m, pat = t.pattern, seed = t.seed, H = m.h(0, 0, 0), hz = (p.z - H[2]) / hs, hy = (p.y - H[1]) / hs, limb = p.part === 'foreleg' || p.part === 'hindleg' || p.part === 'foot', face = p.part === 'head' || p.part === 'cheek' || p.part === 'snout' || p.part === 'jaw' || p.part === 'shield', lock = p.on === 'lock', thin = noise(p.x, p.y, p.z, 0.04, 21), front = p.z > q.body[1], tip = m.at(1)[2], snoutF = clamp((p.z - m.at(0)[2]) / (tip - m.at(0)[2]), 0, 1), eye = hyp(Math.abs(p.x) - m.eye[0], p.y - m.eye[1], p.z - m.eye[2]) / hs;
  p.set(c.coat);
  lips(p, gobOf(m), 0.88);
  if (p.cut === 'mouth') {
    // (a dark rim to the lips: shut, it is one line)
    if (p.on || Math.abs(p.x) < 0.8 * m.thick(snoutF) || snoutF > 0.97) return;
    p.cut = null;
    return void p.set(c.seam).tone(0.7);
  }
  const pen = (len: number, gap: number, dark: number, light: number, k = 1) => { if (!p.on || lock) p.mix(c.dark, dark * strokes(p, len, gap, 0.42, 1) * k).mix(c.light, light * strokes(p, len * 0.9, gap * 1.05, 0.34, 6) * k); };
  if (form === 'anteater') {
    p.mix(c.dark, 0.3 * edge(cloud(p.x, p.y, p.z, 0.13, seed + 2), 0.54, 0.12)).mix(c.light, 0.25 * edge(cloud(p.x, p.y, p.z, 0.1, seed + 9), 0.6, 0.12));
    if (pat === 'striped') {
      if (p.part === 'tail') p.mix(c.dark, 0.55);
      if (p.part === 'hindleg' || (p.part === 'foot' && !front)) p.mix(c.dark, 0.85 * edge(q.hips[0] - p.y + 0.03 * thin, 0.0, 0.1));
      if (p.part === 'trunk') p.mix(c.dark, 0.85 * (1 - edge(p.round + 14 * thin + (p.z < q.body[1] ? 16 : 0), -32, 20)));
      if (p.part === 'foreleg' || (p.part === 'foot' && front)) p.mix(c.light, 0.9 * (1 - edge(p.y - 0.02 * thin, q.fore.shoulder[0] - 0.02, 0.06))).mix(c.dark, 0.95 * edge(1 - Math.abs(p.y - q.fore.wrist[0] - 0.006 - 0.008 * thin) / 0.022, 0.1, 0.3)).mix(c.dark, 0.8 * (1 - edge(p.y, 0.03, 0.012)));
      if (p.part === 'trunk' || p.part === 'neck' || p.part === 'foreleg') { const d = sash(p, q) + 0.016 * (thin - 0.5); p.mix(c.light, 0.95 * (1 - edge(d, 0.021, 0.008)) * (p.part === 'foreleg' ? edge(p.y, q.fore.shoulder[0] - 0.07, 0.03) : 1)).mix(c.dark, 0.97 * (1 - edge(d, 0.002, 0.008)) * (p.part === 'foreleg' ? edge(p.y, q.fore.shoulder[0] - 0.05, 0.03) : 1)); }
      if (face) p.mix(c.light, 0.3 * edge(hy, 0.012, 0.03) * (1 - snoutF)).mix(c.dark, 0.5 * edge(snoutF, 0.55, 0.6) + 0.3 * (1 - edge(eye, 0.018, 0.012)));
    } else if (pat === 'vest') {
      // a black waistcoat, buttoned at the back
      const back = q.fore.shoulder[1] + 0.012 + 0.06 * clamp((p.y - q.body[0]) * 6, -0.6, 1) - 0.02 * thin;
      const vest = p.part === 'trunk' || (p.part === 'hindleg' && p.y > q.hind.knee[0]) ? (1 - edge(p.z, back, 0.02)) * edge(p.z, q.hips[1] - 0.05 + 0.05 * thin + 0.1 * clamp((q.hips[0] - p.y) * 5, 0, 1), 0.03) : 0;
      const straps = p.part === 'trunk' || p.part === 'neck' ? 1 - edge(Math.abs(p.z - q.chest[1] - 0.05 - 0.25 * (p.y - q.chest[0])) + 0.01 * (thin - 0.5), 0.021, 0.008) : 0;
      p.mix(c.dark, 0.95 * Math.max(vest, straps));
      if (p.part === 'tail') p.mix(c.nose, 0.7 * spots(p, 0.04, 0.3, 3, 0.1) * edge(p.s, 0.35, 0.3));
      if (face) p.mix(c.dark, 0.8 * (1 - edge(eye, 0.0165, 0.01))).mix(c.nose, 0.5 * edge(snoutF, 0.75, 0.4));
    } else {
      p.mix(c.light, 0.6 * p.under(-10, 50) * (limb ? 0 : 1)).mix(c.dark, 0.6 * (p.part === 'trunk' || p.part === 'neck' ? 1 - edge(Math.abs(p.x) + 0.01 * (thin - 0.5), 0.012, 0.01) : 0) * (p.round > 0 ? 1 : 0));
      if (face) p.mix(c.nose, 0.55 * edge(snoutF, 0.6, 0.5));
      if (limb) p.mix(c.dark, 0.35 * (1 - edge(p.y, 0.08, 0.05)));
    }
    if (lock && p.part === 'tail') p.mix(c.dark, 0.35 * hash(Math.round(p.z * 300))).mix(c.light, 0.25 * hash(Math.round(p.z * 171 + p.y * 90)));
    pen(face ? 0.018 : 0.06, face ? 0.0065 : 0.0125, 0.5, 0.42);
  } else if (plated(form)) {
    const s = shellFor(t), dome = form === 'glyptodont', roof = p.part === 'shell' || (p.part === 'trunk' && p.y > s.low(p.z) - 0.002 && p.z < s.from + (dome ? 0.03 : 0.004)), bone = roof || p.part === 'shield' || p.part === 'tail';
    if (bone) {
      p.set(c.shell).mix(c.seam, 0.3 * edge(cloud(p.x, p.y, p.z, 0.12, seed + 3), 0.52, 0.16)).mix(c.light, 0.3 * edge(cloud(p.x, p.y, p.z, 0.09, seed + 8), 0.58, 0.12));
      const n = s.cuts.length - 1, first = s.cuts[0], last = s.cuts[n], banded = roof && n > 0 && p.part === 'trunk' && p.z < first && p.z > last;
      if (banded) {
        // rows of wedges, each with its point under the band before
        const g = ((first - p.z) / (first - last)) * n, f = g - Math.floor(g), arc = (Math.atan2(Math.abs(p.x), p.y - q.body[0] + 0.02) * 0.135) / 0.0205 + (Math.floor(g) % 2) * 0.5, v = Math.abs(arc - Math.floor(arc) - 0.5) * 2;
        if (pat === 'banded') p.mix(c.light, Math.floor(g) % 2 ? 0.75 : 0);
        p.mix(c.seam, 0.75 * (1 - edge(Math.abs(v - (0.12 + 0.8 * f)), 0.13, 0.08))).mix(c.seam, 0.85 * (1 - edge(Math.min(f, 1 - f), 0.09, 0.06))).mix(c.light, 0.45 * edge(f, 0.72, 0.1) * (1 - edge(f, 0.88, 0.04)));
      } else if (p.part !== 'shell') {
        const size = dome && roof ? 0.062 : p.part === 'tail' ? 0.026 : p.part === 'shield' ? 0.02 : 0.027, e = cells(p.x, p.y, p.z, size, seed + 5, 0.42), line = e.d2 - e.d, own = e.id, far = e.d;
        p.mix(own > 0.5 ? c.light : c.seam, 0.22 * Math.abs(own - 0.5) * 2);
        if (dome && roof) p.mix(c.seam, 0.4 * (1 - edge(Math.abs(far - 0.27), 0.03, 0.03))).mix(c.light, 0.35 * (1 - edge(far, 0.18, 0.1)));
        p.mix(c.seam, 0.85 * (1 - edge(line, dome && roof ? 0.09 : 0.13, 0.08)));
      } else p.mix(c.seam, 0.7 * edge(Math.sin((p.z + Math.abs(p.x) * 0.7) * (dome ? 150 : 260)), 0.72, 0.3)).mix(c.light, 0.3);
      if (p.part === 'tail' && dome) p.mix(c.light, 0.3 * edge(p.s, 0.8, 0.1));
    } else {
      p.set(c.skin).mix(c.seam, 0.4 * edge(cloud(p.x, p.y, p.z, 0.07, seed + 4), 0.55, 0.1)).mix(c.light, 0.35 * p.under(-30, 30));
      if (limb || face) { const e = cells(p.x, p.y, p.z, 0.0165, 9, 0.8); p.mix(c.seam, (face ? 0.3 : 0.42) * (1 - edge(e.d2 - e.d, 0.16, 0.12)) * (face ? 1 - snoutF : 1)); }
      if (face) p.mix(dome ? c.seam : c.pink, 0.35 * edge(snoutF, 0.55, 0.5)).mix(c.seam, 0.5 * (1 - edge(eye, 0.0165, 0.01)));
      // (bristles between the scales)
      pen(0.026, 0.012, 0.35, 0.3, limb || p.part === 'trunk' ? 0.9 : 0.3);
    }
  } else if (form === 'pangolin') {
    if (lock) p.set(c.shell).mix(c.seam, 0.42 * hash(Math.round(p.x * 700) + Math.round(p.z * 500) * 3.1 + Math.round(p.y * 600) * 7.7)).mix(c.light, 0.3 * edge(cloud(p.x, p.y, p.z, 0.14, seed + 3), 0.55, 0.15)).mix(c.light, pat === 'banded' ? 0.7 * edge(Math.sin(p.z * 62), 0.2, 0.3) : 0);
    else {
      p.set(c.skin).mix(c.seam, 0.75 * (p.part === 'trunk' || p.part === 'neck' || p.part === 'tail' ? edge(p.round, p.part === 'tail' ? 0 : -18, 16) : 0)).mix(c.seam, limb ? 0.35 : 0);
      if (face) p.mix(c.seam, 0.65 * edge(hy - 0.4 * Math.max(0, 0.04 - hz), 0.02, 0.012) * (1 - edge(snoutF, 0.5, 0.3))).mix(c.pink, 0.3 * edge(snoutF, 0.7, 0.4)).mix(c.seam, 0.5 * (1 - edge(eye, 0.016, 0.01)));
      pen(0.02, 0.01, 0.3, 0.3, 0.8);
    }
  } else {
    p.mix(c.skin, 0.75 * (face ? edge(snoutF, 0.02, 0.5) : p.under(-15, 40) * (limb ? 0 : 1))).mix(c.dark, limb ? 0.7 * (1 - edge(p.y + 0.03 * thin, q.hind.knee[0] - 0.01, 0.12)) : 0).mix(c.dark, 0.3 * edge(cloud(p.x, p.y, p.z, 0.14, seed + 2), 0.55, 0.14)).mix(c.light, p.part === 'tail' ? 0.35 * edge(p.s, 0.3, 0.5) : 0);
    if (face) p.mix(c.pink, 0.6 * edge(snoutF, 0.86, 0.16)).mix(c.dark, 0.35 * (1 - edge(eye, 0.018, 0.012)));
    pen(face ? 0.02 : 0.045, face ? 0.009 : 0.015, 0.45, 0.35, face ? 0.6 : 0.85);
  }
  if (p.on === 'ear') p.mix(form === 'aardvark' ? c.skin : c.dark, form === 'aardvark' ? 0.5 : 0.35);
  if (p.on === 'earIn') p.set(c.earIn).mix(c.dark, 0.25 * edge(cloud(p.x, p.y, p.z, 0.03, 4), 0.5, 0.2));
}

// ---- what is not skin -------------------------------------------------------------------------------------------------------------------------------
/** A line through the whole animal, from the brow to the end of its tail. */
const spineOf = (k: Kit, m: Look, brow = 0.03): ((v: number) => Vector3) => curve([...[m.h(0, 0.004, brow), ...['Neck2', 'Neck1', 'Chest', 'Body', 'Loin', 'Hips'].map((b) => k.j(b))].map(v3), ...tailOf(k)]);
/** Scales in rows, each over the gap between two of the row behind it. */
function scales(k: Kit, m: Look): void {
  const g = 0.0335 / Math.sqrt(clamp(k.detail, 0.45, 1.15)), way = spineOf(k, m, 0.02), N = 120, line = Array.from({ length: N + 1 }, (_, i) => way(i / N)), T = k.skel.roles.tail, t0 = k.j(T[0])[2], end = line[N].z;
  const plate2 = (p: Vector3, n: Vector3, d: Vector3, s: number) => k.lock(p.clone().addScaledVector(n, -0.004), d.clone().addScaledVector(n, -d.dot(n)).normalize().multiplyScalar(0.93).addScaledVector(n, 0.3).normalize(), { len: g * 1.75 * s, wide: g * 0.66 * s, thick: 0.17, belly: 0.52, droop: 0.1, points: 4, flat: new Vector3().crossVectors(n, d), skin: k.skinAt(p) });
  let from = 0, row = 0;
  for (let i = 0; i < N; i++) {
    from += line[i + 1].distanceTo(line[i]);
    if (from < g * 0.62 && i) continue;
    from = 0;
    row++;
    const c = line[i], z = line[i].clone().sub(line[i + 1]).normalize(), y = new Vector3(0, 1, 0).addScaledVector(z, -z.y).normalize(), x = new Vector3().crossVectors(y, z), tail = c.z < t0 + 0.02, all = tail ? 180 : c.z > m.h(0, 0, -0.03)[2] ? 82 : 104, r0 = k.flesh.hit(c, y, 0.4, true)?.distanceTo(c) ?? 0.05, many = Math.max(5, Math.round((((all * 2) / 360) * TAU * r0 * 1.08) / (g * 1.02))), s = clamp(r0 / 0.085, 0.42, 1.05);
    const n0 = Math.max(tail ? 6 : 3, Math.round(many / s));
    for (let j = 0; j < n0; j++) {
      const a = (((j + (row % 2) * 0.5 + 0.02) / n0) * 2 - 1) * all * DEG, d = y.clone().multiplyScalar(Math.cos(a)).addScaledVector(x, Math.sin(a)), q = k.flesh.hit(c, d, 0.4, !tail && c.z < m.h(0, 0, -0.03)[2]);
      if (!q || (tail && Math.cos(a) < -0.86 && c.z > end + 0.05)) continue;
      if (hyp(Math.abs(q.x) - m.eye[0], q.y - m.eye[1], q.z - m.eye[2]) < 0.024 * m.hs) continue;
      plate2(q, k.flesh.normal(q.x, q.y, q.z, new Vector3()), z.clone().negate(), s);
    }
  }
  k.shag(({ part, s, n, x }) => ((part === 'foreleg' && s > 0.05 && s < 0.7) || (part === 'hindleg' && s < 0.66) ? (n.x * Math.sign(x) > 0.1 ? 1 : 0) : 0), { gap: g * 0.68, len: g * 1.35, wide: g * 0.5, thick: 0.18, belly: 0.52, rise: 0.2, droop: 0.05, seed: 3, vary: 0.2, points: 4, way: (p) => [Math.sign(p.x) * 0.2, -1, -0.35] });
}
/** The flag: hair as long as an arm, over it, under it and behind it. */
function flag(k: Kit): void {
  const T = k.skel.roles.tail, js = tailOf(k), much = k.b('brush'), d = js[js.length - 1].clone().sub(js[js.length - 2]), way = curve([js[0].clone().add(new Vector3(0, 0, 0.03)), ...js.slice(1), js[js.length - 1].clone().addScaledVector(d, 0.3)]), n = Math.round(200 * clamp(k.detail, 0.45, 1.2)), skin = k.chain(['Hips', ...T]);
  if (much < 0.06) return;
  for (let i = 0; i < n; i++) {
    const v = Math.pow((i + 0.5) / n, 0.92), p = way(v), t = way(Math.min(1, v + 0.03)).sub(way(Math.max(0, v - 0.03))).normalize(), up = new Vector3(0, 1, 0).addScaledVector(t, -t.y).normalize(), h = hash(i * 3.7), under = i % 5 < 3, side = (hash(i * 9.1) - 0.5) * 2, a = under ? Math.PI + side * 0.95 : side * 0.7, r = 0.03 * (1.25 - 0.6 * v), out = up.clone().multiplyScalar(Math.cos(a)).add(new Vector3(Math.sin(a), 0, 0));
    const len = (under ? 0.255 : 0.135) * (0.55 + 0.45 * much) * much ** 0.3 * (0.42 + 0.7 * Math.sin(Math.PI * Math.min(1, 0.16 + v * 0.8))) * (0.8 + 0.4 * h), dir = out.clone().multiplyScalar(under ? 1 : 0.62).addScaledVector(t, 0.75 + 0.6 * v).add(new Vector3(0, -0.12, 0)).normalize();
    k.lock(p.clone().addScaledVector(out, r * 0.6), dir, { len, wide: 0.0175 * (0.8 + 0.5 * h), thick: 0.28, droop: under ? 0.1 : 0.34, belly: 0.4, points: 5, flat: new Vector3().crossVectors(new Vector3(1, 0, 0), dir), skin: skin(p) });
  }
}
/** What it digs up: a termites' tower, on the ground before it whenever a clip says so (`tower`). */
function props(k: Kit): void {
  const o = v3(k.j('Mound')), s = k.on('Mound'), T = 1 / TINY, m = new Matrix4().setPosition(o).multiply(new Matrix4().makeScale(T, T, T));
  turned(k, 'earth', m, [[0.001, 0.4], [0.03, 0.385], [0.055, 0.33], [0.07, 0.26], [0.105, 0.2], [0.125, 0.13], [0.165, 0.07], [0.215, 0.02], [0.235, 0], [0.001, 0]], s, 22, (p, a) => { const h = p.y; p.x *= 1 + 0.14 * Math.sin(a * 3 + h * 14) + 0.06 * Math.sin(a * 7 + 2); p.z *= 1 + 0.14 * Math.cos(a * 2 + h * 11 + 1) + 0.05 * Math.sin(a * 9); });
  const P = inside(m);
  for (const [a, h, r] of [[-2.4, 0.22, 0.017], [-1.3, 0.12, 0.022], [0.6, 0.25, 0.013], [2.2, 0.15, 0.018], [-1.75, 0.3, 0.012]]) { const w = lerp(0.205, 0.045, h / 0.38); k.bead('nose', P(Math.cos(a) * w, h, Math.sin(a) * w), r * T, s, { rows: 5, cols: 9 }); }
  // (and the householders)
  for (let i = 0; i < 16; i++) { const a = i * 2.4, h = 0.03 + 0.3 * hash(i * 3.3), w = lerp(0.235, 0.055, Math.pow(h / 0.38, 0.7)) + 0.004; k.bead('nose', P(Math.cos(a) * w, h, Math.sin(a) * w), [0.004 * T, 0.004 * T, 0.0085 * T], s, { rows: 4, cols: 6, turn: [40 * hash(i), a / DEG, 0] }); }
}
/** A small one flat on its back, holding on; a fortieth of itself, and inside its mother, unless it is asked for. */
function pup(k: Kit, m: Look): void {
  const riding = k.opt('pup') === 'riding', T = riding ? 1 : 1 / TINY, o = v3(k.j('Pup')), s = k.on('Pup'), P = (x: number, y: number, z: number) => o.clone().add(new Vector3(x, y, z).multiplyScalar(T)), c = (ch: string, pts: V3[], r: number[], n = 14) => { const w = curve(pts.map((p) => P(...p))); sweep(k.sink(ch), Array.from({ length: n + 1 }, (_, i) => w(i / n)), (f) => four([r[0], r[1], r[2], r[3]], f) * T, s, { cols: k.n(12), caps: true }); };
  c('pup', [[0, 0.028, -0.17], [0, 0.042, -0.1], [0, 0.046, 0.0], [0, 0.05, 0.07]], [0.022, 0.052, 0.054, 0.034], 16);
  c('pup', [[0, 0.048, 0.05], [0, 0.066, 0.12], [0.004, 0.058, 0.19], [0.012, 0.04, 0.27]], [0.04, 0.033, 0.018, 0.0095], 16);
  c('pupDark', [[0.012, 0.04, 0.268], [0.0125, 0.039, 0.275], [0.0128, 0.0385, 0.28], [0.013, 0.038, 0.284]], [0.0098, 0.009, 0.007, 0.003], 4);
  for (const x of [1, -1]) {
    // the same sash as its mother's, so that from afar it is part of hers
    const S = (y: number, z: number, off = 0.0545) => { const a = y * 1.9; return P(x * Math.sin(a) * off, 0.045 + Math.cos(a) * off, z); };
    ribbon(k, 'pupLight', [S(0.95, 0.075, 0.049), S(0.7, 0.035), S(0.35, -0.02), S(0.12, -0.06)], (f) => 0.044 * T * (1 - 0.7 * f), 0.004 * T, new Vector3(x, 0.8, 0), s);
    ribbon(k, 'pupDark', [S(0.95, 0.075, 0.051), S(0.7, 0.035, 0.0565), S(0.35, -0.02, 0.0565), S(0.12, -0.06, 0.0565)], (f) => 0.03 * T * (1 - 0.75 * f), 0.005 * T, new Vector3(x, 0.8, 0), s);
    c('pupLight', [[0.034 * x, 0.04, 0.05], [0.066 * x, 0.024, 0.07], [0.088 * x, -0.008, 0.088], [0.096 * x, -0.032, 0.1]], [0.019, 0.016, 0.0135, 0.012], 8);
    c('pupDark', [[0.034 * x, 0.034, -0.12], [0.068 * x, 0.022, -0.1], [0.09 * x, -0.01, -0.1], [0.1 * x, -0.038, -0.09]], [0.024, 0.019, 0.014, 0.012], 8);
    for (const i of [-1, 0, 1]) k.spike('claw', [P(x * 0.095, -0.03, 0.103 + i * 0.007), P(x * 0.103, -0.042, 0.112 + i * 0.008), P(x * 0.102, -0.054, 0.112 + i * 0.008)], 0.004 * T, s, { steps: 3, cols: 5 });
    k.bead('pupDark', P(0.0255 * x + 0.002, 0.066, 0.142), 0.0062 * T, s, { rows: 6, cols: 8 });
    k.bead('pupLight', P(0.029 * x + 0.002, 0.069, 0.1455), 0.0018 * T, s, { rows: 4, cols: 6 });
    k.bead('pup', P(0.027 * x, 0.093, 0.1), [0.012 * T, 0.014 * T, 0.006 * T], s, { rows: 7, cols: 10, turn: [0, 25 * x, -20 * x] });
  }
  for (let i = 0; i < 26; i++) { const f = i / 25, h = hash(i * 5.3); k.lock(P((h - 0.5) * 0.02, 0.026 + 0.012 * (i % 2), -0.15 - 0.1 * f), new Vector3((h - 0.5) * 0.7, i % 2 ? 0.25 : -0.35, -1).normalize(), { len: (0.075 + 0.03 * h) * T, wide: 0.0125 * T, thick: 0.35, droop: 0.12, sink: 'pupDark', skin: s, points: 4 }); }
  void m;
}
function parts(k: Kit): void {
  const m = lookOf(k.traits), { form, h, hs, at, thick } = m, skull = k.on('Head'), jaw = k.on('Jaw'), fur = k.b('fur'), er = eyeR(m) * k.b('eyes'), F = FORMS[form];
  k.eye({ at: m.eye, r: er, dir: [1, 0.12, 0.62], iris: 0.95, pupil: 0.45, lid: form === 'aardvark' ? 20 : 14, slant: 6, rim: 0.12 });
  const e = m.q.ear!.map(v3), big = k.b('ears'), E = (f: number) => e[0].clone().lerp(e[1], f).toArray() as V3;
  k.ear({ line: form === 'aardvark' || form === 'armadillo' ? [E(-0.1), E(0.4), v3(E(0.72)).add(new Vector3(0.004, 0, 0.004)).toArray() as V3, E(1)] : [E(-0.2), E(0.45), E(1)], face: form === 'aardvark' ? [0.55, 0.1, 1] : [0.7, 0.05, 1], wide: (v) => F.wide * hs * (0.15 + 0.85 * big) * Math.pow(Math.sin(Math.PI * (form === 'aardvark' ? 0.22 + 0.74 * v : 0.24 + 0.68 * v)), form === 'aardvark' ? 0.8 : 0.5), cup: 0.65, thick: 0.006 * hs });
  // the end of the tube
  const nr = thick(1), mz = form === 'glyptodont' ? 0.8 : 0.92;
  k.anchor('nose', { bone: 'Head', at: at(1.04, 0.1), up: [0, 0.3, 1], ahead: [0, 0, 1], r: nr * (form === 'anteater' ? 1.25 : form === 'glyptodont' ? 0.6 : 0.95) });
  k.anchor('mouth', { bone: 'Jaw', at: at(mz, -0.42), r: thick(mz) });
  if (form === 'aardvark') {
    k.bead('nose', at(1.03, 0.12), [nr * 0.86, nr * 0.74, nr * 0.36], skull, { rows: 10, cols: 16, turn: [-8, 0, 0] });
    k.sides((s) => { k.bead('hole', at(1.075, 0.12, s * 0.0095), [nr * 0.24, nr * 0.32, nr * 0.2], skull, { rows: 6, cols: 9, turn: [0, 0, -14 * s] }); for (let i = 0; i < 7; i++) k.spike('whisker', [at(0.97, 0.1 - 0.12 * i, s * 0.018), v3(at(1.06, -0.1 - 0.16 * i, s * (0.026 + 0.004 * (i % 3)))).add(new Vector3(s * 0.008, 0, 0.004 * i))], 0.0009 * hs, skull, { steps: 3, cols: 3 }); });
  } else {
    k.bead('nose', at(1.02, 0.22), [nr * 0.78, nr * 0.58, nr * 0.5], skull, { rows: 9, cols: 14, turn: [-16, 0, 0] });
    k.sides((s) => k.bead('hole', at(1.045, 0.24, (s * nr * 0.42) / hs), [nr * 0.2, nr * 0.16, nr * 0.16], skull, { rows: 5, cols: 7 }));
  }
  // the tongue lies in the snout, a hand long, and is drawn out of it as long as a clip likes
  const t0 = v3(k.j('Tongue')), t1 = v3(k.j('Tongue2')), tl = (at(1)[2] - t0.z) * 0.9, mid = (t1.z - t0.z) / tl, tr = Math.min(0.0068 * hs, nr * 0.46), glyph = form === 'glyptodont';
  sweep(k.sink('tongue'), Array.from({ length: 13 }, (_, i) => t0.clone().add(new Vector3(0, 0, (tl * i) / 12))), (f) => tr * (glyph ? 1.8 : 1) * (1.1 - 0.5 * f), (_p, f) => { const j = k.on('Tongue2'), i = k.on('Tongue'); return f > mid ? j : i; }, { cols: 8, caps: true });
  // what it digs with
  const cw = k.b('claws'), [px, py, pz] = k.j('LeftPaw'), [tx, , tz] = k.j('LeftToe'), [a, b, c] = BUILDS[form].paw;
  if (form === 'anteater') {
    const two = k.opt('claws') === 'two', at2 = (s: number, side: string) => { const skin = k.on(side + 'Claw'); for (const [o, l, r] of two ? [[-0.004, 1.05, 0.0125], [0.017, 0.7, 0.0085]] : [[-0.018, 0.55, 0.0075], [-0.002, 1.15, 0.0125], [0.017, 0.78, 0.0095]]) k.spike('claw', [[(px + o) * s, py + 0.0, pz + 0.026], [(px + o * 1.05 - 0.003) * s, py - 0.014, pz + 0.026 + 0.017 * l * cw], [(px + o * 1.1 - 0.012 * l) * s, py - 0.027, pz + 0.008], [(px + o * 1.1 - 0.02 * l) * s, py - 0.0265, pz - 0.026 * l * cw]], r, skin, { tip: 0.14, cols: 8, steps: 9 }); };
    k.sides((s, side) => at2(s, side));
    k.claws('Toe', [-1, -0.5, 0, 0.5, 1].map((i) => [tx + i * a * 0.86, b * 0.72, tz + c + 0.002 - 0.007 * i * i] as V3), 0.017 * cw, 0.0052, { drop: 0.5 });
  } else {
    const L = { armadillo: 0.032, glyptodont: 0.026, pangolin: 0.042, aardvark: 0.034, anteater: 0 }[form], r = form === 'glyptodont' ? 0.0125 : form === 'aardvark' ? 0.0085 : 0.0078;
    k.claws('Paw', [-0.8, 0, 0.8].map((i) => [px + i * a * 0.78, b * 0.95, pz + c * 0.95 - 0.005 * i * i] as V3), L * cw, r, { drop: form === 'pangolin' ? 0.55 : 0.36 });
    k.claws('Toe', [-1, -0.36, 0.36, 1].map((i) => [tx + i * a * 0.78, b * 0.8, tz + c * 0.98 - 0.006 * i * i] as V3), L * 0.5 * (0.6 + 0.4 * cw), r * 0.8, { drop: 0.45 });
  }
  // hair, scales, studs
  if (form === 'anteater') {
    flag(k);
    if (fur > 0.05) {
      k.shag(({ part, round, y, z, s }) => (part === 'trunk' ? (round < 25 && y > 0.12 ? (z < k.j('Body')[2] + 0.02 ? 0.9 : 0) : 0) : part === 'hindleg' && s < 0.5 ? 0.8 : 0), { gap: 0.029, len: 0.075 * (0.4 + 0.6 * fur), wide: 0.0145, thick: 0.3, rise: 0.16, droop: 0.18, seed: 3, vary: 0.7, way: (p, n) => (n.y > -0.1 ? [p.x * 2, -0.75, -1] : [p.x * 2, -0.6, -1]) });
      // a mane down the middle of its back, up when it is cross and up when it is not
      const way = spineOf(k, m, -0.03), n = Math.round(44 * clamp(k.detail, 0.6, 1.1));
      for (let i = 0; i < n; i++) { const v = 0.05 + 0.52 * (i / n), c = way(v), q = k.flesh.hit(c, [((i % 3) - 1) * 0.16, 1, 0], 0.4, i > n * 0.2); if (q) k.lock(q, new Vector3(((i % 3) - 1) * 0.16, 0.62, -1).normalize(), { len: 0.062 * (0.35 + 0.65 * fur) * (0.55 + 0.75 * Math.sin(Math.PI * Math.min(1, (i / n) * 1.25))) * (0.8 + 0.4 * hash(i)), wide: 0.0125, thick: 0.3, droop: 0.22, flat: new Vector3(0.25, 1, 0), skin: k.skinAt(q) }); }
    }
  } else if (form === 'pangolin') scales(k, m);
  else if (form === 'glyptodont') {
    const s = shellFor(k.traits);
    k.sides((x) => { for (let i = 0; i < 15; i++) { const z = lerp(s.to + 0.03, s.from - 0.03, i / 14), g = rimAt(s, z), q = s.at(z, g, 0.02), o = v3(s.at(z, g, 0.055)).sub(v3(q)).normalize(); k.spike('stud', [[q[0] * x, q[1], q[2]], v3([q[0] * x, q[1], q[2]]).addScaledVector(new Vector3(o.x * x, o.y - 0.25, 0), 0.026)], 0.0135, k.trunkAt(v3([q[0] * x, q[1], q[2]])), { tip: 0.4, steps: 3, cols: 8 }); } });
    // the club: a ring of horn and one ahead of it
    const T = k.skel.roles.tail, js = tailOf(k), e = js[js.length - 1], d = e.clone().sub(js[js.length - 2]).normalize(), big2 = 0.5 + 0.5 * k.b('tail'), y = new Vector3(0, 1, 0).addScaledVector(d, -d.y).normalize(), sk = k.on(T[T.length - 1]);
    for (const [o, n, l] of [[0.02, 7, 0.042], [0.062, 6, 0.036]]) for (let i = 0; i < n; i++) { const g = ((i + o * 20) / n) * TAU, u = y.clone().multiplyScalar(Math.cos(g)).add(new Vector3(Math.sin(g), 0, 0)), p0 = e.clone().addScaledVector(d, o * big2).addScaledVector(u, 0.054 * big2); k.spike('stud', [p0, p0.clone().addScaledVector(u, l * 0.6 * big2), p0.clone().addScaledVector(u, l * big2).addScaledVector(d, 0.012)], 0.0165 * big2, sk, { tip: 0.12, steps: 4, cols: 8 }); }
  }
  if ((form === 'armadillo') && fur > 1.05) k.shag(({ part, y, z, round }) => ((part === 'trunk' && round < -8 && y < shellFor(k.traits).low(z) + 0.01) || part === 'shell' ? 1 : 0), { gap: 0.019, len: 0.05 * (fur - 0.6), wide: 0.0105, thick: 0.3, rise: 0.2, droop: 0.3, seed: 5, way: (p) => [Math.sign(p.x) * 0.5, -1, -0.3] });
  if (form === 'armadillo' || form === 'pangolin') ball(k, m);
  props(k);
  if (form === 'anteater') pup(k, m);
  void jaw; void h; void py;
  remember(k, at(1.02, -0.2));
}
/** The ball it rolls up into: it is there all the time, inside it and tiny (`roll`). */
const ballOf = (t: Traits): number => (t.options.form === 'pangolin' ? 0.182 : 0.178) * (0.5 + 0.5 * (t.body.bulk ?? 1));
function ball(k: Kit, m: Look): void {
  const R = ballOf(k.traits), c = v3(k.j('Ball')), s = k.on('Ball'), T = 1 / TINY;
  k.bead('seam', c, R * 0.955 * T, s, { rows: 18, cols: 26 });
  if (m.form === 'pangolin') {
    // the tail goes round it last, over everything
    const g = 0.04, rows = Math.round((Math.PI * R) / (g * 0.62));
    for (let i = 1; i < rows; i++) { const a = (i / rows) * Math.PI, n = Math.max(4, Math.round((TAU * Math.sin(a) * R) / (g * 0.98))); for (let j = 0; j < n; j++) { const b = ((j + (i % 2) * 0.5) / n) * TAU, u = new Vector3(Math.sin(a) * Math.sin(b), Math.sin(a) * Math.cos(b), Math.cos(a)), d = new Vector3(Math.cos(a) * Math.sin(b), Math.cos(a) * Math.cos(b), -Math.sin(a)); k.lock(c.clone().addScaledVector(u, R * 0.955 * T), d.multiplyScalar(0.94).addScaledVector(u, 0.3).normalize(), { len: g * 1.8 * T, wide: g * 0.68 * T, thick: 0.17, belly: 0.52, droop: 0.12, points: 4, flat: new Vector3().crossVectors(u, d), sink: hash(i * 7.3 + j) > 0.55 ? 'plate2' : 'plate', skin: s }); } }
    return;
  }
  // slices of an orange from one hip to the other, tiled; between the two shields the lid of its head and the wedge of its tail
  const tile = (a0: number, a1: number, b0: number, b1: number, lift: number, channel: string, gap = 0.012) => { const am = (a0 + a1) / 2, bm = (b0 + b1) / 2, ah = (a1 - a0) / 2 - gap, bh = (b1 - b0) / 2 - gap; sheet(k.sink(channel), 4, 4, (u, v, o) => { const x = u * 2 - 1, y = v * 2 - 1, e = Math.max(Math.abs(x), Math.abs(y)), q = 1 - 0.13 * x * x * y * y, b = bm + y * bh * q, a = am + x * ah * q, r = R * (1 + lift - (e > 0.99 ? 0.07 : 0)) * T; o.set(Math.sin(b) * r, Math.cos(b) * Math.cos(a) * r, Math.cos(b) * Math.sin(a) * r).add(c); }, () => s, (p) => p.clone().sub(c)); };
  const field = (a0: number, a1: number, rows: number) => { const da = (a1 - a0) / rows; for (let i = 0; i < rows; i++) { const n = 10, off = (i % 2) * 0.5; for (let j = 0; j < n + (i % 2); j++) { const b0 = Math.max(-1.4, -1.4 + ((j - off) / n) * 2.8), b1 = Math.min(1.4, -1.4 + ((j + 1 - off) / n) * 2.8); if (b1 - b0 > 0.1) tile(a0 + i * da, a0 + (i + 1) * da, b0, b1, 0.004, hash(i * 5.1 + j * 3.7 + a0) > 0.6 ? 'plate2' : 'plate'); } } };
  field(0.95, 2.62, 6);
  field(-2.52, -0.85, 6);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 17; j++) tile(0.95 - ((i + 1) * 1.8) / 5, 0.95 - (i * 1.8) / 5 + 0.01, -1.42 + (j / 17) * 2.84, -1.42 + ((j + 1) / 17) * 2.84, 0.035, i % 2 ? 'plate2' : 'plate', 0.008);
  tile(2.6, 3.24, -0.42, 0.42, 0.03, 'plate2');
  for (const x of [-1, 1]) for (let i = 0; i < 3; i++) tile(2.62, 3.2, x > 0 ? 0.44 + i * 0.32 : -0.76 - i * 0.32, x > 0 ? 0.76 + i * 0.32 : -0.44 - i * 0.32, 0.004, 'plate');
  for (let i = 0; i < 4; i++) tile(-3.12 + i * 0.16, -2.96 + i * 0.16, -0.12 - 0.07 * i, 0.12 + 0.07 * i, 0.034, i % 2 ? 'plate' : 'plate2', 0.01);
  k.sides((x) => k.bead('plate2', c.clone().add(new Vector3(x * R * 0.955 * T, 0, 0)), [R * 0.05 * T, R * 0.2 * T, R * 0.2 * T], s, { rows: 6, cols: 14 }));
}

// ---- its ways ---------------------------------------------------------------------------------------------------------------------------------------
const AMBLE: Record<string, Partial<Gait>> = {
  walk: { time: 1.25, stride: 1.35, down: 0.66, lift: [0.17, 0.12], flex: [44, 18], curl: 42, tip: 18, sway: 0.05, roll: 3.5, bend: 5, nod: { much: 3, times: 2, at: 0.1 } },
  trot: { time: 0.78, stride: 1.9, down: 0.46, lift: [0.24, 0.17], flex: [60, 26], curl: 48, bob: { much: 0.05, times: 2, at: 0.46 }, sway: 0.03, roll: 2.5, bend: 3 },
  gallop: { time: 0.54, stride: 3, down: 0.3, lift: [0.36, 0.28], flex: [66, 40], bob: { much: 0.1, times: 1, at: 0.88 }, pitch: { much: 7, at: 0.14 }, arch: { much: 18, at: 0.93 } },
  stalk: { time: 1.9, stride: 1.05, down: 0.74, carry: -0.1 },
};
const SCUTTLE: Record<string, Partial<Gait>> = {
  walk: { time: 0.9, stride: 1.3, down: 0.62, lift: 0.14, sway: 0.03, roll: 2.5, bend: 4 },
  trot: { time: 0.52, stride: 1.9, down: 0.44, lift: 0.2, bob: { much: 0.05, times: 2, at: 0.46 }, bend: 2 },
  gallop: { time: 0.42, stride: 3, down: 0.32, lift: 0.28, flex: [44, 26], curl: 34, tip: 24, bob: { much: 0.09, times: 1, at: 0.88 }, pitch: { much: 6, at: 0.14 }, arch: { much: 12, at: 0.93 } },
  stalk: { time: 1.4, stride: 1, down: 0.74, carry: -0.08 },
};
/** For the little ones: so many steps a second leave a paw no time to fold as far. */
const PATTER = (from: Record<string, Partial<Gait>>, q: number, slow: number): Record<string, Partial<Gait>> => Object.fromEntries((['walk', 'trot', 'canter', 'gallop', 'stalk'] as const).map((n) => { const g = from[n] ?? (n === 'canter' ? { time: 0.56, stride: 2.4, down: 0.36 } : {}), by = (v: number | number[] | undefined, d: number): [number, number] => { const [x, y] = Array.isArray(v) ? v : [v ?? d, v ?? d]; return [x * q, y * q]; }; return [n, { ...g, time: (g.time ?? 0.8) * slow, flex: by(g.flex as number[], 36), curl: (g.curl ?? 34) * q, tip: (g.tip ?? 22) * q, lift: by(g.lift as number[], 0.2) }]; }));
const LUMBER: Record<string, Partial<Gait>> = {
  walk: { time: 1.7, stride: 1.15, down: 0.72, lift: 0.1, sway: 0.05, roll: 3, bend: 2 }, trot: { time: 1.05, stride: 1.5, down: 0.56, lift: 0.14, bob: { much: 0.03, times: 2, at: 0.4 }, bend: 1 },
  gallop: { time: 0.78, stride: 2, down: 0.44, lift: 0.18, flex: [36, 20], bob: { much: 0.05, times: 1, at: 0.88 }, pitch: { much: 4, at: 0.14 }, arch: { much: 5, at: 0.93 } }, stalk: { time: 2.4, stride: 0.9, down: 0.78, carry: -0.06 },
};
const formOf = (a: ClipContext): Form => ((a.options.form as Form) in FORMS ? (a.options.form as Form) : 'anteater');
const riding = (a: ClipContext): boolean => a.options.pup === 'riding';
/** The tongue drawn out `n` of its own lengths, and bent at half way. */
const tongue = (p: APose, n: number, bend = 0, left = 0): void => { p.scales.set('Tongue', [1, 1, 1 + Math.max(0, n)]); p.turn('Tongue2', bend, left); };
/** One lick after another: `s` counts them. Out quicker than it comes in, with what sticks to it. */
const lick = (p: APose, s: number, n: number): void => { const v = s - Math.floor(s), out = v < 0.36 ? smoothstep(0, 0.36, v) : 1 - smoothstep(0.42, 0.92, v); tongue(p, n * out, -10 * out + 9 * Math.sin(v * TAU * 2) * out, 7 * wave(s / 3) * out); p.jaw(3 + 4 * out); };
/** The great claws let out of the fist. */
const unfold = (p: APose, k: number, side: 'L' | 'R' | '*' = '*'): void => { if (side !== 'R') p.turn('LeftClaw', -118 * k); if (side !== 'L') p.turn('RightClaw', -118 * k); };
const IX = new Vector3(1, 0, 0);
/** The termites' tower on the ground at `z` leg lengths ahead, however the body is held; `k` is how big it is by now. */
function tower(p: APose, a: ClipContext, z: number, k = 1): void {
  const s = p.skel, r = s.at[0], R = new Quaternion(), t = new Quaternion(), o = s.at[s.index.Mound].clone().sub(s.at[s.index.Stem]);
  R.premultiply(t.setFromAxisAngle(AHEAD, p.roll * DEG)).premultiply(t.setFromAxisAngle(IX, -p.up * DEG)).premultiply(t.setFromAxisAngle(UP, p.left * DEG));
  const sy = -(r.y + p.y * a.L) / o.y, sz = (z * a.L - r.z - p.z * a.L) / o.z, n = Math.max(0.01, k) * TINY;
  p.turns.set('Stem', R.invert());
  p.scales.set('Stem', [1, sy, sz]);
  p.scales.set('Mound', [n, n / sy, n / sz]);
}
/** Its nose to the ground, `over` leg lengths above it. */
const nosing = (p: APose, a: ClipContext, over: number, k = 1): void => graze(p, a, k, over);
/** On its hind legs and its tail, arms wide: it looks like a greeting. */
function standing(p: APose, a: ClipContext, k: number, wide = 1, own?: (g: 1 | -1) => V3): void {
  const f = formOf(a), up = f === 'pangolin' ? 48 : f === 'glyptodont' ? 44 : 64;
  upright(p, a, k, { up, crouch: 0.42, arch: 8, tail: f === 'anteater' ? 0.72 : 0.6, wide: 0.14 });
  hands(p, a, k, { ahead: 0.3, up: 0.0, apart: 0.42 + 0.62 * wide, curl: 2, splay: 46 * wide }, own);
  unfold(p, k);
}
/** Rolled up into a ball, `k` of the way: the nose to the belly, the legs in, and the lid shut over them. */
function roll(p: APose, a: ClipContext, k: number): void {
  const duck = smoothstep(0, 0.45, k), shut = smoothstep(0.3, 0.8, k), full = smoothstep(0.4, 0.84, k), hop = hold(k, 0.1, 0.34, 0.42, 0.72), R = ballOf({ options: a.options, body: a.body } as unknown as Traits), body = p.skel.j('Body')[1];
  p.up += 14 * hop;
  p.y += 0.5 * hop;
  p.leg('*', { up: 0.24 * hop });
  p.spine({ arch: 40 * duck + 34 * shut }).hips(40 * shut);
  p.neck({ up: -36 * duck - 42 * shut }).head({ up: -30 * duck - 52 * shut });
  p.leg('*', { free: shut, splay: 0 });
  p.leg('F', { joints: [-30, 80, -60, -40] }).leg('H', { joints: [60, -90, 60, 40] });
  p.tail({ up: -46 * duck - 30 * shut, curl: -110 * duck - 60 * shut });
  p.y += lerp(-0.1 * duck, (R - body) / a.L, shut);
  const s = 1 - 0.6 * shut, c = 1 - 0.56 * shut, d = 1 - 0.52 * shut;
  p.scales.set('Chest', [c, c, c]).set('Loin', [d, d, d]).set('Neck1', [s, s, s]).set('Tail1', [s, s, s]);
  for (const side of ['Left', 'Right']) p.scales.set(side + 'UpperArm', [s, s, s]).set(side + 'Thigh', [s, s, s]);
  const b = Math.max(0.001, full) * TINY;
  p.scales.set('Ball', [b, b, b]);
  // (half way it is an armful on the ground, not in the air)
  const low = new Now(p, a).lowest();
  if (low > 0.004 && full < 1) p.y -= ((low - 0.004) / a.L) * (1 - smoothstep(0.58, 0.84, k)) * Math.min(1, k * 8);
  // (drawn in as they are by now, the limbs reach less far down than that thinks)
  p.y -= 0.43 * hold(k, 0.36, 0.52, 0.62, 0.8);
  // (its thighs come round under it, where that does not look)
  if (formOf(a) === 'pangolin') p.y += 0.24 * hold(k, 0.12, 0.28, 0.38, 0.6);
  // (and the ball that grows in it stands on the ground)
  const mid = new Now(p, a).at('Body').y;
  if (mid < R * full) p.y += (R * full - mid) / a.L;
}
const CLIPS: Record<string, AnimalClip | null> = {
  Idle: clip('Stand and smell the wind', 'stand', 6, true, (p, t, u, a) => {
    carried(p, a);
    const s = wave(u), n = hold(t, 1.1, 1.5, 2.4, 2.8);
    p.x += 0.03 * s;
    p.roll -= 1.4 * s;
    p.breathe(u * 2);
    // (a nose like that is never still)
    p.neck({ up: 5 * n + 1.5 * wave(u * 2), left: 8 * s }).head({ up: 9 * n + 1.5 * wave(t * 2.5) * n, left: 9 * wave(u - 0.05) });
    p.tail({ left: 5 * wave(u + 0.2), wave: 3, at: u, turns: 0.4 });
    tongue(p, 1.9 * hold(t, 3.6, 3.75, 3.8, 4.1) + 1.4 * hold(t, 4.2, 4.33, 4.38, 4.7), -14);
    p.jaw(4 * hold(t, 3.5, 3.7, 4.4, 4.7)).ears({ turn: 16 * hold(t, 2.6, 2.8, 3.4, 3.7), back: 10 * hold(t, 4.8, 4.95, 5.1, 5.4) }, 'L').ears({ turn: -12 * hold(t, 0.6, 0.8, 1.6, 1.9) }, 'R').blink(blinks(t, 0.4, 3, 5.2));
  }),
  Eat: clip('Eat ants', 'eat', 3, true, (p, _t, u, a) => {
    carried(p, a);
    nosing(p, a, 0.13);
    p.neck({ left: 7 * wave(u) }).head({ left: 7 * wave(u - 0.06) });
    lick(p, u * 8, 2.4);
    p.ears({ back: 6 + 6 * wave(u * 2) }).blink(0.45 + 0.2 * wave(u)).tail({ left: 5 * wave(u) });
  }),
  Drink: clip('Drink', 'eat', 3, true, (p, _t, u, a) => {
    carried(p, a);
    nosing(p, a, 0.1);
    lick(p, u * 6, 1.8);
    p.ears({ back: 8 }).blink(0.3);
  }),
  Sniff: clip('Sniff at the ground', 'eat', 4, true, (p, t, u, a) => {
    carried(p, a);
    nosing(p, a, 0.05 + 0.03 * wave(t * 3));
    p.neck({ left: 16 * wave(u) }).head({ left: 12 * wave(u - 0.05) });
    p.tail({ left: -5 * wave(u) }).ears({ turn: 8 * wave(u * 2) }).blink(blinks(t, 1.2, 3.1));
  }),
  Call: clip('Call', 'voice', 2, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.05, 0.35, 1.5, 1.9), f = formOf(a);
    if (f === 'armadillo' || f === 'pangolin') {
      // three grunts, each of which moves the whole of it
      const h = [0.35, 0.72, 1.1].reduce((x, s) => x + hold(t, s, s + 0.06, s + 0.12, s + 0.28), 0);
      p.neck({ up: 12 * k }).head({ up: 6 * k + 8 * h }).jaw(9 * h).spine({ arch: 6 * h }).ears({ back: 18 * h });
      p.y += 0.03 * h;
    } else if (f === 'glyptodont') {
      const w = hold(t, 0.5, 0.7, 1.3, 1.6);
      p.neck({ up: 14 * k }).head({ up: 14 * k + 2 * w * wave(t * 6) }).jaw(24 * w + 4 * w * wave(t * 6)).blink(0.5 * w);
      p.breathe(0.25 * k, 2);
    } else {
      // a roar would be too much said: a long hoarse breath through a long tube
      const w = hold(t, 0.45, 0.6, 1.25, 1.5);
      p.neck({ up: 16 * k, tilt: 4 * k }).head({ up: 13 * k + 1.5 * w * wave(t * 9) }).jaw(13 * w);
      tongue(p, 1.5 * w, 10 * w + 5 * w * wave(t * 5));
      p.spine({ arch: 7 * w - 4 * hold(t, 0.1, 0.3, 0.35, 0.5) }).ears({ back: 26 * w }).tail({ up: 8 * k }).blink(0.5 * w);
    }
  }, { marks: { call: 0.5 } }),
  Yawn: clip('Yawn', 'voice', 2.8, false, (p, t, _u, a) => {
    carried(p, a);
    // (the mouth is no wider than a pencil, so it is the tongue that yawns)
    const k = hold(t, 0.2, 0.9, 1.7, 2.5), o = hold(t, 0.5, 1.1, 1.6, 2.2);
    p.neck({ up: 16 * k, left: 8 * k }).head({ up: 14 * k, tilt: 9 * k }).jaw((formOf(a) === 'glyptodont' ? 32 : 14) * o);
    tongue(p, 4.2 * o, 30 * hold(t, 0.9, 1.3, 1.5, 2) - 8 * o);
    p.blink(hold(t, 0.5, 0.9, 1.9, 2.4)).ears({ back: 24 * k }).breathe(0.25 * k, 2.2);
  }),
  Threaten: also('Threaten', (p, _t, u, a) => {
    if (formOf(a) !== 'anteater') return;
    p.up += 6;
    p.leg('FL', { up: 0.34 + 0.05 * wave(u * 2), ahead: 0.3, flat: 0.1, curl: -16 });
    unfold(p, 1, 'L');
    tongue(p, 0);
    p.tail({ up: 16 });
  }),
  Attack: clip('Rear up and slash', 'fight', 1.5, false, (p, t, _u, a) => {
    if (formOf(a) !== 'anteater') return QUADRUPED.Attack.fn(p, (t / 1.5) * (QUADRUPED.Attack.length as number), t / 1.5, a);
    carried(p, a);
    const k = keys(t, [[0, 0], [0.42, 1], [1, 1], [1.45, 0]]), s = keys(t, [[0.35, 0], [0.5, -0.8], [0.62, 1.1], [0.76, 1], [1.05, 0]]), r = keys(t, [[0.55, 0], [0.72, -0.8], [0.84, 1.1], [0.98, 1], [1.2, 0]]);
    p.left += 12 * (r - s) * k;
    upright(p, a, k, { up: 50, crouch: 0.5, arch: 6, tail: 0.66, wide: 0.14 });
    hands(p, a, k, { ahead: 0.56, up: 0.05, apart: 0.5, curl: 6, splay: 22 }, (g) => { const v = g > 0 ? s : r; return [0.1 - 0.36 * v, 0.2 - 0.42 * v, 0.02 + 0.2 * Math.max(0, v)]; });
    unfold(p, k);
    p.head({ up: 8 * k }).jaw(9 * hold(t, 0.4, 0.55, 0.9, 1.2)).ears({ back: 34 * k }).tail({ up: 8 * k });
  }, { marks: { hit: 0.62 } }),
  // (a nose this long is its own snorkel: up with it, and the eyes over the water)
  Swim: also('Swim', (p, _t, _u, a) => {
    const f = formOf(a), up = ({ anteater: 15, aardvark: 13, pangolin: 13, armadillo: 13, glyptodont: 8 })[f];
    p.neck({ up }).head({ up: up * 0.9 });
    p.draft = Math.min(p.draft, new Now(p, a).at('Head').y / a.L);
  }),
  // (a tail as thick as a leg is sat before, not on)
  ...Object.fromEntries((['SitDown', 'Sit', 'StandUp'] as const).map((n) => [n, also(n, (p, _t, _u, a) => { if (formOf(a) !== 'aardvark') return; const k = clamp(p.legs.HL.lay, 0, 1); p.tail({ up: 44 * k, curl: -26 * k }); p.y += 0.05 * k; })])),
  ...Object.fromEntries((['LieDown', 'Lie', 'FallAsleep', 'Sleep', 'GetUp'] as const).map((n) => [n, also(n, (p, _t, u, a) => {
    // (long in the arm: lying down it stretches them out, or its elbows are in the ground)
    p.shift('F', { ahead: 0.26 * p.lie, out: 0.1 * p.lie });
    p.sink -= (formOf(a) === 'aardvark' ? 0.17 : 0.14) * p.lie + (n === 'LieDown' ? 0.06 * hold(u, 0.4, 0.62, 0.74, 0.95) : 0);
    const k = formOf(a) !== 'anteater' ? 0 : n === 'Sleep' ? 1 : n === 'FallAsleep' ? smoothstep(0.35, 1, u) : 0;
    if (!k) return;
    // its own blanket: the tail comes round and over
    p.spine({ left: 16 * k }).tail({ left: 118 * k, up: (12 + (n === 'Sleep' ? 1.2 * wave(u) : 0)) * k });
    p.neck({ left: 26 * k }).head({ left: 22 * k });
  })])),

  TongueFlick: clip('Flick its tongue', 'tricks', 2.4, true, (p, _t, u, a) => {
    carried(p, a);
    const s = u * 5, v = s - Math.floor(s), o = v < 0.4 ? smoothstep(0, 0.4, v) : 1 - smoothstep(0.5, 0.96, v);
    p.neck({ up: 5, left: 5 * wave(u) }).head({ up: 7, left: 5 * wave(u - 0.05), tilt: 3 * wave(u) });
    tongue(p, 5.2 * o, 24 * Math.sin(v * TAU) * o - 6 * o, 12 * wave(u) * o);
    p.jaw(4 + 4 * o).ears({ back: 5 * o }).tail({ left: 4 * wave(u) }).blink(0.15);
  }),
  DigMound: clip('Dig up a termites\' tower', 'eat', 3.2, true, (p, _t, u, a) => {
    carried(p, a);
    const f = formOf(a), far = f === 'anteater' ? 2.1 : f === 'aardvark' ? 1.95 : 2.4, w = smoothstep(0, 0.06, u) * (1 - smoothstep(0.52, 0.6, u)), e = smoothstep(0.58, 0.68, u) * (1 - smoothstep(0.94, 1, u));
    p.up += 5 * w - 6 * e;
    p.y -= 0.05 + 0.05 * e;
    p.z += 0.04 * w * wave(u * 10) + 0.06 * e;
    // rip, rip, rip; and then what is in it
    for (const [id, o] of [['FL', 0], ['FR', 0.5]] as const) { const s = u * 5 + o, v = s - Math.floor(s), down = v < 0.4 ? smoothstep(0, 0.4, v) : 1 - smoothstep(0.45, 1, v); p.leg(id, { up: (0.55 - 0.32 * down) * w, ahead: (0.42 - 0.2 * down) * w, flat: 1 - w, curl: (4 + 30 * down) * w, out: 0.02 }); }
    unfold(p, w);
    p.neck({ up: 12 * w - 13 * e, left: 6 * wave(u * 5) * w }).head({ up: 9 * w - 12 * e });
    if (e > 0) lick(p, u * 15, 2.6 * e); else p.jaw(3);
    p.ears({ back: 22 * w }).blink(0.55 * w + 0.2).tail({ left: 6 * wave(u * 5) * w });
    p.shift('H', { out: 0.06, ahead: -0.08 });
    tower(p, a, far);
  }),
  SniffTrail: clip('Follow a trail', 'move', 'stalk', true, (p, _t, u, a) => {
    carried(p, a);
    stride(p, a.gaits.stalk, u);
    nosing(p, a, 0.05 + 0.02 * wave(u * 6));
    p.neck({ left: 20 * wave(u) }).head({ left: 14 * wave(u - 0.06) });
    p.ears({ turn: 10 * wave(u * 2) }).blink(hold(u, 0.5, 0.62, 0.66, 0.8));
  }),
  RearUp: clip('Rise up with its arms wide', 'tricks', 1.6, false, (p, t, _u, a) => {
    carried(p, a);
    const k = keys(t, [[0.1, 0], [1, 1.07], [1.25, 0.97], [1.6, 1]]), c = hold(t, 0, 0.2, 0.3, 0.7);
    p.y -= 0.1 * c;
    standing(p, a, Math.max(0, k), smoothstep(0.6, 1.3, t));
  }, { into: 'StandAndSpread' }),
  StandAndSpread: clip('Stand with its arms wide', 'tricks', 4, true, (p, t, u, a) => {
    carried(p, a);
    p.x += 0.03 * wave(u);
    standing(p, a, 1, 1, (g) => [0.04 * wave(u * 2), 0.06 * wave(u * 2 + 0.1 * g), 0.04 * wave(u + 0.2 * g)]);
    p.neck({ left: 13 * wave(u) }).head({ left: 11 * wave(u - 0.04), up: 5 }).ears({ back: 14 }).blink(blinks(t, 0.9, 2.8));
    tongue(p, 2.2 * hold(t, 1.8, 1.95, 2, 2.3), -10);
  }),
  Scratch: clip('Sit and scratch', 'feel', 2.4, true, (p, _t, u, a) => {
    carried(p, a);
    squat(p, a, 1, { up: 52, arch: 22, out: 0.16, splay: 26, feet: 0.36 });
    const s = u * 7;
    p.neck({ up: 7, left: -9 }).head({ up: 7 + 2 * wave(s), tilt: -8 });
    hands(p, a, 1, { ahead: 0.5, up: -0.6, apart: 0.3, curl: 24, splay: 14 });
    unfold(p, 1, 'L');
    const n = new Now(p, a), f = formOf(a), b = n.at('Body').lerp(n.at('LeftUpperArm'), f === 'pangolin' ? 0.4 : f === 'aardvark' ? 0.24 : 0);
    reach(p, a, 'FL', b.add(new Vector3(0.07 * (a.body.bulk ?? 1), 0.0 + 0.035 * wave(s), 0.15 - 0.015 * Math.abs(wave(s / 2)))), 1, { flat: 0, curl: 22 + 14 * wave(s), splay: 22 });
    p.leg('HL', { up: 0.05 + 0.04 * wave(s), tip: 10 }).blink(0.7).jaw(3).ears({ back: 8 + 4 * wave(s) });
  }),
  CarryPup: clip('Carry its pup', 'move', 'walk', true, (p, _t, u, a) => {
    QUADRUPED.Walk.fn(p, u * a.gaits.walk.time, u, a);
    // (rocked to sleep by whoever it sits on; it looks about it all the same)
    const n = riding(a) ? 1 : TINY;
    const up = riding(a) ? 1 : 9.4;
    p.scales.set('Saddle', [1, up, 1]).set('Pup', [n, n / up, n]);
    p.turn('Saddle', 2 * wave(u * 2 + 0.2), 2.5 * wave(u + 0.2), 3 * wave(u + 0.1));
    p.tail({ up: 6 });
  }),
};
/** For those who can shut the door behind them. */
const ROLLS: Record<string, AnimalClip | null> = {
  RollUp: clip('Roll up into a ball', 'tricks', 1.3, false, (p, t, _u, a) => { carried(p, a); roll(p, a, ramp(t, 0.05, 1)); p.blink(ramp(t, 0.15, 0.3)); p.roll += 5 * ring(t - 0.95, 3, 0.3) * ramp(t, 0.95, 1) * (1 - ramp(t, 1.2, 1.3)); }, { into: 'Rolled', marks: { shut: 0.85 } }),
  Rolled: clip('Rolled up', 'tricks', 4, true, (p, t, u, a) => {
    carried(p, a);
    roll(p, a, 1);
    const b = TINY * (1 + 0.012 * wave(u * 2)), s = hold(t, 2.4, 2.5, 2.7, 3);
    p.scales.set('Ball', [b, b, b]);
    p.roll += 2 * wave(u) + 2.4 * s * wave(t * 6);
    p.blink(1);
  }),
  Unroll: clip('Unroll', 'tricks', 1.9, false, (p, t, _u, a) => {
    // a crack at first, and a nose in it; then the rest
    const k = 1 - keys(t, [[0, 0], [0.4, 0.4], [0.95, 0.44], [1.65, 1], [1.9, 1]]);
    carried(p, a);
    roll(p, a, k);
    p.head({ left: 9 * hold(t, 0.5, 0.7, 1, 1.3) * wave(t * 1.6), up: 5 * hold(t, 0.6, 0.8, 1.1, 1.4) * wave(t * 4) }).blink(1 - ramp(t, 0.8, 1));
  }, { into: 'Idle' }),
};
/** What one of the kin does not do, and what only it does. */
const SHUT: Record<string, AnimalClip | null> = { CarryPup: null, RearUp: null, StandAndSpread: null };
const ROOF: Record<string, AnimalClip | null> = {
  ...SHUT, DigMound: null, TongueFlick: null, SniffTrail: null, Scratch: null, Jump: null, Eat: neat('Eat', QUADRUPED.Eat), Drink: neat('Drink', QUADRUPED.Drink),
  ...Object.fromEntries((['Canter', 'Run', 'Hurt', 'Scared', 'SitDown', 'LieDown'] as const).map((n) => [n, also(n, (p, _t, u) => void p.tail({ up: n === 'Canter' || n === 'Run' ? 12 : 16 * hold(u, 0, 0.15, 0.8, 1) }))])),
  SwingClub: neat('SwingClub', clip('Swing its club', 'fight', 2.2, false, (p, t, _u, a) => {
    carried(p, a);
    const s = keys(t, [[0, 0], [0.6, -1], [0.95, 1.05], [1.15, 0.95], [1.9, 0], [2.2, 0]]), k = hold(t, 0, 0.5, 1.4, 2);
    p.left -= 16 * s * k;
    p.tail({ left: 62 * s, up: 16 * k + 8 * Math.abs(s) });
    p.hips(0, 9 * s).spine({ left: -8 * s });
    p.y -= 0.06 * k;
    p.neck({ left: 24 * s, up: -5 * k }).head({ left: 16 * s, tilt: 5 * s }).ears({ back: 20 * k }).blink(0.5 * hold(t, 0.8, 0.9, 1, 1.2));
    p.leg('H', { out: 0.06 * k });
  }, { marks: { hit: 0.92 } })),
  Hunker: neat('Hunker', clip('Pull its head in and wait', 'feel', 4, true, (p, t, u, a) => {
    carried(p, a);
    p.y -= 0.3;
    p.leg('*', { out: 0.05 });
    p.neck({ up: -9 }).head({ up: 2 }).scales.set('Neck1', [0.9, 0.9, 0.72]);
    p.tail({ up: -8, left: 10 * wave(u) }).breathe(u * 2, 1.4).blink(keys(t, [[0, 1], [1.2, 1], [1.4, 0.4], [2, 0.4], [2.2, 1], [4, 1]]));
  })),
};
const SCALY: Record<string, AnimalClip | null> = {
  CarryPup: null,
  WalkUpright: neat('WalkUpright', clip('Walk on its hind legs', 'move', 'walk', true, (p, _t, u, a) => {
    carried(p, a);
    stride(p, a.gaits.walk, u);
    // (its hands before its chest, as if it had something to say and did not know how)
    p.up += 27;
    p.y += 0.2;
    p.spine({ arch: 16 }).neck({ up: -8 }).head({ up: -14 }).tail({ up: 22 });
    p.shift('H', { ahead: 0.36 });
    const c = new Now(p, a).at('Chest');
    for (const [id, g] of [['FL', 1], ['FR', -1]] as const) reach(p, a, id, new Vector3(g * 0.032, c.y - 0.085 + 0.012 * wave(u * 2), c.z + 0.155), 1, { flat: 0, curl: 58, flex: 0, tip: 0, toe: 0, splay: -12 });
  })),
};

// ---- what they wear --------------------------------------------------------------------------------------------------------------------------------
const WEAR: WearDef[] = [
  {
    id: 'anteater-tailbow', label: 'Bow on the tail', about: 'Silk, as broad as a hand, with a bell in the knot so that it knows where its other end is.', slot: 'tail',
    channels: { silk: { kind: 'cloth', color: '#d2436c' }, edge: { kind: 'cloth', color: '#f6d6c4' }, bell: { kind: 'metal', color: '#e2b74c' } },
    build(k) {
      const js = tailOf(k), at = js[0].clone().lerp(js[1], 0.75), d = js[0].clone().sub(js[1]).normalize(), T = k.skel.roles.tail, sk = k.chain(['Hips', ...T]), r0 = (k.flesh.hit(at, [0, 1, 0], 0.3)?.distanceTo(at) ?? 0.05) + 0.012;
      const up = UP.clone().addScaledVector(d, -d.y).normalize(), ringOf = (o: number, r: number) => Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU, u = up.clone().multiplyScalar(Math.cos(a)).add(new Vector3(Math.sin(a), 0, 0)), c = at.clone().addScaledVector(d, o); return (k.flesh.hit(c, u, 0.3) ?? c.clone().addScaledVector(u, r0)).addScaledVector(u, r); });
      sweep(k.sink('silk'), ringOf(0, 0.007), () => [0.018, 0.0055], sk, { closed: true, cols: 8, up: d });
      for (const o of [-0.017, 0.017]) sweep(k.sink('edge'), ringOf(o, 0.01), 0.0036, sk, { closed: true, cols: 5 });
      k.press(ringOf(0, 0.008), 0.03);
      const top = at.clone().addScaledVector(up, r0 + 0.018), s = sk(at), m = frameAt(top, up, d), P = inside(m, 0.075);
      bow(k, 'silk', m, 0.075, s, 'edge');
      for (const x of [1, -1]) { const way = [P(0.1 * x, 0.05, 0), P(0.62 * x, -0.02, -0.55), P(1.0 * x, -0.5, -1.15), P(1.12 * x, -1.15, -1.75)]; ribbon(k, 'silk', way, (f) => 0.02 + 0.01 * f, 0.004, new Vector3(x * 0.6, 1, -0.2), s); const e = way[3], q = new Vector3(x * 0.25, -0.8, -0.6).normalize(); for (const y of [-1, 1]) k.lock(e.clone().add(new Vector3(0, 0, y * 0.007)), q, { len: 0.018, wide: 0.008, sink: 'silk', skin: s }); }
      const b = P(0, 0.34, 0);
      k.bead('bell', b, 0.0165, s, { rows: 10, cols: 14 });
      hoop(k, 'bell', frameAt(b, up, d), 0.017, 0.0024, s);
      for (const y of [-1, 1]) k.bead('silk', b.clone().addScaledVector(up, 0.012).addScaledVector(d, y * 0.0065), [0.0022, 0.0026, 0.005], s, { rows: 4, cols: 6 });
    },
  },
  {
    id: 'anteater-lamp', label: 'Miner\'s lamp', about: 'A leather cap with a carbide lamp on it, for whoever works in other people\'s cellars.', slot: 'head',
    channels: { cap: { kind: 'leather', color: '#7a5233' }, trim: { kind: 'leather', color: '#4a2f1e' }, brass: { kind: 'metal', color: '#d9a648' }, light: { kind: 'glow', color: '#fff1b0' } },
    build(k) {
      const c = crown(k, 4), r = c.r, s = c.skin, up = UP.clone().transformDirection(c.m), ahead = AHEAD.clone().transformDirection(c.m), m = frameAt(c.at(0, 0, 0), up, ahead);
      turned(k, 'cap', m, [[0.00002, r * 0.74], [r * 0.36, r * 0.71], [r * 0.68, r * 0.54], [r * 0.88, r * 0.24], [r * 0.95, -r * 0.08], [r * 0.9, -r * 0.1]], s, 24, (p) => void (p.z *= 1.1));
      // six seams and a button, a brim before
      for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU; k.cord('trim', [[0.1, 0.745], [0.4, 0.715], [0.7, 0.545], [0.9, 0.245], [0.965, -0.05]].map(([w, y]) => c.at(Math.cos(a) * w, y, Math.sin(a) * w * 1.1)), r * 0.024, s, { cols: 5 }); }
      k.bead('trim', c.at(0, 0.76, 0), [r * 0.12, r * 0.06, r * 0.12], s, { rows: 6, cols: 10 });
      sweep(k.sink('trim'), Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * TAU; return c.at(Math.cos(a) * 0.96, -0.06, Math.sin(a) * 1.05); }), () => [r * 0.045, r * 0.085], s, { closed: true, cols: 7, up });
      for (const g of [1, -1]) sheet(k.sink('cap'), 12, 4, (u, v, o) => { const a = lerp(0.12, 0.88, u) * Math.PI, w = 0.94 + v * 0.42 * Math.sin(a); o.copy(c.at(Math.cos(a) * w, -0.08 - 0.16 * v * v + g * 0.016, Math.sin(a) * w * 1.1)); }, () => s, up.clone().multiplyScalar(g));
      k.cord('trim', Array.from({ length: 13 }, (_, i) => { const a = lerp(0.12, 0.88, i / 12) * Math.PI, w = 0.94 + 0.42 * Math.sin(a); return c.at(Math.cos(a) * w, -0.24, Math.sin(a) * w * 1.1); }), r * 0.03, s, { cols: 6 });
      // the lamp: a pot below, a dish before it, a flame in the middle
      const L = frameAt(c.at(0, 0.36, 1.06), ahead, up.clone().negate()), Q = inside(L, r);
      plate(k, 'trim', frameAt(c.at(0, 0.3, 0.92), ahead, up), () => r * 0.3, r * 0.03, s);
      turned(k, 'brass', L, [[0.00002, r * 0.02], [r * 0.09, 0], [r * 0.1, r * 0.12], [r * 0.2, r * 0.2], [r * 0.36, r * 0.3], [r * 0.4, r * 0.33], [r * 0.4, r * 0.36], [r * 0.34, r * 0.33], [r * 0.16, r * 0.24], [0.00002, r * 0.2]], s, 22);
      turned(k, 'light', L, [[0.00002, r * 0.44], [r * 0.12, r * 0.41], [r * 0.17, r * 0.33], [r * 0.12, r * 0.25], [0.00002, r * 0.22]], s, 14);
      const pot = frameAt(Q(0, 0.02, 0.2), up, ahead);
      turned(k, 'brass', pot, [[0.00002, r * 0.05], [r * 0.12, r * 0.05], [r * 0.17, 0], [r * 0.17, -r * 0.2], [r * 0.14, -r * 0.25], [0.00002, -r * 0.26]], s, 18);
      for (const y of [0.0, -0.18]) hoop(k, 'trim', pot.clone().multiply(new Matrix4().makeTranslation(0, r * y, 0)), r * 0.172, r * 0.014, s);
      for (const x of [1, -1]) stud(k, 'brass', { p: c.at(x * 0.24, 0.3, 0.93), n: ahead }, r * 0.045, s);
    },
  },
  {
    id: 'anteater-waistcoat', label: 'Waistcoat', about: 'Checked, with a pocket for a watch that says when the ants get up, and a belt at the back to let out after them.', slot: 'body',
    channels: { cloth: { kind: 'check', color: '#a8763f' }, lining: { kind: 'cloth', color: '#5e2f38' }, belt: { kind: 'cloth', color: '#7b5230' }, gold: { kind: 'metal', color: '#e0b04c' }, dial: { kind: 'plastic', color: '#fbf5e4' } },
    build(k) {
      const g = k.need('girth'), R = g.r, chest = k.j('Chest'), loin = k.j('Loin'), b = k.j('Body'), t = R * 0.045, up0 = k.flesh.hit(b, [0, 1, 0], 1, true)?.y ?? b[1] + R, low = up0 - R * 1.55;
      const n = k.need('neck'), front = n.at.clone().lerp(v3(chest), 0.32), z0 = loin[2] + R * 0.12, z1 = front.z - R * 0.02, arm = chest[2] + R * 0.1;
      // (cut out over the shoulder for the arm, down again before it to the collar)
      k.cover('cloth', [[0, loin[1], z0], b, [0, chest[1], chest[2]], [0, front.y, z1]], { reach: R * 2.1, to: (f) => { const z = lerp(z0, z1, f), d = (z - arm) / (R * 0.52); return low + R * 0.1 * Math.pow(1 - f, 4) + R * 1.02 * (z > arm ? Math.max(0.62, Math.exp(-d * d * 1.2)) : Math.exp(-d * d * 1.6)); }, over: true, off: t * 0.6, thick: t, hem: 'lining' });
      // a collar turned down round the neck
      k.strap('lining', front, n.ahead, { wide: n.r * 0.42, thick: t * 1.7, off: t * 0.8, round: true, skin: k.skinAt });
      const s = k.strap('belt', [0, b[1], b[2] + R * 0.1], AHEAD, { wide: R * 0.2, thick: t, off: (p) => t * (p.y > low - R * 0.06 ? 2.1 : 0.4), lie: true }), top = s[0], sk = k.trunkAt(top.p);
      buckle(k, 'gold', { p: top.p.clone().addScaledVector(top.n, t), n: top.n }, R * 0.24, new Vector3(1, 0, 0), sk);
      // the pocket, the chain and the watch, on its left
      const on = (y: number, z: number, off: number): RingPoint => { const o = new Vector3(0, up0 - R * y, b[2] + R * z), q = k.flesh.hit(o, [1, 0, 0], 1) ?? o, nn = k.flesh.normal(q.x, q.y, q.z, new Vector3()); return { p: q.clone().addScaledVector(nn, t * 1.7 + off), n: nn }; };
      const p0 = on(1.02, -0.36, 0), pk = frameAt(p0.p, p0.n, UP), P = inside(pk, R), skin = k.trunkAt(p0.p);
      pad(k, 'belt', pk, [R * 0.23, R * 0.045, R * 0.16], skin, 0.7);
      ribbon(k, 'lining', [P(-0.25, 0.05, 0.13), P(0, 0.065, 0.13), P(0.25, 0.05, 0.13)], R * 0.085, R * 0.035, p0.n, skin);
      const from = on(0.72, 0.42, R * 0.02), end = P(0.1, 0.1, 0.05), N = 15;
      for (let i = 0; i <= N; i++) { const f = i / N, q = from.p.clone().lerp(end, f).add(new Vector3(R * 0.03 * Math.sin(Math.PI * f), -R * 0.26 * Math.sin(Math.PI * f), 0)); k.bead('gold', q, [R * 0.03, R * 0.022, R * 0.022], k.trunkAt(q), { rows: 5, cols: 7, turn: [i % 2 ? 60 : 0, 90, 0] }); }
      stud(k, 'gold', from, R * 0.055);
      const w = frameAt(P(-0.08, 0.13, 0.06), p0.n, UP), W = inside(w, R);
      turned(k, 'gold', w, [[0.00002, -R * 0.03], [R * 0.13, -R * 0.03], [R * 0.155, 0], [R * 0.14, R * 0.03], [R * 0.12, R * 0.022]], skin, 20);
      turned(k, 'dial', w, [[R * 0.125, R * 0.02], [0.00002, R * 0.026]], skin, 18);
      k.cord('lining', [W(0, 0.034, 0), W(0, 0.034, 0.085)], R * 0.011, skin, { cols: 4 });
      k.cord('lining', [W(0, 0.034, 0), W(0.055, 0.034, -0.02)], R * 0.011, skin, { cols: 4 });
      // buttons down the front edge, on both sides, as it is buttoned under the chin
      for (const y of [0.62, 0.92, 1.22]) k.sides((g2) => { const q = on(y, 0.52, 0); q.p.x *= g2; q.n.x *= g2; stud(k, 'gold', q, R * 0.052); });
    },
  },
  {
    id: 'anteater-spectacles', label: 'Reading spectacles', about: 'For a nose this long they had to be ground for the middle distance. On a cord, or they are gone in a week.', slot: 'face',
    channels: { wire: { kind: 'metal', color: '#c79a3c' }, glass: { kind: 'glass', color: '#d8ecf2' }, cord: { kind: 'braid', color: '#7a2f45' } },
    build(k) {
      const m = lookOf(k.traits), s = k.on('Head'), f = m.form === 'glyptodont' ? 0.35 : m.long * m.hs > 0.2 ? 0.24 : 0.4, top = v3(m.at(f, 1)), th = m.thick(f), r = Math.max(th * 0.86, 0.022 * m.hs), wr = r * 0.085, x0 = Math.max(r * 1.16, th * 0.62), lean = new Vector3(0, 0.32, 1).normalize(), C = (x: number): Matrix4 => frameAt([x * x0, top.y + r * 0.42, top.z], new Vector3(x * 0.16, lean.y, lean.z).normalize(), UP);
      // (a frame that looks ahead has its x to the right)
      const at = (x: number) => (a: number, b: number, c: number): Vector3 => inside(C(x), r)(-a, b, c);
      k.sides((x) => {
        const w = C(x), P = at(x);
        hoop(k, 'wire', w, r, wr, s, 1, 26);
        turned(k, 'glass', w, [[r * 0.97, -r * 0.02], [r * 0.6, r * 0.05], [0.00002, r * 0.08], [0.00002, -r * 0.08], [r * 0.6, -r * 0.05], [r * 0.97, -r * 0.02]], s, 20);
        // a pad on the nose, and the arm back to the ear
        const e = v3(m.q.ear![0]).add(new Vector3(0.006, 0.004, 0.012)), out = P(x * 1.05, 0, -0.06), eye = v3(m.eye), side = new Vector3(Math.max(eye.x * 1.3, Math.abs(out.x) * 0.98), eye.y + (m.form === 'aardvark' ? 0.026 : 0.017) * m.hs, eye.z);
        k.cord('wire', [out, new Vector3(side.x * x, lerp(out.y, side.y, 0.75), lerp(out.z, side.z, 0.55)), new Vector3(side.x * x, side.y, side.z), new Vector3(Math.max(e.x * 1.22, side.x * 0.98) * x, lerp(side.y, e.y, 0.5), lerp(side.z, e.z, 0.6)), new Vector3(e.x * 1.3 * x, e.y - 0.006, e.z - 0.008)], wr * 0.9, s, { cols: 6 });
        k.bead('wire', out, wr * 1.9, s, { rows: 6, cols: 8 });
        k.bead('wire', P(-x * 0.86, -0.12, -0.62), [wr * 1.1, wr * 2.6, wr * 1.6], s, { rows: 6, cols: 8 });
        // the cord hangs in a loop to the back of the neck
        const n = k.need('neck'), nk = n.at.clone().addScaledVector(UP, n.r * 0.86), far = new Vector3(e.x * 1.3 * x, e.y - 0.006, e.z - 0.008), mid = far.clone().lerp(nk, 0.5).add(new Vector3(x * n.r * 0.62, -n.r * 0.42, 0)), on = k.flesh.onto(mid);
        if (mid.clone().sub(on.p).dot(on.n) < 0.005) mid.copy(on.p).addScaledVector(on.n, 0.006);
        k.cord('cord', [far, mid, nk.clone().add(new Vector3(x * n.r * 0.25, 0.004, 0))], wr * 0.8, (p) => k.skinAt(p), { cols: 6 });
      });
      const a = at(1)(-0.92, 0, 0.38), b = at(-1)(0.92, 0, 0.38);
      k.cord('wire', [a, a.clone().lerp(b, 0.5).add(new Vector3(0, r * 0.22, r * 0.05)), b], wr * 1.2, s, { cols: 7 });
    },
  },
  {
    id: 'anteater-saddlebags', label: 'Saddle bags', about: 'Two bags, a blanket roll and a pan, for a journey from one hill to the next.', slot: 'back',
    channels: { leather: { kind: 'leather', color: '#8a5a34' }, flap: { kind: 'leather', color: '#6b4226' }, strap: { kind: 'leather', color: '#43291a' }, metal: { kind: 'metal', color: '#cfc3a0' }, roll: { kind: 'stripe', color: '#5f7f86' } },
    build(k) {
      const g = k.need('girth'), R = g.r, b = k.j('Body'), z = b[2] - R * 0.35, t = R * 0.05, o = new Vector3(0, b[1], z), topY = k.flesh.hit(o, [0, 1, 0], 1, true)?.y ?? b[1] + R;
      k.strap('strap', o, AHEAD, { wide: R * 0.16, thick: t * 0.8, lie: true });
      k.strap('leather', o, AHEAD, { wide: R * 0.62, thick: t, arc: [-62, 62], off: 0.006 });
      k.sides((x) => {
        const q0 = new Vector3(0, topY - R * 0.92, z), hit = k.flesh.hit(q0, [x, 0, 0], 1) ?? q0, n = k.flesh.normal(hit.x, hit.y, hit.z, new Vector3()).setY(0).normalize(), c = hit.clone().addScaledVector(n, R * 0.17), skin = k.trunkAt(hit), m = frameAt(c, n, UP), P = inside(m, R);
        pad(k, 'leather', m, [R * 0.42, R * 0.18, R * 0.38], skin, 0.72);
        // a flap over it with its strap, and the seam that holds the front on
        const F = (u: number, v: number, l = 0) => { const y = lerp(0.42, -0.12, v), d = v < 0.25 ? lerp(-0.1, 0.19, v / 0.25) : 0.205 + 0.012 * Math.sin((v - 0.25) * 4); return P(u * 0.445 * (1 - 0.12 * Math.pow(v, 4)), d + l, y + 0.05 * u * u * v); };
        for (const l of [0.028, 0]) sheet(k.sink('flap'), 9, 10, (u, v, p) => void p.copy(F(u * 2 - 1, v, l)), () => skin, (p) => (l ? n.clone().add(new Vector3(0, p.y > c.y + R * 0.36 ? 1 : 0, 0)) : n.clone().negate()));
        sweep(k.sink('strap'), [...[0, 0.35, 0.7, 1].map((v) => F(-1, v, 0.014)), ...[-0.5, 0, 0.5].map((u) => F(u, 1, 0.014)), ...[1, 0.7, 0.35, 0].map((v) => F(1, v, 0.014))], R * 0.02, skin, { cols: 6, caps: true });
        for (const u of [-0.42, 0.42]) { ribbon(k, 'strap', [F(u, 0.3, 0.04), F(u, 0.7, 0.045), P(u * 0.44, 0.215, -0.16), P(u * 0.44, 0.19, -0.27)], R * 0.085, t * 0.55, n, skin); buckle(k, 'metal', { p: P(u * 0.44, 0.235, -0.15), n }, R * 0.105, new Vector3(0, 0, 1), skin); }
        k.press([-0.4, 0, 0.4].flatMap((u) => [-0.36, 0, 0.36].map((y) => P(u, -0.16, y))), R * 0.4);
      });
      // rolled up behind the bags, with two straps round it
      const rz = z - R * 0.52, ry = (k.flesh.hit([0, b[1], rz], [0, 1, 0], 1, true)?.y ?? topY) + R * 0.17, s = k.trunkAt(new Vector3(0, ry, rz)), rr = R * 0.17;
      sweep(k.sink('roll'), Array.from({ length: 13 }, (_, i) => new Vector3(lerp(-0.62, 0.62, i / 12) * R, ry - R * 0.05 * Math.pow(Math.abs(i / 6 - 1), 2), rz)), (f) => rr * (1 - 0.12 * Math.pow(Math.abs(f - 0.5) * 2, 10)), s, { cols: 16, caps: true });
      for (const x of [1, -1]) {
        k.cord('strap', Array.from({ length: 15 }, (_, i) => { const f = i / 14, a = f * TAU * 2; return new Vector3(x * R * 0.632, ry - R * 0.05 + Math.cos(a) * rr * 0.82 * (1 - f * 0.8), rz + Math.sin(a) * rr * 0.82 * (1 - f * 0.8)); }), R * 0.014, s, { cols: 5 });
        const u = frameAt([x * R * 0.34, ry - R * 0.015, rz], [1, 0, 0], UP);
        hoop(k, 'strap', u, rr * 1.06, R * 0.03, s);
        ribbon(k, 'strap', [new Vector3(x * R * 0.34, ry - rr * 0.4, rz + rr * 0.95), new Vector3(x * R * 0.36, ry - rr * 1.1, rz + R * 0.42)], R * 0.07, t * 0.5, UP, s);
      }
      // the pan, by its ear, on the right
      const h = k.flesh.hit([0, topY - R * 0.62, rz - R * 0.05], [-1, 0, 0], 1), pn = h ? k.flesh.normal(h.x, h.y, h.z, new Vector3()).setY(0.1).normalize() : new Vector3(-1, 0, 0), pc = (h ?? new Vector3(-R, topY - R * 0.62, rz)).clone().addScaledVector(pn, R * 0.1), pm = frameAt(pc, pn, UP), sp = k.trunkAt(pc), PP = inside(pm, R);
      turned(k, 'metal', pm, [[0.00002, R * 0.05], [R * 0.17, R * 0.05], [R * 0.22, R * 0.0], [R * 0.235, -R * 0.05], [R * 0.2, -R * 0.01], [R * 0.16, R * 0.02], [0.00002, R * 0.02]], sp, 20);
      k.cord('metal', [PP(0, 0, 0.21), PP(0, 0.02, 0.34), PP(0, 0.02, 0.5)], R * 0.026, sp, { cols: 6 });
    },
  },
  {
    id: 'anteater-crest', label: 'Knight\'s crest', about: 'A helmet with a plume. The rest of the armour some of them have already.', slot: 'head',
    channels: { steel: { kind: 'metal', color: '#aab4bd' }, brass: { kind: 'metal', color: '#d0a04a' }, plume: { kind: 'hair', color: '#c93a3a' } },
    build(k) {
      const c = crown(k, 2), r = c.r, s = c.skin, up = UP.clone().transformDirection(c.m), ahead = AHEAD.clone().transformDirection(c.m), m = frameAt(c.at(0, 0, 0), up, ahead);
      turned(k, 'steel', m, [[0.00002, r * 0.84], [r * 0.3, r * 0.79], [r * 0.62, r * 0.6], [r * 0.86, r * 0.3], [r * 0.96, -r * 0.06], [r * 1.12, -r * 0.16], [r * 1.12, -r * 0.2], [r * 0.93, -r * 0.1]], s, 26, (p) => { p.z *= 1.14; });
      sweep(k.sink('brass'), Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * TAU; return c.at(Math.cos(a) * 1.12, -0.18, Math.sin(a) * 1.12 * 1.14); }), r * 0.035, s, { closed: true, cols: 6 });
      for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU, p = c.at(Math.cos(a) * 0.945, 0.0, Math.sin(a) * 0.945 * 1.14); stud(k, 'brass', { p, n: p.clone().sub(c.at(0, 0, 0)).normalize() }, r * 0.045, s); }
      // the comb from the brow to the neck, a guard for the nose, and a cheek piece on each side
      const comb = (f: number, h: number) => { const a = lerp(-0.18, 1.0, f) * Math.PI; return c.at(0, 0.02 + Math.sin(a) * (0.82 + h), Math.cos(a) * (0.96 + h) * 1.1); };
      sweep(k.sink('brass'), Array.from({ length: 17 }, (_, i) => comb(0.14 + (0.84 * i) / 16, 0.045)), () => [r * 0.035, r * 0.1], s, { cols: 6, caps: true, up: new Vector3(1, 0, 0) });
      const over = (z: number, y: number) => { const q = c.at(0, y, z), h = k.flesh.hit(q.clone().addScaledVector(up, r), up.clone().negate(), r * 3); return h ? h.addScaledVector(up, r * 0.09) : q; };
      ribbon(k, 'steel', [c.at(0, 0.24, 1.05), c.at(0, 0.0, 1.17), over(1.4, -0.12), over(1.66, -0.2)], (f) => r * (0.2 + 0.12 * f), r * 0.045, up.clone().multiplyScalar(0.7).addScaledVector(ahead, 0.7), s);
      k.sides((x) => { const w = frameAt(c.at(x * 1.0, -0.42, -0.12), [x, 0.12, 0], up); plate(k, 'steel', w, (a) => r * (0.3 - 0.06 * Math.cos(2 * a) - 0.05 * Math.sin(a)), r * 0.04, s, { dome: r * 0.06 }); stud(k, 'brass', { p: inside(w, r)(0, 0.09, 0.16), n: new Vector3(x, 0, 0) }, r * 0.05, s); });
      const n = Math.round(30 * clamp(k.detail, 0.6, 1.2));
      for (let i = 0; i < n; i++) { const f = 0.3 + 0.6 * (i / (n - 1)), h = hash(i * 4.7), p = comb(f, 0.08), out = p.clone().sub(c.at(0, 0.1, -0.1)).normalize(); k.lock(p.add(new Vector3((h - 0.5) * r * 0.1, 0, 0)), out.multiplyScalar(0.9).addScaledVector(ahead, -0.75 - 0.4 * f).add(new Vector3((h - 0.5) * 0.3, 0, 0)).normalize(), { len: r * (0.62 + 0.4 * Math.sin(Math.PI * f) + 0.2 * h), wide: r * 0.13, thick: 0.4, droop: 0.42, belly: 0.55, sink: 'plume', skin: s, points: 6 }); }
    },
  },
];

registerSpecies({
  id: 'anteater',
  label: 'Anteater',
  about: 'Ants, and how to get at them: a tube at the one end, a flag at the other. In here too: armadillos, the pangolin and the aardvark, who are no relations of it or of one another and all had the same idea, and an armadillo as big as a small car.',
  group: 'savanna',
  plan: 'quadruped',
  scale: 1.15,
  sliders: {
    legs: { label: 'Legs', min: 0.75, max: 1.3 }, long: { label: 'Length', min: 0.8, max: 1.25 }, bulk: { label: 'Bulk', min: 0.7, max: 1.35 }, neck: { label: 'Neck', min: 0.7, max: 1.4 }, head: { label: 'Head', min: 0.7, max: 1.5 }, snout: { label: 'Snout', min: 0.3, max: 1.35 },
    eyes: { label: 'Eyes', min: 0.7, max: 1.8 }, ears: { label: 'Ears', min: 0.5, max: 1.7 }, claws: { label: 'Claws', min: 0.4, max: 1.6 }, tail: { label: 'Tail', min: 0.6, max: 1.4 }, brush: { label: 'Flag', min: 0, max: 1.6 }, fur: { label: 'Fur', min: 0, max: 1.6 },
  },
  options: { form: { label: 'Build', values: ['anteater', 'armadillo', 'pangolin', 'aardvark', 'glyptodont'] }, bands: { label: 'Bands of the shell', values: ['nine', 'six', 'three'] }, claws: { label: 'Claws of the hand', values: ['three', 'two'] }, pup: { label: 'Pup on its back', values: ['none', 'riding'] } },
  patterns: ['striped', 'vest', 'plain', 'banded'],
  colors: { coat: '#8d8074', dark: '#2b2320', light: '#e6dcc8', skin: '#c79f8a', shell: '#b59a78', seam: '#5f4a39', nose: '#2c2122', eyes: '#2a1810', earIn: '#b58877', claw: '#cfc09c', pink: '#d8677c', earth: '#b0744a' },
  breeds: {
    giant: { label: 'Giant anteater', about: 'Two metres, of which one is tail and most of the rest is nose. Thirty thousand ants a day.' },
    tamandua: { label: 'Tamandua', about: 'The one in the waistcoat. It climbs, holds on with its tail, and is smelt before it is seen.', size: 0.52, pattern: 'vest', body: { legs: 0.84, long: 0.94, head: 1.14, snout: 0.56, eyes: 1.3, ears: 1.4, brush: 0, fur: 0, tail: 1.05, claws: 0.9 }, colors: { coat: '#dcb878', dark: '#2a211c', light: '#f3dfb0', nose: '#4a3830', earIn: '#caa07e' }, manner: { tail: -6, curl: 26 } },
    silky: { label: 'Silky anteater', about: 'As big as a squirrel, as soft as a slipper, with two claws like sickles. It lives in blossom.', size: 0.25, pattern: 'plain', options: { claws: 'two' }, body: { legs: 0.86, long: 0.84, bulk: 1.2, head: 1.3, snout: 0.36, eyes: 1.7, ears: 0.7, brush: 0.05, fur: 0.5, neck: 0.85, tail: 1.05, claws: 1.1 }, colors: { coat: '#d6a656', dark: '#8a5a2c', light: '#f6e0a6', nose: '#d58f82', earIn: '#d8a284', claw: '#6b5340' }, manner: { tail: -8, curl: 34, tempo: 1.1 }, gaits: PATTER(AMBLE, 0.6, 1.1) },
    pup: { label: 'Pup', about: 'Rides on its mother so that its stripe lies on hers. Two noses, one animal, nothing to see here.', size: 0.4, body: { legs: 0.88, long: 0.86, head: 1.32, snout: 0.6, eyes: 1.6, ears: 1.35, brush: 0.55, fur: 0.6, claws: 0.7, tail: 0.85, bulk: 0.94 }, colors: { coat: '#a39689', light: '#f0e8d8' }, manner: { tempo: 1.2 } },
    armadillo: { label: 'Nine-banded armadillo', about: 'Always has four children, all the same. When it is startled it jumps, which is no help at all on a road.', size: 0.62, options: { form: 'armadillo' }, pattern: 'plain', body: { fur: 0 }, manner: { neck: -4, head: -6, tail: -4, graze: 40, bend: 50, tempo: 1.15, low: true }, gaits: SCUTTLE, clips: { ...SHUT, ...ROLLS } },
    ballroller: { label: 'Three-banded armadillo', about: 'The only one that shuts altogether. In three seconds it is a ball and has nothing more to say.', size: 0.42, options: { form: 'armadillo', bands: 'three' }, pattern: 'banded', body: { fur: 0, bulk: 1.12, long: 0.84, tail: 0.66, ears: 0.8, head: 1.08, snout: 0.8 }, colors: { shell: '#8d7a52', seam: '#4a3a26', light: '#d9c48c', skin: '#b08a6a' }, manner: { neck: -4, head: -6, tail: -2, graze: 40, bend: 50, tempo: 1.2, low: true }, gaits: PATTER(SCUTTLE, 0.72, 1.1), clips: { ...SHUT, ...ROLLS } },
    fairy: { label: 'Fairy armadillo', about: 'No longer than a hand, pink on top and white silk below. It swims through sand and is hardly ever met.', size: 0.2, options: { form: 'armadillo', bands: 'nine' }, pattern: 'plain', body: { fur: 1.6, bulk: 1.05, long: 0.94, legs: 0.8, ears: 0.5, tail: 0.6, snout: 0.62, eyes: 0.8, claws: 1.6, head: 1.05 }, colors: { coat: '#fbf3e6', skin: '#f6dfd2', shell: '#f3a9a4', seam: '#c9706e', light: '#ffe1d6', dark: '#d8c5b2', claw: '#f7d9c6', nose: '#e58e90' }, manner: { neck: -4, head: -6, tail: -4, graze: 40, bend: 50, tempo: 1.3, low: true }, gaits: PATTER(SCUTTLE, 0.55, 1.35), clips: { ...SHUT, ...ROLLS } },
    pangolin: { label: 'Pangolin', about: 'An artichoke that walks on its hind legs. Lions have tried it, and gone away with a toothache.', size: 0.72, options: { form: 'pangolin' }, pattern: 'plain', body: { fur: 0 }, colors: { shell: '#9a6f45', seam: '#4c3322', light: '#d6ac74', skin: '#d5b09a', coat: '#a98a72', dark: '#4a352a', earIn: '#c99a88', claw: '#d9c39a' }, manner: { neck: -2, head: -10, tail: 0, graze: 38, bend: 50, tempo: 1, low: true }, gaits: SCUTTLE, clips: { ...SCALY, ...ROLLS } },
    aardvark: { label: 'Aardvark', about: 'The first animal in the dictionary, and it looks as if somebody had drawn it from the descriptions of four others.', size: 1.05, options: { form: 'aardvark' }, pattern: 'plain', body: { fur: 0 }, colors: { coat: '#a88f7c', dark: '#54423a', light: '#dcc6b0', skin: '#d9ab98', pink: '#e09a92', earIn: '#d9a08e', nose: '#c98880', claw: '#8f8070' }, manner: { neck: 4, head: -16, tail: 0, graze: 48, bend: 60 }, clips: { CarryPup: null, RearUp: null, StandAndSpread: null } },
    glyptodont: { label: 'Glyptodont', about: 'An armadillo of the ice age, two tons of it, with a roof of a thousand tiles and a club for whoever knocks.', size: 2.9, options: { form: 'glyptodont' }, pattern: 'plain', body: { fur: 0 }, colors: { shell: '#a8946f', seam: '#5a4a35', light: '#d8c69a', skin: '#8d735c', coat: '#8d735c', claw: '#6a5a48', nose: '#3a2c28' }, manner: { neck: 0, head: -8, tail: 5, tailRun: 9, graze: 30, bend: 40, tempo: 0.6, low: true }, gaits: LUMBER, clips: ROOF },
  },
  jawOpen: 9,
  lidShut: 92,
  fur: null,
  channels: {
    claw: { kind: 'plastic', color: 'claw' }, nose: { kind: 'rubber', color: 'nose' }, hole: { kind: 'rubber', color: '#120c0c' }, tongue: { kind: 'skin', color: 'pink', ink: false }, whisker: { kind: 'plastic', color: 'light', ink: false }, stud: { kind: 'leather', color: 'shell' },
    seam: { kind: 'leather', color: 'seam' }, plate: { kind: 'leather', color: 'shell' }, plate2: { kind: 'leather', color: 'shell' }, earth: { kind: 'felt', color: 'earth' }, pup: { kind: 'fur', color: 'coat' }, pupDark: { kind: 'fur', color: 'dark' }, pupLight: { kind: 'fur', color: 'light' },
  },
  manner: { neck: 0, head: -8, tail: 0, tailRun: 4, curl: 0, wag: 4, wagRate: 0.25, graze: 48, bend: 60, low: false, tempo: 0.85 } as Manner,
  gaits: AMBLE,
  clips: tidied(CLIPS),
  skeleton(t) {
    const m = lookOf(t), s = quadruped(m.q), root = s.at[0], tip = m.at(1)[2], z = Math.max(tip - 0.075 * m.hs, m.at(0.05)[2]), y = m.at(0.86, -0.25)[1], back = s.j('Body');
    s.bone('Tongue', 'Jaw', [0, y, z]).bone('Tongue2', 'Tongue', [0, y, lerp(z, tip, 0.45)]);
    for (const [side, g] of [['Left', 1], ['Right', -1]] as const) { const p = s.j(side + 'Paw'); s.bone(side + 'Claw', side + 'Paw', [p[0], p[1] - 0.002, p[2] + 0.022]); void g; }
    s.bone('Ball', 'Body', back).bone('Stem', s.names[0], [0, root.y, root.z]).bone('Mound', 'Stem', [0, root.y - 0.012, root.z + 0.012]);
    // (`Saddle` is there to be stretched: it lifts the pup out of its mother)
    return s.bone('Saddle', 'Body', [0, back[1], back[2] - 0.03]).bone('Pup', 'Saddle', [0, back[1] + (t.options.pup === 'riding' && m.form === 'anteater' ? 0.094 : 0.01), back[2] - 0.03]);
  },
  flesh,
  paint,
  parts,
  fine: (_x, _y, z, k) => (z > k.j('Head')[2] ? 1.8 : 1),
  wear: WEAR,
});
