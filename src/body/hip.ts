import { Vector3 } from 'three';
import { BONE_COUNT, BONE_INDEX, Skin } from '../core/bones';
import { lerp, smoothstep } from '../core/math';
import type { Dims } from '../core/rig';
import type { Tube } from '../core/tube';

export interface HipSkin {
  /** How much of what lies at a point goes with the thighs and not with the hips, 0..1. */
  share(p: Vector3): number;
  /** Give a point of the torso (or of anything worn on it) its share of the thighs. */
  torso(s: Skin, p: Vector3): void;
  /** Hold the top of a leg (or of a trouser leg) to the hips by the same share. */
  leg(s: Skin, p: Vector3): void;
}

/**
 * The curves of the hip, for tuning: the line a thigh turns under the trunk on (`line`: heights from the hip joint,
 * at the middle of the body and at its side) and over how much height above and below that line the skin passes
 * from the hips to the thigh (`band`). In front the line is the crease of the groin, and the pass is short. Behind
 * it is the fold under the seat, and the pass is long: the whole seat goes a little way with its thigh, as the
 * muscle in it does, or it would stay behind as a bag when a leg swings forward.
 */
export const HIP = {
  front: { line: [-0.09, 0.005], band: [0.03, 0.07] },
  back: { line: [-0.1, -0.06], band: [0.13, 0.1] },
  /** At the side of the hip the pass is longest of all: a leg that stands out to its side would else fold the flank in a notch. */
  side: [0.1, 0.13],
  /** Between the legs a point is both thighs' in equal parts; this far out to a side it is all that side's. */
  mid: 0.05,
  /** Heights from the hip joint between which that ends: below the crotch a thigh is its own. */
  under: [-0.155, -0.11],
};

/**
 * The skin of the hip hangs partly from the thigh, more so the further down it is. The trunk, a bare leg and
 * whatever is worn over either take their weights from this one field, so where a seat meets a leg they move as
 * one in any pose, as the shoulder does (`shoulderSkin`). So does what a seat is found by (`seatContacts`).
 */
export function hipSkin(d: Dims, torso: Tube): HipSkin {
  const half = torso.ring(torso.m('hips')).r[0];
  const tw = new Float32Array(BONE_COUNT) as Skin;
  const L = BONE_INDEX.LeftUpperLeg, R = BONE_INDEX.RightUpperLeg;
  const share = (p: Vector3): number => {
    const y = p.y - d.hipY;
    if (y > 0.11) return 0;
    const out = smoothstep(0, half, Math.abs(p.x));
    const f = smoothstep(-0.04, 0.04, p.z);
    const dn = lerp(lerp(HIP.back.line[0], HIP.back.line[1], out), lerp(HIP.front.line[0], HIP.front.line[1], out), f) - y;
    const e = smoothstep(0.6, 0.95, Math.abs(p.x) / half);
    return smoothstep(-lerp(lerp(HIP.back.band[0], HIP.front.band[0], f), HIP.side[0], e), lerp(lerp(HIP.back.band[1], HIP.front.band[1], f), HIP.side[1], e), dn);
  };
  /** How much of the thighs' share at a point is its own side's: half in the middle of the body, where neither leg may pull it from the other. */
  const own = (p: Vector3) => 1 - 0.5 * (1 - smoothstep(0, HIP.mid, Math.abs(p.x))) * smoothstep(HIP.under[0], HIP.under[1], p.y - d.hipY);
  return {
    share,
    torso(s, p) {
      const a = share(p);
      if (a <= 0) return;
      const o = own(p), left = p.x >= 0;
      for (let i = 0; i < BONE_COUNT; i++) s[i] *= 1 - a;
      s[left ? L : R] += a * o;
      s[left ? R : L] += a * (1 - o);
    },
    leg(s, p) {
      const a = share(p), o = a > 0 ? own(p) : 1;
      if (a >= 1 && o >= 1) return;
      torso.skin(torso.tOf(p.y), tw);
      for (let i = 0; i < BONE_COUNT; i++) s[i] = s[i] * a * o + tw[i] * (1 - a);
      s[p.x >= 0 ? R : L] += a * (1 - o);
    },
  };
}
