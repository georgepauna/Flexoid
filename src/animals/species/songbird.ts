import { Vector3 } from 'three';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { lathe, sheet } from '../../core/prims';
import { Barb, barb, beak, beakTo, BirdJoints, BirdWays, BIRD_CHANNELS, birdOf, claws, dangle, feather, globe, places, scales } from '../birds';
import { alive, beat, BIRD, carried, dangling, darts, fan, flight, over, settle, toes, tread, wings } from '../clips/bird';
import { curve as curveOf, Kit } from '../kit';
import { edge, noise, Spot } from '../paint';
import { airborne, along, band, between, big, bounding, Build, cap, clip, cloth, coat, crush, Cs, eyeline, eyeOf, facing, figure, finish, flower, foremost, gaze, HANG, hem, hops, HOPPING, HOPS, inBill, inside, jointsOf, KIN, ladder, Loc, locs, loop, made, neckRing, onHead, OPEN, outer, oval, PASTIMES, PERCHED, press, rimOf, SHUFFLE, SHUFFLING, sing, sitter, span, streak, swell, TIP, trunk, tuckLegs, upon, upright } from '../perchers';
import { APose, blinks, hold, keys, ramp, ring, wave } from '../pose';
import type { V3 } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';

// ---- five builds and their young -------------------------------------------------------------------------------------------------------------------
type Form = 'round' | 'swift' | 'climber' | 'fisher' | 'hummer' | 'young';
const TOES3 = (l: number): BirdJoints['toes'] => ({ In: [l * 0.8, -26], Mid: [l, 1], Out: [l * 0.82, 27], Back: [l * 0.74, 179] });
const TOES2 = (l: number): BirdJoints['toes'] => ({ In: [l * 0.85, -12], Mid: [l, 16], Out: [l * 0.9, 152], Back: [l * 0.7, 200] });
const PERCHING: BirdWays = { bob: 0, waddle: 1.2, legs: 'behind', neck: 0.5, beat: { rate: 6, up: 58, down: 44, fold: 0.6 }, open: { arm: -14, fore: 26, hand: -16, quills: [-98, -94, -82, -50, -18] }, fan: 26 };
const BUILDS: Record<Form, Build> = {
  // a ball on two sticks, with a head on it that is nearly another
  round: {
    joints: {
      body: [0.41, -0.035], hips: [0.34, -0.13], chest: [0.49, 0.06], neck: [[0.54, 0.095], [0.59, 0.115]], head: [0.63, 0.122], jaw: [0.675, 0.225], beak: [0.664, 0.385], eye: [0.099, 0.735, 0.202],
      tail: [[0.315, -0.2], [0.225, -0.43]],
      leg: { x: 0.068, foot: 0.08, hip: [0.3, -0.02], knee: [0.24, 0.045], hock: [0.142, -0.03], ball: [0.018, 0.022] }, toes: TOES3(0.122),
      wing: { x: [0.13, 0.19, 0.19, 0.152], shoulder: [0.54, 0.065], elbow: [0.41, -0.095], wrist: [0.485, 0.1], tip: [0.36, -0.055], lie: [-60, -57, -56, -58, -60] },
    },
    ways: PERCHING,
    trunk: [[0.19, 0.01, 0.1, 0.09, 0.1], [0.11, 0, 0.162, 0.13, 0.155], [-0.01, -0.01, 0.184, 0.13, 0.175], [-0.13, 0, 0.135, 0.095, 0.14]], stern: [0.052, 0.042],
    breast: [0.1, 0.055, 0.15, 0.125, 0.13], belly: [-0.02, 0.066, 0.152, 0.116, 0.16],
    neck: [0.146, 0.122, 0.1], skull: [0.082, 0.034, 0.126, 0.12, 0.134], cheek: [0.052, 0.036, 0.06, 0.078, 0.066, 0.08],
    thigh: [0.046, 0.052], shank: 0.0118, toe: 0.0108, wing: [0.19, 0.225, 0.235, 0.265, 0.225],
  },
  // made for the air: long, low, hardly a leg, and wings that cross over the tail
  swift: {
    joints: {
      body: [0.29, -0.03], hips: [0.25, -0.14], chest: [0.338, 0.085], neck: [[0.39, 0.135], [0.425, 0.155]], head: [0.455, 0.162], jaw: [0.495, 0.262], beak: [0.487, 0.345], eye: [0.089, 0.553, 0.236],
      tail: [[0.25, -0.24], [0.205, -0.5]],
      leg: { x: 0.056, foot: 0.064, hip: [0.215, -0.02], knee: [0.17, 0.035], hock: [0.09, -0.025], ball: [0.016, 0.012] }, toes: TOES3(0.096),
      wing: { x: [0.105, 0.156, 0.16, 0.115], shoulder: [0.395, 0.095], elbow: [0.312, -0.1], wrist: [0.345, 0.13], tip: [0.282, -0.12], lie: [-76, -75, -77, -80, -82] },
    },
    ways: { ...PERCHING, beat: { rate: 5, up: 56, down: 46, fold: 0.5 }, open: { arm: -8, fore: 34, hand: -38, quills: [-98, -95, -88, -72, -54] }, fan: 16 },
    trunk: [[0.2, 0.012, 0.09, 0.08, 0.088], [0.12, 0, 0.134, 0.106, 0.125], [0, -0.008, 0.142, 0.1, 0.13], [-0.13, 0, 0.1, 0.072, 0.094]], stern: [0.042, 0.032],
    breast: [0.12, 0.045, 0.118, 0.1, 0.12], belly: [-0.01, 0.045, 0.11, 0.09, 0.15],
    neck: [0.12, 0.102, 0.088], skull: [0.068, 0.034, 0.112, 0.098, 0.124], cheek: [0.045, 0.03, 0.046, 0.066, 0.056, 0.07],
    thigh: [0.034, 0.04], shank: 0.0104, toe: 0.0094, wing: [0.15, 0.2, 0.25, 0.42, 0.52],
  },
  // upright against a trunk, held by four claws and propped on its tail
  climber: {
    joints: {
      body: [0.43, -0.03], hips: [0.32, -0.1], chest: [0.54, 0.04], neck: [[0.625, 0.07], [0.69, 0.088]], head: [0.74, 0.096], jaw: [0.785, 0.195], beak: [0.776, 0.43], eye: [0.092, 0.84, 0.178],
      tail: [[0.27, -0.14], [0.055, -0.3]],
      leg: { x: 0.07, foot: 0.084, hip: [0.3, -0.01], knee: [0.24, 0.065], hock: [0.125, -0.005], ball: [0.018, 0.045] }, toes: TOES2(0.125),
      wing: { x: [0.112, 0.168, 0.165, 0.13], shoulder: [0.61, 0.05], elbow: [0.44, -0.095], wrist: [0.56, 0.09], tip: [0.385, -0.06], lie: [-42, -40, -39, -40, -42] },
    },
    ways: { ...PERCHING, beat: { rate: 5, up: 56, down: 44, fold: 0.7 } },
    trunk: [[0.19, 0.01, 0.092, 0.085, 0.09], [0.1, 0, 0.14, 0.112, 0.135], [-0.03, -0.008, 0.15, 0.108, 0.14], [-0.14, 0, 0.11, 0.078, 0.108]], stern: [0.05, 0.036],
    breast: [0.09, 0.045, 0.125, 0.11, 0.13], belly: [-0.03, 0.05, 0.122, 0.096, 0.15],
    neck: [0.114, 0.094, 0.082], skull: [0.078, 0.034, 0.112, 0.112, 0.132], cheek: [0.055, 0.03, 0.05, 0.066, 0.062, 0.074],
    thigh: [0.05, 0.054], shank: 0.0128, toe: 0.012, wing: [0.21, 0.25, 0.26, 0.29, 0.24],
  },
  // a head and a dagger, with a small bird behind them
  fisher: {
    joints: {
      body: [0.36, -0.045], hips: [0.285, -0.12], chest: [0.44, 0.035], neck: [[0.495, 0.065], [0.54, 0.085]], head: [0.575, 0.095], jaw: [0.625, 0.212], beak: [0.61, 0.565], eye: [0.106, 0.695, 0.195],
      tail: [[0.245, -0.17], [0.175, -0.29]],
      leg: { x: 0.064, foot: 0.076, hip: [0.245, -0.02], knee: [0.195, 0.045], hock: [0.095, -0.015], ball: [0.018, 0.03] }, toes: TOES3(0.1),
      wing: { x: [0.12, 0.178, 0.178, 0.14], shoulder: [0.5, 0.05], elbow: [0.36, -0.095], wrist: [0.445, 0.085], tip: [0.31, -0.06], lie: [-52, -50, -49, -51, -53] },
    },
    ways: { ...PERCHING, beat: { rate: 8, up: 50, down: 44, fold: 0.6 }, fan: 34 },
    trunk: [[0.17, 0.01, 0.1, 0.09, 0.1], [0.09, 0, 0.152, 0.122, 0.148], [-0.02, -0.01, 0.165, 0.118, 0.155], [-0.12, 0, 0.12, 0.085, 0.118]], stern: [0.052, 0.04],
    breast: [0.08, 0.05, 0.136, 0.115, 0.12], belly: [-0.02, 0.055, 0.135, 0.1, 0.14],
    neck: [0.142, 0.138, 0.13], skull: [0.09, 0.03, 0.13, 0.122, 0.15], cheek: [0.06, 0.05, 0.05, 0.08, 0.07, 0.09],
    thigh: [0.04, 0.046], shank: 0.0112, toe: 0.0112, wing: [0.19, 0.215, 0.22, 0.235, 0.18],
  },
  // two grams of it, and most of that is wings and temper
  hummer: {
    joints: {
      body: [0.33, -0.04], hips: [0.265, -0.115], chest: [0.405, 0.035], neck: [[0.46, 0.068], [0.51, 0.088]], head: [0.55, 0.1], jaw: [0.6, 0.2], beak: [0.6, 0.6], eye: [0.092, 0.648, 0.18],
      tail: [[0.225, -0.165], [0.115, -0.36]],
      leg: { x: 0.05, foot: 0.056, hip: [0.225, -0.02], knee: [0.175, 0.035], hock: [0.085, -0.01], ball: [0.015, 0.025] }, toes: TOES3(0.078),
      wing: { x: [0.098, 0.142, 0.146, 0.112], shoulder: [0.46, 0.045], elbow: [0.37, -0.03], wrist: [0.4, 0.07], tip: [0.27, -0.06], lie: [-55, -53, -52, -53, -54] },
    },
    ways: { ...PERCHING, beat: { rate: 11, up: 52, down: 52, fold: 0.05 }, open: { arm: -30, fore: 30, hand: -10, quills: [-98, -94, -84, -52, -22] }, fan: 18 },
    trunk: [[0.17, 0.01, 0.082, 0.075, 0.08], [0.09, 0, 0.122, 0.1, 0.118], [-0.02, -0.008, 0.126, 0.092, 0.116], [-0.12, 0, 0.088, 0.064, 0.085]], stern: [0.04, 0.032],
    breast: [0.09, 0.04, 0.11, 0.095, 0.105], belly: [-0.02, 0.04, 0.1, 0.08, 0.125],
    neck: [0.1, 0.086, 0.076], skull: [0.075, 0.03, 0.108, 0.102, 0.122], cheek: [0.05, 0.032, 0.045, 0.062, 0.056, 0.066],
    thigh: [0.03, 0.034], shank: 0.0098, toe: 0.009, wing: [0.13, 0.16, 0.22, 0.4, 0.46],
  },
  young: undefined as unknown as Build,
};
BUILDS.young = BUILDS.round;
const formOf = (t: Traits): Form => t.options.form as Form;
const headOf = (t: Traits): number => t.body.head * (1 + 0.16 * t.toon);
/** Its joints, the tail cocked up by its slider. */
const joints = (t: Traits): BirdJoints => { const j = jointsOf(BUILDS[formOf(t)], t, headOf(t)), a = ((t.body.cock ?? 0) * Math.PI) / 180, [y, z] = j.tail[0]; return a ? { ...j, tail: j.tail.map(([u, v]) => [y + (u - y) * Math.cos(a) - (v - z) * Math.sin(a), z + (v - z) * Math.cos(a) + (u - y) * Math.sin(a)]) } : j; };
const loc = locs((t) => new Loc(joints(t), headOf(t)));

/** What a bill is like by its name: [half width, height, depth of the lower one, how full, hook, bend, where its tip begins, nostril]. */
const BILLS: Record<string, Five8> = {
  slim: [0.023, 0.021, 0.0145, 0.95, 0.07, 0.05, 0.62, 0.26], cone: [0.044, 0.05, 0.036, 0.74, 0.05, 0.12, 0.72, 0.2], chisel: [0.026, 0.03, 0.023, 0.7, 0.0, 0, 0.7, 0.2], dagger: [0.036, 0.037, 0.029, 0.98, 0.02, 0.01, 0.82, 0.16], needle: [0.0145, 0.013, 0.0095, 0.45, 0.03, 0.05, 0.85, 0], gape: [0.05, 0.024, 0.018, 1.1, 0.12, 0.05, 0.7, 0.36],
};
type Five8 = [number, number, number, number, number, number, number, number];

// ---- the coats -------------------------------------------------------------------------------------------------------------------------------------
type Coat = (p: Spot, c: Cs, l: Loc, b: Barb | null, t: Traits) => void;
/** The back, the belly, and the wing and the tail as most of them have it. */
const plain: Coat = (p, c, l, b) => {
  p.set(c.coat).mix(c.breast, inside(l.over(Math.min(0.03 - l.y, (l.fore - 2) / 400), (l.fore - 4) / 400, (12 - l.round) / 500), 0.004)).mix(c.belly, inside(l.over(-1, -1, Math.min((-14 - l.round) / 500, 0.07 - l.along)), 0.004));
  if (l.high > 0.7) p.mix(c.crown, inside(l.y - 0.03 + 0.3 * Math.max(0, l.z)));
  if (!b) return;
  if (b.kind === 'primary') p.set(c.wing).mix(c.bar, 0.8 * edge(b.u, 0.62, 0.1));
  if (b.kind === 'secondary') p.set(c.wing).mix(c.bar, 0.7 * outer(b));
  if (b.kind === 'tertial') p.set(c.wing).mix(c.bar, 0.8 * rimOf(b));
  if (b.kind === 'covert' || b.kind === 'lesser') p.set(c.coat).mix(c.wing, b.kind === 'covert' ? 0.6 : 0.2);
  if (b.kind === 'under') p.set(c.lining);
  if (b.kind === 'tail') p.set(c.tail);
  if (b.kind === 'uppertail') p.set(c.rump);
  if (b.kind === 'undertail') p.set(c.belly);
};
const COATS: Record<string, Coat> = {
  plain,
  redbreast(p, c, l, b, t) {
    plain(p, c, l, b, t);
    if (big(b) || b?.kind === 'tail') return;
    // from the forehead round the eye and down over the breast, and a grey seam between it and the brown
    const d = l.over(l.z - 0.03 - 1.1 * Math.max(0, l.y - 0.1) + 0.32 * Math.max(0, 0.1 - l.y), (l.fore + 12) / 700, Math.min(l.along - 0.005 + 0.0008 * (l.round + 60), (24 - l.round) / 700));
    p.mix(c.side, inside(d + 0.026)).mix(c.mark, inside(d));
  },
  bibbed(p, c, l, b, t) {
    // a cock sparrow: a grey cap, a chestnut scarf behind the eye, a black bib under white cheeks
    plain(p, c, l, b, t);
    if (l.high > 0.4 && !big(b)) {
      p.mix(c.mark, inside(Math.min(l.y + 0.03, l.z + 0.1 - 0.35 * l.y)));
      p.mix(c.cheek, inside(oval(l, 0.036, 0.035, 0.066, 0.092, -14), 0.008));
      p.mix(c.crown, inside(l.y - 0.146 - 0.3 * Math.max(0, 0.05 - l.z) + 0.1 * Math.max(0, l.z - 0.1)));
      p.mix(c.dark, eyeline(l, 0.02, 1, 0.012, 0.32));
    }
    if (!big(b)) p.mix(c.dark, inside(l.over(Math.min(l.z - 0.09 + 0.3 * (l.y - 0.04), 0.06 - l.y), (l.fore - 50) / 400, Math.min(l.along - 0.15, (-l.round - 58) / 400)), 0.008));
    if (!b) return;
    if ((b.kind === 'body' || b.kind === 'ruff') && l.round > 22 && l.high < 0.6) p.mix(c.dark, 0.85 * streak(b));
    if (b.kind === 'lesser') p.set(c.mark);
    if (b.kind === 'covert') { p.set(c.mark).mix(c.dark, 0.7 * streak(b, 0.5)); if (b.i < 0.62 && b.v > 0.7) p.set(c.light); }
    if (b.kind === 'tertial' || b.kind === 'secondary') p.mix(c.dark, 0.6 * streak(b, 0.6));
  },
  capped(p, c, l, b, t) {
    // a blue cap over white cheeks, tied under the chin with a dark ribbon that goes through the eye
    plain(p, c, l, b, t);
    if (!big(b) && b?.kind !== 'tail') {
      if (l.high > 0.42) {
        const cheek = oval(l, 0.056, 0.05, 0.07, 0.13, -4), up = l.y - 0.108 - 0.1 * (l.z - 0.08);
        if (l.y > -0.035 && l.z < -0.02) p.set(c.side);
        p.mix(c.dark, inside(cheek + 0.03)).mix(c.cheek, inside(cheek));
        p.mix(c.cheek, inside(up)).mix(c.crown, inside(Math.min(l.y - 0.146 - 0.35 * Math.max(0, l.z - 0.075) - 0.25 * Math.max(0, -l.z - 0.02), 0.15 - l.z)));
        p.mix(c.dark, inside(0.034 - Math.hypot((l.z - 0.16) * 0.8, l.y - 0.02, l.x * 0.9)));
        p.mix(c.dark, eyeline(l, 0.0145, 1, 0.2, 0.1));
      }
      p.mix(c.dark, inside(l.over(Math.min(0.026 - l.y, l.z - 0.075 - 0.4 * l.x), (l.fore - 60) / 400, Math.min(l.along - 0.17, (-l.round - 66) / 400)), 0.008));
      if (l.high < 0.1 && l.round < -76 && l.along < 0.16) p.mix(c.dark, 0.8);
    }
    if (!b) return;
    if (b.kind === 'covert') { p.set(c.wing); if (b.v > 0.72 && b.i < 0.66) p.set(c.light); }
    if (b.kind === 'lesser') p.set(c.wing).mix(c.crown, 0.5);
  },
  goldwing(p, c, l, b, t) {
    // a red face, a white cheek, a black hood; and gold in the wing
    plain(p, c, l, b, t);
    if (l.high > 0.45 && !big(b)) {
      p.set(l.fore < -10 && l.z < -0.03 ? c.coat : c.cheek);
      p.mix(c.dark, Math.max(inside(oval(l, 0.115, -0.022, 0.098, 0.062, 0)), inside(l.y - 0.15)));
      p.mix(c.cheek, inside(oval(l, 0.05, 0.026, 0.085, 0.056, -10)));
      p.mix(c.mark, inside(0.107 - Math.hypot(l.z - 0.168, (l.y - 0.085) * 0.95, l.x * 0.25)));
      p.mix(c.dark, Math.max(eyeline(l, 0.017, 1, -0.012, 0.25), inside(0.05 - Math.hypot(l.z - 0.15, (l.y - 0.05) * 0.9, l.x))));
    }
    if (!b) return;
    if (b.kind === 'body' && l.round < -10 && l.along > 0.0) p.mix(c.coat, l.round > -56 - 60 * (0.1 - l.along) ? 0.75 : 0);
    if (b.kind === 'primary') p.set(c.wing).mix(c.bar, span(b.v, 0.16, 0.62) * edge(Math.abs(b.u), 0.12, 0.05)).mix(c.light, TIP(b, 0.9));
    if (b.kind === 'secondary' || b.kind === 'tertial') p.set(c.wing).mix(c.bar, b.kind === 'secondary' ? span(b.v, 0.1, 0.56) : 0).mix(c.light, TIP(b, 0.86));
    if (b.kind === 'covert') { p.set(c.wing); if (b.i > 0.12 && b.v > 0.45 && b.i < 0.9) p.set(c.bar); }
    if (b.kind === 'lesser') p.set(c.wing);
    if (b.kind === 'tail') p.set(c.wing).mix(c.light, edge(b.v, 0.86, 0.03));
    if (b.kind === 'uppertail') p.set(c.light);
  },
  masked(p, c, l, b, t) {
    plain(p, c, l, b, t);
    // a black mask about the root of the bill
    if (!big(b)) p.mix(c.dark, inside(0.07 - Math.hypot((l.z - 0.155) * 0.8, (l.y - 0.042) * 0.9, l.x * 0.85)) * (l.high > 0.4 ? 1 : 0));
    if (b && (b.kind === 'body' || b.kind === 'ruff') && l.round > 20) p.mix(c.side, 0.45 * rimOf(b));
  },
  swallow(p, c, l, b, t) {
    plain(p, c, l, b, t);
    if (b && (big(b) || b.kind === 'tail')) { if (b.kind === 'tail') p.mix(c.light, b.i < 0.95 ? span(b.v, 0.62, 0.78) * edge(b.u, -0.1, 0.1) : 0); if (b.kind === 'under') p.set(c.lining); return; }
    p.set(c.coat).mix(c.belly, inside(l.over(-1, -1, Math.min((4 - l.round) / 400, 0.105 - l.along))));
    if (l.high > 0.1) p.mix(c.mark, Math.max(inside(0.062 - Math.hypot((l.z - 0.15) * 0.8, (l.y - 0.12) * 1.1, l.x * 0.7)), inside(l.over(Math.min(0.05 - l.y, l.z - 0.03 + 0.5 * l.y), (l.fore - 34) / 400, -1))));
  },
  barred(p, c, l, b, t) {
    // brown, and ruled all over with fine dark lines
    plain(p, c, l, b, t);
    if (!big(b)) p.mix(c.throat, inside(l.over(Math.min(0.055 - l.y - 0.35 * (l.z - 0.05), l.z + 0.035 + 0.35 * l.y), (l.fore - 2) / 400, Math.min(l.along - 0.13, (-l.round - 6) / 400))));
    if (l.high > 0.5 && !big(b)) {
      p.mix(c.crown, inside(l.y - 0.055 + 0.35 * (l.z - 0.05)));
      p.mix(c.light, inside(Math.min(0.0145 - Math.abs(l.ey - 0.046 - 0.05 * l.ez + 2.2 * l.ez * l.ez), 0.15 + l.ez)));
      p.mix(c.dark, 0.6 * eyeline(l, 0.0125, 1, 0.09, 0.1));
    }
    if (!b) return;
    if (/primary|secondary|tertial/.test(b.kind)) p.set(c.bar).mix(c.dark, 0.9 * ladder(b.v, 11, 0.5));
    if (b.kind === 'covert') p.set(c.coat).mix(c.dark, 0.75 * ladder(b.v, 3.4, 0.4)).mix(c.light, 0.7 * (b.v > 0.86 && Math.abs(b.u) < 0.5 ? 1 : 0));
    if (b.kind === 'tail' || b.kind === 'uppertail') p.set(c.tail).mix(c.dark, 0.9 * ladder(b.v, b.kind === 'tail' ? 8 : 3, 0.45));
    if (b.kind === 'body' && l.along < 0.05) p.mix(c.dark, (l.round < -20 ? 0.4 : 0.5) * ladder(b.v, 2.6, 0.38));
  },
  bluejay(p, c, l, b, t) {
    plain(p, c, l, b, t);
    // a white face with a black ring round it that hangs down on the breast as a necklace
    const ring = l.over(oval(l, 0.045, 0.045, 0.1, 0.105, 0), (l.fore + 22) / 500, Math.min(l.along - 0.13, (24 - l.round) / 500));
    if (!big(b)) {
      if (l.high > 0.1) p.mix(c.cheek, inside(ring));
      p.mix(c.dark, inside(0.0125 - Math.abs(ring)) * (l.y > 0.12 ? 0 : 1));
      if (l.high > 0.55) p.mix(c.crown, inside(l.y - 0.132 - 0.12 * (l.z - 0.05))).mix(c.dark, Math.max(eyeline(l, 0.012, 1, 0.1, 0.12), inside(0.068 - Math.hypot((l.z - 0.16) * 0.9, l.y - 0.055, l.x))));
    }
    if (!b) return;
    if (/primary|secondary|tertial|tail/.test(b.kind)) { p.set(b.kind === 'tail' ? c.tail : c.wing).mix(c.dark, 0.92 * ladder(b.v, b.kind === 'tail' ? 9 : 8, 0.28)); if (b.kind !== 'primary') p.mix(c.light, TIP(b, 0.88)); }
    if (b.kind === 'covert') { p.set(c.wing).mix(c.dark, 0.9 * ladder(b.v, 4, 0.3)); if (b.v > 0.8 && b.i < 0.66) p.set(c.light); }
    if (b.kind === 'lesser') p.set(c.coat);
    if (b.kind === 'crest') p.set(c.crown);
  },
  pied(p, c, l, b, t) {
    // black and white in big pieces, and red where it matters
    plain(p, c, l, b, t);
    if (!big(b)) {
      if (l.high > 0.35) {
        const cheek = oval(l, 0.062, 0.02, 0.056, 0.095, 0);
        p.set(l.fore < 20 || l.y > 0.02 ? c.dark : c.throat).mix(c.cheek, inside(cheek)).mix(c.throat, inside(Math.min(-0.004 - l.y - 0.2 * Math.max(0, 0.05 - l.z), (l.fore - 24) / 400)));
        p.mix(c.cheek, inside(Math.min(0.058 - Math.hypot(l.z - 0.13, (l.y - 0.1) * 0.9, l.x * 0.4), l.y - 0.045)));
        p.mix(c.mark, inside(oval(l, 0.115, -0.09, 0.045, 0.034, 0)));
        p.mix(c.light, inside(oval(l, 0.0, -0.075, 0.032, 0.03, 0)));
      }
      if (l.high <= 0.35) p.mix(c.dark, inside(l.over(-1, (18 - Math.abs(l.fore - 14)) / 400, Math.min((16 - Math.abs(l.round + 2)) / 400, l.along - 0.1))));
      p.mix(c.mark, inside(l.over(-1, -1, Math.min((-l.round - 20) / 400, -0.075 - l.along))) * (p.part === 'thigh' ? 0 : 1));
    }
    if (!b) return;
    if (b.kind === 'undertail') p.set(c.mark);
    if (/primary|secondary|tertial/.test(b.kind)) p.set(c.wing).mix(c.light, 0.95 * ladder(b.v, 6, 0.42) * edge(Math.abs(b.u), 0.2, 0.1));
    if (b.kind === 'covert' || b.kind === 'lesser') p.set(c.wing).mix(c.light, b.kind === 'covert' && b.i < 0.34 ? 1 : b.kind === 'lesser' && b.i > 0.7 ? 0 : 0);
    if (b.kind === 'tail') p.set(c.wing).mix(c.light, b.i > 0.6 ? 0.9 * ladder(b.v, 5, 0.5) : 0);
  },
  jewel(p, c, l, b, t) {
    // a piece of the river: blue over orange, spotted with light
    plain(p, c, l, b, t);
    if (!big(b) && b?.kind !== 'tail') {
      const spot = b ? 0 : edge(Math.sin(l.z * 190) * Math.sin(l.y * 170 + (Math.floor((l.z * 190) / Math.PI) % 2) * 1.57 + l.x * 90), 0.45, 0.15);
      if (l.high > 0.4) {
        p.set(c.crown).mix(c.sheen, 0.75 * spot);
        p.mix(c.throat, inside(Math.min(0.018 - l.y + 0.12 * l.z, (l.fore - 2) / 400)));
        p.mix(c.mark, Math.max(inside(oval(l, 0.077, -0.004, 0.027, 0.062, 8)), inside(Math.min(0.02 - Math.abs(l.ey - 0.0), l.ez - 0.026, 0.09 - l.ez))));
        p.mix(c.light, inside(oval(l, 0.052, -0.09, 0.034, 0.036, 30)));
      } else p.mix(c.throat, inside(l.over(1, (l.fore - 26) / 400, -0.02)));
      if (l.high < 0.3 && l.round > 62) p.set(c.sheen);
    }
    if (!b) return;
    if (b.kind === 'covert' || b.kind === 'lesser') p.set(c.wing).mix(c.sheen, b.v > 0.55 && b.v < 0.86 && Math.abs(b.u) < 0.45 ? 0.95 : 0);
    if (b.kind === 'uppertail') p.set(c.sheen);
  },
  gorget(p, c, l, b, t) {
    plain(p, c, l, b, t);
    if (big(b) || b?.kind === 'tail') { if (b && b.kind !== 'covert' && b.kind !== 'lesser') p.mix(c.sheen, 0.25 * edge(b.u, 0.3, 0.2)); return; }
    // a throat of small mirrors, a white collar under it
    const d = l.over(Math.min(0.056 - l.y - 0.25 * Math.max(0, 0.05 - l.z), l.z + 0.02 - 0.3 * l.y), (l.fore - 10) / 400, Math.min(l.along - 0.13, (-14 - l.round) / 500)), w = l.over(Math.min(0.02 - l.y, l.z + 0.05), (l.fore + 6) / 400, Math.min(l.along - 0.07, (4 - l.round) / 500));
    if (l.high > 0.6 && l.y > 0.03) { p.set(c.crown).mix(c.light, 0.9 * edge(0.011 - Math.hypot(l.ez + 0.045, (l.ey - 0.002) * 1.2), 0, 0.006)); }
    p.mix(c.light, edge(w, 0, 0.006));
    if (d > 0) { const f = Math.sin(l.y * 230 + (Math.floor(l.z * 70 + l.x * 40) % 2) * 1.5) * 0.5 + 0.5; p.mix(c.mark, edge(d, 0, 0.006)).tone(b ? 1 : 0.8 + 0.42 * edge(f, 0.4, 0.25)); if (b) p.mix(c.bar, 0.55 * edge(b.u, 0.1, 0.3)); }
    else if (b && l.round > 0) p.mix(c.sheen, 0.5 * edge(b.u, 0.0, 0.4));
  },
  speckled(p, c, l, b, t) {
    plain(p, c, l, b, t);
    if (big(b) || b?.kind === 'tail') { if (b && b.kind === 'covert' && b.v > 0.7) p.set(c.light); return; }
    if (b) p.mix(l.round < -5 || l.fore > 20 ? c.dark : c.light, (l.round < -5 || l.fore > 20 ? 0.62 : 0.8) * edge(b.v, 0.62, 0.05) * (1 - edge(Math.abs(b.u), 0.5, 0.2)));
    else if (l.high > 0.5) { const n = Math.sin(l.z * 150 + 3 * noise(p.x, p.y, p.z, 0.05, 1)) * Math.sin(l.y * 130 + l.x * 100); p.mix(l.y > 0.1 ? c.light : c.dark, 0.5 * edge(n, 0.42, 0.12)); p.mix(c.light, 0.8 * edge(0.017 - Math.hypot(l.ez, l.ey) + 0.024, 0, 0.006)); }
  },
};

// ---- what they do ----------------------------------------------------------------------------------------------------------------------------------
/** Against an upright trunk ahead of it: held by its claws, propped on its tail. `off` further out from it. */
function cling(p: APose, a: ClipContext, off = 0): void {
  const { slope } = birdOf(p.skel);
  p.through = true;
  p.up += 80 - slope;
  p.y += 0.42;
  p.z -= off;
  dangling(p, '*', 1, [58 + 26 * off, 6 + 60 * off, 74, 172], 9);
  toes(p, { grip: 10 }, 'L');
  toes(p, { grip: 10 }, 'R');
  p.tail({ up: -26 - 20 * off });
  void a;
}
const CLIPS: Record<string, AnimalClip | null> = {
  ...PERCHED,
  Soar: null,
  Sneak: null,
  ...alive({
    ...HOPS,
    ...PASTIMES,
    Idle: clip('Stand', 'stand', 11, true, (p, t, u, a) => {
      carried(p, a);
      // never still for long: a look with one eye, a look with the other, a flick of the wings, a curtsy
      const left = darts(t, [[0, 0], [0.9, 28], [1.5, 46], [2.6, 12], [3.4, -30], [4.9, -52], [5.6, -20], [6.9, 24], [8.6, 38], [9.4, 6], [10.4, 0]], 0.09), tilt = darts(t, [[0, 0], [1.5, 17], [2.6, 0], [4.9, -20], [5.6, 0], [8.6, 12], [9.4, 0]], 0.09), up = darts(t, [[0, 0], [2.6, 9], [3.4, 0], [4.9, -9], [5.6, 6], [6.9, 0]], 0.09), dip = hold(t, 2.55, 2.68, 2.72, 2.95) + hold(t, 6.85, 6.98, 7.02, 7.25) + 0.7 * hold(t, 7.35, 7.46, 7.5, 7.7), flick = hold(t, 2.6, 2.68, 2.7, 2.85) + hold(t, 6.9, 6.98, 7, 7.15) + hold(t, 9.4, 9.48, 9.5, 9.65);
      over(p, a, 0.3 * wave(u));
      p.breathe(u * 5, 0.8);
      p.y -= 0.12 * dip;
      p.up -= 5 * dip;
      gaze(p, a, { left, tilt, up: up + 3 * dip }, { left: left * 0.002, keep: 0.5 });
      p.tail({ up: 16 * dip + 2 * wave(u * 5), left: 6 * ring(t - 9.45, 4, 0.6) });
      wings(p, a, { raise: 10 * flick, spread: 0.05 * flick });
      p.blink(blinks(t, 0.92, 2.62, 4.92, 6.92, 9.42));
    }),
    Call: sing('Sing', 5, [[0.45, 0.16, 0.5], [0.75, 0.12, 0.8], [1.0, 0.1, 0.3], [1.2, 0.1, 0.6], [1.45, 0.62, 0.9, 7], [2.45, 0.14, 0.2], [2.72, 0.14, 0.7], [2.98, 0.34, 1, 9], [3.6, 0.5, 0.4, 6]], { up: 20 }),
    HopAbout: clip('Hop about', 'tricks', 9, true, (p, t, u, a) => {
      carried(p, a);
      const { air } = hops(p, a, t, [[0.5, [0.08, 0.38, 14]], [1.0, [0.22, 0.72, 24]], [2.7, [0.16, 0.8, -28]], [3.15, [-0.1, 0.9, -60]], [4.7, [-0.38, 0.8, -112]], [5.15, [-0.46, 0.5, -150]], [5.6, [-0.34, 0.16, -186]], [7.1, [-0.18, 0.1, -276]], [7.6, [0, 0, -360]]], { time: 0.38, high: 0.3 });
      const left = darts(t, [[0, 0], [1.4, 30], [1.9, 42], [2.5, -20], [3.5, 26], [4.0, -36], [4.5, -30], [6.0, 32], [6.6, -30], [8.1, 20], [8.7, 0]], 0.09), tilt = darts(t, [[0, 0], [1.9, 20], [2.5, 0], [4.0, -22], [4.5, 0], [6.0, 14], [6.6, 0]], 0.09), peek = hold(t, 1.85, 1.95, 2.3, 2.45) + hold(t, 3.95, 4.05, 4.35, 4.5);
      p.breathe(u * 4, 0.7);
      p.up -= 7 * peek;
      gaze(p, a, { left, tilt, up: -13 * peek }, { keep: 0.3 });
      wings(p, a, { raise: 9 * air + 7 * hold(t, 6.55, 6.65, 6.7, 6.9), spread: 0.06 * air });
      p.tail({ up: 9 * air - 12 * hold(t, 6.55, 6.62, 6.66, 6.86) });
      p.blink(blinks(t, 1.42, 2.55, 4.05, 6.05, 8.15));
    }),
    PullWorm: clip('Pull up a worm', 'eat', 6, false, (p, t, _u, a) => {
      carried(p, a);
      // it listens with its head on one side; a stab; it leans back with all it weighs until the thing gives, and it is gone
      const listen = hold(t, 0.15, 0.3, 1.25, 1.4), down = keys(t, [[1.3, 0], [1.55, 1], [3.6, 1], [3.72, 0]]), tug = keys(t, [[1.7, 0], [2.2, 0.55], [2.4, 0.42], [2.9, 0.85], [3.05, 0.72], [3.5, 1], [3.6, 1], [3.7, 0]]), snap = ring(t - 3.64, 3, 0.6) * (t > 3.64 ? 1 : 0), eat = hold(t, 3.9, 4.1, 5.0, 5.4), gulp = [4.15, 4.42, 4.68].reduce((s, g) => s + hold(t, g - 0.08, g, g + 0.02, g + 0.13), 0);
      p.leg('*', { ahead: 0.24 * hold(t, 1.7, 1.95, 3.6, 3.8), out: 0.06 * hold(t, 1.7, 1.95, 3.6, 3.8) });
      p.y -= 0.14 * down;
      beakTo(p, a.L, down * (1 - 0.3 * tug), 0.05 + 0.1 * tug, 60 - 40 * tug);
      p.z -= 0.34 * tug - 0.26 * Math.max(0, -snap);
      p.up += 18 * tug + 12 * snap;
      if (down < 0.05) gaze(p, a, { up: -12 * listen + 26 * eat + 10 * gulp, left: 26 * listen, tilt: 24 * listen }, { ahead: 0.12 * listen, up: 0.1 * eat });
      p.jaw(24 * hold(t, 1.4, 1.5, 1.53, 1.6) + 5 * hold(t, 1.6, 1.7, 3.8, 4.0) + 20 * gulp);
      swell(p, { throat: 0.9 * hold(t, 4.3, 4.5, 4.9, 5.2) * (0.6 + 0.4 * wave(t * 3)), breast: 0.3 * tug });
      wings(p, a, { raise: 8 * tug + 34 * Math.abs(snap), spread: 0.06 * tug + 0.3 * Math.abs(snap) });
      p.tail({ up: 9 * down - 26 * tug });
      fan(p, 22 * tug + 10 * Math.abs(snap));
      p.blink(Math.max(blinks(t, 1.5, 3.66, 5.3), 0.4 * gulp));
    }, { into: 'Idle', marks: { stab: 1.52, snap: 3.64, swallow: 4.42 } }),
    FeedYoung: clip('Feed its young', 'tricks', 5, true, (p, t, u, a) => {
      carried(p, a);
      // over the edge of the nest, down each throat in turn; in between a look round for the cat
      const feeds: [number, number][] = [[0.7, 0.16], [1.75, -0.18], [2.8, 0.02]], in_ = feeds.reduce((s, [b]) => s + hold(t, b - 0.26, b, b + 0.34, b + 0.6), 0), side = feeds.reduce((s, [b, x]) => s + x * hold(t, b - 0.3, b, b + 0.34, b + 0.64), 0), pump = in_ * wave(t * 5), look = hold(t, 3.5, 3.7, 4.5, 4.75);
      p.y -= 0.12 * in_;
      p.up -= 17 * in_ - 5 * look;
      p.leg('*', { ahead: -0.06 * in_ });
      gaze(p, a, { up: -52 * in_, left: side * 60 + darts(t, [[0, 0], [3.6, 40], [4.1, -40], [4.6, 0]], 0.09) }, { up: -0.35 * in_ + 0.1 * look + 0.05 * pump, ahead: 0.5 * in_, left: side * 2 });
      p.jaw(17 * in_ + 5 * pump);
      swell(p, { throat: 0.5 * in_ + 0.35 * pump });
      wings(p, a, { raise: 8 * in_, spread: 0.06 * in_ });
      p.tail({ up: 12 * in_ - 5 * pump });
      p.breathe(u * 3, 0.6);
      p.blink(blinks(t, 0.5, 1.55, 2.6, 3.62, 4.12));
    }, { marks: { feed: 0.72 } }),
    Fly: bounding(4, 1, 0.55),
  } as Record<string, AnimalClip>),
};
const crested = (n: string, deg: number): AnimalClip => upon(n, (p) => void p.turn('Crest', deg));
/** What only some of them do. */
const OWN: Record<string, Record<string, AnimalClip | null>> = {
  sparrow: alive({ Call: sing('Chirp', 3.4, [[0.45, 0.12, 0.4], [0.95, 0.12, 0.5], [1.35, 0.1, 0.4], [1.6, 0.1, 0.6], [2.25, 0.16, 0.7]], { up: 8, wide: 31, jerk: 1.8, tail: 15 }) }),
  bluetit: alive({ Call: sing('Sing', 3.6, [[0.4, 0.14, 1], [0.7, 0.14, 0.9], [1.05, 0.9, 0.2, 9], [2.25, 0.12, 1], [2.5, 0.4, 0.3, 10]], { up: 12, jerk: 1.3, crest: 10 }), HangUpsideDown: HANG }),
  canary: alive({ Call: sing('Sing', 7, [[0.45, 0.9, 0.3, 6], [1.6, 0.8, 0.7, 8], [2.6, 0.12, 1], [2.85, 0.12, 0.6], [3.1, 0.12, 1], [3.4, 1.3, 0.9, 11], [4.95, 0.9, 0.5, 5], [6.0, 0.18, 1]], { up: 25, sway: 12, jerk: 0.6 }) }),
  goldfinch: alive({ Call: sing('Sing', 4.6, [[0.4, 0.1, 0.8], [0.62, 0.1, 0.4], [0.84, 0.1, 0.9], [1.1, 0.5, 0.5, 9], [1.9, 0.1, 1], [2.1, 0.1, 0.5], [2.35, 0.9, 0.8, 7], [3.5, 0.3, 0.3, 8]], { up: 16, sway: 28, jerk: 0.8 }) }),
  cardinal: alive({ Call: sing('Whistle', 5, [[0.45, 0.6, 1], [1.4, 0.6, 1], [2.35, 0.16, 0.4], [2.7, 0.16, 0.4], [3.05, 0.16, 0.4], [3.4, 0.16, 0.4], [3.75, 0.2, 0.3]], { up: 22, crest: 16, jerk: 1.1 }), Alert: crested('Alert', 20), Threaten: crested('Threaten', 24), Scared: crested('Scared', -26), Sleep: upon('Sleep', (p, t, u, a) => { PERCHED.Sleep!.fn(new APose(p.skel), t, u, a); swell(p, { breast: 0.65, belly: 0.75 }); p.turn('Crest', -24); }) }),
  bluejay: alive({ Call: sing('Scream', 3, [[0.4, 0.4, 0.5], [1.1, 0.4, 0.6], [1.8, 0.55, 0.9]], { up: 10, wide: 36, jerk: 2.4, tail: 18, wings: 0.5, crest: 26 }), Alert: crested('Alert', 24), Threaten: crested('Threaten', 28), Scared: crested('Scared', -28) }),
  wren: alive({ Call: sing('Sing', 5, [[0.35, 0.1, 0.8], [0.55, 0.1, 0.4], [0.75, 0.1, 0.9], [1.0, 1.0, 0.8, 12], [2.2, 0.1, 0.5], [2.4, 0.1, 1], [2.65, 1.4, 1, 13]], { up: 27, wide: 34, wings: 1, tail: -10, jerk: 1.5 }) }),
  swallow: {
    ...SHUFFLE,
    Hop: null,
    Soar: BIRD.Soar,
    ...alive({
      Call: sing('Twitter', 4.2, [[0.35, 0.07, 0.6], [0.52, 0.07, 0.9], [0.7, 0.07, 0.5], [0.88, 0.07, 0.8], [1.06, 0.07, 1], [1.3, 0.07, 0.6], [1.48, 0.07, 0.9], [1.8, 1.3, 0.3, 14]], { up: 14, jerk: 0.6, sway: 14 }),
      Fly: clip('Fly', 'air', 1.1, true, (p, _t, u, a) => {
        // three strokes with the whole long hand, and it lies on the air for a while
        const v = Math.min(u / 0.6, 1) * 3, rest = hold(u, 0.6, 0.68, 0.9, 1);
        p.y += 0.16 * (Math.sin(TAU * (u - 0.35)) - Math.sin(-TAU * 0.35));
        airborne(p, a, 5 * Math.cos(TAU * (u - 0.35)), { look: 2 });
        wings(p, a, between({ spread: 1, ...beat(v, birdOf(p.skel).ways.beat) }, { spread: 0.9, raise: 92, bend: 4, sweep: -8 }, rest));
      }, { speed: 11, tempo: false }),
      CatchFlies: clip('Catch flies on the wing', 'air', 2.6, true, (p, t, u, a) => {
        // over on one side, a snap, and over on the other
        const s = keys(t, [[0, 0], [0.4, 1], [0.8, 0.9], [1.3, -0.2], [1.7, -1], [2.1, -0.9], [2.6, 0]]), snap = hold(t, 0.62, 0.72, 0.76, 0.86) + hold(t, 1.92, 2.02, 2.06, 2.16), flap = hold(t, 0.95, 1.05, 1.4, 1.55) + hold(t, 2.2, 2.3, 2.6, 2.7) + (t < 0.2 ? 1 - ramp(t, 0.05, 0.2) : 0);
        p.y += 0.22 * wave(u * 2 - 0.2) - 0.22 * wave(-0.2);
        airborne(p, a, 9 * wave(u * 2), { bank: 46 * s, fan: 14 + 20 * Math.abs(s), left: 14 * s, look: 10 * snap });
        const f = beat(u * 13, birdOf(p.skel).ways.beat, 0.8);
        wings(p, a, between({ ...OPEN, raise: 94 - 8 * s, sweep: -10 * Math.max(0, s) }, { ...f, spread: 1 }, flap), 'L');
        wings(p, a, between({ ...OPEN, raise: 94 + 8 * s, sweep: -10 * Math.max(0, -s) }, { ...f, spread: 1 }, flap), 'R');
        p.jaw(38 * snap);
      }, { speed: 12, tempo: false, marks: { snap: 0.74, snap2: 2.04 } }),
    } as Record<string, AnimalClip>),
  },
  woodpecker: alive({
    Call: sing('Call', 2.6, [[0.35, 0.09, 0.6], [0.8, 0.09, 0.7], [1.2, 0.07, 0.5], [1.38, 0.07, 0.6], [1.56, 0.07, 0.7], [1.74, 0.07, 0.8]], { up: 6, wide: 26, jerk: 1.7 }),
    Drum: clip('Drum on a trunk', 'tricks', 5.6, true, (p, t, u, a) => {
      carried(p, a);
      // it lays its bill on, thinks, and then nobody can count them; the body is a spring between tail and claws
      const roll = hold(t, 0.55, 0.62, 1.55, 1.7) + hold(t, 3.35, 3.42, 4.35, 4.5), v = (t * 7.5) % 1, hit = roll * (v < 0.3 ? smoothstep(0, 0.3, v) : 1 - smoothstep(0.3, 1, v)), back = hold(t, 0.25, 0.5, 0.54, 0.62) + hold(t, 3.05, 3.3, 3.34, 3.42), left = darts(t, [[0, 0], [1.95, -34], [2.5, 30], [2.95, 0], [4.8, 24], [5.3, 0]], 0.09);
      cling(p, a, 0.05 * back);
      p.up += 7 * back - 3 * roll;
      gaze(p, a, { up: 5 + 12 * back - 7 * hit, left, tilt: left * 0.3 }, { ahead: -0.5 * back + 0.2 * roll + 0.55 * hit, up: 0.05 });
      p.tail({ left: 3 * wave(u * 2) });
      p.breathe(u * 4, 0.6);
      p.blink(Math.max(0.75 * roll, blinks(t, 2.0, 2.55, 4.85)));
    }, { marks: { drum: 0.6, drum2: 3.4 } }),
    HitchUp: clip('Climb a trunk', 'move', 1.6, true, (p, t, _u, a) => {
      carried(p, a);
      // the claws let go both at once, a jerk, and the tail has it again; twice, and a look round the trunk
      const j = hold(t, 0.12, 0.2, 0.22, 0.34) + hold(t, 0.72, 0.8, 0.82, 0.94), sit = hold(t, 0.02, 0.1, 0.11, 0.2) + hold(t, 0.62, 0.7, 0.71, 0.8);
      cling(p, a, 0.07 * j);
      p.y += 0.14 * j - 0.07 * sit;
      p.up += 5 * j;
      dangling(p, '*', 1, [58 + 34 * j, 6 - 24 * j, 74 + 20 * j, 172], 9);
      gaze(p, a, { up: 12 - 7 * j, left: darts(t, [[0, 0], [1.05, 28], [1.45, 0]], 0.09) }, { up: 0.16 * j, ahead: -0.1 });
      p.tail({ up: -10 * j });
      p.blink(blinks(t, 1.08));
    }, { speed: 0 }),
  }),
  kingfisher: {
    ...SHUFFLE,
    Hop: null,
    ...alive({
      Call: sing('Whistle', 2.4, [[0.35, 0.2, 0.7], [0.75, 0.2, 0.8], [1.12, 0.1, 0.9], [1.32, 0.1, 1], [1.52, 0.1, 0.9]], { up: 4, wide: 15, jerk: 2 }),
      Fly: clip('Fly', 'air', 0.15, true, (p, _t, u, a) => { p.y += 0.04 * Math.sin(TAU * (u - 0.3)) + 0.032; airborne(p, a, 1.5 * Math.sin(TAU * (u - 0.1)), { look: 0 }); wings(p, a, { spread: 1, ...beat(u, { up: 44, down: 38, fold: 0.55 }) }); }, { speed: 12, tempo: false }),
      Dive: clip('Dive for a fish', 'water', 2.6, false, (p, t, _u, a) => {
        // off the branch and over, the wings laid back; into the water (y = 0) like a thrown knife, and out of it with the wings first
        const over_ = ramp(t, 0.36, 0.72), out = ramp(t, 1.24, 1.55), crouch = hold(t, 0, 0.2, 0.24, 0.36), under = hold(t, 0.98, 1.04, 1.4, 1.5);
        const y = keys(t, [[0, 0], [0.26, 0], [0.5, 1.25], [0.62, 1.2], [1.0, -0.4], [1.16, -0.95], [1.32, -0.75], [1.7, 0.9], [2.0, 1.15], [2.6, 0.5]]), up = lerp(lerp(8 * hold(t, 0.28, 0.42, 0.5, 0.6), -78, over_), 24 * (1 - ramp(t, 1.8, 2.5)), out), air = ramp(t, 0.28, 0.4);
        carried(p, a);
        p.through = true;
        p.y += y - 0.26 * crouch;
        p.up -= 6 * crouch;
        flight(p, a, air, { up, fan: lerp(6, 32, out) });
        tuckLegs(p, air, up);
        gaze(p, a, { up: lerp(-10 * over_, 0, out) + (up < 0 ? up * 0.92 : up * 0.4) * air, left: 0 }, { ahead: 0.2 * air });
        const back = { spread: 0.22, raise: 15, fold: 0.6 }, w = beat((t - 0.26) / 0.16, birdOf(p.skel).ways.beat), v = beat((t - 1.3) / 0.2, birdOf(p.skel).ways.beat);
        const first = between({ spread: 0, raise: 0 }, { spread: 1, ...w }, ramp(t, 0.2, 0.32)), last = { spread: 1, ...v };
        wings(p, a, t < 1.2 ? between(first, back, ramp(t, 0.5, 0.72)) : between(back, last, ramp(t, 1.26, 1.44)));
        p.jaw(24 * hold(t, 0.98, 1.06, 1.1, 1.18) + 9 * ramp(t, 1.16, 1.24));
        p.blink(under);
      }, { into: 'Fly', marks: { leave: 0.3, splash: 0.9, catch: 1.14, out: 1.5 } }),
      BeatFish: clip('Beat a fish on the branch', 'eat', 3.6, false, (p, t, _u, a) => {
        carried(p, a);
        // left, right, left; then it is turned round, and goes down head first
        const hits: [number, number][] = [[0.5, 1], [0.95, -1], [1.4, 1], [1.85, -1]], sw = keys(t, [[0.1, 0], [0.32, -1], [0.5, 1], [0.76, 1], [0.95, -1], [1.2, -1], [1.4, 1], [1.66, 1], [1.85, -1], [2.1, -0.4], [2.35, 0]]), lift = hits.reduce((s, [h]) => s + hold(t, h - 0.24, h - 0.12, h - 0.1, h), 0), jolt = hits.reduce((s, [h]) => s + hold(t, h - 0.02, h, h + 0.03, h + 0.15), 0), eat = hold(t, 2.35, 2.6, 3.0, 3.35), gulp = hold(t, 2.6, 2.68, 2.72, 2.85) + hold(t, 2.86, 2.94, 2.98, 3.1);
        p.y -= 0.1 * jolt;
        p.up += -7 * jolt + 5 * eat;
        p.roll += 3 * sw;
        gaze(p, a, { left: 52 * sw, up: 13 * lift - 24 * jolt + 34 * eat + 9 * gulp, tilt: 7 * sw }, { left: 0.4 * sw, up: 0.12 * lift - 0.3 * jolt });
        p.jaw(8 * hold(t, 0, 0.1, 2.3, 2.5) + 20 * gulp);
        swell(p, { throat: gulp });
        wings(p, a, { raise: 7 + 8 * jolt, spread: 0.05 });
        p.tail({ up: -13 * jolt });
        p.blink(Math.max(0.8 * jolt, blinks(t, 3.2)));
      }, { into: 'Idle', marks: { hit: 0.5, swallow: 2.66 } }),
    } as Record<string, AnimalClip>),
  },
  hummingbird: {
    ...SHUFFLE,
    Hop: null,
    Glide: null,
    ...alive({
      Call: sing('Chip', 2.2, [[0.3, 0.05, 0.6], [0.55, 0.05, 0.8], [0.8, 0.05, 0.6], [0.95, 0.05, 0.8], [1.1, 0.05, 0.9], [1.4, 0.2, 0.5, 14]], { up: 4, wide: 11, sway: 30, jerk: 1.3, wings: 0.5 }),
      Fly: clip('Fly', 'air', 0.12, true, (p, _t, u, a) => { p.y += 0.02 * wave(u); airborne(p, a, 12, { look: 2 }); whir(p, a, u, 10); }, { speed: 9, tempo: false }),
      HoverSip: clip('Hang before a flower and sip', 'air', 3.6, true, (p, t, u, a) => {
        // the wings write an eight and hold up its whole weight both ways; the bill goes in, and out, and into the next
        const in_ = hold(t, 0.4, 0.7, 1.5, 1.75) + hold(t, 2.2, 2.5, 3.1, 3.35), side = keys(t, [[0, -0.12], [1.8, -0.12], [2.2, 0.2], [3.3, 0.2], [3.6, -0.12]]);
        p.y += 0.55 + 0.06 * wave(u * 3) + 0.05 * in_;
        p.z += 0.26 * in_ - 0.1;
        p.x += side + 0.03 * wave(u * 2);
        airborne(p, a, 46 - 8 * in_ + 3 * wave(u * 3), { fan: 22 + 6 * wave(u * 6), look: 4 });
        gaze(p, a, { up: 6 - 9 * in_, left: -14 * side }, { ahead: 0.12 + 0.22 * in_, up: 0.05 });
        whir(p, a, u * 30, 46);
        swell(p, { throat: in_ * (0.5 + 0.4 * wave(t * 6)) });
        p.tail({ up: -18 + 9 * in_ + 4 * wave(u * 6) });
        p.jaw(3 * in_);
        p.blink(blinks(t, 1.9, 3.45));
      }, { speed: 0, tempo: false, marks: { sip: 0.7, sip2: 2.5 } }),
    } as Record<string, AnimalClip>),
  },
  fledgling: alive({
    Call: clip('Beg to be fed', 'voice', 3.4, true, (p, t, u, a) => {
      carried(p, a);
      // all of it is mouth; the wings shiver
      const cry = [0.1, 0.62, 1.14, 1.8, 2.32, 2.84].reduce((s, b) => s + hold(t, b, b + 0.09, b + 0.3, b + 0.44), 0), s = wave(u * 30);
      p.y -= 0.26 - 0.06 * cry;
      p.up += 7 + 4 * cry;
      gaze(p, a, { up: 32 + 10 * cry, left: 10 * wave(u), tilt: 2 * s }, { up: 0.1 + 0.2 * cry, ahead: 0.1 * cry, left: 0.02 * s });
      p.jaw(14 + 30 * cry);
      swell(p, { throat: 0.4 + 0.7 * cry, belly: 0.4 });
      for (const [id, g] of [['L', 1], ['R', -1]] as const) wings(p, a, { raise: 24 + 7 * wave(u * 30 + 0.1 * g) + 6 * cry, spread: 0.24, bend: 7 * wave(u * 30 - 0.2) }, id);
      p.tail({ up: 8 + 3 * s });
      p.blink(0.35 * cry);
    }, { marks: { call: 0.2 } }),
    FeedYoung: null,
    Attack: null,
    // (it means to, and it goes round in the air like a thrown sock)
    FirstFlight: clip('Its first flight', 'tricks', 3.4, false, (p, t, _u, a) => {
      carried(p, a);
      const dare = hold(t, 0.1, 0.4, 0.75, 0.95), v = clamp((t - 1.02) / 0.62, 0, 1), up = 4 * v * (1 - v) * 0.75, land = hold(t, 1.6, 1.68, 1.8, 2.3), k = hold(t, 0.5, 0.95, 1.75, 2.1), knee = hold(t, 0.8, 0.96, 0.98, 1.06);
      p.y += up - 0.2 * knee - 0.34 * land;
      p.up += -5 * dare + 15 * hold(t, 1.0, 1.15, 1.3, 1.6) - 24 * land;
      p.roll += 15 * wave((t - 1.02) * 1.6) * hold(t, 1.0, 1.1, 1.5, 1.7);
      p.leg('*', { up: up + 0.1 * hold(t, 1.05, 1.2, 1.4, 1.6), out: 0.06 * hold(t, 1.0, 1.2, 2, 2.4), flat: 1 - hold(t, 1.0, 1.06, 1.5, 1.6), curl: 24 * hold(t, 1.02, 1.12, 1.4, 1.6) });
      tread(p);
      for (const [id, o] of [['L', 0], ['R', 0.22]] as const) { const f = beat(t * 3.6 + o, { up: 50, down: 46, fold: 0.4 }, 1, 88), s = settle(p, t - 2.4); wings(p, a, { ...f, raise: f.raise! * k + s.raise!, spread: 0.9 * k + s.spread! }, id); }
      fan(p, 24 * k);
      gaze(p, a, { up: 12 * hold(t, 1, 1.2, 1.5, 1.7) - 12 * dare + 20 * land, left: darts(t, [[0, 0], [2.4, 30], [2.8, -26], [3.2, 0]], 0.09) }, { up: 0.1 * dare });
      p.jaw(24 * hold(t, 1.05, 1.15, 1.6, 1.8) + 10 * hold(t, 2.6, 2.66, 2.72, 2.85));
      p.blink(Math.max(land, blinks(t, 0.6, 2.85)));
    }, { into: 'Idle', marks: { leave: 1.02, land: 1.66 } }),
  } as Record<string, AnimalClip | null>),
};
/** A hummingbird's stroke, `u` in strokes: ahead and back along an eight, the wing turned over at each end of it. `up` is how far the body is tipped up, and the stroke stays level. */
function whir(p: APose, a: ClipContext, u: number, up: number): void {
  const s = Math.sin(TAU * u), c = Math.cos(TAU * u);
  wings(p, a, { spread: 1, raise: 92 + 9 * Math.sin(TAU * 2 * u) + s * 44 * Math.cos((up * Math.PI) / 180), sweep: s * 44 * Math.sin((up * Math.PI) / 180) + 6, pitch: -26 * c * Math.sin((up * Math.PI) / 180) - 8, bend: -14 * c });
}

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
const WEAR: WearDef[] = [
  {
    id: 'songbird-tophat', label: 'Stovepipe hat', slot: 'head', for: KIN, about: 'Tall, a little dented, with a daisy in the ribbon. For opening nights, which are at four in the morning.',
    channels: { felt: made('felt', '#33303a'), ribbon: made('cloth', '#a8323a'), petal: made('cloth', '#fbf6ea'), middle: made('cloth', '#eab42f'), leaf: made('felt', '#55864a') },
    build(k) {
      crush(k);
      const { r, m, s, P } = onHead(k, 0.6, { up: -0.2, ahead: -0.05, tilt: -5, roll: -9 }), n = k.n(36);
      // it leans, it has a dent, and the brim is up at the sides
      const bent = (p: Vector3) => { const e = Math.hypot(p.x, p.z), a = Math.atan2(p.x, p.z); if (p.y > 0.12) { const g = 1 - 0.12 * Math.exp(-(((a + 0.7) / 0.5) ** 2) - ((p.y - 1.25) / 0.4) ** 2); p.x = p.x * g + 0.07 * Math.sin(p.y * 1.5); p.z *= g; p.y += 0.05 * Math.sin(a * 2 + 1) * smoothstep(1.4, 2, p.y); } if (e > 1.06) p.y += (e - 1.06) * (0.62 * (p.x / e) ** 2 - 0.3 * (p.z / e) ** 2); };
      lathe(k.sink('felt'), [[0.98, 0.0], [1.3, -0.02], [1.6, 0.0], [1.66, 0.05], [1.6, 0.1], [1.3, 0.08], [1.03, 0.1], [0.99, 0.24], [0.94, 0.9], [0.99, 1.6], [1.12, 2.1], [1.11, 2.17], [1.04, 2.2], [0.6, 2.16], [0.001, 2.15]], m, s, { cols: n, warp: bent });
      lathe(k.sink('ribbon'), [[0.99, 0.13], [1.05, 0.15], [1.02, 0.52], [0.95, 0.54]], m, s, { cols: n, warp: bent });
      const at = P(0.8, 0.4, 0.78), o = at.clone().sub(P(0, 0.38, 0)).normalize();
      flower(k, at, o, r * 0.44, s, { petals: 11, petal: 'petal', middle: 'middle', wide: 0.17, rise: 0.12 });
      for (const w of [2.2, 3.4]) { const d = new Vector3(Math.sin(w), 0, Math.cos(w)).applyMatrix4(upright(new Vector3(), o)); k.lock(at, d.addScaledVector(o, 0.1), { len: r * 0.62, wide: r * 0.13, thick: 0.25, belly: 0.5, droop: 0, skin: s, sink: 'leaf', flat: o.clone().cross(d) }); }
    },
  },
  {
    id: 'songbird-cap', label: 'Bobble hat', slot: 'head', for: KIN, about: 'Knitted on matchsticks, turned up once, with a bobble that weighs more than the rest.',
    channels: { wool: made('knit', '#3f7ea6'), stripe: made('knit', '#f2e8d2'), brim: made('knit', '#c8483a'), bobble: made('fur', '#f2e8d2') },
    build(k) {
      const R = k.need('hat').r, c = cap(k, 'wool', { off: R * 0.05, thick: R * 0.09, stiff: 8, tilt: -6, low: (a) => 58 + 24 * smoothstep(30, 150, Math.abs(a)), warp: (p, _a, t) => { p.y += R * 0.2 * (1 - smoothstep(0, 40, t)); } }), ring = (t: number) => Array.from({ length: 48 }, (_, i) => c.on((i / 48) * 360, c.low((i / 48) * 360) * t, -R * 0.02).p);
      loop(k, 'brim', ring(0.99), [R * 0.095, R * 0.17], c.s, 9);
      for (const [t, w] of [[0.7, 0.055], [0.46, 0.05]]) loop(k, 'stripe', ring(t), [R * 0.03, R * w], c.s);
      // little hearts of stitches between the stripes: two that lean on each other
      for (let i = 0; i < 12; i++) for (const g of [1, -1]) { const a = (i / 12) * 360, q = c.on(a + g * 4, c.low(a) * 0.585, 0), up = c.on(a, c.low(a) * 0.53, 0).p.sub(c.on(a, c.low(a) * 0.63, 0).p).normalize(), x = up.clone().cross(q.n); k.cord('stripe', [q.p.clone().addScaledVector(up, -R * 0.055).addScaledVector(x, g * R * 0.03), q.p, q.p.clone().addScaledVector(up, R * 0.05).addScaledVector(x, -g * R * 0.012)], [R * 0.018, R * 0.032], c.s, { cols: 5 }); }
      const top = c.on(0, 0), b = top.p.clone().addScaledVector(top.n, R * 0.24), rr = R * 0.33;
      k.bead('bobble', b, rr * 0.72, c.s, { rows: 8, cols: 12 });
      for (let i = 0; i < 70; i++) { const y = 1 - (2 * (i + 0.5)) / 70, w = i * 2.39996, e = Math.sqrt(1 - y * y), d = new Vector3(e * Math.cos(w), y, e * Math.sin(w)); k.lock(b.clone().addScaledVector(d, rr * 0.5), d.clone().add(new Vector3(0.15 * Math.sin(i * 5), -0.1, 0.15 * Math.cos(i * 3))), { len: rr * (0.56 + 0.14 * Math.sin(i * 7)), wide: rr * 0.19, thick: 0.8, belly: 0.55, droop: 0.05, skin: c.s, sink: 'bobble', points: 3 }); }
    },
  },
  {
    id: 'songbird-flower', label: 'A flower behind the ear', slot: 'head', for: KIN, about: 'Picked this morning. Not for eating, whatever the neighbours are doing.',
    channels: { petal: made('cloth', '#f06a8a'), throat: made('cloth', '#a82448'), middle: made('cloth', '#f4c23a'), leaf: made('felt', '#4f8f4c'), bud: made('cloth', '#f7b0bd') },
    build(k) {
      const { e, r } = eyeOf(k), R = k.need('hat').r, s = k.on('Head'), o = new Vector3(0, e.y, e.z - r * 1.5), h = k.flesh.hit(o, [0.8, 0.95, -0.12], 0.5) ?? e, n = k.flesh.normal(h.x, h.y, h.z, new Vector3()).clone().add(new Vector3(0.1, 0, 0.35)).normalize(), at = h.clone().addScaledVector(n, R * 0.06);
      press(k, (p) => (p.distanceTo(h) < R * 0.4 ? 1 : -1), ['body', 'crest', 'hackle']);
      const m = upright(at, n), way = (w: number) => new Vector3(Math.sin(w), 0, Math.cos(w)).applyMatrix4(m).sub(at);
      for (const [w, l] of [[2.4, 1.0], [3.5, 1.15], [4.5, 0.85]]) { const d = way(w), x = n.clone().cross(d); k.lock(at.clone().addScaledVector(n, -R * 0.02), d.clone().addScaledVector(n, 0.12), { len: R * l, wide: R * 0.19, thick: 0.16, belly: 0.5, droop: 0.1, skin: s, sink: 'leaf', flat: x }); k.cord('leaf', [0.15, 0.5, 0.86].map((f) => at.clone().addScaledVector(d, R * l * f).addScaledVector(n, R * (0.12 * f + 0.03)).add(new Vector3(0, -0.1 * R * l * f * f, 0))), R * 0.018, s, { cols: 4 }); }
      flower(k, at, n, R * 0.72, s, { petals: 5, petal: 'petal', middle: 'throat', wide: 0.4, rise: 0.36 });
      // what a hibiscus has in its middle: a stalk with dust on it
      const tip = at.clone().addScaledVector(n, R * 0.52).add(new Vector3(0, -R * 0.06, R * 0.04));
      k.cord('throat', [at.clone().addScaledVector(n, R * 0.1), at.clone().addScaledVector(n, R * 0.32), tip], R * 0.028, s, { cols: 6 });
      for (let i = 0; i < 14; i++) { const f = 0.45 + 0.55 * (i / 13), w = i * 2.4, d = way(w); k.bead('middle', at.clone().addScaledVector(n, R * 0.1).lerp(tip, f).addScaledVector(d, R * 0.065), R * 0.036, s, { rows: 4, cols: 6 }); }
      const b = at.clone().addScaledVector(way(5.4), R * 0.62).addScaledVector(n, R * 0.12);
      k.bead('bud', b, [R * 0.12, R * 0.12, R * 0.17], s, { rows: 7, cols: 9, turn: facing(way(5.4).addScaledVector(n, 0.4).normalize()) });
      k.cord('leaf', [at, at.clone().lerp(b, 0.6), b], R * 0.03, s, { cols: 5 });
    },
  },
  {
    id: 'songbird-notetie', label: 'Bow tie with a note', slot: 'neck', for: KIN, about: 'Cream silk, one quaver to each side. He has been a tenor all his life and it was time to say so.',
    channels: { silk: made('cloth', '#f3ead6'), note: made('cloth', '#2b2a33'), knot: made('cloth', '#b8323c') },
    build(k) {
      const a = neckRing(k, 0.3, 0.2), out = k.strap('knot', a.at, a.ahead, { wide: a.r * 0.2, thick: a.r * 0.06, off: a.r * 0.01, lie: true, skin: k.skinAt }), q = out[foremost(out)], S = k.skinAt(q.p), n = q.n.clone().add(new Vector3(0, 0.05, 0)).normalize(), x = new Vector3(0, 1, 0).cross(n).normalize(), y = new Vector3().crossVectors(n, x), at = q.p.clone().addScaledVector(n, a.r * 0.08), W = a.r * 0.9;
      // a wing of it: pinched at the knot, full and a little hollow at its end
      const wing = (g: number, u: number, v: number, lift: number) => { const e = u * 2 - 1, h = lerp(0.13, 0.5, Math.pow(v, 0.62)) * (1 - 0.1 * v ** 6); return at.clone().addScaledVector(x, g * W * (0.06 + v * (0.94 - 0.1 * (1 - e * e)))).addScaledVector(y, e * h * W).addScaledVector(n, W * (0.16 * Math.sin(Math.PI * Math.min(1, v * 0.8 + 0.1)) * (1 - 0.5 * e * e) + 0.035 * Math.cos(e * 6) * (1 - v) - 0.52 * v * v) + lift); };
      for (const g of [1, -1]) {
        for (const f of [1, -1]) sheet(k.sink('silk'), 9, 9, (u, v, o) => void o.copy(wing(g, u, v, f > 0 ? W * 0.05 : -W * 0.05)), () => S, n.clone().multiplyScalar(f));
        loop(k, 'silk', [...Array.from({ length: 9 }, (_, i) => wing(g, 0, i / 8, 0)), ...Array.from({ length: 9 }, (_, i) => wing(g, (i + 0.5) / 9, 1, 0)), ...Array.from({ length: 9 }, (_, i) => wing(g, 1, 1 - i / 8, 0))], W * 0.05, S, 6);
        // a quaver: a leaning head, a stalk and a flag
        const N = (h: number, v: number) => wing(g, 0.5 + h / 2, 0.6 + v * g, W * 0.062);
        k.bead('note', N(-0.42, -0.06), [W * 0.105, W * 0.075, W * 0.03], S, { rows: 6, cols: 12, turn: facing(n) });
        k.cord('note', [N(-0.36, 0.02), N(0.1, 0.03), N(0.55, 0.04)], [W * 0.018, W * 0.024], S, { cols: 5, up: n });
        k.cord('note', [N(0.55, 0.04), N(0.36, 0.1), N(0.22, 0.19), N(0.02, 0.17)], [W * 0.018, W * 0.034], S, { cols: 5, up: n });
      }
      k.bead('knot', at.clone().addScaledVector(n, W * 0.06), [W * 0.14, W * 0.19, W * 0.13], S, { rows: 8, cols: 12, turn: facing(n), warp: (p) => { p.x *= 1 - 0.14 * Math.cos(p.y * 5); } });
    },
  },
  {
    id: 'songbird-scarf', label: 'Woolly scarf', slot: 'neck', for: KIN, about: 'Twice round and once over the shoulder. One stays for the winter, somebody has to look after the garden.',
    channels: { wool: made('knit', '#d0772c'), stripe: made('knit', '#3d5f7a') },
    build(k) {
      const a = neckRing(k, 0.22, 0.12), r = a.r, S = k.trunkAt;
      // round it goes in stripes: every piece of a turn is a band of its own
      const turn = (up: number, lean: number, off: number): { p: Vector3; n: Vector3 }[] => { const z = a.ahead.clone().add(new Vector3(lean, 0, 0)).normalize(), c = a.at.clone().addScaledVector(a.ahead, r * up), full = k.strap('wool', c, z, { wide: r * 0.52, thick: r * 0.17, off, round: true, lie: true, skin: S, cols: 36 }); for (let i = 0; i < 6; i++) k.strap('stripe', c, z, { wide: r * 0.525, thick: r * 0.18, off, round: true, lie: true, skin: S, cols: 36, arc: [i * 60 + 8, i * 60 + 27] }); return full; };
      turn(-0.22, 0.08, r * 0.02);
      const top = turn(0.2, -0.1, r * 0.08), f = top[foremost(top, r * 0.16)], T = trunk(k), knot = f.p.clone().addScaledVector(f.n, r * 0.02).add(new Vector3(0, -r * 0.16, 0));
      const end = (pts: (V3 | Vector3)[], w: number, off: number) => {
        const l = along(k, pts, 14, (v) => r * (off - 0.05 * v)), p = l.map((q) => q.p), n = l.map((q) => q.n);
        // (wool is stiffer than the breast under it: without this the stripes sit across the band they are knitted into)
        for (let s = 0; s < 5; s++) for (let i = 1; i < 14; i++) { p[i].lerp(p[i - 1].clone().lerp(p[i + 1], 0.5), 0.4); n[i].lerp(n[i - 1].clone().lerp(n[i + 1], 0.5), 0.6).normalize(); }
        k.press(p, r * w * 1.0);
        p[0].lerp(knot, 0.7);
        const wide = (v: number) => r * w * lerp(0.6, 1, smoothstep(0, 0.35, v));
        band(k, 'wool', p, n, wide, r * 0.13, S);
        for (const i of [5, 8, 11]) band(k, 'stripe', p.slice(i, i + 2).flatMap((q, j) => (j ? [q] : [q, q.clone().lerp(p[i + 1], 0.5)])), [n[i], n[i].clone().lerp(n[i + 1], 0.5), n[i + 1]], r * w * 1.04, r * 0.15, S);
        const e = p[14], d = e.clone().sub(p[13]).normalize(), x = new Vector3().crossVectors(n[14], d).normalize();
        for (let i = -3; i <= 3; i++) k.lock(e.clone().addScaledVector(x, (i / 3) * r * w * 0.44).addScaledVector(n[14], r * 0.05), d.clone().addScaledVector(x, i * 0.05), { len: r * 0.34, wide: r * 0.055, thick: 0.8, droop: 0.05, skin: S(e), sink: i % 2 ? 'stripe' : 'wool', points: 3 });
      };
      end([knot, T(0.035, -0.09, 0.16), T(0.055, -0.14, 0.085)], 0.5, 0.17);
      end([knot, T(-0.04, -0.075, 0.165), T(-0.075, -0.105, 0.115)], 0.46, 0.2);
      k.bead('wool', knot.clone().addScaledVector(f.n, r * 0.12), [r * 0.31, r * 0.27, r * 0.15], S(knot), { rows: 9, cols: 13, turn: facing(f.n), warp: (p) => { p.x *= 1 + 0.12 * Math.sin(p.y * 7); } });
    },
  },
  {
    id: 'songbird-waistcoat', label: 'Striped waistcoat', slot: 'body', for: KIN, about: 'Silk in stripes over a shirt front with a wing collar. The evening chorus is a dress affair.',
    channels: { silk: made('stripe', '#5b4a86'), shirt: made('cloth', '#f5f0e4'), trim: made('braid', '#d9b25a'), button: made('metal', '#dcae48') },
    build(k) {
      const L = inTrunk(k), T = trunk(k), g = k.need('girth').r, w = g / 0.13, S = k.trunkAt, neck = neckRing(k, 0.1), ny = neck.at.y - 0.02 * w, nz = neck.at.z;
      // open in a V to the middle of the breast, two points over the belly, short behind; nothing round the legs
      const vee = (p: Vector3) => ny - 0.085 * w + 1.35 * Math.abs(p.x) - p.y, front = (p: Vector3) => smoothstep(-0.02, 0.05, p.z - nz + 0.09 * w + 0.4 * Math.max(0, ny - p.y));
      const round = (p: Vector3, part: string): number => { if (part !== 'trunk' && part !== 'neck') return -0.02; const [up, al] = L(p), x = Math.abs(p.x), low = smoothstep(0.02, -0.05, up); return Math.min(al + lerp(0.02, 0.05, low) + 0.022 * low * Math.max(0, 1 - Math.abs(x - 0.03 * w) / (0.03 * w)), neck.at.y + 0.01 - p.y + 0.0 * x, 0.24 * w - al + 0.4 * Math.max(0, -up)); };
      const coat = (p: Vector3, part: string) => Math.min(round(p, part), front(p) > 0.3 ? vee(p) * 0.75 : 1), shirt = (p: Vector3, part: string) => Math.min(round(p, part) + 0.006, front(p) > 0.3 ? 0.012 - vee(p) * 0.75 : -1);
      press(k, (p, part) => round(p, part) + 0.016, ['body', 'hackle', 'fluff', 'ruff']);
      cloth(k, 'shirt', 0.004, shirt);
      for (const l of cloth(k, 'silk', 0.0085, coat)) hem(k, 'trim', l, 0.0042 * w);
      const fr = (x: number, y: number, off: number) => { const p = k.flesh.hit([x * w, y, nz - 0.06 * w], [0, -0.12, 1], 0.4, true) ?? new Vector3(x * w, y, nz), n = k.flesh.normal(p.x, p.y, p.z, new Vector3()).clone(); return { p: p.clone().addScaledVector(n, off), n }; };
      // where it buttons, down round the breast
      const top = ny - 0.085 * w, line = along(k, [fr(0, top, 0).p, T(0, -0.13, 0.1), T(0, -0.16, 0.0), T(0, -0.14, -0.045)], 12, 0.0095), n0 = 11;
      k.cord('trim', line.slice(0, n0 + 1).map((q) => q.p.clone().add(new Vector3(-0.011 * w, 0, 0))), 0.0022 * w, S, { cols: 5 });
      for (let i = 0; i < 4; i++) { const q = line[1 + Math.round((i / 3) * (n0 - 4))], m = upright(q.p.clone().addScaledVector(q.n, 0.002), q.n, 0.0092 * w); lathe(k.sink('button'), [[1, -0.3], [1.05, 0.1], [0.86, 0.42], [0.5, 0.56], [0.001, 0.6]], m, S(q.p), { cols: 14 }); }
      // studs in the shirt, its two wings of a collar, and a pocket on each side with a corner of a handkerchief
      for (const y of [0.028, 0.06]) { const q = fr(0, ny - y * w, 0.006); k.bead('button', q.p, 0.0046 * w, S(q.p), { rows: 5, cols: 8 }); }
      k.sides((s) => {
        const a = fr(s * 0.006, ny - 0.012 * w, 0.0105), b = fr(s * 0.045, ny + 0.004 * w, 0.0105), c = fr(s * 0.03, ny - 0.034 * w, 0.013), sk = S(a.p), tri = [a.p, b.p, c.p];
        for (const f of [1, -1]) sheet(k.sink('shirt'), 4, 4, (u, v, o) => void o.copy(tri[0]).lerp(tri[1], u).lerp(tri[2], v).addScaledVector(a.n, f * 0.0018), () => sk, a.n.clone().multiplyScalar(f));
        const p0 = fr(s * 0.05, ny - 0.108 * w, 0.0105), p1 = fr(s * 0.084, ny - 0.098 * w, 0.0105), mid = fr(s * 0.067, ny - 0.104 * w, 0.0112);
        band(k, 'trim', [p0.p, mid.p, p1.p], [p0.n, mid.n, p1.n], 0.012 * w, 0.0028, S);
        if (s > 0) for (const [x, h] of [[0.058, 0.02], [0.068, 0.026], [0.076, 0.017]]) { const q = fr(x, ny - 0.1 * w, 0.012); k.lock(q.p, new Vector3((x - 0.067) * 14, 1, 0.1), { len: h * w * 1.15, wide: 0.0085 * w, thick: 0.4, belly: 0.4, droop: 0, skin: S(q.p), sink: 'shirt', points: 3 }); }
      });
    },
  },
  {
    id: 'songbird-sprig', label: 'A sprig', slot: 'face', for: KIN, about: 'Seven leaves and three berries. It is either for the nest or for you.',
    channels: { twig: made('leather', '#7a5a38'), leaf: made('felt', '#5c9048'), vein: made('felt', '#8fb872'), berry: made('plastic', '#cf3a33') },
    build(k) {
      const { at, out, up, r, s } = inBill(k, 0.66), P = (x: number, y: number, z: number) => at.clone().addScaledVector(X, x * r).addScaledVector(up, y * r).addScaledVector(out, z * r), c = curveOf([P(-0.75, 0.1, -0.02), P(-0.3, 0.0, 0.03), P(0, 0, 0), P(0.5, 0.02, 0.02), P(1.0, -0.06, 0.16), P(1.45, -0.2, 0.34)]);
      k.cord('twig', Array.from({ length: 10 }, (_, i) => c(i / 9)), r * 0.05, s, { cols: 7 });
      k.bead('twig', c(0), [r * 0.055, r * 0.055, r * 0.055], s, { rows: 5, cols: 7 });
      const leaf = (f: number, d: Vector3, len: number) => {
        const o = c(f), n = new Vector3(0.1, 0.55, 1).normalize(), x = d.clone().normalize(), y = new Vector3().crossVectors(n, x).normalize(), z = new Vector3().crossVectors(x, y), l = r * len, on = (u: number, v: number, h: number) => { const e = u * 2 - 1, b = 0.27 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 0.8) * (1 + 0.07 * Math.sin(v * 26)); return o.clone().addScaledVector(x, l * (0.12 + v)).addScaledVector(y, l * e * b).addScaledVector(z, l * (0.12 * Math.abs(e) * b * 3 + 0.16 * v * (1 - v) - 0.1 * v * v) + h); };
        for (const g of [1, -1]) sheet(k.sink('leaf'), 10, 4, (u, v, q) => void q.copy(on(u, v, g * r * 0.014)), () => s, z.clone().multiplyScalar(g));
        k.cord('vein', [0, 0.3, 0.6, 0.92].map((v) => on(0.5, v, r * 0.022)), r * 0.018, s, { cols: 4 });
        k.cord('twig', [o, o.clone().addScaledVector(x, l * 0.14)], r * 0.024, s, { cols: 5 });
      };
      for (const [f, dx, dy, dz, l] of [[1, 1, -0.1, 0.3, 0.72], [0.9, 0.7, 0.75, 0.3, 0.5], [0.86, 1, -0.95, 0.3, 0.62], [0.74, 0.5, 0.8, 0.35, 0.42], [0.7, 0.6, -1, 0.25, 0.56], [0.12, -0.9, 0.5, 0.2, 0.5], [0.06, -1, -0.55, 0.2, 0.5]]) leaf(f, new Vector3(dx, dy, dz), l);
      for (const [x, y, z] of [[0.66, -0.52, 0.2], [0.86, -0.6, 0.26], [0.74, -0.74, 0.18]]) { const b = P(x, y, z); k.cord('twig', [P(0.8, -0.02, 0.1), P((x + 0.8) / 2, y * 0.4, z * 0.8), b.clone().add(new Vector3(0, r * 0.1, 0))], r * 0.02, s, { cols: 4 }); k.bead('berry', b, r * 0.12, s, { rows: 8, cols: 11 }); k.bead('twig', b.clone().add(new Vector3(0, -r * 0.115, r * 0.02)), r * 0.028, s, { rows: 4, cols: 6 }); }
    },
  },
];
/** A point in the trunk's own frame: [up from its axis, along it]. */
function inTrunk(k: Kit): (p: Vector3) => [number, number] {
  const { joints: { body: [by, bz] }, slope } = birdOf(k.skel), c = Math.cos((slope * Math.PI) / 180), s = Math.sin((slope * Math.PI) / 180);
  return (p) => [(p.y - by) * c - (p.z - bz) * s, (p.z - bz) * c + (p.y - by) * s];
}
const X = new Vector3(1, 0, 0);

registerSpecies({
  id: 'songbird',
  label: 'Songbird',
  about: 'A handful of feathers with a voice ten times its size.',
  group: 'forest',
  plan: 'bird',
  scale: 0.15,
  sliders: {
    head: { label: 'Head', min: 0.8, max: 1.4 }, bulk: { label: 'Bulk', min: 0.72, max: 1.35 }, neck: { label: 'Neck', min: 0.6, max: 1.8 }, beak: { label: 'Beak length', min: 0.4, max: 1.8 }, deep: { label: 'Beak depth', min: 0.6, max: 1.6 }, crest: { label: 'Crest', min: 0.4, max: 1.6 }, legs: { label: 'Legs', min: 0.6, max: 1.5 }, feet: { label: 'Feet', min: 0.7, max: 1.4 },
    wings: { label: 'Wings', min: 0.7, max: 1.4 }, tail: { label: 'Tail', min: 0.4, max: 2 }, cock: { label: 'Tail cocked', min: -20, max: 80, def: 0 }, stance: { label: 'Stance', min: -30, max: 25, def: 0 }, fluff: { label: 'Fluff', min: 0.6, max: 1.5 },
  },
  options: { form: { label: 'Build', values: ['round', 'swift', 'climber', 'fisher', 'hummer', 'young'] }, bill: { label: 'Beak', values: ['slim', 'cone', 'chisel', 'dagger', 'needle', 'gape'] }, tail: { label: 'Tail', values: ['square', 'round', 'fork', 'stiff', 'stub'] }, crest: { label: 'Crest', values: ['none', 'peak', 'cap'] } },
  patterns: Object.keys(COATS),
  colors: { coat: '#8d6d4c', breast: '#efe4d0', belly: '#f4ecdd', crown: '#86674a', cheek: '#e5dccb', throat: '#efe4d0', side: '#a3aab0', wing: '#6d543e', bar: '#c09a6e', lining: '#cbb79c', tail: '#6b523c', rump: '#8f7050', dark: '#30241d', light: '#f7f2e6', mark: '#e2672a', sheen: '#7a87a6', eyes: '#2a1810', beak: '#4c4038', beakTip: '#2f2823', mouth: '#d8834f', legs: '#a0714f', scale: '#6f4a33', claws: '#4b3527' },
  breeds: {
    robin: { label: 'Robin', about: 'Round, red-breasted, and not afraid of anybody\'s spade.', pattern: 'redbreast' },
    sparrow: { label: 'Sparrow', about: 'Street, station, chip stall: he has the run of all of them, and an opinion.', body: { bulk: 1.02, head: 1.02, beak: 0.72, deep: 0.98, legs: 0.86, tail: 1.05 }, options: { bill: 'cone' }, pattern: 'bibbed', colors: { coat: '#b07b4e', breast: '#cbc2b4', belly: '#e3dcd0', crown: '#8a8c90', cheek: '#eae4d8', mark: '#8c4526', side: '#8d8578', dark: '#2a211c', wing: '#6a4a33', bar: '#c78f5c', tail: '#5d4636', rump: '#97836d', beak: '#3a3430', beakTip: '#241f1d', legs: '#c08a68', scale: '#8b5b41' }, clips: OWN.sparrow },
    bluetit: { label: 'Blue tit', about: 'Eleven grams, upside down, first at the nuts.', size: 0.84, body: { head: 1.12, bulk: 0.96, beak: 0.62, deep: 1.05, legs: 0.86, tail: 0.92, wings: 0.94, neck: 0.8 }, options: { bill: 'slim' }, pattern: 'capped', colors: { coat: '#87a45c', breast: '#f4cf46', belly: '#f5d862', crown: '#3f86cf', cheek: '#f8f6ee', side: '#8fb0bd', wing: '#4a7fc0', bar: '#8fb9e0', lining: '#dfe2c4', tail: '#3f74b8', rump: '#7fa08a', dark: '#1e2b4a', beak: '#3c3d46', beakTip: '#26272e', legs: '#5c7391', scale: '#3c4f69', claws: '#2d3644' }, clips: OWN.bluetit },
    canary: { label: 'Canary', about: 'Sunlight with a song in it, by the kitchen window.', size: 0.92, body: { bulk: 0.86, head: 0.94, beak: 0.74, deep: 0.92, tail: 1.18, stance: 8, neck: 1.1, legs: 0.98 }, options: { bill: 'cone' }, pattern: 'plain', colors: { coat: '#f4c62c', breast: '#fbd94a', belly: '#fdeb9c', crown: '#f8cf38', cheek: '#fbdc56', throat: '#fbdc56', wing: '#e3a826', bar: '#fdf0b8', lining: '#fdf2c6', tail: '#e6ae2c', rump: '#f9d548', beak: '#f0b69a', beakTip: '#d99a80', legs: '#eab29a', scale: '#c98a76', claws: '#a8766a' }, clips: OWN.canary },
    goldfinch: { label: 'Goldfinch', about: 'A red face, a gold bar and a taste for thistles.', size: 0.88, body: { bulk: 0.9, head: 0.98, beak: 0.86, deep: 0.74, tail: 0.95, legs: 0.84, wings: 1.06, stance: -2 }, options: { bill: 'cone', tail: 'fork' }, pattern: 'goldwing', colors: { coat: '#b98a5a', breast: '#efe2cc', belly: '#f8f3e8', crown: '#221d1f', cheek: '#f8f3e8', mark: '#d02a2a', wing: '#1f1c20', bar: '#f6c62a', tail: '#1f1c20', rump: '#e8dccb', dark: '#221d1f', sheen: '#54506a', beak: '#efd3b8', beakTip: '#8c7566', legs: '#d3a48a', scale: '#a17360' }, clips: OWN.goldfinch },
    cardinal: { label: 'Cardinal', about: 'Red from crest to tail, with a mask, and it looks as if it had been told something.', size: 1.35, body: { bulk: 0.94, head: 0.96, beak: 0.94, deep: 1.18, tail: 1.6, legs: 0.86, stance: 4, crest: 1.1 }, options: { bill: 'cone', crest: 'peak', tail: 'round' }, pattern: 'masked', colors: { coat: '#c02a26', breast: '#dc362c', belly: '#d8483c', crown: '#d12c27', cheek: '#dc362c', throat: '#dc362c', side: '#8d3a34', wing: '#9c2322', bar: '#d13a32', lining: '#e06a58', tail: '#a82624', rump: '#bd2f2a', dark: '#1d1517', beak: '#ee6a2c', beakTip: '#d04f22', legs: '#7b4a44', scale: '#54302e' }, clips: OWN.cardinal },
    bluejay: { label: 'Crested jay', about: 'Blue, barred and loud. If there is an acorn, there was an argument.', size: 1.7, body: { bulk: 0.9, head: 0.98, beak: 1.0, deep: 1.35, tail: 1.65, legs: 0.98, crest: 1.15, stance: 2 }, options: { bill: 'chisel', crest: 'peak', tail: 'round' }, pattern: 'bluejay', colors: { coat: '#6d86c4', breast: '#d5d8dd', belly: '#f0f0ee', crown: '#4f74c8', cheek: '#f2f2f0', throat: '#eceef0', wing: '#3f83d8', bar: '#8ab8ec', lining: '#c9cdd6', tail: '#3b7ad2', rump: '#6d8cd0', dark: '#1a1c26', beak: '#2b2c34', beakTip: '#1c1d23', legs: '#33343c', scale: '#565863', claws: '#1b1b20' }, clips: OWN.bluejay },
    wren: { label: 'Wren', about: 'The smallest king there is, tail up, shouting at a cat.', size: 0.66, body: { bulk: 1.08, head: 1.06, beak: 1.0, deep: 0.78, tail: 1.05, cock: 74, stance: -12, legs: 0.92, wings: 0.78, feet: 1.12 }, pattern: 'barred', colors: { coat: '#8f5a34', breast: '#d6b48c', belly: '#c79c72', crown: '#7c4c2c', throat: '#e3c9a4', wing: '#8a5530', bar: '#b9794a', tail: '#9a5d34', rump: '#97603a', dark: '#3a2217', light: '#f3e3c6', beak: '#6e4c34', beakTip: '#46301f', legs: '#c08762', scale: '#8c5a3e' }, clips: OWN.wren },
    swallow: { label: 'Swallow', about: 'From the far end of Africa to the same beam in the same barn. It has just got in.', size: 1.0, body: { tail: 1.1, beak: 1.25, deep: 1.15 }, options: { form: 'swift', bill: 'gape', tail: 'fork' }, pattern: 'swallow', colors: { coat: '#263a6e', breast: '#263a6e', belly: '#f7ecd9', crown: '#263a6e', cheek: '#263a6e', throat: '#b8452a', mark: '#c24a2a', wing: '#232c48', bar: '#33426c', lining: '#e6d3bb', tail: '#232c48', rump: '#2a4078', sheen: '#5c86d6', dark: '#161a2a', beak: '#25262e', beakTip: '#18191f', mouth: '#e0a04c', legs: '#3b3136', scale: '#5f525a', claws: '#1d181b' }, clips: OWN.swallow, gaits: SHUFFLING },
    woodpecker: { label: 'Woodpecker', about: 'Hits a tree with its face twenty times a second, and has no headache.', size: 1.6, options: { form: 'climber', bill: 'chisel', tail: 'stiff' }, pattern: 'pied', body: { deep: 1.15 }, colors: { coat: '#1d1c21', breast: '#ead9c0', belly: '#ecdcc4', crown: '#1d1c21', cheek: '#f5f0e4', throat: '#efe4d0', mark: '#d02c2a', wing: '#1f1e24', bar: '#f5f0e4', lining: '#d8d2c6', tail: '#1f1e24', rump: '#1d1c21', dark: '#1d1c21', sheen: '#4d5a7c', beak: '#5a5c66', beakTip: '#34353d', legs: '#6d6f73', scale: '#45474d', claws: '#232327', eyes: '#7c2a1e' }, clips: OWN.woodpecker },
    kingfisher: { label: 'Kingfisher', about: 'A blue flash and a ring on the water: that was it.', size: 1.15, options: { form: 'fisher', bill: 'dagger', tail: 'stub' }, pattern: 'jewel', colors: { coat: '#1c86b4', breast: '#e2742a', belly: '#ea8436', crown: '#1b7ea6', cheek: '#1b7ea6', throat: '#f8f2e4', mark: '#e2742a', wing: '#187390', bar: '#2fa5c4', lining: '#f0a868', tail: '#1c74b8', rump: '#3cc4e8', dark: '#122a3c', sheen: '#4fd2f0', beak: '#26262c', beakTip: '#18181d', legs: '#e0482c', scale: '#a12e1e', claws: '#3a1a14' }, clips: OWN.kingfisher, gaits: SHUFFLING },
    hummingbird: { label: 'Hummingbird', about: 'Sixty beats a second to stand still in front of a flower.', size: 0.62, options: { form: 'hummer', bill: 'needle', tail: 'fork' }, pattern: 'gorget', colors: { coat: '#2f9a5c', breast: '#cfd6c8', belly: '#dfe3d6', crown: '#2a9460', cheek: '#2a9460', throat: '#d6215a', mark: '#d6215a', bar: '#ff8a3c', wing: '#4a4452', lining: '#8d8794', tail: '#3a3a4a', rump: '#38a866', dark: '#20262a', sheen: '#8fe07a', beak: '#25232a', beakTip: '#18171c', legs: '#4a4048', scale: '#6c6069', claws: '#211d22' }, clips: OWN.hummingbird, gaits: SHUFFLING },
    fledgling: { label: 'Fledgling', about: 'Out of the nest since this morning. It has a plan, and the plan is to open its mouth.', size: 0.86, body: { head: 1.16, bulk: 1.02, tail: 0.4, wings: 0.72, beak: 0.85, deep: 1.1, fluff: 1.2, legs: 0.94, feet: 1.18, neck: 0.7 }, options: { form: 'young', bill: 'gape', tail: 'stub' }, pattern: 'speckled', colors: { coat: '#a17a50', breast: '#e8cfa4', belly: '#f1e2c4', crown: '#977048', cheek: '#d9b98a', throat: '#ecd6ae', wing: '#6c4f38', bar: '#c79a68', tail: '#6c4f38', rump: '#a9835a', dark: '#6b4327', light: '#f7e6bf', beak: '#a98a55', beakTip: '#8b7046', mouth: '#f4a83a', legs: '#d9a184', scale: '#b0755c', claws: '#8a5b48' }, manner: { tempo: 1.25 }, clips: OWN.fledgling },
  },
  fur: { len: 0.036, gap: 0.0095, much: 0.34, dark: 0.16, light: 0.12 },
  channels: { ...BIRD_CHANNELS, gape: { kind: 'skin', color: '#f2cf55' } },
  manner: { tail: 0, tempo: 1.1 },
  gaits: HOPPING,
  clips: CLIPS,
  wear: WEAR,
  skeleton(t) {
    const B = BUILDS[formOf(t)], hs = headOf(t), j = loc(t).j, s = sitter(j, B.ways, B, hs);
    if (t.options.crest !== 'none') { s.bone('Crest', 'Head', [0, j.head[0] + 0.17 * hs, j.head[1] + 0.03 * hs]); dangle(s, { Crest: 0.25 }); }
    return s;
  },
  flesh(k) {
    const t = k.traits, hs = headOf(t), h = k.local('Head', hs), c = k.b('crest');
    figure(k, BUILDS[formOf(t)], hs);
    // the peak goes up from the root of the bill in one line
    if (k.opt('crest') === 'peak') k.flesh.tube({ part: 'head', bones: ['Head', 'Crest'], k: 0.035 * hs, keys: [{ p: h(0, 0.12, 0.085), r: [0.05 * hs, 0.05 * hs] }, { p: h(0, 0.155 + 0.02 * c, 0.03), r: [0.046 * hs, 0.05 * hs] }, { p: h(0, 0.165 + 0.062 * c, -0.03 - 0.02 * c), r: [0.026 * hs, 0.034 * hs] }, { p: h(0, 0.17 + 0.105 * c, -0.06 - 0.055 * c), r: [0.008 * hs, 0.012 * hs] }] });
  },
  paint(p, c, t) {
    if (p.part === 'shank' || p.part === 'toe') { if (!p.on) { scales(p, c.legs, c.scale, 0.02); p.on = 'skin'; return; } }
    const b = barb(p), l = loc(t).at(p);
    if (p.on === 'lid') { l.ey = 0; l.ez = 0; p.on = ''; COATS[t.pattern](p, c, l, null, t); p.on = 'lid'; return void p.tone(0.86); }
    // (an edge of colour on small feathers is never a ruled line)
    if (!b) { const e = 0.013; l.y += (noise(p.x, p.y, p.z, 0.03, 3) - 0.5) * e; l.z += (noise(p.x, p.y, p.z, 0.03, 9) - 0.5) * e; }
    COATS[t.pattern](p, c, l, b, t);
    if (b) finish(p, b, c.sheen, 1);
  },
  parts(k) {
    const t = k.traits, B = BUILDS[formOf(t)], hs = headOf(t), h = k.local('Head', hs), tip = birdOf(k.skel).beak, tl = k.b('tail'), kind = k.opt('bill'), [, , , , kl] = B.skull, tk = k.opt('tail'), form = formOf(t);
    k.eye({ at: k.j('LeftEye'), r: 0.0285 * hs, dir: [1, 0.05, 0.55], iris: 0.98, pupil: form === 'climber' ? 0.62 : 0.82, lid: 10, rim: 0.2, glint: 0.32 });
    const [w, hi, lo, full, hook, bend, end, nostril] = BILLS[kind], at = h(0, B.skull[0] - 0.026, B.skull[1] + kl * 0.82), g = k.b('deep') * hs;
    beak(k, { at, len: tip[2] - at[2], wide: w * g, high: hi * g, low: lo * g, full, hook, bend, tip: end, nostril });
    // the soft yellow corners of a mouth that is still fed
    if (form === 'young') k.sides((s) => k.cord('gape', [h(0.05 * s, 0.05, 0.135), h(0.05 * s, 0.046, 0.162), h(0.03 * s, 0.046, 0.185)], [0.008 * hs, 0.0105 * hs], k.on('Jaw'), { cols: 7 }));
    const len = 0.24 * tl, long: Record<string, (m: number) => number> = { square: () => len, round: (m) => len * (1.05 - 0.28 * m * m), fork: (m) => len * (form === 'swift' ? 0.62 + 1.25 * Math.pow(m, 3.2) : 0.84 + 0.26 * m), stiff: (m) => len * (1.1 - 0.42 * m), stub: (m) => len * (0.8 - 0.08 * m) };
    coat(k, B, hs, { wing: B.wing, soft: k.b('fluff'), tip: form === 'swift' || form === 'hummer' ? 0.8 : 0.3, primaries: 9, secondaries: form === 'hummer' ? 6 : 8, tail: { n: 10, len: long[tk], wide: form === 'swift' ? 0.021 : 0.03, open: tk === 'fork' ? 9 : tk === 'round' ? 7 : 8, tent: 12, fine: 1, coverts: 2, tip: tk === 'stiff' ? 0.8 : tk === 'fork' ? 0.45 : 0.15 } });
    if (k.opt('crest') === 'peak') peak(k, h, hs);
    if (k.opt('crest') === 'cap') globe(k, h(0, 0.15, 0.03), 0.075 * hs * k.b('crest'), 0.022 * hs, { n: 80 });
    if (form === 'young') down(k, h, hs);
    claws(k, 0.03 * k.b('feet'), 0.0062, 0.7);
    places(k);
  },
  fine: (_x, y, _z, k) => (y > k.j('Head')[1] - 0.08 ? 2.2 : y < 0.2 ? 1.4 : 1),
});
/** The feathers of a peak: they lie up over its cone from the forehead, and stand off behind it in a few points. */
function peak(k: Kit, h: (x: number, y: number, z: number) => V3, hs: number): void {
  const c = k.b('crest'), H = k.on('Crest');
  for (let r = 0; r < 6; r++) for (const x of r % 2 ? [-0.5, 0.5] : [-1, 0, 1]) {
    const f = r / 5, o = k.flesh.onto(h(x * lerp(0.036, 0.05, f), lerp(0.172 + 0.09 * c, 0.15, f), lerp(-0.05 - 0.05 * c, -0.075, f))), up = lerp(46, 4, f) * (Math.PI / 180), d = new Vector3(x * 0.22, Math.sin(up), -Math.cos(up)).normalize(), l = hs * c * lerp(0.1, 0.06, f), q = o.p.clone().addScaledVector(d, -l * 0.35).addScaledVector(o.n, 0.004 * hs);
    feather(k, 'crest', { line: [q, q.clone().addScaledVector(d, l * 0.4), q.clone().addScaledVector(d, l * 0.75), q.clone().addScaledVector(d, l * 1.1).add(new Vector3(0, l * 0.09, 0))], out: new Vector3(x * 1.3, Math.cos(up), Math.sin(up)), wide: hs * 0.021, tip: 0.65, cup: 0.4, fine: 1, skin: H, i: f });
  }
}
/** What is left of the nest on it: wisps of down over the eyes and on the crown. */
function down(k: Kit, h: (x: number, y: number, z: number) => V3, hs: number): void {
  for (let i = 0; i < 22; i++) { const a = i * 2.4, r = 0.03 + 0.05 * ((i * 0.37) % 1), s = i % 2 ? 1 : -1, q = i < 12 ? k.flesh.onto(h(s * (0.075 + 0.012 * (i % 3)), 0.15, 0.03 - 0.012 * i)) : k.flesh.onto(h(Math.sin(a) * r, 0.2, 0.01 + Math.cos(a) * r)); k.lock(q.p, q.n.clone().multiplyScalar(0.8).add(new Vector3(0, 0.25, -0.75)), { len: 0.055 * hs * (0.7 + 0.5 * ((i * 0.61) % 1)), wide: 0.0042 * hs, thick: 0.7, droop: 0.15, skin: k.on('Head') }); }
}
