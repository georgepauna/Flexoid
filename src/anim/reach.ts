import { Bone, Object3D, Quaternion, Vector3 } from 'three';
import type { Hand } from '../hold';
import type { BoneName } from '../core/bones';

/** What `reachTo` needs of a character: a `Flexoid` is one. */
export interface Reacher {
  getBone(name: BoneName): Bone;
  readonly grips: Record<Hand, Object3D>;
}

const S = new Vector3(), E = new Vector3(), W = new Vector3(), G = new Vector3(), goal = new Vector3();
const n = new Vector3(), pole = new Vector3(), e1 = new Vector3(), w1 = new Vector3(), u = new Vector3(), v = new Vector3();
const from = [new Quaternion(), new Quaternion(), new Quaternion()];
const q = new Quaternion(), world = new Quaternion(), parent = new Quaternion(), handWas = new Quaternion();

/**
 * What the clip had made of a bone and what was made of it here. A mixer writes a bone only when the clip's value
 * changes, so on a clip that is paused or has ended the last reach would still be in the arm, and the next be laid on it.
 */
const kept = new WeakMap<Bone, { clip: Quaternion; ours: Quaternion }>();
function clips(bone: Bone): void {
  const k = kept.get(bone);
  if (k && bone.quaternion.equals(k.ours)) bone.quaternion.copy(k.clip);
}
function keep(bone: Bone, clip: Quaternion): void {
  const k = kept.get(bone) ?? { clip: new Quaternion(), ours: new Quaternion() };
  k.clip.copy(clip);
  k.ours.copy(bone.quaternion);
  kept.set(bone, k);
}
const arm = (f: Reacher, hand: Hand): [Bone, Bone, Bone] => {
  const side = hand === 'L' ? 'Left' : 'Right';
  return [f.getBone(`${side}UpperArm`), f.getBone(`${side}LowerArm`), f.getBone(`${side}Hand`)];
};

/** Gives an arm back to its clip, where the clip has not taken it back by itself: after the last `reachTo`. */
export function reachEnd(f: Reacher, hand: Hand): void {
  for (const bone of arm(f, hand)) {
    clips(bone);
    kept.delete(bone);
  }
}

/** Turns a bone in the scene's frame (`by`, which may be `q`), whatever its parents are doing. */
function turn(bone: Bone, by: Quaternion): void {
  bone.getWorldQuaternion(world).premultiply(by);
  bone.parent!.getWorldQuaternion(parent).invert();
  bone.quaternion.copy(parent.multiply(world));
  bone.updateWorldMatrix(false, true);
}

/**
 * Takes a hand to a point in the scene, over whatever the clip has made of the arm: call it after `update`, every
 * frame it should hold, and `reachEnd` after the last (and before measuring where the clip alone has the hand). It is
 * the grip point (the middle of the fist) that goes there, the elbow stays on the side the clip has it, and the hand
 * keeps the turn the clip gave it, so a palm held out stays held out. `weight` is how far of the way it goes (0: the
 * arm is left alone), which is how a reach is eased in and out. Past the arm's length the arm is straight toward the
 * point. Gives back how far the grip point still is from where it was sent.
 */
export function reachTo(f: Reacher, hand: Hand, target: Vector3, weight = 1): number {
  const [upper, lower, wrist] = arm(f, hand), grip = f.grips[hand];
  for (const bone of [upper, lower, wrist]) clips(bone);
  const was = [upper, lower, wrist].map((bone, i) => from[i].copy(bone.quaternion));
  upper.parent!.updateWorldMatrix(true, false);
  upper.updateWorldMatrix(false, true);
  upper.getWorldPosition(S);
  lower.getWorldPosition(E);
  wrist.getWorldPosition(W);
  grip.getWorldPosition(G);
  wrist.getWorldQuaternion(handWas);
  goal.copy(G).lerp(target, Math.min(Math.max(weight, 0), 1));
  // where the wrist has to be for the grip point to be there: the hand does not turn
  w1.copy(goal).sub(G).add(W);
  const a = S.distanceTo(E), b = E.distanceTo(W);
  n.copy(w1).sub(S);
  const d = Math.min(Math.max(n.length(), Math.abs(a - b) + 1e-4), (a + b) * 0.999);
  n.normalize();
  // the elbow: in the plane it is in now, at the bend the new distance asks for
  e1.copy(E).sub(S);
  pole.copy(e1).addScaledVector(n, -e1.dot(n));
  if (pole.lengthSq() < 1e-8) pole.set(0, -1, 0).addScaledVector(n, n.y);
  if (pole.lengthSq() < 1e-8) pole.set(0, 0, -1);
  pole.normalize();
  const x = (a * a - b * b + d * d) / (2 * d);
  e1.copy(S).addScaledVector(n, x).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - x * x)));
  w1.copy(S).addScaledVector(n, d);
  turn(upper, q.setFromUnitVectors(u.copy(E).sub(S).normalize(), v.copy(e1).sub(S).normalize()));
  lower.getWorldPosition(E);
  wrist.getWorldPosition(W);
  turn(lower, q.setFromUnitVectors(u.copy(W).sub(E).normalize(), v.copy(w1).sub(E).normalize()));
  lower.getWorldQuaternion(parent).invert();
  wrist.quaternion.copy(parent.multiply(handWas));
  wrist.updateWorldMatrix(false, true);
  [upper, lower, wrist].forEach((bone, i) => keep(bone, was[i]));
  return grip.getWorldPosition(G).distanceTo(goal);
}
