import { Vector3 } from 'three';
import { BONE_COUNT, BONE_INDEX, Skin } from '../core/bones';
import { clamp, smoothstep } from '../core/math';
import type { Ctx } from '../parts/types';
import { makeRing } from '../core/tube';

/**
 * Where the torso is blended into the arm the arc lands this far under the arm's skin, not exactly on it: the two
 * then cross at a definite angle in a clean line, which is where the arm's skin starts.
 */
const SHOULDER_SINK = 0.0004;
/** How far in from the arm's joint the trunk's skin begins to go with the collar bone, reference metres. */
const COLLAR = 0.09;

/**
 * The chest and the back run out onto the arm in an arc tangent to both,
 * instead of meeting it at a seam. Given a point of the torso's surface and
 * its normal there, this is how far the skin is lifted, and `n` is changed to
 * the way it is lifted: along that normal, less what of it goes round the arm.
 * The body uses it for the skin, garments for whatever lies over it. `info`,
 * if given, is told how far past the arm's surface the point lies (metres
 * along the torso, 0 where it is still outside).
 */
export function shoulderBlend(c: Ctx): (p: Vector3, n: Vector3, info?: { past: number }) => number {
  const d = c.d;
  const arm = c.t.armL;
  const ring = makeRing(), w = new Vector3();
  return (p, n, info) => {
    if (info) info.past = 0;
    const ax = Math.abs(p.x);
    const dy = p.y - d.shoulderY;
    if (ax < d.shX - 0.1 || Math.abs(dy) > 0.13) return 0;
    const q = Math.hypot(dy, p.z);
    if (q < 1e-5) return 0;
    const ay = dy / q;
    const az = p.z / q;
    // The lift goes out along the arm and away from it, and not round it: a wall that leans (the side of the chest
    // under a narrow shoulder) would else carry its skin off to one side of the arm, and stand there as a spur.
    // (`n` is given back as the way of the lift; skin that faces round the arm more than out of it is left as it is)
    const round = n.z * ay - n.y * az, on = smoothstep(0.35, 0.7, Math.sqrt(Math.max(0, 1 - round * round)));
    n.y += on * round * az;
    n.z -= on * round * ay;
    n.normalize();
    const cos = clamp(n.y * ay + n.z * az, -0.3, 1);
    if (cos > 0.995) return 0;
    const sin = Math.sqrt(1 - cos * cos);
    // generous where the chest and the back tie into the shoulder (most of all straight in front and behind,
    // where pectoral and deltoid run into each other), tight in the armpit
    const R = 0.045 + 0.06 * az * az - 0.02 * Math.max(0, -ay);
    const uMax = R * sin, out = Math.abs(n.x);
    let lift = 0, past = 0;
    // the arm as a cylinder, carried on inwards from its blunt end: as thick as the arm is where the arc lands on
    // it, which is further out than the point itself (an arm that thins from the shoulder would else be missed)
    for (let k = 0; k < 4; k++) {
      arm.ring(arm.tOf(Math.max(ax + out * lift, d.shX - 0.045)), ring);
      const rz = p.z >= 0 ? ring.r[0] : ring.r[1];
      const ry = dy >= 0 ? ring.r[2] : ring.r[3];
      // (with the muscle on it: the arc lands on the deltoid, not on the bare ring inside it)
      const bare = q / Math.hypot(p.z / rz, dy / ry);
      w.set(Math.max(ax + out * lift, d.shX - 0.045), d.shoulderY + ay * bare, az * bare);
      arm.relief?.(w);
      const dist = q - Math.hypot(w.y - d.shoulderY, w.z) + SHOULDER_SINK;
      const u = (R * (1 - cos) - dist) / sin;
      past = Math.max(0, u - uMax);
      // past the point where the arc lands on the arm the torso is under the arm's skin
      const to = u <= 0 ? 0 : u <= uMax ? R - Math.sqrt(R * R - u * u) : R * (1 - cos) * (1 - smoothstep(uMax, uMax + 0.03, u));
      lift = k ? 0.5 * (lift + to) : to;
    }
    if (info) info.past = past;
    return lift;
  };
}

export interface ShoulderSkin {
  /** How much of the skin at a point hangs from the upper arm, 0..1. On the arm itself the share depends only on how far out the point is. */
  share(p: Vector3, onArm?: boolean): number;
  /** Give a point of the torso (or of anything worn on it) its share of the upper arm. */
  torso(s: Skin, p: Vector3): void;
  /** Hold the root of an arm (or of a sleeve) to the torso by the same share. */
  arm(s: Skin, p: Vector3): void;
  /** What the trunk itself hangs on at a point by the shoulder, into `out`: the torso's bones at that height, and beside the joint the collar bone. */
  trunk(p: Vector3, out: Skin): Skin;
}

/**
 * The skin of the shoulder hangs partly from the upper arm, more so the further
 * out it is. The torso, a bare arm and whatever is worn over either take their
 * weights from this one field, so where they meet they move as one in any pose.
 */
export function shoulderSkin(c: Ctx): ShoulderSkin {
  const d = c.d;
  const torso = c.t.torso;
  const capR = Math.max(...c.t.armL.ring(c.t.armL.m('shoulder')).r);
  const tw = new Float32Array(BONE_COUNT) as Skin, aw = new Float32Array(BONE_COUNT) as Skin;
  // the collar bone has no skin of its own here: what the arm gives it is the shoulder's cap's
  const capped = (s: Skin): Skin => {
    for (const sd of ['Left', 'Right'] as const) {
      s[BONE_INDEX[`${sd}Deltoid`]] += s[BONE_INDEX[`${sd}Shoulder`]];
      s[BONE_INDEX[`${sd}Shoulder`]] = 0;
    }
    return s;
  };
  const share = (p: Vector3, onArm = false): number => {
    const ax = Math.abs(p.x);
    if (ax < d.shX - 0.035) return 0;
    const a = smoothstep(d.shX - 0.035, d.shX + 0.04, ax);
    return onArm ? a : a * (1 - smoothstep(capR + 0.005, capR + 0.05, Math.hypot(p.y - d.shoulderY, p.z)));
  };
  // The trunk beside the joint goes with the collar bone, which lifts the joint with a raised arm as a shoulder
  // blade does: the top of the shoulder rises with the arm's root, and the arm does not come up through it.
  const collared = (s: Skin, p: Vector3): Skin => {
    const ax = Math.abs(p.x), k = smoothstep(d.shX - COLLAR, d.shX - 0.035, ax) * (1 - smoothstep(capR + 0.005, capR + 0.05, Math.hypot(p.y - d.shoulderY, p.z)));
    if (k > 0) {
      for (let i = 0; i < BONE_COUNT; i++) s[i] *= 1 - k;
      s[BONE_INDEX[p.x >= 0 ? 'LeftShoulder' : 'RightShoulder']] += k;
    }
    return s;
  };
  const trunk = (p: Vector3, out: Skin): Skin => collared(torso.skin(torso.tOf(p.y), out), p);
  return {
    share,
    trunk,
    torso(s, p) {
      collared(s, p);
      const a = share(p);
      if (a <= 0) return;
      // the share is of the arm as it is that far out: of the shoulder's cap, which points with the arm and does not turn about its length with it
      const arm = p.x >= 0 ? c.t.armL : c.t.armR;
      capped(arm.skin(arm.tOf(Math.abs(p.x)), aw));
      for (let i = 0; i < BONE_COUNT; i++) s[i] = s[i] * (1 - a) + aw[i] * a;
    },
    arm(s, p) {
      // the arm takes the shoulder's weights: its own as far as the upper arm has a share, the torso's for the rest
      capped(s);
      const a = share(p, true);
      if (a < 1) {
        trunk(p, tw);
        for (let i = 0; i < BONE_COUNT; i++) s[i] = s[i] * a + tw[i] * (1 - a);
      }
    },
  };
}
