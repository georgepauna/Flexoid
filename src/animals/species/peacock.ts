import { Matrix4, Quaternion, Vector3 } from 'three';
import { addGrid, sweep } from '../../core/builder';
import { ball, lathe, sheet } from '../../core/prims';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { Barb, barb, beakTo, BIRD_CHANNELS, BirdJoints, birdOf, claws, crest, dangle, feather, neckTo, places, plumage, press, scales, tailFan, trunk, wing } from '../birds';
import { alive, beat, BIRD, carried, dangling, darts, over, settle, toes, tread, wings } from '../clips/bird';
import { stride } from '../gait';
import { curve, Kit, v3 } from '../kit';
import { edge, noise, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import type { Skel, V3 } from '../skel';
import { bale, bars, bill, BillLine, Build, clip, cloth_, coat, drawn, facing, family, felt, figure, flat, folded, hatOn, headOn, leather, level, loop, metal, more, neckRing, plastic, RGBs, rubber, shankOf, sort, straw, taper, tuckAway, UP, upright, V5 } from '../tallbirds';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';

const DEG = Math.PI / 180, FANS = 6;
const WAYS = { bob: 0.8, waddle: 1, legs: 'behind' as const, neck: 1, fan: 14, beat: { rate: 4.2, up: 58, down: 40, fold: 0.7 }, open: { arm: -22, fore: 24, hand: -12, quills: [-98, -94, -82, -54, -26] as V5 } };
const BUILDS: Record<string, Build> = {
  // slender, all neck and legs, and a yard and a half of what he is really about behind him
  peacock: {
    joints: {
      body: [0.47, -0.02], hips: [0.468, -0.13], chest: [0.482, 0.09],
      neck: [[0.565, 0.15], [0.632, 0.192], [0.705, 0.206], [0.78, 0.198]], head: [0.845, 0.203], jaw: [0.838, 0.236], beak: [0.822, 0.314], eye: [0.0265, 0.864, 0.236],
      tail: [[0.535, -0.225], [0.035, -1.2], [0.1, -1.2]],
      leg: { x: 0.064, foot: 0.068, hip: [0.425, -0.03], knee: [0.325, 0.06], hock: [0.2, -0.055], ball: [0.022, 0.01] },
      toes: { In: [0.082, -34], Mid: [0.112, -2], Out: [0.09, 34], Back: [0.05, 168] },
      wing: { x: [0.084, 0.12, 0.118, 0.128], shoulder: [0.555, 0.1], elbow: [0.525, -0.1], wrist: [0.445, 0.09], tip: [0.405, -0.04], lie: [-90, -86, -79, -77, -75] },
    },
    ways: WAYS,
    trunk: [[0.235, 0.012, 0.068, 0.074, 0.08], [0.155, 0, 0.11, 0.108, 0.125], [0.02, -0.008, 0.132, 0.1, 0.14], [-0.11, 0, 0.124, 0.096, 0.132], [-0.2, 0.026, 0.084, 0.075, 0.095]], stern: [0.05, 0.045],
    neck: [0.1, 0.068, 0.05, 0.041, 0.036, 0.031], skull: [0.014, 0.028, 0.032, 0.033, 0.045, 0], cheek: [-0.004, 0.056, 0.024, 0.023, 0.03, 8],
    head: 1.2, eye: 0.0122, thigh: [0.068, 0.088], drum: [0.028, 0.032], bare: 0.8, shank: 0.0142, toe: 0.0112, knob: 1.15, wing: [0.2, 0.25, 0.27, 0.26, 0.17], wide: 0.031, tail: 1.1,
  },
  // a barrel with a wheel on it
  turkey: {
    joints: {
      body: [0.5, -0.02], hips: [0.48, -0.15], chest: [0.55, 0.1],
      neck: [[0.665, 0.165], [0.735, 0.208], [0.805, 0.208]], head: [0.868, 0.205], jaw: [0.86, 0.24], beak: [0.832, 0.326], eye: [0.0265, 0.886, 0.24],
      tail: [[0.535, -0.27], [0.4, -0.62]],
      leg: { x: 0.084, foot: 0.092, hip: [0.44, -0.03], knee: [0.335, 0.06], hock: [0.2, -0.06], ball: [0.026, 0.01] },
      toes: { In: [0.095, -34], Mid: [0.128, -2], Out: [0.102, 34], Back: [0.055, 168] },
      wing: { x: [0.118, 0.166, 0.164, 0.176], shoulder: [0.645, 0.11], elbow: [0.595, -0.11], wrist: [0.5, 0.11], tip: [0.44, -0.04], lie: [-80, -76, -69, -67, -65] },
    },
    ways: { ...WAYS, waddle: 1.5, fan: 30 },
    trunk: [[0.255, 0.012, 0.09, 0.088, 0.1], [0.17, 0, 0.15, 0.135, 0.168], [0.02, -0.006, 0.184, 0.138, 0.186], [-0.12, 0.008, 0.164, 0.122, 0.168], [-0.225, 0.034, 0.1, 0.088, 0.115]], stern: [0.055, 0.05],
    neck: [0.125, 0.072, 0.048, 0.041, 0.034], skull: [0.01, 0.026, 0.0315, 0.0325, 0.044, 0], cheek: [-0.008, 0.054, 0.025, 0.024, 0.03, 8],
    head: 1.14, eye: 0.0116, thigh: [0.088, 0.108], drum: [0.036, 0.04], bare: 0.82, shank: 0.0185, toe: 0.0142, knob: 1.18, wing: [0.22, 0.27, 0.29, 0.28, 0.2], wide: 0.036, tail: 0.5,
  },
  // long and low, with a tail like the train of a coat it has not grown into
  pheasant: {
    joints: {
      body: [0.47, -0.02], hips: [0.452, -0.135], chest: [0.51, 0.09],
      neck: [[0.605, 0.148], [0.67, 0.182], [0.735, 0.186]], head: [0.795, 0.19], jaw: [0.787, 0.226], beak: [0.766, 0.31], eye: [0.0285, 0.815, 0.228],
      tail: [[0.505, -0.24], [0.5, -0.66], [0.42, -1.2]],
      leg: { x: 0.066, foot: 0.072, hip: [0.415, -0.03], knee: [0.31, 0.055], hock: [0.185, -0.05], ball: [0.022, 0.01] },
      toes: { In: [0.08, -34], Mid: [0.11, -2], Out: [0.088, 34], Back: [0.05, 168] },
      wing: { x: [0.082, 0.122, 0.12, 0.13], shoulder: [0.585, 0.1], elbow: [0.54, -0.1], wrist: [0.46, 0.09], tip: [0.405, -0.04], lie: [-82, -78, -71, -69, -67] },
    },
    ways: { ...WAYS, fan: 12, beat: { rate: 5, up: 58, down: 40, fold: 0.7 } },
    trunk: [[0.235, 0.014, 0.068, 0.072, 0.08], [0.155, 0, 0.112, 0.106, 0.125], [0.02, -0.006, 0.134, 0.102, 0.142], [-0.11, 0.004, 0.122, 0.092, 0.13], [-0.205, 0.026, 0.078, 0.07, 0.09]], stern: [0.045, 0.04],
    neck: [0.098, 0.066, 0.052, 0.046, 0.034], skull: [0.014, 0.028, 0.034, 0.0345, 0.046, 0], cheek: [-0.004, 0.056, 0.0265, 0.0255, 0.031, 8],
    head: 1.2, eye: 0.0122, thigh: [0.066, 0.086], drum: [0.028, 0.032], bare: 0.82, shank: 0.0138, toe: 0.0108, knob: 1.12, wing: [0.17, 0.2, 0.205, 0.2, 0.14], wide: 0.029, tail: 0.98,
  },
  // a hump with a bald little head let into it
  guinea: {
    joints: {
      body: [0.45, -0.03], hips: [0.425, -0.14], chest: [0.475, 0.08],
      neck: [[0.572, 0.14], [0.63, 0.178], [0.69, 0.186]], head: [0.742, 0.19], jaw: [0.735, 0.224], beak: [0.712, 0.302], eye: [0.026, 0.758, 0.224],
      tail: [[0.4, -0.25], [0.29, -0.36]],
      leg: { x: 0.07, foot: 0.076, hip: [0.385, -0.03], knee: [0.29, 0.05], hock: [0.175, -0.05], ball: [0.022, 0.01] },
      toes: { In: [0.08, -34], Mid: [0.11, -2], Out: [0.088, 34], Back: [0.045, 168] },
      wing: { x: [0.092, 0.142, 0.142, 0.146], shoulder: [0.555, 0.08], elbow: [0.515, -0.11], wrist: [0.43, 0.08], tip: [0.365, -0.05], lie: [-74, -70, -63, -61, -59] },
    },
    ways: { ...WAYS, bob: 0.5, waddle: 1.2, fan: 24, beat: { rate: 5.4, up: 54, down: 38, fold: 0.7 } },
    trunk: [[0.22, 0, 0.07, 0.068, 0.078], [0.15, -0.002, 0.12, 0.112, 0.13], [0.01, 0.012, 0.158, 0.138, 0.155], [-0.12, 0.018, 0.15, 0.135, 0.145], [-0.215, 0.008, 0.095, 0.095, 0.092]], stern: [0.05, 0.045],
    neck: [0.1, 0.056, 0.036, 0.031, 0.027], skull: [0.008, 0.026, 0.0285, 0.029, 0.042, 0], cheek: [-0.006, 0.05, 0.0225, 0.0215, 0.028, 8],
    head: 1.2, eye: 0.0118, thigh: [0.074, 0.092], drum: [0.028, 0.032], bare: 0.82, shank: 0.0145, toe: 0.0115, knob: 1.12, wing: [0.17, 0.2, 0.205, 0.2, 0.14], wide: 0.03, tail: 0.16,
  },
  // a pear that hurries
  quail: {
    joints: {
      body: [0.42, -0.03], hips: [0.392, -0.13], chest: [0.46, 0.065],
      neck: [[0.575, 0.105], [0.632, 0.12]], head: [0.695, 0.12], jaw: [0.688, 0.172], beak: [0.672, 0.245], eye: [0.0465, 0.73, 0.166],
      tail: [[0.385, -0.225], [0.31, -0.38]],
      leg: { x: 0.074, foot: 0.08, hip: [0.35, -0.03], knee: [0.26, 0.045], hock: [0.15, -0.045], ball: [0.022, 0.01] },
      toes: { In: [0.088, -34], Mid: [0.12, -2], Out: [0.096, 34], Back: [0.045, 168] },
      wing: { x: [0.1, 0.15, 0.148, 0.156], shoulder: [0.545, 0.07], elbow: [0.5, -0.1], wrist: [0.42, 0.075], tip: [0.355, -0.05], lie: [-72, -68, -61, -59, -57] },
    },
    ways: { ...WAYS, bob: 0.3, waddle: 1.3, fan: 24, beat: { rate: 7, up: 52, down: 38, fold: 0.7 } },
    trunk: [[0.2, 0.01, 0.08, 0.08, 0.085], [0.13, 0, 0.135, 0.13, 0.145], [0, 0, 0.165, 0.142, 0.168], [-0.11, 0.004, 0.148, 0.122, 0.148], [-0.195, 0.01, 0.088, 0.078, 0.09]], stern: [0.045, 0.04],
    neck: [0.11, 0.084, 0.07, 0.054], skull: [0.026, 0.03, 0.0545, 0.05, 0.06, 0], cheek: [-0.004, 0.058, 0.036, 0.032, 0.036, 8],
    head: 1.1, eye: 0.0155, thigh: [0.076, 0.088], drum: [0.026, 0.03], bare: 0.8, shank: 0.0148, toe: 0.0118, knob: 1.1, wing: [0.17, 0.2, 0.21, 0.2, 0.14], wide: 0.03, tail: 0.2,
  },
  // a wood cock in evening dress: bearded, booted, red over the eye
  grouse: {
    joints: {
      body: [0.47, -0.02], hips: [0.446, -0.145], chest: [0.53, 0.095],
      neck: [[0.635, 0.155], [0.702, 0.19], [0.768, 0.192]], head: [0.828, 0.192], jaw: [0.818, 0.234], beak: [0.788, 0.325], eye: [0.0315, 0.85, 0.234],
      tail: [[0.49, -0.26], [0.37, -0.58]],
      leg: { x: 0.08, foot: 0.088, hip: [0.41, -0.03], knee: [0.31, 0.055], hock: [0.18, -0.055], ball: [0.025, 0.01] },
      toes: { In: [0.092, -34], Mid: [0.122, -2], Out: [0.1, 34], Back: [0.05, 168] },
      wing: { x: [0.108, 0.154, 0.152, 0.164], shoulder: [0.62, 0.105], elbow: [0.565, -0.11], wrist: [0.475, 0.1], tip: [0.41, -0.04], lie: [-78, -74, -67, -65, -63] },
    },
    ways: { ...WAYS, waddle: 1.3, fan: 30, beat: { rate: 5, up: 56, down: 40, fold: 0.7 } },
    trunk: [[0.245, 0.014, 0.088, 0.086, 0.096], [0.16, 0, 0.138, 0.126, 0.152], [0.02, -0.004, 0.166, 0.126, 0.168], [-0.12, 0.006, 0.15, 0.112, 0.152], [-0.22, 0.03, 0.094, 0.082, 0.106]], stern: [0.052, 0.046],
    neck: [0.128, 0.088, 0.071, 0.062, 0.044], skull: [0.014, 0.028, 0.0375, 0.0375, 0.05, 0], cheek: [-0.006, 0.058, 0.03, 0.029, 0.034, 8],
    head: 1.18, eye: 0.0122, thigh: [0.082, 0.1], drum: [0.034, 0.038], bare: 0.95, shank: 0.0165, toe: 0.0125, knob: 1.1, wing: [0.2, 0.25, 0.265, 0.25, 0.18], wide: 0.034, tail: 0.44,
  },
  // a tuft of straw that already has an idea of itself
  chick: {
    joints: {
      body: [0.41, -0.02], hips: [0.4, -0.11], chest: [0.43, 0.065],
      neck: [[0.53, 0.095], [0.6, 0.115]], head: [0.665, 0.12], jaw: [0.655, 0.205], beak: [0.64, 0.315], eye: [0.0735, 0.717, 0.196],
      tail: [[0.42, -0.23], [0.42, -0.31]],
      leg: { x: 0.076, foot: 0.084, hip: [0.34, -0.03], knee: [0.26, 0.04], hock: [0.155, -0.045], ball: [0.024, 0.015] },
      toes: { In: [0.095, -36], Mid: [0.125, -2], Out: [0.1, 34], Back: [0.05, 168] },
      wing: { x: [0.12, 0.165, 0.165, 0.158], shoulder: [0.5, 0.06], elbow: [0.47, -0.07], wrist: [0.41, 0.05], tip: [0.38, -0.04], lie: [-86, -80, -72, -70, -68] },
    },
    ways: { ...WAYS, bob: 0.4, waddle: 1.4 },
    trunk: [[0.19, 0.01, 0.085, 0.085, 0.09], [0.1, 0, 0.145, 0.135, 0.145], [-0.03, 0, 0.165, 0.145, 0.155], [-0.14, 0.01, 0.13, 0.115, 0.12], [-0.21, 0.015, 0.075, 0.068, 0.072]], stern: [0.05, 0.045],
    neck: [0.11, 0.085, 0.07, 0.065], skull: [0.045, 0.045, 0.09, 0.087, 0.095, 0], cheek: [0.012, 0.075, 0.062, 0.05, 0.056, 10],
    head: 1.02, eye: 0.0235, thigh: [0.06, 0.068], drum: [0.026, 0.028], bare: 0.8, shank: 0.0165, toe: 0.0135, knob: 1.1, wing: [0.09, 0.11, 0.12, 0.12, 0.09], wide: 0.022, tail: 0.08,
  },
};
/** How long a tail is: what suits the build, whatever kind is put on it. */
const tailOf_ = (o: Record<string, string>): number => { const l = BUILDS[o.build].tail, small = o.build === 'quail' || o.build === 'chick'; return o.tail === 'train' ? (small ? 0.8 : 1.1) : o.tail === 'long' ? (l > 0.9 ? l : small ? 0.6 : 0.9) : l > 0.6 ? (o.tail === 'wheel' ? 0.48 : 0.34) : o.tail === 'wheel' ? Math.max(0.24, l) : l; };
/** A train is as long as it is, whatever the legs are: its end lies just over the ground behind him. */
const { buildOf, headOf, jointsOf, skeleton, onHead, inside } = family(BUILDS, (j: BirdJoints, t: Traits): BirdJoints => {
  const [y, z] = j.tail[0], l = tailOf_(t.options) * t.body.tail, at = (h: number): [number, number] => [h, z - Math.sqrt(Math.max(0.01, l * l - (y - h) ** 2))];
  if (t.options.tail === 'train') return { ...j, tail: [j.tail[0], at(0.035), at(0.105)] };
  if (t.options.tail === 'long') return j.tail.length > 2 ? j : { ...j, tail: [j.tail[0], [y - 0.01, z - 0.42 * l], [y - 0.07, z - l]] };
  return j.tail.length > 2 ? { ...j, tail: [j.tail[0], [y - 0.16, z - 0.24]] } : j;
});
const is = (o: Record<string, string>, ...b: string[]): boolean => b.includes(o.build);
const showy = (o: Record<string, string>): boolean => o.tail === 'train' || o.tail === 'wheel';

// ---- a tail that opens -----------------------------------------------------------------------------------------------------------------------------
/** Along the tail as it lies, and out of its back. */
const lying = (s: Skel): { axis: Vector3; up: Vector3 } => { const t = birdOf(s).joints.tail, b = t[t.length - 1], axis = new Vector3(0, b[0] - t[0][0], b[1] - t[0][1]).normalize(); return { axis, up: new Vector3(0, -axis.z, axis.y) }; };
/** How far its halves hang down like a roof while it is shut, and how far out its outermost feather lies, degrees. */
const TENT: Record<string, number> = { train: 40, wheel: 46, fan: 40, long: 30 }, SHUT: Record<string, number> = { train: 9.5, wheel: 11, fan: 14, long: 8 };
/** Opened by so many degrees to each side, and its roof laid flat. Every feather between two bones goes with both. */
function spread(p: APose, a: ClipContext, open: number, flat = 1): void {
  const { fans } = birdOf(p.skel), { axis, up } = lying(p.skel), tent = TENT[a.options.tail] ?? 0;
  for (const [side, g] of [['Left', 1], ['Right', -1]] as const) for (let i = 1; i <= fans; i++) {
    const b = `${side}Fan${i}`, f = i / fans, q = p.turns.get(b) ?? new Quaternion();
    p.turns.set(b, q.multiply(new Quaternion().setFromAxisAngle(up, -open * g * f * DEG)).multiply(new Quaternion().setFromAxisAngle(axis, -tent * f * flat * g * DEG)));
  }
}
/** The outer half of the train: bent ahead (`bend`, degrees) and shaken sideways, each part of it a little after the next. */
function lash(p: APose, bend: number, much = 0, at = 0): void {
  if (!p.skel.has('Lash0')) return;
  p.turn('Lash0', bend, much * wave(at), 0);
  for (const [side, g] of [['Left', 1], ['Right', -1]] as const) for (let i = 1; i <= FANS; i++) p.turn(`${side}Lash${i}`, bend * (1 - 0.3 * (i / FANS)), much * wave(at + i * 0.31 + (g > 0 ? 0 : 0.17)), 0);
}
const SHOW: Record<string, [number, number]> = { train: [117, 95], wheel: [112, 84] };
/** Up and open, `k` of the way: raised first, then unfolded. */
function show(p: APose, a: ClipContext, k: number, o: { open?: number; lean?: number } = {}): void {
  const [up, open] = SHOW[a.options.tail] ?? [30, 24], w = smoothstep(0.22, 1, k);
  p.tail({ up: (up + (o.lean ?? 0)) * smoothstep(0, 0.78, k) - (level_(a)) * k });
  spread(p, a, (open + (o.open ?? 0)) * w, w);
}
const level_ = (a: ClipContext): number => a.manner.tail ?? 0;

// ---- the bill --------------------------------------------------------------------------------------------------------------------------------------
const billOf = (t: Traits): BillLine => {
  const j = jointsOf(t), hs = headOf(t), B = buildOf(t), stout = is(t.options, 'turkey', 'grouse') ? 1.22 : is(t.options, 'quail', 'chick') ? 1.1 : 1, [ty, tz] = j.beak, c: V3 = [0, j.head[0] + (B.cheek[0] + 0.001) * hs, j.head[1] + (B.cheek[1] - 0.012) * hs], to = (f: number, side = 0): V3 => { const dy = ty - c[1], dz = tz - c[2]; return [0, c[1] + dy * f + dz * side, c[2] + dz * f - dy * side]; }, w = stout * hs * (is(t.options, 'chick') ? 1.5 : 1);
  return { line: [c, to(0.35, 0.07), to(0.7, 0.075), to(0.92, 0.0), to(1, -0.1)], wide: taper(0.0175 * w, 0.0065 * w, 0.8, 0.85), high: taper(0.0165 * w, 0.0085 * w, 0.78, 0.9), low: taper(0.0105 * w, 0.0055 * w, 0.8), lower: 0.9, ridge: 1.1, nostril: [0.3, 0.55, 0.014 * hs], rows: 16 };
};

// ---- what it does its own way -----------------------------------------------------------------------------------------------------------------------
/** The bearing for it: breast out, neck drawn into its S, the wings hung out at his sides. A turkey swallows his own head, nearly. */
function bearing(p: APose, a: ClipContext, k: number, o: { left?: number; tilt?: number; shake?: number } = {}): void {
  const big = is(a.options, 'turkey', 'grouse'), up = is(a.options, 'grouse');
  p.up += (big ? 9 : 5) * k;
  neckTo(p, a.L, headOn(p, a, { up: (up ? 0.1 : big ? -0.2 : -0.02) * k, ahead: (big ? -0.3 : -0.1) * k, left: (o.left ?? 0) * 0.004 }, 0.6), { up: level(a) + (up ? 22 : big ? -8 : -3) * k, left: o.left ?? 0, tilt: o.tilt ?? 0 });
  wings(p, a, { raise: ((big ? 21 : 12) + 2 * (o.shake ?? 0)) * k, spread: (big ? 0.42 : 0.2) * k, pitch: (big ? -14 : -16) * k, sweep: -6 * k });
}
/** One foot after the other put down where the body has turned to: `Y` says how far that is at a time, a step takes a third of `T`. */
function pivot(p: APose, a: ClipContext, t: number, Y: (t: number) => number, T: number): void {
  p.turn(p.skel.names[0], 0, Y(t));
  for (const [id, side, off] of [['L', 'Left', 0], ['R', 'Right', 0.5]] as const) {
    const v = t / T - off, n = Math.floor(v), f = v - n, at = (m: number) => Y((m + off + 0.5) * T), y = lerp(at(n - 1), at(n), smoothstep(0, 0.36, f)), lift = hold(f, 0, 0.15, 0.2, 0.36), [x, , z] = p.skel.j(side + 'Toe'), bz = p.skel.j('Body')[2], c = Math.cos(y * DEG), s = Math.sin(y * DEG), g = id === 'L' ? 1 : -1;
    p.leg(id, { out: ((x * c + (z - bz) * s - x) * g) / a.L, ahead: (-x * s + (z - bz) * c - (z - bz)) / a.L, toe: y * g, up: 0.16 * lift, curl: 30 * lift, flat: 1 - 0.6 * lift });
    toes(p, { grip: 22 * lift, shut: 0.6 * lift }, id);
  }
}
/** A foot put forward and raked back through what lies there, from `t` = 0 to 0.6. */
function rake(p: APose, id: 'L' | 'R', t: number): void {
  if (t <= 0 || t >= 0.6) return;
  const on = hold(t, 0, 0.12, 0.44, 0.6);
  p.leg(id, { ahead: keys(t, [[0, 0], [0.17, 0.36], [0.38, -0.44], [0.6, 0]]), up: keys(t, [[0, 0], [0.09, 0.26], [0.18, 0.1], [0.33, 0.11], [0.42, 0.3], [0.6, 0]]), flat: 1 - 0.9 * on, curl: keys(t, [[0, 0], [0.1, 24], [0.2, -18], [0.3, 6], [0.42, 52], [0.6, 0]]) });
  toes(p, { grip: keys(t, [[0, 0], [0.1, 20], [0.2, -8], [0.32, 14], [0.42, 24], [0.6, 0]]) }, id);
}
const OWN: Record<string, AnimalClip | null> = {
  // a shake of what is folded, up with it, and then from the middle out to both sides like a hand of cards
  FanTail: clip('Open its tail', 'tricks', 2.4, false, (p, t, _u, a) => {
    carried(p, a);
    const k = keys(t, [[0.3, 0], [1.9, 1], [2.4, 1]]), rattle = hold(t, 0.05, 0.2, 0.35, 0.6) + 0.7 * hold(t, 1.5, 1.8, 2.0, 2.4), over_ = hold(t, 1.6, 1.9, 1.95, 2.4);
    show(p, a, k, { lean: 6 * over_, open: 5 * over_ });
    lash(p, -10 * hold(t, 0.4, 0.9, 1.1, 1.8) + 7 * k, 3 * rattle, t * 8);
    p.tail({ left: 3 * rattle * wave(t * 6) * (1 - k) });
    bearing(p, a, ramp(t, 0.5, 1.9));
    p.leg('*', { out: 0.03 * k });
    p.blink(blinks(t, 0.4, 1.9));
  }, { into: 'Fanned' }),
  Fanned: clip('Stand with its tail open', 'tricks', 6, true, (p, t, u, a) => {
    carried(p, a);
    const left = darts(t, [[0, 0], [0.8, 20], [2.2, 8], [3.1, -22], [4.6, -8], [5.5, 0]], 0.16);
    show(p, a, 1, { open: 2 * wave(u * 2), lean: 2.5 * wave(u) });
    lash(p, 7 + 2 * wave(u * 2 + 0.2), 0.5, t * 1.5);
    p.breathe(u * 3, 0.9);
    p.leg('*', { out: 0.03 });
    p.turn(p.skel.names[0], 0, 4 * wave(u));
    bearing(p, a, 1, { left, shake: wave(u * 3) });
    p.blink(blinks(t, 0.82, 3.12, 5.52));
  }),
  // all of it rattles like rain on leaves, and he backs a little into it
  TrainShiver: clip('Shiver its tail', 'tricks', 3, true, (p, t, u, a) => {
    carried(p, a);
    const k = hold(t, 0.15, 0.6, 2.3, 2.85);
    show(p, a, 1, { lean: 9 * k, open: -4 * k });
    lash(p, 7 + 8 * k + 1.2 * k * wave(t * 9), 0.4 + 3 * k, t * 9);
    for (const b of ['Fan1', 'Fan3', 'Fan5']) for (const s of ['Left', 'Right']) if (p.skel.has(s + b)) p.turn(s + b, 0, 1.1 * k * wave(t * 9 + (s === 'Left' ? 0.2 : 0.6)));
    p.leg('*', { out: 0.03 });
    p.y -= 0.05 * k;
    p.breathe(u * 2, 0.6);
    bearing(p, a, 1, { shake: k * wave(t * 9), tilt: 5 * k * wave(u * 2) });
    p.up += 4 * k;
    p.roll += 0.7 * k * wave(t * 9);
    p.blink(0.35 * k);
  }),
  FoldTail: clip('Fold its tail', 'tricks', 2.2, false, (p, t, _u, a) => {
    carried(p, a);
    const k = 1 - ramp(t, 0.15, 1.45), r = settle(p, t - 1.5);
    show(p, a, k);
    lash(p, 7 * k + 12 * hold(t, 0.3, 0.9, 1.0, 1.6), 1.5 * hold(t, 1.4, 1.5, 1.7, 2.1), t * 7);
    bearing(p, a, 1 - ramp(t, 0.5, 1.5));
    if (r.raise && t > 1.55) p.breathe(t, 0.6);
    p.leg('*', { out: 0.03 * k });
    p.blink(blinks(t, 0.3, 1.6));
  }, { into: 'Idle' }),
  // so that everybody has seen it from the front
  TurnShow: clip('Turn about and be seen', 'tricks', 7.2, true, (p, t, u, a) => {
    carried(p, a);
    show(p, a, 1, { lean: 3 * wave(u * 2) });
    lash(p, 7 - 3 * Math.abs(wave(u + 0.25)), 1.2 + 0.8 * wave(u * 2), t * 5);
    p.breathe(u * 4, 0.7);
    bearing(p, a, 1, { shake: wave(t * 5) * 0.5 });
    pivot(p, a, t, (v) => 40 * wave(v / 7.2), 0.9);
    p.y -= 0.04;
    p.x += 0.05 * wave(t / 0.9 + 0.1);
    p.neck({ left: 9 * wave(u + 0.12) }).head({ left: 8 * wave(u + 0.12) });
    p.blink(blinks(t, 1.2, 3.6, 5.9));
  }),
  Scratch: clip('Scratch for something', 'eat', 4.8, true, (p, t, u, a) => {
    carried(p, a);
    const l = hold(t, 0.1, 0.35, 1.45, 1.7), r = hold(t, 1.6, 1.85, 2.3, 2.55), look = hold(t, 2.5, 2.9, 4.1, 4.7), work = Math.max(l, r), jab = [3.2, 3.5, 3.85].reduce((s, b) => s + hold(t, b - 0.08, b, b + 0.02, b + 0.13), 0);
    over(p, a, -0.95 * l + 0.95 * r);
    rake(p, 'L', t - 0.35);
    rake(p, 'L', t - 0.95);
    rake(p, 'R', t - 1.8);
    p.up -= 7 * work;
    p.y -= 0.05 * work;
    p.tail({ up: 4 * work, left: 5 * (l - r) });
    neckTo(p, a.L, headOn(p, a, { up: -0.1 * work, ahead: 0.16 * work }, 0.4), { left: darts(t, [[0, 0], [0.4, 12], [1.1, -10], [1.8, 14], [2.5, 0]]), up: level(a) - 6 * work }, 1 - look);
    if (look > 0) beakTo(p, a.L, look, 0.22 - 0.2 * clamp(jab, 0, 1), a.manner.graze ?? 62, { look: darts(t, [[0, 0], [2.6, 30], [3.0, 0]]) });
    p.jaw(12 * [3.14, 3.44, 3.79].reduce((s, b) => s + hold(t, b - 0.07, b, b + 0.02, b + 0.05), 0) + (4 + 4 * wave(t * 5)) * hold(t, 4.1, 4.2, 4.5, 4.7));
    wings(p, a, { raise: 5 * work });
    p.breathe(u * 3, 0.6);
    p.blink(blinks(t, 0.42, 1.82, 2.62, 4.4));
  }),
  // two cries that carry over the whole park, thrown up and out of a neck as long as it will go
  Call: clip('Cry', 'voice', 2.8, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.05, 0.4, 2.2, 2.7), n = hold(t, 0.42, 0.56, 0.95, 1.2) + hold(t, 1.3, 1.44, 1.9, 2.15), gulp = hold(t, 0.2, 0.34, 0.38, 0.5) + hold(t, 1.12, 1.24, 1.27, 1.4);
    p.up += 8 * k - 5 * n + 3 * gulp;
    neckTo(p, a.L, headOn(p, a, { up: 0.13 * k - 0.05 * gulp + 0.02 * n, ahead: 0.05 * k + 0.2 * n - 0.1 * gulp }), { up: level(a) + 14 * k + 12 * n, tilt: 2 * n * wave(t * 8) });
    p.jaw(33 * n + 2 * n * wave(t * 13));
    p.spine({ arch: 4 * gulp - 6 * n });
    p.tail({ up: 3 * k - 4 * n });
    wings(p, a, { raise: 7 * n });
    p.blink(0.5 * n);
  }, { into: 'Idle', marks: { call: 0.5 } }),
};
const VOICES = alive<AnimalClip>({
  // the whole of it falls out of him at once
  Gobble: clip('Gobble', 'voice', 2.2, false, (p, t, _u, a) => {
    carried(p, a);
    const back = hold(t, 0.05, 0.3, 0.34, 0.48), n = hold(t, 0.36, 0.48, 1.3, 1.6), w = wave(t * 9);
    p.up += 5 * back - 7 * n;
    neckTo(p, a.L, headOn(p, a, { up: 0.05 * back - 0.05 * n + 0.012 * n * w, ahead: -0.2 * back + 0.42 * n + 0.02 * n * wave(t * 9 + 0.3) }), { up: level(a) - 8 * back + 6 * n, tilt: 9 * n * wave(t * 4.5), left: 5 * n * w });
    p.jaw(24 * n + 9 * n * w);
    show(p, a, 0.32 * n);
    wings(p, a, { raise: 10 * n + 3 * n * w });
    p.blink(0.55 * n);
  }, { into: 'Idle', marks: { call: 0.44 } }),
  // two hard notes, and a burst of the wings to underline them
  Crow: clip('Crow and drum', 'voice', 2.8, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.05, 0.45, 2.1, 2.6), n = hold(t, 0.45, 0.52, 0.62, 0.74) + 1.15 * hold(t, 0.76, 0.84, 1.0, 1.15), d = hold(t, 1.1, 1.2, 1.85, 2.05), f = beat(Math.max(0, t - 1.1) * 7, { up: 26, down: 26, fold: 0.5 }, 1, 62);
    p.up += 15 * k;
    p.y += 0.06 * k + 0.02 * n;
    p.leg('*', { tip: 9 * k });
    neckTo(p, a.L, headOn(p, a, { up: 0.12 * k + 0.03 * n, ahead: -0.04 * k + 0.1 * n }), { up: level(a) + 12 * k + 10 * n });
    p.jaw(32 * n);
    wings(p, a, { ...f, raise: 5 * k + (f.raise! - 5) * d, spread: 0.6 * d, bend: f.bend! * d });
    p.tail({ up: -9 * k + 2 * d * wave(t * 7) });
    p.blink(0.6 * n);
  }, { into: 'Idle', marks: { call: 0.48, drum: 1.2 } }),
  // a rusty hinge, and it does not stop until everybody is awake
  Rattle: clip('Raise the alarm', 'voice', 3, true, (p, t, u, a) => {
    carried(p, a);
    const n = Math.pow(Math.max(0, wave(t * 3)), 1.5), left = darts(t, [[0, 0], [0.6, 24], [1.4, -10], [2.1, -28], [2.8, 0]]);
    p.up += 6;
    p.y += 0.03 * n;
    neckTo(p, a.L, headOn(p, a, { up: 0.17 + 0.05 * n, ahead: 0.02 + 0.09 * n }), { up: level(a) + 6 + 8 * n, left });
    p.jaw(25 * n);
    p.spine({ arch: -3 * n });
    p.tail({ up: -5 * n, left: 3 * wave(u * 3) });
    wings(p, a, { raise: 4 + 4 * n });
    p.blink(blinks(t, 0.62, 2.12));
  }, { marks: { call: 0.08 } }),
  // three notes, the last one highest, and the plume nods after each
  Whistle: clip('Whistle thrice', 'voice', 2.4, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.05, 0.35, 1.8, 2.3), n = hold(t, 0.4, 0.46, 0.52, 0.62) + 0.8 * hold(t, 0.72, 0.78, 0.82, 0.92) + 1.4 * hold(t, 1.02, 1.12, 1.35, 1.5);
    p.up += 16 * k + 5 * n;
    p.y += 0.05 * k;
    neckTo(p, a.L, headOn(p, a, { up: 0.12 * k + 0.05 * n, ahead: -0.05 * k }), { up: 26 * k + 13 * n });
    p.jaw(17 * n);
    p.tail({ up: -7 * n });
    p.blink(0.55 * n);
  }, { into: 'Idle', marks: { call: 0.44 } }),
  // like corks: faster and faster, and at the end the bottle
  Pop: clip('Pop and whet', 'voice', 3.6, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.05, 0.6, 3.0, 3.5), at = [0.6, 0.98, 1.3, 1.56, 1.77, 1.94, 2.08], n = at.reduce((s, b) => s + hold(t, b, b + 0.05, b + 0.07, b + 0.17), 0) + 1.5 * hold(t, 2.3, 2.38, 2.44, 2.6), z = hold(t, 2.6, 2.7, 2.9, 3.0);
    show(p, a, 0.92 * k, { lean: 4 * n });
    p.up += 10 * k;
    neckTo(p, a.L, headOn(p, a, { up: 0.16 * k - 0.035 * n, ahead: -0.06 * k + 0.03 * n }), { up: level(a) + 34 * k + 7 * n, tilt: 2 * z * wave(t * 12) });
    p.jaw(14 * n + (5 + 5 * wave(t * 10)) * z);
    wings(p, a, { raise: 17 * k + 3 * n, spread: 0.34 * k, pitch: -12 * k });
    p.blink(0.4 * n);
  }, { into: 'Idle', marks: { call: 0.64 } }),
  Cluck: clip('Cluck', 'voice', 2, false, (p, t, _u, a) => {
    carried(p, a);
    const n = hold(t, 0.35, 0.42, 0.46, 0.58) + 0.8 * hold(t, 0.68, 0.74, 0.78, 0.9) + 1.3 * hold(t, 1.05, 1.13, 1.28, 1.45), k = hold(t, 0.1, 0.3, 1.5, 1.85);
    neckTo(p, a.L, headOn(p, a, { up: 0.05 * k + 0.05 * n, ahead: 0.12 * n }), { up: level(a) + 5 * n, left: darts(t, [[0, 0], [0.3, 13], [0.95, -9], [1.7, 0]]) });
    p.jaw(17 * n);
    p.tail({ up: 4 * n });
    p.blink(blinks(t, 0.32, 0.98));
  }, { into: 'Idle', marks: { call: 0.4 } }),
  Peep: clip('Peep', 'voice', 1.6, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.05, 0.3, 1.2, 1.5), n = [0.3, 0.6, 0.9, 1.1].reduce((s, b) => s + hold(t, b, b + 0.06, b + 0.1, b + 0.18), 0);
    neckTo(p, a.L, headOn(p, a, { up: 0.16 * k + 0.05 * n, ahead: 0.05 * k }), { up: 18 * k + 6 * n });
    p.jaw(20 * n);
    p.y += 0.03 * n;
    wings(p, a, { raise: 12 * n });
  }, { into: 'Idle', marks: { call: 0.32 } }),
  // round and round in front of whoever will look, wingtips on the ground, puffing as he goes
  Strut: clip('Strut', 'tricks', 'stalk', true, (p, t, q, a) => {
    carried(p, a);
    const u = t / a.length, puff = Math.pow(Math.max(0, wave(u * 2)), 3);
    show(p, a, 1, { lean: 5 * wave(u * 2 + 0.2), open: 3 * puff });
    stride(p, { ...a.gaits.stalk, carry: -0.09, bend: 0, nod: undefined, lift: 0.26, roll: 3 }, q);
    tread(p);
    bearing(p, a, 1, { shake: 1.5 * puff });
    p.spine({ arch: -5 * puff });
    p.blink(0.25 + 0.4 * puff);
  }, { strides: 2 }),
  // up on a log, and his wings go until it is one long roll
  Drum: clip('Drum with its wings', 'tricks', 3.4, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.05, 0.5, 2.8, 3.3), on = hold(t, 0.45, 0.7, 2.6, 2.85), n = keys(t, [[0.5, 0], [1.3, 2.2], [2.0, 6.5], [2.7, 12.5]]), f = beat(n, { up: 34, down: 34, fold: 0.6 }, 1, 78);
    p.up += 24 * k;
    p.y += 0.05 * k + 0.012 * on * wave(n);
    p.leg('*', { tip: 14 * k, out: 0.03 * k });
    neckTo(p, a.L, headOn(p, a, { up: 0.06 * k, ahead: -0.06 * k }, 0.5), { up: level(a) + 4 * k });
    wings(p, a, { ...f, raise: 4 * k + (f.raise! - 4) * on, spread: 0.8 * on, bend: f.bend! * on, sweep: 12 * on });
    show(p, a, 0.25 * k);
    p.blink(0.3 * on);
  }, { into: 'Idle', marks: { drum: 0.8 } }),
});
const NOFAN = { FanTail: null, Fanned: null, TrainShiver: null, FoldTail: null, TurnShow: null };
/** Dead on its side, it lies on a train that does not: that stays flat on the ground behind him. */
const PLAN: Record<string, AnimalClip | null> = Object.fromEntries((['Die', 'Dead'] as const).filter((n) => BIRD[n]).map((n) => [n, more(BIRD[n], (p, _t, _u, a) => { if (a.options.tail === 'train') p.turn('Tail1', 0, 0, -p.roll); })]));
/** A long tail stays where it lies when its owner bows: the trunk tips under it. (Not while it is up.) */
const trailing = (clips: Record<string, AnimalClip | null>): Record<string, AnimalClip | null> => Object.fromEntries(Object.entries(clips).map(([n, c]) => [n, !c || n in NOFAN || n === 'Stand' ? c : more(c, (p, t, _u, a) => { const k = a.options.tail === 'train' ? 0.9 : a.options.tail === 'long' ? 0.6 : 0; if (k && p.up < 0) p.turn('Tail1', k * p.up); if (is(a.options, 'guinea')) p.sink -= 0.06 * p.lie; if (n === 'Land' && is(a.options, 'quail', 'chick')) p.y += 0.1 * hold(t, 0.02, 0.2, 0.42, 0.6); })]));
const CLIPS: Record<string, AnimalClip | null> = trailing({ ...BIRD, ...folded(0.07, 6, 0.22), ...alive({ ...PLAN, ...OWN }) });

// ---- its wardrobe -----------------------------------------------------------------------------------------------------------------------------------
const TALL = ['flamingo', 'ostrich', 'peacock'];
const WEAR: WearDef[] = [
  {
    id: 'peacock-crown', label: 'Small crown', slot: 'head', for: TALL, about: 'Open at the top, for those who have a crown of their own already.',
    channels: { gold: metal('#e2b13c'), velvet: cloth_('#8c2438'), ruby: plastic('#c5283c'), sapphire: plastic('#2b62b8'), pearl: plastic('#f4efe4') },
    build(k) {
      const own = k.skel.has('Crest') && (k.traits.options.crest === 'crown' || k.traits.options.crest === 'plume'), { r, m, s, P } = hatOn(k, 0.82, { up: -0.3, tilt: -5 }), n = 8, at = (q: number, a: number, y: number) => P(Math.sin(q) * a, y, Math.cos(q) * a);
      lathe(k.sink('gold'), [[0.95, 0.02], [1.0, -0.02], [1.09, 0.02], [1.1, 0.1], [1.03, 0.14], [1.03, 0.4], [1.1, 0.44], [1.1, 0.52], [1.02, 0.56], [0.95, 0.52]], m, s, { cols: k.n(40) });
      for (let i = 0; i < n; i++) {
        const q = (i / n) * TAU, h = (i + 0.5) / n * TAU, long = i % 2 ? 0.98 : 1.16;
        k.spike('gold', [at(q, 1.04, 0.4), at(q, 1.08, 0.72), at(q, 1.17, long)], r * 0.17, s, { flat: 0.4, tip: 0.12, cols: 8, steps: 6, up: at(q, 1, 0).sub(P(0, 0, 0)).normalize() });
        k.bead(i % 2 ? 'gold' : 'pearl', at(q, 1.18, long + 0.06), r * (i % 2 ? 0.075 : 0.1), s, { rows: 7, cols: 10 });
        k.bead(i % 2 ? 'ruby' : 'sapphire', at(q, 1.05, 0.27), [r * 0.115, r * 0.1, r * 0.115], s, { rows: 7, cols: 10 });
        k.bead('pearl', at(h, 1.045, 0.27), r * 0.05, s, { rows: 5, cols: 8 });
      }
      if (own) press(k, (p) => (Math.hypot(p.x - P(0, 0, 0).x, p.z - P(0, 0, 0).z) < r * 1.15 && p.y > P(0, -0.15, 0).y ? 1 : -1), ['head', 'body', 'collar']);
      else { lathe(k.sink('velvet'), [[0.95, 0.3], [0.93, 0.62], [0.7, 0.86], [0.36, 0.95], [0.001, 0.93]], m, s, { cols: k.n(26), warp: (p, q) => { p.y += 0.05 * Math.cos(q * 6) * (p.y - 0.3); } }); k.bead('pearl', P(0, 0.98, 0), r * 0.1, s, { rows: 6, cols: 9 }); tuckAway(k, m, 1); }
    },
  },
  {
    id: 'peacock-glasses', label: 'Opera glasses', slot: 'face', for: ['peacock'], about: 'For looking at the audience.',
    channels: { gold: metal('#d9ab46'), shell: plastic('#efe4d6'), glass: { kind: 'glass', color: '#3a5a78', opacity: 0.8 }, ribbon: cloth_('#7a2036') },
    build(k) {
      const e = v3(k.j('LeftEye')), er = buildOf(k.traits).eye * headOf(k.traits), R = er * 1.45, n = new Vector3(0.84, 0.02, 0.54).normalize(), c = e.clone().addScaledVector(n, er * 0.55), H = k.on('Head'), m = upright(c, n, R), f = (p: Vector3, s: number) => p.clone().setX(p.x * s);
      k.sides((s) => {
        const M = new Matrix4().makeScale(s, 1, 1).multiply(m), o = { cols: 26, flip: s < 0 };
        lathe(k.sink('gold'), [[0.98, -0.05], [1.12, 0], [1.14, 0.16], [1.0, 0.24], [0.9, 0.3], [0.94, 0.38]], M, H, o);
        lathe(k.sink('shell'), [[0.9, 0.34], [0.92, 0.6], [1.06, 1.1], [1.16, 1.32]], M, H, o);
        for (const [y, a] of [[0.72, 0.985], [1.0, 1.05]]) lathe(k.sink('gold'), [[a - 0.05, y - 0.05], [a + 0.05, y - 0.03], [a + 0.05, y + 0.03], [a - 0.05, y + 0.05]], M, H, o);
        lathe(k.sink('gold'), [[1.1, 1.26], [1.26, 1.3], [1.29, 1.42], [1.22, 1.5], [1.1, 1.5], [1.06, 1.38]], M, H, o);
        lathe(k.sink('glass'), [[1.1, 1.4], [0.7, 1.47], [0.001, 1.5]], M, H, o);
      });
      // a bridge of two bars over the brow, and the wheel between them that nobody ever turns the right way
      const top = k.flesh.hit([0, e.y, c.z + R * 0.35], UP, 1) ?? e.clone().setX(0).add(new Vector3(0, R, 0)), hub = top.clone().add(new Vector3(0, R * 0.3, 0));
      for (const [y, on] of [[0.5, 0.05], [1.18, 0.5]]) { const a = c.clone().addScaledVector(n, R * y).add(new Vector3(-R * 0.5, R * 0.78, 0)), h = hub.clone().add(new Vector3(0, 0, R * on)); k.cord('gold', [a, a.clone().lerp(h, 0.6).add(new Vector3(0, R * 0.12, 0)), h, f(a.clone().lerp(h, 0.6), -1).add(new Vector3(0, R * 0.12, 0)), f(a, -1)], R * 0.1, H, { cols: 7 }); }
      k.cord('gold', [hub.clone().add(new Vector3(0, 0, -R * 0.12)), hub.clone().add(new Vector3(0, 0, R * 0.68))], R * 0.11, H, { cols: 8 });
      sweep(k.sink('gold'), [hub.clone().add(new Vector3(0, 0, R * 0.16)), hub.clone().add(new Vector3(0, 0, R * 0.42))], R * 0.27, H, { cols: 14, caps: true });
      const from = c.clone().addScaledVector(n, R * 0.1).add(new Vector3(R * 0.3, 0, -R * 1.02)), back = k.ring(e.clone().setX(0), [0, 1, 0.12], 40, R * 0.08).filter((q) => q.p.z < from.z - R * 0.1).sort((a, b) => Math.atan2(a.p.x, e.z - a.p.z) - Math.atan2(b.p.x, e.z - b.p.z)).map((q) => q.p);
      if (back.length > 2) k.cord('ribbon', [f(from, -1), ...back, from], [R * 0.06, R * 0.22], H, { cols: 6, up: UP });
    },
  },
  {
    id: 'peacock-cape', label: 'Cape of state', slot: 'back', for: ['peacock'], about: 'Velvet and white fur. It ends where his own begins.',
    channels: { velvet: cloth_('#5a2350'), trim: metal('#d9ab46'), fur: { kind: 'fur', color: '#f3efe6' }, tail: { kind: 'fur', color: '#26222a' }, clasp: metal('#e0b448'), gem: plastic('#2f9a8a') },
    build(k) {
      const T = trunk(k), L = k.b('length'), w = Math.max(...buildOf(k.traits).trunk.map((r) => r[2])) * k.b('bulk'), t = 0.006, line = [-0.235, -0.15, -0.05, 0.05, 0.13, 0.17].map((z) => T(0, 0.02, z * L));
      const G = k.cover('velvet', line, { reach: (f) => w * lerp(1.95, 1.35, smoothstep(0, 1, f)) * (1 - 0.18 * smoothstep(0.86, 1, f)), off: 0.036, thick: t, rows: 20, cols: 30, flare: 0.1 }), rows = G.length - 1, cols = G[0].length, near = 0.07, pts = G.flat();
      press(k, (p) => (pts.some((q) => q.distanceToSquared(p) < near * near) ? 1 : -1), ['body', 'covert', 'lesser', 'tertial', 'secondary', 'collar', 'cape', 'fluff']);
      // a gold edge, a band of fur inside it with the black tips of the little tails it was made of
      const edge_ = [...G.map((r) => r[0]).reverse(), ...G[0].slice(1, -1), ...G.map((r) => r[cols - 1])], n = (p: Vector3) => k.flesh.normal(p.x, p.y, p.z, new Vector3());
      k.cord('trim', edge_, 0.0062, (p) => k.trunkAt(p), { cols: 6 });
      const inner = [...G.map((r) => r[1].clone().lerp(r[2], 0.3)).reverse().slice(1, -1), ...G[1].slice(2, -2), ...G.map((r) => r[cols - 2].clone().lerp(r[cols - 3], 0.3)).slice(1, -1)].map((p) => p.addScaledVector(n(p), 0.004));
      k.cord('fur', inner, [0.0085, 0.019], (p) => k.trunkAt(p), { cols: 8, up: UP });
      const c = curve(inner), m = 22;
      for (let i = 0; i < m; i++) { const p = c((i + 0.5) / m), o = n(p), d = c(Math.min(1, (i + 0.7) / m)).sub(p).normalize(); k.bead('tail', p.addScaledVector(o, 0.009), [0.0036, 0.0036, 0.0105], k.trunkAt(p), { rows: 5, cols: 6, turn: facing(d.cross(o).normalize()) }); }
      // small gold stars all over the velvet, in rows that miss each other
      for (let r = 4; r < rows - 2; r += 3) for (let j = 5 + ((r / 3) % 2 < 1 ? 0 : 2); j < cols - 4; j += 4) { const p = G[r][j], o = n(p); for (const q of [0, 1]) { const x = new Vector3().crossVectors(o, UP).normalize(), y = new Vector3().crossVectors(x, o), d = q ? x : y; k.cord('trim', [-1, 0, 1].map((e) => p.clone().addScaledVector(d, e * 0.0095).addScaledVector(o, 0.0015)), 0.0022, k.trunkAt(p), { cols: 5 }); } }
      // the collar, thick and soft, and a clasp with a chain on his breast
      const a = neckRing(k, k.skel.roles.neck.length > 3 ? 0.06 : 0.1), R = k.ring(a.at, a.ahead, 30, 0.013).map((q) => q.p), sk = (p: Vector3) => k.skinAt(p);
      loop(k, 'fur', R, [0.0145, 0.03], sk, a.ahead);
      for (let i = 0; i < 15; i++) { const p = R[i * 2], o = p.clone().sub(a.at).normalize(); k.bead('tail', p.clone().addScaledVector(o, 0.013).addScaledVector(a.ahead, i % 2 ? 0.011 : -0.011), [0.0042, 0.011, 0.0042], sk(p), { rows: 5, cols: 6 }); }
      const f = R.reduce((b, p) => (p.z > b.z ? p : b)), o = new Vector3(0, -0.15, 1).normalize(), at = (s: number) => f.clone().add(new Vector3(s * 0.034, -0.012, -0.004)).addScaledVector(o, 0.02), y0 = f.y;
      for (const s of [1, -1]) { k.bead('clasp', at(s), [0.0155, 0.0155, 0.0075], sk(f), { rows: 8, cols: 14, turn: facing(o) }); k.bead('gem', at(s).addScaledVector(o, 0.006), [0.0082, 0.0082, 0.005], sk(f), { rows: 6, cols: 10, turn: facing(o) }); }
      for (const dip of [0.022, 0.04]) { const ch = curve([-1, -0.5, 0, 0.5, 1].map((s) => new Vector3(s * 0.034, y0 - 0.014 - dip * (1 - s * s), at(0).z + 0.002 * (1 - s * s) + 0.12 * dip))); for (let i = 1; i < 14; i++) k.bead('clasp', ch(i / 14), i % 2 ? [0.0032, 0.0032, 0.0032] : [0.0046, 0.0026, 0.0026], sk(f), { rows: 4, cols: 6 }); }
    },
  },
  {
    id: 'peacock-anklets', label: 'Anklets with bells', slot: 'feet', for: TALL, about: 'So that whoever has not looked yet will hear.',
    channels: { band: leather('#7a2f2a'), stitch: cloth_('#f1ddb0'), bell: metal('#e2b13c'), slit: plastic('#2a2018'), bead: plastic('#2f8f9c') },
    build(k) {
      k.sides((_s, side) => {
        const { p, up, r } = shankOf(k, side, 0.36), sk = k.on(`${side}Foot`), R = r * 1.16 + 0.002, h = Math.max(r * 1.5, 0.02), m = upright(p, up, 1), P = (q: number, a: number, y: number) => new Vector3(Math.sin(q) * a, y, Math.cos(q) * a).applyMatrix4(m), out = (q: number) => P(q, 1, 0).sub(p).normalize(), b = Math.max(r * 0.42, 0.0062);
        lathe(k.sink('band'), [[R * 0.8, -h / 2], [R * 1.12, -h / 2], [R * 1.2, -h * 0.4], [R * 1.2, h * 0.4], [R * 1.12, h / 2], [R * 0.8, h / 2]], m, sk, { cols: 20 });
        for (const y of [-0.34, 0.34]) for (let i = 0; i < 12; i++) k.cord('stitch', [P((i / 12) * TAU, R * 1.21, y * h), P(((i + 0.55) / 12) * TAU, R * 1.21, y * h)], r * 0.06, sk, { cols: 4 });
        for (let i = 0; i < 7; i++) k.bead('bead', P((i / 7) * TAU, R * 1.2, 0), r * 0.2, sk, { rows: 5, cols: 7 });
        // round bells on short rings, with the slit every bell of that kind has
        for (let i = 0; i < 7; i++) { const q = ((i + 0.5) / 7) * TAU, o = out(q), at = P(q, R * 1.24 + b * 0.55, -h * 0.5 - b * 0.7); k.cord('bell', [P(q, R * 1.18, -h * 0.4), at.clone().addScaledVector(up, b * 0.85)], b * 0.2, sk, { cols: 5 }); k.bead('bell', at, b, sk, { rows: 9, cols: 12 }); k.bead('slit', at.clone().addScaledVector(up, -b * 0.42).addScaledVector(o, b * 0.68), [b * 0.5, b * 0.13, b * 0.3], sk, { rows: 4, cols: 8, turn: facing(o) }); }
      });
    },
  },
  {
    id: 'peacock-wreath', label: 'Harvest wreath', slot: 'neck', for: TALL, about: 'Leaves, ears of wheat, berries, and a small pumpkin so that nobody asks about a bigger one.',
    channels: { twig: leather('#6a4a30'), leaf: felt('#c9652a'), leaf2: felt('#d9a13a'), leaf3: felt('#7f8a3a'), wheat: straw('#e3c26a'), berry: plastic('#a8262c'), pumpkin: rubber('#e07a24'), stem: leather('#5f7038') },
    build(k) {
      const short = k.skel.roles.neck.length < 3, a = neckRing(k, short ? 0.24 : 0.15), size = Math.max(0.05, a.r * 0.8), ring_ = k.ring(a.at, a.ahead, 32, size * 0.16), sk = (p: Vector3) => k.skinAt(p), up = a.ahead, n = 30;
      for (const e of [0, 1, 2]) loop(k, 'twig', ring_.map((q, i) => { const w = (i / 32) * TAU * 5 + e * 2.1; return q.p.clone().addScaledVector(q.n, Math.sin(w) * size * 0.07).addScaledVector(up, Math.cos(w) * size * 0.07); }), size * 0.055, sk);
      const c = curve([...ring_.map((q) => q.p), ring_[0].p]), o = curve([...ring_.map((q) => q.n), ring_[0].n]);
      for (let i = 0; i < n; i++) for (const e of [1, 0, -1]) {
        const f = (i + 0.33 * e + 0.5) / n, w = ((i * 0.618 + e * 0.37 + 2) % 1), p = c(f), out = o(f).normalize(), t = new Vector3().crossVectors(up, out).normalize(), d = out.clone().multiplyScalar(0.5 + 0.3 * (e === 0 ? 1 : 0)).addScaledVector(up, e * 0.85).addScaledVector(t, 0.55 * (w - 0.35) * 2).normalize(), l = size * (0.62 + 0.25 * w);
        k.lock(p.clone().addScaledVector(out, size * 0.04), d, { len: l, wide: l * 0.27, thick: 0.16, belly: 0.45, droop: 0.12, points: 6, skin: sk(p), sink: ['leaf', 'leaf2', 'leaf3'][(i + e + 3) % 3], flat: t });
      }
      for (let i = 0; i < 9; i++) { const f = (i + 0.2) / 9, p = c(f), out = o(f).normalize(); for (const [x, y] of [[0, 0], [0.09, 0.05], [0.03, -0.1]]) k.bead('berry', p.clone().addScaledVector(out, size * 0.24).addScaledVector(up, y * size).addScaledVector(new Vector3().crossVectors(up, out), x * size), size * 0.062, sk(p), { rows: 6, cols: 8 }); }
      // two ears of wheat to each side, and the pumpkin in the middle of it
      const front = ring_.reduce((b, q) => (q.p.z > b.p.z ? q : b)), g = front.p.clone().addScaledVector(front.n, size * 0.32).addScaledVector(up, -size * 0.12), S = sk(front.p), side = new Vector3().crossVectors(up, front.n).normalize();
      for (const s of [1, -1]) for (const e of [0, 1]) {
        const d = side.clone().multiplyScalar(s).addScaledVector(up, e ? 0.42 : -0.3).addScaledVector(front.n, 0.12).normalize(), l = size * 1.25, at = (v: number) => g.clone().addScaledVector(d, l * v).addScaledVector(front.n, -size * 0.4 * v * v), y = new Vector3().crossVectors(d, front.n).normalize();
        k.cord('wheat', [at(0), at(0.4), at(0.75)], size * 0.026, S, { cols: 5 });
        for (let j = 0; j < 11; j++) { const v = 0.52 + 0.045 * j, sg = j % 2 ? 1 : -1; k.lock(at(v), d.clone().addScaledVector(y, sg * 0.42).addScaledVector(front.n, 0.2), { len: size * 0.23, wide: size * 0.05, thick: 0.7, belly: 0.4, skin: S, sink: 'wheat', flat: y }); }
      }
      const pr = size * 0.4, M = upright(g.clone().addScaledVector(front.n, pr * 0.35), new Vector3(0, 1, 0.15), pr);
      ball(k.sink('pumpkin'), M, S, { rows: 14, cols: 40, warp: (p) => { const q = Math.atan2(p.x, p.z), e = 0.9 + 0.1 * Math.abs(Math.cos(q * 4)); p.x *= e; p.z *= e; p.y *= 0.76; p.y -= 0.2 * Math.exp(-(p.x * p.x + p.z * p.z) * 9) * Math.sign(p.y); } });
      k.cord('stem', [[0, 0.5, 0], [0.02, 0.82, 0.03], [0.16, 1.02, 0.08]].map(([x, y, z]) => new Vector3(x, y, z).applyMatrix4(M)), pr * 0.13, S, { cols: 6 });
      flat(k, ring_.map((q) => q.p), size * 0.85);
    },
  },
  {
    id: 'peacock-scarf', label: 'Cook\'s neckerchief', slot: 'neck', for: ['peacock'], about: 'Tied by somebody on the right side of the kitchen door.',
    channels: { cloth: { kind: 'check', color: '#c23a35' }, roll: { kind: 'check', color: '#c23a35' }, hem: cloth_('#f4efe2'), knot: { kind: 'check', color: '#c23a35' } },
    build(k) {
      const short = k.skel.roles.neck.length < 3, a = neckRing(k, short ? 0.3 : 0.2), w = Math.max(0.017, a.r * 0.3), R = k.ring(a.at, a.ahead, 28, w * 0.7), sk = (p: Vector3) => k.skinAt(p);
      // rolled round the neck, twisted a little; what is left of the square lies on his back
      loop(k, 'roll', R.map((q, i) => q.p.clone().addScaledVector(a.ahead, 0.18 * w * Math.sin(i * 0.9))), [w * 0.62, w], sk, a.ahead);
      flat(k, R.map((q) => q.p), w * 2.4);
      const rear = R.reduce((b, q) => (q.p.z < b.p.z ? q : b)), long = Math.max(0.1, a.r * 2.1), wide = a.r * 1.25, lay = (u: number, v: number): Vector3 => { const x = (u * 2 - 1) * wide * (1 - v), p = rear.p.clone().add(new Vector3(x, -w * 0.4 - long * 0.42 * v - 1.6 * x * x / wide, -long * v * 0.85 + 0.9 * (x * x) / wide)), e = k.flesh.onto(p); return e.p.addScaledVector(e.n, 0.017 + 0.004 * Math.sin(u * 9) * (1 - v)); };
      const out = (p: Vector3) => k.flesh.normal(p.x, p.y, p.z, new Vector3());
      sheet(k.sink('cloth'), 12, 16, (u, v, o) => { o.copy(lay(u, v * 0.96)); }, sk, out);
      k.cord('hem', [...Array.from({ length: 9 }, (_, i) => lay(0, (i / 8) * 0.96)), ...Array.from({ length: 9 }, (_, i) => lay(1, (1 - i / 8) * 0.96))], 0.0036, sk, { cols: 5 });
      // a knot in front and its two ends, one of them longer
      const f = R.reduce((b, q) => (q.p.z > b.p.z ? q : b)), z = f.n.clone().setY(f.n.y * 0.4).normalize(), g = f.p.clone().addScaledVector(z, w * 0.7), S = sk(f.p);
      bale(k, 'knot', upright(g, UP, 1, z), [w * 0.72, w * 0.62, w * 0.5], S, 0.72, (p) => { p.x *= 1 - 0.18 * p.y; });
      for (const [s, l] of [[1, 1], [-1, 0.78]]) { const d = new Vector3(s * 0.62, -1, 0).normalize(), pts = [0, 0.35, 0.7, 1].map((v) => { const p = g.clone().addScaledVector(d, long * 0.62 * l * v), e = k.flesh.onto(p); return e.p.addScaledVector(e.n, 0.014 + w * 0.5 * (1 - v)); }), x = new Vector3().crossVectors(d, z).normalize(), W = (v: number) => w * (0.45 + 1.15 * v) * (v > 0.98 ? 0.9 : 1), c = curve(pts); sheet(k.sink('cloth'), 8, 6, (u, v, o) => { o.copy(c(v)).addScaledVector(x, (u * 2 - 1) * W(v)).addScaledVector(z, 0.18 * w * Math.sin(u * Math.PI * 2 + s)); }, () => S, () => z); k.cord('hem', [...Array.from({ length: 6 }, (_, i) => c(i / 5).addScaledVector(x, -W(i / 5))), ...Array.from({ length: 6 }, (_, i) => c(1 - i / 5).addScaledVector(x, W(1 - i / 5)))], 0.0032, S, { cols: 5 }); }
    },
  },
];

registerSpecies({
  id: 'peacock',
  label: 'Peacock, turkey and pheasant',
  about: 'Whoever carries more tail than is of use: peacock, turkey, pheasant, grouse; and their plainer cousins, who run faster.',
  group: 'farm',
  plan: 'bird',
  scale: 1.12,
  sliders: {
    legs: { label: 'Legs', min: 0.6, max: 1.4 },
    bulk: { label: 'Bulk', min: 0.7, max: 1.4 },
    length: { label: 'Length', min: 0.85, max: 1.2 },
    neck: { label: 'Neck', min: 0.6, max: 1.45 },
    neckwide: { label: 'Neck thickness', min: 0.8, max: 1.6 },
    head: { label: 'Head', min: 0.8, max: 1.6 },
    bill: { label: 'Beak', min: 0.6, max: 1.5 },
    stance: { label: 'Stance', min: -8, max: 26, def: 0 },
    wings: { label: 'Wings', min: 0.7, max: 1.35 },
    tail: { label: 'Tail', min: 0.45, max: 1.4 },
    eyespots: { label: 'Eyes in the train', min: 0.5, max: 1.5 },
    crest: { label: 'Crest', min: 0.4, max: 1.8 },
    feet: { label: 'Feet', min: 0.75, max: 1.4 },
    fluff: { label: 'Fluff', min: 0.5, max: 1.6 },
  },
  options: {
    build: { label: 'Build', values: ['peacock', 'turkey', 'pheasant', 'guinea', 'quail', 'grouse', 'chick'] },
    tail: { label: 'Tail', values: ['train', 'wheel', 'long', 'fan'] },
    crest: { label: 'Crest', values: ['crown', 'plume', 'mane', 'ears', 'casque', 'none'] },
    face: { label: 'Face', values: ['banded', 'bare', 'mask', 'brow', 'plain'] },
    cape: { label: 'Cape', values: ['none', 'ruff'] },
  },
  patterns: ['royal', 'plain', 'scaled', 'laced', 'spotted', 'barred', 'mottled', 'collared', 'striped'],
  shapedBy: ['pattern'],
  colors: {
    coat: '#1f6f8f', breast: '#1c56a8', belly: '#2a3038', neck: '#1f4fc0', head: '#2456c4', back: '#8fa63c', cover: '#cdbb94', wing: '#2c4a56', primary: '#b06a34', lining: '#8a6a48', tail: '#6b5440', band: '#33291f', tip: '#c9b48c', dark: '#1d2a30', light: '#f2efe2',
    crest: '#2f7fd0', skin: '#f2efe4', wattle: '#c8322f', herl: '#2f7f4a', gold: '#a89a34', core: '#1a2470', ring: '#1fa6b8', bronze: '#9a5526', halo: '#c2b23e', eyes: '#4a2a1c', beak: '#b9ab96', beakTip: '#7f7464', mouth: '#a8564e', tongue: '#c9766c', legs: '#9a8a78', scale: '#6a5c4e', claws: '#3a3230',
  },
  breeds: {
    peacock: { label: 'Peacock', about: 'A hundred eyes behind him, and all of them on himself.' },
    green: { label: 'Green peacock', about: 'Taller, scaled in green and gold from the ears to the knees.', pattern: 'scaled', size: 1.08, body: { neck: 1.18, legs: 1.14, bulk: 0.92, crest: 1.4 }, colors: { coat: '#2f7a4a', breast: '#3a8a52', belly: '#22453a', neck: '#4c9a4a', head: '#2f7f8a', back: '#a89a3a', cover: '#1f5a6a', wing: '#1f4a5a', primary: '#a8743c', dark: '#173a34', light: '#e9d86a', crest: '#2f8a6a', skin: '#e8c84a', herl: '#3f8a3a', gold: '#bfa53a', ring: '#22b0a0', core: '#1c2c80', bronze: '#a8662a', legs: '#5a5450', scale: '#38332f' } },
    white: { label: 'White peacock', about: 'All the pride and none of the colour.', pattern: 'plain', colors: { coat: '#f3f2ee', breast: '#f8f7f3', belly: '#efeee9', neck: '#f8f8f5', head: '#fafaf7', back: '#f1f0eb', cover: '#f3f2ed', wing: '#ecebe6', primary: '#e6e5df', lining: '#efeee9', tail: '#e9e7e0', band: '#dcdad2', tip: '#f8f7f2', dark: '#cfd0d0', light: '#ffffff', crest: '#fdfdfb', skin: '#f6e4dc', herl: '#edece6', gold: '#fbfaf6', core: '#c3c7cf', ring: '#ffffff', bronze: '#dcdcda', halo: '#fbfaf5', eyes: '#3f6fae', beak: '#ead9c8', beakTip: '#d6bfae', legs: '#e6c9b8', scale: '#cfa893', claws: '#c9b0a0' } },
    peahen: { label: 'Peahen', about: 'Has seen the tail before.', pattern: 'mottled', size: 0.9, body: { tail: 1, crest: 0.9, neck: 0.94, legs: 0.94 }, options: { tail: 'fan' }, clips: { ...NOFAN, Call: VOICES.Cluck }, colors: { coat: '#8f7a60', breast: '#c9b694', belly: '#ede3cc', neck: '#3f8a68', head: '#8a6a4c', back: '#85705a', cover: '#8a755c', wing: '#6f5c48', primary: '#5a4838', tail: '#6b5845', dark: '#4a3a2c', light: '#f0e6d2', crest: '#6a5a3c', legs: '#8f8070', scale: '#645648' } },
    turkey: { label: 'Turkey', about: 'Blows himself up to twice his size and then forgets what he wanted.', pattern: 'laced', size: 0.98, options: { build: 'turkey', tail: 'wheel', crest: 'none', face: 'bare' }, clips: { Call: VOICES.Gobble, Strut: VOICES.Strut }, colors: { coat: '#5a3a26', breast: '#6b4228', belly: '#4a3226', neck: '#8fb0c9', head: '#a9c6dc', back: '#7a4c2a', cover: '#8a5a30', wing: '#5a4a3c', primary: '#3a322c', lining: '#6b5a4a', tail: '#8a5630', band: '#241c18', tip: '#ecd9b4', dark: '#1f1916', light: '#e9dfca', skin: '#9fc0da', wattle: '#cf2f2c', eyes: '#3a2218', beak: '#d9b98c', beakTip: '#b08a5a', legs: '#c98a7a', scale: '#96604f', claws: '#4a3a34' } },
    pheasant: { label: 'Pheasant', about: 'Copper and ink, with a white collar, and gone with a bang.', pattern: 'collared', size: 0.76, options: { build: 'pheasant', tail: 'long', crest: 'ears', face: 'mask' }, clips: { ...NOFAN, Call: VOICES.Crow, Drum: VOICES.Drum }, colors: { coat: '#b8622a', breast: '#a84a24', belly: '#4a3024', neck: '#1f5a52', head: '#1f4f5c', back: '#c98a48', cover: '#b9a284', wing: '#a8825a', primary: '#8a6a4a', lining: '#b59a7a', tail: '#c9a066', band: '#3a2418', tip: '#d9b880', dark: '#2a1a18', light: '#f4efe2', crest: '#1c4456', wattle: '#cf2a2a', skin: '#cf2a2a', eyes: '#e0a23a', beak: '#dccf9a', beakTip: '#b3a26a', legs: '#a89a88', scale: '#75695a' } },
    golden: { label: 'Golden pheasant', about: 'Dressed by somebody who could not decide, and was right.', pattern: 'plain', size: 0.7, body: { tail: 1.18, bulk: 0.9, crest: 1.2 }, options: { build: 'pheasant', tail: 'long', crest: 'mane', face: 'plain', cape: 'ruff' }, clips: { ...NOFAN, Call: VOICES.Crow }, colors: { coat: '#cf2f24', breast: '#d2352a', belly: '#c2301f', neck: '#e08a2c', head: '#e9b04a', back: '#e9b832', cover: '#7a3a24', wing: '#2f4a9a', primary: '#6a4a34', lining: '#a86a44', tail: '#b98a54', band: '#3a241a', tip: '#cf4a2a', dark: '#1f2030', light: '#f2cf6a', crest: '#f4c23a', wattle: '#e0a23a', skin: '#e9b04a', eyes: '#f0dc8a', beak: '#dcb45a', beakTip: '#b38a3a', legs: '#d9ae5a', scale: '#a87c34' } },
    silver: { label: 'Silver pheasant', about: 'Black below, drawn upon in white above, red in the face about it.', pattern: 'barred', size: 0.8, body: { tail: 0.86, legs: 1.08, crest: 1.1 }, options: { build: 'pheasant', tail: 'long', crest: 'mane', face: 'mask' }, clips: { ...NOFAN, Call: VOICES.Crow, Drum: VOICES.Drum }, colors: { coat: '#20222c', breast: '#1f212c', belly: '#1b1d26', neck: '#f4f3ef', head: '#f6f5f1', back: '#f2f1ec', cover: '#f3f2ee', wing: '#efeee9', primary: '#ecebe6', lining: '#dedcd6', tail: '#f3f2ee', band: '#c9ccd4', tip: '#fbfaf7', dark: '#3a3d4a', light: '#ffffff', crest: '#1f2130', wattle: '#d02a2c', skin: '#d02a2c', eyes: '#e09a3a', beak: '#c9d0a8', beakTip: '#a3ab80', legs: '#d0444a', scale: '#9a2c34', claws: '#5a2a2c' } },
    guineafowl: { label: 'Guineafowl', about: 'Wears pearls and a helmet, and screams.', pattern: 'spotted', size: 0.68, body: { crest: 1 }, options: { build: 'guinea', tail: 'fan', crest: 'casque', face: 'bare' }, clips: { ...NOFAN, Call: VOICES.Rattle }, colors: { coat: '#4a4c5a', breast: '#565666', belly: '#4a4c5a', neck: '#3a3f6a', head: '#dfe8ee', back: '#474956', cover: '#484a58', wing: '#444653', primary: '#3c3e4a', lining: '#6a6c7a', tail: '#454754', dark: '#25262f', light: '#f4f3f0', crest: '#c08a54', wattle: '#cf3030', skin: '#dfe8ee', eyes: '#4a2c22', beak: '#c9a06a', beakTip: '#b0564a', legs: '#4e4a4e', scale: '#2f2c30', claws: '#1f1d20' } },
    quail: { label: 'Quail', about: 'A round thing with a comma on its forehead, always in a hurry, always in company.', pattern: 'scaled', size: 0.36, options: { build: 'quail', tail: 'fan', crest: 'plume', face: 'banded' }, clips: { ...NOFAN, Call: VOICES.Whistle }, gaits: { walk: { stride: 1.1, time: 0.62, tip: 12, curl: 26 }, trot: { stride: 2.1, time: 0.42, lift: 0.26, tip: 14, curl: 30 } }, colors: { coat: '#6f7480', breast: '#7f8b9c', belly: '#d9bd8c', neck: '#7a8494', head: '#2a2628', back: '#6e6458', cover: '#746a5e', wing: '#6a6056', primary: '#574e46', lining: '#9a8e80', tail: '#5e625f', dark: '#33302f', light: '#f3eee0', crest: '#1f1c1f', skin: '#f3eee0', wattle: '#8a5a3a', eyes: '#2a1a16', beak: '#4a4648', beakTip: '#33302f', legs: '#7a7068', scale: '#544c46', claws: '#2c2826' } },
    grouse: { label: 'Wood grouse', about: 'Evening dress, a beard, red eyebrows. He fences with cars.', pattern: 'mottled', size: 0.9, options: { build: 'grouse', tail: 'wheel', crest: 'none', face: 'brow' }, clips: { Call: VOICES.Pop, Strut: VOICES.Strut, Drum: VOICES.Drum }, colors: { coat: '#3c424c', breast: '#1f5a4e', belly: '#2c2f36', neck: '#3f4753', head: '#353c47', back: '#414650', cover: '#6b4a34', wing: '#5c4231', primary: '#46362c', lining: '#d9d4c8', tail: '#2b2d34', band: '#e4e0d6', tip: '#33363e', dark: '#1d2027', light: '#ece8dc', crest: '#262b33', wattle: '#d8322c', skin: '#d8322c', eyes: '#4a2c1c', beak: '#e6d9b0', beakTip: '#c9b680', legs: '#6a625a', scale: '#4a443e', claws: '#2a2624' } },
    chick: { label: 'Peachick', about: 'Three days old, and already lifts its tail when nobody is looking. There is none.', pattern: 'striped', size: 0.34, options: { build: 'chick', tail: 'fan', crest: 'none', face: 'plain' }, clips: { ...NOFAN, Call: VOICES.Peep, Scratch: null }, gaits: { walk: { tip: 12, curl: 24 }, trot: { tip: 14, curl: 28, lift: 0.26 } }, colors: { coat: '#dcbf88', breast: '#efdcb0', belly: '#f3e6c4', neck: '#e0c48e', head: '#e2c690', back: '#c9a468', cover: '#b98f58', wing: '#a87c48', primary: '#8a6238', lining: '#e9d4a4', tail: '#b58c56', dark: '#7a5232', light: '#f8efd6', crest: '#a87c48', eyes: '#251a16', beak: '#d9a884', beakTip: '#c08a68', legs: '#d9ae84', scale: '#b58a62', claws: '#8f6c50' } },
  },
  fur: { len: 0.032, gap: 0.0078, much: 0.26, dark: 0.16, light: 0.14 },
  channels: { ...BIRD_CHANNELS, wattle: { kind: 'skin', color: 'wattle' }, casque: { kind: 'leather', color: 'crest' }, beard: { kind: 'hair', color: 'dark' } },
  manner: { tail: 0, graze: 62 },
  gaits: { walk: { stride: 1.15, time: 1.1, lift: 0.24, down: 0.62, curl: 42, tip: 22, sway: 0.02 }, trot: { stride: 2.4, time: 0.68, lift: 0.32 }, bound: { stride: 1.9, time: 0.64, lift: 0.3 }, stalk: { stride: 0.7, time: 1.3, lift: 0.24, down: 0.64, curl: 40, tip: 14 } },
  clips: CLIPS,
  wear: WEAR,

  skeleton(t) {
    const o = t.options, s = skeleton(t, showy(o) ? FANS : 2), hs = headOf(t), h = s.j('Head'), at = (x: number, y: number, z: number): V3 => [x * hs, h[1] + y * hs, h[2] + z * hs], sway: Record<string, number> = {};
    if (o.tail === 'train') {
      const l = tailOf_(o) * t.body.tail * 0.52;
      s.bone('Lash0', 'Tail1', ray(s, o, 0).at(l).toArray() as V3);
      for (let i = 1; i <= FANS; i++) s.pair(`Lash${i}`, `Fan${i}`, ray(s, o, i / FANS).at(l).toArray() as V3);
    }
    if (['crown', 'plume', 'mane'].includes(o.crest)) s.bone('Crest', 'Head', at(0, 0.044, 0.024)), (sway.Crest = o.crest === 'plume' ? 1 : 0.5);
    if (o.build === 'turkey') s.bone('Snood', 'Head', at(0, 0.03, 0.066)).bone('Wattle', 'Head', at(0, -0.022, 0.04)), (sway.Snood = 1.2), (sway.Wattle = 1);
    if (o.build === 'guinea') s.pair('Wattle', 'Head', at(0.02, -0.014, 0.062)), (sway.Wattle = 1);
    return dangle(s, sway);
  },

  flesh(k) {
    const t = k.traits, b = t.options.build;
    k.flesh.cell = b === 'chick' || b === 'quail' ? 0.0138 : 0.013;
    figure(k, buildOf(t), headOf(t), { brow: b === 'chick' ? 0 : b === 'grouse' ? 1.3 : 1 });
  },

  paint(p, c, t) {
    if ((p.part === 'shank' || p.part === 'toe') && !p.on) { scales(p, c.legs, c.scale, 0.016); p.on = 'skin'; return; }
    const b = barb(p);
    if (b?.kind === 'bill' || b?.kind === 'billLow') return void p.set(c.beak).mix(c.beakTip, 0.85 * edge(b.v, 0.72, 0.05)).tone(b.kind === 'billLow' ? 0.9 : 1 + 0.08 * (1 - Math.abs(b.u))).tone(1 - 0.22 * edge(Math.abs(b.u), 0.93, 0.05));
    if (b) return paintPlume(p, b, c, t);
    paintSkin(p, c, t);
  },

  parts(k) {
    const t = k.traits, o = t.options, B = buildOf(t), hs = headOf(t), b = o.build, chick = b === 'chick', r = B.eye * hs;
    k.eye({ at: k.j('LeftEye'), r, dir: [1, 0.05, chick ? 0.55 : 0.42], iris: chick || b === 'quail' ? 0.96 : 0.9, pupil: chick || b === 'quail' ? 0.8 : 0.5, lid: chick ? 6 : b === 'grouse' ? 24 : b === 'turkey' ? 18 : 13, slant: b === 'grouse' ? -16 : b === 'turkey' ? 8 : 0, rim: 0.3, glint: 0.28 });
    const S = billOf(t);
    bill(k, S);
    claws(k, chick ? 0.018 : 0.025, 0.0056);
    if (chick) down(k, B, hs, S);
    else {
      const bald = o.face === 'bare';
      coat(k, B, { gap: b === 'quail' ? 0.05 : 0.046, fine: t.pattern === 'spotted' ? 1 : 0, collar: b === 'turkey' ? 0 : b === 'guinea' ? 0.7 : k.skel.roles.neck.length - 0.8, collarLong: b === 'pheasant' || b === 'grouse' ? 1.2 : 1.05, back: (p) => (p.z < k.j('Chest')[2] && k.flesh.normal(p.x, p.y, p.z, new Vector3()).y > 0.5 ? 0.86 : 1) });
      void bald;
    }
    tailOf(k, o);
    headgear(k, B, hs, o);
    places(k, chick ? [0.034, 0.03] : [b === 'turkey' ? 0.036 : 0.018, b === 'turkey' || b === 'guinea' ? 0.006 : 0.014]);
  },
  fine: (_x, y, _z, k) => (y > k.j('Head')[1] - 0.05 ? 2.5 : y < 0.1 ? 1.3 : 1),
});

// ---- its colours -----------------------------------------------------------------------------------------------------------------------------------
function paintSkin(p: Spot, c: RGBs, t: Traits): void {
  const o = t.options, neck = p.part === 'neck', head = p.part === 'head' || p.on === 'lid', { x, y, z, ey, ez } = onHead(p, t), [up] = inside(t, p.y, p.z);
  p.set(p.part === 'trunk' ? (up < -0.03 ? c.breast : c.coat) : p.part === 'thigh' ? c.belly : neck ? c.neck : c.head);
  if (o.build === 'chick') {
    if (p.part === 'trunk') p.mix(c.breast, 1 - edge(up, -0.03, 0.03)).mix(c.dark, 0.75 * Math.max(1 - edge(Math.abs(p.x), 0.014, 0.008), 1 - edge(Math.abs(Math.abs(p.x) - 0.075), 0.012, 0.008)) * edge(up, 0.02, 0.02));
    if (head || neck) p.mix(c.light, 0.6 * (1 - edge(y, 0.02, 0.02)) * edge(z, 0, 0.03)).mix(c.dark, 0.7 * (1 - edge(x, 0.02 - 0.1 * Math.max(0, z), 0.006)) * edge(y, 0.05, 0.02));
    p.tone(0.95 + 0.1 * noise(p.x, p.y, p.z, 0.02, 4));
    return;
  }
  if (!neck && !head) return void p.tone(0.92);
  // (the head ends on a line of its own, wherever the flesh's two parts meet)
  const mine = edge(y + 0.6 * z, 0.002, 0.008), near = y > -0.05 ? 1 : 0;
  p.set(c.neck).mix(c.head, mine);
  switch (o.face) {
    // white over the eye and under it, and the line of the eye between them
    case 'banded':
      if (o.build === 'quail') p.mix(c.light, Math.max(1 - edge(Math.abs(ey - 0.024 - 0.25 * Math.max(0, ez)), 0.0055, 0.002), 1 - edge(Math.abs(Math.hypot(ez - 0.012, ey + 0.012) - 0.036), 0.0055, 0.002) * 1) * near * (ez < -0.03 && ey > -0.02 && ey < 0.014 ? 0 : 1) * (1 - edge(ey, 0.034, 0.002)));
      else p.mix(c.skin, near * (1 - edge(Math.min(Math.hypot((ez + 0.004) / 0.027, (ey - 0.0165) / 0.0062), Math.hypot((ez + 0.001) / 0.022, (ey + 0.018) / 0.0095)), 1, 0.08))).mix(c.dark, 0.85 * near * (1 - edge(Math.abs(ey + 0.002), 0.006, 0.002)) * (1 - edge(Math.abs(ez), 0.046, 0.004)));
      break;
    case 'bare':
      // a turkey goes from blue to red down his neck; a guineafowl is white in the face and blue below
      if (o.build === 'turkey') p.set(c.skin).mix(c.wattle, 0.95 * Math.max(neck ? 1 - edge(p.s, 0.6 + 0.08 * noise(p.x, p.y, p.z, 0.03, 2), 0.05) : 0, edge(0.35 * z - y, 0.018, 0.006) * edge(z, 0.012, 0.01))).tone(0.86 + 0.24 * noise(p.x, p.y, p.z, 0.011, 5));
      else p.set(c.skin).mix(c.neck, edge(-ez - 0.7 * Math.max(0, -ey - 0.01), 0.02, 0.004)).mix(c.neck, 1 - near).tone(0.94 + 0.1 * noise(p.x, p.y, p.z, 0.014, 5));
      break;
    case 'mask': { const f = Math.hypot((ez - 0.004) / 0.036, (ey + 0.003) / 0.026); p.mix(c.wattle, near * (1 - edge(f, 1, 0.05))); if (f < 1 && near) p.tone(0.86 + 0.26 * noise(p.x, p.y, p.z, 0.0065, 3)); break; }
    default:
  }
  if (neck && o.cape !== 'ruff') p.tone(0.92 + 0.14 * noise(p.x, p.y, p.z, 0.02, 3));
  if (p.on === 'lid') p.tone(0.88);
}
const EYE = ['core', 'ring', 'bronze', 'halo'];
function paintPlume(p: Spot, b: Barb, c: RGBs, t: Traits): void {
  const pat = t.pattern, o = t.options, { small, quill, rim } = sort(b), [up, on] = inside(t, p.y, p.z), plain = pat === 'plain', kind = b.kind;
  if (kind === 'eye') return void p.set(c[EYE[Math.round(b.u)]]).tone(1 + 0.12 * (b.v - 0.5) * (plain ? 0.3 : 1));
  if (kind === 'herl' || kind === 'fork') {
    // a pale rib, and barbs of green that go to gold at their ends
    const e = Math.abs(b.u);
    p.set(c.herl).mix(c.gold, 0.7 * edge(e, 0.5, 0.4) * edge(b.v, 0.2, 0.3)).tone(0.84 + 0.22 * ((b.i * 7.31) % 1)).tone(lerp(0.72, 1, smoothstep(0, 0.5, b.v)));
    if (e < 0.2) p.mix(plain ? c.light : c.halo, 0.55 * (1 - 0.6 * b.v));
    return;
  }
  const back = up > 0.03 && on < 0.1;
  if (kind === 'wing') return void p.set(c.cover).tone(0.9);
  p.set(kind === 'body' ? (back ? c.back : on > 0.06 || up > -0.03 ? c.breast : c.belly) : kind === 'fluff' ? c.belly : kind === 'collar' ? c.neck : kind === 'crest' || kind === 'mane' ? c.crest : kind === 'scale' ? c.back : kind === 'cape' ? c.neck : kind === 'tail' || kind === 'stiff' || kind === 'uppertail' || kind === 'undertail' ? c.tail : kind === 'primary' ? c.primary : kind === 'secondary' ? c.wing : kind === 'under' ? c.lining : c.cover);
  if (kind === 'body' && !back && !plain) p.mix(c.coat, on < 0.02 && up > -0.05 ? 0.8 : 0);
  if (kind === 'cape') { p.mix(c.dark, Math.max(1 - edge(Math.abs(b.v - 0.83), 0.052, 0.01), 1 - edge(Math.abs(b.v - 0.6), 0.062, 0.01))); return drawn(p, b, 0.7); }
  if (kind === 'crest' || kind === 'mane') return void (plain && o.crest === 'crown' ? drawn(p, b, 0.5) : p.tone(kind === 'mane' ? 0.92 + 0.16 * b.v : b.v > 0.7 ? 1.1 : 0.7));
  if (kind === 'tail' || kind === 'uppertail' || kind === 'undertail') {
    if (o.tail === 'wheel') {
      if (o.build === 'grouse') p.mix(c.band, 0.9 * edge(noise(p.x * 1.6, p.y * 1.6, b.i * 3 + b.v * 0.05, 0.02, 3), 0.62, 0.05) * (1 - edge(Math.abs(b.v - 0.62), 0.12, 0.04)));
      else p.mix(c.band, 0.55 * bars(b, 13, 0.4, 0.3) * (1 - edge(b.v, 0.76, 0.02))).mix(c.band, 1 - edge(Math.abs(b.v - 0.83), 0.055, 0.01));
      p.mix(c.tip, edge(b.v, 0.93, 0.012));
    } else if (o.tail === 'long') p.mix(c.band, 0.92 * bars(b, kind === 'tail' ? 15 * (1 - 0.4 * b.i) : 4, pat === 'barred' ? 0.3 : 0.34, 0.5) * edge(b.v, 0.06, 0.02) * (plain && kind !== 'tail' ? 0.2 : 1)).mix(c.tip, plain && kind !== 'tail' ? 0.8 : 0.4 * edge(Math.abs(b.u), 0.75, 0.1));
    else if (!plain && pat !== 'spotted') p.mix(c.dark, 0.6 * bars(b, 7, 0.35, 0.2)).mix(c.light, 0.5 * edge(b.v, 0.95, 0.01));
  }
  if (kind === 'scale' || (kind === 'body' && back && (pat === 'royal' || pat === 'scaled') && o.build === 'peacock')) { p.mix(c.gold, 0.45 * (1 - edge(Math.abs(b.u), 0.5, 0.2)) * edge(b.v, 0.5, 0.2)); if (!plain) p.mix(c.dark, 0.9 * rim); else drawn(p, b); return; }
  if (pat === 'royal' && (kind === 'covert' || kind === 'lesser' || kind === 'tertial')) { p.mix(c.dark, 0.88 * edge(noise(p.x * 0.4, p.y * 1.1, p.z * 0.5, 0.017, 6), 0.53, 0.06)); return drawn(p, b, 0.6); }
  if (pat === 'scaled') {
    const scaly = o.build === 'quail' ? kind === 'body' && !back && up < 0 : kind === 'body' || kind === 'collar';
    if (o.build === 'quail' && kind === 'body' && !back && up < -0.02 && on < 0.09) p.set(c.belly);
    if (scaly) return void p.mix(c.dark, 0.85 * rim).mix(o.build === 'quail' ? c.light : c.back, 0.4 * (1 - edge(Math.abs(b.u), 0.5, 0.2)) * edge(b.v, 0.45, 0.15) * (1 - rim));
    if (o.build === 'quail' && kind === 'body' && up < 0.06 && !back) p.mix(c.light, 0.7 * (1 - edge(Math.abs(b.u), 0.2, 0.1)));
  }
  if (pat === 'laced') {
    if (quill) p.mix(c.light, 0.85 * bars(b, kind === 'primary' ? 9 : 7, 0.42, 0.25)).mix(c.dark, 0.2);
    else if (small) return void p.mix(c.gold, 0.35 * edge(b.v, 0.6, 0.1) * (1 - rim)).mix(c.dark, 0.92 * rim);
  }
  if (pat === 'spotted') { if (small) p.mix(c.light, (1 - edge(Math.abs(b.v - 0.72), kind === 'body' ? 0.065 : 0.09, 0.01)) * (1 - edge(Math.abs(b.u), kind === 'body' ? 0.2 : 0.62, 0.04)) * (kind === 'collar' ? 0.2 : 1)); else p.mix(c.light, 0.9 * bars(b, 8, 0.3, 0) * (Math.abs(b.u) > 0.1 ? 1 : 0)); }
  if (pat === 'barred' && (small ? back || kind === 'covert' || kind === 'lesser' || kind === 'collar' : quill)) p.mix(c.dark, 0.75 * (small ? rim * (kind === 'collar' ? 0.3 : 1) : bars(b, 9, 0.24, 0.6)));
  if (pat === 'mottled') { if (small && kind !== 'collar') p.mix(c.dark, 0.5 * edge(noise(p.x, p.y, p.z, 0.022, 7), 0.56, 0.08)).mix(c.light, (kind === 'fluff' ? 0.5 : 0.22) * edge(b.v, 0.84, 0.03)); if (quill) p.mix(c.dark, 0.5 * bars(b, 8, 0.36, 0.3)); if (kind === 'collar') p.mix(c.dark, 0.5 * rim); if (o.build === 'peacock' && kind === 'collar') return; }
  if (pat === 'collared') {
    if (kind === 'collar') { p.mix(c.light, up > 0.02 ? 1 - edge(Math.abs(p.y - (jointsOf(t).neck[0][0] + 0.052)), 0.02, 0.004) : 0); return drawn(p, b, 0.6); }
    if (kind === 'body' && !back) p.mix(c.dark, 0.95 * edge(b.v, 0.82, 0.02) * (1 - edge(Math.abs(b.u), 0.72, 0.06)));
    if (back || kind === 'covert' || kind === 'lesser' || kind === 'tertial') p.mix(c.dark, 0.8 * rim).mix(c.light, 0.4 * (1 - edge(Math.abs(b.u), 0.55, 0.1)) * edge(b.v, 0.45, 0.1) * (1 - rim));
    if (quill) p.mix(c.dark, 0.45 * bars(b, 8, 0.34, 0.3));
  }
  drawn(p, b);
}

// ---- its feathers -----------------------------------------------------------------------------------------------------------------------------------
/** Where a feather of the tail lies, `m` -1 to 1 from its right edge to its left one: a place along it, its outside, the bones it goes with. */
function ray(s: Skel, o: Record<string, string>, m: number, root = 0.05): { at: (l: number) => Vector3; d: Vector3; out: Vector3; skin: (k: Kit, x: number) => ReturnType<Kit['on']> } {
  const { axis, up } = lying(s), g = m < 0 ? -1 : 1, e = Math.abs(m), b = (TENT[o.tail] ?? 0) * e * DEG, q = (SHUT[o.tail] ?? 10) * e * DEG, lat = new Vector3(g * Math.cos(b), 0, 0).addScaledVector(up, -Math.sin(b)), d = axis.clone().multiplyScalar(Math.cos(q)).addScaledVector(lat, Math.sin(q)), out = up.clone().multiplyScalar(Math.cos(b)).add(new Vector3(g * Math.sin(b), 0, 0)), p = v3(s.j('Tail1')).addScaledVector(axis, -0.02).addScaledVector(lat, e * root);
  const { fans } = birdOf(s), side = g > 0 ? 'Left' : 'Right', f = e * fans, i = Math.min(fans - 1, Math.floor(f)), w = f - i;
  return { at: (l) => p.clone().addScaledVector(d, l), d, out, skin: (k, x) => k.skel.skin({ [i ? `${side}Fan${i}` : 'Tail1']: (1 - w) * (1 - x), [`${side}Fan${i + 1}`]: w * (1 - x), ...(x > 0 ? { [i ? `${side}Lash${i}` : 'Lash0']: (1 - w) * x, [`${side}Lash${i + 1}`]: w * x } : {}) }) };
}
/** One feather of the train: a stem, barbs that get longer towards its end, and there an eye (`eye`: how big) or a fork. */
function vane(k: Kit, o: { line: Vector3[]; out: Vector3; wide: number; eye?: number; i: number; skin: (v: number) => ReturnType<Kit['on']> }): void {
  const c = curve(o.line), far = k.detail < 0.65, vs = far ? [0, 0.35, 0.7, 0.9, 1] : [0, 0.2, 0.4, 0.6, 0.76, 0.88, 0.96, 1], us = [-1, -0.12, 0.12, 1], nr = vs.length, P = new Float32Array(nr * 4 * 3), H = new Float32Array(P.length), skins = vs.map(o.skin), way = (v: number) => c(Math.min(1, v + 0.04)).sub(c(Math.max(0, v - 0.04))).normalize(), kind = o.eye ? 'herl' : 'fork';
  vs.forEach((v, r) => {
    const q = c(v), d = way(v), side = new Vector3().crossVectors(o.out, d).normalize(), out = new Vector3().crossVectors(d, side), w = o.wide * (o.eye ? lerp(0.24, 1, smoothstep(0.08, 0.7, v)) * (v > 0.95 ? (v > 0.99 ? 0.42 : 0.78) : 1) : lerp(0.2, 1.1, smoothstep(0.1, 0.95, v)));
    us.forEach((u, j) => {
      const e = Math.abs(u), n = (r * 4 + j) * 3, p = q.clone().addScaledVector(side, u * w).addScaledVector(out, -0.12 * w * u * u).addScaledVector(d, o.eye ? -0.25 * w * e : o.wide * e * 0.8 * smoothstep(0.6, 1, v));
      P.set([p.x, p.y, p.z], n);
      H.set([out.x, out.y, out.z], n);
    });
  });
  const S = k.sink('coat'), tag = (from: number, kind_: string, v: number, u: number) => void k.tags.push({ sink: 'coat', from, to: from + 1, on: `~${kind_}~${o.i.toFixed(3)}~${v.toFixed(3)}~${u}`, at: null, tip: 1 });
  let base = S.count;
  addGrid(S, nr, 4, P, (r) => skins[r], { hint: H });
  for (let r = 0; r < nr; r++) for (let j = 0; j < 4; j++) tag(base + r * 4 + j, kind, vs[r], us[j]);
  if (!o.eye) return;
  // the eye, ring by ring, each with an edge of its own; the dark heart in it is dented towards the tip
  const len = o.line[0].distanceTo(o.line[o.line.length - 1]), v0 = 1 - (o.eye * 1.02) / len, m = c(v0), d = way(v0), side = new Vector3().crossVectors(o.out, d).normalize(), out = new Vector3().crossVectors(d, side), n = far ? 8 : 12, R = [0, 0.4, 0.63, 0.86, 1.06], sk = o.skin(v0);
  for (let b = 0; b < 4; b++) {
    const Q = new Float32Array(2 * (n + 1) * 3), N = new Float32Array(Q.length);
    for (let r = 0; r < 2; r++) for (let j = 0; j <= n; j++) {
      const a = (j / n) * TAU, e = R[b + r] * o.eye * (b + r === 1 ? 1 - 0.34 * Math.exp(-((Math.cos(a) - 1) ** 2) / 0.05) : 1), y = Math.cos(a) * e, x = Math.sin(a) * e * (b + r > 2 ? 0.84 : 0.88), p = m.clone().addScaledVector(d, y - (b + r < 3 ? 0.1 * o.eye : 0)).addScaledVector(side, x).addScaledVector(out, 0.0045 + 0.004 * (1 - R[b + r]));
      Q.set([p.x, p.y, p.z], (r * (n + 1) + j) * 3);
      N.set([out.x, out.y, out.z], (r * (n + 1) + j) * 3);
    }
    base = S.count;
    addGrid(S, 2, n + 1, Q, () => sk, { hint: N });
    for (let r = 0; r < 2; r++) for (let j = 0; j <= n; j++) tag(base + r * (n + 1) + j, 'eye', R[b + r], b);
  }
}
function tailOf(k: Kit, o: Record<string, string>): void {
  const tl = tailOf_(o) * k.b('tail'), s = k.skel, far = k.detail < 0.65 ? 0.72 : 1;
  if (o.tail === 'train') {
    // eight rows, the shortest on top; every other one stands in the gaps of the one before
    const rows = 7, big = Math.pow(tl / 1.1, 0.75), spot = k.b('eyespots') * big;
    for (let r = 0; r <= rows; r++) {
      const f = r / rows, last = r === rows, n = Math.round((last ? 24 : lerp(8, 20, Math.pow(f, 0.85))) * far), high = 0.06 * (1 - f) + 0.004;
      for (let i = 0; i < n + (r % 2 && !last ? 0 : 1); i++) {
        const m = clamp(((i + (r % 2 && !last ? 0.5 : 0)) / n) * 2 - 1, -1, 1), a = ray(s, o, m, 0.045), l = tl * (last ? 1.02 : lerp(0.3, 0.98, r / (rows - 1))) * (1 - 0.13 * m * m), lift = high - 0.042 * Math.abs(m);
        const line = [0, 0.25, 0.5, 0.75, 1].map((v) => a.at(l * v).addScaledVector(a.out, lift + 0.1 * l * (v * v - v)));
        vane(k, { line, out: a.out, wide: (last ? 0.07 : lerp(0.038, 0.066, f)) * big, eye: last ? undefined : lerp(0.031, 0.06, f) * spot, i: ((r * 0.37 + i * 0.618) % 1), skin: (v) => a.skin(k, smoothstep(0.32, 0.82, (v * l) / tl)) });
      }
    }
    // gold scales over where they grow, and behind them the short brown tail that holds it all up
    for (let r = 0; r < 4; r++) { const n = 9 - r; for (let i = 0; i < n; i++) { const m = ((i + (r % 2) * 0.5) / (n - 0.5)) * 1.8 - 0.9, a = ray(s, o, m, 0.07), l = tl * (0.24 - 0.045 * r); feather(k, 'scale', { line: [a.at(-0.03).addScaledVector(a.out, 0.04 + 0.006 * r), a.at(l).addScaledVector(a.out, 0.052 + 0.005 * r)], out: a.out, wide: 0.03, tip: 0.1, fine: 0, i: Math.abs(m), skin: a.skin(k, 0) }); } }
    for (let i = 0; i < 13; i++) { const m = (i / 12) * 2 - 1, a = ray(s, o, m, 0.045), l = 0.34 * Math.sqrt(k.b('tail')) * (1 - 0.12 * m * m); feather(k, 'stiff', { line: [a.at(0).addScaledVector(a.out, -0.014 - 0.002 * (i % 2) - 0.046 * Math.abs(m)), a.at(l).addScaledVector(a.out, -0.03 - 0.002 * (i % 2) - 0.046 * Math.abs(m))], out: a.out, wide: 0.036, tip: 0.1, fine: 1, i: Math.abs(m), skin: a.skin(k, 0) }); }
    return;
  }
  if (o.tail === 'wheel') {
    const row = (kind: string, n: number, l: number, wide: number, lift: number, fine: 0 | 1 | 2) => { for (let i = 0; i < n; i++) { const m = (i / (n - 1)) * 2 - 1, a = ray(s, o, m, 0.055), len = l * (1 - 0.08 * m * m); feather(k, kind, { line: [a.at(-0.01).addScaledVector(a.out, lift + (i % 2) * 0.002 - 0.008 * Math.abs(m)), a.at(len).addScaledVector(a.out, lift * 0.8 + (i % 2) * 0.002 - 0.008 * Math.abs(m))], out: a.out, wide, tip: 0.02, droop: 0.02, fine, i: Math.abs(m), skin: a.skin(k, 0) }); } }, w = 0.054 * (0.4 + 0.6 * k.b('tail'));
    row('tail', Math.round(18 * far), tl, w / far, 0, 2);
    row('uppertail', Math.round(15 * far), tl * 0.62, w / far, 0.012, 1);
    row('uppertail', Math.round(12 * far), tl * 0.4, w / far, 0.022, 1);
    row('uppertail', Math.round(9 * far), tl * 0.24, w / far, 0.031, 0);
    row('undertail', Math.round(11 * far), tl * 0.36, w / far, -0.014, 0);
    return;
  }
  if (o.tail === 'long') {
    // the middle ones all the way along both bones, the others shorter and shorter
    const chain = k.chain(k.skel.roles.tail), n = 13;
    for (let i = 0; i < n; i++) { const m = (i / (n - 1)) * 2 - 1, e = Math.abs(m), a = ray(s, o, m, 0.032), l = tl * (e < 0.05 ? 1 : lerp(0.94, 0.3, Math.pow(e, 0.62))), line = [0, 0.3, 0.6, 1].map((v) => a.at(l * v).addScaledVector(a.out, 0.016 * (1 - e) + (i % 2) * 0.002 + 0.05 * l * Math.sin(Math.PI * v))), c = curve(line); feather(k, 'tail', { line, out: a.out, wide: lerp(0.043, 0.03, e), tip: 0.62, cup: 0.4, fine: e < 0.5 ? 3 : 2, i: e, skin: e < 0.4 ? (v) => chain(c(v)) : a.skin(k, 0) }); }
    for (let r = 0; r < 3; r++) for (let i = 0; i < 7 - r; i++) { const m = ((i + (r % 2) * 0.5) / (6.5 - r)) * 1.8 - 0.9, a = ray(s, o, m, 0.05), l = 0.2 - 0.04 * r; feather(k, 'uppertail', { line: [a.at(-0.03).addScaledVector(a.out, 0.022 + 0.006 * r), a.at(l).addScaledVector(a.out, 0.03 + 0.004 * r)], out: a.out, wide: 0.027, tip: 0.35, fine: 0, i: Math.abs(m), skin: a.skin(k, 0) }); }
    return;
  }
  const quail = o.build === 'quail', guinea = o.build === 'guinea';
  tailFan(k, { n: 11, len: (m) => tl * (1 - 0.22 * m * m), wide: quail ? 0.03 : 0.036, open: 15, tent: guinea ? 50 : 34, droop: guinea ? 0.1 : 0.03, tip: 0.12, coverts: 2 });
  // (`fan` in the plan's clips would turn its roof the wrong way as it opens)
  birdOf(k.skel).tent = 0;
}
/** The first down, and wings no longer than a thumb. */
function down(k: Kit, B: Build, hs: number, S: BillLine): void {
  const o = { len: 0.05 * k.b('fluff'), wide: 0.015, thick: 0.6, gap: 0.0262, rise: 0.4, droop: 0.12, vary: 0.8 }, eye = k.j('LeftEye'), front = S.line[0][2] + 0.012, low = k.j('Head')[1] + 0.03 * hs, wl = k.b('wings');
  k.shag((q) => (q.part === 'trunk' || (q.part === 'neck' && q.s < 0.9) ? 1 : q.part === 'thigh' ? 0.8 : 0), { ...o, way: (_p, n) => [n.x * 0.2, -0.45, -0.9] });
  k.shag((q) => (q.part === 'head' && Math.hypot(Math.abs(q.x) - eye[0], q.y - eye[1], q.z - eye[2]) > B.eye * hs * 1.6 && q.z < front ? 1 : 0), { ...o, len: 0.036, wide: 0.0125, gap: 0.0238, rise: 0.3, way: (p, n) => [n.x * 0.2, p.y < low ? -0.6 : 0, -0.9] });
  wing(k, { long: B.wing.map((l) => l * wl) as V5, wide: 0.022, primaries: 6, secondaries: 6, tertials: 2, coverts: 2, off: 0.018, thick: 0.022 });
}
/** What stands on the head, hangs from it, or lies round it. */
function headgear(k: Kit, B: Build, hs: number, o: Record<string, string>): void {
  const h = k.local('Head', hs), H = k.on('Head'), big = k.b('crest'), e = k.j('LeftEye'), r = B.eye * hs;
  // stalks with a little fan on each, like pins in a cushion
  if (o.crest === 'crown') crest(k, { from: h(0, 0.05, 0.036), to: h(0, 0.04, -0.006), len: (q) => 0.105 * hs * big * (0.86 + 0.14 * Math.sin(Math.PI * q)), wide: 0.0135 * hs * (0.6 + 0.4 * big), n: 11, lean: [64, 138], spread: 9, stalk: 0.12, tip: 0, droop: 0 });
  if (o.crest === 'plume') for (let i = 0; i < 3; i++) { const l = 0.118 * hs * big * (1 - 0.13 * i), a = v3(h(0.002 * (i - 1), 0.072, 0.05 - 0.007 * i)), u = i - 1; feather(k, 'crest', { line: [0, 0.3, 0.6, 0.85, 1].map((v) => a.clone().add(new Vector3(u * 0.012 * v, l * (1.06 * v - 0.62 * v * v * v), l * (0.02 * v + 0.72 * v * v * v)))), out: [u * 0.6 + 0.35, 0.3, -0.8], wide: 0.017 * hs * (0.6 + 0.4 * big), tip: 0.05, stalk: 0.22, cup: 0.5, fine: 1, i: i / 2, skin: k.on('Crest') }); }
  if (o.crest === 'mane') for (let i = 0; i < 30; i++) { const f = i / 29, u = ((i * 0.618) % 1) * 2 - 1, a = k.flesh.onto(v3(h(u * 0.024, 0.09, lerp(0.052, -0.03, f)))).p, l = lerp(0.12, 0.1, f) * hs * big, d = new Vector3(u * 0.26, 0.42 - 0.35 * f, -1).normalize(); feather(k, 'mane', { line: [0, 0.35, 0.7, 1].map((v) => a.clone().addScaledVector(d, l * v).add(new Vector3(0, -l * 0.42 * v * v, 0))), out: [u * 0.6, 1, 0.2], wide: 0.0095 * hs, tip: 0.75, cup: 0.3, fine: 4, i: f, skin: k.skel.skin({ Head: 0.5, Crest: 0.5 }) }); }
  if (o.crest === 'ears') k.sides((s) => { for (let i = 0; i < 3; i++) { const a = v3(h(s * (0.019 + 0.003 * i), 0.044 - 0.006 * i, 0.0)), l = (0.05 - 0.006 * i) * hs * big, d = new Vector3(s * 0.36, 0.62 - 0.12 * i, -0.8).normalize(); feather(k, 'crest', { line: [a, a.clone().addScaledVector(d, l * 0.5), a.clone().addScaledVector(d, l).add(new Vector3(0, l * 0.12, 0))], out: [s, 0.6, 0.2], wide: 0.0085 * hs, tip: 0.7, cup: 0.35, fine: 1, i: i / 2, skin: H }); } });
  if (o.crest === 'casque') k.spike('casque', [h(0, 0.02, 0.022), h(0, 0.05, 0.012), h(0, 0.062 + 0.026 * big, -0.012)], 0.019 * hs, H, { tip: 0.42, flat: 0.62, cols: 12, steps: 8, up: new Vector3(1, 0, 0) });
  if (o.cape === 'ruff') {
    // (a quail's neck has two bones, a peacock's four)
    const n = k.skel.roles.neck.map((b) => k.j(b));
    plumage(k, { kind: 'cape', line: [h(0, 0.006, -0.012), ...n.slice(1, 3).reverse(), [0, n[0][1] + 0.02, n[0][2]]], gap: 0.026, len: 0.105, wide: 0.032, tip: 0.02, rise: 0.12, fine: 1, lift: 0.01, way: (_p, q) => new Vector3(q.x * 0.5, -1, -0.5), where: ({ n: q, s }) => (q.z > 0.55 ? 0 : 0.62 + 0.5 * s) });
  }
  if (o.face === 'brow') k.sides((s) => k.bead('wattle', [s * (e[0] + r * 0.1), e[1] + r * 1.5, e[2] - r * 0.1], [r * 0.42, r * 0.85, r * 1.9], H, { rows: 8, cols: 12, turn: [6, 0, -14 * s], warp: (p) => { p.y += 0.45 * (1 - p.z * p.z) - 0.2; p.x += 0.12 * Math.sin(p.z * 11); } }));
  if (o.build === 'grouse') for (let i = 0; i < 16; i++) { const u = ((i * 0.618) % 1) * 2 - 1, f = i / 15, a = k.flesh.onto(v3(h(u * 0.02, -0.03, lerp(0.07, 0.03, f)))).p, l = 0.055 * hs * (0.8 + 0.4 * ((i * 0.37) % 1)); feather(k, 'crest', { line: [a, a.clone().add(new Vector3(u * 0.01, -l * 0.55, 0.004)), a.clone().add(new Vector3(u * 0.012, -l, -0.012))], out: [u * 0.5, 0.1, 1], wide: 0.0085 * hs, tip: 0.7, fine: 4, i: f, skin: H }); }
  if (o.build === 'turkey') {
    // what hangs over his bill, what hangs under it, and the beads round the foot of his neck
    const a = v3(h(0, 0.033, 0.066)), S = k.on('Snood');
    k.spike('wattle', [a.clone().add(new Vector3(0, -0.006, -0.014)), a.clone().add(new Vector3(0, 0.003 * hs, 0.009 * hs)), a.clone().add(new Vector3(0.012 * hs, -0.008 * hs, 0.024 * hs)), a.clone().add(new Vector3(0.022 * hs, -0.04 * hs, 0.026 * hs)), a.clone().add(new Vector3(0.023 * hs, -0.08 * hs, 0.022 * hs))], 0.0085 * hs, S, { tip: 0.8, cols: 9, steps: 14 });
    const N = k.skel.roles.neck.map((b) => k.j(b)), foot = N[0], n1 = N[1];
    const m = 9, n = 14, P = new Float32Array(m * n * 3), Q = new Float32Array(P.length), sk = (y: number) => { const w = clamp((h(0, -0.01, 0)[1] - y) / (0.06 * hs), 0, 1); return k.skel.skin({ Wattle: 0.35 + 0.4 * w, Head: 0.65 * (1 - w), Neck3: 0.25 * w + 0.0001 }); }, top = v3(h(0, -0.02, 0.06)), low = new Vector3(0, lerp(n1[1], N[2][1], 0.3), n1[2] + 0.052), skins: ReturnType<Kit['on']>[] = [];
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const f = i / (m - 1), a_ = (j / (n - 1)) * Math.PI * 2, c = top.clone().lerp(low, f).add(new Vector3(0, 0, 0.016 * Math.sin(Math.PI * f))), w = 0.0065 * hs * (0.7 + 0.5 * f) * (1 - 0.7 * Math.pow(f, 6)), d = 0.028 * hs * (0.75 + 0.35 * Math.sin(Math.PI * f)) * (1 - 0.6 * Math.pow(f, 6)), wob = 0.0035 * Math.sin(f * 15); P.set([Math.sin(a_) * w + wob * Math.max(0, Math.cos(a_)), c.y, c.z + Math.cos(a_) * d], (i * n + j) * 3); Q.set([Math.sin(a_), 0, Math.cos(a_) * 0.4], (i * n + j) * 3); skins.push(sk(c.y)); }
    addGrid(k.sink('wattle'), m, n, P, (i, j) => skins[i * n + j], { hint: Q });
    for (let i = 0; i < 26; i++) { const f = i / 25, q = ((i * 2.4) % TAU) - Math.PI, a_ = clamp(q, -2.3, 2.3), y = lerp(foot[1] + 0.03, foot[1] - 0.02, f), hit = k.flesh.hit([0, y, foot[2]], [Math.sin(a_), 0, Math.cos(a_)], 0.4); if (hit) k.bead('wattle', hit, (0.0115 + 0.006 * ((i * 0.37) % 1)) * (Math.cos(a_) > 0 ? 1.15 : 0.8), k.skinAt(hit), { rows: 6, cols: 8 }); }
    // a beard, on his breast, where no beard belongs
    const br = k.flesh.hit(v3(trunk(k)(0, -0.02, 0.1)), new Vector3(0, -0.12, 1), 1);
    if (br) for (let i = 0; i < 9; i++) { const u = (i / 8) * 2 - 1, w = ((i * 0.618) % 1) - 0.5, a0 = br.clone().add(new Vector3(u * 0.008, w * 0.012, -0.014)); k.spike('beard', [a0, a0.clone().add(new Vector3(u * 0.005, -0.012, 0.03)), a0.clone().add(new Vector3(u * 0.01, -0.07, 0.036 + 0.006 * w)), a0.clone().add(new Vector3(u * 0.014, -0.14 - 0.03 * Math.abs(w), 0.012))], 0.0052, k.on('Chest'), { tip: 0.3, cols: 5, steps: 8 }); }
  }
  if (o.build === 'guinea') k.sides((s, side) => k.bead('wattle', v3(k.j(side + 'Wattle')).add(new Vector3(s * 0.004, -0.013 * hs, 0.002)), [0.0042 * hs, 0.0175 * hs, 0.0115 * hs], k.on(side + 'Wattle'), { rows: 8, cols: 10, turn: [10, 24 * s, 16 * s] }));
}
