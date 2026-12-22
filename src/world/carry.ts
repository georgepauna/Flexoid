import { AnimationAction, Bone, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type { BoneName } from '../core/bones';
import type { Rig } from '../core/rig';
import { fingerBones } from '../hold';
import type { Hand } from '../hold';
import type { ClipName } from '../anim/clips';
import { Carryable, carryWay, CarryWay } from './contact';
import { handEnd, handTo, leanTrunk } from './legs';
import { hyp } from '../core/math';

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
const S = new Vector3(), E = new Vector3(), W = new Vector3(), n = new Vector3(), u0 = new Vector3(), v0 = new Vector3(), pole = new Vector3(), best = new Vector3(), near = new Vector3();
const bx = new Vector3(), by = new Vector3(), bz = new Vector3(), basis = new Matrix4(), frame = new Quaternion(), inv = new Quaternion(), handTurn = new Quaternion(), half = new Vector3(), c = new Vector3();
const FINGERS = { L: fingerBones('L'), R: fingerBones('R') };
const yawOf = (o: Quaternion) => Math.atan2(2 * (o.w * o.y + o.x * o.z), 1 - 2 * (o.y * o.y + o.x * o.x));
/** How far ahead of the feet the near side of a thing is when it is taken in the arms (the knees of the squat come that far), and in one hand; metres at 1.75 m. */
const AHEAD = 0.43, AHEAD_HAND = 0.3;
/** Half the thickness of an upper arm and a forearm, and how far the wrist is off a face the palm lies on; metres at 1.75 m. */
const UPPER = 0.045, FORE = 0.036, PALM = 0.03;

/** How deep a ball is in a box of half sizes `half` about the origin, `at` in the box's own frame: over 0 it is inside. */
function into(at: Vector3, r: number, half: Vector3): number {
  const dx = Math.abs(at.x) - half.x, dy = Math.abs(at.y) - half.y, dz = Math.abs(at.z) - half.z;
  const out = hyp(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0));
  return r - (out > 0 ? out : Math.max(dx, dy, dz));
}
/** The deepest a limb gets into it: a capsule from `a` to `b`, both in the box's frame. */
function limbInto(a: Vector3, b: Vector3, r: number, half: Vector3): number {
  let deep = -1;
  for (let i = 0; i <= 6; i++) deep = Math.max(deep, into(c.copy(a).lerp(b, i / 6), r, half));
  return deep;
}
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
  /** How the thing lies to the body that took it: turned by this many quarters from square on, and its size as the body sees it (across, high, deep). */
  private quarter = 0;
  private size = new Vector3();
  /** Where round the line from shoulder to wrist each elbow is, radians from where it hangs by itself. */
  private elbow = { L: 0, R: 0 };
  /** How far each hand has been moved along the side towards its shoulder, 0..4. */
  private along = { L: 0, R: 0 };
  /** Too wide for a hand on either side with the elbows clear of it: it lies on the forearms instead, the palms up under it. */
  private under = false;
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

  /**
   * Where to stand to take a thing from the side one is on, and which way to face: square to the nearest of its four
   * sides as seen from `from`, its near side ahead of the feet by what the lift needs.
   */
  static stand(what: Carryable, from: Vector3, height: number, out: { at: Vector3; yaw: number } = { at: new Vector3(), yaw: 0 }): { at: Vector3; yaw: number } {
    const K = height / 1.75, to = Math.atan2(what.at.x - from.x, what.at.z - from.z);
    const k = Math.round((to - what.yaw) / (Math.PI / 2)), deep = k & 1 ? what.size.x : what.size.z;
    out.yaw = what.yaw + (k * Math.PI) / 2;
    const off = deep / 2 + (carryWay(what, height).way === 'hand' ? AHEAD_HAND : AHEAD) * K;
    out.at.set(what.at.x - Math.sin(out.yaw) * off, from.y, what.at.z - Math.cos(out.yaw) * off);
    return out;
  }

  /**
   * Pick a thing up from where it lies; the character stands facing it (`Carrier.stand` says where). It is taken from
   * the side the character is on: turned only as far as squares it to the body, never round. `object` is what is moved.
   */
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
    const root = this.f.object;
    root.updateWorldMatrix(true, false);
    const m = root.matrixWorld.elements, k = Math.round((yawOf(this.turn) - Math.atan2(m[8], m[10])) / (Math.PI / 2));
    this.quarter = (k * Math.PI) / 2;
    this.size.copy(what.size);
    if (k & 1) this.size.set(what.size.z, what.size.y, what.size.x);
    this.elbow.L = this.elbow.R = this.along.L = this.along.R = 0;
    const D = this.f.rig.dims, K = this.f.rig.K;
    this.under = way !== 'hand' && this.size.x / 2 + (PALM + FORE + 0.02) * K > (D.shX + 0.85 * (D.elbowX - D.shX)) * K;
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
    handEnd(this.f, 'L');
    handEnd(this.f, 'R');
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
    const root = this.f.object, K = this.f.rig.K, size = this.size;
    root.updateWorldMatrix(true, false);
    const m = root.matrixWorld.elements;
    fwd.set(m[8], 0, m[10]).normalize();
    root.getWorldPosition(P).addScaledVector(fwd, (this.way === 'hand' ? AHEAD_HAND : AHEAD) * K + size.z / 2);
    P.y += size.y / 2;
    this.floor.copy(P);
    this.turn.setFromAxisAngle(UP, Math.atan2(fwd.x, fwd.z) + this.quarter);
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
        if (this.stage !== 'held') handTo(f, 'R', G.copy(this.floor).setY(this.floor.y + top), ease((t - 0.3) / 0.4) * (1 - ease((t - 1.0) / 0.3)));
        return;
      }
      f.grips.R.getWorldPosition(P).y -= top;
      P.y = Math.max(P.y, root.getWorldPosition(G).y + what.size.y / 2);
      thing.position.copy(P);
      thing.quaternion.setFromAxisAngle(UP, Math.atan2(fwd.x, fwd.z) + this.quarter);
      return;
    }
    // how far it is off the floor and into the arms: by the clip that lifts it, forwards or backwards. It comes up
    // before it comes in: the knees are still under where it will be held
    const t = this.action && this.stage !== 'held' ? this.action.time : 9;
    const up = this.stage === 'held' ? 1 : ease((t - LIFTS) / 0.7), near_ = this.stage === 'held' ? 1 : ease((t - LIFTS - 0.3) / 0.4);
    // the hands come to its sides from outside it, and close on it
    const on = this.stage === 'held' ? 1 : ease((t - 0.06) / 0.22), wide = this.stage === 'held' ? 0 : (1 - ease((t - 0.3) / 0.28)) * 0.09 * K;
    leanTrunk(f, root, (3 + 12 * this.load) * up + this.lean, 0);
    f.getBone('Hips').updateWorldMatrix(true, true);
    // against the belly, its bottom at the hips; a thing that is hugged sits higher, against the chest, and no lower than the thighs let it
    const hug = this.way === 'hug', size = this.size, R = f.rig.params;
    const front = (0.115 * (R.chest ?? 1) + 0.03 * (R.bust ?? 0) + 0.06 * (R.belly ?? 0) + 0.012) * K;
    f.getBone(hug ? 'Chest' : 'Spine').getWorldPosition(P);
    const hips = (f.getBone('LeftUpperLeg').getWorldPosition(G).y + f.getBone('RightUpperLeg').getWorldPosition(S).y) / 2;
    P.y = hug ? Math.max(hips + 0.01 * K + size.y / 2, P.y + Math.min(0.02 * K, 0.14 * K - size.y / 2)) : P.y + size.y / 2 - 0.1 * K;
    // on the forearms: its bottom where they are level, the elbows by the sides
    const armU = f.getBone('LeftUpperArm').getWorldPosition(G).distanceTo(f.getBone('LeftLowerArm').getWorldPosition(S));
    if (this.under) P.y = (G.y + f.getBone('RightUpperArm').getWorldPosition(S).y) / 2 - armU * 0.96 + (FORE + 0.008) * K + size.y / 2;
    P.addScaledVector(fwd, front + size.z / 2);
    if (up < 1) {
      const y = this.floor.y + (P.y - this.floor.y) * up;
      P.lerpVectors(this.floor, P, near_).y = y;
    }
    q.setFromAxisAngle(UP, Math.atan2(fwd.x, fwd.z) + this.quarter);
    thing.position.copy(P);
    thing.quaternion.copy(up < 1 ? this.turn.clone().slerp(q, up) : q);
    thing.updateMatrixWorld(true);
    // the thing as the body sees it: across, high, deep
    frame.copy(thing.quaternion).multiply(q.setFromAxisAngle(UP, -this.quarter));
    inv.copy(frame).invert();
    half.copy(size).multiplyScalar(0.5);
    bx.set(1, 0, 0).applyQuaternion(frame);
    for (const hand of ['L', 'R'] as const) {
      const s = hand === 'L' ? 1 : -1, side = hand === 'L' ? 'Left' : 'Right';
      const upper = f.getBone(`${side}UpperArm`), lower = f.getBone(`${side}LowerArm`), wrist = f.getBone(`${side}Hand`);
      upper.getWorldPosition(S);
      const a = S.distanceTo(lower.getWorldPosition(E)), b = E.distanceTo(wrist.getWorldPosition(W)), long = (a + b) * 0.95;
      // a palm flat on its side, low and near its back; where the arm is too short for that, the place on that side nearest the shoulder
      c.copy(S).sub(P).applyQuaternion(inv);
      const x = s * (half.x + PALM * K + wide);
      W.set(x, hug ? Math.min(Math.max(c.y - 0.3 * K, -half.y + 0.08 * K), half.y - 0.06 * K) : -half.y + Math.min(0.09 * K, half.y), -half.z + Math.min(0.45 * size.z, 0.15 * K));
      near.set(x, Math.min(Math.max(c.y - 0.2 * K, -half.y + 0.04 * K), half.y - 0.04 * K), Math.min(Math.max(c.z + 0.05 * K, -half.z + 0.03 * K), half.z));
      if (this.under) {
        // on the floor nothing gets under it: the hands take its near edge low down, and go under as it comes up
        const ux = Math.sign(c.x) * Math.min(Math.abs(c.x) + 0.02 * K, half.x - 0.05 * K), in_ = ease((up - 0.55) / 0.45), low = -half.y - (FORE + 0.004) * K;
        // (round its bottom edge, not through it)
        if (in_ < 0.5) W.set(ux, -half.y + 0.05 * K, -half.z - PALM * K - wide).lerp(G.set(ux, low, -half.z - PALM * K), in_ * 2);
        else W.set(ux, low, -half.z - PALM * K).lerp(G.set(ux, low, Math.min(c.z + b * 0.97, half.z)), in_ * 2 - 1);
        near.copy(W);
      }
      // the elbow where the arm is least in the thing, and nearest where an arm hangs by itself: out, down and back;
      // and the hand moved towards the shoulder along the side while that leaves the arm in it, or out of reach
      let least = Infinity, angle = 0, far = 0;
      for (let j = 0; j <= 4 && least > 0.25; j++) {
        G.copy(W).lerp(near, j / 4);
        if (c.distanceTo(G) > long && j < 4) continue;
        n.copy(G).sub(c);
        const d = Math.min(n.length(), (a + b) * 0.999), along = (a * a - b * b + d * d) / (2 * d), round = Math.sqrt(Math.max(0, a * a - along * along));
        n.normalize();
        u0.set(0.55 * s, -0.75, -0.35);
        u0.addScaledVector(n, -u0.dot(n)).normalize();
        v0.crossVectors(n, u0);
        for (let i = -9; i <= 9; i++) {
          const th = (i * Math.PI) / 12;
          pole.copy(u0).multiplyScalar(Math.cos(th)).addScaledVector(v0, Math.sin(th));
          E.copy(c).addScaledVector(n, along).addScaledVector(pole, round);
          G.copy(c).addScaledVector(n, d);
          // (not through the body either: an elbow is not behind the back or across the chest)
          const cost = 30 * Math.max(0, limbInto(c, E, UPPER * K, half), limbInto(E, G, FORE * K, half)) + Math.abs(th - this.elbow[hand]) * 0.02 + Math.abs(th) * 0.03 + 4 * Math.max(0, 0.02 * K - s * (E.x - c.x)) + 2 * Math.max(0, E.y - c.y) + 0.06 * Math.abs(j - this.along[hand]);
          if (cost < least) (least = cost), (angle = th), (far = j);
        }
      }
      this.along[hand] += Math.min(Math.max(far - this.along[hand], -0.1), 0.1);
      W.lerp(near, this.along[hand] / 4);
      n.copy(W).sub(c).normalize();
      u0.set(0.55 * s, -0.75, -0.35);
      u0.addScaledVector(n, -u0.dot(n)).normalize();
      v0.crossVectors(n, u0);
      this.elbow[hand] += Math.min(Math.max(angle - this.elbow[hand], -0.2), 0.2);
      best.copy(u0).multiplyScalar(Math.cos(this.elbow[hand])).addScaledVector(v0, Math.sin(this.elbow[hand])).applyQuaternion(frame);
      // the palm to the face, the fingers along it forwards and a little down, the thumb up
      bz.set(0, this.under ? 0 : -0.35, 1).normalize().applyQuaternion(frame);
      by.copy(bx).multiplyScalar(s);
      // (under it the palm is up and the thumb out)
      if (this.under) by.set(0, -1, 0);
      basis.makeBasis(G.copy(bz).multiplyScalar(s), by, E.crossVectors(G, by));
      handTurn.setFromRotationMatrix(basis);
      if (this.under && up < 1) {
        // (at the edge the palm is to its near face, the fingers down)
        basis.makeBasis(G.set(0, -s, 0).applyQuaternion(frame), by.set(0, 0, -1).applyQuaternion(frame), E.copy(bx).multiplyScalar(s));
        handTurn.slerp(q.setFromRotationMatrix(basis), 1 - ease((up - 0.55) / 0.45));
      }
      W.applyQuaternion(frame).add(P);
      handTo(f, hand, W, on, { turn: handTurn, pole: best, wrist: true });
      // a wrist that does not turn far enough to lay the hand flat on it has the fingers in it: the hand comes off it
      // by as much, the shortest way out of it
      let deep = 0.01 * K;
      for (const bone of FINGERS[hand]) {
        c.copy(f.getBone(bone).getWorldPosition(G)).sub(P).applyQuaternion(inv);
        const dx = half.x - Math.abs(c.x), dy = half.y - Math.abs(c.y), dz = half.z - Math.abs(c.z), d = Math.min(dx, dy, dz) + 0.008 * K;
        if (d > deep) (deep = d), n.set(d === dx + 0.008 * K ? Math.sign(c.x) : 0, d === dy + 0.008 * K && d !== dx + 0.008 * K ? Math.sign(c.y) : 0, d === dz + 0.008 * K && d !== dx + 0.008 * K && d !== dy + 0.008 * K ? Math.sign(c.z) : 0);
      }
      if (on > 0 && deep > 0.01 * K) handTo(f, hand, W.addScaledVector(n.applyQuaternion(frame), deep - 0.01 * K), on, { turn: handTurn, pole: best, wrist: true });
    }
  }
}
