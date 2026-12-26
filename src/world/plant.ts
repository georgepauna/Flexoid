import { Bone, Object3D, Quaternion, Vector3 } from 'three';
import type { BoneName } from '../core/bones';
import type { Rig } from '../core/rig';
import { Contact, FLAT, Stairs, Terrain } from './contact';
import { clipsOwn, forget, leg, shiftBone, Side, madeOf, stepped, stepTo, stillOurs, turnBone } from './legs';
import { clampFoot, limiting } from '../anim/limits';
import { hyp } from '../core/math';

/** What a `Planter` needs of a character: a `Flexoid` is one. */
export interface Planted {
  readonly object: Object3D;
  readonly rig: Rig;
  getBone(name: BoneName): Bone;
}

interface Foot {
  side: Side;
  bones: [Bone, Bone, Bone];
  toes: Bone;
  /** Down, on which of its two points, and where in the scene that point is held. */
  down: boolean;
  pivot: 'heel' | 'ball';
  lock: Vector3;
  /** How far the foot is from where the clip has it: held there while it is down, let go of once it is up. */
  off: Vector3;
  /** The ground under it above the floor the clip was drawn on. */
  lift: number;
  ease: Vector3;
  /** Where its ball and its heel were left a frame ago, and how far the sole is turned from where the clip has it. */
  ballAt: Vector3;
  heelAt: Vector3;
  twist: number;
  /** The leg has no more turn to give and the foot is coming round on the point it stands on, the other end of the sole let up: 0 to 1. */
  spin: number;
  /** Seconds since it came down. */
  since: number;
  /** Its leg has run out with the sole flat, on such ground: it goes on over the ball. */
  short: boolean;
  /** On ground that is not the clip's level floor. */
  rough: boolean;
  /** Pushed off further than the clip does, the leg being too short for the place it stands on behind the body: the heel up by so much more, radians. */
  push: number;
  /** From the ankle to the point the foot is held by. */
  arm: Vector3;
  /** How the sole is laid over from level: to the slope it stands on, or is coming down on. */
  tilt: Quaternion;
  /** A foot let up to be put down again nearer the body: seconds left of that, and where it goes. */
  shuffle: number;
  /** Where the clip had the point, in the body's own frame, a frame ago: whether the clip itself is moving the foot. */
  was: Vector3;
  /** The turn of the body when the foot came down: what it has turned since, the sole has not. */
  yaw: number;
  /** How the clip moved the point over the floor while it stood on it, in the body's own frame, metres a second. */
  vel: Vector3;
  /** The clip has begun to swing it forward though the toes still skim the floor: it is not held. */
  swing: boolean;
  /** It has left uneven ground and the clip still has its toes on the floor: it does not come down there again. */
  left: boolean;
  /** Where the clip had the ankle, the same way. */
  ankle: Vector3;
  /** Which point `was` is of, and whether it is of the frame before (not of a body just put here). */
  point: 'heel' | 'ball';
  known: boolean;
  /** How far it is lifted clear of the floor while it is let go with the toes still on it. */
  rise: number;
  contact: Contact;
}

const A = new Vector3(), T = new Vector3(), P = new Vector3(), v = new Vector3(), by = new Vector3(), hip = new Vector3(), local = new Vector3(), gone = new Vector3();
const H = new Vector3(), n = new Vector3(), d = new Vector3(), e = new Vector3(), fore = new Vector3(), over = new Vector3(), back = new Vector3(), lay = new Quaternion();
const spot = { x: 0, z: 0 }, q = new Quaternion(), tip = new Quaternion(), UP = new Vector3(0, 1, 0);
// how far the other end of the sole is let up while a foot comes round on its ball or its heel, radians
const TIP = 0.12;
// and the most it is let up over what the clip does to push off from further behind
const PUSH = 0.7;
// so many seconds a foot may take from where the clip has it down to the step below, that the hips come down to with it
const LANDS = 0.12;
// ground a sole is laid to: straight under it to within so much (metres; the edge of a tread is not), and no steeper than this (its tangent)
const STRAIGHT = 0.012, STEEP = 0.75;

/**
 * Feet that stay where they are put. A clip is drawn on the spot for one speed over level ground; a game moves the
 * character at another, turns it, plays the clip faster, fades one gait into the next, and stands it on stairs. After
 * each `flexoid.update` this takes the legs the last of the way: a foot the clip has down is held to the place in the
 * scene where it came down, by its heel while that carries it and by the ball of the foot once the heel is up, and its
 * sole stays turned as it was put while the body turns over it: the thigh turns in its socket, then the ankle the little
 * it does, and only then the foot comes round, on its ball (or on the heel if the toes are up) with the rest of the sole
 * let up, never flat. The ground under each foot is found (`Terrain`) and the foot put on it: on steps wholly on a tread,
 * the nearest one a leg reaches, and on a slope with its sole laid to it. Over both the hips go along as evenly as over a
 * floor, at the height of the ground gone over of late; the knees give for the foot that is above that, and the heel of the
 * one behind comes up as far as the leg is short. A foot the clip has in the air is the clip's again
 * within a tenth of a second. A clip with no foot down (a swim, a hang) is left as it is.
 *
 *     const feet = new Planter(flexoid, terrain);
 *     // each frame, once the character is placed in the scene:
 *     flexoid.update(dt);
 *     feet.update(dt);
 *
 * The character's root is taken to be upright and its `position.y` the floor the clip stands on. `on = false` hands the
 * legs back. It costs some five ground lookups a foot and two leg solves a frame, and no solves while both feet are where the clip has them.
 */
export class Planter {
  on = true;
  /** How far a foot may be held from where the clip has it before it is dragged along, in metres at 1.75 m. */
  leash = 0.42;
  /** How far the hips are let down for a foot that is far off before it is dragged instead, in metres at 1.75 m. */
  give = 0.09;
  /**
   * How far under the floor the clip stands on the ground may be and a foot still be put on it, in metres at 1.75 m.
   * Lower than that is no step down but a drop: a foot over it stays where the clip has it (in a leap over a gap, at an
   * edge), and whoever moves the character lets it fall.
   */
  drop = 0.45;
  /** The flight the feet are being put on, if the game knows of one. They need not be told: each foot finds its own tread by the ground. */
  stairs: Stairs | null = null;
  /** The feet that are down, as contacts: for whoever wants to know (dust, sound, what a thing underfoot does). */
  readonly contacts: Contact[] = [];
  /** How far the hips have been let down or raised over the clip's, metres. */
  sink = 0;
  private feet: Foot[];
  private hips: Bone;
  private touched = false;
  private reach = [1, 1];
  private yaw = 0;
  /** How high the ground is that the hips go by, over the floor of the clip. */
  private even = 0;
  private toesWas = new Quaternion();
  /** Where the body stood when the feet were last decided. */
  private stood = new Vector3();

  constructor(private f: Planted, public terrain: Terrain = FLAT) {
    this.hips = f.getBone('Hips');
    this.feet = (['L', 'R'] as const).map((side) => ({
      side,
      bones: leg(f, side),
      toes: f.getBone(side === 'L' ? 'LeftToes' : 'RightToes'),
      down: false,
      pivot: 'heel',
      lock: new Vector3(),
      off: new Vector3(),
      ease: new Vector3(),
      ballAt: new Vector3(),
      heelAt: new Vector3(),
      twist: 0,
      spin: 0,
      tilt: new Quaternion(),
      push: 0,
      rough: false,
      short: false,
      since: Infinity,
      arm: new Vector3(),
      lift: 0,
      shuffle: 0,
      was: new Vector3(),
      yaw: 0,
      vel: new Vector3(),
      swing: false,
      left: false,
      ankle: new Vector3(),
      point: 'heel',
      known: false,
      rise: 0,
      contact: { bone: side === 'L' ? 'LeftFoot' : 'RightFoot', part: 'heel', at: new Vector3(), normal: new Vector3(0, 1, 0), holds: 'pin', weight: 1 },
    }));
  }

  /**
   * Where a foot that comes down at `at` goes instead (`spot`), so that the whole sole is on one level piece of ground: the way
   * the foot points, or back, a hand's breadth or two; the nearest there is, and rather one the legs reach than one far under
   * the other foot, and on the way up the one it was already carried over. The same place on a level floor, and where there is none: a slope, a stone, a tread too short for a foot.
   */
  private tread(at: Vector3, way: Vector3, back: number, fore: number, floor: number, lift: number): boolean {
    const K = this.f.rig.K, l = hyp(way.x, way.z);
    if (l < 1e-6) return false;
    const x = way.x / l, z = way.z / l, high = (s: number): number => {
      const g = this.terrain.ground(at.x + x * s, at.z + z * s, floor + 0.5 * K) - floor;
      return isFinite(g) && g >= -this.drop * K ? g : 0;
    };
    let best = Infinity;
    for (let i = 0; i <= 20; i++) {
      // (0, 2 ahead, 2 back, 4 ahead ...: hundredths of a metre)
      const s = (i % 2 ? i + 1 : -i) * 0.01 * K;
      if (Math.abs(s) >= best) break;
      const g = high(s);
      if (!isFinite(g) || Math.abs(g - high(s - back * K)) > 0.01 * K || Math.abs(g - high(s + fore * K)) > 0.01 * K) continue;
      const cost = Math.abs(s) + Math.max(0, Math.abs(g - this.even) - 0.15 * K) + (lift > this.even + 0.05 * K ? Math.max(0, Math.abs(g - lift) - 0.05 * K) : 0);
      if (cost < best) (best = cost), (spot.x = at.x + x * s), (spot.z = at.z + z * s);
    }
    return best > 0 && best < Infinity;
  }

  /** The turn from level to the ground under a sole from `heel` to `ball`, about `y` high: none where it is no slope but a step, an edge or a stone. */
  private slope(heel: Vector3, ball: Vector3, y: number, out: Quaternion): Quaternion {
    const K = this.f.rig.K, dx = ball.x - heel.x, dz = ball.z - heel.z, long = hyp(dx, dz), mx = (ball.x + heel.x) / 2, mz = (ball.z + heel.z) / 2;
    out.identity();
    if (long < 0.05 * K) return out;
    const at = (x: number, z: number): number => this.terrain.ground(mx + x, mz + z, y + 0.5 * K), wide = (0.04 * K) / long;
    const h = at(-dx / 2, -dz / 2), b = at(dx / 2, dz / 2), l = at(dz * wide, -dx * wide);
    // (three that are level are a floor, and most ground is)
    if (h === b && h === l) return out;
    const mid = at(0, 0), r = at(-dz * wide, dx * wide);
    const rise = (from: number, to: number, long: number): number => (Math.abs((from + to) / 2 - mid) < STRAIGHT * K && Math.abs(to - from) / 2 < STEEP * long ? (to - from) / 2 : 0);
    const ahead = rise(h, b, long / 2), aside = rise(r, l, 0.04 * K);
    if (!ahead && !aside) return out;
    return out.setFromUnitVectors(UP, over.crossVectors(fore.set(dx / 2, ahead, dz / 2), d.set(dz * wide, aside, -dx * wide)).normalize());
  }

  /** Where the back of the heel is on the floor, from the ankle and the ball of the foot. */
  private heel(ankle: Vector3, ball: Vector3, out: Vector3): Vector3 {
    const j = this.f.rig.joints, K = this.f.rig.K;
    // the heel in the frame of the line from ankle to ball, as the foot is built
    const ry = (j.LeftToes.y - j.LeftFoot.y) * K, rz = (j.LeftToes.z - j.LeftFoot.z) * K, r = hyp(ry, rz);
    const hy = -j.LeftFoot.y * K, hz = -0.05 * K;
    const along = (hy * ry + hz * rz) / r, up = (hy * rz - hz * ry) / r;
    d.copy(ball).sub(ankle).normalize();
    e.copy(UP).addScaledVector(d, -d.y).normalize();
    return out.copy(ankle).addScaledVector(d, along).addScaledVector(e, up);
  }

  /** Lets go of everything: the next frame starts from where the clip has the feet (after the character was put somewhere else). */
  reset(): void {
    for (const foot of this.feet) {
      foot.down = foot.swing = foot.left = foot.known = false;
      foot.vel.set(0, 0, 0);
      foot.off.set(0, 0, 0);
      foot.lift = foot.shuffle = foot.twist = foot.rise = foot.spin = foot.push = 0;
      foot.tilt.identity();
      for (const bone of [...foot.bones, foot.toes]) forget(bone);
    }
    forget(this.hips);
    this.sink = this.even = 0;
    this.touched = false;
    this.contacts.length = 0;
  }

  update(dt: number): void {
    const f = this.f, root = f.object, K = f.rig.K;
    root.updateWorldMatrix(true, false);
    const floor = root.getWorldPosition(P).y, rx = P.x, rz = P.z;
    const m = root.matrixWorld.elements, yaw = Math.atan2(m[8], m[10]);
    // A frame of no time (a game that is paused) decides nothing and lays nothing again: the feet are as the frame
    // before left them, and so is what is known of them. Unless the body has been put somewhere since, or a clip has
    // written the legs: those are found where they now are.
    const fresh = this.feet.some((foot) => !foot.known);
    if (dt <= 0 && !fresh && P.equals(this.stood) && yaw === this.yaw && (!this.touched || (stillOurs(this.hips) && this.feet.every((foot) => foot.bones.every(stillOurs))))) return;
    // how the body has moved since, as it faces
    gone.copy(P).sub(this.stood).setY(0).applyAxisAngle(UP, -yaw);
    this.stood.copy(P);
    if (this.touched) {
      clipsOwn(this.hips);
      for (const foot of this.feet) for (const bone of foot.bones) clipsOwn(bone);
    }
    this.contacts.length = 0;
    // switched off, the feet are let go of over a moment, not at a stroke: they go to where the clip has them
    if (!this.on && !this.touched) return;
    this.hips.updateWorldMatrix(true, false);
    const ankle0 = f.rig.joints.LeftFoot.y * K, ball0 = f.rig.joints.LeftToes.y * K;
    const leash = this.leash * K, fade = dt > 0 ? Math.exp(-dt / 0.07) : 1;
    let any = false, low = Infinity, high = -Infinity;
    // (what is eased is there at once in the first frame since it was put somewhere, whatever time that frame has)
    const eased = (over: number) => (fresh ? 1 : dt > 0 ? 1 - Math.exp(-dt / over) : 0);

    for (const foot of this.feet) {
      const [upper, , ankle] = foot.bones;
      upper.updateWorldMatrix(false, true);
      ankle.getWorldPosition(A);
      foot.toes.getWorldPosition(T);
      // (a foot picked up to be put down again is down in the frame its time is up, not in the one after)
      if (foot.shuffle > 0) foot.shuffle -= dt;
      // down, by where the clip has it: the ball on the floor, or the heel on it with the toes still up
      const give = foot.down ? 0.022 : 0.012;
      const ball = T.y - floor < ball0 + give * K, heel = A.y - floor < ankle0 + (give + 0.012) * K;
      let down = this.on && (ball || heel) && foot.shuffle <= 0;
      // (a flat foot that has to come round does it on the ball)
      const pivot = ball && (A.y - floor > ankle0 + 0.01 * K || foot.spin > 0.05 || foot.short) ? 'ball' : heel ? 'heel' : 'ball';
      // the heel itself: behind and below the ankle, as the foot is turned
      const point = pivot === 'ball' ? T : this.heel(A, T, H);
      foot.arm.copy(point).sub(A);
      // is the clip itself moving the foot over the floor, or standing on it?
      local.copy(point).sub(P).applyAxisAngle(UP, -yaw);
      const still = dt > 0 && foot.known && local.distanceTo(foot.was) < 0.02 * K * dt;
      // a foot leaves the floor before its toes do: the clip takes it forward while they still skim. It no longer goes
      // back under the body as it did while it stood, and is let go of then and not once it has been dragged a hand's breadth
      if (dt > 0 && foot.known && pivot === foot.point) {
        const pace = foot.vel.length(), along = pace > 0 ? e.copy(local).sub(foot.was).dot(foot.vel) / (pace * dt) : 0;
        // (a foot the clip stands on is not on its way anywhere)
        if (!(ball || heel) || still || (foot.swing && along > 0.8 * pace)) foot.swing = false;
        else if (foot.down && pivot === 'ball' && pace > 0.25 * K && along < 0.55 * pace) foot.swing = true;
        if (down && !foot.swing) {
          if (!foot.down) foot.vel.set(0, 0, 0);
          foot.vel.lerp(e.copy(local).sub(foot.was).divideScalar(dt), 1 - Math.exp(-dt / 0.08));
        }
      }
      // and one that goes ahead of a body on its way is stepping, however low it is: the first step out of a stance, a
      // foot that has still to come back to meet the ground
      const step = dt > 0 && foot.known && pivot === foot.point && !still && gone.length() > 0.15 * K * dt && e.copy(local).sub(foot.was).dot(gone) > 0.12 * gone.lengthSq();
      // (in the middle of its way, or as its toes leave the floor, it may be so low that its heel would count as down for a moment: it is the ankle that tells then)
      e.copy(A).sub(P).applyAxisAngle(UP, -yaw);
      if (step || (dt > 0 && foot.known && (!foot.down || !ball) && pivot !== foot.point && gone.length() > 0.15 * K * dt && by.copy(e).sub(foot.ankle).dot(gone) > 0.12 * gone.lengthSq())) down = false;
      foot.ankle.copy(e);
      if (foot.swing) down = false;
      // (off the tread it pushed from it does not come down again until the clip has had it in the air: its toes skim the floor a moment longer)
      if (foot.left && (!(ball || heel) || !this.on || gone.length() <= 0.15 * K * dt)) foot.left = false;
      if (foot.left) down = false;
      else if (foot.down && !down && foot.rough && (ball || heel) && dt > 0 && foot.shuffle <= 0 && gone.length() > 0.15 * K * dt) foot.left = true;
      foot.point = pivot;
      foot.known = true;
      foot.was.copy(local);
      if (down) {
        if (!foot.down || pivot !== foot.pivot) {
          // held from where it is now, on the point that now carries it
          if (foot.down) foot.lock.copy(pivot === 'ball' ? foot.ballAt : foot.heelAt);
          else foot.lock.copy(point).add(foot.off);
          if (!foot.down) {
            foot.yaw = yaw;
            // wholly on a tread: the heel is that far behind the ball, the toes that far ahead of it
            if (this.on && this.tread(foot.lock, d.copy(T).sub(A).setY(0), pivot === 'ball' ? 0.19 : 0.01, pivot === 'ball' ? 0.07 : 0.25, floor, foot.lift)) {
              foot.ease.set(foot.lock.x - spot.x, 0, foot.lock.z - spot.z);
              foot.lock.x = spot.x;
              foot.lock.z = spot.z;
            }
          }
          foot.pivot = pivot;
        }
        // what it stands on may itself be going somewhere
        if (this.terrain.motion && dt > 0) foot.lock.addScaledVector(this.terrain.motion(foot.lock.x, foot.lock.y, foot.lock.z, v), dt);
        by.copy(foot.lock).sub(point);
        by.y = 0;
        const far = by.length();
        // a foot the clip is standing on, left behind by a body that has turned or drifted: picked up and put down again
        // (or left turned out by one that has turned on the spot)
        if (still && (far > 0.11 * K || Math.abs(foot.twist) > 0.32) && this.feet.every((o) => o.shuffle <= 0)) foot.shuffle = 0.22;
        // no further than a leg will go: past that it is dragged
        if (far > leash) by.multiplyScalar(leash / far);
        foot.lock.copy(point).add(by);
        // a foot coming down is eased onto its tread, not snapped there
        foot.ease.multiplyScalar(fade * fade);
        foot.off.x = by.x + foot.ease.x;
        foot.off.z = by.z + foot.ease.z;
      } else {
        foot.off.x *= fade;
        foot.off.z *= fade;
      }
      foot.since = down ? (foot.down ? foot.since + dt : 0) : Infinity;
      foot.down = down;
      // the sole laid to a slope: to the one under it, or in the air to the one it comes over
      if (this.on) {
        this.heel(A, T, back).add(e.set(foot.off.x, 0, foot.off.z));
        this.slope(back, v.copy(T).add(e), floor, lay);
      } else lay.identity();
      foot.tilt.slerp(lay, eased(down ? 0.03 : 0.06));
      const laid = Math.abs(foot.tilt.w) < 1 - 1e-8;
      if (!laid) foot.tilt.identity();
      // the ground under it, and under where it is going, above the floor the clip stands on. On a slope that is under the point the
      // sole is turned about, in the air as on the ground: it goes along over it as it does over a level floor
      // (one that is down stands on what is under the point it is held by, though it may still be on its way there)
      const x = down ? foot.lock.x : (laid ? point.x : A.x) + foot.off.x, z = down ? foot.lock.z : (laid ? point.z : A.z) + foot.off.z;
      let g = this.on ? this.terrain.ground(x, z, floor + 0.5 * K) - floor : 0;
      if (this.on && !down && !laid) g = Math.max(g, this.terrain.ground(T.x + foot.off.x + (T.x - A.x) * 0.6, T.z + foot.off.z + (T.z - A.z) * 0.6, floor + 0.5 * K) - floor);
      if (!isFinite(g) || g < -this.drop * K) g = 0;
      foot.lift += (g - foot.lift) * eased(laid ? 0.015 : g > foot.lift ? 0.04 : 0.09);
      // (and what counts as down on it is: a heel does from a finger's breadth over the floor)
      foot.rough = laid || Math.abs(g) > 0.005 * K || Math.abs(foot.lift) > 0.005 * K;
      if (down && foot.rough) g -= Math.max(0, point.y - floor - (pivot === 'ball' ? ball0 : 0));
      if (down) foot.lift = g;
      // let go with the toes still on the floor, it is taken off it first: a foot does not sweep the ground on its way forward
      if (dt > 0) foot.rise += ((foot.swing || step ? 0.02 * K : 0) - foot.rise) * (1 - Math.exp(-dt / (foot.swing || step ? 0.05 : 0.09)));
      if (down && foot.rough) foot.rise = 0;
      // (one clip going over into another can have a foot through the floor for a moment: a knee bends later than the hips come down)
      const dip = this.on ? Math.max(0, ball0 - 0.006 * K - (T.y - floor)) : 0;
      foot.off.y = foot.lift + foot.rise + dip + (foot.shuffle > 0 ? 0.035 * K * Math.sin((Math.PI * foot.shuffle) / 0.22) : 0);
      if (down) {
        foot.lock.y = floor + foot.lift;
        foot.contact.part = foot.pivot;
        (foot.contact.at as Vector3).copy(foot.lock);
        (foot.contact.normal as Vector3).copy(UP).applyQuaternion(foot.tilt);
        this.contacts.push(foot.contact);
        low = Math.min(low, foot.lift);
        high = Math.max(high, foot.lift);
      }
      if (foot.off.lengthSq() > 1e-8 * K * K || Math.abs(foot.twist) > 1e-4 || foot.spin > 1e-3 || laid) any = true;
      // where the clip leaves it, until the legs are solved below
      foot.ballAt.copy(T);
      this.heel(A, T, foot.heelAt);
    }
    this.yaw = yaw;

    // the hips: over the lower foot by half of what the two differ, and no higher than both legs reach
    // (a body on its way over a slope or up a flight goes along as over a level floor, whichever foot is down: at the height of the
    // ground it has gone over of late. The knees give for the foot that is above that, and for the one behind it is as low as that
    // needs it once in a stride, and stays about there)
    const rough = this.feet.some((foot) => foot.rough), goes = rough && dt > 0 && gone.length() > 0.15 * K * dt;
    const under = goes ? this.terrain.ground(rx, rz, floor + 0.5 * K) - floor : 0;
    if (goes) this.even += ((isFinite(under) && Math.abs(under) < this.drop * K ? under : 0) - this.even) * eased(0.25);
    else this.even = low === Infinity ? 0 : (low + high) / 2;
    const even = this.even;
    // (a step down takes them along with the foot that goes down it)
    const steps = rough && this.feet.every((foot) => Math.abs(foot.tilt.w) === 1), least = Math.min(even, steps && low !== Infinity ? (low + high) / 2 : 0) - this.give * K;
    let sink = even;
    for (const foot of this.feet) {
      const [upper, lower, ankle] = foot.bones;
      this.reach[foot.side === 'L' ? 0 : 1] = Infinity;
      if (!foot.down && foot.off.lengthSq() < 1e-8) continue;
      upper.getWorldPosition(hip);
      // (a sole that is laid over takes its ankle along, about the point it stands on)
      ankle.getWorldPosition(A).add(foot.off).add(foot.arm).sub(e.copy(foot.arm).applyQuaternion(foot.tilt));
      // as long as the leg is, or as the clip itself has it stretched
      const len = (this.reach[foot.side === 'L' ? 0 : 1] = Math.max((hip.distanceTo(lower.getWorldPosition(T)) + T.distanceTo(ankle.getWorldPosition(v))) * 0.995, hip.distanceTo(v) + 1e-4));
      const flat = hyp(A.x - hip.x, A.z - hip.z);
      if (flat < len) sink = Math.min(sink, A.y + Math.sqrt(len * len - flat * flat) - hip.y);
    }
    // let down a hand's breadth for a foot left behind, no more: past that the foot is dragged
    const drag = sink < least;
    sink = Math.max(sink, least);
    this.sink += (sink - this.sink) * eased(goes && sink > this.sink ? 0.6 : steps && this.feet.some((foot) => foot.since < LANDS) ? 0.035 : 0.06);
    if (Math.abs(this.sink) > 1e-5 * K) any = true;
    if (!any) {
      if (this.touched) for (const foot of this.feet) for (const bone of [...foot.bones, foot.toes]) forget(bone);
      if (this.touched) forget(this.hips);
      this.touched = false;
      return;
    }
    this.touched = true;
    shiftBone(this.hips, by.set(0, this.sink, 0));
    for (const foot of this.feet) {
      const [upper, , ankle] = foot.bones;
      upper.updateWorldMatrix(false, true);
      ankle.getWorldPosition(A).add(foot.off);
      A.y -= this.sink;
      // further than the leg is long: the foot comes along over the ground, and is held from where that leaves it
      upper.getWorldPosition(hip);
      const len = this.reach[foot.side === 'L' ? 0 : 1], dy = A.y - hip.y, flat = hyp(A.x - hip.x, A.z - hip.z), most = Math.sqrt(Math.max(len * len - dy * dy, 0));
      const heels = foot.down && foot.pivot === 'ball' && foot.rough;
      const along = (px: number, pz: number): boolean => {
        // (never over the edge of what it stands on)
        if (foot.down && foot.rough && Math.abs(foot.tilt.w) === 1 && Math.abs(this.terrain.ground(foot.lock.x + px, foot.lock.z + pz, floor + 0.5 * K) - this.terrain.ground(foot.lock.x, foot.lock.z, floor + 0.5 * K)) > 0.01 * K) return false;
        A.x += px;
        A.z += pz;
        foot.off.x += px;
        foot.off.z += pz;
        if (foot.down) (foot.lock.x += px), (foot.lock.z += pz);
        return true;
      };
      // (one that has only just come down is on its way still, as the hips are: down a step it gets there with them)
      const lands = foot.rough && foot.since < LANDS;
      const first = foot.rough && !foot.short;
      foot.short = foot.down && foot.rough && (foot.short || (!lands && !heels && drag && flat > most + 1e-4));
      // (flat on uneven ground it goes onto its ball first, in the next frame, and is not dragged before that)
      if (drag && !heels && !lands && !(foot.short && first) && flat > most + 1e-4 && flat > 1e-6) along((hip.x - A.x) * Math.min(1 - most / flat, 0.3), (hip.z - A.z) * Math.min(1 - most / flat, 0.3));
      // the body has turned over a foot that is down: the sole stays as it was put; in the air it comes round again
      if (foot.down) foot.twist = Math.atan2(Math.sin(foot.yaw - yaw), Math.cos(foot.yaw - yaw));
      else {
        foot.twist *= dt > 0 ? Math.exp(-dt / 0.09) : 1;
        foot.yaw = yaw + foot.twist;
      }
      // the sole turned by `foot.twist` about the point it stands on (not the ankle), and where that leaves the ankle
      const turned = (to: Vector3): Quaternion | undefined => {
        to.copy(A);
        const laid = Math.abs(foot.tilt.w) < 1;
        if (Math.abs(foot.twist) < 1e-4 && foot.spin < 1e-3 && !foot.push && !laid) return undefined;
        q.setFromAxisAngle(UP, foot.twist);
        // coming round on one end of the sole, the other is let up: the heel over the ball, the toes over the heel
        if (foot.spin > 1e-3 && d.copy(foot.ballAt).sub(foot.heelAt).setY(0).lengthSq() > 1e-10) q.multiply(tip.setFromAxisAngle(e.crossVectors(UP, d.normalize()), (foot.pivot === 'ball' ? TIP : -TIP) * foot.spin));
        if (foot.push && d.copy(foot.ballAt).sub(foot.heelAt).setY(0).lengthSq() > 1e-10) q.multiply(tip.setFromAxisAngle(e.crossVectors(UP, d.normalize()), foot.push));
        if (laid) q.premultiply(foot.tilt);
        to.add(foot.arm).sub(v.copy(foot.arm).applyQuaternion(q));
        return q;
      };
      // how high the point it stands on is meant to be, as `turned` has it
      const stands = (): number => {
        const q = turned(T);
        return T.y + (q ? v.copy(foot.arm).applyQuaternion(q) : foot.arm).y;
      };
      // a foot behind the body on a slope, further than the leg is long: the heel comes up about the ball, as far as it has to
      foot.push = 0;
      if (heels) {
        turned(T);
        if (T.distanceTo(hip) > len) {
          let a = 0, b = PUSH;
          for (let i = 0; i < 10; i++) {
            foot.push = (a + b) / 2;
            turned(T);
            if (T.distanceTo(hip) > len) a = foot.push;
            else b = foot.push;
          }
          foot.push = b;
          turned(T);
          const far = T.distanceTo(hip) - len;
          // (and no further than that: from there it comes along, over the ground as that goes; or, with that far to go
          // or the next step in its way, it is let go of: that was the end of its push)
          const letGo = (): void => {
            foot.down = false;
            foot.swing = foot.left = true;
            foot.push = 0;
            this.contacts.splice(this.contacts.indexOf(foot.contact), 1);
          };
          if (b === PUSH && far > 0.015 * K && !lands) letGo();
          else if (b === PUSH && far > 1e-4) {
            n.copy(hip).sub(T).setY(0).normalize().multiplyScalar(far * 1.3);
            v.set(0, 1, 0).applyQuaternion(foot.tilt);
            if (along(n.x, n.z) || lands) A.y -= (v.x * n.x + v.z * n.z) / v.y;
            else letGo();
          }
        }
      }
      const turn = turned(T);
      stepTo(f, foot.side, T, turn);
      // what neither the hip nor the ankle had left to give, the foot comes round by: the leg is solved again for the
      // sole as far round as it got, so the point it stands on stays under it
      const short = foot.down && turn ? stepped.short : 0, round = Math.abs(short) > 0.002;
      if (round) {
        foot.twist -= short;
        foot.yaw = yaw + foot.twist;
        stepTo(f, foot.side, T, turned(T));
      }
      // an ankle that does not bend so far leaves the heel up on a slope where the toes come down after it: the whole leg goes down by that
      if (foot.down && !heels && foot.rough) {
        const wants = stands(), high = this.heel(ankle.getWorldPosition(H), foot.toes.getWorldPosition(v), back).y - wants;
        if (high > 0.002 * K) {
          turned(T);
          T.y -= high;
          stepTo(f, foot.side, T, turned(back));
        }
      }
      // an ankle that does not bend so far (up a slope, the knee over the toes) would push the ball into the ground: the heel comes up in its place
      for (let i = 0; i < 3 && heels && foot.down; i++) {
        const deep = stands() - foot.toes.getWorldPosition(e).y;
        if (deep < 0.002 * K || foot.push >= PUSH) break;
        foot.push = Math.min(PUSH, foot.push + (1.2 * deep) / foot.arm.length());
        stepTo(f, foot.side, T, turned(T));
      }
      if (dt > 0) foot.spin += ((round ? 1 : 0) - foot.spin) * (1 - Math.exp(-dt / (round ? 0.05 : 0.16)));
      // (the toes stay on the ground as the heel comes up)
      clipsOwn(foot.toes);
      if (foot.push && d.copy(foot.arm).setY(0).lengthSq() > 1e-10) {
        const was = this.toesWas.copy(foot.toes.quaternion);
        turnBone(foot.toes, q.setFromAxisAngle(e.crossVectors(UP, d.normalize()), -foot.push));
        // (as far as toes go)
        if (limiting.on) clampFoot(q.identity(), foot.toes.quaternion), foot.toes.updateWorldMatrix(false, true);
        madeOf(foot.toes, was);
      }
      foot.toes.getWorldPosition(foot.ballAt);
      this.heel(ankle.getWorldPosition(A), foot.ballAt, foot.heelAt);
      // the knee so far over the toes that they would go into the ground: from here on it stands on the ball
      if (foot.down && foot.rough && foot.pivot === 'heel' && ball0 - e.copy(foot.ballAt).sub(foot.lock).dot(v.set(0, 1, 0).applyQuaternion(foot.tilt)) > 0.004 * K) foot.short = true;
      // what has not got there yet bears nothing
      if (foot.down && foot.rough && ((foot.pivot === 'ball' ? foot.ballAt.y - ball0 : foot.heelAt.y) - foot.lock.y > 0.02 * K || foot.ease.length() > 0.02 * K)) this.contacts.splice(this.contacts.indexOf(foot.contact), 1);
    }
  }
}
