import { Matrix4, Quaternion, Vector3 } from 'three';
import { wristStrain, anklePoint, ankleTurn, ANKLE_TURN, forearmTurn, hipFlex, hipRoll, rollMost, shoulderWrung, clampFoot, clampForearm, clampNeck, clampShoulder, clampSpine, eased, leastReach, limiting, rangeOf } from './limits';
import { BONE_DEFS, BONE_NAMES, BONE_PARENT, BoneName, FINGERS } from '../core/bones';
import type { Aside, Kept } from '../carry';
import { GRIP_LEAN, gripFrame, Hand, pinchedHand } from '../hold';
import { Rig } from '../core/rig';
import { eyeOf, mouthOf } from '../core/face';
import { Manner, NO_MANNER } from './manner';
import type { Workplace } from './gait';
import { clamp, DEG, lerp, smoothstep, hyp } from '../core/math';

const AX = new Vector3(1, 0, 0);
const AY = new Vector3(0, 1, 0);
const AZ = new Vector3(0, 0, 1);
const _q = new Quaternion();

export const rx = (deg: number) => new Quaternion().setFromAxisAngle(AX, deg * DEG);
export const ry = (deg: number) => new Quaternion().setFromAxisAngle(AY, deg * DEG);
export const rz = (deg: number) => new Quaternion().setFromAxisAngle(AZ, deg * DEG);

/** Yaw, then pitch, then roll. Positive: lean forward / turn left / tip right. */
export function ypr(pitch = 0, yaw = 0, roll = 0): Quaternion {
  return ry(yaw).multiply(rx(pitch)).multiply(rz(roll));
}

export interface ArmPose {
  /** 0 = T-pose, -80 = hanging at the side, +80 = straight up. */
  raise?: number;
  /** Swing a hanging arm forward (+) or back (-). */
  swing?: number;
  /** Bring a raised arm forward across the body. */
  fwd?: number;
  /** Rotate along the arm: + turns the palm forward / up. */
  twist?: number;
  elbow?: number;
  /** Lift the shoulder (shrug). */
  shrug?: number;
  /** Wrist: bend (palm side), side-to-side, and roll. */
  wrist?: [number, number, number];
}

/** Send a hand somewhere: the arm is solved to put the wrist there. */
export interface Reach {
  /**
   * Where the wrist goes (reference metres, as for a figure 1.75 m tall), in
   * the frame of `space`. x is towards the arm's own side, so the same numbers
   * serve both arms; y is up, z forward.
   */
  at: [number, number, number];
  /**
   * 'world': from the spot on the floor under the figure. 'hips', 'chest',
   * 'head': from that joint, turning with it. 'body': from the chest joint but
   * square to the world, for hands that hold a line while the trunk turns
   * behind them. Default 'chest'.
   *
   * 'eye': from the eye on the arm's own side, turning with the head, wherever this body's eyes are in it (a child's
   * are further from the neck than `K` says): [0, 0, 0.3] is 30 cm straight before that eye. For a glass held up to it.
   * 'mouth': the same from the middle of the lips (`mouthOf`), for what is drunk from.
   *
   * 'view': from the middle between the two eyes, wherever the head has them, but square to the world as 'body' is: for a
   * gun looked along, which points where it points however the head is laid over its stock.
   *
   * 'carry': from the place on the body where the thing the clip is about is kept (`ClipInfo.carry`), in that thing's
   * own axes and not mirrored. There it is the hand's grip point that goes to the spot, not the wrist, and the forearm
   * and the wrist turn the hand to lie along the handle: [0, 0, 0] is the hand closed on a hilt in its scabbard.
   */
  space?: 'world' | 'hips' | 'chest' | 'head' | 'eye' | 'mouth' | 'view' | 'body' | 'carry';
  /**
   * Which point of the hand goes to the spot: its wrist (the default), its grip point ('grip': where it has a handle,
   * `Flexoid.grips`) or the tips of thumb and forefinger where they pinch a small thing ('pinch'). For a hand on a thing
   * that stands in the world: a wrist sent there leaves the palm where the arm happens to turn it, which is another
   * place on every body. The hand is turned as the clip has it (`arm`, `roll`), and the arm is solved until the point is there.
   */
  point?: 'wrist' | 'grip' | 'pinch';
  /**
   * With `point`: which way the fist's own line points (out past the thumb, the way a handle in it runs), in the frame
   * of `space` (x towards the arm's own side). The hand is turned from how the clip has it (`arm`, `roll`) by the least
   * turn that lays it so, the forearm taking what is a turn about itself and the wrist the rest, as far as each goes,
   * and the arm is solved with the point still at the spot. For a thing brought to the face, which every body's arm
   * comes to from another side: the neck of a bottle towards the lips.
   */
  along?: [number, number, number];
  /** With `point`: a point of the thing held goes to the spot instead, this far from there in the grip's own axes, in metres whatever the body (the point of a pen, 3.5 cm down from the fingers). As the hand has the thing, not as `grip()` aims it. */
  tip?: [number, number, number];
  /** With 'carry': 0..1, how far the thing has come along its way out of what keeps it (`CarryInfo.pull`). No further than the arm can follow. */
  out?: number;
  /**
   * In a clip that draws or puts away (`ClipInfo.carry`): 0..1, how far the hand is turned to lie along the handle of
   * the thing, as that lies on its way out (`threaded`). Default 1 with 'carry', 0 anywhere else: give it to a reach
   * the hand makes while the blade is still coming out of its scabbard. Below 0 the hand lies the other way round,
   * thumb to the mouth: the hand that steadies a scabbard.
   */
  hand?: number;
  /**
   * With a hand turned to a handle (`hand`): the side of the handle the wrist is on, in the chest's frame as `elbow`
   * is. The hand that goes to a hilt at the far hip comes to it from the front. Left out, whichever side is the least
   * turn; in a pocket or a bag (`CarryInfo.inside`), the side the place itself has it, palm the way it faces there.
   * 'arm': the side the forearm comes from, wherever the handle and the arm have got to. A fixed side fails where the
   * handle comes to point that way itself, as a hilt does on its way out of a scabbard that was laid level.
   */
  from?: [number, number, number] | 'arm';
  /** Which way the elbow points, in the chest's frame: default down, a little out and back. */
  elbow?: [number, number, number];
  /**
   * Turn of the forearm, degrees. At 0 the palm faces across the bend of the
   * elbow (thumb up on a forearm held out in front); + turns it up, - down.
   */
  roll?: number;
  /** 0..1: how far the arm has gone over from its posed angles (see `arm`) to the reach. Default 1. */
  mix?: number;
  /**
   * A thing that is stiff in this hand and stands on the ground (a cane, a staff): `tip` is its foot from the wrist,
   * on the hand bone (x out along the arm on either side), and `at` where that foot goes, from the spot on the floor
   * under the figure (x towards the arm's own side). The wrist then goes as near to the reach's own place as it can be
   * with the foot there and the arm no longer than it is, and the hand is turned until the thing points at the spot:
   * the forearm takes what is a turn about itself and the wrist the rest, as far as each goes. `fwd` is the thing's
   * own front, on the hand bone as `tip` is: it is turned about itself to face where the chest does. `rel`: `at` is
   * from the reach's own place instead, for a thing carried with its foot off the ground. `mix` and reaches laid over
   * do not go with it.
   */
  plant?: { tip: [number, number, number]; at: [number, number, number]; fwd?: [number, number, number]; rel?: boolean };
}

export interface FootPose {
  /** Offset of the sole from its rest spot, in leg lengths. */
  x?: number;
  y?: number;
  z?: number;
  /** + = toes down / heel up, - = toes up. */
  pitch?: number;
  /** + = toes out. */
  yaw?: number;
  /**
   * 0..1: how far the foot is off the ground for good (swimming, tumbling,
   * hanging). At 1 it turns about its own ankle instead of rolling over the
   * toes or the heel, and the toes stay straight.
   */
  free?: number;
  /** Degrees the knee is swung out about the line from the hip to the ankle, from where the foot's yaw has it (sat cross-legged, the feet under the other knees): as far as the hip turns. */
  knee?: number;
  /** 0..1: how far its pitch and yaw are counted from how the hips are turned instead of from the ground: the foot of somebody who lies on their side. Goes with `free`. */
  along?: number;
}

/** Where a held thing points, in the character's space (x to its left, y up, z ahead); 'other' is towards the other hand's grip, 'eye' towards the eye on the hand's own side (`eyeOf`), 'mouth' towards the lips (`mouthOf`). */
export interface GripAim {
  /** Where the thing's +Y goes: a blade, the head of an axe, the eyepiece of a glass. */
  up?: [number, number, number] | 'other' | 'eye' | 'mouth';
  /** Where its +Z faces: a barrel, the edge that cuts. */
  fwd?: [number, number, number] | 'other' | 'eye' | 'mouth';
  /** With 'eye' or 'mouth': the point of the thing that is turned to the eye, where that is not the grip itself: in the thing's own axes, in metres whatever the body (the middle of a dial that stands over the fist). */
  face?: [number, number, number];
  /** With 'other': where it points instead once the other hand has let go of it, and how far gone that hand is (0..1). With 'eye' or 'mouth': where it points while it is not held up to them, and how far it is from being so. */
  free?: [number, number, number];
  freed?: number;
  /** Which of the two is met exactly when both are given (default 'up'); the other as nearly as can be. */
  lead?: 'up' | 'fwd';
  /** 0..1: fades it in from the way the hand holds a thing by itself. */
  mix?: number;
  /**
   * 0..1: the thing lies on the flat of the hand and not in the fist: its +Z out of the palm and its +X along the
   * fingers of a left hand (a board, a book, a slate), whichever way the hand is turned. That is then what `mix`
   * fades the aim in from, and what a thing let go by what kept it (`stowed`) comes to lie as.
   */
  flat?: number;
  /**
   * 0..1: how far the thing lies as it does where the body keeps it (`ClipInfo.carry`), whatever the rest says and
   * whichever way the hand is turned on it. At 1 a blade is in line with its scabbard, and once the hand leaves that
   * line it still runs through the mouth (`threaded`). A thing that has come clear is let go of it by itself.
   */
  stowed?: number;
  /**
   * The fist keeps hold: the thing goes where the hand can bring it, and no further. The hand comes round as quick as in a
   * blow, and the thing leans out of the line of the fist by `FIRM.lean` at the most and turns about its handle by `FIRM.turn`
   * (else what the hand cannot do the thing does by itself, through the fingers). For what is swung and thrust.
   */
  firm?: boolean;
  /** The thing is the other way up in the fist, its +Y out past the little finger: a dagger to stab down with. `up` and `fwd` are said of the fist, as if it were not. */
  turned?: boolean;
}

/**
 * One frame of animation, described with a few readable controls. Legs are
 * solved with IK from foot targets, so feet never slide through the floor.
 */
export class Pose {
  q = {} as Record<BoneName, Quaternion>;
  /** Hips offset from rest in leg lengths. */
  hipsOffset = new Vector3();
  footL: Required<FootPose> = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, free: 0, knee: 0, along: 0 };
  footR: Required<FootPose> = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, free: 0, knee: 0, along: 0 };
  /** Finger curl per hand, 0..1. */
  curl = { L: 0.26, R: 0.26 };
  /** 0..1: the fingers hook into a mouth the hand lies over (a place it leaves across its own length), where the clip is at such a place. */
  hook = { L: 0, R: 0 };
  /** Index finger on its own (pointing), where it is not to follow the hand's curl. */
  index: { L: number | null; R: number | null } = { L: null, R: null };
  thumb: { L: number | null; R: number | null } = { L: null, R: null };
  /** 0..1: the thumb brought round under the palm, its pad turned to the fingers' (see `hand`). */
  oppose = { L: 0, R: 0 };
  /** 0..1: the fingers bent at the knuckles alone and straight beyond them (see `hand`). */
  flat = { L: 0, R: 0 };
  /** 0..1: the opposed thumb stood out from the palm, for a thing as thick as a hand spans (see `hand`). */
  span = { L: 0, R: 0 };
  reachL: Reach | null = null;
  reachR: Reach | null = null;
  /** Reaches laid over the first, in order (see `reachOver`). */
  over: { L: Reach[]; R: Reach[] } = { L: [], R: [] };
  /** Which way the thing in each hand points, where the clip says (see `grip`). */
  grips: { L: GripAim | null; R: GripAim | null } = { L: null, R: null };
  /**
   * In a clip that draws or puts away: the turn of the bone its place hangs on as the hands are to take it, where
   * that is not the turn the bone has. A scabbard let go of swings back by itself, and the hand that has just drawn
   * from it is not to follow.
   */
  carryTurn: { bone: BoneName; q: Quaternion } | null = null;
  /** In a clip that draws or puts away: 0..1, how far whatever the outfit lays over the place is held out of the hand's way (`underTails`). Nothing happens where nothing lies over it. */
  aside = 0;
  /** 0..1: how far the head is lifted out of the body's own stoop, to face where the clip turns it: a glass at the eye looks level for a bent back too. Nothing where the body does not stoop. */
  headLevel = 0;
  /** The trunk as the clip wrote it, where something was laid under the arms since (`keep`): hands that are away from the body stay where that has them. */
  written: { hips: Vector3; Hips: Quaternion; Spine: Quaternion; Chest: Quaternion } | null = null;
  /** What of the body shows in how it goes (`mannerOf`): set once by whoever bakes, and left alone by `reset`. */
  manner: Manner = NO_MANNER;
  /** How big the body is against the 1.75 m that lengths are given for (the rig's `K`), for a clip done at a thing that has its own size: set once by whoever bakes, and left alone by `reset`. */
  size = 1;
  /** What the clip is done at, where the character was told (`Flexoid.workAt`): set once by whoever bakes, and left alone by `reset`. */
  work: Workplace = {};
  /**
   * How far what the figure wears stands before its left and its right eye, in metres (`beforeEyes`): the lens of its
   * spectacles, a visor; 0 for a bare eye. Set once by whoever bakes, and left alone by `reset`. A clip asks with
   * `beforeEye`, and says that it does (`ClipDef.toEye`), for it is baked again when the outfit changes this.
   */
  lens: [number, number] = [0, 0];
  /** How far what is worn stands before the eye of that side (`lens`), for a clip that brings a thing or a hand there: it stops that far out. */
  beforeEye(side: 'L' | 'R' = 'R'): number {
    this.askedEye = true;
    return this.lens[side === 'L' ? 0 : 1];
  }
  /** A clip asked what is before an eye (`beforeEye`) since this was last put to false. */
  askedEye = false;

  constructor() {
    for (const n of BONE_NAMES) this.q[n] = new Quaternion();
  }

  reset(): this {
    for (const n of BONE_NAMES) this.q[n].identity();
    this.hipsOffset.set(0, 0, 0);
    this.footL = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, free: 0, knee: 0, along: 0 };
    this.footR = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, free: 0, knee: 0, along: 0 };
    this.curl.L = this.curl.R = 0.26;
    this.hook.L = this.hook.R = 0;
    this.reachL = this.reachR = null;
    this.over.L = [];
    this.over.R = [];
    this.grips.L = this.grips.R = null;
    this.index.L = this.index.R = null;
    this.thumb.L = this.thumb.R = null;
    this.oppose.L = this.oppose.R = this.flat.L = this.flat.R = this.span.L = this.span.R = 0;
    this.carryTurn = null;
    this.aside = 0;
    this.headLevel = 0;
    this.written = null;
    return this;
  }

  /** Remembers the trunk as it is posed by now: it is about to be moved under the arms and the head, which stay (`settleOver`). */
  keep(): this {
    this.written ??= { hips: this.hipsOffset.clone(), Hips: this.q.Hips.clone(), Spine: this.q.Spine.clone(), Chest: this.q.Chest.clone() };
    return this;
  }
  /** After `keep` and a move of the trunk: the head looks where it looked and the arms hang or point as they did, whatever is under them now. */
  settleOver(): this {
    const w = this.written;
    if (!w) return this;
    // (the turn of the chest since, in its own frame: what stands on it takes it back)
    const undo = this.q.Hips.clone().multiply(this.q.Spine).multiply(this.q.Chest).invert().multiply(_q.copy(w.Hips).multiply(w.Spine).multiply(w.Chest));
    this.q.Neck.premultiply(undo);
    for (const s of ['Left', 'Right'] as const) {
      const shoulder = this.q[`${s}Shoulder`];
      this.q[`${s}UpperArm`].premultiply(shoulder.clone().invert().multiply(undo).multiply(shoulder));
    }
    return this;
  }

  /**
   * Finger curl: 0 = flat hand, 0.26 = relaxed (the default), 1 = fist. `index`
   * and `thumb` curl those two on their own: a fist with index 0 points, a
   * fist with thumb 0 is a thumbs-up. A `thumb` under 0 (to -1) lays it back
   * into the plane of the palm, as a hand flat under a book or a tray has it.
   */
  fingers(side: 'L' | 'R' | 'both', curl: number, index: number | null = null, thumb: number | null = null): this {
    if (side !== 'R') {
      this.curl.L = curl;
      this.index.L = index;
      this.thumb.L = thumb;
    }
    if (side !== 'L') {
      this.curl.R = curl;
      this.index.R = index;
      this.thumb.R = thumb;
    }
    return this;
  }

  /**
   * How a hand closes on something, on top of `fingers`. `oppose` (0..1) swings the thumb from beside the palm round
   * under it, its pad turned to face the fingers': what a hand does to have a thing between thumb and fingers, and a
   * fist to lay its thumb over them. `flat` (0..1) takes the curl to the knuckles and leaves the fingers straight
   * beyond: fingers laid flat on a thing (a burger, a book, a plate's edge), a hand like a bird's bill; with it a
   * curl under 0 (to -0.25) bends them back at the knuckles, as fingers pressed on a thing from above are. `span` (0..1)
   * stands the opposed thumb out from the palm, square to it at 1: the hand open for something as thick as it spans.
   */
  hand(side: 'L' | 'R' | 'both', oppose: number, flat = 0, span = 0): this {
    if (side !== 'R') (this.oppose.L = oppose), (this.flat.L = flat), (this.span.L = span);
    if (side !== 'L') (this.oppose.R = oppose), (this.flat.R = flat), (this.span.R = span);
    return this;
  }

  /**
   * Which way the thing in a hand points, for a clip drawn for a tool or a weapon: the arms are placed by
   * their hands and the wrist does not know what it holds. The hand that has the thing in its fist is turned to
   * it by the solver, forearm and wrist as far as they go (`Solver.holds`), with the grip point where it was;
   * what is left over is the grip point's turn in the hand.
   */
  grip(side: 'L' | 'R', aim: GripAim): this {
    this.grips[side] = aim;
    return this;
  }

  hips(x: number, y: number, z: number, pitch = 0, yaw = 0, roll = 0): this {
    this.hipsOffset.set(x, y, z);
    this.q.Hips.copy(ypr(pitch, yaw, roll));
    return this;
  }
  /** Spread over the two spine bones. */
  spine(pitch = 0, yaw = 0, roll = 0): this {
    this.q.Spine.copy(ypr(pitch * 0.5, yaw * 0.5, roll * 0.5));
    this.q.Chest.copy(ypr(pitch * 0.5, yaw * 0.5, roll * 0.5));
    return this;
  }
  /** Spread over neck and head. */
  head(pitch = 0, yaw = 0, roll = 0): this {
    this.q.Neck.copy(ypr(pitch * 0.4, yaw * 0.4, roll * 0.4));
    this.q.Head.copy(ypr(pitch * 0.6, yaw * 0.6, roll * 0.6));
    return this;
  }
  arm(side: 'L' | 'R', a: ArmPose): this {
    const s = side === 'L' ? 1 : -1;
    const P = side === 'L' ? 'Left' : 'Right';
    const q = ry(-s * (a.fwd ?? 0))
      .multiply(rx(-(a.swing ?? 0)))
      .multiply(rz(s * (a.raise ?? 0)))
      .multiply(rx(-(a.twist ?? 0)));
    this.q[(P + 'UpperArm') as BoneName].copy(q);
    this.q[(P + 'LowerArm') as BoneName].copy(ry(-s * (a.elbow ?? 0)));
    this.q[(P + 'Shoulder') as BoneName].copy(rz(s * (a.shrug ?? 0)));
    const w = a.wrist ?? [0, 0, 0];
    this.q[(P + 'Hand') as BoneName].copy(rz(-s * w[0]).multiply(ry(-s * w[1])).multiply(rx(-w[2])));
    return this;
  }
  /**
   * Put a wrist at a point: on the chin, on a hip, on the floor, on the other
   * hand. Shrug and wrist still come from `arm`; with `mix` below 1 the arm is
   * part of the way there from the angles `arm` gave it.
   */
  reach(side: 'L' | 'R', r: Reach): this {
    if (side === 'L') this.reachL = r;
    else this.reachR = r;
    return this;
  }
  /**
   * Another reach laid over what the arm has so far: at `mix` 1 the arm is all its own, below that the wrist is part
   * of the way there from where `reach` (or the reach laid over before it) had it. For a hand that goes from one
   * place to another: it travels between them, and the elbow with it.
   */
  reachOver(side: 'L' | 'R', r: Reach): this {
    this.over[side].push(r);
    return this;
  }
  foot(side: 'L' | 'R', f: FootPose): this {
    const t = side === 'L' ? this.footL : this.footR;
    Object.assign(t, { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, free: 0, knee: 0, along: 0 }, f);
    return this;
  }

  /** The same pose the other way round, left for right: what a left-hander does with a clip drawn for the right hand. */
  mirror(): this {
    const flip = (q: Quaternion) => q.set(q.x, -q.y, -q.z, q.w);
    for (const n of BONE_NAMES) {
      if (n.startsWith('Left')) {
        const a = this.q[n], b = this.q[('Right' + n.slice(4)) as BoneName];
        _q.copy(a);
        a.copy(flip(b));
        b.copy(flip(_q));
      } else if (!n.startsWith('Right')) flip(this.q[n]);
    }
    this.hipsOffset.x = -this.hipsOffset.x;
    [this.footL, this.footR] = [this.footR, this.footL];
    this.footL.x = -this.footL.x;
    this.footR.x = -this.footR.x;
    for (const o of [this.curl, this.hook, this.index, this.thumb, this.oppose, this.flat, this.span, this.over, this.grips] as { L: unknown; R: unknown }[]) [o.L, o.R] = [o.R, o.L];
    [this.reachL, this.reachR] = [this.reachR, this.reachL];
    // a place in a kept thing's own axes: the thing is not mirrored, so its own left changes sides
    const there = (r: Reach): Reach => (r.space === 'carry' ? { ...r, at: [-r.at[0], r.at[1], r.at[2]] } : r.tip ? { ...r, tip: [-r.tip[0], r.tip[1], r.tip[2]] } : r);
    if (this.reachL) this.reachL = there(this.reachL);
    if (this.reachR) this.reachR = there(this.reachR);
    this.over.L = this.over.L.map(there);
    this.over.R = this.over.R.map(there);
    if (this.carryTurn) {
      const b = this.carryTurn.bone;
      this.carryTurn = { bone: (b.startsWith('Left') ? 'Right' + b.slice(4) : b.startsWith('Right') ? 'Left' + b.slice(5) : b) as BoneName, q: flip(this.carryTurn.q.clone()) };
    }
    const way = <T>(v: T): T => (Array.isArray(v) ? ([-v[0], v[1], v[2]] as T) : v);
    for (const side of ['L', 'R'] as const) {
      const g = this.grips[side];
      if (g) this.grips[side] = { ...g, up: way(g.up), fwd: way(g.fwd), free: way(g.free), face: way(g.face) };
    }
    return this;
  }
}

/** Solved pose: local rotations for every bone plus the hips position. */
export interface Frame {
  q: Quaternion[];
  hips: Vector3;
  chestQ: Quaternion;
  chestP: Vector3;
  /** Where the thing the clip is about is kept, and how it lies there, in the character's space: only for a clip that says (`ClipInfo.carry`). */
  carry?: { at: Vector3; q: Quaternion };
  /** And what the other hand takes, of a clip that is for both (`ClipCarry.both`). */
  carryToo?: { at: Vector3; q: Quaternion };
}

/** Which way the elbow points where a reach does not say, in the chest's frame: down, a little out and back. */
const ELBOW: readonly number[] = [0.35, -1, -0.3];
/** How far the forearm turns, and the wrist bends, to lay a hand along a handle (radians). */
const ROLL = 2;
/** How often a hand that cannot turn far enough to stand its thing on a spot is moved towards where it can (`Reach.plant`), and how far each time (reference metres). */
/** How far the grip point may come off its place when a hand is turned to the thing it has (`Solver.holds`), reference metres. */
const LAY_OFF = 0.004;
/** The least bend such a turn leaves an elbow that had as much (radians). */
const LAY_BENT = 0.45;
/** The most the upper arm is turned for it (radians): the hand is turned to the thing, the arm is not swung round for the hand. */
const LAY_ARM = 0.7;
/** And the furthest the wrist is moved for it, round the grip point that stays (reference metres). */
const LAY_WRIST = 0.09;
/** How far the forearm's share of a turn may be moved to ease the wrist of a hand that is turned to its thing (radians). */
const LAY_SHARE = 0.5;
/** The turn up to which a hand follows the thing it has all the way, and the turn from which it does not follow at all (radians). */
const LAY_MOST = [140 * DEG, 175 * DEG];
/** How fast a hand comes round to the thing it has (radians a second). */
const LAY_RATE = 480 * DEG;
/** And in a blow, with a fist that keeps hold (`GripAim.firm`): a wrist and a forearm that throw a blade round do that. */
const LAY_BLOW = 1500 * DEG;
/** How far a thing leans out of the line of a fist that keeps hold of it, along the palm, and turns in it about its own handle (radians): the fingers are still round it. */
export const FIRM = { lean: 14 * DEG, turn: 30 * DEG };
const PLANT_PASSES = 6, PLANT_STEP = 0.04;
const WRIST = 1.2;
/** A thumb opposed all the way: degrees its first bone swings under the palm, stands out from it at a span of 1 and turns about itself, and how much less of its own curl that bone then has. */
export const OPPOSE = { swing: 60, out: 48, turn: 55, less: 0.5 };
/** How far the thumb of a fist is itself curled, lying over the fingers. */
export const FIST_THUMB = 0.6;
/** Degrees a thumb is laid back from its rest, towards the back of the hand, at a curl of -1: into the plane of a flat hand. */
export const THUMB_BACK = 30;
/** Fingers laid flat: degrees of bend at the knuckle for a curl of 1 (and the most), what is left for the two joints beyond, and the least curl: under 0 they bend back at the knuckles. */
export const FLAT = { knuckle: 150, most: 92, mid: 24, tip: 12, back: -0.25 };
/** The curl of fingers hooked into a mouth the hand lies over. */
const HOOK = 0.6;
/** From where the hand takes a kept thing to the mouth of what keeps it, and how far past its way out it goes before it is all the hand's (metres). */
const MOUTH = 0.07;
const CLEAR = 0.3;

const _back = new Vector3();
const _to = new Vector3();

/**
 * How a thing lies on its way out of what keeps it, or back in, with its grip point at `g`: turned from the way it
 * sits there so that its way out still runs through the mouth, as a blade has to. `near` is 1 until it is clear and 0
 * once it is well away. `at` and `q` are where it is kept (`Frame.carry`), `pull` its way out, `K` the scale they are in.
 */
export function threaded(at: Vector3, q: Quaternion, pull: readonly number[], g: Vector3, K = 1): { q: Quaternion; near: number } {
  const back = _back.set(-pull[0], -pull[1], -pull[2]);
  const len = back.length() * K;
  const to = _to.copy(at).sub(g);
  if (len < 1e-6) return { q: q.clone(), near: 1 - smoothstep(MOUTH * K, (MOUTH + CLEAR) * K, to.length()) };
  back.normalize().applyQuaternion(q);
  const far = to.addScaledVector(back, MOUTH * K).length();
  const lie = far > 1e-6 ? new Quaternion().setFromUnitVectors(back, to.multiplyScalar(1 / far)).multiply(q) : q.clone();
  return { q: lie, near: 1 - smoothstep(len + MOUTH * K, len + (MOUTH + CLEAR) * K, far) };
}

const _v = new Vector3();
const _x = new Vector3();
const _y = new Vector3();
const _q2 = new Quaternion();
const _z = new Vector3();

export function basisQuat(x: Vector3, y: Vector3, z: Vector3): Quaternion {
  // rotation matrix columns → quaternion
  const m00 = x.x, m01 = y.x, m02 = z.x, m10 = x.y, m11 = y.y, m12 = z.y, m20 = x.z, m21 = y.z, m22 = z.z;
  const tr = m00 + m11 + m22;
  const q = new Quaternion();
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    q.set((m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s);
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    q.set(0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s);
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    q.set((m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s);
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    q.set((m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s);
  }
  return q.normalize();
}

const _m = new Matrix4();
/** The grip's turn (in the character's space) that points a held thing the way the clip asks, from the way the hand holds it by itself. `eye`: the way from the grip to the eye on its side. */
/** `other` is the way to the other hand; `eye` the way to the eye on the hand's side and how far it is, in metres. */
export function aimGrip(aim: GripAim, held: Quaternion, other: Vector3, side: 'L' | 'R', eye: Vector3 | null = null): Quaternion {
  // (on the flat of the hand a thing is a quarter turn round from how a fist has it: its face where the palm faces)
  const nat = aim.flat ? held.clone().multiply(_q.setFromAxisAngle(_y.set(0, 1, 0), (side === 'L' ? -1 : 1) * (Math.PI / 2) * clamp(aim.flat, 0, 1))) : held;
  const turned = (to: Vector3 | null): Quaternion => {
    const dir = (v: GripAim['up']) => (v === undefined ? null : v === 'eye' || v === 'mouth' ? (to ? (aim.free ? to.clone().normalize().lerp(_z.set(...aim.free).normalize(), clamp(aim.freed ?? 0, 0, 1)).normalize() : to.clone().normalize()) : null) : v === 'other' ? (aim.free ? other.clone().lerp(_z.set(...aim.free).normalize(), clamp(aim.freed ?? 0, 0, 1)).normalize() : other.clone()) : new Vector3(...v).normalize());
    const up = dir(aim.up);
    const fwd = dir(aim.fwd);
    const q = nat.clone();
    if (up && fwd) {
      if (aim.lead === 'fwd') up.addScaledVector(fwd, -up.dot(fwd)).normalize();
      else fwd.addScaledVector(up, -fwd.dot(up)).normalize();
      q.setFromRotationMatrix(_m.makeBasis(_y.crossVectors(up, fwd), up, fwd));
    } else if (up) q.setFromUnitVectors(_y.set(0, 1, 0).applyQuaternion(nat), up).multiply(nat);
    else if (fwd) q.setFromUnitVectors(_z.set(0, 0, 1).applyQuaternion(nat), fwd).multiply(nat);
    return q;
  };
  let q = turned(eye);
  // a dial over the fist: it is the dial that faces the eye, and where the dial is depends on how the thing is turned
  // (only what the dial is off to the side of the line that is turned to the eye is taken from the way there: how far along that line it is
  // changes nothing of where the line points, and taken off as well it leaves next to nothing to aim by where the dial is at the eye)
  const yEye = aim.up === 'eye' || aim.up === 'mouth';
  if (eye && aim.face) for (let i = 0; i < 6; i++) q = turned(new Vector3(aim.face[0], yEye ? 0 : aim.face[1], yEye ? aim.face[2] : 0).applyQuaternion(q).negate().add(eye));
  return nat.clone().slerp(q, clamp(aim.mix ?? 1, 0, 1));
}

/** A thing in a fist that keeps hold of it (`GripAim.firm`): from how the clip would have it (`q`, written over) to as near that as the fingers are still round it. `held`: how the fist has it by itself. */
export function firmly(q: Quaternion, held: Quaternion): Quaternion {
  const off = held.clone().invert().multiply(q), up = _y.set(0, 1, 0), way = _v.copy(up).applyQuaternion(off);
  const lean = new Quaternion().setFromUnitVectors(up, way), about = lean.clone().invert().multiply(off);
  const less = (a: Quaternion, most: number) => { const by = a.angleTo(_q2.identity()); return by > most ? a.slerp(_q2.identity(), 1 - most / by) : a; };
  return q.copy(held).multiply(less(lean, FIRM.lean)).multiply(less(about, FIRM.turn));
}

/** Turns Pose controls into bone rotations for one specific skeleton. */
export class Solver {
  private K: number;
  private legLen: number;
  private off = {} as Record<BoneName, Vector3>;
  /** The left eye from the head's joint (`eyeOf`), and the lips (`mouthOf`). */
  private eye: Vector3;
  private lips: Vector3;
  private toesY: number;
  private stoop: number;
  /**
   * The hands that have a thing in a fist in the clip being solved. Where the clip says which way that thing points
   * (`Pose.grip`), such a hand is turned to it: the forearm and the wrist lay the fist along the handle as far as
   * each goes, the grip point staying where it was, and only what a body cannot do is left for the thing to be
   * turned in the fist.
   */
  holds: Record<'L' | 'R', boolean> = { L: false, R: false };
  /** With `holds`: the time from one solved frame to the next, in seconds: a hand is turned to its thing no faster than a wrist turns. 0: each frame by itself. */
  step = 0;
  private laid: Record<'L' | 'R', Quaternion | null> = { L: null, R: null };
  /** No frame solved yet: the first has its hands on their things outright. */
  private fresh = true;

  /**
   * `posture: false` leaves out the body's stoop: the T-pose is the same for everyone. `carry` is the place on the
   * body a clip takes its thing from, with the hands' grip frames (`gripFrame`): what `space: 'carry'` reaches for.
   * `other` is the hand that has a place of its own, and that place.
   */
  constructor(private rig: Rig, posture = true, private carry: { kept: Kept; grips: Record<'L' | 'R', { position: Vector3; quaternion: Quaternion }>; under?: Aside; other?: { hand: Hand; kept: Kept } } | null = null) {
    this.stoop = posture ? clamp(rig.params.stoop ?? 0, 0, 1) : 0;
    this.K = rig.K;
    this.legLen = rig.dims.legU + rig.dims.legL;
    this.toesY = rig.joints.LeftToes.y;
    for (const [name, parent] of BONE_DEFS) {
      this.off[name] = rig.joints[name].clone();
      if (parent) this.off[name].sub(rig.joints[parent]);
    }
    this.eye = eyeOf(rig).sub(rig.joints.Head);
    this.lips = mouthOf(rig).sub(rig.joints.Head);
  }

  private points: Partial<Record<'L' | 'R', { grip: Vector3; turn: Quaternion; pinch?: Vector3 }>> = {};
  /** A point of a hand from its wrist, on the hand bone and in the solver's lengths: its grip point, or where it pinches a thing, and `tip` on from there. */
  private handPoint(side: 'L' | 'R', pinch: boolean, tip?: readonly number[]): Vector3 {
    const { position, quaternion } = gripFrame(this.rig, side);
    const h = (this.points[side] ??= { grip: position.multiplyScalar(1 / this.K), turn: quaternion });
    if (pinch) h.pinch ??= new Vector3().fromArray(pinchedHand(this.rig, side).at).multiplyScalar(1 / this.K);
    const from = pinch ? h.pinch!.clone() : new Vector3();
    if (tip) from.add(_v.set(tip[0], tip[1], tip[2]).multiplyScalar(1 / this.K));
    return from.applyQuaternion(h.turn).add(h.grip);
  }

  solve(p: Pose): Frame {
    const { rig } = this;
    const d = rig.dims;
    const hipsRest = rig.joints.Hips;
    const st = this.stoop;
    if (st > 0) {
      // an old back, laid over whatever the clip does: the upper spine curls forward, the head is carried in
      // front of the chest and tips back to look ahead, the shoulders roll in, the knees give a little
      const back = 7 * st, upper = 17 * st;
      p.q.Spine.premultiply(rx(back));
      p.q.Chest.premultiply(rx(upper));
      p.written?.Spine.premultiply(rx(back));
      p.written?.Chest.premultiply(rx(upper));
      // a head lifted to something (`headLevel`) straightens the neck and tips back the rest of what the back bends
      const up = clamp(p.headLevel, 0, 1);
      p.q.Neck.premultiply(rx(15 * st * (1 - up)));
      p.q.Head.premultiply(rx((-21 - 3 * up) * st));
      p.q.LeftShoulder.premultiply(ry(-9 * st));
      p.q.RightShoulder.premultiply(ry(9 * st));
      // arms keep hanging from the shoulders, not from the leaning chest (an arm sent to a point is solved below anyway)
      p.q.LeftUpperArm.premultiply(rx(-(back + upper) * 0.85));
      p.q.RightUpperArm.premultiply(rx(-(back + upper) * 0.85));
      p.hipsOffset.y -= 0.03 * st;
      p.hipsOffset.z -= 0.018 * st;
      if (p.written) (p.written.hips.y -= 0.03 * st), (p.written.hips.z -= 0.018 * st);
    }
    // no back and no neck bends further than they do, whatever the clip and the stoop add up to (before anything hangs on where the chest is)
    if (limiting.on) (clampSpine(p.q.Spine, p.q.Chest), clampNeck(p.q.Neck, p.q.Head));
    if (limiting.on && p.written) clampSpine(p.written.Spine, p.written.Chest);
    // cloth over the place the clip goes to, held back on its own bone
    const under = this.carry?.under;
    if (under && p.aside > 0) p.q[under.bone].copy(ypr(under.to[0] * p.aside, under.to[1] * p.aside, under.to[2] * p.aside));
    const hipsP = hipsRest.clone().addScaledVector(p.hipsOffset, this.legLen);
    const hipsQ = p.q.Hips.clone();

    for (const side of ['L', 'R'] as const) {
      const s = side === 'L' ? 1 : -1;
      const P = side === 'L' ? 'Left' : 'Right';
      const f = side === 'L' ? p.footL : p.footR;
      const hip = hipsP.clone().add(this.off[(P + 'UpperLeg') as BoneName].clone().applyQuaternion(hipsQ));
      // ankle position from the sole target; pivot on the joint of the toes (toes down: they stay
      // flat on the floor) or on the heel (toes up)
      const ground = new Vector3(d.hipX * s + f.x * this.legLen, f.y * this.legLen, f.z * this.legLen);
      const yawQ = ry(s * f.yaw);
      // an ankle folds no further than it does: where the shin comes too far over the foot the heel is let up (and
      // a foot pointed past what it points is let back), about the same point of the sole, and the leg is solved again
      let lift = 0, swivel = s * (f.knee ?? 0) * DEG;
      for (let pass = 0; ; pass++) {
        const pitch = f.pitch + lift;
        const footQ = yawQ.clone().multiply(rx(pitch));
        if (f.along) footQ.premultiply(_q2.identity().slerp(hipsQ, f.along));
        const ft = d.footLen / 0.272;
        // the heel's edge, where a foot with its toes up meets the floor
        const heelZ = 0.06 * ft;
        const pivot = pitch >= 0 ? new Vector3(0, this.toesY, d.toesZ) : new Vector3(0, 0, -heelZ);
        const ankle = ground
          .clone()
          .add(pivot.clone().applyQuaternion(yawQ))
          .add(new Vector3(0, d.ankleY, 0).sub(pivot).applyQuaternion(footQ));
        const free = clamp(f.free, 0, 1);
        if (free > 0) ankle.lerp(f.along ? _v.set(0, d.ankleY, 0).applyQuaternion(_q2).add(ground) : _v.copy(ground).setY(ground.y + d.ankleY), free);
        // two-bone IK, knee pointing forward (following the foot's yaw a little)
        const L1 = d.legU;
        const L2 = d.legL;
        const to = ankle.clone().sub(hip);
        // (nor a knee: 160 degrees is sat on the heels)
        const dist = clamp(to.length(), limiting.on ? leastReach(L1, L2, 160) : 0.05, (L1 + L2) * 0.9995);
        const dir = to.normalize();
        const pole = new Vector3(0, 0, 1).applyQuaternion(ry(s * f.yaw * 0.6)).applyQuaternion(_q.copy(hipsQ));
        if (f.along) pole.lerp(_v.set(Math.sin(s * f.yaw * 0.6 * DEG), 0, Math.cos(s * f.yaw * 0.6 * DEG)).applyQuaternion(hipsQ), f.along);
        pole.addScaledVector(dir, -pole.dot(dir));
        if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1);
        pole.normalize();
        // (the knee swung round the line from hip to ankle, as far as the thigh would otherwise be wrung in its socket)
        if (swivel) pole.applyAxisAngle(dir, -swivel);
        const cosHip = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
        const cosKnee = clamp((L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2), -1, 1);
        const aHip = Math.acos(cosHip);
        const flex = Math.PI - Math.acos(cosKnee);
        const thigh = dir.clone().multiplyScalar(Math.cos(aHip)).addScaledVector(pole, Math.sin(aHip));
        _y.copy(thigh).negate();
        _z.copy(pole).addScaledVector(_y, -pole.dot(_y)).normalize();
        _x.crossVectors(_y, _z).normalize();
        const upperW = basisQuat(_x, _y, _z);
        const lowerLocal = new Quaternion().setFromAxisAngle(AX, flex);
        const lowerW = upperW.clone().multiply(lowerLocal);
        p.q[(P + 'UpperLeg') as BoneName].copy(hipsQ.clone().invert().multiply(upperW));
        p.q[(P + 'LowerLeg') as BoneName].copy(lowerLocal);
        p.q[(P + 'Foot') as BoneName].copy(lowerW.clone().invert().multiply(footQ));
        // toes stay flat while the heel peels off the ground, and straighten only as far as
        // the height of the ball lets them: their tips never dip into the floor
        const up = Math.max(0, pitch);
        const droop = Math.asin(clamp((f.y * this.legLen) / (0.17 * ft), 0, 1)) / DEG; // long enough for a pointed boot
        p.q[(P + 'Toes') as BoneName].copy(rx(-Math.max(0, up - droop) * (1 - free)));
        if (!limiting.on || pass === 5) break;
        const point = anklePoint(p.q[(P + 'Foot') as BoneName]), range = rangeOf('ankle', 'point'), want = eased(point, range.min, range.max);
        const roll = hipRoll(p.q[(P + 'UpperLeg') as BoneName], side === 'R'), turn = rangeOf('hip', 'roll'), out = f.knee ? rollMost(hipFlex(p.q[(P + 'UpperLeg') as BoneName]), flex / DEG) : turn.max, back = eased(roll, turn.min, out) - roll;
        // a foot turned further from its knee than an ankle turns: the thigh turns in its socket after it, as far as the hip goes
        const round = ankleTurn(p.q[(P + 'Foot') as BoneName]);
        // (no further than where the hip begins to ease to its own end, or the two would take turns)
        // (a foot turned right over, lying or kneeling, says nothing of where its knee should be)
        const after = Math.abs(back) < 0.05 ? (1 - smoothstep(45, 75, Math.abs(round))) * (1 - clamp(f.free, 0, 1)) * s * (clamp(roll + s * (round - clamp(round, -ANKLE_TURN, ANKLE_TURN)), Math.min(roll, turn.min + 10), Math.max(roll, turn.max - 10)) - roll) : 0;
        if (Math.abs(want - point) < 0.05 && Math.abs(back) < 0.05 && Math.abs(after) < 0.05) break;
        lift += want - point;
        swivel += (s * back + after) * DEG;
      }
      // and what is left (a foot rolled or turned on its shin as no ankle goes) is taken off the foot itself
      // (twice: a foot turned back a long way is rolled a little by it)
      if (limiting.on && clampFoot(p.q[(P + 'Foot') as BoneName], p.q[(P + 'Toes') as BoneName])) clampFoot(p.q[(P + 'Foot') as BoneName], p.q[(P + 'Toes') as BoneName]);
    }

    // over a mouth it leaves across its own length a hand has its fingers hooked in: all the way where the place's way out is 45 degrees or more from back along the hand
    const way = this.carry?.kept.inside ? this.carry.kept.pull : null;
    const hooked = way ? smoothstep(0.02, 0.3, 1 + (way[1] * Math.sin(GRIP_LEAN * DEG) + way[2] * Math.cos(GRIP_LEAN * DEG)) / (hyp(way[0], way[1], way[2]) || 1)) : 0;
    // fingers: each joint bends about the axis that takes the finger towards the palm
    for (const side of ['L', 'R'] as const) {
      const s = side === 'L' ? 1 : -1;
      const P = side === 'L' ? 'Left' : 'Right';
      const c = clamp(lerp(p.curl[side], HOOK, p.hook[side] * hooked), 0, 1.1);
      for (const f of FINGERS) {
        const dir = _v.copy(rig.fingers[f].dir);
        dir.x *= s;
        const set = (seg: string, towards: Vector3, angle: number) => {
          const axis = _x.crossVectors(dir, towards).normalize();
          return p.q[(P + f + seg) as BoneName].setFromAxisAngle(axis, angle * DEG);
        };
        if (f === 'Thumb') {
          const own = side === 'L' ? p.thumb.L : p.thumb.R;
          // a fist lays its thumb over the fingers: left to the hand's own curl, the thumb comes round as the hand closes
          const fist = own === null ? smoothstep(0.62, 0.95, c) : 0, o = clamp(Math.max(p.oppose[side], fist), 0, 1);
          // (its own curl under 0 lays it back instead: at rest it stands a little to the palm's side of the hand, and through a thing that lies on the palm)
          const ask = own === null ? lerp(c, Math.min(c, FIST_THUMB), fist) : clamp(own, -1, 1.1), ct = Math.max(ask, 0);
          const q = set('Proximal', _y.set(0.5 * s, -0.85, 0), 26 * ct * (1 - OPPOSE.less * o)).premultiply(ry(s * 22 * ct * (1 - o)));
          if (ask < 0) q.premultiply(_q2.setFromAxisAngle(_x.crossVectors(dir, _y.set(0, 1, 0)).normalize(), -ask * THUMB_BACK * DEG));
          // opposed: its first bone swings round under the palm, about the hand's own length and a little forward, and turns about itself until the pad faces the fingers'
          if (o > 0)
            q.premultiply(_q2.setFromAxisAngle(_x.set(1, 0, 0), OPPOSE.swing * o * DEG))
              .premultiply(_q2.setFromAxisAngle(_x.set(0, 0, 1), -s * OPPOSE.out * o * clamp(p.span[side], 0, 1) * DEG))
              .multiply(_q2.setFromAxisAngle(dir, s * OPPOSE.turn * o * DEG));
          set('Intermediate', _y.set(0.3 * s, -0.6, -0.74), 34 * ct);
          set('Distal', _y.set(0.3 * s, -0.6, -0.74), 46 * ct);
        } else {
          const k = f === 'Index' ? 0.92 : f === 'Little' ? 1.1 : f === 'Ring' ? 1.05 : 1;
          const own = f === 'Index' ? (side === 'L' ? p.index.L : p.index.R) : null;
          const fl = clamp(p.flat[side], 0, 1), cf = own === null ? c : clamp(own, 0, 1.1);
          // (laid flat, fingers bend back at the knuckles too, a curl under 0: pressed on a thing from above)
          const back = own === null && fl > 0 ? FLAT.knuckle * fl * clamp(p.curl[side], FLAT.back, 0) : 0;
          const down = _y.set(0, -1, 0);
          set('Proximal', down, (lerp(76 * cf, Math.min(FLAT.most, FLAT.knuckle * cf), fl) + back) * k);
          set('Intermediate', down, lerp(100 * Math.pow(cf, 0.9), FLAT.mid * cf, fl) * k);
          set('Distal', down, lerp(62 * cf, FLAT.tip * cf, fl) * k);
        }
      }
    }

    const spineW = hipsQ.clone().multiply(p.q.Spine);
    const chestQ = spineW.clone().multiply(p.q.Chest);
    const spineP = hipsP.clone().add(_v.copy(this.off.Spine).applyQuaternion(hipsQ));
    const chestP = spineP.clone().add(_v.copy(this.off.Chest).applyQuaternion(spineW));
    // the chest as the clip wrote it, for hands that are out at something: the trunk was moved under them. Hands laid on the body go with the body, and two hands go alike
    let was: { q: Quaternion; at: Vector3 } | null = null, away = 0;
    if (p.written) {
      const w = p.written, sq = w.Hips.clone().multiply(w.Spine), hp = hipsRest.clone().addScaledVector(w.hips, this.legLen);
      was = { q: sq.clone().multiply(w.Chest), at: hp.add(_v.copy(this.off.Spine).applyQuaternion(w.Hips)).add(_v.copy(this.off.Chest).applyQuaternion(sq)) };
      for (const side of ['L', 'R'] as const)
        for (const r of [side === 'L' ? p.reachL : p.reachR, ...p.over[side]]) if (r && (!r.space || r.space === 'chest' || r.space === 'body')) away = Math.max(away, (r.mix ?? 1) * smoothstep(0.24, 0.4, hyp(Math.max(0, r.at[0]) * 0.8, r.at[2])));
    }

    // where the clip's thing is kept, carried by its bone (trunk and legs are final; a place on an arm would not be)
    const place = (k: Kept): { at: Vector3; q: Quaternion } => {
      const chain: BoneName[] = [];
      for (let bone: BoneName | null = k.bone; bone && bone !== 'Hips'; bone = BONE_PARENT[bone]) chain.unshift(bone);
      const at = hipsP.clone();
      const q = hipsQ.clone();
      for (const bone of chain) {
        at.add(_v.copy(this.off[bone]).applyQuaternion(q));
        q.multiply(p.carryTurn?.bone === bone ? p.carryTurn.q : p.q[bone]);
      }
      return { at: at.add(_v.copy(k.at).sub(rig.joints[k.bone]).applyQuaternion(q)), q: q.multiply(k.q) };
    };
    const kept = this.carry && place(this.carry.kept), keptToo = this.carry?.other && place(this.carry.other.kept);

    // arms sent to a point: two-bone IK from the shoulder to the wrist
    const took = { L: false, R: false };
    // how much of a hand is still at the clip's thing where the body keeps it: a fist that keeps hold (`firm`) goes on from there as it comes away
    const still = { L: 1, R: 1 };
    const lays: (() => void)[] = [];
    // an arm as it is posed by now: its joints and its grip point
    const armAt = (side: 'L' | 'R') => {
      const P = side === 'L' ? 'Left' : 'Right', q = (bone: string) => p.q[(P + bone) as BoneName], off = (bone: string) => this.off[(P + bone) as BoneName];
      const shoulderW = chestQ.clone().multiply(q('Shoulder'));
      const root = chestP.clone().add(_v.copy(off('Shoulder')).applyQuaternion(chestQ)).add(_v.copy(off('UpperArm')).applyQuaternion(shoulderW));
      const upperW = shoulderW.clone().multiply(q('UpperArm')), lowerW = upperW.clone().multiply(q('LowerArm')), handW = lowerW.clone().multiply(q('Hand'));
      const elbow = root.clone().add(_v.copy(off('LowerArm')).applyQuaternion(upperW)), wrist = elbow.clone().add(_v.copy(off('Hand')).applyQuaternion(lowerW));
      return { root, elbow, wrist, handW, grip: wrist.clone().add(_v.copy(this.handPoint(side, false)).applyQuaternion(handW)) };
    };
    for (const side of ['L', 'R'] as const) {
      const first = side === 'L' ? p.reachL : p.reachR;
      const list = (first ? [first, ...p.over[side]] : p.over[side]).filter((r) => (r.mix ?? 1) > 0);
      const s = side === 'L' ? 1 : -1;
      const P = side === 'L' ? 'Left' : 'Right';
      const posed = p.q[(P + 'Hand') as BoneName].clone(); // the wrist as `arm` gave it
      const shoulderW = chestQ.clone().multiply(p.q[(P + 'Shoulder') as BoneName]);
      const root = chestP
        .clone()
        .add(_v.copy(this.off[(P + 'Shoulder') as BoneName]).applyQuaternion(chestQ))
        .add(_v.copy(this.off[(P + 'UpperArm') as BoneName]).applyQuaternion(shoulderW));
      const L1 = this.off[(P + 'LowerArm') as BoneName].length();
      const L2 = this.off[(P + 'Hand') as BoneName].length();
      const point = (r: Reach): Vector3 => {
        const space = r.space ?? 'chest';
        const target = new Vector3(r.at[0] * s, r.at[1], r.at[2]);
        if (space === 'hips') target.applyQuaternion(hipsQ).add(hipsP);
        else if (space === 'chest' || space === 'body') {
          const then = was && away > 0 ? target.clone().applyQuaternion(space === 'chest' ? was.q : _q.identity()).add(was.at) : null;
          if (space === 'chest') target.applyQuaternion(chestQ);
          target.add(chestP);
          if (then) target.lerp(then, away);
        }
        else if (space === 'head' || space === 'eye' || space === 'mouth' || space === 'view') {
          const neckW = chestQ.clone().multiply(p.q.Neck);
          const headW = neckW.clone().multiply(p.q.Head);
          const headP = chestP.clone().add(_v.copy(this.off.Neck).applyQuaternion(chestQ)).add(_v.copy(this.off.Head).applyQuaternion(neckW));
          if (space === 'eye') target.add(_v.copy(this.eye).setX(this.eye.x * s));
          else if (space === 'mouth') target.add(this.lips);
          if (space === 'view') target.add(_v.copy(this.eye).setX(0).applyQuaternion(headW)).add(headP);
          else target.applyQuaternion(headW).add(headP);
        }
        return target;
      };
      // the turn of the upper arm and the bend of the elbow that put the wrist at a point (which is used up)
      const bend = (goal: Vector3, e: readonly number[] = ELBOW) => {
        const to = goal.sub(root);
        // (an elbow folds so far and no further)
        const dist = clamp(to.length(), limiting.on ? leastReach(L1, L2, rangeOf('elbow', 'flex').max) : Math.abs(L1 - L2) + 0.02, (L1 + L2) * 0.999);
        const dir = to.normalize();
        const chestInv = chestQ.clone().invert();
        // the elbow is where the reach says, swung round the line from shoulder to wrist as far as the upper arm would otherwise be wrung in its socket
        for (let pass = 0, swivel = 0; ; pass++) {
          const pole = new Vector3(e[0] * s, e[1], e[2]).applyQuaternion(chestQ);
          pole.addScaledVector(dir, -pole.dot(dir));
          if (pole.lengthSq() < 1e-6) pole.set(0, -1, 0).addScaledVector(dir, dir.y);
          pole.normalize();
          if (swivel) pole.applyAxisAngle(dir, swivel);
          const cosA = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
          const upper = dir.clone().multiplyScalar(cosA).addScaledVector(pole, Math.sqrt(1 - cosA * cosA));
          const fore = dir.clone().multiplyScalar(dist).addScaledVector(upper, -L1).normalize();
          // the arm runs along its own x; the elbow folds the forearm towards z
          _x.copy(upper).multiplyScalar(s);
          _z.copy(fore).addScaledVector(upper, -fore.dot(upper));
          if (_z.lengthSq() < 1e-8) _z.copy(pole).negate();
          _z.normalize();
          _y.crossVectors(_z, _x).normalize();
          const upperW = basisQuat(_x, _y, _z);
          const wrung = limiting.on && pass < 3 ? shoulderWrung(_q.copy(chestInv).multiply(upperW), side === 'R') : 0;
          if (Math.abs(wrung) > 0.05) {
            swivel += s * wrung * DEG;
            continue;
          }
          return { upperW, flex: Math.acos(clamp(upper.dot(fore), -1, 1)), wrist: root.clone().addScaledVector(upper, L1).addScaledVector(fore, L2) };
        }
      };
      // where the wrist goes: where the reach says, or where that leaves the hand's grip point or its pinch on the spot. The hand turns
      // with the forearm, so the arm is solved again with the wrist moved by what the point was off, until it is there
      const wristOf = (r: Reach): Vector3 => {
        const goal = point(r);
        if (!r.point || r.point === 'wrist') return goal;
        const local = this.handPoint(side, r.point === 'pinch', r.tip);
        const wrist = goal.clone();
        for (let i = 0; i < 8; i++) {
          const got = bend(wrist.clone(), r.elbow);
          const handW = got.upperW.multiply(_q.setFromAxisAngle(AY, -s * got.flex)).multiply(rx(-(r.roll ?? 0))).multiply(posed);
          wrist.copy(goal).sub(_v.copy(local).applyQuaternion(handW));
        }
        return wrist;
      };
      // (each hand to its own, of a clip that takes two)
      const too = this.carry?.other?.hand === side ? this.carry.other : null, own = too ? keptToo : kept, has = too ? { ...this.carry!, kept: too.kept } : this.carry;
      // how far a reach turns the hand to the handle of the clip's thing
      const turnOf = (r: Reach) => (kept && this.carry ? clamp(r.hand ?? (r.space === 'carry' ? 1 : 0), -1, 1) : 0);
      /**
       * A hand that takes the handle: the forearm turns it round to it and the wrist bends the rest of the way, as
       * far as each goes. At the thing's place it is the grip point that goes to the spot, so the wrist is moved
       * by what the grip point is off.
       */
      const taking = (r: Reach, hand: number, kept: { at: Vector3; q: Quaternion }, carry: NonNullable<Solver['carry']>) => {
        took[side] = true;
        const g = carry.grips[side];
        const pull = carry.kept.pull;
        const inside = !!carry.kept.inside && hand > 0;
        const turn = Math.abs(hand);
        const base = r.space === 'carry' ? new Vector3(r.at[0], r.at[1], r.at[2]).applyQuaternion(kept.q).add(kept.at) : null;
        const way = new Vector3(...pull).applyQuaternion(kept.q);
        const off = new Vector3();
        const handW = new Quaternion();
        let got = bend(base ? base.clone() : point(r), r.elbow);
        let roll = 0;
        for (let i = 0; i < 6; i++) {
          const lowerW = got.upperW.clone().multiply(_q.setFromAxisAngle(AY, -s * got.flex));
          handW.copy(lowerW).multiply(posed);
          if (i === 0) off.copy(g.position).multiplyScalar(1 / this.K).applyQuaternion(handW);
          const lie = threaded(kept.at, kept.q, pull, _v.copy(got.wrist).add(off));
          const want = new Vector3(0, Math.sign(hand) || 1, 0).applyQuaternion(lie.q);
          // the whole turn wanted of the hand: the handle along the fist, and the wrist on the side it is to come from
          const all = new Quaternion().setFromUnitVectors(_y.set(0, 1, 0).applyQuaternion(_q.copy(handW).multiply(g.quaternion)), want);
          if (r.from || inside) {
            // in a pocket the place says which way the palm faces too: the wrist is where a hand lying in it has it
            const from = r.from === 'arm' ? new Vector3(-s, 0, 0).applyQuaternion(lowerW) : r.from ? new Vector3(r.from[0] * s, r.from[1], r.from[2]).applyQuaternion(chestQ) : new Vector3().copy(g.position).negate().applyQuaternion(_q.copy(g.quaternion).invert().premultiply(lie.q));
            from.addScaledVector(want, -from.dot(want));
            const has = _y.copy(g.position).negate().applyQuaternion(_q.copy(all).multiply(handW));
            has.addScaledVector(want, -has.dot(want));
            if (from.lengthSq() > 1e-8 && has.lengthSq() > 1e-12) all.premultiply(_q.setFromAxisAngle(want, Math.atan2(_z.crossVectors(has, from).dot(want), has.dot(from))));
          }
          all.slerp(_q.identity(), 1 - turn * lie.near);
          // the forearm takes what of it is a turn about itself, the wrist the rest
          const along = _x.set(1, 0, 0).applyQuaternion(lowerW).clone();
          if (all.w < 0) all.set(-all.x, -all.y, -all.z, -all.w);
          roll = clamp(2 * Math.atan2(all.x * along.x + all.y * along.y + all.z * along.z, all.w), -ROLL, ROLL);
          const turned = new Quaternion().setFromAxisAngle(along, roll);
          const rest = all.multiply(_q.copy(turned).invert());
          const angle = 2 * Math.acos(clamp(Math.abs(rest.w), 0, 1));
          if (angle > WRIST) rest.slerp(_q.identity(), 1 - WRIST / angle);
          handW.premultiply(turned).premultiply(rest);
          if (limiting.on) {
            // no further than a forearm turns and a wrist bends: the hand is then not quite along the handle, and the wrist is solved for where that leaves the grip
            const ql = new Quaternion().setFromAxisAngle(AY, -s * got.flex).multiply(_q.setFromAxisAngle(AX, roll / 2));
            const local = got.upperW.clone().multiply(ql).invert().multiply(handW);
            if (clampForearm(side === 'R', ql, local)) {
              roll = 2 * forearmTurn(ql) * DEG;
              handW.copy(got.upperW).multiply(ql).multiply(local);
            }
          }
          off.copy(g.position).multiplyScalar(1 / this.K).applyQuaternion(handW);
          if (!base) continue;
          // no further out than the arm can follow
          let out = clamp(r.out ?? 0, 0, 1);
          if (out > 0 && way.lengthSq() > 1e-8) {
            const from = base.clone().sub(off).sub(root);
            const R = (L1 + L2) * 0.985;
            const a = way.lengthSq(), b = 2 * from.dot(way), c = from.lengthSq() - R * R;
            // where its way leaves the arm's reach, or, should it never come within it, where it passes nearest
            const disc = b * b - 4 * a * c;
            out = Math.min(out, Math.max(0, (disc > 0 ? -b + Math.sqrt(disc) : -b) / (2 * a)));
          }
          got = bend(base.clone().addScaledVector(way, out).sub(off), r.elbow);
        }
        return { got, handW, roll };
      };
      /** A hand whose own line is laid along a way (`Reach.along`): turned to it as far as forearm and wrist go, the wrist solved again for the point that is sent. */
      const aiming = (r: Reach) => {
        took[side] = true;
        const goal = point(r), local = this.handPoint(side, r.point === 'pinch', r.tip), turn = this.points[side]!.turn;
        const sp = r.space ?? 'chest';
        const want = new Vector3(r.along![0] * s, r.along![1], r.along![2]).normalize();
        if (sp === 'hips') want.applyQuaternion(hipsQ);
        else if (sp === 'head' || sp === 'eye' || sp === 'mouth') want.applyQuaternion(_q.copy(chestQ).multiply(p.q.Neck).multiply(p.q.Head));
        else if (sp !== 'world' && sp !== 'body') want.applyQuaternion(chestQ);
        const handW = new Quaternion(), all = new Quaternion();
        let got = bend(goal.clone(), r.elbow), roll = 0;
        for (let i = 0; i < 8; i++) {
          const lowerW = got.upperW.clone().multiply(_q.setFromAxisAngle(AY, -s * got.flex));
          handW.copy(lowerW).multiply(rx(-(r.roll ?? 0))).multiply(posed);
          all.setFromUnitVectors(_y.set(0, 1, 0).applyQuaternion(_q.copy(handW).multiply(turn)), want);
          // the forearm takes what of it is a turn about itself, the wrist the rest
          const along = _x.set(1, 0, 0).applyQuaternion(lowerW);
          if (all.w < 0) all.set(-all.x, -all.y, -all.z, -all.w);
          roll = clamp(2 * Math.atan2(all.x * along.x + all.y * along.y + all.z * along.z, all.w) - (r.roll ?? 0) * DEG, -ROLL, ROLL);
          handW.premultiply(all);
          if (limiting.on) {
            const ql = new Quaternion().setFromAxisAngle(AY, -s * got.flex).multiply(_q.setFromAxisAngle(AX, roll / 2));
            const held = got.upperW.clone().multiply(ql).invert().multiply(handW);
            if (clampForearm(side === 'R', ql, held)) {
              roll = 2 * forearmTurn(ql) * DEG;
              handW.copy(got.upperW).multiply(ql).multiply(held);
            }
          }
          got = bend(goal.clone().sub(_v.copy(local).applyQuaternion(handW)), r.elbow);
        }
        return { got, handW, roll };
      };
      /** A hand with a thing stiff in it whose foot stands on a spot (`Reach.plant`): the wrist a fixed way from the spot, the hand turned to point the thing at it. */
      const planting = (r: Reach) => {
        took[side] = true;
        const tip = new Vector3(r.plant!.tip[0] * s, r.plant!.tip[1], r.plant!.tip[2]);
        const spot = new Vector3(r.plant!.at[0] * s, r.plant!.at[1], r.plant!.at[2]);
        if (r.plant!.rel) spot.add(point(r));
        const R = tip.length(), far = (L1 + L2) * 0.997;
        const wrist = point(r).sub(spot);
        if (wrist.lengthSq() < 1e-8) wrist.set(0, 1, 0);
        wrist.setLength(R).add(spot);
        const handW = new Quaternion(), all = new Quaternion();
        for (let pass = 0; ; pass++) {
          if (wrist.distanceTo(root) > far) {
            // further than the arm goes: the nearest place on the circle where the arm at its length and the thing on its spot meet
            const axis = spot.clone().sub(root), D = axis.length();
            axis.normalize();
            const a = clamp((far * far - R * R + D * D) / (2 * D), -far, far);
            const out = wrist.clone().sub(root);
            out.addScaledVector(axis, -out.dot(axis));
            if (out.lengthSq() < 1e-10) out.set(0, 0, 1).addScaledVector(axis, -axis.z);
            wrist.copy(root).addScaledVector(axis, a).addScaledVector(out.normalize(), Math.sqrt(Math.max(0, far * far - a * a)));
          }
          const got = bend(wrist, r.elbow);
          const lowerW = got.upperW.clone().multiply(_q.setFromAxisAngle(AY, -s * got.flex));
          handW.copy(lowerW).multiply(rx(-(r.roll ?? 0))).multiply(posed);
          const want = spot.clone().sub(got.wrist).normalize();
          all.setFromUnitVectors(_y.copy(tip).applyQuaternion(handW).normalize(), want);
          if (r.plant!.fwd) {
            // and about itself, its front to where the chest faces
            const has = new Vector3(r.plant!.fwd[0] * s, r.plant!.fwd[1], r.plant!.fwd[2]).applyQuaternion(handW).applyQuaternion(all);
            const to = new Vector3(0, 0, 1).applyQuaternion(chestQ);
            has.addScaledVector(want, -has.dot(want));
            to.addScaledVector(want, -to.dot(want));
            if (has.lengthSq() > 1e-8 && to.lengthSq() > 1e-8) all.premultiply(_q.setFromAxisAngle(want, Math.atan2(_z.crossVectors(has, to).dot(want), has.dot(to))));
          }
          // the forearm takes what of it is a turn about itself, the wrist the rest
          const along = _x.set(1, 0, 0).applyQuaternion(lowerW);
          if (all.w < 0) all.set(-all.x, -all.y, -all.z, -all.w);
          const roll = clamp(2 * Math.atan2(all.x * along.x + all.y * along.y + all.z * along.z, all.w) - (r.roll ?? 0) * DEG, -ROLL, ROLL);
          handW.premultiply(all);
          if (!limiting.on) return { got, handW, roll };
          const ql = new Quaternion().setFromAxisAngle(AY, -s * got.flex).multiply(_q.setFromAxisAngle(AX, roll / 2));
          const local = got.upperW.clone().multiply(ql).invert().multiply(handW);
          if (!clampForearm(side === 'R', ql, local)) return { got, handW, roll };
          // No further than a forearm turns and a wrist bends. The thing stays on its spot and the hand gives: the
          // wrist goes to where the thing stands there as the hand can hold it, and the arm is bent to that.
          handW.copy(got.upperW).multiply(ql).multiply(local);
          if (pass === PLANT_PASSES) return { got, handW, roll: 2 * forearmTurn(ql) * DEG };
          // (a little at a time: a long thing has the wrist far off for a small turn)
          _y.copy(spot).sub(_z.copy(tip).applyQuaternion(handW)).sub(got.wrist);
          wrist.copy(got.wrist).addScaledVector(_y, Math.min(1, PLANT_STEP / Math.max(_y.length(), 1e-6))).sub(spot).setLength(R).add(spot);
        }
      };
      /**
       * A hand that is turned as it is in the world, on an arm that is bent as it is: how much of the forearm's turn
       * the elbow's bone has and how much the wrist's. The hand is the same for any share, the wrist is not: the
       * forearm under it is turned, from the turn it would have had, as far as leaves the wrist a bend a wrist has.
       */
      const shared = (got: { upperW: Quaternion; flex: number }, handW: Quaternion, roll: number) => {
        const ql = new Quaternion(), qh = new Quaternion();
        const split = (r: number) => (ql.setFromAxisAngle(AY, -s * got.flex).multiply(_q.setFromAxisAngle(AX, r / 2)), qh.copy(got.upperW).multiply(ql).invert().multiply(handW));
        split(roll);
        let strain = limiting.on ? wristStrain(side === 'R', ql, qh) : 0;
        // (a hundredth of a degree is none: a wrist that has been eased to the end of its range is at it, not past it)
        for (let step = 0.4; strain > 0.01 && step > 0.0005; ) {
          const best = [roll - step, roll + step].filter((r) => Math.abs(r) <= ROLL).map((r) => (split(r), [wristStrain(side === 'R', ql, qh), r])).sort((a, b) => a[0] - b[0] || Math.abs(a[1]) - Math.abs(b[1]))[0];
          if (best && best[0] < strain - 0.01) [strain, roll] = best;
          else step /= 2;
        }
        split(roll);
        return { ql, qh, strain: strain > 0.01 ? strain : 0 };
      };
      const set = (upperW: Quaternion, ql: Quaternion, qh: Quaternion, mix: number) => {
        p.q[(P + 'UpperArm') as BoneName].slerp(shoulderW.clone().invert().multiply(upperW), mix);
        p.q[(P + 'LowerArm') as BoneName].slerp(ql, mix);
        p.q[(P + 'Hand') as BoneName].slerp(qh, mix);
      };
      // a hand with a thing the clip aims is turned to it, once both arms are where the clip has them (`holds`)
      // (not one that has the thing on its flat: there the clip has laid the palm under it)
      if (this.holds[side] && ((p.grips[side] && !p.grips[side]!.flat) || this.laid[side]))
        lays.push(() => {
          const was = this.laid[side];
          this.laid[side] = null;
          if (took[side] && !(p.grips[side]?.firm && still[side] < 1)) return;
          const aim = (p.grips[side] && !p.grips[side]!.flat ? p.grips[side] : null) ?? { mix: 0 }, local = this.handPoint(side, false), turn = this.points[side]!.turn;
          const now = armAt(side), other = armAt(side === 'L' ? 'R' : 'L').grip.sub(now.grip).normalize();
          const to = aim.up === 'eye' || aim.fwd === 'eye' || aim.up === 'mouth' || aim.fwd === 'mouth' ? new Vector3() : null;
          if (to) {
            const neckW = chestQ.clone().multiply(p.q.Neck), headW = neckW.clone().multiply(p.q.Head);
            const at = aim.up === 'eye' || aim.fwd === 'eye' ? to.copy(this.eye).setX(this.eye.x * s) : to.copy(this.lips);
            at.applyQuaternion(headW).add(chestP).add(_v.copy(this.off.Neck).applyQuaternion(chestQ)).add(_v.copy(this.off.Head).applyQuaternion(neckW)).sub(now.grip).multiplyScalar(this.K);
          }
          // the hand that has the thing as the clip wants it, in the fist or on the flat of the hand
          const want = aimGrip(aim, now.handW.clone().multiply(turn), other, side, to);
          if (aim.flat) want.multiply(_q.setFromAxisAngle(AY, s * (Math.PI / 2) * clamp(aim.flat, 0, 1)));
          want.multiply(_q.copy(turn).invert());
          // a turn a hand can make is made whole; one it cannot (half way round and more: a blade swung back over the shoulder,
          // a thing still in what keeps it) is left to the fist, and between the two it is shared, so that nothing jumps
          const far = now.handW.angleTo(want);
          // (and on an arm that is nearly straight the hand is left as it is: see `LAY_BENT`)
          const bent = now.elbow.clone().sub(now.root).angleTo(now.wrist.clone().sub(now.elbow));
          want.copy(now.handW.clone().slerp(want, (took[side] ? 1 - still[side] : 1) * (1 - clamp(aim.stowed ?? 0, 0, 1)) * (1 - smoothstep(LAY_MOST[0], LAY_MOST[1], far)) * smoothstep(LAY_BENT * 0.6, LAY_BENT * 1.4, bent)));
          // the elbow stays on the side it is
          const e = now.elbow.clone().sub(now.root).applyQuaternion(chestQ.clone().invert());
          const pole = [e.x * s, e.y, e.z];
          const handInv = now.handW.clone().invert(), lowerNow = now.handW.clone().multiply(_q.copy(p.q[(P + 'Hand') as BoneName]).invert()), lowerInv = lowerNow.clone().invert();
          const upperNow = shoulderW.clone().multiply(p.q[(P + 'UpperArm') as BoneName]);
          const lie = (to: Quaternion, k: number) => {
            const hand = now.handW.clone().slerp(to, k), handW = hand.clone(), ql = new Quaternion(), qh = new Quaternion();
            // (the forearm's turn goes on from the one it has by what the hand is turned about it: worked out afresh it would
            // come out the other way round where the hand is half a turn from the forearm)
            const more = lowerInv.clone().multiply(hand).multiply(handInv).multiply(lowerNow);
            const near = 2 * forearmTurn(p.q[(P + 'LowerArm') as BoneName]) * DEG + 2 * Math.atan2(more.x * Math.sign(more.w || 1), Math.abs(more.w));
            let got!: ReturnType<typeof bend>, over = false;
            for (let i = 0; i < 4; i++) {
              got = bend(now.grip.clone().sub(_v.copy(local).applyQuaternion(handW)), pole);
              // (the hand's turn about the forearm as the arm is bent now, on the side of the whole turn that `near` is)
              const rel = got.upperW.clone().multiply(_q.setFromAxisAngle(AY, -s * got.flex)).invert().multiply(hand), turn = 2 * Math.atan2(rel.x, rel.w);
              const roll = clamp(turn + 2 * Math.PI * Math.round((near - turn) / (2 * Math.PI)), -ROLL, ROLL), part = shared(got, hand, roll);
              ql.copy(part.ql), qh.copy(part.qh);
              // (a wrist eased by turning the forearm a long way round under the hand is another hold of the thing, not this one come further)
              over = limiting.on && (clampForearm(side === 'R', ql, qh, true, 0) || Math.abs(2 * forearmTurn(part.ql) * DEG - roll) > LAY_SHARE);
              handW.copy(got.upperW).multiply(ql).multiply(qh);
            }
            // (nor is the arm drawn out straight for it: a straight arm has no side for its elbow, and turns over at a touch)
            return { got, ql, qh, handW, over: over || got.flex < Math.min(bent, LAY_BENT) - 0.01 || got.upperW.angleTo(upperNow) > LAY_ARM || got.wrist.distanceTo(now.wrist) > LAY_WRIST || got.wrist.clone().add(_v.copy(local).applyQuaternion(handW)).distanceTo(now.grip) > LAY_OFF };
          };
          // and no faster than a wrist turns: the clip may flick the thing round in a frame, the hand comes after it
          // (the turn it is given, in the forearm's own frame, from the one it was given the frame before)
          const given = lowerInv.clone().multiply(want).multiply(handInv).multiply(lowerNow);
          if (this.step > 0 && !this.fresh) {
            const from = was ?? new Quaternion(), gap = from.angleTo(given);
            given.copy(from.slerp(given, Math.min(1, ((aim.firm ? LAY_BLOW : LAY_RATE) * this.step) / Math.max(gap, 1e-6))));
          }
          // as far as a forearm turns and a wrist bends, and as leaves the thing where it is (an arm at its length cannot
          // bring the wrist round): what is past that is not held at the end of the range, it is left to the fist
          const held = (j: number) => lie(lowerNow.clone().multiply(_q2.identity().slerp(given, j)).multiply(lowerInv).multiply(now.handW), 1);
          let laid = held(1);
          if (laid.over) {
            let j = 0;
            for (let i = 0, hi = 1; i < 8; i++) held((j + hi) / 2).over ? (hi = (j + hi) / 2) : (j = (j + hi) / 2);
            given.copy(new Quaternion().slerp(given, j));
            laid = held(1);
          }
          if (2 * Math.acos(Math.min(1, Math.abs(given.w))) < 0.01) return;
          this.laid[side] = given.clone();
          set(laid.got.upperW, laid.ql, laid.qh, 1);
          took[side] = true;
        });
      if (!list.length) continue;
      if (list.length === 1 && list[0].plant) {
        const { got, handW, roll } = planting(list[0]);
        const { ql, qh } = shared(got, handW, roll);
        set(got.upperW, ql, qh, 1);
        continue;
      }
      if (list.length === 1) {
        const r = list[0];
        const mix = clamp(r.mix ?? 1, 0, 1);
        const hand = turnOf(r);
        if (r.space === 'carry' || hand !== 0) {
          if (!kept || !this.carry) continue;
          const { got, handW, roll } = taking(r, hand, own!, has!);
          const { ql, qh } = shared(got, handW, roll);
          set(got.upperW, ql, qh, mix);
          continue;
        }
        if (r.along && r.point && r.point !== 'wrist') {
          const { got, handW, roll } = aiming(r);
          const { ql, qh } = shared(got, handW, roll);
          set(got.upperW, ql, qh, mix);
          continue;
        }
        const { upperW, flex } = bend(wristOf(r), r.elbow);
        const qu = shoulderW.clone().invert().multiply(upperW);
        // the turn of the forearm is shared between the elbow and the wrist, as the two bones in there share it
        const half = rx(-(r.roll ?? 0) * 0.5 * mix);
        const ql = new Quaternion().setFromAxisAngle(AY, -s * flex).multiply(half);
        p.q[(P + 'UpperArm') as BoneName].slerp(qu, mix);
        p.q[(P + 'LowerArm') as BoneName].slerp(ql, mix);
        p.q[(P + 'Hand') as BoneName].premultiply(half);
        continue;
      }
      // one reach laid over another: the wrist goes from the one's place to the other's, and the arm is solved once
      // for where it is between them (turning the joints from one answer to the other would swing the elbow about)
      const goal = new Vector3();
      const pole = new Vector3();
      const hands: { handW: Quaternion | null; roll: number; t: number }[] = [];
      let weight = 0, there = 0, any = false;
      for (const r of list) {
        const mix = clamp(r.mix ?? 1, 0, 1);
        const hand = turnOf(r);
        const takes = r.space === 'carry' || hand !== 0;
        if (takes && !(kept && this.carry)) continue;
        const got = takes ? taking(r, hand, own!, has!) : r.along && r.point && r.point !== 'wrist' ? aiming(r) : null;
        weight += mix - weight * mix;
        there += ((r.space === 'carry' ? 1 : Math.abs(hand)) - there) * mix;
        any ||= takes;
        const t = mix / weight;
        goal.lerp(got ? got.got.wrist : wristOf(r), t);
        pole.lerp(_v.fromArray(r.elbow ?? ELBOW), t);
        hands.push({ handW: got ? got.handW : null, roll: r.roll ?? 0, t });
      }
      if (weight <= 0) continue;
      if (any) still[side] = there;
      const got = bend(goal, pole.toArray());
      const lowerW = got.upperW.clone().multiply(_q.setFromAxisAngle(AY, -s * got.flex));
      const handW = new Quaternion();
      for (const h of hands) handW.slerp(h.handW ?? lowerW.clone().multiply(rx(-h.roll)).multiply(posed), h.t);
      const rel = lowerW.clone().invert().multiply(handW).multiply(_q.copy(posed).invert());
      const { ql, qh, strain } = shared(got, handW, clamp(2 * Math.atan2(rel.x * Math.sign(rel.w || 1), Math.abs(rel.w)), -ROLL, ROLL));
      // what is left is taken off the wrist: the hand is then not quite as the places had it (it is between them, on nothing)
      if (strain > 0) clampForearm(side === 'R', ql, qh);
      set(got.upperW, ql, qh, weight);
    }
    for (const lay of lays) lay();
    this.fresh = false;
    this.apart(p, chestQ, chestP);
    if (limiting.on)
      for (const [P, side, right] of [['Left', 'L', false], ['Right', 'R', true]] as const) {
        const q = (bone: string) => p.q[(P + bone) as BoneName];
        // an arm posed by its angles is brought into what a shoulder does; one sent to a point keeps its wrist there, and only its elbow and wrist are seen to
        const sent = [side === 'L' ? p.reachL : p.reachR, ...p.over[side]].some((r) => r && (r.mix ?? 1) > 0);
        if (!sent) clampShoulder(right, q('Shoulder'), q('UpperArm'));
        // (a hand solved onto a handle has had its wrist seen to there: turned now, its grip would come off the thing)
        clampForearm(right, q('LowerArm'), q('Hand'), !took[side]);
      }
    return {
      q: BONE_NAMES.map((n) => p.q[n].clone()),
      hips: hipsP.multiplyScalar(this.K),
      chestQ,
      chestP: chestP.multiplyScalar(this.K),
      ...(kept ? { carry: { at: kept.at.multiplyScalar(this.K), q: kept.q } } : {}),
      ...(keptToo ? { carryToo: { at: keptToo.at.multiplyScalar(this.K), q: keptToo.q } } : {}),
    };
  }

  /**
   * One arm kept out of the other and out of the chest, whatever the clip asked: where a forearm is inside the other
   * arm, both are turned at the shoulder, a little each, until they only touch, and a forearm or a hand inside the ribs
   * is turned out onto them. It makes room and no more: an arm is turned a few degrees at most, and where the hands
   * are in relation to each other is left to the clip.
   */
  private apart(p: Pose, chestQ: Quaternion, chestP: Vector3): void {
    type At = { q: Quaternion; p: Vector3 };
    const off = this.off;
    // a hand taken to where a thing is kept stays there to the millimetre, and so does one whose staff stands on its spot: the other arm makes all the room
    const held = (first: Reach | null, over: Reach[]) => [first, ...over].some((r) => r && (r.space === 'carry' || r.plant) && (r.mix ?? 1) > 0.5);
    const fixed = { Left: held(p.reachL, p.over.L), Right: held(p.reachR, p.over.R) };
    // and no arm is turned far: this makes room, it does not make the pose
    const turned = { Left: 0, Right: 0 };
    const give = (P: 'Left' | 'Right', angle: number) => {
      const a = Math.min(angle, 0.12 - turned[P]);
      turned[P] += a;
      return a;
    };
    for (let turn = 0; turn < 8; turn++) {
      const seen = new Map<BoneName, At>();
      const at = (bone: BoneName): At => {
        if (bone === 'Chest') return { q: chestQ, p: chestP };
        let w = seen.get(bone);
        if (!w) {
          const up = at(BONE_PARENT[bone]!);
          seen.set(bone, (w = { q: up.q.clone().multiply(p.q[bone]), p: off[bone].clone().applyQuaternion(up.q).add(up.p) }));
        }
        return w;
      };
      const arm = (P: 'Left' | 'Right') => {
        const hand = at(`${P}Hand`).p, knuckle = at(`${P}MiddleProximal`).p;
        // [from, to, half its thickness, which piece]. The fingers are left out: they lie between fingers and round things,
        // and hands whose fingers cross are parted by turning the hands, which is the clip's to do
        return { root: at(`${P}UpperArm`).p, pieces: [[at(`${P}UpperArm`).p, at(`${P}LowerArm`).p, 0.042, 0], [at(`${P}LowerArm`).p, hand, 0.034, 1], [hand, knuckle, 0.016, 2]] as [Vector3, Vector3, number, number][] };
      };
      const L = arm('Left'), R = arm('Right');
      // and out of the chest: a forearm or a hand laid across it lies on it. The ribs as a barrel in the chest's own
      // frame, from the waist to the shoulders; a hand may press a finger's depth into what is worn there.
      const wide = this.rig.dims.shX * 0.86, thick = 0.105 * (this.rig.params.chest ?? 1) + 0.03 * (this.rig.params.bust ?? 0);
      const back = chestQ.clone().invert();
      let pressed = false;
      for (const [P, a] of [['Left', L], ['Right', R]] as const) {
        if (fixed[P]) continue;
        let deep = 0, where: Vector3 | null = null, out: Vector3 | null = null;
        for (const [from, to, r, i] of a.pieces) {
          if (i === 0) continue;
          for (const k of [0, 0.5, 1]) {
            const c = from.clone().lerp(to, k), q = c.clone().sub(chestP).applyQuaternion(back);
            if (q.y < -0.2 || q.y > 0.16 || q.z < 0) continue;
            const ex = q.x / (wide + r), ez = q.z / (thick + r), e = hyp(ex, ez);
            const into = (1 - e) * (thick + r) - 0.012;
            if (e < 1 && into > deep) (deep = into), (where = c), (out = new Vector3(ex / (wide + r), 0, ez / (thick + r)).normalize().applyQuaternion(chestQ));
          }
        }
        if (!where || !out || deep < 0.001) continue;
        const lever = where.clone().sub(a.root), axis = lever.clone().cross(out), len = axis.length();
        if (len < 1e-5) continue;
        const up = at(BONE_PARENT[`${P}UpperArm`]!).q;
        p.q[`${P}UpperArm`].premultiply(up.clone().invert().multiply(_q.setFromAxisAngle(axis.divideScalar(len), give(P, deep / Math.max(lever.length(), 0.08)))).multiply(up));
        pressed = true;
      }
      // the arms are somewhere else now: look again before they are set against each other
      if (pressed) continue;
      let deep = 0, cl: Vector3 | null = null, cr: Vector3 | null = null;
      for (const [a0, a1, ra, ia] of L.pieces) {
        for (const [b0, b1, rb, ib] of R.pieces) {
          // arm against arm; hands are the clip's own business (a clap, a grip, fingers laced)
          if ((ia === 0 && ib === 0) || ia === 2 || ib === 2) continue;
          const [x, y] = nearest(a0, a1, b0, b1);
          // a touch is let be
          const into = ra + rb - x.distanceTo(y) - 0.005;
          if (into > deep) (deep = into), (cl = x), (cr = y);
        }
      }
      if (!cl || !cr || deep < 0.001) return;
      const n = cl.clone().sub(cr);
      // gone right through, the nearest points say nothing of the way out: each to its own side
      if (n.lengthSq() < 0.008 ** 2) n.set(1, 0, 0).applyQuaternion(chestQ);
      n.normalize();
      if (fixed.Left && fixed.Right) return;
      const share = fixed.Left || fixed.Right ? 1.05 : 0.55;
      for (const [P, a, c, way] of [['Left', L, cl, 1], ['Right', R, cr, -1]] as const) {
        if (fixed[P]) continue;
        const lever = c.clone().sub(a.root), axis = lever.clone().cross(n).multiplyScalar(way), len = axis.length();
        if (len < 1e-5) continue;
        const angle = give(P, (deep * share) / Math.max(lever.length(), 0.08));
        // a turn about the shoulder in the room the chest is in, written into the upper arm's own
        const up = at(BONE_PARENT[`${P}UpperArm`]!).q;
        p.q[`${P}UpperArm`].premultiply(up.clone().invert().multiply(_q.setFromAxisAngle(axis.divideScalar(len), angle)).multiply(up));
      }
    }
  }
}

/** The two points at which two segments are nearest each other. */
function nearest(p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3): [Vector3, Vector3] {
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const a = d1.lengthSq(), e = d2.lengthSq(), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
  let s = den > 1e-12 && a > 1e-12 ? clamp((b * f - c * e) / den, 0, 1) : 0;
  let t = e > 1e-12 ? (b * s + f) / e : 0;
  if (t < 0) (t = 0), (s = a > 1e-12 ? clamp(-c / a, 0, 1) : 0);
  else if (t > 1) (t = 1), (s = a > 1e-12 ? clamp((b - c) / a, 0, 1) : 0);
  return [d1.multiplyScalar(s).add(p1), d2.multiplyScalar(t).add(p2)];
}

/** Smooth interpolation through [time, value] keys; periodic keys live in [0,1). */
export function curve(keys: [number, number][], periodic = false): (t: number) => number {
  const n = keys.length;
  return (t: number) => {
    if (periodic) t = t - Math.floor(t);
    const key = (i: number): [number, number] => {
      if (!periodic) return keys[clamp(i, 0, n - 1)];
      const w = Math.floor(i / n);
      const k = keys[((i % n) + n) % n];
      return [k[0] + w, k[1]];
    };
    let i = 0;
    if (periodic) {
      i = -1;
      while (i < n - 1 && t >= key(i + 1)[0]) i++;
    } else {
      if (t <= keys[0][0]) return keys[0][1];
      if (t >= keys[n - 1][0]) return keys[n - 1][1];
      while (i < n - 2 && t >= keys[i + 1][0]) i++;
    }
    const [t0, v0] = key(i);
    const [t1, v1] = key(i + 1);
    const [tm, vm] = key(i - 1);
    const [tp, vp] = key(i + 2);
    const h = t1 - t0;
    const u = (t - t0) / h;
    // monotone-limited tangents: easing without overshoot
    const slope = (ta: number, va: number, tb: number, vb: number, tc: number, vc: number) => {
      if (tb === ta || tc === tb) return 0;
      const d0 = (vb - va) / (tb - ta);
      const d1 = (vc - vb) / (tc - tb);
      return d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1);
    };
    const m0 = slope(tm, vm, t0, v0, t1, v1);
    const m1 = slope(t0, v0, t1, v1, tp, vp);
    const u2 = u * u;
    const u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * h * m1;
  };
}
