import { Bone, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type { Hand } from '../hold';
import type { BoneName } from '../core/bones';
import { clampShoulder, limiting, shoulderOver } from './limits';
import { hyp } from '../core/math';

/** What `reachTo` needs of a character: a `Flexoid` is one. */
export interface Reacher {
  getBone(name: BoneName): Bone;
  readonly grips: Record<Hand, Object3D>;
  /** The body the arm is on, where it is known: how wide and how deep its ribs are and how big its head, for the arm to keep out of. */
  readonly rig?: { dims: { shX: number; hs?: number }; params: { height: number; chest?: number; bust?: number } };
}

const S = new Vector3(), E = new Vector3(), W = new Vector3(), G = new Vector3(), goal = new Vector3();
const n = new Vector3(), pole = new Vector3(), e1 = new Vector3(), w1 = new Vector3(), u = new Vector3(), v = new Vector3();
const bx = new Vector3(), by = new Vector3(), bz = new Vector3(), Y = new Vector3(0, 1, 0), basis = new Matrix4();
/** How much the place an elbow hangs by itself counts against the side the clip has it on, in upper arm lengths: the clip's side wins once its elbow is a hand's breadth off the line from shoulder to wrist. */
const HINGE = 0.25;
/**
 * How far round the line from shoulder to wrist an elbow goes for the sake of the wrist, degrees from where it hangs:
 * in towards the body, and out (never up over that line: an elbow lifted over its own hand is a wing, and a wrist
 * bends before an arm does that). And the bend of the wrist at which it begins to, and at which it goes all the way:
 * a wrist is bent a good way before the whole arm moves for it. Where the forearm would have to lie on the far side
 * of the line to lie along the hand, opposite the middle of what the elbow has, it has two ways round and neither
 * does the wrist much good: it goes the less the nearer that is (within `fade` degrees of opposite, not at all at
 * it), so that it never flips from one end to the other.
 */
const SWIVEL = { in: 30, out: 70, from: 25, full: 60, fade: 90 };
/**
 * How far round the elbow has had to go, at most, from the side it would have been on, for the sake of what the arm
 * keeps to (the shoulder's range, out of the trunk, no wing): radians, of every solve since `most` was last set to 0.
 * An arm that is asked a long way round is on its way to a place no arm goes to easily (behind its own back, into
 * its own armpit): whoever sends a hand can ask first and not send it.
 */
export const forced = { most: 0 };
/** Where the last solve of an arm had its elbow: the side of the line from shoulder to wrist, and that line, in the scene. */
const elbowed = new WeakMap<Bone, { side: Vector3; line: Vector3 }>();
/** Where the last `reachTo` of an arm put its elbow: the side of the line from shoulder to wrist it is on, and that line, both in the scene. What a later solve is given as `pin` to keep it there. */
export const elbowOf = (f: Reacher, hand: Hand): { side: Vector3; line: Vector3 } | undefined => elbowed.get(f.getBone(hand === 'L' ? 'LeftUpperArm' : 'RightUpperArm'));
/** The steps an elbow is tried in, round the line from shoulder to wrist, for a side of it the shoulder has: radians. */
const ROUND = Math.PI / 24;
/** How far under the higher of its shoulder and its wrist an elbow is carried, in upper arm lengths. */
const WING = 0.25;
const hd = new Vector3(), pw = new Vector3(), hang = new Vector3(), cr = new Vector3(), pp = new Vector3();
/** The far way round a shoulder, measured: how far the arm turns over each of its steps. */
const wayA = new Vector3(), wayB = new Vector3(), STEPS = 16, turned = new Float32Array(STEPS + 1);
const chest = new Quaternion(), back = new Quaternion(), laid = new Quaternion(), collarAs = new Quaternion(), ribs = new Vector3();
/** Over how much of its height the trunk closes at either end, how far over the chest's own joint it ends (the root of the neck), and how thick an arm is at the wrist and a hand at the middle of its grip: reference metres. */
const CAP = 0.08, TOP = 0.25, WRIST = 0.035, PALM = 0.015;
/** How far round its shoulder a hand has to go, degrees, for its way to be an arc by the front and no longer the straight one: from where it begins to be, to where it is all of it. */
const FAR = { from: 90, full: 150 };
/** How far behind the middle of the trunk the line is that a hand goes out from, of the trunk's depth at the back. */
const SPINE = 0.5;
let ea = 0, eb = 0, ef = 0, ek = 0;
const from = [new Quaternion(), new Quaternion(), new Quaternion()];
const q = new Quaternion(), world = new Quaternion(), parent = new Quaternion(), handWas = new Quaternion();

/**
 * What the clip had made of a bone and what was made of it here. A mixer writes a bone only when the clip's value
 * changes, so on a clip that is paused or has ended the last reach would still be in the arm, and the next be laid on it.
 */
const kept = new WeakMap<Bone, { clip: Quaternion; ours: Quaternion }>();
function clips(bone: Bone): void {
  const k = kept.get(bone);
  if (k && bone.quaternion.equals(k.ours)) bone.quaternion.copy(k.clip);
}
function keep(bone: Bone, clip: Quaternion): void {
  const k = kept.get(bone) ?? { clip: new Quaternion(), ours: new Quaternion() };
  k.clip.copy(clip);
  k.ours.copy(bone.quaternion);
  kept.set(bone, k);
}
const arm = (f: Reacher, hand: Hand): [Bone, Bone, Bone] => {
  const side = hand === 'L' ? 'Left' : 'Right';
  return [f.getBone(`${side}UpperArm`), f.getBone(`${side}LowerArm`), f.getBone(`${side}Hand`)];
};

/** Gives an arm back to its clip, where the clip has not taken it back by itself: after the last `reachTo`. */
export function reachEnd(f: Reacher, hand: Hand): void {
  for (const bone of arm(f, hand)) {
    clips(bone);
    kept.delete(bone);
  }
}

/** The arm as its clip has it, for a look at where the clip alone puts the hand between one `reachTo` and the next (which goes on from there as ever). */
export function reachClear(f: Reacher, hand: Hand): void {
  const [upper, lower, wrist] = arm(f, hand);
  for (const bone of [upper, lower, wrist]) clips(bone);
  upper.parent!.updateWorldMatrix(true, false);
  upper.updateWorldMatrix(false, true);
}

/** Turns a bone in the scene's frame (`by`, which may be `q`), whatever its parents are doing. */
function turn(bone: Bone, by: Quaternion): void {
  bone.getWorldQuaternion(world).premultiply(by);
  bone.parent!.getWorldQuaternion(parent).invert();
  bone.quaternion.copy(parent.multiply(world));
  bone.updateWorldMatrix(false, true);
}

/**
 * Takes a hand to a point in the scene, over whatever the clip has made of the arm: call it after `update`, every
 * frame it should hold, and `reachEnd` after the last (and before measuring where the clip alone has the hand). It is
 * the grip point (the middle of the fist) that goes there, the elbow stays on the side the clip has it, and the hand
 * keeps the turn the clip gave it, so a palm held out stays held out. `weight` is how far of the way it goes (0: the
 * arm is left alone), which is how a reach is eased in and out. Past the arm's length the arm is straight toward the
 * point. Gives back how far the grip point still is from where it was sent.
 *
 * The arm is one a body has (`limits.ts`, unless `limiting` is off): the elbow folds no further than it folds, and
 * the upper arm goes no further behind the body or across it than a shoulder takes it, the elbow going round to a
 * side that spares it; and the elbow is carried under the higher of its shoulder and its hand, not winged out over
 * both (unless `pole` says where it is to be), nor inside the trunk. A point that asks more of the shoulder is one
 * the hand does not get to, and what is given back says by how much.
 *
 * `how` is for a hand laid on something: `turn` is the turn the hand is to have in the scene (reached by `weight` as
 * the place is; with `whole`, had as given whatever the weight), `pole` the side the elbow is to be on (a direction in the scene, off the line from shoulder to
 * wrist), and with `wrist` it is the wrist that goes to the point, not the grip.
 *
 * A hand that is to have a `turn` takes the whole arm with it: the elbow goes round the line from shoulder to wrist
 * (out, or in to the body: `SWIVEL`) until the forearm lies along the hand as nearly as it can, so that the
 * wrist is left as little to bend as the place allows. With no `pole` given, that is. `again`: the elbow on the side
 * this arm's last solve put it, for a second solve of the same reach with the turn the hand turned out to have (one
 * that chose its side again from that turn would not agree with the first, and the elbow would wander). `pin`: the
 * side the elbow is on, whatever else (a direction in the scene, off the line from shoulder to wrist): for whoever
 * solves an arm frame after frame and lets the elbow swing to a new side over some frames where the place asks it far
 * round at a stroke (`handTo` with `near` and `most`). The shoulder is still held to its range, and the hand left short.
 */
export function reachTo(f: Reacher, hand: Hand, target: Vector3, weight = 1, how?: { turn?: Quaternion; pole?: Vector3; wrist?: boolean; whole?: boolean; again?: boolean; pin?: Vector3 }): number {
  const [upper, lower, wrist] = arm(f, hand), grip = f.grips[hand];
  for (const bone of [upper, lower, wrist]) clips(bone);
  const was = [upper, lower, wrist].map((bone, i) => from[i].copy(bone.quaternion));
  upper.parent!.updateWorldMatrix(true, false);
  upper.updateWorldMatrix(false, true);
  upper.getWorldPosition(S);
  lower.getWorldPosition(E);
  wrist.getWorldPosition(W);
  grip.getWorldPosition(G);
  wrist.getWorldQuaternion(handWas);
  const k = Math.min(Math.max(weight, 0), 1);
  if (how?.turn) {
    // the hand turned as asked: the grip point goes round the wrist with it
    G.sub(W).applyQuaternion(q.copy(handWas).invert()).applyQuaternion(handWas.slerp(how.turn, how.whole ? 1 : k)).add(W);
  }
  if (how?.wrist) G.copy(W);
  goal.copy(G).lerp(target, k);
  const held = limiting.on && k > 0, collar = upper.parent as Bone, side = hand === 'L' ? 1 : -1;
  collar.parent!.getWorldQuaternion(chest);
  collar.parent!.getWorldPosition(ribs);
  back.copy(chest).invert();
  if (held && k < 1) {
    // a hand that has far to go round its shoulder (from hanging to over the head, or behind it) goes by the front,
    // at arm's length, as an arm swings: not straight there, close past its own shoulder, where an arm has no room
    // to fold. Under a quarter turn the way is the straight one.
    const from = pw.copy(G).sub(S).length(), to = hd.copy(target).sub(S).length();
    if (from > 1e-4 && to > 1e-4) {
      const cos = pw.divideScalar(from).dot(hd.divideScalar(to)), wide = Math.min(1, Math.max(0, (Math.acos(Math.min(1, Math.max(-1, cos))) * 57.29578 - FAR.from) / (FAR.full - FAR.from)));
      if (wide > 0) {
        // (the two ways and one between them, drawn the more to the front the wider they are apart; and to a place
        // behind the body up and out on the arm's own side: a hand goes over its own shoulder, not through its neck)
        const behind = Math.max(0, -cr.copy(hd).applyQuaternion(back).z);
        cr.copy(pw).add(hd).multiplyScalar(0.5).addScaledVector(pp.set((0.4 + 0.8 * behind) * side, 0.1 + 1.2 * behind, 1 - 0.5 * behind).normalize().applyQuaternion(chest), (1 - cos) / 2);
        const way = (s: number, out: Vector3): Vector3 => out.copy(pw).multiplyScalar((1 - s) * (1 - s)).addScaledVector(cr, 2 * s * (1 - s)).addScaledVector(hd, s * s).normalize();
        // gone along at an even pace, `k` of the turn it is: the middle of such a way is drawn close past the shoulder,
        // where a step between the two ends turns the arm several times as far as the same step near either of them,
        // and a hand let go from behind the head came down half a metre in a frame
        let all = 0, i = 1;
        way(0, wayA);
        for (let j = 1; j <= STEPS; j++) (all += turned[j] = way(j / STEPS, wayB).angleTo(wayA)), wayA.copy(wayB);
        let left = k * all;
        while (i < STEPS && left > turned[i]) left -= turned[i++];
        way((i - 1 + (turned[i] > 1e-6 ? Math.min(1, left / turned[i]) : 0)) / STEPS, wayA);
        goal.lerp(wayA.multiplyScalar(from + (to - from) * k).add(S), wide * wide * (3 - 2 * wide));
      }
    }
  }
  // where the wrist has to be for the grip point to be there: the hand does not turn
  w1.copy(goal).sub(G).add(W);
  // the trunk, which no part of the arm goes into: the ribs as the barrel a clip's arms are kept out of (`Poser.apart`),
  // from the hips to the shoulders, all the way round, and closing to nothing at either end
  const rig = f.rig, kb = rig ? rig.params.height / 1.75 : 1, wide = (rig ? rig.dims.shX * 0.86 : 0.17) * kb, thick = (0.105 * (rig?.params.chest ?? 1) + 0.03 * (rig?.params.bust ?? 0)) * kb;
  /** How deep in the trunk a point of the arm is, the arm being `r` thick there. Leaves the point in the chest's frame in `cr`, and how wide and how deep (on the point's side `eb`, in front `ef`, at the back `ek`) the trunk is at its height. */
  const inside = (c: Vector3, r: number): number => {
    cr.copy(c).sub(ribs).applyQuaternion(back);
    const s = Math.min(1, (cr.y + 0.45 * kb) / (CAP * kb), (TOP * kb - cr.y) / (CAP * kb));
    if (s <= 0) return (ea = eb = ef = ek = 0);
    const round = Math.sqrt(s * (2 - s));
    (ea = (wide + r) * round), (ef = (thick + r) * round), (ek = (0.85 * thick + r) * round), (eb = cr.z < 0 ? ek : ef);
    const e = hyp(cr.x / ea, cr.z / eb);
    return e < 1 ? (1 - e) * eb : 0;
  };
  if (held) {
    // the hand first, by the middle of its grip and by its wrist: a place inside the body is one it goes up to and no
    // further (what is given back says by how much it is short), and on the way to one on the far side of the body
    // it goes round. Each is let as deep as the clip has it there itself, the less the further the reach has the arm.
    const skull = f.getBone('Head'), hs = (rig?.dims.hs ?? 1.09) * kb;
    hd.set(0, 0.095 * hs, 0.018 * kb).applyQuaternion(skull.getWorldQuaternion(q)).add(skull.getWorldPosition(pw));
    const out = (p: Vector3, clip: Vector3, r: number): void => {
      const mine = inside(clip, r) * (1 - k), deep = inside(p, r);
      if (deep > mine + 1e-5) {
        // out by the front and the sides, away from the spine, as a hand goes round its own body (what is right at
        // the back goes out by the back): to where that way leaves the trunk, whose front half is deeper than its back
        const g = 1 - mine / eb, A = ea * g, F = ef * g, B = ek * g;
        let dx = cr.x, dz = cr.z + SPINE * ek;
        const len = hyp(dx, dz);
        if (len < 1e-5) (dx = 0), (dz = 1);
        else (dx /= len), (dz /= len);
        const hit = (D: number): number => {
          const qa = (dx * dx) / (A * A) + (dz * dz) / (D * D), qb = 2 * ((cr.x * dx) / (A * A) + (cr.z * dz) / (D * D)), qc = (cr.x * cr.x) / (A * A) + (cr.z * cr.z) / (D * D) - 1;
          return (-qb + Math.sqrt(Math.max(0, qb * qb - 4 * qa * qc))) / (2 * qa);
        };
        let t = hit(cr.z < 0 ? B : F);
        if (cr.z < 0 && cr.z + t * dz > 0) t = hit(F);
        p.add(cr.set(dx * t, 0, dz * t).applyQuaternion(chest));
      }
      // and the head, a ball about its middle
      const ball = 0.115 * hs + r, far = cr.copy(p).sub(hd).length(), least = ball - Math.max(0, ball - clip.distanceTo(hd)) * (1 - k);
      if (far < least - 1e-5) p.copy(hd).add(far > 1e-4 ? cr.multiplyScalar(least / far) : cr.set(0, 0, least).applyQuaternion(q));
    };
    out(w1.copy(goal), G, PALM * kb);
    out(w1.sub(G).add(W), W, WRIST * kb);
  }
  const a = S.distanceTo(E), b = E.distanceTo(W);
  n.copy(w1).sub(S);
  // no nearer than an elbow folds (150 degrees)
  const d = Math.min(Math.max(n.length(), Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(Math.PI / 6))), (a + b) * 0.999);
  n.normalize();
  // the elbow: on the side the clip has it, and where the clip's arm is all but straight (so that it has no side to
  // speak of) where an elbow hangs: down, a little out and back. Without that a straight arm sent to a nearer point folds any way at all.
  f.getBone('Chest').getWorldQuaternion(world);
  // its side in the clip is its side of the clip's own line from shoulder to wrist, carried round to the new line
  e1.copy(E).sub(S);
  v.copy(W).sub(S).normalize();
  pole.copy(e1).addScaledVector(v, -e1.dot(v)).applyQuaternion(q.setFromUnitVectors(v, n));
  u.set(0.35 * side, -1, -0.3).normalize().applyQuaternion(world);
  pole.addScaledVector(u.addScaledVector(n, -u.dot(n)), HINGE * a);
  hang.copy(u);
  if (how?.pole) pole.normalize().lerp(u.copy(how.pole).addScaledVector(n, -how.pole.dot(n)).normalize(), k);
  // (solved again for the same place with the turn the hand can have: the elbow where it was put for the turn asked)
  const last = how?.pin ?? (how?.again ? elbowed.get(upper)?.side : undefined), again = !!last && pp.copy(last).addScaledVector(n, -last.dot(n)).lengthSq() > 1e-6;
  if (again) pole.copy(pp);
  if (pole.lengthSq() < 1e-8) pole.set(0, -1, 0).addScaledVector(n, n.y);
  if (pole.lengthSq() < 1e-8) pole.set(0, 0, -1);
  pole.normalize();
  const x = (a * a - b * b + d * d) / (2 * d);
  if (how?.turn && !how.pole && !again && k > 0 && hang.lengthSq() > 1e-6) {
    // the hand's own length in the scene, and the side of the line the elbow would be on for the forearm to lie along it
    const r = Math.sqrt(Math.max(0, a * a - x * x));
    hd.set(side, 0, 0).applyQuaternion(handWas);
    pw.copy(hd).addScaledVector(n, -hd.dot(n)).negate();
    const off = pw.length();
    if (off > 0.12 && r > 1e-4) {
      pw.divideScalar(off);
      // how far the wrist is bent as the elbow is, and how far the elbow has to go round to straighten it
      const bent = Math.acos(Math.min(1, Math.max(-1, (d - x) / b * n.dot(hd) - (r / b) * pole.dot(hd)))) * 57.29578;
      const round = Math.atan2(cr.crossVectors(pole, pw).dot(n), pole.dot(pw)) * 57.29578;
      // no further from where an elbow hangs than a shoulder takes it: `out` is the way that lifts it from the body's side
      hang.normalize();
      const sign = Math.sign(cr.crossVectors(n, hang).dot(u.set(side, 0.4, 0).applyQuaternion(world))) || 1;
      const now = Math.atan2(cr.crossVectors(hang, pole).dot(n), hang.dot(pole)) * sign * 57.29578;
      // where it would lie along the hand, taken the way round that is nearer the middle of what the elbow has
      const lo = Math.min(now, -SWIVEL.in), hi = Math.max(now, SWIVEL.out), mid = (lo + hi) / 2;
      let ideal = now + round * sign;
      ideal -= 360 * Math.round((ideal - mid) / 360);
      const near = Math.min(1, Math.max(0, (180 - Math.abs(ideal - mid)) / SWIVEL.fade));
      const much = near * near * (3 - 2 * near) * Math.min(1, Math.max(0, (bent - SWIVEL.from) / (SWIVEL.full - SWIVEL.from))) * Math.min(1, (off - 0.12) / 0.2) * k;
      const to = now + (Math.min(Math.max(ideal, lo), hi) - now) * much;
      pole.applyAxisAngle(n, ((to - now) * sign) / 57.29578);
    }
  }
  const off = Math.sqrt(Math.max(0, a * a - x * x));
  w1.copy(S).addScaledVector(n, d);
  // the upper arm in the scene with the elbow on a side of the line: the arm runs along its own x and the elbow folds
  // the forearm towards z, about y alone: a hinge
  const lay = (p: Vector3): Quaternion => {
    e1.copy(S).addScaledVector(n, x).addScaledVector(p, off);
    u.copy(e1).sub(S).normalize();
    v.copy(w1).sub(e1).normalize();
    bx.copy(u).multiplyScalar(side);
    bz.copy(v).addScaledVector(u, -v.dot(u));
    if (bz.lengthSq() < 1e-10) bz.copy(p).negate();
    bz.normalize();
    by.crossVectors(bz, bx).normalize();
    return laid.setFromRotationMatrix(basis.makeBasis(bx, by, bz));
  };
  if (held && off > 1e-4 && !(how?.pin && again)) {
    // a side of the line the shoulder has: where the elbow would be takes the upper arm further behind the body or
    // across it than it goes, or wrings it, the elbow goes round to the nearest side that does not. And an elbow is
    // not carried over both its shoulder and its hand (a wing): it comes down under the higher of them, where the
    // line leaves it a place there, unless its side was asked for
    const top = how?.pole ? Infinity : Math.max(S.y, w1.y) - WING * a;
    // and neither the elbow nor the forearm is inside the trunk: a hand sent across the chest, close to it, has its
    // elbow out to the side and not back through the ribs
    const over = (round: number) => {
      const o = shoulderOver(q.copy(back).multiply(lay(pp.copy(pole).applyAxisAngle(n, round))), hand === 'R');
      const into = inside(e1, 0.02 * kb) + inside(hd.copy(e1).add(w1).multiplyScalar(0.5), 0.03 * kb);
      return o + ((Math.max(0, e1.y - top) + into) / a) * 57.29578;
    };
    let least = over(0), best = 0;
    for (let i = 1; least > 0 && i <= 24; i++)
      for (const way of [1, -1]) {
        const round = way * i * ROUND, o = over(round);
        if (o < least) (least = o), (best = round);
        if (o > 0) continue;
        // (to the edge of it: where it only just does)
        let out = round - way * ROUND;
        for (let j = 0; j < 6; j++) over((out + best) / 2) > 0 ? (out = (out + best) / 2) : (best = (out + best) / 2);
        break;
      }
    if (!again) forced.most = Math.max(forced.most, Math.abs(best));
    if (best) pole.applyAxisAngle(n, best);
  }
  const where = elbowed.get(upper) ?? elbowed.set(upper, { side: new Vector3(), line: new Vector3() }).get(upper)!;
  where.side.copy(pole), where.line.copy(n);
  upper.parent!.getWorldQuaternion(parent).invert();
  upper.quaternion.copy(parent.multiply(lay(pole)));
  // (and one that has no such side goes as far as a shoulder does: the hand is left short of the place)
  if (held) clampShoulder(hand === 'R', collarAs.copy(collar.quaternion), upper.quaternion, 0);
  const flex = Math.acos(Math.min(Math.max(u.dot(v), -1), 1));
  lower.quaternion.setFromAxisAngle(Y, -side * flex);
  upper.updateWorldMatrix(false, true);
  lower.getWorldQuaternion(parent).invert();
  wrist.quaternion.copy(parent.multiply(handWas));
  wrist.updateWorldMatrix(false, true);
  [upper, lower, wrist].forEach((bone, i) => keep(bone, was[i]));
  return (how?.wrist ? wrist : grip).getWorldPosition(G).distanceTo(goal);
}
