import { Matrix4, Mesh, Object3D, Quaternion, Vector3 } from 'three';
import { BONE_INDEX, BoneName, FINGERS, PHALANGES } from './core/bones';
import { DEG, smoothstep } from './core/math';
import { Rig } from './core/rig';
import { Pose, Solver } from './anim/pose';
import { clampForearm } from './anim/limits';

/**
 * Things in hands. Each hand carries a grip point, an empty node named
 * `LeftGrip` / `RightGrip` that rides on the hand bone and is written to the
 * exported file with it. A thing made the way the character is (+Y up, +Z
 * forward, +X to its left, in metres, its origin where the hand takes it)
 * and parented there sits in the fist:
 *
 *   +Y  along the handle, out of the fist past the thumb: a blade, an axe head, the mouth of a cup
 *   +Z  the way the knuckles face, along the forearm: a gun's barrel, the edge that cuts
 *   +X  the thing's own left: the same in either hand, so one model serves both
 *
 * With the forearm level and the thumb on top, that is the character's own up, forward and left.
 */
export type Hand = 'L' | 'R';
export const GRIP_NAMES: Record<Hand, string> = { L: 'LeftGrip', R: 'RightGrip' };
/** The finger curl that closes a hand round a handle about 3 cm thick (1 is an empty fist). */
export const GRIP_CURL = 0.84;
/** The thumb's own curl in a hand closed on a handle, laid round it from the other side. */
export const GRIP_THUMB = 0.55;

// the middle of the channel between the palm and the closed fingers, from the wrist, for a life-size left hand
export const GRIP_AT = [0.084, -0.034, 0.002];
// a handle crosses the palm on a slant: its top leans the way the knuckles face
export const GRIP_LEAN = 18;

const side = (hand: Hand) => (hand === 'L' ? 'Left' : 'Right');

/** The finger bones of a hand, knuckle first. */
export function fingerBones(hand: Hand): BoneName[] {
  return FINGERS.flatMap((f) => PHALANGES.map((p) => (side(hand) + f + p) as BoneName));
}

/** How big a hand is against that of the usual body (1.75 m, `hands` 1): what a thing made for it is sized by (`makeProp`). */
export const handSize = (rig: Rig): number => ((rig.dims.handLen / (0.172 * 1.27)) * rig.K) / 0.9632;

/** Where a hand's grip point sits on its hand bone, in the character's own units. */
export function gripFrame(rig: Rig, hand: Hand): { position: Vector3; quaternion: Quaternion } {
  const s = hand === 'L' ? 1 : -1;
  const hd = (rig.dims.handLen / 0.172) * rig.K;
  const basis = new Matrix4().makeBasis(new Vector3(0, s, 0), new Vector3(0, 0, 1), new Vector3(s, 0, 0));
  return {
    position: new Vector3(GRIP_AT[0] * s * hd, GRIP_AT[1] * hd, GRIP_AT[2] * hd),
    quaternion: new Quaternion().setFromRotationMatrix(basis).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), GRIP_LEAN * DEG)),
  };
}

/** The finger rotations of a hand closed that far (0 flat, 1 a fist), as [x, y, z, w] per finger bone. */
export function closedHand(rig: Rig, hand: Hand, curl = GRIP_CURL): Record<string, number[]> {
  // (the thumb round the other way, over the fingers: a closed hand has what it holds between the two)
  const frame = new Solver(rig, false).solve(new Pose().fingers(hand, curl, null, GRIP_THUMB).hand(hand, smoothstep(0.3, 0.7, curl)));
  return Object.fromEntries(fingerBones(hand).map((b) => [b, frame.q[BONE_INDEX[b]].toArray().map((v) => +v.toFixed(5))]));
}

/** The fingers on a small thing, a coin, a key, a folded note: thumb and forefinger together, the rest curled out of the way. */
export const PINCH = { curl: 0.72, index: 0.5, thumb: 0.62 };

/**
 * The hand that has a small thing between thumb and forefinger: its finger rotations, as `closedHand` gives them, and
 * where the thing is, from the grip point in the grip's own axes and the character's units (a thing parented to the
 * grip point is moved there).
 */
export function pinchedHand(rig: Rig, hand: Hand): { fingers: Record<string, number[]>; at: number[] } {
  const frame = new Solver(rig, false).solve(new Pose().fingers(hand, PINCH.curl, PINCH.index, PINCH.thumb));
  // the two fingertips, from the hand bone: every bone rests along the world's axes
  const tip = (finger: 'Thumb' | 'Index') => {
    const at = new Vector3();
    const turn = new Quaternion();
    let from = rig.joints[`${side(hand)}Hand` as BoneName];
    let step = new Vector3();
    for (const p of PHALANGES) {
      const bone = `${side(hand)}${finger}${p}` as BoneName;
      step = new Vector3().subVectors(rig.joints[bone], from);
      at.add(step.clone().applyQuaternion(turn));
      turn.multiply(frame.q[BONE_INDEX[bone]]);
      from = rig.joints[bone];
    }
    // the last bone is about as long as the one before it, and the pad is short of its end
    return at.add(step.multiplyScalar(0.7).applyQuaternion(turn));
  };
  const grip = gripFrame(rig, hand);
  const at = tip('Thumb').add(tip('Index')).multiplyScalar(0.5 * rig.K).sub(grip.position).applyQuaternion(grip.quaternion.clone().invert());
  return { fingers: Object.fromEntries(fingerBones(hand).map((b) => [b, frame.q[BONE_INDEX[b]].toArray().map((v) => +v.toFixed(5))])), at: at.toArray().map((v) => +v.toFixed(5)) };
}

/**
 * What a fist closes on, where the hand has the thing and in the thing's own space: from where to where it is across
 * (its X) and from where to where deep (its Z), metres. A round handle 3 cm thick is `[-0.015, 0.015, -0.015, 0.015]`.
 */
export type Girth = readonly [x0: number, x1: number, z0: number, z1: number];
/** The girth of a thing that thick about its own origin: round, or `[across, deep]`. */
export const girthOf = (thick: number | readonly [number, number]): Girth => (typeof thick === 'number' ? [-thick / 2, thick / 2, -thick / 2, thick / 2] : [-thick[0] / 2, thick[0] / 2, -thick[1] / 2, thick[1] / 2]);
/** The most a hand goes round: a thing wider than this (for a life-size hand) is not in a fist at all. */
export const FIST_MOST = 0.095;
// how far from the grip point the palm of a closed hand is; what a pad sinks into what it presses on; the steps a fist closes by
const FIST = { palm: 0.0165, press: 0.8, step: 0.04, thumb: GRIP_THUMB, sunk: 0.25, with: 0.08 };

const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _p = new Vector3(), _e = new Vector3(), _mw = new Matrix4();
/**
 * The girth of a thing where a hand takes it, measured on its meshes: what of it is within 2 cm of its origin along
 * the handle (its Y) and within `reach` of that line (default 5.5 cm: what is further is not what the fist is on, the
 * pail under a bail). Null for a thing with nothing there. `hand`: the size of the hand it was made for (`handSize`).
 */
export function girthIn(thing: Object3D, hand = 1, reach = 0.055 * hand): Girth | null {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const slab = 0.02 * hand, take = (p: Vector3) => {
    if (Math.abs(p.y) > slab + 1e-6 || Math.hypot(p.x, p.z) > reach) return;
    (x0 = Math.min(x0, p.x)), (x1 = Math.max(x1, p.x)), (z0 = Math.min(z0, p.z)), (z1 = Math.max(z1, p.z));
  };
  thing.updateWorldMatrix(true, true);
  const inv = new Matrix4().copy(thing.matrixWorld).invert();
  thing.traverse((o) => {
    const m = o as Mesh, pos = m.isMesh && m.visible ? m.geometry.getAttribute('position') : null;
    if (!pos) return;
    _mw.multiplyMatrices(inv, m.matrixWorld);
    const ix = m.geometry.index, n = ix ? ix.count : pos.count, v = [_a, _b, _c];
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, ix ? ix.getX(i + k) : i + k).applyMatrix4(_mw);
      if (Math.min(_a.y, _b.y, _c.y) > slab || Math.max(_a.y, _b.y, _c.y) < -slab) continue;
      // its corners, and its edges where they cross the slab's two faces and its middle, with what lies between two crossings
      for (const p of v) take(p);
      for (const y of [-slab, 0, slab]) {
        let had = false;
        for (let k = 0; k < 3; k++) {
          const p = v[k], q = v[(k + 1) % 3];
          if (p.y === q.y || (p.y - y) * (q.y - y) > 0) continue;
          _p.lerpVectors(p, q, (y - p.y) / (q.y - p.y));
          if (had) for (let j = 0; j <= 8; j++) take(_c0.lerpVectors(_e, _p, j / 8));
          else _e.copy(_p), (had = true);
        }
      }
    }
  });
  return x1 > x0 || z1 > z0 ? [x0, x1, z0, z1].map((v) => +v.toFixed(4)) as unknown as Girth : null;
}
const _c0 = new Vector3();

/** A hand closed on a thing of a girth: the finger rotations (as `closedHand` gives them), and where the thing is, from the grip point in its axes. */
export interface Fist {
  fingers: Record<string, number[]>;
  at: number[];
  /** How far the fingers closed, one with another (1 is an empty fist), and the thumb. */
  curl: number;
  thumb: number;
}
const fists = new WeakMap<Rig, Map<string, Fist>>();
const SEGS = [0, 0.25, 0.5, 0.75, 1];

/**
 * The fist on a thing of that girth. A handle is in the hollow of the fist and a thing too thick for that against the
 * palm, and each finger closes until it is on it: all the way round a pen, half open round a cup. The thumb lies over
 * the fingers, or on the thing where that is too wide for it. Round a thing the hand does not go round (`FIST_MOST`)
 * the fingers are as far as they got.
 */
export function fistOn(rig: Rig, hand: Hand, girth: Girth): Fist {
  const key = hand + girth.map((v) => v.toFixed(3)).join(' '), all = fists.get(rig) ?? new Map<string, Fist>();
  fists.set(rig, all);
  const had = all.get(key);
  if (had) return had;
  const s = hand === 'L' ? 1 : -1, hd = handSize(rig), g = gripFrame(rig, hand), back = g.quaternion.clone().invert();
  // a thing no thicker than the hollow of a fist is in the middle of it, at the grip point; a thicker one lies against the
  // palm, which is on the thing's own left in a left hand and on its right in a right one
  const palm = FIST.palm * hd, seat = s > 0 ? Math.min(0, palm - girth[1]) : Math.max(0, -palm - girth[0]);
  const cx = (girth[0] + girth[1]) / 2 + seat, cz = (girth[2] + girth[3]) / 2, a = (girth[1] - girth[0]) / 2, b = (girth[3] - girth[2]) / 2;
  const solver = new Solver(rig, false), P = side(hand);
  // the points of a finger's bones, in the grip's axes from where the thing's origin is
  const line = (frame: ReturnType<Solver['solve']>, finger: (typeof FINGERS)[number]): Vector3[] => {
    const at = new Vector3(), turn = new Quaternion(), joints: Vector3[] = [];
    let from = rig.joints[`${P}Hand` as BoneName], step = new Vector3();
    for (const p of PHALANGES) {
      const bone = `${P}${finger}${p}` as BoneName;
      step = new Vector3().subVectors(rig.joints[bone], from);
      joints.push(at.add(step.clone().applyQuaternion(turn)).clone());
      turn.multiply(frame.q[BONE_INDEX[bone]]);
      from = rig.joints[bone];
    }
    joints.push(at.clone().add(step.applyQuaternion(turn)));
    const out: Vector3[] = [];
    for (let i = 0; i < 3; i++) for (const k of SEGS) out.push(joints[i].clone().lerp(joints[i + 1], k).multiplyScalar(rig.K).sub(g.position).applyQuaternion(back));
    return out;
  };
  const FOUR = FINGERS.filter((f) => f !== 'Thumb');
  const shape = (curl: number, thumb: number, span: number) => solver.solve(new Pose().fingers(hand, curl, null, thumb).hand(hand, 1, 0, span));
  // (in the thing: nearer its middle than its side and the finger's own thickness, a little less)
  const inside = (p: Vector3, r: number) => Math.hypot((p.x - cx) / (a + r * FIST.press), (p.z - cz) / (b + r * FIST.press)) < 1;
  // closing from open, the first step at which it is in the thing; then to where it touches
  const close = (hits: (v: number) => boolean, from: number, most: number) => {
    let lo = from, hi = most;
    for (let v = from + FIST.step; v < most + 1e-6; v += FIST.step) {
      if (hits(v)) {
        hi = v;
        break;
      }
      lo = v;
    }
    if (hi === most && !hits(most)) return most;
    for (let i = 0; i < 5; i++) {
      const mid = (lo + hi) / 2;
      if (hits(mid)) hi = mid;
      else lo = mid;
    }
    return lo;
  };
  // each finger closes until it is on the thing: the one nearest it stops first, as fingers do
  const curls = FOUR.map((f) => close((c) => line(shape(c, 0, 0), f).some((p) => inside(p, rig.fingers[f].radius * rig.K)), 0.2, 1));
  // (the forefinger and the little finger close with the two between them: short of going round a handle, the tip of one would stand on the front of it)
  curls[0] = Math.max(curls[0], curls[1] - FIST.with), curls[3] = Math.max(curls[3], curls[2] - FIST.with / 2);
  const curl = curls.reduce((n, c) => n + c, 0) / 4, frames = curls.map((c) => shape(c, 0, 0));
  // the thumb, round from the other side. Over a fist it lies on the fingers, sunk in them as a thumb pressed on a fist is; what stops it is the thing
  const rt = rig.fingers.Thumb.radius * rig.K * FIST.sunk;
  const thumbHits = (span: number) => (t: number) => line(shape(curl, t, span), 'Thumb').some((p, i) => i >= SEGS.length && inside(p, rt));
  // the most it curls and is not in it (closing, it would go through the handle on its way round), stood out from the palm where no curl is free of it
  let span = 0, thumb = -1;
  for (; thumb < 0 && span <= 1; span += 0.25) for (let t = FIST.thumb; t >= -1e-6 && thumb < 0; t -= FIST.step) if (!thumbHits(span)(t)) thumb = Math.max(t, 0);
  span -= 0.25;
  if (thumb < 0) thumb = 0;
  const thumbs = shape(curl, thumb, span);
  const q = (n: BoneName) => (n.includes('Thumb') ? thumbs : frames[FOUR.findIndex((f) => n.includes(f))]).q[BONE_INDEX[n]];
  const out: Fist = { fingers: Object.fromEntries(fingerBones(hand).map((n) => [n, q(n).toArray().map((v) => +v.toFixed(5))])), at: [+seat.toFixed(5), 0, 0], curl, thumb };
  all.set(key, out);
  return out;
}

/**
 * Keeps the fingers of one hand closed round what it holds, whatever the clip does with them. It works on a
 * Flexoid and on a character loaded from an exported file alike: the grip point carries the closed hand.
 * Call `apply()` after the animation has been advanced, and `release()` when the hand lets go.
 */
export class HandGrip {
  readonly grip: Object3D;
  private bones: { bone: Object3D; ours: Quaternion; theirs: Quaternion; last: Quaternion; from: Quaternion | null }[] = [];

  /**
   * `how`: 'pinch' has a small thing between thumb and forefinger instead (`pinchAt` is where, on the grip point).
   * `fingers`: finger rotations of its own in place of the closed hand's, for a hand open as wide as what it has
   * (`handOpen` in `handling.ts`); set it again and `refresh()` after a rebuild.
   */
  constructor(root: Object3D, readonly hand: Hand, readonly how: 'closed' | 'pinch' = 'closed', public fingers: Record<string, number[]> | null = null) {
    const grip = root.getObjectByName(GRIP_NAMES[hand]);
    if (!grip) throw new Error(`No ${GRIP_NAMES[hand]} under this object`);
    this.grip = grip;
    this.refresh();
  }

  /** Read the closed hand again: after the character was rebuilt with other proportions. */
  refresh(): void {
    const closed = (this.fingers ?? (this.how === 'pinch' ? this.grip.userData.pinch?.fingers : this.grip.userData.closed) ?? {}) as Record<string, number[]>;
    const hand = this.grip.parent!;
    const old = this.bones;
    this.bones = [];
    for (const [name, q] of Object.entries(closed)) {
      const bone = hand.getObjectByName(name);
      if (!bone) continue;
      const was = old.find((o) => o.bone === bone);
      this.bones.push({ bone, ours: new Quaternion().fromArray(q), theirs: was ? was.theirs : bone.quaternion.clone(), last: was ? was.last : new Quaternion().fromArray(q), from: was ? was.from : null });
    }
  }

  /** Takes the hand over from a grip that had it shaped otherwise: the fingers close from how that one left them. */
  after(was: HandGrip): this {
    for (const b of this.bones) {
      const o = was.bones.find((w) => w.bone === b.bone);
      if (o) b.theirs.copy(o.theirs), b.last.copy(o.last), (b.from = o.last.clone());
    }
    return this;
  }

  /** The fingers have got as far as they will from how another grip left them: from here they go between this one's and the clip's. */
  arrived(): void {
    for (const b of this.bones) b.from = null;
  }

  /** Where a pinched thing is, from the grip point. */
  get pinchAt(): Vector3 {
    return new Vector3().fromArray((this.grip.userData.pinch?.at as number[] | undefined) ?? [0, 0, 0]);
  }

  /** `shut`: how far of the way from the clip's fingers to the closed ones, for a hand that closes on a thing over a moment. */
  apply(shut = 1): void {
    for (const b of this.bones) {
      // a mixer only writes a bone when its value changes: what it last wrote is kept, to be put back on release
      if (!b.bone.quaternion.equals(b.last)) b.theirs.copy(b.bone.quaternion);
      if (shut >= 1) b.from = null;
      b.bone.quaternion.copy(shut >= 1 ? b.last.copy(b.ours) : b.last.copy(b.from ?? b.theirs).slerp(b.ours, Math.max(0, shut)));
    }
  }

  release(): void {
    for (const b of this.bones) b.bone.quaternion.copy(b.theirs);
  }
}

export interface HoldOptions {
  /**
   * Close the fingers round it whatever the clip does with them (default true). False leaves the hand to the clip: a
   * thing on an open palm. 'pinch' has it between thumb and forefinger, moved from the palm to the fingertips: a
   * coin, a key, a note.
   */
  fingers?: boolean | 'pinch';
  /**
   * How thick the thing is where the fist has it, metres: round, `[across, deep]` (its X, its Z), or a `Girth`. The
   * fingers close until they are on it and it lies against the palm (`fistOn`). Left out: as the thing says
   * (`userData.girth`, which a prop of the library has), else measured on its meshes (`girthIn`).
   */
  thick?: number | readonly [number, number] | Girth;
  /**
   * The hand on the thing, for a thing that says how it is taken (`handling.ts`): which grasp, and how it is turned.
   * Left out, a thing with grasps is held by the first of them this hand may use, and any other by its origin.
   */
  grip?: import('./handling').Grip;
  /**
   * Seconds over which the thing goes from where it is to where the hand has it, the fingers closing on it meanwhile
   * (default 0: at once). For a thing taken where it lies, by a hand that did not quite get round to it.
   */
  ease?: number;
  /**
   * False: the thing is not made a child of the hand. It stays in what it is in, and the hand only says where it has
   * it (`flexoid.carried`): for a game that owns its scene graph and moves its own things, as a `Cast` does.
   * A thing that is in nothing goes into the hand all the same.
   */
  place?: boolean;
  /**
   * The thing hangs from the hand by a bail, a hoop or a loop: whichever way the arm and the trunk turn, its +Z stays
   * straight down (a pail in a run, a lantern in a hand that waves). It turns about its own origin, which is where it
   * hangs from: the grip point, or the pinch. Default: as a prop of the library says of itself (`hangs`: the bucket,
   * the basket, the lantern), else false. A thing held by a grasp of its own (`handled`) is not turned by this: a
   * `Performer` keeps such a one hanging (`keep: hanging`).
   */
  hangs?: boolean;
}

/**
 * A thing slung over the shoulder of the hand that has it (a sack by its neck): the fist is in front of the collarbone,
 * and the thing leaves it along the grip's +Y, which rises this far from level on its way back over the shoulder; the
 * grip's +Z is square to that, up and a little ahead. `CarryShoulder` aims the grip so, in the chest's frame.
 */
export const SLUNG = 19 * DEG;

const _down = new Vector3(0, -1, 0), _hz = new Vector3(), _hy = new Vector3(), _hd = new Vector3(), _hw = new Quaternion(), _hr = new Quaternion(), _none = new Quaternion();

/** How far the grip of a bail cants in the fist that has it: past this the thing does not hang plumb, it is held out. */
export const HANG_CANT = 32 * DEG;

/**
 * How a thing that hangs from `node` (a grip point) is turned in it so that its +Z is down, written to `out`: from how
 * the hand has it otherwise (`rest`). In a fist (`cant` given) it turns about its own handle (its Y), which is what a
 * bail does in a hand, and the handle cants in the fist by no more than `cant` for the rest: it stays in the hollow of
 * the hand and does not come to lie across the fingers. With none it turns the shortest way to plumb, as a hoop over a
 * forearm does. The bones must be posed.
 */
export function plumb(node: Object3D, rest: Quaternion, out: Quaternion, cant = Infinity): Quaternion {
  node.updateWorldMatrix(true, false);
  node.getWorldQuaternion(_hw);
  out.copy(_hw).multiply(rest);
  if (cant < Infinity) {
    // about the handle first: its +Z as near down as that gets it
    _hy.set(0, 1, 0).applyQuaternion(out);
    _hd.copy(_down).addScaledVector(_hy, -_down.dot(_hy));
    if (_hd.lengthSq() > 1e-8) out.premultiply(_hr.setFromUnitVectors(_hz.set(0, 0, 1).applyQuaternion(out), _hd.normalize()));
  }
  _hz.set(0, 0, 1).applyQuaternion(out);
  const left = _hz.angleTo(_down);
  if (left > 1e-5) out.premultiply(_hr.setFromAxisAngle(_hd.crossVectors(_hz, _down).normalize(), Math.min(left, cant)));
  return out.premultiply(_hw.invert());
}

/** How far off level the bar of a bail may lie in a fist before the forearm is turned for it (`levelBar`). */
export const HANG_LEVEL = 12 * DEG;
/** A forearm turned for the bail in its fist: what was written to its two bones, and what they were before. */
export interface Levelled { lower: Quaternion; hand: Quaternion; lowerWas: Quaternion; handWas: Quaternion }
const _la = new Vector3(), _ly = new Vector3(), _lc = new Vector3(), _lq = new Quaternion(), _lx = new Vector3(1, 0, 0);
/**
 * The hand that has a thing by its bail holds the bar level, as a hand does: a lantern held up is held palm down.
 * The forearm is turned about itself (its bone and the hand's, half each, as far as a forearm turns) until the
 * fist's own line is within `HANG_LEVEL` of level; the thing then hangs plumb from it (`hangPlumb`). Call it every
 * frame after the bones are posed and before `hangPlumb`, with what it returned the last time: `Flexoid` does, for
 * what it holds with `hangs`. `k`: 0..1, how far (a thing on its way into the hand). `undo` puts the bones back.
 */
export function levelBar(lower: Object3D, hand: Object3D, grip: Object3D, right: boolean, last: Levelled | null = null, k = 1): Levelled {
  // (a mixer writes a bone only when its value changes: what is still as this left it is put back first)
  undoLevel(lower, hand, last);
  const s = last ?? { lower: new Quaternion(), hand: new Quaternion(), lowerWas: new Quaternion(), handWas: new Quaternion() };
  s.lowerWas.copy(lower.quaternion), s.handWas.copy(hand.quaternion);
  grip.updateWorldMatrix(true, false);
  _la.setFromMatrixColumn(lower.matrixWorld, 0).normalize();
  _ly.setFromMatrixColumn(grip.matrixWorld, 1).normalize();
  // how high the bar's one end is over the other as the forearm turns: c + A cos(turn - at)
  const along = _ly.dot(_la), c = along * _la.y, p = _ly.y - c, q = _lc.crossVectors(_la, _ly).y, A = Math.hypot(p, q), at = Math.atan2(q, p), most = Math.sin(HANG_LEVEL);
  let turn = 0;
  if (Math.abs(_ly.y) > most && A > 1e-5) {
    const r = (Math.sign(_ly.y) * most - c) / A, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(r) <= 1) {
      const a = wrap(at + Math.acos(r)), b = wrap(at - Math.acos(r));
      turn = Math.abs(a) < Math.abs(b) ? a : b;
    } else turn = wrap(r > 1 ? at : at + Math.PI);
  }
  if (turn * k !== 0) {
    _lq.setFromAxisAngle(_lx, (turn * k) / 2);
    lower.quaternion.multiply(_lq);
    hand.quaternion.premultiply(_lq);
    clampForearm(right, lower.quaternion, hand.quaternion, true, 0);
  }
  s.lower.copy(lower.quaternion), s.hand.copy(hand.quaternion);
  return s;
}
/** The two bones of a forearm as they were before `levelBar` turned them, where nothing has posed them since. */
export function undoLevel(lower: Object3D, hand: Object3D, last: Levelled | null): void {
  if (last && lower.quaternion.equals(last.lower) && hand.quaternion.equals(last.hand)) lower.quaternion.copy(last.lowerWas), hand.quaternion.copy(last.handWas);
}

/**
 * Let a thing hang straight down from the grip point it is on: call it every frame after the bones are posed. `Flexoid`
 * does this for what it holds with `hangs`; this is for a game that plays a loaded file through its own mixer and has
 * hung a pail on `RightGrip` itself. With `at` and `spot`, for a thing that hangs from a bone it is borne on
 * (`ClipProp.borne` with `hangs`: a basket by its hoop over a forearm): its own point `spot` is kept at `at` on the bone.
 */
export function hangPlumb(object: Object3D, rest: Quaternion = _none, at?: readonly [number, number, number], spot?: readonly [number, number, number]): void {
  if (!object.parent) return;
  // (`rest` may be the caller's scratch: read before the thing's own turn is written)
  // (in a fist the handle stays in the fist; over a bone it hangs free)
  plumb(object.parent, rest, object.quaternion, at && spot ? Infinity : HANG_CANT);
  if (at && spot) object.position.set(...spot).applyQuaternion(object.quaternion).negate().add(_hz.set(...at));
}
