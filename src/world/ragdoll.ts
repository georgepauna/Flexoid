import { Bone, Matrix4, Quaternion, Vector3 } from 'three';
import type { ClipName } from '../anim/clips';
import { BONE_PARENT, BoneName } from '../core/bones';
import type { Flexoid } from '../Flexoid';
import { stumpsOf } from '../limbs';
import { FLAT, Terrain } from './contact';
import { clipsOwn, forget, madeOf } from './legs';

/**
 * The points of the doll: each on a joint of the rig, with the size of the ball that lies on the ground there
 * (reference metres) and its share of the weight. The head's is the middle of the head, above its bone.
 */
const POINTS: [bone: BoneName, radius: number, mass: number][] = [
  ['Hips', 0.11, 12], ['Chest', 0.125, 16], ['Neck', 0.06, 2], ['Head', 0.1, 5],
  ['LeftUpperArm', 0.06, 2], ['LeftLowerArm', 0.045, 1.5], ['LeftHand', 0.04, 1],
  ['RightUpperArm', 0.06, 2], ['RightLowerArm', 0.045, 1.5], ['RightHand', 0.04, 1],
  ['LeftUpperLeg', 0.085, 6], ['LeftLowerLeg', 0.055, 4], ['LeftFoot', 0.045, 2], ['LeftToes', 0.03, 0.7],
  ['RightUpperLeg', 0.085, 6], ['RightLowerLeg', 0.055, 4], ['RightFoot', 0.045, 2], ['RightToes', 0.03, 0.7],
];
const HIPS = 0, CHEST = 1, NECK = 2, HEAD = 3, SH = [4, 7], EL = [5, 8], WR = [6, 9], HJ = [10, 14], KN = [11, 15], AN = [12, 16], TOE = [13, 17];
/** Sticks: the two points and how hard the length between them is held (1 a bone, less a brace that gives). */
const STICKS: [number, number, number][] = [
  // the pelvis and the shoulder girdle, each one stiff piece
  [HIPS, HJ[0], 1], [HIPS, HJ[1], 1], [HJ[0], HJ[1], 1],
  [CHEST, SH[0], 1], [CHEST, SH[1], 1], [SH[0], SH[1], 1], [CHEST, NECK, 1], [NECK, SH[0], 1], [NECK, SH[1], 1],
  // the spine between them, and what keeps the trunk from folding or wringing far
  [HIPS, CHEST, 1], [HJ[0], SH[0], 0.12], [HJ[1], SH[1], 0.12], [HJ[0], SH[1], 0.08], [HJ[1], SH[0], 0.08], [HIPS, NECK, 0.12],
  [NECK, HEAD, 1], [HEAD, CHEST, 0.3], [HEAD, SH[0], 0.25], [HEAD, SH[1], 0.25],
  ...[0, 1].flatMap((s): [number, number, number][] => [
    [SH[s], EL[s], 1], [EL[s], WR[s], 1], [HJ[s], KN[s], 1], [KN[s], AN[s], 1], [AN[s], TOE[s], 1], [KN[s], TOE[s], 0.3],
  ]),
];
/** Pairs kept apart by at least the sum of their balls times this: a limb out of the other limb. */
const APART: [number, number][] = [
  [KN[0], KN[1]], [AN[0], AN[1]], [KN[0], AN[1]], [KN[1], AN[0]], [WR[0], WR[1]], [EL[0], HJ[0]], [EL[1], HJ[1]], [WR[0], HJ[0]], [WR[1], HJ[1]],
  [WR[0], HEAD], [WR[1], HEAD], [EL[0], HEAD], [EL[1], HEAD], [KN[0], HEAD], [KN[1], HEAD], [KN[0], CHEST], [KN[1], CHEST], [AN[0], HIPS], [AN[1], HIPS],
];
/** The bones the doll turns, parent first; fingers, the cape and the gear bones go on with whatever has them. */
const DRIVEN: BoneName[] = [
  'Hips', 'Spine', 'Chest', 'Neck', 'Head', 'LeftShoulder', 'LeftUpperArm', 'LeftLowerArm', 'LeftHand', 'RightShoulder', 'RightUpperArm', 'RightLowerArm', 'RightHand',
  'LeftUpperLeg', 'LeftLowerLeg', 'LeftFoot', 'LeftToes', 'RightUpperLeg', 'RightLowerLeg', 'RightFoot', 'RightToes',
];

const STEP = 1 / 120, ROUNDS = 10, GRAVITY = 9.81;
/** A blow is taken up to this (m/s, reference), a point goes no faster than `FASTEST`, and what a clip was doing counts up to `CARRIED`. */
const HARDEST = 8, FASTEST = 14, CARRIED = 6;
const STILL = 0.15, STILL_FOR = 0.4, GRIP = 0.9;
/** What is more than this above a point is a wall to it, not ground (reference metres). */
const WALL = 0.36;
/** A body on its side is tipped onto its back or its front: this hard (m/s², at the upper shoulder), for this long at most. */
const TIP = 9, TIP_FOR = 1.5, FLAT_ENOUGH = 0.6;

/**
 * A thing the doll lies against and on: a box (`size`, turned `yaw` about Y) or an upright cylinder (another flexoid's
 * room, a post). `at` is the middle of its base, in the scene.
 */
export type Solid = { at: Vector3; size: Vector3; yaw?: number } | { at: Vector3; radius: number; height: number };

const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3(), e = new Vector3(), n = new Vector3();
const X = new Vector3(), Y = new Vector3(), Z = new Vector3();
const q = new Quaternion(), q2 = new Quaternion(), arc = new Quaternion();
const m = new Matrix4();
const smooth = (lo: number, hi: number, x: number): number => {
  const k = Math.min(Math.max((x - lo) / (hi - lo), 0), 1);
  return k * k * (3 - 2 * k);
};

/** The turn of a body piece with `x` to its left and `up` roughly up it. */
function frame(x: Vector3, up: Vector3, out: Quaternion): Quaternion {
  X.copy(x).normalize();
  Z.crossVectors(X, up).normalize();
  Y.crossVectors(Z, X);
  return out.setFromRotationMatrix(m.makeBasis(X, Y, Z));
}

/**
 * A flexoid gone limp: knocked out, thrown, dropped. A set of points on the joints, held to each other by sticks and
 * to what a body can do by a few limits, falls under gravity onto the terrain, and the bones are turned after them.
 *
 *   const doll = new Ragdoll(flexoid, terrain);
 *   // each frame, after flexoid.update(dt):
 *   doll.update(dt);
 *   // knocked out:
 *   doll.start({ blow: { bone: 'Head', dir, speed: 5 } });
 *   // and when it is to get up (best once `doll.atRest`):
 *   const { at, yaw, clip } = doll.lies();
 *   flexoid.object.position.copy(at); flexoid.object.rotation.set(0, yaw, 0);
 *   flexoid.play(clip, { fade: 0 });
 *   doll.release(0.35);
 *
 * While it is `active` the doll has every bone of the body; nothing else that poses bones at run time (a `Planter`,
 * a `Balancer`, `stepTo`) should run. `update` must be called every frame while it is not active as well: how the
 * joints moved over the last frame is what the doll starts with. The same start and the same frame times give the same fall.
 */
export class Ragdoll {
  /** Where the points are, in the scene (for a debug view, or to hit the doll again); `radius` is the ball's, in the scene's metres. */
  readonly points: { bone: BoneName; at: Vector3; radius: number }[];
  /**
   * What else is solid, besides the terrain: the game's to set, and to keep where the things are (a crate that is
   * pushed, someone who walks). Points are put out of them by the shortest way and rubbed on them as on the ground.
   */
  solids: Solid[] = [];
  /** Points that are no longer there (past a stump), each held on the point that is the stump's end. */
  private pins: [number, number][] = [];
  /** Per leg: 0 whole, 1 cut below the knee, 2 above it. */
  private cut = [0, 0];
  private speed = 0;
  /** Per point: where it was last clear of every wall (x and z; y is 1 once there is such a place). */
  private free: Vector3[] = POINTS.map(() => new Vector3());
  private tipped = 0;
  private prev: Vector3[];
  private was: Vector3[];
  private seen: Vector3[];
  private seenDt = 0;
  private w: number[];
  private rest: number[] = [];
  private min: [number, number, number][] = [];
  private bones: Bone[];
  private root: Bone;
  private local = new Map<Bone, Quaternion>();
  private clip = new Map<Bone, Quaternion>();
  private world = new Map<Bone, Quaternion>();
  private hinge: Vector3[] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  private pelvis0 = new Quaternion();
  private chest0 = new Quaternion();
  private headAt = new Vector3();
  private hipsClip = new Vector3();
  private axes = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  private pelvisQ = new Quaternion();
  private chestQ = new Quaternion();
  private s: number;
  private state: 'off' | 'on' | 'out' = 'off';
  private frozen = false;
  private left = 0;
  private age = 0;
  private still = 0;
  private fade = 0;
  private faded = 0;

  constructor(private flex: Flexoid, private terrain: Terrain = FLAT) {
    this.s = flex.rig.params.height / 1.75;
    this.points = POINTS.map(([bone, radius]) => ({ bone, at: new Vector3(), radius: radius * this.s }));
    this.prev = POINTS.map(() => new Vector3());
    this.was = POINTS.map(() => new Vector3());
    this.seen = POINTS.map(() => new Vector3());
    this.w = POINTS.map(([, , mass]) => 1 / mass);
    this.bones = DRIVEN.map((name) => flex.getBone(name));
    this.root = flex.getBone('Root');
    for (const bone of this.bones) (this.local.set(bone, new Quaternion()), this.clip.set(bone, new Quaternion()), this.world.set(bone, new Quaternion()));
    this.headAt.set(0, 0.42 * flex.rig.dims.hh * flex.rig.K, 0);
  }

  /** The doll has the body: from `start` until a `release` has run out. */
  get active(): boolean {
    return this.state !== 'off';
  }
  /** It has lain still for a moment and is no longer moved. */
  get atRest(): boolean {
    return this.state !== 'off' && this.frozen;
  }

  /** Where the joints are now, as the clip (or whatever posed the body) has them. */
  private read(out: Vector3[]): void {
    this.flex.object.updateWorldMatrix(true, true);
    POINTS.forEach(([bone], i) => {
      const o = this.flex.getBone(bone);
      if (i === HEAD) o.localToWorld(out[i].copy(this.headAt));
      else out[i].setFromMatrixPosition(o.matrixWorld);
    });
  }

  /**
   * Lets the body go. It starts from the pose it is in, moving as the pose moved over the last frame (so `update` must
   * have been called then), with `velocity` (m/s, the whole body's: what it was thrown or was falling with) and the
   * `blow` on top: `speed` along `dir` at the point nearest `bone`, a third of it everywhere else. A blow harder than a
   * body takes without coming apart is cut down.
   */
  start(opts: { velocity?: Vector3; blow?: { bone: BoneName; dir: Vector3; speed: number } } = {}): void {
    const P = this.points, s = this.s;
    for (const bone of this.bones) clipsOwn(bone);
    this.read(this.prev);
    // the pose's own motion, if this is the frame after the one seen last
    const carried = this.seenDt > 0 && this.prev.every((p, i) => p.distanceToSquared(this.seen[i]) < 1e-10);
    P.forEach((p, i) => {
      p.at.copy(this.prev[i]);
      a.set(0, 0, 0);
      if (carried) a.copy(this.seen[i]).sub(this.was[i]).divideScalar(this.seenDt).clampLength(0, CARRIED * s);
      if (opts.velocity) a.add(opts.velocity);
      this.was[i].copy(a);
    });
    this.stumps();
    if (opts.blow) {
      let bone: BoneName | null = opts.blow.bone, at = -1;
      for (; bone && at < 0; bone = BONE_PARENT[bone] as BoneName | null) at = POINTS.findIndex(([name]) => name === bone);
      b.copy(opts.blow.dir).normalize().multiplyScalar(Math.min(Math.abs(opts.blow.speed), HARDEST * s));
      P.forEach((_, i) => this.was[i].addScaledVector(b, i === Math.max(at, 0) ? 1 : 0.33));
    }
    P.forEach((p, i) => {
      this.prev[i].copy(p.at).addScaledVector(this.was[i].clampLength(0, FASTEST * s), -STEP);
      // a ball no bigger than the room the pose gave it: a foot that stands is on the ground, not in it
      const room = p.at.y - this.terrain.ground(p.at.x, p.at.z, p.at.y);
      p.radius = Math.min(Math.max(room, 0.012 * s), this.size[i] * s);
      this.free[i].set(0, 0, 0);
    });
    this.rest = STICKS.map(([i, j]) => P[i].at.distanceTo(P[j].at));
    const len = (i: number, j: number) => P[i].at.distanceTo(P[j].at);
    this.min = [
      ...APART.map(([i, j]): [number, number, number] => [i, j, Math.min(0.85 * (P[i].radius + P[j].radius), len(i, j))]),
      // the head not into the chest, a limb not folded quite shut, the thigh not through the belly
      [HEAD, CHEST, 0.85 * len(HEAD, CHEST)],
      ...[0, 1].flatMap((k): [number, number, number][] => [
        [SH[k], WR[k], Math.min(0.3 * (len(SH[k], EL[k]) + len(EL[k], WR[k])), len(SH[k], WR[k]))],
        [HJ[k], AN[k], Math.min(0.42 * (len(HJ[k], KN[k]) + len(KN[k], AN[k])), len(HJ[k], AN[k]))],
        [KN[k], SH[k], Math.min(0.28 * s, len(KN[k], SH[k]))],
      ]),
    ];
    // what the bones were, to turn them on from
    for (const bone of this.bones) this.local.get(bone)!.copy(bone.quaternion);
    this.frames(this.pelvis0, this.chest0);
    this.pelvis0.invert().multiply(this.flex.getBone('Hips').getWorldQuaternion(q));
    this.chest0.invert().multiply(this.flex.getBone('Chest').getWorldQuaternion(q));
    // the axis a knee or an elbow folds on, in its upper bone: the pose's own where the limb is bent, the rig's where it is straight
    [[SH[0], EL[0], WR[0]], [SH[1], EL[1], WR[1]], [HJ[0], KN[0], AN[0]], [HJ[1], KN[1], AN[1]]].forEach(([i, j, k], limb) => {
      a.copy(P[j].at).sub(P[i].at).normalize();
      b.copy(P[k].at).sub(P[j].at).normalize();
      n.crossVectors(a, b);
      const h = this.hinge[limb];
      if (n.length() > 0.35) h.copy(n).normalize().applyQuaternion(this.flex.getBone(POINTS[i][0]).getWorldQuaternion(q).invert());
      else h.set(limb > 1 ? 1 : 0, limb === 0 ? -1 : limb === 1 ? 1 : 0, 0);
    });
    this.state = 'on';
    this.frozen = false;
    this.left = this.age = this.still = this.faded = this.tipped = this.speed = 0;
    this.pose();
  }

  /**
   * A limb that ends in a stump: the doll's ends there too. The point past the cut is drawn in to the stump's end and
   * weighs little, and what was beyond it is held on it. A false leg or hand that is worn is a limb like any.
   */
  private stumps(): void {
    const P = this.points, f = this.flex, J = f.rig.joints;
    this.w = POINTS.map(([, , mass]) => 1 / mass);
    this.size = POINTS.map(([, radius]) => radius);
    this.pins = [];
    this.cut = [0, 0];
    for (const st of stumpsOf(f.rig, f.getMissing())) {
      if (f.getPart(st.limb === 'leg' ? 'falseleg' : 'falsehand')) continue;
      const k = st.side === 'L' ? 0 : 1, thigh = st.at === 'thigh';
      // the stick the cut is on, and how far along it
      const [from, end] = st.limb === 'hand' ? [EL[k], WR[k]] : thigh ? [HJ[k], KN[k]] : [KN[k], AN[k]];
      const along = Math.min(Math.max(st.centre.distanceTo(J[POINTS[from][0]]) / J[POINTS[end][0]].distanceTo(J[POINTS[from][0]]), 0.15), 1);
      P[end].at.lerpVectors(P[from].at, P[end].at, along);
      this.was[end].lerpVectors(this.was[from], this.was[end], along);
      this.w[end] = 1 / (POINTS[end][2] * 0.3);
      this.size[end] = POINTS[from][1];
      if (st.limb === 'leg') {
        this.cut[k] = thigh ? 2 : 1;
        for (const i of thigh ? [AN[k], TOE[k]] : [TOE[k]]) {
          this.pins.push([i, end]);
          P[i].at.copy(P[end].at);
          this.was[i].copy(this.was[end]);
          this.w[i] = 100;
          this.size[i] = 0.012;
        }
      }
    }
  }
  private size: number[] = [];
  private pinned(): void {
    for (const [i, to] of this.pins) (this.points[i].at.copy(this.points[to].at), this.prev[i].copy(this.prev[to]));
  }

  /**
   * On its side, low and all but still: tipped over onto the nearer of its back and its front, so that it gets up
   * from a way of lying there is a clip for. Gives true while it is at it.
   */
  private tip(): boolean {
    const P = this.points, s = this.s, g = this.terrain;
    if (this.tipped >= TIP_FOR || this.age < 0.3 || this.speed > 0.9 * s) return false;
    for (const i of [CHEST, HIPS]) if (P[i].at.y - g.ground(P[i].at.x, P[i].at.z, P[i].at.y) > 0.45 * s) return false;
    a.copy(P[SH[0]].at).sub(P[SH[1]].at);
    n.crossVectors(a, b.copy(P[NECK].at).sub(P[CHEST].at)).normalize();
    const flat = Math.abs(n.y);
    if (flat >= FLAT_ENOUGH) return false;
    this.tipped += STEP;
    // the upper shoulder and hip go over backwards for the back, forwards for the front; the middle goes half as far
    d.copy(n).setY(0).normalize().multiplyScalar((n.y >= 0 ? -1 : 1) * TIP * s * STEP * STEP * (1 - flat / FLAT_ENOUGH));
    const sh = a.y > 0 ? 0 : 1, hj = P[HJ[0]].at.y > P[HJ[1]].at.y ? 0 : 1;
    P[SH[sh]].at.add(d);
    P[HJ[hj]].at.add(d);
    for (const i of [CHEST, NECK, HEAD, HIPS]) P[i].at.addScaledVector(d, 0.5);
    return true;
  }

  /** The turn of the pelvis and of the chest, from the points. */
  private frames(pelvis: Quaternion, chest: Quaternion): void {
    const P = this.points;
    frame(a.copy(P[HJ[0]].at).sub(P[HJ[1]].at), b.copy(P[CHEST].at).sub(P[HIPS].at), pelvis);
    frame(a.copy(P[SH[0]].at).sub(P[SH[1]].at), b.copy(P[NECK].at).sub(P[CHEST].at), chest);
  }

  /** Call each frame, after the flexoid's own `update`. */
  update(dt: number): void {
    if (this.state === 'off') {
      // only watching: where the joints were a frame ago is how fast they are going when it starts
      for (let i = 0; i < this.seen.length; i++) this.was[i].copy(this.seen[i]);
      this.read(this.seen);
      this.seenDt = dt;
      return;
    }
    if (this.state === 'on' && !this.frozen) {
      this.left = Math.min(this.left + dt, 8 * STEP);
      for (; this.left >= STEP; this.left -= STEP) this.step();
    }
    this.pose();
    if (this.state === 'out') {
      this.faded += dt;
      const k = this.fade > 0 ? smooth(0, 1, this.faded / this.fade) : 1;
      for (const bone of this.bones) {
        const clip = this.clip.get(bone)!;
        if (k < 1) (bone.quaternion.slerp(clip, k), madeOf(bone, clip));
        else forget(bone);
      }
      const hips = this.bones[0];
      if (k < 1) (hips.position.lerp(this.hipsClip, k), madeOf(hips, this.hipsClip));
      this.flex.object.updateWorldMatrix(false, true);
      if (k >= 1) (this.state = 'off', this.seenDt = 0);
    }
  }

  private step(): void {
    const P = this.points, s = this.s, ground = this.terrain;
    this.age += STEP;
    const tipping = this.tip();
    // the air takes a little; what lies on the ground is soft, and what is left of its motion goes into it
    const soft = 0.985 - 0.1 * smooth(0.6, 2.4, this.age);
    let had = 0;
    P.forEach((p, i) => {
      const down = p.at.y - ground.ground(p.at.x, p.at.z, p.at.y) < p.radius + 0.01 * s;
      a.copy(p.at).sub(this.prev[i]).multiplyScalar(down ? soft : 0.998).clampLength(0, FASTEST * s * STEP);
      had += (a.lengthSq() + 2 * GRAVITY * STEP * STEP * p.at.y) / this.w[i];
      this.prev[i].copy(p.at);
      p.at.add(a).y -= GRAVITY * STEP * STEP;
    });
    this.pinned();
    const energy = () => P.reduce((sum, p, i) => sum + p.at.distanceToSquared(this.prev[i]) / this.w[i], 0);
    this.frames(q, q2);
    const [hx, hy, hz, cx, cz] = this.axes;
    hx.set(1, 0, 0).applyQuaternion(q), hy.set(0, 1, 0).applyQuaternion(q), hz.set(0, 0, 1).applyQuaternion(q);
    cx.set(1, 0, 0).applyQuaternion(q2), cz.set(0, 0, 1).applyQuaternion(q2);
    for (let round = 0; round < ROUNDS; round++) {
      STICKS.forEach(([i, j, hard], k) => this.hold(i, j, this.rest[k], hard, 0));
      for (const [i, j, least] of this.min) this.hold(i, j, least, 1, 1);
      for (const k of [0, 1]) {
        const out = k ? -1 : 1;
        // a knee folds forward of the line from the hip to the ankle (up, with the thigh raised), an elbow back and out of its line
        this.fold(HJ[k], KN[k], AN[k], n.copy(hz).addScaledVector(hy, 0.7));
        this.fold(SH[k], EL[k], WR[k], n.copy(cz).multiplyScalar(-1).addScaledVector(cx, 0.6 * out));
        // a thigh goes a little way back and across, and not into the splits; an upper arm not far behind the back
        this.side(HJ[k], KN[k], hz, -0.35);
        this.side(HJ[k], KN[k], n.copy(hx).multiplyScalar(out), -0.3);
        this.side(HJ[k], KN[k], n.copy(hx).multiplyScalar(-out), -0.75);
        this.side(SH[k], EL[k], cz, -0.6);
        // an arm out of the trunk
        for (const i of [EL[k], WR[k]]) this.outOf(i, HIPS, CHEST, 0.11 * s + P[i].radius);
      }
      P.forEach((p, i) => {
        // (the walls every third round: the ground is asked five times a point for them)
        if (round % 3 === 0) this.wall(i);
        for (const solid of this.solids) this.keepOut(i, solid);
        const y = ground.ground(p.at.x, p.at.z, p.at.y) + p.radius;
        if (p.at.y >= y) return;
        // it is rubbed to a stop as hard as it is pressed down, and does not spring back up
        const prev = this.prev[i], slid = Math.hypot(p.at.x - prev.x, p.at.z - prev.z);
        const held = slid > 1e-9 ? Math.min((GRIP * (y - p.at.y)) / slid, 1) : 0;
        p.at.x -= (p.at.x - prev.x) * held;
        p.at.z -= (p.at.z - prev.z) * held;
        p.at.y = y;
        if (prev.y < y) prev.y = y;
      });
      this.pinned();
    }
    // sticks and limits pressed against each other would keep the body churning: it may not end a step with more
    // motion than it came with and its weight gave it by coming down
    const has = energy();
    P.forEach((p, i) => (had -= (2 * GRAVITY * STEP * STEP * p.at.y) / this.w[i]));
    if (has > Math.max(had, 0)) {
      const k = Math.sqrt(Math.max(had, 0) / has);
      P.forEach((p, i) => this.prev[i].lerpVectors(p.at, this.prev[i], k));
    }
    // still: by the motion of its weight, so that a hand that twitches does not keep a body awake
    let weight = 0;
    for (const k of this.w) weight += 1 / k;
    this.speed = Math.sqrt(energy() / weight) / STEP;
    // (not while it is being tipped off its side: it is not lying yet)
    // and one that has lain a good while is let be with a little more motion left in it: a heap can go on creeping
    this.still = this.speed < STILL * s * (1 + 3 * smooth(3, 5, this.age)) && !tipping ? this.still + STEP : 0;
    if (this.still >= STILL_FOR) {
      this.frozen = true;
      P.forEach((p, i) => this.prev[i].copy(p.at));
    }
  }

  /**
   * The terrain as a wall: where the ground stands more than a step above a point's ball, the point has come up
   * against something (an overhang counts: the ground is a height and no more). It is put back beside it, to the last
   * place it was clear, along the one way that does it: so it slides along a wall and is not stuck to it. What is lower
   * than a step it lands on; a point that started inside is left until it is out.
   */
  private wall(i: number): void {
    const p = this.points[i], at = p.at, free = this.free[i], g = this.terrain, r = p.radius, top = at.y + WALL * this.s - r;
    const clear = (x: number, z: number) => g.ground(x, z) <= top && g.ground(x + r, z) <= top && g.ground(x - r, z) <= top && g.ground(x, z + r) <= top && g.ground(x, z - r) <= top;
    if (clear(at.x, at.z)) return void free.set(at.x, 1, at.z);
    if (!free.y) return;
    if (clear(free.x, at.z)) at.x = free.x;
    else if (clear(at.x, free.z)) at.z = free.z;
    else (at.x = free.x), (at.z = free.z);
  }

  /** A point put out of a solid by the shortest way, rubbed on it as on the ground, and not sprung back off it. */
  private keepOut(i: number, solid: Solid): void {
    const p = this.points[i], at = p.at, r = p.radius, o = solid.at;
    const box = 'size' in solid, h = box ? solid.size.y : solid.height, y = at.y - o.y;
    if (y <= -r || y >= h + r) return;
    const dx = at.x - o.x, dz = at.z - o.z, top = h + r - y;
    let depth: number;
    if (box) {
      const yaw = solid.yaw ?? 0, cs = Math.cos(yaw), sn = Math.sin(yaw);
      const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs, ex = solid.size.x / 2 + r - Math.abs(lx), ez = solid.size.z / 2 + r - Math.abs(lz);
      if (ex <= 0 || ez <= 0) return;
      if (top <= ex && top <= ez) (n.set(0, 1, 0), (depth = top));
      else if (ex < ez) (n.set(cs, 0, -sn).multiplyScalar(lx < 0 ? -1 : 1), (depth = ex));
      else (n.set(sn, 0, cs).multiplyScalar(lz < 0 ? -1 : 1), (depth = ez));
    } else {
      const far = Math.hypot(dx, dz), side = solid.radius + r - far;
      if (side <= 0) return;
      if (top <= side) (n.set(0, 1, 0), (depth = top));
      else (far > 1e-6 ? n.set(dx / far, 0, dz / far) : n.set(1, 0, 0), (depth = side));
    }
    at.addScaledVector(n, depth);
    const prev = this.prev[i], off = c.copy(at).sub(prev).dot(n), slid = c.addScaledVector(n, -off).length();
    if (slid > 1e-9) at.addScaledVector(c, -Math.min((GRIP * depth) / slid, 1));
    if (off > 0) prev.addScaledVector(n, off);
  }

  /** Two points held `len` apart, or (`least`) no nearer than it; each gives way as it is light. */
  private hold(i: number, j: number, len: number, hard: number, least: number): void {
    const A = this.points[i].at, B = this.points[j].at;
    d.copy(B).sub(A);
    const now = d.length();
    if (now < 1e-6 || (least && now >= len)) return;
    const by = (hard * (now - len)) / now / (this.w[i] + this.w[j]);
    A.addScaledVector(d, by * this.w[i]);
    B.addScaledVector(d, -by * this.w[j]);
  }

  /** The middle joint of a limb kept to the side of the line between its ends that `toward` is on. */
  private fold(i: number, j: number, k: number, toward: Vector3): void {
    const A = this.points[i].at, B = this.points[j].at, C = this.points[k].at;
    d.copy(C).sub(A);
    const along = d.lengthSq();
    if (along < 1e-8) return;
    // the way that is `toward`, square to the limb's line
    e.copy(toward).addScaledVector(d, -toward.dot(d) / along);
    if (e.lengthSq() < 0.04) return;
    e.normalize();
    const t = Math.min(Math.max(c.copy(B).sub(A).dot(d) / along, 0), 1);
    const off = c.addScaledVector(d, -t).dot(e);
    if (off >= 0) return;
    const wj = this.w[j], we = (1 - t) * this.w[i] + t * this.w[k];
    B.addScaledVector(e, (-off * wj) / (wj + we));
    A.addScaledVector(e, (off * (1 - t) * this.w[i]) / (wj + we));
    C.addScaledVector(e, (off * t * this.w[k]) / (wj + we));
  }

  /**
   * A limb's joint `j` no further the wrong way from `i` than `least` of the limb's length, along `dir`. What turns the
   * limb back turns the trunk the other way (the hips and the chest are pushed apart across it): a limit that only
   * pushed the limb would spin the whole body.
   */
  private side(i: number, j: number, dir: Vector3, least: number): void {
    const P = this.points, A = P[i].at, B = P[j].at;
    d.copy(B).sub(A);
    const off = d.dot(dir) - least * d.length();
    if (off >= 0) return;
    const push = -off / (this.w[i] + this.w[j]);
    B.addScaledVector(dir, push * this.w[j]);
    A.addScaledVector(dir, -push * this.w[i]);
    e.copy(P[CHEST].at).sub(P[HIPS].at);
    c.crossVectors(d, dir).cross(e).multiplyScalar(push / e.lengthSq());
    P[CHEST].at.addScaledVector(c, -this.w[CHEST]);
    P[HIPS].at.addScaledVector(c, this.w[HIPS]);
  }

  /** A point pushed out of the trunk: a rod from `i0` to `i1`, `r` thick. */
  private outOf(i: number, i0: number, i1: number, r: number): void {
    const p = this.points[i].at, A = this.points[i0].at, B = this.points[i1].at;
    d.copy(B).sub(A);
    const t = Math.min(Math.max(c.copy(p).sub(A).dot(d) / d.lengthSq(), 0), 1);
    c.addScaledVector(d, -t);
    const now = c.length();
    if (now >= r || now < 1e-6) return;
    const wt = (1 - t) * this.w[i0] + t * this.w[i1], by = (r - now) / now / (this.w[i] + wt);
    p.addScaledVector(c, by * this.w[i]);
    A.addScaledVector(c, -by * (1 - t) * this.w[i0]);
    B.addScaledVector(c, -by * t * this.w[i1]);
  }

  /** `bone`, turned on from where its parent has carried it so that `child` (a place in it) is toward `to`. */
  private aim(bone: Bone, child: Vector3, to: Vector3): Quaternion {
    const parent = this.world.get(bone.parent as Bone)!, out = this.world.get(bone)!;
    out.copy(parent).multiply(this.local.get(bone)!);
    bone.parent!.localToWorld(a.copy(bone.position));
    b.copy(child).normalize().applyQuaternion(out);
    c.copy(to).sub(a).normalize();
    return out.premultiply(arc.setFromUnitVectors(b, c));
  }

  /** Writes a bone's turn from its turn in the scene. */
  private put(bone: Bone): void {
    const parent = this.world.get(bone.parent as Bone) ?? this.root.getWorldQuaternion(q2);
    bone.quaternion.copy(q.copy(parent).invert().multiply(this.world.get(bone)!));
    bone.updateWorldMatrix(false, false);
  }

  /** Turns the bones after the points, over whatever the clip has made of them. */
  private pose(): void {
    const P = this.points, f = this.flex, W = this.world;
    const B = (name: BoneName) => f.getBone(name);
    const hips = B('Hips'), spine = B('Spine'), chest = B('Chest');
    for (const bone of this.bones) {
      clipsOwn(bone);
      this.clip.get(bone)!.copy(bone.quaternion);
    }
    this.hipsClip.copy(hips.position);
    this.root.updateWorldMatrix(true, false);
    const { pelvisQ, chestQ } = this;
    this.frames(pelvisQ, chestQ);
    hips.position.copy(this.root.worldToLocal(a.copy(P[HIPS].at)));
    W.get(hips)!.copy(pelvisQ.multiply(this.pelvis0));
    this.put(hips);
    chestQ.multiply(this.chest0);
    // the waist: half of the turn between the two, then bent so that the chest is where its point is
    const spineQ = W.get(spine)!;
    spineQ.copy(W.get(hips)!).multiply(this.local.get(spine)!).slerp(q.copy(this.local.get(chest)!).invert().premultiply(chestQ), 0.5);
    hips.localToWorld(a.copy(spine.position));
    b.copy(chest.position).normalize().applyQuaternion(spineQ);
    c.copy(P[CHEST].at).sub(a).normalize();
    spineQ.premultiply(arc.setFromUnitVectors(b, c));
    this.put(spine);
    W.get(chest)!.copy(chestQ);
    this.put(chest);
    const neck = B('Neck'), head = B('Head');
    // the neck and the head share the way to the head's point
    this.aim(neck, e.copy(head.position).add(this.headAt), P[HEAD].at);
    this.put(neck);
    this.aim(head, this.headAt, P[HEAD].at);
    this.put(head);
    for (const k of [0, 1]) {
      const side = k ? 'Right' : 'Left';
      const [clav, upper, lower, hand] = [B(`${side}Shoulder`), B(`${side}UpperArm`), B(`${side}LowerArm`), B(`${side}Hand`)];
      W.get(clav)!.copy(chestQ).multiply(this.local.get(clav)!);
      this.put(clav);
      this.limb(upper, lower, hand, P[EL[k]].at, P[WR[k]].at, this.hinge[k]);
      W.get(hand)!.copy(W.get(lower)!).multiply(this.local.get(hand)!);
      this.put(hand);
      const [thigh, shin, foot, toes] = [B(`${side}UpperLeg`), B(`${side}LowerLeg`), B(`${side}Foot`), B(`${side}Toes`)];
      // (what is past a stump goes on as its bone had it: there is nothing of it to see)
      if (this.cut[k] === 2) {
        this.aim(thigh, shin.position, P[KN[k]].at);
        this.put(thigh);
        W.get(shin)!.copy(W.get(thigh)!).multiply(this.local.get(shin)!);
        this.put(shin);
      } else this.limb(thigh, shin, foot, P[KN[k]].at, P[AN[k]].at, this.hinge[2 + k]);
      if (this.cut[k]) W.get(foot)!.copy(W.get(shin)!).multiply(this.local.get(foot)!);
      else this.aim(foot, toes.position, P[TOE[k]].at);
      this.put(foot);
      W.get(toes)!.copy(W.get(foot)!).multiply(this.local.get(toes)!);
      this.put(toes);
    }
    for (const bone of this.bones) madeOf(bone, this.clip.get(bone)!);
    madeOf(hips, this.hipsClip);
    this.flex.object.updateWorldMatrix(false, true);
  }

  /** An upper and a lower bone laid along their sticks, the upper one rolled until the joint folds on its own axis. */
  private limb(upper: Bone, lower: Bone, end: Bone, mid: Vector3, tip: Vector3, hinge: Vector3): void {
    const U = this.aim(upper, lower.position, mid);
    upper.parent!.localToWorld(a.copy(upper.position));
    d.copy(mid).sub(a).normalize();
    e.copy(tip).sub(mid).normalize();
    n.crossVectors(d, e);
    const bent = n.length();
    if (bent > 0.05) {
      n.divideScalar(bent);
      b.copy(hinge).applyQuaternion(U);
      b.addScaledVector(d, -b.dot(d)).normalize();
      const roll = Math.atan2(c.crossVectors(b, n).dot(d), b.dot(n));
      U.premultiply(arc.setFromAxisAngle(d, roll * smooth(0.08, 0.35, bent)));
    }
    this.put(upper);
    this.aim(lower, end.position, tip);
    this.put(lower);
  }

  /**
   * How it lies, for getting up: on its `back` or its `front`, the clip that gets up from that, and where the game
   * should put the flexoid (`at` for its object's place, `yaw` for its turn about Y, radians) so that the clip's first
   * frame lies over the doll.
   */
  lies(): { on: 'back' | 'front'; at: Vector3; yaw: number; clip: ClipName } {
    const P = this.points;
    if (this.state === 'off') this.read(this.seen.map((_, i) => P[i].at));
    // the way the chest faces: up, it is on its back
    a.copy(P[SH[0]].at).sub(P[SH[1]].at);
    n.crossVectors(a, b.copy(P[NECK].at).sub(P[CHEST].at));
    const on = n.y > 0 ? 'back' : 'front';
    const clip: ClipName = on === 'back' ? 'GetUp' : 'GetUpFront';
    // both clips start with the feet where they will stand: on the back the head is behind that spot, on the front ahead of it
    d.copy(P[CHEST].at).sub(P[HIPS].at).setY(0);
    if (d.lengthSq() < 1e-6) d.copy(n).setY(0);
    d.normalize().multiplyScalar(on === 'back' ? -1 : 1);
    const yaw = Math.atan2(d.x, d.z);
    const hips = this.flex.getClip(clip).tracks.find((t) => t.name === 'Hips.position')!.values;
    const at = new Vector3(P[HIPS].at.x - (hips[0] * Math.cos(yaw) + hips[2] * Math.sin(yaw)), 0, P[HIPS].at.z - (-hips[0] * Math.sin(yaw) + hips[2] * Math.cos(yaw)));
    at.y = this.terrain.ground(at.x, at.z, P[HIPS].at.y);
    return { on, at, yaw, clip };
  }

  /**
   * Gives the body back to its clip over `fade` seconds. Before it the game has put the flexoid where `lies()` said and
   * started the clip (`play(clip, { fade: 0 })`); the doll stays where it lay, and each bone goes from there to what the
   * clip makes of it. Go on calling `update`.
   */
  release(fade = 0.35): void {
    if (this.state === 'off') return;
    this.state = 'out';
    this.fade = fade;
    this.faded = 0;
    if (fade <= 0) this.update(0);
  }
}
