import { Matrix4, Vector3 } from 'three';
import { sweep } from '../../core/builder';
import { ball, lathe } from '../../core/prims';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { alive, aloft, beatAt, breathe, CRAWLER, feel, fidget, gaze, jaws, squat, tail, tap } from '../clips/crawler';
import { bristles, bring, crawl, crawler, CrawlerJoints, crawlerOf, gloss, joints, legIds, legOf, legs, LEGS, legWide, onLegs, places, point, show, thick, tips } from '../crawlers';
import { basis, clasp, clip, frame, grooves, hoop, over, plant, ribbon, WingForm, WingLayer, WingPlan, wingTint } from '../insects';
import { curve, v3 } from '../kit';
import { cloud, edge, noise, RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import type { V3, YZ } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';

const RINGS = 8, GROW = 30;
const folded = (t: { options: Record<string, string> }) => t.options.rest === 'folded';
/** How thick its hind body is along it, by its kind; [wide, high]. */
const BELLY: Record<string, [number, number][]> = {
  thin: [[0.05, 0.052], [0.047, 0.05], [0.029, 0.031], [0.025, 0.026], [0.026, 0.027], [0.028, 0.029], [0.03, 0.029], [0.028, 0.027], [0.018, 0.018]],
  plump: [[0.05, 0.05], [0.05, 0.052], [0.044, 0.044], [0.044, 0.042], [0.046, 0.043], [0.045, 0.041], [0.04, 0.037], [0.031, 0.03], [0.017, 0.018]],
  flat: [[0.056, 0.05], [0.074, 0.048], [0.09, 0.046], [0.1, 0.044], [0.1, 0.042], [0.09, 0.038], [0.07, 0.034], [0.047, 0.028], [0.022, 0.018]],
  club: [[0.05, 0.05], [0.044, 0.046], [0.027, 0.029], [0.024, 0.025], [0.026, 0.027], [0.034, 0.033], [0.052, 0.046], [0.052, 0.042], [0.026, 0.024]],
  needle: [[0.03, 0.034], [0.026, 0.029], [0.02, 0.021], [0.018, 0.019], [0.018, 0.019], [0.019, 0.02], [0.021, 0.022], [0.021, 0.022], [0.014, 0.015]],
};
/** The measures that bones and flesh have in common. */
function plan(t: Traits) {
  const b = (n: string) => t.body[n] ?? 1, stout = b('stout'), long = b('long'), apart = t.options.eyes === 'apart', y = 0.235, h = 0.082 * b('head') * (1 + 0.1 * t.toon), hz = 0.125 * (0.75 + 0.25 * stout) + h * 1.02, hy = y + 0.022;
  const line = [0.0, 0.01, 0.016, 0.017, 0.015, 0.01, 0.003, -0.005, -0.014].map((u, i): YZ => [y + u, -0.095 - 0.078 * i * long]), belly = (BELLY[t.options.belly] ?? BELLY.thin).map(([w, d]): [number, number] => [w * b('fat'), d * b('fat')]);
  return { b, stout, long, apart, y, h, hz, hy, line, belly, eyeR: h * (apart ? 0.6 : 0.8) * b('eyes'), eye: (apart ? [h * 0.98, hy + h * 0.16, hz + h * 0.06] : [h * 0.53, hy + h * 0.3, hz + h * 0.1]) as V3 };
}
function bones(t: Traits): CrawlerJoints {
  const { b, stout, y, h, hy, hz, line, eye } = plan(t), H = (x: number, u: number, z: number): V3 => [x * h, hy + u * h, hz + z * h], w = Math.sqrt(stout), r = 1 + 0.4 * (b('legs') - 1);
  return {
    body: [y, 0], head: [hy - 0.006, hz - h * 0.6], abdomen: line, eye, jaws: [H(0.3, -0.62, 0.5), H(0.05, -0.86, 0.72)], feelers: [H(0.2, 0.42, 0.86), H(0.34, 0.86, 1.2), H(0.52, 1.02, 1.62)],
    legs: [{ hip: [0.03 * w, y - 0.07, 0.085], way: 62, knee: [0.1 * r, y - 0.03], ankle: [0.165, 0.07], foot: 0.225, toe: 8 }, { hip: [0.034 * w, y - 0.078, 0.045], way: 14, knee: [0.12 * r, y - 0.025], ankle: [0.2, 0.075], foot: 0.265 }, { hip: [0.032 * w, y - 0.075, -0.002], way: -34, knee: [0.14 * r, y - 0.01], ankle: [0.23, 0.08], foot: 0.315, toe: -8 }],
    wings: wingPlans(t).map((p) => { const f = new WingForm(p), c = (v: number): V3 => { const q = f.at(0.6, v); return [q.x, q.y, q.z]; }; return [p.root, c(0.5), c(1)]; }),
    mouth: [hy - h * 0.72, hz + h * 0.86],
  };
}
/** Out to the sides, or (a damselfly's) shut over its back; the hind pair broad at the root, but not a damselfly's. */
function wingPlans(t: Traits): WingPlan[] {
  const { b, y, stout } = plan(t), w = b('wings'), d = b('broad'), q = (p: YZ[]): YZ[] => p.map(([a, c]) => [a * w, c * w * (0.35 + 0.65 * d)]), r = Math.sqrt(stout);
  if (folded(t)) return [0, 1].map((i): WingPlan => ({ root: [0.021 * r, y + (i ? 0.064 : 0.072) * r, i ? -0.045 : 0.012], along: [0.035 + 0.03 * i, i ? 0.1 : 0.16, -1], ahead: [0.05, 1, 0.12], front: q([[0, 0.008], [0.13, 0.016], [0.34, 0.032], [0.5, 0.018]]), back: q([[0, -0.008], [0.12, -0.014], [0.26, -0.05], [0.38, -0.062]]), end: q([[0.38, -0.062], [0.48, -0.05], [0.53, -0.015], [0.5, 0.018]]), camber: 0.004 * w, folds: [4, 0.0016] }));
  return [{ root: [0.03 * r, y + 0.088 * r, 0.05], along: [1, 0.06, 0.03], ahead: [0, -0.03, 1], front: q([[0, 0.022], [0.2, 0.034], [0.285, 0.03], [0.5, 0.014]]), back: q([[0, -0.02], [0.1, -0.055], [0.25, -0.078], [0.4, -0.074]]), end: q([[0.4, -0.074], [0.5, -0.056], [0.545, -0.018], [0.5, 0.014]]), camber: 0.006 * w, folds: [5, 0.0022] }, { root: [0.03 * r, y + 0.08 * r, -0.05], along: [1, 0.03, -0.07], ahead: [0, -0.03, 1], front: q([[0, 0.022], [0.19, 0.036], [0.27, 0.031], [0.48, 0.012]]), back: q([[0, -0.03], [0.05, -0.1], [0.17, -0.125], [0.38, -0.09]]), end: q([[0.38, -0.09], [0.48, -0.066], [0.525, -0.022], [0.48, 0.012]]), camber: 0.006 * w, folds: [5, 0.0022] }];
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------
interface Fan { open?: number; fore?: number; hind?: number; back?: number; roll?: number }
/** Its two pairs, each by itself, as only this one does: `open` for flight, `fore` and `hind` where each is in its beat (-1 down to 1), `back` how far they are swept back, degrees, `roll` turned about their own length. */
function fan(p: APose, o: Fan): void {
  crawlerOf(p.skel).ways.wings.forEach((w, i) => {
    const name = i ? 'Hind' : 'Wing', { open = 1, back = 0, roll = 0 } = o, [x, y, z] = w.open, [hi, lo] = w.beat ?? [44, 30], q = clamp((i ? o.hind : o.fore) ?? 0, -1.4, 1.4), shut = y ? open : 1;
    for (const [n, g] of [['Left', 1], ['Right', -1]] as const) p.turn(n + name, 0, 0, (q > 0 ? q * hi : q * lo) * shut * g).turn(n + name, 0, (y * open + back) * g).turn(n + name, x * open + (15 * q + roll) * shut, 0, z * open * g).turn(n + name + 'Tip', 0, 0, 11 * q * shut * g);
  });
}
/** Is it one of those that shut them over their back? */
const shuts = (p: APose) => !!crawlerOf(p.skel).ways.wings[0].open[1];
const rate = (p: APose) => Math.round(crawlerOf(p.skel).ways.rate);
/** Beating: the hind pair is always a good way ahead of the fore pair. */
const beat = (p: APose, t: number, o: { much?: number; open?: number; back?: number; roll?: number } = {}): number => { const r = rate(p), a = beatAt(t, r), m = o.much ?? 1; fan(p, { open: o.open, back: o.back, roll: o.roll, fore: a * m, hind: beatAt(t + 0.34 / r, r) * m }); return a; };
/** How it holds them when it is down: a little forward and drooping, `k` more so. */
const rest = (p: APose, k = 0, sway = 0): void => (shuts(p) ? fan(p, { open: 0, back: 0 }) : fan(p, { fore: -0.1 - 0.3 * k + sway, hind: -0.06 - 0.22 * k + sway * 0.7, back: -7 - 12 * k }));
/** Its legs held together under its chin like a basket, `k` of the way; `wide` open. */
function basket(p: APose, k: number, wide = 0): void {
  for (const [s, d] of [['L', 3], ['R', -3]] as const) { point(p, s + 1, k, { way: 78 - 26 * wide + d, up: -8 + 8 * wide, far: 0.62 + 0.2 * wide }); point(p, s + 2, k, { way: 66 - 40 * wide + d, up: -28 + 6 * wide, far: 0.66 + 0.2 * wide }); point(p, s + 3, k, { way: 40 - 50 * wide + d, up: -44, far: 0.6 + 0.18 * wide }); }
}
const CLIPS: Record<string, AnimalClip> = {
  Idle: clip('Stand', 'stand', 6, true, (p, t, u) => {
    p.x += 0.05 * wave(u);
    breathe(p, u * 3);
    fidget(p, u, 3, 0.7);
    // its head goes round like something on a ball joint; its wings are set forward a notch at a time
    gaze(p, { left: 34 * hold(t, 0.7, 0.8, 1.9, 2.0) - 30 * hold(t, 3.3, 3.4, 4.6, 4.7), tilt: 30 * hold(t, 1.2, 1.28, 1.8, 1.9) - 36 * hold(t, 3.9, 3.98, 4.5, 4.62), up: 7 * wave(u + 0.2) });
    const n = 0.55 * hold(t, 2.3, 2.38, 5.2, 5.4) + 0.45 * hold(t, 2.7, 2.78, 5.2, 5.4);
    rest(p, n, 0.03 * wave(u * 2));
    tail(p, { up: 3 + 4 * n + 1.5 * wave(u * 3), left: 2 * wave(u) });
    jaws(p, 0.5 * hold(t, 2.9, 3.0, 3.05, 3.15));
    tap(p, 'R1', hold(t, 5.0, 5.08, 5.1, 5.22));
    p.blink(blinks(t, 0.75, 3.35, 5.3));
  }),
  Call: clip('Rattle its wings', 'voice', 1.6, false, (p, t) => {
    const k = hold(t, 0.05, 0.25, 1.25, 1.5), r = hold(t, 0.22, 0.28, 0.56, 0.62) + hold(t, 0.7, 0.75, 1.18, 1.26);
    p.up += 8 * k;
    p.y += 0.1 * k + 0.012 * r * wave(t * 14);
    fan(p, { open: 0.35 * k, fore: 0.3 * k + 0.26 * r * wave(t * 14), hind: 0.2 * k - 0.24 * r * wave(t * 14 + 0.2), back: -10 * k });
    tail(p, { up: 10 * k + 2 * r * wave(t * 7) });
    feel(p, { up: 12 * k, wave: 6 * r, at: t * 7 });
    jaws(p, 0.5 * r);
    gaze(p, { up: 10 * k });
    p.blink(0.5 * r);
  }, { marks: { call: 0.25 } }),
  Threaten: clip('Raise its tail', 'fight', 2.4, true, (p, t, u) => {
    p.up += 13;
    p.y += 0.16;
    p.left += 7 * wave(u);
    fan(p, { open: 1, fore: 0.95 + 0.1 * wave(t * 7.5), hind: 0.6 + 0.1 * wave(t * 7.5 + 0.3), back: -6 });
    tail(p, { up: 12, curl: 78 + 9 * wave(u * 3) });
    for (const [s, d] of [['L', 0], ['R', 0.5]] as const) point(p, s + 1, 1, { way: 52, up: 24 + 10 * wave(u * 2 + d), far: 0.86 });
    jaws(p, 0.8);
    gaze(p, { up: -6, tilt: 12 * wave(u + 0.1) });
    feel(p, { up: 12, out: 8 });
    p.blink(0.2);
  }),
  OpenWings: clip('Try its wings', 'tricks', 2.4, false, (p, t) => {
    const w = hold(t, 0.1, 0.5, 1.8, 2.3), b = hold(t, 0.5, 0.7, 1.5, 1.7);
    fan(p, { open: w, fore: lerp(-0.1, 0.15, w) + 0.55 * b * wave(t * 5), hind: lerp(-0.06, 0.1, w) + 0.55 * b * wave(t * 5 + 0.36), back: -7 * (1 - w) });
    p.up += 5 * w;
    p.y += 0.12 * w;
    tail(p, { up: 6 * w });
    gaze(p, { left: 22 * hold(t, 0.6, 0.75, 1.0, 1.1) - 22 * hold(t, 1.1, 1.2, 1.5, 1.6) });
    p.blink(blinks(t, 0.5, 1.9));
  }),
  TakeOff: clip('Take off', 'air', 1.1, false, (p, t, _u, a) => {
    // straight up, all at once: it has no run to take
    const c = hold(t, 0.12, 0.4, 0.44, 0.54), k = ramp(t, 0.5, 0.9);
    beat(p, t - 1.1, { much: ramp(t, 0.2, 0.42), open: ramp(t, 0.02, 0.3), back: -7 * (1 - ramp(t, 0.02, 0.3)) });
    p.y += -0.36 * c + 0.9 * k;
    p.up += 9 * hold(t, 0.44, 0.6, 0.7, 1.05);
    aloft(p, a, k);
    tail(p, { up: 5 * c - 8 * hold(t, 0.5, 0.6, 0.7, 1) });
    p.blink(blinks(t, 0.3));
  }, { into: 'Fly', marks: { leave: 0.5 }, tempo: false }),
  Fly: clip('Fly', 'air', 1, true, (p, t, u, a) => {
    const b = beat(p, t);
    aloft(p, a, 1, { up: -4, bank: 5 * wave(u + 0.25) });
    basket(p, 1);
    p.y += 0.9 + 0.07 * wave(u) - 0.03 * b;
    p.x += 0.07 * wave(u + 0.25);
    tail(p, { up: 2 + 2 * wave(u + 0.4), left: 5 * wave(u + 0.1) });
    gaze(p, { up: 5, tilt: 5 * wave(u + 0.5) });
    p.blink(blinks(t, 0.6));
  }, { speed: 14, tempo: false }),
  Hover: clip('Stand in the air', 'air', 2, true, (p, t, u, a) => {
    const b = beat(p, t, { roll: -12 });
    aloft(p, a, 1, { up: 5, bank: 2.5 * wave(u + 0.25) });
    basket(p, 1);
    p.y += 0.9 + 0.09 * wave(u) - 0.03 * b;
    p.x += 0.07 * wave(u + 0.25);
    tail(p, { up: 3 + 2 * wave(u + 0.3), left: 3 * wave(u) });
    gaze(p, { left: 26 * hold(t, 0.3, 0.38, 0.8, 0.88) - 26 * hold(t, 1.1, 1.18, 1.7, 1.78), tilt: 12 * wave(u) });
    p.blink(blinks(t, 0.33, 1.13));
  }, { tempo: false }),
  Land: clip('Land', 'air', 1.2, false, (p, t, _u, a) => {
    const k = 1 - ramp(t, 0.12, 0.52), hit = hold(t, 0.44, 0.55, 0.58, 0.85), on = 1 - ramp(t, 0.5, 0.7), down = 1 - ramp(t, 0.6, 1.0);
    beat(p, t, { much: on - 0.1 * (1 - on), open: down, back: -7 * (1 - down) });
    p.y += 0.9 * k - 0.34 * hit;
    aloft(p, a, k, { up: 14 * hold(t, 0, 0.2, 0.3, 0.5) });
    tail(p, { up: 3 - 9 * hold(t, 0.1, 0.3, 0.44, 0.6) + 9 * hit });
    p.blink(blinks(t, 0.56));
  }, { into: 'Idle', marks: { touch: 0.5 }, tempo: false }),
  Dart: clip('Dart about', 'air', 4, true, (p, t, u, a) => {
    // it is here; it is there; nobody saw it go
    const at: V3[] = [[0, 0, 0], [0.85, 0.35, 0.6], [-0.75, -0.05, 0.25], [0.1, 0.55, -0.6], [0, 0, 0]], v = u * 4, i = Math.min(3, Math.floor(v)), f = v - i, e = smoothstep(0.62, 0.95, f), go = Math.sin(Math.PI * clamp((f - 0.62) / 0.33, 0, 1)), q = at[i].map((x, j) => lerp(x, at[i + 1][j], e)), dx = at[i + 1][0] - at[i][0], dz = at[i + 1][2] - at[i][2], wait = hold(f, 0.1, 0.14, 0.5, 0.56);
    beat(p, t, { roll: 16 * go * Math.sign(dz) - 6 });
    p.x += q[0] + 0.03 * wave(u * 6);
    p.y += 1.05 + q[1] + 0.04 * wave(u * 5);
    p.z += q[2];
    aloft(p, a, 1, { up: -16 * dz * go, bank: 20 * dx * go });
    basket(p, 1);
    p.left += 16 * dx * go;
    tail(p, { up: 3 - 10 * go, left: -14 * dx * go });
    // (it looks where it goes before it goes there)
    gaze(p, { left: 34 * Math.sign(dx) * wait * (1 - go), tilt: 14 * Math.sign(dx) * wait });
    p.blink(blinks(t, 0.52, 1.52, 2.52, 3.52));
  }, { tempo: false }),
  HoverTurn: clip('Turn on the spot in the air', 'air', 4, true, (p, t, u, a) => {
    // round in four quarters, each one gone through and stopped like the hand of a clock
    const v = u * 4, i = Math.floor(v), f = v - i, e = smoothstep(0.5, 0.86, f), go = Math.sin(Math.PI * clamp((f - 0.5) / 0.36, 0, 1));
    beat(p, t, { roll: -9 });
    p.left += 90 * (i + e);
    p.y += 0.95 + 0.07 * wave(u * 4) + 0.1 * go;
    aloft(p, a, 1, { up: 5, bank: -13 * go });
    basket(p, 1);
    tail(p, { up: 3, left: -26 * go + 8 * hold(f, 0.84, 0.92, 0.94, 1) * (1 - go) });
    gaze(p, { left: 44 * hold(f, 0.26, 0.34, 0.5, 0.84), up: 4 });
    p.blink(blinks(t, 0.3, 1.3, 2.3, 3.3));
  }, { tempo: false }),
  Snatch: clip('Snatch a midge', 'fight', 2.8, false, (p, t, _u, a) => {
    // it hangs and marks it; legs thrown out like a basket; home, and it is eaten on the wing
    const up = ramp(t, 0, 0.3), m = hold(t, 0.45, 0.8, 0.86, 0.98), g = hold(t, 0.84, 1.04, 1.12, 1.5), eat = hold(t, 1.3, 1.5, 2.3, 2.7);
    beat(p, t, { roll: 14 * g - 10 * m });
    if (p.skel.has('Midge')) { show(p, 'Midge', lerp(GROW, 1, ramp(t, 1.06, 1.12))); p.turn('Midge', 4 * wave(t * 2.1), 6 * wave(t * 1.3 + 0.2), 14 * wave(t * 3)); }
    p.y += 0.9 + 0.05 * wave(t) + 0.34 * g - 0.06 * m;
    p.z += -0.24 * m + 0.85 * g;
    aloft(p, a, 1, { up: -8 * m + 20 * g });
    basket(p, 1, hold(t, 0.8, 0.92, 1.0, 1.1));
    tail(p, { up: 3 + 8 * m - 13 * g, curl: -12 * eat });
    p.head({ up: 9 * m + 5 * g - 13 * eat + 4 * eat * wave(t * 4) });
    jaws(p, eat * (0.45 + 0.45 * wave(t * 6)));
    p.blink(Math.max(blinks(t, 0.4), 0.7 * hold(t, 1.4, 1.55, 2.2, 2.45)));
    void up;
  }, { marks: { bite: 1.06 }, tempo: false }),
  DipTail: clip('Dip its tail', 'air', 3, true, (p, t, u, a) => {
    // egg after egg, each on a pond of its own
    const v = (u * 2) % 1, d = hold(v, 0.24, 0.46, 0.5, 0.72), lift = hold(v, 0.68, 0.82, 0.86, 1);
    beat(p, t, { roll: -10 });
    p.y += 0.98 - 0.42 * d + 0.12 * lift;
    p.z += 0.1 * wave(u);
    aloft(p, a, 1, { up: 6 + 16 * d });
    basket(p, 1);
    tail(p, { up: 4 - 10 * d, curl: -44 * d + 18 * lift });
    gaze(p, { up: -14 * d + 6, left: 18 * hold(v, 0.02, 0.1, 0.18, 0.24) * (u < 0.5 ? 1 : -1) });
    p.blink(0.45 * d);
  }, { tempo: false }),
  Perch: clip('On the tip of a reed', 'stand', 4, true, (p, t, u, a) => {
    // the reed nods, and it nods with it; its wings go forward a notch at a time
    const sway = wave(u), n = 0.5 * hold(t, 0.9, 0.98, 3.3, 3.5) + 0.5 * hold(t, 1.4, 1.48, 3.3, 3.5);
    p.y += 1.15 + 0.03 * wave(u * 2);
    p.up += 26 + 3 * wave(u + 0.1);
    p.x += 0.16 * sway;
    p.roll -= 5 * wave(u + 0.04);
    rest(p, 0.3 + 0.7 * n, 0.04 * wave(u * 3));
    const y = p.skel.at[0].y;
    for (const [s, d] of [['L', 0], ['R', 0.012]] as const) { bring(p, s + 1, 1, [0.004, y - 0.055 - d, 0.15]); bring(p, s + 2, 1, [0.004, y - 0.125 - d, 0.115]); bring(p, s + 3, 1, [0.004, y - 0.2 - d, 0.085]); }
    tail(p, { up: 8 + 5 * n, left: 4 * wave(u + 0.2) });
    gaze(p, { left: 34 * hold(t, 0.4, 0.5, 1.2, 1.3) - 34 * hold(t, 2.2, 2.3, 3.0, 3.1), tilt: 24 * hold(t, 0.6, 0.7, 1.1, 1.2) - 24 * hold(t, 2.5, 2.6, 2.9, 3), up: -10 });
    p.blink(blinks(t, 0.44, 2.24, 3.4));
    plant(p, a, 'Reed', GROW);
  }),
  Handstand: clip('Stand on its hands in the sun', 'tricks', 5, true, (p, t, u) => {
    // on a hot noon it points its tail at the sun, to be as little in it as can be
    const w = wave(u), w2 = wave(u * 2 + 0.1);
    p.up -= 15 + 1.5 * w2;
    p.y += 0.1 + 0.02 * w2;
    p.x += 0.05 * w;
    fan(p, shuts(p) ? { open: 0.12 } : { open: 0, fore: -0.42, hind: -0.32, back: -24 });
    tail(p, { up: 24 + 2 * w2, curl: 64 + 5 * w2, left: 7 * w });
    p.head({ up: 24, left: 18 * hold(t, 1.2, 1.35, 2.2, 2.35) - 14 * hold(t, 3.2, 3.35, 4.2, 4.35), tilt: 10 * w });
    feel(p, { up: 8, wave: 4, at: u * 3 });
    p.blink(Math.max(0.35, blinks(t, 1.3, 3.3, 4.6)));
  }),
};
/** On its back: its wings swept back out of the way while it goes over, and flat on the ground under it then. */
const DOWN: Record<string, (p: APose, t: number, u: number, name: string) => void> = {
  Die: (p, t) => { const k = hold(t, 0.1, 0.35, 0.9, 1.35); fan(p, { open: 0, fore: -0.1 - 0.07 * ramp(t, 0.3, 1.2) + 0.3 * k, hind: -0.09 * ramp(t, 0.3, 1.2) + 0.2 * k, back: shuts(p) ? 0 : 66 * k + 12 * ramp(t, 0.9, 1.35) }); p.y += 0.12 * hold(t, 0.3, 0.6, 0.7, 1.05); },
  Dead: (p) => fan(p, { open: 0, fore: -0.17, hind: -0.09, back: shuts(p) ? 0 : 12 }),
  Sleep: (p, _t, u) => rest(p, 1.4, 0.02 * wave(u)),
  FallAsleep: (p, t) => rest(p, 0.6 + 0.8 * ramp(t, 0.6, 2)),
  // (its hind body is long: bent up, or it would lift the rest of it off its feet)
  SitDown: (p, t) => { const k = ramp(t, 0.05, 0.6); rest(p); tail(p, { up: 9 * k, curl: 20 * k }); },
  Sit: (p, _t, u) => { rest(p, 0, 0.02 * wave(u)); tail(p, { up: 9, curl: 20 }); },
  StandUp: (p, t) => { const k = 1 - ramp(t, 0.1, 0.7); rest(p); tail(p, { up: 9 * k, curl: 20 * k }); },
  Lie: (p, _t, u) => rest(p, 0.6, 0.03 * wave(u)),
  LieDown: (p, t) => rest(p, 0.6 * ramp(t, 0.2, 0.9)),
  GetUp: (p, t) => rest(p, 0.6 * (1 - ramp(t, 0.2, 0.9))),
  Scared: (p, _t, u) => rest(p, 1.1, 0.05 * wave(u * 14)),
  // (its first legs are short)
  Stretch: (p, t) => { const k = hold(t, 0.1, 0.8, 1.25, 1.8); rest(p, 0.9 * k); p.shift('F', { ahead: -0.34 * k }); },
  Happy: (p, _t, u) => fan(p, { open: 0.5, fore: 0.35 + 0.4 * wave(u * 4), hind: 0.2 + 0.4 * wave(u * 4 + 0.35), back: -6 }),
  Run: (p, t) => fan(p, { open: 0.35, fore: 0.25 + 0.14 * wave(t * 9), hind: 0.2 + 0.14 * wave(t * 9 + 0.35), back: 10 }),
  Jump: (p, t) => { const k = hold(t, 0.25, 0.4, 0.8, 1.05); fan(p, { open: k, fore: k * (0.3 + 0.7 * wave(t * 6)) - 0.1 * (1 - k), hind: k * (0.3 + 0.7 * wave(t * 6 + 0.35)), back: -7 * (1 - k) }); },
  Attack: (p, t) => { const k = hold(t, 0.05, 0.25, 0.7, 1); fan(p, { open: k, fore: 0.8 * k - 0.1, hind: 0.5 * k - 0.06, back: -7 - 10 * k }); },
  Hurt: (p, t) => rest(p, 0.8 * hold(t, 0, 0.06, 0.2, 0.6)),
  ShakeOff: (p, t) => rest(p, 0, 0.22 * hold(t, 0.1, 0.3, 0.9, 1.2) * wave(t * 9)),
};
const held = over((p, t, u, a, name) => {
  const d = DOWN[name];
  if (d) d(p, t, u, name);
  else rest(p, 0, 0.02 * wave(u));
  void a;
});

// ---- the drawing on it -------------------------------------------------------------------------------------------------------------------------
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const w = wingTint(p.on);
  if (w) {
    p.set(c[w.name] ?? c.band).tone(w.tone);
    if (w.name === 'band') p.mix(c.bandlight, 0.5 * edge(cloud(p.x, p.y, p.z, 0.1, t.seed), 0.45, 0.2));
    return;
  }
  const l = legOf(p), { y, line } = plan(t), n = noise(p.x, p.y, p.z, 0.04, t.seed), pat = t.pattern, skin = !p.on;
  if (l && skin) p.set(c.legs).mix(c.dark, 0.35 * joints(p, 0.05)).mix(c.leglight, l.piece === 'femur' ? 0.8 * (1 - edge(p.s, 0.55, 0.1)) : 0);
  else if (p.part === 'belly') {
    const v = clamp((line[0][1] - p.z) / (line[0][1] - line[RINGS][1]), 0, 0.999), g = v * RINGS, i = Math.floor(g), f = g - i, top = p.ny, side = Math.abs(p.nx), seam = 1 - edge(Math.min(f, 1 - f), 0.05, 0.03);
    p.set(c.belly).mix(c.light, 0.35 * edge(-top, 0.3, 0.3));
    if (pat === 'line') p.mix(c.dark, 0.95 * edge(top, 0.93 - 0.22 * f * f - 0.32 * edge(f, 0.8, 0.05), 0.05)).mix(c.dark, 0.9 * (1 - edge(f, 0.06, 0.03)) * edge(top, 0.1, 0.1)).mix(c.dark, 0.9 * (1 - edge(Math.abs(f - 0.45), 0.035, 0.02)) * edge(top, 0.55, 0.06) * (i > 0 ? 1 : 0));
    else if (pat === 'rings') p.set(c.dark).mix(c.ring, edge(f, 0.24, 0.04) * (1 - edge(f, i % 2 ? 0.46 : 0.6, 0.04)) * (1 - 0.95 * (1 - edge(Math.abs(p.nx), 0.09, 0.03)) * edge(top, 0, 0.1))).mix(c.ring, 0.9 * edge(f, 0.88, 0.03));
    else if (pat === 'spots') p.set(c.dark).mix(c.ring, (i < 6 ? (1 - edge(Math.abs(p.nx), 0.2 - 0.17 * f, 0.04)) * edge(top, 0, 0.1) * (1 - edge(f, 0.8, 0.05)) : 0)).mix(c.ring, edge(-top, i > 4 ? -0.62 : 0.2, 0.08) * edge(f, 0.12, 0.04) * (1 - edge(f, 0.86, 0.04)));
    else if (pat === 'bloom') p.mix(c.dark, 0.9 * edge(v, 0.76, 0.06)).mix(c.dark, 0.85 * (1 - edge(v, 0.07, 0.03))).mix(c.ring, i > 0 && i < 7 ? (1 - edge(Math.hypot((f - 0.45) * 1.1, (side - 0.95) * 1.5), 0.3, 0.05)) : 0).mix(c.dark, 0.4 * seam);
    else if (pat === 'banded') p.mix(c.dark, 0.92 * edge(f, i > 4 ? 0.12 : 0.74 - 0.1 * i * (top > 0 ? 1 : 0.4), 0.05) * (i > 5 && i < 7 ? 0 : 1)).mix(c.dark, i === 6 ? 0.92 * edge(f, 0.86, 0.04) : 0).mix(c.dark, i === 5 ? 0.8 : 0);
    else if (pat === 'metal') p.mix(c.sheen, 0.8 * edge(top + 0.35 * (n - 0.5), 0.35, 0.35)).mix(c.dark, 0.55 * seam);
    else p.mix(c.dark, 0.6 * seam * edge(top, -0.2, 0.2)).mix(c.dark, i > 5 ? 0.9 * (1 - edge(Math.abs(p.nx), 0.24, 0.05)) * edge(top, 0, 0.1) : 0).mix(c.light, 0.45 * (1 - edge(Math.abs(side - 0.86), 0.09, 0.04)));
  } else if (p.part === 'head' || p.part === 'face') p.set(p.part === 'face' ? c.face : c.head).mix(c.dark, p.part === 'face' ? 0.5 * edge(p.ny, 0.72, 0.08) : 0);
  else if (p.part === 'jaw') p.set(c.face).mix(c.dark, 0.8 * edge(p.s, 0.5, 0.2));
  else {
    // the forebody: stripes that lean back with it, and two up its front
    const q = p.z - (p.y - y) * 0.62, ax = Math.abs(p.x), on = edge(Math.abs(p.nx), 0.3, 0.12), S = (at: number, wide: number) => (1 - edge(Math.abs(q - at), wide, 0.006)) * on;
    p.set(c.chest);
    if (pat === 'metal') p.mix(c.sheen, 0.8 * edge(p.ny + 0.3 * (n - 0.5), 0.35, 0.3)).mix(c.dark, 0.6 * S(-0.005, 0.004));
    else p.mix(c.side, S(0.03, 0.013)).mix(c.side, S(-0.045, 0.016)).mix(c.dark, 0.85 * Math.max(S(0.05, 0.005), S(0.01, 0.005), S(-0.024, 0.004))).mix(c.side, 0.9 * (1 - edge(Math.abs(ax - 0.026), 0.008, 0.004)) * edge(p.nz * 0.7 + p.ny * 0.6, 0.45, 0.1) * edge(p.z, 0.055, 0.01)).mix(c.light, 0.3 * edge(-p.ny, 0.4, 0.3));
  }
  // (what shuts over an eye is of the eye's own colour: from above there is nothing else of it to see)
  if (p.on === 'lid') p.set(c.sclera).mix(c.head, 0.15).tone(0.98);
  p.on ||= 'skin';
  p.tone(0.95 + 0.1 * n);
  if (p.on === 'skin') p.mix([1, 1, 1], (pat === 'metal' ? 0.8 : 0.5) * gloss(p, l ? 11 : 12, undefined, 0.3));
}

// ---- parts -------------------------------------------------------------------------------------------------------------------------------------
const WEAR: WearDef[] = [
  {
    id: 'dragonfly-saddle',
    label: 'Saddle',
    about: 'Hand sewn, with stirrups for somebody two inches high. Nobody has asked who.',
    slot: 'back',
    channels: { leather: { kind: 'leather', color: '#9a552c' }, dark: { kind: 'leather', color: '#6a3820' }, cloth: { kind: 'cloth', color: '#b8343c' }, hem: { kind: 'cloth', color: '#f0cf72' }, metal: { kind: 'metal', color: '#c8cdd2' }, stitch: { kind: 'cloth', color: '#f3dfb2' } },
    build(k) {
      const a = k.need('saddle'), { P, d, s, r } = frame(k, 'saddle', clamp(a.r, 0.045, 0.085) * 0.92, { up: 0.03 }), M = basis(d(1, 0, 0), d(0, 1, 0), d(0, 0, 1), P(0, 0, 0)), warp = (drape: number, dip: number, thick: number) => (q: { x: number; y: number; z: number }) => { q.y = q.y * thick - drape * q.x * q.x + dip * q.z * q.z * (q.z < 0 ? 1.35 : 1); };
      const sheet = (ch: string, w: number, l: number, drape: number, dip: number, thick: number, up: number) => ball(k.sink(ch), M.clone().multiply(new Matrix4().makeTranslation(0, up * r, 0)).multiply(new Matrix4().makeScale(w * r, r, l * r)), s, { rows: 16, cols: 30, warp: warp(drape, dip, thick) }), rim = (w: number, l: number, drape: number, dip: number, up: number, n = 40) => hoop(n, (g) => { const x = Math.sin(g), z = Math.cos(g); return P(x * w, up - drape * x * x + dip * z * z * (z < 0 ? 1.35 : 1), z * l); });
      sheet('cloth', 1.12, 1.16, 0.82, 0.03, 0.05, 0.04);
      k.cord('hem', rim(1.12, 1.16, 0.82, 0.03, 0.04), r * 0.055, s, { closed: true, caps: false, cols: 6 });
      sheet('leather', 0.74, 0.92, 0.42, 0.34, 0.13, 0.14);
      k.cord('dark', rim(0.75, 0.93, 0.42, 0.34, 0.14), r * 0.05, s, { closed: true, caps: false, cols: 6 });
      k.cord('stitch', rim(0.6, 0.76, 0.42, 0.34, 0.255, 34), r * 0.016, s, { closed: true, caps: false, cols: 4 });
      // the horn in front, flaps, stirrups
      k.cord('dark', [P(0, 0.4, 0.8), P(0, 0.62, 0.9), P(0, 0.74, 1.0)], r * 0.09, s, { cols: 8 });
      k.bead('leather', P(0, 0.8, 1.03), [r * 0.17, r * 0.08, r * 0.17], s, { rows: 6, cols: 12 });
      for (const g of [1, -1]) {
        const z = 0.24;
        k.cord('dark', [P(0.55 * g, 0.13, z), P(1.02 * g, -0.36, z), P(1.24 * g, -0.9, z), P(1.28 * g, -1.28, z)], [r * 0.025, r * 0.085], s, { cols: 6, up: d(g, 0.4, 0) });
        const c = (x: number, y: number) => P(1.28 * g, -1.52 + y, z + x);
        k.cord('metal', [c(0, 0.26), c(0.17, 0.08), c(0.21, -0.16), c(-0.21, -0.16), c(-0.17, 0.08)], r * 0.036, s, { closed: true, caps: false, cols: 6 });
        k.cord('metal', [c(-0.2, -0.16), c(0.2, -0.16)], [r * 0.03, r * 0.075], s, { cols: 6, up: d(0, 1, 0) });
        k.bead('metal', P(0.86 * g, -0.16, z), r * 0.05, s, { rows: 5, cols: 8 });
      }
      const g = k.need('girth'), ring = k.strap('dark', g.at, g.ahead, { wide: r * 0.24, thick: r * 0.06, round: true, skin: k.trunkAt });
      clasp(k, 'metal', ring[Math.round(ring.length * 0.27)], r * 0.28, new Vector3(0, -1, 0), k.on(g.bone));
    },
  },
  {
    id: 'dragonfly-lantern',
    label: 'Lantern on a rod',
    about: 'Paper and candlelight on a bent cane, always just ahead of it. It has never caught it up.',
    slot: 'body',
    for: ['dragonfly', 'bee', 'ant'],
    channels: { strap: { kind: 'leather', color: '#6d4327' }, cane: { kind: 'straw', color: '#c79a52' }, line: { kind: 'cloth', color: '#4a3a34' }, paper: { kind: 'glow', color: '#ffb84a' }, rib: { kind: 'straw', color: '#c4482f' }, cap: { kind: 'leather', color: '#3c2c30' }, silk: { kind: 'cloth', color: '#d8413a' }, brass: { kind: 'metal', color: '#d4a94a' } },
    build(k) {
      const g = k.need('girth'), h = k.need('hat'), e = k.need('mouth'), s = k.on(g.bone), r = clamp(g.r, 0.05, 0.085), ring = k.strap('strap', g.at, g.ahead, { wide: r * 0.3, thick: r * 0.08, round: true, skin: k.trunkAt }), n = ring.length, foot = ring[Math.round(n * 0.86)], c0 = foot.p;
      // a socket at its shoulder, and the cane over its head
      const tip = new Vector3(c0.x * 0.4, h.at.y + r * 1.75, e.at.z + r * 1.6), pts = [c0.clone().add(new Vector3(0, -r * 0.1, -r * 0.25)), c0.clone().lerp(tip, 0.3).add(new Vector3(-r * 0.35, r * 0.75, 0)), c0.clone().lerp(tip, 0.66).add(new Vector3(-r * 0.1, r * 0.85, 0)), tip], c = curve(pts);
      sweep(k.sink('cane'), Array.from({ length: 25 }, (_, i) => c(i / 24)), (f) => r * lerp(0.085, 0.04, f) * (1 + 0.28 * Math.max(0, Math.cos(f * TAU * 5)) ** 14), s, { cols: 7, caps: true });
      k.cord('strap', [c(0.0), c(0.1)], r * 0.14, s, { cols: 9 });
      for (const f of [0.015, 0.085]) k.cord('brass', hoop(12, (q) => { const t = c(f + 0.03).sub(c(Math.max(0, f - 0.01))).normalize(), x = new Vector3(0, 1, 0).cross(t).normalize(), y = new Vector3().crossVectors(t, x); return c(f).addScaledVector(x, Math.cos(q) * r * 0.15).addScaledVector(y, Math.sin(q) * r * 0.15); }), r * 0.026, s, { closed: true, caps: false, cols: 5 });
      clasp(k, 'brass', ring[Math.round(n * 0.16)], r * 0.3, new Vector3(0, -1, 0), s);
      // the lantern: ribs round a glow, a cap and a foot, a tassel
      const o = tip.clone().add(new Vector3(0, -r * 1.15, 0)), R = r * 0.62, P = (x: number, y: number, z: number) => o.clone().add(new Vector3(x * R, y * R, z * R)), W = (y: number) => Math.sqrt(Math.max(0, 1 - (y * 0.86) ** 2)) * (1 + 0.035 * Math.cos(y * 5 * TAU)), m = new Matrix4().setPosition(o);
      k.cord('line', [tip.clone().add(new Vector3(0, r * 0.03, -r * 0.05)), tip.clone().add(new Vector3(0, -r * 0.2, 0.0)), P(0, 1.18, 0)], r * 0.024, s, { cols: 5 });
      lathe(k.sink('paper'), Array.from({ length: 25 }, (_, i): [number, number] => { const y = lerp(-0.86, 0.86, i / 24); return [W(y) * R * 0.98, y * R]; }), m, s, { cols: 20 });
      for (const y of [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6]) k.cord('rib', hoop(20, (q) => P(Math.sin(q) * W(y) * 1.0, y, Math.cos(q) * W(y))), R * 0.028, s, { closed: true, caps: false, cols: 4 });
      for (const g2 of [1, -1]) { lathe(k.sink('cap'), ([[0, 1.02], [0.42, 1.0], [0.5, 0.92], [0.55, 0.78], [0.5, 0.72]] as [number, number][]).map(([q, y]): [number, number] => [q * R, y * R]), g2 > 0 ? m : m.clone().multiply(new Matrix4().makeRotationX(Math.PI)), s, { cols: 16 }); }
      k.cord('brass', hoop(10, (q) => P(0.09 * Math.cos(q), 1.1 + 0.09 * Math.sin(q), 0)), R * 0.03, s, { closed: true, caps: false, cols: 5 });
      k.bead('silk', P(0, -1.12, 0), R * 0.13, s, { rows: 6, cols: 8 });
      for (let i = 0; i < 8; i++) { const q = (i / 8) * TAU; k.cord('silk', [P(0.05 * Math.cos(q), -1.18, 0.05 * Math.sin(q)), P(0.12 * Math.cos(q), -1.45, 0.12 * Math.sin(q)), P(0.13 * Math.cos(q), -1.72, 0.13 * Math.sin(q))], R * 0.034, s, { cols: 4 }); }
    },
  },
  {
    id: 'dragonfly-banner',
    label: 'Banner',
    about: 'Towed behind it on two cords, the way small aeroplanes do on a beach. It says nothing. It says it very well.',
    slot: 'tail',
    for: ['dragonfly', 'bee', 'butterfly'],
    channels: { cloth: { kind: 'cloth', color: '#f6e8c4' }, stripe: { kind: 'cloth', color: '#e4573d' }, blue: { kind: 'cloth', color: '#3a8fb0' }, pole: { kind: 'straw', color: '#a8773f' }, cord: { kind: 'cloth', color: '#7a5a3c' }, knot: { kind: 'leather', color: '#6a4128' } },
    build(k) {
      const back = k.skel.roles.back, n = back.length, e = k.need('rear'), bone = back[Math.max(0, n - (n > 5 ? 2 : 1))], j = v3(k.j(bone)), way = e.at.clone().sub(j).normalize(), c = j.clone().lerp(e.at, 0.35), ring = k.ring(c, way, 14), r = ring.reduce((a, q) => a + q.p.distanceTo(c), 0) / 14, s = k.on(bone), w = clamp(r, 0.018, 0.05);
      const band = k.strap('knot', c, way, { wide: w * 0.7, thick: w * 0.16, round: true, skin: () => s }), top = band[0].p, D = new Vector3(0, 0.34, -1).normalize(), U = new Vector3(0, 1, 0.34).normalize(), X = new Vector3(1, 0, 0), L = 0.4, H = 0.075, o = top.clone().addScaledVector(D, 0.1).addScaledVector(U, 0.03);
      // `f` along it, `v` -1 to 1 up it, in the wind
      const q = (f: number, v: number, off = 0) => o.clone().addScaledVector(D, f * L).addScaledVector(U, v * H * (1 - 0.1 * f) + 0.012 * Math.sin(f * 7)).addScaledVector(X, 0.03 * f * Math.sin(f * 11 + v * 0.35) + off);
      k.cord('pole', [q(0, -1.16), q(0, 0), q(0, 1.16)], 0.0062, s, { cols: 7 });
      for (const g of [1, -1]) { k.bead('pole', q(0, 1.18 * g), 0.0105, s, { rows: 6, cols: 9 }); k.cord('cord', [top.clone().addScaledVector(U, 0.004), top.clone().lerp(q(0, 0.92 * g), 0.5).add(new Vector3(0, -0.006, 0)), q(0, 0.92 * g)], 0.0034, s, { cols: 5 }); }
      const N = 9, piece = (ch: string, a: number, b: number, v0: number, v1: number, off: number) => sweep(k.sink(ch), Array.from({ length: 6 }, (_, i) => q(lerp(a, b, i / 5), (v0 + v1) / 2, off)), (f) => [0.0026, ((v1 - v0) / 2) * H * (1 - 0.1 * lerp(a, b, f))], s, { cols: 6, caps: true, up: X });
      for (let i = 0; i < N; i++) piece(i % 2 ? 'stripe' : 'cloth', i / (N + 1), (i + 1) / (N + 1), -1, 1, 0);
      // a swallow's tail at its end, and a hem above and below
      for (const g of [1, -1]) k.spike('blue', [q(N / (N + 1) - 0.01, 0.5 * g), q(1, 0.56 * g), q(1.16, 0.8 * g)], 0.52 * H, s, { flat: 0.09, tip: 0.1, cols: 8, steps: 8, up: X });
      for (const g of [1, -1]) k.cord('blue', Array.from({ length: 16 }, (_, i) => q((i / 15) * (N / (N + 1)), g)), 0.0052, s, { cols: 5 });
      for (let i = 0; i < N; i += 2) for (const g of [1, -1]) k.bead('blue', q((i + 0.5) / (N + 1), 0, 0.0025 * g), [0.0022, 0.02, 0.0125], s, { rows: 6, cols: 10, turn: [-19, 0, 0] });
    },
  },
  {
    id: 'dragonfly-propeller',
    label: 'Cap with a propeller',
    about: 'It does not help. It does not have to.',
    slot: 'head',
    for: ['dragonfly', 'bee', 'butterfly', 'ant'],
    channels: { red: { kind: 'felt', color: '#d8433a' }, yellow: { kind: 'felt', color: '#f2c23e' }, blue: { kind: 'felt', color: '#3a78b8' }, band: { kind: 'knit', color: '#2f3f5c' }, stick: { kind: 'metal', color: '#c4c9ce' }, blade: { kind: 'plastic', color: '#f4efe2' }, tipc: { kind: 'plastic', color: '#d8433a' } },
    build(k) {
      const { P, d, m, s, r } = frame(k, 'hat', clamp(k.need('hat').r, 0.05, 0.095) * 0.92, { up: -0.2, ahead: -0.08, tilt: -6 }), n = 6;
      // six felt segments, a seam between each two and a button on top
      const dome = (a: number, q: number, off = 0): Vector3 => P(Math.sin(a) * Math.sin(q) * (0.98 + off), 0.1 + (0.86 + off) * Math.cos(q), Math.cos(a) * Math.sin(q) * (0.98 + off));
      for (let i = 0; i < n; i++) {
        const mid = ((i + 0.5) / n) * TAU, x = new Vector3().crossVectors(d(0, 1, 0), d(Math.sin(mid), 0, Math.cos(mid))).normalize();
        sweep(k.sink((['red', 'yellow', 'blue'] as const)[i % 3]), Array.from({ length: 9 }, (_, j) => dome(mid, lerp(0.02, 1.58, j / 8), -0.035)), (f) => [r * 0.05, r * 0.99 * Math.sin(Math.max(0.05, lerp(0.02, 1.58, f))) * Math.sin(Math.PI / n) * 1.04], s, { cols: 8, caps: true, up: d(Math.sin(mid), 0.4, Math.cos(mid)) });
        const a = (i / n) * TAU;
        k.cord('band', Array.from({ length: 8 }, (_, j) => dome(a, lerp(0.05, 1.56, j / 7), 0.0)), r * 0.022, s, { cols: 4 });
        void x;
      }
      lathe(k.sink('band'), ([[0.88, 0.16], [0.99, 0.17], [1.02, 0.07], [0.99, -0.04], [0.88, -0.05]] as [number, number][]).map(([q, y]): [number, number] => [q * r, y * r]), m, s, { cols: 26 });
      k.bead('band', P(0, 0.97, 0), [r * 0.13, r * 0.06, r * 0.13], s, { rows: 6, cols: 10 });
      k.cord('stick', [P(0, 0.95, 0), P(0, 1.36, 0)], r * 0.035, s, { cols: 6 });
      // two blades with a twist in them
      for (const g of [1, -1]) { const q = (u: number) => P(Math.cos(0.5) * u * g, 1.33, Math.sin(0.5) * u * g), up = d(-0.42 * Math.sin(0.5) * g, 1, 0.42 * Math.cos(0.5) * g); sweep(k.sink('blade'), [q(0.03), q(0.25), q(0.5), q(0.72)], (f) => [r * 0.022, r * lerp(0.06, 0.17, Math.sin(Math.PI * 0.55 * f))], s, { cols: 8, caps: true, up }); sweep(k.sink('tipc'), [q(0.7), q(0.84), q(0.96), q(1.0)], (f) => [r * 0.023, r * 0.17 * Math.sqrt(Math.max(0.02, 1 - f * f))], s, { cols: 8, caps: true, up }); }
      k.bead('tipc', P(0, 1.37, 0), [r * 0.075, r * 0.085, r * 0.075], s, { rows: 6, cols: 9 });
    },
  },
  {
    id: 'dragonfly-bells',
    label: 'Bells on its legs',
    about: 'So that the midges have a chance. It thinks this is fair.',
    slot: 'feet',
    for: ['dragonfly', 'bee', 'butterfly', 'ant'],
    channels: { band: { kind: 'cloth', color: '#7a3f94' }, bell: { kind: 'metal', color: '#e2b84a' }, slot: { kind: 'rubber', color: '#3a2a20' } },
    build(k) {
      crawlerOf(k.skel).joints.legs.forEach((_l, i) => k.sides((sg, side) => {
        const g = (v: Vector3) => new Vector3(v.x * sg, v.y, v.z), w = legWide(k, i, 1, 0.84), a = v3(k.j(`LeftTibia${i + 1}`)), z = v3(k.j(`LeftFoot${i + 1}`)).sub(a).normalize(), x = new Vector3(0, 0, 1).cross(z).normalize(), y = new Vector3().crossVectors(z, x), R = w.r + 0.0075, s = k.on(`${side}Tibia${i + 1}`), at = (q: number, u: number, o = 0) => w.at.clone().addScaledVector(x, Math.cos(q) * (R + o)).addScaledVector(y, Math.sin(q) * (R + o)).addScaledVector(z, u);
        k.cord('band', hoop(14, (q) => g(at(q, 0))), [0.0034, 0.0105], s, { closed: true, caps: false, cols: 6, up: g(z) });
        for (const u of [0.0115, -0.0115]) k.cord('band', hoop(14, (q) => g(at(q, u, 0.001))), 0.0032, s, { closed: true, caps: false, cols: 5 });
        for (let j = 0; j < 5; j++) { const q = (j / 5) * TAU + 0.3, o = at(q, 0.004, 0.0105), out = at(q, 0.004, 0.03).sub(o).normalize(), r = 0.0098; k.bead('bell', g(o), r, s, { rows: 7, cols: 10 }); k.cord('slot', [g(o.clone().addScaledVector(out, r * 0.86).addScaledVector(z, -r * 0.5)), g(o.clone().addScaledVector(out, r * 0.98)), g(o.clone().addScaledVector(out, r * 0.86).addScaledVector(z, r * 0.5))], r * 0.13, s, { cols: 4 }); }
      }));
    },
  },
];

const FOLD = { rest: 'folded', eyes: 'apart', belly: 'needle' };
registerSpecies({
  id: 'dragonfly',
  label: 'Dragonfly',
  about: 'Two pairs of wings that do not wait for each other, and a head that is almost all eye. It was here before the birds and has not seen a reason to change.',
  group: 'small',
  plan: 'crawler',
  scale: 0.15,
  lidShut: 100,
  sliders: {
    stout: { label: 'Forebody', min: 0.6, max: 1.5 }, fat: { label: 'Hind body, how thick', min: 0.6, max: 1.6 }, long: { label: 'Hind body, how long', min: 0.65, max: 1.4 }, head: { label: 'Head', min: 0.75, max: 1.4 }, eyes: { label: 'Eyes', min: 0.7, max: 1.25 }, wings: { label: 'Wings', min: 0.7, max: 1.3 }, broad: { label: 'Wings, how broad', min: 0.6, max: 1.6 }, legs: { label: 'Legs', min: 0.75, max: 1.4 }, fur: { label: 'Bristles', min: 0, max: 1.5 },
  },
  options: {
    rest: { label: 'At rest, its wings', values: ['spread', 'folded'] },
    eyes: { label: 'Its eyes', values: ['meet', 'apart'] },
    belly: { label: 'Hind body', values: ['thin', 'plump', 'flat', 'club', 'needle'] },
    wings: { label: 'On its wings', values: ['clear', 'amber', 'banded', 'dark', 'roots'] },
  },
  patterns: ['line', 'plain', 'rings', 'spots', 'bloom', 'banded', 'metal'],
  colors: { chest: '#6fa83e', side: '#a9d25c', belly: '#2f8fd0', ring: '#f0d23c', head: '#5a8a38', face: '#d6d84a', legs: '#2a2426', leglight: '#a86a38', eyes: '#2f6fb0', sclera: '#4fb0a0', light: '#bfe6f0', dark: '#1d1c24', sheen: '#2fb8a0', wing: '#e6f0f0', vein: '#3a3230', mark: '#4a2f1e', band: '#4a2c1c', bandlight: '#7a4a28', amber: '#f0b23c', feeler: '#1d1c24', bristle: '#c9b48a', midge: '#4a4650', reed: '#7a9a4a', reedtip: '#8a5a34' },
  breeds: {
    emperor: { label: 'Emperor dragonfly', about: 'The pond is his. He flies round the edge of it all day to make sure that it is still there.' },
    darter: { label: 'Ruddy darter', about: 'Red as a letterbox. It sits, it goes, it sits again in the very same place.', size: 0.72, body: { long: 0.72, stout: 0.95, wings: 0.86, legs: 1.08, fur: 0.6 }, options: { belly: 'plump', wings: 'roots' }, pattern: 'plain', colors: { chest: '#a8452c', side: '#d88a4a', belly: '#d8342a', head: '#8a3226', face: '#d8433a', legs: '#231c1e', leglight: '#4a2a22', eyes: '#8a2420', sclera: '#c9563c', light: '#f0906a', dark: '#2a1518', wing: '#f0ecdf', vein: '#6a3226', mark: '#a8342a' } },
    damselfly: { label: 'Azure damselfly', about: 'A pin with wings. It folds them neatly when it sits down, as it was brought up to.', size: 0.62, body: { long: 0.98, stout: 0.68, head: 0.86, wings: 0.92, broad: 0.86, legs: 0.95, fur: 0 }, options: FOLD, pattern: 'banded', colors: { chest: '#1f2430', side: '#5ab8ec', belly: '#4fb2ea', head: '#23303f', face: '#6fc4ee', legs: '#1f2028', leglight: '#6aa8c8', eyes: '#1f4a7a', sclera: '#5ab0e0', light: '#c6ecfa', dark: '#191a24', vein: '#3f4048', mark: '#23232c' } },
    demoiselle: { label: 'Demoiselle', about: 'Ink and bottle glass. It does not so much fly as let itself be seen at different places along the stream.', size: 0.78, body: { long: 0.94, stout: 0.76, head: 0.86, wings: 1.02, broad: 1.6, legs: 1.15, fur: 0.3 }, options: { ...FOLD, wings: 'dark' }, pattern: 'metal', colors: { chest: '#17607a', side: '#2a9a90', belly: '#1a5a8a', sheen: '#2fc09a', head: '#17607a', face: '#2f9a86', legs: '#17181f', leglight: '#2a2a34', eyes: '#3a1f22', sclera: '#7a3a34', light: '#8fe0d0', dark: '#0f1a26', band: '#1c2f63', bandlight: '#2f63a8', vein: '#131c38', mark: '#1c2f63' } },
    chaser: { label: 'Broad-bodied chaser', about: 'Wide, flat and powder blue. It chases whatever comes over the water, and then looks what it was.', size: 0.92, body: { long: 0.72, stout: 1.22, wings: 0.94, broad: 1.12, fur: 1.2 }, options: { belly: 'flat', wings: 'roots' }, pattern: 'bloom', colors: { chest: '#6a4a30', side: '#d8c088', belly: '#8fbfe0', ring: '#f0cf4a', head: '#4a3426', face: '#8a6a3a', legs: '#241d1c', leglight: '#5a3a26', eyes: '#3a2a24', sclera: '#7a5638', light: '#dceef8', dark: '#2a2226', bristle: '#d9b888', mark: '#2a1d18', band: '#4a2a1a', vein: '#4a3428' } },
    golden: { label: 'Golden-ringed dragonfly', about: 'Black with gold rings, and longer than your finger. It goes up the stream and down the stream, and one keeps to one\'s own side.', size: 1.16, body: { long: 1.24, stout: 1.1, fat: 1.06, wings: 1.06, fur: 0.8 }, pattern: 'rings', colors: { chest: '#1f1c22', side: '#f0c93a', belly: '#1f1c22', ring: '#f2c832', head: '#23201f', face: '#f0d45a', legs: '#1a181c', leglight: '#2a2428', eyes: '#2f7a4a', sclera: '#5fc06a', light: '#f5e08a', dark: '#18161c', mark: '#23191a', bristle: '#a89a6a' } },
    clubtail: { label: 'Clubtail', about: 'It carries a club about behind it and has never been seen to use it.', size: 0.84, body: { long: 0.95, stout: 1.02, wings: 0.92, fur: 0.5 }, options: { eyes: 'apart', belly: 'club' }, pattern: 'spots', colors: { chest: '#c9c93a', side: '#f0ea6a', belly: '#221f24', ring: '#f0e04a', head: '#a8b03a', face: '#e6e06a', legs: '#201d20', leglight: '#c9b83a', eyes: '#2f5f8a', sclera: '#7ab0c0', light: '#f7f2b0', dark: '#201d24' } },
    skimmer: { label: 'Pied skimmer', about: 'Black and white, wings and all. When it comes over the reeds the whole pond thinks of flags.', size: 0.9, body: { long: 0.78, stout: 1.08, wings: 1.08, broad: 1.22, fur: 0.4 }, options: { belly: 'plump', wings: 'banded' }, pattern: 'plain', colors: { chest: '#5f5a66', side: '#cfd0dc', belly: '#e9ecf4', head: '#3a3640', face: '#4a4652', legs: '#1f1d24', leglight: '#33303a', eyes: '#2a2430', sclera: '#5a4a5c', light: '#ffffff', dark: '#26232c', band: '#2a2024', bandlight: '#4a3a3c', vein: '#33292c', mark: '#201a1e' } },
    giant: { label: 'Giant of the coal forests', about: 'Three hundred million years ago it was as big as a crow, and there were no crows.', size: 4.2, body: { long: 1.12, stout: 1.4, fat: 1.35, head: 0.98, eyes: 0.88, wings: 1.2, broad: 1.02, legs: 1.36, fur: 1.5 }, options: { eyes: 'meet', wings: 'amber' }, pattern: 'rings', colors: { chest: '#7a4a2a', side: '#d8a050', belly: '#5a3422', ring: '#d9913a', head: '#5a3622', face: '#c98a3a', legs: '#3a2418', leglight: '#a8682e', eyes: '#c9501e', sclera: '#8a3a1c', light: '#f0c888', dark: '#3a2218', wing: '#f3dfae', amber: '#d98a2a', vein: '#4a2a18', mark: '#5a2f18', bristle: '#c98f4a' } },
  },
  skeleton(t) {
    const J = onLegs(bones(t), plan(t).b('legs')), up = J.body[0], shut = folded(t), beats: [number, number][] = [[42, 30], [38, 30]], s = crawler(J, { head: 1, jaw: [0, 34, 0], low: 0.86, rate: 7, air: 0, fidget: 0.8, wings: [0, 1].map((i) => ({ open: (shut ? [0, i ? -80 : -88, -84] : [0, 0, 0]) as V3, beat: beats[i] })) });
    return s.bone('Reed', 'Tow', [0, up, 0]).bone('Midge', 'Tow', [0, up, 0.02]);
  },
  flesh(k) {
    const f = k.flesh, t = k.traits, { h, stout, line, belly, apart, y } = plan(t), H = k.local('Head', h), up = k.j('Body')[1] - y, B = k.local('Body'), r = stout, w = Math.sqrt(stout), L = line.map(([u, z]): V3 => [0, u + up, z]), o = (x: number, u: number, z: number): V3 => H(x, u + 0.006 / h, z + 0.6), n = Array.from({ length: RINGS }, (_, i) => `Abdomen${i ? i + 1 : ''}`);
    f.cell = 0.0112;
    // a deep box that leans back, the wings on top of the back of it
    f.tube({ part: 'chest', bones: ['Body'], k: 0.016, cap: 0.75, e: 2.3, keys: [{ p: B(0, -0.012, 0.118 * (0.75 + 0.25 * r)), r: [0.05 * r, 0.052 * r] }, { p: B(0, 0.002, 0.066), r: [0.066 * r, 0.079 * r] }, { p: B(0, 0.01, 0.0), r: [0.066 * r, 0.086 * r] }, { p: B(0, 0.008, -0.062), r: [0.057 * r, 0.071 * r] }, { p: B(0, 0.0, -0.115), r: [0.042 * w, 0.046 * w] }] });
    for (const z of [0.05, 0.008, -0.036]) for (const g of [1, -1]) f.crease([[g * 0.05 * r, B(0, -0.06 * r, 0)[1], z - 0.034], [g * 0.072 * r, B(0, 0, 0)[1], z], [g * 0.055 * r, B(0, 0.06 * r, 0)[1], z + 0.034]], 0.007, 0.008, 'chest');
    f.crease([B(0, 0.075 * r, 0.075), B(0, 0.04 * r, 0.11), B(0, -0.01, 0.135 * w)], 0.007, 0.007, 'chest');
    f.tube({ part: 'belly', bones: n, k: 0.012, cap: 0.7, keys: L.map((p, i) => ({ p, r: [thick(k, belly[i][0]), thick(k, belly[i][1])] as [number, number] })) });
    grooves(k, 'belly', Array.from({ length: RINGS }, (_, i) => { const [bw, bh] = belly[i]; return { y: L[i][1], z: L[i][2] - 0.002, w: bw * 1.08, up: bh * 1.06, down: bh * 1.06 }; }), 0.008, 0.0062);
    if (t.options.belly === 'flat') for (const g of [1, -1]) f.crease(L.slice(1, 8).map(([, u, z], i): V3 => [g * belly[i + 1][0] * 0.62, u + belly[i + 1][1] * 0.8, z]), 0.008, 0.006, 'belly');
    // the head: a cup that holds the eyes, and a face of plates under them
    f.tube({ part: 'chest', bones: ['Body', 'Head'], k: 0.012, keys: [{ p: B(0, 0.0, 0.1 * w), r: h * 0.36 }, { p: o(0, 0, -0.5), r: h * 0.32 }] });
    f.ball({ part: 'head', bone: 'Head', at: o(0, 0.12, -0.16), r: [h * (apart ? 0.92 : 0.8), h * (apart ? 0.46 : 0.66), h * 0.5], k: 0.012 });
    f.ball({ part: 'face', bone: 'Head', at: o(0, 0.06, 0.56), r: [h * 0.42, h * 0.36, h * 0.34], k: 0.012 });
    f.ball({ part: 'face', bone: 'Head', at: o(0, -0.34, 0.42), r: [h * 0.56, h * 0.36, h * 0.44], k: 0.014 });
    f.ball({ part: 'face', bone: 'Head', at: o(0, -0.66, 0.18), r: [h * 0.5, h * 0.24, h * 0.42], k: 0.014 });
    f.crease([o(-0.52, -0.2, 0.62), o(0, -0.16, 0.98), o(0.52, -0.2, 0.62)], 0.006, 0.0062, 'face');
    f.crease([o(-0.5, -0.5, 0.56), o(0, -0.5, 0.92), o(0.5, -0.5, 0.56)], 0.006, 0.0062, 'face');
    f.both(() => f.limb('jaw', 0.005, () => f.tube({ part: 'jaw', bones: ['LeftJaw'], k: 0.005, keys: [{ p: o(0.3, -0.6, 0.46), r: h * 0.15 }, { p: o(0.05, -0.82, 0.72), r: thick(k, h * 0.07) }] })));
    legs(k, () => ({ ...LEGS.insect, r: 0.0142 * w, coxa: 1.5 }));
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] && y > 0.12 ? 1.4 : 1),
  fur: null,
  paint,
  channels: { eyeWhite: { kind: 'eye', color: 'sclera' }, feeler: { kind: 'plastic', color: 'feeler' }, glass: { kind: 'glass', color: 'wing', opacity: 0.32 }, tinted: { kind: 'glass', color: 'amber', opacity: 0.62 }, vein: { kind: 'leather', color: 'vein', ink: false }, thorn: { kind: 'plastic', color: 'dark' }, bristle: { kind: 'hair', color: 'bristle', ink: false }, bead: { kind: 'plastic', color: 'face' }, reed: { kind: 'leather', color: 'reed' }, reedtip: { kind: 'felt', color: 'reedtip' }, midge: { kind: 'plastic', color: 'midge' }, haze: { kind: 'glass', color: '#e4eef2', opacity: 0.5 } },
  parts(k) {
    const t = k.traits, { h, eyeR, b, stout, hy, hz, apart, line, belly, y } = plan(t), J = crawlerOf(k.skel).joints, up = k.j('Body')[1] - y, w = Math.sqrt(stout), kind = k.opt('wings'), dir: V3 = apart ? [0.7, 0.14, 0.74] : [0.6, 0.12, 0.8], E = J.eye;
    k.eye({ at: E, r: eyeR / (1 + 0.1 * t.toon), dir, iris: 0.72, pupil: 0.42, lid: -6, rim: 0.12, glint: 0.32 });
    k.anchor('eye', { bone: 'Head', at: E, ahead: dir, r: eyeR });
    // three small eyes more between the big ones, and two bristles that are its feelers
    const top = v3([0, hy + up + h * (apart ? 0.62 : 0.52), hz + h * (apart ? 0.2 : 0.6)]), s = k.on('Head');
    for (const [x, z] of [[0, 0.1], [0.16, -0.06], [-0.16, -0.06]]) k.bead('bead', top.clone().add(new Vector3(x * h, -Math.abs(x) * h * 0.1, z * h)), h * 0.095, s, { rows: 6, cols: 9 });
    k.sides((_s, side) => { const p = J.feelers!.map(([x, u, z]) => new Vector3(x * _s, u, z)); k.cord('feeler', [p[0], p[0].clone().lerp(p[1], 0.5), p[1]], h * 0.045, k.on(side + 'Feeler1'), { cols: 6 }); k.cord('feeler', [p[1], p[1].clone().lerp(p[2], 0.5), p[2]], h * 0.022, k.on(side + 'Feeler2'), { cols: 5 }); });
    // the wings: long veins from the root, a net of cross veins between them, a dark mark near the tip and a knot half way along the front
    const shut = folded(t);
    wingPlans(t).forEach((q, i) => {
      const f = new WingForm({ ...q, root: [q.root[0], q.root[1] + up, q.root[2]] }), z = b('wings');
      const long: YZ[][] = [[[0.9, 0.02], [0.9, 0.45], [0.88, 0.75], [0.9, 0.98]], [[0.74, 0.03], [0.76, 0.4], [0.72, 0.7], [0.62, 0.99]], [[0.6, 0.04], [0.6, 0.34], [0.52, 0.66], [0.3, 0.98]], [[0.46, 0.05], [0.44, 0.3], [0.34, 0.56], [0.02, 0.84]], [[0.34, 0.06], [0.28, 0.24], [0.18, 0.42], [0.01, 0.58]], [[0.22, 0.06], [0.14, 0.18], [0.01, 0.32]]].map((l) => l as YZ[]);
      const C = long.map((l) => curve(l.map(([a, v]) => new Vector3(a, v, 0)))), at = (n: number, v: number): YZ | null => { if (n < 0) return [1, v]; const c = C[n]; let lo = 0, hi = 1; if (c(1).y < v || c(0).y > v) return null; for (let m = 0; m < 14; m++) { const x = (lo + hi) / 2; if (c(x).y < v) lo = x; else hi = x; } const g = c(lo); return [g.x, v]; };
      const net: YZ[][] = [], N = Math.round((shut ? 17 : 21) * clamp(k.detail, 0.5, 1));
      for (let n = -1; n < 5; n++) for (let j = 1; j < N; j++) { const v = (j + (n % 2 ? 0.5 : 0)) / N, a = at(n, v), c = at(n + 1, v + 0.012); if (a && c) net.push([a, c]); else if (a && v < 0.9 && n >= 1) { const e = Math.min(0.99, v + 0.05); net.push([a, [Math.max(0.01, a[0] - 0.2), e]]); } }
      const pack = (lo: number, hi: number, soft = 0): WingLayer['f'] => (g) => (Math.abs(g.v - (lo + hi) / 2 + soft * Math.sin(g.s * 5)) - (hi - lo) / 2) * 0.5 * z, mark: WingLayer = { on: 'mark', f: (g) => Math.max(Math.abs(g.v - 0.86) * 0.5 * z - 0.024 * z, g.fore - 0.0135 * z) };
      const roots: WingLayer = { on: 'band', f: (g) => Math.max(g.v - (i ? 0.17 : 0.12) - 0.05 * Math.sin(g.s * 9), 0.12 - g.s) * 0.4 };
      const layers: WingLayer[] = kind === 'dark' ? [{ on: 'band', f: pack(0.13, 1.3, 0.02) }] : kind === 'banded' ? [{ on: 'band', f: pack(-0.2, i ? 0.24 : 0.16, 0.02) }, { on: 'band', f: pack(0.42, 0.6, 0.03) }, { on: 'band', f: pack(0.88, 1.3, 0.02) }] : kind === 'roots' ? [roots, mark] : kind === 'amber' ? [{ on: '', sink: 'tinted', f: (g) => Math.min((g.v - 0.24) * 0.5, g.fore - 0.03 * z, 0.4 - g.v * 0.4) }, mark] : [mark];
      f.draw(k, { bone: i ? 'Hind' : 'Wing', tip: i ? 'HindTip' : 'WingTip', fold: 0.55, ground: '', glass: 'glass', size: 0.024, layers, veins: [...long, [[0.88, 0.49], [1, 0.5]]], vein: 'vein', r: [0.0019, 0.0022], edge: 0.0036, net, netWide: 0.0011 });
    });
    // what it holds on with, at the end
    const a = v3([0, line[RINGS][0] + up, line[RINGS][1]]), last = k.on(`Abdomen${RINGS}`), T = belly[RINGS][0];
    for (const g of [1, -1]) k.spike('thorn', [a.clone().add(new Vector3(T * 0.45 * g, T * 0.2, 0.01)), a.clone().add(new Vector3(T * 0.75 * g, T * 0.3, -0.026)), a.clone().add(new Vector3(T * 0.3 * g, T * 0.1, -0.056))], T * 0.4, last, { cols: 7, steps: 6, tip: 0.25, flat: 0.6 });
    k.spike('thorn', [a.clone().add(new Vector3(0, -T * 0.3, 0.01)), a.clone().add(new Vector3(0, -T * 0.5, -0.03))], T * 0.4, last, { cols: 7, steps: 4, tip: 0.3 });
    if (b('fur') > 0.05) bristles(k, (p) => (p.part === 'chest' ? 0.75 * Math.min(1, b('fur')) : /tibia/.test(p.part) ? 0.95 * Math.min(1, b('fur') * 1.6) : /femur/.test(p.part) ? 0.5 * Math.min(1, b('fur')) : 0), { len: 0.022 * Math.sqrt(0.4 + 0.6 * b('fur')), wide: 0.0026, gap: 0.022, rise: 0.85, sink: 'bristle' });
    tips(k, 0.012 * w, 0.0032 * w, 'thorn');
    // a reed with its brown tip, and a midge
    const R = v3(k.j('Reed')), P = (x: number, u: number, z: number) => new Vector3(x, u, z).sub(R).multiplyScalar(1 / GROW).add(R), rs = k.on('Reed'), yy = k.j('Body')[1];
    k.cord('reed', [P(0.03, 0, 0.2), P(0.02, yy * 0.4, 0.17), P(0.004, yy * 0.75, 0.13), P(0, yy + 0.02, 0.155)], 0.0095 / GROW, rs, { cols: 7 });
    k.cord('reedtip', [P(0, yy - 0.03, 0.147), P(0.002, yy + 0.03, 0.162), P(0.004, yy + 0.09, 0.19)], 0.02 / GROW, rs, { cols: 9 });
    k.cord('reed', [P(0.004, yy + 0.08, 0.186), P(0.006, yy + 0.15, 0.215)], 0.0045 / GROW, rs, { cols: 5 });
    for (const [q, l, hgt] of [[0.9, 0.22, 0.75], [3.6, 0.2, 0.55], [5.1, 0.16, 0.95]]) k.spike('reed', [P(0.03, 0, 0.2), P(0.03 + Math.cos(q) * l * 0.3, yy * hgt * 0.6, 0.2 + Math.sin(q) * l * 0.3), P(0.03 + Math.cos(q) * l * 0.8, yy * hgt, 0.2 + Math.sin(q) * l * 0.8), P(0.03 + Math.cos(q) * l * 1.3, yy * hgt * 0.85, 0.2 + Math.sin(q) * l * 1.3)], 0.017 / GROW, rs, { flat: 0.2, tip: 0.05, cols: 6, steps: 8, up: new Vector3(0, 1, 0) });
    const m = v3(k.j('Midge')), ms = k.on('Midge'), Q = (x: number, u: number, z: number) => m.clone().add(new Vector3(x + 0.015, u + 0.18, z + 0.58).multiplyScalar(1 / GROW));
    k.bead('midge', Q(0, 0, 0), [0.013 / GROW, 0.013 / GROW, 0.02 / GROW], ms, { rows: 6, cols: 8 });
    k.bead('midge', Q(0, 0.004, -0.024), 0.0105 / GROW, ms, { rows: 6, cols: 8 });
    for (const g of [1, -1]) { k.spike('haze', [Q(0, 0.01, 0), Q(0.026 * g, 0.036, 0.006), Q(0.044 * g, 0.05, 0.012)], 0.014 / GROW, ms, { flat: 0.15, tip: 0.4, cols: 6, steps: 5 }); for (const z of [-0.012, 0.002, 0.014]) k.cord('midge', [Q(0.008 * g, -0.008, z), Q(0.024 * g, -0.006, z * 1.6), Q(0.03 * g, -0.034, z * 2.2)], 0.0024 / GROW, ms, { cols: 4 }); }
    // where things are worn
    const by = k.j('Body')[1], gz = 0.074, m0: V3 = [0, by - 0.004, gz], side = k.flesh.hit(m0, [1, 0, 0], 1, true)!, nz = 0.112 * (0.75 + 0.25 * stout), g = k.ring([0, by - 0.012, nz], [0, 0, 1], 14);
    k.anchor('girth', { bone: 'Body', at: m0, ahead: [0, 0.2, 1], r: side.x });
    k.anchor('saddle', { bone: 'Body', at: k.flesh.hit([0, by, gz + 0.008], [0, 1, 0.12], 1, true)!, up: [0, 1, 0.42], r: side.x });
    k.anchor('neck', { bone: 'Body', at: [0, by - 0.012, nz], up: [0, 1, 0], ahead: [0, 0, 1], r: g.reduce((x, q) => x + q.p.distanceTo(new Vector3(0, by - 0.012, nz)), 0) / 14 });
    const crown = E[1] + eyeR * (apart ? 0.42 : 0.96);
    k.anchor('hat', { bone: 'Head', at: [0, crown, E[2] - h * (apart ? 0.26 : 0.16)], up: [0, 1, -0.06], r: apart ? h * 0.72 : h * 0.86 });
    k.anchor('cap', { bone: 'Head', at: [0, hy + up + h * 0.2, hz - h * 0.02], r: h * 1.05 });
    if (!apart) k.anchor('domes', { bone: 'Head', at: E, r: eyeR * 1.09 });
    places(k, {});
  },
  gaits: crawl(6, { walk: { stride: 0.7 }, run: { stride: 0.95 }, stalk: { stride: 0.5 } }),
  clips: { ...held, ...alive(CLIPS) },
  wear: WEAR,
});
