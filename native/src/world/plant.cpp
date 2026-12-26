#include "plant.h"

#include "../anim/limits.h"
#include "../core/math.h"
#include "legs.h"

namespace fx::world {

namespace {

const Vec3 UP(0, 1, 0);
/** How far the other end of the sole is let up while a foot comes round on its ball or its heel, radians. */
constexpr double TIP = 0.12;
/** And the most it is let up over what the clip does to push off from further behind. */
constexpr double PUSH = 0.7;
/** So many seconds a foot may take from where the clip has it down to the step below, that the hips come down to with it. */
constexpr double LANDS = 0.12;
/** Ground a sole is laid to: straight under it to within so much (metres; the edge of a tread is not), and no steeper than this (its tangent). */
constexpr double STRAIGHT = 0.012, STEEP = 0.75;

/** Level, `v` as a body turned `yaw` sees it. */
Vec3 facing(const Vec3& v, double yaw) { return v.clone().applyAxisAngle(UP, -yaw); }

}  // namespace

Planter::Planter(Figure& f, const Terrain& terrain) : terrain(terrain), f(f), hips(f.getBone(Hips)) {
  for (const Side side : {Side::L, Side::R}) {
    Foot& foot = feet[static_cast<size_t>(side)];
    foot.side = side;
    foot.bones = leg(f, side);
    foot.toes = f.getBone(anim::sided(side, LeftToes));
  }
}

/**
 * Where a foot that comes down at `at` goes instead, so that the whole sole is on one level piece of ground: the way
 * the foot points, or back, a hand's breadth or two; the nearest there is, and rather one the legs reach than one far under
 * the other foot, and on the way up the one it was already carried over. Nothing on a level floor, and where there is none: a slope, a stone, a tread too short for a foot.
 */
Opt<V2> Planter::tread(const Vec3& at, const Vec3& way, double back, double fore, double floor, double lift) const {
  const double K = f.rig.K, l = hyp(way.x, way.z);
  if (l < 1e-6) return {};
  const double x = way.x / l, z = way.z / l;
  const auto high = [&](double s) {
    const double g = terrain.ground(at.x + x * s, at.z + z * s, floor + 0.5 * K) - floor;
    return std::isfinite(g) && g >= -drop * K ? g : 0;
  };
  double best = INF;
  V2 spot{};
  for (int i = 0; i <= 20; i++) {
    // (0, 2 ahead, 2 back, 4 ahead ...: hundredths of a metre)
    const double s = (i % 2 ? i + 1 : -i) * 0.01 * K;
    if (abs(s) >= best) break;
    const double g = high(s);
    if (abs(g - high(s - back * K)) > 0.01 * K || abs(g - high(s + fore * K)) > 0.01 * K) continue;
    const double cost = abs(s) + max(0, abs(g - even) - 0.15 * K) + (lift > even + 0.05 * K ? max(0, abs(g - lift) - 0.05 * K) : 0);
    if (cost < best) best = cost, spot = {at.x + x * s, at.z + z * s};
  }
  return best > 0 && best < INF ? Opt<V2>(spot) : Opt<V2>();
}

/** The turn from level to the ground under a sole from `heel` to `ball`, about `y` high: none where it is no slope but a step, an edge or a stone. */
Quat Planter::slope(const Vec3& heel, const Vec3& ball, double y) const {
  const double K = f.rig.K, dx = ball.x - heel.x, dz = ball.z - heel.z, length = hyp(dx, dz), mx = (ball.x + heel.x) / 2, mz = (ball.z + heel.z) / 2;
  if (length < 0.05 * K) return {};
  const auto at = [&](double x, double z) { return terrain.ground(mx + x, mz + z, y + 0.5 * K); };
  const double wide = (0.04 * K) / length, h = at(-dx / 2, -dz / 2), b = at(dx / 2, dz / 2), l = at(dz * wide, -dx * wide);
  // (three that are level are a floor, and most ground is)
  if (h == b && h == l) return {};
  const double mid = at(0, 0), r = at(-dz * wide, dx * wide);
  const auto rise = [&](double from, double to, double length) { return abs((from + to) / 2 - mid) < STRAIGHT * K && abs(to - from) / 2 < STEEP * length ? (to - from) / 2 : 0; };
  const double ahead = rise(h, b, length / 2), aside = rise(r, l, 0.04 * K);
  if (!ahead && !aside) return {};
  return Quat().setFromUnitVectors(UP, Vec3().crossVectors(Vec3(dx / 2, ahead, dz / 2), Vec3(dz * wide, aside, -dx * wide)).normalize());
}

/** Where the back of the heel is on the floor, from the ankle and the ball of the foot. */
Vec3 Planter::heel(const Vec3& ankle, const Vec3& ball) const {
  const Vec3 &foot = f.rig.joints[LeftFoot], &toes = f.rig.joints[LeftToes];
  const double K = f.rig.K;
  // the heel in the frame of the line from ankle to ball, as the foot is built
  const double ry = (toes.y - foot.y) * K, rz = (toes.z - foot.z) * K, r = hyp(ry, rz);
  const double hy = -foot.y * K, hz = -0.05 * K;
  const double along = (hy * ry + hz * rz) / r, up = (hy * rz - hz * ry) / r;
  const Vec3 d = ball.clone().sub(ankle).normalize();
  const Vec3 e = UP.clone().addScaledVector(d, -d.y).normalize();
  return ankle.clone().addScaledVector(d, along).addScaledVector(e, up);
}

void Planter::reset() {
  for (Foot& foot : feet) {
    foot.down = foot.swing = foot.left = foot.known = false;
    foot.vel.set(0, 0, 0);
    foot.off.set(0, 0, 0);
    foot.lift = foot.shuffle = foot.twist = foot.rise = foot.spin = foot.push = 0;
    foot.tilt.identity();
    for (Object3D* bone : foot.bones) forget(bone);
    forget(foot.toes);
  }
  forget(hips);
  sink = even = 0;
  touched = false;
  contacts.clear();
}

void Planter::update(double dt) {
  const double K = f.rig.K;
  Object3D& root = *f.object;
  root.updateWorldMatrix(true, false);
  const Vec3 P = root.getWorldPosition();
  const double floor = P.y;
  const double turned = atan2(root.matrixWorld.elements[8], root.matrixWorld.elements[10]);
  // A frame of no time (a game that is paused) decides nothing and lays nothing again: the feet are as the frame
  // before left them, and so is what is known of them. Unless the body has been put somewhere since, or a clip has
  // written the legs: those are found where they now are.
  const bool fresh = std::any_of(feet.begin(), feet.end(), [](const Foot& foot) { return !foot.known; });
  const auto asLaid = [&] {
    return stillOurs(hips) && std::all_of(feet.begin(), feet.end(), [](const Foot& foot) { return std::all_of(foot.bones.begin(), foot.bones.end(), stillOurs); });
  };
  if (dt <= 0 && !fresh && P.equals(stood) && turned == yaw && (!touched || asLaid())) return;
  // how the body has moved since, as it faces
  const Vec3 gone = facing(P.clone().sub(stood).setY(0), turned);
  stood = P;
  if (touched) {
    clipsOwn(hips);
    for (const Foot& foot : feet) for (Object3D* bone : foot.bones) clipsOwn(bone);
  }
  contacts.clear();
  // switched off, the feet are let go of over a moment, not at a stroke: they go to where the clip has them
  if (!on && !touched) return;
  hips->updateWorldMatrix(true, false);
  const double ankle0 = f.rig.joints[LeftFoot].y * K, ball0 = f.rig.joints[LeftToes].y * K;
  const double leashed = leash * K, fade = dt > 0 ? exp(-dt / 0.07) : 1;
  bool any = false;
  double low = INF, high = -INF;
  // (what is eased is there at once in the first frame since it was put somewhere, whatever time that frame has)
  const auto eased = [&](double over) { return fresh ? 1 : dt > 0 ? 1 - exp(-dt / over) : 0; };

  for (Foot& foot : feet) {
    Object3D *upper = foot.bones[0], *ankle = foot.bones[2];
    upper->updateWorldMatrix(false, true);
    const Vec3 A = ankle->getWorldPosition(), T = foot.toes->getWorldPosition();
    // (a foot picked up to be put down again is down in the frame its time is up, not in the one after)
    if (foot.shuffle > 0) foot.shuffle -= dt;
    // down, by where the clip has it: the ball on the floor, or the heel on it with the toes still up
    const double slack = foot.down ? 0.022 : 0.012;
    const bool onBall = T.y - floor < ball0 + slack * K, onHeel = A.y - floor < ankle0 + (slack + 0.012) * K;
    bool down = on && (onBall || onHeel) && foot.shuffle <= 0;
    // (a flat foot that has to come round does it on the ball)
    const Part pivot = onBall && (A.y - floor > ankle0 + 0.01 * K || foot.spin > 0.05 || foot.isShort) ? Part::ball : onHeel ? Part::heel : Part::ball;
    // the heel itself: behind and below the ankle, as the foot is turned
    const Vec3 point = pivot == Part::ball ? T : heel(A, T);
    foot.arm = point.clone().sub(A);
    // is the clip itself moving the foot over the floor, or standing on it?
    const Vec3 local = facing(point.clone().sub(P), turned), went = local.clone().sub(foot.was);
    const bool still = dt > 0 && foot.known && local.distanceTo(foot.was) < 0.02 * K * dt;
    // a foot leaves the floor before its toes do: the clip takes it forward while they still skim. It no longer goes
    // back under the body as it did while it stood, and is let go of then and not once it has been dragged a hand's breadth
    if (dt > 0 && foot.known && pivot == foot.point) {
      const double pace = foot.vel.length(), along = pace > 0 ? went.dot(foot.vel) / (pace * dt) : 0;
      // (a foot the clip stands on is not on its way anywhere)
      if (!(onBall || onHeel) || still || (foot.swing && along > 0.8 * pace)) foot.swing = false;
      else if (foot.down && pivot == Part::ball && pace > 0.25 * K && along < 0.55 * pace) foot.swing = true;
      if (down && !foot.swing) {
        if (!foot.down) foot.vel.set(0, 0, 0);
        foot.vel.lerp(went.clone().divideScalar(dt), 1 - exp(-dt / 0.08));
      }
    }
    // and one that goes ahead of a body on its way is stepping, however low it is: the first step out of a stance, a
    // foot that has still to come back to meet the ground
    const bool step = dt > 0 && foot.known && pivot == foot.point && !still && gone.length() > 0.15 * K * dt && went.dot(gone) > 0.12 * gone.lengthSq();
    // (in the middle of its way, or as its toes leave the floor, it may be so low that its heel would count as down for a moment: it is the ankle that tells then)
    const Vec3 above = facing(A.clone().sub(P), turned);
    if (step || (dt > 0 && foot.known && (!foot.down || !onBall) && pivot != foot.point && gone.length() > 0.15 * K * dt && above.clone().sub(foot.ankle).dot(gone) > 0.12 * gone.lengthSq())) down = false;
    foot.ankle = above;
    if (foot.swing) down = false;
    // (off the tread it pushed from it does not come down again until the clip has had it in the air: its toes skim the floor a moment longer)
    if (foot.left && (!(onBall || onHeel) || !on || gone.length() <= 0.15 * K * dt)) foot.left = false;
    if (foot.left) down = false;
    else if (foot.down && !down && foot.rough && (onBall || onHeel) && dt > 0 && foot.shuffle <= 0 && gone.length() > 0.15 * K * dt) foot.left = true;
    foot.point = pivot;
    foot.known = true;
    foot.was = local;
    if (down) {
      if (!foot.down || pivot != foot.pivot) {
        // held from where it is now, on the point that now carries it
        if (foot.down) foot.lock = pivot == Part::ball ? foot.ballAt : foot.heelAt;
        else foot.lock = point.clone().add(foot.off);
        if (!foot.down) {
          foot.yaw = turned;
          // wholly on a tread: the heel is that far behind the ball, the toes that far ahead of it
          if (const auto spot = on ? tread(foot.lock, T.clone().sub(A).setY(0), pivot == Part::ball ? 0.19 : 0.01, pivot == Part::ball ? 0.07 : 0.25, floor, foot.lift) : Opt<V2>()) {
            const auto [x, z] = *spot;
            foot.ease.set(foot.lock.x - x, 0, foot.lock.z - z);
            foot.lock.x = x;
            foot.lock.z = z;
          }
        }
        foot.pivot = pivot;
      }
      // what it stands on may itself be going somewhere
      if (terrain.motion && dt > 0) foot.lock.addScaledVector(terrain.motion(foot.lock.x, foot.lock.y, foot.lock.z), dt);
      Vec3 by = foot.lock.clone().sub(point);
      by.y = 0;
      const double far = by.length();
      // a foot the clip is standing on, left behind by a body that has turned or drifted: picked up and put down again
      // (or left turned out by one that has turned on the spot)
      if (still && (far > 0.11 * K || abs(foot.twist) > 0.32) && std::all_of(feet.begin(), feet.end(), [](const Foot& o) { return o.shuffle <= 0; })) foot.shuffle = 0.22;
      // no further than a leg will go: past that it is dragged
      if (far > leashed) by.multiplyScalar(leashed / far);
      foot.lock = point.clone().add(by);
      // a foot coming down is eased onto its tread, not snapped there
      foot.ease.multiplyScalar(fade * fade);
      foot.off.x = by.x + foot.ease.x;
      foot.off.z = by.z + foot.ease.z;
    } else {
      foot.off.x *= fade;
      foot.off.z *= fade;
    }
    foot.since = down ? (foot.down ? foot.since + dt : 0) : INF;
    foot.down = down;
    // the sole laid to a slope: to the one under it, or in the air to the one it comes over
    const Vec3 along(foot.off.x, 0, foot.off.z);
    foot.tilt.slerp(on ? slope(heel(A, T).add(along), T.clone().add(along), floor) : Quat(), eased(down ? 0.03 : 0.06));
    const bool laid = abs(foot.tilt.w) < 1 - 1e-8;
    if (!laid) foot.tilt.identity();
    // the ground under it, and under where it is going, above the floor the clip stands on. On a slope that is under the point the
    // sole is turned about, in the air as on the ground: it goes along over it as it does over a level floor
    // (one that is down stands on what is under the point it is held by, though it may still be on its way there)
    const double x = down ? foot.lock.x : (laid ? point.x : A.x) + foot.off.x, z = down ? foot.lock.z : (laid ? point.z : A.z) + foot.off.z;
    double g = on ? terrain.ground(x, z, floor + 0.5 * K) - floor : 0;
    if (on && !down && !laid) g = max(g, terrain.ground(T.x + foot.off.x + (T.x - A.x) * 0.6, T.z + foot.off.z + (T.z - A.z) * 0.6, floor + 0.5 * K) - floor);
    if (!std::isfinite(g) || g < -drop * K) g = 0;
    foot.lift += (g - foot.lift) * eased(laid ? 0.015 : g > foot.lift ? 0.04 : 0.09);
    // (and what counts as down on it is: a heel does from a finger's breadth over the floor)
    foot.rough = laid || abs(g) > 0.005 * K || abs(foot.lift) > 0.005 * K;
    if (down && foot.rough) g -= max(0, point.y - floor - (pivot == Part::ball ? ball0 : 0));
    if (down) foot.lift = g;
    // let go with the toes still on the floor, it is taken off it first: a foot does not sweep the ground on its way forward
    if (dt > 0) foot.rise += ((foot.swing || step ? 0.02 * K : 0) - foot.rise) * (1 - exp(-dt / (foot.swing || step ? 0.05 : 0.09)));
    if (down && foot.rough) foot.rise = 0;
    // (one clip going over into another can have a foot through the floor for a moment: a knee bends later than the hips come down)
    const double dip = on ? max(0, ball0 - 0.006 * K - (T.y - floor)) : 0;
    foot.off.y = foot.lift + foot.rise + dip + (foot.shuffle > 0 ? 0.035 * K * sin((PI * foot.shuffle) / 0.22) : 0);
    if (down) {
      foot.lock.y = floor + foot.lift;
      contacts.push_back({.bone = anim::sided(foot.side, LeftFoot), .part = foot.pivot, .at = foot.lock, .normal = UP.clone().applyQuaternion(foot.tilt), .holds = Contact::Holds::pin});
      low = min(low, foot.lift);
      high = max(high, foot.lift);
    }
    if (foot.off.lengthSq() > 1e-8 * K * K || abs(foot.twist) > 1e-4 || foot.spin > 1e-3 || laid) any = true;
    // where the clip leaves it, until the legs are solved below
    foot.ballAt = T;
    foot.heelAt = heel(A, T);
  }
  yaw = turned;

  // the hips: over the lower foot by half of what the two differ, and no higher than both legs reach
  // (a body on its way over a slope or up a flight goes along as over a level floor, whichever foot is down: at the height of the
  // ground it has gone over of late. The knees give for the foot that is above that, and for the one behind it is as low as that
  // needs it once in a stride, and stays about there)
  const bool rough = std::any_of(feet.begin(), feet.end(), [](const Foot& foot) { return foot.rough; }), goes = rough && dt > 0 && gone.length() > 0.15 * K * dt;
  if (goes) {
    const double under = terrain.ground(P.x, P.z, floor + 0.5 * K) - floor;
    even += ((std::isfinite(under) && abs(under) < drop * K ? under : 0) - even) * eased(0.25);
  } else even = low == INF ? 0 : (low + high) / 2;
  // (a step down takes them along with the foot that goes down it)
  const bool steps = rough && std::all_of(feet.begin(), feet.end(), [](const Foot& foot) { return abs(foot.tilt.w) == 1; });
  const double least = min(even, steps && low != INF ? (low + high) / 2 : 0) - give * K;
  double sunk = even;
  for (const Foot& foot : feet) {
    Object3D *upper = foot.bones[0], *lower = foot.bones[1], *ankle = foot.bones[2];
    double& len = reach[static_cast<size_t>(foot.side)];
    len = INF;
    if (!foot.down && foot.off.lengthSq() < 1e-8) continue;
    const Vec3 hip = upper->getWorldPosition(), knee = lower->getWorldPosition(), has = ankle->getWorldPosition();
    // (a sole that is laid over takes its ankle along, about the point it stands on)
    const Vec3 A = has.clone().add(foot.off).add(foot.arm).sub(foot.arm.clone().applyQuaternion(foot.tilt));
    // as long as the leg is, or as the clip itself has it stretched
    len = max((hip.distanceTo(knee) + knee.distanceTo(has)) * 0.995, hip.distanceTo(has) + 1e-4);
    const double flat = hyp(A.x - hip.x, A.z - hip.z);
    if (flat < len) sunk = min(sunk, A.y + sqrt(len * len - flat * flat) - hip.y);
  }
  // let down a hand's breadth for a foot left behind, no more: past that the foot is dragged
  const bool drag = sunk < least;
  sunk = max(sunk, least);
  sink += (sunk - sink) * eased(goes && sunk > sink ? 0.6 : steps && std::any_of(feet.begin(), feet.end(), [](const Foot& foot) { return foot.since < LANDS; }) ? 0.035 : 0.06);
  if (abs(sink) > 1e-5 * K) any = true;
  if (!any) {
    if (touched) for (const Foot& foot : feet) {
      for (Object3D* bone : foot.bones) forget(bone);
      forget(foot.toes);
    }
    if (touched) forget(hips);
    touched = false;
    return;
  }
  touched = true;
  shiftBone(hips, {0, sink, 0});
  for (Foot& foot : feet) {
    Object3D *upper = foot.bones[0], *ankle = foot.bones[2];
    upper->updateWorldMatrix(false, true);
    Vec3 A = ankle->getWorldPosition().add(foot.off);
    A.y -= sink;
    // further than the leg is long: the foot comes along over the ground, and is held from where that leaves it
    const Vec3 hip = upper->getWorldPosition();
    const double len = reach[static_cast<size_t>(foot.side)], dy = A.y - hip.y, flat = hyp(A.x - hip.x, A.z - hip.z), most = sqrt(max(len * len - dy * dy, 0));
    const bool heels = foot.down && foot.pivot == Part::ball && foot.rough;
    const auto ends = [&] { contacts.erase(std::remove_if(contacts.begin(), contacts.end(), [&](const Contact& c) { return c.bone == anim::sided(foot.side, LeftFoot); }), contacts.end()); };
    const auto along = [&](double px, double pz) {
      // (never over the edge of what it stands on)
      if (foot.down && foot.rough && abs(foot.tilt.w) == 1 && abs(terrain.ground(foot.lock.x + px, foot.lock.z + pz, floor + 0.5 * K) - terrain.ground(foot.lock.x, foot.lock.z, floor + 0.5 * K)) > 0.01 * K) return false;
      A.x += px;
      A.z += pz;
      foot.off.x += px;
      foot.off.z += pz;
      if (foot.down) foot.lock.x += px, foot.lock.z += pz;
      return true;
    };
    // (one that has only just come down is on its way still, as the hips are: down a step it gets there with them)
    const bool lands = foot.rough && foot.since < LANDS;
    const bool first = foot.rough && !foot.isShort;
    foot.isShort = foot.down && foot.rough && (foot.isShort || (!lands && !heels && drag && flat > most + 1e-4));
    // (flat on uneven ground it goes onto its ball first, in the next frame, and is not dragged before that)
    if (drag && !heels && !lands && !(foot.isShort && first) && flat > most + 1e-4 && flat > 1e-6) along((hip.x - A.x) * min(1 - most / flat, 0.3), (hip.z - A.z) * min(1 - most / flat, 0.3));
    // the body has turned over a foot that is down: the sole stays as it was put; in the air it comes round again
    if (foot.down) foot.twist = atan2(sin(foot.yaw - turned), cos(foot.yaw - turned));
    else {
      foot.twist *= dt > 0 ? exp(-dt / 0.09) : 1;
      foot.yaw = turned + foot.twist;
    }
    // the sole turned by `foot.twist` about the point it stands on (not the ankle), and where that leaves the ankle
    struct Set { Vec3 to; Opt<Quat> turn; };
    const auto set = [&]() -> Set {
      const bool laid = abs(foot.tilt.w) < 1;
      if (abs(foot.twist) < 1e-4 && foot.spin < 1e-3 && !foot.push && !laid) return {A, {}};
      Quat q = Quat().setFromAxisAngle(UP, foot.twist);
      Vec3 sole = foot.ballAt.clone().sub(foot.heelAt).setY(0);
      const bool has = sole.lengthSq() > 1e-10;
      const Vec3 across = has ? Vec3().crossVectors(UP, sole.normalize()) : Vec3();
      // coming round on one end of the sole, the other is let up: the heel over the ball, the toes over the heel
      if (foot.spin > 1e-3 && has) q.multiply(Quat().setFromAxisAngle(across, (foot.pivot == Part::ball ? TIP : -TIP) * foot.spin));
      if (foot.push && has) q.multiply(Quat().setFromAxisAngle(across, foot.push));
      if (laid) q.premultiply(foot.tilt);
      return {A.clone().add(foot.arm).sub(foot.arm.clone().applyQuaternion(q)), q};
    };
    /** Where the point it stands on is meant to be, as `set` has it. */
    const auto stands = [&](const Set& s) { return s.to.y + (s.turn ? foot.arm.clone().applyQuaternion(*s.turn) : foot.arm).y; };
    // a foot behind the body on a slope, further than the leg is long: the heel comes up about the ball, as far as it has to
    foot.push = 0;
    if (heels && set().to.distanceTo(hip) > len) {
      double a = 0, b = PUSH;
      for (int i = 0; i < 10; i++) {
        foot.push = (a + b) / 2;
        (set().to.distanceTo(hip) > len ? a : b) = foot.push;
      }
      foot.push = b;
      const Vec3 to = set().to;
      const double far = to.distanceTo(hip) - len;
      // (and no further than that: from there it comes along, over the ground as that goes; or, with that far to go
      // or the next step in its way, it is let go of: that was the end of its push)
      const auto letGo = [&] {
        foot.down = false;
        foot.swing = foot.left = true;
        foot.push = 0;
        ends();
      };
      if (b == PUSH && far > 0.015 * K && !lands) letGo();
      else if (b == PUSH && far > 1e-4) {
        const Vec3 n = hip.clone().sub(to).setY(0).normalize().multiplyScalar(far * 1.3), up = UP.clone().applyQuaternion(foot.tilt);
        if (along(n.x, n.z) || lands) A.y -= (up.x * n.x + up.z * n.z) / up.y;
        else letGo();
      }
    }
    // what neither the hip nor the ankle had left to give, the foot comes round by: the leg is solved again for the
    // sole as far round as it got, so the point it stands on stays under it
    Set as = set();
    stepTo(f, foot.side, as.to, as.turn);
    const double shortBy = foot.down && as.turn ? stepped.shortBy : 0;
    const bool round = abs(shortBy) > 0.002;
    if (round) {
      foot.twist -= shortBy;
      foot.yaw = turned + foot.twist;
      as = set();
      stepTo(f, foot.side, as.to, as.turn);
    }
    // an ankle that does not bend so far leaves the heel up on a slope where the toes come down after it: the whole leg goes down by that
    if (foot.down && !heels && foot.rough) {
      as = set();
      const double high = heel(ankle->getWorldPosition(), foot.toes->getWorldPosition()).y - stands(as);
      if (high > 0.002 * K) {
        as.to.y -= high;
        stepTo(f, foot.side, as.to, as.turn);
      }
    }
    // an ankle that does not bend so far (up a slope, the knee over the toes) would push the ball into the ground: the heel comes up in its place
    for (int i = 0; i < 3 && heels && foot.down; i++) {
      const double deep = stands(set()) - foot.toes->getWorldPosition().y;
      if (deep < 0.002 * K || foot.push >= PUSH) break;
      foot.push = min(PUSH, foot.push + (1.2 * deep) / foot.arm.length());
      as = set();
      stepTo(f, foot.side, as.to, as.turn);
    }
    if (dt > 0) foot.spin += ((round ? 1 : 0) - foot.spin) * (1 - exp(-dt / (round ? 0.05 : 0.16)));
    // (the toes stay on the ground as the heel comes up)
    clipsOwn(foot.toes);
    Vec3 ahead = foot.arm.clone().setY(0);
    if (foot.push && ahead.lengthSq() > 1e-10) {
      const Quat had = foot.toes->quaternion;
      turnBone(foot.toes, Quat().setFromAxisAngle(Vec3().crossVectors(UP, ahead.normalize()), -foot.push));
      // (as far as toes go)
      if (anim::limiting.on) {
        Quat still;
        anim::clampFoot(still, foot.toes->quaternion);
        foot.toes->updateWorldMatrix(false, true);
      }
      madeOf(foot.toes, had);
    }
    foot.ballAt = foot.toes->getWorldPosition();
    foot.heelAt = heel(ankle->getWorldPosition(), foot.ballAt);
    // the knee so far over the toes that they would go into the ground: from here on it stands on the ball
    if (foot.down && foot.rough && foot.pivot == Part::heel && ball0 - foot.ballAt.clone().sub(foot.lock).dot(UP.clone().applyQuaternion(foot.tilt)) > 0.004 * K) foot.isShort = true;
    // what has not got there yet bears nothing
    if (foot.down && foot.rough && ((foot.pivot == Part::ball ? foot.ballAt.y - ball0 : foot.heelAt.y) - foot.lock.y > 0.02 * K || foot.ease.length() > 0.02 * K)) ends();
  }
}

}  // namespace fx::world
