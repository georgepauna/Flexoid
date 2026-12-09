import { Bone, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type { Hand } from '../hold';
import type { BoneName } from '../core/bones';

/** What `reachTo` needs of a character: a `Flexoid` is one. */
export interface Reacher {
  getBone(name: BoneName): Bone;
  readonly grips: Record<Hand, Object3D>;
}

const S = new Vector3(), E = new Vector3(), W = new Vector3(), G = new Vector3(), goal = new Vector3();
const n = new Vector3(), pole = new Vector3(), e1 = new Vector3(), w1 = new Vector3(), u = new Vector3(), v = new Vector3();
const bx = new Vector3(), by = new Vector3(), bz = new Vector3(), Y = new Vector3(0, 1, 0), basis = new Matrix4();
/** How much the place an elbow hangs by itself counts against the side the clip has it on, in upper arm lengths: the clip's side wins once its elbow is a hand's breadth off the line from shoulder to wrist. */
const HINGE = 0.25;
/**
 * How far round the line from shoulder to wrist an elbow goes for the sake of the wrist, degrees from where it hangs:
 * in towards the body, and out and up. And the bend of the wrist at which it begins to, and at which it goes all the way.
 */
const SWIVEL = { in: 30, out: 115, from: 12, full: 45 };
const hd = new Vector3(), pw = new Vector3(), hang = new Vector3(), cr = new Vector3();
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

/** The arm as its clip has it, for a look at where the clip alone puts the hand between one `reachTo` and the next (which goes on from there as ever). */
export function reachClear(f: Reacher, hand: Hand): void {
  const [upper, lower, wrist] = arm(f, hand);
  for (const bone of [upper, lower, wrist]) clips(bone);
  upper.parent!.updateWorldMatrix(true, false);
  upper.updateWorldMatrix(false, true);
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
 *
 * `how` is for a hand laid on something: `turn` is the turn the hand is to have in the scene (reached by `weight` as
 * the place is; with `whole`, had as given whatever the weight), `pole` the side the elbow is to be on (a direction in the scene, off the line from shoulder to
 * wrist), and with `wrist` it is the wrist that goes to the point, not the grip.
 *
 * A hand that is to have a `turn` takes the whole arm with it: the elbow goes round the line from shoulder to wrist
 * (out and up, or in to the body: `SWIVEL`) until the forearm lies along the hand as nearly as it can, so that the
 * wrist is left as little to bend as the place allows. With no `pole` given, that is.
 */
export function reachTo(f: Reacher, hand: Hand, target: Vector3, weight = 1, how?: { turn?: Quaternion; pole?: Vector3; wrist?: boolean; whole?: boolean }): number {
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
  const k = Math.min(Math.max(weight, 0), 1);
  if (how?.turn) {
    // the hand turned as asked: the grip point goes round the wrist with it
    G.sub(W).applyQuaternion(q.copy(handWas).invert()).applyQuaternion(handWas.slerp(how.turn, how.whole ? 1 : k)).add(W);
  }
  if (how?.wrist) G.copy(W);
  goal.copy(G).lerp(target, k);
  // where the wrist has to be for the grip point to be there: the hand does not turn
  w1.copy(goal).sub(G).add(W);
  const a = S.distanceTo(E), b = E.distanceTo(W);
  n.copy(w1).sub(S);
  // no nearer than an elbow folds (150 degrees)
  const d = Math.min(Math.max(n.length(), Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(Math.PI / 6))), (a + b) * 0.999);
  n.normalize();
  // the elbow: on the side the clip has it, and where the clip's arm is all but straight (so that it has no side to
  // speak of) where an elbow hangs: down, a little out and back. Without that a straight arm sent to a nearer point folds any way at all.
  const side = hand === 'L' ? 1 : -1;
  f.getBone('Chest').getWorldQuaternion(world);
  // its side in the clip is its side of the clip's own line from shoulder to wrist, carried round to the new line
  e1.copy(E).sub(S);
  v.copy(W).sub(S).normalize();
  pole.copy(e1).addScaledVector(v, -e1.dot(v)).applyQuaternion(q.setFromUnitVectors(v, n));
  u.set(0.35 * side, -1, -0.3).normalize().applyQuaternion(world);
  pole.addScaledVector(u.addScaledVector(n, -u.dot(n)), HINGE * a);
  hang.copy(u);
  if (how?.pole) pole.normalize().lerp(u.copy(how.pole).addScaledVector(n, -how.pole.dot(n)).normalize(), k);
  if (pole.lengthSq() < 1e-8) pole.set(0, -1, 0).addScaledVector(n, n.y);
  if (pole.lengthSq() < 1e-8) pole.set(0, 0, -1);
  pole.normalize();
  const x = (a * a - b * b + d * d) / (2 * d);
  if (how?.turn && !how.pole && k > 0 && hang.lengthSq() > 1e-6) {
    // the hand's own length in the scene, and the side of the line the elbow would be on for the forearm to lie along it
    const r = Math.sqrt(Math.max(0, a * a - x * x));
    hd.set(side, 0, 0).applyQuaternion(handWas);
    pw.copy(hd).addScaledVector(n, -hd.dot(n)).negate();
    const off = pw.length();
    if (off > 0.12 && r > 1e-4) {
      pw.divideScalar(off);
      // how far the wrist is bent as the elbow is, and how far the elbow has to go round to straighten it
      const bent = Math.acos(Math.min(1, Math.max(-1, (d - x) / b * n.dot(hd) - (r / b) * pole.dot(hd)))) * 57.29578;
      const round = Math.atan2(cr.crossVectors(pole, pw).dot(n), pole.dot(pw));
      const want = round * Math.min(1, Math.max(0, (bent - SWIVEL.from) / (SWIVEL.full - SWIVEL.from))) * Math.min(1, (off - 0.12) / 0.2) * k;
      // no further from where an elbow hangs than a shoulder takes it: `out` is the way that lifts it from the body's side
      hang.normalize();
      const sign = Math.sign(cr.crossVectors(n, hang).dot(u.set(side, 0.4, 0).applyQuaternion(world))) || 1;
      const now = Math.atan2(cr.crossVectors(hang, pole).dot(n), hang.dot(pole)) * sign * 57.29578;
      const to = Math.min(Math.max(now, SWIVEL.out), Math.max(Math.min(now, -SWIVEL.in), now + want * sign * 57.29578));
      pole.applyAxisAngle(n, ((to - now) * sign) / 57.29578);
    }
  }
  e1.copy(S).addScaledVector(n, x).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - x * x)));
  w1.copy(S).addScaledVector(n, d);
  // the arm runs along its own x and the elbow folds the forearm towards z, about y alone: a hinge
  u.copy(e1).sub(S).normalize();
  v.copy(w1).sub(e1).normalize();
  const flex = Math.acos(Math.min(Math.max(u.dot(v), -1), 1));
  bx.copy(u).multiplyScalar(side);
  bz.copy(v).addScaledVector(u, -v.dot(u));
  if (bz.lengthSq() < 1e-10) bz.copy(pole).negate();
  bz.normalize();
  by.crossVectors(bz, bx).normalize();
  upper.parent!.getWorldQuaternion(parent).invert();
  upper.quaternion.copy(parent.multiply(q.setFromRotationMatrix(basis.makeBasis(bx, by, bz))));
  lower.quaternion.setFromAxisAngle(Y, -side * flex);
  upper.updateWorldMatrix(false, true);
  lower.getWorldQuaternion(parent).invert();
  wrist.quaternion.copy(parent.multiply(handWas));
  wrist.updateWorldMatrix(false, true);
  [upper, lower, wrist].forEach((bone, i) => keep(bone, was[i]));
  return (how?.wrist ? wrist : grip).getWorldPosition(G).distanceTo(goal);
}
