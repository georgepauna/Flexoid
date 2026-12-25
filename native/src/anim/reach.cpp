#include "reach.h"

#include "../core/math.h"
#include "../three/weakmap.h"
#include "limits.h"

namespace fx::anim {

thread_local Forced forced;

namespace {

/** Degrees in a radian, as these sums have always had it. */
constexpr double DEGREES = 57.29578;
/** How much the place an elbow hangs by itself counts against the side the clip has it on, in upper arm lengths: the clip's side wins once its elbow is a hand's breadth off the line from shoulder to wrist. */
constexpr double HINGE = 0.25;
/**
 * How far round the line from shoulder to wrist an elbow goes for the sake of the wrist, degrees from where it hangs:
 * in towards the body, and out (never up over that line: an elbow lifted over its own hand is a wing, and a wrist
 * bends before an arm does that). And the bend of the wrist at which it begins to, and at which it goes all the way:
 * a wrist is bent a good way before the whole arm moves for it. Where the forearm would have to lie on the far side
 * of the line to lie along the hand, opposite the middle of what the elbow has, it has two ways round and neither
 * does the wrist much good: it goes the less the nearer that is (within `fade` degrees of opposite, not at all at
 * it), so that it never flips from one end to the other.
 */
constexpr struct { double in = 30, out = 70, from = 25, full = 60, fade = 90; } SWIVEL;
/** The steps an elbow is tried in, round the line from shoulder to wrist, for a side of it the shoulder has: radians. */
constexpr double ROUND = PI / 24;
/** How far under the higher of its shoulder and its wrist an elbow is carried, in upper arm lengths. */
constexpr double WING = 0.25;
/** The far way round a shoulder, measured: how far the arm turns over each of its steps. */
constexpr int STEPS = 16;
/** Over how much of its height the trunk closes at either end, how far over the chest's own joint it ends (the root of the neck), and how thick an arm is at the wrist and a hand at the middle of its grip: reference metres. */
constexpr double CAP = 0.08, TOP = 0.25, WRIST = 0.035, PALM = 0.015;
/** How far round its shoulder a hand has to go, degrees, for its way to be an arc by the front and no longer the straight one: from where it begins to be, to where it is all of it. */
constexpr struct { double from = 90, full = 150; } FAR;
/** How far behind the middle of the trunk the line is that a hand goes out from, of the trunk's depth at the back. */
constexpr double SPINE = 0.5;

/** By upper arm: where its last solve had the elbow. */
WeakMap<Elbowed>& elbows() { static WeakMap<Elbowed> all; return all; }

/**
 * What the clip had made of a bone and what was made of it here. A mixer writes a bone only when the clip's value
 * changes, so on a clip that is paused or has ended the last reach would still be in the arm, and the next be laid on it.
 */
struct Kept { Quat clip, ours; };
WeakMap<Kept>& kept() { static WeakMap<Kept> all; return all; }
void clips(Object3D* bone) {
  const Kept* k = kept().find(bone);
  if (k && bone->quaternion == k->ours) bone->quaternion = k->clip;
}

std::array<Object3D*, 3> armOf(const Reacher& f, Hand hand) {
  return {f.getBone(sided(hand, LeftUpperArm)), f.getBone(sided(hand, LeftLowerArm)), f.getBone(sided(hand, LeftHand))};
}

/** `x`, no less than -1 and no more than 1. */
double cosine(double x) { return min(1, max(-1, x)); }
double share(double x) { return min(1, max(0, x)); }

/**
 * The trunk, which no part of the arm goes into: the ribs as the barrel a clip's arms are kept out of (`Poser::apart`),
 * from the hips to the shoulders, all the way round, and closing to nothing at either end.
 */
struct Trunk {
  /** Where the chest is in the scene, and the turn from the scene to it. */
  Vec3 ribs;
  Quat back;
  double kb = 1, wide = 0, thick = 0;

  struct Inside {
    /** How deep in it the point is; 0 outside. */
    double deep = 0;
    /** The point in the chest's frame. */
    Vec3 at;
    /** How wide and how deep the trunk is at its height: on the point's side, in front, at the back. */
    double wide = 0, side = 0, front = 0, back = 0;
  };
  /** Of a point of the arm, the arm being `r` thick there. */
  Inside inside(const Vec3& c, double r) const {
    Inside in;
    in.at = c.clone().sub(ribs).applyQuaternion(back);
    const double s = min(1, (in.at.y + 0.45 * kb) / (CAP * kb), (TOP * kb - in.at.y) / (CAP * kb));
    if (s <= 0) return in;
    const double round = sqrt(s * (2 - s));
    in.wide = (wide + r) * round, in.front = (thick + r) * round, in.back = (0.85 * thick + r) * round;
    in.side = in.at.z < 0 ? in.back : in.front;
    const double e = hyp(in.at.x / in.wide, in.at.z / in.side);
    if (e < 1) in.deep = (1 - e) * in.side;
    return in;
  }
};

/**
 * A hand that has far to go round its shoulder (from hanging to over the head, or behind it) goes by the front,
 * at arm's length, as an arm swings: not straight there, close past its own shoulder, where an arm has no room
 * to fold. Under a quarter turn the way is the straight one. `goal`: where that has it, `k` of the way from `G` to `target`.
 */
void byTheFront(Vec3& goal, const Vec3& S, const Vec3& G, const Vec3& target, const Quat& chest, const Quat& back, double side, double k) {
  Vec3 here = G.clone().sub(S), there = target.clone().sub(S);
  const double from = here.length(), to = there.length();
  if (!(from > 1e-4 && to > 1e-4)) return;
  here.divideScalar(from), there.divideScalar(to);
  const double aim = here.dot(there), wide = share((acos(cosine(aim)) * DEGREES - FAR.from) / (FAR.full - FAR.from));
  if (!(wide > 0)) return;
  // (the two ways and one between them, drawn the more to the front the wider they are apart; and to a place
  // behind the body up and out on the arm's own side: a hand goes over its own shoulder, not through its neck)
  const double behind = max(0, -there.clone().applyQuaternion(back).z);
  const Vec3 front = Vec3((0.4 + 0.8 * behind) * side, 0.1 + 1.2 * behind, 1 - 0.5 * behind).normalize().applyQuaternion(chest);
  const Vec3 mid = here.clone().add(there).multiplyScalar(0.5).addScaledVector(front, (1 - aim) / 2);
  const auto way = [&](double s) { return here.clone().multiplyScalar((1 - s) * (1 - s)).addScaledVector(mid, 2 * s * (1 - s)).addScaledVector(there, s * s).normalize(); };
  // gone along at an even pace, `k` of the turn it is: the middle of such a way is drawn close past the shoulder,
  // where a step between the two ends turns the arm several times as far as the same step near either of them,
  // and a hand let go from behind the head came down half a metre in a frame
  std::array<float, STEPS + 1> turned{};
  double all = 0;
  Vec3 was = way(0);
  for (int j = 1; j <= STEPS; j++) {
    const Vec3 now = way(double(j) / STEPS);
    const double angle = now.angleTo(was);
    turned[j] = float(angle), all += angle;
    was = now;
  }
  double left = k * all;
  int i = 1;
  while (i < STEPS && left > turned[i]) left -= turned[i++];
  Vec3 at = way((i - 1 + (turned[i] > 1e-6 ? min(1, left / turned[i]) : 0)) / STEPS);
  goal.lerp(at.multiplyScalar(from + (to - from) * k).add(S), wide * wide * (3 - 2 * wide));
}

/** An arm laid from shoulder to wrist: the turn of its upper arm in the scene, its elbow, and the ways its two bones run. */
struct Laid { Quat q; Vec3 elbow, upper, lower; };

}  // namespace

Opt<Elbowed> elbowOf(const Reacher& f, Hand hand) {
  const Elbowed* e = elbows().find(f.getBone(sided(hand, LeftUpperArm)));
  return e ? Opt<Elbowed>(*e) : std::nullopt;
}

void reachEnd(const Reacher& f, Hand hand) {
  for (Object3D* bone : armOf(f, hand)) {
    clips(bone);
    kept().erase(bone);
  }
}

void reachClear(const Reacher& f, Hand hand) {
  const auto arm = armOf(f, hand);
  for (Object3D* bone : arm) clips(bone);
  arm[0]->parent->updateWorldMatrix(true, false);
  arm[0]->updateWorldMatrix(false, true);
}

double reachTo(const Reacher& f, Hand hand, const Vec3& target, double weight, const ReachHow& how) {
  const auto arm = armOf(f, hand);
  const auto [upper, lower, wrist] = arm;
  Object3D* grip = f.grips[hand];
  for (Object3D* bone : arm) clips(bone);
  const std::array<Quat, 3> was{upper->quaternion, lower->quaternion, wrist->quaternion};
  upper->parent->updateWorldMatrix(true, false);
  upper->updateWorldMatrix(false, true);
  const Vec3 S = upper->getWorldPosition(), E = lower->getWorldPosition(), W = wrist->getWorldPosition();
  Vec3 G = grip->getWorldPosition();
  Quat handWas = wrist->getWorldQuaternion();
  const double k = min(max(weight, 0), 1);
  if (how.turn) {
    // the hand turned as asked: the grip point goes round the wrist with it
    G.sub(W).applyQuaternion(handWas.clone().invert());
    handWas.slerp(*how.turn, how.whole ? 1 : k);
    G.applyQuaternion(handWas).add(W);
  }
  if (how.wrist) G = W;
  Vec3 goal = G.clone().lerp(target, k);
  const bool held = limiting.on && k > 0, right = hand == Hand::R;
  Object3D* collar = upper->parent;
  const double side = right ? -1 : 1;
  const Quat chest = collar->parent->getWorldQuaternion(), back = chest.clone().invert();
  if (held && k < 1) byTheFront(goal, S, G, target, chest, back, side, k);
  // where the wrist has to be for the grip point to be there: the hand does not turn
  Vec3 w1 = goal.clone().sub(G).add(W);
  const Rig* rig = f.rig;
  Trunk trunk{.ribs = collar->parent->getWorldPosition(), .back = back, .kb = rig ? rig->params.height / 1.75 : 1};
  const double kb = trunk.kb;
  trunk.wide = (rig ? rig->dims.shX * 0.86 : 0.17) * kb;
  trunk.thick = (0.105 * (rig ? rig->params.chest : 1) + 0.03 * (rig ? rig->params.bust : 0)) * kb;
  if (held) {
    // the hand first, by the middle of its grip and by its wrist: a place inside the body is one it goes up to and no
    // further (what is given back says by how much it is short), and on the way to one on the far side of the body
    // it goes round. Each is let as deep as the clip has it there itself, the less the further the reach has the arm.
    Object3D* skull = f.getBone(Head);
    const double hs = (rig ? rig->dims.hs : 1.09) * kb;
    const Quat headTurn = skull->getWorldQuaternion();
    const Vec3 head = Vec3(0, 0.095 * hs, 0.018 * kb).applyQuaternion(headTurn).add(skull->getWorldPosition());
    const auto out = [&](Vec3& p, const Vec3& clip, double r) {
      const double mine = trunk.inside(clip, r).deep * (1 - k);
      const Trunk::Inside in = trunk.inside(p, r);
      if (in.deep > mine + 1e-5) {
        // out by the front and the sides, away from the spine, as a hand goes round its own body (what is right at
        // the back goes out by the back): to where that way leaves the trunk, whose front half is deeper than its back
        const double g = 1 - mine / in.side, A = in.wide * g, F = in.front * g, B = in.back * g;
        const Vec3& c = in.at;
        double dx = c.x, dz = c.z + SPINE * in.back;
        const double len = hyp(dx, dz);
        if (len < 1e-5) dx = 0, dz = 1;
        else dx /= len, dz /= len;
        const auto hit = [&](double D) {
          const double qa = (dx * dx) / (A * A) + (dz * dz) / (D * D), qb = 2 * ((c.x * dx) / (A * A) + (c.z * dz) / (D * D)), qc = (c.x * c.x) / (A * A) + (c.z * c.z) / (D * D) - 1;
          return (-qb + sqrt(max(0, qb * qb - 4 * qa * qc))) / (2 * qa);
        };
        double t = hit(c.z < 0 ? B : F);
        if (c.z < 0 && c.z + t * dz > 0) t = hit(F);
        p.add(Vec3(dx * t, 0, dz * t).applyQuaternion(chest));
      }
      // and the head, a ball about its middle
      const double ball = 0.115 * hs + r;
      Vec3 off = p.clone().sub(head);
      const double far = off.length(), least = ball - max(0, ball - clip.distanceTo(head)) * (1 - k);
      if (far < least - 1e-5) p = head.clone().add(far > 1e-4 ? off.multiplyScalar(least / far) : Vec3(0, 0, least).applyQuaternion(headTurn));
    };
    w1 = goal;
    out(w1, G, PALM * kb);
    w1.sub(G).add(W);
    out(w1, W, WRIST * kb);
  }
  const double a = S.distanceTo(E), b = E.distanceTo(W);
  Vec3 n = w1.clone().sub(S);
  // no nearer than an elbow folds (150 degrees)
  const double d = min(max(n.length(), sqrt(a * a + b * b - 2 * a * b * cos(PI / 6))), (a + b) * 0.999);
  n.normalize();
  // the elbow: on the side the clip has it, and where the clip's arm is all but straight (so that it has no side to
  // speak of) where an elbow hangs: down, a little out and back. Without that a straight arm sent to a nearer point folds any way at all.
  const Quat world = f.getBone(Chest)->getWorldQuaternion();
  // its side in the clip is its side of the clip's own line from shoulder to wrist, carried round to the new line
  const Vec3 e0 = E.clone().sub(S), v0 = W.clone().sub(S).normalize();
  Vec3 pole = e0.clone().addScaledVector(v0, -e0.dot(v0)).applyQuaternion(Quat().setFromUnitVectors(v0, n));
  Vec3 hang = Vec3(0.35 * side, -1, -0.3).normalize().applyQuaternion(world);
  hang.addScaledVector(n, -hang.dot(n));
  pole.addScaledVector(hang, HINGE * a);
  if (how.pole) pole.normalize().lerp(how.pole->clone().addScaledVector(n, -how.pole->dot(n)).normalize(), k);
  // (solved again for the same place with the turn the hand can have: the elbow where it was put for the turn asked)
  Opt<Vec3> last = how.pin;
  if (!last && how.again) if (const Elbowed* e = elbows().find(upper)) last = e->side;
  if (last) last->addScaledVector(n, -last->dot(n));
  const bool again = last && last->lengthSq() > 1e-6;
  if (again) pole = *last;
  if (pole.lengthSq() < 1e-8) pole.set(0, -1, 0).addScaledVector(n, n.y);
  if (pole.lengthSq() < 1e-8) pole.set(0, 0, -1);
  pole.normalize();
  const double x = (a * a - b * b + d * d) / (2 * d);
  if (how.turn && !how.pole && !again && k > 0 && hang.lengthSq() > 1e-6) {
    // the hand's own length in the scene, and the side of the line the elbow would be on for the forearm to lie along it
    const double r = sqrt(max(0, a * a - x * x));
    const Vec3 along = Vec3(side, 0, 0).applyQuaternion(handWas);
    Vec3 lies = along.clone().addScaledVector(n, -along.dot(n)).negate();
    const double off = lies.length();
    if (off > 0.12 && r > 1e-4) {
      lies.divideScalar(off);
      // how far the wrist is bent as the elbow is, and how far the elbow has to go round to straighten it
      const double bent = acos(cosine((d - x) / b * n.dot(along) - (r / b) * pole.dot(along))) * DEGREES;
      const double round = atan2(Vec3().crossVectors(pole, lies).dot(n), pole.dot(lies)) * DEGREES;
      // no further from where an elbow hangs than a shoulder takes it: `out` is the way that lifts it from the body's side
      hang.normalize();
      const double way = either(sign(Vec3().crossVectors(n, hang).dot(Vec3(side, 0.4, 0).applyQuaternion(world))), 1);
      const double now = atan2(Vec3().crossVectors(hang, pole).dot(n), hang.dot(pole)) * way * DEGREES;
      // where it would lie along the hand, taken the way round that is nearer the middle of what the elbow has
      const double lo = min(now, -SWIVEL.in), hi = max(now, SWIVEL.out), mid = (lo + hi) / 2;
      double ideal = now + round * way;
      ideal -= 360 * fx::round((ideal - mid) / 360);
      const double near = share((180 - abs(ideal - mid)) / SWIVEL.fade);
      const double much = near * near * (3 - 2 * near) * share((bent - SWIVEL.from) / (SWIVEL.full - SWIVEL.from)) * min(1, (off - 0.12) / 0.2) * k;
      const double to = now + (min(max(ideal, lo), hi) - now) * much;
      pole.applyAxisAngle(n, ((to - now) * way) / DEGREES);
    }
  }
  const double off = sqrt(max(0, a * a - x * x));
  w1 = S.clone().addScaledVector(n, d);
  // the upper arm in the scene with the elbow on a side of the line: the arm runs along its own x and the elbow folds
  // the forearm towards z, about y alone: a hinge
  const auto lay = [&](const Vec3& p) {
    Laid out;
    out.elbow = S.clone().addScaledVector(n, x).addScaledVector(p, off);
    out.upper = out.elbow.clone().sub(S).normalize();
    out.lower = w1.clone().sub(out.elbow).normalize();
    const Vec3 bx = out.upper.clone().multiplyScalar(side);
    Vec3 bz = out.lower.clone().addScaledVector(out.upper, -out.lower.dot(out.upper));
    if (bz.lengthSq() < 1e-10) bz = p.clone().negate();
    bz.normalize();
    const Vec3 by = Vec3().crossVectors(bz, bx).normalize();
    out.q.setFromRotationMatrix(Mat4().makeBasis(bx, by, bz));
    return out;
  };
  if (held && off > 1e-4 && !(how.pin && again)) {
    // a side of the line the shoulder has: where the elbow would be takes the upper arm further behind the body or
    // across it than it goes, or wrings it, the elbow goes round to the nearest side that does not. And an elbow is
    // not carried over both its shoulder and its hand (a wing): it comes down under the higher of them, where the
    // line leaves it a place there, unless its side was asked for
    const double top = how.pole ? INF : max(S.y, w1.y) - WING * a;
    // and neither the elbow nor the forearm is inside the trunk: a hand sent across the chest, close to it, has its
    // elbow out to the side and not back through the ribs
    const auto over = [&](double round) {
      const Laid at = lay(pole.clone().applyAxisAngle(n, round));
      const double o = shoulderOver(back.clone().multiply(at.q), right);
      const double into = trunk.inside(at.elbow, 0.02 * kb).deep + trunk.inside(at.elbow.clone().add(w1).multiplyScalar(0.5), 0.03 * kb).deep;
      return o + ((max(0, at.elbow.y - top) + into) / a) * DEGREES;
    };
    double least = over(0), best = 0;
    for (int i = 1; least > 0 && i <= 24; i++)
      for (const int way : {1, -1}) {
        const double round = way * i * ROUND, o = over(round);
        if (o < least) least = o, best = round;
        if (o > 0) continue;
        // (to the edge of it: where it only just does)
        double out = round - way * ROUND;
        for (int j = 0; j < 6; j++) (over((out + best) / 2) > 0 ? out : best) = (out + best) / 2;
        break;
      }
    if (!again) forced.most = max(forced.most, abs(best));
    if (best != 0) pole.applyAxisAngle(n, best);
  }
  elbows()[upper] = {.side = pole, .line = n};
  const Laid laid = lay(pole);
  upper->quaternion = upper->parent->getWorldQuaternion().invert().multiply(laid.q);
  // (and one that has no such side goes as far as a shoulder does: the hand is left short of the place)
  if (held) {
    Quat collarAs = collar->quaternion;
    clampShoulder(right, collarAs, upper->quaternion, 0);
  }
  const double flex = acos(min(max(laid.upper.dot(laid.lower), -1), 1));
  lower->quaternion.setFromAxisAngle(Vec3(0, 1, 0), -side * flex);
  upper->updateWorldMatrix(false, true);
  wrist->quaternion = lower->getWorldQuaternion().invert().multiply(handWas);
  wrist->updateWorldMatrix(false, true);
  for (int i = 0; i < 3; i++) kept()[arm[i]] = {.clip = was[i], .ours = arm[i]->quaternion};
  return (how.wrist ? wrist : grip)->getWorldPosition().distanceTo(goal);
}

}  // namespace fx::anim
