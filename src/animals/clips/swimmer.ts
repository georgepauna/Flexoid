import { clamp, smoothstep, TAU } from '../../core/math';
import { GAITS } from '../gait';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import { moveFins, styleOf, undulate } from '../swimmers';
import type { AnimalClip, ClipContext, ClipKind } from '../types';
import { registerPlan } from './index';

/**
 * What everything can do that lives in the water without legs, sideways or up and down as its `SwimStyle` says. Lengths
 * are body units (about the length of the animal), the stroke is a gait: `swim` to get about, `swimfast` in a hurry, `time`
 * seconds a beat of an animal of one metre and `stride` how far a beat takes it, tuned in the species' `gaits`.
 * Every clip begins with `adrift`. There is no `Walk` and no `Run`: `Swim` and `SwimFast` stand in for them.
 */
const none = { down: 1, beats: {}, lift: 0 };
// (put here because a gait that only swimmers have is of no use to anybody else)
Object.assign(GAITS, { swim: { ...none, time: 1.35, stride: 0.72 }, swimfast: { ...none, time: 0.62, stride: 0.84 } });

const M = (a: ClipContext) => ({ head: 0, tail: 0, ...a.manner });
/** First in every clip of a swimmer: there is no ground under it, and the head is where this one carries it. */
export function adrift(p: APose, a: ClipContext): void {
  p.through = true;
  p.head({ up: M(a).head }).jaw(styleOf(p).gape);
}
/** How often something goes round in a loop `length` long that would like to go `rate` times a second: whole rounds, or it does not close. */
export const rounds = (a: ClipContext, rate: number): number => Math.max(1, Math.round(a.length * rate));
/** The fins at work to stay where it is: the paired ones by turns, the others rippling, `at` in rounds, `much` of what this one does. */
export function scull(p: APose, at: number, much = 1): void {
  const w = styleOf(p), m = w.arms * much, s = w.soft * much;
  for (const [side, o] of [['L', 0], ['R', 0.42]] as const) moveFins(p, 'arm', { flap: m * (9 + 15 * wave(at + o)), twist: m * 17 * wave(at + o + 0.25), sweep: m * 5 * wave(at + o + 0.1), curl: s * 12 * wave(at + o - 0.2) }, side);
  moveFins(p, 'back', { wave: 6.5 * s, at: at + 0.2, turns: 0.9 });
  moveFins(p, 'belly', { wave: 5 * s, at: at + 0.5, turns: 0.8 });
  moveFins(p, 'tail', { wave: 5 * s, at: at * 1, turns: 0.35 });
}
/** The fins laid along the body (`k` 0 to 1), for speed; under 0 they are spread as wide as they go. */
export function fold(p: APose, k: number): void {
  const w = styleOf(p), g = 0.35 + 0.65 * Math.min(1, w.soft);
  moveFins(p, 'arm', { sweep: 30 * k * g, flap: k > 0 ? -3 * k * g : -16 * k * g });
  moveFins(p, 'back', { sweep: (k > 0 ? 26 : 9) * k * g });
  moveFins(p, 'belly', { sweep: (k > 0 ? 24 : 9) * k * g });
}
/** All of it bent into a curve, degrees from the head to the tail: to its left, and `up`. */
export function bow(p: APose, deg: number, up = 0): void {
  p.spine({ left: deg * 0.4, arch: -up * 0.4 }).head({ left: deg * 0.2, up: up * 0.2 });
  p.tail({ sweep: deg * 0.4, curl: up * 0.4 });
}
/** Breath: the mouth and the gills open and shut, `at` in rounds. */
export const breathe = (p: APose, at: number, much = 1): APose => p.jaw(much * (3.2 + 3 * wave(at)));

/** A clip of a swimmer: with `adrift` before it. Your own are made with it too. */
export const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn: (p, t, u, a) => (adrift(p, a), fn(p, t, u, a)), ...more });
/** Seconds as they pass, to one of the clip's own: a big animal's clips are played slower (`Animal.info`). */
const slow = (a: ClipContext): number => clamp(Math.pow(a.leg / 0.5, 0.25), 0.55, 1.5) / (a.manner.tempo ?? 1);
/** Beats once round a circle. */
const BEATS = 7;
/** Hanging in the water: it is never quite still. */
export const float = (p: APose, u: number, much = 1): void => { p.y += 0.014 * much * wave(u); p.up += 1.6 * much * wave(u + 0.22); p.roll += 1.6 * much * wave(u + 0.4); p.x += 0.006 * much * wave(u + 0.6); };

/**
 * Up out of the water and back in, for a leap that begins at `from` seconds and would rise `high` units: where it is, how it points,
 * when it is back and how fast it comes out. No body falls faster than 1 g (a small one is let fall slower, or nobody would see it), so what is very big does not get as high in the time there is (`most`).
 */
export function leap(a: ClipContext, t: number, from: number, high: number, most = 1.35): { y: number; up: number; air: number; back: number; v0: number } {
  const r = slow(a), g = Math.min((9.81 / a.leg) * r * r, 15 / high), h = Math.min(high, (g * most * most) / 8), T = Math.sqrt((8 * h) / g), v = clamp((t - from) / T, 0, 1);
  return { y: 4 * h * v * (1 - v), up: Math.atan2(4 * h * (1 - 2 * v), 1.1 + 0.3 * h) * (180 / Math.PI), air: hold(v, 0, 0.06, 0.94, 1), back: from + T, v0: (4 * h) / T };
}
/** How deep it is round a leap: a dive to `dip` first, up again as fast as it leaves the water, and under it once more after it, until `end`. */
export function plunge(l: ReturnType<typeof leap>, t: number, from: number, dip: number, end: number): number {
  const run = Math.min(0.34 * from, (2 * dip) / l.v0);
  return t < from - run ? -dip * smoothstep(0, from - run, t) : t < from ? -dip * (1 - ((t - from + run) / run) ** 2) : t < l.back ? l.y : -1.1 * dip * Math.sin(Math.PI * clamp((t - l.back) / (end - l.back), 0, 1)) * Math.exp(-0.6 * (t - l.back));
}

export const SWIMMER: Record<string, AnimalClip> = {
  Stand: clip('As modelled', 'stand', 1, true, () => {}),
  Idle: clip('Hang in the water', 'stand', 6, true, (p, _t, u, a) => {
    float(p, u);
    undulate(p, u * 3, { much: 0.26, stride: a.gaits.swim.stride });
    scull(p, u * rounds(a, 0.75 * styleOf(p).armRate));
    breathe(p, u * 5);
    p.head({ left: 3 * wave(u + 0.1), up: 1.5 * wave(u * 2) }).look(7 * wave(u + 0.3) * hold(u, 0.1, 0.2, 0.7, 0.8), 0);
    p.blink(blinks(u * 6, 2.2, 4.9));
  }),
  LookAround: clip('Look about', 'stand', 7, true, (p, t, u, a) => {
    float(p, u);
    const l = keys(t, [[0, 0], [0.7, 0], [1.5, 40], [2.7, 36], [3.7, -32], [5, -40], [6.1, 0], [7, 0]]), v = keys(t, [[0, 0], [1.4, 9], [3.2, -4], [4.8, 12], [7, 0]]);
    p.left += l * 0.7;
    p.up += v * 0.6;
    bow(p, l * 0.5);
    p.head({ up: v * 0.4, left: l * 0.1 }).look(l * 0.3 * hold(t, 0.9, 1.2, 1.7, 2.3) + l * 0.3 * hold(t, 3.2, 3.5, 4.2, 4.9), v * 0.4);
    undulate(p, u * 4, { much: 0.3, stride: a.gaits.swim.stride });
    scull(p, u * rounds(a, 0.8 * styleOf(p).armRate));
    p.roll -= l * 0.12;
    breathe(p, u * 6);
    p.blink(blinks(t, 1.3, 3.5, 5.6));
  }),
  Alert: clip('Take notice', 'stand', 4, true, (p, t, u, a) => {
    float(p, u, 0.5);
    p.up += 5;
    fold(p, -0.8);
    undulate(p, u * 2, { much: 0.14, stride: a.gaits.swim.stride });
    scull(p, u * rounds(a, 1.3 * styleOf(p).armRate), 0.5);
    p.head({ up: 3, left: 9 * hold(t, 1.4, 1.55, 2.6, 2.9) }).look(10 * hold(t, 1.2, 1.3, 2.5, 2.7));
    breathe(p, u * 6, 0.7);
    p.blink(blinks(t, 3.3));
  }),

  Swim: clip('Swim', 'move', 'swim', true, (p, _t, u, a) => {
    undulate(p, u, { stride: a.gaits.swim.stride });
    fold(p, 0.35);
    scull(p, u, 0.35);
    p.roll += 1.5 * wave(u + 0.1);
    p.y += 0.006 * wave(u * 2);
    breathe(p, u);
  }),
  SwimFast: clip('Swim fast', 'move', 'swimfast', true, (p, _t, u, a) => {
    undulate(p, u, { stride: a.gaits.swimfast.stride, much: 1.3 });
    fold(p, 1);
    scull(p, u, 0.12);
    p.roll += 2.5 * wave(u + 0.1);
    p.up -= 1.5;
    p.jaw(5);
  }),
  Glide: clip('Glide', 'move', 5, true, (p, _t, u, a) => {
    float(p, u, 1.6);
    undulate(p, u, { much: 0.12, stride: a.gaits.swim.stride });
    fold(p, -0.45);
    moveFins(p, 'arm', { flap: 4 * wave(u + 0.1), twist: 5 * wave(u + 0.35) });
    moveFins(p, 'tail', { wave: 4 * styleOf(p).soft, at: u * 2, turns: 0.3 });
    p.roll += 2.5 * wave(u);
    breathe(p, u * 2, 0.6);
    p.blink(blinks(u * 5, 3.1));
  }, { speed: 0.42 }),
  SwimBack: clip('Swim backward', 'move', 'swim', true, (p, _t, u, a) => {
    // (with the paired fins: the tail only steers)
    undulate(p, -u, { stride: a.gaits.swim.stride, much: 0.35 });
    fold(p, -0.3);
    p.up += 6;
    const m = Math.max(0.5, styleOf(p).arms);
    for (const [side, o] of [['L', 0], ['R', 0.5]] as const) moveFins(p, 'arm', { flap: m * (22 + 26 * wave(u + o)), twist: -m * 30 * wave(u + o + 0.25), sweep: -14 * m }, side);
    breathe(p, u);
  }, { speed: -0.3 }),
  TurnLeft: clip('Turn to its left', 'move', 'swim', true, (p, _t, u, a) => turn(p, u, a, 1), { speed: 0.5 }),
  TurnRight: clip('Turn to its right', 'move', 'swim', true, (p, _t, u, a) => turn(p, u, a, -1), { speed: 0.5 }),
  Circle: clip('Swim in a circle', 'move', 'swim', true, (p, t, u, a) => {
    // round a place to its left, as wide as so many beats take it; it comes back to where it began (the root moves, not the animal: `speed` 0). With `strides`, `t` is 0 to 1 over all of the clip and `u` over one beat
    const R = (BEATS * a.gaits.swim.stride) / TAU, q = TAU * t;
    p.x += R * (1 - Math.cos(q));
    p.z += R * Math.sin(q);
    p.left += 360 * t;
    p.y += 0.03 * wave(t * 2);
    bow(p, Math.min(62, 46 / R));
    undulate(p, u, { stride: a.gaits.swim.stride, much: 0.85 });
    p.roll -= styleOf(p).bank * 0.8 + 2 * wave(u);
    fold(p, 0.2);
    scull(p, u, 0.3);
    moveFins(p, 'arm', { flap: 14 * Math.min(1, styleOf(p).arms + 0.2) }, 'L');
    p.look(10);
    breathe(p, u);
  }, { strides: BEATS, speed: 0 }),
  Dive: clip('Swim down', 'move', 'swim', true, (p, _t, u, a) => {
    p.up -= 42;
    bow(p, 0, -9);
    undulate(p, u, { stride: a.gaits.swim.stride, much: 1.05 });
    fold(p, 0.7);
    scull(p, u, 0.2);
    p.roll += 3 * wave(u);
    breathe(p, u);
  }),
  Rise: clip('Swim up', 'move', 'swim', true, (p, _t, u, a) => {
    p.up += 42;
    bow(p, 0, 9);
    undulate(p, u, { stride: a.gaits.swim.stride, much: 1.15 });
    fold(p, 0.4);
    scull(p, u, 0.3);
    p.roll += 3 * wave(u);
    breathe(p, u);
    p.look(0, 8);
  }),
  Dart: clip('Dart off', 'move', 1.3, false, (p, t, _u, a) => {
    // it snaps into a curve, and out of it with the whole tail
    const c = keys(t, [[0, 0], [0.16, 1], [0.32, -0.62], [0.5, 0.2], [0.68, 0]]), go = hold(t, 0.16, 0.34, 0.5, 1.3);
    if (styleOf(p).axis === 'side') bow(p, 88 * c);
    else bow(p, 0, -52 * c);
    p.z += -0.05 * hold(t, 0, 0.14, 0.16, 0.24) + 0.34 * go;
    p.left += -10 * c * (styleOf(p).axis === 'side' ? 1 : 0);
    undulate(p, t * 3.2, { much: 1.2 * hold(t, 0.35, 0.5, 0.65, 1.1), stride: a.gaits.swimfast.stride });
    fold(p, keys(t, [[0, 0], [0.12, -0.8], [0.32, 1], [0.8, 1], [1.3, 0]]));
    p.jaw(7 * hold(t, 0.05, 0.2, 0.4, 0.7));
  }, { marks: { go: 0.18 } }),
  Leap: clip('Leap out of the water', 'move', 2.8, false, (p, t, _u, a) => {
    // down first, up through the surface (which lies where its middle was), over in an arc, and in again nose first
    const from = 0.95, l = leap(a, t, from, 0.75);
    p.y += plunge(l, t, from, 0.3, 2.8);
    const nose = keys(t, [[0, 0], [0.35, -24], [from - 0.3, 6], [from, 58], [(from + l.back) / 2, 2], [l.back, -58], [l.back + 0.16, -44], [(l.back + 2.8) / 2, -6], [2.8, 0]]);
    p.up += nose;
    const air = hold(t, from, from + 0.05, l.back - 0.05, l.back + 0.05);
    bow(p, 26 * air * wave((t - from) * 2.2) * (styleOf(p).axis === 'side' ? 1 : 0.3), -20 * air);
    undulate(p, t * 2.6, { much: 1.35 * hold(t, 0.2, 0.5, from, from + 0.15) + 0.5 * ramp(t, l.back, l.back + 0.3) * (1 - ramp(t, 2.3, 2.8)), stride: a.gaits.swimfast.stride });
    p.roll += 22 * air * smoothstep(from, l.back, t) * (1 - ramp(t, l.back, l.back + 0.5));
    fold(p, keys(t, [[0, 0], [0.4, 0.9], [from, 1], [from + 0.15, -1], [l.back - 0.1, -0.6], [l.back + 0.1, 1], [2.8, 0]]));
    p.jaw(12 * air);
  }, { marks: { out: 0.95 } }),

  Eat: clip('Eat', 'eat', 4, true, (p, t, u, a) => {
    float(p, u);
    const peck = (at: number) => hold(t, at, at + 0.2, at + 0.24, at + 0.5), k = peck(0.5) + peck(1.35) + 0.9 * peck(2.7), gape = [0.5, 1.35, 2.7].reduce((m, at) => Math.max(m, hold(t, at + 0.02, at + 0.16, at + 0.2, at + 0.27)), 0);
    p.up -= 26 + 7 * k - 14 * hold(t, 1.9, 2.1, 2.4, 2.65);
    p.z += 0.055 * k;
    p.y -= 0.03 * k;
    p.jaw(26 * gape + 6 * Math.max(0, wave(t * 3)) * hold(t, 1.7, 1.9, 2.4, 2.6) + 5 * Math.max(0, wave(t * 3)) * hold(t, 3.1, 3.3, 3.7, 3.95));
    p.head({ up: 6 * gape });
    undulate(p, u * 4, { much: 0.3 + 0.25 * k, stride: a.gaits.swim.stride });
    scull(p, u * rounds(a, 1.2 * styleOf(p).armRate), 0.9);
    p.blink(blinks(t, 2.05));
  }, { marks: { bite: 0.7 } }),
  Attack: clip('Lunge and bite', 'fight', 1.15, false, (p, t, _u, a) => {
    const w = hold(t, 0, 0.26, 0.29, 0.42), s = hold(t, 0.29, 0.45, 0.56, 1.1), side = styleOf(p).axis === 'side' ? 1 : 0;
    p.z += -0.1 * w + 0.32 * s;
    p.up += -5 * w + 7 * s;
    // drawn back in an S, and let go
    bow(p, side * (34 * w - 14 * s), (1 - side) * 24 * w);
    p.tail({ sweep: -46 * w * side });
    p.head({ up: 18 * s * hold(t, 0.3, 0.4, 0.44, 0.52), left: 16 * wave((t - 0.55) * 4.5) * hold(t, 0.55, 0.62, 0.75, 1) * side, tilt: 8 * wave((t - 0.55) * 4.5 + 0.2) * hold(t, 0.55, 0.62, 0.75, 1) });
    p.jaw(46 * hold(t, 0.24, 0.4, 0.44, 0.5) + 5 * hold(t, 0.5, 0.6, 0.8, 1.05));
    undulate(p, t * 3, { much: 1.2 * hold(t, 0.3, 0.42, 0.6, 1), stride: a.gaits.swimfast.stride });
    fold(p, keys(t, [[0, 0], [0.24, -1], [0.42, 0.9], [0.7, -0.4], [1.15, 0]]));
    p.blink(0.45 * hold(t, 0.36, 0.44, 0.6, 0.8));
  }, { marks: { bite: 0.49 } }),
  Threaten: clip('Threaten', 'fight', 2.4, true, (p, t, u, a) => {
    float(p, u, 0.6);
    p.up -= 5;
    fold(p, -1.3);
    p.jaw(17 + 3 * wave(t * 5));
    undulate(p, u * 3, { much: 0.5, head: 0.35, stride: a.gaits.swim.stride });
    p.head({ up: 5, left: 5 * wave(u) }).look(0, -4);
    moveFins(p, 'arm', { flap: 7 * wave(t * 5), curl: 6 * wave(t * 5 - 0.2) });
    moveFins(p, 'back', { wave: 5, at: u * 5, turns: 1 });
    p.blink(0.28);
  }),
  Hurt: clip('Hit', 'fight', 0.9, false, (p, t, _u, a) => {
    const k = keys(t, [[0, 0], [0.09, 1], [0.24, 0.65], [0.62, -0.08], [0.9, 0]]), side = styleOf(p).axis === 'side' ? 1 : 0.4;
    p.x -= 0.07 * k;
    p.z -= 0.05 * k;
    p.roll += 16 * k;
    bow(p, 52 * side * k, -16 * k);
    undulate(p, t * 3, { much: 0.7 * hold(t, 0.1, 0.25, 0.4, 0.85), stride: a.gaits.swim.stride });
    p.jaw(22 * hold(t, 0, 0.07, 0.2, 0.45));
    fold(p, -1.1 * k);
    p.blink(hold(t, 0, 0.09, 0.28, 0.45));
  }),
  Die: clip('Roll over and die', 'fight', 3.4, false, (p, t, _u, a) => {
    const k = keys(t, [[0.5, 0], [1.5, 1.06], [2, 0.97], [2.5, 1.01], [3, 1]]), limp = ramp(t, 0.9, 2.2);
    bow(p, 46 * keys(t, [[0, 0], [0.12, 1], [0.34, -0.7], [0.6, 0.4], [0.9, 0]]) * (styleOf(p).axis === 'side' ? 1 : 0.3) * (1 - limp));
    undulate(p, t * 2.4, { much: 0.6 * hold(t, 0.2, 0.4, 0.8, 1.5), stride: a.gaits.swim.stride });
    dead(p, k, limp);
    p.y += -0.06 * hold(t, 0.4, 0.9, 1.1, 2) + 0.05 * ramp(t, 1.6, 3.2);
    p.jaw(16 * hold(t, 0, 0.1, 0.4, 0.8));
  }, { into: 'Dead', marks: { over: 1.4 } }),
  Dead: clip('Float dead', 'fight', 5, true, (p, _t, u) => {
    dead(p, 1, 1);
    p.y += 0.05 + 0.014 * wave(u);
    p.roll += 4 * wave(u + 0.3);
    p.up += 1.5 * wave(u + 0.55);
    moveFins(p, 'arm', { flap: 4 * wave(u) });
    moveFins(p, 'tail', { wave: 3, at: u });
  }),

  Sleep: clip('Sleep', 'rest', 7, true, (p, _t, u, a) => {
    float(p, u, 1.3);
    p.up -= 5;
    p.roll += 7;
    fold(p, 0.25);
    scull(p, u * rounds(a, 0.3 * styleOf(p).armRate), 0.4);
    undulate(p, u, { much: 0.1, stride: a.gaits.swim.stride });
    p.tail({ sweep: 9 + 3 * wave(u) });
    breathe(p, u * 3, 0.6);
    p.blink(1);
  }),
  Call: clip('Blow bubbles', 'voice', 1.8, false, (p, t, u, a) => {
    const puff = (at: number) => hold(t, at, at + 0.1, at + 0.16, at + 0.3), k = puff(0.35) + puff(0.72) + puff(1.12), up = hold(t, 0.05, 0.35, 1.2, 1.7);
    float(p, u, 0.4 * Math.sin(Math.PI * u));
    p.up += 15 * up;
    p.head({ up: 6 * up + 3 * k });
    p.jaw(19 * k);
    undulate(p, t * 1.1, { much: 0.35 * up, stride: a.gaits.swim.stride });
    scull(p, u * 2, 0.7 * Math.sin(Math.PI * u));
    p.blink(0.35 * k);
  }, { marks: { call: 0.4 } }),
  Happy: clip('Happy', 'feel', 2.4, true, (p, _t, u, a) => {
    // round in a small ring, all of it wagging
    p.y += 0.055 * wave(u * 2);
    p.x += 0.05 * wave(u);
    p.up += 14 * wave(u * 2 + 0.25);
    p.roll += 17 * wave(u + 0.1);
    undulate(p, u * 5, { much: 0.85, head: 0.5, from: 0.15, stride: a.gaits.swim.stride });
    fold(p, -0.6);
    moveFins(p, 'arm', { flap: 20 * wave(u * 5), curl: 12 * wave(u * 5 - 0.2) });
    moveFins(p, 'back', { wave: 7, at: u * 3, turns: 1 });
    p.jaw(9 + 3 * wave(u * 4));
    p.blink(0.3);
  }),
  Scared: clip('Shrink back', 'feel', 2.4, true, (p, t, u, a) => {
    const j = wave(t * 10);
    p.z -= 0.07 + 0.008 * wave(u);
    p.up += 9;
    p.x += 0.003 * j;
    fold(p, 0.8);
    p.tail({ sweep: 22, curl: -10 }).head({ up: -6 + 0.6 * j, left: 13 * wave(u) }).look(-14 * wave(u));
    undulate(p, u * 6, { much: 0.2, stride: a.gaits.swim.stride });
    moveFins(p, 'arm', { flap: 8 * wave(t * 5) });
    p.jaw(4 + 2 * wave(t * 5));
    p.blink(0.7 * hold(t, 1.1, 1.18, 1.26, 1.4));
  }),
  Beached: clip('Flop on the shore', 'feel', 2.4, true, (p, t, u, a) => {
    // (the one clip with a ground: it lies on y = 0) what is small lies on its side and throws itself about; what is big lies on its belly and can only heave
    const big = smoothstep(1.2, 2.6, a.leg), flop = (at: number) => { const g = Math.min((9.81 / a.leg) * slow(a) ** 2, 45), h = Math.min(0.2, (g * 0.42 ** 2) / 8), T = Math.sqrt((8 * h) / g), v = clamp((t - at) / T, 0, 1); return { h: 4 * h * v * (1 - v), v: hold(t, at - 0.14, at, at + T * 0.4, at + T + 0.1) }; };
    const f = flop(0.3), g = flop(1.1), k = f.v + 0.8 * g.v;
    p.lie = 1;
    p.sink = 0.01 - (1 - big) * (f.h + 0.8 * g.h);
    p.roll += 84 * (1 - big) + 7 * big * wave(u);
    p.left += 8 * (f.v - g.v) * (1 - big);
    if (styleOf(p).axis === 'side' && big < 0.5) bow(p, 14 - 64 * k + 40 * hold(t, 0.55, 0.7, 0.8, 1) + 34 * hold(t, 1.35, 1.5, 1.6, 1.85));
    else bow(p, 14 * wave(u * 2) * (styleOf(p).axis === 'side' ? 1 : 0.2), 10 * k + 5 * wave(u));
    moveFins(p, 'arm', { flap: 14 * wave(t * 2.5) + 12 * k });
    moveFins(p, 'tail', { wave: 8, at: u * 2 });
    p.jaw(7 + 7 * wave(u * 3));
    p.blink(blinks(t, 2));
  }),
};

function turn(p: APose, u: number, a: ClipContext, way: 1 | -1): void {
  const w = styleOf(p);
  undulate(p, u, { stride: a.gaits.swim.stride, much: 0.75 });
  p.roll -= way * w.bank;
  bow(p, 46 * way);
  moveFins(p, 'arm', { flap: 26 * Math.min(1, w.arms + 0.2), twist: 18, curl: 8 }, way > 0 ? 'L' : 'R');
  moveFins(p, 'arm', { flap: 6 + 12 * wave(u) * w.arms, sweep: 10 }, way > 0 ? 'R' : 'L');
  scull(p, u, 0.2);
  p.look(12 * way);
  breathe(p, u);
}
/** Belly up, `k` of the way over, with nothing held any more (`limp`). */
function dead(p: APose, k: number, limp: number): void {
  p.roll += 172 * k;
  p.up -= 5 * k;
  bow(p, 13 * limp, -10 * limp);
  moveFins(p, 'arm', { flap: 24 * limp, sweep: -10 * limp });
  moveFins(p, 'back', { sweep: 16 * limp });
  p.jaw(13 * limp);
  p.blink(limp);
}

registerPlan('swimmer', SWIMMER);
