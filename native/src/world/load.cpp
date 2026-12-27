#include "load.h"
#include "../core/math.h"
#include "../props/index.h"
#include "legs.h"

namespace fx::world {

LoadOf loadOf(const Str& prop) {
  const Vec3 along(0, 1, 0);
  if (prop == "bucket") return {{{{0, -0.046, 0}, along}, {{0, 0.046, 0}, along}}, {0, 0, -1}, true};
  if (prop != "stretcher") throw Refused("nothing says how several carry \"" + prop + "\"");
  const auto spots = *props::propSpots("stretcher");
  const auto at = [&](const Str& name) { const auto& p = spots.at(name); return Vec3(p[0], p[1], p[2]); };
  return {{{{0, 0, 0}, along}, {at("other"), along}, {at("front"), along}, {at("frontLeft"), along}}, {0, 0, -1}};
}

Load::Load(LoadOf what) : of(std::move(what)) {
  // (up as it is told, ahead along the line from the first handles to the last, or along the first)
  const Vec3 up = Vec3(of.up).normalize();
  const auto& hs = of.handles;
  Vec3 z = Vec3(hs.back().at).sub(hs.front().at);
  if (of.hangs || z.addScaledVector(up, -z.dot(up)).lengthSq() < 0.01 || hs.size() > 2) z = hs.front().along;
  z.addScaledVector(up, -z.dot(up)).normalize();
  rest.setFromRotationMatrix(Mat4().makeBasis(Vec3().crossVectors(up, z), up, z)).invert();
}
Load& Load::by(int handle, Flexoid& who, Hand hand, bool shoulder, double weight) {
  leave(handle);
  bearers.insert_or_assign(handle, Bearer{&who, hand, shoulder, weight});
  return *this;
}
Load& Load::leave(int handle) {
  if (const auto b = bearers.find(handle); b != bearers.end()) handEnd(*b->second.who, b->second.hand), bearers.erase(b);
  return *this;
}
void Load::gone(const Flexoid* f) {
  std::erase_if(bearers, [&](const auto& b) { return b.second.who == f; });
}

const Mat4& Load::update() {
  // A pole over a shoulder lies on the top of it, near the neck.
  static const BodySpot POLE{"armR", 0.03, 90, 0.03};
  shortBy.clear();
  // where the clips have what each of them holds, and the same places of the thing, as it lies level and goes ahead
  struct Has { Vec3 at, own; double weight; Vec3 ahead; };
  List<Has> has;
  for (const auto& [i, b] : bearers) if (b.weight > 0) b.who->object->updateWorldMatrix(true, true);
  for (const auto& [i, b] : bearers) {
    if (b.weight <= 0) continue;
    handClear(*b.who, b.hand);
    const Vec3 at = b.shoulder ? bodySpot(*b.who, b.hand == Hand::R ? POLE : mirrorSpot(POLE, b.who->rig)) : b.who->grips[b.hand]->getWorldPosition();
    has.push_back({at, Vec3(of.handles[i].at).applyQuaternion(rest), b.weight, Vec3(0, 0, 1).transformDirection(b.who->object->matrixWorld)});
  }
  if (has.empty()) return matrix;
  double sum = 0;
  Vec3 mid, from;
  for (const Has& h : has) sum += h.weight, mid.addScaledVector(h.at, h.weight), from.addScaledVector(h.own, h.weight);
  mid.multiplyScalar(1 / sum), from.multiplyScalar(1 / sum);
  // which way it goes: as the places lie about their middle; where they are all at one spot (one bail), as whoever has it goes
  double s = 0, c = 0;
  for (const Has& h : has) {
    const double ax = h.own.x - from.x, az = h.own.z - from.z, bx = h.at.x - mid.x, bz = h.at.z - mid.z;
    c += h.weight * (ax * bx + az * bz), s += h.weight * (az * bx - ax * bz);
  }
  if (hyp(s, c) < 1e-4) for (const Has& h : has) s += h.weight * h.ahead.x, c += h.weight * h.ahead.z;
  const double yaw = atan2(s, c), cy = cos(yaw), sy = sin(yaw);
  // and how it slopes, along and across: by least squares, and none in a direction nobody holds it along
  double zz = 0, zy = 0, xx = 0, xy = 0;
  if (!of.hangs) for (const Has& h : has) {
    const double x = h.own.x - from.x, z = h.own.z - from.z, y = h.at.y - mid.y - (h.own.y - from.y);
    zz += h.weight * z * z, zy += h.weight * z * y, xx += h.weight * x * x, xy += h.weight * x * y;
  }
  const double along = zy / (zz + 1e-4), across = xy / (xx + 1e-4);
  const Vec3 Z = Vec3(sy, along, cy).normalize();
  Vec3 X(cy, across, -sy);
  X.addScaledVector(Z, -X.dot(Z)).normalize();
  Quat q;
  q.setFromRotationMatrix(Mat4().makeBasis(X, Vec3().crossVectors(Z, X), Z));
  const Vec3 at = Vec3(mid).sub(from.applyQuaternion(q));
  matrix.compose(at, q.multiply(rest), {1, 1, 1});
  for (const auto& [i, b] : bearers) {
    if (b.weight <= 0) continue;
    Vec3 to = Vec3(of.handles[i].at).applyMatrix4(matrix), way = Vec3(of.handles[i].along).transformDirection(matrix);
    Object3D& grip = *b.who->grips[b.hand];
    // (the hand on the pole, as far ahead of the shoulder as the clip has it)
    if (b.shoulder) to.addScaledVector(way, grip.getWorldPosition().sub(to).dot(way));
    // the fist along the handle, whichever way of the two is the nearer
    const Vec3 line = Vec3(0, 1, 0).applyQuaternion(grip.getWorldQuaternion());
    if (line.dot(way) < 0) way.negate();
    const Quat turn = Quat().setFromUnitVectors(line, way).multiply(b.who->getBone(b.hand == Hand::L ? Bone::LeftHand : Bone::RightHand)->getWorldQuaternion());
    shortBy[i] = handTo(*b.who, b.hand, to, b.weight, {.turn = turn, .firm = false});
  }
  return matrix;
}

}  // namespace fx::world
