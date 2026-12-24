import { Matrix4, Vector3 } from 'three';
import { bow, clip, float, fold, leap, plunge, scull } from '../clips/swimmer';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { sweep } from '../../core/builder';
import { box, cyl, lathe } from '../../core/prims';
import { curve, Kit } from '../kit';
import { edge, noise, spots, stripes, strokes } from '../paint';
import { blinks, hold, keys, ramp, wave } from '../pose';
import type { V3, YZ } from '../skel';
import { addFin, along, arm, at3, blade, Fin, flank, fleshFin, Hull, inMouth, keel, lay, Mouth, moveFin, moveFins, patch, places, rig, Station, stud, SwimJoints, SwimSkel, swimmer, SwimStyle, swimwear, undulate } from '../swimmers';
import { AnimalClip, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

/** What a build of shark is measured by, in units, before the sliders. */
interface Build {
  st: Station[];
  head: number;
  chest: number;
  back: number;
  tail: number[];
  eye: { z: number; round: number; r: number; lid: number; slant: number };
  /** Its corner and its front, [y, z], and how it is bowed on the way. */
  mouth: { corner: YZ; tip: YZ; sag: number };
  /** The gills: from where back to where. */
  gills: [number, number];
  /** Its fins: how high the one on the back is, how long the arms are, how far apart their edges, how high the tail goes up and down. */
  dorsal: number;
  arms: number;
  wide: number;
  tooth: number;
  style?: Partial<SwimStyle>;
}
const S = (z: number, w: number, up: number, down = up, y = 0): Station => ({ z, w, up, down, y });
const BUILDS: Record<string, Build> = {
  white: {
    st: [S(0.475, 0.014, 0.014, 0.013, 0.004), S(0.43, 0.044, 0.038, 0.032, 0.003), S(0.34, 0.09, 0.078, 0.07), S(0.21, 0.124, 0.118, 0.116), S(0.04, 0.134, 0.134, 0.134), S(-0.1, 0.108, 0.112, 0.108), S(-0.23, 0.064, 0.069, 0.062), S(-0.33, 0.033, 0.037, 0.033), S(-0.39, 0.026, 0.025, 0.024)],
    head: 0.19, chest: 0.09, back: -0.1, tail: [-0.2, -0.29, -0.355], eye: { z: 0.352, round: 20, r: 0.023, lid: 26, slant: 12 },
    mouth: { corner: [-0.03, 0.27], tip: [-0.046, 0.392], sag: -0.008 }, gills: [0.2, 0.135], dorsal: 1, arms: 1, wide: 1, tooth: 1,
  },
  hammer: {
    st: [S(0.42, 0.05, 0.02, 0.02, 0.012), S(0.38, 0.062, 0.036, 0.034, 0.008), S(0.29, 0.076, 0.066, 0.062), S(0.18, 0.1, 0.105, 0.096), S(0.03, 0.106, 0.122, 0.112), S(-0.1, 0.088, 0.1, 0.09), S(-0.23, 0.052, 0.062, 0.055), S(-0.33, 0.028, 0.035, 0.031), S(-0.39, 0.02, 0.025, 0.022)],
    head: 0.21, chest: 0.09, back: -0.1, tail: [-0.2, -0.29, -0.355], eye: { z: 0.4, round: 0, r: 0.025, lid: 24, slant: 0 },
    mouth: { corner: [-0.022, 0.255], tip: [-0.04, 0.335], sag: -0.006 }, gills: [0.205, 0.14], dorsal: 1.45, arms: 0.85, wide: 0.9, tooth: 0.75,
  },
  tiger: {
    st: [S(0.44, 0.052, 0.034, 0.03, 0.004), S(0.4, 0.083, 0.057, 0.052, 0.002), S(0.31, 0.114, 0.092, 0.09), S(0.19, 0.13, 0.122, 0.122), S(0.03, 0.124, 0.128, 0.13), S(-0.1, 0.092, 0.1, 0.094), S(-0.23, 0.05, 0.06, 0.052), S(-0.33, 0.026, 0.035, 0.029), S(-0.39, 0.019, 0.026, 0.022)],
    head: 0.18, chest: 0.08, back: -0.1, tail: [-0.2, -0.29, -0.355], eye: { z: 0.36, round: 22, r: 0.026, lid: 24, slant: 8 },
    mouth: { corner: [-0.034, 0.262], tip: [-0.05, 0.408], sag: -0.01 }, gills: [0.185, 0.115], dorsal: 0.95, arms: 0.98, wide: 1.05, tooth: 0.9,
  },
  whale: {
    st: [S(0.44, 0.15, 0.036, 0.036, -0.002), S(0.4, 0.174, 0.062, 0.062), S(0.3, 0.172, 0.096, 0.096), S(0.16, 0.16, 0.128, 0.124), S(0.0, 0.142, 0.138, 0.13), S(-0.12, 0.106, 0.11, 0.1), S(-0.24, 0.06, 0.066, 0.056), S(-0.34, 0.03, 0.037, 0.032), S(-0.4, 0.021, 0.027, 0.024)],
    head: 0.17, chest: 0.07, back: -0.1, tail: [-0.2, -0.29, -0.36], eye: { z: 0.375, round: -4, r: 0.017, lid: 14, slant: -6 },
    mouth: { corner: [-0.012, 0.36], tip: [-0.008, 0.48], sag: 0.004 }, gills: [0.2, 0.1], dorsal: 0.85, arms: 1.05, wide: 1.1, tooth: 0,
    style: { much: 0.085, from: 0.4, bank: 10 },
  },
  blue: {
    st: [S(0.485, 0.013, 0.012, 0.011, 0.004), S(0.44, 0.036, 0.029, 0.025, 0.003), S(0.34, 0.063, 0.055, 0.05), S(0.21, 0.08, 0.08, 0.078), S(0.04, 0.084, 0.09, 0.09), S(-0.11, 0.068, 0.076, 0.072), S(-0.24, 0.042, 0.049, 0.044), S(-0.34, 0.023, 0.029, 0.026), S(-0.4, 0.016, 0.022, 0.02)],
    head: 0.2, chest: 0.09, back: -0.1, tail: [-0.2, -0.29, -0.36], eye: { z: 0.365, round: 16, r: 0.024, lid: 10, slant: 0 },
    mouth: { corner: [-0.02, 0.292], tip: [-0.036, 0.385], sag: -0.005 }, gills: [0.205, 0.15], dorsal: 0.68, arms: 1.35, wide: 0.85, tooth: 0.75,
    style: { much: 0.115, from: 0.3, head: 0.14 },
  },
  reef: {
    st: [S(0.455, 0.022, 0.018, 0.017, 0.004), S(0.41, 0.05, 0.041, 0.036, 0.002), S(0.32, 0.083, 0.074, 0.068), S(0.19, 0.105, 0.106, 0.104), S(0.03, 0.107, 0.115, 0.112), S(-0.1, 0.086, 0.096, 0.09), S(-0.23, 0.05, 0.06, 0.053), S(-0.33, 0.027, 0.035, 0.03), S(-0.39, 0.02, 0.026, 0.023)],
    head: 0.18, chest: 0.08, back: -0.1, tail: [-0.2, -0.29, -0.355], eye: { z: 0.345, round: 18, r: 0.027, lid: 14, slant: 2 },
    mouth: { corner: [-0.028, 0.27], tip: [-0.044, 0.378], sag: -0.006 }, gills: [0.19, 0.13], dorsal: 1, arms: 1, wide: 0.95, tooth: 0.7,
    style: { much: 0.11, from: 0.35 },
  },
  mega: {
    st: [S(0.445, 0.04, 0.034, 0.03, 0.006), S(0.41, 0.084, 0.066, 0.058, 0.004), S(0.32, 0.138, 0.112, 0.108), S(0.2, 0.165, 0.152, 0.158), S(0.04, 0.166, 0.16, 0.166), S(-0.1, 0.132, 0.132, 0.13), S(-0.23, 0.078, 0.081, 0.074), S(-0.33, 0.04, 0.043, 0.039), S(-0.39, 0.03, 0.029, 0.028)],
    head: 0.16, chest: 0.07, back: -0.11, tail: [-0.21, -0.3, -0.36], eye: { z: 0.348, round: 24, r: 0.0225, lid: 40, slant: 26 },
    mouth: { corner: [-0.036, 0.225], tip: [-0.056, 0.408], sag: -0.012 }, gills: [0.165, 0.09], dorsal: 0.95, arms: 1.1, wide: 1.15, tooth: 1.35,
    style: { bank: 12 },
  },
};
const OPEN = 11, FINS = ['Dorsal', 'Second', 'Anal', 'Pectoral', 'Pelvic', 'TailUp', 'TailLow'];

interface Shape { b: Build; h: Hull; eye: V3; er: number; mouth: Mouth; gills: V3[][]; nostril: V3; fins: Fin[]; joints: SwimJoints; hammer: number }
const MADE = new WeakMap<Traits, Shape>();
function shapeOf(t: Traits): Shape {
  // (kept for every animal: the paint asks for it at every point)
  const had = MADE.get(t);
  if (had) return had;
  const b = BUILDS[t.options.build] ?? BUILDS.white, { long, bulk, head, snout, jaw } = t.body, k = head * (1 + 0.1 * t.toon), big = (z: number) => lerp(1, k, smoothstep(b.head - 0.08, b.head + 0.08, z));
  // (the snout is what lies ahead of the eye)
  const Z = (z: number) => (z > b.eye.z ? b.eye.z + (z - b.eye.z) * snout : z) * long;
  const h = new Hull(b.st.map((s) => ({ z: Z(s.z), y: s.y ?? 0, w: s.w * bulk * big(s.z), up: s.up * bulk * big(s.z), down: (s.down ?? s.up) * bulk * big(s.z) })));
  const er = b.eye.r * t.body.eyes * (1 + 0.15 * t.toon) * Math.sqrt(k), hammer = t.options.build === 'hammer' ? 0.215 * k : 0, eye: V3 = hammer ? [hammer - er * 0.25, 0.012, Z(b.eye.z) + 0.012] : h.on(Z(b.eye.z), b.eye.round, -er * 0.45);
  const m = b.mouth, mouth: Mouth = { corner: [0, m.corner[0] * bulk * k, Z(m.tip[1]) - (Z(m.tip[1]) - Z(m.corner[1])) * jaw], tip: [0, m.tip[0] * bulk * k, Z(m.tip[1])], open: OPEN, gap: 0.007, sag: m.sag * k };
  const n = 5, gills = Array.from({ length: n }, (_, i) => { const z = lerp(b.gills[0], b.gills[1], i / (n - 1)) * long, tall = 1 - 0.12 * Math.abs(i - 1.5); return [34, 14, -8, -30].map((r, j) => h.on(z - [0, 0.008, 0.008, -0.002][j], (r - 4) * tall)); });
  const s: Shape = { b, h, eye, er, mouth, gills, nostril: hammer ? [hammer * 0.72, 0.004, Z(0.41) + 0.02] : h.on(lerp(h.nose, eye[2], 0.35), -28), fins: [], joints: null!, hammer };
  s.fins = finsOf(t, s);
  s.joints = { hull: h, head: Z(b.head), chest: [Z(b.chest)], back: [Z(b.back)], tail: b.tail.map(Z), jaw: [mouth.corner[1] + 0.006, mouth.corner[2] - 0.008], eye, style: { much: 0.1, from: 0.42, head: 0.1, arms: 0.14, armRate: 0.4, soft: 0.2, bank: 16, gape: 4, ...b.style } };
  MADE.set(t, s);
  return s;
}
/** Its fins, all of flesh: each by the line of its middle and how wide it is there. */
function finsOf(t: Traits, s: Shape): Fin[] {
  const { h, b } = s, L = t.body.long, F = t.body.fins, T = t.body.tail, D = b.dorsal * F, A = b.arms * F, W = b.wide, e = h.end, y = h.at(e).y, o = (name: string, low: boolean, z0: number, z1: number, back: number, high: number, tip: number, bow = 0.5): Fin => keel(h, name, name === 'Dorsal' ? 'Body' : 'Tail1', z0 * L, z1 * L, [[back, high], [back + tip, high * 0.985]], { low, chains: 1, sink: 0.02, mid: [[back * bow, high * 0.55], [(z0 - z1) * L * 0.72 + back * 0.28, high * 0.5]] });
  const out = [
    o('Dorsal', false, 0.075, -0.075, 0.135 * D, 0.168 * D, 0.02), o('Second', false, -0.235, -0.27, 0.045 * F, 0.034 * F, 0.012), o('Anal', true, -0.225, -0.262, 0.048 * F, 0.036 * F, 0.012),
    arm(h, 'Pectoral', 'Chest', { z0: (b.gills[1] + 0.012) * L, r0: -30, z1: (b.gills[1] - 0.09) * L, r1: -36, sink: 0.03 }, [[0.235 * A, -0.082 * A, -0.128 * A], [0.232 * A, -0.084 * A, -0.15 * A]], { mid: [[0.12 * A, -0.03 * A, 0.01 * W], [0.1 * A, -0.036 * A, -0.075 * W]], joints: 3 }),
    arm(h, 'Pelvic', 'Loin', { z0: -0.12 * L, r0: -50, z1: -0.17 * L, r1: -54, sink: 0.02 }, [[0.05 * F, -0.045 * F, -0.052 * F], [0.048 * F, -0.045 * F, -0.066 * F]], { role: 'belly' }),
  ];
  const k = t.options.tail, lead: V3 = [0, 0.55, 0.85];
  if (k === 'sickle') out.push(blade('TailUp', 'Tail3', 'tail', [[0, y + 0.004, e + 0.03], [0, y + 0.075 * T, e - 0.045 * T], [0, y + 0.16 * T, e - 0.105 * T], [0, y + 0.228 * T, e - 0.155 * T]], [0.056, 0.104 * T, 0.066 * T, 0.012], { ahead: lead, joints: 2 }), blade('TailLow', 'Tail3', 'tail', [[0, y - 0.004, e + 0.03], [0, y - 0.06 * T, e - 0.036 * T], [0, y - 0.125 * T, e - 0.08 * T], [0, y - 0.178 * T, e - 0.122 * T]], [0.056, 0.094 * T, 0.056 * T, 0.012], { ahead: [0, -0.55, 0.85], joints: 2 }));
  else if (k === 'whip') out.push(blade('TailUp', 'Tail3', 'tail', [[0, y + 0.004, e + 0.03], [0, y + 0.085 * T, e - 0.055 * T], [0, y + 0.2 * T, e - 0.2 * T], [0, y + 0.29 * T, e - 0.4 * T], [0, y + 0.31 * T, e - 0.62 * T], [0, y + 0.275 * T, e - 0.8 * T]], [0.056, 0.1, 0.088, 0.066, 0.046, 0.014], { ahead: [0, 0.8, 0.6], joints: 5 }), blade('TailLow', 'Tail3', 'tail', [[0, y - 0.004, e + 0.03], [0, y - 0.05, e - 0.03], [0, y - 0.115, e - 0.075]], [0.056, 0.07, 0.013], { ahead: [0, -0.55, 0.85], joints: 1 }));
  else out.push(blade('TailUp', 'Tail3', 'tail', [[0, y + 0.004, e + 0.03], [0, y + 0.07 * T, e - 0.055 * T], [0, y + 0.15 * T, e - 0.14 * T], [0, y + 0.205 * T, e - 0.21 * T], [0, y + 0.235 * T, e - 0.27 * T]], [0.056, 0.106 * T, 0.078 * T, 0.056 * T, 0.018 * T], { ahead: lead, joints: 2 }), blade('TailLow', 'Tail3', 'tail', [[0, y - 0.004, e + 0.03], [0, y - 0.05 * T, e - 0.03 * T], [0, y - 0.118 * T, e - 0.082 * T]], [0.056, 0.084 * T, 0.013], { ahead: [0, -0.55, 0.85], joints: 2 }));
  return out;
}
/** Where the lips are at a place along the mouth: on the skin, `inside` of the way in from it. */
function lip(s: Shape, z: number, g: number, inside: number): V3 {
  const { corner: c, tip: p, sag = 0 } = s.mouth, l = Math.hypot(p[1] - c[1], p[2] - c[2]) * 1.6, u = clamp((z - c[2]) / l, 0, 1), y = lerp(c[1], p[1], (z - c[2]) / (p[2] - c[2])) - sag * 4 * u * (1 - u) + g * (0.004 + (z - c[2]) * Math.tan((OPEN * Math.PI) / 360)), e = s.h.at(z), v = clamp((y - e.y) / (y > e.y ? e.up : e.down), -0.98, 0.98);
  return [e.w * Math.sqrt(1 - v * v) * (1 - inside), y, z];
}

const CLIPS: Record<string, AnimalClip | null> = {
  // (its arms are stiff: a shark cannot swim backward)
  SwimBack: null,
  // it has no voice: it rounds its back, lets its arms hang, throws the jaw open and snaps
  Call: clip('Gape and snap', 'voice', 2.4, false, (p, t, u, a) => {
    const k = hold(t, 0.1, 0.6, 1.7, 2.3), snap = (at: number) => hold(t, at - 0.07, at, at + 0.03, at + 0.2), s = Math.max(snap(1.02), snap(1.46));
    p.spine({ arch: -16 * k }).head({ up: 20 * k - 9 * s });
    p.jaw(44 * k * (1 - s));
    moveFins(p, 'arm', { flap: -24 * k, curl: -8 * k });
    undulate(p, u * 3, { much: 0.7 * k, head: 0.4, stride: a.gaits.swim.stride });
    p.z += 0.03 * s;
    p.blink(0.5 * s);
  }, { marks: { call: 0.6, snap: 1.02 } }),
  Prowl: clip('Prowl', 'fight', 'swim', true, (p, t, u, a) => {
    // slowly, head low, swinging from side to side with everything (`t` goes over both beats, `u` over one)
    p.up -= 5;
    undulate(p, u, { much: 0.95, head: 0.42, from: 0.2, stride: a.gaits.swim.stride });
    p.head({ up: -5, left: 13 * wave(t - 0.08) }).look(9 * wave(t - 0.02));
    p.left += 7 * wave(t + 0.08);
    p.roll -= 6 * wave(t + 0.02);
    p.y += 0.012 * wave(t + 0.3);
    moveFins(p, 'arm', { flap: -9 + 3 * wave(u) });
    p.jaw(5 + 3 * wave(t));
    p.blink(0.22);
  }, { strides: 2, speed: 0.5 }),
  BiteShake: clip('Bite and shake', 'fight', 2.8, false, (p, t, _u, a) => {
    const w = hold(t, 0, 0.28, 0.32, 0.46), s = keys(t, [[0.32, 0], [0.5, 1], [1.9, 0.8], [2.2, 0.3], [2.8, 0]]), q = hold(t, 0.58, 0.72, 1.6, 1.88), at = (t - 0.58) * 2.7;
    p.z += -0.1 * w + 0.3 * s;
    p.up += -6 * w + 9 * hold(t, 0.34, 0.46, 0.54, 0.7) - 10 * q + 24 * hold(t, 1.86, 2.02, 2.12, 2.45);
    bow(p, 32 * w);
    // the head tears one way while the tail beats the other
    p.head({ left: 30 * q * wave(at), tilt: 13 * q * wave(at + 0.1), up: 14 * hold(t, 0.34, 0.44, 0.48, 0.58) + 12 * hold(t, 1.9, 2.04, 2.14, 2.4) });
    p.left += 13 * q * wave(at - 0.06);
    p.roll += 15 * q * wave(at + 0.16);
    p.spine({ left: -30 * q * wave(at - 0.16) }).tail({ sweep: -58 * q * wave(at - 0.3) - 40 * w });
    p.jaw(48 * hold(t, 0.26, 0.42, 0.46, 0.53) + 4 * q + 32 * hold(t, 1.9, 2.0, 2.06, 2.2) + 10 * hold(t, 2.25, 2.32, 2.36, 2.46));
    undulate(p, t * 2.6, { much: 1.1 * hold(t, 0.34, 0.46, 0.6, 0.8) + 0.3 * ramp(t, 2, 2.3) * (1 - ramp(t, 2.5, 2.8)), stride: a.gaits.swimfast.stride });
    fold(p, keys(t, [[0, 0], [0.28, -1], [0.46, 0.9], [0.7, -1.1], [1.8, -1.1], [2.3, 0], [2.8, 0]]));
    p.blink(0.9 * hold(t, 0.42, 0.5, 1.7, 1.95));
  }, { marks: { bite: 0.52, tear: 1.95 } }),
  Bump: clip('Bump with the snout', 'fight', 2.6, false, (p, t, u, a) => {
    // it wants to know what this is: up to it, a knock from below, and off to the side
    const near = keys(t, [[0, 0], [0.75, 0.15], [0.95, 0.3], [1.15, 0.2], [1.9, 0.06], [2.6, 0]]), hit = hold(t, 0.82, 0.96, 0.99, 1.3), off = hold(t, 1.15, 1.6, 1.8, 2.55);
    p.z += near;
    p.up += -7 * hold(t, 0.1, 0.7, 0.8, 0.95) + 15 * hit - 5 * off;
    p.head({ up: 13 * hit });
    p.y += 0.03 * hit;
    bow(p, 34 * off);
    p.roll -= 24 * off;
    p.left += 16 * off;
    undulate(p, t * 1.5, { much: 0.75 * Math.sin(Math.PI * Math.min(1, u * 1.02)), stride: a.gaits.swim.stride });
    moveFins(p, 'arm', { flap: -10 * hit + 16 * off }, 'L');
    moveFins(p, 'arm', { flap: -10 * hit }, 'R');
    p.jaw(3 * hit);
    p.blink(hold(t, 0.78, 0.9, 1.06, 1.35));
  }, { marks: { bump: 0.96 } }),
  Breach: clip('Breach', 'move', 3.6, false, (p, t, _u, a) => {
    // straight up out of the deep with its mouth open, over on its side at the top, and flat on the water
    const from = 1.05, l = leap(a, t, from, 1.05, 1.6), mid = (from + l.back) / 2, air = hold(t, from, from + 0.06, l.back - 0.02, l.back + 0.16);
    p.y += plunge(l, t, from, 0.42, 3.6);
    p.up += keys(t, [[0, 0], [0.45, -32], [from - 0.32, 26], [from, 72], [mid, 48], [l.back, 4], [l.back + 0.3, -12], [3.6, 0]]);
    p.roll += keys(t, [[from, 0], [mid, 46], [l.back, 86], [l.back + 0.35, 62], [3.45, 0]]);
    bow(p, 34 * air * wave((t - from) * 1.5), 14 * hold(t, from, mid, l.back, l.back + 0.3));
    undulate(p, t * 2.4, { much: 1.4 * hold(t, 0.4, 0.62, from, from + 0.2) + 0.5 * hold(t, l.back + 0.1, l.back + 0.4, 3, 3.6), stride: a.gaits.swimfast.stride });
    fold(p, keys(t, [[0, 0], [0.5, 1], [from, 1], [from + 0.2, -1.2], [l.back, -1.2], [l.back + 0.5, 0], [3.6, 0]]));
    p.jaw(42 * hold(t, from - 0.18, from + 0.06, mid, mid + 0.22) + 8 * air);
    p.blink(hold(t, l.back - 0.06, l.back, l.back + 0.12, l.back + 0.3));
  }, { marks: { out: 1.05 } }),
  TailWhip: clip('Lash with the tail', 'fight', 1.9, false, (p, t, _u, a) => {
    // the arms brake, the nose goes down, and the tail comes over its head like a whip: its root first, its tip last
    const wind = hold(t, 0, 0.42, 0.46, 0.66), over = (late: number) => keys(t - late, [[0.44, 0], [0.7, 1], [0.86, 0.9], [1.5, 0], [1.7, 0]]);
    p.up += 13 * wind - 40 * over(0.02);
    p.y += 0.05 * over(0.02) - 0.03 * wind;
    p.z += 0.1 * wind + 0.12 * over(0);
    p.spine({ arch: 16 * wind - 34 * over(0) }).head({ up: 16 * over(0) });
    p.tail({ curl: -40 * wind + 112 * over(0.05), sweep: 26 * over(0.05) });
    for (const f of ['TailUp', 'TailLow']) moveFin(p, f, { sweep: (f === 'TailUp' ? 1 : -1) * (20 * wind - 26 * over(0.12)) });
    p.roll += 9 * wind - 12 * over(0.05);
    moveFins(p, 'arm', { flap: -30 * wind - 18 * over(0), twist: -26 * hold(t, 0.1, 0.4, 0.8, 1.4) });
    undulate(p, t * 1.7, { much: 0.5 * hold(t, 0.9, 1.2, 1.5, 1.88), stride: a.gaits.swim.stride });
    p.jaw(9 * hold(t, 0.5, 0.68, 0.8, 1.1));
    p.blink(0.6 * hold(t, 0.5, 0.62, 0.76, 1));
  }, { marks: { crack: 0.78 } }),
  Strain: clip('Strain the water', 'eat', 6, true, (p, t, u, a) => {
    // the mouth wide open, straight on through the swarm; now and then it shuts it and swallows
    const shut = Math.max(hold(t, 2.3, 2.6, 2.8, 3.2), hold(t, 5, 5.25, 5.4, 5.8));
    float(p, u);
    p.up += 5;
    p.jaw(34 * (1 - shut) + 7 * shut * Math.max(0, wave(t * 3)));
    p.head({ up: 9 * (1 - shut) + 3 * wave(u * 2) });
    undulate(p, u * 3, { much: 0.7, stride: a.gaits.swim.stride });
    scull(p, u * 3, 0.5);
    moveFins(p, 'arm', { flap: -5 });
    p.blink(blinks(t, 2.7));
  }, { speed: 0.3 }),
};

/** Where along it the harness closes: behind the fin on its back, ahead of the ones under its belly. */
const behind = (k: Kit): number => -0.103 * k.b('long');
const WEAR: WearDef[] = [
  {
    id: 'shark-harness', label: 'Research harness', about: 'Webbing with a camera in its housing, a lamp beside it, and an aerial that says where the shark is.', slot: 'body',
    channels: { strap: { kind: 'rubber', color: '#2f3a40' }, metal: { kind: 'metal', color: '#b6bcc0' }, shell: { kind: 'plastic', color: '#e8892b' }, body: { kind: 'plastic', color: '#26292d' }, glass: { kind: 'glass', color: '#8fc7d8', opacity: 0.6 }, glow: { kind: 'glow', color: '#fff1b8' }, red: { kind: 'glow', color: '#ff4a35' } },
    build(k) {
      const q = rig(k, 'strap', 'metal', { back: behind(k), wide: 0.2 }), a = k.need('saddle'), r = k.need('neck').r * 0.42, neck = k.need('neck').at.z, at = flank(k, lerp(neck, a.at.z, 0.45), 90), s = at.skin, m = stud(at);
      // a plate over the back that carries it, held to the front strap and to the sides
      patch(k, 'shell', at, [r * 1.15, r * 1.5], { off: q.thick * 0.6, thick: r * 0.1, square: true, hem: 'strap' });
      for (const g of [1, -1]) { const e = flank(k, at.p.z - r * 0.2, g > 0 ? 34 : 146, q.thick), mid = flank(k, at.p.z - r * 0.1, g > 0 ? 62 : 118, q.thick); k.cord('strap', [at3(m, g * r * 0.9, r * 0.12, 0), mid.p, e.p], [q.thick * 0.6, q.wide * 0.32], k.trunkAt, { up: mid.n }); }
      const M = (x: number, y: number, z: number) => m.clone().multiply(new Matrix4().makeTranslation(x * r, y * r, z * r));
      // the camera: a box with ribs and a lens tube, under a clear dome
      box(k.sink('body'), M(-0.12, 0.62, 0), [r * 0.92, r * 0.8, r * 1.5], s);
      box(k.sink('shell'), M(-0.12, 1.06, -0.05), [r * 0.72, r * 0.12, r * 1.2], s);
      for (const z of [-0.5, -0.15, 0.2]) box(k.sink('body'), M(-0.12, 0.62, z), [r * 1.04, r * 0.7, r * 0.12], s);
      const lens = M(-0.12, 0.64, 0.86).multiply(new Matrix4().makeRotationX(Math.PI / 2));
      lathe(k.sink('body'), [[r * 0.36, -r * 0.2], [r * 0.4, 0], [r * 0.4, r * 0.18], [r * 0.32, r * 0.2], [r * 0.3, r * 0.06], [0, r * 0.05]], lens, s, { cols: 20 });
      lathe(k.sink('metal'), [[r * 0.41, r * 0.06], [r * 0.44, r * 0.1], [r * 0.41, r * 0.14]], lens, s, { cols: 20 });
      lathe(k.sink('glass'), [[r * 0.3, r * 0.14], [r * 0.24, r * 0.26], [r * 0.12, r * 0.32], [0, r * 0.33]], lens, s, { cols: 16 });
      k.bead('red', at3(m, r * 0.18, r * 1.06, r * 0.62), r * 0.07, s, { rows: 5, cols: 8 });
      // the lamp at its side
      const lamp = M(0.72, 0.5, 0.5).multiply(new Matrix4().makeRotationX(Math.PI / 2));
      cyl(k.sink('metal'), lamp, r * 0.24, r * 0.18, r * 0.8, s, 16);
      lathe(k.sink('glow'), [[r * 0.21, r * 0.4], [r * 0.14, r * 0.47], [0, r * 0.49]], lamp, s, { cols: 14 });
      box(k.sink('body'), M(0.5, 0.42, 0.42), [r * 0.3, r * 0.16, r * 0.3], s);
      // the aerial, bent back by the water
      k.cord('body', [at3(m, r * 0.3, r * 0.95, -r * 0.6), at3(m, r * 0.32, r * 1.8, -r * 0.75), at3(m, r * 0.32, r * 2.5, -r * 1.15)], r * 0.05, s, { cols: 6 });
      k.bead('red', at3(m, r * 0.32, r * 2.56, -r * 1.2), r * 0.11, s, { rows: 6, cols: 8 });
      cyl(k.sink('body'), M(0.3, 0.95, -0.6), r * 0.1, r * 0.16, r * 0.3, s, 10);
      for (const [x, z] of [[-0.95, 1.25], [0.95, 1.25], [-0.95, -1.25], [0.95, -1.25]]) { const e = lay(k, at3(m, x * r, 0, z * r), q.thick * 0.6 + r * 0.14); k.bead('metal', e.p, r * 0.09, e.skin, { rows: 5, cols: 8 }); }
    },
  },
  {
    id: 'shark-bandana', label: 'Pirate\'s cloth', about: 'A dotted cloth over the head, knotted behind the left eye, and one brass ring.', slot: 'head',
    channels: { cloth: { kind: 'cloth', color: '#a62b2f' }, hem: { kind: 'cloth', color: '#7a1d22' }, dots: { kind: 'cloth', color: '#f3e8cf' }, metal: { kind: 'metal', color: '#d9b04a' } },
    build(k) {
      const a = k.need('neck'), e = k.rims[0], t = a.r * 0.05, z0 = a.at.z + a.r * 0.08, stalk = e.at[0] > 0.15, z1 = Math.min(e.at[2] - (stalk ? e.r * 2.4 : e.r * 0.2), z0 + a.r * 1.5), y = a.at.y, out = k.cover('cloth', [0, 0.35, 0.7, 1].map((f) => [0, y, lerp(z0, z1, f)] as V3), { reach: (f) => a.r * (1.2 - 0.62 * f * f), off: t * 0.7, thick: t, hem: 'hem', hang: false, cols: 28 }), rows = out.length, cols = out[0].length;
      // the dots, sewn on in rows
      for (let i = 2; i < rows - 2; i += 3) for (let j = 3 + ((i / 3) | 0) % 2 * 2; j < cols - 2; j += 4) { const p = lay(k, out[i][j]), r = a.r * 0.085; patch(k, 'dots', p, [r, r], { off: t * 1.75, thick: t * 0.12 }); }
      // the knot, its two ends and a loose fold
      const j = 1, p = out[1][j], s = k.trunkAt(p), n = lay(k, p).n, c = p.clone().addScaledVector(n, t * 1.6);
      k.bead('cloth', c, [a.r * 0.13, a.r * 0.15, a.r * 0.17], s);
      k.cord('hem', [-1, 0, 1].map((v) => c.clone().add(new Vector3(0, v * a.r * 0.15, 0)).addScaledVector(n, a.r * 0.12 * (1 - v * v))), a.r * 0.035, s, { cols: 6 });
      for (const [v, l] of [[0.35, 0.95], [-0.5, 0.8]]) k.lock(c, new Vector3(0.35, v, -1), { len: a.r * l, wide: a.r * 0.17, thick: 0.16, droop: 0.12, belly: 0.72, flat: [0, 1, 0.2], skin: s, sink: 'cloth', points: 7 });
      const ring = flank(k, a.at.z - a.r * 0.02, 158, a.r * 0.13), R = a.r * 0.13;
      k.cord('metal', Array.from({ length: 17 }, (_, i) => ring.p.clone().add(new Vector3(0, Math.cos((i / 16) * TAU) * R - R * 0.8, Math.sin((i / 16) * TAU) * R))), R * 0.17, ring.skin, { cols: 6 });
    },
  },
  {
    id: 'shark-mask', label: 'War mask', about: 'Riveted plates over the brow, a ridge like a second fin, and straps behind the jaw.', slot: 'face',
    channels: { plate: { kind: 'metal', color: '#3c464d' }, edge: { kind: 'metal', color: '#c08a3e' }, strap: { kind: 'leather', color: '#4a2f22' }, rivet: { kind: 'metal', color: '#d8b46a' } },
    build(k) {
      const a = k.need('neck'), nose = k.need('nose'), e = k.rims[0], stalk = e.at[0] > 0.15, t = a.r * 0.07, s = k.on('Head'), z0 = e.at[2] - e.r * 2.6, z1 = nose.at.z - Math.max(0.02, (nose.at.z - e.at[2]) * 0.24), line = (n: number, p: number, q: number): V3[] => Array.from({ length: n }, (_, i) => { const z = lerp(p, q, i / (n - 1)), hi = k.flesh.hit([0, k.j('Head')[1], Math.min(z, e.at[2])], [0, 1, 0], 2, true)!, lo = nose.at.y; return [0, z > e.at[2] ? lerp((hi.y + k.j('Head')[1]) / 2, lo, (z - e.at[2]) / (nose.at.z - e.at[2])) : (hi.y + k.j('Head')[1]) / 2, z] as V3; });
      const over = Math.abs(e.at[0]) * (stalk ? 0.32 : 1), up = (z: number): number => { const top = k.flesh.hit([0, k.j('Head')[1], z], [0, 1, 0], 2, true); return top ? top.y : e.at[1]; }, brow = Math.hypot(over, Math.max(0.01, up(e.at[2]) - e.at[1])) * 1.02 - e.r * 0.75;
      // three plates, each lying over the one before it: the brow with a notch over the eye, the bridge, the nose
      const mid = lerp(z0, z1, 0.42), fore = lerp(z0, z1, 0.72);
      const plates: [number, number, number, number, number][] = [[fore - t, z1, brow * 0.72, brow * 0.34, 0.6], [mid - t, fore + t, brow * 0.86, brow * 0.76, 1.4], [z0, mid + t * 2, brow * 1.3, brow * 0.94, 2.2]];
      for (const [p, q, r0, r1, off] of plates) {
        const out = k.cover('plate', line(4, p, q), { reach: (f) => lerp(r0, r1, f), off: t * off * 0.6, thick: t * 0.6, hem: 'edge', hang: false, rows: 8, cols: 20 }), n = out[0].length;
        for (const [i, j] of [[1, 1], [1, n - 2], [out.length - 2, 1], [out.length - 2, n - 2]]) k.bead('rivet', out[i][j], a.r * 0.05, s, { rows: 5, cols: 8 });
      }
      // the ridge: a row of blades that grow towards the back
      for (let i = 0; i < 5; i++) { const f = i / 4, z = lerp(fore, z0 + t * 2, f), p = flank(k, z, 90, t * 1.2), h = a.r * (0.2 + 0.26 * f); k.spike('edge', [p.p.clone().addScaledVector(p.n, -t), p.p.clone().addScaledVector(p.n, h * 0.6).add(new Vector3(0, 0, -h * 0.15)), p.p.clone().addScaledVector(p.n, h).add(new Vector3(0, 0, -h * 0.65))], a.r * 0.13, s, { flat: 0.28, up: new Vector3(1, 0, 0), steps: 6, cols: 8 }); }
      // held by a strap behind the jaw, with two that run forward to the brow
      const out = k.strap('strap', [0, a.at.y, a.at.z], a.ahead, { wide: a.r * 0.17, thick: t * 0.7, skin: k.trunkAt }), b = out[Math.round(out.length * 0.36)];
      buckle(k, 'rivet', b, a.r * 0.2, new Vector3(0, 1, 0).addScaledVector(b.n, -b.n.y), k.trunkAt(b.p));
      for (const g of [1, -1]) { const pts = [0, 0.33, 0.67, 1].map((f) => flank(k, lerp(a.at.z, z0 + t * 2, f), g > 0 ? 50 : 130, t * 0.5)); k.cord('strap', pts.map((q) => q.p), [t * 0.5, a.r * 0.075], k.trunkAt, { up: pts[1].n }); }
    },
  },
  {
    id: 'shark-saddle', label: 'Saddle', about: 'For whoever dares: a deep seat, two brass handles and a rail, on straps that keep clear of its fins.', slot: 'back',
    channels: { leather: { kind: 'leather', color: '#7b4526' }, strap: { kind: 'leather', color: '#43291c' }, pad: { kind: 'knit', color: '#2f6f7a' }, metal: { kind: 'metal', color: '#d3a84c' }, thread: { kind: 'cloth', color: '#ead9b0' } },
    build(k) {
      const q = rig(k, 'strap', 'metal', { back: behind(k), wide: 0.17, round: 30 }), neck = k.need('neck'), z0 = 0.086 * k.b('long'), z1 = neck.at.z - q.wide * 0.6, l = (z1 - z0) / 2, at = flank(k, (z0 + z1) / 2, 90), r = Math.min(l * 1.02, neck.r * 0.8), s = at.skin, m = stud(at), t = q.thick;
      // a pad of felt, the flaps over it with a line of stitches, and what holds them to the straps
      patch(k, 'pad', at, [r * 1.35, l * 1.0], { off: t * 0.9, thick: t * 0.8, square: true });
      const on = patch(k, 'leather', at, [r * 1.18, l * 0.82], { off: t * 1.7, thick: t * 0.7, square: true, hem: 'strap' });
      for (let i = 0; i < 36; i++) { const w = (f: number) => { const a = ((i + f) / 36) * TAU, g = 0.86 / Math.pow(Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5, 0.2); return on(Math.cos(a) * g, Math.sin(a) * g, t * 0.12); }, p = w(0), e = w(0.5); k.cord('thread', [p.p, e.p], t * 0.16, p.skin, { cols: 4 }); }
      for (const g of [1, -1]) for (const z of [0.55, -0.55]) { const p = on(g * 0.9, z, t * 0.4), e = flank(k, p.p.z + (z > 0 ? l * 0.1 : -l * 0.1), g > 0 ? 30 : 150, t); k.cord('strap', [p.p, p.p.clone().lerp(e.p, 0.5).addScaledVector(p.n, t), e.p], [t * 0.5, q.wide * 0.26], k.trunkAt, { up: p.n }); k.bead('metal', p.p, t * 1.1, p.skin, { rows: 5, cols: 8 }); }
      // the seat, hollow in the middle, high behind
      const base = t * 2, seat = Array.from({ length: 9 }, (_, i) => { const f = i / 8, z = lerp(0.62, -0.6, f) * l; return at3(m, 0, base + r * (0.24 + 0.34 * Math.pow(Math.abs(f * 2 - 1.08), 2.4) * (f > 0.5 ? 1.25 : 0.8)), z); });
      const line = curve(seat);
      sweep(k.sink('leather'), Array.from({ length: 15 }, (_, i) => line(i / 14)), (f) => [r * (0.13 + 0.05 * Math.abs(f - 0.5)), r * (0.34 + 0.24 * smoothstep(0.1, 0.75, f))], s, { cols: k.n(14), caps: true, up: at.n });
      for (const [f, w, h] of [[0.02, 0.32, 0.2], [0.99, 0.56, 0.24]] as const) { const c = line(f); k.cord('strap', [-1, -0.5, 0, 0.5, 1].map((x) => c.clone().add(new Vector3(x * r * w, -x * x * r * h, 0))), r * 0.075, s, { cols: 8 }); }
      // two handles ahead of it and a rail behind
      for (const g of [1, -1]) { const b0 = at3(m, g * r * 0.2, base, l * 0.72), b1 = at3(m, g * r * 0.62, base * 0.6 - r * 0.08, l * 0.62); k.cord('metal', [b0, b0.clone().add(new Vector3(g * r * 0.02, r * 0.42, l * 0.06)), b0.clone().lerp(b1, 0.5).add(new Vector3(g * r * 0.05, r * 0.62, l * 0.08)), b1.clone().add(new Vector3(g * r * 0.04, r * 0.44, l * 0.04)), b1], r * 0.052, s, { cols: 8 }); k.cord('strap', [b0.clone().add(new Vector3(g * r * 0.06, r * 0.5, l * 0.07)), b0.clone().lerp(b1, 0.5).add(new Vector3(g * r * 0.05, r * 0.62, l * 0.08)), b1.clone().add(new Vector3(g * r * 0.01, r * 0.54, l * 0.05))], r * 0.075, s, { cols: 8 }); }
    },
  },
  {
    id: 'shark-remora', label: 'Remora', about: 'It came with the shark, holds on with the plate on its head, and cannot be talked out of it.', slot: 'neck',
    channels: { skin: { kind: 'skin', color: '#8b9296' }, stripe: { kind: 'skin', color: '#2d3338' }, white: { kind: 'skin', color: '#eceae0' }, eye: { kind: 'eye', color: '#f3dc7a' }, pupil: { kind: 'eye', color: '#141414' }, sucker: { kind: 'rubber', color: '#5d5257' } },
    build(k) {
      const a = k.need('neck'), at = flank(k, a.at.z - a.r * 0.12, -64), s = at.skin, l = Math.max(0.15, a.r * 1.7), w = l * 0.085, m = stud(at), y0 = w * 1.05, X3 = (p: V3) => at3(m, p[0] * l, y0 + p[1] * l, p[2] * l);
      // its back is on the shark: the place's +Y is out from the skin, and there its belly is
      const E = [0.42, 0.85, 1.05, 1.15, 1.08, 0.82, 0.5, 0.24], girth = (f: number) => { const i = Math.min(6, Math.floor(f * 7)); return lerp(E[i], E[i + 1], f * 7 - i) * w; }, line = curve([0.5, 0.42, 0.3, 0.14, -0.04, -0.22, -0.38, -0.48].map((z) => X3([0, 0, z]))), path = (from: number, to: number) => Array.from({ length: 15 }, (_, i) => line(lerp(from, to, i / 14)));
      const tube = (ch: string, from: number, to: number, out: number, dy: number) => sweep(k.sink(ch), path(from, to).map((p) => p.addScaledVector(at.n, dy * w)), (f) => { const g = girth(lerp(from, to, f)); return [g * out, g * out]; }, s, { cols: k.n(14), caps: true, up: at.n });
      tube('skin', 0, 1, 1, 0);
      tube('white', 0.03, 0.8, 0.84, 0.24);
      const side = new Vector3().crossVectors(at.n, new Vector3(0, 0, 1)).normalize();
      for (const g of [1, -1]) {
        // the dark stripe from the snout through the eye to the tail, a side fin, an eye
        sweep(k.sink('stripe'), Array.from({ length: 15 }, (_, i) => { const f = lerp(0.02, 0.97, i / 14); return line(f).addScaledVector(side, g * girth(f) * 0.93); }), (f) => [w * 0.17 * (1 - 0.6 * f), w * 0.12], s, { cols: 6, caps: true, up: at.n });
        const e = line(0.13).addScaledVector(side, g * girth(0.13) * 0.98).addScaledVector(at.n, w * 0.08);
        k.bead('eye', e, w * 0.24, s, { rows: 6, cols: 10 });
        k.bead('pupil', e.clone().addScaledVector(side, g * w * 0.12), w * 0.16, s, { rows: 6, cols: 8 });
        const f = line(0.33).addScaledVector(side, g * girth(0.33) * 0.9);
        k.lock(f, side.clone().multiplyScalar(g).add(new Vector3(0, 0, -0.9)), { len: l * 0.17, wide: w * 0.55, thick: 0.14, belly: 0.55, flat: [0, 0.2, 1], skin: s, sink: 'skin' });
      }
      const edge = girth(0.03) * 0.25;
      k.cord('stripe', [-1, 0, 1].map((x) => line(0.0).addScaledVector(side, x * w * 0.4).add(new Vector3(0, 0, l * 0.012 - Math.abs(x) * l * 0.02)).addScaledVector(at.n, edge)), w * 0.07, s, { cols: 5 });
      // the fins on the middle line, its tail, and the plate it holds on by
      for (const g of [1, -1]) k.lock(line(0.62).addScaledVector(at.n, g * girth(0.62) * 0.8), at.n.clone().multiplyScalar(g * 0.55).add(new Vector3(0, 0, -1)), { len: l * 0.24, wide: w * 0.42, thick: 0.12, belly: 0.3, flat: new Vector3(0, 0, 1), skin: s, sink: 'stripe' }), k.lock(line(0.97), at.n.clone().multiplyScalar(g * 0.75).add(new Vector3(0, 0, -1)), { len: l * 0.17, wide: w * 0.42, thick: 0.14, belly: 0.4, flat: at.n, skin: s, sink: 'stripe' });
      const plate = Array.from({ length: 9 }, (_, i) => line(lerp(0.05, 0.34, i / 8)).addScaledVector(at.n, -w * 0.9));
      sweep(k.sink('sucker'), plate, (f) => [w * 0.24, w * (0.45 + 0.4 * Math.sin(Math.PI * f))], s, { cols: 10, caps: true, up: at.n });
    },
  },
];

registerSpecies({
  id: 'shark',
  label: 'Shark',
  about: 'All that glides under a grey fin, from a reef shark to a megalodon.',
  group: 'water',
  plan: 'swimmer',
  scale: 4.2,
  sliders: {
    long: { label: 'Length', min: 0.85, max: 1.2 },
    bulk: { label: 'Bulk', min: 0.75, max: 1.35 },
    head: { label: 'Head', min: 0.85, max: 1.3 },
    snout: { label: 'Snout', min: 0.6, max: 1.5 },
    jaw: { label: 'Jaw', min: 0.75, max: 1.25 },
    teeth: { label: 'Teeth', min: 0, max: 1.6 },
    eyes: { label: 'Eyes', min: 0.7, max: 1.7 },
    fins: { label: 'Fins', min: 0.7, max: 1.4 },
    tail: { label: 'Tail fin', min: 0.7, max: 1.3 },
    scars: { label: 'Scars', min: 0, max: 1, def: 0.35 },
  },
  options: { build: { label: 'Build', values: Object.keys(BUILDS) }, tail: { label: 'Tail', values: ['sickle', 'lobed', 'whip'] } },
  patterns: ['counter', 'striped', 'starry', 'tipped', 'pale'],
  colors: { coat: '#6d7b87', dark: '#39444f', light: '#eef0ea', mark: '#2a323a', eyes: '#15181c', mouth: '#a63a3f', gum: '#d9827f' },
  breeds: {
    greatwhite: { label: 'Great white', about: 'The one in everybody\'s head when they put a foot in the sea.' },
    hammerhead: { label: 'Hammerhead', about: 'An eye at each end of a hammer, and a fin like a sail.', size: 0.9, options: { build: 'hammer', tail: 'lobed' }, body: { scars: 0.1 }, colors: { coat: '#8a8f7c', dark: '#565d50', light: '#f0eee2', mark: '#4a5046', eyes: '#c9a43c' } },
    tiger: { label: 'Tiger shark', about: 'Blunt, striped, and eats what it finds.', size: 1, options: { build: 'tiger', tail: 'lobed' }, body: { scars: 0.3 }, pattern: 'striped', colors: { coat: '#7f8f8a', dark: '#46554f', light: '#ece9d6', mark: '#2f3b37', eyes: '#2a2a22' } },
    whaleshark: { label: 'Whale shark', about: 'The biggest fish there is, a night sky with a wide, gentle mouth.', size: 2.7, options: { build: 'whale', tail: 'lobed' }, body: { scars: 0, teeth: 0 }, pattern: 'starry', colors: { coat: '#4a6378', dark: '#2c4156', light: '#eef0e6', mark: '#e8ecdc', eyes: '#1d2126', mouth: '#5b4a55' }, manner: { tempo: 0.85 } },
    blue: { label: 'Blue shark', about: 'Slim, indigo, with arms like wings; it crosses oceans.', size: 0.75, options: { build: 'blue', tail: 'lobed' }, body: { scars: 0 }, colors: { coat: '#45709c', dark: '#27466f', light: '#f2f3ee', mark: '#1f3557', eyes: '#1a1c20' } },
    thresher: { label: 'Thresher', about: 'Half of it is tail, and the tail is a whip.', size: 0.95, options: { build: 'reef', tail: 'whip' }, body: { snout: 0.7, eyes: 1.4, scars: 0, long: 0.95, jaw: 0.75, teeth: 0.7 }, colors: { coat: '#6d6880', dark: '#434058', light: '#efeae6', mark: '#352f4c', eyes: '#191a24' } },
    reef: { label: 'Blacktip', about: 'Small and quick, with its fins dipped in ink.', size: 0.4, options: { build: 'reef', tail: 'lobed' }, body: { scars: 0, eyes: 1.15 }, pattern: 'tipped', colors: { coat: '#b09a72', dark: '#7d6a4b', light: '#f5efdf', mark: '#1f1d20', eyes: '#d9c26a' }, manner: { tempo: 1.15 } },
    megalodon: { label: 'Megalodon', about: 'Older than the ice, longer than a bus, and not in a good mood.', size: 3.6, options: { build: 'mega', tail: 'sickle' }, body: { scars: 1, teeth: 1.2 }, colors: { coat: '#4f5a5e', dark: '#262e33', light: '#cfcabb', mark: '#1d2327', eyes: '#c5461f' }, manner: { tempo: 0.9 } },
  },
  clips: CLIPS,
  wear: [...WEAR, ...swimwear('shark')],
  jawOpen: OPEN,
  fur: null,
  bare: ['feet'],
  fine: (_x, _y, z, k) => (z > (k.skel as SwimSkel).at[k.skel.index.Head].z ? 1.8 : 1),

  skeleton(t) {
    const s = shapeOf(t), sk = swimmer(s.joints);
    for (const f of s.fins) addFin(sk, f);
    return sk;
  },

  flesh(k) {
    const s = shapeOf(k.traits), { h, mouth: m, b } = s, f = k.flesh, L = k.b('long'), w = k.b('bulk');
    f.cell = 0.0112;
    f.tube({ part: 'trunk', bones: along(k), k: 0.03, keys: h.keys(15) });
    if (s.hammer) {
      // the hammer: a flat wing across the front, its leading edge in scallops, an eye at each end
      const [x, y, z] = [s.hammer, 0.012, s.eye[2]];
      f.tube({ part: 'hammer', bones: ['Head'], side: [0, 0, 1], k: 0.028, cap: 1, keys: [-1, -0.8, -0.45, -0.16, 0, 0.16, 0.45, 0.8, 1].map((q) => { const a = Math.abs(q); return { p: [q * x, y + 0.004 * a, z + [0.034, 0.03, 0.026, 0.003, 0][[0, 0.16, 0.45, 0.8, 1].indexOf(a)] - 0.012] as V3, r: [[0.056, 0.05, 0.05, 0.047, 0.036][[0, 0.16, 0.45, 0.8, 1].indexOf(a)], [0.026, 0.024, 0.02, 0.021, 0.027][[0, 0.16, 0.45, 0.8, 1].indexOf(a)]] as [number, number] }; }) });
    }
    // the jaw, a plough under the head
    const zc = m.corner[2], zt = m.tip[2], jl = zt - zc, at = h.at(lerp(zc, zt, 0.4));
    f.ball({ part: 'trunk', bone: 'Jaw', at: [0, m.corner[1] - 0.03 * w, lerp(zc, zt, 0.42)], r: [at.w * 0.84, 0.026 * w * (b.tooth ? 1 : 0.8), jl * 0.66], k: 0.025 });
    f.mouth({ corner: m.corner, tip: m.tip, open: OPEN, gap: m.gap, sag: m.sag });
    f.both(() => {
      for (const g of s.gills) { f.crease(g, 0.0065, 0.009, 'trunk'); f.crease(g.map(([x, y, z]) => [x, y, z + 0.0085] as V3), 0.007, -0.0028, 'trunk'); }
      const [ex, ey, ez] = s.eye, r = s.er;
      if (!s.hammer) {
        // the brow hangs over the eye, the cheek swells behind the mouth
        f.tube({ part: 'trunk', bones: ['Head'], k: 0.02, keys: [{ p: [ex * 0.96, ey + r * 0.7, ez + r * 1.7], r: r * 0.3 }, { p: [ex + r * 0.1, ey + r * 1.05, ez + r * 0.2], r: r * (b.eye.lid > 30 ? 0.62 : 0.42) }, { p: [ex + r * 0.05, ey + r * 1.05, ez - r * 1.8], r: r * 0.3 }] });
        const c = h.on(zc - 0.01, -18, -0.012);
        f.ball({ part: 'trunk', at: c, r: [0.022, 0.034 * w, 0.045], k: 0.03 });
      }
      f.dig({ cut: 'socket', at: [ex + r * 0.3, ey, ez], r: r * 1.0, k: 0.006 });
      f.dig({ cut: 'nostril', at: s.nostril, r: [0.005, 0.0055, 0.009], k: 0.005 });
      // the fold at the corner of the mouth
      const a = lip(s, zc + 0.004, 0, 0);
      f.crease([[a[0], a[1] + 0.012, a[2] + 0.018], [a[0] + 0.002, a[1] + 0.002, a[2] - 0.006], [a[0], a[1] - 0.016, a[2] + 0.004]], 0.006, 0.006, 'trunk');
      if (k.traits.options.build === 'whale') for (const r0 of [58, 34, 12]) f.crease([0.17, 0.04, -0.1, -0.22, -0.34].map((z) => h.on(z * L, r0 - 26 * smoothstep(0.1, -0.35, z))), 0.011, -0.009, 'trunk');
      // the keel at the root of the tail
      f.crease([h.on(-0.29 * L, 0), h.on(-0.35 * L, 0, 0.003), h.on(h.end - 0.01, 0, 0.002)], 0.011, -0.012);
    });
    const thick: Record<string, [number, number]> = { Dorsal: [0.024, 0.009], Second: [0.012, 0.009], Anal: [0.012, 0.009], Pectoral: [0.024, 0.009], Pelvic: [0.013, 0.009], TailUp: [0.021, 0.009], TailLow: [0.021, 0.009] };
    for (const n of FINS) fleshFin(k, n, { thick: thick[n], k: n.startsWith('Tail') ? 0.02 : 0.034, n: n === 'TailUp' ? 9 : 6 });
    f.finer('z', zc - 0.02, h.snout, 1.4);
  },

  paint(p, c, t) {
    const s = shapeOf(t), { h, b } = s, L = t.body.long, e = h.at(clamp(p.z, h.end, h.nose)), pat = t.pattern, fin = FINS.includes(p.part), trunk = !fin && p.part !== 'hammer';
    p.cut = null;
    const wild = (noise(p.x, p.y, p.z, 0.09, t.seed) - 0.5) * 0.35 + (noise(p.x, p.y, p.z, 0.03, t.seed + 3) - 0.5) * 0.14, hi = (p.y - e.y) / (p.y > e.y ? e.up : e.down) + 1.2 * smoothstep(h.nose - 0.012, h.nose + 0.004, p.z);
    p.set(c.coat);
    // dark over the back, white under: the edge runs from the snout under the eye to the tail, and is torn as paper is
    const line = trunk ? -0.18 + wild + 0.16 * Math.sin((p.z / L) * 9 + 1) : 0, low = trunk ? 1 - edge(hi, line, 0.05) : p.part === 'hammer' ? 1 - edge(p.ny, -0.25, 0.1) : p.part === 'Pectoral' || p.part === 'Pelvic' ? 1 - edge(p.ny, -0.2, 0.12) : p.part === 'Anal' ? 0.7 : 0;
    p.mix(c.dark, 0.6 * (trunk ? edge(hi, 0.62 + wild, 0.1) : fin && p.part !== 'Pectoral' ? edge(p.s, 0.62 + wild * 0.5, 0.12) : 0));
    if (trunk) p.mix(c.dark, 0.34 * (1 - edge(Math.abs(hi - line - 0.07), 0.05, 0.03)) * edge(hi, line, 0.02));
    if (pat === 'striped') {
      const up = trunk ? edge(hi, 0.0 + wild, 0.2) : p.part === 'TailUp' || p.part === 'Dorsal' ? 0.8 : 0;
      if (p.z < 0.27 * L) p.mix(c.mark, 0.8 * up * stripes(p, p.z + 0.05 * p.y, 0.062, 0.42 * (0.5 + 0.5 * smoothstep(-0.1, 0.9, trunk ? hi : 1)), 0.55, t.seed) * (0.55 + 0.45 * edge(noise(p.x, p.y, p.z, 0.05, t.seed + 9), 0.4, 0.1)));
    }
    if (pat === 'starry') {
      // stars in rows between pale lines, small ones on the head, larger ones behind it
      const head = p.z > (b.gills[0] + 0.004) * L, u = p.z / (head ? 0.036 : 0.066), v = (trunk ? (Math.atan2(p.y, Math.abs(p.x)) + Math.PI / 2) * 0.13 : p.s * 0.2) / (head ? 0.032 : 0.05), iu = Math.floor(u + (Math.floor(v) & 1) * 0.5), fu = u + (Math.floor(v) & 1) * 0.5 - iu - 0.5, fv = v - Math.floor(v) - 0.5, d = Math.hypot(fu, fv);
      p.mix(c.mark, (1 - edge(d, 0.2 + 0.08 * noise(iu, Math.floor(v), 1, 1, 4), 0.08)) * (1 - low));
      if (!head && !fin) p.mix(c.mark, 0.45 * (1 - edge(Math.abs(fu - 0.5 + (fu < 0 ? 1 : 0)), 0.05, 0.05)) * (1 - low));
    }
    const root = trunk && p.ny > -0.5 && Math.abs(p.z / L - b.gills[1] + 0.04) < 0.14 ? 1 - edge(p.from(s.fins[3].lines[0], true) + wild * 0.05, 0.034, 0.008) : 0;
    p.mix(c.light, low * (1 - root));
    if (pat === 'tipped' && fin) p.mix(c.mark, edge(p.s, p.part === 'Dorsal' ? 0.66 : p.part === 'Pectoral' ? 0.8 : 0.62, 0.05)).mix(c.light, 0.85 * (1 - edge(Math.abs(p.s - (p.part === 'Dorsal' ? 0.6 : 0.56)), 0.045, 0.03)) * (p.part === 'Dorsal' || p.part === 'TailUp' ? 1 : 0));
    else if (pat !== 'tipped' && (p.part === 'Pectoral' || p.part === 'Pelvic')) p.mix(c.mark, 0.85 * edge(p.s, 0.86, 0.06) * (1 - edge(p.ny, 0.1, 0.2)));
    // old fights
    if (t.body.scars > 0) for (const [z, y, dz, dy, n] of SCARS) { if (n > t.body.scars || Math.abs(p.z / L - z - dz / 2) > 0.075) continue; for (let i = 0; i < 3; i++) { const o = (i - 1) * 0.0125, m = 1 - 0.3 * Math.abs(i - 1), d = p.from([[p.x, y * e.up + o, (z + o * 0.7) * L], [p.x, y * e.up + o + dy * m, (z + dz * m) * L]]); if (trunk && (z < 0 || p.x > 0)) p.mix(c.light, 0.7 * (1 - edge(d, 0.0022, 0.002)) * edge(hi, line, 0.05)); } }
    // the pen: a few strokes along it, and pores on the snout
    p.tone(1 - 0.22 * strokes(p, 0.075, 0.017, 0.2, 3) * (trunk || fin ? 1 : 0.5) * (1 - edge(Math.abs(p.ny), 0.72, 0.15)));
    if (trunk && p.z > s.eye[2] + 0.01) p.tone(1 - 0.5 * spots(p, 0.02, 0.13, 3));
    if (trunk && p.z < (b.gills[0] + 0.05) * L && p.z > (b.gills[1] - 0.05) * L) for (const g of s.gills) p.tone(1 - 0.78 * (1 - edge(p.from(g, true), 0.0042, 0.003)));
    const inner = inMouth(p, s.mouth);
    p.mix(c.gum, 0.85 * inMouth(p, s.mouth, 0.0075) * (b.tooth ? 1 : 0)).mix(c.mouth, inner).tone(1 - 0.85 * Math.max(p.near(s.nostril, 0.012, 0.3), p.near([-s.nostril[0], s.nostril[1], s.nostril[2]], 0.012, 0.3)));
    // (the socket by where it is: what is dug out is cut triangle by triangle, and its edge would be all thorns)
    const [ex, ey, ez] = s.eye;
    p.mix(c.dark, 0.9 * Math.max(p.near([ex, ey, ez], s.er * 1.14, 0.1), p.near([-ex, ey, ez], s.er * 1.14, 0.1))).tone(1 - 0.6 * Math.max(p.near([ex, ey, ez], s.er * 1.14, 0.1), p.near([-ex, ey, ez], s.er * 1.14, 0.1)));
  },

  parts(k) {
    const s = shapeOf(k.traits), { h, b, mouth: m } = s, size = k.b('teeth') * b.tooth, L = k.b('long');
    k.eye({ at: s.eye, r: s.er, dir: s.hammer ? [1, 0.05, 0.25] : [1, 0.1, 0.42], iris: s.hammer ? 1.25 : 0.86, pupil: s.hammer ? 0.5 : 0.6, lid: b.eye.lid, slant: b.eye.slant, rim: 0.3 });
    if (size > 0) {
      // teeth like arrowheads, a second row lying behind the first
      const zc = m.corner[2], zt = m.tip[2], len = zt - zc, row = (g: 1 | -1, n: number, big: number, inside: number, back: number) => {
        const bone = k.on(g > 0 ? 'Head' : 'Jaw');
        k.sides((sd) => { for (let i = 0; i < n; i++) {
          // (from the front, where they meet, round and back to the corner)
          const f = (i + 0.35) / n, a = f * Math.PI * 0.5, z = zc + 0.012 + (len * 0.985 - 0.012) * Math.pow(Math.cos(a), 0.75) - back, q = lip(s, z, g, inside), front = lip(s, zc + len * 0.6, g, inside)[0], x = Math.min(q[0], front * Math.sin(a) * 1.05 + 0.002), l = big * size * (1 - 0.55 * f * f), y = q[1] + g * 0.004;
          k.spike('tooth', [[x * sd, y, z], [(x + 0.002) * sd, y - g * l * 0.5, z + 0.002], [(x - 0.002) * sd, y - g * l, z - 0.003 * f]], l * 0.38, bone, { flat: 0.42, steps: 4, tip: 0.03, cols: 8, up: new Vector3(Math.cos(a) * 0.4 * sd, 0, 1).normalize() });
        } });
      };
      const few = b.tooth > 1.1 ? 2 : 0;
      row(1, 9 - few, 0.028, -0.02, -0.006); row(-1, 9 - few, 0.022, 0.09, 0.006); row(1, 7, 0.018, 0.2, 0.014); row(-1, 6, 0.015, 0.26, 0.02);
    }
    k.cord('tongue', [[0, m.corner[1] - 0.012, m.corner[2] + 0.01], [0, m.corner[1] - 0.018, lerp(m.corner[2], m.tip[2], 0.45)], [0, m.tip[1] - 0.008, lerp(m.corner[2], m.tip[2], 0.78)]], [0.006, 0.03 * k.b('head')], k.on('Jaw'));
    places(k, h, { hat: s.eye[2] - 0.07, collar: b.gills[0] * L + 0.03, girth: (b.gills[1] - 0.15) * L, saddle: 0.105 * L, tail: lerp(h.end, b.tail[0] * L, 0.2) });
    // (a hat sits on top of a head that is as broad as the whole shark)
    k.anchors.hat.r = Math.min(0.62 * k.anchors.hat.r, 0.085);
  },
});

/** Scratches, three together: [where along it, how high (shares of the half height), how far they run (z, y), from what share of the slider on]. */
const SCARS: [number, number, number, number, number][] = [[0.09, 0.42, -0.07, -0.035, 0.05], [0.265, 0.62, -0.035, -0.045, 0.3], [-0.12, 0.5, -0.05, 0.03, 0.55], [0.17, 0.7, -0.04, -0.05, 0.75], [-0.23, 0.35, -0.04, -0.02, 0.9]];
