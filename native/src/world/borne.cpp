#include "borne.h"

namespace fx::world {

namespace {
BodySpot top(double t) { return {"legR", t, 90, 0}; }
BodySpot under(double t, const Str& on) { return {on, t, -90, 0}; }
BodySpot torso(double t, double round, double off = 0) { return {"torso", t, round, off}; }
}  // namespace

const Named<Way>& BORNE_WAYS() {
  static const Named<Way> all = [] {
    const List<BodySpot> FRONT{torso(0.3, 90), torso(0.5, 90), torso(0.7, 80)};
    Named<Way> w;
    w["lap"] = {.clip = "SitLap", .by = "Sit", .yaw = 62, .on = {{under(0.12, "legL"), top(0.24)}, {under(0.12, "legR"), top(0.24)}},
      .mine = {torso(0.3, 0), torso(0.6, 0), torso(0.76, 0)}, .theirs = FRONT, .out = {0, 1}, .gap = 0.03,
      .held = {{Hand::R, torso(0.3, 170, 0.03)}, {Hand::L, {"legR", 0.36, 90, 0.03}}}};
    w["arm"] = {.clip = "OnArm", .by = "HoldChild", .yaw = -52, .on = {{under(0.16, "legL"), {"armL", 0.74, 0}}, {under(0.16, "legR"), {"armL", 0.74, 0}}},
      .mine = {torso(0.3, 180), torso(0.6, 180), torso(0.76, 180)}, .theirs = FRONT, .out = {0, 1}, .gap = 0.03,
      .holds = {{Hand::R, torso(0.88, -60, 0.03)}}, .held = {{Hand::L, {"legL", 0.3, 20, 0.03}}}};
    w["arms"] = {.clip = "InArms", .by = "BearInArms", .yaw = 90, .on = {{torso(0.66, -90), {"armR", 0.72, 90}}, {under(0.42, "legL"), {"armL", 0.72, 90}}},
      .mine = {torso(0.4, 0), torso(0.6, 0)}, .theirs = FRONT, .out = {0, 1}, .gap = 0.02,
      .held = {{Hand::R, {"armR", 0.2, 180, 0.025}}, {Hand::L, {"legR", 0.44, 180, 0.03}}}};
    w["shoulder"] = {.clip = "CarriedBody", .by = "CarryBody", .yaw = 180, .on = {{torso(0.5, 90), {"armR", 0.03, 90}}}};
    w["two"] = {.clip = "BorneByTwo", .by = "BearShoulders", .yaw = 0, .on = {{{"armL", 0.02, -90}, {"armL", 0.6, 90}}, {{"armR", 0.02, -90}, {"armR", 0.6, 90}}},
      .mine = {torso(0.8, -90), {"head", 0.55, -90}}, .theirs = FRONT, .out = {0, 1}, .gap = 0.03,
      .held = {{Hand::R, torso(0.7, 100, 0.035)}, {Hand::L, torso(0.62, 76, 0.035)}},
      .also = {{Hand::L, {"legL", 0.56, -90, 0.03}}, {Hand::R, {"legR", 0.56, -90, 0.03}}}};
    w["beside"] = {.clip = "LeanOn", .by = "PropUp", .yaw = 0,
      .mine = {torso(0.3, 0), torso(0.62, 0), torso(0.72, -30), torso(0.75, 0)}, .theirs = {torso(0.3, 180), torso(0.62, 180), torso(0.75, 180)}, .out = {-1, 0}, .gap = 0.02,
      .holds = {{Hand::L, {"armL", 0.1, 70, 0.03}}}, .held = {{Hand::R, torso(0.4, 190, 0.03)}, {Hand::L, {"armL", 0.92, 90, 0.02}}}};
    return w;
  }();
  return all;
}

Borne& Borne::on(Flexoid& by, const Str& how, double much, Flexoid* also) {
  const Way* to = BORNE_WAYS().find(how);
  if (!to) throw Refused("nobody is carried \"" + how + "\"");
  if (second && second->who != also) second->hands->release(), second = {};
  if (also && !second) second = Bearer{also, std::make_unique<Toucher>(*also)};
  if (theirs && theirs->who != &by) theirs->hands->release(), theirs = {};
  if (!theirs) theirs = Bearer{&by, std::make_unique<Toucher>(by)};
  way = to, weight = much;
  return *this;
}
Borne& Borne::off() {
  if (theirs) theirs->hands->release();
  if (second) second->hands->release();
  mine.release(), theirs = {}, second = {}, way = nullptr;
  return *this;
}
void Borne::gone(const Flexoid* f) {
  mine.gone(f);
  if (second && second->who == f) second = {};
  if (theirs && theirs->who == f) theirs = {}, off();
}
std::array<double, 4> Borne::shortBy() const {
  const PerHand<double>& a = mine.shortBy;
  return {a[Hand::L], a[Hand::R], theirs ? theirs->hands->shortBy[Hand::L] : 0, theirs ? theirs->hands->shortBy[Hand::R] : 0};
}

void Borne::update() {
  if (!way || !theirs) return;
  Flexoid& by = *theirs->who;
  const bool flip = who.clipMirrored();
  const double g = flip ? -1 : 1;
  // (as the clips have the two: what their hands and arms were made to do for the last picture is no measure for this one)
  mine.clear(), theirs->hands->clear();
  if (second) second->hands->clear();
  by.object->updateWorldMatrix(true, true);
  const auto own = [&](const BodySpot& s) { return flip ? mirrorSpot(s, who.rig) : s; };
  const auto other = [&](const BodySpot& s) { return flip ? mirrorSpot(s, by.rig) : s; };
  const Vec3 UP(0, 1, 0), ahead = Vec3(0, 0, 1).transformDirection(by.object->matrixWorld).setY(0).normalize(), left = Vec3().crossVectors(UP, ahead);
  Object3D& root = *who.object;
  const Vec3 from = root.position;
  const Quat yaw0 = root.quaternion;
  root.quaternion.setFromAxisAngle(UP, std::atan2(ahead.x, ahead.z) + g * way->yaw * DEG);
  root.position = by.object->getWorldPosition();
  root.updateWorldMatrix(true, true);
  Vec3 to;
  for (const auto& [m, t] : way->on) to.add(bodySpot(by, other(t))).sub(bodySpot(who, own(m)));
  if (!way->on.empty()) to.multiplyScalar(1 / double(way->on.size()));
  if (!way->mine.empty()) {
    // (across what is between them: as near as the two bodies let each other)
    const Vec3 out = Vec3(left).multiplyScalar(g * way->out[0]).addScaledVector(ahead, way->out[1]);
    double furthest = -INFINITY, nearest = INFINITY;
    for (const BodySpot& s : way->theirs) furthest = std::max(furthest, bodySpot(by, other(s)).dot(out));
    for (const BodySpot& s : way->mine) nearest = std::min(nearest, bodySpot(who, own(s)).dot(out));
    to.addScaledVector(out, furthest + way->gap * who.rig.K - nearest - to.dot(out));
  }
  root.position.add(to);
  if (weight < 1) root.position = Vec3().lerpVectors(from, root.position, weight), root.quaternion = Quat().slerpQuaternions(yaw0, root.quaternion, weight);
  root.updateWorldMatrix(true, true);
  at = root.position, yaw = 2 * std::atan2(root.quaternion.y, root.quaternion.w) / DEG;
  const auto side = [&](Hand h) { return flip ? (h == Hand::L ? Hand::R : Hand::L) : h; };
  for (const auto& l : way->held) theirs->hands->hold(side(l.hand), own(l.spot), weight, &who);
  for (const auto& l : way->holds) mine.hold(side(l.hand), other(l.spot), weight, &by);
  // (a hand may lie on the arm that lies on it: the one who is carried first)
  mine.update(), theirs->hands->update();
  if (second) {
    for (const auto& l : way->also) second->hands->hold(side(l.hand), own(l.spot), weight, &who);
    second->hands->update();
  }
}

}  // namespace fx::world
