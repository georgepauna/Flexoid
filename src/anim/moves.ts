import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import { ArmPose, curve, FootPose, Pose } from './pose';
import { ClipDef, PoseFn, stride } from './gait';
import { hopOver, mix3, mixArm, pulse, REST, stand, weigh } from './story';
import { breath, looks, lookWith, shifts, shiftWith } from './living';
import { flight, late, settle } from './weight';
import { track } from './combat';

/**
 * More ways of standing about and of getting from here to there: the idles a
 * crowd needs, the gaits a controller needs besides walk and run (backwards,
 * sideways, turning on the spot, hurt, hauling), and the ways over, under and
 * through things: rolling, sliding, crawling, swimming, hanging from a ledge
 * and climbing onto it, vaulting, flipping, flying.
 */

const sin = Math.sin;
const cos = Math.cos;
const SIDES = ['L', 'R'] as const;

/** Where the trunk is, for placing a leg from it: hips offset (leg lengths) and pitch. */
interface Trunk {
  y: number;
  z: number;
  pitch: number;
}

/**
 * A foot placed from the hips instead of from the floor, for a body that is
 * lying down or turning over in the air: `down` and `fwd` are along the
 * trunk's own down and forward (leg lengths; 1 down is a straight leg), and
 * `pitch` is the foot's own (+ = pointed).
 */
export function legFrom(side: 'L' | 'R', hips: Trunk, leg: { down: number; fwd?: number; out?: number; pitch?: number; yaw?: number }): Required<FootPose> {
  const a = hips.pitch * DEG;
  const f = leg.fwd ?? 0;
  return {
    x: (side === 'L' ? 1 : -1) * (leg.out ?? 0),
    y: 1 + hips.y - leg.down * cos(a) - f * sin(a),
    z: hips.z - leg.down * sin(a) + f * cos(a),
    pitch: hips.pitch + (leg.pitch ?? 0),
    yaw: leg.yaw ?? 0,
    free: 1,
    knee: 0,
    along: 0,
  };
}

export function footMix(a: FootPose, b: FootPose, k: number): FootPose {
  const m = (ka: keyof FootPose) => lerp(a[ka] ?? 0, b[ka] ?? 0, k);
  return { x: m('x'), y: m('y'), z: m('z'), pitch: m('pitch'), yaw: m('yaw'), free: m('free'), knee: m('knee'), along: m('along') };
}

/** Arms folded across the chest. */
function crossArms(p: Pose, b: number): void {
  p.arm('L', { ...REST, shrug: 3 + b, wrist: [20, 0, 0] });
  p.arm('R', { ...REST, shrug: 3 + b, wrist: [20, 0, 0] });
  // the right forearm lies against the body with its hand under the left arm; the left lies over it, its hand on the right arm
  p.reach('R', { at: [-0.06, -0.11, 0.2], elbow: [0.8, -1, 0.2] });
  p.reach('L', { at: [-0.08, -0.03, 0.25], elbow: [0.8, -1, 0.2] });
  p.fingers('both', 0.35);
}

/** A quarter turn on the spot: `dir` +1 to the left. The character is turned by the game; the feet hold their ground, then step round ahead of it. */
function turn(dir: 1 | -1, D: number): PoseFn {
  const HX = 0.1; // hip joint from the middle, in leg lengths
  const T0 = [0.2 * D, 0.58 * D], T1 = [0.5 * D, 0.9 * D]; // the leading foot's step, then the other's
  return (p, t) => {
    stand(p);
    const th = (90 * t) / D;
    const lean = sin((Math.PI * t) / D);
    // the weight goes onto the foot that stays before the other is lifted, and across as that one lands
    const on = [pulse(t, -0.04, T0[0] + 0.03, T1[0] - 0.1, T0[1] + 0.03), pulse(t, T1[0] - 0.1, T0[1] + 0.03, T1[1] - 0.08, D + 0.04)];
    let hx = 0, hz = 0;
    for (const side of SIDES) {
      const s = side === 'L' ? 1 : -1;
      const i = s === dir ? 0 : 1;
      const phi = -th + 90 * smoothstep(T0[i], T1[i], t);
      const ang = dir * phi * DEG;
      const x0 = s * (HX + 0.06);
      p.foot(side, { x: x0 * cos(ang) - s * HX, z: -x0 * sin(ang), y: hopOver((t - T0[i]) / (T1[i] - T0[i]), 0.07), yaw: 16 + s * dir * phi });
      // this foot carries while the other one steps
      hx += 0.6 * on[1 - i] * x0 * cos(ang);
      hz -= 0.6 * on[1 - i] * x0 * sin(ang);
    }
    p.hips(hx, -0.03 - 0.025 * lean, hz, 2 * lean, 0, dir * 3 * (on[0] - on[1]));
    p.spine(2 * lean, dir * 9 * pulse(t, 0, 0.2, 0.45, D), -dir * 3 * (on[0] - on[1]));
    p.head(0, dir * 26 * pulse(t, 0, 0.18, 0.4, D), 0);
  };
}

/**
 * Where the hips are on a body that turns head over heels. It turns about the middle of its weight, not about its
 * hips: that middle is above the hip joints, further up and forward in a ball (`tuck` 0..1), so the hips go round it.
 * `c` is how high the weight is from where it is standing (leg lengths), `pitch` the turn.
 */
export function turned(c: number, pitch: number, tuck: number): Trunk {
  const a = pitch * DEG, up = lerp(0.06, 0.14, tuck), fwd = lerp(0.02, 0.195, tuck);
  return { y: c + 0.06 - (up * cos(a) - fwd * sin(a)), z: 0.02 - (up * sin(a) + fwd * cos(a)), pitch };
}

const FALLING: ArmPose = { raise: 12, fwd: 14, elbow: 52, twist: 40, shrug: 8 };

/** Both hands behind the back at the top of the seat: one in the other (`cross` 0), or wrist over wrist as if tied (1). */
function behind(p: Pose, cross: number, b: number, tug = 0): void {
  p.arm('L', { ...REST, shrug: 3 + b + 4 * cross + 3 * tug });
  p.arm('R', { ...REST, shrug: 3 + b + 4 * cross - 2 * tug });
  p.reach('L', { at: [0.02 - 0.03 * cross, 0.03 + 0.01 * tug, -0.15], space: 'hips', elbow: [1, -0.25, -0.55], roll: 60 });
  p.reach('R', { at: [lerp(0.04, 0.01, cross), lerp(0.02, 0.055, cross) - 0.01 * tug, lerp(-0.17, -0.195, cross)], space: 'hips', elbow: [1, -0.25, -0.55], roll: 60 });
  p.fingers('L', lerp(0.4, 0.75, cross)).fingers('R', lerp(0.7, 0.75, cross));
}

export const MOVES: Record<string, ClipDef> = {
  // ---- standing about ------------------------------------------------------------

  SitGround: {
    label: 'Sit on ground',
    group: 'Basics',
    duration: 8,
    loop: true,
    fn: (() => {
      const look = looks(8, [0.7, 26, 6], [2.9, 6, -3], [4.8, -18, 10], [7.0, 0, 0]), knee = shifts(8, [3.0, 1], [6.4, 0]);
      return (p: Pose, _t: number, u: number) => {
        const b = breath(u, 3), w = knee(u).k;
        // on the floor, leaning back on straight arms, one knee up higher than the other: the knee falls out to the side and is brought in again
        p.hips(0, -1.02, -0.3, -24, 0, 0);
        p.spine(14 - 1.9 * b, 0, 0);
        p.head(6 + 0.9 * b, 0, 0);
        for (const side of SIDES) {
          p.arm(side, { ...REST, wrist: [-70, 0, 0], shrug: 7 + b });
          p.reach(side, { at: [0.27, 0.05, -0.52], space: 'world', elbow: [0.6, -0.2, -1] });
        }
        p.fingers('both', 0.08);
        p.foot('L', { x: 0.08 + 0.03 * w, z: 0.4, yaw: 14 + 14 * w });
        p.foot('R', { x: -0.1, z: 0.62, yaw: 20 + 8 * w, pitch: -18 });
        lookWith(p, look(u), 0.25, 0);
      };
    })(),
  },

  Lean: {
    label: 'Lean on wall',
    group: 'Basics',
    duration: 8,
    loop: true,
    fn: (() => {
      const look = looks(8, [0.6, 34, 0], [2.7, 4, -6], [4.4, -26, 2], [6.8, 6, -3]), tap = curve([[0, 0], [0.4, 0], [0.43, 1], [0.46, 0], [0.49, 1], [0.52, 0], [1, 0]]);
      return (p: Pose, _t: number, u: number) => {
        const b = breath(u, 3);
        // back against a wall, arms folded, a foot propped up behind, its toes drumming on the wall now and then
        p.hips(0.02, -0.06, -0.1, -10, 0, -3);
        p.spine(9 - 1.6 * b, 0, 3);
        p.head(4 + 0.8 * b, 0, 0);
        crossArms(p, b);
        p.foot('L', { x: 0.05, z: 0.2, yaw: 10 });
        p.foot('R', { x: -0.03, y: 0.24, z: -0.1, pitch: 62 - 12 * tap(u), yaw: 6 });
        lookWith(p, look(u), 0.18, 0);
      };
    })(),
  },

  ArmsCrossed: {
    label: 'Arms crossed',
    group: 'Basics',
    duration: 8,
    loop: true,
    fn: (() => {
      const look = looks(8, [0.4, -14, 2], [2.4, 16, 0], [4.7, 0, -5], [6.2, -4, 0]), weight = shifts(8, [2.9, -1.25], [6.6, 0]);
      return (p: Pose, _t: number, u: number) => {
        const b = breath(u, 3), w = weight(u);
        // thrown on one hip and then on the other, the head cocked
        p.hips(0.035, -0.03, 0, -2, 4, 4);
        p.spine(-3 - 1.6 * b, -4, -5);
        p.head(3 + 0.6 * b, 0, 3);
        crossArms(p, b);
        p.foot('L', { x: 0.1, z: 0.05, yaw: 26 });
        p.foot('R', { x: -0.06, z: -0.02, yaw: 12 });
        shiftWith(p, w);
        lookWith(p, look(u), 0.25);
      };
    })(),
  },

  HandsOnHips: {
    label: 'Hands on hips',
    group: 'Basics',
    duration: 8,
    loop: true,
    fn: (() => {
      const look = looks(8, [0.5, 20, 2], [2.8, -3, 0], [4.3, -22, 4], [6.6, 0, 0]), weight = shifts(8, [2.4, 0.7], [6.2, -0.35]);
      return (p: Pose, _t: number, u: number) => {
        const b = breath(u, 3);
        // chest out, feet planted wide
        p.hips(0, -0.03, 0.01, -3, 0, 0);
        p.spine(-6 - 1.9 * b, 0, 0);
        p.head(-2 + 0.8 * b, 0, 0);
        for (const side of SIDES) {
          p.arm(side, { ...REST, wrist: [30, 0, 0], shrug: 2 + 1.4 * b });
          p.reach(side, { at: [0.2, 0.0, 0.02], space: 'hips', elbow: [1, -0.2, -0.7] });
        }
        p.fingers('both', 0.6);
        p.foot('L', { x: 0.12, z: 0.02, yaw: 22 });
        p.foot('R', { x: -0.12, z: -0.01, yaw: 20 });
        shiftWith(p, weight(u));
        lookWith(p, look(u), 0.35, 0.1);
      };
    })(),
  },

  Wait: {
    label: 'Wait',
    group: 'Basics',
    duration: 9,
    loop: true,
    fn: (() => {
      // (the head by itself goes to the wrist: `look`)
      const about = looks(9, [0.6, 30, 2], [2.1, 0, 0], [6.9, -28, 3], [8.4, 0, 0]), weight = shifts(9, [2.2, 0.9], [6.6, -0.9]);
      return (p: Pose, _t: number, u: number) => {
        // kept waiting: a look down the road, the weight thrown on one leg and a toe tapped, the wrist looked at, a sigh, and over onto the other
        const look = pulse(u, 0.44, 0.52, 0.64, 0.72), tap = pulse(u, 0.28, 0.3, 0.42, 0.44) * Math.max(0, sin(u * TAU * 18)), sigh = pulse(u, 0.64, 0.7, 0.72, 0.84), b = breath(u, 3), w = weight(u);
        stand(p);
        p.hips(0, -0.03, 0, 0, 0, 0);
        p.spine(2 + 6 * look - 1.4 * b + 5 * sigh, 0, 0);
        p.head(26 * look - 9 * sigh, -22 * look, 0);
        p.arm('L', { ...REST, wrist: [10 * look, 0, 0], shrug: 4 * look - 4 * sigh });
        p.reach('L', { at: [-0.03, -0.02, 0.3], elbow: [0.9, -0.7, 0], roll: -70, mix: look });
        p.arm('R', { raise: -70, swing: -8, elbow: 26, twist: -8, shrug: 2 - 5 * sigh });
        p.fingers('L', lerp(0.45, 0.8, look));
        p.foot('R', { x: -0.07, z: 0.03, yaw: 16, pitch: -16 * tap });
        shiftWith(p, w);
        lookWith(p, about(u));
      };
    })(),
  },

  CheckWatch: {
    label: 'Check watch',
    group: 'Basics',
    duration: 3,
    loop: false,
    fn: (() => {
      // the wrist is shot out of its cuff and brought up before the chest, turned over; the eyes are on it a moment
      // after it is there, the head has to be told twice, and it is let fall
      const up = curve([[0, 0], [0.16, -0.12], [0.55, 1.06], [0.72, 1], [2.05, 1], [2.3, 0.94], [3, 0]]);
      const look = curve([[0, 0], [0.3, 0], [0.72, 1], [1.2, 0.92], [1.45, 1], [2.0, 1], [2.45, 0], [3, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = up(t), c = clamp(v, 0, 1), k = look(t);
        p.hips(0.012 * c, -0.03, 0, 0, 0, 0);
        p.spine(2 + 5 * k, -3 * c, 0);
        p.head(24 * k + 3 * settle(t - 0.72, 2.4, 5), -20 * k, 0);
        p.arm('L', { ...REST, wrist: [10 * c + 6 * settle(t - 0.58, 3, 6), 0, 0], shrug: 5 * c - 4 * clamp(-v / 0.12, 0, 1) });
        p.reach('L', { at: [-0.03, -0.02 + 0.012 * settle(t - 0.58, 2.6, 5), 0.3], elbow: [0.9, -0.7, 0], roll: -70, mix: c });
        p.fingers('L', lerp(0.45, 0.8, c));
      };
    })(),
  },

  Stand: {
    label: 'Stand',
    group: 'Basics',
    duration: 9,
    loop: true,
    fn: (() => {
      const look = looks(9, [1.2, 16, 1], [3.6, 0, -2], [5.6, -14, 1], [8.0, 0, 0]), weight = shifts(9, [4.1, 0.4], [7.8, -0.1]);
      return (p: Pose, _t: number, u: number) => {
        const b = breath(u, 3), w = weight(u);
        // somebody in a crowd with nothing to do: feet under the hips, arms hanging, the breath, a look about and the weight eased from leg to leg
        p.hips(0, -0.012 - 0.002 * b, 0, 1, -2, 0);
        p.spine(1 - 1.6 * b, 2, 0);
        p.head(2 + 0.9 * b, 0, -1);
        p.arm('L', { raise: -79 - 0.6 * b, swing: 1 + 1.5 * w.k, elbow: 12 + b, twist: -4, shrug: 1.5 * b });
        p.arm('R', { raise: -80 - 0.6 * b, swing: 3 - 1.5 * w.k, elbow: 15 + b, twist: -6, shrug: 1.5 * b });
        p.fingers('both', 0.32);
        p.foot('L', { x: 0.035, z: 0.015, yaw: 13 });
        p.foot('R', { x: -0.035, z: -0.015, yaw: 10 });
        shiftWith(p, w);
        lookWith(p, look(u), 0.25, 0.05);
      };
    })(),
  },

  StandEasy: {
    label: 'Stand easy',
    group: 'Basics',
    duration: 9,
    loop: true,
    fn: (() => {
      const look = looks(9, [0.8, -17, 0], [3.2, 5, -5], [5.2, 15, 2], [7.6, -4, 0]), weight = shifts(9, [3.8, -0.3], [7.4, 0]);
      return (p: Pose, _t: number, u: number) => {
        const b = breath(u, 3), w = weight(u);
        // the weight settled on the left leg (Idle has it on the right), the right one loose out in front; the shoulders tip the other way
        p.hips(0.062, -0.028 - 0.002 * b, 0, 1, 5, 6.5);
        p.spine(2 - 1.6 * b, -4, -8);
        p.head(1 + 0.9 * b, -2, 2);
        p.arm('L', { raise: -77, swing: -3 + 1.5 * w.k, elbow: 12 + b, twist: -4, shrug: 1.7 * b });
        p.arm('R', { raise: -80, swing: 5 - 1.5 * w.k, elbow: 20 + b, twist: -2, shrug: 1.7 * b - 1 });
        p.fingers('both', 0.34);
        p.foot('L', { x: 0.03, z: -0.015, yaw: 10 });
        p.foot('R', { x: -0.085, z: 0.07, yaw: 24 });
        shiftWith(p, w);
        lookWith(p, look(u), 0.25);
      };
    })(),
  },

  HandsClasped: {
    label: 'Hands clasped',
    group: 'Basics',
    duration: 8,
    loop: true,
    fn: (() => {
      const look = looks(8, [1.0, 13, 0], [3.0, 0, -7], [4.6, -12, 2], [6.8, 0, 0]);
      return (p: Pose, _t: number, u: number) => {
        // waiting politely: one hand over the other, low in front, and once, when nobody looks, a rock forward over the toes and back over the heels
        const b = breath(u, 3), toes = pulse(u, 0.3, 0.37, 0.4, 0.47), heels = pulse(u, 0.43, 0.48, 0.5, 0.58), x = 0.012 * sin(u * TAU);
        p.hips(x, -0.012 + 0.003 * toes, 0.026 * toes - 0.02 * heels, 0.5 + 1.5 * heels, 0, 1.2 * sin(u * TAU));
        p.spine(1 - 1.5 * b - 2 * toes + 2 * heels, 0, -1.6 * sin(u * TAU));
        p.head(3 + 0.9 * b, 0, 0);
        p.arm('L', { ...REST, shrug: 2 + b, wrist: [10, 0, 0] });
        p.arm('R', { ...REST, shrug: 2 + b, wrist: [10, 0, 0] });
        p.reach('L', { at: [0.01, -0.03, 0.15], space: 'hips', elbow: [1, -0.5, -0.4], roll: -40 });
        p.reach('R', { at: [0.045, 0.0, 0.175], space: 'hips', elbow: [1, -0.5, -0.4], roll: -40 });
        p.fingers('L', 0.35).fingers('R', 0.7);
        p.foot('L', { x: 0.04, z: 0.01, yaw: 14 });
        p.foot('R', { x: -0.04, z: -0.01, yaw: 12 });
        lookWith(p, look(u), 0.2, 0);
      };
    })(),
  },

  AtEase: {
    label: 'At ease',
    group: 'Basics',
    duration: 8,
    loop: true,
    fn: (() => {
      const look = looks(8, [1.2, 17, 0], [3.6, 0, 1], [5.2, -17, 0], [7.2, 0, 0]);
      return (p: Pose, _t: number, u: number) => {
        // a sentry, a butler, an officer watching a drill: the feet apart, the chest up, one hand in the other behind the
        // back; the eyes go along the line and back, and once it rocks forward over its toes
        const b = breath(u, 3), toes = pulse(u, 0.34, 0.4, 0.43, 0.5), s = sin(u * TAU);
        p.hips(0.01 * s, -0.01 + 0.003 * toes, 0.024 * toes, -1, 0, s);
        p.spine(-2 - 1.5 * b, 0, -1.5 * s);
        p.head(-1 + 0.9 * b, 0, 0);
        behind(p, 0, b);
        p.foot('L', { x: 0.09, z: 0, yaw: 14 });
        p.foot('R', { x: -0.09, z: 0, yaw: 14 });
        lookWith(p, look(u), 0.18, 0);
      };
    })(),
  },

  Captive: {
    label: 'Captive',
    group: 'Basics',
    duration: 7,
    loop: true,
    fn: (() => {
      const look = looks(7, [0.7, -20, 12], [2.0, 0, 0], [4.6, 16, 5], [6.0, 0, 0]), weight = shifts(7, [1.0, 0.5], [4.4, -0.5]);
      return (p: Pose, _t: number, u: number) => {
        // the wrists tied behind the back: the shoulders drawn back by it and the head down; a look aside, a pull at the cord
        // and another with the whole back in it, and the weight let go onto the other foot
        const b = breath(u, 3), tug = pulse(u, 0.3, 0.33, 0.35, 0.41) + 0.8 * pulse(u, 0.41, 0.44, 0.46, 0.53);
        p.hips(0, -0.02 - 0.012 * tug, -0.004 + 0.01 * tug, 2, 0, 0);
        p.spine(5 - 1.6 * b - 5 * tug, -4 * tug, 0);
        p.head(15 + 1.4 * b + 5 * tug, 0, 0);
        behind(p, 1, b, tug);
        p.foot('L', { x: 0.06, z: 0.01, yaw: 12 });
        p.foot('R', { x: -0.06, z: -0.01, yaw: 12 });
        shiftWith(p, weight(u));
        lookWith(p, look(u), 0.2, 0);
      };
    })(),
  },

  Cuffed: {
    label: 'Cuffed',
    group: 'Basics',
    duration: 7,
    loop: true,
    with: [{ clip: 'Cuff', left: 0, ahead: 0.8, yaw: 180 }],
    fn: (() => {
      const look = looks(7, [0.9, 18, 9], [2.3, 0, 0], [4.8, -14, 4], [6.2, 0, 0]), weight = shifts(7, [1.2, -0.5], [4.6, 0.5]);
      return (p: Pose, _t: number, u: number) => {
        // the wrists locked together low in front, where they were held out to be: the shoulders let down and the head
        // with them, the weight on one foot and then the other, and now and then the hands pulled apart as far as the chain goes
        const b = breath(u, 3), tug = pulse(u, 0.34, 0.37, 0.4, 0.45) + 0.8 * pulse(u, 0.45, 0.48, 0.5, 0.57);
        p.hips(0, -0.02 - 0.006 * tug, -0.004, 1, 0, 0);
        p.spine(6 - 1.6 * b + 3 * tug, 0, 0);
        p.head(15 + 1.4 * b + 3 * tug, 0, 0);
        p.arm('L', { ...REST, shrug: 2 + b + 3 * tug, wrist: [8, 0, 0] });
        p.arm('R', { ...REST, shrug: 2 + b + 3 * tug, wrist: [8, 0, 0] });
        for (const side of ['L', 'R'] as const) p.reach(side, { at: [0.085 + 0.012 * tug, -0.02 + 0.004 * b + 0.015 * tug, 0.17 + 0.015 * tug], space: 'hips', elbow: [1, -0.5, -0.4], roll: -70 });
        p.fingers('both', 0.72);
        p.foot('L', { x: 0.06, z: 0.01, yaw: 12 });
        p.foot('R', { x: -0.06, z: -0.01, yaw: 12 });
        shiftWith(p, weight(u));
        lookWith(p, look(u), 0.2, 0);
      };
    })(),
  },

  Stretch: {
    label: 'Stretch',
    group: 'Basics',
    duration: 3.4,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.9, 1], [2.2, 1.04], [3.4, 0]]);
      const UP: ArmPose = { raise: 74, fwd: 6, elbow: 16, twist: 20, shrug: 14 };
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        // up on the toes, arms as high as they go, back arched
        p.hips(0, -0.03 + 0.07 * c, 0, -3 * v, 0, 0);
        p.spine(-14 * v, 0, 5 * sin(t * 2.2) * c);
        p.head(-16 * v, 0, 0);
        // one arm is a moment behind the other, up and down
        p.arm('L', mixArm(REST, UP, v));
        p.arm('R', mixArm(REST, { ...UP, raise: 70, elbow: 22 }, k(t - 0.09 * pulse(t, 0, 0.3, 3, 3.4))));
        p.fingers('both', lerp(0.45, 0.02, c));
        p.foot('L', { x: 0.06, z: 0.02, yaw: 18, pitch: 26 * c });
        p.foot('R', { x: -0.06, z: -0.02, yaw: 14, pitch: 26 * c });
      };
    })(),
  },

  SitFloorCross: {
    label: 'Sit cross-legged',
    group: 'Basics',
    duration: 8,
    loop: true,
    fn: (() => {
      const look = looks(8, [0.6, -18, 2], [2.8, 4, -10], [4.6, 20, 4], [6.8, -2, 0]), rock = shifts(8, [2.5, 1], [6.5, 0]);
      return (p: Pose, _t: number, u: number) => {
        const b = breath(u, 3), w = rock(u).k;
        // on the floor with the shins crossed before the seat, each foot on its edge under the other knee, and the knees out
        // and low; the back a little round, the forearms on the thighs and the hands hanging together before the ankles
        p.hips(0.004 * w, -0.895 - 0.002 * b, -0.1, -6, 0, 0);
        p.spine(17 - 1.8 * b + 3 * w, 0, 1.5 * w);
        p.head(-6 + 0.8 * b - 2 * w, 0, 2 - 4 * w);
        for (const side of SIDES) {
          p.arm(side, { ...REST, wrist: [16, 0, 0], shrug: 1 + b });
          p.reach(side, { at: [0.12, 0.13 + 0.002 * b, 0.31], space: 'hips', elbow: [1, -0.5, -0.4], roll: -56 });
        }
        p.fingers('both', 0.32);
        p.foot('L', { x: -0.25, y: 0.02, z: 0.38, pitch: 20, yaw: -50, free: 1, knee: 80 });
        p.foot('R', { x: 0.25, y: 0.02, z: 0.28, pitch: 20, yaw: -50, free: 1, knee: 80 });
        lookWith(p, look(u), 0.22, 0);
      };
    })(),
  },
  Meditate: {
    label: 'Meditate',
    group: 'Basics',
    duration: 6,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU * 2);
      // sitting back on the heels, hands on the thighs, breathing slowly
      p.hips(0, -0.8 - 0.004 * b, -0.1, 2, 0, 0);
      p.spine(-3 - 2 * b, 0, 0);
      p.head(6 + b, 0, 0);
      for (const side of SIDES) {
        p.arm(side, { ...REST, wrist: [-12, 0, 0], shrug: 1.5 * b });
        p.reach(side, { at: [0.11, 0.07, 0.25], space: 'hips', elbow: [0.6, -1, -0.3], roll: -80 });
      }
      p.fingers('both', 0.2);
      p.foot('L', { x: 0.02, y: 0.08, z: -0.37, pitch: 165, yaw: -4 });
      p.foot('R', { x: -0.02, y: 0.08, z: -0.37, pitch: 165, yaw: -4 });
    },
  },

  // ---- on foot --------------------------------------------------------------------


  TurnLeft: { label: 'Turn left', group: 'Move', duration: 0.8, loop: false, turn: 90, fn: turn(1, 0.8) },
  TurnRight: { label: 'Turn right', group: 'Move', duration: 0.8, loop: false, turn: -90, fn: turn(-1, 0.8) },

  // ---- over, under and through ---------------------------------------------------

  Land: {
    label: 'Land',
    group: 'Traverse',
    duration: 0.8,
    loop: false,
    fn: (() => {
      // the fall is still in the body when the feet touch: it goes on down, slower and slower, and a little back up before it stands
      const drop = curve([[0, 0], [0.08, -0.04], [0.16, -0.17], [0.26, -0.36], [0.38, -0.48], [0.48, -0.45], [0.8, -0.03]]);
      return (p: Pose, t: number) => {
        // from the falling pose: feet find the ground, the legs take it all the way down, and up
        const air = 1 - smoothstep(0, 0.1, t);
        const d = drop(t);
        const give = late(drop, 0.05)(t) / -0.45; // the arms and the head come down after the hips
        const deep = clamp((-d - 0.03) / 0.45, 0, 1);
        p.hips(0, d, -0.08 * deep, 30 * deep, 0, 0);
        p.spine(22 * deep - 10 * air, 0, 0);
        p.head(-18 * clamp(give, 0, 1) + 18 * air, 0, 0);
        const arm = mixArm(mixArm(REST, FALLING, air), { raise: -50, swing: 46, elbow: 40, twist: 0 }, clamp(give, 0, 1));
        p.arm('L', arm);
        p.arm('R', { ...arm, swing: (arm.swing ?? 0) - 6 * deep, elbow: (arm.elbow ?? 0) + 8 * deep });
        p.fingers('both', lerp(0.45, 0.1, Math.max(air, deep)));
        p.foot('L', { x: 0.1, y: 0.28 * air, z: 0.02, pitch: 42 * air, yaw: 14 });
        p.foot('R', { x: -0.1, y: 0.3 * air, z: -0.02, pitch: 42 * air, yaw: 14 });
      };
    })(),
  },

  Roll: {
    label: 'Roll',
    group: 'Traverse',
    duration: 1.1,
    loop: false,
    speed: 3.2,
    fn: (() => {
      const pitch = curve([[0, 0], [0.22, 50], [0.4, 140], [0.58, 250], [0.74, 325], [1.1, 360]]);
      // the middle of the ball: let fall, along the floor, and up off the feet
      const up = curve([[0, 1], [0.6, 1], [0.76, 0.68], [1.1, 0]]);
      const REACH: ArmPose = { raise: -60, swing: 76, elbow: 26, twist: 0 };
      const HUG: ArmPose = { raise: -55, swing: 62, elbow: 112, twist: 10 };
      return (p: Pose, t: number) => {
        // down onto the hands, over the shoulders in a ball, and out onto the feet
        const th = pitch(t);
        const tuck = smoothstep(0.16, 0.42, t) * (1 - smoothstep(0.7, 0.84, t));
        // the weight is forward of the hips as soon as the trunk folds, before the legs are drawn in
        const hips = turned(-0.72 * Math.min(clamp(t / 0.56, 0, 1) ** 2, up(t)), th, pulse(t, 0, 0.2, 0.74, 1));
        p.hips(0, hips.y, hips.z, th, 0, 0);
        p.spine(46 * tuck + 14 * (1 - tuck) * pulse(t, 0, 0.16, 0.82, 1.1), 0, 0);
        p.head(40 * late((x) => smoothstep(0.16, 0.34, x) * (1 - smoothstep(0.7, 0.84, x)), -0.04)(t), 0, 0);
        const arm = mixArm(REST, mixArm(REACH, HUG, tuck), pulse(t, 0, 0.16, 0.84, 1.1));
        p.arm('L', arm);
        p.arm('R', { ...arm, swing: (arm.swing ?? 0) - 8 * tuck, elbow: (arm.elbow ?? 0) - 10 * tuck });
        p.fingers('both', 0.6);
        // past the top the feet are counted from the turn they are coming up to, so they never go the long way round
        const round = t < 0.5 ? 0 : 360;
        for (const side of SIDES) {
          const s = side === 'L' ? 1 : -1;
          const ground = { x: s * 0.07, y: 0, z: s * 0.03, pitch: 0, yaw: 12 };
          const leg = legFrom(side, hips, { down: 0.55, fwd: 0.25, out: 0.07, pitch: 10 });
          p.foot(side, footMix(ground, { ...leg, pitch: leg.pitch - round }, tuck));
        }
      };
    })(),
  },

  Slide: {
    label: 'Slide',
    group: 'Traverse',
    duration: 1.3,
    loop: false,
    speed: 4,
    fn: (() => {
      const up = curve([[0, 1], [0.74, 1], [1.3, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        // let go of: the body drops as fast as it falls and no faster, and is on the ground a third of a second in
        const c = Math.min(clamp(t / 0.36, 0, 1) ** 2, up(t));
        // feet first under whatever is in the way: a leg out straight, a hand trailing on the floor
        p.hips(-0.03 * c, -0.03 - 0.8 * c, -0.1 * c, -46 * c, 10 * c, -6 * c);
        const bump = settle(t - 0.36, 3, 7);
        p.spine(20 * c + 6 * bump, -8 * c, 0);
        p.head(18 * c + 8 * settle(t - 0.4, 3, 7), 0, 0);
        p.arm('L', { ...REST, wrist: [-60 * c, 0, 0] });
        p.reach('L', { at: [0.3, 0.05, -0.42], space: 'world', elbow: [0.5, -0.3, -1], mix: c });
        p.arm('R', mixArm(REST, { raise: -10, fwd: 30, elbow: 40, twist: 30 }, c));
        p.fingers('L', lerp(0.45, 0.1, c));
        p.foot('L', { x: 0.05, z: 0.02 + 0.88 * c, y: 0.03 * c, pitch: -24 * c, yaw: 10 });
        p.foot('R', { x: -0.1, z: -0.02 + 0.3 * c, yaw: 24 });
      };
    })(),
  },

  Crawl: {
    label: 'Crawl',
    group: 'Traverse',
    duration: 1.6,
    loop: true,
    speed: 0.45,
    fn: (p, _t, u) => {
      const a = u * TAU;
      const s = sin(a);
      const c = cos(a);
      // flat on the belly, hauled along on the elbows: an arm goes forward as that side's leg pushes straight
      const hips = { y: -0.95, z: 0.3, pitch: 80 };
      p.hips(0.02 * s, hips.y, hips.z, hips.pitch, 7 * s, 0);
      p.spine(-22, -8 * s, 0);
      p.head(-48, 0, 0);
      for (const side of SIDES) {
        const g = side === 'L' ? 1 : -1;
        p.arm(side, { ...REST, wrist: [-30, 0, 0] });
        p.reach(side, { at: [0.2, 0.06 + 0.05 * Math.max(0, g * c), 0.95 + 0.16 * g * s], space: 'world', elbow: [1, 0, 0.5], roll: -80 });
        // the knee is drawn up out to the side, along the ground: the toes turn out and take the knee with them
        const drawn = smoothstep(0, 1, 0.5 - 0.5 * g * s);
        p.foot(side, legFrom(side, { ...hips, pitch: 86 }, { down: 1 - 0.2 * drawn, fwd: 0.02, out: 0.06 + 0.1 * drawn, pitch: 70, yaw: 150 * drawn }));
      }
      p.fingers('both', 0.5);
    },
  },

  Swim: {
    label: 'Swim',
    group: 'Traverse',
    duration: 1.4,
    loop: true,
    speed: 1.1,
    fn: (p, _t, u) => {
      const a = u * TAU;
      // front crawl: the arms go round like wheels half a turn apart, the body rolls to each pull, the legs flutter
      const hips = { y: -0.42 + 0.015 * sin(2 * a), z: 0, pitch: 80 };
      p.hips(0, hips.y, 0, hips.pitch, 0, 14 * sin(a));
      p.spine(-6, 0, 8 * sin(a));
      p.head(-44, 0, -10 * sin(a));
      for (const side of SIDES) {
        const g = side === 'L' ? 1 : -1;
        const w = (u + (g > 0 ? 0 : 0.5)) % 1; // 0: the hand goes in ahead; 0.5: it comes out at the hip
        const over = smoothstep(0.5, 0.62, w) * (1 - smoothstep(0.86, 1, w));
        p.arm(side, { raise: -84, swing: 180 - 360 * w, elbow: 12 + 74 * over, twist: 0, shrug: 10 * (1 - over) });
        p.foot(side, legFrom(side, hips, { down: 0.98, fwd: 0.08 * g * sin(3 * a), out: 0.02, pitch: 65 }));
      }
      p.fingers('both', 0.05);
    },
  },

  Tread: {
    label: 'Tread water',
    group: 'Traverse',
    duration: 1.6,
    loop: true,
    fn: (p, _t, u) => {
      const a = u * TAU, up = sin(2 * a), after = sin(2 * a - 0.8);
      // upright in the water: the hands press down and out and slice in again, the legs circling one after the other; the
      // body comes up with each press and sinks between them, and is turned a little by whichever leg kicks
      p.hips(0.02 * sin(a), 0.035 * up, 0.01 * after, 6 + 3 * after, 7 * cos(a), 4 * sin(a));
      p.spine(3 - 4 * after, -9 * cos(a - 0.3), -5 * sin(a - 0.2));
      p.head(-11 + 3 * after, 3 * cos(a), 2 * sin(a));
      for (const side of SIDES) {
        const by = side === 'L' ? 0 : 0.5, sc = sin(2 * a - by), flat = cos(2 * a - by);
        p.arm(side, { raise: -36 - 9 * flat, fwd: 30 * sc, swing: 20, elbow: 42 - 12 * sc, twist: -30 + 16 * flat, wrist: [-12 * flat, 0, 0], shrug: 3 - 3 * up });
      }
      p.fingers('both', 0.05);
      for (const side of SIDES) {
        const g = side === 'L' ? 1 : -1;
        const ph = a + (g > 0 ? 0 : Math.PI);
        p.foot(side, { x: g * (0.13 + 0.1 * cos(ph)), y: 0.21 + 0.12 * sin(ph), z: 0.02 + 0.13 * sin(ph - 0.7), pitch: 35 + 20 * cos(ph), yaw: 20 + 8 * cos(ph), free: 1 });
      }
    },
  },

  Hang: {
    label: 'Hang',
    group: 'Traverse',
    duration: 3,
    loop: true,
    fn: (() => {
      const look = looks(3, [0.4, 20, -4], [1.5, -18, 4], [2.6, 0, 0]);
      return (p: Pose, _t: number, u: number) => {
        // by the hands from a ledge (2.2 m up at 1.75 m tall), feet clear of the ground: the body swings under them like
        // the weight it is, the legs a little after the hips, and a knee drawn up as if there were a hold for it
        const a = u * TAU, sway = sin(a), legs1 = sin(a - 0.7), feet1 = sin(a - 1.2), side = sin(a + 0.8), knee = pulse(u, 0.42, 0.56, 0.66, 0.84);
        p.hips(0.03 * side, 0.3 - 0.006 * cos(2 * a), -0.04 + 0.05 * sway, 4 + 7 * legs1, 4 * side, 3 * side);
        p.spine(-4 - 4 * legs1, -3 * side, -3 * side);
        p.head(-20 - 2 * sway, 0, 0);
        for (const s of SIDES) {
          p.arm(s, { ...REST, shrug: 16 + (s === 'L' ? 3 : -3) * side });
          p.reach(s, { at: [0.2, 2.16, 0.1], space: 'world', elbow: [1, 0, 0.3], roll: -80 });
        }
        p.fingers('both', 0.9);
        p.foot('L', { x: 0.02 + 0.05 * side, y: 0.3 + 0.09 * knee, z: -0.02 + 0.09 * feet1 + 0.12 * knee, pitch: 38 + 8 * feet1 - 14 * knee, yaw: 8, free: 1 });
        p.foot('R', { x: -0.03 + 0.05 * side, y: 0.35 + 0.02 * feet1, z: -0.1 + 0.1 * feet1, pitch: 50 + 9 * feet1, yaw: 8, free: 1 });
        lookWith(p, look(u), 0.12, 0);
      };
    })(),
  },

  Mantle: {
    label: 'Climb up',
    group: 'Traverse',
    duration: 1.7,
    loop: false,
    ends: [0, 2.2, 0.32],
    fn: (() => {
      const TOP = 2.2 / 0.865; // the ledge, in leg lengths
      const hipY = curve([[0, 0.3], [0.22, 0.24], [0.68, 1.5], [0.95, 1.95], [1.3, 2.2], [1.7, TOP - 0.03]]);
      const hipZ = curve([[0, -0.04], [0.68, -0.08], [0.95, 0.1], [1.3, 0.3], [1.7, 0.37]]);
      const lean = curve([[0, 4], [0.68, 18], [0.95, 48], [1.3, 36], [1.7, 0]]);
      const ry = curve([[0, 0.36], [0.68, 1.4], [0.95, TOP], [1.7, TOP]]);
      const rz = curve([[0, -0.1], [0.68, -0.1], [0.82, -0.02], [0.95, 0.35], [1.7, 0.35]]);
      const ly = curve([[0, 0.3], [0.68, 1.45], [1.0, 1.85], [1.3, TOP], [1.7, TOP]]);
      const lz = curve([[0, -0.02], [1.0, -0.1], [1.3, 0.39], [1.7, 0.39]]);
      return (p: Pose, t: number) => {
        // from the hang: hauled up until the waist is at the edge, a knee over, and onto the feet on top
        const l = lean(t);
        p.hips(0, hipY(t), hipZ(t), l, 0, 0);
        p.spine(l * 0.3, 0, 0);
        p.head(-22 + 22 * smoothstep(0.5, 1.4, t) - l * 0.3, 0, 0);
        const over = smoothstep(0.42, 0.68, t); // hands go from hanging off the edge to pressing down on it
        const off = smoothstep(1.05, 1.3, t);
        for (const side of SIDES) {
          p.arm(side, { ...REST, shrug: 16 * (1 - off), wrist: [-60 * over * (1 - off), 0, 0] });
          p.reach(side, { at: mix3([0.2, 2.16, 0.1], [0.21, 2.23, 0.18], over), space: 'world', elbow: [1, 0, lerp(0.3, -0.6, over)], roll: -80, mix: 1 - off });
        }
        p.fingers('both', lerp(0.9, 0.45, Math.max(over * 0.6, off)));
        const upR = smoothstep(0.82, 0.95, t);
        const upL = smoothstep(1.18, 1.3, t);
        p.foot('R', { x: -0.03 - 0.03 * upR, y: ry(t), z: rz(t), pitch: 50 * (1 - upR), yaw: lerp(8, 14, upR), free: 1 - upR });
        p.foot('L', { x: 0.02 + 0.04 * upL, y: ly(t), z: lz(t), pitch: 38 * (1 - upL), yaw: lerp(8, 18, upL), free: 1 - upL });
      };
    })(),
  },

  ClimbUp: {
    label: 'Climb onto',
    group: 'Traverse',
    duration: 1.6,
    loop: false,
    ends: [0, 0.8, 0.42],
    fn: (() => {
      const TOP = 0.8 / 0.88; // something as high as a table, in leg lengths; its edge a foot's length ahead
      // both hands down on it, the knees given, and a push off both feet with the arms pressing: the feet are drawn up
      // under the body and set down on top, in a crouch, and it stands
      const hipY = track([[0, -0.03, 0], [0.28, -0.3, 0], [0.42, -0.2, 2.6], [0.86, TOP - 0.44, 0.6], [1.06, TOP - 0.4, 0], [1.6, TOP - 0.03, 0]]);
      const hipZ = curve([[0, 0], [0.3, 0.06], [0.84, 0.36], [1.6, 0.477]]);
      const lean = curve([[0, 0], [0.3, 36], [0.7, 50], [0.95, 44], [1.25, 24], [1.6, 0]]);
      const fy = curve([[0, 0], [0.42, 0], [0.6, TOP * 0.72], [0.74, TOP + 0.06], [0.84, TOP], [1.6, TOP]]);
      const fz = curve([[0, 0], [0.42, 0], [0.6, 0.1], [0.74, 0.4], [0.84, 0.47], [1.6, 0.477]]);
      return (p: Pose, t: number) => {
        const l = lean(t);
        p.hips(0, hipY(t), hipZ(t), l * 0.62, 0, 0);
        p.spine(l * 0.38, 0, 0);
        p.head(-l * 0.55 + 10 * pulse(t, 0, 0.2, 0.3, 0.6), 0, 0);
        // the hands are on it before the knees give, press as the body comes up over them, and leave as it stands
        const on = smoothstep(0.08, 0.3, t), off = smoothstep(0.95, 1.25, t);
        for (const side of SIDES) {
          p.arm(side, mixArm(REST, { ...REST, wrist: [-55, 0, 0], shrug: 10 }, on * (1 - off)));
          p.reach(side, { at: [0.24, 0.83, 0.42], space: 'world', elbow: [1, 0.2, -0.6], roll: -80, mix: on * (1 - off) });
        }
        p.fingers('both', lerp(0.4, 0.15, on * (1 - off)));
        // the left a moment after the right
        const up = (d: number) => pulse(t - d, 0.42, 0.56, 0.72, 0.84);
        p.foot('R', { x: -0.07, y: fy(t), z: fz(t), pitch: 40 * up(0) + 24 * pulse(t, 0.3, 0.42, 0.43, 0.5), yaw: 12 });
        p.foot('L', { x: 0.07, y: fy(t - 0.03), z: fz(t - 0.03), pitch: 40 * up(0.03) + 24 * pulse(t, 0.3, 0.42, 0.43, 0.5), yaw: 12 });
      };
    })(),
  },

  Vault: {
    label: 'Vault',
    group: 'Traverse',
    duration: 1,
    loop: false,
    speed: 3.2,
    fn: (() => {
      const k = curve([[0, 0], [0.32, 1], [0.58, 1], [0.86, 0], [1, 0]]);
      const UP = 0.14, DOWN = 0.84; // off the ground, and back on it
      return (p: Pose, t: number) => {
        stand(p);
        const v = clamp(k(t), 0, 1);
        const dip = pulse(t, 0, 0.1, 0.11, 0.34);
        const land = pulse(t, DOWN - 0.02, DOWN + 0.07, DOWN + 0.08, 1);
        // how high the body is: thrown up off the legs and the hand, over, and down again as a thrown thing comes down
        const h = flight(t, UP, DOWN, 0, 0) / flight((UP + DOWN) / 2, UP, DOWN, 0, 0);
        // the legs are swung up after the hips and let fall ahead of them
        const legs = (d: number) => Math.min(smoothstep(UP, UP + 0.3, t - d), 1 - clamp((t - d - 0.5) / (DOWN - 0.5), 0, 1) ** 2);
        const air = smoothstep(UP - 0.03, UP + 0.1, t) * (1 - smoothstep(DOWN - 0.12, DOWN, t));
        // a hand on top of something waist-high and both legs swung over to the side of it
        p.hips(-0.1 * v, -0.03 - 0.12 * dip - 0.13 * land + 0.3 * h, 0, 14 * v + 10 * dip + 12 * land, 24 * v, -26 * v);
        p.spine(10 * v + 8 * land, -10 * v, 8 * v);
        p.head(-6 * v, -14 * v, 10 * v);
        p.arm('L', { ...REST, wrist: [-70 * v, 0, 0], shrug: 8 * v });
        p.reach('L', { at: [0.24, 0.97, 0.22], space: 'world', elbow: [1, -0.2, -0.4], roll: -80, mix: v });
        p.arm('R', mixArm(REST, { raise: 6, fwd: 20, elbow: 44, twist: 20 }, late(k, 0.04)(t)));
        p.fingers('both', lerp(0.45, 0.15, v));
        // the trailing leg comes over a moment after the leading one
        const hl = legs(0), hr = legs(0.02);
        p.foot('L', { x: 0.06 - 0.34 * v, y: 1.12 * hl, z: 0.02 + 0.2 * v, pitch: 30 * air, yaw: 18, free: air });
        p.foot('R', { x: -0.06 - 0.5 * v, y: 1.2 * hr, z: -0.02 + 0.05 * v, pitch: 30 * air, yaw: 14, free: air });
      };
    })(),
  },

  Flip: {
    label: 'Flip',
    group: 'Traverse',
    duration: 1.6,
    loop: false,
    fn: (() => {
      const OFF = 0.5, ON = 1.06; // off the ground and back on it: how high it goes follows from that
      const pre = curve([[0, -0.03], [0.34, -0.42], [OFF, 0.04], [0.6, 0.33]]);
      const post = curve([[0.96, 0.3], [ON, -0.04], [1.24, -0.42], [1.6, -0.03]]);
      const th = curve([[0, 0], [0.34, 24], [0.5, 20], [0.6, 62], [0.78, 190], [0.96, 322], [ON, 362], [1.2, 372], [1.6, 360]]);
      const swing = curve([[0, -5], [0.34, -64], [0.56, 140], [0.76, 60], [0.94, 60], [1.1, 20], [1.6, -5]]);
      const elbow = curve([[0, 30], [0.34, 30], [0.56, 20], [0.76, 105], [0.94, 100], [1.1, 50], [1.6, 30]]);
      const toe = curve([[0, 0], [0.4, 0], [0.49, 50], [0.57, 0], [1.6, 0]]);
      return (p: Pose, t: number) => {
        // a forward somersault off both feet: crouch, throw the arms up, ball up at the top, open out to land
        const a = th(t);
        const air = smoothstep(OFF, OFF + 0.1, t) * (1 - smoothstep(ON - 0.14, ON - 0.02, t));
        const hips = turned((t < OFF ? pre(t) : t < ON ? flight(t, OFF, ON, 0.04, -0.04, 1.06) : post(t)), a, air);
        p.hips(0, hips.y, hips.z, a, 0, 0);
        p.spine(18 * pulse(t, 0, 0.34, 0.38, 0.6) + 46 * air + 16 * pulse(t, ON - 0.02, 1.22, 1.26, 1.6), 0, 0);
        p.head(30 * air + 10 * pulse(t, 0.4, 0.5, 0.52, 0.6), 0, 0);
        p.arm('L', { raise: -62, swing: swing(t), elbow: elbow(t), twist: 6 });
        p.arm('R', { raise: -62, swing: swing(t - 0.02), elbow: elbow(t - 0.02) - 6 * air, twist: 6 });
        p.fingers('both', 0.7);
        const round = t < 0.78 ? 0 : 360;
        for (const side of SIDES) {
          const s = side === 'L' ? 1 : -1;
          const ground = { x: s * 0.07, y: 0, z: 0, pitch: toe(t), yaw: 12 };
          const leg = legFrom(side, hips, { down: 0.5, fwd: 0.28, out: 0.07, pitch: 15 });
          p.foot(side, footMix(ground, { ...leg, pitch: leg.pitch - round }, air));
        }
      };
    })(),
  },

  Fly: {
    label: 'Fly',
    group: 'Traverse',
    duration: 2,
    loop: true,
    speed: 6,
    fn: (p, _t, u) => {
      const a = u * TAU, bank = sin(a), after = sin(a - 0.6), last = sin(a - 1.1);
      // flat out through the air behind one fist, a knee bent, riding the gusts: it banks a little to one side and the
      // other, the chest first and the legs last, and the free arm trims it
      const hips = { y: 0.2 + 0.05 * sin(a + 0.8), z: 0, pitch: 76 + 3 * sin(a + 1.6) };
      p.hips(0.05 * after, hips.y, 0, hips.pitch, 0, 7 * after);
      p.spine(-10 - 2 * sin(a + 1.6), 5 * bank, 4 * bank);
      p.head(-58, -5 * bank, -7 * after);
      p.arm('R', { raise: 80 + 2 * bank, fwd: 6, elbow: 4 + 3 * (1 + after), twist: 0, shrug: 12 });
      p.arm('L', { raise: -74 + 8 * bank, swing: -12 - 3 * after, elbow: 20 + 5 * last, twist: -8, wrist: [8 * last, 0, 0] });
      p.fingers('both', 1);
      p.foot('L', legFrom('L', hips, { down: 0.99, fwd: 0.02 + 0.03 * last, out: 0.02 + 0.02 * last, pitch: 70 }));
      p.foot('R', legFrom('R', hips, { down: 0.86 + 0.03 * after, fwd: 0.16 + 0.02 * last, out: 0.03 - 0.02 * last, pitch: 70 }));
    },
  },
};
