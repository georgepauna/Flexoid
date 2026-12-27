import { carried, down, graze, HUNTING, QUADRUPED } from '../clips/quadruped';
import { stride } from '../gait';
import { lean, path, pulse, riseOf, sole, step, tilt, within } from '../hoppers';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import { Matrix4, Vector3 } from 'three';
import { sweep } from '../../core/builder';
import { clamp, lerp, TAU } from '../../core/math';
import { v3 } from '../kit';
import { buckle } from '../wear';
import { cells, edge, noise, spots, strokes } from '../paint';
import type { QuadJoints, V3, YZ } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits } from '../types';
import { bones, build, Build, clip, combed, crown, CURLED, DIG, Face, fingers, frameAt, fringe, fur, hands, hoop, jag, JUMP, lipLine, Make, Now, pad, plate, PROWL_CHANNELS, reach, remember, SCARED, showing, SITTING, sliders, squat, standing, turned, UP } from '../prowlers';
import { beats, call, Frame, frame, longer, Rider, riderBones, riders, sail, sailBones, spread, talons, visage } from '../pouched';

/** Five ways to stand: a possum's on whole soles, a devil's all shoulders, a glider's low and light, a hopper's on long feet under a high rump, a wolf's on its toes. One unit is 80 cm. */
const FRAMES: Record<string, QuadJoints & { look: Frame }> = {
  climber: {
    body: [0.304, 0], loin: [0.328, -0.1], hips: [0.304, -0.205], chest: [0.286, 0.1],
    neck: [[0.298, 0.172], [0.31, 0.207]], head: [0.322, 0.24], jaw: [0.315, 0.276], tail: [],
    fore: { x: 0.074, foot: 0.076, blade: [0.362, 0.128], shoulder: [0.242, 0.196], elbow: [0.165, 0.122], wrist: [0.05, 0.142], ball: [0.018, 0.17] },
    hind: { x: 0.076, foot: 0.088, hip: [0.262, -0.214], knee: [0.16, -0.125], hock: [0.034, -0.262], ball: [0.018, -0.188] },
    look: { bands: [['Hips', -0.09, 0.022, 0.065, 0.048], ['Hips', -0.02, 0.082, 0.105, 0.096], ['Loin', 0, 0.09, 0.15, 0.108], ['Body', 0.02, 0.09, 0.152, 0.106], ['Chest', 0.03, 0.086, 0.128, 0.094], ['Chest', 0.115, 0.05, 0.086, 0.07]], neck: [[0.07, 0.064, 0.076], [0.062, 0.056, 0.064], [0.052, 0.046, 0.048]], leg: 0.9, muscle: 0.98 },
  },
  shoulders: {
    body: [0.306, 0], loin: [0.302, -0.1], hips: [0.272, -0.195], chest: [0.306, 0.1],
    neck: [[0.322, 0.168], [0.332, 0.2]], head: [0.336, 0.232], jaw: [0.322, 0.27], tail: [],
    fore: { x: 0.094, foot: 0.096, blade: [0.39, 0.12], shoulder: [0.262, 0.19], elbow: [0.175, 0.118], wrist: [0.052, 0.138], ball: [0.018, 0.168] },
    hind: { x: 0.08, foot: 0.088, hip: [0.238, -0.205], knee: [0.152, -0.118], hock: [0.036, -0.252], ball: [0.018, -0.182] },
    look: { bands: [['Hips', -0.09, 0.024, 0.06, 0.052], ['Hips', -0.02, 0.08, 0.1, 0.102], ['Loin', 0, 0.09, 0.135, 0.114], ['Body', 0.02, 0.1, 0.15, 0.122], ['Chest', 0.03, 0.1, 0.146, 0.122], ['Chest', 0.115, 0.066, 0.108, 0.098]], neck: [[0.1, 0.084, 0.1], [0.094, 0.076, 0.088], [0.078, 0.058, 0.062]], leg: 1, muscle: 1.12 },
  },
  light: {
    body: [0.2, 0.02], loin: [0.215, -0.08], hips: [0.2, -0.18], chest: [0.194, 0.125],
    neck: [[0.212, 0.19], [0.234, 0.222]], head: [0.256, 0.25], jaw: [0.249, 0.283], tail: [],
    fore: { x: 0.056, foot: 0.066, blade: [0.24, 0.15], shoulder: [0.165, 0.2], elbow: [0.112, 0.138], wrist: [0.036, 0.156], ball: [0.014, 0.18] },
    hind: { x: 0.058, foot: 0.074, hip: [0.172, -0.19], knee: [0.112, -0.112], hock: [0.025, -0.225], ball: [0.014, -0.162] },
    look: { bands: [['Hips', -0.082, 0.016, 0.05, 0.036], ['Hips', -0.014, 0.055, 0.075, 0.066], ['Loin', 0, 0.06, 0.088, 0.074], ['Body', 0, 0.062, 0.09, 0.076], ['Chest', -0.01, 0.062, 0.084, 0.071], ['Chest', 0.066, 0.046, 0.062, 0.056]], neck: [[0.056, 0.05, 0.054], [0.052, 0.046, 0.049], [0.047, 0.04, 0.043]], leg: 0.66, muscle: 0.95 },
  },
  hopper: {
    body: [0.294, -0.02], loin: [0.316, -0.11], hips: [0.272, -0.2], chest: [0.256, 0.07],
    neck: [[0.28, 0.132], [0.31, 0.164]], head: [0.34, 0.192], jaw: [0.333, 0.228], tail: [],
    fore: { x: 0.058, foot: 0.048, blade: [0.308, 0.09], shoulder: [0.212, 0.146], elbow: [0.138, 0.092], wrist: [0.04, 0.132], ball: [0.016, 0.155] },
    hind: { x: 0.088, foot: 0.092, hip: [0.232, -0.186], knee: [0.178, -0.048], hock: [0.028, -0.236], ball: [0.018, -0.106] },
    look: { bands: [['Hips', -0.09, 0.02, 0.1, 0.066], ['Hips', -0.02, 0.09, 0.15, 0.122], ['Loin', 0, 0.09, 0.182, 0.13], ['Body', 0.01, 0.084, 0.168, 0.116], ['Chest', 0.02, 0.08, 0.122, 0.09], ['Chest', 0.088, 0.052, 0.08, 0.066]], neck: [[0.066, 0.06, 0.068], [0.058, 0.052, 0.058], [0.052, 0.046, 0.048]], leg: 0.84, muscle: 1, haunch: 1.24 },
  },
  runner: {
    body: [0.39, 0], loin: [0.402, -0.13], hips: [0.376, -0.25], chest: [0.378, 0.125],
    neck: [[0.412, 0.205], [0.448, 0.252]], head: [0.482, 0.292], jaw: [0.472, 0.326], tail: [],
    fore: { x: 0.068, foot: 0.066, blade: [0.446, 0.14], shoulder: [0.322, 0.21], elbow: [0.226, 0.122], wrist: [0.076, 0.142], ball: [0.02, 0.172] },
    hind: { x: 0.068, foot: 0.076, hip: [0.326, -0.25], knee: [0.218, -0.146], hock: [0.112, -0.302], ball: [0.02, -0.236] },
    look: { bands: [['Hips', -0.09, 0.032, 0.07, 0.054], ['Hips', -0.02, 0.07, 0.118, 0.088], ['Loin', 0, 0.07, 0.136, 0.092], ['Body', 0.02, 0.07, 0.158, 0.096], ['Chest', 0.03, 0.07, 0.164, 0.092], ['Chest', 0.12, 0.054, 0.114, 0.074]], neck: [[0.068, 0.07, 0.086], [0.062, 0.06, 0.07], [0.054, 0.048, 0.052]], leg: 0.92, muscle: 1.04 },
  },
};
/** Tails from their root, against the hips [up, behind]: bare and curling, a fat carrot, a bottle brush, a mouse's, a stiff rod. */
const TAILS: Record<string, YZ[]> = {
  rat: [[0.004, -0.092], [-0.04, -0.152], [-0.1, -0.215], [-0.16, -0.285], [-0.205, -0.365], [-0.226, -0.452], [-0.22, -0.54], [-0.18, -0.612], [-0.122, -0.64]],
  carrot: [[0.006, -0.1], [-0.026, -0.162], [-0.066, -0.225], [-0.106, -0.29], [-0.138, -0.358], [-0.158, -0.428]],
  brush: [[0.004, -0.09], [-0.012, -0.165], [-0.032, -0.242], [-0.048, -0.322], [-0.056, -0.404], [-0.052, -0.486], [-0.036, -0.566]],
  mouse: [[-0.024, -0.098], [-0.082, -0.142], [-0.14, -0.2], [-0.186, -0.27], [-0.214, -0.35], [-0.226, -0.434], [-0.224, -0.518]],
  rod: [[0.012, -0.096], [-0.014, -0.172], [-0.058, -0.25], [-0.106, -0.326], [-0.154, -0.402], [-0.196, -0.478], [-0.23, -0.552]],
};
const POINT: Face = {
  skull: [0.059, 0.046, 0.068], at: [0.038, 0.034], cheek: { at: [0.036, 0.01, 0.036], r: [0.034, 0.033, 0.042] }, brow: 0.55, base: 0.078, long: 0.106,
  muzzle: [[-0.28, 0.022, 0.043, 0.031, 0.034], [0.2, 0.0145, 0.03, 0.0235, 0.0255], [0.62, 0.0085, 0.0195, 0.0165, 0.0185], [1, 0.0075, 0.0135, 0.0125, 0.0135]],
  jaw: [[-0.6, -0.009, 0.036, 0.02], [0.3, -0.0165, 0.0205, 0.013], [0.86, -0.0165, 0.0115, 0.009]], lips: [-0.02, -0.006, -0.0095],
  eye: [0.0325, 0.036, 0.09], eyeR: 0.0132, dir: [0.7, 0.1, 1], lid: 6, slant: 6,
  ear: { at: [0.044, 0.064, 0], way: [0.62, 0.78, -0.12], len: 0.05, wide: 0.035, face: [0.5, 0.05, 1] }, nose: [0.0125, 0.0135, 0.003],
};
/** An opossum's long white one, a brushtail's like a fox cub's, a glider's all eyes, a devil's all jaw, a quokka's that smiles, a bandicoot's drawn out like glue, a quoll's, a numbat's, a thylacine's. */
const FACES: Record<string, Face> = {
  opossum: POINT,
  brushtail: {
    ...POINT, skull: [0.064, 0.05, 0.067], at: [0.04, 0.034], cheek: { at: [0.038, 0.012, 0.034], r: [0.036, 0.035, 0.042] }, base: 0.076, long: 0.062,
    muzzle: [[-0.45, 0.022, 0.045, 0.031, 0.033], [0.25, 0.015, 0.033, 0.025, 0.026], [0.7, 0.0105, 0.0245, 0.0195, 0.0205], [1, 0.0095, 0.018, 0.0155, 0.016]],
    jaw: [[-0.9, -0.008, 0.037, 0.02], [0.2, -0.015, 0.0235, 0.0135], [0.84, -0.0155, 0.0145, 0.01]], lips: [-0.06, -0.005, -0.0085],
    eye: [0.037, 0.041, 0.084], eyeR: 0.0165, dir: [0.7, 0.1, 1], lid: 4, ear: { at: [0.043, 0.074, 0.002], way: [0.46, 0.88, -0.08], len: 0.074, wide: 0.032, face: [0.5, 0, 1], tip: 0.45 }, nose: [0.0145, 0.0145, 0.003],
  },
  glider: {
    ...POINT, skull: [0.06, 0.048, 0.06], at: [0.037, 0.028], cheek: { at: [0.032, 0.012, 0.03], r: [0.032, 0.032, 0.036] }, brow: 0.4, base: 0.066, long: 0.04,
    muzzle: [[-0.6, 0.021, 0.041, 0.03, 0.031], [0.2, 0.0155, 0.0285, 0.0225, 0.023], [0.7, 0.0115, 0.0195, 0.0165, 0.017], [1, 0.011, 0.0135, 0.0125, 0.0125]],
    jaw: [[-1.1, -0.007, 0.033, 0.018], [0.2, -0.0125, 0.0205, 0.012], [0.82, -0.012, 0.0115, 0.0085]], lips: [-0.1, -0.003, -0.0055],
    eye: [0.0365, 0.037, 0.069], eyeR: 0.0218, dir: [0.82, 0.14, 1], lid: 0, slant: 6, ear: { at: [0.044, 0.064, -0.004], way: [0.72, 0.68, -0.1], len: 0.058, wide: 0.033, face: [0.5, 0.1, 1], tip: 0.3 }, nose: [0.0135, 0.0105, 0.002],
  },
  devil: {
    ...POINT, skull: [0.083, 0.056, 0.076], at: [0.034, 0.034], cheek: { at: [0.056, 0.004, 0.036], r: [0.05, 0.05, 0.058] }, brow: 1.1, base: 0.088, long: 0.068,
    muzzle: [[-0.5, 0.017, 0.06, 0.039, 0.042], [0.2, 0.0125, 0.047, 0.032, 0.035], [0.68, 0.0105, 0.0375, 0.026, 0.0285], [1, 0.0105, 0.0285, 0.0205, 0.0225]],
    jaw: [[-0.95, -0.02, 0.05, 0.026], [0.2, -0.0245, 0.036, 0.0175], [0.8, -0.0235, 0.0235, 0.0125]], lips: [-0.36, -0.008, -0.0115],
    eye: [0.0455, 0.0375, 0.0955], eyeR: 0.0115, dir: [0.55, 0.08, 1], lid: 16, slant: -8, ear: { at: [0.06, 0.062, 0], way: [0.56, 0.82, -0.12], len: 0.056, wide: 0.036, face: [0.5, 0, 1], tip: 0.15 }, nose: [0.017, 0.019, 0.003],
  },
  quokka: {
    ...POINT, skull: [0.068, 0.054, 0.066], at: [0.038, 0.03], cheek: { at: [0.042, 0.004, 0.034], r: [0.042, 0.042, 0.044] }, brow: 0.5, base: 0.074, long: 0.046,
    muzzle: [[-0.6, 0.018, 0.052, 0.036, 0.037], [0.2, 0.011, 0.04, 0.0305, 0.03], [0.7, 0.007, 0.0315, 0.0245, 0.0235], [1, 0.006, 0.0235, 0.0195, 0.0185]],
    jaw: [[-1, -0.012, 0.04, 0.022], [0.2, -0.0215, 0.0275, 0.0145], [0.78, -0.0225, 0.0185, 0.0105]], lips: [-0.1, -0.0085, -0.0135],
    eye: [0.0455, 0.036, 0.073], eyeR: 0.0168, dir: [0.8, 0.08, 1], lid: 6, slant: 10, ear: { at: [0.046, 0.074, -0.004], way: [0.5, 0.86, -0.08], len: 0.044, wide: 0.032, face: [0.45, 0, 1] }, nose: [0.0125, 0.0155, 0.003],
  },
  bandicoot: {
    ...POINT, skull: [0.05, 0.041, 0.062], at: [0.034, 0.03], cheek: { at: [0.027, 0.01, 0.034], r: [0.028, 0.029, 0.04] }, base: 0.074, long: 0.138,
    muzzle: [[-0.2, 0.02, 0.037, 0.027, 0.029], [0.16, 0.0135, 0.0255, 0.0195, 0.0215], [0.5, 0.007, 0.0165, 0.0135, 0.0155], [0.84, 0.0025, 0.0115, 0.0098, 0.0112], [1, 0.0015, 0.0095, 0.0085, 0.0095]],
    jaw: [[-0.45, -0.007, 0.03, 0.017], [0.22, -0.0135, 0.0165, 0.0112], [0.74, -0.0165, 0.0092, 0.0078]], lips: [0.04, -0.005, -0.0115],
    eye: [0.0295, 0.034, 0.079], eyeR: 0.0118, dir: [0.85, 0.1, 1], ear: { at: [0.03, 0.06, 0], way: [0.36, 0.93, -0.1], len: 0.07, wide: 0.026, face: [0.55, 0, 1], tip: 0.55 }, nose: [0.005, 0.0105, 0.004],
  },
  quoll: {
    ...POINT, skull: [0.06, 0.044, 0.068], cheek: { at: [0.036, 0.01, 0.038], r: [0.033, 0.031, 0.042] }, long: 0.078,
    muzzle: [[-0.4, 0.022, 0.043, 0.029, 0.031], [0.22, 0.0155, 0.031, 0.0225, 0.024], [0.68, 0.0115, 0.0225, 0.0175, 0.019], [1, 0.0105, 0.0165, 0.014, 0.015]],
    jaw: [[-0.8, -0.008, 0.035, 0.018], [0.25, -0.0145, 0.022, 0.0125], [0.84, -0.0145, 0.0135, 0.0095]], lips: [-0.1, -0.005, -0.008],
    eye: [0.0335, 0.0365, 0.0885], eyeR: 0.0142, dir: [0.65, 0.1, 1], lid: 6, slant: 0, ear: { at: [0.045, 0.062, 0], way: [0.58, 0.8, -0.12], len: 0.05, wide: 0.034, face: [0.5, 0.05, 1], tip: 0.2 }, nose: [0.0145, 0.0135, 0.003],
  },
  numbat: {
    ...POINT, skull: [0.052, 0.041, 0.064], at: [0.034, 0.032], cheek: { at: [0.029, 0.011, 0.034], r: [0.029, 0.029, 0.04] }, base: 0.074, long: 0.112,
    muzzle: [[-0.25, 0.021, 0.037, 0.027, 0.028], [0.2, 0.015, 0.0245, 0.0195, 0.0205], [0.6, 0.0105, 0.0165, 0.0145, 0.015], [1, 0.0085, 0.0115, 0.0105, 0.0105]],
    jaw: [[-0.55, -0.005, 0.03, 0.017], [0.25, -0.0095, 0.0165, 0.0105], [0.84, -0.01, 0.0095, 0.0075]], lips: [0.02, -0.003, -0.0055],
    eye: [0.0305, 0.036, 0.082], eyeR: 0.0122, dir: [0.85, 0.06, 1], lid: 8, slant: 0, ear: { at: [0.034, 0.066, -0.002], way: [0.3, 0.95, -0.06], len: 0.052, wide: 0.022, face: [0.6, 0, 1], tip: 0.5 }, nose: [0.011, 0.0105, 0.003],
  },
  thylacine: {
    ...POINT, skull: [0.058, 0.044, 0.07], at: [0.036, 0.036], cheek: { at: [0.036, 0.008, 0.038], r: [0.034, 0.033, 0.046] }, brow: 0.9, base: 0.082, long: 0.116,
    muzzle: [[-0.3, 0.02, 0.044, 0.031, 0.035], [0.18, 0.015, 0.0325, 0.0245, 0.027], [0.6, 0.0125, 0.0255, 0.0205, 0.023], [1, 0.0125, 0.0215, 0.0175, 0.0195]],
    jaw: [[-0.55, -0.012, 0.037, 0.021], [0.25, -0.0185, 0.0245, 0.015], [0.86, -0.0175, 0.0165, 0.0115]], lips: [-0.16, -0.006, -0.0085],
    eye: [0.0325, 0.0375, 0.0915], eyeR: 0.0108, dir: [0.65, 0.06, 1], lid: 14, slant: -2, ear: { at: [0.043, 0.064, -0.002], way: [0.36, 0.92, -0.1], len: 0.056, wide: 0.031, face: [0.45, 0, 1], tip: 0.15 }, nose: [0.018, 0.0155, 0.003],
  },
  bilby: {} as Face,
};
FACES.bilby = { ...FACES.bandicoot, long: 0.126, eye: [0.031, 0.035, 0.077], eyeR: 0.0125, ear: { at: [0.031, 0.058, -0.004], way: [0.42, 0.9, -0.22], len: 0.156, wide: 0.036, face: [0.62, 0.05, 1], tip: 0.42 } };

/** The corner of a quokka's mouth and on up its cheek [out, up, along the muzzle]. */
const SMILE: V3[] = [[0.05, -0.0095, 0.08], [0.0635, -0.0065, -0.1], [0.0735, 0.0025, -0.28], [0.0785, 0.0145, -0.44]];
const frameOf = (t: Traits) => FRAMES[t.options.frame] ?? FRAMES.climber;
const MAKE: Make = { joints: (t) => { const f = frameOf(t), [y, z] = f.hips; return { ...f, tail: (TAILS[t.options.tail] ?? TAILS.rat).map(([a, b]) => [Math.max(0.018, y + a), z + b] as YZ) }; }, face: (t) => FACES[t.options.face] ?? POINT, big: 1.3 };
const made = (t: Traits): Build => build(t, MAKE), brush = (t: Traits) => (t.body.brush ?? 1) * (0.5 + 0.5 * (t.body.fur ?? 1));
/** How long a tail's locks are, by the kind of tail (0: it has none). */
const locks = (t: Traits): number => ({ brush: 1.5, carrot: 0.55 })[t.options.tail as string]! * brush(t) || 0;
/** Where its young sit: one between the shoulders, looking where they are going, the others wherever there was room. */
const load = (m: Build, k: { b(n: string): number }): Rider[] => {
  const w = k.b('bulk'), F = 0.012 * k.b('fur'), { q } = m, top = (y: number, up: number) => y + up + F;
  return [
    { on: 'Chest', at: [0.014, top(q.chest[0], 0.132), q.chest[1] + 0.012], left: 8, up: 12, size: 1.5 },
    { on: 'Body', at: [0.084 * w, top(q.body[0], 0.082), q.body[1] - 0.05], left: 40, up: 6, size: 1.38 },
    { on: 'Body', at: [-0.08 * w, top(q.body[0], 0.09), q.body[1] - 0.075], left: -34, up: 16, size: 1.44 },
    { on: 'Loin', at: [0.016, top(q.loin[0], 0.12), q.loin[1] - 0.09], left: -150, up: 4, size: 1.34 },
  ];
};

// ---- how they move ---------------------------------------------------------------------------------------------------------------------------------
const SPANS = new WeakMap<object, Record<string, number>>();
/** How far a leg is from its hip to the ball of its foot, drawn out straight. */
const span = (p: APose, id: string): number => { let m = SPANS.get(p.skel); if (!m) SPANS.set(p.skel, (m = Object.fromEntries(p.skel.legs.map((l) => { const j = [...l.bones, l.toe].map((b) => p.skel.j(b)); return [l.id, 0.97 * j.slice(1).reduce((n, q, i) => n + Math.hypot(q[1] - j[i][1], q[2] - j[i][2]), 0)]; })))); return m[id]; };

const CALLS: Record<string, AnimalClip> = {
  opossum: call({ label: 'Click its teeth', beats: beats(4, 0.3, 0.21, 0.13), gape: 15, up: -8, jerk: 2, ears: 4, end: 1.2 }),
  young: call({ label: 'Sneeze for its mother', beats: [[0.3, 0.12], [0.55, 0.12], [1.05, 0.16]], gape: 17, up: 16, jerk: 6, end: 1.25 }),
  brushtail: call({ label: 'Cough like an old man on the roof', beats: beats(5, 0.32, 0.34, 0.24), gape: 27, up: 6, jerk: -7, shake: 1.6, ears: 20, end: 1.95 }),
  glider: call({ label: 'Yap like a dog the size of a thumb', beats: beats(6, 0.26, 0.24, 0.13), gape: 30, up: 24, jerk: 5, end: 1.6 }),
  devil: call({ label: 'Growl, and work itself up', beats: [[0.3, 0.7], [1.15, 0.45], [1.7, 0.95]], gape: 26, up: -14, jerk: 5, shake: 2.4, ears: 24, end: 2.6 }),
  quokka: call({ label: 'Squeak', beats: [[0.35, 0.16], [0.62, 0.3]], gape: 15, up: 15, jerk: 3, end: 1.05 }),
  bandicoot: call({ label: 'Snuffle and shriek', beats: [[0.22, 0.08], [0.36, 0.08], [0.5, 0.08], [0.8, 0.45]], gape: 21, up: 13, jerk: 4, ears: 26, end: 1.3 }),
  bilby: call({ label: 'Whicker', beats: beats(3, 0.3, 0.2, 0.12), gape: 11, up: 5, jerk: 2, ears: 30, end: 0.95 }),
  quoll: call({ label: 'Rasp like a saw', beats: beats(8, 0.25, 0.17, 0.12), gape: 30, up: -5, jerk: -4, shake: 1, ears: 28, end: 1.6 }),
  numbat: call({ label: 'Tut', beats: beats(5, 0.25, 0.26, 0.09), gape: 8, up: 6, jerk: 2, ears: -6, end: 1.5 }),
  thylacine: call({ label: 'Two coughs in the dark', beats: [[0.35, 0.22], [0.8, 0.28]], gape: 34, up: 24, jerk: 7, end: 1.15 }),
};

/** What a scream does: braced on spread forefeet, thrust forward, everything open that opens; `gape` how far, `high` the head up or low. */
const scream = (label: string, o: { gape: number; high: number; stamp?: number; long?: number }): AnimalClip => {
  const T = o.long ?? 2.2;
  return clip(label, 'voice', T, false, (p, t, _u, a) => {
    carried(p, a);
    const back = hold(t, 0, 0.26, 0.3, 0.5), k = hold(t, 0.28, 0.46, T - 0.62, T - 0.1), n = wave(t * 12.5) * hold(t, 0.46, 0.7, T - 0.9, T - 0.55), st = o.stamp ?? 0;
    p.z += -0.1 * back + 0.13 * k;
    p.y -= 0.07 * back + 0.06 * k;
    p.up += 5 * back + (o.high * 0.2 - 3) * k + 0.7 * n;
    p.spine({ arch: 12 * back + (st ? 6 : 10) * k });
    p.shift('F', { out: 0.13 * k });
    // one forefoot beats the ground, twice
    for (const [id, at] of [['FL', 0.7], ['FR', 1.05]] as const) { const b = hold(t, at, at + 0.11, at + 0.13, at + 0.21) * st; p.shift(id, { up: 0.16 * b, flex: 40 * b }); p.leg(id, { flat: 1 - 0.6 * b }); }
    p.neck({ up: -10 * back + o.high * 0.5 * k + 1.4 * n }).head({ up: -8 * back + o.high * 0.55 * k + 1.8 * n, left: 9 * k * wave((t - 0.28) * 0.9), tilt: 4 * k * wave((t - 0.28) * 0.45) });
    p.jaw(o.gape * hold(t, 0.32, 0.5, T - 0.75, T - 0.35) + 3 * n);
    p.turn('Tongue', -0.16 * o.gape * k + 5 * n);
    p.ears({ back: 34 * back + 16 * k, out: 10 * k });
    p.tail({ up: 12 * k, wave: 5 * k, at: t * 3 });
    p.blink(Math.max(0.5 * back, 0.42 * k));
  }, { marks: { scream: 0.48 } });
};
/** Dead, as far as anybody can see, `k` of the way: over on its side, curled in, its mouth open and its tongue out. */
const dead = (p: APose, k: number): void => {
  const q = Math.max(0, k);
  down(p, q);
  p.spine({ arch: 24 * q, left: 10 * q });
  p.neck({ up: 9 * q }).head({ up: 15 * q });
  p.jaw(17 * q);
  p.turn('Tongue', 26 * q, 34 * q);
  p.scales.set('Tongue', [1, 1, 1 + 0.7 * q]);
  p.tail({ up: 6 * q, curl: 34 * q, sweep: 10 * q });
  p.ears({ back: 22 * q, out: 14 * q });
};
/** Up on its haunches with its hands together before its breast, `k` of the way; `up` and `ahead` move them, `own` one of them. */
const begging = (p: APose, a: ClipContext, k: number, o: { up?: number; ahead?: number; apart?: number; curl?: number; deg?: number } = {}, own?: (s: 1 | -1) => V3): void => {
  squat(p, a, k, o.deg ?? 52);
  hands(p, a, ramp(k, 0.25, 0.95), { ahead: o.ahead ?? 0.42, up: o.up ?? -0.42, apart: o.apart ?? 0.16, curl: o.curl ?? 42, splay: 18 }, own);
};

const CLIPS: Record<string, AnimalClip | null> = {
  ...HUNTING,
  ...CURLED,
  ...SITTING,
  Jump: JUMP,
  Scared: SCARED,
  Dig: DIG,
  // it is said to be a faint; nobody has ever got one to admit it
  PlayDead: clip('Drop dead', 'tricks', 2.6, false, (p, t, _u, a) => {
    carried(p, a);
    const fright = hold(t, 0.05, 0.16, 0.5, 0.75), sway = hold(t, 0.62, 0.9, 1.05, 1.35), fall = keys(t, [[1.12, 0], [1.62, 1.05], [1.76, 0.965], [1.9, 1.01], [2.02, 1]]), twitch = hold(t, 2.14, 2.17, 2.2, 2.32);
    p.y += 0.09 * hold(t, 0.05, 0.13, 0.15, 0.26) - 0.07 * fright;
    p.z -= 0.13 * ramp(t, 0.06, 0.24) * (1 - ramp(t, 1.1, 1.6));
    p.up += 8 * fright - 3 * sway;
    p.spine({ arch: 9 * fright });
    p.neck({ up: 12 * fright, left: 14 * sway }).head({ up: 5 * fright + 16 * sway, tilt: -20 * sway, left: 9 * sway });
    p.jaw(27 * fright);
    p.x += 0.07 * wave((t - 0.62) * 1.7) * sway;
    p.roll += -7 * wave((t - 0.62) * 1.7) * sway;
    p.shift('FL', { up: 0.1 * hold(t, 0.8, 0.9, 1, 1.1) });
    dead(p, fall);
    p.turn('LeftFoot', 20 * twitch).turn('LeftThigh', -8 * twitch);
    p.ears({ back: 24 * fright });
    p.tail({ up: 10 * fright, wave: 8 * fright, at: t * 5 });
    p.blink(Math.max(keys(t, [[0.6, 0], [0.95, 0.65], [1.1, 0.4], [1.55, 1], [2.6, 1]]), 0));
  }, { into: 'Feign', marks: { drop: 1.6 } }),
  Feign: clip('Stay dead', 'tricks', 8, true, (p, t, u, a) => {
    carried(p, a);
    dead(p, 1);
    // is he gone?
    const peep = hold(t, 3.1, 3.3, 5.3, 5.45), l = keys(t, [[3.3, 0], [3.7, 22], [4.2, 22], [4.5, -22], [5, -22], [5.3, 0]]);
    p.breathe(u * 2, 0.4);
    p.look(l * peep, 6 * peep);
    p.ears({ back: -18 * hold(t, 2.7, 2.8, 5.2, 5.5), turn: 26 * hold(t, 2.7, 2.8, 3.2, 3.5) }, 'L');
    p.head({ up: 3 * peep });
    p.turn('LeftFoot', 12 * hold(t, 6.4, 6.44, 6.48, 6.6));
    p.tail({ wave: 2 * hold(t, 3, 3.3, 5, 5.5), at: t });
    p.blink(Math.max(1 - 0.62 * peep, hold(t, 5.3, 5.45, 7.9, 8)));
  }),
  ComeRound: clip('Come back to life', 'tricks', 3.2, false, (p, t, _u, a) => {
    carried(p, a);
    const k = 1 - keys(t, [[1.3, 0], [2.1, 1.03], [2.4, 1]]), look = hold(t, 0.45, 0.8, 1.35, 1.8), w = hold(t, 2.35, 2.5, 2.75, 3.05);
    dead(p, k);
    p.neck({ up: 12 * look }).head({ up: 7 * look, left: 17 * look * wave((t - 0.45) * 1.05), tilt: 9 * w * wave(t * 6) });
    p.spine({ twist: 5 * w * wave(t * 6 + 0.2) });
    p.jaw(-9 * look * k);
    p.ears({ back: -26 * look * k, turn: 18 * look });
    p.tail({ wave: 7 * w, at: t * 3 });
    p.blink(Math.max(1 - ramp(t, 0.12, 0.4), blinks(t, 0.75, 1.5), 0.6 * w));
  }, { into: 'Idle' }),
  Scream: null,
  WashFace: clip('Wash its face', 'tricks', 4, true, (p, t, u, a) => {
    carried(p, a);
    // both hands down over the muzzle from behind the ears, again and again; then they are licked
    const rub = hold(t, 0.25, 0.6, 2.6, 2.95), lick = hold(t, 2.85, 3.05, 3.65, 3.9), w = wave(t * 1.5 - 0.1), s = F2(a);
    p.neck({ up: -8 * rub - 5 * lick + 5 * w * rub }).head({ up: -15 * rub - 12 * lick + 9 * w * rub, tilt: 8 * rub * wave(t * 0.5) });
    begging(p, a, 1, { up: -0.42 + 0.24 * rub + 0.1 * lick + 0.13 * w * rub * s, ahead: 0.42 + 0.16 * rub + 0.12 * lick - 0.05 * w * rub, apart: 0.16 + 0.1 * rub * (0.6 + 0.4 * w) - 0.05 * lick, curl: 44 + 20 * rub }, (g) => [0, 0.04 * wave(t * 1.5 + 0.15 * g) * rub, 0]);
    p.ears({ back: 8 + 17 * rub * Math.max(0, w) });
    p.jaw(6 * lick * (1 + wave(t * 4.5)));
    p.turn('Tongue', 8 * lick * wave(t * 4.5));
    p.tail({ wave: 4, at: u });
    p.blink(Math.max(0.9 * rub, 0.3 * lick, blinks(t, 0.1)));
  }),
  CarryYoung: null,
  Launch: null,
  Glide: null,
  Alight: null,
  Smile: null,
  Termites: null,
};
/** How far up its own face a hand goes: the glider's arms are short for its eyes. */
const F2 = (a: ClipContext): number => (a.options.frame === 'light' ? 0.8 : 1);
/** The clips of a mother with her young on her back: she goes slowly, and counts them. */
const CARRY: Record<string, AnimalClip> = {
  CarryYoung: clip('Carry the young, and count them', 'move', 'walk', true, (p, t, u, a) => {
    carried(p, a, 0.3);
    const look = hold(t, 0.3, 0.38, 0.62, 0.72), n = wave(t * 12) * hold(t, 0.36, 0.42, 0.58, 0.64);
    p.y -= 0.05;
    stride(p, { ...a.gaits.walk, roll: (a.gaits.walk.roll ?? 0) * 1.5, bend: (a.gaits.walk.bend ?? 0) * 1.2 }, u, { much: 0.85 });
    p.level(0.6);
    p.neck({ left: 48 * look, up: 14 * look }).head({ left: 38 * look, up: 8 * look + 3 * n, tilt: 12 * look });
    p.spine({ left: 14 * look });
    p.ears({ turn: 12 * look, back: 4 * wave(u * 2) });
    p.tail({ up: 14, curl: 26, wave: 6, at: u });
    p.blink(blinks(t * 5, 1.3, 2.6, 4.4));
  }, { strides: 5, speed: 0.75 }),
};
/** Four feet out to the corners of the sky, `open` of the way from drawn out long. */
const corners = (p: APose, a: ClipContext, k: number, open: number, flap = 0): void => {
  const now = new Now(p, a);
  for (const l of p.skel.legs) {
    const fore = l.kind === 'fore', hip = l.bones[0], R = span(p, l.id), at = now.at(fore ? 'Chest' : 'Hips', ((q: V3): V3 => [q[0] + l.side * R * (fore ? 0.93 : 0.66) * open, q[1] - 0.012 - 0.03 * (1 - open) + 0.006 * wave(flap + l.side * 0.2), q[2] + R * lerp(fore ? 0.85 : -0.82, fore ? 0.2 : -0.52, open)])(p.skel.j(hip)));
    reach(p, a, l.id, at, k);
    Object.assign(p.legs[l.id], { flat: 1 - k, lay: 0, curl: (fore ? -20 : 16) * k, splay: (fore ? 60 : 80) * open });
  }
};
const GLIDING: Record<string, AnimalClip> = {
  Launch: clip('Throw itself off', 'air', 0.95, false, (p, t, _u, a) => {
    carried(p, a);
    const low = hold(t, 0, 0.26, 0.3, 0.42), off = ramp(t, 0.3, 0.42), open = ramp(t, 0.46, 0.84), up = hold(t, 0.28, 0.42, 0.52, 0.85);
    p.through = true;
    p.y += -0.2 * low + 2.2 * Math.sin((Math.PI / 2) * clamp((t - 0.31) / 0.64, 0, 1));
    p.up += -5 * low + 30 * up - 7 * open;
    p.spine({ arch: 16 * low - 13 * off });
    p.neck({ up: 6 * open }).head({ up: -10 * up + 9 * open });
    corners(p, a, off, open);
    spread(p, open * (1 + 0.12 * Math.sin(open * TAU) * (1 - open)));
    p.ears({ back: 30 * off });
    p.tail({ up: 12 * low + 20 * up - 2 * off });
  }, { into: 'Glide', marks: { leap: 0.36 } }),
  Glide: clip('Glide', 'air', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    p.through = true;
    // flat on the air, the skin tight from the fifth finger to the ankle, the tail steers
    const w = wave(u);
    p.y += 2.2 + 0.08 * wave(u * 2);
    p.up -= 7 - 2 * wave(u * 2);
    p.roll += 7 * w;
    p.left += 2.5 * w;
    p.spine({ arch: -13 });
    p.neck({ up: 6, left: 6 * w }).head({ up: 9 - 2 * wave(u * 2), tilt: -6 * w });
    corners(p, a, 1, 1, u * 6);
    spread(p, 1, 4 * wave(u * 12));
    p.ears({ back: 30 + 4 * wave(u * 4) });
    p.tail({ up: -2, sweep: -26 * w, dip: 3, at: u * 2 });
    p.blink(0.1);
  }, { speed: 9 }),
  Alight: clip('Swing up and land', 'air', 1, false, (p, t, _u, a) => {
    carried(p, a);
    // the nose goes up and the skin becomes a brake; hind feet first, then the hands
    const brake = hold(t, 0, 0.3, 0.38, 0.62), fly = 1 - ramp(t, 0.36, 0.56), sunk = hold(t, 0.5, 0.64, 0.68, 0.98);
    p.through = t < 0.5;
    p.y += 2.2 * keys(t, [[0, 1], [0.2, 0.82], [0.56, 0], [1, 0]]) - 0.2 * sunk;
    p.up += -7 * fly + 42 * brake - 6 * sunk;
    p.spine({ arch: -13 * fly + 15 * sunk });
    p.neck({ up: 6 * fly - 8 * brake }).head({ up: 9 * fly - 18 * brake + 4 * sunk });
    corners(p, a, fly, 1 - ramp(t, 0.3, 0.52));
    spread(p, (1 + 0.1 * brake) * (1 - ramp(t, 0.32, 0.56)));
    p.ears({ back: 30 * fly });
    p.tail({ up: -2 * fly + 26 * brake + 16 * sunk });
    p.blink(Math.max(0.1 * fly, blinks(t, 0.62)));
  }, { into: 'Idle', marks: { land: 0.56 } }),
};
/** It has been told that it looks as if it smiled, and has made it its trade. */
const SMILE_CLIP: Record<string, AnimalClip> = {
  Smile: clip('Smile for the picture', 'tricks', 4.4, false, (p, t, _u, a) => {
    carried(p, a);
    const k = keys(t, [[0, 0], [0.55, 1.04], [0.75, 1], [3.6, 1], [4.3, 0]]), s = hold(t, 0.8, 1.05, 3.2, 3.5), nod = hold(t, 1.9, 2.1, 2.7, 2.9);
    p.neck({ left: 8 * s * wave(t * 0.4) }).head({ tilt: 15 * hold(t, 0.8, 1.1, 1.8, 2.05) - 15 * hold(t, 2.05, 2.3, 3.1, 3.4), up: 6 * s + 4 * nod * wave(t * 2.6) });
    begging(p, a, Math.max(0, k), { up: -0.46 + 0.05 * s, apart: 0.12 });
    p.jaw(13 * s + 2 * s * wave(t * 3));
    p.ears({ back: 7 * s, out: 8 * s });
    p.ears({ turn: 18 * hold(t, 2.3, 2.4, 2.6, 2.8) }, 'R');
    p.tail({ wave: 5 * s, at: t });
    p.blink(Math.max(0.42 * s, blinks(t, 0.4, 3.5)));
  }, { into: 'Idle', marks: { click: 1.4 } }),
};
/** Its tongue is a third as long as itself, and there are twenty thousand of them every day. */
const TERMITES: Record<string, AnimalClip> = {
  Termites: clip('Lick up termites', 'eat', 3.6, true, (p, t, u, a) => {
    carried(p, a);
    const lift = hold(t, 2.75, 2.95, 3.3, 3.55), flick = (1 - lift) * Math.pow(Math.max(0, wave(t * 5 / 2)), 0.7);
    graze(p, a, 1, 0.05 + 0.2 * lift);
    p.neck({ left: 9 * wave(u) }).head({ left: 5 * wave(u + 0.1), up: 2 * wave(t * 5) + 9 * lift });
    p.jaw(5 + 5 * flick + 7 * lift * Math.max(0, wave(t * 5)));
    p.scales.set('Tongue', [1 - 0.25 * flick, 1, 1 + 3.4 * flick]);
    p.turn('Tongue', 5 * flick);
    // one hand scrapes the lid off the passage
    const r = hold(t, 0.3, 0.5, 1.3, 1.5), w = wave(t * 3);
    p.shift('FR', { ahead: (0.18 + 0.12 * w) * r, up: 0.09 * Math.max(0, wave(t * 3 + 0.25)) * r });
    p.leg('FR', { flat: 1 - 0.5 * r, curl: 20 * r });
    p.ears({ turn: 16 * hold(t, 1.7, 1.8, 2.3, 2.5) }, 'L');
    p.tail({ up: 4, wave: 5, at: u });
    p.blink(blinks(t, 0.8, 2.4));
  }),
};
const ASDOGS = { SitDown: QUADRUPED.SitDown, Sit: QUADRUPED.Sit, StandUp: QUADRUPED.StandUp };
/** No jaw among the furred ones opens as far, and it yawned at people it did not care for. */
const GAPE: AnimalClip = { ...QUADRUPED.Yawn, label: 'Yawn as wide as a door', fn: (p, t, u, a) => { QUADRUPED.Yawn.fn(p, t, u, a); const k = hold(t, 0.4, 1.15, 1.6, 2); p.jaw(26 * k); p.head({ up: 6 * k }); p.ears({ back: 8 * k }); } };

/** Whoever rides moves a little for himself, whatever she does; and in the ones where she shakes they press themselves flat. */
const riding = (name: string, c: AnimalClip): AnimalClip => (name === 'Stand' ? c : { ...c, fn: (p, t, u, a) => {
  c.fn(p, t, u, a);
  if (!p.skel.has('Young1')) return;
  const at = typeof c.length === 'number' ? t / c.length : t, wild = /Run|Canter|Jump|Shake|Scream|Scared/.test(name) ? 1 : 0, slow = Math.max(1, Math.round((typeof c.length === 'number' ? c.length : 1) / 2.4)), ends = c.loop ? 1 : Math.sin(Math.PI * at);
  for (let i = 1; i <= 4; i++) { p.turn('Young' + i, 2 * ends * wave(at * slow + i * 0.31), 0, 3 * ends * wave(at * slow * 2 + i * 0.4)); p.turn('YoungHead' + i, 12 * wild * ends + 5 * ends * wave(at * slow * 2 + i * 0.23), (1 - 0.7 * wild) * 24 * ends * wave(at * slow + i * 0.37), 8 * ends * wave(at * slow + i * 0.17)); }
} });
const ridden = (all: Record<string, AnimalClip | null>): Record<string, AnimalClip | null> => Object.fromEntries(Object.entries(all).map(([n, c]) => [n, c && riding(n, c)]));
/** The bound of those with long hind feet: thrown off both of them, stretched in the air (`fly` of the stride), down on the hands, and the back bent until the hind feet are down ahead of them. */
function bounce(p: APose, u: number, g: { time: number; stride: number }, o: { fly: number; arch: number; pitch: number; hind: number; fore: number; deep: number; roll: number; trail: number; lift: [number, number] }): void {
  const off = 1 - o.fly, land = off - o.hind, h = riseOf(g.time, o.fly), v = (4 * h) / o.fly, v1 = (u - off) / o.fly;
  for (const [id, lag] of [['FL', 0], ['FR', 0.08]] as const) {
    const s = step(u, lag, o.fore), q = p.legs[id];
    q.ahead += s.way * g.stride * o.fore * 0.5 * 0.7 - 0.06;
    if (s.on >= 0) q.tip = 30 * ramp(s.on, 0.6, 1);
    else {
      q.up += o.lift[0] * Math.pow(Math.sin(Math.PI * Math.pow(s.air, 0.8)), 1.2);
      q.flat = 1 - ramp(s.air, 0, 0.25) * (1 - ramp(s.air, 0.75, 1));
      q.tip = 30 * (1 - ramp(s.air, 0, 0.3));
      q.flex = 34 * Math.sin(Math.PI * s.air);
      q.curl = 44 * Math.sin(Math.PI * Math.pow(s.air, 0.6));
    }
  }
  for (const [id, d] of [['HL', 0], ['HR', 0.012]] as const) sole(p, id, step(u, land + d, o.hind), { half: g.stride * o.hind * 0.5, mid: -0.3, lift: o.lift[1], out: 0.1, roll: o.roll, trail: o.trail, tuck: -8, curl: 22 });
  const out = pulse(u, off + 0.5 * o.fly, 0.3);
  p.shift('F', { ahead: 0.4 * o.trail * out, up: 0.6 * o.trail * out });
  p.y += 0.06 + 0.12 * pulse(u, land - 0.06, 0.34) - 0.05 * pulse(u, 0.03, 0.2) + (u > off ? 4 * h * v1 * (1 - v1) : path(u, [[0, 0, -v], [land * 0.42, -0.5 * o.deep, 0], [land * 0.9, -0.1, 0], [land + o.hind * 0.42, -o.deep, 0], [off, 0, v]]));
  tilt(p, o.pitch * Math.cos(TAU * (u - off - 0.02)) - 0.2 * o.pitch);
  const bent = 0.2 * o.arch + o.arch * Math.cos(TAU * (u - land - 0.02));
  p.spine({ arch: bent });
  p.hips(0.25 * bent);
  lean(p, 18);
  within(p, 'H');
  within(p, 'F');
}
const HOPPING: Record<string, AnimalClip | null> = {
  Trot: null, SneakFast: null,
  Canter: clip('Hop along', 'move', 'canter', true, (p, _t, u, a) => {
    carried(p, a, 0.5);
    bounce(p, u, a.gaits.canter, { fly: 0.28, arch: 19, pitch: 10, hind: 0.32, fore: 0.22, deep: 0.02, roll: 0.12, trail: 0.42, lift: [0.24, 0.2] });
    p.level(0.8);
    p.ears({ back: 14 + 9 * wave(u - 0.05) });
    p.tail({ up: 9 * wave(u + 0.55), dip: 5, at: u, turns: 0.4 });
  }),
  Run: clip('Bound away', 'move', 'gallop', true, (p, _t, u, a) => {
    carried(p, a, 1);
    bounce(p, u, a.gaits.gallop, { fly: 0.34, arch: 27, pitch: 12, hind: 0.25, fore: 0.14, deep: 0, roll: 0.08, trail: 0.6, lift: [0.3, 0.24] });
    p.neck({ up: -8 }).level(0.82);
    p.ears({ back: 34 + 11 * wave(u - 0.05) });
    p.tail({ up: 12 + 11 * wave(u + 0.55), dip: 6, at: u, turns: 0.4 });
    p.blink(0.1);
  }),
  Sneak: clip('Creep', 'move', 'stalk', true, (p, _t, u, a) => {
    carried(p, a);
    const g = a.gaits.stalk, half = (g.stride * g.down) / 2;
    p.y -= 0.1;
    p.up -= 3;
    p.spine({ arch: -6, left: 5 * wave(u) });
    p.neck({ up: -13 }).head({ up: 14 + 2 * wave(u * 2) });
    for (const l of p.skel.legs) {
      const s = step(u, { HL: 0, FL: 0.27, HR: 0.5, FR: 0.77 }[l.id]!, g.down);
      if (l.kind === 'hind') sole(p, l.id, s, { half, mid: 0.05, lift: 0.14, curl: 14, keep: 0.85 });
      else { const v = Math.max(0, s.air), q = p.legs[l.id]; q.ahead += s.way * half + 0.08; q.up += 0.15 * Math.sin(Math.PI * v); q.curl = 36 * Math.sin(Math.PI * v); q.tip = s.on > 0.7 ? 60 * (s.on - 0.7) : 0; q.flat = 1 - Math.sin(Math.PI * v); }
    }
    p.x += 0.04 * wave(u + 0.1);
    p.ears({ back: -8 + 7 * wave(u) });
    p.tail({ up: -5, wave: 4, at: u });
  }),
};
/** Their strides: long ones, and slow for so small a beast. */
const HOP = { gallop: { time: 0.94, stride: 3.6 }, canter: { time: 1.05, stride: 2.2 } };

registerSpecies({
  id: 'possum',
  label: 'Possum',
  about: 'An actor that dies on demand, and the whole pouched family: brushtail, sugar glider, devil, quoll, quokka, bilby, numbat and the striped wolf that is gone.',
  group: 'forest',
  plan: 'quadruped',
  scale: 0.8,
  sliders: sliders(),
  options: {
    face: { label: 'Face', values: Object.keys(FACES) },
    frame: { label: 'Frame', values: Object.keys(FRAMES) },
    tail: { label: 'Tail', values: Object.keys(TAILS) },
    skin: { label: 'Gliding skin', values: ['no', 'yes'] },
    young: { label: 'Young on its back', values: ['no', 'yes'] },
  },
  patterns: ['opossum', 'brushtail', 'glider', 'devil', 'quokka', 'barred', 'bilby', 'spotted', 'numbat', 'thylacine', 'plain'],
  shapedBy: ['pattern'],
  colors: { coat: '#8f8c89', dark: '#2f2b2a', light: '#f4efe4', tan: '#c3b8a8', eyes: '#1f1512', nose: '#e59a98', earIn: '#3a3331', mouth: '#a8434a', paws: '#e0a8a0', claws: '#d9cbb8', whisker: '#f4efe4', tail: '#dba79c' },
  breeds: {
    opossum: { label: 'Opossum', about: 'A white face, bare ears, a tail like a rope, and a talent for dying.', size: 0.95, body: { fur: 1.25 }, clips: { Scream: scream('Show all fifty teeth', { gape: 46, high: 6 }), ...standing('Stand up and look') } },
    mother: { label: 'Opossum with her young', about: 'Four of them, all holding on, all looking somewhere else.', size: 1.02, body: { fur: 1.1, bulk: 1.08 }, options: { young: 'yes' }, clips: ridden({ ...CARRY, Scream: scream('Show all fifty teeth', { gape: 46, high: 6 }) }) },
    young: { label: 'Young opossum', about: 'Out of the pouch since Tuesday, and already practising.', size: 0.42, body: { legs: 0.82, trunk: 0.8, neck: 0.75, head: 1.42, muzzle: 0.72, ears: 1.15, eyes: 1.42, paws: 1.15, tail: 0.78, fur: 0.7, claws: 0.6 }, clips: { Call: CALLS.young, Scream: scream('Show all fifty teeth', { gape: 46, high: 6, long: 1.9 }) } },
    brushtail: { label: 'Brushtail possum', about: 'Lives in the roof, and walks about up there in boots.', size: 0.92, body: { fur: 1.1, brush: 1.1, bulk: 1.05, claws: 1.2 }, options: { face: 'brushtail', tail: 'brush' }, pattern: 'brushtail', colors: { coat: '#8b8d90', dark: '#2a2624', light: '#f0ebe0', tan: '#b07b4e', eyes: '#2a1a12', nose: '#d98f88', earIn: '#e2b3a4', paws: '#5a504a', claws: '#e6dcc8' }, clips: { Call: CALLS.brushtail, Scream: scream('Hiss and screech', { gape: 40, high: 10, stamp: 1 }), ...standing('Stand up and look'), PlayDead: null, Feign: null, ComeRound: null } },
    glider: { label: 'Sugar glider', about: 'A handful of eyes that throws itself off a tree and sails to the next one.', size: 0.34, body: { fur: 0.75, brush: 0.9 }, options: { face: 'glider', frame: 'light', tail: 'brush', skin: 'yes' }, pattern: 'glider', colors: { coat: '#93a0a8', dark: '#2b2a2d', light: '#f5eedd', tan: '#c9b99c', eyes: '#120e10', nose: '#d98d88', earIn: '#e0b8a8', paws: '#e2b5a8' }, gaits: { gallop: { time: 1.0, stride: 4, beats: { HL: 0, HR: 0.03, FL: 0.48, FR: 0.54 }, arch: { much: 24, at: 0.92 } } }, clips: { Call: CALLS.glider, ...GLIDING, PlayDead: null, Feign: null, ComeRound: null, Dig: null } },
    devil: { label: 'Tasmanian devil', about: 'A black barrel with a white collar, ears that go red, and a scream to empty a valley.', size: 0.88, body: { fur: 0.6, claws: 1.3, bulk: 1.05 }, options: { face: 'devil', frame: 'shoulders', tail: 'carrot' }, pattern: 'devil', colors: { coat: '#2a2627', dark: '#171416', light: '#f3ece0', tan: '#6b5a54', eyes: '#3a2016', nose: '#2a2020', earIn: '#d8706a', paws: '#3a3030', claws: '#cdbfa8', mouth: '#b8424a', whisker: '#d8d0c4' }, gaits: { canter: { roll: 4 }, walk: { roll: 6 } }, clips: { Call: CALLS.devil, Scream: scream('Scream to empty a valley', { gape: 62, high: 12, stamp: 1, long: 2.8 }), ...ASDOGS, Yawn: GAPE, PlayDead: null, Feign: null, ComeRound: null, WashFace: null } },
    quokka: { label: 'Quokka', about: 'Round, brown and pleased to meet you.', size: 0.66, body: { fur: 1, bulk: 1.1, claws: 0.8, tail: 0.86 }, options: { face: 'quokka', frame: 'hopper', tail: 'mouse' }, pattern: 'quokka', colors: { coat: '#8a6a4c', dark: '#4a382b', light: '#e6d3b2', tan: '#b58f64', eyes: '#1d1310', nose: '#2a2020', earIn: '#d5a78e', paws: '#4e3c30', claws: '#3a2f28', tail: '#6b5240' }, gaits: HOP, clips: { Call: CALLS.quokka, ...HOPPING, ...SMILE_CLIP, ...standing('Stand up and look'), PlayDead: null, Feign: null, ComeRound: null } },
    bandicoot: { label: 'Bandicoot', about: 'A nose with a long run-up and pale bars across the rump.', size: 0.5, body: { fur: 0.5, claws: 1.3, bulk: 0.92, tail: 0.6 }, options: { face: 'bandicoot', frame: 'hopper', tail: 'mouse' }, pattern: 'barred', colors: { coat: '#a07c55', dark: '#54402f', light: '#f2e6cd', tan: '#caa67a', eyes: '#1d1310', nose: '#c98680', earIn: '#e2b8a2', paws: '#e0bfa4', claws: '#d9c7a8', tail: '#c9a688' }, gaits: HOP, clips: { Call: CALLS.bandicoot, ...HOPPING, ...TERMITES, PlayDead: null, Feign: null, ComeRound: null } },
    bilby: { label: 'Bilby', about: 'Silk above, white below, and a pair of ears that somebody larger must be missing.', size: 0.62, body: { fur: 0.6, claws: 1.5, bulk: 0.95, tail: 1 }, options: { face: 'bilby', frame: 'hopper', tail: 'mouse' }, pattern: 'bilby', colors: { coat: '#8f9aa6', dark: '#26262a', light: '#f7f2e8', tan: '#d3b99c', eyes: '#1a1212', nose: '#dc9a96', earIn: '#ecbdb0', paws: '#f0dccb', claws: '#d8c8ae', tail: '#8f9aa6' }, gaits: HOP, clips: { Call: CALLS.bilby, ...HOPPING, ...TERMITES, ...standing('Stand up and listen'), PlayDead: null, Feign: null, ComeRound: null } },
    quoll: { label: 'Quoll', about: 'As many white spots as there were nights it was out in the snow.', size: 0.72, body: { fur: 0.55, brush: 0.75, trunk: 1.08, bulk: 0.92, legs: 0.94, claws: 0.9 }, options: { face: 'quoll', tail: 'brush' }, pattern: 'spotted', colors: { coat: '#8f5f38', dark: '#3a2820', light: '#f6ead2', tan: '#b98652', eyes: '#1d1210', nose: '#d98a80', earIn: '#dca894', paws: '#d9a48c' }, clips: { Call: CALLS.quoll, Scream: scream('Hiss and spit', { gape: 48, high: -4, stamp: 1, long: 1.9 }), ...ASDOGS, ...standing('Stand up and look'), PlayDead: null, Feign: null, ComeRound: null } },
    numbat: { label: 'Numbat', about: 'Striped like a deckchair, up in the daytime, and all of its dinner is termites.', size: 0.6, body: { fur: 0.45, brush: 1.05, bulk: 0.88, trunk: 1.02, legs: 0.96, claws: 1.1 }, options: { face: 'numbat', tail: 'brush' }, pattern: 'numbat', colors: { coat: '#b0603a', dark: '#3b2a26', light: '#f6ead6', tan: '#cf9468', eyes: '#1b1110', nose: '#2a1e1c', earIn: '#d9a48c', paws: '#c98a62', claws: '#3a2c26' }, clips: { Call: CALLS.numbat, ...TERMITES, ...standing('Stand up and look', 6), PlayDead: null, Feign: null, ComeRound: null } },
    thylacine: { label: 'Thylacine', about: 'Head of a wolf, stripes of a tiger, pouch of its own. The last one is a photograph.', size: 1.45, body: { fur: 0.12, claws: 0.8, head: 0.94, tail: 1.08 }, options: { face: 'thylacine', frame: 'runner', tail: 'rod' }, pattern: 'thylacine', colors: { coat: '#b98e5c', dark: '#3a271d', light: '#ecd9b4', tan: '#d2ad78', eyes: '#3a2114', nose: '#241a18', earIn: '#c99c7c', paws: '#4a3528', claws: '#2f2520', mouth: '#a8434a' }, gaits: { gallop: { time: 0.62, stride: 3.5 }, canter: { time: 0.7, stride: 2.7 }, trot: { time: 0.8, stride: 2.1 }, walk: { roll: 2.4, bend: 5 } }, manner: { low: false, tail: 0, head: -2, wag: 2 }, clips: { Call: CALLS.thylacine, Yawn: GAPE, ...standing('Stand up like a kangaroo'), Scream: scream('Threaten with an open door', { gape: 66, high: 8, long: 2.6 }), ...ASDOGS, Sleep: QUADRUPED.Sleep, FallAsleep: QUADRUPED.FallAsleep, PlayDead: null, Feign: null, ComeRound: null, WashFace: null, Dig: null } },
  },
  jawOpen: 9,
  lidShut: 104,
  channels: { ...PROWL_CHANNELS, youngEar: { kind: 'leather', color: 'dark' }, youngEye: { kind: 'eye', color: 'eyes' }, youngGlint: { kind: 'glow', color: '#ffffff', ink: false }, youngNose: { kind: 'rubber', color: 'nose' } },
  manner: { neck: 0, head: -4, tail: 0, tailRun: 10, wag: 5, wagRate: 0.4, graze: 50, low: true, tempo: 1.1 },
  gaits: { walk: { roll: 4.4, bend: 9, sway: 0.045 }, trot: { time: 1.0, stride: 1.9, flex: [55, 18], curl: 44, roll: 3.4, bend: 6 }, slink: { time: 1, stride: 1.7, ahead: [0.05, -0.12], carry: -0.2 }, canter: { time: 0.98, stride: 2.4, flex: [55, 22], curl: 44, arch: { much: 12, at: 0 } }, gallop: { time: 0.88, stride: 3.3, flex: [50, 28], curl: 46, arch: { much: 20, at: 0.93 }, bob: { much: 0.11, times: 1, at: 0.88 } } },
  clips: { ...ridden({ ...QUADRUPED, ...CLIPS }), Call: ridden({ Call: CALLS.opossum }).Call },

  skeleton(t) {
    const m = made(t), s = bones(m);
    if (t.options.skin === 'yes') sailBones(s, 0.078 * t.body.bulk + 0.006);
    if (t.options.young === 'yes') riderBones(s, load(m, { b: (n) => t.body[n] ?? 1 }));
    return s;
  },
  flesh(k) {
    const t = k.traits, m = made(t), F = k.b('fur'), br = k.b('brush'), kind = k.opt('frame'), look = frameOf(t).look, light = kind === 'light', face = k.opt('face');
    const tail = ({
      rat: (f: number) => lerp(0.0225, 0.0068, Math.pow(f, 0.75)), carrot: (f: number) => lerp(0.041, 0.0135, Math.pow(f, 1.2)) * (0.7 + 0.3 * br), mouse: (f: number) => lerp(0.0175, 0.0058, Math.pow(f, 0.7)), rod: (f: number) => lerp(0.047, 0.0095, Math.pow(f, 0.68)),
      brush: (f: number) => ((face === 'numbat' ? 0.013 : 0.016) + (light ? 0.018 : 0.026) * br * Math.pow(Math.sin(Math.PI * clamp(0.1 + 0.8 * f, 0, 1)), 0.7)),
    } as Record<string, (f: number) => number>)[k.opt('tail')];
    frame(k, m, { ...look, fat: 0.012 * F * (light ? 0.7 : 1), paw: k.b('paws'), hands: kind === 'climber' && face !== 'numbat' && face !== 'quoll' || light, tail: (f) => tail(f) * (f > 0.99 ? 0.6 : 1), cell: light ? 0.0095 : kind === 'runner' ? 0.0118 : 0.011 });
    const { h, hs } = m;
    // the smile: the corner of a quokka's mouth goes on up the cheek
    if (face === 'quokka') k.flesh.both(() => k.flesh.crease(SMILE.map(([x, y, f]) => h(x, y, m.z(f))), 0.0062 * hs, 0.0046 * hs));
  },

  paint(p, c, t) {
    const m = made(t), pat = t.pattern, [, hy, hz] = m.h(0, 0, 0), hs = m.hs, X = Math.abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs, { q, F } = m;
    const fore = p.part === 'foreleg', hind = p.part === 'hindleg', leg = fore || hind, paw = p.part === 'paw', muz = p.part === 'muzzle' || p.part === 'jaw', face = p.part === 'head' || p.part === 'cheek' || muz, tail = p.part === 'tail', trunk = p.part === 'trunk' || p.part === 'neck';
    const n = noise(p.x, p.y, p.z, 0.045, t.seed) - 0.5, j = face ? 0 : jag(p, 0.055, t.seed), ring = fringe(p, 9, t.seed), far = (Z - F.base) / m.long, down = leg ? 1 - p.y / (fore ? q.fore.elbow[0] : q.hind.knee[0]) : 0;
    const at = (x: number, y: number, z: number): V3 => [x * hs, hy + y * hs, hz + z * hs], line = (...l: V3[]) => p.from(l.map((a) => at(...a)), true) / hs, E = F.eye, A = F.ear.at;
    const s = p.on === 'brush' ? Math.min(1, p.s + showing(m, locks(t))) : p.s, pen = strokes(p, 0.038, 0.0095, 0.7, 3), ear = p.on === 'ear', tip = edge(p.y - (hy + hs * (A[1] + F.ear.len * t.body.ears * F.ear.way[1] * 0.62)), 0, 0.005), cloth = p.on === 'sail' || p.on === 'under';
    const under = trunk ? p.under(-24 + 26 * j, 7) : 0;
    p.set(c.coat);
    if (p.on === 'young' || p.on === 'youngFace') {
      p.set(p.on === 'young' ? c.coat : c.light).tone(p.on === 'young' ? 0.94 + 0.3 * n : 1);
      p.on = 'skin';
      return;
    }
    if (pat === 'opossum') {
      p.mix(c.dark, 0.32 * pen + 0.5 * edge(p.round + 26 * j, 46, 12) * (leg || face ? 0 : 0.7)).mix(c.light, 0.5 * strokes(p, 0.05, 0.012, 0.55, 9)).mix(c.light, 0.6 * under);
      if (leg) p.mix(c.dark, 0.85 * edge(down + 0.16 * ring, -0.15, 0.06));
      if (paw) p.set(c.dark).mix(c.paws, edge(p.z - (p.z > 0 ? q.fore.ball[1] : q.hind.ball[1]), 0.006, 0.006));
      if (face) {
        const patch = 1 - edge(line([E[0] - 0.006, E[1] - 0.004, E[2] + 0.014], [E[0] + 0.004, E[1] + 0.004, E[2] - 0.01]) + 0.003 * ring, 0.0175, 0.003), crown = (1 - edge(X, 0.0055 + 0.02 * edge(-Z, -0.03, 0.05), 0.003)) * edge(p.ny, 0.4, 0.1) * (1 - edge(Z, 0.082, 0.01));
        p.set(c.light).mix(c.tan, 0.35 * edge(n, 0.12, 0.05)).mix(c.dark, 0.72 * patch).mix(c.coat, 0.6 * crown).mix(c.nose, 0.45 * edge(far, 0.8, 0.08));
      }
      if (p.part === 'neck') p.mix(c.light, edge(p.s + 0.14 * j, 0.7, 0.06) * 0.9);
      if (tail) p.mix(c.dark, 0.7).mix(c.tail, edge(s + 0.05 * ring, 0.2, 0.03));
      if (ear) p.set(c.dark).mix(c.paws, tip);
    } else if (pat === 'brushtail') {
      p.mix(c.light, 0.4 * pen).mix(c.dark, 0.35 * edge(p.round + 26 * j, 52, 12) * (leg || face ? 0 : 1)).mix(c.light, 0.9 * under).mix(c.tan, trunk ? 0.7 * edge(p.z + 0.04 * j, q.chest[1] + 0.02, 0.03) * (1 - edge(p.round, 58, 10)) * (1 - under) : fore ? 0.45 : 0);
      if (paw) p.mix(c.dark, 0.6);
      if (face) p.mix(c.dark, 0.55 * (1 - edge(line([E[0] - 0.012, E[1] - 0.004, E[2] + 0.02], [E[0], E[1], E[2]]), 0.016, 0.004))).mix(c.light, Math.max(1 - edge(Y + 0.2 * X, 0.006 + 0.0025 * ring, 0.004), 0.7 * (1 - edge(Math.hypot(X - 0.052, (Y - 0.052) * 1.2), 0.011, 0.005)))).mix(c.dark, muz ? 0.6 * edge(far, 0.45, 0.2) * edge(Y, 0.004, 0.004) : 0);
      if (tail) p.set(c.dark).mix(c.coat, 0.8 * (1 - edge(s + 0.06 * ring, 0.24, 0.05))).mix(c.tan, 0.18 * pen);
      if (ear) p.set(c.coat).mix(c.light, 0.5 * (1 - tip));
    } else if (pat === 'glider') {
      const back = trunk ? 1 - edge(Math.abs(p.x) + 0.008 * j, 0.0135, 0.004) : 0;
      p.mix(c.light, 0.35 * pen).mix(c.light, trunk ? p.under(-6 + 14 * j, 5) : leg ? 0.35 : 0).mix(c.dark, back * edge(p.ny, 0.2, 0.1));
      if (cloth) { const e = edge(p.y, 0, 1); void e; p.set(p.on === 'under' ? c.light : c.coat).mix(c.dark, p.on === 'under' ? 0 : 0.35 * pen); }
      if (face) {
        const eye = 1 - edge(line([E[0] - 0.012, E[1] - 0.006, E[2] + 0.018], [E[0], E[1], E[2]], [E[0] + 0.008, E[1] + 0.016, E[2] - 0.03]) + 0.002 * ring, 0.0262, 0.003);
        p.mix(c.light, 1 - edge(Y + 0.12 * X, 0.014 + 0.0025 * ring, 0.004)).mix(c.dark, 0.9 * eye).mix(c.dark, (1 - edge(X, 0.0085 - 0.05 * Math.max(0, Z - 0.07), 0.003)) * edge(p.ny + 0.4 * p.nz, 0.35, 0.1) * (1 - edge(far, 0.2, 0.1)));
        if (muz) p.mix(c.light, 0.7 * (1 - edge(p.ny, 0.6, 0.1)));
      }
      if (tail) p.mix(c.dark, edge(s + 0.05 * ring, 0.72, 0.04)).mix(c.tan, 0.3 * pen);
      if (ear) p.set(c.coat).mix(c.dark, 1 - tip);
    } else if (pat === 'devil') {
      // a white crescent over the chest, a dab on the shoulder and one on the rump, as if it had run into a fresh wall
      const C = [0, q.chest[0] - 0.075, q.chest[1] + 0.11] as V3, bow = Math.abs(p.y - C[1] - 1.5 * p.x * p.x * 6 + 0.012 * j), dab = Math.hypot(p.y - q.hips[0] + 0.01, (p.z - q.hips[1] + 0.03) * 0.8);
      p.mix(c.tan, 0.3 * pen * (face ? 0.4 : 1)).mix(c.light, trunk && p.z > q.chest[1] + 0.02 && p.round < -8 ? 1 - edge(bow, 0.0185, 0.004) : 0).mix(c.light, trunk || hind ? (1 - edge(dab + 0.012 * j, 0.034, 0.004)) * edge(Math.abs(p.nx), 0.3, 0.1) : 0);
      if (face) p.mix(c.tan, muz ? 0.55 * edge(far, 0.35, 0.3) : 0.12).mix(c.earIn, muz ? 0.25 * edge(far, 0.6, 0.2) : 0);
      if (paw) p.mix(c.dark, 0.5);
      if (ear) p.set(c.coat).mix(c.earIn, 0.35);
    } else if (pat === 'quokka') {
      p.mix(c.tan, 0.6 * pen).mix(c.dark, 0.4 * strokes(p, 0.05, 0.013, 0.4, 12)).mix(c.dark, 0.3 * edge(p.round + 26 * j, 56, 14) * (leg || face ? 0 : 1)).mix(c.light, 0.65 * under);
      if (face) p.mix(c.tan, 0.6 * (1 - edge(Y + 0.1 * X, 0.024 + 0.0025 * ring, 0.006))).mix(c.light, 0.75 * (1 - edge(Y + 0.25 * X, 0.002 + 0.0025 * ring, 0.004))).mix(c.dark, muz ? 0.4 * edge(p.ny, 0.5, 0.2) * edge(far, 0.2, 0.2) : 0).mix(c.light, 0.5 * (1 - edge(Math.hypot(X - E[0], Y - E[1] - 0.022), 0.011, 0.004)));
      // the smile everybody goes there for: the mouth's line goes on up the cheek
      if (face && !p.on) p.mix(c.dark, 0.95 * (1 - edge(line(...SMILE.map(([x, y, f]): V3 => [x, y, m.z(f)])), 0.003, 0.0014)));
      if (paw) p.mix(c.paws, 0.85);
      if (tail) p.set(c.tail).mix(c.dark, 0.35 * pen);
    } else if (pat === 'barred') {
      p.mix(c.tan, 0.55 * pen).mix(c.dark, 0.4 * strokes(p, 0.05, 0.012, 0.45, 12) * (face ? 0.5 : 1)).mix(c.light, trunk ? p.under(-14 + 16 * j, 5) : leg ? 0.5 * edge(down, 0.1, 0.1) : 0);
      // four pale bars over the rump, slanting down and back, dark between them
      if ((trunk || hind) && p.round > -6) { const v = (q.loin[1] + 0.05 - p.z - 0.45 * (q.hips[0] + 0.08 - p.y)) / 0.047, i = Math.floor(v), e = v - i; if (i >= 0 && i < 4 && p.y > q.hips[0] - 0.09) p.mix(c.dark, 0.75 * edge(e, 0.42, 0.08) * (1 - edge(e, 0.96, 0.06))).mix(c.light, 0.9 * edge(e + 0.05 * j, 0.06, 0.08) * (1 - edge(e + 0.05 * j, 0.44, 0.08))); }
      if (face) p.mix(c.light, 1 - edge(Y + 0.02 * far, -0.001 + 0.002 * ring, 0.004)).mix(c.dark, 0.35 * (1 - edge(line([E[0], E[1], E[2] + 0.02], [E[0], E[1], E[2]], [E[0] + 0.004, E[1], E[2] - 0.03]), 0.012, 0.004)));
      if (paw) p.mix(c.light, 0.8);
      if (tail) p.set(c.tail).mix(c.dark, 0.6 * edge(p.round + 20 * j, 30, 10));
    } else if (pat === 'bilby') {
      p.mix(c.light, 0.4 * pen).mix(c.tan, trunk || hind ? 0.55 * (1 - edge(Math.abs(p.round + 14 * j + 4), 18, 8)) : 0).mix(c.light, trunk ? p.under(-18 + 16 * j, 5) : leg ? 0.75 * edge(down + 0.1 * ring, 0.1, 0.06) : 0);
      if (face) p.mix(c.light, 1 - edge(Y + 0.02 * far, 0.004 + 0.002 * ring, 0.004)).mix(c.tan, 0.4 * (1 - edge(Math.abs(Y - 0.014), 0.008, 0.005))).mix(c.nose, muz ? 0.3 * edge(far, 0.7, 0.2) : 0);
      if (paw) p.set(c.light);
      // a tail in three parts: grey, black, white
      if (tail) p.mix(c.dark, edge(s + 0.05 * ring, 0.24, 0.02)).mix(c.light, edge(s + 0.05 * ring, 0.62, 0.02));
      if (ear) p.set(c.earIn).mix(c.coat, 0.55 * (1 - tip));
    } else if (pat === 'spotted') {
      const dot = face ? spots(p, 0.032 * hs, 0.26, t.seed + 2) : spots(p, 0.058, 0.33, t.seed);
      p.mix(c.tan, 0.4 * pen).mix(c.dark, 0.3 * edge(p.round + 26 * j, 54, 12) * (leg || face ? 0 : 1)).mix(c.light, trunk ? 0.9 * p.under(-34 + 16 * j, 6) : 0).mix(c.light, dot * (muz ? 0 : leg ? 1 - edge(down, 0.35, 0.1) : face ? 0.9 * edge(Y, 0.02, 0.01) : tail ? 0 : 1));
      if (face) p.mix(c.light, 1 - edge(Y + 0.15 * X, 0.002 + 0.0025 * ring, 0.004)).mix(c.dark, 0.35 * (1 - edge(line([E[0] - 0.012, E[1], E[2] + 0.014], [E[0], E[1], E[2]]), 0.015, 0.004)));
      if (tail) p.mix(c.light, edge(s + 0.05 * ring, 0.84, 0.03)).mix(c.dark, 0.35 * pen);
      if (paw) p.mix(c.tan, 0.6);
      if (ear) p.set(c.coat).mix(c.light, 0.35 * tip);
    } else if (pat === 'numbat') {
      // red before, nearly black behind, and seven white bands over that
      const v = (q.chest[1] - 0.015 - p.z + 0.16 * (p.y - q.body[0])) / 0.052, back = trunk || hind ? edge(v + 0.4 * j, 0, 0.5) : 0, i = Math.floor(v), e = v - i + 0.07 * j;
      p.mix(c.light, 0.22 * pen).mix(c.dark, 0.88 * back * (hind ? 1 - edge(down, -0.05, 0.1) : 1));
      if (back && i >= 0 && i < 7) p.mix(c.light, 0.95 * edge(e, 0.3, 0.07) * (1 - edge(e, 0.68, 0.07)) * (hind ? 1 - edge(down, -0.3, 0.08) : 1) * edge(p.round + 9 * j, -34, 6));
      p.mix(c.light, trunk ? p.under(-40 + 14 * j, 6) : 0);
      if (face) {
        const bar = line([0.014, 0.018, m.z(0.75)], [E[0] - 0.002, E[1] - 0.002, E[2] + 0.008], [A[0] - 0.002, A[1] - 0.014, A[2] + 0.004]);
        p.mix(c.light, Math.max(1 - edge(Y, 0.004 + 0.002 * ring, 0.004), 1 - edge(Math.abs(bar - 0.0125), 0.0042, 0.002))).mix(c.dark, 1 - edge(bar, 0.0078, 0.002));
      }
      if (tail) p.mix(c.light, 0.5 * pen).mix(c.dark, 0.25 * strokes(p, 0.05, 0.012, 0.5, 8));
      if (ear) p.set(c.coat).mix(c.light, 0.4 * tip);
    } else if (pat === 'thylacine') {
      p.mix(c.tan, 0.4 * pen).mix(c.light, trunk ? 0.75 * p.under(-32 + 18 * j, 8) : leg ? 0.25 * edge(down, 0.1, 0.2) : 0);
      // the stripes: from behind the shoulder, short ones first, longest over the rump, and on to the root of the tail
      const z0 = q.chest[1] - 0.06, z1 = q.tail[0][1] - 0.075, u = (z0 - p.z) / (z0 - z1), top = q.hips[0] + 0.066, v = (z0 - p.z + 0.32 * (top - p.y) * (u - 0.3)) / 0.0375 + 0.35 * (noise(p.x, p.y, p.z, 0.05, t.seed + 3) - 0.5), e = v - Math.floor(v), reachTo = lerp(0.045, 0.17, Math.sin(Math.PI * clamp(0.1 + 0.62 * u, 0, 1))) * (0.8 + 0.35 * noise(Math.floor(v) * 3.1, 0.5, 0, 1, t.seed)), deep = (top - p.y) / reachTo;
      if ((trunk || tail || hind) && u > 0 && u < 1 && deep < 1 && !p.on) p.mix(c.dark, 0.92 * edge(e, 0.5 - 0.24 * (1 - deep) - 0.02, 0.05) * (1 - edge(e, 0.5 + 0.24 * (1 - deep) + 0.02, 0.05)));
      if (face) p.mix(c.light, Math.max(0.8 * (1 - edge(Y + 0.1 * X, 0.004 + 0.002 * ring, 0.005)), 0.75 * (1 - edge(Math.hypot((X - E[0]) * 0.8, Y - E[1] - 0.019), 0.0095, 0.004)))).mix(c.dark, Math.max(muz ? 0.45 * edge(p.ny, 0.55, 0.15) * edge(far, 0.2, 0.3) : 0, 0.55 * (1 - edge(line([E[0] - 0.014, E[1] - 0.008, E[2] + 0.014], [E[0], E[1], E[2]]), 0.0115, 0.004))));
      if (tail) p.mix(c.dark, 0.4 * edge(s, 0.85, 0.06));
      if (paw) p.mix(c.dark, 0.45);
      if (ear) p.set(c.coat).mix(c.dark, 0.3);
    } else p.mix(c.tan, 0.35 * pen).mix(c.light, 0.5 * under);
    if (p.on === 'earIn') p.set(c.earIn);
    if (paw && p.ny < -0.5) p.set(c.paws);
    // bare tails have rings of scales
    if (tail && !p.on && (t.options.tail === 'rat' || (t.options.tail === 'mouse' && pat !== 'bilby')) && s > 0.2) { const e = (p.along / 0.0105) % 1; if (e < 0.22) p.tone(0.82); p.on = 'skin'; return; }
    if (face && !p.on) {
      const d = lipLine(p, m);
      if (p.cut === null) p.mix(pat === 'devil' ? c.mouth : c.dark, 0.9 * (1 - edge(d, 0.0026, 0.0016)));
      if (muz && far > 0.25 && far < 0.85 && Math.abs(Y - 0.003) < 0.012) { const d = cells(p.x, p.y, p.z, 0.0105 * hs, 3, 0.35); if (d.d < 0.15) p.tone(0.62); }
    }
    combed(p, m);
  },
  parts(k) {
    const t = k.traits, m = made(t), F = k.b('fur'), kind = k.opt('frame'), face = k.opt('face'), hands = kind === 'light' || (kind === 'climber' && face !== 'numbat' && face !== 'quoll'), u = frameOf(t).look.leg * k.b('paws'), slim = face === 'numbat' || face === 'quoll' || kind === 'runner' || kind === 'light';
    visage(k, m, { pupil: 0.72, whiskers: { devil: 1.1, quokka: 0.8, thylacine: 0.6, numbat: 0.6 }[face] ?? 1, fang: { devil: 1.6, quoll: 1.2, thylacine: 1.4, opossum: 1.15, quokka: 0.4, numbat: 0.3, bandicoot: 0.5, bilby: 0.5 }[face] ?? 1, teeth: { devil: 1.7, thylacine: 1.5, opossum: 1.2, numbat: 0.5 }[face] ?? 1, many: { opossum: 9, devil: 6, thylacine: 8, numbat: 9 }[face] ?? 5, glint: 0.34 });
    if (hands) fingers(k, u * 1.04, kind === 'light' ? 0.044 : 0.048);
    talons(k, u, (kind === 'light' ? 0.012 : 0.017) * k.b('claws'), { hands, fore: kind === 'hopper' ? 1.35 : 1.2, thick: kind === 'light' ? 0.0032 : 0.0042 });
    fur(k, m, { fur: F, tail: locks(t), tailRise: k.opt('tail') === 'brush' ? 0.26 : 0.16, cheeks: slim ? 0 : { devil: 0.45, bandicoot: 0, bilby: 0, quokka: 0.75 }[face] ?? 0.9, back: slim && F < 0.6 ? 0.35 : 0.85 });
    if (pat(t) === 'opossum' && F > 0.6) longer(k, 'lock', (q) => (q.part === 'trunk' && q.s > 0.12 && q.s < 0.86 && q.n.y > 0.15 ? 0.6 : 0), 0.085 * F, { gap: 0.05, wide: 0.0135, rise: 0.22, seed: 9, way: (_p, n) => [n.x * 0.35, -0.2, -1] });
    sail(k);
    if (k.opt('young') === 'yes') riders(k, load(m, k));
    remember(k);
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.01 && y > k.j('Head')[1] - 0.09 ? 2 : 1),
  wear: [
    {
      id: 'possum-teacosy', label: 'Tea cosy', about: 'Off the kitchen table. The ears go where the handle and the spout went.', slot: 'head',
      channels: { wool: { kind: 'cloth', color: '#c8553d' }, stripe: { kind: 'cloth', color: '#f0d9a0' }, bobble: { kind: 'cloth', color: '#f0d9a0' }, leaf: { kind: 'cloth', color: '#5f8a4f' } },
      build(k) {
        const c = crown(k), r = c.r * 0.92, m = c.at(0, 0.02, -0.1), knit = (p: Vector3, a: number) => { const f = 1 + 0.035 * Math.cos(a * 14); p.x *= f; p.z *= 1.08 * f; }, R = (l: [number, number][]) => l.map(([a, b]) => [a * r, b * r] as [number, number]);
        turned(k, 'wool', m, R([[0.9, -0.4], [1.0, -0.42], [1.02, -0.2], [0.95, 0.04], [0.81, 0.26], [0.6, 0.44], [0.34, 0.55], [0.12, 0.59], [0.001, 0.59]]), c.skin, 56, knit);
        turned(k, 'stripe', m, R([[0.96, -0.46], [1.08, -0.46], [1.13, -0.36], [1.12, -0.24], [1.0, -0.2]]), c.skin, 56, knit);
        for (const [q, y] of [[0.975, 0.03], [0.82, 0.27]]) hoop(k, 'stripe', m.clone().multiply(new Matrix4().makeTranslation(0, y * r, 0)), q * r, r * 0.045, c.skin, 1.08);
        // a bobble that has seen many washes, and two leaves that make a strawberry of it
        const top = new Vector3(0, 0.78 * r, 0).applyMatrix4(m);
        k.bead('bobble', top, r * 0.23, c.skin, { rows: 9, cols: 14, warp: (p) => { p.multiplyScalar(0.92 + 0.13 * Math.sin(p.x * 9 + 1) * Math.sin(p.y * 8) * Math.sin(p.z * 9 + 2)); } });
        for (let i = 0; i < 46; i++) { const y = 1 - (2 * (i + 0.5)) / 46, a = i * 2.4, q = Math.sqrt(1 - y * y), d = new Vector3(Math.cos(a) * q, y, Math.sin(a) * q); k.lock(top.clone().addScaledVector(d, r * 0.17), d, { len: r * 0.17, wide: r * 0.055, thick: 0.7, droop: 0.2, points: 3, skin: c.skin, sink: 'bobble' }); }
        for (const a of [0.5, 2.4, 4.4]) plate(k, 'leaf', frameAt(new Vector3(Math.cos(a) * 0.34 * r, 0.6 * r, Math.sin(a) * 0.34 * r).applyMatrix4(m), [Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45], [Math.cos(a), 0, Math.sin(a)]), (q) => r * 0.33 * (0.42 + 0.58 * Math.pow(Math.abs(Math.sin(q)), 1.6)), r * 0.03, c.skin, { dome: r * 0.05, cols: 20 });
      },
    },
    {
      id: 'possum-biscuit', label: 'Half a biscuit', about: 'It was on the veranda. It was as good as nobody\'s.', slot: 'face',
      channels: { dough: { kind: 'leather', color: '#c98f4e' }, crumb: { kind: 'leather', color: '#e6bd80' }, chip: { kind: 'plastic', color: '#4a2a1c' } },
      build(k) {
        const { F, h, hs, z } = made(k.traits), L = F.lips, s = k.on('Jaw'), wide = F.muzzle[F.muzzle.length - 1][2], R = (0.026 + 0.3 * wide) * hs, m = frameAt(v3(h(0, L[2] - 0.004, z(1) + 0.012)).add(new Vector3(0, 0, R * 0.5)), [0, 1, 0.5], [0, 0, 1]);
        // (bitten off to the left of where it is held)
        const edgeOf = (a: number) => { const d = Math.atan2(Math.sin(a - 0.55), Math.cos(a - 0.55)); return R * (1 - (Math.abs(d) < 0.62 ? 0.42 * Math.pow(Math.cos((d / 0.62) * 1.5708), 0.6) + 0.05 * Math.abs(Math.sin(d * 11)) : 0) + 0.02 * Math.sin(a * 7)); };
        plate(k, 'dough', m, edgeOf, R * 0.13, s, { dome: R * 0.07, cols: 46 });
        plate(k, 'crumb', m, (a) => edgeOf(a) * 1.012, R * 0.05, s, { cols: 46 });
        for (const [x, y, e] of [[-0.45, 0.3, 1], [-0.1, 0.62, 0.8], [0.12, 0.12, 1.1], [-0.55, -0.25, 0.8], [0.5, -0.12, 0.9], [-0.05, -0.4, 0.8], [0.28, -0.6, 1]]) k.bead('chip', new Vector3(x * R, R * (0.16 + 0.03 * e), y * R).applyMatrix4(m), [R * 0.12 * e, R * 0.07, R * 0.1 * e], s, { rows: 5, cols: 8, turn: [30, x * 90, 0] });
      },
    },
    {
      id: 'possum-wreath', label: 'Wreath with a black ribbon', about: 'For one that dies several times a week. It can be used again.', slot: 'neck',
      channels: { twig: { kind: 'leather', color: '#5a3f2a' }, leaf: { kind: 'cloth', color: '#4f7a48' }, lily: { kind: 'cloth', color: '#f7f3e8' }, pollen: { kind: 'plastic', color: '#e0a02f' }, ribbon: { kind: 'cloth', color: '#2a2630' }, edge: { kind: 'metal', color: '#c8a24a' } },
      build(k) {
        const a = k.collar(), out = k.strap('twig', a.at, a.ahead, { wide: a.r * 0.26, thick: a.r * 0.17, round: true, skin: k.skinAt }), n = out.length, z = a.ahead.clone().normalize();
        // the leaves lie along it, two by two, all one way round from the top
        for (let i = 0; i < n * 2; i++) { const j = Math.floor(i / 2), q = out[j % n], e = out[(j + 1) % n], half = j < n / 2 ? 1 : -1, t = e.p.clone().sub(q.p).normalize().multiplyScalar(half), side = i % 2 ? 1 : -1; k.lock(q.p.clone().addScaledVector(q.n, -a.r * 0.04), t.clone().multiplyScalar(0.75).addScaledVector(z, side * 0.75).addScaledVector(q.n, 0.42), { len: a.r * 0.56, wide: a.r * 0.17, thick: 0.2, belly: 0.55, droop: 0.12, points: 5, skin: k.skinAt(q.p), sink: 'leaf', flat: q.n.toArray() as V3 }); }
        for (const [f, e] of [[0.2, 0.8], [0.3, 1], [0.7, 1], [0.8, 0.8]]) {
          const q = out[Math.round(f * n) % n], s = k.skinAt(q.p), R = a.r * 0.46 * e, m = frameAt(q.p.clone().addScaledVector(q.n, a.r * 0.17), q.n.clone().addScaledVector(z, 0.55));
          plate(k, 'lily', m, (b) => R * (0.42 + 0.58 * Math.pow(Math.abs(Math.cos(b * 3)), 0.8)), R * 0.05, s, { dome: -R * 0.12, cols: 48, wave: (p) => 0.5 * Math.hypot(p.x, p.z) ** 2 / R });
          for (let i = 0; i < 4; i++) { const b = i * 1.57 + f * 9, tip = new Vector3(Math.cos(b) * R * 0.2, R * 0.42, Math.sin(b) * R * 0.2).applyMatrix4(m); k.cord('lily', [new Vector3(0, 0, 0).applyMatrix4(m), tip], R * 0.03, s, { cols: 4 }); k.bead('pollen', tip, R * 0.075, s, { rows: 5, cols: 6 }); }
        }
        // the ribbon: a bow under the chin and two ends with a gold edge
        const low = out[Math.round(n / 2) % n], s = k.trunkAt(low.p), w = a.r * 0.22, face = low.n.clone().addScaledVector(z, 0.9).normalize(), o = low.p.clone().addScaledVector(face, a.r * 0.13), x = new Vector3(1, 0, 0), dn = new Vector3(0, -1, 0).addScaledVector(face, 0.12).normalize();
        k.bead('ribbon', o, [w * 0.5, w * 0.55, w * 0.42], s, { rows: 7, cols: 10 });
        const room = Math.max(0.25, Math.min(0.92, (o.y - 0.02) / a.r - 0.1));
        for (const g of [1, -1]) {
          const loop = [[0, 0, 0], [0.55, 0.22, 0.1], [0.78, 0.02, 0.05], [0.5, -0.14, 0.12], [0, 0, 0.02]].map(([u, v, d]) => o.clone().addScaledVector(x, g * u * a.r * 0.75).addScaledVector(UP, v * a.r * 0.75).addScaledVector(face, d * a.r));
          sweep(k.sink('ribbon'), loop, () => [w * 0.13, w * 0.62], s, { cols: 8, caps: true, up: x });
          const end = [0, 0.4, 0.75, 1].map((f) => o.clone().addScaledVector(dn, f * a.r * room).addScaledVector(x, g * a.r * (0.06 + 0.3 * f)).addScaledVector(face, a.r * (0.03 + 0.05 * Math.sin(f * 5))));
          sweep(k.sink('ribbon'), end, () => [w * 0.62, w * 0.1], s, { cols: 8, caps: true, up: face });
          k.cord('edge', [-0.6, 0, 0.6].map((q) => end[3].clone().addScaledVector(x, q * w).addScaledVector(face, w * 0.05)), w * 0.13, s, { cols: 5 });
        }
      },
    },
    {
      id: 'possum-bumbag', label: 'Belt bag', about: 'For what one finds on the way: a second pouch, that has a zip.', slot: 'body',
      channels: { belt: { kind: 'braid', color: '#2f3b46' }, bag: { kind: 'cloth', color: '#e2553f' }, flap: { kind: 'cloth', color: '#f2b63c' }, zip: { kind: 'metal', color: '#d9d6cc' }, dough: { kind: 'leather', color: '#c98f4e' }, leaf: { kind: 'cloth', color: '#6b9a55' } },
      build(k) {
        const [, by, bz] = k.j('Body'), [, ly, lz] = k.j('Loin'), at = new Vector3(0, lerp(by, ly, 0.72) - 0.02, lerp(bz, lz, 0.72)), rg = k.ring(at, [0, 0, 1], 24), u = rg.reduce((q, e) => q + e.p.distanceTo(at), 0) / 24, out = k.strap('belt', at, [0, 0.1, 1], { wide: u * 0.2, thick: u * 0.045, skin: k.trunkAt }), n = out.length;
        const q = out[Math.round(n * 0.27)], s = k.trunkAt(q.p), m = frameAt(q.p.clone().addScaledVector(q.n, u * 0.12), q.n, [0, 0, 1]), at2 = (x: number, y: number, z: number) => new Vector3(x * u, y * u, z * u).applyMatrix4(m);
        // (in the frame: +Y out of the flank, +Z ahead, so +X is up along it on its left)
        pad(k, 'bag', m, [0.27 * u, 0.17 * u, 0.44 * u], s, 0.45, (p) => { if (p.x < 0) p.y *= 1.12; });
        const up = Math.sign(at2(1, 0, 0).y - at2(0, 0, 0).y) || 1;
        pad(k, 'flap', m.clone().multiply(new Matrix4().makeTranslation(up * 0.06 * u, -0.012 * u, 0)), [0.225 * u, 0.2 * u, 0.45 * u], s, 0.5);
        k.cord('zip', [-0.34, -0.17, 0, 0.17, 0.34].map((z) => at2(up * (0.1 - 0.35 * z * z), 0.195 - 0.2 * z * z, z)), u * 0.018, s, { cols: 6 });
        k.cord('zip', [at2(up * 0.07, 0.19, 0.3), at2(up * 0.0, 0.215, 0.33), at2(up * -0.07, 0.205, 0.34)], u * 0.024, s, { cols: 6 });
        // what is in it looks out at the top: a biscuit, and something green
        plate(k, 'dough', frameAt(at2(up * 0.25, 0.02, -0.12), at2(0, 1, 0.25).sub(at2(0, 0, 0)), [0, 1, 0]), (a) => u * 0.17 * (1 + 0.03 * Math.sin(a * 6)), u * 0.028, s, { cols: 24 });
        for (const e of [0, 1, 2]) k.lock(at2(up * 0.2, 0.03, 0.14 + 0.05 * e), at2(up * 1, 0.1 * e, -0.3 + 0.45 * e).sub(at2(0, 0, 0)), { len: 0.24 * u, wide: 0.055 * u, thick: 0.25, belly: 0.5, droop: 0.25, points: 5, skin: s, sink: 'leaf' });
        buckle(k, 'zip', out[Math.round(n * 0.92) % n], u * 0.13, new Vector3(0, 0, 1), k.trunkAt(out[Math.round(n * 0.92) % n].p));
      },
    },
    {
      id: 'possum-parachute', label: 'Parachute', about: 'For gliders: only in case. For all the others: in any case.', slot: 'back',
      channels: { pack: { kind: 'cloth', color: '#5f7049' }, flap: { kind: 'cloth', color: '#75875a' }, strap: { kind: 'braid', color: '#3a3f33' }, silk: { kind: 'cloth', color: '#f0803c' }, handle: { kind: 'plastic', color: '#d8342c' }, metal: { kind: 'metal', color: '#c9c8bf' } },
      build(k) {
        const a = k.need('saddle'), r = a.r, s = k.trunkAt(a.at), [, , cz] = k.j('Chest'), [, , lz] = k.j('Loin'), long = Math.min(1.25 * r, (cz - lz) * 0.5), at = (x: number, y: number, z: number) => new Vector3(x * r, y * r, z * long).add(a.at);
        const mid = (z: number): V3 => { const top = k.flesh.hit([0, k.j('Body')[1], z], [0, 1, 0], 1, true)!, bot = k.flesh.hit([0, k.j('Body')[1], z], [0, -1, 0], 1, true)!; return [0, (top.y + bot.y) / 2, z]; }, hoops = [0.62, -0.72].map((f) => k.strap('strap', mid(a.at.z + f * long), [0, 0, 1], { wide: r * 0.17, thick: r * 0.05, skin: k.trunkAt }));
        pad(k, 'pack', new Matrix4().makeTranslation(...at(0, 0.26, 0).toArray()), [0.66 * r, 0.33 * r, 1.02 * long], s, 0.55, (p) => { p.x *= 1 - 0.1 * Math.max(0, p.y); if (p.y < 0) p.y += 0.35 * (1 - p.x * p.x) * -p.y; });
        // four flaps folded to the middle, held by a pin, and silk that will not wait
        for (const [x, z, w, d] of [[0.3, 0, 0.3, 0.86], [-0.3, 0, 0.3, 0.86], [0, 0.46, 0.5, 0.42], [0, -0.46, 0.5, 0.42]]) pad(k, 'flap', new Matrix4().makeTranslation(...at(x, x ? 0.55 : 0.585, z).toArray()), [w * r, 0.05 * r, d * long], s, 0.6, (p) => { p.y -= 0.5 * p.x * p.x * (x ? 1 : 0.4); });
        for (const [x, z] of [[0.18, 0.12], [-0.12, 0.2], [0.02, -0.16], [0.2, -0.05]]) k.lock(at(x * 0.6, 0.58, z), [x, 0.8, z * 2], { len: 0.34 * r, wide: 0.12 * r, thick: 0.4, belly: 0.65, droop: 0.4, points: 6, skin: s, sink: 'silk' });
        k.cord('metal', [at(-0.24, 0.655, 0.02), at(0, 0.675, 0), at(0.24, 0.655, -0.02)], r * 0.022, s, { cols: 5 });
        // the handle on its cable, where a hand (or a set of teeth) finds it
        const n = hoops[0].length, h0 = hoops[0][Math.round(n * 0.2)], o = h0.p.clone().addScaledVector(h0.n, r * 0.05), sk = k.trunkAt(o), f = frameAt(o, h0.n, [0, 0, 1]);
        k.cord('metal', [at(0.24, 0.655, -0.02), at(0.62, 0.5, 0.2), o.clone().addScaledVector(UP, r * 0.16)], r * 0.02, s, { cols: 5 });
        sweep(k.sink('handle'), ([[0.16, -0.2], [0.16, 0.2], [-0.14, 0.13], [-0.14, -0.13]] as [number, number][]).flatMap(([x, z], i, l) => { const [x1, z1] = l[(i + 1) % 4]; return [0.12, 0.5, 0.88].map((q) => new Vector3(lerp(x, x1, q) * r, 0, lerp(z, z1, q) * r).applyMatrix4(f)); }), r * 0.036, sk, { closed: true, cols: 7 });
        for (const l of hoops) buckle(k, 'metal', l[Math.round(l.length * 0.78)], r * 0.13, new Vector3(0, -1, 0), k.trunkAt(l[Math.round(l.length * 0.78)].p));
      },
    },
    {
      id: 'possum-tag', label: 'Label on the tail', about: 'Says who it is, where it belongs, and that it is not dead. Please do not bury.', slot: 'tail',
      channels: { card: { kind: 'leather', color: '#e3cda0' }, string: { kind: 'braid', color: '#a8442f' }, ink: { kind: 'cloth', color: '#4a3a3a' }, eyelet: { kind: 'metal', color: '#c79a4a' } },
      build(k) {
        const f = locks(k.traits) ? 0.5 : 0.22, t = k.tail(f), R = Math.max(0.056, Math.min(0.085, t.r * 1.8 + 0.036)), s = t.skin, room = 2.1 * R + 0.02;
        k.strap('string', t.p, t.d, { wide: t.r * 0.3 + 0.004, thick: 0.004, round: true, of: t.of, skin: () => s, cols: 14 });
                // (it hangs back along its left side: straight down it would be in the ground as soon as the animal lies down)
        const way = t.d.clone().add(new Vector3(0.12, 0.06, 0)).normalize(), out = new Vector3(1, 0, 0).addScaledVector(way, -way.x).normalize(), o = t.p.clone().addScaledVector(out, t.r + 0.004), len = room * 0.72, w = Math.min(R * 0.62, len * 0.5), m = new Matrix4().makeBasis(new Vector3().crossVectors(out, way), out, way).setPosition(o.clone().addScaledVector(way, room - len / 2).addScaledVector(UP, w * 0.55)), at = (x: number, z: number, d: number) => new Vector3(x * w, d, z * len * 0.5).applyMatrix4(m);
        for (const g of [1, -1]) k.cord('string', [o.clone().addScaledVector(UP, g * t.r * 0.35), at(0, -0.9, g * 0.004), at(0, -0.72, 0)], 0.0022, s, { cols: 5 });
        // a card with its two upper corners cut off, and what is written on it, on both sides
        plate(k, 'card', m, (a) => { const c = Math.abs(Math.cos(a)), n = Math.sin(a), box = Math.min(w / Math.max(1e-3, c), (len * 0.5) / Math.max(1e-3, Math.abs(n))), cut = n < 0 ? (0.72 * (w + len * 0.5)) / (c + Math.abs(n)) : 9; return Math.min(box, cut); }, 0.0035, s, { cols: 64 });
        for (const g of [1, -1]) {
          hoop(k, 'eyelet', m.clone().multiply(new Matrix4().makeTranslation(0, g * 0.0036, -len * 0.36)), w * 0.17, w * 0.055, s);
          for (const [z, a, b] of [[-0.3, -0.62, 0.5], [0.02, -0.62, 0.66], [0.32, -0.62, 0.2], [0.64, 0.05, 0.6]]) k.cord('ink', [0, 0.25, 0.5, 0.75, 1].map((q) => at(lerp(a, b, q) * g, z + 0.05 * Math.sin(q * 17 + z * 5), g * 0.0044)), w * 0.045, s, { cols: 4 });
        }
      },
    },
  ],
});
const pat = (t: Traits): string => t.pattern;
