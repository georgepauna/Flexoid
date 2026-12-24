import { box } from '../../core/prims';
import { finFlesh, rope } from '../cetaceans';
import { breathe, clip, float, fold, rounds, SWIMMER } from '../clips/swimmer';
import { boss, chart, D, face, FIELDS, Head, headFrame, hide, jawFrame, Line, NOD, OPEN, P, Skull, skullFlesh, skullParts, tri, wide } from '../dinosaurs';
import type { Kit } from '../kit';
import { addGrid, buckle, clamp, curve, fish, kept, lerp, Matrix4, Quaternion, round, show, SMALL, smoothstep, stand, sweep, TAU, V, V3, v3, Vector3, wire, Y, Z } from '../oldreptiles';
import type { Skin } from '../oldreptiles';
import { edge, noise } from '../paint';
import type { RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, ring, wave } from '../pose';
import type { Skel } from '../skel';
import { addFin, blade, Fin, finSurface, flank, Hull, moveFin, moveFins, SwimSkel, SwimStyle, swimwear, undulate } from '../swimmers';
import { registerSpecies } from '../types';
import type { AnimalClip, ClipContext, Traits, WearDef } from '../types';

/**
 * The reptiles that went back into the sea: a body between four flippers that row in turns, and at the end of it a neck
 * and a head as its form has them. It is of the plan of the swimmers, with three things of its own: a real neck (`roles.neck`,
 * so what is worn on a neck is worn there), the skulls of the dinosaurs, and `row`, the stroke of the four flippers.
 *
 * A `Form` is an outline from the back of the skull to the end of the tail, with the joints in it, its skull and its
 * flippers; the sliders stretch it ahead of `root[0]` (the neck) and behind `root[1]` (the tail).
 */
const ID = 'plesiosaur';

// ---- its shape ---------------------------------------------------------------------------------------------------------------------------------------
/** Where along it, how high its middle, half its width, up, down; and 1 where it is a fin (the slider for the fins makes it higher). */
type St = [number, number, number, number, number, number?];
interface Flip { z: number; round: number; path: V3[]; chord: number[]; thick: [number, number]; joints: number }
interface Form {
  /** All of it, against the others: they are all about one long. */
  g: number;
  st: St[]; root: [number, number]; head: [number, number]; hs: number; skull: string;
  neck: number[]; chest: number[]; back: number[]; tail: number[]; girth: number;
  fore: Flip; hind: Flip;
  /** The crescent of a tail that beats, and the fin on the back. */
  moon?: number; dorsal?: [number, number];
  style: Partial<SwimStyle>;
  /** How much the flippers do, how far the neck bends. */
  row: number; crane: number;
  /** The scales: from one to the next, and how much of a line is between them. */
  scales: [number, number];
}
const WING: V3[] = [[0, 0, 0], [0.095, -0.02, 0.006], [0.2, -0.046, -0.02], [0.295, -0.068, -0.068], [0.36, -0.08, -0.125]], BACKWING: V3[] = [[0, 0, 0], [0.09, -0.024, -0.016], [0.185, -0.05, -0.06], [0.265, -0.068, -0.118], [0.315, -0.076, -0.17]];
const PADDLE: V3[] = [[0, 0, 0], [0.065, -0.024, 0], [0.135, -0.05, -0.026], [0.19, -0.066, -0.062]], BACKPADDLE: V3[] = [[0, 0, 0], [0.06, -0.024, -0.016], [0.122, -0.048, -0.056], [0.168, -0.062, -0.1]];
const SICKLE: V3[] = [[0, 0, 0], [0.07, -0.034, -0.014], [0.14, -0.072, -0.056], [0.19, -0.094, -0.112]];
const FORMS: Record<string, Form> = {
  long: {
    g: 0.84, root: [0.2, -0.24], head: [0.7, 0.165], hs: 0.78, skull: 'needle', girth: -0.03,
    st: [[0.715, 0.166, 0.031, 0.034, 0.033], [0.62, 0.142, 0.03, 0.034, 0.033], [0.5, 0.105, 0.034, 0.038, 0.038], [0.38, 0.064, 0.045, 0.049, 0.05], [0.27, 0.028, 0.073, 0.073, 0.074], [0.17, 0.006, 0.118, 0.102, 0.1], [0.05, 0, 0.155, 0.125, 0.118], [-0.08, 0, 0.154, 0.122, 0.114], [-0.2, 0, 0.112, 0.093, 0.088], [-0.3, 0, 0.062, 0.06, 0.056], [-0.4, 0.002, 0.034, 0.042, 0.038], [-0.48, 0.008, 0.018, 0.056, 0.036, 1], [-0.55, 0.018, 0.011, 0.052, 0.03, 1], [-0.605, 0.026, 0.008, 0.022, 0.014, 1]],
    neck: [0.235, 0.302, 0.369, 0.436, 0.503, 0.57, 0.636], chest: [0.09, 0.17], back: [-0.11], tail: [-0.23, -0.32, -0.41, -0.5],
    fore: { z: 0.12, round: -22, path: WING, chord: [0.08, 0.108, 0.094, 0.064, 0.018], thick: [0.027, 0.0095], joints: 3 }, hind: { z: -0.17, round: -18, path: BACKWING, chord: [0.074, 0.102, 0.09, 0.06, 0.017], thick: [0.025, 0.0095], joints: 3 },
    style: { much: 0.03, from: 0.55, head: 0.02, arms: 0, soft: 0.5, bank: 20 }, row: 1, crane: 1, scales: [0.0185, 0.7],
  },
  short: {
    g: 0.86, root: [0.16, -0.24], head: [0.25, 0.012], hs: 1.4, skull: 'jaws', girth: -0.04,
    st: [[0.262, 0.012, 0.086, 0.08, 0.082], [0.2, 0.004, 0.094, 0.088, 0.094], [0.1, 0, 0.138, 0.124, 0.124], [-0.03, 0, 0.158, 0.134, 0.13], [-0.16, 0, 0.13, 0.112, 0.108], [-0.28, 0, 0.074, 0.074, 0.068], [-0.39, 0, 0.038, 0.046, 0.043], [-0.48, 0.006, 0.02, 0.066, 0.046, 1], [-0.56, 0.014, 0.012, 0.062, 0.04, 1], [-0.62, 0.022, 0.009, 0.026, 0.018, 1]],
    neck: [0.155, 0.205], chest: [0.08], back: [-0.11], tail: [-0.23, -0.32, -0.41, -0.5],
    fore: { z: 0.1, round: -24, path: WING, chord: [0.09, 0.12, 0.106, 0.074, 0.022], thick: [0.03, 0.01], joints: 3 }, hind: { z: -0.17, round: -20, path: BACKWING.map(([x, y, z]): V3 => [x * 1.08, y * 1.08, z * 1.08]), chord: [0.09, 0.126, 0.112, 0.078, 0.022], thick: [0.029, 0.01], joints: 3 },
    style: { much: 0.035, from: 0.55, head: 0.03, arms: 0, soft: 0.5, bank: 18, gape: 2 }, row: 0.85, crane: 0.42, scales: [0.021, 0.8],
  },
  dolphin: {
    g: 0.98, root: [0.13, -0.3], head: [0.19, 0], hs: 1, skull: 'snipe', girth: 0.0,
    st: [[0.2, 0, 0.086, 0.085, 0.084], [0.12, 0, 0.114, 0.116, 0.118], [0.0, 0, 0.126, 0.13, 0.132], [-0.12, 0, 0.102, 0.112, 0.112], [-0.24, 0, 0.062, 0.077, 0.074], [-0.34, 0, 0.034, 0.047, 0.044], [-0.41, -0.005, 0.02, 0.031, 0.03], [-0.45, -0.01, 0.015, 0.023, 0.022]],
    neck: [0.145], chest: [0.08], back: [-0.08], tail: [-0.17, -0.25, -0.325, -0.39],
    fore: { z: 0.115, round: -34, path: SICKLE, chord: [0.075, 0.092, 0.066, 0.016], thick: [0.023, 0.0095], joints: 3 }, hind: { z: -0.2, round: -46, path: SICKLE.map(([x, y, z]): V3 => [x * 0.55, y * 0.55, z * 0.62]), chord: [0.042, 0.05, 0.036, 0.012], thick: [0.014, 0.009], joints: 2 },
    moon: 1, dorsal: [-0.01, 1],
    style: { much: 0.09, from: 0.42, head: 0.1, arms: 0, soft: 0.3, bank: 22 }, row: 0.3, crane: 0.2, scales: [0.0165, 0.5],
  },
  lizard: {
    g: 0.74, root: [0.22, -0.2], head: [0.4, 0.006], hs: 1.12, skull: 'monitor', girth: 0.03,
    st: [[0.415, 0.006, 0.064, 0.055, 0.062], [0.33, 0, 0.068, 0.064, 0.07], [0.21, 0, 0.104, 0.098, 0.104], [0.05, 0, 0.12, 0.112, 0.118], [-0.1, 0, 0.104, 0.103, 0.102], [-0.22, 0, 0.07, 0.08, 0.074], [-0.36, 0, 0.044, 0.063, 0.054], [-0.5, 0, 0.03, 0.053, 0.045], [-0.63, -0.006, 0.021, 0.062, 0.05, 1], [-0.74, -0.022, 0.014, 0.1, 0.06, 1], [-0.84, -0.05, 0.011, 0.09, 0.052, 1], [-0.93, -0.082, 0.0085, 0.036, 0.022, 1]],
    neck: [0.24, 0.32], chest: [0.08, 0.16], back: [-0.08, -0.17], tail: [-0.27, -0.38, -0.49, -0.6, -0.7, -0.8],
    fore: { z: 0.17, round: -34, path: PADDLE, chord: [0.066, 0.1, 0.112, 0.058], thick: [0.024, 0.0105], joints: 3 }, hind: { z: -0.17, round: -36, path: BACKPADDLE, chord: [0.054, 0.082, 0.092, 0.048], thick: [0.02, 0.0105], joints: 2 },
    style: { much: 0.085, from: 0.3, head: 0.12, arms: 0, soft: 0.5, bank: 16 }, row: 0.42, crane: 0.5, scales: [0.022, 1],
  },
  croc: {
    g: 0.86, root: [0.16, -0.22], head: [0.27, 0.004], hs: 1.06, skull: 'tongs', girth: -0.01,
    st: [[0.282, 0.004, 0.052, 0.048, 0.05], [0.22, 0, 0.056, 0.055, 0.059], [0.13, 0, 0.087, 0.083, 0.086], [0, 0, 0.105, 0.096, 0.1], [-0.13, 0, 0.09, 0.087, 0.088], [-0.25, 0, 0.056, 0.063, 0.061], [-0.36, 0, 0.036, 0.046, 0.044], [-0.46, -0.002, 0.024, 0.036, 0.034], [-0.54, -0.014, 0.016, 0.08, 0.034, 1], [-0.62, -0.042, 0.011, 0.105, 0.032, 1], [-0.7, -0.078, 0.0085, 0.04, 0.022, 1]],
    neck: [0.17, 0.222], chest: [0.08], back: [-0.08, -0.16], tail: [-0.23, -0.31, -0.39, -0.47, -0.55, -0.63],
    fore: { z: 0.1, round: -36, path: SICKLE.map(([x, y, z]): V3 => [x * 0.62, y * 0.62, z * 0.66]), chord: [0.048, 0.062, 0.046, 0.014], thick: [0.017, 0.0095], joints: 2 }, hind: { z: -0.19, round: -34, path: BACKPADDLE.map(([x, y, z]): V3 => [x * 1.05, y * 1.05, z * 1.15]), chord: [0.056, 0.082, 0.078, 0.034], thick: [0.021, 0.0095], joints: 3 },
    style: { much: 0.085, from: 0.32, head: 0.1, arms: 0, soft: 0.5, bank: 16 }, row: 0.4, crane: 0.42, scales: [0.02, 0.9],
  },
  shell: {
    g: 0.98, root: [0.13, -0.18], head: [0.225, 0.008], hs: 1.02, skull: 'mug', girth: -0.03,
    st: [[0.236, 0.008, 0.052, 0.046, 0.048], [0.18, 0, 0.066, 0.06, 0.062], [0.11, -0.002, 0.138, 0.086, 0.084], [0, 0, 0.196, 0.104, 0.088], [-0.11, 0, 0.184, 0.098, 0.084], [-0.2, 0, 0.11, 0.072, 0.066], [-0.29, 0, 0.054, 0.048, 0.045], [-0.4, 0, 0.034, 0.035, 0.032], [-0.52, 0.002, 0.018, 0.026, 0.022], [-0.6, 0.006, 0.009, 0.013, 0.011]],
    neck: [0.13, 0.18], chest: [0.07], back: [-0.09], tail: [-0.19, -0.29, -0.39, -0.49],
    fore: { z: 0.085, round: -14, path: PADDLE.map(([x, y, z]): V3 => [x * 0.94, y * 0.9, z]), chord: [0.066, 0.096, 0.118, 0.066], thick: [0.026, 0.0115], joints: 3 }, hind: { z: -0.14, round: -14, path: BACKPADDLE.map(([x, y, z]): V3 => [x * 0.95, y * 0.9, z]), chord: [0.062, 0.088, 0.106, 0.06], thick: [0.024, 0.0115], joints: 3 },
    style: { much: 0.04, from: 0.5, head: 0.05, arms: 0, soft: 0.6, bank: 14 }, row: 0.8, crane: 0.45, scales: [0.024, 1],
  },
};
const SKULLS: Record<string, Skull> = {
  // a small one, all eyes and needles
  needle: { top: [P(-0.012, 0.002, 0.04, 0.04, 0.038), P(0.035, 0.01, 0.052, 0.046, 0.04), P(0.08, 0.002, 0.047, 0.038, 0.034), P(0.125, -0.008, 0.037, 0.028, 0.026), P(0.165, -0.016, 0.029, 0.021, 0.02), P(0.186, -0.02, 0.021, 0.014, 0.013)], low: [P(0.012, -0.05, 0.04, 0.02, 0.022), P(0.07, -0.049, 0.038, 0.018, 0.019), P(0.125, -0.044, 0.031, 0.015, 0.016), P(0.16, -0.042, 0.025, 0.012, 0.0125), P(0.178, -0.041, 0.018, 0.009, 0.009)], corner: 0.052, eye: [0.0415, 0.021, 0.074], eyeR: 0.0205, look: [0.9, 0.12, 0.45], nostril: [0.017, 0.006, 0.142], nr: 0.005, hinge: [-0.03, 0], teeth: [0.066, 0.182, 9, 0.024], brow: 0.5, cheek: 0.7 },
  // all jaws
  jaws: { top: [P(-0.012, 0.004, 0.062, 0.054, 0.054), P(0.045, 0.012, 0.08, 0.058, 0.052), P(0.11, 0.006, 0.064, 0.047, 0.044), P(0.19, -0.004, 0.044, 0.036, 0.034), P(0.26, -0.01, 0.0365, 0.03, 0.028), P(0.312, -0.017, 0.03, 0.022, 0.02)], low: [P(0.012, -0.072, 0.066, 0.031, 0.036), P(0.1, -0.073, 0.057, 0.03, 0.03), P(0.19, -0.065, 0.04, 0.024, 0.026), P(0.26, -0.061, 0.0345, 0.021, 0.023), P(0.3, -0.057, 0.028, 0.017, 0.018)], corner: 0.045, eye: [0.06, 0.036, 0.09], eyeR: 0.0165, look: [0.8, 0.22, 0.6], nostril: [0.024, 0.014, 0.176], nr: 0.0062, hinge: [-0.043, 0], teeth: [0.075, 0.306, 12, 0.036], brow: 1, cheek: 1 },
  // a spindle for a snout, and eyes like plates
  snipe: { top: [P(-0.012, 0, 0.086, 0.084, 0.072), P(0.045, 0.002, 0.084, 0.078, 0.064), P(0.1, -0.008, 0.058, 0.05, 0.04), P(0.15, -0.016, 0.0315, 0.027, 0.0245), P(0.23, -0.019, 0.0195, 0.0165, 0.016), P(0.31, -0.019, 0.0135, 0.012, 0.0115), P(0.36, -0.0185, 0.009, 0.0078, 0.0075)], low: [P(0.012, -0.064, 0.066, 0.028, 0.034), P(0.08, -0.062, 0.046, 0.022, 0.025), P(0.15, -0.053, 0.0265, 0.0155, 0.017), P(0.23, -0.048, 0.017, 0.012, 0.013), P(0.31, -0.043, 0.0125, 0.0095, 0.0105), P(0.352, -0.0405, 0.0085, 0.0072, 0.0075)], corner: 0.085, eye: [0.071, 0.006, 0.062], eyeR: 0.0315, look: [0.96, 0.05, 0.28], nostril: [0.021, 0.006, 0.138], nr: 0.0052, hinge: [-0.042, 0], teeth: [0.115, 0.348, 15, 0.011], brow: 0.28, cheek: 0.5 },
  monitor: { top: [P(-0.012, 0.004, 0.058, 0.047, 0.045), P(0.045, 0.01, 0.068, 0.048, 0.043), P(0.11, 0.004, 0.054, 0.04, 0.036), P(0.18, -0.003, 0.04, 0.032, 0.029), P(0.24, -0.01, 0.031, 0.025, 0.023), P(0.277, -0.016, 0.022, 0.017, 0.0155)], low: [P(0.012, -0.057, 0.053, 0.024, 0.027), P(0.1, -0.056, 0.046, 0.023, 0.023), P(0.18, -0.05, 0.035, 0.019, 0.02), P(0.235, -0.048, 0.028, 0.016, 0.017), P(0.267, -0.046, 0.02, 0.012, 0.0125)], corner: 0.045, eye: [0.054, 0.028, 0.086], eyeR: 0.0175, look: [0.86, 0.1, 0.55], nostril: [0.021, 0.008, 0.216], nr: 0.0062, hinge: [-0.036, 0], teeth: [0.072, 0.268, 12, 0.025], brow: 0.85, cheek: 0.9 },
  tongs: { top: [P(-0.012, 0.004, 0.05, 0.043, 0.041), P(0.045, 0.009, 0.056, 0.043, 0.039), P(0.105, -0.002, 0.04, 0.031, 0.031), P(0.18, -0.012, 0.0235, 0.0195, 0.02), P(0.28, -0.018, 0.0185, 0.0155, 0.0165), P(0.35, -0.02, 0.022, 0.017, 0.018), P(0.386, -0.022, 0.018, 0.013, 0.0135)], low: [P(0.012, -0.055, 0.047, 0.023, 0.025), P(0.1, -0.054, 0.036, 0.021, 0.021), P(0.18, -0.052, 0.022, 0.0145, 0.0155), P(0.28, -0.051, 0.0175, 0.0125, 0.0135), P(0.35, -0.053, 0.0205, 0.013, 0.015), P(0.377, -0.053, 0.0165, 0.0105, 0.0115)], corner: 0.06, eye: [0.046, 0.024, 0.087], eyeR: 0.0152, look: [0.86, 0.16, 0.52], nostril: [0.0125, 0.0, 0.362], nr: 0.005, hinge: [-0.034, 0], teeth: [0.095, 0.378, 17, 0.0205], brow: 0.95, cheek: 0.7 },
  // a muzzle like a pair of pincers with a face behind it
  mug: { top: [P(-0.012, 0.004, 0.052, 0.049, 0.046), P(0.04, 0.012, 0.064, 0.054, 0.048), P(0.088, 0.004, 0.056, 0.045, 0.04), P(0.128, -0.008, 0.044, 0.034, 0.027), P(0.156, -0.017, 0.035, 0.023, 0.017)], low: [P(0.012, -0.06, 0.053, 0.026, 0.031), P(0.07, -0.06, 0.05, 0.024, 0.027), P(0.115, -0.054, 0.04, 0.019, 0.021), P(0.143, -0.051, 0.031, 0.015, 0.0155)], corner: 0.06, eye: [0.05, 0.026, 0.07], eyeR: 0.0195, look: [0.84, 0.12, 0.55], nostril: [0.018, 0.008, 0.138], nr: 0.006, hinge: [-0.034, 0], brow: 0.5, cheek: 1.15 },
};

interface Shape extends Head { f: Form; h: Hull; fins: Fin[]; Z: (z: number) => number; g: number; sharp: number; tip: V3; kind: string }
function shapeOf(t: Traits): Shape {
  const kind = FORMS[t.options.form] ? t.options.form : 'long', f = FORMS[kind], b = t.body, g = f.g, [N, T] = f.root, big = b.head * (1 + 0.08 * t.toon);
  const Z = (z: number): number => g * (z > N ? N + (z - N) * b.neck : z < T ? T + (z - T) * b.tail : z), Yy = (y: number, z: number): number => g * y * (z > N ? b.neck * b.rise : 1);
  const fat = (z: number): number => (z > N ? lerp(b.bulk, lerp(b.nape, big, 0.55 * smoothstep(lerp(N, f.head[0], 0.4), f.head[0], z)), smoothstep(N, lerp(N, f.head[0], 0.45), z)) : lerp(b.bulk, lerp(1, b.bulk, 0.4), smoothstep(T, T - 0.16, z)));
  const h = new Hull(f.st.map(([z, y, w, up, down, v]) => { const e = g * fat(z), u = v ? g * b.fin : e; return { z: Z(z), y: Yy(y, z), w: w * e, up: up * u, down: down * u }; }));
  // the skull, its snout as long as the slider says
  const k0 = SKULLS[f.skull], hs = f.hs * g * big, z = (v: number) => (v < 0.1 ? v : 0.1 + (v - 0.1) * b.snout), skull: Skull = { ...k0, top: k0.top.map((q) => ({ ...q, z: z(q.z) })), low: k0.low.map((q) => ({ ...q, z: z(q.z) })), eyeR: k0.eyeR * 1.08 * b.eyes, brow: k0.brow * (1 - 0.75 * smoothstep(1.1, 1.4, b.eyes)), nostril: [k0.nostril[0], k0.nostril[1], z(k0.nostril[2])], teeth: k0.teeth && [z(k0.teeth[0]), z(k0.teeth[1]), k0.teeth[2], k0.teeth[3]] };
  const H = headFrame([0, Yy(f.head[1], f.head[0]), Z(f.head[0])], hs, NOD), J = jawFrame(H, skull.hinge, OPEN), end = skull.top[skull.top.length - 1];
  const A = b.flippers, arm = (name: string, on: string, q: Flip): Fin => { const r = h.on(Z(q.z), q.round, -0.03 * g); return blade(name, on, 'arm', q.path.map(([x, y, zz]): V3 => [r[0] + x * A * g, r[1] + y * A * g, r[2] + zz * A * g]), q.chord.map((c) => c * g * lerp(1, A, 0.65)), { pair: true, joints: q.joints }); };
  const fins = [arm('FlipperF', f.chest.length > 1 ? 'Chest2' : 'Chest', f.fore), arm('FlipperH', f.back.length > 1 ? 'Hips' : 'Loin', f.hind)];
  if (f.dorsal) { const [dz, much] = f.dorsal, F = b.fin * much * g, z0 = Z(dz); fins.push(blade('Dorsal', 'Body', 'back', ([[0, -0.03], [0.022, 0.045], [0.06, 0.098], [0.108, 0.138]] as const).map(([q, y], i): V3 => [0, h.top(z0 - (i ? q * F : 0))[1] + (i ? y * F : -0.03), z0 - q * F]), [0.15, 0.11, 0.066, 0.016].map((c) => c * g * lerp(1, b.fin, 0.5)), { joints: 2 })); }
  if (f.moon) {
    const e = h.end, y = h.at(e).y, M = f.moon * b.fin * g, last = `Tail${f.tail.length}`;
    fins.push(blade('TailUp', last, 'tail', [[0, y + 0.004, e + 0.03], [0, y + 0.07 * M, e - 0.03 * M], [0, y + 0.145 * M, e - 0.07 * M], [0, y + 0.205 * M, e - 0.135 * M]], [0.05, 0.1 * M, 0.066 * M, 0.013], { ahead: [0, 0.35, 1], joints: 2 }));
    fins.push(blade('TailLow', last, 'tail', [[0, y - 0.004, e + 0.03], [0, y - 0.066 * M, e - 0.034 * M], [0, y - 0.14 * M, e - 0.082 * M], [0, y - 0.2 * M, e - 0.15 * M]], [0.05, 0.1 * M, 0.068 * M, 0.013], { ahead: [0, -0.35, 1], joints: 2 }));
  }
  return { f, h, fins, Z, g, hs, H, J, skull, kind, sharp: f.scales[1], tip: H(0, end.y, end.z + end.w * 0.8) };
}
const GEO = new WeakMap<Skel, Shape>();
const geo = (s: Skel): Shape => GEO.get(s)!;
function skeleton(t: Traits): SwimSkel {
  const q = shapeOf(t), { f, h, Z, H, J, skull } = q, s = new SwimSkel(), mid = (z: number): V3 => { const e = h.at(z); return [0, e.y + (e.up - e.down) * 0.4, z]; };
  s.bone('Body', null, [0, 0, 0]);
  const chain = (names: string[], z: number[], from: string): string => { let up = from; z.forEach((v, i) => (s.bone(names[i], up, mid(Z(v))), (up = names[i]))); return up; };
  const chest = ['Chest', 'Chest2'].slice(0, f.chest.length), neck = f.neck.map((_, i) => `Neck${i + 1}`), back = ['Loin', 'Hips'].slice(0, f.back.length), tail = f.tail.map((_, i) => `Tail${i + 1}`), eye = H(...skull.eye);
  s.bone('Head', chain(neck, f.neck, chain(chest, f.chest, 'Body')), H(0, 0, 0));
  s.bone('Jaw', 'Head', H(0, ...skull.hinge)).pair('Eye', 'Head', eye).pair('Lid', 'Head', eye);
  chain(tail, f.tail, chain(back, f.back, 'Body'));
  s.roles = { front: chest, back, neck, head: 'Head', jaw: 'Jaw', tail, ears: [], eye: 'Eye', lid: 'Lid', wing: [] };
  s.nose.set(...q.tip);
  s.end.set(0, h.at(h.end).y, h.end);
  Object.assign(s.style, f.style);
  for (const n of q.fins) addFin(s, n);
  const low = (z: number): V3 => { const w = wide(skull.low, z); return J(0, w.y + 0.5 * w.up, z); }, m = skull.low[skull.low.length - 1].z;
  s.bone('Tongue', 'Jaw', low(0.06)).bone('Tongue2', 'Tongue', low(m * 0.6));
  // what is carried in it until a clip shows it: a fish ahead of it, the one in its mouth, the rings its neck makes in the water, its breath
  s.bone('Reach', 'Body', [0, 0, 0.01]).bone('Prey', 'Reach', [0, 0, 0.03]).bone('Catch', 'Jaw', low(m * 0.86)).bone('Ripple', neck[0], mid(Z(f.neck[0]))).bone('Bubbles', 'Head', H(0, -0.03, skull.top[skull.top.length - 1].z * 0.8));
  GEO.set(s, q);
  return s;
}
/** The bones of its trunk from the nose to the tail, the neck with them. */
const spine = (k: Kit): string[] => { const r = k.skel.roles; return [...[...r.neck].reverse(), ...[...r.front].reverse(), 'Body', ...r.back, ...r.tail]; };

/** How long a fish is that it hunts. */
const fishOf = (q: Shape): number => clamp(1.15 * q.hs * q.skull.low[q.skull.low.length - 1].z, 0.155, 0.22);

// ---- its flesh --------------------------------------------------------------------------------------------------------------------------------------
function flesh(k: Kit): void {
  const q = geo(k.skel), { h, f: F, g, H, hs } = q, f = k.flesh;
  f.cell = 0.0114;
  // (a key at every place of the outline and one between each two)
  const zs = h.st.flatMap((s, i) => (i + 1 < h.st.length ? [s.z, (s.z + h.st[i + 1].z) / 2] : [s.z]));
  f.tube({ part: 'trunk', bones: spine(k), k: 0.03, keys: zs.map((z) => { const s = h.at(z); return { p: [0, s.y, z] as V3, r: [Math.max(0.0085, s.w), Math.max(0.0085, s.up), Math.max(0.0085, s.down)] as [number, number, number] }; }) });
  skullFlesh(k, q, q.kind === 'short' ? 0.006 : 0.002);
  for (const n of q.fins) { const fl = n.name === 'FlipperF' ? F.fore : n.name === 'FlipperH' ? F.hind : null; finFlesh(k, n, { thick: fl ? [fl.thick[0] * g, fl.thick[1]] : [0.02 * g, 0.0092], k: fl ? 0.034 * g : 0.028 * g, n: 8 }); }
  // the edges of the tail's fin, rounder than an oval so thin has them
  { const v = F.st.filter((s) => s[5]).map((s) => q.Z(s[0])), tail = k.skel.roles.tail, r = 0.0088; if (v.length) for (const e of [1, -1]) f.tube({ part: 'trunk', bones: tail, k: 0.012, keys: [q.Z(F.st[F.st.length - v.length - 1][0]), ...v].map((z, i) => { const s = h.at(z); return { p: [0, e > 0 ? s.y + s.up - r * (i ? 0.9 : 2.2) : s.y - s.down + r * (i ? 0.9 : 2.2), z] as V3, r }; }) }); }
  // the shoulder and the hip that the flippers work from
  f.both(() => { for (const [n, r] of [['FlipperF', 1], ['FlipperH', 0.85]] as const) { const [x, y, z] = k.j('Left' + n); f.ball({ part: 'trunk', at: [x * 0.82, y + 0.012 * g, z], r: [0.05 * g * r * (F.row * 0.5 + 0.5), 0.045 * g * r, 0.07 * g * r], k: 0.04 * g }); } });
  if (k.opt('back') === 'humps') for (const [z, r] of [[0.13, 0.7], [-0.02, 1], [-0.17, 0.75]] as const) { const p = h.top(q.Z(z)); f.ball({ part: 'trunk', at: [0, p[1] - 0.012 * g, p[2]], r: [0.052 * g * r, 0.062 * g * r, 0.056 * g * r], k: 0.03 * g }); }
  // finer where it is small: the head, and the fins outside the body
  const a = H(0, 0, 0), tip = q.tip, by = clamp(1 / Math.sqrt(hs), 1.15, 1.9), wide_ = Math.max(...h.st.map((s) => s.w)) + 0.014;
  f.finer('z', a[2] - 0.03, tip[2] + 0.02, by);
  if (hs < 0.95) { f.finer('y', a[1] - 0.085 * hs, a[1] + 0.07 * hs, by * 0.92); f.finer('x', -0.066 * hs, 0.066 * hs, by * 0.85); }
  f.finer('x', wide_, wide_ + 0.6, 1.35);
  f.finer('x', -wide_ - 0.6, -wide_, 1.35);
  f.finer('z', h.end - 0.4, h.end + (F.moon ? -0.01 : 0.16 * g), 1.5);
}

// ---- its colours ----------------------------------------------------------------------------------------------------------------------------------
interface Seen extends Shape { L: Line; lay: Record<string, { m: V3[]; d: V3; w: number[] }> }
const N = 24;
const seen = (t: Traits): Seen => chart(ID, t, () => {
  const s = skeleton(t), q = geo(s), lay: Seen['lay'] = {};
  for (const f of q.fins) { const at = finSurface(f), a = at(0), b = at(1), d = a(0.4).sub(b(0.4)).normalize(), pt = Array.from({ length: N + 1 }, (_, i) => [a(i / N), b(i / N)]); lay[f.name] = { m: pt.map(([u, v]) => u.clone().lerp(v, 0.5).toArray() as V3), d: d.toArray() as V3, w: pt.map(([u, v]) => u.distanceTo(v)) }; }
  return { ...q, L: new Line(s, (n) => (/Neck|Head/.test(n) ? 0.004 : /Tail/.test(n) ? 0 : 0.012)), lay };
});
const FACE = new Set(['head', 'jaw', 'brow', 'cheek']);
/** The pattern of the back, the same on both sides of its ridge: these are seen from above, and a band that breaks there shows. */
const meet = (t: Traits): typeof FIELDS[string] => { const f = FIELDS[t.pattern] ?? FIELDS.plain; return (s, r, side, seed) => { const v = f(s, r, side, seed), u = side < 0 ? smoothstep(48, 82, r) : 0; return u > 0 ? lerp(v, f(s, r, 1, seed), u) : v; }; };
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const q = seen(t);
  if (p.on === 'lid' || FACE.has(p.part)) return face(p, c, q, { band: t.options.mask !== 'none', size: 0.0175 * lerp(1, q.hs, 0.8), ear: q.kind === 'dolphin' ? 0.05 : undefined });
  if (p.on === 'knob') return void p.set(c.crest).tone(0.92 + 0.16 * noise(p.x, p.y, p.z, 0.02, 3));
  // (a flipper's colour ends round its root in a line of its own, whichever form the skin is counted to there)
  const fin = q.lay[p.part], paired = p.part.startsWith('Flipper'), d = rootOf(p, q);
  if (fin && (!paired || p.s > 0.3 || d < 0)) return flipper(p, c, t, fin, paired ? d : -1);
  hide(p, c, q.L, t, { size: q.f.scales[0], ink: q.sharp, back: 54, light: -4, belly: -40, tile: 0.03 }, meet(t));
  p.mix(p.ny > -0.45 ? c.flipper : c.belly, 1 - edge(d, 0, 0.002)).mix(c.ink, 0.55 * (1 - edge(Math.abs(d - 0.001), 0.0016, 0.002)));
}
/** How far a place is from the root of the nearest flipper: under 0 it is the flipper's. */
function rootOf(p: Spot, q: Seen): number {
  let m = 9;
  for (const n of ['FlipperF', 'FlipperH']) { const l = q.lay[n]; for (const i of p.part === n ? [3, 6, 9] : [3]) { const a = l.m[i], w = l.w[i] * 0.42; m = Math.min(m, p.from([[a[0] + l.d[0] * w, a[1] + l.d[1] * w, a[2] + l.d[2] * w], [a[0] - l.d[0] * w, a[1] - l.d[1] * w, a[2] - l.d[2] * w]], true) - l.w[i] * 0.46); } }
  return m + 0.006 * (noise(p.x, p.y, p.z, 0.022, 7) - 0.5);
}
/** A flipper: the bones of five fingers under the skin, row by row, the hem behind them light. */
function flipper(p: Spot, c: Record<string, RGB>, t: Traits, l: { m: V3[]; d: V3; w: number[] }, root: number): void {
  const u = clamp(p.s, 0, 1) * N, i = Math.min(N - 1, Math.floor(u)), e = u - i, x = Math.abs(p.x), at = (n: 0 | 1 | 2) => lerp(l.m[i][n], l.m[i + 1][n], e), w = lerp(l.w[i], l.w[i + 1], e) || 0.01, f = 0.5 - ((x - at(0)) * l.d[0] + (p.y - at(1)) * l.d[1] + (p.z - at(2)) * l.d[2]) / w, mid = p.part === 'Dorsal' || p.part.startsWith('Tail');
  const over = mid ? 1 : edge(p.ny, -0.05, 0.12), v = p.s + 0.012 * (noise(p.x, p.y, p.z, 0.03, t.seed) - 0.5);
  p.set(c.belly).mix(c.flipper, over);
  const r = f * 5.2, j = Math.floor(r), fr = r - j, a = v * 17 + (j % 2 ? 0.5 : 0) + 0.3 * j, bone = Math.abs(a - Math.floor(a) - 0.5) * 2, hem = edge(f, 0.86, 0.025);
  if (mid) p.mix(c.ink, 0.35 * edge(tri(v * 7 + f * 2.5), 0.8, 0.1));
  else {
    p.tone(1 + 0.12 * (over - 0.4) * smoothstep(0.95, 0.35, Math.abs(fr - 0.5) * 2) * (1 - hem));
    p.mix(c.ink, 0.55 * lerp(0.45, 1, over) * edge(Math.abs(fr - 0.5) * 2, 0.84, 0.1) * (1 - hem) * edge(v, 0.13, 0.08));
    p.mix(c.ink, 0.42 * lerp(0.4, 1, over) * edge(bone, 0.84, 0.1) * (1 - hem) * edge(v, 0.2, 0.08));
  }
  p.mix(c.web, 0.95 * hem * over).mix(c.ink, 0.5 * edge(f, 0.845, 0.012) * (1 - edge(f, 0.87, 0.012)) * over);
  if (t.pattern !== 'plain' && over > 0.5) { const m = t.pattern === 'spotted' ? 0 : edge(v, 0.8, 0.02); p.mix(c.mark, 0.9 * m * (1 - 0.6 * hem)); }
  if (p.s < 0.35 && !mid) p.mix(c.ink, 0.55 * (1 - edge(Math.abs(root - 0.001), 0.0016, 0.002)));
}

// ---- what is not skin ------------------------------------------------------------------------------------------------------------------------------
function parts(k: Kit): void {
  const q = geo(k.skel), { f: F, h, Z, g, hs, skull, H, J } = q;
  { const z = Z(F.girth), s = h.at(z); k.anchor('girth', { bone: 'Body', at: [0, s.y + (s.up - s.down) / 2, z], r: (s.w + (s.up + s.down) / 2) / 2 }); }
  skullParts(k, q, { round: q.kind !== 'croc' && q.kind !== 'lizard' && q.kind !== 'short', teeth: k.b('teeth') });
  if (q.kind === 'shell') {
    // the pegs it picks shells off a rock with, and flat stones of teeth behind them
    for (const [bone, w, S, up] of [['Head', skull.top, H, -1], ['Jaw', skull.low, J, 1]] as const) for (const [i, x] of [-0.72, -0.25, 0.25, 0.72].entries()) { const e = w[w.length - 1], y = up < 0 ? e.y - e.dn * 0.5 : e.y + e.up * 0.45, z = e.z + e.w * 0.5 * (1 - 0.5 * x * x), l = 0.021 * k.b('teeth') * (i % 3 ? 1 : 0.84); k.spike('tooth', [S(x * e.w * 0.9, y, z - 0.012), S(x * e.w * 1.02, y + up * l * 0.42, z + l * 0.5), S(x * e.w * 1.06, y + up * l * 0.9, z + l * 0.95)], 0.0115 * hs, k.on(bone), { steps: 5, cols: 8, tip: 0.62 }); }
  }
  const back = k.opt('back'), at = (z: number, round: number) => ({ ...flank(k, z, round), d: V(0, 0, 1) });
  if (back === 'scutes') for (const s of [1, -1]) for (let i = 0; i < 22; i++) { const f = i / 21, z = lerp(Z(0.12), Z(F.tail[3]), f), r = 0.021 * g * (1 - 0.55 * f); boss(k, 'knob', at(z, 90 + s * lerp(24, 34, f)), r, 1.25, r * 0.62, 1.2); }
  if (back === 'knobs') for (let i = 0; i < 9; i++) for (const o of [-52, -26, 0, 26, 52]) { const f = (i + (o % 52 ? 0.5 : 0)) / 9; if (f > 1) continue; const z = lerp(Z(0.085), Z(-0.19), f), r = 0.0165 * g * (1.15 - 0.5 * Math.abs(f - 0.45)) * (o ? 1 : 1.2); boss(k, 'knob', at(z, 90 + o), r, 1.1, r * 0.8); }
  // a fish of its own size, free (`prey`) and across its mouth
  const long = fishOf(q);
  fish(k, 'Prey', long);
  fish(k, 'Catch', long * 1.3, { at: [0, long * 0.06, 0], turn: [0, 90, 0] });
  // the rings round its neck where it comes out of the water
  { const T = kept(k, 'Ripple'), s = h.at(Z(F.neck[0])), R = (s.w + s.up) / 2, sk = k.on('Ripple'); for (const [r, th, ch] of [[1.12, 0.014, 'foam'], [1.75, 0.011, 'foam'], [2.6, 0.0075, 'foam']] as const) sweep(k.sink(ch), Array.from({ length: 64 }, (_, i) => { const a = (i / 64) * TAU, w = 1 + 0.03 * Math.sin(a * 5 + r * 3); return T(Math.cos(a) * R * r * w, 0, Math.sin(a) * R * r * w * 1.12); }), () => [th * 0.018 * g, th * 0.034 * g], sk, { closed: true, cols: 6, up: V(0, 1, 0) }); }
  { const T = kept(k, 'Bubbles'), sk = k.on('Bubbles'); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = (0.011 + 0.008 * ((i * 7) % 5) / 4) * (1 + 0.5 * (i / 9)); k.bead('water', T(Math.cos(a) * 0.022 * (1 + i * 0.12), 0.03 + i * 0.036, 0.05 + Math.sin(a) * 0.02), r * 0.02, sk, { rows: 6, cols: 9 }); } }
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------------
const TOP = new Vector3(0, 1, 0), AHEAD = new Vector3(1, 0, 0), ROLL = new Vector3(0, 0, 1);
/** Where a joint is and how it lies, by what the pose has turned so far. */
function where(p: APose, name: string): { p: Vector3; q: Quaternion } {
  const s = p.skel, line: number[] = [], turn = (v: Vector3, deg: number) => new Quaternion().setFromAxisAngle(v, deg * D);
  for (let i = s.index[name]; i >= 0; i = s.parent[i]) line.unshift(i);
  const q = turn(TOP, p.left).multiply(turn(AHEAD, -p.up)).multiply(turn(ROLL, p.roll)), at = s.at[line[0]].clone().add(V(p.x, p.y, p.z));
  line.forEach((b, k) => { if (k) at.add(s.at[b].clone().sub(s.at[line[k - 1]]).applyQuaternion(q)); const t = p.turns.get(s.names[b]); if (t) q.multiply(t); });
  return { p: at, q };
}
interface Row { much?: number; lag?: number; level?: number; left?: number; right?: number; back?: boolean; far?: number }
/**
 * The stroke: each flipper is a wing. It goes down with its leading edge down and up with it up, so both ways push it
 * ahead, and its tip comes after; the hind pair does the same not quite half a round later. `at` in rounds, `much` as
 * this form does it, `level` how high the flippers are held between, `left` and `right` how much each side does.
 */
function row(p: APose, at: number, o: Row = {}): void {
  const m = (o.much ?? 1) * geo(p.skel).f.row, back = o.back ? -1 : 1;
  for (const [side, k] of [['L', o.left ?? 1], ['R', o.right ?? 1]] as const) for (const [n, lag, big] of [['FlipperF', 0, 1], ['FlipperH', o.lag ?? 0.42, 0.9]] as const) {
    const a = at - lag, c = Math.cos(TAU * a), s = Math.sin(TAU * a), g = m * k * big;
    moveFin(p, n, { flap: (o.level ?? 5) + 35 * g * c, twist: -back * 25 * g * s, sweep: (o.far ?? 5) * g * (0.6 - c), curl: 22 * g * s }, side);
  }
}
/** The neck, as far as this one's goes; what a short one cannot do the body does. */
function crane(p: APose, o: { up?: number; left?: number; tilt?: number }): void {
  const c = geo(p.skel).f.crane, u = o.up ?? 0, l = o.left ?? 0;
  p.neck({ up: u * c, left: l * c, tilt: (o.tilt ?? 0) * c });
  p.up += u * (1 - c) * 0.35;
  p.left += l * (1 - c) * 0.45;
}
/** An S laid in the neck, as a snake draws it back: its lower half up by so many degrees and its upper half back again; `left` the same to the side. */
function ess(p: APose, up: number, left = 0): void {
  const n = p.skel.roles.neck, c = geo(p.skel).f.crane, w = n.map((_, i) => Math.cos((Math.PI * (i + 0.5)) / n.length)), sum = w.reduce((a, b) => a + Math.max(0, b), 0) || 1;
  if (n.length > 2) n.forEach((b, i) => p.turn(b, (-up * c * w[i]) / sum, (left * c * w[i]) / sum));
}
/** A neck is never quite still under water: a slow wave goes up it. */
function drift(p: APose, at: number, much = 1): void {
  const n = p.skel.roles.neck, c = geo(p.skel).f.crane * much * Math.sqrt(7 / n.length);
  n.forEach((b, i) => p.turn(b, 1.5 * c * wave(at * 2 - (0.5 * i) / n.length), 2.3 * c * wave(at - (0.7 * i) / n.length)));
}
/** What stands still in the world though the bone it hangs on does not: the rings on the water lie level. */
function rings(p: APose, k: number): void { if (k > 0.01) { p.turns.set('Ripple', where(p, 'Neck1').q.invert()); show(p, 'Ripple', k); } }
/** The free fish somewhere in the water about it, `at` in units from where its body is when it stands, `grown` how much of it is there. (`Reach` is a rod from its body: as long and pointed as that takes.) */
function prey(p: APose, at: Vector3, yaw: number, pitch: number, grown: number): void {
  if (grown < 0.01) return;
  const b = where(p, 'Body'), j = v3(p.skel.j('Reach')).applyQuaternion(b.q).add(b.p), v = at.clone().sub(j).applyQuaternion(b.q.clone().invert()), rod = v3(p.skel.j('Prey')).sub(v3(p.skel.j('Reach'))), k = v.length() / rod.length(), q = new Quaternion().setFromUnitVectors(rod.normalize(), v.clone().normalize());
  p.turns.set('Reach', q);
  p.scales.set('Reach', [k, k, k]);
  p.turns.set('Prey', b.q.clone().multiply(q).invert().multiply(new Quaternion().setFromAxisAngle(TOP, yaw * D)).multiply(new Quaternion().setFromAxisAngle(AHEAD, -pitch * D)));
  const s = Math.max(0.02, grown) / SMALL / k;
  p.scales.set('Prey', [s, s, s]);
}
/** Its breath, `v` of the way (0 to 1) up from its mouth. */
function bubbles(p: APose, v: number): void { if (v > 0 && v < 1) { p.turns.set('Bubbles', where(p, 'Head').q.invert()); show(p, 'Bubbles', Math.sin(Math.PI * Math.pow(v, 0.6))); } }
/** On the bottom: the belly and the flippers on it, and the neck let down (`k` of the way) until the chin lies there too. */
function laid(p: APose, k: number, left = 0): void {
  const { h, J, skull, H, f } = geo(p.skel), belly = Math.min(...h.st.map((s) => s.y - s.down)), chin = J(0, skull.low[1].y - skull.low[1].dn, 0.05)[1] - H(0, 0, 0)[1], long = H(0, 0, 0)[2] - p.skel.j(p.skel.roles.neck[0])[2] + 0.04;
  p.lie = 1;
  p.sink = 0.006;
  p.neck({ left: left * f.crane });
  for (let i = 0; i < 8; i++) { const miss = belly - chin * 0.96 - (where(p, 'Head').p.y - where(p, 'Body').p.y), deg = clamp((miss / long) * 50, -12, 12); p.neck({ up: deg * k }).head({ up: -deg * k }); }
}
const base = (n: string, more: AnimalClip['fn']): AnimalClip => ({ ...SWIMMER[n], fn: (p, t, u, a) => { SWIMMER[n].fn(p, t, u, a); more(p, t, u, a); } });
/** How often its flippers go round in a loop as long as this. */
const beats = (a: ClipContext, rate: number): number => rounds(a, rate / Math.sqrt(clamp(a.leg / 2, 0.6, 2)));

/** A voice: how long, how deep the breath, and what the mouth does. All of it under water, so it is seen as much as heard. */
interface Voice { long: number; at: [number, number][]; gape: number; shake: number; up: number; bubble: number }
const VOICES: Record<string, Voice> = {
  // a song in three long notes; one roar; clicks; two barks; a burp; peeps
  long: { long: 4.2, at: [[0.7, 0.8], [1.75, 0.6], [2.6, 1.1]], gape: 17, shake: 0.4, up: 26, bubble: 1 }, short: { long: 3, at: [[0.62, 1.7]], gape: 52, shake: 1.8, up: 13, bubble: 1 },
  dolphin: { long: 1.9, at: [[0.35, 0.12], [0.53, 0.12], [0.71, 0.12], [0.89, 0.12], [1.12, 0.36]], gape: 13, shake: 0.5, up: 10, bubble: 0.6 }, lizard: { long: 2.5, at: [[0.5, 1.4]], gape: 38, shake: 1.2, up: 9, bubble: 0.8 },
  croc: { long: 2.1, at: [[0.4, 0.28], [0.98, 0.42]], gape: 34, shake: 0.6, up: 12, bubble: 0.5 }, shell: { long: 2, at: [[0.75, 0.5]], gape: 26, shake: 0.2, up: 8, bubble: 1 }, young: { long: 1.7, at: [[0.28, 0.14], [0.6, 0.14], [0.86, 0.3]], gape: 27, shake: 0.3, up: 20, bubble: 0.5 },
};
function call(v: Voice): AnimalClip {
  return clip('Call', 'voice', v.long, false, (p, t, u, a) => {
    const first = v.at[0][0], end = Math.max(...v.at.map(([s, l]) => s + l)), k = hold(t, 0.05, first, end, v.long - 0.05), note = v.at.reduce((m, [s, l]) => Math.max(m, hold(t, s - Math.min(0.12, l * 0.6), s + Math.min(0.14, l * 0.5), s + l * 0.75, s + l + 0.12)), 0), draw = hold(t, 0, first * 0.7, first * 0.8, first + 0.1), still = Math.sin(Math.PI * u);
    float(p, u, 0.6 * still);
    // it draws back for breath, and lets go with the neck stretched
    ess(p, 16 * draw * still, 0);
    crane(p, { up: v.up * k - 6 * draw });
    p.head({ up: v.up * 0.3 * k + 0.35 * v.gape * note });
    p.up += 5 * k;
    p.jaw(v.gape * note);
    p.head({ left: v.shake * 1.6 * note * wave(t * 9), tilt: v.shake * 1.2 * note * wave(t * 9 + 0.25) });
    p.spine({ arch: -4 * note });
    p.z -= 0.012 * note;
    undulate(p, t * 0.6, { much: 0.4 * k, stride: a.gaits.swim.stride });
    row(p, u * 2, { much: 0.4 * still, level: 5 + 8 * k });
    bubbles(p, ((t - v.at[v.at.length - 1][0] - 0.05) / 0.95) * (v.bubble > 0.55 ? 1 : 1.25));
    p.blink(0.55 * note);
  }, { marks: { call: v.at[0][0] } });
}
/** Every form has its own; the breeds name theirs. */
const voice = (n: string): AnimalClip => call(VOICES[n]);

const own: Record<string, AnimalClip | null> = {
  Idle: base('Idle', (p, _t, u, a) => { drift(p, u); row(p, u * beats(a, 0.42), { much: 0.42, level: 6 }); }),
  LookAround: clip('Look about', 'stand', 8, true, (p, t, u, a) => {
    float(p, u);
    // what the neck can do the body leaves to it: it only leans the other way
    const l = keys(t, [[0, 0], [0.7, 0], [2, 62], [3.1, 56], [4.6, -52], [5.9, -62], [7.2, 0], [8, 0]]), v = keys(t, [[0, 0], [1.6, 12], [3.3, 2], [5.2, 20], [6.4, 6], [8, 0]]);
    crane(p, { left: l, up: v });
    ess(p, 9 * hold(t, 0.8, 1.8, 6, 7.4), 0);
    p.head({ left: l * 0.2, up: v * 0.25 - 3, tilt: 5 * hold(t, 2.3, 2.6, 3, 3.3) - 7 * hold(t, 5.1, 5.4, 5.9, 6.2) }).look(l * 0.25 * hold(t, 1, 1.4, 2.2, 3) + l * 0.25 * hold(t, 3.9, 4.3, 5.2, 6), v * 0.3);
    p.roll -= l * 0.09;
    p.tail({ sweep: l * 0.35 });
    undulate(p, u * 3, { much: 0.25, stride: a.gaits.swim.stride });
    row(p, u * beats(a, 0.45), { much: 0.4, level: 6, left: 1 - l * 0.007, right: 1 + l * 0.007 });
    breathe(p, u * 5, 0.7);
    p.blink(blinks(t, 1.2, 3.9, 6.6));
  }),
  Alert: base('Alert', (p, t, u, a) => { const k = 0.9 + 0.1 * wave(u); crane(p, { up: 22 * k, left: 16 * hold(t, 1.4, 1.6, 2.6, 2.95) }); ess(p, 20 * k); p.head({ up: -12 * k }); row(p, u * beats(a, 0.9), { much: 0.28, level: 13 }); }),

  Swim: base('Swim', (p, _t, u) => {
    row(p, u);
    const r = geo(p.skel).f.row;
    // the body goes up as the flippers go down, and nods between the two pairs; the head stays where it looks
    p.y += 0.017 * r * Math.sin(TAU * u - 0.5);
    p.up += 2.4 * r * wave(u + 0.02);
    p.neck({ up: -2.4 * r * wave(u - 0.06) });
    drift(p, u, 0.35);
  }),
  SwimFast: base('SwimFast', (p, _t, u) => {
    row(p, u, { much: 1.25, lag: 0.36, far: 12 });
    const r = geo(p.skel).f.row;
    p.y += 0.02 * r * Math.sin(TAU * u - 0.5);
    p.up += 3.4 * r * wave(u + 0.02);
    // the neck straight out, or the water would bend it
    crane(p, { up: -14 });
    p.head({ up: 9 });
    p.neck({ up: -3.2 * r * wave(u - 0.06) });
  }),
  Glide: base('Glide', (p, _t, u) => { drift(p, u, 1.1); row(p, u, { much: 0.16, level: 9, lag: 0.3 }); p.up += 1.5; }),
  SwimBack: base('SwimBack', (p, _t, u) => { row(p, -u, { much: 0.85, level: 10, back: true }); crane(p, { up: 14 }); ess(p, 16); p.head({ up: -8 }); p.y += 0.01 * Math.sin(TAU * u); }),
  TurnLeft: base('TurnLeft', (p, _t, u) => { crane(p, { left: 44, up: 4 }); p.head({ left: 8 }); row(p, u, { left: 0.35, right: 1.1, level: 4 }); }),
  TurnRight: base('TurnRight', (p, _t, u) => { crane(p, { left: -44, up: 4 }); p.head({ left: -8 }); row(p, u, { left: 1.1, right: 0.35, level: 4 }); }),
  Circle: base('Circle', (p, _t, u) => { crane(p, { left: 34 }); row(p, u, { left: 0.45, right: 1.05 }); }),
  Dive: base('Dive', (p, _t, u) => { row(p, u, { much: 1.05 }); crane(p, { up: -16 }); p.head({ up: 6 }); drift(p, u, 0.3); }),
  Rise: base('Rise', (p, _t, u) => { row(p, u, { much: 1.1 }); crane(p, { up: 13 }); p.head({ up: 4 }); drift(p, u, 0.3); }),
  Dart: base('Dart', (p, t) => {
    // one stroke with all four at once, and the neck straightens after it
    const w = hold(t, 0, 0.15, 0.18, 0.34), s = hold(t, 0.17, 0.4, 0.55, 1.2), g = Math.max(0.55, geo(p.skel).f.row);
    moveFins(p, 'arm', { flap: g * (44 * w - 34 * s), twist: g * (14 * w - 22 * s), sweep: 26 * s * g, curl: g * (-10 * w + 20 * hold(t, 0.17, 0.26, 0.32, 0.5)) });
    ess(p, 26 * w, 0);
    crane(p, { up: 10 * w - 12 * s });
  }),
  Leap: base('Leap', (p, t) => { crane(p, { up: 16 * hold(t, 0.8, 1.1, 1.3, 1.8) - 22 * hold(t, 1.5, 1.9, 2.1, 2.6) }); row(p, t * 1.6, { much: hold(t, 0.2, 0.4, 0.7, 0.95) + 0.6 * hold(t, 2.2, 2.35, 2.5, 2.8), level: 5 }); }),

  Eat: clip('Eat a fish', 'eat', 4.6, true, (p, t, u, a) => {
    float(p, u);
    // taken from below, turned round with two tosses until it goes down head first, and swallowed with the neck up
    const take = hold(t, 0.2, 0.55, 0.62, 1), toss = hold(t, 1.25, 1.45, 1.52, 1.75) + hold(t, 1.95, 2.15, 2.22, 2.45), gulp = hold(t, 2.55, 2.95, 3.5, 4.1), has = t > 0.56 && t < 3.05;
    crane(p, { up: -38 * take + 9 * toss + 34 * gulp, left: 16 * take });
    ess(p, 14 * hold(t, 0.9, 1.2, 2.3, 2.7) - 10 * gulp);
    p.head({ up: -12 * take + 17 * toss + 20 * gulp, tilt: 13 * toss, left: 8 * take });
    p.up -= 8 * take - 3 * gulp;
    p.jaw((has ? 11 : 0) + 24 * hold(t, 0.32, 0.5, 0.53, 0.62) + 13 * toss + 13 * hold(t, 2.5, 2.75, 2.95, 3.12) + 5 * hold(t, 3.1, 3.3, 3.5, 3.7) * (0.5 + 0.5 * wave(t * 3)));
    if (has) { const in_ = ramp(t, 2.55, 3.05); show(p, 'Catch', ramp(t, 0.56, 0.6) * (1 - 0.45 * in_) * (1 - ramp(t, 2.98, 3.05))); p.turn('Catch', 26 * toss * wave(t * 2), -90 * ramp(t, 1.35, 2.3) + 9 * wave(t * 5) * (1 - in_), 0); }
    // (it is seen to go down)
    const down = (t - 3.05) / 1.05, n = p.skel.roles.neck;
    if (n.length > 3 && down > 0 && down < 1) n.forEach((b, i) => { const v = Math.exp(-(((n.length - 1 - i) / n.length - down) ** 2) * 60), was = i ? Math.exp(-(((n.length - i) / n.length - down) ** 2) * 60) : 0, r = (1 + 0.3 * v) / (1 + 0.3 * was); p.scales.set(b, [r, r, 1]); });
    undulate(p, u * 3, { much: 0.4, stride: a.gaits.swim.stride });
    row(p, u * beats(a, 0.6), { much: 0.45, level: 6 });
    p.blink(Math.max(blinks(t, 1.1), 0.8 * hold(t, 2.8, 3, 3.3, 3.6)));
  }, { marks: { bite: 0.56, swallow: 3.05 } }),
  Attack: base('Attack', (p, t) => { const w = hold(t, 0, 0.26, 0.29, 0.42), s = hold(t, 0.29, 0.45, 0.6, 1.1), g = Math.max(0.5, geo(p.skel).f.row); ess(p, 46 * w, 22 * w); crane(p, { up: 16 * w - 10 * s }); moveFins(p, 'arm', { flap: g * (34 * w - 34 * s), twist: -16 * s * g, curl: 14 * s * g }); }),
  Threaten: base('Threaten', (p, t, u) => { crane(p, { up: 32 + 3 * wave(u), left: 10 * wave(u + 0.1) }); ess(p, 38 + 4 * wave(u * 2)); p.head({ up: -26 }).jaw(9); row(p, u * 3, { much: 0.3, level: 20 }); p.roll += 4 * wave(u); void t; }),
  Hurt: base('Hurt', (p, t) => { const k = keys(t, [[0, 0], [0.1, 1], [0.3, 0.5], [0.62, -0.1], [0.9, 0]]); ess(p, 24 * k, 40 * k); crane(p, { left: -22 * k }); moveFins(p, 'arm', { flap: 22 * k, curl: 12 * k }); }),
  Die: base('Die', (p, t) => { limp(p, ramp(t, 0.9, 2.4)); row(p, t * 1.5, { much: 0.8 * hold(t, 0.1, 0.3, 0.6, 1.3), level: 0 }); }),
  Dead: base('Dead', (p, _t, u) => { limp(p, 1 + 0.06 * wave(u)); }),
  Sleep: base('Sleep', (p, _t, u) => { crane(p, { up: -20 + 1.5 * wave(u), left: 26 }); ess(p, -14, 20); p.head({ up: -8, left: 6, tilt: 9 }); p.tail({ curl: -14 }); row(p, u, { much: 0.1, level: -10 }); }),
  Call: voice('long'),
  Happy: base('Happy', (p, _t, u) => { ess(p, 16 * wave(u * 2), 30 * wave(u * 2 + 0.25)); crane(p, { up: 12 }); row(p, u * 4, { much: 0.7, level: 12, lag: 0.5 }); }),
  Scared: base('Scared', (p, t, u) => { ess(p, 46 + 1.5 * wave(t * 5)); crane(p, { up: 10, left: 10 * wave(u) }); p.head({ up: -10 }); row(p, u * 4, { much: 0.22, level: -8 }); }),
  Beached: base('Beached', (p, t, u) => {
    // (too heavy to flop: it rows on the sand, and the sand does not move)
    p.roll = 3 * wave(u);
    p.y = 0;
    const push = Math.max(0, wave(u * 2));
    moveFins(p, 'arm', { flap: 7 + 7 * push, sweep: -14 + 38 * push, twist: 8 * push });
    laid(p, 0.62 + 0.2 * wave(u * 2 + 0.3), 12 * wave(u));
    p.head({ up: 7 * push });
    void t;
  }),

  // ---- its own
  NeckSweep: clip('Sweep its neck through a shoal', 'tricks', 5, true, (p, _t, u, a) => {
    // the body all but stands: the neck swings over from side to side, the head late, and the mouth sifts
    const s = wave(u), late = wave(u - 0.07), v = Math.cos(TAU * u);
    float(p, u, 0.6);
    crane(p, { left: 84 * s, up: -9 + 13 * Math.cos(TAU * u * 2) });
    ess(p, 6, -34 * v);
    p.head({ left: 26 * late - 12 * v, tilt: 15 * v, up: 2 });
    p.roll += -13 * v * 0.7 - 5 * s;
    p.left -= 9 * s * geo(p.skel).f.crane;
    p.tail({ sweep: 24 * late });
    p.jaw(15 + 10 * wave(u * 8));
    undulate(p, u * 2, { much: 0.4, stride: a.gaits.swim.stride });
    row(p, u * 2, { much: 0.5, level: 7, left: 1 - 0.5 * s, right: 1 + 0.5 * s });
    p.look(18 * v, -4).blink(blinks(u * 5, 1.25, 3.75));
  }, { speed: 0.12 }),
  Snap: clip('Snap to the side', 'fight', 1.5, false, (p, t, _u, a) => {
    // the neck cocked in an S away from it, then all of it let go at once; the teeth shut before it has stopped
    const w = hold(t, 0, 0.36, 0.4, 0.52), s = hold(t, 0.4, 0.53, 0.62, 1.4), over = ring(t - 0.56, 3.2, 0.7) * ramp(t, 0.53, 0.6) * (1 - ramp(t, 1.1, 1.45)), g = Math.max(0.5, geo(p.skel).f.row);
    crane(p, { left: -30 * w + 66 * s + 7 * over, up: 10 * w - 5 * s });
    ess(p, 20 * w, -52 * w + 8 * s);
    p.head({ left: -6 * w + 20 * s + 5 * over, tilt: -16 * s, up: 6 * w });
    p.jaw(8 * w + 50 * hold(t, 0.36, 0.48, 0.5, 0.56));
    p.roll += 7 * w - 13 * s;
    p.left += -6 * w + 10 * s;
    p.x += 0.05 * s;
    p.tail({ sweep: 30 * w - 34 * s });
    row(p, t * 1.2, { much: 0.4 * (1 - hold(t, 0.05, 0.2, 1.1, 1.4)), level: 5 });
    moveFins(p, 'arm', { flap: g * 18 * w, sweep: -8 * w }, 'L');
    moveFins(p, 'arm', { flap: g * (30 * w - 32 * s), twist: -20 * s * g }, 'R');
    undulate(p, t * 2, { much: 0.7 * hold(t, 0.38, 0.5, 0.7, 1.3), stride: a.gaits.swimfast.stride });
    p.look(30 * hold(t, 0.05, 0.2, 0.5, 0.7)).blink(0.6 * hold(t, 0.5, 0.56, 0.62, 0.8));
  }, { marks: { bite: 0.55 } }),
  SurfaceLook: clip('Put its head out and look', 'tricks', 7, true, (p, t, u, a) => {
    // the body hangs under the surface with its tail down and treads water; the neck stands out of it, and the head goes round like a periscope
    const c = geo(p.skel).f.crane, l = keys(t, [[0, 0], [0.5, 0], [1.6, 46], [2.7, 42], [4.3, -46], [5.5, -46], [6.6, 0], [7, 0]]), nod = 2.5 * wave(u * 2 + 0.1);
    float(p, u, 0.8);
    const lean = lerp(58, 34, c);
    p.up += lean + 2 * wave(u * 2);
    crane(p, { up: 42 + nod });
    ess(p, -14);
    p.left += l * (1 - c) * 0.3;
    // the head level, whatever the neck does
    const h = where(p, 'Head').q, f = V(0, 0, 1).applyQuaternion(h);
    p.head({ up: -Math.asin(clamp(f.y, -1, 1)) / D * (c > 0.9 ? 1 : 0.85) + 5 });
    const top = p.skel.roles.neck.slice(-2);
    for (const b of top) p.turn(b, 0, 0, (l * c * 0.5) / top.length);
    p.head({ left: l * lerp(0.5, 0.8, c) }).look(l * 0.3);
    p.tail({ curl: 16, sweep: 10 * wave(u) });
    undulate(p, u * 4, { much: 0.4, stride: a.gaits.swim.stride });
    row(p, u * beats(a, 0.8), { much: 0.55, level: 2, lag: 0.5 });
    p.jaw(3 * hold(t, 3, 3.2, 3.6, 4));
    rings(p, 0.86 + 0.14 * wave(u * 3));
    p.blink(blinks(t, 0.4, 2.2, 3.4, 4.9));
  }),
  DiveDeep: clip('Go down in a spiral', 'move', 'swim', true, (p, t, u, a) => {
    // straight down, once round itself in five strokes (`t` is 0 to 1 over all of them)
    p.up -= 66;
    p.roll += 360 * t;
    undulate(p, u, { stride: a.gaits.swim.stride, much: 0.9 });
    fold(p, 0.4);
    row(p, u, { much: 1.15 });
    crane(p, { up: -10 + 4 * wave(u), left: 14 });
    p.spine({ left: 10 }).tail({ sweep: -16 });
    p.head({ up: 5 });
    breathe(p, u, 0.4);
  }, { strides: 5, speed: 1 }),
  Roll: clip('Roll over', 'tricks', 3, false, (p, t, _u, a) => {
    // the head goes first and the tail comes last; flippers in to spin, out to stop
    const go = keys(t, [[0, 0], [0.45, -0.035], [1, 0.22], [1.8, 0.86], [2.25, 1.02], [2.7, 1]]), v = hold(t, 0.55, 0.95, 1.75, 2.2), wind = hold(t, 0.1, 0.45, 0.5, 0.8);
    p.roll += 360 * go;
    p.y += 0.05 * Math.sin(Math.PI * clamp((t - 0.5) / 1.9, 0, 1));
    p.neck({ tilt: -26 * v + 12 * wind }).head({ tilt: -14 * v + 8 * wind });
    p.tail({ sweep: 12 * v });
    crane(p, { up: 10 * v, left: 14 * v });
    fold(p, 1.4 * v - 0.8 * wind);
    moveFins(p, 'arm', { flap: 34 * wind + 14 * hold(t, 1.9, 2.2, 2.4, 2.95) }, 'L');
    moveFins(p, 'arm', { flap: -26 * wind + 14 * hold(t, 1.9, 2.2, 2.4, 2.95) }, 'R');
    row(p, t, { much: 0.4 * (1 - hold(t, 0, 0.3, 2.4, 2.9)), level: 5 });
    undulate(p, t * 1.4, { much: 0.7 * v, stride: a.gaits.swim.stride });
    p.jaw(9 * v).blink(0.5 * v);
  }, { speed: 0.35 }),
  Hunt: clip('Stalk a fish and take it', 'fight', 6, false, (p, t, u, a) => {
    // the fish sees a small head far off, and not that there is a body to it. The neck comes on slowly, is drawn back when it is near, and goes out
    const near = keys(t, [[0, 0], [0.8, 0], [2.4, 1], [3, 1]]) * (1 - ramp(t, 3, 3.3)), cock = hold(t, 2.5, 3.2, 3.3, 3.42), hit = 3.44, s = hold(t, 3.3, hit, 3.6, 4.3), shake = hold(t, 3.65, 3.8, 4.25, 4.5), gulp = hold(t, 4.45, 4.8, 5.1, 5.8), g = Math.max(0.5, geo(p.skel).f.row);
    float(p, u, Math.sin(Math.PI * u) * (1 - hold(t, 2.4, 3, 3.6, 4)));
    const q = geo(p.skel), mouth = v3(q.J(0, wide(q.skull.low, 0.1).y + 0.03, q.skull.low[q.skull.low.length - 1].z * 0.8));
    p.z += -0.1 * hold(t, 0, 0.9, 1.2, 2.6) - 0.09 * cock + 0.13 * hold(t, 3.3, hit, 3.9, 5.6);
    crane(p, { up: -9 * near + 20 * cock + 30 * gulp, left: 7 * near * wave(t * 0.35) });
    ess(p, 8 * near + 50 * cock - 8 * gulp, 12 * near * wave(t * 0.4 + 0.2) + 16 * cock);
    p.head({ up: 4 * near - 8 * cock + 16 * gulp, left: 17 * shake * wave(t * 3.2), tilt: 13 * shake * wave(t * 3.2 + 0.2) });
    p.neck({ left: 7 * shake * wave(t * 3.2 - 0.1) });
    p.up -= 3 * near - 2 * gulp;
    p.jaw(5 * cock + 48 * hold(t, 3.28, 3.4, 3.42, 3.48) + (t > hit && t < 5 ? 10 : 0) + 14 * hold(t, 4.4, 4.7, 4.9, 5.05));
    undulate(p, t * 1.6, { much: 0.35 + 0.8 * hold(t, 3.3, 3.5, 3.8, 4.3), stride: a.gaits.swim.stride });
    row(p, t * 0.7, { much: 0.3 * hold(t, 0, 0.4, 2.3, 2.9) + 0.4 * hold(t, 4.3, 4.7, 5.3, 6), level: 6 });
    moveFins(p, 'arm', { flap: g * (30 * cock - 34 * s), twist: -18 * s * g, curl: 14 * s * g });
    // the fish: it hangs there, knows too late, and is where the mouth shuts
    if (t < hit + 0.01) { const e = keys(t, [[0, 0], [2.9, 0], [3.3, 1], [3.45, 1]]); prey(p, mouth.clone().add(V(0.05 * wave(t * 0.4) * (1 - e), 0.012 * wave(t * 0.6) * (1 - e), lerp(0.2 + 0.02 * wave(t * 0.35), 0.13, e))), 26 * wave(t * 0.4 + 0.25) * (1 - e) + 9 * wave(t * 5) * hold(t, 2.6, 3, 3.2, 3.4), 6 * wave(t * 0.6 + 0.25), ramp(t, 0.1, 0.5)); }
    else if (t < 5.02) { show(p, 'Catch', 1 - ramp(t, 4.9, 5.02)); p.turn('Catch', 0, -80 * ramp(t, 4.35, 4.8) + 14 * shake * wave(t * 6)); }
    p.look(0, -4).blink(Math.max(blinks(t, 0.7, 5.5), 0.35 * near, 0.7 * gulp));
  }, { marks: { bite: 3.44, swallow: 5 } }),
  Rest: clip('Rest on the bottom', 'rest', 8, true, (p, t, u) => {
    // (the ground is y = 0 here, as for `Beached`) belly down, flippers spread, the neck laid out in a bow and the chin on the sand; now and then it looks up
    const b = wave(u * 2), up = hold(t, 3.4, 4.2, 5, 6);
    p.breathe(u * 2, 1.2);
    moveFin(p, 'FlipperF', { flap: 17 + 1.2 * b, sweep: -12, curl: -2 });
    moveFin(p, 'FlipperH', { flap: 16 + 1.2 * b, sweep: 6, curl: -2 });
    ess(p, 0, 26);
    laid(p, 1, 20);
    p.neck({ up: 13 * up }).head({ up: -3 * up, left: -12 * up }).tail({ sweep: -26 + 4 * wave(u - 0.1) });
    bubbles(p, (t - 6.1) / 1.4);
    p.look(-16 * up).blink(Math.max(1 - ramp(t, 3.2, 3.6) * (1 - ramp(t, 5.6, 6.2)), blinks(t, 4.6)));
  }),
};
/** Nothing holds the neck any more: it hangs from a body that lies on its back. */
function limp(p: APose, k: number): void { crane(p, { up: 34 * k, left: 16 * k }); ess(p, 10 * k, 12 * k); p.head({ up: 14 * k }); moveFins(p, 'arm', { flap: 8 * k, curl: -8 * k }); }
// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------------
const put = (m: Matrix4, x: number, y: number, z: number, rx = 0, rz = 0): Matrix4 => { const o = m.clone().multiply(new Matrix4().makeTranslation(x, y, z)); if (rx) o.multiply(new Matrix4().makeRotationX(rx * D)); if (rz) o.multiply(new Matrix4().makeRotationZ(rz * D)); return o; };
/** The middle line of the neck, from the chest to the head: a place of it, the way it goes there, and whether it is one to wind things round. */
function neckOf(k: Kit): { c: (f: number) => Vector3; way: (f: number) => Vector3; many: boolean } {
  const { neck, front } = k.skel.roles, many = neck.length > 3, c = curve([...(many ? [] : front.slice(-1)), ...neck, 'Head'].map((b) => v3(k.j(b))));
  return { c, way: (f) => c(Math.min(1, f + 0.03)).sub(c(Math.max(0, f - 0.03))).normalize(), many };
}
/** A line wound round the neck from `f0` to `f1` of it, `off` from the skin, with the way out at every point. */
function coil(k: Kit, f0: number, f1: number, turns: number, off: number, n: number, from = 0): { p: Vector3; n: Vector3 }[] {
  const { c, way } = neckOf(k);
  return Array.from({ length: n + 1 }, (_, i) => { const v = i / n, f = lerp(f0, f1, v), a = (turns * v + from) * TAU, m = c(f), d = way(f), u = V(0, 1, 0).addScaledVector(d, -d.y).normalize(), x = new Vector3().crossVectors(u, d), o = u.multiplyScalar(Math.cos(a)).addScaledVector(x, Math.sin(a)); return { p: (k.flesh.hit(m, o, 1, true) ?? m.clone().addScaledVector(o, 0.03)).addScaledVector(o, off), n: o }; });
}
/** An anchor in a frame (its ring up, `s` high): stock, shank, arms and flukes, of wire `r` thick. */
function anchorOf(k: Kit, ch: string, m: Matrix4, s: number, r: number, skin: Skin): void {
  const w = (pts: V3[], o: Parameters<typeof wire>[6] = {}, f = 1) => wire(k, ch, m, pts.map(([x, y, z]): V3 => [x * s, y * s, z * s]), r * f, skin, { cols: 7, ...o });
  w([[0, 0.36, 0], [0, 0, 0], [0, -0.42, 0]]);
  w([[-0.24, 0.24, 0], [0, 0.24, 0], [0.24, 0.24, 0]], {}, 0.85);
  w([[-0.36, -0.12, 0], [-0.27, -0.34, 0], [0, -0.45, 0], [0.27, -0.34, 0], [0.36, -0.12, 0]], { n: 18 });
  for (const g of [1, -1]) w([[0.36 * g, -0.12, 0], [0.24 * g, -0.16, 0]], {}, 0.9), w([[0.36 * g, -0.12, 0], [0.42 * g, -0.24, 0]], {}, 0.9);
  w([[0, 0.36, 0], [0.08, 0.44, 0], [0, 0.52, 0], [-0.08, 0.44, 0]], { closed: true, n: 14 }, 0.75);
}
const WEAR: WearDef[] = [
  {
    id: 'plesiosaur-periscope', label: 'Periscope', slot: 'head', about: 'For looking out of the water without anybody knowing. The neck does the same, but people do notice the neck.',
    channels: { brass: { kind: 'metal', color: '#d6a03a' }, dark: { kind: 'metal', color: '#7a5524' }, grip: { kind: 'rubber', color: '#35302e' }, strap: { kind: 'leather', color: '#6b3f28' }, metal: { kind: 'metal', color: '#c3c8cc' }, glass: { kind: 'glass', color: '#9fe0ee', opacity: 0.75 }, glow: { kind: 'eye', color: '#17384a' } },
    build(k) {
      const a = k.crown(), r = clamp(a.r, 0.024, 0.075), sk = k.on(a.bone), m = a.m.clone(), y0 = a.dome * 0.7, q = geo(k.skel), e = v3(k.j('LeftEye')), back = e.z - q.skull.eyeR * q.hs * 1.55;
      // the band it is held by, behind the eyes and under the jaw, with its buckle on the left (measured from outside: the mouth is open in between)
      const b = k.strap('strap', [0, e.y - 0.02 * q.hs, back], [0, 0.06, 1], { wide: r * 0.5, thick: r * 0.1, skin: k.skinAt, lie: true, shut: 0.17 * q.hs }), s = b[Math.round(b.length * 0.2)];
      buckle(k, 'metal', s.p, s.n, V(0, 1, 0).addScaledVector(s.n, -s.n.y), r * 0.28, k.skinAt(s.p));
      round(k, 'strap', put(m, 0, y0 - r * 0.18, 0), [[r * 0.78, 0], [r * 0.82, r * 0.12], [r * 0.7, r * 0.24], [r * 0.2, r * 0.27]], sk, { cols: 22 });
      // the tube in three draws, each with its collar
      const h = r * 4.4;
      round(k, 'brass', put(m, 0, y0, 0), [[r * 0.62, 0], [r * 0.62, r * 0.16], [r * 0.46, r * 0.26], [r * 0.42, h * 0.38], [r * 0.5, h * 0.385], [r * 0.5, h * 0.43], [r * 0.34, h * 0.44], [r * 0.34, h * 0.7], [r * 0.42, h * 0.705], [r * 0.42, h * 0.745], [r * 0.27, h * 0.75], [r * 0.27, h]], sk, { cols: 20 });
      for (const [y, w] of [[0.3, 0.44], [0.62, 0.36]] as const) round(k, 'dark', put(m, 0, y0 + h * y, 0), [[r * w, 0], [r * (w + 0.03), r * 0.03], [r * w, r * 0.06]], sk, { cols: 18 });
      // the head of it: an elbow, a hood over the glass, a hinge on top
      const top = put(m, 0, y0 + h, 0), n = put(top, 0, r * 0.3, 0, 90);
      k.bead('brass', V(0, r * 0.26, 0).applyMatrix4(top), r * 0.46, sk, { rows: 9, cols: 16 });
      round(k, 'brass', n, [[r * 0.4, -r * 0.1], [r * 0.42, r * 0.5], [r * 0.56, r * 0.56], [r * 0.62, r * 1.02], [r * 0.55, r * 1.04], [r * 0.46, r * 0.72], [0, r * 0.7]], sk, { cols: 22, warp: (p) => { if (p.y > r * 0.9 && p.z < 0) p.y += r * 0.22; } });
      round(k, 'glow', n, [[r * 0.45, r * 0.72], [r * 0.3, r * 0.76], [0, r * 0.78]], sk, { cols: 18 });
      round(k, 'glass', n, [[r * 0.5, r * 0.78], [r * 0.4, r * 0.9], [r * 0.2, r * 0.97], [0, r * 0.99]], sk, { cols: 18 });
      round(k, 'dark', put(top, 0, r * 0.62, 0), [[r * 0.2, 0], [r * 0.2, r * 0.12], [r * 0.1, r * 0.17], [0, r * 0.18]], sk, { cols: 12 });
      // two grips to turn it by, a wheel for the focus
      for (const g of [1, -1]) { wire(k, 'dark', m, [[g * r * 0.3, y0 + h * 0.2, 0], [g * r * 0.78, y0 + h * 0.2, 0], [g * r * 0.98, y0 + h * 0.17, 0]], r * 0.085, sk, { cols: 7 }); wire(k, 'grip', m, [[g * r * 0.95, y0 + h * 0.185, 0], [g * r * 1.12, y0 + h * 0.1, 0], [g * r * 1.16, y0 + h * 0.01, 0]], (f) => r * (0.13 + 0.03 * Math.sin(f * 22)), sk, { cols: 9, n: 22 }); }
      const w = put(m, 0, y0 + h * 0.53, r * 0.33, 90);
      round(k, 'dark', w, [[r * 0.08, 0], [r * 0.08, r * 0.14], [r * 0.24, r * 0.16], [r * 0.25, r * 0.27], [r * 0.1, r * 0.3], [0, r * 0.3]], sk, { cols: 14 });
    },
  },
  {
    id: 'plesiosaur-captain', label: 'Captain\'s hat', slot: 'head', about: 'White top, gold braid, a badge. It has gone down with eleven ships and come up again every time.',
    channels: { white: { kind: 'cloth', color: '#f7f4ea' }, band: { kind: 'cloth', color: '#1f2b4d' }, peak: { kind: 'leather', color: '#17181d' }, gold: { kind: 'metal', color: '#e6b23e' }, piping: { kind: 'cloth', color: '#c9c6bb' } },
    build(k) {
      const a = k.crown(), r = clamp(a.r * 1.06, 0.022, 0.11), sk = k.on(a.bone), m = put(a.m, 0, -r * 0.06, 0), top = (x: number, z: number) => 0.1 * z / r - 0.03 * (x * x) / (r * r) * r;
      k.cap(a.at, r, a.up);
      round(k, 'band', m, [[r * 0.98, -r * 0.05], [r * 1.05, 0], [r * 1.06, r * 0.42], [r * 1.0, r * 0.45]], sk, { cols: 30 });
      // the top: out over the band, a seam round its edge, higher in front than behind
      const lift = (p: Vector3) => { p.y += (p.y > r * 0.44 ? 1 : 0) * r * (0.16 * (p.z / r) + 0.1 * Math.max(0, p.z / r)) + top(p.x, 0) * (p.y > r * 0.6 ? 1 : 0); };
      round(k, 'white', m, [[r * 1.03, r * 0.42], [r * 1.18, r * 0.58], [r * 1.42, r * 0.8], [r * 1.47, r * 0.88], [r * 1.42, r * 0.95], [r * 1.0, r * 1.04], [r * 0.5, r * 1.06], [0, r * 1.05]], sk, { cols: 34, warp: lift });
      wire(k, 'piping', m, Array.from({ length: 24 }, (_, i): V3 => { const q = (i / 24) * TAU, p = V(Math.cos(q) * r * 1.475, r * 0.88, Math.sin(q) * r * 1.475); lift(p); return [p.x, p.y, p.z]; }), r * 0.035, sk, { closed: true, n: 48, cols: 6 });
      // the peak, down over the brow and thick at its edge
      const N = 22, A = new Float32Array(4 * (N + 1) * 3), at = (f: number, v: number, y = 0): V3 => { const q = lerp(-54, 54, f) * D, c = Math.cos((f - 0.5) * Math.PI), o = 1.03 + v * 0.62 * Math.pow(c, 0.55); return [Math.sin(q) * r * lerp(1.03, 1.08, v), r * (0.1 - v * 0.26 * c) + y, Math.cos(q) * r * o]; },
        // (it lies on a brow that is in its way)
        clear = (q: V3): Vector3 => { const p = V(...q).applyMatrix4(m); for (let i = 0; i < 9 && k.flesh.at(p.x, p.y, p.z) < r * 0.05; i++) p.addScaledVector(a.up, r * 0.03); return p; };
      for (const g of [1, -1]) { const H = new Float32Array(A.length); for (let i = 0; i < 4; i++) for (let j = 0; j <= N; j++) { const p = clear(at(j / N, i / 3, g * r * 0.025)); A.set([p.x, p.y, p.z], (i * (N + 1) + j) * 3); H.set([0, g, 0], (i * (N + 1) + j) * 3); } addGrid(k.sink('peak'), 4, N + 1, A.slice(), () => sk, { hint: H }); }
      wire(k, 'peak', null, Array.from({ length: 13 }, (_, i): V3 => { const p = clear(at(i / 12, 1)); return [p.x, p.y, p.z]; }), r * 0.05, sk, { n: 30, cols: 7 });
      // braid along it from button to button, and the badge
      for (const o of [0, 0.075]) wire(k, 'gold', m, Array.from({ length: 11 }, (_, i): V3 => { const q = lerp(-70, 70, i / 10) * D; return [Math.sin(q) * r * 1.09, r * (0.07 + o), Math.cos(q) * r * 1.09]; }), (f) => r * (0.036 + 0.01 * Math.sin(f * 70)), sk, { n: 44, cols: 6 });
      for (const g of [1, -1]) k.bead('gold', V(Math.sin(72 * D) * r * 1.09 * g, r * 0.11, Math.cos(72 * D) * r * 1.09).applyMatrix4(m), r * 0.1, sk, { rows: 6, cols: 10 });
      const badge = put(m, 0, r * 0.84, r * 1.225, 42);
      anchorOf(k, 'gold', badge, r * 0.46, r * 0.036, sk);
      wire(k, 'gold', badge, Array.from({ length: 12 }, (_, i): V3 => { const q = (i / 12) * TAU; return [Math.cos(q) * r * 0.29, Math.sin(q) * r * 0.31, -r * 0.01]; }), r * 0.026, sk, { closed: true, n: 28, cols: 6 });
    },
  },
  {
    id: 'plesiosaur-buoys', label: 'String of buoys', slot: 'neck', about: 'It swam through somebody\'s net, and kept the best of it. The little bell rings when it nods.',
    channels: { rope: { kind: 'straw', color: '#d9c08a' }, buoy: { kind: 'plastic', color: '#e8582c' }, white: { kind: 'plastic', color: '#f6f2e6' }, metal: { kind: 'metal', color: '#c9a13b' }, dark: { kind: 'rubber', color: '#2b2a2c' } },
    build(k) {
      const { many } = neckOf(k), a = k.collar(), r = clamp(a.r, 0.026, 0.085), R = r * (many ? 0.5 : 0.34), turns = many ? 2.6 : 1.12, line = many ? coil(k, 0.14, 0.8, turns, r * 0.12, 96, 0.25) : coil(k, 0.42, 0.62, turns, r * 0.1, 54, 0.44), sk = k.neckAt;
      rope(k, 'rope', line, r * 0.13, sk);
      const n = many ? 11 : 8;
      for (let i = 0; i < n; i++) {
        const j = Math.round(((i + 0.5) / n) * (line.length - 1)), q = line[j], t = line[Math.min(line.length - 1, j + 1)].p.clone().sub(line[Math.max(0, j - 1)].p).normalize(), c = q.p.clone().addScaledVector(q.n, R * 0.55), m = stand(c, t, q.n, R * (0.9 + 0.2 * ((i * 5) % 3) / 2)), s = sk(q.p), ch = i % 2 ? 'white' : 'buoy';
        // a float: a barrel with a band round it, the rope through its middle
        round(k, ch, m, [[0, -1.04], [0.24, -1.05], [0.3, -0.96], [0.72, -0.72], [0.98, -0.26], [0.98, 0.26], [0.72, 0.72], [0.3, 0.96], [0.24, 1.05], [0, 1.04]], s, { cols: 18 });
        round(k, i % 2 ? 'buoy' : 'white', m, [[0.97, -0.24], [1.03, -0.2], [1.03, 0.2], [0.97, 0.24]], s, { cols: 18 });
        for (const g of [1, -1]) round(k, 'dark', m, [[0.16, g * 1.0 - 0.05], [0.24, g * 1.0], [0.16, g * 1.0 + 0.1]], s, { cols: 10 });
      }
      // knots at its two ends, and the bell
      for (const e of [line[0], line[line.length - 1]]) k.bead('rope', e.p, r * 0.24, sk(e.p), { rows: 6, cols: 9 });
      const { c, way } = neckOf(k), f = many ? 0.2 : 0.52, d = way(f), dn = V(0, -1, 0).addScaledVector(d, d.y).normalize(), low = (k.flesh.hit(c(f), dn, 1, true) ?? c(f)).addScaledVector(dn, r * 0.1), s = sk(low), b = stand(low.clone().addScaledVector(dn, r * 0.95), dn.clone().negate(), d, r * 0.62);
      wire(k, 'rope', null, [[low.x, low.y, low.z], [low.x + dn.x * r * 0.2, low.y + dn.y * r * 0.2, low.z + dn.z * r * 0.2], [low.x + dn.x * r * 0.42, low.y + dn.y * r * 0.42, low.z + dn.z * r * 0.42]], r * 0.07, s);
      round(k, 'metal', b, [[0.6, -0.72], [0.98, -0.78], [1.0, -0.64], [0.8, -0.4], [0.62, 0.2], [0.5, 0.56], [0.2, 0.76], [0, 0.78]], s, { cols: 20 });
      wire(k, 'metal', b, [[-0.18, 0.7, 0], [-0.16, 0.98, 0], [0.16, 0.98, 0], [0.18, 0.7, 0]], 0.07 * r * 0.62, s, { cols: 6 });
      k.bead('dark', V(0, -0.78, 0).applyMatrix4(b), r * 0.16, s, { rows: 6, cols: 9 });
    },
  },
  {
    id: 'plesiosaur-tartan', label: 'Tartan scarf', slot: 'neck', about: 'Four yards of it, and it only goes round three times. The clan it belongs to says it does not exist.',
    channels: { wool: { kind: 'check', color: '#b3262e' }, fringe: { kind: 'knit', color: '#e8c04a' }, line: { kind: 'cloth', color: '#1f5a3c' }, pin: { kind: 'metal', color: '#cfd4d6' }, stone: { kind: 'glow', color: '#8f6bd6' } },
    build(k) {
      const { c, way, many } = neckOf(k), a = k.collar(), r = clamp(a.r, 0.028, 0.1), wide = r * (many ? 1.35 : 0.72), t = r * (many ? 0.22 : 0.15), z1 = many ? 1 : 0.6, at: [number, number, number][] = many ? [[0.3, 0.26, 0.1], [0.4, -0.2, -0.14], [0.5, 0.16, 0.16]] : [[0.38, 0.12, 0.08], [0.56, -0.1, -0.08]], sk = k.neckAt, rings: { p: Vector3; n: Vector3 }[][] = [];
      // each turn lies a little askew, and on the one before it
      at.forEach(([f, u, l], i) => {
        const d = way(f), z = d.clone().add(V(l, u, 0)).normalize(), o = k.strap('wool', c(f), z, { wide: wide * (1 - 0.08 * i), thick: t, off: r * (0.03 + 0.07 * (i % 2)), round: true, lie: true, skin: sk, cols: 34 });
        rings.push(o);
        for (const g of [-0.62, 0.62]) k.cord('line', [...o, o[0]].map((q) => q.p.clone().addScaledVector(z, g * wide * 0.5).addScaledVector(q.n, -t * 0.14)), r * 0.028, sk, { cols: 5 });
      });
      // the knot low on its left, two ends that trail behind it in the water, and their fringe
      const o = rings[0], kn = o[Math.round(o.length * 0.36)], s = sk(kn.p), d = way(at[0][0]), m = stand(kn.p.clone().addScaledVector(kn.n, t * 0.3), kn.n, d, r);
      k.bead('wool', V(0, 0.12, 0).applyMatrix4(m), [r * 0.34, r * 0.24, r * 0.4], s, { rows: 8, cols: 12 });
      for (const [g, len] of [[1, 3.3], [-1, 2.5]] as const) {
        const side = kn.n.clone().add(V(0.25, -0.5 - 0.25 * g, 0)).normalize(), line = [0, 0.18, 0.42, 0.7, 1].map((v) => kn.p.clone().addScaledVector(side, r * (0.25 + 0.75 * Math.sqrt(v)) * (1 + 0.1 * g)).addScaledVector(d, -r * len * v).add(V(0, r * (0.16 * Math.sin(v * 6 + g) - 0.35 * v), 0))), up = side.clone().addScaledVector(V(0, 1, 0), 0.15).normalize(), w = r * (many ? 0.46 : 0.32);
        const cv = curve(line), n = 22, pts = Array.from({ length: n + 1 }, (_, i) => cv(i / n));
        sweep(k.sink('wool'), pts, (f) => [r * 0.05, w * (0.55 + 0.45 * smoothstep(0, 0.25, f))], s, { cols: 10, up, caps: true });
        const e = pts[n], q = e.clone().sub(pts[n - 1]).normalize(), x = new Vector3().crossVectors(up, q).normalize();
        for (let i = 0; i < 7; i++) { const u = lerp(-0.86, 0.86, i / 6) * w, b = e.clone().addScaledVector(x, u).addScaledVector(q, -r * 0.03); k.cord('fringe', [b, b.clone().addScaledVector(q, r * 0.18).addScaledVector(up, r * 0.03 * (i % 2 ? 1 : -1)), b.clone().addScaledVector(q, r * 0.4).addScaledVector(x, u * 0.12)], [r * 0.045, r * 0.045], s, { cols: 5 }); }
        for (const h of [0.88, 0.94]) { const b = cv(h); k.cord('line', [-1, 0, 1].map((u) => b.clone().addScaledVector(x, u * w * 0.98).addScaledVector(up, r * 0.055)), r * 0.022, s, { cols: 5 }); }
      }
      // a big pin through it, as they have for kilts
      const p = o[Math.round(o.length * 0.13)], ps = sk(p.p), pm = stand(p.p.clone().addScaledVector(p.n, r * 0.02), p.n, d, r * z1);
      wire(k, 'pin', pm, [[-0.36, 0.03, 0.1], [0.3, 0.05, 0.1], [0.42, 0.05, 0], [0.3, 0.05, -0.1], [-0.36, 0.03, -0.1]], r * z1 * 0.036, ps, { cols: 6, n: 26 });
      round(k, 'pin', put(pm, -0.36, 0, 0), [[0.17, -0.02], [0.17, 0.06], [0.12, 0.09], [0.1, 0.06]], ps, { cols: 14 });
      k.bead('stone', V(-0.36, 0.07, 0).applyMatrix4(pm), [r * z1 * 0.1, r * z1 * 0.06, r * z1 * 0.1], ps, { rows: 5, cols: 9 });
    },
  },
  {
    id: 'plesiosaur-swimring', label: 'Swimming ring', slot: 'body', about: 'With a duck\'s head. A present from an aunt who worries.',
    channels: { rubber: { kind: 'plastic', color: '#ffc928' }, seam: { kind: 'rubber', color: '#c9780f', ink: false }, bill: { kind: 'plastic', color: '#f0672a' }, white: { kind: 'plastic', color: '#fdfaf0' }, black: { kind: 'eye', color: '#141414' }, dots: { kind: 'plastic', color: '#fff3c4', ink: false } },
    build(k) {
      const g = k.need('girth'), R = g.r * 0.3, sk = k.trunkAt, n = 44, body = k.ring(g.at, [0, 0, 1], n, R * 0.66), hi = body[0].p.y, lo = body[n / 2].p.y, wd = Math.max(...body.map((q) => q.p.x)) * 1.02,
        // (an even oval round the body, whatever stands up from its back)
        o = body.map((_, i) => { const q = (i / n) * TAU, c = Math.cos(q), s = Math.sin(q); return { p: V(s * wd, (hi + lo) / 2 + (c * (hi - lo)) / 2, g.at.z), n: V(s * (hi - lo) / 2, c * wd, 0).normalize() }; }), pts = o.map((q) => q.p), tube = [...pts, pts[0]];
      // (blown up, so it is tight on the body and round everywhere else)
      k.cord('rubber', tube, (f) => R * (1 + 0.012 * Math.sin(f * TAU * 22)), sk, { cols: 16, per: 1 });
      for (const [a, w] of [[90, 0.035], [-90, 0.035]] as const) k.cord('seam', [...o, o[0]].map((q) => q.p.clone().add(V(0, 0, Math.sin(a * D) * R))), R * w * 1.6, sk, { cols: 5 });
      for (let i = 0; i < 14; i++) { const j = Math.round(((i + 0.5) / 14) * n) % n, q = o[j], v = i % 2 ? 0.55 : -0.55, u = q.n.clone().multiplyScalar(Math.cos(v)).add(V(0, 0, Math.sin(v))); if (i === 0 || i === 13) continue; k.bead('dots', q.p.clone().addScaledVector(u, R * 0.99), [R * 0.24, R * 0.24, R * 0.24], sk(q.p), { rows: 6, cols: 12, warp: (p) => { const d = p.clone().sub(q.p.clone().addScaledVector(u, R * 0.99)), h = d.dot(u); p.addScaledVector(u, -h * 0.86); } }); }
      // the duck: a neck that grows out of the ring, a head too big for it, and a tail behind
      const top = o[0], s = sk(top.p), m = stand(top.p.clone().add(V(0, R * 0.6, 0)), Y, Z, R), M = put(m, 0, -0.45, -0.1).multiply(new Matrix4().makeScale(1.3, 1.3, 1.3)), S = R * 1.3;
      k.cord('rubber', [[0, -0.5, 0.15], [0, 0.5, 0.42], [0, 1.25, 0.4], [0, 1.8, 0.5]].map(([x, y, z]) => V(x, y, z).applyMatrix4(M)), (f) => S * lerp(0.92, 0.56, smoothstep(0, 0.6, f)), s, { cols: 16 });
      k.bead('rubber', V(0, 2.15, 0.62).applyMatrix4(M), [S * 0.92, S * 0.86, S * 0.96], s, { rows: 14, cols: 20 });
      wire(k, 'seam', M, Array.from({ length: 12 }, (_, i): V3 => { const q = (i / 11 - 0.02) * Math.PI * 1.35 - 0.5; return [0, 2.15 + Math.sin(q) * 0.87, 0.62 + Math.cos(q + Math.PI * 0) * 0.97]; }), S * 0.045, s, { cols: 5, n: 30 });
      for (const [y, h, l] of [[2.12, 0.17, 0.78], [1.95, 0.12, 0.62]] as const) k.bead('bill', V(0, y, 1.62).applyMatrix4(M), [S * 0.5, S * h, S * l], s, { rows: 8, cols: 16, warp: (p) => { p.y += 0.12 * Math.max(0, p.z - M.elements[14] - 1.7 * S); } });
      for (const e of [1, -1]) { k.bead('white', V(0.52 * e, 2.42, 1.16).applyMatrix4(M), [S * 0.24, S * 0.32, S * 0.2], s, { rows: 8, cols: 12 }); k.bead('black', V(0.57 * e, 2.42, 1.31).applyMatrix4(M), [S * 0.12, S * 0.19, S * 0.09], s, { rows: 6, cols: 10 }); }
      k.cord('rubber', [[0, -0.1, -0.5], [0, 0.35, -1.05], [0, 0.9, -1.45]].map(([x, y, z]) => V(x, y, z).applyMatrix4(m)), (f) => [R * lerp(0.42, 0.12, f), R * lerp(0.62, 0.2, f)], s, { cols: 12 });
      // the valve, with its stopper on a string
      const v = o[Math.round(n * 0.3)], vm = stand(v.p.clone().addScaledVector(v.n, R * 0.92), v.n, Z, R), vs = sk(v.p);
      round(k, 'white', vm, [[0.22, 0], [0.2, 0.08], [0.1, 0.11], [0.09, 0.34], [0.13, 0.36], [0.13, 0.42], [0, 0.44]], vs, { cols: 12 });
      wire(k, 'white', vm, [[0.12, 0.38, 0], [0.34, 0.42, 0.1], [0.3, 0.12, 0.22]], R * 0.03, vs, { cols: 5 });
    },
  },
  {
    id: 'plesiosaur-bench', label: 'Bench with a parasol', slot: 'back', about: 'Two seats, one parasol. Round the lake at two and at four; what happens in between is not in the leaflet.',
    channels: { wood: { kind: 'leather', color: '#c98a4b' }, iron: { kind: 'metal', color: '#3f474d' }, red: { kind: 'cloth', color: '#d8402f' }, white: { kind: 'cloth', color: '#fbf5e6' }, strap: { kind: 'leather', color: '#5a3826' }, metal: { kind: 'metal', color: '#d9b04c' }, pad: { kind: 'knit', color: '#3a7ca0' } },
    build(k) {
      const a = k.need('saddle'), fin = geo(k.skel).kind === 'dolphin', u = clamp(a.r, 0.05, 0.2) * (fin ? 0.8 : 1), sk = k.on(a.bone), z0 = a.at.z + (fin ? u * 1.12 : 0), hump = k.opt('back') === 'humps' ? 0.18 : 0.05,
        // (ahead of a fin on the back)
        seat = fin ? k.flesh.hit(V(0, geo(k.skel).h.at(z0).y, z0), V(0, 1, 0), 2, true) ?? a.at : a.at, m = stand(seat.clone().add(V(0, u * hump, 0)), Y, Z, u), B = (ch: string, x: number, y: number, z: number, s: V3, rx = 0) => box(k.sink(ch), put(m, x, y, z, rx), [s[0], s[1], s[2]], sk);
      // held by two straps, a blanket under it
      const mid = (z: number) => { const h = geo(k.skel).h.at(z); return V(0, h.y, z); };
      for (const g of [0.52, -0.52]) { const z = z0 + g * u, o = k.strap('strap', mid(z), [0, 0, 1], { wide: u * 0.17, thick: u * 0.04, skin: k.trunkAt }), b = o[Math.round(o.length * 0.2)]; buckle(k, 'metal', b.p, b.n, V(0, 1, 0).addScaledVector(b.n, -b.n.y), u * 0.1, k.trunkAt(b.p)); }
      k.cover('pad', [-0.78, -0.4, 0, 0.4, 0.78].map((g): V3 => { const q = mid(z0 + g * u); return [q.x, q.y, q.z]; }), { reach: u * 0.95, off: u * 0.02, thick: u * 0.05, hem: 'red' });
      // the frame: two sides of bent iron, down to the blanket
      const deck = 0.62;
      for (const s of [1, -1]) {
        const foot = (z: number): V3 => { const p = k.flesh.hit(V(0, mid(z0 + z * u).y, z0 + z * u), V(0.62 * s, 0.72, 0), 2, true) ?? V(0.7 * s * u, seat.y, z0 + z * u); const q = p.applyMatrix4(m.clone().invert()); return [q.x, q.y + 0.06, q.z]; }, f = foot(0.44), b = foot(-0.44);
        wire(k, 'iron', m, [f, [0.82 * s, deck * 0.5, 0.5], [0.84 * s, deck, 0.42], [0.84 * s, deck + 0.34, 0.4], [0.84 * s, deck + 0.38, 0.05], [0.84 * s, deck + 0.34, -0.34]], u * 0.045, sk, { cols: 7, n: 26 });
        wire(k, 'iron', m, [b, [0.82 * s, deck * 0.5, -0.46], [0.84 * s, deck, -0.36], [0.84 * s, deck + 0.4, -0.44], [0.84 * s, deck + 0.98, -0.58]], u * 0.045, sk, { cols: 7, n: 26 });
        wire(k, 'iron', m, [[0.84 * s, deck - 0.02, 0.42], [0.84 * s, deck - 0.05, 0], [0.84 * s, deck - 0.02, -0.38]], u * 0.04, sk, { cols: 6 });
        for (const q of [f, b]) k.bead('iron', V(q[0], q[1], q[2]).applyMatrix4(m), [u * 0.1, u * 0.04, u * 0.1], sk, { rows: 5, cols: 10 });
      }
      for (const [z, w] of [[0.33, 0.17], [0.12, 0.17], [-0.09, 0.17], [-0.3, 0.17]] as const) B('wood', 0, deck + 0.03, z, [1.86, 0.06, w]);
      for (const y of [0.42, 0.64, 0.86]) B('wood', 0, deck + y, -0.43 - (y - 0.4) * 0.3, [1.86, 0.17, 0.055], -14);
      for (const s of [1, -1]) { for (const z of [0.33, 0.12, -0.09, -0.3]) k.bead('metal', V(0.84 * s, deck + 0.065, z).applyMatrix4(m), u * 0.026, sk, { rows: 4, cols: 7 }); for (const y of [0.42, 0.64, 0.86]) k.bead('metal', V(0.84 * s, deck + y, -0.395 - (y - 0.4) * 0.3).applyMatrix4(m), u * 0.026, sk, { rows: 4, cols: 7 }); }
      // the parasol: eight gores red and white, a frill that hangs from its edge, a knob
      const ph = 2.55, pz = -0.62;
      wire(k, 'wood', m, [[0, deck - 0.1, pz + 0.08], [0, 1.6, pz + 0.03], [0, ph + 0.1, pz]], u * 0.045, sk, { cols: 9 });
      const cn = 6, dome = (v: number, w: number, y = 0): V3 => { const rr = 1.36 * Math.sin(v * 1.18) / Math.sin(1.18), sag = 1 - 0.055 * v * v * Math.sin(Math.PI * (((w * 8) % 1 + 1) % 1)); return [Math.cos(w * TAU) * rr * sag, ph - 0.62 * (1 - Math.cos(v * 1.18)) / (1 - Math.cos(1.18)) + y - 0.02 * v * Math.sin(Math.PI * (((w * 8) % 1 + 1) % 1)), pz + Math.sin(w * TAU) * rr * sag]; };
      for (let i = 0; i < 8; i++) for (const g of [1, -1]) {
        const rows = 7, P = new Float32Array((rows + 2) * (cn + 1) * 3), H = new Float32Array(P.length);
        for (let v = 0; v <= rows + 1; v++) for (let j = 0; j <= cn; j++) { const f = j / cn, w = (i + clamp(f, 0.0005, 0.9995)) / 8, q = v <= rows ? dome(v / rows, w, g * 0.008) : dome(1, w, -0.2 + 0.06 * Math.abs(2 * f - 1) + g * 0.008), p = V(...q).applyMatrix4(m), c = (v * (cn + 1) + j) * 3; P.set([p.x, p.y, p.z], c); H.set([Math.cos(w * TAU) * 0.6 * g, (v > rows ? 0 : 1) * g, Math.sin(w * TAU) * 0.6 * g], c); }
        addGrid(k.sink(i % 2 ? 'white' : 'red'), rows + 2, cn + 1, P, () => sk, { hint: H });
      }
      for (let i = 0; i < 8; i++) wire(k, 'iron', m, [0.05, 0.4, 0.75, 1].map((v) => dome(v, i / 8, -0.03)), u * 0.018, sk, { cols: 5 });
      round(k, 'metal', put(m, 0, ph, pz), [[0.09, 0], [0.09, 0.05], [0.04, 0.09], [0.08, 0.16], [0.07, 0.24], [0, 0.28]], sk, { cols: 12 });
    },
  },
  {
    id: 'plesiosaur-screw', label: 'Ship\'s screw', slot: 'tail', about: 'Bronze, four blades, off a tugboat. It does not turn, but nobody behind it knows that.',
    channels: { bronze: { kind: 'metal', color: '#cf8d3c' }, iron: { kind: 'metal', color: '#4b545a' }, red: { kind: 'plastic', color: '#cc3a2c' }, white: { kind: 'plastic', color: '#f7f2e4' }, strap: { kind: 'leather', color: '#4a3a30' } },
    build(k) {
      const q = geo(k.skel), t = k.tail(q.kind === 'dolphin' ? 0.5 : q.kind === 'shell' ? 0.42 : 0.4), d = t.d.clone(), of = { of: t.of, tube: t.tube }, r = clamp(t.r, 0.012, 0.09), sk = t.skin, R = Math.max(r * 2.5, 0.075), o = k.ring(t.p, d, 24, 0, true, of), thick = r * 0.34;
      // the hub: two bands, a bronze sleeve between them that follows the tail
      for (const g of [-1, 1]) k.strap('strap', t.p.clone().addScaledVector(d, g * r * 0.85), d, { wide: r * 0.42, thick: r * 0.12, skin: () => sk, ...of });
      k.strap('bronze', t.p, d, { wide: r * 1.25, thick, round: true, skin: () => sk, cols: 30, ...of });
      const far = (a: number) => { const e = o[Math.round((a / TAU) * o.length + o.length) % o.length]; return e.p.clone().sub(t.p).length() + thick * 0.7; }, up = V(0, 1, 0).addScaledVector(d, -d.y).normalize(), x = new Vector3().crossVectors(up, d);
      for (let i = 0; i < 4; i++) {
        // a blade: narrow at the hub, broad and round outside, turned across the way it goes; the mirror's hand is all one
        const a = (i / 4) * TAU + TAU / 8, out = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(x, Math.sin(a)), across = new Vector3().crossVectors(out, d).normalize(), r0 = far(a), rows = 9, cols = 8;
        for (const g of [1, -1]) {
          const P = new Float32Array((rows + 1) * (cols + 1) * 3), H = new Float32Array(P.length);
          for (let v = 0; v <= rows; v++) for (let j = 0; j <= cols; j++) { const f = v / rows, w = R * 0.44 * Math.pow(Math.sin(Math.PI * lerp(0.13, 0.985, f)), 0.6) * (0.55 + 0.6 * f), turn = lerp(58, 26, f) * D, c = across.clone().multiplyScalar(Math.cos(turn)).addScaledVector(d, Math.sin(turn)), nn = across.clone().multiplyScalar(-Math.sin(turn)).addScaledVector(d, Math.cos(turn)), y = (j / cols) * 2 - 1, th = R * 0.045 * (1 - 0.6 * f) * Math.sqrt(Math.max(0, 1 - y * y)), p = t.p.clone().addScaledVector(out, lerp(r0 * 0.9, R, f)).addScaledVector(c, (y + 0.22 * f) * w).addScaledVector(nn, g * th + 0.12 * w * y * y), e = (v * (cols + 1) + j) * 3; P.set([p.x, p.y, p.z], e); H.set([nn.x * g, nn.y * g, nn.z * g], e); }
          addGrid(k.sink('bronze'), rows + 1, cols + 1, P, () => sk, { hint: H });
        }
      }
      // the guard round it, red and white, on four stays
      const G = R * 1.13, m = (a: number, h = 0) => t.p.clone().addScaledVector(up, Math.cos(a) * G).addScaledVector(x, Math.sin(a) * G).addScaledVector(d, h);
      for (let i = 0; i < 8; i++) k.cord(i % 2 ? 'white' : 'red', Array.from({ length: 6 }, (_, j) => m(((i + j / 5) / 8) * TAU)), [R * 0.075, R * 0.15], () => sk, { cols: 10, up: d });
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU, u = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(x, Math.sin(a)), s = t.p.clone().addScaledVector(d, -r * 0.85).addScaledVector(u, far(a) * 0.95); k.cord('iron', [s, s.clone().lerp(m(a, -R * 0.06), 0.5).addScaledVector(d, -R * 0.05), m(a, -R * 0.06)], R * 0.035, sk, { cols: 6 }); k.bead('iron', m(a, -R * 0.12), R * 0.06, sk, { rows: 5, cols: 8 }); }
    },
  },
  ...swimwear(ID, 'fish-lamp', 'fish-number'),
];

// ---- the species ----------------------------------------------------------------------------------------------------------------------------------------------------------------
registerSpecies({
  id: ID, label: 'Sea reptile', about: 'Its forebears crawled out of the sea, looked about, and went back in. Four flippers that row in turns, and whatever neck the family has.', group: 'old', plan: 'swimmer', scale: 4,
  sliders: {
    bulk: { label: 'Build', min: 0.75, max: 1.35 }, neck: { label: 'Neck length', min: 0.5, max: 1.5 }, rise: { label: 'Neck held up', min: 0, max: 2 }, nape: { label: 'Neck thickness', min: 0.75, max: 1.6 }, head: { label: 'Head', min: 0.75, max: 1.8 }, snout: { label: 'Snout', min: 0.7, max: 1.4 },
    eyes: { label: 'Eyes', min: 0.7, max: 1.6 }, teeth: { label: 'Teeth', min: 0.3, max: 1.4 }, flippers: { label: 'Flippers', min: 0.6, max: 1.4 }, tail: { label: 'Tail', min: 0.6, max: 1.4 }, fin: { label: 'Fins', min: 0.4, max: 1.5 },
  },
  options: { form: { label: 'Form', values: Object.keys(FORMS) }, back: { label: 'Back', values: ['smooth', 'humps', 'scutes', 'knobs'] }, mask: { label: 'Mask', values: ['band', 'none'] } },
  patterns: ['plain', 'banded', 'barred', 'saddled', 'toothed', 'spotted'],
  colors: { coat: '#4f9fb0', back: '#2c6a86', light: '#bfe0cf', belly: '#f6ecd2', mark: '#1d4660', rim: '#8fd3cb', flipper: '#3a7f98', web: '#a5d6cb', ink: '#14242e', eyes: '#f4c542', mouth: '#c9505a', throat: '#5a1f2c', crest: '#f0a23c' },
  breeds: {
    swanneck: { label: 'Swan-neck', about: 'Seven yards of neck and one small opinion at the end of it. By the time it has made up its mind, the front half has already gone.', pattern: 'banded' },
    bighead: { label: 'Big-head', about: 'A mouth with a rudder. It has never had to say please.', clips: { Call: voice('short') }, size: 1.35, options: { form: 'short' }, pattern: 'toothed', colors: { coat: '#5a6474', back: '#343b4c', light: '#c3c4bd', belly: '#efe6d6', mark: '#262b39', rim: '#8c95a0', flipper: '#3c4456', web: '#8d96a1', ink: '#14161e', eyes: '#ff8a2a', mouth: '#c2434a', throat: '#531a22' } },
    bigeye: { label: 'Big-eye', about: 'Shaped like a dolphin sixty million years before there was one. It sees in the dark, and always looks a bit surprised by it.', clips: { Call: voice('dolphin') }, size: 0.62, options: { form: 'dolphin', mask: 'none' }, pattern: 'toothed', colors: { coat: '#6b93b8', back: '#33557c', light: '#dbe6e6', belly: '#fdf6e8', mark: '#2a4468', rim: '#93b8d2', flipper: '#3c6289', web: '#8fb3cc', ink: '#162435', eyes: '#ffd34d', mouth: '#e07a80', throat: '#7a2c3a' } },
    longtail: { label: 'Long-tail', about: 'A lizard that went for a swim and got carried away. Two thirds of it is there to push the front third at you.', clips: { Call: voice('lizard') }, size: 1.7, options: { form: 'lizard' }, pattern: 'saddled', colors: { coat: '#8c9448', back: '#59652f', light: '#dcd79c', belly: '#f4e8bc', mark: '#333f24', rim: '#b0ab54', flipper: '#5f6b34', web: '#b9b564', ink: '#1c2114', eyes: '#f25c2a', mouth: '#c24a3e', throat: '#5a1d1c' } },
    saltsnout: { label: 'Salt-snout', about: 'A crocodile that sold its legs for a tail fin. No regrets, except on stairs.', clips: { Call: voice('croc') }, size: 0.85, options: { form: 'croc', back: 'scutes' }, pattern: 'barred', colors: { coat: '#c08a52', back: '#8a5836', light: '#efd6a8', belly: '#fbeccb', mark: '#5a3421', rim: '#e4b878', flipper: '#8d5a38', web: '#dba86c', ink: '#26170f', eyes: '#b8dc4a', mouth: '#d2675a', throat: '#6a2620', crest: '#6d4329' } },
    shellcracker: { label: 'Shell-cracker', about: 'It eats one mussel, thinks about it, and eats another. That is today, and it was a good day.', clips: { Call: voice('shell') }, size: 0.42, options: { form: 'shell', back: 'knobs', mask: 'none' }, pattern: 'spotted', body: { eyes: 1.1 }, colors: { coat: '#e0a04e', back: '#b06a34', light: '#f8dca0', belly: '#fff0cf', mark: '#7f4022', rim: '#f4c67a', flipper: '#5fa39a', web: '#b5ddc6', ink: '#2c1a12', eyes: '#58b6d0', mouth: '#d96a62', throat: '#702a2c', crest: '#f0c25a' } },
    humpback: { label: 'Three-humps', about: 'It lives in a cold lake and hates being photographed. All known pictures of it are of a log.', size: 1.15, options: { form: 'long', back: 'humps', mask: 'none' }, pattern: 'plain', body: { neck: 0.86, rise: 1.5, nape: 1.2, head: 1.2, bulk: 0.96, flippers: 0.92, tail: 1.2, teeth: 0.6 }, colors: { coat: '#5a7a62', back: '#3a5546', light: '#93a97e', belly: '#cfd6a6', mark: '#26392f', rim: '#7f9b77', flipper: '#40604f', web: '#86a27c', ink: '#131d17', eyes: '#f2dc6a', mouth: '#b2565a', throat: '#4d1e26' } },
    hatchling: { label: 'Hatchling', about: 'Born in the water, tail first, and already has questions.', clips: { Call: voice('young') }, size: 0.2, options: { form: 'long', mask: 'none' }, pattern: 'spotted', body: { neck: 0.52, rise: 1.7, nape: 1.35, head: 1.75, snout: 0.78, eyes: 1.42, teeth: 0.45, bulk: 0.98, flippers: 0.86, tail: 0.8, fin: 0.85 }, colors: { coat: '#93cdb9', back: '#5da898', light: '#def0cf', belly: '#fff5da', mark: '#3f8279', rim: '#c4e8c8', flipper: '#6bb5a4', web: '#d2efcd', ink: '#1f3a38', eyes: '#6b3f22', mouth: '#ee8c8a', throat: '#8a3b45' } },
  },
  skeleton, jawOpen: OPEN, lidShut: 78, flesh, paint, parts, fur: null,
  channels: { tooth: { kind: 'plastic', color: '#fbf3dc', ink: false }, tongue: { kind: 'skin', color: '#e0808a' }, fish: { kind: 'metal', color: '#b7cfd6' }, fishFin: { kind: 'skin', color: '#e0874a' }, fishEye: { kind: 'eye', color: '#141414' }, water: { kind: 'glass', color: '#e8f8fd', opacity: 0.6, ink: false }, foam: { kind: 'plastic', color: '#fbfeff', ink: false } },
  fine: (_x, y, z, k) => { const h = k.j('Head'); return Math.hypot(y - h[1], z - h[2] - 0.08) < 0.2 * geo(k.skel).hs ? 1.7 : 1; },
  gaits: { swim: { time: 1.5, stride: 0.72 }, swimfast: { time: 0.8, stride: 0.84 } },
  clips: own, wear: WEAR, bare: ['feet'],
});
