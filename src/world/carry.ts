import { AnimationAction, Bone, Object3D, Quaternion, Vector3 } from 'three';
import type { BoneName } from '../core/bones';
import type { Rig } from '../core/rig';
import type { Hand } from '../hold';
import type { ClipName } from '../anim/clips';
import { reachEnd, reachTo } from '../anim/reach';
import { Carryable, carryWay, CarryWay } from './contact';
import { leanTrunk } from './legs';

/** What carrying needs of a character: a `Flexoid` is one. */
export interface Bearer {
  readonly object: Object3D;
  readonly rig: Rig;
  readonly grips: Record<Hand, Object3D>;
  getBone(name: BoneName): Bone;
  play(name: ClipName, opts?: { fade?: number; speed?: number; at?: number }): AnimationAction;
  gesture(name: ClipName | null, opts?: { fade?: number; part?: 'both' }): AnimationAction | null;
  hold(object: Object3D, hand?: Hand): unknown;
  release(hand: Hand): Object3D | null;
}

const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const P = new Vector3(), G = new Vector3(), fwd = new Vector3(), left = new Vector3(), q = new Quaternion(), UP = new Vector3(0, 1, 0);
/** The moment of `Lift` at which the thing leaves the floor, and of `PickUp` at which the hand closes on it. */
const LIFTS = 0.62, PICKS = 0.9;

/**
 * A thing picked up and carried, by its size and weight against the body's (`carryWay`): a small one in one hand (the
 * `PickUp` clip, then held as anything is held), a box in both arms in front, a big one hugged to the chest (the
 * `Lift` clip, then the arms of `Carry` laid over whatever the legs do, the hands taken to the thing's own sides). The
 * heavier it is the further the trunk leans back from it (or away from it, in one hand). What the legs make of the
 * load is not done here: give `stride` to a `Locomotion`, keep the speed under `pace` times a walk, and let a
 * `Planter` hold the feet; a load is put on and taken off in a moment, so it is laid over the gaits at run time, where
 * a body's own build (`Manner`) is baked into them once.
 *
 *     carrier.take(object, { size, mass, at, yaw, kind: 'carry' });   // standing in front of it
 *     // each frame: carrier.update(dt); flexoid.update(dt); feet.update(dt); carrier.pose();
 *     carrier.put();                                                  // down in front of the feet
 */
export class Carrier {
  way: CarryWay | null = null;
  /** How hard the load is on the one who carries it, 0..1. */
  load = 0;
  /** What is in the arms or on its way there or back; null with empty hands. */
  thing: Object3D | null = null;
  /** In the middle of picking up or putting down: the feet should stay where they are. */
  busy = false;
  /** Degrees the trunk leans back for some other reason (forward, under 0: going up stairs): added to what the load asks. */
  lean = 0;
  /** And to its left, the same way (a shove taken standing). */
  aside = 0;
  private leant = false;
  private what: Carryable | null = null;
  private action: AnimationAction | null = null;
  private stage: 'up' | 'held' | 'down' = 'held';
  private floor = new Vector3();
  private turn = new Quaternion();
  private held = 0;
  /** What the fist closes on: the thing itself hangs under the hand, as a weight does. */
  private fist = new Object3D();
  private play: Bearer['play'];

  constructor(private f: Bearer, play?: Bearer['play']) {
    this.play = play ?? ((name, opts) => f.play(name, opts));
  }

  /** How much of its stride the body takes under the load, and how much of a walk's speed it makes at most (over 1: it can still jog). */
  get stride(): number {
    return this.thing && this.way !== 'hand' ? 1 - 0.4 * this.load : 1 - 0.15 * this.load;
  }
  get pace(): number {
    return !this.thing ? 9 : this.way === 'hand' ? 2.2 - 1.2 * this.load : 1.5 - 0.8 * this.load;
  }

  /** Pick a thing up from where it lies; the character stands facing it, its near side a foot's length ahead. `object` is what is moved. */
  take(object: Object3D, what: Carryable): CarryWay {
    const { way, load } = carryWay(what, this.f.rig.params.height);
    this.way = way;
    this.load = load;
    this.what = what;
    this.thing = object;
    this.stage = 'up';
    this.busy = true;
    this.held = 0;
    object.getWorldPosition(this.floor);
    object.getWorldQuaternion(this.turn);
    this.action = this.play(way === 'hand' ? 'PickUp' : 'Lift', { fade: 0.2 });
    return way;
  }
  /** Put it down in front of the feet. */
  put(): void {
    if (!this.thing || this.busy) return;
    this.stage = 'down';
    this.busy = true;
    if (this.way === 'hand') {
      this.action = this.play('PickUp', { fade: 0.2 });
    } else {
      this.f.gesture(null, { fade: 0.15 });
      this.spot();
      const a = (this.action = this.play('Lift', { fade: 0.15, speed: -1 }));
      a.time = a.getClip().duration;
    }
  }
  /** Let go of it where it is (knocked out of the arms): it is the game's again. */
  drop(): Object3D | null {
    const thing = this.thing;
    if (this.way === 'hand') this.held && this.f.release('R');
    else this.f.gesture(null, { fade: 0.1 });
    this.clear();
    return thing;
  }
  private clear(): void {
    this.thing = this.what = null;
    this.way = null;
    this.load = this.held = 0;
    this.busy = false;
    this.stage = 'held';
    reachEnd(this.f, 'L');
    reachEnd(this.f, 'R');
    leanTrunk(this.f, this.f.object, 0, 0);
  }

  /** Before the flexoid's own `update`. Gives true in the frame the thing is set down and let go of. */
  update(_dt: number): boolean {
    const a = this.action, f = this.f;
    if (!this.thing || !a || this.stage === 'held') return false;
    const t = a.time, d = a.getClip().duration;
    if (this.stage === 'up') {
      if (this.way === 'hand') {
        if (!this.held && t >= PICKS) (f.hold(this.fist, 'R'), (this.held = 1));
        if (t >= d - 1e-3) (this.stage = 'held'), (this.busy = false), this.play('Idle', { fade: 0.2 });
      } else if (t >= d - 1e-3) {
        // the arms go on holding it over whatever the legs do next
        this.stage = 'held';
        this.busy = false;
        f.gesture('Carry', { fade: 0, part: 'both' });
        this.play('Idle', { fade: 0.2 });
      }
      return false;
    }
    // down: the same moves the other way; the thing is on the floor again where the hands leave it
    if (this.way === 'hand') {
      if (this.held && t >= PICKS) {
        f.release('R');
        this.held = 0;
        this.settle(this.thing);
      }
      if (t < d - 1e-3) return false;
    } else if (t > 1e-3) return false;
    this.play('Idle', { fade: 0.2 });
    this.clear();
    return true;
  }
  /** Where a thing put down ends: on the floor ahead of the feet, turned as the body is. */
  private settle(thing: Object3D): void {
    this.spot();
    thing.position.copy(this.floor);
    thing.quaternion.copy(this.turn);
  }
  private spot(): void {
    const root = this.f.object, K = this.f.rig.K, size = this.what!.size;
    root.updateWorldMatrix(true, false);
    const m = root.matrixWorld.elements;
    fwd.set(m[8], 0, m[10]).normalize();
    root.getWorldPosition(P).addScaledVector(fwd, 0.3 * K + size.z / 2);
    P.y += size.y / 2;
    this.floor.copy(P);
    this.turn.setFromAxisAngle(UP, Math.atan2(fwd.x, fwd.z));
  }

  /** After the flexoid's own `update` (and the feet's): the thing where the arms have it, the hands on it, the trunk leaning from it. */
  pose(): void {
    const f = this.f, thing = this.thing, what = this.what;
    if (!thing || !what) {
      if (this.lean || this.aside || this.leant) (f.object.updateWorldMatrix(true, false), leanTrunk(f, f.object, this.lean, this.aside));
      this.leant = !!(this.lean || this.aside);
      return;
    }
    const K = f.rig.K, root = f.object;
    root.updateWorldMatrix(true, false);
    const m = root.matrixWorld.elements;
    fwd.set(m[8], 0, m[10]).normalize();
    left.set(m[0], 0, m[2]).normalize();
    if (this.way === 'hand') {
      // a weight in one hand pulls that shoulder down: the trunk leans the other way
      leanTrunk(f, root, this.lean, this.aside + (this.held ? 2 + 7 * this.load : 0));
      const t = this.action && this.stage !== 'held' ? this.action.time : 9, top = what.size.y / 2 + (what.handle ? 0.08 * K : 0);
      // the hand to its top while it is on the floor; then it hangs under the hand, and no lower than the floor
      if (!this.held) {
        f.getBone('Hips').updateWorldMatrix(true, true);
        if (this.stage !== 'held') reachTo(f, 'R', G.copy(this.floor).setY(this.floor.y + top), ease((t - 0.3) / 0.4) * (1 - ease((t - 1.0) / 0.3)));
        return;
      }
      f.grips.R.getWorldPosition(P).y -= top;
      P.y = Math.max(P.y, root.getWorldPosition(G).y + what.size.y / 2);
      thing.position.copy(P);
      thing.quaternion.setFromAxisAngle(UP, Math.atan2(fwd.x, fwd.z));
      return;
    }
    // how far it is off the floor and into the arms: by the clip that lifts it, forwards or backwards
    const t = this.action && this.stage !== 'held' ? this.action.time : 9;
    const up = this.stage === 'held' ? 1 : ease((t - LIFTS) / 0.7);
    const on = this.stage === 'held' ? 1 : ease((t - 0.2) / 0.35);
    leanTrunk(f, root, (3 + 11 * this.load) * up + this.lean, 0);
    f.getBone('Hips').updateWorldMatrix(true, true);
    // against the belly, its bottom at the hips; a thing that is hugged sits higher, against the chest
    const hug = this.way === 'hug', size = what.size;
    f.getBone(hug ? 'Chest' : 'Spine').getWorldPosition(P);
    P.addScaledVector(fwd, 0.11 * K + size.z / 2).y += hug ? Math.min(0, 0.12 * K - size.y / 2) + 0.02 * K : size.y / 2 - 0.1 * K;
    if (up < 1) P.lerpVectors(this.floor, P, up);
    q.setFromAxisAngle(UP, Math.atan2(fwd.x, fwd.z));
    thing.position.copy(P);
    thing.quaternion.copy(up < 1 ? this.turn.clone().slerp(q, up) : q);
    thing.updateMatrixWorld(true);
    // the hands: at its sides near the bottom, or round onto its far side
    for (const hand of ['L', 'R'] as const) {
      const s = hand === 'L' ? 1 : -1;
      G.set(hug ? s * size.x * 0.32 : s * (size.x / 2 + 0.015 * K), hug ? -size.y * 0.12 : Math.min(-size.y / 2 + 0.07 * K, 0), hug ? size.z / 2 + 0.01 * K : size.z * 0.1);
      reachTo(f, hand, thing.localToWorld(G), on);
    }
  }
}
