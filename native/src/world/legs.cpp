#include "legs.h"

#include "../anim/limits.h"
#include "../core/turn.h"
#include "../three/weakmap.h"

namespace fx::world {

using anim::ANKLE_TURN, anim::ankleTurn, anim::clampFoot, anim::eased, anim::HIP_STRAIGHT, anim::hipRoll, anim::limiting, anim::rangeOf, anim::sided, anim::STRAIGHT;

thread_local Stepped stepped;

namespace {

constexpr double DEG = 180 / PI;

/**
 * What the clip had made of a bone and what was made of it here. A mixer writes a bone only when the clip's value
 * changes, so on a clip that stands still the last frame's change would still be in the bone, and the next laid on it.
 */
template <class T> struct Made { T clip, ours; };
WeakMap<Made<Quat>>& turned() { static WeakMap<Made<Quat>> all; return all; }
WeakMap<Made<Vec3>>& moved() { static WeakMap<Made<Vec3>> all; return all; }

/** `x` between `lo` and `hi`, as `Math.min(Math.max(x, lo), hi)`. */
double held(double x, double lo, double hi) { return min(max(x, lo), hi); }

}  // namespace

void clipsOwn(Object3D* bone) {
  const Made<Quat>* q = turned().find(bone);
  const Made<Vec3>* p = moved().find(bone);
  if (q && bone->quaternion.equals(q->ours)) bone->quaternion = q->clip;
  if (p && bone->position.equals(p->ours)) bone->position = p->clip;
}
void madeOf(Object3D* bone, const Quat& was) { turned()[bone] = {was, bone->quaternion}; }
void madeOf(Object3D* bone, const Vec3& was) { moved()[bone] = {was, bone->position}; }
/** What the clip had made of a bone, also while something is laid over it here. */
static const Quat& clipOf(const Object3D* bone) {
  const Made<Quat>* q = turned().find(bone);
  return q && bone->quaternion.equals(q->ours) ? q->clip : bone->quaternion;
}
bool stillOurs(const Object3D* bone) {
  const Made<Quat>* q = turned().find(bone);
  const Made<Vec3>* p = moved().find(bone);
  return (q || p) && (!q || bone->quaternion.equals(q->ours)) && (!p || bone->position.equals(p->ours));
}
void forget(Object3D* bone) {
  clipsOwn(bone);
  turned().erase(bone);
  moved().erase(bone);
}

void turnBone(Object3D* bone, const Quat& by) {
  const Quat world = bone->getWorldQuaternion().premultiply(by);
  bone->quaternion = bone->parent->getWorldQuaternion().invert().multiply(world);
  bone->updateWorldMatrix(false, true);
}

std::array<Object3D*, 3> leg(const Legged& f, Side side) {
  return {f.getBone(sided(side, LeftUpperLeg)), f.getBone(sided(side, LeftLowerLeg)), f.getBone(sided(side, LeftFoot))};
}

void stepEnd(const Legged& f, Side side) {
  for (Object3D* bone : leg(f, side)) forget(bone);
}

double stepTo(const Legged& f, Side side, const Vec3& ankle, const Opt<Quat>& turn) {
  const auto bones = leg(f, side);
  Object3D *upper = bones[0], *lower = bones[1], *foot = bones[2];
  std::array<Quat, 3> was;
  for (int i = 0; i < 3; i++) clipsOwn(bones[i]), was[i] = bones[i]->quaternion;
  upper->updateWorldMatrix(false, true);
  const Vec3 H = upper->getWorldPosition(), K = lower->getWorldPosition();
  Vec3 A = foot->getWorldPosition();
  Quat footWas = foot->getWorldQuaternion();
  const double a = H.distanceTo(K), b = K.distanceTo(A);
  const double d = min(max(H.distanceTo(ankle), abs(a - b) + 0.02 * (a + b)), (a + b) * 0.999);
  // the knee: opened or closed about the axis it is bent on, to make the leg as long as the way to the point
  const Vec3 thigh = K.clone().sub(H).normalize(), shin = A.clone().sub(K).normalize();
  Vec3 axis = Vec3().crossVectors(thigh, shin);
  if (axis.lengthSq() < 1e-8) axis.set(1, 0, 0).applyQuaternion(upper->getWorldQuaternion());
  axis.normalize();
  const double bent = acos(held(thigh.dot(shin), -1, 1));
  const double want = PI - acos(held((a * a + b * b - d * d) / (2 * a * b), -1, 1));
  turnBone(lower, Quat().setFromAxisAngle(axis, want - bent));
  // and the whole leg swung at the hip until the ankle is on the line to it
  const Vec3 has = foot->getWorldPosition().sub(H).normalize(), to = ankle.clone().sub(H).normalize();
  turnBone(upper, Quat().setFromUnitVectors(has, to));
  if (turn) footWas.premultiply(*turn);
  const auto put = [&] { foot->quaternion = lower->getWorldQuaternion().invert().multiply(footWas); };
  put();
  stepped.shortBy = 0;
  if (limiting.on) {
    // (the ankle is left turned as the clip has it, where that is a turn an ankle makes)
    const double round = ankleTurn(foot->quaternion), over = round - held(ankleTurn(was[2]), -ANKLE_TURN, ANKLE_TURN);
    if (turn && abs(over) > 0.05) {
      // the hip first: the leg turned about the line from hip to ankle, which leaves the ankle where it is
      const bool right = side == Side::R;
      const anim::Range& hr = rangeOf("hip", "roll");
      const double r0 = hipRoll(upper->quaternion, right);
      const Vec3 line = foot->getWorldPosition().sub(H).normalize();
      const Quat kept = upper->quaternion;
      turnBone(upper, Quat().setFromAxisAngle(line, -over / DEG));
      const double r1 = hipRoll(upper->quaternion, right), most = held(r1, hr.min + 2, hr.max - 2);
      if (most != r1) {
        upper->quaternion = kept;
        turnBone(upper, Quat().setFromAxisAngle(line, (-over / DEG) * (abs(r1 - r0) > 1e-3 ? min(1, max(0, (most - r0) / (r1 - r0))) : 0)));
      }
      put();
    }
    // (a shin laid over further than its ankle bends takes the sole with it: down a steep slope at a run it does)
    Quat toes;
    if (clampFoot(foot->quaternion, toes, turn.has_value()) && turn) {
      foot->updateWorldMatrix(false, true);
      const Quat q = footWas.clone().multiply(foot->getWorldQuaternion().invert());
      stepped.shortBy = 2 * atan2(q.y, q.w);
      if (stepped.shortBy > PI) stepped.shortBy -= 2 * PI;
      else if (stepped.shortBy < -PI) stepped.shortBy += 2 * PI;
    }
  }
  foot->updateWorldMatrix(false, true);
  for (int i = 0; i < 3; i++) madeOf(bones[i], was[i]);
  return foot->getWorldPosition().distanceTo(ankle);
}

void shiftBone(Object3D* bone, const Vec3& by) {
  clipsOwn(bone);
  const Vec3 place = bone->position;
  bone->parent->updateWorldMatrix(true, false);
  bone->position = bone->parent->worldToLocal(bone->getWorldPosition().add(by));
  bone->updateWorldMatrix(false, true);
  madeOf(bone, place);
}

namespace {

/** A way of the body's in the scene: 0 its left, 1 its up, 2 its ahead. */
Vec3 way(const Framed& of, int column) {
  const auto& m = of.matrixWorld.elements;
  return Vec3(m[4 * column], m[4 * column + 1], m[4 * column + 2]).normalize();
}
Quat about(const Vec3& axis, double degrees) { return Quat().setFromAxisAngle(axis, (degrees * PI) / 180); }

/**
 * Two bones that make one joint between them (the waist and the chest, the neck and the head), one of them just
 * turned here over its clip: turned back until the two together are no further round than the joint goes
 * (`JOINT_LIMITS`). What is laid over a clip adds to what the clip already does, and it is the sum that a body has to
 * be able to do. `first`: it is the first of the two that was turned, and gives.
 */
void within(Object3D* a, Object3D* b, bool (*clamp)(Quat&, Quat&), bool first = false) {
  Quat qa = a->quaternion, qb = b->quaternion;
  if (!limiting.on || !clamp(qa, qb)) return;
  // (the clamp shares the turn between the two as it sees fit: here only the one that was turned moves)
  qa.multiply(qb);
  if (first) a->quaternion = qa.multiply(b->quaternion.clone().invert());
  else b->quaternion = a->quaternion.clone().invert().multiply(qa);
  (first ? a : b)->updateWorldMatrix(false, true);
}

}  // namespace

void leanTrunk(const Legged& f, const Framed& root, double back, double aside, double turn, const Framed& over) {
  Object3D* spine = f.getBone(Spine);
  clipsOwn(spine);
  if (back == 0 && aside == 0 && turn == 0) return forget(spine);
  const Vec3 right = way(root, 0), ahead = way(root, 2);
  const Quat trunk = spine->quaternion;
  Quat tilt = about(right, -back).premultiply(about(ahead, -aside));
  if (turn != 0) tilt.multiply(about(way(over, 1), turn));
  spine->parent->updateWorldMatrix(true, false);
  turnBone(spine, tilt);
  within(spine, f.getBone(Chest), anim::clampSpine, true);
  madeOf(spine, trunk);
}

void turnChest(const Legged& f, const Framed& root, double yaw, double aside, bool over) {
  Object3D* chest = f.getBone(Chest);
  if (!over) clipsOwn(chest);
  if (yaw == 0 && aside == 0) {
    if (!over) forget(chest);
    return;
  }
  const Vec3 up = way(root, 1), ahead = way(root, 2);
  const Quat was = clipOf(chest);
  const Quat tilt = about(up, yaw).premultiply(about(ahead, -aside));
  chest->parent->updateWorldMatrix(true, false);
  turnBone(chest, tilt);
  within(f.getBone(Spine), chest, anim::clampSpine);
  madeOf(chest, was);
}

void turnHead(const Legged& f, const Framed& root, double yaw, double down, double share) {
  Object3D *head = f.getBone(Head), *neck = f.getBone(Neck);
  clipsOwn(head), clipsOwn(neck);
  if (yaw == 0 && down == 0) return forget(head), forget(neck);
  const Vec3 up = way(root, 1), right = way(root, 0);
  Quat tilt = about(up, yaw).multiply(about(right, down));
  if (share > 0) {
    Quat part = about(up, share * yaw).multiply(about(right, share * down));
    const Quat was = neck->quaternion;
    neck->parent->updateWorldMatrix(true, false);
    turnBone(neck, part);
    madeOf(neck, was);
    tilt.multiply(part.invert());
  }
  const Quat was = head->quaternion;
  head->parent->updateWorldMatrix(true, false);
  turnBone(head, tilt);
  within(neck, head, anim::clampNeck);
  madeOf(head, was);
}

namespace {

/** What `handTo` made of a forearm and a hand after `reachTo` was done with them, and what `reachTo` had left. */
struct Fitted { Quat reach, ours; };
WeakMap<Fitted>& fitted() { static WeakMap<Fitted> all; return all; }
void unfit(Object3D* bone) {
  const Fitted* k = fitted().find(bone);
  if (k && bone->quaternion.equals(k->ours)) bone->quaternion = k->reach;
}
/**
 * A forearm and a hand that `reachTo` has laid, made into what an arm does: the hand is turned over by the forearm
 * (which `reachTo` leaves to the wrist alone), all of it, so that the wrist only bends, the hand staying as it is in
 * the scene; a bend that is more than a wrist takes easily (`WRIST_EASY`; with `firm`, more than it takes at all) is
 * taken off the hand. Gives true if the hand had to give.
 */
bool fit(bool right, Object3D* lower, Object3D* wrist, bool firm) {
  anim::forearmTakes(lower->quaternion, wrist->quaternion);
  bool gave = !firm && anim::easeWrist(right, wrist->quaternion);
  if (anim::wristStrain(right, lower->quaternion, wrist->quaternion) > 0 && anim::clampForearm(right, lower->quaternion, wrist->quaternion)) gave = true;
  lower->updateWorldMatrix(false, true);
  return gave;
}
/** What of it is for `reachTo`. */
anim::ReachHow reaching(const HandHow& how) {
  return {.turn = how.turn, .pole = how.pole, .wrist = how.wrist, .whole = how.whole, .again = how.again, .pin = how.pin};
}

/** The shoulder's own bones go with the arm (TURN_BONES), and the figure's `update`, which sees to it, has been. */
void shoulderToo(const Reacher& f, Hand hand) {
  const auto& [cap, half, arm] = TURN_BONES[static_cast<int>(hand)];
  Object3D *c = f.getBone(cap), *h = f.getBone(half);
  if (c && h) armTurn(f.getBone(arm)->quaternion, hand == Hand::R, c->quaternion, h->quaternion);
}
double reached(const Reacher& f, Hand hand, const Vec3& target, double weight, const anim::ReachHow& how) {
  const double left = anim::reachTo(f, hand, target, weight, how);
  shoulderToo(f, hand);
  return left;
}
}  // namespace

double handTo(const Reacher& f, Hand hand, const Vec3& target, double weight, const HandHow& how) {
  if (how.near && how.most) {
    HandHow free = how;
    free.near.reset(), free.most.reset();
    const double left = handTo(f, hand, target, weight, free);
    const Opt<anim::Elbowed> e = anim::elbowOf(f, hand);
    if (!e || weight <= 0) return left;
    Vec3 from = how.near->clone().addScaledVector(e->line, -how.near->dot(e->line));
    if (from.lengthSq() < 1e-6) return left;
    from.normalize();
    const double round = atan2(Vec3().crossVectors(from, e->side).dot(e->line), from.dot(e->side));
    // (the same side, to what a sum leaves over: the free solve stands, which a second one pinned to its own end would not give again)
    if (abs(round) <= *how.most + 1e-5) return left;
    free.pin = from.applyAxisAngle(e->line, sign(round) * *how.most);
    return handTo(f, hand, target, weight, free);
  }
  Object3D *lower = f.getBone(sided(hand, LeftLowerArm)), *wrist = f.getBone(sided(hand, LeftHand));
  unfit(lower), unfit(wrist);
  if (how.turn && !how.whole && limiting.on && weight > 0 && weight < 1) {
    anim::reachClear(f, hand);
    Quat clip = wrist->quaternion;
    // (how the hand is there, which is no frame of the way: not held to where the elbow is on the way)
    HandHow there = how;
    there.pin.reset();
    handTo(f, hand, target, 1, there);
    const Quat bent = wrist->quaternion;
    const Fitted k = *fitted().find(lower);
    const Quat over = k.reach.clone().invert().multiply(k.ours);
    unfit(lower), unfit(wrist), anim::reachClear(f, hand);
    reached(f, hand, target, weight, reaching(how));
    HandHow way = how;
    way.turn = lower->getWorldQuaternion().multiply(Quat().slerp(over, weight)).multiply(clip.slerp(bent, weight));
    way.whole = way.again = true;
    anim::reachClear(f, hand);
    return handTo(f, hand, target, weight, way);
  }
  double left = reached(f, hand, target, weight, reaching(how));
  if (!limiting.on || weight <= 0) return left;
  Quat reachedLower = lower->quaternion, reachedWrist = wrist->quaternion;
  Object3D* grip = f.grips[hand];
  for (int i = 0;; i++) {
    const Vec3 gripWas = grip->getWorldPosition();
    if (!fit(hand == Hand::R, lower, wrist, how.firm)) break;
    // (what the wrist cannot do of the turn takes the grip off the place: by little, once the arm has been solved for
    // the turn the hand can have, and what is left after a few goes at it is what the hand is short)
    const double off = how.wrist ? 0 : grip->getWorldPosition().distanceTo(gripWas);
    if (i && (off < 0.01 || i == 3)) {
      left += off;
      break;
    }
    // again, with the turn the hand can have: the grip goes round the wrist with it, and the arm after the grip
    anim::ReachHow anew = reaching(how);
    anew.turn = wrist->getWorldQuaternion(), anew.again = true;
    lower->quaternion = reachedLower, wrist->quaternion = reachedWrist;
    left = reached(f, hand, target, weight, anew);
    reachedLower = lower->quaternion, reachedWrist = wrist->quaternion;
  }
  fitted()[lower] = {reachedLower, lower->quaternion};
  fitted()[wrist] = {reachedWrist, wrist->quaternion};
  return left;
}

void handClear(const Reacher& f, Hand hand) {
  unfit(f.getBone(sided(hand, LeftLowerArm))), unfit(f.getBone(sided(hand, LeftHand)));
  anim::reachClear(f, hand);
  shoulderToo(f, hand);
}

void handEnd(const Reacher& f, Hand hand) {
  Object3D *lower = f.getBone(sided(hand, LeftLowerArm)), *wrist = f.getBone(sided(hand, LeftHand));
  for (Object3D* bone : {lower, wrist}) unfit(bone), fitted().erase(bone);
  anim::reachEnd(f, hand);
  shoulderToo(f, hand);
  // (and what `armWithin` made of it)
  for (Object3D* bone : {lower, wrist}) forget(bone);
}

void armWithin(const Legged& f, Hand hand) {
  Object3D *lower = f.getBone(sided(hand, LeftLowerArm)), *wrist = f.getBone(sided(hand, LeftHand));
  clipsOwn(lower), clipsOwn(wrist);
  if (!limiting.on) return;
  const Quat lowerWas = lower->quaternion, wristWas = wrist->quaternion;
  if (!anim::clampForearm(hand == Hand::R, lower->quaternion, wrist->quaternion)) return forget(lower), forget(wrist);
  madeOf(lower, lowerWas), madeOf(wrist, wristWas);
  lower->updateWorldMatrix(false, true);
}

namespace {
/** A right-hand bone seen as the left one, and back: the same joint, mirrored. */
Quat mirrored(const Quat& q) { return {q.x, -q.y, -q.z, q.w}; }
}  // namespace

bool clampHip(bool right, Quat& thigh, double knee) {
  const Vec3 DOWN(0, -1, 0);
  Quat t = right ? mirrored(thigh) : thigh;
  Quat tw(0, t.y, 0, t.w);
  if (tw.lengthSq() < 1e-12) tw.identity();
  else tw.normalize();
  if (tw.w < 0) tw.set(0, -tw.y, 0, -tw.w);
  const double roll = 2 * atan2(tw.y, tw.w) * DEG;
  Vec3 hd = DOWN.clone().applyQuaternion(t.multiply(tw.invert()));
  // (a knee near enough straight to be read as straight is taken for it)
  const anim::Range &fr = rangeOf("hip", "flex"), &outr = rangeOf("hip", "out"), &rr = rangeOf("hip", "roll");
  const double most = knee < STRAIGHT + 12 ? HIP_STRAIGHT : fr.max;
  double flex = atan2(hd.z, -hd.y) * DEG;
  // (past straight up it is the nearer end of the range it goes to)
  if (flex < (most + fr.min - 360) / 2) flex += 360;
  const double out = asin(min(1, max(-1, hd.x))) * DEG;
  const double f1 = eased(flex, fr.min, most), o1 = eased(out, outr.min, outr.max), r1 = eased(roll, rr.min, anim::rollMost(flex, knee));
  if (abs(f1 - flex) + abs(o1 - out) + abs(r1 - roll) < 1e-4) return false;
  hd.set(sin(o1 / DEG), -cos(o1 / DEG) * cos(f1 / DEG), cos(o1 / DEG) * sin(f1 / DEG));
  t.setFromUnitVectors(DOWN, hd).multiply(Quat().setFromAxisAngle(Vec3(0, 1, 0), r1 / DEG));
  thigh = right ? mirrored(t) : t;
  return true;
}

void legWithin(const Legged& f, Side side) {
  const auto bones = leg(f, side);
  Object3D *upper = bones[0], *lower = bones[1];
  clipsOwn(upper);
  if (!limiting.on) return;
  const Quat was = upper->quaternion;
  if (!clampHip(side == Side::R, upper->quaternion, 2 * atan2(lower->quaternion.x, lower->quaternion.w) * DEG)) return forget(upper);
  madeOf(upper, was);
  upper->updateWorldMatrix(false, true);
}

}  // namespace fx::world
