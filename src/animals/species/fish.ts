import { Matrix4, Vector3 } from 'three';
import { box, lathe } from '../../core/prims';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { bow, breathe, clip, float, fold, rounds, scull, SWIMMER } from '../clips/swimmer';
import { curve, Kit } from '../kit';
import { edge, noise, patches, RGB, spots, Spot, stripes } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import type { V3, YZ } from '../skel';
import { addFin as addFinTo, along, arm, at3, drawFin, Fin, finOf, flank, hoop, Hull, inMouth, keel, lateral, lay, moveFins, places, rayed, ripple, scales, Station, stud, SwimJoints, SwimSkel, swimmer, SwimStyle, swimwear, tailFin, undulate } from '../swimmers';
import { AnimalClip, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

/** What a build of fish is measured by: its outline, and where on it things sit. All in units, before the sliders. */
interface Build {
  st: Station[];
  /** Where the gill cover ends, the joints ahead of and behind the middle. */
  gill: number;
  head: number;
  chest: number;
  back: number;
  tail: number[];
  /** The eye: how far along, how high round the body, how big, and its lid. */
  eye: { z: number; round: number; r: number; lid: number; slant?: number };
  /** The mouth: how far it is cut back from the nose, how high its corner and its lips are, how wide the lips are and how thick; how far the chin stands out. */
  mouth: { back: number; corner: number; tip: number; lip: [number, number]; chin?: number };
  style: Partial<SwimStyle>;
}
const S = (z: number, w: number, up: number, down = up, y = 0): Station => ({ z, w, up, down, y });
const BUILDS: Record<string, Build> = {
  egg: {
    st: [S(0.35, 0.026, 0.024, 0.024, -0.012), S(0.31, 0.055, 0.056, 0.05, -0.008), S(0.27, 0.085, 0.098, 0.082, -0.002), S(0.2, 0.122, 0.148, 0.13), S(0.06, 0.15, 0.216, 0.196), S(-0.07, 0.134, 0.2, 0.186), S(-0.18, 0.076, 0.122, 0.108), S(-0.25, 0.036, 0.068, 0.062, 0.008), S(-0.29, 0.022, 0.058, 0.052, 0.012)],
    gill: 0.115, head: 0.12, chest: 0.06, back: -0.07, tail: [-0.15, -0.21, -0.26],
    eye: { z: 0.238, round: 20, r: 0.05, lid: 4 }, mouth: { back: 0.045, corner: -0.016, tip: -0.01, lip: [0.03, 0.018] },
    style: { much: 0.105, from: 0.22, head: 0.22, arms: 1.1, soft: 1.7 },
  },
  oval: {
    st: [S(0.37, 0.028, 0.03, 0.03, -0.01), S(0.32, 0.06, 0.075, 0.066), S(0.2, 0.09, 0.142, 0.13), S(0.03, 0.098, 0.178, 0.17), S(-0.12, 0.08, 0.158, 0.152), S(-0.24, 0.046, 0.102, 0.1), S(-0.31, 0.024, 0.07, 0.07), S(-0.345, 0.018, 0.066, 0.066)],
    gill: 0.13, head: 0.14, chest: 0.07, back: -0.08, tail: [-0.17, -0.25, -0.31],
    eye: { z: 0.262, round: 26, r: 0.044, lid: 4 }, mouth: { back: 0.055, corner: -0.004, tip: -0.008, lip: [0.027, 0.0145] },
    style: { much: 0.1, from: 0.2, head: 0.25, arms: 1.25, soft: 1.1 },
  },
  tall: {
    st: [S(0.325, 0.018, 0.022, 0.022, -0.03), S(0.27, 0.04, 0.066, 0.06, -0.018), S(0.16, 0.058, 0.178, 0.168), S(0.03, 0.066, 0.262, 0.252), S(-0.09, 0.056, 0.245, 0.235), S(-0.19, 0.035, 0.15, 0.142), S(-0.25, 0.02, 0.08, 0.076), S(-0.29, 0.014, 0.066, 0.063)],
    gill: 0.12, head: 0.12, chest: 0.05, back: -0.07, tail: [-0.14, -0.2, -0.25],
    eye: { z: 0.205, round: 18, r: 0.036, lid: 4 }, mouth: { back: 0.04, corner: -0.034, tip: -0.026, lip: [0.018, 0.012] },
    style: { much: 0.07, from: 0.4, head: 0.12, arms: 1.2, soft: 1.5 },
  },
  disc: {
    st: [S(0.335, 0.02, 0.024, 0.024, -0.01), S(0.29, 0.04, 0.1, 0.09, -0.005), S(0.17, 0.058, 0.222, 0.21), S(0.01, 0.066, 0.288, 0.278), S(-0.14, 0.054, 0.252, 0.242), S(-0.25, 0.03, 0.14, 0.134), S(-0.3, 0.017, 0.074, 0.07), S(-0.335, 0.013, 0.062, 0.06)],
    gill: 0.12, head: 0.13, chest: 0.05, back: -0.08, tail: [-0.16, -0.23, -0.29],
    eye: { z: 0.215, round: 16, r: 0.036, lid: 4 }, mouth: { back: 0.04, corner: -0.014, tip: -0.006, lip: [0.02, 0.0135] },
    style: { much: 0.07, from: 0.4, head: 0.12, arms: 1.2, soft: 1.1 },
  },
  ball: {
    st: [S(0.3, 0.048, 0.04, 0.04, -0.004), S(0.265, 0.098, 0.086, 0.078), S(0.18, 0.15, 0.142, 0.138), S(0.04, 0.166, 0.16, 0.18), S(-0.1, 0.136, 0.134, 0.15), S(-0.2, 0.074, 0.08, 0.082), S(-0.28, 0.032, 0.042, 0.042), S(-0.335, 0.02, 0.034, 0.034)],
    gill: 0.09, head: 0.11, chest: 0.05, back: -0.1, tail: [-0.18, -0.24, -0.295],
    eye: { z: 0.188, round: 34, r: 0.06, lid: 10, slant: -8 }, mouth: { back: 0.055, corner: 0.0, tip: -0.012, lip: [0.05, 0.018] },
    style: { much: 0.05, from: 0.6, head: 0.1, arms: 1.5, armRate: 2.2, soft: 0.9 },
  },
  carp: {
    st: [S(0.435, 0.036, 0.026, 0.026, -0.018), S(0.385, 0.07, 0.056, 0.052, -0.012), S(0.26, 0.099, 0.1, 0.088), S(0.09, 0.112, 0.13, 0.116), S(-0.08, 0.1, 0.12, 0.108), S(-0.22, 0.067, 0.084, 0.078), S(-0.32, 0.036, 0.054, 0.052), S(-0.39, 0.02, 0.048, 0.046)],
    gill: 0.19, head: 0.2, chest: 0.09, back: -0.09, tail: [-0.18, -0.27, -0.345],
    eye: { z: 0.325, round: 28, r: 0.029, lid: 10 }, mouth: { back: 0.05, corner: -0.034, tip: -0.032, lip: [0.034, 0.0145] },
    style: { much: 0.115, from: 0.24, head: 0.18, arms: 0.8, soft: 1.3 },
  },
  sleek: {
    st: [S(0.42, 0.024, 0.024, 0.024, -0.006), S(0.37, 0.054, 0.054, 0.056), S(0.25, 0.082, 0.1, 0.1), S(0.08, 0.092, 0.126, 0.122), S(-0.1, 0.08, 0.112, 0.108), S(-0.23, 0.05, 0.073, 0.07), S(-0.32, 0.028, 0.048, 0.047), S(-0.38, 0.017, 0.05, 0.049)],
    gill: 0.18, head: 0.19, chest: 0.09, back: -0.09, tail: [-0.18, -0.27, -0.335],
    eye: { z: 0.302, round: 26, r: 0.033, lid: 14, slant: 6 }, mouth: { back: 0.13, corner: -0.032, tip: -0.008, lip: [0.024, 0.0135] },
    style: { much: 0.115, from: 0.22, head: 0.18, arms: 0.7, soft: 0.8 },
  },
  spindle: {
    st: [S(0.455, 0.014, 0.016, 0.016, -0.004), S(0.385, 0.05, 0.052, 0.05), S(0.25, 0.096, 0.112, 0.108), S(0.08, 0.114, 0.142, 0.138), S(-0.08, 0.1, 0.126, 0.122), S(-0.22, 0.062, 0.076, 0.074), S(-0.33, 0.03, 0.032, 0.032), S(-0.4, 0.022, 0.018, 0.018), S(-0.43, 0.014, 0.018, 0.018)],
    gill: 0.17, head: 0.18, chest: 0.09, back: -0.1, tail: [-0.21, -0.31, -0.385],
    eye: { z: 0.33, round: 12, r: 0.031, lid: 14, slant: 8 }, mouth: { back: 0.115, corner: -0.03, tip: -0.004, lip: [0.017, 0.0115] },
    style: { much: 0.1, from: 0.6, head: 0.08, arms: 0.15, soft: 0.25, bank: 12 },
  },
  deep: {
    st: [S(0.315, 0.05, 0.045, 0.055, -0.035), S(0.28, 0.074, 0.096, 0.09, -0.012), S(0.17, 0.092, 0.17, 0.158), S(0.03, 0.094, 0.204, 0.194), S(-0.11, 0.072, 0.172, 0.165), S(-0.22, 0.042, 0.1, 0.098), S(-0.29, 0.023, 0.057, 0.056), S(-0.335, 0.016, 0.052, 0.051)],
    gill: 0.1, head: 0.11, chest: 0.05, back: -0.08, tail: [-0.16, -0.24, -0.3],
    eye: { z: 0.215, round: 30, r: 0.037, lid: 34, slant: 16 }, mouth: { back: 0.13, corner: -0.066, tip: -0.03, lip: [0.05, 0.0165], chin: 0.02 },
    style: { much: 0.095, from: 0.3, head: 0.16, arms: 0.8, soft: 0.7 },
  },
  maw: {
    st: [S(0.32, 0.105, 0.07, 0.1, -0.01), S(0.27, 0.142, 0.13, 0.15), S(0.14, 0.172, 0.178, 0.182), S(0, 0.158, 0.182, 0.172), S(-0.13, 0.108, 0.132, 0.12), S(-0.24, 0.056, 0.075, 0.07), S(-0.32, 0.027, 0.048, 0.046), S(-0.36, 0.02, 0.042, 0.042)],
    gill: 0.02, head: 0.07, chest: 0.03, back: -0.09, tail: [-0.17, -0.24, -0.3],
    eye: { z: 0.2, round: 52, r: 0.027, lid: 22, slant: 12 }, mouth: { back: 0.23, corner: -0.045, tip: 0.045, lip: [0.115, 0.022], chin: 0.03 },
    style: { much: 0.09, from: 0.35, head: 0.2, arms: 1, soft: 1, gape: 17 },
  },
};

/** The fish as its sliders have it: worked out once for the bones, the flesh, the paint and the fins. */
interface Shape { b: Build; h: Hull; eye: V3; er: number; mouth: { corner: V3; tip: V3; open: number }; gill: V3[]; nostril: V3; fins: Fin[]; joints: SwimJoints }
const MADE = new WeakMap<Traits, Shape>(), OPEN = 10;
function shapeOf(t: Traits): Shape {
  // (kept for every animal: the paint asks for it at every point)
  const had = MADE.get(t);
  if (had) return had;
  const b = BUILDS[t.options.build] ?? BUILDS.egg, { long, tall, wide, head } = t.body, big = (z: number) => lerp(1, head * (1 + 0.12 * t.toon), smoothstep(b.gill - 0.12, b.gill + 0.06, z)), Z = (z: number) => z * long;
  const h = new Hull(b.st.map((s) => ({ z: Z(s.z), y: s.y ?? 0, w: s.w * wide * big(s.z), up: s.up * tall * big(s.z), down: (s.down ?? s.up) * tall * big(s.z) })));
  const er = b.eye.r * t.body.eyes * (0.6 + 0.4 * head) * (1 + 0.1 * t.toon), eye = h.on(Z(b.eye.z), b.eye.round, -er * 0.42), M = b.mouth, mb = M.back * t.body.mouth, nose = h.at(h.nose);
  const tip: V3 = [0, nose.y + (M.tip - (b.st[0].y ?? 0)) * tall, h.snout - 0.006], corner: V3 = [0, nose.y + (M.corner - (b.st[0].y ?? 0)) * tall, h.nose - mb];
  const g = Z(b.gill), up = h.at(g), gill = [58, 40, 18, -6, -28, -48, -66].map((r, i) => h.on(g + [0.035, 0.012, -0.012, -0.022, -0.01, 0.025, 0.075][i] * long * (up.up > 0.2 ? 1.1 : 1), r));
  const s: Shape = { b, h, eye, er, mouth: { corner, tip, open: OPEN }, gill, nostril: h.on(lerp(h.nose, eye[2], 0.42), 42), fins: [], joints: null! };
  s.fins = finsOf(t, s);
  s.joints = { hull: h, head: Z(b.head), chest: [Z(b.chest)], back: [Z(b.back)], tail: b.tail.map(Z), jaw: [corner[1], corner[2] - 0.012], eye, fins: s.fins, style: b.style };
  MADE.set(t, s);
  return s;
}

/** Its fins, by the options: every one is hung on the hull. */
function finsOf(t: Traits, s: Shape): Fin[] {
  const { h, b } = s, o = t.options, F = t.body.fins, T = t.body.tail * F, L = t.body.long, out: Fin[] = [], k = (e: YZ[], f = F): YZ[] => e.map(([a, c]) => [a * f, c * f]), last = 'Tail3', g = b.gill * L;
  const back = (z0: number, z1: number, e: YZ[], more: Parameters<typeof keel>[6] = {}, name = 'Dorsal', on: string | string[] = ['Body', 'Loin']) => out.push(keel(h, name, on, z0 * L, z1 * L, e.map(([a, c]) => [a * L, c * F]), { chains: 2, rays: 12, ...more, ...(more.mid ? { mid: more.mid.map(([a, c]) => [a * L, c * F]) } : {}) }));
  switch (o.dorsal) {
    case 'sail': back(0.13, -0.16, [[0.02, 0.1], [0.07, 0.2], [0.17, 0.205], [0.29, 0.15], [0.37, 0.07]], { ruffle: 0.012, scallop: 0.07 }); break;
    case 'spiny': back(0.16, -0.25, [[0.02, 0.04], [0.09, 0.085], [0.19, 0.072], [0.235, 0.075], [0.3, 0.12], [0.39, 0.115], [0.45, 0.055]], { chains: 3, on: ['Body', 'Loin', 'Tail1'], rays: 17, spines: 9, scallop: 0.05 }); break;
    case 'mast': back(0.06, -0.24, [[0.4, 0.47], [0.31, 0.24], [0.32, 0.1], [0.32, 0.03]], { mid: [[0.12, 0.2], [0.17, 0.13], [0.24, 0.07], [0.3, 0.02]], rays: 12, joints: 3, scallop: 0.03, ruffle: 0.012 }); break;
    case 'rim': back(0.17, -0.3, [[0.02, 0.04], [0.11, 0.105], [0.27, 0.13], [0.45, 0.165], [0.54, 0.11]], { chains: 3, on: ['Body', 'Loin', 'Tail1'], rays: 20, scallop: 0.06 }); break;
    case 'long': back(0.1, -0.18, [[0.07, 0.13], [0.13, 0.118], [0.22, 0.08], [0.33, 0.055]], { rays: 13, scallop: 0.07 }); break;
    case 'short': back(0.06, -0.08, [[0.05, 0.1], [0.11, 0.085], [0.175, 0.03]], { rays: 9 }); back(-0.235, -0.262, [[0.035, 0.036], [0.055, 0.028]], { chains: 1, joints: 1, rays: 3, thick: 0.009, scallop: 0 }, 'Adipose', 'Tail1'); break;
    case 'blades': back(0.12, 0.0, [[0.03, 0.1], [0.08, 0.045], [0.125, 0.012]], { chains: 1, rays: 9, spines: 8 }, 'Dorsal', 'Body'); back(-0.06, -0.115, [[0.16, 0.17], [0.105, 0.06], [0.085, 0.012]], { chains: 1, rays: 7, scallop: 0, thick: 0.008, mid: [[0.05, 0.075], [0.06, 0.03], [0.065, 0.006]] }, 'Sickle', 'Loin'); break;
    default: back(-0.12, -0.215, [[0.055, 0.085], [0.1, 0.098], [0.135, 0.07], [0.14, 0.02]], { chains: 1, rays: 8 }, 'Dorsal', 'Loin');
  }
  const low = (z0: number, z1: number, e: YZ[], more: Parameters<typeof keel>[6] = {}, on = 'Loin') => out.push(keel(h, 'Anal', on, z0 * L, z1 * L, e.map(([a, c]) => [a * L, c * F]), { low: true, chains: 1, rays: 8, ...more, ...(more.mid ? { mid: more.mid.map(([a, c]) => [a * L, c * F]) } : {}) }));
  switch (o.dorsal) {
    case 'mast': low(0.02, -0.24, [[0.38, 0.46], [0.29, 0.23], [0.285, 0.1], [0.28, 0.03]], { mid: [[0.12, 0.19], [0.16, 0.12], [0.21, 0.07], [0.26, 0.02]], rays: 12, joints: 3, ruffle: 0.012, scallop: 0.03 }); break;
    case 'rim': low(0.03, -0.3, [[0.03, 0.05], [0.12, 0.115], [0.24, 0.145], [0.36, 0.16], [0.42, 0.1]], { chains: 2, on: ['Loin', 'Tail1'], rays: 16, scallop: 0.06 }); break;
    case 'spiny': low(-0.06, -0.25, [[0.03, 0.05], [0.09, 0.115], [0.17, 0.12], [0.23, 0.06]], { rays: 9 }); break;
    case 'blades': low(-0.08, -0.13, [[0.155, 0.165], [0.1, 0.06], [0.08, 0.012]], { rays: 7, scallop: 0, thick: 0.008, mid: [[0.05, 0.075], [0.055, 0.03], [0.06, 0.006]] }); break;
    default: if (o.tail === 'fan') { const a = h.low(-0.13 * L, -0.012), c = h.low(-0.19 * L, -0.012), e = (x: number, y: number, z: number): V3 => [x * F, a[1] + y * F, a[2] + z * F]; out.push({ name: 'Anal', role: 'belly', pair: true, on: 'Loin', rays: 7, lines: [[[0.012, a[1], a[2]], [0.012, c[1], c[2]]], [e(0.05, -0.1, -0.1), e(0.055, -0.1, -0.15), e(0.045, -0.055, -0.17)]], ruffle: 0.006 }); }
    else if (o.build === 'deep') low(-0.04, -0.25, [[0.06, 0.085], [0.12, 0.062], [0.22, 0.035]], { rays: 12 });
    else low(-0.14, -0.215, [[0.05, 0.075], [0.09, 0.075], [0.115, 0.025]]);
  }
  // the paired ones: behind the gill, and under the belly
  const veil = o.tail === 'fan' ? 1.15 : 1, pec = o.pectoral;
  if (pec === 'sickle') out.push(arm(h, 'Pectoral', 'Chest', { z0: g - 0.02, r0: 6, z1: g - 0.06, r1: -12 }, [[0.05 * F, -0.045 * F, -0.27 * F], [0.022 * F, -0.045 * F, -0.12 * F], [0.01, -0.03, -0.04]], { rays: 8, scallop: 0, thick: 0.007, mid: [[0.035 * F, 0.0, -0.13 * F], [0.018 * F, -0.022 * F, -0.07 * F], [0.006, -0.018, -0.025]] }));
  else { const w = pec === 'fan' ? 1.35 : 1, q = F * w * veil; out.push(arm(h, 'Pectoral', o.build === 'ball' ? 'Puff' : 'Chest', { z0: g - 0.015, r0: pec === 'fan' ? 0 : -8, z1: g - 0.05, r1: pec === 'fan' ? -26 : -34 }, [[0.045 * q, 0.03 * q, -0.1 * q], [0.066 * q, -0.012 * q, -0.142 * q], [0.066 * q, -0.06 * q, -0.128 * q], [0.045 * q, -0.082 * q, -0.082 * q]], { rays: 11, scallop: 0.06 })); }
  if (o.dorsal === 'mast') out.push(arm(h, 'Pelvic', 'Body', { z0: 0.09 * L, r0: -80, z1: 0.045 * L, r1: -80 }, [[0.03, -0.44 * F, -0.25 * F]], { role: 'belly', rays: 5, joints: 4, scallop: 0, thick: 0.007, mid: [[0.04, -0.15 * F, -0.05 * F], [0.03, -0.13 * F, -0.09 * F]] }));
  else if (o.build !== 'ball' && o.build !== 'maw') { const q = F * veil, z = o.build === 'oval' || o.build === 'disc' || o.build === 'egg' || o.build === 'deep' ? 0.05 : -0.03; out.push(arm(h, 'Pelvic', 'Body', { z0: z * L, r0: -66, z1: (z - 0.045) * L, r1: -70 }, [[0.05 * q, -0.1 * q, -0.07 * q], [0.055 * q, -0.1 * q, -0.115 * q], [0.03 * q, -0.045 * q, -0.115 * q]], { role: 'belly', rays: 7 })); }
  switch (o.tail) {
    case 'fan': out.push(tailFin(h, { on: last, double: 38, edge: k([[0.4, 0.23], [0.44, 0.12], [0.31, 0.0], [0.47, -0.13], [0.44, -0.3], [0.26, -0.38]], T), mid: k([[0.15, 0.125], [0.16, 0.06], [0.14, 0], [0.16, -0.075], [0.14, -0.15]], T), rays: 19, ruffle: 0.026, folds: 3.5, scallop: 0.05, joints: 3 })); break;
    case 'round': out.push(tailFin(h, { on: last, edge: k([[0.09, 0.115], [0.16, 0.1], [0.205, 0.045], [0.21, 0], [0.205, -0.045], [0.16, -0.1], [0.09, -0.115]], T), joints: 2, rays: 13 })); break;
    case 'streamers': out.push(tailFin(h, { on: last, edge: k([[0.31, 0.16], [0.2, 0.085], [0.17, 0.03], [0.17, -0.03], [0.2, -0.085], [0.31, -0.16]], T), joints: 2, rays: 13, scallop: 0.04 })); break;
    case 'forked': out.push(tailFin(h, { on: last, edge: k([[0.23, 0.185], [0.19, 0.11], [0.12, 0.025], [0.12, -0.025], [0.185, -0.105], [0.215, -0.165]], T), mid: k([[0.09, 0.085], [0.085, 0.045], [0.07, 0.01], [0.07, -0.01], [0.085, -0.045], [0.085, -0.08]], T), joints: 2, rays: 15 })); break;
    case 'crescent': out.push(tailFin(h, { on: last, edge: k([[0.19, 0.27], [0.125, 0.17], [0.075, 0.075], [0.062, 0], [0.075, -0.075], [0.125, -0.17], [0.19, -0.27]], T), mid: k([[0.055, 0.12], [0.05, 0.07], [0.04, 0.02], [0.04, 0], [0.04, -0.02], [0.05, -0.07], [0.055, -0.12]], T), joints: 2, rays: 13, scallop: 0, thick: 0.009 })); break;
    default: out.push(tailFin(h, { on: last, edge: k([[0.17, 0.13], [0.155, 0.06], [0.145, 0], [0.155, -0.06], [0.17, -0.13]], T), joints: 2, rays: 13 }));
  }
  if (o.face === 'lure') { const a = h.top(0.21 * L), p = (y: number, z: number): V3 => [0, a[1] + y, a[2] + z]; out.push({ name: 'Lure', role: 'other', on: 'Head', joints: 5, rays: 3, lines: [[p(-0.015, 0.004), p(-0.015, -0.004)], [p(0.11, 0.035), p(0.11, 0.03)], [p(0.17, 0.12), p(0.165, 0.12)], [p(0.13, 0.215), p(0.128, 0.215)], [p(0.05, 0.235), p(0.05, 0.234)]] }); }
  return out;
}

/** Blown up, `k` of the way: a puffer is a ball of thorns; the others spread all they have and look as big as they can. */
function puff(p: APose, k: number, ball: boolean): void {
  if (ball) {
    const s = 1 + 1.05 * k;
    p.scales.set('Puff', [s, s, s]);
    // (its side fins hang on it and stay as big as they are; the little turn is there because a bone that only grows gets no track)
    p.turn('Puff', 0.4 * k);
    for (const n of ['LeftPectoral', 'RightPectoral']) p.scales.set(n, [1 / s, 1 / s, 1 / s]), p.turn(n, 0.4 * k);
    moveFins(p, 'arm', { flap: 14 * k });
  } else p.head({ up: 7 * k }).jaw(9 * k);
  fold(p, -1.2 * k);
}
const LURE = ['Lure', 'Lure2', 'Lure3', 'Lure4', 'Lure5'], X = new Vector3(1, 0, 0);
const CLIPS: Record<string, AnimalClip> = {
  // no fish is dumb: it drums on its swim bladder, and all of it shivers
  Call: clip('Drum', 'voice', 1.7, false, (p, t, u, a) => {
    const beat = [0.3, 0.52, 0.74, 1.12].reduce((m, at) => Math.max(m, hold(t, at - 0.03, at, at + 0.05, at + 0.17)), 0), k = hold(t, 0, 0.22, 1.25, 1.65);
    p.up += 9 * k;
    fold(p, -0.9 * k);
    p.x += 0.005 * beat * wave(t * 14);
    p.roll += 5 * beat * wave(t * 9);
    p.jaw(13 * beat).head({ up: 5 * beat });
    p.spine({ arch: -7 * beat });
    undulate(p, u * 2, { much: 0.3 * k, stride: a.gaits.swim.stride });
    moveFins(p, 'arm', { flap: 16 * beat });
    p.blink(0.3 * beat);
  }, { marks: { call: 0.3 } }),
  PuffUp: clip('Puff itself up', 'tricks', 1.9, false, (p, t, u, a) => {
    // gulp by gulp, each one shaking it
    const ball = a.options.build === 'ball', k = keys(t, [[0.25, 0], [0.45, 0.34], [0.62, 0.28], [0.85, 0.66], [1.02, 0.6], [1.28, 1.06], [1.45, 0.96], [1.6, 1]]), gulp = Math.max(hold(t, 0.12, 0.24, 0.3, 0.44), hold(t, 0.52, 0.64, 0.7, 0.84), hold(t, 0.92, 1.04, 1.1, 1.26));
    puff(p, k, ball);
    p.jaw(24 * gulp);
    p.head({ up: 9 * gulp });
    p.up += 8 * k;
    p.y += 0.03 * k;
    p.roll += 6 * wave(t * 2.4) * hold(t, 0.3, 0.5, 1.2, 1.8);
    undulate(p, t * 2, { much: 0.45 * (1 - ramp(u, 0.6, 0.95)), stride: a.gaits.swim.stride });
    moveFins(p, 'arm', { flap: 18 * wave(t * 5) * (1 - ramp(u, 0.8, 1)) });
    p.blink(0.5 * gulp);
  }, { into: 'Puffed', marks: { big: 1.28 } }),
  Puffed: clip('Puffed up', 'tricks', 4, true, (p, t, u, a) => {
    // too round to swim: it bobs, turns a little, and only the small fins whirr
    puff(p, 1 + 0.03 * wave(u * 2), a.options.build === 'ball');
    p.up += 8 + 4 * wave(u + 0.2);
    p.y += 0.03 + 0.018 * wave(u);
    p.roll += 7 * wave(u);
    p.left += 9 * wave(u + 0.25);
    moveFins(p, 'arm', { flap: 20 * wave(t * 4), twist: 14 * wave(t * 4 + 0.25) });
    moveFins(p, 'back', { wave: 12, at: t * 3, turns: 0.5 });
    moveFins(p, 'tail', { flap: 14 * wave(t * 2) });
    p.look(12 * wave(u + 0.1));
    p.blink(blinks(t, 2.2));
  }),
  PuffDown: clip('Let the water out', 'tricks', 1.8, false, (p, t, _u, a) => {
    // the way a balloon does: it goes backward, wobbling
    const k = keys(t, [[0.15, 1], [0.4, 0.74], [0.8, 0.3], [1.2, 0.04], [1.4, 0]]), out = hold(t, 0.12, 0.24, 0.85, 1.2);
    puff(p, k, a.options.build === 'ball');
    p.up += 8 * k;
    p.y += 0.03 * k;
    p.z -= 0.14 * hold(t, 0.15, 0.6, 0.8, 1.75);
    p.roll += 13 * out * wave(t * 2.6);
    p.jaw((17 + 5 * wave(t * 7)) * out);
    undulate(p, t * 2.2, { much: 0.7 * hold(t, 0.4, 0.8, 1.2, 1.78), stride: a.gaits.swim.stride });
    p.blink(0.5 * out);
  }, { into: 'Idle' }),
  School: clip('Turn with the school', 'tricks', 4.4, true, (p, t, u, a) => {
    // all of them at once and for no reason: a flick, a glide, a flick
    const turn = keys(t, [[0, 0], [0.5, 0], [0.74, 34], [1.7, 30], [1.94, -26], [2.9, -22], [3.1, 8], [3.5, 0], [4.4, 0]]), flick = (at: number) => hold(t, at - 0.12, at, at + 0.06, at + 0.4), f = flick(0.6) - flick(1.82) + 0.7 * flick(3);
    float(p, u, 0.6);
    p.left += turn;
    p.roll -= 15 * f;
    bow(p, 62 * f);
    p.x += 0.1 * keys(t, [[0.6, 0], [1.7, 1], [2.9, -0.5], [4, 0]]);
    p.z += 0.06 * (hold(t, 0.6, 0.85, 1.2, 1.8) + hold(t, 1.85, 2.1, 2.4, 3) + 0.6 * hold(t, 3, 3.2, 3.5, 4.2));
    undulate(p, u * 11, { much: 0.35 + 0.65 * Math.abs(f), stride: a.gaits.swimfast.stride });
    fold(p, 0.7 * Math.abs(f));
    scull(p, u * rounds(a, 1.3), 0.5);
    breathe(p, u * 6);
    p.look(12 * Math.sign(turn) * hold(Math.abs(turn), 5, 15, 40, 41));
  }, { speed: 0.55 }),
  Beg: clip('Beg at the surface', 'eat', 3.2, true, (p, t, u, a) => {
    // upright under the crumbs, its mouth going like a purse
    const gulp = Math.max(0, wave(t * 1.875)) ** 2;
    p.up += 58 + 5 * wave(u * 2);
    p.y += 0.05 + 0.02 * wave(u * 6);
    p.left += 8 * wave(u);
    p.head({ up: 4 + 8 * gulp }).jaw(27 * gulp);
    undulate(p, u * 6, { much: 0.62, from: 0.2, stride: a.gaits.swim.stride });
    scull(p, u * rounds(a, 1.9), 1.2);
    p.look(0, 10);
    p.blink(blinks(t, 1.7));
  }, { marks: { gulp: 0.13 } }),
  Ambush: clip('Lie in wait and snap', 'fight', 4.2, false, (p, t, u, a) => {
    // dead still, the lamp (if it has one) swung out in front of its mouth and dancing; then the mouth is where the lamp was
    const wait = hold(t, 0.1, 0.7, 2.35, 2.5), snap = hold(t, 2.42, 2.52, 2.56, 2.68), go = hold(t, 2.42, 2.56, 2.75, 3.9);
    float(p, u, 0.5 * Math.sin(Math.PI * u));
    p.up += 5 * wait + 7 * snap;
    p.y -= 0.02 * wait;
    p.turn('Lure', 62 * wait + 20 * snap);
    ripple(p, LURE.slice(1), X, { bend: -78 * wait, much: 11 * wait, at: t * 1.7, turns: 0.6, grow: 2 });
    ripple(p, LURE, X, { much: 9 * hold(t, 2.6, 2.75, 3, 4), at: t * 2.2, turns: 0.4, grow: 2 });
    p.jaw(7 * wait + 52 * snap + 9 * hold(t, 2.8, 3, 3.5, 4) * Math.max(0, wave(t * 2.6)));
    p.head({ up: -4 * wait + 15 * snap }).look(0, 16 * wait);
    p.z += -0.05 * wait + 0.24 * go;
    fold(p, 0.7 * wait - 1 * snap);
    scull(p, t * 1.1, 0.35 * hold(t, 0, 0.3, 3.6, 4.1));
    undulate(p, t * 2, { much: 1.1 * hold(t, 2.4, 2.52, 2.7, 3.3), stride: a.gaits.swimfast.stride });
    p.blink(0.32 * wait + hold(t, 2.62, 2.72, 2.9, 3.1));
  }, { marks: { bite: 2.6 } }),
  Nestle: clip('Nestle in', 'rest', 4, true, (p, t, u, a) => {
    // into the arms of its anemone: shoulder, hip and belly, and round again
    p.roll += 24 * wave(u) + 5 * wave(u * 8);
    p.up += 7 * wave(u * 2 + 0.2);
    p.y -= 0.02 + 0.012 * wave(u * 2);
    p.x += 0.03 * wave(u);
    p.left += 10 * wave(u + 0.3);
    undulate(p, u * 9, { much: 0.6, head: 0.75, from: 0.05, stride: a.gaits.swim.stride });
    scull(p, u * rounds(a, 2.2), 1.2);
    fold(p, -0.4);
    p.jaw(2 + 2 * wave(t));
    p.blink(0.45 + 0.3 * wave(u + 0.1));
  }),
  Spin: clip('Roll right round', 'tricks', 1.7, false, (p, t, _u, a) => {
    const go = keys(t, [[0.2, 0], [0.32, -0.03], [1.1, 1.03], [1.3, 1]]), k = hold(t, 0.1, 0.35, 0.9, 1.35);
    p.roll += 360 * go;
    p.z += 0.2 * hold(t, 0.2, 0.7, 0.9, 1.65);
    p.y += 0.05 * k * wave((t - 0.25) / 0.9);
    undulate(p, t * 2.8, { much: 0.9 * hold(t, 0, 0.3, 1, 1.6), stride: a.gaits.swimfast.stride });
    bow(p, 14 * k);
    moveFins(p, 'arm', { flap: 30 * k, twist: 30 * k }, 'L');
    moveFins(p, 'arm', { flap: -8 * k, twist: -20 * k }, 'R');
    p.jaw(6 * k);
  }),
  // a ball cannot bend as the others do: a puffer turns on the spot, with its fins
  TurnLeft: { ...SWIMMER.TurnLeft, fn: (p, t, u, a) => (SWIMMER.TurnLeft.fn(p, t, u, a), stiff(p, a.options.build, u, 1)) },
  TurnRight: { ...SWIMMER.TurnRight, fn: (p, t, u, a) => (SWIMMER.TurnRight.fn(p, t, u, a), stiff(p, a.options.build, u, -1)) },
};
function stiff(p: APose, build: string, u: number, way: number): void {
  if (build !== 'ball') return;
  bow(p, -24 * way);
  moveFins(p, 'arm', { flap: 16 * wave(u * 2), twist: 20 * wave(u * 2 + 0.25) });
  moveFins(p, 'tail', { flap: 12 * way });
}

const WEAR: WearDef[] = [
  {
    id: 'fish-tophat', label: 'Top hat', about: 'A small tall hat with a curled brim, a silk band and a ticket in it.', slot: 'head',
    channels: { felt: { kind: 'felt', color: '#2b2a33' }, band: { kind: 'cloth', color: '#a8323a' }, ticket: { kind: 'cloth', color: '#efe3c2' }, metal: { kind: 'metal', color: '#d3b05a' } },
    build(k) {
      const a = k.need('hat'), r = a.r * 0.74, h = r * 1.75, s = k.on(a.bone), m = k.stand('hat', { up: -r * 0.16, left: r * 0.12 }).multiply(new Matrix4().makeRotationZ(-0.16));
      lathe(k.sink('felt'), [[0, h * 0.97], [r * 0.9, h], [r * 1.06, h * 0.985], [r * 1.05, h * 0.9], [r * 0.92, h * 0.5], [r * 0.88, r * 0.16], [r * 0.95, r * 0.03], [r * 1.3, 0], [r * 1.6, r * 0.09], [r * 1.63, r * 0.14], [r * 1.56, r * 0.17], [r * 1.3, r * 0.08], [r * 0.95, r * 0.1]].reverse() as [number, number][], m, s, { cols: k.n(28), warp: (p) => { const q = Math.hypot(p.x, p.z); if (q > r) p.y += Math.max(0, (Math.abs(p.x) / r - 0.8) * r * 0.34); } });
      lathe(k.sink('band'), [[r * 0.885, r * 0.06], [r * 0.965, r * 0.08], [r * 0.975, r * 0.5], [r * 0.9, r * 0.54]], m, s, { cols: k.n(28) });
      hoop(k, 'metal', m, r * 0.955, r * 0.1, r * 0.03, s);
      const t = m.clone().multiply(new Matrix4().makeRotationY(0.75)).multiply(new Matrix4().makeTranslation(0, r * 0.62, r * 0.985)).multiply(new Matrix4().makeRotationZ(0.3));
      box(k.sink('ticket'), t, [r * 0.52, r * 0.74, r * 0.05], s);
      box(k.sink('band'), t.clone().multiply(new Matrix4().makeTranslation(0, r * 0.12, r * 0.02)), [r * 0.34, r * 0.07, r * 0.05], s);
    },
  },
  {
    id: 'fish-crown', label: 'Crown', about: 'Five points, five pearls and a red cushion, for whoever rules the pond.', slot: 'head',
    channels: { gold: { kind: 'metal', color: '#e0b13c' }, cushion: { kind: 'cloth', color: '#a62c3b' }, pearl: { kind: 'plastic', color: '#f5efe2' }, gem: { kind: 'glass', color: '#3fae8f', opacity: 0.85 } },
    build(k) {
      const a = k.need('hat'), r = a.r * 0.82, s = k.on(a.bone), m = k.stand('hat', { up: -r * 0.2 }), n = 5, cols = n * 8, top = (q: number) => { const f = Math.abs((((q / TAU) * n) % 1) - 0.5) * 2; return r * (0.62 + 0.62 * Math.pow(f, 1.6)); }, flare = (y: number) => 1 + 0.16 * (y / r);
      // a band whose upper edge runs up into the points, inside and outside
      for (const g of [1, -1]) lathe(k.sink('gold'), (g > 0 ? [[1, 0], [1.05, 0.02], [1.05, 0.5], [1, 1]] : [[0.96, 1], [0.95, 0.5], [0.95, 0]]) as [number, number][], m, s, { cols, warp: (p, q) => { const y = p.y * top(q), f = flare(y) * r; p.set(p.x * f, y, p.z * f); } });
      hoop(k, 'gold', m, r * 1.05, r * 0.06, r * 0.085, s);
      hoop(k, 'gold', m, r * 1.1, r * 0.4, r * 0.045, s);
      lathe(k.sink('cushion'), [[r * 0.93, r * 0.06], [r * 0.99, r * 0.4], [r * 0.82, r * 0.74], [r * 0.4, r * 0.9], [0, r * 0.84]], m, s, { cols: k.n(20), warp: (p, q) => { p.y *= 1 + 0.05 * Math.cos(q * 6); } });
      k.bead('gold', at3(m, 0, r * 0.88, 0), r * 0.1, s);
      for (let i = 0; i < n; i++) { const q = (i / n) * TAU, y = top(q), f = flare(y) * r; k.bead('pearl', at3(m, Math.cos(q) * f, y + r * 0.08, Math.sin(q) * f), r * 0.125, s, { rows: 6, cols: 10 }); const e = q + TAU / n / 2; k.bead('gem', at3(m, Math.cos(e) * r * 1.1, r * 0.24, Math.sin(e) * r * 1.1), r * 0.1, s, { rows: 6, cols: 8 }); }
    },
  },
  {
    id: 'fish-bowtie', label: 'Bow tie', about: 'Silk with a clean collar, for evenings in the good aquarium.', slot: 'neck',
    channels: { collar: { kind: 'cloth', color: '#f4f0e6' }, silk: { kind: 'cloth', color: '#2f5fa0' }, button: { kind: 'plastic', color: '#2b2a33' } },
    build(k) {
      const a = k.need('neck'), t = a.r * 0.06, out = k.strap('collar', a.at, a.ahead, { wide: a.r * 0.17, thick: t, skin: k.trunkAt }), low = out[Math.round(out.length / 2)], skin = k.trunkAt(low.p), n = low.n.clone().multiplyScalar(0.3).add(a.ahead).normalize();
      // the collar's two points, turned down over it
      for (const g of [1, -1]) { const e = out[Math.round(out.length * (0.5 - g * 0.06))], f = out[Math.round(out.length * (0.5 - g * 0.17))], tip = low.p.clone().addScaledVector(a.ahead, -a.r * 0.36).add(new Vector3(g * a.r * 0.2, -a.r * 0.06, 0)); k.cord('collar', [f.p.clone().addScaledVector(a.ahead, a.r * 0.08), e.p.clone().addScaledVector(e.n, t * 0.5), tip], [t * 0.5, a.r * 0.12], k.trunkAt, { up: e.n }); }
      const r = a.r * 0.78, c = low.p.clone().addScaledVector(low.n, a.r * 0.14).addScaledVector(a.ahead, a.r * 0.13), y = new Vector3().crossVectors(n, new Vector3(1, 0, 0)).normalize();
      for (const g of [1, -1]) wing(k, c, n, y, g, r, skin);
      k.bead('silk', c.clone().addScaledVector(n, r * 0.16), [r * 0.17, r * 0.17, r * 0.15], skin);
      for (const v of [0.3, 0.62]) k.bead('button', c.clone().addScaledVector(low.n, r * 0.02).addScaledVector(a.ahead, -r * (0.2 + v)), r * 0.06, skin, { rows: 5, cols: 8 });
    },
  },
  {
    id: 'fish-scuba', label: 'Tanks of air', about: 'Two small tanks and a hose, for a fish that goes for a walk. Nobody has told it.', slot: 'back',
    channels: { tank: { kind: 'plastic', color: '#d9b32f' }, strap: { kind: 'rubber', color: '#2b2f36' }, metal: { kind: 'metal', color: '#b4babd' }, hose: { kind: 'rubber', color: '#22262b' } },
    build(k) {
      const g = k.need('girth'), z = g.at.z + g.r * 0.12, wide = flank(k, z, 20).p.x, R = Math.min(g.r * 0.25, wide * 0.5), l = g.r * 1.0, t = g.r * 0.05, top = new Vector3(0, 1, 0);
      const c = flank(k, z, 90).p.add(flank(k, z, -90).p).multiplyScalar(0.5), out = k.strap('strap', c, [0, 0, 1], { wide: g.r * 0.24, thick: t, skin: k.trunkAt }), b = out[Math.round(out.length * 0.4)];
      buckle(k, 'metal', b, g.r * 0.25, top.clone().addScaledVector(b.n, -b.n.y), k.trunkAt(b.p));
      const valves: Vector3[] = [];
      for (const s of [1, -1]) {
        const at = flank(k, z, s > 0 ? 34 : 146), ahead = flank(k, z + l * 0.4, s > 0 ? 34 : 146).p.sub(flank(k, z - l * 0.4, s > 0 ? 34 : 146).p), m = stud(at, ahead, { up: R * 0.92 }).multiply(new Matrix4().makeRotationX(Math.PI / 2)), skin = at.skin;
        lathe(k.sink('tank'), [[0, -l * 0.56], [R * 0.5, -l * 0.54], [R * 0.88, -l * 0.48], [R, -l * 0.38], [R, l * 0.36], [R * 0.86, l * 0.47], [R * 0.42, l * 0.54], [R * 0.3, l * 0.56]], m, skin, { cols: k.n(18) });
        for (const y of [-0.24, 0.24]) { hoop(k, 'metal', m, R * 1.03, l * y, R * 0.1, skin); }
        lathe(k.sink('metal'), [[R * 0.3, l * 0.55], [R * 0.34, l * 0.6], [R * 0.34, l * 0.7], [0, l * 0.71]], m, skin, { cols: 12 });
        k.cord('metal', [at3(m, -R * 0.55, l * 0.65, 0), at3(m, 0, l * 0.65, 0), at3(m, R * 0.55, l * 0.65, 0)], R * 0.11, skin, { cols: 6 });
        for (const x of [-1, 1]) k.bead('strap', at3(m, x * R * 0.58, l * 0.65, 0), R * 0.2, skin, { rows: 5, cols: 8 });
        // a foot that holds it to the strap
        box(k.sink('strap'), stud(at, ahead, { up: R * 0.2 }), [R * 1.1, R * 0.7, g.r * 0.26], skin);
        valves.push(at3(m, 0, l * 0.7, 0));
      }
      // the hose from the left one over the cheek to the mouth
      const [, my, mz] = shapeOf(k.traits).mouth.tip, m = stud({ p: new Vector3(0, my, mz + R * 0.3), n: new Vector3(0, 0, 1) }, [0, 1, 0]), end = at3(m, R * 0.9, R * 0.1, 0), run = [0.2, 0.42, 0.64, 0.84].map((f) => { const p = valves[0].clone().lerp(end, f); return lay(k, p.add(new Vector3(0.08, -0.03 * Math.sin(f * 3), 0)), R * 0.3).p; }), head = k.on('Head'), from = k.j('Head')[2];
      k.cord('hose', [valves[0], valves[0].clone().add(new Vector3(0, 0, R * 0.7)), ...run, end], R * 0.17, (p) => (p.z > from + 0.02 ? head : k.trunkAt(p)), { cols: 7 });
      lathe(k.sink('strap'), [[0, -R * 0.55], [R * 0.4, -R * 0.5], [R * 0.45, 0], [R * 0.85, R * 0.04], [R * 0.9, R * 0.4], [R * 0.74, R * 0.52], [0, R * 0.54]], m, head, { cols: 20 });
      hoop(k, 'metal', m, R * 0.8, R * 0.5, R * 0.09, head);
      k.bead('metal', at3(m, 0, R * 0.55, 0), [R * 0.4, R * 0.4, R * 0.12], head, { rows: 6 });
      k.cord('metal', [end, at3(m, R * 0.6, R * 0.15, 0)], R * 0.24, head, { cols: 8 });
    },
  },
];
/** One wing of a bow tie, gathered at the knot and wide at its end. */
function wing(k: Kit, c: Vector3, n: Vector3, y: Vector3, g: number, r: number, skin: ReturnType<Kit['on']>): void {
  const line = [0.05, 0.3, 0.6, 0.86, 1].map((v) => c.clone().add(new Vector3(g * r * v, 0, 0)).addScaledVector(n, r * (0.12 + 0.12 * Math.sin(v * 3)))), up = y.clone();
  for (const [f, h] of [[1, 0.0], [0.72, 0.09]] as const) k.lock(line[0].clone().addScaledVector(n, r * h), line[4].clone().sub(line[0]), { len: r * f, wide: r * 0.46 * f, thick: 0.16, belly: 0.86, flat: up, skin, sink: 'silk', points: 8 });
}
registerSpecies({
  id: 'fish',
  label: 'Fish',
  about: 'Everything with fins and scales, from a goldfish to a tuna.',
  group: 'water',
  plan: 'swimmer',
  scale: 0.3,
  sliders: {
    long: { label: 'Length', min: 0.8, max: 1.25 },
    tall: { label: 'Height', min: 0.7, max: 1.3 },
    wide: { label: 'Fat', min: 0.7, max: 1.45 },
    head: { label: 'Head', min: 0.8, max: 1.3 },
    eyes: { label: 'Eyes', min: 0.6, max: 1.6 },
    mouth: { label: 'Mouth', min: 0.7, max: 1.5 },
    fins: { label: 'Fins', min: 0.6, max: 1.5 },
    tail: { label: 'Tail fin', min: 0.6, max: 1.5 },
  },
  options: {
    build: { label: 'Build', values: Object.keys(BUILDS) },
    dorsal: { label: 'Back fin', values: ['sail', 'spiny', 'mast', 'rim', 'long', 'short', 'blades', 'small'] },
    tail: { label: 'Tail', values: ['fan', 'round', 'streamers', 'forked', 'crescent', 'square'] },
    pectoral: { label: 'Side fins', values: ['plain', 'fan', 'sickle'] },
    face: { label: 'Face', values: ['lips', 'whiskers', 'beak', 'teeth', 'lure', 'hook'] },
    skin: { label: 'Skin', values: ['scales', 'fine', 'bare'] },
  },
  patterns: ['golden', 'koi', 'bands', 'bars', 'trout', 'twotone', 'belly', 'blotched', 'mottled', 'rivulets', 'hood'],
  colors: { coat: '#e8742a', dark: '#b8451c', light: '#ffd58a', fin: '#f59a45', mark: '#f6f0e2', eyes: '#d99a2b', mouth: '#7c2f2c', lip: '#e88a55', glow: '#b8f5d8' },
  breeds: {
    goldfish: { label: 'Goldfish', about: 'Round as an egg, with a tail like a veil.', size: 0.6 },
    clownfish: { label: 'Clownfish', about: 'Orange with white bands, and at home among the stings.', size: 0.4, options: { build: 'oval', dorsal: 'spiny', tail: 'round', pectoral: 'fan', skin: 'fine' }, pattern: 'bands', colors: { coat: '#f07818', dark: '#1d1a1c', light: '#ffab4d', fin: '#f07818', mark: '#f8f4ea', eyes: '#c9702a', lip: '#d9601a' } },
    angelfish: { label: 'Angelfish', about: 'Tall, flat and stately, with fins like sails.', size: 0.6, options: { build: 'tall', dorsal: 'mast', tail: 'streamers', skin: 'fine' }, pattern: 'bars', colors: { coat: '#dfe3dc', dark: '#24262c', light: '#f7f4e6', fin: '#cfd5d2', mark: '#e2b23c', eyes: '#d8452c', lip: '#c9b98e' } },
    puffer: { label: 'Puffer', about: 'A box with a beak, and a ball of thorns when it is cross.', size: 0.8, body: { tail: 0.8, fins: 0.95 }, options: { build: 'ball', dorsal: 'small', tail: 'round', pectoral: 'fan', face: 'beak', skin: 'bare' }, pattern: 'blotched', colors: { coat: '#c2a343', dark: '#5a4420', light: '#f6efdc', fin: '#d9b956', mark: '#e6cf7a', eyes: '#4aa79a', lip: '#d7bb74' } },
    koi: { label: 'Koi', about: 'A garden carp in white and red, with whiskers.', size: 2.1, options: { build: 'carp', dorsal: 'long', tail: 'forked', pectoral: 'fan', face: 'whiskers' }, pattern: 'koi', colors: { coat: '#dd4522', dark: '#26262c', light: '#f7f1e6', fin: '#f3ebe0', mark: '#f0b9a0', eyes: '#3a3230', lip: '#eed0bd' } },
    trout: { label: 'Rainbow trout', about: 'Speckled, with a red stripe, and made for running water.', size: 1.7, options: { build: 'sleek', dorsal: 'short', tail: 'square', face: 'lips', skin: 'fine' }, pattern: 'trout', colors: { coat: '#a9b7a5', dark: '#34443a', light: '#eeeadb', fin: '#9aa48a', mark: '#d9646a', eyes: '#d9b65a', lip: '#8d9a82' } },
    salmon: { label: 'Salmon', about: 'On its way home up the river: red, humped, and with a hook for a jaw.', size: 2.6, body: { tall: 1.14, mouth: 1.25 }, options: { build: 'sleek', dorsal: 'short', tail: 'square', face: 'hook', skin: 'fine' }, pattern: 'hood', colors: { coat: '#c9372c', dark: '#5c1f22', light: '#e89a7c', fin: '#a8302a', mark: '#5f7a4c', eyes: '#e0c25a', lip: '#4c6340' } },
    tuna: { label: 'Tuna', about: 'A torpedo with a sickle for a tail; it never stops.', size: 6, options: { build: 'spindle', dorsal: 'blades', tail: 'crescent', pectoral: 'sickle', skin: 'bare' }, pattern: 'twotone', colors: { coat: '#b9c7cf', dark: '#1f3a5f', light: '#eef0ea', fin: '#2d4560', mark: '#f2c331', eyes: '#e6d9a8', lip: '#5d7488' } },
    piranha: { label: 'Piranha', about: 'All jaw, with a red belly and a short temper.', size: 0.9, options: { build: 'deep', dorsal: 'short', tail: 'forked', face: 'teeth' }, pattern: 'belly', colors: { coat: '#6f7f88', dark: '#2b343c', light: '#c2cdd0', fin: '#4a545c', mark: '#d63a22', eyes: '#d8371f', lip: '#a33422' } },
    anglerfish: { label: 'Anglerfish', about: 'A mouth in the deep sea, and a lamp to fill it with.', size: 1.2, body: { fins: 0.9 }, options: { build: 'maw', dorsal: 'small', tail: 'round', face: 'lure', skin: 'bare' }, pattern: 'mottled', colors: { coat: '#4d3b3a', dark: '#231a1d', light: '#7d645a', fin: '#5b4542', mark: '#8f6d5c', eyes: '#cfe6df', mouth: '#5d1f2a', lip: '#6b4d48' } },
    discus: { label: 'Discus', about: 'Round and thin as a plate, painted in blue rivers.', size: 0.6, options: { build: 'disc', dorsal: 'rim', tail: 'square', skin: 'bare' }, pattern: 'rivulets', colors: { coat: '#d9702c', dark: '#5f2a1a', light: '#f3b55e', fin: '#c4562a', mark: '#3fb6c4', eyes: '#d62f1f', lip: '#e09a5a' } },
  },
  clips: CLIPS,
  wear: [...WEAR, ...swimwear('fish')],
  jawOpen: OPEN,
  fur: null,
  bare: ['feet'],
  fine: (_x, _y, z, k) => (z > (k.skel as SwimSkel).at[k.skel.index.Head].z ? 1.5 : 1),

  skeleton(t) {
    const s = shapeOf(t), sk = swimmer({ ...s.joints, fins: [] });
    if (t.options.build === 'ball') sk.bone('Puff', 'Body', [0, -0.01, 0.04 * t.body.long]);
    for (const f of s.fins) addFinTo(sk, f);
    return sk;
  },

  flesh(k) {
    const s = shapeOf(k.traits), { h, b, mouth: m } = s, f = k.flesh, o = k.traits.options, W = b.mouth.lip[0] * k.b('mouth') * k.b('wide'), T = b.mouth.lip[1] * (0.7 + 0.3 * k.b('mouth')), L = k.b('long');
    f.cell = 0.0112;
    f.tube({ part: 'trunk', bones: along(k), k: 0.03, keys: h.keys(14) });
    if (o.build === 'ball') f.ball({ part: 'belly', bone: 'Puff', at: [0, -0.012, 0.04 * L], r: [h.at(0.04).w * 1.015, h.at(0.04).up * 1.03, 0.19 * L], k: 0.05 });
    // the lips
    const [, ty, tz] = m.tip, slope = (m.tip[1] - m.corner[1]) / (m.tip[2] - m.corner[2]);
    const hook = o.face === 'hook', chin = (hook ? 0.012 : b.mouth.chin ?? 0) * L, bow = o.build === 'maw' ? 0.85 : 0.95;
    if (o.face !== 'beak') for (const g of [1, -1]) f.tube({ part: 'lip', bones: [g > 0 ? 'Head' : 'Jaw'], k: 0.01, keys: [-1, -0.6, 0, 0.6, 1].map((x) => { const z = tz - 0.004 + (g < 0 ? chin * (1 - 0.6 * x * x) : 0) - x * x * W * bow; return { p: [x * W, m.tip[1] + slope * (z - tz) + g * T * (g > 0 ? 1.05 : 0.95), z] as V3, r: T * (1 - 0.3 * x * x) * (g > 0 ? 1 : 0.95) }; }) });
    if (chin) f.ball({ part: 'trunk', bone: 'Jaw', at: [0, ty - T * 2.2, tz - W * 0.5 + chin * 0.5], r: [W * 1.05, T * 2.2, W * 0.75], k: 0.03 });
    // (a salmon's: the tip of the jaw bent up into the snout, and the snout down over it)
    if (hook) { f.tube({ part: 'lip', bones: ['Jaw'], k: 0.014, keys: [{ p: [0, ty - T * 1.6, tz - 0.03], r: 0.015 }, { p: [0, ty - T * 0.9, tz + 0.012], r: 0.015 }, { p: [0, ty + T * 1.1, tz + 0.026], r: 0.0095 }, { p: [0, ty + T * 2.4, tz + 0.02], r: 0.006 }] }); f.tube({ part: 'lip', bones: ['Head'], k: 0.02, keys: [{ p: [0, ty + T * 2.6, tz - 0.06], r: 0.02 }, { p: [0, ty + T * 1.6, tz - 0.014], r: 0.016 }, { p: [0, ty + T * 0.7, tz + 0.002], r: 0.01 }] }); }
    f.mouth({ corner: m.corner, tip: m.tip, open: m.open, gap: 0.006 });
    f.both(() => {
      // the gill's cover: a plate with a sharp edge behind, and the cheek ahead of it
      f.crease(s.gill, 0.011, 0.01, 'trunk');
      f.crease(s.gill.map(([x, y, z]) => [x, y, z + 0.024] as V3), 0.02, -0.006, 'trunk');
      const inner = s.gill.slice(1, 6).map(([x, y, z], i) => [x, y, z + 0.075 + 0.01 * Math.abs(i - 2)] as V3);
      f.crease(inner, 0.008, 0.004, 'trunk');
      // the brow, the socket
      const [ex, ey, ez] = s.eye, r = s.er;
      f.ball({ part: 'trunk', at: [ex * 0.93, ey, ez], r: [r * 0.95, r * 1.25, r * 1.3], k: 0.02 });
      f.dig({ cut: 'socket', at: [ex + r * 0.25, ey, ez + r * 0.05], r: r * 1.02, k: 0.006 });
      if (b.eye.lid > 20) f.tube({ part: 'trunk', bones: ['Head'], k: 0.012, keys: [{ p: [ex + r * 0.1, ey + r * 0.65, ez + r * 1.25], r: r * 0.24 }, { p: [ex + r * 0.55, ey + r * 1.0, ez + r * 0.3], r: r * 0.34 }, { p: [ex + r * 0.3, ey + r * 1.15, ez - r * 0.9], r: r * 0.22 }] });
      f.dig({ cut: 'nostril', at: s.nostril, r: 0.0062, k: 0.004 });
    });
    if (o.build === 'spindle') f.both(() => f.crease([h.on(-0.33 * L, 0), h.on(-0.385 * L, 0, 0.004), h.on(-0.43 * L, 0)], 0.012, -0.012));
    if (o.build === 'maw') for (let i = 0; i < 26; i++) { const z = lerp(0.24, -0.22, (i * 0.618) % 1) * L, a = -60 + ((i * 47) % 150), p = h.on(z, a), r = 0.009 + 0.011 * ((i * 0.37) % 1); f.both(() => f.ball({ part: 'trunk', at: p, r, k: 0.012 })); }
    f.finer('z', s.eye[2] - 0.04, h.nose + 0.03, 1.5);
  },

  paint(p, c, t) {
    const s = shapeOf(t), { h, b } = s, L = t.body.long, pat = t.pattern, q = finOf(p), mid = h.at(clamp(p.z, h.end, h.nose)), hi = (p.y - mid.y) / (p.y > mid.y ? mid.up : mid.down);
    if (q) return finPaint(p, q, c, t);
    // (what is dug out is painted by where it is, or its edge is as jagged as the triangles)
    p.cut = null;
    const under = (at: number, soft = 0.1) => 1 - edge(hi, at, soft), over = (at: number, soft = 0.1) => edge(hi, at, soft), wild = (noise(p.x, p.y, p.z, 0.07, t.seed) - 0.5) * 0.3;
    p.set(c.coat);
    if (pat === 'golden') p.mix(c.dark, 0.6 * over(0.62 + wild)).mix(c.light, 0.85 * under(-0.38 + wild, 0.14)).mix(c.light, 0.35 * under(0.0 + wild, 0.12));
    else if (pat === 'koi') {
      // red over the back in big plates, and ink spilt on it
      p.set(c.light).mix(c.coat, patches(p, 0.17, 0.62, t.seed + 2) * over(-0.35 + wild)).mix(c.dark, patches(p, 0.085, 0.24, t.seed + 5) * over(0.0 + wild) * (1 - edge(p.z / L, 0.17, 0.03)));
      if (p.z > 0.3 * L) p.mix(c.light, 0.9 * edge(p.z / L, 0.36 + wild * 0.2, 0.02));
    } else if (pat === 'bands') {
      p.mix(c.light, 0.55 * under(-0.45 + wild, 0.12)).mix(c.dark, 0.12 * over(0.7));
      bands(p, c, L);
    } else if (pat === 'bars') {
      p.mix(c.light, under(-0.2 + wild, 0.3) * 0.7).mix(c.mark, 0.85 * over(0.5 + wild * 0.6, 0.2) * edge(p.z, 0.04, 0.1));
      p.mix(c.dark, bars(p.z / L, p.y));
    } else if (pat === 'trout') {
      p.mix(c.light, under(-0.42 + wild * 0.5, 0.12)).mix(c.dark, 0.72 * over(0.42 + wild * 0.6, 0.12)).mix(c.mark, 0.82 * (1 - edge(Math.abs(hi - 0.03 + wild * 0.5), 0.2, 0.08)));
      p.mix(c.dark, 0.95 * spots(p, 0.042, 0.24, t.seed) * over(-0.12, 0.05));
    } else if (pat === 'hood') {
      p.mix(c.dark, 0.6 * over(0.5 + wild)).mix(c.light, 0.6 * under(-0.62 + wild)).mix(c.dark, 0.75 * spots(p, 0.05, 0.2, t.seed) * over(0.1, 0.05));
      const g = b.gill * L - 0.03 * (1 - hi * hi);
      p.mix(c.mark, edge(p.z + 0.04 * wild, g, 0.012)).mix(c.light, 0.75 * edge(p.z, g + 0.02, 0.02) * under(-0.35 + 0.4 * wild));
    } else if (pat === 'twotone') {
      const line = 0.3 + 0.12 * Math.sin((p.z / L) * 7) + wild * 0.3;
      p.mix(c.light, under(-0.15, 0.3)).mix(c.dark, over(line, 0.07)).mix([0.45, 0.6, 0.72], 0.6 * over(line - 0.14, 0.05) * under(line, 0.05));
      p.mix(c.dark, 0.2 * stripes(p, p.z, 0.036, 0.22, 0.2, t.seed) * under(line - 0.16, 0.05) * over(-0.75, 0.2));
    } else if (pat === 'belly') p.mix(c.light, 0.4 * spots(p, 0.026, 0.3, t.seed)).mix(c.dark, 0.75 * over(0.4 + wild)).mix(c.mark, under(-0.22 + wild * 0.8 + 0.5 * smoothstep(0.05, 0.3, p.z), 0.12));
    else if (pat === 'blotched') {
      const line = -0.1 + wild * 0.4;
      p.mix(c.mark, 0.5 * under(0.25 + wild)).mix(c.dark, 0.85 * spots(p, 0.095, 0.33, t.seed) * over(line, 0.05)).mix(c.dark, 0.35 * over(0.75 + wild)).mix(c.light, under(line, 0.05));
      p.mix(c.dark, 0.5 * spots(p, 0.04, 0.2, t.seed + 4) * over(line, 0.05));
    } else if (pat === 'mottled') p.mix(c.light, 0.55 * patches(p, 0.09, 0.32, t.seed)).mix(c.dark, 0.7 * patches(p, 0.07, 0.36, t.seed + 3)).mix(c.dark, 0.5 * over(0.5 + wild)).mix(c.mark, 0.7 * spots(p, 0.075, 0.13, t.seed));
    else if (pat === 'rivulets') {
      p.mix(c.light, 0.6 * under(-0.2 + wild)).mix(c.dark, 0.5 * bars2(p.z / L));
      const v = p.y + 0.028 * Math.sin(p.z * 26) + 0.02 * Math.sin(p.z * 57 + p.y * 24) + 0.3 * p.z * p.z * Math.sign(p.y) * 2, w = Math.abs((((v / 0.038) % 1) + 1) % 1 - 0.5) * 2;
      p.mix(c.mark, (1 - edge(w, 0.36 + 0.5 * wild, 0.16)) * (0.55 + 0.45 * edge(Math.abs(hi), 0.12, 0.2)));
    }
    // the scales, the line along its side
    const skin = t.options.skin, face = p.z > b.gill * L + 0.01 - 0.5 * Math.max(0, Math.abs(hi) - 0.55) * 0.12, tone = p.c[0] * 0.3 + p.c[1] * 0.6 + p.c[2] * 0.1;
    if (skin !== 'bare' && !face && p.part !== 'lip') {
      const e = scales(p, skin === 'fine' ? 0.026 : 0.042), m = skin === 'fine' ? 0.5 : 1;
      p.tone(1 - 0.38 * m * e.line * (tone > 0.75 ? 0.55 : 1)).tone(1 - 0.12 * m * e.shade).mix([1, 0.98, 0.9], 0.26 * m * e.lit * (0.5 + 0.5 * e.id));
    }
    if (skin !== 'bare' || pat === 'twotone') if (!face) p.tone(1 - 0.4 * lateral(p, (z) => { const a = h.at(z); return a.y + a.up * 0.16 + 0.1 * Math.max(0, z) * a.up * 3; }, 0.0035));
    // the gill's edge, as a pen would have it
    const gl = Math.abs(p.z - s.gill[3][2] - 0.04 * L) < 0.09 * L ? p.from(s.gill, true) : 1;
    p.tone(1 - 0.72 * (1 - edge(gl, 0.0055, 0.004)));
    if (p.part === 'lip') p.set(c.lip);
    p.mix(c.mouth, inMouth(p, s.mouth)).tone(1 - 0.85 * Math.max(p.near(s.nostril, 0.011, 0.3), p.near([-s.nostril[0], s.nostril[1], s.nostril[2]], 0.011, 0.3)));
  },

  parts(k) {
    const s = shapeOf(k.traits), { h, b, mouth: m } = s, o = k.traits.options, L = k.b('long'), head = k.on('Head');
    k.eye({ at: s.eye, r: s.er, dir: o.build === 'maw' ? [0.75, 0.5, 0.75] : [1, 0.06, 0.34], iris: o.face === 'lure' ? 0.5 : 0.78, pupil: o.face === 'lure' ? 0.3 : 0.62, lid: b.eye.lid, slant: b.eye.slant ?? 0, rim: 0.16 });
    for (const f of s.fins) if (f.name !== 'Lure') drawFin(k, f.name);
    const W = b.mouth.lip[0] * k.b('mouth') * k.b('wide'), T = b.mouth.lip[1], [, ty, tz] = m.tip;
    if (o.face === 'beak') for (const [bone, g] of [['Head', 1], ['Jaw', -1]] as const) k.bead('beak', [0, ty + g * 0.015, tz - 0.012], [W * 0.92, 0.021, 0.036], k.on(bone), { rows: 8, cols: 16, warp: (q) => { q.y = q.y * g < -0.35 ? -0.35 * g : q.y; if (Math.abs(q.x) < 0.09 && q.z > 0) q.z -= 0.16; } });
    if (o.face === 'teeth') {
      const slope = (m.tip[1] - m.corner[1]) / (m.tip[2] - m.corner[2]), line = (g: number, out: number): V3[] => [0.1, 0.6, 1.02].map((x) => { const z = tz + out - x * x * W; return [x * W, ty + slope * (z - tz) + g * T * 0.5, z]; });
      k.teeth(line(-1, 0.02), 6, (f) => 0.034 * (1 - 0.35 * f), [0.08, 1, 0.05], 'Jaw');
      k.teeth(line(1, 0.002), 6, (f) => 0.026 * (1 - 0.35 * f), [0.05, -1, 0.05], 'Head');
    }
    if (o.face === 'lure') {
      const slope = (m.tip[1] - m.corner[1]) / (m.tip[2] - m.corner[2]), line = (g: number, out: number): V3[] => [0.08, 0.62, 1.02].map((x) => { const z = tz + out - x * x * W * 0.85; return [x * W, ty + slope * (z - tz) + g * T * 0.6, z]; });
      for (const [g, bone, n] of [[-1, 'Jaw', 7], [1, 'Head', 6]] as const) { const at = curve(line(g, g < 0 ? 0.026 : 0.0).map((p) => new Vector3(...p))); k.sides((sd) => { for (let i = 0; i < n; i++) { const f = (i + 0.35) / n, q = at(f), l = (0.074 + 0.036 * Math.sin(i * 2.4 + g)) * (1 - 0.5 * f); q.x *= sd; k.spike('tooth', [[q.x, q.y + g * 0.014, q.z], [q.x * 1.06, q.y - g * l * 0.5, q.z + 0.012], [q.x * 1.02, q.y - g * l, q.z + 0.002]], 0.0088 * (1 - 0.35 * f), k.on(bone), { steps: 5, cols: 6 }); } }); }
      const F = k.skel as SwimSkel, rod = [1, 2, 3, 4, 5].map((i) => k.j(i > 1 ? `Lure${i}` : 'Lure')), end = F.fins.find((f) => f.name === 'Lure')!.lines[4][0], skin = k.chain(['Head', 'Lure', 'Lure2', 'Lure3', 'Lure4', 'Lure5']);
      k.spike('rod', [...rod, end], 0.0105, skin, { tip: 0.5, steps: 18, cols: 8 });
      k.bead('glow', [end[0], end[1] - 0.016, end[2] + 0.004], [0.033, 0.039, 0.033], k.on('Lure5'));
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; k.spike('rod', [[end[0] + 0.006 * Math.cos(a), end[1] - 0.05, end[2] + 0.006 * Math.sin(a)], [end[0] + 0.012 * Math.cos(a), end[1] - 0.075, end[2] + 0.012 * Math.sin(a)], [end[0] + 0.03 * Math.cos(a), end[1] - 0.098, end[2] + 0.03 * Math.sin(a)]], 0.0045, k.on('Lure5'), { steps: 4, cols: 5 }); }
    }
    if (o.face === 'whiskers') k.sides((g) => { k.spike('whisker', [[g * W * 0.95, ty - 0.004, tz - W * 0.8], [g * W * 1.5, ty - 0.034, tz - W * 0.6], [g * W * 1.75, ty - 0.066, tz - W * 1.2]], 0.0056, head, { steps: 7, cols: 6 }); k.spike('whisker', [[g * W * 0.7, ty + 0.008, tz - W * 0.35], [g * W * 1.15, ty - 0.004, tz + 0.006], [g * W * 1.4, ty - 0.03, tz + 0.012]], 0.004, head, { steps: 6, cols: 6 }); });
    if (o.build === 'spindle') for (const [g, n] of [[1, 8], [-1, 7]] as const) for (let i = 0; i < n; i++) { const z = lerp(-0.16, -0.385, i / (n - 1)) * L, p = g > 0 ? h.top(z, -0.004) : h.low(z, -0.004), l = 0.03 - 0.0012 * i; k.spike('finlet', [p, [0, p[1] + g * l * 0.7, p[2] - l * 0.6], [0, p[1] + g * l * 0.75, p[2] - l * 1.4]], 0.009, k.skinAt, { flat: 0.4, steps: 4, cols: 6 }); }
    if (o.build === 'ball') {
      // short thorns that lie in the skin, and stand when it is blown up
      for (let i = 0; i < 150; i++) { const z = lerp(0.2, -0.13, ((i * 0.61803) % 1)) * L, a = -88 + ((i * 137.5) % 176), g = i % 2 ? 1 : -1, w = h.on(z, a), x = k.flesh.onto([w[0] * g, w[1], w[2]]); if (a > 10 && z > 0.13 * L) continue; k.spike('thorn', [x.p.clone().addScaledVector(x.n, -0.004), x.p.clone().addScaledVector(x.n, 0.011).add(x.n.clone().set(0, 0, -0.004)), x.p.clone().addScaledVector(x.n, 0.022).add(x.n.clone().set(0, 0, -0.014))], 0.005, k.skinAt(x.p), { steps: 3, cols: 5 }); }
    }
    places(k, h, { hat: lerp(s.eye[2], b.gill * L, 0.5), collar: b.gill * L + 0.02, girth: (o.build === 'ball' ? -0.05 : b.gill - 0.13) * L, saddle: (o.dorsal === 'small' ? 0.02 : b.gill) * L, tail: lerp(h.end, b.tail[0] * L, 0.35) });
    // (a hat for a head as broad as a puffer's would be a tub)
    k.anchors.hat.r = Math.min(k.anchors.hat.r, 0.108);
  },
  channels: { beak: { kind: 'plastic', color: '#efe6c8' }, rod: { kind: 'skin', color: 'lip' }, glow: { kind: 'glow', color: 'glow' }, whisker: { kind: 'skin', color: 'lip' }, finlet: { kind: 'plastic', color: 'mark' }, thorn: { kind: 'plastic', color: '#efe3bd' } },
});


/** Three white bands with inked edges, the middle one with a bulge forward. */
function bands(p: Spot, c: Record<string, RGB>, L: number): void {
  const z = p.z / L, y = p.y, at: [number, number][] = [[0.155 + 0.5 * y * y - 0.02 * Math.cos(y * 20), 0.034], [-0.055 + 0.055 * Math.exp(-((y / 0.07) ** 2)) - 0.3 * y * y, 0.036 + 0.01 * Math.exp(-((y / 0.06) ** 2))], [-0.3, 0.024]];
  for (const [m, w] of at) { const d = Math.abs(z - m) - w; p.mix(c.dark, 1 - edge(d, 0.0135, 0.004)).mix(c.mark, 1 - edge(d, 0, 0.004)); }
}
/** The dark bars of an angelfish: through the eye, over the middle, over the back of it and the root of the tail. */
const bars = (z: number, y: number): number => Math.max(...([[0.2 + 0.04 * y, 0.013], [0.055 - 0.1 * y * Math.sign(y), 0.02], [-0.105 - 0.1 * y * Math.sign(y), 0.032], [-0.262, 0.014]] as const).map(([m, w]) => 1 - edge(Math.abs(z - m), w + 0.004 * Math.sin(y * 40), 0.008)));
const bars2 = (z: number): number => Math.max(...[0.205, 0.09, 0.0, -0.09, -0.18, -0.285].map((m) => 1 - edge(Math.abs(z - m), 0.014, 0.02)));

function finPaint(p: Spot, q: NonNullable<ReturnType<typeof finOf>>, c: Record<string, RGB>, t: Traits): void {
  const pat = t.pattern, L = t.body.long, tail = q.name === 'TailFin', rim = (w: number) => edge(q.v + 0.02 * Math.sin(q.f * 40), 1 - w, 0.05);
  p.set(c.coat).mix(c.fin, edge(q.v, 0.16 + 0.1 * noise(p.x, p.y, p.z, 0.05, t.seed), 0.16));
  if (pat === 'golden') p.mix(c.light, 0.75 * edge(q.v, 0.6, 0.35)), rayed(p, q, c.dark, 0.6);
  else if (pat === 'koi') p.set(c.light).mix(c.fin, edge(q.v, 0.3, 0.3)).mix(c.coat, 0.9 * (1 - edge(q.v, 0.35, 0.25)) * (q.name === 'Dorsal' || tail ? 1 : 0)).mix(c.dark, 0.85 * edge(noise(p.x, p.y, p.z, 0.05, t.seed), 0.66, 0.05) * (1 - edge(q.v, 0.6, 0.2))), rayed(p, q, c.dark, 0.35);
  else if (pat === 'bands') { rayed(p, q, c.dark, 0.22); if (q.name === 'Dorsal' || q.name === 'Anal') bands(p, c, L); if (tail) p.mix(c.mark, 0); p.mix(c.dark, rim(0.2)).mix(c.mark, 0.8 * edge(q.v, 0.955, 0.02) * (tail ? 1 : 0)); }
  else if (pat === 'bars') { p.mix(c.light, 0.3 * edge(q.v, 0.5, 0.4)); if (q.name !== 'Pectoral' && !tail) p.mix(c.dark, 0.95 * bars((p.z + (q.name === 'Pelvic' ? 0 : 0.42 * q.v * q.v)) / L, 0.1)); if (tail) p.mix(c.dark, 0.7 * stripes(p, p.z, 0.05, 0.35, 0.3, 2)); rayed(p, q, c.dark, 0.5); }
  else if (pat === 'trout') { rayed(p, q, c.dark, 0.5); if (tail || q.name === 'Dorsal' || q.name === 'Adipose') p.mix(c.dark, 0.95 * spots(p, 0.036, 0.26, t.seed)); else p.mix(c.mark, 0.45 * (1 - edge(q.v, 0.8, 0.1))).mix(c.light, 0.9 * (1 - edge(q.f, 0.08, 0.05))); }
  else if (pat === 'twotone') { p.set(c.fin); if (q.name === 'Sickle' || q.name === 'Anal') p.mix(c.mark, 0.95 * edge(q.v, 0.35, 0.3)); rayed(p, q, c.dark, 0.4); }
  else if (pat === 'belly') { p.set(c.fin); if (q.name === 'Pectoral' || q.name === 'Pelvic' || q.name === 'Anal') p.mix(c.mark, 0.92 * (1 - edge(q.v, 0.75, 0.15))); if (tail) p.mix(c.light, 0.5 * (1 - edge(Math.abs(q.v - 0.55), 0.18, 0.08))); rayed(p, q, c.dark, 0.55); p.mix(c.dark, 0.85 * rim(0.2)); }
  else if (pat === 'blotched') p.set(c.fin).mix(c.mark, 0.5 * edge(q.v, 0.5, 0.3)), rayed(p, q, c.dark, 0.55), p.mix(c.dark, tail ? 0.6 * rim(0.22) : 0);
  else if (pat === 'mottled') rayed(p, q, c.light, 0.6), p.mix(c.dark, 0.6 * rim(0.25));
  else if (pat === 'rivulets') { rayed(p, q, c.dark, 0.45); if (q.name === 'Dorsal' || q.name === 'Anal') p.mix(c.dark, 0.6 * (1 - edge(q.v, 0.32, 0.1))).mix(c.mark, 0.95 * (1 - edge(Math.abs(q.v - 0.62), 0.09, 0.05))); p.mix(c.mark, tail ? 0.8 * (1 - edge(Math.abs(Math.sin(q.v * 16)), 0.4, 0.2)) : 0).mix(c.dark, 0.7 * rim(0.12)); }
}
