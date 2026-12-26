import { clamp, lerp, smoothstep, TAU } from '../core/math';
import type { ClipDef, ClipMark } from './gait';
import { breath } from './living';
import { curve, type Pose } from './pose';
import { GUARD_L, GUARD_R, REST, stand } from './story';
import { fights, from, next, oneHand, staff, twoHands, type Moved } from './strikes';
import { LOW_BLADE, SHOULDERED, UPRIGHT, type V3 } from './weapons';

/**
 * Blows and spells for somebody whose legs have something else to do: laid over a walk, a run or a step to the side as a gesture
 * ('upper'), they go straight ahead of where the figure faces. The hips hardly turn, for they are the gait's; what winds up and
 * follows through is the waist and the chest, and the feet stay where they are. The trunk stays square over hips that a gait has
 * turned (`ClipDef.squares`). Each begins and ends as its weapon is carried (`CarryBlade`, `CarryGreat`, `CarryStaff`), so that one
 * joins on to the next.
 */
const none: Pick<Moved, 'steps' | 'heels'> = { steps: [], heels: [] };

const CUT = next(from(LOW_BLADE), {
  ...none,
  hips: [[0.17, -0.01, -0.055, -0.02, 2, -7], [0.36, 0, -0.085, 0.03, 4, 5], [0.5, 0, -0.085, 0.035, 4, 7], [0.9, 0, -0.036, 0, 1, 0]],
  trunk: [[0.18, -2, -32, 4], [0.35, 8, 6, -3], [0.47, 11, 26, -5], [0.58, 9, 24, -4], [0.9, 2, 0, 1]],
  arm: [
    [0.1, [-0.42, -0.05, 0.05], [-0.6, 0.7, 0.35], [-0.2, -0.5, 0.84], [-0.9, -0.6, -0.5]],
    [0.2, [-0.38, 0.26, -0.05], [-0.22, 0.7, -0.68], [-0.1, 0.68, 0.72], [-0.9, -0.4, -0.4]],
    [0.28, [-0.25, 0.27, 0.34], [-0.1, 0.95, 0.3], [0.2, -0.25, 0.95], [-0.8, -0.6, -0.1]],
    [0.34, [-0.08, 0.02, 0.6], [0, 0.52, 0.85], [0.3, -0.82, 0.5], [-0.5, -1, 0]],
    [0.42, [0.14, -0.17, 0.48], [0.45, 0.12, 0.88], [0.3, -0.95, -0.02]],
    [0.55, [0.23, -0.27, 0.32], [0.72, -0.1, 0.68], [0.1, -0.98, -0.2], [-0.4, -1, 0.1]],
    [0.73, [-0.08, -0.35, 0.26], [0.3, -0.25, 0.92], [0, -0.96, -0.26]],
    [0.9, LOW_BLADE.fist, LOW_BLADE.blade, LOW_BLADE.edge, LOW_BLADE.elbow],
  ],
  free: [[0.18, -50, 22, 52, 0, 3], [0.4, -46, -30, 48, 0, 2], [0.56, -46, -34, 48, 0, 2], [0.9, -68, -5, 26, -8, 0]],
});
const HEW = next(from(SHOULDERED), {
  ...none,
  hips: [[0.24, -0.01, -0.045, -0.02, -1, -5], [0.44, 0, -0.1, 0.03, 5, 2], [0.56, 0, -0.115, 0.035, 6, 3], [1.05, 0, -0.036, 0, 1, 0]],
  trunk: [[0.23, -9, -24, 3], [0.33, -7, -18, 2], [0.45, 12, 6, 0], [0.56, 20, 12, -1], [0.7, 17, 10, -1], [0.9, 6, 0, 1], [1.05, 2, 0, 1]],
  arm: [
    [0.21, [-0.1, 0.36, 0.14], [-0.14, 0.5, -0.86], [0, 0.86, 0.5], [-1, -0.2, -0.1]],
    [0.31, [-0.06, 0.38, 0.26], [-0.04, 0.8, -0.6], [0, 0.6, 0.8], [-1, -0.3, 0]],
    [0.38, [-0.02, 0.2, 0.5], [0, 0.86, 0.5], [0.02, -0.5, 0.86], [-1, -0.5, 0]],
    [0.44, [-0.01, -0.05, 0.51], [0, 0.52, 0.85], [0.02, -0.85, 0.52], [-0.9, -0.8, 0]],
    [0.53, [0, -0.27, 0.4], [0.03, 0.16, 0.98], [0, -0.98, 0.16]],
    [0.67, [0, -0.27, 0.39], [0.03, 0.2, 0.98], [0, -0.98, 0.2]],
    [0.87, [-0.06, -0.06, 0.38], [-0.14, 0.9, 0.42], [-0.02, -0.42, 0.9], [-0.8, -1, -0.2]],
    [1.05, SHOULDERED.fist, SHOULDERED.blade, SHOULDERED.edge, SHOULDERED.elbow],
  ],
  free: [],
});
const POLE = next(from(UPRIGHT, 28), {
  ...none,
  hips: [[0.2, -0.01, -0.045, -0.02, 0, -6], [0.4, 0, -0.09, 0.03, 4, 4], [0.52, 0, -0.1, 0.035, 5, 6], [1, 0, -0.036, 0, 1, 0]],
  trunk: [[0.2, -6, -28, 3], [0.39, 10, 6, 0], [0.5, 14, 22, -2], [0.64, 12, 19, -2], [1, 2, 0, 1]],
  arm: [
    [0.17, [-0.25, 0.01, 0.3], [0.05, 1, -0.06], [-0.4, 0.12, 0.9], [-0.9, -0.8, -0.2]],
    [0.27, [-0.2, 0.08, 0.33], [0.03, 0.99, -0.12], [0, 0.12, 0.99], [-1, -0.6, -0.3]],
    [0.33, [-0.19, 0.01, 0.25], [0.03, 0.78, 0.62], [0, -0.62, 0.78], [-0.8, -0.7, -0.5]],
    [0.39, [-0.18, -0.12, 0.12], [0.09, 0.34, 0.94], [0, -0.94, 0.34], [-0.7, -0.8, -0.6]],
    [0.49, [-0.18, -0.16, 0.12], [0.1, 0.06, 0.99], [0, -1, 0.06]],
    [0.64, [-0.18, -0.16, 0.12], [0.1, 0.12, 0.99], [0, -0.99, 0.12]],
    [0.82, [-0.3, -0.15, 0.26], [0, 0.88, 0.47], [-0.3, -0.45, 0.84], [-0.6, -1, -0.4]],
    [1, UPRIGHT.fist, UPRIGHT.blade, UPRIGHT.edge, UPRIGHT.elbow],
  ],
  free: [[0.8, -50, 20, 50, 0, 1], [1, -68, -5, 28, -8, 0]],
});
const STAB = next(from(LOW_BLADE), {
  ...none,
  hips: [[0.15, -0.01, -0.06, -0.025, 2, -7], [0.3, 0, -0.08, 0.035, 4, 6], [0.4, 0, -0.08, 0.035, 4, 6], [0.76, 0, -0.036, 0, 1, 0]],
  trunk: [[0.16, 1, -32, 2], [0.3, 7, 9, -2], [0.39, 9, 27, -4], [0.52, 6, 14, -2], [0.76, 2, 0, 1]],
  arm: [
    [0.13, [-0.36, -0.2, -0.02], [0.04, 0.06, 1], [0, -1, 0.06], [-0.5, -0.4, -1]],
    [0.2, [-0.34, -0.23, 0.06], [0.04, 0.32, 0.95], [0, -0.95, 0.32], [-0.5, -0.4, -1]],
    [0.3, [-0.1, -0.1, 0.6], [0.13, 0.46, 0.88], [0, -0.88, 0.46], [-0.7, -0.9, -0.2]],
    [0.37, [-0.07, -0.08, 0.65], [0.1, 0.5, 0.86], [0, -0.86, 0.5]],
    [0.52, [-0.25, -0.24, 0.3], [0, 0.2, 0.98], [0, -0.98, 0.2], [-0.6, -0.7, -0.7]],
    [0.76, LOW_BLADE.fist, LOW_BLADE.blade, LOW_BLADE.edge, LOW_BLADE.elbow],
  ],
  free: [[0.16, -48, -34, 56, 0, 3], [0.32, -48, 24, 62, 0, 3], [0.42, -48, 26, 62, 0, 3], [0.76, -68, -5, 26, -8, 0]],
});

const mix3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/** A stance with the hips ahead, the feet under it: what a figure has that throws one of these standing. */
const stance = (p: Pose, down: number, ahead: number, pitch: number, yaw: number): void => {
  p.hips(0, -0.036 - down, ahead, 1 + pitch, yaw, 0);
  p.foot('L', { x: 0.07, z: 0.1, yaw: 10 });
  p.foot('R', { x: -0.08, z: -0.1, yaw: 22, pitch: 6 });
};
const PUNCH = 0.23, CAST = 0.36, BURST = 0.42;

export const AHEAD: Record<string, ClipDef> = {
  CutQuick: { label: 'Cut, on the move', group: 'Fight', duration: 0.9, loop: false, squares: true, fn: fights(CUT, oneHand) },
  HewQuick: { label: 'Hew in both hands, on the move', group: 'Fight', duration: 1.05, loop: false, squares: true, sized: true, fn: fights(HEW, twoHands) },
  StaffQuick: { label: 'Strike with a staff, on the move', group: 'Fight', duration: 1, loop: false, squares: true, fn: fights(POLE, staff((t) => smoothstep(0.01, 0.25, t) * (1 - smoothstep(0.64, 0.88, t)))) },
  StabQuick: { label: 'Stab, on the move', group: 'Fight', duration: 0.76, loop: false, squares: true, fn: fights(STAB, oneHand) },
  PunchQuick: {
    label: 'Punch, on the move', group: 'Fight', duration: 0.72, loop: false, squares: true,
    fn: (() => {
      const fist = curve([[0, 0], [0.12, -0.3], [PUNCH, 1.04], [0.3, 1], [0.38, 0.9], [0.72, 0]]), body = curve([[0, 0], [0.1, -1], [PUNCH, 0.35], [0.31, 1], [0.42, 0.85], [0.72, 0]]);
      return (p: Pose, t: number) => {
        const v = fist(t), c = clamp(v, 0, 1), load = clamp(-v / 0.3, 0, 1), h = body(t + 0.02), b = body(t);
        stance(p, 0.05 + 0.02 * Math.abs(h), 0.02 * h, 3 + 2 * c, 6 * h);
        p.spine(6 + 3 * c, 28 * b, -3 * b);
        p.head(2, -30 * b, 2 * b);
        for (const side of ['L', 'R'] as const) p.arm(side, { ...REST, shrug: 6 + (side === 'R' ? 6 * c : 0) });
        p.reach('R', { at: mix3(mix3(GUARD_R, [0.2, -0.1, 0.12], load), [0.1, 0.12, 0.74], c), space: 'body', elbow: [0.5, -1, 0], roll: -80 * c });
        p.reach('L', { at: mix3(GUARD_L, [0.1, 0.1, 0.2], clamp(b, 0, 1)), space: 'body', elbow: [0.3, -1, 0] });
        p.fingers('both', 1);
      };
    })(),
  },
  CastQuick: {
    label: 'Cast, on the move', group: 'Ranged', duration: 0.95, loop: false, squares: true,
    fn: (() => {
      const gather = curve([[0, 0], [0.2, 1], [0.26, 1], [0.95, 0]]), out = curve([[0, 0], [0.22, 0], [CAST, 1.04], [0.44, 1], [0.56, 0.97], [0.95, 0]]), body = curve([[0, 0], [0.2, -1], [CAST, 0.3], [0.47, 1], [0.6, 0.85], [0.95, 0]]);
      return (p: Pose, t: number) => {
        // drawn back to the ribs with the palm up, and thrown from there off the open hand
        const g = gather(t), c = clamp(out(t), 0, 1.04), b = body(t), on = clamp(Math.max(g, c), 0, 1);
        stand(p);
        stance(p, 0.02 + 0.03 * on, 0.025 * b, 2 * b, 6 * b);
        p.spine(3 + 4 * b, 28 * b, -3 * b);
        p.head(-1, -30 * b, 2 * b);
        p.arm('R', { ...REST, wrist: [lerp(24 * g, -58, clamp(c, 0, 1)), 0, 0], shrug: 7 * on });
        p.reach('R', { at: mix3([0.2, -0.1, 0.08], [0.12, 0.13, 0.58], c), space: 'body', elbow: mix3([0.5, -0.6, -1], [1, -1, 0], clamp(c, 0, 1)), roll: -52 * clamp(c, 0, 1), mix: on });
        p.arm('L', { raise: lerp(REST.raise!, -46, on), swing: lerp(REST.swing ?? 0, -26 * b, on), elbow: lerp(REST.elbow ?? 0, 46, on), twist: REST.twist ?? 0 });
        p.fingers('R', lerp(0.55, 0.02, clamp(c, 0, 1))).fingers('L', 0.5);
      };
    })(),
  },
  BurstQuick: {
    label: 'Cast with both hands, on the move', group: 'Ranged', duration: 1.1, loop: false, squares: true,
    fn: (() => {
      const gather = curve([[0, 0], [0.24, 1], [0.31, 1], [1.1, 0]]), out = curve([[0, 0], [0.28, 0], [BURST, 1.03], [0.5, 1], [0.66, 0.97], [1.1, 0]]), body = curve([[0, 0], [0.24, -1], [BURST, 0.7], [0.54, 1], [0.7, 0.8], [1.1, 0]]);
      return (p: Pose, t: number) => {
        // a ball of it between the palms at the hip on the right, and pushed off with both
        const g = gather(t), c = clamp(out(t), 0, 1.03), k = clamp(c, 0, 1), b = body(t), on = clamp(Math.max(g, c), 0, 1), turn = b < 0 ? 30 * b : 6 * b;
        stand(p);
        stance(p, 0.03 + 0.04 * on, 0.03 * b, 3 * b, 0.2 * turn);
        p.spine(4 + 8 * b, turn, 0);
        p.head(-2 - 3 * b, -turn, 0);
        for (const side of ['L', 'R'] as const) {
          const s = side === 'L' ? 1 : -1;
          p.arm(side, { ...REST, wrist: [-58 * k, 0, 0], shrug: 7 * on });
          // (each arm's own x is out to its side: gathered, both hands are off to the right, one over the other)
          p.reach(side, { at: mix3([-s * 0.13, s > 0 ? 0.02 : -0.16, 0.24], [0.125, 0.1, 0.56], c), space: 'body', elbow: [1, lerp(-0.8, -1, k), lerp(-0.4, 0, k)], roll: -52 * k, mix: on });
        }
        p.fingers('both', lerp(0.45, 0.04, k));
      };
    })(),
  },
  ChannelQuick: {
    label: 'Channel, on the move', group: 'Ranged', duration: 2, loop: true, squares: true,
    fn: (p, _t, u) => {
      // it pushes back in waves, and the chest leans into each and gives a little
      const a = u * TAU, beat = Math.sin(a * 2), slow = Math.sin(a), tr = Math.sin(a * 12);
      stance(p, 0.05, 0.01 * beat, 3, slow);
      p.spine(6 + 2.5 * beat, 4 * slow, 0.8 * slow);
      p.head(-3 - beat, -4 * slow, 0);
      for (const side of ['L', 'R'] as const) {
        p.arm(side, { ...REST, wrist: [-58, 0, 0], shrug: 7 + breath(u, 2) });
        p.reach(side, { at: [0.125 + 0.008 * beat, 0.11 + 0.004 * tr, 0.55 + 0.014 * beat], space: 'body', elbow: [1, -1, 0], roll: -52 });
      }
      p.fingers('both', 0.07 + 0.05 * beat);
    },
  },
};

export const AHEAD_MARKS: Record<string, ClipMark[]> = {
  CutQuick: [{ t: 0.34, kind: 'strike', bone: 'RightHand' }],
  HewQuick: [{ t: 0.44, kind: 'strike', bone: 'RightHand' }],
  StaffQuick: [{ t: 0.39, kind: 'strike', bone: 'RightHand' }],
  StabQuick: [{ t: 0.3, kind: 'strike', bone: 'RightHand' }],
  PunchQuick: [{ t: PUNCH, kind: 'strike', bone: 'RightHand' }],
  CastQuick: [{ t: CAST, kind: 'launch', bone: 'RightHand' }],
  BurstQuick: [{ t: BURST, kind: 'launch', bone: 'LeftHand' }, { t: BURST, kind: 'launch', bone: 'RightHand' }],
};
