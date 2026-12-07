import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { ArmPose, curve, GripAim, Pose, rz } from './pose';
import { ClipDef, stride } from './gait';

/**
 * The clips an adventure or story game asks for beyond standing, walking and
 * waving: getting around quietly or with a load, talking and feeling, handling
 * things, and a fight from guard to defeat. Same house style as the basics:
 * clear silhouettes, anticipation before a move, a held extreme after it.
 */

const sin = Math.sin;
const cos = Math.cos;

export type V3 = [number, number, number];

/** Arms hanging the way every one-shot starts and ends. */
export const REST: ArmPose = { raise: -68, swing: -5, elbow: 30, twist: -8 };

export function mixArm(a: ArmPose, b: ArmPose, k: number): ArmPose {
  const wa = a.wrist ?? [0, 0, 0];
  const wb = b.wrist ?? [0, 0, 0];
  return {
    raise: lerp(a.raise ?? 0, b.raise ?? 0, k),
    swing: lerp(a.swing ?? 0, b.swing ?? 0, k),
    fwd: lerp(a.fwd ?? 0, b.fwd ?? 0, k),
    twist: lerp(a.twist ?? 0, b.twist ?? 0, k),
    elbow: lerp(a.elbow ?? 0, b.elbow ?? 0, k),
    shrug: lerp(a.shrug ?? 0, b.shrug ?? 0, k),
    wrist: [lerp(wa[0], wb[0], k), lerp(wa[1], wb[1], k), lerp(wa[2], wb[2], k)],
  };
}

export const mix3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/** 0 → 1 between a and b, back to 0 between c and d. */
export const pulse = (t: number, a: number, b: number, c: number, d: number) => smoothstep(a, b, t) * (1 - smoothstep(c, d, t));
/** A tool swung round an axis: its head goes along `dir`, and its edge leads the way round. */
export const swung = (dir: V3, about: V3, mix = 1): GripAim => ({
  up: dir,
  fwd: [about[1] * dir[2] - about[2] * dir[1], about[2] * dir[0] - about[0] * dir[2], about[0] * dir[1] - about[1] * dir[0]],
  mix,
});
/** A foot picked up and put down again while k goes 0 → 1. */
export const hopOver = (k: number, h: number) => h * sin(Math.PI * clamp(k, 0, 1));

/** Standing easy: the pose a one-shot leaves from and comes back to. */
export function stand(p: Pose): void {
  p.hips(0, -0.03, 0);
  p.arm('L', REST);
  p.arm('R', REST);
  p.fingers('both', 0.45);
  p.foot('L', { x: 0.06, z: 0.02, yaw: 18 });
  p.foot('R', { x: -0.06, z: -0.02, yaw: 14 });
}

/**
 * The weight over one foot, added to what the pose has: `k` + is onto the left foot, − onto the right, and 1 an easy
 * stand with all of it there. The hips go across and a little down, the pelvis drops on the side that is let go, and
 * the spine curves back over it: the shoulders tip the other way and the head stays upright.
 */
export function weigh(p: Pose, k: number): void {
  p.hipsOffset.x += 0.05 * k;
  p.hipsOffset.y -= 0.008 * Math.abs(k);
  p.q.Hips.premultiply(rz(5 * k));
  p.q.Spine.multiply(rz(-3.5 * k));
  p.q.Chest.multiply(rz(-3.5 * k));
  p.q.Neck.multiply(rz(2 * k));
}

export const STORY: Record<string, ClipDef> = {
  // ---- standing about ------------------------------------------------------------

  Crouch: {
    label: 'Crouch',
    group: 'Basics',
    duration: 4,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU * 2);
      const look = sin(u * TAU);
      // down on the haunches, back heel off the ground, watching
      p.hips(0, -0.47 - 0.006 * b, -0.12, 22, 0, 0);
      p.spine(18 - 1.5 * b, 12 * look, 0);
      p.head(-32, 30 * look, 0);
      p.arm('L', { raise: -60, swing: 40, elbow: 58, twist: -16, wrist: [-10, 0, 0] });
      p.arm('R', { raise: -62, swing: 34, elbow: 66, twist: -16, wrist: [-10, 0, 0] });
      p.fingers('both', 0.4);
      p.foot('L', { x: 0.12, z: 0.08, yaw: 26 });
      p.foot('R', { x: -0.12, z: -0.12, yaw: 20, pitch: 30 });
    },
  },

  Kneel: {
    label: 'Kneel',
    group: 'Basics',
    duration: 4,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU * 2);
      // one knee on the ground, the other up with a hand on it, head bowed
      p.hips(-0.01, -0.515 - 0.004 * b, 0, 4, 0, 0);
      p.spine(8 - 1.5 * b, 0, 0);
      p.head(16 + 0.8 * b, 0, 0);
      p.arm('L', { ...REST, wrist: [-35, 0, 0] });
      p.reach('L', { at: [0.1, 0.05, 0.33], space: 'hips', elbow: [0.9, -0.6, -0.2] });
      p.arm('R', { raise: -80, swing: 2, elbow: 10, twist: -8 });
      p.fingers('L', 0.4).fingers('R', 0.85);
      p.foot('L', { x: 0.02, z: 0.47, yaw: 6 });
      p.foot('R', { x: -0.02, z: -0.65, pitch: 75, yaw: 4 });
    },
  },

  Sleep: {
    label: 'Sleep',
    group: 'Basics',
    duration: 6,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU * 2);
      // flat on the back, one hand on the belly, riding the breath
      p.hips(0, -1.0, -0.5, -88, 0, 0);
      p.spine(-1.2 * b, 0, 0);
      p.head(-4, 26, 0);
      p.arm('L', { raise: -58, swing: -14, elbow: 6, twist: 30 });
      p.arm('R', { ...REST, wrist: [20, 0, 0] });
      p.reach('R', { at: [0.02, -0.22 + 0.004 * b, 0.15 + 0.006 * b], space: 'chest', elbow: [1, -0.2, -0.5] });
      p.fingers('L', 0.3).fingers('R', 0.25);
      p.foot('L', { x: 0.07, z: 0.67, pitch: -72, yaw: 28 });
      p.foot('R', { x: -0.06, z: 0.63, pitch: -70, yaw: 32 });
    },
  },

  // ---- getting around ------------------------------------------------------------

  Sneak: {
    label: 'Sneak',
    group: 'Move',
    duration: 1.5,
    loop: true,
    speed: 0.63,
    fn: (() => {
      const ST = 0.62;
      const z = stride(ST, 0.3, 0.38, [[0.8, 0.02], [0.93, 0.3]]);
      const y = curve([[0, 0], [ST, 0], [0.74, 0.17], [0.86, 0.13], [0.95, 0.03]], true);
      // the ball of the foot goes down first, then the heel is let down
      const pitch = curve([[0, 12], [0.1, 0], [0.4, 0], [ST, 42], [0.74, 52], [0.9, 30], [0.97, 16]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        p.hips(0.03 * sin(a - 0.3), -0.3 - 0.02 * cos(2 * a), -0.04, 24, -8 * cos(a), 3 * sin(a));
        p.spine(22, 12 * cos(a), -3 * sin(a));
        p.head(-34, 24 * sin(a + 0.6), 0);
        // hands held out in front, feeling the way
        p.arm('L', { raise: -52, swing: 36 - 14 * cos(a), elbow: 84, twist: 10, wrist: [-20, 0, 0], shrug: 5 });
        p.arm('R', { raise: -52, swing: 36 + 14 * cos(a), elbow: 84, twist: 10, wrist: [-20, 0, 0], shrug: 5 });
        p.fingers('both', 0.3);
        p.foot('L', { x: 0.05, z: z(u), y: y(u), pitch: pitch(u), yaw: 10 });
        p.foot('R', { x: -0.05, z: z(u + 0.5), y: y(u + 0.5), pitch: pitch(u + 0.5), yaw: 10 });
      };
    })(),
  },

  Climb: {
    label: 'Climb',
    group: 'Traverse',
    duration: 1.2,
    loop: true,
    fn: (p, _t, u) => {
      const a = u * TAU;
      const s = sin(a);
      // a ladder: opposite hand and foot go up together, the body swings to the side that pulls
      p.hips(0.035 * s, 0.0 + 0.03 * cos(2 * a), -0.1, 6, 0, 5 * s);
      p.spine(-4, 0, -7 * s);
      p.head(-26, 0, 0);
      const hl = 0.5 + 0.5 * s;
      const hr = 1 - hl;
      p.arm('L', { ...REST, shrug: 10 * hl });
      p.arm('R', { ...REST, shrug: 10 * hr });
      p.reach('L', { at: [0.13, 0.14 + 0.34 * hl, 0.34], space: 'body', elbow: [0.5, -1, -0.2], roll: -70 });
      p.reach('R', { at: [0.13, 0.14 + 0.34 * hr, 0.34], space: 'body', elbow: [0.5, -1, -0.2], roll: -70 });
      p.fingers('both', 0.95);
      p.foot('L', { x: 0.03, y: 0.04 + 0.34 * hr, z: 0.12, pitch: 10 });
      p.foot('R', { x: -0.03, y: 0.04 + 0.34 * hl, z: 0.12, pitch: 10 });
    },
  },

  Push: {
    label: 'Push',
    group: 'Move',
    duration: 1.2,
    loop: true,
    speed: 0.7,
    fn: (() => {
      const ST = 0.64;
      const z = stride(ST, 0.2, 0.42, [[0.82, -0.05], [0.94, 0.22]]);
      const y = curve([[0, 0], [ST, 0], [0.76, 0.08], [0.9, 0.04]], true);
      const pitch = curve([[0, 0], [0.3, 6], [ST, 50], [0.78, 30], [0.92, 4]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        // the whole weight behind two straight arms, driving off the back foot
        p.hips(0.02 * sin(a), -0.2 - 0.015 * cos(2 * a), -0.16, 32, -5 * cos(a), 0);
        p.spine(12, 6 * cos(a), 0);
        p.head(-30, 0, 0);
        for (const side of ['L', 'R'] as const) {
          p.arm(side, { ...REST, wrist: [-70, 0, 0], shrug: 8 });
          p.reach(side, { at: [0.16, -0.02 + 0.01 * cos(2 * a), 0.67], space: 'body', elbow: [1, -0.5, 0], roll: -80 });
        }
        p.fingers('both', 0.05);
        p.foot('L', { x: 0.05, z: z(u), y: y(u), pitch: pitch(u), yaw: 8 });
        p.foot('R', { x: -0.05, z: z(u + 0.5), y: y(u + 0.5), pitch: pitch(u + 0.5), yaw: 8 });
      };
    })(),
  },

  Carry: {
    label: 'Carry',
    group: 'Move',
    duration: 1.1,
    loop: true,
    speed: 0.96,
    fn: (() => {
      const ST = 0.62;
      const z = stride(ST, 0.3, 0.46, [[0.8, 0.04], [0.93, 0.32]]);
      const y = curve([[0, 0], [ST, 0], [0.72, 0.06], [0.82, 0.05], [0.93, 0.025]], true);
      const pitch = curve([[0, -10], [0.09, 0], [0.33, 0], [0.5, 16], [ST, 46], [0.72, 28], [0.86, -4], [0.95, -12]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        // a load held against the belly: leaning back from it, short careful steps
        p.hips(0.03 * sin(a - 0.3), -0.05 - 0.01 * cos(2 * a - 0.35), 0, -2, -6 * cos(a), 4 * sin(a));
        p.spine(-9, 8 * cos(a), -4 * sin(a));
        p.head(5, -4 * cos(a), 0);
        for (const side of ['L', 'R'] as const) {
          p.arm(side, { ...REST, wrist: [18, 0, 0], shrug: 5 });
          p.reach(side, { at: [0.15, -0.13 + 0.008 * cos(2 * a), 0.31], elbow: [0.8, -1, -0.1], roll: 35 });
        }
        p.fingers('both', 0.6);
        const foot = (v: number, x: number) => ({ x, z: z(v), y: y(v), pitch: pitch(v), yaw: 12 });
        p.foot('L', foot(u, 0.045));
        p.foot('R', foot(u + 0.5, -0.045));
      };
    })(),
  },

  Fall: {
    label: 'Fall',
    group: 'Traverse',
    duration: 0.9,
    loop: true,
    fn: (p, _t, u) => {
      const a = u * TAU;
      // in the air: arms wheeling for balance, legs treading, eyes on the ground coming up
      p.hips(0, 0, 0, -6 + 4 * sin(a), 0, 3 * sin(a));
      p.spine(-10, 6 * sin(a), 0);
      p.head(18, 0, 0);
      p.arm('L', { raise: 12 + 20 * sin(2 * a), fwd: 14, elbow: 52 + 22 * cos(2 * a), twist: 40, shrug: 8 });
      p.arm('R', { raise: 12 - 20 * sin(2 * a), fwd: 14, elbow: 52 - 22 * cos(2 * a), twist: 40, shrug: 8 });
      p.fingers('both', 0.1);
      p.foot('L', { x: 0.1, y: 0.28 + 0.08 * sin(a), z: 0.08 * cos(a), pitch: 42, yaw: 14 });
      p.foot('R', { x: -0.1, y: 0.3 - 0.08 * sin(a), z: -0.08 * cos(a), pitch: 42, yaw: 14 });
    },
  },

  Dodge: {
    label: 'Dodge',
    group: 'Traverse',
    duration: 0.9,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.18, 1.08], [0.3, 1], [0.5, 1], [0.9, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        // a long step out to the side, the body thrown after it and away from the blow
        p.hips(-0.24 * v, -0.03 - 0.17 * c, -0.1 * v, -8 * v, 14 * v, -10 * v);
        p.spine(-16 * v, 18 * v, -14 * v);
        p.head(8 * v, -24 * v, 6 * v);
        p.arm('L', mixArm(REST, { raise: -20, swing: 24, elbow: 74, twist: 30 }, c));
        p.arm('R', mixArm(REST, { raise: -36, swing: -32, elbow: 50, twist: 0 }, c));
        p.foot('L', { x: 0.06, z: 0.02, yaw: 18, pitch: 26 * c });
        p.foot('R', { x: -0.06 - 0.32 * c, z: -0.02 - 0.06 * c, y: hopOver(t < 0.3 ? t / 0.2 : (t - 0.55) / 0.3, 0.07), yaw: 14 + 16 * c });
      };
    })(),
  },

  // ---- talking and feeling -------------------------------------------------------

  Talk: {
    label: 'Talk',
    group: 'Talk',
    duration: 4,
    loop: true,
    fn: (p, _t, u) => {
      const a = u * TAU;
      const b = sin(a * 2);
      const g = sin(a * 3);
      const g2 = sin(a * 3 + 1.3);
      p.hips(-0.03 + 0.012 * sin(a), -0.025, 0, 1, -4, -3 + sin(a));
      p.spine(-3 + 1.5 * b, 5 + 4 * sin(a), 3);
      // the head nods on the beats of the sentence
      p.head(2 + 5 * Math.max(0, g), 6 * sin(a + 0.8), 3 * g2);
      // one hand does the talking, palm up, turning from the elbow; the other joins in now and then
      p.arm('R', { raise: -58 + 8 * g, swing: 22 + 8 * g, elbow: 92 + 14 * g2, twist: 62 + 10 * g, wrist: [-12 + 10 * g2, 0, 0], shrug: 2 * g });
      const l = Math.max(0, g2);
      p.arm('L', { raise: -64 + 5 * g2, swing: 8 + 10 * l, elbow: 58 + 30 * l, twist: 30 * l, shrug: 1 });
      p.fingers('L', 0.35).fingers('R', 0.15);
      p.foot('L', { x: 0.09, z: 0.04, yaw: 24 });
      p.foot('R', { x: -0.05, z: -0.02, yaw: 14 });
    },
  },

  Nod: {
    label: 'Nod',
    group: 'Talk',
    duration: 1.4,
    loop: false,
    fn: (p, t) => {
      stand(p);
      const env = pulse(t, 0.05, 0.25, 0.95, 1.3);
      const n = sin((t - 0.12) * TAU * 1.8) * env;
      p.spine(2 * n + 1.5 * env);
      p.head(11 * n + 4 * env, 0, 0);
    },
  },

  ShakeHead: {
    label: 'Shake head',
    group: 'Talk',
    duration: 1.7,
    loop: false,
    fn: (p, t) => {
      stand(p);
      const env = pulse(t, 0.05, 0.25, 1.2, 1.6);
      const n = sin((t - 0.1) * TAU * 1.7) * env;
      p.spine(-2 * env, 4 * n, 0);
      p.head(5 * env, 27 * n, -2 * n);
    },
  },

  Shrug: {
    label: 'Shrug',
    group: 'Talk',
    duration: 1.8,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.3, 1.1], [0.45, 1], [1.1, 1], [1.8, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        p.spine(-3 * v);
        p.head(-4 * v, 0, 9 * v);
        // shoulders to the ears, palms turned up and out
        for (const side of ['L', 'R'] as const) {
          p.arm(side, { ...REST, shrug: 17 * v, wrist: [-22 * c, 0, 0] });
          p.reach(side, { at: [0.36, -0.13, 0.2], elbow: [0.2, -1, -0.4], roll: 85, mix: c });
        }
        p.fingers('both', lerp(0.45, 0.05, c));
      };
    })(),
  },

  Point: {
    label: 'Point',
    group: 'Talk',
    duration: 2,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.3, 1.08], [0.42, 1], [1.4, 1], [2, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        // the shoulder goes in behind the finger, the head stays on the target
        p.hips(0, -0.03, 0.03 * c, 2 * c, 6 * c, 0);
        p.spine(4 * v, 12 * v, 0);
        p.head(0, -14 * v, 0);
        p.arm('R', { ...REST, shrug: 6 * c });
        p.reach('R', { at: [0.12, 0.13, 0.4 + 0.18 * v], elbow: [0.6, -1, 0], mix: clamp(v * 1.4, 0, 1) });
        p.fingers('R', lerp(0.45, 1, c), lerp(0.45, 0, c));
        p.arm('L', mixArm(REST, { raise: -62, swing: -14, elbow: 44, twist: -8 }, c));
      };
    })(),
  },

  Think: {
    label: 'Think',
    group: 'Feel',
    duration: 4.5,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU * 2);
      const s = sin(u * TAU);
      p.hips(-0.04, -0.025, 0, 0, -6, -5);
      p.spine(-2 - b, 6, 6);
      // eyes up and away, chin on a fist, the other arm across the body under the elbow
      p.head(-6 + 4 * s, 14 + 8 * s, 8);
      p.arm('R', { ...REST, wrist: [24, 0, 0] });
      p.reach('R', { at: [0.035, -0.15, 0.115], space: 'head', elbow: [0.2, -1, 0.1] });
      p.arm('L', { ...REST, wrist: [10, 0, 0] });
      p.reach('L', { at: [-0.1, -0.27, 0.17], elbow: [0.6, -1, -0.2] });
      p.fingers('R', 0.8, 0.15).fingers('L', 0.5);
      p.foot('L', { x: 0.1, z: 0.05, yaw: 26 });
      p.foot('R', { x: -0.05, z: -0.02, yaw: 12 });
    },
  },

  LookAround: {
    label: 'Look around',
    group: 'Feel',
    duration: 5,
    loop: true,
    fn: (p, _t, u) => {
      const raw = sin(u * TAU);
      const look = Math.sign(raw) * Math.pow(Math.abs(raw), 0.5); // lingers at each side
      p.hips(0, -0.03, 0.01, 4, 10 * look, 0);
      p.spine(6, 26 * look, 0);
      p.head(-4, 34 * look, 0);
      // a hand shading the eyes, the other on the hip
      p.arm('R', { ...REST, shrug: 6 });
      p.reach('R', { at: [0.17, 0.15, 0.17], space: 'head', elbow: [1, 0, 0.3], roll: -75 });
      p.arm('L', { ...REST, wrist: [30, 0, 0] });
      p.reach('L', { at: [0.2, 0.0, 0.02], space: 'hips', elbow: [1, -0.2, -0.7] });
      p.fingers('R', 0.02).fingers('L', 0.6);
      p.foot('L', { x: 0.1, z: 0.03, yaw: 22 });
      p.foot('R', { x: -0.09, z: -0.02, yaw: 18 });
    },
  },

  Laugh: {
    label: 'Laugh',
    group: 'Feel',
    duration: 1.6,
    loop: true,
    fn: (p, _t, u) => {
      const a = u * TAU;
      const j = sin(a * 6);
      const env = 0.6 + 0.4 * sin(a);
      // head thrown back, shoulders jumping, a hand on the belly
      p.hips(0, -0.03 - 0.012 * Math.abs(j), -0.02, -4, 0, 0);
      p.spine(-12 + 5 * j * env + 6 * sin(a), 0, 3 * sin(a));
      p.head(-20 + 6 * j * env, 6 * sin(a), 0);
      p.arm('L', { ...REST, shrug: 6 + 5 * j, wrist: [20, 0, 0] });
      p.reach('L', { at: [-0.02, -0.26, 0.17], elbow: [1, -0.4, -0.3] });
      p.arm('R', { raise: -60, swing: -14, elbow: 40 + 6 * j, twist: -8, shrug: 6 + 5 * j });
      p.fingers('L', 0.2).fingers('R', 0.5);
      p.foot('L', { x: 0.1, z: 0.03, yaw: 22 });
      p.foot('R', { x: -0.08, z: -0.02, yaw: 18 });
    },
  },

  Sad: {
    label: 'Sad',
    group: 'Feel',
    duration: 5,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU * 2);
      const s = sin(u * TAU);
      // everything hangs: head, shoulders, hands; the feet turn in
      p.hips(0.01 * s, -0.04, -0.02, 6, 0, 0);
      p.spine(20 + 2 * b, 0, 2 * s);
      p.head(30 - 2 * b, 4 * s, 4);
      const arm: ArmPose = { raise: -80, swing: 4, elbow: 8, twist: -14, shrug: -7 + 2 * b };
      p.arm('L', arm);
      p.arm('R', arm);
      p.fingers('both', 0.3);
      p.foot('L', { x: 0.02, z: 0.0, yaw: 4 });
      p.foot('R', { x: -0.02, z: -0.01, yaw: 2 });
    },
  },

  Angry: {
    label: 'Angry',
    group: 'Feel',
    duration: 1.4,
    loop: true,
    fn: (() => {
      const stomp = curve([[0, 0], [0.1, 0.14], [0.2, 0], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        const sh = sin(a * 3);
        const st = stomp(u);
        // leaning in, a fist shaken at shoulder height, the other clenched at the side, a foot stamped
        p.hips(0, -0.07 - 0.01 * Math.abs(sh), 0.03, 10, 0, 0);
        p.spine(12, 8 * sin(a), 0);
        p.head(-4 + 3 * sh, 0, 0);
        p.arm('R', { raise: -14 + 6 * sh, fwd: 62, twist: 84, elbow: 104 + 14 * sh, shrug: 8 });
        p.arm('L', { raise: -58, swing: -22, elbow: 46, twist: -10, shrug: 6 });
        p.fingers('both', 1);
        p.foot('L', { x: 0.13, z: 0.06, yaw: 22 });
        p.foot('R', { x: -0.13, z: -0.03, yaw: 20, y: st, pitch: 200 * st });
      };
    })(),
  },

  Startled: {
    label: 'Startled',
    group: 'Feel',
    duration: 1.3,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.12, 1.15], [0.24, 1], [0.7, 0.9], [1.3, 0]]);
      const hop = curve([[0, 0], [0.1, 0.09], [0.22, 0], [1.3, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        const h = hop(t);
        // a jump back off the ground, hands up and open
        p.hips(0, -0.03 + h - 0.05 * c, -0.1 * v, -6 * v, 0, 0);
        p.spine(-14 * v);
        p.head(-8 * v, 0, 0);
        const up: ArmPose = { raise: -46, fwd: 30, elbow: 122, twist: 78, shrug: 14 };
        p.arm('L', mixArm(REST, up, v));
        p.arm('R', mixArm(REST, up, v));
        p.fingers('both', lerp(0.45, 0, c));
        p.foot('L', { x: 0.06 + 0.06 * c, z: 0.02 - 0.04 * c, y: h * 0.8, yaw: 18, pitch: 150 * h });
        p.foot('R', { x: -0.06 - 0.06 * c, z: -0.02 - 0.14 * c, y: h * 0.8, yaw: 14, pitch: 150 * h });
      };
    })(),
  },

  Clap: {
    label: 'Clap',
    group: 'Talk',
    duration: 0.8,
    loop: true,
    fn: (p, _t, u) => {
      const a = u * TAU * 2;
      // hands fly apart and are brought together sharply, twice a loop
      const open = Math.pow(0.5 - 0.5 * cos(a), 0.7);
      p.hips(0, -0.03 - 0.004 * cos(a), 0, 0, 0, 2 * sin(u * TAU));
      p.spine(-3, 0, 2 * sin(u * TAU));
      p.head(-3 + 2 * (1 - open), 0, 0);
      for (const side of ['L', 'R'] as const) {
        p.arm(side, { ...REST, shrug: 3 });
        p.reach(side, { at: [0.035 + 0.12 * open, -0.03, 0.3], elbow: [0.5, -1, -0.1] });
      }
      p.fingers('both', 0.05);
      p.foot('L', { x: 0.07, z: 0.02, yaw: 18 });
      p.foot('R', { x: -0.07, z: -0.02, yaw: 14 });
    },
  },

  Salute: {
    label: 'Salute',
    group: 'Talk',
    duration: 2,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.28, 1.06], [0.4, 1], [1.4, 1], [1.62, 0.2], [2, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        // drawn up straight, heels together, a flat hand snapped to the brow
        p.hips(0, -0.03 + 0.018 * c, 0, 0, 0, 0);
        p.spine(-5 * c);
        p.head(-2 * c);
        p.arm('R', { ...REST, shrug: 4 * c });
        p.reach('R', { at: [0.25, 0.01, 0.07], space: 'head', elbow: [1, -0.05, -0.1], roll: -70, mix: c });
        p.arm('L', mixArm(REST, { raise: -82, swing: 0, elbow: 4, twist: -8 }, c));
        p.fingers('R', lerp(0.45, 0, c)).fingers('L', lerp(0.45, 0.3, c));
        const step = hopOver(t / 0.3, 0.03) + hopOver((t - 1.6) / 0.35, 0.03);
        p.foot('L', { x: lerp(0.06, 0.012, c), z: lerp(0.02, 0, c), yaw: lerp(18, 24, c) });
        p.foot('R', { x: lerp(-0.06, -0.012, c), z: lerp(-0.02, 0, c), yaw: lerp(14, 24, c), y: step });
      };
    })(),
  },

  // ---- handling things -----------------------------------------------------------

  PickUp: {
    label: 'Pick up',
    group: 'Act',
    duration: 2,
    loop: false,
    fn: (() => {
      const down = curve([[0, 0], [0.55, 1], [0.8, 1.03], [1.0, 1], [1.5, 0.08], [2, 0]]);
      const go = curve([[0, 0], [0.25, 0], [0.75, 1], [1.0, 1], [1.45, 0], [2, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const d = down(t);
        const grab = smoothstep(0.78, 0.95, t);
        const hold = pulse(t, 1.0, 1.45, 1.7, 2.0);
        // down on bent knees, a hand to the floor, and up again with the find held at the waist
        p.hips(0, -0.03 - 0.58 * d, -0.1 * d, 34 * d, -8 * d, 0);
        p.spine(40 * d, -10 * d, 0);
        p.head(-22 * d + 10 * hold, 0, 0);
        p.arm('R', mixArm(REST, { raise: -66, swing: 14, elbow: 84, twist: 24 }, hold));
        p.reach('R', { at: [0.12, 0.09, 0.36], space: 'world', mix: go(t) });
        p.arm('L', mixArm(REST, { raise: -50, swing: -30, elbow: 40, twist: 0 }, clamp(d, 0, 1)));
        p.fingers('R', lerp(lerp(0.45, 0.1, smoothstep(0.2, 0.6, t)), lerp(0.9, 0.45, smoothstep(1.75, 2, t)), grab));
        p.foot('L', { x: 0.08, z: 0.1, yaw: 18 });
        p.foot('R', { x: -0.08, z: -0.08, yaw: 16, pitch: 34 * clamp(d, 0, 1) });
      };
    })(),
  },

  Interact: {
    label: 'Use',
    group: 'Act',
    duration: 1.6,
    loop: false,
    fn: (() => {
      // reach out, press or pull, let go: a switch, a door handle, a chest lid
      const k = curve([[0, 0], [0.35, 1], [0.6, 1.14], [0.8, 1], [1.05, 1], [1.6, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        p.hips(0, -0.03, 0.03 * c, 3 * c, 6 * c, 0);
        p.spine(6 * v, 10 * c, 0);
        p.head(2 * c, -8 * c, 0);
        p.arm('R', { ...REST, wrist: [-30 * c, 0, 0] });
        p.reach('R', { at: [0.1, 0.0, 0.28 + 0.2 * v], elbow: [0.5, -1, 0], mix: clamp(v * 1.5, 0, 1) });
        p.fingers('R', lerp(0.45, 0.2, c));
        p.foot('L', { x: 0.06, z: 0.06, yaw: 16 });
        p.foot('R', { x: -0.06, z: -0.04, yaw: 14 });
      };
    })(),
  },

  Give: {
    label: 'Give',
    group: 'Act',
    duration: 2.2,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.5, 1.05], [0.65, 1], [1.5, 1], [2.2, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        // something held out on an open hand, with a small bow over it
        p.hips(0, -0.03, 0.04 * c, 5 * c, 0, 0);
        p.spine(8 * v, 6 * c, 0);
        p.head(5 * c, -4 * c, 0);
        p.arm('R', { ...REST, wrist: [-8 * c, 0, 0] });
        p.reach('R', { at: [0.08, -0.04, 0.46], elbow: [0.3, -1, 0], roll: 80, mix: c });
        p.arm('L', mixArm(REST, { raise: -60, swing: -12, elbow: 50, twist: -8 }, c));
        p.fingers('R', lerp(0.45, 0.12, c));
        p.foot('L', { x: 0.06, z: 0.06, yaw: 16 });
        p.foot('R', { x: -0.06, z: -0.04, yaw: 14 });
      };
    })(),
  },

  Take: {
    label: 'Take',
    group: 'Act',
    duration: 2.0,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.5, 1], [0.74, 1], [1.3, 0.25], [2.0, 0]]);
      const shut = curve([[0, 0.45], [0.36, 0.14], [0.54, 0.14], [0.72, 0.6], [1.5, 0.6], [2.0, 0.5]]);
      return (p: Pose, t: number) => {
        stand(p);
        const c = clamp(k(t), 0, 1);
        // a hand held out under what is handed over, closed on it and brought back: the other half of Give
        p.hips(0, -0.03, 0.04 * c, 4 * c, 0, 0);
        p.spine(6 * c, 5 * c, 0);
        p.head(6 * c, -4 * c, 0);
        p.arm('R', { ...REST, wrist: [-6 * c, 0, 0] });
        p.reach('R', { at: [0.06, -0.06, 0.44], elbow: [0.4, -1, 0], roll: 60, mix: c });
        p.fingers('R', shut(t));
        p.foot('L', { x: 0.06, z: 0.06, yaw: 16 });
        p.foot('R', { x: -0.06, z: -0.04, yaw: 14 });
      };
    })(),
  },

  Drink: {
    label: 'Drink',
    group: 'Act',
    duration: 2.8,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.6, 1], [1.9, 1], [2.8, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const tip = pulse(t, 0.7, 1.0, 1.6, 1.9);
        // cup to the lips, head tipped back with it, elbow coming up as it empties
        p.spine(-5 * tip);
        p.head(-20 * tip, 0, 0);
        p.arm('R', { ...REST, wrist: [10, 0, 0], shrug: 4 * v });
        p.reach('R', { at: [0.07, -0.11 + 0.05 * tip, 0.19], space: 'head', elbow: [0.8, -1 + 0.3 * tip, 0.1], mix: v });
        p.grip('R', { up: mix3([0, 1, 0], [0.12, 0.42, -0.9], tip), fwd: [0, 0, 1] }); // kept upright, and tipped to the lips
        p.fingers('R', lerp(0.45, 0.7, smoothstep(0, 0.2, t)));
      };
    })(),
  },

  Throw: {
    label: 'Throw',
    group: 'Act',
    duration: 1.3,
    loop: false,
    fn: (() => {
      // arm cocked back behind the ear → the whole body whipped round after it → follow-through across the body
      const raise = curve([[0, -68], [0.3, 40], [0.46, 52], [0.58, 10], [0.66, -30], [0.9, -40], [1.3, -68]]);
      const across = curve([[0, 0], [0.3, -36], [0.46, -44], [0.58, 60], [0.66, 84], [0.9, 70], [1.3, 0]]);
      const elbow = curve([[0, 30], [0.3, 105], [0.46, 112], [0.58, 20], [0.66, 6], [0.9, 24], [1.3, 30]]);
      const twist = curve([[0, -8], [0.3, 92], [0.46, 96], [0.62, 40], [1.3, -8]]);
      const yaw = curve([[0, 0], [0.3, -38], [0.46, -46], [0.58, 34], [0.66, 44], [0.9, 38], [1.3, 0]]);
      const lunge = curve([[0, 0], [0.3, -0.06], [0.46, -0.08], [0.6, 0.2], [0.9, 0.18], [1.3, 0]]);
      const drop = curve([[0, -0.03], [0.46, -0.06], [0.6, -0.12], [0.9, -0.1], [1.3, -0.03]]);
      const step = curve([[0, 0.02], [0.42, 0.02], [0.58, 0.42], [0.9, 0.42], [1.3, 0.02]]);
      const lift = curve([[0, 0], [0.42, 0], [0.5, 0.08], [0.58, 0], [0.95, 0], [1.1, 0.05], [1.25, 0], [1.3, 0]]);
      return (p: Pose, t: number) => {
        const yw = yaw(t);
        const lg = lunge(t);
        const k = clamp(lg / 0.2, 0, 1);
        const back = clamp(-lg / 0.08, 0, 1);
        p.hips(0, drop(t), lg, 4 + 0.25 * yw, yw * 0.45, -0.05 * yw);
        p.spine(6 + 0.3 * yw, yw * 0.75, -0.1 * yw);
        p.head(-4, -yw * 0.95, 0);
        p.arm('R', { raise: raise(t), fwd: across(t), elbow: elbow(t), twist: twist(t), swing: -5 * (1 - back) * (1 - k), shrug: 8 * back });
        // the other arm points the way, then is pulled in as the throw comes through
        p.arm('L', mixArm(mixArm(REST, { raise: -12, fwd: 64, elbow: 12, twist: 0 }, back), { raise: -50, swing: -40, elbow: 60, twist: -10 }, k));
        p.fingers('L', 0.4).fingers('R', lerp(lerp(0.45, 0.95, smoothstep(0, 0.2, t)), lerp(0.05, 0.45, smoothstep(0.9, 1.3, t)), smoothstep(0.55, 0.62, t)));
        p.foot('L', { x: 0.06, z: step(t), y: lift(t), yaw: 8 });
        p.foot('R', { x: -0.07, z: -0.04 - 0.14 * back, y: 0, pitch: 40 * k, yaw: 30 });
      };
    })(),
  },

  // ---- fighting ------------------------------------------------------------------

  Guard: {
    label: 'Guard',
    group: 'Fight',
    duration: 2,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU * 2);
      const bounce = Math.abs(sin(u * TAU * 2));
      guardArmed(p, b, bounce);
    },
  },

  Punch: {
    label: 'Punch',
    group: 'Fight',
    duration: 0.8,
    loop: false,
    fn: (() => {
      // a dip back, the rear hand driven straight through from the hip and the back foot, held, and back to guard
      const k = curve([[0, 0], [0.14, -0.25], [0.26, 1.1], [0.36, 1], [0.48, 0.9], [0.8, 0]]);
      return (p: Pose, t: number) => {
        const v = k(t);
        const c = clamp(v, 0, 1);
        guard(p, 0, 0);
        p.hips(0, -0.1 - 0.03 * c, 0.08 * c, 6 + 4 * c, -28 + 46 * v, 0);
        p.spine(10, -10 + 30 * v, 0);
        p.head(4, (38 - 76 * v) * 0.9, 0);
        p.reach('R', { at: mix3(GUARD_R, [0.03, 0.14, 0.78], c), space: 'body', elbow: [0.4, -1, 0], roll: -80 * c });
        p.reach('L', { at: mix3(GUARD_L, [0.1, 0.12, 0.16], c), space: 'body', elbow: [0.3, -1, 0] });
        p.foot('R', { x: -0.06, z: -0.24, yaw: 50 - 28 * c, pitch: 16 + 22 * c });
      };
    })(),
  },

  Kick: {
    label: 'Kick',
    group: 'Fight',
    duration: 1,
    loop: false,
    fn: (() => {
      const up = curve([[0, 0], [0.22, 1], [0.62, 1], [1, 0]]); // knee brought up
      const ext = curve([[0, 0], [0.26, 0], [0.38, 1.05], [0.46, 1], [0.58, 0.15], [1, 0]]); // and the foot snapped out
      return (p: Pose, t: number) => {
        stand(p);
        const k = up(t);
        const e = ext(t);
        // weight over the standing leg, leaning away from the kick
        p.hips(0.07 * k, -0.03 - 0.02 * k, -0.07 * e, -9 * e - 2 * k, 6 * k, -4 * k);
        p.spine(-10 * e + 6 * k * (1 - e), 0, 0);
        p.head(9 * e, 0, 0);
        p.arm('L', mixArm(REST, { raise: -40, swing: 26, elbow: 100, twist: 30 }, k));
        p.arm('R', mixArm(REST, { raise: -46, swing: -22 * e + 14, elbow: 96, twist: 30 }, k));
        p.fingers('both', lerp(0.45, 1, k));
        p.foot('L', { x: lerp(0.06, 0.03, k), z: 0.02, yaw: 18 + 12 * k });
        p.foot('R', { x: -0.06, z: -0.02 + 0.25 * k + 0.6 * e, y: 0.44 * k + 0.13 * e, pitch: 34 * k * (1 - e) - 8 * e, yaw: 14 });
      };
    })(),
  },

  Block: {
    label: 'Block',
    group: 'Fight',
    duration: 1.6,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU * 2);
      // braced behind crossed forearms, chin tucked
      p.hips(0, -0.14 - 0.006 * b, -0.05, 8, -14, 0);
      p.spine(14, -6, 0);
      p.head(12, 20, 0);
      p.arm('L', { ...REST, shrug: 10 });
      p.arm('R', { ...REST, shrug: 10 });
      p.reach('L', { at: [-0.04, 0.31 + 0.004 * b, 0.27], space: 'body', elbow: [0.5, -1, 0.1] });
      p.reach('R', { at: [-0.04, 0.26 + 0.004 * b, 0.31], space: 'body', elbow: [0.5, -1, 0.1] });
      p.fingers('both', 1);
      p.foot('L', { x: 0.06, z: 0.16, yaw: 6 });
      p.foot('R', { x: -0.08, z: -0.2, yaw: 44, pitch: 10 });
    },
  },

  Hit: {
    label: 'Hit',
    group: 'Fight',
    duration: 0.7,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.1, 1.15], [0.2, 1], [0.34, 0.8], [0.7, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        // knocked back and round by a blow to the shoulder, a foot thrown out behind to stay up
        p.hips(0.03 * v, -0.03 - 0.05 * c, -0.12 * v, -10 * v, 16 * v, 4 * v);
        p.spine(-18 * v, 22 * v, 6 * v);
        p.head(-16 * v, 20 * v, 8 * v);
        p.arm('L', mixArm(REST, { raise: -30, swing: 20, elbow: 60, twist: 10 }, c));
        p.arm('R', mixArm(REST, { raise: -44, swing: -30, elbow: 70, twist: 0 }, c));
        p.fingers('both', lerp(0.45, 0.15, c));
        p.foot('R', { x: -0.07, z: -0.02 - 0.22 * c, y: hopOver(t / 0.14, 0.06) + hopOver((t - 0.42) / 0.24, 0.05), yaw: 24 });
      };
    })(),
  },

  HitHead: {
    label: 'Hit: head',
    group: 'Fight',
    duration: 0.75,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.07, 1.2], [0.16, 1], [0.32, 0.7], [0.75, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        // the head thrown back and round by a blow to the jaw, the trunk after it and a foot back to stay up
        p.hips(-0.02 * v, -0.03 - 0.03 * c, -0.07 * v, -5 * v, -8 * v, -3 * v);
        p.spine(-12 * v, -10 * v, -4 * v);
        p.head(-26 * v, -30 * v, -12 * v);
        p.arm('L', mixArm(REST, { raise: -50, swing: -16, elbow: 38, twist: 0 }, c));
        p.arm('R', mixArm(REST, { raise: -44, swing: -28, elbow: 52, twist: 0 }, c));
        p.fingers('both', lerp(0.45, 0.2, c));
        p.foot('L', { x: 0.07, z: 0.02 - 0.18 * c, y: hopOver(t / 0.16, 0.05) + hopOver((t - 0.45) / 0.24, 0.04), yaw: 22 });
      };
    })(),
  },

  HitGut: {
    label: 'Hit: body',
    group: 'Fight',
    duration: 0.95,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.1, 1.15], [0.22, 1], [0.5, 0.85], [0.95, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        // folded over a blow to the belly: the hips go back, the knees give, the trunk and both hands come down over it
        p.hips(0, -0.03 - 0.08 * c, -0.1 * v, 12 * v, 0, 0);
        p.spine(30 * v, 0, 0);
        p.head(12 * v, 0, 0);
        for (const side of ['L', 'R'] as const) p.reach(side, { at: [0.05, 0.1, 0.17], space: 'hips', elbow: [1, -0.5, -0.2], mix: c });
        p.fingers('both', lerp(0.45, 0.3, c));
      };
    })(),
  },

  Stagger: {
    label: 'Stagger',
    group: 'Fight',
    duration: 1.4,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.1, 1.15], [0.25, 1], [0.7, 0.7], [1.4, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        // shoved in the chest: thrown back onto the heels, the arms out in front for balance, two steps to catch it
        p.hips(0, -0.03 - 0.06 * c, -0.16 * v, -12 * v, 0, 0);
        p.spine(-16 * v, 0, 0);
        p.head(-8 * v, 0, 0);
        p.arm('L', mixArm(REST, { raise: -26, swing: 34, elbow: 44, twist: 0 }, c));
        p.arm('R', mixArm(REST, { raise: -32, swing: 28, elbow: 52, twist: 0 }, c));
        p.fingers('both', lerp(0.45, 0.1, c));
        p.foot('R', { x: -0.07, z: -0.02 - 0.24 * c, y: hopOver(t / 0.14, 0.06) + hopOver((t - 0.9) / 0.3, 0.05), yaw: 24 });
        p.foot('L', { x: 0.07, z: 0.02 - 0.12 * c, y: hopOver((t - 0.2) / 0.18, 0.05) + hopOver((t - 0.6) / 0.3, 0.04), yaw: 18 });
      };
    })(),
  },

  Shove: {
    label: 'Shove',
    group: 'Fight',
    duration: 1.0,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.14, -0.3], [0.3, 1.06], [0.42, 1], [1.0, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        const on = pulse(t, 0.02, 0.16, 0.6, 0.95);
        // both palms drawn back to the chest and thrown out, the weight behind them
        p.hips(0, -0.05, 0.1 * v, 8 * v, 0, 0);
        p.spine(10 * v, 0, 0);
        p.head(-4 * c, 0, 0);
        for (const side of ['L', 'R'] as const) {
          p.arm(side, { ...REST, wrist: [-50 * on, 0, 0], shrug: 6 * on });
          p.reach(side, { at: [0.1, 0.06, 0.22 + 0.3 * v], space: 'body', elbow: [0.6, -1, 0], roll: -85, mix: on });
        }
        p.fingers('both', lerp(0.45, 0.05, on));
      };
    })(),
  },

  Duck: {
    label: 'Duck',
    group: 'Fight',
    duration: 0.9,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.22, 1.05], [0.32, 1], [0.5, 1], [0.9, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const c = clamp(k(t), 0, 1);
        // dropped under a high blow, fists up, eyes still on whoever threw it
        p.hips(0, -0.03 - 0.5 * c, -0.1 * c, 20 * c, 0, 0);
        p.spine(38 * c, 0, 0);
        p.head(-26 * c, 0, 0);
        p.reach('L', { at: [0.02, 0.2, 0.22], space: 'body', elbow: [0.5, -1, 0.1], mix: c });
        p.reach('R', { at: [0.02, 0.16, 0.26], space: 'body', elbow: [0.5, -1, 0.1], mix: c });
        p.fingers('both', lerp(0.45, 0.9, c));
      };
    })(),
  },

  HandsUp: {
    label: 'Hands up',
    group: 'Feel',
    duration: 3.2,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.35, 1.08], [0.5, 1], [2.6, 1], [3.2, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        // both open hands up beside the head, a little back from whatever is pointed this way
        p.hips(0, -0.03, -0.03 * c, -3 * c, 0, 0);
        p.spine(-5 * v, 0, 0);
        p.head(-4 * c, 0, 0);
        for (const side of ['L', 'R'] as const) {
          p.arm(side, { ...REST, shrug: 12 * c });
          p.reach(side, { at: [0.25, 0.34 + 0.006 * sin(t * TAU * 3), 0.08], space: 'body', elbow: [0.4, -1, 0], roll: -85, mix: c });
        }
        p.fingers('both', lerp(0.45, 0.05, c));
      };
    })(),
  },

  Comfort: {
    label: 'Comfort',
    group: 'Talk',
    duration: 3.0,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.7, 1], [2.3, 1], [3.0, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const c = clamp(k(t), 0, 1);
        const pat = sin((t - 0.9) * TAU * 1.5) * pulse(t, 0.9, 1.0, 2.0, 2.2);
        // a hand laid on the other one's shoulder, and left there: leaning in, the head on one side
        p.hips(0, -0.03, 0.05 * c, 4 * c, 0, 0);
        p.spine(6 * c, 8 * c, 0);
        p.head(8 * c, -6 * c, 6 * c);
        p.arm('R', { ...REST, wrist: [-20 * c, 0, 0] });
        p.reach('R', { at: [0.1, 0.14 + 0.012 * pat, 0.5], space: 'body', elbow: [0.6, -1, 0], roll: -30, mix: c });
        p.fingers('R', lerp(0.45, 0.2, c));
        p.foot('L', { x: 0.06, z: 0.06, yaw: 16 });
        p.foot('R', { x: -0.06, z: -0.04, yaw: 14 });
      };
    })(),
  },

  Hug: {
    label: 'Hug',
    group: 'Talk',
    duration: 3.2,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.8, 1], [2.4, 1], [3.2, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const c = clamp(k(t), 0, 1);
        // leaning in with both arms round the other one, the right over and the left under, the head past theirs
        p.hips(0, -0.03, 0.08 * c, 6 * c, 0, 0);
        p.spine(10 * c, 0, 0);
        p.head(4 * c, 26 * c, 10 * c);
        p.reach('R', { at: [-0.1, 0.1, 0.42], space: 'body', elbow: [1, -0.4, 0], mix: c });
        p.reach('L', { at: [-0.1, -0.06, 0.42], space: 'body', elbow: [1, -0.6, 0], mix: c });
        p.fingers('both', lerp(0.45, 0.25, c));
      };
    })(),
  },

  Die: {
    label: 'Die',
    group: 'Fight',
    duration: 2.4,
    loop: false,
    holds: true,
    fn: (() => {
      const fall = curve([[0, 0], [0.25, 0.05], [0.7, 0.5], [1.05, 0.97], [1.2, 1.02], [1.4, 1], [2.4, 1]]);
      const buckle = curve([[0, 0], [0.35, 1], [0.9, 0.6], [1.3, 0], [2.4, 0]]);
      const FLUNG: ArmPose = { raise: -8, swing: 14, elbow: 44, twist: 30 };
      const LAID: ArmPose = { raise: -46, swing: -14, elbow: 22, twist: 34 };
      return (p: Pose, t: number) => {
        const k = clamp(fall(t), 0, 1.02);
        const bk = buckle(t);
        const lie = smoothstep(0.3, 1, k);
        // the knees give, the body goes over backwards and comes to rest on its back
        p.hips(0.02 * bk, -0.03 - 0.97 * k - 0.1 * bk * (1 - k), -0.5 * k, -88 * Math.pow(Math.min(k, 1), 1.3) + 10 * bk * (1 - k), 0, 0);
        p.spine(-12 * bk * (1 - k), 0, 0);
        p.head(-16 * bk * (1 - k), 28 * lie, 0);
        const arm = mixArm(mixArm(REST, FLUNG, clamp(bk * 1.4, 0, 1)), LAID, smoothstep(0.6, 1, k));
        p.arm('L', arm);
        p.arm('R', { ...arm, raise: (arm.raise ?? 0) - 12 * lie, elbow: (arm.elbow ?? 0) + 30 * lie });
        p.fingers('both', 0.3);
        p.foot('L', { x: lerp(0.06, 0.1, lie), z: lerp(0.02, 0.66, lie), pitch: lerp(0, -70, lie), yaw: lerp(18, 34, lie) });
        p.foot('R', { x: lerp(-0.06, -0.13, lie), z: lerp(-0.02, 0.5, lie), pitch: lerp(0, -46, lie), yaw: lerp(14, 42, lie) });
      };
    })(),
  },

  Cast: {
    label: 'Cast',
    group: 'Ranged',
    duration: 1.8,
    loop: false,
    fn: (() => {
      const gather = curve([[0, 0], [0.4, 1], [0.62, 1], [0.78, 0], [1.8, 0]]);
      const thrust = curve([[0, 0], [0.62, 0], [0.8, 1.1], [0.92, 1], [1.3, 1], [1.8, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const g = gather(t);
        const th = thrust(t);
        const c = clamp(th, 0, 1);
        // something gathered between the hands at the hip, then thrown out through an open palm
        p.hips(0, -0.03 - 0.1 * g - 0.04 * c, -0.05 * g + 0.1 * th, 6 * g + 8 * th, -14 * g + 10 * th, 0);
        p.spine(10 * g + 6 * th, -18 * g + 14 * th, 0);
        p.head(-2, 14 * g - 10 * th, 0);
        const shake = sin(t * 44) * 0.006 * c;
        p.arm('R', { ...REST, wrist: [-56 * c, 0, 0], shrug: 6 * c });
        p.reach('R', { at: mix3([0.07, -0.08, 0.24], [0.1, 0.18 + shake, 0.54], c), elbow: [lerp(0.4, 1, c), lerp(-1, -0.4, c), 0], roll: -80 * c, mix: Math.max(g, c) });
        p.arm('L', mixArm(REST, { raise: -44, swing: -34, elbow: 34, twist: 20 }, c));
        p.reach('L', { at: [0.07, -0.15, 0.24], mix: g * (1 - c) });
        p.fingers('R', lerp(lerp(0.45, 0.55, g), 0, c)).fingers('L', lerp(0.45, 0.55, g));
        const fwd = pulse(t, 0.62, 0.82, 1.45, 1.7);
        p.foot('L', { x: 0.06, z: 0.02 + 0.2 * fwd, y: hopOver((t - 0.62) / 0.2, 0.06) + hopOver((t - 1.45) / 0.25, 0.05), yaw: 12 });
        p.foot('R', { x: -0.07, z: -0.04, yaw: 14 + 16 * c, pitch: 22 * c });
      };
    })(),
  },

  Shoot: {
    label: 'Shoot',
    group: 'Ranged',
    duration: 2.4,
    loop: false,
    fn: (() => {
      const turn = curve([[0, 0], [0.4, 1], [1.95, 1], [2.4, 0]]);
      const draw = curve([[0, 0], [0.5, 0], [1.1, 1], [1.6, 1.02], [2.4, 1]]);
      return (p: Pose, t: number) => {
        stand(p);
        const k = turn(t);
        const d = draw(t);
        const loose = smoothstep(1.62, 1.68, t);
        // side-on to the target: bow arm out along the line of the shot, string hand drawn back to the jaw and let fly
        p.hips(0, -0.03 - 0.03 * k + hopOver(t / 0.36, 0.02) + hopOver((t - 2.0) / 0.36, 0.02), 0, 0, -70 * k, 0);
        p.spine(-3 * k, -12 * k, -3 * k);
        p.head(0, 78 * k, 0);
        p.arm('L', { ...REST, shrug: 4 * k });
        p.reach('L', { at: [0.72, 0.17, 0.05], elbow: [0, -1, -0.3], mix: k });
        p.arm('R', { ...REST, shrug: 6 * k });
        p.reach('R', { at: mix3([-0.4, 0.14, 0.12], [0.07 + 0.12 * loose, 0.28, 0.03], d), elbow: [0.2, 0.35, -1], mix: k });
        p.fingers('L', lerp(0.45, 0.9, k)).fingers('R', lerp(lerp(0.45, 0.8, k), 0.1, loose * k));
        const hop = hopOver(t / 0.36, 0.05) + hopOver((t - 2.0) / 0.36, 0.05);
        p.foot('L', { x: 0, z: 0.02 + 0.2 * k, y: hop, yaw: lerp(18, -55, k) });
        p.foot('R', { x: 0, z: -0.02 - 0.2 * k, y: hop, yaw: lerp(14, 75, k) });
      };
    })(),
  },
};

/** Where the fists sit in the guard, from the chest joint, world axes. The rear one before the breastbone, well under the chin: a hilt in it is then clear of the face of someone who stoops. */
export const GUARD_L: V3 = [0.1, 0.11, 0.38];
export const GUARD_R: V3 = [0.12, -0.02, 0.26];
const GUARD_BLADE: V3 = [-0.55, 0.72, 0.42];

/** The guard as it is stood in, and as a draw ends: a blade in the rear fist is carried up and forward, clear of the face. The blows from the guard are bare-handed. */
export function guardArmed(p: Pose, b = 0, bounce = 0): void {
  guard(p, b, bounce);
  p.grip('R', { up: GUARD_BLADE });
}

/** Fighting stance: side-on, lead foot and fist forward, rear fist under the chin, light on the feet. */
export function guard(p: Pose, b: number, bounce: number): void {
  p.hips(0, -0.1 - 0.02 * bounce, 0, 6, -28, 0);
  p.spine(10, -10, 0);
  p.head(4, 34, 0);
  p.arm('L', { ...REST, shrug: 6 });
  p.arm('R', { ...REST, shrug: 6 });
  p.reach('L', { at: [GUARD_L[0], GUARD_L[1] + 0.01 * b, GUARD_L[2]], space: 'body', elbow: [0.3, -1, 0] });
  p.reach('R', { at: [GUARD_R[0], GUARD_R[1] + 0.01 * b, GUARD_R[2]], space: 'body', elbow: [0.4, -1, 0] });
  p.fingers('both', 1);
  p.foot('L', { x: 0.04, z: 0.22, yaw: 0 });
  p.foot('R', { x: -0.06, z: -0.24, yaw: 50, pitch: 16 });
}
