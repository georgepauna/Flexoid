import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, DEG, hyp } from '../core/math';
import type { Bone, Object3D } from 'three';
import type { BoneName } from '../core/bones';
import { clipsOwn, forget, turnChest, turnHead } from './legs';

/** What a `Watcher` needs of a character: a `Flexoid` is one. */
export interface Watching {
  readonly object: Object3D;
  getBone(name: BoneName): Bone;
  eyePoint(out?: Vector3, world?: boolean): Vector3;
}

/** How far a head goes for something to look at: to a side of the chest, and up and down from where the clip has it, degrees. */
const SIDE = 85, UP = 40, DOWN = 46;
/** Past so much to a side it is behind, and is let go of; and looked at again once it is less than the other. */
const LOST = 128, FOUND = 110;
/** Where a chest that helps begins to, how much of what is more it takes, and the most. */
const HELPS = { from: 30, share: 0.5, most: 32 };
/** Seconds: the head is nine tenths of the way in 0.16 of them, the chest takes twice as long, and what the clip does with the head counts as where it looks once it has gone on for a while: a nod and a shake stay a nod and a shake. */
const HEAD = 0.07, CHEST = 0.14, KEPT = 0.16;
/** A look that takes its time: the eyes are off this much of it before the head is (seconds at the most), the chest as much again after that; the neck has its share of it. A point that jumps further than `ANEW` metres is another look. */
const LEAD = { share: 0.15, most: 0.15 }, NECK = 0.4, ANEW = 0.3;
/** From standing still to standing still. */
const eased = (k: number): number => ((k = clamp(k, 0, 1)), k * k * k * (10 - 15 * k + 6 * k * k));

const at = new Vector3(), from = new Vector3(), now = new Quaternion(), root = new Quaternion(), back = new Quaternion();
/** `v` on its way to `to`, in about `over` seconds. */
const near = (v: number, to: number, over: number, dt: number): number => (dt > 0 ? (Math.abs((v += (to - v) * (1 - Math.exp(-dt / over)))) < 0.05 && !to ? 0 : v) : v);
const around = (a: number): number => (a > 180 ? a - 360 : a < -180 ? a + 360 : a);

/**
 * A head that follows what is watched, laid over whatever plays: standing, on the move, in a blow, or lying, when it is turned about
 * the way the body lies. It goes 85 degrees to a side of the chest, 40 up and 46 down, and a chest that is asked to helps from 30 on.
 * What is behind is let go of. The eyes are `flexoid.expression.lookAt`'s: a head alone looks past whoever it is turned to.
 *
 *     const eye = new Watcher(flexoid);
 *     eye.on = target;                            // a point in the scene, and it may move
 *     flexoid.update(dt);
 *     feet.update(dt);                            // a Planter before it
 *     eye.update(dt);
 */
export class Watcher {
  /** What is watched, a point in the scene; null: the head goes back to its clip. */
  on: Vector3 | null = null;
  /** How much the chest helps, 0 to 1. */
  chest = 0;
  /** An `Aimer` or a `Pointer` has the trunk in this frame, and ran before: the chest is left to it, and only the head is turned. */
  over = false;
  /** How far the head is turned at this moment: to its left and down, degrees; and the chest to its left. */
  yaw = 0;
  down = 0;
  chestYaw = 0;
  /** The way the clip has the head, in the figure's own frame, and that in the scene. */
  private kept: Quaternion | null = null;
  private readonly frame = new Matrix4();
  private lost = false;
  /** A look that is on its way, in the time it was given: from where the head and the chest were. */
  private way: { t: number; over: number; yaw: number; down: number; chest: number } | null = null;
  private neck = 0;

  constructor(private f: Watching) {}

  /**
   * Looks somewhere else, or nowhere (null), over so many seconds: the eyes at once (`expression.lookAt(point, false, true)`), the head and the
   * neck a moment later, the chest last, and all of them there at the end of it. A point that only moves a little is the same look, so
   * it can be said every frame.
   */
  turn(to: Vector3 | null, over: number): void {
    const anew = to ? !this.on || this.on.distanceTo(to) > ANEW : !!this.on;
    this.on = to;
    if (anew) (this.way = over > 0 ? { t: 0, over, yaw: this.yaw, down: this.down, chest: this.chestYaw } : null), (this.neck = over > 0 ? NECK : this.neck);
  }

  /** After `flexoid.update(dt)`, every frame. */
  update(dt: number): void {
    const { f } = this, head = f.getBone('Head'), chest = f.getBone('Chest');
    if (!this.on && !this.yaw && !this.down && !this.chestYaw) return void ((this.kept = this.way = null), (this.neck = 0));
    if (!this.over) clipsOwn(chest);
    clipsOwn(f.getBone('Neck')), clipsOwn(head);
    f.object.updateWorldMatrix(true, true);
    f.object.getWorldQuaternion(root);
    head.getWorldQuaternion(now).premultiply(back.copy(root).invert());
    f.eyePoint(from);
    // where it is, to the left of and down from the way the clip looks; and a clip that looks elsewhere by and by takes nothing off it
    let to = 0, down = 0, turn = 0, side = 0;
    const seen = (): void => {
      if (!this.on) return;
      at.copy(this.on).sub(from).applyQuaternion(back.copy(root).multiply(this.kept!).invert());
      to = Math.atan2(at.x, at.z) / DEG;
      down = Math.atan2(-at.y, hyp(at.x, at.z)) / DEG;
    };
    if (!this.kept) this.kept = now.clone();
    else if (dt > 0) {
      seen();
      const yaw = to, low = down;
      this.kept.slerp(now, 1 - Math.exp(-dt / KEPT));
      seen();
      if (!this.lost && (this.yaw || this.down)) (this.yaw += around(to - yaw)), (this.down += down - low);
      if (!this.lost && this.way) (this.way.yaw += around(to - yaw)), (this.way.down += down - low);
    }
    seen();
    back.copy(root).multiply(this.kept);
    this.frame.makeRotationFromQuaternion(back);
    if (this.on) {
      this.lost = Math.abs(to) > (this.lost ? FOUND : LOST);
      if (this.lost) to = down = 0;
      else {
        turn = Math.sign(to) * Math.min(HELPS.most, Math.max(0, Math.abs(to) - HELPS.from) * HELPS.share) * (this.over ? 0 : this.chest);
        // (how far round on the chest the clip has it already)
        at.set(0, 0, 1).applyQuaternion(back).applyQuaternion(chest.getWorldQuaternion(now).invert());
        side = Math.atan2(at.x, at.z) / DEG;
      }
    }
    // the head is there first, and comes back on the chest as that gets round under it
    const w = this.way, yaw = (): number => clamp(to - this.chestYaw, Math.min(0, -SIDE - side), Math.max(0, SIDE - side)), low = clamp(down, -UP, DOWN);
    if (w) {
      w.t += dt;
      const lead = Math.min(LEAD.share * w.over, LEAD.most), k = eased((w.t - lead) / (w.over - lead)), after = eased((w.t - 2 * lead) / (w.over - 2 * lead));
      this.chestYaw = w.chest + (turn - w.chest) * after;
      this.yaw = w.yaw + (yaw() - w.yaw) * k;
      this.down = w.down + (low - w.down) * k;
      if (w.t >= w.over) this.way = null;
    } else {
      this.chestYaw = near(this.chestYaw, turn, CHEST, dt);
      this.yaw = near(this.yaw, yaw(), HEAD, dt);
      this.down = near(this.down, low, HEAD, dt);
    }
    // (about the way the head looks from: one that lies turns about its own length)
    const about = { matrixWorld: this.frame };
    turnChest(f, about, this.chestYaw, 0, this.over);
    turnHead(f, about, this.yaw, this.down, this.neck);
  }

  /** Gives the head and the chest back to the clip at once. */
  release(): void {
    this.on = this.kept = this.way = null;
    this.yaw = this.down = this.chestYaw = this.neck = 0;
    this.lost = false;
    for (const b of ['Chest', 'Neck', 'Head'] as const) forget(this.f.getBone(b));
  }
}
