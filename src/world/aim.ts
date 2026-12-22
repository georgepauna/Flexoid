import { Matrix4, Quaternion, Vector3 } from 'three';
import type { BoneName } from '../core/bones';
import type { Bone, Object3D } from 'three';
import { clampSpine, limiting } from '../anim/limits';
import { clipsOwn, forget, madeOf } from './legs';

/** What an `Aimer` needs of a character: a `Flexoid` is one. */
export interface Aiming {
  readonly object: Object3D;
  readonly grips: Record<'L' | 'R', Object3D>;
  getBone(name: BoneName): Bone;
}

const from = new Quaternion(), want = new Quaternion(), delta = new Quaternion(), root = new Quaternion(), rest = new Quaternion(), qa = new Quaternion(), qb = new Quaternion(), spineWas = new Quaternion(), chestWas = new Quaternion(), before = new Quaternion();
const fwd = new Vector3(), up = new Vector3(), side = new Vector3(), now = new Vector3(), m = new Matrix4();

/**
 * A gun held on its target whatever the legs do: the whole of a body above the hips, arms, gun and head as the clip has
 * them on each other, is turned at the waist until the barrel points where it is told. Laid over `AimGun` (or any clip
 * that has a gun in its hands), standing or as a gesture over a gait, it takes out what the hips put into the barrel and
 * puts in the target:
 *
 *     go.update(dt, speed);                       // Locomotion: Walk, Sneak, StrafeLeft …
 *     flexoid.gesture('AimGun');                  // once: the arms, the trunk and the head over the gait
 *     const aim = new Aimer(flexoid);             // once
 *     flexoid.update(dt);
 *     aim.yaw = …; aim.pitch = …;                 // every frame: degrees to the figure's left, and up
 *     aim.update();
 *     feet.update(dt);                            // a Planter after it, as ever
 *
 * The barrel is then on that line exactly while the waist can follow: 40 degrees up, 60 down, 60 to the left and 15 to the right of where
 * the figure faces (it stands with its left side ahead). Past that it stops where a back stops, and `short` says by how
 * much it misses: turn the figure itself towards what it aims at, as the legs of a gait want anyway.
 */
export class Aimer {
  /** Where the barrel points, degrees from where the figure faces: to its left, and up. */
  yaw = 0;
  pitch = 0;
  /** Leant out of cover: degrees over to its left (minus: to its right), about the line of the barrel, which stays on its target. 25 is far out. */
  lean = 0;
  /** How much of it is laid on, 0 to 1: for easing it in and out with the gesture under it. */
  weight = 1;
  /** By how many degrees the barrel missed what was asked, after the last `update`. */
  short = 0;

  /** `hand`: the one that has the gun (`L` for a left-hander). */
  constructor(private f: Aiming, private hand: 'L' | 'R' = 'R') {}

  /** After `flexoid.update(dt)`, every frame. */
  update(): void {
    const spine = this.f.getBone('Spine'), chest = this.f.getBone('Chest'), grip = this.f.grips[this.hand];
    clipsOwn(spine);
    clipsOwn(chest);
    this.short = 0;
    if (this.weight <= 0) return void (forget(spine), forget(chest));
    this.f.object.updateWorldMatrix(true, true);
    // the way it should lie, in the scene: along the line asked for, upright but for the lean
    this.f.object.getWorldQuaternion(root);
    const D = Math.PI / 180, y = this.yaw * D, p = this.pitch * D, l = -this.lean * D;
    fwd.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
    side.set(Math.cos(y), 0, -Math.sin(y));
    up.crossVectors(fwd, side);
    want.setFromRotationMatrix(m.makeBasis(side, up, fwd)).multiply(qa.setFromAxisAngle(up.set(0, 0, 1), l)).premultiply(root);
    // the way it lies: its barrel, and upright about it (how the clip has the gun laid over is the clip's)
    now.set(0, 0, 1).applyQuaternion(grip.getWorldQuaternion(from)).applyQuaternion(qa.copy(root).invert());
    side.set(now.z, 0, -now.x).normalize();
    up.crossVectors(now, side);
    from.setFromRotationMatrix(m.makeBasis(side, up, now)).premultiply(root);
    delta.copy(want).multiply(from.invert());
    if (this.weight < 1) delta.slerp(rest.identity(), 1 - this.weight);
    // the waist takes half of the turn and the chest the rest of it, and all that hangs on the chest goes along
    spineWas.copy(spine.quaternion);
    chestWas.copy(chest.quaternion);
    const hips = spine.parent!.getWorldQuaternion(qb);
    before.copy(hips).multiply(spine.quaternion).multiply(chest.quaternion);
    want.copy(delta).multiply(before);
    qa.copy(hips).multiply(spine.quaternion);
    spine.quaternion.copy(delta.slerp(rest.identity(), 0.5).multiply(qa)).premultiply(from.copy(hips).invert());
    chest.quaternion.copy(hips).multiply(spine.quaternion).invert().multiply(want);
    if (limiting.on) clampSpine(spine.quaternion, chest.quaternion);
    // what a back would not do
    from.copy(hips).multiply(spine.quaternion).multiply(chest.quaternion);
    this.short = from.angleTo(want) / D;
    if (this.short < 0.01) this.short = 0;
    spine.updateWorldMatrix(false, true);
    madeOf(spine, spineWas);
    madeOf(chest, chestWas);
  }

  /** Gives the trunk back to the clip. */
  release(): void {
    for (const b of ['Spine', 'Chest'] as const) clipsOwn(this.f.getBone(b)), forget(this.f.getBone(b));
  }
}
