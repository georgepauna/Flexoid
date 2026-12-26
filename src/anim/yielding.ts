import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import type { ClipMark } from './clips';
import type { ClipDef } from './gait';
import { going, goingAt } from './going';
import { mixPose } from './handle';
import { breath, looks, lookWith, shifts } from './living';
import { curve, type Pose } from './pose';
import { guardArmed, hopOver, pulse, REST, stand, stepped } from './story';
import { settle } from './weight';

/**
 * Giving up, and running away: down on both knees with the hands up out of a fight, how somebody waits there (three ways of it),
 * the hands bound behind them by another, up again; and the run of somebody who only wants to be gone, with the hand that stops it.
 */
type V3 = [number, number, number];
const SIDES = ['L', 'R'] as const;

/** Where the feet are of somebody on both knees with the toes tucked under (`KneelBoth`), in leg lengths. */
const KNELT = { x: 0.085, z: -0.65, pitch: 75, yaw: -3 };
const DOWN = -0.5;

/** The times of the giving up: what was held let go, the knees on the ground, the hands up. */
const Y = { drop: 0.22, one: 0.72, two: 1.02, up: 1.3, all: 1.6 };
/** The times of the binding, the same for both: the hands taken, held together, the cord drawn tight, done. */
const B = { take: 0.95, met: 1.45, from: 1.6, to: 2.8, tight: 3.1, off: 3.3, all: 4.4 };
/** Where the one who binds stands: behind, astride the calves. Metres at 1.75 m. */
const BEHIND = 0.56;
/** Where the bound wrists are from the one who kneels, on a body of the usual size: up and ahead (metres). On others they are up to 9 cm higher or lower. */
const WRISTS = [0.585, -0.145];

/** Where the raised hands are, from the chest: out past the shoulders and clear of the head. */
const UP: Record<'L' | 'R', V3> = { L: [0.35, 0.29, 0.13], R: [0.33, 0.32, 0.13] };
const ROLL = { L: -78, R: -84 };

/** Hands up beside the head, kneeling: `b` the breath, `low` 0..1 sunk down with the elbows let fall, `shake` a tremble. */
function surrendered(p: Pose, b = 0, low = 0, shake = 0, far = 0): void {
  p.hips(0, DOWN - 0.004 * b - 0.05 * low, 0.02 - 0.05 * low, 3 + 3 * low, 0, 0);
  p.spine(-2 - 1.8 * b + 13 * low, 0, 0);
  p.head(-3 + 0.8 * b + 15 * low, 0, 0);
  for (const side of SIDES) {
    const L = side === 'L';
    p.arm(side, { ...REST, shrug: 7 + 1.4 * b + 6 * low });
    p.reach(side, { at: [UP[side][0] - 0.07 * low + 0.03 * far, UP[side][1] - 0.13 * low + 0.005 * b + 0.004 * shake, UP[side][2] + 0.05 * low], space: 'body', elbow: [0.5, -1, 0], roll: ROLL[side] });
    p.foot(side, { ...KNELT, x: L ? KNELT.x : -KNELT.x });
  }
  p.fingers('both', 0.08 + 0.12 * low);
}

/** Kneeling, the wrists crossed behind the back: as `Captive` has them. */
function bound(p: Pose, b = 0, tug = 0): void {
  p.hips(0, DOWN - 0.004 * b, 0.02 + 0.008 * tug, 3, 0, 0);
  p.spine(5 - 1.7 * b - 5 * tug, -3 * tug, 0);
  p.head(13 + 1.2 * b + 4 * tug, 0, 0);
  p.arm('L', { ...REST, shrug: 7 + b + 3 * tug }).arm('R', { ...REST, shrug: 7 + b - 2 * tug });
  p.reach('L', { at: [-0.01, 0.03 + 0.01 * tug, -0.15], space: 'hips', elbow: [1, -0.25, -0.55], roll: 60 });
  p.reach('R', { at: [0.01, 0.055 - 0.01 * tug, -0.195], space: 'hips', elbow: [1, -0.25, -0.55], roll: 60 });
  p.fingers('both', 0.75);
  p.foot('L', { ...KNELT }).foot('R', { ...KNELT, x: -KNELT.x });
}

/** The trunk of the one who is bound, degrees to the left: after the right arm, then after the left. */
const shoulders = curve([[0, 0], [0.12, 0], [0.62, -7], [1.08, 5], [B.met, 0], [B.all, 0]]);
/** The weight of the one who binds, over the foot that stays before the other is lifted: out astride, and in again. */
const sway = curve([[0, 0], [0.16, -0.115], [0.42, -0.115], [0.76, 0.21], [0.98, 0.22], [1.4, 0], [B.off - 0.3, 0], [B.off + 0.08, -0.26], [B.off + 0.36, -0.24], [B.off + 0.72, 0.07], [B.all - 0.16, 0.06], [B.all, 0]]);

/** Up from both knees to a stand, `t` from 0 to 1.5: a foot set, the weight over it, the other brought up. The hips, the trunk and the feet. */
function rising(p: Pose, t: number): void {
  const set = smoothstep(0.12, 0.5, t), over = pulse(t, 0.05, 0.4, 0.8, 1.3), up = smoothstep(0.55, 1.2, t), join = smoothstep(1.0, 1.36, t);
  p.hips(-0.05 * pulse(t, 0.02, 0.14, 0.4, 0.6) + 0.05 * pulse(t, 0.7, 0.95, 1.1, 1.4), lerp(DOWN, -0.03, up), lerp(0.02, 0, up) + 0.1 * over, 3 + 13 * over - 3 * join, 0, 0);
  p.spine(-2 + 12 * over + 4 * join, 0, 0);
  p.head(-3 - 8 * over + 4 * join, 0, 0);
  const flat = smoothstep(1.0, 1.36, t);
  p.foot('L', { x: lerp(KNELT.x, 0.07, set), z: lerp(KNELT.z, 0.2, set) - 0.18 * smoothstep(1.32, 1.56, t), y: 0.11 * pulse(t, 0.1, 0.26, 0.34, 0.5) + hopOver((t - 1.32) / 0.24, 0.03), pitch: lerp(KNELT.pitch, 0, smoothstep(0.2, 0.5, t)), yaw: lerp(-3, 16, set) });
  p.foot('R', { x: -lerp(KNELT.x, 0.07, join), z: lerp(KNELT.z, -0.02, join), y: 0.05 * pulse(t, 1.0, 1.12, 1.2, 1.36), pitch: lerp(KNELT.pitch, 0, flat), yaw: lerp(-3, 16, join) });
}

const FLEE = (() => {
  const g = goingAt('run', 4.6);
  // thrown further forward than a runner is, the arms wild and wide with the hands open
  return { ...g, lean: [g.lean[0] + 4, g.lean[1] + 7] as [number, number], arm: [g.arm[0] + 16, g.arm[1] - 8] as [number, number], elbow: [g.elbow[0] - 14, g.elbow[1] - 22] as [number, number], off: g.off + 17, inward: g.inward - 8, turn: [g.turn[0], g.turn[1] * 1.35] as [number, number], curl: 0.12 };
})();
/** The strides of one round of the flight: a look back is taken once in it. */
const STRIDES = 6;

/** A place on the ground as a figure has it that has turned `deg` to its left since. */
const since = (deg: number, x: number, z: number): [number, number] => {
  const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG);
  return [x * c - z * s, x * s + z * c];
};
const HIP = 0.1;
const C = { held: 0.1, all: 1.6 };

export const YIELDING: Record<string, ClipDef> = {
  Yield: {
    label: 'Give up, onto the knees', group: 'Fight', duration: Y.all, loop: false, holds: true,
    fn: (() => {
      const hipY = curve([[0, -0.1], [0.2, -0.09], [0.45, -0.24], [Y.one, -0.43], [0.86, -0.46], [Y.two, -0.51], [1.16, -0.49], [Y.all, -0.5]]);
      return (p: Pose, t: number) => {
        // the hands open and what was in them falls; one knee, then the other; the hands come up as the weight arrives
        guardArmed(p);
        const let_ = smoothstep(0.02, Y.drop, t), low = pulse(t, 0.05, 0.4, 0.7, Y.up), square = smoothstep(0.2, 0.95, t), up = smoothstep(0.5, Y.up, t);
        p.hips(0.035 * pulse(t, 0.05, 0.25, 0.6, 0.95), hipY(t), 0.02 * square, lerp(6, 3, square) + 7 * low, -28 * (1 - square), 0);
        p.spine(lerp(10, -2, up) + 6 * low, -10 * (1 - square), 0);
        p.head(lerp(4, -3, up) + 2 * settle(t - Y.two, 2, 6), 34 * (1 - square), 0);
        for (const side of SIDES) {
          const L = side === 'L', mine = smoothstep(L ? 0.56 : 0.5, L ? Y.up + 0.06 : Y.up, t), out = pulse(t, 0.05, 0.36, 0.55, 1);
          const from: V3 = L ? [0.1, 0.11, 0.38] : [0.12, -0.02, 0.26], to = UP[side];
          p.arm(side, { ...REST, shrug: lerp(6, 7, mine) });
          p.reach(side, { at: [lerp(from[0], to[0], mine) + 0.17 * out, lerp(from[1], to[1], mine) - 0.1 * out, lerp(from[2], to[2], mine) + 0.06 * out], space: 'body', elbow: [lerp(L ? 0.3 : 0.4, 0.5, mine), -1, 0], roll: lerp(0, ROLL[side], smoothstep(0.05, 0.7, t)) });
        }
        p.grip('R', { ...p.grips.R!, mix: 1 - let_ });
        p.fingers('both', lerp(1, 0.08, let_));
        const [r, ry] = stepped(t, 0.16, Y.one - 0.16, 0.05), [l, ly] = stepped(t, Y.one, Y.two, 0.05);
        p.foot('R', { x: lerp(-0.06, -KNELT.x, r), z: lerp(-0.24, KNELT.z, r), y: ry, yaw: lerp(50, -KNELT.yaw - 6, r), pitch: lerp(16, KNELT.pitch, r) });
        p.foot('L', { x: lerp(0.04, KNELT.x, l), z: lerp(0.22, KNELT.z, l), y: ly, yaw: lerp(0, KNELT.yaw, l), pitch: lerp(0, KNELT.pitch, l) });
      };
    })(),
  },

  YieldHold: {
    label: 'Given up, hands raised', group: 'Fight', duration: 10, loop: true,
    fn: (() => {
      // up at whoever stands there, down before them, aside to see who else there is
      const look = looks(10, [0.8, 5, 13], [3.1, -3, -9], [5.0, 24, 2], [6.4, 4, 11], [8.8, 0, 0]), weight = shifts(10, [2.4, 0.35], [7.2, -0.3]), tire = curve([[0, 0], [4, 0.5], [4.5, 0.55], [5.1, 0], [8, 0.35], [8.6, 0], [10, 0]]);
      return (p: Pose, _t: number, u: number) => {
        const w = weight(u), k = tire(u * 10);
        surrendered(p, breath(u, 4), 0.35 * k);
        p.hipsOffset.x += 0.02 * w.k;
        lookWith(p, look(u), 0.18, 0);
      };
    })(),
  },
  YieldHard: {
    label: 'Given up, unbowed', group: 'Fight', duration: 10, loop: true,
    fn: (() => {
      // upright, the hands no higher than they must be, the eyes on whoever stands there and off them only to size up the next
      const look = looks(10, [0.6, 0, 10], [4.2, -26, 4], [5.5, 0, 12], [9.2, 0, 8]);
      return (p: Pose, _t: number, u: number) => {
        const b = breath(u, 3);
        surrendered(p, b, 0, 0, 1);
        p.hips(0, DOWN + 0.004 - 0.003 * b, 0.02, 0, 0, 0);
        p.spine(-6 - 1.6 * b, 0, 0);
        p.head(-1 + 0.6 * b, 0, 0);
        for (const side of SIDES) p.reach(side, { at: [0.3, (side === 'L' ? 0.13 : 0.16) + 0.004 * b, 0.13], space: 'body', elbow: [0.7, -1, 0], roll: -78 });
        lookWith(p, look(u), 0.1, 0);
      };
    })(),
  },
  YieldAfraid: {
    label: 'Given up, afraid', group: 'Fight', duration: 9, loop: true,
    fn: (() => {
      // sunk down and small, the head between the arms; a glance up that is taken back at once, and a start at nothing
      const look = looks(9, [1.2, 6, -4], [3.4, -4, 22], [4.1, 3, -8], [6.6, -12, 6], [7.3, 0, 0]), start = curve([[0, 0], [4.02, 0], [4.12, 1], [4.4, 0.7], [5.4, 0], [9, 0]]);
      return (p: Pose, _t: number, u: number) => {
        const s = start(u * 9), t = u * 9, shake = Math.sin(TAU * 7 * t) * (0.5 + 0.5 * s) * (0.6 + 0.4 * Math.sin(TAU * u * 2));
        surrendered(p, breath(u, 6), 1 + 0.25 * s, shake);
        lookWith(p, look(u), 0.15, 0);
      };
    })(),
  },

  YieldBound: {
    label: 'Hands bound behind the back', group: 'Fight', duration: B.all, loop: false, body: 0, holds: true, sized: true, loops: [B.from, B.to], with: [{ clip: 'BindHands', left: 0, ahead: -BEHIND, yaw: 0 }],
    fn: (p, t) => {
      // one arm is brought down and round, then the other; a pull through the shoulders as the cord is drawn tight
      const k = smoothstep(0.05, B.met, t), w = Math.sin((TAU * (t - B.from)) / (B.to - B.from)) * pulse(t, B.met, B.from, B.to, B.to + 0.2), tug = 0.5 * w * w + pulse(t, B.to + 0.1, B.tight - 0.05, B.tight + 0.05, B.off + 0.15);
      surrendered(p);
      mixPose(p, (q) => bound(q, 0, tug), k);
      // the trunk goes with the arms, the shoulder of each back as it is brought round, and lets a breath go once it is done
      p.spine(lerp(-2, 5 - 5 * tug, k) + 4 * pulse(t, 0.1, 0.6, 0.9, B.met) - 1.7 * pulse(t, B.off, B.off + 0.4, B.off + 0.55, B.all), shoulders(t) - 3 * tug * k, 0);
      for (const side of SIDES) {
        // let down past the side with the elbow giving, and only then taken round behind the seat: one arm a moment after the other
        const L = side === 'L', s = L ? 0.25 : 0, down = smoothstep(s, s + 0.55, t), back = smoothstep(s + 0.4, s + 1, t);
        p.arm(side, { ...REST, swing: lerp(8, -26, back), elbow: lerp(70, 34, down), shrug: 7 });
        p.reach(side, { at: UP[side], space: 'body', elbow: [0.5, -1, 0], roll: ROLL[side], mix: 1 - down });
        p.reachOver(side, { at: L ? [-0.01, 0.03 + 0.01 * tug, -0.15] : [0.01, 0.055 - 0.01 * tug, -0.195], space: 'hips', elbow: [1, -0.25, -0.55], roll: 60, mix: back });
      }
      p.fingers('both', lerp(0.08, 0.75, k));
    },
  },
  YieldKept: {
    label: 'Kneeling, hands bound behind', group: 'Fight', duration: 9, loop: true,
    fn: (() => {
      const look = looks(9, [0.8, 14, 14], [2.6, 0, 0], [5.6, -18, 6], [7.2, 0, 0]);
      return (p: Pose, _t: number, u: number) => {
        bound(p, breath(u, 4), pulse(u, 0.42, 0.45, 0.47, 0.53) + 0.7 * pulse(u, 0.53, 0.56, 0.58, 0.65));
        lookWith(p, look(u), 0.18, 0);
      };
    })(),
  },
  BindHands: {
    label: 'Bind the hands of somebody kneeling', group: 'Act', duration: B.all, loop: false, body: 0, sized: true, loops: [B.from, B.to], with: [{ clip: 'YieldBound', left: 0, ahead: BEHIND, yaw: 0 }],
    fn: (p, t) => {
      // astride their calves, stooped over the wrists: they are brought together, the cord goes round and round and is drawn tight
      const down = smoothstep(0.1, B.take + 0.1, t) * (1 - smoothstep(B.off, B.all - 0.05, t)), on = pulse(t, 0.25, B.take, B.off, B.all - 0.3), round = (TAU * 2 * (t - B.from)) / (B.to - B.from), wind = pulse(t, B.met, B.from, B.to, B.to + 0.15), tight = pulse(t, B.to + 0.1, B.tight - 0.05, B.tight + 0.05, B.off + 0.1);
      stand(p);
      p.hips(sway(t), -0.03 - (0.25 + 0.6 * (p.size - 1)) * down, -0.14 * down, 2 + 27 * down, 0, 0);
      p.spine(24 * down - 6 * tight, 3 * wind * Math.sin(round), 0);
      p.head(12 * down, 0, 0);
      const met = smoothstep(B.take, B.met, t), z = (BEHIND + WRISTS[1]) / p.size, y = WRISTS[0] / p.size;
      for (const side of SIDES) {
        const L = side === 'L', goes = L ? 0 : wind;
        p.arm(side, { ...REST });
        p.reach(side, { at: [lerp(0.22, 0.06, met) + goes * 0.05 * (1 - Math.cos(round)) * 0.5 + 0.06 * tight, y + goes * 0.05 * Math.sin(round) + 0.02 * tight, z - goes * 0.04 * (1 - Math.cos(round))], space: 'world', elbow: [1, -0.4, -0.3], roll: -40, mix: on });
      }
      p.fingers('both', lerp(0.4, 0.8, on));
      const [l, ly] = stepped(t, 0.18, 0.44, 0.05), [r, ry] = stepped(t, 0.74, 1.0, 0.05), [bl, bly] = stepped(t, B.off + 0.12, B.off + 0.38, 0.04), [br, bry] = stepped(t, B.off + 0.7, B.all - 0.14, 0.04);
      p.foot('L', { x: 0.07 + 0.13 * (l - bl), z: 0.02 + 0.05 * (l - bl), y: ly + bly, yaw: 18 });
      p.foot('R', { x: -0.07 - 0.13 * (r - br), z: -0.02 - 0.05 * (r - br), y: ry + bry, yaw: 18 });
    },
  },

  YieldRise: {
    label: 'Up again, hands open', group: 'Fight', duration: 1.7, loop: false,
    fn: (p, t) => {
      surrendered(p);
      rising(p, t);
      const low = smoothstep(0.75, 1.6, t);
      for (const side of SIDES) {
        p.arm(side, { ...REST, shrug: lerp(7, 2, low) });
        p.reach(side, { at: [lerp(UP[side][0], 0.27, low), lerp(UP[side][1], -0.15, low), lerp(UP[side][2], 0.24, low)], space: 'body', elbow: [0.6, -1, -0.2 * low], roll: lerp(ROLL[side], -95, low) });
      }
      p.fingers('both', lerp(0.08, 0.14, low));
    },
  },

  FleeRun: {
    label: 'Run for your life', group: 'Move', duration: STRIDES * FLEE.time, loop: true, speed: FLEE.speed, paced: true, fine: true,
    fn: (() => {
      const run = going(FLEE);
      const back = curve([[0, 0], [2.1, 0], [2.7, 1], [3.45, 1], [4.05, 0], [STRIDES, 0]]);
      return (p: Pose, t: number, u: number) => {
        const s = u * STRIDES, k = back(s);
        run(p, t, s % 1);
        // over the left shoulder: the chest opens to it, the chin comes up on the shoulder, and the legs run on without it
        const y = p.q.Hips.clone();
        lookWith(p, { yaw: 92 * k, up: -4 * k, chest: 92 * k, hips: 0 }, 0.22, 0);
        p.q.Hips.copy(y);
      };
    })(),
  },
  FleeCaught: {
    label: 'Caught as they run', group: 'Fight', duration: C.all, loop: false, turn: 180,
    fn: (() => {
      // the shoulders are stopped and the legs run on from under them; then round on the left foot, the hands coming up
      const own = curve([[0, 0], [0.26, 4], [0.46, 26], [0.78, 108], [1.02, 162], [1.22, 181], [C.all, 180]]), jerk = curve([[0, 0], [C.held, 1], [0.24, 0.85], [0.5, 0], [C.all, 0]]);
      // (over the left foot while the right goes round, over the right one while the left follows)
      const overX = curve([[0, 0], [0.4, 0], [0.62, 0.04], [0.8, 0.05], [0.98, 0.13], [1.12, 0.13], [1.4, 0], [C.all, 0]]), overZ = curve([[0, 0], [0.13, 0.08], [0.34, -0.11], [0.46, -0.08], [0.62, 0.04], [0.8, 0.06], [0.98, 0.2], [1.12, 0.19], [1.4, 0], [C.all, 0]]);
      return (p: Pose, t: number) => {
        const gone = (180 * t) / C.all, yaw = own(t) - gone, j = clamp(jerk(t), 0, 1), up = smoothstep(0.4, 1.0, t), late = own(t - 0.06) - own(t);
        // places on the ground where it was caught: the left foot thrown out ahead, the right one behind; the right goes round it
        const step = (from: V3, to: V3, a: number, b: number) => {
          const [k, y] = stepped(t, a, b, 0.07), [x, z] = since(gone, lerp(from[0], to[0], k), lerp(from[1], to[1], k));
          return { x, z, y, yaw: lerp(from[2], to[2], k) - gone };
        };
        // (at the end, turned right round, the left foot leads as it does in the guard; a foot's own yaw is outward, so the right one's is the other way)
        const l1 = step([0.12, 0.34, 10], [0.03, 0.05, 70], 0.3, 0.52), l2 = step([0.03, 0.05, 70], [-0.14, -0.22, 180], 0.94, 1.2), l = t < 0.85 ? l1 : l2;
        const r = step([-0.12, -0.3, 0], [0.16, 0.24, 148], 0.56, 0.92);
        const [hx, hz] = since(gone, overX(t), overZ(t));
        p.hips(hx, -0.07 - 0.1 * pulse(t, 0.05, 0.26, 0.5, 0.9), hz, lerp(14, 5, smoothstep(0, 0.6, t)) - 22 * j, yaw - 14 * up, 0);
        p.spine(lerp(14, 6, smoothstep(0, 0.6, t)) - 30 * j, 0.8 * late, 0);
        p.head(16 * j - 6, 26 * pulse(t, 0.24, 0.42, 0.7, 1.05) + 14 * up, 0);
        for (const side of SIDES) {
          const L = side === 'L';
          p.arm(side, { raise: lerp(-56, -28, j), swing: lerp(L ? 34 : -30, 30, j), elbow: lerp(70, 40, j), twist: 0, shrug: 8 });
          p.reach(side, { at: [L ? 0.17 : 0.18, L ? 0.12 : 0.08, L ? 0.36 : 0.32], space: 'body', elbow: [0.6, -1, 0], roll: -70, mix: up });
        }
        p.fingers('both', 0.1);
        p.foot('L', { x: l.x - HIP, z: l.z, y: l.y, yaw: l.yaw, pitch: -14 * pulse(t, -0.1, 0, 0.12, 0.3) });
        p.foot('R', { x: r.x + HIP, z: r.z, y: r.y, yaw: -r.yaw, pitch: 40 * pulse(t, -0.1, 0, 0.5, 0.8) });
      };
    })(),
  },
};

const at = (t: number, kind: ClipMark['kind'], bone: ClipMark['bone']): ClipMark => ({ t, kind, bone });
export const YIELDING_MARKS: Record<string, ClipMark[]> = {
  Yield: [at(Y.drop, 'release', 'RightHand'), at(Y.drop, 'release', 'LeftHand'), at(Y.one - 0.16, 'step', 'RightFoot'), at(Y.one, 'land', 'RightLowerLeg'), at(Y.two, 'land', 'LeftLowerLeg')],
  YieldBound: [at(B.take, 'struck', 'RightHand'), at(B.off, 'release', 'RightHand')],
  BindHands: [at(0.44, 'step', 'LeftFoot'), at(B.take, 'reach', 'LeftHand'), at(B.take, 'reach', 'RightHand'), at(1, 'step', 'RightFoot'), at(B.off, 'release', 'LeftHand'), at(B.off, 'release', 'RightHand'), at(B.off + 0.38, 'step', 'LeftFoot'), at(B.all - 0.14, 'step', 'RightFoot')],
  YieldRise: [at(0.5, 'step', 'LeftFoot'), at(1.36, 'step', 'RightFoot')],
  // (the left foot lands as a stride begins, the right one half a stride on)
  FleeRun: Array.from({ length: 2 * STRIDES }, (_, i) => at((i * FLEE.time) / 2, 'step', i % 2 ? 'RightFoot' : 'LeftFoot')),
  FleeCaught: [at(C.held, 'struck', 'Chest'), at(0.52, 'step', 'LeftFoot'), at(0.92, 'step', 'RightFoot'), at(1.2, 'step', 'LeftFoot')],
};
