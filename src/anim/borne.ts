import { TAU } from '../core/math';
import { ClipDef } from './gait';
import { breath, looks, lookWith } from './living';
import { Pose } from './pose';
import { REST } from './story';

/**
 * Somebody carried by somebody else: a child on a lap or on an arm, somebody lying in another's arms, one who is borne by two,
 * one who goes on another's shoulder. The clips say how each of them holds themselves; where the one who is carried comes to be,
 * and the hands on each other, is worked out from the two bodies (`src/world/borne.ts`). What the bearers do is a gesture: their legs
 * stand or go as the game has them.
 */
const sin = Math.sin;
/** How far ahead of whoever has somebody under the arms the one goes who has their legs, metres. */
export const TWO_APART = 1;

export const BORNE_CLIPS: Record<string, ClipDef> = {
  SitLap: {
    label: 'Sit on a lap',
    group: 'Act',
    duration: 10,
    loop: true,
    body: 0,
    fn: (() => {
      const look = looks(10, [1.2, -14, -4], [3.9, 18, 10], [6.1, 6, -8], [8.3, 0, 0]);
      return (p: Pose, _t: number, u: number) => {
        // on somebody's thigh, their chest to the left: leant into it, the hands in the lap, the shins hanging and one of them going a little
        const b = breath(u, 4), a = u * TAU, kick = sin(3 * a) * (0.6 - 0.4 * Math.cos(a));
        p.hips(0, -0.485, -0.07, -8, 0, -3);
        p.spine(15 - 1.2 * b, 6, -13);
        p.head(3 + 0.6 * b, 8, -12);
        p.arm('L', { ...REST, shrug: 3 + b }), p.arm('R', { ...REST, shrug: b });
        p.reach('L', { at: [0.1, 0.075, 0.12], space: 'hips', elbow: [0.5, -0.6, -1], roll: -40 });
        p.reach('R', { at: [0.05, 0.09, 0.215], space: 'hips', elbow: [1, -0.6, -0.6], roll: -45 });
        p.fingers('L', 0.5), p.fingers('R', 0.45);
        p.foot('L', { x: 0.0, y: 0.05, z: 0.40, pitch: 32, yaw: 4, free: 1 });
        p.foot('R', { x: -0.02, y: 0.055, z: 0.43 + 0.04 * kick, pitch: 28 - 6 * kick, yaw: 6, free: 1 });
        lookWith(p, look(u), 0.2, 0);
      };
    })(),
  },
  OnArm: {
    label: 'Sit on an arm',
    group: 'Act',
    duration: 8,
    loop: true,
    body: 0,
    fn: (() => {
      const look = looks(8, [0.9, 34, 0], [3.4, -8, 4], [5.6, 20, -4]);
      return (p: Pose, _t: number, u: number) => {
        // on somebody's forearm, their chest to the right: the shins hanging before it, the near arm round their neck and the other hand in the lap
        const b = breath(u, 3), a = u * TAU, kick = sin(2 * a) * (0.5 + 0.5 * sin(a));
        p.hips(0, -0.485, -0.07, -6, 0, 2);
        p.spine(11 - 1.2 * b, -4, 5);
        p.head(-2 + 0.6 * b, -4, 6);
        p.arm('L', { ...REST, shrug: b }), p.arm('R', { ...REST, shrug: 8 + b });
        p.reach('R', { at: [0.2, 0.14, 0.2], space: 'chest', elbow: [1, 0.1, -0.2], roll: -50 });
        p.reach('L', { at: [0.05, 0.085, 0.2], space: 'hips', elbow: [1, -0.6, -0.6], roll: -45 });
        p.fingers('both', 0.35);
        p.foot('L', { x: 0.02, y: 0.05, z: 0.41 + 0.03 * kick, pitch: 30 - 5 * kick, yaw: 6, free: 1 });
        p.foot('R', { x: 0.0, y: 0.045, z: 0.39, pitch: 34, yaw: 4, free: 1 });
        lookWith(p, look(u), 0.15, 0);
      };
    })(),
  },
  HoldChild: {
    label: 'Hold a child on the arm',
    group: 'Act',
    duration: 6,
    loop: true,
    body: 0,
    fn: (() => {
      const look = looks(6, [1.1, 30, 6], [3.6, 0, 0]);
      return (p: Pose, _t: number, u: number) => {
        // the left forearm a seat before the hip, the weight over the other foot, the shoulders back against it; the right hand free
        const b = breath(u, 2), s = sin(TAU * u);
        p.hips(-0.03 - 0.005 * s, -0.035, 0.012, -1, 0, 3);
        p.spine(-7 - b, -4, 5 + 0.6 * s);
        p.head(6 + 0.6 * b, 4, -5);
        p.arm('L', { ...REST, shrug: 5 + b, wrist: [0, 0, 0] }), p.arm('R', REST);
        p.reach('L', { at: [0.09, -0.17, 0.35], space: 'chest', elbow: [1, -0.9, -0.3], roll: 70 });
        p.fingers('L', 0.35), p.fingers('R', 0.45);
        p.foot('L', { x: 0.07, z: 0.03, yaw: 18 }), p.foot('R', { x: -0.06, z: -0.02, yaw: 14 });
        lookWith(p, look(u), 0.15, 0);
      };
    })(),
  },
  InArms: {
    label: 'Lie in somebody\'s arms',
    group: 'Act',
    duration: 6,
    loop: true,
    body: 0,
    fn: (p: Pose, _t: number, u: number) => {
      // on the back across two arms, one under the shoulders and one under the knees, whoever carries them to the left: the head fallen
      // against their shoulder, the arm on the far side hanging, the shins too, and all of it going a little with each step and breath
      const b = breath(u, 2), s = sin(TAU * u - 0.6);
      p.hips(0, 0, 0, -58 + 0.6 * s, 0, 0);
      p.spine(20 + 1.4 * b, 6, -4 + 0.5 * s);
      p.head(6 + b, 26, -14 + s);
      p.arm('L', { ...REST, shrug: 4 }), p.arm('R', { ...REST, shrug: -4, wrist: [16, 0, 0] });
      p.reach('L', { at: [0.02, 0.17, 0.12], space: 'hips', elbow: [1, 0, -0.6], roll: -30 });
      p.reach('R', { at: [0.27, 0.72 + 0.006 * b, -0.2 + 0.014 * s], space: 'world', elbow: [1, 0.2, -0.5], roll: 0 });
      p.fingers('both', 0.32);
      p.foot('L', { x: 0.01, y: 0.64, z: 0.62 + 0.01 * s, pitch: 34, yaw: 6, free: 1 });
      p.foot('R', { x: -0.03, y: 0.62, z: 0.6 + 0.014 * sin(TAU * u - 0.9), pitch: 38, yaw: 12, free: 1 });
    },
  },
  BearInArms: {
    label: 'Carry somebody in both arms',
    group: 'Act',
    duration: 6,
    loop: true,
    body: 0,
    fn: (() => {
      const look = looks(6, [1.0, -24, -16], [3.5, 0, 0]);
      return (p: Pose, _t: number, u: number) => {
        // the right arm under somebody's shoulders, the left one under their knees: leant back from them, the elbows in at the ribs
        const b = breath(u, 2);
        p.hips(0, -0.045, 0.03, -3, 0, 0);
        p.spine(-11 - 1.2 * b, 0, 0);
        p.head(12 + 0.8 * b, 0, 0);
        p.arm('L', { ...REST, shrug: 4 + b }), p.arm('R', { ...REST, shrug: 5 + b });
        p.reach('R', { at: [0.21, -0.12, 0.36], space: 'chest', elbow: [0.7, -1, -0.4], roll: 80 });
        p.reach('L', { at: [0.21, -0.17, 0.36], space: 'chest', elbow: [0.7, -1, -0.4], roll: 80 });
        p.fingers('both', 0.4);
        p.foot('L', { x: 0.07, z: 0.03, yaw: 18 }), p.foot('R', { x: -0.07, z: -0.03, yaw: 16 });
        lookWith(p, look(u), 0.1, 0);
      };
    })(),
  },
  BorneByTwo: {
    label: 'Carried by two',
    group: 'Act',
    duration: 6,
    loop: true,
    body: 0,
    fn: (p: Pose, _t: number, u: number) => {
      // held under the arms by one behind the head and at the knees by one who goes ahead: the hips the lowest, the head fallen forward and aside
      const b = breath(u, 2), s = sin(TAU * u - 0.5);
      p.hips(0, -0.18 + 0.004 * s, 0, -46, 0, 0.8 * s);
      p.spine(22 + b, 0, 2);
      p.head(20 + b, -14, 12 + 1.5 * s);
      for (const side of ['L', 'R'] as const) {
        const g = side === 'L' ? 1 : -1;
        p.arm(side, { ...REST, shrug: 14 });
        p.reach(side, { at: [0.36, 0.62 + 0.004 * b, -0.02 + 0.012 * sin(TAU * u - 1 - 0.4 * g)], space: 'world', elbow: [1, 0.4, -0.3], roll: 10 });
        p.foot(side, { x: 0.17 * g, y: 0.42, z: 0.88 + 0.008 * s, pitch: 14, yaw: 12, free: 1 });
      }
      p.fingers('both', 0.35);
    },
  },
  BearShoulders: {
    label: 'Carry somebody under the arms',
    group: 'Act',
    duration: 6,
    loop: true,
    body: 0,
    with: [{ clip: 'BearLegs', left: 0, ahead: TWO_APART, yaw: 0 }],
    fn: (p: Pose, _t: number, u: number) => {
      // behind somebody's head, both arms under theirs and the hands together on their chest; bowed over them, the back straight against the weight
      const b = breath(u, 3);
      p.hips(0, -0.07, -0.05, 10, 0, 0);
      p.spine(6 - 1.2 * b, 0, 0);
      p.head(4 + 0.8 * b, 14, 0);
      p.arm('L', { ...REST, shrug: -2 + b }), p.arm('R', { ...REST, shrug: -2 + b });
      p.reach('R', { at: [0.05, -0.2, 0.38], space: 'chest', elbow: [1, -0.6, -0.3], roll: 10 });
      p.reach('L', { at: [0.03, -0.25, 0.37], space: 'chest', elbow: [1, -0.6, -0.3], roll: 10 });
      p.fingers('both', 0.55);
      p.foot('L', { x: 0.08, z: 0.08, yaw: 16 }), p.foot('R', { x: -0.08, z: -0.08, yaw: 18 });
    },
  },
  LeanOn: {
    label: 'Lean on somebody',
    group: 'Act',
    duration: 6,
    loop: true,
    body: 0,
    fn: (p: Pose, _t: number, u: number) => {
      // the left arm over the shoulders of whoever is there, the weight given to them; the other arm held to the belly, the head low
      const b = breath(u, 3), s = sin(TAU * u);
      p.hips(0.05, -0.07 - 0.004 * b, -0.01, 6, 0, -4);
      p.spine(13 - 1.6 * b, 4, -9 - 0.6 * s);
      p.head(16 + 1.2 * b, -6, -4);
      p.arm('L', { ...REST, shrug: 16 }), p.arm('R', { ...REST, shrug: b });
      p.reach('L', { at: [0.42, 0.16, 0.12], space: 'chest', elbow: [0.4, 0.6, -1], roll: -30 });
      p.reach('R', { at: [0.0, -0.15, 0.17], space: 'chest', elbow: [1, -0.7, -0.2], roll: 0 });
      p.fingers('L', 0.45), p.fingers('R', 0.5);
      p.foot('L', { x: 0.05, z: 0.03, yaw: 14 }), p.foot('R', { x: -0.07, z: -0.04, yaw: 20 });
    },
  },
  PropUp: {
    label: 'Hold somebody up',
    group: 'Act',
    duration: 6,
    loop: true,
    body: 0,
    fn: (() => {
      const look = looks(6, [1.3, -26, -4], [3.4, 0, 0]);
      return (p: Pose, _t: number, u: number) => {
        // somebody's arm over the shoulders and held there by the wrist, the right arm round their back; leant in under them
        const b = breath(u, 2);
        p.hips(-0.03, -0.045, 0, 4, 0, 3);
        p.spine(7 - b, -3, 5);
        p.head(2 + 0.6 * b, -3, -6);
        p.arm('L', { ...REST, shrug: 4 + b }), p.arm('R', { ...REST, shrug: 3 + b });
        p.reach('L', { at: [0.13, -0.03, 0.24], space: 'chest', elbow: [1, -1, 0], roll: 0 });
        p.reach('R', { at: [0.42, -0.2, -0.02], space: 'chest', elbow: [0.4, -0.6, -1], roll: 0 });
        p.fingers('L', 0.7), p.fingers('R', 0.35);
        p.foot('L', { x: 0.08, z: 0.02, yaw: 20 }), p.foot('R', { x: -0.05, z: -0.02, yaw: 10 });
        lookWith(p, look(u), 0.12, 0);
      };
    })(),
  },
  BearLegs: {
    label: 'Carry somebody by the legs',
    group: 'Act',
    duration: 6,
    loop: true,
    body: 0,
    with: [{ clip: 'BearShoulders', left: 0, ahead: -TWO_APART, yaw: 0 }],
    fn: (p: Pose, _t: number, u: number) => {
      // ahead of them, between their knees: a leg under each arm, the hands beside the hips, leant a little forward against what comes behind
      const b = breath(u, 3);
      p.hips(0, -0.05, 0.02, 5, 0, 0);
      p.spine(5 - 1.2 * b, 0, 0);
      p.head(-3 + 0.6 * b, 0, 0);
      for (const side of ['L', 'R'] as const) {
        p.arm(side, { ...REST, shrug: -3 + b });
        p.reach(side, { at: [0.2, -0.36, 0.1], space: 'chest', elbow: [0.8, -0.2, -1], roll: 30 });
      }
      p.fingers('both', 0.6);
      p.foot('L', { x: 0.07, z: 0.05, yaw: 14 }), p.foot('R', { x: -0.07, z: -0.05, yaw: 14 });
    },
  },
  BearPole: {
    label: 'Bear a pole on the shoulder',
    group: 'Act',
    duration: 6,
    loop: true,
    body: 0,
    fn: (() => {
      const look = looks(6, [1.4, 10, -8], [3.6, 0, 0]);
      return (p: Pose, _t: number, u: number) => {
        // the end of a bier's pole on the right shoulder, the hand on it before the face to keep it there; stood up straight under it, the head off to the side
        const b = breath(u, 2);
        p.hips(-0.012, -0.035, 0, 1, 0, 0);
        p.spine(1 - b, 0, -2);
        p.head(1 + 0.6 * b, 4, -5);
        p.arm('L', { ...REST, shrug: b }), p.arm('R', { ...REST, shrug: 4 });
        p.reach('R', { at: [0.17, 0.17, 0.25], space: 'chest', elbow: [0.6, -1, 0.1], roll: 20 });
        p.fingers('R', 0.8), p.fingers('L', 0.45);
        p.foot('L', { x: 0.06, z: 0.03, yaw: 14 }), p.foot('R', { x: -0.06, z: -0.03, yaw: 12 });
        lookWith(p, look(u), 0.15, 0);
      };
    })(),
  },
};
