import { Vector3 } from 'three';
import { BONE_COUNT, BONE_INDEX, Skin } from '../core/bones';
import { clamp, smoothstep } from '../core/math';
import type { Ctx } from '../parts/types';
import { makeRing } from '../core/tube';

/**
 * Where two surfaces are blended into each other the arc lands this far under
 * the second one, not exactly on it: they then cross at a definite angle in a
 * clean line, instead of lying in each other over a ragged band.
 */
export const SINK = 0.0013;
/** The shoulder can land shallower: the arm's skin starts exactly on the line where the two cross, so nothing is left to lie in a ragged band. */
const SHOULDER_SINK = 0.0004;

/**
 * The chest and the back run out onto the arm in an arc tangent to both,
 * instead of meeting it at a seam. Given a point of the torso's surface and
 * its normal there, this is how far the skin is lifted along that normal.
 * The body uses it for the skin, garments for whatever lies over it. `info`,
 * if given, is told how far past the arm's surface the point lies (metres
 * along the torso, 0 where it is still outside).
 */
export function shoulderBlend(c: Ctx): (p: Vector3, n: Vector3, info?: { past: number }) => number {
  const d = c.d;
  const arm = c.t.armL;
  const ring = makeRing();
  return (p, n, info) => {
    if (info) info.past = 0;
    const ax = Math.abs(p.x);
    const dy = p.y - d.shoulderY;
    if (ax < d.shX - 0.1 || Math.abs(dy) > 0.13) return 0;
    // the arm as a cylinder, carried on inwards from its blunt end
    arm.ring(arm.tOf(Math.max(ax, d.shX - 0.045)), ring);
    const rz = p.z >= 0 ? ring.r[0] : ring.r[1];
    const ry = dy >= 0 ? ring.r[2] : ring.r[3];
    const q = Math.hypot(dy, p.z);
    if (q < 1e-5) return 0;
    const g = Math.hypot(p.z / rz, dy / ry);
    const dist = q * (1 - 1 / g) + SHOULDER_SINK;
    const ay = dy / q;
    const az = p.z / q;
    const cos = clamp(n.y * ay + n.z * az, -0.3, 1);
    if (cos > 0.995) return 0;
    const sin = Math.sqrt(1 - cos * cos);
    // generous where the chest and the back tie into the shoulder (most of all straight in front and behind,
    // where pectoral and deltoid run into each other), tight in the armpit
    const R = 0.045 + 0.06 * az * az - 0.02 * Math.max(0, -ay);
    const u = (R * (1 - cos) - dist) / sin;
    if (u <= 0) return 0;
    const uMax = R * sin;
    if (u <= uMax) return R - Math.sqrt(R * R - u * u);
    // past the point where the arc lands on the arm the torso is under the arm's skin
    if (info) info.past = u - uMax;
    return R * (1 - cos) * (1 - smoothstep(uMax, uMax + 0.03, u));
  };
}

export interface ShoulderSkin {
  /** How much of the skin at a point hangs from the upper arm, 0..1. On the arm itself the share depends only on how far out the point is. */
  share(p: Vector3, onArm?: boolean): number;
  /** Give a point of the torso (or of anything worn on it) its share of the upper arm. */
  torso(s: Skin, p: Vector3): void;
  /** Hold the root of an arm (or of a sleeve) to the torso by the same share. */
  arm(s: Skin, p: Vector3): void;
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
  const tw = new Float32Array(BONE_COUNT) as Skin;
  const share = (p: Vector3, onArm = false): number => {
    const ax = Math.abs(p.x);
    if (ax < d.shX - 0.035) return 0;
    const a = smoothstep(d.shX - 0.035, d.shX + 0.04, ax);
    return onArm ? a : a * (1 - smoothstep(capR + 0.005, capR + 0.05, Math.hypot(p.y - d.shoulderY, p.z)));
  };
  return {
    share,
    torso(s, p) {
      const a = share(p);
      if (a <= 0) return;
      for (let i = 0; i < BONE_COUNT; i++) s[i] *= 1 - a;
      s[BONE_INDEX[p.x >= 0 ? 'LeftUpperArm' : 'RightUpperArm']] += a;
    },
    arm(s, p) {
      // the arm takes the shoulder's weights: its own as far as the upper arm has a share, the torso's for the rest
      for (const sd of ['Left', 'Right'] as const) {
        s[BONE_INDEX[`${sd}UpperArm`]] += s[BONE_INDEX[`${sd}Shoulder`]];
        s[BONE_INDEX[`${sd}Shoulder`]] = 0;
      }
      const a = share(p, true);
      if (a < 1) {
        torso.skin(torso.tOf(p.y), tw);
        for (let i = 0; i < BONE_COUNT; i++) s[i] = s[i] * a + tw[i] * (1 - a);
      }
    },
  };
}
