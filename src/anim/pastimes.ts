import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import { DETONATOR, GLASSPIPE } from '../props/oddments';
import { ACCORDION, BAGPIPES, SKIPROPE } from '../props/pastimes';
import { type ClipDef, type ClipMark, type ClipPlace, type GunWork } from './gait';
import { headed } from './arts';
import { at, unit } from './chores';
import { breath, looks, lookWith } from './living';
import { curve, Pose } from './pose';
import { pulse, REST, stand, V3, weigh } from './story';

/**
 * What few do and somebody does: two flags that spell, a bubble of glass at the end of a pipe, the bar of a detonator; a
 * rope skipped over, a kite let up, the bagpipes and the accordion; a chest listened to; a rod that finds water, litter
 * picked up without bending, leaves blown next door. Each is posed to its thing
 * (`props/oddments.ts`, `props/pastimes.ts`).
 */
const sin = Math.sin, cos = Math.cos;
/** How much taller the body is than the usual one, -1 (1.55 m) to 1 (1.95 m). */
const tall = (p: Pose) => clamp((p.size - 0.963) / 0.11, -2.4, 1.6);
const add = (a: V3, b: readonly number[], k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** When what is done in each, seconds. */
export const PASTIMES = {
  /** A letter's time, and the word that is spelt: where the right flag is and where the left, in eighths of the way round from straight down, by the signaller's own right hand first. */
  Signal: { letter: 0.95, word: [[2, 6], [0, 5], [2, 4], [1, 5], [3, 6], [0, 8]] as const },
  Blow: { puffs: [[0.7, 2.3], [3.5, 5.0]] as const },
  Plunge: { down: 1.92 },
  SkipRope: { turn: 0.5 },
  PickLitter: { shut: 1.3, open: 2.85, end: 4.4 },
};
/** Where the litter lies. */
const LITTER: V3 = [-0.13, 0, 0.62];
/** The mouth of what it is put into. */
const BIN: V3 = [0.42, 0.72, 0.8];
/** Where the box of the detonator stands. */
const BOX: V3 = [0, 0, 0.1];
/** How far down its bar is, by the second. */
const driven = curve([[0, 0], [1.62, 0], [1.74, 0.12], [PASTIMES.Plunge.down, 1], [4.6, 1]]);
/** How far the glass is blown. */
const blown = curve([[0, 0.12], [0.7, 0.12], [1.5, 0.42], [2.3, 0.62], [3.5, 0.55], [4.3, 0.85], [5, 1], [6.2, 0.7], [7.4, 0.16], [8, 0.12]]);
const puffing = (t: number) => PASTIMES.Blow.puffs.reduce((s, [a, b]) => Math.max(s, pulse(t, a - 0.12, a + 0.1, b - 0.15, b + 0.1)), 0);
/** How far the bellows of the accordion are drawn, over its loop: out, in, two short ones and in. */
export const drawn = curve([[0, 0.05], [0.24, 0.92], [0.47, 0.12], [0.58, 0.55], [0.69, 0.2], [0.8, 0.62], [1, 0.05]], true);
/** How hard the bag of the pipes is pressed. */
const squeezed = (u: number) => 0.5 + 0.5 * sin(u * TAU * 2 + 0.5);
/** How far the rod dips, over its loop: a tremble first, and then it is sure. */
const dips = curve([[0, 0], [0.42, 0], [0.47, 0.14], [0.5, 0.05], [0.62, 1], [0.82, 1], [0.95, 0.04], [1, 0]], true);
/** How the kite slips and comes back. */
const slip = (u: number) => 0.5 * sin(u * TAU) + 0.32 * sin(u * TAU * 2 + 1);

export const PASTIME_CLIPS: Record<string, ClipDef> = {
  Signal: {
    label: 'Signal with two flags',
    group: 'Act',
    duration: PASTIMES.Signal.letter * PASTIMES.Signal.word.length,
    loop: true,
    fn: (() => {
      // each arm straight from the shoulder to one of the eight places, quickly, and held there to be read; the flag goes on in
      // the way of the arm; between two words both hang down
      const { letter: L, word } = PASTIMES.Signal, end = L * word.length;
      const way = (hand: 0 | 1) => curve([[0, hand ? 360 : 0], ...word.flatMap((w, i): [number, number][] => [[i * L + 0.32, w[hand] * 45], [Math.min(end, (i + 1) * L), w[hand] * 45]])]);
      const right = way(0), left = way(1), high = (a: number) => clamp(1 - Math.abs(a - 180) / 90, 0, 1);
      return (p: Pose, t: number, u: number) => {
        const r = right(t), l = left(t), hr = high(r), hl = high(l);
        stand(p);
        p.hips(0, -0.012, 0, 0, 0, 0);
        p.spine(-1 + 0.5 * breath(u, 2), 0, 1.6 * (hr - hl));
        p.head(-1, 0, 0);
        for (const side of ['L', 'R'] as const) {
          // round from straight down by the right hand: to the right, up, to the left. `d` is the way of the arm, `q` the side of the thumb, the palm being ahead all the way
          const s = side === 'L' ? 1 : -1, a = (side === 'L' ? l : r) * DEG, h = side === 'L' ? hl : hr, hang = clamp(1 - 6 * sin(a / 2) ** 2, 0, 1);
          const d: V3 = [-sin(a), -cos(a), 0], q: V3 = [s * cos(a), -s * sin(a), 0], c = cos(55 * DEG), k = sin(55 * DEG);
          p.arm(side, { ...REST, shrug: 2 + 13 * h });
          const hand = add([s * (0.185 - 0.02 * h), 1.425 + 0.05 * h, 0.03], unit([d[0], d[1], 0.16 + 0.1 * hang]), 0.545);
          p.reach(side, { at: at(side, add(hand, [s * 0.05 * hang, 0, 0.03 * hang])), space: 'world', point: 'grip', elbow: [0.5, -0.4 + 0.2 * h, -0.8] });
          p.grip(side, { up: unit([d[0] * c + q[0] * k, d[1] * c + q[1] * k, 0.12]), fwd: [d[0] * k - q[0] * c, d[1] * k - q[1] * c, 0] });
        }
        p.fingers('both', 1);
        p.foot('L', { x: 0.09, z: 0, yaw: 16 });
        p.foot('R', { x: -0.09, z: 0, yaw: 16 });
      };
    })(),
  },

  Blow: {
    label: 'Blow glass',
    group: 'Work',
    duration: 8,
    loop: true,
    fn: (() => {
      // the pipe from the lips down and ahead, the glass at its end near the ground: blown into, the cheeks round, and all the
      // while turned between the fingers, or the bubble would run off to one side; lowered to look how it has come out
      const low = curve([[0, 1], [0.35, 0.2], [0.6, 0], [2.4, 0], [2.7, 0.55], [3.1, 0.55], [3.4, 0], [5.1, 0], [5.5, 1], [7.3, 1], [8, 1]]);
      return (p: Pose, t: number, u: number) => {
        const k = clamp(low(t), 0, 1), f = puffing(t), K = p.size, s = sin(u * TAU);
        stand(p);
        weigh(p, 0.25 + 0.12 * s);
        const bent = 10 + 3 * f, nod = 12 + 6 * k;
        p.hips(0.01 + 0.004 * s, -0.045 - 0.01 * f, -0.02, 3, 0, 0);
        p.spine(bent - 2 * k, 0, 0);
        p.head(nod, 0, 0);
        // along the pipe, from the glass to the mouth; what is square to it, to the left and over it
        const U = unit([-0.15, 0.62 + 0.1 * k, -0.8]), X = unit([1, 0.15 / (0.62 + 0.1 * k), 0]), O: V3 = unit([0, -U[2], U[1]]), lips: V3 = [0.012 * k, -0.095 * k, 0.004 / K + 0.02 * k];
        const R = add(lips, U, -GLASSPIPE.mouth / K), L = add(R, U, GLASSPIPE.other / K), by = (v: V3) => headed(v, 3 + bent - 2 * k + nod, 0);
        // turned: over and back, the two hands together
        const roll = 24 * DEG * sin((t * TAU) / 1.6), about = (a: number): V3 => [X[0] * cos(a) + O[0] * sin(a), X[1] * cos(a) + O[1] * sin(a), X[2] * cos(a) + O[2] * sin(a)];
        p.arm('R', { ...REST, shrug: 4 }).arm('L', { ...REST, shrug: 1 });
        p.reach('R', { at: at('R', by(R)), space: 'mouth', point: 'grip', elbow: [1, -0.8, -0.1] });
        p.grip('R', { up: U, fwd: about(40 * DEG + roll) });
        p.reach('L', { at: at('L', by(L)), space: 'mouth', point: 'grip', elbow: [0.9, -0.9, -0.1] });
        p.grip('L', { up: U, fwd: about(142 * DEG + roll) });
        p.fingers('both', 0.92);
        p.foot('L', { x: 0.1, z: 0.11, yaw: 14 });
        p.foot('R', { x: -0.09, z: -0.1, yaw: 24 });
      };
    })(),
  },

  Plunge: {
    label: 'Push the plunger',
    group: 'Act',
    duration: 4.6,
    loop: false,
    fn: (() => {
      // down to the bar with both hands; a look along the wires, one behind, a breath; and down with the whole body on it, the
      // head in the shoulders and the eyes shut before it has happened; then up, slowly, to see whether it has
      const { down } = PASTIMES.Plunge;
      const bend = curve([[0, 0], [0.6, 0.75], [0.9, 0.8], [1.6, 0.7], [1.72, 0.74], [down, 1.22], [2.9, 1.25], [3.5, 0.6], [4.2, 0.03], [4.6, 0]]);
      const duck = curve([[0, 0], [1.75, 0], [down + 0.05, 1], [2.9, 0.95], [3.5, 0.2], [4.6, 0]]);
      const eyes = curve([[0, 0], [0.7, 0], [0.95, 1], [1.2, 0.9], [1.5, 0], [4.6, 0]]);
      return (p: Pose, t: number) => {
        const K = p.size, b = clamp(bend(t), 0, 1.3), h = clamp(duck(t), 0, 1), g = driven(t), big = tall(p), on = smoothstep(0.18, 0.62, t) * (1 - smoothstep(2.95, 3.5, t)), e = eyes(t), look = pulse(t, 3.3, 3.9, 4.6, 5);
        stand(p);
        p.hips(0, -0.03 - (0.21 + 0.055 * Math.max(-0.9, big)) * b, -0.03 - 0.09 * b, 8 + 21 * b, 0, 0);
        p.spine(4 + 25 * b + 5 * h, 7 * e, 0);
        p.head(-3 - 28 * b * (1 - h) + 17 * h - 4 * look, 30 * e, 0);
        for (const side of ['L', 'R'] as const) {
          const s = side === 'L' ? 1 : -1, y = DETONATOR.bar - DETONATOR.down * g;
          p.arm(side, { ...REST, shrug: 3 + 15 * h });
          p.reach(side, { at: at(side, [(s * DETONATOR.apart) / 2, y + 0.006, BOX[2] + DETONATOR.ahead], K), space: 'world', point: 'grip', elbow: [0.9, -0.1, -0.6], mix: on });
          p.grip(side, { up: [-s, 0, 0], fwd: unit([0, -0.55, 0.85]), mix: smoothstep(0.35, 0.85, on) });
        }
        p.fingers('both', lerp(0.35, 1, smoothstep(0.75, 1, on)));
        p.foot('L', { x: 0.13, z: 0.03, yaw: 20 });
        p.foot('R', { x: -0.13, z: -0.03, yaw: 20 });
      };
    })(),
  },

  SkipRope: {
    label: 'Skip a rope',
    group: 'Move',
    duration: PASTIMES.SkipRope.turn,
    loop: true,
    fn: (() => {
      // both feet off the ground as the rope goes under them, no higher than it needs; the wrists turn it, the elbows stay at
      // the ribs, and what comes down lands on the balls of the feet
      const air = 0.2; // of the round, each way from the middle of the jump
      const up = (u: number) => { const d = Math.abs(((u + 0.5) % 1) - 0.5); return d < air ? 0.049 * (1 - (d / air) ** 2) : -0.06 * sin((Math.PI * (d - air)) / (1 - 2 * air)); };
      return (p: Pose, _t: number, u: number) => {
        const y = up(u), a = u * TAU, off = Math.max(0, y), give = Math.max(0, -y) / 0.06;
        stand(p);
        p.hips(0, y - 0.03, 0.004, 3 + 3 * give, 0, 0);
        p.spine(1 + 2.5 * give, 0, 0);
        p.head(1 - 2 * give, 0, 0);
        for (const side of ['L', 'R'] as const) {
          const s = side === 'L' ? 1 : -1;
          p.arm(side, { ...REST, shrug: 2 + 2 * give });
          // the fists go round a small ring, half a turn ahead of the rope
          p.reach(side, { at: at(side, [(s * SKIPROPE.apart) / 2, 0.985 + 0.55 * y + 0.014 * cos(a), 0.17 + 0.016 * sin(a)]), space: 'world', point: 'grip', elbow: [0.3, -0.9, -0.8] });
          p.grip(side, { up: unit([s, 0.0, 0]), fwd: [0, 0, 1] });
        }
        p.fingers('both', 0.96);
        const toe = 16 + 22 * smoothstep(0, 0.02, off);
        p.foot('L', { x: 0.055, y: off, z: 0.01, yaw: 8, pitch: lerp(4, toe, clamp(off / 0.02 + 0.35, 0, 1)) });
        p.foot('R', { x: -0.055, y: off, z: -0.01, yaw: 8, pitch: lerp(4, toe, clamp(off / 0.02 + 0.35, 0, 1)) });
      };
    })(),
  },

  FlyKite: {
    label: 'Fly a kite',
    group: 'Act',
    duration: 6,
    loop: true,
    fn: (() => {
      // the reel up before the shoulder, the other hand on the line now and then; leant back a little against the pull, a step
      // of the weight after the kite when it slips, a tug to bring it back, and the face up all the time
      const tug = curve([[0, 0], [0.3, 0], [0.36, 1], [0.44, 0.1], [0.5, 0.9], [0.6, 0], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const w = slip(u), k = tug(u), K = p.size, b = breath(u, 2);
        stand(p);
        weigh(p, 0.5 * w);
        p.hips(0.012 * w, -0.03 - 0.012 * k, -0.035 - 0.012 * k, -3 - 2 * k, 3 * w, 0);
        p.spine(-5 - 3 * k + 0.5 * b, 4 * w, 0);
        p.head(-23 + 2 * k, 4 * w, 0);
        p.arm('R', { ...REST, shrug: 5 }).arm('L', { ...REST, shrug: 4 });
        const R: V3 = [-0.13 + 0.01 * w, 1.36 - 0.05 * k + 0.004 * b, 0.42 - 0.06 * k];
        p.reach('R', { at: at('R', R), space: 'world', point: 'grip', elbow: [0.6, -1, 0] });
        p.grip('R', { up: [0, 1, 0], fwd: [0, 0, 1] });
        // the left has the line a forearm further up
        p.reach('L', { at: at('L', add(R, [0.012, 0.16 / K, 0.145 / K])), space: 'world', point: 'pinch', along: unit([-0.5, 0.62, 0.5]), elbow: [0.9, -0.9, 0], roll: 30 });
        p.fingers('R', 0.95).fingers('L', 0.75, 0.6, 0.55);
        p.foot('L', { x: 0.08, z: 0.09, yaw: 12 });
        p.foot('R', { x: -0.08, z: -0.1, yaw: 26 });
      };
    })(),
  },

  PlayBagpipes: {
    label: 'Play the bagpipes',
    group: 'Act',
    duration: 4,
    loop: true,
    fn: (() => {
      // upright, the bag under the left arm and the drones on that shoulder: the elbow presses while the mouth takes breath, the
      // mouth blows while the elbow rests, so the pipes never stop; the fingers are busy, one foot has the beat
      return (p: Pose, _t: number, u: number) => {
        const q = squeezed(u), K = p.size, beat = Math.max(0, sin(u * TAU * 4));
        stand(p);
        weigh(p, -0.35);
        p.hips(-0.008, -0.02, 0, -1, 3, 0);
        p.spine(-2 - 1.5 * (1 - q), 2, 1.5 * q);
        p.head(4, 6, 2);
        // the lips have the end of the blowpipe; the chanter stands plumb under it
        const [mx, my, mz] = BAGPIPES.mouth, R: V3 = [-mx, -my, -mz + 0.006 / K], by = (v: V3) => headed(v, 1 - 1.5 * (1 - q), 11);
        p.arm('R', { ...REST, shrug: 1 }).arm('L', { ...REST, shrug: 3 });
        p.reach('R', { at: at('R', by(R)), space: 'mouth', point: 'grip', elbow: [0.9, -1, -0.2] });
        p.grip('R', { up: [0, 1, 0], fwd: [0, 0, 1] });
        p.reach('L', { at: at('L', by(add(R, [0.004, BAGPIPES.other, 0]))), space: 'mouth', point: 'grip', elbow: [1.35 - 0.3 * q, -0.75, -0.1] });
        p.grip('L', { up: [0, 1, 0], fwd: unit([-0.6, 0, 0.8]) });
        const tap = (n: number, o: number) => 0.16 * Math.max(0, sin(u * TAU * n + o));
        p.fingers('R', 0.86 - tap(6, 0.4), 0.8 - tap(10, 1.1), 0.75).fingers('L', 0.84 - tap(8, 2), 0.78 - tap(6, 3), 0.75);
        p.foot('L', { x: 0.1, z: 0.05, yaw: 22, pitch: -7 * beat });
        p.foot('R', { x: -0.07, z: -0.03, yaw: 18 });
      };
    })(),
  },

  PlayAccordion: {
    label: 'Play the accordion',
    group: 'Act',
    duration: 4,
    loop: true,
    fn: (() => {
      // the case before the belly, its right end held still at the keys and the left drawn out from it and pushed home again; the
      // body goes with the bellows, from one foot to the other, and the head after it
      return (p: Pose, _t: number, u: number) => {
        const k = drawn(u), late = drawn(u - 0.05), w = 2 * late - 0.9, K = p.size, beat = Math.max(0, sin(u * TAU * 4));
        stand(p);
        weigh(p, 0.45 * w);
        p.hips(0.014 * w, -0.03 - 0.008 * beat, 0.004, -1, 4 * w, 0);
        p.spine(-2 - 2 * late, 2 * w, 2.5 * w);
        p.head(5, 7 * w, 3 * w);
        const R: V3 = [-0.168 * K, 1.17 * K, 0.215 * K], x = ACCORDION.apart + ACCORDION.drawn * k;
        p.arm('R', { ...REST, shrug: 3 }).arm('L', { ...REST, shrug: 2 + 2 * k });
        p.reach('R', { at: at('R', R, K), space: 'world', point: 'grip', elbow: [1, -0.9, -0.4] });
        p.grip('R', { up: [0, 1, 0], fwd: [0, 0, 1] });
        p.reach('L', { at: at('L', add(R, [x, 0, 0]), K), space: 'world', point: 'grip', elbow: [1, -0.8, -0.5] });
        p.grip('L', { up: [0, 1, 0], fwd: unit([0.12 * k, 0, 1]) });
        const tap = (n: number, o: number) => 0.2 * Math.max(0, sin(u * TAU * n + o));
        p.fingers('R', 0.62 - tap(8, 0), 0.55 - tap(12, 1), 0.5).fingers('L', 0.72 - tap(6, 1), 0.7, 0.6);
        p.foot('L', { x: 0.1, z: 0.02, yaw: 18 });
        p.foot('R', { x: -0.1, z: 0.0, yaw: 20, pitch: -8 * beat });
      };
    })(),
  },

  ListenChest: {
    label: 'Listen to a chest',
    group: 'Work',
    duration: 6,
    loop: true,
    fn: (() => {
      // bent to whoever stands or sits there, the disc put to one side of the breastbone and to the other, the left hand on
      // their shoulder; the head aside, the eyes on nothing: all of it is in the ears
      const over = curve([[0, 0], [2.3, 0], [2.45, 0.5], [2.6, 1], [5.4, 1], [5.6, 0.5], [5.8, 0], [6, 0]]), off = (t: number) => Math.max(pulse(t, 2.2, 2.38, 2.52, 2.7), pulse(t, 5.3, 5.48, 5.7, 5.9));
      const eyes = looks(6, [0, 0, 0], [1.2, 12, -8], [3.4, 0, 0], [4.2, -10, -10], [5.6, 0, 0]);
      return (p: Pose, t: number, u: number) => {
        const k = over(t), f = off(t), K = p.size, br = breath(u, 1), big = tall(p);
        stand(p);
        weigh(p, 0.3);
        p.hips(0.012, -0.035 - 0.012 * Math.max(0, big), -0.03, 6 + 3 * big, 0, 0);
        p.spine(10 + 4 * big + 0.5 * br, -2, 0);
        p.head(11, 9, 8);
        p.arm('R', { ...REST, shrug: 3 }).arm('L', { ...REST, shrug: 4 });
        p.reach('R', { at: at('R', [lerp(-0.075, 0.055, k), 1.27 + 0.006 * br, CHEST[2] - 0.035 - 0.05 * f], K), space: 'world', point: 'pinch', along: unit([0.12, 0.1, 1]), elbow: [0.9, -1, -0.1], roll: 12 });
        p.reach('L', { at: at('L', [0.19, 1.44, CHEST[2] + 0.05], K), space: 'world', point: 'grip', along: unit([-0.1, 0.05, 1]), elbow: [0.9, -0.8, -0.1], roll: -86 });
        p.fingers('R', 0.55, 0.45, 0.4).fingers('L', 0.22, 0.2, 0.2);
        p.foot('L', { x: 0.09, z: 0.09, yaw: 12 });
        p.foot('R', { x: -0.09, z: -0.1, yaw: 24 });
        lookWith(p, eyes(u), 0.05, 0);
      };
    })(),
  },
  Dowse: {
    label: 'Walk a divining rod',
    group: 'Act',
    duration: 6,
    loop: true,
    fn: (() => {
      // both arms of the fork in the fists before the belly, the eyes on its point; from foot to foot, slowly, over the ground;
      // and then it dips, the arms go after it and the brows after them
      return (p: Pose, _t: number, u: number) => {
        const k = dips(u), w = sin(u * TAU), K = p.size, b = breath(u, 2), tremble = k * 0.0025 * sin(u * TAU * 40);
        stand(p);
        weigh(p, 0.55 * w);
        p.hips(0.016 * w, -0.035 - 0.02 * k, -0.02 - 0.014 * k, 2 + 4 * k, 5 * w, 0);
        p.spine(5 + 6 * k + 0.5 * b, 4 * w, 0);
        p.head(12 + 6 * k, 2 * w, 0);
        const y = 1.03 - 0.035 * k + tremble, z = 0.31 + 0.02 * k, a = 7 * w * DEG;
        for (const side of ['L', 'R'] as const) {
          const s = side === 'L' ? 1 : -1, x = (s * 0.13) / K;
          p.arm(side, { ...REST, shrug: 2 + 3 * k });
          p.reach(side, { at: at(side, [x * cos(a) + z * sin(a), y, z * cos(a) - x * sin(a)]), space: 'world', point: 'grip', elbow: [0.6, -0.9, -0.5] });
          p.grip(side, { up: [0, 1, 0], fwd: [sin(a), 0, cos(a)] });
        }
        p.fingers('both', 0.98);
        p.foot('L', { x: 0.09, z: 0.1, yaw: 12, pitch: 5 * Math.max(0, -w) });
        p.foot('R', { x: -0.09, z: -0.1, yaw: 20, pitch: 5 * Math.max(0, w) });
      };
    })(),
  },

  PickLitter: {
    label: 'Pick up litter',
    group: 'Work',
    duration: PASTIMES.PickLitter.end,
    loop: true,
    fn: (() => {
      // the claws put to the ground ahead and shut; what they have is swung over to a bin on the left, at the end of the tube
      // all the way, and let go; and the next one is in sight already
      const lay = curve([[0, 0.55], [0.6, 0.95], [1.0, 1], [1.45, 1], [2.0, 0.4], [2.6, 0], [3.2, 0], [3.9, 0.3], [PASTIMES.PickLitter.end, 0.55]]), over = curve([[0, 0], [1.5, 0], [2.5, 1], [3.1, 1], [4.1, 0], [PASTIMES.PickLitter.end, 0]]);
      return (p: Pose, t: number, u: number) => {
        const d = clamp(lay(t), 0, 1), o = clamp(over(t), 0, 1), K = p.size, big = tall(p), b = breath(u, 1);
        stand(p);
        weigh(p, -0.35 + 0.9 * o);
        p.hips(0.014 * (2 * o - 1), -0.035 - (0.03 + 0.016 * Math.max(0, big)) * d, -0.02 - 0.03 * d, 4 + 8 * d, 14 * o, 0);
        p.spine(6 + 12 * d + 0.5 * b, 15 * o - 4 * d, 0);
        p.head(12 - 2 * d - 2 * o, 8 * o - 4, 0);
        // metres of the ground, whoever does it: the litter and the bin are where they are and the tube is as long as it is.
        // The claws first, then the fist as high as is easy and as far behind them as the tube is long
        const claws: V3 = [lerp(LITTER[0], BIN[0], o), lerp(0.03 + 0.34 * (1 - d), BIN[1] + 0.07, o), lerp(LITTER[2], BIN[2], o)], high = Math.min(0.92, lerp(0.84, 1.04, o) * K), x = lerp(-0.25, -0.15, o) * K;
        const dx = claws[0] - x, dy = claws[1] - high, dz = Math.sqrt(Math.max(0.04, 0.81 - dx * dx - dy * dy)), out = unit([dx, dy, dz]), lift: V3 = unit([-out[0] * out[1], 1 - out[1] * out[1], -out[2] * out[1]]);
        const R = add(add(claws, out, -0.9), lift, -0.05);
        p.arm('R', { ...REST, shrug: 2 + 3 * o }).arm('L', { ...REST, shrug: 2 });
        p.reach('R', { at: at('R', R, K), space: 'world', point: 'grip', elbow: [0.9, -0.6, -0.7] });
        p.grip('R', { up: lift, fwd: out });
        p.reach('L', { at: at('L', [0.29 + 0.03 * o, 0.88, -0.02 - 0.05 * o]), space: 'world', point: 'grip', elbow: [0.6, 0, -1] });
        p.fingers('R', 0.95).fingers('L', 0.4);
        p.foot('L', { x: 0.1, z: 0.09, yaw: 16 });
        p.foot('R', { x: -0.09, z: -0.1, yaw: 22 });
      };
    })(),
  },

  BlowLeaves: {
    label: 'Blow leaves',
    group: 'Work',
    duration: 3.6,
    loop: true,
    fn: (() => {
      // the tube low ahead and from side to side in a long even sweep that comes from the hips, the free arm out a little for the
      // balance; the head goes ahead of it to what still lies there
      return (p: Pose, _t: number, u: number) => {
        const w = sin(u * TAU), next = sin(u * TAU + 0.6), b = breath(u, 1);
        stand(p);
        weigh(p, 0.5 * w);
        p.hips(0.018 * w, -0.03, -0.012, 2, 9 * w, 0);
        p.spine(4 + 0.5 * b, 9 * w, 0);
        p.head(13, 9 * next - 6 * w, 0);
        const yaw = (6 + 24 * w) * DEG, dip = 24 * DEG, out: V3 = [sin(yaw) * cos(dip), -sin(dip), cos(yaw) * cos(dip)], lift: V3 = [sin(yaw) * sin(dip), cos(dip), cos(yaw) * sin(dip)];
        p.arm('R', { ...REST, shrug: 3 }).arm('L', { ...REST, shrug: 1 + w });
        p.reach('R', { at: at('R', [-0.245 + 0.075 * w, 0.985, 0.17 + 0.05 * w]), space: 'world', point: 'grip', elbow: [0.6, -0.4, -1] });
        p.grip('R', { up: lift, fwd: out });
        p.reach('L', { at: at('L', [0.34 + 0.02 * w, 0.92, 0.06 - 0.05 * w]), space: 'world', point: 'grip', elbow: [0.6, 0, -1] });
        p.fingers('R', 0.96).fingers('L', 0.35);
        p.foot('L', { x: 0.1, z: 0.06, yaw: 16 });
        p.foot('R', { x: -0.1, z: -0.07, yaw: 22 });
      };
    })(),
  },
};
/** The breast that is listened to: whoever it is stands or sits here, face to face. */
const CHEST: V3 = [0, 1.27, 0.5];

const beats = (n: number, T: number, f: (u: number) => number): [number, number][] => Array.from({ length: n + 1 }, (_, i) => [(i / n) * T, f(i / n)]);
/** What moves on the things. */
export const PASTIME_PARTS: Record<string, GunWork[]> = {
  Blow: [{ prop: 'glasspipe', part: 'bubble', keys: beats(40, 8, (u) => clamp(blown(u * 8), 0, 1)) }],
  Plunge: [{ prop: 'detonator', part: 'plunger', keys: beats(92, 4.6, (u) => clamp(driven(u * 4.6), 0, 1)) }],
  SkipRope: [{ prop: 'skippingrope', part: 'rope', keys: [[0, 0], [PASTIMES.SkipRope.turn, 1]] }],
  Dowse: [{ prop: 'diviningrod', part: 'point', keys: beats(48, 6, (u) => clamp(dips(u), 0, 1)) }],
  PickLitter: [{ prop: 'litterpicker', part: 'claw', keys: [[0, 0], [PASTIMES.PickLitter.shut - 0.25, 0], [PASTIMES.PickLitter.shut, 1], [PASTIMES.PickLitter.open, 1], [PASTIMES.PickLitter.open + 0.16, 0], [PASTIMES.PickLitter.end, 0]] }],
  FlyKite: [{ prop: 'kite', part: 'kite', keys: beats(36, 6, (u) => slip(u)) }],
  PlayBagpipes: [{ prop: 'bagpipes', part: 'bag', keys: beats(32, 4, squeezed) }],
  PlayAccordion: [{ prop: 'accordion', part: 'bellows', keys: beats(40, 4, (u) => clamp(drawn(u), 0, 1)) }],
};

/** What stands where it is done. */
export const PASTIME_PLACES: Record<string, ClipPlace[]> = {
  Plunge: [{ thing: 'ground: the detonator box, its bar to whoever pushes it', at: BOX, prop: 'detonator' }],
  PickLitter: [{ thing: 'ground: a piece of litter, ahead and to the right', at: LITTER }, { thing: 'the mouth of a bin, or of a sack on a frame, ahead on the left', at: BIN }],
  ListenChest: [{ thing: 'the breast of whoever is listened to, face to face, standing or sat up on a high couch', at: CHEST }],
};

const m = (kind: ClipMark['kind'], bone: ClipMark['bone'], ...t: number[]): ClipMark[] => t.map((x) => ({ t: x, kind, bone }));
/** Their moments. */
export const PASTIME_MARKS: Record<string, ClipMark[]> = {
  Plunge: [...m('reach', 'LeftHand', 0.62), ...m('reach', 'RightHand', 0.62), ...m('strike', 'RightHand', PASTIMES.Plunge.down), ...m('release', 'LeftHand', 2.95), ...m('release', 'RightHand', 2.95)],
  PickLitter: [...m('take', 'RightHand', PASTIMES.PickLitter.shut), ...m('release', 'RightHand', PASTIMES.PickLitter.open)],
  SkipRope: [...m('step', 'LeftFoot', 0.2 * PASTIMES.SkipRope.turn), ...m('step', 'RightFoot', 0.2 * PASTIMES.SkipRope.turn)],
};
