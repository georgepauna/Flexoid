import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { sweep } from '../../core/builder';
import { clamp, hash, hyp, lerp, smoothstep, TAU } from '../../core/math';
import { sheet } from '../../core/prims';
import { QUADRUPED } from '../clips/quadruped';
import { type Gait, stride } from '../gait';
import { curve, type Kit, type RingPoint, v3 } from '../kit';
import { AHEAD, also, type Band, carried, clip, crown, DEG, FORE, frameAt, fringe, hands, HIND, hoop, inside, leg, limbs, lips, neat, Now, once, pad, type Place, placed, reach, remember, ribbon, type Ring, rot, scoop, squat, stud, tidied, tidy, trunk, turned, UP, upright } from '../oddities';
import { cloud, edge, noise, type RGB, type Spot, spots, strokes } from '../paint';
import { type APose, blinks, hold, keys, ramp, wave } from '../pose';
import { quadruped, type QuadJoints, shaped, type V3 } from '../skel';
import { type AnimalClip, type ClipContext, registerSpecies, type Traits, type WearDef } from '../types';
import { buckle } from '../wear';

/** As it crawls, which it hates: long arms bent under it, a back that slopes down to nothing much. One unit is 0.72 m. */
const SLOTH: QuadJoints = {
  body: [0.3, 0], loin: [0.29, -0.1], hips: [0.27, -0.185], chest: [0.325, 0.105],
  neck: [[0.345, 0.185], [0.37, 0.235]], head: [0.4, 0.282], jaw: [0.368, 0.306],
  tail: [[0.262, -0.262], [0.24, -0.298]],
  fore: { x: 0.088, blade: [0.4, 0.12], shoulder: [0.34, 0.165], elbow: [0.215, 0.055], wrist: [0.068, 0.172], ball: [0.022, 0.232] },
  hind: { x: 0.08, hip: [0.25, -0.185], knee: [0.165, -0.09], hock: [0.06, -0.215], ball: [0.022, -0.155] },
};
/** A cushion with a head as broad as itself. */
const KOALA: QuadJoints = {
  body: [0.29, 0], loin: [0.287, -0.1], hips: [0.27, -0.185], chest: [0.31, 0.1],
  neck: [[0.335, 0.165], [0.36, 0.2]], head: [0.395, 0.242], jaw: [0.35, 0.285],
  tail: [[0.26, -0.27], [0.24, -0.295]],
  fore: { x: 0.09, blade: [0.37, 0.1], shoulder: [0.31, 0.15], elbow: [0.2, 0.075], wrist: [0.07, 0.165], ball: [0.022, 0.215] },
  hind: { x: 0.09, hip: [0.24, -0.18], knee: [0.16, -0.095], hock: [0.062, -0.215], ball: [0.022, -0.158] },
};
/** A loaf that digs. */
const WOMBAT: QuadJoints = {
  body: [0.24, 0], loin: [0.247, -0.12], hips: [0.235, -0.22], chest: [0.237, 0.12],
  neck: [[0.25, 0.2], [0.262, 0.245]], head: [0.272, 0.29], jaw: [0.228, 0.338],
  tail: [[0.24, -0.325], [0.222, -0.345]],
  fore: { x: 0.095, blade: [0.3, 0.15], shoulder: [0.205, 0.175], elbow: [0.138, 0.13], wrist: [0.06, 0.158], ball: [0.02, 0.195] },
  hind: { x: 0.095, hip: [0.2, -0.21], knee: [0.135, -0.135], hock: [0.055, -0.235], ball: [0.02, -0.182] },
};
/** Two eyes, and just enough animal to move them about. */
const LORIS: QuadJoints = {
  body: [0.262, 0], loin: [0.268, -0.09], hips: [0.25, -0.17], chest: [0.268, 0.09],
  neck: [[0.286, 0.15], [0.308, 0.186]], head: [0.338, 0.226], jaw: [0.308, 0.262],
  tail: [[0.238, -0.23], [0.22, -0.25]],
  fore: { x: 0.07, blade: [0.32, 0.09], shoulder: [0.25, 0.135], elbow: [0.16, 0.05], wrist: [0.05, 0.15], ball: [0.02, 0.185] },
  hind: { x: 0.07, hip: [0.23, -0.165], knee: [0.16, -0.055], hock: [0.052, -0.19], ball: [0.02, -0.14] },
};
const FORMS = {
  sloth: { q: SLOTH, hs: 1.3, eye: [0.0325, 0.0085, 0.0735] as V3, ear: [[0.06, 0.012, -0.004], [0.07, 0.022, -0.014]] as V3[] },
  koala: { q: KOALA, hs: 1.34, eye: [0.048, 0.02, 0.085] as V3, ear: [[0.058, 0.04, -0.004], [0.128, 0.084, -0.012]] as V3[] },
  wombat: { q: WOMBAT, hs: 1.12, eye: [0.0535, 0.02, 0.098] as V3, ear: [[0.046, 0.052, 0.006], [0.074, 0.104, -0.006]] as V3[] },
  loris: { q: LORIS, hs: 1.34, eye: [0.0315, 0.009, 0.056] as V3, ear: [[0.054, 0.024, -0.008], [0.077, 0.046, -0.016]] as V3[] },
};
type Form = keyof typeof FORMS;
interface Look { form: Form; q: QuadJoints; hs: number; h: Place; eye: V3 }
const lookOf = once((t: Traits): Look => {
  const form = (t.options.form as Form) in FORMS ? (t.options.form as Form) : 'sloth', F = FORMS[form], b = t.body, hs = F.hs * b.head * (1 + 0.14 * t.toon), j = { ...limbs(F.q, b.arms, b.legs), ...(b.tail > 3 ? { tail: [[0.205, -0.33], [0.075, -0.62]] as [number, number][] } : {}) }, h0 = placed([0, ...j.head], 1);
  const q = shaped({ ...j, eye: h0(...F.eye), ear: F.ear.map((e) => h0(...e)) }, { trunk: b.long, neck: b.neck, head: hs, wide: 0.6 + 0.4 * b.bulk, tail: b.tail > 3 ? b.tail / 5 : b.tail });
  return { form, q, hs, h: placed([0, ...q.head], hs), eye: q.eye! };
});
/** How far under its body the branch is that it hangs from, in units, and how thick that is; what is only there in some clips is kept inside it, this many times as small. */
const GRIP = 0.285, BOUGH = 0.034, TINY = 40;

interface Build { cell: number; blade: [number, number]; bands: (w: number) => Band[]; neck: V3[]; head: V3; fore: (w: number, u: number) => Ring[]; hind: (w: number, u: number) => Ring[] }
const BUILDS: Record<Form, Build> = {
  sloth: {
    cell: 0.0118, blade: [0.034, 0.052], neck: [[0.07, 0.066, 0.075], [0.055, 0.05, 0.057]], head: [0.05, 0.048, 0.05],
    bands: (w) => [['Hips', -0.085, 0.02, 0.06, 0.06 * w], ['Hips', -0.04, 0.085, 0.1, 0.108 * w], ['Loin', 0, 0.103, 0.128 * w, 0.135 * w], ['Body', 0, 0.106, 0.138 * w, 0.14 * w], ['Chest', 0, 0.098, 0.132 * w, 0.125 * w], ['Chest', 0.07, 0.07, 0.092 * w, 0.086 * w]],
    fore: (w, u) => [['UpperArm', 'Forearm', 0, [0.046 * u, 0.054]], ['UpperArm', 'Forearm', 0.6, [0.037 * u, 0.042]], ['Forearm', 'Hand', 0, [0.037 * u, 0.039]], ['Forearm', 'Hand', 0.5, [0.039 * u, 0.041]], ['Forearm', 'Hand', 1, [0.029 * u, 0.03]], ['Hand', 'Paw', 0.6, [0.025, 0.022]], ['Hand', 'Paw', 1, [0.0235, 0.017], 0, 0.001, 0.006]],
    hind: (w, u) => [['Thigh', 'Shin', 0, [0.05 * w, 0.066], -0.01, 0.01], ['Thigh', 'Shin', 0.6, [0.046 * w, 0.053]], ['Shin', 'Foot', 0, [0.037 * u, 0.042]], ['Shin', 'Foot', 0.6, [0.032 * u, 0.034]], ['Foot', 'Toe', 0, [0.028 * u, 0.028]], ['Foot', 'Toe', 1, [0.0235, 0.017], 0, 0.001, 0.006]],
  },
  koala: {
    cell: 0.0122, blade: [0.036, 0.055], neck: [[0.092, 0.08, 0.085], [0.078, 0.066, 0.07]], head: [0.07, 0.06, 0.06],
    bands: (w) => [['Hips', -0.08, 0.03, 0.08, 0.078 * w], ['Hips', -0.035, 0.1, 0.125, 0.128 * w], ['Loin', 0, 0.115, 0.14 * w, 0.146 * w], ['Body', 0, 0.112, 0.14 * w, 0.142 * w], ['Chest', 0, 0.1, 0.125 * w, 0.128 * w], ['Chest', 0.06, 0.075, 0.092 * w, 0.092 * w]],
    fore: (w, u) => [['UpperArm', 'Forearm', 0, [0.05 * u, 0.058]], ['UpperArm', 'Forearm', 0.6, [0.041 * u, 0.045]], ['Forearm', 'Hand', 0, [0.039 * u, 0.042]], ['Forearm', 'Hand', 0.6, [0.034 * u, 0.036]], ['Hand', 'Paw', 0.4, [0.03, 0.026]], ['Hand', 'Paw', 1, [0.029, 0.019], 0, 0.003, 0.004]],
    hind: (w, u) => [['Thigh', 'Shin', 0, [0.056 * w, 0.078], -0.012, 0.01], ['Thigh', 'Shin', 0.6, [0.052 * w, 0.06]], ['Shin', 'Foot', 0, [0.041 * u, 0.046]], ['Shin', 'Foot', 0.6, [0.034 * u, 0.036]], ['Foot', 'Toe', 0, [0.031 * u, 0.031]], ['Foot', 'Toe', 1, [0.029, 0.019], 0, 0.003, 0.004]],
  },
  wombat: {
    cell: 0.0128, blade: [0.038, 0.06], neck: [[0.112, 0.09, 0.1], [0.095, 0.075, 0.082]], head: [0.078, 0.064, 0.066],
    bands: (w) => [['Hips', -0.1, 0.03, 0.07, 0.082 * w], ['Hips', -0.05, 0.096, 0.112, 0.133 * w], ['Loin', 0, 0.112, 0.134 * w, 0.153 * w], ['Body', 0, 0.117, 0.138 * w, 0.158 * w], ['Chest', 0, 0.112, 0.128 * w, 0.147 * w], ['Chest', 0.08, 0.09, 0.09 * w, 0.112 * w]],
    fore: (w, u) => [['UpperArm', 'Forearm', 0, [0.052 * w, 0.06], 0, 0, -0.01], ['Forearm', 'Hand', 0, [0.043 * u, 0.047]], ['Forearm', 'Hand', 0.7, [0.036 * u, 0.038]], ['Hand', 'Paw', 0.5, [0.033, 0.028]], ['Hand', 'Paw', 1, [0.034, 0.019], 0, 0.003, 0.008]],
    hind: (w, u) => [['Thigh', 'Shin', 0, [0.055 * w, 0.082], -0.012, 0.016], ['Thigh', 'Shin', 0.6, [0.054 * w, 0.064]], ['Shin', 'Foot', 0, [0.043 * u, 0.048]], ['Shin', 'Foot', 0.65, [0.036 * u, 0.038]], ['Foot', 'Toe', 0, [0.033 * u, 0.033]], ['Foot', 'Toe', 1, [0.032, 0.018], 0, 0.002, 0.008]],
  },
  loris: {
    cell: 0.0112, blade: [0.028, 0.042], neck: [[0.07, 0.064, 0.068], [0.058, 0.052, 0.055]], head: [0.05, 0.048, 0.049],
    bands: (w) => [['Hips', -0.07, 0.03, 0.055, 0.06 * w], ['Hips', -0.03, 0.082, 0.092, 0.095 * w], ['Loin', 0, 0.09, 0.104 * w, 0.104 * w], ['Body', 0, 0.088, 0.106 * w, 0.104 * w], ['Chest', 0, 0.084, 0.1 * w, 0.096 * w], ['Chest', 0.055, 0.062, 0.076 * w, 0.072 * w]],
    fore: (w, u) => [['UpperArm', 'Forearm', 0, [0.036 * u, 0.042]], ['UpperArm', 'Forearm', 0.6, [0.03 * u, 0.033]], ['Forearm', 'Hand', 0, [0.0285 * u, 0.03]], ['Forearm', 'Hand', 0.6, [0.024 * u, 0.025]], ['Hand', 'Paw', 0.3, [0.0185, 0.0165]], ['Hand', 'Paw', 1, [0.0205, 0.0135], 0, -0.002, 0.004]],
    hind: (w, u) => [['Thigh', 'Shin', 0, [0.042 * w, 0.056], -0.006, 0.008], ['Thigh', 'Shin', 0.6, [0.037 * u, 0.042]], ['Shin', 'Foot', 0, [0.0295 * u, 0.033]], ['Shin', 'Foot', 0.6, [0.0245 * u, 0.026]], ['Foot', 'Toe', 0, [0.0195, 0.0195]], ['Foot', 'Toe', 1, [0.0205, 0.0135], 0, -0.002, 0.004]],
  },
};

// ---- four heads ------------------------------------------------------------------------------------------------------------------------------------
/** The slit of the mouth, and how it goes on over the cheek: a smile nobody has asked it to stop. */
const smileOf = (m: Look, snout: number): { corner: V3; tip: V3; sag: number; gap: number; line: V3[]; lip: V3[] } => ({
  sloth: { corner: m.h(0, -0.018, 0.04), tip: m.h(0, -0.03, 0.052 + 0.047 * snout), sag: 0.007 * m.hs, gap: 0.004 * m.hs, lip: [m.h(0, -0.0295, 0.055 + 0.043 * snout), m.h(0.018, -0.0285, 0.048 + 0.042 * snout), m.h(0.031, -0.0255, 0.043 + 0.025 * snout)], line: [m.h(0.041, -0.0205, 0.054), m.h(0.05, -0.0105, 0.045), m.h(0.056, 0.0015, 0.036)] },
  koala: { corner: m.h(0, -0.047, 0.072), tip: m.h(0, -0.054, 0.13), sag: 0.003 * m.hs, gap: 0.004 * m.hs, lip: [m.h(0, -0.053, 0.128), m.h(0.018, -0.053, 0.118)], line: [m.h(0.03, -0.052, 0.092), m.h(0.037, -0.047, 0.084), m.h(0.043, -0.04, 0.08)] },
  wombat: { corner: m.h(0, -0.042, 0.092), tip: m.h(0, -0.047, 0.17), sag: 0.002 * m.hs, gap: 0.005 * m.hs, lip: [m.h(0, -0.047, 0.158), m.h(0.022, -0.047, 0.15)], line: [m.h(0.036, -0.047, 0.128), m.h(0.045, -0.043, 0.115), m.h(0.051, -0.036, 0.103)] },
  loris: { corner: m.h(0, -0.029, 0.06), tip: m.h(0, -0.0335, 0.1), sag: 0.003 * m.hs, gap: 0.0036 * m.hs, lip: [m.h(0, -0.033, 0.095), m.h(0.009, -0.0325, 0.086)], line: [m.h(0.016, -0.031, 0.074), m.h(0.021, -0.028, 0.068), m.h(0.025, -0.0235, 0.063)] },
})[m.form];
function head(k: Kit, m: Look): void {
  const f = k.flesh, { h, hs, form } = m, S = (...r: number[]) => r.map((v) => v * hs) as V3, sn = k.b('snout'), ck = k.b('cheeks'), T = (part: string, key: [y: number, z: number, x: number, up: number, low?: number][], join: number, bones = ['Head']) => f.tube({ part, bones, k: join * hs, cap: 0.85, keys: key.map(([y, z, x, up, low]) => ({ p: h(0, y, z), r: S(x, up, low ?? up) })) });
  if (form === 'sloth') {
    T('head', [[0.01, -0.012, 0.06, 0.056], [0.01, 0.022, 0.064, 0.058], [0.003, 0.048, 0.054, 0.05]], 0.022);
    T('snout', [[-0.012, 0.052, 0.038, 0.031], [-0.0155, 0.06 + 0.02 * sn, 0.03, 0.0245], [-0.0165, 0.062 + 0.031 * sn, 0.024, 0.019]], 0.018);
    f.both(() => { f.ball({ part: 'cheek', bone: 'Head', at: h(0.04 * ck, -0.014, 0.036), r: S(0.022 * ck, 0.025, 0.027), k: 0.016 * hs }); f.ball({ part: 'head', bone: 'Head', at: h(0.031, 0.03, 0.058), r: S(0.022, 0.012, 0.014), k: 0.012 * hs }); });
    f.limb('jaw', 0.016 * hs, () => T('jaw', [[-0.034, 0.014, 0.04, 0.024], [-0.037, 0.05, 0.032, 0.019], [-0.037, 0.058 + 0.02 * sn, 0.0225, 0.014]], 0.016, ['Jaw']));
  } else if (form === 'koala') {
    T('head', [[0.006, -0.014, 0.08, 0.074], [0.004, 0.034, 0.084, 0.072], [-0.006, 0.072, 0.064, 0.054]], 0.03);
    T('snout', [[-0.022, 0.082, 0.042, 0.036], [-0.027, 0.102, 0.034, 0.028]], 0.02);
    f.both(() => { f.ball({ part: 'cheek', bone: 'Head', at: h(0.054 * ck, -0.024, 0.04), r: S(0.034 * ck, 0.036, 0.036), k: 0.024 * hs }); f.ball({ part: 'head', bone: 'Head', at: h(0.044, 0.037, 0.074), r: S(0.024, 0.013, 0.016), k: 0.012 * hs }); });
    f.limb('jaw', 0.018 * hs, () => T('jaw', [[-0.056, 0.026, 0.045, 0.022], [-0.061, 0.08, 0.034, 0.018], [-0.061, 0.1, 0.024, 0.014]], 0.016, ['Jaw']));
  } else if (form === 'wombat') {
    T('head', [[0.008, -0.012, 0.079, 0.066], [0.004, 0.05, 0.078, 0.06], [-0.006, 0.102, 0.062, 0.05], [-0.01, 0.108 + 0.026 * sn, 0.05, 0.04]], 0.03);
    f.both(() => { f.ball({ part: 'cheek', bone: 'Head', at: h(0.054 * ck, -0.022, 0.05), r: S(0.032 * ck, 0.038, 0.046), k: 0.026 * hs }); f.ball({ part: 'head', bone: 'Head', at: h(0.047, 0.034, 0.088), r: S(0.02, 0.012, 0.022), k: 0.013 * hs }); f.ball({ part: 'snout', bone: 'Head', at: h(0.022, -0.022, 0.136 + 0.02 * sn), r: S(0.024, 0.021, 0.018), k: 0.012 * hs }); });
    f.limb('jaw', 0.02 * hs, () => T('jaw', [[-0.05, 0.03, 0.054, 0.028], [-0.055, 0.1, 0.042, 0.02], [-0.054, 0.134, 0.03, 0.016]], 0.018, ['Jaw']));
  } else {
    T('head', [[0.006, -0.012, 0.059, 0.057], [0.006, 0.026, 0.061, 0.054], [-0.004, 0.052, 0.046, 0.043]], 0.024);
    T('snout', [[-0.016, 0.06, 0.023, 0.021], [-0.019, 0.066 + 0.018 * sn, 0.0155, 0.0135], [-0.0195, 0.066 + 0.026 * sn, 0.011, 0.01]], 0.015);
    f.both(() => f.ball({ part: 'cheek', bone: 'Head', at: h(0.031 * ck, -0.02, 0.036), r: S(0.02 * ck, 0.02, 0.024), k: 0.016 * hs }));
    f.limb('jaw', 0.013 * hs, () => T('jaw', [[-0.034, 0.016, 0.031, 0.018], [-0.038, 0.055, 0.021, 0.013], [-0.036, 0.074, 0.0125, 0.009]], 0.013, ['Jaw']));
  }
  const r = eyeR(form) * hs * k.b('eyes');
  f.both(() => f.dig({ cut: 'socket', at: m.eye, r: r * 0.96, k: 0.005 * hs }));
  const g = smileOf(m, sn);
  f.mouth({ corner: g.corner, tip: g.tip, open: 9, gap: g.gap, sag: g.sag });
  f.both(() => f.crease(g.line, 0.005 * hs, 0.0032 * hs));
}
/** How far a point is from a line drawn on the face, both seen from the front. */
const along2 = (x: number, y: number, l: [number, number][]): number => l.slice(1).reduce((m, [bx, by], i) => { const [ax, ay] = l[i], dx = bx - ax, dy = by - ay, f = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1); return Math.min(m, Math.hypot(x - ax - f * dx, y - ay - f * dy)); }, 9);
const eyeR = (form: Form): number => ({ sloth: 0.0132, koala: 0.0122, wombat: 0.0105, loris: 0.0255 })[form];

// ---- four coats ------------------------------------------------------------------------------------------------------------------------------------
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const m = lookOf(t), { form, hs, q } = m, pat = t.pattern, seed = t.seed, H = m.h(0, 0, 0), hx = Math.abs(p.x) / hs, hy = (p.y - H[1]) / hs, hz = (p.z - H[2]) / hs, leg = p.part === 'foreleg' || p.part === 'hindleg' || p.part === 'foot', face = p.part === 'head' || p.part === 'jaw' || p.part === 'cheek' || p.part === 'snout', lock = p.on === 'lock', thin = noise(p.x, p.y, p.z, 0.045, 21), sn = t.body.snout ?? 1;
  const eye = hyp(hx - (m.eye[0]) / hs, hy - (m.eye[1] - H[1]) / hs, hz - (m.eye[2] - H[2]) / hs), W = (at: V3, r: V3) => 1 - hyp((hx - at[0]) / r[0], (hy - at[1]) / r[1], (hz - at[2]) / r[2]);
  p.set(c.coat);
  if (p.cut === 'mouth') lips(p, { ...smileOf(m, sn), open: 9 });
  if (p.cut === 'mouth') return;
  const under = p.under(-40 + 20 * thin, 26);
  if (form === 'sloth') {
    // hair as long as a hand in every shade of a dead leaf
    p.mix(c.dark, 0.5 * edge(cloud(p.x, p.y, p.z, 0.12, seed + 2), 0.53, 0.12)).mix(c.light, 0.45 * edge(cloud(p.x, p.y, p.z, 0.1, seed + 9), 0.57, 0.1));
    if (pat === 'maned' && (p.part === 'neck' || (p.part === 'trunk' && p.z > q.chest[1] - 0.06) || p.part === 'foreleg')) p.mix(c.mane, edge(p.z - (p.part === 'foreleg' ? 0.02 - 9 * Math.max(0, p.y - q.fore.elbow[0] - 0.04) * 0 : q.chest[1]) + 0.05 * fringe(p, 14, 3) + (p.part === 'foreleg' ? (p.y - q.fore.elbow[0] - 0.06) : 0), 0.0, 0.03));
    if (pat === 'patched' && p.part === 'trunk') { const d = hyp(p.x / 0.062, (p.z - 0.035) / 0.088) + 0.35 * (cloud(p.x, p.y, p.z, 0.03, 5) - 0.5); if (p.round > 0) p.mix(c.patch, 1 - edge(d, 0.95, 0.12)).mix(c.dark, 0.95 * (1 - edge(Math.abs(p.x) + 0.006 * (thin - 0.5), 0.0085, 0.006)) * (1 - edge(d, 0.9, 0.2))).mix(c.dark, 0.6 * (1 - edge(Math.abs(d - 1.02), 0.05, 0.05))); }
    // what grows in it when nobody combs it and it rains every day
    if (pat !== 'blond') { const green = (pat === 'mossy' ? 0.62 : 0.26) * edge(cloud(p.x, p.y, p.z, 0.11, seed + 31) + 0.16 * p.ny + (lock ? 0.05 : 0), 0.52, 0.16) * (face ? 0.35 : 1); p.mix(c.algae, green * 0.72).mix(c.moss, green * 0.4 * edge(noise(p.x, p.y, p.z, 0.02, 7), 0.6, 0.1)); }
    if ((face || p.part === 'neck') && !p.on) {
      const mask = pat === 'blond' ? 0.55 * edge(W([0, -0.002, 0.06], [0.06, 0.05, 0.06]), 0.1, 0.2) : edge(W([0, 0.002, 0.058], [0.068, 0.05, 0.056]) + 0.22 * (noise(p.x, p.y, p.z, 0.012, 3) - 0.5), 0.06, 0.1);
      p.mix(c.mask, mask);
      if (pat !== 'blond') {
        // the bandit's stripe, running down from the eye as if it had been crying since the ice age
const d = along2(hx, hy, [[0.024, 0.012], [0.038, 0.006], [0.056, -0.012], [0.062, -0.03]]);
        p.mix(c.dark, 0.95 * (1 - edge(d + 0.006 * (noise(p.x, p.y, p.z, 0.01, 4) - 0.5), lerp(0.0165, 0.0075, smoothstep(0.034, 0.062, hx)), 0.004)) * edge(hz, 0.004, 0.01));
        p.mix(c.dark, 0.6 * edge(hy - 0.03 + 0.012 * noise(p.x, p.y, p.z, 0.01, 6), 0.004, 0.012) * edge(hz, 0.02, 0.03));
      }
      p.mix(c.nose, 0.6 * edge(W([0, -0.013, 0.066 + 0.033 * sn], [0.0235, 0.02, 0.02]), 0.05, 0.3));
    }
  } else if (form === 'koala') {
    p.mix(c.dark, 0.35 * edge(cloud(p.x, p.y, p.z, 0.14, seed + 2), 0.55, 0.1) + (p.part === 'trunk' ? 0.3 * edge(p.round, 40, 40) : 0));
    p.mix(c.light, 0.95 * (face ? edge(-hy - 0.036 + 0.02 * thin + 0.3 * Math.max(0, 0.03 - hz), 0.004, 0.018) : p.part === 'neck' || p.part === 'trunk' ? edge(-p.round + 36 * (thin - 0.5) + 60 * clamp((p.z - 0.05) * 5, -0.6, 0.6), 34, 18) : 0));
    if (leg) p.mix(c.light, 0.6 * edge(-p.nx * p.side, 0.3, 0.3)).mix(c.dark, 0.3 * (1 - edge(p.y, 0.05, 0.04)));
    if (p.part === 'trunk' && p.z < q.hips[1] - 0.02) p.mix(c.light, 0.85 * spots(p, 0.05, 0.3, 5, 0.1) * edge(-p.z + q.hips[1], 0.05, 0.05));
    if (face && !p.on) p.mix(c.light, 0.35 * (1 - edge(eye, 0.024, 0.008))).mix(c.pink, 0.6 * edge(W([0, -0.043, 0.128], [0.02, 0.013, 0.02]), 0.1, 0.3));
  } else if (form === 'wombat') {
    p.mix(c.dark, 0.45 * edge(cloud(p.x, p.y, p.z, 0.15, seed + 2), 0.52, 0.12)).mix(c.light, 0.3 * edge(cloud(p.x, p.y, p.z, 0.1, seed + 9), 0.6, 0.1)).mix(c.light, 0.5 * under * (leg ? 0 : 1));
    if (leg) p.mix(c.dark, 0.65 * (1 - edge(p.y + 0.02 * thin, 0.08, 0.05)));
    if (face && !p.on) p.mix(c.dark, 0.45 * edge(W([0, 0.004, 0.17], [0.05, 0.045, 0.06]), 0.05, 0.4)).mix(c.light, 0.45 * (1 - edge(Math.abs(eye - 0.021), 0.004, 0.006)));
  } else {
    p.mix(c.light, 0.85 * under * (leg ? 0 : 1)).mix(c.light, leg ? 0.5 * edge(-p.nx * p.side, 0.2, 0.3) : 0).mix(c.dark, 0.25 * edge(cloud(p.x, p.y, p.z, 0.09, seed + 2), 0.56, 0.1));
    // a stripe down the back that forks over the head and runs into the eyes
    if (p.part === 'trunk' || p.part === 'neck') p.mix(c.dark, 0.9 * (1 - edge(Math.abs(p.x) + 0.008 * (thin - 0.5), 0.0145, 0.008)) * (p.round > 0 ? 1 : 0));
    if (face && !p.on) {
      p.mix(c.light, 0.8 * edge(hz, 0.03, 0.03)).mix(c.light, (1 - edge(hx, 0.0085, 0.004)) * edge(hz, 0.02, 0.02));
      p.mix(c.dark, 0.92 * (1 - edge(eye * (hy > 0.012 && hx > 0.02 ? 0.86 : 1), 0.0355 + 0.004 * thin, 0.005)) * edge(hx, 0.0075, 0.003));
      const up = p.from([m.h(0.028, 0.034, 0.045), m.h(0.022, 0.054, 0.022), m.h(0.008, 0.063, -0.012), m.h(0, 0.062, -0.04)], true) / hs;
      p.mix(c.dark, 0.9 * (1 - edge(up, 0.0105, 0.005)));
      p.mix(c.pink, 0.6 * edge(W([0, -0.018, 0.09], [0.012, 0.012, 0.016]), 0.1, 0.4));
    }
  }
  if (p.on === 'ear') p.mix(form === 'koala' ? c.light : c.dark, form === 'koala' ? 0.25 : 0.35);
  if (p.on === 'earIn') p.set(c.earIn).mix(c.dark, form === 'sloth' ? 0.55 : 0).mix(c.light, form === 'koala' ? 0.5 * edge(cloud(p.x, p.y, p.z, 0.03, 4), 0.5, 0.2) : 0);
  // the pen: long strands on the one, short fur on the others
  const L = form === 'sloth' ? 0.1 * (0.6 + 0.4 * (t.body.fur ?? 1)) : form === 'loris' ? 0.026 : 0.04, G = form === 'sloth' ? 0.013 : form === 'loris' ? 0.009 : 0.0115, few = face && !p.on ? 0.45 : 1, len = face && !p.on ? L * 0.35 : L;
  if (!p.on || lock) p.mix(c.dark, 0.5 * strokes(p, len, G, 0.42, 1) * few).mix(c.light, 0.36 * strokes(p, len * 0.9, G * 1.05, 0.3, 6) * few);
  if (form === 'sloth' && pat !== 'blond' && !face) p.mix(c.algae, 0.45 * strokes(p, L, G * 1.2, pat === 'mossy' ? 0.3 : 0.12, 12));
  // the smile, drawn on over the cheek
  if (face && !p.on) { const g = smileOf(m, sn); p.mix(c.dark, 0.95 * (1 - edge(p.from([...g.lip, ...g.line], true) / hs, 0.0026, 0.0016))); }
}

// ---- what is not skin ------------------------------------------------------------------------------------------------------------------------------
/** A leaf that hangs from a place. */
const leafy = (k: Kit, at: Vector3, dir: Vector3, len: number, skin: Skin, sink = 'leaf'): void => k.lock(at, dir, { len, wide: len * 0.24, thick: 0.13, droop: 0.22, belly: 0.42, sink, skin, points: 5 });
function parts(k: Kit): void {
  const m = lookOf(k.traits), { form, h, hs } = m, sn = k.b('snout'), skull = k.on('Head'), jaw = k.on('Jaw'), fur = k.b('fur'), er = eyeR(form) * hs * k.b('eyes');
  k.eye({ at: m.eye, r: er, ...({ sloth: { dir: [0.45, 0.02, 1], iris: 0.92, pupil: 0.5, lid: 26, slant: 12 }, koala: { dir: [0.55, 0, 1], iris: 0.78, pupil: 0.45, lid: 22, slant: 4, shape: 'slit' }, wombat: { dir: [0.75, 0.05, 1], iris: 0.95, pupil: 0.5, lid: 20, slant: 6 }, loris: { dir: [0.34, 0.05, 1], iris: 0.86, pupil: 0.56, lid: 8, slant: 4, rim: 0.12, glint: 0.3 } } as const)[form], dir: ({ sloth: [0.45, 0.02, 1], koala: [0.55, 0, 1], wombat: [0.75, 0.05, 1], loris: [0.34, 0.05, 1] } as Record<Form, V3>)[form] });
  // noses: a button, a spoon, a square of rubber, a drop
  if (form === 'sloth') k.bead('nose', h(0, -0.0065, 0.067 + 0.035 * sn), [0.0205 * hs, 0.0125 * hs, 0.0085 * hs], skull, { warp: (p) => void (p.y -= 0.25 * p.x * p.x), turn: [-12, 0, 0] });
  else if (form === 'koala') k.bead('nose', h(0, -0.0085, 0.11), [0.0265 * hs, 0.0375 * hs, 0.018 * hs], skull, { rows: 12, cols: 18, turn: [-14, 0, 0], warp: (p) => void (p.x *= 1 + 0.18 * p.y * -1) });
  else if (form === 'wombat') k.bead('nose', h(0, 0.008, 0.144 + 0.026 * sn), [0.0315 * hs, 0.0205 * hs, 0.013 * hs], skull, { rows: 10, cols: 16, turn: [-22, 0, 0], warp: (p) => void (p.y -= 0.22 * p.x * p.x) });
  else k.bead('nose', h(0, -0.0145, 0.076 + 0.024 * sn), [0.0085 * hs, 0.0062 * hs, 0.0055 * hs], skull);
  const slits = ({ sloth: h(0.0078, -0.0105, 0.0752 + 0.035 * sn), koala: h(0.0125, -0.034, 0.122), wombat: h(0.0135, 0.002, 0.155 + 0.026 * sn), loris: h(0.0036, -0.0165, 0.081 + 0.024 * sn) } as Record<Form, V3>)[form], sr = ({ sloth: 0.0032, koala: 0.0046, wombat: 0.0052, loris: 0.0016 } as Record<Form, number>)[form] * hs;
  k.sides((s) => k.bead('pupil', [slits[0] * s, slits[1], slits[2]], [sr * 1.2, sr, sr * 0.8], skull, { rows: 5, cols: 8 }));
  const e = m.q.ear!, big = k.b('ears'), r = v3(e[0]), d = v3(e[1]).sub(r), E = (f: number): V3 => r.clone().addScaledVector(d, f * big).toArray() as V3, wide = { sloth: 0.013, koala: 0.05, wombat: 0.026, loris: 0.019 }[form];
  k.ear({ line: [E(-0.2), E(0.45), E(1)], face: form === 'koala' ? [0.25, -0.05, 1] : [0.5, 0.05, 1], wide: (v) => wide * hs * big * Math.pow(Math.sin(Math.PI * (form === 'wombat' ? 0.26 + 0.7 * v : 0.2 + 0.72 * v)), 0.5), cup: form === 'koala' ? 0.4 : 0.6, thick: (form === 'koala' ? 0.015 : 0.007) * hs});
  // (saucers with the stuffing coming out)
  if (form === 'koala') k.sides((s, side) => {
    const c = new Vector3(...E(0.52)), R = 0.044 * hs * big;
    for (let i = 0; i < 46; i++) {
      const g = -150 + 230 * hash(i * 3.3 + s), f = i % 3 ? 0.92 : 0.25 + 0.6 * hash(i * 7.7), q = g * DEG, a = new Vector3((c.x + Math.cos(q) * R * f) * s, c.y + Math.sin(q) * R * f, c.z + 0.012 * hs * f + 0.004);
      k.lock(a, new Vector3(s * Math.cos(q), Math.sin(q) - 0.45, 0.35 + 0.5 * (1 - f)), { len: 0.03 * hs * big * (0.7 + 0.6 * hash(i)), wide: 0.008 * hs, droop: 0.25, sink: 'tuft', skin: k.on(side + 'Ear') });
    }
  });
  k.bead('tongue', h(0, ({ sloth: -0.031, koala: -0.057, wombat: -0.052, loris: -0.0335 })[form], ({ sloth: 0.058, koala: 0.082, wombat: 0.112, loris: 0.06 })[form]), [0.013 * hs, 0.004 * hs, 0.022 * hs], jaw, { rows: 6, cols: 10 });
  if (form === 'sloth') { k.sides((s) => { const z = 0.044 + 0.022 * sn; k.spike('tooth', [h(0.016 * s, -0.02, z), h(0.0165 * s, -0.0285, z + 0.002)], 0.0032 * hs, skull, { steps: 2, cols: 6 }); k.spike('tooth', [h(0.0135 * s, -0.036, z + 0.003), h(0.014 * s, -0.0275, z + 0.004)], 0.003 * hs, jaw, { steps: 2, cols: 6 }); }); }
  if (form === 'wombat' || form === 'koala') { const z = form === 'wombat' ? 0.148 : 0.088, y = form === 'wombat' ? -0.034 : -0.042; k.sides((s) => { k.spike('tooth', [h(0.0055 * s, y, z), h(0.0055 * s, y - 0.015, z + 0.003)], 0.0052 * hs, skull, { steps: 2, cols: 7, tip: 0.7 }); k.spike('tooth', [h(0.005 * s, y - 0.026, z), h(0.005 * s, y - 0.012, z + 0.001)], 0.0048 * hs, jaw, { steps: 2, cols: 7, tip: 0.7 }); }); }

  // what they hold on with
  for (const [foot, fore] of [['Paw', true], ['Toe', false]] as const) {
    const [x, , z] = k.j('Left' + foot), cw = k.b('claws');
    if (form === 'sloth') {
      const n = fore && k.opt('claws') === 'two' ? 2 : 3, gap = n === 2 ? 0.017 : 0.0145;
      k.sides((s, side) => { for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * gap; k.spike('claw', [[x * s + o, 0.022, z + 0.006], [x * s + o * 1.15, 0.036, z + 0.006 + 0.036 * cw], [x * s + o * 1.2, 0.034, z + 0.006 + 0.072 * cw], [x * s + o * 1.2, 0.008, z + 0.006 + 0.1 * cw]], 0.0088, k.on(side + foot), { tip: 0.16, cols: 8, steps: 8 }); } });
    } else if (form !== 'loris') {
      const w = form === 'koala' ? 0.022 : 0.026, l = form === 'koala' ? 0.03 : 0.036;
      k.claws(foot, [-1, -0.36, 0.36, 1].map((i) => [x + i * w, form === 'koala' ? 0.017 : 0.0165, z + 0.034 - 0.008 * i * i] as V3), l * cw * (fore ? 1 : 0.75), 0.0062, { drop: 0.42 });
    }
  }
  // the coat: hair that hangs in strings
  if (fur > 0.05 && form === 'sloth') {
    const ground = k.b('tail') > 3 ? 1.35 : 1;
    const o = { gap: 0.0315 * ground, len: 0.082 * (0.45 + 0.55 * fur), wide: 0.0155 * ground, thick: 0.3, rise: 0.2, droop: 0.2, seed: 3, vary: 0.7 };
    k.shag(({ part, s }) => (part === 'foreleg' ? (s > 0.12 && s < 0.74 ? 0.8 : 0) : part === 'hindleg' ? (s < 0.62 ? 0.7 : 0) : 0), o);
    // (on its back it lies nearly level, so that it looks right on whichever side is up)
    k.shag(({ part, y }) => (part === 'trunk' ? (y > 0.09 ? 1 : 0.5) : part === 'neck' ? 1 : 0), { ...o, rise: 0.27, way: (p, n) => (n.z > 0.25 || p.z > k.j('Chest')[2] + 0.02 ? [p.x * 5, -1, -0.12] : n.y > -0.2 ? [p.x * 3, -0.35, -1] : [p.x * 2, -1, -0.5]) });
    // a bowl cut, from the brow back
    k.shag(({ part, z }) => (part === 'head' && z < h(0, 0, 0.044)[2] ? 1 : 0), { ...o, gap: o.gap * 0.72, len: o.len * 0.62, wide: o.wide * 0.85, rise: 0.12, seed: 8, way: (p, n) => [p.x * 5, n.y > 0.5 ? -0.05 : -0.7, -1] });
  }
  if (form === 'koala') k.shag(({ part, round, z }) => ((part === 'neck' && round < -20) || (part === 'trunk' && z > 0.05 && round < -30) ? 0.9 : 0), { gap: 0.021, len: 0.036 * (0.5 + 0.5 * fur), wide: 0.0115, rise: 0.3, seed: 4 });
  if (form === 'wombat' || form === 'koala') k.sides((s) => { for (let i = 0; i < 7; i++) { const a = m.h((form === 'wombat' ? 0.044 : 0.034) * s, (form === 'wombat' ? -0.012 : -0.032) - 0.005 * (i % 3), (form === 'wombat' ? 0.132 : 0.1) - 0.006 * Math.floor(i / 3)); k.spike('whisker', [a, new Vector3(...a).add(new Vector3(s * 0.05, -0.008 + 0.008 * (i % 3), 0.012 - 0.01 * i).multiplyScalar(hs))], 0.0007 * hs, skull, { steps: 3, cols: 3 }); } });
  props(k);
  remember(k, ({ sloth: h(0, -0.022, 0.072 + 0.036 * sn), koala: h(0, -0.04, 0.125), wombat: h(0, -0.018, 0.16 + 0.026 * sn), loris: h(0, -0.024, 0.08 + 0.024 * sn) } as Record<Form, V3>)[form]);
}
/** The branch it hangs from and a sprig to eat: both of them always there, inside it and as small as a seed, until a clip wants them (`under`, `sprig`). */
function props(k: Kit): void {
  const o = v3(k.j('Branch')), P = (x: number, y: number, z: number) => o.clone().add(new Vector3(x, y, z).multiplyScalar(1 / TINY)), s = k.on('Branch'), T = 1 / TINY;
  const line = [[0.01, -0.02, -0.86], [0, 0.006, -0.55], [0, 0, -0.25], [0, 0, 0], [0, 0, 0.25], [0.004, 0.005, 0.55], [-0.012, -0.012, 0.92]].map(([x, y, z]) => P(x, y, z)), way = curve(line);
  sweep(k.sink('bark'), Array.from({ length: 41 }, (_, i) => way(i / 40)), (f) => BOUGH * T * (1.1 - 0.35 * f) * (1 + 0.05 * Math.sin(f * 47) + 0.07 * Math.max(0, Math.sin(f * 21 + 1)) ** 6), s, { cols: k.n(12), caps: true });
  for (const [z, x, y, l] of [[0.66, 0.16, -0.1, 1], [0.8, -0.13, 0.12, 0.8], [-0.62, -0.17, 0.09, 1], [-0.76, 0.1, -0.13, 0.7]] as const) {
    const a = P(0, 0, z), b = P(x * 0.55, y * 0.45, z + 0.09), e = P(x, y, z + 0.17);
    k.spike('bark', [a, b, e], 0.013 * T, s, { tip: 0.4, cols: 7, steps: 6 });
    for (let i = 0; i < 6; i++) { const at = b.clone().lerp(e, 0.2 + 0.16 * i); leafy(k, at, new Vector3(x * 2 + (i % 2 ? 0.8 : -0.8), 0.4 - 0.25 * i, 0.5 + 0.2 * i).normalize(), 0.12 * l * T, s); }
  }
  const j = v3(k.j('Sprig')), q = k.on('Sprig'), Q = (x: number, y: number, z: number) => j.clone().add(new Vector3(x, y, z).multiplyScalar(1 / TINY));
  k.spike('bark', [Q(0, 0.0, -0.05), Q(0, 0.02, 0.05), Q(0.01, 0.05, 0.14)], 0.006 * T, q, { tip: 0.4, cols: 6, steps: 4 });
  for (let i = 0; i < 6; i++) leafy(k, Q(0.01 * (i / 5), 0.012 + 0.036 * (i / 5), 0.03 + 0.11 * (i / 5)), new Vector3(i === 5 ? 0 : i % 2 ? 0.9 : -0.9, 0.35, 0.8).normalize(), 0.085 * T, q);
}
/** Paw and toes, for those with no hooks. */
function paw(k: Kit, [x, , z]: V3, bone: string, form: Form, fore: boolean): void {
  const f = k.flesh;
  if (form === 'loris') {
    // a hand: four fingers ahead and a thumb set against them
    for (const [i, a] of [-34, -11, 12, 36].entries()) { const g = a * DEG, l = [0.021, 0.026, 0.025, 0.02][i] * (fore ? 1 : 0.9); f.tube({ part: 'foot', bones: [bone], k: 0.004, cap: 0.9, keys: [{ p: [x + Math.sin(g) * 0.01, 0.014, z + 0.006 + Math.cos(g) * 0.008], r: 0.0066 }, { p: [x + Math.sin(g) * (0.012 + l), 0.0095, z + 0.006 + Math.cos(g) * (0.01 + l)], r: 0.0072 }] }); }
    f.tube({ part: 'foot', bones: [bone], k: 0.004, cap: 0.9, keys: [{ p: [x - 0.012, 0.014, z - 0.002], r: 0.007 }, { p: [x - 0.034, 0.0095, z + 0.006], r: 0.0076 }] });
    return;
  }
  const w = form === 'koala' ? 0.021 : form === 'wombat' ? 0.025 : 0.0145;
  for (const i of [-1, -0.36, 0.36, 1]) f.ball({ part: 'foot', bone, at: [x + i * w, 0.0155, z + 0.024 - 0.007 * i * i], r: [0.0105, 0.0125, 0.0165], turn: [0, i * 10, 0], k: 0.006 });
  f.ball({ part: 'foot', bone, at: [x, 0.0185, z + 0.002], r: [w + 0.009, 0.0175, 0.026], k: 0.01 });
}

// ---- how they go -----------------------------------------------------------------------------------------------------------------------------------
const GOING: Record<string, Partial<Gait>> = {
  walk: { time: 2.7, stride: 1.2, down: 0.76, beats: { HL: 0, FL: 0.24, HR: 0.5, FR: 0.74 }, lift: [0.2, 0.12], ahead: [0.22, 0], flex: [30, 10], curl: 30, tip: 14, out: 0.16, carry: -0.33, bob: { much: 0.02, times: 2, at: 0.1 }, sway: 0.06, roll: 5, bend: 12, nod: { much: 3, times: 2, at: 0.05 } },
  trot: { time: 1.9, stride: 1.3, down: 0.7, beats: { HL: 0, FR: 0.06, HR: 0.5, FL: 0.56 }, lift: [0.22, 0.14], ahead: [0.22, 0], flex: [34, 12], curl: 30, tip: 16, out: 0.16, carry: -0.3, bob: { much: 0.03, times: 2, at: 0.4 }, sway: 0.06, roll: 5, bend: 11 },
  gallop: { time: 1.35, stride: 1.5, down: 0.62, beats: { HL: 0, FR: 0.08, HR: 0.5, FL: 0.58 }, lift: [0.26, 0.16], ahead: [0.24, 0], flex: [38, 14], curl: 34, tip: 20, out: 0.16, carry: -0.28, bob: { much: 0.04, times: 2, at: 0.4 }, pitch: { much: 0, at: 0 }, arch: { much: 0, at: 0 }, sway: 0.06, roll: 6, bend: 13, nod: { much: 5, times: 2, at: 0.1 } },
  stalk: { time: 3.6, stride: 0.95, down: 0.8, lift: [0.2, 0.12], ahead: [0.22, 0], out: 0.16, carry: -0.36, sway: 0.05, roll: 4, bend: 10 },
  climb: { time: 2.9, stride: 0.95, down: 0.76, beats: { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75 }, lift: 0.1 },
};
/** On four feet like other people. */
const TROT: Record<string, Partial<Gait>> = {
  walk: { time: 1.25, stride: 1.3, down: 0.66, beats: { HL: 0, FL: 0.24, HR: 0.5, FR: 0.74 }, lift: [0.15, 0.13], ahead: [0, 0], flex: [46, 18], curl: 34, tip: 24, out: 0, carry: 0, bob: { much: 0.02, times: 2, at: 0.1 }, sway: 0.06, roll: 4, bend: 6 },
  trot: { time: 0.8, stride: 1.8, down: 0.46, lift: [0.22, 0.18], ahead: [0, 0], flex: [60, 24], out: 0, carry: -0.02, bob: { much: 0.05, times: 2, at: 0.46 }, sway: 0.03, roll: 3, bend: 3 },
  gallop: { time: 0.5, stride: 3, down: 0.28, beats: { HL: 0, HR: 0.08, FR: 0.46, FL: 0.54 }, lift: [0.34, 0.3], ahead: [0.04, 0.1], flex: [66, 36], curl: 60, tip: 40, out: 0, carry: -0.04, bob: { much: 0.09, times: 1, at: 0.88 }, pitch: { much: 9, at: 0.14 }, arch: { much: 20, at: 0.93 }, sway: 0, roll: 1, bend: 0 },
  stalk: { time: 2, stride: 1, down: 0.74, out: 0, carry: -0.16, ahead: [0, 0] },
};
/** The branch is this many leg lengths over the ground. */
const HIGH = 3.4;
const IX = new Vector3(1, 0, 0);
const turnOf = (p: APose): Quaternion => { const q = new Quaternion(), t = new Quaternion(); return q.premultiply(t.setFromAxisAngle(AHEAD, p.roll * DEG)).premultiply(t.setFromAxisAngle(IX, -p.up * DEG)).premultiply(t.setFromAxisAngle(UP, p.left * DEG)); };
/** The body hung from (or held against) a branch whose middle is at `at` leg lengths: however it is turned, the branch stays where it is. `near` 1 is as far off as it hangs. Gives the branch's place in units. */
function under(p: APose, a: ClipContext, o: { at: V3; upright?: boolean; near?: number; thick?: number }): Vector3 {
  const s = p.skel, root = s.at[0], near = o.near ?? 1, R = turnOf(p), at = new Vector3(...o.at).multiplyScalar(a.L), pos = at.clone().sub(s.at[s.index.Branch].clone().sub(root).multiplyScalar(TINY * near).applyQuaternion(R));
  p.x = pos.x / a.L;
  p.y = (pos.y - root.y) / a.L;
  p.z = (pos.z - root.z) / a.L;
  p.through = true;
  if (a.options.branch !== 'none') { const n = TINY * near, t = (o.thick ?? 1) / near; p.scales.set('Stem', [n, n, n]); p.scales.set('Branch', [t, t, 1 / near]); }
  p.turns.set('Branch', R.invert().multiply(new Quaternion().setFromAxisAngle(IX, o.upright ? -Math.PI / 2 : 0)));
  return at;
}
const sideOf = (id: string): 1 | -1 => (id[1] === 'L' ? 1 : -1);
/** A foot hooked over the branch, `z` units along it. */
const hook = (p: APose, a: ClipContext, id: string, at: Vector3, z: number, k = 1, o: V3 = [0, 0, 0]): void => { const g = sideOf(id), thumb = a.options.form === 'loris'; reach(p, a, id, new Vector3(at.x + g * ((thumb ? 0.02 : 0.03) + o[0]), at.y + BOUGH + 0.016 + o[1], at.z + z + o[2]), k, { flat: k, toe: (thumb ? -62 : -84) * k, tip: 10 * k, splay: 12 * k }); };
const HOLD: Record<string, number> = { FL: 0.2, FR: 0.135, HL: -0.115, HR: -0.175 };
/** Hung by all four, its back to the ground. The head may be turned right way up, `look` 0 to 1. */
function hanging(p: APose, a: ClipContext, u: number, o: { sway?: number; look?: number; free?: string; left?: number; nod?: number } = {}): Vector3 {
  carried(p, a);
  const l = o.look ?? 0;
  p.roll = 180 + (o.sway ?? 3) * wave(u);
  p.spine({ arch: 17 + 1.6 * wave(u * 2) }).hips(16).tail({ up: 20 });
  p.neck({ up: lerp(16, 34, l) + (o.nod ?? 0), tilt: 104 * l, left: (o.left ?? 0) * 0.5 }).head({ up: lerp(14, 6, l), tilt: 66 * l, left: (o.left ?? 0) * 0.5 });
  const at = under(p, a, { at: [0, HIGH, 0] });
  for (const id in HOLD) if (id !== o.free) hook(p, a, id, at, HOLD[id]);
  return at;
}
/** Upright with its belly against a trunk and its arms round it, `y` leg lengths up. */
function hugging(p: APose, a: ClipContext, y: number, u: number): Vector3 {
  carried(p, a);
  p.up += 80;
  p.spine({ arch: 12 + 1.4 * wave(u) }).hips(18).tail({ up: 50 });
  p.neck({ up: -34 }).head({ up: -34 });
  const at = under(p, a, { at: [0, y, 0.2 / a.L], upright: true, near: 0.8, thick: 2 });
  for (const id of ['FL', 'FR', 'HL', 'HR']) clasp(p, a, id, at, id[0] === 'F' ? 0.17 : -0.2);
  return at;
}
const clasp = (p: APose, a: ClipContext, id: string, at: Vector3, y: number, off = 0): void => { const g = sideOf(id); reach(p, a, id, new Vector3(at.x + g * (0.066 + off), at.y + y, at.z + (id[0] === 'F' ? 0.02 : -0.02) - off), 1, { flat: 0, curl: id[0] === 'F' ? 26 : 10, splay: id[0] === 'F' ? 26 : 34 }); };
/** Where its mouth is, in units. */
const mouthAt = (p: APose, a: ClipContext, up = 0): Vector3 => new Now(p, a).at('Head', p.skel.at[p.skel.index.Head].clone().add(new Vector3(0, -0.03 + up, 0.13)).toArray() as V3);
/** (one with a tail like a third leg sits in front of it, not on it) */
const rump: typeof squat = (p, a, k, o) => { squat(p, a, k, o); if ((a.body.tail ?? 1) > 3) p.tail({ up: 12 * k }), (p.y += ((0.05 * k + 0.18 * Math.max(0, k * (1 - k))) / a.L)); };
/** On its rump like a person on a sofa, its hands on its knees or where `own` has them. */
function seated(p: APose, a: ClipContext, k: number, own?: (g: 1 | -1) => V3): void {
  rump(p, a, k, { up: 62, arch: 24, out: 0.2, splay: 36, feet: 0.36 });
  hands(p, a, k, { ahead: 0.62, up: -0.74, apart: 0.34, curl: 30, splay: 16 }, own);
}
const sprig = (p: APose, k: number): void => { const n = Math.max(0.6, TINY * k); p.scales.set('Sprig', [n, n, n]); };
const lazy = (a: ClipContext): boolean => (a.options.form === 'sloth' || !a.options.form) && (a.body.tail ?? 1) < 3;
/** Propped on its arms with its rump on the ground, which is how it gets through a day down here. */
const propped = (p: APose, k: number, up = 15, down = 0.36): void => { p.y -= down * k; p.up += up * k; p.spine({ arch: 8 * k }).hips(12 * k); p.shift('F', { ahead: 0.22 * k, out: 0.14 * k }); p.shift('H', { out: 0.12 * k, ahead: 0.12 * k, splay: 20 * k }); p.leg('H', { lay: 0.8 * k }); };
const CLIPS: Record<string, AnimalClip | null> = {
  Idle: clip('Prop itself up and smile', 'stand', 6, true, (p, t, u, a) => {
    carried(p, a);
    if (lazy(a)) propped(p, 1);
    else if (a.options.form === 'koala') { propped(p, 1, 34, 0.5); p.neck({ up: -16 }).head({ up: -22 }); }
    else if (a.options.form === 'loris') p.y -= 0.12;
    const s = wave(u);
    p.breathe(u * 2, 1.2);
    // (its head goes round slowly, and further than one expects)
    p.neck({ up: (lazy(a) ? -4 : 0) + 3 * wave(u + 0.2), left: (lazy(a) ? 34 : 8) * s, tilt: 7 * wave(u + 0.25) }).head({ left: (lazy(a) ? 26 : 8) * wave(u - 0.03), tilt: (lazy(a) ? 13 : 4) * wave(u + 0.22) });
    p.x += 0.02 * s;
    p.blink(keys(t, [[0, 0.12], [1.1, 0.12], [1.5, 1], [2, 0.15], [3.6, 0.1], [4, 1], [4.7, 0.3], [6, 0.12]]) * (lazy(a) ? 1 : 0.4)).ears({ turn: 14 * hold(t, 2.4, 2.6, 3.2, 3.5) }, 'L');
  }),
  Canter: null,
  Jump: null,
  Call: clip('Call', 'voice', 2, false, (p, t, _u, a) => {
    const f = a.options.form;
    carried(p, a);
    if (f === 'koala') {
      // from a pillow of an animal the roar of a bull: in through the nose, out through the floor
      const k = hold(t, 0.1, 0.5, 1.6, 1.95), b = hold(t, 0.6, 0.7, 1.6, 1.75), r = wave(t * 5);
      p.up += 8 * k;
      p.y -= 0.04 * k;
      p.neck({ up: 24 * k }).head({ up: 22 * k + 3 * b * r });
      p.jaw(21 * b + 5 * b * r).spine({ arch: -7 * hold(t, 0.1, 0.5, 0.55, 0.8) + 7 * b + 3 * b * r }).ears({ back: 16 * k }).blink(0.6 * b);
    } else if (f === 'wombat') {
      const h = [0.35, 0.8, 1.25].reduce((x, s) => x + hold(t, s, s + 0.07, s + 0.12, s + 0.34), 0), k = hold(t, 0, 0.3, 1.5, 1.9);
      p.neck({ up: 6 * k }).head({ up: 9 * k + 7 * h }).z += 0.05 * h;
      p.jaw(20 * h).spine({ arch: 7 * h }).ears({ back: 24 * h }).blink(0.4 * h);
    } else if (f === 'loris') {
      const h = [0.3, 0.52, 0.74, 1.05, 1.27].reduce((x, s) => x + hold(t, s, s + 0.05, s + 0.08, s + 0.18), 0), k = hold(t, 0, 0.25, 1.5, 1.9);
      p.neck({ up: 12 * k }).head({ up: 8 * k + 3 * h, tilt: 8 * k * wave(t * 0.6) }).jaw(19 * h).ears({ back: 14 * h }).spine({ arch: 5 * k });
    } else {
      // one long thin whistle, up and then down again: ah-eee
      const k = hold(t, 0.15, 0.6, 1.4, 1.85), w = hold(t, 0.5, 0.65, 1.35, 1.55);
      propped(p, 1);
      p.neck({ up: 26 * k }).head({ up: 24 * k, tilt: 7 * k }).jaw(15 * w).blink(0.75 * k + 0.12 * (1 - k)).spine({ arch: -5 * k });
    }
  }, { marks: { call: 0.6 } }),
  SitDown: clip('Sit down', 'rest', 1.5, false, (p, t, _u, a) => (carried(p, a), seated(p, a, keys(t, [[0, 0], [1.2, 1.03], [1.5, 1]]))), { into: 'Sit' }),
  Sit: clip('Sit like a person', 'rest', 6, true, (p, t, u, a) => {
    carried(p, a);
    p.x += 0.02 * wave(u);
    seated(p, a, 1);
    p.neck({ left: 16 * wave(u), up: 2 * wave(u * 2) }).head({ left: 15 * wave(u - 0.03), tilt: 9 * wave(u + 0.2) });
    p.ears({ turn: 14 * hold(t, 2, 2.2, 2.9, 3.2) }, 'L').blink(keys(t, [[0, 0.1], [2, 0.1], [2.4, 1], [3, 0.2], [5, 0.1], [5.3, 1], [5.7, 0.1], [6, 0.1]]));
  }),
  StandUp: clip('Get up from sitting', 'rest', 1.5, false, (p, t, _u, a) => (carried(p, a), seated(p, a, keys(t, [[0, 1], [1.2, -0.02], [1.5, 0]]))), { into: 'Idle' }),
  Yawn: clip('Yawn', 'voice', 3, false, (p, t, _u, a) => {
    carried(p, a);
    if (lazy(a)) propped(p, 1);
    const k = hold(t, 0.3, 1.2, 1.9, 2.7), o = hold(t, 0.5, 1.2, 1.9, 2.3);
    p.neck({ up: 18 * k, left: 16 * k }).head({ up: 18 * k, tilt: 12 * k }).jaw(34 * o).turn('Tongue', -14 * o);
    p.blink(hold(t, 0.6, 1.1, 2, 2.6)).ears({ back: 20 * k }).breathe(0.25 * k, 2.4);
  }),

  // (joy and anger look much alike, and take as long: both arms up)
  Happy: clip('Happy', 'feel', 3, true, (p, t, u, a) => {
    if (!lazy(a)) return QUADRUPED.Happy.fn(p, u * 1.6, u, a);
    carried(p, a);
    const s = 0.5 - 0.5 * Math.cos(TAU * u);
    seated(p, a, 1, (g) => [0.08 * s, 0.62 * s + 0.1 * wave(u * 2 + (g > 0 ? 0 : 0.5)) * s, 0.3 * s]);
    p.neck({ up: 8 * s, tilt: 8 * wave(u) }).head({ up: 8 * s, tilt: 10 * wave(u - 0.04) }).jaw(9 * s).blink(0.15 + 0.7 * hold(t, 1, 1.4, 1.8, 2.3));
  }),
  Threaten: clip('Threaten', 'fight', 2.4, true, (p, _t, u, a) => {
    if (!lazy(a) && a.options.form !== 'loris') return QUADRUPED.Threaten.fn(p, u * 2, u, a);
    carried(p, a);
    seated(p, a, 1, (g) => [0.02, 0.86 + 0.05 * wave(u * 2 + 0.1 * g), 0.3 + 0.05 * wave(u * 2)]);
    p.neck({ up: -5, left: 7 * wave(u) }).head({ up: 2, left: 7 * wave(u - 0.04) }).jaw(17 + 4 * wave(u * 3)).ears({ back: 26 }).blink(0.2);
  }),

  Hang: clip('Hang from a branch (3.4 leg lengths up)', 'tricks', 6, true, (p, t, u, a) => {
    const k = keys(t, [[0, 1], [1.6, 1], [2.9, 0.1], [3.6, 0.1], [5, 1], [6, 1]]);
    hanging(p, a, u, { look: k, left: 26 * wave(u + 0.1), nod: 3 * wave(u * 2) });
    p.blink(keys(t, [[0, 0.1], [1.2, 0.1], [1.5, 1], [2, 0.2], [4.8, 0.2], [5.1, 1], [5.5, 0.1], [6, 0.1]]));
  }),
  ClimbAlong: clip('Climb along under the branch', 'tricks', 'climb', true, (p, _t, u, a) => {
    const g = a.gaits.climb, half = (g.stride * g.down * a.L) / 2;
    hanging(p, a, 0, { look: 0.12, left: 12 * wave(u) });
    p.roll += 3.5 * wave(u);
    p.spine({ left: 9 * Math.cos(TAU * u) });
    const at = under(p, a, { at: [0, HIGH, 0] });
    for (const id in HOLD) {
      const v = u - (g.beats[id] ?? 0), f = v - Math.floor(v), mid = id[0] === 'F' ? 0.19 : -0.15;
      if (f < g.down) hook(p, a, id, at, mid + half * (1 - (2 * f) / g.down));
      // let go, down and out past the other, and laid over the branch again
      else { const e = (f - g.down) / (1 - g.down), up = Math.sin(Math.PI * e); hook(p, a, id, at, mid + half * (2 * smoothstep(0, 1, e) - 1), 1, [0.035 * up, -0.06 * up, 0]); p.leg(id, { tip: 10 + 34 * up }); }
    }
    tidy(p, a, false);
  }),
  HangSleep: clip('Sleep hanging', 'rest', 6, true, (p, _t, u, a) => {
    hanging(p, a, u, { sway: 2 });
    // (the chin on the chest, and the whole of it a lichen)
    p.neck({ up: -74, tilt: 6 * wave(u) }).head({ up: -40 }).spine({ arch: 8 }).breathe(u, 2.4).blink(1);
  }),
  ReachLeaf: clip('Reach for a leaf and eat it, hanging', 'eat', 6, false, (p, t, _u, a) => {
    const go = ramp(t, 0.4, 1.7), take = ramp(t, 2.1, 3.3), home = ramp(t, 4.9, 5.8), out = hold(t, 0.4, 1.7, 2.2, 3.2), eat = hold(t, 3.1, 3.4, 4.7, 5);
    const at = hanging(p, a, 0, { free: 'FL', look: 0.12, left: 10 * out, nod: 10 * ramp(t, 2.2, 3.3) * (1 - home) });
    p.neck({ up: -12 * out });
    p.jaw(10 * eat * (0.5 + 0.5 * wave(t * 2.4)) + 14 * hold(t, 2.9, 3.1, 3.2, 3.4));
    const from = new Vector3(at.x + 0.03, at.y + BOUGH + 0.016, at.z + HOLD.FL), leaf = new Vector3(at.x + 0.09, at.y - 0.05, at.z + 0.53), mouth = mouthAt(p, a).add(new Vector3(0.035, 0.085 + 0.012 * eat * wave(t * 2.4), 0.02)), to = from.clone().lerp(leaf, go).lerp(mouth, take).lerp(from, home).add(new Vector3(0.05, -0.05, 0).multiplyScalar(hold(t, 0.4, 1, 1.1, 1.8) + hold(t, 4.9, 5.3, 5.4, 5.9)));
    const held = Math.max(1 - ramp(t, 0.4, 0.8), ramp(t, 5.4, 5.8));
    reach(p, a, 'FL', to, 1, { flat: held, toe: -84 * held, tip: 10 * held, curl: 24 * (1 - held), splay: 14 });
    sprig(p, ramp(t, 2, 2.12) * (1 - ramp(t, 4.3, 4.8)));
    tidy(p, a, false);
    p.blink(0.15 + 0.6 * eat);
  }, { into: 'Hang', marks: { pick: 2.05, bite: 3.2 } }),
  WaveSlowly: clip('Wave, hanging', 'tricks', 4, true, (p, t, u, a) => {
    hanging(p, a, u, { free: 'FL', look: 1, left: 20 });
    const sh = new Now(p, a).at('LeftUpperArm'), w = (16 + 24 * wave(u * 2)) * DEG, r = 0.33;
    reach(p, a, 'FL', new Vector3(sh.x + Math.cos(w) * r * 0.86, sh.y + Math.sin(w) * r, sh.z + 0.1), 1, { flat: 0, curl: -20 - 26 * wave(u * 2 - 0.12), splay: 10 });
    tidy(p, a, false);
    p.blink(keys(t, [[0, 0.1], [2, 0.1], [2.4, 1], [2.9, 0.1], [4, 0.1]])).jaw(3);
  }),
  HugTree: clip('Hug a tree', 'tricks', 6, true, (p, t, u, a) => {
    hugging(p, a, 1.75, u * 2);
    p.neck({ left: 24 * wave(u) }).head({ left: 26 * wave(u - 0.03), tilt: 8 * wave(u + 0.2) });
    p.blink(blinks(t, 1.1, 3.2, 3.5, 5.1)).ears({ turn: 16 * hold(t, 1.8, 2, 2.6, 2.9) }, 'R');
  }),
  TreeSleep: clip('Sleep against a tree', 'rest', 5, true, (p, _t, u, a) => {
    hugging(p, a, 1.75, u);
    p.neck({ up: 8, left: 26 }).head({ up: 6, left: 34, tilt: 20 }).breathe(u, 2.4).blink(1);
  }),
  ClimbUp: clip('Climb up a tree', 'tricks', 2.2, true, (p, _t, u, a) => {
    const at = hugging(p, a, 1.75 + 0.05 * wave(u * 2), 0), half = 0.075;
    p.neck({ up: 20, left: 7 * wave(u) }).spine({ left: 9 * wave(u) });
    for (const [id, b] of [['FL', 0], ['HR', 0.12], ['FR', 0.5], ['HL', 0.62]] as const) {
      const v = u - b, f = v - Math.floor(v), mid = id[0] === 'F' ? 0.17 : -0.2;
      if (f < 0.7) clasp(p, a, id, at, mid + half * (1 - (2 * f) / 0.7));
      else { const e = (f - 0.7) / 0.3; clasp(p, a, id, at, mid + half * (2 * smoothstep(0, 1, e) - 1), 0.05 * Math.sin(Math.PI * e)); }
    }
  }),
  MunchLeaf: clip('Sit and munch a sprig', 'eat', 4, true, (p, _t, u, a) => {
    carried(p, a);
    rump(p, a, 1, { up: 62, arch: 26, out: 0.2, splay: 36, feet: 0.36 });
    p.neck({ up: -6, left: 5 * wave(u) }).head({ up: -4, tilt: 7 * wave(u + 0.2), left: 6 * wave(u) });
    const bite = 0.5 + 0.5 * wave(u * 2), m = mouthAt(p, a);
    p.jaw(5 + 6 * (0.5 + 0.5 * wave(u * 10)) + 6 * bite).turn('Jaw', 0, 3 * wave(u * 5)).blink(0.35 + 0.3 * wave(u * 2));
    reach(p, a, 'FL', new Vector3(m.x + 0.03, m.y - 0.035 - 0.05 * (1 - bite), m.z + 0.03 + 0.03 * (1 - bite)), 1, { flat: 0, curl: 16, splay: 16 });
    reach(p, a, 'FR', new Vector3(m.x - 0.045, m.y - 0.07 - 0.05 * (1 - bite), m.z + 0.02 + 0.03 * (1 - bite)), 1, { flat: 0, curl: 40, splay: 16 });
    sprig(p, 1);
    p.ears({ back: 5 * wave(u * 5) });
  }),
  Scratch: clip('Scratch slowly', 'feel', 3, true, (p, _t, u, a) => {
    carried(p, a);
    rump(p, a, 1, { up: 60, arch: 26, out: 0.22, splay: 38, feet: 0.36 });
    const s = u * 5;
    p.neck({ up: 8, left: -10 }).head({ up: 9 + 2 * wave(s), tilt: -9 });
    hands(p, a, 1, { ahead: 0.5, up: -0.75, apart: 0.36, curl: 30, splay: 16 });
    reach(p, a, 'FL', new Now(p, a).at('Body').add(new Vector3(0.05, 0.02 + 0.05 * wave(s), 0.155 - 0.02 * Math.abs(wave(s / 2)))), 1, { flat: 0, curl: 34 + 14 * wave(s), splay: 24 });
    p.blink(0.8 + 0.15 * wave(u)).jaw(1).leg('HL', { up: 0.06 + 0.05 * wave(s), tip: 10 });
  }),
};
/** For those who have never hung from anything. */
const GROUND: Record<string, AnimalClip | null> = { Hang: null, ClimbAlong: null, HangSleep: null, ReachLeaf: null, WaveSlowly: null };
const EARTH: Record<string, AnimalClip | null> = { ...GROUND, HugTree: null, TreeSleep: null, ClimbUp: null };
const canter = neat('Canter', QUADRUPED.Canter), jump = neat('Jump', QUADRUPED.Jump);
/** What was once as big as an elephant did on its hind legs, with its tail for a third. */
const GIANT: Record<string, AnimalClip | null> = {
  ...EARTH, Canter: canter,
  RearUp: neat('RearUp', clip('Rise onto its hind legs', 'tricks', 2.4, false, (p, t, _u, a) => {
    carried(p, a);
    const k = keys(t, [[0.1, 0], [1.7, 1.06], [2, 0.97], [2.4, 1]]), c = hold(t, 0, 0.3, 0.4, 0.9);
    p.y -= 0.1 * c;
    upright(p, a, Math.max(0, k), { up: 66, crouch: 0.45, arch: 14, tail: 0.5, wide: 0.12 });
    hands(p, a, Math.max(0, k), { ahead: 0.72, up: -0.34, apart: 0.3, curl: 50, splay: 20 });
  }, { into: 'Upright' })),
  Upright: neat('Upright', clip('Stand upright', 'tricks', 5, true, (p, t, u, a) => {
    carried(p, a);
    p.x += 0.03 * wave(u);
    upright(p, a, 1, { up: 66 + 1.2 * wave(u * 2), crouch: 0.45, arch: 14, tail: 0.5, wide: 0.12 });
    hands(p, a, 1, { ahead: 0.72, up: -0.34, apart: 0.3, curl: 50, splay: 20 }, (g) => [0, 0.05 * wave(u * 2 + 0.2 * g), 0.04 * wave(u + 0.2 * g)]);
    p.neck({ left: 20 * wave(u) }).head({ left: 16 * wave(u - 0.03), tilt: 5 * wave(u + 0.2) }).blink(blinks(t, 1.1, 3.4));
  })),
  PullDown: neat('PullDown', clip('Pull down the treetops', 'eat', 4, true, (p, _t, u, a) => {
    carried(p, a);
    const l = wave(u), jawing = 0.5 + 0.5 * wave(u * 6);
    upright(p, a, 1, { up: 74, crouch: 0.2, arch: 6, tail: 0.44, wide: 0.12 });
    p.neck({ up: 12, left: 12 * l }).head({ up: 9, left: 8 * l, tilt: 5 * l }).jaw(4 + 8 * jawing);
    // hand over hand: the one up in the leaves, the other bringing them in
    hands(p, a, 1, { ahead: 0.66, up: 0.42, apart: 0.24, curl: 64, splay: 26 }, (g) => [0.1 * Math.max(0, g * l), 0.46 * g * l, 0.16 * g * l]);
    p.blink(0.3);
  })),
  Swipe: neat('Swipe', clip('Rear up and swipe', 'fight', 2, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.05, 0.55, 1.45, 1.95), s = keys(t, [[0.5, 0], [0.78, -1], [0.98, 1.05], [1.15, 1], [1.5, 0]]);
    p.left += 16 * s * k;
    upright(p, a, k, { up: 58, crouch: 0.4, arch: 10, tail: 0.5, wide: 0.12 });
    hands(p, a, k, { ahead: 0.75, up: 0.05, apart: 0.34, curl: 24, splay: 24 }, (g) => (g < 0 ? [0.3 - 0.52 * s, 0.34 - 0.3 * s, 0.1 + 0.2 * Math.max(0, s)] : [0, -0.2, 0]));
    p.jaw(26 * hold(t, 0.6, 0.8, 1.2, 1.5)).head({ up: 6 * k }).ears({ back: 30 * k });
  }, { marks: { hit: 0.92 } })),
};
const BEAR: Record<string, AnimalClip | null> = { ...GROUND, Canter: canter, Jump: jump };
/** (long in the hand: lying down it stretches its arms out, or its elbows are in the ground) */
const LORISES: Record<string, AnimalClip | null> = { Canter: null, Jump: null, ...Object.fromEntries(['LieDown', 'Lie', 'FallAsleep', 'Sleep', 'GetUp'].map((n) => [n, neat(n, also(n, (p) => void (p.shift('F', { ahead: 0.3 * p.lie, out: 0.1 * p.lie }), (p.sink -= 0.075 * p.lie))))])) };
const LOAF: Record<string, AnimalClip | null> = {
  ...EARTH, Canter: canter, Jump: jump,
  Dig: neat('Dig', clip('Dig', 'tricks', 1.6, true, (p, _t, u, a) => {
    carried(p, a);
    p.up -= 11;
    p.y -= 0.14;
    p.neck({ up: -16 }).head({ up: -8 + 4 * wave(u * 4), left: 6 * wave(u * 2) });
    p.spine({ left: 5 * wave(u * 2) });
    scoop(p, 'FL', u * 2); scoop(p, 'FR', u * 2 + 0.5);
    p.shift('H', { out: 0.08 }).hips(0, 6 * wave(u * 2)).ears({ back: 18 }).blink(0.5);
  })),
  Barge: neat('Barge', clip('Go through it, whatever it is', 'fight', 'gallop', true, (p, _t, u, a) => {
    carried(p, a);
    stride(p, a.gaits.gallop, u);
    p.level(0.8).neck({ up: -16 }).head({ up: -14 });
    p.ears({ back: 44 }).blink(0.45);
  })),
};

// ---- what they wear --------------------------------------------------------------------------------------------------------------------------------
/** The two eyes' line over the face, for what is worn before them: points on it by angle, 0 ahead, a quarter turn the animal's left side. */
const round = (k: Kit, a: number, y: number, off: number): RingPoint => {
  const m = lookOf(k.traits), c = m.h(0, 0, 0.02), back = Math.max(0, -Math.cos(a)), o = new Vector3(0, m.eye[1] + y + 0.024 * m.hs * back, c[2]), d = new Vector3(Math.sin(a), 0, Math.cos(a)), far = { sloth: 0.09, koala: 0.108, wombat: 0.104, loris: 0.087 }[m.form] * m.hs, q = k.flesh.hit(o.toArray() as V3, d.toArray() as V3, 0.6) ?? o.clone(), over = back > 0 && q.distanceTo(o) > far;
  // (behind the head there is a neck: round the skull then, not down the back)
  const n = over ? d.clone() : k.flesh.normal(q.x, q.y, q.z, new Vector3());
  if (over) q.copy(o).addScaledVector(d, far);
  return { p: q.addScaledVector(n, off), n };
};
const WEAR: WearDef[] = [
  {
    id: 'sloth-pillow', label: 'Travel pillow', about: 'A horseshoe of plush that closes with a button. The journey is from this tree to that one.', slot: 'neck',
    channels: { plush: { kind: 'felt', color: '#8b7fc0' }, seam: { kind: 'cloth', color: '#5d5290' }, button: { kind: 'plastic', color: '#f1d36b' } },
    build(k) {
      const a = k.need('neck'), r = a.r * 0.34, ring = k.ring(a.at, a.ahead, 36, r * 0.75, true), n = ring.length, gap = 2, pts = Array.from({ length: n - gap * 2 + 1 }, (_, i) => ring[(n / 2 + gap + i) % n]), line = pts.map((q) => q.p), skins = pts.map((q) => k.skinAt(q.p)), near = (p: Vector3): Skin => skins[line.reduce((b, q, i) => (q.distanceToSquared(p) < line[b].distanceToSquared(p) ? i : b), 0)];
      sweep(k.sink('plush'), line, (f) => r * (0.8 + 0.28 * Math.pow(Math.sin(Math.PI * f), 0.5)), near, { cols: 14, caps: true });
      sweep(k.sink('seam'), pts.map((q) => q.p.clone().addScaledVector(q.n, r * 1.02)), r * 0.07, near, { cols: 5, caps: true });
      for (const i of [0, pts.length - 1]) k.bead('plush', line[i], r * 0.84, near(line[i]), { rows: 10, cols: 14 });
      const p0 = line[0], p1 = line[line.length - 1], low = pts[0].n.clone().add(pts[pts.length - 1].n).normalize();
      ribbon(k, 'seam', [p0.clone().addScaledVector(low, r * 0.86), p0.clone().lerp(p1, 0.5).addScaledVector(low, r * 0.72), p1.clone().addScaledVector(low, r * 0.86)], r * 0.26, r * 0.07, low, k.skinAt(p0));
      stud(k, 'button', { p: p1.clone().addScaledVector(low, r * 0.96), n: low }, r * 0.22);
      k.press(line, r * 1.5);
    },
  },
  {
    id: 'sloth-sleepmask', label: 'Sleep mask', about: 'Satin, with two eyes stitched shut on it, in case somebody asks.', slot: 'face',
    channels: { satin: { kind: 'cloth', color: '#3c4f86' }, hem: { kind: 'cloth', color: '#d8b45c' }, strap: { kind: 'cloth', color: '#2a3562' } },
    build(k) {
      const m = lookOf(k.traits), { hs } = m, skin = k.on('Head'), er = eyeR(m.form) * hs * k.b('eyes'), e = v3(m.eye), W = Math.atan2(m.eye[0], m.eye[2] - m.h(0, 0, 0.02)[2]) + (er * 1.5) / Math.hypot(m.eye[0], m.eye[2] - m.h(0, 0, 0.02)[2]), H = er * (m.form === 'loris' ? 1.25 : 1.65);
      // it stands off the face as far as the eyes ask for, all the way up: one bent sheet, not a second face
      const ax = m.h(0, 0, 0.02)[2], N = 40, R0 = Array.from({ length: N + 1 }, (_, i) => { const g = (i / N) * W * 1.1; let r = 0; for (const f of [-0.9, -0.5, 0, 0.5, 0.9]) { if (f < 0 && g < 0.3 * W) continue; const q = k.flesh.hit([0, m.eye[1] + f * H, ax], [Math.sin(g), 0, Math.cos(g)], 0.6); if (q) r = Math.max(r, Math.hypot(q.x, q.z - ax)); } for (const f of [-0.8, -0.4, 0, 0.4, 0.8]) { const x = e.x + f * er * 1.05, z = e.z + Math.sqrt(1 - f * f) * er * 1.12, a = Math.atan2(x, z - ax); if (Math.abs(a - g) < 0.09) r = Math.max(r, Math.hypot(x, z - ax)); } return r; }), wideR = R0.map((_, i) => Math.max(...R0.slice(Math.max(0, i - 3), i + 4))), soft = wideR.map((_, i) => { const w = wideR.slice(Math.max(0, i - 4), i + 5); return w.reduce((n, x) => n + x, 0) / w.length; });
      const at = (u: number, v: number, lift = 0): Vector3 => { const g = u * W, nose = Math.max(0, 1 - Math.abs(u) / 0.3), y = v * H * (1 - 0.2 * Math.pow(Math.abs(u), 6)) * (v < 0 ? 1 - 0.55 * nose : 1), i = Math.min(N - 0.001, (Math.abs(g) / (W * 1.1)) * N), r = lerp(soft[Math.floor(i)], soft[Math.floor(i) + 1], i % 1) + er * 0.14 + 0.003 + lift - er * 0.3 * v * v * Math.min(1, 0.5 + Math.abs(u)); return new Vector3(Math.sin(g) * r, m.eye[1] + y, ax + Math.cos(g) * r); };
      const edge2 = (t: number): [number, number] => { const g = t * TAU, c = Math.cos(g), s = Math.sin(g), l = Math.pow(Math.pow(Math.abs(c), 3.4) + Math.pow(Math.abs(s), 3.4), -1 / 3.4); return [c * l, s * l]; };
      sheet(k.sink('satin'), 7, 40, (u, v, o) => { const [x, y] = edge2(u); o.copy(at(x * Math.max(0.01, v), y * Math.max(0.01, v))); }, () => skin, (p) => new Vector3(p.x, 0, p.z - m.h(0, 0, 0)[2]), true);
      sweep(k.sink('hem'), Array.from({ length: 48 }, (_, i) => { const [x, y] = edge2(i / 48); return at(x, y); }), er * 0.12, skin, { closed: true, cols: 6 });
      // two lids and their lashes
      const c0 = Math.atan2(e.x, e.z - m.h(0, 0, 0.02)[2]) / W;
      for (const s of [1, -1]) { const arc = (f: number, l = 0) => at(s * c0 + (f - 0.5) * 0.52, -0.1 - 0.34 * Math.sin(Math.PI * f) - l, er * 0.08); k.cord('hem', [0, 0.25, 0.5, 0.75, 1].map((f) => arc(f)), er * 0.075, skin, { cols: 5 }); for (const f of [0.2, 0.5, 0.8]) k.cord('hem', [arc(f), arc(f + (f - 0.5) * 0.12, 0.14), arc(f + (f - 0.5) * 0.3, 0.27)], er * 0.055, skin, { cols: 5 }); }
      const back = Array.from({ length: 15 }, (_, i) => round(k, lerp(W * 1.04, TAU - W * 1.04, i / 14), er * 0.2, 0.005));
      back.unshift({ p: at(0.985, 0.12), n: new Vector3(1, 0, 0) });
      back.push({ p: at(-0.985, 0.12), n: new Vector3(-1, 0, 0) });
      ribbon(k, 'strap', back.map((q) => q.p), er * 0.5, er * 0.1, new Vector3(1, 0, 0), (p) => k.skinAt(p));
      k.press(back.map((q) => q.p), er * 1.1);
    },
  },
  {
    id: 'sloth-nightcap', label: 'Nightcap', about: 'Long enough to hang down on whichever side is down.', slot: 'head',
    channels: { cloth: { kind: 'stripe', color: '#c8505a' }, cuff: { kind: 'knit', color: '#f3ead6' }, pompon: { kind: 'knit', color: '#f3ead6' } },
    build(k) {
      const c = crown(k, -10), way = curve([c.at(0, -0.12, -0.12), c.at(0.02, 0.5, -0.2), c.at(0.2, 1.05, -0.36), c.at(0.72, 1.3, -0.5), c.at(1.22, 0.88, -0.5), c.at(1.4, 0.28, -0.44)]), s = c.skin;
      sweep(k.sink('cloth'), Array.from({ length: 19 }, (_, i) => way(i / 18)), (f) => c.r * (0.9 * Math.pow(1 - f, 0.8) + 0.09) * (1 + 0.03 * Math.sin(f * 40)), s, { cols: k.n(18), caps: true });
      const rim = Array.from({ length: 24 }, (_, i) => { const g = (i / 24) * TAU, q = c.at(Math.cos(g) * 0.92, -0.14, -0.12 + Math.sin(g) * 0.9), on = k.flesh.onto(q); return q.lerp(on.p.addScaledVector(on.n, c.r * 0.1), 0.5); });
      sweep(k.sink('cuff'), rim, () => [c.r * 0.13, c.r * 0.2], s, { closed: true, cols: 8, up: new Vector3(0, 1, 0).transformDirection(c.m) });
      const tip = way(1).add(new Vector3(0, -c.r * 0.12, 0));
      k.bead('pompon', tip, c.r * 0.19, s);
      for (let i = 0; i < 16; i++) { const y = 1 - (2 * (i + 0.5)) / 16, g = i * 2.4, w = Math.sqrt(1 - y * y); k.lock(tip, new Vector3(Math.cos(g) * w, y, Math.sin(g) * w), { len: c.r * 0.33, wide: c.r * 0.09, sink: 'pompon', skin: s }); }
      k.press(rim, c.r * 0.35);
    },
  },
  {
    id: 'sloth-mug', label: 'Mug on a string', about: 'Tea, from this morning. There is no hurry.', slot: 'neck',
    channels: { cord: { kind: 'braid', color: '#8a5a34' }, enamel: { kind: 'plastic', color: '#f4efe2' }, rim: { kind: 'plastic', color: '#3d6ea5' }, tea: { kind: 'plastic', color: '#9a5a26' } },
    build(k) {
      const a = k.need('neck'), n = a.ahead.clone().lerp(new Vector3(0, -1, 0), 0.12).normalize(), t = a.r * 0.05, ring = k.strap('cord', a.at.clone().addScaledVector(a.ahead, -a.r * 0.12), n, { wide: a.r * 0.1, thick: t, round: true, skin: k.skinAt }), low = ring[Math.round(ring.length / 2)], r = a.r * 0.34, s = k.skinAt(low.p), c = low.p.clone().add(new Vector3(0, -r * 1.75, r * 0.35)), on = k.flesh.onto(c);
      if (c.clone().sub(on.p).dot(on.n) < r * 1.1) c.copy(on.p).addScaledVector(on.n, r * 1.1);
      const m = new Matrix4().setPosition(c).multiply(rot(0, 0, 0));
      turned(k, 'enamel', m, [[0.001, -r * 0.95], [r * 0.8, -r * 0.95], [r * 0.88, -r * 0.8], [r * 0.9, r * 0.9], [r * 0.8, r * 0.9], [r * 0.78, r * 0.5]], s, 22);
      turned(k, 'tea', m, [[r * 0.8, r * 0.52], [r * 0.4, r * 0.54], [0.001, r * 0.55]], s, 16);
      for (const [y, w] of [[0.92, 0.07], [-0.9, 0.05]]) hoop(k, 'rim', m.clone().multiply(new Matrix4().makeTranslation(0, r * y, 0)), r * 0.86, r * w, s, 1, 22);
      for (const [x, y] of [[0, 0.1], [-0.42, 0.32], [0.42, -0.14]]) { const g = x * 1.1; k.bead('rim', c.clone().add(new Vector3(Math.sin(g) * r * 0.9, y * r, Math.cos(g) * r * 0.9)), [r * 0.13, r * 0.13, r * 0.03], s, { rows: 4, cols: 9, turn: [0, g / DEG, 0] }); }
      k.cord('rim', [c.clone().add(new Vector3(r * 0.86, r * 0.55, 0)), c.clone().add(new Vector3(r * 1.42, r * 0.5, 0)), c.clone().add(new Vector3(r * 1.42, -r * 0.4, 0)), c.clone().add(new Vector3(r * 0.86, -r * 0.5, 0))], r * 0.12, s, { cols: 8 });
      for (const x of [1, -1]) k.cord('cord', [low.p.clone().add(new Vector3(x * r * 0.2, 0, 0)), c.clone().add(new Vector3(x * r * 0.62, r * 1.3, 0)), c.clone().add(new Vector3(x * r * 0.86, r * 0.8, 0))], r * 0.075, s, { cols: 6 });
    },
  },
  {
    id: 'sloth-satchel', label: 'Slow courier\'s bag', about: 'With a letter in it that was urgent when it was posted, and a snail for a badge.', slot: 'body',
    channels: { canvas: { kind: 'cloth', color: '#b5793f' }, flap: { kind: 'cloth', color: '#d8a24e' }, strap: { kind: 'leather', color: '#6a4126' }, metal: { kind: 'metal', color: '#d3c08c' }, paper: { kind: 'cloth', color: '#fbf6e8' }, badge: { kind: 'felt', color: '#4f8a6a' } },
    build(k) {
      const g = k.need('girth'), R = g.r, b = k.j('Body'), w = R * 0.26, ring = k.strap('strap', [0, b[1], b[2] + R * 0.3], new Vector3(0.62, 0.05, 1).normalize(), { wide: w, thick: R * 0.045, off: 0.004 }), front = ring[Math.round(ring.length * 0.88)];
      buckle(k, 'metal', { p: front.p.clone().addScaledVector(front.n, R * 0.03), n: front.n }, w * 1.15, new Vector3(1, 0, 0), k.trunkAt(front.p));
      const side = ring.reduce((x, q) => (q.p.x > x.p.x ? q : x), ring[0]), skin = k.trunkAt(side.p), c = side.p.clone().add(new Vector3(0, -R * 0.28, -R * 0.08)), on = k.flesh.onto(c, true), n = on.n.clone().setY(on.n.y * 0.25).normalize(), m = frameAt(on.p.clone().addScaledVector(n, R * 0.2), UP, n), P = inside(m, R);
      pad(k, 'canvas', m, [R * 0.58, R * 0.44, R * 0.19], skin, 0.72);
      const flap = (x: number, f: number): Vector3 => { const g2 = f * 2.2, y = f < 0.32 ? 0.44 : 0.44 - (f - 0.32) * 0.84, z = f < 0.32 ? -0.16 + (f / 0.32) * 0.38 : 0.235 + 0.02 * Math.sin(g2); return P(x * 0.6 * (1 - 0.06 * f), y + 0.02, z); };
      for (const lift of [0, R * 0.03]) sheet(k.sink('flap'), 9, 12, (u, v, o) => void o.copy(flap(u * 2 - 1, v)).addScaledVector(n, lift), () => skin, (p) => (lift ? n.clone().add(new Vector3(0, p.y > P(0, 0.42, 0).y ? 1 : 0, 0)) : n.clone().negate()));
      sweep(k.sink('strap'), [...Array.from({ length: 8 }, (_, i) => flap(-1, i / 7)), ...Array.from({ length: 7 }, (_, i) => flap(-1 + ((i + 1) / 8) * 2, 1)), ...Array.from({ length: 8 }, (_, i) => flap(1, 1 - i / 7))].map((p) => p.addScaledVector(n, R * 0.015)), R * 0.026, skin, { cols: 6, caps: true });
      // the letter, and the snail
      const M = frameAt(P(-0.22, 0.52, 0.02), n, UP).multiply(rot(0, 14)), Q = inside(M, R);
      pad(k, 'paper', M, [R * 0.2, R * 0.012, R * 0.2], skin, 0.85);
      for (const s of [1, -1]) k.cord('strap', [Q(0.17 * s, 0.016, 0.17), Q(0.08 * s, 0.018, 0.08), Q(0, 0.018, 0.02)], R * 0.008, skin, { cols: 4 });
      const S = (x: number, y: number) => P(x, y + 0.02, 0.275), sp = Array.from({ length: 22 }, (_, i) => { const f = i / 21, q = f * TAU * 2.1; return S(-0.03 + Math.cos(q) * 0.105 * (1 - 0.86 * f), 0.075 + Math.sin(q) * 0.105 * (1 - 0.86 * f)); });
      k.cord('badge', sp, R * 0.026, skin, { cols: 6 });
      k.cord('badge', [S(-0.19, -0.045), S(0, -0.05), S(0.13, -0.03), S(0.19, 0.05)], R * 0.032, skin, { cols: 6 });
      for (const x of [0.16, 0.22]) k.cord('badge', [S(0.19, 0.05), S(x + 0.03, 0.11), S(x + 0.045, 0.14)], R * 0.011, skin, { cols: 5 });
      stud(k, 'metal', { p: P(0, -0.1, 0.29), n }, R * 0.05, skin);
      k.press([-0.5, 0, 0.5].flatMap((x) => [-0.4, 0, 0.4].map((y) => P(x, y, -0.15))), R * 0.45);
    },
  },
  {
    id: 'sloth-leafhat', label: 'Leaf hat', about: 'One leaf, one stalk, and a beetle that lives there.', slot: 'head',
    channels: { leaf: { kind: 'cloth', color: '#7cab4a' }, vein: { kind: 'cloth', color: '#4f7c33' }, shell: { kind: 'plastic', color: '#d8432f' }, dark: { kind: 'plastic', color: '#231c1a' } },
    build(k) {
      const c = crown(k, 6), s = c.skin, at = (a: number, f: number, lift = 0): Vector3 => { const long = 1.45 + 0.7 * Math.pow(Math.max(0, Math.sin(a)), 3) - 0.28 * Math.pow(Math.max(0, -Math.sin(a)), 6), r = f * long * (1 + 0.03 * Math.sin(a * 9) * f); return c.at(Math.cos(a) * r * 0.92, 0.34 - 0.36 * f * f + 0.1 * f * Math.abs(Math.cos(a)) - 0.12 * Math.pow(Math.max(0, Math.sin(a)) * f, 3) + lift + 0.03 * Math.cos(a * 7) * f, Math.sin(a) * r - 0.1); };
      for (const [l, g] of [[0.03, 1], [0, -1]]) sheet(k.sink('leaf'), 7, 44, (u, v, o) => void o.copy(at(u * TAU, Math.max(0.01, v), l)), () => s, new Vector3(0, g, 0).transformDirection(c.m), true);
      sweep(k.sink('vein'), Array.from({ length: 44 }, (_, i) => at((i / 44) * TAU, 1, 0.015)), c.r * 0.022, s, { closed: true, cols: 5 });
      k.cord('vein', [0, 0.25, 0.5, 0.75, 0.97].map((f) => at(Math.PI / 2, f, 0.045)), c.r * 0.03, s, { cols: 5 });
      k.cord('vein', [0, 0.35, 0.7, 0.95].map((f) => at(-Math.PI / 2, f, 0.045)), c.r * 0.03, s, { cols: 5 });
      for (const x of [1, -1]) for (const [f, z] of [[0.2, 0.75], [0.3, 0.2], [0.3, -0.35]]) { const a0 = z > 0 ? Math.PI / 2 : -Math.PI / 2; k.cord('vein', [at(a0, f * (z > 0 ? 1.3 : 0.5), 0.042), at(Math.atan2(z + 0.1, x * 0.5), 0.5, 0.042), at(Math.atan2(z + 0.25, x), 0.9, 0.04)], c.r * 0.018, s, { cols: 4 }); }
      k.cord('vein', [c.at(0, 0.34, -0.1), c.at(0.02, 0.62, -0.16), c.at(0.14, 0.86, -0.12), c.at(0.3, 0.92, 0)], c.r * 0.045, s, { cols: 7 });
      const b = at(0.7, 0.62, 0.05), m = frameAt(b, UP.clone().transformDirection(c.m), [0.4, 0, 1]), B = inside(m, c.r);
      k.bead('shell', B(0, 0.03, 0), [c.r * 0.12, c.r * 0.09, c.r * 0.14], s, { rows: 8, cols: 12 });
      k.bead('dark', B(0, 0.03, 0.13), c.r * 0.06, s, { rows: 6, cols: 8 });
      for (const [x, z] of [[0.065, 0.04], [-0.065, 0.04], [0.06, -0.05], [-0.06, -0.05]]) k.bead('dark', B(x, 0.1, z), c.r * 0.024, s, { rows: 4, cols: 7 });
    },
  },
  {
    id: 'sloth-scarf', label: 'Knitted scarf', about: 'Two rounds of wool with fringed ends. It was meant for a giraffe and shrank.', slot: 'neck',
    channels: { wool: { kind: 'knit', color: '#d9583b' }, band: { kind: 'knit', color: '#f2dfb4' } },
    build(k) {
      const a = k.need('neck'), w = a.r * 0.4, t = a.r * 0.16, one = k.strap('wool', a.at.clone().addScaledVector(a.ahead, -w * 0.3), a.ahead, { wide: w, thick: t, round: true, skin: k.skinAt });
      k.strap('wool', a.at.clone().addScaledVector(a.ahead, w * 0.34), a.ahead.clone().add(new Vector3(0.12, 0.14, 0)).normalize(), { wide: w * 0.94, thick: t * 1.05, round: true, skin: k.skinAt });
      const q = one[Math.round(one.length * 0.42)], down = new Vector3(0, -1, 0).lerp(a.ahead.clone().negate(), 0.12);
      pad(k, 'wool', frameAt(q.p.clone().addScaledVector(q.n, t * 0.3), q.n, down), [w * 0.42, t * 1.1, w * 0.46], k.skinAt(q.p), 0.3);
      for (const [dx, len] of [[0.14, 1.75], [-0.3, 1.3]]) {
        const at = q.p.clone().add(new Vector3(dx * a.r, 0, 0)), pts = [at.clone()], off = t * (dx > 0 ? 1.05 : 0.7);
        for (let i = 1; i <= 7; i++) { const p = pts[i - 1].clone().addScaledVector(down.clone().add(new Vector3(dx * 0.4, 0, 0)).normalize(), (len * a.r) / 7), on = k.flesh.onto(p, true); if (p.clone().sub(on.p).dot(on.n) < off) p.copy(on.p).addScaledVector(on.n, off); pts.push(p); }
        const n = q.n.clone().setY(0).normalize(), c = curve(pts);
        ribbon(k, 'wool', pts, w * 0.52, t * 0.36, n);
        for (const f of [0.6, 0.78]) ribbon(k, 'band', [c(f - 0.035), c(f), c(f + 0.035)], w * 0.535, t * 0.42, n);
        for (let i = -3; i <= 3; i++) k.lock(pts[7].clone().add(new Vector3((i / 3) * w * 0.44, 0, 0)), down, { len: a.r * 0.3, wide: w * 0.08, sink: i % 2 ? 'band' : 'wool', belly: 0.7, skin: k.skinAt(pts[7]) });
      }
    },
  },
  {
    id: 'sloth-socks', label: 'Bed socks', about: 'Four, knitted, with the toes let out for the hooks.', slot: 'feet',
    channels: { wool: { kind: 'stripe', color: '#6aa3a8' }, cuff: { kind: 'knit', color: '#f2dfb4' } },
    build(k) {
      k.sides((_s, side) => {
        for (const [foot, up, from] of [['Paw', 'Hand', 'Forearm'], ['Toe', 'Foot', 'Shin']] as const) {
          const f = v3(k.j(side + foot)), a = v3(k.j(side + up)), b = v3(k.j(side + from)), top = a.clone().lerp(b, 0.42), way = curve([f.clone().add(new Vector3(0, 0, 0.012)), f, a, top]), skin = k.chain([side + from, side + up, side + foot]), n = 13, cols = 14, rings: Vector3[][] = [];
          for (let i = 0; i <= n; i++) {
            const g = i / n, c = way(g), d = way(Math.min(1, g + 0.04)).sub(way(Math.max(0, g - 0.04))).normalize(), x = new Vector3(1, 0, 0).addScaledVector(d, -d.x).normalize(), y = new Vector3().crossVectors(d, x);
            rings.push(Array.from({ length: cols }, (_, j) => { const q = (j / cols) * TAU, e = x.clone().multiplyScalar(Math.cos(q)).addScaledVector(y, Math.sin(q)), hit = k.flesh.hit(c, e, 0.075), p = c.clone().addScaledVector(e, Math.min(0.062, hit ? hit.distanceTo(c) : 0.03) + 0.0055 + 0.0012 * Math.cos(q * 7)); p.y = Math.max(p.y, 0.0015); return p; }));
          }
          sheet(k.sink('wool'), n, cols, (u, v, o) => void o.copy(rings[Math.round(v * n)][Math.round(u * cols) % cols]), (p) => skin(p), (p) => { const g = [0, 0.33, 0.66, 1].map((v) => way(v)).reduce((m, q) => (q.distanceToSquared(p) < m.distanceToSquared(p) ? q : m)); return p.clone().sub(g); }, true);
          sweep(k.sink('cuff'), rings[n].map((p) => p.clone()), 0.0095, (p) => skin(p), { closed: true, cols: 7 });
          sweep(k.sink('cuff'), rings[0].map((p) => p.clone()), 0.0045, (p) => skin(p), { closed: true, cols: 6 });
          k.press(rings.flat(), 0.022, { nor: rings.flatMap((q, i) => q.map((p) => p.clone().sub(way(i / n)).normalize())) });
        }
      });
    },
  },
];

registerSpecies({
  id: 'sloth',
  label: 'Sloth',
  about: 'It has found out how little one needs to do, and does it upside down. In here too: the koala, the wombat and the slow loris, who came to much the same conclusion, and a sloth as big as an elephant, who did not.',
  group: 'jungle',
  plan: 'quadruped',
  scale: 0.72,
  sliders: {
    arms: { label: 'Arms', min: 0.7, max: 1.4 }, legs: { label: 'Legs', min: 0.75, max: 1.4 }, long: { label: 'Length', min: 0.8, max: 1.25 }, bulk: { label: 'Bulk', min: 0.7, max: 1.35 }, neck: { label: 'Neck', min: 0.7, max: 1.8 }, head: { label: 'Head', min: 0.6, max: 1.5 },
    snout: { label: 'Snout', min: 0.6, max: 2.2 }, cheeks: { label: 'Cheeks', min: 0.8, max: 1.4 }, eyes: { label: 'Eyes', min: 0.7, max: 1.6 }, ears: { label: 'Ears', min: 0.6, max: 1.6 }, claws: { label: 'Claws', min: 0.4, max: 1.6 }, fur: { label: 'Fur', min: 0, max: 1.8 }, tail: { label: 'Tail', min: 0.4, max: 6 },
  },
  options: { form: { label: 'Build', values: ['sloth', 'koala', 'wombat', 'loris'] }, claws: { label: 'Hooks on its hands', values: ['three', 'two'] }, branch: { label: 'Its own branch', values: ['shown', 'none'] } },
  patterns: ['shaggy', 'mossy', 'maned', 'patched', 'blond'],
  colors: { coat: '#8f7f66', dark: '#443629', light: '#c9b68f', mask: '#e6d6b2', algae: '#7f9a4c', moss: '#a9bd5a', mane: '#241c18', patch: '#e59a3a', nose: '#3a2b24', eyes: '#3a2214', earIn: '#c9a58a', claw: '#d9c79c', pink: '#d99a90', bark: '#6e543b', leaf: '#6f9a45' },
  breeds: {
    threetoed: { label: 'Three-toed sloth', about: 'Smiles at everything. It is only the way its face is made, but nobody has told it.' , pattern: 'mossy' },
    twotoed: { label: 'Two-toed sloth', about: 'Blonder, bigger-eyed and with two hooks less. Awake at night, if that is the word.', size: 1.1, pattern: 'blond', options: { claws: 'two' }, body: { arms: 0.94, legs: 1.12, head: 1.04, snout: 1.7, eyes: 1.35, ears: 1.25, neck: 0.85, fur: 1.15, claws: 1.1 }, colors: { coat: '#b0895c', dark: '#6d4a2c', light: '#e5cb9b', mask: '#eedcb8', nose: '#c08674', eyes: '#5a3418', claw: '#b9a27c' } },
    baby: { label: 'Baby sloth', about: 'Lives on its mother\'s belly, where the view is mostly mother.', size: 0.42, pattern: 'shaggy', body: { arms: 0.9, long: 0.84, bulk: 0.92, head: 1.36, snout: 0.7, eyes: 1.45, claws: 0.6, fur: 0.75, neck: 0.8 }, colors: { coat: '#a8967c', dark: '#5a4637', light: '#dccbab', mask: '#f3e8cf' }, manner: { tempo: 0.6 } },
    maned: { label: 'Maned sloth', about: 'Wears a black cape of its own hair, and takes it off once a year.', pattern: 'maned', body: { fur: 1.45, bulk: 1.04 }, colors: { coat: '#9c8460', dark: '#4a3626', light: '#cdb384', mask: '#cfa97a', nose: '#2b1f1a' } },
    golden: { label: 'Golden sloth', about: 'With the bright patch on its back that says something, very slowly, to other sloths.', pattern: 'patched', body: { fur: 0.9, arms: 1.08 }, colors: { coat: '#d3a352', dark: '#6e4524', light: '#f3d794', mask: '#fbeecb', algae: '#b4b95a', patch: '#f07f2a', eyes: '#4a2a14' } },
    megathere: { label: 'Giant ground sloth', about: 'Of the ice age, and as heavy as an elephant. It did not hang from trees: it pulled them down.', size: 7.4, pattern: 'shaggy', body: { arms: 0.98, legs: 1.12, long: 1.06, bulk: 1.22, neck: 1.1, head: 0.84, snout: 2, eyes: 0.72, ears: 0.9, cheeks: 1.1, claws: 0.95, fur: 1.1, tail: 5 }, colors: { coat: '#8a5636', dark: '#45271a', light: '#bd8a5b', mask: '#a87a54', algae: '#8a7a4a', moss: '#a08a50', nose: '#2f211b', claw: '#5a4a3c' }, manner: { tempo: 0.6, neck: 6, tail: 0, tailRun: 6, wag: 5, graze: 50, bend: 90 }, gaits: { ...TROT, walk: { ...TROT.walk, time: 1.5 }, gallop: { ...TROT.gallop, time: 0.6, stride: 2.3, down: 0.36 } }, clips: GIANT },
    koala: { label: 'Koala', about: 'Sleeps for twenty hours, because it eats nothing but poison. In the other four it eats.', size: 1.05, options: { form: 'koala' }, pattern: 'shaggy', colors: { coat: '#9a9ba3', dark: '#5f6069', light: '#f1ede6', earIn: '#e6cfca', eyes: '#8a5a24', nose: '#26232a', claw: '#3a3336', pink: '#d99a90' }, manner: { neck: 0, head: 0, tempo: 0.8, graze: 40, bend: 60, low: false }, gaits: TROT, clips: BEAR },
    wombat: { label: 'Wombat', about: 'A furnished bulldozer. It leaves square droppings, so that they do not roll off the stone.', size: 1.35, options: { form: 'wombat' }, body: { arms: 0.82, legs: 0.82, bulk: 1.12, head: 1.14, ears: 0.8, snout: 1.1 }, pattern: 'shaggy', colors: { coat: '#85684f', dark: '#463325', light: '#bfa07c', earIn: '#c99b86', eyes: '#2a1a10', nose: '#33262a', claw: '#4a3d33' }, manner: { neck: 0, head: 0, tempo: 1, graze: 40, bend: 60, low: true }, gaits: TROT, clips: LOAF },
    loris: { label: 'Slow loris', about: 'All eyes, and never in a hurry. The one with the sweet face is the one with the poisonous bite.', size: 0.44, options: { form: 'loris', claws: 'three' }, pattern: 'blond', colors: { coat: '#b98f63', dark: '#5c3a24', light: '#f3e4c8', earIn: '#d9a488', eyes: '#c8701e', nose: '#6b4236', pink: '#d99a86' }, manner: { neck: 4, head: 0, tempo: 0.7, graze: 45, bend: 70, low: false }, gaits: { ...TROT, walk: { ...TROT.walk, time: 1.8 }, gallop: { ...TROT.gallop, time: 0.66, down: 0.36, stride: 2.4, flex: [44, 24], curl: 36, tip: 24 } }, clips: LORISES },
  },
  jawOpen: 9,
  lidShut: 92,
  fur: null,
  channels: { claw: { kind: 'plastic', color: 'claw' }, nose: { kind: 'rubber', color: 'nose' }, tooth: { kind: 'plastic', color: '#efe2c0' }, tongue: { kind: 'skin', color: 'pink' }, tuft: { kind: 'hair', color: 'light', ink: false }, whisker: { kind: 'plastic', color: 'dark', ink: false }, bark: { kind: 'leather', color: 'bark' }, leaf: { kind: 'cloth', color: 'leaf' } },
  manner: { neck: 8, head: -4, tail: 0, tailRun: 0, curl: 0, wag: 0, wagRate: 0.3, graze: 45, bend: 90, low: false, tempo: 0.4 },
  gaits: GOING,
  skeleton(t) {
    const m = lookOf(t), s = quadruped(m.q), g = GRIP * (0.4 + 0.6 * Math.min(1.1, t.body.arms, t.body.legs * 1.06)), root = s.at[0], paw = s.j('LeftPaw');
    s.bone('Tongue', 'Jaw', m.h(0, -0.034, 0.055));
    // (where the branch is that it hangs from, and the sprig in its hand: `props`)
    return s.bone('Stem', s.names[0], [0, root.y, root.z]).bone('Branch', 'Stem', [0, root.y - g / TINY, root.z]).bone('Sprig', 'LeftPaw', [paw[0], paw[1], paw[2] + 0.004]);
  },
  flesh(k) {
    const f = k.flesh, m = lookOf(k.traits), w = k.b('bulk'), { h, hs, form } = m, B = BUILDS[form], n = [1, 2].map((i) => k.j('Neck' + i)), ground = k.b('tail') > 3, u = (0.7 + 0.3 * w) * (ground ? 1.32 : 1);
    f.cell = B.cell;
    trunk(k, B.bands(w).map(([b, z, x, y0, y1]) => { const g = ground && (b === 'Hips' || b === 'Loin') ? 1.24 : 1; return [b, z, x * g, y0 * g, y1 * g] as Band; }), { join: 0.04, low: 0.05 });
    f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Head'], k: 0.036, keys: [{ p: [0, n[0][1] - 0.008, n[0][2] - 0.02], r: [B.neck[0][0] * w, B.neck[0][1], B.neck[0][2]] }, { p: [0, n[1][1] - 0.004, n[1][2]], r: [B.neck[1][0] * (0.5 + 0.5 * w), B.neck[1][1], B.neck[1][2]] }, { p: h(0, 0.002, 0.0), r: B.head.map((v) => v * hs) as V3 }] });
    head(k, m);
    f.both(() => {
      const bl = k.j('LeftBlade'), ua = k.j('LeftUpperArm');
      f.ball({ part: 'trunk', bone: 'LeftBlade', at: [lerp(bl[0], ua[0], 0.5), lerp(bl[1], ua[1], 0.55), lerp(bl[2], ua[2], 0.45)], r: [B.blade[0] * w * 1.1, B.blade[1] * 1.15, B.blade[1] * 1.05], k: 0.045 });
      leg(k, 'fore', 'foreleg', FORE, B.fore(w, u), { join: 0.036, k: 0.012, more: () => paw(k, k.j('LeftPaw'), 'LeftPaw', form, true) });
      leg(k, 'hind', 'hindleg', HIND, B.hind(w * (ground ? 1.25 : 1), u * (ground ? 1.12 : 1)), { join: 0.04, k: 0.012, more: () => paw(k, k.j('LeftToe'), 'LeftToe', form, false) });
    });
    const T = k.skel.roles.tail, te = k.j(T[T.length - 1]), t0 = k.j(T[0]), big = Math.max(0, k.b('tail') - 1), fat = (form === 'wombat' || form === 'koala' ? 0.02 : 0.019) * (1 + 0.8 * big);
    f.limb('tail', 0.025, () => f.tube({ part: 'tail', bones: ['Hips', ...T], k: 0.02, keys: [{ p: [0, t0[1] + 0.012, t0[2] + 0.06], r: fat * 1.35 }, { p: t0, r: fat * 1.1 }, { p: te, r: fat * 0.72 }, { p: [0, te[1] - 0.012 * (1 + big), te[2] - 0.016 * (1 + 1.4 * big)], r: fat * 0.36 }] }));
    f.finer('y', 0, 0.045, 1.3);
    { const y = smileOf(m, k.b('snout')).corner[1]; f.finer('y', y - 0.022 * hs, y + 0.012 * hs, 1.35); }
    f.finer('z', h(0, 0, 0.0)[2], h(0, 0, 0.2)[2], form === 'wombat' ? 1.5 : 1.85);
  },
  paint,
  parts,
  fine: (_x, _y, z, k) => (z > k.j('Head')[2] ? 1.9 : 1),
  clips: tidied(CLIPS),
  wear: WEAR,
});
