import { curve, Pose } from './pose';
import type { ClipDef, PoseFn } from './gait';
import { paced, paceOf } from './manner';
import { GRAVITY, LEG } from './weight';
import { clamp, DEG, hyp, lerp, TAU } from '../core/math';

/**
 * Going on foot at any speed, from a slow amble to a run and on. It is one function of the speed: how long the step
 * is, how long the foot stays down, how far the thigh is driven and the heel comes up, the lean, the arms and the
 * time in the air all follow from it, through a table for each way of going (`WAYS`): a walk, a run, a run that opens into leaps.
 *
 * A stride is made of four things, each from what rules it:
 * - The foot on the ground goes back at the speed of the ground, and nothing else: it cannot slide.
 * - The leg in the air is posed by its joints, as a body swings it (the thigh thrown through, the shin folding and
 *   unfolding after it), and only joined to the ground's path at both ends, in place and in speed.
 * - The hips give over the foot like a spring and fly as a thrown thing does.
 * - The trunk turns against itself (pelvis with the leg, chest with the arm) and the arms hang from that, the
 *   forearm and the hand each a moment later.
 */

/** The reference leg in its own lengths: the thigh, the shin, the ankle over the sole, the ball of the foot ahead of the ankle and how high its joint is, the heel behind, the hip joints under and beside the middle of the hips. */
const THIGH = 0.512, SHIN = 0.488, ANKLE = 0.0907, BALL = 0.1497, BALL_UP = 0.0227, HEEL = 0.0816, HIP_DOWN = 0.0454, HIP_OUT = 0.097;

/** The length a leg in the air begins to be held back at, on its way to straight. */
const LONG = 0.962;

/** What a way of going is made of at one speed. Lengths in leg lengths, angles in degrees; `s` is the moment the foot leaves the ground, `0.5` the other one's landing. */
export interface Going {
  /** Metres a second at 1.75 m, seconds a stride (two steps), and the share of it each foot is down: over a half a walk, under it a run. */
  speed: number;
  time: number;
  down: number;
  /** Of the way the foot goes back while it is down, the share that is ahead of the hips. */
  ahead: number;
  /** The thigh from the vertical (+ ahead): as the foot lands, as it leaves, at its furthest back, as the other foot lands, passing the standing leg, driven up, and just before landing. */
  thigh: [land: number, leave: number, far: number, other: number, pass: number, top: number, late: number];
  /** The bend of the knee at the same moments (landing, leaving, trailing, the other foot's landing, folded most, driven up, reaching). */
  knee: [land: number, leave: number, far: number, other: number, fold: number, top: number, late: number];
  /** The foot: toes up as it lands, how far through its time on the ground the heel lifts, the heel's pitch as it leaves, and how far the ankle is pointed in the air behind. */
  heel: [land: number, lift: number, leave: number, point: number];
  /** The hips: how high they ride as the foot leaves, how much lower as it lands; a walk's rise and fall. */
  ride: number;
  sink: number;
  /** The lean of the pelvis and of the back over it. */
  lean: [number, number];
  /** The pelvis turned with the leg and the chest against it, the pelvis let down on the side of the leg in the air, the sway to the standing foot. */
  turn: [pelvis: number, chest: number];
  list: number;
  sway: number;
  /** The upper arm from the vertical at its furthest ahead and behind, the bend of the elbow at the same two, how far in the forearm comes ahead, how far the arm stands off the body, the curl of the fingers. */
  arm: [ahead: number, behind: number];
  elbow: [ahead: number, behind: number];
  inward: number;
  off: number;
  curl: number;
}

type Row = Omit<Going, 'speed'>;
const mixRow = <T>(a: T, b: T, k: number): T => (Array.isArray(a) ? a.map((v, i) => lerp(v, (b as number[])[i], k)) : lerp(a as number, b as number, k)) as T;

/** The ways of going, each a table by speed (metres a second at 1.75 m); between two rows everything is between. (Times are in whole, even frames, so that both landings are on one.) */
export type Way = 'walk' | 'run' | 'leap';
const WAYS: Record<Way, [speed: number, row: Row][]> = {
  walk: [
    [0.4, { time: 56 / 30, down: 0.69, ahead: 0.42, thigh: [15, 0, -9, -8, 10, 22, 17], knee: [6, 34, 40, 14, 50, 26, 4], heel: [-8, 0.66, 42, 0], ride: -0.014, sink: 0.007, lean: [2, 2], turn: [4, 7], list: 3, sway: 0.052, arm: [7, -9], elbow: [22, 14], inward: -2, off: 11, curl: 0.28 }],
    [0.8, { time: 42 / 30, down: 0.655, ahead: 0.41, thigh: [20, 1, -13, -12, 12, 27, 23], knee: [5, 37, 42, 14, 57, 30, 3], heel: [-14, 0.62, 52, 2], ride: -0.017, sink: 0.012, lean: [2, 2], turn: [6, 11], list: 4, sway: 0.044, arm: [14, -16], elbow: [27, 14], inward: -2, off: 12, curl: 0.28 }],
    [1.3, { time: 32 / 30, down: 0.62, ahead: 0.4, thigh: [25, 0, -18, -17, 13, 31, 28], knee: [5, 39, 44, 15, 62, 32, 3], heel: [-20, 0.58, 60, 4], ride: -0.021, sink: 0.021, lean: [3, 2], turn: [8, 15], list: 5, sway: 0.034, arm: [23, -25], elbow: [34, 13], inward: -1, off: 13, curl: 0.3 }],
    [1.95, { time: 28 / 30, down: 0.585, ahead: 0.39, thigh: [29, -2, -22, -21, 13, 36, 32], knee: [6, 40, 46, 16, 66, 35, 4], heel: [-23, 0.54, 64, 6], ride: -0.035, sink: 0.028, lean: [5, 3], turn: [10, 20], list: 5.5, sway: 0.026, arm: [27, -36], elbow: [46, 22], inward: 4, off: 15, curl: 0.36 }],
  ],
  run: [
    [2.4, { time: 22 / 30, down: 0.37, ahead: 0.36, thigh: [25, -19, -21, -12, 14, 38, 35], knee: [18, 22, 42, 68, 92, 54, 16], heel: [-9, 0.4, 56, 22], ride: -0.045, sink: 0.028, lean: [7, 5], turn: [7, 15], list: 4, sway: 0.016, arm: [12, -42], elbow: [92, 78], inward: 12, off: 19, curl: 0.5 }],
    [3.7, { time: 22 / 30, down: 0.3, ahead: 0.35, thigh: [30, -26, -29, -18, 18, 54, 46], knee: [18, 14, 38, 80, 120, 80, 18], heel: [-7, 0.36, 62, 26], ride: -0.052, sink: 0.03, lean: [10, 7], turn: [9, 20], list: 5, sway: 0.012, arm: [22, -58], elbow: [98, 80], inward: 11, off: 20, curl: 0.55 }],
    [5.1, { time: 20 / 30, down: 0.25, ahead: 0.35, thigh: [32, -30, -33, -21, 22, 66, 52], knee: [19, 11, 36, 86, 130, 92, 20], heel: [-3, 0.32, 64, 28], ride: -0.058, sink: 0.03, lean: [12, 9], turn: [11, 24], list: 5, sway: 0.01, arm: [28, -66], elbow: [100, 82], inward: 9, off: 21, curl: 0.55 }],
    [6.8, { time: 18 / 30, down: 0.215, ahead: 0.36, thigh: [33, -32, -35, -20, 26, 76, 55], knee: [20, 10, 40, 98, 138, 98, 22], heel: [2, 0.28, 64, 28], ride: -0.062, sink: 0.028, lean: [14, 11], turn: [12, 26], list: 4.5, sway: 0.008, arm: [31, -72], elbow: [98, 82], inward: 7, off: 21, curl: 0.35 }],
  ],
  leap: [
    [5.1, { time: 20 / 30, down: 0.25, ahead: 0.35, thigh: [32, -30, -33, -21, 22, 66, 52], knee: [19, 11, 36, 86, 130, 92, 20], heel: [-3, 0.32, 64, 28], ride: -0.058, sink: 0.03, lean: [12, 9], turn: [11, 24], list: 5, sway: 0.01, arm: [28, -66], elbow: [100, 82], inward: 9, off: 21, curl: 0.55 }],
    [6.6, { time: 24 / 30, down: 0.185, ahead: 0.36, thigh: [33, -33, -37, -31, 24, 76, 56], knee: [18, 9, 28, 60, 126, 90, 22], heel: [-2, 0.3, 66, 34], ride: -0.066, sink: 0.03, lean: [12, 9], turn: [13, 28], list: 5, sway: 0.01, arm: [34, -70], elbow: [88, 70], inward: 6, off: 24, curl: 0.45 }],
    [8.6, { time: 28 / 30, down: 0.125, ahead: 0.38, thigh: [34, -33, -37, -34, 26, 84, 60], knee: [18, 8, 22, 48, 122, 86, 22], heel: [-2, 0.3, 68, 40], ride: -0.072, sink: 0.03, lean: [10, 8], turn: [15, 32], list: 5, sway: 0.01, arm: [42, -74], elbow: [74, 56], inward: 4, off: 30, curl: 0.35 }],
  ],
};
/** The slowest and the fastest a way of going is drawn for. */
export const span = (way: Way): [number, number] => [WAYS[way][0][0], WAYS[way][WAYS[way].length - 1][0]];

/** A way of going at a speed. */
export function goingAt(way: Way, speed: number): Going {
  const rows = WAYS[way];
  let i = 0;
  while (i < rows.length - 2 && speed > rows[i + 1][0]) i++;
  const [s0, a] = rows[i], [s1, b] = rows[i + 1], k = clamp((speed - s0) / (s1 - s0), 0, 1);
  return { speed, ...(Object.fromEntries((Object.keys(a) as (keyof Row)[]).map((f) => [f, mixRow(a[f], b[f], k)])) as Row) };
}

const ease = (k: number) => k * k * (3 - 2 * k);
/** What is left of a gap at one end of the swing: `gap` in place and `rate` in speed at 0, nothing of either from 1 on. */
const heal = (k: number, gap: number, rate: number) => (k >= 1 ? 0 : (1 - k) ** 3 * (gap * (1 + 3 * k + 6 * k * k) + rate * k * (1 + 3 * k)));

/** The hips at a moment of the stride: everything about them that the legs hang from. */
export interface Hips { y: number; pitch: number; yaw: number; roll: number; x: number }

/**
 * The pose of a way of going, from its numbers. The body's `Manner` shortens the stride of the old and the heavy
 * (`paceOf`, and the speed with it), keeps an old one's knees, arms and turns down, and sets a heavy one's feet wider and rolls it more.
 */
export function going(g: Going): PoseFn {
  return worn(g, legs(g));
}

/** Where the hips and a foot are through the stride (the foot's height, place and pitch; the other is half a stride on), for a pace (`paceOf`). `z` is how far ahead of their place on the ground the hips are held (a pull leans back, a push into it). */
export function legs(g: Going, z = 0): (pace: number) => { hips: (u: number) => Hips; foot: (u: number) => [y: number, z: number, pitch: number] } {
  const S = g.down, runs = S < 0.5, T = g.time;
  /** How far the foot goes back while it is down. */
  const back = (g.speed * S * T) / LEG;
  const air = runs ? (0.5 - S) * T : 0, G = GRAVITY / LEG;
  const heel = curve([[0, g.heel[0]], [S * (runs ? 0.16 : 0.12), 0], [S * g.heel[1], 0], [S * lerp(g.heel[1], 1, 0.5), g.heel[2] * 0.36], [S, g.heel[2]], [S + 0.03, g.heel[2] * 1.06]]);

  return paced((k) => {
    const old = clamp((1 - k) / 0.24, 0, 1), less = 1 - 0.3 * old, far = back * k, front = far * g.ahead, ground = (u: number) => front - (far * u) / S;
    // the hips' height: over the foot in a walk, highest as the legs pass; in a run a spring to the moment the foot leaves and a flight between
    const top = g.ride, low = g.ride - g.sink;
    const up = air > 0 ? (low - top) / air + (G * air) / 2 : 0, fell = up - G * air;
    // (what the weight does: the hips are where that leaves them once the legs are thrown about, `borne`)
    const weight = (u: number) => {
      let s = u * 2;
      s -= Math.floor(s);
      const d = 2 * S;
      if (!runs) return g.ride - g.sink * (0.5 + 0.5 * Math.cos(TAU * (s - 0.09)));
      if (s >= d) {
        const t = ((s - d) * T) / 2;
        return top + up * t - (G * t * t) / 2;
      }
      const q = s / d;
      return low + (top - low) * ease(q) - ((S * T) / Math.PI) * Math.sin(Math.PI * q) * lerp(-fell, up, q);
    };
    let borne = (_u: number) => 0;
    const hips = (u: number): Hips => {
      const a = u * TAU, over = 0.55 * S * TAU;
      return { y: weight(u) - borne(u), pitch: g.lean[0], yaw: -g.turn[0] * less * Math.cos(a), roll: g.list * Math.cos(a - over), x: g.sway * Math.cos(a - over) };
    };
    // the left hip joint, from the middle of the hips at rest on the floor under it: how high, how far ahead
    const joint = (h: Hips): [number, number] => {
      const p = h.pitch * DEG, w = h.yaw * DEG, r = h.roll * DEG;
      // (its place in the pelvis, rolled, tipped and turned: to the left, down)
      const x = HIP_OUT * Math.cos(r) + HIP_DOWN * Math.sin(r), y = HIP_OUT * Math.sin(r) - HIP_DOWN * Math.cos(r);
      return [h.y + y * Math.cos(p) + HIP_DOWN, z + y * Math.sin(p) * Math.cos(w) - x * Math.sin(w)];
    };
    // the foot's spot on the floor and its pitch, from the ankle and back again: it turns about the ball with the heel up, about the heel with the toes up
    const about = (pitch: number): [number, number] => {
      const p = pitch * DEG, y = pitch >= 0 ? BALL_UP : 0, z = pitch >= 0 ? BALL : -HEEL, ay = ANKLE - y, az = -z;
      return [y + ay * Math.cos(p) - az * Math.sin(p) - ANKLE, z + ay * Math.sin(p) + az * Math.cos(p)];
    };
    // the leg in the air: how the joints are swung, and where that puts the foot
    const E = 0.5 - S, F = 1 - S, mid = runs ? 0.5 + 0.5 * S : S + 0.42 * F, high = runs ? 0.5 + S : S + 0.74 * F;
    const [t0, t1, t2, t3, t4, t5, t6] = g.thigh, [k0, k1, k2, k3, k4, k5, k6] = g.knee;
    // (a runner's shin hangs from the driven knee until late; in a leap the leg is thrown open at once)
    const unfold = 0.38 + 0.3 * clamp((E * T - 0.17) / 0.1, 0, 1);
    const thigh = runs
      ? curve([[S - 0.06, t1 + 9], [S, t1], [S + 0.45 * E, t2], [0.5, t3], [mid, t4], [high, t5 - 1], [high + 0.4 * (1 - high), lerp(t5, t6, 0.35)], [high + 0.8 * (1 - high), t6 - 4], [1, t0], [1.05, t0 - 4]])
      : curve([[S - 0.06, t1 - 7], [S, t1], [mid, lerp(t4, t5, 0.3)], [high, t5], [S + 0.9 * F, t6], [1, t0], [1.05, t0 - 3]]);
    const knee = runs
      ? curve([[S - 0.06, k1 + 3], [S, k1], [S + 0.45 * E, k2], [0.5, k3], [0.5 + 0.38 * S, k4], [high, k5], [high + 0.45 * (1 - high), lerp(k5, k6, unfold)], [high + 0.88 * (1 - high), k6 - 3], [1, k0], [1.05, k0 + 5]])
      : curve([[S - 0.06, k1 - 14], [S, k1], [S + 0.25 * F, k4 - 3], [S + 0.38 * F, k4], [high, k5], [S + 0.93 * F, k6], [1, k0], [1.05, k0 + 5]]);
    const point = runs ? curve([[S, g.heel[3]], [0.5, g.heel[3] * 0.8], [high, 4], [high + 0.7 * (1 - high), -4], [1, -2]]) : curve([[S, 14 + g.heel[3]], [mid, 0], [high, -3], [1, -2]]);
    const drive = 1 - 0.25 * old;
    const swung = (u: number): [number, number, number] => {
      const a = thigh(u) * drive * DEG, b = knee(u) * (1 - 0.15 * old) * DEG, [hy, hz] = joint(hips(u));
      const pitch = (b - a) / DEG + point(u), [ay, az] = about(pitch);
      return [1 - THIGH * Math.cos(a) - SHIN * Math.cos(b - a) + hy - ay, THIGH * Math.sin(a) - SHIN * Math.sin(b - a) + hz - az, pitch];
    };
    // where that misses the ground's own path, at both ends of the swing
    const e = 0.004, on = (u: number): [number, number, number] => [0, ground(u), heel(u)];
    const gap = (at: number, want: (u: number) => [number, number, number], way: number) => {
      const was = swung(at), to = want(at), was1 = swung(at + way * e), to1 = want(at + way * e);
      return [0, 1, 2].map((i) => [to[i] - was[i], (to1[i] - was1[i] - (to[i] - was[i])) / e]);
    };
    // (it lifts off as the ground carried it, and is on its way back at the ground's speed as it comes down)
    let leave = [[0]], land = [[0]];
    const join = () => {
      leave = gap(S, (u) => (u <= S ? on(u) : [0, ground(u), g.heel[2]]), 1);
      land = gap(1, (u) => (u >= 1 ? on(u - 1) : [0, ground(u - 1), g.heel[0]]), -1);
    };
    join();
    const over = F * (runs ? 0.5 : 0.45);
    const foot = (u: number): [y: number, z: number, pitch: number] => {
      u -= Math.floor(u);
      if (u < S) return on(u);
      const at = swung(u);
      for (let i = 0; i < 3; i++) at[i] += heal((u - S) / over, leave[i][0], leave[i][1] * over) + heal((1 - u) / over, land[i][0], land[i][1] * over);
      // no leg goes out straight: one at its full length snaps as it comes off it
      const [oy, oz] = about(at[2]), [jy, jz] = joint(hips(u)), dy = at[0] + oy - 1 - jy, dz = at[1] + oz - jz, far = hyp(dy, dz);
      if (far > LONG) {
        const to = LONG + (0.988 - LONG) * (1 - Math.exp((LONG - far) / (0.988 - LONG))), k = (to / far - 1) * Math.min(1, (u - S) / 0.03, (1 - u) / 0.03);
        at[0] += dy * k;
        at[1] += dz * k;
      }
      // the toes and the heel stay off the floor on the way
      const p = at[2] * DEG, k = (u - S) / F, clear = runs ? 0.048 * ease(clamp(Math.min(k / 0.3, (1 - k) / 0.2), 0, 1)) : 0.02 * Math.sin(Math.PI * k);
      const [ay] = about(at[2]), ankle = at[0] + ay + ANKLE;
      const sole = ankle - ANKLE * Math.cos(p), lowest = Math.min(sole - BALL * Math.sin(p), sole + HEEL * Math.sin(p));
      const need = clear - lowest;
      if (need > -0.02) at[0] += need >= 0.02 ? need : ((need + 0.02) ** 2) / 0.08;
      return at;
    };
    if (runs) {
      // how high the weight of the two legs is against the hips, at each moment: what goes up in them takes the hips down
      const leg = (u: number) => {
        const [y, z, pitch] = foot(u), [ay, az] = about(pitch), [hy, hz] = joint(hips(u)), dy = y + ay - 1 - hy, dz = z + az - hz;
        const far = Math.min(hyp(dy, dz), 0.9995), kink = Math.acos(clamp((THIGH * THIGH + far * far - SHIN * SHIN) / (2 * THIGH * far), -1, 1)) + Math.atan2(dz, -dy);
        const ky = -THIGH * Math.cos(kink);
        return 0.1 * 0.43 * ky + 0.0465 * lerp(ky, dy, 0.43) + 0.0145 * dy;
      };
      const N = 64, at = Array.from({ length: N }, (_, i) => leg(i / N) + leg(i / N + 0.5)), mean = at.reduce((a, b) => a + b, 0) / N;
      const soft = at.map((_, i) => (at[(i + N - 1) % N] + 2 * at[i] + at[(i + 1) % N]) / 4 - mean);
      borne = (u) => {
        const x = (u - Math.floor(u)) * N, i = Math.floor(x);
        return lerp(soft[i % N], soft[(i + 1) % N], x - i);
      };
      join();
    }
    return { hips, foot };
  });
}

/** Those legs under a body that goes easily: the turns of the trunk, the swing of the arms, a head that stays on the road. */
function worn(g: Going, moves: ReturnType<typeof legs>): PoseFn {
  const S = g.down, runs = S < 0.5;
  return (p: Pose, _t: number, u: number) => {
    const m = p.manner, k = paceOf(m), { hips, foot } = moves(k);
    const h = hips(u), a = u * TAU, cos = Math.cos;
    const rolls = 1 + 0.8 * m.heavy - 0.2 * m.old, turns = 1 - 0.4 * m.old - 0.2 * m.heavy + 0.1 * m.young, wide = (runs ? 0.012 : 0.03) + 0.035 * m.heavy + 0.012 * m.old;
    p.hips(h.x * rolls, h.y, 0, h.pitch - 3 * m.heavy, h.yaw, h.roll * rolls);
    // the chest against the pelvis (by as much as makes it `turn[1]` the other way in the end), a moment after it; the head stays on the road
    const chest = g.turn[1] * turns * cos(a - 0.12), tip = g.lean[0] + g.lean[1];
    p.spine(g.lean[1] - 3 * m.heavy + (runs ? 2 : 1) * cos(2 * a - 2 * TAU * S * 0.5), chest - h.yaw, -1.25 * h.roll * rolls);
    p.head(-tip * 0.78 + 4 * m.heavy + (runs ? 2 : 1.2) * cos(2 * a - 0.9), -chest * 0.94, 0.3 * h.roll * rolls);
    const swing = (side: 1 | -1) => {
      // the arm goes with the other leg: ahead as the other foot lands
      const go = (by: number) => 0.5 - 0.5 * side * cos(a - by), less = 1 - 0.4 * m.old - 0.2 * m.heavy + 0.15 * m.young;
      const arm = lerp(g.arm[1], g.arm[0], go(0.1)) * less, fore = go(0.42), hand = go(0.85);
      return {
        raise: -90 + g.off + 8 * m.heavy, swing: arm + tip * 0.9, fwd: lerp(runs ? -4 : 0, g.inward, fore), twist: runs ? 4 : -4,
        elbow: lerp(g.elbow[1], g.elbow[0], fore) + 12 * m.old * (runs ? 0 : 1), shrug: (runs ? 3 : 0) + 3 * (go(0) - 0.5),
        wrist: [lerp(-4, runs ? 10 : 6, hand), 0, 0] as [number, number, number],
      };
    };
    p.arm('L', swing(1));
    p.arm('R', swing(-1));
    p.fingers('both', g.curl);
    const [ly, lz, lp] = foot(u), [ry, rz, rp] = foot(u + 0.5), out = (runs ? 3 : 7) + 6 * m.heavy;
    p.foot('L', { x: wide, z: lz, y: ly, pitch: lp, yaw: out });
    p.foot('R', { x: -wide, z: rz, y: ry, pitch: rp, yaw: out });
  };
}

/** A row whose leg is on the ground at both ends of its swing, whatever the height of the hips: the thigh and the knee as the foot lands and as it leaves, worked out from where the hips are. For the ways of going that are not upright. */
export function fitted(g: Going, z = 0): Going {
  const far = (g.speed * g.down * g.time) / LEG, front = far * g.ahead, p = g.lean[0] * DEG;
  const at = (gone: number, pitch: number, low: number): [number, number] => {
    const q = pitch * DEG, up = pitch >= 0, y = up ? BALL_UP : 0, s = up ? BALL : -HEEL;
    const ay = y + (ANKLE - y) * Math.cos(q) + s * Math.sin(q), az = gone + s + (ANKLE - y) * Math.sin(q) - s * Math.cos(q);
    const dy = 1 + ANKLE + low - HIP_DOWN * Math.cos(p) + HIP_DOWN - ay, dz = az - z + HIP_DOWN * Math.sin(p), d = Math.min(hyp(dy, dz), 0.985);
    const thigh = Math.atan2(dz, dy) + Math.acos((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d)), knee = Math.PI - Math.acos((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN));
    return [thigh / DEG, knee / DEG];
  };
  const [t0, k0] = at(front, g.heel[0], g.ride - g.sink), [t1, k1] = at(front - far, g.heel[2], g.ride - 0.6 * g.sink), t = [...g.thigh] as Going['thigh'], k = [...g.knee] as Going['knee'];
  t[0] = t0, t[1] = t1, k[0] = k0, k[1] = k1;
  return { ...g, thigh: t, knee: k };
}

/** The clips of going on foot: a way of going at a speed, each (`Locomotion` blends the two next to the speed it is at). */
export const GAITS_AT = {
  Amble: ['walk', 0.4, 'Amble'], Saunter: ['walk', 0.8, 'Saunter'], Walk: ['walk', 1.3, 'Walk'], Stride: ['walk', 1.95, 'Stride out'],
  Jog: ['run', 2.4, 'Jog'], Run: ['run', 3.7, 'Run'], Dash: ['run', 5.1, 'Dash'], Sprint: ['run', 6.8, 'Sprint'],
  Bounding: ['leap', 6.6, 'Bounding'], Soaring: ['leap', 8.6, 'Bounding far'],
} as const satisfies Record<string, readonly [Way, number, string]>;
export type GaitName = keyof typeof GAITS_AT;
export const GAIT_NAMES = Object.keys(GAITS_AT) as GaitName[];
/** What each of them is made of. */
export const GAIT = Object.fromEntries(GAIT_NAMES.map((n) => [n, goingAt(GAITS_AT[n][0], GAITS_AT[n][1])])) as Record<GaitName, Going>;
export const GAITS = Object.fromEntries(
  GAIT_NAMES.map((n): [GaitName, ClipDef] => [n, { label: GAITS_AT[n][2], group: 'Move', duration: GAIT[n].time, loop: true, speed: GAIT[n].speed, paced: true, ...(GAITS_AT[n][0] !== 'walk' ? { fine: true } : {}), fn: going(GAIT[n]) }]),
) as Record<GaitName, ClipDef>;
