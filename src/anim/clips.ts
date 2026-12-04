import { AnimationClip, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { BONE_INDEX, BONE_NAMES } from '../core/bones';
import { Rig } from '../core/rig';
import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { curve, Frame, Pose, Solver } from './pose';

export interface ClipInfo {
  label: string;
  duration: number;
  loop: boolean;
  /** Forward speed the motion implies (m/s at 1.75 m); drives the cape. */
  speed?: number;
}

const sin = Math.sin;
const cos = Math.cos;

type PoseFn = (p: Pose, t: number, u: number) => void;

/**
 * One foot's path fore and aft over a stride, in leg lengths, for a gait that
 * stays on the spot. While u < stance the foot is planted and carried straight
 * back at a steady speed, from `front` to `-back`, so it does not slide when
 * the figure is moved forward at the clip's speed; then it swings forward
 * through `swing` ([u, z] keys), leaving and meeting the ground at that speed.
 */
function stride(stance: number, front: number, back: number, swing: [number, number][]): (u: number) => number {
  const v = -(front + back) / stance;
  const keys: [number, number, number][] = [[stance, -back, v], ...swing.map(([u, z]) => [u, z, 0] as [number, number, number]), [1, front, v]];
  for (let i = 1; i < keys.length - 1; i++) keys[i][2] = (keys[i + 1][1] - keys[i - 1][1]) / (keys[i + 1][0] - keys[i - 1][0]);
  return (u: number) => {
    u -= Math.floor(u);
    if (u < stance) return front + v * u;
    let i = 0;
    while (i < keys.length - 2 && u >= keys[i + 1][0]) i++;
    const [t0, v0, m0] = keys[i];
    const [t1, v1, m1] = keys[i + 1];
    const h = t1 - t0;
    const k = (u - t0) / h;
    const k2 = k * k;
    const k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * v0 + (k3 - 2 * k2 + k) * h * m0 + (-2 * k3 + 3 * k2) * v1 + (k3 - k2) * h * m1;
  };
}

/**
 * The house style is comic-book attitude: wide stances, weight thrown onto one
 * hip, arms held off the body, big anticipation before a move and a held,
 * overshot extreme after it.
 */
const DEFS: Record<string, ClipInfo & { fn: PoseFn }> = {
  TPose: {
    label: 'T-pose',
    duration: 1,
    loop: true,
    fn: () => {},
  },

  Idle: {
    label: 'Idle',
    duration: 6,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU * 2); // breath
      const s = sin(u * TAU); // slow sway of the weight
      const look = sin(u * TAU + 1.2);
      // weight on the right leg, hip thrown out; the left leg stands off to the side
      p.hips(-0.05 + 0.014 * s, -0.022 - 0.004 * b, 0.005, 2, -9 + 1.5 * s, -6 + 1.5 * s);
      // chest out, shoulders back and tipped against the hips
      p.spine(-6 - 2.6 * b, 7 - 2 * s, 10 - 2 * s);
      p.head(1 + 1.2 * b, 9 + 7 * look, -5 + 1.5 * s);
      // gunslinger arms: off the body, elbows bent, hands hovering by the hips
      p.arm('L', { raise: -69 - 1.5 * b, swing: -9 + 2 * s, elbow: 30 + 3 * b, twist: -6, shrug: 2 + 2.4 * b, wrist: [6, 0, 0] });
      p.arm('R', { raise: -72 - 1.5 * b, swing: -5 - 2 * s, elbow: 34 + 3 * b, twist: -10, shrug: -1 + 2.4 * b, wrist: [6, 0, 0] });
      p.foot('L', { x: 0.115, z: 0.07, yaw: 30 });
      p.foot('R', { x: -0.055, z: -0.025, yaw: 14 });
    },
  },

  Walk: {
    label: 'Walk',
    duration: 1.04,
    loop: true,
    speed: 1.28,
    fn: (() => {
      const ST = 0.6; // share of the stride each foot spends on the ground
      // heel strike a step ahead of the hips, toe-off far behind them: the weight is always carried forward
      const z = stride(ST, 0.36, 0.58, [[0.8, 0.06], [0.93, 0.4]]);
      const y = curve([[0, 0], [ST, 0], [0.72, 0.075], [0.82, 0.06], [0.93, 0.032]], true);
      const pitch = curve([[0, -15], [0.09, 0], [0.33, 0], [0.5, 20], [ST, 56], [0.72, 34], [0.86, -6], [0.95, -17]], true);
      // a foot coming down heel first: toes up, and a touch of room for the heel of a boot
      const foot = (u: number, x: number) => {
        const pt = pitch(u);
        return { x, z: z(u), y: y(u) + 0.005 * Math.max(0, -pt / 15), pitch: pt, yaw: 11 };
      };
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        // a swagger: the hips roll and swing, the shoulders answer the other way.
        // The hips ride high over a nearly straight standing leg and dip as the weight changes feet.
        p.hips(0.036 * sin(a - 0.3), -0.03 - 0.011 * cos(2 * a - 0.35), 0, 5, -11 * cos(a), 5.5 * sin(a));
        p.spine(4, 21 * cos(a), -8 * sin(a));
        p.head(-7 + 1.5 * cos(2 * a), -9 * cos(a), 2.5 * sin(a));
        const sw = 30 * cos(a);
        const fl = Math.max(0, -cos(a - 0.4));
        const fr = Math.max(0, cos(a - 0.4));
        p.arm('L', { raise: -70 + 6 * fl, swing: -sw + 2, elbow: 24 + 20 * fl, twist: -4, shrug: 3 * sin(a) });
        p.arm('R', { raise: -70 + 6 * fr, swing: sw + 2, elbow: 24 + 20 * fr, twist: -4, shrug: -3 * sin(a) });
        p.foot('L', foot(u, 0.035));
        p.foot('R', foot(u + 0.5, -0.035));
      };
    })(),
  },

  Run: {
    label: 'Run',
    duration: 0.58,
    loop: true,
    speed: 3.5,
    fn: (() => {
      const ST = 0.3; // each foot is down for less than half a step: both are in the air in between
      // contact → push off → heel to the seat → knee driven high → reach, and back down onto the ground at its speed
      const z = stride(ST, 0.22, 0.5, [[0.45, -0.42], [0.62, 0.0], [0.8, 0.36], [0.93, 0.4]]);
      const y = curve([[0, 0], [ST, 0], [0.45, 0.34], [0.6, 0.42], [0.75, 0.3], [0.9, 0.12]], true);
      const pitch = curve([[0, -8], [0.05, 0], [0.15, 0], [ST, 58], [0.45, 100], [0.62, 50], [0.8, 5], [0.93, -10]], true);
      // the hips, per step: landing → sink over the foot → launched → top of the flight
      const hop = curve([[0, -0.045], [0.24, -0.08], [0.6, 0.005], [0.8, 0.03]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        p.hips(0.016 * sin(a - 0.5), hop(u * 2), 0, 15, -15 * cos(a), 4 * sin(a));
        p.spine(17, 30 * cos(a), -6 * sin(a));
        p.head(-20, -15 * cos(a), 0);
        const sw = 58 * cos(a);
        p.arm('L', { raise: -70, swing: -sw + 8, elbow: 92 - 22 * cos(a), twist: 4, shrug: 4 });
        p.arm('R', { raise: -70, swing: sw + 8, elbow: 92 + 22 * cos(a), twist: 4, shrug: 4 });
        p.foot('L', { x: 0.025, z: z(u), y: y(u), pitch: pitch(u), yaw: 3 });
        p.foot('R', { x: -0.025, z: z(u + 0.5), y: y(u + 0.5), pitch: pitch(u + 0.5), yaw: 3 });
      };
    })(),
  },

  Jump: {
    label: 'Jump',
    duration: 1.4,
    loop: false,
    fn: (() => {
      // deep crouch → launch → tucked apex → heavy landing → recover
      const hipY = curve([[0, -0.03], [0.32, -0.4], [0.44, 0.02], [0.68, 0.78], [0.92, -0.03], [1.03, -0.36], [1.4, -0.03]]);
      const footY = curve([[0, 0], [0.42, 0], [0.54, 0.5], [0.68, 0.95], [0.82, 0.42], [0.92, 0], [1.4, 0]]);
      const footP = curve([[0, 0], [0.34, 0], [0.44, 48], [0.56, 62], [0.8, 30], [0.92, 14], [1.0, 0], [1.4, 0]]);
      const spread = curve([[0, 0.05], [0.44, 0.05], [0.68, 0.11], [0.92, 0.09], [1.4, 0.05]]);
      const lean = curve([[0, 1], [0.32, 34], [0.46, -10], [0.68, -4], [0.92, 8], [1.03, 32], [1.4, 1]]);
      const armSwing = curve([[0, -4], [0.3, -78], [0.5, 160], [0.68, 148], [0.92, 84], [1.03, -30], [1.4, -4]]);
      const armRaise = curve([[0, -68], [0.32, -62], [0.48, -74], [0.68, -66], [0.92, -52], [1.03, -48], [1.4, -68]]);
      const elbow = curve([[0, 28], [0.32, 40], [0.48, 14], [0.68, 30], [0.92, 30], [1.03, 55], [1.4, 28]]);
      const fist = curve([[0, 0.4], [0.32, 0.9], [0.68, 0.9], [1.03, 0.6], [1.4, 0.4]]);
      return (p: Pose, t: number) => {
        const l = lean(t);
        const down = clamp(l / 34, 0, 1);
        p.hips(0, hipY(t), -0.07 * down, l * 0.55);
        p.spine(l * 0.75);
        p.head(-l * 0.75);
        const a = { raise: armRaise(t), swing: armSwing(t), elbow: elbow(t), twist: 0 };
        p.arm('L', a);
        p.arm('R', a);
        p.fingers('both', fist(t));
        const x = spread(t);
        p.foot('L', { x, y: footY(t), pitch: footP(t), yaw: 14 });
        p.foot('R', { x: -x, y: footY(t), pitch: footP(t), yaw: 14 });
      };
    })(),
  },

  Wave: {
    label: 'Wave',
    duration: 2.8,
    loop: true,
    fn: (() => {
      // the arm shoots up past its mark, settles, waves, and drops
      const up = curve([[0, 0], [0.34, 1.12], [0.5, 1], [2.2, 1], [2.36, 1.06], [2.8, 0]]);
      return (p: Pose, t: number, u: number) => {
        const k = up(t);
        const on = clamp(k, 0, 1);
        const wave = sin((t - 0.4) * TAU * 2.5) * smoothstep(0.35, 0.6, t) * (1 - smoothstep(2.1, 2.35, t));
        const b = sin(u * TAU);
        // the whole body leans into the greeting, up on the toes of the far foot
        p.hips(0.03 * on, -0.03 + 0.012 * on, 0, 1, 5 * on, -5 * on + 1.5 * wave);
        p.spine(-3 * on, -6 * on, -9 * on + 2.5 * wave);
        p.head(-5 * on, -8 * on, 9 * on + 5 * wave);
        // the other hand rests on the hip
        p.arm('L', { raise: lerp(-66, -50, on), swing: lerp(-6, -24, on), elbow: lerp(30, 84, on) + 2 * b, twist: lerp(-6, -52, on), shrug: 2 });
        p.arm('R', {
          raise: lerp(-68, 32, k),
          swing: -5 * (1 - on),
          twist: lerp(-8, 96, on),
          elbow: lerp(32, 42, on) + 28 * wave,
          wrist: [0, 24 * wave, 0],
          shrug: 9 * on,
        });
        p.fingers('L', lerp(0.4, 0.75, on)).fingers('R', lerp(0.4, 0, on));
        p.foot('L', { x: 0.09, z: 0.03, yaw: 24 });
        p.foot('R', { x: -0.07, z: -0.02, yaw: 14, pitch: 0 });
      };
    })(),
  },

  Dance: {
    label: 'Dance',
    duration: 2,
    loop: true,
    fn: (() => {
      const step = curve([[0, 0], [0.11, 0.13], [0.24, 0], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        const beat = Math.abs(sin(a * 2));
        const side = sin(a);
        const snap = Math.sign(side) * Math.pow(Math.abs(side), 0.6); // hips hang at the extremes
        const pump = sin(a * 2);
        p.hips(0.11 * snap, -0.075 - 0.07 * beat, 0.01 * pump, 4, 14 * snap, -11 * snap);
        p.spine(3 - 5 * beat, -24 * snap, 15 * snap);
        p.head(-4 + 8 * beat, 12 * snap, -7 * snap);
        // one fist punches the sky while the other pumps at the chest, then they trade
        p.arm('L', { raise: -15 + 55 * snap, swing: 14, fwd: 30, twist: 70, elbow: 84 + 34 * pump - 30 * Math.max(0, snap), shrug: 5 * snap });
        p.arm('R', { raise: -15 - 55 * snap, swing: 14, fwd: 30, twist: 70, elbow: 84 - 34 * pump - 30 * Math.max(0, -snap), shrug: -5 * snap });
        const l = step(u + 0.5);
        const r = step(u);
        p.foot('L', { x: 0.1 + 0.3 * l, y: l, pitch: 260 * l, yaw: 20 });
        p.foot('R', { x: -0.1 - 0.3 * r, y: r, pitch: 260 * r, yaw: 20 });
      };
    })(),
  },

  Sit: {
    label: 'Sit',
    duration: 5,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU * 2);
      const s = sin(u * TAU);
      const d = 0.512; // thigh length in leg lengths
      // slouched back, knees wide, one boot kicked out on its heel
      p.hips(0, -d + 0.03, -0.07, -14, 0, 0);
      p.spine(24 - 1.5 * b, 4 * s, -3);
      p.head(-8 + 0.8 * b, 10 * sin(u * TAU + 1), 5);
      // a hand resting on each thigh
      p.arm('L', { raise: -76, swing: 15.5, elbow: 70 + 0.8 * b, twist: -40, wrist: [-58, -15, 0], shrug: 3 + b });
      p.arm('R', { raise: -84, swing: 27, elbow: 47 + 0.8 * b, twist: -41, wrist: [-46, -8, 0], shrug: 3 + b });
      p.foot('L', { x: 0.14, z: d - 0.1, yaw: 32 });
      p.foot('R', { x: -0.12, z: d + 0.2, yaw: 22, pitch: -24 - 4 * s });
    },
  },

  Attack: {
    label: 'Attack',
    duration: 1.25,
    loop: false,
    fn: (() => {
      // long wind-up → a lunging swing that carries the whole body → held follow-through → recover
      const raise = curve([[0, -68], [0.3, 66], [0.44, 74], [0.56, -14], [0.62, -40], [0.86, -38], [1.25, -68]]);
      const swing = curve([[0, -5], [0.3, -34], [0.44, -40], [0.56, 70], [0.62, 78], [0.86, 66], [1.25, -5]]);
      const elbow = curve([[0, 32], [0.3, 112], [0.44, 120], [0.56, 8], [0.62, 4], [0.86, 22], [1.25, 32]]);
      const twist = curve([[0, -8], [0.3, 84], [0.44, 90], [0.6, 24], [1.25, -8]]);
      const across = curve([[0, 0], [0.3, -34], [0.44, -44], [0.56, 62], [0.62, 84], [0.86, 72], [1.25, 0]]);
      const yaw = curve([[0, 0], [0.3, -40], [0.44, -48], [0.56, 40], [0.62, 50], [0.86, 44], [1.25, 0]]);
      const lunge = curve([[0, 0], [0.3, -0.07], [0.44, -0.09], [0.58, 0.3], [0.86, 0.28], [1.25, 0]]);
      const drop = curve([[0, -0.03], [0.3, -0.07], [0.44, -0.05], [0.58, -0.15], [0.86, -0.13], [1.25, -0.03]]);
      const step = curve([[0, 0.02], [0.42, 0.02], [0.58, 0.6], [0.86, 0.6], [1.25, 0.02]]);
      // the back foot steps away for the wind-up and stays put while the body is thrown forward off it
      const brace = curve([[0, 0], [0.05, 0], [0.27, 1], [0.92, 1], [1.2, 0], [1.25, 0]]);
      const lift = curve([[0, 0], [0.4, 0], [0.5, 0.09], [0.58, 0], [0.9, 0], [1.05, 0.05], [1.2, 0]]);
      return (p: Pose, t: number) => {
        const yw = yaw(t);
        const lg = lunge(t);
        const k = clamp(lg / 0.3, 0, 1);
        const back = clamp(-lg / 0.09, 0, 1);
        const br = brace(t);
        p.hips(0, drop(t), lg, 5 + 0.28 * yw, yw * 0.45, -0.06 * yw);
        p.spine(8 + 0.32 * yw, yw * 0.75, -0.1 * yw);
        p.head(-5 - 0.12 * Math.abs(yw), -yw * 0.95, 0);
        p.arm('R', { raise: raise(t), swing: swing(t), fwd: across(t), elbow: elbow(t), twist: twist(t), shrug: 8 * back });
        // the off arm guards during the wind-up and is flung back by the swing
        p.arm('L', { raise: lerp(-58, -34, k), swing: lerp(34 * back - 6, -62, k), elbow: lerp(40 + 50 * back, 30, k), twist: lerp(10, -20, k) });
        p.foot('L', { x: 0.06, z: step(t), y: lift(t), yaw: 6, pitch: -14 * sin(clamp((t - 0.4) / 0.18, 0, 1) * Math.PI) });
        p.foot('R', { x: -0.07, z: -0.05 - 0.2 * br, y: 0.2 * br * (1 - br), pitch: 34 * k, yaw: 30 });
      };
    })(),
  },

  Cheer: {
    label: 'Cheer',
    duration: 1.2,
    loop: true,
    fn: (() => {
      const hop = curve([[0, -0.2], [0.22, -0.02], [0.45, 0.3], [0.7, -0.02], [0.86, -0.24]], true);
      const footY = curve([[0, 0], [0.24, 0], [0.45, 0.26], [0.68, 0], [1, 0]], true);
      const spread = curve([[0, 0.07], [0.24, 0.07], [0.45, 0.16], [0.68, 0.08]], true);
      // both fists drop with the crouch and are thrown up with the hop
      const pump = curve([[0, 0.1], [0.2, 0.35], [0.42, 1.08], [0.6, 1], [0.86, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        const k = pump(u);
        const crouch = clamp(-hop(u) / 0.24, 0, 1);
        p.hips(0, hop(u), -0.03 * crouch, 2 + 10 * crouch);
        p.spine(-9 * k + 12 * crouch, 0, 4 * sin(a));
        p.head(-18 * k + 4 * crouch, 0, 5 * sin(a));
        const arm = { raise: lerp(-40, 72, k), fwd: lerp(56, 6, k), twist: 84, elbow: lerp(122, 12, k), shrug: 12 * k };
        p.arm('L', arm);
        p.arm('R', { ...arm, raise: arm.raise - 6 * sin(a) });
        const y = footY(u);
        const x = spread(u);
        p.foot('L', { x, y, pitch: Math.min(60, y * 320), yaw: 16 });
        p.foot('R', { x: -x, y, pitch: Math.min(60, y * 320), yaw: 16 });
      };
    })(),
  },

  Bow: {
    label: 'Bow',
    duration: 3,
    loop: false,
    fn: (() => {
      // a showman's bow: rise and open the arms, step back and sweep down low over a straight front leg, snap back up
      const k = curve([[0, 0], [0.38, -0.16], [1.05, 1.06], [1.3, 1], [1.95, 1], [2.45, -0.1], [3, 0]]);
      const open = curve([[0, 0], [0.38, 1], [1.05, 0.4], [1.95, 0.4], [2.45, 0.6], [3, 0]]);
      return (p: Pose, t: number) => {
        const b = k(t);
        const d = clamp(b, 0, 1);
        const o = open(t);
        p.hips(0.01 * d, -0.03 - 0.012 * d, -0.27 * d, 30 * b, 6 * d);
        p.spine(48 * b, 0, 0);
        p.head(lerp(0, -22, d) - 8 * Math.min(0, b), 6 * d, 0);
        // one arm folds across the waist, the other sweeps out wide and back
        p.arm('R', { raise: lerp(-68, -36, d), swing: lerp(-5, 46, d), fwd: 46 * d, elbow: lerp(32, 112, d), twist: lerp(-8, 44, d) });
        p.arm('L', { raise: lerp(-66, -4, Math.max(o, d)), swing: lerp(-6, -12, d), fwd: -10 * d, elbow: lerp(30, 12, Math.max(o, d)), twist: lerp(-6, 80, Math.max(o, d)), wrist: [-20 * d, 0, 0] });
        p.fingers('L', lerp(0.4, 0.05, Math.max(o, d)));
        // a step back onto one leg; the other stays out in front, straight, on its heel
        p.foot('L', { x: 0.06, z: 0.04, yaw: 16, pitch: -26 * d });
        p.foot('R', { x: -0.06 - 0.03 * d, z: -0.4 * d, y: 0.2 * d * (1 - d), yaw: 26 + 12 * d });
      };
    })(),
  },
};

export type ClipName = 'TPose' | 'Idle' | 'Walk' | 'Run' | 'Jump' | 'Wave' | 'Dance' | 'Sit' | 'Attack' | 'Cheer' | 'Bow';
export const CLIP_INFO = DEFS as Record<ClipName, ClipInfo>;

const FPS = 30;
const CAPE = ['Cape1', 'Cape2', 'Cape3', 'Cape4'] as const;
const DOWN = new Vector3(0, -1, 0);

/**
 * Cape bones are not keyed by hand: a small pendulum solver hangs a chain from
 * the shoulder blades, drags it with the motion and keeps it behind the back,
 * the seat and the swinging legs. The result is baked into the clip, so it
 * plays in any engine. Lengths are the reference skeleton's, scaled by K.
 */
function solveCape(frames: Frame[], info: ClipInfo, K: number, dt: number): Quaternion[][] {
  const n = frames.length;
  const out: Quaternion[][] = frames.map(() => []);
  const dirs = CAPE.map(() => DOWN.clone());
  const speed = info.speed ?? 0;
  const passes = info.loop ? 4 : 1;
  const SEG = 0.22 * K; // spacing of the cape joints
  const TAIL = 0.5 * K; // cloth carried by the last joint
  const REST = 0.12 * K; // how far behind the spine the chain hangs at rest
  const prevP = frames[0].chestP.clone();
  const vel = new Vector3();
  const target = new Vector3();
  const local = new Vector3();
  const P = new Vector3();
  const E = new Vector3();
  const chestInv = new Quaternion();
  const hipsInv = new Quaternion();
  const q = new Quaternion();
  const swing = new Quaternion();
  const chestDown = new Vector3();
  const thigh = new Vector3();
  const shin = new Vector3();
  // legs in the hips' side view: [hipY, hipZ, kneeY, kneeZ, ankleY, ankleZ] per leg
  const legs = [new Float32Array(6), new Float32Array(6)];
  const LEG = [
    [BONE_INDEX.LeftUpperLeg, BONE_INDEX.LeftLowerLeg],
    [BONE_INDEX.RightUpperLeg, BONE_INDEX.RightLowerLeg],
  ];
  // flutter repeats with the clip, so loops stay seamless
  const duration = (n - 1) * dt;
  const w1 = (TAU * Math.max(1, Math.round(duration * 1.3))) / duration;
  const w2 = (TAU * Math.max(1, Math.round(duration * 1.9))) / duration;

  /** Push a point of the chain out of the body. */
  const collide = (fr: Frame, pt: Vector3): void => {
    // back: a plane behind the chest that gives way below the waist
    local.copy(pt).sub(fr.chestP).applyQuaternion(chestInv);
    const below = Math.max(0, -0.26 * K - local.y);
    const backZ = -REST + 0.004 * K + below * 0.9;
    if (local.z > backZ) {
      local.z = backZ;
      pt.copy(local).applyQuaternion(fr.chestQ).add(fr.chestP);
    }
    // seat and legs, seen from the side in the hips' frame
    local.copy(pt).sub(fr.hips).applyQuaternion(hipsInv);
    let maxZ = Infinity;
    if (local.y > -0.24 * K) maxZ = -REST + 0.004 * K + Math.max(0, local.y - 0.12 * K) * 0.9;
    for (const l of legs) {
      for (let s = 0; s < 2; s++) {
        const ay = l[s * 2], az = l[s * 2 + 1], by = l[s * 2 + 2], bz = l[s * 2 + 3];
        const r = (s ? 0.1 : 0.115) * K;
        const dy = by - ay, dz = bz - az;
        const u = clamp(((local.y - ay) * dy + (local.z - az) * dz) / (dy * dy + dz * dz), 0, 1);
        const cy = ay + dy * u, cz = az + dz * u;
        const off = local.y - cy;
        if (Math.abs(off) < r) maxZ = Math.min(maxZ, cz - Math.sqrt(r * r - off * off));
      }
    }
    if (local.z > maxZ) {
      local.z = maxZ;
      pt.copy(local).applyQuaternion(fr.q[BONE_INDEX.Hips]).add(fr.hips);
    }
    // floor
    if (pt.y < 0.03 * K) pt.y = 0.03 * K;
  };

  for (let pass = 0; pass < passes; pass++) {
    for (let f = 0; f < n; f++) {
      if (info.loop && f === n - 1 && pass < passes - 1) continue; // last frame repeats the first
      const fr = frames[f];
      const time = f * dt;
      vel.copy(fr.chestP).sub(prevP).divideScalar(dt * K);
      if (vel.length() > 6) vel.setLength(6);
      prevP.copy(fr.chestP);
      const hipsQ = fr.q[BONE_INDEX.Hips];
      chestInv.copy(fr.chestQ).invert();
      hipsInv.copy(hipsQ).invert();
      chestDown.copy(DOWN).applyQuaternion(fr.chestQ);
      for (let s = 0; s < 2; s++) {
        thigh.copy(DOWN).applyQuaternion(fr.q[LEG[s][0]]);
        shin.copy(DOWN).applyQuaternion(q.copy(fr.q[LEG[s][0]]).multiply(fr.q[LEG[s][1]]));
        const l = legs[s];
        l[0] = 0;
        l[1] = 0;
        l[2] = l[0] + thigh.y * 0.43 * K;
        l[3] = l[1] + thigh.z * 0.43 * K;
        l[4] = l[2] + shin.y * 0.45 * K;
        l[5] = l[3] + shin.z * 0.45 * K;
      }
      // the chain starts between the shoulder blades
      P.set(0, 0.22 * K, -REST).applyQuaternion(fr.chestQ).add(fr.chestP);
      let parentW = fr.chestQ.clone();
      for (let i = 0; i < 4; i++) {
        const depth = (i + 1) / 4;
        // gravity, drag from travel and from the body's own motion, flutter
        target.set(0, -1, 0);
        target.z -= speed * 0.13 * (0.15 + 1.3 * depth);
        target.x -= vel.x * 0.1 * (0.4 + depth);
        target.z -= vel.z * 0.1 * (0.4 + depth);
        // air catches the cloth on the way down and holds it back on the way up
        const fall = Math.max(0, -vel.y);
        target.y += fall * 0.2 * depth - Math.max(0, vel.y) * 0.03;
        target.z -= fall * 0.16 * depth;
        const fl = (0.012 + 0.03 * Math.min(speed, 5)) * depth;
        target.x += fl * 0.7 * sin(time * w1 - i * 1.3);
        target.z += fl * cos(time * w2 - i * 1.1);
        target.normalize();
        const rate = 15 / (1 + i * 0.7);
        dirs[i].lerp(target, 1 - Math.exp(-dt * rate)).normalize();
        // the body is solid: bend the segment around it
        const last = i === 3;
        for (let it = 0; it < 2; it++) {
          E.copy(P).addScaledVector(dirs[i], SEG);
          collide(fr, E);
          dirs[i].copy(E).sub(P).normalize();
          if (last) {
            E.copy(P).addScaledVector(dirs[i], TAIL);
            collide(fr, E);
            dirs[i].copy(E).sub(P).normalize();
          }
        }
        P.addScaledVector(dirs[i], SEG);
        swing.setFromUnitVectors(chestDown, dirs[i]);
        const world = swing.clone().multiply(fr.chestQ);
        out[f][i] = parentW.clone().invert().multiply(world);
        parentW = world;
      }
    }
  }
  if (info.loop) out[n - 1] = out[0].map((x) => x.clone());
  return out;
}

/** Bake a named animation for one skeleton. */
/** Finger curl per clip [left, right]: 0 flat, 0.26 relaxed, 1 fist. Clips may still override it per frame. */
const HANDS: Partial<Record<ClipName, [number, number]>> = {
  TPose: [0, 0],
  Idle: [0.46, 0.52],
  Walk: [0.5, 0.5],
  Run: [0.95, 0.95],
  Jump: [0.5, 0.5],
  Attack: [0.6, 1],
  Cheer: [1, 1],
  Dance: [0.95, 0.95],
  Wave: [0.4, 0.05],
  Sit: [0.36, 0.3],
  Bow: [0.4, 0.4],
};

export function bakeClip(name: ClipName, rig: Rig): AnimationClip {
  const def = DEFS[name];
  if (!def) throw new Error(`Unknown animation "${name}"`);
  const solver = new Solver(rig);
  const pose = new Pose();
  const n = Math.max(2, Math.round(def.duration * FPS) + 1);
  const dt = def.duration / (n - 1);
  const frames: Frame[] = [];
  for (let i = 0; i < n; i++) {
    const t = i * dt;
    const u = def.loop && i === n - 1 ? 0 : t / def.duration;
    pose.reset();
    const hands = HANDS[name];
    if (hands) pose.fingers('L', hands[0]).fingers('R', hands[1]);
    def.fn(pose, def.loop && i === n - 1 ? 0 : t, u);
    frames.push(solver.solve(pose));
  }
  const cape = name === 'TPose' ? null : solveCape(frames, def, rig.K, dt);
  const times = new Float32Array(n);
  for (let i = 0; i < n; i++) times[i] = i * dt;
  const tracks = [];
  const hips = new Float32Array(n * 3);
  frames.forEach((f, i) => f.hips.toArray(hips, i * 3));
  tracks.push(new VectorKeyframeTrack('Hips.position', times, hips));
  for (const bone of BONE_NAMES) {
    if (bone === 'Root') continue;
    const bi = BONE_INDEX[bone];
    const ci = CAPE.indexOf(bone as (typeof CAPE)[number]);
    const values = new Float32Array(n * 4);
    const prev = new Quaternion();
    for (let i = 0; i < n; i++) {
      const q = ci >= 0 && cape ? cape[i][ci] : frames[i].q[bi];
      if (i > 0 && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      prev.copy(q);
      q.toArray(values, i * 4);
    }
    // a bone that never moves in this clip only needs its first and last key
    let still = true;
    for (let i = 4; i < values.length && still; i++) if (Math.abs(values[i] - values[i % 4]) > 1e-5) still = false;
    if (still && n > 2) {
      tracks.push(new QuaternionKeyframeTrack(bone + '.quaternion', new Float32Array([0, times[n - 1]]), new Float32Array([...values.subarray(0, 4), ...values.subarray(0, 4)])));
      continue;
    }
    tracks.push(new QuaternionKeyframeTrack(bone + '.quaternion', times, values));
  }
  return new AnimationClip(name, def.duration, tracks);
}
