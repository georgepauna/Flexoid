#include "bodily.h"
#include "../core/math.h"

namespace fx::anim {

namespace {

/** Where the hands are, about, from the chest joint and square to the world (reference metres): near enough to say what the body does about them. */
constexpr double UPPER = 0.27, FORE = 0.25;
/** From the chest joint down to the hips' and to the floor, and up to the eyes', reference metres. */
constexpr struct { double hips = -0.24, world = -1.2, head = 0.3; } DOWN;

Vec3 handAbout(const Pose& p, Hand side) {
  const double s = side == L ? 1 : -1;
  const Quat &upper = p.q[sided(side, LeftUpperArm)], &lower = p.q[sided(side, LeftLowerArm)];
  Vec3 out = Vec3(s * UPPER, 0, 0).add(Vec3(s * FORE, 0, 0).applyQuaternion(lower)).applyQuaternion(upper);
  out.add(Vec3(s * 0.19, 0.19, 0));
  const auto to = [&](const Reach& r) {
    Vec3 at;
    if (r.space == Space::carry) at.set(s * 0.18, DOWN.hips, 0.05);
    else {
      at.set(s * r.at[0], r.at[1], r.at[2]);
      if (r.space == Space::world) at.y += DOWN.world - 0.88 * p.hipsOffset.y;
      else if (r.space == Space::hips) at.y += DOWN.hips;
      else if (r.space != Space::chest && r.space != Space::body) at.y += DOWN.head;
    }
    out.lerp(at, clamp(r.mix, 0, 1));
  };
  if (const auto& first = p.reachOf(side)) to(*first);
  for (const Reach& r : p.over[side]) to(r);
  return out;
}

/** A row of numbers a frame, smoothed as a body follows: a bell `wide` seconds across, `lead` seconds ahead of what it follows. */
Doubles followed(const Doubles& v, double dt, double wide, double lead, bool loop) {
  const int n = static_cast<int>(v.size()), last = n - 1, span = static_cast<int>(ceil((2.2 * wide) / dt));
  const double shift = lead / dt;
  const auto at = [&](double x) {
    if (loop) x = mod(mod(x, last) + last, last);
    x = clamp(x, 0, last);
    const int i = static_cast<int>(min(floor(x), last - 1));
    return lerp(v[i], v[i + 1], x - i);
  };
  Doubles out(n);
  for (int i = 0; i < n; i++) {
    double sum = 0, w = 0;
    for (int k = -span; k <= span; k++) {
      const double g = exp(-0.5 * pow((k * dt) / wide, 2));
      sum += g * at(i + shift + k), w += g;
    }
    out[i] = sum / w;
  }
  return out;
}
/** Straight for a small thing, and never past `most`. */
double soft(double v, double most) { return most * tanh(v / most); }

double rms(const Doubles& v) {
  double sum = 0;
  for (const double x : v) sum += x * x;
  return sqrt(sum / v.size());
}

}  // namespace

Fn<void(Pose& p, int i)> bodily(const ClipDef& def, int n, double dt, const Fn<Pose&(int i)>& write) {
  if (def.speed.value_or(0) != 0 || def.turn.value_or(0) != 0 || def.ends || def.body == 0.0) return {};
  const bool loop = def.loop;
  const double T = (n - 1) * dt, more = def.body.value_or(def.carry ? 0.35 : !def.world.empty() ? 0.6 : 1);  // (a hand that has to find a place gets a quieter body under it)
  PerHand<List<Vec3>> hands;
  Doubles low, lain;
  /** The trunk's own turns, in degrees about each axis, near enough to add up; and the hips' place (to the side, ahead, up). */
  List<std::array<double, 6>> own;
  for (int i = 0; i < n; i++) {
    const Pose& p = write(i);
    for (const Hand side : SIDES) hands[side].push_back(handAbout(p, side));
    // on its feet, and upright: a body that sits, kneels or squats has its hips where they are, one that lies has nothing to carry
    low.push_back(def.seat ? 0 : (1 - smoothstep(0.14, 0.3, -p.hipsOffset.y)) * (1 - smoothstep(0.05, 0.2, p.hipsOffset.y)) * (1 - max(p.footL.free, p.footR.free)));
    lain.push_back(1 - smoothstep(0.22, 0.42, abs(p.q[Hips].x)));
    double x = 0, y = 0, z = 0;
    for (const Bone b : {Hips, Spine, Chest}) x += p.q[b].x, y += p.q[b].y, z += p.q[b].z;
    own.push_back({x * 114.6, y * 114.6, z * 114.6, p.hipsOffset.x, p.hipsOffset.z, p.hipsOffset.y});
  }
  const auto span = [&](int k) {
    double most = -INF, least = INF;
    for (const auto& o : own) most = max(most, o[k]), least = min(least, o[k]);
    return most - least;
  };
  // as much as the clip leaves out
  const double trunk = more * (1 - smoothstep(12, 34, hypot(span(0), span(1), span(2)))), hips = more * (1 - smoothstep(0.05, 0.13, hypot(span(3), span(4), span(5))));
  if (trunk <= 0 && hips <= 0) return {};
  // what a thing does against where the clip has it by itself: from its first place to its last, or about the middle of a loop
  const auto off = [&](Doubles v) {
    double mean = 0;
    for (int i = 1; i < n; i++) mean += v[i];
    mean /= n - 1;
    const double first = v[0], final = v[n - 1];
    for (int i = 0; i < n; i++) v[i] = v[i] - (loop ? mean : lerp(first, final, double(i) / (n - 1)));
    return v;
  };
  struct Off { Doubles x, y, z; };
  const auto hand = [&](Hand side) {
    Off o;
    for (const Vec3& h : hands[side]) o.x.push_back(h.x), o.y.push_back(h.y), o.z.push_back(h.z);
    return Off{off(std::move(o.x)), off(std::move(o.y)), off(std::move(o.z))};
  };
  const Off left = hand(L), right = hand(R);
  const auto after = [&](const Doubles& v, double wide, double lead) { return followed(v, dt, wide, lead, loop); };
  const auto of = [&](auto f, double wide, double lead) {
    Doubles v(n);
    for (int i = 0; i < n; i++) v[i] = f(i);
    return after(v, wide, lead);
  };
  const auto softly = [](Doubles v, double by, double most) {
    for (double& x : v) x = soft(by * x, most);
    return v;
  };
  const auto reach = [](int i, const Off& s) { return hypot(s.x[i], s.y[i], s.z[i]); };
  /*
   * What one part of the body adds, from what the arms ask of it (`ask`) and what the clip has it do already (`has`):
   * where the clip moves it, more of the same, and what the arms ask only as far as that goes the same way.
   */
  const auto part = [&](Doubles ask, const Doubles& has, double full) {
    const double a = rms(ask), h = rms(has);
    double alike = 1;
    if (a > 0 && h > 0) {
      double sum = 0;
      for (int i = 0; i < n; i++) sum += ask[i] * has[i];
      alike = sum / (n * a * h);
    }
    const double agree = lerp(1, smoothstep(-0.1, 0.5, alike), smoothstep(0.08, 0.3, h / full)), grown = 0.6 * (1 - smoothstep(0.4, 1.1, h / full));
    for (int i = 0; i < n; i++) ask[i] = agree * ask[i] + grown * has[i];
    return ask;
  };
  // the hips are first, the trunk after them, the hand (as written) last
  const auto twist = [&](int i) { return right.z[i] - left.z[i]; };
  const auto out = [&](int i) { return right.z[i] + left.z[i]; };
  const auto up = [&](int i) { return right.y[i] + left.y[i]; };
  const auto led = [&](int k) {
    Doubles v;
    for (const auto& o : own) v.push_back(o[k]);
    return after(off(std::move(v)), 0.05, 0.06);
  };
  const Doubles turn = part(softly(of(twist, 0.09, 0.05), 20, 10), led(1), 9);
  const Doubles lean = part(softly(of([&](int i) { return 9 * out(i) - 4 * max(0, up(i) - 0.3); }, 0.1, 0.04), 1, 5), led(0), 7);
  const Doubles over = part(softly(of([&](int i) { return reach(i, right) - reach(i, left); }, 0.15, 0.12), 0.055, 0.036), led(3), 0.03);
  const Doubles back = part(softly(of([&](int i) { return -0.05 * out(i); }, 0.12, 0.09), 1, 0.03), led(4), 0.03);
  // how fast the hands go: the knees give under a quick start and a quick stop
  const Doubles quick = of([&](int i) {
    const int a = max(i - 1, 0), b = min(i + 1, n - 1);
    return max(hands.L[a].distanceTo(hands.L[b]), hands.R[a].distanceTo(hands.R[b])) / ((b - a) * dt);
  }, 0.08, 0.08);
  const double breaths = loop ? 0 : max(1, round(T / 3.2));
  return [=](Pose& p, int i) {
    const double t = i * dt, edge = loop ? 1 : smoothstep(0, 0.2, t) * (1 - smoothstep(T - 0.3, T, t));
    const double a = trunk * edge * lain[i], b = hips * edge * low[i] * lain[i];
    if (a <= 0 && b <= 0) return;
    p.keep();
    const double x = over[i] * b, k = x / 0.036, yaw = turn[i] * a, hipYaw = clamp(0.4 * yaw, -4.5, 4.5) * (b > 0 ? b / hips : 0);
    const double pitch = lean[i] * a + (breaths != 0 ? 1.1 * a * sin((TAU * breaths * t) / T) : 0);
    // the weight over the leg on the other side of the hand that works, the pelvis dropped where it is let go and the back curved over it
    p.hipsOffset.x += x;
    p.hipsOffset.y -= 0.008 * abs(k) + 0.022 * b * soft(quick[i] / 1.8, 1);
    p.hipsOffset.z += back[i] * b;
    p.q[Hips].premultiply(rz(4 * k)).multiply(ry(hipYaw));
    p.q[Spine].multiply(rx(0.4 * pitch)).multiply(ry(0.45 * (yaw - hipYaw))).multiply(rz(-3 * k));
    p.q[Chest].multiply(rx(0.6 * pitch)).multiply(ry(0.55 * (yaw - hipYaw))).multiply(rz(-2.6 * k));
    // and the heel of the leg that is let go comes up a little
    FootPose& light = k > 0 ? p.footR : p.footL;
    if (light.y == 0 && light.pitch == 0) light.pitch = 13 * smoothstep(0.35, 1, abs(k));
    p.settleOver();
  };
}

}  // namespace fx::anim
