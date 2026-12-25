#include "carry.h"

#include "../Flexoid.h"
#include "../core/math.h"
#include "../hold.h"
#include "legs.h"

namespace fx::world {

namespace {

const Vec3 UP(0, 1, 0);
double ease(double k) { return k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k); }
double yawOf(const Quat& o) { return atan2(2 * (o.w * o.y + o.x * o.z), 1 - 2 * (o.y * o.y + o.x * o.x)); }
/** How far ahead of the feet the near side of a thing is when it is taken in the arms (the knees of the squat come that far), and in one hand; metres at 1.75 m. */
constexpr double AHEAD = 0.43, AHEAD_HAND = 0.3;
/** Half the thickness of an upper arm and a forearm, and how far the wrist is off a face the palm lies on; metres at 1.75 m. */
constexpr double UPPER = 0.045, FORE = 0.036, PALM = 0.03;
/** The moment of `Lift` at which the thing leaves the floor, and of `PickUp` at which the hand closes on it. */
constexpr double LIFTS = 0.62, PICKS = 0.9;

/** How deep a ball is in a box of half sizes `half` about the origin, `at` in the box's own frame: over 0 it is inside. */
double into(const Vec3& at, double r, const Vec3& half) {
  const double dx = abs(at.x) - half.x, dy = abs(at.y) - half.y, dz = abs(at.z) - half.z;
  const double out = hyp(max(dx, 0), max(dy, 0), max(dz, 0));
  return r - (out > 0 ? out : max(dx, dy, dz));
}
/**
 * The deepest a limb gets into it: a capsule from `a` to `b`, both in the box's frame. `c` is the point that goes along
 * it, and is left at its end: whoever has it start from `c` itself finds that moved (see `Carrier::pose`).
 */
double limbInto(Vec3& c, const Vec3& a, const Vec3& b, double r, const Vec3& half) {
  double deep = -1;
  for (int i = 0; i <= 6; i++) deep = max(deep, into(c.copy(a).lerp(b, i / 6.0), r, half));
  return deep;
}

/** Which way a body's own object faces, level, and which way its left is. */
Vec3 aheadOf(const Object3D& root) { const auto& m = root.matrixWorld.elements; return Vec3(m[8], 0, m[10]).normalize(); }

}  // namespace

Carrier::Carrier(Flexoid& f, Play play) : f(f), play(play ? std::move(play) : playOf(f)) {}

double Carrier::stride() const { return thing && way != CarryWay::hand ? 1 - 0.4 * load : 1 - 0.15 * load; }
double Carrier::pace() const { return !thing ? 9 : way == CarryWay::hand ? 2.2 - 1.2 * load : 1.5 - 0.8 * load; }

Carrier::Stand Carrier::stand(const Carryable& what, const Vec3& from, double height) {
  const double K = height / 1.75, to = atan2(what.at.x - from.x, what.at.z - from.z);
  const int k = toInt(round((to - what.yaw) / (PI / 2)));
  const double deep = k & 1 ? what.size.x : what.size.z;
  const double yaw = what.yaw + (k * PI) / 2;
  const double off = deep / 2 + (carryWay(what, height).way == CarryWay::hand ? AHEAD_HAND : AHEAD) * K;
  return {{what.at.x - sin(yaw) * off, from.y, what.at.z - cos(yaw) * off}, yaw};
}

CarryWay Carrier::take(std::shared_ptr<Object3D> object, const Carryable& taken) {
  const CarryLoad by = carryWay(taken, f.rig.params.height);
  way = by.way;
  load = by.load;
  what = taken;
  thing = std::move(object);
  stage = Stage::up;
  busy = true;
  held = false;
  floor = thing->getWorldPosition();
  turn = thing->getWorldQuaternion();
  Object3D& root = *f.object;
  root.updateWorldMatrix(true, false);
  const auto& m = root.matrixWorld.elements;
  const int k = toInt(round((yawOf(turn) - atan2(m[8], m[10])) / (PI / 2)));
  quarter = (k * PI) / 2;
  size = what.size;
  if (k & 1) size.set(what.size.z, what.size.y, what.size.x);
  elbow = along = {};
  const Dims& D = f.rig.dims;
  const double K = f.rig.K;
  under = by.way != CarryWay::hand && size.x / 2 + (PALM + FORE + 0.02) * K > (D.shX + 0.85 * (D.elbowX - D.shX)) * K;
  action = play(by.way == CarryWay::hand ? "PickUp" : "Lift", {.fade = 0.2});
  return by.way;
}

void Carrier::put() {
  if (!thing || busy) return;
  stage = Stage::down;
  busy = true;
  if (way == CarryWay::hand) {
    action = play("PickUp", {.fade = 0.2});
  } else {
    f.letGo({{.fade = 0.15}});
    spot();
    action = play("Lift", {.fade = 0.15, .speed = -1});
    action->time = action->getClip()->duration;
  }
}

std::shared_ptr<Object3D> Carrier::drop() {
  const std::shared_ptr<Object3D> had = thing;
  if (way != CarryWay::hand) f.letGo({{.fade = 0.1}});
  else if (held) f.release(Hand::R);
  clear();
  return had;
}
void Carrier::clear() {
  thing.reset();
  way.reset();
  load = 0;
  held = busy = false;
  stage = Stage::held;
  handEnd(f, Hand::L);
  handEnd(f, Hand::R);
  leanTrunk(f, f.object, 0, 0);
}

bool Carrier::update(double) {
  if (!thing || !action || stage == Stage::held) return false;
  const double t = action->time, d = action->getClip()->duration;
  if (stage == Stage::up) {
    if (way == CarryWay::hand) {
      if (!held && t >= PICKS) f.hold(fist.get(), Hand::R), held = true;
      if (t >= d - 1e-3) stage = Stage::held, busy = false, play("Idle", {.fade = 0.2});
    } else if (t >= d - 1e-3) {
      // the arms go on holding it over whatever the legs do next
      stage = Stage::held;
      busy = false;
      f.gesture("Carry", {{.fade = 0, .part = "both"}});
      play("Idle", {.fade = 0.2});
    }
    return false;
  }
  // down: the same moves the other way; the thing is on the floor again where the hands leave it
  if (way == CarryWay::hand) {
    if (held && t >= PICKS) {
      f.release(Hand::R);
      held = false;
      settle(*thing);
    }
    if (t < d - 1e-3) return false;
  } else if (t > 1e-3) return false;
  play("Idle", {.fade = 0.2});
  clear();
  return true;
}
/** Where a thing put down ends: on the floor ahead of the feet, turned as the body is. */
void Carrier::settle(Object3D& thing) {
  spot();
  thing.position = floor;
  thing.quaternion = turn;
}
void Carrier::spot() {
  Object3D& root = *f.object;
  root.updateWorldMatrix(true, false);
  const Vec3 fwd = aheadOf(root);
  floor = root.getWorldPosition().addScaledVector(fwd, (way == CarryWay::hand ? AHEAD_HAND : AHEAD) * f.rig.K + size.z / 2);
  floor.y += size.y / 2;
  turn.setFromAxisAngle(UP, atan2(fwd.x, fwd.z) + quarter);
}

void Carrier::pose() {
  Object3D& root = *f.object;
  if (!thing) {
    if (lean || aside || leant) root.updateWorldMatrix(true, false), leanTrunk(f, root, lean, aside);
    leant = lean || aside;
    return;
  }
  const double K = f.rig.K;
  root.updateWorldMatrix(true, false);
  const Vec3 fwd = aheadOf(root);
  const Quat facing = Quat().setFromAxisAngle(UP, atan2(fwd.x, fwd.z) + quarter);
  const double t = action && stage != Stage::held ? action->time : 9;
  if (way == CarryWay::hand) {
    // a weight in one hand pulls that shoulder down: the trunk leans the other way
    leanTrunk(f, root, lean, aside + (held ? 2 + 7 * load : 0));
    const double top = what.size.y / 2 + (what.handle ? 0.08 * K : 0);
    // the hand to its top while it is on the floor; then it hangs under the hand, and no lower than the floor
    if (!held) {
      f.getBone(Hips)->updateWorldMatrix(true, true);
      if (stage != Stage::held) handTo(f, Hand::R, floor.clone().setY(floor.y + top), ease((t - 0.3) / 0.4) * (1 - ease((t - 1.0) / 0.3)));
      return;
    }
    Vec3 P = f.grips[Hand::R]->getWorldPosition();
    P.y -= top;
    P.y = max(P.y, root.getWorldPosition().y + what.size.y / 2);
    thing->position = P;
    thing->quaternion = facing;
    return;
  }
  // how far it is off the floor and into the arms: by the clip that lifts it, forwards or backwards. It comes up
  // before it comes in: the knees are still under where it will be held
  const bool still = stage == Stage::held;
  const double up = still ? 1 : ease((t - LIFTS) / 0.7), in = still ? 1 : ease((t - LIFTS - 0.3) / 0.4);
  // the hands come to its sides from outside it, and close on it
  const double on = still ? 1 : ease((t - 0.06) / 0.22), wide = still ? 0 : (1 - ease((t - 0.3) / 0.28)) * 0.09 * K;
  leanTrunk(f, root, (3 + 12 * load) * up + lean, 0);
  f.getBone(Hips)->updateWorldMatrix(true, true);
  // against the belly, its bottom at the hips; a thing that is hugged sits higher, against the chest, and no lower than the thighs let it
  const bool hug = way == CarryWay::hug;
  const BodyParams& R = f.rig.params;
  const double front = (0.115 * R.chest + 0.03 * R.bust + 0.06 * R.belly + 0.012) * K;
  Vec3 P = f.getBone(hug ? Chest : Spine)->getWorldPosition();
  const double hips = (f.getBone(LeftUpperLeg)->getWorldPosition().y + f.getBone(RightUpperLeg)->getWorldPosition().y) / 2;
  P.y = hug ? max(hips + 0.01 * K + size.y / 2, P.y + min(0.02 * K, 0.14 * K - size.y / 2)) : P.y + size.y / 2 - 0.1 * K;
  // on the forearms: its bottom where they are level, the elbows by the sides
  if (under) {
    const Vec3 shoulder = f.getBone(LeftUpperArm)->getWorldPosition();
    const double arm = shoulder.distanceTo(f.getBone(LeftLowerArm)->getWorldPosition());
    P.y = (shoulder.y + f.getBone(RightUpperArm)->getWorldPosition().y) / 2 - arm * 0.96 + (FORE + 0.008) * K + size.y / 2;
  }
  P.addScaledVector(fwd, front + size.z / 2);
  if (up < 1) {
    const double y = floor.y + (P.y - floor.y) * up;
    P.lerpVectors(floor, P, in).y = y;
  }
  thing->position = P;
  thing->quaternion = up < 1 ? turn.clone().slerp(facing, up) : facing;
  thing->updateMatrixWorld(true);
  // the thing as the body sees it: across, high, deep
  const Quat frame = thing->quaternion.clone().multiply(Quat().setFromAxisAngle(UP, -quarter)), inv = frame.clone().invert();
  const Vec3 half = size.clone().multiplyScalar(0.5), across = Vec3(1, 0, 0).applyQuaternion(frame);
  for (const Hand hand : SIDES) {
    const double s = hand == Hand::L ? 1 : -1;
    const Vec3 shoulder = f.getBone(anim::sided(hand, LeftUpperArm))->getWorldPosition();
    const Vec3 bend = f.getBone(anim::sided(hand, LeftLowerArm))->getWorldPosition();
    const double a = shoulder.distanceTo(bend), b = bend.distanceTo(f.getBone(anim::sided(hand, LeftHand))->getWorldPosition()), reach = (a + b) * 0.95;
    // a palm flat on its side, low and near its back; where the arm is too short for that, the place on that side nearest the shoulder
    Vec3 c = shoulder.clone().sub(P).applyQuaternion(inv);
    const double x = s * (half.x + PALM * K + wide);
    Vec3 palm(x, hug ? min(max(c.y - 0.3 * K, -half.y + 0.08 * K), half.y - 0.06 * K) : -half.y + min(0.09 * K, half.y), -half.z + min(0.45 * size.z, 0.15 * K));
    Vec3 near(x, min(max(c.y - 0.2 * K, -half.y + 0.04 * K), half.y - 0.04 * K), min(max(c.z + 0.05 * K, -half.z + 0.03 * K), half.z));
    if (under) {
      // on the floor nothing gets under it: the hands take its near edge low down, and go under as it comes up
      const double ux = sign(c.x) * min(abs(c.x) + 0.02 * K, half.x - 0.05 * K), goes = ease((up - 0.55) / 0.45), low = -half.y - (FORE + 0.004) * K;
      // (round its bottom edge, not through it)
      const Vec3 edge(ux, low, -half.z - PALM * K);
      if (goes < 0.5) palm = Vec3(ux, -half.y + 0.05 * K, -half.z - PALM * K - wide).lerp(edge, goes * 2);
      else palm = edge.clone().lerp({ux, low, min(c.z + b * 0.97, half.z)}, goes * 2 - 1);
      near = palm;
    }
    // Where round the line `n` from the shoulder the elbow is: `u` is where an arm hangs by itself (out, down and back), `v` a quarter round from it.
    struct Round {
      Vec3 u, v;
      Round(const Vec3& n, double s) : u(0.55 * s, -0.75, -0.35) { u.addScaledVector(n, -u.dot(n)).normalize(), v.crossVectors(n, u); }
      Vec3 at(double angle) const { return u.clone().multiplyScalar(cos(angle)).addScaledVector(v, sin(angle)); }
    };
    // the elbow where the arm is least in the thing, and nearest where an arm hangs by itself: out, down and back;
    // and the hand moved towards the shoulder along the side while that leaves the arm in it, or out of reach.
    // (`c` is the shoulder for the first try only: `limbInto` takes it along the limb, so from then on it is the wrist of
    // the try before. So it is in TypeScript, where the two share a scratch vector, and the same arms come only of the same.)
    double least = INF, angle = 0, far = 0;
    for (int j = 0; j <= 4 && least > 0.25; j++) {
      Vec3 wrist = palm.clone().lerp(near, j / 4.0);
      if (c.distanceTo(wrist) > reach && j < 4) continue;
      Vec3 n = wrist.clone().sub(c);
      const double d = min(n.length(), (a + b) * 0.999), on = (a * a - b * b + d * d) / (2 * d), off = sqrt(max(0, a * a - on * on));
      n.normalize();
      const Round round(n, s);
      for (int i = -9; i <= 9; i++) {
        const double th = (i * PI) / 12;
        const Vec3 elbowAt = c.clone().addScaledVector(n, on).addScaledVector(round.at(th), off);
        wrist = c.clone().addScaledVector(n, d);
        // (not through the body either: an elbow is not behind the back or across the chest)
        const double upper = limbInto(c, c, elbowAt, UPPER * K, half), fore = limbInto(c, elbowAt, wrist, FORE * K, half);
        const double cost = 30 * max(0, upper, fore) + abs(th - elbow[hand]) * 0.02 + abs(th) * 0.03 + 4 * max(0, 0.02 * K - s * (elbowAt.x - c.x)) + 2 * max(0, elbowAt.y - c.y) + 0.06 * abs(j - along[hand]);
        if (cost < least) least = cost, angle = th, far = j;
      }
    }
    along[hand] += min(max(far - along[hand], -0.1), 0.1);
    palm.lerp(near, along[hand] / 4);
    const Round round(palm.clone().sub(c).normalize(), s);
    elbow[hand] += min(max(angle - elbow[hand], -0.2), 0.2);
    const Vec3 pole = round.at(elbow[hand]).applyQuaternion(frame);
    // the palm to the face, the fingers along it forwards and a little down, the thumb up
    const Vec3 x_ = Vec3(0, under ? 0 : -0.35, 1).normalize().applyQuaternion(frame).multiplyScalar(s);
    // (under it the palm is up and the thumb out)
    const Vec3 y_ = under ? Vec3(0, -1, 0) : across.clone().multiplyScalar(s);
    Quat lies = Quat().setFromRotationMatrix(Mat4().makeBasis(x_, y_, Vec3().crossVectors(x_, y_)));
    if (under && up < 1) {
      // (at the edge the palm is to its near face, the fingers down)
      const Mat4 edge = Mat4().makeBasis(Vec3(0, -s, 0).applyQuaternion(frame), Vec3(0, 0, -1).applyQuaternion(frame), across.clone().multiplyScalar(s));
      lies.slerp(Quat().setFromRotationMatrix(edge), 1 - ease((up - 0.55) / 0.45));
    }
    palm.applyQuaternion(frame).add(P);
    const HandHow how{.turn = lies, .pole = pole, .wrist = true};
    handTo(f, hand, palm, on, how);
    // a wrist that does not turn far enough to lay the hand flat on it has the fingers in it: the hand comes off it
    // by as much, the shortest way out of it
    double deep = 0.01 * K;
    Vec3 out;
    for (const Bone bone : fingerBones(hand)) {
      const Vec3 at = f.getBone(bone)->getWorldPosition().sub(P).applyQuaternion(inv);
      const double dx = half.x - abs(at.x) + 0.008 * K, dy = half.y - abs(at.y) + 0.008 * K, dz = half.z - abs(at.z) + 0.008 * K;
      const double d = min(half.x - abs(at.x), half.y - abs(at.y), half.z - abs(at.z)) + 0.008 * K;
      if (d > deep) deep = d, out.set(d == dx ? sign(at.x) : 0, d == dy && d != dx ? sign(at.y) : 0, d == dz && d != dx && d != dy ? sign(at.z) : 0);
    }
    if (on > 0 && deep > 0.01 * K) handTo(f, hand, palm.addScaledVector(out.applyQuaternion(frame), deep - 0.01 * K), on, how);
  }
}

}  // namespace fx::world
