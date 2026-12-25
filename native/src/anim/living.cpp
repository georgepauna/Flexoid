#include "living.h"
#include "weight.h"

namespace fx::anim {
namespace {

/** Zero speed and no push at either end. */
double ease(double k) { k = clamp(k, 0, 1); return k * k * k * (10 - 15 * k + 6 * k * k); }

/** From one row of values to the next round a loop of `D` seconds: at each `t` it sets off for what stands there and is there `time(how far)` later, `by` seconds late. */
template <class Key, class Time> auto goes(double D, const List<Key>& keys, int k, Time time) {
  const int n = static_cast<int>(keys.size());
  return [=](double t, double by = 0, double slow = 1) -> double {
    t -= by;
    t -= D * floor((t - keys[0][0]) / D);
    int i = n - 1;
    while (i > 0 && t < keys[i][0]) i--;
    const double from = keys[(i + n - 1) % n][k], to = keys[i][k], far = to - from, d = slow * time(abs(far));
    const double s = t - keys[i][0];
    return from + far * (ease(s / d) + 0.09 * settle(s - 0.8 * d, 1.6, 6));
  };
}

constexpr double HALF = PI / 360;
void turnBy(Pose& p, Bone b, double y) { p.q[b].multiply(Quat(0, sin(y * HALF), 0, cos(y * HALF))); }
void nodBy(Pose& p, Bone b, double x, double y) { p.q[b].multiply(Quat(0, sin(y * HALF), 0, cos(y * HALF))).multiply(Quat(sin(x * HALF), 0, 0, cos(x * HALF))); }

}  // namespace

double breath(double u, double n) {
  double k = u * n;
  k -= floor(k);
  return k < 0.4 ? 2 * ease(k / 0.4) - 1 : 1 - 2 * ease((k - 0.4) / 0.52);
}

Fn<Look(double)> looks(double D, const List<V3>& keys) {
  const auto time = [](double far) { return 0.34 + 0.0075 * far; };
  return [D, yaw = goes(D, keys, 1, time), up = goes(D, keys, 2, time)](double u) -> Look {
    const double t = u * D;
    return {.yaw = yaw(t), .up = up(t), .chest = yaw(t, 0.16, 1.7), .hips = yaw(t, 0.3, 2)};
  };
}

Fn<Shift(double)> shifts(double D, const List<V2>& keys) {
  const auto time = [](double far) { return 0.75 + 0.25 * far; };
  return [D, k = goes(D, keys, 1, time)](double u) -> Shift {
    const double t = u * D, now = k(t), rate = abs(k(t + 0.05) - k(t - 0.05)) / 0.1;
    return {.k = now, .dip = min(rate / 2, 1)};
  };
}

void lookWith(Pose& p, const Look& look, double trunk, double hips) {
  const double t = trunk * look.chest, h = hips * look.hips;
  turnBy(p, Hips, h), turnBy(p, Spine, t / 2), turnBy(p, Chest, t / 2);
  const double own = look.yaw - t - h;
  nodBy(p, Neck, 0.4 * -look.up, 0.4 * own), nodBy(p, Head, 0.6 * -look.up, 0.6 * own);
}
void shiftWith(Pose& p, const Shift& s, double down) {
  weigh(p, s.k);
  p.hipsOffset.y -= down * s.dip;
}

void weigh(Pose& p, double k) {
  p.hipsOffset.x += 0.05 * k;
  p.hipsOffset.y -= 0.008 * abs(k);
  p.q[Hips].premultiply(rz(5 * k));
  p.q[Spine].multiply(rz(-3.5 * k));
  p.q[Chest].multiply(rz(-3.5 * k));
  p.q[Neck].multiply(rz(2 * k));
}

PerHand<V3> lively(Pose& p, double u, double k) {
  const double a = u * TAU;
  const auto s = [](double x) { return sin(x); };
  const auto c = [](double x) { return cos(x); };
  const double bob = (0.5 - 0.5 * c(3 * a)) * (0.72 + 0.28 * c(a)), rock = s(a) * 0.8 + s(2 * a) * 0.3, side = 0.6 * s(2 * a) + 0.4 * (c(a) - 1) * s(a), roll = s(2 * a - 0.5) + s(0.5);
  p.hipsOffset.x += k * 0.014 * side;
  p.hipsOffset.y -= k * 0.026 * bob;
  p.hipsOffset.z += k * 0.034 * rock;
  turnBy(p, Hips, k * 3.5 * rock), turnBy(p, Chest, -k * 5.5 * roll);
  p.q[Chest].multiply(rz(-k * 3 * side));
  nodBy(p, Neck, 0, k * 3 * roll), nodBy(p, Head, k * 1.5 * bob, k * 1.5 * roll);
  p.q[Head].multiply(rz(k * 3 * side));
  p.footL.pitch += k * 9 * max(0, 0.6 * (1 - bob) - 0.6 * c(a)) * pow(s(a / 2), 2);
  p.footR.pitch += k * 7 * (bob - 0.4 * rock) * pow(s(a / 2), 2);
  // the fists go round a little place of their own, each in its own time
  const auto go = [=](double by, double n) -> V3 { return {k * 0.012 * (s(n * a - by) + s(by)), k * (0.014 * (c(3 * a - by) - c(by)) + 0.008 * s(a)), k * 0.02 * (s(n * a - by - 0.8) + s(by + 0.8))}; };
  return {go(0.4, 2), go(1.1, 1)};
}

}  // namespace fx::anim
