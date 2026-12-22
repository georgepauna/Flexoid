import { Quaternion, Vector3 } from 'three';
import { clamp, DEG, lerp, smoothstep } from '../core/math';
import type { BoneName } from '../core/bones';
import type { ClipDef } from './gait';
import { Pose } from './pose';

/**
 * The clips are drawn as a comic has them: feet wide, knees bent, the hips thrown out, arms held off the body. A person
 * stands closer and straighter and lets the arms hang. This takes a clip there as it is baked (the `motion` part of a
 * style, `realOf` it is `by`), as far as that costs the clip nothing: its times, its steps and how far it reaches stay,
 * and so does what the hands are at (`Pose.written`).
 */
const GROUPS: Partial<Record<ClipDef['group'], number>> = { Fight: 0.3, Ranged: 0.3, Traverse: 0.4, Work: 0.7 };
/** The upper arm is let down to no closer than this beside the trunk (degrees). */
const HANG = 13;
const _one = new Quaternion(), _d = new Vector3(), _to = new Vector3(), _w = new Quaternion(), _t = new Quaternion();

export function calming(def: ClipDef, by: number, n: number, write: (i: number) => Pose): ((p: Pose) => void) | null {
  const much = by * (GROUPS[def.group] ?? 1);
  if (much <= 0 || def.seat) return null;
  // on its feet from one end to the other: only then may the feet and the hips be moved without a thing being missed
  let stands = !(def.speed || def.turn || def.ends || def.world || def.carry), upright = 1;
  for (let i = 0; i < n; i++) {
    const p = write(i);
    upright = Math.min(upright, 1 - smoothstep(0.2, 0.4, Math.abs(p.q.Hips.x)));
    if (Math.max(p.footL.free, p.footR.free, p.footL.y, p.footR.y) > 0.02 || p.hipsOffset.y < -0.14 || p.hipsOffset.y > 0.03 || Math.abs(p.q.Hips.x) > 0.2) stands = false;
  }
  if (upright <= 0) return null;
  // (a bow is drawn and an axe swung out of the back: whoever wields a thing keeps the trunk the clip has, and only stands and lets hang as a person)
  const k = much * upright, trunk = def.hands?.L?.grip === 'handle' || def.hands?.R?.grip === 'handle' ? 0 : 0.35 * k;
  return (p) => {
    p.keep();
    if (stands) {
      const near = 1 - 0.42 * k;
      p.footL.x *= near, p.footR.x *= near, p.hipsOffset.x *= near;
      p.footL.yaw *= 1 - 0.35 * k, p.footR.yaw *= 1 - 0.35 * k;
      p.hipsOffset.y *= 1 - 0.5 * k;
      p.q.Hips.slerp(_one, trunk);
    }
    p.q.Spine.slerp(_one, trunk);
    p.q.Chest.slerp(_one, trunk);
    p.settleOver();
    // an arm that hangs, hangs: nearer the body, the elbow let out
    _w.copy(p.q.Hips).multiply(p.q.Spine).multiply(p.q.Chest);
    for (const side of ['L', 'R'] as const) {
      const s = side === 'L' ? 1 : -1, P = side === 'L' ? 'Left' : 'Right', q = (b: string) => p.q[(P + b) as BoneName];
      const reach = [side === 'L' ? p.reachL : p.reachR, ...p.over[side]].reduce((m, r) => Math.max(m, r ? clamp(r.mix ?? 1, 0, 1) : 0), 0);
      const from = _t.copy(_w).multiply(q('Shoulder'));
      _d.set(s, 0, 0).applyQuaternion(q('UpperArm')).applyQuaternion(from);
      const a = k * (1 - reach) * smoothstep(0.6, 0.85, -_d.y);
      if (a <= 0) continue;
      const out = Math.asin(clamp(s * _d.x, -1, 1)) / DEG;
      if (out > HANG) {
        const x = s * Math.sin(lerp(out, HANG, 0.65 * a) * DEG), rest = Math.sqrt((1 - x * x) / Math.max(1e-6, 1 - _d.x * _d.x));
        _to.set(x, _d.y * rest, _d.z * rest);
        // (the turn is found in the world and written into the arm's own)
        const turn = new Quaternion().setFromUnitVectors(_d, _to), back = from.clone().invert();
        q('UpperArm').premultiply(back.multiply(turn).multiply(from));
      }
      const bend = (2 * Math.acos(clamp(Math.abs(q('LowerArm').w), 0, 1))) / DEG;
      q('LowerArm').slerp(_one, 0.4 * a * (1 - smoothstep(42, 65, bend)));
    }
  };
}
