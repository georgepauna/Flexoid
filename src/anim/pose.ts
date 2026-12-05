import { Quaternion, Vector3 } from 'three';
import { BONE_DEFS, BONE_NAMES, BoneName, FINGERS } from '../core/bones';
import { Rig } from '../core/rig';
import { clamp, DEG, smoothstep } from '../core/math';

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
   */
  space?: 'world' | 'hips' | 'chest' | 'head' | 'body';
  /** Which way the elbow points, in the chest's frame: default down, a little out and back. */
  elbow?: [number, number, number];
  /**
   * Turn of the forearm, degrees. At 0 the palm faces across the bend of the
   * elbow (thumb up on a forearm held out in front); + turns it up, - down.
   */
  roll?: number;
  /** 0..1: how far the arm has gone over from its posed angles (see `arm`) to the reach. Default 1. */
  mix?: number;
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
}

/** Where a held thing points, in the character's space (x to its left, y up, z ahead); 'other' is towards the other hand's grip. */
export interface GripAim {
  /** Where the thing's +Y goes: a blade, the head of an axe. */
  up?: [number, number, number] | 'other';
  /** Where its +Z faces: a barrel, the edge that cuts. */
  fwd?: [number, number, number] | 'other';
  /** With 'other': where it points instead once the other hand has let go of it, and how far gone that hand is (0..1). */
  free?: [number, number, number];
  freed?: number;
  /** Which of the two is met exactly when both are given (default 'up'); the other as nearly as can be. */
  lead?: 'up' | 'fwd';
  /** 0..1: fades it in from the way the hand holds a thing by itself. */
  mix?: number;
}

/**
 * One frame of animation, described with a few readable controls. Legs are
 * solved with IK from foot targets, so feet never slide through the floor.
 */
export class Pose {
  q = {} as Record<BoneName, Quaternion>;
  /** Hips offset from rest in leg lengths. */
  hipsOffset = new Vector3();
  footL: Required<FootPose> = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, free: 0 };
  footR: Required<FootPose> = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, free: 0 };
  /** Finger curl per hand, 0..1. */
  curl = { L: 0.26, R: 0.26 };
  /** Index finger on its own (pointing), where it is not to follow the hand's curl. */
  index: { L: number | null; R: number | null } = { L: null, R: null };
  thumb: { L: number | null; R: number | null } = { L: null, R: null };
  reachL: Reach | null = null;
  reachR: Reach | null = null;
  /** Which way the thing in each hand points, where the clip says (see `grip`). */
  grips: { L: GripAim | null; R: GripAim | null } = { L: null, R: null };

  constructor() {
    for (const n of BONE_NAMES) this.q[n] = new Quaternion();
  }

  reset(): this {
    for (const n of BONE_NAMES) this.q[n].identity();
    this.hipsOffset.set(0, 0, 0);
    this.footL = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, free: 0 };
    this.footR = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, free: 0 };
    this.curl.L = this.curl.R = 0.26;
    this.reachL = this.reachR = null;
    this.grips.L = this.grips.R = null;
    this.index.L = this.index.R = null;
    this.thumb.L = this.thumb.R = null;
    return this;
  }

  /**
   * Finger curl: 0 = flat hand, 0.26 = relaxed (the default), 1 = fist. `index`
   * and `thumb` curl those two on their own: a fist with index 0 points, a
   * fist with thumb 0 is a thumbs-up.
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
   * Which way the thing in a hand points, for a clip drawn for a tool or a weapon: the arms are placed by
   * their hands and the wrist does not know what it holds, so the grip point turns in the hand instead.
   * It moves no bone: the clip is the same with empty hands.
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
  foot(side: 'L' | 'R', f: FootPose): this {
    const t = side === 'L' ? this.footL : this.footR;
    Object.assign(t, { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, free: 0 }, f);
    return this;
  }
}

/** Solved pose: local rotations for every bone plus the hips position. */
export interface Frame {
  q: Quaternion[];
  hips: Vector3;
  chestQ: Quaternion;
  chestP: Vector3;
}

const _v = new Vector3();
const _x = new Vector3();
const _y = new Vector3();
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

/** Turns Pose controls into bone rotations for one specific skeleton. */
export class Solver {
  private K: number;
  private legLen: number;
  private off = {} as Record<BoneName, Vector3>;
  private toesY: number;
  private stoop: number;

  /** `posture: false` leaves out the body's stoop: the T-pose is the same for everyone. */
  constructor(private rig: Rig, posture = true) {
    this.stoop = posture ? clamp(rig.params.stoop ?? 0, 0, 1) : 0;
    this.K = rig.K;
    this.legLen = rig.dims.legU + rig.dims.legL;
    this.toesY = rig.joints.LeftToes.y;
    for (const [name, parent] of BONE_DEFS) {
      this.off[name] = rig.joints[name].clone();
      if (parent) this.off[name].sub(rig.joints[parent]);
    }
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
      p.q.Neck.premultiply(rx(15 * st));
      p.q.Head.premultiply(rx(-21 * st));
      p.q.LeftShoulder.premultiply(ry(-9 * st));
      p.q.RightShoulder.premultiply(ry(9 * st));
      // arms keep hanging from the shoulders, not from the leaning chest (an arm sent to a point is solved below anyway)
      p.q.LeftUpperArm.premultiply(rx(-(back + upper) * 0.85));
      p.q.RightUpperArm.premultiply(rx(-(back + upper) * 0.85));
      p.hipsOffset.y -= 0.03 * st;
      p.hipsOffset.z -= 0.018 * st;
    }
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
      const footQ = yawQ.clone().multiply(rx(f.pitch));
      const ft = d.footLen / 0.272;
      // the heel's edge, where a foot with its toes up meets the floor
      const heelZ = 0.06 * ft;
      const pivot = f.pitch >= 0 ? new Vector3(0, this.toesY, d.toesZ) : new Vector3(0, 0, -heelZ);
      const ankle = ground
        .clone()
        .add(pivot.clone().applyQuaternion(yawQ))
        .add(new Vector3(0, d.ankleY, 0).sub(pivot).applyQuaternion(footQ));
      const free = clamp(f.free, 0, 1);
      if (free > 0) ankle.lerp(_v.copy(ground).setY(ground.y + d.ankleY), free);
      // two-bone IK, knee pointing forward (following the foot's yaw a little)
      const L1 = d.legU;
      const L2 = d.legL;
      const to = ankle.clone().sub(hip);
      const dist = clamp(to.length(), 0.05, (L1 + L2) * 0.9995);
      const dir = to.normalize();
      const pole = new Vector3(0, 0, 1).applyQuaternion(ry(s * f.yaw * 0.6)).applyQuaternion(_q.copy(hipsQ));
      pole.addScaledVector(dir, -pole.dot(dir));
      if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1);
      pole.normalize();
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
      const up = Math.max(0, f.pitch);
      const droop = Math.asin(clamp((f.y * this.legLen) / (0.17 * ft), 0, 1)) / DEG; // long enough for a pointed boot
      p.q[(P + 'Toes') as BoneName].copy(rx(-Math.max(0, up - droop) * (1 - free)));
    }

    // fingers: each joint bends about the axis that takes the finger towards the palm
    for (const side of ['L', 'R'] as const) {
      const s = side === 'L' ? 1 : -1;
      const P = side === 'L' ? 'Left' : 'Right';
      const c = clamp(side === 'L' ? p.curl.L : p.curl.R, 0, 1.1);
      for (const f of FINGERS) {
        const dir = _v.copy(rig.fingers[f].dir);
        dir.x *= s;
        const set = (seg: string, towards: Vector3, angle: number) => {
          const axis = _x.crossVectors(dir, towards).normalize();
          return p.q[(P + f + seg) as BoneName].setFromAxisAngle(axis, angle * DEG);
        };
        if (f === 'Thumb') {
          const own = side === 'L' ? p.thumb.L : p.thumb.R;
          const ct = own === null ? c : clamp(own, 0, 1.1);
          set('Proximal', _y.set(0.5 * s, -0.85, 0), 26 * ct).premultiply(ry(s * 22 * ct));
          set('Intermediate', _y.set(0.3 * s, -0.6, -0.74), 34 * ct);
          set('Distal', _y.set(0.3 * s, -0.6, -0.74), 46 * ct);
        } else {
          const k = f === 'Index' ? 0.92 : f === 'Little' ? 1.1 : f === 'Ring' ? 1.05 : 1;
          const own = f === 'Index' ? (side === 'L' ? p.index.L : p.index.R) : null;
          const cf = own === null ? c : clamp(own, 0, 1.1);
          const down = _y.set(0, -1, 0);
          set('Proximal', down, 76 * cf * k);
          set('Intermediate', down, 100 * Math.pow(cf, 0.9) * k);
          set('Distal', down, 62 * cf * k);
        }
      }
    }

    const spineW = hipsQ.clone().multiply(p.q.Spine);
    const chestQ = spineW.clone().multiply(p.q.Chest);
    const spineP = hipsP.clone().add(_v.copy(this.off.Spine).applyQuaternion(hipsQ));
    const chestP = spineP.clone().add(_v.copy(this.off.Chest).applyQuaternion(spineW));

    // arms sent to a point: two-bone IK from the shoulder to the wrist
    for (const side of ['L', 'R'] as const) {
      const r = side === 'L' ? p.reachL : p.reachR;
      const mix = clamp(r?.mix ?? 1, 0, 1);
      if (!r || mix <= 0) continue;
      const s = side === 'L' ? 1 : -1;
      const P = side === 'L' ? 'Left' : 'Right';
      const target = new Vector3(r.at[0] * s, r.at[1], r.at[2]);
      const space = r.space ?? 'chest';
      if (space === 'hips') target.applyQuaternion(hipsQ).add(hipsP);
      else if (space === 'chest') target.applyQuaternion(chestQ).add(chestP);
      else if (space === 'body') target.add(chestP);
      else if (space === 'head') {
        const neckW = chestQ.clone().multiply(p.q.Neck);
        const headW = neckW.clone().multiply(p.q.Head);
        const headP = chestP.clone().add(_v.copy(this.off.Neck).applyQuaternion(chestQ)).add(_v.copy(this.off.Head).applyQuaternion(neckW));
        target.applyQuaternion(headW).add(headP);
      }
      const shoulderW = chestQ.clone().multiply(p.q[(P + 'Shoulder') as BoneName]);
      const root = chestP
        .clone()
        .add(_v.copy(this.off[(P + 'Shoulder') as BoneName]).applyQuaternion(chestQ))
        .add(_v.copy(this.off[(P + 'UpperArm') as BoneName]).applyQuaternion(shoulderW));
      const L1 = this.off[(P + 'LowerArm') as BoneName].length();
      const L2 = this.off[(P + 'Hand') as BoneName].length();
      const to = target.sub(root);
      const dist = clamp(to.length(), Math.abs(L1 - L2) + 0.02, (L1 + L2) * 0.999);
      const dir = to.normalize();
      const e = r.elbow ?? [0.35, -1, -0.3];
      const pole = new Vector3(e[0] * s, e[1], e[2]).applyQuaternion(chestQ);
      pole.addScaledVector(dir, -pole.dot(dir));
      if (pole.lengthSq() < 1e-6) pole.set(0, -1, 0).addScaledVector(dir, dir.y);
      pole.normalize();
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
      const flex = Math.acos(clamp(upper.dot(fore), -1, 1));
      const qu = shoulderW.invert().multiply(upperW);
      // the turn of the forearm is shared between the elbow and the wrist, as the two bones in there share it
      const half = rx(-(r.roll ?? 0) * 0.5 * mix);
      const ql = new Quaternion().setFromAxisAngle(AY, -s * flex).multiply(half);
      p.q[(P + 'UpperArm') as BoneName].slerp(qu, mix);
      p.q[(P + 'LowerArm') as BoneName].slerp(ql, mix);
      p.q[(P + 'Hand') as BoneName].premultiply(half);
    }
    return {
      q: BONE_NAMES.map((n) => p.q[n].clone()),
      hips: hipsP.multiplyScalar(this.K),
      chestQ,
      chestP: chestP.multiplyScalar(this.K),
    };
  }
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
