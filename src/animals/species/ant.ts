import { Matrix4, Vector3 } from 'three';
import { sweep } from '../../core/builder';
import { ball, lathe } from '../../core/prims';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { alive, beatAt, breathe, claws, CRAWLER, feel, fidget, FLYING, gaze, go, jaws, menace, tail, tap, wings, wrist } from '../clips/crawler';
import { bristles, bring, crawl, crawler, CrawlerJoints, crawlerOf, CrawlLeg, feelers, gloss, joints, legIds, legOf, legs, LEGS, legWide, onLegs, places, point, show, sleeve, spines, thick, tips } from '../crawlers';
import { basis, clip, frame, grooves, hoop, over, ribbon, tie, venation, WingForm, WingLayer, WingPlan, wingTint } from '../insects';
import { curve, Kit, v3 } from '../kit';
import { cloud, edge, noise, RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import type { V3, YZ } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';

type Form = 'ant' | 'mantis' | 'hopper';
const formOf = (t: { options: Record<string, string> }) => (t.options.form ?? 'ant') as Form;
/** The measures that bones and flesh have in common. */
function plan(t: Traits) {
  const b = (n: string) => t.body[n] ?? 1, form = formOf(t), stout = b('stout'), long = b('long'), fat = b('gaster'), j = b('jaws'), thickset = t.options.waist === 'none';
  const y = { ant: 0.25, mantis: 0.36, hopper: 0.27 }[form], h = { ant: 0.108, mantis: 0.082, hopper: 0.092 }[form] * b('head') * (1 + 0.1 * t.toon), hz = form === 'ant' ? 0.135 * (0.7 + 0.3 * stout) + h * 0.92 : form === 'mantis' ? 0.345 : 0.175 + h * 0.5, hy = form === 'ant' ? y + 0.02 : form === 'mantis' ? y + 0.29 : y + 0.045;
  const A = (pts: YZ[], z0: number): YZ[] => pts.map(([u, z]) => [y + u, z0 + z * long]);
  const line = form === 'ant' ? (thickset ? A([[-0.005, 0], [0.0, -0.1], [-0.004, -0.2], [-0.012, -0.3], [-0.03, -0.38]], -0.085) : A([[-0.012, 0], [0.004, -0.095 * Math.sqrt(fat)], [0.0, -0.18 * Math.sqrt(fat)], [-0.012, -0.265 * Math.sqrt(fat)], [-0.035, -0.345 * Math.sqrt(fat)]], -0.1)) : form === 'mantis' ? A([[0.0, 0], [-0.012, -0.14], [-0.03, -0.29], [-0.045, -0.43], [-0.05, -0.55]], -0.08) : A([[-0.006, 0], [-0.012, -0.12], [-0.018, -0.24], [-0.022, -0.35], [-0.012, -0.45]], -0.09);
  return { b, form, stout, long, fat, y, h, hy, hz, j, line, thickset, eyeR: h * { ant: 0.36, mantis: 0.52, hopper: 0.42 }[form] * b('eyes') };
}
function bones(t: Traits): CrawlerJoints {
  const { b, form, stout, y, h, hy, hz, j, line, thickset } = plan(t), f = b('feelers'), H = (x: number, u: number, z: number): V3 => [x * h, hy + u * h, hz + z * h], grown = (fl: V3[]) => fl.map(([x, u, z], i) => (i ? H(lerp(fl[0][0], x, f), lerp(fl[0][1], u, f), lerp(fl[0][2], z, f)) : H(x, u, z)));
  const wing = (): V3[][] => wingPlans(t).map((p) => { const w = new WingForm(p), c = (v: number): V3 => { const q = w.at(0.6, v); return [q.x, q.y, q.z]; }; return [p.root, c(0.5), c(1)]; });
  if (form === 'mantis') {
    const s = stout, legs: CrawlLeg[] = [{ hip: [0.045 * s, y - 0.035, 0.04], way: 34, knee: [0.19, y + 0.1], ankle: [0.325, 0.07], foot: 0.41, toe: 6 }, { hip: [0.042 * s, y - 0.035, -0.055], way: -42, knee: [0.23, y + 0.12], ankle: [0.38, 0.07], foot: 0.475, toe: -6 }];
    return { body: [y, 0], chest: [y + 0.02, 0.07], head: [hy - 0.02, hz - h * 0.55], abdomen: line, eye: H(0.86, 0.3, 0.12), jaws: [H(0.16, -0.62, 0.3), H(0.03, -0.92, 0.42)], feelers: grown([[0.2, 0.42, 0.5], [0.5, 1.5, 1.1], [1.0, 2.6, 2.2], [1.5, 3.1, 3.6]]), legs, wings: wing(), arms: { at: [[0.036 * s, y + 0.2, 0.255], [0.082 * s, y + 0.105, 0.315], [0.062 * s, y - 0.005, 0.345], [0.056 * s, y + 0.17, 0.475], [0.05 * s, y + 0.31, 0.58]], on: 'Chest' }, mouth: [hy - h * 0.85, hz + h * 0.4] };
  }
  if (form === 'hopper') return {
    body: [y, 0], head: [hy, hz - h * 0.5], abdomen: line, eye: H(0.56, 0.52, 0.12), jaws: [H(0.24, -0.72, 0.28), H(0.05, -1.02, 0.36)], feelers: grown(t.options.feelers === 'long' ? [[0.22, 0.62, 0.5], [0.7, 1.9, 1.5], [1.5, 2.7, 0.2], [2.2, 2.6, -2.6]] : [[0.22, 0.62, 0.5], [0.5, 1.35, 1.2], [0.85, 1.85, 2.0], [1.1, 2.1, 2.7]]),
    legs: [{ hip: [0.05 * stout, y - 0.07, 0.085], way: 46, knee: [0.09, y - 0.03], ankle: [0.155, 0.065], foot: 0.21, toe: 8 }, { hip: [0.056 * stout, y - 0.075, 0.01], way: -8, knee: [0.1, y - 0.02], ankle: [0.175, 0.065], foot: 0.235 }, { hip: [0.062 * stout, y - 0.045, -0.055], way: -66, knee: [0.3 * b('hind'), y + 0.02 + 0.19 * b('hind')], ankle: [0.335 * b('hind'), 0.055], foot: 0.4 * b('hind'), toe: 4 }],
    wings: wing(), mouth: [hy - h * 0.95, hz + h * 0.35],
  };
  const straight = t.options.feelers === 'beads', w = Math.sqrt(stout);
  return {
    body: [y, 0], head: [hy - 0.004, hz - h * 0.72], abdomen: line, eye: H(0.74, 0.2, 0.2), feelers: grown(straight ? [[0.34, 0.18, 0.72], [0.62, 0.62, 1.2], [0.92, 0.85, 1.75], [1.2, 0.72, 2.3]] : [[0.24, 0.26, 0.78], [0.66, 1.5, 0.86], [1.12, 1.5, 1.75], [1.42, 0.98, 2.6]]),
    jaws: [H(0.4, -0.38, 0.72), H(0.62 * Math.sqrt(j), -0.5, 0.72 + 0.55 * j), H(0.05, -0.56, 0.8 + 0.88 * j)].filter((_, i) => i !== 1),
    legs: [{ hip: [0.036 * w, y - 0.035, 0.07], way: 46, knee: [0.135, y + 0.075], ankle: [0.225, 0.09], foot: 0.305, toe: 8 }, { hip: [0.038 * w, y - 0.04, 0.005], way: -4, knee: [0.145, y + 0.085], ankle: [0.24, 0.09], foot: 0.325 }, { hip: [0.036 * w, y - 0.035, -0.055], way: -48, knee: [0.165, y + 0.1], ankle: [0.27, 0.095], foot: 0.37, toe: -8 }],
    wings: t.options.wings === 'four' ? wing() : undefined, mouth: [hy - h * 0.55, hz + h * (thickset ? 0.9 : 1.15)],
  };
}
/** An ant's four of glass, laid flat along its back; a mantis' and a grasshopper's leathery pair like a roof, with a fan of glass under it. */
function wingPlans(t: Traits): WingPlan[] {
  const { b, form, y, stout, fat } = plan(t), w = b('wings'), q = (p: YZ[]): YZ[] => p.map(([a, c]) => [a * w, c * w]);
  if (form === 'ant') {
    const a = (12 * Math.PI) / 180, r = Math.sqrt(stout);
    return [{ root: [0.03 * r, y + 0.062 * r, 0.02], along: [Math.sin(a), 0.1, -Math.cos(a)], ahead: [1, 0.05, 0], front: q([[0, 0.02], [0.2, 0.06], [0.42, 0.075], [0.64, 0.045]]), back: q([[0, -0.02], [0.16, -0.05], [0.36, -0.1]]), end: q([[0.36, -0.1], [0.53, -0.105], [0.64, -0.05], [0.64, 0.045]]), camber: 0.012 * w, folds: [4, 0.0025] }, { root: [0.032 * r, y + 0.05 * r, -0.03], along: [Math.sin(a * 1.7), 0.06, -Math.cos(a * 1.7)], ahead: [1, 0.05, 0], front: q([[0, 0.018], [0.15, 0.04], [0.4, 0.03]]), back: q([[0, -0.018], [0.1, -0.05], [0.24, -0.085]]), end: q([[0.24, -0.085], [0.36, -0.07], [0.42, -0.03], [0.4, 0.03]]), camber: 0.008 * w, folds: [3, 0.002] }];
  }
  const L = b('long') * (form === 'mantis' ? 0.6 : 0.62), top = form === 'mantis' ? 0.022 + 0.06 * fat : 0.088, z = (p: YZ[]): YZ[] => p.map(([a, c]) => [a * w * L, c * Math.sqrt(w)]), lean = form === 'mantis' ? [0.9, -0.43, 0] : [0.42, -0.9, 0];
  return [
    { root: [0.015 * stout, y + top, form === 'mantis' ? 0.0 : -0.04], along: [0.012, form === 'mantis' ? -0.1 : -0.03, -1], ahead: lean as V3, front: z([[0, 0.05], [0.25, 0.1], [0.65, 0.094], [0.94, 0.045]]), back: z([[0, 0.0], [0.25, -0.004], [0.6, -0.004], [0.84, 0]]), end: z([[0.84, 0], [0.95, 0.004], [0.99, 0.022], [0.94, 0.045]]), camber: 0.014, folds: [3, 0.0014] },
    { root: [0.014 * stout, y + top - 0.016, -0.04], along: [0.03, -0.09, -1], ahead: lean as V3, front: z([[0, 0.028], [0.16, 0.07], [0.38, 0.08], [0.56, 0.05]]), back: z([[0, 0.006], [0.3, 0.01], [0.56, 0.012]]), end: z([[0.56, 0.012], [0.62, 0.018], [0.63, 0.034], [0.56, 0.05]]), camber: 0.004, folds: [7, 0.0018] },
  ];
}
/** Down the middle of its left jaw: short ones are shovels that meet, long ones are sickles. */
function jawLine(j: number, o: (x: number, y: number, z: number) => V3) {
  const g = smoothstep(1.25, 1.6, j), J = Math.sqrt(j);
  return { a: o(0.42, -0.4, 0.6), m: o(lerp(0.44, 0.66 * J, g), -0.5, 0.72 + 0.4 * j), c: o(lerp(0.31, 0.44 * J, g), -0.55, 0.74 + 0.78 * j), e: o(lerp(0.09, 0.04, g), -0.57, 0.8 + 0.9 * j), wide: lerp(0.27 * J, 0.17 * J, g) };
}
const GROW = 1.9, BIG = 140;

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------
const wing4 = (a: ClipContext) => a.options.wings === 'four' || formOf(a) !== 'ant';
/** What its hind body does with each step, and how a heavy one is dragged. */
const CLIPS: Record<string, AnimalClip> = {
  Idle: clip('Stand', 'stand', 6, true, (p, t, u) => {
    p.x += 0.06 * wave(u);
    p.roll -= 1.2 * wave(u);
    breathe(p, u * 3);
    fidget(p, u, 5, 1.3);
    gaze(p, { left: 16 * hold(t, 0.8, 0.92, 2.3, 2.42) - 14 * hold(t, 3.6, 3.7, 4.9, 5.05), up: 5 * wave(u + 0.2), tilt: 9 * hold(t, 3.8, 3.92, 4.8, 5) });
    tail(p, { left: 4 * wave(u + 0.1), up: 5 * hold(t, 2.5, 2.62, 2.7, 2.9) });
    jaws(p, 0.4 * hold(t, 2.6, 2.7, 2.76, 2.86) + 0.4 * hold(t, 2.95, 3.03, 3.06, 3.16));
    tap(p, 'R2', hold(t, 1.5, 1.6, 1.62, 1.74)).shift('L3', { up: 0.4 * hold(t, 4.2, 4.3, 4.32, 4.44) });
    p.blink(blinks(t, 0.85, 3.65, 3.9, 5.5));
  }),
  Call: clip('Click its jaws', 'voice', 1.4, false, (p, t) => {
    const k = hold(t, 0.02, 0.2, 1.05, 1.35), c = [0.3, 0.48, 0.66, 0.92].reduce((m, s) => m + hold(t, s, s + 0.05, s + 0.07, s + 0.15), 0);
    p.up += 9 * k + 3 * c;
    p.y += 0.12 * k;
    jaws(p, k * (1 - c));
    tail(p, { up: 8 * k - 6 * c });
    feel(p, { up: 14 * k, out: 10 * k, curl: 6 * c });
    p.head({ up: 5 * k - 7 * c });
    p.blink(0.4 * c);
  }, { marks: { call: 0.33 } }),
  Threaten: clip('Rear and gape', 'fight', 2.4, true, (p, t, u) => {
    // up on four legs, the jaws wide, the hind body curled through under it
    p.up += 26;
    p.y += 0.22;
    p.z -= 0.12;
    p.left += 5 * wave(u);
    menace(p, 1, wave(u * 2));
    jaws(p, 0.95 + 0.15 * wave(t * 5));
    tail(p, { up: -12, curl: -58 - 6 * wave(u * 4) });
    feel(p, { up: 10, out: 14, wave: 5, at: u * 3 });
    gaze(p, { up: -12, left: 8 * wave(u + 0.1) });
    p.blink(0.24);
    breathe(p, u * 3, 0.6);
  }),
  CarryLeaf: clip('Carry a leaf', 'move', 'walk', true, (p, t, u, a) => {
    // a sail over its head, and what wind there is goes into it
    if (p.skel.has('Leaf')) show(p, 'Leaf', BIG).turn('Leaf', 4 * wave(u * 2 + 0.1), 0, 5 * wave(u + 0.2));
    go(p, a, 'walk', u);
    p.roll += 3.5 * wave(u + 0.2);
    p.up += 5;
    p.head({ up: 9 + 2 * wave(u * 2), tilt: 5 * wave(u + 0.1) });
    jaws(p, 0.42);
    feel(p, { up: -10, out: 22, wave: 6, at: u });
    tail(p, { up: 5, left: 5 * wave(u + 0.15) });
    void t;
  }, { strides: 1 }),
  March: clip('March', 'move', 'walk', true, (p, t, u, a) => {
    // knees up, and all of it nods on the beat; every fourth step a look to the side
    go(p, a, { ...a.gaits.walk, lift: 0.95, curl: 26, stride: a.gaits.walk.stride * 0.86, bob: { much: 0.12, times: 2, at: 0.25 } }, u);
    const eyes = hold(t, 0.5, 0.56, 0.9, 0.97);
    p.up += 7;
    p.head({ up: 5 * wave(u * 2 + 0.2), left: 34 * eyes });
    feel(p, { up: 20 + 8 * wave(u * 2), curl: 14, out: -4 });
    tail(p, { up: 9 + 5 * wave(u * 2 + 0.1) });
    p.blink(0.2 * eyes);
  }, { strides: 2 }),
  Tug: clip('Tug at a straw', 'tricks', 3, true, (p, t, u, a) => {
    // feet braced ahead, and pull; it does not come; a breath, a better hold, and again
    const v = (u * 2) % 1, k = hold(v, 0.06, 0.3, 0.62, 0.86), sh = k * wave(t * 9);
    // (the straw lies on the ground however the head is held)
    if (p.skel.has('Straw')) show(p, 'Straw', BIG).turn('Straw', -19 + 18 * k + sh, 0, 0);
    p.z -= 0.34 * k + 0.012 * sh;
    p.up += -5 + 13 * k;
    p.y -= 0.16 * k;
    p.shift('W', { ahead: 0.12 });
    for (const id of legIds(p, 'W')) p.shift(id, { ahead: 0.14 });
    p.head({ up: -14 + 5 * k, tilt: 9 * k * (u < 0.5 ? 1 : -1) + sh });
    jaws(p, 0.12);
    tail(p, { up: 14 * k - 4, curl: -10 * k, left: 6 * k * (u < 0.5 ? 1 : -1) });
    feel(p, { up: 16 - 20 * k, out: 8 + 14 * k, curl: -10 * k });
    p.blink(0.15 + 0.7 * k);
    void a;
  }),
  Greet: clip('Tap feelers', 'feel', 2.4, true, (p, t, u) => {
    // quick as knitting, one after the other, on somebody who is not there
    p.up += 5;
    p.z += 0.1 + 0.03 * wave(u * 2);
    p.y += 0.05 * wave(u * 2);
    for (const [s, d] of [['L', 0], ['R', 0.5]] as const) { const w = wave(t * 5 + d); feel(p, { up: -10 + 17 * w, out: -14 + 5 * wave(t * 2.5 + d), curl: -8 + 14 * wave(t * 5 + d + 0.15) }, s); }
    gaze(p, { left: 7 * wave(u), up: 4 * wave(u * 2), tilt: 12 * wave(u + 0.15) });
    jaws(p, 0.14 + 0.12 * wave(u * 4));
    point(p, 'R1', hold(u, 0.45, 0.55, 0.85, 0.95), { way: 66, up: 2 + 8 * wave(t * 5), far: 0.78 });
    tail(p, { up: 4 + 3 * wave(u * 2), left: 7 * wave(u * 2) });
    p.blink(Math.max(0.14, blinks(t, 0.8, 1.7)));
  }),
  LiftWeight: clip('Lift two nuts on a twig', 'tricks', 4, true, (p, t, u, a) => {
    // fifty times its own weight, or two hazelnuts: down, a breath, up, and hold it
    if (p.skel.has('Weight')) show(p, 'Weight', BIG);
    const v = (t % 2) / 2, k = keys(v, [[0, 0], [0.12, -0.1], [0.38, 1.04], [0.46, 0.98], [0.7, 1], [0.94, 0.02], [1, 0]]), sh = hold(v, 0.36, 0.46, 0.66, 0.74) * wave(t * 9), m = crawlerOf(p.skel).mouth;
    p.up += -9 + 34 * k + 0.5 * sh;
    p.y += -0.1 + 0.34 * k;
    p.z -= 0.18 * k;
    p.head({ up: -6 + 12 * k + 0.7 * sh });
    for (const [s, d] of [['L', 0], ['R', 1]] as const) bring(p, s + 1, 1, [0.115, m[1] - 0.012, m[2] + 0.05 + 0.002 * d]);
    jaws(p, 0.2);
    tail(p, { up: 10 * k - 3, curl: -16 * k });
    feel(p, { up: 8 + 6 * k, out: 14, wave: 3, at: u * 4 });
    p.blink(Math.max(0.12, 0.75 * hold(v, 0.12, 0.26, 0.36, 0.5)));
    void a;
  }),
};
const FEW: Record<string, null> = { CarryLeaf: null, March: null, Tug: null, Greet: null, LiftWeight: null };

/** A mantis: slow as a leaf in no wind, and then too quick to be seen. */
const MANTIS: Record<string, AnimalClip> = {
  Idle: clip('Stand', 'stand', 6, true, (p, t, u) => {
    p.x += 0.12 * wave(u);
    p.roll -= 2.4 * wave(u);
    breathe(p, u * 2);
    fidget(p, u, 2, 0.6);
    gaze(p, { left: 46 * hold(t, 0.8, 1.05, 2.3, 2.6) - 40 * hold(t, 3.4, 3.6, 4.7, 5), up: 5 * wave(u + 0.2), tilt: 16 * hold(t, 1.3, 1.5, 2.1, 2.4) - 14 * hold(t, 3.8, 4, 4.5, 4.7) });
    p.spine({ arch: 2 * wave(u + 0.2) });
    claws(p, 5 + 12 * hold(t, 2.7, 2.8, 2.86, 3.0));
    p.blink(blinks(t, 0.82, 3.42, 5.5));
  }),
  Pray: clip('Pray', 'tricks', 5, true, (p, t, u) => {
    // hands together, eyes shut; one opens to see who is coming
    p.up += 5;
    p.spine({ arch: 7 + 1.5 * wave(u) });
    for (const [s, g] of [['L', 1], ['R', -1]] as const) point(p, s + 'A', 1, { way: 88, up: -46 + 1.5 * wave(u * 2) * g, far: 0.86 }), wrist(p, { up: 16, out: -7 }, s);
    claws(p, 0);
    p.head({ up: -17 + 3 * wave(u), tilt: 3 * wave(u) });
    feel(p, { up: -6, wave: 3, at: u * 2 });
    tail(p, { up: 3 + 2 * wave(u * 2) });
    breathe(p, u * 2);
    p.blink(1);
    if (p.skel.has('RightLid')) p.blink(1 - 0.75 * hold(t, 2.6, 2.75, 3.5, 3.7));
    p.look(14 * hold(t, 2.6, 2.75, 3.5, 3.7), 0);
  }),
  Sway: clip('Be a leaf in the wind', 'stand', 4, true, (p, t, u, a) => {
    go(p, a, 'stalk', u, { much: 0 });
    p.x += 0.34 * wave(u);
    p.roll -= 7 * wave(u) + 2.5 * wave(u * 2 + 0.1);
    p.left += 3 * wave(u + 0.25);
    p.spine({ twist: 5 * wave(u - 0.08) });
    p.head({ tilt: 8 * wave(u + 0.02), left: -4 * wave(u) });
    tail(p, { left: 6 * wave(u - 0.15), up: 3 * wave(u * 2) });
    feel(p, { wave: 9, at: u * 2 });
    lift2(p, 0.02 * wave(u));
    p.blink(Math.max(0.2, blinks(t, 1.9)));
  }),
  Strike: clip('Strike', 'fight', 1.3, false, (p, t) => {
    // drawn back a hair; out, shut on it, and back to its mouth
    const w = hold(t, 0, 0.34, 0.42, 0.5), s = hold(t, 0.45, 0.53, 0.6, 0.8), hug = hold(t, 0.66, 0.84, 1.08, 1.3);
    p.z += -0.16 * w + 0.36 * s;
    p.up += 5 * w - 13 * s;
    p.spine({ arch: 7 * w - 13 * s });
    for (const [i, d] of [['LA', 0], ['RA', 4]] as const) point(p, i, Math.max(w, s, hug), { way: lerp(lerp(66, 84, s), 88, hug), up: lerp(lerp(-30, 10, s), -34, hug) + d, far: lerp(0.8, 0.97, s) });
    wrist(p, { up: -62 * s + 24 * hug + 8 * w, out: -5 * hug });
    claws(p, 8 + 122 * hold(t, 0.44, 0.5, 0.54, 0.6));
    p.head({ up: 9 * w + 13 * s - 12 * hug });
    jaws(p, 0.6 * hug * Math.abs(wave(t * 5)));
    feel(p, { up: -14 * s, out: 10 * s });
    p.blink(0.3 * w);
  }, { marks: { bite: 0.54 } }),
  Threaten: clip('Open like a flower', 'fight', 3, true, (p, t, u) => {
    // upright, arms flung wide, wings up behind it like a screen
    const v = 0.5 + 0.5 * wave(u);
    p.up += 15;
    p.y += 0.12;
    p.left += 8 * wave(u);
    p.spine({ arch: 15 });
    for (const [s, g] of [['L', 1], ['R', -1]] as const) point(p, s + 'A', 1, { way: 12 + 4 * wave(u * 2) * g, up: 24 + 6 * v, far: 0.95 }), wrist(p, { up: 16, out: 30 }, s);
    claws(p, 74 + 14 * wave(u * 2));
    // (turned about their own length, so that they face whoever it is)
    wings(p, 0.95, 0.8 + 0.08 * wave(t * 8));
    p.both('Wing', 0, 0, 62).both('Hind', 0, 0, 62);
    tail(p, { up: 20, curl: 18 + 4 * wave(t * 3) });
    jaws(p, 0.5);
    gaze(p, { up: -16, left: -6 * wave(u) });
    feel(p, { up: 6, out: 16 });
    p.blink(0.14);
  }),
  EatStart: clip('Get hold of it', 'eat', 0.8, false, (p, t) => { dine(p, ramp(t, 0.1, 0.75), 0); claws(p, 5 + 40 * hold(t, 0.05, 0.25, 0.4, 0.6)); }, { into: 'Eat' }),
  Eat: clip('Eat', 'eat', 3, true, (p, t, u) => { dine(p, 1, u); claws(p, 5); breathe(p, u * 2, 0.6); p.blink(blinks(t, 1.2, 2.6)); }),
  EatEnd: clip('Let go of it', 'eat', 0.8, false, (p, t) => { dine(p, 1 - ramp(t, 0.1, 0.75), 0); claws(p, 5 + 30 * hold(t, 0.05, 0.2, 0.3, 0.6)); }, { into: 'Idle' }),
  Happy: clip('Happy', 'feel', 1.6, true, (p, _t, u) => {
    // bobbing on four legs, one arm up and then the other
    p.y += 0.16 * Math.abs(wave(u * 2)) - 0.04;
    p.roll += 5 * wave(u * 2 + 0.12);
    p.up += 6;
    p.spine({ arch: 6, twist: 6 * wave(u) });
    for (const [s, d] of [['L', 0], ['R', 0.5]] as const) { const v = 0.5 + 0.5 * wave(u + d); point(p, s + 'A', 1, { way: 30, up: -14 + 52 * v, far: 0.9 }), wrist(p, { up: 14, out: 18 }, s), claws(p, 14 + 70 * v, s); }
    p.head({ tilt: 13 * wave(u + 0.1), up: 5 });
    tail(p, { up: 7, left: 8 * wave(u * 2) });
    feel(p, { up: 8, out: 10, wave: 9, at: u * 2 });
    p.blink(0.45);
  }),
  Attack: clip('Lunge and strike', 'fight', 1.2, false, (p, t) => {
    const w = hold(t, 0, 0.3, 0.36, 0.46), s = hold(t, 0.38, 0.5, 0.58, 1.05);
    p.z += -0.3 * w + 0.62 * s;
    p.up += 10 * w - 9 * s;
    p.spine({ arch: 9 * w - 12 * s });
    for (const [i, d] of [['LA', 0], ['RA', 5]] as const) point(p, i, Math.max(w, s), { way: lerp(50, 82, s), up: lerp(8, 4, s) + d, far: 0.95 });
    wrist(p, { up: 20 * w - 54 * s });
    claws(p, 8 + 110 * hold(t, 0.26, 0.4, 0.46, 0.53));
    p.head({ up: 10 * s });
    jaws(p, 0.8 * hold(t, 0.4, 0.55, 0.7, 0.9));
    feel(p, { up: 8 * w, out: 14 * s, curl: -10 * s });
  }, { marks: { bite: 0.52 } }),
};
/** A meal: what it has caught held in both arms and gone through like corn on the cob, `k` of the way. */
function dine(p: APose, k: number, u: number): void {
  p.up += 4 * k;
  p.spine({ arch: (5 + 1.5 * wave(u)) * k });
  for (const [s, d] of [['L', 0], ['R', 0.5]] as const) point(p, s + 'A', k, { way: 84, up: -44 + 5 * wave(u * 2 + d), far: 0.82 }), wrist(p, { up: 12 * k }, s);
  p.head({ up: (-16 + 6 * wave(u * 4)) * k, left: 7 * wave(u * 2) * k, tilt: 6 * wave(u * 2 + 0.1) * k });
  jaws(p, k * (0.35 + 0.35 * wave(u * 10)));
  feel(p, { up: 5 * k, wave: 4 * k, at: u * 3 });
}
/** Its pincers as they are modelled, a little up or down. */
function lift2(p: APose, up: number): void { p.leg('LA', { up }).leg('RA', { up: -up }); }

/** (on its back its long neck is in line with the rest) */
const flat = over((p, t, _u, _a, name) => { const k = name === 'Dead' ? 1 : ramp(t, 0.4, 1.1); p.spine({ arch: 44 * k }); p.head({ up: -10 * k }); }, { Die: CRAWLER.Die, Dead: CRAWLER.Dead });

/** The hind legs of a grasshopper up against its wings: `k` of the way, `at` in the stroke. */
function fiddle(p: APose, k: number, at: number): void {
  for (const [s, d] of [['L', 0], ['R', 0.12]] as const) point(p, s + 3, k, { way: -84, up: 13 + 15 * wave(at + d), far: 0.52 });
}
const HOPPER: Record<string, AnimalClip> = {
  // (its first legs are short beside the hind ones)
  ...over((p, t) => void p.shift('F', { ahead: -0.3 * hold(t, 0.1, 0.8, 1.25, 1.8) }), { Stretch: CRAWLER.Stretch }),
  Call: clip('Chirp', 'voice', 2, false, (p, t) => {
    const k = hold(t, 0.05, 0.3, 1.65, 1.95), on = hold(t, 0.32, 0.36, 0.62, 0.68) + hold(t, 0.76, 0.8, 1.04, 1.1) + hold(t, 1.18, 1.22, 1.52, 1.58);
    p.up += 6 * k;
    fiddle(p, k, t * 9);
    p.y += 0.02 * on * wave(t * 9);
    wings(p, 0.05 * k, 0);
    feel(p, { up: 12 * k, out: 8 * k, wave: 3 * on, at: t * 3 });
    tail(p, { up: 5 * k + 3 * on });
    gaze(p, { up: 8 * k });
    p.blink(0.6 * k);
  }, { marks: { call: 0.34 } }),
  Fiddle: clip('Fiddle for itself', 'tricks', 4.8, true, (p, t, u) => {
    // a long tune with its eyes shut, leaning into it
    p.roll += 5 * wave(u);
    p.left += 6 * wave(u + 0.2);
    p.up += 7 + 2 * wave(u * 2);
    fiddle(p, 1, t * 5);
    point(p, 'L1', hold(u, 0.1, 0.2, 0.42, 0.52), { way: 60, up: 6 + 12 * wave(t * 2.5), far: 0.7 });
    feel(p, { up: 6, out: 10, wave: 9, at: u * 6 });
    p.head({ tilt: 11 * wave(u + 0.1), left: 7 * wave(u + 0.3) });
    tail(p, { up: 4 + 3 * wave(u * 6), left: 4 * wave(u) });
    p.blink(0.55 + 0.45 * ramp(wave(u * 2), -0.4, 0.4));
  }),
  Leap: clip('Leap', 'move', 2.8, false, (p, t, _u, a) => {
    // folded down tight; gone; over the top of it with its wings out, and down on all six
    const c = hold(t, 0.05, 0.5, 0.62, 0.72), v = clamp((t - 0.66) / 1.24, 0, 1), rise = 4 * v * (1 - v), air = hold(t, 0.66, 0.76, 1.78, 1.92), land = hold(t, 1.84, 2.02, 2.06, 2.6), open = hold(t, 0.86, 1.06, 1.6, 1.84);
    p.y += -0.34 * c + 2.1 * rise - 0.32 * land;
    p.z -= 0.12 * c;
    p.up += 7 * c + keys(t, [[0.6, 0], [0.8, 28], [1.25, 4], [1.8, -15], [2.05, 3], [2.5, 0]]);
    wings(p, open, open * beatAt(t, 7));
    for (const s of ['L', 'R']) {
      point(p, s + 3, air, { way: -82, up: keys(t, [[0.66, -58], [0.9, -30], [1.3, -16], [1.8, -56]]), far: keys(t, [[0.66, 0.97], [1.0, 0.96], [1.4, 0.6], [1.8, 0.7]]) });
      for (const [i, w] of [[1, 58], [2, -10]] as const) point(p, s + i, air, { way: w, up: keys(t, [[0.7, -40], [1.2, -20], [1.8, -52]]), far: 0.74 });
    }
    feel(p, { up: 12 * c - 18 * air, curl: 8 * land });
    tail(p, { up: -4 * c + 6 * air });
    p.blink(blinks(t, 0.52, 2.0));
    void a;
  }, { marks: { leap: 0.66, land: 1.9 }, tempo: false }),
  Kick: clip('Kick', 'fight', 1.2, false, (p, t) => {
    const w = hold(t, 0.02, 0.3, 0.38, 0.46), s = hold(t, 0.4, 0.48, 0.56, 0.86);
    p.up += -7 * w - 16 * s;
    p.z += 0.12 * w + 0.16 * s;
    p.y += 0.06 * s;
    for (const [i, d] of [['L3', 0], ['R3', 5]] as const) point(p, i, Math.max(w, s), { way: -86, up: lerp(-12, 6, s) + d, far: lerp(0.42, 0.97, s) });
    tail(p, { up: 8 * s });
    feel(p, { up: -10 * s, out: 10 * w });
    p.head({ up: 14 * s, left: 16 * w });
    p.blink(0.7 * s);
  }, { marks: { kick: 0.48 } }),
};

// ---- the drawing on it -------------------------------------------------------------------------------------------------------------------------
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const w = wingTint(p.on);
  if (w) { p.set(c[w.name] ?? c.dark).tone(w.tone); return; }
  const l = legOf(p), { form, h, hy, hz } = plan(t), n = noise(p.x, p.y, p.z, 0.04, t.seed), pat = t.pattern, skin = !p.on;
  if (l && skin) {
    p.set(c.legs).mix(c.dark, 0.4 * joints(p, 0.05));
    if (pat === 'mottled' || pat === 'petal') p.mix(c.light, pat === 'petal' ? 0.6 * (1 - edge(Math.abs(p.s - 0.5), 0.3, 0.1)) : 0).mix(c.dark, 0.45 * (edge((p.s * 3) % 1, 0.62, 0.08)) * (l.piece === 'coxa' ? 0 : 1) * (pat === 'petal' ? 0 : 1));
    // the herring-bone on a jumping thigh, and its dark knee
    if (form === 'hopper' && l.n === 3) { if (l.piece === 'femur') p.set(c.chest).mix(c.light, 0.75 * (1 - edge(Math.abs(((p.s * 11 + Math.abs(p.wide * 9)) % 1) - 0.5), 0.16, 0.08)) * (1 - edge(p.s, 0.7, 0.05))).mix(c.dark, 0.85 * edge(p.s, 0.92, 0.03)); else if (l.piece === 'tibia') p.set(c.shin).mix(c.dark, 0.8 * (1 - edge(p.s, 0.05, 0.03))).mix(c.light, 0.8 * (1 - edge(Math.abs(p.s - 0.13), 0.035, 0.02))); }
  } else if (p.part === 'gaster' || p.part === 'node') {
    const v = p.s * 5, f = v - Math.floor(v), top = edge(p.ny, -0.2, 0.3);
    p.set(c.gaster);
    if (form === 'ant') p.mix(c.dark, 0.55 * (1 - edge(f, 0.1, 0.05)) * edge(p.s, 0.06, 0.02));
    if (pat === 'banded') p.mix(c.light, 0.85 * edge(f, 0.66, 0.05) * edge(p.s, 0.1, 0.02));
    if (pat === 'amber') p.mix(c.light, 0.75 * edge(p.ny * 0.5 + p.nz * 0.3 + (n - 0.5) * 0.15, 0.1, 0.35)).mix(c.dark, 0.85 * (1 - edge(Math.hypot((f - 0.22) * 0.4, Math.abs(p.nx) - 0.0), 0.085 + 0.2 * (1 - top), 0.03)) * top);
    if (form !== 'ant') p.mix(c.light, 0.5 * (1 - top)).mix(c.dark, 0.35 * (1 - edge(Math.min(f, 1 - f), 0.07, 0.04)));
    if (pat === 'petal') p.mix(c.blush, 0.55 * edge(f, 0.55, 0.15));
  } else if (p.part === 'head') {
    const x = Math.abs(p.x) / h, y = (p.y - hy) / h;
    p.set(c.head);
    if (form === 'ant') p.mix(c.dark, 0.4 * edge(y, 0.6, 0.25)).mix(c.light, 0.35 * (1 - edge(Math.hypot(x / 0.34, (y + 0.42) / 0.3), 1, 0.08)) * edge(p.nz, 0.3, 0.1));
    else if (form === 'mantis') p.mix(c.light, 0.45 * (1 - edge(Math.max(x * 1.6 + y * 0.6, -y - 0.8), 0.24, 0.04)) * edge(p.nz, 0.2, 0.1)).mix(c.blush, pat === 'petal' ? 0.6 * edge(y, 0.3, 0.2) : 0);
    else p.mix(c.light, 0.6 * (1 - edge(Math.abs(x - 0.36), 0.06, 0.03)) * edge(p.nz, 0.0, 0.2)).mix(c.dark, 0.6 * edge(-p.ny, 0.55, 0.1) * 0).mix(c.shield, 0.6 * edge(y, 0.55, 0.12));
  } else if (p.part === 'jaw') p.set(c.jaw).mix(c.dark, 0.75 * edge(p.s, 0.55, 0.25));
  else if (p.part === 'raptor' || p.part === 'arm') {
    p.set(c.chest).mix(c.light, p.part === 'raptor' ? 0.6 * edge(p.nz * 0.6 - p.ny * 0.5, 0.2, 0.3) : 0.1).mix(c.blush, pat === 'petal' ? 0.6 * edge(p.s, 0.5, 0.2) : 0);
    // the eye it has inside each arm, for show
    if (p.part === 'raptor' && p.nx * Math.sign(p.x) < -0.1 && pat !== 'petal') p.mix(c.dark, 1 - edge(Math.abs(p.s - 0.3), 0.1, 0.03)).mix(c.shield, 1 - edge(Math.abs(p.s - 0.3), 0.04, 0.02));
  } else {
    p.set(c.chest);
    if (p.part === 'shield') p.set(c.shield).mix(c.dark, 0.6 * (1 - edge(Math.abs(p.x), 0.006, 0.004))).mix(c.light, 0.8 * (1 - edge(Math.abs(Math.abs(p.x) - 0.045 - 0.12 * Math.abs(p.z + 0.02)), 0.009, 0.005)) * edge(p.ny, 0.1, 0.2));
    if (form === 'mantis') p.mix(c.dark, 0.4 * (1 - edge(Math.abs(p.x), 0.004, 0.004)) * edge(p.ny, 0.3, 0.2)).mix(c.light, 0.35 * edge(-p.ny, 0.3, 0.3)).mix(c.blush, pat === 'petal' ? 0.5 * edge(p.ny, 0.4, 0.3) : 0);
    if (pat === 'two') p.mix(c.dark, 0.35 * edge(p.ny, 0.55, 0.2));
  }
  if (pat === 'mottled' && skin && p.part !== 'jaw') p.mix(c.dark, 0.4 * edge(cloud(p.x, p.y, p.z, 0.05, t.seed), 0.58, 0.05)).mix(c.light, 0.35 * edge(cloud(p.x, p.y, p.z, 0.04, t.seed + 5), 0.62, 0.05));
  if (p.on === 'lid') p.set(c.head).tone(1.15).mix(c.light, 0.12);
  p.on ||= 'skin';
  p.tone(0.94 + 0.12 * n);
  if (p.on === 'skin') p.mix([1, 1, 1], (form === 'ant' ? 0.7 : 0.35) * gloss(p, l ? 11 : 13, undefined, 0.3));
}

// ---- parts -------------------------------------------------------------------------------------------------------------------------------------
/** A piece cut out of a leaf, on its edge: `line` the way its middle goes, `wide` half its width; bitten round its rim; `out` the way it faces. */
function cut(k: Kit, line: Vector3[], wide: number, thin: number, out: Vector3, skin: Float32Array): void {
  const c = curve(line), w = (f: number) => wide * Math.pow(Math.sin(Math.PI * clamp(0.06 + 0.9 * f, 0, 1)), 0.55) * (1 + 0.07 * Math.abs(Math.sin(f * 19)));
  sweep(k.sink('leaf'), Array.from({ length: 27 }, (_, i) => c(i / 26)), (f) => [thin, w(f)], skin, { cols: 8, caps: true, up: out });
  for (const g of [1, -1]) {
    const face = (f: number, u: number) => { const t = c(Math.min(1, f + 0.02)).sub(c(Math.max(0, f - 0.02))).normalize(), x = new Vector3().crossVectors(t, out).normalize(); return c(f).addScaledVector(x, u * w(f)).addScaledVector(out, thin * 0.9 * g * (1 - 0.5 * u * u)); };
    k.cord('rib', [0.02, 0.3, 0.6, 0.96].map((f) => face(f, 0)), thin * 0.9, skin, { cols: 5 });
    for (const f of [0.14, 0.32, 0.5, 0.68]) for (const s of [1, -1]) k.cord('rib', [face(f, 0), face(f + 0.09, 0.42 * s), face(f + 0.13, 0.82 * s)], thin * 0.5, skin, { cols: 4 });
  }
}
const WEAR: WearDef[] = [
  {
    id: 'ant-hardhat',
    label: 'Hard hat with a lamp',
    about: 'Yellow, scratched, and a lamp on it for the lower galleries.',
    slot: 'head',
    for: ['ant', 'bee', 'dragonfly', 'butterfly'],
    channels: { shell: { kind: 'plastic', color: '#f2b62c' }, rib: { kind: 'plastic', color: '#d9981c' }, band: { kind: 'leather', color: '#4a3a30' }, metal: { kind: 'metal', color: '#b8bcc0' }, glow: { kind: 'glow', color: '#fff1b0' }, cord: { kind: 'rubber', color: '#2c2a2e' }, tag: { kind: 'cloth', color: '#f4f0e4' } },
    build(k) {
      const { P, d, m, s, r } = frame(k, 'hat', clamp(k.need('hat').r, 0.05, 0.105) * 0.96, { up: -0.24, ahead: -0.12, tilt: -7 }), l = (ch: string, prof: [number, number][], cols = 26) => lathe(k.sink(ch), prof.map(([q, y]): [number, number] => [q * r, y * r]), m, s, { cols });
      l('shell', [[0.92, 0.06], [1.02, 0.08], [1.03, 0.14], [0.98, 0.18], [0.96, 0.4], [0.84, 0.72], [0.58, 0.95], [0.28, 1.04], [0, 1.06]]);
      l('band', [[0.9, 0.1], [0.94, -0.06], [0.86, -0.08], [0.84, 0.1]]);
      // the peak, and three ribs over the crown
      k.spike('shell', [P(0, 0.12, 0.72), P(0, 0.11, 1.08), P(0, 0.04, 1.36)], r * 0.72, s, { flat: 0.09, tip: 0.55, cols: 12, steps: 5, up: d(0, 1, 0) });
      for (const x of [0, 0.36, -0.36]) k.cord('rib', [-1.25, -0.75, -0.2, 0.35, 0.95].map((a) => { const R = 0.99 * Math.sqrt(1 - x * x * 0.9); return P(x, 0.16 + 0.95 * Math.cos(a) * Math.sqrt(1 - x * x), Math.sin(a) * R); }), [r * 0.045, r * 0.075], s, { cols: 6, up: d(0, 1, 0) });
      // the lamp on its bracket, its cord running back over the hat to a battery
      const c = P(0, 0.56, 0.93), z = d(0, 0.18, 1), y = new Vector3().crossVectors(z, d(1, 0, 0)), lm = basis(d(1, 0, 0), z, y.negate(), c);
      lathe(k.sink('metal'), ([[0, -0.14], [0.2, -0.12], [0.25, 0.0], [0.31, 0.14], [0.31, 0.2], [0.25, 0.2]] as [number, number][]).map(([q, h]): [number, number] => [q * r, h * r]), lm, s, { cols: 18 });
      lathe(k.sink('glow'), ([[0.25, 0.17], [0.16, 0.24], [0, 0.27]] as [number, number][]).map(([q, h]): [number, number] => [q * r, h * r]), lm, s, { cols: 16 });
      k.cord('cord', [P(0.1, 0.68, 0.84), P(0.2, 0.98, 0.42), P(0.18, 1.07, -0.1), P(0.1, 0.86, -0.66), P(0.05, 0.42, -0.98)], r * 0.035, s, { cols: 5 });
      ball(k.sink('band'), basis(d(1, 0, 0), d(0, 1, 0), d(0, 0, 1), P(0, 0.32, -1.0)).multiply(new Matrix4().makeScale(r * 0.26, r * 0.18, r * 0.1)), s, { rows: 8, cols: 12, warp: (q) => { q.x = Math.sign(q.x) * Math.abs(q.x) ** 0.4; q.y = Math.sign(q.y) * Math.abs(q.y) ** 0.4; } });
      k.bead('tag', P(0.72, 0.52, 0.5), [r * 0.13, r * 0.1, r * 0.05], s, { rows: 6, cols: 8, turn: [-20, 55, 0] });
      // a strap under the chin
      const g = k.need('hat'), f = k.flesh.hit([0, k.j('Head')[1], g.at.z], [0, -1, 0]);
      if (f) for (const e of [1, -1]) { const q = k.flesh.hit([0, lerp(f.y, g.at.y, 0.42), g.at.z - r * 0.25], [e, 0, 0], 1, true); if (q) ribbon(k, 'band', [P(0.92 * e, 0.0, -0.1), q.clone().add(new Vector3(0.006 * e, 0, 0)), new Vector3(0.004 * e, f.y - 0.005, g.at.z - r * 0.1)], r * 0.06, new Vector3(e, -0.2, 0), s, { thick: r * 0.02 }); }
    },
  },
  {
    id: 'ant-basket',
    label: 'Basket with a harvest',
    about: 'Willow, two straps, and in it a cut leaf, three berries and a mushroom. It is somebody else\'s turn tomorrow.',
    slot: 'back',
    channels: { willow: { kind: 'straw', color: '#c99a55' }, rod: { kind: 'straw', color: '#9a6a35' }, strap: { kind: 'leather', color: '#6a4128' }, brass: { kind: 'metal', color: '#cfa445' }, leaf: { kind: 'leather', color: '#6fae3e' }, rib: { kind: 'leather', color: '#b9d97a' }, berry: { kind: 'plastic', color: '#c22f3f' }, cap: { kind: 'leather', color: '#d9642f' }, dot: { kind: 'cloth', color: '#f7f0de' } },
    build(k) {
      const g = k.need('girth'), a = k.need('saddle'), r = clamp(a.r * 1.2, 0.05, 0.078), { P, d, s } = frame(k, 'saddle', r, { up: 0.02, ahead: 0 }), R = (y: number) => lerp(0.62, 0.98, smoothstep(0, 1.5, y)), N = 14, H = 1.36;
      // the rods, and the willow woven in and out of them
      for (let i = 0; i < N; i++) { const q = (i / N) * TAU; k.cord('rod', [0, 0.5, 1, H].map((y) => P(Math.sin(q) * R(y), y, Math.cos(q) * R(y) * 0.86)), r * 0.04, s, { cols: 4 }); }
      for (let j = 0; j < 10; j++) { const y = 0.06 + j * 0.132; k.cord('willow', hoop(28, (q) => { const o = 1 + 0.055 * Math.cos((q * N) / 2 + (j % 2) * Math.PI); return P(Math.sin(q) * R(y) * o, y, Math.cos(q) * R(y) * 0.86 * o); }), r * 0.074, s, { closed: true, caps: false, cols: 5 }); }
      for (const e of [0, 1]) k.cord('rod', Array.from({ length: 40 }, (_, i) => { const q = (i / 40) * TAU, tw = q * 11 + e * Math.PI; return P(Math.sin(q) * (R(H) + 0.05 * Math.cos(tw)), H + 0.02 + 0.05 * Math.sin(tw), Math.cos(q) * (R(H) + 0.05 * Math.cos(tw)) * 0.86); }), r * 0.055, s, { closed: true, caps: false, cols: 5 });
      ball(k.sink('willow'), basis(d(1, 0, 0), d(0, 1, 0), d(0, 0, 1), P(0, 0.04, 0)).multiply(new Matrix4().makeScale(r * 0.6, r * 0.06, r * 0.52)), s, { rows: 5, cols: 14 });
      // what is in it
      cut(k, [P(-0.35, 0.9, -0.1), P(-0.42, 1.7, -0.18), P(-0.62, 2.35, -0.4), P(-1.0, 2.8, -0.62)], r * 0.55, r * 0.035, d(0.3, 0.15, 1), s);
      for (const [x, y, z, q] of [[0.36, 1.42, 0.32, 0.3], [0.0, 1.46, 0.42, 0.26], [0.2, 1.68, 0.12, 0.27]]) { k.bead('berry', P(x, y, z), r * q, s, { rows: 8, cols: 12 }); k.cord('rib', [P(x, y + q * 0.9, z), P(x + 0.04, y + q * 1.25, z + 0.03), P(x + 0.14, y + q * 1.45, z)], r * 0.025, s, { cols: 4 }); }
      const mu = basis(d(1, 0.35, 0), d(-0.35, 1, 0.1), d(0, -0.1, 1), P(0.42, 1.3, -0.3)), pr = (p: [number, number][]) => p.map(([q, y]): [number, number] => [q * r, y * r]);
      lathe(k.sink('dot'), pr([[0.13, -0.1], [0.12, 0.45], [0.11, 0.62]]), mu, s, { cols: 10 });
      lathe(k.sink('cap'), pr([[0.12, 0.56], [0.4, 0.52], [0.44, 0.58], [0.36, 0.76], [0.16, 0.88], [0, 0.9]]), mu, s, { cols: 16 });
      for (let i = 0; i < 7; i++) { const q = i * 2.4, o = 0.1 + 0.22 * Math.sqrt(i / 7); k.bead('dot', new Vector3(Math.sin(q) * o * r, (0.89 - o * o * 1.9) * r, Math.cos(q) * o * r).applyMatrix4(mu), [r * 0.05, r * 0.035, r * 0.05], s, { rows: 4, cols: 7 }); }
      // straps: round its forebody and up to the basket
      const ring = k.strap('strap', g.at, g.ahead, { wide: r * 0.36, thick: r * 0.09, round: true, skin: k.trunkAt }), n = ring.length;
      for (const i of [Math.round(n * 0.14), Math.round(n * 0.86)]) { const q = ring[i], e = Math.sign(q.p.x); k.cord('strap', [q.p, P(0.72 * e, 0.35, 0.3), P(0.96 * e, 0.95, 0.2), P(0.96 * e, H, 0.1)], [r * 0.04, r * 0.12], s, { cols: 6, up: new Vector3(e, 0.2, 0) }); k.cord('brass', hoop(10, (t) => P((0.9 + 0.03) * e, 0.8 + 0.13 * Math.cos(t), 0.24 + 0.15 * Math.sin(t))), r * 0.035, s, { closed: true, caps: false, cols: 5 }); }
    },
  },
  {
    id: 'ant-toolbelt',
    label: 'Tool belt',
    about: 'A hammer, a spanner, a pouch of nails and a flat pencil. The nest does not dig itself.',
    slot: 'body',
    channels: { belt: { kind: 'leather', color: '#7a4a2a' }, pouch: { kind: 'leather', color: '#a56a3a' }, brass: { kind: 'metal', color: '#d6a945' }, steel: { kind: 'metal', color: '#aeb6bc' }, wood: { kind: 'straw', color: '#d9a45c' }, lead: { kind: 'plastic', color: '#d8463a' }, stitch: { kind: 'cloth', color: '#ecd9b0' } },
    build(k) {
      const a = k.need('belt'), r = clamp(a.r, 0.05, 0.13), w = clamp(r * 0.3, 0.018, 0.034), t = w * 0.24, s = k.on(a.bone), ring = k.strap('belt', a.at, a.ahead, { wide: w * 1.3, thick: t, skin: () => s }), n = ring.length, z = a.ahead, at = (deg: number) => { const f = ((((deg % 360) + 360) % 360) / 360) * n, i = Math.floor(f) % n, u = f - Math.floor(f); return { p: ring[i].p.clone().lerp(ring[(i + 1) % n].p, u), n: ring[i].n.clone().lerp(ring[(i + 1) % n].n, u).normalize() }; };
      for (const g of [0.44, -0.44]) k.cord('stitch', hoop(30, (q) => { const e = at((q / TAU) * 360); return e.p.clone().addScaledVector(z, w * 1.3 * g).addScaledVector(e.n, t * 0.15); }), w * 0.035, s, { closed: true, caps: false, cols: 4 });
      // `P(deg, down, out, along)`: hung on the belt at that place of it
      const P = (deg: number) => { const e = at(deg), dn = new Vector3(0, -1, 0).addScaledVector(e.n, e.n.y).normalize(); if (dn.lengthSq() < 0.5) dn.set(1, 0, 0); return (u: number, o: number, l: number) => e.p.clone().addScaledVector(dn, u * w).addScaledVector(e.n, o * w).addScaledVector(z, l * w); }, frameAt = (deg: number, c: Vector3) => { const e = at(deg), dn = new Vector3(0, -1, 0).addScaledVector(e.n, e.n.y).normalize(); return basis(new Vector3().crossVectors(dn.clone().negate(), e.n).normalize(), dn.clone().negate(), e.n, c); }, sq = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e), box = (ch: string, deg: number, c: Vector3, e: V3) => ball(k.sink(ch), frameAt(deg, c).multiply(new Matrix4().makeScale(e[0] * w, e[1] * w, e[2] * w)), s, { rows: 10, cols: 16, warp: (q) => { q.x = sq(q.x, 0.45); q.y = sq(q.y, 0.45); q.z = sq(q.z, 0.6); } });
      // the buckle on top
      const top = P(0), e0 = at(0);
      k.cord('brass', [top(0, 0.1, -0.7), top(0.9, 0.1, -0.7), top(0.9, 0.1, 0.7), top(-0.9, 0.1, 0.7), top(-0.9, 0.1, -0.7)].map((q) => q.clone()), w * 0.11, s, { cols: 6 });
      k.cord('brass', [top(-0.8, 0.12, 0), top(0.9, 0.14, 0)], w * 0.08, s, { cols: 5 });
      void e0;
      // a pouch with a flap and nails in it, on its left
      { const q = P(74); box('pouch', 74, q(0.7, 0.42, 0), [1.05, 1.05, 0.46]); box('belt', 74, q(0.2, 0.56, 0), [1.12, 0.5, 0.42]); k.bead('brass', q(0.6, 1.0, 0), w * 0.13, s, { rows: 5, cols: 8 }); for (const l of [-0.5, -0.15, 0.25, 0.6]) k.cord('steel', [q(0.1, 0.35, l), q(-0.62, 0.4 + 0.1 * l, l * 1.15)], w * 0.055, s, { cols: 5 }), k.bead('steel', q(-0.64, 0.4 + 0.1 * l, l * 1.15), [w * 0.13, w * 0.04, w * 0.13], s, { rows: 4, cols: 7 }); }
      // the hammer in its loop, on its right
      { const q = P(-78); k.cord('wood', [q(-0.4, 0.55, 0), q(0.8, 0.5, 0.05), q(2.3, 0.42, 0.12)], w * 0.15, s, { cols: 7 }); k.cord('steel', [q(-0.52, 0.6, -0.72), q(-0.52, 0.62, 0), q(-0.5, 0.6, 0.45)], w * 0.24, s, { cols: 8 }); k.bead('steel', q(-0.52, 0.6, -0.82), [w * 0.3, w * 0.3, w * 0.3], s, { rows: 6, cols: 10 }); for (const g of [0.13, -0.13]) k.spike('steel', [q(-0.5, 0.6 + g, 0.4), q(-0.42, 0.6 + g, 0.8), q(-0.1, 0.58 + g * 1.4, 1.1)], w * 0.12, s, { tip: 0.4, cols: 6, steps: 5 }); k.cord('belt', hoop(12, (u) => q(0.35, 0.5 + 0.36 * Math.cos(u), 0.36 * Math.sin(u))), [w * 0.06, w * 0.2], s, { closed: true, caps: false, cols: 6, up: new Vector3(0, 0, 1) }); }
      // a spanner and a pencil in a sheath behind them
      { const q = P(118); box('pouch', 118, q(0.75, 0.3, 0), [0.75, 0.95, 0.3]); k.cord('steel', [q(0.6, 0.3, 0.3), q(-0.75, 0.42, 0.34)], w * 0.13, s, { cols: 6 }); for (const g of [1, -1]) k.spike('steel', [q(-0.7, 0.42, 0.34), q(-1.02, 0.44, 0.34 + 0.26 * g), q(-1.36, 0.46, 0.34 + 0.15 * g)], w * 0.14, s, { tip: 0.6, cols: 6, steps: 5 }); k.cord('lead', [q(0.6, 0.3, -0.32), q(-0.9, 0.4, -0.36)], w * 0.12, s, { cols: 6 }); k.spike('wood', [q(-0.9, 0.4, -0.36), q(-1.1, 0.42, -0.365), q(-1.28, 0.43, -0.37)], w * 0.12, s, { tip: 0.1, cols: 6, steps: 4 }); }
    },
  },
  {
    id: 'ant-bugle',
    label: 'Bugle',
    about: 'Brass, on a red cord with tassels. Four notes, and everybody is up.',
    slot: 'neck',
    channels: { brass: { kind: 'metal', color: '#dcae3e' }, inside: { kind: 'metal', color: '#9a6f24' }, cord: { kind: 'knit', color: '#c4343a' }, silk: { kind: 'cloth', color: '#e9c451' } },
    build(k) {
      const a = k.need('neck'), r = clamp(a.r, 0.045, 0.085), s = k.on(a.bone), n = 26, ring = k.ring(a.at, a.ahead, n, r * 0.06);
      // the cord round it, twisted of two
      for (const e of [0, 1]) k.cord('cord', Array.from({ length: n * 2 }, (_, i) => { const q = ring[Math.floor(i / 2)], q2 = ring[Math.ceil(i / 2) % n], p = q.p.clone().lerp(q2.p, 0.5), tw = i * 0.95 + e * Math.PI; return p.addScaledVector(a.ahead, Math.cos(tw) * r * 0.055).addScaledVector(q.n, Math.sin(tw) * r * 0.055); }), r * 0.06, s, { closed: true, caps: false, cols: 5 });
      // hung at its left side: a tube wound once round and a wide bell ahead
      const high = formOf(k.traits) === 'ant', q = ring[Math.round(n * (high ? 0.11 : 0.25))], c = q.p.clone().add(high ? new Vector3(r * 0.32, r * 0.34, -r * 0.3) : new Vector3(r * 0.5, -r * 0.62, r * 0.1)), Z = new Vector3(0.2, high ? 0.16 : -0.05, 1).normalize(), Y = new Vector3(0, 1, 0), X = new Vector3().crossVectors(Y, Z).normalize(), P = (x: number, y: number, z: number) => c.clone().addScaledVector(X, x * r).addScaledVector(Y, y * r).addScaledVector(Z, z * r);
      const loop = Array.from({ length: 27 }, (_, i) => { const t = i / 26, g = t * TAU * 1.0 + Math.PI * 0.5; return P(0.16 * (t - 0.5), 0.32 * Math.sin(g) - 0.02, 0.62 * Math.cos(g) - 0.1); });
      k.cord('brass', [P(-0.1, 0.34, -1.25), P(-0.09, 0.32, -0.7), ...loop.filter((_, i) => i % 3 === 0), P(0.1, 0.3, 0.45)], r * 0.075, s, { cols: 8 });
      lathe(k.sink('brass'), ([[0.075, 0], [0.09, 0.25], [0.15, 0.5], [0.3, 0.72], [0.46, 0.82], [0.48, 0.85], [0.44, 0.86]] as [number, number][]).map(([u, v]): [number, number] => [u * r, v * r]), basis(X, Z, X.clone().cross(Z), P(0.1, 0.3, 0.38)), s, { cols: 22 });
      lathe(k.sink('inside'), ([[0.44, 0.855], [0.28, 0.73], [0.12, 0.5], [0, 0.42]] as [number, number][]).map(([u, v]): [number, number] => [u * r, v * r]), basis(X, Z, X.clone().cross(Z), P(0.1, 0.3, 0.38)), s, { cols: 20 });
      lathe(k.sink('brass'), ([[0, -0.02], [0.12, -0.02], [0.15, 0.02], [0.08, 0.12], [0.075, 0.24]] as [number, number][]).map(([u, v]): [number, number] => [u * r, v * r]), basis(X, Z, X.clone().cross(Z), P(-0.1, 0.34, -1.34)), s, { cols: 14 });
      for (const z of [0.18, -0.38]) k.cord('brass', hoop(10, (g) => P(0.02 + 0.13 * Math.cos(g), 0.31 + 0.06 * Math.sin(g), z)), r * 0.03, s, { closed: true, caps: false, cols: 5 });
      // the cord goes round it, with a tassel at each end
      for (const [z, i] of high ? [[0.62, 0.06], [-0.72, 0.17]] : [[0.62, 0.14], [-0.72, 0.3]]) { const e = ring[Math.round(n * i)]; k.cord('cord', [e.p, e.p.clone().lerp(P(0.0, 0.4, z), 0.55).add(new Vector3(r * 0.12, 0, 0)), P(0.02, 0.36, z)], r * 0.055, s, { cols: 6 }); k.bead('cord', P(0.04, 0.24, z), r * 0.09, s, { rows: 6, cols: 8 }); for (let j = 0; j < 7; j++) { const g = (j / 7) * TAU; k.cord('silk', [P(0.04 + 0.03 * Math.cos(g), 0.2, z + 0.03 * Math.sin(g)), P(0.05 + 0.09 * Math.cos(g), -0.02, z + 0.09 * Math.sin(g)), P(0.05 + 0.1 * Math.cos(g), -0.24, z + 0.1 * Math.sin(g))], r * 0.024, s, { cols: 4 }); } }
    },
  },
  {
    id: 'ant-boots',
    label: 'Work boots',
    about: 'Steel toes, red laces. Three pairs is a lot of laces.',
    slot: 'feet',
    for: ['ant', 'bee', 'dragonfly'],
    channels: { boot: { kind: 'leather', color: '#a4683a' }, cuff: { kind: 'knit', color: '#d9cdb0' }, sole: { kind: 'rubber', color: '#3a3230' }, cap: { kind: 'metal', color: '#a9b0b5' }, lace: { kind: 'cloth', color: '#cf3f34' } },
    build(k) {
      sleeve(k, 'boot', { piece: 1, from: 0.68, to: 1, off: 0.0085, rim: 'cuff', n: 1 });
      crawlerOf(k.skel).joints.legs.forEach((_l, i) => k.sides((sg, side) => {
        const a = k.skel.at[k.skel.index[`${side}Foot${i + 1}`]], b = k.skel.at[k.skel.index[`${side}Tip${i + 1}`]], s = k.on(`${side}Foot${i + 1}`), z = b.clone().sub(a), len = z.length(), y = new Vector3(0, 1, 0).addScaledVector(z.normalize(), -z.y).normalize(), x = new Vector3().crossVectors(y, z), w = legWide(k, i, 1, 0.97), r = w.r * 0.9 + 0.0135, c = a.clone().lerp(b, 0.58).addScaledVector(y, r * 0.22);
        const foot = (ch: string, wide: number, top: number, low: number, l: number, from = -1) => ball(k.sink(ch), basis(x, y, z, c).multiply(new Matrix4().makeScale(r * wide, r * wide, len * l)), s, { rows: 12, cols: 16, warp: (p) => { const blunt = Math.sqrt(Math.max(0, 1 - p.z * p.z)), f = blunt > 1e-4 ? Math.pow(blunt, 0.5) / blunt : 1; p.x *= f * (1 + 0.16 * p.z); p.y = clamp(p.y * f * 1.05, low, top); p.z = Math.max(p.z, from); } });
        foot('boot', 1.0, 1.05, -0.62, 0.66);
        foot('cap', 1.04, 0.92, -0.5, 0.685, 0.42);
        foot('sole', 1.13, -0.46, -0.8, 0.7);
        k.bead('boot', new Vector3(w.at.x * sg, w.at.y, w.at.z), w.r + 0.0088, s, { rows: 10, cols: 16 });
        k.bead('sole', c.clone().addScaledVector(z, -len * 0.38).addScaledVector(y, -r * 0.94), [r * 0.72, r * 0.22, r * 0.62], s, { rows: 5, cols: 10 });
        // crossed laces over the instep and a bow
        const q = (u: number, v: number) => c.clone().addScaledVector(z, v * len).addScaledVector(x, u * r).addScaledVector(y, r * (1.07 - 0.36 * u * u));
        for (const v of [-0.18, -0.02, 0.13]) for (const g of [1, -1]) k.cord('lace', [q(0.5 * g, v), q(0, v + 0.055), q(-0.5 * g, v + 0.11)], r * 0.07, s, { cols: 4 });
        tie(k, 'lace', 'lace', q(0, -0.24), { x, out: y.clone().addScaledVector(z, 0.5), w: r * 0.75, skin: s, high: 0.16, droop: 0.4 });
      }));
    },
  },
];

const NO_WINGS = { OpenWings: null, TakeOff: null, Fly: null, Hover: null, Land: null };
registerSpecies({
  id: 'ant',
  label: 'Ant',
  about: 'Three beads on a string, six long legs and a good grip. Nobody is in charge and it gets done. With them a termite, two mantises that pray, and two that jump and fiddle.',
  group: 'small',
  plan: 'crawler',
  scale: 0.11,
  sliders: {
    head: { label: 'Head', min: 0.7, max: 1.8 }, jaws: { label: 'Jaws', min: 0.5, max: 1.8 }, eyes: { label: 'Eyes', min: 0.6, max: 1.5 }, feelers: { label: 'Feelers', min: 0.5, max: 1.5 }, stout: { label: 'Forebody', min: 0.75, max: 1.6 }, gaster: { label: 'Hind body', min: 0.65, max: 2.2 }, long: { label: 'Length of the hind body', min: 0.7, max: 1.5 }, legs: { label: 'Legs', min: 0.7, max: 1.5 }, hind: { label: 'Jumping legs', min: 0.7, max: 1.35 }, wings: { label: 'Wings', min: 0.7, max: 1.35 }, fur: { label: 'Bristles', min: 0, max: 1.6 },
  },
  options: {
    form: { label: 'It is', values: ['ant', 'mantis', 'hopper'] },
    waist: { label: 'Waist', values: ['node', 'none'] },
    feelers: { label: 'Feelers', values: ['elbow', 'beads', 'long'] },
    wings: { label: 'Wings of an ant', values: ['none', 'four'] },
    thorns: { label: 'Thorns', values: ['none', 'some'] },
    petals: { label: 'Petals on its legs', values: ['none', 'some'] },
  },
  patterns: ['plain', 'two', 'banded', 'amber', 'mottled', 'petal'],
  shapedBy: ['pattern'],
  colors: { head: '#8a2f1f', chest: '#9a3a22', gaster: '#3a1d1a', legs: '#6a2a1e', light: '#e8b07a', dark: '#1f1214', jaw: '#7a3a22', eyes: '#c98a2e', feeler: '#6a2a1e', bristle: '#d9b48a', shield: '#6f8f3a', shin: '#c9573a', blush: '#e88aa8', wing: '#d8e4e4', edge: '#7a5a3a', vein: '#6a4a34', fan: '#e8dcb8', leaf: '#6fae3e', rib: '#b9d97a' },
  breeds: {
    red: { label: 'Red wood ant', about: 'Builds a hill as high as a man out of pine needles, one at a time, and defends it from walkers.', pattern: 'two' },
    black: { label: 'Black garden ant', about: 'It has found your sugar. It has told the others. It was not personal.', size: 0.7, body: { head: 0.92, stout: 0.88, gaster: 1.3, legs: 0.88, eyes: 1.2, jaws: 0.72, feelers: 1.08, fur: 0.45 }, pattern: 'banded', colors: { head: '#2e2a33', chest: '#34303a', gaster: '#27242e', legs: '#4a3834', light: '#6d6674', bristle: '#a8a2b0', dark: '#120f13', jaw: '#5a3a2c', eyes: '#d9a24a', feeler: '#4a3630' } },
    leafcutter: { label: 'Leafcutter', about: 'It does not eat the leaf. It feeds it to a mushroom, and eats the mushroom. This is farming.', size: 1.0, body: { head: 1.22, stout: 1.02, gaster: 0.84, legs: 1.22, jaws: 1.2, eyes: 0.95, fur: 0.4 }, options: { thorns: 'some' }, colors: { head: '#b5562a', chest: '#a84c26', gaster: '#8f3f22', legs: '#a8522c', light: '#f0b878', dark: '#4a1e14', jaw: '#6a2c1a', eyes: '#3a2a22', feeler: '#a8522c', bristle: '#f0cfa0' } },
    bullet: { label: 'Bullet ant', about: 'An inch of bad news. It squeaks first, out of politeness.', size: 1.6, body: { head: 1.0, stout: 1.42, gaster: 1.15, long: 1.2, legs: 1.12, jaws: 1.4, eyes: 0.85, fur: 1.6, feelers: 1.2 }, colors: { head: '#5a3024', chest: '#4a2820', gaster: '#3a2220', legs: '#5f3626', light: '#c08a5a', dark: '#150d0e', jaw: '#6a3a24', eyes: '#d96a2e', feeler: '#4a2c24', bristle: '#e3ab63' } },
    soldier: { label: 'Soldier ant', about: 'Mostly head. It stands in the doorway, and the door is its head.', size: 1.3, body: { head: 1.72, stout: 1.08, gaster: 0.9, legs: 1.08, jaws: 1.7, eyes: 0.7, feelers: 0.9, fur: 0.5 }, pattern: 'two', colors: { head: '#c98a4a', chest: '#a8622e', gaster: '#5a2f20', legs: '#8f5028', light: '#f3d3a0', dark: '#3a1c14', jaw: '#4a2418', eyes: '#3a2a26', feeler: '#8f5028' } },
    honeypot: { label: 'Honeypot ant', about: 'A living jar. The others fill it up in the good months and come round with a cup in the bad ones.', size: 0.95, body: { head: 0.98, stout: 0.95, gaster: 2.05, legs: 1.12, jaws: 0.85, eyes: 1.1, long: 0.82, fur: 0.25 }, pattern: 'amber', colors: { head: '#d9973a', chest: '#c9842e', gaster: '#e08a1c', legs: '#b8752e', light: '#ffd876', dark: '#6a3416', jaw: '#8a4a20', eyes: '#5a3a2a', feeler: '#b8752e' } },
    queen: { label: 'Queen ant', about: 'She flies once in her life, on a warm evening in July, and then takes her wings off and starts a town.', size: 1.5, body: { head: 0.92, stout: 1.5, gaster: 1.42, long: 1.12, legs: 0.98, jaws: 0.8, eyes: 1.2, feelers: 0.9 }, options: { wings: 'four' }, pattern: 'banded', colors: { head: '#4a2a24', chest: '#4f2c24', gaster: '#3a221f', legs: '#6a3a28', light: '#c9925a', dark: '#1c1012', jaw: '#6a3a26', eyes: '#d9a24a', feeler: '#6a3a28', wing: '#e3dcc4' }, clips: { ...alive(FLYING), CarryLeaf: null, LiftWeight: null } },
    termite: { label: 'Termite', about: 'Not an ant, and it would like that written down. Soft, white, blind, and it has eaten the piano.', size: 0.8, body: { head: 1.08, stout: 1.12, gaster: 0.95, legs: 0.76, jaws: 0.8, eyes: 0.62, feelers: 0.95, fur: 0.25 }, options: { waist: 'none', feelers: 'beads' }, pattern: 'banded', colors: { head: '#d99a4a', chest: '#e9d3a8', gaster: '#e6d6b4', legs: '#e0c08a', light: '#fbf3dc', dark: '#9a6a3a', jaw: '#6a3a20', eyes: '#5a3a2c', feeler: '#d9b070' } },
    mantis: { label: 'Praying mantis', about: 'It stands with folded hands and looks at you over its shoulder, which almost nobody else that size can do. Do not take it for piety.', size: 2.1, body: { eyes: 1, feelers: 1, legs: 1 }, options: { form: 'mantis' }, colors: { head: '#7fb043', chest: '#79a93f', gaster: '#8fbf55', legs: '#86b04a', light: '#d9e89a', dark: '#3f5a24', jaw: '#a8b85a', eyes: '#d9d06a', feeler: '#8a7a3a', shield: '#f1e8c0', wing: '#6f9f3a', edge: '#c9b56a', vein: '#a8c86a', fan: '#e8efc8', blush: '#a8c86a' }, gaits: mantisGaits(), clips: { ...FEW, ...flat, ...alive({ ...FLYING, ...MANTIS }) } },
    orchid: { label: 'Orchid mantis', about: 'A flower with opinions. Butterflies come to it of their own accord.', size: 1.6, body: { eyes: 1.1, feelers: 0.75, legs: 0.86, gaster: 1.4, long: 0.86, stout: 1.1, wings: 0.96 }, options: { form: 'mantis', petals: 'some' }, pattern: 'petal', colors: { head: '#f6e6ea', chest: '#f8ecee', gaster: '#fbf1ee', legs: '#f4d3dc', light: '#fffaf4', dark: '#b8607c', jaw: '#d99ab0', eyes: '#c96a9a', feeler: '#c98aa0', shield: '#f7d3a0', wing: '#fbf2ee', edge: '#e89ab4', vein: '#efc3d0', fan: '#fdf3f0', blush: '#ee9ab6' }, gaits: mantisGaits(), clips: { ...FEW, ...flat, ...alive({ ...FLYING, ...MANTIS }) } },
    grasshopper: { label: 'Grasshopper', about: 'It plays all summer on its own legs. When it has had enough of you it is suddenly somewhere else.', size: 1.7, options: { form: 'hopper' }, colors: { head: '#8fb84a', chest: '#86ad42', gaster: '#b8c25a', legs: '#8fae4a', light: '#f0e6a0', dark: '#33401f', jaw: '#6a5a2a', eyes: '#b8642e', feeler: '#a8763a', shield: '#6a9438', shin: '#d9503a', wing: '#7f8f42', edge: '#d9cf8a', vein: '#55662e', fan: '#e8653f' }, clips: { ...FEW, ...alive({ ...FLYING, ...HOPPER }) } },
    cricket: { label: 'Cricket', about: 'It lives behind the stove and knows one song. The house is thought to be lucky.', size: 1.25, body: { head: 1.08, stout: 1.15, gaster: 1.2, long: 0.86, hind: 0.86, legs: 0.86, feelers: 1.2, wings: 0.8, eyes: 0.95 }, options: { form: 'hopper', feelers: 'long' }, pattern: 'mottled', colors: { head: '#6a4428', chest: '#7a5232', gaster: '#8a6240', legs: '#8f6438', light: '#e0b878', dark: '#2c1c15', jaw: '#3a241a', eyes: '#e0b04a', feeler: '#4a3020', shield: '#5a3a24', shin: '#7a5230', wing: '#6f4a2a', edge: '#d9a862', vein: '#3f281a', fan: '#d9c49a' }, clips: { ...FEW, ...alive({ ...FLYING, ...HOPPER }) } },
  },
  skeleton(t) {
    const f = formOf(t), J = onLegs(bones(t), plan(t).b('legs')), flat: V3 = f === 'mantis' ? [0, -76, 25] : [0, -78, 62], s = crawler(J, f === 'ant' ? { head: 0.75, jaw: [0, 40, 0], low: 0.92, rate: 8, wings: wing4(t as never) ? [{ open: [2, -70, 0], beat: [48, 34] }, { open: [2, -54, 0], beat: [48, 34] }] : [] } : { head: f === 'mantis' ? 1 : 0.5, jaw: [0, 26, 0], low: f === 'mantis' ? 0.72 : 0.84, clawOpen: 34, clawOver: [0, 0.6, -0.8], rate: 7, air: f === 'mantis' ? 34 : 12, wings: [{ open: flat, beat: [44, 22] }, { open: [0, flat[1] + 30, flat[2]], beat: [50, 34], grow: GROW }] });
    if (f !== 'ant') return s;
    const m = crawlerOf(s).mouth;
    return s.bone('Leaf', 'Head', m).bone('Weight', 'Head', m).bone('Straw', 'Head', m);
  },
  flesh(k) {
    const f = k.flesh, t = k.traits, { form, h, stout, fat, line, thickset, j } = plan(t), H0 = k.local('Head', h), up = k.j('Body')[1] - plan(t).y, B = k.local('Body'), L = line.map(([y, z]): V3 => [0, y + up, z]), n = ['Abdomen', 'Abdomen2', 'Abdomen3', 'Abdomen4'], w = Math.sqrt(stout), rings = (prof: number[], at: number[], part = 'gaster', deep = 0.006) => grooves(k, part, at.map((v) => { const a = Math.min(L.length - 2, Math.floor(v)), q = v - a, r = lerp(prof[a], prof[a + 1], q) * 1.08; return { y: lerp(L[a][1], L[a + 1][1], q), z: lerp(L[a][2], L[a + 1][2], q), w: r, up: r, down: r }; }), 0.008, deep);
    f.cell = 0.0112;
    if (form === 'ant') {
      const o = (x: number, y: number, z: number): V3 => H0(x, y + 0.004 / h, z + 0.72), r = 0.052 * stout;
      // three beads: the forebody with its saddle, a knot in the thread, the hind body
      f.tube({ part: 'chest', bones: ['Body'], k: 0.012, cap: 0.8, keys: [{ p: B(0, 0.004, 0.128 * (0.7 + 0.3 * stout)), r: r * 0.62 }, { p: B(0, 0.012 * w, 0.075), r: [r * 1.02, r * 1.12] }, { p: B(0, 0.004, 0.01), r: [r * 0.88, r * 0.94] }, { p: B(0, 0.004, -0.055), r: [r * 0.84, r * 0.98] }, { p: B(0, -0.006, -0.105), r: r * 0.56 }] });
      f.crease([[r * 0.92, B(0, 0, 0)[1] + 0.02, 0.03], [r * 0.5, B(0, 0, 0)[1] + r * 0.95, 0.024], [0, B(0, 0, 0)[1] + r * 1.12, 0.022]], 0.009, 0.01, 'chest');
      f.crease([[-r * 0.92, B(0, 0, 0)[1] + 0.02, 0.03], [-r * 0.5, B(0, 0, 0)[1] + r * 0.95, 0.024], [0, B(0, 0, 0)[1] + r * 1.12, 0.022]], 0.009, 0.01, 'chest');
      const g = 0.108 * Math.sqrt(fat) * (0.45 + 0.55 * fat ** 0.35);
      if (thickset) { const prof = [r * 0.98, 0.074, 0.088, 0.078, 0.036].map((q) => q * fat); f.tube({ part: 'gaster', bones: n, k: 0.016, cap: 0.8, keys: L.map((p, i) => ({ p, r: prof[i] })) }); rings(prof, [0.55, 1.1, 1.65, 2.2, 2.8, 3.4]); }
      else {
        f.tube({ part: 'node', bones: ['Abdomen'], k: 0.01, cap: 0.7, keys: [{ p: [0, L[0][1] + 0.002, L[0][2] + 0.012], r: thick(k, 0.018 * w) }, { p: [0, L[0][1] + 0.004, L[0][2] - 0.012], r: thick(k, 0.016 * w) }, { p: [0, lerp(L[0][1], L[1][1], 0.6) - 0.004, lerp(L[0][2], L[1][2], 0.92)], r: thick(k, 0.019 * w) }] });
        f.ball({ part: 'node', bone: 'Abdomen', at: [0, L[0][1] + 0.018, lerp(L[0][2], L[1][2], 0.4)], r: [0.029 * w, 0.04 * w, 0.021 * w], k: 0.012 });
        const prof = [0.02, g * 0.74, g * 1.05, g * 0.88, g * 0.3], at = L.map((p) => [...p] as V3);
        at[1][2] -= g * 0.32;
        f.tube({ part: 'gaster', bones: n.slice(1), k: 0.008, cap: 0.72, keys: [{ p: at[1], r: g * 0.72 }, { p: at[2], r: g * 1.05 }, { p: at[3], r: g * 0.9 }, { p: at[4], r: g * 0.34 }] });
        rings(prof.map((q) => q * 1.02), [1.55, 2.1, 2.65, 3.2], 'gaster', 0.0065);
      }
      // the head: a heart, broad behind, with a shield over the jaws
      f.tube({ part: 'chest', bones: ['Body', 'Head'], k: 0.012, keys: [{ p: B(0, 0.002, 0.11), r: h * 0.36 }, { p: o(0, -0.05, -0.5), r: h * 0.34 }] });
      f.both(() => f.ball({ part: 'head', bone: 'Head', at: o(0.36, 0.14, -0.22), r: [h * 0.58, h * 0.62, h * 0.62], k: 0.016 }));
      f.ball({ part: 'head', bone: 'Head', at: o(0, -0.04, 0.18), r: [h * 0.82, h * 0.7, h * 0.72], k: 0.024 });
      f.ball({ part: 'head', bone: 'Head', at: o(0, -0.34, 0.6), r: [h * 0.5, h * 0.24, h * 0.24], k: 0.02 });
      f.crease([o(0, 0.66, -0.3), o(0, 0.62, 0.15), o(0, 0.42, 0.62)], 0.007, 0.006, 'head');
      const { a, m, c, e, wide } = jawLine(j, o);
      f.both(() => f.limb('jaw', 0.006, () => f.tube({ part: 'jaw', bones: ['LeftJaw'], k: 0.006, side: [1, 0, 0.2], keys: [{ p: a, r: [h * 0.18, h * 0.17] }, { p: m, r: [h * wide, h * 0.13] }, { p: c, r: [h * wide * 1.06, h * 0.1] }, { p: e, r: [h * 0.08, thick(k, h * 0.05)] }] })));
      legs(k, () => ({ ...LEGS.insect, r: 0.0172 * Math.sqrt(w), coxa: 1.25 }));
      return;
    }
    if (form === 'mantis') {
      const C = k.local('Body'), o = (x: number, y: number, z: number): V3 => H0(x, y + 0.02 / h, z + 0.55);
      f.tube({ part: 'chest', bones: ['Body'], k: 0.014, cap: 0.7, keys: [{ p: C(0, 0.008, 0.075), r: 0.044 * stout }, { p: C(0, 0.004, 0.0), r: [0.056 * stout, 0.058 * stout] }, { p: C(0, 0, -0.09), r: [0.05 * stout, 0.05 * stout] }] });
      f.tube({ part: 'chest', bones: ['Body', 'Chest', 'Chest', 'Chest'], k: 0.014, cap: 0.6, keys: [{ p: C(0, 0.012, 0.06), r: 0.038 * w }, { p: C(0, 0.09, 0.145), r: [0.034 * w, 0.03 * w] }, { p: C(0, 0.18, 0.225), r: [0.05 * w, 0.036 * w] }, { p: C(0, 0.248, 0.29), r: [0.034 * w, 0.028 * w] }] });
      f.tube({ part: 'chest', bones: ['Chest', 'Head'], k: 0.01, keys: [{ p: C(0, 0.24, 0.285), r: 0.022 }, { p: o(0, -0.12, -0.3), r: 0.024 }] });
      const prof = [0.044, 0.056, 0.068, 0.06, 0.026].map((q) => q * fat);
      f.tube({ part: 'gaster', bones: n, k: 0.016, cap: 0.7, keys: L.map((p, i) => ({ p, r: [prof[i] * 1.12, prof[i] * 0.86] as [number, number] })) });
      rings(prof, [0.5, 1, 1.5, 2, 2.5, 3, 3.5]);
      // a triangle standing on its point, an eye at each upper corner
      f.tube({ part: 'head', bones: ['Head'], k: 0.012, side: [0, 0, 1], cap: 0.7, keys: [{ p: o(0, 0.5, 0), r: [h * 0.34, h * 0.7] }, { p: o(0, 0.05, 0.06), r: [h * 0.4, h * 0.62] }, { p: o(0, -0.45, 0.16), r: [h * 0.32, h * 0.36] }, { p: o(0, -0.78, 0.24), r: [h * 0.2, h * 0.2] }].map((q) => q as { p: V3; r: [number, number] }) });
      f.both(() => f.ball({ part: 'head', bone: 'Head', at: o(0.66, 0.3, 0.0), r: h * 0.42, k: 0.014 }));
      f.both(() => f.limb('jaw', 0.005, () => f.tube({ part: 'jaw', bones: ['LeftJaw'], k: 0.005, keys: [{ p: o(0.17, -0.6, 0.28), r: h * 0.13 }, { p: o(0.02, -0.92, 0.42), r: thick(k, h * 0.07) }] })));
      // the arms: a long hip, a thigh with a groove in it, and a shin that shuts into the groove
      const J = crawlerOf(k.skel).joints.arms!.at.map(v3), P = (v: Vector3): V3 => [v.x, v.y, v.z], T = blade(k);
      f.both(() => {
        f.limb('arm', 0.012, () => { f.tube({ part: 'arm', bones: ['LeftArm', 'LeftForearm'], k: 0.008, keys: [{ p: P(J[0]), r: 0.024 * w }, { p: P(J[1]), r: 0.021 * w }, { p: P(J[2]), r: 0.0175 * w }] }); f.tube({ part: 'raptor', bones: ['LeftClaw'], k: 0.01, side: [1, 0, 0], keys: [{ p: P(J[2].clone().lerp(J[3], -0.04)), r: [0.018 * w, 0.02 * w] }, { p: P(J[2].clone().lerp(J[3], 0.3)), r: [0.026 * w, 0.037 * w] }, { p: P(J[2].clone().lerp(J[3], 0.66)), r: [0.021 * w, 0.028 * w] }, { p: P(J[2].clone().lerp(J[3], 1.02)), r: 0.0145 * w }] }); });
        f.limb('shin', 0.006, () => f.tube({ part: 'arm', bones: ['LeftFinger'], k: 0.006, keys: [{ p: P(J[3]), r: 0.0135 * w }, { p: P(J[3].clone().lerp(T.end, 0.55).addScaledVector(T.out, 0.008)), r: thick(k, 0.0115 * w) }, { p: P(T.end), r: thick(k, 0.0055) }] }));
      });
      legs(k, () => ({ ...LEGS.insect, r: 0.0145 * w, coxa: 1.5 }));
      if (k.opt('petals') === 'some') f.both(() => crawlerOf(k.skel).joints.legs.forEach((l, i) => { const a = v3(k.j('LeftFemur' + (i + 1))), c = v3(k.j('LeftTibia' + (i + 1))), m2 = a.clone().lerp(c, 0.62), q = (l.way * Math.PI) / 180; f.limb('leg' + (i + 1), 0.008, () => f.tube({ part: 'femur' + (i + 1), bones: ['LeftFemur' + (i + 1)], k: 0.008, side: [-Math.sin(q), 0, Math.cos(q)], keys: [{ p: P(m2.clone().lerp(a, 0.45)), r: 0.014 }, { p: P(m2.clone().add(new Vector3(0, -0.012, 0))), r: [0.013, 0.043] }, { p: P(m2.clone().lerp(c, 0.8)), r: 0.012 }] })); }));
      return;
    }
    const o = (x: number, y: number, z: number): V3 => H0(x, y, z + 0.5);
    f.tube({ part: 'chest', bones: ['Body'], k: 0.016, cap: 0.7, keys: [{ p: B(0, 0.004, 0.13), r: [0.056 * w, 0.074 * w] }, { p: B(0, -0.004, 0.03), r: [0.078 * w, 0.096 * w] }, { p: B(0, -0.002, -0.08), r: [0.074 * w, 0.088 * w] }, { p: B(0, 0, -0.13), r: [0.06 * w, 0.07 * w] }] });
    // the saddle over its shoulders, with a keel
    f.tube({ part: 'shield', bones: ['Body'], k: 0.004, cap: 0.4, e: 2.3, keys: [{ p: B(0, 0.032, 0.152), r: [0.068 * w, 0.062 * w] }, { p: B(0, 0.034, 0.05), r: [0.083 * w, 0.075 * w] }, { p: B(0, 0.042, -0.05), r: [0.088 * w, 0.072 * w] }, { p: B(0, 0.052, -0.14), r: [0.05 * w, 0.045 * w] }] });
    for (const z of [0.085, 0.035]) f.crease([[-0.086 * w, B(0, 0.02, 0)[1], z - 0.01], [-0.06 * w, B(0, 0.085, 0)[1], z - 0.004], [0, B(0, 0.11, 0)[1], z], [0.06 * w, B(0, 0.085, 0)[1], z - 0.004], [0.086 * w, B(0, 0.02, 0)[1], z - 0.01]], 0.007, 0.007, 'shield');
    f.crease([B(0, 0.105, 0.17), B(0, 0.115, 0.05), B(0, 0.12, -0.05), B(0, 0.1, -0.16)], 0.008, -0.007, 'shield');
    const prof = [0.066, 0.068, 0.062, 0.048, 0.022].map((q) => q * fat);
    f.tube({ part: 'gaster', bones: n, k: 0.016, cap: 0.7, keys: L.map((p, i) => ({ p, r: [prof[i] * 0.94, prof[i] * 1.06] as [number, number] })) });
    rings(prof, [0.45, 0.9, 1.35, 1.8, 2.25, 2.7, 3.15, 3.6]);
    // a long face, upright, like a horse's
    f.tube({ part: 'chest', bones: ['Body', 'Head'], k: 0.012, keys: [{ p: B(0, 0.03, 0.12), r: h * 0.6 }, { p: o(0, 0.08, -0.2), r: h * 0.56 }] });
    f.ball({ part: 'head', bone: 'Head', at: o(0, 0.3, 0), r: [h * 0.74, h * 0.76, h * 0.68], k: 0.014 });
    f.tube({ part: 'head', bones: ['Head'], k: 0.02, side: [0, 0, 1], cap: 0.7, keys: [{ p: o(0, 0.42, 0.16), r: [h * 0.5, h * 0.5] }, { p: o(0, -0.2, 0.2), r: [h * 0.5, h * 0.52] }, { p: o(0, -0.72, 0.16), r: [h * 0.38, h * 0.42] }] });
    f.crease([o(-0.44, -0.36, 0.52), o(0, -0.42, 0.78), o(0.44, -0.36, 0.52)], 0.006, 0.006, 'head');
    f.both(() => f.crease([o(0.2, 0.62, 0.66), o(0.2, 0.1, 0.76), o(0.24, -0.36, 0.7)], 0.006, 0.005, 'head'));
    f.both(() => f.limb('jaw', 0.005, () => f.tube({ part: 'jaw', bones: ['LeftJaw'], k: 0.005, keys: [{ p: o(0.27, -0.66, 0.26), r: h * 0.17 }, { p: o(0.04, -1.0, 0.36), r: thick(k, h * 0.09) }] })));
    const hr = 0.043 * Math.sqrt(k.b('hind'));
    legs(k, (i) => (i < 2 ? { ...LEGS.insect, r: 0.0165 * w, coxa: 1.35 } : { r: hr, femur: [[-0.06, 0.6], [0.14, 1.08], [0.32, 1.02], [0.6, 0.6], [0.86, 0.36], [0.97, 0.44], [1.03, 0.36]], tibia: [[0, 0.36], [0.1, 0.32], [0.6, 0.29], [0.95, 0.35], [1.03, 0.25]], foot: [[0, 0.27], [0.5, 0.25], [1, 0.22]], flat: 0.8, bow: 0.01, coxa: 0.8 }));
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] && y > 0.12 ? 1.5 : 1),
  fur: null,
  paint,
  channels: { feeler: { kind: 'plastic', color: 'feeler' }, glass: { kind: 'glass', color: 'wing', opacity: 0.4 }, fan: { kind: 'glass', color: 'fan', opacity: 0.55 }, vein: { kind: 'leather', color: 'vein', ink: false }, thorn: { kind: 'plastic', color: 'legs' }, spine: { kind: 'plastic', color: 'dark' }, bristle: { kind: 'hair', color: 'bristle', ink: false }, leaf: { kind: 'leather', color: 'leaf' }, rib: { kind: 'leather', color: 'rib' }, nut: { kind: 'leather', color: '#a8622e' }, husk: { kind: 'felt', color: '#d9b070' }, twig: { kind: 'straw', color: '#8a6236' } },
  parts(k) {
    const t = k.traits, { form, h, eyeR, b, stout, hy, hz, j, line } = plan(t), J = crawlerOf(k.skel).joints, up = k.j('Body')[1] - plan(t).y, w = Math.sqrt(stout), dir: V3 = form === 'mantis' ? [0.66, 0.06, 0.8] : form === 'hopper' ? [0.86, 0.12, 0.56] : [0.72, 0.16, 0.76];
    k.eye({ at: J.eye, r: eyeR / (1 + 0.1 * t.toon), dir, iris: form === 'mantis' ? 0.86 : 0.78, pupil: form === 'mantis' ? 0.3 : 0.6, lid: form === 'mantis' ? 2 : 10, rim: 0.13, glint: 0.3 });
    k.anchor('eye', { bone: 'Head', at: J.eye, ahead: dir, r: eyeR });
    if (form === 'ant') feelers(k, 'feeler', k.opt('feelers') === 'beads' ? [0.0115, 0.0085] : [0.0088, 0.0105], { pieces: k.opt('feelers') === 'beads' ? 11 : 9, knob: k.opt('feelers') === 'beads' ? 0.6 : 0.16 });
    else feelers(k, 'feeler', form === 'mantis' ? [0.0055, 0.0028] : k.opt('feelers') === 'long' ? [0.0062, 0.0028] : [0.0085, 0.0072], { pieces: form === 'mantis' ? 14 : k.opt('feelers') === 'long' ? 16 : 11, knob: form === 'hopper' && k.opt('feelers') !== 'long' ? 0.12 : 0.3 });
    // the wings
    if (form !== 'ant' || k.opt('wings') === 'four') wingPlans(t).forEach((q, i) => {
      const f = new WingForm({ ...q, root: [q.root[0], q.root[1] + up, q.root[2]] }), z = b('wings'), leather = form !== 'ant' && !i;
      const V = form === 'ant' ? (i ? venation([0.3, 0.68], { lo: 0.35, hi: 0.7, to: 0.55 }) : venation([0.16, 0.36, 0.56, 0.78], { lo: 0.32, hi: 0.72, to: 0.56 })) : i ? venation([0.08, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.9], { lo: 0.3, hi: 0.6, to: 0.25 }) : venation([0.18, 0.4, 0.62, 0.84], { lo: 0.34, hi: 0.66, to: 0.6 });
      const petal = t.pattern === 'petal', layers: WingLayer[] = leather ? [{ on: 'edge', f: (s) => s.fore - 0.012 }, ...(form === 'hopper' ? [0.3, 0.48, 0.64, 0.8].map((v, n): WingLayer => ({ on: 'vein', tone: 0.9, f: (s) => Math.hypot((s.v - v) * 0.5, (s.s - 0.5 - 0.13 * Math.sin(n * 2.6)) * 0.09) - 0.0125 })) : petal ? [{ on: 'blush', tone: 1.05, f: (s) => (0.62 - s.v) * 0.5 } as WingLayer] : [{ on: 'edge', tone: 0.8, f: (s) => Math.hypot((s.v - 0.42) * 0.5, (s.s - 0.62) * 0.09) - 0.011 } as WingLayer])] : form === 'ant' && !i ? [{ on: 'edge', f: (s) => Math.max(s.fore - 0.01 * z, Math.abs(s.v - 0.68) * 0.6 * z - 0.035 * z) }] : [];
      f.draw(k, { bone: i ? 'Hind' : 'Wing', tip: i ? 'HindTip' : 'WingTip', fold: 0.55, ground: 'wing', glass: leather ? undefined : form === 'ant' ? 'glass' : 'fan', size: leather ? 0.017 : 0.024, layers, veins: V.lines, vein: 'vein', r: leather ? [0.0016, 0.0019] : i && form !== 'ant' ? [0.0011, 0.0013] : [0.0022, 0.0025], edge: leather ? 0.0036 : form === 'ant' ? 0.0045 : 0.002 });
    });
    // teeth on the jaws, thorns, spines
    if (form === 'ant') {
      const s2 = Math.sqrt(j), q0 = jawLine(j, (x, y, z): V3 => [x * h, hy + up + y * h, hz + z * h]), inn = (p: V3, w: number) => v3(p).add(new Vector3(-0.92, 0, -0.38).multiplyScalar(h * w)), e = inn(q0.e, 0.02), c = inn(q0.c, q0.wide * 0.86), m = inn(q0.m, q0.wide * 0.86);
      k.sides((s, side) => [0.14, 0.36, 0.58, 0.8].forEach((v, i) => { const q = v < 0.5 ? e.clone().lerp(c, v * 2) : c.clone().lerp(m, v * 2 - 1), d = new Vector3(-0.8, 0, -0.35).normalize(), g = (p: Vector3) => new Vector3(p.x * s, p.y, p.z), len = h * (i ? 0.17 : 0.2) * s2; k.spike('spine', [g(q), g(q.clone().addScaledVector(d, len * 0.6)), g(q.clone().addScaledVector(d, len))], len * 0.36, k.on(side + 'Jaw'), { cols: 5, steps: 3, tip: 0.1 }); }));
      if (k.opt('thorns') === 'some') { const y = k.j('Body')[1]; spines(k, 'thorn', [{ from: [0.012, y + 0.01, 0.075], way: [0.45, 1, 0.15], len: 0.05, r: 0.0095 }, { from: [0.012, y + 0.01, 0.01], way: [0.5, 1, -0.2], len: 0.045, r: 0.009 }, { from: [0.012, y + 0.01, -0.07], way: [0.4, 0.8, -0.6], len: 0.055, r: 0.0095 }], { bone: 'Body' }); spines(k, 'thorn', [{ from: [h * 0.3, hy + up + h * 0.1, hz - h * 0.3], way: [0.5, 0.75, -0.65], len: h * 0.5, r: h * 0.1 }], { bone: 'Head' }); }
      const M = crawlerOf(k.skel).mouth, c0 = v3(M), S = (p: Vector3) => p.sub(c0).multiplyScalar(1 / BIG).add(c0), at = (x: number, y: number, z: number) => S(new Vector3(M[0] + x, M[1] + y, M[2] + z));
      cut(k, [at(0, -0.01, 0.0), at(0, 0.14, 0.03), at(0.0, 0.31, -0.08), at(0, 0.42, -0.26)], 0.135 / BIG, 0.0055 / BIG, new Vector3(1, 0, 0), k.on('Leaf'));
      // two hazelnuts on a twig, and a straw that leads away
      const q = k.on('Weight');
      k.cord('twig', [at(-0.25, 0, 0.055), at(-0.08, 0.006, 0.05), at(0.09, -0.004, 0.05), at(0.25, 0, 0.055)], 0.0105 / BIG, q, { cols: 6 });
      for (const g of [1, -1]) { k.bead('nut', at(0.255 * g, 0, 0.055), [0.05 / BIG, 0.058 / BIG, 0.054 / BIG], q, { rows: 9, cols: 14 }); k.bead('husk', at(0.255 * g, 0.036, 0.055), [0.04 / BIG, 0.026 / BIG, 0.043 / BIG], q, { rows: 6, cols: 12 }); k.spike('husk', [at(0.255 * g, 0.05, 0.055), at(0.258 * g, 0.066, 0.055), at(0.262 * g, 0.078, 0.05)], 0.008 / BIG, q, { cols: 5, steps: 3 }); }
      k.cord('husk', [at(0.0, -0.004, -0.01), at(0.01, -0.02, 0.18), at(-0.02, -0.075, 0.4), at(0.03, -0.14, 0.7), at(0.02, -0.17, 0.95)], 0.0085 / BIG, k.on('Straw'), { cols: 5 });
      if (k.opt('waist') === 'node') { const y = k.j('Abdomen4')[1]; k.sides((s) => k.cord('bristle', [[0.004 * s, y, line[4][1] + 0.01], [0.02 * s, y + 0.01, line[4][1] - 0.03], [0.034 * s, y + 0.02, line[4][1] - 0.05]], 0.0022, k.on('Abdomen4'), { cols: 4 })); }
    }
    if (form === 'mantis') {
      const A = J.arms!.at.map(v3), T = blade(k), way = A[3].clone().sub(A[2]).normalize();
      k.sides((s, side) => {
        const g = (p: Vector3) => new Vector3(p.x * s, p.y, p.z), th = k.on(side + 'Claw'), sh = k.on(side + 'Finger');
        for (let i = 0; i < 8; i++) for (const e of [1, -1]) { const v = 0.24 + i * 0.09, q = A[2].clone().lerp(A[3], v).addScaledVector(T.under, 0.027 * w * (1.12 - 0.5 * v)).add(new Vector3(0.011 * e * w, 0, 0)), l = i % 2 ? 0.019 : 0.031; k.spike('spine', [g(q), g(q.clone().addScaledVector(T.under, l * 0.6).addScaledVector(way, l * 0.18)), g(q.clone().addScaledVector(T.under, l).addScaledVector(way, l * 0.42))], 0.0036, th, { cols: 5, steps: 3, tip: 0.05 }); }
        for (let i = 0; i < 6; i++) { const q = A[3].clone().lerp(T.end, 0.22 + i * 0.12).addScaledVector(T.out, -0.006), d = T.out.clone().negate(); k.spike('spine', [g(q), g(q.clone().addScaledVector(d, 0.012)), g(q.clone().addScaledVector(d, 0.02))], 0.003, sh, { cols: 4, steps: 2, tip: 0.05 }); }
        // the hook at its end, and the foot it walks on now and then
        const e = T.end, d = e.clone().sub(A[3]).normalize(); k.spike('spine', [g(e.clone().addScaledVector(d, -0.008)), g(e.clone().addScaledVector(d, 0.016)), g(e.clone().addScaledVector(d, 0.03).addScaledVector(T.out, -0.014))], 0.0056, sh, { cols: 6, steps: 5, tip: 0.05 });
        k.cord('feeler', [g(e.clone().addScaledVector(d, -0.018).addScaledVector(T.out, 0.004)), g(e.clone().addScaledVector(d, 0.02).addScaledVector(T.out, 0.022)), g(e.clone().addScaledVector(d, 0.055).addScaledVector(T.out, 0.024))], 0.0038, sh, { cols: 5 });
      });
    }
    if (form === 'hopper') { const a = v3(k.j('LeftTibia3')), c = v3(k.j('LeftFoot3')), l = J.legs[2], q = (l.way * Math.PI) / 180, back = new Vector3(Math.cos(q), 0.25, Math.sin(q)).normalize(), sd = new Vector3(-Math.sin(q), 0, Math.cos(q)); k.sides((s, side) => { for (let i = 0; i < 7; i++) for (const e of [1, -1]) { const p = a.clone().lerp(c, 0.26 + i * 0.1).addScaledVector(back, 0.007).addScaledVector(sd, 0.007 * e), g = (v: Vector3) => new Vector3(v.x * s, v.y, v.z), dn = c.clone().sub(a).normalize(); k.spike('spine', [g(p), g(p.clone().addScaledVector(back, 0.012).addScaledVector(dn, 0.004)), g(p.clone().addScaledVector(back, 0.021).addScaledVector(sd, 0.005 * e).addScaledVector(dn, 0.012))], 0.0034, k.on(side + 'Tibia3'), { cols: 5, steps: 3, tip: 0.05 }); } }); }
    if (b('fur') > 0.05 && form === 'ant') bristles(k, (p) => (/^(gaster|chest|head|node)/.test(p.part) ? 0.85 * Math.min(1, b('fur')) : /femur|tibia/.test(p.part) ? 0.5 * Math.min(1, b('fur')) : 0), { len: 0.026 * Math.sqrt(b('fur')), wide: 0.003, gap: 0.027, rise: 0.7, sink: 'bristle' });
    tips(k, 0.014 * w, 0.0036 * w, 'thorn');
    // where things are worn
    const y = k.j('Body')[1];
    if (form === 'mantis') {
      const m: V3 = [0, y + 0.125, 0.175], d: V3 = [0, 0.74, 0.67], top = k.flesh.hit(m, [0, 0.67, -0.74], 1, true)!, r = k.ring(m, d, 12).reduce((a, q) => a + q.p.distanceTo(v3(m)), 0) / 12;
      k.anchor('girth', { bone: 'Chest', at: m, up: [0, 0.67, -0.74], ahead: d, r });
      k.anchor('saddle', { bone: 'Chest', at: top, up: [0, 0.82, -0.57], r: r * 1.25 });
      k.anchor('belt', { bone: 'Body', at: [0, y, 0.045], ahead: [0, 0, 1], r: 0.055 * stout });
      k.anchor('neck', { bone: 'Chest', at: [0, y + 0.236, 0.28], up: [0, 0.6, -0.8], ahead: [0, 0.8, 0.6], r: 0.036 * w });
    } else {
      const m: V3 = [0, y + 0.006, form === 'ant' ? 0.05 : 0.09], top = k.flesh.hit(m, [0, 1, 0], 1, true)!, side = k.flesh.hit(m, [1, 0, 0], 1, true)!, belt: V3 = form === 'ant' ? [0, lerp(line[1][0], line[2][0], 0.6) + up, lerp(line[1][1], line[2][1], 0.8)] : [0, line[1][0] + up, line[1][1]], r = k.ring(belt, [0, 0, 1], 12).reduce((a, q) => a + q.p.distanceTo(v3(belt)), 0) / 12;
      if (form === 'ant') { const q: V3 = [0, y + 0.008, 0.099 * (0.7 + 0.3 * stout)], g = k.ring(q, [0, 0, 1], 14); k.anchor('neck', { bone: 'Body', at: q, up: [0, 1, 0], ahead: [0, 0, 1], r: g.reduce((a, e) => a + e.p.distanceTo(v3(q)), 0) / 14 }); }
      k.anchor('girth', { bone: 'Body', at: m, r: side.x });
      k.anchor('saddle', { bone: 'Body', at: top, up: [0, 1, 0.04], r: side.x });
      k.anchor('belt', { bone: form === 'ant' ? 'Abdomen2' : 'Abdomen', at: belt, ahead: [0, 0, 1], r });
      if (form === 'hopper') { const q: V3 = [0, y + 0.02, 0.135], g = k.ring(q, [0, 0.1, 1], 14); k.anchor('neck', { bone: 'Body', at: q, up: [0, 1, -0.1], ahead: [0, 0.1, 1], r: g.reduce((a, e) => a + e.p.distanceTo(v3(q)), 0) / 14 }); }
    }
    places(k, {});
  },
  gaits: crawl(6),
  clips: { ...NO_WINGS, ...alive(CLIPS) },
  wear: WEAR,
});
function mantisGaits() { const beats = { L1: 0, R2: 0.06, R1: 0.5, L2: 0.56 }; return crawl(6, { walk: { time: 3.4, stride: 1.2, down: 0.62, beats, lift: 0.3, bob: { much: 0.03, times: 2, at: 0.25 }, roll: 3 }, run: { time: 2.0, stride: 1.8, down: 0.54, beats, lift: 0.4 }, stalk: { time: 7, stride: 0.8, down: 0.8, beats, lift: 0.32, roll: 3.4 } }); }
/** The shin of a mantis' arm as it is modelled: where it ends, the way it faces out of the arm, and the way the thigh's groove looks. */
function blade(k: Kit): { end: Vector3; out: Vector3; under: Vector3 } {
  const a = crawlerOf(k.skel).joints.arms!.at.map(v3), way = a[3].clone().sub(a[2]), long = way.length(), over = new Vector3(0, 0.6, -0.8);
  way.normalize();
  over.addScaledVector(way, -over.dot(way)).normalize();
  // (opened that far from lying back along the thigh)
  const q = (34 * Math.PI) / 180, d = way.clone().multiplyScalar(-Math.cos(q)).addScaledVector(over, -Math.sin(q));
  return { end: a[3].clone().addScaledVector(d, long * 0.86), out: way.clone().multiplyScalar(Math.sin(q)).addScaledVector(over, -Math.cos(q)), under: over.clone().negate() };
}
