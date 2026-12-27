import { Bone, Quaternion, Vector3 } from 'three';
import type { BoneName } from '../core/bones';
import type { Hand } from '../hold';
import { ankleTurn, ANKLE_TURN, hipRoll, easeWrist, forearmTakes, clampFoot, clampForearm, clampNeck, clampSpine, eased, HIP_STRAIGHT, limiting, rangeOf, rollMost, STRAIGHT, wristStrain } from '../anim/limits';
import { elbowOf, Reacher, reachClear, reachEnd, reachTo } from '../anim/reach';

/** What the run-time posing here needs of a character: a `Flexoid` is one. */
export interface Legged {
  getBone(name: BoneName): Bone;
}
export type Side = 'L' | 'R';

/**
 * What the clip had made of a bone and what was made of it here. A mixer writes a bone only when the clip's value
 * changes, so on a clip that stands still the last frame's change would still be in the bone, and the next laid on it.
 */
const turned = new WeakMap<Bone, { clip: Quaternion; ours: Quaternion }>();
const moved = new WeakMap<Bone, { clip: Vector3; ours: Vector3 }>();
/** Gives a bone back to its clip where the clip has not taken it back by itself. Call before reading what the clip made of it. */
export function clipsOwn(bone: Bone): void {
  const q = turned.get(bone), p = moved.get(bone);
  if (q && bone.quaternion.equals(q.ours)) bone.quaternion.copy(q.clip);
  if (p && bone.position.equals(p.ours)) bone.position.copy(p.clip);
}
/** Notes what was made of a bone here, and what the clip had: `was` is its turn (or its place) before the change. */
export function madeOf(bone: Bone, was: Quaternion | Vector3): void {
  if (was instanceof Quaternion) {
    const k = turned.get(bone) ?? { clip: new Quaternion(), ours: new Quaternion() };
    k.clip.copy(was);
    k.ours.copy(bone.quaternion);
    turned.set(bone, k);
  } else {
    const k = moved.get(bone) ?? { clip: new Vector3(), ours: new Vector3() };
    k.clip.copy(was);
    k.ours.copy(bone.position);
    moved.set(bone, k);
  }
}
/** What the clip had made of a bone, also while something is laid over it here. */
const clipOf = (bone: Bone): Quaternion => {
  const q = turned.get(bone);
  return q && bone.quaternion.equals(q.ours) ? q.clip : bone.quaternion;
};
/** Whether a bone is still as it was last made here (`madeOf`): neither its clip nor anything else has written it since. */
export function stillOurs(bone: Bone): boolean {
  const q = turned.get(bone), p = moved.get(bone);
  return !!(q || p) && (!q || bone.quaternion.equals(q.ours)) && (!p || bone.position.equals(p.ours));
}
export function forget(bone: Bone): void {
  clipsOwn(bone);
  turned.delete(bone);
  moved.delete(bone);
}

const H = new Vector3(), K = new Vector3(), A = new Vector3(), n = new Vector3(), axis = new Vector3(), to = new Vector3();
const q = new Quaternion(), world = new Quaternion(), parent = new Quaternion(), footWas = new Quaternion();
const was = [new Quaternion(), new Quaternion(), new Quaternion()], kept = new Quaternion();
/** What the last `stepTo` left undone: how far short of the turn it was sent the foot is, radians about the scene's up (the leg has no more to give). */
export const stepped = { short: 0 };

/** Turns a bone in the scene's frame, whatever its parents are doing. */
export function turnBone(bone: Bone, by: Quaternion): void {
  bone.getWorldQuaternion(world).premultiply(by);
  bone.parent!.getWorldQuaternion(parent).invert();
  bone.quaternion.copy(parent.multiply(world));
  bone.updateWorldMatrix(false, true);
}

export const leg = (f: Legged, side: Side): [Bone, Bone, Bone] => {
  const s = side === 'L' ? 'Left' : 'Right';
  return [f.getBone(`${s}UpperLeg`), f.getBone(`${s}LowerLeg`), f.getBone(`${s}Foot`)];
};

/** Gives a leg back to its clip: after the last `stepTo`. */
export function stepEnd(f: Legged, side: Side): void {
  for (const bone of leg(f, side)) forget(bone);
}

/**
 * Takes an ankle to a point in the scene, over whatever the clip has made of the leg: after `update`, every frame it
 * should hold, and `stepEnd` after the last. The knee bends in the plane the clip has it in (it goes on pointing where
 * it pointed), and the foot keeps the turn the clip gave it, or is turned on from that by `turn` (a quaternion in the
 * scene's frame: the sole laid to a slope, a foot that stays as the body turns over it). A foot turned further from
 * its shin than an ankle turns has the thigh turned in its socket after it, knee and all, as far as the hip goes;
 * what neither gives is left in `stepped.short`. Past the leg's length the leg is straight toward the point. Gives back how
 * far the ankle still is from where it was sent. The bones' world matrices must be up to date for the leg's parent.
 */
export function stepTo(f: Legged, side: Side, ankle: Vector3, turn?: Quaternion): number {
  const [upper, lower, foot] = leg(f, side);
  [upper, lower, foot].forEach((bone, i) => (clipsOwn(bone), was[i].copy(bone.quaternion)));
  upper.updateWorldMatrix(false, true);
  upper.getWorldPosition(H);
  lower.getWorldPosition(K);
  foot.getWorldPosition(A);
  foot.getWorldQuaternion(footWas);
  const a = H.distanceTo(K), b = K.distanceTo(A);
  const d = Math.min(Math.max(H.distanceTo(ankle), Math.abs(a - b) + 0.02 * (a + b)), (a + b) * 0.999);
  // the knee: opened or closed about the axis it is bent on, to make the leg as long as the way to the point
  const thigh = n.copy(K).sub(H).normalize(), shin = to.copy(A).sub(K).normalize();
  axis.crossVectors(thigh, shin);
  if (axis.lengthSq() < 1e-8) axis.set(1, 0, 0).applyQuaternion(upper.getWorldQuaternion(world));
  axis.normalize();
  const bent = Math.acos(Math.min(Math.max(thigh.dot(shin), -1), 1));
  const want = Math.PI - Math.acos(Math.min(Math.max((a * a + b * b - d * d) / (2 * a * b), -1), 1));
  turnBone(lower, q.setFromAxisAngle(axis, want - bent));
  // and the whole leg swung at the hip until the ankle is on the line to it
  foot.getWorldPosition(A);
  n.copy(A).sub(H).normalize();
  to.copy(ankle).sub(H).normalize();
  turnBone(upper, q.setFromUnitVectors(n, to));
  if (turn) footWas.premultiply(turn);
  const put = () => foot.quaternion.copy(lower.getWorldQuaternion(parent).invert().multiply(footWas));
  put();
  stepped.short = 0;
  if (limiting.on) {
    // (the ankle is left turned as the clip has it, where that is a turn an ankle makes)
    const round = ankleTurn(foot.quaternion), over = round - Math.min(Math.max(ankleTurn(was[2]), -ANKLE_TURN), ANKLE_TURN);
    if (turn && Math.abs(over) > 0.05) {
      // the hip first: the leg turned about the line from hip to ankle, which leaves the ankle where it is
      const hr = rangeOf('hip', 'roll'), r0 = hipRoll(upper.quaternion, side === 'R');
      n.copy(foot.getWorldPosition(A)).sub(H).normalize();
      kept.copy(upper.quaternion);
      turnBone(upper, q.setFromAxisAngle(n, -over / DEG));
      const r1 = hipRoll(upper.quaternion, side === 'R'), most = Math.min(Math.max(r1, hr.min + 2), hr.max - 2);
      if (most !== r1) {
        upper.quaternion.copy(kept);
        turnBone(upper, q.setFromAxisAngle(n, (-over / DEG) * (Math.abs(r1 - r0) > 1e-3 ? Math.min(1, Math.max(0, (most - r0) / (r1 - r0))) : 0)));
      }
      put();
    }
    // (a shin laid over further than its ankle bends takes the sole with it: down a steep slope at a run it does)
    if (clampFoot(foot.quaternion, s2.identity(), !!turn) && turn) {
      foot.updateWorldMatrix(false, true);
      q.copy(footWas).multiply(foot.getWorldQuaternion(world).invert());
      stepped.short = 2 * Math.atan2(q.y, q.w);
      if (stepped.short > Math.PI) stepped.short -= 2 * Math.PI;
      else if (stepped.short < -Math.PI) stepped.short += 2 * Math.PI;
    }
  }
  foot.updateWorldMatrix(false, true);
  [upper, lower, foot].forEach((bone, i) => madeOf(bone, was[i]));
  return foot.getWorldPosition(A).distanceTo(ankle);
}

const P = new Vector3(), place = new Vector3();
/** Moves a bone by a step in the scene's frame (the hips let down so both feet reach), over what the clip has it at. */
export function shiftBone(bone: Bone, by: Vector3): void {
  clipsOwn(bone);
  place.copy(bone.position);
  bone.parent!.updateWorldMatrix(true, false);
  bone.getWorldPosition(P).add(by);
  bone.position.copy(bone.parent!.worldToLocal(P));
  bone.updateWorldMatrix(false, true);
  madeOf(bone, place);
}

const right = new Vector3(), ahead = new Vector3(), up = new Vector3(), tilt = new Quaternion(), trunk = new Quaternion();
/** Whatever says which way a body's left, up and ahead are in the scene: the character's own object, or a frame made for it. */
export type Framed = { matrixWorld: { elements: ArrayLike<number> } };
/**
 * Leans the trunk from the waist over what the clip has made of it: `back` degrees backwards (a load in the arms),
 * `aside` degrees to the body's left (away from a pail in the right hand), and turns it there `turn` degrees to its
 * left before it leans (a body that turns to someone where its feet cannot), about the up of `about` where that is
 * not the root's (one that lies turns about its own length). After `update`, every frame; all 0 gives the trunk back
 * to the clip. `root` is the character's own object: its axes are the body's.
 */
const s1 = new Quaternion(), s2 = new Quaternion();
/**
 * Two bones that make one joint between them (the waist and the chest, the neck and the head), one of them just
 * turned here over its clip: turned back until the two together are no further round than the joint goes
 * (`JOINT_LIMITS`). What is laid over a clip adds to what the clip already does, and it is the sum that a body has to
 * be able to do. `first`: it is the first of the two that was turned, and gives.
 */
function within(a: Bone, b: Bone, clamp: (a: Quaternion, b: Quaternion) => boolean, first = false): void {
  if (!limiting.on || !clamp(s1.copy(a.quaternion), s2.copy(b.quaternion))) return;
  // (the clamp shares the turn between the two as it sees fit: here only the one that was turned moves)
  s1.multiply(s2);
  if (first) a.quaternion.copy(s1.multiply(s2.copy(b.quaternion).invert()));
  else b.quaternion.copy(s2.copy(a.quaternion).invert().multiply(s1));
  (first ? a : b).updateWorldMatrix(false, true);
}
export function leanTrunk(f: Legged, root: Framed, back: number, aside = 0, turn = 0, about: Framed = root): void {
  const spine = f.getBone('Spine');
  clipsOwn(spine);
  if (!back && !aside && !turn) return void forget(spine);
  const m = root.matrixWorld.elements, a = about.matrixWorld.elements;
  right.set(m[0], m[1], m[2]).normalize();
  ahead.set(m[8], m[9], m[10]).normalize();
  trunk.copy(spine.quaternion);
  tilt.setFromAxisAngle(right, (-back * Math.PI) / 180).premultiply(q.setFromAxisAngle(ahead, (-aside * Math.PI) / 180));
  if (turn) tilt.multiply(q.setFromAxisAngle(up.set(a[4], a[5], a[6]).normalize(), (turn * Math.PI) / 180));
  spine.parent!.updateWorldMatrix(true, false);
  turnBone(spine, tilt);
  within(spine, f.getBone('Chest'), clampSpine, true);
  madeOf(spine, trunk);
}

const chestWas = new Quaternion();
/**
 * Turns the chest over what the clip has made of it: `yaw` degrees to the body's left about the vertical (a shoulder
 * taken back out of someone's way), `aside` degrees leant to its left. The chest, not the waist, so that it sits on
 * top of `leanTrunk`. After `update`, every frame; 0, 0 gives the chest back to the clip. `over`: on top of what has been
 * laid on the chest in this frame already (an `Aimer`), which stays.
 */
export function turnChest(f: Legged, root: Framed, yaw: number, aside = 0, over = false): void {
  const chest = f.getBone('Chest');
  if (!over) clipsOwn(chest);
  if (!yaw && !aside) return over ? undefined : void forget(chest);
  const m = root.matrixWorld.elements;
  up.set(m[4], m[5], m[6]).normalize();
  ahead.set(m[8], m[9], m[10]).normalize();
  chestWas.copy(clipOf(chest));
  tilt.setFromAxisAngle(up, (yaw * Math.PI) / 180).premultiply(q.setFromAxisAngle(ahead, (-aside * Math.PI) / 180));
  chest.parent!.updateWorldMatrix(true, false);
  turnBone(chest, tilt);
  within(f.getBone('Spine'), chest, clampSpine);
  madeOf(chest, chestWas);
}

/** Turns the head over what the clip has made of it, to look at someone: `yaw` degrees to the body's left, `down` degrees. As `turnChest`. `share`: how much of that is the neck's, 0 to 1. */
export function turnHead(f: Legged, root: Framed, yaw: number, down = 0, share = 0): void {
  const head = f.getBone('Head'), neck = f.getBone('Neck');
  clipsOwn(head), clipsOwn(neck);
  if (!yaw && !down) return forget(head), forget(neck);
  const m = root.matrixWorld.elements;
  up.set(m[4], m[5], m[6]).normalize();
  right.set(m[0], m[1], m[2]).normalize();
  const turned = (k: number) => new Quaternion().setFromAxisAngle(up, (k * yaw * Math.PI) / 180).multiply(q.setFromAxisAngle(right, (k * down * Math.PI) / 180));
  tilt.copy(turned(1));
  if (share > 0) {
    const part = turned(share);
    chestWas.copy(neck.quaternion);
    neck.parent!.updateWorldMatrix(true, false);
    turnBone(neck, part);
    madeOf(neck, chestWas);
    tilt.multiply(part.invert());
  }
  chestWas.copy(head.quaternion);
  head.parent!.updateWorldMatrix(true, false);
  turnBone(head, tilt);
  within(neck, head, clampNeck);
  madeOf(head, chestWas);
}

const roll = new Quaternion(), l0 = new Quaternion(), h0 = new Quaternion(), handTurn = new Quaternion(), AX = new Vector3(1, 0, 0);
const gripWas = new Vector3(), gripNow = new Vector3(), swungFrom = new Vector3(), swungTo = new Vector3();
/** What `handTo` made of a forearm and a hand after `reachTo` was done with them, and what `reachTo` had left. */
const fitted = new WeakMap<Bone, { reach: Quaternion; ours: Quaternion }>();
function unfit(bone: Bone): void {
  const k = fitted.get(bone);
  if (k && bone.quaternion.equals(k.ours)) bone.quaternion.copy(k.reach);
}
/**
 * A forearm and a hand that `reachTo` has laid, made into what an arm does: the hand is turned over by the forearm
 * (which `reachTo` leaves to the wrist alone), all of it, so that the wrist only bends, the hand staying as it is in
 * the scene; a bend that is more than a wrist takes easily (`WRIST_EASY`; with `firm`, more than it takes at all) is
 * taken off the hand. Gives true if the hand had to give.
 */
function fit(right: boolean, lower: Bone, wrist: Bone, firm: boolean): boolean {
  forearmTakes(lower.quaternion, wrist.quaternion);
  let gave = !firm && easeWrist(right, wrist.quaternion);
  if (wristStrain(right, lower.quaternion, wrist.quaternion) > 0 && clampForearm(right, lower.quaternion, wrist.quaternion)) gave = true;
  lower.updateWorldMatrix(false, true);
  return gave;
}
/**
 * `reachTo`, for a hand laid on a thing in the world (a rung, an edge, the side of a box): the hand goes there with a
 * forearm and a wrist a body has. Where the turn the hand was to have asks more of the wrist than it gives, it is the
 * hand's turn that changes and the grip that still goes to the place, not the hand that is left short of it. End with
 * `handEnd`, not `reachEnd`.
 *
 * The arm is solved as a whole for the hand: the elbow goes round to where the forearm lies along the hand
 * (`reachTo`), the forearm turns the hand over, and the wrist bends what is left. `firm` says the turn is one the
 * hand has to have (it lies on something that does not move for it, or what it holds has to stay the way up it is):
 * the wrist then bends as far as a wrist bends before the hand gives. Otherwise it gives at what a wrist bends to
 * easily, and what is in the hand goes with it.
 *
 * On its way (a `weight` short of 1) the hand comes round on its own forearm: the wrist is as far between how the
 * clip bends it and how it is bent there as the hand is between the two places, and the forearm has turned over that
 * much. Going from the one turn to the other in the scene, while the arm under the hand swings, would take the wrist
 * through bends that neither end has.
 *
 * `near` and `most`: the side the elbow was on in the frame before (what `elbowOf` said after that frame's `handTo`)
 * and how far round from it it may be in this one, radians: whoever solves an arm frame after frame says so, and the
 * elbow then swings to a new side over some frames where the place asks it far round at a stroke. It is what the
 * whole of the solve comes to that is held to that, not each pass of it: the arm is solved free, and where that has
 * the elbow further round than it may go, solved again with the elbow where it gets to (`pin`). So an arm that has
 * come to rest is the same arm however little time a frame has, and with `most` 0 (a game that is paused) it is the
 * arm of the frame before.
 */
export function handTo(f: Reacher, hand: Hand, target: Vector3, weight = 1, how?: { turn?: Quaternion; pole?: Vector3; wrist?: boolean; firm?: boolean; whole?: boolean; again?: boolean; pin?: Vector3; near?: Vector3; most?: number }): number {
  if (how?.near && how.most !== undefined) {
    const free = { ...how, near: undefined, most: undefined }, left = handTo(f, hand, target, weight, free), e = elbowOf(f, hand);
    if (!e || weight <= 0 || swungFrom.copy(how.near).addScaledVector(e.line, -how.near.dot(e.line)).lengthSq() < 1e-6) return left;
    const round = Math.atan2(swungTo.crossVectors(swungFrom.normalize(), e.side).dot(e.line), swungFrom.dot(e.side));
    // (the same side, to what a sum leaves over: the free solve stands, which a second one pinned to its own end would not give again)
    if (Math.abs(round) <= how.most + 1e-5) return left;
    return handTo(f, hand, target, weight, { ...free, pin: swungTo.copy(swungFrom).applyAxisAngle(e.line, Math.sign(round) * how.most) });
  }
  const side = hand === 'L' ? 'Left' : 'Right', lower = f.getBone(`${side}LowerArm`), wrist = f.getBone(`${side}Hand`);
  unfit(lower), unfit(wrist);
  if (how?.turn && !how.whole && limiting.on && weight > 0 && weight < 1) {
    reachClear(f, hand);
    const clip = wrist.quaternion.clone();
    // (how the hand is there, which is no frame of the way: not held to where the elbow is on the way)
    handTo(f, hand, target, 1, { ...how, pin: undefined });
    const there = wrist.quaternion.clone(), k = fitted.get(lower)!, over = k.reach.clone().invert().multiply(k.ours);
    unfit(lower), unfit(wrist), reachClear(f, hand);
    reachTo(f, hand, target, weight, how);
    const turn = lower.getWorldQuaternion(new Quaternion()).multiply(new Quaternion().slerp(over, weight)).multiply(clip.slerp(there, weight));
    reachClear(f, hand);
    return handTo(f, hand, target, weight, { ...how, turn, whole: true, again: true });
  }
  let left = reachTo(f, hand, target, weight, how);
  if (!limiting.on || weight <= 0) return left;
  l0.copy(lower.quaternion), h0.copy(wrist.quaternion);
  const reach = [l0.clone(), h0.clone()];
  const firm = how?.firm !== false;
  const grip = f.grips[hand];
  for (let i = 0; ; i++) {
    grip.getWorldPosition(gripWas);
    if (!fit(hand === 'R', lower, wrist, firm)) break;
    // (what the wrist cannot do of the turn takes the grip off the place: by little, once the arm has been solved for
    // the turn the hand can have, and what is left after a few goes at it is what the hand is short)
    const off = how?.wrist ? 0 : grip.getWorldPosition(gripNow).distanceTo(gripWas);
    if (i && (off < 0.01 || i === 3)) {
      left += off;
      break;
    }
    // again, with the turn the hand can have: the grip goes round the wrist with it, and the arm after the grip
    wrist.getWorldQuaternion(handTurn);
    lower.quaternion.copy(reach[0]), wrist.quaternion.copy(reach[1]);
    left = reachTo(f, hand, target, weight, { ...how, turn: handTurn, again: true });
    reach[0].copy(lower.quaternion), reach[1].copy(wrist.quaternion);
  }
  [lower, wrist].forEach((bone, i) => {
    const k = fitted.get(bone) ?? { reach: new Quaternion(), ours: new Quaternion() };
    k.reach.copy(reach[i]), k.ours.copy(bone.quaternion);
    fitted.set(bone, k);
  });
  return left;
}
/** The arm as its clip has it, between one `handTo` and the next: to see where the clip alone has the hand. */
export function handClear(f: Reacher, hand: Hand): void {
  const side = hand === 'L' ? 'Left' : 'Right';
  unfit(f.getBone(`${side}LowerArm`)), unfit(f.getBone(`${side}Hand`));
  reachClear(f, hand);
}
/** Gives an arm `handTo` had back to its clip. */
export function handEnd(f: Reacher, hand: Hand): void {
  const side = hand === 'L' ? 'Left' : 'Right';
  for (const bone of [f.getBone(`${side}LowerArm`), f.getBone(`${side}Hand`)]) (unfit(bone), fitted.delete(bone));
  reachEnd(f, hand);
  // (and what `armWithin` made of it)
  for (const bone of [f.getBone(`${side}LowerArm`), f.getBone(`${side}Hand`)]) forget(bone);
}
/**
 * An arm as its clips have it made into what an arm does, where a clip faded into another leaves it otherwise (two
 * elbows each folded on its own axis, mixed, are an elbow bent sideways). Call after `update`, each frame it is to hold.
 */
export function armWithin(f: Legged, hand: Hand): void {
  const side = hand === 'L' ? 'Left' : 'Right', lower = f.getBone(`${side}LowerArm`), wrist = f.getBone(`${side}Hand`);
  clipsOwn(lower), clipsOwn(wrist);
  if (!limiting.on) return;
  l0.copy(lower.quaternion), h0.copy(wrist.quaternion);
  if (!clampForearm(hand === 'R', lower.quaternion, wrist.quaternion)) return void (forget(lower), forget(wrist));
  madeOf(lower, l0), madeOf(wrist, h0);
  lower.updateWorldMatrix(false, true);
}

const DEG = 180 / Math.PI, DOWN = new Vector3(0, -1, 0), AY = new Vector3(0, 1, 0);
const tq = new Quaternion(), tw = new Quaternion(), hd = new Vector3();
/** A right-hand bone seen as the left one, and back: the same joint, mirrored. */
const mirrored = (from: Quaternion, out: Quaternion): Quaternion => out.set(from.x, -from.y, -from.z, from.w);
/**
 * A thigh against its pelvis brought into what a hip does (`limits.ts` reads it the same way): how far forward or back,
 * how far out or across, and how far turned about itself. `knee`: how far the knee is bent, degrees; straight, the back
 * of the thigh stops the hip sooner. Gives true if it moved it.
 */
export function clampHip(right: boolean, thigh: Quaternion, knee: number): boolean {
  const t = right ? mirrored(thigh, tq) : tq.copy(thigh);
  tw.set(0, t.y, 0, t.w);
  if (tw.lengthSq() < 1e-12) tw.identity();
  else tw.normalize();
  if (tw.w < 0) tw.set(0, -tw.y, 0, -tw.w);
  const roll = 2 * Math.atan2(tw.y, tw.w) * DEG;
  hd.copy(DOWN).applyQuaternion(t.multiply(tw.invert()));
  // (a knee near enough straight to be read as straight is taken for it)
  const fr = rangeOf('hip', 'flex'), or = rangeOf('hip', 'out'), rr = rangeOf('hip', 'roll'), most = knee < STRAIGHT + 12 ? HIP_STRAIGHT : fr.max;
  let flex = Math.atan2(hd.z, -hd.y) * DEG;
  // (past straight up it is the nearer end of the range it goes to)
  if (flex < (most + fr.min - 360) / 2) flex += 360;
  const out = Math.asin(Math.min(1, Math.max(-1, hd.x))) * DEG;
  const f1 = eased(flex, fr.min, most), o1 = eased(out, or.min, or.max), r1 = eased(roll, rr.min, rollMost(flex, knee));
  if (Math.abs(f1 - flex) + Math.abs(o1 - out) + Math.abs(r1 - roll) < 1e-4) return false;
  hd.set(Math.sin(o1 / DEG), -Math.cos(o1 / DEG) * Math.cos(f1 / DEG), Math.cos(o1 / DEG) * Math.sin(f1 / DEG));
  t.setFromUnitVectors(DOWN, hd).multiply(tw.setFromAxisAngle(AY, r1 / DEG));
  if (right) mirrored(t, thigh);
  else thigh.copy(t);
  return true;
}
/**
 * A thigh as its clips have it made into what a hip does, where a clip faded into another leaves it otherwise. Call
 * after `update`, each frame it is to hold.
 */
export function legWithin(f: Legged, side: Side): void {
  const [upper, lower] = leg(f, side);
  clipsOwn(upper);
  if (!limiting.on) return;
  l0.copy(upper.quaternion);
  if (!clampHip(side === 'R', upper.quaternion, 2 * Math.atan2(lower.quaternion.x, lower.quaternion.w) * DEG)) return void forget(upper);
  madeOf(upper, l0);
  upper.updateWorldMatrix(false, true);
}
