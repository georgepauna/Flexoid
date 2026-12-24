import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { sweep } from '../../core/builder';
import { clamp, lerp, TAU } from '../../core/math';
import { ball, lathe, sheet } from '../../core/prims';
import { alive, breathe, claws, drawIn, fidget, gaze, go, jaws, palps, sit, tail as hind, wrist } from '../clips/crawler';
import { bring, clawEdge, crawl, crawler, crawlerOf, CrawlerJoints, CrawlLeg, gloss, joints, legOf, legs, LEGS, lift, onLegs, orb, pincers, pits, places, point, show, spines, tips } from '../crawlers';
import { grime, lantern, lay, plate, scars, seams } from '../creepers';
import { basis, clasp, clip, frame, hoop, over, roam, tie } from '../insects';
import { curve, Kit } from '../kit';
import { cloud, edge, noise, RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import type { Skel, V3, YZ } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';

const DEG = Math.PI / 180, PLATES = 7;
const whip = (t: Traits): boolean => t.options.tail === 'whip';
/** The measures that bones, flesh, parts and paint have in common, before the legs lift it. */
function plan(t: Traits) {
  const b = (n: string) => t.body[n] ?? 1, w = b('wide'), h = b('head') * (1 + 0.08 * t.toon), c = b('claws'), big = t.options.big, sizes: [number, number] = big === 'left' ? [c * 1.28, c * 0.86] : big === 'right' ? [c * 0.86, c * 1.28] : [c, c];
  // the hind body: where its plates begin and end; half as wide, high and deep as it is along it
  const z0 = -0.06, z1 = z0 - 0.33 * b('long'), y0 = 0.158, eye = 0.043 * h * b('eyes');
  const girth = (v: number): V3 => { const k = [[0, 0.112, 0.062, 0.05], [0.2, 0.128, 0.07, 0.054], [0.45, 0.137, 0.074, 0.056], [0.7, 0.122, 0.068, 0.052], [0.9, 0.086, 0.054, 0.045], [1, 0.062, 0.044, 0.04]], i = Math.min(k.length - 2, k.findIndex((_, j) => j === k.length - 2 || v < k[j + 1][0])), u = clamp((v - k[i][0]) / (k[i + 1][0] - k[i][0]), 0, 1), q = (n: number) => lerp(k[i][n], k[i + 1][n], u), fat = 0.55 + 0.45 * w; return [q(1) * w, q(2) * fat, q(3) * fat]; };
  // the tail: which way each piece goes (0 straight back, 90 up, 180 forward over the back) and how long it is
  const T = b('tail'), ways = whip(t) ? [30, 44, 50, 46, 38, 28] : [30, 58, 92, 126, 160, 196], longs = whip(t) ? [0.05, 0.05, 0.13, 0.16, 0.16, 0.15].map((v) => v * T) : [0.09, 0.094, 0.102, 0.114, 0.134].map((v) => v * T).concat(0.078 * b('sting')), tail: YZ[] = [[y0 + 0.002, z1 + 0.012]];
  ways.forEach((a, i) => { const [y, z] = tail[i]; tail.push([y + Math.sin(a * DEG) * longs[i], z - Math.cos(a * DEG) * longs[i]]); });
  return { b, w, h, sizes, z0, z1, y0, eye, girth, ways, tail, thickTail: 0.039 * b('fat') };
}
const leg = (hip: V3, way: number, knee: YZ, ankle: YZ, foot: number, toe = 0, k = 1): CrawlLeg => ({ hip, way, knee: [knee[0] * k, hip[1] + (knee[1] - hip[1]) * Math.sqrt(k)], ankle: [ankle[0] * k, ankle[1]], foot: foot * k, toe });
function bones(t: Traits): CrawlerJoints {
  const { b, w, h, sizes, z0, z1, y0, eye, tail } = plan(t), a = b('arms'), H = (x: number, y: number, z: number): V3 => [x * h, y0 + y * h, 0.07 + z * h], fw = 0.6 + 0.4 * w, D = 0.27;
  const wr: V3 = [0.09 * fw + 0.1 * a, Math.max(y0 + 0.005, 0.062 * Math.max(...sizes) * b('grip') + 0.03), 0.125 + 0.21 * a], way = new Vector3(-0.32, -0.04, 1).normalize(), claw = (d: number, u: number): V3 => [wr[0] + way.x * d + 0.45 * u, wr[1] + way.y * d + 0.85 * u, wr[2] + way.z * d];
  return {
    body: [y0, 0], head: [y0, 0.07],
    abdomen: [[y0, z0], [y0, lerp(z0, z1, 0.5)], [y0, z1]],
    tail,
    eye: H(0.047, 0.056 + 0.12 * (eye / h - 0.043), 0.083),
    jaws: [H(0.03, -0.008, 0.1), H(0.022, -0.036, 0.175)],
    arms: { at: [[0.07 * fw, y0 - 0.012, 0.11], [0.08 * fw + 0.115 * a, y0 + 0.058, 0.115 + 0.075 * a], wr, claw(D * lerp(0.4, 0.5, clamp(b('grip') - 0.6, 0, 1)), 0.02 * b('grip')), claw(D, 0)], size: sizes },
    legs: [
      leg([0.082 * fw, 0.14, 0.085], 44, [0.115, 0.232], [0.225, 0.105], 0.28, 6, whip(t) ? 1.6 : 1),
      leg([0.1 * fw, 0.14, 0.035], 15, [0.135, 0.248], [0.262, 0.108], 0.325),
      leg([0.102 * fw, 0.14, -0.015], -17, [0.15, 0.255], [0.292, 0.112], 0.365),
      leg([0.094 * fw, 0.14, -0.062], -47, [0.17, 0.26], [0.335, 0.115], 0.42, -5),
    ],
    mouth: [y0 - 0.035, 0.215],
  };
}


// ---- how it moves -----------------------------------------------------------------------------------------------------------------------------
const WAYS = new WeakMap<Skel, number[]>(), BIG = 22;
interface TailWay {
  /** Which way its root goes (0 straight back, 90 up), how much further round its last ring has bent, and the sting after that. */
  root: number; curl: number; tip?: number;
  /** All of it swung to its left and leant over to the left, and bent to the left along its length. */
  left?: number; lean?: number; sweep?: number;
  /** A shiver that runs out along it, degrees, and where in its round it is. */
  wave?: number; at?: number;
}
/** The tail, by which way its rings go, however it is modelled. The thread of a whip scorpion does the same more gently. */
function tail(p: APose, o: TailWay): APose {
  const ways = WAYS.get(p.skel)!, thin = ways[1] < 50, b = p.skel.roles.tail;
  lay(p, b, (i) => {
    const w = (o.wave ?? 0) * wave((o.at ?? 0) - i * 0.17), a = thin ? o.root + o.curl * 0.13 * Math.sin((Math.PI * i) / 4.4) + w * 1.8 : (i < 5 ? o.root + (o.curl * i) / 4 : o.root + o.curl + (o.tip ?? 36)) + w;
    return { up: ways[i] - a, left: -((o.sweep ?? 0) * (i + 1)) / b.length * (thin ? 0.7 : 1) };
  });
  const root = p.turns.get(b[0])!;
  if (o.lean) root.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -o.lean * DEG));
  if (o.left) root.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -o.left * DEG));
  return p;
}
const REST: TailWay = { root: 30, curl: 130, tip: 36 }, LAID: TailWay = { root: -4, curl: 10, tip: 24, sweep: 128 }, LIMP: TailWay = { root: 3, curl: -10, tip: 4, sweep: 58 };
const mix = (a: TailWay, b: TailWay, k: number): TailWay => { const q = (n: keyof TailWay) => lerp(a[n] ?? (n === 'tip' ? 36 : 0), b[n] ?? (n === 'tip' ? 36 : 0), k); return { root: q('root'), curl: q('curl'), tip: q('tip'), left: q('left'), lean: q('lean'), sweep: q('sweep') }; };
/** What the tail does in the clips every crawler has. */
const TAILS: Record<string, (t: number, u: number) => TailWay> = {
  Idle: (t, u) => ({ root: 30 + 2.5 * wave(u * 3), curl: 130 + 4 * wave(u * 3 + 0.15), tip: 36 + 16 * hold(t, 2.2, 2.3, 2.4, 2.6) + 16 * hold(t, 2.65, 2.75, 2.85, 3.1), left: 5 * wave(u + 0.1), lean: 5 * wave(u + 0.3) }),
  LookAround: (t, u) => ({ root: 34 + 2 * wave(u * 3), curl: 130, left: -8 * hold(t, 0.7, 1.2, 2.4, 2.9) + 9 * hold(t, 2.9, 3.4, 4.9, 5.4), lean: 4 * wave(u) }),
  Alert: (t, u) => ({ root: 54, curl: 118 + 3 * wave(u * 2), tip: 42, left: 4 * wave(u), wave: 1.2, at: t * 7 }),
  Walk: (_t, u) => ({ root: 37 + 3 * wave(u * 2), curl: 124 + 5 * wave(u * 2 - 0.15), left: 6 * wave(u + 0.12), lean: 4 * wave(u - 0.1) }),
  Run: (_t, u) => ({ root: 24 + 4 * wave(u * 2), curl: 116 + 9 * wave(u * 2 - 0.2), tip: 30, left: 8 * wave(u + 0.12), lean: 6 * wave(u - 0.1) }),
  WalkBack: (_t, u) => ({ root: 48, curl: 126 + 4 * wave(u * 2), tip: 42, left: 5 * wave(u) }),
  TurnLeft: (_t, u) => ({ root: 36, curl: 126 + 3 * wave(u * 2), left: -11, sweep: -12 }),
  TurnRight: (_t, u) => ({ root: 36, curl: 126 + 3 * wave(u * 2), left: 11, sweep: 12 }),
  SideLeft: (_t, u) => ({ root: 36, curl: 126 + 3 * wave(u * 2), lean: -9 }),
  SideRight: (_t, u) => ({ root: 36, curl: 126 + 3 * wave(u * 2), lean: 9 }),
  Sneak: (_t, u) => ({ root: 10 + 2 * wave(u * 2), curl: 146, tip: 26, left: 7 * wave(u) }),
  Jump: (t) => ({ root: 30 - 12 * hold(t, 0, 0.26, 0.3, 0.46) + 22 * hold(t, 0.36, 0.5, 0.8, 1.05) - 8 * hold(t, 1, 1.16, 1.2, 1.4), curl: 130 + 14 * hold(t, 0, 0.26, 0.3, 0.46) - 46 * hold(t, 0.38, 0.56, 0.84, 1.08) + 18 * hold(t, 1.02, 1.18, 1.22, 1.4) }),
  LieDown: (t) => mix(REST, EASY, ramp(t, 0.2, 1.4)),
  Lie: (t, u) => ({ ...EASY, curl: EASY.curl + 4 * wave(u * 2), tip: 34 + 14 * hold(t, 3.8, 3.9, 4, 4.3) }),
  FallAsleep: (t) => mix(EASY, LAID, ramp(t, 0.5, 2.3)),
  Sleep: (_t, u) => ({ ...LAID, sweep: LAID.sweep! + 3 * wave(u) }),
  GetUp: (t) => mix(EASY, REST, ramp(t, 0, 1)),
  EatStart: (t) => mix(REST, { root: 40, curl: 128 }, ramp(t, 0, 0.7)),
  Eat: (_t, u) => ({ root: 40 + 2 * wave(u * 3), curl: 128 + 4 * wave(u * 3 - 0.15), left: 5 * wave(u), lean: 5 * wave(u + 0.25) }),
  EatEnd: (t) => mix({ root: 40, curl: 128 }, REST, ramp(t, 0.1, 0.8)),
  Drink: (_t, u) => ({ root: 46, curl: 122 + 3 * wave(u * 6), lean: 5 * wave(u) }),
  Groom: (_t, u) => ({ root: 32, curl: 130 + 3 * wave(u * 4), lean: 8 * wave(u) }),
  Happy: (_t, u) => ({ root: 46 + 6 * Math.abs(wave(u * 2)), curl: 116, tip: 40, lean: 17 * wave(u * 2 - 0.08), left: 8 * wave(u * 2) }),
  Scared: (t) => ({ root: 26, curl: 158, tip: 24, wave: 1.6, at: t * 10 }),
  ShakeOff: (t) => { const f = hold(t, 0.25, 0.4, 0.95, 1.2) * wave(t * 6 - 0.5); return { root: 34, curl: 126, lean: 20 * f, sweep: 26 * f }; },
  Stretch: (t) => mix(REST, { root: 66, curl: 48, tip: 10 }, hold(t, 0.2, 1, 1.5, 2.3)),
  Hurt: (t) => { const k = keys(t, [[0, 0], [0.1, 1], [0.3, 0.6], [0.6, -0.1], [0.75, 0]]); return { root: 30 + 16 * k, curl: 130 - 42 * k, lean: -16 * k, sweep: -20 * k }; },
  // (straight out behind while it is on its side, to the ground when it is over)
  Die: (t) => mix(mix(REST, { root: 9, curl: 6, tip: 12 }, ramp(t, 0.15, 0.6)), LIMP, ramp(t, 0.98, 1.6)),
  Dead: () => LIMP,
}, EASY: TailWay = { root: 12, curl: 118, tip: 34, sweep: 34 };
/** The longest legs of a whip scorpion are no legs: held out ahead, they feel the way by turns. */
function antennae(p: APose, u: number, n = 2, k = 1): void {
  for (const [s, d] of [['L', 0], ['R', 0.5]] as const) point(p, s + 1, k, { way: 58 + 13 * wave(u * n + d), up: -6 + 9 * wave(u * n * 2 + d), far: 0.9 });
}
const STILL = /^(Scared|Sleep|Die|Dead|Stretch|Groom)$/;
const PLAN = over((p, t, u, a, name) => {
  const f = TAILS[name];
  if (f) tail(p, f(t, u));
  if (whipped(a) && !STILL.test(name)) antennae(p, u, name === 'Run' ? 1 : 2, name === 'FallAsleep' ? 1 - ramp(t, 0.4, 1.6) : 1);
  // it lies flat, its feet out: what sits on its head is not to have knees through it
  const flat = name === 'Lie' ? 1 : name === 'LieDown' ? ramp(t, 0.1, 1.1) : name === 'GetUp' ? 1 - ramp(t, 0, 1) : name === 'FallAsleep' ? 1 - ramp(t, 0.5, 2) : 0;
  if (flat) drawIn(p, flat, -0.36);
  // (its knees stand out further than the plan has room for as it is thrown over)
  if (name === 'Die') p.y += 0.45 * hold(t, 0.35, 0.72, 0.88, 1.12);
  // it carries its pincers
  if (name === 'Walk' || name === 'Run' || name === 'Sneak') lift(p, a.L, 'A', 1, { up: 0.3 + 0.08 * wave(u * 2 + 0.2), out: name === 'Sneak' ? 0 : 0.12, ahead: name === 'Sneak' ? 0.25 : 0 });
});
const whipped = (a: ClipContext): boolean => a.options.tail === 'whip';
const EIGHT = { L1: 0, R2: 0.05, L3: 0.11, R4: 0.17, R1: 0.5, L2: 0.55, R3: 0.61, L4: 0.67 };
/** The sting drawn back over it, `k`, and brought down before its face, `s`. */
function strike(p: APose, k: number, s: number): void {
  hind(p, { up: 10 * k + 46 * s, curl: 14 * s });
  tail(p, mix(mix(REST, { root: 66, curl: 74, tip: 58 }, k), { root: 97, curl: 56, tip: 46 }, s));
}
/** Sat up on its hind legs, `k` of the way, its pincers beside its face and not before it. */
function seated(p: APose, a: ClipContext, k: number, u = 0): void {
  sit(p, a, k);
  tail(p, mix(REST, { root: 52 + 2 * wave(u * 2), curl: 118 + 4 * wave(u * 2 - 0.1), left: 6 * wave(u), lean: 6 * wave(u + 0.2) }, k));
  for (const [s, d] of [['L', 0], ['R', 0.5]] as const) point(p, s + 'A', k, { way: 32 + 4 * wave(u + d), up: -44 + 5 * wave(u * 2 + d), far: 0.82 });
  if (whipped(a)) antennae(p, u, 3);
}
const CLIPS: Record<string, AnimalClip> = {
  SitDown: clip('Sit down', 'rest', 1, false, (p, t, _u, a) => { seated(p, a, keys(t, [[0, 0], [0.7, 1.05], [1, 1]])); gaze(p, { up: -5 * ramp(t, 0.3, 0.9) }); }, { into: 'Sit' }),
  Sit: clip('Sit', 'rest', 5, true, (p, t, u, a) => { seated(p, a, 1, u); breathe(p, u * 2); fidget(p, u, 3, 0.8); gaze(p, { left: 12 * wave(u), up: -8 + 3 * wave(u + 0.3), tilt: 7 * wave(u + 0.2) }); p.blink(blinks(t, 0.8, 2.7, 4.2)); }),
  StandUp: clip('Stand up from sitting', 'rest', 0.9, false, (p, t, _u, a) => seated(p, a, keys(t, [[0, 1], [0.7, -0.04], [0.9, 0]])), { into: 'Idle' }),
  Call: clip('Hiss and rattle', 'voice', 1.9, false, (p, t, u, a) => {
    // it has no voice: it rubs its pincers on each other before its face, and its tail stands up and rattles
    const k = hold(t, 0.02, 0.3, 1.4, 1.8), r = k * wave(t * 5.5), m = crawlerOf(p.skel).mouth;
    p.up += 10 * k;
    p.y += 0.16 * k;
    hind(p, { up: -4 * k });
    tail(p, { ...mix(REST, { root: 56, curl: 112, tip: 44 }, k), wave: 3.4 * k, at: t * 12 });
    for (const [s, g] of [['L', 1], ['R', -1]] as const) { bring(p, s + 'A', k, [0.075 - 0.012 * r * g, m[1] + 0.03 + 0.03 * r * g, m[2] + 0.13]); wrist(p, { out: -30 * k, up: 10 * r * g }, s); claws(p, 4 + 12 * k * Math.max(0, r * g), s); }
    jaws(p, 0.5 * k + 0.3 * k * wave(t * 9));
    gaze(p, { up: 3 * k });
    if (whipped(a)) antennae(p, u, 3);
    p.blink(0.25 * k);
  }, { marks: { call: 0.3 } }),
  Threaten: clip('Threaten', 'fight', 2.4, true, (p, t, u, a) => {
    // everything it has, up and open
    const rock = wave(u), snap = (d: number) => hold(t, d, d + 0.08, d + 0.1, d + 0.16);
    p.up += 15;
    p.y += 0.3;
    p.z -= 0.12;
    p.x += 0.12 * rock;
    p.roll -= 3 * rock;
    for (const [s, g] of [['L', 1], ['R', -1]] as const) { point(p, s + 'A', 1, { way: 26 + 5 * wave(u * 2) * g, up: 38 + 7 * wave(u * 2 + 0.25) * g, far: 0.97 }); claws(p, 42 - 38 * (s === 'L' ? snap(0.5) + snap(0.75) : snap(1.6) + snap(1.85)), s); wrist(p, { up: 10 }, s); }
    tail(p, { root: 56, curl: 108 + 4 * wave(u * 2), tip: 44, wave: 1.8, at: t * 10, left: 5 * rock, lean: -5 * rock });
    jaws(p, 0.7 + 0.2 * wave(t * 5));
    gaze(p, { up: -6 });
    if (whipped(a)) antennae(p, u, 2);
    p.blink(0.26);
    breathe(p, u * 3, 0.6);
  }),
  Attack: clip('Seize', 'fight', 1.05, false, (p, t) => {
    // both pincers shut on it at once, and the sting is there to be going on with
    const w = hold(t, 0, 0.26, 0.29, 0.46), s = hold(t, 0.28, 0.48, 0.58, 1);
    p.z += -0.34 * w + 0.75 * s;
    p.y += 0.06 * w - 0.12 * s;
    p.up += 13 * w - 7 * s;
    for (const [i, d] of [['L', 0], ['R', 6]] as const) { point(p, i + 'A', Math.max(w, s), { way: lerp(26, 76, s), up: lerp(40, -2, s) + d, far: lerp(0.66, 0.97, s) }); claws(p, 4 + 42 * hold(t, 0.08, 0.27, 0.45, 0.5), i); }
    tail(p, mix(REST, { root: 62, curl: 96, tip: 52 }, Math.max(w, 0.8 * s)));
    jaws(p, 0.7 * hold(t, 0.3, 0.5, 0.7, 0.95));
    p.blink(0.3 * s);
  }, { marks: { bite: 0.49 } }),
  Sting: clip('Sting', 'fight', 1.6, false, (p, t) => {
    // it holds on with the pincers, draws the tail back, and over it comes; twice, to be sure
    const w = hold(t, 0.02, 0.34, 0.38, 0.52), s = keys(t, [[0.38, 0], [0.52, 1], [0.64, 1], [0.74, 0.72], [0.84, 1.02], [0.98, 1], [1.4, -0.05], [1.6, 0]]), f = hold(t, 0.38, 0.5, 1, 1.4), q = clamp(s, 0, 1.05);
    p.z += -0.28 * w + 0.5 * f;
    p.y += -0.1 * w + 0.1 * f;
    p.up += 6 * w - 12 * f;
    strike(p, Math.max(w, keys(t, [[0.36, 0], [0.4, 1], [1.05, 1], [1.45, 0]])), q);
    for (const [i, d] of [['L', 0], ['R', 5]] as const) { point(p, i + 'A', hold(t, 0.02, 0.3, 1.05, 1.5), { way: lerp(40, 70, f), up: lerp(22, -8, f) + d, far: lerp(0.8, 0.95, f) }); claws(p, 4 + 34 * hold(t, 0.05, 0.25, 0.4, 0.48), i); }
    jaws(p, 0.6 * f);
    gaze(p, { up: 10 * f });
    p.blink(0.35 * f);
  }, { marks: { sting: 0.52 }, tempo: false }),
  Snip: clip('Snip, snip', 'tricks', 2.4, true, (p, t, u, a) => {
    // as a barber does: one pincer after the other, up and down before it, and never quite where it was
    const beat = u * 8;
    p.y += 0.06 * Math.abs(wave(beat / 2));
    p.left += 9 * wave(u);
    p.x -= 0.16 * wave(u);
    for (const [s, g, d] of [['L', 1, 0], ['R', -1, 0.5]] as const) {
      point(p, s + 'A', 1, { way: 56 + 14 * wave(u * 2 + d), up: 24 + 20 * wave(u * 2 + d + 0.2), far: 0.84 });
      claws(p, 4 + 34 * Math.pow(Math.max(0, wave(beat + d)), 0.6), s);
      wrist(p, { over: 16 * wave(u * 2 + d), out: -8 * g * wave(u) }, s);
    }
    tail(p, { root: 42, curl: 122 + 6 * wave(beat / 2), tip: 40, lean: 10 * wave(u), left: 6 * wave(u + 0.1) });
    gaze(p, { left: 16 * wave(u * 2), up: 3, tilt: 9 * wave(u) }, 0.8);
    palps(p, { up: 0 });
    if (whipped(a)) antennae(p, u, 2);
    p.blink(blinks(t, 0.62, 1.9));
  }),
  Dance: clip('Dance', 'tricks', 4.8, true, (p, t, u, a) => {
    // hand in hand with a partner who is as wary as it is: three steps up, three back, and round a little
    const path = (s: number) => ({ x: 0.45 * wave(s / 4.8), z: 1.05 * wave((s / 4.8) * 2), left: 9 * wave(s / 4.8 + 0.25) }), judder = hold(u, 0.4, 0.44, 0.5, 0.55) + hold(u, 0.9, 0.93, 0.96, 0.995);
    roam(p, a, t, path, { time: 0.6, lift: 0.42, beats: EIGHT });
    p.z += 0.05 * judder * wave(t * 8);
    p.up += 5;
    p.y += 0.08 + 0.06 * Math.abs(wave(u * 8));
    for (const [s, g] of [['L', 1], ['R', -1]] as const) { point(p, s + 'A', 1, { way: 56 + 4 * wave(u * 2) * g, up: 32 + 8 * wave(u * 4) * g, far: 0.95 }); claws(p, 9, s); wrist(p, { over: 8 * wave(u * 4) }, s); }
    tail(p, { root: 50, curl: 112 + 6 * wave(u * 4), tip: 40, lean: 16 * wave(u * 2 + 0.1), left: 7 * wave(u) });
    gaze(p, { up: 6, tilt: 9 * wave(u * 2) }, 0.4);
    p.blink(Math.max(0.2, blinks(t, 1.2, 3.1)));
  }, { tempo: false }),
  CarryYoung: { ...clip('Carry the young', 'move', 'walk', true, (p, t, u, a) => {
    go(p, a, 'walk', u, { much: 0.8 });
    // (over three strides: one of them looks about, one waves its tail, one all but falls off)
    for (let i = 1; i <= YOUNG; i++) show(p, 'Young' + i, BIG);
    p.turn('Young1', 0, 34 * hold(t, 0.1, 0.16, 0.4, 0.46) - 26 * hold(t, 0.5, 0.56, 0.8, 0.86), 0).turn('Young2', 0, 0, 9 * wave(t * 6)).turn('Young3', -14 * hold(t, 0.55, 0.62, 0.7, 0.8), 0, 24 * hold(t, 0.55, 0.62, 0.7, 0.8)).turn('Young4', 7 * wave(t * 9), 16 * wave(t * 3), 0);
    lift(p, a.L, 'A', 1, { up: 0.14 + 0.06 * wave(u * 2), out: 0.05 });
    claws(p, 8);
    tail(p, { root: 50 + 2 * wave(u * 2), curl: 104 + 4 * wave(u * 2 - 0.15), tip: 30, lean: 5 * wave(u) });
    gaze(p, { left: 13 * hold(t, 0.55, 0.62, 0.78, 0.84), up: 5 }, 1);
    p.blink(blinks(t * 3, 0.9, 2.2));
  }), strides: 3 },
  Dig: clip('Dig', 'tricks', 1.6, true, (p, _t, u, a) => {
    // head down, the first two pairs scraping by turns; what they throw flies out behind
    p.up -= 9;
    p.y -= 0.12;
    p.z += 0.06 * wave(u * 4);
    p.left += 5 * wave(u);
    for (const [s, d] of [['L', 0], ['R', 0.5]] as const) for (const [n, e, far] of [[1, 0, 1], [2, 0.22, 0.6]] as const) { const v = u * 2 + d + e; p.shift(s + n, { ahead: 0.75 * far * wave(v), up: 0.55 * Math.max(0, wave(v + 0.25)), out: -0.45 * far }); }
    for (const [i, d] of [[1, 0.1], [2, 0.6]] as const) { const v = (u * 2 + d) % 1; if (v < 0.62) show(p, 'Clod' + i, BIG * lerp(0.2, 1, v / 0.62)), p.turn('Clod' + i, lerp(38, -26, v / 0.62)); }
    show(p, 'Sand', BIG);
    lift(p, a.L, 'A', 1, { up: 0.45, out: 0.35, ahead: -0.1 });
    claws(p, 12);
    tail(p, { root: 50 + 5 * wave(u * 2), curl: 112, lean: 8 * wave(u), left: 5 * wave(u) });
    gaze(p, { up: -4, left: 8 * wave(u) }, 0.8);
    p.blink(0.35 + 0.3 * Math.max(0, wave(u * 2)));
  }, { tempo: false }),
};
/** A whip scorpion turns its other end on whoever it is, takes aim along the thread, and lets fly with vinegar. */
const SPRAY = alive({ Spray: clip('Spray vinegar', 'fight', 1.9, false, (p, t, u) => {
  const w = hold(t, 0.05, 0.5, 1.3, 1.75), s = hold(t, 0.56, 0.6, 0.62, 0.84), v = clamp((t - 0.58) / 0.55, 0, 1);
  p.up -= 12 * w;
  p.y += 0.18 * w;
  p.left += 26 * w;
  p.z += 0.22 * s;
  hind(p, { up: 16 * w + 7 * s, left: -14 * w });
  tail(p, { root: 30 + 26 * w - 14 * s, curl: 130 - 90 * w, wave: 3 * w, at: t * 5 });
  if (v > 0 && v < 1) for (const i of [1, 2, 3]) show(p, 'Drop' + i, BIG * lerp(0.15, 1, v) * (1 - 0.6 * ramp(v, 0.75, 1))), p.turn('Drop' + i, -46 * v * v + (i - 2) * 5, (i - 2) * 9);
  lift(p, crawlerOf(p.skel).joints.body[0], 'A', w, { up: 0.3, out: 0.3 });
  antennae(p, u, 3);
  gaze(p, { left: -24 * w, up: 8 * w }, 1);
  p.blink(0.5 * s);
}, { marks: { spray: 0.58 }, tempo: false }) });
const YOUNG = 4;
/** What is there in one clip only, tiny and inside it until then: its young, the sand it digs, the vinegar. */
function props(k: Kit): void {
  const t = k.traits, { z1 } = plan(t);
  for (let i = 1; i <= YOUNG; i++) {
    const o = new Vector3(...k.j('Young' + i)), s = k.on('Young' + i), a = [0.5, -0.7, 2.6, 0.2][i - 1], r = [0.082, 0.074, 0.078, 0.068][i - 1], P = (x: number, h: number, z: number) => o.clone().add(new Vector3(x * Math.cos(a) + z * Math.sin(a), h + 0.42, -x * Math.sin(a) + z * Math.cos(a)).multiplyScalar(r / BIG)), B = (ch: string, x: number, h: number, z: number, q: V3) => k.bead(ch, P(x, h, z), q.map((v) => (v * r) / BIG) as V3, s, { rows: 6, cols: 9, turn: [0, a / DEG, 0] });
    B('young', 0, 0, 0.32, [0.5, 0.36, 0.5]);
    B('young', 0, 0.02, -0.4, [0.44, 0.34, 0.56]);
    for (const g of [1, -1]) {
      B('eyeWhite', 0.24 * g, 0.24, 0.68, [0.23, 0.23, 0.18]);
      B('pupil', 0.25 * g, 0.25, 0.8, [0.13, 0.14, 0.09]);
      k.cord('young', [P(0.34 * g, -0.05, 0.6), P(0.78 * g, 0.05, 0.86), P(0.6 * g, 0, 1.2)], (r * 0.09) / BIG, s, { cols: 5 });
      B('youngTip', 0.55 * g, 0, 1.36, [0.17, 0.14, 0.27]);
      for (const z of [0.4, 0.05, -0.3]) k.cord('young', [P(0.35 * g, -0.08, z), P(0.8 * g, 0.06, z * 1.2), P(0.98 * g, -0.4, z * 1.35)], (r * 0.055) / BIG, s, { cols: 4 });
    }
    k.cord('young', [P(0, 0.05, -0.85), P(0, 0.22, -1.25), P(0, 0.7, -1.32), P(0, 1.05, -0.95)], (r * 0.15) / BIG, s, { cols: 6 });
    k.spike('youngTip', [P(0, 1.02, -1.0), P(0, 1.1, -0.72), P(0, 0.86, -0.52)], (r * 0.17) / BIG, s, { cols: 6, steps: 4 });
  }
  const c = new Vector3(0, 0, 0), q = new Vector3(...k.j('Sand')), at = (x: number, h: number, z: number) => q.clone().add(c.set(x, h - q.y, z - q.z).multiplyScalar(1 / BIG)).clone(), sand = k.on('Sand'), zh = z1 - 0.13;
  sheet(k.sink('sand'), 7, k.n(22), (u, v, out) => { const r = lerp(0.19, 0.004, v), a = u * TAU, x = Math.cos(a) * r * 1.15, z = Math.sin(a) * r, h = 0.1 * Math.pow(Math.sin((v * Math.PI) / 2), 1.2) * (0.86 + 0.3 * noise(x, 0, z, 0.06, 4)); out.copy(at(x, v ? h : -0.04, zh + z)); }, () => sand, (p) => p.clone().sub(at(0, -0.1, zh)), true);
  for (let j = 0; j < 9; j++) { const f = (n: number) => noise(j * 4.3, n * 5.7, 2.2, 1, n), a = f(1) * TAU * 1.6 + j, r = 0.06 + 0.13 * f(2), b = 0.008 + 0.012 * f(3); k.bead('sand', at(Math.cos(a) * r * 1.15, 0.088 * (1 - Math.pow(r / 0.19, 1.5)) + b * 0.4, zh + Math.sin(a) * r), [b / BIG, (b * 0.75) / BIG, b / BIG], sand, { rows: 5, cols: 7 }); }
  for (const i of [1, 2]) { const o = new Vector3(...k.j('Clod' + i)), s = k.on('Clod' + i); for (let j = 0; j < 7; j++) { const f = (n: number) => noise(j * 3.7 + i, n * 5.1, i * 9.3, 1, n), R = 0.36 + 0.2 * f(1), a = (f(2) - 0.5) * 1.1, e = (f(3) - 0.5) * 0.7, b = 0.012 + 0.02 * f(4); k.bead('sand', o.clone().add(new Vector3(Math.sin(a) * R, Math.sin(e) * R, -Math.cos(a) * R).multiplyScalar(1 / BIG)), b / BIG, s, { rows: 5, cols: 6 }); } }
  if (whip(t)) for (const i of [1, 2, 3]) { const o = new Vector3(...k.j('Drop' + i)), s = k.on('Drop' + i); for (let j = 0; j < 3; j++) { const d = 0.34 + 0.14 * j, b = 0.034 - 0.007 * j; k.spike('vinegar', [[o.x + ((j - 1) * 0.03) / BIG, o.y + (0.02 * j) / BIG, o.z - (d + b * 1.4) / BIG], [o.x + ((j - 1) * 0.03) / BIG, o.y + (0.02 * j) / BIG, o.z - d / BIG], [o.x + ((j - 1) * 0.026) / BIG, o.y + (0.02 * j) / BIG, o.z - (d - b * 2.6) / BIG]], b / BIG, s, { cols: 7, tip: 0.1, steps: 5 }); } }
}
/** The end of its tail: a point `l` along the last ring from where that begins, `o` to the side the sting bends to; for a whip, the end of the thread. */
function ending(k: Kit): (l: number, o?: number) => Vector3 {
  const { ways, b } = plan(k.traits), T = crawlerOf(k.skel).joints.tail!, a = ways[5] * DEG, e = T[6], s = whip(k.traits) ? 1 : b('sting');
  return (l, o = 0) => new Vector3(0, e[0] + (Math.sin(a) * l + Math.cos(a) * o) * s, e[1] + (-Math.cos(a) * l + Math.sin(a) * o) * s);
}
interface Thorns { s: ReturnType<Kit['sink']>; list: { from: number; to: number; z: number; up: boolean }[] }
const THORNS = new WeakMap<Kit, Thorns>();
const WEAR: WearDef[] = [
  {
    id: 'scorpion-hat',
    label: 'Ten-gallon hat',
    about: 'With a star on it. In these parts it is the one with the pincers who says when it is noon.',
    slot: 'head',
    channels: { felt: { kind: 'felt', color: '#a8743f' }, trim: { kind: 'braid', color: '#e6cf96' }, band: { kind: 'leather', color: '#4a2a1a' }, star: { kind: 'metal', color: '#e2b43c' } },
    build(k) {
      const { h, eye } = plan(k.traits), E = crawlerOf(k.skel).joints.eye, over = (E[1] + eye * 1.1 - k.need('hat').at.y) / (0.086 * h), { P, d, s, r } = frame(k, 'hat', 0.086 * h, { ahead: -0.42, up: Math.max(0.02, over - 0.46), tilt: -9 }), t = 0.05;
      const brim = (v: number, a: number, lift: number): Vector3 => { const S = Math.sin(a), C = Math.cos(a), R = lerp(0.6, 1.55, v); return P(S * R * (0.98 - 0.13 * v * v * S * S), 0.44 + lift + v * v * (0.62 * S * S - 0.24 * C * C) - 0.06 * v, C * R * 1.08); };
      const crown = (v: number, a: number, lift: number): Vector3 => { const S = Math.sin(a), C = Math.cos(a), w = clamp((v - 0.62) / 0.38, 0, 1), R = (lerp(0.68, 0.6, Math.min(1, v / 0.62)) + lift) * Math.cos((w * Math.PI) / 2), x = S * R * (1 - 0.16 * v * Math.max(0, C)), y = lerp(Math.min(-0.35, 0.05 - over), 1.23, Math.min(1, v / 0.62)) + 0.24 * Math.sin((w * Math.PI) / 2) + lift * w; return P(x, y - 0.34 * w * Math.exp(-((x / 0.17) ** 2)) - 0.06 * w * Math.max(0, C), C * R * 1.1); };
      const mid = P(0, 0.4, 0);
      for (const [lift, g] of [[t, 1], [0, -1]] as const) sheet(k.sink('felt'), 8, k.n(40), (u, v, o) => o.copy(brim(v, u * TAU, lift)), () => s, d(0, g, 0), true);
      k.cord('trim', hoop(36, (q) => brim(1, q, t * 0.5)), r * 0.05, s, { closed: true, caps: false, cols: 6 });
      sheet(k.sink('felt'), 18, k.n(32), (u, v, o) => o.copy(crown(v, u * TAU, 0)), () => s, (p) => p.clone().sub(mid), true);
      // a band of leather with silver on it, its end tucked in, and the star
      sweep(k.sink('band'), hoop(30, (q) => crown(0.4, q, 0.025)), () => [r * 0.028, r * 0.1], s, { closed: true, cols: 6, up: d(0, 0, 1) });
      for (let i = 1; i < 8; i++) { const a = (i / 8) * TAU, c = crown(0.4, a, 0.05); k.bead('star', c, r * 0.045, s, { rows: 5, cols: 8 }); }
      const c = crown(0.43, 0, 0.07), z = d(0, 0.08, 1), x = d(1, 0, 0), y = new Vector3().crossVectors(z, x);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, w = y.clone().multiplyScalar(Math.cos(a)).addScaledVector(x, Math.sin(a)); k.spike('star', [c.clone().addScaledVector(w, -r * 0.03), c.clone().addScaledVector(w, r * 0.13), c.clone().addScaledVector(w, r * 0.27)], r * 0.095, s, { flat: 0.45, tip: 0.05, cols: 6, steps: 5, up: z }); k.bead('star', c.clone().addScaledVector(w, r * 0.27), r * 0.034, s, { rows: 5, cols: 7 }); }
    },
  },
  {
    id: 'scorpion-shades',
    label: 'Heart-shaped sunglasses',
    about: 'For looking friendly. It works up to about one arm\'s length.',
    slot: 'face',
    channels: { frame: { kind: 'plastic', color: '#e2447a' }, glass: { kind: 'glass', color: '#ff8fb4', opacity: 0.5 }, metal: { kind: 'metal', color: '#e8c25a' } },
    build(k) {
      const E = crawlerOf(k.skel).joints.eye, { eye, h } = plan(k.traits), r = Math.max(eye * 1.18, 0.03 * h), s = k.on('Head'), out = new Vector3(0.2, 0.06, 1).normalize(), inner: Vector3[] = [];
      k.sides((g) => {
        const z = new Vector3(out.x * g, out.y, out.z), x = new Vector3(0, 1, 0).cross(z).normalize().multiplyScalar(g), y = new Vector3(0, 1, 0).addScaledVector(z, -z.y).normalize(), c = new Vector3(Math.max(E[0], r * 0.98) * g, E[1], E[2]).addScaledVector(z, eye * 1.16);
        // (its two bumps up, its point down, and drawn out a little to the outside, as such glasses are)
        const heart = (q: number, f = 1, dome = 0): Vector3 => { const a = Math.sin(q), X = a * a * a * 0.94, Y = (13 * Math.cos(q) - 5 * Math.cos(2 * q) - 2 * Math.cos(3 * q) - Math.cos(4 * q)) / 16 + 0.12; return c.clone().addScaledVector(x, r * f * (X + 0.07 * Math.max(0, X) * Math.max(0, Y))).addScaledVector(y, r * f * (Y + 0.12 * Math.max(0, X))).addScaledVector(z, r * dome); };
        k.cord('frame', hoop(34, (q) => heart(q)), r * 0.1, s, { closed: true, caps: false, cols: 8 });
        for (const e of [1, -1]) sheet(k.sink('glass'), 5, k.n(28), (u, v, o) => o.copy(heart(u * TAU, 0.97 * (1 - v), 0.03 * e + 0.12 * (1 - (1 - v) ** 2))), () => s, z.clone().multiplyScalar(e), true);
        const hinge = heart(1.12, 1.02), side = k.flesh.hit([0, E[1] - 0.012 * h, 0.075 + 0.02 * h], [g, 0, 0], 0.3), back = side ? side.clone().add(new Vector3(0.007 * g, 0, 0)) : hinge.clone().add(new Vector3(0, -0.01, -0.09));
        inner.push(heart(-0.9, 1.0));
        k.bead('metal', hinge, r * 0.11, s, { rows: 5, cols: 8 });
        k.cord('frame', [hinge, hinge.clone().lerp(back, 0.5).add(new Vector3(0.012 * g, 0.004, 0)), back, back.clone().add(new Vector3(-0.002 * g, -0.012, -0.022))], [r * 0.055, r * 0.09], s, { cols: 6, up: new Vector3(g, 0, 0) });
      });
      k.cord('frame', [inner[0], inner[0].clone().lerp(inner[1], 0.5).add(new Vector3(0, r * 0.12, r * 0.1)), inner[1]], r * 0.085, s, { cols: 8 });
    },
  },
  {
    id: 'scorpion-poncho',
    label: 'Poncho',
    about: 'Woven in seven colours, all of them full of sand. It is worn without a word.',
    slot: 'body',
    channels: { wool: { kind: 'knit', color: '#c5532e' }, stripe: { kind: 'knit', color: '#efd9a4' }, dark: { kind: 'knit', color: '#31424f' }, fringe: { kind: 'knit', color: '#f3e5c0' } },
    build(k) {
      const { w, z0 } = plan(k.traits), y = k.j('Body')[1], bands = ['wool', 'dark', 'stripe', 'wool', 'stripe', 'dark', 'wool'], a = z0 - 0.062, c = 0.05, n = bands.length, reach = (f: number) => (0.118 + 0.014 * Math.sin(Math.PI * f)) * w, edges: Vector3[][][] = [];
      bands.forEach((ch, i) => { const f0 = i / n, f1 = (i + 1) / n; edges.push(k.cover(ch, [0, 0.5, 1].map((f): V3 => [0, y, lerp(a, c, lerp(f0, f1, f))]), { reach: (f) => reach(lerp(f0, f1, f)), hang: false, off: 0.0055, thick: 0.0055, rows: 3, cols: 26 })); });
      // fringes along both its hems, knotted, and a lace of wool across the throat of it
      for (const [i, e] of edges.entries()) for (const row of i ? [1, 2, 3] : [0, 1, 2, 3]) for (const col of [0, e[row].length - 1]) {
        const p = e[row][col], q = e[row][col ? col - 2 : 2], way = p.clone().sub(q).normalize(), j = ((i * 3 + row) % 3) - 1, s = k.trunkAt(p), at = (l: number, z = 0) => p.clone().addScaledVector(way, l).add(new Vector3(0, -l * 0.15, z + 0.1 * l * j));
        k.bead('fringe', at(0.001), 0.0048, s, { rows: 5, cols: 7 });
        k.cord('fringe', [at(0), at(0.011), at(0.024, 0.0015 * j)], [0.0022, 0.0034], s, { cols: 5 });
      }
      const front = edges[n - 1][3], m = (front.length - 1) / 2;
      k.cord('fringe', [front[m - 6], front[m - 3], front[m], front[m + 3], front[m + 6]].map((p) => p.clone().add(new Vector3(0, 0.003, 0.002))), 0.0052, k.trunkAt, { cols: 6 });
      for (const g of [1, -1]) { const p = front[m].clone().add(new Vector3(0.004 * g, 0.006, 0.002)), s = k.trunkAt(p); k.cord('fringe', [p, p.clone().add(new Vector3(0.018 * g, 0.004, 0.012)), p.clone().add(new Vector3(0.03 * g, -0.003, 0.024))], 0.0034, s, { cols: 5 }); k.bead('stripe', p.clone().add(new Vector3(0.031 * g, -0.004, 0.026)), 0.0078, s, { rows: 6, cols: 9 }); }
    },
  },
  {
    id: 'scorpion-pack',
    label: 'Prospector\'s pack',
    about: 'A blanket roll, two bags, a pan and a pick. There is gold in those hills, and nobody has ever tried to take its claim.',
    slot: 'back',
    channels: { cloth: { kind: 'check', color: '#a33a2c' }, hem: { kind: 'braid', color: '#e2c886' }, roll: { kind: 'knit', color: '#5d7d86' }, leather: { kind: 'leather', color: '#8a552e' }, strap: { kind: 'leather', color: '#4a2c1c' }, metal: { kind: 'metal', color: '#bcc0c2' }, wood: { kind: 'plastic', color: '#b5884e' } },
    build(k) {
      const { w, z0, z1, girth } = plan(k.traits), y = k.j('Body')[1], at = (v: number) => lerp(z0, z1, v), fat = 0.55 + 0.45 * w, top = (v: number) => y + girth(v)[1] + 0.012, s = k.on('Abdomen'), S = new Vector3(0, 0, 1), X = new Vector3(1, 0, 0), th = THORNS.get(k);
      // (the thorns on top of its back lie down under the cloth)
      if (th) for (const q of th.list) if (q.up && q.z < at(0.05) && q.z > at(0.92)) for (let i = q.from; i < q.to; i++) th.s.pos[i * 3 + 1] = Math.min(th.s.pos[i * 3 + 1], y);
      k.cover('cloth', [0.86, 0.6, 0.35, 0.12].map((v): V3 => [0, y, at(v)]), { reach: (f) => 0.108 * w * (0.85 + 0.2 * f), hang: false, off: 0.006, thick: 0.005, hem: 'hem', rows: 9, cols: 24 });
      k.strap('strap', [0, y, at(0.52)], S, { wide: 0.017, thick: 0.004, off: 0.0125, skin: k.trunkAt });
      // the blanket, rolled up, with a strap round each end of it
      const rz = at(0.3), R = 0.03 * fat, ry = top(0.3) + R * 0.86, L = 0.092 * w, wound = new Matrix4().makeBasis(new Vector3(0, 0, 1), X, new Vector3(0, 1, 0)).setPosition(0, ry, rz);
      lathe(k.sink('roll'), [[0.0005, -L], [R * 0.9, -L], [R, -L * 0.94], [R * 1.03, -L * 0.6], [R * 0.99, 0], [R * 1.03, L * 0.6], [R, L * 0.94], [R * 0.9, L], [0.0005, L]], wound, s, { cols: 20 });
      for (const g of [1, -1]) {
        k.cord('hem', Array.from({ length: 22 }, (_, i) => { const a = (i / 21) * TAU * 1.9 + 0.4, q = R * (0.92 - 0.72 * (i / 21)); return new Vector3(g * (L + 0.001), ry + Math.sin(a) * q, rz + Math.cos(a) * q); }), 0.0026, s, { cols: 5 });
        k.cord('strap', hoop(16, (q) => new Vector3(g * L * 0.58, ry + Math.sin(q) * (R * 1.06 + 0.002), rz + Math.cos(q) * (R * 1.06 + 0.002))), [0.0024, 0.0065], s, { closed: true, caps: false, cols: 6, up: new Vector3(0, 0, 1) });
        k.cord('metal', hoop(4, (q) => new Vector3(g * L * 0.58 + Math.cos(q + 0.78) * 0.0085, ry + R * 0.78 + Math.sin(q + 0.78) * 0.0062, rz + R * 0.86 + 0.004)), 0.0016, s, { closed: true, caps: false, cols: 5 });
      }
      // a bag on each side, hung over the back on two straps
      const bz = at(0.7), back = k.on('Abdomen2'), gx = girth(0.7);
      k.sides((g) => {
        const c = new Vector3((gx[0] + 0.021) * g, y + 0.012, bz), Q = (a: number, b: number, d: number) => c.clone().add(new Vector3(a * 0.02 * g - 0.012 * g * b, b * 0.036, d * 0.043)), sq = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
        for (const a of [-0.55, 0.55]) k.cord('strap', [Q(0.2, 0.96, a), new Vector3(gx[0] * 0.72 * g, y + gx[1] * 0.86 + 0.014, bz + a * 0.043), new Vector3(0, top(0.7) + 0.004, bz + a * 0.043)], [0.0026, 0.0068], back, { cols: 6, up: new Vector3(0, 1, 0) });
        ball(k.sink('leather'), new Matrix4().makeTranslation(0, 0, 0), back, { rows: 12, cols: 20, warp: (p) => { const q = Q(sq(p.x, 0.6), sq(p.y, 0.55) * (p.y < 0 ? 1.04 : 0.92), sq(p.z, 0.55)); p.copy(q); } });
        const flap = (v: number, d: number, o: number) => { const a = lerp(-0.7, 2.35, v); return Q(0.12 + Math.sin(Math.max(0, a - 0.2) * 0.75) * (1.02 + o), 0.98 + o * 0.6 - Math.max(0, a - 0.6) * 0.62 - (a > 1.4 ? 0.22 * (a - 1.4) * (1 - d * d) : 0), d * (1.03 + o * 0.3)); };
        for (const [o, e] of [[0.14, 1], [0.03, -1]] as const) sheet(k.sink('leather'), 10, 10, (u, v, q) => q.copy(flap(v, u * 2 - 1, o)), () => back, (p) => p.clone().sub(c).multiplyScalar(e));
        k.cord('strap', [[0.1, -1], [0.5, -1], [0.85, -1], [1, -0.7], [1, 0], [1, 0.7], [0.85, 1], [0.5, 1], [0.1, 1]].map(([v, d]) => flap(v, d, 0.09)), 0.0026, back, { cols: 5 });
        k.cord('strap', [flap(0.82, 0, 0.16), flap(1, 0, 0.16), Q(1.12, -0.42, 0), Q(1.02, -0.86, 0)], [0.0022, 0.0062], back, { cols: 6, up: new Vector3(g, 0, 0) });
        k.cord('metal', hoop(4, (q) => Q(1.2, -0.18 + Math.sin(q + 0.78) * 0.26, Math.cos(q + 0.78) * 0.26)), 0.0021, back, { closed: true, caps: false, cols: 5 });
      });
      // the pan on the one, the pick under the straps on the other
      const pan = new Vector3((gx[0] + 0.052) * 1, y - 0.004, bz - 0.004), pm = new Matrix4().makeBasis(new Vector3(0, 0, 1), new Vector3(0.96, -0.28, 0).normalize(), new Vector3(0.28, 0.96, 0).normalize()).setPosition(pan);
      lathe(k.sink('metal'), [[0.034, 0.012], [0.0355, 0.0125], [0.034, 0.0095], [0.025, -0.001], [0.0005, -0.002]].reverse() as [number, number][], pm, back, { cols: 20 });
      lathe(k.sink('metal'), [[0.034, 0.0118], [0.0245, 0.0012], [0.0005, 0.0004]], pm, back, { cols: 20 });
      const u0 = new Vector3(-(gx[0] * 0.62), top(0.7) - 0.006, at(0.98)), u1 = new Vector3(-L * 0.62, ry + R * 1.02 + 0.006, rz + 0.055), dir = u1.clone().sub(u0).normalize(), side = new Vector3().crossVectors(new Vector3(0, 1, 0), dir).normalize();
      k.cord('wood', [u0, u0.clone().lerp(u1, 0.5), u1], 0.0056, s, { cols: 8 });
      for (const g of [1, -1]) k.spike('metal', [u1.clone().addScaledVector(dir, -0.006).addScaledVector(side, -0.004 * g), u1.clone().addScaledVector(dir, -0.009).addScaledVector(side, 0.026 * g), u1.clone().addScaledVector(dir, -0.024).addScaledVector(side, 0.055 * g)], 0.0074, s, { tip: 0.12, cols: 7 });
      k.bead('strap', u1.clone().lerp(u0, 0.42), [0.009, 0.007, 0.009], s, { rows: 6, cols: 9 });
    },
  },
  {
    id: 'scorpion-mittens',
    label: 'Mittens',
    about: 'Knitted by somebody\'s aunt so that it can shake hands at last. Nobody has yet, but it is winter only once a year.',
    slot: 'feet',
    channels: { wool: { kind: 'knit', color: '#2f7f8f' }, stripe: { kind: 'knit', color: '#f4ecd8' }, cuff: { kind: 'knit', color: '#d9583f' } },
    build(k) {
      const info = crawlerOf(k.skel), over0 = info.ways.clawOver, turn = info.ways.clawOpen * DEG;
      k.sides((s, side) => {
        const { tip, r } = info.claws[s > 0 ? 0 : 1], c = k.skel.at[k.skel.index[side + 'Claw']], h = k.skel.at[k.skel.index[side + 'Finger']], len = tip.length(), z = tip.clone().normalize(), up = new Vector3(over0[0] * s, over0[1], over0[2]), x = new Vector3().crossVectors(z, up).normalize(), y = new Vector3().crossVectors(z, x).normalize();
        if (y.dot(up) < 0) y.negate();
        const at = (a: number, b: number, d = 0) => c.clone().addScaledVector(z, a * len).addScaledVector(y, b * r).addScaledVector(x, d * r), claw = k.on(side + 'Claw'), fat = 1.14 + 0.4 * clamp(1.15 - r / 0.06, 0, 1), R = r * fat;
        // the hand of it in stripes, round at the end; lathes along the claw, flattened a little
        const tube = (o: Vector3, way: Vector3, over: Vector3, skin: Skin, prof: [number, number][], ch: (i: number) => string, parts: number) => { const sx = new Vector3().crossVectors(way, over).normalize(), m = basis(sx, way, new Vector3().crossVectors(sx, way), o), f = curve(prof.map(([a, b]) => new Vector3(a, b, 0))); for (let i = 0; i < parts; i++) lathe(k.sink(ch(i)), Array.from({ length: 7 }, (_, j): [number, number] => { const p = f((i + j / 6) / parts); return [Math.max(0.0004, p.x + (j === 0 || j === 6 ? -0.0006 : 0.0012)), p.y]; }), m, skin, { cols: k.n(20) }); };
        tube(at(0, -0.06), z, y, claw, [[R * 0.8, -0.02 * len], [R * 1.05, 0.2 * len], [R * 1.12, 0.5 * len], [R * 1.02, 0.8 * len], [R * 0.76, 1.02 * len], [R * 0.4, 1.12 * len], [0.0005, 1.15 * len]], (i) => (i % 2 ? 'stripe' : 'wool'), 7);
        // its thumb, on the finger that moves
        const f = k.on(side + 'Finger'), t0 = h.clone().addScaledVector(y, r * 0.06), way = z.clone().multiplyScalar(Math.cos(turn)).addScaledVector(y, Math.sin(turn)).normalize(), T = R * 0.66;
        tube(t0, way, y, f, [[T * 0.7, -0.24 * len], [T * 1.08, -0.04 * len], [T * 1.08, 0.16 * len], [T * 1.02, 0.34 * len], [T * 0.86, 0.52 * len], [T * 0.5, 0.63 * len], [0.0005, 0.67 * len]], (i) => (i === 3 ? 'stripe' : 'wool'), 5);
        // a ribbed cuff, turned over, and a bobble on it
        const Q = R * 0.94, axis = (a: number, q: number, g: number) => at(a, 0).addScaledVector(y, Math.cos(q) * Q * g).addScaledVector(x, Math.sin(q) * Q * g);
        lathe(k.sink('cuff'), [[Q * 0.62, -0.2 * len], [Q * 0.96, -0.19 * len], [Q * 1.02, -0.1 * len], [Q * 1.04, 0.08 * len], [Q * 0.98, 0.14 * len], [Q * 0.7, 0.14 * len]], basis(x, z, new Vector3().crossVectors(x, z), at(0, 0)), claw, { cols: 20 });
        for (let i = 0; i < 14; i++) { const q = (i / 14) * TAU; k.cord('cuff', [axis(-0.19, q, 0.97), axis(-0.03, q, 1.06), axis(0.13, q, 1)], Q * 0.085, claw, { cols: 5 }); }
        k.bead('stripe', axis(-0.03, 0.5 * -s, 1.24), Q * 0.27, claw, { rows: 7, cols: 10 });
      });
    },
  },
  {
    id: 'scorpion-cork',
    label: 'A cork on it',
    about: 'With its wire and a bow, by order of the landlady. It comes off with a pop that everybody has learned to run from.',
    slot: 'tail',
    channels: { cork: { kind: 'felt', color: '#d9ac72' }, speck: { kind: 'felt', color: '#8f6236' }, wire: { kind: 'metal', color: '#d3c08a' }, cap: { kind: 'metal', color: '#c23a34' }, bow: { kind: 'cloth', color: '#e8e2d2' } },
    build(k) {
      const thin = whip(k.traits), P = ending(k), g = thin ? 0.55 : k.b('sting'), a = thin ? P(-0.02) : P(0.012, 0.004), b = thin ? P(0.03) : P(0.068, 0.062), y = b.clone().sub(a).normalize(), x = new Vector3(1, 0, 0), z = new Vector3().crossVectors(x, y), r = 0.031 * g, L = a.distanceTo(b) + 0.012 * g, m = basis(x, y, z, a), s = k.on('Tail6'), p = (q: number, R: number, h: number) => a.clone().addScaledVector(x, Math.sin(q) * R * r).addScaledVector(z, Math.cos(q) * R * r).addScaledVector(y, h * L);
      // narrow where it went into the bottle, a mushroom at the other end
      lathe(k.sink('cork'), ([[0.0005, 0], [0.78, 0], [0.86, 0.03], [0.84, 0.42], [0.92, 0.52], [1.12, 0.62], [1.18, 0.78], [1.06, 0.95], [0.7, 1.02], [0.0005, 1.03]] as [number, number][]).map(([q, h]): [number, number] => [q * r, h * L]), m, s, { cols: 20 });
      for (let i = 0; i < 16; i++) { const f = (n: number) => noise(i * 3.3, n * 7.1, 1.7, 1, n), h = 0.06 + 0.84 * f(1), R = h < 0.45 ? 0.855 : h < 0.62 ? lerp(0.86, 1.12, (h - 0.45) / 0.17) : 1.15; k.bead('speck', p(i * 2.4 + f(2), R * 0.985, h), [r * 0.07, r * (0.07 + 0.1 * f(3)), r * 0.07], s, { rows: 4, cols: 6 }); }
      k.cord('wire', hoop(18, (q) => p(q, 0.93, 0.3)), r * 0.05, s, { closed: true, caps: false, cols: 5 });
      for (let i = 0; i < 4; i++) { const q = (i / 4) * TAU + 0.6; k.cord('wire', [p(q, 0.93, 0.3), p(q, 1, 0.52), p(q, 1.22, 0.7), p(q, 1.1, 0.96), p(q, 0.62, 1.06)], r * 0.05, s, { cols: 5 }); }
      lathe(k.sink('cap'), ([[0.0005, 1.0], [0.6, 1.02], [0.66, 1.05], [0.56, 1.1], [0.0005, 1.12]] as [number, number][]).map(([q, h]): [number, number] => [q * r, h * L]), m, s, { cols: 18 });
      tie(k, 'bow', 'cap', p(Math.PI, 1.02, 0.3), { x, out: z.clone().negate(), w: r * 1.35, skin: s, tails: 0.95, high: 0.4 });
    },
  },
  {
    id: 'scorpion-lantern',
    label: 'Lantern on the tail',
    about: 'It walks at night and likes to be seen coming; it is a matter of manners. The lantern hangs straight whatever the tail does.',
    slot: 'tail',
    channels: { iron: { kind: 'metal', color: '#5a5f63' }, pane: { kind: 'glass', color: '#ffe9a8', opacity: 0.45 }, flame: { kind: 'glow', color: '#ffb52e' }, strap: { kind: 'leather', color: '#6a3f24' }, ring: { kind: 'metal', color: '#d8ae4a' } },
    build(k) {
      const h = new Vector3(...k.j('Hang')), T = crawlerOf(k.skel).joints.tail!, thin = whip(k.traits), n = thin ? 3 : 5, c = new Vector3(0, ...T[n]), way = c.clone().sub(new Vector3(0, ...T[n - 1])).normalize(), s = k.on('Tail' + n), r = thin ? 0.03 : 0.043;
      if (thin) k.cord('strap', hoop(12, (q) => c.clone().add(new Vector3(Math.sin(q) * 0.0135, 0, 0)).addScaledVector(new Vector3(1, 0, 0).cross(way), Math.cos(q) * 0.0135)), [0.003, 0.0085], s, { closed: true, caps: false, cols: 6, up: way });
      else { const q = k.strap('strap', c.clone().addScaledVector(way, -0.016), way, { wide: 0.019, thick: 0.0045, off: 0.002, limbs: true, of: k.only('Tail5'), skin: () => s }); clasp(k, 'ring', q[0], 0.017, new Vector3(1, 0, 0), s); }
      k.cord('ring', hoop(12, (q) => h.clone().add(new Vector3(0, Math.sin(q) * 0.0085, Math.cos(q) * 0.0085))), 0.0022, s, { closed: true, caps: false, cols: 5 });
      lantern(k, h.clone().add(new Vector3(0, -0.006, 0)), r, k.on('Hang'));
    },
  },
];
/** What hangs from its tail hangs straight down, whatever the tail and the body do; where the tail lies on the ground (`lie`), it lies there too. */
function upright(p: APose, lie: number, sway: number): void {
  if (!p.skel.has('Hang')) return;
  const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -p.up * DEG).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), p.roll * DEG)), line: string[] = [];
  for (let b = p.skel.parent[p.skel.index.Hang]; b > 0; b = p.skel.parent[b]) line.push(p.skel.names[b]);
  for (const b of line.reverse()) { const t = p.turns.get(b); if (t) q.multiply(t); }
  p.turns.set('Hang', q.invert().multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 96 * lie * DEG)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), sway * DEG)));
}
const hung = (clips: Record<string, AnimalClip>): Record<string, AnimalClip> => Object.fromEntries(Object.entries(clips).map(([n, c]) => [n, { ...c, fn: (p, t, u, a) => { c.fn(p, t, u, a); upright(p, n === 'Sleep' || n === 'Dead' ? 1 : n === 'FallAsleep' ? ramp(t, 1, 2.2) : n === 'Die' ? ramp(t, 0.15, 0.7) : 0, (n === 'Run' || n === 'Happy' ? 15 : 7) * wave(u * 2 + 0.3)); } }]));

registerSpecies({
  id: 'scorpion',
  label: 'Scorpion',
  about: 'Two pincers in front, a sting behind that comes over the top, and not one bad word about anybody who watches where he sits down.',
  group: 'small',
  plan: 'crawler',
  scale: 0.2,
  sliders: {
    legs: { label: 'Legs', min: 0.7, max: 1.7 },
    stout: { label: 'Stoutness of the legs', min: 0.5, max: 1.6 },
    wide: { label: 'Width', min: 0.7, max: 1.35 },
    long: { label: 'Length of the hind body', min: 0.75, max: 1.4 },
    head: { label: 'Head', min: 0.75, max: 1.4 },
    eyes: { label: 'Eyes', min: 0.45, max: 1.5 },
    claws: { label: 'Pincers', min: 0.55, max: 1.6 },
    grip: { label: 'Breadth of the pincers', min: 0.5, max: 1.6 },
    arms: { label: 'Length of the arms', min: 0.75, max: 1.5 },
    tail: { label: 'Tail', min: 0.6, max: 1.5 },
    fat: { label: 'Thickness of the tail', min: 0.6, max: 1.7 },
    sting: { label: 'Sting', min: 0.6, max: 1.7 },
    thorns: { label: 'Thorns', min: 0, max: 2, def: 0 },
  },
  options: {
    tail: { label: 'Tail', values: ['sting', 'whip'] },
    big: { label: 'Pincers', values: ['alike', 'left', 'right'] },
    armor: { label: 'Armour', values: ['smooth', 'grained', 'battered'] },
    light: { label: 'Glows in the dark', values: ['none', 'lit'] },
  },
  patterns: ['plain', 'edged', 'striped', 'mottled', 'banded'],
  colors: { shell: '#d9a441', light: '#f6dc98', dark: '#5f3c1a', mark: '#a86a26', legs: '#e9bf62', claws: '#dba545', tips: '#6b3a1c', tail: '#d9a441', bulb: '#8a4f22', sting: '#2a1712', eyes: '#4f8f8a', glow: '#8dfff0' },
  breeds: {
    desert: { label: 'Desert scorpion', about: 'Yellow as the sand, quick, with thin pincers. The thinner the pincers, the more one should mind the other end.', body: { claws: 0.95, grip: 0.72, arms: 1.12, tail: 1.12, fat: 1.05, sting: 1.1, legs: 1.04, wide: 0.92 }, options: { armor: 'grained' }, pattern: 'edged' },
    emperor: { label: 'Emperor scorpion', about: 'Big, black and polished like a boot, with pincers that crack nuts. It hardly ever remembers that it has a sting.', size: 1.6, body: { claws: 1.22, grip: 1.36, arms: 1.22, tail: 0.95, fat: 0.95, sting: 0.92, wide: 1.2, long: 1.08, stout: 1.25, legs: 0.98, eyes: 0.95 }, options: { armor: 'grained' }, pattern: 'plain', colors: { shell: '#2b2c38', light: '#8a93ac', dark: '#121219', mark: '#474d63', legs: '#33343f', claws: '#2e2d3a', tips: '#17161d', tail: '#2b2c38', bulb: '#7a3a26', sting: '#1a1012', eyes: '#d99a3a' } },
    bark: { label: 'Bark scorpion', about: 'All thin: legs, pincers and tail. It lives upside down under loose bark and in shoes.', size: 0.7, body: { claws: 0.86, grip: 0.58, arms: 1.35, tail: 1.32, fat: 0.68, sting: 0.85, wide: 0.78, long: 1.12, stout: 0.72, legs: 1.24, eyes: 1.12 }, options: { armor: 'smooth' }, pattern: 'striped', colors: { shell: '#c98f55', light: '#f0cf9c', dark: '#53301c', mark: '#6b3f24', legs: '#dcae74', claws: '#cf9a5e', tips: '#8a4a2a', tail: '#d0a068', bulb: '#a86a3a', eyes: '#7a9a4a' } },
    red: { label: 'Red fat-tail', about: 'A short temper on short legs. The tail is as thick as the arms of the others, and it knows.', size: 1, body: { claws: 0.9, grip: 0.95, arms: 0.85, tail: 1.1, fat: 1.62, sting: 1.42, wide: 1.06, stout: 1.15, legs: 0.86, eyes: 1 }, options: { armor: 'grained' }, pattern: 'banded', colors: { shell: '#b2331f', light: '#f0985a', dark: '#48120f', mark: '#7a1c16', legs: '#e07a34', claws: '#c2431f', tips: '#54160f', tail: '#a82a1c', bulb: '#5a1512', eyes: '#e0b83a' } },
    whip: { label: 'Whip scorpion', about: 'No sting at all, only a thread of a tail. It feels its way with its longest legs, and whoever bothers it gets vinegar in the eye.', size: 1.1, body: { claws: 0.92, grip: 1.36, arms: 0.8, tail: 1, wide: 1.1, long: 1.2, stout: 0.95, legs: 1.05, eyes: 0.9, thorns: 0.7 }, options: { tail: 'whip', armor: 'smooth' }, clips: { Sting: null, ...hung(SPRAY) }, pattern: 'plain', colors: { shell: '#5a3428', light: '#c98a5a', dark: '#24120f', mark: '#7d4630', legs: '#6e3f2c', claws: '#4a2620', tips: '#1e0f0e', tail: '#8a5236', bulb: '#5a3428', eyes: '#9fb04a' } },
    cave: { label: 'Cave scorpion', about: 'Pale as wax, for want of a sun, with next to no eyes. It has never seen anything and is not missing it.', size: 0.8, body: { claws: 1.05, grip: 0.62, arms: 1.42, tail: 1.15, fat: 0.74, sting: 1, wide: 0.84, long: 1.05, stout: 0.68, legs: 1.46, eyes: 0.52, head: 0.95 }, options: { armor: 'smooth' }, pattern: 'mottled', colors: { shell: '#e8d9cf', light: '#fff6ec', dark: '#a07f7c', mark: '#d9b0a8', legs: '#f0e0d2', claws: '#edd2c6', tips: '#c08478', tail: '#ecd8cc', bulb: '#d99a8c', sting: '#8a4a42', eyes: '#b7c9cf' } },
    baby: { label: 'Baby', about: 'A week old, off its mother\'s back for the first time, and already standing like that.', size: 0.34, body: { head: 1.36, eyes: 1.24, claws: 0.92, grip: 1.1, arms: 0.8, tail: 0.76, fat: 1.15, sting: 0.9, wide: 0.94, long: 0.78, legs: 0.84, stout: 1.1 }, options: { armor: 'smooth' }, clips: { CarryYoung: null }, pattern: 'edged', colors: { shell: '#ecc98a', light: '#fff0c8', dark: '#8a5a34', mark: '#d29a56', legs: '#f5dfae', claws: '#eec07c', tips: '#b87040', tail: '#eec98c', bulb: '#d98a4e', sting: '#6a3a22', eyes: '#5f86b4' } },
    wasteland: { label: 'Wasteland giant', about: 'As big as a calf\'s head and older than the road. Every plate of it has been somewhere.', size: 3, body: { claws: 1.45, grip: 1.25, arms: 1.05, tail: 1.2, fat: 1.36, sting: 1.55, wide: 1.26, long: 1.05, stout: 1.45, legs: 1.02, head: 0.9, eyes: 0.8, thorns: 1.5 }, options: { armor: 'battered', big: 'right' }, pattern: 'mottled', colors: { shell: '#6f6250', light: '#cdb58c', dark: '#2b231c', mark: '#9a5a34', legs: '#7d6a52', claws: '#74593f', tips: '#2c1f18', tail: '#6a5a48', bulb: '#8f3f24', sting: '#1c1412', eyes: '#e8662a' } },
    night: { label: 'Glowing scorpion', about: 'By day it is nobody in particular. Under a black light, and to its own surprise, it is this.', size: 0.95, body: { claws: 1.1, grip: 1.02, tail: 1.08, fat: 1, sting: 1.15, legs: 1.02, eyes: 1.15 }, options: { armor: 'smooth', light: 'lit' }, pattern: 'edged', colors: { shell: '#1f8f98', light: '#8ff5e4', dark: '#0b3a4e', mark: '#22c4b4', legs: '#2aa8a8', claws: '#1f9aa2', tips: '#0d5468', tail: '#1f9aa0', bulb: '#5ff0d8', sting: '#0c3040', eyes: '#c8f05a', glow: '#8dfff0' } },
  },
  skeleton(t) {
    const s = crawler(onLegs(bones(t), t.body.legs ?? 1), { head: 0.2, jaw: [0, 30, 0], clawOver: [0.47, 0.88, 0] }), { z0, z1, girth } = plan(t), y = s.j('Body')[1];
    WAYS.set(s, plan(t).ways);
    // the young sit just under the skin of the back, two to each half of it
    [[0.1, 0.42], [0.34, -0.42], [0.6, 0.4], [0.8, -0.3]].forEach(([v, x], i) => { const g = girth(v); s.bone('Young' + (i + 1), i < 2 ? 'Abdomen' : 'Abdomen2', [g[0] * x, y + g[1] * Math.sqrt(1 - x * x) * 0.9, lerp(z0, z1, v)]); });
    s.bone('Sand', 'Tow', s.j('Body'));
    // where a lantern is hung: on the underside of the tail's last ring, or on the thread
    { const n = whip(t) ? 3 : 5, [a, z] = crawlerOf(s).joints.tail![n]; s.bone('Hang', 'Tail' + n, [0, a - (whip(t) ? 0.02 : plan(t).thickTail * 1.02 + 0.008), z]); }
    for (const n of [1, 2]) s.bone('Clod' + n, 'Tow', [0, y * 0.75, -0.05]);
    if (whip(t)) { const [, a, z] = s.j('Tail1'); for (const n of [1, 2, 3]) s.bone('Drop' + n, 'Abdomen2', [0, a, z + 0.02]); }
    return s;
  },
  flesh(k) {
    const f = k.flesh, t = k.traits, { b, w, h, z0, z1, girth, thickTail, ways } = plan(t), J = crawlerOf(k.skel).joints, B = k.local('Body'), H = k.local('Head', h), y = k.j('Body')[1], st = b('stout');
    f.cell = 0.0112;
    // (the claws of its feet are smaller than a cell where it is seen from afar)
    f.finer('y', -0.02, 0.03, 1.8);
    // the shield over its front half: two lobes in front with a notch between them, a furrow down the middle, and one to every leg
    f.tube({ part: 'shield', bones: ['Body', 'Head'], k: 0.014, cap: 0.4, e: 2.5, keys: [{ p: B(0, 0, -0.088), r: [0.116 * w, 0.064, 0.05] }, { p: B(0, 0.004, -0.02), r: [0.122 * w, 0.076, 0.056] }, { p: B(0, 0.004, 0.065), r: [0.1 * lerp(w, h, 0.5), 0.074, 0.056] }, { p: H(0, 0, 0.075), r: [0.078 * h, 0.056 * h, 0.044] }] });
    f.both(() => { f.ball({ part: 'shield', bone: 'Head', at: H(0.046, 0.012, 0.072), r: [0.042 * h, 0.042 * h, 0.044 * h], k: 0.022 }); f.crease([H(0.012, 0.09, 0.03), H(0.05, 0.075, -0.012), B(0.105 * w, 0.03, 0.03)], 0.01, 0.01, 'shield'); f.crease([B(0.02, 0.085, -0.045), B(0.075 * w, 0.07, -0.038), B(0.118 * w, 0.02, -0.03)], 0.01, 0.009, 'shield'); });
    f.crease([B(0, 0.09, -0.085), B(0, 0.095, 0), H(0, 0.075, 0.1), H(0, 0.03, 0.125)], 0.011, 0.016, 'shield');
    // the plates of its back, each over the next one
    for (let i = PLATES - 1; i >= 0; i--) { const a = i / PLATES, c = (i + 1) / PLATES, at = (v: number): V3 => [0, y, lerp(z0, z1, v)]; plate(k, 'plate' + i, i < 1 ? ['Body', 'Abdomen'] : i < 3 ? ['Abdomen'] : i < 4 ? ['Abdomen', 'Abdomen2'] : ['Abdomen2'], at(a), at(c), girth(a), girth(c)); }
    // the combs under it, that it feels the ground with
    f.both(() => f.tube({ part: 'comb', bones: ['Body'], k: 0.006, keys: [{ p: B(0.022, -0.052, -0.075), r: 0.013 }, { p: B(0.06, -0.062, -0.1), r: 0.012 }, { p: B(0.098 * w, -0.058, -0.135), r: 0.009 }] }));
    // chelicerae: the two small pincers it eats with
    const [j0, j1] = J.jaws!;
    f.both(() => f.limb('jaw', 0.008, () => f.tube({ part: 'jaw', bones: ['LeftJaw'], k: 0.006, keys: [{ p: [j0[0], j0[1] + 0.004, j0[2] - 0.03], r: [0.024 * h, 0.022 * h] }, { p: [j0[0], j0[1], lerp(j0[2], j1[2], 0.4)], r: [0.027 * h, 0.026 * h] }, { p: [j1[0], j1[1] + 0.006, lerp(j0[2], j1[2], 0.85)], r: [0.015 * h, 0.017 * h] }] })));
    legs(k, (i) => ({ ...LEGS.spider, r: 0.026 * st * [whip(t) ? 0.72 : 0.94, 1, 1.04, 1.12][i], coxa: 1.2, flat: 0.8 }));
    const q = b('grip');
    pincers(k, (side) => { const z = J.arms!.size![side === 'Left' ? 0 : 1], r = Math.sqrt(z) * 0.026 * lerp(1, q, 0.45); return { arm: r, fore: r * 1.22, palm: [0.045 * q, 0.054 * q], finger: 0.5 * Math.pow(q, -0.45), bow: 0.15 + 0.05 * q }; });
    if (whip(t)) {
      // two short rings, and out of them the thread (`parts`)
      f.limb('tail', 0.01, () => { for (const i of [1, 0]) { const a = J.tail![i], c = J.tail![i + 1], r = 0.03 - 0.007 * i; plate(k, 'seg' + (i + 1), [`Tail${i + 1}`], [0, ...a], [0, ...c], [r, r, r], [r * 0.9, r * 0.9, r * 0.9]); } });
      return;
    }
    f.limb('tail', 0.012, () => {
      for (let i = 0; i < 5; i++) {
        const a = J.tail![i], c = J.tail![i + 1], r = thickTail * [1.04, 1, 0.97, 0.95, 0.93][i] * (i === 4 ? 0.98 : 1), P = (v: number, x = 0, o = 0): V3 => { const d = ways[i] * DEG; return [x, lerp(a[0], c[0], v) + Math.cos(d) * o, lerp(a[1], c[1], v) + Math.sin(d) * o]; };
        f.tube({ part: 'seg' + (i + 1), bones: [`Tail${i + 1}`], k: 0.004, cap: 0.5, e: 2.9, keys: [{ p: P(0.02), r: [r * 0.74, r * 0.72] }, { p: P(0.28), r: [r * 0.98, r * 0.92] }, { p: P(0.72), r: [r * 1.1, r * 1.04] }, { p: P(0.97), r: [r * 0.84, r * 0.82] }] });
        // the keels along it
        f.both(() => { for (const [x, o] of [[0.8, 0.76], [0.94, -0.5]]) f.crease([P(0.14, r * x * 0.95, r * o), P(0.5, r * x * 1.06, r * o * 1.05), P(0.92, r * x, r * o)], 0.0085, -0.0075, 'seg' + (i + 1)); });
      }
      const a = J.tail![5], c = J.tail![6], s = b('sting') * Math.pow(b('fat'), 0.35), P = (v: number): V3 => [0, lerp(a[0], c[0], v), lerp(a[1], c[1], v)];
      f.tube({ part: 'bulb', bones: ['Tail6'], k: 0.006, cap: 0.8, keys: [{ p: P(0.06), r: 0.024 * s }, { p: P(0.42), r: [0.042 * s, 0.041 * s] }, { p: P(0.8), r: [0.036 * s, 0.035 * s] }, { p: P(1.08), r: 0.017 * s }] });
    });
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] && y > 0.13 ? 1.5 : 1),
  fur: null,
  paint(p, c, t) {
    const seed = t.seed, l = legOf(p), n = noise(p.x, p.y, p.z, 0.05, seed), claw = /^(palm|finger|forearm|arm)$/.test(p.part), seg = p.part.startsWith('seg'), back = p.part.startsWith('plate'), top = edge(p.ny, -0.15, 0.3);
    if (p.on === 'whip') { p.set(c.tail).mix(c.dark, 0.5 * edge((p.along * 26) % 1, 0.7, 0.1)); return; }
    if (l) {
      p.set(c.legs).mix(c.light, 0.45 * p.under(-30, 30));
      if (t.pattern === 'banded') p.mix(c.mark, l.piece === 'coxa' ? 0 : 0.8 * edge(p.s, 0.62, 0.05));
      if (t.pattern === 'mottled') p.mix(c.mark, 0.5 * grime(p, 0.05, seed + 3, 0.4));
      if (l.piece === 'foot') p.mix(c.tips, 0.75 * edge(p.s, 0.86, 0.06));
      if (l.piece !== 'coxa') p.mix(c.dark, 0.7 * joints(p, 0.045));
    } else if (claw) {
      const f = p.part === 'finger' ? edge(p.s, 0.22 + 0.1 * n, 0.05) : p.part === 'palm' ? edge(p.s, 0.72 + 0.05 * n, 0.03) : 0;
      p.set(c.claws).mix(c.light, 0.5 * (p.part === 'palm' ? edge(-p.ny, 0.45, 0.3) : p.under(-30, 30))).mix(c.tips, 0.92 * f);
      if (p.part === 'arm' || p.part === 'forearm') p.mix(c.dark, 0.65 * joints(p, 0.05));
      if (t.pattern === 'mottled') p.mix(c.mark, 0.45 * (1 - f) * grime(p, 0.06, seed + 5, 0.4));
    } else if (seg) {
      p.set(c.tail).mix(c.light, 0.35 * p.under(-40, 30));
      if (t.pattern === 'edged' && p.part === 'seg5') p.mix(c.dark, 0.7);
      if (t.pattern === 'banded') p.mix(c.mark, 0.8 * edge(p.s, 0.5, 0.05));
      if (t.pattern === 'mottled') p.mix(c.mark, 0.5 * grime(p, 0.05, seed + 7, 0.4));
      p.mix(c.dark, 0.7 * (1 - edge(p.s, 0.06, 0.05))).mix(c.dark, 0.7 * edge(p.s, 0.93, 0.04));
    } else if (p.part === 'bulb') p.set(c.bulb).mix(c.sting, 0.7 * edge(p.s, 0.78, 0.1));
    else if (p.part === 'jaw') p.set(c.claws).mix(c.light, 0.25).mix(c.tips, 0.8 * edge(p.s, 0.72, 0.06));
    else if (p.part === 'comb') p.set(c.light).mix(c.dark, 0.6 * edge((p.s * 9) % 1, 0.6, 0.1));
    else {
      p.set(c.shell);
      // under it: pale, in bands
      p.mix(c.light, 0.75 * edge(-p.ny, 0.35, 0.2));
      const x = Math.abs(p.x) / plan(t).w;
      if (t.pattern === 'striped') p.mix(c.mark, 0.9 * top * edge(x, 0.036, 0.008) * (1 - edge(x, 0.082 + 0.012 * n, 0.01)));
      if (t.pattern === 'mottled') p.mix(c.mark, 0.62 * top * grime(p, 0.08, seed, 0.42)).mix(c.light, 0.4 * top * edge(cloud(p.x, p.y, p.z, 0.05, seed + 9), 0.62, 0.05));
      if (t.pattern === 'banded' && back) p.mix(c.mark, 0.85 * top * (1 - edge(p.s, 0.4, 0.06)));
      if (t.pattern === 'edged' && !back) p.mix(c.mark, 0.6 * top * (1 - edge(Math.abs(p.x) + 0.35 * Math.max(0, p.z), 0.05, 0.02)) * edge(noise(p.x, p.y, p.z, 0.03, 4), 0.3, 0.2));
      if (t.pattern === 'edged' && back) p.mix(c.mark, 0.5 * top * (1 - edge(p.s, 0.45, 0.2)));
      if (back) seams(p, p.s, c.light, c.dark, { rim: t.pattern === 'plain' ? 0.3 : 0.75, dark: 0.8 });
      if (p.on === 'lid') p.set(c.shell).tone(1.15).mix(c.light, 0.16);
    }
    armour(p, c, t, back || seg || claw || p.part === 'shield');
  },
  channels: {
    sting: { kind: 'plastic', color: 'sting' }, nip: { kind: 'plastic', color: 'light' }, thorn: { kind: 'leather', color: 'tips' }, lamp: { kind: 'glow', color: 'glow' }, young: { kind: 'plastic', color: 'light' }, youngTip: { kind: 'plastic', color: 'tips' }, sand: { kind: 'felt', color: '#dcc08c' }, vinegar: { kind: 'glass', color: '#e6f09a', opacity: 0.6 },
  },
  parts(k) {
    const t = k.traits, { b, h, eye, y0, girth, z0, z1, ways } = plan(t), J = crawlerOf(k.skel).joints, H = k.local('Head', h), y = k.j('Body')[1], T = J.tail!;
    k.eye({ at: J.eye, r: eye, dir: [0.24, 0.1, 1], iris: 0.68, pupil: 0.55, lid: b('eyes') < 0.6 ? 4 : 18, slant: -6, rim: 0.16, glint: 0.28 });
    for (const [x, z, r] of [[0.9, 0.36, 0.012], [1, 0.08, 0.0105]]) orb(k, H(0.03, 0.012, 0.045), r * h, [x, 0.3, z]);
    // teeth on the cutting edges
    for (const side of ['Left', 'Right'] as const) { const z = J.arms!.size![side === 'Left' ? 0 : 1], n = 6; for (let i = 0; i < n; i++) k.bead('nip', clawEdge(k, side, lerp(0.16, 0.88, i / (n - 1))), 0.0072 * z * (1 - (0.4 * i) / n) * (i % 2 ? 0.75 : 1.1), k.on(side + 'Claw'), { rows: 5, cols: 7 }); }
    k.sides((s, side) => { const [, e] = J.jaws!; for (const g of [1, -1]) k.spike('sting', [[(e[0] + 0.007 * g) * s, e[1] + 0.012, e[2] - 0.016], [(e[0] + 0.008 * g) * s, e[1] + 0.004, e[2] + 0.004], [(e[0] + 0.001 * g) * s, e[1] - 0.004, e[2] + 0.02]], 0.0065 * h, k.on(side + 'Jaw'), { cols: 6, steps: 4 }); });
    tips(k, 0.02 * Math.sqrt(b('stout')), 0.0048 * Math.sqrt(b('stout')), 'thorn');
    if (whip(t)) {
      const line = curve(T.slice(1).map(([a, z]) => new Vector3(0, a, z))), skin = k.chain(['Tail2', 'Tail3', 'Tail4', 'Tail5', 'Tail6']);
      k.coat('whip', (sink) => sweep(sink, Array.from({ length: 41 }, (_, i) => line(i / 40)), (v) => lerp(0.0125, 0.0045, v) * (1 + 0.16 * (Math.round(v * 40) % 2)), (q) => skin(q), { cols: k.n(8), caps: true }));
    } else {
      // the sting itself, out of the end of the bulb, bent down
      const s = b('sting'), e = T[6], a = ways[5] * DEG, P = (l: number, o: number): V3 => [0, e[0] + (Math.sin(a) * l + Math.cos(a) * o) * s, e[1] + (-Math.cos(a) * l + Math.sin(a) * o) * s];
      k.spike('sting', [P(-0.012, 0), P(0.024, 0.006), P(0.052, 0.03), P(0.062, 0.066)], 0.0165 * s, k.on('Tail6'), { tip: 0.05, cols: 9, steps: 9 });
    }
    // thorns on the edges of the plates, down the tail and on the arms
    const th = b('thorns');
    if (th > 0.05) {
      const row: Parameters<typeof spines>[2] = [];
      for (let i = 1; i < 6; i++) { const v = (i + 0.78) / PLATES, g = girth(v); row.push({ from: [0, y, lerp(z0, z1, v)], way: [g[0], g[1] * 0.42, -0.02], len: 0.03 * th, r: 0.0085 * Math.sqrt(th), bend: [0, 0.1, -0.35] }); if (t.options.armor === 'battered') row.push({ from: [0, y, lerp(z0, z1, v)], way: [g[0] * 0.42, g[1], -0.01], len: 0.024 * th, r: 0.0085 * Math.sqrt(th), bend: [0, 0.1, -0.4] }); }
      const s = k.sink('thorn'), list: Thorns['list'] = [];
      for (const q of row) { const from = s.count; spines(k, 'thorn', [q], { cols: 6 }); list.push({ from, to: s.count, z: q.from[2], up: q.way[1] > q.way[0] }); }
      THORNS.set(k, { s, list });
      if (!whip(t)) for (let i = 0; i < 5; i++) { const a = T[i], q = T[i + 1], d = ways[i] * DEG, o: V3 = [0, lerp(a[0], q[0], 0.8), lerp(a[1], q[1], 0.8)]; spines(k, 'thorn', [{ from: o, way: [0.6, Math.cos(d), Math.sin(d)], len: 0.022 * th, r: 0.007 * Math.sqrt(th) }, { from: o, way: [1, -0.2 * Math.cos(d), -0.2 * Math.sin(d)], len: 0.016 * th, r: 0.006 * Math.sqrt(th) }], { cols: 5, bone: `Tail${i + 1}` }); }
      // (a row along the inside of the arms, that a whip scorpion holds its supper with)
      k.sides((_s, side) => { const a = new Vector3(...k.j(side + 'Arm')), c = new Vector3(...k.j(side + 'Forearm')), e = new Vector3(...k.j(side + 'Wrist')); for (const [o, q, v, bone] of [[a, c, 0.75, 'Arm'], [c, e, 0.35, 'Forearm'], [c, e, 0.75, 'Forearm']] as const) { const m = o.clone().lerp(q, v), out = new Vector3(0, 0.35, 1), g = k.flesh.hit(m, out, 0.2); if (g) k.spike('thorn', [g.clone().addScaledVector(out, -0.006), g.clone().addScaledVector(out, 0.016 * th), g.clone().addScaledVector(out, 0.028 * th)], 0.007 * Math.sqrt(th), k.on(side + bone), { cols: 6, steps: 3 }); } });
    }
    if (t.options.light === 'lit') {
      // light along the hind edge of its plates, in spots down its tail and its arms, and round its shield
      const arc = (z: number, g: V3, to: number, off = 1.015): Vector3[] => Array.from({ length: 13 }, (_, i) => { const a = lerp(-to, to, i / 12) * DEG; return new Vector3(Math.sin(a) * g[0] * off, y + Math.cos(a) * g[1] * off, z); }), glow = (at: Vector3, way: V3, r: number, bone: string) => { const n = new Vector3(...way).normalize(), g = k.flesh.hit(at, n, 0.2); if (g) k.bead('lamp', g.clone().addScaledVector(n, r * 0.1), r, k.on(bone), { rows: 6, cols: 9 }); };
      for (let i = 0; i < PLATES; i++) { const v = (i + 0.93) / PLATES, l = arc(lerp(z0, z1, v), girth(v), 74, 1.05); sweep(k.sink('lamp'), l, (q) => 0.0056 * Math.sqrt(Math.sin(Math.PI * clamp(q, 0.03, 0.97))), k.skinAt, { cols: 6, caps: true }); }
      k.sides((s) => { for (let i = 0; i < 4; i++) glow(new Vector3(0, y0, lerp(-0.055, 0.075, i / 3)), [s, 0.42, 0], 0.0088, 'Body'); });
      if (!whip(t)) for (let i = 0; i < 5; i++) { const a = T[i], q = T[i + 1], d = ways[i] * DEG; for (const [v, r] of [[0.35, 0.0072], [0.68, 0.0088]]) k.sides((s) => glow(new Vector3(0, lerp(a[0], q[0], v), lerp(a[1], q[1], v)), [s, 0.5 * Math.cos(d), 0.5 * Math.sin(d)], r, `Tail${i + 1}`)); }
      k.sides((s, side) => { const a = new Vector3(...k.j(side + 'Arm')), c = new Vector3(...k.j(side + 'Forearm')), e = new Vector3(...k.j(side + 'Wrist')), f = new Vector3(...k.j(side + 'Claw')); for (const [o, q, v, r, bone] of [[a, c, 0.6, 0.0075, 'Arm'], [c, e, 0.35, 0.0085, 'Forearm'], [c, e, 0.68, 0.0095, 'Forearm'], [e, f, 0.3, 0.0085, 'Wrist'], [e, f, 0.62, 0.011, 'Wrist'], [e, f, 0.95, 0.0085, 'Wrist']] as const) glow(o.clone().lerp(q, v), [s * 0.5, 1, 0], r, side + bone); });
    }
    places(k, { neck: null });
    props(k);
  },
  manner: {},
  gaits: crawl(8),
  clips: hung({ ...PLAN, ...alive(CLIPS) }),
  wear: WEAR,
  bare: ['neck'],
});

/** What the shell is like, over its colours: grain, light, and the marks of a long life. */
function armour(p: Spot, c: Record<string, RGB>, t: Traits, shell: boolean): void {
  const way = t.options.armor, n = noise(p.x, p.y, p.z, 0.05, t.seed), top = edge(p.ny, -0.1, 0.35);
  if (shell && !p.on) {
    if (way !== 'smooth') p.mix(c.dark, 0.38 * pits(p, 0.022, 0.2, t.seed) * top).mix(c.light, 0.3 * pits(p, 0.026, 0.16, t.seed + 5) * top);
    if (way === 'battered') p.mix(c.dark, 0.5 * grime(p, 0.045, t.seed + 2, 0.3)).mix(c.light, 0.9 * scars(p, t.seed));
  }
  p.on ||= 'skin';
  p.tone(0.94 + 0.12 * n);
  if (shell || legOf(p) || p.part === 'bulb' || p.part === 'jaw') p.mix([1, 1, 1], (way === 'battered' ? 0.3 : way === 'grained' ? 0.55 : 0.7) * gloss(p, p.part === 'shield' ? 13 : 12, undefined, 0.5));
}
