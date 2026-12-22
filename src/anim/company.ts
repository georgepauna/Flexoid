import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { LINEN } from '../props/standing';
import { at } from './chores';
import { ClipDef, ClipMark, ClipPlace, GunWork } from './gait';
import { breath, looks, lookWith } from './living';
import { legFrom } from './moves';
import { curve, Pose } from './pose';
import { hopOver, mix3, mixArm, pulse, REST, stand, V3 } from './story';

/**
 * In company: two in a waltz, a ring of dancers hand in hand, the steps of a village dance, an auctioneer over the
 * block, a wall that is not there, someone carried off over a shoulder; two pieces of work, the folding of the linen
 * and the shearing of a sheep; and a shirt pulled on over the head.
 */
const sin = Math.sin, cos = Math.cos, SIDES = ['L', 'R'] as const, DEG = Math.PI / 180;

/** How far ahead of whoever carries them, and facing them, the one who is carried has their own spot of floor (`CarryBody`, `CarriedBody`), metres. */
export const SLUNG_OVER = 0.42;
/** How far apart two stand who waltz, metres. */
export const WALTZ = { apart: 0.46, beat: 0.6 };
/**
 * One round of the box step, `v` 0..1, for whoever goes forward with the left foot at 0 and back with the right at the
 * half: where the body and each foot are, in leg lengths from the middle of the box. The other one is half a round on.
 */
const box = (() => {
  // six beats: forward, aside, together, back, aside, together; a step is on its way over the last half of the beat before
  const A = 0.2, B = 0.2, go = (v: number, beat: number) => smoothstep(beat / 6 - 0.1, beat / 6 + 0.012, v) + smoothstep(beat / 6 + 0.9, beat / 6 + 1.012, v);
  const hop = (v: number, beat: number) => { const k = (v - beat / 6 + 0.1) / 0.112; return Math.max(hopOver(k, 1), hopOver(k - 1 / 0.112, 1)); };
  return (v: number) => {
    v -= Math.floor(v);
    // z: left forward on 0, right on 1; right back on 3, left on 4. x: right aside on 1, left on 2; left aside on 4, right on 5
    const lz = go(v, 0) - go(v, 4), rz = go(v, 1) - go(v, 3), rx = go(v, 1) - go(v, 5), lx = go(v, 2) - go(v, 4);
    const L = { x: B * (0.5 - lx), z: A * (lz - 0.5), up: Math.max(hop(v, 0), hop(v, 2), hop(v, 4)) }, R = { x: B * (0.5 - rx), z: A * (rz - 0.5), up: Math.max(hop(v, 1), hop(v, 3), hop(v, 5)) };
    const rise = 0.5 - 0.5 * cos(2 * TAU * (v - 0.02));
    return { L, R, rise, x: (L.x + R.x) / 2, z: (L.z + R.z) / 2 };
  };
})();
/** The weight, the trunk and the feet of one who waltzes. */
function waltz(p: Pose, v: number, u: number): void {
  const s = box(v), a = u * TAU;
  p.hips(s.x, -0.075 + 0.045 * s.rise, s.z, 1, 3 * sin(a), 2.5 * sin(a + 0.6));
  p.spine(-5, -2 * sin(a), -1.5 * sin(a + 0.6));
  p.foot('L', { x: s.L.x + 0.01, z: s.L.z, y: 0.02 * s.L.up, pitch: 12 * s.rise * (1 - s.L.up) + 10 * s.L.up, yaw: 5 });
  p.foot('R', { x: s.R.x - 0.01, z: s.R.z, y: 0.02 * s.R.up, pitch: 12 * s.rise * (1 - s.R.up) + 10 * s.R.up, yaw: 5 });
}

/** When what is done in `Fold` and `Auction`, seconds. */
export const COMPANY = {
  Fold: { take: 0.5, over: 1.45, near: 2.1, up: 3.0, pat: 3.45 },
  Auction: { calls: [0.7, 2.3], up: 3.7, falls: 4.24 },
  Dress: { up: 1.12, on: 1.6, tug: 2.0, set: 2.85 },
};
const F = COMPANY.Fold;
/** The middle of what is folded, on a table; the flank of the sheep; the block the gavel comes down on. */
const TABLE: V3 = [0, 0.9, 0.47], FLEECE: V3 = [0.02, 0.56, 0.44], BLOCK: V3 = [-0.16, 1.06, 0.42];
/** How far over the left half is, and the near one, 0..1. */
const left = (t: number) => smoothstep(F.take, F.over, t), near = (t: number) => smoothstep(F.near, F.up, t);

export const COMPANY_CLIPS: Record<string, ClipDef> = {
  Waltz: {
    label: 'Waltz, leading',
    group: 'Feel',
    duration: 6 * WALTZ.beat,
    loop: true,
    fn: (p, _t, u) => {
      // the box: forward, aside, together, back, aside, together, down on the first of each three and up on the others. The
      // left hand has the other one's right, out to the side at the height of the shoulder; the right one is under the shoulder blade
      waltz(p, u, u);
      p.head(2, 14 + 4 * sin(u * TAU), 0);
      p.arm('L', { ...REST, shrug: 3 });
      p.reach('L', { at: [0.55, 0.1, WALTZ.apart / 2 - 0.01], space: 'body', point: 'grip', elbow: [0.4, -1, -0.5] });
      p.grip('L', { up: [0.1, 0.8, 0.5], fwd: [-0.3, 0.6, -0.5], mix: 0.7 });
      p.arm('R', { ...REST, shrug: 5 });
      p.reach('R', { at: [0.13, 0.02, 0.56], space: 'body', point: 'grip', elbow: [1, -0.2, -0.1] });
      p.grip('R', { up: [0, 1, 0.1], fwd: [1, 0.05, -0.25], mix: 0.9 });
      p.fingers('L', 0.55).fingers('R', 0.16);
    },
  },

  WaltzFollow: {
    label: 'Waltz, following',
    group: 'Feel',
    duration: 6 * WALTZ.beat,
    loop: true,
    fn: (p, _t, u) => {
      // the same box from its other half, so that the two go as one: back with the right foot as the leader's left comes forward
      waltz(p, u + 0.5, u + 0.5);
      p.head(-2, 18 - 4 * sin(u * TAU), 4);
      p.arm('R', { ...REST, shrug: 3 });
      p.reach('R', { at: [0.55, 0.1, WALTZ.apart / 2 - 0.01], space: 'body', point: 'grip', elbow: [0.4, -1, -0.5] });
      p.grip('R', { up: [-0.1, 0.8, 0.5], fwd: [0.4, 0.5, -0.5], mix: 0.7 });
      p.arm('L', { ...REST, shrug: 6 });
      p.reach('L', { at: [0.21, 0.13, WALTZ.apart - 0.04], space: 'body', point: 'grip', elbow: [1, -0.35, -0.2] });
      p.grip('L', { up: [-0.9, 0.1, 0.2], fwd: [0.05, -0.9, 0.4], mix: 0.9 });
      p.fingers('R', 0.45).fingers('L', 0.2);
    },
  },

  RingDance: {
    label: 'Dance in a ring',
    group: 'Feel',
    duration: 4,
    loop: true,
    fn: (() => {
      // hand in hand with whoever is on either side, faces to the middle: aside, together, aside and a kick across, all to the
      // left; and the same back. A hop under every beat
      const X = 0.2;
      const weight = curve([[0, -0.085], [0.06, -0.04], [0.15, X + 0.05], [0.2, X + 0.06], [0.28, X - 0.06], [0.31, X - 0.03], [0.41, 2 * X + 0.08], [0.5, 2 * X + 0.085]]);
      const up = (u: number, a: number, h: number) => h * hopOver((u - a) / 0.11, 1);
      return (p: Pose, _t: number, u: number) => {
        const v = u < 0.5 ? u : u - 0.5, m = u < 0.5 ? 1 : -1; // (the way back is the way there, the other way round)
        const beat = 0.5 - 0.5 * cos(u * TAU * 8);
        // over the first half: lead foot aside, the other to it, lead aside, the other kicked across
        const s1 = smoothstep(0, 0.1, v), s2 = smoothstep(0.125, 0.225, v), s3 = smoothstep(0.25, 0.35, v), kick = pulse(v, 0.36, 0.42, 0.44, 0.5), lead = (s1 + s3) * X, trail = s2 * X;
        const from = m > 0 ? -X : X, body = from + m * weight(v); // (over the foot that stands)
        const put = { lead: from + m * lead, trail: from + m * (trail + X * smoothstep(0.4, 0.5, v)) };
        p.hips(body + 0.02 * m * kick, -0.07 + 0.045 * beat, 0, 3, -5 * m * kick, 2 * m * sin(v * TAU));
        p.spine(-3, 4 * m * kick, -2 * m * sin(v * TAU));
        p.head(-4 + 3 * beat, 16 * m * (1 - 2 * smoothstep(0.42, 0.5, v)), 0);
        for (const side of SIDES) {
          p.arm(side, { ...REST, shrug: 3 });
          p.reach(side, { at: [0.45, -0.24 + 0.05 * beat, 0.13], space: 'body', point: 'grip', elbow: [0.5, -0.6, -0.8] });
          p.grip(side, { up: [0, 0.1, 1], fwd: [side === 'L' ? 1 : -1, -0.4, 0], mix: 0.7 });
        }
        p.fingers('both', 0.6);
        const L = { x: put.lead, z: 0, y: up(v, 0, 0.05) + up(v, 0.25, 0.05), yaw: 12, pitch: 14 * beat }, T = { x: put.trail - m * 0.16 * kick, z: 0.3 * kick, y: up(v, 0.12, 0.05) + 0.16 * kick, yaw: 12, pitch: 14 * beat * (1 - kick) + 24 * kick, free: kick };
        p.foot(m > 0 ? 'L' : 'R', L), p.foot(m > 0 ? 'R' : 'L', T);
      };
    })(),
  },

  FolkDance: {
    label: 'Dance a jig',
    group: 'Feel',
    duration: 3.2,
    loop: true,
    fn: (p, _t, u) => {
      // eight hops on one foot and the other: the free one put out on its heel, brought back on its toe before the shin, kicked
      // out ahead, and down to take the weight; a fist on the hip, the other arm up
      const v = (u * 2) % 1, m = u < 0.5 ? 1 : -1, b = (v * 4) % 1, air = clamp((b - 0.35) / 0.5, 0, 1), hop = 4 * air * (1 - air), give = b < 0.35 ? sin(((b + 0.15) / 0.5) * Math.PI) : b > 0.85 ? sin(((b - 0.85) / 0.5) * Math.PI) : 0, over = smoothstep(0.76, 1.12, v), was = 1 - smoothstep(-0.24, 0.12, v);
      const w = m * (1 - 2 * over * (v > 0.5 ? 1 : 0) - 2 * was * (v < 0.5 ? 1 : 0));
      const heel = pulse(v, 0.04, 0.14, 0.24, 0.32), toe = pulse(v, 0.28, 0.38, 0.5, 0.58), kick = pulse(v, 0.56, 0.68, 0.76, 0.9);
      const stood = m > 0 ? 'L' : 'R', free = m > 0 ? 'R' : 'L';
      p.hips(0.08 * w, -0.075 + 0.056 * hop - 0.03 * give, 0, 1 - 4 * kick, 6 * m * (heel - toe), 2 * w);
      p.spine(-4 + 3 * hop, -7 * m * (heel - toe), -4 * w);
      p.head(-3, 8 * m * heel - 6 * m * toe, -3 * w);
      const y = 0.056 * hop;
      p.foot(stood, { x: 0.005 * m, y, z: 0, pitch: 26 * hop, yaw: 16 });
      p.foot(free, { x: -m * (0.03 + 0.12 * heel - 0.17 * toe), y: y * 0.6 + 0.02 + 0.05 * (heel + toe) + 0.2 * kick - 0.03 * heel, z: 0.05 + 0.27 * heel + 0.13 * toe + 0.34 * kick, pitch: -26 * heel + 52 * toe + 28 * kick, yaw: 16 + 14 * heel, free: Math.max(kick, toe) });
      // the arm on the side that hops is up
      const c = 0.5 + 0.5 * w;
      const hip = { ...REST, wrist: [30, 0, 0] as V3, shrug: 3 }, high = { raise: 52, fwd: 16, elbow: 48, twist: 30, shrug: 8 };
      for (const side of SIDES) {
        const k = side === 'L' ? c : 1 - c;
        p.arm(side, mixArm(hip, high, k));
        p.reach(side, { at: [0.2, 0.02, 0.02], space: 'hips', elbow: [1, -0.2, -0.7], mix: 1 - smoothstep(0.1, 0.7, k) });
        p.fingers(side, lerp(0.75, 0.2, k));
      }
    },
  },

  Auction: {
    label: 'Hold an auction',
    group: 'Talk',
    duration: 5.4,
    loop: true,
    fn: (() => {
      const { calls, up, falls } = COMPANY.Auction;
      const look = looks(5.4, [0.35, 34, -4], [1.95, -32, -4], [3.2, 4, 0], [4.1, 0, -6], [4.8, 8, 0]);
      return (p: Pose, t: number, u: number) => {
        // over the block: an open hand to a bid on the left, the gavel pointed at one on the right, once more to them all with
        // the gavel up; and down it comes. The word goes with every hand
        const K = p.size, b = breath(u, 2), a = pulse(t, 0.2, calls[0], 1.3, 1.9), c = pulse(t, 1.8, calls[1], 2.8, 3.3), e = pulse(t, 3.1, up, falls - 0.14, falls), hit = pulse(t, falls - 0.14, falls, falls + 0.12, falls + 0.5), beat = 0.5 * sin(t * TAU * 1.6);
        stand(p);
        p.hips(0.05 * (a - c), -0.035 - 0.02 * hit, 0.02 * (a + c) + 0.03 * hit, 4 * Math.max(a, c) + 6 * hit, 10 * a - 10 * c, 0);
        p.spine(4 + 5 * Math.max(a, c) + 9 * hit - 6 * e - b, 8 * a - 10 * c + 6 * e, 0);
        p.head(-3 - 4 * e + 4 * hit + 1.5 * beat, 0, 0);
        lookWith(p, look(u), 0.2, 0.05);
        // the left hand on the desk but when it takes a bid; the right one with the gavel over its block
        const rest = 1 - a;
        p.arm('L', mixArm(REST, { raise: -8, fwd: 26, elbow: 28 + 6 * beat, twist: 62, wrist: [10, 0, 0], shrug: 4 }, a));
        p.reach('L', { at: [0.25, 1.09, 0.33], space: 'world', elbow: [1, -0.2, -0.5], roll: -80, mix: rest });
        p.fingers('L', 0.18);
        const wait: V3 = [BLOCK[0] - 0.07, BLOCK[1] + 0.17, BLOCK[2] - 0.12], high: V3 = [BLOCK[0] - 0.08, BLOCK[1] + 0.52, BLOCK[2] - 0.12], down: V3 = [BLOCK[0] - 0.02, BLOCK[1] + 0.052, BLOCK[2] - 0.165], out: V3 = [BLOCK[0] - 0.32, BLOCK[1] + 0.3, BLOCK[2] + 0.04];
        const P = mix3(mix3(mix3(wait, out, c), high, e), down, hit), lift = Math.max(c * 0.4, e);
        p.arm('R', { ...REST, shrug: 3 + 8 * e });
        p.reach('R', { at: at('R', P, K), space: 'world', point: 'grip', elbow: [0.9, -0.7, -0.4] });
        p.grip('R', { up: mix3(mix3([0.1, 0.62, 0.8], [0.05, 0.98, -0.1], lift), [0.12, 0.05, 1], hit), fwd: mix3([0.1, -0.8, 0.62], [0, -0.1, 1], lift * (1 - hit)) });
        p.fingers('R', 0.92);
        p.foot('L', { x: 0.09, z: 0.06, yaw: 14, pitch: 6 * c });
        p.foot('R', { x: -0.09, z: -0.05, yaw: 20, pitch: 8 * a });
      };
    })(),
  },

  CarryBody: {
    label: 'Carry someone over the shoulder',
    group: 'Act',
    duration: 4,
    loop: true,
    body: 0,
    fn: (() => {
      const look = looks(4, [0.7, 12, 2], [2.3, -4, -2], [3.2, 2, 0]);
      return (p: Pose, _t: number, u: number) => {
        // somebody's weight over the right shoulder, their legs before the chest and the arm round them, hugged in at the
        // thighs; bowed under it and off to the other side, the feet apart, the left arm out a little against it
        const b = breath(u, 2), s = sin(TAU * u);
        stand(p);
        p.hips(0.035 + 0.006 * s, -0.055 - 0.005 * b, -0.045, 9, 0, 1);
        p.spine(9 - 1.2 * b, 5, -5 - 0.6 * s);
        p.head(-13 + 0.8 * b, 6, -7);
        p.arm('L', { ...REST, raise: -52 + 2 * b, swing: 10 + 2 * s, elbow: 34 });
        p.arm('R', { ...REST, shrug: 7 + b });
        p.reach('R', { at: [0.225, 0.07, 0.315], space: 'chest', elbow: [1, 0.2, -0.45], roll: 0 });
        p.fingers('R', 0.45), p.fingers('L', 0.5);
        p.foot('L', { x: 0.1, z: 0.05, yaw: 20 }), p.foot('R', { x: -0.08, z: -0.06, yaw: 22 });
        lookWith(p, look(u), 0.15, 0);
      };
    })(),
  },
  CarriedBody: {
    label: 'Carried over a shoulder',
    group: 'Act',
    duration: 4,
    loop: true,
    body: 0,
    fn: (p: Pose, _t: number, u: number) => {
      // face down over somebody's right shoulder, seen from their own side: the belly on it, the legs down their chest, the
      // trunk down their back with the arms and the head hanging, all of it limp and going a little with each of their breaths
      const b = breath(u, 2), s = sin(TAU * u - 0.5), hips = { x: 0.185, y: 0.61 + 0.004 * b, z: 0.258, pitch: 60 };
      p.hips(hips.x, hips.y, hips.z, hips.pitch, 0, 1 * s);
      p.spine(52 + 1.5 * b, 0, 1.5 * s);
      p.head(14 + b, 12, 4 * s);
      for (const side of SIDES) {
        const g = side === 'L' ? 1 : -1;
        p.arm(side, { ...REST, shrug: -4, wrist: [12, 0, 0] });
        p.reach(side, { at: [g * 0.17 + 0.13, 0.83 + 0.004 * b, 0.75 + 0.012 * sin(TAU * u - 1 - 0.3 * g)], space: 'world', elbow: [0.6, 0, 0.6], roll: 20 });
        p.fingers(side, 0.35);
        const f = legFrom(side, { y: hips.y, z: hips.z, pitch: 0 }, { down: 0.95 + 0.012 * g, fwd: -0.05 - 0.02 * g + 0.012 * sin(TAU * u - 0.8), pitch: 44 });
        p.foot(side, { ...f, x: hips.x + (g > 0 ? -0.065 : 0.01) });
      }
    },
  },
  Dress: {
    label: 'Pull on a shirt',
    group: 'Act',
    duration: 4,
    loop: false,
    fn: (() => {
      // the shirt gathered up before the belly, both arms up through it, the head ducked in and out at the neck of it; pulled
      // down by the hem with a tug to each side, the collar set straight, and a roll of the shoulders to settle it
      const { up, on, tug, set } = COMPANY.Dress;
      const X = curve([[0, 0.2], [0.42, 0.09], [up - 0.35, 0.1], [up, 0.19], [on, 0.23], [tug - 0.2, 0.19], [tug + 0.4, 0.2], [set, 0.1], [set + 0.4, 0.115], [4, 0.2]]);
      const Y = curve([[0, -0.3], [0.42, -0.16], [0.6, -0.17], [up, 0.56], [up + 0.16, 0.55], [on, 0.2], [tug, -0.29], [tug + 0.12, -0.26], [tug + 0.24, -0.31], [tug + 0.36, -0.27], [tug + 0.5, -0.3], [set, 0.16], [set + 0.4, 0.12], [4, -0.3]]);
      const Z = curve([[0, 0.1], [0.42, 0.3], [0.62, 0.32], [up - 0.2, 0.3], [up, 0.1], [on, 0.17], [tug, 0.13], [tug + 0.5, 0.15], [set, 0.19], [set + 0.4, 0.18], [4, 0.12]]);
      return (p: Pose, t: number) => {
        stand(p);
        const mix = pulse(t, 0.02, 0.38, 3.35, 3.9), high = pulse(t, 0.6, up, up + 0.2, on + 0.25), duck = pulse(t, up - 0.25, up + 0.12, on - 0.12, on + 0.12), side = pulse(t, tug - 0.1, tug, tug + 0.1, tug + 0.24) - pulse(t, tug + 0.14, tug + 0.24, tug + 0.34, tug + 0.5), roll = pulse(t, set + 0.45, set + 0.6, set + 0.7, set + 0.95);
        p.hips(0.02 * side, -0.03 - 0.03 * pulse(t, 0.3, 0.55, 0.7, 1) + 0.012 * high, -0.03 * high, 2 + 3 * pulse(t, 0.1, 0.5, 0.6, 0.9) - 4 * high, 6 * side, -2 * side);
        p.spine(8 * pulse(t, 0.1, 0.5, 0.65, 0.95) - 7 * high + 6 * pulse(t, on + 0.1, tug, tug + 0.5, tug + 0.8) - 3 * roll, 6 * side, -5 * side);
        p.head(14 * pulse(t, 0.05, 0.4, 0.55, 0.8) + 26 * duck + 14 * pulse(t, on + 0.15, tug, tug + 0.4, tug + 0.7) - 6 * pulse(t, on, on + 0.14, on + 0.2, on + 0.4) - 8 * pulse(t, tug + 0.6, set, set + 0.4, set + 0.8), 9 * side + 8 * roll, -5 * side);
        for (const s of SIDES) {
          const g = s === 'L' ? 1 : -1, d = g * 0.02 * side;
          p.arm(s, { ...REST, shrug: 16 * high + 9 * roll, wrist: [10 * mix, 0, 0] });
          // (one arm goes up a little before the other)
          const w = t - (g > 0 ? 0.05 * pulse(t, 0.6, 0.8, up, on) : 0);
          p.reach(s, { at: [X(w), Y(w) + d, Z(w)], space: 'chest', elbow: mix3([0.9, -0.7, -0.3], [1, 0.1, 0.35], high), roll: lerp(-20, 20, high), mix });
          p.fingers(s, lerp(0.35, 0.82, pulse(t, 0.3, 0.45, 3.1, 3.4)), 0.7);
        }
        p.foot('L', { x: 0.06, z: 0.02, yaw: 16 }), p.foot('R', { x: -0.06, z: -0.02, yaw: 16 });
      };
    })(),
  },
  MimeWall: {
    label: 'A wall that is not there',
    group: 'Feel',
    duration: 5.6,
    loop: true,
    fn: (() => {
      // flat hands on nothing: one lifted, moved along and laid on again, and the other after it, up and across and down, the
      // body leaning after them; what has been touched stays where it was, so a hand on the wall never moves
      const spots: { L: [number, number, number][]; R: [number, number, number][] } = {
        L: [[0, 0.17, 0.1], [0.24, 0.27, 0.3], [0.5, 0.33, 0.05], [0.76, 0.17, 0.1]],
        R: [[0.12, 0.09, 0.3], [0.37, 0.12, 0.02], [0.62, 0.22, 0.16], [0.88, 0.17, 0.06]],
      };
      const MOVE = 0.085, Z = 0.45;
      const hand = (side: 'L' | 'R', u: number): { at: V3; off: number } => {
        const s = spots[side], n = s.length;
        let i = n - 1;
        for (let k = 0; k < n; k++) if (u >= s[k][0]) i = k;
        const was = s[(i + n - 1) % n], now = s[i], k = clamp((u - now[0] + (u < s[0][0] ? 1 : 0)) / MOVE, 0, 1), g = smoothstep(0, 1, k);
        return { at: [lerp(was[1], now[1], g), lerp(was[2], now[2], g), Z], off: hopOver(k, 1) };
      };
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU, l = hand('L', u), r = hand('R', u), x = (l.at[0] - r.at[0]) / 2, y = (l.at[1] + r.at[1]) / 2 - 0.12;
        p.hips(0.32 * x, -0.09 + 0.22 * Math.min(0, y), -0.02 + 0.01 * sin(a), 3, 10 * x, 0);
        p.spine(4, 8 * x, -14 * x);
        p.head(-2 - 26 * y, 50 * x + 8 * (l.off - r.off), 6 * x);
        for (const [side, h] of [['L', l], ['R', r]] as const) {
          const g = side === 'L' ? 1 : -1;
          p.arm(side, { ...REST, wrist: [-42 - 14 * h.off, -28, -8], shrug: 4 + 20 * Math.max(0, h.at[1]) });
          p.reach(side, { at: [h.at[0] + 0.005 * g, 1.27 + h.at[1], h.at[2] - 0.075 * h.off - 0.055], space: 'world', elbow: [0.8, -0.9, 0], roll: -82 });
          p.fingers(side, 0.02 + 0.3 * h.off);
        }
        p.foot('L', { x: 0.13, z: 0.02, yaw: 16, pitch: 10 * Math.max(0, -x) });
        p.foot('R', { x: -0.13, z: -0.02, yaw: 18, pitch: 10 * Math.max(0, x) });
      };
    })(),
  },

  Fold: {
    label: 'Fold the linen',
    group: 'Work',
    duration: 4.2,
    loop: false,
    fn: (() => {
      const { take, over, near: nr, up, pat } = F, W = LINEN.wide / 2, D = LINEN.deep / 2;
      return (p: Pose, t: number) => {
        // the left edge lifted and laid over to the right; then both hands to the near edge, and that over to the far one; a pat
        const K = p.size, dy = Math.max(0, (K - 0.963) / 0.11), one = left(t) * 180 * DEG, two = near(t) * 180 * DEG;
        const l1 = pulse(t, 0.05, take - 0.06, over + 0.02, over + 0.34), n = pulse(t, over + 0.3, nr - 0.04, up + 0.04, up + 0.26), e = pulse(t, 0, 0.45, 3.6, 4.15), far = n * near(t) + pulse(t, up, pat, pat + 0.2, 3.95), flat = pulse(t, up + 0.12, pat - 0.06, pat + 0.2, 4.0);
        stand(p);
        p.hips(-0.02 * l1 * left(t), -0.03 - 0.02 * e - 0.05 * dy * e, -0.05 * e - 0.05 * far, 6 * e + 12 * far, 8 * l1 * (0.6 - 1.4 * left(t)), 0);
        p.spine(12 * e + 12 * far, 10 * l1 * (0.6 - 1.4 * left(t)), 0);
        p.head(12 * e - 6 * far, 8 * l1 * (0.5 - left(t)), 0);
        const on = (side: 'L' | 'R', P: V3) => at(side, [TABLE[0] + P[0], TABLE[1] + P[1], TABLE[2] + P[2]], K);
        // the left hand with the edge round the fold, a little inside of it
        const edge: V3 = [(W - 0.02) * cos(one), 0.018 + (W - 0.02) * sin(one), -0.05], both = (g: number): V3 => [-W / 2 + g * 0.08, 0.024 + (D - 0.015) * sin(two), -(D - 0.015) * cos(two)], palm = (g: number): V3 => [-W / 2 + g * 0.08, 0.075, D * 0.45];
        for (const side of SIDES) {
          const g = side === 'L' ? 1 : -1, k = side === 'L' ? l1 : 0;
          p.arm(side, { ...REST, shrug: 2 });
          // (the right hand keeps the cloth where it is meanwhile)
          const first = side === 'L' ? edge : ([-W * 0.62, 0.05, -0.1] as V3), hold = side === 'L' ? k : pulse(t, 0.05, take - 0.1, over - 0.3, over + 0.05), turn = side === 'L' ? one : 0;
          p.reachOver(side, { at: on(side, first), space: 'world', point: side === 'L' ? 'pinch' : 'grip', elbow: [1, 0.1, -0.5], roll: side === 'L' ? lerp(-70, 10, Math.min(1, turn / 2)) : -80, mix: hold });
          p.reachOver(side, { at: on(side, both(g)), space: 'world', point: 'pinch', elbow: [1, 0, -0.6], roll: -64, mix: n });
          p.reachOver(side, { at: on(side, palm(g)), space: 'world', point: 'grip', elbow: [1, 0.1, -0.6], roll: -84, mix: flat });
          p.fingers(side, lerp(lerp(0.42, side === 'L' ? 0.5 : 0.1, hold), 0.5, n) * (1 - 0.8 * flat));
        }
        p.foot('L', { x: 0.06, z: 0.03, yaw: 14 });
        p.foot('R', { x: -0.08, z: -0.03, yaw: 18 });
      };
    })(),
  },

  Shear: {
    label: 'Shear a sheep',
    group: 'Work',
    duration: 2.6,
    loop: true,
    fn: (() => {
      // bent over a sheep that is sat up between the knees: the left hand draws the fleece off tight ahead of the blades, and
      // these go up under it in short bites, four to a stroke, and are brought down for the next
      const along = curve([[0, 0], [0.16, 0.3], [0.32, 0.55], [0.48, 0.78], [0.64, 1], [0.8, 0.6], [0.92, 0.05]], true);
      return (p: Pose, _t: number, u: number) => {
        const K = p.size, dy = clamp((K - 0.963) / 0.11, -2, 1.5), k = clamp(along(u), 0, 1), cutting = 1 - smoothstep(0.62, 0.7, u) + smoothstep(0.94, 1, u), bite = 0.5 - 0.5 * cos(u * TAU * 6), a = u * TAU;
        p.hips(0.01 * sin(a), -0.2 - 0.045 * dy, -0.2, 46, -4 + 3 * sin(a), 0);
        p.spine(30, 5 - 6 * k, 0);
        p.head(-6, -4 + 3 * k, 0);
        const S: V3 = [FLEECE[0] - 0.14 + 0.13 * k, FLEECE[1] - 0.12 + 0.2 * k, FLEECE[2] - 0.05 - 0.05 * (1 - cutting)];
        p.arm('R', { ...REST });
        p.reach('R', { at: at('R', S, K), space: 'world', point: 'grip', elbow: [1, 0.3, -0.5] });
        p.grip('R', { up: [0.52, 0.72, 0.42], fwd: [0.6, -0.65, 0.3] });
        p.fingers('R', 0.72 + 0.24 * bite * cutting);
        p.arm('L', { ...REST });
        p.reach('L', { at: at('L', [FLEECE[0] + 0.1 + 0.02 * k, FLEECE[1] + 0.12 + 0.05 * k, FLEECE[2] - 0.01], K), space: 'world', point: 'grip', elbow: [1, 0.2, -0.5], roll: -70 });
        p.fingers('L', 0.6 + 0.2 * k);
        p.foot('L', { x: 0.17, z: 0.1, yaw: 16 });
        p.foot('R', { x: -0.17, z: 0.0, yaw: 20 });
      };
    })(),
  },
};

/** What of the linen `Fold` moves, and when. */
export const COMPANY_PARTS: Record<string, GunWork[]> = {
  Fold: [
    { prop: 'linen', part: 'leftfar', keys: Array.from({ length: 13 }, (_, i) => ((t) => [t, left(t)])(lerp(F.take, F.over, i / 12)) as [number, number]) },
    { prop: 'linen', part: 'leftnear', keys: Array.from({ length: 13 }, (_, i) => ((t) => [t, left(t)])(lerp(F.take, F.over, i / 12)) as [number, number]), gone: [[F.near, 99]] },
    { prop: 'linen', part: 'near', gone: [[F.near, 99]] },
    { prop: 'linen', part: 'flap', keys: Array.from({ length: 13 }, (_, i) => ((t) => [t, near(t)])(lerp(F.near, F.up, i / 12)) as [number, number]), gone: [[0, F.near]] },
  ],
};
export const COMPANY_PLACES: Record<string, ClipPlace[]> = {
  Fold: [{ thing: 'table: the middle of the linen that is spread on it', at: TABLE, prop: 'linen' }],
  Auction: [{ thing: 'desk: the block on it that the gavel comes down on, the desk itself 2 cm lower', at: BLOCK }],
  Shear: [{ thing: 'the sheep, sat up between the knees with its back to them: its flank, where the shears go', at: FLEECE }],
  MimeWall: [{ thing: 'the wall: the middle of where the hands go, flat on it; or a pane of glass', at: [0, 1.39, 0.47] }],
};

const m = (kind: ClipMark['kind'], bone: ClipMark['bone'], ...t: number[]): ClipMark[] => t.map((x) => ({ t: x, kind, bone }));
const B = WALTZ.beat;
export const COMPANY_MARKS: Record<string, ClipMark[]> = {
  Waltz: [...m('step', 'LeftFoot', 0, 2 * B, 4 * B), ...m('step', 'RightFoot', B, 3 * B, 5 * B)].sort((a, b) => a.t - b.t),
  WaltzFollow: [...m('step', 'RightFoot', 0, 2 * B, 4 * B), ...m('step', 'LeftFoot', B, 3 * B, 5 * B)].sort((a, b) => a.t - b.t),
  RingDance: [[0.4, 'LeftFoot'], [0.9, 'RightFoot'], [1.4, 'LeftFoot'], [2.0, 'RightFoot'], [2.4, 'RightFoot'], [2.9, 'LeftFoot'], [3.4, 'RightFoot'], [3.98, 'LeftFoot']].map(([t, b]) => ({ t: t as number, kind: 'step', bone: b as ClipMark['bone'] })),
  // (a hop on every beat, and the tap of the other foot's toe on the third)
  FolkDance: [...m('step', 'LeftFoot', 0, 0.4, 0.8, 1.2, 2.36), ...m('step', 'RightFoot', 0.76, 1.6, 2, 2.4, 2.8)].sort((a, b) => a.t - b.t),
  Dress: [...m('reach', 'LeftHand', 0.42), ...m('reach', 'RightHand', 0.42), ...m('stow', 'LeftHand', COMPANY.Dress.on), ...m('stow', 'RightHand', COMPANY.Dress.on), ...m('release', 'LeftHand', 3.25), ...m('release', 'RightHand', 3.25)],
  Auction: m('strike', 'RightHand', COMPANY.Auction.falls),
  Fold: [...m('take', 'LeftHand', F.take), ...m('release', 'LeftHand', F.over), ...m('take', 'RightHand', F.near), ...m('release', 'RightHand', F.up)],
};
