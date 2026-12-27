import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import type { ClipMark } from './clips';
import { track } from './combat';
import type { ClipDef } from './gait';
import { mixPose } from './handle';
import { breath } from './living';
import { type ArmPose, curve, type FootPose, type Pose, ypr } from './pose';
import { footMix } from './moves';
import { mixArm, pulse, REST, stand } from './story';
import { flight, settle } from './weight';
import { Vector3 } from 'three';

/**
 * Down and not dead: falls onto the front and to the side beside the one onto the back (`Knockdown`), how somebody lies there who
 * is alive, getting up from each, being helped up by another, and the fall that is the last.
 */
type V3 = [number, number, number];
const SIDES = ['L', 'R'] as const;
const _hip = new Vector3();

/** How far out of the middle a hip joint is, in leg lengths. */
const HIP = 0.1;
/**
 * A foot placed from the hips of a body however that lies, along its own axes: `down` (1 is a straight leg), `fwd`, `out`; its
 * pitch and yaw are counted from there as well (`FootPose.along`). After `p.hips`.
 */
export function legOf(p: Pose, side: 'L' | 'R', leg: { down: number; fwd?: number; out?: number; pitch?: number; yaw?: number }): Required<FootPose> {
  const s = side === 'L' ? 1 : -1;
  _hip.set(s * (HIP + (leg.out ?? 0)), -leg.down, leg.fwd ?? 0).applyQuaternion(p.q.Hips).add(p.hipsOffset);
  return { x: _hip.x - s * HIP, y: 1 + _hip.y, z: _hip.z, pitch: leg.pitch ?? 0, yaw: leg.yaw ?? 0, free: 1, knee: 0, along: 1 };
}

// ---- how they lie ----------------------------------------------------------------
/** Flat on the back, as `Knockdown` and `Die` leave a body: `b` the breath, `up` how far the head and the shoulders are lifted, `look` where the head is turned (degrees to the left), `hurt` the right hand gone to the side that hurts. */
export function onBack(p: Pose, b = 0, up = 0, look = 28, hurt = 0): void {
  p.hips(0, -1, -0.5, -88, 0, 0);
  p.spine(13 * up - 1.2 * b, 0, 0);
  p.head(34 * up, look, 0);
  p.arm('L', { raise: lerp(-46, -58, up), swing: -14 - 8 * up, elbow: 22 + 14 * up, twist: 34 });
  p.arm('R', { raise: -58, swing: -14, elbow: 52, twist: 34 });
  p.reach('R', { at: [0.06, -0.24 + 0.004 * b, 0.15 + 0.006 * b], space: 'chest', elbow: [1, -0.2, -0.4], mix: hurt });
  p.fingers('L', 0.3).fingers('R', lerp(0.3, 0.2, hurt));
  p.foot('L', { x: 0.1, z: 0.66, pitch: -70, yaw: 34 });
  p.foot('R', { x: -0.13, z: 0.5, pitch: -46, yaw: 42 });
}
/** On the front, laid out ahead of where the feet stood and stand again, a cheek on the ground, one leg drawn up a little beside the other and the hands by the head. `up` the chest come up on the elbows and the head off the ground, `look` where the face is (degrees to the left), `crawl` the left hand put out ahead. */
function onFront(p: Pose, b = 0, up = 0, look = 58, crawl = 0): void {
  p.hips(0, -0.95, 1.21, 88, 0, 2);
  p.spine(-24 * up + 0.8 * b, 0, 0);
  p.head(lerp(-14, -34, up), look, 0);
  p.arm('L', { raise: 0, elbow: 60, wrist: [-14 - 22 * up, 0, 0] }).arm('R', { raise: 0, elbow: 70, wrist: [-26 - 20 * up, 0, 0] });
  p.reach('L', { at: [0.36 - 0.06 * crawl, 0.055 + 0.05 * crawl * (1 - crawl) * 4, 1.62 + 0.16 * crawl], space: 'world', elbow: [1, -0.4, 0.5], roll: -42 });
  p.reach('R', { at: [0.4, 0.055, 1.52], space: 'world', elbow: [1, -0.4, 0.5], roll: -40 });
  p.fingers('L', 0.16 + 0.2 * crawl).fingers('R', 0.2);
  p.foot('L', { x: 0.05, y: 0.05, z: 0.165, pitch: 136, yaw: 14, free: 1 });
  p.foot('R', { x: -0.16, y: 0.055, z: 0.27, pitch: 134, yaw: -14, free: 1, knee: 68 });
}
/** On the left side, the knees drawn up, the under arm out along the ground beneath the head, the other hand on the ground before the chest. `up` the head and the shoulders lifted, `look` the face turned up (degrees), `draw` the upper knee drawn in. */
function onSide(p: Pose, b = 0, up = 0, look = 0, draw = 0): void {
  p.hips(0.62, -0.83, 0, 12, 0, -90);
  p.spine(20 + 0.8 * b, -4, 14 * up);
  p.head(6, -look, -24 + 40 * up);
  p.arm('L', { raise: 8, fwd: 62, elbow: 30, twist: 0, wrist: [-8, 0, 0] });
  p.reach('L', { at: [1.62, 0.06, 0.26], space: 'world', elbow: [0, -0.6, 1], roll: 30 });
  p.arm('R', { raise: -40, fwd: 60, elbow: 70, twist: 0, wrist: [-52, 0, 0] });
  p.reach('R', { at: [-1.0, 0.055, 0.38 + 0.02 * up], space: 'world', elbow: [-0.2, -1, 0.3], roll: -40 });
  p.fingers('L', 0.35).fingers('R', 0.2);
  p.foot('L', legOf(p, 'L', { down: 0.82, fwd: 0.22, out: -0.07, pitch: 40 }));
  p.foot('R', legOf(p, 'R', { down: 0.66 - 0.1 * draw, fwd: 0.44 + 0.08 * draw, out: -0.1 + 0.015 * draw, pitch: 34 }));
}

/** Up from the side, `t` 0..1.9: pushed up on both hands until it sits on the hip, the feet drawn in and set one after the other (on their edges while the hip is down beside them); then over them, the hands shoving off, and up. */
const fromSide = (() => {
  const x = curve([[0, 0.62], [0.35, 0.57], [0.65, 0.46], [0.95, 0.22], [1.2, 0.04], [1.4, 0], [1.9, 0]]), y = curve([[0, -0.83], [0.35, -0.86], [0.62, -0.86], [0.95, -0.66], [1.2, -0.52], [1.55, -0.26], [1.9, -0.03]]);
  const roll = curve([[0, -90], [0.35, -56], [0.65, -24], [0.95, -14], [1.25, 0], [1.9, 0]]), lean = curve([[0, 12], [0.3, -10], [0.55, -26], [0.78, -20], [0.98, 20], [1.2, 42], [1.9, 2]]);
  return (p: Pose, t: number): void => {
    const up = smoothstep(0.05, 0.6, t), rise = smoothstep(1.2, 1.85, t), in_ = smoothstep(0, 0.3, t), off = smoothstep(0.86, 1.12, t), offR = smoothstep(0.7, 0.96, t);
    p.hips(x(t), y(t), -0.03 * up * (1 - rise), lean(t), 18 * up * (1 - smoothstep(0.85, 1.3, t)), roll(t));
    p.spine(lerp(20, 12, up) * (1 - rise) + 26 * pulse(t, 0.15, 0.5, 0.7, 1), -4 * (1 - in_) + 14 * pulse(t, 0.2, 0.55, 0.75, 1.1), 24 * pulse(t, 0.04, 0.3, 0.45, 0.85));
    p.head(lerp(6, -16, up) * (1 - rise), 0, lerp(-24, 16, smoothstep(0, 0.3, t)) * (1 - smoothstep(0.4, 0.9, t)));
    const wrist = (from: number, let_: number): V3 => [lerp(from, -80, smoothstep(0.05, 0.3, t)) * (1 - let_), 0, 0];
    p.arm('L', { ...mixArm({ raise: 8, fwd: 62, elbow: 30, twist: 0 }, REST, off), wrist: wrist(-8, off) });
    p.arm('R', { ...mixArm({ raise: -40, fwd: 60, elbow: 70, twist: 0 }, REST, offR), wrist: wrist(-52, offR) });
    p.reach('L', { at: [lerp(1.62, 0.98, in_), 0.06 + 0.13 * pulse(in_, 0, 0.4, 0.6, 1), lerp(0.26, 0.14, in_)], space: 'world', elbow: [lerp(0, 0.6, in_), -0.6, lerp(1, -0.6, in_)], roll: lerp(30, -60, in_), mix: 1 - off });
    p.reach('R', { at: [lerp(-1.0, -0.8, in_), 0.055 + 0.08 * pulse(in_, 0, 0.3, 0.6, 1), lerp(0.38, 0.42, in_)], space: 'world', elbow: [lerp(-0.2, 0.3, in_), lerp(-1, -0.6, in_), lerp(0.3, 0.2, in_)], roll: lerp(-40, -55, in_), mix: 1 - offR });
    p.fingers('both', lerp(0.2, 0.45, off));
    for (const side of SIDES) {
      const L = side === 'L', a = L ? 0.2 : 0.34, k = smoothstep(a, a + 0.32, t);
      const at = legOf(p, side, L ? { down: 0.82, fwd: 0.22, out: -0.07, pitch: 40 } : { down: 0.66, fwd: 0.44, out: -0.1, pitch: 34 });
const f = footMix({ ...at, y: Math.max(at.y, 0) + 0.12 * pulse(k, 0, 0.3, 0.6, 1) + 0.08 * pulse(t, 0, 0.12, 0.3, 0.5) }, { ...(L ? { x: 0.06, z: 0.02, yaw: 18 } : { x: -0.06, z: -0.02, yaw: 14 }), y: (L ? 0.08 : 0.13) * (1 - smoothstep(0.8, 1.05, t)) }, k);
      f.along = 1 - smoothstep(0.7, 1.2, t); f.pitch! += 35 * pulse(t, 0.7, 0.92, 1.1, 1.35);
      p.foot(side, f);
    }
  };
})();

// ---- one helped up by another ----------------------------------------------------
/** Where somebody stands who helps another up, from the spot of the one on the ground: this far to its left and ahead (metres), turned this many degrees to its left; by how that one lies. Always with the head of the one on the ground to the helper's right. */
export interface HelpPlace { left: number; ahead: number; yaw: number }
export const HELP_UP: Record<'back' | 'front' | 'side', HelpPlace> = {
  back: { left: 0.68, ahead: -0.14, yaw: -90 },
  front: { left: -0.68, ahead: 0.69, yaw: 90 },
  side: { left: 0.14, ahead: 0.68, yaw: 180 },
};
/** The moments both have: the hands laid on, a stretch in between that can go round again, hand in hand, pulled, standing, let go. */
const HU = { on: 0.8, from: 1, to: 2.2, grip: 2.6, pull: 2.75, stand: 3.7, off: 3.85, all: 4.3 };
/** Where the two hands have each other, from the helper's spot: metres, to its left, up, ahead. */
const clasp = (t: number): V3 => {
  const k = smoothstep(HU.pull, HU.stand, t);
  // (it goes over the feet first, and the body after it)
  return [lerp(-0.22, 0.14, smoothstep(HU.grip + 0.04, 3.25, t)), lerp(0.5, 1.02, k), lerp(0.34, 0.27, smoothstep(0, 0.3, k))];
};
/** A place of the helper's as the one on the ground has it. */
const helped = (h: HelpPlace, v: V3): V3 => {
  const c = Math.cos(h.yaw * DEG), s = Math.sin(h.yaw * DEG);
  return [h.left + v[0] * c + v[2] * s, v[1], h.ahead - v[0] * s + v[2] * c];
};
/** A place in metres whoever plays it, for a reach of that side. */
export const spot = (p: Pose, side: 'L' | 'R', v: V3): V3 => [((side === 'L' ? 1 : -1) * v[0]) / p.size, v[1] / p.size, v[2] / p.size];
/** What goes on in the stretch that can be gone round again: `n` times to and fro, still at both ends of it. */
const meanwhile = (t: number, n = 1): number => Math.sin((TAU * n * (t - HU.from)) / (HU.to - HU.from)) * pulse(t, HU.on, HU.from, HU.to, HU.to + 0.2);
/** The hand of the one on the ground in that of the helper. */
function given(p: Pose, t: number, side: 'L' | 'R', h: HelpPlace): void {
  p.reachOver(side, { at: spot(p, side, helped(h, clasp(t))), space: 'world', point: 'grip', elbow: [1, -0.8, -0.6], roll: 20, mix: pulse(t, 2.3, HU.grip, HU.off, HU.all - 0.1) });
  p.fingers(side, lerp(0.2, 0.75, pulse(t, HU.grip - 0.1, HU.grip + 0.06, HU.off - 0.04, HU.off + 0.1)));
}

export const FALLEN: Record<string, ClipDef> = {
  KnockdownFront: {
    label: 'Knockdown: from behind', group: 'Fight', duration: 1.25, loop: false, holds: true,
    fn: (() => {
      const OFF = 0.1, ON = 0.66;
      const over = curve([[0, 0], [0.14, 0.08], [0.32, 0.36], [0.5, 0.74], [ON, 1], [1.25, 1]]), way = curve([[0, 0], [0.14, 0.12], [0.32, 0.36], [0.5, 0.8], [0.6, 1.08], [ON, 1.24], [0.8, 1.21], [1.25, 1.21]]);
      return (p: Pose, t: number) => {
        // struck between the shoulders: the chest goes on without the legs, the toes drag and the knees give, the hands are there before the face, and the feet fly up behind as the chest is down
        const k = over(t), lie = smoothstep(0.42, 0.78, t), jolt = pulse(t, 0, 0.08, 0.2, 0.5), hit = pulse(t, ON - 0.02, ON + 0.05, ON + 0.09, ON + 0.34), late = smoothstep(ON + 0.02, 1.0, t);
        stand(p);
        mixPose(p, (q) => onFront(q), lie);
        p.hips(0, t < ON ? flight(t, OFF, ON, -0.03, -0.95, 0.64) : -0.95 + 0.012 * hit, way(t), 88 * k + 8 * jolt, 0, 2 * lie);
        p.spine(-20 * jolt - 14 * pulse(t, 0.3, 0.5, ON, ON + 0.2), 0, 0);
        p.head(-14 * lie - 24 * jolt * (1 - lie) - 26 * pulse(t, 0.3, 0.52, ON, 0.95), 58 * smoothstep(ON - 0.04, 1.0, t), 0);
        // the hands: thrown out ahead, flat on the ground a moment before the chest is, and let slide out from under it
        const reach = smoothstep(0.14, 0.42, t), low = lerp(0.72, 0.055, smoothstep(0.34, ON - 0.05, t)), flat = lerp(-26, -84, pulse(t, 0.3, 0.48, ON, 0.95));
        for (const side of SIDES) {
          p.arm(side, { ...mixArm(REST, { raise: -24, swing: -34, elbow: 34, twist: -10 }, jolt), wrist: [flat + (side === 'L' ? 12 : 0) * late, 0, 0] });
          p.reach(side, { at: [lerp(0.26, side === 'L' ? 0.36 : 0.4, late), low, lerp(lerp(0.75, 1.5, smoothstep(0.2, 0.5, t)), side === 'L' ? 1.62 : 1.52, late)], space: 'world', elbow: [1, -0.4, lerp(-0.2, 0.5, late)], roll: lerp(-60, side === 'L' ? -42 : -40, late), mix: reach });
        }
        p.fingers('both', lerp(0.45, 0.1, reach));
        const tip = 84 * smoothstep(0.16, 0.56, t), up = smoothstep(ON - 0.03, ON + 0.08, t);
        p.foot('L', { x: lerp(0.06, 0.05, up), y: 0.05 * up + 0.26 * pulse(t, ON - 0.04, ON + 0.12, ON + 0.13, ON + 0.36), z: lerp(0.02, 0.165, up), pitch: lerp(tip, 136, up), yaw: 14, free: up });
        p.foot('R', { x: lerp(-0.06, -0.16, up), y: 0.055 * up + 0.2 * pulse(t, ON - 0.04, ON + 0.1, ON + 0.11, ON + 0.32), z: lerp(-0.02, 0.27, up), pitch: lerp(tip, 134, up), yaw: lerp(14, -14, up), free: up, knee: 68 * up });
      };
    })(),
  },
  KnockdownSide: {
    label: 'Knockdown: from the side', group: 'Fight', duration: 1.3, loop: false, holds: true,
    fn: (() => {
      const OFF = 0.1, ON = 0.68;
      const over = curve([[0, 0], [0.14, 0.08], [0.34, 0.36], [0.52, 0.72], [ON, 1], [1.3, 1]]);
      return (p: Pose, t: number) => {
        // struck on the right: over the left foot like a felled post, the hand and then the hip down, the shoulder after them, and the legs drawn up as it hurts
        const k = over(t), lie = smoothstep(0.36, ON + 0.04, t), draw = smoothstep(0.42, 0.86, t), jolt = pulse(t, 0, 0.08, 0.2, 0.46), hit = pulse(t, ON - 0.02, ON + 0.06, ON + 0.1, ON + 0.36);
        stand(p);
        mixPose(p, (q) => onSide(q), lie);
        p.hips(0.62 * k, t < ON ? flight(t, OFF, ON, -0.03, -0.83, 0.58) : -0.83 + 0.012 * hit, 0, 12 * lie, 0, -90 * k - 6 * jolt);
        p.spine(20 * lie, 6 * jolt - 4 * lie, -18 * jolt + 14 * pulse(t, 0.36, ON - 0.04, ON + 0.06, ON + 0.34));
        p.head(6 * lie, 0, 28 * jolt - 24 * lie * (1 - hit) + 16 * hit);
        // the arm under it goes out to meet the ground, the other comes across after it
        const out = pulse(t, 0.14, 0.42, ON - 0.02, ON + 0.12), across = smoothstep(0.34, ON + 0.12, t);
        p.arm('L', mixArm(mixArm(REST, { raise: 30, swing: 0, elbow: 14, twist: 0, wrist: [-60, 0, 0] }, out), { raise: 8, fwd: 62, elbow: 30, twist: 0, wrist: [-8, 0, 0] }, lie * (1 - out)));
        p.reach('L', { at: [lerp(1.3, 1.62, smoothstep(0.4, ON + 0.14, t)), 0.06 + 0.07 * out + 0.5 * (1 - smoothstep(0.26, ON - 0.06, t)), 0.26], space: 'world', elbow: [0, -0.6, 1], roll: 30, mix: smoothstep(0.3, 0.58, t) });
        p.arm('R', mixArm(mixArm(REST, { raise: -20, swing: 30, elbow: 40, twist: 0 }, jolt), { raise: -40, fwd: 60, elbow: 70, twist: 0, wrist: [-52, 0, 0] }, across));
        p.reach('R', { at: [-1.0, 0.055 + 0.4 * (1 - smoothstep(0.4, ON + 0.28, t)), 0.38], space: 'world', elbow: [-0.2, -1, 0.3], roll: -40, mix: across });
        // both soles are on the ground until the hip is nearly there
        for (const side of SIDES) {
          const L = side === 'L', at = legOf(p, side, L ? { down: 0.82, fwd: 0.22, out: -0.07, pitch: 40 } : { down: 0.66, fwd: 0.44, out: -0.1, pitch: 34 }), from: FootPose = L ? { x: 0.06, z: 0.02, yaw: 18 } : { x: -0.06, z: -0.02, yaw: 14 };
          p.foot(side, footMix(from, { ...at, y: Math.max(at.y, 0) }, draw));
        }
      };
    })(),
  },

  GetUpFront: {
    label: 'Get up, from the front', group: 'Fight', duration: 1.9, loop: false,
    fn: (() => {
      // the hands drawn in under the shoulders and the toes set; pushed up, the knees staying where they are until the hips are over them; then back over the heels into a squat, and up
      const hipY = curve([[0, -0.95], [0.32, -0.945], [0.6, -0.76], [0.8, -0.58], [0.98, -0.5], [1.2, -0.5], [1.55, -0.24], [1.9, -0.03]]);
      const hipZ = curve([[0, 1.21], [0.14, 1.25], [0.32, 1.25], [0.45, 1.22], [0.6, 1.13], [0.8, 0.94], [0.98, 0.62], [1.2, 0.1], [1.4, 0.01], [1.9, 0]]);
      const lean = curve([[0, 88], [0.32, 86], [0.6, 66], [0.8, 48], [1.0, 34], [1.2, 40], [1.9, 2]]);
      return (p: Pose, t: number) => {
        const set = smoothstep(0, 0.3, t), press = smoothstep(0.22, 0.6, t), back = smoothstep(0.7, 1.15, t), rise = smoothstep(1.2, 1.85, t), off = smoothstep(0.68, 0.94, t), flat = smoothstep(1.0, 1.5, t);
        p.hips(0, hipY(t), hipZ(t), lean(t), 0, 2 * (1 - set));
        p.spine(-26 * press * (1 - back) + 16 * back * (1 - rise), 0, 0);
        p.head(lerp(-14, -30, press) * (1 - back) - 6 * back * (1 - rise), 58 * (1 - smoothstep(0.1, 0.55, t)), 0);
        for (const side of SIDES) {
          const L = side === 'L', in_ = smoothstep(L ? 0 : 0.04, L ? 0.33 : 0.37, t);
          p.arm(side, { ...mixArm({ raise: -20, swing: 50, elbow: 90, twist: 10 }, REST, off), wrist: [lerp(L ? -14 : -26, -84, in_) * (1 - off), 0, 0] });
          p.reach(side, { at: [lerp(L ? 0.36 : 0.4, 0.27, in_), 0.055 + 0.08 * pulse(in_, 0, 0.4, 0.6, 1), lerp(L ? 1.62 : 1.52, 1.34, in_)], space: 'world', elbow: [1, -0.4, lerp(0.5, -0.4, in_)], roll: lerp(L ? -42 : -40, -60, in_), mix: 1 - off });
        }
        p.fingers('both', lerp(0.12, 0.45, off));
        const tuck = smoothstep(0.02, 0.3, t);
        p.foot('L', { x: lerp(0.05, 0.07, tuck), y: 0.05 * (1 - tuck) + 0.1 * pulse(tuck, 0, 0.4, 0.6, 1), z: lerp(0.165, 0.02, tuck), pitch: lerp(lerp(136, 84, tuck), 0, flat), yaw: lerp(14, 16, flat), free: 1 - tuck });
        p.foot('R', { x: lerp(-0.16, -0.07, tuck), y: 0.055 * (1 - tuck) + 0.1 * pulse(tuck, 0, 0.4, 0.6, 1), z: lerp(0.27, -0.02, tuck), pitch: lerp(lerp(134, 84, tuck), 0, flat), yaw: lerp(-14, 14, tuck), free: 1 - tuck, knee: 68 * (1 - tuck * tuck) });
      };
    })(),
  },

  GetUpSide: { label: 'Get up, from the side', group: 'Fight', duration: 1.9, loop: false, fn: fromSide },

  Fallen: {
    label: 'Down on the back, alive', group: 'Fight', duration: 9, loop: true,
    fn: (() => {
      const up = curve([[0, 0], [1.6, 0], [2.2, 1], [4.2, 0.9], [4.9, 0], [9, 0]]), look = curve([[0, 28], [1.5, 28], [2.3, 16], [3.0, -26], [3.5, -24], [4.2, 14], [5, 6], [6.4, -14], [8.4, 28], [9, 28]]);
      const hurt = curve([[0, 0], [0.8, 0], [1.9, 1], [7, 1], [8.6, 0], [9, 0]]);
      return (p: Pose, _t: number, u: number) => onBack(p, breath(u, 4), clamp(up(u * 9), 0, 1), look(u * 9), clamp(hurt(u * 9), 0, 1));
    })(),
  },
  FallenFront: {
    label: 'Down on the front, alive', group: 'Fight', duration: 9, loop: true,
    fn: (() => {
      const up = curve([[0, 0], [1.5, 0], [2.2, 1], [4.4, 0.85], [5.2, 0], [9, 0]]), look = curve([[0, 58], [1.5, 58], [2.5, 10], [3.4, -30], [4.3, -24], [5.2, -50], [7.1, -50], [8.5, 58], [9, 58]]), crawl = curve([[0, 0], [2.4, 0], [3.2, 1], [6.6, 1], [7.6, 0], [9, 0]]);
      // (the face goes over to the other cheek with the head lifted)
      return (p: Pose, _t: number, u: number) => onFront(p, breath(u, 4), clamp(up(u * 9) + 0.4 * pulse(u * 9, 7.4, 7.8, 8.1, 8.6), 0, 1), look(u * 9), clamp(crawl(u * 9), 0, 1));
    })(),
  },
  FallenSide: {
    label: 'Down on the side, alive', group: 'Fight', duration: 9, loop: true,
    fn: (() => {
      const up = curve([[0, 0], [1.5, 0], [2.3, 1], [4.2, 0.9], [5.1, 0], [9, 0]]), look = curve([[0, 0], [1.6, 0], [2.6, 40], [3.6, 34], [4.8, 0], [9, 0]]), draw = curve([[0, 0], [5.4, 0], [6.1, 1], [7.4, 0.8], [8.6, 0], [9, 0]]);
      return (p: Pose, _t: number, u: number) => onSide(p, breath(u, 4), clamp(up(u * 9), 0, 1), look(u * 9), clamp(draw(u * 9), 0, 1));
    })(),
  },

  Slain: {
    label: 'Slain: down for good', group: 'Fight', duration: 1.9, loop: false, holds: true,
    fn: (() => {
      const KNEES = 0.52, ON = 1.02;
      // down on the knees as a dropped thing is, a moment there, and over to the left and ahead
      const y = track([[0, -0.03, 0], [0.12, -0.05, -0.6], [KNEES, -0.5, -1.5], [0.62, -0.535, 0], [0.74, -0.54, -0.2], [ON, -0.84, -1.5], [1.1, -0.855, 0], [1.9, -0.855, 0]]);
      const x = curve([[0, 0], [0.5, 0.02], [0.74, 0.12], [0.88, 0.38], [ON, 0.57], [1.12, 0.6], [1.9, 0.6]]), z = curve([[0, 0], [0.3, 0.04], [KNEES, 0], [0.64, -0.06], [0.76, -0.05], [ON, 0], [1.9, 0]]);
      const roll = curve([[0, 0], [0.5, -4], [0.74, -20], [ON, -80], [1.12, -86], [1.9, -86]]), lean = curve([[0, 2], [0.3, 4], [KNEES, 14], [0.74, 10], [0.88, -4], [ON, 8], [1.12, 12], [1.9, 12]]);
      return (p: Pose, t: number) => {
        // the strings cut: nothing is thrown out to catch it. The head goes first, the knees fold, the trunk comes down on them and tips over, and an arm falls where it falls
        const gone = smoothstep(0, 0.4, t), over = smoothstep(0.66, ON, t), hit = settle(t - ON, 3.2, 8), knees = settle(t - KNEES, 3, 7), jolt = pulse(t, 0, 0.06, 0.12, 0.34);
        p.hips(x(t), y(t), z(t), lean(t), 0, roll(t));
        p.spine(-12 * jolt + 26 * gone + 10 * knees - 2 * over, 22 * over, 3 * over - 5 * hit);
        p.head(-10 * jolt + 34 * smoothstep(0.04, 0.4, t) + 12 * knees - 26 * over, 26 * over, -24 * over + 10 * hit);
        const limp = smoothstep(0.02, 0.3, t);
        p.arm('L', mixArm(mixArm(REST, { raise: -84, swing: 6 + 8 * knees, elbow: 8, twist: -10, shrug: -6 }, limp), { raise: 10, fwd: 70, elbow: 24, twist: 0 }, over));
        p.arm('R', mixArm(mixArm(REST, { raise: -84, swing: 4 + 10 * knees, elbow: 6, twist: -10, shrug: -6 }, limp), { raise: -30, fwd: 84, elbow: 18, twist: 0, wrist: [-52, 0, 0] }, smoothstep(0.8, ON + 0.14, t)));
        p.reach('L', { at: [lerp(1.0, 1.44, smoothstep(0.8, ON + 0.06, t)), 0.06 + 0.3 * (1 - smoothstep(0.76, ON - 0.02, t)), 0.34], space: 'world', elbow: [0, -0.6, 1], roll: 30, mix: smoothstep(0.78, 0.98, t) });
        p.reach('R', { at: [-1.04, 0.055 + 0.42 * (1 - smoothstep(ON - 0.08, ON + 0.2, t)), 0.38], space: 'world', elbow: [-0.2, -1, 0.3], roll: -40, mix: smoothstep(0.86, ON + 0.14, t) });
        p.fingers('both', lerp(0.45, 0.3, limp));
        const down = smoothstep(0.14, KNEES, t);
        for (const side of SIDES) {
          const L = side === 'L', sg = L ? 1 : -1;
          const at = legOf(p, side, L ? { down: 0.5, fwd: -0.4, out: -0.1, pitch: 90 } : { down: 0.52, fwd: -0.16, out: -0.1, pitch: 60 });
          p.foot(side, footMix({ x: sg * lerp(0.06, L ? 0.09 : 0.1, down), z: lerp(sg * 0.02, L ? -0.62 : -0.6, down), pitch: (L ? 80 : 78) * down, yaw: lerp(L ? 18 : 14, L ? -4 : 6, down) }, { ...at, y: Math.max(at.y, 0) + 0.15 * pulse(over, 0, 0.4, 0.6, 1) }, over));
        }
      };
    })(),
  },

  HelpUpGive: {
    label: 'Help somebody up', group: 'Act', duration: HU.all, loop: false, body: 0, sized: true, loops: [HU.from, HU.to],
    with: [{ clip: 'HelpUpTake', left: 0.14, ahead: 0.68, yaw: 90 }, { clip: 'HelpUpTakeFront', left: 0.69, ahead: 0.68, yaw: -90 }, { clip: 'HelpUpTakeSide', left: 0.14, ahead: 0.68, yaw: 180 }],
    fn: (p, t) => {
      // down on both knees beside them, the hands on where it hurts; then hand in hand, a foot set, and up together with the other arm at their back
      const kneel = smoothstep(0.05, 0.62, t) * (1 - smoothstep(2.85, HU.stand, t)), lean = pulse(t, 0.4, HU.on, 2.65, 3.25), pull = pulse(t, 2.95, 3.3, HU.stand - 0.2, HU.off), w = meanwhile(t), half = pulse(t, 2.5, 2.85, 3.2, HU.stand);
      // (bent low for as long as the hands are on them: somebody lying there is not twenty centimetres off the ground, and arms are only so long)
      const low = pulse(t, 0.4, HU.on, HU.to + 0.06, 2.62);
      p.hips(lerp(0, 0.05, pulse(t, 0.06, 0.2, 0.3, 0.5)) + 0.06 * half, lerp(-0.03, -0.5, kneel), 0.02 * kneel + 0.1 * half - 0.07 * low, 2 + 10 * kneel + 8 * lean + 24 * low + 0.8 * w, -6 * lean, -3 * half);
      p.spine(12 * kneel + 18 * lean + 14 * low - 14 * pull + 1.5 * w, -14 * lean + 10 * pull, 0);
      p.head(14 * kneel + 2 * lean - 16 * low - 14 * smoothstep(2.3, 2.7, t) * kneel - 8 * pull, -14 * lean + 4 * pull - 6 * (1 - lean) * kneel, 0);
      p.arm('L', { ...REST, swing: -5 + 42 * kneel }).arm('R', { ...REST, swing: -5 + 46 * kneel });
      const press = 0.012 * meanwhile(t, 2);
      p.reach('L', { at: spot(p, 'L', [-0.16 - 0.03 * w, 0.31 - press, 0.46]), space: 'world', elbow: [0.8, -1, 0], roll: -50, mix: pulse(t, 0.3, HU.on, HU.to + 0.05, HU.grip - 0.1) });
      p.reachOver('L', { at: spot(p, 'L', clasp(t)), space: 'world', point: 'grip', elbow: [0.6, -1, -0.2], roll: 20, mix: pulse(t, 2.25, HU.grip, HU.off, HU.all - 0.1) });
      const k = smoothstep(HU.pull, HU.stand, t);
      p.reach('R', { at: spot(p, 'R', [lerp(-0.42, -0.34, k) + 0.02 * w, 0.31 + press + 0.7 * k, lerp(0.47, 0.44, k)]), space: 'world', elbow: [0.9, -0.6, -0.4], roll: lerp(-50, 10, k), mix: pulse(t, 0.4, HU.on, 2.95, 3.35) });
      p.fingers('L', lerp(0.2, 0.75, pulse(t, HU.grip - 0.1, HU.grip + 0.06, HU.off - 0.04, HU.off + 0.1))).fingers('R', 0.22);
      const r = smoothstep(0.06, 0.36, t) - smoothstep(2.5, 2.82, t), l = smoothstep(0.32, 0.6, t) - smoothstep(3.15, 3.5, t), on = smoothstep(2.5, 2.82, t) * (1 - smoothstep(3.88, 4.1, t));
      p.foot('R', { x: -0.07, z: -0.02 - 0.63 * r + 0.24 * on, y: 0.06 * pulse(t, 0.06, 0.18, 0.24, 0.36) + 0.12 * pulse(t, 2.5, 2.62, 2.7, 2.82) + 0.03 * pulse(t, 3.88, 3.96, 4.02, 4.1), pitch: 75 * r, yaw: lerp(14, -3, r) });
      p.foot('L', { x: 0.07, z: 0.02 - 0.67 * l, y: 0.06 * pulse(t, 0.32, 0.43, 0.49, 0.6) + 0.06 * pulse(t, 3.15, 3.28, 3.36, 3.5), pitch: 75 * l, yaw: lerp(18, -3, l) });
    },
  },
  HelpUpTake: {
    label: 'Helped up, off the back', group: 'Act', duration: HU.all, loop: false, body: 0, sized: true, loops: [HU.from, HU.to], with: [{ clip: 'HelpUpGive', ...HELP_UP.back }],
    fn: (p, t) => {
      // the face to the one who has come, a wince as the hands are laid on; sat up, the feet drawn in, and pulled up over them
      const see = smoothstep(0.1, 0.6, t), sting = pulse(t, HU.on - 0.05, HU.on + 0.03, 0.9, HU.from), sit = smoothstep(HU.to, HU.pull, t), rock = smoothstep(2.82, 3.28, t), rise = smoothstep(3.16, HU.stand + 0.08, t), w = meanwhile(t), b = meanwhile(t, 2), look = 1 - smoothstep(HU.off, HU.all - 0.1, t), turn = rock * (1 - smoothstep(3.6, 4.1, t));
      onBack(p, b, 0, 0, smoothstep(0.1, 0.6, t));
      p.hips(0, -1 + 0.03 * sit + 0.42 * rock + 0.52 * rise, -0.5 + 0.02 * sit + 0.48 * rock, -88 + 68 * sit + 44 * rock - 24 * rise, 34 * turn, 0);
      p.spine((8 * see + 9 * sting - 1.2 * b) * (1 - sit) + 18 * sit * (1 - rise), 12 * sit * (1 - rise), 0);
      p.head((22 * see + 8 * sting + 2 * w) * (1 - sit) + 6 * sit * (1 - rise), (lerp(28, 56, see) - 26 * turn) * look, 0);
      p.arm('L', mixArm({ raise: lerp(-46, -74, see), swing: lerp(-14, 6, see), elbow: lerp(22, 40, see), twist: 34 }, REST, sit));
      const push = pulse(t, 2.2, 2.42, 2.75, 3);
      p.arm('R', { ...mixArm({ raise: -58, swing: -14, elbow: 52, twist: 34 }, REST, smoothstep(2.8, 3.2, t)), wrist: [-60 * push, 0, 0] });
      p.reach('R', { at: [0.06, -0.24 + 0.004 * b, 0.15 + 0.006 * b], space: 'chest', elbow: [1, -0.2, -0.4], mix: pulse(t, 0.1, 0.6, 2.2, 2.4) });
      p.reachOver('R', { at: [0.3, 0.06, -0.62], space: 'world', elbow: [0.5, -0.3, -1], mix: push });
      given(p, t, 'L', HELP_UP.back);
      // (up on the toes as the hips come over them)
      const draw = smoothstep(2.3, 2.75, t), flat = smoothstep(2.3, 2.6, t), tip = pulse(t, 2.95, 3.2, 3.3, 3.55);
      p.foot('L', { x: lerp(0.1, 0.06, draw), z: lerp(0.66, 0.02, draw), y: 0.04 * pulse(draw, 0, 0.4, 0.6, 1), pitch: lerp(-70, 0, flat) + 12 * tip, yaw: lerp(34, 18, draw) });
      p.foot('R', { x: lerp(-0.13, -0.06, draw), z: lerp(0.5, -0.02, draw), y: 0.04 * pulse(draw, 0, 0.4, 0.6, 1), pitch: lerp(-46, 0, flat) + 32 * tip, yaw: lerp(42, 14, draw) });
    },
  },
  HelpUpTakeFront: {
    label: 'Helped up, off the front', group: 'Act', duration: HU.all, loop: false, body: 0, sized: true, ends: [0, 0, 0.55], loops: [HU.from, HU.to], with: [{ clip: 'HelpUpGive', ...HELP_UP.front }],
    fn: (() => {
      const y = curve([[0, -0.95], [2.2, -0.95], [2.42, -0.8], [2.62, -0.6], [2.85, -0.49], [3.05, -0.46], [3.4, -0.2], [3.75, -0.03], [4.3, -0.03]]), z = curve([[0, 1.21], [2.2, 1.21], [2.42, 1.14], [2.62, 0.96], [2.85, 0.68], [3.1, 0.67], [3.4, 0.6], [3.75, 0.61], [4.3, 0.625]]);
      const lean = curve([[0, 88], [2.2, 88], [2.42, 66], [2.62, 46], [2.85, 26], [3.1, 20], [3.4, 8], [3.75, 2], [4.3, 2]]);
      return (p: Pose, t: number) => {
        // the face turned round to the one who has come; pressed up on the one hand, the other in theirs; on the knees, a foot set, and up where the knees were
        const see = smoothstep(0.05, 0.6, t), sting = pulse(t, HU.on - 0.05, HU.on + 0.03, 0.9, HU.from), w = meanwhile(t), b = meanwhile(t, 2), press = smoothstep(2.2, 2.6, t), rise = smoothstep(3.05, 3.75, t), off = smoothstep(2.6, 2.85, t), tuck = smoothstep(2.2, 2.45, t);
        onFront(p, b, 0, 0);
        p.hips(0, y(t), z(t), lean(t), 0, 2 * (1 - press));
        p.spine((-8 * see - 6 * sting) * (1 - press) - 20 * pulse(t, 2.2, 2.5, 2.65, 2.95) + 10 * off * (1 - rise) + 0.8 * b, -8 * press * (1 - rise), 0);
        const look = 1 - smoothstep(HU.off, HU.all - 0.1, t);
        p.head(lerp(-14, -26, see) * (1 - press) - 8 * sting - 14 * pulse(t, 2.2, 2.5, 2.65, 2.95), (lerp(58, -58, see) + 3 * w) * lerp(1, 0.75, press) * look, 0);
        const inL = smoothstep(2.2, 2.42, t), inR = smoothstep(0.1, 0.6, t);
        p.arm('L', { ...mixArm({ raise: -10, swing: 40, elbow: 70, twist: 10 }, REST, off), wrist: [lerp(-14, -84, inL) * (1 - off), 0, 0] });
        p.reach('L', { at: [lerp(0.36, 0.27, inL), 0.055 + 0.08 * pulse(inL, 0, 0.4, 0.6, 1), lerp(1.62, 1.34, inL)], space: 'world', elbow: [1, -0.4, lerp(0.5, -0.4, inL)], roll: lerp(-42, -60, inL), mix: 1 - off });
        p.arm('R', { ...mixArm({ raise: 0, elbow: 70 }, REST, off), wrist: [-26 * (1 - press), 0, 0] });
        p.reach('R', { at: [lerp(0.4, 0.34, inR), 0.055, lerp(1.52, 1.6, inR)], space: 'world', elbow: [1, -0.4, 0.5], roll: -40, mix: 1 - press });
        given(p, t, 'R', HELP_UP.front);
        const r = smoothstep(2.75, 3.02, t), l = smoothstep(3.25, 3.6, t), back = smoothstep(3.9, 4.12, t), leg = smoothstep(0.1, 0.5, t);
        p.foot('L', { x: lerp(0.05, 0.07, tuck), y: 0.05 * (1 - tuck) + 0.08 * pulse(tuck, 0, 0.4, 0.6, 1) + 0.07 * pulse(l, 0, 0.35, 0.6, 1), z: lerp(lerp(0.165, 0.02, tuck), 0.645, l), pitch: lerp(lerp(136, 84, tuck), 0, l), yaw: lerp(14, 18, l), free: 1 - tuck });
        p.foot('R', { x: lerp(lerp(-0.16, -0.05, leg), -0.07, tuck), y: 0.055 * (1 - tuck) + 0.08 * pulse(tuck, 0, 0.4, 0.6, 1) + 0.12 * pulse(r, 0, 0.35, 0.6, 1) + 0.03 * pulse(back, 0, 0.4, 0.6, 1), z: lerp(lerp(lerp(0.27, 0.165, leg), -0.02, tuck), lerp(0.86, 0.605, back), r), pitch: lerp(lerp(134, 84, tuck), 0, r), yaw: lerp(-14, 14, leg), free: 1 - tuck, knee: 68 * (1 - leg) });
      };
    })(),
  },
  HelpUpTakeSide: {
    label: 'Helped up, off the side', group: 'Act', duration: HU.all, loop: false, body: 0, sized: true, loops: [HU.from, HU.to], with: [{ clip: 'HelpUpGive', ...HELP_UP.side }],
    fn: (() => {
      const when = curve([[2.2, 0], [2.6, 0.42], [2.75, 0.62], [3.02, 0.95], [3.27, 1.28], [3.6, 1.64], [3.9, 1.9], [4.3, 1.9]]);
      return (p: Pose, t: number) => {
        // the face up to the one who has come; the legs drawn out of the way; then up as anybody gets up from there, with a hand to hold
        const see = smoothstep(0.05, 0.6, t), sting = pulse(t, HU.on - 0.05, HU.on + 0.03, 0.9, HU.from), w = meanwhile(t), b = meanwhile(t, 2), look = 1 - smoothstep(HU.off, HU.all - 0.1, t);
        const up = (q: Pose) => fromSide(q, clamp(when(t), 0, 1.9));
        if (t < 2.55) onSide(p, b, 0.45 * see + 0.25 * sting, 30 * see + 3 * w, 0.3 * see), mixPose(p, up, smoothstep(HU.to, 2.55, t));
        else up(p), p.head(-10 * look, 0, 0);
        given(p, t, 'R', HELP_UP.side);
      };
    })(),
  },
};

const at = (t: number, kind: ClipMark['kind'], bone: ClipMark['bone']): ClipMark => ({ t, kind, bone });
export const FALLEN_MARKS: Record<string, ClipMark[]> = {
  KnockdownFront: [at(0, 'struck', 'Chest'), at(0.66, 'land', 'Hips')],
  KnockdownSide: [at(0, 'struck', 'Chest'), at(0.68, 'land', 'Hips')],
  Slain: [at(0, 'struck', 'Chest'), at(1.02, 'land', 'Hips')],
  GetUpFront: [at(0.26, 'step', 'LeftFoot'), at(0.26, 'step', 'RightFoot')],
  GetUpSide: [at(1, 'step', 'LeftFoot'), at(1, 'step', 'RightFoot')],
  HelpUpGive: [at(0.34, 'step', 'RightFoot'), at(0.58, 'step', 'LeftFoot'), at(HU.on, 'reach', 'RightHand'), at(HU.grip, 'reach', 'LeftHand'), at(2.82, 'step', 'RightFoot'), at(3.5, 'step', 'LeftFoot'), at(HU.off, 'release', 'LeftHand'), at(4.1, 'step', 'RightFoot')],
  HelpUpTake: [at(HU.on, 'struck', 'Chest'), at(HU.grip, 'reach', 'LeftHand'), at(2.66, 'step', 'LeftFoot'), at(2.68, 'step', 'RightFoot'), at(HU.off, 'release', 'LeftHand')],
  HelpUpTakeFront: [at(HU.on, 'struck', 'Chest'), at(2.4, 'step', 'LeftFoot'), at(2.4, 'step', 'RightFoot'), at(HU.grip, 'reach', 'RightHand'), at(3.02, 'step', 'RightFoot'), at(3.6, 'step', 'LeftFoot'), at(HU.off, 'release', 'RightHand'), at(4.12, 'step', 'RightFoot')],
  HelpUpTakeSide: [at(HU.on, 'struck', 'Chest'), at(HU.grip, 'reach', 'RightHand'), at(3.02, 'step', 'LeftFoot'), at(3.06, 'step', 'RightFoot'), at(HU.off, 'release', 'RightHand')],
};
