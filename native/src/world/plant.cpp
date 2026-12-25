#include "plant.h"

#include "../core/math.h"
#include "legs.h"

namespace fx::world {

namespace {

const Vec3 UP(0, 1, 0);
/** How far the other end of the sole is let up while a foot comes round on its ball or its heel, radians. */
constexpr double TIP = 0.12;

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
    foot.down = foot.swing = foot.known = false;
    foot.vel.set(0, 0, 0);
    foot.off.set(0, 0, 0);
    foot.lift = foot.shuffle = foot.twist = foot.rise = foot.spin = 0;
    for (Object3D* bone : foot.bones) forget(bone);
  }
  forget(hips);
  sink = 0;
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
    const Part pivot = onBall && (A.y - floor > ankle0 + 0.01 * K || foot.spin > 0.05) ? Part::ball : onHeel ? Part::heel : Part::ball;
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
    if (step) down = false;
    if (foot.swing) down = false;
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
          if (stairs) {
            // wholly on a tread: the heel is that far behind the ankle, the toes that far ahead of the ball
            const double back = pivot == Part::ball ? 0.19 : 0.06, fore = pivot == Part::ball ? 0.07 : 0.2;
            // (coming down, the toes are the end that points down the flight)
            const bool faces = (T.x - A.x) * stairs->dir.x + (T.z - A.z) * stairs->dir.z >= 0;
            const auto [x, z] = onTread(*stairs, foot.lock.x, foot.lock.z, (faces ? back : fore) * K, (faces ? fore : back) * K);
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
    foot.down = down;
    // the ground under it, and under where it is going, above the floor the clip stands on
    const double x = A.x + foot.off.x, z = A.z + foot.off.z;
    double g = on ? terrain.ground(x, z, floor + 0.5 * K) - floor : 0;
    if (on && !down) g = max(g, terrain.ground(T.x + foot.off.x + (T.x - A.x) * 0.6, T.z + foot.off.z + (T.z - A.z) * 0.6, floor + 0.5 * K) - floor);
    if (!std::isfinite(g) || g < -drop * K) g = 0;
    foot.lift += (g - foot.lift) * eased(g > foot.lift ? 0.04 : 0.09);
    if (down) foot.lift = g;
    // let go with the toes still on the floor, it is taken off it first: a foot does not sweep the ground on its way forward
    if (dt > 0) foot.rise += ((foot.swing || step ? 0.02 * K : 0) - foot.rise) * (1 - exp(-dt / (foot.swing || step ? 0.05 : 0.09)));
    // (one clip going over into another can have a foot through the floor for a moment: a knee bends later than the hips come down)
    const double dip = on ? max(0, ball0 - 0.006 * K - (T.y - floor)) : 0;
    foot.off.y = foot.lift + foot.rise + dip + (foot.shuffle > 0 ? 0.035 * K * sin((PI * foot.shuffle) / 0.22) : 0);
    if (down) {
      foot.lock.y = floor + foot.lift;
      contacts.push_back({.bone = anim::sided(foot.side, LeftFoot), .part = foot.pivot, .at = foot.lock, .normal = UP, .holds = Contact::Holds::pin});
      low = min(low, foot.lift);
      high = max(high, foot.lift);
    }
    if (foot.off.lengthSq() > 1e-8 * K * K || abs(foot.twist) > 1e-4 || foot.spin > 1e-3) any = true;
    // where the clip leaves it, until the legs are solved below
    foot.ballAt = T;
    foot.heelAt = heel(A, T);
  }
  yaw = turned;

  // the hips: over the lower foot by half of what the two differ, and no higher than both legs reach
  const double even = low == INF ? 0 : (low + high) / 2;
  double sunk = even;
  for (const Foot& foot : feet) {
    Object3D *upper = foot.bones[0], *lower = foot.bones[1], *ankle = foot.bones[2];
    double& len = reach[static_cast<size_t>(foot.side)];
    len = INF;
    if (!foot.down && foot.off.lengthSq() < 1e-8) continue;
    const Vec3 hip = upper->getWorldPosition(), knee = lower->getWorldPosition(), has = ankle->getWorldPosition();
    const Vec3 A = has.clone().add(foot.off);
    // as long as the leg is, or as the clip itself has it stretched
    len = max((hip.distanceTo(knee) + knee.distanceTo(has)) * 0.995, hip.distanceTo(has) + 1e-4);
    const double flat = hyp(A.x - hip.x, A.z - hip.z);
    if (flat < len) sunk = min(sunk, A.y + sqrt(len * len - flat * flat) - hip.y);
  }
  // let down a hand's breadth for a foot left behind, no more: past that the foot is dragged
  const bool drag = sunk < even - give * K;
  sunk = max(sunk, even - give * K);
  sink += (sunk - sink) * eased(0.06);
  if (abs(sink) > 1e-5 * K) any = true;
  if (!any) {
    if (touched) for (const Foot& foot : feet) for (Object3D* bone : foot.bones) forget(bone);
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
    if (drag && flat > most + 1e-4 && flat > 1e-6) {
      const double pull = (flat - most) / flat, px = (hip.x - A.x) * pull, pz = (hip.z - A.z) * pull;
      A.x += px;
      A.z += pz;
      foot.off.x += px;
      foot.off.z += pz;
      if (foot.down) foot.lock.x += px, foot.lock.z += pz;
    }
    // the body has turned over a foot that is down: the sole stays as it was put; in the air it comes round again
    if (foot.down) foot.twist = atan2(sin(foot.yaw - turned), cos(foot.yaw - turned));
    else {
      foot.twist *= dt > 0 ? exp(-dt / 0.09) : 1;
      foot.yaw = turned + foot.twist;
    }
    // the sole turned by `foot.twist` about the point it stands on (not the ankle), and where that leaves the ankle
    const auto lay = [&]() -> bool {
      Opt<Quat> turn;
      Vec3 to = A;
      if (abs(foot.twist) >= 1e-4 || foot.spin >= 1e-3) {
        turn = Quat().setFromAxisAngle(UP, foot.twist);
        // coming round on one end of the sole, the other is let up: the heel over the ball, the toes over the heel
        Vec3 sole = foot.ballAt.clone().sub(foot.heelAt).setY(0);
        if (foot.spin > 1e-3 && sole.lengthSq() > 1e-10) turn->multiply(Quat().setFromAxisAngle(Vec3().crossVectors(UP, sole.normalize()), (foot.pivot == Part::ball ? TIP : -TIP) * foot.spin));
        to.add(foot.arm).sub(foot.arm.clone().applyQuaternion(*turn));
      }
      stepTo(f, foot.side, to, turn);
      return turn.has_value();
    };
    // what neither the hip nor the ankle had left to give, the foot comes round by: the leg is solved again for the
    // sole as far round as it got, so the point it stands on stays under it
    const bool laid = lay();
    const double shortBy = foot.down && laid ? stepped.shortBy : 0;
    const bool round = abs(shortBy) > 0.002;
    if (round) {
      foot.twist -= shortBy;
      foot.yaw = turned + foot.twist;
      lay();
    }
    if (dt > 0) foot.spin += ((round ? 1 : 0) - foot.spin) * (1 - exp(-dt / (round ? 0.05 : 0.16)));
    foot.ballAt = foot.toes->getWorldPosition();
    foot.heelAt = heel(ankle->getWorldPosition(), foot.ballAt);
  }
}

}  // namespace fx::world
