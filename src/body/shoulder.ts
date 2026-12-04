import { Vector3 } from 'three';
import { clamp, smoothstep } from '../core/math';
import type { Ctx } from '../parts/types';
import { makeRing } from '../core/tube';

/**
 * Where two surfaces are blended into each other the arc lands this far under
 * the second one, not exactly on it: they then cross at a definite angle in a
 * clean line, instead of lying in each other over a ragged band.
 */
export const SINK = 0.0013;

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
    const dist = q * (1 - 1 / g) + SINK;
    const ay = dy / q;
    const az = p.z / q;
    const cos = clamp(n.y * ay + n.z * az, -0.3, 1);
    if (cos > 0.995) return 0;
    const sin = Math.sqrt(1 - cos * cos);
    // generous where the chest and the back tie into the shoulder, tight in the armpit
    const R = 0.045 - 0.02 * Math.max(0, -ay);
    const u = (R * (1 - cos) - dist) / sin;
    if (u <= 0) return 0;
    const uMax = R * sin;
    if (u <= uMax) return R - Math.sqrt(R * R - u * u);
    // past the point where the arc lands on the arm the torso is under the arm's skin
    if (info) info.past = u - uMax;
    return R * (1 - cos) * (1 - smoothstep(uMax, uMax + 0.03, u));
  };
}
