import { clamp, lerp, smoothstep, TAU } from '../core/math';
import type { ClipDef } from './gait';
import { fitted, going, goingAt } from './going';
import { breath, looks, lookWith, shifts, shiftWith } from './living';
import { curve, type Pose } from './pose';
import { mix3, pulse, REST, stepped } from './story';
import { settle } from './weight';

/**
 * Quiet acting, for a picture that is held: a minute at a grave and a minute on the cold ground, in which nothing comes twice;
 * somebody ill in bed, their last breath, and whoever sits by them; and what goes with these: a thing let down into the ground on
 * ropes, a stone laid on a mound, bread that is held out and taken at last, a way up with a load, a child at play. What is done in such a minute is little and has its own
 * moment: a deep breath, a hand to the face, a foot set anew. Between those there is weight, breath and where one looks.
 */
type V3 = [number, number, number];
const { sin } = Math;
/** Keys in seconds of a loop of `D`. */
const over = (D: number, ...keys: [number, number][]) => { const f = curve(keys.map(([t, v]): [number, number] => [t / D, v]), true); return (t: number) => f(t / D); };

/** A minute: long enough that no held shot sees its end. */
const MINUTE = 60;

/** Ill, and on the back: the least that breath and a head do. `b` the breath, `roll` the head to its left, degrees, `hand` 0..1 the left one lifted off the belly. */
function ill(p: Pose, b: number, roll: number, hand = 0, slack = 0): void {
  p.hips(0, -1.0, -0.5, -88, 0, 0);
  p.spine(3 - 1.7 * b, 0, 1.5);
  p.head(4 + 0.9 * b - 5 * slack, roll, 0.12 * roll);
  p.arm('R', { raise: -62, swing: -16, elbow: 16, twist: 64, shrug: 1 + 0.8 * b });
  p.arm('L', { ...REST, wrist: [18, 0, 0], shrug: 1 + 0.8 * b });
  p.reach('L', { at: mix3([0.05, -0.2 + 0.004 * b + 0.02 * hand, 0.145 + 0.007 * b + 0.05 * hand], [0.42, -0.36, -0.1], slack), space: 'chest', elbow: [1, -0.2, -0.5] });
  p.fingers('L', lerp(0.42 - 0.2 * hand, 0.26, slack)).fingers('R', 0.38);
  p.foot('L', { x: 0.075, z: 0.65, pitch: -66, yaw: 38 });
  p.foot('R', { x: -0.05, z: 0.665, pitch: -68, yaw: 30 });
}
/** When the last breath is drawn, when it is out, and when the hand has slid off and nothing moves any more. */
export const LAST = { drawn: 5.4, full: 6.5, out: 9.4, still: 12 };

/** The rope that is let down (`LowerRope`): where a hand takes it, by the belly, and where it opens again, ahead and lower; the round, and the share of it a hand is shut. */
const ROPE = { near: [0, 0.93, 0.2] as V3, far: [0, 0.72, 0.47] as V3, round: 3.2, shut: 0.64 };
/** Feet of one who kneels on both knees, the toes under. */
const KNELT = { z: -0.65, pitch: 75, yaw: -4 };
/** The stone that is laid on a mound (`PileStone`), and bread that is taken (`TakeSlow`): seconds. */
export const LAID = { on: 1.45, down: 3.1, round: 6 };
export const TAKEN = { half: 1.3, on: 3.1, all: 5.6 };
/** Bread in both hands before the breast (0) and at the mouth (1), as one has it who has not eaten for long: `EatHungry`, and what `TakeSlow` comes to. */
function bread(p: Pose, up: number, mix = 1, tear = 0): void {
  for (const side of ['L', 'R'] as const) {
    p.reach(side, { at: [0.05, -0.01, 0.23], space: 'chest', point: 'grip', elbow: [0.9, -1, -0.1], roll: 25, mix });
    p.reachOver(side, { at: [0.05 + 0.006 * tear, -0.035, 0.055 + 0.012 * tear], space: 'mouth', point: 'grip', elbow: [0.9, -1, -0.1], roll: 30, mix: up * mix });
  }
}
/** How one stands who has gone hungry: drawn together round the belly, the head low. */
function hollow(p: Pose, b: number, k = 1): void {
  p.hips(0, -0.045, -0.035, 6 * k, 0, 0);
  p.spine(17 * k - 1.5 * b, 0, 0);
  for (const side of ['L', 'R'] as const) p.arm(side, { ...REST, shrug: 5 * k + b });
  p.foot('L', { x: 0.07, z: 0.05, yaw: 14 });
  p.foot('R', { x: -0.065, z: -0.05, yaw: 17 });
}
const LADEN = 0.72;
const mixed = (k: number) => ({ ...REST, elbow: lerp(30, 60, k) });

export const QUIET_CLIPS = {
  StandGrave: {
    label: 'Stand at a grave',
    group: 'Feel',
    duration: MINUTE,
    loop: true,
    fn: (() => {
      const look = looks(MINUTE, [2.1, 0, -5], [7.4, -9, 0], [11.8, -3, -9], [18.9, 7, -6], [24.2, 25, 16], [28.3, 16, 8], [31, 1, -8], [40.4, -5, -11], [46.7, -23, 12], [50.1, -8, -2], [54.8, 3, -9], [58.4, 11, -2]);
      const foot = shifts(MINUTE, [5.2, 0.9], [16.4, -0.45], [21.7, -0.95], [33.5, 0.3], [41.9, 1], [53.6, -0.25]);
      const sigh = (t: number) => pulse(t, 12.6, 14.2, 14.7, 17.4) + 0.7 * pulse(t, 51, 52.3, 52.6, 54.8);
      const bowed = over(MINUTE, [0, 0.4], [9, 0.8], [14.4, 0.1], [20, 0.7], [25.5, 0], [33, 0.9], [40, 1], [47, 0.1], [52.5, 0.2], [57, 0.6]);
      return (p: Pose, t: number, u: number) => {
        // the hands one over the other, low, the head down. Once a breath that goes deep, once the back of a hand to the nose, a foot set back and forward again
        const b = breath(u, 14), s = sigh(t), n = bowed(t), wipe = pulse(t, 34.6, 35.7, 37.3, 38.7), rub = pulse(t, 35.7, 36.2, 36.4, 36.9), grip = pulse(t, 28.6, 29.2, 30.4, 31.6);
        const [back, up1] = stepped(t, 44, 44.6, 0.022), [on, up2] = stepped(t, 8.6, 9.2, 0.02), away = t < 30 ? 1 - on : back;
        p.hips(0, -0.016 + 0.003 * s, -0.004 - 0.008 * s, 1 + 0.8 * n, 0, 0);
        p.spine(5 + 4 * n - 1.4 * b - 5 * s + 2 * wipe, 0, 0);
        p.head(19 + 6 * n + 0.8 * b - 6 * s + 3 * wipe - 5 * rub, -5 * wipe + 3 * rub, 2 - 4 * wipe);
        p.arm('L', { ...REST, wrist: [10, 0, 0], shrug: 1.5 + b + 5 * s });
        p.arm('R', { ...REST, wrist: [lerp(10, 4, wipe), 0, 0], shrug: 1.5 + b + 5 * s + 3 * wipe });
        p.reach('L', { at: [0.005, -0.045 + 0.004 * grip, 0.155], space: 'hips', elbow: [1, -0.5, -0.4], roll: -40 });
        p.reach('R', { at: [0.056, -0.006 + 0.004 * grip, 0.19], space: 'hips', elbow: [1, -0.5, -0.4], roll: -40, mix: 1 - wipe });
        p.reachOver('R', { at: [0.075 - 0.02 * rub, -0.045, 0.15], space: 'head', elbow: [0.7, -1, 0.1], roll: 20, mix: wipe });
        p.fingers('L', 0.35 + 0.12 * grip).fingers('R', lerp(0.68 + 0.14 * grip, 0.42, wipe));
        p.foot('L', { x: 0.05, z: 0.012, yaw: 15 });
        p.foot('R', { x: -0.05 - 0.012 * away, y: up1 + up2, z: -0.01 - 0.055 * away, yaw: 13 + 9 * away });
        shiftWith(p, foot(u));
        lookWith(p, look(u), 0.22, 0);
      };
    })(),
  },

  SitCold: {
    label: 'Sit in the cold',
    group: 'Basics',
    duration: MINUTE,
    loop: true,
    fn: (() => {
      const look = looks(MINUTE, [3.3, 20, 5], [6.1, 4, -8], [13.2, 0, -14], [20.4, -26, 10], [24.6, -10, -3], [28, -3, -9], [31.8, 4, -14], [43.3, 12, 2], [45.6, 38, 12], [49.4, 8, -4], [55.7, -7, -12]);
      const rock = shifts(MINUTE, [9.5, 0.8], [22, -0.6], [31, 0.2], [44.2, -0.8], [57, 0]);
      const fit = over(MINUTE, [0, 0.15], [5.5, 0.1], [7, 1], [8.2, 0.7], [10, 0.1], [21, 0.1], [22.6, 0.8], [23.6, 1.1], [25.5, 0.2], [34, 0.1], [45, 0.1], [46.4, 0.7], [48.2, 0.1], [57, 0.1]);
      return (p: Pose, t: number, u: number) => {
        // the knees drawn up, both arms folded in between them and the chest, all of it as small as it goes. It shivers in fits, rubs its arms once, blows into its hands once, and rocks a while
        const b = breath(u, 15), k = fit(t), tr = k * sin(t * TAU * 9), w = rock(u).k, rub = pulse(t, 14.4, 15.2, 18.4, 19.4), r = rub * sin((t - 14.4) * TAU * 1.5);
        // (the left arm lies over the right one: up first, and down last)
        const cups = { L: pulse(t, 35, 36, 41.5, 42.7), R: pulse(t, 35.6, 36.6, 40.9, 41.8) }, cup = cups.R, blow = pulse(t, 36.7, 37.2, 38, 38.5) + pulse(t, 39.3, 39.8, 40.5, 41), to = pulse(t, 49.8, 51.2, 51.8, 53) + 0.8 * pulse(t, 53, 54.2, 54.6, 56);
        p.hips(0.002 * tr, -0.9 - 0.002 * b, -0.1 - 0.012 * to, -6 + 5 * to - 1.5 * k, 0, 1.2 * w);
        p.spine(21 - 1.6 * b + 4 * k + 0.6 * tr + 3 * cup, -2 * w, 1.6 * w);
        p.head(5 + 0.8 * b + 5 * k - 4 * to + 7 * cup + 4 * blow, 1.4 * tr, 2 - 3 * w);
        for (const side of ['L', 'R'] as const) {
          const L = side === 'L', g = L ? 1 : -1, cup = cups[side];
          p.arm(side, { ...REST, wrist: [20 * (1 - cup), 0, 0], shrug: 7 + 5 * k + b + 0.8 * tr });
          p.reach(side, { at: [L ? -0.08 : -0.06, (L ? 0.0 : -0.075) + 0.022 * g * r, L ? 0.265 : 0.2], space: 'chest', elbow: [0.8, -1, 0.2], mix: 1 - cup });
          p.reachOver(side, { at: [0.045, -0.075 - 0.006 * blow, 0.17], space: 'head', elbow: [0.6, -1, 0.1], roll: 60, mix: cup });
        }
        p.fingers('both', lerp(0.5, 0.42, cup));
        p.foot('L', { x: -0.02, z: 0.42 + 0.006 * w, yaw: 8 });
        p.foot('R', { x: 0.02, z: 0.45, yaw: 10 + 5 * pulse(t, 27, 27.6, 28.4, 29) });
        lookWith(p, look(u), 0.18, 0);
      };
    })(),
  },

  LieSick: {
    label: 'Lie ill',
    group: 'Feel',
    duration: 20,
    loop: true,
    fn: (() => {
      // (a head that is heavy: it goes over slowly and stays there)
      const roll = over(20, [0, 14], [4.2, 14], [6.4, 38], [10.8, 40], [13.4, 4], [15.2, -6], [17.4, -4], [19.2, 13]), shallow = over(20, [0, 0.8], [5, 1.1], [9, 0.7], [12.5, 1.3], [16, 0.8]);
      return (p: Pose, t: number, u: number) => {
        // on the back under the cover, short breaths high in the chest; the head turns to whoever is there and back, and the hand on the belly comes up a little for them and is let fall
        const hand = pulse(t, 7.4, 8.6, 9, 9.7);
        ill(p, shallow(t) * breath(u, 9), roll(t), hand);
        p.fingers('L', 0.42 - 0.24 * hand);
      };
    })(),
  },

  LastBreath: {
    label: 'The last breath',
    group: 'Feel',
    duration: 14,
    loop: false,
    fn: (() => {
      // each breath further from the one before: let out, let out, and once more all the way in
      const air = curve([[0, -0.8], [0.5, 0.7], [1.5, -0.9], [2.7, -1], [3.2, 0.5], [4.2, -1], [LAST.drawn, -1.05], [LAST.full, 1.9], [LAST.full + 0.5, 1.8], [LAST.out, -1.7], [14, -1.7]]);
      const roll = curve([[0, 14], [3, 15], [LAST.drawn, 13], [LAST.full, 8], [LAST.out - 0.6, 11], [LAST.out + 0.9, 45], [LAST.out + 1.5, 47], [14, 47]]);
      return (p: Pose, t: number) => {
        // the head sinks to the side as the breath is out, and the hand slides off the belly and lies there open
        const up = pulse(t, LAST.drawn, LAST.full, LAST.full + 0.4, LAST.out), gone = smoothstep(LAST.out - 0.1, LAST.out + 1.1, t), slack = gone * gone, lies = settle(t - LAST.out - 1.1, 2.6, 8);
        ill(p, air(t), roll(t), 0.35 * up, slack);
        p.spine(3 - 1.7 * air(t) - 4 * up, 0, 1.5);
        p.head(4 + 0.9 * air(t) - 9 * up - 3 * slack, roll(t), 0.12 * roll(t) + 2 * lies);
      };
    })(),
  },

  SitBedside: {
    label: 'Sit by a bed',
    group: 'Basics',
    duration: 30,
    loop: true,
    with: [{ clip: 'LieSick', left: -0.12, ahead: -0.42, yaw: -90 }],
    fn: (() => {
      const look = looks(30, [3.2, -2, -4], [8.1, -34, -10], [11.6, -46, 2], [14.9, 0, 0], [21.3, 5, 6], [25.8, -4, -6]), lean = shifts(30, [6.4, -0.6], [17.8, 0.8], [27.2, 0]);
      return (p: Pose, t: number, u: number) => {
        // on the edge, turned round to whoever lies there with their head to the left: one hand on the bed behind, the other in the lap for them to have; away once, to the floor, and back
        const b = breath(u, 8), w = lean(u).k, d = 0.512, s = pulse(t, 17.6, 19, 19.5, 21.6);
        p.hips(0, -d + 0.03, -0.05, -3, 12, 0);
        p.spine(9 - 1.3 * b - 4 * s, 24, -5 + 2.5 * w);
        p.head(11 + 0.8 * b - 3 * s, 27, 3 - 3 * w);
        p.arm('L', { ...REST, wrist: [-62, 0, 0], shrug: 7 + b + 3 * s }).arm('R', { ...REST, shrug: 2 + b + 3 * s });
        p.reach('L', { at: [0.27, 0.005, -0.12], space: 'hips', elbow: [1, 0.2, -0.8], roll: -20 });
        p.reach('R', { at: [0.02, 0.075, 0.2], space: 'hips', elbow: [1, -0.4, -0.3], roll: -45 });
        p.fingers('L', 0.1).fingers('R', 0.4);
        p.foot('L', { x: 0.09, z: d - 0.02, yaw: 26 });
        p.foot('R', { x: -0.02, z: d + 0.03, yaw: 12 });
        lookWith(p, look(u), 0.24, 0);
      };
    })(),
  },

  LowerRope: {
    label: 'Let down on a rope',
    group: 'Work',
    duration: ROPE.round,
    loop: true,
    fn: (() => {
      // (with the rope while it is shut, at one speed; open and quick on the way back)
      const along = (u: number): number => { u -= Math.floor(u); return u < ROPE.shut ? u / ROPE.shut : 1 - smoothstep(0, 1, (u - ROPE.shut) / (1 - ROPE.shut)); };
      const held = (u: number): number => { u -= Math.floor(u); return pulse(u, 0, 0.05, ROPE.shut - 0.06, ROPE.shut) + (u > 0.95 ? smoothstep(0.95, 1, u) * 0.4 : 0); };
      return (p: Pose, _t: number, u: number) => {
        // leaned back against a weight that goes down slowly, the feet well apart; the rope goes out through the hands, and one always has it
        const w = u * TAU, sL = along(u), sR = along(u + 0.5), hL = held(u), hR = held(u + 0.5), give = sin(2 * w - 0.6);
        p.hips(0.006 * sin(w), -0.1 - 0.008 * give, -0.1 - 0.012 * give, 3 - 1.5 * give, 4 * (sL - sR), 0);
        p.spine(9 - 2 * give, 5 * (sL - sR), 0);
        p.head(20 + 1.5 * give, -3 * (sL - sR), 0);
        for (const [side, k, h, x] of [['L', sL, hL, 0.022], ['R', sR, hR, -0.022]] as const) {
          const T = mix3(ROPE.near, ROPE.far, k), off = Math.sign(x) * 0.085 * (1 - h);
          p.arm(side, { ...REST, shrug: 2 + 2 * h });
          p.reach(side, { at: [(Math.abs(x) + Math.abs(off)) / p.size, (T[1] + 0.03 * (1 - h)) / p.size, T[2] / p.size], space: 'world', point: 'grip', elbow: [0.8, -0.8, -0.3], roll: -20 });
          p.fingers(side, lerp(0.3, 0.95, Math.min(1, h)));
        }
        p.foot('L', { x: 0.13, z: 0.17, yaw: 14 });
        p.foot('R', { x: -0.14, z: -0.13, yaw: 26 });
      };
    })(),
  },

  PileStone: {
    label: 'Lay a stone on a mound',
    group: 'Work',
    duration: LAID.round,
    loop: true,
    fn: (() => {
      const D = LAID.round, { on, down } = LAID;
      const path = (keys: [number, ...V3][]) => { const f = [1, 2, 3].map((i) => curve(keys.map((k): [number, number] => [k[0] / D, k[i]]), true)); return (t: number): V3 => [f[0](t / D), f[1](t / D), f[2](t / D)]; };
      // the mound is ahead of the knees, its top at half a metre; the stones lie at the right
      const right = path([[0, -0.1, 0.4, 0.4], [0.5, -0.19, 0.38, 0.32], [on - 0.15, -0.33, 0.1, 0.2], [on + 0.15, -0.33, 0.09, 0.2], [2.1, -0.24, 0.4, 0.27], [2.7, -0.07, 0.52, 0.42], [down, -0.06, 0.43, 0.47], [3.8, -0.06, 0.43, 0.475], [4.6, -0.11, 0.42, 0.42]]);
      const left = path([[0, 0.12, 0.38, 0.44], [0.6, 0.1, 0.37, 0.45], [on, 0.09, 0.38, 0.44], [2.1, 0.06, 0.47, 0.38], [2.7, 0.075, 0.5, 0.43], [down, 0.075, 0.43, 0.48], [3.8, 0.075, 0.43, 0.485], [4.5, 0.17, 0.33, 0.45], [5.2, 0.15, 0.34, 0.46]]);
      return (p: Pose, t: number, u: number) => {
        // over to the side for it with the other hand on the mound, up with it and across, down with both hands; pressed home, and left there a moment
        const get = pulse(t, 0.4, on - 0.2, on + 0.15, 2.4), lay = pulse(t, 2.2, down, 3.9, 4.8), press = pulse(t, 3.2, 3.4, 3.5, 3.75), still = pulse(t, 4.2, 4.8, 5.3, D), b = breath(u, 2);
        p.hips(-0.05 * get, -0.55 - 0.055 * get - 0.004 * b, -0.03 - 0.02 * get + 0.01 * lay, 17 + 9 * get + 6 * lay, -12 * get, 7 * get);
        p.spine(18 + 7 * get + 7 * lay + 4 * press - 1.5 * b, -9 * get, 6 * get);
        p.head(9 - 3 * get + 3 * lay + 5 * still, -16 * get, 2 * still);
        const R = right(t), L = left(t);
        p.arm('R', { ...REST, shrug: 3 + b, wrist: [10, 0, 0] }).arm('L', { ...REST, shrug: 3 + b, wrist: [lerp(-30, 6, lay), 0, 0] });
        p.reach('R', { at: [-R[0], R[1] - 0.012 * press, R[2]], space: 'world', elbow: [1, 0.1, -0.5], roll: 20 });
        p.reach('L', { at: [L[0], L[1] - 0.012 * press, L[2]], space: 'world', elbow: [1, 0.1, -0.5], roll: 20 });
        p.fingers('R', lerp(0.22, 0.6, pulse(t, on - 0.1, on + 0.15, 3.7, 4))).fingers('L', lerp(0.15, 0.45, pulse(t, 2.2, 2.6, 3.6, 4.1)));
        p.foot('L', { x: 0.1, ...KNELT });
        p.foot('R', { x: -0.1, ...KNELT });
      };
    })(),
  },

  TakeSlow: {
    label: 'Take what is held out, slowly',
    group: 'Act',
    duration: TAKEN.all,
    loop: false,
    holds: true,
    fn: (() => {
      // half way the hand stops, and the eyes go up to whoever holds it; then the rest of the way, and both hands have it
      const out = curve([[0, 0], [0.35, 0.02], [TAKEN.half, 0.52], [1.6, 0.55], [2.1, 0.5], [TAKEN.on - 0.1, 1], [TAKEN.on + 0.3, 1], [4.5, 0], [TAKEN.all, 0]]);
      return (p: Pose, t: number) => {
        const c = clamp(out(t), 0, 1), near = smoothstep(TAKEN.on + 0.25, 4.5, t), up = pulse(t, 1.35, 1.65, 2.1, 2.5) + 0.7 * pulse(t, 3.3, 3.6, 3.8, 4.2), b = breath(t / TAKEN.all, 3), tr = 0.5 * c * sin(t * TAU * 6) * (1 - near);
        hollow(p, b);
        p.hips(0, -0.045 - 0.006 * c, -0.035 + 0.05 * c, 6 + 4 * c, 0, 0);
        p.spine(17 - 3 * c + 3 * near - 1.5 * b, 5 * c, 0);
        p.head(8 + 5 * near - 13 * up, -2 * c, 0);
        p.arm('R', { ...REST, shrug: 5, wrist: [-8 * c, 0, 0] }).arm('L', { ...mixed(near), shrug: 5 });
        bread(p, 0, near);
        p.reachOver('R', { at: [0.06, -0.06 + 0.002 * tr, 0.44], space: 'chest', elbow: [0.4, -1, 0], roll: 98, mix: c });
        p.fingers('R', lerp(lerp(0.5, 0.12, smoothstep(0.4, 1.4, t)), 0.55, smoothstep(TAKEN.on - 0.05, TAKEN.on + 0.2, t))).fingers('L', 0.5);
      };
    })(),
  },

  EatHungry: {
    label: 'Eat as one who has gone hungry',
    group: 'Act',
    duration: 9,
    loop: true,
    fn: (() => {
      const look = looks(9, [0.1, 0, 0], [5.3, 24, 6], [6.5, -18, 5], [7.4, 0, 0]);
      return (p: Pose, t: number, u: number) => {
        // three mouthfuls one on the other, torn off, the hands hardly down between; then with the mouth full up and round: does nobody want it back? The hands keep it close
        const up = pulse(t, 0.1, 0.5, 1, 1.35) + pulse(t, 1.7, 2.05, 2.5, 2.85) + pulse(t, 3.1, 3.45, 4, 4.5) + 0.3 * pulse(t, 5.4, 5.8, 7, 7.6);
        const tear = [0.95, 2.45, 3.95].reduce((n, a) => n + pulse(t, a - 0.22, a - 0.04, a, a + 0.22), 0), swallow = pulse(t, 7.4, 7.65, 7.75, 8.1), b = breath(u, 4);
        hollow(p, b);
        bread(p, clamp(up, 0, 1), 1, tear);
        p.head(15 - 9 * tear - 10 * pulse(t, 5.1, 5.5, 7, 7.7) - 6 * swallow + 0.8 * b, 5 * tear, 5 * tear);
        p.fingers('both', 0.62);
        lookWith(p, look(u), 0.2, 0);
      };
    })(),
  },

  WalkLaden: {
    label: 'Walk uphill with a load',
    group: 'Move',
    duration: 1.3,
    loop: true,
    speed: LADEN,
    paced: true,
    fn: (() => {
      // bent under a load on the back and into the slope: short steps, each knee pushed straight in its turn, the fists on the straps
      const walk = going(fitted({ ...goingAt('walk', LADEN), time: 1.3, down: 0.68, ahead: 0.56, ride: -0.1, sink: 0.03, lean: [19, 21], heel: [-3, 0.6, 34, 0], thigh: [0, 0, 0, 0, 34, 56, 48], knee: [0, 0, 0, 0, 78, 70, 44], turn: [5, 4], sway: 0.04, list: 4 }));
      return (p: Pose, t: number, u: number) => {
        walk(p, t, u);
        const a = u * TAU, heave = sin(2 * a - 0.7);
        p.head(-15 + 2.5 * heave, 2 * sin(a), 0);
        for (const side of ['L', 'R'] as const) {
          p.arm(side, { ...REST, shrug: 5 - 1.5 * heave });
          p.reach(side, { at: [0.125, 0.0 + 0.006 * heave, 0.155], space: 'chest', elbow: [0.7, -1, -0.1], roll: 35 });
        }
        p.fingers('both', 1);
      };
    })(),
  },

  PlayGround: {
    label: 'Play on the ground',
    group: 'Basics',
    duration: 24,
    loop: true,
    fn: (() => {
      // something small is pushed along a road in the dirt, out, round and back; then earth is drawn together with both hands and patted; then it is looked at
      const D = 24, X = over(D, [0, 0.16], [2.2, 0.3], [4.2, 0.12], [5.6, -0.12], [7.4, 0.02], [9, 0.2], [11, 0.12], [13, 0.2], [14.4, 0.09], [15.6, 0.19], [16.8, 0.08], [22.4, 0.15]), Z = over(D, [0, 0.36], [2.2, 0.48], [4.2, 0.62], [5.6, 0.55], [7.4, 0.4], [9, 0.38], [11, 0.44], [13, 0.52], [14.4, 0.46], [15.6, 0.5], [16.8, 0.46], [22.4, 0.36]);
      const look = looks(D, [0.5, 0, 0], [10, 8, 14], [11.4, 0, 0], [20.2, -30, 26], [22.3, 0, 0]), tilt = shifts(D, [1, -0.5], [4.8, 0.7], [8.4, 0], [18, -0.5], [21, 0.2]);
      return (p: Pose, t: number, u: number) => {
        const b = breath(u, 8), w = tilt(u).k, gather = pulse(t, 11.2, 12.4, 19, 20.4), pats = [17.4, 17.9, 18.4].reduce((n, a) => n + pulse(t, a - 0.18, a - 0.08, a - 0.06, a + 0.04), 0), sit = pulse(t, 19.4, 20.6, 22, 23.4), far = clamp((Z(t) - 0.36) / 0.26, 0, 1), hop = pulse(t, 9.6, 10, 10.4, 10.8);
        p.hips(0.02 * w, -0.66 - 0.04 * sit - 0.003 * b + 0.05 * far, -0.33 - 0.05 * sit + 0.1 * far, 30 - 16 * sit + 9 * far, 0, 2 * w);
        p.spine(27 - 13 * sit + 3 * far - 1.5 * b, -4 * w, 3 * w);
        p.head(-3 - 6 * sit + 0.8 * b, 3 * w, 6 * w);
        p.arm('R', { ...REST, wrist: [-12, 0, 0], shrug: 4 + b }).arm('L', { ...REST, wrist: [lerp(-58, -12, gather), 0, 0], shrug: 5 + b });
        // (the right hand has the road to itself; the left one holds the child up, and comes in to help with the heap)
        p.reach('R', { at: [X(t), 0.055 + 0.06 * pats + 0.09 * hop + 0.03 * gather, Z(t)], space: 'world', elbow: [1, -0.1, -0.4], roll: -30, mix: 1 - sit });
        p.reach('L', { at: mix3([0.27, 0.045, 0.24], [X(t) + 0.02, 0.085 + 0.06 * pats, Z(t) + 0.01], gather), space: 'world', elbow: [1, -0.1, -0.4], roll: -30, mix: 1 - sit });
        for (const side of ['L', 'R'] as const) p.reachOver(side, { at: [0.13, -0.06, 0.24], space: 'hips', elbow: [0.8, -1, -0.5], roll: -60, mix: sit });
        p.fingers('R', lerp(0.6, 0.22, gather)).fingers('L', 0.2);
        p.foot('L', { x: 0.13, ...KNELT });
        p.foot('R', { x: -0.13, ...KNELT });
      };
    })(),
  },
} satisfies Record<string, ClipDef>;
