import { Matrix4, Vector3 } from 'three';
import { sweep } from '../../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { lathe, sheet } from '../../core/prims';
import { barb, beak, bird, birdOf, BirdJoints, BIRD_CHANNELS, bow, chestOf, claws, cloth, hem, legs, neckLength, neckTo, places, scales, scallops, shapedBird, tailFan, trunk, webs } from '../birds';
import { alive, BIRD, carried, dangling, darts, over, toes, wings } from '../clips/bird';
import { curve, Kit, v3 } from '../kit';
import { cells, cloud, edge, noise, RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, ring, submerged, wave } from '../pose';
import type { V3 } from '../skel';
import { AnimalClip, ClipContext, ClipKind, registerSpecies, Traits, WearDef } from '../types';
// (and with it all that a duck has for both of them)
import { cloth_, felt, hatOn, hoop, knit, leather, metal, neckRing, straw, under } from './duck';

// ---- how it is put together ------------------------------------------------------------------------------------------------------------------------
/** An emperor as he stands: a barrel on two feet, the knees somewhere inside it. The flipper hangs, and is a paddle, not a fan. */
const JOINTS: BirdJoints = {
  body: [0.42, -0.012], hips: [0.25, -0.034], chest: [0.6, 0.012],
  neck: [[0.735, 0.022], [0.805, 0.024]], head: [0.868, 0.028], jaw: [0.876, 0.066], beak: [0.866, 0.2],
  eye: [0.047, 0.906, 0.072],
  tail: [[0.125, -0.125], [0.035, -0.235]],
  leg: { x: 0.082, foot: 0.092, hip: [0.215, -0.005], knee: [0.165, 0.045], hock: [0.078, -0.035], ball: [0.022, 0.03] },
  toes: { In: [0.12, -27], Mid: [0.142, 1], Out: [0.126, 29], Back: [0.028, 170] },
  wing: { x: [0.14, 0.196, 0.215, 0.226], shoulder: [0.665, -0.004], elbow: [0.525, -0.016], wrist: [0.435, -0.02], tip: [0.3, -0.026], lie: [0, 0, 0, 0, 0] },
};
/** The trunk in its own frame, from the shoulders to the feet: [along, the axis' way to the back, half width, back, belly]. */
const TRUNK: [number, number, number, number, number][] = [[0.285, 0.004, 0.1, 0.078, 0.082], [0.195, -0.002, 0.141, 0.106, 0.128], [0.07, -0.006, 0.168, 0.116, 0.166], [-0.08, -0.01, 0.186, 0.122, 0.194], [-0.205, -0.008, 0.178, 0.124, 0.178], [-0.298, 0.004, 0.134, 0.106, 0.118]];
const FLUFF: typeof TRUNK = [[0.27, 0.002, 0.108, 0.086, 0.09], [0.16, -0.002, 0.15, 0.112, 0.13], [0.02, -0.006, 0.178, 0.13, 0.162], [-0.12, -0.012, 0.19, 0.134, 0.178], [-0.22, -0.01, 0.182, 0.13, 0.166], [-0.3, 0.004, 0.142, 0.112, 0.122]];
const chick = (t: Traits): boolean => t.options.age === 'chick';
/** How big the head is against the modelled one. */
const headOf = (t: Traits): number => (chick(t) ? 1.34 : 1.2) * t.body.head * (1 + 0.2 * t.toon);
interface Bill { len: number; wide: number; high: number; low: number; hook: number; bend: number; full: number; tip: number }
const BILLS: Record<string, Bill> = {
  slim: { len: 0.112, wide: 0.0165, high: 0.0135, low: 0.0105, hook: 0.05, bend: 0.17, full: 0.7, tip: 1 },
  stub: { len: 0.07, wide: 0.0185, high: 0.0185, low: 0.0135, hook: 0.1, bend: 0.04, full: 0.62, tip: 1 },
  stout: { len: 0.082, wide: 0.024, high: 0.0265, low: 0.0205, hook: 0.12, bend: 0.03, full: 0.6, tip: 1 },
  hook: { len: 0.086, wide: 0.0185, high: 0.0205, low: 0.0165, hook: 0.17, bend: 0.02, full: 0.56, tip: 0.72 },
};
/** Its bill in its own size: where it leaves the face, and how long and thick it is. */
function billOf(t: Traits): Bill & { at: V3 } {
  const b = BILLS[t.options.bill] ?? BILLS.slim, hs = headOf(t), j = JOINTS, q = hs * t.body.bill, h0 = jointsOf(t).head;
  return { ...b, len: b.len * q, wide: b.wide * hs * (0.5 + 0.5 * t.body.bill), high: b.high * hs * (0.5 + 0.5 * t.body.bill), low: b.low * hs * (0.5 + 0.5 * t.body.bill), at: [0, h0[0] + (0.888 - j.head[0]) * hs, h0[1] + (0.095 - j.head[1]) * hs] };
}
const MADE = new WeakMap<Traits, BirdJoints>();
function jointsOf(t: Traits): BirdJoints {
  let j = MADE.get(t);
  if (!j) {
    const b = t.body;
    j = shapedBird(chick(t) ? { ...JOINTS, neck: [[0.7, 0.02], [0.755, 0.026]], head: [0.812, 0.032], jaw: [0.82, 0.07], beak: [0.81, 0.2], eye: [0.05, 0.852, 0.078] } : JOINTS, { legs: b.legs, neck: b.neck, tail: b.tail, wing: b.flippers, head: headOf(t), wide: 0.12 + 0.88 * b.bulk, stance: b.stance, toes: b.feet, trunk: b.length });
    // (its bill is measured from its head, so that has to be there first)
    MADE.set(t, j);
    const bill = billOf(t);
    j.beak = [bill.at[1] - bill.len * (bill.bend + bill.hook), bill.at[2] + bill.len];
  }
  return j;
}

// ---- its clips -------------------------------------------------------------------------------------------------------------------------------------
const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** A clip of the plan with something more to it. */
const more = (name: string, fn: (p: APose, t: number, u: number, a: ClipContext) => void): AnimalClip => ({ ...BIRD[name], fn: (p, t, u, a) => { BIRD[name].fn(p, t, u, a); fn(p, t, u, a); } });
const level = (a: ClipContext) => a.manner.head ?? 0;
/** The head where the leaning trunk takes it, and over that so many neck lengths `up` along the neck, `ahead` out of the breast and to its `left`. */
function nod(p: APose, a: ClipContext, o: { up?: number; ahead?: number; left?: number }, look: { up?: number; left?: number; tilt?: number; arch?: number } = {}, k = 1): void {
  const s = p.skel, c = chestOf(p, a.L), N = neckLength(s), at = v3(s.j('Head')).add(new Vector3((o.left ?? 0) * N, (o.up ?? 0) * N, (o.ahead ?? 0) * N)).sub(v3(s.j('Chest'))).applyQuaternion(c.q).add(c.at);
  neckTo(p, a.L, at, look, k);
}
/** Both flippers, or one: lifted from the side (90 level), swept back, turned with the leading edge down. */
const flip = (p: APose, raise: number, o: { sweep?: number; pitch?: number; bend?: number } = {}, side?: 'L' | 'R'): void => void wings(p, null, { raise, ...o }, side);
/** Sunk down on its own feet, the head between its shoulders, `k` of the way. Penguins do not sit, they get shorter. */
function hunker(p: APose, a: ClipContext, k: number, look: { up?: number; left?: number; tilt?: number } = {}, head = 1): void {
  p.y -= 0.2 * k;
  p.up -= 5 * k;
  p.z -= 0.05 * k;
  p.leg('*', { out: 0.05 * k, splay: 6 * k });
  nod(p, a, { up: -0.38 * k * head, ahead: 0.04 * k * head }, { up: level(a) + (look.up ?? 0), left: look.left, tilt: look.tilt }, 1);
}
/** Down on its belly, `k` of the way: over the feet, that go out behind. */
function prone(p: APose, a: ClipContext, k: number, o: { up?: number; legs?: number } = {}): void {
  const e = clamp(k, 0, 1), { slope } = birdOf(p.skel);
  bow(p, a.L, (slope - 3) * k);
  p.up += (o.up ?? 0) * e;
  p.lie = smoothstep(0.72, 1, e);
  p.sink = 0.05;
  dangling(p, '*', o.legs ?? smoothstep(0.6, 1, e), [6, -76, -86, -80], 8);
}
/** In the water: the trunk level, `up` degrees nose up, its middle `y` (reference units) over the surface, which is y = 0; the feet out behind for a rudder. */
function awash(p: APose, a: ClipContext, y: number, up: number, kick = 0): void {
  p.through = true;
  p.up += 2 - birdOf(p.skel).slope + up;
  p.y += (y - p.skel.at[0].y) / a.L;
  for (const [id, g] of [['L', 1], ['R', -1]] as const) under(p, a, id, [4, -74 + 0.6 * g * kick, -78 + g * kick, -72 + g * kick]);
  toes(p, { shut: 0.55, grip: 8 });
  p.tail({ up: -32 });
}
/** A stroke of the flippers under water at `u`: both ways give way, the blade turned over in between. */
const row = (p: APose, u: number, much = 1, mid = 74): void => flip(p, mid + 40 * much * Math.cos(TAU * u), { sweep: 16 + 10 * much * wave(u + 0.05), pitch: 24 * much * wave(u), bend: -13 * much * Math.cos(TAU * (u - 0.13)) });
const VOICES: Record<'court' | 'brush' | 'chick', (p: APose, t: number, a: ClipContext) => void> = {
  // the head on the breast, and then up out of it a trumpet that breaks twice
  court(p, t, a) {
    const bowed = hold(t, 0.1, 0.6, 0.85, 1.25), k = hold(t, 0.85, 1.4, 2.5, 3.05), n = hold(t, 1.3, 1.42, 1.72, 1.8) + hold(t, 1.86, 1.94, 2.12, 2.2) + hold(t, 2.26, 2.34, 2.55, 2.75);
    p.up += 5 * k - 5 * bowed;
    p.y += 0.05 * k - 0.05 * bowed;
    nod(p, a, { up: 0.24 * k - 0.16 * bowed, ahead: 0.34 * bowed - 0.06 * k }, { up: level(a) - 62 * bowed + 46 * k + 5 * n, left: 4 * n * wave(t * 5), arch: 0.8 * bowed });
    p.jaw(24 * n + 2 * n * wave(t * 13));
    flip(p, 8 * k + 5 * n, { sweep: 10 * k });
    p.breathe(t * 1.2, 1.2 * n);
    p.blink(Math.max(0.55 * n, 0.8 * bowed, blinks(t, 2.95)));
  },
  // the bill to the sky and the flippers going, and a braying that shakes all of it
  brush(p, t, a) {
    const k = hold(t, 0.05, 0.5, 2.4, 3.0), beatAt = [0.62, 0.92, 1.2, 1.46, 1.7, 1.93], pump = beatAt.reduce((s, b) => s + hold(t, b - 0.08, b, b + 0.07, b + 0.18), 0), long = hold(t, 2.02, 2.12, 2.42, 2.62);
    p.up += 7 * k + 2 * pump;
    p.y += 0.07 * k + 0.04 * pump;
    nod(p, a, { up: 0.2 * k + 0.12 * pump + 0.16 * long, ahead: -0.05 * k }, { up: level(a) + 62 * k + 6 * long, tilt: 5 * k * wave(t * 1.1) });
    p.jaw(17 * pump + 27 * long + 3 * long * wave(t * 12));
    flip(p, 52 * k + 22 * pump * k - 14 * k * wave(t * 3.4), { sweep: 22 * k });
    p.tail({ up: 9 * k, left: 6 * pump });
    p.breathe(t * 3, 1.4 * k);
    p.blink(Math.max(0.6 * long, blinks(t, 2.9)));
  },
  // whistled, over and over, with all of its body behind it
  chick(p, t, a) {
    const n = [0.3, 0.6, 0.9, 1.7, 2.0, 2.3].reduce((s, b) => s + hold(t, b - 0.08, b, b + 0.1, b + 0.2), 0), left = darts(t, [[0, 0], [0.15, 14], [1.35, -20], [2.75, 0]]);
    p.up += 6 * n;
    p.y += 0.06 * n;
    p.roll += 2 * n * wave(t * 1.6);
    nod(p, a, { up: 0.05 + 0.24 * n, ahead: 0.05 * n }, { up: 26 * n, left });
    p.jaw(25 * n);
    flip(p, 16 * n + 6 * n * wave(t * 9), { sweep: 12 * n });
    p.blink(Math.max(0.35 * n, blinks(t, 1.4)));
  },
};

const CLIPS: Record<string, AnimalClip | null> = {
  ...alive({
    Call: clip('Trumpet', 'voice', 3.2, false, (p, t, _u, a) => {
      carried(p, a);
      VOICES[a.options.age === 'chick' ? 'chick' : a.options.bill === 'slim' ? 'court' : 'brush'](p, t, a);
    }, { into: 'Idle' }),

    // (the flippers held off it for the balance, and what the legs are too short for is done by the whole penguin)
    Walk: more('Walk', (p, _t, u) => { p.both('Arm', 0, 0, 13); p.turn('LeftArm', 0, 0, 7 * wave(u + 0.02)).turn('RightArm', 0, 0, 7 * wave(u + 0.02)); }),
    WalkBack: more('WalkBack', (p, _t, u) => { p.both('Arm', 0, 0, 13); p.turn('LeftArm', 0, 0, 5 * wave(u)).turn('RightArm', 0, 0, 5 * wave(u)); }),
    Run: more('Run', (p, _t, u) => { p.up += 3; p.both('Arm', 0, -22, 22 + 7 * wave(u * 2)); }),
    Sneak: more('Sneak', (p) => { p.both('Arm', 0, -10, 8); }),
    Hop: more('Hop', (p, _t, u, a) => { const v = hold(u, 0.3, 0.55, 0.75, 0.98); p.both('Arm', 0, -14 * v, 12 + 26 * v); p.y += 0.04 * v; void a; }),
    Scared: more('Scared', (p) => { p.y += 0.3; }),
    Jump: more('Jump', (p, _t, u) => { p.y += 0.12 * hold(u, 0.02, 0.15, 0.24, 0.4) + 0.12 * hold(u, 0.62, 0.72, 0.84, 0.98); }),
    Happy: more('Happy', (p) => { p.y += 0.04; toes(p, { grip: -9 }); }),
    // (it is a long way down for the bill)
    Peck: { ...BIRD.Peck!, length: 2.4, fn: (p, t, u, a) => BIRD.Peck!.fn(p, t * (1.7 / 2.4), u, a), marks: { peck: 0.47 } },
    Attack: more('Attack', (p, t) => { p.y += 0.16 * hold(t, 0.05, 0.2, 0.3, 0.45); }),

    // ---- rest: it gets shorter, and shuts its eyes
    SitDown: clip('Hunker down', 'rest', 1.4, false, (p, t, _u, a) => {
      carried(p, a);
      const k = keys(t, [[0, 0], [0.75, 1.06], [1.0, 1], [1.4, 1]]), w = hold(t, 0.55, 0.65, 1.0, 1.25);
      p.roll += 3.5 * w * wave(t * 2.8);
      hunker(p, a, k);
      flip(p, 11 * hold(t, 0.1, 0.4, 0.6, 1.1));
      p.tail({ left: 8 * w * wave(t * 2.8 - 0.2) });
      p.blink(blinks(t, 0.9));
    }, { into: 'Sit' }),
    Sit: clip('Stand hunkered', 'rest', 6, true, (p, t, u, a) => {
      carried(p, a);
      const left = darts(t, [[0, 0], [0.8, 20], [2, 28], [3, -20], [4.4, -5], [5.4, 0]]), tilt = darts(t, [[0, 0], [2, 9], [3, -7], [4.4, 0]]), w = hold(t, 3.5, 3.6, 3.9, 4.1);
      p.roll += 1.4 * w * wave(t * 4);
      hunker(p, a, 1, { left, tilt });
      p.breathe(u * 3, 1.3);
      flip(p, wave(u * 3) + 6 * w);
      p.blink(Math.max(blinks(t, 0.82, 3.02, 5.42), 0.85 * hold(t, 4.5, 4.75, 5, 5.3)));
    }),
    StandUp: clip('Draw itself up', 'rest', 1.1, false, (p, t, _u, a) => {
      carried(p, a);
      const k = keys(t, [[0, 1], [0.12, 1.05], [0.6, -0.16], [0.85, 0]]);
      hunker(p, a, k);
      flip(p, 12 * hold(t, 0.1, 0.4, 0.5, 0.95));
      p.tail({ left: 9 * ring(t - 0.65, 5, 0.5) });
      p.blink(blinks(t, 0.15));
    }, { into: 'Idle' }),
    FallAsleep: clip('Nod off', 'rest', 3.4, false, (p, t, _u, a) => {
      carried(p, a);
      // it goes down in three goes, and wakes up from the first two
      const k = keys(t, [[0, 0], [0.7, 0.42], [0.85, 0.08], [1.5, 0.7], [1.68, 0.28], [2.7, 1], [3.4, 1]]);
      hunker(p, a, 1, {}, 0);
      doze(p, a, k);
      p.breathe(t * 0.6, 1.2);
      p.blink(keys(t, [[0, 0], [0.6, 0.9], [0.8, 0.2], [1.4, 1], [1.64, 0.35], [2.3, 1], [3.4, 1]]));
    }, { into: 'Sleep' }),
    Sleep: clip('Sleep standing', 'rest', 5, true, (p, _t, u, a) => {
      carried(p, a);
      p.roll += 1.3 * wave(u);
      hunker(p, a, 1, {}, 0);
      doze(p, a, 1 + 0.05 * wave(u * 2));
      p.breathe(u * 2, 1.7);
      flip(p, 1.5 + 1.5 * wave(u * 2 - 0.2));
      p.blink(1);
    }),
    Bask: clip('Lie in the sun', 'rest', 6, true, (p, t, u, a) => {
      carried(p, a);
      prone(p, a, 1);
      const left = darts(t, [[0, 0], [1, 24], [3.2, -14], [4.6, 0]], 0.3), nap = hold(t, 1.4, 2, 2.9, 3.2), kick = hold(t, 4.7, 4.85, 5.2, 5.45);
      nod(p, a, { up: -0.2, ahead: -0.2 - 0.14 * nap }, { up: 2 - 6 * nap, left });
      flip(p, 40 + 3 * wave(u * 2), { sweep: 6, pitch: 8 });
      toes(p, { shut: 0.4 });
      p.leg('L', { splay: 7 * kick * wave(t * 4) });
      p.tail({ up: -6, left: 9 * kick * wave(t * 4) });
      p.breathe(u * 2, 1.5);
      p.blink(Math.max(nap, blinks(t, 1.02, 3.3, 5.1)));
    }),
    Huddle: clip('Stand close in the cold', 'rest', 6.4, true, (p, t, u, a) => {
      carried(p, a);
      // chin down, flippers in, and all of them one small step to the left
      const step = (from: number) => hold(t, from, from + 0.16, from + 0.2, from + 0.36), l = step(1.0) + step(4.4), r = step(1.45) + step(4.85), go = ramp(t, 1.0, 1.8) - ramp(t, 4.4, 5.2), shiver = hold(t, 2.4, 2.6, 3.2, 3.6);
      p.x += 0.2 * go + 0.07 * (r - l);
      p.roll += 2.4 * (l - r) + 0.5 * shiver * wave(t * 12) + 1.4 * wave(u);
      hunker(p, a, 0.8, {}, 0);
      for (const [id, k, g] of [['L', l, 1], ['R', r, -1]] as const) p.leg(id, { up: 0.17 * k, out: g * 0.2 * (g > 0 ? ramp(t, 1.05, 1.32) - ramp(t, 4.45, 4.72) : ramp(t, 1.5, 1.77) - ramp(t, 4.9, 5.17)) });
      doze(p, a, 0.62 + 0.04 * wave(u * 2));
      flip(p, -3 + shiver * wave(t * 12 + 0.3));
      p.breathe(u * 3, 1.5);
      p.blink(0.55 + 0.35 * hold(t, 2.0, 2.4, 3.8, 4.2));
    }),
    EggOnFeet: clip('Keep an egg on its feet', 'rest', 7, true, (p, t, u, a) => {
      carried(p, a);
      // on its heels, the toes held up for a nest and the belly let down over it; a look below now and then
      const look = hold(t, 1.0, 1.7, 3.3, 3.9), nudge = hold(t, 2.0, 2.15, 2.25, 2.4) + hold(t, 2.6, 2.75, 2.85, 3.0), shuffle = hold(t, 4.8, 4.95, 5.6, 5.8), s = wave(t * 2.5);
      p.y -= 0.2;
      p.up -= 3 + 9 * look;
      p.z -= 0.06 + 0.06 * look;
      p.roll += 3 * shuffle * s;
      p.x += 0.03 * shuffle * s;
      p.leg('L', { up: 0.07 * shuffle * Math.max(0, -s), out: -0.12, splay: -4 }).leg('R', { up: 0.07 * shuffle * Math.max(0, s), out: -0.12, splay: -4 });
      toes(p, { grip: -13 });
      nod(p, a, { up: -0.12 - 0.5 * look, ahead: 0.04 + 0.62 * look + 0.05 * nudge }, { up: level(a) - 74 * look - 5 * nudge, left: darts(t, [[0, 0], [4.3, 18], [5.9, -10], [6.7, 0]]) * (1 - look), arch: look });
      p.jaw(4 * nudge);
      flip(p, 5 + 2 * wave(u * 2) + 6 * shuffle);
      p.breathe(u * 3, 1);
      p.blink(Math.max(0.35 * look, blinks(t, 0.95, 4.32, 5.92)));
    }),

    // ---- on the ice
    BellyFlop: clip('Throw itself on its belly', 'tricks', 1.5, false, (p, t, _u, a) => {
      carried(p, a);
      const crouch = hold(t, 0, 0.24, 0.3, 0.44), k = keys(t, [[0.22, 0], [0.78, 1.04], [0.95, 0.99], [1.1, 1]]), fly = Math.max(0, 1 - ((t - 0.54) / 0.26) ** 2);
      p.y -= 0.24 * crouch;
      prone(p, a, k, { legs: ramp(t, 0.4, 0.62), up: 5 * ring(t - 0.8, 2.6, 0.5) * (t > 0.8 ? 1 : 0) });
      p.y += (0.36 + 0.16 * (1 - clamp(k, 0, 1))) * fly;
      p.leg('*', { up: 0.34 * hold(t, 0.36, 0.48, 0.6, 0.7) });
      p.lie = Math.pow(clamp((t - 0.46) / 0.36, 0, 1), 1.25);
      const e = clamp(k, 0, 1);
      nod(p, a, { up: -0.2 * e, ahead: -0.2 * e }, { up: level(a) * (1 - e) - 6 * hold(t, 0.3, 0.5, 0.6, 0.8) }, 1);
      flip(p, 66 * hold(t, 0.12, 0.4, 0.62, 0.95) + 24 * e, { sweep: 38 * hold(t, 0.12, 0.42, 0.7, 1) });
      p.blink(hold(t, 0.66, 0.76, 0.86, 1.0));
    }, { into: 'Toboggan', marks: { land: 0.78 } }),
    Toboggan: clip('Slide on its belly', 'tricks', 2.4, true, (p, _t, u, a) => {
      carried(p, a);
      // the flippers row, the feet kick in turn, and in between it only goes
      const pull = (at: number) => { const v = (u - at + 1) % 1; return hold(v, 0, 0.1, 0.16, 0.34); }, l = pull(0.02) + pull(0.52), r = pull(0.06) + pull(0.56), kick = wave(u * 4), much = Math.max(l, r);
      prone(p, a, 1);
      p.z += 0.06 * wave(u * 2 + 0.05);
      p.up += 2.2 * wave(u * 2 - 0.05);
      p.turn('Body', 0, 0, 3.5 * wave(u)).hips(0, 5 * wave(u * 2 + 0.1));
      nod(p, a, { up: -0.2, ahead: -0.2 + 0.05 * much }, { up: 2 + 3 * wave(u * 2), left: 5 * wave(u) });
      flip(p, 24 + 38 * l, { sweep: 30 * l - 14 * pull(0.92) - 14 * pull(0.42), pitch: 22 * l }, 'L');
      flip(p, 24 + 38 * r, { sweep: 30 * r - 14 * pull(0.94) - 14 * pull(0.44), pitch: 22 * r }, 'R');
      p.turn('LeftFoot', 11 * kick * much).turn('RightFoot', -11 * kick * much);
      p.tail({ up: -6, left: 6 * wave(u * 2) });
      p.blink(blinks(u * 2.4, 1.3));
    }, { speed: 9 }),
    GetUp: clip('Get up from its belly', 'tricks', 1.9, false, (p, t, _u, a) => {
      carried(p, a);
      // the bill for a third leg, a push of both flippers, and the feet come under it
      const k = keys(t, [[0.1, 1], [0.5, 0.9], [1.15, 0.16], [1.35, -0.06], [1.6, 0]]), prop = hold(t, 0.05, 0.4, 0.55, 0.95), push = hold(t, 0.12, 0.45, 0.7, 1.15);
      prone(p, a, k, { legs: 1 - ramp(t, 0.34, 0.66) });
      p.lie = 1 - ramp(t, 0.1, 0.5);
      p.y += 0.6 * hold(t, 0.06, 0.42, 0.58, 1.05);
      const under_ = hold(t, 0.2, 0.38, 0.52, 0.76);
      p.leg('*', { up: 0.5 * hold(t, 0.2, 0.4, 0.6, 0.95) });
      toes(p, { grip: 62 * under_, shut: 0.8 * under_ });
      const e = clamp(k, 0, 1);
      nod(p, a, { up: -0.2 * e + 0.2 * prop, ahead: -0.2 * e + 0.5 * prop }, { up: level(a) * (1 - e) - 58 * prop });
      flip(p, 24 * e + 34 * push, { sweep: -34 * push, pitch: -14 * push });
      p.tail({ left: 11 * ring(t - 1.35, 5, 0.6) });
      p.blink(blinks(t, 0.4, 1.4));
    }, { into: 'Idle' }),
    SlipAndRecover: clip('Slip, and it was nothing', 'tricks', 4.6, false, (p, t, _u, a) => {
      carried(p, a);
      // one foot goes ahead without it; two turns of the flippers; down on the tail; did anybody see that; up, and on
      const go = hold(t, 0.4, 0.62, 2.55, 3.1), fall = keys(t, [[0.42, 0], [0.72, 0.38], [0.98, 0.52], [1.24, 1], [1.38, 0.94], [1.5, 1], [2.5, 1], [2.75, 1.02], [3.25, 0]]), mill = hold(t, 0.5, 0.64, 1.1, 1.28), up = hold(t, 2.4, 2.65, 2.8, 3.2), proud = hold(t, 3.3, 3.6, 4.0, 4.5), legs = hold(t, 0.95, 1.2, 2.5, 2.8);
      p.up += 33 * fall - 30 * up + 5 * proud;
      p.y -= 0.42 * fall * (1 - ramp(t, 2.45, 2.75)) - 0.05 * proud - 0.12 * up;
      p.z -= 0.55 * fall - 0.2 * up;
      p.roll += 5 * mill * wave(t * 2.7);
      p.lie = hold(t, 1.02, 1.2, 2.5, 2.72);
      p.sink = 0.02;
      p.leg('L', { ahead: 0.75 * go * (1 - legs), up: 0.24 * hold(t, 0.4, 0.6, 1.0, 1.2), tip: -10 * go });
      p.leg('R', { ahead: 0.4 * hold(t, 0.8, 1.05, 2.55, 3.1) * (1 - legs), up: 0.1 * hold(t, 0.8, 1.0, 1.1, 1.24) });
      dangling(p, 'L', legs, [74, 52, 88, 158], 16);
      dangling(p, 'R', legs, [70, 48, 84, 154 - 14 * ring(t - 1.25, 3, 0.7)], 16);
      for (const [id, o] of [['L', 0], ['R', 0.5]] as const) flip(p, 88 * mill + 52 * mill * wave(t * 2.7 + o) + 24 * hold(t, 1.15, 1.3, 2.4, 2.6) + 40 * up + 9 * proud, { sweep: 26 * mill * Math.cos(TAU * (t * 2.7 + o)) + 26 * hold(t, 1.2, 1.4, 2.6, 2.9), bend: -10 * mill }, id);
      const left = darts(t, [[0, 0], [1.6, 46], [2.05, -48], [2.45, 0], [3.7, 20], [4.1, 0]], 0.13);
      nod(p, a, { up: -0.22 * hold(t, 1.2, 1.26, 1.4, 1.7) + 0.22 * proud + 0.1 * mill, ahead: 0.24 * mill + 0.16 * hold(t, 1.2, 1.4, 2.5, 3) }, { up: level(a) - 16 * fall + 14 * proud + 12 * mill, left });
      p.jaw(16 * hold(t, 0.5, 0.6, 1.15, 1.3));
      p.tail({ left: 12 * ring(t - 3.3, 5.5, 0.8), up: 8 * fall });
      p.blink(Math.max(hold(t, 1.2, 1.25, 1.38, 1.5), 0.7 * proud, blinks(t, 1.62, 2.08)));
    }, { into: 'Idle', marks: { fall: 1.24 } }),
    LeapAshore: clip('Shoot out of the water', 'water', 2.4, false, (p, t, _u, a) => {
      carried(p, a);
      // the head looks over the edge, goes down once for a run, and all of it comes up like a cork, on to both feet: y = 0 is the edge of the ice
      const y = keys(t, [[0, -2.75], [0.36, -2.7], [0.62, -3.0], [0.76, -2.55], [1.2, -0.1], [1.36, 0.34], [1.5, 0]]), up = ramp(t, 0.75, 1.4), land = hold(t, 1.47, 1.6, 1.66, 1.95), air = 1 - ramp(t, 1.24, 1.46), look = hold(t, 0.05, 0.2, 0.36, 0.55);
      p.through = t < 1.4;
      p.y += y - 0.26 * land;
      p.z += -1.7 * (1 - ramp(t, 0.7, 1.5));
      p.up += 6 * hold(t, 0.6, 0.9, 1.1, 1.4) - 15 * hold(t, 1.2, 1.4, 1.5, 1.7) - 13 * land + 7 * hold(t, 1.8, 1.95, 2.0, 2.25);
      for (const id of ['L', 'R'] as const) if (air > 0) { under(p, a, id, [lerp(-6, 16, up), lerp(-30, -26, up), lerp(-34, 6, up), lerp(-18, 84, up)]); const l = p.legs[id]; l.up *= air; l.ahead *= air; l.out *= air; l.tip *= air; l.splay *= air; }
      nod(p, a, { up: 0.16 * look + 0.22 * hold(t, 0.7, 0.9, 1.2, 1.5) - 0.14 * land, ahead: 0.14 * land }, { up: level(a) + 22 * hold(t, 0.66, 0.85, 1.05, 1.3) - 12 * land, left: 16 * look * wave(t * 2.2) });
      flip(p, 14 + 66 * hold(t, 1.0, 1.25, 1.6, 1.95), { sweep: 32 * hold(t, 1.0, 1.25, 1.65, 2.0) });
      p.tail({ left: 14 * ring(t - 1.7, 6, 0.7) });
      p.blink(Math.max(hold(t, 1.44, 1.5, 1.58, 1.7), blinks(t, 0.4, 2.0)));
    }, { into: 'Idle', marks: { land: 1.5 }, tempo: false }),
    TrumpetDuet: clip('Greet its mate', 'tricks', 6, true, (p, t, u, a) => {
      carried(p, a);
      // for two, face to face: a deep bow, both up with their bills to the sky, swaying one against the other, and a bow again
      const bowed = hold(t, 0.1, 0.8, 1.2, 1.8) + 0.45 * hold(t, 4.9, 5.2, 5.4, 5.9), k = hold(t, 1.4, 2.1, 4.4, 5.0), n = [2.2, 2.75, 3.3, 3.85].reduce((s, b) => s + hold(t, b, b + 0.08, b + 0.32, b + 0.46), 0), s = k * wave((t - 2.1) * 0.55);
      p.up += 7 * k - 15 * bowed;
      p.y += 0.07 * k - 0.1 * bowed;
      p.z -= 0.12 * bowed;
      p.x += 0.12 * s;
      p.roll += 5 * s;
      nod(p, a, { up: 0.26 * k - 0.28 * bowed, ahead: 0.45 * bowed - 0.05 * k, left: -0.28 * s }, { up: level(a) - 70 * bowed + 56 * k + 5 * n, left: -10 * s, tilt: 12 * s, arch: 0.8 * bowed });
      p.jaw(24 * n + 2 * n * wave(t * 12));
      flip(p, 20 * k + 12 * n + 10 * bowed, { sweep: 20 * k });
      p.tail({ up: 6 * k, left: 7 * s });
      p.breathe(u * 6, 1);
      p.blink(Math.max(0.6 * n, 0.85 * bowed));
    }),
    Dance: clip('Dance on the spot', 'tricks', 3.2, true, (p, t, u, a) => {
      carried(p, a);
      // from foot to foot in fours, a flipper up on this side and on that, and twice round with the hips
      const b = t / 0.8, s = wave(b / 2), hit = Math.pow(Math.abs(Math.cos(Math.PI * (b + 0.5))), 0.7), hips = hold(t, 1.6, 1.75, 3.0, 3.15), arms = 1 - hips;
      p.x += 0.3 * s;
      p.y += 0.07 * hit - 0.12 * (1 - hit) - 0.04 * hips;
      p.roll -= 9 * s;
      p.up += 2 + 4 * hips * wave(b);
      p.turn('Body', 0, 10 * wave(b / 2 - 0.08));
      p.hips(0, 9 * s, 5 * s).hips(5 * hips * Math.cos(TAU * b), 8 * hips * wave(b));
      for (const [id, g] of [['L', 1], ['R', -1]] as const) { const k = Math.pow(Math.max(0, -g * s), 1.3); p.leg(id, { up: 0.34 * k, ahead: 0.16 * k, out: 0.1 + 0.06 * k, curl: -12 * k, splay: 8 }); toes(p, { grip: -8 * k }, id); }
      flip(p, 24 + 58 * arms * Math.max(0, s) + hips * (32 + 16 * wave(b * 2)), { sweep: 8 - 14 * hips * wave(b), bend: -12 * arms * s }, 'L');
      flip(p, 24 + 58 * arms * Math.max(0, -s) + hips * (32 + 16 * wave(b * 2)), { sweep: 8 + 14 * hips * wave(b), bend: 12 * arms * s }, 'R');
      nod(p, a, { up: 0.1 - 0.12 * (1 - hit), ahead: 0.08 * (1 - hit), left: 0.18 * s }, { up: level(a) + 6 * hit, left: 14 * s, tilt: 13 * s });
      p.tail({ left: -16 * s, up: 5 });
      p.jaw(6 * hips * hit);
      p.blink(Math.max(0.5 * hips, blinks(t, 0.8)));
      void u;
    }),
    Stretch: clip('Stretch its flippers', 'feel', 3.4, false, (p, t, _u, a) => {
      carried(p, a);
      const k = hold(t, 0.15, 0.8, 1.2, 1.7), up = hold(t, 1.6, 2.15, 2.5, 3.05), side = hold(t, 0.1, 0.5, 1.3, 1.8);
      over(p, a, -0.7 * side);
      p.y += 0.1 * up - 0.06 * k;
      p.up += 8 * up - 6 * k;
      const l = smoothstep(0, 0.5, k);
      p.leg('L', { up: 0.34 * l, ahead: -0.5 * k, out: 0.12 * k, flat: 1, tip: 34 * k });
      toes(p, { shut: 0.5 * k }, 'L');
      flip(p, 58 * k + 128 * up, { sweep: 34 * k + 20 * up, bend: -10 * k }, 'L');
      flip(p, 14 * k + 128 * up, { sweep: 20 * up }, 'R');
      nod(p, a, { up: 0.2 * up - 0.06 * k, ahead: 0.1 * k }, { up: level(a) + 34 * up, tilt: -8 * k });
      p.jaw(18 * hold(t, 1.9, 2.15, 2.3, 2.6));
      p.tail({ up: 10 * up, left: 12 * ring(t - 2.9, 6, 0.5) });
      p.blink(Math.max(0.9 * up, 0.4 * k));
    }),
  } as Record<string, AnimalClip>),

  // ---- in the water, which is y = 0
  Swim: clip('Swim on the surface', 'water', 1.6, true, (p, _t, u, a) => {
    carried(p, a);
    // low in it: the head, and a line of back
    p.roll += 3 * wave(u);
    awash(p, a, -0.045 + 0.008 * wave(u * 2 + 0.2), 11 + 2 * wave(u * 2), 14 * wave(u * 2));
    nod(p, a, { up: 0.02, ahead: -0.42 }, { up: 4 + 2 * wave(u * 2 + 0.3), left: 4 * wave(u) });
    row(p, u * 2, 0.55, 58);
    p.tail({ up: 4, left: 5 * wave(u) });
    p.blink(blinks(u * 1.6, 1.1));
  }, { speed: 4 }),
  Float: clip('Drift and look about', 'water', 6, true, (p, t, u, a) => {
    carried(p, a);
    p.roll += 4 * wave(u + 0.1);
    awash(p, a, -0.05 + 0.012 * wave(u * 2), 16 + 3 * wave(u), 9 * wave(u * 3));
    const left = darts(t, [[0, 0], [0.8, 38], [2.2, -30], [3.6, -52], [5, 0]]), dip = hold(t, 2.9, 3.1, 3.3, 3.5);
    nod(p, a, { up: 0.1, ahead: -0.42 + 0.3 * dip }, { up: 6 - 34 * dip, left: left * (1 - dip) });
    flip(p, 62 + 7 * wave(u * 3), { pitch: 8 * wave(u * 3 + 0.2), sweep: 6 });
    p.blink(Math.max(dip, blinks(t, 0.82, 2.22, 5.02)));
  }),
  SwimUnder: clip('Fly under water', 'water', 1.1, true, (p, _t, u, a) => {
    carried(p, a);
    p.draft = submerged(p.skel, a.L);
    // both strokes drive it: down it is lifted, up it is pressed, and it shoots ahead twice
    const c = Math.cos(TAU * u);
    awash(p, a, p.skel.at[0].y + 0.02 - 0.02 * c, 2 + 4 * wave(u - 0.05));
    p.z += 0.07 * wave(u * 2 - 0.1);
    nod(p, a, { up: -0.12 + 0.04 * c, ahead: -0.1 }, { up: 2 - 3 * wave(u - 0.1) });
    row(p, u);
    p.hips(3 * wave(u - 0.2)).tail({ up: 7 * wave(u - 0.3) });
  }, { speed: 13 }),
  Porpoise: clip('Leap along', 'water', 1.7, true, (p, _t, u, a) => {
    carried(p, a);
    // out in a flat arc and in again with hardly a splash; the flippers work below and are laid back above
    const s = wave(u), c = Math.cos(TAU * u), below = smoothstep(0.15, -0.35, s);
    awash(p, a, 0.02 + 0.32 * s, 40 * c);
    nod(p, a, { up: -0.14, ahead: -0.1 }, { up: 2 + 4 * c });
    const f = u * 3;
    flip(p, 26 + below * (44 + 34 * wave(f)), { sweep: 26 - 12 * below, pitch: 18 * below * Math.cos(TAU * f), bend: -10 * below * wave(f - 0.12) });
    p.hips(-6 * c).tail({ up: -5 * c });
  }, { speed: 16, tempo: false }),
  // it has no use for the air, nor for a branch
  Fly: null, TakeOff: null, Glide: null, Soar: null, Land: null, Perch: null,
  Die: more('Die', (p, t) => { p.sink -= 0.26 * ramp(t, 0.45, 0.8) + 0.14 * hold(t, 0.55, 0.8, 0.9, 1.35); p.y += 0.14 * hold(t, 0.4, 0.7, 0.9, 1.1); flip(p, -74 * hold(t, 0.2, 0.42, 0.7, 1.0) * hold(t, 0, 0.16, 0.42, 0.85) - 16 * ramp(t, 0.35, 0.6), {}, 'R'); }),
  Dead: more('Dead', (p) => { p.sink -= 0.26; }),
};
/** The bill sunk on the breast and a little to one side, `k` of the way. */
function doze(p: APose, a: ClipContext, k: number): void {
  nod(p, a, { up: -0.38 - 0.1 * k, ahead: 0.04 + 0.2 * k, left: 0.1 * k }, { up: level(a) - 44 * k, left: 12 * k, tilt: 7 * k, arch: 0.6 * k });
}
// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
/** Places on the trunk by how far along it they are (`v`, as in TRUNK) and how far round (`a` degrees, 0 the back's middle, 180 the belly's, under 0 on its right): on what is there, `off` over it. Below the shoulders a flipper that hangs on it is not there. */
function onBarrel(k: Kit): (a: number, v: number, off: number) => Vector3 {
  const T = trunk(k), L = k.b('length'), o = v3(T(0, 0, 0)), at = new Map<string, [Vector3, Vector3]>();
  return (a, v, off) => {
    const key = `${a.toFixed(2)} ${v.toFixed(4)}`;
    let q = at.get(key);
    if (!q) { const r = (a * Math.PI) / 180, c = v3(T(0, 0, v * L)), d = v3(T(Math.sin(r), Math.cos(r), 0)).sub(o), p = k.flesh.hit(c, d, 1, v < 0.1) ?? c.addScaledVector(d, 0.1); at.set(key, (q = [p, k.flesh.normal(p.x, p.y, p.z, new Vector3()).lerp(d, 0.3).normalize()])); }
    return q[0].clone().addScaledVector(q[1], off);
  };
}
/** The foremost place of a ring round the neck, and the way out there. */
const foremost = (k: Kit, at: Vector3, n: Vector3) => k.ring(at, n, 24).reduce((a, b) => (b.p.z > a.p.z ? b : a));

const WEAR: WearDef[] = [
  {
    id: 'penguin-bowtie', label: 'Bow tie and collar', slot: 'neck', about: 'A starched collar with its corners turned down and a bow that took three tries. The rest of the suit he was born in.',
    channels: { collar: cloth_('#f8f5ec'), tie: cloth_('#a8242f'), dots: cloth_('#f6ead0'), stud: metal('#d9b04a') },
    build(k) {
      const young = k.opt('age') === 'chick', a = neckRing(k, young ? 0.55 : 0.46), n = a.ahead.clone().add(new Vector3(0, 0, -0.16)).normalize(), t = a.r * 0.07, tall = a.r * 0.5;
      k.strap('collar', a.at, n, { wide: tall, thick: t, skin: k.skinAt, cols: 44 });
      const f = foremost(k, a.at, n), sk = k.skinAt(f.p), z = f.n.clone().add(new Vector3(0, 0.12, 0)).normalize(), x = new Vector3(0, 1, 0).cross(z).normalize(), y = new Vector3().crossVectors(z, x), R = a.r * (young ? 0.95 : 1.3), c = f.p.clone().addScaledVector(f.n, t * 1.2), P = (i: number, j: number, h: number) => c.clone().addScaledVector(x, i * R).addScaledVector(y, j * R).addScaledVector(z, h * R);
      // the corners of the collar, bent over the tie
      for (const s of [1, -1]) for (const g of [1, -1]) sheet(k.sink('collar'), 5, 5, (u, v, o) => { const w = u * (1 - v), h = v; o.copy(P(s * (0.03 + 0.42 * w + 0.1 * h), 0.33 - 0.36 * h - 0.04 * w, 0.03 + 0.17 * Math.sin(Math.PI * Math.min(1, h * 0.75 + 0.12)) - 0.16 * w * w + g * 0.012)); }, () => sk, z.clone().multiplyScalar(g));
      // two wings gathered at the knot, with a fold down each, and the second pair of ends behind them
      const wing = (s: number, long: number, h0: number, tip: number, lift: number, turn: number) => {
        const half = (v: number) => lerp(0.13, tip, Math.pow(v, 0.75)) * (1 - 0.1 * v ** 8), at = (e: number, v: number, g: number) => { const i = s * (0.05 + long * v * (1 - 0.07 * e * e * v)), j = h0 + e * half(v) + turn * v, puff = Math.sin(Math.PI * Math.min(1, 0.06 + v * 0.95)); return P(i, j, lift + g * 0.105 * puff * (1 - e ** 4 * 0.85) + 0.035 * Math.cos(e * 8.5) * (1 - v) * g + 0.05 * v * v - 0.16 * v ** 3); };
        for (const g of [1, -1]) sheet(k.sink('tie'), 10, 12, (u, v, o) => { o.copy(at(u * 2 - 1, v, g)); }, () => sk, z.clone().multiplyScalar(g));
        sweep(k.sink('tie'), [...Array.from({ length: 6 }, (_, i) => at(-1, 0.4 + 0.12 * i, 0)), ...Array.from({ length: 7 }, (_, i) => at(-0.8 + (i / 6) * 1.6, 1, 0)), ...Array.from({ length: 6 }, (_, i) => at(1, 1 - 0.12 * i, 0))], R * 0.024, sk, { cols: 6, caps: true });
        return at;
      };
      for (const s of [1, -1]) {
        wing(s, 0.62, -0.08, 0.3, 0.05, -0.05 * s);
        const at = wing(s, 0.76, 0, 0.42, 0.17, 0.02 * s);
        for (const [e, v] of [[0.05, 0.36], [-0.5, 0.52], [0.58, 0.55], [0.02, 0.7], [-0.62, 0.84], [0.5, 0.88]]) { const p = at(e * 0.9, v, 1), q = at(e * 0.9 + 0.02, v, 1).sub(p), r = at(e * 0.9, v + 0.02, 1).sub(p), m = new Vector3().crossVectors(q, r).normalize(); if (m.dot(z) < 0) m.negate(); k.cord('dots', [p.clone().addScaledVector(m, -R * 0.012), p.clone().addScaledVector(m, R * 0.014)], R * 0.052, sk, { cols: 9, caps: true }); }
      }
      k.bead('tie', P(0, 0, 0.24), [R * 0.15, R * 0.17, R * 0.13], sk, { rows: 9, cols: 14, warp: (p) => { const q = Math.atan2(p.y, p.x); p.x *= 1 + 0.06 * Math.cos(q * 4); p.z *= 1 - 0.1 * Math.cos((p.x / (R * 0.15)) * 7); } });
      const back = k.ring(a.at, n, 24).reduce((b, e) => (e.p.z < b.p.z ? e : b));
      k.bead('stud', back.p.clone().addScaledVector(back.n, t * 1.6), [t * 1.1, t * 1.1, t * 0.7], k.skinAt(back.p), { rows: 6, cols: 10 });
    },
  },
  {
    id: 'penguin-tailcoat', label: 'Tailcoat', slot: 'body', about: 'Midnight blue, a collar of silk, eight buttons and a split behind that a tail fits through. He was dressed for it anyway.',
    channels: { cloth: felt('#27314f'), silk: cloth_('#12141f'), brass: metal('#d8ad4c'), cuff: cloth_('#f5f1e6') },
    build(k) {
      const t = k.traits, J = jointsOf(t), L = k.b('length'), at = onBarrel(k), young = chick(t), off = 0.006, th = 0.005, r = 0.16 * (0.4 + 0.6 * k.b('bulk')), T = trunk(k);
      // open in front from the neck to one button, and cut off straight at the waist
      const front = (v: number) => (v > 0.06 ? lerp(156, 108, Math.pow((v - 0.06) / 0.2, 0.85)) : 156 - 6 * smoothstep(0.02, -0.03, v)), waist = -0.035, neck = 0.262, sleeve = lerp(J.wing.elbow[0], J.wing.wrist[0], 0.12);
      const where = (p: Vector3, part: string): number => {
        if (part === 'flipper') return p.y - sleeve;
        if (part !== 'trunk' && part !== 'neck') return -1;
        const [v, a] = onTrunk({ x: p.x, y: p.y, z: p.z } as Spot, t);
        return Math.min((v - waist) * L, (neck - v) * L, (front(clamp(v, waist, neck)) - 180 + a) * 0.0175 * r);
      };
      const seams = cloth(k, 'cloth', off, where);
      // (each sleeve's end is an edge of its own: a white cuff looks out of it)
      for (const line of seams) { const arm = line.length < 120 && Math.abs(line[0].p.x) > 0.1 && Math.max(...line.map((e) => e.p.y)) < sleeve + 0.04; hem(k, arm ? 'cuff' : 'cloth', line, arm ? [0.0055, 0.0105] : 0.0045); }
      const skin = (p: Vector3) => k.trunkAt(p);
      // the tails hang from the waist, straight down from where the body is widest, and swing out a little at their ends
      const v0 = waist + 0.008, end = -0.335, hang = (a: number, v: number, o: number) => { const b = Math.max(v, -0.15), q = at(a, b, off + o), d = v3(T(0, 0, (v - b) * L)).sub(v3(T(0, 0, 0))), e = v3(T(Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180), 0)).sub(v3(T(0, 0, 0))); return q.add(d).addScaledVector(e, 0.03 * smoothstep(-0.17, end, v) - 0.012 * smoothstep(-0.12, -0.22, v)); };
      k.sides((s) => {
        const tail = (u: number, w: number, o: number) => { const inn = lerp(2.5, 11, w), out = lerp(80, 42, Math.pow(w, 0.62)), round = Math.pow(Math.abs(u * 2 - 1), 3) * 0.028 * smoothstep(0.6, 1, w), a = lerp(inn, out, u); return hang(s * a, lerp(v0, end, w) + round, o + 0.005 * Math.sin(u * Math.PI * 3) * w); };
        for (const g of [1, 0]) sheet(k.sink('cloth'), 14, 9, (u, w, o) => { o.copy(tail(u, w, g * th)); }, skin, (p) => { const c = v3(T(0, 0, 0)); return p.clone().sub(c).setY(0).multiplyScalar(g ? 1 : -1); });
        const rim = [...Array.from({ length: 15 }, (_, i) => tail(0, i / 14, th / 2)), ...Array.from({ length: 8 }, (_, i) => tail((i + 1) / 9, 1, th / 2)), ...Array.from({ length: 15 }, (_, i) => tail(1, 1 - i / 14, th / 2))];
        sweep(k.sink('silk'), rim, 0.0042, skin, { cols: 6, caps: true });
        const b = at(s * 13, waist + 0.014, off + 0.004), n = b.clone().sub(at(s * 13, waist + 0.014, 0)).normalize();
        button(k, b, n, 0.0135, skin(b));
        for (const v of [0.052, 0.014, -0.02]) { const a = s * (front(v) - 12), p = at(a, v, off + 0.004), m = p.clone().sub(at(a, v, 0)).normalize(); button(k, p, m, 0.0125, skin(p)); }
      });
      // the waist's seam, and the collar: once round the neck and down both fronts, widest over the breast
      sweep(k.sink('silk'), Array.from({ length: 33 }, (_, i) => at(lerp(-80, 80, i / 32), waist + 0.004, off + th * 0.7)), () => [0.004, 0.0065], skin, { cols: 6, caps: true });
      const line = (q: number): { a: number; v: number; da: number; dv: number } => { const e = Math.abs(q), s = Math.sign(q) || 1, f = clamp((e - 0.36) / 0.64, 0, 1), v = lerp(neck - 0.002, 0.075, f), turn = smoothstep(0.22, 0.5, e), w = lerp(0.034, 0.056, smoothstep(0.3, 0.62, e)) * (1 - 0.86 * smoothstep(0.68, 1, e)); return { a: s * front(neck - 0.004) * Math.min(1, e / 0.36) + (f > 0 ? s * (front(v) - front(neck - 0.004)) : 0), v, da: (-s * turn * w * 57.3) / r, dv: -(1 - turn) * w - turn * w * 0.25 }; };
      const col = (q: number, w: number, o: number) => { const e = line(q); return at(e.a + e.da * w, e.v + e.dv * w, off + 0.003 + o + 0.006 * Math.sin(Math.PI * Math.min(1, w * 1.1)) * (1 - 0.5 * Math.abs(q))); };
      for (const g of [1, 0]) sheet(k.sink('silk'), 4, 56, (u, w, o) => { o.copy(col(u * 2 - 1, w, g * 0.0045)); }, k.skinAt, (p) => { const n = k.flesh.normal(p.x, p.y, p.z, new Vector3()); return g ? n : n.negate(); });
      for (const w of [0, 1]) sweep(k.sink('silk'), Array.from({ length: 57 }, (_, i) => col((i / 56) * 2 - 1, w, 0.002)), 0.0042, k.skinAt, { cols: 6, caps: true });
      // what is under it lies flat
      tuckIn(k, (p, part) => { if (part !== 'trunk' && part !== 'thigh') return where(p, part) + (young ? 0.02 : 0.012); const [v, a] = onTrunk({ x: p.x, y: p.y, z: p.z } as Spot, t); return v > waist ? where(p, part) + 0.008 : a - 104; });
    },
  },
  {
    id: 'penguin-beanie', label: 'Bobble hat', slot: 'head', for: ['duck', 'penguin'], about: 'Knitted by someone who had wool left over, with a bobble that took the rest of it.',
    channels: { wool: knit('#2f6f8f'), stripe: knit('#f0e6cf'), bobble: { kind: 'fur', color: '#d9503f' } },
    build(k) {
      const { r, m, s, P } = hatOn(k, 0.93, { up: -0.38, tilt: -9, roll: 4 }), cols = 48, rib = (p: Vector3, q: number, d: number) => { const g = 1 + d * Math.cos(q * 16); p.x *= g; p.z *= g; };
      // slack at the top, so that it leans over to one side
      const lean = (p: Vector3, q: number) => { rib(p, q, 0.012); const h = smoothstep(0.5, 1.5, p.y); p.x += 0.12 * h; p.z -= 0.16 * h; p.y -= 0.05 * h * Math.sin(q * 2); };
      const prof: [number, number][] = [[1.0, 0.1], [1.08, 0.34], [1.09, 0.6], [1.03, 0.88], [0.88, 1.13], [0.64, 1.31], [0.34, 1.41], [0.001, 1.44]], c = curve(prof.map(([x, y]) => new Vector3(x, y, 0))), piece = (a: number, b: number, o: number): [number, number][] => Array.from({ length: 6 }, (_, i) => { const p = c(lerp(a, b, i / 5)); return [p.x + o, p.y]; });
      for (const [a, b, ch] of [[0, 0.3, 'wool'], [0.3, 0.42, 'stripe'], [0.42, 0.52, 'wool'], [0.52, 0.6, 'stripe'], [0.6, 1, 'wool']] as const) lathe(k.sink(ch), piece(a, b, 0), m, s, { cols, warp: lean });
      // the cuff, turned up twice
      lathe(k.sink('wool'), [[1.0, 0.0], [1.1, -0.05], [1.19, 0.02], [1.22, 0.2], [1.2, 0.4], [1.13, 0.46], [1.05, 0.42]], m, s, { cols: 64, warp: (p, q) => { if (Math.hypot(p.x, p.z) > 1.07) rib(p, q, 0.022); p.y += 0.02 * Math.sin(q * 2 + 0.7); } });
      const top = P(0.12, 1.5, -0.17), size = r * 0.46;
      for (let i = 0; i < 62; i++) { const y = 1 - ((i + 0.5) / 62) * 1.75, q = i * 2.399, e = Math.sqrt(1 - y * y), d = new Vector3(Math.cos(q) * e, y, Math.sin(q) * e); k.lock(top.clone().addScaledVector(d, size * 0.45), d, { len: size * (0.66 + 0.14 * Math.sin(i * 1.9)), wide: size * 0.2, thick: 0.75, belly: 0.55, droop: 0.05, skin: s, sink: 'bobble', points: 3 }); }
      k.bead('bobble', top, size * 0.62, s, { rows: 8, cols: 12 });
    },
  },
  {
    id: 'penguin-earmuffs', label: 'Earmuffs', slot: 'head', about: 'Plush, on a spring. The colony has forty thousand members and they all talk at once.',
    channels: { plush: { kind: 'fur', color: '#e58aa0' }, shell: { kind: 'plastic', color: '#f4efe4' }, band: metal('#c9ccd4') },
    build(k) {
      const a = k.need('hat'), hs = headOf(k.traits), s = k.on('Head'), h = k.local('Head', hs), size = a.r * 0.56, y0 = 0.03, z0 = -0.014;
      const ear = (g: number) => { const c = v3(h(0, y0, z0)), p = k.flesh.hit(c, [g, 0, 0], 1) ?? c; return p; };
      k.sides((g) => {
        const p = ear(g), n = new Vector3(g, 0.1, -0.12).normalize(), x = new Vector3(0, 1, 0).cross(n).normalize(), y = new Vector3().crossVectors(n, x), c = p.clone().addScaledVector(n, size * 0.12);
        // a ring of plush, two rows of it, round a hard shell with a button in it
        const R = 22;
        for (const [rr, up, len] of [[0.6, 0.35, 0.56], [0.36, 0.72, 0.5], [0.72, 0.02, 0.42]]) for (let i = 0; i < R; i++) { const q = ((i + rr * 3) / R) * TAU, d = x.clone().multiplyScalar(Math.cos(q)).addScaledVector(y, Math.sin(q)); k.lock(c.clone().addScaledVector(d, size * rr).addScaledVector(n, size * up * 0.4), d.clone().addScaledVector(n, up * 1.6), { len: size * (len + 0.08 * Math.sin(i * 2.7)), wide: size * 0.17, thick: 0.75, belly: 0.5, skin: s, sink: 'plush', points: 3 }); }
        sweep(k.sink('plush'), Array.from({ length: 20 }, (_, i) => { const q = (i / 20) * TAU; return c.clone().addScaledVector(x, Math.cos(q) * size * 0.58).addScaledVector(y, Math.sin(q) * size * 0.58).addScaledVector(n, size * 0.16); }), size * 0.3, s, { closed: true, cols: 9 });
        const m = new Matrix4().makeBasis(x, n, x.clone().cross(n)).setPosition(c).scale(new Vector3(size, size, size));
        lathe(k.sink('shell'), [[0.5, 0.2], [0.52, 0.5], [0.44, 0.62], [0.2, 0.68], [0.001, 0.7]], m, s, { cols: 22 });
        k.bead('band', c.clone().addScaledVector(n, size * 0.68), [size * 0.12, size * 0.12, size * 0.12], s, { rows: 6, cols: 10 });
      });
      // the spring over the crown, flat, with a pad where it lies on it
      const l = ear(1), top = k.flesh.hit(h(0, y0, z0), [0, 1, 0], 1) ?? l, rise = top.y + size * 0.02 - l.y, wide = l.x + size * 0.5, arc = (o: number) => Array.from({ length: 21 }, (_, i) => { const q = lerp(-1.62, 1.62, i / 20); return new Vector3(Math.sin(q) * wide * (1 + 0.04 * Math.cos(q) ** 2), l.y + size * 0.1 + Math.cos(q) * (rise + o), l.z - size * 0.02); });
      sweep(k.sink('band'), arc(0), () => [size * 0.05, size * 0.13], s, { cols: 8, caps: true, up: new Vector3(0, 0, 1).cross(new Vector3(-1, 0, 0)) });
      sweep(k.sink('shell'), arc(-size * 0.02).slice(7, 14), () => [size * 0.1, size * 0.2], s, { cols: 9, caps: true, up: new Vector3(0, 0, 1).cross(new Vector3(-1, 0, 0)) });
    },
  },
  {
    id: 'penguin-egg', label: 'Egg in its cosy', slot: 'feet', about: 'For fathers who have to be somewhere: a warm egg in a knitted cosy, tied to both ankles.',
    channels: { egg: { kind: 'plastic', color: '#efe6cf' }, wool: knit('#c9553f'), stripe: knit('#f0e2c0'), cord: straw('#8a6a45') },
    build(k) {
      const l = v3(k.j('LeftToe')), f = v3(k.j('LeftFoot')), r = 0.05 * (0.5 + 0.5 * k.b('feet')), s = k.skel.skin({ LeftToe: 0.5, RightToe: 0.5 }), c = new Vector3(0, 0.02 + r * 0.98, l.z + 0.07), m = new Matrix4().makeRotationX(0.5).setPosition(c).multiply(new Matrix4().makeRotationZ(0.16)).scale(new Vector3(r, r, r)), P = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m);
      const half = (y: number) => Math.sqrt(Math.max(0, 1 - (y / 1.24) ** 2)) * (1 - 0.13 * (y / 1.24)), prof = (a: number, b: number, o: number, n = 9): [number, number][] => Array.from({ length: n }, (_, i) => { const y = lerp(a, b, i / (n - 1)); return [Math.max(0.001, half(y) + (half(y) > 0.05 ? o : 0)), y + (y < -1.2 ? -o : 0)]; });
      lathe(k.sink('egg'), prof(-1.24, 1.24, 0, 17), m, s, { cols: 24 });
      // the cosy: ribbed, a stripe round it, rolled at the top, and two holes' worth of cord to the ankles
      const rib = (p: Vector3, q: number) => { const g = 1 + 0.016 * Math.cos(q * 14); p.x *= g; p.z *= g; };
      for (const [a, b, ch] of [[-1.24, -0.56, 'wool'], [-0.56, -0.32, 'stripe'], [-0.32, -0.08, 'wool']] as const) lathe(k.sink(ch), prof(a, b, 0.09), m, s, { cols: 42, warp: rib });
      sweep(k.sink('wool'), hoop(P, half(-0.06) + 0.09, (q) => -0.06 + 0.03 * Math.sin(q * 5), 32), r * 0.13, s, { closed: true, cols: 8 });
      k.sides((g, side) => {
        const ankle = f.clone().setX(f.x * g).lerp(l.clone().setX(l.x * g), 0.45), a = k.skel.skin({ [side + 'Foot']: 1 }), up = f.clone().sub(l).normalize(), x = new Vector3(1, 0, 0), y = new Vector3().crossVectors(up, x).normalize(), R = 0.034;
        for (const o of [0, 0.011]) sweep(k.sink('cord'), Array.from({ length: 18 }, (_, i) => ankle.clone().addScaledVector(up, o).addScaledVector(x, Math.cos((i / 18) * TAU) * R).addScaledVector(y, Math.sin((i / 18) * TAU) * R)), 0.0052, a, { closed: true, cols: 6 });
        const from = P(g * (half(-0.06) + 0.1) * 0.86, -0.06, -(half(-0.06) + 0.1) * 0.5), to = ankle.clone().add(new Vector3(-g * R * 0.8, 0.005, R * 0.62)), mid = from.clone().lerp(to, 0.5).add(new Vector3(0, -0.012, 0));
        const mix = (e: number) => { const z = s.slice(); for (let i = 0; i < z.length; i++) z[i] = s[i] * (1 - e) + a[i] * e; return z; };
        const pts = curve([from, mid, to]);
        k.cord('cord', Array.from({ length: 7 }, (_, i) => pts(i / 6)), 0.0048, (p) => mix(clamp(p.distanceTo(from) / from.distanceTo(to), 0, 1)), { cols: 6, caps: true });
        k.bead('cord', to, 0.0095, a, { rows: 6, cols: 8 });
      });
    },
  },
  {
    id: 'penguin-creel', label: 'Fishing basket', slot: 'back', about: 'Willow, with a lid that does not quite shut, because of the fish. Two straps over the shoulders and one round the middle.',
    channels: { willow: straw('#b98d52'), rim: straw('#8a6235'), strap: leather('#6b4126'), brass: metal('#cfa650'), fish: { kind: 'plastic', color: '#7fa3b5' }, fin: { kind: 'plastic', color: '#5b8196' } },
    build(k) {
      const at = onBarrel(k), T = trunk(k), o = v3(T(0, 0, 0)), Y = v3(T(0, 1, 0)).sub(o), Z = v3(T(0, 0, 1)).sub(o), X = new Vector3(1, 0, 0), g = 0.1 * (0.4 + 0.6 * k.b('bulk')), s = k.on('Body'), base = at(0, 0.07, 0), P = (x: number, y: number, z: number) => base.clone().addScaledVector(X, x * g).addScaledVector(Y, y * g).addScaledVector(Z, z * g);
      // flat against the back and round outside, wider at the top
      const wall = (q: number, h: number, e = 0): Vector3 => { const c = Math.cos(q), n = Math.sin(q), w = lerp(0.82, 1.06, h) + 0.05 * Math.sin(h * Math.PI) + e, y = n > 0 ? Math.pow(n, 0.8) * (1.12 + 0.22 * h + e) : -0.12 * Math.pow(-n, 0.6); return P(Math.sign(c) * Math.pow(Math.abs(c), 0.72) * w, 0.12 + y, lerp(-1.05, 0.62, h)); };
      sheet(k.sink('willow'), 8, 48, (u, v, p) => { p.copy(wall(u * TAU, v)); }, () => s, (p) => p.clone().sub(P(0, 0.6, (p.clone().sub(base).dot(Z)) / g)), true);
      // woven: rods round it, over and under the uprights, row by row
      const rows = 13, up = 22;
      for (let i = 0; i < rows; i++) sweep(k.sink('willow'), Array.from({ length: up * 2 }, (_, j) => wall((j / (up * 2)) * TAU, (i + 0.5) / rows, 0.045 + 0.04 * Math.cos((j + (i % 2) * 2) * Math.PI * 0.5))), g * 0.062, s, { closed: true, cols: 5 });
      for (const h of [0, 1]) for (const e of [0.03, 0.1]) sweep(k.sink('rim'), Array.from({ length: 44 }, (_, j) => wall((j / 44) * TAU, h, e + 0.03 * Math.sin(j * 1.57 + e * 40)).addScaledVector(Z, (h ? 1 : -1) * g * (e - 0.03))), g * 0.07, s, { closed: true, cols: 6 });
      sheet(k.sink('rim'), 3, 32, (u, v, p) => { p.copy(P(0, 0.6, -1.06)).lerp(wall(u * TAU, 0), v); }, () => s, Z.clone().negate(), true);
      // the lid, hinged at the back, standing a hand open, a strap and a peg on it
      const lift = 0.34, lid = (q: number, e: number, z: number) => { const c = wall(q, 1, 0.12 * e), d = c.clone().sub(P(0, 0.0, 0.62)), y = d.dot(Y) * e, x = d.dot(X) * e; return P(x / g, (y / g) * Math.cos(lift), 0.68 + (Math.max(0, y) / g) * Math.sin(lift) + z + 0.1 * (1 - e * e)); };
      for (const [z, d] of [[0.1, 1], [0, -1]]) sheet(k.sink('willow'), 5, 40, (u, v, p) => { p.copy(lid(u * TAU, Math.max(0.02, v), z)); }, () => s, Z.clone().multiplyScalar(d), true);
      for (const e of [0.34, 0.62, 0.86]) sweep(k.sink('willow'), Array.from({ length: 40 }, (_, j) => lid((j / 40) * TAU, e, 0.11 + 0.02 * Math.cos(j * Math.PI))), g * 0.05, s, { closed: true, cols: 5 });
      sweep(k.sink('rim'), Array.from({ length: 40 }, (_, j) => lid((j / 40) * TAU, 1.02, 0.05)), g * 0.085, s, { closed: true, cols: 7 });
      const tab = [lid(Math.PI / 2, 0.55, 0.17), lid(Math.PI / 2, 0.85, 0.17), lid(Math.PI / 2, 1.1, 0.1), P(0, 1.56, 0.42), P(0, 1.52, 0.1)];
      k.cord('strap', tab, [g * 0.04, g * 0.13], s, { cols: 6, caps: true, up: Y });
      k.cord('rim', [P(-0.24, 1.58, 0.28), P(0.24, 1.58, 0.28)], g * 0.065, s, { cols: 7, caps: true });
      // what is in it: a tail and a bit of back, sideways out under the lid
      const body = curve([P(0.1, 0.55, 0.35), P(0.45, 0.85, 0.66), P(0.95, 1.02, 0.86), P(1.38, 1.1, 1.0)]);
      sweep(k.sink('fish'), Array.from({ length: 12 }, (_, i) => body(i / 11)), (f) => [g * lerp(0.26, 0.075, smoothstep(0.1, 0.95, f)), g * lerp(0.17, 0.05, smoothstep(0.1, 0.95, f))], s, { cols: 10, caps: true, up: Z });
      for (const d of [1, -1]) k.lock(body(0.96), new Vector3().addScaledVector(X, 1).addScaledVector(Z, 0.3 + d * 0.85).addScaledVector(Y, 0.1), { len: g * 0.62, wide: g * 0.17, thick: 0.28, belly: 0.55, droop: 0.12 * d, skin: s, sink: 'fin', flat: Y });
      // the straps: over the shoulder in front of the flipper, back under it; and one round the middle
      const th = 0.0055, wide = 0.0135, under_: Vector3[] = [];
      k.sides((e) => {
        const way = [[13, 0.13], [16, 0.19], [32, 0.245], [62, 0.268], [98, 0.258], [128, 0.2], [139, 0.13], [134, 0.06], [118, 0.01], [92, -0.015], [60, -0.02], [30, -0.012]].map(([a, v]) => at(e * a, v, th * 0.9)), c = curve(way), pts = Array.from({ length: 34 }, (_, i) => c(i / 33)), nor = pts.map((p) => k.flesh.normal(p.x, p.y, p.z, new Vector3()));
        pts.forEach((p, i) => { const q = k.flesh.onto(p, i > 21); if (q.p.distanceTo(p) < 0.03) p.copy(q.p).addScaledVector(q.n, th * 0.9), nor[i].copy(q.n); });
        band(k, 'strap', pts, nor, wide, th, (p) => (p.y < pts[21].y ? k.trunkAt(p) : k.skinAt(p)));
        const i = 15, d = pts[i + 1].clone().sub(pts[i - 1]).normalize(), x = new Vector3().crossVectors(d, nor[i]).normalize(), q = (u: number, v: number) => pts[i].clone().addScaledVector(x, u * wide * 1.35).addScaledVector(d, v * wide * 1.1).addScaledVector(nor[i], th * 0.9);
        sweep(k.sink('brass'), [q(-1, -1), q(0, -1), q(1, -1), q(1, 0), q(1, 1), q(0, 1), q(-1, 1), q(-1, 0)], 0.0034, k.skinAt(pts[i]), { closed: true, cols: 6 });
        k.cord('brass', [q(-1, 0), q(0.75, 0.05)], 0.0026, k.skinAt(pts[i]), { cols: 5, caps: true });
        under_.push(...pts);
      });
      // (not those of the flipper that hangs over it)
      for (const h of [0, 0.33, 0.66, 1]) for (let i = 0; i < 9; i++) under_.push(at(lerp(-38, 38, i / 8), lerp(-0.03, 0.13, h), 0));
      tuckIn(k, (p, part) => (part === 'flipper' ? -1 : 0.024 - Math.sqrt(under_.reduce((m, q) => Math.min(m, q.distanceToSquared(p)), 1))));
    },
  },
];
/** A flat band along points of the skin, `nor` the way out at each: rounded edges, `wide` half its width. */
function band(k: Kit, channel: string, pts: Vector3[], nor: Vector3[], wide: number, thick: number, skin: (p: Vector3) => ReturnType<Kit['skinAt']>): void {
  const n = pts.length - 1, side = pts.map((_, i) => new Vector3().crossVectors(pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]), nor[i]).normalize()), prof = [[-1, -0.9], [-1, 0.5], [-0.8, 1], [0, 1], [0.8, 1], [1, 0.5], [1, -0.9]];
  sheet(k.sink(channel), n, 6, (u, v, o) => { const i = Math.round(v * n), [e, h] = prof[Math.round(u * 6)]; o.copy(pts[i]).addScaledVector(side[i], e * wide).addScaledVector(nor[i], h * thick * 0.55); }, (_p, _u, v) => skin(pts[Math.round(v * n)]), (p) => nor[pts.reduce((b, q, i) => (q.distanceToSquared(p) < pts[b].distanceToSquared(p) ? i : b), 0)]);
}
/**
 * The feathers under a coat, wherever `where` is over 0. One that is all under it is drawn into the skin whole (there are
 * thousands of them, and a look at the body for each corner of each takes longer than the penguin); one at an edge is laid flat.
 */
function tuckIn(k: Kit, where: (p: Vector3, part: string) => number): void {
  const s = k.fur?.sinks.get('coat'), p = new Vector3(), n = new Vector3();
  if (!s) return;
  const read = (i: number) => p.set(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]), write = (i: number) => { s.pos[i * 3] = p.x; s.pos[i * 3 + 1] = p.y; s.pos[i * 3 + 2] = p.z; };
  for (const t of k.tags) {
    if (t.on !== 'lock' || t.sink !== 'coat') continue;
    const part = k.flesh.weigh(...(read(t.from).toArray())).form?.part ?? '';
    let lo = Infinity, hi = -Infinity;
    for (let i = t.from; i < t.to; i++) { const w = where(read(i), part); lo = Math.min(lo, w); hi = Math.max(hi, w); }
    if (hi <= 0) continue;
    const sink = (deep: number) => { const d = k.flesh.at(p.x, p.y, p.z); if (d > -deep) p.addScaledVector(k.flesh.normal(p.x, p.y, p.z, n), -deep - d); };
    if (lo > 0.004) { read(t.from); sink(0.012); for (let i = t.from; i < t.to; i++) write(i); }
    else for (let i = t.from; i < t.to; i++) if (where(read(i), part) > 0) sink(0.006), write(i);
  }
}
/** A domed button with a rim, lying on something. */
function button(k: Kit, at: Vector3, n: Vector3, r: number, skin: ReturnType<Kit['skinAt']>): void {
  const x = new Vector3(0, 1, 0).cross(n).normalize(), m = new Matrix4().makeBasis(x, n, x.clone().cross(n)).setPosition(at).scale(new Vector3(r, r, r));
  lathe(k.sink('brass'), [[0.9, -0.1], [1, 0.1], [0.98, 0.28], [0.82, 0.34], [0.7, 0.24], [0.6, 0.3], [0.3, 0.46], [0.001, 0.5]], m, skin, { cols: 14 });
}

registerSpecies({
  id: 'penguin',
  label: 'Penguin',
  about: 'A bird that gave up the air for the water and has never looked back: emperors, brush-tails, crested ones, and their woolly young.',
  group: 'cold',
  plan: 'bird',
  scale: 1.1,
  sliders: {
    bulk: { label: 'Bulk', min: 0.7, max: 1.35 },
    length: { label: 'Height', min: 0.8, max: 1.2 },
    neck: { label: 'Neck', min: 0.6, max: 1.6 },
    head: { label: 'Head', min: 0.75, max: 1.6 },
    bill: { label: 'Bill', min: 0.6, max: 1.5 },
    flippers: { label: 'Flippers', min: 0.7, max: 1.35 },
    legs: { label: 'Legs', min: 0.75, max: 1.4 },
    feet: { label: 'Feet', min: 0.75, max: 1.4 },
    tail: { label: 'Tail', min: 0.5, max: 2 },
    stance: { label: 'Stance', min: -26, max: 6, def: 0 },
  },
  options: {
    age: { label: 'Age', values: ['grown', 'chick'] },
    bill: { label: 'Bill', values: ['slim', 'stub', 'stout', 'hook'] },
    crest: { label: 'Crest', values: ['none', 'brows', 'plumes'] },
  },
  patterns: ['emperor', 'king', 'hooded', 'bonnet', 'crested', 'blue', 'banded', 'mask', 'woolly'],
  shapedBy: ['pattern'],
  colors: { back: '#4b5563', belly: '#f6f1e3', head: '#22242b', dark: '#1d1f25', breast: '#f3d57a', patch: '#f0a62c', flipper: '#3a4250', lining: '#f3eee2', skin: '#d88a90', light: '#fbf8ef', crest: '#f2c531', eyes: '#4a2d1c', beak: '#2b2a2f', beakTip: '#2b2a2f', stripe: '#e5794f', mouth: '#b5615e', tongue: '#d98a86', legs: '#37353a', scale: '#1f1d21', claws: '#17161a' },
  breeds: {
    emperor: { label: 'Emperor', about: 'The biggest and the calmest: he has stood through a winter with an egg on his feet.', pattern: 'emperor' },
    king: { label: 'King', about: 'Slimmer than an emperor, louder in his colours, and aware of both.', size: 0.84, body: { bulk: 0.86, neck: 1.2, bill: 1.28, flippers: 1.08, head: 0.98, length: 1.02 }, pattern: 'king', colors: { back: '#7d8997', head: '#1e2026', breast: '#f5a93a', patch: '#f08418', flipper: '#6b7785', stripe: '#ee6f32' } },
    adelie: { label: 'Adelie', about: 'Black tie, white rings round the eyes, and a temper out of all proportion.', size: 0.62, body: { bulk: 0.98, neck: 0.82, head: 1.26, tail: 1.65, feet: 1.05, flippers: 1.06, bill: 0.9 }, options: { bill: 'stub' }, pattern: 'hooded', colors: { back: '#23262e', head: '#1c1e25', flipper: '#23262e', eyes: '#2a1d18', beak: '#3a2723', stripe: '#6d3a2c', legs: '#e3a79c', scale: '#b06a62' } },
    gentoo: { label: 'Bonnet penguin', about: 'A white band from eye to eye over the top of his head, an orange bill, and a broom for a tail.', size: 0.7, body: { neck: 1.02, head: 1.12, tail: 2, bill: 1.02, feet: 1.12, bulk: 0.95 }, options: { bill: 'stub' }, pattern: 'bonnet', colors: { back: '#2f343d', head: '#25282f', flipper: '#2f343d', beak: '#e8662b', stripe: '#e8662b', eyes: '#4a2a18', legs: '#ef9440', scale: '#b8561d' } },
    rockhopper: { label: 'Rockhopper', about: 'Red eyes, yellow eyebrows and no patience. He goes up the cliff in jumps, feet together.', size: 0.52, body: { neck: 0.72, head: 1.4, tail: 1.3, bulk: 1.02, feet: 1.12, legs: 1.08, flippers: 1.05 }, options: { bill: 'stout', crest: 'brows' }, pattern: 'crested', colors: { back: '#2b323d', head: '#1e222a', flipper: '#2b323d', eyes: '#d02a1e', beak: '#c2481f', stripe: '#d8622b', skin: '#e3a39a', legs: '#eda59b', scale: '#b0665f' } },
    macaroni: { label: 'Macaroni', about: 'His orange plumes meet over the bill, and he combs them with his foot.', size: 0.66, body: { neck: 0.84, head: 1.28, tail: 1.2, bulk: 1.08, bill: 1.15 }, options: { bill: 'stout', crest: 'plumes' }, pattern: 'crested', colors: { back: '#262b35', head: '#17191f', flipper: '#262b35', crest: '#f29a1f', eyes: '#8f2f22', beak: '#a04a24', stripe: '#b95d2c', skin: '#e88f92', legs: '#e89b95', scale: '#a85f5b' } },
    little: { label: 'Little blue', about: 'Knee-high, slate blue, and home by dark with all the others.', size: 0.34, body: { neck: 0.62, head: 1.42, bulk: 0.97, tail: 0.7, stance: -14, legs: 1.12, feet: 1.05, flippers: 1.1, length: 0.94 }, options: { bill: 'hook' }, pattern: 'blue', colors: { back: '#4f7396', head: '#567a9c', flipper: '#4a6c8f', dark: '#34506d', eyes: '#9aa7ab', beak: '#2f3238', beakTip: '#24262b', stripe: '#4a4a4c', legs: '#ecd2c6', scale: '#b58b80' }, manner: { tempo: 1.12 } },
    banded: { label: 'Banded', about: 'From an island where it is warm: pink about the bill, a black horseshoe on the breast, and usually in the shade.', size: 0.54, body: { neck: 0.86, head: 1.2, bulk: 0.9, tail: 0.95, bill: 1.12, flippers: 1.08 }, options: { bill: 'hook' }, pattern: 'banded', colors: { back: '#33343a', head: '#26262b', flipper: '#33343a', eyes: '#5e2f22', beak: '#35333a', beakTip: '#22212a', stripe: '#c98f86', skin: '#e79a92', legs: '#4a4246', scale: '#2a2427' } },
    chick: { label: 'Emperor chick', about: 'Grey flannel with a white mask. He is cold, he is hungry, and he says so.', size: 0.4, body: { bulk: 1, flippers: 0.8, tail: 0.6, bill: 0.82, feet: 1.05 }, options: { age: 'chick', bill: 'stub' }, pattern: 'mask', colors: { back: '#a9adb3', belly: '#d3d4d4', head: '#25262b', dark: '#25262b', flipper: '#9a9fa6', lining: '#c3c5c7', light: '#f7f5ef', eyes: '#1f1917', beak: '#26262a', stripe: '#3a3a40', legs: '#3d3c42' }, manner: { tempo: 1.18 } },
    woolly: { label: 'King chick', about: 'A brown fur coat, too big for him, and bigger than his mother in it.', size: 0.78, body: { bulk: 1.18, legs: 1.14, flippers: 0.92, head: 0.86, tail: 0.6, neck: 1.18, bill: 1.12, feet: 1 }, options: { age: 'chick', bill: 'slim' }, pattern: 'woolly', colors: { back: '#76533a', belly: '#8a6445', head: '#6e4d36', dark: '#543826', flipper: '#6a4932', lining: '#7e5a3f', light: '#a67c58', eyes: '#1f1613', beak: '#2c2624', stripe: '#4a3b35', legs: '#3f3835' }, manner: { tempo: 0.95 } },
  },
  fur: { len: 0.021, gap: 0.0062, much: 0.34, dark: 0.15, light: 0.12 },
  channels: { ...BIRD_CHANNELS, stripe: { kind: 'leather', color: 'stripe' }, crest: { kind: 'hair', color: 'crest' } },
  manner: { tail: 0, graze: 60 },
  gaits: { walk: { stride: 1.15, time: 1.0, lift: 0.26, down: 0.6, curl: 8, tip: 8, sway: 0.05 }, trot: { stride: 1.75, time: 0.62, lift: 0.3, curl: 8, tip: 10 }, stalk: { lift: 0.24, curl: 8, tip: 8 }, bound: { stride: 1.5, time: 0.62, lift: 0.3 } },
  clips: CLIPS,
  wear: WEAR,

  skeleton(t) {
    const j = jointsOf(t), w = j.wing, to = ([y0, z0]: [number, number], [y1, z1]: [number, number]) => (Math.atan2(z1 - z0, -(y1 - y0)) * 180) / Math.PI;
    // (a flipper has nothing to unfold: stretched is as it hangs, and `raise` lifts all of it)
    return bird(j, { bob: 0, waddle: chick(t) ? 3.6 : 4, legs: 'behind', neck: 0.4, fan: 8, droop: 7, open: { arm: to(w.shoulder, w.elbow), fore: to(w.elbow, w.wrist), hand: to(w.wrist, w.tip), quills: (w.lie ?? [0, 0, 0, 0, 0]) as [number, number, number, number, number] }, beat: { rate: 2.4, up: 50, down: 46, fold: 0 } });
  },

  flesh(k) {
    const f = k.flesh, t = k.traits, w = k.b('bulk'), deep = 0.35 + 0.65 * w, L = k.b('length'), hs = headOf(t), T = trunk(k), h = k.local('Head', hs), young = chick(t), n = k.skel.roles.neck.map((b) => k.j(b)), tr = k.j('Tail1'), nk = 0.5 + 0.5 * w;
    f.cell = 0.0135;
    f.tube({ part: 'trunk', bones: ['Chest', 'Body', 'Hips'], k: 0.05, keys: (young ? FLUFF : TRUNK).map(([z, y, s, b, d]) => ({ p: T(0, y, z * L), r: [s * w, d * deep, b * deep] as V3 })) });
    // the tail's root, a wedge
    f.tube({ part: 'trunk', bones: ['Hips'], k: 0.04, keys: [{ p: T(0, 0.04, -0.2 * L), r: [0.085 * w, 0.07, 0.06] }, { p: [0, tr[1] - 0.002, tr[2] + 0.01], r: [0.042, 0.026] }] });
    f.tube({ part: 'neck', bones: ['Chest', ...k.skel.roles.neck, 'Head'], k: 0.05, keys: [
      { p: [0, lerp(k.j('Chest')[1], n[0][1], 0.45), lerp(k.j('Chest')[2], n[0][2], 0.4)], r: [0.112 * nk, 0.098 * nk] }, { p: n[0], r: [0.081 * nk, 0.077 * nk] }, { p: n[1], r: [0.063 * (young ? 1.25 : 1), 0.063 * (young ? 1.25 : 1)] }, { p: h(0, 0.006, 0.006), r: [0.056 * hs, 0.06 * hs] },
    ] });
    const ball = (y: number, z: number, a: number, b: number, c: number, kk: number, turn = 0) => f.ball({ part: 'head', bone: 'Head', at: h(0, y, z), r: [a * hs, b * hs, c * hs], k: kk * hs, turn: [turn, 0, 0] });
    ball(0.034, 0.014, 0.0555, 0.052, 0.069, 0.03, 6);
    // it runs out to the bill, and has cheeks
    ball(0.02, 0.058, 0.031, 0.028, 0.046, 0.03, 8);
    f.both(() => f.ball({ part: 'head', bone: 'Head', at: h(0.024, 0.012, 0.026), r: [0.026 * hs, 0.027 * hs, 0.036 * hs], k: 0.022 * hs }));
    const e = k.j('LeftEye'), r = eyeOf(t);
    if (!young) f.both(() => f.ball({ part: 'head', bone: 'Head', at: [e[0] * 0.88, e[1] + r * 0.95, e[2] - r * 0.1], r: [r * 0.55, r * 0.42, r * 1.3], k: r * 0.9, turn: [t.options.crest === 'none' ? 4 : 16, 0, 0] }));
    // the flippers: flat blades, thick at the leading edge, bent a little at the elbow
    const [a, b, c] = ['LeftArm', 'LeftForearm', 'LeftHand'].map((q) => v3(k.j(q))), q = birdOf(k.skel).joints.wing, d = new Vector3(q.x[3], ...q.tip), fl = 0.4 + 0.6 * k.b('flippers'), fat = young ? 1.7 : 1;
    f.both(() => f.limb('flipper', 0.03, () => f.tube({ part: 'flipper', bones: ['LeftArm', 'LeftForearm', 'LeftHand'], side: [1, 0, 0.12], k: 0.03, cap: 0.7, keys: [
      { p: [a.x - 0.012, a.y + 0.012, a.z], r: [0.026 * fat, 0.044 * fl] }, { p: [lerp(a.x, b.x, 0.5) + 0.004, lerp(a.y, b.y, 0.5), lerp(a.z, b.z, 0.5) - 0.004], r: [0.0175 * fat, 0.049 * fl] }, { p: [b.x, b.y, b.z - 0.006], r: [0.0145 * fat, 0.056 * fl] }, { p: [c.x, c.y, c.z - 0.008], r: [0.0125 * fat, 0.052 * fl] }, { p: [lerp(c.x, d.x, 0.6), lerp(c.y, d.y, 0.6), lerp(c.z, d.z, 0.6) - 0.01], r: [0.0105 * fat, 0.041 * fl] }, { p: [d.x, d.y, d.z - 0.014], r: [0.0085 * fat, 0.021 * fl] },
    ] })));
    legs(k, { thigh: [0.066 * (0.5 + 0.5 * w), 0.07], drum: [0.04, 0.045], shank: 0.0245, toe: 0.0152 });
    f.finer('y', h(0, -0.03, 0)[1], h(0, 0.1, 0)[1], 1.4);
  },

  paint(p, c, t) {
    if (p.part === 'shank' || p.part === 'toe') { scales(p, c.legs, c.scale, 0.016); p.on = 'skin'; return; }
    const b = barb(p);
    if (b) return void p.set(c.back).tone(b.kind === 'tail' ? 0.78 : 0.9).tone(Math.abs(b.u) < 0.06 ? 1.3 : 1 - 0.2 * edge(Math.abs(b.u), 0.75, 0.15));
    paintCoat(p, c, t);
  },

  parts(k) {
    const t = k.traits, hs = headOf(t), h = k.local('Head', hs), young = chick(t), r = eyeOf(t), b = billOf(t), e = k.j('LeftEye'), T = trunk(k), L = k.b('length'), low = T(0, 0, -0.24 * L)[1];
    k.eye({ at: e, r, dir: [1, 0.02, young ? 0.62 : 0.5], iris: young ? 0.98 : t.pattern === 'crested' || t.pattern === 'blue' ? 0.86 : 0.92, pupil: young ? 0.82 : t.pattern === 'crested' ? 0.46 : 0.56, lid: young ? 6 : t.pattern === 'crested' ? 22 : 12, slant: t.options.crest === 'none' ? 2 : 14, rim: t.pattern === 'hooded' ? 0.1 : 0.24, glint: 0.28 });
    beak(k, { at: b.at, len: b.len, wide: b.wide, high: b.high, low: b.low, full: b.full, hook: b.hook, bend: b.bend, tip: b.tip, lower: 0.92, nostril: 0.3 });
    // the coloured plate along the lower half of the bill
    k.sides((s) => { const L1 = b.len, w = (f: number) => b.wide * Math.pow(Math.max(0, 1 - Math.pow(f, 1.7 / b.full)), b.full) * 0.86; k.cord('stripe', [-0.12, 0.1, 0.38, 0.64].map((f) => [s * w(Math.max(0, f)), b.at[1] - b.low * 0.42 * (1 - 0.4 * f) - L1 * b.bend * f * f, b.at[2] + L1 * f] as V3), [b.wide * 0.13, b.low * 0.4], k.on('Jaw'), { cols: 6 }); });
    const lock = { len: 0.03, wide: 0.0085, thick: 0.5, droop: 0.1 };
    if (young) {
      const o = { len: 0.05, wide: 0.0165, thick: 0.6, gap: 0.03, rise: 0.36, droop: 0.12, vary: 0.8 };
      k.shag((q) => (q.part === 'trunk' || (q.part === 'neck' && q.s < 0.86) ? 1 : q.part === 'thigh' ? 0.8 : 0), { ...o, way: (_p, n) => [n.x * 0.25, -1, n.z * 0.1] });
      k.shag((q) => (q.part === 'flipper' && q.s > 0.12 ? 0.9 : 0), { ...o, len: 0.034, wide: 0.012, gap: 0.027, way: () => [0, -1, -0.25] });
      k.shag((q) => (q.part === 'head' && Math.hypot(Math.abs(q.x) - e[0], q.y - e[1], q.z - e[2]) > r * 1.7 && q.z < b.at[2] - 0.012 ? 1 : 0), { ...o, len: 0.026, wide: 0.0105, gap: 0.022, rise: 0.26, way: (p, n) => [n.x * 0.2, p.y < h(0, 0.045, 0)[1] ? -0.9 : 0.1, -0.7] });
    } else {
      // so dense and so short that it only frays where it turns: round the feet, under the flippers, at the nape
      k.shag((q) => (q.part === 'trunk' || q.part === 'thigh' ? (q.y < low ? 0.95 : 0.16) : q.part === 'neck' ? 0.24 : 0), { ...lock, gap: 0.024, rise: 0.2, way: (_p, n) => [n.x * 0.2, -1, -0.12] });
      k.shag((q) => (q.part === 'flipper' && q.s > 0.2 && q.z < birdOf(k.skel).joints.wing.elbow[1] - 0.03 ? 0.7 : 0), { ...lock, len: 0.02, wide: 0.007, gap: 0.016, rise: 0.05, way: () => [0, -1, -0.5] });
    }
    const tl = 0.15 * k.b('tail');
    tailFan(k, { n: young ? 7 : 11, len: (m) => tl * (1 - 0.42 * m), wide: 0.0125, open: 13, tent: 34, tip: 0.18, droop: -0.03, coverts: 1, root: 0.032 });
    if (t.options.crest === 'brows') brows(k, h, hs);
    if (t.options.crest === 'plumes') plumes(k, h, hs);
    claws(k, 0.024, 0.0072);
    webs(k, 0.9, 0.007);
    places(k, young ? [0.034, 0.028] : [0.006, 0.004]);
    const [, by, bz] = k.j('Body');
    k.anchor('water', { bone: 'Body', at: [0, by, bz - 0.09], up: [0, 0, -1], ahead: [0, 1, 0], r: 0.17 });
  },
});

const eyeOf = (t: Traits): number => (chick(t) ? 0.0225 : t.pattern === 'emperor' || t.pattern === 'king' ? 0.0168 : 0.0186) * headOf(t);

// ---- its colours -----------------------------------------------------------------------------------------------------------------------------------
/** Where a place is on the trunk however it leans: how far along it (0 its middle, 0.3 the shoulders) and how far round, degrees (0 the belly's middle, 180 the back's). */
function onTrunk(p: Spot, t: Traits): [number, number] {
  const { body: b, chest: h, hips } = jointsOf(t), a = Math.atan2(h[0] - hips[0], h[1] - hips[1]), c = Math.cos(a), s = Math.sin(a), y = p.y - b[0], z = p.z - b[1];
  return [(z * c + y * s) / t.body.length, (Math.atan2(Math.abs(p.x), -(y * c - z * s)) * 180) / Math.PI];
}
function paintCoat(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const pat = t.pattern, hs = headOf(t), J = jointsOf(t), x = Math.abs(p.x) / hs, y = (p.y - J.head[0]) / hs, z = (p.z - J.head[1]) / hs, ey = (J.eye[1] - J.head[0]) / hs, ez = (J.eye[2] - J.head[1]) / hs, head = p.part === 'head' || p.on === 'lid', neck = p.part === 'neck', [v, a] = onTrunk(p, t), big = pat === 'emperor' || pat === 'king', young = chick(t);
  const wob = 5 * (noise(p.x, p.y, p.z, 0.05, 3) - 0.5);
  if (p.part === 'flipper') {
    const out = edge(p.nx * Math.sign(p.x) + 0.25 * (noise(p.x, p.y, p.z, 0.03, 5) - 0.5), young ? -2 : -0.12, 0.22), tail = J.wing.elbow[1] - (young ? 1 : 0.043);
    p.set(c.lining).mix(c.flipper, out);
    // a white hem on the trailing edge, a dark one inside at the leading edge and the tip
    if (!young) {
      p.mix(c.light, 0.95 * out * (1 - edge(p.z, tail + (J.wing.tip[1] - J.wing.elbow[1]) * clamp((J.wing.elbow[0] - p.y) / 0.22, 0, 1), 0.006)) * (big ? 0 : 1));
      p.mix(c.flipper, (1 - out) * Math.max(edge(p.z, J.wing.elbow[1] + 0.034, 0.012), 1 - edge(p.y, J.wing.tip[0] + 0.045 + wob * 0.002, 0.012)));
    }
    return void coatOf(p, out, young);
  }
  if (young && pat === 'woolly') { p.set(c.belly).mix(c.back, 0.75 * edge(a, 95 + wob * 3, 30)); if (head) p.set(c.head).mix(c.dark, 0.5 * edge(z, ez + 0.02, 0.03)); return void coatOf(p, 0.6, true); }
  if (young) {
    p.set(c.belly).mix(c.back, 0.8 * edge(a, 82 + wob * 3, 40));
    if (head || (neck && p.s > 0.42)) {
      // a white mask on a black hood
      const m = Math.min(Math.hypot((y - 0.018) / 0.05, (z - 0.04) / 0.056), Math.hypot((y + 0.008) / 0.036, (z - 0.05) / 0.05));
      p.set(c.head).mix(c.light, 1 - edge(m + (y > ey + 0.03 ? 0.2 : 0), 1, 0.08));
      if (neck) p.mix(c.back, 1 - edge(p.s, 0.5 + 0.03 * Math.sin(p.round * 0.09), 0.05));
    }
    return void coatOf(p, 0.5, true);
  }
  // white in front, dark behind: the line between them runs in at the shoulders and out over the thighs
  const side = lerp(lerp(104, 86, smoothstep(-0.28, -0.1, v)), 70, smoothstep(0.05, 0.27, v)) + wob * (big ? 0.5 : 1), dark = edge(a, side, 3), thigh = p.part === 'thigh';
  p.set(c.belly).mix(c.back, thigh ? edge(a, 112, 8) : dark);
  if (big) {
    // a black line between the two, and the yellow of the breast from the neck down
    const sun = smoothstep(pat === 'king' ? 0.1 : 0.06, 0.36, neck ? 0.36 : v), black = (1 - edge(Math.abs(a - side), 5, 4)) * smoothstep(-0.3, -0.18, v);
    p.mix(c.breast, (pat === 'king' ? 1 : 0.8) * sun * (1 - dark)).mix(c.dark, 0.95 * black * (neck ? 0 : 1));
    if (neck || head) {
      const j0 = J.neck[0], f = clamp((p.y - j0[0]) / (J.head[0] - j0[0]), -1, 1.4), front = a < 90;
      // the hood comes to a point on the throat; behind it goes over into the back
      const hood = head ? 1 : front ? edge(f, 0.62 - 0.46 * Math.pow(clamp(1 - a / 48, 0, 1), 0.8), 0.03) : edge(f, 0.35, 0.5);
      if (neck) p.set(c.belly).mix(c.breast, (pat === 'king' ? 1 : 0.85) * smoothstep(-0.6, 0.2, f)).mix(c.back, edge(a, 98 + 10 * (1 - clamp(f, 0, 1)), 10));
      p.mix(c.head, hood);
      // the patch behind the ear: open below on an emperor, a drop with a black edge on a king
      const pz = z + 0.02 + (pat === 'king' ? 0.1 * Math.max(0, -0.02 - y) : 0.0), d = Math.hypot((y + 0.026) / (y > -0.026 ? 0.045 : pat === 'king' ? 0.062 : 0.09), pz / lerp(pat === 'king' ? 0.021 : 0.03, 0.036, smoothstep(0.02, -0.06, y)));
      if (x > 0.012) { p.mix(c.dark, pat === 'king' ? 1 - edge(d, 1.22, 0.08) : 0); p.mix(c.patch, 1 - edge(d, 1, pat === 'king' ? 0.08 : 0.3)); if (pat === 'emperor') p.mix(c.breast, 0.8 * (1 - edge(d, 1, 0.3)) * smoothstep(0.0, -0.09, y)); }
    }
    return void coatOf(p, dark, false);
  }
  const hood = head ? 1 : neck ? edge(p.s, pat === 'hooded' || pat === 'bonnet' ? 0.24 + 0.1 * Math.sin((a * Math.PI) / 180) : 0.4 + 0.12 * Math.cos((a * Math.PI) / 180), 0.02) : 0;
  if (neck) p.set(c.belly).mix(c.back, dark);
  if (pat === 'blue') {
    // slate over white, the line between them through the eye
    if (head) p.set(c.belly).mix(c.head, edge(y + 0.0025 * wob, ey - 0.012 + Math.max(0, ez - z) * -0.5, 0.012));
    if (neck) p.set(c.belly).mix(c.head, edge(a, 74 + 14 * (1 - p.s), 7));
    p.mix(c.dark, 0.45 * edge(noise(p.x * 1.6, p.y * 0.5, p.z * 1.6, 0.012, 7), 0.66, 0.1) * (head ? edge(y, ey, 0.01) : dark));
    return void coatOf(p, dark, false);
  }
  p.mix(c.head, hood);
  if (pat === 'hooded' && (head || neck)) { const d = Math.hypot(x - J.eye[0] / hs, y - ey, z - ez) * hs; p.mix(c.light, 1 - edge(d, eyeOf(t) * 1.62, 0.003)); }
  if (pat === 'bonnet' && head) {
    // from over one eye to the other across the crown, wide at the eye, and a sprinkling behind it
    const up = clamp((y - ey) / 0.045, 0, 1), d = Math.abs(z - ez + 0.012 + 0.03 * up) - lerp(0.031, 0.019, up);
    p.mix(c.light, (1 - edge(d, 0, 0.006)) * edge(y, ey - 0.004, 0.008));
    p.mix(c.light, 0.8 * edge(1 - cells(p.x, p.y, p.z, 0.016, 3).d, 0.82, 0.08) * (y > ey - 0.01 && z < ez ? 1 : 0));
  }
  if (pat === 'crested' && head) { const g = Math.hypot((y - 0.004) / 0.027, (z - 0.092) / 0.03); p.mix(c.skin, 0.9 * (1 - edge(g, 1, 0.12))); }
  if (pat === 'banded') {
    // white from the bill over the eye, round behind the cheek and down to the throat; bare pink round the bill
    if (head || neck) { const d = Math.hypot((y + 0.004) / 0.052, (z - 0.05) / 0.066), w = 0.1 + 0.05 * edge(-y, 0.02, 0.05); if (x > 0.006) p.mix(c.light, (1 - edge(Math.abs(d - 1), w, 0.05)) * (z < 0.085 ? 1 : 0)); if (neck && a < 70 && p.s < 0.62) p.mix(c.belly, 1 - hood); const g = Math.hypot((y - 0.012) / 0.026, (z - 0.092) / 0.036, x / 0.05); p.mix(c.skin, 1 - edge(g + 0.3 * (noise(p.x, p.y, p.z, 0.014, 2) - 0.5), 1, 0.1)); }
    // the horseshoe: across the breast and down both flanks
    if (!neck && !head && !thigh) {
      const arch = 0.215 - 0.00001 * a * a, over = 1 - edge(Math.abs(v - arch), 0.017, 0.006), down = (1 - edge(Math.abs(a - (side - 17)), 5.5, 2.5)) * (v < arch && v > -0.24 ? 1 : 0);
      p.mix(c.dark, Math.max(a < side ? over : 0, down));
      p.mix(c.dark, 0.9 * (a < side - 26 && v < 0.16 && v > -0.2 ? edge(1 - cells(p.x, p.y, p.z, 0.05, 8).d, 0.86, 0.05) : 0));
    }
  }
  coatOf(p, Math.max(dark, hood), false);
}
/** Tiny feathers lying on each other like scales: seen on the dark of it, hardly on the white. */
function coatOf(p: Spot, dark: number, young: boolean): void {
  if (young || p.part === 'head' || p.on === 'lid') return void p.tone(0.96 + 0.1 * cloud(p.x, p.y, p.z, 0.03, 4));
  const [rim, id] = scallops(p, 0.026, 13);
  p.tone(1 - (0.05 + 0.17 * dark) * rim).tone(1 + (id - 0.5) * (0.04 + 0.13 * dark));
}

// ---- what only some have --------------------------------------------------------------------------------------------------------------------------
/** A rockhopper's: a yellow line over each eye that ends in long loose feathers out behind it, and black spikes on the crown. */
function brows(k: Kit, h: (x: number, y: number, z: number) => V3, hs: number): void {
  const s0 = k.on('Head');
  k.sides((s) => {
    for (let i = 0; i < 6; i++) { const f = i / 5, p = k.flesh.onto(h(s * lerp(0.03, 0.05, f), lerp(0.055, 0.068, f), lerp(0.085, 0.03, f))); k.lock(p.p, [s * 0.25, 0.22, -1], { len: 0.032 * hs, wide: 0.0068 * hs, thick: 0.7, skin: s0, sink: 'crest' }); }
    for (let i = 0; i < 9; i++) { const f = i / 8, p = k.flesh.onto(h(s * 0.052, 0.062 + 0.012 * Math.sin(i * 2.1), 0.022 - 0.02 * f)); k.lock(p.p, [s * (1.15 - 0.4 * f), 0.75 - 0.95 * f + 0.2 * Math.sin(i * 3.3), -0.95 - 0.3 * f], { len: (0.078 + 0.034 * Math.sin(i * 1.9)) * hs, wide: 0.0062 * hs, thick: 0.55, droop: 0.42, skin: s0, sink: 'crest', points: 6 }); }
  });
  for (let i = 0; i < 26; i++) { const q = i * 2.399, r = 0.034 * Math.sqrt((i + 0.5) / 26), p = k.flesh.onto(h(Math.sin(q) * r * 1.2, 0.09, 0.006 + Math.cos(q) * r)); k.lock(p.p, [Math.sin(q) * 0.5, 1, -0.55 + 0.25 * Math.cos(q)], { len: (0.034 + 0.012 * Math.sin(i * 1.7)) * hs, wide: 0.0068 * hs, thick: 0.7, skin: s0 }); }
}
/** A macaroni's: orange plumes from the middle of the forehead, combed back over the eyes and drooping. */
function plumes(k: Kit, h: (x: number, y: number, z: number) => V3, hs: number): void {
  const s0 = k.on('Head');
  k.sides((s) => { for (let i = 0; i < 24; i++) { const f = i / 23, row = i % 3, p = k.flesh.onto(h(s * (0.006 + 0.034 * f), 0.075 + 0.004 * row, 0.07 - 0.034 * f)); k.lock(p.p, [s * (0.35 + 0.65 * f), 0.5 - 0.3 * f + 0.1 * row, -1], { len: (0.105 + 0.034 * Math.sin(i * 1.7)) * hs, wide: 0.0084 * hs, thick: 0.55, droop: 0.4 + 0.2 * f, curl: 0.06 * Math.sin(i * 2.3), skin: s0, sink: 'crest', points: 6 }); } });
}
