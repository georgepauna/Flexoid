import { Quaternion } from 'three';
import { clamp, TAU } from '../core/math';
import { rz, type Pose } from './pose';
import { settle } from './weight';

type V3 = [number, number, number];

/**
 * What a body does that does nothing: for the clips somebody stands, sits or waits in. No part of it is a sine. A look goes
 * somewhere, stays there and comes back, the head first and the chest after it; the weight stays on one leg until that is
 * tired of it, and then goes over all at once, through the knees; a breath is drawn in quicker than it is let out.
 */

/** Zero speed and no push at either end. */
const ease = (k: number): number => ((k = clamp(k, 0, 1)), k * k * k * (10 - 15 * k + 6 * k * k));

/** The breath at `u` of a loop that has `n` of them: -1 let out, 1 full. In quicker than out, and a rest before the next. */
export function breath(u: number, n: number): number {
  let k = u * n;
  k -= Math.floor(k);
  return k < 0.4 ? 2 * ease(k / 0.4) - 1 : 1 - 2 * ease((k - 0.4) / 0.52);
}

/** From one row of values to the next round a loop of `D` seconds: at each `t` it sets off for what stands there and is there `time(how far)` later, `by` seconds late. */
function goes(D: number, keys: readonly (readonly number[])[], k: number, time: (far: number) => number) {
  const n = keys.length;
  return (t: number, by = 0, slow = 1): number => {
    t -= by;
    t -= D * Math.floor((t - keys[0][0]) / D);
    let i = n - 1;
    while (i > 0 && t < keys[i][0]) i--;
    const from = keys[(i + n - 1) % n][k], to = keys[i][k], far = to - from, d = slow * time(Math.abs(far));
    const s = t - keys[i][0];
    return from + far * (ease(s / d) + 0.09 * settle(s - 0.8 * d, 1.6, 6));
  };
}

/** Looks about: `[seconds, to the left, up]` in degrees, each held until the next. The head goes there (the more the slower), the chest a share of the way after it. */
export function looks(D: number, ...keys: [at: number, left: number, up: number][]) {
  const time = (far: number) => 0.34 + 0.0075 * far, yaw = goes(D, keys, 1, time), up = goes(D, keys, 2, time);
  return (u: number) => {
    const t = u * D;
    return { yaw: yaw(t), up: up(t), chest: yaw(t, 0.16, 1.7), hips: yaw(t, 0.3, 2) };
  };
}

/** The weight from one leg to the other: `[seconds, k]`, k as for `weigh`. `k` is where it is, `dip` 0..1 how far it is on its way: the knees give as it goes over. */
export function shifts(D: number, ...keys: [at: number, k: number][]) {
  const time = (far: number) => 0.75 + 0.25 * far, k = goes(D, keys, 1, time);
  return (u: number) => {
    const t = u * D, now = k(t), rate = Math.abs(k(t + 0.05) - k(t - 0.05)) / 0.1;
    return { k: now, dip: Math.min(rate / 2, 1) };
  };
}

/** A look laid over the pose: the head has `share` of it by itself and the trunk brings the rest. */
export function lookWith(p: Pose, look: { yaw: number; up: number; chest: number; hips: number }, trunk = 0.3, hips = 0.08): void {
  const t = trunk * look.chest, h = hips * look.hips;
  turnBy(p, 'Hips', h), turnBy(p, 'Spine', t / 2), turnBy(p, 'Chest', t / 2);
  const own = look.yaw - t - h;
  nodBy(p, 'Neck', 0.4 * -look.up, 0.4 * own), nodBy(p, 'Head', 0.6 * -look.up, 0.6 * own);
}
/** A shift of the weight laid over the pose. */
export function shiftWith(p: Pose, s: { k: number; dip: number }, down = 0.014): void {
  weigh(p, s.k);
  p.hipsOffset.y -= down * s.dip;
}

const R = Math.PI / 360;
const turnBy = (p: Pose, b: 'Hips' | 'Spine' | 'Chest', y: number) => p.q[b].multiply(_t.set(0, Math.sin(y * R), 0, Math.cos(y * R)));
const nodBy = (p: Pose, b: 'Neck' | 'Head', x: number, y: number) => p.q[b].multiply(_t.set(0, Math.sin(y * R), 0, Math.cos(y * R))).multiply(_t.set(Math.sin(x * R), 0, 0, Math.cos(x * R)));
const _t = new Quaternion();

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

/**
 * Light on the feet: laid over a stance (`guard`) that is held through a loop, as somebody stands who may be hit. The knees
 * give and take, never twice as deep; the weight goes from the front foot to the back one and the heels with it, the
 * shoulders roll against that and the head stays off the line of a blow. All of it is nothing at the start of the loop, where
 * a draw ends and a blow begins. Gives what the hands add to where they are held, `[to the left, up, ahead]` of each.
 */
export function lively(p: Pose, u: number, k = 1): { L: V3; R: V3 } {
  const a = u * TAU, s = Math.sin, c = Math.cos;
  const bob = (0.5 - 0.5 * c(3 * a)) * (0.72 + 0.28 * c(a)), rock = s(a) * 0.8 + s(2 * a) * 0.3, side = 0.6 * s(2 * a) + 0.4 * (c(a) - 1) * s(a), roll = s(2 * a - 0.5) + s(0.5);
  p.hipsOffset.x += k * 0.014 * side;
  p.hipsOffset.y -= k * 0.026 * bob;
  p.hipsOffset.z += k * 0.034 * rock;
  turnBy(p, 'Hips', k * 3.5 * rock), turnBy(p, 'Chest', -k * 5.5 * roll);
  p.q.Chest.multiply(rz(-k * 3 * side));
  nodBy(p, 'Neck', 0, k * 3 * roll), nodBy(p, 'Head', k * 1.5 * bob, k * 1.5 * roll);
  p.q.Head.multiply(rz(k * 3 * side));
  p.footL.pitch += k * 9 * Math.max(0, 0.6 * (1 - bob) - 0.6 * c(a)) * s(a / 2) ** 2;
  p.footR.pitch += k * 7 * (bob - 0.4 * rock) * s(a / 2) ** 2;
  // the fists go round a little place of their own, each in its own time
  const go = (by: number, n: number): V3 => [k * 0.012 * (s(n * a - by) + s(by)), k * (0.014 * (c(3 * a - by) - c(by)) + 0.008 * s(a)), k * 0.02 * (s(n * a - by - 0.8) + s(by + 0.8))];
  return { L: go(0.4, 2), R: go(1.1, 1) };
}
