#include "balance.h"

namespace fx::world {

namespace {

/** How much of a blow on a bone reaches the weight: the head and the chest are far from the feet, a hand gives. */
double lever(Bone bone) {
  switch (bone) {
    case Head: case Neck: return 1;
    case Chest: return 0.9;
    case Spine: return 0.8;
    case Hips: return 0.7;
    case LeftUpperLeg: case RightUpperLeg: return 0.6;
    case LeftLowerLeg: case RightLowerLeg: return 0.55;
    case LeftFoot: case RightFoot: return 0.5;
    default: return 0.3;
  }
}
constexpr double G = 9.81;

}  // namespace

Balancer::Balancer(const BalancerOptions& o) : height(o.height), mass(o.mass ? *o.mass : 70 * pow(o.height / 1.75, 2)), k(sqrt(o.height / 1.75)) {}

Opt<Upset> Balancer::hit(const Contact& c, double braced, Opt<double> facing) {
  if (!c.blow || state == State::limp || state == State::falling) return {};
  const Contact::Blow& b = *c.blow;
  Vec3 dir(b.dir.x, 0, b.dir.z);
  if (dir.lengthSq() < 1e-8) return {};
  dir.normalize();
  // what the thing gives of its speed: all of it if it is the world, its share if it has a weight of its own
  const double share = std::isfinite(b.mass) ? (1.5 * b.mass) / (b.mass + mass) : 1;
  const double got = min(b.speed * share, 9) * lever(c.bone);
  push.addScaledVector(dir, got);
  const double p = push.length(), set = 0.8 + 0.4 * braced;
  const auto [stand, step] = limits();
  const Str name(boneName(c.bone));
  const bool legs = name.find("Leg") != Str::npos || name.find("Foot") != Str::npos, head = c.bone == Head || c.bone == Neck;
  // swept off its feet by less than it takes to push it over, and out cold from a hard one on the head
  if (p > step * set || (legs && got > 0.75 * k) || (head && got > 3.4)) {
    state = State::falling;
    out = head ? min(0.8 + 0.5 * got, 3.5) : min(0.3 + 0.2 * p, 1.6);
    // it goes over as well as along: up a little, so it comes down on its length and not its feet
    return Upset{.kind = Upset::Kind::fall, .velocity = push.clone().setY(0.6 + 0.12 * p), .bone = c.bone, .out = out};
  }
  if (p > stand * set) {
    state = State::stepping;
    if (p > 1.3 * k || (facing && p > 0.9 * k)) {
      // thrown which way, as the body sees it: ahead of it, or to its left
      const Vec3& to = push;
      const double ahead = !facing ? -1 : (to.x * sin(*facing) + to.z * cos(*facing)) / p, aside = !facing ? 0 : (to.x * cos(*facing) - to.z * sin(*facing)) / p;
      if (abs(aside) > 0.7) return Upset{.kind = Upset::Kind::step, .clip = "StaggerSide", .mirror = aside < 0, .dir = dir};
      return Upset{.kind = Upset::Kind::step, .clip = ahead > 0 ? "Stumble" : "Stagger", .dir = dir};
    }
    return Upset{.kind = Upset::Kind::step, .clip = head ? "HitHead" : c.bone == Hips || c.bone == Spine ? "HitGut" : "Hit", .dir = dir};
  }
  return Upset{.kind = Upset::Kind::lean};
}

void Balancer::shove(const Vec3& accel, double dt) {
  if (state == State::steady || state == State::stepping) push.addScaledVector(accel, dt).setY(0);
}

Landing Balancer::land(double drop, double speed) {
  const double h = drop / height;
  const bool rolling = speed > 2.2 * k;
  if (h < 0.34) return Landing::none;
  if (h < (rolling ? 1.75 : 1.05)) return rolling ? Landing::roll : Landing::knees;
  state = State::falling;
  out = min(0.4 + 0.6 * (h - 1), 3);
  return Landing::down;
}
double Balancer::impact(double drop) { return sqrt(2 * G * max(drop, 0)); }

void Balancer::down() {
  state = State::limp;
  push.set(0, 0, 0);
  off.set(0, 0, 0);
}
void Balancer::up() {
  state = State::steady;
  push.set(0, 0, 0);
  off.set(0, 0, 0);
}

Balancer::Moved Balancer::update(double dt) {
  Moved moved;
  if (state == State::limp) out = max(0, out - dt);
  if (state != State::steady && state != State::stepping) return moved;
  const double stand = limits().stand, p = push.length();
  if (state == State::steady) {
    // taken in the ankles and the hips: the weight goes off the feet with it and is brought back
    off.addScaledVector(push, dt);
    push.multiplyScalar(exp(-7 * dt));
    off.multiplyScalar(exp(-4.5 * dt));
    // a shove that goes on (a gale) is more than leaning holds
    if (p > stand * 1.25 || off.length() > 0.16 * k) state = State::stepping, moved.stepped = true;
  } else {
    // steps under it: carried along while they catch up
    moved.carry = push;
    push.multiplyScalar(exp(-3.2 * dt));
    off = push.clone().multiplyScalar(0.07);
    if (p < 0.2) state = State::steady;
  }
  return moved;
}

Balancer::Tilt Balancer::tilt(double yaw) const {
  const double fx = sin(yaw), fz = cos(yaw);
  const auto lim = [](double a) { return min(max(a, -16), 16); };
  return {lim(-(off.x * fx + off.z * fz) * 110), lim((off.x * fz - off.z * fx) * 110)};
}

}  // namespace fx::world
