import { lively } from './living';
import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import { ArmPose, curve, Pose } from './pose';
import { ClipDef } from './gait';
import { flight, GRAVITY, late, LEG, settle } from './weight';
import { guard, GUARD_L, GUARD_R, hopOver, mix3, mixArm, pulse, REST, stand, swung, V3 } from './story';
import { unit } from './chores';
import { mixPose } from './handle';

/**
 * The rest of a fight: blades (cut, thrust, two-handed smash, parry), more
 * of the fists and feet, being put on the floor and getting off it, and
 * weapons that work at a distance: pistol, rifle and two more ways to spell.
 */

const sin = Math.sin;
const cos = Math.cos;
const SIDES = ['L', 'R'] as const;

/** Behind a shield: the guard's stance, the shield before the chest on a bent arm, its bar upright in the lead fist and the forearm along its back, and the weapon low beside it. `up` (0..1) throws the shield up and tips it back, against a blow from above. */
export function shielded(p: Pose, up = 0, go?: { L: V3; R: V3 }): void {
  const l = go?.L ?? [0, 0, 0], r = go?.R ?? [0, 0, 0];
  // the forearm across the body behind the board, the back of the hand to the front
  p.reach('L', { at: [l[0], l[1] + 0.24 * up, 0.37 + l[2] + 0.02 * up], space: 'body', point: 'grip', along: [-0.1, 1, -0.5 * up], elbow: [0.7, -1 + 0.2 * up, -0.5] });
  p.grip('L', { up: [0.1, 1, -0.5 * up], fwd: [0.15, 0.5 * up, 1] });
  p.reach('R', { at: [0.22 + r[0], -0.2 + r[1], 0.04 + r[2]], space: 'body', point: 'grip', elbow: [0.5, -1, -0.4] });
  p.grip('R', { up: [-0.1, 0.4, 1] });
}

/**
 * A path through [time, value, speed] keys: where `curve` eases into every key, this goes through each at the speed
 * given (per second), so the hips can leave the ground and meet it again at the speed a `flight` has there.
 */
export function track(keys: [number, number, number][]): (t: number) => number {
  return (t: number) => {
    if (t <= keys[0][0]) return keys[0][1];
    const n = keys.length - 1;
    if (t >= keys[n][0]) return keys[n][1];
    let i = 0;
    while (i < n - 1 && t >= keys[i + 1][0]) i++;
    const [t0, v0, m0] = keys[i], [t1, v1, m1] = keys[i + 1];
    const h = t1 - t0, k = (t - t0) / h, k2 = k * k, k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * v0 + (k3 - 2 * k2 + k) * h * m0 + (-2 * k3 + 3 * k2) * v1 + (k3 - k2) * h * m1;
  };
}

/** A point on the curve from a to c that bends towards b. */
const arc = (a: V3, b: V3, c: V3, k: number): V3 => mix3(mix3(a, b, k), mix3(b, c, k), k);

const LAID: ArmPose = { raise: -46, swing: -14, elbow: 22, twist: 34 };
const LAID_R: ArmPose = { ...LAID, raise: -58, elbow: 52 };

/** Two hands on a pistol at arm's length. `kick` 0..1 is the recoil. */
export function pistol(p: Pose, b: number, kick: number): void {
  p.hips(0, -0.09, -0.01 * kick, 5 - 3 * kick, 0, 0);
  p.spine(6 - 5 * kick + 0.6 * b, 0, 0);
  p.head(4, 0, 0);
  p.arm('L', { ...REST, shrug: 8 + 4 * kick, wrist: [-20 * kick, 0, 0] });
  p.arm('R', { ...REST, shrug: 8 + 4 * kick, wrist: [-20 * kick, 0, 0] });
  const lift = 0.07 * kick + 0.004 * b;
  p.reach('R', { at: [0.025, 0.2 + lift, 0.6 - 0.07 * kick], space: 'body', elbow: [0.5, -1, 0] });
  // the other hand beside it, not in it: its palm against the side of the grip, its fingers round the front of the first hand's
  p.reach('L', { at: [0.04, 0.168 + lift, 0.595 - 0.07 * kick], space: 'body', elbow: [0.5, -1, 0], roll: 4 });
  p.fingers('R', 0.9, 0.5).fingers('L', 0.62);
  p.grip('R', { fwd: [0, 0.3 * kick, 1], up: [0, 1, 0], lead: 'fwd' }); // level and straight ahead, the muzzle thrown up by the shot
  p.foot('L', { x: 0.1, z: 0.06, yaw: 8 });
  p.foot('R', { x: -0.1, z: -0.06, yaw: 14 });
}

/**
 * A long gun in the shoulder: turned side-on behind it, cheek down on the
 * stock. `kick` is the recoil, `low` brings it down out of the shoulder, and
 * `grab` sends the forward hand to the belt for a magazine.
 */
function rifle(p: Pose, b: number, kick: number, low = 0, grab = 0): void {
  p.hips(0, -0.1, -0.035 * kick, 6 - 4 * kick, -32, 0);
  p.spine(8 - 6 * kick + 0.5 * b, -6 - 5 * kick, 0);
  p.head(8 + 14 * low, 34 - 10 * low, -8 * (1 - low));
  p.arm('L', { ...REST, shrug: 4 });
  p.arm('R', { ...REST, shrug: 8 + 4 * kick });
  p.reach('R', { at: [0.13, 0.05 - 0.1 * low + 0.02 * kick, 0.17 - 0.05 * kick + 0.04 * low], space: 'body', elbow: [1, -0.5, -0.2] });
  const fore: V3 = [-0.15, 0.07 + 0.05 * kick, 0.55 - 0.05 * kick];
  p.reach('L', { at: mix3(mix3(fore, [-0.1, -0.04, 0.2], low), [0.2, -0.3, 0.02], grab), space: 'body', elbow: [0.6, -1, 0], roll: 80 * (1 - grab) });
  p.fingers('R', 0.9, 0.5).fingers('L', lerp(0.7, 0.95, grab));
  p.grip('R', { fwd: 'other', free: [0.45, 0.55, 0.7], freed: low, up: [0, 1, 0], lead: 'fwd' }); // the barrel lies in the forward hand; out of the shoulder it is carried muzzle up
  p.foot('L', { x: 0.06, z: 0.2, yaw: 0 });
  p.foot('R', { x: -0.08, z: -0.22, yaw: 50, pitch: 10 });
}

/**
 * `rifle` on one knee: the right knee down and the body sat back over that heel, the left foot ahead, the long gun in
 * the shoulder and level. Steadier and a smaller mark than standing; `kick` rocks the trunk back, not the legs.
 */
function kneelRifle(p: Pose, b: number, kick: number): void {
  p.hips(-0.01, -0.515 - 0.003 * b, -0.012 * kick, 5 - 3 * kick, -20, 0);
  p.spine(9 - 5 * kick + 0.5 * b, -12 - 4 * kick, 0);
  p.head(8, 30, -8);
  p.arm('L', { ...REST, shrug: 4 });
  p.arm('R', { ...REST, shrug: 8 + 4 * kick });
  p.reach('R', { at: [0.13, 0.05 + 0.02 * kick, 0.17 - 0.05 * kick], space: 'body', elbow: [1, -0.5, -0.2] });
  p.reach('L', { at: [-0.15, 0.07 + 0.05 * kick, 0.55 - 0.05 * kick], space: 'body', elbow: [0.6, -1, 0], roll: 80 });
  p.fingers('R', 0.9, 0.5).fingers('L', 0.7);
  p.grip('R', { fwd: 'other', up: [0, 1, 0], lead: 'fwd' });
  p.foot('L', { x: 0.02, z: 0.47, yaw: 6 });
  p.foot('R', { x: -0.02, z: -0.65, pitch: 75, yaw: 4 });
}

/**
 * `rifle` lying down: flat on the front behind the gun, the legs apart and the feet laid back, the chest up on both
 * elbows and the butt in the shoulder. The steadiest a long gun is held, and the least there is to see; only the breath
 * moves, and `kick` goes into the shoulder and lifts the muzzle.
 */
function proneRifle(p: Pose, b: number, kick: number): void {
  p.hips(0.02, -0.935, 0.45 - 0.006 * kick, 85, 5, 0);
  p.spine(-27 - 0.6 * b - 1.5 * kick, -4 - 2 * kick, 0);
  p.head(-46 - 3 * kick, 10, -6);
  p.arm('L', { ...REST, shrug: 6 });
  p.arm('R', { ...REST, shrug: 10 + 5 * kick });
  p.reach('R', { at: [0.11, 0.002 * b + 0.006 * kick, 0.3 - 0.025 * kick], space: 'body', elbow: [1, -1, -0.3] });
  p.reach('L', { at: [-0.12, 0.005 + 0.002 * b + 0.028 * kick, 0.66 - 0.025 * kick], space: 'body', elbow: [0.5, -1, -0.1], roll: 80 });
  p.fingers('R', 0.9, 0.5).fingers('L', 0.7);
  p.grip('R', { fwd: 'other', up: [0, 1, 0], lead: 'fwd' });
  p.foot('L', { x: 0.2, z: -0.56, y: 0.03, pitch: 132, yaw: 14, free: 1 });
  p.foot('R', { x: -0.16, z: -0.58, y: 0.03, pitch: 132, yaw: 10, free: 1 });
}

/** Down from the standing aim to the lying one in 1.6 s (`t` in seconds); run backwards it is the way up again. */
const dropProne = (() => {
  // half way: caught on the forward hand, the body a low plank on that hand and the toes, the gun held clear of the dirt
  const plank = (p: Pose): void => {
    p.hips(0.02, -0.6, 0.3, 64, 0, 0);
    p.spine(-8, -4, 0);
    p.head(-34, 10, 0);
    p.arm('L', { ...REST, shrug: 8 });
    p.arm('R', { ...REST, shrug: 8 });
    p.reach('L', { at: [0.2, 0.04, 0.98], space: 'world', elbow: [0.9, 0.1, -0.5] });
    p.reach('R', { at: [0.15, 0.0, 0.26], space: 'body', elbow: [1, -0.6, -0.4] });
    p.fingers('R', 0.9, 0.5).fingers('L', 0.1);
    p.grip('R', { fwd: [0, 0.25, 1], up: [0, 1, 0], lead: 'fwd' });
  };
  return (p: Pose, t: number): void => {
    // the gun comes out of the aim as the knees give; the left hand goes down ahead and takes the weight, the feet
    // are shot back one after the other, and the body is let down behind the gun, the hand coming back to the fore-end
    const down = smoothstep(0.08, 0.72, t), lie = smoothstep(0.78, 1.5, t);
    rifle(p, 0, 0, smoothstep(0, 0.3, t) * 0.6);
    mixPose(p, plank, down);
    mixPose(p, (q) => proneRifle(q, 0, 0), lie);
    const kR = smoothstep(0.22, 0.56, t), kL = smoothstep(0.44, 0.76, t), laid = smoothstep(0.95, 1.5, t);
    p.foot('L', { x: lerp(0.06, 0.2, smoothstep(0.75, 1.3, t)), z: lerp(0.2, -0.56, kL), y: hopOver(kL, 0.05) + 0.03 * laid, pitch: lerp(lerp(0, 72, smoothstep(0.22, 0.6, t)), 132, laid), yaw: lerp(0, 14, kL), free: laid });
    p.foot('R', { x: lerp(-0.08, -0.16, kR), z: lerp(-0.22, -0.58, kR), y: hopOver(kR, 0.05) + 0.03 * laid, pitch: lerp(lerp(10, 72, smoothstep(0.1, 0.5, t)), 132, laid), yaw: lerp(50, 10, kR), free: laid });
  };
})();

export const COMBAT: Record<string, ClipDef> = {
  // ---- blades --------------------------------------------------------------------

  Slash: {
    label: 'Slash',
    group: 'Fight',
    duration: 0.9,
    loop: false,
    fn: (() => {
      const A: V3 = [0.44, 0.22, -0.06];
      const B: V3 = [0.2, 0.14, 0.75];
      const C: V3 = [-0.42, -0.02, 0.4];
      // the hips go first, the chest after them, the hand last; each goes a little past and is held there by the weight of the blade
      const turn = curve([[0, 0], [0.2, -30], [0.27, -31], [0.42, 30], [0.52, 38], [0.64, 33], [0.9, 0]]);
      const chest = curve([[0, 0], [0.22, -32], [0.31, -35], [0.45, 30], [0.56, 41], [0.66, 36], [0.9, 0]]);
      const drive = curve([[0, 0], [0.2, -0.35], [0.45, 1], [0.56, 1.05], [0.66, 0.95], [0.9, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        // taken back to the right, then cut flat across at chest height with a step into it
        const e = pulse(t, 0, 0.2, 0.62, 0.9);
        const s = smoothstep(0.32, 0.5, t), h = turn(t), y = chest(t), d = drive(t), on = clamp(d, 0, 1), back = clamp(-d / 0.35, 0, 1);
        p.hips(-0.03 * back, -0.03 - 0.05 * e - 0.055 * on, 0.155 * d, 4 * e + 7 * on, h, 0);
        p.spine(3 * e + 8 * on, y, 5 * on - 4 * back);
        p.head(-4 * on, -(h + y) * 0.8, 0);
        p.arm('R', { ...REST, shrug: 6 * e });
        p.reach('R', { at: arc(A, B, C, s), space: 'body', elbow: [0.6, -1, -0.2], roll: lerp(30, -50, s), mix: e });
        // the other arm is held out ahead for the balance, and thrown back as the cut goes over
        p.arm('L', mixArm(mixArm(REST, { raise: -44, swing: 26, elbow: 58, twist: 0 }, back), { raise: -40, swing: -46, elbow: 52, twist: 0 }, on));
        p.fingers('R', lerp(0.45, 1, e));
        // the blade trails the hand into the cut and is whipped round ahead of it at the end
        p.grip('R', swung(arc([-0.5, 0.6, -0.6], [-0.7, 0, 1.4], [0.85, -0.05, 0.5], s), [0, 1, 0], e));
        const step = smoothstep(0.24, 0.42, t) * (1 - smoothstep(0.66, 0.86, t));
        p.foot('L', { x: 0.06, z: 0.02 + 0.42 * step, y: hopOver((t - 0.24) / 0.18, 0.06) + hopOver((t - 0.66) / 0.2, 0.05), yaw: 8, pitch: -10 * pulse(t, 0.33, 0.38, 0.41, 0.46) });
        p.foot('R', { x: -0.07, z: -0.02, yaw: 14 + 24 * e, pitch: 42 * on });
      };
    })(),
  },

  Stab: {
    label: 'Stab',
    group: 'Fight',
    duration: 0.9,
    loop: false,
    fn: (() => {
      // the body goes first and takes a quarter of a second over it; the arm is thrown out of the turn at the end, and stops a little past
      const lean = curve([[0, 0], [0.18, -0.3], [0.44, 1.03], [0.54, 1], [0.66, 0.92], [0.9, 0]]);
      const go = curve([[0, 0], [0.24, -0.3], [0.39, 1.08], [0.47, 1], [0.66, 0.9], [0.9, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        // the point drawn back to the hip and driven out on a long step with the same side
        const e = pulse(t, 0, 0.16, 0.68, 0.9);
        const v = lean(t);
        const b = clamp(v, 0, 1);
        const th = clamp(go(t), 0, 1.08);
        p.hips(0, -0.03 - 0.05 * e - 0.1 * b, 0.16 * b, 10 * b, 38 * b - 10 * clamp(-v, 0, 1), 0);
        p.spine(4 * e, 14 * b, 0);
        p.head(0, -48 * b, 0);
        p.arm('R', { ...REST, shrug: 6 * th });
        p.reach('R', { at: mix3([0.2, -0.1, -0.02], [0.04, 0.08, 0.84], th), space: 'body', elbow: [0.6, -1, -0.3], roll: -30 * th, mix: e });
        p.arm('L', mixArm(REST, { raise: -52, swing: -46, elbow: 24, twist: 0 }, clamp(lean(t - 0.04), 0, 1)));
        p.fingers('R', lerp(0.45, 1, e));
        p.grip('R', { up: [0.06, 0.03, 1], fwd: [0, -1, 0], mix: e }); // the point at the target from the draw to the end of the thrust
        const step = smoothstep(0.18, 0.36, t) * (1 - smoothstep(0.66, 0.86, t));
        p.foot('R', { x: -0.06, z: -0.02 + 0.44 * step, y: hopOver((t - 0.18) / 0.18, 0.06) + hopOver((t - 0.66) / 0.2, 0.05), yaw: 4 });
        p.foot('L', { x: 0.07, z: 0.02, yaw: 18 + 30 * b, pitch: 12 * b });
      };
    })(),
  },

  Lunge: {
    label: 'Lunge',
    group: 'Fight',
    duration: 1.4,
    loop: false,
    fn: (() => {
      // a fencer's lunge: the arm begins to straighten at the target, then the rear leg drives the body out on a long step
      // of the lead foot and the point arrives with all of it, the rear arm thrown back for balance; held at full reach for
      // a moment, and recovered
      const arm = curve([[0, 0], [0.14, -0.15], [0.36, 0.55], [0.5, 1.04], [0.58, 1], [0.94, 0.95], [1.4, 0]]);
      const lean = curve([[0, 0], [0.18, -0.15], [0.52, 1.03], [0.62, 1], [0.9, 0.94], [1.4, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const e = pulse(t, 0, 0.14, 1.1, 1.4), th = clamp(arm(t), 0, 1.04), v = lean(t), b = clamp(v, 0, 1);
        p.hips(0, -0.03 - 0.04 * e - 0.12 * b, 0.24 * b, 8 * b, 44 * b - 8 * clamp(-v, 0, 1), 0);
        p.spine(3 * e + 4 * b, 12 * b, 0);
        p.head(-4 * b, -52 * b, 0);
        p.arm('R', { ...REST, shrug: 6 * th });
        p.reach('R', { at: mix3([0.2, -0.06, 0.1], [0.02, 0.12, 0.92], th), space: 'body', elbow: [0.6, -1, -0.3], roll: -30 * th, mix: e });
        p.arm('L', mixArm(REST, { raise: -38, swing: -62, elbow: 12, twist: 0 }, clamp(lean(t - 0.04), 0, 1)));
        p.fingers('R', lerp(0.45, 1, e));
        p.grip('R', { up: [0.04, 0.02, 1], fwd: [0, -1, 0], mix: e }); // the point at the target all the way out
        const step = smoothstep(0.22, 0.5, t) * (1 - smoothstep(1, 1.26, t));
        p.foot('R', { x: -0.06, z: -0.02 + 0.66 * step, y: hopOver((t - 0.22) / 0.28, 0.07) + hopOver((t - 1) / 0.26, 0.05), yaw: 4 });
        p.foot('L', { x: 0.07, z: 0.02, yaw: 18 + 50 * b });
      };
    })(),
  },

  Smash: {
    label: 'Smash',
    group: 'Fight',
    duration: 1.7,
    loop: false,
    fn: (() => {
      // +1: both hands high behind the head; -1: driven into the ground in front
      const up = curve([[0, 0], [0.45, 1], [0.62, 1.05], [0.78, 0.6], [0.98, -1.06], [1.08, -1], [1.34, -0.9], [1.7, 0]]);
      // a dip to load the legs, a short hop as the weapon goes up (a fifth of a second is all of 5 cm), and the whole weight let fall after the blow
      const OFF = 0.5, ON = 0.7;
      const v = (0.5 * GRAVITY * (ON - OFF)) / LEG;
      const rise = track([[0, -0.03, 0], [0.3, -0.1, 0], [OFF, 0.03, v]]);
      const drop = track([[ON, 0.03, -v], [1.14, -0.37, 0], [1.34, -0.35, 0], [1.7, -0.03, 0]]);
      const hipY = (t: number) => (t < OFF ? rise(t) : t < ON ? flight(t, OFF, ON, 0.03, 0.03) : drop(t));
      const MID: V3 = [0.08, -0.1, 0.25];
      const HIGH: V3 = [0.06, 0.5, -0.02];
      const LOW: V3 = [0.05, -0.1, 0.52];
      return (p: Pose, t: number) => {
        const w = up(t);
        const hi = clamp(w, 0, 1);
        const lo = clamp(-w, 0, 1);
        const hop = Math.max(0, hipY(t) - 0.03);
        const toes = pulse(t, 0.36, OFF, ON, ON + 0.07);
        // the heaviest blow there is: off the ground on the way up, everything behind it on the way down
        // the trunk folds after the arms, with the knees: it is still coming down when the head of the thing is in the ground
        const fold = smoothstep(0.76, 1.14, t) * (1 - smoothstep(1.32, 1.7, t));
        p.hips(0, hipY(t), 0.06 * fold, -8 * hi + 34 * fold, 0, 0);
        p.spine(-16 * hi + 30 * fold, 0, 0);
        p.head(10 * hi - 24 * smoothstep(0.8, 1.2, t) * (1 - smoothstep(1.36, 1.7, t)), 0, 0);
        const at = w >= 0 ? mix3(MID, HIGH, hi) : mix3(MID, LOW, lo);
        const mix = pulse(t, 0, 0.15, 1.35, 1.7);
        // its head hangs down the back at the top and is buried in the ground ahead at the bottom
        const D = unit(w >= 0 ? mix3([0, 1, 0.6], [0, 0.1, -1], hi) : mix3([0, 1, 0.6], mix3([0, -0.62, 0.78], [0, -0.3, 0.95], smoothstep(0.92, 1.14, t)), lo));
        // (the left fist a fist's breadth down the haft from the right, whichever way that is)
        for (const side of SIDES) {
          p.arm(side, { ...REST, shrug: 12 * hi });
          const l = side === 'L' ? 0.095 : 0, x0 = 0.02 + 0.6 * (at[0] - 0.05);
          p.reach(side, { at: [side === 'L' ? -x0 : x0, at[1] - l * D[1], at[2] - l * D[2]], point: 'grip', elbow: [lerp(side === 'R' ? 1 : 0.5, 1, hi), lerp(side === 'R' ? -0.6 : -1, 0.2, hi), lerp(side === 'R' ? -0.4 : 0, 0.3, hi)], mix });
        }
        p.fingers('both', lerp(0.45, 1, mix));
        p.grip('R', swung(D, [1, 0, 0], mix));
        p.foot('L', { x: 0.1, z: 0.08, y: hop, yaw: 14, pitch: 34 * toes + 10 * fold });
        p.foot('R', { x: -0.1, z: -0.06, y: hop, yaw: 22, pitch: 30 * toes + 26 * fold });
      };
    })(),
  },

  GreatSlash: {
    label: 'Great slash',
    group: 'Fight',
    duration: 1.6,
    loop: false,
    fn: (() => {
      // a long blade in both fists: wound up over the right shoulder with the trunk turned after it, then mown round
      // level at the height of the chest, the hips first and the blade last, over a step; it goes on round to the left
      // and comes back to the middle. Where the upper fist is from the chest (to the left, up, ahead) and where the blade points
      const KEYS: [number, V3, V3][] = [
        [0, [-0.04, -0.14, 0.3], [0.1, 0.9, 0.42]],
        [0.2, [-0.1, -0.08, 0.3], [-0.1, 0.9, 0.3]],
        [0.46, [-0.27, 0.1, 0.14], [-0.5, 0.5, -0.7]],
        [0.56, [-0.27, 0.08, 0.16], [-0.62, 0.36, -0.7]],
        [0.66, [-0.14, 0.0, 0.4], [-0.86, 0.06, 0.5]],
        [0.73, [0.06, -0.03, 0.46], [-0.1, 0.0, 1]],
        [0.82, [0.2, -0.04, 0.38], [0.66, 0.02, 0.75]],
        [0.96, [0.24, -0.05, 0.32], [0.84, 0.08, 0.5]],
        [1.25, [0.06, -0.12, 0.3], [0.4, 0.7, 0.5]],
        [1.6, [-0.04, -0.14, 0.3], [0.1, 0.9, 0.42]],
      ];
      const path = (i: 1 | 2) => [0, 1, 2].map((k) => curve(KEYS.map((key) => [key[0], key[i][k]] as [number, number])));
      const hilt = path(1), blade = path(2);
      const yaw = curve([[0, 0], [0.2, -8], [0.46, -34], [0.56, -36], [0.73, 16], [0.84, 38], [0.98, 42], [1.3, 12], [1.6, 0]]);
      const lunge = curve([[0, 0], [0.3, -0.05], [0.5, -0.07], [0.74, 0.13], [0.98, 0.14], [1.6, 0]]);
      const step = curve([[0, 0.03], [0.5, 0.03], [0.68, 0.36], [1.12, 0.36], [1.5, 0.03], [1.6, 0.03]]);
      const lift = curve([[0, 0], [0.5, 0], [0.59, 0.07], [0.68, 0], [1.12, 0], [1.3, 0.05], [1.5, 0], [1.6, 0]]);
      // (one even line for the height of the hips: down into the wind-up, lower through the cut, up again)
      const sink = curve([[0, -0.03], [0.5, -0.08], [0.8, -0.115], [1.05, -0.1], [1.6, -0.03]]);
      return (p: Pose, t: number) => {
        const yw = yaw(t), hyw = yaw(t + 0.045), lg = lunge(t), k = clamp(lg / 0.14, 0, 1), back = clamp(-lg / 0.07, 0, 1);
        const mix = pulse(t, 0, 0.15, 1.3, 1.6);
        p.hips(0, sink(t), lg, 4 + 4 * k, hyw * 0.5, -0.04 * hyw);
        p.spine(4 + 5 * k, yw * 0.7, -0.08 * yw);
        p.head(-2, -(hyw * 0.5 + yw * 0.7) * 0.75, 0);
        const D = unit([blade[0](t), blade[1](t), blade[2](t)]), H: V3 = [hilt[0](t), hilt[1](t), hilt[2](t)];
        // the right fist under the cross, the left a fist's breadth down the grip
        p.arm('R', { ...REST, shrug: 8 * back });
        p.reach('R', { at: [-H[0], H[1], H[2]], point: 'grip', elbow: [1, lerp(-0.7, 0.1, back), lerp(-0.2, -0.5, back)], mix });
        p.arm('L', { ...REST, shrug: 4 * back });
        p.reach('L', { at: [H[0] - 0.115 * D[0], H[1] - 0.115 * D[1], H[2] - 0.115 * D[2]], point: 'grip', elbow: [0.9, -0.8, -0.1], mix });
        p.fingers('both', lerp(0.45, 1, mix));
        // the edge leads: the knuckles go the way the blade is going, round the body
        p.grip('R', swung(D, [0, 1, 0], mix));
        p.grip('L', swung(D, [0, 1, 0], mix));
        p.foot('L', { x: 0.1, z: step(t), y: lift(t), yaw: 10 });
        p.foot('R', { x: -0.1, z: -0.05 - 0.1 * back, yaw: 26, pitch: 30 * k });
      };
    })(),
  },

  Parry: {
    label: 'Parry',
    group: 'Fight',
    duration: 0.7,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.14, 1.1], [0.24, 1], [0.4, 0.9], [0.7, 0]]);
      return (p: Pose, t: number) => {
        const v = k(t);
        const c = clamp(v, 0, 1);
        guard(p, 0, 0);
        // from the guard: the lead forearm swept up and across to knock the blow wide, the body going with it
        p.hips(0, -0.1 - 0.03 * c, -0.06 * c, 6 - 6 * c, -28 - 22 * v, 0);
        p.spine(10 - 8 * c, -10 - 22 * v, 6 * c);
        p.head(4, 34 + 36 * c, 0);
        p.reach('L', { at: mix3(GUARD_L, [0.06, 0.4, 0.4], c), space: 'body', elbow: mix3([0.3, -1, 0], [1, -0.2, 0.2], c), roll: -70 * c });
        p.reach('R', { at: mix3(GUARD_R, [0.2, -0.02, 0.1], c), space: 'body', elbow: mix3([0.4, -1, 0], [0.6, -1, -0.4], c) });
      };
    })(),
  },

  ShieldGuard: {
    label: 'Guard behind a shield',
    group: 'Fight',
    duration: 2.4,
    loop: true,
    body: 0,
    fn: (p, _t, u) => {
      guard(p, 0, 0);
      shielded(p, 0, lively(p, u, 0.9));
    },
  },

  ShieldBlock: {
    label: 'Block with a shield',
    group: 'Fight',
    duration: 0.9,
    loop: false,
    fn: (() => {
      // from the guard: the shield thrown up and tipped back to take a blow from above, the knees giving under it
      const k = curve([[0, 0], [0.14, 1.08], [0.24, 1], [0.48, 0.92], [0.9, 0]]);
      const sink = curve([[0, 0], [0.13, 0.35], [0.25, 1], [0.36, 0.78], [0.5, 0.84], [0.9, 0]]);
      return (p: Pose, t: number) => {
        const c = clamp(k(t), 0, 1.08), d = sink(t);
        guard(p, 0, 0);
        shielded(p, c);
        p.hips(0, -0.1 - 0.085 * d, -0.075 * d, 6 + 4 * d, -28 - 6 * d, 0);
        p.spine(10 + 9 * d, -10 - 6 * c, 5 * d);
        p.head(4 + 9 * c + 5 * d, 34 + 5 * d, -4 * d);
        // the front foot is driven back off its toes and the back one down onto its heel
        p.foot('L', { x: 0.04, z: 0.22, yaw: 0, pitch: -9 * pulse(t, 0.12, 0.2, 0.3, 0.46) });
        p.foot('R', { x: -0.06, z: -0.24, yaw: 50, pitch: 16 * (1 - clamp(d, 0, 1)) });
      };
    })(),
  },

  ShieldBash: {
    label: 'Bash with a shield',
    group: 'Fight',
    duration: 1,
    loop: false,
    fn: (() => {
      // from the guard: the shield drawn in to the shoulder, then driven out flat on a step of the lead foot with the
      // whole body behind it, and brought back
      const go = curve([[0, 0], [0.2, -0.45], [0.27, -0.36], [0.4, 1.06], [0.49, 1], [0.64, 0.88], [1, 0]]);
      // (the weight sets out before the arm does)
      const body = curve([[0, 0], [0.16, -0.4], [0.42, 1.03], [0.52, 1], [0.66, 0.9], [1, 0]]);
      return (p: Pose, t: number) => {
        const w = go(t), v = body(t), b = clamp(v, 0, 1.06), back = clamp(-v, 0, 1);
        guard(p, 0, 0);
        shielded(p);
        p.hips(0, -0.1 - 0.06 * pulse(t, 0.02, 0.26, 0.6, 1), 0.185 * v, 6 + 10 * b, -28 - 14 * b + 16 * back, 0);
        p.spine(10 + 9 * b + 5 * back, -10 - 14 * b + 18 * back, -4 * b);
        p.head(4 - 8 * b, 34 + 24 * b - 30 * back, 3 * b);
        p.reach('L', { at: [0, 0.02, 0.37 + (w > 0 ? 0.3 : 0.12) * w], space: 'body', point: 'grip', along: [-0.1, 1, 0], elbow: [0.7, -1, -0.5] });
        p.grip('L', { up: [0.1, 1, 0], fwd: [0.15, 0, 1] });
        const step = smoothstep(0.22, 0.38, t) * (1 - smoothstep(0.66, 0.86, t));
        p.foot('L', { x: 0.04, z: 0.22 + 0.27 * step, y: hopOver((t - 0.22) / 0.16, 0.05) + hopOver((t - 0.66) / 0.2, 0.04), yaw: 0 });
        p.foot('R', { x: -0.06, z: -0.24, yaw: 50 - 14 * b, pitch: 16 + 26 * b });
      };
    })(),
  },

  SpearThrust: {
    label: 'Thrust a spear',
    group: 'Fight',
    duration: 1.1,
    loop: false,
    fn: (() => {
      // both hands on the shaft, the rear one a third of the way up it and the lead one up to half a metre nearer the point:
      // drawn back along its own line, then the hips go in on a step of the lead foot and the arms after them
      const lean = curve([[0, 0], [0.22, -0.35], [0.5, 1.03], [0.6, 1], [0.76, 0.9], [1.1, 0]]);
      const go = curve([[0, 0], [0.28, -0.4], [0.47, 1.06], [0.55, 1], [0.76, 0.88], [1.1, 0]]);
      const APART = 0.46;
      return (p: Pose, t: number) => {
        guard(p, 0, 0);
        const v = lean(t), b = clamp(v, 0, 1), back = clamp(-v, 0, 1), th = go(t);
        p.hips(0, -0.1 - 0.075 * pulse(t, 0.05, 0.42, 0.7, 1.1), 0.23 * b - 0.075 * back, 6 + 9 * b, -28 - 12 * back + 14 * b, 0);
        p.spine(10 + 7 * b - 3 * back, -10 - 14 * back + 20 * b, 0);
        p.head(4 - 7 * b, 34 + 14 * back - 22 * b, 0);
        // the shaft: level, its point a little in towards the middle; the rear fist by the hip, the lead one on its line
        const dir = unit([0.14, 0.05, 1]);
        const rear: V3 = [-0.16, -0.2 + 0.03 * th, -0.26 + 0.3 * th];
        const d = APART - 0.09 * clamp(th, 0, 1); // the shaft runs out through the lead hand as it goes
        const lead: V3 = [rear[0] + dir[0] * d, rear[1] + dir[1] * d, rear[2] + dir[2] * d];
        p.arm('R', { ...REST, shrug: 5 });
        p.arm('L', { ...REST, shrug: 5 });
        p.reach('R', { at: [-rear[0], rear[1], rear[2]], space: 'body', point: 'grip', along: [-dir[0], dir[1], dir[2]], elbow: [0.6, -0.6, -0.6] });
        p.reach('L', { at: lead, space: 'body', point: 'grip', along: dir, elbow: [0.4, -1, -0.4] });
        p.grip('R', { up: dir, fwd: [0, -1, 0] });
        p.fingers('both', 1);
        const step = smoothstep(0.24, 0.44, t) * (1 - smoothstep(0.78, 1, t));
        p.foot('L', { x: 0.04, z: 0.22 + 0.33 * step, y: hopOver((t - 0.24) / 0.2, 0.06) + hopOver((t - 0.78) / 0.22, 0.05), yaw: 0 });
        p.foot('R', { x: -0.06, z: -0.24, yaw: 50 - 12 * b, pitch: 16 + 24 * b });
      };
    })(),
  },

  SpearGuard: {
    label: 'Guard with a spear',
    group: 'Fight',
    duration: 2,
    loop: true,
    body: 0,
    fn: (p, _t, u) => {
      // the stance the thrust starts from, held: light on the feet, the point kept on the other's chest and wandering
      // a little as the weight rocks between the feet
      const b = sin(u * TAU * 2), s = sin(u * TAU);
      guard(p, 0, 0);
      const go = lively(p, u, 0.9).R;
      const dir = unit([0.14 + 0.02 * s, 0.1 + 0.025 * b, 1]);
      const rear: V3 = [-0.16 - go[0], -0.2 + go[1], -0.24 + go[2]], d = 0.46;
      p.arm('R', { ...REST, shrug: 5 });
      p.arm('L', { ...REST, shrug: 5 });
      p.reach('R', { at: [-rear[0], rear[1], rear[2]], space: 'body', point: 'grip', along: [-dir[0], dir[1], dir[2]], elbow: [0.6, -0.6, -0.6] });
      p.reach('L', { at: [rear[0] + dir[0] * d, rear[1] + dir[1] * d, rear[2] + dir[2] * d], space: 'body', point: 'grip', along: dir, elbow: [0.4, -1, -0.4] });
      p.grip('R', { up: dir, fwd: [0, -1, 0] });
      p.fingers('both', 1);
    },
  },

  StaffStrike: {
    label: 'Strike with a staff',
    group: 'Fight',
    duration: 1.2,
    loop: false,
    fn: (() => {
      // a staff in both fists, the rear one a third of the way up it: its top is carried up and back over the rear
      // shoulder, then the lead hand throws it forward and down as the rear one pulls in to the hip, over a step, and
      // the top comes down on a head. Where the rear fist is from the body (to the left, up, ahead) and where the staff points
      const KEYS: [number, V3, V3][] = [
        [0, [-0.16, -0.2, -0.1], [0.14, 0.4, 1]],
        [0.16, [-0.15, -0.18, -0.08], [0.12, 0.7, 0.8]],
        [0.34, [-0.13, -0.2, -0.05], [0.1, 0.9, 0.3]],
        [0.42, [-0.13, -0.2, -0.04], [0.1, 0.9, 0.38]],
        [0.56, [-0.14, -0.17, 0.03], [0.1, 0.33, 1]],
        [0.64, [-0.14, -0.18, 0.03], [0.1, 0.28, 1]],
        [0.8, [-0.15, -0.19, 0.0], [0.1, 0.36, 1]],
        [1.2, [-0.16, -0.2, -0.1], [0.14, 0.4, 1]],
      ];
      const path = (i: 1 | 2) => [0, 1, 2].map((k) => curve(KEYS.map((key) => [key[0], key[i][k]] as [number, number])));
      const fist = path(1), shaft = path(2);
      const lean = curve([[0, 0], [0.3, -0.4], [0.55, 1.03], [0.65, 1], [0.82, 0.9], [1.2, 0]]);
      const APART = 0.46;
      return (p: Pose, t: number) => {
        guard(p, 0, 0);
        const v = lean(t), b = clamp(v, 0, 1), back = clamp(-v, 0, 1);
        p.hips(0, -0.1 - 0.075 * pulse(t, 0.26, 0.58, 0.8, 1.2), 0.19 * b - 0.075 * back, 6 + 9 * b - 4 * back, -28 - 13 * back + 16 * b, 0);
        p.spine(10 + 11 * b - 11 * back, -10 - 16 * back + 20 * b, 0);
        p.head(4 - 8 * b, 34 + 17 * back - 24 * b, 0);
        const up = pulse(t, 0.1, 0.3, 0.44, 0.58); // the lead elbow out while the staff is up
        const dir = unit([shaft[0](t), shaft[1](t), shaft[2](t)]), rear: V3 = [fist[0](t), fist[1](t), fist[2](t)];
        const lead: V3 = [rear[0] + dir[0] * APART, rear[1] + dir[1] * APART, rear[2] + dir[2] * APART];
        p.arm('R', { ...REST, shrug: 5 + 6 * back });
        p.arm('L', { ...REST, shrug: 5 + 8 * back });
        p.reach('R', { at: [-rear[0], rear[1], rear[2]], space: 'body', point: 'grip', along: [-dir[0], dir[1], dir[2]], elbow: [0.6, -0.6, -0.6] });
        p.reach('L', { at: lead, space: 'body', point: 'grip', along: dir, elbow: [lerp(0.5, 0.9, up), lerp(-1, -0.5, up), -0.4] });
        p.grip('R', swung(dir, [1, 0, 0], 1));
        p.fingers('both', 1);
        const step = smoothstep(0.32, 0.52, t) * (1 - smoothstep(0.86, 1.1, t));
        p.foot('L', { x: 0.04, z: 0.22 + 0.29 * step, y: hopOver((t - 0.32) / 0.2, 0.06) + hopOver((t - 0.86) / 0.24, 0.05), yaw: 0 });
        p.foot('R', { x: -0.06, z: -0.24, yaw: 50 - 12 * b, pitch: 16 + 24 * b });
      };
    })(),
  },

  // ---- fists and feet ------------------------------------------------------------

  Uppercut: {
    label: 'Uppercut',
    group: 'Fight',
    duration: 0.95,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.26, -0.5], [0.42, 1.1], [0.52, 1], [0.66, 0.9], [0.95, 0]]);
      // the legs: let down no faster than a body sinks, driven up hard, and what stops the rise at the top is only its own weight
      const hipY = track([[0, -0.1, 0], [0.26, -0.22, 0], [0.29, -0.22, 0], [0.43, -0.11, 1.33], [0.55, -0.03, 0], [0.95, -0.1, 0]]);
      return (p: Pose, t: number) => {
        const v = k(t);
        const dip = clamp(-v * 2, 0, 1);
        const up = clamp(v, 0, 1);
        guard(p, 0, 0);
        // down on the back leg to load it, then the rear fist driven straight up through the chin with the legs
        const hy = -28 - 10 * dip + 44 * up;
        const sy = -10 + 26 * up;
        p.hips(0, hipY(t), 0.06 * up, 6 + 12 * dip - 8 * up, hy, 0);
        p.spine(10 + 10 * dip - 14 * up, sy, 0);
        p.head(4 - 8 * up, -(hy + sy) * 0.9, 0);
        p.reach('R', { at: mix3(mix3(GUARD_R, [0.14, -0.22, 0.16], dip), [0.02, 0.44, 0.36], up), space: 'body', elbow: [0.4, -1, 0], roll: 80 * up });
        p.foot('R', { x: -0.06, z: -0.24, yaw: 50 - 24 * up, pitch: 16 + 26 * up });
      };
    })(),
  },

  Roundhouse: {
    label: 'Roundhouse',
    group: 'Fight',
    duration: 1.1,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.3, 1], [0.7, 1], [1.1, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const c = clamp(k(t), 0, 1);
        const s = smoothstep(0.34, 0.56, t);
        const out = pulse(t, 0.36, 0.5, 0.58, 0.74);
        // turned over on the standing foot, and the other leg swung round flat at head height
        // the weight is on the standing foot a moment before the other leaves the ground, and stays there until it is back
        const over = Math.max(c, clamp(k(t + 0.09), 0, 1), clamp(k(t - 0.09), 0, 1));
        p.hips(0.08 * over, -0.03 - 0.03 * c, 0, -4 * c, 62 * c, -26 * c - 12 * out);
        p.spine(0, -20 * c, 10 * c - 8 * out);
        p.head(0, -40 * c, 14 * c);
        p.arm('L', mixArm(REST, { raise: -40, swing: 26, elbow: 100, twist: 30 }, c));
        p.arm('R', mixArm(REST, { raise: -30, swing: -34 + 20 * s, elbow: 60, twist: 0 }, c));
        p.fingers('both', lerp(0.45, 1, c));
        const th = lerp(95, -25, s) * DEG; // where the foot is, round from straight ahead towards the right
        const ext = lerp(0.42, 0.98, out);
        p.foot('R', { x: lerp(-0.06, -ext * sin(th), c), z: lerp(-0.02, ext * cos(th), c), y: lerp(0.8, 1.22, out) * c, pitch: 20 * c, yaw: lerp(14, 60 * (th / DEG / 95), c), free: c });
        p.foot('L', { x: 0.06, z: 0.02, yaw: 18 + 60 * c, pitch: 14 * c });
      };
    })(),
  },

  // ---- taking it -----------------------------------------------------------------

  Knockdown: {
    label: 'Knockdown',
    group: 'Fight',
    duration: 1.25,
    loop: false,
    holds: true,
    fn: (() => {
      const OFF = 0.1, ON = 0.72;
      const fall = curve([[0, 0], [0.14, 0.1], [0.5, 0.66], [ON + 0.02, 1], [1.25, 1]]);
      const FLUNG: ArmPose = { raise: 10, swing: 40, elbow: 30, twist: 30 };
      return (p: Pose, t: number) => {
        // taken off the feet by the blow and dumped flat on the back: once the feet are gone the hips fall as a stone does, and the
        // arms, the heels and the head come down after them
        const k = clamp(fall(t), 0, 1);
        const air = pulse(t, OFF - 0.04, 0.34, ON - 0.14, ON + 0.1);
        const lie = smoothstep(0.4, 1, k);
        const hit = settle(t - ON, 3, 9);
        p.hips(0, flight(t, OFF, ON, -0.03, -1, 0.66), -0.5 * k, -88 * Math.pow(k, 1.2) + 12 * air * (1 - k), 0, 0);
        p.spine(18 * air * (1 - lie) + 5 * hit, 0, 0);
        p.head(22 * air * (1 - lie) + 14 * hit, 28 * smoothstep(ON, ON + 0.35, t), 0);
        const down = smoothstep(ON - 0.06, ON + 0.26, t);
        p.arm('L', mixArm(mixArm(REST, FLUNG, clamp(air * 1.5, 0, 1)), LAID, down));
        p.arm('R', mixArm(mixArm(REST, FLUNG, clamp(air * 1.5, 0, 1)), LAID_R, down));
        p.fingers('both', 0.3);
        p.foot('L', { x: lerp(0.06, 0.1, lie), z: lerp(0.02, 0.66, lie), y: 0.24 * air, pitch: lerp(0, -70, lie), yaw: lerp(18, 34, lie) });
        p.foot('R', { x: lerp(-0.06, -0.13, lie), z: lerp(-0.02, 0.5, lie), y: 0.2 * air, pitch: lerp(0, -46, lie), yaw: lerp(14, 42, lie) });
      };
    })(),
  },

  GetUp: {
    label: 'Get up',
    group: 'Fight',
    duration: 1.7,
    loop: false,
    fn: (p, t) => {
      // from flat on the back (where Knockdown and Die leave it): sit up, feet drawn in, rock forward over them, stand
      const sit = smoothstep(0, 0.55, t);
      const rock = smoothstep(0.5, 0.95, t);
      const rise = smoothstep(0.95, 1.6, t);
      p.hips(0, -1.0 + 0.03 * sit + 0.42 * rock + 0.52 * rise, -0.5 + 0.02 * sit + 0.48 * rock, -88 + 68 * sit + 58 * rock - 38 * rise, 0, 0);
      p.spine(20 * sit * (1 - rise), 0, 0);
      p.head(10 * sit * (1 - rise), 28 * (1 - sit), 0);
      const up = smoothstep(0.2, 0.7, t);
      const push = pulse(t, 0.08, 0.3, 0.6, 0.8);
      p.arm('L', { ...mixArm(LAID, REST, up), wrist: [-60 * push, 0, 0] });
      p.arm('R', { ...mixArm(LAID_R, REST, up), wrist: [-60 * push, 0, 0] });
      for (const side of SIDES) p.reach(side, { at: [0.3, 0.04, -0.52], space: 'world', elbow: [0.5, -0.3, -1], mix: push });
      p.fingers('both', lerp(0.3, 0.45, up));
      const draw = smoothstep(0.05, 0.5, t);
      const flat = smoothstep(0.05, 0.35, t);
      p.foot('L', { x: lerp(0.1, 0.06, draw), z: lerp(0.66, 0.02, draw), pitch: lerp(-70, 0, flat), yaw: lerp(34, 18, draw) });
      p.foot('R', { x: lerp(-0.13, -0.06, draw), z: lerp(0.5, -0.02, draw), pitch: lerp(-46, 0, flat), yaw: lerp(42, 14, draw) });
    },
  },

  GetUpFront: {
    label: 'Get up, from the front',
    group: 'Fight',
    duration: 1.9,
    loop: false,
    fn: (() => {
      // from flat on the front, the toes where the feet will stand and the body laid out ahead of them (hips a leg's length
      // ahead of the spot, head beyond): pressed up on the hands, pushed back over the heels into a squat, and up
      const hipY = track([[0, -0.94, 0], [0.5, -0.88, 0.3], [1.1, -0.52, 0.2], [1.9, -0.03, 0]]);
      const hipZ = track([[0, 1.0, 0], [0.5, 0.93, -0.5], [1.1, 0.06, -0.4], [1.9, 0, 0]]);
      const lean = curve([[0, 86], [0.5, 62], [0.85, 58], [1.15, 44], [1.9, 2]]);
      return (p: Pose, t: number) => {
        const press = smoothstep(0.05, 0.5, t), back = smoothstep(0.5, 1.1, t), rise = smoothstep(1.1, 1.85, t);
        p.hips(0, hipY(t), hipZ(t), lean(t), 0, 0);
        // the chest comes off the floor first and the back hollows; it rounds again as the weight goes back over the feet
        p.spine(-26 * press * (1 - back) + 14 * back * (1 - rise), 0, 0);
        p.head(-30 * (1 - 0.4 * press) * (1 - rise) + 16 * late((x: number) => smoothstep(0.5, 1.1, x) * (1 - smoothstep(1.1, 1.85, x)), 0.05)(t), 24 * (1 - press), 0);
        // the hands flat by the shoulders, the arms straightening under the chest; they leave the floor as the hips pass back over the knees
        const off = smoothstep(0.85, 1.2, t);
        const HANDS: ArmPose = { raise: -20, swing: 60, elbow: 110, twist: 20 };
        p.arm('L', { ...mixArm(HANDS, REST, off), wrist: [-50 * (1 - off), 0, 0] });
        p.arm('R', { ...mixArm(HANDS, REST, off), wrist: [-50 * (1 - off), 0, 0] });
        for (const side of SIDES) p.reach(side, { at: [0.24, 0.03, 1.22], space: 'world', elbow: [0.9, 0.2, -0.5], mix: 1 - off });
        p.fingers('both', lerp(0.08, 0.4, off));
        // on the toes all the while, the heels coming down as the body stands
        const flat = smoothstep(0.9, 1.5, t);
        p.foot('L', { x: 0.07, z: 0.02, pitch: lerp(84, 0, flat), yaw: lerp(4, 16, flat) });
        p.foot('R', { x: -0.07, z: -0.02, pitch: lerp(84, 0, flat), yaw: lerp(4, 14, flat) });
      };
    })(),
  },

  Stunned: {
    label: 'Stunned',
    group: 'Fight',
    duration: 2,
    loop: true,
    fn: (p, _t, u) => {
      const a = u * TAU;
      // seeing stars: the body going round in a slow circle over weak knees, the head a beat behind it
      p.hips(0.04 * sin(a), -0.09, 0.03 * cos(a), 4 + 4 * cos(a), 0, 5 * sin(a));
      p.spine(8 + 6 * cos(a), 0, -8 * sin(a));
      p.head(14 + 8 * cos(a + 0.8), 10 * sin(2 * a), 16 * sin(a + 0.8));
      p.arm('L', { raise: -76 + 4 * sin(a), swing: 6 * cos(a), elbow: 14, twist: -10, shrug: -4 });
      p.arm('R', { raise: -76 - 4 * sin(a), swing: 6 * cos(a + 1), elbow: 14, twist: -10, shrug: -4 });
      p.fingers('both', 0.3);
      p.foot('L', { x: 0.1, z: 0.03, yaw: 14 });
      p.foot('R', { x: -0.1, z: -0.03, yaw: 10 });
    },
  },

  // ---- at a distance -------------------------------------------------------------

  AimPistol: {
    label: 'Aim pistol',
    group: 'Ranged',
    duration: 3,
    loop: true,
    fn: (p, _t, u) => pistol(p, sin(u * TAU * 2), 0),
  },

  FirePistol: {
    label: 'Fire pistol',
    group: 'Ranged',
    duration: 0.45,
    loop: false,
    fn: (() => {
      const kick = curve([[0, 0], [0.05, 1], [0.16, 0.5], [0.45, 0]]);
      return (p: Pose, t: number) => pistol(p, 0, kick(t));
    })(),
  },

  AimRifle: {
    label: 'Aim rifle',
    group: 'Ranged',
    duration: 3,
    loop: true,
    fn: (p, _t, u) => rifle(p, sin(u * TAU * 2), 0),
  },

  AimKneel: {
    label: 'Aim rifle, kneeling',
    group: 'Ranged',
    duration: 3,
    loop: true,
    fn: (p, _t, u) => kneelRifle(p, sin(u * TAU * 2), 0),
  },

  FireKneel: {
    label: 'Fire rifle, kneeling',
    group: 'Ranged',
    duration: 0.3,
    loop: true,
    fn: (() => {
      // one round a loop, as `FireRifle`: the knee and the foot stay where they are and the trunk takes the kick
      const kick = curve([[0, 0], [0.15, 1], [0.5, 0.3], [0.8, 0]], true);
      return (p: Pose, _t: number, u: number) => kneelRifle(p, 0, kick(u));
    })(),
  },

  AimProne: {
    label: 'Aim rifle, lying',
    group: 'Ranged',
    duration: 4,
    loop: true,
    fn: (p, _t, u) => proneRifle(p, sin(u * TAU * 2), 0),
  },

  DropProne: {
    label: 'Drop prone, with a rifle',
    group: 'Ranged',
    duration: 1.6,
    loop: false,
    fn: dropProne,
  },

  RiseProne: {
    label: 'Up from prone, with a rifle',
    group: 'Ranged',
    duration: 1.9,
    loop: false,
    fn: (() => {
      // the same way back, slower where the body is pushed up off the ground: hand down, knees under, feet under, and up into the aim
      const back = curve([[0, 1.6], [0.25, 1.45], [0.8, 0.85], [1.45, 0.25], [1.9, 0]]);
      return (p: Pose, t: number) => dropProne(p, back(t));
    })(),
  },

  FireProne: {
    label: 'Fire rifle, lying',
    group: 'Ranged',
    duration: 0.3,
    loop: true,
    fn: (() => {
      // one round a loop, as `FireRifle`: the ground holds the body, so the kick goes into the shoulder and lifts the muzzle
      const kick = curve([[0, 0], [0.15, 1], [0.5, 0.3], [0.8, 0]], true);
      return (p: Pose, _t: number, u: number) => proneRifle(p, 0, kick(u));
    })(),
  },

  FireRifle: {
    label: 'Fire rifle',
    group: 'Ranged',
    duration: 0.3,
    loop: true,
    fn: (() => {
      // one round a loop, so it can be held for a burst
      const kick = curve([[0, 0], [0.15, 1], [0.5, 0.3], [0.8, 0]], true);
      return (p: Pose, _t: number, u: number) => rifle(p, 0, kick(u));
    })(),
  },

  Rack: {
    label: 'Rack a pump gun',
    group: 'Ranged',
    duration: 0.75,
    loop: false,
    fn: (() => {
      // without leaving the aim: the forward hand hauls the slide back a hand's breadth along the barrel and slams it
      // home, and the gun and the shoulder take the jolt of each end
      const back = curve([[0, 0], [0.1, 0], [0.25, 1.05], [0.31, 1], [0.46, -0.08], [0.54, 0], [0.75, 0]]);
      return (p: Pose, t: number) => {
        const k = back(t), jolt = pulse(t, 0.17, 0.25, 0.29, 0.4) - 0.7 * pulse(t, 0.38, 0.46, 0.5, 0.64);
        rifle(p, 0, 0.14 * jolt);
        p.reach('L', { at: [-0.15 + 0.005 * k, 0.07 - 0.005 * k + 0.007 * jolt, 0.55 - 0.095 * k - 0.007 * jolt], space: 'body', elbow: [0.6, -1, 0], roll: 80 });
      };
    })(),
  },

  Reload: {
    label: 'Reload',
    group: 'Ranged',
    duration: 1.8,
    loop: false,
    fn: (p, t) => {
      // out of the shoulder, a hand to the belt for the magazine, up into the weapon, and back on aim
      rifle(p, 0, 0, pulse(t, 0, 0.3, 1.4, 1.8), pulse(t, 0.2, 0.45, 0.6, 0.85));
    },
  },

  ReloadPistol: {
    label: 'Reload a pistol',
    group: 'Ranged',
    duration: 1.7,
    loop: false,
    fn: (() => {
      // off the aim and back before the chest with the muzzle up, the eyes down on it; the other hand to the belt for a
      // magazine (or a cell), up under the grip with it and home with the heel of the hand; and out on aim again
      const AIM: V3 = [0.04, 0.168, 0.595], BELT: V3 = [0.2, -0.3, 0.02], UNDER: V3 = [-0.075, -0.02, 0.27];
      return (p: Pose, t: number) => {
        const d = pulse(t, 0.1, 0.34, 1.2, 1.55), g = pulse(t, 0.02, 0.42, 0.58, 0.85), u = pulse(t, 0.6, 0.9, 1.2, 1.55);
        const slap = pulse(t, 0.88, 0.95, 0.97, 1.08);
        pistol(p, 0, 0);
        p.head(4 + 13 * d, -5 * d, 0);
        p.spine(6 - 2 * d, -3 * d, 0);
        p.reach('R', { at: mix3([0.025, 0.2, 0.6], [0.1, 0.1 + 0.012 * slap, 0.32], d), space: 'body', elbow: [0.5, -1, 0] });
        p.grip('R', { fwd: [0, 0.6 * d + 0.06 * slap, 1], up: [0, 1, 0], lead: 'fwd' });
        const at = mix3(mix3(AIM, BELT, g), UNDER, u);
        // (on the way out the hand keeps under and outside the one with the pistol, and closes on it at the end)
        const clear = pulse(t, 1.2, 1.34, 1.42, 1.58);
        p.reach('L', { at: [at[0] + 0.035 * clear, at[1] + 0.022 * slap - 0.035 * clear, at[2]], space: 'body', elbow: [0.6, -1, 0], roll: 4 + 50 * u });
        p.fingers('L', lerp(0.62, 0.95, g) - 0.45 * u);
      };
    })(),
  },

  Channel: {
    label: 'Channel',
    group: 'Ranged',
    duration: 2,
    loop: true,
    fn: (p, _t, u) => {
      const a = u * TAU;
      const tr = sin(a * 12);
      const beat = sin(a * 2);
      // both palms out, pouring it on, braced against the push of it
      p.hips(0, -0.14, -0.04, 8, 0, 0);
      p.spine(8 + 2 * beat, 0, 0);
      p.head(-2, 0, 0);
      for (const side of SIDES) {
        p.arm(side, { ...REST, wrist: [-58, 0, 0], shrug: 8 });
        p.reach(side, { at: [0.1 + 0.01 * beat, 0.12 + 0.004 * tr, 0.54 + 0.012 * beat], space: 'body', elbow: [1, -0.4, 0], roll: -80 });
      }
      p.fingers('both', 0.06 + 0.05 * beat);
      p.foot('L', { x: 0.08, z: 0.2, yaw: 6 });
      p.foot('R', { x: -0.1, z: -0.22, yaw: 40, pitch: 12 });
    },
  },

  Summon: {
    label: 'Summon',
    group: 'Ranged',
    duration: 2.6,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.9, 1], [1.7, 1.04], [2.6, 0]]);
      const UP: ArmPose = { raise: 52, fwd: 14, elbow: 24, twist: 80, shrug: 10 };
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        const tr = sin(t * 40) * pulse(t, 0.9, 1.1, 1.6, 1.8);
        // arms drawn up from the sides, palms to the sky, head back, up on the toes: calling something down
        p.hips(0, -0.03 + 0.06 * c, 0, -4 * c, 0, 0);
        p.spine(-12 * v, 0, 0);
        p.head(-20 * v, 0, 0);
        const up = { ...UP, raise: 52 + 1.5 * tr };
        // the left a little behind the right and not quite as high: two arms are never one
        p.arm('L', mixArm(REST, { ...up, raise: up.raise - 5, elbow: 30 }, k(t - 0.06)));
        p.arm('R', mixArm(REST, up, v));
        p.fingers('both', lerp(0.45, 0.1, c));
        p.foot('L', { x: 0.06, z: 0.02, yaw: 18, pitch: 22 * c });
        p.foot('R', { x: -0.06, z: -0.02, yaw: 14, pitch: 22 * c });
      };
    })(),
  },
};
