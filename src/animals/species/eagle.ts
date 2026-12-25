import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { addGrid, sweep } from '../../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { ball, lathe } from '../../core/prims';
import { Barb, barb, beakTo, bird, birdOf, BirdJoints, BirdWays, BIRD_CHANNELS, claws, cloth, dangle, feather, headAt, hem, legs, neckTo, places, plumage, press, scales, shapedBird, tailFan, trunk, tufts, wing } from '../birds';
import { alive, beat, BIRD, carried, dangling, darts, fan, flight, over as weight, reach, toes, Wings, wings } from '../clips/bird';
import { curve, Kit, v3 } from '../kit';
import { edge, noise, RGB, Spot, strokes } from '../paint';
import { APose, blinks, hold, keys, ramp, ring, waterline, wave } from '../pose';
import type { V3 } from '../skel';
import { AnimalClip, ClipContext, ClipKind, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

// ---- the four builds -------------------------------------------------------------------------------------------------------------------------------
interface Build {
  joints: BirdJoints;
  ways: BirdWays;
}
const BUILDS: Record<string, Build> = {
  // heavy in the breast, upright, no neck to speak of
  eagle: {
    joints: {
      body: [0.51, -0.02], hips: [0.42, -0.12], chest: [0.6, 0.07], neck: [[0.705, 0.115], [0.76, 0.135]], head: [0.81, 0.15], jaw: [0.805, 0.2], beak: [0.752, 0.352], eye: [0.0525, 0.852, 0.222],
      tail: [[0.37, -0.2], [0.1, -0.39]],
      leg: { x: 0.092, foot: 0.106, hip: [0.39, -0.03], knee: [0.3, 0.06], hock: [0.15, -0.025], ball: [0.029, 0.025] },
      toes: { In: [0.105, -32], Mid: [0.135, 2], Out: [0.112, 38], Back: [0.085, 178] },
      wing: { x: [0.1, 0.156, 0.144, 0.13], shoulder: [0.66, 0.095], elbow: [0.45, -0.1], wrist: [0.61, 0.125], tip: [0.415, -0.01], lie: [-50, -47, -47, -50, -52] },
    },
    ways: { bob: 0, waddle: 2.4, legs: 'behind', neck: 0.35, beat: { rate: 2.2, up: 56, down: 40, fold: 0.62 }, open: { arm: -20, fore: 24, hand: -4, quills: [-98, -94, -78, -32, 12] }, fan: 30 },
  },
  // a bullet: broad shoulders, a small round head, all of it running out to a point behind
  falcon: {
    joints: {
      body: [0.57, -0.02], hips: [0.46, -0.105], chest: [0.68, 0.055], neck: [[0.785, 0.085], [0.83, 0.1]], head: [0.87, 0.11], jaw: [0.867, 0.158], beak: [0.822, 0.272], eye: [0.052, 0.908, 0.182],
      tail: [[0.4, -0.17], [0.1, -0.32]],
      leg: { x: 0.088, foot: 0.092, hip: [0.42, -0.03], knee: [0.32, 0.05], hock: [0.165, -0.02], ball: [0.024, 0.02] },
      toes: { In: [0.105, -30], Mid: [0.145, 2], Out: [0.115, 34], Back: [0.08, 178] },
      wing: { x: [0.105, 0.152, 0.15, 0.1], shoulder: [0.745, 0.08], elbow: [0.53, -0.09], wrist: [0.7, 0.105], tip: [0.48, -0.03], lie: [-42, -38, -35, -36, -37] },
    },
    ways: { bob: 0, waddle: 1.8, legs: 'behind', neck: 0.25, beat: { rate: 4, up: 50, down: 40, fold: 0.6 }, open: { arm: -12, fore: 34, hand: -40, quills: [-98, -95, -88, -72, -52] }, fan: 14 },
  },
  // a hunch, a long bare neck in an S, and a big head hung out of it
  vulture: {
    joints: {
      body: [0.56, -0.03], hips: [0.5, -0.14], chest: [0.625, 0.08], neck: [[0.7, 0.14], [0.735, 0.205], [0.795, 0.245], [0.86, 0.255]], head: [0.91, 0.265], jaw: [0.902, 0.325], beak: [0.832, 0.52], eye: [0.045, 0.944, 0.352],
      tail: [[0.44, -0.24], [0.2, -0.4]],
      leg: { x: 0.1, foot: 0.11, hip: [0.46, -0.03], knee: [0.36, 0.07], hock: [0.19, -0.03], ball: [0.028, 0.025] },
      toes: { In: [0.11, -32], Mid: [0.15, 2], Out: [0.115, 36], Back: [0.06, 176] },
      wing: { x: [0.105, 0.165, 0.168, 0.14], shoulder: [0.7, 0.085], elbow: [0.5, -0.13], wrist: [0.63, 0.13], tip: [0.45, -0.02], lie: [-54, -50, -49, -51, -52] },
    },
    ways: { bob: 0.25, waddle: 3, legs: 'behind', neck: 0.2, beat: { rate: 1.9, up: 52, down: 42, fold: 0.6 }, open: { arm: -16, fore: 20, hand: 0, quills: [-97, -94, -82, -34, 14] }, fan: 32 },
  },
  // an eagle on a crane's legs
  runner: {
    joints: {
      body: [0.74, -0.03], hips: [0.69, -0.14], chest: [0.79, 0.085], neck: [[0.875, 0.135], [0.94, 0.16], [1.0, 0.165]], head: [1.05, 0.17], jaw: [1.046, 0.215], beak: [0.99, 0.345], eye: [0.046, 1.086, 0.235],
      tail: [[0.68, -0.24], [0.57, -0.42], [0.42, -0.62]],
      leg: { x: 0.078, foot: 0.085, hip: [0.65, -0.03], knee: [0.56, 0.055], hock: [0.31, -0.025], ball: [0.024, 0.02] },
      toes: { In: [0.07, -32], Mid: [0.095, 2], Out: [0.075, 36], Back: [0.045, 176] },
      wing: { x: [0.095, 0.145, 0.146, 0.13], shoulder: [0.84, 0.095], elbow: [0.695, -0.12], wrist: [0.79, 0.13], tip: [0.68, -0.03], lie: [-60, -56, -54, -53, -50] },
    },
    ways: { bob: 0.7, waddle: 0.6, legs: 'behind', neck: 0.7, beat: { rate: 2.4, up: 54, down: 40, fold: 0.62 }, open: { arm: -18, fore: 26, hand: -8, quills: [-97, -93, -80, -46, -8] }, fan: 18 },
  },
};
const headOf = (t: Traits): number => t.body.head * (1 + 0.16 * t.toon);
const jointsOf = (t: Traits): BirdJoints => {
  const b = t.body, q = BUILDS[t.options.build].joints, l = b.beak;
  // (the beak grows from its corners)
  return shapedBird({ ...q, beak: [lerp(q.jaw[0], q.beak[0], l), lerp(q.jaw[1], q.beak[1], l)] }, { legs: b.legs, neck: b.neck, tail: b.tail, wing: b.wings, head: headOf(t), wide: 0.5 + 0.5 * b.bulk, stance: b.stance, toes: b.talons });
};
const FACE = new WeakMap<Traits, BirdJoints>();
const faceOf = (t: Traits): BirdJoints => { let j = FACE.get(t); if (!j) FACE.set(t, (j = jointsOf(t))); return j; };

// ---- the beak --------------------------------------------------------------------------------------------------------------------------------------
export interface HookOptions {
  /** The middle of the line between its corners, on the middle line. */
  at: V3;
  len: number;
  /** Half its width at the root, how high it is there over the line of the lips, how deep the lower one is. */
  wide: number;
  high: number;
  low: number;
  /** How far its point comes down under that line, in its own lengths (0.45), and how much its back is arched (1). */
  hook?: number;
  arch?: number;
  /** How much of it the waxy skin at its root takes (0.3; 0 for none), the horn's tip from where on (0.66). */
  cere?: number;
  tip?: number;
  /** How far the corner of the mouth runs back under the eye. */
  gape?: number;
}
/** A beak that tears: high and narrow, its back in one bow down to a point that hangs over the lower one. Channels: `cere`, `beak`, `beakTip`, `mouth`, `nostril`. */
export function hooked(k: Kit, o: HookOptions): void {
  const { at: [, y0, z0], len, wide } = o, hook = (o.hook ?? 0.45) * len, arch = o.arch ?? 1, cere = o.cere ?? 0.3, tip = o.tip ?? 0.66, H = k.on('Head'), J = k.on('Jaw'), cols = 12;
  const bez = (a: number, b: number, c: number, d: number, t: number) => { const s = 1 - t; return a * s * s * s + 3 * b * s * s * t + 3 * c * s * t * t + d * t * t * t; };
  // its back and its cutting edge, side by side from the root to the point
  const top = (t: number): [number, number] => [z0 + bez(-0.12 * len, 0.5 * len, 1.08 * len, 0.93 * len, t), y0 + bez(o.high, o.high * (1 + 0.28 * arch), o.high * 0.62 * arch, -hook, t)];
  const low = (t: number): [number, number] => [z0 + bez(-0.12 * len, 0.28 * len, 0.74 * len, 0.9 * len, t), y0 + bez(0, -0.02 * len, 0.03 * len, -hook, t) - 0.045 * len * Math.sin(Math.PI * clamp((t - 0.25) / 0.45, 0, 1))];
  const W = (t: number) => wide * Math.pow(Math.max(0, 1 - Math.pow(t, 1.7)), 0.8) + 0.0012;
  const shell = (channel: string, a: number, b: number, n: number, fat = 0) => {
    const P = new Float32Array((n + 1) * (cols + 1) * 3), N = new Float32Array(P.length);
    for (let i = 0; i <= n; i++) {
      const t = lerp(a, b, i / n), [tz, ty] = top(t), [lz, ly] = low(t), w = W(t) * (1 + fat), end = fat && i === n ? 0.985 : 1;
      for (let j = 0; j <= cols; j++) {
        const q = (j / cols) * Math.PI, c = Math.cos(q), s = Math.sin(q), v = Math.pow(s, 0.85), m = (i * (cols + 1) + j) * 3;
        P.set([Math.sign(c) * Math.pow(Math.abs(c), 0.72) * w * end, lerp(ly, ty, v) + fat * 0.02 * s, lerp(lz, tz, v)], m);
        N.set([c, 0.8 * s, 0.35 * s + 0.05], m);
      }
    }
    addGrid(k.sink(channel), n + 1, cols + 1, P, () => H, { hint: N });
  };
  if (cere > 0) shell('cere', 0, cere, 6, 0.05);
  shell('beak', Math.max(0, cere - 0.04), tip, 9);
  shell('beakTip', tip, 1, 9);
  // the lower one, a trough with a blunt end
  const L = len * 0.76, half = (channel: string, a: number, b: number, n: number, fat = 0) => {
    const P = new Float32Array((n + 1) * (cols + 1) * 3), N = new Float32Array(P.length);
    for (let i = 0; i <= n; i++) {
      const t = lerp(a, b, i / n), e = Math.pow(Math.max(0, 1 - Math.pow(t, 3.4)), 0.55), z = z0 + lerp(-0.12 * len, L, t), y = y0 - 0.012 * len * Math.sin(Math.PI * t);
      for (let j = 0; j <= cols; j++) { const q = (j / cols) * Math.PI, c = Math.cos(q), s = Math.sin(q), m = (i * (cols + 1) + j) * 3; P.set([Math.sign(c) * Math.pow(Math.abs(c), 0.75) * wide * 0.86 * lerp(1, 0.62, t) * e * (1 + fat) + 0.0004 * c, y - Math.pow(s, 1.1) * (o.low * lerp(1, 0.6, t) * e * (1 + fat) + 0.0004), z], m); N.set([c, -s, 0.1], m); }
    }
    addGrid(k.sink(channel), n + 1, cols + 1, P, () => J, { hint: N });
  };
  if (cere > 0) half('cere', 0, cere * 0.9, 4, 0.05);
  half('beak', Math.max(0, cere * 0.9 - 0.05), 1, 9);
  // what is seen when it opens
  for (const [s, skin] of [[1, H], [-1, J]] as const) {
    const n = 10, P = new Float32Array((n + 1) * 5 * 3), N = new Float32Array(P.length);
    for (let i = 0; i <= n; i++) for (let j = 0; j < 5; j++) {
      const t = i / n, u = j / 2 - 1, m = (i * 5 + j) * 3;
      if (s > 0) { const [z, y] = low(t * 0.93), w = W(t * 0.93) * 0.93; P.set([u * w, y + (1 - u * u) * o.high * 0.24 * (1 - t) + 0.001, z], m); }
      else { const e = Math.pow(Math.max(0, 1 - Math.pow(t, 3.4)), 0.55); P.set([u * wide * 0.8 * lerp(1, 0.62, t) * e, y0 - 0.012 * len * Math.sin(Math.PI * t) - (1 - u * u) * o.low * 0.4 * e - 0.001, z0 + lerp(-0.12 * len, L * 0.98, t)], m); }
      N.set([0, -s, 0], m);
    }
    addGrid(k.sink('mouth'), n + 1, 5, P, () => skin, { hint: N });
  }
  k.cord('tongue', [[0, y0 - o.low * 0.32, z0], [0, y0 - o.low * 0.18, z0 + len * 0.3], [0, y0 - o.low * 0.14, z0 + len * 0.58]], [o.low * 0.16, wide * 0.36], J);
  // the nostril, a slit in the cere; and the lips, that run back under the eye and make it look the way it does
  const [nz, ny] = top(Math.max(0.16, cere * 0.62)), [mz, my] = low(Math.max(0.16, cere * 0.62));
  k.sides((s) => k.bead('nostril', [s * W(0.2) * 0.86, lerp(my, ny, 0.56), lerp(mz, nz, 0.56) + len * 0.02], [wide * 0.12, o.high * 0.1, len * 0.05], H, { rows: 5, cols: 7, turn: [-38, 0, 0] }));
  const g = o.gape ?? 0;
  if (g > 0) k.sides((s) => {
    const q = (f: number, dy: number, out: number): Vector3 => { const p = k.flesh.onto([s * lerp(wide * 1.02, wide * 1.5, f), y0 + dy, z0 - 0.1 * len - g * f]); return p.p.addScaledVector(p.n, out); };
    k.cord('cere', [new Vector3(s * wide * 0.96, y0 + 0.003, z0 + len * 0.16), q(0.05, 0.0025, 0.0015), q(0.5, 0.0, 0.0012), q(1, -0.007, -0.001)], [o.low * 0.2, o.low * 0.2], H, { cols: 6 });
    k.cord('cere', [new Vector3(s * wide * 0.9, y0 - 0.004, z0 + len * 0.16), q(0.05, -0.0035, 0.0012), q(0.5, -0.0055, 0.0004), q(0.9, -0.0105, -0.0015)], [o.low * 0.18, o.low * 0.18], J, { cols: 6 });
  });
}

// ---- its own ways ----------------------------------------------------------------------------------------------------------------------------------
export const clip = (label: string, kind: ClipKind, length: number, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** One of the plan's clips with something more over it. */
export const upon = (name: string, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ ...BIRD[name], ...more, fn: (p, t, u, a) => { BIRD[name].fn(p, t, u, a); fn(p, t, u, a); } });
export const level = (a: ClipContext) => a.manner.head ?? 0;
/** A bald one, that hisses where the others scream; and the one that walks. */
const bald = (a: ClipContext) => a.options.build === 'vulture', walker = (a: ClipContext) => a.options.build === 'runner';
/** The row of small feathers under the wing made longer (straight after `wing()`): what is seen of a wing from below is then the lining, and not the colour of its upper side. */
export function underwing(k: Kit, longer = 1.65): void {
  const s = k.sink('coat'), P = (i: number) => new Vector3(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]);
  let all: { i: number; v: number }[] = [];
  const done = () => {
    if (!all.length) return;
    const mid = (v: number) => { const q = all.filter((e) => e.v === v); return q.reduce((m, e) => m.add(P(e.i)), new Vector3()).multiplyScalar(1 / q.length); }, root = mid(0), d = mid(Math.max(...all.map((e) => e.v))).sub(root), len = d.length();
    // (and a little further off, or it comes through the quills over it where the fan is open)
    for (const e of all) { s.pos[e.i * 3] += d.x * e.v * (longer - 1) - Math.sign(root.x) * len * 0.14 * e.v; s.pos[e.i * 3 + 1] += d.y * e.v * (longer - 1); s.pos[e.i * 3 + 2] += d.z * e.v * (longer - 1); }
    all = [];
  };
  let was = -1;
  for (const t of k.tags) if (t.sink === 'coat' && t.on.startsWith('~under~')) { const v = +t.on.split('~')[3]; if (v < was) done(); was = v; all.push({ i: t.from, v }); }
  done();
}
/** What stands on its head raised, degrees. */
const bristle = (p: APose, k: number): void => void p.turn('Crest', 34 * k);
/** The legs in the air: drawn up along the belly, the feet under the tail, whichever way the body points (`up`). */
export const TUCK: [number, number, number, number] = [62, -60, -88, -78];
export const tuckLegs = (p: APose, k: number, up = 0): void => { dangling(p, '*', k, TUCK.map((v) => v + up) as typeof TUCK, -2); toes(p, { grip: 26 * k, shut: 0.5 * k }); };
/** In the air as it glides, tipped `up`: the wings are said apart. */
export function airborne(p: APose, a: ClipContext, up: number, o: { bank?: number; fan?: number; legs?: number; look?: number; left?: number } = {}): void {
  carried(p, a);
  flight(p, a, 1, { up, bank: o.bank, fan: o.fan });
  tuckLegs(p, o.legs ?? 1, up);
  const n = birdOf(p.skel).ways.neck;
  reach(p, a, lerp(56, 16, n) + up * 0.9, lerp(0.56, 0.92, n), 1, { up: o.look ?? up * 0.8, left: o.left ?? 0, tilt: -(o.bank ?? 0) * 0.8 });
}
/** Hanging from its own wings, a weight in its feet. */
const LOADED: [number, number, number, number] = [34, -30, 2, 64];
/** Wings shut for the dive: a drop, its wrists for shoulders. */
const DROP: Wings = { spread: 0.26, raise: 17, sweep: -5, fold: 0.7, bend: 0 };
export const between = (x: Wings, y: Wings, k: number): Wings => Object.fromEntries((['spread', 'raise', 'sweep', 'fold', 'bend', 'pitch'] as const).map((n) => [n, lerp(x[n] ?? 0, y[n] ?? 0, k)]));
export const OPEN: Wings = { spread: 1, raise: 94, bend: 6, pitch: 3 };

/** A scream: four notes, each with the head a little further back, and the last one long. */
function scream(p: APose, t: number, a: ClipContext): void {
  const note = (b: number, l: number) => hold(t, b - 0.07, b, b + l, b + l + 0.1), n = note(0.42, 0.07) + note(0.7, 0.07) + note(0.96, 0.08), long = note(1.3, 0.62), k = hold(t, 0.08, 0.42, 1.95, 2.4), all = n + long, back = keys(t, [[0.2, 0], [0.5, 0.35], [1.0, 0.6], [1.45, 1], [1.95, 0.9], [2.45, 0]]);
  p.up += 5 * k + 5 * back;
  p.y -= 0.05 * k;
  neckTo(p, a.L, headAt(p, { up: 0.12 * k + 0.1 * back, ahead: 0.2 * k - 0.1 * back + 0.12 * all }), { up: level(a) + 34 * back + 7 * n - 6 * k, tilt: 2 * wave(t * 9) * long });
  p.jaw(30 * n + 38 * long + 2.5 * long * wave(t * 13));
  wings(p, a, { raise: 13 * k + 9 * all + 8 * back, spread: 0.13 * k + 0.06 * all });
  p.tail({ up: -7 * all });
  fan(p, 14 * k);
  bristle(p, k);
  p.breathe(t * 1.3, 1.2 * long);
  p.blink(Math.max(0.3 * long, blinks(t, 2.5)));
}
/** What a vulture has for a voice: it leans at you and hisses. */
function hiss(p: APose, t: number, a: ClipContext): void {
  const k = hold(t, 0.1, 0.55, 1.95, 2.4), h = hold(t, 0.5, 0.62, 1.1, 1.25) + 1.15 * hold(t, 1.32, 1.42, 1.9, 2.1);
  p.up -= 9 * k;
  p.y -= 0.12 * k;
  p.z += 0.06 * k;
  neckTo(p, a.L, headAt(p, { up: -0.3 * k, ahead: 0.24 * k + 0.12 * h, left: 0.05 * wave(t * 0.8) * k }).add(new Vector3(0, p.y * a.L, 0)), { up: level(a) - 8 * k + 4 * h, tilt: 4 * wave(t * 0.8) * k });
  p.jaw(24 * h + 3 * h * wave(t * 12));
  wings(p, a, { raise: 34 * k + 5 * h, spread: 0.36 * k, bend: -8 * k });
  fan(p, 22 * k);
  bristle(p, k);
  p.blink(Math.max(0.12 * k, blinks(t, 2.45)));
}

const CLIPS: Record<string, AnimalClip | null> = {
  ...alive({
    Idle: clip('Stand', 'stand', 9, true, (p, t, u, a) => {
      carried(p, a);
      // it has time: the weight goes over once and back, the head goes round in a few long looks, each held
      const side = keys(t, [[0, 0.25], [2.6, 0.3], [3.8, -0.55], [7.2, -0.5], [8.6, 0.25], [9, 0.25]]), left = darts(t, [[0, 0], [1.1, 34], [2.9, 41], [3.9, -26], [5.6, -48], [7.6, -8], [8.5, 0]], 0.17), tilt = darts(t, [[0, 0], [2.9, 9], [3.9, 0], [5.6, -10], [7.6, 0]], 0.17), ruffle = hold(t, 6.3, 6.5, 6.8, 7.2);
      weight(p, a, side);
      p.breathe(u * 3, 0.9);
      neckTo(p, a.L, headAt(p, { up: 0.02 * wave(u * 3), left: left * 0.0012 }), { left, tilt, up: level(a) + darts(t, [[0, 0], [1.1, 4], [3.9, -4], [5.6, 2], [7.6, 0]], 0.17) });
      wings(p, a, { raise: 7 * ruffle + 3 * ruffle * wave(t * 6), spread: 0.03 * ruffle });
      p.tail({ up: 2 * wave(u * 3) - 4 * ruffle, left: 9 * ring(t - 7, 4.5, 0.6) });
      p.blink(blinks(t, 1.14, 3.95, 5.65, 7.65));
    }),
    LookAround: clip('Look about', 'stand', 7, true, (p, t, u, a) => {
      carried(p, a);
      // far round over one shoulder and over the other; then three nods to measure how far that thing down there is
      const left = darts(t, [[0, 0], [0.5, 46], [1.3, 102], [2.5, 60], [3.0, -38], [3.8, -108], [5.0, -24], [5.4, 0]], 0.16), m = hold(t, 5.3, 5.5, 6.5, 6.8), nod = m * wave((t - 5.5) * 1.5);
      weight(p, a, -left / 150);
      p.spine({ left: left * 0.09 });
      p.breathe(u * 3, 0.7);
      neckTo(p, a.L, headAt(p, { up: 0.05 + 0.09 * nod, ahead: 0.12 * m - 0.03, left: left * 0.0014 }), { left, up: level(a) - 9 * m, tilt: darts(t, [[0, 0], [1.3, 10], [2.5, 0], [3.8, -10], [5, 0]], 0.16) });
      p.tail({ up: 2 * wave(u * 3), left: -left * 0.05 });
      p.blink(blinks(t, 0.55, 1.35, 3.05, 3.85, 5.05));
    }),
    Alert: upon('Alert', (p) => bristle(p, 0.8)),
    Call: clip('Scream', 'voice', 2.6, false, (p, t, _u, a) => { carried(p, a); (bald(a) ? hiss : scream)(p, t, a); }, { into: 'Idle', marks: { call: 0.42, long: 1.3 } }),
    Eat: clip('Tear at its prey', 'eat', 5, true, (p, t, u, a) => {
      carried(p, a);
      // a bite, and the whole back pulls against the feet until it gives; twice; the third is swallowed with the head up
      const G = a.manner.graze ?? 62, tug = hold(t, 0.62, 1.05, 1.2, 1.32) + hold(t, 2.0, 2.4, 2.62, 2.74), bite = hold(t, 0.3, 0.42, 0.62, 0.8) + hold(t, 1.68, 1.8, 2, 2.18) + hold(t, 2.98, 3.08, 3.14, 3.3), up = hold(t, 3.2, 3.62, 4.2, 4.72), gulp = hold(t, 3.66, 3.76, 3.8, 3.92) + hold(t, 3.96, 4.06, 4.1, 4.22), give = ring(t - 1.24, 5, 0.3) + ring(t - 2.66, 5, 0.3);
      weight(p, a, 0.35 * wave(u));
      p.up += 3 * tug;
      beakTo(p, a.L, 1 - 0.34 * clamp(tug, 0, 1), 0.16 - 0.13 * clamp(bite, 0, 1) + 0.04 * give, G + 8 * bite - 26 * tug, { ahead: 0.5, left: 0.05 * wave(t * 4.5) * tug });
      if (up > 0) { p.up += 20 * up; neckTo(p, a.L, headAt(p, { up: -0.12, ahead: 0.1 }).add(new Vector3(0, p.y * a.L * 0.4, p.z * a.L)), { up: 22 * up + 8 * gulp }, up); }
      p.jaw(20 * hold(t, 0.2, 0.32, 0.36, 0.44) + 20 * hold(t, 1.58, 1.7, 1.74, 1.82) + 22 * hold(t, 2.9, 3, 3.04, 3.12) + 5 * tug + 17 * gulp);
      wings(p, a, { raise: 6 + 16 * tug + 3 * give, spread: 0.06 + 0.12 * tug });
      p.tail({ up: 6 - 10 * tug, left: 4 * wave(u * 2) });
      fan(p, 16 * tug);
      p.leg('*', { out: 0.03 });
      p.blink(blinks(t, 0.36, 1.74, 3.05, 4.5));
    }, { marks: { bite: 0.4, tear: 1.24, tear2: 2.66, swallow: 3.76 } }),
    Mantle: clip('Spread its wings over its prey', 'eat', 5, true, (p, t, u, a) => {
      carried(p, a);
      // a tent of feathers: the fingers on the ground before it, the tail spread behind, and a look for everybody
      const left = darts(t, [[0, -12], [0.8, 44], [2.1, 30], [2.7, -36], [4.0, -52], [4.7, -12]], 0.13), dare = hold(t, 0.95, 1.1, 1.7, 1.95) + hold(t, 2.9, 3.05, 3.6, 3.85);
      p.y -= 0.2;
      p.up -= 13 - 2 * wave(u * 2);
      p.leg('*', { out: 0.07 });
      p.leg('L', { ahead: 0.1 });
      p.breathe(u * 3, 1.2);
      neckTo(p, a.L, headAt(p, { up: -0.3, ahead: 0.24 + 0.08 * dare, left: left * 0.0035 }).add(new Vector3(0, p.y * a.L * 0.7, 0)), { left, up: level(a) - 8 + 5 * dare, tilt: left * 0.12 });
      p.jaw(24 * dare + 2 * dare * wave(t * 11));
      for (const [id, g] of [['L', 1], ['R', -1]] as const) wings(p, a, { spread: 0.88, raise: 66 + 3 * wave(u * 3 + 0.2 * g) + 5 * dare - left * 0.05 * g, sweep: 21, bend: -34, pitch: 14 }, id);
      p.tail({ up: -7 + 2 * wave(u * 3) });
      fan(p, 42);
      bristle(p, 0.7 + 0.3 * dare);
      p.blink(blinks(t, 0.86, 2.76, 4.06));
    }),
    SunWings: clip('Spread its wings to the sun', 'feel', 7, true, (p, t, u, a) => {
      carried(p, a);
      const left = darts(t, [[0, 26], [2.4, 48], [4.6, -20], [6.4, 26]], 0.3), sag = wave(u * 2);
      p.up += 9 + 1.5 * wave(u * 2 + 0.2);
      p.breathe(u * 2, 1.4);
      weight(p, a, 0.25 * wave(u));
      neckTo(p, a.L, headAt(p, { up: 0.03, ahead: 0.03, left: left * 0.001 }), { left, up: level(a) + 9 });
      for (const [id, g] of [['L', 1], ['R', -1]] as const) wings(p, a, { spread: 1, raise: 80 + 2.5 * sag + g * 2 * wave(u), sweep: 3, bend: -7 + 2 * wave(u * 2 + 0.3), pitch: -30 }, id);
      p.tail({ up: 3 * wave(u * 2 + 0.4) });
      fan(p, 26);
      p.blink(0.42 + 0.58 * hold(t, 2.9, 3.3, 3.9, 4.4));
    }),
    Threaten: upon('Threaten', (p) => bristle(p, 1)),
    Attack: upon('Attack', (p, t) => bristle(p, hold(t, 0.1, 0.3, 1, 1.25))),
    Scared: upon('Scared', (p) => bristle(p, -0.5)),
    Stamp: clip('Stamp on a snake', 'fight', 1.9, false, (p, t, _u, a) => {
      carried(p, a);
      // up with the knee, and down harder than it can fall; again; and a hop back out of reach of its teeth
      const hits = [0.42, 0.86], lift = hits.reduce((s, h) => s + keys(t, [[h - 0.3, 0], [h - 0.09, 1], [h, 0]]) * (t < h ? 1 : 0), 0), jolt = hits.reduce((s, h) => s + hold(t, h - 0.02, h + 0.02, h + 0.05, h + 0.2), 0), k = hold(t, 0.05, 0.25, 1.3, 1.7), v = clamp((t - 1.12) / 0.34, 0, 1), hop = 4 * v * (1 - v) * 0.36, back = ramp(t, 1.12, 1.46) * (1 - ramp(t, 1.62, 1.9)), high = walker(a) ? 0.62 : 0.5;
      weight(p, a, -0.8 * hold(t, 0, 0.14, 0.92, 1.1));
      p.up += 9 * lift - 8 * jolt;
      p.y += -0.07 * k - 0.06 * jolt + hop;
      p.z -= 0.22 * back;
      p.leg('L', { up: high * lift + hop, ahead: 0.26 * lift + 0.2 * hold(t, 0.3, 0.42, 0.95, 1.1) - 0.22 * back, flat: 1 - clamp(lift * 2, 0, 1), curl: 30 * lift });
      p.leg('R', { up: hop, ahead: -0.22 * back });
      toes(p, { grip: 40 * lift - 14 * jolt }, 'L');
      neckTo(p, a.L, headAt(p, { up: 0.1 * lift - 0.12 * jolt, ahead: 0.16 * k - 0.1 * lift }).add(new Vector3(0, p.y * a.L * 0.7, p.z * a.L * 0.9)), { up: level(a) - 30 * k + 6 * jolt });
      const f = beat(t * 2.6, { up: 26, down: 16, fold: 0.4 }, 1, 62);
      wings(p, a, { ...f, raise: f.raise! * k, spread: 0.52 * k, bend: f.bend! * k });
      fan(p, 26 * k);
      p.tail({ up: 8 * k });
      bristle(p, k);
      p.jaw(14 * hold(t, 0.9, 1, 1.2, 1.35));
      p.blink(blinks(t, 0.42, 0.86, 1.75));
    }, { into: 'Idle', marks: { stamp: 0.42, stamp2: 0.86 } }),

    // ---- in the air
    TakeOff: upon('TakeOff', (p, t) => { const l = 0.24 * hold(t, 0.42, 0.66, 0.76, 1.15); p.y += l; p.leg('*', { up: p.legs.L.up + l + 0.1 * hold(t, 0.44, 0.6, 0.66, 0.9) }); tuckLegs(p, ramp(t, 0.55, 1.1)); }, { length: 1.15 }),
    // (long talons: they close round the branch without going into it)
    Perch: upon('Perch', (p) => void toes(p, { grip: -9 })),
    EatStart: { ...BIRD.EatStart, length: 0.8, fn: (p, t, u, a) => BIRD.EatStart.fn(p, t * 0.75, u, a) },
    Die: upon('Die', (p, t, _u, a) => void ((p.sink -= 0.09 * ramp(t, 0.4, 0.9)), wings(p, a, { raise: -11 * ramp(t, 0.8, 1.3), spread: -0.18 * ramp(t, 0.8, 1.3) }, 'L'))),
    Dead: upon('Dead', (p, _t, _u, a) => void ((p.sink -= 0.09), wings(p, a, { raise: -11, spread: -0.18 }, 'L'))),
    Fly: upon('Fly', (p) => tuckLegs(p, 1), { length: 0.6 }),
    Glide: upon('Glide', (p) => tuckLegs(p, 1)),
    // (talons as long as these need room before they touch)
    Land: upon('Land', (p, t) => void (p.y += 0.45 * hold(t, 0, 0.12, 0.38, 0.66))),
    Soar: upon('Soar', (p) => tuckLegs(p, 1)),
    Hover: clip('Hang on the wind', 'air', 0.62, true, (p, _t, u, a) => {
      // the body works, the head is nailed to the sky
      p.y += 0.24 + 0.05 * Math.sin(TAU * (u - 0.3));
      airborne(p, a, 34 + 2 * Math.sin(TAU * (u - 0.1)), { fan: 46 });
      dangling(p, '*', 1, [62, -40, -24, 30], 0);
      const f = beat(u, { up: 34, down: 30, fold: 0.35 }, 1, 92);
      wings(p, a, { ...f, spread: 0.94, sweep: f.sweep! + 10, pitch: f.pitch! - 16 });
      neckTo(p, a.L, headAt(p, { up: 0.02, ahead: 0.24 }), { up: -42 });
      p.tail({ up: -16 + 4 * wave(u) });
    }, { speed: 0 }),
    Stoop: clip('Tip over into a dive', 'air', 1.2, false, (p, t, _u, a) => {
      // over one wing, the wings shut on the way, and down
      const k = ramp(t, 0.12, 0.95), roll = hold(t, 0.05, 0.42, 0.55, 1.05);
      airborne(p, a, lerp(-2, -66, k), { bank: 52 * roll, fan: lerp(birdOf(p.skel).ways.fan, -4, k), left: 14 * roll });
      const w = between(OPEN, DROP, ramp(t, 0.3, 1.05));
      wings(p, a, { ...w, raise: w.raise! + 14 * roll }, 'R');
      wings(p, a, { ...w, raise: w.raise! - 10 * roll }, 'L');
    }, { into: 'Dive', speed: 16 }),
    Dive: clip('Dive', 'air', 1.1, true, (p, t, u, a) => {
      airborne(p, a, -66 + 1.2 * wave(u), { bank: 5 * wave(u + 0.2), fan: -4 });
      const n = 0.7 * wave(t * 14.55);
      for (const [id, g] of [['L', 1], ['R', -1]] as const) wings(p, a, { ...DROP, raise: DROP.raise! + n * g + 2.4 * wave(u + 0.25 * g), spread: DROP.spread! + 0.02 * wave(u * 2 + 0.25 * g) }, id);
      p.tail({ left: 5 * wave(u + 0.45), up: 0.8 * n });
      p.blink(0.2);
    }, { speed: 42 }),
    PullOut: clip('Pull out of a dive', 'air', 1.5, false, (p, t, _u, a) => {
      // the wings open against all that speed and bend with it; past level, and back to it
      const up = keys(t, [[0, -66], [0.2, -62], [0.75, 22], [1.1, 9], [1.5, -2]]), load = hold(t, 0.15, 0.42, 0.62, 1.2), open = ramp(t, 0.05, 0.42);
      p.y -= 0.3 * hold(t, 0.1, 0.45, 0.55, 1.1);
      airborne(p, a, up, { fan: lerp(-4, birdOf(p.skel).ways.fan, open) + 22 * load, look: Math.min(up * 0.5, 0) });
      const w = between(DROP, OPEN, open);
      wings(p, a, { ...w, raise: w.raise! + 16 * load + 4 * ring(t - 0.9, 2.6, 0.5), bend: w.bend! + 24 * load, sweep: w.sweep! + 9 * load, pitch: w.pitch! - 14 * load });
      p.blink(blinks(t, 1.1));
    }, { into: 'Glide', speed: 24 }),
    Strike: clip('Strike, talons first', 'air', 1.7, false, (p, t, _u, a) => {
      // it stands back on its wings and all of it is behind its feet; what they shut on is carried off
      const swing = hold(t, 0.16, 0.56, 0.72, 1.15), hit = hold(t, 0.62, 0.68, 0.72, 0.98), shut = hold(t, 0.6, 0.68, 1.1, 1.5), up = keys(t, [[0, -4], [0.3, -12], [0.58, 34], [0.7, 30], [1.0, 8], [1.7, 2]]);
      p.y += 0.14 * swing - 0.1 * hit;
      p.z += -0.06 * hit;
      airborne(p, a, up, { fan: 30 + 26 * swing, legs: 1 - swing, look: lerp(-4, -18, swing) });
      const k = clamp(swing * 1.15, 0, 1), W: [number, number, number, number] = [lerp(TUCK[0], 82, k), lerp(TUCK[1], 48, k), lerp(TUCK[2], 72, k), lerp(TUCK[3], 128 - 30 * shut, k)];
      dangling(p, '*', 1, W, 7 * k);
      toes(p, { grip: 26 * (1 - k) - 22 * k * (1 - shut) + 58 * shut * k });
      const back: Wings = { spread: 0.96, raise: 132, sweep: 26, bend: 16, pitch: -20 }, w = between(OPEN, back, hold(t, 0.12, 0.5, 0.66, 0.76)), f = { spread: 1, ...beat((t - 0.72) / 0.49, { up: 58, down: 42, fold: 0.6 }) };
      wings(p, a, between(w, f, ramp(t, 0.66, 0.78)));
      p.jaw(24 * hold(t, 0.36, 0.5, 0.74, 0.95));
      bristle(p, swing);
    }, { into: 'Fly', speed: 13, marks: { hit: 0.64 } }),
    Snatch: clip('Snatch a fish from the water', 'water', 2.7, false, (p, t, _u, a) => {
      // the feet let down ahead, into the water and dragged back by it; then up, with what is in them
      const low = hold(t, 0.1, 0.75, 1.02, 1.8), swing = ramp(t, 0.25, 0.8), drag = ramp(t, 0.98, 1.34), hang = ramp(t, 1.36, 1.9), wet = hold(t, 0.94, 1.02, 1.2, 1.4), up = keys(t, [[0, 0], [0.6, 12], [0.98, 20], [1.25, -8], [1.7, 16], [2.7, 8]]);
      p.y += 0.36 * ramp(t, 0.05, 0.6) - 0.3 * low - 0.08 * wet;
      airborne(p, a, up, { fan: 32 + 18 * hold(t, 0.3, 0.7, 1.7, 2.3), legs: 1 - swing, look: lerp(-6, -44, hold(t, 0.1, 0.5, 1.2, 1.6)) });
      const go = (i: number) => lerp(lerp(lerp(TUCK[i], [58, 24, 48, 118][i], swing), [6, -30, -52, 8][i], drag), LOADED[i], hang);
      dangling(p, '*', 1, [go(0), go(1), go(2), go(3)], 4 * swing);
      toes(p, { grip: lerp(26, -20, swing) + 80 * ramp(t, 1.0, 1.14) });
      const up2: Wings = { spread: 0.98, raise: 122, sweep: 14, bend: 14, pitch: -12 }, w = between(OPEN, up2, hold(t, 0.35, 0.85, 1.0, 1.1)), f = { spread: 1, ...beat((t - 1.02) / 0.56, { up: 62, down: 46, fold: 0.6 }) };
      wings(p, a, between(w, f, ramp(t, 0.98, 1.12)));
      p.roll += 5 * ring(t - 1.1, 3, 0.4);
    }, { into: 'Carry', speed: 10, marks: { dip: 1.0, grip: 1.12 } }),
    Carry: clip('Fly with prey in its feet', 'air', 0.56, true, (p, _t, u, a) => {
      p.y += 0.36 + 0.15 * Math.sin(TAU * (u - 0.3));
      airborne(p, a, 8 + 3.5 * Math.sin(TAU * (u - 0.1)), { fan: 32, legs: 0, look: -4 });
      const s = 5 * Math.sin(TAU * (u - 0.42));
      dangling(p, '*', 1, [LOADED[0], LOADED[1] + s, LOADED[2] + 1.5 * s, LOADED[3] + s], 4);
      toes(p, { grip: 60 });
      wings(p, a, { spread: 1, ...beat(u, { up: 62, down: 46, fold: 0.6 }) });
    }, { speed: 8 }),
    Swim: clip('Row itself ashore', 'water', 1.7, true, (p, _t, u, a) => {
      carried(p, a);
      p.through = true;
      p.draft = waterline(p.skel, a.L, 0.9);
      // no duck: it lies on the water and rows with its wings, both at once
      const f = beat(u, { up: 26, down: 30, fold: 0.5 }, 1, 82), pull = Math.sin(TAU * (u - 0.08));
      p.up -= birdOf(p.skel).slope * 0.62 - 4 - 4 * pull;
      p.y += 0.05 * Math.sin(TAU * (u - 0.3));
      p.z += 0.05 * pull;
      wings(p, a, { ...f, spread: 0.9, sweep: u < 0.56 ? lerp(30, -26, smoothstep(0, 0.56, u)) : lerp(-26, 30, smoothstep(0.56, 1, u)), bend: f.bend! * 0.6 });
      for (const [id, o] of [['L', 0], ['R', 0.5]] as const) { const v = wave(u + o); dangling(p, id, 1, [24 + 16 * v, -52 + 20 * v, -30 + 24 * v, 10 + 30 * v], 4); }
      neckTo(p, a.L, headAt(p, { up: 0.05, ahead: 0.14 + 0.05 * pull }), { up: level(a) + 6 });
      fan(p, 14);
      p.blink(0.15);
    }, { speed: 1.4 }),
  } as Record<string, AnimalClip>),
};

// ---- the coat --------------------------------------------------------------------------------------------------------------------------------------
type Cs = Record<string, RGB>;
/** A place in the trunk's own frame: up from its axis, along it. */
const lying = (t: Traits, y: number, z: number): [number, number] => { const { body: [by, bz], hips: h, chest: c } = faceOf(t), a = Math.atan2(c[0] - h[0], c[1] - h[1]), C = Math.cos(a), S = Math.sin(a); return [(y - by) * C - (z - bz) * S, (z - bz) * C + (y - by) * S]; };

/** The head: the crown, the face, a stripe through the eye or a moustache under it. */
function face(p: Spot, c: Cs, t: Traits): void {
  const j = faceOf(t), hs = headOf(t), y = (p.y - j.head[0]) / hs, z = (p.z - j.head[1]) / hs, e = [(j.eye[1] - j.head[0]) / hs, (j.eye[2] - j.head[1]) / hs], bare = t.options.head === 'bare', mask = t.options.mask;
  p.set(bare ? c.skin : c.head);
  if (bare) {
    // skin: warmer in its folds, a little down on it
    const n = noise(p.x, p.y, p.z, 0.022, 3);
    p.tone(0.86 + 0.24 * n);
    if (strokes(p, 0.03, 0.007, 0.3, 4) > 0.4) p.mix(c.light, 0.5);
    return;
  }
  const back = e[1] - z;
  if (mask === 'stripe') p.mix(c.mask, edge(0.0125 + 0.012 * smoothstep(0, 0.09, back) + 0.006 * noise(p.x, p.y, p.z, 0.02, 2) - Math.abs(y - e[0] + 0.012 * smoothstep(0.02, 0.14, back)), 0, 0.004) * (back > -0.045 ? 1 : 0));
  if (mask === 'moustache') p.mix(c.mask, Math.max(edge(y, e[0] + 0.012 - 0.22 * Math.max(0, back) - (back < -0.03 ? 0 : 0.0), 0.006), edge(0.0165 * (0.75 + (e[0] - y) * 4) - Math.abs(back + 0.006 - (e[0] - y) * 0.1), 0, 0.004) * edge(y, e[0] - 0.088, 0.012) * (1 - edge(y, e[0] + 0.012, 0.004)), edge(back, 0.066, 0.01)));
  if (mask === 'brow') p.mix(c.mask, edge(back, -0.03, 0.01) * edge(0.022 - Math.abs(y - e[0] + 0.005), 0, 0.005)).mix(c.light, edge(0.0085 - Math.abs(y - e[0] - 0.026 + 0.12 * back * back), 0, 0.004) * edge(back, -0.04, 0.01));
  if (mask === 'face') p.mix(c.skin, edge(0.046 - Math.hypot((back + 0.005) * 0.75, y - e[0] + 0.006), 0, 0.004));
  if (!p.on && strokes(p, 0.034, 0.0085, 0.42, 2) > 0.35) p.tone(p.c[0] + p.c[1] + p.c[2] > 1.6 ? 0.84 : 0.72);
}
/** The neck: the nape's colour behind, the throat's before. */
const collarOf = (p: Spot, c: Cs): Spot => p.set(c.nape).mix(c.throat, edge(p.nz - 0.6 * p.ny, 0.42, 0.25));
/** One feather's colours. */
function plume(p: Spot, b: Barb, c: Cs, t: Traits): void {
  const pat = t.pattern, bands = t.options.bands, small = /^(body|covert|lesser|fluff|crest|under|uppertail|undertail|ruff|head)$/.test(b.kind), quill = b.kind === 'primary' || b.kind === 'secondary' || b.kind === 'tertial', tail = b.kind === 'tail' || b.kind === 'streamer', shaft = Math.abs(b.u) < 0.05;
  const rim = small ? Math.max(edge(Math.abs(b.u), 0.65, 0.06), edge(b.v, 0.83, 0.04)) : Math.max(edge(Math.abs(b.u), 0.76, 0.12), edge(b.v, 0.93, 0.05));
  const [up, along] = lying(t, p.y, p.z), front = b.kind === 'body' && up < -0.012 && (p.nz > 0.1 || up < -0.05);
  p.set(front || b.kind === 'fluff' ? c.breast : c.coat);
  if (b.kind === 'hackle') collarOf(p, c);
  if (b.kind === 'head') face(p, c, t), p.mix(c.nape, (t.options.mask === 'stripe' ? 0.3 : 1) * smoothstep(0.02, 0.09, (faceOf(t).eye[2] - p.z) / headOf(t)));
  if (b.kind === 'crest') p.set(c.crest);
  if (b.kind === 'ruff') p.set(c.ruff);
  if (b.kind === 'fluff') p.set(c.legging);
  if (tail || b.kind === 'uppertail' || b.kind === 'undertail') p.set(c.tail);
  if (quill) {
    p.set(c.wing);
    if (b.kind === 'tertial') p.mix(c.coat, 0.6);
    if (b.kind === 'secondary') p.mix(c.coat, 0.22);
    // paler where nobody sees it but from below: at the root of the inner vane
    if (b.kind === 'primary') p.mix(c.window, 0.85 * (1 - edge(b.v, 0.5 + 0.1 * Math.sin(b.i * 40), 0.05)) * edge(b.i, 0.52, 0.02));
    if (t.options.patch === 'secondaries' && b.kind === 'secondary') p.mix(c.light, edge(b.v, 0.3, 0.03) * (1 - edge(b.v, 0.93, 0.03)));
  }
  if (b.kind === 'under') p.set(c.lining);
  if (b.kind === 'covert') p.mix(c.wing, 0.24 * edge(b.v, 0.5, 0.1));
  if (t.options.patch === 'shoulder' && (b.kind === 'covert' || b.kind === 'lesser')) p.mix(c.light, 0.85);
  // bars
  if (bands !== 'none' && (tail || quill)) {
    const n = bands === 'broad' ? 3.4 : 7, f = b.v * n + 0.18 * Math.abs(b.u), d = Math.abs(f - Math.floor(f) - 0.5) * 2;
    if (tail || bands === 'fine' || b.v < 0.8) p.mix(c.bar, (tail ? 0.92 : 0.5) * (1 - edge(d, bands === 'broad' ? 0.52 : 0.4, 0.1)) * (b.v < 0.9 ? 1 : 0));
  }
  if (b.kind === 'streamer') p.mix(c.tailTip, edge(b.v, 0.8, 0.02) * (1 - edge(b.v, 0.93, 0.02))).mix(c.light, edge(b.v, 0.94, 0.02));
  else if (tail) p.mix(c.tailTip, edge(b.v, t.options.tail === 'streamers' ? 0.8 : 0.93, 0.02));
  // the body's own pattern
  if (front || b.kind === 'fluff') {
    if (pat === 'barred') p.mix(c.dark, 0.85 * (b.v > 0.6 && b.v < 0.83 ? 1 : b.v > 0.1 && b.v < 0.36 ? 0.8 : 0));
    if (pat === 'banded') p.mix(b.kind === 'fluff' || along < 0.1 ? c.dark : c.ruff, b.kind === 'fluff' ? (b.v > 0.55 && b.v < 0.83 ? 0.8 : 0) : along > 0.09 ? 1 : 0);
    if (pat === 'necklace' && along > 0.12) p.mix(c.dark, 0.7 * (Math.abs(b.u) < 0.3 && b.v > 0.4 && b.v < 0.86 ? 1 : 0));
  }
  if (pat === 'streaked' && (b.kind === 'body' || b.kind === 'fluff' || b.kind === 'hackle' || b.kind === 'head')) p.mix(c.dark, 0.72 * edge(b.v, 0.25, 0.1) * (1 - edge(Math.abs(b.u), 0.32, 0.2)));
  // a lighter rim on what lies on the back, a darker line on a light one
  const pale = p.c[0] + p.c[1] + p.c[2] > 1.75;
  if (pat === 'edged' && !front && small && b.kind !== 'under') p.mix(c.edge, 0.75 * rim);
  else if (b.kind === 'hackle') p.mix(c.edge, (pale ? 0.2 : 0.55) * edge(Math.abs(b.u), 0.5, 0.3)).tone(1 - 0.24 * edge(b.v, 0.8, 0.1));
  else p.tone(1 - (pale ? 0.17 : 0.26) * rim);
  if (shaft && b.kind !== 'hackle') p.tone(tail || quill ? (pale ? 0.8 : 1.3) : 0.9);
}

/** What stands on its head: a harpy's horns, an osprey's rough nape, a secretary's quills, a condor's comb. */
function topknot(k: Kit, h: (x: number, y: number, z: number) => V3, hs: number): void {
  const kind = k.opt('crest'), on = kind === 'none' ? null : k.on('Crest');
  if (!on) return;
  if (kind === 'horns') k.sides((s) => {
    for (let i = 0; i < 6; i++) { const f = i / 5, a = v3(h(s * lerp(0.034, 0.052, f), lerp(0.066, 0.05, f), lerp(0.016, -0.03, f))), d = new Vector3(s * lerp(0.28, 0.62, f), lerp(0.8, 0.42, f), lerp(-0.85, -1, f)).normalize(), l = lerp(0.13, 0.105, Math.abs(f - 0.35)) * hs; feather(k, 'crest', { line: [a, a.clone().addScaledVector(d, l * 0.5), a.clone().addScaledVector(d, l).add(new Vector3(0, -0.012 * hs, -0.012 * hs))], out: new Vector3(s * 0.7, 0.3, 0.7), wide: 0.0195 * hs, tip: 0.45, cup: 0.3, fine: 1, skin: on, i: f }); }
  });
  if (kind === 'nape') for (let i = 0; i < 16; i++) { const f = i / 15, x = ((i * 7) % 16) / 15 - 0.5, a = v3(h(x * 0.075, lerp(0.066, 0.02, f), lerp(-0.018, -0.048, f))), d = new Vector3(x * 1.1, lerp(0.42, -0.1, f), -1).normalize(), l = lerp(0.075, 0.06, f) * hs; feather(k, 'crest', { line: [a, a.clone().addScaledVector(d, l * 0.5), a.clone().addScaledVector(d, l).add(new Vector3(0, -0.01 * hs, 0))], out: new Vector3(x, 1, 0.3), wide: 0.0115 * hs, tip: 0.8, cup: 0.3, fine: 4, skin: on, i: f, flat: 0.5 }); }
  if (kind === 'plumes') k.sides((s) => {
    // black quills with a blade at the end, hung on the nape in a fan
    for (let i = 0; i < 5; i++) { const f = i / 4, a = v3(h(s * lerp(0.012, 0.04, f), lerp(0.056, 0.012, f), lerp(-0.034, -0.04, f))), d = new Vector3(s * lerp(0.06, 0.42, f), lerp(0.62, -0.5, f), -1).normalize(), l = lerp(0.21, 0.16, f) * hs, c = [0, 0.35, 0.7, 1].map((v) => a.clone().addScaledVector(d, l * v).add(new Vector3(0, -0.24 * l * v * v, 0))); feather(k, 'crest', { line: c, out: new Vector3(s * 0.9, 0.35, 0.1), wide: 0.0175 * hs, tip: 0.2, cup: 0.25, fine: 1, stalk: 0.2, skin: on, i: f }); }
  });
  if (kind === 'comb') {
    const g = Math.min(1.3, 0.7 + 0.3 * k.b('brow')), top = k.flesh.hit(h(0, 0.02, 0.1), [0, 1, 0]) ?? v3(h(0, 0.06, 0.1));
    k.bead('comb', top.clone().add(new Vector3(0, 0.012 * hs * g, 0.0)), [0.0115 * hs, 0.031 * hs * g, 0.066 * hs], k.on('Head'), { rows: 16, cols: 18, turn: [6, 0, 0], warp: (p) => { p.y += 0.12 * Math.sin(p.z * 7) * (p.y > 0 ? 1 : 0); p.x *= 1 + 0.16 * Math.sin(p.z * 15 + p.y * 5); } });
    k.sides((s) => k.bead('comb', h(s * 0.034, -0.03, 0.075), [0.007 * hs, 0.018 * hs, 0.028 * hs], k.on('Head'), { rows: 8, cols: 10, turn: [-14, 0, 6 * s] }));
  }
}
/** A collar of down where a bare neck comes out of the coat. */
function collar(k: Kit): void {
  const n = k.skel.roles.neck, a = v3(k.j(n[0])), b = v3(k.j(n[1])), z = new Vector3(0, 0.62, 0.78).normalize(), fl = 0.6 + 0.4 * k.b('fluff'), rows = 5;
  for (let row = 0; row < rows; row++) {
    const c = a.clone().lerp(b, 1.3 - 0.17 * row), num = 15 + 3 * row, ring = k.ring(c, z, num, 0, true), f = row / (rows - 1);
    ring.forEach((q, i) => {
      const e = ((i * 0.618) % 1) - 0.5, d = q.n.clone().addScaledVector(z, lerp(0.75, -0.75, f) + 0.25 * e), l = lerp(0.062, 0.1, f) * fl * (0.86 + 0.28 * ((i * 0.37) % 1)), p = q.p.clone().addScaledVector(q.n, -0.006);
      d.addScaledVector(new Vector3().crossVectors(z, q.n), e * 0.35).normalize();
      feather(k, 'ruff', { line: [p, p.clone().addScaledVector(d, l * 0.5).addScaledVector(q.n, 0.008), p.clone().addScaledVector(d, l * 0.86).addScaledVector(z, -l * 0.4).addScaledVector(q.n, 0.012)], out: q.n.clone().addScaledVector(z, lerp(0.9, 0.2, f)).normalize(), wide: lerp(0.019, 0.025, f), tip: 0.12, cup: 0.4, fine: 0, skin: k.skinAt(p), i: i / num, flat: 0.45 });
    });
  }
}
/** Two feathers in the middle of the tail that are twice as long as the rest. */
function streamers(k: Kit, tl: number): void {
  // (only the runner's tail has a second bone; the others hold theirs so low that what is twice as long has to trail off behind them, or it would be in the ground)
  const { tail } = birdOf(k.skel).joints, bones = tail.slice(1).map((_, i) => `Tail${i + 1}`), a = v3(k.j('Tail1')), e = v3([0, ...tail[tail.length - 1]]), two = bones.length > 1, b = two ? v3(k.j('Tail2')) : a.clone().lerp(e, 0.8), skin = k.chain(bones);
  const end = two ? b.clone().lerp(e, 1.25) : e.clone().sub(a).normalize().multiplyScalar(0.3).add(new Vector3(0, 0, -0.7)).normalize().multiplyScalar(1.1 * e.distanceTo(a)).add(b);
  k.sides((s) => feather(k, 'streamer', { line: [a.clone().add(new Vector3(s * 0.006, 0.004, 0)), b.clone().add(new Vector3(s * 0.016, 0.004, 0)), end.clone().add(new Vector3(s * 0.034, 0.02 * tl, 0))], out: [s * 0.25, 1, 0.3], wide: 0.027, tip: 0.35, fine: 3, cup: 0.2, i: 0, skin: (v) => skin(a.clone().lerp(end, v)) }));
}

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
const X = new Vector3(1, 0, 0), UP = new Vector3(0, 1, 0);
/** A point in the trunk's own frame: [up from its axis, along it]. The other way round is `trunk(k)`. */
export function inTrunk(k: Kit): (p: Vector3) => [number, number] {
  const { joints: { body: [by, bz] }, slope } = birdOf(k.skel), c = Math.cos((slope * Math.PI) / 180), s = Math.sin((slope * Math.PI) / 180);
  return (p) => [(p.y - by) * c - (p.z - bz) * s, (p.z - bz) * c + (p.y - by) * s];
}
/** `turn` of a bead (or `m` of a lathe, `upright`) whose Z (or Y) is to look along `n`. */
export const facing = (n: Vector3): V3 => [-Math.asin(clamp(n.y, -1, 1)) / (Math.PI / 180), Math.atan2(n.x, n.z) / (Math.PI / 180), 0];
export const upright = (at: Vector3, y: Vector3, size = 1, ahead = new Vector3(0, 0, 1)): Matrix4 => { const u = y.clone().normalize(), z = ahead.clone().addScaledVector(u, -ahead.dot(u)); if (z.lengthSq() < 1e-4) z.set(1, 0, 0).addScaledVector(u, -u.x); z.normalize(); return new Matrix4().makeBasis(new Vector3().crossVectors(u, z).multiplyScalar(size), u.clone().multiplyScalar(size), z.multiplyScalar(size)).setPosition(at); };
/** A round line about `at`, square to `n`. */
export const circle = (at: Vector3, n: Vector3, r: number, steps = 18): Vector3[] => { const m = upright(at, n, r); return Array.from({ length: steps }, (_, i) => new Vector3(Math.sin((i / steps) * TAU), 0, Math.cos((i / steps) * TAU)).applyMatrix4(m)); };
export const loop = (k: Kit, channel: string, pts: Vector3[], r: number | [number, number], skin: Skin | ((p: Vector3) => Skin)): void => sweep(k.sink(channel), pts, typeof r === 'number' ? r : () => r, skin, { closed: true, cols: 7 });

export interface Shell {
  /** A place on it, `a` degrees from ahead round by the left and `t` down from its top, `lift` out from it; and the way out there. */
  on(a: number, t: number, lift?: number): { p: Vector3; n: Vector3 };
  low(a: number): number;
}
/**
 * Leather or metal drawn over a head: from the top of it down to `low(a)` degrees, `a` from ahead round by the left (-180 to
 * 180), `off` out from the skin and without its hollows, with room for the eyes and what else is said. The feathers under it lie down.
 */
export function shell(k: Kit, channel: string, o: { at: V3; tilt?: number; low: (a: number) => number; off: number; thick: number; stiff?: number; far: number; room?: { at: Vector3; r: number }[]; rows?: number; cols?: number }): Shell {
  const D = Math.PI / 180, c = v3(o.at), up = new Vector3(0, Math.cos((o.tilt ?? 0) * D), -Math.sin((o.tilt ?? 0) * D)), fw = new Vector3(0, -up.z, up.y), H = k.on('Head'), nt = 21, na = 40, wrap = (a: number) => a - 360 * Math.round(a / 360);
  const dir = (a: number, t: number) => up.clone().multiplyScalar(Math.cos(t * D)).addScaledVector(fw, Math.sin(t * D) * Math.cos(a * D)).addScaledVector(X, Math.sin(t * D) * Math.sin(a * D));
  let R = Array.from({ length: nt }, (_, i) => Array.from({ length: na }, (_, j) => {
    const d = dir(j * (360 / na), i * 7.5);
    let r = Math.min(k.flesh.hit(c, d, o.far + 0.05)?.distanceTo(c) ?? o.far, o.far);
    for (const q of o.room ?? []) { const m = q.at.clone().sub(c), b = m.dot(d), e = b * b - m.lengthSq() + q.r * q.r; if (e > 0 && b > 0) r = Math.max(r, b + Math.sqrt(e)); }
    return r;
  }));
  const top = R[0].reduce((a, b) => a + b, 0) / na;
  R[0] = R[0].map(() => top);
  for (let n = 0; n < (o.stiff ?? 5); n++) R = R.map((row, i) => row.map((r, j) => Math.max(r, (row[(j + 1) % na] + row[(j + na - 1) % na] + (R[i - 1] ?? row)[j] + (R[i + 1] ?? row)[j]) / 4)));
  const far = (a: number, t: number) => { const x = (((a % 360) + 360) % 360) / (360 / na), y = clamp(t / 7.5, 0, nt - 1.001), i = Math.floor(y), j = Math.floor(x) % na, g = (m: number) => lerp(R[m][j], R[m][(j + 1) % na], x - Math.floor(x)); return lerp(g(i), g(i + 1), y - i); };
  const at = (a: number, t: number, lift: number) => c.clone().addScaledVector(dir(a, t), far(a, t) + o.off + lift);
  const on: Shell['on'] = (a, t, lift = 0) => {
    const d = dir(a, t), e = t < 8 ? up.clone() : new Vector3().crossVectors(at(a, t + 3, 0).sub(at(a, t - 3, 0)), at(a + 4, t, 0).sub(at(a - 4, t, 0))).normalize();
    if (e.dot(d) < 0) e.negate();
    return { p: at(a, t, o.thick + lift), n: e };
  };
  const low = (a: number) => o.low(wrap(a)), rows = o.rows ?? 14, nc = k.n(o.cols ?? 46), P = new Float32Array((rows + 3) * nc * 3), N = new Float32Array(P.length);
  for (let i = 0; i < rows + 3; i++) for (let j = 0; j < nc; j++) {
    // over its edge and a little way in under it
    const a = (j / nc) * 360, t = low(a) * Math.min(1, i / rows) - (i === rows + 2 ? 5 : 0), q = i <= rows ? on(a, t) : { p: at(a, t, i === rows + 1 ? 0 : 0), n: on(a, t).n.negate() };
    P.set([q.p.x, q.p.y, q.p.z], (i * nc + j) * 3);
    N.set([q.n.x, q.n.y, q.n.z], (i * nc + j) * 3);
  }
  addGrid(k.sink(channel), rows + 3, nc, P, () => H, { closed: true, hint: N });
  const under = (p: Vector3): number => { const d = p.clone().sub(c), l = d.length(), t = Math.acos(clamp(d.dot(up) / l, -1, 1)) / D, a = Math.atan2(d.x, d.dot(fw)) / D; return l > o.far * 1.5 ? -1 : low(a) - t - 2; };
  press(k, under, ['head', 'hackle', 'crest', 'body', 'disc', 'tuft']);
  const comb = k.fur?.sinks.get('comb');
  if (comb) for (let i = 0; i < comb.count; i++) { const p = new Vector3(comb.pos[i * 3], comb.pos[i * 3 + 1], comb.pos[i * 3 + 2]), d = p.distanceTo(c); if (under(p) > 0) { const q = k.flesh.hit(c, p.clone().sub(c), 0.4); if (q && q.distanceTo(c) < d) comb.pos.splice(i * 3, 3, q.x, q.y, q.z); } }
  return { on, low };
}
/** The edge of a shell bound or rolled. */
export const rimmed = (k: Kit, channel: string, s: Shell, r: number, n = 56): void => loop(k, channel, Array.from({ length: n }, (_, i) => s.on((i / n) * 360, s.low((i / n) * 360) - 0.6, -r * 0.35).p), r, k.on('Head'));

/** The foremost place of a ring round a neck: where a ring begins goes by how steep the neck is. */
export const foremost = (ring: { p: Vector3 }[]): number => ring.reduce((b, q, i) => (q.p.z > ring[b].p.z ? i : b), 0);

/** A knitted scarf twice round the neck, one end over the breast and one over the shoulder: channels `yarn`, `stripe`. */
export function scarf(k: Kit): void {
  const a = k.need('neck'), r = a.r, S = k.skinAt, T = trunk(k), z = a.ahead.clone().normalize(), root = a.at.clone().addScaledVector(z, -r * 0.12);
  const one = k.strap('yarn', root, z, { wide: r * 0.62, thick: r * 0.2, off: r * 0.02, round: true, skin: S });
  k.strap('yarn', root.clone().addScaledVector(z, r * 0.2), z.clone().add(new Vector3(0.16, 0.1, 0)).normalize(), { wide: r * 0.46, thick: r * 0.2, off: r * 0.17, round: true, skin: S });
  const f = one[(foremost(one) + Math.round(one.length * 0.94)) % one.length], w = Math.max(r * 0.27, k.need('girth').r * 0.17), end = (pts: Vector3[], up: Vector3) => {
    const c = curve(pts), o: [number, number] = [r * 0.06, w], n = pts.length;
    k.cord('yarn', pts, o, S, { up, cols: 10 });
    for (const [from, to] of [[0.62, 0.7], [0.78, 0.86]]) k.cord('stripe', [c(from), c((from + to) / 2), c(to)], [r * 0.072, w * 1.035], S, { up, cols: 10 });
    const e = pts[n - 1], d = e.clone().sub(c(0.9)).normalize(), side = new Vector3().crossVectors(up, d).normalize();
    for (let i = 0; i < 7; i++) k.lock(e.clone().addScaledVector(side, ((i / 3) - 1) * w * 0.85).addScaledVector(d, -r * 0.03), d.clone().addScaledVector(side, (i % 3 - 1) * 0.12), { len: r * 0.3, wide: r * 0.05, thick: 0.8, droop: 0.05, skin: S(e), sink: 'stripe' });
  };
  // down the breast: from the knot to where the belly turns under
  const start = f.p.clone().addScaledVector(f.n, r * 0.1), lie = (p: V3 | Vector3, off: number) => { const q = k.flesh.onto(p, true); return q.p.addScaledVector(q.n, off); };
  k.bead('yarn', start, [r * 0.27, r * 0.24, r * 0.2], S(f.p), { rows: 9, cols: 12, turn: facing(f.n), warp: (p) => { p.x *= 1 + 0.12 * Math.sin(p.y * 7); } });
  const low = v3(T(0.035, -0.12, 0.13)), n0 = k.flesh.onto(low, true).n, mid = start.clone().lerp(lie(low, r * 0.1), 0.5);
  end([start, lie(mid, r * 0.13), lie(mid.clone().lerp(low, 0.6), r * 0.1), lie(low, r * 0.09)], f.n.clone().lerp(n0, 0.5).normalize());
  const g = start.clone().add(new Vector3(-r * 0.12, -r * 0.05, 0)), low2 = v3(T(-0.05, -0.08, 0.19));
  end([g, lie(g.clone().lerp(low2, 0.55), r * 0.16), lie(low2, r * 0.12)], f.n.clone().add(new Vector3(-0.2, 0, 0)).normalize());
}

/** Straps from a thing on the back over both shoulders to a ring on the breast and back under the wings; `on` are its corners [front, back] on the left. Returns the ring's place. */
export function harness(k: Kit, strap: string, metal: string, on: [Vector3, Vector3], wide: number): { p: Vector3; n: Vector3 } {
  const T = trunk(k), g = k.need('girth').r, S = k.trunkAt, l = clamp(v3(k.j('Body')).distanceTo(v3(k.j('Chest'))) / 0.115, 0.5, 1), lie = (x: number, y: number, z: number, off = 0.004): Vector3 => { const q = k.flesh.onto(T(x, y, z * l), true); return q.p.addScaledVector(q.n, off); }, m = k.flesh.onto(T(0, -0.8 * g, 0.21 * l), true), hub = m.p.clone().addScaledVector(m.n, 0.006), out = (p: Vector3) => p.clone().sub(v3(T(0, 0, inTrunk(k)(p)[1]))).normalize();
  k.sides((s) => {
    const M = (p: Vector3) => new Vector3(p.x * s, p.y, p.z), over = [M(on[0]), lie(s * g * 0.42, g * 0.75, 0.2), lie(s * g * 0.62, g * 0.25, 0.25), lie(s * g * 0.36, -g * 0.42, 0.245), hub], back = [hub, lie(s * g * 0.5, -g * 0.85, 0.13), lie(s * g * 0.95, -g * 0.5, 0.04), lie(s * g * 0.9, g * 0.3, -0.02), M(on[1])];
    // (flat on the body all the way: bit by bit, each with the way out there)
    for (const pts of [over, back]) { const c = curve(pts), n = 14, line = Array.from({ length: n + 1 }, (_, i) => c(i / n)).map((p, i) => { const q = k.flesh.onto(p, true), d = p.clone().sub(q.p).dot(q.n); return i > 1 && i < n - 1 && d < 0.02 ? q.p.addScaledVector(q.n, Math.max(d, 0.004)) : p; }); ribbonOn(k, strap, line, line.map(out), wide, 0.0035, S); flat(k, line.map((q) => ({ p: q })), wide * 1.6); }
  });
  loop(k, metal, circle(hub.clone().addScaledVector(m.n, 0.003), m.n, wide * 0.95), wide * 0.2, S(hub));
  return { p: hub, n: m.n };
}
/** A flat band along points, each with its own way out: a strap that turns as the body does. */
export function ribbonOn(k: Kit, channel: string, pts: Vector3[], out: Vector3[], wide: number, thick: number, skin: (p: Vector3) => Skin): void {
  const n = pts.length, prof: [number, number][] = [[-1, 0], [-1, 0.8], [-0.8, 1], [0.8, 1], [1, 0.8], [1, 0]], P = new Float32Array(n * prof.length * 3), N = new Float32Array(P.length), sk = pts.map((p) => skin(p).slice());
  pts.forEach((p, i) => {
    const t = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), o = out[i].clone().addScaledVector(t, -out[i].dot(t)).normalize(), x = new Vector3().crossVectors(o, t);
    prof.forEach(([a, b], j) => { const q = p.clone().addScaledVector(x, a * wide * 0.5).addScaledVector(o, b * thick), m = (i * prof.length + j) * 3; P.set([q.x, q.y, q.z], m); N.set([o.x + a * 0.4 * x.x, o.y + a * 0.4 * x.y, o.z + a * 0.4 * x.z], m); });
  });
  addGrid(k.sink(channel), n, prof.length, P, (i) => sk[i], { hint: N });
}
/** A box with soft corners, `r` its half sizes along `m`'s axes. */
export const bale = (k: Kit, channel: string, m: Matrix4, r: V3, skin: Skin, hard = 0.45, warp?: (p: Vector3) => void): void => { const q = new Matrix4().copy(m).scale(new Vector3(...r)), s = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), hard); ball(k.sink(channel), q, skin, { rows: 14, cols: k.n(24), warp: (p) => { p.set(s(p.x), s(p.y), s(p.z)); warp?.(p); } }); };

const EYE = (k: Kit) => { const e = v3(k.j('LeftEye')), n = k.flesh.normal(e.x, e.y, e.z, new Vector3()); return { e, n: new Vector3(Math.max(0.4, n.x), n.y * 0.3, Math.max(0.2, n.z)).normalize() }; };
/** The leg between the hock and the toes, `f` of the way down: the place, the way up along it, and how thick it is there. */
export const shankOf = (k: Kit, side: 'Left' | 'Right', f: number): { p: Vector3; up: Vector3; r: number } => { const a = v3(k.j(side + 'Foot')), b = v3(k.j(side + 'Toe')), p = a.clone().lerp(b, f), h = k.flesh.hit(p, new Vector3(side === 'Left' ? 1 : -1, 0, 0), 0.1); return { p, up: a.sub(b).normalize(), r: h ? h.distanceTo(p) : 0.02 }; };
/** The feathers of the body laid flat along a strap. */
export const flat = (k: Kit, at: { p: Vector3 }[], near: number): void => press(k, (p) => (at.some((q) => q.p.distanceToSquared(p) < near * near) ? 1 : -1), ['body', 'hackle', 'head', 'ruff']);
/** Feathers on the leg pressed flat about a band. */
const flatLeg = (k: Kit, at: Vector3, near: number): void => press(k, (p, part) => (part === 'shank' && p.distanceTo(at) < near ? 1 : -1), ['fluff', 'boot']);

const KIN = ['eagle', 'owl', 'crow'];
const WEAR: WearDef[] = [
  {
    id: 'eagle-hood', label: 'Falconer\'s hood', slot: 'head', about: 'Tooled leather over the eyes, a plume to lift it off by, two braces at the back. What it does not see does not trouble it.',
    channels: { hood: { kind: 'leather', color: '#7c2f28' }, panel: { kind: 'leather', color: '#2f5d4f' }, trim: { kind: 'leather', color: '#d8b36a' }, brace: { kind: 'leather', color: '#4a2f22' }, knot: { kind: 'metal', color: '#d9ab45' }, plume: { kind: 'hair', color: '#f0e6d0' }, thread: { kind: 'leather', color: '#ecd9a6', ink: false } },
    build(k) {
      const hs = headOf(k.traits), vult = k.opt('build') === 'vulture', h = k.local('Head', hs), c = h(0, 0.012, vult ? 0.075 : 0.034), { e } = EYE(k), H = k.on('Head'), r = 0.021 * hs, d = e.clone().sub(v3(c)), aE = Math.atan2(d.x, d.z) * 57.3, tE = Math.acos(d.y / d.length()) * 57.3, mir = new Vector3(-e.x, e.y, e.z);
      const s = shell(k, 'hood', { at: c, far: 0.105 * hs, off: 0.0045 * hs, thick: 0.004 * hs, room: [{ at: e, r: r * 1.24 }, { at: mir, r: r * 1.24 }], low: (a) => lerp(vult ? 57 : 60, 121, smoothstep(vult ? 24 : 21, 52, Math.abs(a))) - 8 * smoothstep(120, 180, Math.abs(a)) });
      rimmed(k, 'trim', s, 0.0036 * hs);
      // two pieces of another colour over the eyes, let in with a welt; the seam from the beak over the crown
      for (const g of [1, -1]) {
        const q = s.on(aE * g, tE, -0.0055 * hs), R = 0.033 * hs;
        k.bead('panel', q.p, [R, R, 0.0135 * hs], H, { rows: 10, cols: 22, turn: facing(q.n) });
        loop(k, 'trim', circle(q.p.clone().addScaledVector(q.n, 0.001), q.n, R * 1.0, 26), 0.0027 * hs, H);
        // (a sun stamped in it)
        for (let i = 0; i < 8; i++) { const m = upright(q.p.clone().addScaledVector(q.n, 0.0125 * hs), q.n, R), w = (i / 8) * TAU, P = (l: number, y: number) => new Vector3(Math.sin(w) * l, y, Math.cos(w) * l).applyMatrix4(m); k.cord('thread', [P(0.22, 0.02), P(0.44, 0.0), P(0.68, -0.08)], [0.0012 * hs, 0.0026 * hs], H, { cols: 5 }); }
      }
      const seam = [...[50, 34, 17].map((t) => s.on(0, t, -0.001).p), s.on(0, 0, -0.001).p, ...[18, 40, 62, 84, 104].map((t) => s.on(180, t, -0.001).p)];
      k.cord('hood', seam, [0.0026 * hs, 0.0042 * hs], H, { cols: 6 });
      for (let i = 0; i < 11; i++) for (const g of [1, -1]) { const t = -46 + i * 15, a = (t < 0 ? 0 : 180), f = (x: number, u: number) => { const q = s.on(a, Math.abs(u), 0.0006 * hs); return q.p.addScaledVector(X, x * hs); }; k.cord('thread', [f(g * 0.0082, t), f(g * 0.0086, t + 3.6), f(g * 0.0082, t + 7.2)], 0.0016 * hs, H, { cols: 5 }); }
      // the braces: pulled, they shut it; two thongs with a slit and a knot
      k.sides((g) => {
        const a = s.on(152 * g, 96, 0.001), b = s.on(168 * g, 112, 0.004);
        ribbonOn(k, 'brace', [a.p, b.p, b.p.clone().add(new Vector3(g * 0.008 * hs, -0.022 * hs, -0.022 * hs)), b.p.clone().add(new Vector3(g * 0.02 * hs, -0.05 * hs, -0.036 * hs))], [a.n, b.n, new Vector3(0, 0.3, -1), new Vector3(0, 0.3, -1)], 0.0085 * hs, 0.002 * hs, () => H);
        k.bead('knot', a.p, 0.0046 * hs, H, { rows: 5, cols: 8 });
        k.bead('brace', b.p.clone().add(new Vector3(g * 0.02 * hs, -0.051 * hs, -0.036 * hs)), 0.006 * hs, H, { rows: 5, cols: 8 });
      });
      // the plume, bound with wire
      const q = s.on(180, 10), up = q.n.clone().add(new Vector3(0, 0, -0.35)).normalize(), m = upright(q.p.clone().addScaledVector(q.n, -0.003), up, 0.0125 * hs);
      lathe(k.sink('knot'), [[1.35, 0], [1.3, 0.4], [0.86, 0.75], [1.05, 1.1], [0.8, 1.45], [0.98, 1.8], [0.7, 2.2], [0.001, 2.3]], m, H, { cols: 14 });
      const root = q.p.clone().addScaledVector(up, 0.022 * hs);
      for (let i = 0; i < 17; i++) { const w = i * 2.4, o = Math.sqrt(i / 17), dd = up.clone().add(new Vector3(Math.sin(w) * 0.42 * o, 0.1, Math.cos(w) * 0.42 * o - 0.22)).normalize(); k.lock(root, dd, { len: lerp(0.18, 0.115, o) * hs, wide: 0.0135 * hs, thick: 0.35, belly: 0.62, droop: 0.5, skin: H, sink: 'plume' }); }
    },
  },
  {
    id: 'eagle-helmet', label: 'Crested helmet', slot: 'head', about: 'Steel with cheek pieces, a brass rim and a brush of red horsehair. For standing on standards.',
    channels: { steel: { kind: 'metal', color: '#9aa3ab' }, brass: { kind: 'metal', color: '#d2a03c' }, brush: { kind: 'hair', color: '#a92f2a' }, strap: { kind: 'leather', color: '#4a2f22' } },
    build(k) {
      const hs = headOf(k.traits), vult = k.opt('build') === 'vulture', h = k.local('Head', hs), c = h(0, 0.012, vult ? 0.06 : 0.03), { e } = EYE(k), H = k.on('Head'), d = e.clone().sub(v3(c)), aE = Math.atan2(d.x, d.z) * 57.3, tE = Math.acos(d.y / d.length()) * 57.3;
      // over the eye, down behind it to a cheek piece, and a peak over the beak
      const s = shell(k, 'steel', { at: c, far: 0.1 * hs, off: 0.007 * hs, thick: 0.006 * hs, stiff: 8, low: (a0) => { const a = Math.abs(a0), brow = tE - 25; return brow + (vult ? 0 : 9) * (1 - smoothstep(4, 16, a)) + (118 - brow) * smoothstep(aE + 22, aE + 36, a) * (1 - smoothstep(118, 134, a)) + (103 - brow) * smoothstep(118, 134, a); } });
      rimmed(k, 'brass', s, 0.0044 * hs, 72);
      const line = [...[46, 32, 16].map((t) => s.on(0, t, -0.001)), s.on(0, 0, -0.001), ...[16, 34, 52, 70, 88].map((t) => s.on(180, t, -0.001))], ridge = curve(line.map((q) => q.p));
      k.cord('brass', line.map((q) => q.p), [0.007 * hs, 0.0085 * hs], H, { cols: 8 });
      // the brush: standing in the ridge, longest over the crown, laid back by the wind
      for (let i = 0; i <= 26; i++) for (const g of [-1, 0, 1]) {
        const f = clamp((i + 0.3 * g) / 26, 0, 1), p = ridge(lerp(0.06, 0.94, f)), t = ridge(Math.min(1, f + 0.05)).sub(ridge(Math.max(0, f - 0.05))).normalize(), n = new Vector3(0, -t.z, t.y);
        if (n.y < 0 && f < 0.6) n.negate();
        if (n.z > 0 && f > 0.6) n.negate();
        k.lock(p.addScaledVector(X, g * 0.0036 * hs), n.addScaledVector(t, 0.32).addScaledVector(X, g * 0.1).normalize(), { len: lerp(0.034, 0.062, Math.sin(Math.PI * Math.min(1, f * 0.75 + 0.2))) * hs, wide: 0.0072 * hs, thick: 0.8, belly: 0.7, droop: 0.08, skin: H, sink: 'brush' });
      }
      for (const g of [1, -1]) {
        for (let i = 0; i < 5; i++) { const a = lerp(aE - 26, aE + 14, i / 4), q = s.on(a * g, s.low(a) - 8); k.bead('brass', q.p, [0.0042 * hs, 0.0042 * hs, 0.0028 * hs], H, { rows: 5, cols: 8, turn: facing(q.n) }); }
        // the cheek piece hangs on a disc
        const q = s.on(97 * g, 72);
        k.bead('brass', q.p, [0.0125 * hs, 0.0125 * hs, 0.0046 * hs], H, { rows: 7, cols: 14, turn: facing(q.n) });
        k.bead('steel', q.p.clone().addScaledVector(q.n, 0.0036 * hs), [0.006 * hs, 0.006 * hs, 0.003 * hs], H, { rows: 5, cols: 10, turn: facing(q.n) });
      }
      const a = s.on(100, 114), b = s.on(-100, 114), low = k.flesh.onto(h(0, -0.075, vult ? 0.06 : 0.07)), on = (x: number, y: number) => { const q = k.flesh.onto(h(x, y, vult ? 0.05 : 0.05)); return q.p.addScaledVector(q.n, 0.006); };
      ribbonOn(k, 'strap', [a.p, on(0.05, -0.045), low.p.clone().addScaledVector(low.n, 0.006), on(-0.05, -0.045), b.p], [a.n, new Vector3(0.8, -0.5, 0.2), low.n, new Vector3(-0.8, -0.5, 0.2), b.n], 0.015 * hs, 0.004 * hs, () => H);
    },
  },
  {
    id: 'eagle-breastplate', label: 'Breastplate', slot: 'body', about: 'Hammered steel with a keel like its own breastbone and a brass sun on it, on two straps.',
    channels: { steel: { kind: 'metal', color: '#9aa3ab' }, brass: { kind: 'metal', color: '#d2a03c' }, strap: { kind: 'leather', color: '#5a3626' } },
    build(k) {
      const L = inTrunk(k), T = trunk(k), g = k.need('girth').r, S = k.trunkAt, w = g / 0.14;
      const inside = (p: Vector3, part: string): number => { if (part !== 'trunk' && part !== 'neck') return -0.02; const [y, z] = L(p), x = Math.abs(p.x); return Math.min(0.012 * w - y - 0.35 * Math.max(0, x - 0.06 * w), z - 0.015 + 0.055 * Math.max(0, 1 - x / (0.1 * w)), 0.3 - z + 0.35 * x, (0.125 * w - x) * 0.8); };
      press(k, (p, part) => inside(p, part) + 0.02, ['body', 'hackle', 'ruff']);
      const at = (x: number, y: number, z: number, off: number) => { const q = k.flesh.onto(T(x, y, z), true); return { p: q.p.addScaledVector(q.n, off), n: q.n }; };
      // (from edge to edge of it over the back; what lies under a strap lies down)
      const girt = k.strap('strap', T(0, 0, 0.045), v3(T(0, 0, 1)).sub(v3(T(0, 0, 0))), { wide: 0.03 * w, thick: 0.005, off: 0.002, arc: [-122, 122] }), top = k.strap('strap', v3(T(0, 0.02, 0.2)), v3(T(0, 0.45, 1)).sub(v3(T(0, 0, 0))), { wide: 0.026 * w, thick: 0.005, off: 0.002, arc: [-104, 104] });
      flat(k, [...girt, ...top], 0.03 * w);
      buckle(k, 'brass', top[Math.round(top.length * 0.62)], 0.028 * w, X, S(top[0].p));
      for (const l of cloth(k, 'steel', 0.011, inside)) hem(k, 'brass', l, 0.0062);
      // the keel, two ribs beside it, and a sun where they meet
      const keel = [0.27, 0.21, 0.15, 0.1, 0.06].map((z) => at(0, -0.3, z, 0.012).p);
      k.cord('steel', keel, [0.011 * w, 0.009 * w], S, { cols: 8 });
      for (const s of [1, -1]) for (const [d, z1] of [[0.036, 0.085], [0.068, 0.1]]) k.cord('steel', [0, 0.33, 0.66, 1].map((f) => at(s * d * w * (0.55 + 0.45 * Math.sin(Math.PI * (0.2 + 0.7 * f))), -0.12 * w * (1 - d * 3), lerp(0.225, z1, f), 0.0115).p), [0.0045, 0.0055], S, { cols: 6 });
      const m = at(0, -0.055 * w, 0.225, 0.017), R = 0.03 * w;
      k.bead('brass', m.p, [R * 0.6, R * 0.6, R * 0.32], S(m.p), { rows: 8, cols: 18, turn: facing(m.n) });
      for (let i = 0; i < 12; i++) { const M = upright(m.p.clone().addScaledVector(m.n, 0.001), m.n, R), q = (i / 12) * TAU, l = i % 2 ? 1.05 : 1.45, P = (r: number, y: number) => new Vector3(Math.sin(q) * r, y, Math.cos(q) * r).applyMatrix4(M); k.spike('brass', [P(0.5, 0.05), P(l * 0.75, 0.02), P(l, -0.04)], R * 0.15, S(m.p), { steps: 4, cols: 6 }); }
      k.sides((s) => { for (const [y, z] of [[-0.012, 0.21], [-0.018, 0.06]]) { const q = at(s * 0.12 * w, y * w, z, 0.013); k.bead('brass', q.p, [0.0068, 0.0068, 0.005], S(q.p), { rows: 5, cols: 9, turn: facing(q.n) }); } });
    },
  },
  {
    id: 'eagle-goggles', label: 'Flying goggles', slot: 'face', about: 'Two brass cups with amber glass, a strap round the back of the head. For the dive.', for: ['eagle', 'crow'],
    channels: { frame: { kind: 'metal', color: '#c79a45' }, pad: { kind: 'leather', color: '#3e2a20' }, glass: { kind: 'glass', color: '#e2a640', opacity: 0.5 }, strap: { kind: 'leather', color: '#5d3b2a' } },
    build(k) {
      const { e, n } = EYE(k), H = k.on('Head'), r = Math.max(k.need('hat').r * 0.56, 0.02), c = new Vector3(0, e.y, e.z - e.x * 0.75);
      press(k, (p, part) => (part !== 'trunk' && Math.abs(p.y - e.y) < r * 0.5 && p.z < e.z ? 1 : -1), ['head', 'hackle', 'crest']);
      const band = k.strap('strap', c, [0, 1, -0.05], { wide: r * 0.62, thick: r * 0.12, off: r * 0.05, arc: [62, 298], skin: () => H });
      buckle(k, 'frame', band[Math.round(band.length * 0.3)], r * 0.62, UP, H);
      k.sides((s) => {
        const N = new Vector3(n.x * s, n.y, n.z), at = new Vector3(e.x * s, e.y, e.z), m = upright(at.clone().addScaledVector(N, r * 0.28), N, r);
        lathe(k.sink('pad'), [[0.8, -0.75], [1.02, -0.55], [1.08, -0.2], [1.0, 0.08], [0.9, 0.1]], m, H, { cols: k.n(24) });
        lathe(k.sink('frame'), [[1.0, 0.02], [1.1, 0.08], [1.12, 0.34], [1.02, 0.44], [0.84, 0.44], [0.82, 0.3]], m, H, { cols: k.n(26) });
        lathe(k.sink('glass'), [[0.86, 0.3], [0.6, 0.42], [0.3, 0.48], [0.001, 0.5]], m, H, { cols: 20 });
        for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU + 0.4, p = new Vector3(Math.sin(q) * 0.94, 0.46, Math.cos(q) * 0.94).applyMatrix4(m); k.bead('frame', p, r * 0.07, H, { rows: 4, cols: 6 }); }
      });
      // the bridge over the root of the beak
      const top = k.flesh.hit(new Vector3(0, e.y - r * 0.2, e.z), [0, 1, 0.9]) ?? new Vector3(0, e.y + r * 0.6, e.z + r), side = e.clone().addScaledVector(n, r * 0.4).add(new Vector3(-n.z, 0, n.x).multiplyScalar(r * 0.98));
      k.cord('frame', [side, new Vector3(side.x * 0.5, Math.max(top.y, e.y) + r * 0.2, Math.max(top.z, side.z) + r * 0.05), new Vector3(0, Math.max(top.y, e.y) + r * 0.26, Math.max(top.z, side.z) + r * 0.08), new Vector3(-side.x * 0.5, Math.max(top.y, e.y) + r * 0.2, Math.max(top.z, side.z) + r * 0.05), new Vector3(-side.x, side.y, side.z)], r * 0.085, H, { cols: 6 });
    },
  },
  { id: 'eagle-scarf', label: 'Woollen scarf', slot: 'neck', about: 'Knitted in stripes, twice round and knotted: it is cold up there.', for: KIN, channels: { yarn: { kind: 'knit', color: '#2f6f8f' }, stripe: { kind: 'knit', color: '#f1e3c6' } }, build: scarf },
  {
    id: 'eagle-satchel', label: 'Courier\'s pack', slot: 'back', about: 'A leather pack with two buckles and a blanket roll, on a harness that leaves the wings alone.', for: KIN,
    channels: { bag: { kind: 'leather', color: '#8a5a34' }, flap: { kind: 'leather', color: '#6d4327' }, roll: { kind: 'stripe', color: '#4f7a5b' }, strap: { kind: 'leather', color: '#4a2f22' }, metal: { kind: 'metal', color: '#d0a04a' } },
    build(k) {
      const T = trunk(k), g = k.need('girth').r, S = k.on('Chest'), o = v3(T(0, 0, 0)), up = v3(T(0, 1, 0)).sub(o), fw = v3(T(0, 0, 1)).sub(o), z0 = 0.1, top = k.flesh.hit(T(0, 0, z0), up, 0.4, true) ?? v3(T(0, 0.1, z0)), a = g * 0.4, b = g * 0.42, d = g * 0.24;
      const m = new Matrix4().makeBasis(X, up, fw).setPosition(top.clone().addScaledVector(up, d * 0.72)), P = (x: number, y: number, z: number) => new Vector3(x * a, y * d, z * b).applyMatrix4(m);
      press(k, (p) => { const q = p.clone().sub(top); return Math.min(a * 1.1 - Math.abs(q.x), b * 1.15 - Math.abs(q.dot(fw)), 0.05 - Math.abs(q.dot(up))); }, ['body', 'hackle', 'ruff']);
      bale(k, 'bag', m, [a, d, b], S, 0.5, (p) => { p.x *= 1 + 0.08 * (1 - p.z); });
      // the flap: over the head's end and down the outside, its corners round
      const fl = [P(0, 0.1, 1.06), P(0, 0.75, 1.03), P(0, 1.06, 0.72), P(0, 1.1, 0.2), P(0, 1.1, -0.3), P(0, 1.06, -0.52)], nn = [fw, fw.clone().add(up).normalize(), up, up, up, up];
      ribbonOn(k, 'flap', fl, nn, a * 2.02, d * 0.1, () => S);
      k.cord('strap', [-1, -0.6, 0, 0.6, 1].map((x) => P(x, 1.13, -0.52 - 0.06 * (1 - x * x))), d * 0.07, S, { cols: 6 });
      for (const s of [1, -1]) {
        ribbonOn(k, 'strap', [P(s * 0.52, 1.17, 0.5), P(s * 0.52, 1.21, 0), P(s * 0.52, 1.2, -0.5), P(s * 0.52, 1.12, -0.78), P(s * 0.52, 0.75, -1.0)], [up, up, up, up, fw.clone().negate().add(up).normalize()], a * 0.24, d * 0.09, () => S);
        buckle(k, 'metal', { p: P(s * 0.52, 1.32, -0.36), n: up }, a * 0.36, fw, S);
      }
      // the blanket, rolled, behind the neck
      const R = d * 0.52, c = (x: number) => P(x, 0.62, 1.12).addScaledVector(fw, R);
      k.cord('roll', [-1.16, -0.6, 0, 0.6, 1.16].map(c), R, S, { cols: 14 });
      for (const s of [1, -1]) {
        loop(k, 'strap', circle(c(s * 0.55), X, R * 1.05, 14), [R * 0.1, R * 0.26], S);
        k.cord('flap', Array.from({ length: 16 }, (_, i) => { const q = i * 0.85, r = R * (0.92 - i * 0.055); return c(s * 1.17).addScaledVector(up, Math.cos(q) * r).addScaledVector(fw, Math.sin(q) * r).addScaledVector(X, s * R * 0.03); }), R * 0.055, S, { cols: 5 });
      }
      harness(k, 'strap', 'metal', [P(0.8, -0.35, 0.95), P(0.85, -0.45, -0.8)], g * 0.13);
    },
  },
  {
    id: 'eagle-jesses', label: 'Jesses and bells', slot: 'feet', about: 'An anklet on each leg, two thongs and a round bell, so that it can be found again in a wood.',
    channels: { cuff: { kind: 'leather', color: '#8a4a2c' }, thong: { kind: 'leather', color: '#5a3322' }, bell: { kind: 'metal', color: '#d9b04a' }, dark: { kind: 'metal', color: '#4a3a1c' } },
    build(k) {
      k.sides((s, side) => {
        const { p, up, r } = shankOf(k, side, 0.52), F = k.on(side + 'Foot'), q = (r / 0.022) * 1.3;
        flatLeg(k, p, 0.045 * q);
        const ring = k.strap('cuff', p, up, { wide: 0.03 * q, thick: 0.005 * q, off: 0.001, limbs: true, cols: 20, skin: () => F }), back = ring[Math.round(ring.length / 2)], out = ring[Math.round(ring.length * (s > 0 ? 0.25 : 0.75))];
        for (const e of [1, -1]) k.strap('thong', p.clone().addScaledVector(up, e * 0.0135 * q), up, { wide: 0.0042 * q, thick: 0.0068 * q, off: 0.001, limbs: true, round: true, cols: 20, skin: () => F });
        buckle(k, 'bell', ring[Math.round(ring.length * (s > 0 ? 0.08 : 0.92))], 0.016 * q, up, F);
        k.cord('thong', [out.p, out.p.clone().addScaledVector(out.n, 0.006 * q).add(new Vector3(0, 0.002, 0.004)), p.clone().addScaledVector(up, 0.012 * q).add(new Vector3(s * (r + 0.02 * q), 0, r * 0.6))], 0.0028 * q, F);
        // the thongs hang from the back of the anklet and curl on the way down
        const b = back.p, y0 = Math.max(0.012, b.y - 0.09), L = b.y - y0;
        for (const e of [1, -1]) {
          const c = [b, b.clone().add(new Vector3(e * 0.006 * q, -L * 0.2, -0.02 * q)), b.clone().add(new Vector3(e * 0.01 * q, -L * 0.62, -0.03 * q)), b.clone().add(new Vector3(e * 0.016 * q, -L * 0.96, -0.052 * q))];
          ribbonOn(k, 'thong', c, c.map(() => new Vector3(e * 0.4, 0.2, -1).normalize()), 0.0105 * q, 0.0025 * q, () => F);
        }
        k.bead('thong', b, 0.006 * q, F, { rows: 5, cols: 8 });
        // a bell in its own loop above it, with a slit and a clapper's eyes
        const at = p.clone().addScaledVector(up, 0.004 * q).add(new Vector3(s * (r + 0.02 * q), -0.012 * q, r * 0.6)), R = 0.0155 * q;
        k.bead('bell', at, R, F, { rows: 10, cols: 16 });
        loop(k, 'bell', circle(at, UP, R * 1.02), R * 0.09, F);
        const N = new Vector3(s * 0.8, 0, 0.6), x = new Vector3(0, 1, 0).cross(N);
        k.cord('dark', [-1, -0.4, 0.4, 1].map((f) => at.clone().addScaledVector(N, R * (0.99 - 0.36 * f * f)).addScaledVector(x, R * 0.72 * f).add(new Vector3(0, -R * 0.42, 0)).sub(at).normalize().multiplyScalar(R * 0.99).add(at)), R * 0.1, F, { cols: 5 });
        for (const f of [-0.78, 0.78]) k.bead('dark', at.clone().add(new Vector3(0, -R * 0.42, 0)).addScaledVector(N, R * 0.62).addScaledVector(x, R * f).sub(at).normalize().multiplyScalar(R * 0.99).add(at), R * 0.17, F, { rows: 4, cols: 7 });
      });
    },
  },
  {
    id: 'eagle-tube', label: 'Message tube', slot: 'feet', about: 'A brass case on the left leg with a letter rolled up in it, sealed with red wax.', for: KIN,
    channels: { brass: { kind: 'metal', color: '#d0a04a' }, cap: { kind: 'leather', color: '#7a2c26' }, strap: { kind: 'leather', color: '#4a2f22' }, paper: { kind: 'cloth', color: '#f2e7cc' }, wax: { kind: 'plastic', color: '#b3231f' } },
    build(k) {
      const { p, up, r } = shankOf(k, 'Left', 0.42), F = k.on('LeftFoot'), q = clamp(r / 0.016, 0.7, 1.6), R = 0.0145 * q, L = 0.036 * q, at = p.clone().add(new Vector3(r + R * 1.08, 0, 0.002)), m = upright(at, up);
      flatLeg(k, p, 0.05 * q);
      lathe(k.sink('brass'), [[0.001, -L], [R * 0.8, -L], [R, -L * 0.94], [R, L * 0.9], [R * 0.82, L * 0.94], [R * 0.8, L * 0.8], [0.001, L * 0.8]], m, F, { cols: 18 });
      for (const y of [-0.62, 0.62]) loop(k, 'brass', circle(at.clone().addScaledVector(up, y * L), up, R * 1.02), R * 0.11, F);
      lathe(k.sink('cap'), [[R * 1.02, -L * 0.72], [R * 1.12, -L * 0.78], [R * 1.1, -L * 1.04], [R * 0.7, -L * 1.16], [0.001, -L * 1.18]].reverse() as [number, number][], m, F, { cols: 18 });
      // the letter: a roll with its end free
      lathe(k.sink('paper'), [[R * 0.62, L * 0.4], [R * 0.64, L * 1.52], [R * 0.5, L * 1.53], [R * 0.48, L * 1.0], [0.001, L]], m, F, { cols: 16 });
      k.cord('paper', Array.from({ length: 11 }, (_, i) => new Vector3(Math.cos(i * 0.8) * R * (0.42 - i * 0.03), L * 1.46, Math.sin(i * 0.8) * R * (0.42 - i * 0.03)).applyMatrix4(m)), [L * 0.05, R * 0.05], F, { cols: 5 });
      const w = new Vector3(R * 0.62, L * 1.24, R * 0.2).applyMatrix4(m);
      k.bead('wax', w, [R * 0.3, R * 0.3, R * 0.14], F, { rows: 6, cols: 11, turn: facing(new Vector3(1, 0, 0.32).normalize()), warp: (e) => { const a = Math.atan2(e.y, e.x); e.x *= 1 + 0.12 * Math.sin(a * 5); e.y *= 1 + 0.12 * Math.sin(a * 5); } });
      // two straps round the leg and the case
      for (const y of [-0.28, 0.28]) {
        const c = p.clone().addScaledVector(up, y * L), M = upright(c, up), a0 = r * 1.12 + 0.0015, x1 = r + R * 1.08, pts: Vector3[] = [];
        for (let i = 0; i <= 10; i++) { const w2 = Math.PI * (0.5 + i / 10); pts.push(new Vector3(-Math.sin(w2 - Math.PI / 2) * a0, 0, Math.cos(w2 - Math.PI / 2) * a0 * 1.12)); }
        for (let i = 0; i <= 10; i++) { const w2 = (Math.PI * i) / 10; pts.push(new Vector3(x1 + Math.sin(w2) * R * 1.1, 0, -Math.cos(w2) * R * 1.1)); }
        loop(k, 'strap', pts.map((e) => e.applyMatrix4(M)), [0.0022 * q, 0.0058 * q], F);
      }
    },
  },
];

registerSpecies({
  id: 'eagle',
  label: 'Eagle',
  about: 'The birds of prey: eagle, falcon, hawk, kite and vulture.',
  group: 'air',
  plan: 'bird',
  scale: 0.78,
  sliders: {
    legs: { label: 'Legs', min: 0.7, max: 1.6 },
    bulk: { label: 'Bulk', min: 0.7, max: 1.35 },
    neck: { label: 'Neck', min: 0.6, max: 1.5 },
    head: { label: 'Head', min: 0.8, max: 1.5 },
    beak: { label: 'Beak', min: 0.6, max: 1.5 },
    brow: { label: 'Brow', min: 0, max: 1.8 },
    stance: { label: 'Stance', min: -20, max: 25, def: 0 },
    wings: { label: 'Wings', min: 0.7, max: 1.35 },
    tail: { label: 'Tail', min: 0.5, max: 1.6 },
    talons: { label: 'Talons', min: 0.6, max: 1.5 },
    fluff: { label: 'Trousers', min: 0.3, max: 1.6 },
  },
  options: {
    build: { label: 'Build', values: ['eagle', 'falcon', 'vulture', 'runner'] },
    head: { label: 'Head', values: ['feathered', 'bare'] },
    crest: { label: 'Crest', values: ['none', 'horns', 'comb', 'plumes', 'nape'] },
    ruff: { label: 'Ruff', values: ['none', 'collar'] },
    wing: { label: 'Wings', values: ['fingers', 'pointed', 'round'] },
    tail: { label: 'Tail', values: ['fan', 'wedge', 'fork', 'streamers'] },
    feet: { label: 'Legs', values: ['bare', 'feathered'] },
    mask: { label: 'Face', values: ['plain', 'stripe', 'moustache', 'brow', 'face'] },
    bands: { label: 'Bars', values: ['none', 'fine', 'broad'] },
    patch: { label: 'White in the wing', values: ['none', 'secondaries', 'shoulder'] },
  },
  patterns: ['plain', 'edged', 'barred', 'streaked', 'banded', 'necklace'],
  colors: {
    coat: '#4c3323', breast: '#54382a', legging: '#5b3e2a', head: '#7a5230', nape: '#b27a3c', throat: '#63412a', edge: '#d9a55c', wing: '#33251c', window: '#a3886a', lining: '#8d6847', tail: '#4a3526', bar: '#2a1e17', tailTip: '#2a1e17', dark: '#2a1d16', light: '#efe7d6', mask: '#2e211b', crest: '#3a3230', ruff: '#f0ead9', skin: '#d8a49a',
    eyes: '#d98a24', cere: '#e8b62f', beak: '#5b5f66', beakTip: '#26262a', mouth: '#a8504c', legs: '#e8b62f', scale: '#a97a1d', claws: '#1f1c1c',
  },
  breeds: {
    golden: { label: 'Golden eagle', about: 'The queen of the mountains, with a mane of gold and trousers down to her toes.', options: { feet: 'feathered', bands: 'broad' }, pattern: 'edged', colors: { edge: '#80573a', tail: '#6b5644' } },
    seaeagle: { label: 'White-headed sea eagle', about: 'A white head, a white tail, and a beak like a hatchet. It lives on fish, and on whoever has caught one.', size: 1.08, body: { beak: 1.18, head: 1.1, bulk: 1.08, talons: 1.1, tail: 0.92 }, options: { tail: 'wedge' }, pattern: 'edged', colors: { coat: '#46332a', breast: '#49352b', legging: '#46332a', head: '#f4efe2', nape: '#f4efe2', throat: '#f4efe2', edge: '#6d5341', wing: '#2f241e', window: '#8d7863', lining: '#75593f', tail: '#f3eee1', tailTip: '#f3eee1', eyes: '#efd25a', cere: '#f0b92e', beak: '#f0b92e', beakTip: '#e2a21f', legs: '#f0b92e' } },
    harpy: { label: 'Harpy', about: 'She of the treetops: two horns of feathers that rise when something displeases her, and talons as long as a bear\'s claws.', size: 1.12, body: { wings: 0.88, tail: 1.3, talons: 1.35, bulk: 1.1, legs: 1.08, head: 1.12, beak: 0.95, fluff: 0.8 }, options: { crest: 'horns', wing: 'round', bands: 'broad' }, pattern: 'banded', colors: { coat: '#3c4047', breast: '#f0ece2', legging: '#efeae0', head: '#a4a7aa', nape: '#a4a7aa', throat: '#a4a7aa', edge: '#6a6f78', wing: '#2b2e35', window: '#b9b6ae', lining: '#e2ddd2', tail: '#a9a69e', bar: '#23252b', tailTip: '#d8d4ca', dark: '#26282e', ruff: '#2b2e35', crest: '#4a4d54', eyes: '#c9b37a', cere: '#4d5157', beak: '#3b3e44', beakTip: '#1d1e22', legs: '#e6bb45', claws: '#17161a' } },
    falcon: { label: 'Falcon', about: 'The fastest thing alive, in a slate-blue coat with a black moustache.', size: 0.58, body: { head: 1.08, beak: 0.86, stance: 6, wings: 1.06, bulk: 1.05 }, options: { build: 'falcon', wing: 'pointed', mask: 'moustache', bands: 'fine' }, pattern: 'barred', colors: { coat: '#5b6a7c', breast: '#f1e6d2', legging: '#f1e6d2', head: '#f3e9d7', nape: '#3b4553', throat: '#f4ebda', edge: '#8494a5', wing: '#3f4a58', window: '#7f8a94', lining: '#e6dcc8', tail: '#8b98a5', bar: '#36404d', tailTip: '#e9e0cf', dark: '#3b3f49', mask: '#2f3743', eyes: '#3a2318', cere: '#f0c238', beak: '#66727f', beakTip: '#22262c', legs: '#f0c238' }, manner: { tempo: 1.15 } },
    hawk: { label: 'Hawk', about: 'Short wings, a long tail and a wild orange eye: made for a chase between the trees.', size: 0.62, body: { wings: 0.82, tail: 1.42, legs: 1.2, bulk: 0.86, head: 1.0, beak: 0.72, fluff: 0.62, brow: 1.2, talons: 0.92 }, options: { wing: 'round', mask: 'brow', bands: 'broad' }, pattern: 'barred', colors: { coat: '#6d737c', breast: '#efe9dd', legging: '#efe9dd', head: '#575d67', nape: '#5f656f', throat: '#ece5d8', edge: '#8b9199', wing: '#4d535c', window: '#a5a49d', lining: '#e3ddd0', tail: '#8d9198', bar: '#3a3e46', tailTip: '#e6e2d8', dark: '#6b625a', mask: '#33373f', eyes: '#e8641e', cere: '#dcc648', beak: '#4a4f57', beakTip: '#212327', legs: '#ecc63c' }, manner: { tempo: 1.15 } },
    osprey: { label: 'Osprey', about: 'The fisherman: white below, a dark stripe through a yellow eye, and rough grey feet that no fish slips out of.', size: 0.72, body: { wings: 1.18, bulk: 0.88, head: 0.98, tail: 0.86, legs: 1.08, fluff: 0.55, brow: 0.5, beak: 0.92 }, options: { mask: 'stripe', crest: 'nape', bands: 'fine' }, pattern: 'necklace', colors: { coat: '#54402f', breast: '#f5f0e4', legging: '#f5f0e4', head: '#f6f1e6', nape: '#e9dfcc', throat: '#f6f1e6', edge: '#8a7058', wing: '#3e3026', window: '#c9bca6', lining: '#efe8d9', tail: '#8a7763', bar: '#4b3a2d', tailTip: '#d9cdb8', dark: '#6b4c33', mask: '#3f2d21', crest: '#d8c6a8', eyes: '#f1cf3d', cere: '#6f7c86', beak: '#3a3d42', beakTip: '#1c1d20', legs: '#b7bfb4', scale: '#7a8478', claws: '#19181a' } },
    kite: { label: 'Red kite', about: 'Long, light and rusty, with a forked tail that never stops steering.', size: 0.72, body: { wings: 1.14, tail: 1.5, bulk: 0.78, head: 0.88, legs: 0.86, beak: 0.8, talons: 0.8, fluff: 0.8 }, options: { tail: 'fork' }, pattern: 'streaked', colors: { coat: '#6b3f28', breast: '#a8542c', legging: '#b9683a', head: '#d6cfc3', nape: '#c9b8a2', throat: '#dcd5c9', edge: '#c08a57', wing: '#2b2320', window: '#f4eee2', lining: '#b96a3e', tail: '#c0622f', tailTip: '#8e4522', dark: '#3a241a', eyes: '#eddc9a', cere: '#edc23b', beak: '#5a5147', beakTip: '#25211e', legs: '#edc23b' } },
    vulture: { label: 'Vulture', about: 'A bald head on a long neck, a collar of down and all the time in the world.', size: 1.18, options: { build: 'vulture', head: 'bare', ruff: 'collar' }, body: { fluff: 0.9, talons: 0.9 }, pattern: 'edged', colors: { coat: '#a47c52', breast: '#b48c62', legging: '#a67e55', edge: '#cda97c', wing: '#3a2e26', window: '#7d6a58', lining: '#dcbb90', tail: '#33291f', tailTip: '#33291f', ruff: '#f0e6d0', skin: '#c9b8b0', light: '#efe9dd', eyes: '#c59244', cere: '#6d7178', beak: '#8d8a7a', beakTip: '#3e3c38', legs: '#8f8f88', scale: '#5c5c57' }, manner: { neck: -6 } },
    condor: { label: 'Condor', about: 'The widest wings on land, black as a priest, with a white fur collar and a comb.', size: 1.36, options: { build: 'vulture', head: 'bare', ruff: 'collar', crest: 'comb', patch: 'secondaries' }, body: { neck: 0.78, wings: 1.16, bulk: 1.12, talons: 0.8, tail: 1.05, head: 1.06 }, colors: { coat: '#26262b', breast: '#29292e', legging: '#26262b', edge: '#4a4a52', wing: '#1d1d22', window: '#5a5a64', lining: '#ece8dd', tail: '#1f1f24', tailTip: '#1f1f24', ruff: '#f6f3ea', skin: '#c08078', light: '#ece9e0', eyes: '#a8622c', cere: '#5a4a48', beak: '#e6dcc2', beakTip: '#cfc09c', legs: '#6b6664', scale: '#3c3937' } },
    secretary: { label: 'Secretary bird', about: 'An eagle that would rather walk: long legs, black breeches, and quills behind its ears. Snakes do not like it.', size: 1.5, options: { build: 'runner', crest: 'plumes', tail: 'streamers', mask: 'face' }, body: { fluff: 0.7, talons: 1 }, colors: { coat: '#a9adb1', breast: '#d5d3cd', legging: '#26262b', head: '#c9cacb', nape: '#b9bcbf', throat: '#dcdad4', edge: '#cfd1d2', wing: '#26262b', window: '#3a3a40', lining: '#dedbd3', tail: '#b0b3b6', tailTip: '#25252a', crest: '#25252a', skin: '#ea7a2c', eyes: '#6b4420', cere: '#c7b8a4', beak: '#8e959b', beakTip: '#4b5157', legs: '#dba79a', scale: '#a8695c' } },
  },
  fur: null,
  channels: { ...BIRD_CHANNELS, cere: { kind: 'skin', color: 'cere' }, comb: { kind: 'skin', color: 'skin' } },
  manner: { tail: 0 },
  gaits: { walk: { stride: 1.05, time: 1.35, lift: 0.26, down: 0.64, curl: 42, tip: 22 }, trot: { stride: 1.9, time: 0.8, lift: 0.32 }, bound: { stride: 1.9, time: 0.7, lift: 0.34 } },

  clips: CLIPS,
  wear: WEAR,

  skeleton(t) {
    const j = jointsOf(t), s = bird(j, BUILDS[t.options.build].ways, 1), h = headOf(t), [hy, hz] = j.head;
    if (t.options.crest !== 'none') { s.bone('Crest', 'Head', [0, hy + 0.05 * h, hz - 0.02 * h]); dangle(s, { Crest: 0.4 }); }
    return s;
  },

  flesh(k) {
    const f = k.flesh, w = k.b('bulk'), t = k.traits, hs = headOf(t), T = trunk(k), h = k.local('Head', hs), kind = k.opt('build'), tl = k.j('Tail1'), necks = k.skel.roles.neck, n = necks.map((b) => k.j(b)), br = k.b('brow');
    f.cell = 0.0135;
    const big = kind === 'falcon' ? 0.95 : kind === 'runner' ? 0.86 : 1.02, G = (x: number, u: number, d: number): [number, number, number] => [x * w * big, u * big, d * (0.35 + 0.65 * w) * big], b1 = kind === 'vulture' ? 1.12 : 1;
    f.tube({ part: 'trunk', bones: ['Chest', 'Body', 'Hips'], k: 0.05, keys: [
      { p: T(0, 0.012, 0.25), r: G(0.088, 0.075, 0.09) },
      { p: T(0, -0.006, 0.16), r: G(0.142, 0.112 * b1, 0.15) },
      { p: T(0, -0.02, 0.03), r: G(0.155, 0.112 * b1, 0.158) },
      { p: T(0, -0.02, -0.11), r: G(0.134, 0.095, 0.16) },
      { p: [0, tl[1] + 0.006, tl[2] + 0.012], r: [0.056, 0.046] },
    ] });
    // two slabs of flight muscle with the keel between them, and the shoulders over the back
    f.both(() => f.ball({ part: 'trunk', bone: 'Chest', at: T(0.058 * w, -0.07 * big, 0.12), r: [0.076 * w * big, 0.08 * big, 0.13 * big], k: 0.06 }));
    // the belly goes down between the legs in one line with the breast
    f.ball({ part: 'trunk', bone: 'Body', at: T(0, -0.092 * big, -0.01), r: [0.112 * w * big, 0.095 * big, 0.185 * big], k: 0.06 });
    f.both(() => f.ball({ part: 'trunk', bone: 'Chest', at: T(0.075 * w, 0.055 * big * b1, 0.13), r: [0.06 * w, 0.055 * b1, 0.1], k: 0.05 }));
    if (kind === 'vulture') {
      // the bare neck comes out of the hump low down; its folds
      f.tube({ part: 'neck', bones: ['Chest', ...necks, 'Head'], k: 0.035, keys: [{ p: [0, n[0][1] - 0.02, n[0][2] - 0.02], r: 0.085 }, { p: n[1], r: 0.052 }, { p: n[2], r: 0.042 }, { p: n[3], r: 0.04 }, { p: h(0, 0.008, 0.0), r: 0.042 * hs }] });
      f.ball({ part: 'head', bone: 'Head', at: h(0, 0.02, 0.05), r: [0.05 * hs, 0.05 * hs, 0.082 * hs], k: 0.035 * hs });
      f.ball({ part: 'head', bone: 'Head', at: h(0, 0.006, 0.112), r: [0.034 * hs, 0.037 * hs, 0.05 * hs], k: 0.03 * hs });
      f.both(() => f.tube({ part: 'brow', bones: ['Head'], k: 0.012 * hs, keys: [{ p: h(0.036, 0.05, 0.122), r: 0.008 * hs * br }, { p: h(0.05, 0.055, 0.088), r: 0.0115 * hs * br }, { p: h(0.047, 0.045, 0.045), r: 0.007 * hs * br }].map((q) => ({ ...q, r: Math.max(q.r, 0.003) })) }));
    } else {
      const thick = kind === 'runner' ? 0.72 : 1, top = n.length - 1;
      f.tube({ part: 'neck', bones: ['Chest', ...necks, 'Head'], k: 0.05, keys: [
        { p: [0, n[0][1] - 0.045, n[0][2] - 0.02], r: [0.122 * w * thick, 0.112] },
        ...n.slice(1).map((q, i) => ({ p: q, r: lerp(0.1, 0.078 * hs, top > 1 ? i / (top - 1) : 0.5) * thick })),
        { p: h(0, 0.006, 0.0), r: 0.07 * hs * lerp(1, thick, 0.4) },
      ] });
      // a flat crown over a deep skull, cheeks, and the brow that hangs over the eye
      const round = kind === 'falcon' ? 1 : 0;
      f.ball({ part: 'head', bone: 'Head', at: h(0, 0.026 + 0.006 * round, 0.03), r: [0.064 * hs, (0.054 + 0.006 * round) * hs, (0.082 - 0.006 * round) * hs], k: 0.035 * hs });
      f.ball({ part: 'head', bone: 'Head', at: h(0, 0.012, 0.084), r: [0.038 * hs, 0.042 * hs, 0.042 * hs], k: 0.03 * hs });
      f.both(() => f.ball({ part: 'head', bone: 'Head', at: h(0.032, 0.0, 0.04), r: [0.034 * hs, 0.032 * hs, 0.05 * hs], k: 0.03 * hs }));
      f.both(() => f.tube({ part: 'brow', bones: ['Head'], k: 0.013 * hs, keys: [{ p: h(0.034, 0.056, 0.108), r: 0.0085 * hs }, { p: h(0.056, 0.066, 0.078), r: 0.0125 * hs }, { p: h(0.058, 0.06, 0.03), r: 0.008 * hs }].map(({ p, r }) => ({ p, r: Math.max(0.003, r * br) as number })) }));
    }
    legs(k, { thigh: [0.085 * (0.5 + 0.5 * w), 0.105], drum: [0.052, 0.06], shank: kind === 'falcon' ? 0.0175 : kind === 'runner' ? 0.0165 : 0.0215, toe: 0.0185 * (0.45 + 0.55 * k.b('talons')) * (kind === 'falcon' ? 0.86 : kind === 'runner' ? 0.8 : 1), boots: 0 });
    f.finer('y', h(0, -0.045, 0)[1], h(0, 0.1, 0)[1], 1.7);
  },

  paint(p, c, t) {
    if (p.part === 'shank' || p.part === 'toe') { if (!p.on && !(t.options.feet === 'feathered' && p.part === 'shank')) return scales(p, c.legs, c.scale, 0.02); if (!barb(p)) return void p.set(c.legging).tone(0.85); }
    const b = barb(p);
    if (b) return plume(p, b, c, t);
    if (p.on === 'lid') return face(p, c, t);
    if (p.part === 'head' || p.part === 'brow') return face(p, c, t);
    if (p.part === 'neck') return t.options.head === 'bare' ? face(p, c, t) : void collarOf(p, c).tone(0.9);
    p.set(p.part === 'thigh' ? c.legging : lying(t, p.y, p.z)[0] < -0.012 ? c.breast : c.coat).tone(0.85);
  },

  parts(k) {
    const t = k.traits, hs = headOf(t), h = k.local('Head', hs), T = trunk(k), kind = k.opt('build'), tip = birdOf(k.skel).beak, fl = k.b('fluff'), wl = k.b('wings'), tl = k.b('tail'), necks = k.skel.roles.neck.map((b) => k.j(b)), bare = k.opt('head') === 'bare', eye = k.j('LeftEye'), falcon = kind === 'falcon', vult = kind === 'vulture';
    k.eye({ at: eye, r: (vult ? 0.0165 : falcon ? 0.0215 : 0.0205) * hs, dir: [1, 0.02, 0.72], iris: falcon ? 0.94 : 0.88, pupil: falcon ? 0.6 : 0.4, lid: vult ? 22 : 20, slant: vult ? -6 : -16, rim: 0.32 });
    const at = vult ? h(0, 0.0, 0.145) : h(0, 0.004, 0.108), bl = tip[2] - at[2];
    hooked(k, { at, len: bl, wide: (vult ? 0.027 : 0.0285) * hs, high: (vult ? 0.036 : falcon ? 0.034 : 0.041) * hs, low: 0.019 * hs, hook: (at[1] - tip[1]) / bl, arch: vult ? 1.05 : 1.15, cere: vult ? 0.4 : 0.3, tip: falcon ? 0.55 : 0.66, gape: (vult ? 0.035 : falcon ? 0.024 : 0.044) * hs });
    // the coat in its rows
    const line = [T(0, 0, 0.3), T(0, -0.01, 0.2), T(0, -0.02, 0.05), T(0, -0.01, -0.09), T(0, 0, -0.17), k.j('Tail1')];
    plumage(k, { line, gap: 0.05, len: 0.105, wide: 0.036, rise: 0.13, where: ({ part, s }) => (part === 'head' || part === 'brow' || (bare && part === 'neck') ? 0 : lerp(0.85, 1.05, s)) });
    if (!bare) plumage(k, { kind: 'hackle', line: [h(0, 0.002, 0.024), h(0, 0.0, -0.01), ...[...necks].reverse(), T(0, 0.02, 0.21)], gap: 0.0285, len: 0.115, wide: 0.0165, tip: 0.65, rise: 0.09, fine: 4, lift: 0.008, way: (_p, q) => new Vector3(q.x * 0.4, -1, -0.5 - 0.5 * q.y), where: ({ p, n: q, s, part }) => (part === 'brow' || (part === 'head' && (q.z > 0.1 || s < 0.12) && p.y > h(0, -0.02, 0)[1]) ? 0 : (0.6 + 0.55 * s) * (q.z > 0.4 ? 1 - 0.3 * s : 1)) });
    // short ones over the back of the head, that lie smooth up to the eye
    if (!bare) tufts(k, 'head', (q) => { const z = (q.z - h(0, 0, 0)[2]) / hs, y = (q.y - h(0, 0, 0)[1]) / hs; return (q.part === 'head' || q.part === 'neck') && z < 0.05 && y > (falcon ? 0.014 : -0.03) && Math.hypot(q.z - eye[2], q.y - eye[1]) > 0.045 * hs ? lerp(1, 0.6, clamp(z / 0.05, 0, 1)) : 0; }, { gap: 0.0215, len: 0.05, wide: 0.0145, tip: 0.45, rise: 0.1, way: (_p, q) => [q.x * 0.1, -0.35 - 0.5 * Math.max(0, -q.y), -1] });
    // trousers
    tufts(k, 'fluff', (q) => (q.part === 'thigh' ? (q.s > 0.88 ? 0.8 : 1.05) : 0), { gap: 0.034, len: 0.115 * fl, wide: 0.026, rise: 0.2, way: (_p, q) => [q.x * 0.2, -1, -0.32] });
    if (k.opt('feet') === 'feathered') tufts(k, 'fluff', (q) => (q.part === 'shank' && q.y > 0.045 ? 1 : 0), { gap: 0.0165, len: 0.052, wide: 0.0135, rise: 0.22, way: (_p, q) => [q.x * 0.3, -1, -0.12] });
    const kindW = k.opt('wing'), long = ({ fingers: [0.35, 0.42, 0.42, 0.5, 0.45], pointed: [0.25, 0.27, 0.31, 0.45, 0.5], round: [0.33, 0.4, 0.4, 0.42, 0.32] } as const)[kindW as 'fingers'];
    wing(k, { primaries: 10, secondaries: vult ? 15 : 12, long: long.map((l) => l * wl * (vult ? 1.08 : 1)) as unknown as [number, number, number, number, number], wide: kindW === 'pointed' ? 0.031 : 0.0365, off: 0.012, thick: 0.022, tip: kindW === 'pointed' ? 0.7 : 0.3, notch: kindW === 'fingers' ? 0.48 : kindW === 'round' ? 0.66 : undefined, coverts: 3, camber: 0.07 });
    underwing(k, 1.45);
    const tk = k.opt('tail'), tw = 0.34 * tl;
    tailFan(k, { n: 12, len: tk === 'wedge' ? (m) => tw * (1.06 - 0.38 * m) : tk === 'fork' ? (m) => tw * (0.92 + 0.62 * m * m) : tk === 'streamers' ? (m) => tw * (0.9 - 0.1 * m) : (m) => tw * (1 - 0.08 * m * m), wide: 0.034, open: tk === 'fork' ? 15 : 17, tent: 8, fine: 2, coverts: 2, tip: 0.05 });
    claws(k, 0.058 * k.b('talons') * (falcon ? 0.8 : kind === 'runner' ? 0.45 : vult ? 0.6 : 1), 0.0115 * (falcon ? 0.8 : 1), 1);
    topknot(k, h, hs);
    if (k.opt('ruff') === 'collar') collar(k);
    if (tk === 'streamers') streamers(k, tl);
    places(k);
  },
  fine: (_x, y, _z, k) => (y > k.j('Head')[1] - 0.06 ? 2.4 : y < 0.2 ? 1.4 : 1),
});
