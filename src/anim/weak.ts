import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { legOf, onBack } from './fallen';
import type { ClipDef, ClipMark } from './gait';
import { fitted, going, goingAt, legs } from './going';
import { mixPose } from './handle';
import { breath, looks, lookWith, shifts, shiftWith } from './living';
import { paceOf } from './manner';
import { footMix } from './moves';
import { PARTS } from './parts';
import { curve, type Pose, rx, ry, rz } from './pose';
import { STOOD, knelt, lays, MENDED, MENDS, mends } from './spells';
import { mix3, mixArm, pulse, REST, stand, stepped } from './story';
import { LEG, settle } from './weight';

/**
 * Blood lost, and what is done about it. The weak and the hurt are told apart by where the arms are: of the weak nothing is held, the
 * head and the arms hang and the knees give; the hurt hold themselves, an arm against the body and the head up. One who faints is not
 * thrown: the knees fold, they sit down on their heels and go over from there. And the cloth goes round: one's own arm, side and
 * thigh, and somebody else's.
 */
type V3 = [number, number, number];
const SIDES = ['L', 'R'] as const;

// ---- fainting ---------------------------------------------------------------------------------------------------------------

/** The hips from the heels' line as somebody sits on their heels, and how far to the left they lie in the end. */
const SAT = 0.24, OVER = 0.4;
/** The legs, folded as they were sat on: the under one and the upper one. */
const UNDER = { down: 0.32, fwd: -0.1, out: -0.1, pitch: 84 }, UPPER = { down: 0.4, fwd: 0.02, out: -0.09, pitch: 66 };
const S = { sat: 0.78, tip: 1.0, on: 1.52 };
const swoonY = curve([[0, -0.05], [0.2, -0.12], [0.45, -0.34], [S.sat, -0.69], [0.88, -0.705], [S.tip, -0.7], [1.25, -0.755], [S.on, -0.865], [1.62, -0.855], [1.74, -0.86], [9, -0.86]]);
const swoonX = curve([[0, 0], [S.sat, 0], [S.tip, 0.03], [1.25, 0.18], [S.on, OVER - 0.02], [1.66, OVER], [9, OVER]]);
const swoonZ = curve([[0, 0.01], [0.3, 0.08], [S.sat, SAT], [9, SAT]]);
const swoonRoll = curve([[0, 0], [S.sat, -3], [S.tip, -12], [1.25, -44], [S.on, -84], [1.62, -88], [1.74, -86], [9, -86]]);
const swoonLean = curve([[0, 4], [0.3, -4], [S.sat, 7], [S.tip, 12], [1.4, 10], [S.on, 12], [9, 12]]);
/** `t` seconds after the knees gave: down onto the heels, and over to the left; `z` how far ahead of the clip's place all of it is (leg lengths), `b` the breath of one who lies there. */
function swoon(p: Pose, t: number, z = 0, b = 0): void {
  const limp = smoothstep(0, 0.4, t), sit = smoothstep(0.05, S.sat, t), over = smoothstep(S.sat + 0.1, S.on, t), hit = settle(t - S.on, 2.6, 7), bump = settle(t - S.sat, 2.6, 8);
  p.hips(swoonX(t), swoonY(t), swoonZ(t) + z, swoonLean(t), 0, swoonRoll(t));
  p.spine(8 + 18 * limp + 7 * bump + 4 * over + 1.2 * b, 14 * over, 3 * over - 5 * hit);
  p.head(8 + 26 * smoothstep(0, 0.3, t) + 9 * bump - 22 * over, 24 * over, -20 * over + 9 * hit);
  const HANG = { raise: -86, swing: 3, elbow: 6, twist: -10, shrug: -6 };
  p.arm('L', mixArm(mixArm(REST, HANG, limp), { raise: 10, fwd: 70, elbow: 30, twist: 0 }, over));
  p.arm('R', mixArm(mixArm(REST, HANG, limp), { raise: -34, fwd: 80, elbow: 30, twist: 0, wrist: [-40, 0, 0] }, smoothstep(1.16, S.on + 0.16, t)));
  p.reach('L', { at: [OVER + lerp(0.5, 0.8, smoothstep(1.1, S.on + 0.06, t)), 0.06 + 0.3 * (1 - smoothstep(1.1, S.on - 0.02, t)), 0.46 + z * LEG], space: 'world', elbow: [0, -0.6, 1], roll: 30, mix: smoothstep(1.06, 1.36, t) });
  p.reach('R', { at: [-OVER - 0.4, 0.055 + 0.4 * (1 - smoothstep(S.on - 0.1, S.on + 0.2, t)), 0.44 + SAT + z * LEG], space: 'world', elbow: [-0.2, -1, 0.3], roll: 70, mix: smoothstep(1.2, S.on + 0.16, t) });
  p.fingers('both', lerp(0.45, 0.28, limp));
  for (const side of SIDES) {
    const L = side === 'L', s = L ? 1 : -1;
    const at = legOf(p, side, L ? UNDER : UPPER);
    p.foot(side, footMix({ x: s * lerp(0.07, 0.09, sit), z: z + 0.02 * s * (1 - sit), pitch: 76 * sit, yaw: lerp(16, -2, sit) }, { ...at, y: Math.max(at.y, 0.085) }, smoothstep(S.sat, S.tip + 0.16, t)));
  }
}
const SWOON_ENDS = 9;

// ---- weak -------------------------------------------------------------------------------------------------------------------

/** On the feet, and that is all: nothing is held up that can hang. `b` the breath, `give` 0..1 a knee gone and caught again. */
function weak(p: Pose, b = 0, give = 0): void {
  p.hips(0.02 * give, -0.052 - 0.075 * give, -0.012, 5 + 3 * give, 0, 4 * give);
  p.spine(15 + 6 * give - 1.6 * b, 3 * give, -3 * give);
  p.head(23 + 5 * give + 0.8 * b, 0, 4);
  for (const side of SIDES) p.arm(side, { raise: -85, swing: 1, elbow: 7, twist: -10, shrug: -7 + 1.4 * b });
  p.fingers('both', 0.3);
  p.foot('L', { x: 0.07, z: 0.04, yaw: 16 }).foot('R', { x: -0.075, z: -0.05, yaw: 24 });
}
const WEAK = fitted({ ...goingAt('walk', 1.2), time: 1.2, down: 0.66, ahead: 0.42, ride: -0.05, sink: 0.03, lean: [6, 12], heel: [-5, 0.58, 40, 4], thigh: [0, 0, 0, 0, 14, 26, 24], knee: [0, 0, 0, 0, 52, 36, 14], turn: [7, 8], list: 5.5, sway: 0.052 });
const PACES = 4;
/** That walk, `u` through its four strides: the feet go on by themselves and the rest is carried after them. */
const weakly = (() => {
  const walk = going(WEAK), at = legs(WEAK), D = PACES * WEAK.time;
  const nods = curve([[0, 0.2], [1.1, 1], [1.9, 0.5], [2.6, 0.95], [3.2, -0.3], [4.0, 0], [D, 0.2]], true), reel = curve([[0, 0], [0.9, 0.7], [2.0, -0.4], [2.9, -1], [3.9, 0.3], [D, 0]], true);
  return (p: Pose, u: number): void => {
    const s = (u * PACES) % 1, a = s * TAU, t = u * D, h = at(paceOf(p.manner)).hips(s), n = nods(t), r = reel(t);
    walk(p, s * WEAK.time, s);
    p.spine(13 + 5 * n + 2 * Math.cos(2 * a - 1.2), -h.yaw + 5 * Math.cos(a - 0.5), -1.1 * h.roll + 5 * r);
    p.head(10 + 15 * n + 2.5 * Math.cos(2 * a - 1.9), 6 * reel(t - 0.3), 7 * reel(t - 0.25));
    for (const side of SIDES) {
      const c = (side === 'L' ? -1 : 1) * Math.cos(a - 0.7);
      p.arm(side, { raise: -84, swing: 2 - 11 * c, elbow: 9 + 4 * c, twist: -10, shrug: -7 });
    }
    p.fingers('both', 0.3);
  };
})();
/** Fainting out of it: walked on for one stride, the right foot brought up beside the left, and down between the two. */
const W = { goes: WEAK.time, joins: WEAK.time + 0.3, gives: WEAK.time + 0.16 };

// ---- up again ----------------------------------------------------------------------------------------------------------------

const U = { hands: 0.7, up: 2.1, set: 3.0, tries: 3.7, rises: 4.0, stood: 5.2, back: 5.7, all: 6.4 };
const upY = curve([[0, -0.86], [U.hands, -0.86], [1.2, -0.8], [U.up, -0.53], [2.6, -0.535], [U.set, -0.56], [U.tries, -0.44], [U.rises, -0.5], [4.7, -0.2], [U.stood, -0.08], [U.back, -0.06], [U.all, -0.052]]);
const upX = curve([[0, OVER], [U.hands, OVER], [1.3, 0.24], [U.up, 0], [2.5, 0.07], [U.set, 0.06], [U.rises, 0.01], [4.7, -0.01], [U.stood, 0.05], [U.back, 0.0], [U.all, 0]]);
const upZ = curve([[0, SAT], [U.hands, SAT], [1.5, 0.3], [U.up, 0.42], [2.5, 0.36], [U.set, 0.24], [U.rises, 0.22], [4.6, 0.26], [U.stood, 0.14], [U.back, 0.02], [U.all, -0.012]]);
const upRoll = curve([[0, -86], [U.hands, -80], [1.4, -34], [U.up, 0], [2.5, 5], [U.set, 2], [U.all, 0]]);
const upLean = curve([[0, 12], [U.hands, 16], [1.4, 42], [U.up, 66], [2.4, 60], [U.set, 34], [U.tries, 38], [U.rises, 34], [4.7, 40], [U.stood, 14], [U.all, 5]]);
/** From where they fainted: rolled onto the hands, up on hands and knees, a foot set, once not enough, and then up over it with both hands on the knee. */
function rises(p: Pose, t: number): void {
  const in_ = smoothstep(0.15, U.hands, t), press = smoothstep(U.hands, U.up, t), offR = smoothstep(2.3, 2.75, t), offL = smoothstep(2.55, 3.05, t), knee = smoothstep(2.7, 3.2, t), done = smoothstep(4.5, 5.2, t), hang = smoothstep(5.0, 5.9, t);
  const dip = pulse(t, U.up - 0.1, 2.25, 2.35, 2.6), tries = pulse(t, U.set, 3.45, 3.75, 4.05);
  p.hips(upX(t), upY(t), upZ(t), upLean(t), 0, upRoll(t));
  p.spine(lerp(30, 4, press) + 10 * dip + 20 * knee * (1 - done) - 6 * tries + 11 * hang, 14 * (1 - in_), 3 * (1 - in_) + 22 * pulse(t, 0.4, 1.0, 1.4, 2.0));
  p.head(lerp(12, 24, press) + 8 * dip - 18 * tries - 4 * done * (1 - hang) + 3 * hang, 24 * (1 - in_), lerp(-20, 12, smoothstep(0.1, 0.9, t)) * (1 - press) + 4 * hang);
  const HANG = { raise: -85, swing: 1, elbow: 7, twist: -10, shrug: -7 };
  p.arm('L', { ...mixArm({ raise: 10, fwd: 70, elbow: 30, twist: 0 }, HANG, offL), wrist: [-78 * in_ * (1 - offL), 0, 0] });
  p.arm('R', { ...mixArm({ raise: -34, fwd: 80, elbow: 30, twist: 0 }, HANG, offR), wrist: [lerp(-40, -78, in_) * (1 - offR), 0, 0] });
  // (the hands go from where they lie to under the shoulders, and to the knee)
  p.reach('L', { at: mix3([OVER + 0.8, 0.06, 0.46], mix3([0.86, 0.06, 0.62], [0.17, 0.06, 0.86], smoothstep(1.2, 1.75, t)), in_), space: 'world', elbow: [lerp(0, 0.8, in_), -0.6, lerp(1, -0.5, in_)], roll: lerp(30, -60, in_), mix: 1 - offL });
  p.reach('R', { at: mix3([-OVER - 0.4, 0.055, 0.44 + SAT], mix3([-0.42, 0.06, 0.72], [0.17, 0.06, 0.82], smoothstep(1.0, 1.55, t)), in_), space: 'world', elbow: [lerp(-0.2, 0.8, in_), lerp(-1, -0.6, in_), lerp(0.3, -0.5, in_)], roll: lerp(70, -60, in_), mix: 1 - offR });
  const ky = lerp(0.5, 0.56, smoothstep(U.rises, 4.8, t)), kz = lerp(0.5, 0.42, smoothstep(U.rises, 4.8, t));
  p.reachOver('R', { at: [0.13, ky, kz], space: 'world', elbow: [1, 0.2, -0.4], roll: -40, mix: knee * (1 - done) });
  p.reachOver('L', { at: [-0.025, ky + 0.045, kz - 0.05], space: 'world', elbow: [1, 0.2, -0.3], roll: -50, mix: smoothstep(2.9, 3.35, t) * (1 - done) });
  p.fingers('both', lerp(lerp(0.28, 0.08, in_), 0.3, done));
  const [r, ry_] = stepped(t, 2.5, U.set, 0.1), [bk, by] = stepped(t, U.stood - 0.02, U.back, 0.035);
  const tuck = smoothstep(0.7, 1.8, t), flat = smoothstep(4.0, 4.9, t);
  const lay = (side: 'L' | 'R') => { const at = legOf(p, side, side === 'L' ? UNDER : UPPER); return { ...at, y: Math.max(at.y, 0.085) }; };
  p.foot('L', footMix(lay('L'), { x: lerp(0.09, 0.07, flat), z: 0.04 * flat, pitch: 76 * (1 - flat), yaw: lerp(-2, 16, flat) }, tuck));
  p.foot('R', footMix(lay('R'), { x: lerp(-0.09, -0.075, bk), z: 0.36 * r - 0.41 * bk, y: ry_ + by, pitch: 76 * (1 - smoothstep(2.45, 2.85, t)), yaw: lerp(-2, 14, r) + 10 * bk }, tuck));
}

// ---- hurt, and going on ----------------------------------------------------------------------------------------------------

/** The left forearm held across the ribs. */
const nursed = (p: Pose, k = 1, x = 0): void => {
  p.arm('L', { ...REST, wrist: [6, 0, 0], shrug: 8 });
  p.reach('L', { at: [-0.05 + x, -0.13, 0.155], space: 'body', elbow: [1, -0.75, -0.1], roll: -86, mix: k });
  p.fingers('L', 0.3);
};
const HURTS = fitted({ ...goingAt('walk', 1.4), time: 1.0, down: 0.64, ahead: 0.42, ride: -0.05, sink: 0.018, lean: [9, 13], heel: [-10, 0.6, 46, 4], thigh: [0, 0, 0, 0, 15, 30, 27], knee: [0, 0, 0, 0, 56, 34, 10], turn: [6, 8], list: 3.5, sway: 0.036 });

// ---- cloth round one's own --------------------------------------------------------------------------------------------------

/** The winding takes 1.6 s, twice round; before it the cloth is laid on, after it drawn tight. */
const WIND = 1.6, LAID = 0.55, TIGHT = 0.9;
/** The hand on its way round something, `u` 0..1 the loop: over the front of it slowly, behind it fast, the end drawn out a little at each turn. */
const round = (u: number): [side: number, up: number, off: number] => { const a = 2 * TAU * u; return [Math.sin(a), 0.5 - 0.5 * Math.cos(a), Math.max(0, Math.sin(a - 0.6))]; };
type Bound = (p: Pose, k: number, u: number, pull: number) => void;
/** The left upper arm, held up before the breast with the fist closed: the right hand goes round it, and the teeth hold the end as it is drawn tight. */
const bindArm: Bound = (p, k, u, pull) => {
  const [x, y, off] = round(u);
  stand(p);
  p.hips(0, -0.034 - 0.012 * k, 0, 2, 5 * k, 0);
  p.spine(5 * k + 3 * pull, 10 * k - 5 * pull, 3 * k);
  p.head(13 * k + 5 * pull, 32 * k - 6 * pull, 6 * k + 5 * pull);
  p.arm('L', mixArm(REST, { raise: -30, fwd: 68, elbow: 84, twist: 0, shrug: 9 }, k)).arm('R', { ...REST, wrist: [-8 * k, 0, 0], shrug: 5 * k });
  const at: V3 = [-0.215 + 0.055 * x - 0.01 * off, 0.09 + 0.09 * y, 0.255 + 0.02 * off];
  p.reach('R', { at: mix3(at, [0.2, 0.05, 0.36], pull), space: 'body', elbow: [0.9, -1, 0.1], roll: -30, mix: smoothstep(0.35, 1, k) });
  p.fingers('L', lerp(0.45, 0.85, k)).fingers('R', lerp(0.45, 0.66, k));
};
/** The left side and the ribs: the cloth goes across the front from hand to hand and is passed on behind the back. */
const bindSide: Bound = (p, k, u, pull) => {
  const a = TAU * u, x = Math.cos(a), back = 0.5 - 0.5 * Math.cos(a);
  stand(p);
  p.hips(0.012 * k, -0.034 - 0.015 * k, 0, 3 * k, 0, -2 * k);
  p.spine(9 * k - 7 * pull, 8 * k * x * (1 - pull), -6 * k);
  p.head(24 * k - 16 * pull, 14 * k, 2 * k);
  p.arm('L', { ...REST, shrug: 5 * k }).arm('R', { ...REST, shrug: 5 * k });
  // the right hand: over the belly to the left side, and home; the left one takes it there and goes round behind with it
  p.reach('R', { at: mix3(mix3([0.045, -0.2, 0.215], [0.21, -0.17, 0.04], back), [0.24, -0.1, 0.28], pull), space: 'body', elbow: [1, -0.4, -0.6], roll: -20, mix: k });
  p.reach('L', { at: mix3(mix3([0.155, -0.12, 0.13], [0.19, -0.18, -0.07], back), [0.13, -0.12, 0.16], pull), space: 'body', elbow: [1, -0.3, -0.7], roll: -30, mix: k });
  p.fingers('both', lerp(0.45, 0.62, k));
};
/** The right thigh, that foot set out ahead with the knee bent: both hands go round it. */
const bindThigh: Bound = (p, k, u, pull) => {
  const [x, y, off] = round(u);
  stand(p);
  p.hips(0.03 * k, lerp(-0.034, -0.2, k), -0.1 * k, lerp(2, 38, k), -8 * k, 0);
  p.spine(25 * k - 6 * pull, -7 * k, 0);
  p.head(4 * k - 4 * pull, -6 * k, 0);
  p.arm('L', { ...REST, swing: lerp(REST.swing!, 40, k) }).arm('R', { ...REST, swing: lerp(REST.swing!, 40, k) });
  const at = (s: number): V3 => [0.085 + 0.1 * s, 0.68 + 0.02 * y, 0.12 + 0.1 * y + 0.03 * off];
  const R: V3 = at(1.05 + 0.2 * x), L0 = at(-1.1 + 0.2 * x), L: V3 = [-L0[0], L0[1] + 0.02, L0[2] + 0.02];
  p.reach('R', { at: mix3(R, [0.27, 0.74, 0.27], pull), space: 'world', elbow: [1, 0.1, -0.6], roll: -30, mix: k });
  p.reach('L', { at: mix3(L, [0.1, 0.74, 0.29], pull), space: 'world', elbow: [1, 0.1, -0.5], roll: -30, mix: k });
  p.fingers('both', lerp(0.45, 0.66, k));
};
/** The three clips of one: laid on, wound, drawn tight and let go. */
function binding(name: string, label: string, pose: Bound, foot?: (p: Pose, k: number, y: number) => void): Record<string, ClipDef> {
  const clip = (l: string, duration: number, more: Partial<ClipDef>, fn: ClipDef['fn']): ClipDef => ({ label: `${label}: ${l}`, group: 'Act', duration, loop: false, body: 0, ...more, fn });
  return {
    [`${name}Ready`]: clip('laid on', LAID, { holds: true }, (p, t) => { pose(p, smoothstep(0.02, 0.5, t), 0, 0); const [k, y] = stepped(t, 0.14, 0.42, 0.05); foot?.(p, k, y); }),
    [`${name}Hold`]: clip('wound', WIND, { loop: true }, (p, _t, u) => { pose(p, 1, u, 0), foot?.(p, 1, 0); }),
    [`${name}End`]: clip('drawn tight', TIGHT, {}, (p, t) => { pose(p, 1 - smoothstep(0.42, 0.86, t), 0, pulse(t, 0.02, 0.2, 0.36, 0.7)); const [k, y] = stepped(t, 0.52, 0.82, 0.04); foot?.(p, 1 - k, y); }),
  };
}
/** The right foot out ahead of the thigh that is bound. */
const footOut = (p: Pose, k: number, y: number): void => { p.foot('R', { x: -0.075 - 0.02 * k, z: -0.02 + 0.3 * k, y, yaw: 14 }).foot('L', { x: 0.075, z: 0.02 - 0.03 * k, yaw: 22 }); };

// ---- and round somebody else's --------------------------------------------------------------------------------------------

/** What the two hands do on another's breast in 2.4 s, beside lying on it: one holds and the other goes over to the far side, under, and back; twice. */
const TEND = 2.4;
const worked = (u: number): { r: V3; l: V3; bow: number } => {
  const a = 2 * TAU * u, s = Math.sin(a), k = 0.5 - 0.5 * Math.cos(a);
  return { r: [0.075 * s, 0.055 * k - 0.03 * k * k, 0.06 * k], l: [0.02 * s, 0.012 * k, -0.03 * k], bow: k };
};
/** The needle: in, drawn out as far as the thread is, back; four stitches in the loop, no two as long. */
const STITCH = 3.6;
const thread = curve([[0, 0], [0.1, -0.1], [0.2, 0], [0.5, 0.9], [0.62, 0.9], [0.9, 0], [1.02, -0.1], [1.12, 0], [1.44, 1], [1.56, 1], [1.8, 0], [1.92, -0.1], [2.02, 0], [2.3, 0.78], [2.42, 0.78], [2.7, 0], [2.82, -0.1], [2.92, 0], [3.2, 0.7], [3.34, 0.7], [STITCH, 0]], true);
const add = (p: Pose, side: 'L' | 'R', v: V3): void => { const r = side === 'L' ? p.reachL! : p.reachR!, [x, y, z] = r.at as V3; p.reach(side, { ...r, at: [x + v[0], y + v[1], z + v[2]] }); };

export const WEAKNESS: Record<string, ClipDef> = {
  Faint: {
    label: 'Faint', group: 'Feel', duration: 3.6, loop: false, holds: true,
    fn: (() => {
      const GIVES = 1.25, brow = curve([[0, 0], [0.15, 0], [0.65, 1], [1.05, 1], [1.45, 0], [3.6, 0]]);
      return (p: Pose, t: number) => {
        // a hand to the brow and a sway that gets wider; then the knees go. Nothing struck it: it sits down, and is no longer there to sit
        const up = clamp(brow(t), 0, 1), sway = smoothstep(0.2, 1.1, t) * (1 - smoothstep(GIVES, GIVES + 0.5, t)), sx = sway * Math.sin(t * 3.6), sz = sway * Math.cos(t * 3.6);
        const near = smoothstep(0, GIVES, t);
        if (t < GIVES) {
          stand(p);
          mixPose(p, (q) => swoon(q, 0), near);
        } else swoon(p, t - GIVES);
        p.hipsOffset.x += 0.028 * sx, p.hipsOffset.z += 0.02 * sz;
        p.q.Hips.multiply(rz(2.5 * sx)).multiply(rx(2 * sz)), p.q.Spine.multiply(rz(-3 * sx)), p.q.Head.multiply(rx(-20 * up)).multiply(rz(6 * sx));
        p.reachOver('R', { at: [0.02, 0.105, 0.085], space: 'mouth', elbow: [0.9, -0.5, 0.2], roll: 60, mix: up });
      };
    })(),
  },
  Fainted: {
    label: 'Fainted: lies there', group: 'Fight', duration: 6, loop: true,
    fn: (p, _t, u) => swoon(p, SWOON_ENDS, 0, breath(u, 2) - breath(0, 2)),
  },
  FaintWalk: {
    label: 'Faint out of a weak walk', group: 'Fight', duration: 3.9, loop: false, holds: true, speed: WEAK.speed, travels: W.goes, fine: true, body: 0,
    fn: (() => {
      const at = legs(WEAK), D = PACES * WEAK.time, SPOT = at(1).foot(0)[1] - 0.03;
      const runs = curve([[W.goes, 0], [W.goes + 0.16, 0.13], [W.goes + 0.4, SPOT + 0.02], [9, SPOT + 0.02]]);
      return (p: Pose, t: number) => {
        // the head goes in the last stride; the foot that should be the next stops beside the other, and there is nothing over it any more
        const gone = smoothstep(0.35, W.goes, t), over = smoothstep(W.goes - 0.06, W.goes + 0.34, t), s = Math.max(0, t - W.gives);
        weakly(p, Math.min(t, W.goes) / D);
        p.q.Head.multiply(rx(12 * gone)), p.q.Spine.multiply(rx(6 * gone));
        const { x, y } = p.hipsOffset;
        const [r, ry_] = stepped(t, W.goes, W.joins, 0.02);
        if (t > W.goes - 0.06) {
          mixPose(p, (q) => swoon(q, s, SPOT), over);
          p.hipsOffset.x = lerp(x, swoonX(s), over), p.hipsOffset.y = lerp(y, swoonY(s), over);
          p.hipsOffset.z = lerp(runs(t), swoonZ(s) + SPOT, smoothstep(W.goes + 0.1, W.goes + 0.5, t));
        }
        if (t > W.goes && t < W.goes + 0.5) {
          const [, z0, p0] = at(paceOf(p.manner)).foot(0.5), own = smoothstep(W.joins, W.joins + 0.2, t);
          p.foot('R', footMix({ x: -0.07, y: ry_, z: lerp(z0, SPOT - 0.02, r), pitch: lerp(p0, 10, r), yaw: 12 }, { ...p.footR }, own));
        }
      };
    })(),
  },
  RiseWeak: { label: 'Get up weakly, by hands and knees', group: 'Fight', duration: U.all, loop: false, body: 0, fn: (p, t) => rises(p, t) },
  WeakStand: {
    label: 'Weak: stand', group: 'Fight', duration: 7, loop: true,
    fn: (() => {
      const give = curve([[0, 0], [3.0, 0], [3.35, 1], [3.6, 0.8], [4.5, 0], [7, 0]]), lift = curve([[0, 0], [0.8, 0.1], [1.7, 1], [2.4, 0.8], [3.2, -0.2], [4.8, 0.5], [5.8, 0], [7, 0]]), sway = curve([[0, 0], [1.2, 0.8], [2.8, -0.4], [3.7, 0.3], [5.3, -0.9], [7, 0]], true);
      return (p: Pose, t: number, u: number) => {
        const g = give(t), e = lift(t), s = sway(t), l = sway(t - 0.3);
        weak(p, breath(u, 4) - breath(0, 4), g);
        p.hipsOffset.x += 0.018 * s, p.hipsOffset.z += 0.012 * l;
        p.q.Hips.multiply(rz(1.6 * s)), p.q.Spine.multiply(rz(2 * l));
        // the head is lifted, as heavy as it is, and sinks again
        p.q.Head.multiply(rx(-20 * e)).multiply(rz(4 * l)).multiply(ry(8 * e * l));
      };
    })(),
  },
  WeakWalk: { label: 'Weak: walk', group: 'Move', duration: PACES * WEAK.time, loop: true, speed: WEAK.speed, paced: true, fine: true, body: 0, fn: (p, _t, u) => weakly(p, u) },
  HurtStand: {
    label: 'Hurt: stand', group: 'Fight', duration: 8, loop: true,
    fn: (() => {
      const look = looks(8, [0.9, 26, 2], [2.6, -18, 0], [4.4, 6, -14], [5.8, 0, 0]), weight = shifts(8, [1.6, 0.5], [4.6, -0.3]);
      return (p: Pose, t: number, u: number) => {
        const w = weight(u), b = breath(u, 4) - breath(0, 4), pang = pulse(t, 4.0, 4.3, 4.7, 5.8);
        p.hips(0, -0.045, -0.015, 7 + 2 * pang, 8, 0);
        p.spine(14 - 1.6 * b + 6 * pang, 4, 6 + 3 * pang);
        p.head(-9 + 0.8 * b + 4 * pang, -10, -4);
        shiftWith(p, w);
        nursed(p);
        p.arm('R', { raise: -70, swing: 6, elbow: 34 + 12 * pang, twist: -6, shrug: 3 + 4 * pang }).fingers('R', 0.45 + 0.3 * pang);
        p.foot('L', { x: 0.075, z: 0.06, yaw: 14 }).foot('R', { x: -0.08, z: -0.07, yaw: 26 });
        lookWith(p, look(u), 0.18, 0);
      };
    })(),
  },
  HurtWalk: {
    label: 'Hurt: walk', group: 'Move', duration: HURTS.time, loop: true, speed: HURTS.speed, paced: true, fine: true, body: 0,
    fn: (() => {
      const walk = going(HURTS), at = legs(HURTS);
      return (p: Pose, t: number, u: number) => {
        const a = u * TAU, h = at(paceOf(p.manner)).hips(u), jar = pulse(u, 0, 0.12, 0.2, 0.44);
        walk(p, t, u);
        p.spine(15 + 3 * jar, -h.yaw + 4 + 4 * Math.cos(a - 0.3), -h.roll + 6 + 2 * jar);
        p.head(-10 + 2 * jar, -4 - 2 * Math.cos(a - 0.3), -4);
        nursed(p);
        p.arm('R', { raise: -70, swing: 4 - 13 * Math.cos(a - 0.5), elbow: 34, twist: -6, shrug: 3 }).fingers('R', 0.5);
      };
    })(),
  },
  HoldStiff: {
    label: 'The upper body held stiff', group: 'Fight', duration: 2, loop: true, body: 0,
    fn: (p, _t, u) => {
      // nothing above the hips is let swing: the elbows shut on the ribs, the shoulders up, short breaths on top
      const b = breath(u, 3) - breath(0, 3);
      stand(p);
      p.spine(5 - 0.8 * b, 0, 4);
      p.head(-3 + 0.5 * b, 0, -4);
      nursed(p, 1, -0.02);
      p.arm('R', { raise: -78, swing: 2, elbow: 74, twist: 10, shrug: 9 + b });
      p.fingers('R', 0.8);
    },
  },
  HoldSide: {
    label: 'A hand held to the side', group: 'Fight', duration: 6, loop: true,
    fn: (() => {
      const look = looks(6, [1.0, 12, -26], [2.6, 0, 0]), weight = shifts(6, [3.4, 0.4]);
      return (p: Pose, t: number, u: number) => {
        const b = breath(u, 3) - breath(0, 3), press = pulse(t, 0.9, 1.3, 2.0, 2.8);
        stand(p);
        p.spine(5 - 1.2 * b + 3 * press, 0, 4 + 3 * press);
        p.head(3, 0, -3);
        shiftWith(p, weight(u));
        p.arm('L', { ...REST, wrist: [4, 0, 0], shrug: 4 + 3 * press });
        p.reach('L', { at: [0.165, -0.1, 0.1 - 0.004 * press], space: 'body', elbow: [1, -0.5, -0.7], roll: -70 });
        p.fingers('L', 0.16);
        lookWith(p, look(u), 0.15, 0);
      };
    })(),
  },
  HungryIdle: {
    label: 'Hungry: a hand to the belly', group: 'Feel', duration: 8, loop: true,
    fn: (() => {
      const look = looks(8, [0.5, 22, 2], [2.2, 4, -30], [4.6, -16, 4], [6.6, 0, 0]), weight = shifts(8, [1.2, 0.5], [5.2, -0.5]);
      return (p: Pose, t: number, u: number) => {
        // it makes itself heard: the hand goes there, rubs round twice, and is taken away again
        const on = pulse(t, 1.7, 2.35, 4.2, 5.0), rub = pulse(t, 2.4, 2.7, 3.8, 4.2), a = TAU * 1.3 * (t - 2.4), b = breath(u, 3) - breath(0, 3);
        stand(p);
        p.spine(3 - 1.6 * b + 7 * on, 0, 2 * on);
        p.head(2 + 6 * on, 0, 0);
        shiftWith(p, weight(u));
        p.arm('R', { ...REST, shrug: 2 * on });
        p.reach('R', { at: [0.02 + 0.045 * rub * Math.sin(a), 0.13 + 0.03 * rub * Math.cos(a), 0.165], space: 'hips', elbow: [1, -0.5, -0.4], roll: -78, mix: on });
        p.fingers('R', lerp(0.45, 0.14, on));
        lookWith(p, look(u), 0.18, 0);
      };
    })(),
  },
  // the same beginnings as the casts that come, and nothing at the end of them
  CastFails: {
    label: 'A cast that does not come', group: 'Ranged', duration: 0.5, loop: false, body: 0,
    fn: (() => {
      const go = curve([[0, 0], [0.13, 0.24], [0.17, 0.25], [0.36, 0.02], [0.5, 0]]), nod = curve([[0, 0], [0.16, 0], [0.32, 1], [0.5, 0]]);
      return (p: Pose, t: number) => { PARTS.CastReady.fn(p, Math.max(0, go(t)), 0); p.q.Head.multiply(rx(9 * nod(t))), p.q.Spine.multiply(rx(4 * nod(t))); };
    })(),
  },
  CastStaffFails: {
    label: 'A cast with a staff that does not come', group: 'Ranged', duration: 0.5, loop: false, sized: true, body: 0,
    fn: (() => {
      const nod = curve([[0, 0], [0.16, 0], [0.32, 1], [0.5, 0]]), go = curve([[0, 0], [0.14, 0.2], [0.18, 0.2], [0.38, 0.02], [0.5, 0]]);
      return (p: Pose, t: number) => { PARTS.CastStaffReady.fn(p, Math.max(0, go(t)), 0), stand(p), p.hipsOffset.x = 0, p.q.Head.multiply(rx(9 * nod(t))), p.q.Spine.multiply(rx(4 * nod(t))); };
    })(),
  },
  ...binding('BandageArm', 'Bandage the own arm', bindArm),
  ...binding('BandageSide', 'Bandage the own side', bindSide),
  ...binding('BandageThigh', 'Bandage the own thigh', bindThigh, footOut),
  TendHold: {
    label: 'Bandage one who lies there', group: 'Act', duration: TEND, loop: true, sized: true, body: 0, with: [{ clip: 'LieStill', ...MENDED }, { clip: 'Fallen', ...MENDED }],
    fn: (p, _t, u) => {
      const { r, l, bow } = worked(u);
      mends(p, 1, 1, 1), knelt(p, 1, 1);
      p.q.Chest.multiply(rx(-3 * bow)).multiply(ry(-3 * Math.sin(2 * TAU * u))), p.q.Head.multiply(rx(3 * bow));
      add(p, 'R', r), add(p, 'L', l), p.fingers('R', lerp(0.1, 0.6, bow)).fingers('L', 0.1);
    },
  },
  StitchHold: {
    label: 'Stitch the wound of one who lies there', group: 'Act', duration: STITCH, loop: true, sized: true, body: 0, with: [{ clip: 'LieStill', ...MENDED }, { clip: 'Fallen', ...MENDED }],
    fn: (p, t) => {
      const d = thread(t), out = Math.max(0, d);
      mends(p, 1, 1, 1), knelt(p, 1, 1);
      p.q.Chest.multiply(rx(-4 * out)).multiply(ry(-4 * out)), p.q.Head.multiply(ry(-3 * out));
      add(p, 'R', [0.13 * out, 0.012 + 0.2 * out + 0.12 * Math.min(0, d), -0.1 * out]), p.fingers('R', 0.6).fingers('L', 0.1);
    },
  },
  TendStandHold: {
    label: 'Bandage one who stands', group: 'Act', duration: TEND, loop: true, sized: true, body: 0, with: [{ clip: 'HoldStill', left: 0, ahead: STOOD, yaw: 180 }, { clip: 'Idle', left: 0, ahead: STOOD, yaw: 180 }],
    fn: (p, _t, u) => {
      const { r, l, bow } = worked(u);
      lays(p, 1);
      p.q.Chest.multiply(ry(-4 * Math.sin(2 * TAU * u)));
      add(p, 'R', [r[0], r[1], -0.4 * r[2]]), add(p, 'L', [l[0] + 0.03 * bow, 0.03 * bow, -0.02 * bow]), p.fingers('R', lerp(0.12, 0.6, bow)).fingers('L', lerp(0.12, 0.4, bow));
    },
  },
  LieStill: {
    label: 'Lie still while a wound is bound', group: 'Act', duration: TEND * 2, loop: true, with: [{ clip: 'TendHold', ...MENDS }, { clip: 'StitchHold', ...MENDS }],
    fn: (p, t, u) => {
      // on the back; it hurts twice, and is borne: a fist, the chin up, a heel that digs
      const w = pulse(t, 0.7, 0.95, 1.2, 1.9) + 0.7 * pulse(t, 3.0, 3.2, 3.5, 4.2);
      onBack(p, 0.7 * (breath(u, 3) - breath(0, 3)), 0, 28 - 40 * w);
      p.q.Head.multiply(rx(-9 * w)), p.q.Spine.multiply(rx(-3 * w));
      p.fingers('L', 0.3 + 0.6 * w).fingers('R', 0.3 + 0.6 * w);
      p.foot('R', { x: -0.13, z: 0.5 - 0.02 * w, pitch: -46 + 10 * w, yaw: 42 });
    },
  },
  HoldStill: {
    label: 'Stand still while a wound is bound', group: 'Act', duration: TEND * 2, loop: true, with: [{ clip: 'TendStandHold', left: 0, ahead: STOOD, yaw: 180 }],
    fn: (p, t, u) => {
      // the arms held off the body for the cloth to go under them, the face turned away from it
      const w = pulse(t, 0.7, 0.95, 1.2, 1.9) + 0.7 * pulse(t, 3.0, 3.2, 3.5, 4.2), b = breath(u, 3) - breath(0, 3);
      stand(p);
      p.hips(0, -0.034, -0.01 * w, 0, 0, 0);
      p.spine(-2 - 1.4 * b - 2 * w, 0, 0);
      p.head(-3 - 6 * w, 24 + 8 * w, 0);
      p.arm('L', { raise: -44 + b, swing: -10, elbow: 26, twist: -6, shrug: 3 + 5 * w }).arm('R', { raise: -47 + b, swing: -8, elbow: 30, twist: -6, shrug: 3 + 5 * w });
      p.fingers('both', 0.35 + 0.5 * w);
    },
  },
};

const at = (kind: ClipMark['kind'], bone: ClipMark['bone']) => (t: number): ClipMark => ({ t, kind, bone });
const L = at('step', 'LeftFoot'), R = at('step', 'RightFoot'), falls = at('land', 'Hips'), onL = at('reach', 'LeftHand'), onR = at('reach', 'RightHand'), awayR = at('release', 'RightHand');
/** (the left foot lands as a stride begins, the right one half a stride on) */
const paces = (n: number, time: number): ClipMark[] => Array.from({ length: 2 * n }, (_, i) => ({ t: (i * time) / 2, kind: 'step', bone: i % 2 ? 'RightFoot' : 'LeftFoot' }));
export const WEAKNESS_MARKS: Record<string, ClipMark[]> = {
  Faint: [falls(1.25 + S.sat), falls(1.25 + S.on)],
  FaintWalk: [L(0), R(WEAK.time / 2), L(W.goes), R(W.joins), falls(W.gives + S.sat), falls(W.gives + S.on)],
  RiseWeak: [onL(U.hands), onR(U.hands), L(1.14), R(U.set), R(U.back)],
  WeakWalk: paces(PACES, WEAK.time), HurtWalk: paces(1, HURTS.time),
  BandageArmReady: [onR(0.5)], BandageArmEnd: [awayR(0.4)],
  BandageSideReady: [onL(0.5), onR(0.5)], BandageSideEnd: [awayR(0.4)],
  BandageThighReady: [R(0.42), onL(0.5), onR(0.5)], BandageThighEnd: [awayR(0.4), R(0.82)],
};
