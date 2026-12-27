import { Matrix4, Quaternion, Vector3 } from 'three';
import { hyp } from '../core/math';
import type { Hand } from '../hold';
import { propSpots } from '../props';
import { handClear, handEnd, handTo } from './legs';
import { bodySpot, type BodySpot, mirrorSpot, type Touchable } from './touch';

type V3 = [number, number, number];
/** Where a thing is taken hold of, in its own space, metres, and which way the handle runs there. */
export interface Handle { at: V3; along: V3 }
/** A thing that several carry: its handles, which way is up in it, and whether it hangs from them (a pail by its bail) and stays plumb whoever holds it higher. */
export interface LoadOf { handles: Handle[]; up: V3; hangs?: boolean }

/** What there is of the library's own things to carry between several: the four ends of the stretcher's poles (behind right and left, ahead right and left), and the bail of a pail, for two. */
export function loadOf(prop: 'stretcher' | 'bucket'): LoadOf {
  if (prop === 'bucket') return { handles: [{ at: [0, -0.046, 0], along: [0, 1, 0] }, { at: [0, 0.046, 0], along: [0, 1, 0] }], up: [0, 0, -1], hangs: true };
  const s = propSpots('stretcher')!, along: V3 = [0, 1, 0];
  return { handles: [{ at: [0, 0, 0], along }, { at: s.other, along }, { at: s.front, along }, { at: s.frontLeft, along }], up: [0, 0, -1] };
}

/** A pole over a shoulder lies on the top of it, near the neck. */
const POLE: BodySpot = { on: 'armR', t: 0.03, round: 90, off: 0.03 };
interface Bearer { who: Touchable; hand: Hand; how: 'hand' | 'shoulder'; weight: number }

const G = new Vector3(), mid = new Vector3(), from = new Vector3(), v = new Vector3(), w = new Vector3(), X = new Vector3(), Y = new Vector3(), Z = new Vector3(), m = new Matrix4(), q = new Quaternion(), turn = new Quaternion();

/**
 * A thing between several who carry it: it is where their hands have it, all of them taken together, and then each hand goes to its own
 * handle. A tall one and a small one bear it aslant, one who goes ahead up a hill has it rise; however their steps go, nobody lets go.
 *
 *     const litter = new Load(loadOf('stretcher')).by(0, behind, 'R').by(1, behind, 'L').by(2, ahead, 'R').by(3, ahead, 'L');
 *     // each frame, once all who carry it have been updated and are where they stand
 *     litter.update(), stretcher.matrix.copy(litter.matrix);
 */
export class Load {
  /** From the thing's own space to the scene's. */
  readonly matrix = new Matrix4();
  private bearers = new Map<number, Bearer>();
  /** Its own axes as it is carried: x to the left of the way it goes, y up, z ahead. */
  private readonly rest = new Quaternion();
  constructor(readonly of: LoadOf) {
    // (up as it is told, ahead along the line from the first handles to the last, or along the first)
    const up = Y.fromArray(of.up).normalize(), hs = of.handles;
    Z.fromArray(hs[hs.length - 1].at).sub(v.fromArray(hs[0].at));
    if (of.hangs || Z.addScaledVector(up, -Z.dot(up)).lengthSq() < 0.01) Z.fromArray(hs[0].along);
    else if (hs.length > 2) Z.fromArray(hs[0].along);
    Z.addScaledVector(up, -Z.dot(up)).normalize(), X.crossVectors(up, Z);
    this.rest.setFromRotationMatrix(m.makeBasis(X, up, Z)).invert();
  }
  /** Somebody has a handle, by the number it has in `of.handles`: in a hand, or the pole on that shoulder with the hand on it; `weight` 0 to 1, how much it is theirs, which is how it is taken and let go. */
  by(handle: number, who: Touchable, hand: Hand, how: Bearer['how'] = 'hand', weight = 1): this {
    this.leave(handle), this.bearers.set(handle, { who, hand, how, weight });
    return this;
  }
  leave(handle: number): this {
    const b = this.bearers.get(handle);
    if (b) handEnd(b.who, b.hand), this.bearers.delete(handle);
    return this;
  }
  /** How far each hand is from its handle after the last `update`, metres. */
  readonly short = new Map<number, number>();
  update(): Matrix4 {
    const all = [...this.bearers].filter(([, b]) => b.weight > 0);
    this.short.clear();
    if (!all.length) return this.matrix;
    for (const who of new Set(all.map(([, b]) => b.who))) who.object.updateWorldMatrix(true, true);
    // where the clips have what each of them holds, and the same places of the thing, as it lies level and goes ahead
    const has = all.map(([i, b]) => {
      handClear(b.who, b.hand);
      const at = b.how === 'hand' ? b.who.grips[b.hand].getWorldPosition(new Vector3()) : bodySpot(b.who, b.hand === 'R' ? POLE : mirrorSpot(POLE, b.who.rig));
      const h = this.of.handles[i];
      return { at, own: v.fromArray(h.at).applyQuaternion(this.rest).clone(), weight: b.weight, ahead: w.set(0, 0, 1).transformDirection(b.who.object.matrixWorld).clone() };
    });
    let sum = 0;
    mid.set(0, 0, 0), from.set(0, 0, 0);
    for (const h of has) (sum += h.weight), mid.addScaledVector(h.at, h.weight), from.addScaledVector(h.own, h.weight);
    mid.multiplyScalar(1 / sum), from.multiplyScalar(1 / sum);
    // which way it goes: as the places lie about their middle; where they are all at one spot (one bail), as whoever has it goes
    let s = 0, c = 0;
    for (const h of has) {
      const ax = h.own.x - from.x, az = h.own.z - from.z, bx = h.at.x - mid.x, bz = h.at.z - mid.z;
      (c += h.weight * (ax * bx + az * bz)), (s += h.weight * (az * bx - ax * bz));
    }
    if (hyp(s, c) < 1e-4) for (const h of has) (s += h.weight * h.ahead.x), (c += h.weight * h.ahead.z);
    const yaw = Math.atan2(s, c), cy = Math.cos(yaw), sy = Math.sin(yaw);
    // and how it slopes, along and across: by least squares, and none in a direction nobody holds it along
    let zz = 0, zy = 0, xx = 0, xy = 0;
    if (!this.of.hangs) for (const h of has) {
      const x = h.own.x - from.x, z = h.own.z - from.z, y = h.at.y - mid.y - (h.own.y - from.y);
      (zz += h.weight * z * z), (zy += h.weight * z * y), (xx += h.weight * x * x), (xy += h.weight * x * y);
    }
    const along = zy / (zz + 1e-4), across = xy / (xx + 1e-4);
    Z.set(sy, along, cy).normalize(), X.set(cy, across, -sy), X.addScaledVector(Z, -X.dot(Z)).normalize(), Y.crossVectors(Z, X);
    q.setFromRotationMatrix(m.makeBasis(X, Y, Z));
    G.copy(mid).sub(from.applyQuaternion(q));
    this.matrix.compose(G, q.multiply(this.rest), v.set(1, 1, 1));
    for (const [i, b] of all) {
      const { at, along } = this.of.handles[i], wrist = b.who.getBone(b.hand === 'L' ? 'LeftHand' : 'RightHand');
      v.fromArray(at).applyMatrix4(this.matrix), w.fromArray(along).transformDirection(this.matrix);
      const grip = b.who.grips[b.hand];
      if (b.how === 'shoulder') {
        // (the hand on the pole, as far ahead of the shoulder as the clip has it)
        grip.getWorldPosition(G), v.addScaledVector(w, G.sub(v).dot(w));
      }
      // the fist along the handle, whichever way of the two is the nearer
      const line = X.set(0, 1, 0).applyQuaternion(grip.getWorldQuaternion(turn));
      if (line.dot(w) < 0) w.negate();
      turn.setFromUnitVectors(line, w).multiply(wrist.getWorldQuaternion(q));
      this.short.set(i, handTo(b.who, b.hand, G.copy(v), b.weight, { turn, firm: false }));
    }
    return this.matrix;
  }
}
