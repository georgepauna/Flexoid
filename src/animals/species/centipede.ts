import { Matrix4, Vector3 } from 'three';
import { sweep } from '../../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { ball, lathe, sheet } from '../../core/prims';
import { alive, feel, fidget, gaze, go, jaws, squat } from '../clips/crawler';
import { aboard, crawler, crawlerOf, CrawlerJoints, CrawlLeg, feelers, frames, gloss, joints, legJoints, legOf, LEGS, LegLook, longOf, onLegs, pits, places, point, show, thick } from '../crawlers';
import { grime, lay, plate, seams, Way } from '../creepers';
import type { TubeKey } from '../flesh';
import type { Gait } from '../gait';
import { clasp, clip, frame, hoop, ribbon, tuft } from '../insects';
import type { Kit, RingPoint } from '../kit';
import { cloud, edge, noise } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import type { Skel, V3, YZ } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';

/**
 * Everything long that goes on more legs than one cares to count. Its trunk is eight pieces, from its neck to its end; each
 * has one leg a side that is posed (`CHAINS`) and carries the next one or two along with it, so that sixteen or twenty-four
 * pairs go in a wave on no more than ninety bones. The root lies in the second piece: the front rears up, the rest follows.
 */
const DEG = Math.PI / 180, PIECES = ['Chest', 'Body', 'Abdomen', 'Abdomen2', 'Abdomen3', 'Abdomen4', 'Abdomen5', 'Abdomen6'], N = PIECES.length, ROOT = 1.5 / N, BIG = 22;
type Form = 'centipede' | 'millipede' | 'pill' | 'caterpillar';
const formOf = (o: { options: Record<string, string> }): Form => o.options.form as Form;
/** How long, how wide, high and deep (half of it), how high its middle is; how many legs are posed and how many go with each; how many plates; how wide it is along it. */
interface Build { len: number; half: V3; y: number; chains: number; per: number; rings: number; taper: [number, number][] }
const BUILDS: Record<Form, Build> = {
  centipede: { len: 1, half: [0.082, 0.052, 0.038], y: 0.086, chains: 8, per: 2, rings: 16, taper: [[0, 0.86], [0.1, 1], [0.8, 1], [1, 0.7]] },
  millipede: { len: 1.04, half: [0.06, 0.062, 0.054], y: 0.096, chains: 8, per: 3, rings: 24, taper: [[0, 0.92], [0.08, 1], [0.86, 1], [1, 0.64]] },
  pill: { len: 0.5, half: [0.13, 0.1, 0.024], y: 0.06, chains: 7, per: 1, rings: 8, taper: [[0, 0.68], [0.2, 0.92], [0.5, 1], [0.75, 0.93], [1, 0.55]] },
  caterpillar: { len: 0.84, half: [0.066, 0.072, 0.058], y: 0.102, chains: 8, per: 1, rings: 12, taper: [[0, 0.86], [0.12, 1], [0.35, 1.06], [0.8, 1], [1, 0.74]] },
};
function plan(t: Traits) {
  const b = (n: string) => t.body[n] ?? 1, form = formOf(t), B = BUILDS[form], w = b('wide'), tall = b('tall'), h = b('head') * (1 + 0.08 * t.toon) * (form === 'pill' ? 1.12 : form === 'centipede' ? 1.16 : 1), len = B.len * b('long'), y = B.y + (tall - 1) * B.half[2] * 0.6, zf = len * ROOT;
  const taper = (s: number): number => { const k = B.taper, i = Math.min(k.length - 2, Math.max(0, k.findIndex((_, j) => j === k.length - 2 || s < k[j + 1][0]))); return lerp(k[i][1], k[i + 1][1], clamp((s - k[i][0]) / (k[i + 1][0] - k[i][0]), 0, 1)); };
  return { b, form, B, w, tall, h, len, y, zf, eye: { centipede: 0.0335, millipede: 0.031, pill: 0.031, caterpillar: 0.033 }[form] * h * b('eyes'), z: (s: number) => zf - len * s, girth: (s: number): V3 => { const q = taper(s); return [B.half[0] * w * q, B.half[1] * tall * q, B.half[2] * lerp(1, tall, 0.6) * lerp(1, q, 0.6)]; } };
}
function bones(t: Traits): CrawlerJoints {
  const M = plan(t), { form, B, h, y, zf, z, girth, eye, b } = M, H = (x: number, u: number, v: number): V3 => [x * h, y + u * h, zf + v * h], F = b('feelers'), at = (r: V3, ...p: V3[]): V3[] => [r, ...p.map((q): V3 => [r[0] + q[0] * F, r[1] + q[1] * F, r[2] + q[2] * F])], e = { centipede: H(0.035, 0.03, 0.06), millipede: H(0.032, 0.03, 0.052), pill: H(0.042, 0.03, 0.034), caterpillar: H(0.036, 0.024, 0.088) }[form];
  const legs = Array.from({ length: B.chains }, (_, i): CrawlLeg => {
    const s = (i + 0.5) / N, f = i / (B.chains - 1), g = girth(s), on = PIECES[i];
    if (form === 'centipede') { const k = 1 + 0.2 * f * f, hip: V3 = [g[0] * 0.8, y - 0.01, z(s)]; return { on, hip, way: lerp(26, -42, f), knee: [0.046 * k, hip[1] + 0.05], ankle: [0.11 * k, 0.054], foot: 0.156 * k, toe: lerp(8, -8, f) }; }
    if (form === 'millipede') return { on, hip: [0.031 * M.w, 0.052, z(s)], way: lerp(12, -14, f), knee: [0.03, 0.055], ankle: [0.044, 0.03], foot: 0.054 };
    if (form === 'pill') return { on, hip: [g[0] * 0.58, 0.05, z(s)], way: lerp(34, -44, f), knee: [0.045, 0.064], ankle: [0.074, 0.034], foot: 0.092 };
    // three pairs of true legs in front, four of soft ones in the middle, and claspers at its end
    return i < 3 ? { on, hip: [0.032 * M.w, 0.052, z(s) + 0.012], way: 38, knee: [0.021, 0.049], ankle: [0.031, 0.029], foot: 0.034 } : { on, hip: [0.036 * M.w, 0.052, z(s)], way: i > 6 ? -48 : 0, knee: [0.018, 0.05], ankle: [0.026, 0.028], foot: 0.021 };
  });
  const root = { centipede: H(0.014, 0, 0.092), millipede: H(0.026, 0.004, 0.068), pill: H(0.012, -0.014, 0.052), caterpillar: H(0.02, 0.058, 0.05) }[form];
  return {
    body: [y, 0], chest: [y, z(1 / N)], head: [y, zf],
    abdomen: Array.from({ length: N - 1 }, (_, i): YZ => [y, z((i + 2) / N)]),
    eye: [Math.max(e[0], eye * 0.97), e[1] + (eye / h - 0.032) * 0.2, e[2]],
    jaws: form === 'centipede' ? [H(0.05, -0.018, 0.02), H(0.018, -0.03, 0.11)] : form === 'caterpillar' ? [H(0.018, -0.03, 0.09), H(0.009, -0.038, 0.118)] : [H(0.02, -0.024, 0.05), H(0.01, -0.034, 0.078)],
    feelers: form === 'centipede' ? at(root, [0.024, 0.02, 0.075], [0.076, 0.056, 0.17], [0.15, 0.03, 0.27]) : form === 'millipede' ? at(root, [0.032, 0.03, 0.028], [0.05, 0.022, 0.068], [0.056, -0.012, 0.1]) : form === 'pill' ? at(root, [0.034, 0.016, 0.045], [0.076, 0.034, 0.094], [0.112, -0.012, 0.136]) : at(root, [0.006, 0.03, 0.006], [0.018, 0.055, 0.02], [0.032, 0.066, 0.042]),
    legs,
    mouth: [y - 0.026 * h, zf + 0.092 * h],
  };
}

// ---- how it moves -----------------------------------------------------------------------------------------------------------------------------
const LONG = new WeakMap<Skel, number>();
/** Units as leg lengths. */
const L = (a: ClipContext, units: number): number => units / a.L;
/** Its pieces turned, each the way `way` says (0 the first, behind the neck), with one of them left where it is: the front rears, the rest stands. */
function bend(p: APose, a: ClipContext, way: (i: number) => Way, pin: number | null = 5, o: { side?: boolean } = {}): APose {
  const w = way(1);
  p.left += w.left ?? 0;
  p.up += w.up ?? 0;
  p.roll += w.roll ?? 0;
  lay(p, ['Chest'], () => way(0), w);
  lay(p, PIECES.slice(2), (i) => way(i + 2), w);
  if (pin !== null) { const i = p.skel.index[PIECES[pin]], d = p.skel.at[i].clone().sub(frames({ ...p, y: 0, z: 0 } as APose, a.L)(i).p); p.y += L(a, d.y); p.z += L(a, d.z); if (o.side) p.x += L(a, d.x); }
  return p;
}
/** Its middle line through places: `at(s)` how far to its left and how far up it is there (0 the neck, 1 its end), in units. */
function path(p: APose, a: ClipContext, at: (s: number) => { x?: number; y?: number }, more?: (i: number) => Way): APose {
  const l = LONG.get(p.skel)! / N, n = Array.from({ length: N + 1 }, (_, j) => at(j / N)), of = (v: number) => Math.asin(clamp(v / l, -0.94, 0.94)) / DEG;
  bend(p, a, (i) => { const m = more?.(i) ?? {}; return { left: of((n[i].x ?? 0) - (n[i + 1].x ?? 0)) + (m.left ?? 0), up: of((n[i].y ?? 0) - (n[i + 1].y ?? 0)) + (m.up ?? 0), roll: m.roll }; }, null);
  p.x += L(a, ((n[1].x ?? 0) + (n[2].x ?? 0)) / 2);
  p.y += L(a, ((n[1].y ?? 0) + (n[2].y ?? 0)) / 2);
  return p;
}
/** All of it moved so that its middle is where the middle of it stands, `k` of the way. */
function centre(p: APose, a: ClipContext, k = 1): void {
  const f = frames(p, a.L), m = new Vector3(), r = new Vector3();
  for (const b of PIECES) m.add(f(p.skel.index[b]).p), r.add(p.skel.at[p.skel.index[b]]);
  p.x += (L(a, r.x - m.x) / N) * k;
  p.z += (L(a, r.z - m.z) / N) * k;
}
/** The feet go where a bend that lasts takes them, and stand there. */
function follow(p: APose, a: ClipContext): void {
  const f = frames(p, a.L), s = p.skel;
  for (const l of s.legs) { const on = s.parent[s.index[l.bones[0]]], b = f(on), toe = s.at[s.index[l.toe]], v = toe.clone().sub(s.at[on]).applyQuaternion(b.q).add(b.p); p.shift(l.id, { out: L(a, v.x - toe.x) * l.side, ahead: L(a, v.z - toe.z) }); }
}
const chains = (p: APose): number => crawlerOf(p.skel).walk.length / 2;
/** Every leg of it: its id, which one from the front (0 to 1), its side. */
const each = (p: APose, say: (id: string, n: number, f: number, g: 1 | -1) => void): void => { const c = chains(p); for (let n = 1; n <= c; n++) { say('L' + n, n, (n - 1) / (c - 1), 1); say('R' + n, n, (n - 1) / (c - 1), -1); } };
/** What the wave of its steps does to the trunk: a centipede swims over them from side to side, a caterpillar has a hump go through it. */
function sway(p: APose, a: ClipContext, u: number, k = 1, gait = 'walk'): void {
  const f = formOf(a), up = 1 - a.gaits[gait].down;
  // (the hump is where the feet are off the ground)
  if (f === 'caterpillar') path(p, a, (s) => ({ y: 0.019 * Math.min(k, 1.35) * bump(round(u + (s - 0.0625) * 1.1 + up / 2 + 0.5) - 0.5, up / 2 + 0.1) }));
  else path(p, a, (s) => ({ x: { centipede: 0.0135, millipede: 0.006, pill: 0.0025 }[f] * k * (0.5 + 0.7 * s) * wave(u - s * (f === 'centipede' ? 1.6 : 1)) }));
  if (f === 'pill') p.roll += 2 * k * wave(u);
}
/** Its front raised, `k` of the way to `up` degrees and turned to its left, the head kept level; the legs there held in the air, never still. */
function rear(p: APose, a: ClipContext, k: number, o: { up?: number; left?: number; u?: number; busy?: number; head?: number } = {}): void {
  const f = formOf(a), up = (o.up ?? 58) * (f === 'pill' ? 0.62 : f === 'centipede' ? 0.92 : 1) * k, l = (o.left ?? 0) * k, u = o.u ?? 0, busy = o.busy ?? 1;
  bend(p, a, (i) => ({ up: up * ([1, 0.94, 0.66, 0.24][i] ?? 0), left: l * ([1, 0.75, 0.42, 0.15][i] ?? 0) }), 5, { side: true });
  p.head({ up: -(up + 10 * k) * (o.head ?? 0.8), left: l * 0.2 });
  each(p, (id, n, _f, g) => { if (n > 3) return; const q = clamp(k * [1.6, 1.4, 1.1][n - 1], 0, 1); aboard(p, id, q); p.shift(id, { up: q * busy * (0.25 + 0.4 * wave(u + n * 0.16 + (g > 0 ? 0 : 0.5))), out: q * (-0.25 + 0.12 * busy * wave(u + n * 0.16 + 0.25)), ahead: 0.35 * q * busy * wave(u + n * 0.16 + (g > 0 ? 0.25 : 0.75)) }); });
}
/** Rolled up, `k` of the way: a pill into a ball, a millipede on its side into a spiral, the others round in a ring on the ground, their feet with them. */
function coil(p: APose, a: ClipContext, k: number, o: { turn?: number } = {}): void {
  const f = formOf(a), q = clamp(k * (f === 'millipede' ? 2.1 : 4), 0, 1), over = smoothstep(0.12, 0.8, k);
  if (f === 'pill') {
    bend(p, a, (i) => ({ up: (i ? 45 * (i - 1) : -45) * k - 24 * k + (o.turn ?? 0) }), null);
    p.head({ up: -46 * k });
    feel(p, { up: -60 * k, out: -30 * k, curl: -40 * k });
  } else if (f === 'millipede') {
    const cum = [62, 0, -58, -112, -162, -208, -250, -288];
    bend(p, a, (i) => ({ left: cum[i] * k + 40 * k, roll: 90 * over }), null);
    p.head({ up: -44 * k });
    feel(p, { up: -30 * k, curl: -40 * k });
  } else {
    bend(p, a, (i) => ({ left: (34 + (f === 'caterpillar' ? 32 : 39) * (1 - i)) * k }), null);
    p.head({ left: 28 * k, up: -4 * k });
    feel(p, { out: -14 * k, up: -8 * k });
  }
  if (f === 'pill') each(p, (id) => { aboard(p, id, q); p.shift(id, { out: -1.7 * k, up: 0.35 * k }); });
  // (laid along its sides while it goes over, and then held into the middle of the coil)
  else if (f === 'millipede') each(p, (id) => { point(p, id, q, { way: -80, up: lerp(-4, -84, smoothstep(0.62, 1, over)), far: 0.9 }); });
  else each(p, (id) => aboard(p, id, q));
  centre(p, a, k);
  squat(p, a, f === 'pill' || f === 'millipede' ? q : k, true);
  if (f === 'millipede') p.y += L(a, 0.17) * over * (1 - over);
}
/** Down on its belly in a gentle bend, `k` of the way. */
function lain(p: APose, a: ClipContext, k: number): void {
  const c = formOf(a) === 'pill' ? 0 : 0.034;
  path(p, a, (s) => ({ x: c * k * Math.sin(s * TAU * 0.85 + 0.4) }));
  each(p, (id) => { aboard(p, id, k); p.shift(id, { out: 0.12 * k }); });
  squat(p, a, k, true);
}
/** Its mouth down to the ground, `k` of the way. */
function bowed(p: APose, a: ClipContext, k: number, more = 0): void {
  const q = { centipede: 1, millipede: 0.42, pill: 0.45, caterpillar: 0.3 }[formOf(a)];
  bend(p, a, (i) => ({ up: -([16, 11, 4][i] ?? 0) * k * q }), 4);
  p.head({ up: (-16 * (0.4 + 0.6 * q) + more) * k });
}
/** Its legs thrown up, `k` of the way. */
const cheer = (p: APose, id: string, k: number, f: number): APose => point(p, id, k, { way: lerp(34, -34, f), up: 52, far: 0.95 });
/** 1 as something goes by: `at` how far off it is, `w` half as wide. */
const bump = (at: number, w: number): number => { const v = clamp(1 - Math.abs(at) / w, 0, 1); return v * v * (3 - 2 * v); };
const round = (v: number): number => v - Math.floor(v);

const CLIPS: Record<string, AnimalClip> = {
  Stand: clip('Stand as modelled', 'stand', 1, true, () => {}),
  Idle: clip('Stand', 'stand', 6, true, (p, t, u, a) => {
    // it is never still: a bend goes through it, and once in a while it counts its feet
    path(p, a, (s) => ({ x: 0.007 * (formOf(a) === 'pill' ? 0.3 : 1) * wave(u - s * 0.9) * (0.4 + s) }));
    p.y += 0.05 * wave(u * 3);
    fidget(p, u, 3);
    gaze(p, { left: 20 * hold(t, 0.8, 1, 2.3, 2.5) - 17 * hold(t, 3.6, 3.75, 4.8, 5), up: 5 * wave(u + 0.2), tilt: 8 * hold(t, 3.8, 3.95, 4.8, 5) });
    each(p, (id, _n, f, g) => p.shift(id, { up: 0.55 * bump(t - (g > 0 ? 1.4 : 4.2) - f * 0.7, 0.13) }));
    p.blink(blinks(t, 0.85, 3.65, 3.9, 5.5));
  }),
  LookAround: clip('Look about', 'stand', 6, true, (p, t, u, a) => {
    const l = keys(t, [[0, 0], [0.5, 0], [0.9, 34], [2.3, 38], [2.9, -20], [3.3, -36], [4.7, -32], [5.4, 0], [6, 0]]), k = hold(t, 0.5, 1, 5, 5.6);
    rear(p, a, 0.32 * k, { left: l * 2.1, u: u * 6, busy: 0.6 });
    gaze(p, { left: l * 0.5, up: 5 * k + 5 * wave(u * 2), tilt: l * 0.2 });
    feel(p, { up: 10 * k, wave: 7, at: u * 5 });
    p.blink(blinks(t, 0.6, 2.6, 4.9));
  }),
  Alert: clip('Prick up', 'stand', 2.4, true, (p, t, u, a) => {
    rear(p, a, 0.55, { u: u * 2, busy: 0.25 });
    feel(p, { up: 22 + 3 * wave(t * 5), out: -8, curl: 12, wave: 3, at: t * 5 });
    gaze(p, { left: 12 * hold(t, 0.5, 0.6, 1.2, 1.3) - 12 * hold(t, 1.4, 1.5, 2, 2.1), up: 4 });
    jaws(p, 0.12);
    p.blink(0);
  }),
  Walk: clip('Walk', 'move', 'walk', true, (p, _t, u, a) => {
    go(p, a, 'walk', u);
    sway(p, a, u);
    p.head({ left: 5 * wave(u + 0.1), up: 3 * wave(u * 2) });
    fidget(p, u, 1, 1.2);
  }, { strides: 1 }),
  Run: clip('Run', 'move', 'run', true, (p, _t, u, a) => {
    go(p, a, 'run', u);
    sway(p, a, u, 1.5, 'run');
    p.head({ left: 7 * wave(u + 0.1), up: 4 });
    feel(p, { up: 4, out: 6, wave: 9, at: u });
  }),
  WalkBack: clip('Walk backward', 'move', 'walk', true, (p, _t, u, a) => {
    go(p, a, 'walk', 1 - u, { much: 0.6 });
    sway(p, a, -u, 0.7);
    feel(p, { up: 10, wave: 6, at: u });
    gaze(p, { left: 9 * wave(u), up: 4 });
  }, { speed: -0.6 }),
  TurnLeft: clip('Turn left', 'move', 'walk', true, (p, _t, u, a) => turning(p, a, u, 1)),
  TurnRight: clip('Turn right', 'move', 'walk', true, (p, _t, u, a) => turning(p, a, u, -1)),
  SideLeft: clip('Step left', 'move', 'walk', true, (p, _t, u, a) => siding(p, a, u, 1), { speed: 0 }),
  SideRight: clip('Step right', 'move', 'walk', true, (p, _t, u, a) => siding(p, a, u, -1), { speed: 0 }),
  Sneak: clip('Creep', 'move', 'stalk', true, (p, _t, u, a) => {
    go(p, a, 'stalk', u);
    sway(p, a, u, 1.1, 'stalk');
    feel(p, { up: -6 + 5 * wave(u * 2), out: 14 * wave(u), wave: 7, at: u * 3 });
    gaze(p, { left: 13 * wave(u), up: 6 });
    p.blink(0.2);
  }),
  Jump: clip('Jump', 'move', 1.6, false, (p, t, _u, a) => {
    // it goes over as a wave does: its front is down again before its end has left
    const f = formOf(a), H = f === 'pill' ? 0.16 : 0.13, late = f === 'pill' ? 0.12 : 0.32, y = (s: number) => { const v = clamp((t - 0.36 - s * late) / 0.68, 0, 1); return H * 4 * v * (1 - v); }, crouch = hold(t, 0, 0.26, 0.3, 0.5), land = hold(t, 1.02 + late * 0.6, 1.16 + late * 0.6, 1.2 + late * 0.6, 1.6);
    path(p, a, (s) => ({ y: y(s) }));
    p.y -= 0.42 * crouch + 0.25 * land;
    p.z += L(a, -0.02 * crouch + 0.03 * hold(t, 0.4, 0.7, 0.9, 1.4));
    each(p, (id, n, _f, g) => { const k = clamp(y((n - 0.5) / N) / 0.03, 0, 1); aboard(p, id, k); p.shift(id, { up: 0.3 * k * wave(t * 3 + n * 0.2 + (g > 0 ? 0 : 0.5)), out: -0.15 * k }); });
    feel(p, { up: 16 * crouch - 18 * hold(t, 0.4, 0.55, 0.9, 1.1), curl: 12 * land });
    p.head({ up: 8 * crouch - 8 * land });
    p.blink(0.8 * land);
  }, { marks: { leap: 0.36, land: 1.04 } }),

  SitDown: clip('Sit up', 'rest', 1, false, (p, t, u, a) => sat(p, a, keys(t, [[0, 0], [0.7, 1.06], [1, 1]]), u * 1), { into: 'Sit' }),
  Sit: clip('Sit', 'rest', 5, true, (p, t, u, a) => { sat(p, a, 1, u * 5); gaze(p, { left: 16 * wave(u), up: 3 * wave(u * 2), tilt: 7 * wave(u + 0.2) }); fidget(p, u, 3, 0.8); p.blink(blinks(t, 0.8, 2.7, 4.2)); }),
  StandUp: clip('Stand up from sitting', 'rest', 0.9, false, (p, t, u, a) => sat(p, a, keys(t, [[0, 1], [0.7, -0.03], [0.9, 0]]), u), { into: 'Idle' }),
  LieDown: clip('Lie down', 'rest', 1.5, false, (p, t, _u, a) => {
    lain(p, a, keys(t, [[0.1, 0], [1.1, 1], [1.5, 1]]));
    each(p, (id, _n, f) => p.shift(id, { up: 0.5 * bump(t - 0.35 - f * 0.6, 0.12) }));
    feel(p, { up: -6 * ramp(t, 0.4, 1.2) });
  }, { into: 'Lie' }),
  Lie: clip('Lie', 'rest', 6, true, (p, t, u, a) => {
    lain(p, a, 1);
    p.y += 0.03 * (1 + wave(u * 2));
    feel(p, { up: -6 });
    fidget(p, u, 2, 0.5);
    gaze(p, { left: 14 * hold(t, 1, 1.3, 2.6, 3) - 12 * hold(t, 3.6, 3.9, 4.8, 5.2), up: 5 });
    each(p, (id, _n, f, g) => p.shift(id, { up: g > 0 ? 0.35 * bump(t - 2.2 - f * 0.9, 0.12) : 0 }));
    p.blink(Math.max(0.3, blinks(t, 0.9, 3.4, 5.4)));
  }),
  FallAsleep: clip('Curl up to sleep', 'rest', 2.6, false, (p, t, _u, a) => {
    const k = ramp(t, 0.5, 2.3);
    if (k < 0.999) { const q = 1 - ramp(t, 0.2, 1); if (q > 0) lainOff(p, a, q); }
    coil(p, a, k * nap(a));
    p.blink(Math.max(0.3 * ramp(t, 0, 0.3), hold(t, 0.4, 0.6, 0.75, 1), ramp(t, 1.5, 2.3) * shut(a)));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep', 'rest', 5, true, (p, t, u, a) => {
    coil(p, a, nap(a) * (1 + 0.012 * wave(u)));
    p.y += 0.04 * (1 + wave(u));
    feel(p, { up: 7 * hold(t, 3, 3.06, 3.1, 3.3) }, 'L');
    p.blink(shut(a));
  }),
  GetUp: clip('Get up', 'rest', 1.3, false, (p, t, _u, a) => { lain(p, a, 1 - keys(t, [[0.1, 0], [0.9, 1], [1.3, 1]])); each(p, (id, _n, f) => p.shift(id, { up: 0.5 * bump(t - 0.3 - f * 0.5, 0.12) })); feel(p, { up: 10 * hold(t, 0.4, 0.7, 0.8, 1.2) }); }, { into: 'Idle' }),

  EatStart: clip('Down to eat', 'eat', 0.8, false, (p, t, u, a) => eating(p, a, ramp(t, 0, 0.75), t, u), { into: 'Eat' }),
  Eat: clip('Eat', 'eat', 3, true, (p, t, u, a) => { eating(p, a, 1, t, u); fidget(p, u, 2, 0.6); p.blink(Math.max(0.15, blinks(t, 1.2, 2.6))); }),
  EatEnd: clip('Up from eating', 'eat', 0.8, false, (p, t, u, a) => eating(p, a, 1 - ramp(t, 0.1, 0.8), t, u), { into: 'Idle' }),
  Drink: clip('Drink', 'eat', 3, true, (p, t, u, a) => {
    bowed(p, a, 1, 2.5 * wave(u * 6));
    jaws(p, 0.2 + 0.14 * wave(u * 6));
    feel(p, { up: 14, wave: 4, at: u * 2 });
    path(p, a, (s) => ({ x: 0.006 * wave(u - s) * s }));
    p.blink(Math.max(0.35, blinks(t, 1.5)));
  }),
  Groom: clip('Clean its feet', 'eat', 5, true, (p, t, u, a) => {
    // one foot after the other through its mouth: first down the one side, then down the other
    const g = u < 0.5 ? 1 : -1, v = round(u * 2), k = hold(v, 0.02, 0.25, 0.77, 0.99), w = clamp((v - 0.24) / 0.54, 0, 0.99) * 2, n = 3 + Math.floor(w), pill = formOf(a) === 'pill' ? 0.6 : 1;
    bend(p, a, (i) => ({ left: g * k * pill * ([96, 62, 26, 4][i] ?? 0), up: k * ([10, 8, 4][i] ?? 0) }), 5, { side: true });
    p.head({ left: g * 30 * k, up: -14 * k + 5 * k * wave(t * 4) });
    each(p, (id, m, _f, s) => { if (m <= 2) aboard(p, id, k); if (m > 2 && m < 5 && s === g) { const q = m === n ? k * hold(round(w), 0, 0.2, 0.8, 1) : 0; p.shift(id, { up: 1.5 * q, out: -0.3 * q, ahead: 0.3 * q }); } });
    jaws(p, k * (0.3 + 0.3 * wave(t * 4)));
    feel(p, { up: 8 * k, out: -10 * k, wave: 5, at: u * 4 });
    p.blink(0.45 * k);
  }),

  Call: clip('Drum its feet', 'voice', 2, false, (p, t, _u, a) => {
    // what it has to say it says as others do with their fingers on a table: from the back to the front, twice, and then a click
    const k = hold(t, 0, 0.2, 1.5, 1.9), y = (f: number) => bump(t - 0.32 - (1 - f) * 0.4, 0.085) + bump(t - 0.92 - (1 - f) * 0.34, 0.075), snap = hold(t, 1.38, 1.42, 1.45, 1.5);
    rear(p, a, 0.24 * k, { u: t * 2, busy: 0.2 });
    each(p, (id, _n, f, g) => p.shift(id, { up: 1.1 * y(clamp(f + 0.03 * g, 0, 1)) }));
    feel(p, { up: 14 * k, curl: 10 * k, wave: 6 * k, at: t * 3 });
    jaws(p, 0.8 * k - 0.8 * k * snap);
    p.head({ up: 9 * hold(t, 1.2, 1.36, 1.44, 1.6) });
    p.blink(0.5 * snap);
  }, { marks: { call: 0.32 } }),
  Happy: clip('Happy', 'feel', 1.6, true, (p, _t, u, a) => {
    path(p, a, (s) => ({ x: 0.012 * wave(u * 2 - s), y: 0.022 * (1 + wave(u * 2 - s * 1.2)) }));
    each(p, (id, _n, f, g) => p.shift(id, { up: (formOf(a) === 'caterpillar' ? 0.5 : 0.9) * Math.max(0, wave(u * 2 - f * 1.2 + (g > 0 ? 0 : 0.5))) }));
    p.head({ up: 8 * wave(u * 4), tilt: 12 * wave(u * 2), left: 6 * wave(u * 2 + 0.2) });
    feel(p, { up: 16, curl: 14, wave: 10, at: u * 2 });
    p.look(0, 5);
    p.blink(0.2);
  }),
  Scared: clip('Cower', 'feel', 2.4, true, (p, t, _u, a) => {
    const f = formOf(a);
    coil(p, a, f === 'pill' ? 0.97 : f === 'millipede' ? 0.8 : 0.62);
    p.x += L(a, 0.0016 * wave(t * 12.5));
    feel(p, { up: -10, out: 24, wave: 3, at: t * 10 });
    p.look(8 * hold(t, 0.8, 0.88, 1.3, 1.4) - 8 * hold(t, 1.6, 1.68, 2, 2.1), 8);
    p.blink(0.1 + 0.6 * hold(t, 1.42, 1.48, 1.5, 1.58));
  }),
  ShakeOff: clip('Shake itself', 'feel', 1.6, false, (p, t, _u, a) => {
    const f = (d: number) => hold(t, 0.1 + d, 0.25 + d, 0.8 + d, 1.0 + d) * wave(t * 5 - d * 2);
    bend(p, a, (i) => ({ roll: 15 * f(0.05 * i), left: 4 * f(0.05 * i + 0.1) }), null);
    p.y += 0.25 * hold(t, 0, 0.2, 1.1, 1.5);
    p.head({ tilt: 18 * f(0) });
    feel(p, { up: 10 * f(0.1), curl: 14 * f(0.16) });
    p.blink(hold(t, 0.1, 0.2, 0.85, 1));
  }),
  Stretch: clip('Stretch', 'feel', 3, false, (p, t, _u, a) => {
    // a hump goes through it from its end to its head, and comes out as a long reach
    const c = keys(t, [[0.1, 1.3], [1.6, -0.32]]), big = formOf(a) === 'pill' ? 0.04 : 0.07, y = (s: number) => big * bump(s - c, 0.34) * hold(t, 0, 0.3, 1.4, 1.7), r = hold(t, 1.7, 2.15, 2.45, 2.95);
    if (t < 1.7) path(p, a, (s) => ({ y: y(s) }));
    else rear(p, a, 0.55 * r, { u: t, busy: 0.4, head: 0.3 });
    if (t < 1.7) each(p, (id, n) => { const k = clamp(y((n - 0.5) / N) / 0.035, 0, 1); p.shift(id, { up: 0.4 * k, out: -0.1 * k }); });
    p.z += L(a, 0.03 * r);
    jaws(p, 0.8 * hold(t, 1.7, 1.95, 2.1, 2.4));
    feel(p, { up: -14 * r, out: 12 * r, curl: 16 * r });
    p.blink(hold(t, 1.5, 1.8, 2.2, 2.6));
  }),

  Threaten: clip('Threaten', 'fight', 2.4, true, (p, t, u, a) => {
    rear(p, a, 1, { up: 66, left: 18 * wave(u), u: u * 4, busy: 0.8, head: 0.92 });
    each(p, (id, n, f) => { if (n < 3) cheer(p, id, 0.8, f); });
    jaws(p, 0.85 + 0.15 * wave(t * 5));
    feel(p, { up: 20, out: 12, wave: 4, at: u * 7 });
    p.look(-8 * wave(u), -3);
    p.blink(0.24);
  }),
  Attack: clip('Bite', 'fight', 1.1, false, (p, t, _u, a) => {
    const w = hold(t, 0, 0.3, 0.34, 0.5), s = hold(t, 0.34, 0.5, 0.6, 1.05);
    rear(p, a, 0.62 * w + 0.14 * s, { up: 60, u: t * 3, busy: 0.4, head: lerp(0.9, 0.4, s) });
    p.z += L(a, (-0.03 * w + 0.05 * s) * Math.min(1, a.L / 0.07));
    path(p, a, (q) => ({ x: 0.014 * w * wave(q * 1.3) * q }));
    p.head({ up: 12 * w - 14 * s });
    jaws(p, hold(t, 0.1, 0.3, 0.46, 0.52) + 0.3 * hold(t, 0.62, 0.7, 0.72, 0.8));
    feel(p, { up: 18 * w - 6 * s, out: 10 * w });
    p.blink(0.35 * s);
  }, { marks: { bite: 0.52 } }),
  Hurt: clip('Hit', 'fight', 0.8, false, (p, t, _u, a) => {
    const k = keys(t, [[0, 0], [0.1, 1], [0.3, 0.6], [0.62, -0.08], [0.8, 0]]);
    bend(p, a, (i) => ({ left: -11 * (3 - i) * k, up: ([12, 8, 3][i] ?? 0) * k }), 4, { side: true });
    each(p, (id, _n, _f, g) => { aboard(p, id, clamp(Math.abs(k) * 1.3, 0, 1)); p.shift(id, { up: g > 0 ? 0.7 * Math.max(0, k) : 0 }); });
    p.head({ tilt: 16 * k, left: -16 * k });
    feel(p, { up: -20 * k, out: 24 * k });
    p.blink(clamp(1.4 * k, 0, 1));
  }),
  Die: clip('Roll over', 'fight', 2.2, false, (p, t, _u, a) => {
    // from its head to its end, one piece after the other, as everything it does; and the legs shut in the same order
    const turn = (i: number) => 180 * keys(t, [[0.3 + 0.055 * i, 0], [0.64 + 0.055 * i, 0.5], [0.88 + 0.055 * i, 1.03], [1.02 + 0.055 * i, 1]]), side = (i: number) => Math.sin(Math.min(180, turn(i)) * DEG);
    // (its longest legs stand out from its end: that is held up while they go under)
    bend(p, a, (i) => ({ roll: turn(i), left: 5 * (3 - i) * ramp(t, 0.6, 1.4), up: -([12, 34][i - 6] ?? 0) * side(7) }), null);
    dead(p, (n) => ramp(t, 0.04 + 0.05 * n, 0.26 + 0.05 * n), (n) => 1 - ramp(t, 0.7 + 0.055 * n, 0.98 + 0.055 * n), (n) => hold(t, 0.7 + 0.055 * n, 1.02 + 0.055 * n, 1.2 + 0.055 * n, 1.55 + 0.055 * n));
    squat(p, a, ramp(t, 0.1, 0.34), true);
    p.y += (L(a, 0.024) + 0.3) * hold(t, 0.24, 0.46, 1.1, 1.4);
    p.head({ tilt: 12 * ramp(t, 0.8, 1.2) });
    feel(p, { up: 14 * hold(t, 0, 0.15, 0.4, 0.8) - 10 * ramp(t, 0.8, 1.4), out: 16 * ramp(t, 0.8, 1.3) });
    jaws(p, 0.5 * ramp(t, 0.1, 0.3));
    p.blink(Math.max(0.9 * hold(t, 0.02, 0.12, 0.2, 0.32), ramp(t, 1.65, 2.02)));
  }, { into: 'Dead', marks: { fall: 1 }, tempo: false }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => {
    bend(p, a, (i) => ({ roll: 180, left: 5 * (3 - i) }), null);
    dead(p, () => 1, () => 0, () => 0);
    squat(p, a, 1, true);
    p.head({ tilt: 12 });
    feel(p, { up: -10, out: 16 });
    jaws(p, 0.5);
    p.blink(1);
  }),

  RearUp: clip('Rear up', 'tricks', 3.6, true, (p, t, u, a) => {
    // as tall as it will go, for a look over the grass
    rear(p, a, hold(u, 0, 0.24, 0.78, 0.99), { up: 78, left: 34 * wave(u * 1 - 0.02), u: u * 6, busy: 0.7, head: 0.9 });
    feel(p, { up: 12 * hold(u, 0.05, 0.24, 0.76, 0.95), wave: 8, at: u * 4 });
    p.look(12 * wave(u + 0.1), 4);
    p.blink(blinks(t, 1.1, 2.5));
  }),
  Wave: clip('A wave', 'tricks', 3.2, true, (p, _t, u, a) => {
    // as they do it on the stands of a stadium: up with your legs when it comes by
    const at = (s: number, d = 0) => bump(round(u * 2 - d - s * 0.62 + 0.5) - 0.5 - 0.02, 0.17);
    path(p, a, (s) => ({ y: 0.026 * at(s) }));
    each(p, (id, n, f, g) => cheer(p, id, at((n - 0.5) / N, g > 0 ? 0 : 0.03), f));
    const h = at(-0.12);
    p.head({ up: 14 * h, tilt: 7 * wave(u) });
    feel(p, { up: 10 + 26 * h, curl: 10 * h, wave: 4, at: u * 2 });
    jaws(p, 0.5 * h);
    p.look(0, 6 * h);
    p.blink(0.15);
  }),
  Count: clip('Count its feet', 'tricks', 6, true, (p, t, u, a) => {
    // it looks back along itself and taps them one by one; somewhere about the middle it loses count, thinks, and begins again
    const k = hold(t, 0.1, 0.6, 5.1, 5.7), lost = hold(t, 3.1, 3.25, 4.1, 4.3), pill = formOf(a) === 'pill' ? 0.65 : 1, c = chains(p);
    bend(p, a, (i) => ({ left: k * pill * ([88, 56, 24, 4][i] ?? 0), up: k * ([26, 20, 9, 2][i] ?? 0) }), 5, { side: true });
    each(p, (id, n, _f, g) => {
      if (n <= 2) { aboard(p, id, k); p.shift(id, { up: k * (0.3 + 0.4 * wave(t * 1.6 + n * 0.2) * (1 - lost)) }); return; }
      if (g > 0) p.shift(id, { up: 1.05 * (bump(t - 0.9 - ((n - 3) / (c - 3)) * 1.9, 0.14) + (n < 6 ? bump(t - 4.5 - (n - 3) * 0.26, 0.12) : 0)) });
    });
    p.head({ left: 22 * k, up: k * (-10 + 5 * wave(t * 2.4) * (1 - lost)), tilt: 20 * lost * wave(t * 2.2) });
    feel(p, { up: 12 * k + 12 * lost, curl: 14 * lost, wave: 5, at: u * 6 });
    p.look(12 * k - 20 * lost, 10 * lost - 3 * k);
    p.blink(blinks(t, 0.7, 3.2, 4.25));
  }),
  Scuttle: clip('Scuttle', 'move', 'dart', true, (p, _t, u, a) => {
    go(p, a, 'dart', u);
    sway(p, a, u, formOf(a) === 'centipede' ? 2.3 : 2, 'dart');
    p.head({ left: 9 * wave(u + 0.1), up: 6 });
    feel(p, { up: -4, out: 16, wave: 10, at: u });
    p.blink(0.12);
  }),
  Curl: clip('Roll up', 'tricks', 1.5, false, (p, t, _u, a) => {
    coil(p, a, keys(t, [[0, 0], [0.12, -0.02], [0.85, 1.03], [1.05, 0.985], [1.5, 1]]));
    p.blink(Math.max(hold(t, 0.1, 0.25, 0.4, 0.6), ramp(t, 0.8, 1.1) * shut(a)));
  }, { into: 'Curled' }),
  Curled: clip('Rolled up', 'tricks', 5, true, (p, t, u, a) => {
    // whoever waits long enough sees it look out
    const peep = hold(t, 2.4, 2.8, 3.5, 3.62);
    coil(p, a, 1 - 0.13 * peep + 0.006 * wave(u * 3));
    p.head({ up: 26 * peep });
    feel(p, { up: 50 * peep, wave: 8 * peep, at: t * 2 });
    p.look(14 * hold(t, 2.8, 2.9, 3.1, 3.2) - 14 * hold(t, 3.2, 3.3, 3.45, 3.55), 0);
    p.blink(lerp(shut(a), 0.12, hold(t, 2.5, 2.7, 3.45, 3.55)));
  }),
  Uncurl: clip('Unroll', 'tricks', 1.6, false, (p, t, _u, a) => {
    coil(p, a, keys(t, [[0, 1], [0.35, 0.86], [0.6, 0.86], [1.4, -0.015], [1.6, 0]]));
    feel(p, { up: 16 * hold(t, 0.3, 0.6, 1, 1.5) });
    p.blink(shut(a) * (1 - ramp(t, 0.2, 0.4)));
  }, { into: 'Idle' }),
};
/** Eyes shut: in a ball one looks down on them, and lids that close all the way leave them bare above. */
const shut = (a: ClipContext): number => (formOf(a) === 'pill' ? 0.5 : 1);
/** How far it rolls up to sleep. */
const nap = (a: ClipContext): number => ({ centipede: 0.9, millipede: 1, pill: 1, caterpillar: 0.86 })[formOf(a)];
/** The bend it lay in, going out of it as it rolls up. */
function lainOff(p: APose, a: ClipContext, k: number): void { path(p, a, (s) => ({ x: formOf(a) === 'pill' ? 0 : 0.034 * k * Math.sin(s * TAU * 0.85 + 0.4) })); squat(p, a, k, true); }
function sat(p: APose, a: ClipContext, k: number, u: number): void { rear(p, a, k, { up: 50, u, busy: 0.35, head: 0.92 }); squat(p, a, clamp(k, 0, 1) * 0.8, true); }
function turning(p: APose, a: ClipContext, u: number, s: 1 | -1): void {
  if (formOf(a) !== 'pill') bend(p, a, (i) => ({ left: s * 5.5 * (2.2 - i) }), null), follow(p, a);
  go(p, a, 'walk', u, { turn: s, much: 0.62 });
  p.head({ left: s * 16 });
  feel(p, { out: 0, wave: 6, at: u });
  p.look(s * 12, 0);
}
function siding(p: APose, a: ClipContext, u: number, s: 1 | -1): void {
  go(p, a, 'walk', u, { side: s, much: 0.7 });
  path(p, a, (q) => ({ x: s * 0.006 * wave(u - q) }));
  p.head({ left: s * 14 });
  feel(p, { wave: 6, at: u });
  p.look(s * 14, 0);
}
/** On its back: its legs shut over its belly, `k(n)` of the way; before that flung `open(n)`, and while it goes over laid back along its sides, `flat(n)`. */
function dead(p: APose, k: (n: number) => number, flat: (n: number) => number, open: (n: number) => number): void {
  const far = clamp(0.3 + 1.3 * longOf(p.skel, 'L4'), 0.5, 0.84);
  each(p, (id, n, f) => { const b = flat(n), o = open(n); point(p, id, k(n), { way: lerp(lerp(16, -26, f), -74, b), up: lerp(lerp(-74, -30, o), -4, b), far: lerp(lerp(far, 0.84, o), 0.9, b) }); });
}
/** A centipede and a woodlouse eat what lies there; a caterpillar has a leaf, and goes along its edge from the top to the bottom, again and again. */
function eating(p: APose, a: ClipContext, k: number, t: number, u: number): void {
  if (formOf(a) !== 'caterpillar') { bowed(p, a, k, 4 * wave(u * 6)); jaws(p, k * (0.35 + 0.35 * wave(t * 3))); return; }
  const v = 0.5 - 0.5 * Math.cos(u * 2 * TAU), nod = wave(t * 5);
  rear(p, a, 0.62 * k, { up: lerp(58, 30, v), u: u * 2, busy: 0.12, head: 0.7 });
  p.head({ up: k * (-6 - 14 * v + 3 * nod) });
  jaws(p, k * (0.5 + 0.5 * nod));
  if (k > 0.02) show(p, 'Leaf', BIG * k);
}
/** A foot stays where it stands only as far as its leg reaches: where the body rises over short legs, they hang from it. */
function within(p: APose, a: ClipContext): void {
  const f = frames(p, a.L), s = p.skel, w = new Vector3(), d = new Vector3();
  for (const l of s.legs) {
    const g = p.legs[l.id], most = longOf(s, l.id) * 0.965, hip = f(s.index[l.bones[0]]).p;
    d.copy(w.copy(s.at[s.index[l.toe]]).add(new Vector3(g.out * l.side, g.up, g.ahead).multiplyScalar(a.L))).sub(hip);
    const r = d.length();
    if (r > most) d.multiplyScalar(most / r - 1), p.shift(l.id, { out: L(a, d.x) * l.side, up: L(a, d.y), ahead: L(a, d.z) });
  }
}
const tied = (clips: Record<string, AnimalClip>): Record<string, AnimalClip> => Object.fromEntries(Object.entries(alive(clips)).map(([n, c]) => [n, { ...c, fn: (p, t, u, a) => { c.fn(p, t, u, a); within(p, a); } } as AnimalClip]));
/** Its end comes up to its front, its back in a loop; then its front goes on, as far as that. Nothing in between touches the ground. */
const INCH = tied({ Inch: clip('Loop along', 'move', 'inch', true, (p, _t, u, a) => {
  const l = LONG.get(p.skel)! / N, S = a.L * a.gaits.inch.stride, r = ramp(u, 0.03, 0.46), f = ramp(u, 0.53, 0.97), less = S * (r - f), prof = [0, -0.55, -1, -0.62, 0.62, 1, 0.55, 0];
  // (how steep the loop is, for its two ends to be so much nearer to each other)
  let lo = 0, hi = 88;
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (l * prof.reduce((q, v) => q + 1 - Math.cos(v * m * DEG), 0) < less) lo = m; else hi = m; }
  bend(p, a, (i) => ({ up: prof[i] * lo + (i === 0 ? 9 * hold(u, 0.53, 0.65, 0.85, 0.97) : 0) }), 7);
  const back = L(a, S * (r - u)), fore = L(a, S * (f - u)), up = clamp(lo / 26, 0, 1);
  p.z += back;
  each(p, (id, n) => { if (n > 6) p.shift(id, { ahead: back, up: 0.55 * hold(u, 0.02, 0.1, 0.36, 0.48) }); else if (n < 3) p.shift(id, { ahead: fore, up: 0.6 * hold(u, 0.52, 0.6, 0.86, 0.98) }); else { aboard(p, id, up); p.shift(id, { ahead: (1 - up) * back, up: 0.1 * up }); } });
  feel(p, { up: 10 * hold(u, 0.5, 0.7, 0.8, 1), wave: 5, at: u * 2 });
  p.head({ up: 8 * hold(u, 0.5, 0.66, 0.84, 0.98) });
  p.blink(0.7 * hold(u, 0.42, 0.47, 0.49, 0.54));
}, { strides: 1 }) });
/** Head over heels, for as long as it goes downhill. */
const ROLL = tied({ Roll: clip('Roll along', 'move', 'roll', true, (p, _t, u, a) => {
  coil(p, a, 1, { turn: -360 * u });
  p.blink(shut(a));
}) });

// ---- ways of going ------------------------------------------------------------------------------------------------------------------------------
/** When each foot comes down: a wave that runs along the legs `n` times (under 0: from the back to the front), the two sides together or by turns. */
const waves = (n: number, pair = false): Record<string, number> => Object.fromEntries(Array.from({ length: N }, (_, i) => [['L' + (i + 1), round((i * n) / N)], ['R' + (i + 1), round((i * n) / N + (pair ? 0 : 0.5))]]).flat());
const gaitsOf = (beats: Record<string, number>, o: Partial<Record<'walk' | 'run' | 'stalk' | 'dart' | 'inch' | 'roll', Partial<Gait>>> = {}): Record<string, Gait> => {
  const none = { beats, flex: [0, 0] as [number, number], tip: 0, sway: 0, roll: 0, bend: 0, nod: { much: 0, times: 1, at: 0 } };
  return {
    walk: { ...none, time: 3, stride: 2.2, down: 0.62, lift: 0.62, curl: 14, bob: { much: 0.03, times: 2, at: 0.25 }, ...o.walk },
    run: { ...none, time: 1.9, stride: 3, down: 0.5, lift: 0.75, curl: 20, bob: { much: 0.05, times: 2, at: 0.3 }, ...o.run },
    stalk: { ...none, time: 6.5, stride: 1.6, down: 0.78, lift: 0.7, curl: 10, carry: -0.2, ...o.stalk },
    dart: { ...none, time: 1.35, stride: 3.8, down: 0.42, lift: 0.8, curl: 24, carry: -0.05, bob: { much: 0.06, times: 2, at: 0.3 }, ...o.dart },
    inch: { ...none, time: 17, stride: 3.4, down: 0.5, lift: 0.5, ...o.inch },
    roll: { ...none, time: 17, stride: 30, down: 0.5, lift: 0, ...o.roll },
  };
};

// ---- its body -----------------------------------------------------------------------------------------------------------------------------------
const LOOK: Record<Form | 'soft', Omit<LegLook, 'r'>> = {
  centipede: { femur: [[-0.1, 0.72], [0.2, 1], [0.8, 0.9], [1.02, 0.7]], tibia: [[0, 0.72], [0.18, 0.84], [0.7, 0.66], [1.02, 0.5]], foot: [[0, 0.5], [0.5, 0.42], [1, 0.3]], bow: 0.02, coxa: 1.25 },
  millipede: { femur: LEGS.insect.femur, tibia: LEGS.insect.tibia, foot: [[0, 0.6], [0.5, 0.55], [1, 0.45]], coxa: 1 },
  pill: { femur: [[-0.1, 0.8], [0.2, 1], [0.8, 0.9], [1.02, 0.72]], tibia: [[0, 0.75], [0.3, 0.8], [1.02, 0.55]], foot: [[0, 0.52], [0.5, 0.45], [1, 0.32]], coxa: 1.2 },
  caterpillar: { femur: [[-0.1, 1.1], [0.5, 1], [1, 0.9]], tibia: [[0, 0.9], [0.5, 0.8], [1, 0.66]], foot: [[0, 0.62], [0.6, 0.45], [1, 0.26]], coxa: 1.2 },
  soft: { femur: [[-0.4, 1.16], [0.5, 1.02], [1, 0.95]], tibia: [[0, 0.95], [0.5, 0.86], [1, 0.9]], foot: [[0, 0.95], [0.6, 1.06], [1, 1]], coxa: 0 },
};
const thickOf = (t: Traits, i: number): number => { const f = formOf(t), b = t.body.stout ?? 1; return b * (f === 'centipede' ? 0.0135 * (1 + 0.12 * (i / 7)) : f === 'millipede' ? 0.0098 : f === 'pill' ? 0.0138 : i < 3 ? 0.0145 : 0.0235); };
/** How far along the body from the posed leg the others of its piece are that go with it. */
const along = (t: Traits): number[] => { const { B, len } = plan(t), d = len / N / B.per; return Array.from({ length: B.per }, (_, j) => (j - (B.per - 1) / 2) * -d); };
function legs(k: Kit): void {
  const f = k.flesh, t = k.traits, form = formOf(t), { joints: J } = crawlerOf(k.skel);
  J.legs.forEach((l, i) => {
    const n = i + 1, js = legJoints(l), w = l.way * DEG, side: V3 = [-Math.sin(w), 0, Math.cos(w)], o = LOOK[form === 'caterpillar' && i > 2 ? 'soft' : form], R = thickOf(t, i), on = l.on!, y = k.j(on)[1];
    along(t).forEach((dz, j) => f.both(() => {
      if (o.coxa) f.tube({ part: 'coxa' + n, bones: [on], k: 0.014, side, keys: [{ p: [l.hip[0] * 0.6, lerp(l.hip[1], y, 0.3), l.hip[2] + dz], r: thick(k, R * o.coxa) }, { p: [l.hip[0], l.hip[1], l.hip[2] + dz], r: thick(k, R * o.coxa * 0.8) }] });
      f.limb('leg' + n + 'abc'[j], form === 'caterpillar' && i > 2 ? 0.02 : 0.007, () => ([['femur', 'Femur', o.femur], ['tibia', 'Tibia', o.tibia], ['foot', 'Foot', o.foot]] as const).forEach(([part, bone, ks], q) => {
        const a = js[q], b = js[q + 1];
        f.tube({ part: part + n, bones: q === 2 ? [`Left${bone}${n}`, `LeftTip${n}`] : [`Left${bone}${n}`], k: 0.005, side, keys: ks.map(([v, r]): TubeKey => { const h = thick(k, R * r); return { p: [lerp(a[0], b[0], v), Math.max(lerp(a[1], b[1], v), h * (q === 2 ? 0.9 : 1)), lerp(a[2], b[2], v) + dz], r: h }; }) });
      }));
    }));
  });
}
// ---- what it wears ------------------------------------------------------------------------------------------------------------------------------
/** A place on its trunk, `off` over it: `s` along it (0 the neck, 1 its end), `a` degrees from the top towards its left. It lies on the edges of the plates and not between them. */
function spot(k: Kit, s: number, a: number, off = 0): RingPoint {
  const M = plan(k.traits), g = M.girth(s), y = k.j('Body')[1], S = Math.sin(a * DEG), C = Math.cos(a * DEG), d = new Vector3(S * g[0], C * g[1], 0).normalize(), n = new Vector3(S / g[0], C / g[1], 0).normalize();
  const far = Math.max(...[-0.012, 0, 0.012].map((e) => { const p = k.flesh.hit([0, y, M.z(s) + e], d, 0.4, true); return p ? Math.hypot(p.x, p.y - y) : 0; }));
  return { p: new Vector3(0, y, M.z(s)).addScaledVector(d, far).addScaledVector(n, off), n };
}
const WEAR: WearDef[] = [
  {
    id: 'centipede-boots',
    label: 'Rubber boots, all of them',
    about: 'By the time the last one is on, the rain has stopped. One of them belongs to somebody else.',
    slot: 'feet',
    channels: { rubber: { kind: 'rubber', color: '#f2c22e' }, sole: { kind: 'rubber', color: '#5b3a26' }, cuff: { kind: 'rubber', color: '#fff0b0' }, odd: { kind: 'rubber', color: '#d8404a' } },
    build(k) {
      const t = k.traits, form = formOf(t);
      crawlerOf(k.skel).joints.legs.forEach((l, i) => {
        const js = legJoints(l), soft = form === 'caterpillar' && i > 2, R = Math.max(thickOf(t, i) * (soft ? 0.98 : 0.92), form === 'millipede' ? 0.0078 : 0.0095), w = l.way * DEG, B = k.b('legs');
        for (const [j, dz] of along(t).entries()) k.sides((s, side) => {
          const a = new Vector3(js[2][0] * s, js[2][1], js[2][2] + dz), b = new Vector3(js[3][0] * s, 0, js[3][2] + dz), o = new Vector3(Math.cos(w) * s, 0, Math.sin(w)), ch = i === 2 && s < 0 && j === 0 ? 'odd' : 'rubber', foot = k.on(`${side}Foot${i + 1}`), tip = k.on(`${side}Tip${i + 1}`), up = a.clone().sub(b).normalize(), high = Math.min(a.distanceTo(b) * (B > 1.6 ? 0.42 : 0.78), R * 4.2), top = b.clone().addScaledVector(up, high), at = (f: number, h: number) => b.clone().addScaledVector(o, f * R).add(new Vector3(0, h * R, 0)), skin = (p: Vector3) => (p.y < R * 1.9 ? tip : foot);
          // the leg of it, down to the heel, and the toe; they are one, bent at the ankle
          sweep(k.sink(ch), [top, top.clone().lerp(at(-0.1, 1.25), 0.5), at(-0.1, 1.3), at(0.5, 0.98), at(1.15, 0.86), at(1.75, 0.74)], (f) => R * [1.16, 1.1, 1.16, 1.12, 1.02, 0.66][Math.round(f * 5)], skin, { cols: 8 });
          k.bead(ch, at(1.5, 0.78), [R * 0.94, R * 0.72, R * 0.86], tip, { rows: 6, cols: 9 });
          k.bead('sole', at(0.72, 0.2), [R * 1.08, R * 0.25, R * 1.72], tip, { rows: 5, cols: 10, turn: [0, Math.atan2(o.x, o.z) / DEG, 0] });
          const x = new Vector3().crossVectors(up, o).normalize(), z = new Vector3().crossVectors(x, up);
          k.cord('cuff', hoop(9, (q) => top.clone().addScaledVector(x, Math.cos(q) * R * 1.18).addScaledVector(z, Math.sin(q) * R * 1.18)), R * 0.27, foot, { closed: true, caps: false, cols: 5 });
        });
      });
    },
  },
  {
    id: 'centipede-scarf',
    label: 'Long scarf',
    about: 'Begun as a sock. It was so pleasant to knit that nobody stopped in time.',
    slot: 'neck',
    channels: { wool: { kind: 'knit', color: '#c23b3b' }, stripe: { kind: 'knit', color: '#f3e6c4' } },
    build(k) {
      const M = plan(k.traits), { w, form } = M, y = k.j('Body')[1], big = Math.sqrt(M.B.half[0] * w * M.B.half[1] * M.tall), t = big * 0.13, Z = new Vector3(0, 0, 1), W = big * (form === 'pill' ? 0.32 : 0.5);
      // twice round its neck, the second time a little askew, a knot at its side, and the rest of it along its back in waves
      k.strap('wool', [0, y, M.z(0.028)], Z, { wide: big * 0.4, thick: t, round: true, off: 0.003, skin: k.trunkAt });
      const ring = k.strap('stripe', [0, y, M.z(0.075)], new Vector3(0.16, 0.1, 1), { wide: big * 0.36, thick: t * 1.15, round: true, off: 0.004, skin: k.trunkAt }), at = ring[Math.round(ring.length * 0.11)], s = k.trunkAt(at.p), knot = at.p.clone().addScaledVector(at.n, t * 0.2);
      k.bead('wool', knot, [big * 0.21, big * 0.17, big * 0.25], s, { rows: 8, cols: 12, turn: [0, 18, -(Math.atan2(at.n.x, at.n.y) / DEG)] });
      const n = 22, end = form === 'pill' ? 0.8 : 0.7, line = Array.from({ length: n + 1 }, (_, i) => { const f = i / n, q = spot(k, lerp(0.085, end, f), lerp(30, 0, Math.min(1, f * 3)) + (form === 'pill' ? 14 : 21) * Math.sin(f * 9.5) * Math.min(1, f * 2.4), t * 0.55 + 0.002 + t * 0.7 * Math.max(0, 1 - f * 9)); return q.p; });
      k.press(line, W * 1.15);
      ribbon(k, 'wool', line, (f) => W * (0.8 + 0.2 * Math.min(1, f * 5)), new Vector3(0, 1, 0), k.trunkAt, { thick: t * 0.48, other: 'stripe', n: 11, fringe: big * 0.42 });
      // the short end, over its shoulder
      const short = [0, 0.35, 0.7, 1].map((f) => spot(k, 0.09 + 0.085 * f, 40 + 34 * f, t * 0.6 + t * 0.8 * (1 - f)).p);
      k.press(short, W);
      ribbon(k, 'stripe', short, W * 0.8, at.n, k.trunkAt, { thick: t * 0.45, other: 'wool', n: 3, fringe: big * 0.34 });
    },
  },
  {
    id: 'centipede-cap',
    label: 'Conductor\'s cap',
    about: 'All aboard, please mind the gap between the feet. The next stop is under the flowerpot.',
    slot: 'head',
    channels: { cloth: { kind: 'felt', color: '#2c4a78' }, band: { kind: 'felt', color: '#b8322f' }, peak: { kind: 'plastic', color: '#1b1d26' }, metal: { kind: 'metal', color: '#e6bd4a' } },
    build(k) {
      const { h, eye, form } = plan(k.traits), E = crawlerOf(k.skel).joints.eye, R = (form === 'centipede' ? 0.062 : 0.056) * h, over = (E[1] + eye * 1.02 - k.need('hat').at.y) / R, { P, d, m, s } = frame(k, 'hat', R, { ahead: form === 'caterpillar' ? -0.5 : -0.62, up: Math.max(0.05, over - 0.42), tilt: -7 }), L = (ch: string, prof: [number, number][], cols = 28) => lathe(k.sink(ch), prof.map(([r, y]): [number, number] => [r * R, y * R]), m, s, { cols });
      k.cap(P(0, 0, 0), R * 0.9);
      // the band, the crown over it wider than the head and higher in front, a piping on its edge
      L('band', [[0.6, Math.min(-0.5, -0.1 - over)], [0.7, -0.08], [0.715, 0.3]]);
      const crown = (v: number, a: number): Vector3 => { const [r, y] = [[0.7, 0.26], [0.84, 0.36], [0.98, 0.5], [1.05, 0.62], [1.02, 0.7], [0.86, 0.72], [0.5, 0.7], [0.0005, 0.69]][Math.round(v * 7)], C = Math.cos(a); return P(Math.sin(a) * r, y + 0.2 * C * Math.min(1, r) * smoothstep(0.26, 0.7, y) + 0.06, C * r * 1.03); }, mid = P(0, 0.5, 0);
      sheet(k.sink('cloth'), 8, k.n(30), (u, v, o) => o.copy(crown(v, u * TAU)), () => s, (p) => p.clone().sub(mid), true);
      k.cord('band', hoop(30, (q) => crown(3 / 7, q)), R * 0.035, s, { closed: true, caps: false, cols: 6 });
      // the peak, shining, with a rim
      const peak = (v: number, u: number, o: number): Vector3 => { const a = (u * 2 - 1) * 1.12, e = Math.cos(a * 1.4), r = 0.69 + v * 0.52 * Math.max(0, e); return P(Math.sin(a) * r, 0.03 + o - 0.3 * v * v * Math.max(0, e) - 0.08 * v, Math.cos(a) * r); };
      for (const [o, g] of [[0.035, 1], [0, -1]] as const) sheet(k.sink('peak'), 7, k.n(20), (u, v, q) => q.copy(peak(v, u, o)), () => s, d(0, g, 0.2 * g));
      k.cord('peak', Array.from({ length: 17 }, (_, i) => peak(1, i / 16, 0.018)), R * 0.038, s, { cols: 6 });
      // a golden cord over it on two buttons, and a badge: a wheel with a pair of wings
      const c = (a: number, y: number, r = 0.755): Vector3 => P(Math.sin(a) * r, y, Math.cos(a) * r);
      for (const y of [0.1, 0.17]) k.cord('metal', Array.from({ length: 13 }, (_, i) => { const a = (i / 6 - 1) * 1.16; return c(a, y - 0.035 * Math.cos(a)); }), R * 0.026, s, { cols: 5 });
      for (const g of [1, -1]) k.bead('metal', c(1.2 * g, 0.13, 0.74), R * 0.075, s, { rows: 5, cols: 9 });
      const z = d(0, 0, 1), B = (x: number, y: number, o = 0) => P(x, 0.46 + y, 0.86).addScaledVector(z, o * R);
      k.cord('metal', hoop(16, (q) => B(Math.sin(q) * 0.135, Math.cos(q) * 0.135, 0.03)), R * 0.036, s, { closed: true, caps: false, cols: 6 });
      for (let i = 0; i < 4; i++) { const q = (i / 4) * Math.PI; k.cord('metal', [B(Math.sin(q) * 0.13, Math.cos(q) * 0.13, 0.02), B(-Math.sin(q) * 0.13, -Math.cos(q) * 0.13, 0.02)], R * 0.018, s, { cols: 5 }); }
      for (const g of [1, -1]) for (let i = 0; i < 3; i++) k.spike('metal', [B(0.13 * g, 0.03 - 0.05 * i, 0.01), B((0.27 - 0.03 * i) * g, 0.08 - 0.055 * i, -0.02), B((0.42 - 0.07 * i) * g, 0.13 - 0.06 * i, -0.09)], R * 0.04, s, { cols: 6, steps: 5, flat: 0.6, tip: 0.15, up: z });
    },
  },
  {
    id: 'centipede-glasses',
    label: 'Reading glasses',
    about: 'For the small print, and for finding out which foot it is that itches.',
    slot: 'face',
    channels: { frame: { kind: 'metal', color: '#d9a93c' }, glass: { kind: 'glass', color: '#d6f0f4', opacity: 0.16 }, tape: { kind: 'cloth', color: '#f4efe2' } },
    build(k) {
      const M = plan(k.traits), { eye, h, form } = M, E = crawlerOf(k.skel).joints.eye, r = eye * 1.2, s = k.on('Head'), out = new Vector3(0.16, form === 'pill' ? 0.22 : 0.08, 1).normalize(), inner: Vector3[] = [];
      k.sides((g) => {
        const z = new Vector3(out.x * g, out.y, out.z), x = new Vector3(0, 1, 0).cross(z).normalize().multiplyScalar(g), y = new Vector3().crossVectors(z, x).multiplyScalar(g), c = new Vector3(Math.max(E[0] * 1.04, r * 1.08) * g, E[1] - eye * 0.04, E[2]).addScaledVector(z, eye * 1.14), at = (a: number, f = 1, o = 0) => c.clone().addScaledVector(x, Math.cos(a) * r * f).addScaledVector(y, Math.sin(a) * r * f).addScaledVector(z, o * r);
        k.cord('frame', hoop(28, (q) => at(q)), r * 0.085, s, { closed: true, caps: false, cols: 8 });
        for (const e of [1, -1]) sheet(k.sink('glass'), 5, k.n(26), (u, v, o) => o.copy(at(u * TAU, 0.97 * (1 - v), 0.03 * e + 0.12 * (1 - (1 - v) ** 2))), () => s, z.clone().multiplyScalar(e), true);
        // its bows go back past the eyes and end in a hook behind the head
        const zb = k.j('Head')[2] + 0.012 * h, side = k.flesh.hit([0, E[1] - 0.006 * h, zb], [g, 0, 0], 0.3), hinge = at(0.12, 1.06), back = new Vector3(Math.max(side ? Math.abs(side.x) + 0.005 : 0, Math.abs(hinge.x) * 0.92) * g, E[1] - 0.004 * h, zb);
        k.bead('frame', hinge, r * 0.13, s, { rows: 5, cols: 8 });
        k.cord('frame', [hinge, new Vector3(lerp(hinge.x, back.x, 0.35) + 0.006 * g, hinge.y, lerp(hinge.z, back.z, 0.35)), back, back.clone().add(new Vector3(-0.003 * g, -0.012 * h, -0.016 * h))], r * 0.062, s, { cols: 6 });
        inner.push(at(Math.PI - 0.35, 1.02));
      });
      // the bridge, and what has held it together since somebody sat on it
      const [a, b] = inner, m = a.clone().lerp(b, 0.5).add(new Vector3(0, r * 0.14, r * 0.12));
      k.cord('frame', [a, m, b], r * 0.075, s, { cols: 8 });
      for (const e of [-0.09, 0.03, 0.1]) k.bead('tape', m.clone().add(new Vector3(e * r, 0, 0)), [r * 0.085, r * 0.15, r * 0.15], s, { rows: 6, cols: 9, turn: [0, 0, e * 90] });
    },
  },
  {
    id: 'centipede-saddles',
    label: 'Seats for four',
    about: 'The ants pay in crumbs. Children under two millimetres ride for nothing.',
    slot: 'back',
    channels: { pad: { kind: 'check', color: '#3f7f6a' }, hem: { kind: 'braid', color: '#efd9a0' }, leather: { kind: 'leather', color: '#9a5a30' }, strap: { kind: 'leather', color: '#5a321d' }, metal: { kind: 'metal', color: '#d3c9b2' } },
    build(k) {
      const M = plan(k.traits), { form, len } = M, y = k.j('Body')[1], at = form === 'pill' ? [0.3, 0.66] : [0.2, 0.385, 0.57, 0.755], hl = len * (form === 'pill' ? 0.105 : 0.056), Z = new Vector3(0, 0, 1);
      at.forEach((s) => {
        const g = M.girth(s), hw = g[0] * (form === 'pill' ? 0.4 : 0.56), z = M.z(s), base = Math.max(...[-0.8, 0, 0.8].map((e) => spot(k, s + (e * hl) / len, 0).p.y)) + 0.0105, one = k.trunkAt(new Vector3(0, y, z)), on = (x: number, h: number, v: number) => new Vector3(x * hw, base + h - g[1] * (1 - Math.sqrt(Math.max(0, 1 - ((x * hw) / g[0]) ** 2))), z + v * hl);
        k.press(Array.from({ length: 15 }, (_, j) => spot(k, clamp(s + (((j % 5) - 2) * 0.95 * hl) / len, 0.02, 0.98), (Math.floor(j / 5) - 1) * 26).p), hl * 1.05);
        k.cover('pad', [-1.24, -0.4, 0.4, 1.24].map((e): V3 => [0, y, z + e * hl]), { reach: g[0] * (form === 'pill' ? 0.55 : 0.86), hang: false, off: 0.0035, thick: 0.0035, hem: 'hem', rows: 6, cols: 16 });
        const belt = k.strap('strap', [0, y, z], Z, { wide: hl * 0.3, thick: 0.0032, off: 0.0072, skin: k.trunkAt });
        clasp(k, 'metal', belt[Math.round(belt.length * 0.2)], hl * 0.3, new Vector3(0, 1, 0), k.trunkAt(belt[Math.round(belt.length * 0.2)].p));
        // the seat: low in the middle, a high back to it, a rounded front
        const seat = (v: number) => hl * (v < 0 ? 0.62 : 0.4) * Math.pow(Math.abs(v), 2.2);
        ball(k.sink('leather'), new Matrix4(), one, { rows: 12, cols: k.n(22), warp: (p) => { const q = Math.sign(p.x) * Math.pow(Math.abs(p.x), 0.8), v = Math.sign(p.z) * Math.pow(Math.abs(p.z), 0.8); p.copy(on(q * (v > 0 ? 1 - 0.32 * v : 1), seat(v) * (p.y > -0.2 ? 1 : 0.55) + p.y * hl * 0.17, v)); } });
        k.cord('strap', Array.from({ length: 9 }, (_, j) => { const a = (j / 4 - 1) * 1.05; return on(Math.sin(a) * 0.96, hl * 0.62 * Math.pow(Math.cos(a), 1.8) + hl * 0.15, -Math.cos(a) * 0.97); }), hl * 0.075, one, { cols: 6 });
        k.bead('metal', on(0, hl * 0.72, 0.82), [hl * 0.15, hl * 0.13, hl * 0.15], one, { rows: 6, cols: 10 });
        k.cord('strap', [on(0, hl * 0.2, 0.8), on(0, hl * 0.5, 0.86), on(0, hl * 0.66, 0.82)], hl * 0.1, one, { cols: 7 });
        // a stirrup on each side, short: who rides here has six of his own to put somewhere
        k.sides((e) => {
          const p = [22, 44, 64].map((a) => spot(k, s - 0.004, a * e, 0.0098)), q = p[2], down = q.p.clone().sub(p[1].p).normalize(), c = q.p.clone().addScaledVector(down, hl * 0.26).addScaledVector(q.n, 0.002), sk = k.trunkAt(q.p);
          k.cord('strap', p.map((v) => v.p), [0.0016, hl * 0.09], k.trunkAt, { cols: 5, up: p[1].n });
          k.cord('metal', [[0, -0.3], [0.22, -0.05], [0.26, 0.22], [-0.26, 0.22], [-0.22, -0.05]].map(([a, b]) => c.clone().addScaledVector(Z, a * hl).addScaledVector(down, b * hl)), hl * 0.05, sk, { closed: true, caps: false, cols: 5 });
        });
      });
    },
  },
  {
    id: 'centipede-lights',
    label: 'Long vehicle board',
    about: 'Striped, with two red lamps. Overtaking takes a while, and it wants you to know that before you begin.',
    slot: 'tail',
    channels: { board: { kind: 'metal', color: '#f4c62c' }, red: { kind: 'plastic', color: '#c8332c' }, iron: { kind: 'metal', color: '#5a5f68' }, lamp: { kind: 'glow', color: '#ff4a36' } },
    build(k) {
      const M = plan(k.traits), e = M.girth(1), y = k.j('Body')[1], s = k.on(PIECES[N - 1]), W = Math.max(e[0] * 1.32, 0.058), H = Math.max(W * 0.34, 0.021), cy = y + e[1] * 0.85 + H * 0.8, back = k.flesh.hit([0, y + e[1] * 0.4, M.z(0.98)], [0, 0, -1], 0.3, true), z = (back ? back.z : M.z(1) - 0.02) - 0.012, T = H * 0.16, P = (u: number, v: number, d = 0) => new Vector3(u * W, cy + v * H, z - 0.12 * v * H - d), sq = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.28);
      k.press([-1, -0.5, 0, 0.5, 1].flatMap((u) => [P(u, -1), P(u, 0.6), spot(k, 0.94, u * 40).p]), Math.max(H * 1.5, 0.045));
      ball(k.sink('board'), new Matrix4(), s, { rows: 12, cols: 28, warp: (p) => { const u = sq(p.x), v = sq(p.y); p.copy(P(u, v, T * Math.max(-1, Math.min(1, p.z * 2.4)))); } });
      // its stripes lean outward from the middle, on both sides of it; a rim holds it, four rivets hold the rim
      for (const f of [1, -1]) for (const g of [1, -1]) for (const u of [0.16, 0.5, 0.84]) { const lean = u > 0.8 ? 0.13 : 0.2, a = (v: number) => P(g * Math.min(0.97, u + v * lean), v * 0.86, f * T * 1.02), n = new Vector3(0, 0, -f); sweep(k.sink('red'), [a(-1), a(0), a(1)], () => [T * 0.16, W * (u > 0.8 ? 0.05 : 0.082)], s, { cols: 5, caps: true, up: n }); }
      k.cord('iron', [[-1, -0.8], [-1, 0], [-1, 0.8], [-0.94, 1], [0, 1], [0.94, 1], [1, 0.8], [1, 0], [1, -0.8], [0.94, -1], [0, -1], [-0.94, -1]].map(([u, v]) => P(u, v)), H * 0.095, s, { closed: true, caps: false, cols: 6 });
      for (const u of [-0.9, 0.9]) for (const v of [-0.72, 0.72]) k.bead('iron', P(u, v, T * 1.1), H * 0.09, s, { rows: 5, cols: 7 });
      // a lamp on each end of it with a hood over it, and two irons that carry all this
      k.sides((g) => {
        const c = P(0.72 * g, 1.42, T * 0.4), r = H * 0.44, m = new Matrix4().makeRotationX(-Math.PI / 2).setPosition(c);
        lathe(k.sink('iron'), ([[0.0005, -0.75], [0.6, -0.72], [0.95, -0.4], [1.08, 0.2], [1.12, 0.62], [0.98, 0.62], [0.9, 0.3], [0.0005, 0.28]] as [number, number][]).map(([a, b]): [number, number] => [a * r, b * r]), m, s, { cols: 16 });
        k.bead('lamp', c.clone().add(new Vector3(0, 0, -r * 0.34)), [r * 0.88, r * 0.88, r * 0.5], s, { rows: 8, cols: 14 });
        for (const q of [0, 1]) k.cord('iron', q ? [c.clone().add(new Vector3(0, r * 0.86, -r * 0.5)), c.clone().add(new Vector3(0, -r * 0.86, -r * 0.5))].map((v) => v.clone().add(new Vector3(0, 0, -r * 0.35))) : [c.clone().add(new Vector3(-r * 0.86, 0, -r * 0.85)), c.clone().add(new Vector3(r * 0.86, 0, -r * 0.85))], r * 0.07, s, { cols: 5 });
        k.cord('iron', [P(0.72 * g, 0.9, 0), P(0.72 * g, 1.12, 0)], H * 0.13, s, { cols: 6 });
        const foot = spot(k, 0.93, 34 * g, 0.001);
        k.cord('iron', [P(0.5 * g, -0.2, -T * 1.4), P(0.5 * g, -0.75, -T * 2.4), foot.p.clone().add(new Vector3(0, 0.006, -0.012)), foot.p.clone().add(new Vector3(0, 0.002, 0.012))], [H * 0.07, H * 0.15], s, { cols: 6, up: new Vector3(0, 1, 0) });
        k.bead('iron', foot.p.clone().add(new Vector3(0, 0.005, 0.004)), H * 0.12, s, { rows: 5, cols: 8 });
      });
    },
  },
  {
    id: 'centipede-sweater',
    label: 'Sweater with too many sleeves',
    about: 'The pattern said: knit two sleeves the same. Then it said: repeat.',
    slot: 'body',
    channels: { wool: { kind: 'knit', color: '#2f7f86' }, stripe: { kind: 'knit', color: '#f1e2b8' }, hem: { kind: 'knit', color: '#d6455a' } },
    build(k) {
      const M = plan(k.traits), { form } = M, J = crawlerOf(k.skel).joints, y = k.j('Body')[1], z0 = M.z(0.012), z1 = M.z(form === 'pill' ? 0.72 : 0.62), thick = k.b('legs') > 1.6 ? 0.0072 : 0.0052, R = form === 'pill' ? 5 : 9, last = J.legs.filter((l) => l.hip[2] - Math.abs(along(k.traits)[0]) > z1 + 0.012).length;
      // over the trunk to its middle, and down each leg on the way to past where an elbow would be
      const where = (p: Vector3, part: string): number => {
        const q = /^(coxa|femur|tibia|foot)(\d)$/.exec(part);
        if (!q) return part.startsWith('plate') ? Math.min(z0 - p.z, p.z - z1) : -1;
        const l = J.legs[+q[2] - 1];
        if (+q[2] > last) return q[1] === 'coxa' ? Math.min(z0 - p.z, p.z - z1) : -1;
        const js = legJoints(l), out = (a: V3, b: V3) => Math.hypot(b[0] - a[0], b[2] - a[2]);
        return q[1] === 'coxa' ? 0.03 : q[1] === 'foot' ? -1 : Math.min(0.03, out(js[0], js[1]) + 0.4 * out(js[1], js[2]) - (Math.abs(p.x) - js[0][0]) / Math.max(0.3, Math.cos(l.way * DEG)));
      };
      k.shell('wool', thick, where, { hem: 'hem', edge: [0.0036, 0.0036], even: k.b('legs') > 1.6 ? 0 : 2, also: { channel: 'stripe', where: (p, part) => (/^(femur|coxa|tibia)/.test(part) ? -1 : Math.sin(((z0 - p.z) / (z0 - z1)) * Math.PI * 2 * (R / 2)) * 0.01 - 0.002) } });
      k.strap('hem', [0, y, z0 - 0.006], new Vector3(0, 0, 1), { wide: 0.03 * Math.min(1.2, M.w), thick: 0.0105, round: true, off: 0.002, skin: k.trunkAt });
    },
  },
];

registerSpecies({
  id: 'centipede',
  label: 'Centipede',
  about: 'It has never counted its legs, and gets them mixed up only if somebody asks. Its round and its soft relations come with it.',
  group: 'small',
  plan: 'crawler',
  scale: 0.24,
  sliders: {
    legs: { label: 'Legs', min: 0.7, max: 3 },
    stout: { label: 'Stoutness of the legs', min: 0.5, max: 1.7 },
    long: { label: 'Length', min: 0.75, max: 1.35 },
    wide: { label: 'Width', min: 0.7, max: 1.35 },
    tall: { label: 'Height of the body', min: 0.75, max: 1.4 },
    head: { label: 'Head', min: 0.75, max: 1.5 },
    eyes: { label: 'Eyes', min: 0.6, max: 1.45 },
    feelers: { label: 'Feelers', min: 0.4, max: 2 },
    fangs: { label: 'Fangs', min: 0.6, max: 1.7 },
    trail: { label: 'Last pair of legs', min: 0, max: 2 },
    fur: { label: 'Length of its hair', min: 0.5, max: 1.6 },
  },
  options: {
    form: { label: 'Kind', values: ['centipede', 'millipede', 'pill', 'caterpillar'] },
    growth: { label: 'What grows on it', values: ['none', 'spines', 'tufts', 'wool', 'horn'] },
    shine: { label: 'Its skin', values: ['glossy', 'dull'] },
  },
  patterns: ['plain', 'edged', 'banded', 'striped', 'spotted'],
  colors: { shell: '#a8552a', light: '#e9b36a', dark: '#4a2014', mark: '#7c3818', head: '#c0602a', legs: '#e0964a', tips: '#6a2c18', jaws: '#8a3a1c', eyes: '#5f9a5a', feeler: '#c8743a', hair: '#f0d060', fang: '#2e1810' },
  breeds: {
    garden: { label: 'Garden centipede', about: 'Lives under the third flowerpot from the left and is always just on its way home.', pattern: 'edged' },
    giant: { label: 'Giant centipede', about: 'As long as a forearm, orange and black, so that nobody can say he was not warned.', size: 2.2, body: { wide: 1.18, tall: 1.08, stout: 1.5, legs: 1.1, fangs: 1.5, trail: 1.4, head: 1.12, feelers: 1.05 }, pattern: 'banded', colors: { shell: '#e8792a', light: '#f7b45c', dark: '#23160f', mark: '#2a1a14', head: '#d9421e', legs: '#f2b23a', tips: '#a02c18', jaws: '#3a120c', eyes: '#e8c83a', feeler: '#f2b23a' } },
    bluelegs: { label: 'Blue-legged centipede', about: 'Dark and slender in a suit, and then those stockings.', size: 1.4, body: { wide: 0.88, tall: 0.94, long: 1.12, stout: 0.95, legs: 1.24, feelers: 1.35, trail: 1.25, head: 0.98 }, options: { growth: 'spines' }, pattern: 'plain', colors: { shell: '#3a3040', light: '#8d7d98', dark: '#17121d', mark: '#54465e', head: '#6a2f3a', legs: '#2f8fd8', tips: '#1c4f9a', jaws: '#8a2430', eyes: '#e0a83a', feeler: '#4aa6e4' } },
    house: { label: 'House centipede', about: 'Nearly all leg, and faster than one likes to see in a bathroom. It is only looking for the spider.', size: 0.8, body: { legs: 2.5, stout: 0.74, long: 0.8, wide: 0.94, tall: 1.05, feelers: 1.9, trail: 1.9, eyes: 1.3, head: 1.05, fangs: 0.8 }, pattern: 'striped', colors: { shell: '#d8b878', light: '#f6e6b8', dark: '#4c3a5c', mark: '#6b5578', head: '#e0c288', legs: '#e6cf96', tips: '#6b5578', jaws: '#a8783c', eyes: '#4a7fb0', feeler: '#c9a566' } },
    millipede: { label: 'Millipede', about: 'Round, polite and never in a hurry. It says a thousand, but it is happy with fewer.', size: 1.3, body: { feelers: 1, eyes: 1.05 }, options: { form: 'millipede' }, gaits: gaitsOf(waves(-2.6, true)), pattern: 'banded', colors: { shell: '#4a2c38', light: '#c98a70', dark: '#1e1118', mark: '#a8423a', head: '#5c3440', legs: '#d8604a', tips: '#8a2f2a', jaws: '#2e1a20', eyes: '#c9b04a', feeler: '#d8604a' } },
    woodlouse: { label: 'Woodlouse', about: 'A small grey knight from under the log. When things go wrong it is a ball, and then they go wrong elsewhere.', size: 0.7, body: { legs: 1.1, feelers: 1.15 }, options: { form: 'pill', shine: 'dull' }, gaits: gaitsOf(waves(1.3), { roll: { stride: 26 } }), clips: ROLL, pattern: 'spotted', colors: { shell: '#7d8794', light: '#cfd6da', dark: '#363d48', mark: '#e2d3a4', head: '#6a7380', legs: '#a9b0b6', tips: '#5a626e', jaws: '#4a525c', eyes: '#c98a4a', feeler: '#8a939e' } },
    pill: { label: 'Pill millipede', about: 'Jade green and polished: a brooch, until it opens and asks for the time.', size: 0.75, body: { wide: 0.9, tall: 1.28, long: 1.08, legs: 0.9, stout: 0.9, feelers: 0.7, head: 1.12, eyes: 1.12 }, options: { form: 'pill' }, gaits: gaitsOf(waves(-1.8, true), { roll: { stride: 36 } }), clips: ROLL, pattern: 'edged', colors: { shell: '#2f8a5a', light: '#bfe08a', dark: '#12402f', mark: '#1f6a48', head: '#3a9a62', legs: '#d8b24a', tips: '#8a6a24', jaws: '#1f5a3c', eyes: '#d86a3a', feeler: '#d8b24a' } },
    caterpillar: { label: 'Caterpillar', about: 'Eats all day, and is going to be somebody.', size: 0.85, body: { eyes: 1.1 }, options: { form: 'caterpillar', growth: 'horn', shine: 'dull' }, gaits: gaitsOf(waves(-1.1, true), { walk: { time: 6, stride: 1.5, down: 0.7 }, run: { time: 3.6, stride: 2, down: 0.6 }, dart: { time: 2.4, stride: 2.2, down: 0.5 } }), clips: INCH, pattern: 'spotted', colors: { shell: '#8cc63f', light: '#dff09a', dark: '#3c6a1e', mark: '#f08a2c', head: '#c9a03a', legs: '#c46a2a', tips: '#6a3014', jaws: '#5a3a1a', eyes: '#3a6ab0', feeler: '#8a4a1c', hair: '#e85a3a' } },
    woolly: { label: 'Woolly bear', about: 'A bottle brush with plans. By how brown its middle is, one can tell the winter, or at least one can say so.', size: 0.75, body: { eyes: 1.05, long: 0.92, wide: 0.94, fur: 1 }, options: { form: 'caterpillar', growth: 'wool', shine: 'dull' }, gaits: gaitsOf(waves(-1.1, true), { walk: { time: 5, stride: 1.6, down: 0.68 }, run: { time: 3, stride: 2.2, down: 0.58 }, dart: { time: 2.2, stride: 2.3, down: 0.5 } }), clips: INCH, pattern: 'banded', colors: { shell: '#5a3420', light: '#d98a44', dark: '#1e1614', mark: '#c4642a', head: '#2a1e1c', legs: '#6a3a24', tips: '#2a1814', jaws: '#8a5a34', eyes: '#b8d04a', feeler: '#d9a05a', hair: '#1f1a1c' } },
    baby: { label: 'Baby', about: 'It has all its legs already, and no idea yet which of them goes first.', size: 0.42, body: { long: 0.76, wide: 1.02, tall: 1.12, head: 1.42, eyes: 1.3, legs: 0.86, stout: 1.2, feelers: 0.8, fangs: 0.7, trail: 0.7 }, gaits: gaitsOf(waves(1.6), { dart: { time: 1.55, stride: 3.2, lift: 0.6 } }), pattern: 'edged', colors: { shell: '#e8b46a', light: '#fff0c4', dark: '#a86434', mark: '#d8924a', head: '#eab05c', legs: '#f6d79a', tips: '#c87f44', jaws: '#b8683a', eyes: '#4f86bc', feeler: '#eebb76' } },
  },
  skeleton(t) {
    const s = crawler(onLegs(bones(t), t.body.legs ?? 1), { head: 1, jaw: formOf(t) === 'centipede' ? [0, 26, 0] : [6, 20, 0], fidget: 1.1 });
    // (its front is turned by `bend` and the head by itself)
    s.roles.front = [];
    LONG.set(s, plan(t).len);
    // (its leaf waits inside a piece that stays where it is while it eats)
    if (formOf(t) === 'caterpillar') s.bone('Leaf', 'Abdomen4', s.j('Abdomen4'));
    return s;
  },
  flesh(k) {
    const f = k.flesh, t = k.traits, M = plan(t), { form, B, z, girth, h, b } = M, y = k.j('Body')[1], H = k.local('Head', h), at = (s: number): V3 => [0, y, z(s)], piece = (s: number) => PIECES[clamp(Math.floor(s * N), 0, N - 1)];
    f.cell = form === 'pill' ? 0.0098 : 0.0112;
    f.finer('y', -0.02, 0.026, 1.7);
    // the rings of it, from the back, each over the next one; a caterpillar's are soft and run into each other
    const R = B.rings, cut = (i: number) => (i + (form === 'centipede' && i % 2 && i < R ? 0.16 : 0)) / R;
    for (let i = R - 1; i >= 0; i--) {
      const a = cut(i), c = cut(i + 1), m = (a + c) / 2, on = [...new Set([piece(a + 0.004), piece(c - 0.004)])];
      if (form === 'caterpillar') { const g = girth(m), o = 0.88 + 0.03 * Math.sin(i * 2.1); f.tube({ part: 'plate' + i, bones: on, k: 0.012, cap: 0.5, keys: [{ p: at(a - 0.006), r: [g[0] * o, g[1] * o, g[2] * o] }, { p: at(lerp(a, c, 0.3)), r: g }, { p: at(lerp(a, c, 0.7)), r: g }, { p: at(c + 0.006), r: [g[0] * o, g[1] * o, g[2] * o] }] }); }
      else plate(k, 'plate' + i, on, at(a), at(c), girth(a), girth(c), form === 'pill' ? { e: 2.15, lip: 1.06 } : form === 'millipede' ? { e: 2, lip: 1.035 } : { e: 2.5, lip: 1.045 });
    }
    const e = girth(1), zr = z(1);
    f.ball({ part: 'end', bone: PIECES[N - 1], at: [0, y - 0.004, zr + 0.006], r: [e[0] * 0.8, e[1] * 0.8, form === 'pill' ? 0.045 : form === 'caterpillar' ? 0.03 : 0.028], k: 0.01 });
    // what it has at its end: a centipede its longest legs, that it does not walk on; a woodlouse two short pegs
    const tr = b('trail');
    if (form === 'centipede' && tr > 0.05) f.both(() => f.limb('trail', 0.006, () => {
      const p: V3[] = [[e[0] * 0.55, y - 0.004, zr + 0.012], [e[0] * 0.9 + 0.02 * tr, y + 0.014, zr - 0.055 * tr], [e[0] + 0.05 * tr, y + 0.006, zr - 0.115 * tr], [e[0] + 0.07 * tr, y - 0.02, zr - 0.17 * tr], [e[0] + 0.084 * tr, y - 0.034, zr - 0.215 * tr]], r = 0.0152 * Math.sqrt(b('stout')) * lerp(0.8, 1, tr / 2);
      for (let i = 3; i >= 0; i--) f.tube({ part: 'trail' + (i + 1), bones: [PIECES[N - 1]], k: 0.004, keys: [{ p: p[i], r: thick(k, r * (1 - 0.17 * i) * 0.8) }, { p: [lerp(p[i][0], p[i + 1][0], 0.7), lerp(p[i][1], p[i + 1][1], 0.7), lerp(p[i][2], p[i + 1][2], 0.7)], r: thick(k, r * (1 - 0.17 * i)) }, { p: p[i + 1], r: thick(k, r * (0.72 - 0.16 * i)) }] });
    }));
    if (form === 'pill') f.both(() => f.tube({ part: 'peg', bones: [PIECES[N - 1]], k: 0.008, keys: [{ p: [e[0] * 0.5, y - 0.012, zr], r: [0.018, 0.014] }, { p: [e[0] * 0.62, y - 0.02, zr - 0.052 * M.w], r: [0.012, 0.01] }] }));
    // the head
    if (form === 'centipede') {
      f.tube({ part: 'head', bones: ['Head'], k: 0.01, cap: 0.5, e: 2.3, keys: [{ p: H(0, 0, -0.018), r: [0.056 * h, 0.036 * h, 0.03 * h] }, { p: H(0, 0.002, 0.03), r: [0.068 * h, 0.043 * h, 0.033 * h] }, { p: H(0, 0, 0.078), r: [0.054 * h, 0.034 * h, 0.028 * h] }] });
      f.both(() => f.crease([H(0.016, 0.06, -0.02), H(0.02, 0.06, 0.03), H(0.012, 0.05, 0.08)], 0.008, 0.008, 'head'));
      const J = crawlerOf(k.skel).joints.jaws!, q = b('fangs');
      f.both(() => f.limb('jaw', 0.008, () => f.tube({ part: 'jaw', bones: ['LeftJaw'], k: 0.006, keys: [{ p: [J[0][0] * 0.9, J[0][1], J[0][2] - 0.008], r: [0.019 * q, 0.017 * q] }, { p: [J[0][0] + 0.014 * q, J[0][1] - 0.004, lerp(J[0][2], J[1][2], 0.42)], r: [0.0175 * q, 0.015 * q] }, { p: [lerp(J[0][0], J[1][0], 0.55) + 0.012 * q, lerp(J[0][1], J[1][1], 0.8), lerp(J[0][2], J[1][2], 0.86)], r: thick(k, 0.0095 * q) }] })));
    } else {
      const c = form === 'millipede' ? { at: H(0, -0.002, 0.024), r: [0.054 * h, 0.052 * h, 0.048 * h] } : form === 'pill' ? { at: H(0, 0.002, 0.012), r: [0.072 * h, 0.05 * h, 0.044 * h] } : { at: H(0, 0, 0.044), r: [0.07 * h, 0.066 * h, 0.06 * h] };
      f.ball({ part: 'head', bone: 'Head', at: c.at, r: c.r as V3, k: 0.012 });
      if (form === 'caterpillar') { f.both(() => f.ball({ part: 'head', bone: 'Head', at: H(0.03, 0.006, 0.05), r: [0.045 * h, 0.056 * h, 0.05 * h], k: 0.014 })); f.crease([H(0, 0.075, 0.03), H(0, 0.06, 0.085), H(0, 0.02, 0.115)], 0.009, 0.011, 'head'); }
      const J = crawlerOf(k.skel).joints.jaws!, r = (form === 'caterpillar' ? 0.0135 : 0.0115) * h;
      f.both(() => f.limb('jaw', 0.006, () => f.tube({ part: 'jaw', bones: ['LeftJaw'], k: 0.005, keys: [{ p: [J[0][0], J[0][1] + 0.004, J[0][2] - 0.012], r }, { p: [J[0][0] * 1.05, J[0][1], lerp(J[0][2], J[1][2], 0.4)], r: r * 1.1 }, { p: J[1], r: thick(k, r * 0.6) }] })));
      // a small mouth between them
      f.crease([H(-0.03, form === 'caterpillar' ? -0.02 : -0.016, form === 'caterpillar' ? 0.098 : 0.07), H(0, form === 'caterpillar' ? -0.032 : -0.025, form === 'caterpillar' ? 0.108 : 0.076), H(0.03, form === 'caterpillar' ? -0.02 : -0.016, form === 'caterpillar' ? 0.098 : 0.07)], 0.007, 0.008, 'head');
    }
    legs(k);
  },
  fine: (_x, _y, z, k) => (z > k.j('Head')[2] - 0.01 ? 1.7 : 1),
  fur: null,
  paint(p, c, t) {
    const M = plan(t), seed = t.seed, l = legOf(p), ring = p.part.startsWith('plate') ? +p.part.slice(5) : p.part === 'end' ? M.B.rings - 1 : -1, n = noise(p.x, p.y, p.z, 0.05, seed), top = edge(p.ny, -0.1, 0.25), soft = M.form === 'caterpillar', dull = t.options.shine === 'dull';
    if (p.on === 'lock') { const s = (M.zf - p.z) / M.len, mid = t.pattern === 'banded' && s > 0.3 && s < 0.72; p.set(mid ? c.mark : c.hair).tone(0.86 + 0.3 * noise(p.x, p.y, p.z, 0.02, seed)); return; }
    if (l) {
      if (soft && l.n > 3) p.set(c.shell).mix(c.light, 0.35).mix(c.dark, 0.7 * (l.piece === 'foot' ? edge(p.s, 0.45, 0.1) : 0));
      else {
        p.set(c.legs).mix(c.light, 0.35 * p.under(-30, 30));
        if (t.pattern === 'striped') p.mix(c.mark, l.piece === 'coxa' ? 0 : 0.85 * edge(Math.sin(p.s * Math.PI * (l.piece === 'foot' ? 3 : 2) - 0.6), 0.45, 0.12));
        if (l.piece === 'foot') p.mix(c.tips, 0.85 * edge(p.s, 0.55, 0.08));
        if (l.piece !== 'coxa') p.mix(c.dark, 0.6 * joints(p, 0.06));
      }
    } else if (p.part.startsWith('trail')) p.set(c.legs).mix(c.tips, (0.28 * (+p.part.slice(5) - 1))).mix(c.dark, 0.6 * (1 - edge(p.s, 0.08, 0.06)));
    else if (p.part === 'jaw') p.set(c.jaws).mix(c.light, 0.2 * p.under(-30, 30)).mix(c.fang, 0.85 * edge(p.s, 0.78, 0.08));
    else if (p.part === 'head') {
      p.set(c.head).mix(c.light, 0.45 * edge(-p.ny, 0.3, 0.25));
      if (soft) p.mix(c.light, 0.35 * edge(p.nz, 0.3, 0.3)).mix(c.mark, 0.5 * edge(cloud(p.x, p.y, p.z, 0.03, seed + 4), 0.64, 0.05));
      if (t.pattern === 'edged') p.mix(c.mark, 0.4 * top * edge(cloud(p.x, p.y, p.z, 0.05, seed + 4), 0.55, 0.1));
    } else {
      const odd = ring % 2, x = Math.abs(p.x) / M.girth(clamp((M.zf - p.z) / M.len, 0, 1))[0];
      p.set(c.shell).mix(c.light, (soft ? 0.5 : 0.75) * edge(-p.ny, 0.3, 0.25));
      if (soft) {
        // a pale line along each side, and slanted strokes over it
        const v = (p.y - k0(t)) / M.B.half[1];
        p.mix(c.light, 0.8 * edge(1 - Math.abs(v + 0.18) * 7, 0.2, 0.25)).mix(c.dark, 0.35 * (1 - edge(Math.min(p.s, 1 - p.s), 0.07, 0.06)));
        if (t.pattern === 'spotted') { const q = Math.hypot((p.s - 0.5) * 1.5, (x - 0.62) * 1.15); p.mix(c.dark, 0.85 * top * (1 - edge(q, 0.27, 0.03))).mix(c.mark, 0.95 * top * (1 - edge(q, 0.2, 0.03))); }
        if (t.pattern === 'banded') p.mix(c.mark, 0.8 * edge(p.s, 0.62, 0.05));
        if (t.pattern === 'striped') p.mix(c.mark, 0.85 * top * (1 - edge(x, 0.2, 0.04)));
        if (t.pattern === 'edged') p.mix(c.mark, 0.8 * edge(p.s, 0.8, 0.05));
      } else {
        if (t.pattern === 'banded') M.form === 'centipede' ? p.mix(c.mark, 0.92 * top * edge(p.s, 0.56, 0.04)) : p.mix(c.mark, 0.92 * edge(p.s, 0.6, 0.05) * (odd ? 1 : 0.85));
        if (t.pattern === 'striped') p.mix(c.mark, 0.9 * top * Math.max(1 - edge(x, 0.17, 0.03), edge(x, 0.55, 0.03) * (1 - edge(x, 0.8, 0.03))));
        if (t.pattern === 'spotted') for (const [a, r] of [[0.3, 0.17], [0.72, 0.21]] as const) p.mix(c.mark, 0.9 * top * (1 - edge(Math.hypot((p.s - 0.45) * 1.05, (x - a) * 1.6 + 0.05 * n), r, 0.04)));
        if (t.pattern === 'edged') p.mix(c.mark, 0.6 * top * (1 - edge(p.s, 0.4, 0.2)) * (0.6 + 0.4 * n)).mix(c.light, 0.35 * top * (1 - edge(x, 0.13, 0.05)));
        seams(p, p.s, c.light, c.dark, { rim: t.pattern === 'edged' ? 0.8 : t.pattern === 'banded' ? 0 : 0.35, dark: 0.85, at: 0.74 });
      }
    }
    if (p.on === 'lid') p.set(M.form === 'centipede' || soft ? c.head : c.shell).tone(1.16).mix(c.light, 0.16);
    p.on ||= 'skin';
    if (dull && ring >= 0 && !soft) p.mix(c.dark, 0.3 * pits(p, 0.02, 0.2, seed) * top).mix(c.light, 0.25 * pits(p, 0.024, 0.16, seed + 5) * top).mix(c.dark, 0.14 * grime(p, 0.06, seed + 8, 0.4));
    p.tone(0.94 + 0.12 * n);
    if (p.on === 'skin' && !(soft && !l && p.part !== 'head')) p.mix([1, 1, 1], (dull ? 0.3 : 0.7) * gloss(p, soft ? 14 : 12, undefined, 0.5));
    else if (p.on === 'skin') p.mix([1, 1, 1], 0.32 * gloss(p, 10, undefined, 0.3));
  },
  channels: { thorn: { kind: 'leather', color: 'tips' }, fang: { kind: 'plastic', color: 'fang' }, feeler: { kind: 'plastic', color: 'feeler' }, horn: { kind: 'plastic', color: 'hair' }, leaf: { kind: 'felt', color: '#8cc850' }, vein: { kind: 'felt', color: '#dcec9c' } },
  parts(k) {
    const t = k.traits, M = plan(t), { b, form, h, eye, z, girth, B } = M, J = crawlerOf(k.skel).joints, y = k.j('Body')[1], growth = t.options.growth;
    k.eye({ at: J.eye, r: eye, dir: [0.26, form === 'pill' ? 0.3 : 0.14, 1], iris: 0.68, pupil: 0.55, lid: 14, slant: form === 'centipede' ? -5 : 5, rim: 0.16, glint: 0.28 });
    const long = form === 'centipede' ? 17 : form === 'caterpillar' ? 3 : form === 'pill' ? 6 : 7, r = (form === 'caterpillar' ? 0.0088 : form === 'centipede' ? 0.0078 : 0.0082) * Math.sqrt(h);
    feelers(k, 'feeler', form === 'centipede' ? [r, r * 0.42] : form === 'pill' ? [r * 1.1, r * 0.5] : [r, r * 0.95], { pieces: long, knob: form === 'centipede' ? 0.4 : 0.3, ...(form === 'millipede' || form === 'caterpillar' ? { club: [r * 1.35, r * 1.35, r * 1.35] as V3 } : {}) });
    if (form === 'centipede') {
      const q = b('fangs');
      k.sides((s, side) => { const [a, e] = J.jaws!; k.spike('fang', [[(lerp(a[0], e[0], 0.5) + 0.013 * q) * s, lerp(a[1], e[1], 0.75), lerp(a[2], e[2], 0.8)], [(e[0] + 0.012 * q) * s, e[1], e[2]], [(e[0] - 0.006 * q) * s, e[1] - 0.004, e[2] + 0.014 * q]], 0.0092 * q, k.on(side + 'Jaw'), { cols: 8, steps: 6, tip: 0.06 }); });
    } else k.sides((s, side) => { const e = J.jaws![1]; for (const g of [1, 0, -1]) k.spike('fang', [[e[0] * s, e[1] + 0.005 * g, e[2] - 0.008], [(e[0] - 0.002) * s, e[1] + 0.006 * g, e[2] + 0.001], [(e[0] - 0.006) * s, e[1] + 0.006 * g, e[2] + 0.008]], 0.0042 * h, k.on(side + 'Jaw'), { cols: 5, steps: 3 }); });
    if (form === 'centipede') claw(k);
    if (growth === 'spines') for (let i = 1; i < B.rings; i += form === 'millipede' ? 2 : 1) { const s = (i + 0.72) / B.rings, g = girth(s), at = new Vector3(0, y, z(s)); k.sides((e) => { for (const [x, u, n] of [[0.95, 0.35, 1], [0.5, 0.9, 0.75]]) { const d = new Vector3(x * e * g[0], u * g[1], 0).normalize(), q = k.flesh.hit(at, d, 0.3); if (q) k.spike('thorn', [q.clone().addScaledVector(d, -0.006), q.clone().addScaledVector(d, 0.012 * n), q.clone().addScaledVector(d, 0.024 * n).add(new Vector3(0, 0, -0.012))], 0.0062, k.skinAt(q), { cols: 6, steps: 3 }); } }); }
    if (growth === 'horn') { const q = k.flesh.hit([0, y, z(0.93)], [0, 1, -0.12], 0.3); if (q) k.spike('horn', [[0, q.y - 0.012, q.z + 0.004], [0, q.y + 0.035, q.z - 0.014], [0, q.y + 0.07, q.z - 0.05], [0, q.y + 0.088, q.z - 0.092]], 0.0165, k.on(PIECES[N - 1]), { cols: 9, steps: 10, tip: 0.1, rings: 5, deep: 0.1 }); }
    const fur = b('fur');
    if (growth === 'wool') tuft(k, (p) => ((p.part.startsWith('plate') || p.part === 'end') && p.n.y > -0.45 ? 1 : 0), { len: 0.068 * fur, wide: 0.0092, gap: 0.0205, rise: 0.82, droop: 0.05 });
    if (growth === 'tufts') { for (let i = 1; i < B.rings; i++) { const s = (i + 0.5) / B.rings, g = girth(s); for (const [a, n] of [[0, 7], [58, 5], [-58, 5], [100, 4], [-100, 4]]) { const d = new Vector3(Math.sin(a * DEG) * g[0], Math.cos(a * DEG) * g[1], 0).normalize(), q = k.flesh.hit([0, y, z(s)], d, 0.3); if (q) for (let j = 0; j < n; j++) { const v = (j / n) * TAU; k.lock(q.clone().addScaledVector(d, -0.004), d.clone().add(new Vector3(Math.cos(v) * 0.42, 0.1, Math.sin(v) * 0.42)), { len: 0.052 * fur, wide: 0.0055, points: 3, droop: 0.12 }); } } } }
    if (form === 'caterpillar') leaf(k);
    places(k, { neck: { at: [y, z(0.012)], way: [0, 1] }, saddle: [y, z(0.42)], girth: [y, z(0.3)] });
    // (its last legs are not to go into the ground either, when it rolls over)
    if (form === 'centipede' && b('trail') > 0.05) { const e = girth(1), tr = b('trail'), i = k.skel.index[PIECES[N - 1]]; for (const s of [1, -1]) crawlerOf(k.skel).probes.push({ at: new Vector3((e[0] + 0.084 * tr) * s, y - 0.04, z(1) - 0.215 * tr), bone: i }, { at: new Vector3((e[0] + 0.05 * tr) * s, y - 0.012, z(1) - 0.115 * tr), bone: i }); }
  },
  manner: {},
  gaits: gaitsOf(waves(1.6)),
  clips: tied(CLIPS),
  wear: WEAR,
});
const k0 = (t: Traits): number => plan(t).y + ((t.body.legs ?? 1) - 1) * 0.066 * 0.8;
/** The claws of the legs that go along with the posed ones. */
function claw(k: Kit): void {
  const J = crawlerOf(k.skel).joints, r = 0.0034 * Math.sqrt(k.b('stout'));
  J.legs.forEach((l, i) => { const j = legJoints(l)[3], w = l.way * DEG; for (const dz of along(k.traits)) k.sides((s, side) => k.spike('thorn', [[j[0] * s, j[1], j[2] + dz], [(j[0] + Math.cos(w) * 0.012) * s, j[1] - 0.002, j[2] + dz + Math.sin(w) * 0.012], [(j[0] + Math.cos(w) * 0.021) * s, 0.0015, j[2] + dz + Math.sin(w) * 0.021]], r * 1.25, k.on(`${side}Tip${i + 1}`), { cols: 6, steps: 3 })); });
}
/** What a caterpillar eats, tiny and inside it until then: a leaf that stands before it, with the marks of its meals along the edge. */
function leaf(k: Kit): void {
  const o = new Vector3(...k.j('Leaf')), s = k.on('Leaf'), at = (y: number, z: number, x = 0) => new Vector3(x, y, z).sub(o).multiplyScalar(1 / BIG).add(o), zh = k.j('Head')[2] + 0.13 * k.b('head'), top = 0.42;
  // (its midrib, from the ground up and over; its blade hangs on both sides of that, the near one eaten away in bites)
  const rib = (v: number) => ({ y: 0.012 + top * Math.sin(v * 1.75) / Math.sin(1.5708), z: zh + 0.075 - 0.1 * v * v });
  for (const g of [1, -1]) sheet(k.sink('leaf'), 34, 8, (u, v, q) => { const e = Math.pow(Math.sin(Math.PI * clamp(0.14 + v * 0.86, 0, 1)), 0.75), near = 0.105 * e * (1 - 0.6 * Math.pow(Math.abs(Math.sin(v * 9)), 0.6) * edge(v, 0.16, 0.05)), far = 0.11 * e, d = u * 2 - 1, w = d < 0 ? d * near : d * far, m = rib(lerp(0.2, 1, v)); q.copy(at(m.y + 0.03 * Math.abs(d) * e, m.z + w, 0.004 * g + 0.018 * d * d * (d > 0 ? 1 : -1) + 0.012 * Math.sin(v * 9 + d * 2))); }, () => s, new Vector3(g, 0, 0));
  k.cord('vein', Array.from({ length: 9 }, (_, i) => { const m = rib(i / 8); return at(m.y, m.z); }), 0.0085 / BIG, s, { cols: 7 });
  for (let i = 0; i < 6; i++) for (const g of [1, -1]) { const v = 0.3 + i * 0.11, m = rib(v), e = 0.06 * Math.sin(Math.PI * clamp(0.1 + v * 0.8, 0, 1)); k.cord('vein', [at(m.y, m.z), at(m.y + 0.024, m.z + g * e, 0.006 * g)], 0.0044 / BIG, s, { cols: 5 }); }
}
