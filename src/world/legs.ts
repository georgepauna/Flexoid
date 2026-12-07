import { Bone, Quaternion, Vector3 } from 'three';
import type { BoneName } from '../core/bones';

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
export function forget(bone: Bone): void {
  clipsOwn(bone);
  turned.delete(bone);
  moved.delete(bone);
}

const H = new Vector3(), K = new Vector3(), A = new Vector3(), n = new Vector3(), axis = new Vector3(), to = new Vector3();
const q = new Quaternion(), world = new Quaternion(), parent = new Quaternion(), footWas = new Quaternion();
const was = [new Quaternion(), new Quaternion(), new Quaternion()];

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
 * scene's frame: the sole laid to a slope). Past the leg's length the leg is straight toward the point. Gives back how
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
  lower.getWorldQuaternion(parent).invert();
  foot.quaternion.copy(parent.multiply(footWas));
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

const right = new Vector3(), ahead = new Vector3(), tilt = new Quaternion(), trunk = new Quaternion();
/**
 * Leans the trunk from the waist over what the clip has made of it: `back` degrees backwards (a load in the arms),
 * `aside` degrees to the body's left (away from a pail in the right hand). After `update`, every frame; 0, 0 gives the
 * trunk back to the clip. `root` is the character's own object: its axes are the body's.
 */
export function leanTrunk(f: Legged, root: { matrixWorld: { elements: ArrayLike<number> } }, back: number, aside = 0): void {
  const spine = f.getBone('Spine');
  clipsOwn(spine);
  if (!back && !aside) return void forget(spine);
  const m = root.matrixWorld.elements;
  right.set(m[0], m[1], m[2]).normalize();
  ahead.set(m[8], m[9], m[10]).normalize();
  trunk.copy(spine.quaternion);
  tilt.setFromAxisAngle(right, (-back * Math.PI) / 180).premultiply(q.setFromAxisAngle(ahead, (-aside * Math.PI) / 180));
  spine.parent!.updateWorldMatrix(true, false);
  turnBone(spine, tilt);
  madeOf(spine, trunk);
}

const up = new Vector3(), chestWas = new Quaternion();
/**
 * Turns the chest over what the clip has made of it: `yaw` degrees to the body's left about the vertical (a shoulder
 * taken back out of someone's way), `aside` degrees leant to its left. The chest, not the waist, so that it sits on
 * top of `leanTrunk`. After `update`, every frame; 0, 0 gives the chest back to the clip.
 */
export function turnChest(f: Legged, root: { matrixWorld: { elements: ArrayLike<number> } }, yaw: number, aside = 0): void {
  const chest = f.getBone('Chest');
  clipsOwn(chest);
  if (!yaw && !aside) return void forget(chest);
  const m = root.matrixWorld.elements;
  up.set(m[4], m[5], m[6]).normalize();
  ahead.set(m[8], m[9], m[10]).normalize();
  chestWas.copy(chest.quaternion);
  tilt.setFromAxisAngle(up, (yaw * Math.PI) / 180).premultiply(q.setFromAxisAngle(ahead, (-aside * Math.PI) / 180));
  chest.parent!.updateWorldMatrix(true, false);
  turnBone(chest, tilt);
  madeOf(chest, chestWas);
}

/** Turns the head over what the clip has made of it, to look at someone: `yaw` degrees to the body's left, `down` degrees. As `turnChest`. */
export function turnHead(f: Legged, root: { matrixWorld: { elements: ArrayLike<number> } }, yaw: number, down = 0): void {
  const head = f.getBone('Head');
  clipsOwn(head);
  if (!yaw && !down) return void forget(head);
  const m = root.matrixWorld.elements;
  up.set(m[4], m[5], m[6]).normalize();
  right.set(m[0], m[1], m[2]).normalize();
  chestWas.copy(head.quaternion);
  tilt.setFromAxisAngle(up, (yaw * Math.PI) / 180).multiply(q.setFromAxisAngle(right, (down * Math.PI) / 180));
  head.parent!.updateWorldMatrix(true, false);
  turnBone(head, tilt);
  madeOf(head, chestWas);
}
