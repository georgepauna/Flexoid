import { AnimationClip, KeyframeTrack, Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three';
import { BONE_NAMES, HANG_BONES } from '../core/bones';
import { clamp } from '../core/math';
import { Rig } from '../core/rig';
import { basisQuat } from './pose';

/** What a clip depends on in a body: see `Flexoid.stance` and `fitClip`. Lengths in metres. */
export interface Stance {
  /** Rest height of the Hips bone. */
  hips: number;
  /** Hip joint to ankle. */
  leg: number;
  /** Hip joint to knee. */
  thigh: number;
  /** Rest height of the ankle. */
  ankle: number;
  /** The joint of the toes: its height, and how far ahead of the ankle it is. */
  toes: [number, number];
  /** The hip joint, from the Hips bone: sideways and down. */
  hip: [number, number];
  /**
   * Equal on two bodies exactly when their skeletons are, bone for bone (to a tenth of a millimetre). What hangs is
   * left out (`HANG_BONES`): it hangs from where a chest, a belt or a lobe is, and swings alike on a stout body and a slim one.
   */
  skeleton: string;
}

/**
 * Somewhere clips can be had from for a body that is not baked for them itself (`Flexoid.clipsFrom`): the stance of
 * the body they are baked for, and the clip of a name, the other way round if asked (nothing where it has none).
 * A `Flexoid` is one; so is a clips file that was loaded, with the stance from its Root node (`userData.flexoid`).
 */
export interface ClipSource {
  readonly stance: Stance;
  getClip(name: string, mirror: boolean): AnimationClip | null | undefined;
}

export function stanceOf(rig: Rig): Stance {
  const { dims: d, joints: j, K } = rig;
  let h = 2166136261;
  for (const n of BONE_NAMES) {
    if ((HANG_BONES as readonly string[]).includes(n)) continue;
    for (const v of [j[n].x, j[n].y, j[n].z]) {
      h ^= Math.round(v * K * 1e4) | 0;
      h = Math.imul(h, 16777619);
    }
  }
  const m = (v: number) => Math.round(v * K * 1e5) / 1e5;
  return { hips: m(j.Hips.y), leg: m(d.legU + d.legL), thigh: m(d.legU), ankle: m(d.ankleY), toes: [m(j.LeftToes.y), m(d.toesZ)], hip: [m(d.hipX), m(j.Hips.y - d.hipY)], skeleton: (h >>> 0).toString(36) };
}

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _x = new Vector3(), _y = new Vector3(), _z = new Vector3();

/**
 * A copy of a clip baked for one body, for another, so one set of clips can
 * serve everybody (`exportClips`). Rotations are shared as they are but for the
 * legs. A clip moves the hips in leg lengths from their rest place, so the hips
 * track is carried over that way (`y' = to.hips + (y - from.hips) * to.leg /
 * from.leg`), and each leg is then solved again for the new body, from where
 * the old one put its foot down: planted feet land on the floor as in a clip
 * baked for that body. What is left: a foot in the air can be a centimetre or
 * two off, and a hand sent to a spot on the body (on the hips, to the mouth)
 * misses by a few centimetres when shoulders or arm length differ.
 *
 * Bodies with the same `stance.skeleton` get the clip back unchanged; bodies
 * that differ in height or head size only are exact. The copy keeps what the
 * clip says of itself in `userData` but for a seated clip's `contacts`, which
 * are measured on one body: ask the other body for its own (`flexoid.contacts`).
 */
export function fitClip(clip: AnimationClip, from: Stance, to: Stance): AnimationClip {
  if (from.skeleton === to.skeleton) return clip;
  const k = to.leg / from.leg;
  const tracks = clip.tracks.slice();
  const find = (name: string) => tracks.findIndex((t) => t.name === name);
  const hp = find('Hips.position'), hq = find('Hips.quaternion');
  if (hp < 0) return clip;
  const was = tracks[hp];
  const now = (tracks[hp] = was.clone());
  for (let i = 0; i < now.values.length; i += 3) {
    now.values[i] *= k;
    now.values[i + 1] = to.hips + (now.values[i + 1] - from.hips) * k;
    now.values[i + 2] *= k;
  }
  const sample = (t: KeyframeTrack) => {
    const s = (t as any).createInterpolant(new Float32Array(t.getValueSize()));
    return (time: number) => s.evaluate(time) as Float32Array;
  };
  const pivot = (st: Stance, toesDown: boolean, out: Vector3) => (toesDown ? out.set(0, st.toes[0], st.toes[1]) : out.set(0, 0, (-st.toes[1] * 6) / 11));
  const qh = new Quaternion(), upper = new Quaternion(), lower = new Quaternion(), foot = new Quaternion(), yawQ = new Quaternion(), prev = [new Quaternion(), new Quaternion(), new Quaternion()];
  const hip = new Vector3(), ankle = new Vector3(), ground = new Vector3(), pole = new Vector3(), dir = new Vector3();
  for (const side of hq < 0 ? [] : ['Left', 'Right']) {
    const s = side === 'Left' ? 1 : -1;
    const at = ['UpperLeg', 'LowerLeg', 'Foot'].map((n) => find(`${side}${n}.quaternion`));
    if (at.some((i) => i < 0)) continue;
    const src = [was, now, tracks[hq], ...at.map((i) => tracks[i])];
    const read = src.map(sample);
    const times = Float32Array.from(new Set(src.flatMap((t) => Array.from(t.times)))).sort();
    const out = at.map(() => new Float32Array(times.length * 4));
    times.forEach((time, n) => {
      const p0 = read[0](time), p1 = read[1](time);
      qh.fromArray(read[2](time));
      upper.fromArray(read[3](time)).premultiply(qh);
      lower.fromArray(read[4](time)).premultiply(upper);
      foot.fromArray(read[5](time)).premultiply(lower);
      // where the old body's foot is: its ankle, and from that the spot on the floor it was sent to
      ankle.set(s * from.hip[0], -from.hip[1], 0).applyQuaternion(qh).add(_a.fromArray(p0));
      ankle.add(_a.set(0, -from.thigh, 0).applyQuaternion(upper)).add(_a.set(0, from.thigh - from.leg, 0).applyQuaternion(lower));
      _a.copy(X).applyQuaternion(foot);
      const yaw = Math.atan2(-_a.z, _a.x);
      const toesDown = _a.set(0, 0, 1).applyQuaternion(foot).y <= 0;
      yawQ.setFromAxisAngle(Y, yaw);
      pivot(from, toesDown, _b);
      ground.copy(ankle).sub(_a.copy(_b).applyQuaternion(yawQ)).sub(_a.set(0, from.ankle, 0).sub(_b).applyQuaternion(foot));
      // the same spot in the new body's leg lengths, and its ankle over it: as the pose solver does
      ground.set((ground.x - s * from.hip[0]) * k + s * to.hip[0], ground.y * k, ground.z * k);
      pivot(to, toesDown, _b);
      ankle.copy(ground).add(_a.copy(_b).applyQuaternion(yawQ)).add(_a.set(0, to.ankle, 0).sub(_b).applyQuaternion(foot));
      hip.set(s * to.hip[0], -to.hip[1], 0).applyQuaternion(qh).add(_a.fromArray(p1));
      const L1 = to.thigh, L2 = to.leg - to.thigh;
      dir.copy(ankle).sub(hip);
      const dist = clamp(dir.length(), 0.03 * to.leg, (L1 + L2) * 0.9995);
      dir.normalize();
      pole.set(0, 0, 1).applyQuaternion(yawQ.setFromAxisAngle(Y, yaw * 0.6)).applyQuaternion(qh);
      pole.addScaledVector(dir, -pole.dot(dir));
      if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1);
      pole.normalize();
      const aHip = Math.acos(clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1));
      const flex = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2), -1, 1));
      _y.copy(dir).multiplyScalar(-Math.cos(aHip)).addScaledVector(pole, -Math.sin(aHip));
      _z.copy(pole).addScaledVector(_y, -pole.dot(_y)).normalize();
      _x.crossVectors(_y, _z).normalize();
      upper.copy(basisQuat(_x, _y, _z));
      lower.setFromAxisAngle(X, flex);
      const q = [qh.clone().invert().multiply(upper), lower, upper.clone().multiply(lower).invert().multiply(foot)];
      q.forEach((v, i) => {
        if (n > 0 && prev[i].dot(v) < 0) v.set(-v.x, -v.y, -v.z, -v.w);
        prev[i].copy(v);
        v.toArray(out[i], n * 4);
      });
    });
    at.forEach((i, j) => (tracks[i] = new QuaternionKeyframeTrack(tracks[i].name, times, out[j])));
  }
  const out = new AnimationClip(clip.name, clip.duration, tracks);
  // what the clip says of itself goes along (its moments, its hands); where it sits is the body's own it was baked for
  const { contacts: _contacts, ...info } = clip.userData as Record<string, unknown>;
  out.userData = info;
  return out;
}
